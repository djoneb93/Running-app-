// Ce qui arrive pendant la balade : avions, hélicoptère, dauphins, pélicans, feu d'artifice, défilé, course-poursuite.
import * as THREE from 'three';
import { Assemblage } from './modeles.js';
import { chemin } from './relief.js';
import { COULEURS } from './route.js';

const PI = Math.PI, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), alea = (a, b) => a + Math.random() * (b - a);
const MESSAGES = ['¡BIENVENIDOS A LA PLAYA!', '¡VAMOS, NO PARES!', 'FIESTA ESTA NOCHE · OCEAN DRIVE'];
const aile = (p, e) => new THREE.ExtrudeGeometry(new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y))), { depth: e, bevelEnabled: true, bevelSize: e * 0.4, bevelThickness: e * 0.4, bevelSegments: 2 }).rotateX(PI / 2);

function avionnette() {
  const a = new Assemblage(), j = 0xffc928, r = 0xd8342c;
  a.ajouter('mur', new THREE.SphereGeometry(1, 24, 14).scale(0.55, 0.65, 3.4).translate(0, 0, -0.6), j).ajouter('mur', new THREE.CylinderGeometry(0.42, 0.55, 0.9, 20).rotateX(PI / 2).translate(0, 0, 2.3), r);
  a.boite('mur', [10.6, 0.14, 1.5], [0, 0.85, 0.7], j).boite('mur', [10.7, 0.15, 0.3], [0, 0.85, 1.4], r).boite('mur', [3.4, 0.08, 0.9], [0, 0.15, -3.6], j).boite('mur', [0.08, 1.3, 1], [0, 0.75, -3.7], r);
  a.ajouter('verre', new THREE.SphereGeometry(0.5, 16, 10).scale(1, 0.9, 1.7).translate(0, 0.42, 0.8), 0x46565c);
  for (const s of [-1, 1]) { a.m.makeRotationZ(s * 0.95).setPosition(s * 1.3, 0.35, 0.8); a.boite('mur', [0.06, 2.1, 0.1], [0, 0, 0], r); a.m.identity(); a.boite('mur', [0.08, 0.7, 0.1], [s * 0.75, -0.75, 1.2], NOIR).ajouter('mur', new THREE.CylinderGeometry(0.28, 0.28, 0.14, 16).rotateZ(PI / 2).translate(s * 0.8, -1.05, 1.2), NOIR); }
  return a.fini();
}
const NOIR = 0x1b1c20;
function airliner() {
  const a = new Assemblage(), b = 0xf5f5f2, c = 0xef4f86, t = 0x18a5a5;
  a.ajouter('mur', new THREE.CapsuleGeometry(1.95, 27, 12, 28).rotateX(PI / 2), b).ajouter('mur', new THREE.ConeGeometry(1.8, 9, 24).rotateX(-PI / 2).translate(0, 0.45, -18), b);
  for (const s of [-1, 1]) {
    a.boite('mur', [0.05, 0.32, 25], [s * 1.93, 0.45, 0], 0x23323c).boite('mur', [0.05, 0.5, 27], [s * 1.9, -0.35, 0], t);
    const A = aile([[0, 5], [0, -2], [s * 16, -6.5], [s * 16, -4.6]], 0.3).scale(1, 1, 1).rotateY(0); a.ajouter('mur', A.applyMatrix4(new THREE.Matrix4().makeRotationZ(s * 0.09)).translate(s * 1, -1, 0), 0xdfe2e4);
    a.ajouter('mur', aile([[0, 0], [0, -3], [s * 6, -4.6], [s * 6, -3]], 0.18).translate(0, 0.9, -17), 0xdfe2e4);
    a.ajouter('mur', new THREE.CylinderGeometry(1.05, 0.85, 3.6, 24).rotateX(PI / 2).translate(s * 5.6, -2, 3.4), t).ajouter('mur', new THREE.CylinderGeometry(0.85, 0.85, 0.1, 24).rotateX(PI / 2).translate(s * 5.6, -2, 5.2), NOIR);
    a.ajouter('neon', new THREE.SphereGeometry(0.35, 10, 8).translate(s * 16.8, 0.5, -5.4), s > 0 ? 0x20ff50 : 0xff2020, 4);
  }
  const F = aile([[0, 0], [5.4, 0], [1.6, 6.6], [-0.6, 6.6]], 0.3).rotateX(-PI / 2).rotateY(-PI / 2).translate(0.15, 1.6, -20.5); a.ajouter('mur', F, c);
  return a.ajouter('neon', new THREE.SphereGeometry(0.5, 10, 8).translate(0, -2, 6), 0xffffff, 6).fini();
}
function helicoptere() {
  const a = new Assemblage(), r = 0x18a5a5, b = 0xf4f1e8;
  a.ajouter('mur', new THREE.SphereGeometry(1, 28, 18).scale(1.05, 1.15, 1.9), b).ajouter('verre', new THREE.SphereGeometry(1, 28, 14, 0, 2 * PI, 0.6, 1.25).scale(1.07, 1.12, 1.5).translate(0, 0.06, 0.48), 0x2c3a40);
  a.ajouter('mur', new THREE.CylinderGeometry(0.42, 0.14, 5.2, 16).rotateX(PI / 2).translate(0, 0.35, -3.9), r).boite('mur', [0.1, 1.7, 0.7], [0, 0.95, -6.4], r).boite('mur', [1.6, 0.06, 0.4], [0, 0.35, -5.7], r).cylindre('mur', [0.1, 0.14, 0.7, 12], [0, 1.4, 0], NOIR).boite('mur', [0.9, 0.5, 1.5], [0, 1.1, -0.5], r);
  for (const s of [-1, 1]) { a.boite('mur', [0.07, 0.07, 3.2], [s * 0.95, -1.75, 0.1], NOIR); for (const z of [-0.7, 0.8]) a.boite('mur', [0.06, 0.8, 0.06], [s * 0.85, -1.35, z], NOIR); }
  return a.ajouter('neon', new THREE.SphereGeometry(0.12, 10, 8).translate(0, -1.2, 0), 0xff2020, 5).fini();
}
function dauphin() {
  const a = new Assemblage(), n = 28, m = 14, pos = [], idx = [], c = 0x8fa3ae;
  for (let i = 0; i <= n; i++) { const t = i / n, z = 1.25 - 2.5 * t, r = Math.max(t < 0.12 ? 0.035 + 0.25 * t : 0.025, 0.3 * Math.sin(PI * Math.max(0, (t - 0.07) / 0.93) ** 0.72) ** 0.72), y = -0.55 * (t - 0.42) ** 2 * 2; for (let k = 0; k < m; k++) { const q = (k / m) * 2 * PI; pos.push(Math.cos(q) * r * 0.86, y + Math.sin(q) * r, z); } }
  for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) { const A = i * m + k, B = i * m + ((k + 1) % m); idx.push(A, B, A + m, B, B + m, A + m); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); g.computeVertexNormals();
  a.ajouter('verni', g, c);
  a.ajouter('verni', aile([[0, 0], [0.42, 0], [-0.1, 0.36], [-0.12, 0.3]], 0.03).rotateX(-PI / 2).rotateY(-PI / 2).translate(0.02, 0.26, -0.2), c);
  for (const s of [-1, 1]) a.ajouter('verni', aile([[0, 0.1], [0, -0.16], [s * 0.42, -0.34]], 0.03).translate(s * 0.18, -0.16, 0.42), c).ajouter('verni', aile([[0, 0.12], [0, -0.06], [s * 0.4, -0.22]], 0.03).translate(0, -0.42, -1.2), c);
  return a.fini();
}

/** Gerbe d'étincelles, calculée sur la carte graphique. */
function gerbe(trainee = 9) {
  const N = 260, n = N * trainee, d = new Float32Array(n * 3), k = new Float32Array(n), q = new Float32Array(n);
  for (let i = 0; i < N; i++) {
    const y = 2 * Math.random() - 1, a = 2 * PI * Math.random(), r = Math.sqrt(1 - y * y), v = 0.62 + 0.38 * Math.sqrt(Math.random()), al = Math.random();
    for (let j = 0; j < trainee; j++) { const o = i * trainee + j; d.set([Math.cos(a) * r * v, y * v, Math.sin(a) * r * v], o * 3); k[o] = al; q[o] = j / trainee; } // chaque étincelle laisse une traînée
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(d, 3)); g.setAttribute('al', new THREE.BufferAttribute(k, 1)); g.setAttribute('tr', new THREE.BufferAttribute(q, 1));
  const u = { uV: { value: 9 }, uR: { value: 30 }, uC: { value: new THREE.Color() }, uC2: { value: new THREE.Color() }, uH: { value: 1 }, uF: { value: 1 } };
  const p = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: u,
    vertexShader: `attribute float al, tr; uniform float uV, uR, uH; varying float a, m;
      void main(){ float T = max(0., uV - tr * (.1 + .3 * smoothstep(.1, 1.2, uV))); vec3 p = position * uR * (1. - exp(-T * 1.7)); p.y -= 2.2 * T * T; vec4 q = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * q;
        a = smoothstep(0., .06, uV) * pow(max(0., 1. - uV / (2.2 + al * 1.2)), 1.3) * (uV > 1.5 ? .5 + .5 * sin(uV * 38. + al * 60.) : 1.) * pow(1. - tr, 1.6); m = al; gl_PointSize = max(2., uH * (.6 + .4 * al) * (1. - .55 * tr) / -q.z); }`,
    fragmentShader: 'uniform vec3 uC, uC2; uniform float uF; varying float a, m; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(mix(uC, uC2, step(.62, m)) * uF + vec3(.8) * smoothstep(.5, 0., r), a * smoothstep(1., .1, r)); }',
  }));
  p.frustumCulled = false; p.visible = false;
  return { p, u, t: 99 };
}

export class Evenements {
  constructor(monde) { this.monde = monde; this.attente = 22; this.dernier = ''; this.t = 0; }

  preparer() {
    const { mat, scene } = this.monde; this.g = {};
    const groupe = (nom, pieces) => { const g = this.g[nom] = new THREE.Group(); for (const [k, geo] of Object.entries(pieces)) g.add(new THREE.Mesh(geo, mat[k])); g.visible = false; scene.add(g); return g; };
    const flou = (r, nb) => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.translate(64, 64); x.fillStyle = 'rgba(30,32,36,.16)'; x.beginPath(); x.arc(0, 0, 63, 0, 7); x.fill(); x.fillStyle = 'rgba(20,22,26,.6)'; for (let i = 0; i < nb; i++) { x.rotate((2 * PI) / nb); x.fillRect(0, -2.5, 63, 5); } return new THREE.Mesh(new THREE.CircleGeometry(r, 36), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, side: THREE.DoubleSide })); };

    const a = groupe('banderole', avionnette()); a.helice = flou(1.15, 2); a.helice.position.z = 2.85; a.add(a.helice);
    const c = this.toile = document.createElement('canvas'); c.width = 2048; c.height = 192;
    this.texte = new THREE.CanvasTexture(c); this.texte.colorSpace = THREE.SRGBColorSpace; this.texte.anisotropy = 8;
    this.vent = { value: 0 };
    for (const s of [-1, 1]) { // une face lisible de chaque côté
      const m = new THREE.MeshStandardMaterial({ map: this.texte, roughness: 0.9, emissive: 0xffffff, emissiveMap: this.texte, emissiveIntensity: 0.12 });
      m.onBeforeCompile = (x) => { x.uniforms.uT = this.vent; x.vertexShader = x.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed.z += ${s.toFixed(1)} * sin(position.x * ${(s * 0.32).toFixed(2)} + uT * 5.) * .4;`); };
      const p = new THREE.Mesh(new THREE.PlaneGeometry(38, 3.6, 60, 1), m); p.rotation.y = s * PI / 2; p.position.set(s * 0.02, -0.3, -29); a.add(p);
    }
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 6.5, 6).rotateX(PI / 2).translate(0, -0.1, -7), mat.mur); cable.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(cable.geometry.attributes.position.count * 3).fill(0.1), 3)); cable.geometry.setAttribute('aLum', new THREE.BufferAttribute(new Float32Array(cable.geometry.attributes.position.count), 1)); a.add(cable);

    groupe('ligne', airliner());
    const h = groupe('helico', helicoptere()); h.rotor = flou(5, 3); h.rotor.rotation.x = -PI / 2; h.rotor.position.y = 1.78; h.add(h.rotor);
    h.queue = flou(0.8, 2); h.queue.rotation.y = PI / 2; h.queue.position.set(0.14, 1.1, -6.5); h.add(h.queue);
    h.cone = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 5, 26, 32, 1, true).translate(0, -13, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying float y; void main(){ y = -position.y / 26.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float y; void main(){ gl_FragColor = vec4(vec3(.8, .9, 1.) * .16 * pow(1. - y, 1.4), 1.); }' })); h.cone.position.y = -1; h.add(h.cone);

    const D = dauphin(); this.dauphins = [0, 1, 2].map((i) => groupe(`d${i}`, D));
    this.gouttes = [0, 1, 2, 3].map(() => { const x = gerbe(3); x.u.uC.value.set(0xffffff); x.u.uC2.value.set(0xe8f4f8); x.p.material.blending = THREE.NormalBlending; scene.add(x.p); return x; });
    const pel = this.pelicans = new THREE.InstancedMesh(this.monde.mouettes.geometry, new THREE.MeshStandardMaterial({ color: 0x8b8072, side: THREE.DoubleSide, roughness: 0.9 }), 9);
    pel.material.onBeforeCompile = (x) => { x.uniforms.uT = this.vent; x.vertexShader = x.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat id = float(gl_InstanceID); transformed.y += abs(position.x) * (.1 + .42 * smoothstep(-.1, .6, sin(uT * .8 - id * .35)) * sin(uT * 5. - id * .7));'); };
    pel.frustumCulled = false; pel.visible = false; scene.add(pel);
    this.fusees = Array.from({ length: 7 }, () => { const x = gerbe(); scene.add(x.p); return x; });
    this.reflet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color() } }, vertexShader: 'varying vec2 q; void main(){ q = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 q; uniform vec3 c; void main(){ gl_FragColor = vec4(c * pow(max(0., 1. - length(q)), 2.), 1.); }' }));
    this.reflet.scale.set(190, 1, 90); this.reflet.visible = false; scene.add(this.reflet);
  }
  objets() { return this.g ? [...Object.values(this.g), this.pelicans, this.reflet, ...this.gouttes.map((x) => x.p), ...this.fusees.map((x) => x.p)] : []; }

  possibles() {
    const m = this.monde, sombre = m.heure === 'nuit' || m.heure === 'soir', l = [];
    if (m.meteo !== 'pluie' && m.meteo !== 'brume') { l.push('ligne', 'helico'); if (m.heure !== 'nuit') l.push('banderole', 'dauphins', 'pelicans'); if (sombre) l.push('artifice', 'artifice'); }
    if (m.route.proche(m.u) && !m.route.files.length) { l.push('defile'); if (!m.route.occupe(m.route.proche(m.u))) l.push('poursuite', 'poursuite'); }
    return l;
  }

  lancer(nom) {
    this.finir?.(); this.finir = null;
    const m = this.monde, u0 = m.u, x0 = chemin(u0), g = this.g[nom], e = { nom, t: 0 };
    this.dernier = nom;
    if (g) { g.visible = true; this.finir = () => { g.visible = false; }; }
    if (nom === 'banderole') {
      const x = this.toile.getContext('2d'); x.fillStyle = '#fffaf0'; x.fillRect(0, 0, 2048, 192); x.strokeStyle = '#ef4f86'; x.lineWidth = 14; x.strokeRect(7, 7, 2034, 178);
      x.fillStyle = '#d8245f'; x.font = '800 128px "Arial Black", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(MESSAGES[Math.floor(Math.random() * 3)], 1024, 102, 1940); this.texte.needsUpdate = true;
      e.maj = (t) => { g.position.set(x0 + 44 + 3 * Math.sin(t * 0.5), 21 + 1.2 * Math.sin(t * 0.8), -(u0 + 330 - 19 * t)); g.rotation.set(0.02 * Math.sin(t), 0, 0.05 * Math.sin(t * 0.5)); g.helice.rotation.z = t * 31; m.entendre('avion', 'avion', g.position, { volume: 1.1, proche: 26 }); return t < 26; };
    } else if (nom === 'ligne') {
      const A = V(x0 + 420, 330, -(u0 + 1250)), B = V(x0 - 190, 150, -(u0 - 500)), d = B.clone().sub(A), l = d.length(); d.normalize();
      g.rotation.set(0, Math.atan2(d.x, d.z), 0); g.rotateX(-0.03); g.scale.setScalar(1.25);
      e.maj = (t) => { g.position.copy(A).addScaledVector(d, 82 * t); m.entendre('reacteur', 'reacteur', g.position, { volume: 2.4, proche: 85, coupure: 2600 }); return 82 * t < l; };
    } else if (nom === 'helico') {
      g.cone.visible = m.heure === 'nuit';
      e.maj = (t) => { g.position.set(x0 + 38 + 5 * Math.sin(t * 0.3), 21 + Math.sin(t * 0.7), -(u0 - 130 + 21 * t)); g.rotation.set(0.12, PI + 0.1 * Math.sin(t * 0.3), 0.04 * Math.sin(t)); g.rotor.rotation.z = t * 27; g.queue.rotation.z = t * 41; g.cone.rotation.set(-0.3 + 0.25 * Math.sin(t * 0.6), 0, 0.3 * Math.sin(t * 0.43)); m.entendre('helico', 'helico', g.position, { volume: 1.5, proche: 22 }); return t < 26; };
    } else if (nom === 'dauphins') {
      const P = 3.1, sauts = [0, 0, 0];
      this.finir = () => { for (const o of [...this.dauphins, ...this.gouttes.map((x) => x.p)]) o.visible = false; };
      e.maj = (t) => {
        this.dauphins.forEach((o, i) => {
          const s = t - i * 0.55, n = Math.floor(s / P), f = (s - n * P) / 1.35, u = u0 + 50 + 5.2 * t + i * 2.2, x = x0 + 47 + i * 3;
          o.visible = s > 0 && f < 1.12; if (!o.visible) return;
          o.scale.setScalar(1.35); o.position.set(x, -0.9 + 9.6 * f * (1 - f), -u); o.rotation.set((f - 0.5) * 2.1, PI, 0.12 * i);
          const etape = n * 2 + (f > 0.88 ? 2 : f > 0.1 ? 1 : 0);
          if (etape > sauts[i]) { sauts[i] = etape; const q = this.gouttes[(etape + i) % 4]; q.t = 0; q.p.position.set(x, 0.2, -u - 0.8); q.u.uR.value = 1.5; m.entendre('', 'plouf', q.p.position, { volume: 1.6, proche: 40 }); }
        });
        return t < 24;
      };
    } else if (nom === 'pelicans') {
      const M = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), PI);
      this.pelicans.visible = true; this.finir = () => { this.pelicans.visible = false; };
      e.maj = (t) => { for (let i = 0; i < 9; i++) { const r = Math.ceil(i / 2), s = i % 2 ? 1 : -1; this.pelicans.setMatrixAt(i, M.compose(V(x0 + 15 + s * r * 1.9 + 2 * Math.sin(t * 0.3), 7.5 + 0.5 * Math.sin(t * 0.8 - r * 0.5), -(u0 - 25 + 8.5 * t - r * 1.9)), q, V(1.7, 1.7, 1.9))); } this.pelicans.instanceMatrix.needsUpdate = true; return t < 26; };
    } else if (nom === 'artifice') {
      let n = 0, prochain = 0.5; const teintes = [[0xff3d7f, 0xffd36b], [0x36e0ff, 0xffffff], [0xffb02e, 0xff5a2e], [0x8a5cff, 0xff6ad5], [0x4dff9a, 0xfff3b0]];
      this.finir = () => { for (const f of this.fusees) f.p.visible = false; this.reflet.visible = false; };
      e.maj = (t) => {
        if (n < 22 && t > prochain) {
          const f = this.fusees[n % 7], c = teintes[Math.floor(Math.random() * 5)]; n++; prochain = t + (n > 17 ? 0.35 : alea(0.8, 1.7));
          f.t = 0; f.p.position.set(x0 + alea(70, 165), alea(58, 92), -(u0 + alea(185, 235))); f.u.uR.value = alea(24, 40); f.u.uC.value.set(c[0]); f.u.uC2.value.set(c[1]); f.u.uF.value = 2.6;
          m.entendre('', 'feu', f.p.position, { volume: 3.4, proche: 60, retard: Math.min(1.1, f.p.position.distanceTo(m.camera.position) / 343) });
        }
        const v = this.fusees.filter((f) => f.t < 1.6), r = this.reflet, c = r.material.uniforms.c.value.setRGB(0, 0, 0); r.visible = v.length > 0;
        for (const f of v) { const k = 0.16 * (1 - f.t / 1.6) ** 2; c.r += f.u.uC.value.r * k; c.g += f.u.uC.value.g * k; c.b += f.u.uC.value.b * k; r.position.set(f.p.position.x, 0.75, f.p.position.z); }
        return t < prochain + 4;
      };
    } else {
      const T = m.route.proche(u0); if (!T) return false;
      if (nom === 'defile') m.route.file(T, 4, (i) => ({ vMax: 5.2, musique: i === 1, klaxon: true }));
      else {
        m.route.files.push({ t: T, o: { vMax: 12, voiture: m.route.voitures.find((v) => v.type === 'sport' && !v.t) } }, { t: T, o: { vMax: 12, voiture: m.route.police } });
      }
      let bip = 3; e.maj = (t) => { if (nom === 'defile' && t > bip) { bip = t + alea(5, 9); const v = m.route.voitures.find((x) => x.t); if (v) m.entendre('', 'klaxon', v.g.position, { volume: 0.5, proche: 14 }); } return t < 30; };
    }
    this.encours = e;
    return true;
  }

  avancer(dt, actif) {
    this.vent.value += dt;
    for (const x of [...this.gouttes, ...this.fusees]) { x.t += dt; x.u.uV.value = x.t * (this.gouttes.includes(x) ? 1.6 : 1); x.u.uH.value = innerHeight * (this.gouttes.includes(x) ? 0.09 : 1.5); x.p.visible = x.t < 3.4; }
    if (this.encours) { const e = this.encours; e.t += dt; if (!e.maj(e.t)) { this.finir?.(); this.finir = this.encours = null; } return; }
    if (!actif || (this.attente -= dt) > 0) return;
    this.attente = alea(25, 55);
    const l = this.possibles().filter((n) => n !== this.dernier);
    if (l.length) this.lancer(l[Math.floor(Math.random() * l.length)]);
  }
}
