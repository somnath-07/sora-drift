// The lens and the film: how the world rushes past at the edges of the picture, how bright things glow, shafts of low sun, and the last touch of contrast.
import { THREE, U, D2R, sin, cos, min, max, abs } from './common.js';
import { full, CAM } from './sky.js';
// joints of a skater, and the bone each one hangs on: enough to know how much of the picture the body fills
const JOINTS = [['head', 'head'], ['chest', 'chest'], ['pel', 'pel'], ['elL', 'faL'], ['elR', 'faR'], ['haL', 'haL'], ['haR', 'haR'], ['knL', 'shL'], ['knR', 'shR'], ['toL', 'ftL'], ['toR', 'ftR']];
const SHUTTER = 1 / 56;                                  // seconds the film is open
const uni = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }])), v2 = () => new THREE.Vector2(), HEAD = 'precision highp float;precision highp sampler2D;varying vec2 vUv;';
// what is bright enough to glow. the sky glows less than the things below it: it is painted as it should be
const BRIGHT = HEAD + `uniform sampler2D uT,uZ;uniform vec2 uPx;void main(){vec3 c=vec3(0.);float k=0.;for(int i=-1;i<=2;i+=1)for(int j=-1;j<=2;j+=1){vec3 t=texture2D(uT,vUv+(vec2(float(i),float(j))-.5)*uPx).rgb;float l=max(t.r,max(t.g,t.b)),w=1./(1.+l*l*3.);c+=t*w;k+=w;}c/=k;float l=max(c.r,max(c.g,c.b)),s=step(texture2D(uZ,vUv).r,.99999);gl_FragColor=vec4(c*mix(smoothstep(.90,1.05,l)*.26,smoothstep(.80,1.04,l),s),1.);}`;
const DOWN = HEAD + `uniform sampler2D uT;uniform vec2 uPx;void main(){vec3 c=texture2D(uT,vUv).rgb*4.;for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,i==0||i==2?-1.:1.);c+=texture2D(uT,vUv+o*uPx).rgb;}gl_FragColor=vec4(c/8.,1.);}`;
const UP = HEAD + `uniform sampler2D uT,uB;uniform vec2 uPx;uniform float uK;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,i==0||i==2?-1.:1.);c+=texture2D(uB,vUv+o*uPx).rgb*2.;}c+=texture2D(uB,vUv+vec2(uPx.x*2.,0.)).rgb+texture2D(uB,vUv-vec2(uPx.x*2.,0.)).rgb+texture2D(uB,vUv+vec2(0.,uPx.y*2.)).rgb+texture2D(uB,vUv-vec2(0.,uPx.y*2.)).rgb;gl_FragColor=vec4(texture2D(uT,vUv).rgb+c/12.*uK,1.);}`;
// from every place in the picture a look towards the sun: how much of the way is open sky
const SHAFT = HEAD + `uniform sampler2D uZ;uniform vec3 uAt;uniform float uAsp;float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
void main(){vec2 d=(uAt.xy-vUv);float j=h(gl_FragCoord.xy),s=0.;for(int i=0;i<18;i++){vec2 q=vUv+d*(float(i)+j)/18.*.96;vec2 e=(q-uAt.xy)*vec2(uAsp,1.);s+=step(.99999,texture2D(uZ,clamp(q,.001,.999)).r)*exp(-dot(e,e)*7.);}gl_FragColor=vec4(vec3(s/18.*uAt.z),1.);}`;
const FILM = HEAD + /* glsl */`uniform sampler2D uT,uB,uZ,uS;uniform mat4 uBack;uniform vec4 uMe[2],uFar;uniform vec2 uMeD,uDot;uniform vec3 uVeil,uSunC;uniform float uShut,uRush,uTime,uFlash,uAsp,uGrade;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float far(float z){return uFar.x*uFar.y/(uFar.y-z*(uFar.y-uFar.x));}
// 1 on the skaters: inside the oval round their bodies and as far away as they are. they are never smeared, and nothing is smeared over from them
float body(vec2 p,float z){float m=0.;for(int i=0;i<2;i++){vec2 e=(p-uMe[i].xy)/uMe[i].zw;e*=e;float l=dot(e,e);if(l<1.7)m=max(m,smoothstep(1.7,1.,l)*smoothstep(uMeD[i]*.16+1.5,uMeD[i]*.10+.9,abs(far(z)-uMeD[i])));}return m;}
bool close(vec2 p){vec4 a=(p.xyxy-vec4(uMe[0].xy,uMe[1].xy))/vec4(uMe[0].zw,uMe[1].zw);a*=a;a*=a;return min(a.x+a.y,a.z+a.w)<1.7;}
void main(){vec2 q=vUv-.5;float z=texture2D(uZ,vUv).r;vec3 c=texture2D(uT,vUv).rgb;
#ifdef CRISP
 {vec3 n=texture2D(uT,vUv+vec2(0.,uDot.y)).rgb,s=texture2D(uT,vUv-vec2(0.,uDot.y)).rgb,e=texture2D(uT,vUv+vec2(uDot.x,0.)).rgb,w=texture2D(uT,vUv-vec2(uDot.x,0.)).rgb;c=clamp(c+(c*4.-n-s-e-w)*.16,min(c,min(min(n,s),min(e,w))),max(c,max(max(n,s),max(e,w))));}
#endif
 if(uShut>0.){vec4 p=uBack*vec4(vec3(vUv,z)*2.-1.,1.);vec2 v=p.w>.05?(vUv-(p.xy/p.w*.5+.5))*uShut:vec2(0.);float r=length(q*vec2(uAsp,1.));v*=smoothstep(.16,.86,r)*(1.-body(vUv,z))*(z<.99999?1.:.45);float l=length(v*vec2(uAsp,1.));v*=min(1.,.058/max(l,1e-5));
  if(l>.0016){float j=h(gl_FragCoord.xy)-.5,k=1.;for(int i=-TAPS;i<=TAPS;i++){if(i==0)continue;vec2 a=clamp(vUv+v*(float(i)+j)/float(TAPS)*.5,.001,.999);float w=close(a)?1.-body(a,texture2D(uZ,a).r):1.;c+=texture2D(uT,a).rgb*w;k+=w;}c/=k;}}
 // a little more depth in the land. the sky stays as it was painted
 {float land=step(z,.99999)*uGrade,l=dot(c,vec3(.3,.59,.11));vec3 s=c*c*(3.-2.*c);c=mix(c,mix(c,s,.22)*mix(vec3(.985,.995,1.02),vec3(1.012,1.,.985),smoothstep(.15,.75,l)),land);}
 c+=texture2D(uB,vUv).rgb*.13;c+=(1.-c)*uSunC*texture2D(uS,vUv).r*(z<.99999?1.:.16);
 // speed lines, a new drawing every twelfth of a second
 float a=atan(q.y,q.x*uAsp),r=length(q*vec2(uAsp,1.));float fr=floor(uTime*12.);float n=h(vec2(floor(a*46.),fr)),w=abs(fract(a*46.)-.5);float s=step(.86,n)*smoothstep(.34,.0,w*1.4/(.25+r))*smoothstep(.62+.22*h(vec2(n,fr)),1.05,r);c=mix(c,vec3(1.),s*uRush*mix(.55,.22,step(.001,uShut)));
 float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.05);c=mix(c,c*c*(3.-2.*c),.10);c*=1.-.24*smoothstep(.45,1.15,length(q*vec2(1.25,1.1))*1.25);c=mix(c,uVeil,uFlash);gl_FragColor=vec4(c+(h(gl_FragCoord.xy+fract(uTime)*61.)-.5)/255.,1.);}`;
export class Lens {
  // still: no smear for those who asked for less motion
  constructor(R, lite, still) {
    this.R = R; this.lite = lite; this.still = still; this.q = new THREE.Scene(); this.B = []; this.had = false; this.t = -1; this.old = new THREE.Matrix4(); this.now = new THREE.Matrix4(); this.inv = new THREE.Matrix4(); this.eye = new THREE.Vector3(); this.v = new THREE.Vector4(); this.sunV = new THREE.Vector3(); this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;
    this.bright = full(BRIGHT, uni({ uT: null, uZ: null, uPx: v2() })); this.down = full(DOWN, uni({ uT: null, uPx: v2() })); this.up = full(UP, uni({ uT: null, uB: null, uPx: v2(), uK: 1 })); this.shaft = full(SHAFT, uni({ uZ: null, uAt: new THREE.Vector3(), uAsp: 1 }));
    this.film = full(FILM, { ...uni({ uT: null, uB: null, uZ: null, uS: this.black, uBack: new THREE.Matrix4(), uMe: [new THREE.Vector4(-9, -9, 1, 1), new THREE.Vector4(-9, -9, 1, 1)], uMeD: v2(), uDot: v2(), uFar: new THREE.Vector4(), uVeil: new THREE.Color(1, 1, 1), uSunC: new THREE.Color(1, .8, .5), uShut: 0, uRush: 0, uFlash: 0, uAsp: 1, uGrade: 1 }), uTime: U.uTime }, { defines: lite ? { TAPS: 3, CRISP: 1 } : { TAPS: 4 } }); this.u = this.film.material.uniforms;
  }
  // the picture everything is drawn into. its depth is kept, for the smear
  target(W, H, samples) { const z = new THREE.DepthTexture(W, H, THREE.UnsignedInt248Type); z.format = THREE.DepthStencilFormat; z.minFilter = z.magFilter = THREE.NearestFilter; return new THREE.WebGLRenderTarget(W, H, { samples, stencilBuffer: true, depthBuffer: true, depthTexture: z }); }
  size(W, H, aspect, smooth = false) { this.drop(); let w = W >> 2, h = H >> 2; for (let i = 0; i < (smooth ? 3 : this.lite ? 4 : 5); i++) { for (const k of [0, 1]) if (i || !k) this.B.push(new THREE.WebGLRenderTarget(max(2, w), max(2, h), { depthBuffer: false })); w >>= 1; h >>= 1; } this.S = new THREE.WebGLRenderTarget(max(2, W >> 2), max(2, H >> 2), { depthBuffer: false }); this.had = false; this.u.uAsp.value = this.shaft.material.uniforms.uAsp.value = aspect; }
  drop() { for (const t of this.B) t.dispose(); this.S?.dispose(); this.B.length = 0; }
  pass(m, t, o) { const u = m.material.uniforms; for (const k in o) if (u[k].value?.isVector2) u[k].value.set(...o[k]); else u[k].value = o[k]; this.q.clear(); this.q.add(m); this.R.setRenderTarget(t); this.R.render(this.q, CAM); }
  // where a skater is in the picture: an oval round all joints
  mark(i, me, C) { const M = this.u.uMe.value[i]; if (!me?.group.visible) { M.set(-9, -9, 1, 1); return; } let x0 = 9, x1 = -9, y0 = 9, y1 = -9, d = 0, n = 0; for (const [k, bone] of JOINTS) { const b = me.B[me.at[bone]]; if (!b || !me.K[k]) continue; const v = this.v.set(me.K[k].x, me.K[k].y, me.K[k].z, 1).applyMatrix4(b).applyMatrix4(this.now); if (v.w < .1) continue; const x = v.x / v.w * .5 + .5, y = v.y / v.w * .5 + .5; x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y); d += v.w; n++; } if (!n) { M.set(-9, -9, 1, 1); return; } d /= n; const p = .5 * C.projectionMatrix.elements[5] / d; M.set((x0 + x1) / 2, (y0 + y1) / 2 - .05 * p, (x1 - x0) * .56 + .30 * p / this.u.uAsp.value, (y1 - y0) * .54 + .30 * p); this.u.uMeD.value.setComponent(i, d); }
  // main: the finished picture of the world. o: { me, foe, course, rush, flash, veil }
  draw(main, C, o) {
    const u = this.u, t = U.uTime.value, dt = t - this.t, z = main.depthTexture; this.now.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse);
    // the way everything has moved in the picture since the last one. after a jump of the camera nothing is smeared
    if (dt > 0 || dt < -1) { const ok = this.had && dt > 0 && dt < .2 && this.eye.distanceTo(C.position) < 90 * dt + .4 && !this.still; if (ok) u.uBack.value.copy(this.old).multiply(this.inv.copy(this.now).invert()); u.uShut.value = ok ? min(SHUTTER / dt, 3) * .6 : 0; this.old.copy(this.now); this.eye.copy(C.position); this.t = t; this.had = true; }
    this.mark(0, o.me, C); this.mark(1, o.foe, C); u.uFar.value.set(C.near, C.far, 0, 0);
    const B = this.B, n = (B.length + 1) / 2, at = i => B[i ? i * 2 - 1 : 0]; this.pass(this.bright, B[0], { uT: main.texture, uZ: z, uPx: [1 / main.width, 1 / main.height] });
    for (let i = 1; i < n; i++) this.pass(this.down, at(i), { uT: at(i - 1).texture, uPx: [1 / at(i - 1).width, 1 / at(i - 1).height] });
    let last = at(n - 1); for (let i = n - 2; i > 0; i--) { this.pass(this.up, B[i * 2], { uT: at(i).texture, uB: last.texture, uPx: [.75 / last.width, .75 / last.height], uK: .85 }); last = B[i * 2]; }
    // the sun itself, if it is in the picture or close to it
    const c = o.course, g = c.glow?.[1] || 0, a = c.sunAz * D2R, e = c.sunEl * D2R, s = this.v.set(sin(a) * cos(e), sin(e), -cos(a) * cos(e), 0).applyMatrix4(this.now), x = s.x / s.w * .5 + .5, y = s.y / s.w * .5 + .5, k = s.w > 0 && !c.dark ? max(0, 1 - max(abs(x - .5) - .5, abs(y - .5) - .5, 0) * 1.6) * (.10 + .32 * g) : 0;
    if (k > .01) { this.shaft.material.uniforms.uAt.value.set(x, y, k); this.pass(this.shaft, this.S, { uZ: z }); u.uS.value = this.S.texture; u.uSunC.value.set(c.light).lerp(WARM, .35 * g); } else u.uS.value = this.black;
    u.uVeil.value.copy(o.veil); u.uDot.value.set(1 / main.width, 1 / main.height); this.pass(this.film, null, { uT: main.texture, uZ: z, uB: last.texture, uRush: o.rush, uFlash: o.flash });
  }
}
const WARM = new THREE.Color('#ffb060');
