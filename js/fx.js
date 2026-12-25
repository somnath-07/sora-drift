// Everything small that flies: spray off the wet road, petals, leaves, sparks of water, dust. And the traffic and obstacles.
import { THREE, U, COMMON_F, WETNESS, FLAT_V, mat, paint, ink, shadowMat, Pile, at, hex, sin, cos, clamp, PI } from './common.js';
import { EL0, EL1 } from './sky.js';
import { KINDS } from './game.js';
import { LIT, sunny, caster, castMat } from './light.js';
import { Kit } from './kit.js';
import { hurdles, under } from './props.js';
const MAX = 1100, WATER = new URL('../fx/water.webp', import.meta.url).href;
// k: 0 a drop, 1 a puff of dust, 2 a petal or leaf, 3 a sheet of spray, 4 the splash ring, 5 a ripple lying on the water, 6 mist
const SPECK_V = /* glsl */`
uniform float uT;attribute vec4 aAt,aDir,aCol,aEx;varying vec4 vC;varying vec2 vQ,vUp;varying vec3 vW;varying float vK;varying vec4 vE;
void main(){vQ=position.xy*2.;vC=aCol;vK=aDir.w;vE=aEx;vW=aAt.xyz;vUp=vec2(0.,1.);vec4 c=viewMatrix*vec4(aAt.xyz,1.);
 if(vK>4.5&&vK<5.5){vec4 q=vec4(aAt.xyz+vec3(vQ.x,0.,vQ.y)*aAt.w,1.);q.y+=dot(vec2(vQ.x,vQ.y)*aAt.w,aDir.xz)+.012;vW=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;return;}
 vec3 d=mat3(viewMatrix)*aDir.xyz;float l=length(d.xy);vec2 x=l>1e-4?d.xy/l:vec2(1.,0.),y=vec2(-x.y,x.x);float st=aAt.w+l*.5,w=aAt.w;
 if(vK>1.5&&vK<2.5){float a=uT*5.+aAt.x*3.;x=vec2(cos(a),sin(a));y=vec2(-x.y,x.x)*(.35+.65*abs(sin(a*1.3+aAt.y)));float z=smoothstep(.9,2.6,-c.z);st=aAt.w*z;w*=.62*z;}
 if(vK>2.5){if(vK<3.5){float a=aEx.z;vec2 r=vec2(cos(a),sin(a));if(l<1e-4)x=vec2(1.,0.);x=mat2(r.x,r.y,-r.y,r.x)*x;y=vec2(-x.y,x.x);if(y.y<0.)y=-y;c.xy+=x*aAt.w*.80;st=aAt.w;w=aAt.w*(1.+.0*l);}else if(vK<4.5){vec3 u=mat3(viewMatrix)*vec3(0.,1.,0.);y=normalize(u.xy+vec2(1e-4,0.));x=vec2(y.y,-y.x)*aEx.z;st=aAt.w;c.xy+=y*aAt.w*.76;}else{float a=aEx.z+uT*.3*sign(aEx.z);x=vec2(cos(a),sin(a));y=vec2(-x.y,x.x);st=aAt.w;}vUp=vec2(dot(x,vec2(0.,1.)),dot(y,vec2(0.,1.)));}
 c.xy+=x*vQ.x*st+y*vQ.y*w;gl_Position=projectionMatrix*c;vC.a*=vK>2.5?smoothstep(.9,2.3,-c.z):1.;if(vK<1.5&&-c.z<1.9)gl_Position=vec4(2.,2.,2.,1.);}`;
const SPECK_F = COMMON_F + WETNESS + /* glsl */`
float wetAt(vec3 w){return wetness(w.xz);}
varying vec4 vC;varying vec2 vQ,vUp;varying vec3 vW;varying float vK;varying vec4 vE;uniform sampler2D uWater;
float thick(vec2 q,float cell){float c=floor(cell+.5);vec2 o=vec2(mod(c,8.),floor(c/8.));q=clamp(q*.5+.5,.012,.988);return texture2D(uWater,(o+vec2(q.x,1.-q.y))*vec2(.125,.25)).r;}
void main(){float r=length(vQ);
 if(vK>5.5){float m=thick(vQ,vE.x);gl_FragColor=vec4(vC.rgb,m*vC.a);return;}
 if(vK>4.5){float a=vE.y,w=.10+.10*a,e=abs(r-(.94-w))/w,n=.75+.25*sin(atan(vQ.y,vQ.x)*5.+vE.z*7.);if(e>1.)discard;float u=(1.-e*e)*n,s=sign((.94-w)-r);gl_FragColor=vec4(mix(uShade*.55+uHaze*.25,vC.rgb,step(0.,s*(vQ.x*uSun.x+vQ.y*uSun.z)/r+.15)),u*vC.a*wetAt(vW));return;}
 if(vK>2.5){float e=.012,h=vK<3.5?thick(vQ,vE.x):mix(thick(vQ,vE.x),thick(vQ,min(vE.x+1.,15.)),vE.w),hx=vK<3.5?thick(vQ+vec2(e*2.,0.),vE.x):mix(thick(vQ+vec2(e*2.,0.),vE.x),thick(vQ+vec2(e*2.,0.),min(vE.x+1.,15.)),vE.w),hy=vK<3.5?thick(vQ+vec2(0.,e*2.),vE.x):mix(thick(vQ+vec2(0.,e*2.),vE.x),thick(vQ+vec2(0.,e*2.),min(vE.x+1.,15.)),vE.w);
  // the older, the thinner: thin places tear open first and only threads and drops are left
  float fr=vn(vQ*vec2(8.,17.)+vE.x*7.+vE.z)*.58+vn(vQ*vec2(27.,46.)+vE.x*3.)*.42;h*=mix(1.,.45+1.05*fr,smoothstep(.0,.35,vE.y)*.75+.25);float cut=.13+.62*vE.y*vE.y,w=max(fwidth(h),.03),a=smoothstep(cut-w,cut+w,h);if(a<.02)discard;vec2 g=vec2(h-hx,h-hy)*9.;vec3 n=normalize(vec3(g,1.));float up=clamp(dot(n.xy,vUp)*.8+.5,0.,1.),rim=1.-smoothstep(cut,cut+.24,h),core=smoothstep(.35,.95,h);
  vec3 c=mix(mix(uShade*.80+uHaze*.20,mix(uHaze,vec3(.90,.96,1.),.55)*1.04,up),vec3(1.),clamp(.10*core+.50*rim+.60*smoothstep(.62,.92,up),0.,1.));c=mix(c,c*uLight*1.05,.35);gl_FragColor=vec4(min(c,vec3(1.)),a*vC.a*clamp(.10+.34*rim*(.5+fr)+.62*smoothstep(.60,.95,up)*fr+.16*core,0.,.86));return;}
 if(vK>1.5){r=length(vec2(vQ.x,vQ.y*(1.1+.5*vQ.x)));if(r>1.||(vQ.x>.72&&abs(vQ.y)<.16))discard;gl_FragColor=vec4(vC.rgb*(vQ.y>0.?1.:.90),vC.a);return;}
 if(vK>.5){float n=vn(vQ*2.2+vC.a*5.+vW.xz);if(r+n*.55>.35+.85*vC.a)discard;gl_FragColor=vec4(vC.rgb*(vQ.y+n*.6>.15?1.:.84),.94);return;}
 // a drop: round, darker inside, a glint on the sunny side
 float a=1.-smoothstep(.72,1.,r);if(a<.02)discard;gl_FragColor=vec4(mix(vC.rgb*mix(vec3(.80,.90,1.),vec3(1.),smoothstep(.1,.8,r)),vec3(1.),smoothstep(.55,.1,length(vQ-vec2(.25,.30)))),vC.a*a*mix(.42,1.,smoothstep(.25,.9,r)+smoothstep(.45,.1,length(vQ-vec2(.25,.30)))));}`;
export class Specks {
  constructor() {
    const q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); this.a = new Float32Array(MAX * 4); this.d = new Float32Array(MAX * 4); this.c = new Float32Array(MAX * 4); this.e = new Float32Array(MAX * 4);
    for (const [n, x] of [['aAt', this.a], ['aDir', this.d], ['aCol', this.c], ['aEx', this.e]]) { const b = new THREE.InstancedBufferAttribute(x, 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); } g.instanceCount = 0; this.g = g; this.list = []; const map = { value: new THREE.DataTexture(new Uint8Array(4), 1, 1) }; map.value.needsUpdate = true; const get = n => new THREE.TextureLoader().load(WATER, t => { t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 2; map.value = t; }, undefined, () => { if (n) setTimeout(get, 1500, n - 1); }); get(4);
    this.mesh = new THREE.Mesh(g, mat({ transparent: true, depthWrite: false, vertexShader: SPECK_V, fragmentShader: SPECK_F, uniforms: { uT: U.uTime, uWater: map } })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 60;
  }
  add(o) { if (this.list.length < MAX) this.list.push({ t: 0, g: 9, drag: .6, grow: 0, k: 0, a: .9, size: .02, life: .6, stretch: .02, cell: 0, rot: 0, ...o }); }
  step(dt) { const L = this.list; let n = 0; for (let i = 0; i < L.length; i++) { const p = L[i]; p.t += dt; if (p.t > p.life || p.floor !== undefined && p.y < p.floor && p.k < 1.5) continue; const e = Math.exp(-p.drag * dt); p.vx *= e; p.vy = p.vy * e - p.g * dt; p.vz *= e; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.fall) { p.y += p.fall * Math.hypot(p.vx, p.vz) * dt; } L[n++] = p; } L.length = n;
    for (let i = 0; i < n; i++) { const p = L[i], f = p.t / p.life, j = i * 4, k = p.k; this.a.set([p.x, p.y, p.z, p.size * (1 + p.grow * (k > 4.5 && k < 5.5 ? Math.sqrt(f) : f))], j); if (k === 5) this.d.set([p.nx || 0, 0, p.nz || 0, k], j); else if (p.o) this.d.set([p.o.x, p.o.y, p.o.z, k], j); else this.d.set([p.vx * p.stretch, p.vy * p.stretch, p.vz * p.stretch, k], j); this.c.set([p.c.r, p.c.g, p.c.b, p.a * (k === 6 ? clamp(f * 7) * (1 - f) * (1 - f) : k === 5 ? (1 - f) * (1 - f) : k === 4 ? clamp((1 - f) * 5) : k === 3 ? clamp((1 - f) * 4) : k > .5 ? clamp((1 - f) * 2.5) : 1)], j); const fr = k === 4 ? f * 15 : p.cell; this.e.set([k === 4 ? Math.floor(fr) : fr, k === 4 ? f * .45 : f, p.rot, k === 4 ? fr % 1 : 0], j); } this.g.instanceCount = n; for (const k of ['aAt', 'aDir', 'aCol', 'aEx']) this.g.attributes[k].needsUpdate = true; }
}

// ---------- traffic: six freely licensed (CC0) vehicle models from mint.gg, see cars/. the sky they mirror is the real one above the road
const SHOP = {}, CARS_ = new URL('../cars/', import.meta.url).href;
export async function vehicles(tell) {
  let n = 0; const T = new THREE.TextureLoader(), again = async f => { for (let i = 0; ; i++) try { return await f(); } catch (e) { if (i > 1) throw e; await new Promise(r => setTimeout(r, 600)); } };
  await Promise.all(KINDS.map(async ({ n: k }) => {
    const [d, map] = await Promise.all([again(async () => { const r = await fetch(CARS_ + k + '.json'); if (!r.ok) throw Error(r.status); return r.json(); }), again(() => T.loadAsync(CARS_ + k + '.webp').catch(() => { throw Error('picture ' + k); }))]); map.flipY = false; map.anisotropy = 8; map.colorSpace = THREE.NoColorSpace;
    const g = new THREE.BufferGeometry(), F = (a, c, s) => new THREE.BufferAttribute(Float32Array.from(a, x => x * s), c); g.setAttribute('position', F(d.p, 3, 1e-3)); g.setAttribute('normal', F(d.n, 3, 1 / 127)); g.setAttribute('uv', F(d.uv, 2, 1 / 8192)); g.setAttribute('aHub', F(d.w, 1, 1)); g.setIndex(d.i); SHOP[k] = { g, map, d, hubs: d.wheels.map(w => new THREE.Vector3(...w)) }; tell?.(++n / KINDS.length);
  }));
}
const CAR_V = /* glsl */`
attribute float aHub;uniform vec3 uHub[4];uniform float uSpin,uGrow,uDot,uNod;varying vec3 vP,vW,vN,vNo;varying vec2 vUv;
#ifdef FLAT
${FLAT_V.replace('varying vec3 vW;', '')}
#endif
void main(){vec3 p=position,n=normal;vUv=uv;vP=p;vNo=n;if(aHub>.5){vec3 h=uHub[int(aHub)-1];float c=cos(uSpin),s=sin(uSpin);mat2 r=mat2(c,s,-s,c);p.yz=r*(p.yz-h.xy)+h.xy;n.yz=r*n.yz;}else p.y+=uNod*p.z;
 vec4 w=modelMatrix*vec4(p,1.);vN=normalize(mat3(modelMatrix)*n);{float d=length(w.xyz-cameraPosition);w.xyz+=vN*step(1e-6,uGrow)*max(uGrow*clamp(d*.22,.4,4.),uDot*.62*min(d,40.));}
#ifdef FLAT
 gl_Position=flatten(w.xyz);
#else
 vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;
#endif
}`;
const CAR_F = COMMON_F + LIT + /* glsl */`
varying vec3 vP,vW,vN,vNo;varying vec2 vUv;uniform float uGrow,uGone,uStop,uDark;uniform vec3 uTint,uSize;uniform vec4 uLamp;uniform sampler2D uMap,uSkyT;
vec3 above(vec3 d,float blur){vec2 q=vec2(atan(d.x,-d.z)/6.2831853,clamp((degrees(asin(clamp(d.y,-1.,1.)))-(${EL0.toFixed(1)}))/${(EL1 - EL0).toFixed(1)},.01,.99));return textureLod(uSkyT,q,blur).rgb;}
void main(){clipAt(vW);float ga=there(uGone);if(ga<.02)discard;vec4 tx=texture2D(uMap,vUv);vec3 n=normalize(vN),v=normalize(cameraPosition-vW),b=tx.rgb;float gl=max(0.,tx.a*1.3351-.3351),hi=max(b.r,max(b.g,b.b)),lo=min(b.r,min(b.g,b.b));
 // paint of another colour: on the white coupe everywhere the panels are, on the red one wherever it is red. lamps keep theirs
 float lamp;if(uLamp.y>0.){vec2 q=abs(vec2(abs(vP.x)-(uLamp.x+uLamp.y)*.5,vP.y-(uLamp.z+uLamp.w)*.5))-vec2(uLamp.y-uLamp.x,uLamp.w-uLamp.z)*.5+.03;float e=length(max(q,0.))+min(max(q.x,q.y),0.)-.03,w=fwidth(e)+1e-4,on=step(uSize.z*LAMPZ,vP.z)*smoothstep(.35,.55,normalize(vNo).z);lamp=(1.-smoothstep(-w,w,e))*on;float rim=(1.-smoothstep(-w,w,e-.016))*on;b=mix(b,vec3(.12,.13,.17),rim);b=mix(b,mix(vec3(.70,.09,.10),vec3(.93,.45,.16),smoothstep(-w,w,(uLamp.w-uLamp.z)*.22-(vP.y-uLamp.z))),lamp);}
 else lamp=smoothstep(.30,.50,b.r-max(b.g,b.b)*1.05)*step(uSize.z*.44,vP.z)*step(uSize.x*.24,abs(vP.x))*step(uSize.y*.28,vP.y);
#if TINT==1
 b=mix(b,uTint*lo*1.04,smoothstep(.55,.72,lo)*(1.-smoothstep(.12,.22,hi-lo))*(1.-lamp));
#elif TINT==2
 b=mix(b,uTint*hi*1.02,smoothstep(.16,.34,hi-lo)*(1.-lamp));
#endif
 float glass=smoothstep(.62,.80,gl)*smoothstep(.62,.40,hi),clear=0.;
#ifdef TAXI
 // its nose: a grille between two clear lamps with an amber corner, all in one chrome frame. behind, no red beside the lamps
 b=mix(b,vec3(hi),smoothstep(.05,.14,b.r-max(b.g,b.b))*step(uSize.z*.3,vP.z)*step(vP.y,1.2)*(1.-lamp));
 {float on=smoothstep(.35,.55,-normalize(vNo).z)*step(vP.z,-uSize.z*.36),ax=abs(vP.x);vec2 q=vec2(ax,vP.y-.752);float e=max(ax-.795,abs(q.y)-.092),w=fwidth(e)+1e-4;float all=(1.-smoothstep(-w,w,e))*on;
  float bar=smoothstep(.25,.45,abs(fract(q.y*31.)-.5)),lens=smoothstep(-w,w,ax-.44)*(1.-smoothstep(-w,w,ax-.70)),amber=smoothstep(-w,w,ax-.712),post=1.-smoothstep(.006-w,.006+w,min(abs(ax-.43),abs(ax-.706)));
  vec3 f=mix(vec3(.05,.055,.08),vec3(.22,.24,.30),bar*(1.-smoothstep(.02,.10,fwidth(q.y*31.)*.3)));f=mix(f,vec3(.80,.86,.94)-.16*smoothstep(.3,.5,abs(fract(ax*42.)-.5))+.14*smoothstep(.10,.0,length(q-vec2(.57,.01))),lens);f=mix(f,vec3(.95,.52,.16),amber);f=mix(f,vec3(.12,.13,.17),post);
  float rim=(1.-smoothstep(-w,w,e-.014))*on;b=mix(b,vec3(.62,.66,.74),rim);b=mix(b,f,all);clear=all*lens;glass*=1.-rim;}
#endif
#ifdef PANE
 // the window at the back of the cab
 {vec2 q=abs(vP.xy-vec2(0.,1.42))-vec2(.50,.17)+.05;float e=length(max(q,0.))+min(max(q.x,q.y),0.)-.05,w=fwidth(e)+1e-4,on=smoothstep(.4,.6,normalize(vNo).z)*step(-.9,vP.z)*step(vP.z,.3);b=mix(b,vec3(.10,.11,.14),(1.-smoothstep(-w,w,e-.022))*on);glass=max(glass*(1.-on),(1.-smoothstep(-w,w,e))*on);b=mix(b,vec3(.14),glass*on);}
#endif
#ifdef DARKGLASS
 glass=max(glass,smoothstep(.30,.42,gl)*smoothstep(.40,.26,hi)*step(uSize.y*.48,vP.y));
#endif
#if TINT==2
 // its panes are painted a pale grey: above the waist line everything without colour is glass
 {float pane=smoothstep(uSize.y*.50,uSize.y*.53,vP.y)*(1.-smoothstep(.11,.17,hi-lo))*smoothstep(.36,.46,hi)*(1.-smoothstep(.80,.88,hi));glass=max(glass,pane);b=mix(b,b*.45,pane);}
#endif
 b=mix(b,vec3(.10,.16,.24)+b*.25,glass);
 float nv=abs(dot(n,v)),k=dapple(vW+n*.07)*smoothstep(-.02,.10,dot(n,uSun));vec3 c=film(lit(lin(b*mix(1.,.9,step(.8,hi))),n,k,mix(.30,1.,smoothstep(.05,.62,vP.y))*mix(.6,1.,smoothstep(-.8,.3,n.y))));
 vec3 r=reflect(-v,n);float fr=.04+.96*pow(max(0.,1.-nv),4.);vec3 env=r.y>-.05?above(r,3.2-1.6*glass):mix(uShade*.55,uHaze*.6,.4);float shine=mix(.30,1.,smoothstep(.25,.60,gl));
 c=mix(c,env,clamp((fr*.85+.05)*shine*(1.-glass)+glass*(.34+.62*fr),0.,.92));float s=max(dot(r,uSun),0.);c+=uLight*(smoothstep(.990,.9985,s)*1.1+pow(s,60.)*.22)*shine*k;
 c+=vec3(1.,.16,.10)*lamp*(.12+uStop*.75)+uLight*clear*.22+uDark*(vec3(1.7,1.5,1.2)*clear+vec3(1.,.10,.06)*lamp*.9);
 if(uGrow>0.)c=b*uShade*.34;gl_FragColor=vec4(haze(c,vW),ga);}`;
const LAMPS = { hatch: [.46, .76, .66, .88], coupe: [.42, .74, .66, .80], taxi: [.50, .80, .74, .95], camper: [.60, .76, .74, .98], truck: [.46, .70, .47, .575] };   // where the brake lamps sit: across from, to, up from, to, in metres
const PAINTS = { coupe: ['#fff6e4', '#f3c25c', '#86c7d6', '#ef8b78'], hatch: ['#e2524e', '#f0b23e', '#3f86c4', '#e9e6dc'] };
export class Things {
  constructor(game, path) {
    this.game = game; this.path = path; this.group = new THREE.Group(); this.ground = { value: new THREE.Vector4() }; this.solid = sunny.on ? Kit.bold : paint(.1); this.line = ink(.006); this.plain = castMat(); this.shade = shadowMat(`${FLAT_V}void main(){vec4 w=modelMatrix*vec4(position,1.);gl_Position=flatten(w.xyz);}`, { uGround: this.ground }, .58); this.fine = [];
    this.cars = game.cars.map(c => {
      const k = KINDS[c.kind].n, S = SHOP[k], own = PAINTS[k], u = { uHub: { value: S.hubs }, uSpin: { value: 0 }, uNod: { value: 0 }, uStop: { value: 0 }, uGone: { value: 0 }, uMap: { value: S.map }, uLamp: { value: new THREE.Vector4(...(LAMPS[k] || [0, 0, 0, 0])) }, uTint: { value: hex(own ? own[c.tint * own.length | 0] : '#ffffff') }, uSize: { value: new THREE.Vector3(S.d.wide, S.d.high, S.d.len) }, uGround: this.ground }, defs = { TINT: k === 'coupe' ? 1 : k === 'hatch' ? 2 : 0 }; defs.LAMPZ = k === 'truck' ? '.485' : '.36'; if (k !== 'hatch') defs.DARKGLASS = 1; if (k === 'taxi') defs.TAXI = 1; if (k === 'truck') defs.PANE = 1;
      const sm = shadowMat(CAR_V, { ...u, uGrow: { value: 0 } }, .58); sm.defines = { FLAT: 1 }; const m = this.model(S.g, mat({ vertexShader: CAR_V, fragmentShader: CAR_F, side: THREE.DoubleSide, defines: defs, uniforms: { ...u, uGrow: { value: 0 } } }), mat({ vertexShader: CAR_V, fragmentShader: CAR_F, side: THREE.BackSide, defines: defs, uniforms: { ...u, uGrow: { value: .004 } } }), sm); m.visible = false; m.u = u; m.shared = true; if (sunny.on) m.add(under(S.d.wide, S.d.len, .80, u.uGone)); return m; });
    const stand = () => { const B = new Pile(); B.box(.07, .60, .34, 0, .28, 0, '#e8ecf3'); B.box(.12, .06, .55, 0, .03, 0, '#3a4364'); B.cyl(.06, .06, .10, 0, .61, 0, '#ffd23f'); return B.geo(); }, plank = () => { const B = new Pile(); for (let i = 0; i < 9; i++) B.box(2.3 / 9 + .002, .22, .06, -1.15 + (i + .5) * 2.3 / 9, .42, 0, i % 2 ? '#ffffff' : '#ff6a3c'); return B.geo(); };
    const cone = () => { const B = new Pile(); B.box(.36, .035, .36, 0, .018, 0, '#ff6a3c'); B.cyl(.09, .13, .18, 0, .12, 0, '#ff6a3c', 0, 0, 0, 14); B.cyl(.055, .09, .15, 0, .28, 0, '#ffffff', 0, 0, 0, 14); B.cyl(.018, .055, .17, 0, .44, 0, '#ff6a3c', 0, 0, 0, 14); return B.geo(); };
    const rock = () => { const g = new THREE.IcosahedronGeometry(.36, 1), P = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const k = .86 + .22 * sin(v.x * 17 + v.y * 11) * cos(v.z * 13); P.setXYZ(i, v.x * k * 1.15, max0(v.y * k * .85 + .22), v.z * k); } g.computeVertexNormals(); return new Pile().add(g, '#8b93a8').geo(); }, max0 = x => x < 0 ? 0 : x;
    const geo = sunny.on ? hurdles() : { stand: stand(), plank: plank(), cone: cone(), rock: rock() }; this.items = [];
    for (const t of game.things) { const p = path.at(t.s); if (t.kind === 'cones') for (const d of [-.7, 0, .7]) this.items.push({ t, d, m: this.model(geo.cone, this.solid) }); else if (t.kind === 'barrier') for (const d of [-.85, 0, .85]) this.items.push({ t, d, flat: d ? .035 : .03, m: this.model(d ? geo.stand : geo.plank, this.solid) }); else this.items.push({ t, d: 0, m: this.model(geo[t.kind], this.solid) }); }
    this.o = {}; this.reset(game);
  }
  model(g, m, line = this.line, shade = this.shade) { const G = new THREE.Group(), a = new THREE.Mesh(g, m), b = new THREE.Mesh(g, line), c = new THREE.Mesh(g, shade); c.renderOrder = 20; for (const x of [a, b, c]) x.frustumCulled = false; if (sunny.on) { const k = caster(g, this.plain); k.frustumCulled = false; G.add(a, k); } else { G.add(a, b, c); this.fine.push(b, c); } G.rotation.order = 'YXZ'; this.group.add(G); return G; }
  reset(game) { this.game = game; let i = 0; for (const it of this.items) { it.fly = null; } }
  put(m, s, u, turn = 0) { const p = this.path.place(s, u, 0, this.o); m.position.set(p.x, p.y, p.z); m.rotation.set(-Math.atan(p.g) * (turn ? -1 : 1), -p.h + turn, 0); }
  update(dt) {
    const g = this.game, s = g.b.s; g.cars.forEach((c, i) => { const m = this.cars[i]; m.visible = c.on && c.s > s - 14 && c.s < s + 300; if (m.visible) { this.put(m, c.s, c.u, c.dir < 0 ? PI : 0); m.rotation.y += -(c.turn || 0) * c.dir; const now = c.now ?? c.v, a = (now - (m.v ?? now)) / Math.max(dt, 1e-3); m.v = now; const q = 1 - Math.exp(-6 * dt); m.a = (m.a || 0) + (clamp(a, -9, 5) - (m.a || 0)) * q; m.u.uSpin.value = (m.u.uSpin.value - now * dt / .29) % (PI * 2); m.u.uNod.value = clamp(m.a * .0022, -.018, .012); m.u.uStop.value += ((m.a < -.8 || now < .5 ? 1 : 0) - m.u.uStop.value) * q; } });
    let n = 0; for (const t of g.things) { const k = t.kind === 'rock' ? 1 : 3; for (let j = 0; j < k; j++, n++) { const it = this.items[n], m = it.m; m.visible = t.s > s - 12 && t.s < s + 240; if (!m.visible) { it.fly = null; continue; } if (t.hit && t.kind !== 'rock' && !it.fly) { const p = this.path.at(t.s), v = t.v; it.fly = { v: new THREE.Vector3(sin(p.h) * v * .8 + it.d * 5 * cos(p.h), 3 + Math.random() * 3, -cos(p.h) * v * .8 + it.d * 5 * sin(p.h)), w: new THREE.Vector3(Math.random() * 12 - 6, 0, Math.random() * 12 - 6), t: 0 }; if (it.flat) { const c = clamp(v, 6, 18), e = it.d * 1.6; it.fly.v.set(sin(p.h) * c * .62 + e * cos(p.h), it.d ? 1.6 + Math.random() : 2.6, -cos(p.h) * c * .62 + e * sin(p.h)); it.fly.w.set(it.d ? -6 - Math.random() * 3 : -9, it.d ? it.d * 3 : 1.4, it.d ? it.d * 2 : .7); } }
      if (it.fly) { const f = it.fly; f.v.y -= 9.8 * dt; m.position.addScaledVector(f.v, dt); m.rotation.x += f.w.x * dt; m.rotation.y += f.w.y * dt; m.rotation.z += f.w.z * dt; const y = this.path.ground(m.position.x, m.position.z, t.s).y; if (m.position.y < y) { m.position.y = y; f.v.y *= -.4; f.v.multiplyScalar(.7); f.w.multiplyScalar(.6); if (it.flat) { const k = 1 - Math.exp(-14 * dt), lie = -PI / 2 - PI * Math.round((-m.rotation.x - PI / 2) / PI); m.rotation.x += (lie - m.rotation.x) * k; m.rotation.z += -m.rotation.z * k; m.position.y = y + it.flat; } } } else this.put(m, t.s, t.u + it.d, t.kind === 'rock' ? t.s % 6 + .1 : 0); } }
  }
  dispose() { for (const c of this.cars) c.children.forEach(o => o.material.dispose()); this.group.traverse(o => { if (!o.parent?.shared) o.geometry?.dispose(); }); for (const m of [this.solid, this.line, this.shade, this.plain]) m.dispose?.(); }
  mirror(on) { for (const m of this.fine) m.visible = !on; }
}
