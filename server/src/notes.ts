import crypto from "node:crypto";
import { sanitizeLang } from "./matchmaker.js";

/**
 * Privacy-first, RAM-only, burn-after-reading dead-drop vault for asynchronous stranger notes.
 *
 * Security & privacy invariants:
 * - Zero disk writes, zero database, zero IPs, zero user identifiers.
 * - Encrypted at rest in RAM with an ephemeral per-boot AES-256-GCM key (lost on restart).
 * - Atomic exchange pops a random existing note BEFORE inserting the caller's note so a
 *   stranger can never receive their own note without any server-side session/cookie tracking.
 * - Burn-after-reading: every note is delivered at most once, then deleted and zeroized.
 * - Exact timestamps are never exposed — only coarse age buckets (`just now` / `within the hour` /
 *   `a few hours ago` / `earlier today`) to prevent timing correlation.
 * - Salted-hash deduplication blocks identical spam floods without keeping plaintext.
 */

export interface NoteAtmosphere {
  region: string | null;
  localTime: string;
  vibe: string;
}

export type NoteAmbientScene = "rain" | "ember" | "space" | "cafe";

export interface SketchStroke {
  color: string;
  tool?: "glow" | "stardust" | "aurora" | "line" | "eraser";
  size?: "s" | "m" | "l";
  sym?: 1 | 2 | 4;
  points: Array<[number, number]>;
}

export type NoteRitual =
  | { kind: "question"; tier: "spark" | "deeper" | "midnight"; prompt: string }
  | { kind: "dilemma"; optionA: string; optionB: string; authorPick: "A" | "B" }
  | { kind: "story"; segments: string[]; maxTurns: number }
  | {
      kind: "sketch";
      prompt: string;
      strokes: SketchStroke[];
    }
  | {
      kind: "music";
      title: string;
      scale: "pentatonic" | "lofi" | "lydian" | "blues";
      voice: "rhodes" | "bell" | "pluck";
      bpm: number;
      cells: Array<[number, number]>;
    };

export interface StoredNotePayload {
  text: string;
  atmosphere: NoteAtmosphere | null;
  ritual?: NoteRitual | null;
  ambient?: NoteAmbientScene | null;
}

export interface RevealedNote {
  text: string;
  atmosphere: NoteAtmosphere | null;
  ritual: NoteRitual | null;
  ambient: NoteAmbientScene | null;
  coarseAge: string;
}

interface EncryptedVaultEntry {
  id: string;
  iv: Buffer;
  tag: Buffer;
  ct: Buffer;
  createdAt: number;
  dedupHash: string;
  lang: string | null;
}

const MAX_NOTE_CHARS = 600;
const MAX_VAULT_SIZE = 2000;
const NOTE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const DEDUP_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const ALLOWED_VIBES = new Set(["Late night", "Dawn", "Morning", "Afternoon", "Evening", "Night"]);
const ALLOWED_TIERS = new Set(["spark", "deeper", "midnight"]);
const ALLOWED_AMBIENTS = new Set(["rain", "ember", "space", "cafe"]);
const ALLOWED_INKS = new Set([
  "#E6A960",
  "#34D399",
  "#F3F2EE",
  "#93C5FD",
  "#FDA4AF",
  "#C4B5FD",
  "#FDE047",
  "#FB923C",
]);
const ALLOWED_TOOLS = new Set(["glow", "stardust", "aurora", "line", "eraser"]);
const ALLOWED_SIZES = new Set(["s", "m", "l"]);
const ALLOWED_MUSIC_SCALES = new Set(["pentatonic", "lofi", "lydian", "blues"]);
const ALLOWED_MUSIC_VOICES = new Set(["rhodes", "bell", "pluck"]);
const MAX_SKETCH_STROKES = 50;
const MAX_SKETCH_POINTS_PER_STROKE = 80;
const MAX_STORY_SEGMENTS = 8;

function cleanLine(raw: unknown, maxLen: number): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw
    .replace(/\r\n?/g, " ")
    .replace(/[\x00-\x1F\x7F]/g, "")
    .trim();
  if (cleaned.length === 0 || cleaned.length > maxLen) return null;
  return cleaned;
}

function clamp01(val: unknown): number | null {
  if (typeof val !== "number" || !Number.isFinite(val)) return null;
  return Math.max(0, Math.min(1, Math.round(val * 1000) / 1000));
}

export function sanitizeNoteAmbient(raw: unknown): NoteAmbientScene | null {
  if (typeof raw !== "string" || !ALLOWED_AMBIENTS.has(raw)) return null;
  return raw as NoteAmbientScene;
}

export function sanitizeNoteRitual(raw: unknown): NoteRitual | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  switch (obj.kind) {
    case "question": {
      if (typeof obj.tier !== "string" || !ALLOWED_TIERS.has(obj.tier)) return null;
      const prompt = cleanLine(obj.prompt, 240);
      if (!prompt) return null;
      return { kind: "question", tier: obj.tier as "spark" | "deeper" | "midnight", prompt };
    }
    case "dilemma": {
      const optionA = cleanLine(obj.optionA, 140);
      const optionB = cleanLine(obj.optionB, 140);
      if (!optionA || !optionB || (obj.authorPick !== "A" && obj.authorPick !== "B")) return null;
      return { kind: "dilemma", optionA, optionB, authorPick: obj.authorPick };
    }
    case "story": {
      if (
        !Array.isArray(obj.segments) ||
        obj.segments.length < 2 ||
        obj.segments.length > MAX_STORY_SEGMENTS
      ) {
        return null;
      }
      const segments: string[] = [];
      for (const seg of obj.segments) {
        const cleaned = cleanLine(seg, 80);
        if (!cleaned) return null;
        segments.push(cleaned);
      }
      return { kind: "story", segments, maxTurns: MAX_STORY_SEGMENTS };
    }
    case "sketch": {
      const prompt = cleanLine(obj.prompt, 140);
      if (!prompt || !Array.isArray(obj.strokes) || obj.strokes.length === 0) return null;
      const strokes: SketchStroke[] = [];
      for (const s of obj.strokes.slice(0, MAX_SKETCH_STROKES)) {
        if (!s || typeof s !== "object") return null;
        const so = s as Record<string, unknown>;
        if (typeof so.color !== "string" || !ALLOWED_INKS.has(so.color)) return null;
        if (!Array.isArray(so.points) || so.points.length === 0) return null;
        const points: Array<[number, number]> = [];
        for (const pt of so.points.slice(0, MAX_SKETCH_POINTS_PER_STROKE)) {
          if (!Array.isArray(pt) || pt.length !== 2) return null;
          const x = clamp01(pt[0]);
          const y = clamp01(pt[1]);
          if (x === null || y === null) return null;
          points.push([x, y]);
        }
        const tool =
          typeof so.tool === "string" && ALLOWED_TOOLS.has(so.tool)
            ? (so.tool as SketchStroke["tool"])
            : "glow";
        const size =
          typeof so.size === "string" && ALLOWED_SIZES.has(so.size)
            ? (so.size as SketchStroke["size"])
            : "m";
        const sym = so.sym === 2 || so.sym === 4 ? so.sym : 1;
        strokes.push({ color: so.color, tool, size, sym, points });
      }
      return strokes.length > 0 ? { kind: "sketch", prompt, strokes } : null;
    }
    case "music": {
      const title = cleanLine(obj.title, 80);
      const bpm = obj.bpm;
      if (
        !title ||
        typeof obj.scale !== "string" ||
        !ALLOWED_MUSIC_SCALES.has(obj.scale) ||
        typeof obj.voice !== "string" ||
        !ALLOWED_MUSIC_VOICES.has(obj.voice) ||
        typeof bpm !== "number" ||
        !Number.isInteger(bpm) ||
        bpm < 64 ||
        bpm > 132 ||
        !Array.isArray(obj.cells) ||
        obj.cells.length === 0 ||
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
      cells.sort((a, b) => a[0] * 16 + a[1] - (b[0] * 16 + b[1]));
      return cells.length > 0
        ? {
            kind: "music",
            title,
            scale: obj.scale as "pentatonic" | "lofi" | "lydian" | "blues",
            voice: obj.voice as "rhodes" | "bell" | "pluck",
            bpm,
            cells,
          }
        : null;
    }
    default:
      return null;
  }
}

export function sanitizeNoteText(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  // Strip NUL and non-printable control chars except newline & tab, normalize line endings.
  const cleaned = raw
    .replace(/\r\n?/g, "\n")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .trim();
  if (cleaned.length === 0 || cleaned.length > MAX_NOTE_CHARS) return null;
  return cleaned;
}

export function sanitizeNoteAtmosphere(raw: unknown): NoteAtmosphere | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.localTime !== "string" || !/^~\d{2}:\d{2}$/.test(obj.localTime)) return null;
  if (typeof obj.vibe !== "string" || !ALLOWED_VIBES.has(obj.vibe)) return null;

  let region: string | null = null;
  if (typeof obj.region === "string") {
    const trimmed = obj.region.trim();
    if (trimmed.length > 0 && trimmed.length <= 32 && /^[A-Za-z ]+$/.test(trimmed)) {
      region = trimmed;
    }
  }
  return { region, localTime: obj.localTime, vibe: obj.vibe };
}

function formatCoarseAge(ageMs: number): string {
  if (ageMs < 5 * 60_000) return "left moments ago";
  if (ageMs < 60 * 60_000) return "left within the hour";
  if (ageMs < 6 * 60 * 60_000) return "left a few hours ago";
  return "left earlier";
}

export class DeadDropVault {
  private readonly vaultKey: Buffer;
  private readonly dedupSalt: Buffer;
  private readonly entries: EncryptedVaultEntry[] = [];
  private readonly recentHashes = new Map<string, number>();

  constructor(private readonly nowFn: () => number = () => Date.now()) {
    this.vaultKey = crypto.randomBytes(32);
    this.dedupSalt = crypto.randomBytes(16);
  }

  get size(): number {
    this.purgeExpired();
    return this.entries.length;
  }

  private encryptPayload(
    payload: StoredNotePayload,
    id: string,
    dedupHash: string,
    lang: string | null,
  ): EncryptedVaultEntry {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", this.vaultKey, iv);
    const plain = Buffer.from(JSON.stringify(payload), "utf8");
    const ct = Buffer.concat([cipher.update(plain), cipher.final()]);
    const tag = cipher.getAuthTag();
    plain.fill(0);
    return { id, iv, tag, ct, createdAt: this.nowFn(), dedupHash, lang };
  }

  private decryptAndZeroize(entry: EncryptedVaultEntry): RevealedNote {
    const decipher = crypto.createDecipheriv("aes-256-gcm", this.vaultKey, entry.iv);
    decipher.setAuthTag(entry.tag);
    const plain = Buffer.concat([decipher.update(entry.ct), decipher.final()]);
    const parsed = JSON.parse(plain.toString("utf8")) as StoredNotePayload;
    plain.fill(0);
    entry.ct.fill(0);
    entry.iv.fill(0);
    entry.tag.fill(0);

    return {
      text: parsed.text,
      atmosphere: parsed.atmosphere,
      ritual: parsed.ritual ?? null,
      ambient: parsed.ambient ?? null,
      coarseAge: formatCoarseAge(Math.max(0, this.nowFn() - entry.createdAt)),
    };
  }

  private zeroizeEntry(entry: EncryptedVaultEntry): void {
    entry.ct.fill(0);
    entry.iv.fill(0);
    entry.tag.fill(0);
  }

  private purgeExpired(): void {
    const now = this.nowFn();
    for (let i = this.entries.length - 1; i >= 0; i--) {
      const entry = this.entries[i]!;
      if (now - entry.createdAt > NOTE_TTL_MS) {
        this.zeroizeEntry(entry);
        this.entries.splice(i, 1);
      }
    }
    for (const [hash, ts] of this.recentHashes) {
      if (now - ts > DEDUP_WINDOW_MS) {
        this.recentHashes.delete(hash);
      }
    }
  }

  private hashForDedup(payload: StoredNotePayload): string {
    const key =
      payload.ritual?.kind === "sketch"
        ? `sketch:${payload.ritual.prompt}:${payload.ritual.strokes.length}:${JSON.stringify(payload.ritual.strokes[0]?.points[0] ?? [])}:${payload.text}`
        : payload.ritual?.kind === "music"
          ? `music:${payload.ritual.scale}:${payload.ritual.voice}:${payload.ritual.bpm}:${JSON.stringify(payload.ritual.cells)}:${payload.text.trim().toLowerCase()}`
          : payload.ritual?.kind === "story"
            ? `story:${payload.ritual.segments.join("|")}`
            : payload.ritual?.kind === "dilemma"
              ? `dilemma:${payload.ritual.optionA}|${payload.ritual.optionB}|${payload.ritual.authorPick}`
              : payload.text.trim().toLowerCase().replace(/\s+/g, " ");
    return crypto.createHmac("sha256", this.dedupSalt).update(key).digest("hex");
  }

  /**
   * Draws and atomically burns one random unread note from the vault, preferring notes
   * written in `rawLang` when available and falling back to any unread note.
   * Optional `excludeIds` (client's own ephemeral dropped note IDs held in RAM) prevents
   * self-delivery without storing any user identity on the server.
   */
  draw(excludeIds?: ReadonlySet<string>, rawLang?: unknown): RevealedNote | null {
    this.purgeExpired();
    const preferredLang = sanitizeLang(rawLang);
    const sameLangCandidates: number[] = [];
    const allCandidates: number[] = [];
    for (let i = 0; i < this.entries.length; i++) {
      const entry = this.entries[i]!;
      if (!excludeIds?.has(entry.id)) {
        allCandidates.push(i);
        if (preferredLang !== null && entry.lang === preferredLang) {
          sameLangCandidates.push(i);
        }
      }
    }
    const pool = sameLangCandidates.length > 0 ? sameLangCandidates : allCandidates;
    if (pool.length === 0) return null;

    const pick = pool[crypto.randomInt(pool.length)]!;
    const [entry] = this.entries.splice(pick, 1);
    if (!entry) return null;
    return this.decryptAndZeroize(entry);
  }

  /**
   * Atomically pops one random existing stranger note BEFORE sealing the caller's note,
   * guaranteeing zero self-delivery with zero cookies/IPs/user IDs.
   */
  exchange(
    payload: StoredNotePayload,
    excludeIds?: ReadonlySet<string>,
    rawLang?: unknown,
  ): { receiptId: string; received: RevealedNote | null; duplicate: boolean } {
    this.purgeExpired();

    const dedupHash = this.hashForDedup(payload);
    if (this.recentHashes.has(dedupHash)) {
      return { receiptId: "", received: null, duplicate: true };
    }

    const lang = sanitizeLang(rawLang);

    // Pop an existing stranger's note FIRST so the caller can never draw their own.
    const received = this.draw(excludeIds, lang);

    const receiptId = crypto.randomBytes(12).toString("hex");
    const encrypted = this.encryptPayload(payload, receiptId, dedupHash, lang);

    if (this.entries.length >= MAX_VAULT_SIZE) {
      const evicted = this.entries.shift();
      if (evicted) this.zeroizeEntry(evicted);
    }
    this.entries.push(encrypted);
    this.recentHashes.set(dedupHash, this.nowFn());

    return { receiptId, received, duplicate: false };
  }

  destroy(): void {
    for (const entry of this.entries) {
      this.zeroizeEntry(entry);
    }
    this.entries.length = 0;
    this.recentHashes.clear();
    this.vaultKey.fill(0);
    this.dedupSalt.fill(0);
  }
}
