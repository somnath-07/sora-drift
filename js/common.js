// Shared helpers: maths, random numbers, and the GLSL every painted surface uses.
import * as THREE from './three.module.js';
export { THREE };
export const { sin, cos, abs, sign, min, max, sqrt, atan2, PI, exp, floor, hypot } = Math;
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const mix = (a, b, t) => a + (b - a) * t;
export const sst = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const ease = (x, to, rate, dt) => to + (x - to) * exp(-rate * dt);
export const D2R = PI / 180;
export const rng = seed => { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
export const wob = (t, seed) => sin(t * 1.0 + seed * 9.1) * .5 + sin(t * 2.3 + seed * 3.7) * .3 + sin(t * 4.1 + seed * 5.3) * .2;
export const hex = h => new THREE.Color(h);

// colours are painted straight in display space, like a cel: no conversions anywhere
THREE.ColorManagement.enabled = false;

// uniforms every material shares
export const U = {
  uTime: { value: 0 }, uSun: { value: new THREE.Vector3(.7, .6, -.3).normalize() },
  uClip: { value: new THREE.Vector4(0, 1, 0, 1e6) },
  uHaze: { value: hex('#8fd0ea') }, uHazeK: { value: 1 / 420 },
  uShade: { value: hex('#4a5fa8') }, uLight: { value: hex('#fff1dc') },
  uSkyT: { value: null },   // the painted sky of this road, for whatever mirrors it
  uWet: { value: .6 }, uWind: { value: 0 },
  uLampAt: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -1e4, 0, 0)) }, uLampN: { value: 0 },   // street lamps at night (night.js), the one that throws the shadows first
  uSnow: { value: 0 }, uAurora: { value: 0 },
  uCut: { value: .5 },   // where a leaf ends: low when the picture has several samples per dot and can blend the edge
  uGlow: { value: new THREE.Vector3() }, uGlowAt: { value: new THREE.Vector3(0, -1e4, 0) },   // the light of a glowing board: colour times strength (0 on the roads below), and where it is
  uUmbra: { value: new THREE.Vector3(.13, .17, .36) },   // the colour of a shadow on the road
  uDot: { value: .0013 },   // the width of a drawn line, one metre away
};

export const NOISE = /* glsl */`
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float h31(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float vn3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
  mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec2 p){float a=.5,r=0.;for(int i=0;i<4;i++){r+=a*vn(p);p=p*2.03+vec2(17.3,9.1);a*=.5;}return r/.9375;}
float fbm3(vec3 p){float a=.5,r=0.;for(int i=0;i<5;i++){r+=a*vn3(p);p=p*2.03+vec3(17.3,9.1,4.7);a*=.5;}return r/.96875;}
`;
// where the road still stands under water after the rain. shadows and spray ask the same question, so it goes by place in the world
export const WETNESS = /* glsl */`
uniform float uWet;
float wetness(vec2 p){float n=fbm(p*.032+3.7)*.78+fbm(p*.42)*.22;return smoothstep(0.,.035,n-(1.-uWet));}
`;
// ---------- what stands in the sun's way. light.js draws it twice as the sun sees it, close by and far out; until it does, everything lies in the sun
export const NONE = new THREE.DepthTexture(1, 1); NONE.compareFunction = THREE.LessEqualCompare; NONE.needsUpdate = true;   // an empty one: the graphics card refuses to draw without any
Object.assign(U, {
  uSunT0: { value: NONE }, uSunT1: { value: NONE }, uSunM0: { value: new THREE.Matrix4() }, uSunM1: { value: new THREE.Matrix4() },
  uSunK: { value: new THREE.Vector4() },                // x: 1 if there are such pictures. y, z: the size of one of their dots, softened
  uFar: { value: new THREE.Vector4(1, 0, 0, 0) },       // how haze grows: power, more of it far below, light in it towards the sun
});
export const DAPPLE = /* glsl */`
precision highp sampler2DShadow;
uniform highp sampler2DShadow uSunT0,uSunT1;uniform highp mat4 uSunM0,uSunM1;uniform highp vec4 uSunK;
// 1: the sun reaches this place in the world. 0: it lies in the shade of leaves, walls, poles or wires
float shade1(vec3 w){
 if(uSunK.x<.5)return 1.;
 vec3 p=(uSunM0*vec4(w,1.)).xyz;float m=max(abs(p.x-.5),abs(p.y-.5)),a=1.;
 if(m<.49&&p.z<1.){float r=uSunK.y;a=texture(uSunT0,p)*.16;
  a+=(texture(uSunT0,p+vec3(r,.35*r,0.))+texture(uSunT0,p+vec3(-r,-.35*r,0.))+texture(uSunT0,p+vec3(-.35*r,r,0.))+texture(uSunT0,p+vec3(.35*r,-r,0.)))*.13;
  if(uSunK.w>.5)a*=1.4706;else a+=(texture(uSunT0,p+vec3(1.5*r,-1.3*r,0.))+texture(uSunT0,p+vec3(-1.5*r,1.3*r,0.))+texture(uSunT0,p+vec3(1.3*r,1.5*r,0.))+texture(uSunT0,p+vec3(-1.3*r,-1.5*r,0.)))*.08;}
 if(m>.40){vec3 q=(uSunM1*vec4(w,1.)).xyz;float n=max(abs(q.x-.5),abs(q.y-.5)),b=1.;
  if(n<.495&&q.z<1.){float r=uSunK.z;b=(texture(uSunT1,q+vec3(r,.4*r,0.))+texture(uSunT1,q+vec3(-r,-.4*r,0.))+texture(uSunT1,q+vec3(-.4*r,r,0.))+texture(uSunT1,q+vec3(.4*r,-r,0.)))*.25;}
  b=mix(b,1.,smoothstep(.40,.49,n));a=mix(a,b,smoothstep(.40,.485,m));}
 return a;}
// by day the sun is everywhere the same. at night each lamp lights a pool of its own, and only the nearest one throws shadows
uniform vec4 uLampAt[8];uniform float uLampN;
float dapple(vec3 w){float a=shade1(w);if(uLampN<.5)return a;float s=0.;for(int i=0;i<8;i++){vec3 d=w-uLampAt[i].xyz;float r=dot(d.xz,d.xz),k=uLampAt[i].w*1.12/(1.+r*.004+r*r*.00055)*smoothstep(1.2,-1.6,d.y);if(i==0)k*=mix(1.,mix(a,1.,smoothstep(150.,420.,r)),uLampN-1.);s+=k;}return s;}
`;
// after a fall grass and flowers give way around her, and wherever they stand between her and the eye. 1: untouched, 0: gone
U.uGap = { value: new THREE.Vector4() };
export const GAP = 'uniform vec4 uGap;float gap(vec3 p){if(uGap.w<.01)return 1.;vec3 a=p-cameraPosition,b=uGap.xyz-cameraPosition;return mix(1.,smoothstep(.45,1.5,length(a-b*clamp(dot(a,b)/dot(b,b),0.,1.))),uGap.w);}';
export const COMMON_F = /* glsl */`
precision highp float;
uniform vec3 uSun,uHaze,uShade,uLight;uniform vec4 uClip;uniform float uTime,uHazeK;
${NOISE}
${DAPPLE}
uniform vec4 uFar;
void clipAt(vec3 w){if(dot(vec4(w,1.),uClip)<0.)discard;}
vec3 haze(vec3 c,vec3 w){vec3 e=w-cameraPosition;float d=length(e),k=pow(d*uHazeK*(1.+uFar.y*smoothstep(2.,-36.,e.y)),uFar.x);
 return mix(c,mix(uHaze,uLight,uFar.z*pow(max(dot(e/max(d,.01),uSun),0.),6.)),(1.-exp(-k))*.92);}
float cel(float x,float at,float soft){return smoothstep(at-soft,at+soft,x);}
// scattered flecks, each in a cell of its own and turned its own way
float flecks(vec2 p,float dens){vec2 q=mat2(.80,.60,-.60,.80)*p,i=floor(q),f=fract(q)-.5;float r=h21(i),a=r*61.;f-=(vec2(h21(i+7.1),h21(i+3.7))-.5)*.66;f=mat2(cos(a),sin(a),-sin(a),cos(a))*f;return step(h21(i+1.9),dens)*step(length(f*vec2(1.,1.8)),.10+.06*r);}
// how much of a figure is there: 1 whole, 0 gone
float there(float gone){return clamp(1.-gone+(fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))-.5)*.25*step(.001,gone),0.,1.);}
`;
export const mat = o => { const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, ...o, uniforms: { ...U, ...(o.uniforms || {}) } }); return m; };

// things with a flat painted colour per vertex: poles, cars, signs, the board
export const PAINT_V = /* glsl */`
attribute vec3 color;varying vec3 vC,vW,vN;
#ifdef INSTANCED
attribute vec3 aTint;
#endif
uniform float uGrow,uDot;
void main(){vec3 p=position,n=normal;
#ifdef INSTANCED
 vec4 w=modelMatrix*instanceMatrix*vec4(p,1.);vN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*n);vC=color*aTint;
#else
 vec4 w=modelMatrix*vec4(p,1.);vN=normalize(mat3(modelMatrix)*n);vC=color;
#endif
 {float d=length(w.xyz-cameraPosition);w.xyz+=vN*step(1e-6,uGrow)*max(uGrow*clamp(d*.22,.4,4.),uDot*.62*min(d,40.));}
 vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
export const PAINT_F = COMMON_F + /* glsl */`
varying vec3 vC,vW,vN;uniform float uGrow,uGloss,uInk,uLift,uGone;
void main(){clipAt(vW);float ga=there(uGone);if(ga<.02)discard;vec3 n=normalize(vN),v=normalize(cameraPosition-vW);
 float l=dot(n,uSun)*.5+.5+(vn(vW.xz*3.+vW.y*4.)-.5)*.05;
 vec3 c=mix(vC*uShade*1.55,vC*uLight,cel(l,.56,.03));c=mix(c,vC*uShade*1.12,(1.-cel(l,.26,.04))*.8);
 vec3 rf=reflect(-v,n);float s=pow(max(dot(rf,uSun),0.),160.);c+=uGloss*cel(s,.35,.10)*.4;
 #ifdef PANEL
 // lacquer: the sky and the far bank lie on the panels in soft flat shapes
 {float fr=pow(1.-abs(dot(n,v)),2.6),cl=cel(fbm(rf.xz/(abs(rf.y)+.35)*1.6+vW.xz*.05),.50,.05);vec3 env=mix(uShade*.75,mix(uHaze*.92,uLight,cl),cel(rf.y+.05*sin(rf.x*9.),.06,.03));c=mix(c,env,(.10+.62*fr)*mix(.55,1.,dot(vC,vec3(.33))));}
 #else
 c+=uGloss*pow(1.-abs(dot(n,v)),3.)*uHaze*.45;
 #endif
 c=mix(c,vC*(.86+.14*l),uLift);if(uGrow>0.)c=vC*uShade*uInk;
 gl_FragColor=vec4(haze(c,vW),ga);}`;
export const paint = (gloss = 0, inst = false, lift = 0) => mat({ vertexShader: PAINT_V, fragmentShader: PAINT_F, defines: inst ? { INSTANCED: 1 } : {}, uniforms: { uGrow: { value: 0 }, uGloss: { value: gloss }, uInk: { value: .3 }, uLift: { value: lift }, uGone: { value: 0 } } });
export const ink = (w = .006, inst = false) => { const m = mat({ vertexShader: PAINT_V, fragmentShader: PAINT_F, side: THREE.BackSide, defines: inst ? { INSTANCED: 1 } : {}, uniforms: { uGrow: { value: w }, uGloss: { value: 0 }, uInk: { value: .3 }, uLift: { value: 0 }, uGone: { value: 0 } } }); return m; };

// a hard blue shadow, laid flat on the road along the sunlight. water shows no shadow
export const FLAT_V = /* glsl */`
uniform vec3 uSun;uniform vec4 uGround;varying vec3 vW;
vec4 flatten(vec3 w){float h=dot(vec4(w,1.),uGround);w-=uSun*max(h,0.)/max(dot(uSun,uGround.xyz),.15);vW=w;vec4 q=projectionMatrix*viewMatrix*vec4(w+uGround.xyz*.012,1.);return q;}`;
export const FLAT_F = COMMON_F + WETNESS + /* glsl */`
varying vec3 vW;uniform float uDark;uniform vec3 uUmbra;void main(){clipAt(vW);gl_FragColor=vec4(uUmbra,uDark*(1.-.72*wetness(vW.xz)));}`;
export const shadowMat = (vertexShader, uniforms, dark = .55) => mat({ vertexShader, fragmentShader: FLAT_F, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, uniforms: { ...uniforms, uDark: { value: dark } },
  stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilRef: 0, stencilZPass: THREE.IncrementStencilOp });

// geometry building: a pile of coloured primitives merged into one mesh
export class Pile {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; }
  add(geo, color, m) {
    const g = geo.index ? geo : geo, P = g.attributes.position, N = g.attributes.normal, base = this.p.length / 3, col = hex(color), v = new THREE.Vector3(), nm = m && new THREE.Matrix3().getNormalMatrix(m);
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); if (m) v.applyMatrix4(m); this.p.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i); if (m) v.applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z); this.c.push(col.r, col.g, col.b); }
    if (g.index) for (const k of g.index.array) this.i.push(base + k); else for (let k = 0; k < P.count; k++) this.i.push(base + k);
    return this;
  }
  box(w, h, d, x, y, z, color, ry = 0, rx = 0, rz = 0) { return this.add(new THREE.BoxGeometry(w, h, d), color, at(x, y, z, rx, ry, rz)); }
  cyl(r1, r2, h, x, y, z, color, rx = 0, ry = 0, rz = 0, seg = 10) { return this.add(new THREE.CylinderGeometry(r1, r2, h, seg), color, at(x, y, z, rx, ry, rz)); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); return g; }
}
export const at = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), typeof s === 'number' ? new THREE.Vector3(s, s, s) : s);
