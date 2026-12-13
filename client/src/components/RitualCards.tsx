import { ArrowUp, Check, EyeOff, Lock, Palette, RefreshCw, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n";
import { renderNocturnalCanvas } from "../rituals/canvasEngine";
import {
  type CanvasStroke,
  normalizeStoryWords,
  type QuestionTier,
  type RitualItem,
  splitWords,
} from "../rituals/types";

/** Renders glowing bioluminescent multi-brush strokes on a nocturnal starry Canvas 2D surface. */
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
    <article className="w-full my-4 rounded-2xl bg-[#12141A] border border-white/[0.08] p-5 sm:p-6 flex flex-col gap-4 animate-msg-in">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#E6A960]">
          {tierLabel}
        </span>
        <span className="font-mono text-[11px] text-[#666B77] tabular-nums" dir="ltr">
          {t("ritualCounter", { num: String(item.ritualNumber).padStart(2, "0") })}
        </span>
      </div>

      <p
        dir="auto"
        className="font-serif text-[21px] sm:text-[24px] leading-[1.35] tracking-[-0.01em] text-[#F3F2EE]"
      >
        {item.prompt}
      </p>

      <div className="pt-3.5 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
        <span className="text-[12px] text-[#666B77]">{t("ritualDeckCaption")}</span>

        {isConnected && (
          <div className="flex items-center gap-1.5">
            {(["spark", "deeper", "midnight"] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => onDrawAnother(tier)}
                className={`px-2.5 py-1 rounded-full font-mono text-[10.5px] border transition-colors cursor-pointer ${
                  tier === item.tier
                    ? "border-[#E6A960]/40 bg-[#E6A960]/10 text-[#F4BE7C]"
                    : "border-white/[0.08] text-[#8A8F9B] hover:text-[#F3F2EE] hover:border-white/[0.16]"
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
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-white/[0.1] hover:border-[#E6A960]/45 text-[12px] text-[#C5C8D0] hover:text-[#F3F2EE] transition-colors cursor-pointer"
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
    <article className="w-full my-4 rounded-2xl bg-[#12141A] border border-white/[0.08] p-5 sm:p-6 flex flex-col gap-3.5 animate-msg-in">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.1em] text-[#8A8F9B]">
          <EyeOff className="w-3.5 h-3.5 text-[#34D399]" />
          <span>{t("ritualBlindReveal")}</span>
        </span>

        {revealed ? (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-mono text-[11px] ${
              matched
                ? "bg-[#34D399]/10 border-[#34D399]/35 text-[#34D399]"
                : "bg-[#E6A960]/10 border-[#E6A960]/35 text-[#F4BE7C]"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${matched ? "bg-[#34D399]" : "bg-[#E6A960]"}`}
            />
            <span>{matched ? t("ritualSameWavelength") : t("ritualDifferentWorlds")}</span>
          </span>
        ) : item.myPick ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/[0.09] font-mono text-[11px] text-[#8A8F9B]">
            <Lock className="w-3 h-3 text-[#E6A960]" />
            <span>{t("ritualWaitingPeer")}</span>
          </span>
        ) : item.peerPick ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#34D399]/10 border border-[#34D399]/30 font-mono text-[11px] text-[#34D399]">
            <Lock className="w-3 h-3" />
            <span>{t("ritualPeerLocked")}</span>
          </span>
        ) : null}
      </div>

      <p className="text-[12.5px] text-[#8A8F9B]">{t("ritualBlindSub")}</p>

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
                  ? "bg-[#34D399]/12 border-[#34D399]/45 text-[#F3F2EE]"
                  : pickedByMe
                    ? "bg-[#E6A960]/12 border-[#E6A960]/45 text-[#F3F2EE]"
                    : pickedByPeer
                      ? "bg-white/[0.05] border-white/[0.2] text-[#F3F2EE]"
                      : "bg-[#0D0E12] border-white/[0.08] hover:border-[#E6A960]/45 text-[#F3F2EE]"
              } ${disabled ? "cursor-default" : "cursor-pointer active:scale-[0.99]"}`}
            >
              <span dir="auto" className="text-[14px] sm:text-[15px] leading-[1.45] font-medium">
                {label}
              </span>

              <div className="flex flex-wrap items-center gap-1.5 min-h-[20px]">
                {pickedByMe && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E6A960]/20 text-[#F4BE7C] font-mono text-[10px]">
                    <Check className="w-2.5 h-2.5" />
                    <span>{t("shareCardYou")}</span>
                  </span>
                )}
                {pickedByPeer && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#34D399]/18 text-[#34D399] font-mono text-[10px]">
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
        <div className="pt-2 border-t border-white/[0.06] flex justify-end">
          <button
            type="button"
            onClick={onNextDilemma}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-white/[0.1] hover:border-[#E6A960]/45 text-[12px] text-[#C5C8D0] hover:text-[#F3F2EE] transition-colors cursor-pointer"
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
    <article className="w-full my-4 rounded-2xl bg-[#12141A] border border-white/[0.08] p-5 sm:p-6 flex flex-col gap-4 animate-msg-in">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.1em] text-[#8A8F9B]">
          <Sparkles className="w-3.5 h-3.5 text-[#93C5FD]" />
          <span>{t("ritualThreeWordStory")}</span>
        </span>

        {item.finished ? (
          <span className="px-2.5 py-1 rounded-full bg-white/[0.05] border border-white/[0.09] font-mono text-[10.5px] text-[#8A8F9B]">
            {t("ritualStoryComplete")}
          </span>
        ) : isMyTurn ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#34D399]/10 border border-[#34D399]/35 font-mono text-[10.5px] text-[#34D399]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#34D399]" />
            <span>{t("ritualStoryYourTurn")}</span>
          </span>
        ) : (
          <span className="px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] font-mono text-[10.5px] text-[#8A8F9B]">
            {t("ritualStoryPeerTurn")}
          </span>
        )}
      </div>

      {/* Alternating ivory & amber literary Newsreader serif story stream */}
      <p dir="auto" className="font-serif text-[21px] sm:text-[24px] leading-[1.48]">
        {item.segments.map((seg, idx) => (
          <span
            key={`${item.id}-${idx}`}
            className={
              seg.sender === "me"
                ? "text-[#F4BE7C]"
                : seg.sender === "stranger"
                  ? "text-[#F3F2EE]"
                  : "text-[#C5C8D0] italic"
            }
          >
            {idx > 0 ? " " : ""}
            {seg.text}
          </span>
        ))}
      </p>

      {isMyTurn && (
        <form onSubmit={handleSubmit} className="flex items-center gap-2 pt-1">
          <div className="flex-1 min-w-0 flex items-center gap-2 rounded-full bg-[#0D0E12] border border-white/[0.1] focus-within:border-[#E6A960]/55 ps-3.5 pe-2 py-1.5 transition-colors">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value.slice(0, 80))}
              placeholder={t("ritualStoryPlaceholder")}
              aria-label={t("ritualStoryPlaceholder")}
              dir="auto"
              className="flex-1 min-w-0 bg-transparent border-none outline-none text-[16px] text-[#F3F2EE] placeholder:text-[#666B77]"
            />
            <span
              dir="ltr"
              className={`font-mono text-[11px] tabular-nums shrink-0 px-1.5 ${
                valid ? "text-[#34D399]" : words.length > 3 ? "text-[#F87171]" : "text-[#666B77]"
              }`}
            >
              {words.length}/3
            </span>
            <button
              type="submit"
              disabled={!valid}
              aria-label={t("sendAria")}
              className="w-8 h-8 rounded-full bg-[#E6A960] hover:bg-[#F4BE7C] disabled:bg-[#1E212B] disabled:text-[#666B77] text-[#090A0D] flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:cursor-default"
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
            className="font-mono text-[11px] text-[#8A8F9B] hover:text-[#F3F2EE] transition-colors cursor-pointer"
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
    <article className="w-full my-4 rounded-2xl bg-[#12141A] border border-white/[0.08] overflow-hidden animate-msg-in">
      <div className="px-4 sm:px-5 py-3 flex items-center justify-between gap-2 border-b border-white/[0.06]">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#E6A960]">
          <Palette className="w-3.5 h-3.5 shrink-0" />
          <span>{t("ritualSharedCanvas")}</span>
        </span>
        <span dir="auto" className="text-[12px] text-[#8A8F9B] truncate">
          {item.prompt}
        </span>
      </div>
      <div className="bg-[#0A0B0F] p-2">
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
