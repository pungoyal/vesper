import {
  ArrowUp,
  Check,
  EyeOff,
  Lock,
  Music2,
  Palette,
  Pause,
  Play,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { MUSIC_ROWS, MUSIC_STEPS, MUSIC_VOICE_LABELS, musicEngine } from "../audio/musicEngine";
import { useI18n } from "../i18n";
import { renderNocturnalCanvas } from "../rituals/canvasEngine";
import {
  type CanvasStroke,
  normalizeStoryWords,
  type QuestionTier,
  type RitualItem,
  splitWords,
} from "../rituals/types";

/** Renders glowing bioluminescent multi-brush strokes on a Celestial Indigo starry Canvas 2D surface. */
export function drawNocturnalStrokes(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  strokes: readonly CanvasStroke[],
  lineWidth = 3.6,
): void {
  renderNocturnalCanvas(ctx, width, height, strokes, { baseLineWidth: lineWidth });
}

interface QuestionCardProps {
  item: Extract<RitualItem, { kind: "question" }>;
  isConnected: boolean;
  onDrawAnother: (tier: QuestionTier) => void;
}

export function QuestionCard({ item, isConnected, onDrawAnother }: QuestionCardProps) {
  const { t } = useI18n();
  const tierLabel =
    item.tier === "spark"
      ? t("ritualTierSpark")
      : item.tier === "deeper"
        ? t("ritualTierDeeper")
        : t("ritualTierMidnight");

  return (
    <article className="w-full my-4 rounded-2xl bg-night-inlay text-night-ink border border-white/10 p-5 sm:p-6 flex flex-col gap-4 shadow-[var(--v-card-shadow)] animate-msg-in">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] uppercase tracking-[0.11em] text-[#F4BE7C]">
          {tierLabel}
        </span>
        <span className="font-mono text-[11px] text-night-muted tabular-nums" dir="ltr">
          {t("ritualCounter", { num: String(item.ritualNumber).padStart(2, "0") })}
        </span>
      </div>

      <p
        dir="auto"
        className="font-serif italic text-[21px] sm:text-[24px] leading-[1.35] tracking-[-0.01em] text-night-ink"
      >
        &ldquo;{item.prompt}&rdquo;
      </p>

      <div className="pt-3.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[12px] text-night-muted">{t("ritualDeckCaption")}</span>

        {isConnected && (
          <div className="flex flex-wrap items-center gap-1.5">
            {(["spark", "deeper", "midnight"] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => onDrawAnother(tier)}
                className={`px-2.5 py-1 rounded-full font-mono text-[10.5px] border transition-colors cursor-pointer ${
                  tier === item.tier
                    ? "border-wax/65 bg-wax/20 text-night-ink"
                    : "border-white/12 text-night-muted hover:text-night-ink hover:border-white/25"
                }`}
              >
                {tier === "spark"
                  ? t("ritualTierSpark")
                  : tier === "deeper"
                    ? t("ritualTierDeeper")
                    : t("ritualTierMidnight")}
              </button>
            ))}
            <button
              type="button"
              onClick={() => onDrawAnother(item.tier)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-white/15 hover:border-wax/60 text-[12px] text-night-ink transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>{t("ritualDrawAnother")}</span>
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

interface BlindRevealCardProps {
  item: Extract<RitualItem, { kind: "dilemma" }>;
  isConnected: boolean;
  onVote: (id: string, pick: "A" | "B") => void;
  onNextDilemma: () => void;
}

export function BlindRevealCard({
  item,
  isConnected,
  onVote,
  onNextDilemma,
}: BlindRevealCardProps) {
  const { t } = useI18n();
  const revealed = item.myPick !== null && item.peerPick !== null;
  const matched = revealed && item.myPick === item.peerPick;

  return (
    <article className="w-full my-4 rounded-2xl vesper-card p-5 sm:p-6 flex flex-col gap-3.5 animate-msg-in">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.1em] text-slate">
          <EyeOff className="w-3.5 h-3.5 text-verdigris" />
          <span>{t("ritualBlindReveal")}</span>
        </span>

        {revealed ? (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-mono text-[11px] ${
              matched
                ? "bg-verdigris-soft border-verdigris/35 text-verdigris"
                : "bg-wax-soft border-wax/35 text-wax"
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${matched ? "bg-verdigris" : "bg-wax"}`} />
            <span>{matched ? t("ritualSameWavelength") : t("ritualDifferentWorlds")}</span>
          </span>
        ) : item.myPick ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-linen-subtle border border-hairline font-mono text-[11px] text-slate">
            <Lock className="w-3 h-3 text-wax" />
            <span>{t("ritualWaitingPeer")}</span>
          </span>
        ) : item.peerPick ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-verdigris-soft border border-verdigris/30 font-mono text-[11px] text-verdigris">
            <Lock className="w-3 h-3" />
            <span>{t("ritualPeerLocked")}</span>
          </span>
        ) : null}
      </div>

      <p className="text-[12.5px] text-slate">{t("ritualBlindSub")}</p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {(
          [
            ["A", item.optionA],
            ["B", item.optionB],
          ] as const
        ).map(([key, label]) => {
          const pickedByMe = item.myPick === key;
          const pickedByPeer = revealed && item.peerPick === key;
          const disabled = !isConnected || item.myPick !== null;

          return (
            <button
              key={key}
              type="button"
              disabled={disabled}
              onClick={() => onVote(item.id, key)}
              className={`text-start rounded-xl p-3.5 sm:p-4 border transition-all duration-200 flex flex-col justify-between gap-2.5 ${
                pickedByMe && pickedByPeer
                  ? "bg-verdigris-soft border-verdigris/45 text-ink"
                  : pickedByMe
                    ? "bg-wax-soft border-wax/45 text-ink"
                    : pickedByPeer
                      ? "bg-tint border-twilight/30 text-ink"
                      : "bg-paper/75 border-hairline hover:border-wax/50 text-ink"
              } ${disabled ? "cursor-default" : "cursor-pointer active:scale-[0.99]"}`}
            >
              <span dir="auto" className="text-[14px] sm:text-[15px] leading-[1.45] font-medium">
                {label}
              </span>

              <div className="flex flex-wrap items-center gap-1.5 min-h-[20px]">
                {pickedByMe && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-ink text-paper font-mono text-[10px]">
                    <Check className="w-2.5 h-2.5" />
                    <span>{t("shareCardYou")}</span>
                  </span>
                )}
                {pickedByPeer && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-wax text-wax-ink font-mono text-[10px]">
                    <Check className="w-2.5 h-2.5" />
                    <span>{t("shareCardStranger")}</span>
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {revealed && isConnected && (
        <div className="pt-2 border-t border-hairline flex justify-end">
          <button
            type="button"
            onClick={onNextDilemma}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-hairline-strong hover:border-wax/50 text-[12px] text-slate hover:text-ink transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>{t("ritualNextDilemma")}</span>
          </button>
        </div>
      )}
    </article>
  );
}

interface StoryCardProps {
  item: Extract<RitualItem, { kind: "story" }>;
  isConnected: boolean;
  onAddTurn: (id: string, words: string) => void;
  onFinish: (id: string) => void;
}

export function StoryCard({ item, isConnected, onAddTurn, onFinish }: StoryCardProps) {
  const { t } = useI18n();
  const [draft, setDraft] = useState("");
  const words = splitWords(draft);
  const valid = normalizeStoryWords(draft) !== null;
  const isMyTurn = !item.finished && isConnected && item.nextTurn === "me";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeStoryWords(draft);
    if (!clean) return;
    setDraft("");
    onAddTurn(item.id, clean);
  };

  return (
    <article className="w-full my-4 rounded-2xl vesper-card p-5 sm:p-6 flex flex-col gap-4 animate-msg-in">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.1em] text-slate">
          <Sparkles className="w-3.5 h-3.5 text-twilight" />
          <span>{t("ritualThreeWordStory")}</span>
        </span>

        {item.finished ? (
          <span className="px-2.5 py-1 rounded-full bg-linen-subtle border border-hairline font-mono text-[10.5px] text-slate">
            {t("ritualStoryComplete")}
          </span>
        ) : isMyTurn ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-verdigris-soft border border-verdigris/35 font-mono text-[10.5px] text-verdigris">
            <span className="w-1.5 h-1.5 rounded-full bg-verdigris" />
            <span>{t("ritualStoryYourTurn")}</span>
          </span>
        ) : (
          <span className="px-2.5 py-1 rounded-full bg-linen-subtle border border-hairline font-mono text-[10.5px] text-muted">
            {t("ritualStoryPeerTurn")}
          </span>
        )}
      </div>

      <p dir="auto" className="font-serif text-[21px] sm:text-[24px] leading-[1.48]">
        {item.segments.map((seg, idx) => (
          <span
            key={`${item.id}-${idx}`}
            className={
              seg.sender === "me"
                ? "text-wax"
                : seg.sender === "stranger"
                  ? "text-ink"
                  : "text-slate italic"
            }
          >
            {idx > 0 ? " " : ""}
            {seg.text}
          </span>
        ))}
      </p>

      {isMyTurn && (
        <form onSubmit={handleSubmit} className="flex items-center gap-2 pt-1">
          <div className="flex-1 min-w-0 flex items-center gap-2 rounded-full bg-paper border border-hairline-strong focus-within:border-wax ps-3.5 pe-2 py-1.5 transition-colors">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value.slice(0, 80))}
              placeholder={t("ritualStoryPlaceholder")}
              aria-label={t("ritualStoryPlaceholder")}
              dir="auto"
              className="flex-1 min-w-0 bg-transparent border-none outline-none text-[16px] text-ink placeholder:text-muted"
            />
            <span
              dir="ltr"
              className={`font-mono text-[11px] tabular-nums shrink-0 px-1.5 ${
                valid ? "text-verdigris" : words.length > 3 ? "text-wax" : "text-muted"
              }`}
            >
              {words.length}/3
            </span>
            <button
              type="submit"
              disabled={!valid}
              aria-label={t("sendAria")}
              className="w-8 h-8 rounded-full bg-wax hover:bg-wax-hover disabled:bg-linen-subtle disabled:text-muted text-wax-ink flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:cursor-default"
            >
              <ArrowUp className="w-3.5 h-3.5 stroke-[2.5]" />
            </button>
          </div>
        </form>
      )}

      {!item.finished && isConnected && item.segments.length >= 3 && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => onFinish(item.id)}
            className="font-mono text-[11px] text-slate hover:text-ink transition-colors cursor-pointer"
          >
            {t("ritualStoryFinish")}
          </button>
        </div>
      )}
    </article>
  );
}

interface ArtworkCardProps {
  item: Extract<RitualItem, { kind: "artwork" }>;
}

export function ArtworkCard({ item }: ArtworkCardProps) {
  const { t } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    drawNocturnalStrokes(ctx, canvas.width, canvas.height, item.strokes, 4.5);
  }, [item.strokes]);

  return (
    <article className="w-full my-4 rounded-2xl vesper-card overflow-hidden animate-msg-in">
      <div className="px-4 sm:px-5 py-3 flex items-center justify-between gap-2 border-b border-hairline">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-wax">
          <Palette className="w-3.5 h-3.5 shrink-0" />
          <span>{t("ritualSharedCanvas")}</span>
        </span>
        <span dir="auto" className="text-[12px] text-slate truncate">
          {item.prompt}
        </span>
      </div>
      <div className="bg-night-inlay p-2">
        <canvas
          ref={canvasRef}
          width={960}
          height={600}
          className="w-full h-auto rounded-xl block"
        />
      </div>
    </article>
  );
}

interface MusicCardProps {
  item: Extract<RitualItem, { kind: "music" }>;
}

export function MusicCard({ item }: MusicCardProps) {
  const { t } = useI18n();
  const ownerId = useId();
  const [playing, setPlaying] = useState(false);
  const [playhead, setPlayhead] = useState(-1);

  const cellMap = useMemo(() => {
    const map = new Map<string, "me" | "stranger">();
    for (const c of item.cells) {
      map.set(`${c.row}:${c.col}`, c.by);
    }
    return map;
  }, [item.cells]);

  const patternKey = useMemo(
    () =>
      `${item.id}|${item.scale}|${item.voice}|${item.bpm}|${item.cells
        .map((c) => `${c.row}:${c.col}:${c.by}`)
        .join(",")}`,
    [item.id, item.scale, item.voice, item.bpm, item.cells],
  );

  // Stop playback cleanly only when the underlying melody content actually changes or on unmount
  useEffect(() => {
    void patternKey;
    musicEngine.stop(ownerId);
    setPlaying(false);
    setPlayhead(-1);
    return () => {
      musicEngine.stop(ownerId);
    };
  }, [patternKey, ownerId]);

  const togglePlay = () => {
    if (playing) {
      musicEngine.stop(ownerId);
      return;
    }
    setPlaying(true);
    musicEngine.start(
      ownerId,
      { scale: item.scale, voice: item.voice, bpm: item.bpm, cells: item.cells },
      (step) => setPlayhead(step),
      () => {
        setPlaying(false);
        setPlayhead(-1);
      },
    );
  };

  return (
    <article className="w-full my-4 rounded-2xl vesper-card overflow-hidden animate-msg-in">
      <div className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-full bg-wax-soft border border-wax/25 flex items-center justify-center text-wax shrink-0">
            <Music2 className="w-3.5 h-3.5" />
          </span>
          <div className="min-w-0">
            <div dir="auto" className="text-[14px] font-medium text-ink truncate">
              {item.title}
            </div>
            <div className="text-[11px] text-slate truncate">
              {t("ritualMusicLoom")} · {MUSIC_VOICE_LABELS[item.voice]} · {item.bpm} BPM
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={togglePlay}
          aria-pressed={playing}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12px] font-medium transition-all active:scale-95 cursor-pointer shrink-0 ${
            playing
              ? "bg-verdigris text-verdigris-ink"
              : "bg-wax hover:bg-wax-hover text-wax-ink vesper-amber-cta"
          }`}
        >
          {playing ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          <span>{playing ? "Stop" : "Play"}</span>
        </button>
      </div>

      <div className="px-4 sm:px-5 pb-4 pt-1 flex flex-col gap-1" dir="ltr">
        <div className="rounded-xl bg-night-inlay/85 border border-white/8 p-2.5 flex flex-col gap-1">
          {Array.from({ length: MUSIC_ROWS }).map((_, r) => (
            <div key={r} className="grid grid-cols-16 gap-1">
              {Array.from({ length: MUSIC_STEPS }).map((__, c) => {
                const owner = cellMap.get(`${r}:${c}`);
                const active = owner !== undefined;
                const isHead = playing && playhead === c;
                return (
                  <span
                    key={c}
                    className={`h-2 sm:h-2.5 rounded-full transition-all duration-100 ${
                      active
                        ? owner === "stranger"
                          ? `bg-[#5EEAD4] ${isHead ? "scale-110 shadow-[0_0_12px_#5EEAD4]" : ""}`
                          : `bg-[#F5B769] ${isHead ? "scale-110 shadow-[0_0_12px_#F5B769]" : ""}`
                        : isHead
                          ? "bg-white/20"
                          : c % 4 === 0
                            ? "bg-white/10"
                            : "bg-white/[0.04]"
                    }`}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </article>
  );
}
