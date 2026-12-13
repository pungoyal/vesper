import { Music2, Pause, Play, Send, Sparkles, Trash2, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  MUSIC_PRESETS,
  MUSIC_ROWS,
  MUSIC_SCALE_INFO,
  MUSIC_STEPS,
  MUSIC_VOICE_LABELS,
  musicEngine,
} from "../audio/musicEngine";
import { useI18n } from "../i18n";
import {
  MUSIC_SCALES,
  MUSIC_VOICES,
  type MusicPattern,
  type MusicScale,
  type MusicVoice,
  type RitualEvent,
} from "../rituals/types";

const BPM_OPTIONS = [76, 84, 96, 112] as const;

interface MusicLoomStudioProps {
  pattern: MusicPattern;
  compact?: boolean;
  showLegend?: boolean;
  disabled?: boolean;
  onToggleCell: (row: number, col: number, nextOn: boolean) => void;
  onChangeMeta: (scale: MusicScale, voice: MusicVoice, bpm: number) => void;
  onSeedPreset: (presetIndex: number) => void;
  onClear: () => void;
}

/**
 * Tactile 6×16 harmonically locked nocturnal step-sequencer.
 * Reusable across Live P2P Music Loom modal, Async Dead-Drop composer, and Landing Spotlight.
 */
export function MusicLoomStudio({
  pattern,
  compact = false,
  showLegend = false,
  disabled = false,
  onToggleCell,
  onChangeMeta,
  onSeedPreset,
  onClear,
}: MusicLoomStudioProps) {
  const { t } = useI18n();
  const ownerId = useId();
  const [playing, setPlaying] = useState(false);
  const [playhead, setPlayhead] = useState(-1);
  const [presetIdx, setPresetIdx] = useState(0);
  const paintModeRef = useRef<boolean | null>(null);
  const visitedRef = useRef<Set<string>>(new Set());

  const cellMap = useMemo(() => {
    const map = new Map<string, "me" | "stranger">();
    for (const c of pattern.cells) {
      map.set(`${c.row}:${c.col}`, c.by);
    }
    return map;
  }, [pattern.cells]);

  useEffect(() => {
    if (playing) {
      musicEngine.updatePattern(ownerId, pattern);
    }
  }, [ownerId, pattern, playing]);

  useEffect(() => {
    return () => {
      musicEngine.stop(ownerId);
    };
  }, [ownerId]);

  useEffect(() => {
    const stopPaint = () => {
      paintModeRef.current = null;
      visitedRef.current.clear();
    };
    window.addEventListener("pointerup", stopPaint);
    window.addEventListener("pointercancel", stopPaint);
    return () => {
      window.removeEventListener("pointerup", stopPaint);
      window.removeEventListener("pointercancel", stopPaint);
    };
  }, []);

  const handleEngineStopped = () => {
    setPlaying(false);
    setPlayhead(-1);
  };

  const togglePlay = () => {
    if (playing) {
      musicEngine.stop(ownerId);
      return;
    }
    setPlaying(true);
    musicEngine.start(ownerId, pattern, (step) => setPlayhead(step), handleEngineStopped);
  };

  const applyCell = (row: number, col: number, nextOn: boolean) => {
    if (disabled) return;
    const key = `${row}:${col}`;
    if (visitedRef.current.has(key)) return;
    visitedRef.current.add(key);
    if (nextOn) {
      musicEngine.triggerPreview(row, col, pattern.scale, pattern.voice);
    }
    onToggleCell(row, col, nextOn);
  };

  /** Unified mouse + touch drag painting via hit-testing so iOS/Android implicit pointer capture works cleanly. */
  const handleGridPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || paintModeRef.current === null) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const btn = el?.closest<HTMLButtonElement>("button[data-row][data-col]");
    if (!btn) return;
    const row = Number(btn.dataset.row);
    const col = Number(btn.dataset.col);
    if (Number.isInteger(row) && Number.isInteger(col)) {
      applyCell(row, col, paintModeRef.current);
    }
  };

  const handleSeed = () => {
    if (disabled) return;
    const nextIdx = presetIdx % MUSIC_PRESETS.length;
    setPresetIdx((n) => (n + 1) % MUSIC_PRESETS.length);
    onSeedPreset(nextIdx);
    if (!playing) {
      const preset = MUSIC_PRESETS[nextIdx]!;
      const seeded: MusicPattern = {
        scale: preset.scale,
        voice: preset.voice,
        bpm: preset.bpm,
        cells: preset.cells.map(([row, col]) => ({ row, col, by: "me" })),
      };
      setPlaying(true);
      musicEngine.start(ownerId, seeded, (step) => setPlayhead(step), handleEngineStopped);
    }
  };

  const scaleInfo = MUSIC_SCALE_INFO[pattern.scale];
  const nextBpm = () => {
    if (disabled) return;
    const idx = BPM_OPTIONS.findIndex((b) => b >= pattern.bpm);
    const next = BPM_OPTIONS[(idx + 1) % BPM_OPTIONS.length] ?? 84;
    onChangeMeta(pattern.scale, pattern.voice, next);
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Transport + Musical Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={togglePlay}
            aria-pressed={playing}
            aria-label={playing ? "Pause music loop" : "Play music loop"}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12px] font-medium transition-all active:scale-95 cursor-pointer ${
              playing ? "bg-verdigris text-verdigris-ink" : "bg-wax hover:bg-wax-hover text-wax-ink"
            }`}
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{playing ? "Pause" : "Play"}</span>
          </button>

          <button
            type="button"
            disabled={disabled}
            onClick={handleSeed}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-paper border border-hairline-strong hover:border-wax/60 text-[12px] text-ink transition-colors cursor-pointer active:scale-95 disabled:opacity-40 disabled:cursor-default"
          >
            <Sparkles className="w-3 h-3 text-wax" />
            <span>Groove</span>
          </button>

          <button
            type="button"
            disabled={disabled}
            onClick={nextBpm}
            aria-label="Change tempo"
            dir="ltr"
            className="px-2.5 py-1.5 rounded-full bg-paper border border-hairline hover:border-hairline-strong font-mono text-[11px] text-slate hover:text-ink tabular-nums transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-default"
          >
            {pattern.bpm} BPM
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {showLegend && (
            <div className="hidden sm:inline-flex items-center gap-2.5 pe-2 font-mono text-[10.5px] text-slate">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#E6A960]" />
                <span>{t("shareCardYou")}</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-[#34D399]" />
                <span>{t("shareCardStranger")}</span>
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onClear}
            disabled={disabled || pattern.cells.length === 0}
            aria-label={t("ritualCanvasClear")}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-paper border border-hairline text-[11px] font-mono text-slate hover:text-wax hover:border-wax/40 disabled:opacity-40 transition-colors cursor-pointer disabled:cursor-default"
          >
            <Trash2 className="w-3 h-3" />
            {!compact && <span>{t("ritualCanvasClear")}</span>}
          </button>
        </div>
      </div>

      {/* Tactile 6×16 Illuminated Step Matrix (fits 375px cleanly, touch-none for drag painting) */}
      <div
        dir="ltr"
        onPointerMove={handleGridPointerMove}
        className="rounded-xl bg-[#0B0D14] border border-white/10 p-2 sm:p-3 select-none touch-none"
      >
        <div className="flex flex-col gap-1 sm:gap-1.5">
          {Array.from({ length: MUSIC_ROWS }).map((_, row) => {
            const isPerc = row === 5;
            const isBass = row === 4;
            return (
              <div
                key={row}
                className={`grid grid-cols-[1.85rem_1fr] sm:grid-cols-[2.2rem_1fr] items-center gap-1.5 sm:gap-2 ${
                  isBass ? "pt-1 border-t border-white/8" : ""
                }`}
              >
                <span
                  className={`font-mono text-[9px] sm:text-[9.5px] text-end pe-0.5 tabular-nums ${
                    isPerc ? "text-[#34D399]/80" : isBass ? "text-[#E6A960]/85" : "text-[#8E96AF]"
                  }`}
                >
                  {scaleInfo.noteNames[row]}
                </span>

                <div className="grid grid-cols-16 gap-0.5 sm:gap-1">
                  {Array.from({ length: MUSIC_STEPS }).map((__, col) => {
                    const owner = cellMap.get(`${row}:${col}`);
                    const active = owner !== undefined;
                    const isHead = playing && playhead === col;
                    const isBarStart = col % 4 === 0;

                    return (
                      <button
                        key={col}
                        type="button"
                        disabled={disabled}
                        data-row={row}
                        data-col={col}
                        aria-label={`${scaleInfo.noteNames[row]} step ${col + 1}`}
                        aria-pressed={active}
                        onPointerDown={(e) => {
                          if (disabled) return;
                          e.preventDefault();
                          visitedRef.current.clear();
                          const nextOn = !active;
                          paintModeRef.current = nextOn;
                          applyCell(row, col, nextOn);
                        }}
                        onKeyDown={(e) => {
                          if (disabled) return;
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            visitedRef.current.clear();
                            applyCell(row, col, !active);
                          }
                        }}
                        className={`rounded-[4px] sm:rounded-[5px] transition-all duration-100 cursor-pointer disabled:cursor-default focus-visible:outline-1 focus-visible:outline-wax ${
                          compact ? "h-5 sm:h-6" : "h-6 sm:h-7"
                        } ${
                          active
                            ? owner === "stranger"
                              ? `bg-[#34D399] ${isHead ? "scale-110 shadow-[0_0_14px_rgba(52,211,153,0.9)]" : "shadow-[0_0_8px_rgba(52,211,153,0.45)]"}`
                              : `bg-[#E6A960] ${isHead ? "scale-110 shadow-[0_0_14px_rgba(230,169,96,0.95)]" : "shadow-[0_0_8px_rgba(230,169,96,0.45)]"}`
                            : isHead
                              ? "bg-white/20"
                              : isBarStart
                                ? "bg-white/[0.08] hover:bg-white/[0.16]"
                                : "bg-white/[0.035] hover:bg-white/[0.12]"
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Scale & Synth Voice Selectors */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {MUSIC_SCALES.map((sc) => {
            const active = pattern.scale === sc;
            return (
              <button
                key={sc}
                type="button"
                disabled={disabled}
                onClick={() => onChangeMeta(sc, pattern.voice, pattern.bpm)}
                aria-pressed={active}
                className={`px-2.5 py-1 rounded-full font-mono text-[10.5px] border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-default ${
                  active
                    ? "bg-ink border-ink text-paper font-medium"
                    : "bg-paper border-hairline text-slate hover:text-ink"
                }`}
              >
                {sc === "pentatonic"
                  ? "Pentatonic"
                  : sc === "lofi"
                    ? "Lo-Fi"
                    : sc === "lydian"
                      ? "Lydian"
                      : "Soul"}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1">
          {MUSIC_VOICES.map((v) => {
            const active = pattern.voice === v;
            return (
              <button
                key={v}
                type="button"
                disabled={disabled}
                onClick={() => onChangeMeta(pattern.scale, v, pattern.bpm)}
                aria-pressed={active}
                className={`px-2.5 py-1 rounded-full font-mono text-[10.5px] border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-default ${
                  active
                    ? "bg-wax-soft border-wax/45 text-wax font-medium"
                    : "bg-paper border-hairline text-slate hover:text-ink"
                }`}
              >
                {MUSIC_VOICE_LABELS[v]}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface MusicLoomSheetProps {
  open: boolean;
  isConnected: boolean;
  pattern: MusicPattern;
  onSendRitual: (event: RitualEvent) => Promise<void>;
  onClose: () => void;
}

export function MusicLoomSheet({
  open,
  isConnected,
  pattern,
  onSendRitual,
  onClose,
}: MusicLoomSheetProps) {
  const { t } = useI18n();
  const [title, setTitle] = useState("Midnight Duet");

  if (!open) return null;

  const handleDrop = () => {
    if (!isConnected || pattern.cells.length === 0) return;
    const id =
      typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `m-${Date.now().toString(36)}`;
    const cleanTitle = title.trim() || MUSIC_SCALE_INFO[pattern.scale].label;
    void onSendRitual({ op: "music_drop", id, title: cleanTitle });
    onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-5">
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm animate-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("ritualMusicLoom")}
        className="relative z-10 w-full max-w-[740px] max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2.5rem)] rounded-2xl vesper-modal flex flex-col overflow-hidden animate-panel-in"
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-hairline">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-full bg-wax-soft border border-wax/30 flex items-center justify-center text-wax shrink-0">
              <Music2 className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="font-serif text-[20px] leading-tight text-ink truncate">
                {t("ritualMusicLoom")}
              </h2>
              <p className="font-mono text-[10.5px] text-slate truncate">
                {t("ritualEncryptedHint")}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t("shareCloseAria")}
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate hover:text-ink hover:bg-linen-subtle cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Studio Body */}
        <div className="p-4 sm:p-6 overflow-y-auto vesper-scroll flex flex-col gap-4">
          <MusicLoomStudio
            pattern={pattern}
            showLegend
            disabled={!isConnected}
            onToggleCell={(row, col, on) => {
              if (!isConnected) return;
              void onSendRitual({ op: "music_toggle", row, col, on });
            }}
            onChangeMeta={(scale, voice, bpm) => {
              if (!isConnected) return;
              void onSendRitual({ op: "music_meta", scale, voice, bpm });
            }}
            onSeedPreset={(idx) => {
              if (!isConnected) return;
              const preset = MUSIC_PRESETS[idx % MUSIC_PRESETS.length]!;
              setTitle(preset.name);
              void onSendRitual({
                op: "music_seed",
                scale: preset.scale,
                voice: preset.voice,
                bpm: preset.bpm,
                cells: preset.cells.map(([r, c]) => [r, c]),
              });
            }}
            onClear={() => {
              if (!isConnected) return;
              void onSendRitual({ op: "music_clear" });
            }}
          />

          {/* Drop Loop to Chat Bar */}
          <div className="pt-3 border-t border-hairline flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
            <input
              type="text"
              value={title}
              disabled={!isConnected}
              onChange={(e) => setTitle(e.target.value.slice(0, 60))}
              placeholder="Name this melody…"
              aria-label="Melody title"
              className="flex-1 min-w-0 rounded-full bg-paper border border-hairline-strong focus:border-wax outline-none px-4 py-2 text-[16px] sm:text-[13.5px] text-ink placeholder:text-muted disabled:opacity-50"
            />

            <button
              type="button"
              onClick={handleDrop}
              disabled={!isConnected || pattern.cells.length === 0}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-wax hover:bg-wax-hover disabled:bg-linen-subtle disabled:text-muted text-wax-ink text-[13px] font-medium transition-all active:scale-95 cursor-pointer disabled:cursor-default shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{t("ritualCanvasDrop")}</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
