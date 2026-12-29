// Textures calculées au démarrage : pavés, sable, écume.
import * as THREE from 'three';

function alea(graine) { // générateur reproductible
  let s = graine;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** Bruit fractal qui se répète sans couture sur n pixels. */
function bruitTuile(n, periodes, graine) {
  const out = new Float32Array(n * n), r = alea(graine);
  let poids = 1, total = 0;
  for (const p of periodes) {
    const g = Float32Array.from({ length: p * p }, r), pas = p / n;
    for (let y = 0; y < n; y++) {
      const fy = y * pas, j = Math.floor(fy), ty = fy - j, sy = ty * ty * (3 - 2 * ty), a0 = j * p, a1 = ((j + 1) % p) * p;
      for (let x = 0; x < n; x++) {
        const fx = x * pas, i = Math.floor(fx), tx = fx - i, sx = tx * tx * (3 - 2 * tx), i1 = (i + 1) % p;
        const h = g[a0 + i] + (g[a0 + i1] - g[a0 + i]) * sx, b = g[a1 + i] + (g[a1 + i1] - g[a1 + i]) * sx;
        out[y * n + x] += poids * (h + (b - h) * sy);
      }
    }
    total += poids; poids *= 0.6;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

function texture(data, n, srgb) {
  const t = new THREE.DataTexture(data, n, n);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 16;
  t.needsUpdate = true;
  return t;
}

function relief(h, n, force) {
  const d = new Uint8Array(n * n * 4), m = n - 1;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (h[y * n + ((x + 1) & m)] - h[y * n + ((x - 1) & m)]) * force, dy = (h[((y + 1) & m) * n + x] - h[((y - 1) & m) * n + x]) * force;
    const l = Math.hypot(dx, dy, 1), i = (y * n + x) * 4;
    d[i] = 127.5 - (dx / l) * 127.5; d[i + 1] = 127.5 - (dy / l) * 127.5; d[i + 2] = 127.5 + 127.5 / l; d[i + 3] = 255;
  }
  return texture(d, n, false);
}

/** 3,2 m de pavés de corail, 20 × 10 cm, en quinconce. */
export function paves() {
  const n = 1024, W = 64, H = 32, grain = bruitTuile(n, [128, 256, 512], 7), tache = bruitTuile(n, [6, 13, 30], 11);
  const h = new Float32Array(n * n), c = new Uint8Array(n * n * 4), r = alea(5);
  const tons = [[206, 178, 152], [214, 188, 162], [196, 164, 140], [208, 172, 148], [220, 200, 176], [190, 160, 138]];
  const table = Array.from({ length: (n / W) * (n / H) }, () => ({ t: tons[Math.floor(r() * 6)], l: 0.93 + 0.12 * r(), a: (r() - 0.5) * 0.1, b: (r() - 0.5) * 0.1 }));
  for (let y = 0; y < n; y++) {
    const rang = Math.floor(y / H);
    for (let x = 0; x < n; x++) {
      const xx = (x + (rang % 2) * (W / 2)) % n, p = table[rang * (n / W) + Math.floor(xx / W)], i = y * n + x;
      const ex = Math.min(xx % W, W - 1 - (xx % W)), ey = Math.min(y % H, H - 1 - (y % H)), bord = Math.min(ex, ey);
      const plein = Math.min(1, Math.max(0, (bord - 0.6) / 2.4));
      h[i] = plein * (1 + p.a * ((xx % W) / W) + p.b * ((y % H) / H)) + grain[i] * 0.35;
      const k = p.l * (0.82 + 0.3 * grain[i]) * (0.85 + 0.3 * tache[i]) * (0.52 + 0.48 * plein);
      for (let q = 0; q < 3; q++) c[i * 4 + q] = Math.min(255, p.t[q] * k);
      c[i * 4 + 3] = 255;
    }
  }
  return { couleur: texture(c, n, true), normale: relief(h, n, 1.5) };
}

/** 5 m de sable, piétiné. */
export function sable() {
  const n = 1024, fin = bruitTuile(n, [256, 512], 21), large = bruitTuile(n, [8, 17, 40, 90], 22), r = alea(9);
  const h = new Float32Array(n * n), c = new Uint8Array(n * n * 4);
  for (let i = 0; i < h.length; i++) h[i] = large[i] * 7 + fin[i] * 0.5;
  for (let k = 0; k < 170; k++) { // empreintes
    const cx = r() * n, cy = r() * n, a = r() * 6.28, cs = Math.cos(a), sn = Math.sin(a), L = 26 + r() * 8, l = 11 + r() * 4, f = 0.6 + r();
    for (let y = -44; y <= 44; y++) for (let x = -44; x <= 44; x++) {
      const q = ((x * cs + y * sn) / L) ** 2 + ((-x * sn + y * cs) / l) ** 2;
      if (q > 2) continue;
      const i = (((cy + y) | 0) & (n - 1)) * n + (((cx + x) | 0) & (n - 1));
      h[i] += f * (q < 1 ? -(1 - q) : 0.35 * (1 - Math.abs(q - 1.5) * 2));
    }
  }
  for (let i = 0; i < h.length; i++) {
    const k = 0.84 + 0.2 * fin[i] + 0.03 * (h[i] - 3.5);
    c.set([Math.min(255, 236 * k), Math.min(255, 217 * k), Math.min(255, 184 * k), 255], i * 4);
  }
  return { couleur: texture(c, n, true), normale: relief(h, n, 1.1) };
}

/** Réseau de bulles pour l'écume (canal r) et bruit doux (canal g). */
export function ecume() {
  const n = 512, G = 14, r = alea(31), pts = Array.from({ length: G * G }, () => [r(), r()]), doux = bruitTuile(n, [5, 11, 23, 60], 33), c = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const o = doux[y * n + x], fx = (x / n) * G + o * 1.4, fy = (y / n) * G + o * 1.4, i = Math.floor(fx), j = Math.floor(fy);
    let a = 9, b = 9;
    for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
      const s = pts[((j + q + G) % G) * G + ((i + p + G) % G)], d = Math.hypot(i + p + s[0] - fx, j + q + s[1] - fy);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    c.set([255 * Math.max(0, 1 - (b - a) * 2.6), 255 * o, 0, 255], (y * n + x) * 4);
  }
  return texture(c, n, false);
}
