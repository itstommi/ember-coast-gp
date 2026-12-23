// audio.js — all sound is synthesised with WebAudio (no external assets).
// Engine hum follows speed; beeps, pickups, boosts and spin-outs are tiny
// oscillator/noise recipes. Starts on first user gesture; M mutes.
export class SoundEngine {
  constructor() {
    this.ctx = null; this.muted = false;
    this.engineOsc = null; this.engineGain = null;
  }
  ensureStarted() {
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    // engine: sawtooth + lowpass, pitch tracks speed
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth'; this.engineOsc.frequency.value = 55;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 620;
    this.engineGain = this.ctx.createGain(); this.engineGain.gain.value = 0;
    this.engineOsc.connect(filter).connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
  }
  setEngine(speedRatio, boosting) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(52 + speedRatio * 165 + (boosting ? 40 : 0), t, 0.06);
    this.engineGain.gain.setTargetAtTime(0.028 + speedRatio * 0.05, t, 0.09);
  }
  silenceEngine() {
    if (this.ctx) this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
  }
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
  tone(freq, dur = 0.15, type = 'square', vol = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }
  noise(dur = 0.3, vol = 0.14, freq = 900) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * dur, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = this.ctx.createBufferSource(); src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = freq;
    const gain = this.ctx.createGain(); gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t0);
  }
  countdownBeep(final) { this.tone(final ? 880 : 440, final ? 0.5 : 0.22, 'square', 0.2); }
  pickup() { this.tone(660, 0.1, 'square', 0.14); this.tone(990, 0.16, 'square', 0.14, null, 0.09); }
  boost() { this.noise(0.55, 0.16, 1400); this.tone(300, 0.5, 'sawtooth', 0.07, 900); }
  shieldUp() { this.tone(520, 0.3, 'sine', 0.18, 1040); }
  launch() { this.noise(0.4, 0.14, 2000); this.tone(700, 0.35, 'sawtooth', 0.08, 1600); }
  spinOut() { this.tone(800, 0.7, 'square', 0.13, 140); this.noise(0.5, 0.1, 500); }
  bump() { this.noise(0.12, 0.12, 300); }
  lap() { this.tone(784, 0.14, 'square', 0.15); this.tone(1046, 0.22, 'square', 0.15, null, 0.13); }
  fanfare() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.32, 'square', 0.16, null, i * 0.16));
    this.tone(1318, 0.7, 'square', 0.16, null, 0.68);
  }
}
