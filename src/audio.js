/** Procedural Web Audio API Sound Engine */
import { PENTATONIC_HZ } from './config.js';

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.muted = false;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.72;
      this.master.connect(this.ctx.destination);
      this._buildNoiseBuffer();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _buildNoiseBuffer() {
    const len = Math.floor(this.ctx.sampleRate * 0.6);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  setMuted(flag) {
    this.muted = flag;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(flag ? 0 : 0.72, this.ctx.currentTime, 0.015);
    }
  }

  playLaunch(isGold = false, isNoBird = false) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const clickOsc = this.ctx.createOscillator();
    const clickGain = this.ctx.createGain();
    clickOsc.type = 'square';
    clickOsc.frequency.setValueAtTime(isNoBird ? 280 : 620, t);
    clickOsc.frequency.exponentialRampToValueAtTime(160, t + 0.032);
    clickGain.gain.setValueAtTime(0.18, t);
    clickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.038);
    clickOsc.connect(clickGain).connect(this.master);
    clickOsc.start(t);
    clickOsc.stop(t + 0.04);

    const zingOsc = this.ctx.createOscillator();
    const zingFilter = this.ctx.createBiquadFilter();
    const zingGain = this.ctx.createGain();
    zingOsc.type = 'sawtooth';
    zingOsc.frequency.setValueAtTime(isNoBird ? 190 : 340, t + 0.02);
    zingOsc.frequency.exponentialRampToValueAtTime(isGold ? 1480 : (isNoBird ? 260 : 940), t + 0.14);
    zingFilter.type = 'bandpass';
    zingFilter.frequency.setValueAtTime(isGold ? 1600 : 1100, t + 0.02);
    zingFilter.Q.value = 4.0;
    zingGain.gain.setValueAtTime(0.001, t + 0.015);
    zingGain.gain.linearRampToValueAtTime(0.14, t + 0.04);
    zingGain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    zingOsc.connect(zingFilter).connect(zingGain).connect(this.master);
    zingOsc.start(t + 0.015);
    zingOsc.stop(t + 0.17);
  }

  playShot(isFever = false) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(isFever ? 1550 : 1250, t);
    bp.frequency.exponentialRampToValueAtTime(320, t + 0.18);
    bp.Q.value = 0.85;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3800, t);
    lp.frequency.exponentialRampToValueAtTime(650, t + 0.22);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.75, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    src.connect(bp).connect(lp).connect(nGain).connect(this.master);
    src.start(t);
    src.stop(t + 0.25);

    const bass = this.ctx.createOscillator();
    const bGain = this.ctx.createGain();
    bass.type = 'triangle';
    bass.frequency.setValueAtTime(92, t);
    bass.frequency.exponentialRampToValueAtTime(30, t + 0.14);
    bGain.gain.setValueAtTime(0.85, t);
    bGain.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
    bass.connect(bGain).connect(this.master);
    bass.start(t);
    bass.stop(t + 0.18);
  }

  playHit(comboIndex, isDusted, isGold) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2600, t);
    const cGain = this.ctx.createGain();
    cGain.gain.setValueAtTime(isDusted ? 0.42 : 0.30, t);
    cGain.gain.exponentialRampToValueAtTime(0.001, t + (isDusted ? 0.14 : 0.09));
    src.connect(hp).connect(cGain).connect(this.master);
    src.start(t);
    src.stop(t + 0.15);

    const noteHz = PENTATONIC_HZ[Math.min(Math.max(comboIndex, 0), PENTATONIC_HZ.length - 1)];
    const chime = this.ctx.createOscillator();
    const chimeGain = this.ctx.createGain();
    chime.type = isDusted ? 'triangle' : 'sine';
    chime.frequency.setValueAtTime(noteHz, t);
    chimeGain.gain.setValueAtTime(0.26, t);
    chimeGain.gain.exponentialRampToValueAtTime(0.001, t + (isDusted ? 0.30 : 0.22));
    chime.connect(chimeGain).connect(this.master);
    chime.start(t);
    chime.stop(t + 0.32);

    if (isDusted || isGold) {
      const spark = this.ctx.createOscillator();
      const sGain = this.ctx.createGain();
      spark.type = 'square';
      spark.frequency.setValueAtTime(noteHz * 1.5, t + 0.045);
      if (isGold) spark.frequency.setValueAtTime(noteHz * 2.0, t + 0.095);
      sGain.gain.setValueAtTime(0.11, t + 0.045);
      sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      spark.connect(sGain).connect(this.master);
      spark.start(t + 0.045);
      spark.stop(t + 0.28);
    }
  }

  playReload() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const clink = (offset, baseHz) => {
      const o1 = this.ctx.createOscillator(), o2 = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o1.type = 'sine';
      o2.type = 'triangle';
      o1.frequency.setValueAtTime(baseHz, t + offset);
      o2.frequency.setValueAtTime(baseHz * 1.62, t + offset);
      g.gain.setValueAtTime(0.13, t + offset);
      g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.11);
      o1.connect(g); o2.connect(g); g.connect(this.master);
      o1.start(t + offset); o2.start(t + offset);
      o1.stop(t + offset + 0.12); o2.stop(t + offset + 0.12);
    };
    clink(0.05, 2450);
    clink(0.16, 2720);

    const snap = this.ctx.createOscillator();
    const sFilter = this.ctx.createBiquadFilter();
    const sGain = this.ctx.createGain();
    snap.type = 'square';
    snap.frequency.setValueAtTime(340, t + 0.34);
    snap.frequency.exponentialRampToValueAtTime(110, t + 0.39);
    sFilter.type = 'bandpass';
    sFilter.frequency.value = 780;
    sGain.gain.setValueAtTime(0.24, t + 0.34);
    sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.40);
    snap.connect(sFilter).connect(sGain).connect(this.master);
    snap.start(t + 0.34);
    snap.stop(t + 0.41);
  }

  playMiss() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const thud = this.ctx.createOscillator();
    const tGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(115, t);
    thud.frequency.exponentialRampToValueAtTime(38, t + 0.12);
    tGain.gain.setValueAtTime(0.32, t);
    tGain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    thud.connect(tGain).connect(this.master);
    thud.start(t);
    thud.stop(t + 0.15);

    const caw = (offset, fStart, fEnd) => {
      const osc = this.ctx.createOscillator(), flt = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(fStart, t + offset);
      osc.frequency.linearRampToValueAtTime(fEnd, t + offset + 0.10);
      flt.type = 'bandpass';
      flt.frequency.value = 1150;
      flt.Q.value = 3.2;
      g.gain.setValueAtTime(0.001, t + offset);
      g.gain.linearRampToValueAtTime(0.11, t + offset + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.12);
      osc.connect(flt).connect(g).connect(this.master);
      osc.start(t + offset);
      osc.stop(t + offset + 0.13);
    };
    caw(0.14, 560, 440);
    caw(0.31, 520, 400);
  }

  playNoBirdError() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const o1 = this.ctx.createOscillator(), o2 = this.ctx.createOscillator(), g = this.ctx.createGain();
    o1.type = 'sawtooth';
    o2.type = 'square';
    o1.frequency.setValueAtTime(175, t);
    o1.frequency.linearRampToValueAtTime(98, t + 0.30);
    o2.frequency.setValueAtTime(164, t);
    o2.frequency.linearRampToValueAtTime(91, t + 0.30);
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
    o1.connect(g); o2.connect(g); g.connect(this.master);
    o1.start(t); o2.start(t);
    o1.stop(t + 0.35); o2.stop(t + 0.35);
  }

  playFeverStart() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((hz, idx) => {
      const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
      osc.type = 'square';
      const st = t + idx * 0.055;
      osc.frequency.setValueAtTime(hz, st);
      g.gain.setValueAtTime(0.14, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.18);
      osc.connect(g).connect(this.master);
      osc.start(st);
      osc.stop(st + 0.19);
    });
  }

  playRoundClear() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((hz, idx) => {
      const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
      osc.type = 'triangle';
      const st = t + idx * 0.09;
      osc.frequency.setValueAtTime(hz, st);
      g.gain.setValueAtTime(0.20, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.28);
      osc.connect(g).connect(this.master);
      osc.start(st);
      osc.stop(st + 0.30);
    });
  }

  playGameOver() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = [392, 349.23, 311.13, 261.63];
    notes.forEach((hz, idx) => {
      const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
      osc.type = 'sawtooth';
      const st = t + idx * 0.14;
      osc.frequency.setValueAtTime(hz, st);
      g.gain.setValueAtTime(0.15, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.32);
      osc.connect(g).connect(this.master);
      osc.start(st);
      osc.stop(st + 0.34);
    });
  }
}