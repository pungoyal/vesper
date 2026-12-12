import type { AmbientScene } from "../rituals/types";

/** D major pentatonic frequencies (D4, E4, F#4, A4, B4) — warm, consonant, zero dissonance. */
const PENTATONIC_HZ = [293.66, 329.63, 369.99, 440.0, 493.88] as const;

interface ActiveSceneGraph {
  scene: AmbientScene;
  master: GainNode;
  stop: () => void;
}

/**
 * Pure Web Audio API procedural nocturnal soundscapes + Journey-inspired harmonic chimes.
 * Zero audio files, zero CDN requests, whisper-soft gain, cleanly torn down on mute or disconnect.
 */
class NocturnalSoundscape {
  private ctx: AudioContext | null = null;
  private active: ActiveSceneGraph | null = null;
  private noiseBuffer: AudioBuffer | null = null;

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

  /** Synthesizes a 3-second pink-ish noise buffer once in RAM for rain, ember, and cafe washes. */
  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Paul Kellet pink-noise approximation for warm, non-harsh nocturnal texture
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
      b6 = white * 0.115926;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  /** Smoothly crossfades into the selected ambient soundscape (or stops if "off" / muted). */
  setScene(scene: AmbientScene, enabled: boolean): void {
    const target: AmbientScene = enabled ? scene : "off";
    if (this.active?.scene === target) return;
    if (target === "off") {
      this.stop();
      return;
    }

    this.stop();
    const ctx = this.ensureContext();
    if (!ctx) return;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.connect(ctx.destination);

    const stoppers: Array<() => void> = [];

    if (target === "rain") {
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      src.loop = true;

      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 320;

      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 2200;

      // Subtle slow rainfall swell via LFO
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.12;
      lfoGain.gain.value = 420;
      lfo.connect(lfoGain);
      lfoGain.connect(lp.frequency);

      src.connect(hp);
      hp.connect(lp);
      lp.connect(master);

      src.start();
      lfo.start();
      master.gain.linearRampToValueAtTime(0.24, ctx.currentTime + 0.8);
      stoppers.push(() => {
        try {
          src.stop();
          lfo.stop();
        } catch {
          // ignore
        }
      });
    } else if (target === "ember") {
      // Deep warm hearth rumble + gentle random amber crackle ticks
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      src.loop = true;

      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 260;

      src.connect(lp);
      lp.connect(master);
      src.start();

      const crackleTimer = window.setInterval(() => {
        if (!this.ctx || this.active?.scene !== "ember") return;
        if (Math.random() > 0.45) return;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        const now = this.ctx.currentTime;
        osc.type = "triangle";
        osc.frequency.setValueAtTime(900 + Math.random() * 1400, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.018 + Math.random() * 0.015, now + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
        osc.connect(g);
        g.connect(master);
        osc.start(now);
        osc.stop(now + 0.04);
      }, 280);

      master.gain.linearRampToValueAtTime(0.32, ctx.currentTime + 0.8);
      stoppers.push(() => {
        window.clearInterval(crackleTimer);
        try {
          src.stop();
        } catch {
          // ignore
        }
      });
    } else if (target === "space") {
      // Warm meditative D-minor-9 harmonic pad
      const freqs = [146.83, 220.0, 261.63, 329.63]; // D3, A3, C4, E4
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 680;
      lp.connect(master);

      const oscs = freqs.map((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx % 2 === 0 ? "sine" : "triangle";
        osc.frequency.value = f;
        osc.detune.value = (idx - 1.5) * 4;
        g.gain.value = idx === 0 ? 0.055 : 0.025;
        osc.connect(g);
        g.connect(lp);
        osc.start();
        return osc;
      });

      master.gain.linearRampToValueAtTime(0.45, ctx.currentTime + 1.2);
      stoppers.push(() => {
        for (const osc of oscs) {
          try {
            osc.stop();
          } catch {
            // ignore
          }
        }
      });
    } else if (target === "cafe") {
      // Soft muffled warm room wash
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      src.loop = true;

      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 480;
      bp.Q.value = 0.7;

      src.connect(bp);
      bp.connect(master);
      src.start();

      master.gain.linearRampToValueAtTime(0.26, ctx.currentTime + 0.8);
      stoppers.push(() => {
        try {
          src.stop();
        } catch {
          // ignore
        }
      });
    }

    this.active = {
      scene: target,
      master,
      stop: () => {
        const now = ctx.currentTime;
        try {
          master.gain.cancelScheduledValues(now);
          master.gain.setTargetAtTime(0.0001, now, 0.08);
        } catch {
          // ignore
        }
        window.setTimeout(() => {
          for (const fn of stoppers) fn();
          try {
            master.disconnect();
          } catch {
            // ignore
          }
        }, 220);
      },
    };
  }

  /** Plays a soft Journey-style pentatonic harmonic bell note (0..4). */
  playChime(noteIndex: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const base = PENTATONIC_HZ[Math.abs(noteIndex) % PENTATONIC_HZ.length]!;
    const now = ctx.currentTime;

    for (const [mult, peak, dur] of [
      [1, 0.055, 1.35],
      [2, 0.018, 0.75],
    ] as const) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(base * mult, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(peak, now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.05);
    }
  }

  stop(): void {
    if (this.active) {
      const prev = this.active;
      this.active = null;
      prev.stop();
    }
  }
}

export const soundscape = new NocturnalSoundscape();
