// Grass, blade by blade: thick at the road, thinner up the slopes, and the wind runs through it in waves.
import { THREE, U, COMMON_F, DAPPLE, GAP, mat, hex, rng, sin, cos, abs, max, min, PI } from './common.js';
import { LIT } from './light.js';
import { GROUND } from './ground.js';
import { RHW } from './path.js';
import { stage } from './stage.js';
// one tuft: thirteen blades of two bends each
const BLADES = 13;
const tuft = (() => { const P = [], Q = [], I = [], r = rng(3); for (let i = 0; i < BLADES; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * .24, x = cos(a) * d, z = sin(a) * d, f = r() * 6.283, h = .55 + .55 * r(), lx = cos(a + (r() - .5)) * (.18 + .34 * r()), k = P.length / 3, sd = r(); for (const [e, t] of [[-1, 0], [1, 0], [-.8, .5], [.8, .5], [0, 1]]) { P.push(x, t * h, z); Q.push(cos(f) * e, sin(f) * e, lx * t * t, sd); } I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4); } return { P, Q, I }; })();
const V = /* glsl */`
attribute vec4 aSide,aAt,aHow;varying vec3 vC;varying float vA;uniform float uThick;uniform vec3 uG[4];uniform vec3 uSun,uHaze,uShade,uLight;uniform float uTime,uHazeK;uniform vec4 uFar;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
${DAPPLE}${LIT}${GAP}
void main(){float t=position.y,rnd=aAt.w,c=cos(rnd*6.283),s=sin(rnd*6.283),H=aHow.z,W=max(1.3,H*1.1);
 vec3 root=(modelMatrix*vec4(aAt.xyz,1.)).xyz;float d=length(root-cameraPosition);H*=mix(.16,1.,gap(root+vec3(0.,.35*H,0.)));vec2 xz=mat2(c,s,-s,c)*position.xz*W,fc=mat2(c,s,-s,c)*aSide.xy;
 vec3 w=root+vec3(xz.x,t*H+dot(xz,aHow.xy)-.03,xz.y);
 // waves of wind, and every blade trembles in its own time
 float g=vn(root.xz*.085-vec2(uTime*.62,uTime*.35)),b=t*t*H;vec2 lean=normalize(xz+1e-3)*aSide.z*H;w.xz+=lean+vec2(.80,.42)*b*(.10+.75*g*g)+fc*sin(uTime*(3.+2.*aSide.w)+aSide.w*40.+root.x)*b*.07;w.y-=dot(lean,lean)*.5/max(H,.1)+b*g*g*.18;
 float wide=(.0052+.0042*aSide.w)*uThick*(.75+.45*H)*(1.+d*.085);w.xz+=fc*wide*(1.-.15*t);
 // colour of a blade: dark at the foot, light at the tip, some of them dry
 float sd=fract(aSide.w*7.3+rnd*3.1),pat=vn(root.xz*.31+3.);vec3 a=mix(uG[0],uG[1],smoothstep(-.1,.32,t));a=mix(a,uG[2],smoothstep(.22,.95,t*.8+.45*(sd-.5)+.55*(pat-.5)+.18));a=mix(a,uG[3],step(.86-.35*aHow.w,sd)*smoothstep(.2,.8,t)*.85);
 a=mix(a,SNOW,uSnow*smoothstep(.30,.95,t+.4*(sd-.5))*.75);
 vec3 v=normalize(cameraPosition-w),fn=normalize(vec3(-fc.y,.35,fc.x));if(dot(fn,v)<0.)fn=-fn;vec3 n=normalize(vec3(0.,1.,0.)*1.1+fn*.7);
 float sh=uSunK.x>.5?dapple(w+vec3(0.,.04,0.)):1.,ao=mix(.30,1.,smoothstep(-.1,.7,t));vec3 x=a*(uKey*max(dot(n,uSun)*.85+.15,0.)*sh*mix(.35,1.,ao)+dome(n)*ao);
 x+=a*vec3(1.3,1.15,.4)*uKey*sh*t*(pow(max(dot(-v,uSun),0.),3.)*.7+.14*max(-dot(fn,uSun),0.));x+=uKey*spark(n,v,.5)*sh*.10*t;
 vec3 e=w-cameraPosition;float D=length(e),k=pow(D*uHazeK*(1.+uFar.y*smoothstep(2.,-36.,e.y)),uFar.x);vC=mix(film(x),mix(uHaze,uLight,uFar.z*pow(max(dot(e/max(D,.01),uSun),0.),6.)),(1.-exp(-k))*.92);
 gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`;
export const grassMat = (C, lite) => { const L = h => { const c = hex(h); return new THREE.Color(c.r ** 2.2, c.g ** 2.2, c.b ** 2.2); }; return mat({ vertexShader: V, fragmentShader: 'precision mediump float;varying vec3 vC;void main(){gl_FragColor=vec4(vC,1.);}', uniforms: { uG: { value: GROUND[C.id].grass.map(L) }, uThick: { value: lite ? 1.9 : 1 } } }); };
// how much grows on a hundred metres
export const LUSH = { ameagari: { tall: .16, dry: .25 }, hanagumo: { tall: .10, dry: .2 }, shiosai: { tall: .26, dry: .7 }, yozora: { tall: .12, dry: .15 }, yukiakari: { tall: .5, dry: .9, n: .16 } };
export function* sow(path, C, s0, len, r, lite) {
  const L = LUSH[C.id], n = Math.round((lite ? 1700 : 8200) * (L.n || 1)), a = new Float32Array(n * 4), b = new Float32Array(n * 4), o = {}, q = {}, w = {}, drain = GROUND[C.id].drain, e0 = drain ? .34 : -.30;
  for (let i = 0; i < n; i++) {
    const s = s0 + r() * len, side = r() < .5 ? -1 : 1, z = r(), out = e0 + (z < .20 ? r() * .8 : z < .68 ? .2 + r() * 4.2 : 3.5 + r() * r() * 24), u = side * (RHW + .45 + out); if (abs(u) > path.reach(s, side) - .3) { path.place(s, side * (RHW + .5), 0, o); a.set([o.x, o.y, o.z, 0], i * 4); continue; }
    path.place(s, u, 0, o); path.place(s, u + .35, 0, q); path.place(s + .7, u, 0, w); const ux = (q.x - o.x) / .35, uz = (q.z - o.z) / .35, uy = (q.y - o.y) / .35, sx = (w.x - o.x) / .7, sz = (w.z - o.z) / .7, sy = (w.y - o.y) / .7, det = ux * sz - uz * sx || 1;
    // patches of tall grass, bare places between, and only short stuff where it creeps onto the asphalt
    const pt = .5 + .5 * sin(s * .19 + u * .7 + 2 * sin(u * .45 + s * .031)), edge = out < .12 ? .30 : out < .5 ? .62 : 1, tall = r() < L.tall * (pt > .55 ? 2 : .4) && out > .5 ? 1.9 : 1, far = out > 5 ? 1.35 : 1, h = (.22 + .20 * r() + .13 * pt) * edge * tall * far;
    a.set([o.x, o.y, o.z, r()], i * 4); b.set([(uy * sz - uz * sy) / det, (ux * sy - uy * sx) / det, h, tall > 1 ? L.dry : L.dry * .35], i * 4); if (i % 1300 === 1299) yield;
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tuft.P, 3)); g.setAttribute('aSide', new THREE.Float32BufferAttribute(tuft.Q, 4)); g.setIndex(tuft.I); g.setAttribute('aAt', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aHow', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = n; g.userData.all = n; return g;
}
// further away fewer tufts have to do
export const thin = (g, d) => { g.instanceCount = Math.round(g.userData.all * (stage.q?.().grass ?? 1) * (d < 45 ? 1 : d < 120 ? .5 : d < 220 ? .22 : .10)); };
