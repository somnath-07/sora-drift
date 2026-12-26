// The world of the sky road: a broken concrete deck high above the clouds, dead towers with their lights still on and
// trees growing out of them, the great tower ahead that light pours from, and the drowned green city far below.
import { THREE, U, COMMON_F, NOISE, mat, Pile, at, rng, hex, mix, clamp, sst, sin, cos, abs, max, min, floor, sign, atan2, PI, ease, hypot, D2R } from './common.js';
import { RHW, START, GATE, SPAN } from './path.js';
import { WALL, OUT, curl } from './skypath.js';
import { AIR, SHEET, CloudField, HEAP, TOWER, BANK, quads } from './skycloud.js';
import { finisher } from './skyshow.js';
import { stage } from './stage.js';
const CH = 100, TOP = curl(WALL), DEEP = 330;      // metres of road in one piece, height of the side walls, metres down to the city
const zero = s => floor(max(0, floor(s / SPAN)) * SPAN / 8) * 8;

// ---------- light up here: cool and green from the open sky, gold from the low sun, and lime from her own wheels
export const LIT = AIR + /* glsl */`
uniform vec3 uGlow,uGlowAt,uFall;uniform float uReach,uSurge;uniform vec4 uSee;uniform vec2 uSee2;
// after a fall nothing may stand between her and whoever looks on: a round hole opens in blocks and leaves, and in a wall if she lies behind it (uSee2.x).
// high up in a leap (uSee2.y) beams and leaves part all along the line from the eye to her and around both
float through(vec3 w){if(uSee.w<.01)return 0.;vec3 a=uSee.xyz-cameraPosition,b=w-cameraPosition;float L=length(a),t=dot(b,a)/L;if(uSee2.y>.5)return uSee.w*(1.-smoothstep(1.4,2.5,length(b-a/L*clamp(t,-.6,L+.6))));return t>L-.30?0.:uSee.w*(1.-smoothstep(.60,1.10,length(b-a/L*max(t,0.))));}
vec3 lamp(vec3 w,vec3 n){vec3 d=uGlowAt-w;float r=dot(d,d);return uGlow*(.30+.70*max(dot(n,d)/sqrt(r+1e-4),0.))/(1.+r*5.);}
vec3 lit(vec3 b,vec3 n,vec3 v,float sun){float d=dot(n,uSun),up=n.y*.5+.5,rim=pow(1.-abs(dot(n,v)),3.)*clamp(-dot(v,uSun)*1.2+.1,0.,1.);
 vec3 c=b*mix(vec3(.50,.86,.80),vec3(1.30,1.62,1.36),up);return c+b*vec3(3.05,2.85,2.05)*smoothstep(-.05,.75,d)*sun+vec3(1.,.86,.52)*rim*.42*sun;}
`;
const SEEN = `float gone=max(smoothstep(uReach*.90,uReach*1.05,l),through(vW));if(there(gone)<.5)discard;`, DECK_SEEN = SEEN.replace('through(vW)', 'au>4.5&&uSee2.x>.01?uSee2.x*through(vW):0.');

// ---------- the deck
const DECK_V = 'attribute vec2 aR;varying vec2 vR;varying vec3 vW,vN;void main(){vR=aR;vN=normal;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}';
const DECK_F = COMMON_F + LIT + /* glsl */`
varying vec2 vR;varying vec3 vW,vN;uniform vec4 uRide,uMe;uniform float uFin;
float line(float x,float w){float p=fwidth(x)*.8+.002;return smoothstep(w+p,w-p,abs(x));}
void main(){float u=vR.x,s=vR.y,au=abs(u),sd=u<0.?-1.:1.;vec3 v=cameraPosition-vW;float l=length(v);v/=l;${DECK_SEEN}vec3 n=normalize(vN);
 // old concrete, brushed along the road: olive where the sun has bleached it, nearly black where water ran
 float big=fbm(vec2(u*.30+3.,s*.032)),mid=fbm(vec2(u*1.2,s*.16)+7.),br=fbm(vec2(u*7.,s*.55)),gr=vn(vR*vec2(44.,3.6))*.7+vn(vR*vec2(90.,21.))*.3;
 vec3 b=mix(vec3(.150,.170,.112),vec3(.325,.325,.205),smoothstep(.30,.68,big*.65+mid*.35));b=mix(b,vec3(.400,.405,.270),smoothstep(.56,.74,mid)*.45);
 b*=.86+.30*(br-.5)+.16*(gr-.5)*smoothstep(16.,2.,l);b=mix(b,b*vec3(.50,.58,.52),smoothstep(.58,.70,fbm(vec2(u*2.4+9.,s*.07)))*.55);
 // the plates it was poured in, patched and cracked
 float jt=abs(fract(s/8.+.5)-.5)*8.,near=smoothstep(110.,20.,l);float j=max(line(jt,.018),max(line(au-1.95,.014),line(u,.010)*.6));
 float hi=max(line(jt-.05,.02),line(au-2.0,.014));float pl=floor(s/8.+.5),r0=h21(vec2(pl,3.)),cx=u-(r0*9.-4.5)-(h21(vec2(pl,5.))-.5)*(s-pl*8.)*.5-.42*(vn(vec2(s*.8,pl))-.5)-.10*(vn(vec2(s*4.3,pl))-.5);float cr=line(cx,.007+.012*vn(vec2(s*1.7,2.)))*step(.52,h21(vec2(pl,9.)));
 b=mix(b,b*.28,max(j*.85,cr*.7)*near);b+=vec3(.10,.10,.05)*hi*near*.5;
 float plate=h21(vec2(floor(s/8.+.5),floor((u+5.85)/3.9)));b*=.90+.20*plate;
 // moss creeps in from both sides, and the walls stand in blue-green shade
 float side=smoothstep(4.0,4.9,au),moss=smoothstep(.47,.60,fbm(vR*vec2(.75,.42)+13.)+.30*smoothstep(3.6,6.4,au)-.17)*smoothstep(2.6,4.4,au);
 b=mix(b,mix(vec3(.095,.160,.085),vec3(.240,.310,.130),br),moss*.62);b=mix(b,vec3(.070,.225,.245)*(.6+.8*mid),side*.80*(1.-moss*.45));
 float rib=line(abs(fract(s/2.+.5)-.5)*2.,.03)*smoothstep(4.5,4.8,au);b*=1.-.45*rib*near;b*=1.-.55*line(au-4.28,.10);
 // long shadows of the towers lie across it
 float sh=smoothstep(.50,.60,fbm(vec2(s*.013+u*.018,u*.05+2.))+.10*(br-.5));float sun=1.-.80*sh;
 vec3 c=lit(b*.55,n,v,sun)*mix(vec3(.76,.80,.98),vec3(.52,.68,.88),sh);
 // against the light every flat thing shines
 {vec3 h=reflect(-v,n);float az=max(dot(normalize(h.xz+1e-5),normalize(uSun.xz)),0.),fr=pow(1.-max(dot(v,n),0.),3.);c+=vec3(.66,.74,.50)*pow(az,14.)*fr*sun*(.75+.5*(br-.5))*.42;c=mix(c,skyAir(h)*vec3(.72,.86,.78),fr*.26*smoothstep(4.,40.,l));}
 // the light of the wheels lies on the road in a lime pool, sharper where the concrete is smooth
 vec3 gl=lamp(vW,n);c+=gl*(.50+.65*br)*vec3(.72,.86,.85);
 // blue energy: two bright lines that mark where the road ends, and loose streams that run together far ahead
 float ln=line(au-3.80,.035+.0009*l),hl=exp(-abs(au-3.80)*7.),beat=.72+.28*sin(s*.8+uTime*22.);
 float d=s-uMe.x,fl=0.,co=0.;for(int i=0;i<4;i++){float k=float(i)+(sd>0.?0.:4.),r1=h21(vec2(k,3.1)),r2=h21(vec2(k,7.7));
  float x=mix(mix(1.9,5.4,r1),.25+r1*1.7,smoothstep(2.,80.,d))+.55*sin(s*.041+k*2.1+uTime*.4)*smoothstep(-4.,30.,d)+.22*sin(s*.12-uTime*.9+k),w=mix(.06,.42,r2*r2)*(1.+.006*l),e=abs(au-x)/w;
  float run=.42+.95*smoothstep(.32,.85,vn(vec2(s*.055+uTime*(3.2+r2*2.),k*9.)));fl+=smoothstep(1.25,.15,e)*run*(.55+.45*r1);co+=smoothstep(.42,.05,abs(e-.62))*run;}
 float live=uMe.w*(.8+.7*uSurge)*smoothstep(-30.,-6.,d+20.);vec3 cy=vec3(.20,.62,.84);
 c=mix(c,cy*1.12,clamp(fl*.78*live,0.,.90));c+=vec3(.42,.80,.90)*co*live*.50;c+=cy*hl*.40*(.6+.8*uSurge);c=mix(c,vec3(.70,.98,1.),clamp(ln*beat,0.,1.)*.96);
 // the finish
 float fd=s-uFin;if(fd>0.&&fd<2.4&&au<3.72){float k=mod(floor(u/.62)+floor(fd/.6),2.);c=mix(c,mix(vec3(.10,.20,.19),vec3(.86,1.,.90),k),.9);}
 gl_FragColor=vec4(air(min(c,vec3(1.35)),vW),1.);}`;

// ---------- blocks, pipes, piers: a colour at every corner, the rest is weather
const ROUGH_V = 'attribute vec3 color;varying vec3 vC,vW,vN,vO;void main(){vC=color;vO=position;vN=mat3(modelMatrix)*normal;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}';
const ROUGH_F = COMMON_F + LIT + /* glsl */`
varying vec3 vC,vW,vN,vO;uniform float uFloor;
void main(){vec3 v=cameraPosition-vW;float l=length(v);v/=l;${SEEN}vec3 n=normalize(vN);float a=fbm(vec2(vO.x+vO.z,vO.y*2.+vO.x*.4)*1.1),g=vn(vec2(vO.x*7.+vO.y*5.,vO.z*7.-vO.y*3.)),dr=vn(vec2((vO.x+vO.z)*3.,vO.y*.4));
 vec3 b=vC*(.62+.62*a+.22*(g-.5)*smoothstep(22.,3.,l));b*=1.-.35*smoothstep(.55,.8,dr)*(1.-abs(n.y));b=mix(b,mix(vec3(.085,.150,.080),vec3(.250,.310,.130),g),smoothstep(.47,.64,a+n.y*.16)*.52);
 float lampy=step(1.,max(vC.r,max(vC.g,vC.b)));vec3 c=lit(b,n,v,1.);c+=lamp(vW,n)*.8;c=mix(c,vC*.75,lampy);
 float low=smoothstep(-6.,-95.,vW.y-uFloor);c=mix(air(c,vW),skyAir(vec3(0.,-.12,0.)-v*vec3(1.,.2,1.)),low*.92);gl_FragColor=vec4(c,1.);}`;

// ---------- towers. their windows are counted out on the wall in metres, whatever the size of the tower
const HOUSE_V = /* glsl */`
attribute float aK;attribute vec4 iAt,iForm,iSize;varying vec3 vW,vN,vL,vM;varying float vK,vS;
uniform vec4 uLow;uniform float uRv[34];uniform float uRz;
#ifdef BELOW
float river(float z){float f=clamp((uRz-z)/44.,0.,32.9);int i=int(f);return mix(uRv[i],uRv[i+1],fract(f));}
#endif
vec3 lean(vec3 p,vec2 a,float k){vec3 x=vec3(a.y,0.,-a.x);float c=cos(k),s=sin(k);return p*c+cross(x,p)*s+x*dot(x,p)*(1.-c);}
void main(){vec3 S=iSize.xyz,p=position*S,n=normalize(normal/S);vL=p;vM=n;vK=aK;vS=iAt.w;float c=cos(iForm.x),s=sin(iForm.x);p.xz=mat2(c,-s,s,c)*p.xz;n.xz=mat2(c,-s,s,c)*n.xz;vec2 a=vec2(cos(iForm.y),sin(iForm.y));p=lean(p,a,iForm.z);n=lean(n,a,iForm.z);
 vec3 o=iAt.xyz;
#ifdef BELOW
 o.xz=mod(o.xz-uLow.xz-cameraPosition.xz+${'700.'},1400.)-700.+cameraPosition.xz;{float d=o.x-river(o.z),w=54.+S.x*.5;o.x+=(d<0.?-1.:1.)*max(0.,w-abs(d));}o.y+=uLow.y;
#endif
 vec4 w=modelMatrix*vec4(p+o,1.);vW=w.xyz;vN=mat3(modelMatrix)*n;gl_Position=projectionMatrix*viewMatrix*w;}`;
const HOUSE_F = COMMON_F + LIT + /* glsl */`
varying vec3 vW,vN,vL,vM;varying float vK,vS;uniform float uFloor,uKeep;
void main(){vec3 v=cameraPosition-vW;float l=length(v);v/=l;
#ifndef BELOW
 float gone=max(smoothstep(uReach*.92,uReach*1.10,l)*(1.-uKeep),through(vW));if(there(gone)<.5)discard;
#endif
 vec3 n=normalize(vN),m=normalize(vM),t=normalize(vec3(m.z,0.,-m.x)+vec3(1e-4,0.,0.));vec2 q=vec2(dot(vL,t)+vS*370.,vL.y);
 float st=fbm(vec2(q.x*.16,q.y*.030)+vS*9.),gr=vn(q*vec2(1.6,.30)),fine=vn(q*vec2(5.,3.)),wall=step(vK,.5)*step(abs(m.y),.5);
 vec3 b=mix(vec3(.080,.112,.092),vec3(.200,.228,.158),smoothstep(.25,.75,st))*(.80+.34*gr+.14*(fine-.5)*smoothstep(90.,20.,l));vec3 add=vec3(0.);float shade=1.;
 // moss and creepers, thick at the ledges
 float ov=smoothstep(.55,.70,fbm(vec2(q.x*.085,q.y*.050)+vS*17.)+.10*(fine-.5));
 if(wall>.5){vec2 g=vec2(2.6,3.5),c=q/g,i=floor(c),f=fract(c);float px=max(fwidth(c.x),fwidth(c.y)),cl=smoothstep(1.3,.45,px);
  float slim=step(.55,h21(i+vS*3.)),x0=mix(.14,.30,slim),x1=mix(.86,.66,slim);vec2 e=fwidth(f)*.6+.004;e=min(e,vec2(.3));
  float pane=smoothstep(x0-e.x,x0+e.x,f.x)*smoothstep(x1+e.x,x1-e.x,f.x)*smoothstep(.20-e.y,.20+e.y,f.y)*smoothstep(.80+e.y,.80-e.y,f.y);float blind=step(h21(i+vS*11.),.26);pane*=1.-blind*.85;
  float r=h21(i+floor(vS*71.)),cc=vn(i*vec2(.16,.085)+vS*50.),on=step(.955-.30*smoothstep(.52,.80,cc),r);
  vec3 rf=reflect(-v,n);vec3 glass=mix(vec3(.030,.060,.058),skyAir(normalize(rf+vec3(0.,.02,0.)))*.62,.14+.55*pow(1.-abs(dot(n,v)),2.));glass*=.75+.5*h21(i+5.);
  // each window sits deep in the wall: dark under its lintel, a lit sill below it
  float lint=smoothstep(.80,.68,f.y)*.5+.5,sill=smoothstep(.115,.150,f.y)*smoothstep(.20,.17,f.y)*step(x0-.05,f.x)*step(f.x,x1+.05);float seam=smoothstep(.045,.0,min(f.y,1.-f.y));
  b*=1.-.34*seam*cl;b+=vec3(.12,.12,.065)*sill*cl;b=mix(b,mix(b*.62,glass*lint,.9),pane*cl+.40*(1.-cl));
  float far1=smoothstep(.9,2.6,px);vec3 warm=mix(vec3(.93,.98,.74),mix(vec3(.62,.98,.94),vec3(1.,.86,.55),step(.5,h21(i+9.))),step(.72,h21(i+2.)));add=warm*on*mix(pane,.42,smoothstep(.45,1.1,px))*(.72+.5*h21(i+1.))*(1.-far1*.92);add+=vec3(.55,.62,.46)*.075*far1;add*=1.-.8*ov;
 }else if(vK>1.5&&vK<2.5)b=vec3(.06,.085,.075);
 b=mix(b,mix(vec3(.066,.116,.066),vec3(.205,.262,.112),fine*.6+gr*.4),ov*.74);
 vec3 c=lit(b,n,v,1.)*(.80+.35*smoothstep(0.,60.,vL.y));c+=add;
 // the falling light shines on whatever stands near it
 {vec2 d=vW.xz-uFall.xz;c+=vec3(.10,.42,.52)*b*mix(9.,3.4,uKeep)*exp(-dot(d,d)*.00045);}
 if(vK>2.5)c=mix(c,vec3(1.,.55,.30),.8*step(.5,fract(uTime*.5+vS)));
#ifdef BELOW
 float low=smoothstep(95.,-6.,vL.y);c=mix(c,skyAir(-v)*vec3(.95,1.05,.95),low*.80);gl_FragColor=vec4(air(c,vW),1.);
#else
 float low=smoothstep(4.,-130.,vW.y-uFloor)*(1.-uKeep);c=mix(mix(c,air(c,vW),mix(1.,.62,uKeep)),skyAir(normalize(vec3(-v.x,-.10,-v.z))),max(low*.94,gone*.9*(1.-uKeep)));gl_FragColor=vec4(c,1.);
#endif
}`;
// a pile whose corners also know what they are: 0 a wall with windows, 1 bare concrete, 2 steel, 3 a warning light
class House extends Pile { constructor() { super(); this.k = []; } put(k, g, m) { const n = this.p.length / 3; this.add(g, '#fff', m); for (let i = n; i < this.p.length / 3; i++) this.k.push(k); return this; } bx(k, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) { return this.put(k, new THREE.BoxGeometry(w, h, d), at(x, y, z, rx, ry, rz)); }
  end() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(this.k, 1)); g.setIndex(this.i); return g; } }
// everything is one wide, one high and one deep, and is stretched where it stands. small parts are made for a tower 34 by 230 by 26
const mast = (B, x, z, y, h, w = .010) => { B.bx(2, w, h, w * 1.3, x, y + h / 2, z); B.bx(2, w * 3.4, .004, w * .8, x, y + h * .62, z); B.bx(2, w * 2.4, .003, w * .8, x, y + h * .80, z); B.bx(3, w * 1.5, .004, w * 2, x, y + h, z); };
function houses() {
  const r = rng(77), out = [];
  const ribs = (B, w, d, y0, y1, n, z0 = 0, x0 = 0) => { for (let i = 0; i <= n; i++) for (const o of [-1, 1]) B.bx(1, .020, y1 - y0, .030, x0 + (i / n - .5) * w, (y0 + y1) / 2, z0 + o * d / 2); for (const o of [-1, 1]) for (let i = 0; i <= 2; i++) B.bx(1, .026, y1 - y0, .024, x0 + o * w / 2, (y0 + y1) / 2, z0 + (i / 2 - .5) * d); };
  const ledges = (B, w, d, y0, y1, n, z0 = 0, x0 = 0) => { for (let i = 0; i < n; i++) { const y = y0 + (y1 - y0) * (i + .5 * r()) / n, o = .03 + .05 * r(); B.bx(1, w + o, .0035 + .004 * r(), d + o, x0, y, z0); } };
  const roof = (B, w, d, y, x0 = 0, z0 = 0, n = 9) => { for (let i = 0; i < n; i++) { const a = .05 + r() * .16, h = .006 + r() * .024; B.bx(r() < .5 ? 1 : 2, a, h, .06 + r() * .2, x0 + (r() - .5) * (w - a), y + h / 2, z0 + (r() - .5) * (d - .2)); } };
  const pods = (B, w, d, n) => { for (let i = 0; i < n; i++) { const o = r() < .5 ? -1 : 1, s = .10 + r() * .16, y = .18 + r() * .66; if (r() < .55) B.bx(r() < .6 ? 0 : 1, s, .02 + r() * .05, .10 + r() * .1, (r() - .5) * (w - s), y, o * (d / 2 + .04)); else B.bx(r() < .6 ? 0 : 1, .08 + r() * .08, .02 + r() * .05, s * 1.6, o * (w / 2 + .035), y, (r() - .5) * (d - s * 1.6)); } };
  { const B = new House(); B.bx(0, .86, .84, .84, 0, .42, 0); B.bx(0, .66, .10, .66, -.04, .89, 0); B.bx(1, .92, .010, .90, 0, .842, 0); B.bx(1, .70, .008, .70, -.04, .943, 0); ribs(B, .86, .84, 0, .85, 5); ledges(B, .86, .84, .04, .83, 9); roof(B, .84, .82, .847); roof(B, .62, .6, .945, -.04); pods(B, .86, .84, 11); mast(B, .18, .1, .947, .16); mast(B, .10, -.12, .947, .09, .007); B.bx(2, .05, .82, .06, .455, .41, .22); out.push(B); }
  { const B = new House(), w = .46; B.bx(0, w, 1, .8, -.25, .5, 0); B.bx(0, w, .80, .72, .26, .40, .04); ribs(B, w, .8, 0, 1, 3, 0, -.25); ribs(B, w, .72, 0, .8, 3, .04, .26); ledges(B, w, .8, .05, .97, 8, 0, -.25); ledges(B, w, .72, .05, .77, 6, .04, .26); for (const y of [.22, .43, .64]) { B.bx(0, .16, .032, .36, .01, y, 0); B.bx(1, .20, .006, .42, .01, y - .018, 0); } roof(B, w, .8, 1, -.25); roof(B, w, .7, .8, .26); mast(B, -.32, .1, 1, .17); mast(B, .34, -.1, .80, .10); pods(B, .9, .78, 7); out.push(B); }
  { // broken off: the top hangs in splinters, floors lie open
    const B = new House(); B.bx(0, .84, .66, .84, 0, .33, 0); ribs(B, .84, .84, 0, .70, 4); ledges(B, .84, .84, .04, .65, 8); const n = 6; for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const h = .02 + .27 * r() * r() + (i < 2 ? .10 : 0) + (k === 0 ? .04 : 0); B.bx(r() < .8 ? 0 : 1, .84 / n * 1.02, h, .84 / 4 * 1.02, (i + .5) / n * .84 - .42, .66 + h / 2, (k + .5) / 4 * .84 - .42); }
    for (let i = 0; i < 9; i++) B.bx(1, .2 + r() * .3, .0045, .3 + r() * .4, (r() - .5) * .8, .70 + i * .022, (r() - .5) * .6, r() * .3, 0, (r() - .5) * .10); for (let i = 0; i < 16; i++) B.bx(2, .006, .05 + r() * .1, .008, (r() - .5) * .8, .74 + r() * .16, (r() - .5) * .8, 0, (r() - .5) * .5, (r() - .5) * .5); pods(B, .84, .84, 10); mast(B, -.3, .2, .90, .12); out.push(B); }
  { // the great one: eight-sided, swelling in the middle, hung in the air like a lantern
    const B = new House(), R = [[0, .25], [.035, .40], [.10, .46], [.50, .50], [.84, .47], [.93, .40], [.955, .30]]; for (let i = 0; i < R.length - 1; i++) { const g = new THREE.CylinderGeometry(R[i + 1][1] * 1.082, R[i][1] * 1.082, R[i + 1][0] - R[i][0], 8, 1, false, PI / 8).toNonIndexed(); g.computeVertexNormals(); B.put(i === 0 || i > 4 ? 1 : 0, g, at(0, (R[i][0] + R[i + 1][0]) / 2, 0)); }
    for (let i = 0; i < 15; i++) { const y = .05 + i * .059, k = R.findIndex(q => q[0] > y), a = R[k - 1], b = R[k], t = (y - a[0]) / (b[0] - a[0]), q = mix(a[1], b[1], t) * 1.082; const g = new THREE.CylinderGeometry(q + .012, q + .012, .0045 + .006 * (i % 3 === 0), 8, 1, false, PI / 8).toNonIndexed(); g.computeVertexNormals(); B.put(1, g, at(0, y, 0)); }
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; B.bx(1, .035, .74, .035, sin(a) * .505, .47, cos(a) * .505, a); B.bx(2, .030, .16, .030, sin(a) * .33, .99, cos(a) * .33, a); } roof(B, .5, .5, .955, 0, 0, 12); mast(B, .20, .04, .97, .30, .016); mast(B, .13, -.10, .97, .19, .010); mast(B, -.22, .06, .97, .12, .010); for (let i = 0; i < 9; i++) { const a = r() * 6.28; B.bx(2, .010, .10 + r() * .12, .010, sin(a) * .3, -.05, cos(a) * .3); } out.push(B); }
  return out.map(b => b.end());
}

// ---------- leaves: trees, bushes and hanging creepers, each a picture that turns to face the camera
const LEAF_V = /* glsl */`
attribute vec4 aAt,aRect,aLook;varying vec2 vUv,vQ;varying vec4 vL;varying vec3 vW,vS;uniform vec3 uSun;uniform float uTime;
void main(){vec2 q=position.xy;vQ=q+.5;vL=aLook;vec3 c=(modelMatrix*vec4(aAt.xyz,1.)).xyz,d=c-cameraPosition;d.y=0.;d=normalize(d+1e-4);vec3 r=normalize(cross(d,vec3(0.,1.,0.)));float sw=aLook.z>.5?(1.-vQ.y):vQ.y;sw*=sw*sin(uTime*1.7+aAt.x*.4+aAt.z*.3)*.030;
 vUv=mix(aRect.xw,aRect.zy,vec2(aLook.x>0.?vQ.x:1.-vQ.x,vQ.y));vS=vec3(dot(uSun,r)*sign(aLook.x),uSun.y,-dot(uSun,d));vec3 w=c+r*(q.x+sw)*aAt.w*abs(aLook.x)+vec3(0.,(aLook.z>.5?q.y-.5:q.y+.5)*aAt.w,0.);vW=w;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`;
const LEAF_F = COMMON_F + LIT + /* glsl */`
varying vec2 vUv,vQ;varying vec4 vL;varying vec3 vW,vS;uniform sampler2D uLeaf;uniform float uFloor;
void main(){vec4 t=texture2D(uLeaf,vUv);vec2 z=fwidth(vUv)*vec2(2048.,1024.);float a=t.a*(1.+.30*log2(max(1.,max(z.x,z.y))));if(a<.18)discard;vec3 v=cameraPosition-vW;float l=length(v);v/=l;${SEEN}
 float back=clamp(-vS.z*.8+.2,0.,1.),s=clamp(vS.x*.75+.5,0.,1.),k=mix(t.r,t.g,s)*mix(.95,.55,back)+t.b*mix(.25,.62,back)-.10-vL.y;
 vec3 c=mix(vec3(.055,.105,.075),vec3(.115,.200,.085),smoothstep(0.,.26,k));c=mix(c,vec3(.265,.375,.125),smoothstep(.22,.50,k));c=mix(c,vec3(.560,.620,.230),smoothstep(.46,.74,k));c=mix(c,vec3(.93,.90,.52),smoothstep(.70,1.0,k));
 c+=lamp(vW,vec3(0.,1.,0.))*.7*(.3+k);float low=smoothstep(4.,-130.,vW.y-uFloor);c=mix(air(c,vW),skyAir(normalize(vec3(-v.x,-.10,-v.z))),low*.94);gl_FragColor=vec4(c,smoothstep(.28,.62,a));}`;

// ---------- the light that falls from the great tower and runs down to the road
const FALL_V = /* glsl */`
attribute vec4 aS;varying vec2 vQ;varying vec4 vS;varying vec3 vW;uniform vec3 uTopP,uMidP,uEndP,uSideA,uSideB;uniform float uTime;
vec3 run(float t,float x,float z){vec3 a=uTopP+uSideA*x*21.,m=uMidP+uSideA*x*20.+vec3(0.,9.*z,0.),e=uEndP+uSideB*x*4.6;if(t<.5)return mix(a,m,t*2.);float k=(t-.5)*2.;vec3 c1=m-vec3(0.,(m.y-e.y)*.86,0.),c2=e+(m-e)*vec3(.38,.02,.38);float j=1.-k;return j*j*j*m+3.*j*j*k*c1+3.*j*k*k*c2+k*k*k*e;}
void main(){vS=aS;float t=position.x;vQ=vec2(t,position.y);float x=aS.x+.045*sin(uTime*.7+aS.y*20.+t*7.);vec3 p=run(t,x,aS.y),q=run(t+.012,x,aS.y),d=normalize(q-p),v=normalize(cameraPosition-p),r=normalize(cross(d,v));float w=aS.z*mix(1.,.45,smoothstep(.45,1.,t));vec3 g=p+r*position.y*w;vW=g;gl_Position=projectionMatrix*viewMatrix*vec4(g,1.);}`;
const FALL_F = COMMON_F + AIR + /* glsl */`
varying vec2 vQ;varying vec4 vS;varying vec3 vW;uniform float uSurge;
void main(){float e=abs(vQ.y),wide=step(6.,vS.z);float run=vn(vec2(vQ.x*mix(26.,60.,vS.y)-uTime*(2.6+2.*vS.w),vS.y*90.)),dash=smoothstep(.35,.9,run);float a=mix(smoothstep(1.,.0,e)*.42+smoothstep(.34,.10,e),pow(1.-e,2.)*.40,wide);
 a*=(1.+.7*smoothstep(.5,.8,vQ.x))*mix(.35+.85*dash,.75+.25*run,wide)*vS.w*smoothstep(.0,.10,vQ.x)*smoothstep(1.,.93,vQ.x);vec3 c=mix(vec3(.16,.60,.80),vec3(.72,.98,1.),smoothstep(.45,.0,e)*(1.-wide)*dash);float l=length(cameraPosition-vW);gl_FragColor=vec4(c*a*(1.-far(l)*.55)*(.85+.5*uSurge),1.);}`;

// ---------- far below: woods where streets were, and a river that burns with light
const DEEP_V = 'varying vec3 vW;uniform vec4 uLow;void main(){vec3 p=vec3(position.x*1450.+cameraPosition.x,uLow.y,position.y*1450.+cameraPosition.z);vW=p;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}';
const DEEP_F = COMMON_F + LIT + /* glsl */`
varying vec3 vW;uniform vec4 uLow;uniform float uRv[34];uniform float uRz;
float river(float z){float f=clamp((uRz-z)/44.,0.,32.9);int i=int(f);return mix(uRv[i],uRv[i+1],fract(f));}
float wood(vec2 p){return fbm(p*.052)*.62+vn(p*.21)*.26+vn(p*.62)*.12;}
void main(){vec3 v=cameraPosition-vW;float l=length(v);v/=l;vec2 p=vW.xz+uLow.xz;float h=wood(p),hx=wood(p+vec2(2.2,0.)),hz=wood(p+vec2(0.,2.2));vec3 n=normalize(vec3((h-hx)*3.4,1.,(h-hz)*3.4));
 float d=dot(n,normalize(uSun*vec3(1.,.8,1.)))*.5+.5,k=smoothstep(.30,.92,d*.62+h*.55-.12);vec3 c=mix(vec3(.070,.155,.120),vec3(.165,.300,.150),smoothstep(.15,.5,k));c=mix(c,vec3(.44,.56,.24),smoothstep(.45,.75,k));c=mix(c,vec3(.90,.86,.46),smoothstep(.74,1.,k)*.75);
 float gap=smoothstep(.40,.32,h);c=mix(c,vec3(.20,.46,.44),gap*.55);c+=vec3(.95,.95,.65)*step(.955,h21(floor(p*.42)))*smoothstep(.45,.36,h)*.5;
 float x=abs(vW.x-river(vW.z)+16.*(fbm(vec2(p.y*.018,3.))-.5)*2.+7.*(vn(vec2(p.y*.09,8.))-.5)),fl=fbm(vec2(vW.x*.10,p.y*.030-uTime*.10))*.6+vn(vec2(vW.x*.33,p.y*.12-uTime*.5))*.4;float w=smoothstep(30.,20.,x),core=smoothstep(20.,3.,x+fl*10.);
 c+=vec3(.12,.34,.27)*smoothstep(95.,22.,x);c=mix(c,mix(vec3(.24,.66,.62),vec3(.80,1.,.86),smoothstep(.35,.75,fl+core*.30)),w*.92);c+=vec3(.55,.50,.30)*core*w*smoothstep(.40,.7,fl);
 {vec2 a=normalize(-v.xz+1e-5);float g=pow(max(dot(a,normalize(uSun.xz)),0.),5.)*smoothstep(-.95,-.25,-v.y);c=mix(c,c*vec3(1.55,1.32,.80)+vec3(.26,.20,.06),g*.8);}
 gl_FragColor=vec4(air(c,vW),1.);}`;
const RAY_V = 'attribute vec4 aAt,aLook;varying vec2 vQ;varying float vA;uniform vec4 uLow;uniform vec3 uSun;void main(){vQ=position.xy+.5;vA=aLook.x;vec3 o=aAt.xyz;o.xz=mod(o.xz-uLow.xz-cameraPosition.xz+500.,1000.)-500.+cameraPosition.xz;o.y=uLow.y;vec3 d=normalize(vec3(uSun.x,uSun.y*1.6,uSun.z)),v=normalize(cameraPosition-o),r=normalize(cross(d,v));vec3 p=o+d*vQ.y*aLook.y+r*position.x*aAt.w*(1.+vQ.y);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}';
const RAY_F = 'precision highp float;varying vec2 vQ;varying float vA;void main(){float e=abs(vQ.x-.5)*2.,a=pow(1.-e,2.)*smoothstep(0.,.12,vQ.y)*smoothstep(1.,.35,vQ.y);gl_FragColor=vec4(vec3(1.,.92,.58)*a*vA,1.);}';
const MOTE_V = 'attribute vec4 aM;varying vec3 vC;uniform float uTime,uPx,uSurge;void main(){vec3 B=vec3(34.,16.,46.);vec3 p=aM.xyz*B+vec3(sin(uTime*.6+aM.w*40.)*.5+uTime*.35,uTime*(.25+.5*aM.w)*(aM.w>.7?1.:-.6),cos(uTime*.5+aM.w*30.)*.5);p=mod(p-cameraPosition-vec3(0.),B)-B*.5+cameraPosition;vec4 c=viewMatrix*vec4(p,1.);float l=-c.z;vC=mix(aM.w>.55?vec3(1.,.90,.52):vec3(.60,1.,.66),vec3(.55,.95,1.),step(.86,aM.w))*smoothstep(23.,12.,l)*smoothstep(.5,1.6,l)*(.45+.55*sin(uTime*3.+aM.w*90.));gl_Position=projectionMatrix*c;gl_PointSize=uPx*(.014+.026*fract(aM.w*17.))/max(l,.3);}';
const MOTE_F = 'precision highp float;varying vec3 vC;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vC*(smoothstep(1.,.0,r)*.55+smoothstep(.45,.2,r)*.8),1.);}';
// the wall of light that catches her at the edge, and the curtain in a gate
const VEIL_V = 'attribute vec2 aR;varying vec2 vR;varying vec3 vW;void main(){vR=aR;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}';
const WALL_F = COMMON_F + /* glsl */`varying vec2 vR;varying vec3 vW;uniform vec4 uHit;void main(){float d=abs(vR.y-uHit.x),a=uHit.z*step(0.,vR.x*uHit.y)*exp(-d*d*.045),h=fract(abs(vR.x));vec2 q=vec2(vR.y*2.2,h*3.6),i=floor(q);q.x+=.5*mod(i.y,2.);vec2 f=abs(fract(q)-.5);float net=smoothstep(.36,.49,max(f.x,f.y)),wave=smoothstep(.25,.0,abs(d-(1.-uHit.w)*7.));gl_FragColor=vec4(mix(vec3(.18,.72,.95),vec3(.85,1.,1.),net*.6+wave)*a*(.16+.75*net+.9*wave)*smoothstep(1.,.35,h),1.);}`;
const GATE_F = COMMON_F + AIR + /* glsl */`varying vec2 vR;varying vec3 vW;uniform vec3 uTint;void main(){float x=vR.x,y=vR.y,l=length(cameraPosition-vW),a=vn(vec2(x*3.1,y*.35+uTime*3.2))*.6+vn(vec2(x*9.,y*.7+uTime*5.))*.4,e=smoothstep(1.,.86,abs(x)/6.7);float s=smoothstep(.42,.86,a)*(.35+.65*smoothstep(11.,0.,y))+.10;gl_FragColor=vec4(uTint*s*e*smoothstep(13.,9.,y)*smoothstep(1.5,9.,l)*.85*(1.-far(l)*.5),1.);}`;
const glowMat = (vertexShader, fragmentShader, uniforms) => mat({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });

// a strip along the road: cols are places across it, each [metres to the right, metres up from the ground there]
function strip(path, s0, s1, ds, cols, z = 0, plain = false) {
  const P = [], N = [], R = [], I = [], rows = Math.round((s1 - s0) / ds) + 1, n = cols.length, o = {}, a = new THREE.Vector3(), b = new THREE.Vector3(), q = {}, put = (s, u, up, o) => { if (abs(u) <= WALL || !plain) return path.place(s, u, up, o); const p = path.at(s, o), c = cos(p.h), m = sin(p.h); o.x += c * u; o.z += m * u; o.y += -path.bank(s) * u + up; return o; };
  for (let r = 0; r < rows; r++) { const s = s0 + r * ds; for (const [u, up] of cols) { put(s, u, up, o); P.push(o.x, o.y, o.z); R.push(u, s - z); if (plain) { N.push(0, 1, 0); continue; } const e = u > 0 ? -.12 : .12; path.place(s, u + e, 0, q); a.set(q.x - o.x, q.y - o.y, q.z - o.z); path.place(s + .5, u, 0, q); b.set(q.x - o.x, q.y - o.y, q.z - o.z); a.cross(b).normalize(); if (a.y < 0) a.negate(); N.push(a.x, a.y, a.z); } }
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < n - 1; c++) { const k = r * n + c; I.push(k, k + 1, k + n, k + 1, k + n + 1, k + n); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(R, 2)); g.setIndex(I); g.computeBoundingSphere(); return g;
}
const both = a => [...a.map(([u, y]) => [-u, y]).reverse(), ...a], DECK = both([[.001, 0], [1.3, 0], [2.6, 0], [RHW, 0], [4.3, 0], [4.7, 0], [5.1, 0], [5.45, 0], [5.8, 0], [6.1, 0], [6.35, 0], [6.55, 0], [6.62, 0], [OUT, 0]]);
const HULL = [[-OUT, TOP], [-OUT - .10, TOP - .50], [-OUT - .32, TOP - .62], [-OUT - .32, -.55], [-6.5, -1.5], [-3.4, -2.3], [-3.0, -3.3], [3.0, -3.3], [3.4, -2.3], [6.5, -1.5], [OUT + .32, -.55], [OUT + .32, TOP - .62], [OUT + .10, TOP - .50], [OUT, TOP]];

export class SkyCity {
  constructor(R, path, C, sheet, mirror, res, lite) {
    this.path = path; this.C = C; this.lite = lite; this.group = new THREE.Group(); this.noMirror = new THREE.Group(); this.group.add(this.noMirror); this.chunks = []; this.dry = true; this.res = res; this.t = 0;
    const V4 = THREE.Vector4, V = THREE.Vector3; this.thick = { value: 1 / 640 }; this.far = { value: lite ? 300 : 430 }; this.floor = { value: 0 }; this.surge = { value: 0 }; this.fallAt = { value: new V(0, 0, -1e5) }; this.hit = { value: new V4(0, 1, 0, 0) }; this.ground = { value: new V4(0, 1, 0, 0) }; this.low = { value: new V4(0, -DEEP, 0, 0) }; this.rv = { value: new Float32Array(34) }; this.rz = { value: 0 }; this.moved = new V();
    const share = this.share = { uThick: this.thick, uReach: this.far, uFloor: this.floor, uSurge: this.surge, uFall: this.fallAt, uKeep: { value: 0 }, uLow: this.low, uRv: this.rv, uRz: this.rz, uSee: this.see = { value: new V4() }, uSee2: this.see2 = { value: new THREE.Vector2() } };
    this.roadMat = mat({ vertexShader: DECK_V, fragmentShader: DECK_F, uniforms: { ...share, uRide: { value: new V4() }, uFin: { value: path.finish }, uMe: { value: new V4(0, 0, 0, 1) } } });
    this.rough = mat({ vertexShader: ROUGH_V, fragmentShader: ROUGH_F, uniforms: share }); this.house = mat({ vertexShader: HOUSE_V, fragmentShader: HOUSE_F, uniforms: share }); this.great = mat({ vertexShader: HOUSE_V, fragmentShader: HOUSE_F, uniforms: { ...share, uKeep: { value: 1 } } }); this.under = mat({ vertexShader: HOUSE_V, fragmentShader: HOUSE_F, defines: { BELOW: 1 }, uniforms: share });
    this.leaf = mat({ alphaToCoverage: true, vertexShader: LEAF_V, fragmentShader: LEAF_F, uniforms: { ...share, uLeaf: SHEET.leaf } }); this.wallM = glowMat(VEIL_V, WALL_F, { uHit: this.hit }); this.gateM = glowMat(VEIL_V, GATE_F, { ...share, uTint: { value: path.endless ? hex('#5fe0ff') : hex('#ffe9a0') } });
    this.geos = houses(); this.part = { value: 0 }; this.clouds = new CloudField(this.thick, this.part); this.group.add(this.clouds.mesh); this.below(); this.beacon(); this.dust(); this.finish_ = finisher(this);
    if (path.endless) return; const r = rng(C.seed + 100); for (let s0 = -50; s0 < path.length - CH; s0 += CH) { const it = this.piece(s0, r), c = this.job = { s0, s1: s0 + CH }; let q; do q = it.next(); while (!q.done); c.G = q.value; this.group.add(c.G); this.chunks.push(c); } this.job = null;
  }
  // stands of towers: one mesh for each shape, `list` says where each one stands: [shape, x, y, z, wide, high, deep, turned, lean towards, lean, number]
  stand(list, m, G) {
    this.geos.forEach((g, k) => { const L = list.filter(t => t[0] === k); if (!L.length) return; const q = new THREE.InstancedBufferGeometry(); q.index = g.index; for (const n in g.attributes) q.setAttribute(n, g.attributes[n]); const a = new Float32Array(L.length * 4), f = new Float32Array(L.length * 4), z = new Float32Array(L.length * 4); L.forEach((t, i) => { a.set([t[1], t[2], t[3], t[10]], i * 4); f.set([t[7], t[8], t[9], 0], i * 4); z.set([t[4], t[5], t[6], 0], i * 4); }); q.setAttribute('iAt', new THREE.InstancedBufferAttribute(a, 4)); q.setAttribute('iForm', new THREE.InstancedBufferAttribute(f, 4)); q.setAttribute('iSize', new THREE.InstancedBufferAttribute(z, 4)); q.instanceCount = L.length; const o = new THREE.Mesh(q, m); o.frustumCulled = false; G.add(o); });
  }
  // the city far down there. its towers wrap round the camera, so there are always as many of them
  below() {
    const r = rng(this.C.seed + 5), n = this.lite ? 9 : 14, c = 1400 / n, L = []; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { if (r() < .10) continue; const w = 20 + r() * 26, h = 46 + r() * r() * 170; L.push([r() < .5 ? 2 : r() < .5 ? 0 : 1, (i + .2 + .6 * r()) * c, -4, (j + .2 + .6 * r()) * c, w, h, w * (.7 + .4 * r()), r() * 6.28, r() * 6.28, r() * .10, r()]); }
    const G = this.city = new THREE.Group(); this.stand(L, this.under, G); this.deepM = mat({ vertexShader: DEEP_V, fragmentShader: DEEP_F, uniforms: this.share }); const g = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, 24, 24), this.deepM); g.frustumCulled = false; g.renderOrder = 40; G.add(g);
    const N = 26, q = quads(N); for (let i = 0; i < N; i++) { q.attributes.aAt.array.set([r() * 1000, 0, r() * 1000, 9 + r() * 22], i * 4); q.attributes.aLook.array.set([.10 + .12 * r(), 150 + r() * 170, 0, 0], i * 4); } q.instanceCount = N; this.rayM = glowMat(RAY_V, RAY_F, this.share); const m = this.rays = new THREE.Mesh(q, this.rayM); m.frustumCulled = false; m.renderOrder = 53; G.add(m); this.group.add(G);
  }
  // the great tower ahead, the slabs behind it, and the light it pours out
  beacon() {
    const G = this.tower = new THREE.Group(); this.stand([[3, 0, -14, 0, 92, 262, 72, .12, 0, 0, .31], [0, -52, -20, -46, 34, 300, 26, .1, PI, .05, .52], [1, 62, -60, -70, 44, 290, 30, -.2, 0, .10, .77]], this.great, G); this.group.add(G); G.rotation.order = 'YXZ';
    const n = this.lite ? 30 : 54, K = 40, r = rng(9), P = [], S = [], I = []; for (let i = 0; i < n + 3; i++) { const wide = i >= n, x = wide ? (i - n - 1) * .55 : (r() + r() - 1) * 1.0, a = [x, r(), wide ? 15 + 6 * r() : .45 + 2.2 * r() * r() * r(), wide ? .55 : .5 + .5 * r()], b = P.length / 3; for (let k = 0; k <= K; k++) for (const y of [-1, 1]) { P.push(k / K, y, 0); S.push(...a); } for (let k = 0; k < K; k++) { const q = b + k * 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 4)); g.setIndex(I); const V = () => ({ value: new THREE.Vector3() }), u = this.fallU = { uTopP: V(), uMidP: V(), uEndP: V(), uSideA: V(), uSideB: V() }; const m = new THREE.Mesh(g, glowMat(FALL_V, FALL_F, { ...this.share, ...u })); m.frustumCulled = false; m.renderOrder = 54; this.group.add(m); this.streams = m; this.az = null;
  }
  dust() { const n = this.lite ? 220 : 620, a = new Float32Array(n * 4), r = rng(4); for (let i = 0; i < a.length; i++) a[i] = r(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aM', new THREE.BufferAttribute(a, 4)); const m = new THREE.Points(g, glowMat(MOTE_V, MOTE_F, { ...this.share, uPx: this.px = { value: 900 } })); m.frustumCulled = false; m.renderOrder = 61; this.group.add(m); }

  // ---------- one piece of road with everything along it, made in a few strokes
  *piece(s0, r, z = 0) {
    const { path, lite } = this, s1 = s0 + CH, G = new THREE.Group(), o = {}, job = this.job, mesh = (g, m, order = 0) => { const q = new THREE.Mesh(g, m); q.renderOrder = order; G.add(q); return q; }; job.clouds = []; job.blocks = [];
    const road = mesh(strip(path, s0, s1, 2, DECK, z), this.roadMat, 10); road.userData.road = 1; yield; const hull = strip(path, s0, s1, 4, HULL, z, true), hg = hull.toNonIndexed(); hull.dispose(); hg.computeVertexNormals(); hg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(hg.attributes.position.count * 3).fill(.20), 3)); mesh(hg, this.rough); yield;
    for (const e of [-1, 1]) { const w = mesh(strip(path, s0, s1, 2.5, [[e * 4.0, 0], [e * 4.999, 1.9]].map(([u, y]) => [u, y]), z), this.wallM, 55); w.userData.wall = 1; w.visible = false; const A = w.geometry.attributes, P = A.position.array, U = A.aR.array; for (let i = 0; i < U.length; i += 4) { const p = path.place(s0 + i / 4 * 2.5, e * 4.02, 0, o); P.set([p.x, p.y, p.z, p.x, p.y + 1.9, p.z], i / 2 * 3); U[i] = e * 4; U[i + 2] = e * 4.999; } } yield;
    // the top of the walls: ledges, blocks, pipes, machines, all of it broken
    const B = new Pile(), stone = ['#46502f', '#38422c', '#5a5f3a', '#2c3728', '#4a4a30'], steel = ['#26332e', '#1f2a26', '#4a3c24', '#33463f'], one = a => a[r() * a.length | 0], leaves = [];
    const leaf = (k, x, y, z, size, hang = 0, wide = 1, dark = 0) => leaves.push([x, y, z, size, k, (r() < .5 ? -1 : 1) * wide, dark, hang]);
    for (const e of [-1, 1]) for (let s = s0 + r() * 2; s < s1 - 1;) {
      const q = r(), L = 1.2 + r() * 3.6, m = s + L / 2, p = path.place(m, e * (6.86 + .1 * r()), 0, o), h = p.h, pit = -Math.atan(p.g), y = p.y, bx = (w, hh, l, du, dy, ds, col, ry = 0, rx = 0, rz = 0) => { const c = cos(h), n = sin(h); B.box(w, hh, l, p.x + c * du + n * ds, y + dy - p.g * ds, p.z + n * du - c * ds, col, -h + ry, pit + rx, rz); };
      const solid = (W, H, l) => job.blocks.push({ a: m - l / 2, b: m + l / 2, u: e * 6.91, w: W / 2 + .05, h: H });
      if (q < .46) { const H = .20 + r() * .50, W = .5 + r() * .45; solid(W, H, L); bx(W, H, L, 0, H / 2 - .04, 0, one(stone)); if (r() < .6) bx(W + .16, .09, L * (.4 + .5 * r()), .03 * e, H, L * .1 * (r() - .5), one(stone)); if (r() < .5) bx(.34, .22 + r() * .3, .5 + r() * .6, 0, H + .12, (r() - .5) * L * .6, one(steel)); }
      else if (q < .64) { const H = .5 + r() * .7; solid(.95, H, L * .86); bx(.8, H, L * .8, .1 * e, H / 2 - .05, 0, one(steel)); bx(.95, .10, L * .86, .1 * e, H - .06, 0, one(stone)); for (let i = 0; i < 4; i++) bx(.12 + r() * .4, .16 + r() * .35, .2 + r() * .5, (r() - .5) * .7, H + .1, (r() - .5) * L * .7, one(steel)); if (r() < .6) bx(.06, .9 + r() * 1.6, .06, 0, H + .5, 0, one(steel), 0, 0, (r() - .5) * .3); if (r() < .7) bx(.10, .10, .22, -.42 * e, H * .55, (r() - .5) * L * .5, '#d8fff2'); }
      else if (q < .78) { for (let i = 0; i < 3; i++) bx(.07, .85, .07, 0, .40, (i - 1) * L * .42, one(steel), 0, 0, (r() - .5) * .34); bx(.05, .07, L * .92, 0, .74, 0, one(steel), 0, (r() - .5) * .16); bx(.05, .06, L * .8, 0, .42, .2, one(steel), 0, (r() - .5) * .10); }
      else if (q < .86) { solid(.6, .42, L); bx(.55, .22, L, .1 * e, .30, 0, one(stone), (r() - .5) * .5, (r() - .5) * .4, (r() - .5) * .5); }
      if (r() < .34) { const k = r() < .6 ? 4 : 5; leaf(k, p.x + cos(h) * e * .3, y - .15, p.z + sin(h) * e * .3, .9 + r() * r() * 2.6); } if (r() < .36) leaf(r() < .5 ? 6 : 7, p.x + cos(h) * e * .55, y + .12, p.z + sin(h) * e * .55, 2.2 + r() * 3.4, 1, 1.1); if (r() < .12) { const a = path.place(m, e * (5.0 + r() * .8), 0, {}); leaf(r() < .5 ? 4 : 5, a.x, a.y - .1, a.z, .5 + r() * .8); }
      s += L * (.75 + .4 * r()) + (r() < .16 ? 2.5 : 0); } yield;
    for (const e of [-1, 1]) for (let s = s0; s < s1; s += 5) for (const [du, dy, w] of [[.46, TOP - .85, .20], [.44, TOP - 1.25, .13]]) { const a = path.at(s, {}), b = path.at(s + 5, {}), f = (p, s) => { const u = e * (OUT + du); return [p.x + cos(p.h) * u, p.y - path.bank(s) * u + dy, p.z + sin(p.h) * u]; }, p = f(a, s), q = f(b, s + 5), h = atan2(q[0] - p[0], -(q[2] - p[2])), l = hypot(q[0] - p[0], q[2] - p[2]); B.cyl(w, w, l + .06, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, one(steel), PI / 2 + atan2(q[1] - p[1], l), -h, 0, 7); }
    // piers, down into the cloud, and frames that once carried something across the road
    { const s = s0 + 30 + r() * 30, p = path.at(s, o), M = at(p.x, p.y, p.z, 0, -p.h, 0), add = (w, h, d, x, y, z, c, rz = 0, rx = 0) => B.add(new THREE.BoxGeometry(w, h, d), c, M.clone().multiply(at(x, y, z, rx, 0, rz))); for (const e of [-1, 1]) { add(2.6, 150, 3.6, e * 5.2, -77, 0, '#39452f', e * .06); add(1.0, 150, 4.4, e * 6.7, -77, 0, '#2c3828', e * .06); } add(17, 2.6, 5, 0, -3.6, 0, '#3f4a31'); for (let i = 0; i < 5; i++) { add(14 + i * 1.6, 1.3, 1.6, 0, -16 - i * 22, 0, '#2c3828'); add(.9, 25, .9, 0, -26 - i * 22, 0, '#26332e', (i % 2 ? 1 : -1) * .5); } }
    if (r() < .55) { const s = s0 + 62 + r() * 30, p = path.at(s, o), M = at(p.x, p.y, p.z, 0, -p.h, 0), H = 11 + r() * 5, add = (w, h, d, x, y, z, c, rz = 0, ry = 0) => B.add(new THREE.BoxGeometry(w, h, d), c, M.clone().multiply(at(x, y, z, 0, ry, rz))), brk = r() < .5 ? 0 : r() < .5 ? -1 : 1; for (const e of [-1, 1]) { const h = brk === e ? H * .55 : H; add(1.1, h + 2, 1.5, e * 7.9, h / 2 - 1, 0, '#3a4630', e * -.05); add(.5, h * .8, 2.0, e * 8.3, h * .4, 0, '#26332e', e * -.05); add(1.5, .4, 1.9, e * 7.8, h * .35, 0, '#4a5236', e * -.05); add(.14, .5, .14, e * 7.25, h * .30, .6, '#d8fff2'); }
      if (!brk) { add(17, 1.3, 1.5, 0, H, 0, '#3a4630', .02); add(17.8, .35, 2.1, 0, H + .8, 0, '#4a5236', .02); add(12, .5, .5, 0, H - 1.1, .3, '#26332e', .02); for (let i = 0; i < 7; i++) add(.7 + r(), .4 + r() * 1.1, .8, (r() - .5) * 13, H + 1.2, 0, one(steel)); } else { add(9, 1.2, 1.5, -brk * 4.2, H, 0, '#3a4630', -brk * .05); for (let i = 0; i < 5; i++) add(.09, 1.6 + r() * 1.6, .09, brk * (.2 - r() * .9), H - .4, (r() - .5), one(steel), (r() - .5) * 1.4); }
      const c = cos(p.h), n = sin(p.h), Y = p.y; for (let i = 0; i < 9; i++) { const u = (r() - .5) * 15; if (brk && u * brk > 0) continue; leaf(r() < .6 ? 7 : 6, p.x + c * u, Y + H + .7, p.z + n * u, 2.6 + r() * 3.2, 1, 1.2); } for (let i = 0; i < 5; i++) { const u = (r() < .5 ? -1 : 1) * (6 + r() * 2.6); leaf(r() < .5 ? 4 : 5, p.x + c * u, Y + (brk && u * brk > 0 ? H * .55 : H) + .5, p.z + n * u, 2 + r() * 3); } } yield;
    // the giants on both sides. each stands with its foot in the clouds and leans away from the road
    const T = [], big = (s, u, w, h, low, k, lean, extra = 0) => { const p = path.at(s, o), c = cos(p.h), n = sin(p.h), x = p.x + c * u, z = p.z + n * u, y = p.y - low, e = sign(u), dir = atan2(n * e, c * e) + (r() - .5) * .7, yaw = -p.h + (r() - .5) * .5, d = w * (.62 + .3 * r()); T.push([k, x, y, z, w, h, d, yaw, dir, lean, r()]);
      // trees where the wind has carried earth: on ledges, on the roof, in every broken floor
      const N = (lite ? 5 : 11) + extra, sl = sin(lean), cl = cos(lean), dx = cos(dir), dz = sin(dir); for (let i = 0; i < N; i++) { const t = i < 4 ? (k === 2 ? .70 : k === 0 ? .85 : .9) + .06 * r() : .34 + .55 * r(), v = (r() - .5) * .9, f = r() < .72 ? -e : (r() < .5 ? 1 : -1), Y = t * h, a = f * w * .5, b = v * d, X = a * cos(yaw) + b * sin(yaw), Z = -a * sin(yaw) + b * cos(yaw), top = i < 4 ? .6 : 1, S = (6 + 13 * r() * r()) * (w / 32); const lx = x + X * top + dx * sl * Y, lz = z + Z * top + dz * sl * Y, ly = y + Y * cl; if (i < 4) leaf(r() * 6 | 0, lx, ly - S * .12, lz, S * 1.15); else { const q = r(); if (q < .5) { leaf(r() * 6 | 0, lx, ly - S * .35, lz, S); leaf(4 + (r() * 2 | 0), lx + (r() - .5) * S * .8, ly - S * .5, lz + (r() - .5) * S * .8, S * .8, 0, 1, .06); } leaf(r() < .5 ? 6 : 7, lx, ly, lz, S * (1.1 + r()), 1, 1.1, .03); } } };
    const kind = () => { const q = r(); return q < .40 ? 0 : q < .66 ? 1 : 2; }; for (const e of [-1, 1]) { const s = s0 + r() * 46 + (e > 0 ? 0 : 50), w = 25 + r() * 16; if (r() < .62) big(s, e * (27 + w * .55 + r() * 14), w, 200 + r() * 130, 118 + r() * 22, kind(), .10 + .15 * r()); if (r() < .60) { const w = 24 + r() * 18; big(s0 + r() * 100, e * (66 + r() * 42), w, 210 + r() * 150, 128, kind(), .08 + .16 * r()); } if (r() < .5) big(s0 + r() * 100, e * (125 + r() * 60), 30 + r() * 20, 250 + r() * 130, 140, kind(), .06 + .14 * r()); }
    this.stand(T, this.house, G); yield;
    // cables from tower to tower, hung with creepers
    for (let i = 0; i < (r() < .22 ? 2 : r() < .7 ? 1 : 0); i++) { const s = s0 + 20 + r() * 70, a = path.place(s, -5.5, 0, {}), b = path.place(s + (r() - .5) * 26, 5.5, 0, {}), c = cos(a.h), n = sin(a.h), H = 15 + r() * 16, H2 = H + (r() - .5) * 12, W = 24, A = [a.x - c * W, a.y + H, a.z - n * W], Q = [b.x + c * W, b.y + H2, b.z + n * W], sag = 4 + r() * 5, f = t => [mix(A[0], Q[0], t), mix(A[1], Q[1], t) - 4 * sag * t * (1 - t), mix(A[2], Q[2], t)], w = .09 + .09 * r(); for (let k = 0; k < 14; k++) { const p = f(k / 14), q = f((k + 1) / 14), dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], l = hypot(dx, dy, dz), h = hypot(dx, dz); B.cyl(w, w, l, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, '#1f2a26', PI / 2 + atan2(dy, h), atan2(-dx, -dz) , 0, 6); if (r() < .42) leaf(r() < .6 ? 7 : 6, p[0], p[1] + .1, p[2], 2 + r() * 3.6, 1, 1.15); } }
    yield; const goal = path.endless ? s0 > 0 && s0 % GATE === 0 ? s0 + 1 : -1e3 : path.finish + 1; if (goal >= s0 && goal < s1) this.gate(B, goal, G, z);
    const bg = B.geo(); bg.computeBoundingSphere(); mesh(bg, this.rough); this.sprigs(leaves, G); yield;
    // clouds: waves of them right behind the walls, heaps further out, towers of them beyond
    const cloud = (k, s, u, y, W, dark = 0) => { const p = path.at(s, o), c = this.clouds.add(k, p.x + cos(p.h) * u, p.y + y, p.z + sin(p.h) * u, W, r, dark, s); job.clouds.push(c); }, few = (n, f) => { n *= lite ? .62 : 1; for (let i = 0; i < floor(n) + (r() < n % 1 ? 1 : 0); i++) f(s0 + (i + r()) / n * CH, r() < .5 ? -1 : 1); };
    const open = r() < .42 ? .40 : 1; few(9 * open, (s, e) => { const W = 13 + r() * 15; cloud(one(HEAP), s, e * (9.5 + W * .46 + r() * 5), -3.2 - r() * 3.4 + W * .06, W); }); few(9 * open, (s, e) => { const W = 34 + r() * 34; cloud(one(HEAP), s, e * (12 + W * .47 + r() * 22), -9 - r() * 12 + W * .10, W); }); few(6, (s, e) => { const W = 80 + r() * 70; cloud(one(r() < .55 ? HEAP : TOWER), s, e * (46 + W * .5 + r() * 70), -14 + r() * 10, W, .02); });
    few(3, (s, e) => { const W = 120 + r() * 90; cloud(one(TOWER), s, e * (120 + W * .5 + r() * 90), 8 + r() * 26, W); }); few(4, s => { const W = 50 + r() * 60; cloud(one(r() < .5 ? HEAP : BANK), s, (r() - .5) * 60, -40 - r() * 46, W, .10); }); few(5, s => { const W = 60 + r() * 80; cloud(one(BANK), s, (r() - .5) * 460, -90 - r() * 90, W, .06); }); few(2, (s, e) => cloud(one(BANK), s, e * (30 + r() * 140), 46 + r() * 70, 40 + r() * 60)); few(1.4, (s, e) => cloud(one(BANK), s, e * (12 + r() * 12), 6 + r() * 12, 16 + r() * 14, -.05));
    return G;
  }
  sprigs(list, G) { if (!list.length) return; const g = quads(list.length), A = g.attributes; list.forEach(([x, y, z, size, k, wide, dark, hang], i) => { A.aAt.array.set([x, y, z, size], i * 4); const c = k % 4 / 4, d = k > 3 ? .5 : 0, e = .003; A.aRect.array.set([c + e, d + e, c + .25 - e, d + .5 - e], i * 4); A.aLook.array.set([wide, dark, hang, 0], i * 4); }); g.instanceCount = list.length; const m = new THREE.Mesh(g, this.leaf); m.frustumCulled = false; G.add(m); }
  // a gate: two leaning blades of concrete and a curtain of light between them
  gate(B, s, G, z) {
    const p = this.path.at(s), M = at(p.x, p.y, p.z, 0, -p.h, 0), add = (w, h, d, x, y, zz, c, rz = 0) => B.add(new THREE.BoxGeometry(w, h, d), c, M.clone().multiply(at(x, y, zz, 0, 0, rz))), L = this.path.endless ? '#a8f4ff' : '#fff3bf';
    for (const e of [-1, 1]) { add(1.7, 19, 2.6, e * 8.4, 7.6, 0, '#3f4a31', e * .07); add(.8, 21, 3.4, e * 9.4, 8, 0, '#26332e', e * .07); add(2.3, .6, 3.0, e * 8.2, 3.2, 0, '#525a3a', e * .07); add(2.3, .6, 3.0, e * 7.9, 9.4, 0, '#525a3a', e * .07); add(.16, 16, .3, e * 7.42, 7.4, 1.0, L, e * .07); add(.10, 3.5, .10, e * 7.4, 19, 0, '#26332e', e * .02); }
    add(16.4, 1.5, 2.2, 0, 13.4, 0, '#3f4a31'); add(17.6, .5, 3.0, 0, 14.4, 0, '#525a3a'); add(12, .16, .3, 0, 12.55, 1.0, L); for (const x of [-4.4, -2.2, 0, 2.2, 4.4]) add(1.1, .8 + (x ? 0 : .8), 1.5, x, 15 + (x ? 0 : .4), 0, '#26332e');
    const g = new THREE.PlaneGeometry(14, 13), a = new Float32Array(8), P = g.attributes.position; for (let i = 0; i < 4; i++) { a[i * 2] = P.getX(i); a[i * 2 + 1] = P.getY(i) + 6.5; } g.setAttribute('aR', new THREE.BufferAttribute(a, 2)); g.applyMatrix4(M.multiply(at(0, 6.3, 0))); const m = new THREE.Mesh(g, this.gateM); m.renderOrder = 56; m.frustumCulled = false; G.add(m);
  }
  // ---------- the road without an end, the same way the other roads do it
  restart() { for (const c of this.chunks) this.drop(c); this.chunks.length = 0; this.job = null; this.next = -CH; this.clouds.list.length = 0; this.moved.set(0, 0, 0); this.az = null; }
  grow(s, view) {
    while (this.chunks.length && this.chunks[0].s1 < s - 70) this.drop(this.chunks.shift()); const { path } = this, g = max(1, floor((s - 40) / GATE) + 1) * GATE; this.roadMat.uniforms.uFin.value = g - zero(g);
    do {
      if (!this.job) { const s0 = this.next; if (s0 > s + view + 1.6 * CH) return; const p = path.from({ x: 0, y: 0, z: 0 }, () => path.at(s0 + CH / 2)); this.job = { s0, s1: s0 + CH, at: p }; this.job.it = this.piece(s0, rng(path.seed + Math.imul(s0 / CH + 2, 0x9E3779B1)), zero(s0)); }
      const j = this.job, q = path.from(j.at, () => j.it.next()); if (!q.done) continue; const G = j.G = q.value, d = { x: j.at.x - path.ox, y: j.at.y - path.oy, z: j.at.z - path.oz }; G.position.set(d.x, d.y, d.z); G.visible = false; for (const c of j.clouds) { c.at[0] += d.x; c.at[1] += d.y; c.at[2] += d.z; } this.group.add(G); this.chunks.push(j); this.job = null; this.next += CH;
    } while (this.next < s + view + 12);
  }
  shift(d) { for (const c of this.chunks) { c.G.position.x += d.x; c.G.position.y += d.y; c.G.position.z += d.z; } const own = new Set(this.job?.clouds); this.clouds.list.forEach(c => { if (own.has(c)) return; c.at[0] += d.x; c.at[1] += d.y; c.at[2] += d.z; }); this.moved.x -= d.x; this.moved.z -= d.z; if (this.lowY !== undefined) this.lowY += d.y; this.tower.position.add(d); stage.things()?.shift?.(d); }
  drop(c) { this.group.remove(c.G); c.G.traverse(o => { o.geometry?.dispose(); }); const own = new Set(c.clouds); this.clouds.list = this.clouds.list.filter(q => !own.has(q)); }
  // light the wall she has run into: side -1 left, 1 right
  flash(s, side) { this.hit.value.set(s - (this.path.endless ? zero(s) : 0), side, 1, 1); }
  // the ground as it really lies under a skater, who only knows how steep the road is and not how it is banked
  plane(s, u, out) { const p = this.path, a = p.place(s + .5, u, 0, {}), b = p.place(s - .5, u, 0, {}), c = p.place(s, u + .3, 0, {}), d = p.place(s, u - .3, 0, {}), n = new THREE.Vector3(c.x - d.x, c.y - d.y, c.z - d.z).cross(new THREE.Vector3(a.x - b.x, a.y - b.y, a.z - b.z)).normalize(), o = p.place(s, u, 0, {}); return out.set(n.x, n.y, n.z, -(n.x * o.x + n.y * o.y + n.z * o.z)); }
  // is the road or its wall between the eye and a place?
  behind(a, b, s) { for (let i = 1; i < 14; i++) { const t = i / 14.5, x = mix(a.x, b.x, t), y = mix(a.y, b.y, t), g = this.path.ground(x, mix(a.z, b.z, t), s); if (abs(g.u) > 4 && abs(g.u) < OUT && y < g.y - .02) return true; } return false; }
  // a fall ends on top of the blocks on the wall or beside them, never inside
  hold(rag) {
    if (abs(rag.u) < 5) return; const { path } = this, s = rag.s, L = [], q = {}; for (const c of this.chunks) if (c.blocks && c.s0 < s + 4 && c.s1 > s - 4) for (const b of c.blocks) if (b.a < s + 2.5 && b.b > s - 2.5 && b.u * rag.u > 0) L.push(b); if (!L.length) return;
    for (const o of [...Object.values(rag.W), rag.B]) { const n = path.near(o.x.x, o.x.z, s), r = o.r ?? .1; for (const b of L) { const du = n.u - b.u, side = b.w + r - abs(du); if (side <= 0 || n.s < b.a - r * .5 || n.s > b.b + r * .5) continue; const up = path.place(n.s, b.u, 0, q).y + b.h + r - o.x.y; if (up <= 0 || up > b.h + .5) continue;
      if (up < side + .15) { o.x.y += up; if (o.v.y < 0) { if (o.v.y < -2.4) rag.jolt = max(rag.jolt, min(1, -o.v.y / 9)); o.v.y *= -.15; } o.v.x *= .9; o.v.z *= .9; } else { const h = path.at(n.s, q).h, e = du < 0 ? -1 : 1, X = cos(h) * e, Z = sin(h) * e, v = o.v.x * X + o.v.z * Z; o.x.x += X * side; o.x.z += Z * side; if (v < 0) { o.v.x -= X * v * 1.25; o.v.z -= Z * v * 1.25; } } } }
  }
  update(s, view) {
    for (const c of this.chunks) c.G.visible = c.s1 > s - 24 && c.s0 < s + view; const { C, me, foe, game } = { C: stage.C, me: stage.me(), foe: stage.foe(), game: stage.game() }; if (!C || !game) return; const path = this.path, b = game.b, now = U.uTime.value, dt = clamp(now - (this.was ?? now), 0, .1); this.was = now;
    if (me && !game.crash) { this.plane(b.s, clamp(b.u, -4.4, 4.4), this.ground.value); me.ground.value.copy(this.ground.value); stage.things()?.ground.value.copy(this.ground.value); } if (!path.endless) for (const q of stage.pack()) this.plane(q.b.s, q.b.u, q.rider.ground.value);
    const p = path.at(s), z = path.endless ? zero(s) : 0; this.floor.value = p.y; this.roadMat.uniforms.uMe.value.set(s - z, b.u, 0, 1); const h = this.hit.value; h.w = max(0, h.w - dt * 2.2); h.z = h.w * h.w; const flash = h.z > .01; for (const c of this.chunks) if (c.G.visible) for (const m of c.G.children) if (m.userData.wall) m.visible = flash; this.surge.value = ease(this.surge.value, game.surge > 0 ? 1 : 0, 5, dt); this.part.value = ease(this.part.value, game.b.leap && game.b.leap.t < .8 ? 1 : 0, 2.6, dt); this.thick.value = mix(1 / 640, 1 / 1050, this.part.value);   // the clouds below draw apart for a leap, and the air clears
    const lies = game.crash && me?.rag?.W.pel.x; const up = b.leap && me?.pelW && !game.crash ? clamp((b.y - 3) / 3) : 0; this.see2.value.y = up > 0 ? 1 : 0; if (lies) this.see.value.set(lies.x, lies.y, lies.z, 1); else if (up > 0) this.see.value.set(me.pelW.x, me.pelW.y, me.pelW.z, up); else this.see.value.w = 0; this.see2.value.x = lies ? ease(this.see2.value.x, this.behind(C.position, lies, me.rag.s) || this.behind(C.position, me.rag.W.chest.x, me.rag.s) ? 1 : 0, 9, dt) : 0;
    // the city keeps its distance as the road goes down
    this.lowY = this.lowY === undefined || abs(this.lowY - p.y + DEEP) > 60 ? p.y - DEEP : ease(this.lowY, p.y - DEEP, .5, dt); this.low.value.set(this.moved.x, this.lowY, this.moved.z, 0); this.riverRun(s, C.position.z);
    // the great tower waits where the road seems to lead, always as far away, until the finish comes near and it stands still
    const end = path.endless ? 1e9 : path.finish - s, q = path.at(s + (this.lite ? 210 : 300), {}), D = this.lite ? 330 : 440; let az = atan2(q.x - p.x, -(q.z - p.z)), x, zz, y; az = mix(az, atan2(U.uSun.value.x, -U.uSun.value.z), .30); this.az = this.az === null ? az : ease(this.az, az, .9, dt); x = p.x + sin(this.az) * D; zz = p.z - cos(this.az) * D; y = q.y + 6;
    if (end < 900) { const f = this.home = this.home || (() => { const f = path.at(path.finish + 250, {}); return { x: f.x + sin(f.h) * 90, y: f.y + 8, z: f.z - cos(f.h) * 90 }; })(), k = sst(900, 420, end); x = mix(x, f.x, k); y = mix(y, f.y, k); zz = mix(zz, f.z, k); }
    const G = this.tower, F = this.fallU, yaw = atan2(x - C.position.x, -(zz - C.position.z)); G.position.set(x, y, zz); G.rotation.set(0, -yaw, 0); G.updateMatrixWorld(); this.fallAt.value.set(x, y, zz);
    const f = 52, A = F.uSideA.value.set(cos(yaw), 0, sin(yaw)); F.uMidP.value.set(x - sin(yaw) * f, y + 34, zz + cos(yaw) * f); F.uTopP.value.copy(F.uMidP.value).add(new THREE.Vector3(A.x * 3, 330, A.z * 3)); const e = path.at(s + clamp(end + 200, 120, this.lite ? 130 : 165), {}); F.uEndP.value.set(e.x, e.y + .4, e.z); F.uSideB.value.set(cos(e.h), 0, sin(e.h)); this.px.value = this.res.value.y / (2 * Math.tan(C.fov * D2R / 2));
    this.clouds.update(C, s, view); }
  // the river far below follows the road, only more calmly: its place across, every 44 metres ahead
  riverRun(s, z) { const p = this.path, V = this.rv.value, z0 = Math.ceil((z + 240) / 44) * 44, o = {}; this.rz.value = z0; let t = max(-50, s - 330), last = p.at(t, {}), x = 0; for (let i = 0; i < 34; i++) { const to = z0 - i * 44; let n = 0; while (last.z > to && n++ < 60) { p.at(t += 8, o); if (abs(o.z - last.z) < 1e-6) { last.x += 0; last.z -= 8; } else { last.x = o.x; last.z = o.z; } } V[i] = last.x; } for (let k = 0; k < 3; k++) { x = V[0]; for (let i = 1; i < 33; i++) { const c = V[i]; V[i] = x * .25 + c * .5 + V[i + 1] * .25; x = c; } } }
  finish(R, main, o) { this.finish_.draw(R, main, o); }
  mirror() { }
  dispose() { this.group.traverse(o => { o.geometry?.dispose(); }); for (const g of this.geos) g.dispose(); for (const m of [this.roadMat, this.rough, this.house, this.great, this.under, this.leaf, this.wallM, this.gateM, this.deepM, this.rayM, this.streams.material]) m.dispose(); this.clouds.dispose(); this.finish_.dispose(); }
}
