// Snow that falls: a box of flakes goes with the camera, and every flake that leaves it on one side comes back in on the other.
import { THREE, U, mat, rng } from './common.js';
const V = `attribute vec4 aR;uniform float uTime;uniform vec3 uGo;varying vec2 vQ;varying float vA;
void main(){vQ=position.xy*2.;vec3 B=vec3(30.,15.,30.),v=vec3(1.5,-1.05-.5*aR.w,.7);vec3 p=aR.xyz*B+v*uTime+vec3(sin(uTime*1.1+aR.w*40.),0.,cos(uTime*.9+aR.w*60.))*.35;p=mod(p-cameraPosition,B)-B*.5+cameraPosition;
 vec4 c=viewMatrix*vec4(p,1.);vec3 g=mat3(viewMatrix)*(uGo-v)*.011;float d=length(c.xyz),s=.013+.024*aR.w*aR.w;vec2 a=g.xy;float l=length(a);a=l>1e-5?a/l:vec2(1.,0.);l=min(l,.16);c.xy+=a*vQ.x*(s+l*.5)+vec2(-a.y,a.x)*vQ.y*s;vA=smoothstep(.7,2.2,d)*smoothstep(15.,9.,d)*mix(1.,.5,smoothstep(0.,.12,l));gl_Position=projectionMatrix*c;}`;
const F = 'precision highp float;varying vec2 vQ;varying float vA;uniform vec3 uLight;void main(){float r=length(vQ);if(r>1.)discard;gl_FragColor=vec4(mix(vec3(.93,.96,1.),uLight,.35),vA*smoothstep(1.,.25,r)*.92);}';
export class Flakes {
  constructor(lite) {
    const n = lite ? 900 : 2600, r = rng(11), g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1), a = new Float32Array(n * 4); g.index = q.index; g.setAttribute('position', q.attributes.position); for (let i = 0; i < n * 4; i++) a[i] = r(); g.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    this.go = { value: new THREE.Vector3() }; this.mesh = new THREE.Mesh(g, mat({ transparent: true, depthWrite: false, vertexShader: V, fragmentShader: F, uniforms: { uGo: this.go } })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 61; this.mesh.visible = false; this.was = new THREE.Vector3();
  }
  step(dt, C, on) { this.mesh.visible = on; if (!on || dt <= 0) return; const v = C.position.clone().sub(this.was).divideScalar(dt); this.was.copy(C.position); if (v.length() < 60) this.go.value.lerp(v, .3); }
}
