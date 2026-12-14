class SoundEffects {
  private ctx: AudioContext | null = null;
  public muted = false;

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.08,
    delay = 0
  ) {
    const ctx = this.getContext();
    if (!ctx) return;

    const startTime = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  playCorrect() {
    this.playTone(523.25, 0.14, 'triangle', 0.08, 0);
    this.playTone(659.25, 0.22, 'triangle', 0.08, 0.09);
  }

  playSuboptimal() {
    this.playTone(311.13, 0.16, 'sine', 0.07, 0);
    this.playTone(261.63, 0.24, 'sine', 0.07, 0.11);
  }

  playTickUrgent() {
    this.playTone(880, 0.05, 'sine', 0.035, 0);
  }

  playComplete() {
    this.playTone(440, 0.14, 'triangle', 0.07, 0);
    this.playTone(554.37, 0.14, 'triangle', 0.07, 0.1);
    this.playTone(659.25, 0.28, 'triangle', 0.08, 0.2);
  }
}

export const soundFx = new SoundEffects();
