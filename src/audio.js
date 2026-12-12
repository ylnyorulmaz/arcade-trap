/** Procedural Web Audio API Sound Engine */
import { PENTATONIC_HZ } from './config.js';

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.compressor = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.paused = false;
    this.activeVoices = 0;
    this.maxVoices = 28;
    this._lastEventAt = Object.create(null);
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.78;

      // Master DynamicsCompressor prevents clipping during Fever rapid-fire & multi-hit bursts
      this.compressor = this.ctx.createDynamicsCompressor();
      const now = this.ctx.currentTime;
      this.compressor.threshold.setValueAtTime(-14, now);
      this.compressor.knee.setValueAtTime(12, now);
      this.compressor.ratio.setValueAtTime(6, now);
      this.compressor.attack.setValueAtTime(0.003, now);
      this.compressor.release.setValueAtTime(0.14, now);

      this.master.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);
      this._buildNoiseBuffer();
    }
    if (this.ctx && !this.paused && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  pause() {
    this.paused = true;
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  resume() {
    this.paused = false;
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _canPlay(eventKey, minGapSec = 0) {
    if (!this.ctx || this.muted || this.paused) return false;
    if (this.activeVoices >= this.maxVoices) return false;
    if (minGapSec > 0) {
      const now = this.ctx.currentTime;
      const last = this._lastEventAt[eventKey] || -Infinity;
      if (now - last < minGapSec) return false;
      this._lastEventAt[eventKey] = now;
    }
    return true;
  }

  _trackVoice(sourceNode) {
    this.activeVoices++;
    sourceNode.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
    };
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
    this.muted = Boolean(flag);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.78, this.ctx.currentTime, 0.015);
    }
  }

  playLaunch(isGold = false, isNoBird = false) {
    if (!this._canPlay('launch', 0.02)) return;
    const t = this.ctx.currentTime;
    const clickOsc = this.ctx.createOscillator();
    const clickGain = this.ctx.createGain();
    clickOsc.type = 'square';
    clickOsc.frequency.setValueAtTime(isNoBird ? 280 : 620, t);
    clickOsc.frequency.exponentialRampToValueAtTime(160, t + 0.032);
    clickGain.gain.setValueAtTime(0.18, t);
    clickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.038);
    clickOsc.connect(clickGain).connect(this.master);
    this._trackVoice(clickOsc);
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
    this._trackVoice(zingOsc);
    zingOsc.start(t + 0.015);
    zingOsc.stop(t + 0.17);
  }

  playShot(isFever = false) {
    if (!this._canPlay('shot', 0.025)) return;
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
    this._trackVoice(src);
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
    this._trackVoice(bass);
    bass.start(t);
    bass.stop(t + 0.18);
  }

  playDryFire() {
    if (!this._canPlay('dryFire', 0.08)) return;
    const t = this.ctx.currentTime;

    // Crisp firing-pin metallic transient
    if (this.noiseBuffer) {
      const clickNoise = this.ctx.createBufferSource();
      clickNoise.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(3200, t);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.28, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.022);
      clickNoise.connect(hp).connect(nGain).connect(this.master);
      this._trackVoice(clickNoise);
      clickNoise.start(t);
      clickNoise.stop(t + 0.026);
    }

    // Hammer metal ping
    const pin = this.ctx.createOscillator();
    const pGain = this.ctx.createGain();
    pin.type = 'triangle';
    pin.frequency.setValueAtTime(2250, t);
    pin.frequency.exponentialRampToValueAtTime(880, t + 0.028);
    pGain.gain.setValueAtTime(0.22, t);
    pGain.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
    pin.connect(pGain).connect(this.master);
    this._trackVoice(pin);
    pin.start(t);
    pin.stop(t + 0.036);

    // Subtle receiver spring knock
    const spring = this.ctx.createOscillator();
    const sGain = this.ctx.createGain();
    spring.type = 'square';
    spring.frequency.setValueAtTime(360, t + 0.004);
    spring.frequency.exponentialRampToValueAtTime(140, t + 0.034);
    sGain.gain.setValueAtTime(0.11, t + 0.004);
    sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.038);
    spring.connect(sGain).connect(this.master);
    this._trackVoice(spring);
    spring.start(t + 0.004);
    spring.stop(t + 0.042);
  }

  playHit(comboIndex, isDusted, isGold) {
    if (!this._canPlay('hit', 0.018)) return;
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
    this._trackVoice(src);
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
    this._trackVoice(chime);
    chime.start(t);
    chime.stop(t + 0.32);

    if (isDusted || isGold) {
      // Punchy sub-bass thump for crisp DUSTED! / GOLD tactile satisfaction
      const sub = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(isGold ? 148 : 132, t);
      sub.frequency.exponentialRampToValueAtTime(46, t + 0.085);
      subGain.gain.setValueAtTime(0.24, t);
      subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
      sub.connect(subGain).connect(this.master);
      this._trackVoice(sub);
      sub.start(t);
      sub.stop(t + 0.10);

      // Warm harmonic shimmer overtone
      const shimmer = this.ctx.createOscillator();
      const shGain = this.ctx.createGain();
      shimmer.type = 'triangle';
      shimmer.frequency.setValueAtTime(noteHz * 2.0, t + 0.02);
      shGain.gain.setValueAtTime(0.095, t + 0.02);
      shGain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      shimmer.connect(shGain).connect(this.master);
      this._trackVoice(shimmer);
      shimmer.start(t + 0.02);
      shimmer.stop(t + 0.25);

      const spark = this.ctx.createOscillator();
      const sGain = this.ctx.createGain();
      spark.type = 'square';
      spark.frequency.setValueAtTime(noteHz * 1.5, t + 0.045);
      if (isGold) spark.frequency.setValueAtTime(noteHz * 2.0, t + 0.095);
      sGain.gain.setValueAtTime(0.11, t + 0.045);
      sGain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      spark.connect(sGain).connect(this.master);
      this._trackVoice(spark);
      spark.start(t + 0.045);
      spark.stop(t + 0.28);
    }
  }

  playCleanDouble() {
    if (!this._canPlay('cleanDouble', 0.06)) return;
    const t = this.ctx.currentTime;
    const chord = [659.25, 987.77, 1318.51];
    for (let i = 0; i < chord.length; i++) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = i === 2 ? 'sine' : 'triangle';
      const st = t + i * 0.045;
      osc.frequency.setValueAtTime(chord[i], st);
      g.gain.setValueAtTime(0.14, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.26);
      osc.connect(g).connect(this.master);
      this._trackVoice(osc);
      osc.start(st);
      osc.stop(st + 0.28);
    }
  }

  playStreakMilestone(tier = 1) {
    if (!this._canPlay('streak', 0.08)) return;
    const t = this.ctx.currentTime;
    const base = tier >= 3 ? 880 : (tier === 2 ? 783.99 : 659.25);
    const ratios = [1, 1.25, 1.5];
    for (let i = 0; i < ratios.length; i++) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const st = t + i * 0.05;
      osc.frequency.setValueAtTime(base * ratios[i], st);
      g.gain.setValueAtTime(0.11, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.20);
      osc.connect(g).connect(this.master);
      this._trackVoice(osc);
      osc.start(st);
      osc.stop(st + 0.22);
    }
  }

  playNewRecord() {
    if (!this._canPlay('newRecord', 0.2)) return;
    const t = this.ctx.currentTime;
    const notes = [587.33, 739.99, 880.0, 1174.66];
    for (let i = 0; i < notes.length; i++) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = i === notes.length - 1 ? 'triangle' : 'square';
      const st = t + i * 0.07;
      osc.frequency.setValueAtTime(notes[i], st);
      g.gain.setValueAtTime(i === notes.length - 1 ? 0.16 : 0.10, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.30);
      osc.connect(g).connect(this.master);
      this._trackVoice(osc);
      osc.start(st);
      osc.stop(st + 0.32);
    }
  }

  playReload(shellCount = 2) {
    if (!this._canPlay('reload', 0.1)) return;
    const t = this.ctx.currentTime;
    const count = Math.max(1, Math.min(2, shellCount));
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
      this._trackVoice(o1); this._trackVoice(o2);
      o1.start(t + offset); o2.start(t + offset);
      o1.stop(t + offset + 0.12); o2.stop(t + offset + 0.12);
    };
    clink(0.05, 2450);
    if (count >= 2) {
      clink(0.16, 2720);
    }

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
    this._trackVoice(snap);
    snap.start(t + 0.34);
    snap.stop(t + 0.41);
  }

  playMiss() {
    if (!this._canPlay('miss', 0.04)) return;
    const t = this.ctx.currentTime;
    const thud = this.ctx.createOscillator();
    const tGain = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(115, t);
    thud.frequency.exponentialRampToValueAtTime(38, t + 0.12);
    tGain.gain.setValueAtTime(0.32, t);
    tGain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    thud.connect(tGain).connect(this.master);
    this._trackVoice(thud);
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
      this._trackVoice(osc);
      osc.start(t + offset);
      osc.stop(t + offset + 0.13);
    };
    caw(0.14, 560, 440);
    caw(0.31, 520, 400);
  }

  playNoBirdError() {
    if (!this.ctx || this.muted || this.paused) return;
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
    this._trackVoice(o1); this._trackVoice(o2);
    o1.start(t); o2.start(t);
    o1.stop(t + 0.35); o2.stop(t + 0.35);
  }

  playFeverStart() {
    if (!this.ctx || this.muted || this.paused) return;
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
      this._trackVoice(osc);
      osc.start(st);
      osc.stop(st + 0.19);
    });
  }

  playRoundClear(isPerfect = false) {
    if (!this.ctx || this.muted || this.paused) return;
    const t = this.ctx.currentTime;
    const notes = isPerfect ? [440, 554.37, 659.25, 880, 1108.73, 1318.51] : [440, 554.37, 659.25, 880];
    notes.forEach((hz, idx) => {
      const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
      osc.type = 'triangle';
      const st = t + idx * 0.085;
      osc.frequency.setValueAtTime(hz, st);
      g.gain.setValueAtTime(0.19, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.30);
      osc.connect(g).connect(this.master);
      this._trackVoice(osc);
      osc.start(st);
      osc.stop(st + 0.32);
    });
  }

  playGameOver() {
    if (!this.ctx || this.muted || this.paused) return;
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
      this._trackVoice(osc);
      osc.start(st);
      osc.stop(st + 0.34);
    });
  }
}