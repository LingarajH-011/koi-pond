import * as THREE from 'three';
import { CFG } from '../config.js';
import { IMAGE_ASPECT } from '../assets/images.js';
import { rand } from './textures.js';

/*
 * Each fish is a chain of points (the "spine"). The HEAD leads: it moves along its heading and its
 * turn rate is limited by speed (a fish can't pivot on the spot). The body is the path the head has just
 * swum (a trail of its recent positions), sampled at equal distances behind the head -> it always trails
 * the head, and when the head turns the body naturally curls into a C / U.
 * The koi picture is a subdivided plane that is re-bent along the spine every frame (CPU, ~700 vertices).
 */
const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const FRAG = `
uniform sampler2D uTex; uniform float uSh; varying vec2 vUv;
void main(){
  vec4 c = texture2D(uTex, vUv);
  if(uSh > .5){ gl_FragColor = vec4(.01,.08,.07, c.a*.32); return; }   // soft shadow on the pond floor
  gl_FragColor = vec4(mix(c.rgb, vec3(.12,.35,.32), .1), c.a * .97);   // a little tint: the fish is under water
}`;

const SEG_X = 64, SEG_Y = 10;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = (e) => Math.atan2(Math.sin(e), Math.cos(e));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// Add to the fish's desired turn rate: proportional to the angle error, capped at `max` rad/s.
const steer = (f, ang, gain, max = 1.4) => { f.tw += clamp(wrap(ang - f.a) * gain, -max, max); };

export function spawnFish(w, def, index) {
  const C = CFG.fish, M = C.spineSegments;
  const L = Math.min(w.VW * C.sizeByWidth, w.VH * C.sizeByHeight) * def.size;
  const geo = new THREE.PlaneGeometry(L, L * IMAGE_ASPECT, SEG_X, SEG_Y).rotateX(-Math.PI / 2);
  const base = Float32Array.from(geo.attributes.position.array);       // undeformed positions
  const make = (shadow) => {
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { uTex: { value: w.fishTex[def.img] }, uSh: { value: shadow } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: VERT, fragmentShader: FRAG,
    }));
    m.frustumCulled = false; return m;
  };
  const body = make(0), shadow = make(1);
  body.renderOrder = 5; shadow.renderOrder = 4;
  body.position.y = 0.2 + index * 0.01; shadow.position.set(0.16, 0.05, 0.24);
  w.scene.add(body, shadow);

  const a = rand(0, 6.28), x = rand(-w.VW / 2, w.VW / 2), z = rand(-w.VH / 2, w.VH / 2), seg = L / (M - 1);
  const spine = Array.from({ length: M }, (_, i) => ({ x: x - Math.cos(a) * seg * i, z: z - Math.sin(a) * seg * i }));
  const speed = rand(...C.speed) * (0.75 + def.size * 0.25);
  w.fleet.push({
    body, shadow, geo, base, spine, seg, L, L0: L, index,
    trail: spine.map((p) => ({ x: p.x, z: p.z })).reverse(),   // recent head positions, oldest first
    x, z,                      // head position
    cx: x, cz: z,              // body-centre position (pills, lily-pad nudges)
    a,                         // heading (radians, 0 = +x, increasing toward +z / screen-down)
    av: 0, tw: 0,              // turn rate (smoothed) and the target turn rate this frame
    speed, cur: speed,         // cruising speed and current speed
    phase: rand(0, 6.28), P: rand(0, 6),
    job: null, jobTime: 0, wp: null, wpTime: 0, wpSector: 0, wpExit: false,
    outT: 0, outMax: 3, outMargin: 2, returning: false, wake: rand(0, 2),
  });
}

// Right-click / double-click: drop pellets and call a random 1-3 fish (nearer + idle fish are more likely).
export function dropFood(w, pt) {
  const F = CFG.food, id = ++w.foodId;
  w.drop(pt.u, pt.v, 0.7);
  for (let i = 0; i < F.pellets; i++) {
    w.food.push({
      x: clamp(pt.x + rand(-0.5, 0.5), -w.VW / 2 + 0.4, w.VW / 2 - 0.4),
      z: clamp(pt.z + rand(-0.5, 0.5), -w.VH / 2 + 0.4, w.VH / 2 - 0.4),
      t0: w.T, group: id,
    });
    if (w.food.length > 30) w.food.shift();
  }
  const ranked = w.fleet
    .map((f) => ({ f, score: Math.hypot(f.cx - pt.x, f.cz - pt.z) + rand(0, 5) + (f.job != null ? 8 : 0) }))
    .sort((a, b) => a.score - b.score);
  const n = F.fishPerDrop[0] + Math.floor(rand(0, F.fishPerDrop[1] - F.fishPerDrop[0] + 1));
  ranked.slice(0, n).forEach(({ f }) => { f.job = id; f.jobTime = w.T; });
}

export function updateFish(w, dt) {
  const C = CFG.fish, F = CFG.food, { fleet, food, T, VW, VH } = w;
  for (const f of fleet) {
    // 1. idle wander (slow wobble in the target turn rate)
    f.tw = Math.sin(T * 0.35 + f.phase) * 0.5 + Math.sin(T * 0.9 + f.phase * 2.7) * 0.25;
    let target = f.speed;
    f.seg = f.L / (f.spine.length - 1);          // body length can be changed live (L = L0 x slider)
    // 2. off-screen trips: allowed, but only for a limited time / distance, then it swims back in
    const out = Math.max(Math.abs(f.x) - VW / 2, Math.abs(f.z) - VH / 2);       // >0 = head is off-screen
    if (out > 0) {
      if (f.outT === 0) { f.outMax = rand(...C.offscreenTime); f.outMargin = rand(...C.offscreenDistance); }
      f.outT += dt;
      if (f.outT > f.outMax || out > f.outMargin) f.returning = true;
    } else f.outT = 0;
    if (f.returning && out < -0.8) f.returning = false;
    // a fish can only turn as fast as its speed allows (min turn radius = fraction of its length)
    const late = f.returning && f.outT > 2.5 ? 1.4 : 1;                      // still out after 2.5 s: hurry back
    const maxTurn = Math.min(C.maxTurnRate * late, Math.max(0.12, f.cur / (f.L * (f.returning ? C.returnTurnRadius : C.minTurnRadius))));
    if (f.returning) { steer(f, Math.atan2(-f.z, -f.x), 1.5, maxTurn); target = f.speed * C.returnSpeedBoost * late; }

    // 3. roam: each fish heads for a waypoint (in its own vertical strip of the pond), sometimes just past an edge
    if (!f.wp || T > f.wpTime || Math.hypot(f.wp.x - f.x, f.wp.z - f.z) < 1) {
      if (!f.wpExit && Math.random() < C.offscreenChance) {
        const side = Math.floor(rand(0, 4)), o = rand(0.5, 1.2);
        f.wp = side < 2 ? { x: (side ? 1 : -1) * (VW / 2 + o), z: rand(-0.7, 0.7) * VH / 2 }
                        : { x: rand(-0.7, 0.7) * VW / 2, z: (side === 2 ? 1 : -1) * (VH / 2 + o) };
        f.wpExit = true;
      } else {
        const n = fleet.length, used = fleet.filter((g) => g !== f && g.wp).map((g) => g.wpSector);
        const free = [...Array(n).keys()].filter((s) => !used.includes(s));
        const s = free.length ? free[Math.floor(rand(0, free.length))] : Math.floor(rand(0, n));
        f.wpSector = s; f.wpExit = false;
        f.wp = { x: -VW * 0.43 + (s + rand(0.15, 0.85)) * VW * 0.86 / n, z: rand(-0.8, 0.8) * (VH / 2 - 1) };
      }
      f.wpTime = T + rand(...C.waypointEvery);
    }
    if (f.job == null && !f.returning) steer(f, Math.atan2(f.wp.z - f.z, f.wp.x - f.x), 0.9, 1.1);

    // 4. don't pile on top of each other (head steers away from the other fish's body centre)
    for (const g of fleet) {
      if (g === f || f.returning) continue;      // heading back on screen takes priority
      const d = Math.hypot(f.cx - g.cx, f.cz - g.cz), m = (f.L + g.L) * C.separation;
      if (d < m && d > 0.01) steer(f, Math.atan2(f.cz - g.cz, f.cx - g.cx), 3 * (1 - d / m), 2);
    }

    // 5. food: only fish with a job go for the nearest pellet of their own drop
    let bi = -1, bd = 99;
    if (f.job != null) {
      food.forEach((q, i) => {
        if (q.group !== f.job) return;
        const d = Math.hypot(q.x - f.x, q.z - f.z);
        if (d < bd) { bd = d; bi = i; }
      });
      if (bi < 0 || T - f.jobTime > F.lifetime) f.job = null;
    }
    const hungry = bi >= 0;
    if (hungry) {
      const q = food[bi], e = wrap(Math.atan2(q.z - f.z, q.x - f.x) - f.a);
      f.tw += 1.5 * Math.sin(e) + (Math.cos(e) < 0 ? Math.sign(e) * 1.2 : 0);
      target = clamp(0.2 + 0.5 * bd, 0.12, F.maxSpeed);                         // fast when far, eases in
      if (bd < F.eatDistance) { food.splice(bi, 1); const [u, v] = w.w2uv(f.x, f.z); w.drop(u, v, 0.25); }
    }

    // 6. move the head: smooth turn rate (capped by speed), smooth speed
    f.av += (f.tw - f.av) * Math.min(1, dt * (f.returning ? 4 : 1.8));   // faster response (and lower gain above) = no overshoot / circling
    f.av = clamp(f.av, -maxTurn, maxTurn);
    f.a += f.av * dt;
    f.cur += (target - f.cur) * Math.min(1, dt * (hungry ? 2 : 1.2));
    f.x += Math.cos(f.a) * f.cur * dt;
    f.z += Math.sin(f.a) * f.cur * dt;

    // 7. body follows the head (chain), then a light smoothing pass so the curve looks like a spine
    followSpine(f);
    const mid = f.spine[f.spine.length >> 1]; f.cx = mid.x; f.cz = mid.z;

    // 8. little wake ripples, swim phase, and re-bend the picture along the spine
    f.wake -= dt;
    if (f.wake < 0 && f.cur > 0.3) { const [u, v] = w.w2uv(f.cx, f.cz); w.drop(u, v, 0.14); f.wake = rand(2, 4); }
    f.P += dt * (2.2 + f.cur * 3.2);
    deform(f);
  }
}

function followSpine(f) {
  const T = f.trail, P = f.spine, l = f.seg, M = P.length;
  T.push({ x: f.x, z: f.z });
  P[0].x = f.x; P[0].z = f.z;
  // walk back along the trail, dropping spine point i at exactly i*l of path length behind the head
  let acc = 0, i = 1, j = T.length - 1;
  for (; j > 0 && i < M; j--) {
    const a = T[j], b = T[j - 1], len = Math.hypot(a.x - b.x, a.z - b.z);
    while (i < M && acc + len >= i * l) {
      const t = len > 0 ? (i * l - acc) / len : 0;
      P[i].x = a.x + (b.x - a.x) * t; P[i].z = a.z + (b.z - a.z) * t; i++;
    }
    acc += len;
  }
  for (; i < M; i++) { P[i].x = P[i - 1].x; P[i].z = P[i - 1].z; }   // (trail too short: only right at the start)
  if (j > 2) T.splice(0, j - 2);                                    // forget positions older than the body needs
}

// Bend the flat picture along the spine: vertex at distance d behind the nose goes to spine(d),
// pushed sideways by its original lateral offset + the tail-wave sway.
const colX = new Float32Array(SEG_X + 1), colZ = new Float32Array(SEG_X + 1);
const colNx = new Float32Array(SEG_X + 1), colNz = new Float32Array(SEG_X + 1), colWag = new Float32Array(SEG_X + 1);
function deform(f) {
  const P = f.spine, M = P.length, L = f.L, l = f.seg, base = f.base, pos = f.geo.attributes.position.array, sc = f.L / f.L0;
  for (let c = 0; c <= SEG_X; c++) {
    const x = base[c * 3];                                   // first row holds every column's x
    const d = clamp((f.L0 / 2 - x) * sc, 0, L), idx = d / l, i = Math.min(M - 2, Math.floor(idx)), t = idx - i;
    const a = P[i], b = P[i + 1];
    let tx = a.x - b.x, tz = a.z - b.z; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;   // tail -> head direction
    colX[c] = a.x + (b.x - a.x) * t; colZ[c] = a.z + (b.z - a.z) * t;
    colNx[c] = -tz; colNz[c] = tx;                           // sideways = tangent rotated 90 degrees
    const k = d / L;
    colWag[c] = Math.sin(f.P + f.phase + k * 5) * L * CFG.fish.tailWave * Math.pow(smooth(0.25, 1, k), 1.5)
              + Math.sin(f.P * 0.4 + f.phase) * L * 0.01 * k;
  }
  for (let r = 0, n = 0; r <= SEG_Y; r++) {
    for (let c = 0; c <= SEG_X; c++, n++) {
      const lateral = base[n * 3 + 2] * sc + colWag[c];
      pos[n * 3] = colX[c] + colNx[c] * lateral;
      pos[n * 3 + 1] = 0;
      pos[n * 3 + 2] = colZ[c] + colNz[c] * lateral;
    }
  }
  f.geo.attributes.position.needsUpdate = true;
}
