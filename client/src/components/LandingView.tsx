import {
  ArrowRight,
  AudioLines,
  BookOpen,
  EyeOff,
  Feather,
  Flame,
  Lock,
  Music2,
  Palette,
  RefreshCw,
  Send,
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
  onOpenNotes: (draftText?: string) => void;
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

/** Curated joyful 4×8 duet pattern aligned to even steps (0,2,4,6,8,10,12,14) so toyMode lights up immediately. */
function buildInitialMusicPreview(): MusicPattern {
  const duetCells: Array<{ row: number; col: number; by: "me" | "stranger" }> = [
    { row: 0, col: 0, by: "me" },
    { row: 0, col: 4, by: "stranger" },
    { row: 0, col: 10, by: "me" },
    { row: 1, col: 2, by: "stranger" },
    { row: 1, col: 6, by: "me" },
    { row: 1, col: 12, by: "stranger" },
    { row: 2, col: 4, by: "me" },
    { row: 2, col: 8, by: "stranger" },
    { row: 2, col: 14, by: "me" },
    { row: 4, col: 0, by: "me" },
    { row: 4, col: 8, by: "stranger" },
    { row: 5, col: 0, by: "stranger" },
    { row: 5, col: 6, by: "me" },
    { row: 5, col: 12, by: "stranger" },
  ];
  return {
    scale: "pentatonic",
    voice: "rhodes",
    bpm: 84,
    cells: duetCells,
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
  const [bottleDraft, setBottleDraft] = useState("");
  const playtableRef = useRef<HTMLElement | null>(null);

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

  const jumpToToy = (preset: RitualPreset) => {
    setSpotlight(preset);
    playtableRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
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
      caption: "Weave a cozy melody together — every note locks in harmony.",
      Icon: Music2,
    },
    {
      id: "canvas",
      label: t("ritualSharedCanvas"),
      caption: t("landingRitualDescCanvas"),
      Icon: Palette,
    },
    {
      id: "question",
      label: t("ritualQuestionDeck"),
      caption: t("landingRitualDescQuestion"),
      Icon: Sparkles,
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

  const handleBottleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onOpenNotes(bottleDraft.trim() || undefined);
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

      <main className="relative flex-1 flex flex-col items-center px-4 sm:px-6 pt-8 sm:pt-12 pb-16 sm:pb-20 vesper-salon-halo overflow-x-clip">
        {/* ============================================================
            ACT I: Campfire Orbit Sanctuary Hero (Centered, Warm, Safe)
           ============================================================ */}
        <section className="relative w-full max-w-6xl mx-auto flex flex-col items-center text-center pt-2 sm:pt-6 pb-12 sm:pb-16">
          {/* Subtle Floating Orbit Glimpses (wide desktop only — pure warm curiosity) */}
          <button
            type="button"
            onClick={() => jumpToToy("canvas")}
            aria-label={t("ritualSharedCanvas")}
            className="hidden xl:flex flex-col items-start gap-2.5 w-52 p-4 rounded-2xl vesper-card text-start absolute left-2 top-8 animate-float-slow hover:border-wax/45 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-ink">
              <Palette className="w-3.5 h-3.5 text-wax" />
              <span>{t("ritualSharedCanvas")}</span>
            </span>
            <svg viewBox="0 0 180 56" className="w-full h-12" aria-hidden="true">
              <path
                d="M10 40 Q 52 8, 92 32 T 170 18"
                fill="none"
                stroke="#F5B769"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <path
                d="M14 22 Q 64 52, 114 24 T 168 38"
                fill="none"
                stroke="#5EEAD4"
                strokeWidth="2.2"
                strokeLinecap="round"
                opacity="0.88"
              />
              <circle cx="170" cy="18" r="3.5" fill="#F5B769" />
            </svg>
            <span className="text-[11px] text-slate">Draw constellations together</span>
          </button>

          <button
            type="button"
            onClick={() => jumpToToy("question")}
            aria-label={t("ritualQuestionDeck")}
            className="hidden xl:flex flex-col items-start gap-2 w-56 p-4 rounded-2xl vesper-card text-start absolute right-2 top-12 animate-float-delayed hover:border-wax/45 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-ink">
              <Sparkles className="w-3.5 h-3.5 text-twilight" />
              <span>{t("ritualQuestionDeck")}</span>
            </span>
            <p className="font-serif italic text-[14px] leading-snug text-ink/90">
              &ldquo;What&apos;s a small kindness from a stranger you still think about?&rdquo;
            </p>
          </button>

          {/* Warm Campfire Hearth Emblem */}
          <div className="w-12 h-12 rounded-full bg-wax-soft border border-wax/30 flex items-center justify-center mb-5 vesper-wax-glow">
            <Flame className="w-5 h-5 text-wax" />
          </div>

          {/* Human Safety Promise Pill (No Dev Jargon!) */}
          <button
            type="button"
            onClick={onOpenSecurity}
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full vesper-card hover:border-wax/45 text-[12px] text-slate hover:text-ink transition-colors mb-6 cursor-pointer"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-wax shrink-0" />
            <span>{t("landingBadge")}</span>
          </button>

          {/* Poetic, Unmistakable Human Headline */}
          <h1 className="font-serif text-[38px] sm:text-[52px] lg:text-[60px] leading-[1.07] tracking-[-0.02em] font-normal text-ink max-w-3xl mb-5">
            {t("landingTitleBefore")}
            <em className="italic font-normal text-wax">{t("landingTitleAccent")}</em>
          </h1>

          <p className="text-[15.5px] sm:text-[17px] leading-[1.65] text-slate max-w-xl mb-8">
            {t("landingSubtitle")}
          </p>

          {/* Primary Dual CTAs */}
          <div className="w-full max-w-md sm:max-w-none flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 mb-6">
            <button
              type="button"
              onClick={onStartMatch}
              className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-full bg-wax hover:bg-wax-hover text-wax-ink transition-all duration-200 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-wax/60 focus-visible:ring-offset-2 focus-visible:ring-offset-paper cursor-pointer vesper-amber-cta"
            >
              <span className="text-[15.5px] font-medium tracking-[-0.01em] whitespace-nowrap">
                {t("ctaMeetStranger")}
              </span>
              <Sparkles className="w-4 h-4 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onOpenNotes()}
              className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full vesper-card hover:border-wax/50 text-ink transition-all duration-200 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-wax/40 cursor-pointer"
            >
              <Feather className="w-4 h-4 text-wax shrink-0" />
              <span className="text-[15px] font-medium tracking-[-0.01em] whitespace-nowrap">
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

          {/* Transparent "Shown to Stranger" Real Sliding Switch (never truncates on 375px mobile) */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 w-full max-w-md sm:max-w-none">
            <button
              type="button"
              role="switch"
              aria-checked={shareAtmosphere}
              aria-label={t("prefAtmosphereAria")}
              onClick={onToggleShareAtmosphere}
              title={t("prefAtmosphereTitle")}
              className="inline-flex items-center justify-between sm:justify-center gap-3 px-4 py-2.5 sm:py-2 rounded-2xl sm:rounded-full vesper-card hover:border-wax/45 text-[12.5px] transition-colors cursor-pointer w-full sm:w-auto"
            >
              <span className="flex flex-col sm:flex-row sm:items-center sm:gap-2 text-start">
                <span className="text-[11px] sm:text-[12.5px] text-muted">
                  Shown to stranger<span className="hidden sm:inline">:</span>
                </span>
                <span className={`font-medium ${shareAtmosphere ? "text-ink" : "text-slate"}`}>
                  {shareAtmosphere ? exactAtmospherePreview : "Hidden — nothing shared"}
                </span>
              </span>
              <span
                aria-hidden="true"
                className={`relative inline-flex items-center w-9 h-5 rounded-full transition-colors shrink-0 p-0.5 ${
                  shareAtmosphere ? "bg-verdigris/85" : "bg-linen-subtle border border-hairline"
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full bg-white shadow-sm transition-transform duration-150 ${
                    shareAtmosphere ? "translate-x-4" : "translate-x-0"
                  }`}
                />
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
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full border text-[12px] transition-colors cursor-pointer ${
                  relayOnly
                    ? "bg-verdigris-soft border-verdigris/40 text-verdigris"
                    : "vesper-card text-slate hover:text-ink"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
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
        </section>

        {/* ============================================================
            ACT II: The Velvet Hearth Living Playtable (Playful & Zero-Clutter)
           ============================================================ */}
        <section
          ref={playtableRef}
          aria-label={t("landingRitualsHeading")}
          className="w-full max-w-3xl mx-auto flex flex-col gap-4 mb-12 sm:mb-16"
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5 px-1">
            <span className="text-[13px] font-medium text-slate">
              Never awkward — try a playful toy right here
            </span>

            <fieldset
              aria-label={t("landingRitualsModeAria")}
              className="inline-flex items-center p-1 rounded-full vesper-card"
            >
              <button
                type="button"
                aria-pressed={ritualMode === "live"}
                onClick={() => setRitualMode("live")}
                className={`px-3.5 py-1 rounded-full text-[11.5px] transition-all cursor-pointer ${
                  ritualMode === "live"
                    ? "bg-wax text-wax-ink font-medium"
                    : "text-slate hover:text-ink"
                }`}
              >
                {t("securityColChatShort")}
              </button>
              <button
                type="button"
                aria-pressed={ritualMode === "async"}
                onClick={() => setRitualMode("async")}
                className={`px-3.5 py-1 rounded-full text-[11.5px] transition-all cursor-pointer ${
                  ritualMode === "async"
                    ? "bg-wax text-wax-ink font-medium"
                    : "text-slate hover:text-ink"
                }`}
              >
                {t("securityColNotesShort")}
              </button>
            </fieldset>
          </div>

          <article className="rounded-3xl vesper-card p-5 sm:p-7 flex flex-col justify-between gap-5">
            <div className="min-h-[245px] flex flex-col justify-center">
              {spotlight === "music" && (
                <MusicLoomStudio
                  toyMode
                  pattern={musicPreview}
                  onToggleCell={(row, col, on) =>
                    setMusicPreview((prev) => {
                      const filtered = prev.cells.filter((c) => !(c.row === row && c.col === col));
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
                    // Align preset onto even beat columns so the joyful 4×8 pebble grid glows richly
                    const aligned: Array<{ row: number; col: number; by: "me" | "stranger" }> = [];
                    const seen = new Set<string>();
                    preset.cells.forEach(([r, c], i) => {
                      const snappedCol = Math.floor(c / 2) * 2;
                      const snappedRow = r === 3 ? 2 : r;
                      const key = `${snappedRow}:${snappedCol}`;
                      if (!seen.has(key)) {
                        seen.add(key);
                        aligned.push({
                          row: snappedRow,
                          col: snappedCol,
                          by: i % 2 === 0 ? "me" : "stranger",
                        });
                      }
                    });
                    setMusicPreview({
                      scale: preset.scale,
                      voice: preset.voice,
                      bpm: preset.bpm,
                      cells: aligned,
                    });
                  }}
                  onClear={() => setMusicPreview((prev) => ({ ...prev, cells: [] }))}
                />
              )}

              {spotlight === "canvas" && (
                <div className="flex flex-col gap-3">
                  <div className="relative rounded-2xl overflow-hidden border border-white/10 bg-night-inlay">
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
                      <span className="w-2 h-2 rounded-full bg-[#5EEAD4] shadow-[0_0_12px_2px_rgba(94,234,212,0.8)]" />
                      <span className="px-2.5 py-0.5 rounded-full bg-black/60 backdrop-blur-md border border-[#5EEAD4]/35 text-[10.5px] text-night-ink">
                        {t("shareCardStranger")}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-[12px] text-slate px-1">
                    <span>Draw right here with your finger or mouse</span>
                    <button
                      type="button"
                      onClick={() => setMiniStrokes([...SEED_CONSTELLATION])}
                      className="text-wax hover:underline cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>
                </div>
              )}

              {spotlight === "question" && (
                <div className="rounded-2xl bg-night-inlay/90 text-night-ink border border-white/10 p-6 sm:p-7 flex flex-col justify-between gap-6 min-h-[245px]">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {(["spark", "deeper", "midnight"] as const).map((tier) => (
                        <button
                          key={tier}
                          type="button"
                          onClick={() => {
                            setQuestionTier(tier);
                            setQuestionPrompt(pickNextItem(QUESTION_DECK[tier]));
                          }}
                          className={`px-3 py-1 rounded-full text-[11.5px] transition-colors cursor-pointer ${
                            tier === questionTier
                              ? "bg-wax/20 text-wax border border-wax/45"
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
                        setQuestionPrompt(pickNextItem(QUESTION_DECK[questionTier], questionPrompt))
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

                  <span className="text-[12px] text-night-muted">{t("ritualDeckCaption")}</span>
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
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-paper/60 border border-hairline text-[11.5px] text-slate hover:text-ink cursor-pointer"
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
                          className={`text-start rounded-2xl p-4 sm:p-5 border transition-all flex flex-col justify-between gap-4 min-h-[128px] cursor-pointer ${
                            locked
                              ? "bg-wax-soft border-wax/50 text-ink"
                              : "bg-paper/55 border-hairline hover:border-hairline-strong text-ink/90"
                          }`}
                        >
                          <span className="text-[15.5px] leading-[1.4] font-medium">{label}</span>
                          <span
                            className={`inline-flex items-center gap-1.5 text-[11.5px] ${
                              locked ? "text-wax font-medium" : "text-muted"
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
                <div className="rounded-2xl bg-paper/55 border border-hairline p-6 sm:p-7 flex flex-col justify-between gap-5 min-h-[245px]">
                  <span className="text-[12px] font-medium text-twilight">
                    {t("ritualThreeWordStory")} · 3 words per turn
                  </span>

                  <p className="font-serif text-[25px] sm:text-[29px] leading-[1.42]">
                    <span className="italic text-slate">At 2:14 AM,</span>{" "}
                    <span className="text-ink">the last train</span>{" "}
                    <span className="text-wax">carried two ghosts</span>{" "}
                    <span className="text-verdigris">toward the sea.</span>
                  </p>

                  <div className="flex items-center gap-4 text-[12px] text-slate">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-wax" />
                      <span>{t("shareCardYou")}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-verdigris" />
                      <span>{t("shareCardStranger")}</span>
                    </span>
                  </div>
                </div>
              )}

              {spotlight === "ambient" && (
                <div className="rounded-2xl bg-paper/55 border border-hairline p-6 flex flex-col justify-between gap-5 min-h-[245px]">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[13px] font-medium text-verdigris">
                      {t("ritualAmbientRoom")}
                    </span>
                    <p className="text-[14px] text-slate leading-relaxed">
                      Cozy rain, fireplace crackle, or soft pentatonic chimes synced across both
                      rooms.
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
                          className={`px-4 py-2 rounded-full border text-[12.5px] transition-all cursor-pointer ${
                            active
                              ? "bg-verdigris-soft text-verdigris border-verdigris/45 font-medium"
                              : "bg-paper/60 border-hairline text-slate hover:text-ink hover:border-hairline-strong"
                          }`}
                        >
                          {sceneLabel(scene)}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-hairline">
                    <span className="text-[12px] text-slate">{t("ritualSendChime")}</span>
                    <div className="flex items-center gap-2" dir="ltr">
                      {CHIME_KEYS.map((label, idx) => (
                        <button
                          key={label}
                          type="button"
                          onClick={() => handleTapChime(idx)}
                          className={`w-10 h-10 rounded-full border text-[12px] font-medium transition-all active:scale-90 cursor-pointer ${
                            activeChime === idx
                              ? "bg-wax text-wax-ink border-wax scale-105"
                              : idx % 2 === 1
                                ? "bg-verdigris-soft border-verdigris/30 text-verdigris hover:border-verdigris"
                                : "bg-wax-soft border-wax/30 text-wax hover:border-wax"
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

            {/* Playtable Footer */}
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

          {/* Centered 6-Toy Switcher Pills */}
          <div
            role="tablist"
            aria-label="Choose a ritual preview"
            className="flex flex-wrap items-center justify-center gap-2"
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
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-[12.5px] transition-all cursor-pointer ${
                    active
                      ? "bg-wax-soft border-wax/50 text-ink font-medium"
                      : "vesper-card text-slate hover:text-ink hover:border-hairline-strong"
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? "text-wax" : ""}`} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* ============================================================
            ACT III: Inline Message in a Bottle Teaser (Campfire Orbit Signature)
           ============================================================ */}
        <section className="w-full max-w-3xl mx-auto">
          <form
            onSubmit={handleBottleSubmit}
            className="rounded-3xl vesper-envelope-card p-6 sm:p-8 flex flex-col gap-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-col gap-1">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-wax">
                  <Feather className="w-3.5 h-3.5" />
                  <span>{t("deadDropTag")}</span>
                </span>
                <h2 className="font-serif text-[26px] sm:text-[30px] leading-[1.15] text-ink">
                  {t("notesTitle")}
                </h2>
              </div>

              <div className="flex items-center gap-1.5 self-start sm:self-center shrink-0">
                <button
                  type="button"
                  onClick={() => onStartWithRitual("music", "async")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-paper/55 border border-hairline hover:border-wax/45 text-[12px] text-slate hover:text-ink transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Music2 className="w-3 h-3 text-wax shrink-0" />
                  <span>{t("ritualMusicLoom")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onStartWithRitual("canvas", "async")}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-paper/55 border border-hairline hover:border-wax/45 text-[12px] text-slate hover:text-ink transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Palette className="w-3 h-3 text-verdigris shrink-0" />
                  <span>{t("ritualSharedCanvas")}</span>
                </button>
              </div>
            </div>

            <textarea
              rows={3}
              value={bottleDraft}
              onChange={(e) => setBottleDraft(e.target.value.slice(0, 600))}
              placeholder={t("notesPlaceholder")}
              aria-label={t("notesTextareaAria")}
              dir="auto"
              className="w-full rounded-2xl bg-night-inlay/75 border border-hairline focus:border-wax/60 outline-none p-4 text-[16px] sm:text-[15px] leading-relaxed text-ink placeholder:text-muted resize-none transition-colors"
            />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="text-[12.5px] text-slate">
                Drifts anonymously · Opens once for a random stranger, then fades away
              </span>

              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-wax hover:bg-wax-hover text-wax-ink text-[13.5px] font-medium transition-all active:scale-95 cursor-pointer vesper-amber-cta shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Seal &amp; Send Bottle</span>
              </button>
            </div>
          </form>
        </section>
      </main>

      <footer className="w-full shrink-0 border-t border-hairline bg-paper/60 pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-6xl mx-auto px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[12px] text-muted text-center">
          <span>{t("footerPillar1")}</span>
          <span>{t("footerPillar2")}</span>
          <span>{t("footerPillar3")}</span>
        </div>
      </footer>
    </div>
  );
}
