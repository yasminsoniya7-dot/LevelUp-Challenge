/**
 * Procedural Web Audio synthesizer using warm pentatonic intervals
 * (inspired by Raag Bhupali / Yaman) so combos sound genuinely musical.
 */

const PENTATONIC_HZ = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0,  // A5
  1046.5, // C6
  1174.66, // D6
  1318.51, // E6
];

export class NokshaAudio {
  private ctx: AudioContext | null = null;
  private muted = false;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(value: boolean): void {
    this.muted = value;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  public unlock(fromUserGesture = true): void {
    if (this.muted || !fromUserGesture) return;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private getReadyContext(): AudioContext | null {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  private playTone(
    ctx: AudioContext,
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    startOffset = 0,
    freqEnd?: number,
  ): void {
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playHit(combo: number, isPerfect: boolean): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;

    const noteIdx = Math.min(PENTATONIC_HZ.length - 1, Math.max(0, (combo - 1) % PENTATONIC_HZ.length));
    const jitter = 1 + (Math.random() - 0.5) * 0.02;
    const baseFreq = PENTATONIC_HZ[noteIdx] * jitter;

    // Warm brass bell fundamental + harmonic fifth shimmer on perfect hits
    this.playTone(ctx, baseFreq, 0.24, 'triangle', 0.14);
    this.playTone(ctx, baseFreq * 2, 0.14, 'sine', 0.05);
    if (isPerfect) {
      this.playTone(ctx, baseFreq * 1.5, 0.28, 'sine', 0.07, 0.02);
    }
  }

  public playArmorCrack(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    this.playTone(ctx, 410, 0.09, 'triangle', 0.12, 0, 290);
    this.playTone(ctx, 980, 0.06, 'sine', 0.06, 0.005, 620);
  }

  public playArmorShatter(combo: number): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const baseFreq = PENTATONIC_HZ[Math.min(PENTATONIC_HZ.length - 1, Math.max(0, combo % PENTATONIC_HZ.length))];
    this.playTone(ctx, baseFreq, 0.28, 'triangle', 0.15);
    this.playTone(ctx, baseFreq * 1.25, 0.22, 'sine', 0.09, 0.025);
    this.playTone(ctx, baseFreq * 2, 0.16, 'sine', 0.06, 0.04);
  }

  public playBonus(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const chord = [587.33, 880, 1174.66, 1479.98];
    chord.forEach((f, i) => {
      this.playTone(ctx, f, 0.34, 'sine', 0.09, i * 0.04);
    });
  }

  public playIronCrack(hitsRemaining: number): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const freq = hitsRemaining === 2 ? 320 : 490;
    this.playTone(ctx, freq, 0.11, 'square', 0.055, 0, freq * 0.72);
    this.playTone(ctx, freq * 2.1, 0.09, 'triangle', 0.08, 0.005, freq * 1.4);
  }

  public playHeal(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this.playTone(ctx, f, 0.3, 'sine', 0.095, i * 0.055);
    });
  }

  public playGhostHit(combo: number): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const f = PENTATONIC_HZ[Math.min(PENTATONIC_HZ.length - 1, Math.max(0, combo % PENTATONIC_HZ.length))];
    this.playTone(ctx, f * 1.5, 0.32, 'sine', 0.095);
    this.playTone(ctx, f * 2, 0.24, 'sine', 0.05, 0.03);
  }

  public playShiftHit(combo: number): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const f = PENTATONIC_HZ[Math.min(PENTATONIC_HZ.length - 1, Math.max(0, combo % PENTATONIC_HZ.length))];
    this.playTone(ctx, f, 0.26, 'triangle', 0.13);
    this.playTone(ctx, f * 1.33, 0.26, 'sine', 0.08, 0.035);
  }

  public playLockedPair(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    this.playTone(ctx, 210, 0.08, 'triangle', 0.09, 0, 175);
  }

  public playMissOrTrap(isTrap: boolean): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    if (isTrap) {
      this.playTone(ctx, 185, 0.24, 'sawtooth', 0.09, 0, 82);
      this.playTone(ctx, 130, 0.28, 'triangle', 0.12, 0.02, 65);
    } else {
      this.playTone(ctx, 240, 0.19, 'triangle', 0.1, 0, 110);
    }
  }

  public playStart(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    this.playTone(ctx, 523.25, 0.22, 'triangle', 0.11, 0);
    this.playTone(ctx, 659.25, 0.24, 'triangle', 0.11, 0.06);
    this.playTone(ctx, 783.99, 0.32, 'sine', 0.1, 0.12);
  }

  public playLevelClear(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const fanfare = [523.25, 659.25, 783.99, 1046.5];
    fanfare.forEach((freq, idx) => {
      this.playTone(ctx, freq, 0.42, 'triangle', 0.11, idx * 0.085);
      this.playTone(ctx, freq * 1.5, 0.32, 'sine', 0.045, idx * 0.085 + 0.02);
    });
  }

  public playGameOver(): void {
    const ctx = this.getReadyContext();
    if (!ctx) return;
    const cadence = [440, 392, 329.63, 261.63];
    cadence.forEach((freq, idx) => {
      this.playTone(ctx, freq, 0.34, 'triangle', 0.095, idx * 0.11);
    });
  }
}
