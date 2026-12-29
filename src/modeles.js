// Modèles 3D construits par le code : hôtels Art déco, tours, palmiers, mobilier de plage.
// Chaque modèle est un objet { matériau: géométrie }, l'avant tourné vers +z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { hash } from './relief.js';

const PI = Math.PI;
const col = new THREE.Color();

/** Accumule des formes par matériau, avec couleur et luminosité nocturne par sommet. */
class Assemblage {
  constructor() { this.lots = {}; this.m = new THREE.Matrix4(); }
  ajouter(mat, g, couleur, lum = 0) {
    if (g.index) g = g.toNonIndexed();
    g.applyMatrix4(this.m);
    const n = g.attributes.position.count, c = new Float32Array(n * 3);
    col.set(couleur);
    for (let i = 0; i < n; i++) c.set([col.r, col.g, col.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.setAttribute('aLum', new THREE.BufferAttribute(new Float32Array(n).fill(lum), 1));
    (this.lots[mat] ??= []).push(g);
    return this;
  }
  boite(mat, [w, h, p], [x, y, z], couleur, lum) { return this.ajouter(mat, new THREE.BoxGeometry(w, h, p).translate(x, y, z), couleur, lum); }
  cylindre(mat, [r1, r2, h, n = 12], [x, y, z], couleur, lum) { return this.ajouter(mat, new THREE.CylinderGeometry(r1, r2, h, n).translate(x, y, z), couleur, lum); }
  vitre([w, h], [x, y, z], graine) {
    const a = hash(graine, 3), b = hash(graine, 4);
    // Certaines vitres ont des rideaux clairs, d'autres sont sombres ; un tiers s'allume le soir.
    col.setHSL(0.55, 0.18, a < 0.3 ? 0.62 : 0.3 + 0.18 * b);
    return this.ajouter('verre', new THREE.PlaneGeometry(w, h).translate(x, y, z), col.getHex(), b > 0.62 ? 0.5 + a * 0.6 : 0);
  }
  fini() { return Object.fromEntries(Object.entries(this.lots).map(([k, l]) => [k, mergeGeometries(l)])); }
}

const BLANC = 0xf3eee4;

/** Mur percé de fenêtres en retrait, avec casquettes horizontales typiques du Miami Art déco. */
function facade(a, { w, etages, y0, haut, n, mur, liseré, graine, avancee = 0.6, vide = 0 }) {
  const e = 0.28, pas = w / n, lf = pas * 0.66, hf = haut * 0.52, bas = haut * 0.26;
  for (let f = 0; f < etages; f++) {
    const y = y0 + f * haut;
    a.boite('mur', [w, bas, e], [0, y + bas / 2, e / 2], mur);
    a.boite('mur', [w, haut - bas - hf, e], [0, y + (haut + bas + hf) / 2, e / 2], mur);
    for (let i = 0; i <= n; i++) {
      const bout = i === 0 || i === n, lp = bout ? (pas - lf) / 2 : pas - lf;
      const x = i === 0 ? -w / 2 + lp / 2 : i === n ? w / 2 - lp / 2 : -w / 2 + i * pas;
      a.boite('mur', [lp, hf, e], [x, y + bas + hf / 2, e / 2], mur);
    }
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (i + 0.5) * pas;
      if (Math.abs(x) < vide / 2) continue;
      a.vitre([lf, hf], [x, y + bas + hf / 2, 0.03], graine + f * 31 + i * 7);
      a.boite('mur', [0.05, hf, 0.07], [x, y + bas + hf / 2, 0.07], BLANC);
      a.boite('mur', [lf, 0.05, 0.07], [x, y + bas + hf * 0.62, 0.07], BLANC);
      a.boite('mur', [lf + 0.16, 0.07, 0.16], [x, y + bas - 0.03, e + 0.04], BLANC);
    }
    if (avancee) a.boite('mur', [w * 0.985, 0.13, avancee], [0, y + bas + hf + 0.22, e + avancee / 2], liseré);
  }
}

export function hotel({ w = 20, etages = 3, mur, accent, style, graine }) {
  const a = new Assemblage(), haut = 3.3, rdc = 4, H = rdc + etages * haut, p = 24;
  a.boite('mur', [w - 0.06, H, p], [0, H / 2, -p / 2], mur);
  // Quatre faces : avant, puis les deux côtés que l'on voit en approchant.
  facade(a, { w, etages, y0: rdc, haut, n: Math.round(w / 2.5), mur, liseré: style === 1 ? accent : BLANC, graine, vide: style === 2 ? 0 : 3.2 });
  for (const s of [-1, 1]) {
    a.m.makeRotationY(s * PI / 2).setPosition(s * w / 2, 0, -p / 2);
    facade(a, { w: p, etages, y0: rdc, haut, n: 7, mur, liseré: BLANC, graine: graine + s * 50, avancee: 0 });
    a.boite('mur', [p, rdc, 0.28], [0, rdc / 2, 0.14], mur);
    a.m.identity();
  }
  // Rez-de-chaussée : baies vitrées sous une véranda.
  for (let i = 0, n = Math.round(w / 3.3), l = w / n; i < n; i++) {
    const x = -w / 2 + (i + 0.5) * l;
    a.vitre([l - 0.4, 3], [x, 1.75, 0.04], graine + 900 + i);
    a.boite('mur', [0.4, rdc, 0.3], [x - l / 2, rdc / 2, 0.15], BLANC);
    a.cylindre('mur', [0.16, 0.18, 3.1, 14], [x - l / 2 + 0.2, 1.75, 3], BLANC);
  }
  a.boite('mur', [w + 0.4, 0.34, 3.7], [0, 3.46, 1.7], BLANC);
  a.boite('mur', [w + 0.44, 0.13, 0.06], [0, 3.46, 3.57], accent);
  a.boite('neon', [w + 0.3, 0.05, 0.05], [0, 3.25, 3.5], accent, 3);
  a.boite('mur', [w + 0.4, 0.24, 4.2], [0, 0.12, 1.9], 0xd8cbb8);
  a.boite('mur', [3, 0.12, 0.5], [0, 0.06, 4.2], 0xd8cbb8);
  // Acrotère et décrochements.
  for (const [ww, hh] of [[w + 0.3, 0.9], [w * 0.62, 1.7], [w * 0.38, 2.4]]) a.boite('mur', [ww, hh, 0.7], [0, H + hh / 2 - 0.1, -0.02], mur);
  a.boite('mur', [w + 0.42, 0.14, 0.86], [0, H + 0.85, 0], BLANC);
  a.boite('mur', [w * 0.62 + 0.12, 0.12, 0.84], [0, H + 1.65, 0], BLANC);
  a.boite('mur', [6, 2.4, 5], [w * 0.2, H + 1.2, -14], mur);
  if (style === 0) { // pylône central cannelé, souligné de néons
    const hp = H - 3.6 + 4.6, y = 3.6 + hp / 2;
    a.boite('mur', [2.9, hp, 1.1], [0, y, 0.5], BLANC);
    for (const x of [-0.95, -0.32, 0.32, 0.95]) a.boite('mur', [0.26, hp - 0.6, 0.16], [x, y, 1.1], accent);
    a.boite('mur', [1.7, 1.2, 0.9], [0, H + 5.5, 0.5], BLANC);
    for (const x of [-1.5, 1.5]) a.boite('neon', [0.07, hp - 0.4, 0.07], [x, y, 1.08], accent, 4);
  } else if (style === 1) { // trois bandeaux de couleur et mât
    for (const k of [0, 1, 2]) a.boite('mur', [w * 0.6, 0.18, 0.12], [0, H + 0.2 + k * 0.42, 0.38], accent);
    a.boite('mur', [2.6, H - 3.6, 0.5], [0, (H + 3.6) / 2, 0.45], accent);
    a.vitre([1.5, H - 5.6], [0, (H + 3.6) / 2, 0.72], graine + 5);
    a.cylindre('mur', [0.04, 0.09, 6, 8], [0, H + 5, 0], BLANC);
    a.boite('neon', [w * 0.6, 0.06, 0.06], [0, H + 1.42, 0.42], accent, 4);
  } else { // angles arrondis façon paquebot
    for (const s of [-1, 1]) for (let f = 0; f < etages; f++) {
      const y = rdc + f * haut, x = s * (w / 2 - 0.6);
      a.cylindre('mur', [2.1, 2.1, 1.25, 28], [x, y + 0.62, -0.7], mur);
      a.cylindre('verre', [1.9, 1.9, 1.5, 28], [x, y + 2, -0.7], 0x55656c, hash(f, s, graine) > 0.5 ? 0.7 : 0);
      a.cylindre('mur', [2.5, 2.5, 0.16, 28], [x, y + 2.8, -0.7], accent);
      a.cylindre('mur', [2.1, 2.1, 0.5, 28], [x, y + 3.08, -0.7], mur);
    }
    for (const x of [-1.6, 0, 1.6]) a.boite('mur', [0.28, 5.2, 1.6], [x, H + 1.8, 0.4], accent);
  }
  return a.fini();
}

/** Tour d'habitation : dalles, garde-corps en verre, baies toute hauteur. */
export function tour({ w = 30, p = 20, etages = 22, mur = 0xefece5, courbe = 0, graine }) {
  const a = new Assemblage(), h = 3.15, H = etages * h, n = Math.round(w / 4.2), l = w / n, b = 1.9;
  a.boite('mur', [w - 3, H, p - 4], [0, H / 2, -p / 2], 0xd9d5cc);
  for (let f = 0; f < etages; f++) {
    const y = f * h, dec = courbe * Math.sin(f * 0.33);
    a.boite('mur', [w + 0.6, 0.24, b * 2 + p], [dec, y + h, -p / 2], mur);
    for (const [cote, larg, nb] of [[0, w, n], [1, p, 4], [-1, p, 4]]) {
      if (cote) a.m.makeRotationY(cote * PI / 2).setPosition(cote * (w / 2 - 1.4), 0, -p / 2); else a.m.identity();
      const ll = larg / nb;
      for (let i = 0; i < nb; i++) a.vitre([ll - 0.12, h - 0.3], [-larg / 2 + (i + 0.5) * ll, y + h / 2 + 0.05, cote ? 0.02 : 0.05], graine + f * 17 + i * 5 + cote * 300);
      a.m.identity();
    }
    a.ajouter('verre', new THREE.PlaneGeometry(w + 0.4, 1.05).translate(dec, y + 0.68, b - 0.03), 0x9fb6bb, 0);
    a.boite('mur', [w + 0.5, 0.05, 0.06], [dec, y + 1.22, b - 0.03], 0xc9cdcd);
  }
  for (let i = 0; i <= n; i += 2) a.boite('mur', [0.3, H, b + 0.4], [-w / 2 + i * l, H / 2, b / 2 - 0.2], mur);
  a.boite('mur', [w * 0.5, 5, p * 0.5], [0, H + 2.5, -p / 2], mur);
  a.boite('mur', [w * 0.56, 0.4, p * 0.6], [0, H + 5, -p / 2], BLANC);
  return a.fini();
}

/** Une palme : nervure arquée et folioles pendantes, en vraie géométrie. */
function palme(pos, nor, cou, base, az, montee, L, nb, larg, teinte) {
  const cs = Math.cos(az), sn = Math.sin(az), chute = 1.5 + (1 - montee) * 0.5;
  const pt = (t, v) => {
    const a = montee * 1.25 - t * chute, r = L * t * (0.55 + 0.45 * Math.cos(a * 0.9)), y = L * (montee * 0.95 * t - 0.72 * t * t);
    return v.set(base.x + cs * r, base.y + y, base.z + sn * r);
  };
  const p = new THREE.Vector3(), q = new THREE.Vector3(), T = new THREE.Vector3(), S = new THREE.Vector3(-sn, 0, cs), N = new THREE.Vector3(), D = new THREE.Vector3(), b = new THREE.Vector3();
  const tri = (A, B, C, n, c1, c2) => {
    for (const [v, c] of [[A, c1], [B, c1], [C, c2]]) { pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); cou.push(c.r, c.g, c.b); }
  };
  const c1 = new THREE.Color(), c2 = new THREE.Color(), nerv = new THREE.Color(0x8a8f3c);
  for (let i = 0; i < 10; i++) { // nervure
    pt(i / 10, p); pt((i + 1) / 10, q);
    const e = 0.05 * (1 - i / 11), A = p.clone().addScaledVector(S, e), B = p.clone().addScaledVector(S, -e);
    N.set(0, 1, 0); tri(A, B, q, N, nerv, nerv);
  }
  for (let i = 0; i < nb; i++) {
    const t = 0.13 + 0.87 * (i / nb);
    pt(t, p); pt(Math.min(1, t + 0.03), q);
    T.subVectors(q, p).normalize();
    N.crossVectors(S, T); if (N.y < 0) N.negate();
    const lf = L * 0.25 * Math.sin(PI * Math.min(1, 0.16 + t * 0.8)) ** 0.7;
    for (const s of [-1, 1]) {
      const al = hash(i, s, az * 10);
      D.copy(T).multiplyScalar(0.55 + t * 0.6).addScaledVector(S, s).addScaledVector(N, 0.12).normalize();
      D.y -= 0.42 + 0.35 * al + 0.3 * (1 - montee); D.normalize();
      b.copy(p).addScaledVector(D, lf * (0.85 + 0.3 * al));
      const m = p.clone().addScaledVector(D, lf * 0.45); m.y += lf * 0.1;
      const A = p.clone().addScaledVector(T, larg * 0.35), B = p.clone().addScaledVector(T, -larg * 0.35), C = m.clone().addScaledVector(T, larg), E = m.addScaledVector(T, -larg);
      const n = N.clone().addScaledVector(S, s * 0.55).normalize();
      if (n.y < 0.15) n.y = 0.15;
      c1.setHSL(0.235 - teinte * 0.1 + al * 0.025, 0.55, 0.19 + al * 0.06); c2.setHSL(0.2 - teinte * 0.09, 0.55, 0.29 + al * 0.05);
      tri(A, B, C, n, c1, c1); tri(B, E, C, n, c1, c1); tri(C, E, b, n, c1, c2);
    }
  }
}

/** Cocotier (penché, tronc annelé) ou palmier royal (droit, tronc gris lisse). */
export function palmier({ h, penche, royal = false, graine, detail = 1 }) {
  const N = detail === 1 ? 26 : 7, K = detail === 1 ? 10 : 5, pos = [], uv = [], cou = [], idx = [], c = new THREE.Color();
  const axe = (t) => [penche * t * t, h * t];
  for (let i = 0; i <= N; i++) {
    const t = i / N, [x, y] = axe(t);
    let r = royal ? 0.2 + 0.05 * Math.sin(t * PI) + 0.08 * Math.max(0, 1 - t * 9) : 0.13 + 0.05 * (1 - t) + 0.16 * Math.max(0, 1 - t * 8) ** 2;
    if (!royal && detail === 1) r *= 1 + 0.045 * (i % 2);
    for (let k = 0; k <= K; k++) {
      const a = (k / K) * 2 * PI;
      pos.push(x + Math.cos(a) * r, y - 0.15, Math.sin(a) * r);
      uv.push(k / K, y * 0.5);
      if (royal && t > 0.86) c.set(0x6f8f3e); else c.set(royal ? 0xb7b1a6 : 0x9c8b74).multiplyScalar(0.8 + 0.2 * (i % 2) + 0.15 * hash(i, k));
      cou.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) { const a = i * (K + 1) + k, b = a + K + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const tronc = new THREE.BufferGeometry();
  tronc.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  tronc.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  tronc.setAttribute('color', new THREE.Float32BufferAttribute(cou, 3));
  tronc.setIndex(idx);
  tronc.computeVertexNormals();

  const fp = [], fn = [], fc = [], [bx, by] = axe(1), M = royal ? 17 : 23;
  for (let i = 0; i < M; i++) {
    const t = i / M, montee = 1 - t * 1.25 + 0.1 * hash(i, graine), L = (royal ? 3.3 : 3.9) * (0.85 + 0.25 * hash(graine, i));
    palme(fp, fn, fc, { x: bx, y: by - 0.12, z: 0 }, i * 2.39996 + graine, montee, L, detail === 1 ? 44 : 15, detail === 1 ? 0.034 : 0.1, Math.max(0, t - 0.8) * 4);
  }
  const feuilles = new THREE.BufferGeometry();
  feuilles.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
  feuilles.setAttribute('normal', new THREE.Float32BufferAttribute(fn, 3));
  feuilles.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3));
  const out = { tronc, palmes: feuilles };
  if (!royal && detail === 1) {
    const a = new Assemblage();
    for (let i = 0; i < 6; i++) a.ajouter('mur', new THREE.SphereGeometry(0.13, 10, 8).scale(1, 1.2, 1).translate(bx + Math.cos(i * 1.1) * 0.25, by - 0.32 - 0.1 * (i % 2), Math.sin(i * 1.1) * 0.25), i % 3 ? 0x7c8a35 : 0xa07c3c);
    Object.assign(out, a.fini());
  }
  return out;
}

/** Massif de feuilles : haie taillée (cube) ou raisinier de bord de mer (boule). */
export function massif({ taille: [w, h, p], cube, nb, feuille, teinte, graine }) {
  const pos = [], nor = [], cou = [], c = new THREE.Color(), v = new THREE.Vector3(), n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let i = 0; i < nb; i++) {
    const r = (k) => hash(i, k, graine) * 2 - 1;
    v.set(r(1), r(2), r(3));
    if (cube) { const m = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)); v.divideScalar(m); n.copy(v).multiply(new THREE.Vector3(Math.abs(v.x) > 0.99 ? 1 : 0.15, Math.abs(v.y) > 0.99 ? 1 : 0.15, Math.abs(v.z) > 0.99 ? 1 : 0.15)); }
    else { v.normalize(); n.copy(v); v.multiplyScalar(0.62 + 0.38 * hash(i, 4, graine) + 0.14 * Math.sin(v.x * 5 + graine) * Math.cos(v.z * 4)); }
    const fond = v.length();
    v.set(v.x * w / 2, (v.y * 0.5 + 0.5) * h, v.z * p / 2);
    n.normalize(); n.y += 0.35; n.normalize();
    a.set(r(5), r(6), r(7)).normalize(); b.crossVectors(a, n).normalize(); a.addScaledVector(n, 0.5).normalize();
    const s = feuille * (0.7 + 0.6 * hash(i, 8, graine));
    c.setHSL(teinte + 0.03 * r(9), 0.45, (0.13 + 0.12 * hash(i, 10, graine)) * (0.55 + 0.5 * Math.min(1, fond)) * (0.6 + 0.4 * v.y / h));
    const P = [v.clone().addScaledVector(a, -s), v.clone().addScaledVector(b, s * 0.55), v.clone().addScaledVector(a, s), v.clone().addScaledVector(b, -s * 0.55)];
    for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(P[k].x, P[k].y, P[k].z); nor.push(n.x, n.y, n.z); cou.push(c.r, c.g, c.b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cou, 3));
  return { palmes: g };
}

/** Poste de sauveteurs coloré, sur pilotis. */
export function sauveteurs({ mur, accent, toit }) {
  const a = new Assemblage(), W = 3.6, y = 1.7;
  for (const x of [-1.5, 1.5]) for (const z of [-1.4, 1.4]) { a.cylindre('mur', [0.13, 0.13, 2.4, 10], [x, 0.6, z], 0xcabfa8); a.boite('mur', [0.1, 1, 0.1], [x * 1.25, y + 0.6, z * 1.32], BLANC); }
  a.boite('mur', [W + 1, 0.18, 4.4], [0, y, 0], 0xcdbb9b);
  a.boite('mur', [W - 0.9, 2.3, 2.5], [0, y + 1.25, -0.3], mur);
  for (let i = 0; i < 6; i++) a.boite('mur', [W - 0.84, 0.17, 2.56], [0, y + 0.35 + i * 0.37, -0.3], i % 2 ? accent : BLANC);
  a.vitre([1.8, 0.95], [0, y + 1.55, 1.0], 3).boite('mur', [2, 0.08, 0.12], [0, y + 1.05, 1.02], BLANC).boite('mur', [2, 0.08, 0.12], [0, y + 2.05, 1.02], BLANC);
  a.m.makeRotationX(0.1); a.boite('mur', [W + 0.6, 0.16, 4.2], [0, y + 2.6, 0], toit); a.m.identity();
  for (const z of [-2.1, 2.1]) for (const h of [0.6, 1.05]) a.boite('mur', [W + 0.9, 0.07, 0.07], [0, y + h, z], accent);
  a.m.makeRotationZ(-0.42); a.boite('mur', [4.4, 0.1, 1.1], [3.4, 2.35, 0], 0xcdbb9b); a.m.identity();
  a.cylindre('mur', [0.03, 0.04, 2.4, 8], [-1.6, y + 3.6, 0], BLANC).boite('mur', [0.02, 0.5, 0.8], [-1.6, y + 4.5, 0.42], 0xd83a2e);
  return a.fini();
}

export function parasol({ c1, c2 }) {
  const a = new Assemblage();
  a.cylindre('mur', [0.025, 0.03, 2.3, 8], [0, 1.1, 0], BLANC);
  for (let i = 0; i < 8; i++) a.ajouter('mur', new THREE.ConeGeometry(1.35, 0.5, 2, 1, true, i * PI / 4, PI / 4).translate(0, 2.2, 0), i % 2 ? c1 : c2)
    .ajouter('mur', new THREE.CylinderGeometry(1.35, 1.35, 0.16, 2, 1, true, i * PI / 4, PI / 4).translate(0, 1.88, 0), i % 2 ? c1 : c2);
  for (const x of [-0.85, 0.85]) {
    for (let k = 0; k < 7; k++) a.boite('mur', [0.6, 0.035, 0.15], [x, 0.36, 0.95 - k * 0.19], c1 === 0xffffff ? c2 : BLANC);
    a.m.makeRotationX(0.75).setPosition(x, 0.36, -0.32);
    a.boite('mur', [0.6, 0.04, 0.78], [0, 0, -0.38], c1 === 0xffffff ? c2 : BLANC); a.m.identity();
    for (const s of [-0.28, 0.28]) { a.boite('mur', [0.05, 0.06, 1.5], [x + s, 0.32, 0.33], 0xb99a6b); for (const z of [-0.3, 0.95]) a.boite('mur', [0.05, 0.34, 0.05], [x + s, 0.16, z], 0xb99a6b); }
  }
  return a.fini();
}

export function lampadaire() {
  const a = new Assemblage(), v = 0x3f5a55;
  a.cylindre('mur', [0.16, 0.22, 0.6, 16], [0, 0.3, 0], v).cylindre('mur', [0.06, 0.1, 4.6, 14], [0, 2.6, 0], v).cylindre('mur', [0.14, 0.09, 0.12, 14], [0, 4.92, 0], v);
  a.ajouter('neon', new THREE.SphereGeometry(0.24, 20, 14).translate(0, 5.18, 0), 0xfff0d2, 3.2);
  a.cylindre('mur', [0.05, 0.15, 0.1, 14], [0, 5.44, 0], v);
  return a.fini();
}

export function banc() {
  const a = new Assemblage(), bois = 0x9c7248, m = 0x46504e;
  for (let i = 0; i < 4; i++) a.boite('mur', [1.8, 0.035, 0.095], [0, 0.45, 0.18 - i * 0.11], bois);
  for (let i = 0; i < 3; i++) a.boite('mur', [1.8, 0.095, 0.035], [0, 0.6 + i * 0.12, -0.24 - i * 0.03], bois);
  for (const x of [-0.75, 0.75]) a.boite('mur', [0.05, 0.45, 0.05], [x, 0.22, 0.17], m).boite('mur', [0.05, 0.92, 0.05], [x, 0.46, -0.26], m).boite('mur', [0.05, 0.05, 0.5], [x, 0.41, -0.03], m);
  return a.fini();
}

export function corbeille() {
  const a = new Assemblage();
  return a.cylindre('mur', [0.27, 0.25, 0.85, 18], [0, 0.43, 0], 0x3d7f86).cylindre('mur', [0.3, 0.3, 0.07, 18], [0, 0.89, 0], BLANC).fini();
}

export function voilier() {
  const a = new Assemblage();
  a.ajouter('mur', new THREE.SphereGeometry(1, 16, 8, 0, 2 * PI, PI / 2, PI / 2).scale(5, 1.3, 1.4).translate(0, 0.9, 0), 0xf4f4f2);
  a.cylindre('mur', [0.05, 0.08, 13, 6], [0.4, 7, 0], 0xd0d0d0);
  const voile = (p) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2)); g.computeVertexNormals(); return g; };
  a.ajouter('mur', voile([0.2, 2, 0, 0.2, 13, 0, -4.4, 2, 0.5]), 0xfbfaf5).ajouter('mur', voile([4.6, 1.2, 0, 0.6, 11.5, 0, 0.7, 1.7, 0.6]), 0xfbfaf5);
  return a.fini();
}
