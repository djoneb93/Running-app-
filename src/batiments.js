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
  fini() {
    const out = {};
    for (const [nom, L] of Object.entries(this.lots)) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(L.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(L.n, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(L.c, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(L.t, 2));
      g.setAttribute('aV', new THREE.Float32BufferAttribute(L.v, 4));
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
  } else { // attique vitré en retrait
    b.boite('facade', w + 0.4, 0.5, 0.6, 0, H, 0, BLANC, true); b.boite('facade', w * 0.7, 3.2, p * 0.5, 0, H, -p * 0.4, S.mur2, true);
    for (let i = 0; i < 6; i++) b.vitre(w * 0.105, 2.5, -w * 0.29 + i * w * 0.116, H + 0.3, -p * 0.15 + 0.03, hash(i, S.no), 0.8);
    b.boite('facade', w * 0.78, 0.25, p * 0.58, 0, H + 3.2, -p * 0.38, BLANC, true);
  }
  b.boite('facade', 3.5, 2.2, 3.5, w * (0.25 - S.graine * 0.5), H, -p * 0.7, BETON, true);
  for (let i = 0; i < 3; i++) b.boite('facade', 1.2, 1, 1.2, w * (0.35 - i * 0.2), H, -p * 0.55, [0.6, 0.6, 0.6], true);
}

const NOMS = 'Corallo Azurela Solenza Palmyre Maravel Lunamar Ondina Belmira Costanera Tamarillo Caracola Nacarine Siroco Bahiana Miramonde Ventura-Sol Florabel Perlamar Oceanella Playalinda Cielomar Mandalune Tropicalia Rosamare Zephyrine Calypsa Dorabella Marisela Estrellina Portofina Sableza Lagunette'.split(' ');

function enseigne(S, b, w, H) {
  const nom = NOMS[((S.no % NOMS.length) + NOMS.length) % NOMS.length].toUpperCase(), vertical = S.style === 0 || S.style === 3;
  const c = document.createElement('canvas'), x = c.getContext('2d');
  const L = nom.length;
  c.width = vertical ? 96 : 64 * L; c.height = vertical ? 88 * L : 112;
  x.font = `${S.graine > 0.5 ? '700' : 'italic 700'} 78px ${S.graine > 0.5 ? '"Avenir Next Condensed","Arial Narrow",sans-serif' : 'Georgia,serif'}`;
  x.textAlign = 'center'; x.textBaseline = 'middle';
  const trace = (t, X, Y) => {
    tmp.setRGB(...S.neon); x.strokeStyle = `#${tmp.getHexString()}`; x.shadowColor = x.strokeStyle; x.shadowBlur = 14; x.lineWidth = 5; x.strokeText(t, X, Y);
    x.shadowBlur = 0; x.fillStyle = '#fff'; x.fillText(t, X, Y);
  };
  if (vertical) [...nom].forEach((l, i) => trace(l, 48, 44 + i * 88)); else trace(nom, c.width / 2, 58);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const haut = vertical ? Math.min(H - 4.5, L * 0.85) : 1.25, larg = (haut * c.width) / c.height;
  if (vertical) { // drapeau perpendiculaire à la façade, lisible en arrivant
    const X = w * 0.5 - 1.1, y = H - haut - 0.2;
    b.boite('facade', 0.28, haut + 0.5, larg + 0.35, X, y - 0.25, 1.3, S.accent2, true);
    return { texture: t, plans: [{ w: larg, h: haut, x: X + 0.16, y: y + haut / 2, z: 1.3, r: PI / 2 }, { w: larg, h: haut, x: X - 0.16, y: y + haut / 2, z: 1.3, r: -PI / 2 }] };
  }
  return { texture: t, plans: [{ w: larg, h: haut, x: 0, y: 4.75, z: 1.2, r: 0 }] };
}

/** Hôtel ou petit immeuble de front de mer. w = largeur de la parcelle. */
export function immeuble(no, w) {
  const h = (k) => hash(no, k, 311), choix = (k, l) => l[Math.floor(h(k) * l.length)];
  const style = ((no * 3 + Math.floor(h(0) * 2)) % 7 + 7) % 7; // 0 pylône, 1 bandeaux, 2 paquebot, 3 méditerranéen, 4 brise-soleil, 5 verre, 6 balcons
  const teinte = choix(1, [0.97, 0.03, 0.07, 0.11, 0.13, 0.42, 0.47, 0.52, 0.56, 0.74, 0.9]) + (h(2) - 0.5) * 0.03, pale = h(3) < 0.35;
  const S = {
    no, style, graine: h(4),
    mur: style === 3 ? hsl(0.08 + h(2) * 0.05, 0.5, 0.72 + h(3) * 0.12) : pale ? hsl(teinte, 0.14, 0.86) : hsl(teinte, 0.38 + h(5) * 0.3, 0.72 + h(6) * 0.1),
    accent: hsl(teinte + choix(7, [0.5, 0.42, 0.08, 0.58, 0]), 0.5 + h(8) * 0.25, 0.42 + h(9) * 0.18),
    neon: choix(10, [[1, 0.12, 0.42], [0.1, 0.75, 1], [0.2, 1, 0.7], [1, 0.45, 0.08], [0.65, 0.25, 1]]),
    pas: 2.1 + h(11) * 1.5, largeur: 0.5 + h(12) * 0.32, hauteur: 0.46 + h(13) * 0.16, allege: 0.2 + h(14) * 0.08, epaisseur: 0.24 + h(15) * 0.14,
    croisillons: Math.floor(h(16) * 3), casquette: [1, 1, 0, 0, 0, 0, 0][style] || (h(17) < 0.3 ? 2 : 0), avancee: 0.45 + h(18) * 0.5,
    volets: style === 3 && h(19) < 0.7, balcon: style === 6 ? 1 : style === 3 ? 2 : 0, gardeCorps: Math.floor(h(20) * 3),
    damier: h(21) < 0.25, travee: 2.9 + h(22) * 1.4, entree: style === 3 ? 1 : style === 2 ? 0 : Math.floor(h(23) * 3), terrasse: h(24) < 0.75,
    toit: [0, 0, 2, 1, 3, 3, 2][style], gradins: 2 + Math.floor(h(25) * 3), retrait: 0.5 + h(26) * 0.25,
  };
  S.mur2 = h(27) < 0.5 ? BLANC : S.mur.map((c) => c * 0.8);
  S.accent2 = S.accent.map((c) => c * 0.5);
  S.lisere = h(28) < 0.6 ? S.accent : BLANC;
  S.menuiserie = h(29) < 0.6 ? BLANC : [0.05, 0.055, 0.06];
  const n = { 0: 2, 1: 3, 2: 2, 3: 2, 4: 5, 5: 7, 6: 5 }[style] + Math.floor(h(30) * (style > 3 ? 6 : 4)), he = 3.05 + h(31) * 0.45, r = 4 + h(32) * 0.6, H = r + n * he, p = 17 + h(33) * 9;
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
  if (style < 3) b.boite('neon', w * 0.9, 0.06, 0.06, 0, H - 0.12, S.epaisseur + 0.08, S.neon);
  const plaque = style !== 5 && enseigne(S, b, w, H);
  return { pieces: b.fini(), enseigne: plaque || null };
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
