// The night: a sky with a last strip of evening in it, a city of lights far below, and the street lamps that take turns to light the road.
import { THREE, U, NOISE, hex, sin, cos, abs, max, min, floor, hypot, D2R } from './common.js';
import { EL0, EL1, full, draw } from './sky.js';
export const GAP_L = 30, OUT = 5.75, IN = 2.7, UP_L = 7.3;   // metres from lamp to lamp, where a post stands, where its light hangs and how high
export const lampSide = i => (((i % 2) + 2) % 2 ? 1 : -1);
// before each picture: the lamps round her. her light comes from the nearest one, so her shadow swings round her as she passes it. half way to the next
// the light goes over from one to the other: the shadow fades and shortens, turns, and comes back, so that nothing ever jumps. far lamps fade in and out
const o = {}, L = [new THREE.Vector3(), new THREE.Vector3()], ORDER = [[0, 1, -1, 2, -2, 3, 4, 5], [1, 0, -1, 2, -2, 3, 4, 5]], soft = (a, b, x) => { x = min(max((x - a) / (b - a), 0), 1); return x * x * (3 - 2 * x); };
export function lamps(path, s, at) {
  const x = s / GAP_L, i0 = floor(x), f = x - i0, t = soft(.30, .70, f), A = U.uLampAt.value, N = ORDER[t < .5 ? 0 : 1];
  for (let n = 0; n < 8; n++) { const k = N[n], i = i0 + k; path.place(i * GAP_L, lampSide(i) * IN, UP_L, o); A[n].set(o.x, o.y, o.z, soft(5, 3.6, k - f) * soft(-2.9, -1.9, k - f)); }
  for (let n = 0; n < 2; n++) { const l = A[N[n]], d = L[n].set(l.x - at.x, max(l.y - at.y, 2), l.z - at.z), h = hypot(d.x, d.z) || 1e-3, a = min(max(Math.atan2(d.y, h), 24 * D2R), 80 * D2R); d.set(d.x / h * cos(a), sin(a), d.z / h * cos(a)); }
  U.uSun.value.copy(L[0]).lerp(L[1], t).normalize(); U.uLampN.value = 1 + abs(2 * t - 1);
}
const PAINT = /* glsl */`
precision highp float;varying vec2 vUv;uniform float uSeed,uHz,uAz;uniform vec3 uS[4],uDusk;
${NOISE}
float ridge(float a,float f,float s){vec3 p=vec3(cos(radians(a)),sin(radians(a)),s)*f;return fbm3(p);}
vec3 tint(float k){return k<.30?vec3(.36,.88,1.):k<.55?vec3(1.,.95,.86):k<.76?vec3(1.,.66,.32):vec3(1.,.42,.80);}
void main(){float a=vUv.x*360.,el=mix(${EL0.toFixed(1)},${EL1.toFixed(1)},vUv.y)-uHz,az=radians(a);vec3 d3=vec3(cos(az),sin(az),0.);
 float da=abs(mod(a-uAz+540.,360.)-180.);
 float e=el+(fbm3(d3*2.6+vec3(0.,0.,el*.05))-.5)*7.*smoothstep(0.,16.,el);
 vec3 c=mix(uS[3],uS[2],smoothstep(0.,8.,e));c=mix(c,uS[1],smoothstep(5.,24.,e));c=mix(c,uS[0],smoothstep(20.,58.,e));
 // where the sun went down
 float side=exp(-pow(da/58.,2.));c=mix(c,uDusk,side*exp(-pow(max(e,0.)/6.5,1.3))*.95);c=mix(c,vec3(1.,.86,.62),side*exp(-pow(max(e,0.)/2.2,2.))*.75);c=mix(c,vec3(.86,.42,.56),side*.40*exp(-pow((e-9.)/5.,2.)));
 {float r=length(vec2(mod(a-uAz+540.,360.)-180.,el-1.5));c=mix(c,vec3(1.,.97,.86),smoothstep(.95,.70,r));c+=vec3(1.,.62,.30)*exp(-r*.55)*.5;}
 // stars, thick in the deep blue
 for(int k=0;k<2;k++){vec2 g=vec2(a*cos(radians(el+uHz)*.8),el)*(k==0?2.2:4.4),i=floor(g),f=fract(g)-.5;float h=h21(i+float(k)*37.);vec2 o=vec2(h21(i+3.1),h21(i+8.7))-.5;float r=length(f-o*.7);float on=step(k==0?.93:.86,h);c+=mix(vec3(.75,.88,1.),vec3(1.,.88,.80),h21(i+5.5))*on*exp(-r*r*(k==0?240.:420.))*(k==0?1.:.55)*smoothstep(7.,24.,el);}
 // wisps drawn out by the wind, darker than the sky, with a warm underside near the evening
 {float w=fbm3(vec3(d3.xy*2.2,el*.10-d3.x*.7)+uSeed),h=fbm3(vec3(d3.xy*9.,el*.9-a*.05)+uSeed*2.);float k=smoothstep(.50,.72,w)*smoothstep(.36,.66,h)*smoothstep(2.,9.,el)*smoothstep(52.,28.,el);c=mix(c,mix(uS[0]*.75,mix(uS[2],uDusk,side*.75),smoothstep(20.,4.,el)),k*.80);}
 // mountains behind the city, one range before the other
 for(int k=0;k<3;k++){float t=float(k),m=(ridge(a,2.4+t*2.1,uSeed+t*9.)-.38)*(9.5-2.4*t)-.3*t;float in_=smoothstep(m+.07,m-.07,el);c=mix(c,mix(mix(uS[2],uDusk,side*.42),uS[0]*.62,.30+.30*t),in_);}
 // the plain: a city as far as one can see, a black bay in it, and long lit roads
 if(el<.12){float g=max(-el,.012),r=.36/tan(radians(g));vec2 p=vec2(sin(az),-cos(az))*r;float far=1.-exp(-r/16.);
  float bay=smoothstep(.50,.56,fbm(p*.21+uSeed*3.)+.10*(fbm(p*1.3)-.5)),dens=smoothstep(.14,.52,fbm(p*.62+uSeed))*(1.-bay);
  vec3 b=mix(vec3(.012,.026,.062),vec3(.05,.10,.21),far);b=mix(b,mix(vec3(.02,.05,.12),uDusk*.40,side*smoothstep(4.,.3,g)),bay);
  float warm=fbm(p*.45+20.);vec3 haze_=mix(vec3(.10,.42,.62),vec3(.62,.30,.36),smoothstep(.42,.60,warm));b+=haze_*dens*(.22+.34*far);
  vec3 add=vec3(0.);
  for(int k=0;k<4;k++){float t=float(k);vec2 q=vec2(a*(k<2?3.4:k<3?5.6:1.35)+t*11.3,log(r)*(k<2?21.:k<3?36.:9.)+t*5.1),i=floor(q),f=fract(q)-.5;float h=h21(i+t*13.),big=k==3?1.:0.;vec2 o=(vec2(h21(i+2.3),h21(i+6.1))-.5)*.7;vec2 z=(f-o)*vec2(1.,mix(1.,1.25,big));float rr=dot(z,z),on=step(1.-dens*(k==3?.34:.80),h);float br=fract(h*57.);
   vec3 col=tint(fract(h21(i+9.4)*.62+warm*.75));add+=col*on*(exp(-rr*mix(34.,20.,big))*(.55+1.2*br*br)+exp(-rr*7.)*.12*big);}
  // roads: strings of amber lights that run together in the distance
  {vec2 w=p+.35*(vec2(fbm(p*.5),fbm(p*.5+9.))-.5);for(int k=0;k<3;k++){float t=float(k);vec2 dr=vec2(cos(t*1.13+.4),sin(t*1.13+.4));float x=dot(w,dr)*(.50+.22*t),y=dot(w,vec2(-dr.y,dr.x));float l=abs(fract(x)-.5)/(.50+.22*t),wd=.010+r*.0022;add+=mix(vec3(1.,.62,.26),vec3(1.,.90,.74),step(1.5,t))*smoothstep(wd,wd*.2,l)*(.45+.75*step(.5,fract(y*9.)))*(1.-bay)*smoothstep(26.,6.,r)*.9;}}
  // lights standing on the water
  if(bay>.01){float s=vn(vec2(a*2.6,3.))*vn(vec2(a*7.5,8.)),t=fbm(vec2(a*1.2,log(r)*26.));add+=tint(fract(floor(a*2.6)*.37))*smoothstep(.32,.62,s)*smoothstep(.40,.65,t)*bay*.55;}
  c=mix(b,mix(uS[3],uDusk,side*.6),smoothstep(.9,.0,g)*.45)+add*mix(1.,.62,far);}
 // towers, some of them wrapped in light
 for(int k=0;k<3;k++){float t=float(k),wv=k==0?1.1:k==1?1.5:2.4,cx=floor(a/wv),h=h21(vec2(cx,4.+t*7.)),clump=smoothstep(.50,.74,vn(vec2(cx*wv*.055+t*7.7+uSeed,t*3.+uSeed)));float top=-1.6-t*2.6+(h*h*h*(5.5+2.2*t)+.9)*clump,fx=fract(a/wv);
  if(clump>.03&&el<top&&el>-3.2-t*4.4&&fx>.10+.2*fract(h*9.)&&fx<.98){vec3 b=mix(vec3(.05,.10,.22),vec3(.02,.035,.085),t*.5);b=mix(b,mix(uS[2],uDusk,side*.5),.20*(1.-t*.5));vec2 q=vec2(fx*(9.+t*3.),el*(9.-t*1.2)),i=floor(q),f=fract(q);float on=step(.52,h21(i+cx*3.+t*51.))*step(.22,f.x)*step(.28,f.y);b+=mix(vec3(1.,.80,.52),vec3(.45,.90,1.),step(.55,h21(vec2(cx,i.y*.2))))*on*(.42+.2*t);
   if(fract(h*31.)>.90){b=mix(b,mix(vec3(1.,.36,.74),vec3(.30,.86,1.),step(.92,fract(h*31.)))*(.55+.45*step(.4,fract(el*5.))),.72);}
   else b+=mix(vec3(1.,.35,.75),vec3(.3,.9,1.),step(.5,fract(h*13.)))*smoothstep(.16,.0,top-el)*.8;c=mix(b,c,smoothstep(-1.6-t*3.2,-3.2-t*4.4,el));}}
 gl_FragColor=vec4(min(c,vec3(1.)),1.);}`;
export function bakeNight(R, C, w) {
  const O = new THREE.WebGLRenderTarget(w, Math.round(w / 4), { depthBuffer: false, wrapS: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 });
  draw(R, full(PAINT, { uSeed: { value: C.seed * .37 }, uHz: { value: C.hz }, uAz: { value: C.duskAz }, uDusk: { value: hex(C.glow[0]) }, uS: { value: C.sky.map(hex) } }), O, false); return O;
}
// one lamp: a tall post with a long arm over the road and a short one behind it
export function post(B, M, T, dir) {
  B.at(T).use(M.zinc, '#5a6272').tube([[0, -.4, 0, .11], [0, .5, 0, .10], [0, 6.6, 0, .062], [dir * .22, 7.22, 0, .055], [dir * .75, 7.52, 0, .048], [dir * 2.7, 7.58, 0, .038]], 8);
  B.use(M.zinc, '#5a6272').tube([[0, 6.6, 0, .05], [-dir * .20, 7.2, 0, .045], [-dir * .6, 7.42, 0, .04], [-dir * 1.3, 7.46, 0, .034]], 7);
  for (const [x, y] of [[dir * 3.0, 7.55], [-dir * 1.5, 7.43]]) { B.use(M.zinc, '#7b8494').box(.92, .10, .30, x, y, 0); B.use(M.glow, '#fff0cf').box(.74, .05, .22, x, y - .065, 0); } B.at(null);
}
