// Voitures des années 50 à 80, modélisées par le code. Avant vers +z, roues posées à y = 0.
import * as THREE from 'three';
import { Assemblage } from './modeles.js';

const PI = Math.PI, NOIR = 0x141518, CHROME = 0xd9dcdf;
/** Interpolation douce d'une liste de repères [z, valeur]. */
const courbe = (l) => (z) => {
  if (z <= l[0][0]) return l[0][1];
  for (let i = 1; i < l.length; i++) if (z <= l[i][0]) { const [a, va] = l[i - 1], [b, vb] = l[i], t = (z - a) / (b - a); return va + (vb - va) * t * t * (3 - 2 * t); }
  return l.at(-1)[1];
};

// capot : hauteur du dessus ; large : demi-largeur ; essieux : z des roues ; poste : ouverture de l'habitacle.
export const TYPES = {
  cabriolet: { long: 4.5, capot: [[-2.25, 0.72], [-2.1, 0.88], [-1.2, 0.92], [0.6, 0.9], [1.7, 0.82], [2.25, 0.7]], large: [[-2.25, 0.8], [-1.9, 0.9], [0, 0.92], [1.8, 0.9], [2.25, 0.76]], essieux: [-1.35, 1.38], r: 0.32, poste: [-0.95, 0.55], phares: 'rect' },
  sport: { long: 4.45, capot: [[-2.22, 0.8], [-2, 0.92], [-0.9, 0.9], [0.5, 0.8], [1.5, 0.68], [2.22, 0.56]], large: [[-2.22, 0.95], [-1.4, 1], [0, 0.94], [1.7, 0.92], [2.22, 0.78]], essieux: [-1.32, 1.3], r: 0.33, toit: { bas: [-1.35, 0.95], haut: [-0.55, 0.05], y: 1.14, l: 0.58 }, ouies: true, aileron: true, phares: 'rect' },
  berline: { long: 4.8, capot: [[-2.4, 0.84], [-2.3, 0.95], [-1.3, 0.97], [0.8, 0.96], [2.2, 0.88], [2.4, 0.76]], large: [[-2.4, 0.86], [-2, 0.91], [0, 0.93], [2, 0.91], [2.4, 0.86]], essieux: [-1.4, 1.45], r: 0.33, toit: { bas: [-1.55, 0.95], haut: [-1.0, 0.25], y: 1.42, l: 0.68 }, phares: 'rect' },
  paquebot: { long: 5.4, capot: [[-2.7, 0.78], [-2.55, 0.94], [-1.2, 0.97], [0.8, 0.98], [2.2, 0.95], [2.7, 0.89]], large: [[-2.7, 0.88], [-2, 0.97], [0, 0.98], [2.1, 0.97], [2.7, 0.88]], essieux: [-1.6, 1.62], r: 0.36, poste: [-1.15, 0.6], ailes: true, phares: 'rond' },
};

function coque(a, T, mat) {
  const h = courbe(T.capot), w = courbe(T.large), L = T.long / 2, n = Math.round(T.long / 0.045), pos = [], idx = [];
  const bas = (z) => { let y = 0.2 + 0.1 * Math.max(0, (Math.abs(z) - L + 0.5) / 0.5); for (const e of T.essieux) { const R = T.r + 0.06, q = R * R - (z - e) ** 2; if (q > 0) y = Math.max(y, T.r + Math.sqrt(q)); } return y; };
  const flanc = (y, H) => { const t = y / H; return t < 0.35 ? 0.93 + 0.07 * (t / 0.35) : t < 0.72 ? 1 : 1 - 0.09 * ((t - 0.72) / 0.28) ** 2; };
  const N = 7, K = N * 2 + 3; // flanc droit de bas en haut, dessus, flanc gauche
  for (let i = 0; i <= n; i++) {
    const z = -L + (i / n) * T.long, H = h(z), W = w(z), b = Math.min(bas(z), H - 0.04), S = [];
    for (let k = 0; k < N; k++) { const y = b + (H - b) * (k / (N - 1)) ** 0.8; S.push([W * flanc(y, H), y]); }
    const bord = [W * 0.84, H + 0.025];
    for (const [x, y] of [...S, bord, [0, H + 0.05], [-bord[0], bord[1]], ...S.reverse().map(([x, y]) => [-x, y])]) pos.push(x, y, z);
    const ouvert = T.poste && z >= T.poste[0] && z < T.poste[1];
    if (i < n) for (let k = 0; k < K - 1; k++) {
      if (ouvert && (k === N || k === N + 1)) continue;
      const A = i * K + k, B = A + K;
      idx.push(A, A + 1, B, B, A + 1, B + 1);
    }
  }
  for (const [i, s] of [[0, 1], [n, -1]]) { const c = pos.length / 3; pos.push(0, h(i ? L : -L) * 0.6, (i ? 1 : -1) * L * 1.004); for (let k = 0; k < K - 1; k++) s > 0 ? idx.push(c, i * K + k + 1, i * K + k) : idx.push(c, i * K + k, i * K + k + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); g.computeVertexNormals();
  // Sens des faces : vers l'extérieur.
  if (g.attributes.normal.getX(Math.floor(n / 2) * K + 2) < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; g.setIndex(idx); g.computeVertexNormals(); }
  a.ajouter(mat, g, 0xffffff);
}

const face = (p) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...p[0], ...p[1], ...p[2], ...p[0], ...p[2], ...p[3]], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(12), 2)); g.computeVertexNormals(); return g; };
const barre = (A, B, r) => { const a = new THREE.Vector3(...A), b = new THREE.Vector3(...B), d = b.clone().sub(a); return new THREE.CylinderGeometry(r, r, d.length(), 8).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2); };

export function roue(r) {
  const a = new Assemblage(), q = (g) => g.rotateZ(PI / 2);
  a.ajouter('mur', new THREE.TorusGeometry(r - 0.075, 0.075, 12, 32).rotateY(PI / 2).scale(1.35, 1, 1), 0x17181a);
  a.ajouter('mur', q(new THREE.CylinderGeometry(r - 0.09, r - 0.09, 0.1, 28)), 0x1f2023);
  for (const s of [-1, 1]) {
    a.ajouter('chrome', new THREE.TorusGeometry(r - 0.115, 0.012, 8, 32).rotateY(PI / 2).translate(s * 0.075, 0, 0), CHROME);
    a.ajouter('chrome', q(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 16)).translate(s * 0.075, 0, 0), CHROME);
    for (let i = 0; i < 5; i++) a.ajouter('chrome', new THREE.BoxGeometry(0.03, r - 0.14, 0.055).translate(s * 0.062, (r - 0.14) / 2 + 0.03, 0).rotateX((i * 2 * PI) / 5), CHROME);
  }
  return a.fini();
}

/** Renvoie { caisse, roue, places } ; « peinture » reçoit la couleur de chaque voiture. */
export function voiture(nom) {
  const T = TYPES[nom], a = new Assemblage(), h = courbe(T.capot), w = courbe(T.large), L = T.long / 2;
  coque(a, T, 'peinture');
  a.boite('mur', [w(0) * 1.62, 0.34, T.long * 0.9], [0, 0.36, 0], NOIR); // dessous et passages de roue
  for (const s of [-1, 1]) {
    a.boite('mur', [0.012, 0.045, (T.essieux[1] - T.essieux[0]) - T.r * 2.5], [s * w(0) * 1.003, 0.5, 0], T.ailes ? 0xe9e9e6 : NOIR); // baguette
    for (const z of [T.poste ? T.poste[1] - 0.05 : 0.7, T.poste ? T.poste[0] + 0.35 : -0.42]) a.boite('mur', [0.01, h(z) * 0.52, 0.012], [s * w(z) * 0.999, h(z) * 0.58, z], NOIR);
    a.boite('chrome', [0.03, 0.025, 0.14], [s * w(0) * 0.995, h(0) * 0.8, -0.2], CHROME);
    a.ajouter('peinture', new THREE.SphereGeometry(0.1, 12, 8).scale(1, 0.62, 0.55).translate(s * (w(0.6) + 0.06), h(0.6) + 0.1, 0.55), 0xffffff);
  }
  // Pare-chocs, calandre, plaque et feux.
  const av = h(L), ar = h(-L), pc = T.ailes ? 'chrome' : 'mur', cp = T.ailes ? CHROME : 0x1d1e21;
  for (const s of [-1, 1]) a.ajouter(pc, new THREE.CapsuleGeometry(T.ailes ? 0.075 : 0.065, w(s * L) * 1.82, 6, 12).rotateZ(PI / 2).translate(0, s > 0 ? Math.min(0.42, av * 0.72) : 0.44, s * (L + 0.02)), cp);
  a.boite('mur', [w(L) * 1.2, av * 0.2, 0.03], [0, av * 0.86, L - 0.005], NOIR).boite('mur', [0.32, 0.13, 0.02], [0, 0.5, -L - 0.1], 0xf3eee0);
  if (T.ailes) for (let i = 0; i < 9; i++) a.boite('chrome', [0.02, av * 0.2, 0.03], [(i - 4) * 0.12, av * 0.86, L + 0.012], CHROME);
  for (const s of [-1, 1]) {
    const x = s * w(L) * 0.8;
    if (T.phares === 'rond') a.ajouter('neon', new THREE.SphereGeometry(0.1, 16, 12).scale(1, 1, 0.5).translate(x, av * 0.9, L), 0xfff1d0, 2.4).ajouter('chrome', new THREE.TorusGeometry(0.105, 0.018, 8, 24).translate(x, av * 0.9, L), CHROME);
    else a.boite('neon', [0.3, av * 0.17, 0.05], [x * 0.92, av * 0.88, L - 0.01], 0xfff1d0, 2.4);
    if (T.ailes) { // ailerons et feux en fusée
      const F = new THREE.Shape(); F.moveTo(0, 0); F.lineTo(1.3, 0); F.quadraticCurveTo(0.5, 0.07, -0.08, 0.3); F.lineTo(0, 0);
      a.ajouter('peinture', new THREE.ExtrudeGeometry(F, { depth: 0.05, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }).rotateY(-PI / 2).translate(s * w(-L + 0.3) * 0.94 + 0.025, h(-L + 0.4) - 0.03, -L + 0.06), 0xffffff);
      a.ajouter('neon', new THREE.ConeGeometry(0.055, 0.2, 14).rotateX(-PI / 2).translate(s * w(-L) * 0.94, ar * 0.95, -L - 0.03), 0xff1c10, 1.8);
    } else a.boite('neon', [0.42, ar * 0.13, 0.03], [s * w(-L) * 0.68, ar * 0.84, -L], 0xff1c10, 1.6);
  }
  if (T.ouies) for (const s of [-1, 1]) for (let i = 0; i < 5; i++) a.boite('mur', [0.05, 0.022, 0.95], [s * 0.955, 0.44 + i * 0.065, -0.5], NOIR);
  if (T.aileron) { a.boite('peinture', [1.75, 0.045, 0.32], [0, 1.14, -2.02], 0xffffff); for (const s of [-1, 1]) a.boite('peinture', [0.05, 0.26, 0.24], [s * 0.72, 1.02, -2], 0xffffff); for (let i = 0; i < 5; i++) a.boite('mur', [1.1, 0.03, 0.1], [0, 0.965, -1.85 + i * 0.13], NOIR); }

  if (T.toit) {
    const { bas: [b0, b1], haut: [t0, t1], y, l } = T.toit, B = (s, z) => [s * w(z) * 0.86, h(z) + 0.02, z], H = (s, z) => [s * l, y, z];
    a.ajouter('verre', face([B(1, b1), H(1, t1), H(-1, t1), B(-1, b1)].reverse()), 0x1b2428).ajouter('verre', face([B(-1, b0), H(-1, t0), H(1, t0), B(1, b0)].reverse()), 0x1b2428);
    for (const s of [-1, 1]) {
      const f = [B(s, b0), B(s, b1), H(s, t1), H(s, t0)]; a.ajouter('verre', face(s > 0 ? f.reverse() : f), 0x1b2428);
      a.ajouter('peinture', barre(B(s, b1), H(s, t1), 0.032), 0xffffff).ajouter('peinture', barre(B(s, b0), H(s, t0), 0.05), 0xffffff);
      const m = (t0 + t1) / 2 - 0.05; a.ajouter('peinture', barre(B(s, m), H(s, m), 0.03), 0xffffff).ajouter('peinture', barre(H(s, t0), H(s, t1), 0.035), 0xffffff);
    }
    a.ajouter('peinture', new THREE.SphereGeometry(1, 24, 10, 0, 2 * PI, 0, PI / 2).scale(1, 1, 1).translate(0, 0, 0).applyMatrix4(new THREE.Matrix4().makeScale(l * 1.42, 0.05, (t1 - t0) * 0.71)).translate(0, y, (t0 + t1) / 2), 0xffffff);
    a.boite('peinture', [l * 2, 0.04, t1 - t0], [0, y + 0.005, (t0 + t1) / 2], 0xffffff);
  } else {
    const [p0, p1] = T.poste, l = w(0) * 0.84, cuir = T.ailes ? 0xf1ead8 : 0x8a2f2a, y = h(p1);
    a.boite('mur', [l * 2, 0.03, p1 - p0], [0, 0.3, (p0 + p1) / 2], 0x2a2422);
    for (const s of [-1, 1]) a.boite('mur', [0.05, y - 0.28, p1 - p0], [s * l, (y + 0.3) / 2, (p0 + p1) / 2], cuir);
    a.boite('mur', [l * 2, y - 0.3, 0.06], [0, (y + 0.3) / 2, p1], NOIR).boite('mur', [l * 2, y - 0.3, 0.06], [0, (y + 0.3) / 2, p0], cuir).boite('mur', [l * 1.9, 0.2, 0.24], [0, y - 0.08, p1 - 0.1], 0x1c1a1b);
    for (const s of [-1, 1]) { // sièges
      a.boite('mur', [0.52, 0.16, 0.52], [s * 0.38, 0.42, -0.32], cuir);
      a.m.makeRotationX(-0.2).setPosition(s * 0.38, 0.5, -0.58); a.boite('mur', [0.52, 0.56, 0.13], [0, 0.24, 0], cuir).boite('mur', [0.26, 0.16, 0.1], [0, 0.6, 0], cuir); a.m.identity();
    }
    a.m.makeRotationX(-0.45).setPosition(0.38, y - 0.02, 0.24); a.ajouter('mur', new THREE.TorusGeometry(0.17, 0.014, 8, 28), NOIR).boite('mur', [0.3, 0.03, 0.015], [0, 0, 0], NOIR); a.m.identity();
    const P = [[-l, y + 0.02, p1 + 0.12], [l, y + 0.02, p1 + 0.12], [l * 0.86, y + 0.4, p1 - 0.24], [-l * 0.86, y + 0.4, p1 - 0.24]]; // pare-brise
    a.ajouter('verre', face(P), 0x46565c);
    for (let i = 0; i < 4; i++) a.ajouter('chrome', barre(P[i], P[(i + 1) % 4], 0.017), CHROME);
    a.ajouter('mur', new THREE.CapsuleGeometry(0.11, l * 1.5, 6, 12).rotateZ(PI / 2).translate(0, h(p0) + 0.07, p0 - 0.1), T.ailes ? 0xf1ead8 : 0x2b2724); // capote repliée
  }
  const x = w(0) * 0.9;
  return { caisse: a.fini(), roue: roue(T.r), places: T.essieux.flatMap((z) => [-1, 1].map((s) => [s * x, T.r, z])) };
}

/** Voiture entière en un seul modèle, pour le stationnement. */
export function garee(nom) {
  const v = voiture(nom), a = new Assemblage();
  for (const [k, g] of Object.entries(v.caisse)) (a.lots[k] ??= []).push(g);
  for (const p of v.places) for (const [k, g] of Object.entries(v.roue)) a.lots[k].push(g.clone().translate(...p));
  return a.fini();
}
