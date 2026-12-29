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

const alea = (a, b) => a + Math.random() * (b - a);
const COURTS = { pas: [pas0, pas1, pas2, pas3, pas4, pas5], flaque: [flaque0, flaque1, flaque2], mouette: [mouette0, mouette1, mouette2], tonnerre: [tonnerre0, tonnerre1, tonnerre2] };
// Boucles : fichier, position gauche-droite, filtre, décalage de départ (s).
const BOUCLES = {
  vagues: [vagues, 0.45, 9000, 0], large: [vagues, -0.1, 420, 21],
  pluieG: [pluie, -0.85, 16000, 0], pluieD: [pluie, 0.85, 16000, 19], pluieSol: [pluie, 0, 900, 9],
  grillons: [grillons, -0.5, 9000, 0], terrasse: [terrasse, -0.7, 2600, 0],
};

export class Son {
  demarrer() {
    if (this.ctx) return this.ctx.resume();
    const c = this.ctx = new AudioContext();
    this.sortie = c.createGain();
    this.sortie.gain.value = this.actif === false ? 0 : 0.7;
    this.sortie.connect(c.createDynamicsCompressor()).connect(c.destination);
    this.courts = {}; this.volumes = {}; this.dernier = {};
    const charger = (u) => fetch(u).then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b));
    for (const [nom, l] of Object.entries(COURTS)) {
      this.courts[nom] = [];
      for (const u of l) charger(u).then((b) => this.courts[nom].push(b)).catch((e) => console.warn(`Son illisible : ${nom}`, e));
    }
    for (const [nom, [u, cote, coupure, debut]] of Object.entries(BOUCLES)) {
      const g = c.createGain(), pan = c.createStereoPanner(), f = c.createBiquadFilter();
      g.gain.value = 0; pan.pan.value = cote; f.type = 'lowpass'; f.frequency.value = coupure;
      f.connect(g).connect(pan).connect(this.sortie);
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
      vagues: p ? 0.4 : 0.8, large: 0.55,
      pluieG: p ? 0.95 : 0, pluieD: p ? 0.95 : 0, pluieSol: p ? 1.3 : 0,
      grillons: p ? 0 : n ? 0.28 : s ? 0.12 : 0, terrasse: p ? 0.05 : n || s ? 0.32 : 0.12,
    };
    for (const [nom, g] of Object.entries(this.volumes)) g.setTargetAtTime(v[nom], this.ctx.currentTime, 0.9);
  }

  couper(coupe) {
    this.actif = !coupe;
    this.sortie?.gain.setTargetAtTime(coupe ? 0 : 0.7, this.ctx.currentTime, 0.1);
  }

  /** Joue un enregistrement court tiré au hasard, jamais deux fois le même de suite. */
  jouer(nom, { volume, cote = 0, vitesse = 1, coupure = 20000, retard = 0 }) {
    const l = this.courts?.[nom], c = this.ctx;
    if (!l?.length || c.state !== 'running') return;
    let n; do n = Math.floor(Math.random() * l.length); while (n === this.dernier[nom] && l.length > 1);
    this.dernier[nom] = n;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), pan = c.createStereoPanner();
    s.buffer = l[n]; s.playbackRate.value = vitesse; f.type = 'lowpass'; f.frequency.value = coupure; g.gain.value = volume; pan.pan.value = cote;
    s.connect(f).connect(g).connect(pan).connect(this.sortie);
    s.start(c.currentTime + retard);
  }

  /** Une foulée souple sur les pavés ; un peu d'eau sous la semelle quand le sol est mouillé. */
  pas(v, mouille) {
    this.pied = !this.pied;
    const court = v > 2, cote = this.pied ? 0.12 : -0.12;
    this.jouer('pas', { volume: (court ? 0.34 : 0.22) * alea(0.75, 1.1), cote, vitesse: alea(0.86, 1.02), coupure: court ? 2000 : 1500 });
    if (mouille) this.jouer('flaque', { volume: (court ? 0.11 : 0.06) * alea(0.5, 1.2), cote, vitesse: alea(0.9, 1.25), coupure: 4200 });
  }

  tonnerre(retard) { this.jouer('tonnerre', { volume: alea(0.45, 0.85), cote: alea(-0.6, 0.6), vitesse: alea(0.8, 1), coupure: 1800, retard }); }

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
    o.connect(g).connect(pan).connect(this.sortie); o.start(t); o.stop(t + 0.09);
  }
}
