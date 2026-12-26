// The last stroke over each picture of the sky road: light that spills over its edges, long rays from the sun, and the colours of the hour.
import { THREE, U, clamp, sst, max } from './common.js';
import { full, CAM } from './sky.js';
import { stage } from './stage.js';
const HEAD = 'precision highp float;varying vec2 vUv;uniform sampler2D uT;uniform vec2 uPx;';
const TAKE = HEAD + 'void main(){vec3 c=vec3(0.);for(int i=-1;i<=2;i++)for(int j=-1;j<=2;j++)c+=min(texture2D(uT,vUv+(vec2(float(i),float(j))-.5)*uPx).rgb,vec3(1.));c/=16.;float l=max(c.r,max(c.g,c.b)),s=l-min(c.r,min(c.g,c.b));gl_FragColor=vec4(c*(smoothstep(.84,1.02,l)*(.55+.9*s)),1.);}';
const SOFT = HEAD + 'void main(){vec3 c=texture2D(uT,vUv).rgb*.204;for(int i=1;i<5;i++){float f=float(i),w=exp(-f*f*.14)*.197;c+=(texture2D(uT,vUv+uPx*f*1.35).rgb+texture2D(uT,vUv-uPx*f*1.35).rgb)*w;}gl_FragColor=vec4(c,1.);}';
const DOWN = HEAD + 'void main(){vec3 c=texture2D(uT,vUv+uPx*vec2(.5,.5)).rgb+texture2D(uT,vUv+uPx*vec2(-.5,.5)).rgb+texture2D(uT,vUv+uPx*vec2(.5,-.5)).rgb+texture2D(uT,vUv+uPx*vec2(-.5,-.5)).rgb;gl_FragColor=vec4(c*.25,1.);}';
// every spot gathers what lies between it and the sun: gaps between towers and clouds become shafts of light
const RAYS = HEAD + 'uniform vec3 uSunP;uniform float uAsp;float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}void main(){vec2 d=(uSunP.xy-vUv)*.86/22.;vec2 q=vUv+d*h(gl_FragCoord.xy);float w=1.,s=0.,n=0.;for(int i=0;i<22;i++){vec3 c=texture2D(uT,clamp(q,.002,.998)).rgb;float l=dot(c,vec3(.5,.45,.05));s+=smoothstep(.62,.98,l)*w;n+=w;w*=.965;q+=d;}float r=length((vUv-uSunP.xy)*vec2(uAsp,1.));gl_FragColor=vec4(vec3(s/n*uSunP.z*smoothstep(1.7,.15,r)),1.);}';
const LAST = /* glsl */`precision highp float;varying vec2 vUv;uniform sampler2D uT,uA,uB,uC,uR;uniform vec3 uSunP,uVeil;uniform float uRush,uSurge,uFlash,uAsp,uTime;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
void main(){vec2 q=vUv-.5;vec3 c=min(texture2D(uT,vUv).rgb,vec3(1.));
#ifdef CRISP
 {vec2 d=1./vec2(textureSize(uT,0));vec3 n=texture2D(uT,vUv+vec2(0.,d.y)).rgb,s=texture2D(uT,vUv-vec2(0.,d.y)).rgb,e=texture2D(uT,vUv+vec2(d.x,0.)).rgb,w=texture2D(uT,vUv-vec2(d.x,0.)).rgb;c=clamp(c+(c*4.-n-s-e-w)*.16,min(c,min(min(n,s),min(e,w))),max(c,max(max(n,s),max(e,w))));}
#endif
 vec3 g=texture2D(uA,vUv).rgb*.55+texture2D(uB,vUv).rgb*.55+texture2D(uC,vUv).rgb*.80;
 float ray=texture2D(uR,vUv).r;vec2 s=(vUv-uSunP.xy)*vec2(uAsp,1.);float r=length(s),a=atan(s.y,s.x),see=smoothstep(.25,.75,texture2D(uC,clamp(uSunP.xy,.01,.99)).g*2.2)*uSunP.z;
 // a star in the lens: six long thin blades and a warm bloom
 float star=0.;for(int i=0;i<4;i++){float k=a-.30-float(i)*.7854+.02*sin(uTime*.4);float e=abs(sin(k))*r;star+=smoothstep(.0055,.0,e)*(i==0||i==2?1.:.5)*smoothstep(i==0||i==2?1.15:.60,.0,r);}
 c=1.-(1.-c)*(1.-min(g*.62,vec3(.92)));c+=vec3(1.,.88,.58)*ray*.24;c+=vec3(1.,.86,.52)*(star*.62+exp(-r*3.4)*.24)*see;
 // the hour: gold round the sun and wherever its light falls, deep teal on everything that is turned away from it
 float l=dot(c,vec3(.3,.59,.11)),warm=exp(-r*r*1.5)*uSunP.z,lit=smoothstep(.42,.92,l),core=exp(-r*r*70.)*see;c=min(c,vec3(1.));c=mix(c,c*c*(3.-2.*c),.32);c*=mix(vec3(.84,.98,1.07),mix(vec3(.95,1.,1.),vec3(1.,.99,.93),warm),lit);c*=mix(vec3(1.),vec3(1.13,.985,.80),warm*(.25+.75*lit));
 l=dot(c,vec3(.3,.59,.11));c=max(mix(vec3(l),c,mix(.84,1.,warm*lit)),vec3(0.));c+=vec3(-.004,.006,.022)*(1.-smoothstep(.0,.40,l));c=mix(c,vec3(1.,.985,.90),core);
 // speed: a new drawing every twelfth of a second, lime while the surge lasts
 float an=atan(q.y,q.x*uAsp),rr=length(q*vec2(uAsp,1.)),fr=floor(uTime*12.),n=h(vec2(floor(an*46.),fr)),w=abs(fract(an*46.)-.5),sl=step(.86-.10*uSurge,n)*smoothstep(.34,.0,w*1.4/(.25+rr))*smoothstep(.62-.10*uSurge+.22*h(vec2(n,fr)),1.05,rr);c=mix(c,mix(vec3(1.),vec3(.78,1.,.62),uSurge),sl*max(uRush,uSurge)*.55);
 float v=length(q*vec2(1.25,1.1))*1.25;c*=1.-.30*smoothstep(.45,1.15,v);c+=vec3(.14,.42,.20)*uSurge*smoothstep(.55,1.25,v)*(.8+.2*sin(uTime*24.));c=mix(c,uVeil,uFlash);gl_FragColor=vec4(c,1.);}`;
const val = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }])), V2 = () => new THREE.Vector2();
export function finisher(world) {
  const S = new THREE.Scene(), sun = { value: new THREE.Vector3(.5, .5, 0) }, asp = { value: 1 }, M = { take: full(TAKE, val({ uT: null, uPx: V2() })), soft: full(SOFT, val({ uT: null, uPx: V2() })), down: full(DOWN, val({ uT: null, uPx: V2() })), rays: full(RAYS, { ...val({ uT: null, uPx: V2() }), uSunP: sun, uAsp: asp }), last: full(LAST, { ...val({ uT: null, uA: null, uB: null, uC: null, uR: null, uVeil: new THREE.Color(1, 1, 1), uRush: 0, uFlash: 0 }), uSunP: sun, uAsp: asp, uSurge: world.surge, uTime: U.uTime }, stage.lite ? { defines: { CRISP: 1 } } : undefined) };
  let T = null, W = 0, H = 0; const p = new THREE.Vector4(), pass = (m, t) => { S.clear(); S.add(m); stage.R.setRenderTarget(t); stage.R.render(S, CAM); }, set = (m, tex, x, y) => { const u = m.material.uniforms; u.uT.value = tex; u.uPx.value.set(x, y); return m; };
  const drop = () => { if (T) for (const t of T.flat()) t.dispose(); T = null; };
  return {
    draw(R, main, { rush, flash, veil }) {
      if (!T || W !== main.width || H !== main.height) { drop(); W = main.width; H = main.height; T = [4, 8, 16].map(k => [0, 1].map(() => new THREE.WebGLRenderTarget(max(2, W / k | 0), max(2, H / k | 0), { depthBuffer: false }))); }
      const C = stage.C; p.set(U.uSun.value.x, U.uSun.value.y, U.uSun.value.z, 0).applyMatrix4(C.matrixWorldInverse).applyMatrix4(C.projectionMatrix); const on = p.w > 0, x = on ? p.x / p.w * .5 + .5 : .5, y = on ? p.y / p.w * .5 + .5 : .5, off = Math.max(Math.abs(x - .5), Math.abs(y - .5)); sun.value.set(x, y, on ? sst(1.05, .52, off) : 0); asp.value = C.aspect;
      pass(set(M.take, main.texture, 1 / W, 1 / H), T[0][0]); for (let i = 0; i < 3; i++) { const [a, b] = T[i], w = 1 / a.width, h = 1 / a.height; pass(set(M.soft, a.texture, w, 0), b); pass(set(M.soft, b.texture, 0, h), a); if (i === 2) { pass(set(M.soft, a.texture, w * 1.8, 0), b); pass(set(M.soft, b.texture, 0, h * 1.8), a); } else pass(set(M.down, a.texture, w, h), T[i + 1][0]); }
      if (sun.value.z > .01) { pass(set(M.down, main.texture, 4 / W, 4 / H), T[0][1]); pass(set(M.rays, T[0][1].texture, 1, 1), T[1][1]); } else { R.setRenderTarget(T[1][1]); R.clear(); }
      const u = M.last.material.uniforms; u.uT.value = main.texture; u.uA.value = T[0][0].texture; u.uB.value = T[1][0].texture; u.uC.value = T[2][0].texture; u.uR.value = T[1][1].texture; u.uRush.value = rush; u.uFlash.value = clamp(flash); u.uVeil.value.copy(veil); pass(M.last, null);
    },
    dispose() { drop(); for (const k in M) { M[k].geometry.dispose(); M[k].material.dispose(); } },
  };
}
