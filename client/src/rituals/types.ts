export type QuestionTier = "spark" | "deeper" | "midnight";

export type RitualPreset = "question" | "dilemma" | "story" | "canvas" | "music" | "ambient";

export type MusicScale = "pentatonic" | "lofi" | "lydian" | "blues";
export type MusicVoice = "rhodes" | "bell" | "pluck";

export const MUSIC_SCALES: readonly MusicScale[] = [
  "pentatonic",
  "lofi",
  "lydian",
  "blues",
] as const;

export const MUSIC_VOICES: readonly MusicVoice[] = ["rhodes", "bell", "pluck"] as const;

export interface MusicCell {
  row: number;
  col: number;
  by: "me" | "stranger";
}

export interface MusicPattern {
  scale: MusicScale;
  voice: MusicVoice;
  bpm: number;
  cells: MusicCell[];
}

export type AmbientScene = "off" | "rain" | "ember" | "space" | "cafe";

export type CanvasInkColor =
  | "#E6A960"
  | "#34D399"
  | "#F3F2EE"
  | "#93C5FD"
  | "#FDA4AF"
  | "#C4B5FD"
  | "#FDE047"
  | "#FB923C";

export type CanvasTool = "glow" | "stardust" | "aurora" | "line" | "eraser";
export type BrushSize = "s" | "m" | "l";
export type SymmetryMode = 1 | 2 | 4;

export const CANVAS_INKS: readonly CanvasInkColor[] = [
  "#E6A960", // Warm Amber
  "#34D399", // Emerald
  "#F3F2EE", // Moonlight Ivory
  "#93C5FD", // Starlight Blue
  "#FDA4AF", // Rose Ember
  "#C4B5FD", // Twilight Violet
  "#FDE047", // Solar Gold
  "#FB923C", // Sunset Coral
] as const;

export const CANVAS_TOOLS: readonly CanvasTool[] = [
  "glow",
  "stardust",
  "aurora",
  "line",
  "eraser",
] as const;

export const BRUSH_SIZES: readonly BrushSize[] = ["s", "m", "l"] as const;

export const AMBIENT_SCENES: readonly AmbientScene[] = [
  "off",
  "rain",
  "ember",
  "space",
  "cafe",
] as const;

export const CHIME_KEYS = ["D", "E", "F♯", "A", "B"] as const;

export interface CanvasStroke {
  id: string;
  sender: "me" | "stranger";
  color: CanvasInkColor;
  tool?: CanvasTool;
  size?: BrushSize;
  sym?: SymmetryMode;
  /** Normalized 0..1 coordinates so strokes align identically across desktop & mobile canvases. */
  points: Array<[number, number]>;
}

export interface StorySegment {
  sender: "me" | "stranger" | "seed";
  text: string;
}

export type RitualItem =
  | {
      kind: "question";
      id: string;
      ritualNumber: number;
      tier: QuestionTier;
      prompt: string;
      by: "me" | "stranger";
      timestamp: number;
    }
  | {
      kind: "dilemma";
      id: string;
      optionA: string;
      optionB: string;
      myPick: "A" | "B" | null;
      peerPick: "A" | "B" | null;
      by: "me" | "stranger";
      timestamp: number;
    }
  | {
      kind: "story";
      id: string;
      segments: StorySegment[];
      nextTurn: "me" | "stranger";
      finished: boolean;
      timestamp: number;
    }
  | {
      kind: "artwork";
      id: string;
      prompt: string;
      strokes: CanvasStroke[];
      by: "me" | "stranger";
      timestamp: number;
    }
  | {
      kind: "music";
      id: string;
      title: string;
      scale: MusicScale;
      voice: MusicVoice;
      bpm: number;
      cells: MusicCell[];
      by: "me" | "stranger";
      timestamp: number;
    };

/** Encrypted wire events sent inside `DecryptedPayload` over WebRTC DataChannel. */
export type RitualEvent =
  | { op: "question"; id: string; tier: QuestionTier; prompt: string }
  | { op: "dilemma"; id: string; optionA: string; optionB: string }
  | { op: "dilemma_vote"; id: string; pick: "A" | "B" }
  | { op: "story_start"; id: string; seed: string }
  | { op: "story_turn"; id: string; words: string }
  | { op: "story_end"; id: string }
  | { op: "canvas_open"; promptIdx: number }
  | { op: "canvas_prompt"; promptIdx: number }
  | {
      op: "canvas_stroke";
      strokeId: string;
      color: CanvasInkColor;
      tool?: CanvasTool;
      size?: BrushSize;
      sym?: SymmetryMode;
      points: Array<[number, number]>;
    }
  | { op: "canvas_cursor"; x: number; y: number; color: CanvasInkColor; active: boolean }
  | { op: "canvas_undo"; strokeId: string }
  | { op: "canvas_clear" }
  | { op: "canvas_drop"; id: string; prompt: string }
  | { op: "ambient"; scene: AmbientScene }
  | { op: "chime"; note: number }
  | { op: "music_open" }
  | { op: "music_toggle"; row: number; col: number; on: boolean }
  | { op: "music_meta"; scale: MusicScale; voice: MusicVoice; bpm: number }
  | {
      op: "music_seed";
      scale: MusicScale;
      voice: MusicVoice;
      bpm: number;
      cells: Array<[number, number]>;
    }
  | { op: "music_clear" }
  | { op: "music_drop"; id: string; title: string };

const ALLOWED_TIERS = new Set<string>(["spark", "deeper", "midnight"]);
const ALLOWED_INKS = new Set<string>(CANVAS_INKS);
const ALLOWED_TOOLS = new Set<string>(CANVAS_TOOLS);
const ALLOWED_SIZES = new Set<string>(BRUSH_SIZES);
const ALLOWED_SCENES = new Set<string>(AMBIENT_SCENES);
const ALLOWED_MUSIC_SCALES = new Set<string>(MUSIC_SCALES);
const ALLOWED_MUSIC_VOICES = new Set<string>(MUSIC_VOICES);

function cleanString(val: unknown, maxLen: number): string | null {
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}

function clamp01(n: unknown): number | null {
  if (typeof n !== "number" || !Number.isFinite(n)) return null;
  return Math.max(0, Math.min(1, Math.round(n * 1000) / 1000));
}

/** Splits user text into words cleanly for the 3-Word Story ritual. */
export function splitWords(text: string): string[] {
  return text
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);
}

/** Validates a 3-word story contribution (1–3 words, bounded length). */
export function normalizeStoryWords(text: string): string | null {
  const words = splitWords(text);
  if (words.length !== 3) return null;
  const joined = words.join(" ").slice(0, 80);
  return joined.length > 0 ? joined : null;
}

/**
 * Strictly validates and bounds any peer-supplied RitualEvent so a hostile peer
 * cannot inject malformed coordinates, unbounded strings, or invalid enum values.
 */
export function sanitizeRitualEvent(raw: unknown): RitualEvent | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const op = obj.op;
  if (typeof op !== "string") return null;

  switch (op) {
    case "question": {
      const id = cleanString(obj.id, 64);
      const prompt = cleanString(obj.prompt, 240);
      if (!id || !prompt || typeof obj.tier !== "string" || !ALLOWED_TIERS.has(obj.tier)) {
        return null;
      }
      return { op: "question", id, tier: obj.tier as QuestionTier, prompt };
    }

    case "dilemma": {
      const id = cleanString(obj.id, 64);
      const optionA = cleanString(obj.optionA, 140);
      const optionB = cleanString(obj.optionB, 140);
      if (!id || !optionA || !optionB) return null;
      return { op: "dilemma", id, optionA, optionB };
    }

    case "dilemma_vote": {
      const id = cleanString(obj.id, 64);
      if (!id || (obj.pick !== "A" && obj.pick !== "B")) return null;
      return { op: "dilemma_vote", id, pick: obj.pick };
    }

    case "story_start": {
      const id = cleanString(obj.id, 64);
      const seed = cleanString(obj.seed, 100);
      if (!id || !seed) return null;
      return { op: "story_start", id, seed };
    }

    case "story_turn": {
      const id = cleanString(obj.id, 64);
      if (!id || typeof obj.words !== "string") return null;
      const words = normalizeStoryWords(obj.words);
      if (!words) return null;
      return { op: "story_turn", id, words };
    }

    case "story_end": {
      const id = cleanString(obj.id, 64);
      if (!id) return null;
      return { op: "story_end", id };
    }

    case "canvas_open":
    case "canvas_prompt": {
      const idx = obj.promptIdx;
      if (typeof idx !== "number" || !Number.isInteger(idx) || idx < 0 || idx > 64) return null;
      return { op, promptIdx: idx };
    }

    case "canvas_stroke": {
      const strokeId = cleanString(obj.strokeId, 64);
      if (!strokeId || typeof obj.color !== "string" || !ALLOWED_INKS.has(obj.color)) return null;
      if (!Array.isArray(obj.points) || obj.points.length === 0 || obj.points.length > 64) {
        return null;
      }
      const points: Array<[number, number]> = [];
      for (const pt of obj.points) {
        if (!Array.isArray(pt) || pt.length !== 2) return null;
        const x = clamp01(pt[0]);
        const y = clamp01(pt[1]);
        if (x === null || y === null) return null;
        points.push([x, y]);
      }
      const tool: CanvasTool =
        typeof obj.tool === "string" && ALLOWED_TOOLS.has(obj.tool)
          ? (obj.tool as CanvasTool)
          : "glow";
      const size: BrushSize =
        typeof obj.size === "string" && ALLOWED_SIZES.has(obj.size) ? (obj.size as BrushSize) : "m";
      const sym: SymmetryMode = obj.sym === 2 || obj.sym === 4 ? obj.sym : 1;
      return {
        op: "canvas_stroke",
        strokeId,
        color: obj.color as CanvasInkColor,
        tool,
        size,
        sym,
        points,
      };
    }

    case "canvas_cursor": {
      const x = clamp01(obj.x);
      const y = clamp01(obj.y);
      if (
        x === null ||
        y === null ||
        typeof obj.color !== "string" ||
        !ALLOWED_INKS.has(obj.color)
      ) {
        return null;
      }
      return {
        op: "canvas_cursor",
        x,
        y,
        color: obj.color as CanvasInkColor,
        active: Boolean(obj.active),
      };
    }

    case "canvas_undo": {
      const strokeId = cleanString(obj.strokeId, 64);
      if (!strokeId) return null;
      return { op: "canvas_undo", strokeId };
    }

    case "canvas_clear":
      return { op: "canvas_clear" };

    case "canvas_drop": {
      const id = cleanString(obj.id, 64);
      const prompt = cleanString(obj.prompt, 140);
      if (!id || !prompt) return null;
      return { op: "canvas_drop", id, prompt };
    }

    case "ambient": {
      if (typeof obj.scene !== "string" || !ALLOWED_SCENES.has(obj.scene)) return null;
      return { op: "ambient", scene: obj.scene as AmbientScene };
    }

    case "chime": {
      const note = obj.note;
      if (typeof note !== "number" || !Number.isInteger(note) || note < 0 || note > 4) return null;
      return { op: "chime", note };
    }

    case "music_open":
      return { op: "music_open" };

    case "music_toggle": {
      const row = obj.row;
      const col = obj.col;
      if (
        typeof row !== "number" ||
        !Number.isInteger(row) ||
        row < 0 ||
        row > 5 ||
        typeof col !== "number" ||
        !Number.isInteger(col) ||
        col < 0 ||
        col > 15
      ) {
        return null;
      }
      return { op: "music_toggle", row, col, on: Boolean(obj.on) };
    }

    case "music_meta": {
      const bpm = obj.bpm;
      if (
        typeof obj.scale !== "string" ||
        !ALLOWED_MUSIC_SCALES.has(obj.scale) ||
        typeof obj.voice !== "string" ||
        !ALLOWED_MUSIC_VOICES.has(obj.voice) ||
        typeof bpm !== "number" ||
        !Number.isInteger(bpm) ||
        bpm < 64 ||
        bpm > 132
      ) {
        return null;
      }
      return {
        op: "music_meta",
        scale: obj.scale as MusicScale,
        voice: obj.voice as MusicVoice,
        bpm,
      };
    }

    case "music_seed": {
      const bpm = obj.bpm;
      if (
        typeof obj.scale !== "string" ||
        !ALLOWED_MUSIC_SCALES.has(obj.scale) ||
        typeof obj.voice !== "string" ||
        !ALLOWED_MUSIC_VOICES.has(obj.voice) ||
        typeof bpm !== "number" ||
        !Number.isInteger(bpm) ||
        bpm < 64 ||
        bpm > 132 ||
        !Array.isArray(obj.cells) ||
        obj.cells.length > 96
      ) {
        return null;
      }
      const seen = new Set<string>();
      const cells: Array<[number, number]> = [];
      for (const pair of obj.cells) {
        if (!Array.isArray(pair) || pair.length !== 2) return null;
        const [r, c] = pair;
        if (
          typeof r !== "number" ||
          !Number.isInteger(r) ||
          r < 0 ||
          r > 5 ||
          typeof c !== "number" ||
          !Number.isInteger(c) ||
          c < 0 ||
          c > 15
        ) {
          return null;
        }
        const key = `${r}:${c}`;
        if (!seen.has(key)) {
          seen.add(key);
          cells.push([r, c]);
        }
      }
      return {
        op: "music_seed",
        scale: obj.scale as MusicScale,
        voice: obj.voice as MusicVoice,
        bpm,
        cells,
      };
    }

    case "music_clear":
      return { op: "music_clear" };

    case "music_drop": {
      const id = cleanString(obj.id, 64);
      const title = cleanString(obj.title, 80);
      if (!id || !title) return null;
      return { op: "music_drop", id, title };
    }

    default:
      return null;
  }
}
