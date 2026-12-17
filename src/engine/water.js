import * as THREE from 'three';
import { CFG } from '../config.js';

// Full-screen post pass: ripple refraction + glints, gentle ambient wobble, vignette and haze.
// Ripples are analytic expanding rings (no simulation), up to CFG.water.maxRipples at once.
const N = CFG.water.maxRipples;

const VERT = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const FRAG = `
uniform sampler2D tD; uniform float uT, uA, uWave, uRip, uSpark; uniform vec4 uR[${N}]; varying vec2 vUv;
// ambient surface: a few drifting sine layers -> height field -> normal (finite differences)
float hgt(vec2 p){
  float t = uT;
  return sin(p.x*3.1 + t*.8 + sin(p.y*1.7 + t*.3)*1.5)*.5 + sin(p.y*4.3 - t*.7 + p.x*1.1)*.35
       + sin((p.x+p.y)*7.3 + t*1.3)*.15 + sin((p.x-p.y*1.3)*11. + t*1.7)*.08;
}
vec2 nrm(vec2 p){ float e = .01; return vec2(hgt(p+vec2(e,0.))-hgt(p-vec2(e,0.)), hgt(p+vec2(0.,e))-hgt(p-vec2(0.,e))) / (2.*e); }
void main(){
  vec2 uv = vUv;
  vec2 sp = vec2(uv.x*uA, uv.y);
  vec2 n = nrm(sp);
  vec2 off = n * .0006 * uWave;
  float glint = 0.;
  for(int i=0;i<${N};i++){
    vec4 r = uR[i]; if(r.w <= 0.) continue;          // r = (u, v, age, strength)
    vec2 p = uv - r.xy; p.x *= uA;
    float d = length(p), front = r.z*.26 + .02;
    float env = exp(-r.z*.75) * r.w * (1.-smoothstep(front-.04, front, d)) * exp(-d*2.);
    float ph = d*58. - r.z*9.;
    float dh = cos(ph) * 58. * env;
    vec2 dir = p/(d+1e-4); dir.x /= uA;
    off += dir * dh * .00032 * uRip;
    glint += pow(max(0., cos(ph)), 5.) * env * .5 * uRip;
  }
  // slight dispersion: red/green/blue are refracted a touch differently
  vec3 c = vec3(texture2D(tD, uv+off).r, texture2D(tD, uv+off*1.05).g, texture2D(tD, uv+off*1.1).b);
  // sun glints: where the wave normal tilts toward the light
  vec3 N = normalize(vec3(-n*.12*uWave, 1.));
  float sun = pow(max(0., dot(N, normalize(vec3(-.35,.45,.8)))), 60.);
  glint += sun * 1.3 * uSpark;
  c *= 1. + hgt(sp*.8)*.025*uWave;                      // faint light/dark undulation
  c += vec3(.8,.96,.95) * glint;
  c *= 1. - .4*smoothstep(.45, 1.05, length(vUv-.5)*1.25);
  float hz = smoothstep(.35, 1., dot(vUv-.5, vec2(.7,-.7)) + .5);
  c = mix(c, vec3(.55,.58,.6), .18*hz);
  gl_FragColor = vec4(c, 1.);
}`;

export class Water {
  constructor(renderer) {
    this.renderer = renderer;
    this.ripples = [];
    this.uR = Array.from({ length: N }, () => new THREE.Vector4());
    this.rt = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.rt.texture.encoding = THREE.sRGBEncoding;
    this.material = new THREE.ShaderMaterial({
      uniforms: { tD: { value: this.rt.texture }, uT: { value: 0 }, uA: { value: 1 }, uR: { value: this.uR }, uWave: { value: 1 }, uRip: { value: 1 }, uSpark: { value: 1 } },
      vertexShader: VERT, fragmentShader: FRAG,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(quad);
    this.camera = new THREE.Camera();
  }
  // live tweak: key = 'wave' | 'ripple' | 'spark'
  set(key, v) { const u = this.material.uniforms; ({ wave: u.uWave, ripple: u.uRip, spark: u.uSpark })[key].value = v; }
  resize(w, h, pixelRatio) {
    this.rt.setSize(w * pixelRatio, h * pixelRatio);
    this.material.uniforms.uA.value = w / h;
  }
  // u, v in 0..1 screen space (v up). strength ~0.15 (tiny) .. 1 (big splash)
  drop(u, v, strength, now) {
    this.ripples.push({ u, v, t0: now, s: strength });
    if (this.ripples.length > N) this.ripples.shift();
  }
  render(scene, camera, now) {
    this.material.uniforms.uT.value = now;
    this.uR.forEach((q, i) => {
      const r = this.ripples[i];
      if (r && now - r.t0 < 6) q.set(r.u, r.v, now - r.t0, r.s); else q.set(0, 0, 0, 0);
    });
    const { renderer } = this;
    renderer.setRenderTarget(this.rt); renderer.render(scene, camera);
    renderer.setRenderTarget(null); renderer.render(this.scene, this.camera);
  }
  dispose() { this.rt.dispose(); this.material.dispose(); }
}
