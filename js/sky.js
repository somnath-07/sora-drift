// The painted sky. Clouds are piled up out of thousands of round puffs, shaded in five flat tones, and laid once
// into a picture that goes all the way round, with the mountains and the sea below them.
import { THREE, U, NOISE, rng, mix, clamp, sin, cos, PI, D2R, hex, mat, COMMON_F } from './common.js';
import { AURORA } from './aurora.js';
export const EL0 = -16, EL1 = 74;    // from how far below the horizon to how high the picture reaches, degrees

const PUFF_V = /* glsl */`
attribute vec4 aAt;attribute vec4 aForm;attribute vec2 aSeed;varying vec2 vQ;varying vec4 vForm;varying vec2 vSeed;varying float vZ,vR,vY;uniform vec4 uFrame;
void main(){vQ=position.xy*2.;vForm=aForm;vSeed=aSeed;vR=aAt.w;vZ=aAt.z;vec2 p=aAt.xy+vQ*aAt.w;vY=p.y;
 gl_Position=vec4((p-uFrame.xy)/(uFrame.zw-uFrame.xy)*2.-1.,0.,1.);}`;
const PUFF_F = /* glsl */`
precision highp float;varying vec2 vQ;varying vec4 vForm;varying vec2 vSeed;varying float vZ,vR,vY;uniform float uLeaf;
${NOISE}
void main(){float a=atan(vQ.y,vQ.x),r=length(vQ);float e=1.-uLeaf*(.32*vn(vec2(a*4.+vSeed.x*40.,vSeed.x*9.))+.2*vn(vec2(a*11.,vSeed.x*5.)));r/=e;
 if(r>1.||vY<vSeed.y)discard;float z=sqrt(1.-r*r);vec3 n=normalize(mix(vec3(vQ/e,z),vForm.xyz,.66));
 gl_FragDepth=clamp(.5-(vZ+z*vR)*.004,0.,1.);gl_FragColor=vec4(n.xy*.5+.5,vForm.w,1.);}`;

// one cloud: lobes stacked into a tower, smaller puffs budding from each, and smaller ones from those
export function pile(out, r, x, y, W, H, z, o = {}) {
  const lobes = o.lobes || 14, bud = o.bud || 13, bud2 = o.bud2 ?? 6, big = o.big || .3, floor_ = o.floor ?? y;
  const push = (px, py, pz, R, nx, ny, nz, tone) => out.push([px, py, pz, R, nx, ny, nz, clamp(tone), r(), floor_]);
  for (let i = 0; i < lobes; i++) {
    const t = Math.pow(i / lobes, .85), wide = (o.dome ? Math.sqrt(1 - t * t * .9) : 1 - .62 * t) * W * .5, R = mix(big, big * .62, t) * Math.min(W, H * 1.4) * (.75 + .5 * r());
    const lx = x + (r() + r() - 1) * wide * 1.05, ly = y + t * (H - R) + R * .25, lz = z + (r() - .5) * W * .5, lf = [(lx - x) / W * 1.5, .25 + t * .7, .6];
    push(lx, ly, lz, R, lf[0], lf[1], lf[2], .2 + .6 * t);
    for (let j = 0; j < bud; j++) {
      const a = PI * (-.18 + 1.36 * r()), q = R * (.24 + .3 * r()), d = R * (.72 + .22 * r()), bz = lz + R * (r() * .9 - .1), bx = lx + cos(a) * d, by = ly + sin(a) * d, f = [cos(a) * .75, sin(a) * .8, .55];
      push(bx, by, bz, q, f[0], f[1], f[2], .15 + .6 * t + .25 * sin(a));
      for (let m = 0; m < bud2; m++) { const b = a + (r() - .5) * 2.7, s = q * (.28 + .3 * r()), e = q * (.75 + .2 * r()); push(bx + cos(b) * e, by + sin(b) * e, bz + q * (r() * .8), s, mix(f[0], cos(b), .5), mix(f[1], sin(b), .5), .5, .15 + .6 * t + .25 * sin(b)); }
    }
  }
}
export function puffs(list, frame, leaf = 0) {
  const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position);
  const n = list.length, a = new Float32Array(n * 4), f = new Float32Array(n * 4), s = new Float32Array(n * 2);
  list.forEach((p, i) => { a.set(p.slice(0, 4), i * 4); f.set(p.slice(4, 8), i * 4); s.set(p.slice(8, 10), i * 2); });
  g.setAttribute('aAt', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aForm', new THREE.InstancedBufferAttribute(f, 4)); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s, 2)); g.instanceCount = n;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: PUFF_V, fragmentShader: PUFF_F, side: THREE.DoubleSide, uniforms: { uFrame: { value: frame }, uLeaf: { value: leaf } } })); m.frustumCulled = false; return m;
}
export const FULL_V = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
export const full = (frag, uniforms, extra = {}) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: FULL_V, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, ...extra })); m.frustumCulled = false; return m; };
export const CAM = new THREE.Camera();
export function draw(R, mesh, target, clear) { const s = new THREE.Scene(); s.add(mesh); R.setRenderTarget(target); if (clear) { R.setClearColor(0, 0); R.clear(); } R.render(s, CAM); R.setRenderTarget(null); mesh.geometry.dispose(); mesh.material.dispose(); }

// the country below the road: height, coast and woods, laid out by direction (across) and by the logarithm of distance (up), as seen from the ridge
const R0 = .5, R1 = 46;   // kilometres
const LAND = /* glsl */`
precision highp float;varying vec2 vUv;uniform float uSeed,uOpen;
${NOISE}
float rdg(vec2 p){float r=0.,a=.5,w=1.;for(int i=0;i<7;i++){float n=1.-abs(vn(p)*2.-1.);n*=n*w;w=clamp(n*1.7,0.,1.);r+=n*a;a*=.5;p=mat2(1.62,1.18,-1.18,1.62)*p+vec2(3.7,8.1);}return r;}
void main(){float az=vUv.x*6.2831853,r=${R0.toFixed(2)}*exp(vUv.y*${Math.log(R1 / R0).toFixed(5)});vec2 p=vec2(sin(az),-cos(az))*r;
 vec2 w=p+1.5*(vec2(fbm(p*.30+uSeed),fbm(p*.30+uSeed+19.))-.5)*2.;float n=fbm(w*.155+uSeed*1.7);float far=smoothstep(8.,17.,r),near=1.-smoothstep(1.2,2.9,r);
 float ahead=smoothstep(-.2,.9,cos(az-.15));float mid=smoothstep(2.6,4.2,r)*(1.-smoothstep(8.5,11.,r));float land=(n-.545)*2.9+far*(1.15-.35*ahead)+near*.62-uOpen*ahead*(1.-far)*.30+mid*.55*smoothstep(.52,.70,fbm(w*.31+uSeed*2.3+7.));land+=(fbm(p*1.7+4.)-.5)*.16+(fbm(p*7.+4.)-.5)*.05;
 float hills=rdg(w*.42+uSeed*3.1),rise=smoothstep(.13,.95,land);float h=land>0.?.012+land*.03+rise*(hills*(.40+1.35*far*smoothstep(9.,24.,r)+.25*far)+.05):land*.2;
 h+=step(0.,land)*rise*(fbm(p*9.)-.5)*.035;gl_FragColor=vec4(h,land,hills,1.);}`;

const PAINT = /* glsl */`
precision highp float;varying vec2 vUv;uniform sampler2D uP;uniform vec2 uPx;uniform vec3 uS[4],uC[5],uH[4],uSea[2],uFleck,uCirrus,uGlow;uniform vec3 uSunD;uniform float uGlowK,uStars,uCity,uSeed,uHz;uniform vec4 uLB,uLA;uniform float uCl,uTown;uniform vec4 uTq;uniform sampler2D uMap;uniform vec3 uG[3],uMist;uniform float uHigh,uFl;
${NOISE}
const float LR=${Math.log(R1 / R0).toFixed(5)};
vec4 lay(float u,float r){return textureLod(uMap,vec2(u,log(r/${R0.toFixed(2)})/LR),0.);}
vec4 layp(vec2 p){return lay(atan(p.x,-p.y)/6.2831853,length(p));}
float cel(float x,float a,float s){return smoothstep(a-s,a+s,x);}
float ridge(vec3 d,float f,float seed){float r=0.,a=.5;vec3 p=d*f+seed;for(int i=0;i<5;i++){float n=1.-abs(vn3(p)*2.-1.);r+=n*n*a;a*=.5;p*=2.1;}return r;}
float rg(vec3 p){float r=0.,a=.55;for(int i=0;i<4;i++){r+=(1.-abs(vn3(p)*2.-1.))*a;a*=.5;p=p*2.07+3.1;}return r;}
vec3 cloudTone(float l,vec2 q){float f=fbm(q*1.7),g=fbm(q*6.5+3.);l+=(f-.5)*.20+(g-.5)*.10;
 vec3 c=uC[4];c=mix(c,uC[3],smoothstep(.12,.34,l));c=mix(c,uC[2],smoothstep(.34,.50,l));c=mix(c,uC[1],smoothstep(.50,.63,l));c=mix(c,uC[0],smoothstep(.66,.80,l));c+=(uC[0]-c)*smoothstep(.80,1.02,l)*.8;return c;}
void main(){float az=vUv.x*6.2831853,el=mix(${EL0.toFixed(1)},${EL1.toFixed(1)},vUv.y);vec2 q=vec2(vUv.x*360.,el);
 vec3 d=vec3(cos(az),0.,sin(az));vec3 dir=vec3(sin(az)*cos(radians(el)),sin(radians(el)),-cos(az)*cos(radians(el)));
 el-=uHz;q.y=el;   // the land lies in a valley below the road: its horizon stands high in the picture
 float e=el+(vn3(d*3.+vec3(0,el*.12,0))-.5)*9.*smoothstep(0.,20.,el);
 vec3 c=mix(uS[3],uS[2],smoothstep(0.,9.,e));c=mix(c,uS[1],smoothstep(7.,26.,e));c=mix(c,uS[0],smoothstep(24.,62.,e));
 float sd=max(dot(dir,uSunD),0.);c=mix(c,uGlow,uGlowK*(pow(sd,6.)*.55+pow(sd,60.)*.6));
 // stars, in the last deep blue
 vec2 sc=floor(q*4.);float st=h21(sc);c+=uStars*step(.9975,st)*smoothstep(.45,.0,length(fract(q*4.)-.5))*smoothstep(26.,50.,el);
 // long brushed veils high up
 float ang=.42;vec3 p3=d*5.5;float drift=el*.075;float v=fbm3(vec3(p3.x*1.1+drift*3.,p3.z*1.1-drift*2.,el*.10+p3.x*.8)+uSeed);
 float hair=fbm3(vec3(p3.x*2.+el*.12,el*.55-p3.x*2.6,p3.z*2.-el*.1)+uSeed*2.);
 float ci=smoothstep(.47,.70,v)*smoothstep(.38,.62,hair)*smoothstep(9.,24.,el);c=mix(c,uCirrus,ci*.66);
 c=mix(c,uC[0],smoothstep(.62,.8,v)*smoothstep(.56,.7,hair)*smoothstep(20.,34.,el)*.55);
 // little flat clouds in shoals, hard at the edge
 float sh=fbm3(d*4.+vec3(0.,el*.06,0.)+uSeed*3.);float fl=fbm3(vec3(d.x*22.,el*1.5,d.z*22.)+uSeed);
 float fk=smoothstep(.655,.668,fl+(sh-.5)*.62)*smoothstep(9.,14.,el)*(1.-smoothstep(40.,46.,el));
 float fk2=smoothstep(.685,.70,fl+(sh-.5)*.62+.02*vn3(d*90.));c=mix(c,mix(mix(uFleck,uS[1],.38),uFleck,fk2),fk*.92*uFl);
 // the piled clouds
 vec2 wz=vec2(fbm(q*1.5)-.5,fbm(q*1.5+31.)-.5)*1.15+vec2(fbm(q*6.+7.)-.5,fbm(q*6.+53.)-.5)*.42;vec4 a=texture2D(uP,vUv+wz*vec2(1./360.,1./90.));float keep=0.;
 if(a.a>.5){vec3 n=vec3(a.xy*2.-1.,0.);n.z=sqrt(max(0.,1.-dot(n.xy,n.xy)));float side=clamp(dot(normalize(vec3(uSunD.x,0,uSunD.z)),vec3(d.z*0.+cos(az),0.,sin(az)))*1.3,-1.,1.);
  vec3 L=normalize(vec3(mix(-.62,.62,step(0.,side))*(.45+.55*abs(side)),.72,.42));
  float l=dot(n,L)*.47+uCl+(a.b-.5)*.42;vec3 cc=cloudTone(l,q);
  float low=1.-smoothstep(1.5,11.,el);cc=mix(cc,mix(uFleck,uC[2],.45),low*.46);c=cc;}
 // mist where sky and land meet
 c=mix(c,mix(uS[3],uC[0],.3),smoothstep(4.5,.5,el)*.55);
 // the land: a bay far below, headlands, towns along the water, and ranges behind it
 if(el<7.){float sl=tan(radians(el)),r=${R0.toFixed(2)}*1.02,pr=r,hit=-1.;for(int i=0;i<230;i++){float y=uHigh+r*sl;float hh=max(lay(vUv.x,r).r,0.);if(y<hh){hit=r;break;}pr=r;r*=1.0195;if(r>${(R1 * .97).toFixed(1)})break;}
  if(hit>0.){float lo=pr,hi=hit;for(int i=0;i<7;i++){float m=.5*(lo+hi);if(uHigh+m*sl<max(lay(vUv.x,m).r,0.))hi=m;else lo=m;}hit=hi;}
  else if(sl<-.002){float rs=-uHigh/sl;if(rs<400.)hit=min(rs,${(R1 * .97).toFixed(1)});}
  if(hit>0.){r=hit;vec2 p=vec2(sin(az),-cos(az))*r;vec4 m=lay(vUv.x,r);float fog=1.-exp(-pow(r/15.,1.15));vec3 g;vec2 sun=normalize(uSunD.xz);
   float cs=smoothstep(.50,.62,fbm(p*.42+uSeed*5.));   // shadows of clouds, wandering over it all
   if(m.g<=0.||m.r<=0.){float dp=-m.g,px=r*.0012;   // water: pale over the sand, green, then deep
    vec3 deep=uSea[0],mid=mix(uSea[0],uTq.rgb,.45*uTq.a),sh=mix(uSea[0],uTq.rgb,uTq.a);g=mix(mix(sh,vec3(1.),.30),sh,smoothstep(.0,.07,dp));g=mix(g,mid,smoothstep(.05,.30,dp+.12*(fbm(p*1.1)-.5)));g=mix(g,deep,smoothstep(.22,.75,dp+.2*(fbm(p*.7)-.5)));
    g*=mix(1.,.86,smoothstep(.4,.62,fbm(p*vec2(1.3,1.3)+8.)));g*=1.-.16*cs;
    vec2 wv=mat2(.82,.57,-.57,.82)*p;float ch=vn(wv*vec2(9.,46.))*.6+vn(wv*vec2(23.,110.))*.4;float cl=1.-smoothstep(5.,13.,r);g*=1.+(ch-.5)*.26*cl;
    float glit=pow(max(dot(normalize(vec3(p.x,0,p.y)),vec3(sun.x,0,sun.y)),0.),10.);g=mix(g,mix(uSea[1],uGlow,uGlowK*.6),smoothstep(.60,.74,ch+glit*.16)*(.20+.6*glit)*mix(.45,1.,cl));
    // surf: a hard white edge, then broken lines of it further out
    float br=fbm(p*5.);float s0=smoothstep(-.012-px*.6,-.004,-dp)*step(.28,br),s1=smoothstep(.012,.004,abs(dp-.042-.022*(fbm(p*3.)-.5)))*smoothstep(.40,.52,br),s2=smoothstep(.010,.003,abs(dp-.088-.06*(fbm(p*2.2+3.)-.5)))*smoothstep(.50,.60,br);g=mix(g,uSea[1],clamp(s0+s1*.9+s2*.7,0.,1.));
    float lng=fbm(wv*vec2(1.1,7.)+2.);g=mix(g,uSea[1],smoothstep(.655,.70,lng)*smoothstep(.35,.6,ch)*.75);
    // boats
    vec2 bg=vec2(q.x*1.6,q.y*3.2),bc=floor(bg),bf=fract(bg)-vec2(.3+.4*h21(bc+3.),.5);float bo=step(.965,h21(bc))*smoothstep(.05,.10,dp)*step(2.4,r)*step(r,11.);float hull=step(abs(bf.x),.055)*step(abs(bf.y),.055),sail=step(abs(bf.x-.01),.022)*step(abs(bf.y-.09),.07),wake=step(.05,bf.x)*step(bf.x,.40)*step(abs(bf.y+.03),.028+.05*bf.x);g=mix(g,uSea[1],bo*max(sail,wake*.8*(1.-bf.x*2.2)));g=mix(g,vec3(.16,.22,.36),bo*hull);}
   else{// woods in light and shade, fields, beaches, roofs
    float e1=.012+r*.004;vec2 n=vec2(layp(p+vec2(e1,0.)).r-layp(p-vec2(e1,0.)).r,layp(p+vec2(0.,e1)).r-layp(p-vec2(0.,e1)).r)/(2.*e1);float can=fbm(p*mix(34.,9.,smoothstep(2.,12.,r)))-.5,can2=vn(p*mix(120.,26.,smoothstep(2.,12.,r)))-.5;
    vec3 nn=normalize(vec3(-n.x*1.5+can*.5,1.,-n.y*1.5+can2*.4));vec3 L=normalize(vec3(sun.x,.62,sun.y));float l=dot(nn,L);float sha=1.,sr=.03+r*.006;for(int i=1;i<14;i++){float t=sr*float(i)*(.6+.18*float(i));if(max(layp(p+sun*t).r,0.)>m.r+t*.52+.004){sha=0.;break;}}
    l=mix(l*.45,l,sha)-.16*cs;l+=can*.22;g=mix(uG[0],uG[1],smoothstep(.36,.50,l));g=mix(g,uG[2],smoothstep(.66,.82,l));g=mix(g,uG[0]*.82,smoothstep(.30,.12,l));float rock=smoothstep(.75,1.1,m.r)*smoothstep(.45,.6,fbm(p*6.));g=mix(g,mix(uH[1],uH[0],.6),rock*.55);
    float flat_=smoothstep(.55,.20,length(n)),low=smoothstep(.55,.16,m.g);g=mix(g,mix(uG[2],vec3(.93,.90,.70),.35),flat_*low*.55*smoothstep(.45,.6,vn(p*3.+2.)));
    float beach=smoothstep(.030,.012,m.g);g=mix(g,vec3(.97,.92,.80)*mix(vec3(1.),uLB.xxx*0.+vec3(1.),.5),beach*.9);
    float dens=flat_*low*smoothstep(.36,.56,fbm(p*.9+uSeed)+.22*low)*(1.-beach);if(uTown>0.&&dens>.02){float hk=r<3.4?.5:r<6.5?.75:1.;vec2 hg=vec2(q.x*9.5,q.y*17.)*hk;hg.y+=2.6*vn(vec2(q.x*.8,r*2.))+.9*vn(vec2(q.x*3.,4.));hg.x+=h21(vec2(floor(hg.y),2.))*7.+.35*sin(hg.y*2.);vec2 hc=floor(hg),hf=fract(hg);float h1=h21(hc),h2=h21(hc+7.3),sw=.035+r*.004,st=r>7.?1.:step(sw,abs(fract(p.x*2.3+p.y*1.1+.25*vn(p*2.))-.5)*2.)*step(sw,abs(fract(p.y*1.9-p.x*.8+.25*vn(p*2.+5.))-.5)*2.);h1+=.35*step(.5,vn(p*7.));if(h1<dens*1.05){vec2 o=vec2(.04+.18*h2,.05+.15*fract(h2*9.)),z=vec2(.52+.36*fract(h2*17.),.50+.36*fract(h2*41.));float in_=step(o.x,hf.x)*step(hf.x,o.x+z.x)*step(o.y,hf.y)*step(hf.y,o.y+z.y);float top_=step(o.y+z.y*.45,hf.y);
      vec3 roof=h2<.36?vec3(.62,.70,.84):h2<.56?vec3(.94,.95,.98):h2<.74?vec3(.90,.70,.60):h2<.88?vec3(.45,.56,.76):vec3(.97,.88,.72);vec3 wall=mix(vec3(.96,.96,.97),vec3(.60,.70,.86),step(.5,fract(h2*5.)));vec3 hs=mix(wall,roof,top_)*mix(.80,1.03,sha)*(1.-.16*cs);g=mix(g*mix(1.,.82,dens),hs,in_*st*uTown);keep=.75*dens;}}
    }
   g*=mix(vec3(1.),uLB.yyy*0.+vec3(1.),1.);g=mix(g,uMist,fog*.80);g=mix(g,mix(uMist,uC[0],.55),smoothstep(-2.4,-.2,el)*(1.-smoothstep(.0,.5,m.r))*.35);c=g;keep=max(keep,.35);}}
 // a city on the near shore, windows lit
 if(uCity>0.){for(int k=0;k<3;k++){float fk_=float(k);float wv=mix(.62,1.25,fk_/2.);float cx=floor(q.x/wv);float r=h21(vec2(cx,3.+fk_*7.));float dens=smoothstep(.36,.62,vn(vec2(cx*wv*.043+fk_*5.3+uSeed*3.1,fk_*7.+uSeed)));float top=mix(-16.,-1.5+(r*r*9.5+1.)*dens*mix(1.25,.72,fk_/2.),smoothstep(.02,.35,dens));
   if(el<top&&dens>.02){vec3 b=mix(mix(uH[1],uS[3],.38),uH[3]*.72,fk_/2.);float ex=fract(q.x/wv);b*=mix(1.,(ex<.22?1.22:1.)*mix(.84,1.12,fract(r*37.)),.35+.325*fk_);vec2 wq=vec2(ex*4.,el*(4.4-fk_));vec2 wi=floor(wq);float on=step(.60,h21(wi+cx*13.+fk_*91.));vec2 wf=fract(wq);float win=step(.25,wf.x)*step(.3,wf.y);
    b=mix(b,mix(vec3(1.,.86,.62),vec3(.55,.95,1.),step(.6,h21(vec2(cx,wi.y)))),on*win*(fk_<.5?.16:.45+.45*fk_/2.));if(r>.72&&ex>.22&&el>top-1.4-r)b=mix(vec3(.35,.9,1.),vec3(1.,.55,.8),step(.86,r))*(.75+.25*step(.5,fract(el*3.)))*mix(.82,1.,fk_/2.);b=mix(b,uMist,smoothstep(3.,-7.,el)*(.5-.16*fk_));c=mix(b,c,fk_<.5?smoothstep(2.2,-1.6,el):fk_<1.5?smoothstep(-1.6,-6.,el):0.);keep=.6;}}}
 gl_FragColor=vec4(c,1.-keep);}`;
// a last pass with a small flat brush, so nothing in the picture looks computed
export const BRUSH = /* glsl */`
precision highp float;varying vec2 vUv;uniform sampler2D uT;uniform vec2 uPx;
void main(){vec3 m[4];vec3 s[4];for(int i=0;i<4;i++){m[i]=vec3(0);s[i]=vec3(0);}const int R=2;float n=float((R+1)*(R+1));
 for(int j=0;j<=R;j++)for(int i=0;i<=R;i++){vec3 c;vec2 o=vec2(float(i),float(j))*uPx;
  c=texture2D(uT,vUv+vec2(-o.x,-o.y)).rgb;m[0]+=c;s[0]+=c*c;c=texture2D(uT,vUv+vec2(o.x,-o.y)).rgb;m[1]+=c;s[1]+=c*c;
  c=texture2D(uT,vUv+vec2(o.x,o.y)).rgb;m[2]+=c;s[2]+=c*c;c=texture2D(uT,vUv+vec2(-o.x,o.y)).rgb;m[3]+=c;s[3]+=c*c;}
 float best=1e9;vec3 r=vec3(0);for(int k=0;k<4;k++){vec3 a=m[k]/n;vec3 v=abs(s[k]/n-a*a);float t=v.r+v.g+v.b;if(t<best){best=t;r=a;}}
 vec4 o=texture2D(uT,vUv);gl_FragColor=vec4(mix(o.rgb,r,o.a*.88),1.);}`;

export function bakeSky(R, C, width) {
  const w = width, h = Math.round(w / 4), r = rng(C.seed * 31 + 5), list = [];
  const cloud = (x, y, W, H, z, o) => { pile(list, r, x, y, W, H, z, o); if (x - W < 0) pile(list, rng(9), x + 360, y, W, H, z, o); };
  // the great towers. azimuth 0 is where the road sets off; one stands ahead on the left, one on the right, as in the picture this comes from
  const T = [[-15, 19, 31], [21, 15, 16], [52, 21, 24], [84, 17, 15], [118, 22, 27], [152, 17, 17], [186, 22, 30], [220, 16, 15], [254, 21, 26], [288, 17, 17], [320, 20, 21]];
  for (const [a, W, H] of T) { if (C.glow[1] && Math.abs(a - C.sunAz) < 17) continue; const x = (a + 360 + (r() - .5) * 8) % 360, y = C.cloudBase - 1 + C.hz; for (const dx of [-360, 0, 360]) if (x + dx > -45 && x + dx < 405) { const q = rng(a * 7 + 1000 + C.seed); pile(list, q, x + dx, y, W, H, 20, { lobes: 38, big: .185, bud: 20, bud2: 10 }); pile(list, q, x + dx + W * .3, y, W * .95, H * .42, 30, { lobes: 18, big: .22, bud: 16, bud2: 8 }); pile(list, q, x + dx - W * .38, y, W * .8, H * .33, 32, { lobes: 15, big: .24, bud: 16, bud2: 8 }); } }
  // the long line of cumulus on the horizon
  for (let x = 0; x < 360; x += 8.5) { const near = C.glow[1] && Math.abs((x - C.sunAz + 540) % 360 - 180) < 15, W = 11 + r() * 8, H = (3.5 + r() * 5.5) * (near ? .35 : 1), q = r() * 1e6 | 0; for (const dx of [-360, 0, 360]) if (x + dx > -20 && x + dx < 380) pile(list, rng(q), x + dx, C.cloudBase - 1.6 + C.hz, W, H, 45 + (q % 9), { lobes: 12, big: .28, bud: 14, bud2: 8 }); }
  // a few loose ones, higher
  for (let i = 0; i < 13; i++) { const x = r() * 360, y = 17 + C.hz + r() * 24, W = 5 + r() * 8; pile(list, r, x, y, W, W * .36, 10, { lobes: 9, big: .24, bud: 14, bud2: 7, floor: y - W * .12 }); }
  const opt = { depthBuffer: true, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping };
  const A = new THREE.WebGLRenderTarget(w, h, opt), B = new THREE.WebGLRenderTarget(w, h, { ...opt, depthBuffer: false }), O = new THREE.WebGLRenderTarget(w, h, { ...opt, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
  draw(R, puffs(list, new THREE.Vector4(0, EL0, 360, EL1)), A, true);
  const px = new THREE.Vector2(1 / w, 1 / h), v = a => a.map(hex);
  const M = new THREE.WebGLRenderTarget(Math.min(4096, w), 1024, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
  draw(R, full(LAND, { uSeed: { value: C.seed * .61 }, uOpen: { value: C.open ?? 1 } }), M, false);
  draw(R, full(PAINT, { uMap: { value: M.texture }, uG: { value: v(C.woods) }, uMist: { value: hex(C.mist) }, uHigh: { value: C.high || .62 }, uFl: { value: C.flecks ?? 1 }, uP: { value: A.texture }, uPx: { value: px }, uS: { value: v(C.sky) }, uC: { value: v(C.cloud) }, uH: { value: v(C.hills) }, uSea: { value: v(C.sea) }, uFleck: { value: hex(C.fleck) }, uCirrus: { value: hex(C.cirrus) }, uGlow: { value: hex(C.glow[0]) }, uGlowK: { value: C.glow[1] }, uStars: { value: C.stars }, uCity: { value: C.props.city }, uSeed: { value: C.seed * .37 }, uHz: { value: C.hz }, uCl: { value: C.cloudLight ?? .27 }, uTown: { value: C.town || 0 }, uTq: { value: (c => new THREE.Vector4(c.r, c.g, c.b, C.turq ? .85 : 0))(hex(C.turq || '#000')) }, uLB: { value: new THREE.Vector4(...C.land[0]) }, uLA: { value: new THREE.Vector4(...C.land[1]) }, uSunD: { value: U.uSun.value } }), B, false);
  draw(R, full(BRUSH, { uT: { value: B.texture }, uPx: { value: px } }), O, false);
  A.dispose(); B.dispose(); M.dispose(); return O;
}
// the sky as it is seen: each pixel looks up its direction in the picture
export function skyMesh() {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: true, depthWrite: false, depthFunc: THREE.LessEqualDepth, uniforms: { uNoise: U.uNoise ||= { value: null }, uTime: U.uTime, uAurora: U.uAurora, uSky: { value: null }, uInv: { value: new THREE.Matrix4() } },
    vertexShader: 'varying vec2 vP;void main(){vP=position.xy;gl_Position=vec4(position.xy,.99999,1.);}',
    fragmentShader: `precision highp float;varying vec2 vP;uniform sampler2D uSky;uniform mat4 uInv;${AURORA}void main(){vec4 a=uInv*vec4(vP,-1.,1.),b=uInv*vec4(vP,1.,1.);vec3 d=normalize(b.xyz/b.w-a.xyz/a.w);
     float az=atan(d.x,-d.z)/6.2831853,el=degrees(asin(clamp(d.y,-1.,1.)));vec2 uv=vec2(az,clamp((el-(${EL0.toFixed(1)}))/${(EL1 - EL0).toFixed(1)},.002,.998));
     vec2 dx=dFdx(uv),dy=dFdy(uv);dx.x-=floor(dx.x+.5);dy.x-=floor(dy.x+.5);vec3 c=textureGrad(uSky,uv,dx,dy).rgb;if(uAurora>.01){float a=az*360.;vec3 k=aurora(a<0.?a+360.:a,el);c=1.-(1.-c)*(1.-clamp(k,0.,1.));}gl_FragColor=vec4(c,1.);}` }));
  m.frustumCulled = false; m.renderOrder = 50; return m;
}
