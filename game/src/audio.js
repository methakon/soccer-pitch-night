// Every sound is synthesised in the browser with the WebAudio API, so the game ships no audio
// files. A whistle, a boot on the ball, a net ripple and a crowd that swells when the ball
// crosses the line. Nothing plays until the first key press or click.

export class MatchAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.crowdGain = null;
    this.crowdNoise = null;
  }

  // Called from the first user gesture; browsers block audio before one.
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this._startCrowd();
  }

  setMuted(on) {
    this.muted = on;
    if (this.master) this.master.gain.setTargetAtTime(on ? 0 : 0.5, this.ctx.currentTime, 0.05);
  }

  // A low bed of filtered noise, gently modulated: the ground hum of a night crowd.
  _startCrowd() {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 620;
    bp.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.value = 0.055;
    src.connect(bp).connect(gain).connect(this.master);
    src.start();
    this.crowdGain = gain;
    this.crowdNoise = src;
  }

  _env(node, when, attack, hold, release, peak) {
    const g = node.gain;
    g.setValueAtTime(0.0001, when);
    g.exponentialRampToValueAtTime(peak, when + attack);
    g.setValueAtTime(peak, when + attack + hold);
    g.exponentialRampToValueAtTime(0.0001, when + attack + hold + release);
  }

  kick(power = 0.6) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(150 + power * 80, t);
    osc.frequency.exponentialRampToValueAtTime(60, t + 0.09);
    const g = ctx.createGain();
    this._env(g, t, 0.004, 0.01, 0.11, 0.22 + power * 0.2);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  pass() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.exponentialRampToValueAtTime(240, t + 0.08);
    const g = ctx.createGain();
    this._env(g, t, 0.003, 0.006, 0.07, 0.12);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.14);
  }

  whistle(long = false) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    for (const [f, d] of [[2100, 0.0], [2650, 0.012]]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + d);
      osc.frequency.linearRampToValueAtTime(f * 1.03, t + d + 0.1);
      const g = ctx.createGain();
      this._env(g, t + d, 0.01, long ? 0.45 : 0.12, 0.12, 0.16);
      osc.connect(g).connect(this.master);
      osc.start(t + d);
      osc.stop(t + d + (long ? 0.9 : 0.4));
    }
  }

  goal() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    // A rising three-note phrase and a crowd surge, all synthetic.
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = i % 2 ? 'triangle' : 'square';
      osc.frequency.setValueAtTime(f, t + i * 0.11);
      const g = ctx.createGain();
      this._env(g, t + i * 0.11, 0.01, 0.12, 0.35, 0.10);
      osc.connect(g).connect(this.master);
      osc.start(t + i * 0.11);
      osc.stop(t + i * 0.11 + 0.6);
    });
    if (this.crowdGain) {
      const g = this.crowdGain.gain;
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      g.linearRampToValueAtTime(0.34, t + 0.35);
      g.setTargetAtTime(0.055, t + 1.6, 0.9);
    }
  }

  cheer(amount = 1) {
    if (!this.ctx || this.muted || !this.crowdGain) return;
    const t = this.ctx.currentTime;
    const g = this.crowdGain.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(Math.max(g.value, 0.05), t);
    g.linearRampToValueAtTime(0.06 + 0.16 * amount, t + 0.25);
    g.setTargetAtTime(0.055, t + 0.9, 0.8);
  }

  ooh() {
    if (!this.ctx || this.muted || !this.crowdGain) return;
    const t = this.ctx.currentTime;
    const g = this.crowdGain.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0.16, t + 0.12);
    g.setTargetAtTime(0.055, t + 0.5, 0.4);
  }

  post() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(880, t);
    osc.frequency.exponentialRampToValueAtTime(180, t + 0.12);
    const g = ctx.createGain();
    this._env(g, t, 0.002, 0.01, 0.22, 0.16);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.3);
  }
}
