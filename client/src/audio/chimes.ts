/**
 * Pure Web Audio API nocturnal sound cues.
 * Zero audio files, zero network requests, whisper-soft tactile envelopes.
 */
class NocturnalChimes {
  private ctx: AudioContext | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    startOffset: number,
    duration: number,
    peakGain: number,
    type: OscillatorType = "sine",
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /** Warm resonant fifth when an E2E P2P channel opens. */
  playMatched(): void {
    this.playTone(392.0, 0, 0.42, 0.045, "sine"); // G4
    this.playTone(587.33, 0.09, 0.52, 0.038, "sine"); // D5
  }

  /** Quiet soft glass tap on incoming stranger message. */
  playIncoming(): void {
    this.playTone(523.25, 0, 0.16, 0.032, "sine"); // C5
  }

  /** Subtle warm tick on outgoing send. */
  playOutgoing(): void {
    this.playTone(440.0, 0, 0.09, 0.018, "triangle"); // A4
  }

  /** Gentle descending fade when a stranger disconnects. */
  playDisconnected(): void {
    this.playTone(392.0, 0, 0.24, 0.03, "sine");
    this.playTone(293.66, 0.1, 0.34, 0.025, "sine");
  }
}

export const chimes = new NocturnalChimes();
