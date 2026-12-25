// Bushes, trees, pines and blossom: painted once into one sheet by the same puffs as the clouds, then stood up along the road.
import { THREE, U, NOISE, COMMON_F, FLAT_V, rng, mix, hex, mat, shadowMat, sin, cos, PI } from './common.js';
import { pile, puffs, full, draw } from './sky.js';
const N = 4;      // the sheet has N x N cells
export const KIND = { bush: [0, 1, 2, 3], tree: [4, 5], sakura: [6, 7, 8, 9], pine: [10, 11, 12], shrub: [13, 14, 15] };
export function bakePlants(R, C) {
  const S = 2048, A = new THREE.WebGLRenderTarget(S, S, { depthBuffer: true }), B = new THREE.WebGLRenderTarget(S, S, { depthBuffer: false }), O = new THREE.WebGLRenderTarget(S, S, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 }), list = [], r = rng(77);
  const cell = i => [i % N, i / N | 0];
  // whatever was piled up for a cell is scaled to stand inside it, so no leaf is ever cut off
  const fit = (i, from, y0) => { const [x, y] = cell(i), cx = x * 10 + 5, by = y * 10 + y0; let w = 0, h = 0; for (let k = from; k < list.length; k++) { const p = list[k]; w = Math.max(w, Math.abs(p[0] - cx) + p[3]); h = Math.max(h, p[1] + p[3] - by); } const kx = Math.min(1, 4.72 / w), ky = Math.min(1, (9.7 - y0) / h), kr = Math.min(kx, ky); for (let k = from; k < list.length; k++) { const p = list[k]; p[0] = cx + (p[0] - cx) * kx; p[1] = by + (p[1] - by) * ky; p[3] *= kr; } };
  const dome = (i, W, H, o) => { const [x, y] = cell(i); pile(list, r, x * 10 + 5, y * 10 + .3, W, H, 0, { dome: 1, lobes: 11, big: .27, bud: 20, bud2: 9, floor: y * 10 + .15, ...o }); };
  const all = (k, y0, f) => KIND[k].forEach((i, n) => { const from = list.length; f(i, n); fit(i, from, y0); });
  all('bush', .15, (i, n) => dome(i, 7.6, 5.2 + n * .8)); all('shrub', .15, (i, n) => dome(i, 6.4, 3 + n, { lobes: 7 }));
  all('tree', 2, i => { const [x, y] = cell(i); pile(list, r, x * 10 + 5, y * 10 + 3, 7.4, 6.4, 0, { dome: 1, lobes: 15, big: .25, bud: 20, bud2: 9, floor: y * 10 + 1.2 }); });
  all('sakura', 2.6, i => { const [x, y] = cell(i); pile(list, r, x * 10 + 5, y * 10 + 3.6, 8, 5.6, 0, { dome: 1, lobes: 15, big: .24, bud: 20, bud2: 9, floor: y * 10 + 2 }); pile(list, r, x * 10 + 2.6, y * 10 + 3.2, 3, 2, 1, { dome: 1, lobes: 5, bud: 16, floor: y * 10 + 2 }); });
  // the pines of a windy coast: flat pads of needles on a leaning trunk
  all('pine', 2.4, i => { const [x, y] = cell(i); for (let k = 0; k < 7; k++) { const t = k / 6, w = mix(5.4, 1.7, t) * (.75 + .4 * r()), lx = x * 10 + 5 + (k % 2 ? 1 : -1) * mix(1.5, .1, t) * (.7 + .5 * r()); pile(list, r, lx, y * 10 + 3.1 + t * 5.5, w, mix(1.35, 1.7, t), k, { dome: 1, lobes: 9, big: .30, bud: 18, bud2: 9, floor: 0 }); } });
  draw(R, puffs(list, new THREE.Vector4(0, 0, N * 10, N * 10), .8), A, true);
  const dusk = C.props.city > 0;
  draw(R, full(/* glsl */`precision highp float;varying vec2 vUv;uniform sampler2D uP;uniform vec3 uG[4],uK[4],uBark;uniform float uPx;${NOISE}
   float cel(float x,float a,float s){return smoothstep(a-s,a+s,x);}
   vec4 at(vec2 uv){return texture2D(uP,uv);}
   void main(){vec2 g=vUv*${N}.,ci=floor(g),q=fract(g);float id=ci.y*${N}.+ci.x;vec4 a=at(vUv);vec4 o=vec4(0.);
    bool sak=id>5.5&&id<9.5,tree=id>3.5&&id<9.5,pine=id>9.5&&id<12.5;
    // trunk and boughs
    if(tree||pine){float t=q.y/(pine?.9:.55);float lean=pine?.5+.07*sin(t*4.+id)*t:.5+.025*sin(t*5.+id);float w=mix(pine?.026:.036,.010,t);float bx=abs(q.x-lean);if(bx<w&&t<1.)o=vec4(uBark*(q.x<lean?.72:1.12)*(.85+.3*vn(q*vec2(60.,14.))),1.);
     for(int i=0;i<4;i++){float s=i%2==0?1.:-1.;float y0=(pine?.3+float(i)*.14:.24+float(i)*.045);float x=(q.x-lean)*s;float y=q.y-y0-x*(pine?.18:.8);if(x>0.&&x<.26&&abs(y)<.010*(1.-x*3.))o=vec4(uBark*.8,1.);}}
    if(a.a>.5){vec3 n=vec3(a.xy*2.-1.,0.);float l=dot(n.xy,normalize(vec2(.55,.8)))*.40+.40+(a.b-.5)*.44+(vn(vUv*420.)-.5)*.18;
     vec3 c0=sak?uK[0]:uG[0],c1=sak?uK[1]:uG[1],c2=sak?uK[2]:uG[2],c3=sak?uK[3]:uG[3];if(!sak&&!pine){c0*=vec3(.74,.86,.80);c1*=vec3(.74,.88,.78);c2*=vec3(.78,.90,.72);c3*=vec3(.86,.94,.72);}if(pine){c0*=vec3(.72,.86,.9);c1*=vec3(.62,.84,.8);c2*=vec3(.62,.86,.7);c3*=vec3(.7,.9,.7);}
     vec3 c=mix(c0*.86,c0,cel(l,.18,.02));c=mix(c,c1,cel(l,.36,.02));c=mix(c,c2,cel(l,.56,.02));c=mix(c,c3,cel(l,.74,.02));o=vec4(c,1.);}
    if(o.a<.5){vec3 s=vec3(0.);float w=0.;for(int i=0;i<8;i++){float an=float(i)*.785;vec4 b=at(vUv+vec2(cos(an),sin(an))*uPx*3.);if(b.a>.5){s+=sak?uK[1]:uG[1];w+=1.;}}o.rgb=w>0.?s/w:(sak?uK[1]:uG[1]);}
    gl_FragColor=o;}`, { uP: { value: A.texture }, uPx: { value: 1 / S }, uG: { value: C.grass.map(hex) }, uK: { value: ['#8a5fa6', '#c57fb8', '#f3a5c4', '#ffd6dc'].map(hex) }, uBark: { value: hex(dusk ? '#4a3a66' : '#5a4a48') } }), O, false);
  A.dispose(); B.dispose(); return O;
}
const V = /* glsl */`
attribute vec4 aAt;attribute vec4 aLook;uniform float uWind,uTime;varying vec2 vUv;varying vec3 vW;varying float vT;
#ifdef FLAT
uniform vec3 uSun;uniform vec4 uGround;
#endif
void main(){vec2 p=position.xy;vec3 w=aAt.xyz;
#ifdef FLAT
 vec3 r=normalize(vec3(uSun.z,0.,-uSun.x));
#else
 vec3 t=cameraPosition-w;t.y=0.;t=normalize(t+vec3(1e-4,0.,0.));vec3 r=vec3(t.z,0.,-t.x);
#endif
 float sw=sin(uTime*1.7+w.x*.3+w.z*.2)*.018*p.y*p.y;w+=r*((p.x*aLook.z+sw)*aAt.w)+vec3(0.,p.y*aAt.w,0.);
 vec2 c=vec2(mod(aLook.x,${N}.),floor(aLook.x/${N}.+.001));vUv=(c+vec2(p.x+.5,mix(.012,.992,p.y)))/${N}.;vT=aLook.y;
#ifdef FLAT
 float h=dot(vec4(w,1.),uGround);w-=uSun*max(h,0.)/max(dot(uSun,uGround.xyz),.15);w+=uGround.xyz*.012;
#endif
 vW=w;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`;
const F = COMMON_F + /* glsl */`uniform sampler2D uSheet;uniform float uCut,uClear;varying vec2 vUv;varying vec3 vW;varying float vT;
void main(){clipAt(vW);vec4 a=texture2D(uSheet,vUv);float al=clamp((a.a-.5)/max(fwidth(a.a),1e-4)+.5,0.,1.);al*=smoothstep(mix(.5,1.9,uClear),mix(1.3,4.0,uClear),distance(vW,cameraPosition));if(al<uCut)discard;gl_FragColor=vec4(haze(a.rgb*vT,vW),al);}`;
// leaves right in front of the camera let the light through; after a fall also those between the camera and the skater
export const CLEAR = { value: 0 };
export const plantMat = sheet => mat({ alphaToCoverage: true, vertexShader: V, fragmentShader: F, uniforms: { uSheet: { value: sheet }, uClear: CLEAR } });
export function plantMesh(list, material) {
  const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); q.translate(0, .5, 0); g.index = q.index; g.setAttribute('position', q.attributes.position);
  const a = new Float32Array(list.length * 4), l = new Float32Array(list.length * 4); list.forEach((p, i) => { a.set(p.at, i * 4); l.set(p.look, i * 4); });
  g.setAttribute('aAt', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aLook', new THREE.InstancedBufferAttribute(l, 4)); g.instanceCount = list.length;
  const m = new THREE.Mesh(g, material); m.frustumCulled = false; return m;
}
