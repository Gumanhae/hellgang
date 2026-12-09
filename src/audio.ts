import { MUTE_KEY } from './config';

/** All sounds are synthesized; no audio files. */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private noiseBuf!: AudioBuffer;
  muted = localStorage.getItem(MUTE_KEY) === '1';

  private musicOn = false;
  private nextNoteTime = 0;
  private step = 0;
  private schedTimer: number | undefined;

  /** Must be called from a user gesture. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.8;
      this.master.connect(this.ctx.destination);
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.connect(this.master);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.22;
      this.musicBus.connect(this.master);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.8, this.ctx.currentTime, 0.02);
    return this.muted;
  }

  // ---------- primitives ----------
  private tone(freq: number, dur: number, type: OscillatorType, vol: number, when = 0, bus?: GainNode, slideTo?: number) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + when;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus ?? this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(dur: number, vol: number, filterFreq: number, type: BiquadFilterType = 'lowpass', when = 0, bus?: GainNode) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + when;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = filterFreq;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(bus ?? this.sfxBus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  // ---------- sfx ----------
  bell() {
    for (const w of [0, 0.13]) {
      this.tone(2350, 0.35, 'sine', 0.22, w);
      this.tone(3520, 0.25, 'sine', 0.08, w);
    }
  }

  horn() {
    this.tone(415, 0.5, 'sawtooth', 0.12);
    this.tone(523, 0.5, 'sawtooth', 0.1);
    this.tone(415, 0.35, 'sawtooth', 0.12, 0.55);
    this.tone(523, 0.35, 'sawtooth', 0.1, 0.55);
  }

  shutter() {
    this.noise(0.04, 0.25, 4000, 'highpass');
    this.noise(0.05, 0.2, 3000, 'highpass', 0.07);
  }

  /** Squealing bike brakes. */
  screech() {
    this.tone(2300, 0.45, 'sawtooth', 0.045, 0, undefined, 1700);
    this.tone(2900, 0.4, 'square', 0.025, 0.02, undefined, 2200);
  }

  /** A pigeon flock taking off. */
  flutter() {
    for (let i = 0; i < 5; i++) this.noise(0.12, 0.12, 1400 + i * 200, 'bandpass', i * 0.06);
  }

  whoosh() {
    this.noise(0.35, 0.25, 900, 'bandpass');
  }

  hiyah() {
    this.tone(520, 0.25, 'square', 0.08, 0, undefined, 900);
  }

  bark() {
    this.tone(700, 0.08, 'square', 0.08, 0, undefined, 380);
    this.tone(700, 0.08, 'square', 0.08, 0.14, undefined, 380);
  }

  crash() {
    this.noise(0.6, 0.6, 1800);
    this.tone(120, 0.5, 'sine', 0.6, 0, undefined, 35);
    this.tone(880, 0.6, 'triangle', 0.12, 0.05, undefined, 110);
  }

  /** A pile-up somewhere up the road: muffled crunch and a bell knocked ringing. */
  crashFar() {
    this.noise(0.5, 0.28, 900);
    this.tone(140, 0.4, 'sine', 0.25, 0, undefined, 50);
    this.tone(2350, 0.5, 'sine', 0.06, 0.12);
    this.noise(0.3, 0.15, 2400, 'bandpass', 0.18);
  }

  /** Head knock: the helmet takes the hit. */
  bonk() {
    this.tone(320, 0.25, 'triangle', 0.3, 0, undefined, 110);
    this.noise(0.12, 0.3, 1500);
    this.tone(1600, 0.2, 'sine', 0.06, 0.05);
  }

  /** Item picked up: a quick rising arpeggio. */
  pickup() {
    [660, 880, 1175, 1568].forEach((f, i) => this.tone(f, 0.16, 'sine', 0.14, i * 0.06));
  }

  /** Race marshal's whistle. */
  whistle() {
    this.tone(2700, 0.18, 'square', 0.05, 0, undefined, 2900);
    this.tone(2700, 0.45, 'square', 0.05, 0.24, undefined, 2900);
  }

  gameOverJingle() {
    [523, 466, 392, 330].forEach((f, i) => this.tone(f, 0.28, 'triangle', 0.16, 0.5 + i * 0.2));
  }

  // ---------- music: a tiny cheerful loop (C - Am - F - G) ----------
  startMusic() {
    if (!this.ctx || this.musicOn) return;
    this.musicOn = true;
    this.step = 0;
    this.nextNoteTime = this.ctx.currentTime + 0.1;
    this.schedTimer = window.setInterval(() => this.schedule(), 50);
  }

  stopMusic() {
    this.musicOn = false;
    if (this.schedTimer !== undefined) window.clearInterval(this.schedTimer);
    this.schedTimer = undefined;
  }

  private schedule() {
    const c = this.ctx;
    if (!c) return;
    const stepDur = 60 / 132 / 2; // eighth notes @132bpm
    const chords = [
      [261.6, 329.6, 392.0],
      [220.0, 261.6, 329.6],
      [174.6, 220.0, 261.6],
      [196.0, 246.9, 293.7],
    ];
    const melody = [0, 1, 2, 1, 2, 0, 1, 2];
    while (this.nextNoteTime < c.currentTime + 0.15) {
      const when = this.nextNoteTime - c.currentTime;
      const bar = Math.floor(this.step / 8) % 4;
      const s = this.step % 8;
      const chord = chords[bar];
      if (s % 2 === 0) this.tone(chord[0] / 2, stepDur * 1.8, 'triangle', 0.5, when, this.musicBus);
      const octave = this.step % 32 >= 16 ? 4 : 2;
      this.tone(chord[melody[s]] * octave, stepDur * 0.9, 'square', 0.13, when, this.musicBus);
      if (s === 0 || s === 4) this.noise(0.08, 0.25, 160, 'lowpass', when, this.musicBus);
      if (s === 2 || s === 6) this.noise(0.05, 0.12, 6000, 'highpass', when, this.musicBus);
      this.nextNoteTime += stepDur;
      this.step++;
    }
  }
}

export const audio = new SoundEngine();
