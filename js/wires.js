// Wires and cables: thin bands that always turn their flat side to the eye and never get thinner than a hair on the screen.
import { THREE, U, COMMON_F, mat, max, sqrt } from './common.js';
import { LIT, castMat } from './light.js';
const V = (thin, eye) => `attribute vec3 aTo;attribute vec2 aW;uniform float uDot;uniform vec3 uSun;varying vec3 vW;varying float vA,vX;void main(){vec4 w=modelMatrix*vec4(position,1.);vec3 t=normalize(mat3(modelMatrix)*aTo),e=${eye};float d=length(w.xyz-cameraPosition),r=aW.x,h=${thin};vA=min(1.,r/h);vX=aW.y;w.xyz+=normalize(cross(t,e))*aW.y*h;vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
export const wireMat = () => ({
  seen: mat({ transparent: true, depthWrite: false, vertexShader: V('max(r,uDot*.75*d)', 'normalize(cameraPosition-w.xyz)'), fragmentShader: COMMON_F + LIT + 'varying vec3 vW;varying float vA,vX;void main(){clipAt(vW);vec3 c=film(vec3(.014,.015,.018)*(uAmb*2.+uKey*.5*smoothstep(1.,.2,abs(vX-.4))));gl_FragColor=vec4(haze(c,vW),min(1.,vA*1.25));}' }),
  cast: castMat(V('max(r,.012)', 'uSun'), undefined, { uniforms: { uSun: U.uSun, uDot: { value: 0 } } }),
});
// a rope between two points that hangs through by sag metres
export function hang(W, a, b, sag, r, n = 12) { const f = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; for (let i = 0; i < n; i++) { const p = f(i / n), q = f((i + 1) / n); W.push([p, q, r]); } }
export function wireGeo(W) {
  const n = W.length, p = new Float32Array(n * 12), t = new Float32Array(n * 12), w = new Float32Array(n * 8), I = new Uint32Array(n * 6); W.forEach(([a, b, r], i) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; for (let k = 0; k < 4; k++) { p.set(k < 2 ? a : b, (i * 4 + k) * 3); t.set(d, (i * 4 + k) * 3); w.set([r, k % 2 ? 1 : -1], (i * 4 + k) * 2); } const j = i * 4; I.set([j, j + 1, j + 2, j + 1, j + 3, j + 2], i * 6); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aTo', new THREE.BufferAttribute(t, 3)); g.setAttribute('aW', new THREE.BufferAttribute(w, 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g;
}
