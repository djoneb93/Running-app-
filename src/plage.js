// Vie de la plage : baigneurs, beach-volley, danse, cerfs-volants, feu de camp, paddle, hors-bord.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { chemin, cheminPente, hauteur, hash } from './relief.js';
import { plier } from './gens.js';
import * as M from './modeles.js';
import gestes from '../assets/gens/gestes.glb';
import fete1 from '../assets/gens/female_party_01.glb';
import fete2 from '../assets/gens/female_party_02.glb';
import bain from '../assets/gens/sports_male_01.glb';
import polo from '../assets/gens/male_adult_06.glb';
import chemise from '../assets/gens/male_adult_11.glb';

export const PAS_SCENE = 58; // une animation tous les 58 m de plage
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const JOUR = ['volley', 'danse', 'cerf', 'ballon'], NUIT = ['feu', 'danse'];
export const typeScene = (i, nuit) => { const l = nuit ? NUIT : JOUR; return l[((i % l.length) + l.length) % l.length]; };
/** Centre de la scène i, le long de la promenade et vers la mer. */
export const centreScene = (i) => ({ u: i * PAS_SCENE + 20, d: 20 + 3 * hash(i, 301) });

export class Baigneur {
  constructor(source, clips) {
    this.groupe = new THREE.Group();
    this.corps = clone(source);
    this.groupe.add(this.corps);
    this.os = {};
    this.corps.traverse((o) => {
      if (o.name.startsWith('Bip01')) this.os[o.name.replace('Bip01_', '')] = o;
      if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; }
    });
    this.mixer = new THREE.AnimationMixer(this.corps);
    this.clips = clips;
    this.bras = 0;
  }

  jouer(nom, depart) {
    if (this.nom === nom) return;
    this.nom = nom;
    this.mixer.stopAllAction();
    const a = this.mixer.clipAction(this.clips[nom]);
    a.play(); a.time = depart % this.clips[nom].duration;
  }

  /** Tend les bras vers un point du monde ; f = 0 bras au repos, 1 bras tendus. */
  tendre(cible, f, ecart = 0.14, cotes = ['L', 'R']) {
    if (f < 0.02) return;
    this.groupe.updateMatrixWorld(true);
    for (const c of cotes) {
      const s = c === 'L' ? 1 : -1, main = this.os[`${c}_Hand`].getWorldPosition(V());
      main.lerp(cible.clone().add(V(s * ecart, 0, 0).applyQuaternion(this.groupe.getWorldQuaternion(new THREE.Quaternion()))), f);
      plier(this.os[`${c}_UpperArm`], this.os[`${c}_Forearm`], this.os[`${c}_Hand`], main, V(s * 0.9, -0.5, -0.2).transformDirection(this.groupe.matrixWorld));
    }
  }
}

/** Fige un personnage animé en géométries simples, que l'on peut répéter sans coût. */
export function figer(source, clip, temps, retouche) {
  const b = new Baigneur(source, { [clip.name]: clip }), out = [];
  b.jouer(clip.name, temps); b.mixer.update(0);
  retouche?.(b);
  b.groupe.updateMatrixWorld(true);
  b.corps.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    o.skeleton.update();
    const n = o.geometry.attributes.position.count, p = new Float32Array(n * 3), N = new Float32Array(n * 3), a = V(), c = V(), nn = V();
    for (let i = 0; i < n; i++) {
      o.getVertexPosition(i, a);
      c.fromBufferAttribute(o.geometry.attributes.position, i).addScaledVector(nn.fromBufferAttribute(o.geometry.attributes.normal, i), 0.01);
      o.applyBoneTransform(i, c);
      a.applyMatrix4(o.matrixWorld); c.applyMatrix4(o.matrixWorld).sub(a).normalize();
      a.toArray(p, i * 3); c.toArray(N, i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    g.setAttribute('uv', o.geometry.attributes.uv); g.setIndex(o.geometry.index);
    out.push([o.material, g]);
  });
  return out;
}

export class Plage {
  constructor(scene) { this.scene = scene; this.groupes = []; this.nombre = 2; this.t = 0; }

  /** Charge les personnages ; renvoie les modèles répétables, au format de Monde.ajouterModele. */
  async charger(foule, mat, progres) {
    const l = new GLTFLoader(), ouvrir = async (u) => { const g = (await l.loadAsync(u)).scene; g.scale.setScalar(0.01); return g; };
    const clips = this.clips = Object.fromEntries((await l.loadAsync(gestes)).animations.map((a) => [a.name, a]));
    await progres(0.2);
    const [f1, f2, b, p, c] = await Promise.all([fete1, fete2, bain, polo, chemise].map(ouvrir));
    await progres(0.5);
    const F = foule.sources;
    const casting = [[f1, b, F.sf2, p], [f2, c, F.f08, b], [F.sf2, p, f1, F.sm4]];
    for (const l4 of casting) this.groupes.push(this.creerGroupe(l4, mat));
    await progres(0.7);

    const allonge = (dos) => (x) => { x.corps.rotation.x = -Math.PI / 2; x.corps.position.set(0, dos, 0.9); };
    const modeles = {
      bronze0: [150, 14, [M.serviette({ c1: 0x2f8fb5, c2: 0xf5f1e6 }), figer(b, clips.m_idle_neutral_01, 2, allonge(0.16))]],
      bronze1: [150, 14, [M.serviette({ c1: 0xf06f5b, c2: 0xffe2a8 }), figer(f1, clips.f_idle_neutral_01, 2, allonge(0.17))]],
      assis0: [150, 14, [M.chaise({ c1: 0x2f8fb5, c2: 0xf5f1e6 }), figer(f2, clips.f_sit_chair_idle_relaxed_01, 6, (x) => { x.corps.position.y = -0.03; })]],
      assis1: [150, 14, [M.chaise({ c1: 0xf0b429, c2: 0xf5f1e6 }), figer(c, clips.m_sit_chair_idle_relaxed_01, 6, (x) => { x.corps.position.y = -0.03; })]],
      nageur: [170, 12, [{}, figer(b, clips.m_idle_look_around_01, 1, (x) => { x.corps.position.y = -1.36; })]],
      debout: [130, 10, [{}, figer(p, clips.m_idle_neutral_01, 5)]],
    };
    this.creerLarge(b, mat);
    await progres(1);
    return modeles;
  }

  mailler(modele, mat, parent) {
    const g = new THREE.Group();
    for (const [k, geo] of Object.entries(modele)) { const m = new THREE.Mesh(geo, mat[k]); m.castShadow = true; m.receiveShadow = true; g.add(m); }
    parent.add(g);
    return g;
  }

  creerGroupe(sources, mat) {
    const g = new THREE.Group(), a = { g, i: null, gens: sources.map((s) => new Baigneur(s, this.clips)) };
    a.gens.forEach((p) => g.add(p.groupe));
    a.filet = this.mailler(M.filet(), mat, g); a.sono = this.mailler(M.sono(), mat, g); a.buches = this.mailler(M.feuDeCamp(), mat, g); a.cerf = this.mailler(M.cerfVolant(), mat, g);
    a.balle = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 12), new THREE.MeshStandardMaterial({ color: 0xfff3c8, roughness: 0.5 }));
    a.balle.castShadow = true; g.add(a.balle);
    a.fil = new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 16 }, () => V())), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 }));
    a.fil.frustumCulled = false; g.add(a.fil);
    a.flamme = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.9).translate(0, 0.95, 0), this.matFlamme ??= new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 } },
      vertexShader: 'varying vec2 q; void main(){ q = uv; vec4 c = modelViewMatrix * vec4(0., position.y, 0., 1.); c.x += position.x; gl_Position = projectionMatrix * c; }',
      fragmentShader: `varying vec2 q; uniform float uT;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
        void main(){ vec2 p = vec2((q.x - .5) * 2., q.y); float b = n(p * vec2(3., 2.6) - vec2(0., uT * 2.6)) * .6 + n(p * vec2(7., 5.) - vec2(0., uT * 4.2)) * .4;
          float f = 1. - abs(p.x + (b - .5) * p.y * .9) / (.62 * (1. - p.y) + .02) ; f = smoothstep(0., .75, f) * smoothstep(1., .25, p.y + (1. - b) * .55) * smoothstep(0., .08, p.y);
          gl_FragColor = vec4(mix(vec3(2.2, .32, .03), vec3(4., 2.1, .6), f) * f, 1.); }`,
    }));
    g.add(a.flamme);
    this.scene.add(g);
    g.visible = false;
    return a;
  }

  /** Au large : un paddle qui longe la côte et un hors-bord avec son sillage. */
  creerLarge(source, mat) {
    const p = this.paddle = new THREE.Group();
    this.mailler(M.planche(), mat, p);
    this.pagayeur = new Baigneur(source, this.clips); this.pagayeur.jouer('m_idle_neutral_01', 3); this.pagayeur.groupe.position.y = 0.07;
    p.add(this.pagayeur.groupe);
    this.pagaie = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 2, 8), new THREE.MeshStandardMaterial({ color: 0x2b2d31 }));
    const pale = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8).scale(1, 2.2, 0.2).translate(0, -1.05, 0), new THREE.MeshStandardMaterial({ color: 0xff5a3c })); this.pagaie.add(pale);
    p.add(this.pagaie); this.scene.add(p);
    const b = this.bateau = this.mailler(M.horsBord(), mat, this.scene);
    const L = 60, g = new THREE.PlaneGeometry(1, L, 1, 24).rotateX(-Math.PI / 2).translate(0, 0, -L / 2 - 3);
    b.add(new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.sillage = { uT: { value: 0 }, uLum: { value: 1 } },
      vertexShader: `varying vec2 q; void main(){ q = vec2(uv.x * 2. - 1., (-position.z - 3.) / ${L}.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x * (2.6 + q.y * 17.), .3, position.z, 1.); }`,
      fragmentShader: `varying vec2 q; uniform float uT, uLum; float h(vec2 p){ return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
        void main(){ float m = n(vec2(q.x * 7., q.y * 38. - uT * 5.)) * .6 + n(vec2(q.x * 19., q.y * 90. - uT * 9.)) * .4;
          float bord = smoothstep(.55, .92, abs(q.x)) * smoothstep(1., .94, abs(q.x)), centre = smoothstep(.35 - q.y * .2, 0., abs(q.x)) * (1. - q.y);
          gl_FragColor = vec4(vec3(.92, .96, .97) * uLum, clamp((bord * .8 + centre) * smoothstep(.25, .75, m + centre * .4), 0., 1.) * pow(1. - q.y, 1.3)); }`,
    })));
  }

  /** Met en scène un groupe : place chacun, choisit les gestes et le matériel visible. */
  installer(a, i, nuit) {
    a.i = i; a.nuit = nuit;
    const { u, d } = centreScene(i), type = a.type = typeScene(i, nuit), x = chemin(u) + d, r = -Math.atan(cheminPente(u));
    a.g.position.set(x, hauteur(x, u), -u); a.g.rotation.y = r; a.g.visible = true; a.g.updateMatrixWorld(true);
    a.filet.visible = type === 'volley'; a.sono.visible = type === 'danse'; a.buches.visible = a.flamme.visible = type === 'feu'; a.cerf.visible = a.fil.visible = type === 'cerf'; a.balle.visible = type !== 'danse' && type !== 'feu';
    a.sono.position.set(2.6, 0, -0.6); a.sono.rotation.y = -1.3;
    const P = { volley: [[-1.7, 3.2], [1.8, -3], [1.7, 3.8], [-1.9, -3.4]], ballon: [[-2.6, 2.4], [2.4, -2.6], [2.8, 2.6], [-2.4, -2.8]], cerf: [[-3, 3.4], [-2.6, -3.2], [3, 0.5], [4.2, 1.2]], danse: [[-0.9, 1.1], [1, 1.2], [-1.1, -0.9], [0.9, -1]], feu: [[-1.9, 0.9], [1.7, 1.4], [-1.3, -1.7], [1.8, -1.3]] }[type];
    a.gens.forEach((p, k) => {
      const [px, pz] = P[k], f = k % 2 === 0;
      const w = V(px, 0, pz).applyMatrix4(a.g.matrixWorld);
      p.base = V(px, hauteur(w.x, -w.z) - a.g.position.y, pz);
      p.groupe.position.copy(p.base);
      const danse = type === 'danse' || (type === 'feu' && k < 2);
      p.jouer(danse ? ['f_dancing_neutral', 'm_dancing_neutral', 'f_dancing_cool', 'm_dancing_cool'][k]
        : type === 'feu' ? (f ? 'f_claphands_01' : 'm_cheer_01') : type === 'cerf' && k === 3 ? 'm_cheer_01' : f ? 'f_idle_neutral_01' : 'm_idle_neutral_01', hash(i, k) * 9);
      p.cap = type === 'cerf' && k > 1 ? Math.PI / 2 : Math.atan2(-px, -pz);
      p.groupe.rotation.y = p.cap;
    });
  }

  /** Échange de balle : qui frappe au n-ième coup. */
  frappeur(a, n) { const s = n & 1; return a.type === 'cerf' ? s : s + 2 * Math.floor(hash(n, a.i, 5) * 2); }

  jouerBalle(a) {
    const T = a.type === 'volley' ? 1.55 : 1.25, n = Math.floor(this.t / T), f = this.t / T - n, A = this.frappeur(a, n), B = this.frappeur(a, n + 1), main = 1.95;
    const pt = (k) => a.gens[k].base.clone().multiplyScalar(0.93).setY(main);
    const b = pt(A).lerp(pt(B), f); b.y += (a.type === 'volley' ? 7.5 : 3.6) * f * (1 - f);
    a.balle.position.copy(b); a.balle.rotation.set(this.t * 3, this.t * 2, 0);
    const monde = a.g.localToWorld(b.clone());
    a.gens.forEach((p, k) => {
      if (a.type === 'cerf' && k > 1) return;
      const w = Math.max(k === B ? THREE.MathUtils.smoothstep(f, 0.62, 0.97) : 0, k === A ? 1 - THREE.MathUtils.smoothstep(f, 0.03, 0.32) : 0);
      const cap = Math.atan2(b.x - p.base.x, b.z - p.base.z), e = Math.atan2(Math.sin(cap - p.cap), Math.cos(cap - p.cap));
      p.groupe.rotation.y = p.cap + Math.max(-0.7, Math.min(0.7, e)) * 0.6;
      p.groupe.position.y = p.base.y + (a.type === 'volley' ? 0.16 : 0.03) * w * w;
      p.tendre(monde, w);
    });
  }

  volerCerf(a) {
    const t = this.t, p = a.gens[2];
    a.cerf.position.set(13 + 3 * Math.sin(t * 0.43), 17 + 2.4 * Math.sin(t * 0.71), -9 + 3 * Math.cos(t * 0.37));
    a.cerf.rotation.set(-0.5, -0.9 + 0.3 * Math.sin(t * 0.8), 0.35 * Math.sin(t * 1.3)); a.cerf.scale.setScalar(1.5);
    const m = p.base.clone().add(V(0.3, 1.45, 0)), l = a.fil.geometry.attributes.position;
    for (let i = 0; i < 16; i++) { const f = i / 15; l.setXYZ(i, m.x + (a.cerf.position.x - m.x) * f, m.y + (a.cerf.position.y - m.y) * f - 2.2 * f * (1 - f), m.z + (a.cerf.position.z - m.z) * f); }
    l.needsUpdate = true;
    p.tendre(a.g.localToWorld(m), 0.95 + 0.04 * Math.sin(t * 2), 0.1);
  }

  /** nuit : 0 à 1 ; desert : personne sur la plage (pluie). */
  avancer(dt, u, { nuit, desert }) {
    this.t += dt;
    const premier = Math.ceil((u - 20 - 9) / PAS_SCENE), noir = nuit > 0.95;
    this.groupes.forEach((a, k) => {
      const i = premier + ((((k - premier) % this.groupes.length) + this.groupes.length) % this.groupes.length);
      if (desert || i - premier >= this.nombre) { a.g.visible = false; a.i = null; return; }
      if (a.i !== i || a.nuit !== noir) this.installer(a, i, noir);
      for (const p of a.gens) p.mixer.update(dt);
      if (a.type === 'volley' || a.type === 'ballon' || a.type === 'cerf') this.jouerBalle(a);
      if (a.type === 'cerf') this.volerCerf(a);
    });
    if (this.matFlamme) this.matFlamme.uniforms.uT.value = this.t;

    // Paddle et hors-bord : ils avancent pour leur compte et repassent devant quand on les a dépassés.
    const p = this.paddle, b = this.bateau;
    p.visible = !desert && !noir; b.visible = !desert;
    this.pu ??= u + 55; this.pu += 0.8 * dt;
    if (this.pu < u - 15 || this.pu > u + 160) this.pu = u + 130;
    p.position.set(chemin(this.pu) + 52, 0.2 + 0.05 * Math.sin(this.t * 1.1), -this.pu); p.rotation.set(0.02 * Math.sin(this.t), Math.PI, 0.03 * Math.sin(this.t * 0.9));
    if (p.visible) {
      const g = this.pagayeur, s = Math.sin(this.t * 1.9), c = V(-0.36, 1.08, 0.3 + 0.22 * s);
      g.mixer.update(dt); p.updateMatrixWorld(true);
      this.pagaie.position.copy(c); this.pagaie.rotation.set(0.55 * s - 0.12, 0, -0.16);
      this.pagaie.updateMatrix();
      g.tendre(p.localToWorld(V(0, 0.95, 0).applyMatrix4(this.pagaie.matrix)), 1, 0, ['L']); g.tendre(p.localToWorld(V(0, 0.2, 0).applyMatrix4(this.pagaie.matrix)), 1, 0, ['R']);
    }
    this.bu ??= u + 420; this.bu -= 13 * dt;
    if (this.bu < u - 160 || this.bu > u + 900) this.bu = u + 640;
    b.position.set(chemin(this.bu) + 118, 0.25 + 0.16 * Math.sin(this.t * 2.6), -this.bu); b.rotation.set(-0.07 + 0.03 * Math.sin(this.t * 3.1), Math.atan(cheminPente(this.bu)) * -1, 0.03 * Math.sin(this.t * 1.7));
    this.sillage.uT.value = this.t; this.sillage.uLum.value = 1 - 0.82 * nuit;
  }

  /** Feu visible le plus proche, pour y poser une vraie lumière. */
  get foyer() { return this.groupes.filter((a) => a.g.visible && a.type === 'feu').sort((a, b) => a.i - b.i)[0]?.g; }
}
