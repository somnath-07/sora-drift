// How skin, cloth, hair, shoes and boards take the light. Everything the skaters are made of is shaded here, softly and in real light,
// while the world round them stays painted. The sun throws one small shadow picture per skater, so that an arm darkens the body behind it.
import { THREE, U, NOISE, COMMON_F, WETNESS, mat } from './common.js';

const SUN_V = 'uniform mat4 uSunM;vec4 toSun(vec3 w){return uSunM*vec4(w,1.);}';
const END = /* glsl */`
#if defined(CAST)
 gl_Position=toSun(w.xyz);
#else
 vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;
#if defined(SKIN)||defined(CLOTH)||defined(LOW)
 // what is worn underneath gives way: it is drawn where it is, but counts as a little farther away
 if(sink!=0.){vec4 e=projectionMatrix*viewMatrix*vec4(w.xyz+normalize(w.xyz-cameraPosition)*sink,1.);gl_Position.z=e.z/e.w*gl_Position.w;}
#endif
#endif
}`;
const HEADV = /* glsl */`varying vec3 vP,vW,vN,vT,vE;varying vec2 vUv;varying float vO;
uniform vec4 uGround;uniform float uLie;
// somebody who lies on the road is pressed flat by it, layer on layer
vec3 floored(vec3 w){if(uLie<.5)return w;float h=dot(vec4(w,1.),uGround);return w+uGround.xyz*(.5*(h+sqrt(h*h+.0007))-h);}
#ifdef CAST
${SUN_V}
#endif
`;
// everything that moves with bones. aE: lining or not, what kind of trimming (cloth); root to tip, edge to edge, one number per lock (hair)
export const BODY_V = /* glsl */`
precision highp float;attribute vec4 aI,aW;uniform mat4 uB[20];uniform float uWind,uFlow,uHat,uPant,uSink;uniform vec3 uLag,uHc;${HEADV}
#ifdef FUR
attribute vec3 aE;attribute float aH;
#endif
#ifdef SKIN
attribute float aO,aU;
#endif
#ifdef CLOTH
precision highp sampler2D;attribute vec2 aE;attribute vec4 aC,aCw;uniform sampler2D uFab;uniform float uTuck,uUnder;
#endif
void main(){mat4 m=uB[int(aI.x)]*aW.x+uB[int(aI.y)]*aW.y+uB[int(aI.z)]*aW.z+uB[int(aI.w)]*aW.w;vP=position;vUv=uv;vT=vec3(0.);vE=vec3(0.);vO=1.;vec3 q=position;
#ifdef FUR
 vE=aE;q=uHc+(q-uHc)*mix(1.,aH,uHat);
#endif
#ifdef SKIN
 q-=normal*min(aU,1.)*mix(.009,.022,uLie);
#endif
#ifdef LOW
 // shoe and sock keep clear of a long trouser leg
 q-=normal*uPant*(LOW*smoothstep(.070,.105,q.y)+.006*smoothstep(.105,.150,q.y));
#endif
#ifdef LEG
 // what is under the sweater lies flat against the hip
 q-=normal*.016*smoothstep(uTuck+.005,uTuck+.050,q.y);q+=normal*.010*uPant*smoothstep(.24,.06,q.y);
 // the belt sits on the cloth
 float belt=step(.953,uv.y)*step(uv.y,.986)*step(.9,q.y);q+=normal*.007*belt;
#endif
#ifdef CLOTH
 q-=normal*uUnder*(1.-2.*step(.5,aE.x));
 // the back of an undershirt is never seen: it stays well inside, or it would come through the shirt when the back bends far
 if(uUnder>.001){q.x-=sign(q.x)*.040*smoothstep(.095,.15,abs(q.x));q.z-=.020*smoothstep(-.03,.01,q.z)+.045*smoothstep(.01,.06,q.z);}
#endif
 vec4 w=m*vec4(q,1.);vN=normalize(mat3(m)*normal);
#ifdef SKIN
 vO=aO;
#endif
#ifdef FUR
 // short hair is held at the root and gives way at the tip
 {float t=aE.x*aE.x;w.xyz+=uLag*t*(.55+.75*aE.z)*(1.-.8*uHat)+(vN*.006*sin(uFlow*1.7+aE.z*40.+q.x*30.)+normalize(uLag+vec3(1e-5))*.005*(1.+sin(uFlow*2.6-q.z*26.+aE.z*9.)))*uWind*t;}
#endif
#ifdef CLOTH
 // the net of points this cloth hangs on: how far they have gone, and which way the cloth has turned
 {vec4 o=vec4(0.);vec3 a=vec3(0.);for(int i=0;i<4;i++){int c=int(aC[i]+.5);o+=aCw[i]*texelFetch(uFab,ivec2(c,0),0);a+=aCw[i]*texelFetch(uFab,ivec2(c,1),0).xyz;}
  if(uUnder>.001){float hug=1.-.88*max(smoothstep(.085,.14,abs(q.x)),smoothstep(-.03,.02,position.z));o.xyz*=hug;a*=hug;}   // only the front of an undershirt hangs free: its sides and back cling to the body
  w.xyz+=o.xyz;float l=min(dot(a,a),.96),c=sqrt(1.-l);vN=normalize(vN*c+cross(a,vN)+a*(dot(a,vN)/(1.+c)));vE=vec3(aE.y,o.w,aE.x);
  // the lining keeps clear of the outside
  w.xyz+=vN*.0045*smoothstep(.4,.9,aE.x);}
#endif
 w.xyz=floored(w.xyz);
#ifdef SKIN
 float sink=uSink*smoothstep(0.,.10,aU)*(1.+1.2*uLie)+.065*smoothstep(1.,1.5,aU);vE.x=smoothstep(1.65,1.9,aU);   // more than 1: a thigh under a skirt
#endif
#if defined(LOW)&&!defined(SKIN)&&!defined(CLOTH)
 float sink=uPant*.07*smoothstep(.060,.090,position.y);
#endif
#ifdef CLOTH
 float sink=uUnder*9.*(1.+uLie)+.012*smoothstep(.4,.9,aE.x);
#ifdef LEG
 sink+=.034*smoothstep(uTuck-.012,uTuck+.030,position.y)+.055*step(4.5,aE.y)-(.034*belt+.046*step(3.5,aE.y)*step(aE.y,4.5)*step(.9,position.y))*(1.-smoothstep(uTuck-.012,uTuck+.030,position.y));
#endif
#endif
${END}`;
// long hair: every point hangs on two neighbouring guide locks, so a sheet of hair moves as a sheet
export const LOCK_V = /* glsl */`
precision highp float;precision highp sampler2D;attribute vec3 aK,aE;attribute float aH;uniform sampler2D uKnots;uniform vec3 uHead,uHc;uniform vec4 uTail;uniform float uHat;varying float vGap;${HEADV}
void knot(float a,float g,inout vec4 r0,inout vec4 r1,inout vec4 r2,inout vec4 tg){int c=int(floor(a+.5)),k0=int(a+.001)/KN*KN;float f=a-float(c)+.5;vec3 wt=vec3(.5*(1.-f)*(1.-f),.5+f*(1.-f),.5*f*f)*g;
 for(int i=0;i<3;i++){int k=clamp(c+i-1,k0,k0+KN-1);r0+=wt[i]*texelFetch(uKnots,ivec2(0,k),0);r1+=wt[i]*texelFetch(uKnots,ivec2(1,k),0);r2+=wt[i]*texelFetch(uKnots,ivec2(2,k),0);tg+=wt[i]*texelFetch(uKnots,ivec2(3,k),0);}}
void main(){vec4 r0=vec4(0.),r1=r0,r2=r0,tg=r0,s0=r0,s1=r0,s2=r0,th=r0;knot(aK.x,1.,r0,r1,r2,tg);knot(aK.y,1.,s0,s1,s2,th);bool tail=aK.x>=uTail.x&&aK.x<uTail.y;vec4 p=vec4(uHc+(position-uHc)*mix(1.,aH,tail?0.:uHat),1.);
 // where its two locks have blown apart, hair is not stretched between them like a ribbon: it thins out
 vGap=length(vec3(dot(r0-s0,p),dot(r1-s1,p),dot(r2-s2,p)))*step(.02,aK.z)*step(aK.z,.98);r0=mix(r0,s0,aK.z);r1=mix(r1,s1,aK.z);r2=mix(r2,s2,aK.z);tg=mix(tg,th,aK.z);vGap=max(vGap,tg.w);
 vec4 w=vec4(dot(r0,p),dot(r1,p),dot(r2,p),1.);w.xyz=floored(w.xyz);vec3 own=normalize(vec3(dot(r0.xyz,normal),dot(r1.xyz,normal),dot(r2.xyz,normal)));vP=position;if(tail)vP.yz+=uTail.zw;vUv=uv;vE=aE;vO=1.;vT=normalize(tg.xyz);
 // lit as one head of hair, not as a bundle of cards: the light mostly sees the way the whole sheet faces
 {vec3 q=w.xyz-uHead;own*=dot(own,q)<0.?-1.:1.;q-=vT*dot(q,vT)*.9;vN=normalize(mix(own,normalize(q+vec3(0.,1e-4,0.)),.72));}
${END}`;
const BOARD_V = /* glsl */`
precision highp float;attribute vec3 aM;${HEADV}
void main(){vec4 w=modelMatrix*vec4(position,1.);vP=position;vUv=uv;vE=aM;vO=1.;vT=vec3(0.);vN=normalize(mat3(modelMatrix)*normal);
${END}`;

const LIT = COMMON_F + /* glsl */`
#define LEAVES ${+COMMON_F.includes('float dapple(')}
uniform vec3 uGlow,uGlowAt;float shaded=1.;   // the shade of trees and poles, asked for once for every dot
precision highp sampler2DShadow;varying vec3 vP,vW,vN,vT,vE;varying vec2 vUv;varying float vO;
#ifdef KN
varying float vGap;
#endif
uniform float uGone,uCut;uniform sampler2DShadow uSunT;uniform mat4 uSunM;uniform float uSoft;
vec3 lin(vec3 c){return c*(c*(c*.305306+.682171)+.012523);}
vec3 show(vec3 c){c=max(c,vec3(0.));vec3 k=max(c-.62,vec3(0.));c=min(c,vec3(.62))+.38*(1.-exp(-k/.38));return 1.055*pow(c,vec3(.41667))-.055;}
float sunlit(vec3 w,vec3 n,float off){
#if KIND==0
 float wide=2.4;
#else
 float wide=1.;
#endif
vec3 s=(uSunM*vec4(w+n*off,1.)).xyz*.5+.5;if(s.x<.01||s.y<.01||s.x>.99||s.y>.99)return shaded;float r=0.;for(int i=0;i<TAPS;i++){float a=float(i)*2.39996,q=sqrt((float(i)+.5)/float(TAPS))*uSoft*wide;r+=texture(uSunT,vec3(s.xy+q*vec2(cos(a),sin(a)),min(s.z,.9999)-.0012));}return r/float(TAPS)*shaded;}
// the light from all sides: sky above, wet road and water below
vec3 around(vec3 n){vec3 s=lin(mix(uHaze,uShade,.30));s=mix(vec3(dot(s,vec3(.3,.5,.2))),s,.50);vec3 g=mix(vec3(dot(s,vec3(.33))),s,.6)*vec3(.80,.74,.70);return mix(g*.62,s*1.16,n.y*.5+.5)+.035;}
vec3 sunc(){return lin(uLight)*1.12;}
// the light of the glowing board, from below: it wraps round legs, shoes and hems and dies out towards the head
vec3 lamp(vec3 w,vec3 n,vec3 v){vec3 d=uGlowAt+vec3(0.,.10,0.)-w;float r=dot(d,d),k=dot(n,d)/sqrt(r+1e-4);return lin(uGlow)*(1.5*max(k*.75+.25,0.)+.8*pow(1.-max(dot(n,v),0.),3.))/(1.+r*7.);}
float ggx(float nh,float a){float a2=a*a,d=nh*nh*(a2-1.)+1.;return a2/(d*d*3.1416);}
// turns the surface the way a picture of folds says. works in the mirror as well
vec3 bend(vec3 n,vec2 s){vec3 q0=dFdx(vW),q1=dFdy(vW);vec2 a=dFdx(vUv),b=dFdy(vUv);vec3 p1=cross(q1,n),p0=cross(n,q0);float h=sign(dot(cross(q0,q1),n));vec3 T=(p1*a.x+p0*b.x)*h,B=(p1*a.y+p0*b.y)*h;float d=max(dot(T,T),dot(B,B));return d>0.?normalize(n+(T*s.x+B*s.y)*inversesqrt(d)):n;}
float calm(float w){return 1.-smoothstep(.25,.75,w);}   // a pattern too fine for the screen fades out instead of flickering
`;
const LOOK_F = LIT + /* glsl */`
#ifndef GLINT
#define GLINT 1.
#endif
#ifndef GLOW
#define GLOW 0.
#endif
uniform sampler2D uMap,uFold;uniform vec3 uTint,uSeat;uniform vec4 uTone;
uniform float uCap,uPant;uniform vec3 uHc;
#if KIND==0
uniform vec3 uHairC;
#endif
#if KIND==4
uniform float uEyeY;
#endif
#ifdef SOCK
uniform float uShaft;
#endif
#if KIND==1
// uStuff: threads along and across, how velvety, how glossy. uThin: how much sun comes through. uBits: where trimmings lie in the picture
uniform vec4 uStuff,uBits,uInside;uniform float uDenim,uThin,uFoldK;
#endif
#if KIND==2
uniform vec3 uTint2;uniform float uStreak,uLay;
#endif
#if KIND==3
uniform vec3 uIris;
#endif
void main(){clipAt(vW);float ga=there(uGone);if(ga<.02)discard;vec3 n=normalize(vN),v=normalize(cameraPosition-vW);
#if LEAVES
 shaded=dapple(vW);
#endif
 float back=0.;
#if KIND!=2&&KIND!=4
 if(gl_FrontFacing==(uClip.w<1e5)){n=-n;back=1.;}
#endif
 vec3 S=sunc(),c;float d0,sh,ao;
#if KIND==0
 // skin: light goes in, wanders, and comes out red where the shade begins. the picture is softened, the fine grain is put back as relief
 vec3 b=mix(texture2D(uMap,vUv).rgb,texture2D(uMap,vUv,4.).rgb,.42);b=pow(b,vec3(uTone.w))*uTone.xyz;b=lin(b);b=mix(b,uSeat*.55,vE.x);   // under very short shorts there is a piece of the same cloth
 // where the hair grows the skin has its colour, so that no bare scalp shows when the wind lifts it
 float roots;{vec3 q=vP-uHc;float h=mix(-.079,-.004,smoothstep(.036,.0,q.z))+.056*smoothstep(-.018,-.078,q.z);roots=smoothstep(h-.006,h+.012,q.y+.012*(vn(vP.xz*420.)-.5))*(1.-step(q.y,.016)*smoothstep(.071,.075,abs(q.x)));vec3 k=lin(uHairC)*(.34+.5*vn(vec2(atan(q.x,q.z)*70.,q.y*34.)));b=mix(b,k,roots*.94);}
 float fw=fwidth(vP.x)+fwidth(vP.y)+fwidth(vP.z),k1=1.-smoothstep(.00025,.0009,fw),k2=1.-smoothstep(.0008,.003,fw);
 if(k2>.01){vec3 e=vec3(.00045,0.,0.),p=vP*1500.;vec3 g=vec3(vn3(p+vec3(.7,0.,0.))-vn3(p-vec3(.7,0.,0.)),vn3(p+vec3(0.,.7,0.))-vn3(p-vec3(0.,.7,0.)),vn3(p+vec3(0.,0.,.7))-vn3(p-vec3(0.,0.,.7)));vec3 p3=vP*520.,g2=vec3(vn3(p3+e.xyy+.5)-vn3(p3+.0),vn3(p3+7.5)-vn3(p3+7.),vn3(p3+13.5)-vn3(p3+13.));n=normalize(n+(g*.085*k1+g2*.030*k2)*(1.-roots));b*=1.+.05*k2*(vn3(vP*900.)-.5);}
 d0=dot(n,uSun);sh=mix(.10,1.,sunlit(vW,n,.009));vec3 w=vec3(.36,.15,.085),df=clamp((d0+w)/(1.+w),0.,1.);df*=df*.35+.65;vec3 s3=vec3(pow(sh,mix(.66,1.,roots)),sh,sh);ao=mix(.30,1.,vO);vec3 a3=pow(vec3(ao),vec3(.88,1.0,1.06));
 c=b*(S*df*s3*vec3(1.02,1.,.985)+around(n)*a3);vec3 h=normalize(v+uSun);float nh=max(dot(n,h),0.),nv=max(dot(n,v),0.),f=.028+.5*pow(1.-max(dot(v,h),0.),5.);
 // blood near the surface at the edge of the light, and a soft bloom of fine down at grazing angles
 c+=b*vec3(.55,.10,.05)*S*.16*sh*smoothstep(-.32,-.02,d0)*smoothstep(.42,.05,d0)*(1.-roots);c+=(b*.55+.02)*pow(1.-nv,3.6)*(S*sh*smoothstep(-.4,.6,d0)*.38+around(n)*.40)*ao*(1.-roots);
 float lip=smoothstep(.16,.30,b.r-b.g-(b.r+b.g)*.18);c+=S*sh*f*(ggx(nh,.34)*.42+ggx(nh,.15)*(.13+.5*lip))*clamp(d0*2.+.1,0.,1.)*(1.-.8*roots);c+=around(reflect(-v,n))*(.030+.20*pow(1.-nv,4.))*ao*.55*(1.-.7*roots);
#elif KIND==1
 float trim=floor(vE.x+.5);if(trim==1.||trim==2.){float y=clamp((vUv.y-uBits.x)/(uBits.y-uBits.x),0.,1.),t=vn(vec2(vUv.x*620.+trim*37.,y*2.2+trim*5.))*.65+vn(vec2(vUv.x*1700.,y*3.))*.35;if(t<.30+.55*y)discard;}
 vec3 b=lin(texture2D(uMap,vUv).rgb);float v3=clamp(vUv.y,.003,.997)/3.,crease=clamp(vE.y,0.,1.);vec2 fo=vec2(texture2D(uFold,vec2(vUv.x,v3)).r,texture2D(uFold,vec2(vUv.x,v3+1./3.)).r)*2.-1.;ao=texture2D(uFold,vec2(vUv.x,v3+2./3.)).r;float in_=max(back,smoothstep(.2,.8,vE.z));vec2 th=vUv*uStuff.xy,fw=fwidth(th);
 b=mix(b,lin(uInside.rgb),uInside.a*in_*step(trim,.5));if(trim>=3.){fo*=.25;ao=mix(ao,1.,.7);}
 // where the threads are pushed together the cloth throws small creases of its own
 {vec2 p=vUv*vec2(34.,30.);float e=.35,k=calm(fwidth(p.x)+fwidth(p.y));vec2 g=vec2(fbm(p+vec2(e,0.))-fbm(p-vec2(e,0.)),fbm(p*vec2(.6,1.)+vec2(0.,e))-fbm(p*vec2(.6,1.)-vec2(0.,e)));fo+=g*crease*2.6*k;ao*=1.-.30*crease*k*smoothstep(.55,.30,fbm(p));}
 float tw=fract(th.x+th.y),tk=calm(fw.x+fw.y),sl=vn(vUv*vec2(260.,22.))*.5+vn(vUv*vec2(700.,40.))*.5,wo=fbm(vUv*vec2(26.,14.));tw=smoothstep(0.,.35,tw)*smoothstep(1.,.65,tw);
 b*=mix(1.,.62+.56*tw,tk*uDenim)*mix(1.,.72+.56*sl,uDenim*calm(fwidth(vUv.x)*180.))*mix(1.,.74+.52*wo,uDenim);b=mix(b,b*.7+vec3(.10,.12,.15),uDenim*clamp(max(abs(fo.x),abs(fo.y))*.9,0.,.55));
 {vec2 kn=vec2(sin(th.x*6.2832),sin(th.y*6.2832+3.1416*step(.5,fract(th.x))));fo+=mix(kn*vec2(.10,.07),vec2(.12)*(tw-.5),uDenim)*calm(fw.x+fw.y);b*=mix(.97+.06*vn(vUv*vec2(500.,320.)),1.,uDenim);}
 float metal=step(3.5,trim)*step(trim,4.5);b=mix(b,vec3(.62,.62,.64),metal);if(trim>4.5)b=vec3(.018,.018,.022);if(trim==1.||trim==2.)b=b*.5+vec3(.32,.35,.38);
 vec3 ng=normalize(vN)*(back>.5?-1.:1.);n=bend(n,fo*(1.-in_)*uFoldK*(1.+.8*crease));d0=dot(n,uSun);sh=sunlit(vW,ng,.009);ao*=mix(1.,.42,in_);float nv=max(dot(n,v),0.),df=clamp((d0+.10)/1.10,0.,1.);vec3 A=around(n);A=mix(vec3(dot(A,vec3(.3,.5,.2))),A,.72)*mix(ao,1.,.12);
 c=b*(S*df*sh*mix(1.,.80,in_)*mix(1.,ao,.35)+A);float e=pow(1.-nv,3.2)*(1.-in_);c+=(b*.7+.030)*e*(S*sh*smoothstep(-.35,.5,d0)*.75+A*.8)*uStuff.z;
 // thin cloth with the sun behind it glows
 if(uThin>.01){float lit=sunlit(vW+uSun*.030,uSun,.004);c+=b*sqrt(max(b,vec3(0.)))*S*lit*smoothstep(.05,-.55,d0)*uThin*mix(1.,.75,ao);}
 {vec3 h=normalize(v+uSun);float nh=max(dot(n,h),0.),ro=mix(.52,.30,uStuff.w),f0=mix(.03,.62,metal);c+=S*sh*max(d0,0.)*ggx(nh,mix(ro,.22,metal))*(f0+.4*pow(1.-max(dot(v,h),0.),5.))*mix(uStuff.w*.9,1.6,metal)*(1.-in_)+around(reflect(-v,n))*(uStuff.w*.10*pow(1.-nv,3.)+metal*.7)*ao;}
#elif KIND==2
 // hair: streaks of single hairs, one white glint that sits on the hair and a wider one in its own colour
 vec4 tx=texture2D(uMap,vUv);float a=tx.a,tuft=-1.;
#ifdef CARDS
 // every hair ends at its own length
 {float ed=1.-abs(vE.y),e=vn(vec2(vUv.x*170.,3.))*.16+vn(vec2(vUv.x*520.,9.))*.12;
#ifdef FUR
  // short hair: each card is a tuft of single hairs that part towards the tip
  float hq=vE.y*5.5+vE.z*97.,p1=vn(vec2(hq,vE.x*1.3)),p2=vn(vec2(hq*2.3+13.,vE.x*2.1));tuft=p1*.6+p2*.4;a=smoothstep(.0,.30,ed+.25*(1.-vE.x))*smoothstep(-.10,.10,tuft-.18-.42*vE.x*vE.x)*smoothstep(0.,.10,1.04-e*1.3-vE.x);
#else
  // the picture has every hair by itself. from far away, where they run together, the gaps close
  {vec2 px=max(abs(dFdx(vUv)),abs(dFdy(vUv)))*1024.;a=min(1.,a*(1.+1.1*smoothstep(1.,7.,max(px.x,px.y*.25))));}
#ifdef KN
  a*=1.-smoothstep(.045,.12,vGap+.03*(fract(vE.z)-.5));
#endif
#endif
 }
#endif
 a=clamp((a-.34)/max(fwidth(a),1e-3)*.8+.5,0.,1.);if(a<uCut)discard;if(uCap>.5&&vP.y>uHc.y+(uCap>2.5?mix(.004,-.014,smoothstep(-.02,-.06,vP.z-uHc.z)):uCap>1.5?.018-(vP.z-uHc.z)*(vP.z<uHc.z?.40:.28):.015-.007*smoothstep(-.02,-.05,vP.z-uHc.z)))discard;ga*=a;vec3 T=normalize(vT+vec3(1e-5));
#ifdef FUR
 {vec3 q0=dFdx(vW),q1=dFdy(vW);vec2 a0=dFdx(vUv),b0=dFdy(vUv);vec3 g=(q1*a0.x-q0*b0.x)*sign(a0.x*b0.y-a0.y*b0.x);T=normalize(g-n*dot(g,n)+vec3(1e-5));}
#endif
 float hs=tuft<0.?tx.r*.92:mix(tx.r,clamp(tuft*1.7-.35,0.,1.),.75),ly=floor(vE.z),rnd=fract(vE.z),deep=mix(1.,mix(.70,1.06,clamp(ly/3.,0.,1.)),uLay);vec3 own=mix(lin(uTint),lin(uTint2),step(fract(rnd*7.31),mix(uStreak,ly<.5?.92:ly<1.5?.10:.0,uLay)*step(.001,uStreak))*smoothstep(.0,.22,vE.x+.10*rnd)),b=own*mix(mix(.45,.72,smoothstep(.25,.7,dot(own,vec3(.33)))),mix(1.65,1.30,smoothstep(.25,.7,dot(own,vec3(.33)))),hs)*(.88+.24*rnd)*mix(.72,1.12,smoothstep(0.,.6,vE.x))*deep;d0=dot(n,uSun);sh=sunlit(vW,n,.016);float tl=dot(T,uSun),sn=sqrt(max(0.,1.-tl*tl)),wr=clamp(d0*.62+.38,0.,1.);ao=mix(.62,1.,smoothstep(-.35,.35,dot(n,v)*.6+.2))*mix(1.,deep,.7);
 c=b*(S*sn*wr*mix(.18,1.,sh)*.92+around(n)*ao);vec3 h=normalize(v+uSun);float t1=dot(normalize(T+n*(.08+.16*(hs-.5))),h),t2=dot(normalize(T-n*(.14+.22*(hs-.5))),h),s1=pow(max(0.,1.-t1*t1),90.),s2=pow(max(0.,1.-t2*t2),20.),on=smoothstep(-.15,.5,d0)*mix(.10,1.,sh),par=1.;
#ifdef KN
 // at the parting the hair stands up from the skin and does not shine
 par=mix(.12,1.,smoothstep(.02,.30,vE.x));c*=mix(.62,1.,par);
#endif
 vec3 warm=mix(vec3(1.),b/max(max(b.r,max(b.g,b.b)),.004),GLOW);c+=S*on*par*(s1*warm*(.030+.12*hs*hs)*GLINT+s2*(b*1.1+.006*GLINT)*(.35+.9*hs));c+=b*(b*1.4+.10)*S*pow(max(dot(-v,uSun),0.),3.)*(.35+.65*sunlit(vW+uSun*.02,uSun,.004))*sn*.85;float nv=max(dot(n,v),0.);vec3 h2=normalize(v+vec3(0.,1.,0.));float t3=dot(normalize(T+n*.1),h2);c+=around(vec3(0.,1.,0.))*par*(pow(max(0.,1.-t3*t3),26.)*warm*(.012+.05*hs)*GLINT+pow(1.-nv,3.)*(b*.5+.012*GLINT))*ao;
#elif KIND==3
 // eyes: wet, a little shaded by the lid, with the sky in them
 vec3 b=lin(texture2D(uMap,vUv).rgb);{float iris=smoothstep(.02,.10,b.r-b.g*1.5),l=dot(b,vec3(.5,.35,.15));b=mix(b*vec3(1.22,1.28,1.32),uIris*(l*4.6+.012),iris);}d0=dot(n,uSun);sh=sunlit(vW,n,.012);float lid=smoothstep(-.6,.75,-n.y+.25);c=b*(S*clamp(d0*.7+.3,0.,1.)*mix(.25,1.,sh)*.72+around(n)*1.02)*mix(.58,1.,lid);
 vec3 r=reflect(-v,n);c+=around(vec3(0.,1.,0.))*smoothstep(.10,.55,r.y)*.10+S*pow(max(dot(r,normalize(uSun+vec3(0.,.35,0.)+v*.35)),0.),260.)*1.1;
 // the small light that makes an eye look alive
 c+=vec3(.75,.80,.88)*smoothstep(.972,.988,dot(n,normalize(v+vec3(0.,.10,0.)+normalize(cross(vec3(0.,1.,0.),v))*.12)));
#elif KIND==4
 // brows and lashes: single hairs
 float a=texture2D(uMap,vUv).r;float br=step(.5,vUv.x);a=clamp((a-mix(.44+.30*smoothstep(uEyeY,uEyeY-.004,vP.y),.30,br))/max(fwidth(a),1e-3)*.7+.5,0.,1.);if(a<uCut)discard;ga*=a;vec3 b=mix(vec3(.022,.015,.012),lin(uTint)*.42+.004,br);c=b*(S*.55+around(n));
#elif KIND==5
 // canvas and rubber
 if(uPant>.5&&vP.y>.150)discard;vec3 b=lin(texture2D(uMap,vUv).rgb);float rub=step(.5,vUv.x)*step(vUv.y,.5),lace=step(.70,vUv.x)*step(.5,vUv.y);vec2 th=vUv*vec2(190.,190.),fw=fwidth(th);float wv=sin(th.x*6.28)*sin(th.y*6.28)*calm(fw.x+fw.y);b*=1.+.14*wv*(1.-rub);n=normalize(n+.0*v);d0=dot(n,uSun);sh=sunlit(vW,n,.007);float nv=max(dot(n,v),0.),df=clamp((d0+.06)/1.06,0.,1.);ao=smoothstep(-.02,.05,vP.y)*mix(1.,.45,back)*mix(1.,.55,step(.545,vUv.x)*step(vUv.x,.61)*step(.5,vUv.y));
 c=b*(S*df*sh+around(n)*ao);vec3 h=normalize(v+uSun);c+=S*sh*max(d0,0.)*ggx(max(dot(n,h),0.),mix(.60,.30,rub))*mix(.012,.045,rub)+around(reflect(-v,n))*pow(1.-nv,4.)*mix(.10,.28,rub)*ao;
#elif KIND==6
 // knitted: socks and beanie
#ifdef SOCK
 if(vP.y<uShaft)discard;
#endif
 vec3 b=lin(uTint);float rx=vUv.x*RIBS,k=calm(fwidth(rx)*2.),ry=vUv.y*RIBS*.9+.5*step(.5,fract(rx)),st=calm(fwidth(ry)*2.);float g=sin(rx*6.2832);n=bend(n,vec2(cos(rx*6.2832)*.55*k,sin(ry*6.2832)*.22*st));d0=dot(n,uSun);sh=sunlit(vW,normalize(vN)*(back>.5?-1.:1.),.009);ao=mix(1.,.72+.28*g,k)*mix(1.,.4,back);float nv=max(dot(n,v),0.),df=clamp((d0+.16)/1.16,0.,1.);b*=.94+.12*vn(vUv*vec2(300.,200.));
 c=b*(S*df*sh*mix(1.,ao,.5)+around(n)*ao);c+=(b*.8+.03)*pow(1.-nv,3.)*(S*sh*smoothstep(-.3,.5,d0)*.8+around(n));
#elif KIND==7
 // plain cotton: the cap
 vec3 b=lin(uTint);d0=dot(n,uSun);sh=sunlit(vW,n,.009);ao=mix(1.,.40,back);vec2 th=vP.xy*900.;b*=1.+.05*sin(th.x)*sin(th.y)*calm(fwidth(th.x)*.5+fwidth(th.y)*.5);if(vP.z*SIDE<uHc.z*SIDE-.05){vec2 e=(vP.xy-uHc.xy-vec2(0.,.058))/.017;float k=dot(b,vec3(.33))>.25?.0:1.,w=fwidth(e.y)+.02,on=smoothstep(1.+w,1.-w,length(e))*smoothstep(-w,w,abs(fract(e.y*1.6-.3*sin(e.x*2.4))-.5)-.13+.6*step(.05,e.y));b=mix(b,mix(vec3(.03,.05,.12),vec3(.80,.77,.70),k),on);}float nv=max(dot(n,v),0.),df=clamp((d0+.10)/1.10,0.,1.);c=b*(S*df*sh+around(n)*ao)+(b*.6+.03)*pow(1.-nv,3.2)*(S*sh*smoothstep(-.3,.5,d0)*.6+around(n)*.8);
#elif KIND==10
 // small things: gloves, a band, a watch, earbuds. uTint and how glossy; the watch says in its picture what is metal and what is glass
 vec3 b=lin(uTint);float me=step(1.5,vUv.x)*step(vUv.x,2.5)*WATCH,gl=step(2.5,vUv.x)*WATCH;b=mix(b,vec3(.60,.60,.63),me);b=mix(b,vec3(.012,.014,.02),gl);vec2 th=vP.xy*1400.;b*=1.+.18*sin(th.x)*sin(th.y+vP.z*1400.)*calm(fwidth(th.x)*.4+fwidth(th.y)*.4)*(1.-me)*(1.-gl)*(1.-SMOOTH_);d0=dot(n,uSun);sh=sunlit(vW,n,.006);ao=mix(1.,.45,back);float nv=max(dot(n,v),0.),ro=mix(mix(.55,.22,SMOOTH_),.16,max(me,gl)),f0=mix(.035,.6,me);vec3 h=normalize(v+uSun);
 c=b*(1.-.8*me)*(S*clamp((d0+.08)/1.08,0.,1.)*sh+around(n)*ao)+(b*.5+.02)*pow(1.-nv,3.)*(S*sh*smoothstep(-.3,.5,d0)*.5+around(n)*.7)*(1.-SMOOTH_)+S*sh*max(d0,0.)*ggx(max(dot(n,h),0.),ro)*f0*1.2+around(reflect(-v,n))*(f0+pow(1.-nv,4.)*.4)*mix(.35,1.,max(me,max(gl,SMOOTH_)))*ao;
#endif
 c+=lamp(vW,n,v)*b;gl_FragColor=vec4(haze(show(c),vW),ga);}`;
// deck, metal and wheels. vE.x: 0 grip, 1 picture, 2 the plies at the edge, 3 metal, 4 wheel, 5 wheel core
const BOARD_F = LIT + /* glsl */`
uniform sampler2D uMap;uniform vec3 uTint,uPly,uPly2,uCore;
void main(){clipAt(vW);float ga=there(uGone);if(ga<.02)discard;vec3 n=normalize(vN),v=normalize(cameraPosition-vW);
#if LEAVES
 shaded=dapple(vW);
#endif
 if(gl_FrontFacing==(uClip.w<1e5))n=-n;float m=floor(vE.x+.5),ro=.5,f0=.04,mt=0.,ao=1.;vec3 b=vec3(.5);
 if(m<.5){vec2 g=vP.xz*900.;float q=h21(floor(g)),k=calm(fwidth(g.x)*.5+fwidth(g.y)*.5);b=vec3(.012+.022*q*k);ro=.55;f0=.03+.10*step(.93,q)*k;vec2 z=vec2(abs(vP.x),abs(abs(vP.z)-.245));float bo=length(vec2(z.x-.0205,z.y-.0265));float s=smoothstep(.0052,.0042,bo);b=mix(b,vec3(.55),s);mt=s;ro=mix(ro,.3,s);b*=1.-.6*smoothstep(.0075,.0055,bo)*(1.-s);}
 else if(m<1.5){b=lin(texture2D(uMap,vUv).rgb);ro=.24;f0=.045;}
 else if(m<2.5){float t=vUv.y*7.,k=mod(floor(t),2.);b=lin(mix(uPly2,uPly,step(2.,floor(t))*step(floor(t),2.5)+step(4.,floor(t))*step(floor(t),4.5)))*mix(1.,.82,k);ro=.5;}
 else if(m<3.5){b=vec3(.60,.62,.66);mt=1.;ro=.30;ao=.75;}
 else if(m<4.5){b=lin(uTint);ro=.34;f0=.045;}
 else{b=lin(uCore);mt=step(b.b,b.r*1.25)*step(b.r,b.b*1.25);ro=.28;ao=.8;}
 float d0=dot(n,uSun),sh=sunlit(vW,n,.006),nv=max(dot(n,v),0.);vec3 h=normalize(v+uSun),S=sunc(),F=mix(vec3(f0),b,mt)+(1.-mix(vec3(f0),b,mt))*pow(1.-nv,5.)*(1.-ro*.6);ao*=mix(.85,1.,smoothstep(-.9,.3,n.y));
 vec3 r=reflect(-v,n),env=around(r)*mix(1.,mix(.55,1.55,smoothstep(-.05,.10,r.y+.06*sin(r.x*7.))),1.-ro);vec3 c=b*(1.-mt)*(S*clamp(d0,0.,1.)*sh+around(n)*ao)+S*sh*clamp(d0*3.,0.,1.)*F*min(ggx(max(dot(n,h),0.),ro*ro)*.45,6.)+env*F*ao*(1.+mt*.7);
 // on the sky road the board shines by itself: wheels most of all, the edge of the wood and the picture under it less
 c+=lamp(vW,n,v)*b*.6+lin(uGlow)*(m<.5?.0:m<1.5?.16+.9*dot(b,vec3(.33)):m<2.5?1.1:m<3.5?.12:m<4.5?.55+1.5*pow(1.-nv,2.):1.6);
 gl_FragColor=vec4(haze(show(c),vW),ga);}`;
const CAST_F = /* glsl */`precision highp float;varying vec3 vE;varying vec2 vUv;
#ifdef CARDS
${NOISE}
#endif
void main(){
#ifdef CARDS
 if(vE.x>1.02-vn(vec2(vUv.x*170.,3.))*.16-vn(vec2(vUv.x*520.,9.))*.12)discard;
#endif
 float z=gl_FragCoord.z*255.;gl_FragColor=vec4(floor(z)/255.,fract(z),0.,1.);}`;

const LONG = { };
// one kind of stuff, drawn twice: as it is seen, and as the sun sees it
export function stuff(V_, F_, defines, uniforms, o = {}) {
  const seen = mat({ vertexShader: V_, fragmentShader: F_, defines, uniforms, side: o.side ?? THREE.DoubleSide }); if (o.holes) seen.alphaToCoverage = true; seen.userData.holes = !!o.holes;
  const sun = mat({ vertexShader: V_, fragmentShader: CAST_F, defines: { ...defines, CAST: 1 }, uniforms }); return { seen, sun };
}
export const look = (k, u, defs = {}, o) => stuff(defs.KN ? LOCK_V : BODY_V, LOOK_F, { KIND: k, TAPS: LONG.taps || 12, ...defs }, u, o);
export const deck = u => stuff(BOARD_V, BOARD_F, { KIND: 9, TAPS: LONG.taps || 12 }, u);
export const quick = lite => { LONG.taps = lite ? 6 : 12; LONG.size = lite ? 640 : 1024; LONG.rate = lite ? 150 : 240; LONG.soft = lite ? 12 : 24; LONG.seek = lite ? 9 : 14; };
export const pace = () => LONG.rate || 240;

// the sun's own picture of one skater
const DUMMY = new THREE.Camera(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), SPAN = 1.25, DEEP = 2.4;
export class Sunlight {
  constructor() { const n = LONG.size || 1024, t = this.t = new THREE.WebGLRenderTarget(n, n, { depthBuffer: true, stencilBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), d = t.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); d.format = THREE.DepthFormat; d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; this.u = { uSunT: { value: d }, uSunM: { value: new THREE.Matrix4() }, uSoft: { value: 3.6 / n }, uSunD: { value: t.texture }, uSunC: { value: new THREE.Vector3() }, uSunX: { value: new THREE.Vector3() }, uSunY: { value: new THREE.Vector3() } }; this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = true; }
  // c: the middle of the skater
  shoot(R, c) { const s = U.uSun.value; Z.copy(s); X.set(s.z, 0, -s.x); if (X.lengthSq() < 1e-4) X.set(1, 0, 0); X.normalize(); Y.crossVectors(Z, X); const k = 1 / SPAN, d = 1 / DEEP, u = this.u; u.uSunC.value.copy(c); u.uSunX.value.copy(X).multiplyScalar(SPAN); u.uSunY.value.copy(Y).multiplyScalar(SPAN); u.uSunM.value.set(X.x * k, X.y * k, X.z * k, -X.dot(c) * k, Y.x * k, Y.y * k, Y.z * k, -Y.dot(c) * k, -Z.x * d, -Z.y * d, -Z.z * d, Z.dot(c) * d, 0, 0, 0, 1); const was = R.getRenderTarget(), col = R.getClearColor(OLD), al = R.getClearAlpha(); R.setRenderTarget(this.t); R.setClearColor(0xffffff, 1); R.clear(); R.render(this.scene, DUMMY); R.setClearColor(col, al); R.setRenderTarget(was); }
}
const OLD = new THREE.Color();
// the shadow on the road: one sheet laid on the ground wherever the sun's picture falls. sharp where the feet are, soft where the head is, as real shadows are
const SHADE_V = /* glsl */`uniform vec3 uSun,uSunC,uSunX,uSunY;uniform vec4 uGround;varying vec3 vW;void main(){vec3 w=uSunC+uSunX*position.x+uSunY*position.y;w-=uSun*dot(vec4(w,1.),uGround)/max(dot(uSun,uGround.xyz),.12);vW=w;gl_Position=projectionMatrix*viewMatrix*vec4(w+uGround.xyz*.010,1.);}`;
const SHADE_F = COMMON_F + WETNESS + /* glsl */`
#define LEAVES ${+COMMON_F.includes('float dapple(')}
uniform vec3 uUmbra;
precision highp sampler2DShadow;varying vec3 vW;uniform sampler2DShadow uSunT;uniform sampler2D uSunD;uniform mat4 uSunM;uniform float uDark,uGone;uniform vec4 uUnderB;
void main(){clipAt(vW);vec3 s=(uSunM*vec4(vW,1.)).xyz*.5+.5;float t0=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.2832,n=0.,z=0.;
 // how high above the road is what stands in the light here
 for(int i=0;i<SEEK;i++){float a=float(i)*2.39996+t0*.5,q=sqrt((float(i)+.5)/float(SEEK))*.030;vec2 e=texture2D(uSunD,s.xy+q*vec2(cos(a),sin(a))).rg;float d=e.r+e.g/255.;if(d<min(s.z,.9999)-.0015){n+=1.;z+=s.z-d;}}
 float k=0.;if(n>.5){float r=clamp(z/n*${DEEP.toFixed(1)}*2.*.0115,.0012,.024);for(int i=0;i<SOFT;i++){float a=float(i)*2.39996+t0*.5,q=sqrt((float(i)+.5)/float(SOFT))*r;k+=1.-texture(uSunT,vec3(s.xy+q*vec2(cos(a),sin(a)),min(s.z,.9999)-.0015));}k/=float(SOFT);}
 // under the board hardly any sky is seen either
 vec2 e=vW.xz-uUnderB.xy;vec2 f=uUnderB.zw;float l=length(f)+1e-4;f/=l;vec2 b=vec2(dot(e,f),dot(e,vec2(-f.y,f.x)));float u=exp(-pow(abs(b.x)/.40,4.)-pow(abs(b.y)/.115,2.))*smoothstep(0.,.5,l)*.55;float d=1.-(1.-k*uDark)*(1.-u);
 d*=(1.-.72*wetness(vW.xz))*(1.-uGone);
#if LEAVES
 d*=mix(.35,1.,dapple(vW));   // where a tree already keeps the sun off, a second shadow would be too much
#endif
 if(d<.004)discard;gl_FragColor=vec4(uUmbra*.654,d);}`;
export const shade = (u, dark = .66) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat({ vertexShader: SHADE_V, fragmentShader: SHADE_F, defines: { SOFT: LONG.soft || 24, SEEK: LONG.seek || 14 }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, uniforms: { ...u, uDark: { value: dark }, uUmbra: U.uUmbra } })); m.frustumCulled = false; m.renderOrder = 21; m.name = 'shade'; return m; };
