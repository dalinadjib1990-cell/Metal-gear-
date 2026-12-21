export type TacticalCallout =
  | 'Enemy is close!'
  | 'Enemy detected!'
  | 'Enemy behind you!'
  | 'Multiple enemies detected!'
  | 'Radar interference detected!'
  | 'Target lost!'
  | 'Your team is under attack!'
  | 'Victory!';

const CALLOUT_COOLDOWN_MS: Record<TacticalCallout, number> = {
  'Enemy is close!': 7000,
  'Enemy detected!': 6500,
  'Enemy behind you!': 6000,
  'Multiple enemies detected!': 9000,
  'Radar interference detected!': 10000,
  'Target lost!': 7000,
  'Your team is under attack!': 8500,
  'Victory!': 5000,
};

class TacticalVoiceEngine {
  private lastSpokenAt = new Map<TacticalCallout, number>();
  private lastAnySpokenAt = 0;
  private audioCtx: AudioContext | null = null;
  private muted = false;

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  private getAudioCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        try {
          this.audioCtx = new Ctx();
        } catch {
          return null;
        }
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  /** Plays a short cockpit helmet radio squelch chime before the pilot voice */
  private playRadioChime(urgent: boolean): void {
    if (this.muted) return;
    const ctx = this.getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = urgent ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(urgent ? 980 : 1240, now);
    osc.frequency.exponentialRampToValueAtTime(urgent ? 640 : 880, now + 0.08);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  /** Synthesizes short radio static / interference burst for Radar Jammer effect */
  public playRadarInterference(): void {
    if (this.muted) return;
    const ctx = this.getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 0.24;
    const sampleCount = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      const env = Math.sin((i / sampleCount) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * 0.45;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1650, now);
    filter.Q.setValueAtTime(2.6, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  }

  /**
   * Speaks an automatic English tactical pilot callout (game-event driven, no mic input).
   * Returns true if spoken/triggered (for HUD caption sync).
   */
  public speak(callout: TacticalCallout, force = false): boolean {
    const now = Date.now();
    const minGap = force ? 250 : 2100;
    if (!force && now - this.lastAnySpokenAt < minGap) return false;
    const prev = this.lastSpokenAt.get(callout) ?? 0;
    if (!force && now - prev < CALLOUT_COOLDOWN_MS[callout]) return false;

    this.lastSpokenAt.set(callout, now);
    this.lastAnySpokenAt = now;

    if (this.muted) return true;

    const urgent =
      callout === 'Enemy is close!' ||
      callout === 'Enemy behind you!' ||
      callout === 'Multiple enemies detected!' ||
      callout === 'Your team is under attack!';

    this.playRadioChime(urgent);

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        const synth = window.speechSynthesis;
        if (force) synth.cancel();
        const utter = new SpeechSynthesisUtterance(callout);
        utter.lang = 'en-US';
        utter.rate = urgent ? 1.16 : 1.06;
        utter.pitch = 0.86; // Subtle fighter-pilot helmet timbre
        utter.volume = 0.92;
        const voices = synth.getVoices();
        const preferred =
          voices.find((v) => v.lang.startsWith('en') && /male|david|daniel|mark|google us/i.test(v.name)) ||
          voices.find((v) => v.lang.startsWith('en-US')) ||
          voices.find((v) => v.lang.startsWith('en'));
        if (preferred) utter.voice = preferred;
        synth.speak(utter);
      } catch {
        // Fallback chime already played
      }
    }
    return true;
  }

  public resetCooldowns(): void {
    this.lastSpokenAt.clear();
    this.lastAnySpokenAt = 0;
  }
}

export const tacticalVoice = new TacticalVoiceEngine();
