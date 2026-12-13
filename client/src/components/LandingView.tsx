import {
  ArrowRight,
  AudioLines,
  BookOpen,
  EyeOff,
  Feather,
  Lock,
  Music2,
  Palette,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { MUSIC_PRESETS } from "../audio/musicEngine";
import { soundscape } from "../audio/soundscape";
import { useI18n } from "../i18n";
import { translateVibe } from "../i18n/helpers";
import { buildLocalAtmosphere, formatAtmosphere } from "../p2p/atmosphere";
import { DILEMMA_DECK, pickNextItem, QUESTION_DECK } from "../rituals/decks";
import {
  type AmbientScene,
  type CanvasStroke,
  CHIME_KEYS,
  type MusicPattern,
  type QuestionTier,
  type RitualPreset,
} from "../rituals/types";
import { MusicLoomStudio } from "./MusicLoomSheet";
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
    color: "#34D399",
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
    color: "#E6A960",
    points: [
      [0.34, 0.34],
      [0.44, 0.64],
      [0.64, 0.44],
      [0.82, 0.58],
    ],
  },
];

const MINI_W = 560;
const MINI_H = 260;

function buildInitialMusicPreview(): MusicPattern {
  const preset = MUSIC_PRESETS[0]!;
  return {
    scale: preset.scale,
    voice: preset.voice,
    bpm: preset.bpm,
    cells: preset.cells.map(([row, col], idx) => ({
      row,
      col,
      // Show an inspiring 2-stranger duet right out of the box (amber You + emerald Stranger)
      by: idx % 3 === 0 ? "stranger" : "me",
    })),
  };
}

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
  const { locale, t } = useI18n();
  const [ritualMode, setRitualMode] = useState<"live" | "async">("live");
  const [spotlight, setSpotlight] = useState<RitualPreset>("music");

  // Spotlight states
  const [musicPreview, setMusicPreview] = useState<MusicPattern>(buildInitialMusicPreview);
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

  const [miniStrokes, setMiniStrokes] = useState<CanvasStroke[]>(() => [...SEED_CONSTELLATION]);
  const miniCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  const activeDilemma = DILEMMA_DECK[dilemmaIdx % DILEMMA_DECK.length] ?? DILEMMA_DECK[0]!;

  // Refresh exact atmosphere preview every 60s so 15-minute & vibe boundaries never go stale
  const [minuteBucket, setMinuteBucket] = useState(() => Math.floor(Date.now() / 60_000));
  useEffect(() => {
    const id = window.setInterval(() => setMinuteBucket(Math.floor(Date.now() / 60_000)), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const exactAtmospherePreview = useMemo(() => {
    void minuteBucket;
    return formatAtmosphere(buildLocalAtmosphere(), locale, (v) => translateVibe(v, t));
  }, [locale, minuteBucket, t]);

  useEffect(() => {
    if (spotlight !== "ambient") {
      soundscape.stop();
      return;
    }
    soundscape.setScene(previewAmbient, soundEnabled);
    return () => {
      soundscape.stop();
    };
  }, [previewAmbient, soundEnabled, spotlight]);

  useEffect(() => {
    if (spotlight !== "canvas") return;
    const canvas = miniCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    drawNocturnalStrokes(ctx, MINI_W, MINI_H, miniStrokes, 3.2);
  }, [miniStrokes, spotlight]);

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

  useEffect(() => {
    return () => {
      if (chimeTimerRef.current !== null) {
        window.clearTimeout(chimeTimerRef.current);
      }
    };
  }, []);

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

  const handleTapChime = (idx: number) => {
    if (soundEnabled) soundscape.playChime(idx);
    setActiveChime(idx);
    if (chimeTimerRef.current !== null) window.clearTimeout(chimeTimerRef.current);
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

  const ritualTabs: ReadonlyArray<{
    id: RitualPreset;
    label: string;
    caption: string;
    Icon: typeof Music2;
  }> = [
    {
      id: "music",
      label: t("ritualMusicLoom"),
      caption: t("ritualEncryptedHint"),
      Icon: Music2,
    },
    {
      id: "question",
      label: t("ritualQuestionDeck"),
      caption: t("landingRitualDescQuestion"),
      Icon: Sparkles,
    },
    {
      id: "canvas",
      label: t("ritualSharedCanvas"),
      caption: t("landingRitualDescCanvas"),
      Icon: Palette,
    },
    {
      id: "dilemma",
      label: t("ritualBlindReveal"),
      caption: t("landingRitualDescDilemma"),
      Icon: EyeOff,
    },
    {
      id: "story",
      label: t("ritualThreeWordStory"),
      caption: t("landingRitualDescStory"),
      Icon: BookOpen,
    },
    {
      id: "ambient",
      label: t("ritualAmbientRoom"),
      caption: t("landingRitualDescAmbient"),
      Icon: AudioLines,
    },
  ];

  const activeTabMeta = ritualTabs.find((r) => r.id === spotlight) ?? ritualTabs[0]!;

  return (
    <div className="min-h-dvh flex flex-col justify-between bg-paper text-ink animate-fade-in">
      <TopBar
        matchingCount={matchingCount}
        poolReachable={poolReachable}
        soundEnabled={soundEnabled}
        onToggleSound={onToggleSound}
        onOpenSecurity={onOpenSecurity}
      />

      <main className="relative flex-1 flex items-center px-4 sm:px-6 py-8 sm:py-12 vesper-salon-halo">
        <div className="w-full max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Column (~44% desktop): Clear, Unmistakable Core Value Proposition */}
          <div className="lg:col-span-5 flex flex-col items-start text-start">
            <button
              type="button"
              onClick={onOpenSecurity}
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-verdigris-soft border border-verdigris/30 font-mono text-[11px] text-verdigris hover:border-verdigris/60 transition-colors mb-5 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>{t("landingBadge")}</span>
            </button>

            <h1 className="font-serif text-[38px] sm:text-[48px] xl:text-[54px] leading-[1.08] tracking-[-0.02em] font-normal text-ink mb-4">
              {t("landingTitleBefore")}
              <em className="italic font-normal text-wax block sm:inline">
                {t("landingTitleAccent")}
              </em>
            </h1>

            <p className="text-[15.5px] sm:text-[16.5px] leading-[1.65] text-slate max-w-md mb-6">
              {t("landingSubtitle")}
            </p>

            {/* Primary Dual Actions: Meet Live vs Leave for Later */}
            <div className="w-full max-w-md flex flex-col sm:flex-row gap-3 mb-3.5">
              <button
                type="button"
                onClick={onStartMatch}
                className="flex-1 inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-full bg-wax hover:bg-wax-hover text-wax-ink transition-all duration-200 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-wax/50 focus-visible:ring-offset-2 focus-visible:ring-offset-paper cursor-pointer"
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
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-full bg-linen border border-hairline-strong hover:border-wax/50 text-ink transition-all duration-200 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-twilight/40 cursor-pointer"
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

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted mb-7">
              <span>{t("ctaMeetSub")}</span>
              <span aria-hidden="true">·</span>
              <span>{t("ctaLeaveSub")}</span>
            </div>

            {/* 100% Transparent Region & Local Time Preview Toggle */}
            <div className="w-full max-w-md flex flex-col gap-2">
              <button
                type="button"
                role="switch"
                aria-checked={shareAtmosphere}
                aria-label={t("prefAtmosphereAria")}
                onClick={onToggleShareAtmosphere}
                title={t("prefAtmosphereTitle")}
                className={`w-full flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl border text-start transition-colors duration-150 cursor-pointer ${
                  shareAtmosphere
                    ? "bg-linen border-wax/35 hover:border-wax/60"
                    : "bg-linen/60 border-hairline hover:border-hairline-strong"
                }`}
              >
                <div className="min-w-0 flex flex-col gap-0.5">
                  <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
                    Shown to stranger
                  </span>
                  <span className="flex items-center gap-2 text-[12.5px] font-mono truncate">
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        shareAtmosphere ? "bg-wax" : "bg-muted"
                      }`}
                    />
                    <span
                      className={`truncate ${
                        shareAtmosphere ? "text-ink font-medium" : "text-slate"
                      }`}
                    >
                      {shareAtmosphere ? exactAtmospherePreview : "Hidden — nothing shared"}
                    </span>
                  </span>
                </div>

                <span
                  className={`shrink-0 px-2.5 py-1 rounded-full font-mono text-[10.5px] font-medium border ${
                    shareAtmosphere
                      ? "bg-wax-soft border-wax/35 text-wax"
                      : "bg-paper border-hairline text-slate"
                  }`}
                >
                  {shareAtmosphere ? t("stateOn") : t("stateOff")}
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
                  className={`self-start inline-flex items-center gap-2 px-3 py-1.5 rounded-full border font-mono text-[11px] tracking-[0.01em] transition-colors duration-150 cursor-pointer ${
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

          {/* Right Column (~56% desktop): ONE Serene Interactive Ritual Spotlight */}
          <section
            aria-label={t("landingRitualsHeading")}
            className="lg:col-span-7 flex flex-col gap-3.5 min-w-0"
          >
            {/* Header Row: Calm Context + Live / Async Switch */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <span className="font-mono text-[11px] uppercase tracking-[0.11em] text-slate">
                {t("landingRitualsHeading")}
              </span>

              <fieldset
                aria-label={t("landingRitualsModeAria")}
                className="inline-flex items-center p-1 rounded-full bg-linen-subtle border border-hairline"
              >
                <button
                  type="button"
                  aria-pressed={ritualMode === "live"}
                  onClick={() => setRitualMode("live")}
                  className={`px-3 py-1 rounded-full font-mono text-[11px] transition-all cursor-pointer ${
                    ritualMode === "live"
                      ? "bg-linen text-ink font-medium border border-hairline"
                      : "text-slate hover:text-ink border border-transparent"
                  }`}
                >
                  {t("securityColChatShort")}
                </button>
                <button
                  type="button"
                  aria-pressed={ritualMode === "async"}
                  onClick={() => setRitualMode("async")}
                  className={`px-3 py-1 rounded-full font-mono text-[11px] transition-all cursor-pointer ${
                    ritualMode === "async"
                      ? "bg-linen text-wax font-medium border border-hairline"
                      : "text-slate hover:text-ink border border-transparent"
                  }`}
                >
                  {t("securityColNotesShort")}
                </button>
              </fieldset>
            </div>

            {/* Single Focused Interactive Ritual Stage */}
            <article className="rounded-2xl vesper-card p-5 sm:p-6 flex flex-col justify-between gap-5">
              {/* Stage Content */}
              <div className="min-h-[240px] flex flex-col justify-center">
                {spotlight === "music" && (
                  <MusicLoomStudio
                    compact
                    showLegend
                    pattern={musicPreview}
                    onToggleCell={(row, col, on) =>
                      setMusicPreview((prev) => {
                        const filtered = prev.cells.filter(
                          (c) => !(c.row === row && c.col === col),
                        );
                        return {
                          ...prev,
                          cells: on ? [...filtered, { row, col, by: "me" }] : filtered,
                        };
                      })
                    }
                    onChangeMeta={(scale, voice, bpm) =>
                      setMusicPreview((prev) => ({ ...prev, scale, voice, bpm }))
                    }
                    onSeedPreset={(idx) => {
                      const preset = MUSIC_PRESETS[idx % MUSIC_PRESETS.length]!;
                      setMusicPreview({
                        scale: preset.scale,
                        voice: preset.voice,
                        bpm: preset.bpm,
                        cells: preset.cells.map(([row, col], i) => ({
                          row,
                          col,
                          by: i % 3 === 0 ? "stranger" : "me",
                        })),
                      });
                    }}
                    onClear={() => setMusicPreview((prev) => ({ ...prev, cells: [] }))}
                  />
                )}

                {spotlight === "question" && (
                  <div className="rounded-xl bg-night-inlay text-night-ink border border-white/10 p-5 sm:p-6 flex flex-col justify-between gap-6 min-h-[240px]">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {(["spark", "deeper", "midnight"] as const).map((tier) => (
                          <button
                            key={tier}
                            type="button"
                            onClick={() => {
                              setQuestionTier(tier);
                              setQuestionPrompt(pickNextItem(QUESTION_DECK[tier]));
                            }}
                            className={`px-2.5 py-0.5 rounded-full font-mono text-[10.5px] uppercase tracking-[0.06em] transition-colors cursor-pointer ${
                              tier === questionTier
                                ? "bg-wax/20 text-night-ink border border-wax/50"
                                : "text-night-muted hover:text-night-ink border border-transparent"
                            }`}
                          >
                            {tier === "spark"
                              ? t("ritualTierSpark")
                              : tier === "deeper"
                                ? t("ritualTierDeeper")
                                : t("ritualTierMidnight")}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setQuestionPrompt(
                            pickNextItem(QUESTION_DECK[questionTier], questionPrompt),
                          )
                        }
                        aria-label={t("ritualDrawAnother")}
                        className="w-8 h-8 rounded-full flex items-center justify-center text-night-muted hover:text-night-ink hover:bg-white/10 transition-colors cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <p
                      dir="auto"
                      className="font-serif italic text-[24px] sm:text-[28px] leading-[1.32] text-night-ink"
                    >
                      &ldquo;{questionPrompt}&rdquo;
                    </p>

                    <span className="font-mono text-[11px] text-night-muted">
                      {t("ritualDeckCaption")}
                    </span>
                  </div>
                )}

                {spotlight === "canvas" && (
                  <div className="flex flex-col gap-2.5">
                    <div className="relative rounded-xl overflow-hidden border border-white/10 bg-night-inlay">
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
                        className="w-full aspect-[560/260] h-auto block cursor-crosshair select-none"
                      />
                      <div className="pointer-events-none absolute top-[32%] left-[58%] flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-[#34D399] shadow-[0_0_10px_2px_rgba(52,211,153,0.8)]" />
                        <span className="px-2 py-0.5 rounded-full bg-night-inlay/90 border border-white/15 font-mono text-[9.5px] text-night-ink">
                          {t("shareCardStranger")}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between font-mono text-[11px] text-muted px-1">
                      <span>Draw right here to preview</span>
                      <button
                        type="button"
                        onClick={() => setMiniStrokes([...SEED_CONSTELLATION])}
                        className="text-slate hover:text-ink cursor-pointer"
                      >
                        Reset
                      </button>
                    </div>
                  </div>
                )}

                {spotlight === "dilemma" && (
                  <div className="flex flex-col gap-4">
                    <div className="flex items-center justify-between">
                      <span className="text-[13px] text-slate">{t("ritualBlindSub")}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setDilemmaIdx((i) => (i + 1) % DILEMMA_DECK.length);
                          setPreviewPick(null);
                        }}
                        aria-label={t("ritualNextDilemma")}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-paper border border-hairline text-[11px] font-mono text-slate hover:text-ink cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Shuffle</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                            className={`text-start rounded-xl p-4 border transition-all flex flex-col justify-between gap-4 min-h-[120px] cursor-pointer ${
                              locked
                                ? "bg-wax-soft border-wax/50 text-ink"
                                : "bg-paper border-hairline hover:border-hairline-strong text-ink/90"
                            }`}
                          >
                            <span className="text-[15px] leading-[1.4] font-medium">{label}</span>
                            <span
                              className={`inline-flex items-center gap-1.5 font-mono text-[10.5px] ${
                                locked ? "text-wax" : "text-muted"
                              }`}
                            >
                              {locked ? (
                                <>
                                  <Lock className="w-3 h-3 shrink-0" />
                                  <span>{t("shareCardYou")}</span>
                                </>
                              ) : (
                                <span>Option {key}</span>
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {spotlight === "story" && (
                  <div className="rounded-xl bg-paper border border-hairline p-6 flex flex-col justify-between gap-5 min-h-[240px]">
                    <div className="flex items-center justify-between font-mono text-[10.5px] text-muted">
                      <span className="uppercase tracking-[0.08em] text-twilight">
                        {t("ritualThreeWordStory")}
                      </span>
                      <span>3 words per turn</span>
                    </div>

                    <p className="font-serif text-[24px] sm:text-[27px] leading-[1.45]">
                      <span className="italic text-slate">At 2:14 AM,</span>{" "}
                      <span className="text-ink">the last train</span>{" "}
                      <span className="text-wax">carried two ghosts</span>{" "}
                      <span className="text-ink">toward the sea.</span>
                    </p>

                    <div className="flex items-center gap-4 font-mono text-[11px] text-slate">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-wax" />
                        <span>{t("shareCardYou")}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-ink" />
                        <span>{t("shareCardStranger")}</span>
                      </span>
                    </div>
                  </div>
                )}

                {spotlight === "ambient" && (
                  <div className="rounded-xl bg-paper border border-hairline p-5 sm:p-6 flex flex-col justify-between gap-5 min-h-[240px]">
                    <div className="flex flex-col gap-2">
                      <span className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-twilight">
                        {t("ritualAmbientRoom")}
                      </span>
                      <p className="text-[14px] text-slate leading-relaxed">
                        Pure browser-synthesized soundscapes synced over your encrypted connection.
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {AMBIENT_OPTIONS.map((scene) => {
                        const active = previewAmbient === scene;
                        return (
                          <button
                            key={scene}
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              setPreviewAmbient((cur) => (cur === scene ? "off" : scene))
                            }
                            className={`px-3.5 py-2 rounded-full border font-mono text-[12px] transition-all cursor-pointer ${
                              active
                                ? "bg-twilight text-twilight-ink border-twilight font-medium"
                                : "bg-linen border-hairline text-slate hover:text-ink hover:border-hairline-strong"
                            }`}
                          >
                            {sceneLabel(scene)}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-hairline">
                      <span className="font-mono text-[11px] text-muted">
                        {t("ritualSendChime")}
                      </span>
                      <div className="flex items-center gap-2" dir="ltr">
                        {CHIME_KEYS.map((label, idx) => (
                          <button
                            key={label}
                            type="button"
                            onClick={() => handleTapChime(idx)}
                            className={`w-9 h-9 rounded-full border font-mono text-[11.5px] transition-all active:scale-90 cursor-pointer ${
                              activeChime === idx
                                ? "bg-wax text-wax-ink border-wax scale-105"
                                : "bg-linen border-hairline-strong text-ink hover:border-wax/60 hover:text-wax"
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Stage Footer: Crisp Caption + Single Action Button */}
              <div className="pt-4 border-t border-hairline flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-[13px] text-slate">{activeTabMeta.caption}</p>

                <button
                  type="button"
                  onClick={() => onStartWithRitual(spotlight, ritualMode)}
                  className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-wax-soft hover:bg-wax text-wax hover:text-wax-ink border border-wax/35 text-[12.5px] font-medium transition-colors cursor-pointer active:scale-95"
                >
                  <span>
                    {ritualMode === "live"
                      ? t("searchingWithRitual", { ritual: activeTabMeta.label })
                      : `${activeTabMeta.label} · ${t("securityColNotesShort")}`}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                </button>
              </div>
            </article>

            {/* Quiet 6-Ritual Switcher Strip */}
            <div
              role="tablist"
              aria-label="Choose a ritual preview"
              className="flex flex-wrap items-center gap-1.5"
            >
              {ritualTabs.map(({ id, label, Icon }) => {
                const active = spotlight === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSpotlight(id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[12px] transition-all cursor-pointer ${
                      active
                        ? "bg-ink border-ink text-paper font-medium"
                        : "bg-linen/80 border-hairline text-slate hover:text-ink hover:border-hairline-strong"
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? "text-wax" : ""}`} />
                    <span>{label}</span>
                  </button>
                );
              })}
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
