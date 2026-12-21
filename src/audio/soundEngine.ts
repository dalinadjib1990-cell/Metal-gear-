import { WeaponId } from '../types/game';

export type GunKind = 'pistol' | 'revolver' | 'smg' | 'rifle' | 'shotgun' | 'sniper' | 'launcher';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  public muted = false;

  public unlock(): void {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.buildNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private buildNoiseBuffer(): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 1.2;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private connectOutput(node: AudioNode, pan = 0): void {
    if (!this.ctx) return;
    if (typeof this.ctx.createStereoPanner === 'function' && pan !== 0) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(panner);
      panner.connect(this.ctx.destination);
    } else {
      node.connect(this.ctx.destination);
    }
  }

  private softClipCurve: Float32Array | null = null;

  private getSoftClipCurve(): Float32Array {
    if (this.softClipCurve) return this.softClipCurve;
    const n = 512;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * 2.2) / Math.tanh(2.2);
    }
    this.softClipCurve = curve;
    return curve;
  }

  /** One burst of filtered noise with a fast exponential decay (random slice of the noise buffer). */
  private noiseBurst(
    dest: AudioNode,
    start: number,
    dur: number,
    gainPeak: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    q = 0.7,
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freqStart, start);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), start + dur);
    }
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(gainPeak, start + 0.0015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    const maxOffset = Math.max(0, this.noiseBuffer.duration - dur - 0.05);
    src.start(start, Math.random() * maxOffset, dur + 0.02);
  }

  /** Low "chest punch" of a real gunshot: a very fast downward sine sweep. */
  private boom(dest: AudioNode, start: number, f0: number, f1: number, dur: number, gainPeak: number): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f0, start);
    osc.frequency.exponentialRampToValueAtTime(f1, start + dur);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(gainPeak, start + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  /**
   * Realistic synthesized gunshot:
   *  crack (supersonic snap) + body (powder blast) + boom (low punch) + room tail with echoes.
   */
  private gunshot(p: {
    level: number;
    crackHp: number;
    crackGain: number;
    crackDur: number;
    bodyStart: number;
    bodyEnd: number;
    bodyDur: number;
    bodyGain: number;
    boomF0: number;
    boomF1: number;
    boomDur: number;
    boomGain: number;
    tailFreq: number;
    tailDur: number;
    tailGain: number;
    echoes?: Array<{ t: number; g: number }>;
    pan?: number;
  }): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const master = ctx.createGain();
    master.gain.value = p.level;
    const shaper = ctx.createWaveShaper();
    shaper.curve = this.getSoftClipCurve() as never;
    master.connect(shaper);
    this.connectOutput(shaper, p.pan ?? 0);

    // Slight random variation so repeated shots do not sound like a copy-paste sample
    const v = 0.92 + Math.random() * 0.16;

    this.noiseBurst(master, now, p.crackDur, p.crackGain, 'highpass', p.crackHp * v, p.crackHp * v * 0.7, 0.5);
    this.noiseBurst(master, now, p.bodyDur, p.bodyGain, 'lowpass', p.bodyStart * v, p.bodyEnd, 0.8);
    this.boom(master, now, p.boomF0 * v, p.boomF1, p.boomDur, p.boomGain);
    this.noiseBurst(master, now + 0.004, p.tailDur, p.tailGain, 'bandpass', p.tailFreq, p.tailFreq * 0.45, 0.6);

    for (const e of p.echoes ?? []) {
      this.noiseBurst(master, now + e.t, p.tailDur * 0.55, e.g, 'lowpass', 1800, 350, 0.7);
    }
  }

  /** Maps the legacy weapon ids to a realistic gunshot kind. */
  public playWeaponFire(weapon: WeaponId): void {
    const kind: GunKind =
      weapon === 'laser' ? 'pistol' : weapon === 'electric' ? 'smg' : weapon === 'plasma' ? 'launcher' : 'sniper';
    this.playGunshot(kind);
  }

  public playGunshot(kind: GunKind, pan = 0, quiet = 1): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const L = (v: number) => v * quiet;
    switch (kind) {
      case 'pistol':
        this.gunshot({
          level: L(0.62), pan,
          crackHp: 2400, crackGain: 0.95, crackDur: 0.035,
          bodyStart: 5600, bodyEnd: 700, bodyDur: 0.1, bodyGain: 0.75,
          boomF0: 190, boomF1: 62, boomDur: 0.1, boomGain: 0.6,
          tailFreq: 1300, tailDur: 0.3, tailGain: 0.22,
          echoes: [{ t: 0.1, g: 0.07 }],
        });
        return;
      case 'revolver':
        this.gunshot({
          level: L(0.74), pan,
          crackHp: 1700, crackGain: 1.0, crackDur: 0.05,
          bodyStart: 4200, bodyEnd: 380, bodyDur: 0.2, bodyGain: 0.9,
          boomF0: 150, boomF1: 42, boomDur: 0.24, boomGain: 0.95,
          tailFreq: 900, tailDur: 0.6, tailGain: 0.3,
          echoes: [{ t: 0.14, g: 0.12 }, { t: 0.3, g: 0.06 }],
        });
        return;
      case 'smg':
        this.gunshot({
          level: L(0.55), pan,
          crackHp: 2800, crackGain: 0.85, crackDur: 0.028,
          bodyStart: 6500, bodyEnd: 900, bodyDur: 0.07, bodyGain: 0.65,
          boomF0: 220, boomF1: 85, boomDur: 0.07, boomGain: 0.42,
          tailFreq: 1500, tailDur: 0.18, tailGain: 0.15,
        });
        return;
      case 'rifle':
        this.gunshot({
          level: L(0.7), pan,
          crackHp: 1900, crackGain: 1.0, crackDur: 0.045,
          bodyStart: 4800, bodyEnd: 520, bodyDur: 0.14, bodyGain: 0.9,
          boomF0: 170, boomF1: 50, boomDur: 0.16, boomGain: 0.85,
          tailFreq: 1000, tailDur: 0.55, tailGain: 0.28,
          echoes: [{ t: 0.12, g: 0.1 }, { t: 0.28, g: 0.05 }],
        });
        return;
      case 'shotgun':
        this.gunshot({
          level: L(0.8), pan,
          crackHp: 1100, crackGain: 0.9, crackDur: 0.06,
          bodyStart: 3400, bodyEnd: 260, bodyDur: 0.26, bodyGain: 1.0,
          boomF0: 130, boomF1: 34, boomDur: 0.3, boomGain: 1.0,
          tailFreq: 800, tailDur: 0.7, tailGain: 0.32,
          echoes: [{ t: 0.15, g: 0.14 }, { t: 0.34, g: 0.07 }],
        });
        return;
      case 'launcher':
        this.gunshot({
          level: L(0.7), pan,
          crackHp: 900, crackGain: 0.4, crackDur: 0.06,
          bodyStart: 2600, bodyEnd: 220, bodyDur: 0.32, bodyGain: 0.85,
          boomF0: 120, boomF1: 30, boomDur: 0.4, boomGain: 1.0,
          tailFreq: 700, tailDur: 0.7, tailGain: 0.3,
          echoes: [{ t: 0.16, g: 0.12 }, { t: 0.34, g: 0.06 }],
        });
        return;
      default:
        this.gunshot({
          level: L(0.78), pan,
          crackHp: 1500, crackGain: 1.0, crackDur: 0.07,
          bodyStart: 4600, bodyEnd: 280, bodyDur: 0.28, bodyGain: 0.95,
          boomF0: 150, boomF1: 36, boomDur: 0.34, boomGain: 0.95,
          tailFreq: 800, tailDur: 0.95, tailGain: 0.36,
          echoes: [{ t: 0.18, g: 0.16 }, { t: 0.42, g: 0.1 }, { t: 0.72, g: 0.05 }],
        });
    }
  }

  /** Bullet impact on a body: dull thud, plus a sharp tick on a headshot. */
  public playHit(isCrit: boolean, pan = 0): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const out = this.ctx.createGain();
    out.gain.value = 0.55;
    this.connectOutput(out, pan);
    this.noiseBurst(out, now, 0.07, 0.8, 'lowpass', 1400, 300, 0.8);
    this.boom(out, now, 170, 70, 0.09, 0.7);
    if (isCrit) {
      this.noiseBurst(out, now, 0.03, 0.7, 'bandpass', 3800, 2600, 4);
      this.boom(out, now + 0.01, 2400, 1700, 0.07, 0.16);
    }
  }

  public playExplosion(isBoss = false, pan = 0): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const dur = isBoss ? 0.85 : 0.38;

    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(isBoss ? 800 : 1200, now);
      filter.frequency.exponentialRampToValueAtTime(90, now + dur);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(isBoss ? 0.35 : 0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      noise.connect(filter);
      filter.connect(gain);
      this.connectOutput(gain, pan);
      noise.start(now);
      noise.stop(now + dur);
    }

    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(isBoss ? 120 : 150, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + dur);
    sg.gain.setValueAtTime(isBoss ? 0.32 : 0.2, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + dur);
    sub.connect(sg);
    this.connectOutput(sg, pan);
    sub.start(now);
    sub.stop(now + dur);
  }

  /** Low-level mechanical sounds used by the reload sequences. */
  private mech(dest: AudioNode, t: number, type: 'click' | 'clack' | 'thunk' | 'scrape' | 'ding'): void {
    switch (type) {
      case 'click':
        this.noiseBurst(dest, t, 0.03, 0.55, 'bandpass', 2600, 2000, 3);
        this.boom(dest, t, 260, 150, 0.04, 0.15);
        break;
      case 'clack':
        this.noiseBurst(dest, t, 0.05, 0.85, 'bandpass', 1500, 900, 2);
        this.boom(dest, t, 210, 90, 0.07, 0.35);
        break;
      case 'thunk':
        this.noiseBurst(dest, t, 0.06, 0.5, 'lowpass', 900, 250, 0.8);
        this.boom(dest, t, 160, 60, 0.1, 0.5);
        break;
      case 'scrape':
        this.noiseBurst(dest, t, 0.11, 0.4, 'highpass', 3000, 1800, 1);
        break;
      case 'ding':
        this.boom(dest, t, 3400, 2900, 0.09, 0.12);
        this.noiseBurst(dest, t, 0.02, 0.3, 'bandpass', 4200, 3600, 4);
        break;
    }
  }

  /** Reload sounds matched to the on-screen reload animation. `dur` is the reload time in seconds. */
  public playReloadKind(kind: GunKind | 'generic', dur = 1.4): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const out = this.ctx.createGain();
    out.gain.value = 0.5;
    this.connectOutput(out);
    const at = (f: number) => now + f * dur;

    if (kind === 'shotgun') {
      for (const f of [0.14, 0.3, 0.46]) {
        this.mech(out, at(f), 'ding');
        this.mech(out, at(f + 0.02), 'click');
      }
      this.mech(out, at(0.68), 'scrape');
      this.mech(out, at(0.72), 'clack');
      this.mech(out, at(0.84), 'clack');
      this.mech(out, at(0.85), 'thunk');
      return;
    }
    if (kind === 'sniper') {
      this.mech(out, at(0.1), 'click');
      this.mech(out, at(0.2), 'scrape');
      this.mech(out, at(0.26), 'clack');
      this.mech(out, at(0.5), 'clack');
      this.mech(out, at(0.51), 'thunk');
      this.mech(out, at(0.7), 'scrape');
      this.mech(out, at(0.78), 'clack');
      this.mech(out, at(0.88), 'click');
      return;
    }
    if (kind === 'revolver') {
      this.mech(out, at(0.1), 'click');
      this.mech(out, at(0.2), 'thunk');
      this.mech(out, at(0.34), 'scrape');
      for (const f of [0.4, 0.44, 0.48]) this.mech(out, at(f), 'ding');
      this.mech(out, at(0.62), 'click');
      this.mech(out, at(0.64), 'click');
      this.mech(out, at(0.8), 'clack');
      this.mech(out, at(0.81), 'thunk');
      this.mech(out, at(0.92), 'click');
      return;
    }
    // pistol / smg / rifle / generic: mag release, mag out, mag in, charging handle, safety
    this.mech(out, at(0.1), 'click');
    this.mech(out, at(0.22), 'scrape');
    this.mech(out, at(0.52), 'clack');
    this.mech(out, at(0.53), 'thunk');
    this.mech(out, at(0.76), 'scrape');
    this.mech(out, at(0.82), 'clack');
    this.mech(out, at(0.93), 'click');
  }

  public playReload(): void {
    this.playReloadKind('generic', 1.4);
  }

  /** Pump / bolt action cycling between two shots. */
  public playRack(delay: number, kind: 'pump' | 'bolt'): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const t = this.ctx.currentTime + delay;
    const out = this.ctx.createGain();
    out.gain.value = 0.5;
    this.connectOutput(out);
    if (kind === 'pump') {
      this.mech(out, t, 'scrape');
      this.mech(out, t + 0.05, 'clack');
      this.mech(out, t + 0.2, 'clack');
      this.mech(out, t + 0.21, 'thunk');
    } else {
      this.mech(out, t, 'click');
      this.mech(out, t + 0.08, 'scrape');
      this.mech(out, t + 0.16, 'clack');
      this.mech(out, t + 0.34, 'scrape');
      this.mech(out, t + 0.42, 'clack');
    }
  }

  /** Cloth + metal rattle when pulling out a different weapon. */
  public playDraw(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const out = this.ctx.createGain();
    out.gain.value = 0.45;
    this.connectOutput(out);
    this.noiseBurst(out, now, 0.12, 0.25, 'bandpass', 1200, 600, 0.8);
    this.mech(out, now + 0.11, 'clack');
  }

  public playEmp(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.65);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    osc.connect(gain);
    this.connectOutput(gain);
    osc.start(now);
    osc.stop(now + 0.72);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2200, now);
      bp.frequency.exponentialRampToValueAtTime(250, now + 0.45);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.18, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      n.connect(bp);
      bp.connect(ng);
      this.connectOutput(ng);
      n.start(now);
      n.stop(now + 0.46);
    }
  }

  public playEnemyShot(pan = 0): void {
    this.playGunshot('rifle', pan, 0.42);
  }

  public playPlayerHurt(): void {
    if (this.muted || !this.ctx || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const out = this.ctx.createGain();
    out.gain.value = 0.6;
    this.connectOutput(out);
    this.noiseBurst(out, now, 0.1, 0.9, 'lowpass', 900, 200, 0.8);
    this.boom(out, now, 110, 45, 0.22, 0.9);
    // short ear-ringing after a hit
    this.boom(out, now + 0.03, 3100, 3000, 0.35, 0.05);
  }

  public playWaveClear(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      if (!this.ctx) return;
      const t = now + idx * 0.085;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain);
      this.connectOutput(gain);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playBossAlarm(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.35;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(155, t);
      osc.frequency.linearRampToValueAtTime(220, t + 0.22);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 600;
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.connect(filter);
      filter.connect(gain);
      this.connectOutput(gain);
      osc.start(t);
      osc.stop(t + 0.31);
    }
  }

  public playClick(): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(540, now + 0.045);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    this.connectOutput(gain);
    osc.start(now);
    osc.stop(now + 0.055);
  }
}

export const soundEngine = new SoundEngine();
