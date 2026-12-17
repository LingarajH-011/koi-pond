import * as THREE from 'three';

export const rand = (a, b) => a + Math.random() * (b - a);

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.encoding = THREE.sRGBEncoding;
  return t;
}

const softBlob = (g, x, y, r, rgb, a) => {
  const q = g.createRadialGradient(x, y, 0, x, y, r);
  q.addColorStop(0, `rgba(${rgb},${a})`);
  q.addColorStop(0.6, `rgba(${rgb},${a * 0.55})`);
  q.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = q;
  g.fillRect(x - r, y - r, 2 * r, 2 * r);
};

// Dark teal pond floor with dappled lily-pad shadows and a grey haze bottom-right.
export const makeBed = () => canvasTex(1024, 640, (g, w, h) => {
  const q = g.createLinearGradient(0, 0, w, h);
  q.addColorStop(0, '#24574f'); q.addColorStop(0.6, '#1d4a45'); q.addColorStop(1, '#2a5650');
  g.fillStyle = q; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 16; i++) softBlob(g, rand(0, w), rand(0, h), rand(50, 130), '3,18,16', rand(0.35, 0.65));
  g.strokeStyle = 'rgba(120,190,170,.025)'; g.lineWidth = 2;
  for (let i = 0; i < 40; i++) { g.beginPath(); g.arc(rand(0, w), rand(0, h), rand(30, 100), 0, 6.283); g.stroke(); }
  softBlob(g, w * 0.92, h * 1.02, w * 0.5, '170,175,180', 0.38);
});

// Lily pad with a notch, veins and water droplets. `hue` ~ 95-120 (green).
export const makePad = (hue) => canvasTex(256, 256, (g) => {
  g.translate(128, 128); g.rotate(rand(0, 6.28));
  const r = 118;
  const q = g.createRadialGradient(-14, -14, 8, 0, 0, r);
  q.addColorStop(0, `hsl(${hue + 6},40%,34%)`); q.addColorStop(1, `hsl(${hue - 8},44%,17%)`);
  g.fillStyle = q; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r, 0.32, 6.283 - 0.32); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(200,235,160,.22)'; g.lineWidth = 1.5;
  for (let k = 0; k < 14; k++) {
    const a = 0.4 + k * (6.283 - 0.8) / 13;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(r * 0.95 * Math.cos(a), r * 0.95 * Math.sin(a)); g.stroke();
  }
  g.strokeStyle = 'rgba(15,55,25,.55)'; g.lineWidth = 3; g.stroke();
  for (let k = 0; k < 6; k++) {
    const a = rand(0, 6.28), d = rand(10, 85);
    g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.arc(d * Math.cos(a), d * Math.sin(a), rand(3, 6), 0, 6.283); g.fill();
    g.fillStyle = 'rgba(255,255,255,.8)'; g.fillRect(d * Math.cos(a) - 2, d * Math.sin(a) - 2, 2, 2);
  }
});

// Pink lotus flower made of three rings of petals.
export const makeLotus = () => canvasTex(200, 200, (g) => {
  g.translate(100, 100);
  for (let ring = 0; ring < 3; ring++) {
    const n = 8 + ring * 2, len = 82 - ring * 22;
    for (let i = 0; i < n; i++) {
      g.save(); g.rotate(i / n * 6.283 + ring * 0.3);
      const q = g.createLinearGradient(0, 0, 0, -len);
      q.addColorStop(0, '#e8709f'); q.addColorStop(1, ring ? '#ffd6e6' : '#f7a9c8');
      g.fillStyle = q; g.strokeStyle = 'rgba(180,50,100,.35)';
      g.beginPath(); g.ellipse(0, -len * 0.5, len * 0.22 + ring * 2, len * 0.5, 0, 0, 6.283); g.fill(); g.stroke();
      g.restore();
    }
  }
  g.fillStyle = '#ffd45e'; g.beginPath(); g.arc(0, 0, 9, 0, 6.283); g.fill();
});

export const makeShadow = () => canvasTex(128, 128, (g) => softBlob(g, 64, 64, 64, '2,14,12', 0.6));

export const makeSpeck = () => canvasTex(32, 32, (g) => {
  const q = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  q.addColorStop(0, 'rgba(255,255,255,.9)'); q.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = q; g.fillRect(0, 0, 32, 32);
});

export const makeFood = () => canvasTex(32, 32, (g) => {
  g.fillStyle = '#d9a85a'; g.beginPath(); g.arc(16, 16, 9, 0, 6.283); g.fill();
  g.fillStyle = '#f3d79a'; g.beginPath(); g.arc(13, 13, 4, 0, 6.283); g.fill();
});
