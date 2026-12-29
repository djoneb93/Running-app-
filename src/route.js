// Rue à sens unique le long des immeubles, par tronçons : elle débouche d'une rue transversale, longe
// la pelouse avec ses places de stationnement, puis repart entre les immeubles.
import * as THREE from 'three';
import { chemin, cheminPente, hash, NIVEAU, rueA, rueB, DROITE, GAUCHE, VOIE } from './relief.js';
import { voiture, TYPES } from './voitures.js';

const Y = NIVEAU + 0.045, FOND = -50, L = 3; // demi-largeur des rues transversales
export const COULEURS = [0xf4efe4, 0xe98aa6, 0x35b5b0, 0xc4202c, 0xf2c230, 0x16171b, 0xb9bec4, 0x2f63b5, 0xf07a3c, 0x8fd0c2];
/** Une transversale est perpendiculaire à la promenade, comme les immeubles qui la bordent. */
const biais = (u, d) => u + cheminPente(u) * Math.max(0, -17 - d);

function trajet(n) {
  const A = rueA(n), B = rueB(n), pts = [], c = [[FOND, A - 34], [FOND, A], [VOIE, A], [VOIE, B], [FOND, B], [FOND, B + 34]];
  const R = 4.2;
  c.forEach(([d, u], i) => {
    if (!i || i === c.length - 1) return pts.push([d, u]);
    const [p, s] = [c[i - 1], c[i + 1]], a = [Math.sign(p[0] - d), Math.sign(p[1] - u)], b = [Math.sign(s[0] - d), Math.sign(s[1] - u)];
    for (let k = 0; k <= 8; k++) { const t = k / 8, q = (1 - t) ** 2, r = t * t; pts.push([d + R * (a[0] * q + b[0] * r), u + R * (a[1] * q + b[1] * r)]); }
  });
  const fin = [];
  for (let i = 1; i < pts.length; i++) { const [p, q] = [pts[i - 1], pts[i]], m = Math.max(1, Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / 2)); for (let k = 0; k < m; k++) fin.push([p[0] + ((q[0] - p[0]) * k) / m, p[1] + ((q[1] - p[1]) * k) / m]); }
  fin.push(pts.at(-1));
  const l = fin.map(([d, u]) => { const v = d < -17 ? biais(u, d) : u; return new THREE.Vector3(chemin(v) + d, Y, -v); });
  if (((n % 2) + 2) % 2) l.reverse(); // un tronçon sur deux arrive de face
  const s = [0]; for (let i = 1; i < l.length; i++) s.push(s[i - 1] + l[i].distanceTo(l[i - 1]));
  return { l, s, long: s.at(-1) };
}
function sur(t, s, out) {
  let i = 1; while (i < t.s.length - 1 && t.s[i] < s) i++;
  return out.lerpVectors(t.l[i - 1], t.l[i], Math.min(1, Math.max(0, (s - t.s[i - 1]) / (t.s[i] - t.s[i - 1]))));
}

export class Route {
  constructor(scene) { this.scene = scene; this.troncons = new Map(); this.voitures = []; this.attente = 1; this.files = []; }

  preparer(mat, uniformes, terre, conducteurs) {
    this.mat = mat;
    const m = this.bitume = new THREE.MeshStandardMaterial({ color: 0x46484b, roughness: 0.9, bumpMap: terre, bumpScale: 1.2, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniformes, { uTache: { value: terre } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aDu; varying vec2 vDu;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDu = aDu;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vDu; uniform sampler2D uTache; uniform float uNuit, uMouille;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          float t1 = texture2D(uTache, vDu / 1.3).r, t2 = texture2D(uTache, vDu / 17.).r; diffuseColor.rgb *= (.7 + 1.1 * t1 + 1.4 * t2) * (1. - .45 * uMouille);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .16 + 1.2 * t2, uMouille * .9);')
        .replace('#include <emissivemap_fragment>', `vec2 lp = vec2(vDu.x + 4.2, mod(vDu.y + 12., 24.) - 12.);
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .66, .34) * uNuit * uNuit * 1.6 / (1. + dot(lp, lp) * .1);`);
    };
    this.peintureSol = new THREE.MeshStandardMaterial({ color: 0xd8d4c8, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.modeles = Object.fromEntries(Object.keys(TYPES).map((t) => [t, voiture(t)]));
    this.halo = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, map: this.tache(), color: 0xffe2b0 });
    const types = Object.keys(TYPES);
    for (let i = 0; i < 6; i++) this.voitures.push(this.creer(types[(i * 3) % 4], COULEURS[(i * 3 + 1) % COULEURS.length], conducteurs[i % conducteurs.length]));
    this.police = this.creer('berline', 0xf4f4f2, null);
    const g = this.police.g, boite = (c, x) => { const m2 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.13, 0.24), new THREE.MeshBasicMaterial({ color: c })); m2.position.set(x, 1.52, -0.38); g.add(m2); return m2; };
    this.gyro = [boite(0xff1515, 0.3), boite(0x1840ff, -0.3)];
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.3, 1.5), new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.4 })); p.position.set(s * 0.93, 0.68, -0.1); g.add(p); }
  }

  tache() {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128;
    const x = c.getContext('2d'), im = x.createImageData(64, 128);
    for (let j = 0; j < 128; j++) for (let i = 0; i < 64; i++) { const t = 1 - j / 127, e = 0.18 + 0.75 * t, q = (i / 31.5 - 1) / e, v = Math.max(0, 1 - q * q) ** 1.5 * Math.min(1, t * 7) * (1 - t) ** 1.4; im.data.set([v * 255, v * 255, v * 255, 255], (j * 64 + i) * 4); }
    x.putImageData(im, 0, 0);
    return new THREE.CanvasTexture(c);
  }

  creer(type, couleur, conducteur) {
    const M = this.modeles[type], g = new THREE.Group(), p = this.mat.peinture.clone(); p.color.set(couleur);
    const poser = (l, parent) => { for (const [k, geo] of Object.entries(l)) { const m = new THREE.Mesh(geo, k === 'peinture' ? p : this.mat[k]); m.castShadow = true; m.receiveShadow = true; parent.add(m); } };
    poser(M.caisse, g);
    const roues = M.places.map((pos) => { const r = new THREE.Group(); r.position.set(...pos); r.rotation.order = 'YXZ'; poser(M.roue, r); g.add(r); return r; });
    if (conducteur && TYPES[type].poste) for (const [m, geo] of conducteur) { const c = new THREE.Mesh(geo, m); c.castShadow = true; c.position.set(0.38, 0.03, -0.3); g.add(c); }
    const h = new THREE.Mesh(new THREE.PlaneGeometry(5, 13).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, 0.05, TYPES[type].long / 2 + 6.4), this.halo); g.add(h);
    g.visible = false; this.scene.add(g);
    return { g, roues, h, type, r: TYPES[type].r, s: 0, v: 0, vMax: 7.5, t: null };
  }

  /** Sol, bordures et marquage d'un tronçon. */
  batir(n) {
    const A = rueA(n), B = rueB(n), g = new THREE.Group(), z0 = -A;
    const P = (d, u, y) => { const v = d < -17 ? biais(u, d) : u; return [chemin(v) + d, y, -v - z0]; };
    const maille = (quads, mat, ombre) => {
      const p = [], t = [], du = [];
      for (const q of quads) for (const k of [0, 1, 2, 0, 2, 3]) { p.push(...P(...q[k])); t.push(q[k][0] / 3, q[k][1] / 3); du.push(q[k][0], q[k][1]); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); geo.setAttribute('aDu', new THREE.Float32BufferAttribute(du, 2)); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.castShadow = ombre; g.add(m);
    };
    const rect = (d0, d1, u0, u1, y, l = []) => { // découpé pour suivre les courbes
      const a = Math.max(1, Math.ceil((d1 - d0) / 6)), b = Math.max(1, Math.ceil((u1 - u0) / 2));
      for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { const D = d0 + ((d1 - d0) * i) / a, D2 = d0 + ((d1 - d0) * (i + 1)) / a, U = u0 + ((u1 - u0) * j) / b, U2 = u0 + ((u1 - u0) * (j + 1)) / b; l.push([[D, U, y], [D2, U, y], [D2, U2, y], [D, U2, y]]); }
      return l;
    };
    const sol = rect(GAUCHE, DROITE, A - L, B + L, Y);
    for (const u of [A, B]) { rect(FOND - 3, GAUCHE, u - L, u + L, Y, sol); rect(FOND - 3, FOND + 3, u - 42, u - L, Y, sol); rect(FOND - 3, FOND + 3, u + L, u + 42, Y, sol); }
    maille(sol, this.bitume);
    const marque = rect(-10.15, -10.05, A + 6, B - 6, Y + 0.008);
    for (const u of places(n)) rect(GAUCHE + 0.1, -10.1, u - 3.15, u - 3.05, Y + 0.008, marque);
    for (const u of [A, B]) for (let i = 0; i < 6; i++) rect(-15.4, -13.4, u - L + 0.35 + i, u - L + 0.85 + i, Y + 0.008, marque); // passage piéton
    maille(marque, this.peintureSol);
    const bords = [], bordure = (d0, d1, u0, u1) => { const y = Y + 0.13; rect(d0, d1, u0, u1, y, bords); const n2 = Math.max(1, Math.ceil((u1 - u0) / 2)), m = Math.max(1, Math.ceil((d1 - d0) / 6));
      for (let j = 0; j < n2; j++) { const U = u0 + ((u1 - u0) * j) / n2, U2 = u0 + ((u1 - u0) * (j + 1)) / n2; for (const d of [d0, d1]) bords.push([[d, U, NIVEAU], [d, U2, NIVEAU], [d, U2, y], [d, U, y]]); }
      for (let j = 0; j < m; j++) { const D = d0 + ((d1 - d0) * j) / m, D2 = d0 + ((d1 - d0) * (j + 1)) / m; for (const u of [u0, u1]) bords.push([[D, u, NIVEAU], [D2, u, NIVEAU], [D2, u, y], [D, u, y]]); } };
    const b = 0.18;
    bordure(DROITE, DROITE + b, A - L - b, B + L + b); bordure(GAUCHE - b, GAUCHE, A + L, B - L); bordure(GAUCHE, DROITE, A - L - b, A - L); bordure(GAUCHE, DROITE, B + L, B + L + b);
    for (const u of [A, B]) for (const s of [-1, 1]) bordure(FOND + 3, GAUCHE, u + s * (L + b / 2) - b / 2, u + s * (L + b / 2) + b / 2);
    maille(bords, this.matBord, false);
    g.position.z = z0; this.scene.add(g);
    this.troncons.set(n, { g, t: trajet(n), A, B });
  }

  generer(u) {
    const n0 = Math.floor((u - rueB(0) - 60) / (rueA(1) - rueA(0))) + 1;
    for (let n = n0; rueA(n) - 50 < u + 900; n++) if (!this.troncons.has(n)) this.batir(n);
    for (const [n, t] of this.troncons) if (n < n0) { this.scene.remove(t.g); t.g.traverse((m) => m.geometry?.dispose()); this.troncons.delete(n); for (const v of this.toutes()) if (v.t === t.t) { v.t = null; v.g.visible = false; } }
  }
  toutes() { return this.police ? [...this.voitures, this.police] : this.voitures; }

  /** Tronçon où une voiture serait bien visible depuis la position u. */
  proche(u) { for (const [, t] of this.troncons) if (t.B > u + 25 && t.A < u + 170) return t; return null; }

  occupe(t) { return this.toutes().some((v) => v.t === t.t); }

  lancer(t, { vMax = 6 + 3 * Math.random(), voiture: v = null, musique = false } = {}) {
    v ??= this.voitures.filter((x) => !x.t).sort(() => Math.random() - 0.5)[0];
    if (!v || v.t || this.toutes().some((x) => x.t === t.t && x.s < 9)) return null;
    Object.assign(v, { t: t.t, s: 0, v: vMax * 0.7, vMax, musique }); v.g.visible = true;
    return v;
  }
  /** File de voitures : f(rang) donne les options de chacune. */
  file(t, n, f) { for (let i = 0; i < n; i++) this.files.push({ t, o: f(i) }); }

  avancer(dt, u, nuit, stable) {
    this.attente -= dt;
    const t = this.proche(u);
    if (this.files.length) { const f = this.files[0]; if (this.lancer(f.t, f.o) || !this.troncons.size) this.files.shift(); this.attente = 12; }
    else if (this.attente < 0) { this.attente = 10 + 20 * Math.random(); if (t) this.lancer(t); }
    this.halo.opacity = 0.55 * nuit * nuit;
    const p = new THREE.Vector3(), q = new THREE.Vector3();
    for (const v of this.toutes()) {
      if (!v.t) continue;
      const devant = this.toutes().filter((x) => x !== v && x.t === v.t && x.s > v.s).reduce((m, x) => Math.min(m, x.s - v.s), 1e9);
      sur(v.t, v.s, p); sur(v.t, v.s + 3, q);
      const a = Math.atan2(q.x - p.x, q.z - p.z), dir = q.clone().sub(p).normalize(), loin = sur(v.t, v.s + 9, new THREE.Vector3()).sub(q).normalize();
      const but = Math.min(v.vMax, 3.4 + 40 * Math.max(0, dir.dot(loin) - 0.88), Math.max(0, (devant - 6.5) * 0.9));
      v.v += Math.max(-6 * dt, Math.min(2.4 * dt, but - v.v)); v.s += v.v * dt;
      if (v.s > v.t.long - 4) { v.t = null; v.g.visible = false; continue; }
      v.g.position.copy(p).lerp(q, 0.5); v.g.rotation.y = a;
      const braque = Math.max(-0.5, Math.min(0.5, Math.atan2(dir.z * loin.x - dir.x * loin.z, dir.dot(loin)) * 0.8));
      v.tour = (v.tour ?? 0) + (v.v * dt) / v.r;
      v.roues.forEach((r, i) => { r.rotation.x = v.tour; r.rotation.y = i > 1 ? braque : 0; });
      v.h.visible = nuit > 0.3;
    }
    if (this.police?.t) { this.temps = (this.temps ?? 0) + dt; const f = stable ? 0.5 : 0.5 + 0.5 * Math.sin(this.temps * 9); this.gyro[0].material.color.setRGB(0.25 + 4 * f, 0.03, 0.03); this.gyro[1].material.color.setRGB(0.03, 0.08, 0.3 + 5 * (1 - f)); }
  }
}

/** Places de stationnement d'un tronçon (positions u). */
export function places(n) { const l = []; for (let u = rueA(n) + 10; u < rueB(n) - 9; u += 6.2) l.push(u); return l; }
export const occupee = (n, i) => hash(n * 31 + i, 5, 9) < 0.74;
