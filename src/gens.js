// Passants, joggeurs et cyclistes. Chaque personne visible est différente.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import * as M from './modeles.js';
import { chemin, cheminPente, hauteur, NIVEAU } from './relief.js';
import allures from '../assets/gens/allures.glb';
import f01 from '../assets/gens/female_adult_01.glb';
import f03 from '../assets/gens/female_adult_03.glb';
import f08 from '../assets/gens/female_adult_08.glb';
import f12 from '../assets/gens/female_adult_12.glb';
import f17 from '../assets/gens/female_adult_17.glb';
import sf2 from '../assets/gens/sports_female_02.glb';
import m01 from '../assets/gens/male_adult_01.glb';
import m09 from '../assets/gens/male_adult_09.glb';
import m12 from '../assets/gens/male_adult_12.glb';
import m16 from '../assets/gens/male_adult_16.glb';
import sm4 from '../assets/gens/sports_male_04.glb';

// Vitesse naturelle de chaque animation (m/s), mesurée à la conversion : les pieds ne glissent pas.
const VITESSES = { f_run_neutral_01: 2.765, f_run_slow_01: 2.269, f_walk_neutral_01: 1.214, f_walk_stroll_01: 0.926, m_run_neutral_01: 2.88, m_run_slow_01: 2.411, m_walk_neutral_01: 1.012, m_walk_stroll_01: 0.693 };
// Couloirs (écart au centre) : on circule à droite, le couloir du coureur (vers 1,1 m) reste libre.
const ROLES = {
  marche: { v: [1.05, 1.4], aller: 2.95, retour: -2.85, clips: ['walk_neutral_01', 'walk_stroll_01'] },
  course: { v: [2.4, 3.1], aller: 2.1, retour: -1.95, clips: ['run_neutral_01', 'run_slow_01'] },
  rivage: { v: [0.8, 1.25], aller: 33, retour: 31.2, clips: ['walk_neutral_01', 'walk_stroll_01'] },
  velo: { v: [4.2, 6], aller: -0.05, retour: -1.05 },
};
const PORTEE = 130;
const entre = ([a, b]) => a + Math.random() * (b - a);
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const t1 = V(), t2 = V(), t3 = V(), t4 = V(), q1 = Q(), q2 = Q();

/** Fait pivoter un os pour que son enfant pointe vers une direction donnée (repère monde). */
function viser(os, enfant, dir) {
  os.getWorldPosition(t1); enfant.getWorldPosition(t2);
  q1.setFromUnitVectors(t2.sub(t1).normalize(), dir);
  os.getWorldQuaternion(q2).premultiply(q1);
  os.quaternion.copy(os.parent.getWorldQuaternion(q1).invert().multiply(q2));
  os.updateMatrixWorld(true);
}
/** Cinématique inverse à deux os : hanche-genou-cheville ou épaule-coude-poignet. */
export function plier(a, b, c, cible, pole) {
  const A = a.getWorldPosition(V()), l1 = A.distanceTo(b.getWorldPosition(t3)), l2 = b.getWorldPosition(t3).distanceTo(c.getWorldPosition(t4));
  const D = cible.clone().sub(A), d = Math.min(D.length(), (l1 + l2) * 0.998);
  D.normalize();
  const cos = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), P = pole.clone().addScaledVector(D, -pole.dot(D)).normalize();
  viser(a, b, D.clone().multiplyScalar(cos).addScaledVector(P, Math.sqrt(Math.max(0, 1 - cos * cos))));
  viser(b, c, cible.clone().sub(b.getWorldPosition(V())).normalize());
}

const tube = (a, b, r, n = 10) => {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), g = new THREE.CylinderGeometry(r, r, A.distanceTo(B), n);
  return g.applyQuaternion(Q().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())).translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
};
const AXE = [0, 0.3, 0.02], MANIVELLE = 0.165, SELLE = [0, 0.93, -0.27], GUIDON = [0.27, 1.06, 0.36], ROUES = [-0.53, 0.58], RAYON = 0.34;

function velo(couleur) {
  const g = new THREE.Group();
  const peint = new THREE.MeshPhysicalMaterial({ color: couleur, metalness: 0.2, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.12 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xc8ccd0, metalness: 1, roughness: 0.22 }), noir = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.75 });
  const poser = (geos, mat, parent = g) => { const m = new THREE.Mesh(mergeGeometries(geos.map((x) => (x.index ? x.toNonIndexed() : x))), mat); m.castShadow = true; parent.add(m); return m; };
  const S = [0, 0.8, -0.2], T = [0, 0.86, 0.36], B = [0, 0.66, 0.4];
  poser([tube(AXE, S, 0.017), tube(S, T, 0.016), tube(AXE, B, 0.02), tube(T, B, 0.022),
    ...[-0.055, 0.055].flatMap((x) => [tube([x * 0.4, 0.3, 0.02], [x, RAYON, ROUES[0]], 0.011), tube([x * 0.3, 0.78, -0.2], [x, RAYON, ROUES[0]], 0.009), tube([x, 0.62, 0.42], [x * 0.9, RAYON, ROUES[1]], 0.013)])], peint);
  poser([tube(S, [0, 0.92, -0.25], 0.013), tube(T, [0, 1.03, 0.32], 0.013), tube([-0.2, 1.05, 0.33], [0.2, 1.05, 0.33], 0.012), ...[-1, 1].map((s) => tube([s * 0.2, 1.05, 0.33], [s * 0.29, 1.04, 0.24], 0.012))], chrome);
  poser([new THREE.SphereGeometry(0.1, 16, 10).scale(1, 0.38, 1.35).translate(0, 0.935, -0.29), ...[-1, 1].map((s) => tube([s * 0.24, 1.045, 0.29], [s * 0.3, 1.04, 0.22], 0.018)), tube([-0.05, 0.7, -0.6], [0.05, 0.7, -0.6], 0.03)], noir);
  const roues = ROUES.map((z) => {
    const r = new THREE.Group(); r.position.set(0, RAYON, z); g.add(r);
    poser([new THREE.TorusGeometry(RAYON - 0.018, 0.018, 10, 48).rotateY(Math.PI / 2)], noir, r);
    poser([new THREE.TorusGeometry(RAYON - 0.042, 0.009, 6, 48).rotateY(Math.PI / 2), tube([-0.05, 0, 0], [0.05, 0, 0], 0.02),
      ...Array.from({ length: 20 }, (_, i) => { const a = (i / 20) * Math.PI * 2; return tube([i % 2 ? 0.025 : -0.025, 0, 0], [0, Math.cos(a) * 0.3, Math.sin(a) * 0.3], 0.0016, 4); })], chrome, r);
    return r;
  });
  const pedalier = new THREE.Group(); pedalier.position.set(...AXE); g.add(pedalier);
  poser([new THREE.CylinderGeometry(0.09, 0.09, 0.008, 28).rotateZ(Math.PI / 2).translate(0.045, 0, 0), tube([0.07, 0, 0], [0.07, MANIVELLE, 0], 0.011), tube([-0.07, 0, 0], [-0.07, -MANIVELLE, 0], 0.011)], chrome, pedalier);
  const pedales = [1, -1].map((s) => poser([new THREE.BoxGeometry(0.09, 0.022, 0.07)], noir));
  return { g, roues, pedalier, pedales };
}

class Personne {
  constructor(source, clips, femme, role, couleur) {
    this.role = role;
    this.groupe = new THREE.Group();
    this.corps = source;
    this.corps.scale.setScalar(0.01);
    this.groupe.add(this.corps);
    this.os = {};
    this.corps.traverse((o) => {
      if (o.isBone || o.name.startsWith('Bip01')) this.os[o.name.replace('Bip01_', '')] = o;
      if (o.isMesh) {
        o.castShadow = o.receiveShadow = true; o.frustumCulled = false;
        o.material.envMapIntensity = 1;
        if (o.material.alphaTest) o.material.side = THREE.DoubleSide;
      }
    });
    this.repos = Object.values(this.os).map((o) => [o, o.position.clone(), o.quaternion.clone()]);
    if (role === 'velo') { this.velo = velo(couleur); this.groupe.add(this.velo.g); this.groupe.updateMatrixWorld(true); this.pied = ['L', 'R'].map((c) => this.os[`${c}_Foot`].getWorldQuaternion(Q())); }
    else {
      this.mixer = new THREE.AnimationMixer(this.corps);
      this.actions = ROLES[role].clips.map((c) => { const nom = `${femme ? 'f' : 'm'}_${c}`; const a = this.mixer.clipAction(clips[nom]); a.vNat = VITESSES[nom]; return a; });
    }
  }

  placer(u, sens) {
    const R = ROLES[this.role];
    Object.assign(this, { u, sens, voulue: entre(R.v), d: (sens > 0 ? R.aller : R.retour) + (Math.random() - 0.5) * 0.3, phase: Math.random() * 6 });
    this.v = this.voulue;
    if (!this.actions) return;
    this.actions.forEach((a) => a.stop());
    this.action = this.actions[Math.floor(Math.random() * this.actions.length)];
    this.action.play().time = Math.random();
  }

  animer(dt) {
    this.u += (this.sens * this.v * dt) / Math.hypot(1, cheminPente(this.u));
    const x = chemin(this.u) + this.d;
    this.groupe.position.set(x, this.d > 5 ? hauteur(x, this.u) : NIVEAU, -this.u);
    // Le modèle regarde vers +z ; aller = -z.
    this.groupe.rotation.y = (this.sens > 0 ? Math.PI : 0) - Math.atan(cheminPente(this.u));
    if (this.action) { this.action.timeScale = this.v / this.action.vNat; this.mixer.update(dt); if (this.parapluie?.visible) this.abriter(); } else this.pedaler(dt);
  }

  /** Tient le parapluie au-dessus de la tête, la main droite sur le manche. */
  abriter() {
    const g = this.groupe, o = this.os, p = this.parapluie;
    g.updateMatrixWorld(true);
    const h = g.worldToLocal(o.Head.getWorldPosition(V()));
    p.position.set(h.x - 0.17, h.y - 0.3, h.z + 0.2);
    plier(o.R_UpperArm, o.R_Forearm, o.R_Hand, g.localToWorld(p.position.clone()), V().set(-0.7, -1, 0).transformDirection(g.matrixWorld));
  }

  pedaler(dt) {
    const { roues, pedalier, pedales } = this.velo, g = this.groupe, o = this.os;
    this.phase += (dt * this.v) / 0.85;
    for (const r of roues) r.rotation.x += (this.v * dt) / RAYON;
    pedalier.rotation.x = this.phase;
    for (const [os, p, q] of this.repos) { os.position.copy(p); os.quaternion.copy(q); }
    g.rotation.z = 0.012 * Math.sin(this.phase);
    o.Bip01.position.set(0, (SELLE[1] + 0.1) * 100, SELLE[2] * 100);
    g.updateMatrixWorld(true);
    const droite = V().set(1, 0, 0).transformDirection(g.matrixWorld), incline = (os, a) => {
      os.getWorldQuaternion(q2).premultiply(q1.setFromAxisAngle(droite, a));
      os.quaternion.copy(os.parent.getWorldQuaternion(q1).invert().multiply(q2)); os.updateMatrixWorld(true);
    };
    incline(o.Spine, 0.2); incline(o.Spine1, 0.14); incline(o.Spine2, 0.1); incline(o.Neck, -0.26);
    const avant = V().set(0, 0.25, 1).transformDirection(g.matrixWorld), monde = (x, y, z) => g.localToWorld(V().set(x, y, z));
    const rot = g.getWorldQuaternion(Q());
    ['L', 'R'].forEach((c, i) => {
      const s = i ? -1 : 1, a = this.phase + (i ? Math.PI : 0), py = AXE[1] + Math.cos(a) * MANIVELLE, pz = AXE[2] + Math.sin(a) * MANIVELLE;
      pedales[i].position.set(s * 0.115, py, pz);
      plier(o[`${c}_Thigh`], o[`${c}_Calf`], o[`${c}_Foot`], monde(s * 0.105, py + 0.1, pz - 0.1), avant);
      const pied = o[`${c}_Foot`];
      q2.setFromAxisAngle(t1.set(1, 0, 0), 0.12 + 0.16 * Math.sin(a)).premultiply(rot).multiply(this.pied[i]);
      pied.quaternion.copy(pied.parent.getWorldQuaternion(q1).invert().multiply(q2));
      plier(o[`${c}_UpperArm`], o[`${c}_Forearm`], o[`${c}_Hand`], monde(s * GUIDON[0], GUIDON[1] + 0.03, GUIDON[2] - 0.17), V().set(s * 0.6, -1, -0.3).transformDirection(g.matrixWorld));
      viser(o[`${c}_Hand`], o[`${c}_Finger2`], V().set(-s * 0.1, -0.25, 1).normalize().transformDirection(g.matrixWorld));
      for (const f of [1, 2, 3, 4]) for (const k of ['', '1']) { const d = o[`${c}_Finger${f}${k}`]; if (d) incline(d, 0.85); }
    });
  }
}

export class Foule {
  constructor(scene) { this.scene = scene; this.gens = []; this.nombre = 11; }

  async charger(mat, progres) {
    const l = new GLTFLoader(), clips = Object.fromEntries((await l.loadAsync(allures)).animations.map((a) => [a.name, a]));
    const casting = [[sf2, 1, 'course'], [m01, 0, 'marche'], [f08, 1, 'velo'], [f17, 1, 'marche'], [m16, 0, 'velo'], [sm4, 0, 'course'], [m09, 0, 'marche'], [f01, 1, 'marche'], [f12, 1, 'velo'], [m12, 0, 'marche'], [f03, 1, 'marche']];
    const couleurs = [0x1f8f8a, 0xe06a4e, 0xf0c24a];
    const sources = this.sources = {}, noms = new Map([[sf2, 'sf2'], [f08, 'f08'], [sm4, 'sm4'], [m01, 'm01'], [f17, 'f17']]);
    const pluies = [0x23262e, 0xb8323c, 0x2c5f9e, 0xd9a520, 0x2f7f6b];
    for (const [i, [url, femme, role]] of casting.entries()) {
      const source = (await l.loadAsync(url)).scene;
      if (noms.has(url)) { sources[noms.get(url)] = clone(source); sources[noms.get(url)].scale.setScalar(0.01); }
      const p = new Personne(source, clips, femme, role, couleurs[this.gens.filter((x) => x.role === 'velo').length]);
      if (role === 'marche') {
        p.parapluie = new THREE.Group();
        for (const [k, geo] of Object.entries(M.parapluie(pluies[this.gens.length % 5]))) { const m = new THREE.Mesh(geo, mat[k]); m.castShadow = true; p.parapluie.add(m); }
        p.parapluie.visible = false; p.groupe.add(p.parapluie);
      }
      this.scene.add(p.groupe);
      this.gens.push(p);
      await progres((i + 1) / casting.length);
    }
    // Promeneurs les pieds dans l'eau.
    this.rivage = [['f17', 1], ['m01', 0], ['sf2', 1]].map(([n, f]) => { const p = new Personne(clone(sources[n]), clips, f, 'rivage'); this.scene.add(p.groupe); return p; });
    this.disperser(0);
  }

  disperser(u) {
    this.gens.forEach((p, i) => p.placer(u + 9 + ((i * 47) % 113), i % 3 === 0 ? 1 : -1));
    this.rivage.forEach((p, i) => p.placer(u + 25 + i * 38, i % 2 ? 1 : -1));
  }

  avancer(dt, u, v, pluie) {
    for (const p of this.gens) if (p.parapluie) p.parapluie.visible = pluie;
    for (const p of this.rivage) {
      p.groupe.visible = !pluie;
      if (p.u < u - 9 || p.u > u + PORTEE + 25) p.placer(u + PORTEE - 20 * Math.random(), Math.random() < 0.5 ? 1 : -1);
      if (!pluie) p.animer(dt);
    }
    this.gens.forEach((p, i) => {
      p.groupe.visible = i < this.nombre;
      if (!p.groupe.visible) return;
      if (p.u < u - 9 || p.u > u + PORTEE + 25) {
        // Entrée au loin ; ceux qui nous dépassent arrivent par derrière.
        const sens = Math.random() < 0.36 ? 1 : -1, derriere = sens > 0 && entre(ROLES[p.role].v) > v + 0.6;
        p.placer(derriere ? u - 7 : u + PORTEE - 30 * Math.random(), sens);
      }
      // On ne traverse pas la personne de devant : on se cale sur son allure.
      let devant = Infinity;
      for (const [j, q] of this.gens.entries()) if (q !== p && j < this.nombre && Math.abs(q.d - p.d) < 0.6 && q.sens === p.sens) { const e = (q.u - p.u) * p.sens; if (e > 0 && e < 3.2 && q.v < devant) devant = q.v; }
      p.v += (Math.min(p.voulue, devant) - p.v) * Math.min(1, dt * 2);
      p.animer(dt);
    });
  }
}
