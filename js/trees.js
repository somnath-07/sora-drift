// Trees and bushes with a real shape: trunks and boughs that fork, and on them hundreds of small pictures of twigs, each one lit by where it hangs in the crown.
import { THREE, U, COMMON_F, NOISE, DAPPLE, GAP, mat, hex, rng, mix, clamp, sin, cos, abs, max, min, sqrt, PI } from './common.js';
import { LIT, castMat } from './light.js';
import { CLOUDY } from './ground.js';
import { CLEAR } from './plants.js';
import { draw } from './sky.js';
import { Kit, M } from './kit.js';

// ---------- the sheet: twelve twigs and flowers, drawn leaf by leaf. red: how light, green and blue: which way the leaf faces, alpha: leaf or air
const CX = 4, CY = 3, CELL = { broad: [0, 1], small: [2], needle: [3], bloom: [4, 5], ball: [6], fine: [7], daisy: [8], rape: [9], plume: [10], cosmos: [11] };
export function bakeLeaves(R) {
  const L = [], r = rng(5), P = (cell, x, y, a, len, wide, kind, tone, z) => { const cx = cell % CX, cy = cell / CX | 0; L.push([cx + .5 + x * .5, cy + .5 + y * .5, a, len * .5, wide * .5, kind, tone, z, (r() - .5) * 1.7, (r() - .5) * 1.7, r(), cell]); };
  for (let i = 0; i < CX * CY; i++) P(i, 0, 0, 0, 2, 2, 5, i === 4 || i === 5 ? 1 : i === 6 ? .5 : 0, -.1);
  // kind 0 a leaf, 1 a needle, 2 a blossom with five petals, 3 a twig, 4 a small four-petalled flower, 5 the air of a cell, 6 a flower with many petals and a yellow heart, 7 a feather
  const spread = (cell, n, len, wide, kind, o = {}) => { for (let i = 0; i < n; i++) { const t = sqrt((i + .5) / n), a = i * 2.39996 + r() * .7, d = t * (o.R || .74), x = cos(a) * d, y = sin(a) * d * (o.flat || 1), out = Math.atan2(y, x) + (r() - .5) * (o.wild || 1.5), s = .75 + .5 * r(); P(cell, x, y, kind === 2 || kind === 4 ? r() * 6 : out, len * s, wide * s, kind, clamp(.36 + .34 * r() + .22 * t + (y > 0 ? .1 : 0)), t * .2 + r() * .8); } };
  const twigs = (cell, n, R) => { for (let i = 0; i < n; i++) { const a = i / n * 6.283 + r(); P(cell, cos(a) * R * .5, sin(a) * R * .5, a, R, .03, 3, .22, .35); } };
  for (const c of CELL.broad) { twigs(c, 3, .4); spread(c, 210, .20, .095, 0, { R: .84, wild: 3.6 }); }
  spread(2, 240, .15, .072, 0, { R: .86, wild: 3.4 }); for (let i = 0; i < 44; i++) { const a = i * 2.4 + r(), d = sqrt((i + .5) / 44) * .74, x = cos(a) * d, y = sin(a) * d * .86, up = 1.2 + (r() - .5) * 1.6, z = r(); P(3, x - cos(up) * .06, y - sin(up) * .06, up, .20, .022, 3, .25, z); for (let j = 0; j < 26; j++) { const b = up + (r() - .5) * 3.0, q = (r() - .5) * .10; P(3, x + cos(up) * q, y + sin(up) * q, b, .22 + .12 * r(), .017, 1, .20 + .45 * r() + .25 * (y + .5) * .5, z + .02 * r()); } }
  for (const c of CELL.bloom) { twigs(c, 3, .5); spread(c, 210, .125, .125, 2, { R: .86 }); spread(c, 5, .13, .05, 0, { R: .7 }); }
  spread(6, 34, .24, .11, 0, { R: .82 }); spread(6, 120, .13, .13, 4, { R: .56 }); spread(7, 170, .23, .030, 0, { R: .80, wild: .9 });
  // small meadows: stalks from the ground up, and what flowers on them
  const stalks = (cell, n, f) => { for (let i = 0; i < n; i++) { const x = (r() - .5) * 1.3, h = .7 + r() * .95, k = (r() - .5) * .5, X = x + k * h * .5; P(cell, (x + X) / 2, -.92 + h / 2, Math.atan2(h, X - x), h, .016, 1, .34, .3); f(X, -.92 + h, r()); } for (let i = 0; i < 46; i++) { const x = (r() - .5) * 1.7, h = .35 + r() * .55, a = 1.57 + (r() - .5) * .9; P(cell, x + cos(a) * h * .5, -.95 + h / 2, a, h, .045, 0, .25 + .4 * r(), r() * .5); } };
  stalks(8, 17, (x, y) => P(8, x, y, r() * 6, .23, .17, 6, .8, 1)); stalks(9, 15, (x, y) => { for (let i = 0; i < 13; i++) P(9, x + (r() - .5) * .20, y + (r() - .72) * .38, r() * 6, .085, .085, 4, .55 + .3 * r(), 1); }); stalks(10, 11, (x, y) => P(10, x + .05, y - .02, 1.2 + (r() - .5) * .9, .60, .15, 7, .62 + .2 * r(), 1)); stalks(11, 12, (x, y) => P(11, x, y, r() * 6, .28, .22, 2, .6 + .2 * r(), 1));
  const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1), n = L.length, a = new Float32Array(n * 4), b = new Float32Array(n * 4), c = new Float32Array(n * 4); g.index = q.index; g.setAttribute('position', q.attributes.position);
  L.forEach((p, i) => { a.set(p.slice(0, 4), i * 4); b.set(p.slice(4, 8), i * 4); c.set(p.slice(8, 12), i * 4); }); g.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(b, 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(c, 4)); g.instanceCount = n;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: `attribute vec4 aA,aB,aC;varying vec2 vQ;varying vec4 vB,vC;varying float vA,vL;void main(){vQ=position.xy*2.;vB=aB;vC=aC;vA=aA.z;vL=aA.w;float c=cos(aA.z),s=sin(aA.z);vec2 p=vec2(vQ.x*aA.w,vQ.y*max(aB.x,.004))*.5;if(aB.y<.5||aB.y>.5&&aB.y<1.5)p.x+=aA.w*.32;p=mat2(c,s,-s,c)*p;gl_Position=vec4((aA.xy+p)/vec2(${CX}.,${CY}.)*2.-1.,.5-aB.w*.45,1.);}`,
    fragmentShader: `precision highp float;varying vec2 vQ;varying vec4 vB,vC;varying float vA,vL;uniform bool uKind;${NOISE}
     void main(){int k=int(vB.y+.5);float t=vB.z,al=1.;if(k==5){gl_FragColor=uKind?vec4(t,0.,0.,0.):vec4(.5,.5,.5,0.);return;}vec2 g=vC.xy;float x=vQ.x*.5+.5,y=vQ.y;
      if(k==0){float w=pow(sin(3.1416*pow(x,.72)),.85);if(abs(y)>w)discard;float mid=smoothstep(.10,.03,abs(y)),vein=smoothstep(.35,.5,abs(fract(x*6.-abs(y)*1.4)-.5));t+=mid*.10-vein*.05+.14*y*sign(vC.x)-.10*(1.-x);g.y+=y*.6;}
      else if(k==1){if(abs(y)>1.-x*.6)discard;t+=.25*x-.1;}
      else if(k==2){float a=atan(vQ.y,vQ.x),r=length(vQ),p=abs(cos(a*2.5));float e=.52+.46*pow(p,.45)-.10*smoothstep(.985,1.,p);if(r>e)discard;t=mix(t+.18,t-.22,smoothstep(.36,.0,r));t-=.12*smoothstep(.35,.0,p);g+=vQ*.5;}
      else if(k==6){float a=atan(vQ.y,vQ.x),r=length(vQ),p=abs(cos(a*6.));if(r>.80+.18*p)discard;t=r<.30?-9.:t-.18*smoothstep(.4,.0,p);g+=vQ*.4;}
      else if(k==7){float f=vn(vec2(vQ.x*9.,vQ.y*26.+vC.z*9.));if(abs(y)>(1.-x)*.9*smoothstep(0.,.2,x)+.05||f*(.4+abs(y))>.42)discard;t+=.2*(f-.5);}
      else if(k==4){float a=atan(vQ.y,vQ.x),r=length(vQ),p=abs(cos(a*2.));if(r>.55+.42*sqrt(p))discard;t+=.10-.22*smoothstep(.3,.0,p);g+=vQ*.6;}
      vec2 n=g;float c=cos(vA),s=sin(vA);n=mat2(c,s,-s,c)*n;float mark=k==3?0.:k==2||k==4||k==6||k==7?1.:.5;if(t<-5.){gl_FragColor=uKind?vec4(1.,0.,1.,1.):vec4(.6,.5,.5,1.);return;}
      gl_FragColor=uKind?vec4(mark>.75?1.:0.,mark<.25?1.:0.,0.,1.):vec4(clamp(t,.02,.98),n*.28+.5,1.);}`, uniforms: { uKind: { value: false } } })); m.frustumCulled = false;
  const S = 512, sheet = k => new THREE.WebGLRenderTarget(S * CX / k, S * CY / k, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 }), big = sheet(1), kind = sheet(2); const s = new THREE.Scene(), cam = new THREE.Camera(), was = R.getClearColor(new THREE.Color()), wa = R.getClearAlpha(); s.add(m); R.setClearColor(new THREE.Color(.5, .5, .5), 0); for (const t of [big, kind]) { m.material.uniforms.uKind.value = t === kind; R.setRenderTarget(t); R.clear(); R.render(s, cam); } R.setClearColor(was, wa); R.setRenderTarget(null); g.dispose(); m.material.dispose(); big.texture.kind = kind.texture; const drop = big.dispose.bind(big); big.dispose = () => { kind.dispose(); drop(); }; return big;
}

// ---------- how a tree grows. all of them stand on the point 0, one metre is one metre
// a card: middle x y z, size, which way out x y z, how open to the sky (0 the dark heart, 1 the outside), twig, tint
const puff = (T, r, x, y, z, rx, ry, rz, n, size, cells, o = {}) => { for (let i = 0; i < n; i++) { const t = (i + .5) / n, h = 1 - 2 * t, a = i * 2.39996 + r() * .5, q = sqrt(1 - h * h), d = i % 4 === 3 ? .45 : .80 + .22 * r(), nx = cos(a) * q, nz = sin(a) * q; if (o.half && h < -.35) continue; T.cards.push([x + nx * rx * d, max(size * .30, y + h * ry * d), z + nz * rz * d, size * (.8 + .45 * r()), nx, h * .8 + .25, nz, (d < .6 ? .25 : 1) * mix(.55, 1, clamp(h * .6 + .6)), cells[r() * cells.length | 0], (o.tint || 0) + r() * .5]); } };
const limb = (T, P, id = M.bark) => T.wood.use(id, T.bark).tube(P, P[0][3] > .12 ? 8 : 5);
const bough = (r, A, B, r0, r1, n = 5, w = .16) => { const L = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]), P = []; let kx = 0, kz = 0; for (let i = 0; i <= n; i++) { const t = i / n; if (i && i < n) { kx = (r() - .5) * w * L; kz = (r() - .5) * w * L; } else kx = kz = 0; P.push([mix(A[0], B[0], t) + kx, mix(A[1], B[1], Math.pow(t, .85)), mix(A[2], B[2], t) + kz, mix(r0, r1, t)]); } return P; };
const tree = (bark, f, n) => Array.from({ length: n }, (_, k) => { const T = { cards: [], wood: new Kit(), bark }, r = rng(1000 * bark.length + k * 77 + 13); f(T, r, k); return T; });
const tuft = cells => tree('#5b4a3c', (T, r) => { for (let i = 0; i < 3; i++) { const a = r() * 6.3, d = i * .22; T.cards.push([cos(a) * d, .46, sin(a) * d, 1.0 + .2 * r(), 0, 1, 0, .85, cells[0], r()]); } }, 2);
const SHAPES = {
  tree: () => tree('#5e4f42', (T, r) => { // a broad round crown on a stout trunk
    const H = 8, hx = (r() - .5) * .8, hz = (r() - .5) * .8; limb(T, bough(r, [0, -.4, 0], [hx, H * .62, hz], .30, .12, 6, .05)); const n = 9; for (let i = 0; i < n; i++) { const a = i * 2.4 + r(), t = i / n, d = mix(2.3, .5, t) * (.8 + .4 * r()), y = mix(H * .46, H * .86, t), x = hx + cos(a) * d, z = hz + sin(a) * d; limb(T, bough(r, [hx * (.3 + t * .7), H * mix(.26, .56, t), hz * (.3 + t * .7)], [x, y, z], .10, .03, 4, .12)); const s = mix(1.55, 1.25, t) * (.85 + .3 * r()); puff(T, r, x, y, z, s, s * .8, s, 17, 1.15, CELL.broad, { tint: r() * .5 }); } puff(T, r, hx, H * .66, hz, 1.9, 1.7, 1.9, 12, 1.5, CELL.broad); }, 3),
  sakura: () => tree('#4a3a38', (T, r) => { // forks low, spreads wide, and shows its dark boughs between the blossom
    const H = 6.4, n = 5, lean = (r() - .5) * .7; limb(T, bough(r, [0, -.4, 0], [lean * .6, 1.75, 0], .30, .22, 4, .06)); for (let i = 0; i < n; i++) { const a = i / n * 6.283 + r() * .8, d = 2.5 + r() * .9, y = H * (.60 + .20 * r()), E = [lean + cos(a) * d, y, sin(a) * d], P = bough(r, [lean * .6, 1.6, 0], E, .15, .045, 6, .13); limb(T, P); puff(T, r, ...E, 1.35, .75, 1.35, 15, .95, CELL.bloom, { tint: r() * .5 });
      for (let j = 0; j < 3; j++) { const q = P[2 + j], b = a + (j - 1) * 1.1 + (r() - .5), k = 1.0 + r() * .9, F = [q[0] + cos(b) * k, q[1] + .6 + r() * .9, q[2] + sin(b) * k]; limb(T, bough(r, q, F, .05, .018, 3, .16)); puff(T, r, ...F, 1.05, .62, 1.05, 10, .85, CELL.bloom, { tint: r() * .5 }); } }
    for (let i = 0; i < 3; i++) { const a = r() * 6.3, d = .5 + r(); puff(T, r, lean + cos(a) * d, H * (.80 + .12 * r()), sin(a) * d, 1.35, .75, 1.35, 13, .95, CELL.bloom); } }, 3),
  pine: () => tree('#63463a', (T, r, k) => { // bent by the sea wind: pads of needles, one above the other
    const H = 7.6, lean = (k - 1) * .9 + (r() - .5), P = []; for (let i = 0; i <= 8; i++) { const t = i / 8; P.push([lean * t + .35 * sin(t * 5 + k) * t, -.4 + (H - .2) * t, .30 * cos(t * 4 + k * 2) * t, mix(.24, .05, t)]); } limb(T, P);
    for (let i = 0; i < 9; i++) { const t = .34 + .66 * i / 8, q = P[min(8, Math.round(t * 8))], a = i * 2.4 + r() * .6, d = mix(2.3, .25, (t - .34) / .66) * (.8 + .4 * r()), E = [q[0] + cos(a) * d, q[1] + .15 + .25 * r(), q[2] + sin(a) * d], s = mix(1.5, .95, t) * (.85 + .3 * r()); if (i < 8) limb(T, bough(r, [q[0], q[1] - .25, q[2]], E, .075, .025, 4, .10)); puff(T, r, ...E, s, s * .34, s, 24, .85, CELL.needle, { tint: r() * .4 }); } }, 3),
  bush: () => tree('#5b4a3c', (T, r) => { const n = 5; for (let i = 0; i < n; i++) { const a = i * 2.4 + r(), d = i ? .55 + .3 * r() : 0, s = i ? .62 + .2 * r() : .82; puff(T, r, cos(a) * d, .42 + .28 * r(), sin(a) * d, s, s * .72, s, 13, .52, CELL.small, { half: 1, tint: r() * .6 }); } }, 4),
  daisy: () => tuft(CELL.daisy), rape: () => tuft(CELL.rape), plume: () => tuft(CELL.plume), cosmos: () => tuft(CELL.cosmos),
  ball: () => tree('#5b4a3c', (T, r) => { for (let i = 0; i < 4; i++) { const a = i * 2.4 + r(), d = i ? .5 : 0, s = .60 + .15 * r(); puff(T, r, cos(a) * d, .42, sin(a) * d, s, s * .8, s, 12, .46, i % 2 ? CELL.ball : [6, 6, 2], { half: 1, tint: r() * .6 }); } }, 3),
};
let shapes = null;
export const SHAPE = () => shapes ||= Object.fromEntries(Object.entries(SHAPES).map(([k, f]) => [k, f()]));

// ---------- as they are seen: every twig faces the eye, but it is lit as a piece of the crown it belongs to
const LEAF_V = /* glsl */`
attribute vec4 aAt,aOut,aLook;uniform float uTime,uThin;uniform vec3 uEye;varying float vFl;varying vec2 vUv;varying vec3 vW,vN,vR,vU;varying vec4 vL;varying float vS;
void main(){vec3 w=(modelMatrix*vec4(aAt.xyz,1.)).xyz;
#ifdef CAST
 vec3 t=uSun;
#else
 vec3 t=cameraPosition-w;
#endif
 float d=length(uEye-w);t=normalize(t);vFl=aLook.x<5.5?0.:aLook.x<7.5?1.:aLook.x<8.5?2.:aLook.x<9.5?3.:aLook.x<10.5?4.:5.;
 // far away a tree makes do with fewer and larger twigs
 float keep=mix(1.,.30,smoothstep(26.,170.,d))*uThin;if(fract(aLook.z*61.7)>keep){gl_Position=vec4(2.,2.,2.,1.);return;}
 float sz=aAt.w/sqrt(keep),lift=aLook.w;
#ifndef CAST
 sz*=gap(w);
#endif
 vec3 r=normalize(vec3(t.z,0.,-t.x)+vec3(1e-4,0.,0.)),u=cross(t,r);
 // gusts run through the land; the higher a twig hangs, the further it swings
 float gust=.5+.5*sin(uTime*.9+w.x*.05+w.z*.07)+.35*sin(uTime*1.7+w.x*.13);w+=vec3(.10,.0,.06)*gust*lift*.35+(r*sin(uTime*3.1+aLook.z*40.)+u*cos(uTime*2.6+aLook.z*51.))*.022*sz*(.6+gust);
 float a=aLook.z*6.283+.10*sin(uTime*2.3+aLook.z*70.)*(.5+gust);if(aLook.x>7.5){r=normalize(vec3(t.z,0.,-t.x)+vec3(1e-4,0.,0.));u=vec3(0.,1.,0.);a=(sin(uTime*2.1+aLook.z*40.)*.05+gust*.12)*sign(r.x);}vec2 p=position.xy,q=mat2(cos(a),sin(a),-sin(a),cos(a))*p*sz;
 vR=r*cos(a)+u*sin(a);vU=u*cos(a)-r*sin(a);w+=r*q.x+u*q.y;vW=w;vN=aOut.xyz;vL=vec4(aOut.w,aLook.y,aLook.z,d);vUv=(vec2(mod(aLook.x,${CX}.),floor(aLook.x/${CX}.+.001))+p*.97+.5)/vec2(${CX}.,${CY}.);
#ifndef CAST
 vS=dapple(w+uSun*(.35+.25*sz)+aOut.xyz*.15);
#endif
 gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`;
const VHEAD = 'uniform vec3 uSun;';
const LEAF_F = COMMON_F + LIT + CLOUDY + /* glsl */`
varying vec2 vUv;varying vec3 vW,vN,vR,vU;varying vec4 vL;varying float vS;uniform sampler2D uSheet,uKindT;uniform float uCut,uClear;uniform vec3 uLeaf[3],uBloom[12],uBark;varying float vFl;
void main(){clipAt(vW);vec4 t=texture2D(uSheet,vUv);float al=clamp((t.a-.45)/max(fwidth(t.a),1e-4)+.5,0.,1.);al*=smoothstep(mix(.45,1.9,uClear),mix(1.2,4.,uClear),vL.w);if(al<uCut)discard;
 vec3 v=normalize(cameraPosition-vW);vec3 kd=texture2D(uKindT,vUv).rgb;float tone=t.r;
 vec2 g=(t.gb-.5)/.28;vec3 N=normalize(vN),n=normalize(N*1.25+(vR*g.x+vU*g.y)*.75+v*.15);
 vec3 b=mix(uLeaf[0],uLeaf[1],clamp(tone*1.25,0.,1.));b=mix(b,uLeaf[2],smoothstep(.55,1.25,vL.y+tone*.35));int f=int(vFl+.5)*2;vec3 pe=mix(uBloom[f],uBloom[f+1],clamp(tone*.8+vL.y*.35,0.,1.));pe=mix(pe,vec3(.62,.36,.03),kd.b);b*=.55+.75*tone;pe*=.72+.40*tone;b=mix(b,pe,kd.r);b=mix(b,uBark*(.6+tone),kd.g);float thin=1.-kd.g;if(uSnow>.01){float sn=uSnow*smoothstep(-.10,.42,N.y+.55*(tone-.45)+.25*(vL.z-.5));b=mix(b,SNOW*(.72+.34*tone),sn);thin*=1.-sn*.9;}
 float ao=vL.x*(.40+.60*smoothstep(-.7,.75,N.y));ao*=ao*.45+.55;float s=vS*cloudy(vW,vL.w);
 float d=dot(n,uSun),front=max(d*.80+.20,0.)/1.0,back=max(-dot(n,uSun)*.6+.35,0.)*thin;
 vec3 x=b*(uKey*front*s*mix(.30,1.,ao)+dome(n)*ao*.95);
 // light that comes through the leaves: yellower than what they throw back
 float to=pow(max(dot(-v,uSun),0.),4.);x+=b*mix(vec3(1.25,1.2,.5),vec3(1.2,.95,.9),kd.r)*uKey*s*thin*(back*.22+to*mix(.50,.26,kd.r)*mix(.15,1.,ao));
 x+=uKey*spark(n,v,.45)*s*.035*thin;
 gl_FragColor=vec4(haze(film(x),vW),al);}`;
// colours of leaf (dark, light, tips), of blossom, of twigs
const LEAVES = {
  ameagari: { leaf: ['#172c12', '#35591f', '#6a8736'], bloom: ['#f0b8cc', '#fff0f2', '#4a63c4', '#a99ae6', '#e8e4da', '#ffffff', '#d9a514', '#ffe04a', '#b99a72', '#efe0bd', '#c9549a', '#f7b6d8'], bark: '#5a4a3c' },
  hanagumo: { leaf: ['#182c40', '#2f5862', '#5a8a80'], bloom: ['#ea74b2', '#ffc9e4', '#6a6ac0', '#b3a0e0', '#e4dcdc', '#ffffff', '#d9a22a', '#ffdc5a', '#b0909a', '#ecd6cc', '#d0609a', '#ffc4dc'], bark: '#4a3838' },
  yozora: { leaf: ['#1c0f24', '#4a2140', '#8a3c5a'], bloom: ['#8a3a6a', '#d88ab0', '#3a4a8a', '#7a7ac0', '#8a90a8', '#c8d0e8', '#8a6a3a', '#d0a860', '#5a4a6a', '#a090b8', '#8a3a6a', '#d080a8'], bark: '#3a3040' },
  yukiakari: { leaf: ['#12262c', '#22444a', '#3f6a66'], bloom: ['#f0b8cc', '#fff0f2', '#4a63c4', '#a99ae6', '#e8e4da', '#ffffff', '#d9a514', '#ffe04a', '#b99a72', '#efe0bd', '#c9549a', '#f7b6d8'], bark: '#4a3f3c' },
  shiosai: { leaf: ['#182b13', '#39581e', '#6f8234'], bloom: ['#f0b8cc', '#fff0f2', '#4a63c4', '#a99ae6', '#ece8dc', '#ffffff', '#dba818', '#ffe352', '#b8975f', '#ecd9a8', '#d8583a', '#ff9a6a'], bark: '#6a5040' },
};
const L3 = h => { const c = hex(h); return new THREE.Color(c.r ** 2.2, c.g ** 2.2, c.b ** 2.2); };
export function leafMats(C, sheet, lite) {
  const P = LEAVES[C.id], u = { uSheet: { value: sheet }, uKindT: { value: sheet.kind }, uThin: { value: lite ? .55 : 1 }, uClear: CLEAR, uLeaf: { value: P.leaf.map(L3) }, uBloom: { value: P.bloom.map(L3) }, uBark: { value: L3(P.bark) }, uEye: U.uEye };
  return { seen: mat({ alphaToCoverage: true, vertexShader: VHEAD + DAPPLE + GAP + LEAF_V, fragmentShader: LEAF_F, uniforms: u }),
    cast: castMat(VHEAD + LEAF_V, 'precision highp float;varying vec2 vUv;uniform sampler2D uSheet;void main(){if(texture2D(uSheet,vUv).a<.5)discard;gl_FragColor=vec4(1.);}', { defines: { CAST: 1 }, uniforms: { uSheet: u.uSheet, uThin: u.uThin, uSun: U.uSun, uEye: U.uEye } }) };
}
// all leaves of one piece of land as one thing to draw. list: { kind, at: [x, y, z], size: metres high, wide, turn }
export const TALL = { tree: 9.4, sakura: 6.6, pine: 7.8, bush: 1.35, ball: 1.25, daisy: 1, rape: 1, plume: 1, cosmos: 1 };
export function plantLeaves(list, r, kit) {
  const S = SHAPE(); let n = 0; for (const p of list) { const K = S[p.kind]; p.T = K[r() * K.length | 0]; n += p.T.cards.length; } const a = new Float32Array(n * 4), o = new Float32Array(n * 4), l = new Float32Array(n * 4); let k = 0; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3(), t = new THREE.Vector3();
  for (const p of list) { const h = p.size / TALL[p.kind], w = h * (p.wide || 1), c = cos(p.turn), d = sin(p.turn), z = (h + w) / 2, tint = r() * .5; for (const e of p.T.cards) { const x = e[0] * w, y = e[2] * w; a[k] = p.at[0] + x * c - y * d; a[k + 1] = p.at[1] + e[1] * h; a[k + 2] = p.at[2] + x * d + y * c; a[k + 3] = e[3] * z; o[k] = e[4] * c - e[6] * d; o[k + 1] = e[5]; o[k + 2] = e[4] * d + e[6] * c; o[k + 3] = e[7]; l[k] = e[8]; l[k + 1] = e[9] * .7 + tint; l[k + 2] = r(); l[k + 3] = e[1] * h * .12; k += 4; }
    if (kit && p.T.wood.count) kit.stamp(p.T.wood, m.compose(t.set(...p.at), q.setFromAxisAngle(Y, -p.turn), s.set(w, h, w))); }
  const g = new THREE.InstancedBufferGeometry(), Q = new THREE.PlaneGeometry(1, 1); g.index = Q.index; g.setAttribute('position', Q.attributes.position); g.setAttribute('aAt', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aOut', new THREE.InstancedBufferAttribute(o, 4)); g.setAttribute('aLook', new THREE.InstancedBufferAttribute(l, 4)); g.instanceCount = n; return g;
}
