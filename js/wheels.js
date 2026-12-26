// Wheels that glow: a white-hot ring in two colours, a halo round every wheel, and the light they throw on the road and up at the skater.
import { THREE, U, mat, hex, max } from './common.js';
import { GLOWS } from './wardrobe.js';
Object.assign(U, {
  uRimC: { value: new THREE.Vector3() }, uRimD: { value: new THREE.Vector3() },   // the colours of the skater in front, as they lie on the road: outside and inside
  uRoll0: { value: new THREE.Vector4(0, -1e4, 0, 0) }, uRoll1: { value: new THREE.Vector4(0, -1e4, 0, 0) },   // where her two axles are, and how strongly they shine
  uDark: { value: 0 },    // how dark the road is on which she rides: 1 at night
  uDeckK: { value: 0 },   // 1 where the whole board shines, as on the road in the sky
});
// the light of the wheels on the ground, for the road and whatever lies beside it
export const ROLL = /* glsl */`uniform vec3 uRimC,uRimD;uniform vec4 uRoll0,uRoll1;
vec3 roll(vec3 w){if(uRoll0.w<.01)return vec3(0.);vec3 a=w-uRoll0.xyz,b=w-uRoll1.xyz;float p=dot(a,a),q=dot(b,b);return (uRimC*(1./(1.+p*9.)/(1.+p*1.6)*uRoll0.w+1./(1.+q*9.)/(1.+q*1.6)*uRoll1.w)+uRimD*1.5*(exp(-p*26.)*uRoll0.w+exp(-q*26.)*uRoll1.w));}
`;
const V = 'attribute vec4 aAt;attribute vec3 aA,aB;varying vec2 vQ;varying vec3 vA,vB;varying float vD;uniform vec4 uClip;void main(){vQ=position.xy*2.;vA=aA;vB=aB;vec4 c=viewMatrix*vec4(aAt.xyz,1.);vD=dot(vec4(aAt.xyz,1.),uClip);float d=length(c.xyz);c.xyz*=1.-.05/max(d,.2);c.xy+=vQ*aAt.w;gl_Position=projectionMatrix*c;}';
const F = 'precision highp float;varying vec2 vQ;varying vec3 vA,vB;varying float vD;void main(){float r=length(vQ);if(r>1.||vD<0.)discard;float e=1.-r;gl_FragColor=vec4((vA*pow(e,2.4)*.62+vB*pow(e,6.)*.7),1.);}';
const lin = h => { const c = hex(h); return new THREE.Vector3(c.r ** 2.2, c.g ** 2.2, c.b ** 2.2); }, SPOTS = [[-.112, -.245], [.112, -.245], [-.112, .245], [.112, .245]];
export class Glow {
  constructor() {
    const g = this.g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); this.at = new Float32Array(48); this.a = new Float32Array(36); this.b = new Float32Array(36);
    for (const [k, x, n] of [['aAt', this.at, 4], ['aA', this.a, 3], ['aB', this.b, 3]]) { const t = new THREE.InstancedBufferAttribute(x, n); t.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, t); } g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, mat({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: V, fragmentShader: F })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 58; this.p = new THREE.Vector3(); this.t = new THREE.Vector3(); this.k = new WeakMap();
  }
  // before each picture: how bright each board shines now, and where its wheels are. sky: the road in the sky lights her in its own way
  step(dt, me, foes, sky) {
    let n = 0; const dark = U.uDark.value, power = .42 + .58 * dark; U.uDeckK.value = sky ? 1 : 0; U.uRoll0.value.w = U.uRoll1.value.w = 0; if (!sky) U.uGlow.value.set(0, 0, 0);
    for (const r of [me, ...foes]) { if (!r) continue; const G = GLOWS[r.outfit?.glow ?? 0], on = G.name === 'None' || G.night && !dark ? 0 : 1, was = this.k.get(r) ?? on, k = was + (on - was) * (1 - Math.exp(-6 * dt)); this.k.set(r, k); const s = k * power, A = r.rimA.value, B = r.rimB.value; A.copy(lin(G.hex)).multiplyScalar(s); B.copy(lin(G.two || G.hex)).multiplyScalar(s); if (k < .01) { A.set(0, 0, 0); B.set(0, 0, 0); continue; } if (!r.group.visible) continue;
      const m = r.board.matrix; for (const [x, z] of SPOTS) { this.p.set(x, .034, z).applyMatrix4(m); this.at.set([this.p.x, this.p.y, this.p.z, .115 + .05 * dark], n * 4); this.a.set([A.x, A.y, A.z], n * 3); this.b.set([B.x, B.y, B.z], n * 3); n++; }
      if (r !== me) continue; for (const [u, z] of [[U.uRoll0, -.245], [U.uRoll1, .245]]) { this.p.set(0, .03, z).applyMatrix4(m); u.value.set(this.p.x, this.p.y, this.p.z, 1); } U.uRimC.value.copy(A); U.uRimD.value.copy(B);
      if (!sky) { const t = this.t.copy(A).multiplyScalar(.65).addScaledVector(B, .35).multiplyScalar(.55 + .45 * dark); U.uGlow.value.set(...[t.x, t.y, t.z].map(v => max(v, 0) ** (1 / 2.2))); this.p.set(0, .06, 0).applyMatrix4(m); U.uGlowAt.value.copy(this.p); } }
    this.g.instanceCount = n; for (const k of ['aAt', 'aA', 'aB']) this.g.attributes[k].needsUpdate = true;
  }
}
