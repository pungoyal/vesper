import type { MusicPattern, MusicScale, MusicVoice } from "../rituals/types";

export const MUSIC_ROWS = 6;
export const MUSIC_STEPS = 16;

export interface MusicScaleInfo {
  id: MusicScale;
  label: string;
  /** Frequencies in Hz for rows 0..4 (top high melody -> deep bass); row 5 is nocturnal percussion. */
  freqs: readonly [number, number, number, number, number];
  noteNames: readonly [string, string, string, string, string, string];
}

export const MUSIC_SCALE_INFO: Record<MusicScale, MusicScaleInfo> = {
  pentatonic: {
    id: "pentatonic",
    label: "Midnight Pentatonic",
    freqs: [587.33, 493.88, 440.0, 369.99, 146.83], // D5, B4, A4, F#4, D3
    noteNames: ["D5", "B4", "A4", "F♯4", "D3", "Beat"],
  },
  lofi: {
    id: "lofi",
    label: "Velvet Lo-Fi",
    freqs: [659.25, 523.25, 440.0, 392.0, 110.0], // E5, C5, A4, G4, A2
    noteNames: ["E5", "C5", "A4", "G4", "A2", "Beat"],
  },
  lydian: {
    id: "lydian",
    label: "Starlight Lydian",
    freqs: [739.99, 659.25, 493.88, 440.0, 130.81], // F#5, E5, B4, A4, C3
    noteNames: ["F♯5", "E5", "B4", "A4", "C3", "Beat"],
  },
  blues: {
    id: "blues",
    label: "Nocturne Soul",
    freqs: [783.99, 698.46, 587.33, 523.25, 196.0], // G5, F5, D5, C5, G3
    noteNames: ["G5", "F5", "D5", "C5", "G3", "Beat"],
  },
};

export const MUSIC_VOICE_LABELS: Record<MusicVoice, string> = {
  rhodes: "Warm Keys",
  bell: "Glass Bell",
  pluck: "Velvet Pluck",
};

export interface MusicPreset {
  name: string;
  scale: MusicScale;
  voice: MusicVoice;
  bpm: number;
  cells: ReadonlyArray<readonly [number, number]>;
}

export const MUSIC_PRESETS: readonly MusicPreset[] = [
  {
    name: "Raindrop",
    scale: "pentatonic",
    voice: "rhodes",
    bpm: 84,
    cells: [
      [0, 2],
      [0, 10],
      [1, 0],
      [1, 6],
      [1, 14],
      [2, 4],
      [2, 12],
      [3, 8],
      [4, 0],
      [4, 8],
      [5, 0],
      [5, 6],
      [5, 8],
      [5, 14],
    ],
  },
  {
    name: "Midnight Walk",
    scale: "lofi",
    voice: "pluck",
    bpm: 94,
    cells: [
      [0, 3],
      [0, 11],
      [1, 0],
      [1, 7],
      [2, 2],
      [2, 10],
      [2, 14],
      [3, 4],
      [3, 12],
      [4, 0],
      [4, 6],
      [4, 12],
      [5, 0],
      [5, 4],
      [5, 8],
      [5, 12],
    ],
  },
  {
    name: "Stargaze",
    scale: "lydian",
    voice: "bell",
    bpm: 76,
    cells: [
      [0, 0],
      [0, 6],
      [0, 12],
      [1, 3],
      [1, 9],
      [2, 5],
      [2, 14],
      [3, 0],
      [3, 8],
      [4, 0],
      [4, 8],
      [5, 0],
      [5, 10],
    ],
  },
] as const;

type StepListener = (step: number) => void;
type StopListener = () => void;

/**
 * Pure Web Audio API nocturnal step-sequencer & harmonic synthesizer.
 * Zero external audio assets, zero network requests, strict CSP safe.
 */
class NocturnalMusicEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private outputGain: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private enabled = true;
  private activeOwnerId: string | null = null;
  private runId = 0;
  private pattern: MusicPattern | null = null;
  private onStep: StepListener | null = null;
  private onStop: StopListener | null = null;
  private timerId: number | null = null;
  private stepTimers = new Set<number>();
  private currentStep = 0;
  private nextNoteTime = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = 0.42;

      // Single final output bus so global mute silences both dry notes and echo tails
      const output = ctx.createGain();
      output.gain.value = this.enabled ? 1 : 0;
      output.connect(ctx.destination);

      // Warm dotted-eighth echo for effortless ambience
      const delay = ctx.createDelay(1.0);
      delay.delayTime.value = 0.28;
      const feedback = ctx.createGain();
      feedback.gain.value = 0.26;
      const delayFilter = ctx.createBiquadFilter();
      delayFilter.type = "lowpass";
      delayFilter.frequency.value = 1800;
      const wet = ctx.createGain();
      wet.gain.value = 0.24;

      master.connect(output);
      master.connect(delay);
      delay.connect(delayFilter);
      delayFilter.connect(feedback);
      feedback.connect(delay);
      delayFilter.connect(wet);
      wet.connect(output);

      // Short noise buffer for warm brushed lo-fi snare / shaker
      const sampleRate = ctx.sampleRate;
      const length = Math.floor(sampleRate * 0.14);
      const buffer = ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleRate * 0.035));
      }

      this.ctx = ctx;
      this.masterGain = master;
      this.outputGain = output;
      this.delayNode = delay;
      this.noiseBuffer = buffer;
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Synchronizes global mute state without cutting off visual step state. */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.ctx && this.outputGain) {
      this.outputGain.gain.setTargetAtTime(enabled ? 1 : 0, this.ctx.currentTime, 0.02);
    }
  }

  private scheduleNote(
    row: number,
    col: number,
    scale: MusicScale,
    voice: MusicVoice,
    when: number,
    velocity = 1,
  ): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    if (row === 5) {
      this.triggerPercussion(ctx, col, when, velocity);
      return;
    }

    const freq = MUSIC_SCALE_INFO[scale].freqs[row] ?? 440;
    if (row === 4) {
      this.triggerBass(ctx, freq, when, velocity);
      return;
    }

    if (voice === "bell") {
      this.triggerBell(ctx, freq, when, velocity);
    } else if (voice === "pluck") {
      this.triggerPluck(ctx, freq, when, velocity);
    } else {
      this.triggerRhodes(ctx, freq, when, velocity);
    }
  }

  private triggerRhodes(ctx: AudioContext, freq: number, when: number, vel: number): void {
    if (!this.masterGain) return;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = "sine";
    osc1.frequency.setValueAtTime(freq, when);
    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(freq * 2, when);

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.setValueAtTime(0.16, when);
    osc2Gain.gain.exponentialRampToValueAtTime(0.01, when + 0.14);

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(2200, when);
    filter.frequency.exponentialRampToValueAtTime(680, when + 0.45);

    const peak = 0.22 * vel;
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(peak, when + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, when + 0.85);

    osc1.connect(filter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc1.start(when);
    osc2.start(when);
    osc1.stop(when + 0.9);
    osc2.stop(when + 0.9);
  }

  private triggerBell(ctx: AudioContext, freq: number, when: number, vel: number): void {
    if (!this.masterGain) return;
    const carrier = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const overtoneGain = ctx.createGain();
    const gain = ctx.createGain();

    carrier.type = "sine";
    carrier.frequency.setValueAtTime(freq, when);
    overtone.type = "sine";
    overtone.frequency.setValueAtTime(freq * 3, when);

    overtoneGain.gain.setValueAtTime(0.14, when);
    overtoneGain.gain.exponentialRampToValueAtTime(0.001, when + 0.22);

    const peak = 0.19 * vel;
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(peak, when + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0008, when + 1.15);

    carrier.connect(gain);
    overtone.connect(overtoneGain);
    overtoneGain.connect(gain);
    gain.connect(this.masterGain);

    carrier.start(when);
    overtone.start(when);
    carrier.stop(when + 1.2);
    overtone.stop(when + 1.2);
  }

  private triggerPluck(ctx: AudioContext, freq: number, when: number, vel: number): void {
    if (!this.masterGain) return;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = "triangle";
    osc1.frequency.setValueAtTime(freq, when);
    osc2.type = "sawtooth";
    osc2.frequency.setValueAtTime(freq * 1.003, when);

    filter.type = "lowpass";
    filter.Q.value = 1.4;
    filter.frequency.setValueAtTime(2800, when);
    filter.frequency.exponentialRampToValueAtTime(340, when + 0.28);

    const peak = 0.17 * vel;
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(peak, when + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0008, when + 0.42);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc1.start(when);
    osc2.start(when);
    osc1.stop(when + 0.46);
    osc2.stop(when + 0.46);
  }

  private triggerBass(ctx: AudioContext, freq: number, when: number, vel: number): void {
    if (!this.masterGain) return;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, when);

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(320, when);

    const peak = 0.34 * vel;
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(peak, when + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, when + 0.72);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(when);
    osc.stop(when + 0.76);
  }

  private triggerPercussion(ctx: AudioContext, col: number, when: number, vel: number): void {
    if (!this.masterGain) return;
    // Quarter-note downbeats (0, 4, 8, 12) play a warm muted sub-kick; offbeats play a soft brushed rim/shaker
    const isDownbeat = col % 4 === 0;
    if (isDownbeat) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(118, when);
      osc.frequency.exponentialRampToValueAtTime(42, when + 0.12);

      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.linearRampToValueAtTime(0.36 * vel, when + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.001, when + 0.22);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(when);
      osc.stop(when + 0.24);
    } else if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = col % 2 === 0 ? 1900 : 3800;
      filter.Q.value = 1.6;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.16 * vel, when);
      gain.gain.exponentialRampToValueAtTime(0.001, when + 0.09);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(when);
      src.stop(when + 0.11);
    }
  }

  /** Instant tactile audio preview when a user taps a cell on the grid. */
  triggerPreview(row: number, col: number, scale: MusicScale, voice: MusicVoice): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.scheduleNote(row, col, scale, voice, ctx.currentTime + 0.005, 0.92);
  }

  start(
    ownerId: string,
    pattern: MusicPattern,
    onStep?: StepListener,
    onStop?: StopListener,
  ): void {
    this.stop();
    const ctx = this.ensureContext();
    if (!ctx) return;

    const myRunId = ++this.runId;
    this.activeOwnerId = ownerId;
    this.pattern = pattern;
    this.onStep = onStep ?? null;
    this.onStop = onStop ?? null;
    this.currentStep = 0;
    this.nextNoteTime = ctx.currentTime + 0.04;

    if (this.delayNode) {
      const sixteenth = 60 / Math.max(64, Math.min(132, pattern.bpm)) / 4;
      this.delayNode.delayTime.setValueAtTime(sixteenth * 3, ctx.currentTime);
    }

    const scheduleAheadSec = 0.11;
    const tick = () => {
      if (!this.ctx || !this.pattern || this.runId !== myRunId) return;
      const bpm = Math.max(64, Math.min(132, this.pattern.bpm));
      const stepDur = 60 / bpm / 4;

      // Resync cleanly after background-tab throttling so oscillators never burst-fire in the past
      if (this.nextNoteTime < this.ctx.currentTime - stepDur) {
        this.nextNoteTime = this.ctx.currentTime + 0.02;
      }

      while (this.nextNoteTime < this.ctx.currentTime + scheduleAheadSec) {
        const step = this.currentStep;
        const when = this.nextNoteTime;

        for (const cell of this.pattern.cells) {
          if (cell.col === step) {
            this.scheduleNote(cell.row, cell.col, this.pattern.scale, this.pattern.voice, when);
          }
        }

        const delayMs = Math.max(0, (when - this.ctx.currentTime) * 1000);
        const timerHandle = window.setTimeout(() => {
          this.stepTimers.delete(timerHandle);
          if (this.runId === myRunId) {
            this.onStep?.(step);
          }
        }, delayMs);
        this.stepTimers.add(timerHandle);

        this.nextNoteTime += stepDur;
        this.currentStep = (this.currentStep + 1) % MUSIC_STEPS;
      }
    };

    tick();
    this.timerId = window.setInterval(tick, 25);
  }

  updatePattern(ownerId: string, pattern: MusicPattern): void {
    if (this.activeOwnerId !== ownerId) return;
    this.pattern = pattern;
    if (this.ctx && this.delayNode) {
      const sixteenth = 60 / Math.max(64, Math.min(132, pattern.bpm)) / 4;
      this.delayNode.delayTime.setTargetAtTime(sixteenth * 3, this.ctx.currentTime, 0.08);
    }
  }

  stop(ownerId?: string): void {
    if (ownerId && this.activeOwnerId !== ownerId) return;
    this.runId += 1;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    for (const handle of this.stepTimers) {
      window.clearTimeout(handle);
    }
    this.stepTimers.clear();
    const prevOnStop = this.onStop;
    this.activeOwnerId = null;
    this.pattern = null;
    this.onStep = null;
    this.onStop = null;
    prevOnStop?.();
  }

  isPlaying(ownerId?: string): boolean {
    if (ownerId) return this.activeOwnerId === ownerId;
    return this.activeOwnerId !== null;
  }
}

export const musicEngine = new NocturnalMusicEngine();
