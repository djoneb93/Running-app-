// Ambiance sonore entièrement synthétisée : vent, vagues, pluie, oiseaux, pas.
export class Son {
  demarrer() {
    if (this.ctx) return this.ctx.resume();
    const c = this.ctx = new AudioContext();
    this.sortie = c.createGain();
    this.sortie.gain.value = this.actif === false ? 0 : 0.6;
    this.sortie.connect(c.destination);
    this.bruit = c.createBuffer(1, c.sampleRate * 4, c.sampleRate);
    const d = this.bruit.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.vent = this.nappe('lowpass', 380, 0.09, 0.11);
    this.vagues = this.nappe('lowpass', 620, 0, 0.13);
    this.pluie = this.nappe('highpass', 2200, 0, 0.3);
    this.oiseau();
    this.ambiance(this.lieu, this.meteo);
  }

  nappe(type, freq, volume, vitesse) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), houle = c.createGain(), g = c.createGain();
    s.buffer = this.bruit; s.loop = true;
    f.type = type; f.frequency.value = freq;
    houle.gain.value = 0.65; g.gain.value = volume;
    const o = c.createOscillator(), p = c.createGain();
    o.frequency.value = vitesse; p.gain.value = 0.3;
    o.connect(p).connect(houle.gain);
    s.connect(f).connect(houle).connect(g).connect(this.sortie);
    s.start(); o.start();
    return g.gain;
  }

  ambiance(lieu, meteo) {
    this.lieu = lieu; this.meteo = meteo;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.vagues.setTargetAtTime(lieu === 'mer' ? 0.34 : 0, t, 0.8);
    this.vent.setTargetAtTime(lieu === 'montagne' ? 0.17 : 0.08, t, 0.8);
    this.pluie.setTargetAtTime(meteo === 'pluie' ? 0.09 : 0, t, 0.8);
  }

  couper(coupe) {
    this.actif = !coupe;
    this.sortie?.gain.setTargetAtTime(coupe ? 0 : 0.6, this.ctx.currentTime, 0.1);
  }

  pas(v) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.bruit;
    f.type = 'bandpass'; f.frequency.value = 480 + Math.random() * 380; f.Q.value = 0.8;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v > 2 ? 0.22 : 0.12, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    s.connect(f).connect(g).connect(this.sortie);
    s.start(t, Math.random() * 3, 0.2);
  }

  oiseau() {
    setTimeout(() => this.oiseau(), 2500 + Math.random() * 7000);
    if (this.meteo === 'pluie' || this.ctx.state !== 'running') return;
    const c = this.ctx, pan = c.createStereoPanner(), base = 2300 + Math.random() * 2000, n = 2 + Math.floor(Math.random() * 5);
    pan.pan.value = Math.random() * 1.6 - 0.8;
    pan.connect(this.sortie);
    for (let i = 0; i < n; i++) {
      const t = c.currentTime + i * (0.13 + Math.random() * 0.05), o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(base * (1 + Math.random() * 0.25), t);
      o.frequency.exponentialRampToValueAtTime(base * (0.8 + Math.random() * 0.5), t + 0.09);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.022, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      o.connect(g).connect(pan);
      o.start(t); o.stop(t + 0.12);
    }
  }
}
