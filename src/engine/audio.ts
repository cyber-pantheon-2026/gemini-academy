class AcademyAudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;

  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  public playTone(freq: number, duration = 0.12, type: OscillatorType = 'sine', volume = 0.08, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playClick() {
    this.playTone(660, 0.06, 'triangle', 0.06);
  }

  public playCoin() {
    this.playTone(880, 0.08, 'sine', 0.06, 0);
    this.playTone(1318.5, 0.12, 'sine', 0.055, 0.055);
  }

  public playUpgrade() {
    this.playTone(523.25, 0.1, 'triangle', 0.07, 0);
    this.playTone(659.25, 0.1, 'triangle', 0.07, 0.07);
    this.playTone(783.99, 0.14, 'triangle', 0.07, 0.14);
    this.playTone(1046.5, 0.2, 'sine', 0.075, 0.21);
  }

  public playGraduate() {
    this.playTone(587.33, 0.09, 'sine', 0.05, 0);
    this.playTone(880, 0.13, 'sine', 0.055, 0.07);
    this.playTone(1174.66, 0.18, 'sine', 0.055, 0.14);
  }
}

export const academyAudio = new AcademyAudioEngine();
