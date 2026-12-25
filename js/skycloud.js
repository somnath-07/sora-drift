// Sky and clouds of the sky road. The clouds are pictures of real volumes (fx/sky-cloud.webp), each lit from three sides,
// so that here they can be lit anew from wherever the sun stands. The far ones are laid into one picture that goes all the
// way round, the near ones hang in the air on both sides of the road and drift past.
import { THREE, U, NOISE, rng, mix, clamp, sin, cos, abs, max, min, D2R, mat, hex } from './common.js';
import { EL0, EL1, BRUSH, full, CAM } from './sky.js';

// ---------- the two sheets: clouds, and leaves. red, green, blue: how much light falls on a spot from the left, from the right and from above behind it
const DIR = new URL('../fx/', import.meta.url).href, IMG = {};
export const SHEET = { cloud: { value: null }, leaf: { value: null } };
export async function sheets() {
  const T = new THREE.TextureLoader(), get = async n => { for (let i = 0; ; i++) try { return await T.loadAsync(DIR + n + '.webp'); } catch (e) { if (i > 1) throw Error('picture ' + n); await new Promise(r => setTimeout(r, 600)); } };
  await Promise.all(['sky-cloud', 'sky-cloud-a', 'sky-leaf', 'sky-leaf-a'].map(async n => { if (IMG[n]) return; const t = await get(n); t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.colorSpace = THREE.NoColorSpace; IMG[n] = t; }));
}
// light and shape go into one picture with smaller copies of itself, and the originals leave the graphics card again
function join(R, n, w, h) {
  const O = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 }), a = IMG[n], b = IMG[n + '-a'], m = full('precision highp float;varying vec2 vUv;uniform sampler2D uA,uB;void main(){gl_FragColor=vec4(texture2D(uA,vUv).rgb,texture2D(uB,vUv).g);}', { uA: { value: a }, uB: { value: b } }), s = new THREE.Scene(); s.add(m);
  R.setRenderTarget(O); R.render(s, CAM); R.setRenderTarget(null); m.geometry.dispose(); m.material.dispose(); a.dispose(); b.dispose(); return O;
}
// where each cloud lies in its sheet, and how much wider than high it is
export const CLOUD = [[0, 0, .22168, .25439, 1.7428], [.22168, 0, .43359, .21875, 1.9375], [.43359, 0, .646, .2373, 1.7901], [.646, 0, .8623, .23584, 1.8344],
  [0, .25439, .18457, .66211, .9054], [.18457, .25439, .38892, .66162, 1.0036], [.38892, .25439, .59009, .65283, 1.0098], [.59009, .25439, .76953, .66113, .8824],
  [.76953, .25439, .95801, .37842, 3.0394], [0, .66211, .20752, .7793, 3.5417], [.20752, .66211, .40454, .77539, 3.4785], [.40454, .66211, .58813, .77148, 3.3571]];
export const HEAP = [0, 1, 2, 3], TOWER = [4, 5, 6, 7], BANK = [8, 9, 10, 11];

// ---------- the air: what colour stands behind everything, seen in direction d. whatever is far away fades into it
export const AIR = /* glsl */`
vec3 skyAir(vec3 d){float e=d.y,sd=max(dot(d,uSun),0.),az=dot(normalize(d.xz+vec2(1e-5,0.)),normalize(uSun.xz))*.5+.5;
 vec3 hor=mix(vec3(.40,.66,.61),vec3(.83,.93,.73),pow(az,2.6)),mid=mix(vec3(.31,.58,.56),vec3(.58,.85,.70),pow(az,1.6)),top=vec3(.17,.43,.46);
 vec3 c=mix(hor,mid,smoothstep(.0,.30,e));c=mix(c,top,smoothstep(.26,.95,e));c=mix(c,mix(vec3(.17,.38,.40),vec3(.40,.62,.50),az*az),smoothstep(.02,-.50,e));
 c=mix(c,vec3(.985,.930,.690),pow(sd,7.)*.50);return mix(c,vec3(1.,.955,.740),pow(sd,20.)*.75);}
uniform float uThick;
float far(float l){return 1.-exp(-pow(l*uThick,1.35));}
vec3 air(vec3 c,vec3 w){vec3 d=w-cameraPosition;float l=length(d);return mix(c,skyAir(d/l),far(l)*.96);}
`;
// a cloud's colour from its three lights. s: the sun as the picture sees it, x to the right, y up, z towards us
export const TONE = /* glsl */`
const vec3 CL0=vec3(.215,.385,.435),CL1=vec3(.330,.575,.560),CL2=vec3(.545,.770,.660),CL3=vec3(.845,.920,.735),CL4=vec3(.985,.975,.820);
vec3 cloudTone(vec3 t,vec3 s,float low){float back=clamp(-s.z*.9+.15,0.,1.),side=clamp(s.x*.75+.5,0.,1.);
 float l=mix(t.r,t.g,side)*mix(.98,.66,back)+t.b*mix(.18,.56,back)-.13-low;
 vec3 c=mix(CL0,CL1,smoothstep(.0,.26,l));c=mix(c,CL2,smoothstep(.22,.48,l));c=mix(c,CL3,smoothstep(.44,.70,l));c=mix(c,CL4,smoothstep(.68,.94,l));
 float g=pow(max(-s.z,0.),6.);return c*mix(vec3(1.),vec3(1.05,1.01,.86),g*.8)+vec3(.10,.08,.02)*g;}
`;

// ---------- the picture all the way round
const FAR_V = /* glsl */`
attribute vec4 aAt,aRect,aLook;varying vec2 vUv,vQ;varying vec4 vL;varying vec3 vS;varying float vEl;uniform vec3 uSun;
void main(){vec2 q=position.xy;float st=1./max(.35,cos(radians(clamp(aAt.y,-80.,80.))));vec2 p=aAt.xy+q*vec2(aAt.z*st,aAt.w);vEl=p.y;vQ=q+.5;vL=aLook;
 vUv=vec2(mix(aRect.x,aRect.z,aLook.y>0.?vQ.x:1.-vQ.x),mix(aRect.w,aRect.y,vQ.y));
 float a=radians(aAt.x),e=radians(aAt.y);vec3 d=vec3(sin(a)*cos(e),sin(e),-cos(a)*cos(e)),r=vec3(cos(a),0.,sin(a)),u=cross(r,d);vS=vec3(dot(uSun,r)*sign(aLook.y),dot(uSun,u),-dot(uSun,d));
 gl_Position=vec4(p.x/180.-1.,(p.y-(${EL0.toFixed(1)}))/${(EL1 - EL0).toFixed(1)}*2.-1.,0.,1.);}`;
const DIRS = `vec3 dirAt(vec2 uv){float a=uv.x*6.2831853,e=radians(mix(${EL0.toFixed(1)},${EL1.toFixed(1)},uv.y));return vec3(sin(a)*cos(e),sin(e),-cos(a)*cos(e));}`;
const FAR_F = /* glsl */`
precision highp float;varying vec2 vUv,vQ;varying vec4 vL;varying vec3 vS;varying float vEl;uniform sampler2D uCloud;uniform vec3 uSun;uniform vec2 uSize;
${NOISE}${AIR}${TONE}${DIRS}
void main(){vec3 d=dirAt(gl_FragCoord.xy/uSize),a=skyAir(d);
 if(vL.x<0.){ // a tower far off: a dark slab with a stepped head and a few lights
  float w=vL.w,x=vQ.x,y=vQ.y,n=floor(vL.y*17.);float top=1.-.16*step(.5,h21(vec2(floor(x*3.),n)))-.05*h21(vec2(floor(x*9.),n+3.));if(x<.02||x>.98)discard;if(y>top){float m=step(abs(x-.3-.4*h21(vec2(n,1.))),.012)*step(y,top+.12);if(m<.5)discard;}
  vec3 c=mix(vec3(.13,.22,.18),vec3(.20,.32,.26),step(.55+.2*h21(vec2(n,8.)),x));vec2 g=vec2(x*w*1.9,y*w*2.4/max(uSize.x*0.+vL.z,.1)),i=floor(g),f=fract(g);float on=step(.80,h21(i+n))*step(.3,f.x)*step(f.x,.75)*step(.3,f.y)*step(f.y,.8);
  c=mix(c,vec3(.95,.95,.74),on*.75);c=mix(c,a*vec3(.98,1.,1.),mix(.50,1.,smoothstep(.62,.0,y))*.0+vL.x*-1.+(1.+vL.x)*smoothstep(.75,.05,y));gl_FragColor=vec4(c,1.);return;}
 vec4 t=texture2D(uCloud,vUv);if(t.a<.004)discard;vec3 c=cloudTone(t.rgb,vS,vL.w);c=mix(c,a,clamp(vL.x+.30*smoothstep(.45,.0,vQ.y),0.,1.));gl_FragColor=vec4(c,t.a*vL.z);}`;
const BACK_F = /* glsl */`
precision highp float;varying vec2 vUv;uniform vec3 uSun;
${NOISE}${AIR}${DIRS}
void main(){vec3 d=dirAt(vUv),c=skyAir(d);float e=d.y,sd=max(dot(d,uSun),0.);
 // long brushed veils, drawn out towards the sun, gold where they are near it
 vec2 h=d.xz/max(e+.12,.05);vec2 s=normalize(uSun.xz);vec2 q=vec2(dot(h,vec2(-s.y,s.x)),dot(h,s));float v=fbm3(vec3(q.x*1.3,q.y*.34,2.))*.62+fbm3(vec3(q.x*4.5+q.y*.5,q.y*.9,7.))*.38;
 float k=smoothstep(.50,.74,v)*smoothstep(.12,.34,e);c=mix(c,mix(vec3(.62,.84,.76),vec3(.98,.90,.66),pow(sd,1.6)),k*.62);
 float t=smoothstep(.60,.70,fbm3(vec3(q*vec2(2.2,1.1)+3.,4.))+(fbm3(vec3(q*7.,1.))-.5)*.35)*smoothstep(.25,.5,e);c=mix(c,mix(vec3(.46,.62,.58),vec3(.96,.80,.58),smoothstep(.45,.62,fbm3(vec3(q*3.+.4,9.)))),t*.66);
 // the sun: a white heart in a wide gold glow
 c=mix(c,vec3(1.,.97,.80),smoothstep(.9945,.9985,sd)*.9);c=mix(c,vec3(1.),smoothstep(.9984,.9992,sd));gl_FragColor=vec4(min(c,vec3(1.)),1.);}`;

export function bakeAir(R, C, width) {
  const w = width, h = Math.round(w / 4), r = rng(C.seed * 31 + 5), L = [], half = width <= 4096; SHEET.cloud.value?.dispose?.();
  const cs = join(R, 'sky-cloud', half ? 2048 : 4096, half ? 1024 : 2048), ls = join(R, 'sky-leaf', half ? 1024 : 2048, half ? 512 : 1024); SHEET.cloud.value = cs.texture; SHEET.leaf.value = ls.texture;
  // at: degrees round, degrees up (middle), degrees wide. look: how far away (0..1), mirrored or not, how solid, how dark
  const put = (k, x, y, W, haze, a = 1, dark = 0) => { const q = CLOUD[k], H = W / q[4], f = r() < .5 ? -1 : 1; for (const d of [-360, 0, 360]) if (x + d > -60 && x + d < 420) L.push([[x + d, y, W, H], q.slice(0, 4), [haze, f, a, dark]]); };
  const slab = (x, top, W, haze) => { const n = r() * .9 + .05; for (const d of [-360, 0, 360]) if (x + d > -20 && x + d < 380) L.push([[x + d, (top - 20) / 2, W, top + 20], [0, 0, 1, 1], [-haze, n, (top + 20) / W, W * 4]]); };
  const one = a => a[r() * a.length | 0];
  for (let x = 0; x < 360; x += 9) put(one(r() < .5 ? HEAP : TOWER), x + r() * 6, 3 + r() * 6, 17 + r() * 12, .52, 1);
  for (let i = 0; i < 34; i++) slab(r() * 360, 6 + r() * 17, 1.8 + r() * 3.2, .70);
  for (let x = 0; x < 360; x += 14) put(one(r() < .6 ? HEAP : TOWER), x + r() * 9, 4 + r() * 9, 26 + r() * 16, .30);
  for (let i = 0; i < 20; i++) slab(r() * 360, 12 + r() * 24, 3 + r() * 4.5, .52);
  for (const x of [28, 58, 96, 141, 184, 226, 262, 300, 331]) put(one(r() < .45 ? TOWER : HEAP), x + r() * 10, 8 + r() * 8, 40 + r() * 18, .13);
  for (let i = 0; i < 12; i++) put(one(BANK), r() * 360, 32 + r() * 26, 9 + r() * 14, .34, .9);
  for (let x = 0; x < 360; x += 11) put(one(HEAP), x + r() * 8, -7 + r() * 5, 26 + r() * 14, .30);
  for (let x = 0; x < 360; x += 12) put(one(r() < .5 ? HEAP : BANK), x + r() * 9, -13 + r() * 4, 34 + r() * 14, .18, 1, .06);
  const opt = { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping }, B = new THREE.WebGLRenderTarget(w, h, opt), O = new THREE.WebGLRenderTarget(w, h, { ...opt, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
  const s = new THREE.Scene(), back = full(BACK_F, { uSun: U.uSun, uThick: { value: 0 } }), g = quads(L.length), A = ['aAt', 'aRect', 'aLook']; L.forEach((l, i) => A.forEach((n, k) => g.attributes[n].array.set(l[k], i * 4))); g.instanceCount = L.length;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, vertexShader: FAR_V, fragmentShader: FAR_F, uniforms: { uSun: U.uSun, uCloud: SHEET.cloud, uSize: { value: new THREE.Vector2(w, h) }, uThick: { value: 0 } } })); m.frustumCulled = false; back.renderOrder = -1; s.add(back, m); R.setRenderTarget(B); R.render(s, CAM);
  const b = full(BRUSH, { uT: { value: B.texture }, uPx: { value: new THREE.Vector2(1 / w, 1 / h) } }), s2 = new THREE.Scene(); s2.add(b); R.setRenderTarget(O); R.render(s2, CAM); R.setRenderTarget(null);
  for (const o of [back, m, b]) { o.geometry.dispose(); o.material.dispose(); } B.dispose(); return { texture: O.texture, dispose() { O.dispose(); cs.dispose(); ls.dispose(); if (SHEET.cloud.value === cs.texture) SHEET.cloud.value = SHEET.leaf.value = null; } };
}
// a stack of squares, each with its place, its spot in the sheet and its looks
export function quads(n, dynamic) {
  const q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position);
  for (const k of ['aAt', 'aRect', 'aLook']) { const b = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); if (dynamic) b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); } g.instanceCount = 0; return g;
}

// ---------- the clouds along the road
const NEAR_V = /* glsl */`
attribute vec4 aAt,aRect,aLook;varying vec2 vUv,vQ;varying vec4 vL;varying vec3 vS,vW;uniform vec3 uSun;uniform float uTime;
void main(){vec2 q=position.xy;vQ=q+.5;vL=aLook;vec3 c=aAt.xyz,d=normalize(c-cameraPosition),r=normalize(cross(d,vec3(0.,1.,0.))+vec3(1e-4,0.,0.)),u=cross(r,d);
 vUv=vec2(mix(aRect.x,aRect.z,aLook.y>0.?vQ.x:1.-vQ.x),mix(aRect.w,aRect.y,vQ.y));vS=vec3(dot(uSun,r)*sign(aLook.y),dot(uSun,u),-dot(uSun,d));
 vec3 w=c+r*q.x*aAt.w+u*q.y*aAt.w*abs(aLook.y);vW=w;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`;
const NEAR_F = /* glsl */`
precision highp float;varying vec2 vUv,vQ;varying vec4 vL;varying vec3 vS,vW;uniform sampler2D uCloud;uniform vec3 uSun;uniform float uTime,uPart;
${NOISE}${AIR}${TONE}
void main(){vec2 o=(vec2(vn(vQ*5.+uTime*.10+vL.w*9.),vn(vQ.yx*5.-uTime*.09+vL.w*5.))-.5)*.0035;vec4 t=texture2D(uCloud,vUv+o);float l=length(vW-cameraPosition),a=t.a*vL.z*smoothstep(5.,34.,l);a*=1.-uPart*step(vL.w,.86)*smoothstep(-.05,-.13,(vW.y-cameraPosition.y)/l);if(a<.008)discard;
 vec3 c=cloudTone(t.rgb,vS,vL.x);float h=far(l);c=mix(c,skyAir((vW-cameraPosition)/l),clamp(h*.86+.22*smoothstep(.40,.0,vQ.y),0.,1.));gl_FragColor=vec4(c,a*smoothstep(1.,.80,h));}`;
const MOST = 260;
export class CloudField {
  constructor(thick, part) { this.list = []; this.g = quads(MOST, true); this.seen = []; this.mesh = new THREE.Mesh(this.g, mat({ transparent: true, depthWrite: false, vertexShader: NEAR_V, fragmentShader: NEAR_F, uniforms: { uCloud: SHEET.cloud, uThick: thick, uPart: part } })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 52; }
  // k: which cloud; x, y, z: its middle; W: how wide; dark: how much of the light it misses; s: where along the road it belongs
  add(k, x, y, z, W, r, dark = 0, s = 0) { const q = CLOUD[k], c = { at: [x, y, z, W], rect: q, look: [dark, (r() < .5 ? -1 : 1) / q[4], 1, r()], s, d: 0 }; this.list.push(c); return c; }
  // everything in sight, the farthest first
  update(C, s, view) {
    const p = C.position, S = this.seen, A = this.g.attributes; S.length = 0; for (const c of this.list) { if (c.s < s - 90 || c.s > s + view + 60) continue; const a = c.at, x = a[0] - p.x, y = a[1] - p.y, z = a[2] - p.z; c.d = x * x + y * y + z * z; S.push(c); }
    S.sort((a, b) => b.d - a.d); if (S.length > MOST) S.splice(0, S.length - MOST); S.forEach((c, i) => { const j = i * 4; A.aAt.array.set(c.at, j); A.aRect.array[j] = c.rect[0]; A.aRect.array[j + 1] = c.rect[1]; A.aRect.array[j + 2] = c.rect[2]; A.aRect.array[j + 3] = c.rect[3]; A.aLook.array.set(c.look, j); }); this.g.instanceCount = S.length; for (const k in A) if (k !== 'position') A[k].needsUpdate = true;
  }
  shift(d) { for (const c of this.list) { c.at[0] += d.x; c.at[1] += d.y; c.at[2] += d.z; } }
  // clouds whose piece of road is taken down
  drop(s0, s1) { this.list = this.list.filter(c => c.s < s0 || c.s >= s1); }
  dispose() { this.g.dispose(); this.mesh.material.dispose(); }
}
