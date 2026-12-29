// Ambiance faite d'enregistrements réels (voir assets/sons/CREDITS.md), placés autour du coureur :
// la mer à droite, les terrasses à gauche, la pluie partout.
import pas0 from '../assets/sons/pas0.ogg';
import pas1 from '../assets/sons/pas1.ogg';
import pas2 from '../assets/sons/pas2.ogg';
import pas3 from '../assets/sons/pas3.ogg';
import pas4 from '../assets/sons/pas4.ogg';
import pas5 from '../assets/sons/pas5.ogg';
import flaque0 from '../assets/sons/flaque0.ogg';
import flaque1 from '../assets/sons/flaque1.ogg';
import flaque2 from '../assets/sons/flaque2.ogg';
import mouette0 from '../assets/sons/mouette0.ogg';
import mouette1 from '../assets/sons/mouette1.ogg';
import mouette2 from '../assets/sons/mouette2.ogg';
import tonnerre0 from '../assets/sons/tonnerre0.ogg';
import tonnerre1 from '../assets/sons/tonnerre1.ogg';
import tonnerre2 from '../assets/sons/tonnerre2.ogg';
import pluie from '../assets/sons/pluie.ogg';
import vagues from '../assets/sons/vagues.ogg';
import grillons from '../assets/sons/grillons.ogg';
import terrasse from '../assets/sons/terrasse.ogg';
import plouf0 from '../assets/sons/plouf0.ogg';
import plouf1 from '../assets/sons/plouf1.ogg';
import feu0 from '../assets/sons/feu0.ogg';
import feu1 from '../assets/sons/feu1.ogg';
import feu2 from '../assets/sons/feu2.ogg';
import feu3 from '../assets/sons/feu3.ogg';
import klaxon from '../assets/sons/klaxon.ogg';
import avion from '../assets/sons/avion.ogg';
import reacteur from '../assets/sons/reacteur.ogg';
import helico from '../assets/sons/helico.ogg';
import sirene from '../assets/sons/sirene.ogg';
import roulage from '../assets/sons/roulage.ogg';
import cantina from '../assets/sons/cantina.ogg';

const alea = (a, b) => a + Math.random() * (b - a);
const COURTS = { pas: [pas0, pas1, pas2, pas3, pas4, pas5], flaque: [flaque0, flaque1, flaque2], mouette: [mouette0, mouette1, mouette2], tonnerre: [tonnerre0, tonnerre1, tonnerre2], plouf: [plouf0, plouf1], feu: [feu0, feu1, feu2, feu3], klaxon: [klaxon] };
// Sons qui suivent un objet en mouvement (voiture, avion…), chargés au démarrage.
const MOBILES = { pluie, avion, reacteur, helico, sirene, roulage, cantina };
/** Curseurs de réglage : nom affiché et sons concernés. */
export const VOLUMES = {
  general: 'Volume général', pas: 'Mes pas', mer: 'Mer et vagues', pluie: 'Pluie et tonnerre', ambiance: 'Mouettes, grillons, terrasses', trafic: 'Voitures, avions, événements', musique: 'Musique des cantinas',
};
const GROUPE = { pas: 'pas', flaque: 'pas', vagues: 'mer', large: 'mer', plouf: 'mer', pluieG: 'pluie', pluieD: 'pluie', pluieSol: 'pluie', tonnerre: 'pluie', mouette: 'ambiance', grillons: 'ambiance', terrasse: 'ambiance', cantina: 'musique', pluie: 'pluie' };
const groupe = (nom) => GROUPE[nom] ?? 'trafic';
/** 50 = réglage conseillé, 0 = muet, 100 = quatre fois plus fort. */
const gain = (v) => (v / 50) ** 2;
// Boucles : fichier, position gauche-droite, filtre, décalage de départ (s).
const BOUCLES = {
  vagues: [vagues, 0.45, 9000, 0], large: [vagues, -0.1, 420, 21],
  pluieG: [pluie, -0.85, 16000, 0], pluieD: [pluie, 0.85, 16000, 19], pluieSol: [pluie, 0, 900, 9],
  grillons: [grillons, -0.5, 9000, 0], terrasse: [terrasse, -0.7, 2600, 0],
};

export class Son {
  constructor() { this.niveaux = {}; this.suivis = {}; }

  demarrer() {
    if (this.ctx) return this.ctx.resume();
    const c = this.ctx = new AudioContext();
    this.sortie = c.createGain();
    this.sortie.gain.value = this.force;
    this.sortie.connect(c.createDynamicsCompressor()).connect(c.destination);
    this.bus = {};
    for (const nom of Object.keys(VOLUMES)) if (nom !== 'general') { const g = this.bus[nom] = c.createGain(); g.gain.value = gain(this.niveaux[nom] ?? 50); g.connect(this.sortie); }
    this.tampons = {};
    this.courts = {}; this.volumes = {}; this.dernier = {};
    const charger = (u) => fetch(u).then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b));
    for (const [nom, l] of Object.entries(COURTS)) {
      this.courts[nom] = [];
      for (const u of l) charger(u).then((b) => this.courts[nom].push(b)).catch((e) => console.warn(`Son illisible : ${nom}`, e));
    }
    for (const [nom, u] of Object.entries(MOBILES)) charger(u).then((b) => { this.tampons[nom] = b; }).catch((e) => console.warn(`Son illisible : ${nom}`, e));
    setInterval(() => this.menage(), 300);
    for (const [nom, [u, cote, coupure, debut]] of Object.entries(BOUCLES)) {
      const g = c.createGain(), pan = c.createStereoPanner(), f = c.createBiquadFilter();
      g.gain.value = 0; pan.pan.value = cote; f.type = 'lowpass'; f.frequency.value = coupure;
      f.connect(g).connect(pan).connect(this.bus[groupe(nom)]);
      this.volumes[nom] = g.gain;
      charger(u).then((b) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.connect(f); s.start(0, debut % b.duration); }).catch((e) => console.warn(`Son illisible : ${nom}`, e));
    }
    this.mouette(); this.goutte();
    this.ambiance(this.meteo, this.heure);
  }

  ambiance(meteo, heure) {
    this.meteo = meteo; this.heure = heure;
    if (!this.ctx) return;
    const p = meteo === 'pluie', n = heure === 'nuit', s = heure === 'soir';
    const v = {
      vagues: p ? 0.14 : 0.32, large: p ? 0.14 : 0.22,
      pluieG: p ? 0.4 : 0, pluieD: p ? 0.4 : 0, pluieSol: p ? 0.55 : 0,
      grillons: p ? 0 : n ? 0.16 : s ? 0.07 : 0, terrasse: p ? 0.04 : n || s ? 0.22 : 0.1,
    };
    for (const [nom, g] of Object.entries(this.volumes)) g.setTargetAtTime(v[nom], this.ctx.currentTime, 0.9);
  }

  get force() { return this.actif === false ? 0 : 0.7 * gain(this.niveaux.general ?? 50); }
  couper(coupe) { this.actif = !coupe; this.sortie?.gain.setTargetAtTime(this.force, this.ctx.currentTime, 0.1); }

  /** Règle un curseur (0 à 100). */
  regler(nom, v) {
    this.niveaux[nom] = v;
    if (!this.ctx) return;
    if (nom === 'general') this.sortie.gain.setTargetAtTime(this.force, this.ctx.currentTime, 0.05);
    else this.bus[nom].gain.setTargetAtTime(gain(v), this.ctx.currentTime, 0.05);
  }

  /** Fait entendre un aperçu quand on bouge le curseur d'un son qui n'est pas en train de jouer. */
  apercu(nom) {
    if (nom === 'pas' || nom === 'general') { this.pas(1.5, false); setTimeout(() => this.pas(1.5, false), 420); }
    if (nom === 'pluie' && this.meteo !== 'pluie') this.suivre('essai', 'pluie', { volume: 0.4, cote: 0, vitesse: 1, coupure: 12000 }, 1.6);
    if (nom === 'trafic') this.suivre('essai', 'roulage', { volume: 0.3, cote: -0.4, vitesse: 1, coupure: 5000 }, 1.6);
    if (nom === 'musique') this.suivre('essai', 'cantina', { volume: 0.22, cote: -0.4, vitesse: 1, coupure: 5000 }, 3);
    if (nom === 'ambiance') this.jouer('mouette', { volume: 0.08, cote: 0.4, coupure: 5000 });
  }

  /** Son continu attaché à un objet ; à rappeler à chaque image, il s'éteint tout seul sinon. */
  suivre(id, nom, { volume, cote, vitesse = 1, coupure = 20000 }, duree = 0.35) {
    const c = this.ctx, b = this.tampons?.[nom];
    if (!b || c.state !== 'running') return;
    let x = this.suivis[id];
    const t = c.currentTime;
    if (!x) {
      if (volume < 0.002) return;
      x = this.suivis[id] = { s: c.createBufferSource(), f: c.createBiquadFilter(), g: c.createGain(), p: c.createStereoPanner(), fin: 0 };
      x.s.buffer = b; x.s.loop = true; x.f.type = 'lowpass'; x.g.gain.value = 0;
      x.f.frequency.value = coupure; x.p.pan.value = cote; x.s.playbackRate.value = vitesse;
      x.s.connect(x.f).connect(x.g).connect(x.p).connect(this.bus[groupe(nom)]);
      x.s.start(0, t % b.duration); // même musique partout : jamais décalée d'un haut-parleur à l'autre
    }
    x.fin = Math.max(x.fin, t + duree);
    x.g.gain.setTargetAtTime(volume, t, 0.08); x.p.pan.setTargetAtTime(cote, t, 0.08); x.f.frequency.setTargetAtTime(coupure, t, 0.1); x.s.playbackRate.setTargetAtTime(vitesse, t, 0.1);
  }
  menage() {
    const t = this.ctx.currentTime;
    for (const [id, x] of Object.entries(this.suivis)) if (t > x.fin) { x.g.gain.setTargetAtTime(0, t, 0.12); x.s.stop(t + 0.8); delete this.suivis[id]; }
  }

  /** Joue un enregistrement court tiré au hasard, jamais deux fois le même de suite. */
  jouer(nom, { volume, cote = 0, vitesse = 1, coupure = 20000, retard = 0 }) {
    const l = this.courts?.[nom], c = this.ctx;
    if (!l?.length || c.state !== 'running') return;
    let n; do n = Math.floor(Math.random() * l.length); while (n === this.dernier[nom] && l.length > 1);
    this.dernier[nom] = n;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), pan = c.createStereoPanner();
    s.buffer = l[n]; s.playbackRate.value = vitesse; f.type = 'lowpass'; f.frequency.value = coupure; g.gain.value = volume; pan.pan.value = cote;
    s.connect(f).connect(g).connect(pan).connect(this.bus[groupe(nom)]);
    s.start(c.currentTime + retard);
  }

  /** Une foulée souple sur les pavés ; un peu d'eau sous la semelle quand le sol est mouillé. */
  pas(v, mouille) {
    this.pied = !this.pied;
    const court = v > 2, cote = this.pied ? 0.12 : -0.12;
    this.jouer('pas', { volume: (court ? 0.5 : 0.34) * alea(0.75, 1.1), cote, vitesse: alea(0.86, 1.02), coupure: court ? 2000 : 1500 });
    if (mouille) this.jouer('flaque', { volume: (court ? 0.14 : 0.08) * alea(0.5, 1.2), cote, vitesse: alea(0.9, 1.25), coupure: 4200 });
  }

  tonnerre(retard) { this.jouer('tonnerre', { volume: alea(0.28, 0.5), cote: alea(-0.6, 0.6), vitesse: alea(0.8, 1), coupure: 1800, retard }); }

  mouette() {
    setTimeout(() => this.mouette(), alea(8000, 22000));
    if (this.meteo === 'pluie' || this.heure === 'nuit') return;
    const cote = alea(0.1, 0.9);
    for (let i = 0, n = 1 + Math.floor(Math.random() * 3); i < n; i++) this.jouer('mouette', { volume: alea(0.03, 0.09), cote, vitesse: alea(0.9, 1.05), coupure: 5000, retard: i * alea(0.5, 0.9) });
  }

  /** Grosses gouttes toutes proches, tombant des palmes, à gauche comme à droite. */
  goutte() {
    setTimeout(() => this.goutte(), alea(40, 260));
    if (this.meteo !== 'pluie' || this.ctx.state !== 'running') return;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(), pan = c.createStereoPanner(), f = alea(700, 2300);
    pan.pan.value = alea(-1, 1);
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * alea(1.2, 1.7), t + 0.03);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(alea(0.003, 0.016), t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + alea(0.03, 0.07));
    o.connect(g).connect(pan).connect(this.bus.pluie); o.start(t); o.stop(t + 0.09);
  }
}
