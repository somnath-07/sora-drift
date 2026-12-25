// A box of building parts: everything on the land that is neither ground nor leaf is put together from these and painted by one shader,
// which knows bark, planks, plaster, roof tiles, windows, stone walls, zinc and concrete apart.
import { THREE, COMMON_F, mat, hex, sin, cos, max, PI } from './common.js';
import { LIT } from './light.js';
import { CLOUDY } from './ground.js';
// what a part is made of
export const M = { paint: 0, concrete: 1, bark: 2, wood: 3, plaster: 4, tile: 5, terra: 6, window: 7, stone: 8, zinc: 9, glow: 10, tin: 11, sign: 12, rubber: 13, slate: 14, mirror: 15, rock: 16 };
const v = new THREE.Vector3(), w = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), nm = new THREE.Matrix3(), ID = new THREE.Matrix4();
export class Kit {
  static rough = false;   // on a phone pipes have fewer sides
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.i = []; this.T = null; this.col = [1, 1, 1]; this.id = 0; this.of = 0; }
  // from here on: which place, which colour, which stuff. of: a number of its own (0 to 1) for things that differ from house to house
  at(T) { this.T = T; if (T) nm.getNormalMatrix(T); return this; }
  use(id, color, of = this.of) { this.id = id; const c = hex(color); this.col = [c.r, c.g, c.b]; this.of = of; return this; }
  get count() { return this.p.length / 3; }
  vert(x, y, z, nx, ny, nz, s, t) {
    v.set(x, y, z); w.set(nx, ny, nz); if (this.T) { v.applyMatrix4(this.T); w.applyMatrix3(nm).normalize(); }
    this.p.push(v.x, v.y, v.z); this.n.push(w.x, w.y, w.z); this.c.push(...this.col); this.m.push(this.id, s, t, this.of);
  }
  // four corners, counter-clockwise from below left. s, t: metres along the lower edge and up
  quad(A, B, C, D, s0 = 0, t0 = 0, bend = null) {
    a.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]); b.set(D[0] - A[0], D[1] - A[1], D[2] - A[2]); const L = a.length(), H = b.length(); a.cross(b).normalize(); const k = this.count, [x, y, z] = [a.x, a.y, a.z];
    this.vert(...A, x, y, z, s0, t0); this.vert(...B, x, y, z, s0 + L, t0); this.vert(...C, x, y, z, s0 + L, t0 + H); this.vert(...D, x, y, z, s0, t0 + H); this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); return this;
  }
  tri(A, B, C) { a.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]); b.set(C[0] - A[0], C[1] - A[1], C[2] - A[2]); const L = a.length(), q = b.dot(a) / L; const H = Math.sqrt(max(0, b.lengthSq() - q * q)); a.cross(b).normalize(); const k = this.count, [x, y, z] = [a.x, a.y, a.z]; this.vert(...A, x, y, z, 0, 0); this.vert(...B, x, y, z, L, 0); this.vert(...C, x, y, z, q, H); this.i.push(k, k + 1, k + 2); return this; }
  // a box by its middle. faces: which sides are there: r l t b f k (right, left, top, bottom, front +z, back)
  box(W, H, D, x = 0, y = 0, z = 0, faces = 'rltbfk') {
    const x0 = x - W / 2, x1 = x + W / 2, y0 = y - H / 2, y1 = y + H / 2, z0 = z - D / 2, z1 = z + D / 2;
    if (faces.includes('f')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], x0, y0); if (faces.includes('k')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], x0, y0);
    if (faces.includes('r')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], z0, y0); if (faces.includes('l')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], z0, y0);
    if (faces.includes('t')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], x0, z0); if (faces.includes('b')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], x0, z0); return this;
  }
  // a pipe through points [x, y, z, radius]
  tube(P, sides = 8, cap = false) {
    if (Kit.rough && sides > 4) sides = max(4, Math.round(sides * .6));
    const k0 = this.count, n = P.length, t = new THREE.Vector3(), x = new THREE.Vector3(1, 0, 0), y = new THREE.Vector3(); let len = 0;
    for (let i = 0; i < n; i++) { const A = P[max(0, i - 1)], B = P[Math.min(n - 1, i + 1)]; t.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]).normalize(); if (!i && Math.abs(t.x) > .9) x.set(0, 0, 1); x.addScaledVector(t, -x.dot(t)).normalize(); y.crossVectors(t, x); if (i) len += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]);
      const X = [x.x, x.y, x.z], Y = [y.x, y.y, y.z]; for (let j = 0; j <= sides; j++) { const g = j / sides * 2 * PI, c = cos(g), s = sin(g), r = P[i][3], nx = X[0] * c + Y[0] * s, ny = X[1] * c + Y[1] * s, nz = X[2] * c + Y[2] * s; this.vert(P[i][0] + nx * r, P[i][1] + ny * r, P[i][2] + nz * r, nx, ny, nz, j / sides * 2 * PI * P[0][3], len); } }
    const m = sides + 1; for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) { const q = k0 + i * m + j; this.i.push(q, q + 1, q + m, q + 1, q + m + 1, q + m); }
    if (cap) { const e = P[n - 1], k = this.count; this.vert(e[0], e[1], e[2], t.x, t.y, t.z, 0, 0); for (let j = 0; j <= sides; j++) { const q = (k0 + (n - 1) * m + j) * 3; const s = this.T; this.T = null; this.vert(this.p[q], this.p[q + 1], this.p[q + 2], this.n[k * 3], this.n[k * 3 + 1], this.n[k * 3 + 2], 0, 0); this.T = s; if (j) this.i.push(k, k + j, k + j + 1); } } return this;
  }
  // a shape drawn in the plane across the road and pulled along it. ring(i): the matrix of place i. S: points [x, y]
  pull(S, n, ring, step) { const k0 = this.count, m = S.length; for (let i = 0; i <= n; i++) { this.at(ring(i)); let t = 0; for (let j = 0; j < m; j++) { const A = S[max(0, j - 1)], B = S[Math.min(m - 1, j + 1)], dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy); if (j) t += Math.hypot(S[j][0] - S[j - 1][0], S[j][1] - S[j - 1][1]); this.vert(S[j][0], S[j][1], 0, dy / l, -dx / l, 0, i * step, t); } } for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const q = k0 + i * m + j; this.i.push(q, q + 1, q + m, q + 1, q + m + 1, q + m); } this.at(null); return this; }
  // a finished thing put down somewhere else. tint: multiplies its colours, of: its own number
  stamp(K, T, tint = null, of = null) {
    const k = this.count, P = K.p, N = K.n, C = K.c, Q = K.m, e = T.elements, [e0, e1, e2, , e4, e5, e6, , e8, e9, e10, , e12, e13, e14] = e, q = 1 / Math.hypot(e0, e1, e2);
    for (let i = 0; i < P.length; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2], a = N[i], b = N[i + 1], c = N[i + 2]; this.p.push(e0 * x + e4 * y + e8 * z + e12, e1 * x + e5 * y + e9 * z + e13, e2 * x + e6 * y + e10 * z + e14); this.n.push((e0 * a + e4 * b + e8 * c) * q, (e1 * a + e5 * b + e9 * c) * q, (e2 * a + e6 * b + e10 * c) * q); if (tint) this.c.push(C[i] * tint[0], C[i + 1] * tint[1], C[i + 2] * tint[2]); else this.c.push(C[i], C[i + 1], C[i + 2]); }
    for (let i = 0; i < Q.length; i += 4) this.m.push(Q[i], Q[i + 1], Q[i + 2], of ?? Q[i + 3]); for (const j of K.i) this.i.push(k + j); return this;
  }
  // a ready-made body from three.js
  add(g, color, T, id = 0) { this.use(id, color); const s = this.T; this.at(T); const P = g.attributes.position, N = g.attributes.normal, Q = g.attributes.uv, k = this.count; for (let i = 0; i < P.count; i++) this.vert(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i), Q ? Q.getX(i) : 0, Q ? Q.getY(i) : 0); if (g.index) for (const j of g.index.array) this.i.push(k + j); else for (let j = 0; j < P.count; j++) this.i.push(k + j); g.dispose(); this.at(s); return this; }
  // the finished body. made() does it in small strokes, for a road that grows while somebody rides on it
  geo() { const it = this.made(); let q; do q = it.next(); while (!q.done); return q.value; }
  *made(stroke = 1e9) {
    const n = this.count, { p, n: N, c, m, i: I } = this, P = new Float32Array(n * 3), Q = new Int8Array(n * 3), C = new Uint8Array(n * 3), M4 = new Float32Array(n * 4), J = n > 65535 ? new Uint32Array(I.length) : new Uint16Array(I.length); let k = 0; const full = () => ++k % stroke === 0;
    for (let i = 0; i < n * 3; i++) { P[i] = p[i]; Q[i] = N[i] * 127; C[i] = Math.min(1, c[i]) * 255; if (full()) yield; } for (let i = 0; i < n * 4; i++) { M4[i] = m[i]; if (full()) yield; } for (let i = 0; i < I.length; i++) { J[i] = I[i]; if (full()) yield; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Q, 3, true)); g.setAttribute('color', new THREE.BufferAttribute(C, 3, true)); g.setAttribute('aM', new THREE.BufferAttribute(M4, 4)); g.setIndex(new THREE.BufferAttribute(J, 1)); yield; g.computeBoundingSphere(); return g;
  }
}
const V = 'attribute vec3 color;attribute vec4 aM;varying vec3 vC,vW,vN;varying vec4 vM;void main(){vC=color;vM=aM;vN=mat3(modelMatrix)*normal;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}';
const F = COMMON_F + LIT + CLOUDY + /* glsl */`
varying vec3 vC,vW,vN;varying vec4 vM;uniform float uNight,uBold,uDark;uniform vec3 uSky[2];uniform sampler2D uCliff;
// stones of a dry wall: how near the joint, and which stone
vec2 stones(vec2 p){p.x+=.25*sin(p.y*1.7);vec2 i=floor(p),f=fract(p);float a=9.,b=9.,k=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(float(x),float(y)),c=i+g,o=g+.5+.36*(vec2(h21(c),h21(c+17.3))*2.-1.)-f;float d=dot(o,o);if(d<a){b=a;a=d;k=h21(c+3.1);}else b=min(b,d);}return vec2(sqrt(b)-sqrt(a),k);}
void main(){clipAt(vW);vec3 N=normalize(vN),v=cameraPosition-vW;float dist=length(v);v/=dist;if(dot(N,v)<0.)N=-N;
 int id=int(vM.x+.5);vec2 q=vM.yz,fq=fwidth(q);vec3 b=lin(vC),n=N,em=vec3(0.);float rough=.7,ao=1.,shine=.04,near=smoothstep(60.,8.,dist);
 float no=vn3(vW*2.3),fi=vb(q*17.+vW.y);
 // which way along the surface: across and up, for whatever stands out of it
 vec3 up=normalize(vec3(0.,1.,0.)-N*N.y+vec3(1e-4,0.,0.)),ac=cross(up,N);
 if(id==1){b*=.80+.34*no+.12*(fi-.5);float dr=vb(vec2(q.x*3.+vW.x+vW.z,vW.y*.35));b*=mix(1.,.62,smoothstep(.55,.85,dr)*.8);rough=.8;}
 else if(id==2){float r=vb(vec2(q.x*26.,q.y*3.2))*.6+vb(vec2(q.x*60.,q.y*8.))*.4;b*=.62+.62*r;n=normalize(N+ac*(vb(vec2(q.x*26.+1.5,q.y*3.2))-vb(vec2(q.x*26.-1.5,q.y*3.2)))*.55);b=mix(b,b*vec3(.75,1.05,.62)*1.2,smoothstep(.5,.75,vn3(vW*1.4))*.5);rough=.9;}
 else if(id==3){float c=q.x/.17,k=floor(c),f=abs(fract(c)-.5);b*=.62+.55*h21(vec2(k,2.));b*=.80+.45*vb(vec2(q.x*38.,q.y*1.6));b*=1.-.65*smoothstep(.43,.49,f)*near;n=normalize(N+ac*smoothstep(.40,.5,f)*sign(fract(c)-.5)*-.5);rough=.75;}
 else if(id==4){b*=.86+.20*no;float dr=smoothstep(.60,.86,vb(vec2(q.x*2.3+vW.x,vW.y*.4)));b*=1.-.22*dr;b*=1.-.16*smoothstep(.55,.0,q.y)*smoothstep(.3,.6,no);b*=.95+.10*fi;rough=.9;}
 else if(id==5||id==6||id==14){ // tiles: rounded rows running down, each course lying on the next
  vec2 g=id==5?vec2(.27,.24):id==6?vec2(.22,.34):vec2(.30,.20);float row=q.y/g.y,ry=fract(row),cx=q.x/g.x+(id==14?.5*mod(floor(row),2.):0.),k=fract(cx)-.5;float kx=1.-smoothstep(.30,.80,fq.x/g.x),ky=1.-smoothstep(.30,.80,fq.y/g.y);   // seen from very flat the rows are finer than the picture: they melt into one tone
  float r=h21(floor(vec2(cx,row)));b*=.72+.5*mix(.5,r,min(kx,ky));b*=.85+.3*no;
  float cur=id==5?sin(k*6.283)*.75:id==6?k*2.6:0.;float flat_=1.-near*.0;n=normalize(N+(ac*cur*.8*kx+up*(id==14?-.10:-.30)*mix(.88,step(.12,ry),ky))*mix(.35,1.,near));
  float lip=mix(.08,smoothstep(.13,.02,ry),ky);b*=1.-.62*lip*mix(.5,1.,near);b*=id==5?.70+.42*cos(k*6.283)*kx:id==6?.55+.5*mix(.665,cos(k*3.0),kx):1.-.5*smoothstep(.45,.49,abs(k))*kx;b=mix(b,vec3(.05,.07,.025),smoothstep(.62,.80,vn3(vW*.9+4.))*.5);rough=id==5?.38:.75;shine=id==5?.09:.04;}
 else if(id==7){ // a window: frame, bars, and behind the glass a room
  vec2 z=vec2(.86,1.0),c=q/z,f=(fract(c)-.5)*z;float e=max(abs(f.x)-z.x*.5,abs(f.y)-z.y*.5)+.045,fr=smoothstep(-.006,.006,e),bar=max(smoothstep(.016,.008,abs(f.x)),smoothstep(.014,.007,abs(f.y+.12)));
  float room=h21(floor(vec2(vM.w*97.,q.x*.29))),on=step(1.-uNight*.86,room);vec3 rr=reflect(-v,N);vec3 sky_=mix(uSky[0],uSky[1],smoothstep(-.1,.6,rr.y)+.25*(fb(rr.xz*3.)-.5));float fz=.10+.9*pow(1.-max(dot(N,v),0.),4.);
  vec3 in_=mix(vec3(.018,.022,.028),vec3(.05,.045,.04),smoothstep(.1,-.4,f.y+.2*(vb(q*3.)-.5)));float cur=smoothstep(.05,.0,abs(abs(f.x)-.30)-.10);in_=mix(in_,vec3(.35,.33,.30),cur*.5*(1.-on));
  vec3 warm=mix(vec3(1.,.56,.20),vec3(1.,.72,.42),fract(room*7.))*(.55+.55*smoothstep(-.6,.5,f.y))*(1.-.35*cur)*(.85+.3*vb(q*2.6));vec3 x=film(in_*2.);x=mix(x,sky_,fz*mix(.85,.35,on)+.10*(1.-on));x=mix(x,film(warm*1.35),on*(1.-fz*.6));
  float sh=dapple(vW+N*.08);vec3 fc=film(lit(b,N,sh,.8));x=mix(x,fc,max(fr,bar));gl_FragColor=vec4(haze(x,vW),1.);return;}
 else if(id==8){vec2 s=stones(q/vec2(.42,.34));float j=smoothstep(.02,.16,s.x);b*=(.55+.75*s.y)*(.75+.45*no)*mix(.20,1.,j);b=mix(b,b*vec3(.7,1.,.5),smoothstep(.45,.75,vn3(vW*1.1))*.6);n=normalize(N+(ac*(vb(q*3.1)-.5)+up*(vb(q*3.1+7.)-.5))*.9+up*.22*(1.-j));ao=mix(.6,1.,j);rough=.9;}
 else if(id==9){float g=vb(vec2(q.x*1.2,q.y*40.))*.5+vb(q*14.)*.5;b*=.75+.42*g;b=mix(b,vec3(.16,.07,.03),smoothstep(.70,.86,vb(vec2(q.x*2.1,q.y*9.+3.))+.12*no)*.7);rough=.34;shine=.45;}
 else if(id==10){gl_FragColor=vec4(haze(mix(film(lit(b*.7,N,dapple(vW+N*.05),1.)),vC*(1.02+.1*max(dot(N,v),0.)),mix(.35,1.,uNight)),vW),1.);return;}
 else if(id==11){float k=q.x/.076;n=normalize(N+ac*cos(k*6.283)*.7*near);b*=.75+.25*sin(k*6.283)*near;b*=.8+.35*no;b=mix(b,vec3(.17,.065,.025),smoothstep(.55,.78,vb(vec2(q.x*2.6,q.y*.9)+vM.w*9.)+.1*fi)*.85);rough=.5;shine=.15;}
 else if(id==15){vec3 r=reflect(-v,normalize(N+ac*(q.x-.5)*1.1+up*(q.y-.5)*1.1));vec3 c=mix(uSky[0],uSky[1],smoothstep(0.,.7,r.y));c=mix(c,film(lin(vec3(.35,.45,.22))),smoothstep(.02,-.05,r.y+.12*(fb(r.xz*4.)-.5)));gl_FragColor=vec4(haze(c,vW),1.);return;}
 else if(id==16){vec3 p=vW*.34,k=pow(abs(N),vec3(5.));k/=k.x+k.y+k.z;vec4 c=texture2D(uCliff,p.zy)*k.x+texture2D(uCliff,p.xz)*k.y+texture2D(uCliff,p.xy)*k.z;float hh=c.a-(texture2D(uCliff,p.zy+vec2(.012)).a*k.x+texture2D(uCliff,p.xz+vec2(.012)).a*k.y+texture2D(uCliff,p.xy+vec2(.012)).a*k.z);b*=pow(c.rgb*1.35,vec3(1.8))*1.25;b*=.7+.6*no;n=normalize(N+(ac+up)*hh*2.2);b=mix(b,lin(vec3(.36,.45,.16)),smoothstep(.45,.85,N.y+.5*(no-.5)+.3*(fi-.5))*.75);ao=mix(.55,1.,smoothstep(.15,.5,c.a));rough=.9;}
 else if(id==12){b*=.93+.1*no;rough=.4;shine=.06;}
 else if(id==13){b*=.7+.4*no;rough=.95;}
 else{b*=.92+.14*no;rough=.45;shine=.05;}
 if(uSnow>.01){float sn=uSnow*smoothstep(.36,.62,N.y+.22*(no-.5)+.06*(fi-.5));b=mix(b,SNOW*(.94+.08*no),sn);n=normalize(mix(n,N+.12*(vec3(no,1.,fi)-.5),sn));rough=mix(rough,.9,sn);shine=mix(shine,.02,sn);ao=mix(ao,1.,sn);}
 float sh=dapple(vW+N*.07)*cloudy(vW,dist);ao*=mix(.62,1.,smoothstep(-.9,.3,N.y));
 vec3 x=lit(b,n,sh,ao);vec3 rf=reflect(-v,n);float f=shine+(1.-shine)*pow(1.-max(dot(n,v),0.),5.)*(1.-rough*.75);
 x+=uKey*spark(n,v,rough)*sh*(.4+shine*6.);vec3 c=film(x);c=mix(c,mix(uSky[0],uSky[1],smoothstep(-.15,.7,rf.y))*mix(.55,1.,step(0.,rf.y)),clamp(f*(1.-rough*.6),0.,.7));
 if(uBold>.5){c=max(c,vC*vC*uDark*mix(1.25,.62,smoothstep(.10,.25,max(vC.r,max(vC.g,vC.b))-min(vC.r,min(vC.g,vC.b)))));c*=1.-.42*uSnow*step(max(vC.r,max(vC.g,vC.b))-min(vC.r,min(vC.g,vC.b)),.16)*step(vC.r,.75);}   // what lies in the way is seen from afar: it throws light back at night, and a stone is dark on snow
 gl_FragColor=vec4(haze(c,vW),1.);}`;
export const kitMat = (C, L) => { Kit.bold = kitOne(C, L, 1); return Kit.mat = kitOne(C, L, 0); };
const kitOne = (C, L, bold) => mat({ vertexShader: V, fragmentShader: F, uniforms: { uBold: { value: bold }, uCliff: { value: L.cliff.texture }, uNight: { value: C.lit ?? (C.props.city > 0 ? 1 : 0) }, uSky: { value: [hex(C.sky[3]), hex(C.sky[1])] } } });
