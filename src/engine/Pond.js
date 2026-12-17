import * as THREE from 'three';
import { CFG, FISH } from '../config.js';
import { rand, makeBed, makeSpeck, makeFood } from './textures.js';
import { Water } from './water.js';
import { spawnFish, updateFish, dropFood } from './fish.js';
import { placePlants, updatePlants, plantAt, beginDrag, moveDrag, endDrag } from './plants.js';

/**
 * The whole pond. Framework-agnostic: give it a <canvas>, the fish images and the pill elements.
 *
 *   const pond = new Pond({ canvas, images, pills });   // pills = [{ el, fish, offset:[x,y] }]
 *   await pond.init();
 *   pond.setActive(false);   // pause (e.g. when another page is open)
 *   pond.destroy();
 *
 * World space: top-down, x to the right, z down the screen, y up (layers). The world is
 * CFG.worldHeight units tall; width follows the window aspect ratio.
 */
export class Pond {
  constructor({ canvas, images, pills }) {
    this.canvas = canvas;
    this.images = images;
    this.pills = pills.map((p) => ({ ...p, x: null, y: 0 }));
    this.active = true; this.destroyed = false; this.raf = 0; this.listeners = [];

    const w = (this.w = {
      scene: new THREE.Scene(), VH: CFG.worldHeight, VW: CFG.worldHeight * innerWidth / innerHeight,
      T: 0, plane: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      fleet: [], food: [], pads: [], fishTex: {}, foodId: 0, drag: null,
      ptr: { x: 0, z: 0, sp: 0, on: false, t: 0 },
    });
    w.w2uv = (x, z) => [x / w.VW + 0.5, 0.5 - z / w.VH];
    w.drop = (u, v, s) => this.water.drop(u, v, s, w.T);

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, CFG.maxPixelRatio));
    this.water = new Water(this.renderer);
    this.clock = new THREE.Clock();

    // top-down orthographic camera: screen-up = -z
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
    this.camera.position.set(0, 10, 0); this.camera.up.set(0, 0, -1); this.camera.lookAt(0, 0, 0);

    w.scene.add(new THREE.AmbientLight(0xffffff, 0.85));
    const sun = new THREE.DirectionalLight(0xffffff, 1.1); sun.position.set(2, 6, 3); w.scene.add(sun);

    // pond floor: painted texture + animated caustics (the dancing light net you see on a pool bottom)
    this.bedMat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: makeBed() }, uT: { value: 0 }, uCaus: { value: 1 }, uAsp: { value: 1.78 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `
        uniform sampler2D uMap; uniform float uT, uCaus, uAsp; varying vec2 vUv;
        float caustic(vec2 uv, float t){
          vec2 p = mod(uv*6.2831, 6.2831) - 250.; vec2 i = p; float c = 1.; float k = .005;
          for(int n=0;n<4;n++){
            float tt = t*(1. - 3.5/float(n+1));
            i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
            c += 1./length(vec2(p.x/(sin(i.x+tt)/k), p.y/(cos(i.y+tt)/k)));
          }
          c /= 4.; c = 1.17 - pow(c, 1.4);
          return pow(abs(c), 8.);
        }
        void main(){
          vec3 col = texture2D(uMap, vUv).rgb;
          float c = caustic(vec2(vUv.x*uAsp, vUv.y)*.55, uT*.45);
          col += vec3(.45,.8,.72) * c * .4 * uCaus;
          gl_FragColor = vec4(col, 1.);
        }`,
    });
    this.bed = new THREE.Mesh(w.plane, this.bedMat);
    w.scene.add(this.bed);

    // floating specks
    const pos = new Float32Array(300);
    for (let i = 0; i < 100; i++) { pos[i * 3] = rand(-9, 9); pos[i * 3 + 1] = 0.3; pos[i * 3 + 2] = rand(-5.5, 5.5); }
    this.specks = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)),
      new THREE.PointsMaterial({ map: makeSpeck(), size: 7, sizeAttenuation: false, transparent: true, opacity: 0.55, depthWrite: false }));
    this.specks.frustumCulled = false; this.specks.renderOrder = 9; w.scene.add(this.specks);

    // food pellets (max 30)
    this.foodPts = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(90), 3)),
      new THREE.PointsMaterial({ map: makeFood(), size: 9, sizeAttenuation: false, transparent: true, depthWrite: false }));
    this.foodPts.frustumCulled = false; this.foodPts.renderOrder = 8; w.scene.add(this.foodPts);

    this.nextRain = 1; this.lastMove = 0; this.lastMovePx = [0, 0];
    this.resize();
    placePlants(w);
    this.bindInput();
    this.tick = this.tick.bind(this);
  }

  async init() {
    await Promise.all(Object.entries(this.images).map(([key, url]) => new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const t = new THREE.Texture(img);
        t.anisotropy = this.renderer.capabilities.getMaxAnisotropy(); t.needsUpdate = true;
        this.w.fishTex[key] = t; resolve();
      };
      img.onerror = resolve; img.src = url;
    })));
    if (this.destroyed) return;
    FISH.forEach((def, i) => spawnFish(this.w, def, i));
    this.setActive(this.active);
  }

  setActive(on) {
    this.active = on;
    cancelAnimationFrame(this.raf); this.raf = 0;
    if (on && !this.destroyed && this.w.fleet.length) { this.clock.getDelta(); this.raf = requestAnimationFrame(this.tick); }
  }

  // ---------- live tweaks (used by the Tweaks panel; call them from the console too) ----------
  // sizes: per-fish multiplier x master multiplier, applied to body length instantly
  setFishSize(i, mult) { (this.sizeMul ||= {})[i] = mult; this.applySizes(); }
  setMasterSize(m) { this.master = m; this.applySizes(); }
  applySizes() { this.w.fleet.forEach((f, i) => { f.L = f.L0 * (this.sizeMul?.[i] ?? 1) * (this.master ?? 1); }); }
  // water: 'wave' | 'ripple' | 'spark' | 'caustics'  (1 = default, 0 = off, 2 = double)
  setWater(key, v) { if (key === 'caustics') this.bedMat.uniforms.uCaus.value = v; else this.water.set(key, v); }

  // ---------- input ----------
  on(target, type, fn) { target.addEventListener(type, fn); this.listeners.push([target, type, fn]); }
  toWorld(e) {
    const u = e.clientX / innerWidth, v = 1 - e.clientY / innerHeight;
    return { u, v, x: (u - 0.5) * this.w.VW, z: (0.5 - v) * this.w.VH };
  }
  bindInput() {
    const w = this.w, canvas = this.canvas;
    const onPill = (e) => !!(e.target.closest && e.target.closest('.pill'));

    this.on(window, 'pointermove', (e) => {
      if (!this.active) return;
      const p = this.toWorld(e), now = performance.now(), ptr = w.ptr;
      const speed = Math.hypot(p.x - ptr.x, p.z - ptr.z) / Math.max(0.008, (now - ptr.t) / 1000);
      ptr.sp = ptr.on ? ptr.sp * 0.6 + Math.min(speed, 10) * 0.4 : 0;
      ptr.x = p.x; ptr.z = p.z; ptr.on = true; ptr.t = now;
      if (w.drag) moveDrag(w, p); else canvas.style.cursor = plantAt(w, p.x, p.z) ? 'grab' : 'default';
      // soft hover ripples
      const moved = Math.hypot(e.clientX - this.lastMovePx[0], e.clientY - this.lastMovePx[1]);
      if (w.T - this.lastMove > CFG.water.hoverRippleEvery && moved > 36) {
        w.drop(p.u, p.v, Math.min(0.5, 0.14 + ptr.sp * 0.04));
        this.lastMove = w.T; this.lastMovePx = [e.clientX, e.clientY];
      }
    });
    this.on(document, 'mouseleave', () => { w.ptr.on = false; });
    this.on(window, 'pointerdown', (e) => {
      if (!this.active || e.button === 2 || onPill(e)) return;
      const p = this.toWorld(e), hit = plantAt(w, p.x, p.z);
      if (hit) { beginDrag(w, hit, p); canvas.style.cursor = 'grabbing'; w.drop(p.u, p.v, 0.3); return; }
      w.drop(p.u, p.v, 0.7);                       // left-click on water: a splash
    });
    const release = () => { endDrag(w); canvas.style.cursor = 'default'; };
    this.on(window, 'pointerup', release); this.on(window, 'pointercancel', release);
    // right-click (and double-click, for touch screens) = drop food
    this.on(window, 'contextmenu', (e) => { if (!this.active || onPill(e)) return; e.preventDefault(); dropFood(w, this.toWorld(e)); });
    this.on(window, 'dblclick', (e) => { if (!this.active || onPill(e)) return; dropFood(w, this.toWorld(e)); });
    let timer;
    this.on(window, 'resize', () => { this.resize(); clearTimeout(timer); timer = setTimeout(() => placePlants(w), 400); });
  }

  resize() {
    const w = this.w, W = innerWidth, H = innerHeight, c = this.camera;
    w.VW = w.VH * W / H;
    this.renderer.setSize(W, H, false);
    c.left = -w.VW / 2; c.right = w.VW / 2; c.top = w.VH / 2; c.bottom = -w.VH / 2; c.updateProjectionMatrix();
    this.water.resize(W, H, this.renderer.getPixelRatio());
    this.bed.scale.set(w.VW * 1.1, 1, w.VH * 1.1);
    this.bedMat.uniforms.uAsp.value = w.VW / w.VH;
  }

  // ---------- frame ----------
  tick() {
    if (!this.active || this.destroyed) return;
    this.raf = requestAnimationFrame(this.tick);
    this.update(Math.min(this.clock.getDelta(), 0.05));
    this.water.render(this.w.scene, this.camera, this.w.T);
  }

  update(dt) {
    const w = this.w; w.T += dt;
    this.bedMat.uniforms.uT.value = w.T;
    w.ptr.sp *= Math.exp(-dt * 3);
    for (let i = w.food.length - 1; i >= 0; i--) if (w.T - w.food[i].t0 > CFG.food.lifetime) w.food.splice(i, 1);
    updateFish(w, dt);
    updatePlants(w, dt);

    const fa = this.foodPts.geometry.attributes.position;
    for (let i = 0; i < 30; i++) {
      const q = w.food[i];
      fa.array[i * 3] = q ? q.x + Math.sin(w.T * 0.5 + i) * 0.02 : 999; fa.array[i * 3 + 1] = 0.3; fa.array[i * 3 + 2] = q ? q.z : 999;
    }
    fa.needsUpdate = true;
    const pa = this.specks.geometry.attributes.position;
    for (let i = 0; i < 100; i++) {
      pa.array[i * 3] += Math.sin(w.T * 0.2 + i) * 0.08 * dt; pa.array[i * 3 + 2] += 0.06 * dt;
      if (pa.array[i * 3 + 2] > 6) pa.array[i * 3 + 2] = -6;
    }
    pa.needsUpdate = true;
    if (w.T > this.nextRain) { w.drop(rand(0.1, 0.9), rand(0.1, 0.9), rand(0.3, 0.55)); this.nextRain = w.T + rand(...CFG.water.rain); }
    this.layoutPills(dt);
  }

  // glass pills follow their fish (projected to screen px, eased so they trail a little)
  layoutPills(dt) {
    const v = new THREE.Vector3();
    for (const p of this.pills) {
      const f = this.w.fleet[p.fish]; if (!f || !p.el) continue;
      v.set(f.cx, 0.2, f.cz).project(this.camera);
      const tx = Math.max(10, Math.min(innerWidth - p.el.offsetWidth - 10, (v.x * 0.5 + 0.5) * innerWidth + p.offset[0]));
      const ty = Math.max(10, Math.min(innerHeight - 40, (-v.y * 0.5 + 0.5) * innerHeight + p.offset[1]));
      if (p.x === null) { p.x = tx; p.y = ty; p.el.dataset.on = '1'; }
      p.x += (tx - p.x) * Math.min(1, dt * 2); p.y += (ty - p.y) * Math.min(1, dt * 2);
      p.el.style.transform = `translate3d(${p.x}px,${p.y}px,0)`;
    }
  }

  destroy() {
    this.destroyed = true; cancelAnimationFrame(this.raf);
    this.listeners.forEach(([t, type, fn]) => t.removeEventListener(type, fn));
    this.water.dispose(); this.renderer.dispose();
  }
}
