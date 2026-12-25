// The light on the land: how strong and what colour the sun is on each road, how blue the shade, and what stands in the sun's way.
import { THREE, U, hex, D2R, max, NONE } from './common.js';
// colours are painted in display space. what is lit by this file is reckoned in real light and brought back at the end
const lin = (h, k = 1) => { const c = hex(h); return new THREE.Vector3(c.r ** 2.2 * k, c.g ** 2.2 * k, c.b ** 2.2 * k); };
Object.assign(U, { uKey: { value: new THREE.Vector3(1, 1, 1) }, uAmb: { value: new THREE.Vector3(.3, .3, .4) }, uBnc: { value: new THREE.Vector3(.1, .1, .1) }, uExp: { value: 1 }, uEye: { value: new THREE.Vector3() } });
// key: the sun. amb: the light of the whole sky. bnc: what the ground throws back up. low: no shadow is longer than with the sun this many degrees up
const LANDS = {
  ameagari: { key: ['#fff0d2', 2.75], amb: ['#93a9cc', .78], bnc: ['#7d8a52', .30], exp: 1.0, far: [1.35, .9, .10] },
  hanagumo: { key: ['#ffbf9c', 2.15], amb: ['#8d84de', 1.12], bnc: ['#8c6a9e', .40], exp: 1.05, far: [1.25, .8, .45], low: 23 },
  yozora: { key: ['#ff9d4a', 5.2], amb: ['#3f66b8', .62], bnc: ['#2c4a86', .30], exp: 1.05, far: [1.2, .7, 0] },
  yukiakari: { key: ['#ffd3a4', 2.55], amb: ['#86a4e2', .98], bnc: ['#b7c4e6', .62], exp: 1.0, far: [1.25, .8, .35], low: 21 },
  shiosai: { key: ['#fff4dd', 3.00], amb: ['#90a9cf', .76], bnc: ['#86905c', .30], exp: 1.0, far: [1.4, .9, .08] },
};
export const sunny = { on: false };   // whether the road that is loaded now is lit by this file
export function relight(c) {
  const L = LANDS[c.id]; U.uSunK.value.x = 0; sunny.on = !!L; if (!L) { U.uFar.value.set(1, 0, 0, 0); U.uKey.value.copy(lin(c.light, 2.4)); U.uAmb.value.copy(lin(c.shade, 1.3)); U.uBnc.value.copy(lin(c.shade, .5)); U.uExp.value = 1; return false; }
  U.uKey.value.copy(lin(...L.key)); U.uAmb.value.copy(lin(...L.amb)); U.uBnc.value.copy(lin(...L.bnc)); U.uExp.value = L.exp; U.uFar.value.set(...L.far, 0);
  if (L.low && c.sunEl < L.low) { const v = U.uSun.value, h = Math.hypot(v.x, v.z), a = L.low * D2R; v.set(v.x / h * Math.cos(a), Math.sin(a), v.z / h * Math.cos(a)); }
  return true;
}
// the sums everything on the land shares
export const LIT = /* glsl */`
uniform vec3 uKey,uAmb,uBnc;uniform float uExp,uSnow;const vec3 SNOW=vec3(.74,.80,.89);
vec3 lin(vec3 c){return pow(max(c,0.),vec3(2.2));}
// back to the display: a soft shoulder for what is bright, a little weight in what is dark
vec3 film(vec3 x){x=max(x*uExp,0.);x=(x*(2.2*x+.06))/(x*(2.05*x+.75)+.10);return pow(clamp(x,0.,1.),vec3(1./2.2));}
// the sky above, the ground below
vec3 dome(vec3 n){return mix(uBnc,uAmb,smoothstep(-.7,.9,n.y));}
// a surface of colour b: sun that reaches it (s), sky that reaches it (o)
vec3 lit(vec3 b,vec3 n,float s,float o){return b*(uKey*max(dot(n,uSun),0.)*s+dome(n)*o);}
// how strongly a rough surface throws the sun itself back
float spark(vec3 n,vec3 v,float r){vec3 h=normalize(v+uSun);float a=r*r,d=max(dot(n,h),0.);d=d*d*(a*a-1.)+1.;return a*a/(3.14*d*d)*.25/max(.06,mix(max(dot(n,v),0.),1.,r*.5))*step(0.,dot(n,uSun));}
`;

// ---------- the two pictures from the sun. everything that casts lies in layer 1, with a plain material of its own
const LAYER = 1;
export const caster = (geo, material) => { const m = new THREE.Mesh(geo, material); m.layers.set(LAYER); m.userData.cast = 1; return m; };
// tells three.js where a thing of many copies really is, so that it is left out when nobody can see it. pad: how far a copy reaches
export function around(g, name, pad) { const a = g.attributes[name], n = a.itemSize, b = new THREE.Box3(), v = new THREE.Vector3(); for (let i = 0; i < a.count; i++) b.expandByPoint(v.set(a.array[i * n], a.array[i * n + 1], a.array[i * n + 2])); g.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius += pad; return g; }
export const castMat = (vertexShader = 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader = 'precision highp float;void main(){gl_FragColor=vec4(1.);}', o = {}) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, side: THREE.DoubleSide, ...o, uniforms: { uTime: U.uTime, ...(o.uniforms || {}) } });
export class SunMap {
  constructor(lite) {
    this.lite = lite; this.n = 0; this.view = [[lite ? 17 : 23, .62], [100, .86]].map(([half, ahead], i) => {
      const px = lite ? 1024 : 2048, depth = new THREE.DepthTexture(px, px, THREE.UnsignedIntType); depth.compareFunction = THREE.LessEqualCompare; depth.minFilter = depth.magFilter = THREE.LinearFilter;
      const rt = new THREE.WebGLRenderTarget(px, px, { depthTexture: depth, format: THREE.RedFormat, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
      const cam = new THREE.OrthographicCamera(-half, half, half, -half, 1, 420); cam.layers.set(LAYER); cam.matrixAutoUpdate = false; return { half, ahead, px, rt, cam, M: U['uSunM' + i].value, T: U['uSunT' + i] };
    });
    this.x = new THREE.Vector3(); this.y = new THREE.Vector3(); this.c = new THREE.Vector3(); this.f = new THREE.Vector3();
  }
  // before each picture. C: the camera
  draw(R, scene, C) {
    U.uEye.value.copy(C.position); const S = U.uSun.value, { x, y, c, f } = this, first = !U.uSunK.value.x; x.set(S.z, 0, -S.x).normalize(); y.crossVectors(S, x); f.set(0, 0, -1).transformDirection(C.matrixWorld); f.y = 0; f.normalize(); const auto = R.autoClear, sky = scene.background, was = scene.matrixWorldAutoUpdate; R.autoClear = true; this.n++;
    this.view.forEach((v, i) => {
      if (!first && (i ? this.n % (this.lite ? 6 : 3) !== 1 : this.lite && this.n % 2)) return;      // far out nobody sees the leaves move that quickly
      c.copy(C.position).addScaledVector(f, v.half * v.ahead); const d = 2 * v.half / v.px, a = Math.round(c.dot(x) / d) * d, b = Math.round(c.dot(y) / d) * d, e = c.dot(S);
      c.set(0, 0, 0).addScaledVector(x, a).addScaledVector(y, b).addScaledVector(S, e + 210); v.cam.matrix.makeBasis(x, y, S).setPosition(c); v.cam.matrixWorld.copy(v.cam.matrix); v.cam.matrixWorldInverse.copy(v.cam.matrix).invert(); v.cam.matrixWorldAutoUpdate = false;
      v.T.value = NONE; R.setRenderTarget(v.rt); R.render(scene, v.cam); v.T.value = v.rt.depthTexture;
      v.M.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5 - 1.4e-4, 0, 0, 0, 1).multiply(v.cam.projectionMatrix).multiply(v.cam.matrixWorldInverse);
    });
    R.autoClear = auto; U.uSunK.value.set(1, (this.lite ? 1.3 : 1.7) / this.view[0].px, 1.1 / this.view[1].px, this.lite ? 1 : 0);
  }
  dispose() { for (const v of this.view) { v.T.value = NONE; v.rt.depthTexture.dispose(); v.rt.dispose(); } U.uSunK.value.x = 0; }
}
