// Pas enregistrés (Kenney, CC0) et ambiance de bord de mer synthétisée vague par vague.
import b0 from '../assets/sons/beton0.ogg';
import b1 from '../assets/sons/beton1.ogg';
import b2 from '../assets/sons/beton2.ogg';
import b3 from '../assets/sons/beton3.ogg';
import b4 from '../assets/sons/beton4.ogg';

const alea = (a, b) => a + Math.random() * (b - a);

export class Son {
  demarrer() {
    if (this.ctx) return this.ctx.resume();
    const c = this.ctx = new AudioContext();
    this.sortie = c.createGain();
    this.sortie.gain.value = this.actif === false ? 0 : 0.8;
    const lim = c.createDynamicsCompressor();
    this.sortie.connect(lim).connect(c.destination);
    this.bruit = c.createBuffer(1, c.sampleRate * 6, c.sampleRate);
    const d = this.bruit.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.vent = this.nappe('lowpass', 420, 0.035, 0.09, -0.3);
    this.palmes = this.nappe('bandpass', 4200, 0.012, 0.13, -0.4);
    this.large = this.nappe('lowpass', 260, 0.16, 0.05, 0.4);
    this.pluie = this.nappe('highpass', 2600, 0, 0.3, 0);
    this.pas_ = [];
    for (const u of [b0, b1, b2, b3, b4]) fetch(u).then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b)).then((b) => this.pas_.push(b)).catch((e) => console.warn('Son de pas illisible', e));
    this.vague(); this.mouette();
    this.ambiance(this.meteo);
  }

  source(duree) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.bruit;
    if (duree) { s.loop = true; s.start(0, Math.random() * 5); s.stop(this.ctx.currentTime + duree); }
    return s;
  }

  nappe(type, freq, volume, vitesse, cote) {
    const c = this.ctx, s = this.source(), f = c.createBiquadFilter(), houle = c.createGain(), g = c.createGain(), pan = c.createStereoPanner();
    s.loop = true; f.type = type; f.frequency.value = freq; pan.pan.value = cote;
    houle.gain.value = 0.65; g.gain.value = volume;
    const o = c.createOscillator(), p = c.createGain();
    o.frequency.value = vitesse; p.gain.value = 0.3;
    o.connect(p).connect(houle.gain);
    s.connect(f).connect(houle).connect(g).connect(pan).connect(this.sortie);
    s.start(); o.start();
    return g.gain;
  }

  /** Une vague : montée grave, déferlement plus clair, puis pétillement du ressac. La mer est à droite. */
  vague() {
    setTimeout(() => this.vague(), alea(3200, 6500));
    if (this.ctx.state !== 'running') return;
    const c = this.ctx, t = c.currentTime, force = alea(0.5, 1), monte = alea(1.4, 2.4), L = monte + alea(3.5, 5.5), pan = c.createStereoPanner();
    pan.pan.setValueAtTime(alea(0.35, 0.8), t); pan.pan.linearRampToValueAtTime(alea(0.3, 0.85), t + L);
    pan.connect(this.sortie);
    for (const [type, f0, f1, f2, vol, att] of [['lowpass', 180, 1100, 260, 0.2, monte], ['bandpass', 900, 2300, 1300, 0.075, monte * 1.12], ['highpass', 5200, 4200, 6500, 0.022, monte * 1.5]]) {
      const s = this.source(L + 0.2), f = c.createBiquadFilter(), g = c.createGain();
      f.type = type; f.Q.value = 0.4;
      f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + att); f.frequency.exponentialRampToValueAtTime(f2, t + L);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * force, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + L);
      s.connect(f).connect(g).connect(pan);
    }
  }

  ambiance(meteo) {
    this.meteo = meteo;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.vent.setTargetAtTime(meteo === 'pluie' ? 0.07 : 0.035, t, 0.8);
    this.pluie.setTargetAtTime(meteo === 'pluie' ? 0.06 : 0, t, 0.8);
  }

  couper(coupe) {
    this.actif = !coupe;
    this.sortie?.gain.setTargetAtTime(coupe ? 0 : 0.8, this.ctx.currentTime, 0.1);
  }

  /** Un pas : enregistrement varié en hauteur et en volume, appui sourd, léger frottement de semelle. */
  pas(v, mouille) {
    if (!this.pas_?.length) return;
    const c = this.ctx, t = c.currentTime, court = v > 2, pan = c.createStereoPanner();
    this.pied = !this.pied;
    pan.pan.value = this.pied ? 0.14 : -0.14;
    pan.connect(this.sortie);
    let n; do n = Math.floor(Math.random() * this.pas_.length); while (n === this.dernier && this.pas_.length > 1);
    this.dernier = n;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.pas_[n]; s.playbackRate.value = alea(0.86, 1) * (court ? 0.92 : 1);
    f.type = 'lowpass'; f.frequency.value = court ? 3600 : 2600;
    g.gain.value = (court ? 0.6 : 0.36) * alea(0.8, 1.1);
    s.connect(f).connect(g).connect(pan); s.start(t);
    const o = c.createOscillator(), go = c.createGain(); // poids du corps
    o.frequency.setValueAtTime(court ? 105 : 85, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.09);
    go.gain.setValueAtTime(court ? 0.2 : 0.08, t); go.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(go).connect(pan); o.start(t); o.stop(t + 0.13);
    const r = this.source(0.3), fr = c.createBiquadFilter(), gr = c.createGain(), d = court ? 0.05 : 0.12; // semelle
    fr.type = 'bandpass'; fr.frequency.value = mouille ? 3400 : 2100; fr.Q.value = 0.7;
    gr.gain.setValueAtTime(0.0001, t); gr.gain.exponentialRampToValueAtTime(mouille ? 0.07 : 0.022, t + d); gr.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.12);
    r.connect(fr).connect(gr).connect(pan);
  }

  mouette() {
    setTimeout(() => this.mouette(), alea(9000, 24000));
    if (this.meteo === 'pluie' || this.ctx.state !== 'running') return;
    const c = this.ctx, pan = c.createStereoPanner(), base = alea(1050, 1400), n = 2 + Math.floor(Math.random() * 4), f = c.createBiquadFilter(), vol = alea(0.003, 0.009);
    pan.pan.value = alea(0, 0.9); f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 0.8;
    f.connect(pan).connect(this.sortie);
    for (let i = 0; i < n; i++) {
      const t = c.currentTime + i * 0.36, o = c.createOscillator(), g = c.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(base * 0.8, t); o.frequency.exponentialRampToValueAtTime(base * 1.25, t + 0.07); o.frequency.exponentialRampToValueAtTime(base * 0.72, t + 0.29);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.31);
      o.connect(g).connect(f); o.start(t); o.stop(t + 0.33);
    }
  }
}
