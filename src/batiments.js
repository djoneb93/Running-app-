// Immeubles générés un par un : chaque numéro donne un bâtiment différent, toujours le même pour ce numéro.
// L'avant regarde vers +z. Résultat : { facade, vitrage, neon } en géométries, plus une enseigne éventuelle.
import * as THREE from 'three';
import { hash } from './relief.js';

const PI = Math.PI, tmp = new THREE.Color(), BLANC = [0.88, 0.85, 0.79], BETON = [0.52, 0.49, 0.44];
const rgb = (c) => { tmp.set(c); return [tmp.r, tmp.g, tmp.b]; };
const hsl = (h, s, l) => { tmp.setHSL(((h % 1) + 1) % 1, s, l); return [tmp.r, tmp.g, tmp.b]; };

/** Écrit directement des faces dans des tableaux (bien plus rapide que fusionner des BoxGeometry). */
class Bati {
  constructor() { this.lots = {}; this.repere(); }
  repere(a = 0, x = 0, y = 0, z = 0) { this.c = Math.cos(a); this.s = Math.sin(a); this.ox = x; this.oy = y; this.oz = z; return this; }
  lot(nom) { return (this.lots[nom] ??= { p: [], n: [], c: [], t: [], v: [], i: [] }); }
  /** Quadrilatère : coin o, côtés a et b (vecteurs), normale n. */
  quad(nom, o, a, b, n, coul, ta, tb, v) {
    const L = this.lot(nom), k = L.p.length / 3, { c, s } = this;
    for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const x = o[0] + a[0] * i + b[0] * j, y = o[1] + a[1] * i + b[1] * j, z = o[2] + a[2] * i + b[2] * j;
      L.p.push(x * c + z * s + this.ox, y + this.oy, z * c - x * s + this.oz);
      L.n.push(n[0] * c + n[2] * s, n[1], n[2] * c - n[0] * s);
      L.c.push(coul[0], coul[1], coul[2]);
      if (v) { L.t.push(i, j); L.v.push(v[0], v[1], v[2], v[3]); } else { L.t.push(ta * i + o[0], tb * j + o[1]); L.v.push(v === 0 ? 0 : 1, 0, 0, 0); }
    }
    L.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  /** Boîte centrée en (x, z), posée à y ; dos et dessous omis s'ils sont invisibles. */
  boite(nom, w, h, p, x, y, z, c, dos = false) {
    const X = x - w / 2, Z = z - p / 2, X2 = x + w / 2, Z2 = z + p / 2;
    this.quad(nom, [X, y, Z2], [w, 0, 0], [0, h, 0], [0, 0, 1], c, w, h);
    this.quad(nom, [X2, y, Z2], [0, 0, -p], [0, h, 0], [1, 0, 0], c, p, h);
    this.quad(nom, [X, y, Z], [0, 0, p], [0, h, 0], [-1, 0, 0], c, p, h);
    this.quad(nom, [X, y + h, Z2], [w, 0, 0], [0, 0, -p], [0, 1, 0], c, w, p);
    this.quad(nom, [X, y, Z], [w, 0, 0], [0, 0, p], [0, -1, 0], c, w, p);
    if (dos) this.quad(nom, [X2, y, Z], [-w, 0, 0], [0, h, 0], [0, 0, -1], c, w, h);
  }
  vitre(w, h, x, y, z, g, allume) { this.quad('vitrage', [x - w / 2, y, z], [w, 0, 0], [0, h, 0], [0, 0, 1], BLANC, 0, 0, [w, h, g, allume]); }
  geo(nom, g, c) {
    const L = this.lot(nom), k = L.p.length / 3, G = g.index ? g.toNonIndexed() : g, P = G.attributes.position, N = G.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), z = P.getZ(i), nx = N.getX(i), nz = N.getZ(i);
      L.p.push(x * this.c + z * this.s + this.ox, P.getY(i) + this.oy, z * this.c - x * this.s + this.oz);
      L.n.push(nx * this.c + nz * this.s, N.getY(i), nz * this.c - nx * this.s);
      L.c.push(...c); L.t.push(x + z, P.getY(i)); L.v.push(1, 0, 0, 0); L.i.push(k + i);
    }
  }
  cylindre(nom, r, h, x, y, z, c, n = 16, r2 = r) { this.geo(nom, new THREE.CylinderGeometry(r2, r, h, n).translate(x, y + h / 2, z), c); }
  fini(lueur = [0, 0, 0, 1]) {
    const out = {};
    for (const [nom, L] of Object.entries(this.lots)) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(L.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(L.n, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(L.c, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(L.t, 2));
      g.setAttribute('aV', new THREE.Float32BufferAttribute(L.v, 4));
      if (nom === 'facade') for (let k = 0; k < L.v.length; k += 4) g.attributes.aV.array.set(lueur, k); // couleur du néon, hauteur
      g.setIndex(L.i);
      out[nom] = g;
    }
    return out;
  }
}

/** Un étage de façade : mur en creux autour des fenêtres, selon le « vocabulaire » du bâtiment. */
function etage(b, S, w, y, h, f, { sans = 0, cote = 0 } = {}) {
  const e = S.epaisseur, n = Math.max(1, Math.round(w / S.pas)), pas = w / n, lf = pas * S.largeur, hf = h * S.hauteur, bas = h * S.allege;
  const g = (i) => hash(S.no * 13 + f * 7 + cote * 101, i, 77), coul = S.damier && f % 2 ? S.mur2 : S.mur;
  b.boite('facade', w, bas, e, 0, y, e / 2, coul);
  b.boite('facade', w, h - bas - hf, e, 0, y + bas + hf, e / 2, coul);
  for (let i = 0; i <= n; i++) {
    const lp = i === 0 || i === n ? (pas - lf) / 2 : pas - lf;
    b.boite('facade', lp, hf, e, i === 0 ? -w / 2 + lp / 2 : i === n ? w / 2 - lp / 2 : -w / 2 + i * pas, y + bas, e / 2, coul);
  }
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i + 0.5) * pas, q = g(i), z = 0.05;
    if (Math.abs(x) < sans / 2) continue;
    b.vitre(lf, hf, x, y + bas, z, q, g(i + 50) > 0.5 ? 0.6 + q * 0.6 : 0);
    const m = S.menuiserie, t = 0.055;
    b.boite('facade', lf, t, t, x, y + bas, z + 0.03, m); b.boite('facade', lf, t, t, x, y + bas + hf - t, z + 0.03, m);
    b.boite('facade', t, hf, t, x - lf / 2 + t / 2, y + bas, z + 0.03, m); b.boite('facade', t, hf, t, x + lf / 2 - t / 2, y + bas, z + 0.03, m);
    if (S.croisillons > 0) b.boite('facade', t, hf, t, x, y + bas, z + 0.03, m);
    if (S.croisillons > 1) for (const k of [0.36, 0.68]) b.boite('facade', lf, t * 0.8, t, x, y + bas + hf * k, z + 0.03, m);
    b.boite('facade', lf + 0.16, 0.07, 0.17, x, y + bas - 0.07, e + 0.05, BLANC);
    if (S.casquette === 2) b.boite('facade', lf + 0.5, 0.12, 0.65, x, y + bas + hf + 0.1, e + 0.3, S.accent);
    if (S.volets && !cote) for (const s of [-1, 1]) b.boite('facade', lf * 0.24, hf, 0.05, x + s * lf * 0.64, y + bas, e + 0.03, S.accent);
    if (S.balcon && !cote && (S.balcon === 1 || (i + f) % 2 === 0)) balcon(b, S, x, y, Math.min(lf + 0.7, pas - 0.1), e);
  }
  if (S.casquette === 1 && !cote) b.boite('facade', w * 0.985, 0.14, S.avancee, 0, y + bas + hf + 0.18, e + S.avancee / 2, S.lisere);
}

function balcon(b, S, x, y, w, e) {
  const p = 1.15;
  b.boite('facade', w, 0.14, p, x, y + 0.02, e + p / 2, BLANC);
  if (S.gardeCorps === 0) b.boite('facade', w, 0.95, 0.09, x, y + 0.1, e + p - 0.05, S.mur2);
  else {
    const m = S.gardeCorps === 1 ? BLANC : [0.03, 0.035, 0.04];
    for (const k of [0.95, 0.2]) b.boite('facade', w, 0.045, 0.045, x, y + k, e + p - 0.05, m);
    for (let i = 0, n = Math.round(w / 0.22); i <= n; i++) b.boite('facade', 0.025, 0.8, 0.025, x - w / 2 + (i * w) / n, y + 0.15, e + p - 0.05, m);
  }
}

/** Rez-de-chaussée : arcades, terrasse à colonnes ou auvents de toile, avec de grandes baies. */
function rezDeChaussee(b, S, w, h) {
  const n = Math.max(3, Math.round(w / S.travee)), l = w / n, dalle = rgb(0xb9a78e);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i + 0.5) * l;
    b.vitre(l - 0.45, h - 1, x, 0.3, 0.05, hash(S.no, i, 5), 0.9);
    b.boite('facade', 0.45, h, 0.32, x - l / 2 + (i ? 0 : 0.2), 0, 0.16, BLANC);
    b.boite('facade', l - 0.45, 0.07, 0.08, x, h - 1.55, 0.09, S.menuiserie); b.boite('facade', 0.07, h - 1, 0.08, x, 0.3, 0.09, S.menuiserie);
  }
  b.boite('facade', w, 0.75, 0.32, 0, h - 0.75, 0.16, S.mur);
  b.boite('facade', w + 0.4, 0.26, 4.4, 0, 0, 2, dalle); b.boite('facade', 3, 0.13, 0.5, 0, 0, 4.4, dalle);
  if (S.entree === 0) {
    b.boite('facade', w + 0.5, 0.34, 3.6, 0, h - 0.7, 1.75, BLANC); b.boite('facade', w + 0.55, 0.12, 0.06, 0, h - 0.62, 3.58, S.accent);
    b.boite('neon', w + 0.4, 0.05, 0.05, 0, h - 0.78, 3.45, S.neon);
    for (let i = 0; i <= n; i++) b.cylindre('facade', 0.17, h - 0.9, -w / 2 + 0.2 + (i * (w - 0.4)) / n, 0.25, 3.2, BLANC, 14, 0.14);
  } else if (S.entree === 1) {
    for (let i = 0; i < n; i++) { // arcades
      const x = -w / 2 + (i + 0.5) * l, r = l / 2 - 0.3, F = new THREE.Shape();
      F.moveTo(-l / 2, 0.2); F.lineTo(-r, 0.2); F.lineTo(-r, h - 1.1 - r * 0.5); F.absellipse(0, h - 1.1 - r * 0.5, r, r * 0.75, PI, 0, true); F.lineTo(r, 0.2); F.lineTo(l / 2, 0.2); F.lineTo(l / 2, h + 0.1); F.lineTo(-l / 2, h + 0.1);
      b.geo('facade', new THREE.ExtrudeGeometry(F, { depth: 0.4, bevelEnabled: false, curveSegments: 10 }).translate(x, 0, 2.8), S.mur);
    }
    b.boite('facade', w, 0.25, 3.2, 0, h - 0.05, 1.6, BLANC);
  } else {
    for (let i = 0; i < n; i++) { // stores rayés
      const x = -w / 2 + (i + 0.5) * l, K = 8, q = (l - 0.5) / K;
      for (let k = 0; k < K; k++) {
        const c = k % 2 ? BLANC : S.accent, X = x - (l - 0.5) / 2 + k * q;
        b.quad('facade', [X, h - 1.5, 2.1], [q, 0, 0], [0, 0.95, -1.8], [0, 0.88, 0.47], c, q, 2);
        b.quad('facade', [X, h - 1.78, 2.1], [q, 0, 0], [0, 0.28, 0], [0, 0, 1], c, q, 0.3);
        b.quad('facade', [X + q, h - 1.5, 2.09], [-q, 0, 0], [0, 0.95, -1.8], [0, -0.88, -0.47], c, q, 2);
      }
    }
  }
  // Tables et parasols de terrasse.
  if (S.terrasse) for (let i = 0; i < n; i++) if (i !== Math.floor(n / 2)) {
    const x = -w / 2 + (i + 0.5) * l, z = S.entree === 2 ? 3 : 1.9;
    b.cylindre('facade', 0.04, 0.7, x, 0.26, z, [0.1, 0.1, 0.1], 8); b.cylindre('facade', 0.4, 0.04, x, 0.96, z, BLANC, 18);
    for (const s of [-1, 1]) { b.boite('facade', 0.42, 0.05, 0.42, x + s * 0.7, 0.7, z, S.accent); b.boite('facade', 0.05, 0.5, 0.42, x + s * 0.9, 0.75, z, S.accent); for (const [u, v] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) b.boite('facade', 0.03, 0.45, 0.03, x + s * 0.7 + u * 0.18, 0.26, z + v * 0.18, [0.1, 0.1, 0.1]); }
  }
}

/** Fronton de style mission espagnole : volutes, arche et cloche. */
function fronton(b, S, x, H) {
  const F = new THREE.Shape(), l = S.fronton, t = l / 2, a = new THREE.Path();
  F.moveTo(-t, 0); F.lineTo(t, 0); F.lineTo(t, 0.7); F.quadraticCurveTo(t * 0.72, 0.75, t * 0.68, 1.6); F.quadraticCurveTo(t * 0.42, 1.65, t * 0.4, 2.5);
  F.absarc(0, 2.5, t * 0.4, 0, PI, false); F.quadraticCurveTo(-t * 0.42, 1.65, -t * 0.68, 1.6); F.quadraticCurveTo(-t * 0.72, 0.75, -t, 0.7); F.lineTo(-t, 0);
  a.moveTo(-0.5, 1.1); a.lineTo(-0.5, 2.3); a.absarc(0, 2.3, 0.5, PI, 0, true); a.lineTo(0.5, 1.1); a.lineTo(-0.5, 1.1); F.holes.push(a);
  b.geo('facade', new THREE.ExtrudeGeometry(F, { depth: 0.5, bevelEnabled: false, curveSegments: 14 }).translate(x, H, 0.1), S.mur);
  b.geo('facade', new THREE.CylinderGeometry(0.1, 0.34, 0.55, 14).translate(x, H + 1.95, 0.35), [0.5, 0.33, 0.1]);
  b.geo('facade', new THREE.SphereGeometry(0.2, 12, 8).translate(x, H + 2.7 + t * 0.4, 0.35), BLANC);
  const n = 26; // liseré de néon sur l'arrondi
  for (let i = 0; i < n; i++) { const q = PI * (i + 0.5) / n; b.repere(0, x + Math.cos(q) * t * 0.4, H + 2.5 + Math.sin(q) * t * 0.4, 0.64); b.boite('neon', t * 0.055, t * 0.055, 0.05, 0, 0, 0, S.neon); b.repere(); }
}

/** Frise de carreaux peints (azulejos). */
function azulejos(b, S, w, y, z) {
  const n = Math.round(w / 0.36), l = w / n, C = [rgb(0x1f5fa8), rgb(0xf2ead8), rgb(0xe8a92e), rgb(0xf2ead8), rgb(0x1c8a86), rgb(0xf2ead8)];
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + i * l, a = C[i % 6], d = C[(i + 1) % 6];
    b.quad('facade', [x, y, z], [l, 0, 0], [0, l, 0], [0, 0, 1], a, l, l);
    b.quad('facade', [x + l / 2, y + l * 0.1, z + 0.004], [l * 0.4, l * 0.4, 0], [-l * 0.4, l * 0.4, 0], [0, 0, 1], d, l, l);
  }
}

/** Bougainvillier qui retombe d'une corniche. */
function bougainvillier(b, S, x, y, z, l, h) {
  for (let i = 0; i < 260; i++) {
    const g = (k) => hash(S.no * 7 + k, i, 611 + x), t = g(1), X = x + (g(2) - 0.5) * l * (1 - t * 0.6), Y = y - t * h * (0.5 + 0.5 * Math.sin(X * 2.3 + S.no)), q = 0.13 + 0.1 * g(3), a = g(4) * 6.28;
    const c = g(5) < 0.62 ? hsl(0.89 + 0.05 * g(6), 0.75, 0.36 + 0.16 * g(7)) : hsl(0.28, 0.4, 0.16 + 0.1 * g(7));
    b.quad('facade', [X, Y, z + 0.1 + 0.3 * g(8)], [Math.cos(a) * q, Math.sin(a) * q, 0.05], [-Math.sin(a) * q, Math.cos(a) * q, 0.06], [0.2 * (g(9) - 0.5), 0.35, 0.93], c, q, q);
  }
}

/** Guirlandes d'ampoules au-dessus de la terrasse. */
function guirlandes(b, S, w, h) {
  const n = Math.max(2, Math.round(w / 5));
  for (let i = 0; i <= n; i++) {
    const x = -w / 2 + 0.3 + (i * (w - 0.6)) / n;
    b.boite('facade', 0.07, h - 0.3, 0.07, x, 0.2, 4.1, [0.05, 0.05, 0.06]);
    for (let k = 1; k < 9; k++) { const t = k / 9, y = h + 0.3 - t * 0.5 - Math.sin(t * PI) * 0.45; b.boite('neon', 0.08, 0.1, 0.08, x, y, 0.35 + t * 3.75, [1, 0.62, 0.25]); }
    if (i < n) for (let k = 1; k < 10; k++) { const t = k / 10; b.boite('neon', 0.08, 0.1, 0.08, x + (t * (w - 0.6)) / n, h - 0.15 - Math.sin(t * PI) * 0.4, 4.1, k % 2 ? S.neon : [1, 0.62, 0.25]); }
  }
}

function couronnement(b, S, w, H, p) {
  const c = S.toit;
  if (c === 0) { // gradins Art déco
    let l = w + 0.3, y = H;
    for (let i = 0; i < S.gradins; i++) { const h = 0.75 - i * 0.08; b.boite('facade', l, h, 0.75, 0, y, 0, S.mur, true); b.boite('facade', l + 0.14, 0.12, 0.92, 0, y + h - 0.1, 0, i % 2 ? S.accent : BLANC, true); y += h; l *= S.retrait; }
  } else if (c === 1) { // toiture de tuiles
    const P = 3.6, t = rgb(0xa3512f), t2 = rgb(0xb96a42), n = Math.round(w / 0.34), nz = 0.42;
    b.quad('facade', [-w / 2 - 0.6, H - 0.05, 0.95], [w + 1.2, 0, 0], [0, P * 0.42, -P], [0, 0.92, 0.38], t, w, P);
    for (let i = 0; i <= n; i++) { const x = -w / 2 - 0.5 + (i * (w + 1)) / n; b.quad('facade', [x - 0.08, H + 0.04, 0.98], [0.08, 0.06, 0], [0, P * 0.42, -P], [-0.6, 0.7, nz], hash(i, S.no) > 0.5 ? t : t2, 0.1, P); b.quad('facade', [x, H + 0.1, 0.98], [0.08, -0.06, 0], [0, P * 0.42, -P], [0.6, 0.7, nz], t2, 0.1, P); }
    b.boite('facade', w + 0.8, 0.22, 0.8, 0, H - 0.26, 0.45, BLANC);
    b.boite('facade', 4, 4.2, 4, w * (S.graine - 0.5) * 0.6, H, -4, S.mur, true); b.boite('facade', 4.5, 0.25, 4.5, w * (S.graine - 0.5) * 0.6, H + 4.2, -4, t, true);
    for (const x of [-1, 0, 1]) b.vitre(0.75, 1.7, w * (S.graine - 0.5) * 0.6 + x * 1.15, H + 1.9, -1.97, 0.3, 0.8);
  } else if (c === 2) { // terrasse avec pergola
    b.boite('facade', w + 0.2, 1, 0.3, 0, H, 0, S.mur, true); b.boite('facade', w + 0.4, 0.1, 0.5, 0, H + 1, 0, BLANC, true);
    for (let i = 0; i < 9; i++) b.boite('facade', 0.1, 0.18, 5, -w * 0.28 + i * w * 0.07, H + 3.1, -4, rgb(0x8a6238), true);
    for (const x of [-0.28, 0.28]) for (const z of [-1.8, -6.2]) b.boite('facade', 0.18, 3.1, 0.18, w * x, H, z, rgb(0x8a6238), true);
  } else if (c === 5) { // acrotère, réservoir d'eau en bois
    b.boite('facade', w + 0.2, 1, 0.35, 0, H, 0.1, S.mur, true); b.boite('facade', w + 0.4, 0.12, 0.55, 0, H + 1, 0.1, BLANC, true);
    b.cylindre('facade', 1.3, 2.4, -w * 0.3, H + 1.6, -7, rgb(0x7d5738), 16); b.cylindre('facade', 1.45, 0.9, -w * 0.3, H + 4, -7, rgb(0x5b4a3c), 16, 0.05);
    for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) b.boite('facade', 0.14, 1.6, 0.14, -w * 0.3 + x, H, -7 + z, [0.1, 0.08, 0.07], true);
  } else { // attique vitré en retrait
    b.boite('facade', w + 0.4, 0.5, 0.6, 0, H, 0, BLANC, true); b.boite('facade', w * 0.7, 3.2, p * 0.5, 0, H, -p * 0.4, S.mur2, true);
    for (let i = 0; i < 6; i++) b.vitre(w * 0.105, 2.5, -w * 0.29 + i * w * 0.116, H + 0.3, -p * 0.15 + 0.03, hash(i, S.no), 0.8);
    b.boite('facade', w * 0.78, 0.25, p * 0.58, 0, H + 3.2, -p * 0.38, BLANC, true);
  }
  b.boite('facade', 3.5, 2.2, 3.5, w * (0.25 - S.graine * 0.5), H, -p * 0.7, BETON, true);
  for (let i = 0; i < 3; i++) b.boite('facade', 1.2, 1, 1.2, w * (0.35 - i * 0.2), H, -p * 0.55, [0.6, 0.6, 0.6], true);
}

const NOMS = 'La Palmera|El Flamenco|Casa Coral|Las Olas|Bahía Azul|El Tucán|Sol y Mar|La Perla|Corazón|Luna Llena|El Mirador|Santa Marea|La Sirena|Buena Onda|Las Dunas|El Delfín|Caracola|Paraíso|La Rumba|Costa Brisa|El Farol|Mariposa|Las Estrellas|Noche Azul|El Pelícano|La Rosa|Tropicana Sol|Dos Palmas|Verano|El Capitán|Marisol|La Fuente|Cielo Rojo|El Coco|Brisa Mar|La Guitarra'.split('|');
const LIEUX = ['Cantina', 'Bar', 'Café', 'Salsa Club', 'Taquería', 'Bodega'];

/** Petits dessins au néon, dans un carré de 200 de côté. */
const DESSINS = [
  (x) => { x.moveTo(100, 190); x.quadraticCurveTo(118, 120, 96, 70); for (const [a, c, d, e] of [[30, 30, 14, 82], [58, 12, 34, 34], [100, 6, 112, 26], [150, 14, 172, 46], [168, 40, 186, 96]]) { x.moveTo(96, 70); x.quadraticCurveTo(a, c, d, e); } }, // palmier
  (x) => { x.moveTo(20, 30); x.lineTo(180, 30); x.lineTo(100, 115); x.closePath(); x.moveTo(100, 115); x.lineTo(100, 180); x.moveTo(60, 182); x.lineTo(140, 182); x.moveTo(128, 60); x.arc(116, 60, 12, 0, 7); x.moveTo(118, 58); x.lineTo(165, 6); }, // cocktail
  (x) => { x.moveTo(142, 100); x.arc(100, 100, 42, 0, 7); for (let i = 0; i < 12; i++) { const a = i * PI / 6; x.moveTo(100 + Math.cos(a) * 58, 100 + Math.sin(a) * 58); x.lineTo(100 + Math.cos(a) * 88, 100 + Math.sin(a) * 88); } }, // soleil
  (x) => { x.moveTo(52, 52); x.quadraticCurveTo(30, 40, 56, 22); x.quadraticCurveTo(96, 14, 88, 56); x.quadraticCurveTo(70, 96, 112, 100); x.quadraticCurveTo(170, 84, 182, 112); x.quadraticCurveTo(140, 146, 100, 128); x.quadraticCurveTo(66, 108, 74, 74); x.moveTo(118, 130); x.lineTo(118, 192); x.moveTo(132, 128); x.lineTo(150, 158); x.lineTo(126, 172); }, // flamant
  (x) => { x.moveTo(88, 136); x.arc(56, 140, 34, 0, 7); x.moveTo(118, 100); x.arc(94, 100, 25, 0, 7); x.moveTo(110, 82); x.lineTo(172, 20); x.lineTo(184, 32); x.lineTo(120, 94); x.moveTo(84, 118); x.arc(74, 118, 10, 0, 7); }, // guitare
];

function enseigne(S, b, w, H) {
  const m = ((S.no % NOMS.length) + NOMS.length) % NOMS.length, club = S.style === 8, vertical = S.style === 0;
  const nom = club ? `${LIEUX[Math.floor(S.graine * 6)]} ${NOMS[m].replace(/^(El|La|Las|Casa) /, '')}` : vertical ? NOMS[m].toUpperCase() : NOMS[m];
  const c = document.createElement('canvas'), x = c.getContext('2d'), L = nom.length;
  const police = S.graine < 0.4 && !vertical ? 'italic 700 92px "Brush Script MT","Segoe Script","Snell Roundhand",cursive' : S.graine < 0.7 || vertical ? '700 82px "Avenir Next Condensed","Arial Narrow",sans-serif' : 'italic 700 84px Georgia,serif';
  x.font = police;
  const dessin = !vertical, lt = Math.ceil(x.measureText(nom).width) + 50;
  c.width = vertical ? 96 : lt + (dessin ? 190 : 0); c.height = vertical ? 88 * L : 190;
  x.font = police; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = x.lineCap = 'round';
  const css = (n) => { tmp.setRGB(...n); return `#${tmp.getHexString()}`; };
  const tube = (n, trait) => { // halo, tube coloré, cœur blanc
    x.strokeStyle = x.shadowColor = css(n);
    for (const [e, f] of [[11, 26], [7, 12]]) { x.lineWidth = e; x.shadowBlur = f; trait(); }
    x.shadowBlur = 0; x.strokeStyle = '#fff'; x.lineWidth = 2.6; trait();
  };
  if (vertical) [...nom].forEach((l, i) => tube(S.neon, () => x.strokeText(l, 48, 44 + i * 88)));
  else {
    tube(S.neon, () => x.strokeText(nom, lt / 2, 95));
    x.save(); x.translate(lt + 5, 8); x.scale(0.87, 0.87); tube(S.neon2, () => { x.beginPath(); DESSINS[Math.floor(S.graine * 97) % DESSINS.length](x); x.stroke(); }); x.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (vertical) { // drapeau perpendiculaire à la façade, lisible en arrivant
    const haut = Math.min(H - 4.5, L * 0.85), larg = (haut * c.width) / c.height, X = w * 0.5 - 1.1, y = H - haut - 0.2;
    b.boite('facade', 0.28, haut + 0.5, larg + 0.35, X, y - 0.25, 1.3, S.accent2, true);
    return { texture: t, plans: [{ w: larg, h: haut, x: X + 0.16, y: y + haut / 2, z: 1.3, r: PI / 2 }, { w: larg, h: haut, x: X - 0.16, y: y + haut / 2, z: 1.3, r: -PI / 2 }] };
  }
  if (club) { // grande enseigne sur le toit, plus une en drapeau
    const larg = Math.min(w * 0.92, 4.2 * c.width / c.height), haut = (larg * c.height) / c.width, y = H + 1.5;
    for (let i = 0; i <= 4; i++) { const X = -larg / 2 + (i * larg) / 4; b.boite('facade', 0.1, haut + 1.4, 0.1, X, H, -0.35, [0.05, 0.05, 0.06], true); b.boite('facade', 0.08, 0.08, 2, X, H + 0.6, -1.3, [0.05, 0.05, 0.06], true); }
    for (const k of [0, haut]) b.boite('neon', larg + 0.5, 0.07, 0.07, 0, y + k, -0.25, S.neon2, true);
    const l2 = 3.2, h2 = (l2 * c.height) / c.width;
    b.boite('facade', 0.2, h2 + 0.3, l2 + 0.3, w / 2 - 1.2, 4.9, 2, S.accent2, true);
    return { texture: t, plans: [{ w: larg, h: haut, x: 0, y: y + haut / 2, z: -0.22, r: 0 }, ...[1, -1].map((s) => ({ w: l2, h: h2, x: w / 2 - 1.2 + s * 0.12, y: 5.05 + h2 / 2, z: 2, r: s * PI / 2 }))] };
  }
  const larg = Math.min(w * 0.6, 1.7 * c.width / c.height), haut = (larg * c.height) / c.width;
  return { texture: t, plans: [{ w: larg, h: haut, x: 0, y: 4.35 + haut / 2, z: S.entree === 0 ? 3.75 : 1.2, r: 0 }] };
}

const NEONS = [[1, 0.08, 0.45], [0.06, 0.7, 1], [0.1, 1, 0.65], [1, 0.4, 0.05], [0.6, 0.18, 1]];
const ORDRE = [7, 8, 0, 3, 7, 2, 8, 3, 1, 7, 6, 8, 3, 5, 0, 7, 4]; // le style espagnol domine
export const estCantina = (no) => ORDRE[((no % 17) + 17) % 17] === 8;
const CHAUDES = [0xe8a84a, 0xd9623f, 0xf0b48c, 0xe5708a, 0x3fa7a0, 0xf0dcb8, 0x5a96c8, 0xefc25a, 0xc9543f, 0xf29a76];

/** Hôtel ou petit immeuble de front de mer. w = largeur de la parcelle. */
export function immeuble(no, w) {
  const h = (k) => hash(no, k, 311), choix = (k, l) => l[Math.floor(h(k) * l.length)];
  const N = ORDRE.length, style = ORDRE[((no % N) + N) % N]; // 0 pylône, 1 bandeaux, 2 paquebot, 3 méditerranéen, 4 brise-soleil, 5 verre, 6 balcons, 7 mission espagnole, 8 cantina
  const latin = style === 3 || style > 6;
  const teinte = choix(1, [0.97, 0.03, 0.07, 0.11, 0.13, 0.42, 0.47, 0.52, 0.56, 0.74, 0.9]) + (h(2) - 0.5) * 0.03, pale = h(3) < 0.35;
  const S = {
    no, style, graine: h(4),
    mur: latin ? rgb(choix(1, CHAUDES)).map((c) => c * (0.88 + 0.2 * h(2))) : pale ? hsl(teinte, 0.14, 0.86) : hsl(teinte, 0.38 + h(5) * 0.3, 0.72 + h(6) * 0.1),
    latin,
    accent: latin ? rgb(choix(7, [0x1f6f78, 0x8c2f24, 0x2c5f9e, 0xd98b1f, 0x3c6e3f])) : hsl(teinte + choix(7, [0.5, 0.42, 0.08, 0.58, 0]), 0.5 + h(8) * 0.25, 0.42 + h(9) * 0.18),
    neon: choix(10, NEONS), neon2: NEONS[(Math.floor(h(10) * 5) + 1 + Math.floor(h(41) * 3)) % 5],
    pas: 2.1 + h(11) * 1.5, largeur: 0.5 + h(12) * 0.32, hauteur: 0.46 + h(13) * 0.16, allege: 0.2 + h(14) * 0.08, epaisseur: 0.24 + h(15) * 0.14,
    croisillons: Math.floor(h(16) * 3), casquette: [1, 1, 0, 0, 0, 0, 0][style] || (h(17) < 0.3 ? 2 : 0), avancee: 0.45 + h(18) * 0.5,
    volets: latin && h(19) < 0.75, balcon: style === 6 ? 1 : style === 3 || style === 7 ? 2 : 0, gardeCorps: latin ? 2 : Math.floor(h(20) * 3),
    damier: h(21) < 0.25, travee: 2.9 + h(22) * 1.4, entree: style === 3 || style === 7 ? 1 : style === 8 ? 2 : style === 2 ? 0 : Math.floor(h(23) * 3), terrasse: latin || h(24) < 0.75,
    toit: [0, 0, 2, 1, 3, 3, 2, 1, 5][style], fronton: Math.min(w * 0.5, 7.5), gradins: 2 + Math.floor(h(25) * 3), retrait: 0.5 + h(26) * 0.25,
  };
  S.mur2 = h(27) < 0.5 || latin ? BLANC : S.mur.map((c) => c * 0.8);
  S.accent2 = S.accent.map((c) => c * 0.5);
  S.lisere = h(28) < 0.6 ? S.accent : BLANC;
  S.menuiserie = h(29) < 0.6 ? BLANC : [0.05, 0.055, 0.06];
  const n = { 0: 2, 1: 3, 2: 2, 3: 2, 4: 5, 5: 7, 6: 5, 7: 1, 8: 1 }[style] + Math.floor(h(30) * (style > 6 ? 2 : style > 3 ? 6 : 4)), he = 3.05 + h(31) * 0.45, r = 4 + h(32) * 0.6, H = r + n * he, p = 17 + h(33) * 9;
  const b = new Bati();
  b.boite('facade', w - 0.1, H, p, 0, 0, -p / 2 - 0.02, S.mur);
  rezDeChaussee(b, S, w, r);
  const rond = style === 2 ? 2.4 + h(34) : 0, lw = w - rond * 1.6;
  for (let f = 0; f < n; f++) {
    const y = r + f * he;
    if (style === 5) { // rideau de verre et balcons ondulants
      const k = Math.round(w / 3.4), l = w / k, ond = 0.6 + 0.6 * Math.sin(f * (0.5 + h(35)) + h(36) * 6);
      for (let i = 0; i < k; i++) { b.vitre(l - 0.1, he - 0.3, -w / 2 + (i + 0.5) * l, y + 0.25, 0.06, hash(no + f * 9, i), hash(f, i, no) > 0.5 ? 0.9 : 0); b.boite('facade', 0.1, he, 0.22, -w / 2 + i * l, y, 0.1, S.menuiserie); }
      b.boite('facade', w + 0.3, 0.26, 1.2 + ond, 0, y, 0.6 + ond / 2, BLANC, true);
      b.boite('facade', w + 0.2, 0.05, 0.05, 0, y + 1.25, 1.14 + ond, [0.6, 0.62, 0.62]);
      for (let i = 0; i <= k * 2; i++) b.boite('facade', 0.035, 1, 0.035, -w / 2 + (i * l) / 2, y + 0.25, 1.14 + ond, [0.6, 0.62, 0.62]);
    } else {
      etage(b, S, lw, y, he, f, { sans: style === 0 ? 3.2 : 0 });
      if (style === 4) { // claustra en béton
        const k = Math.round(lw / (0.8 + h(37) * 0.7)), z = S.epaisseur + 0.75;
        b.boite('facade', lw + 0.4, 0.16, 1.1, 0, y + he - 0.16, S.epaisseur + 0.45, BLANC);
        if ((f + Math.floor(h(38) * 2)) % 2 === 0) for (let i = 0; i <= k; i++) b.boite('facade', 0.09, he - 0.16, 0.55, -lw / 2 + (i * lw) / k, y, z, i % 3 ? BLANC : S.accent);
      }
      if (rond) for (const s of [-1, 1]) for (let k = 0; k < 9; k++) { // angles arrondis
        const a = (s * (k + 0.5) * PI) / 14, R = rond, l = (2 * R * Math.PI) / 28 + 0.03, X = s * lw / 2 + s * 0.02;
        b.repere(a, X, 0, S.epaisseur - R);
        b.quad('facade', [-l / 2, y, R], [l, 0, 0], [0, he * 0.34, 0], [0, 0, 1], S.mur, l, 1); b.quad('facade', [-l / 2, y + he * 0.84, R], [l, 0, 0], [0, he * 0.16, 0], [0, 0, 1], S.mur, l, 1);
        b.vitre(l - 0.05, he * 0.5, 0, y + he * 0.34, R - 0.08, hash(k, f, no), hash(f, s, no) > 0.4 ? 0.9 : 0);
        b.boite('facade', l + 0.1, 0.15, 0.6, 0, y + he * 0.87, R + 0.28, S.accent);
        b.repere();
      }
    }
    for (const s of [-1, 1]) { b.repere(s * PI / 2, s * (w / 2 - 0.05), 0, -p / 2 - (rond ? 1.5 : 0)); etage(b, S, p - (rond ? 3 : 0), y, he, f, { cote: s }); b.repere(); }
  }
  for (const s of [-1, 1]) { b.repere(s * PI / 2, s * (w / 2 - 0.05), 0, -p / 2); b.boite('facade', p, r, S.epaisseur, 0, 0, S.epaisseur / 2, S.mur); b.repere(); }
  couronnement(b, S, w, H, p);
  if (style === 0) {
    const hp = H - 3 + 3 + h(39) * 3, k = 3 + Math.floor(h(40) * 3);
    b.boite('facade', 3, hp - 3.6, 1.2, 0, 3.9, 0.55, BLANC, true);
    for (let i = 0; i < k; i++) b.boite('facade', 1.8 / k, hp - 4.4, 0.2, -1.1 + ((i + 0.5) * 2.2) / k, 4.3, 1.22, S.accent);
    for (const x of [-1.56, 1.56]) b.boite('neon', 0.07, hp - 4, 0.07, x, 4, 1.18, S.neon);
    b.cylindre('facade', 0.07, 3.5, 0, hp + 0.2, 0.5, BLANC, 8, 0.02);
  }
  if (style === 1) for (let i = 0; i < 3; i++) b.boite('facade', w * 0.7, 0.16, 0.1, 0, H + 0.12 + i * 0.3, 0.42, S.accent);
  if (latin) {
    azulejos(b, S, w - 0.6, r - 0.62, style === 3 || style === 7 ? 3.23 : 0.34);
    guirlandes(b, S, w, r);
    bougainvillier(b, S, -w * 0.36, r + 0.5, style === 8 ? 0.3 : 3.1, 3.4, 2.4);
    if (h(42) < 0.6) bougainvillier(b, S, w * 0.3, H - 0.2, 0.35, 3, 2.8);
    for (const s of [-1, 1]) b.boite('neon', 0.07, H - r, 0.07, s * (w / 2 - 0.12), r, S.epaisseur + 0.08, S.neon2);
  }
  if (style === 7) fronton(b, S, 0, H + 0.2);
  if (style === 8) for (const k of [0.25, 0.5, 0.75]) b.boite('neon', w * 0.94, 0.06, 0.06, 0, H + k, 0.38, k === 0.5 ? S.neon2 : S.neon);
  if (style < 3 || latin) b.boite('neon', w * 0.9, 0.06, 0.06, 0, H - 0.12, S.epaisseur + 0.08, S.neon);
  const plaque = style !== 5 && enseigne(S, b, w, H);
  return { pieces: b.fini([...S.neon, H]), enseigne: plaque || null };
}

/** Tour de l'arrière-plan : hauteur, plan, balcons et torsion varient. */
export function tour(no) {
  const h = (k) => hash(no, k, 907), n = 14 + Math.floor(h(0) * 24), he = 3.15, w = 20 + h(1) * 18, p = 15 + h(2) * 9, H = n * he, style = Math.floor(h(3) * 4);
  const mur = h(4) < 0.6 ? hsl(0.1, 0.15, 0.8 + h(5) * 0.08) : hsl(0.04 + h(6) * 0.55, 0.22, 0.68 + h(5) * 0.12), b = new Bati(), k = Math.round(w / 4.2), l = w / k;
  for (let f = 0; f < n; f++) {
    const y = f * he, retrait = style === 2 ? 1 - Math.floor((f / n) * 3) * 0.13 : 1, W = w * retrait;
    const a = style === 3 ? (f / n - 0.5) * (0.35 + h(7) * 0.4) : 0, dx = style === 1 ? Math.sin(f * (0.2 + h(8) * 0.3)) * 1.3 : 0;
    const pose = (r, x, z) => { const c = Math.cos(a), s = Math.sin(a); b.repere(a + r, x * c + z * s, 0, z * c - x * s - p / 2); };
    for (const [r, L, d] of [[0, W, p / 2], [PI / 2, p, W / 2], [-PI / 2, p, W / 2]]) {
      pose(r, r ? Math.sign(r) * d : 0, r ? 0 : d);
      const m = r ? 4 : k, q = L / m;
      for (let i = 0; i < m; i++) b.vitre(q - 0.12, he - 0.35, -L / 2 + (i + 0.5) * q, y + 0.28, 0, hash(no + f * 5, i, r), hash(i, f, no + r) > 0.52 ? 1 : 0);
      if (style === 2) for (let i = 0; i <= m; i++) b.boite('facade', 0.35, he, 0.45, -L / 2 + i * q, y, 0.1, mur);
    }
    pose(0, dx, 0);
    const av = style === 2 ? 0.25 : 1.7;
    b.boite('facade', W + av * 1.3, 0.28, p + av * 2, 0, y, 0, mur, true);
    if (style !== 2) {
      b.boite('facade', W + av * 1.25, 0.06, 0.06, 0, y + 1.25, p / 2 + av - 0.05, [0.62, 0.64, 0.64]);
      if (h(9) < 0.5) b.boite('facade', W + av * 1.25, 0.8, 0.07, 0, y + 0.28, p / 2 + av - 0.05, mur.map((c) => c * 0.86));
      else b.vitre(W + av * 1.25, 0.9, 0, y + 0.3, p / 2 + av - 0.05, -1, 0);
    }
    b.repere();
  }
  b.repere(0, 0, 0, -p / 2);
  if (style < 2) for (let i = 0; i <= k; i += 2) b.boite('facade', 0.35, H, 2, -w / 2 + i * l, 0, p / 2 + 0.8, mur);
  b.boite('facade', w * 0.5, 4 + h(10) * 5, p * 0.5, 0, H, 0, mur, true); b.boite('facade', w * 0.62, 0.4, p * 0.64, 0, H + 4 + h(10) * 5, 0, BLANC, true);
  b.boite('neon', w * 0.62, 0.12, 0.1, 0, H + 3.7 + h(10) * 5, p * 0.32, [0.3, 0.6, 1]);
  return { pieces: b.fini(), enseigne: null };
}
