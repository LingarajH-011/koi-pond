import * as THREE from 'three';
import { CFG } from '../config.js';
import { rand, makePad, makeLotus, makeShadow } from './textures.js';

// A "pad" = { parts[], x, z (base), ox/oz (spring offset), vx/vz, rot, vr, gvx/gvz (glide velocity) }
// parts = shadow, pad and optionally a lotus. A part = { m: mesh, bx, bz (base), y, s (size), l (is lotus) }.

function flat(w, tex, size, x, z, y, order) {
  const m = new THREE.Mesh(w.plane, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  m.scale.setScalar(size); m.position.set(x, y, z); m.renderOrder = order; w.scene.add(m);
  return m;
}

export function placePlants(w) {
  w.pads.forEach((p) => p.parts.forEach((q) => w.scene.remove(q.m)));
  w.pads.length = 0;
  const pads = [makePad(105), makePad(118), makePad(95)], lotus = [makeLotus(), makeLotus()], shadow = makeShadow();
  for (let i = 0; i < CFG.plants.count; i++) {
    let x, z;
    do {
      x = rand(-w.VW / 2, w.VW / 2) * 0.97; z = rand(-w.VH / 2, w.VH / 2) * 0.95;
    } while ((Math.abs(x) < w.VW * 0.24 && Math.abs(z) < 1.6) || w.pads.some((q) => Math.hypot(q.x - x, q.z - z) < 1.7));
    const s = rand(1.2, 2.0);
    const part = (tex, size, bx, bz, y, order, isLotus) => ({ m: flat(w, tex, size, bx, bz, y, order), bx, bz, y, s: size, l: isLotus, r0: 0 });
    const parts = [part(shadow, s * 1.7, x + 0.18, z + 0.25, 0.02, 1, false), part(pads[i % 3], s, x, z, 0.1, 2, false)];
    if (i % 2 === 0 || i === 5) parts.push(part(lotus[i % 2], s * 0.5, x + s * 0.18, z - s * 0.12, 0.12, 3, true));
    parts.forEach((q) => { q.r0 = q.m.rotation.y; });
    w.pads.push({ parts, x, z, ox: 0, oz: 0, vx: 0, vz: 0, rot: 0, vr: 0, phase: rand(0, 6.28) });
  }
}

// Which lotus / pad is under the pointer (lotus wins, it sits on top).
export function plantAt(w, x, z) {
  for (const p of w.pads) for (const q of p.parts)
    if (q.l && Math.hypot(q.m.position.x - x, q.m.position.z - z) < q.s * 0.42) return { p, q, kind: 'lotus' };
  for (const p of w.pads) for (const q of p.parts)
    if (q.y === 0.1 && Math.hypot(q.m.position.x - x, q.m.position.z - z) < q.s * 0.48) return { p, q, kind: 'pad' };
  return null;
}

export function beginDrag(w, hit, pt) {
  const m = hit.q.m.position;
  w.drag = { ...hit, gx: m.x - pt.x, gz: m.z - pt.z, tx: m.x, tz: m.z, vx: 0, vz: 0 };
}
export function moveDrag(w, pt) { if (w.drag) { w.drag.tx = pt.x + w.drag.gx; w.drag.tz = pt.z + w.drag.gz; } }

// On release the thing keeps gliding with the velocity you had and slows down smoothly (see updatePlants).
export function endDrag(w) {
  const d = w.drag; if (!d) return;
  const o = d.kind === 'pad' ? d.p : d.q, s = Math.hypot(d.vx, d.vz), c = Math.min(s, CFG.plants.maxGlideSpeed) / (s || 1);
  o.gvx = d.vx * c * 0.9; o.gvz = d.vz * c * 0.9;
  if (d.kind === 'pad') d.p.vr += d.vx * 0.03;
  w.drag = null;
}

export function updatePlants(w, dt) {
  const { pads, ptr, fleet, VW, VH, T } = w, P = CFG.plants;
  let drag = w.drag;

  // dragging: ease the grabbed part toward the pointer and measure its velocity
  if (drag) {
    const { p, q, kind } = drag;
    const ex = Math.max(-VW / 2, Math.min(VW / 2, drag.tx)), ez = Math.max(-VH / 2, Math.min(VH / 2, drag.tz));
    const tx = ex - (kind === 'pad' ? p.ox : 0), tz = ez - (kind === 'pad' ? p.oz : 0);
    const sx = (tx - q.bx) * Math.min(1, dt * 10), sz = (tz - q.bz) * Math.min(1, dt * 10);
    drag.vx = drag.vx * 0.75 + (sx / Math.max(dt, 0.001)) * 0.25;
    drag.vz = drag.vz * 0.75 + (sz / Math.max(dt, 0.001)) * 0.25;
    if (kind === 'pad') { p.parts.forEach((r) => { r.bx += sx; r.bz += sz; }); p.x += sx; p.z += sz; }
    else { q.bx += sx; q.bz += sz; }
  }

  // glide after release: exponential slow-down (ease-out), soft bounce at the screen edge
  const glide = (o, parts) => {
    if (!o.gvx && !o.gvz) return;
    const sx = o.gvx * dt, sz = o.gvz * dt;
    parts.forEach((r) => { r.bx += sx; r.bz += sz; });
    const rx = o.parts ? (o.x += sx) : o.bx, rz = o.parts ? (o.z += sz) : o.bz;
    if (Math.abs(rx) > VW / 2 && rx * o.gvx > 0) o.gvx *= -0.4;
    if (Math.abs(rz) > VH / 2 && rz * o.gvz > 0) o.gvz *= -0.4;
    const k = Math.exp(-dt * P.glideFriction); o.gvx *= k; o.gvz *= k;
    if (Math.hypot(o.gvx, o.gvz) < 0.015) o.gvx = o.gvz = 0;
  };
  for (const p of pads) { glide(p, p.parts); for (const q of p.parts) if (q.l) glide(q, [q]); }

  // springs: hover push from the cursor, nudges from swimming fish, spring back to base
  for (const p of pads) {
    let fx = 0, fz = 0;
    const push = (sx, sz, rad, str) => {
      const dx = p.x + p.ox - sx, dz = p.z + p.oz - sz, d = Math.hypot(dx, dz);
      if (d < rad && d > 0.01) { const k = Math.pow(1 - d / rad, 2) * str; fx += dx / d * k; fz += dz / d * k; p.vr += k * 0.08 * (dz > 0 ? 1 : -1) * dt; }
    };
    const held = drag && drag.p === p && drag.kind === 'pad';
    if (ptr.on && !drag) push(ptr.x, ptr.z, P.hoverRadius, P.hoverPush + ptr.sp * 1.2);
    if (!held) for (const f of fleet) push(f.cx, f.cz, 1.2, 1.6);
    p.vx += (fx - p.ox * 3) * dt; p.vz += (fz - p.oz * 3) * dt;
    p.vx *= Math.exp(-dt * 2.6); p.vz *= Math.exp(-dt * 2.6);
    p.ox += p.vx * dt; p.oz += p.vz * dt;
    p.vr += -p.rot * 2.5 * dt; p.vr *= Math.exp(-dt * 1.8); p.rot += p.vr * dt;
    const mv = Math.hypot(p.vx, p.vz);
    for (const q of p.parts) {
      q.m.position.set(q.bx + p.ox, q.y, q.bz + p.oz);
      if (q.y > 0.05) q.m.rotation.y = q.r0 + p.rot + Math.sin(T * 0.25 + p.phase) * 0.04;
      const lift = drag && drag.q === q ? 1.07 : 1;
      q.m.scale.setScalar(q.s * (q.l ? 1 + Math.min(0.15, mv * 0.12) : 1) * lift);
    }
  }
}
