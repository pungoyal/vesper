import {
  ArrowRight,
  AudioLines,
  BookOpen,
  EyeOff,
  Feather,
  Lock,
  Palette,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { soundscape } from "../audio/soundscape";
import { useI18n } from "../i18n";
import { DILEMMA_DECK, pickNextItem, QUESTION_DECK } from "../rituals/decks";
import {
  type AmbientScene,
  type CanvasStroke,
  CHIME_KEYS,
  type QuestionTier,
  type RitualPreset,
} from "../rituals/types";
import { drawNocturnalStrokes } from "./RitualCards";
import { TopBar } from "./TopBar";

interface LandingViewProps {
  matchingCount: number;
  notesWaiting: boolean;
  poolReachable: boolean;
  soundEnabled: boolean;
  shareAtmosphere: boolean;
  turnAvailable: boolean;
  relayOnly: boolean;
  modalOpen: boolean;
  onToggleSound: () => void;
  onToggleShareAtmosphere: () => void;
  onToggleRelayOnly: () => void;
  onOpenSecurity: () => void;
  onStartMatch: () => void;
  onStartWithRitual: (preset: RitualPreset, mode: "live" | "async") => void;
  onOpenNotes: () => void;
}

const AMBIENT_OPTIONS: readonly Exclude<AmbientScene, "off">[] = ["rain", "ember", "space", "cafe"];

const SEED_CONSTELLATION: readonly CanvasStroke[] = [
  {
    id: "seed-1",
    sender: "stranger",
    color: "#F3F2EE",
    points: [
      [0.18, 0.62],
      [0.34, 0.34],
      [0.52, 0.56],
      [0.72, 0.28],
    ],
  },
  {
    id: "seed-2",
    sender: "me",
    color: "#FDA4AF",
    points: [
      [0.34, 0.34],
      [0.44, 0.64],
      [0.64, 0.44],
      [0.82, 0.58],
    ],
  },
];

const MINI_W = 480;
const MINI_H = 260;

export function LandingView({
  matchingCount,
  notesWaiting,
  poolReachable,
  soundEnabled,
  shareAtmosphere,
  turnAvailable,
  relayOnly,
  modalOpen,
  onToggleSound,
  onToggleShareAtmosphere,
  onToggleRelayOnly,
  onOpenSecurity,
  onStartMatch,
  onStartWithRitual,
  onOpenNotes,
}: LandingViewProps) {
  const { t } = useI18n();
  const [ritualMode, setRitualMode] = useState<"live" | "async">("live");
  const [questionTier, setQuestionTier] = useState<QuestionTier>("midnight");
  const [questionPrompt, setQuestionPrompt] = useState<string>(
    () =>
      QUESTION_DECK.midnight[0] ?? "What keeps you awake when everything else is finally quiet?",
  );
  const [dilemmaIdx, setDilemmaIdx] = useState(6);
  const [previewPick, setPreviewPick] = useState<"A" | "B" | null>("B");
  const [previewAmbient, setPreviewAmbient] = useState<AmbientScene>("off");
  const [activeChime, setActiveChime] = useState<number | null>(null);
  const chimeTimerRef = useRef<number | null>(null);

  // Interactive mini starlight canvas on the landing ritual table
  const [miniStrokes, setMiniStrokes] = useState<CanvasStroke[]>(() => [...SEED_CONSTELLATION]);
  const miniCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  const activeDilemma = DILEMMA_DECK[dilemmaIdx % DILEMMA_DECK.length] ?? DILEMMA_DECK[0]!;

  // Live procedural Web Audio preview on the landing page (cleanly torn down on leave)
  useEffect(() => {
    soundscape.setScene(previewAmbient, soundEnabled);
    return () => {
      soundscape.stop();
    };
  }, [previewAmbient, soundEnabled]);

  // Draw mini constellation canvas
  useEffect(() => {
    const canvas = miniCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    drawNocturnalStrokes(ctx, MINI_W, MINI_H, miniStrokes, 3.0);
  }, [miniStrokes]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (modalOpen) return;
      if (e.key === "Enter" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === "BUTTON" || tag === "A" || tag === "INPUT" || tag === "TEXTAREA") return;
        e.preventDefault();
        onStartMatch();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen, onStartMatch]);

  const toPoint = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    return [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000];
  };

  const handleMiniDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = toPoint(e);
    setMiniStrokes((prev) => [
      ...prev.slice(-14),
      { id: `p-${Date.now()}`, sender: "me", color: "#E6A960", points: [pt] },
    ]);
  };

  const handleMiniMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const pt = toPoint(e);
    setMiniStrokes((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1]!;
      const prevPt = last.points[last.points.length - 1];
      if (prevPt && Math.hypot(pt[0] - prevPt[0], pt[1] - prevPt[1]) < 0.012) return prev;
      const copy = [...prev];
      copy[copy.length - 1] = { ...last, points: [...last.points.slice(-60), pt] };
      return copy;
    });
  };

  const handleMiniUp = () => {
    drawingRef.current = false;
  };

  useEffect(() => {
    return () => {
      if (chimeTimerRef.current !== null) {
        window.clearTimeout(chimeTimerRef.current);
      }
    };
  }, []);

  const handleTapChime = (idx: number) => {
    if (soundEnabled) {
      soundscape.playChime(idx);
    }
    setActiveChime(idx);
    if (chimeTimerRef.current !== null) {
      window.clearTimeout(chimeTimerRef.current);
    }
    chimeTimerRef.current = window.setTimeout(() => {
      setActiveChime((cur) => (cur === idx ? null : cur));
      chimeTimerRef.current = null;
    }, 550);
  };

  const sceneLabel = (scene: Exclude<AmbientScene, "off">) => {
    switch (scene) {
      case "rain":
        return t("ritualSceneRain");
      case "ember":
        return t("ritualSceneEmber");
      case "space":
        return t("ritualSceneSpace");
      case "cafe":
        return t("ritualSceneCafe");
    }
  };

  return (
    <div className="min-h-dvh flex flex-col justify-between bg-paper text-ink animate-fade-in">
      <TopBar
        matchingCount={matchingCount}
        poolReachable={poolReachable}
        soundEnabled={soundEnabled}
        onToggleSound={onToggleSound}
        onOpenSecurity={onOpenSecurity}
      />

      <main className="relative flex-1 flex items-center px-4 sm:px-6 py-7 sm:py-10 lg:py-12 vesper-salon-halo">
        <div className="w-full max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left Editorial Column (~42% desktop): Human Portal & Dual CTAs */}
          <div className="lg:col-span-5 flex flex-col items-start text-start">
            <span className="font-mono text-[10.5px] sm:text-[11px] uppercase tracking-[0.14em] text-slate mb-4">
              {t("landingBadge")}
            </span>

            <h1 className="font-serif text-[38px] sm:text-[48px] xl:text-[54px] leading-[1.09] tracking-[-0.02em] font-normal text-ink mb-5">
              {t("landingTitleBefore")}
              <em className="italic font-normal text-wax block sm:inline">
                {t("landingTitleAccent")}
              </em>
            </h1>

            <p className="text-[15px] sm:text-[16px] leading-[1.65] text-slate max-w-md mb-7">
              {t("landingSubtitle")}
            </p>

            {/* Primary Dual Entry Actions */}
            <div className="w-full max-w-md flex flex-col sm:flex-row lg:flex-col xl:flex-row gap-3 mb-5">
              <button
                type="button"
                onClick={onStartMatch}
                className="flex-1 inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-full bg-wax hover:bg-wax-hover text-wax-ink transition-all duration-200 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-wax/50 focus-visible:ring-offset-2 focus-visible:ring-offset-paper cursor-pointer shadow-[0_10px_28px_-10px_rgba(200,75,49,0.55)]"
              >
                <span className="text-[15px] font-medium tracking-[-0.01em] whitespace-nowrap">
                  {t("ctaMeetStranger")}
                </span>
                <kbd className="hidden sm:inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-black/15 font-mono text-[10.5px] text-wax-ink/90 shrink-0">
                  ↵
                </kbd>
              </button>

              <button
                type="button"
                onClick={onOpenNotes}
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-full bg-linen border border-hairline-strong hover:border-ink/40 hover:bg-linen-subtle/70 text-ink transition-all duration-200 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-twilight/40 cursor-pointer"
              >
                <Feather className="w-4 h-4 text-wax shrink-0" />
                <span className="text-[14.5px] font-medium tracking-[-0.01em] whitespace-nowrap">
                  {t("ctaLeaveMessage")}
                </span>
                {notesWaiting && (
                  <span
                    className="w-2 h-2 rounded-full bg-wax vesper-wax-glow shrink-0"
                    title={t("notesWaitingTitle")}
                  />
                )}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted mb-6">
              <span>{t("ctaMeetSub")}</span>
              <span aria-hidden="true">·</span>
              <span>{t("ctaLeaveSub")}</span>
            </div>

            {/* Whisper-quiet inline privacy preferences (RAM only) */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                role="switch"
                aria-checked={shareAtmosphere}
                aria-label={t("prefAtmosphereAria")}
                onClick={onToggleShareAtmosphere}
                title={t("prefAtmosphereTitle")}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border font-mono text-[11px] tracking-[0.01em] transition-colors duration-150 cursor-pointer ${
                  shareAtmosphere
                    ? "bg-wax-soft border-wax/30 text-ink"
                    : "bg-linen/70 border-hairline text-slate hover:border-hairline-strong hover:text-ink"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full transition-colors shrink-0 ${
                    shareAtmosphere ? "bg-wax" : "bg-muted"
                  }`}
                />
                <span>
                  {t("prefAtmosphereLabel")}{" "}
                  <strong className="font-medium">
                    {shareAtmosphere ? t("stateOn") : t("stateOff")}
                  </strong>
                </span>
              </button>

              {turnAvailable && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={relayOnly}
                  aria-label={t("prefRelayAria")}
                  onClick={onToggleRelayOnly}
                  title={t("prefRelayTitle")}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border font-mono text-[11px] tracking-[0.01em] transition-colors duration-150 cursor-pointer ${
                    relayOnly
                      ? "bg-verdigris-soft border-verdigris/35 text-verdigris"
                      : "bg-linen/70 border-hairline text-slate hover:border-hairline-strong hover:text-ink"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full transition-colors shrink-0 ${
                      relayOnly ? "bg-verdigris" : "bg-muted"
                    }`}
                  />
                  <span>
                    {t("prefRelayLabel")}{" "}
                    <strong className="font-medium">
                      {relayOnly ? t("stateOn") : t("stateOff")}
                    </strong>
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Right Column (~58% desktop): The Live Tactile Ritual Table */}
          <section
            aria-label={t("landingRitualsHeading")}
            className="lg:col-span-7 flex flex-col gap-3.5 min-w-0"
          >
            {/* Unified Live P2P ↔ Async Dead-Drop Mode Switch */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <fieldset
                aria-label={t("landingRitualsModeAria")}
                className="inline-flex items-center p-1 rounded-full bg-linen-subtle border border-hairline"
              >
                <button
                  type="button"
                  aria-pressed={ritualMode === "live"}
                  onClick={() => setRitualMode("live")}
                  className={`px-3.5 py-1 rounded-full font-mono text-[11px] transition-all cursor-pointer ${
                    ritualMode === "live"
                      ? "bg-linen text-ink font-medium shadow-xs border border-hairline"
                      : "text-slate hover:text-ink border border-transparent"
                  }`}
                >
                  {t("securityColChatShort")}
                </button>
                <button
                  type="button"
                  aria-pressed={ritualMode === "async"}
                  onClick={() => setRitualMode("async")}
                  className={`px-3.5 py-1 rounded-full font-mono text-[11px] transition-all cursor-pointer ${
                    ritualMode === "async"
                      ? "bg-linen text-wax font-medium shadow-xs border border-hairline"
                      : "text-slate hover:text-ink border border-transparent"
                  }`}
                >
                  {t("securityColNotesShort")}
                </button>
              </fieldset>

              <p className="font-mono text-[11px] text-muted">
                {ritualMode === "live" ? t("landingRitualsHint") : t("landingRitualsAsyncHint")}
              </p>
            </div>

            {/* Tactile Bento Spread of Playable Artifacts */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
              {/* Card 1: Inlaid Celestial Indigo Midnight Question Card */}
              <article className="sm:col-span-7 rounded-2xl bg-night-inlay text-night-ink border border-white/10 p-5 flex flex-col justify-between gap-5 shadow-[var(--v-card-shadow)]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {(["spark", "deeper", "midnight"] as const).map((tier) => {
                      const active = tier === questionTier;
                      return (
                        <button
                          key={tier}
                          type="button"
                          onClick={() => {
                            setQuestionTier(tier);
                            setQuestionPrompt(pickNextItem(QUESTION_DECK[tier]));
                          }}
                          className={`px-2 py-0.5 rounded-full font-mono text-[10px] uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                            active
                              ? "text-night-ink underline decoration-wax underline-offset-4"
                              : "text-night-muted hover:text-night-ink"
                          }`}
                        >
                          {tier === "spark"
                            ? t("ritualTierSpark")
                            : tier === "deeper"
                              ? t("ritualTierDeeper")
                              : t("ritualTierMidnight")}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setQuestionPrompt(pickNextItem(QUESTION_DECK[questionTier], questionPrompt))
                    }
                    aria-label={t("ritualDrawAnother")}
                    title={t("ritualDrawAnother")}
                    className="w-7 h-7 rounded-full flex items-center justify-center text-night-muted hover:text-night-ink hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>

                <p
                  dir="auto"
                  className="font-serif italic text-[20px] sm:text-[22px] leading-[1.35] text-night-ink"
                >
                  &ldquo;{questionPrompt}&rdquo;
                </p>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => onStartWithRitual("question", ritualMode)}
                    className="inline-flex items-center gap-1.5 font-mono text-[11.5px] text-night-ink hover:text-[#F4BE7C] transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-wax" />
                    <span>{t("ritualQuestionDeck")}</span>
                    <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                  </button>
                  <span className="font-mono text-[10px] text-night-muted tracking-[0.08em]">
                    01
                  </span>
                </div>
              </article>

              {/* Card 2: Tactile Linen Blind Reveal Dilemma */}
              <article className="sm:col-span-5 rounded-2xl vesper-card p-4 sm:p-5 flex flex-col justify-between gap-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.09em] text-slate">
                    <EyeOff className="w-3.5 h-3.5 text-verdigris" />
                    <span>{t("ritualBlindReveal")}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setDilemmaIdx((i) => (i + 1) % DILEMMA_DECK.length);
                      setPreviewPick(null);
                    }}
                    aria-label={t("ritualNextDilemma")}
                    className="w-6 h-6 rounded-full flex items-center justify-center text-muted hover:text-ink hover:bg-linen-subtle transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 flex-1">
                  {(
                    [
                      ["A", activeDilemma.optionA],
                      ["B", activeDilemma.optionB],
                    ] as const
                  ).map(([key, label]) => {
                    const locked = previewPick === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setPreviewPick(key)}
                        className={`text-start rounded-xl p-2.5 border transition-all flex flex-col justify-between gap-2 cursor-pointer ${
                          locked
                            ? "bg-wax-soft border-wax/45 text-ink"
                            : "bg-paper/70 border-hairline hover:border-hairline-strong text-ink/85"
                        }`}
                      >
                        <span className="text-[12px] leading-[1.35] font-medium">{label}</span>
                        <span
                          className={`inline-flex items-center gap-1 font-mono text-[9.5px] ${
                            locked ? "text-wax" : "text-muted"
                          }`}
                        >
                          {locked ? (
                            <>
                              <Lock className="w-2.5 h-2.5 shrink-0" />
                              <span className="truncate">{t("shareCardYou")}</span>
                            </>
                          ) : (
                            <span>{key}</span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => onStartWithRitual("dilemma", ritualMode)}
                  className="inline-flex items-center justify-between pt-2 border-t border-hairline font-mono text-[11px] text-ink hover:text-wax transition-colors cursor-pointer"
                >
                  <span>{t("ritualBlindReveal")}</span>
                  <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                </button>
              </article>

              {/* Card 3: Inlaid Celestial Indigo Interactive Starlight Canvas */}
              <article className="sm:col-span-6 rounded-2xl bg-night-inlay text-night-ink border border-white/10 p-3.5 flex flex-col justify-between gap-2.5 shadow-[var(--v-card-shadow)]">
                <div className="relative rounded-xl overflow-hidden border border-white/10">
                  <canvas
                    ref={miniCanvasRef}
                    width={MINI_W}
                    height={MINI_H}
                    onPointerDown={handleMiniDown}
                    onPointerMove={handleMiniMove}
                    onPointerUp={handleMiniUp}
                    onPointerCancel={handleMiniUp}
                    onPointerLeave={handleMiniUp}
                    style={{ touchAction: "none" }}
                    className="w-full aspect-[480/260] h-auto block cursor-crosshair select-none"
                  />
                  <div className="pointer-events-none absolute top-[34%] left-[60%] flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-wax shadow-[0_0_10px_2px_rgba(220,93,66,0.85)]" />
                    <span className="px-2 py-0.5 rounded-full bg-night-inlay/90 border border-white/15 font-mono text-[9.5px] text-night-ink">
                      {t("shareCardStranger")}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 px-1">
                  <button
                    type="button"
                    onClick={() => onStartWithRitual("canvas", ritualMode)}
                    className="inline-flex items-center gap-1.5 font-mono text-[11.5px] text-night-ink hover:text-[#FDA4AF] transition-colors cursor-pointer"
                  >
                    <Palette className="w-3.5 h-3.5 text-[#FDA4AF]" />
                    <span>{t("ritualSharedCanvas")}</span>
                    <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                  </button>
                  <span className="font-mono text-[10px] text-night-muted hidden sm:inline">
                    draw here
                  </span>
                </div>
              </article>

              {/* Card 4: Exquisite Corpse 3-Word Story Manuscript */}
              <article className="sm:col-span-6 rounded-2xl vesper-card p-5 flex flex-col justify-between gap-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.09em] text-slate">
                    <BookOpen className="w-3.5 h-3.5 text-twilight" />
                    <span>{t("ritualThreeWordStory")}</span>
                  </span>
                  <span className="font-mono text-[10px] text-muted">3 / 3</span>
                </div>

                <p className="font-serif text-[21px] leading-[1.42]">
                  <span className="italic text-slate">At 2:14 AM,</span>{" "}
                  <span className="text-ink">the last train</span>{" "}
                  <span className="text-wax">carried two ghosts</span>{" "}
                  <span className="text-ink">toward the sea.</span>
                </p>

                <button
                  type="button"
                  onClick={() => onStartWithRitual("story", ritualMode)}
                  className="inline-flex items-center justify-between pt-2.5 border-t border-hairline font-mono text-[11px] text-ink hover:text-wax transition-colors cursor-pointer"
                >
                  <span>{t("ritualThreeWordStory")}</span>
                  <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                </button>
              </article>

              {/* Card 5: Full-Width Tactile Ambient Soundscape & Pentatonic Chime Bar */}
              <article className="sm:col-span-12 rounded-2xl vesper-card px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onStartWithRitual("ambient", ritualMode)}
                    className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.09em] text-ink hover:text-wax transition-colors cursor-pointer me-1"
                  >
                    <AudioLines className="w-3.5 h-3.5 text-twilight" />
                    <span>{t("ritualAmbientRoom")}</span>
                  </button>

                  {AMBIENT_OPTIONS.map((scene) => {
                    const active = previewAmbient === scene;
                    return (
                      <button
                        key={scene}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setPreviewAmbient((cur) => (cur === scene ? "off" : scene))}
                        className={`px-3 py-1 rounded-full border font-mono text-[11px] transition-all cursor-pointer ${
                          active
                            ? "bg-twilight text-twilight-ink border-twilight font-medium"
                            : "bg-linen-subtle/70 border-hairline text-slate hover:text-ink hover:border-hairline-strong"
                        }`}
                      >
                        {sceneLabel(scene)}
                      </button>
                    );
                  })}
                </div>

                {/* 5 Playable Journey-Inspired Pentatonic Chimes */}
                <div className="flex items-center gap-1.5" dir="ltr">
                  <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted me-1">
                    {t("ritualChimeShort")}
                  </span>
                  {CHIME_KEYS.map((label, idx) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => handleTapChime(idx)}
                      className={`w-7 h-7 rounded-full border font-mono text-[10.5px] transition-all active:scale-90 cursor-pointer ${
                        activeChime === idx
                          ? "bg-wax text-wax-ink border-wax scale-105"
                          : "bg-paper border-hairline-strong text-ink hover:border-wax/60 hover:text-wax"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </article>
            </div>
          </section>
        </div>
      </main>

      <footer className="w-full shrink-0 border-t border-hairline bg-linen/50 pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-6xl mx-auto px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 font-mono text-[11px] text-muted text-center">
          <span>{t("footerPillar1")}</span>
          <span>{t("footerPillar2")}</span>
          <span>{t("footerPillar3")}</span>
        </div>
      </footer>
    </div>
  );
}
