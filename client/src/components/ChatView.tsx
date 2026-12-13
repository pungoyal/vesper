import {
  ArrowDown,
  ArrowUp,
  AudioLines,
  BookOpen,
  Check,
  CheckCheck,
  Eye,
  EyeOff,
  Flame,
  Keyboard,
  Lock,
  Music2,
  Palette,
  Share2,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "../i18n";
import type { TranslationKey } from "../i18n/en";
import { translateVibe } from "../i18n/helpers";
import { formatAtmosphere, type StrangerAtmosphere } from "../p2p/atmosphere";
import type { ConnectionTelemetry, SessionPhase, TimelineItem } from "../p2p/protocol";
import type { ChimePulse, RemoteCursorState } from "../p2p/useVesperSession";
import {
  CANVAS_PROMPTS,
  DILEMMA_DECK,
  pickNextItem,
  QUESTION_DECK,
  STORY_SEEDS,
} from "../rituals/decks";
import {
  AMBIENT_SCENES,
  type AmbientScene,
  type CanvasStroke,
  CHIME_KEYS,
  type MusicPattern,
  type QuestionTier,
  type RitualEvent,
  type RitualPreset,
} from "../rituals/types";
import { CryptoInspector } from "./CryptoInspector";
import { MusicLoomSheet } from "./MusicLoomSheet";
import {
  ArtworkCard,
  BlindRevealCard,
  drawNocturnalStrokes,
  MusicCard,
  QuestionCard,
  StoryCard,
} from "./RitualCards";
import { RitualsTray } from "./RitualsTray";
import { SharedCanvasSheet } from "./SharedCanvasSheet";
import { ShareModal, type ShareSource } from "./ShareModal";
import { ThemeToggle } from "./ThemeToggle";
import { VesperStar } from "./TopBar";

interface ChatViewProps {
  phase: SessionPhase;
  timeline: TimelineItem[];
  strangerTyping: boolean;
  strangerAtmosphere: StrangerAtmosphere | null;
  telemetry: ConnectionTelemetry;
  statusNote: TranslationKey | null;
  soundEnabled: boolean;
  verifiedByUser: boolean;
  canvasStrokes: CanvasStroke[];
  canvasPromptIdx: number;
  remoteCursor: RemoteCursorState | null;
  peerCanvasActive: boolean;
  musicPattern: MusicPattern;
  peerMusicActive: boolean;
  ambientScene: AmbientScene;
  lastChime: ChimePulse | null;
  pendingRitual: RitualPreset | null;
  onConsumePendingRitual: () => void;
  onToggleSound: () => void;
  onToggleVerified: () => void;
  onSendMessage: (text: string) => Promise<void>;
  onSendRitual: (event: RitualEvent) => Promise<void>;
  onTyping: (active: boolean) => void;
  onNextStranger: () => void;
  onBurn: () => void;
}

const MAX_MESSAGE_LENGTH = 2000;

function formatElapsed(startedAt: number | null, now: number): string {
  if (!startedAt) return "00:00";
  const totalSec = Math.max(0, Math.floor((now - startedAt) / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatTime(ts: number, locale: string): string {
  return new Date(ts).toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function StudioCanvasMirror({
  strokes,
  remoteCursor,
}: {
  strokes: CanvasStroke[];
  remoteCursor: RemoteCursorState | null;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    drawNocturnalStrokes(ctx, 480, 280, strokes, 3.2);
  }, [strokes]);

  return (
    <div className="relative rounded-xl overflow-hidden border border-white/10 bg-night-inlay">
      <canvas ref={ref} width={480} height={280} className="w-full h-auto block" />
      {remoteCursor?.active && (
        <div
          style={{
            left: `${remoteCursor.x * 100}%`,
            top: `${remoteCursor.y * 100}%`,
          }}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-[#F5B769] shadow-[0_0_10px_2px_rgba(245,183,105,0.85)]"
        />
      )}
    </div>
  );
}

export function ChatView({
  phase,
  timeline,
  strangerTyping,
  strangerAtmosphere,
  telemetry,
  statusNote,
  soundEnabled,
  verifiedByUser,
  canvasStrokes,
  canvasPromptIdx,
  remoteCursor,
  peerCanvasActive,
  musicPattern,
  peerMusicActive,
  ambientScene,
  lastChime,
  pendingRitual,
  onConsumePendingRitual,
  onToggleSound,
  onToggleVerified,
  onSendMessage,
  onSendRitual,
  onTyping,
  onNextStranger,
  onBurn,
}: ChatViewProps) {
  const { locale, t } = useI18n();
  const [draft, setDraft] = useState("");
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [ritualsOpen, setRitualsOpen] = useState(false);
  const [canvasOpen, setCanvasOpen] = useState(false);
  const [musicOpen, setMusicOpen] = useState(false);
  const [chimeFlash, setChimeFlash] = useState(false);
  const [privacyVeil, setPrivacyVeil] = useState(false);
  const [confirmNext, setConfirmNext] = useState(false);
  const [burningOut, setBurningOut] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [showJumpDown, setShowJumpDown] = useState(false);
  const [viewportHeight, setViewportHeight] = useState<number | null>(null);
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.matchMedia("(min-width: 1024px)").matches : false,
  );

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = () => setIsDesktop(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const confirmTimerRef = useRef<number | null>(null);
  const isNearBottomRef = useRef(true);
  const lastStrangerCountRef = useRef(0);
  const lastQuestionRef = useRef<string | undefined>(undefined);
  const lastDilemmaRef = useRef<string | undefined>(undefined);
  const lastSeedRef = useRef<string | undefined>(undefined);

  const isConnected = phase === "connected";
  const fp = telemetry.fingerprint;

  useEffect(() => {
    if (!lastChime) return;
    setChimeFlash(true);
    const id = window.setTimeout(() => setChimeFlash(false), 1200);
    return () => window.clearTimeout(id);
  }, [lastChime]);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const sync = () => setViewportHeight(Math.round(vv.height));
    sync();
    vv.addEventListener("resize", sync);
    return () => vv.removeEventListener("resize", sync);
  }, []);

  useEffect(() => {
    const strangerCount = timeline.filter(
      (m) => m.kind === "message" && m.sender === "stranger",
    ).length;
    if (strangerCount > lastStrangerCountRef.current && document.hidden) {
      document.title = t("docTitleUnread");
    }
    lastStrangerCountRef.current = strangerCount;
  }, [timeline, t]);

  useEffect(() => {
    const clearTitle = () => {
      if (!document.hidden) {
        document.title = t("docTitle");
      }
    };
    document.addEventListener("visibilitychange", clearTitle);
    window.addEventListener("focus", clearTitle);
    return () => {
      document.title = t("docTitle");
      document.removeEventListener("visibilitychange", clearTitle);
      window.removeEventListener("focus", clearTitle);
    };
  }, [t]);

  useEffect(() => {
    if (!isConnected || !telemetry.connectedAt) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isConnected, telemetry.connectedAt]);

  useEffect(() => {
    if (isConnected && window.matchMedia("(pointer: fine)").matches) {
      textareaRef.current?.focus();
    }
  }, [isConnected]);

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current);
      }
    };
  }, []);

  const scrollToBottom = useCallback((smooth = true) => {
    const el = viewportRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: smooth ? "smooth" : "auto",
    });
    setShowJumpDown(false);
  }, []);

  useEffect(() => {
    if (isNearBottomRef.current) {
      scrollToBottom(true);
    } else if (timeline.length > 0) {
      setShowJumpDown(true);
    }
  }, [timeline.length, strangerTyping, phase, viewportHeight, scrollToBottom]);

  const handleScroll = () => {
    const el = viewportRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = distance < 100;
    isNearBottomRef.current = near;
    if (near) setShowJumpDown(false);
  };

  const triggerNextAction = useCallback(() => {
    if (!isConnected) {
      setConfirmNext(false);
      onNextStranger();
      return;
    }

    if (confirmNext) {
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current);
        confirmTimerRef.current = null;
      }
      setConfirmNext(false);
      setInspectorOpen(false);
      setShareOpen(false);
      setRitualsOpen(false);
      setCanvasOpen(false);
      setMusicOpen(false);
      onNextStranger();
      return;
    }

    setConfirmNext(true);
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current);
    }
    confirmTimerRef.current = window.setTimeout(() => {
      setConfirmNext(false);
      confirmTimerRef.current = null;
    }, 3500);
  }, [confirmNext, isConnected, onNextStranger]);

  const handleBurnSmooth = useCallback(() => {
    setShareOpen(false);
    setRitualsOpen(false);
    setCanvasOpen(false);
    setMusicOpen(false);
    setBurningOut(true);
    window.setTimeout(() => {
      onBurn();
    }, 220);
  }, [onBurn]);

  const makeRitualId = () =>
    typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const handleDealQuestion = useCallback(
    (tier: QuestionTier) => {
      const prompt = pickNextItem(QUESTION_DECK[tier], lastQuestionRef.current);
      lastQuestionRef.current = prompt;
      void onSendRitual({ op: "question", id: makeRitualId(), tier, prompt });
    },
    [onSendRitual],
  );

  const handleDealDilemma = useCallback(
    (custom?: { optionA: string; optionB: string }) => {
      const chosen =
        custom ??
        pickNextItem(
          DILEMMA_DECK,
          DILEMMA_DECK.find((d) => d.optionA === lastDilemmaRef.current),
        );
      lastDilemmaRef.current = chosen.optionA;
      void onSendRitual({
        op: "dilemma",
        id: makeRitualId(),
        optionA: chosen.optionA,
        optionB: chosen.optionB,
      });
    },
    [onSendRitual],
  );

  const handleStartStory = useCallback(() => {
    const seed = pickNextItem(STORY_SEEDS, lastSeedRef.current);
    lastSeedRef.current = seed;
    void onSendRitual({ op: "story_start", id: makeRitualId(), seed });
  }, [onSendRitual]);

  const handleOpenCanvas = useCallback(() => {
    setCanvasOpen(true);
    void onSendRitual({ op: "canvas_open", promptIdx: canvasPromptIdx });
  }, [canvasPromptIdx, onSendRitual]);

  const handleOpenMusic = useCallback(() => {
    setMusicOpen(true);
    void onSendRitual({ op: "music_open" });
  }, [onSendRitual]);

  const launchedPendingRef = useRef<boolean>(false);
  useEffect(() => {
    if (!isConnected || !pendingRitual || launchedPendingRef.current) return;
    launchedPendingRef.current = true;
    const preset = pendingRitual;
    onConsumePendingRitual();

    if (preset === "question") {
      handleDealQuestion("spark");
    } else if (preset === "dilemma") {
      handleDealDilemma();
    } else if (preset === "story") {
      handleStartStory();
    } else if (preset === "canvas") {
      handleOpenCanvas();
    } else if (preset === "music") {
      handleOpenMusic();
    } else if (preset === "ambient") {
      void onSendRitual({ op: "ambient", scene: "rain" });
    }
  }, [
    handleDealDilemma,
    handleDealQuestion,
    handleOpenCanvas,
    handleOpenMusic,
    handleStartStory,
    isConnected,
    onConsumePendingRitual,
    onSendRitual,
    pendingRitual,
  ]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (shareOpen || canvasOpen || musicOpen) {
        if (e.key === "Escape") {
          e.preventDefault();
          setShareOpen(false);
          setCanvasOpen(false);
          setMusicOpen(false);
        }
        return;
      }

      if (e.key === "Escape") {
        e.preventDefault();
        if (ritualsOpen) {
          setRitualsOpen(false);
          return;
        }
        if (shortcutsOpen) {
          setShortcutsOpen(false);
          return;
        }
        if (inspectorOpen) {
          setInspectorOpen(false);
          return;
        }
        if (privacyVeil) {
          setPrivacyVeil(false);
          return;
        }
        triggerNextAction();
        return;
      }

      const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
      const inOtherInput =
        activeTag === "INPUT" ||
        (activeTag === "TEXTAREA" && document.activeElement !== textareaRef.current);

      if (
        !isConnected &&
        e.key === "Enter" &&
        !inspectorOpen &&
        !shortcutsOpen &&
        !ritualsOpen &&
        !e.metaKey &&
        !e.ctrlKey
      ) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== "BUTTON" && !inOtherInput) {
          e.preventDefault();
          onNextStranger();
        }
        return;
      }

      if (
        isConnected &&
        !inspectorOpen &&
        !shortcutsOpen &&
        !ritualsOpen &&
        !privacyVeil &&
        !inOtherInput &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        e.key.length === 1 &&
        document.activeElement !== textareaRef.current
      ) {
        textareaRef.current?.focus();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    canvasOpen,
    inspectorOpen,
    isConnected,
    musicOpen,
    onNextStranger,
    privacyVeil,
    ritualsOpen,
    shareOpen,
    shortcutsOpen,
    triggerNextAction,
  ]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 136)}px`;
  }, [draft]);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || !isConnected) return;
    setDraft("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
    await onSendMessage(trimmed);
    scrollToBottom(true);
    textareaRef.current?.focus();
  };

  const handleComposerChange = (value: string) => {
    const bounded = value.slice(0, MAX_MESSAGE_LENGTH);
    setDraft(bounded);
    onTyping(bounded.trim().length > 0);
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const elapsed = formatElapsed(telemetry.connectedAt, now);
  const atmoLabel = useMemo(
    () =>
      strangerAtmosphere
        ? formatAtmosphere(strangerAtmosphere, locale, (v) => translateVibe(v, t))
        : null,
    [locale, strangerAtmosphere, t],
  );
  const shareSource = useMemo<ShareSource | null>(
    () =>
      timeline.length > 0 ? { kind: "chat", items: timeline, atmosphereLabel: atmoLabel } : null,
    [atmoLabel, timeline],
  );

  const sceneLabel = (scene: AmbientScene) => {
    switch (scene) {
      case "off":
        return t("ritualSceneOff");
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

  const activeAmbientLabel = ambientScene !== "off" ? sceneLabel(ambientScene) : null;
  const studioPromptText =
    CANVAS_PROMPTS[canvasPromptIdx % CANVAS_PROMPTS.length] ?? CANVAS_PROMPTS[0]!;

  return (
    <div
      style={viewportHeight ? { height: `${viewportHeight}px` } : undefined}
      className={`h-dvh flex flex-col bg-paper text-ink overflow-hidden ${
        burningOut ? "animate-burn-out" : "animate-fade-in"
      }`}
    >
      {/* Floating Velvet Hearth Header */}
      <header className="w-full shrink-0 z-20 px-3 sm:px-6 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-4 pb-1">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-1.5 sm:gap-2 vesper-card rounded-full px-3 sm:px-5 py-2 sm:py-2.5">
          {/* Left: Brand & Live Status */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 shrink-0">
            <button
              type="button"
              onClick={handleBurnSmooth}
              title={t("burnHomeTitle")}
              className="flex items-center gap-2 cursor-pointer hover:opacity-85 transition-opacity shrink-0"
            >
              <span className="w-7 h-7 rounded-full bg-wax-soft border border-wax/25 flex items-center justify-center shrink-0">
                <VesperStar className="w-2.5 h-2.5" />
              </span>
              <span className="font-serif text-[20px] sm:text-[21px] leading-none tracking-[-0.02em] text-ink lowercase font-medium">
                vesper
              </span>
            </button>

            <span className="hidden md:block h-3.5 w-px bg-hairline-strong" />

            <div className="hidden sm:flex items-center gap-1.5 min-w-0 whitespace-nowrap">
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  isConnected ? "bg-verdigris vesper-verdigris-glow" : "bg-muted"
                }`}
              />
              <span className="hidden md:inline text-[12px] text-slate tabular-nums">
                {isConnected ? t("connectedElapsed", { elapsed }) : t("sessionEnded")}
              </span>
            </div>
          </div>

          {/* Center: Discreet Archival Verdigris E2E Verification Pill */}
          <button
            type="button"
            onClick={() => setInspectorOpen((prev) => !prev)}
            aria-expanded={inspectorOpen}
            aria-label={t("inspectCryptoAria")}
            dir="ltr"
            className={`flex items-center gap-1 sm:gap-2 px-2 sm:px-3.5 py-1.5 rounded-full border transition-all duration-150 cursor-pointer active:scale-[0.98] whitespace-nowrap shrink-0 ${
              inspectorOpen
                ? "bg-verdigris text-verdigris-ink border-verdigris font-medium"
                : "bg-verdigris-soft border-verdigris/30 hover:border-verdigris/55 text-verdigris"
            }`}
          >
            {verifiedByUser ? (
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Lock className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="hidden lg:inline text-[12px] font-medium">
              {verifiedByUser ? t("verifiedShort") : t("e2eVerifiedShort")} ·
            </span>
            <span className="text-[12px] sm:text-[13px] leading-none tracking-[0.04em] sm:tracking-[0.12em]">
              {fp ? fp.emojis.join(" ") : "····"}
            </span>
            {fp && (
              <span className="hidden sm:inline font-mono text-[11px] tracking-[0.04em] opacity-90">
                · {fp.hex}
              </span>
            )}
          </button>

          {/* Right: Share Keepsake, Veil, Sound, Shortcuts, Next Stranger, 1-Click Theme Toggle */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {timeline.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setInspectorOpen(false);
                  setShortcutsOpen(false);
                  setRitualsOpen(false);
                  setShareOpen(true);
                }}
                aria-label={t("shareScreenshotAria")}
                title={t("shareScreenshotTitle")}
                className="flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full text-wax bg-wax-soft hover:bg-wax hover:text-wax-ink border border-wax/30 transition-colors duration-150 cursor-pointer active:scale-95"
              >
                <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setPrivacyVeil((v) => !v)}
              aria-pressed={privacyVeil}
              aria-label={privacyVeil ? t("privacyVeilDisableAria") : t("privacyVeilEnableAria")}
              title={privacyVeil ? t("privacyVeilRevealTitle") : t("privacyVeilBlurTitle")}
              className={`hidden sm:flex items-center justify-center w-8 h-8 rounded-full transition-colors duration-150 cursor-pointer active:scale-95 ${
                privacyVeil ? "text-wax bg-wax-soft" : "text-slate hover:text-ink hover:bg-tint/70"
              }`}
            >
              {privacyVeil ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onToggleSound}
              aria-pressed={soundEnabled}
              aria-label={soundEnabled ? t("soundMuteAria") : t("soundEnableAria")}
              title={soundEnabled ? t("soundOnTitle") : t("soundMutedTitle")}
              className="hidden sm:flex items-center justify-center w-8 h-8 rounded-full text-slate hover:text-ink hover:bg-tint/70 transition-colors duration-150 cursor-pointer active:scale-95"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setShortcutsOpen((v) => !v)}
              aria-expanded={shortcutsOpen}
              aria-label={t("shortcutsAria")}
              title={t("shortcutsAria")}
              className={`hidden md:flex items-center justify-center w-8 h-8 rounded-full transition-colors duration-150 cursor-pointer active:scale-95 ${
                shortcutsOpen ? "text-ink bg-tint" : "text-slate hover:text-ink hover:bg-tint/70"
              }`}
            >
              <Keyboard className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={triggerNextAction}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-full border transition-all duration-150 active:scale-95 cursor-pointer whitespace-nowrap ${
                confirmNext
                  ? "border-wax bg-wax text-wax-ink"
                  : "border-hairline-strong bg-paper/70 text-ink hover:border-wax/55 hover:text-wax"
              }`}
            >
              <span className="text-[12px] sm:text-[13px] font-medium whitespace-nowrap">
                {confirmNext ? (
                  <>
                    <span className="hidden sm:inline">{t("confirmNextLong")}</span>
                    <span className="sm:hidden">{t("confirmNextShort")}</span>
                  </>
                ) : (
                  <>
                    <span className="hidden sm:inline">{t("nextStranger")}</span>
                    <span className="sm:hidden">{t("nextShort")}</span>
                  </>
                )}
              </span>
              {!confirmNext && (
                <kbd className="hidden xl:inline-flex font-mono text-[10px] text-muted px-1.5 py-0.5 rounded bg-linen-subtle border border-hairline">
                  Esc ×2
                </kbd>
              )}
            </button>

            <ThemeToggle className="hidden sm:flex" />
          </div>
        </div>
      </header>

      {/* Subtle Floating Room Bar (Ambient / Chime / Peer Canvas / Peer Music notifications) */}
      {isConnected &&
        (activeAmbientLabel ||
          (peerCanvasActive && !canvasOpen) ||
          (peerMusicActive && !musicOpen) ||
          chimeFlash) && (
          <div className="shrink-0 z-10 px-3 sm:px-6 pt-1.5 flex flex-wrap items-center justify-center gap-2 animate-fade-in">
            {activeAmbientLabel && (
              <div
                className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border font-mono text-[11px] transition-all ${
                  chimeFlash
                    ? "bg-wax-soft border-wax/50 text-wax"
                    : "bg-linen border-hairline text-ink"
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (!soundEnabled) onToggleSound();
                    else setRitualsOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 hover:text-twilight cursor-pointer"
                >
                  <AudioLines className="w-3.5 h-3.5 text-twilight" />
                  <span>{activeAmbientLabel}</span>
                  {!soundEnabled && <span className="text-muted">· {t("ritualTapUnmute")}</span>}
                </button>
                <span className="w-px h-3 bg-hairline-strong" />
                <button
                  type="button"
                  onClick={() =>
                    void onSendRitual({ op: "chime", note: Math.floor(Math.random() * 5) })
                  }
                  className="inline-flex items-center gap-1 text-verdigris hover:underline cursor-pointer"
                >
                  <Music2 className="w-3 h-3" />
                  <span>{t("ritualChimeShort")}</span>
                </button>
              </div>
            )}

            {!activeAmbientLabel && chimeFlash && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-wax-soft border border-wax/40 font-mono text-[11px] text-wax animate-fade-in">
                <Music2 className="w-3 h-3" />
                <span>{t("ritualChimePulse")}</span>
              </div>
            )}

            {peerCanvasActive && !canvasOpen && (
              <button
                type="button"
                onClick={handleOpenCanvas}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-verdigris-soft border border-verdigris/35 hover:bg-verdigris hover:text-verdigris-ink font-mono text-[11px] text-verdigris transition-colors cursor-pointer"
              >
                <Palette className="w-3.5 h-3.5" />
                <span>{t("ritualJoinCanvas")}</span>
              </button>
            )}

            {peerMusicActive && !musicOpen && (
              <button
                type="button"
                onClick={handleOpenMusic}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-wax-soft border border-wax/40 hover:bg-wax hover:text-wax-ink font-mono text-[11px] text-wax transition-colors cursor-pointer"
              >
                <Music2 className="w-3.5 h-3.5" />
                <span>{t("ritualMusicLoom")}</span>
              </button>
            )}
          </div>
        )}

      {/* Split-Table Workspace: Warm Candlelit Conversation + Velvet Hearth Playtable */}
      <div className="flex-1 min-h-0 max-w-6xl w-full mx-auto flex overflow-hidden vesper-salon-halo">
        {/* Main Conversational Column */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          <main className="relative flex-1 min-h-0 overflow-hidden">
            <div
              ref={viewportRef}
              onScroll={handleScroll}
              className={`h-full overflow-y-auto vesper-scroll px-4 sm:px-6 py-5 sm:py-7 transition-[filter] duration-300 ${
                privacyVeil ? "blur-md select-none pointer-events-none" : ""
              }`}
            >
              <div
                role="log"
                aria-live="polite"
                aria-relevant="additions"
                className="max-w-[680px] mx-auto flex flex-col"
              >
                {/* Quiet Ephemeral Banner */}
                <div className="flex flex-col items-center gap-2 mb-6">
                  <div className="px-4 py-1.5 rounded-full vesper-card text-[12px] text-slate text-center">
                    <span className="hidden sm:inline">{t("bannerFull")}</span>
                    <span className="sm:hidden">{t("bannerShort")}</span>
                  </div>

                  {atmoLabel && (
                    <div className="px-3.5 py-1 rounded-full bg-wax-soft border border-wax/25 text-[11.5px] text-wax">
                      {t("strangerBanner", { atmo: atmoLabel })}
                    </div>
                  )}
                </div>

                {/* Quiet Empty State */}
                {timeline.length === 0 && isConnected && (
                  <div className="my-10 sm:my-14 flex flex-col items-center text-center gap-2.5 animate-fade-in">
                    <p className="font-serif italic text-[24px] text-ink">{t("chatEmptyTitle")}</p>
                    <p className="text-[13.5px] text-slate">{t("chatEmptySub")}</p>

                    <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleDealQuestion("spark")}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-night-inlay text-night-ink border border-white/10 hover:border-wax/60 text-[12.5px] transition-colors cursor-pointer active:scale-95"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-wax" />
                        <span>{t("ritualEmptyQuestion")}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDealDilemma()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-linen border border-hairline-strong hover:border-verdigris/50 text-[12.5px] text-ink transition-colors cursor-pointer active:scale-95"
                      >
                        <EyeOff className="w-3.5 h-3.5 text-verdigris" />
                        <span>{t("ritualBlindReveal")}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleOpenMusic}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-linen border border-hairline-strong hover:border-wax/50 text-[12.5px] text-ink transition-colors cursor-pointer active:scale-95"
                      >
                        <Music2 className="w-3.5 h-3.5 text-wax" />
                        <span>{t("ritualMusicLoom")}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Grouped Messages & Inline First-Class Ritual Artifacts */}
                {timeline.map((item, idx) => {
                  if (item.kind === "question") {
                    return (
                      <QuestionCard
                        key={item.id}
                        item={item}
                        isConnected={isConnected}
                        onDrawAnother={handleDealQuestion}
                      />
                    );
                  }

                  if (item.kind === "dilemma") {
                    return (
                      <BlindRevealCard
                        key={item.id}
                        item={item}
                        isConnected={isConnected}
                        onVote={(id, pick) => void onSendRitual({ op: "dilemma_vote", id, pick })}
                        onNextDilemma={() => handleDealDilemma()}
                      />
                    );
                  }

                  if (item.kind === "story") {
                    return (
                      <StoryCard
                        key={item.id}
                        item={item}
                        isConnected={isConnected}
                        onAddTurn={(id, words) =>
                          void onSendRitual({ op: "story_turn", id, words })
                        }
                        onFinish={(id) => void onSendRitual({ op: "story_end", id })}
                      />
                    );
                  }

                  if (item.kind === "artwork") {
                    return <ArtworkCard key={item.id} item={item} />;
                  }

                  if (item.kind === "music") {
                    return <MusicCard key={item.id} item={item} />;
                  }

                  const prev = timeline[idx - 1];
                  const next = timeline[idx + 1];
                  const isMe = item.sender === "me";
                  const sameAsPrev =
                    prev?.kind === "message" &&
                    prev.sender === item.sender &&
                    item.timestamp - prev.timestamp < 90_000;
                  const sameAsNext =
                    next?.kind === "message" &&
                    next.sender === item.sender &&
                    next.timestamp - item.timestamp < 90_000;

                  const bubbleRounding = isMe
                    ? `${sameAsPrev ? "rounded-se-md" : "rounded-se-2xl"} ${sameAsNext ? "rounded-ee-md" : "rounded-ee-sm"} rounded-s-2xl`
                    : `${sameAsPrev ? "rounded-ss-md" : "rounded-ss-2xl"} ${sameAsNext ? "rounded-es-md" : "rounded-es-sm"} rounded-e-2xl`;

                  return (
                    <div
                      key={item.id}
                      className={`flex flex-col max-w-[85%] sm:max-w-[78%] min-w-0 animate-msg-in ${
                        isMe ? "self-end items-end" : "self-start items-start"
                      } ${sameAsPrev ? "mt-1" : idx === 0 ? "mt-0" : "mt-5"}`}
                    >
                      <div
                        dir="auto"
                        className={`max-w-full px-4 sm:px-5 py-3 sm:py-3.5 text-[15px] sm:text-[16px] leading-[1.6] text-ink whitespace-pre-wrap break-words [overflow-wrap:anywhere] ${bubbleRounding} ${
                          isMe ? "bg-tint border border-wax/25" : "vesper-card"
                        }`}
                      >
                        {item.text}
                      </div>

                      {!sameAsNext && (
                        <div className="flex items-center gap-1.5 mt-1.5 px-1">
                          <span className="font-mono text-[11px] text-muted tabular-nums">
                            {formatTime(item.timestamp, locale)}
                          </span>
                          {isMe &&
                            (item.delivered ? (
                              <CheckCheck
                                className="w-3.5 h-3.5 text-verdigris"
                                aria-label={t("deliveredAria")}
                              />
                            ) : (
                              <Check
                                className="w-3.5 h-3.5 text-muted"
                                aria-label={t("sentAria")}
                              />
                            ))}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Breathing Typing Indicator */}
                {strangerTyping && isConnected && (
                  <div className="flex items-center gap-2.5 mt-5 px-1.5 py-1 text-slate animate-fade-in">
                    <div className="flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-wax animate-dot-1" />
                      <span className="w-1.5 h-1.5 rounded-full bg-wax animate-dot-2" />
                      <span className="w-1.5 h-1.5 rounded-full bg-wax animate-dot-3" />
                    </div>
                    <span className="text-[13px] italic text-slate">{t("strangerTyping")}</span>
                  </div>
                )}

                {/* Dignified Disconnect Notice */}
                {!isConnected && (
                  <div className="mt-8 mb-4 flex flex-col items-center gap-3 animate-fade-in">
                    <div className="px-4 py-2 rounded-full bg-linen border border-hairline font-mono text-[11px] text-slate text-center">
                      {t(statusNote ?? "defaultDisconnectNote")}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Privacy Veil Overlay */}
            {privacyVeil && (
              <div className="absolute inset-0 z-20 flex items-center justify-center p-6 animate-fade-in">
                <button
                  type="button"
                  onClick={() => setPrivacyVeil(false)}
                  className="flex items-center gap-2.5 px-5 py-2.5 rounded-full vesper-modal hover:border-wax/50 text-[13px] text-ink cursor-pointer transition-colors"
                >
                  <EyeOff className="w-4 h-4 text-wax shrink-0" />
                  <span>{t("privacyVeilActive")}</span>
                </button>
              </div>
            )}

            {/* Jump to latest pill */}
            {showJumpDown && !privacyVeil && (
              <button
                type="button"
                onClick={() => scrollToBottom(true)}
                className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full vesper-modal text-[12px] text-ink hover:border-wax/50 transition-colors cursor-pointer animate-fade-in"
              >
                <ArrowDown className="w-3.5 h-3.5 text-wax" />
                <span>{t("latestMessages")}</span>
              </button>
            )}
          </main>

          {/* Bottom Floating Composer or Disconnected Action Bar */}
          <footer className="w-full shrink-0 px-3 sm:px-6 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-5 pt-2 z-20">
            {isConnected ? (
              <div className="relative max-w-[680px] mx-auto">
                <RitualsTray
                  open={ritualsOpen}
                  ambientScene={ambientScene}
                  peerCanvasActive={peerCanvasActive}
                  peerMusicActive={peerMusicActive}
                  onClose={() => setRitualsOpen(false)}
                  onDealQuestion={handleDealQuestion}
                  onDealDilemma={handleDealDilemma}
                  onStartStory={handleStartStory}
                  onOpenCanvas={handleOpenCanvas}
                  onOpenMusic={handleOpenMusic}
                  onSelectAmbient={(scene) => void onSendRitual({ op: "ambient", scene })}
                  onSendChime={(note) => void onSendRitual({ op: "chime", note })}
                />

                <form
                  onSubmit={handleSubmit}
                  className="flex items-end gap-2 sm:gap-3 vesper-card focus-within:border-wax/60 rounded-[28px] ps-2 pe-2 sm:pe-2.5 py-2 transition-colors duration-200"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setInspectorOpen(false);
                      setShortcutsOpen(false);
                      setRitualsOpen((v) => !v);
                    }}
                    aria-expanded={ritualsOpen}
                    aria-label={`Play — ${t("ritualsOpenAria")}`}
                    title={t("ritualsOpenAria")}
                    className={`relative h-10 sm:h-9 px-3 sm:px-3.5 rounded-full border flex items-center justify-center gap-1.5 text-[12.5px] font-medium transition-all duration-150 active:scale-95 shrink-0 cursor-pointer ${
                      ritualsOpen
                        ? "bg-wax border-wax text-wax-ink"
                        : "bg-wax-soft border-wax/30 text-wax hover:bg-wax hover:text-wax-ink"
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden sm:inline">Play</span>
                    {((peerCanvasActive && !canvasOpen) || (peerMusicActive && !musicOpen)) && (
                      <span className="absolute -top-0.5 -end-0.5 w-2.5 h-2.5 rounded-full bg-verdigris ring-2 ring-linen" />
                    )}
                  </button>

                  <textarea
                    ref={textareaRef}
                    rows={1}
                    value={draft}
                    onChange={(e) => handleComposerChange(e.target.value)}
                    onKeyDown={handleComposerKeyDown}
                    placeholder={t("composerPlaceholder")}
                    aria-label={t("composerAria")}
                    dir="auto"
                    enterKeyHint="send"
                    autoComplete="off"
                    spellCheck
                    className="flex-1 min-w-0 bg-transparent border-none outline-none resize-none text-[16px] leading-[1.5] text-ink placeholder:text-muted py-1.5 max-h-[136px] vesper-scroll"
                  />

                  {draft.length > 1600 && (
                    <span className="font-mono text-[10px] text-slate pb-2.5 tabular-nums shrink-0">
                      {MAX_MESSAGE_LENGTH - draft.length}
                    </span>
                  )}

                  <button
                    type="submit"
                    disabled={draft.trim().length === 0}
                    aria-label={t("sendAria")}
                    className="w-10 h-10 sm:w-9 sm:h-9 rounded-full bg-wax text-wax-ink hover:bg-wax-hover disabled:bg-linen-subtle disabled:text-muted flex items-center justify-center transition-all duration-150 active:scale-95 shrink-0 cursor-pointer disabled:cursor-default"
                  >
                    <ArrowUp className="w-4 h-4 stroke-[2.25]" />
                  </button>
                </form>
              </div>
            ) : (
              <div className="max-w-[680px] mx-auto flex flex-col sm:flex-row sm:flex-wrap items-center justify-center gap-2.5 sm:gap-3">
                <button
                  type="button"
                  onClick={onNextStranger}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-3 px-6 sm:ps-6 sm:pe-4 py-3 rounded-full bg-wax text-wax-ink hover:bg-wax-hover text-[14px] font-medium transition-all duration-150 active:scale-95 cursor-pointer"
                >
                  <span>{t("meetAnotherStranger")}</span>
                  <kbd className="hidden sm:inline-flex px-1.5 py-0.5 rounded bg-black/15 font-mono text-[11px] text-wax-ink/90">
                    Enter
                  </kbd>
                </button>

                {timeline.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShareOpen(true)}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full border border-wax/40 bg-wax-soft hover:bg-wax hover:text-wax-ink text-[14px] text-wax transition-all duration-150 active:scale-95 cursor-pointer"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>{t("shareScreenshotTitle")}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleBurnSmooth}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full border border-hairline-strong hover:border-wax/50 hover:text-wax text-[14px] text-slate transition-all duration-150 active:scale-95 cursor-pointer"
                >
                  <Flame className="w-4 h-4" />
                  <span>{t("burnAndReturn")}</span>
                </button>
              </div>
            )}
          </footer>
        </div>

        {/* Permanent Desktop Velvet Hearth "Playtable" Dock */}
        {isDesktop && isConnected && (
          <section
            aria-label="Table Studio"
            inert={ritualsOpen || undefined}
            className={`flex w-[348px] xl:w-[376px] shrink-0 ps-3 pe-5 py-4 flex-col overflow-y-auto vesper-scroll transition-[filter] duration-300 ${
              privacyVeil ? "blur-md select-none pointer-events-none" : ""
            }`}
          >
            <div className="rounded-3xl vesper-card p-5 flex flex-col gap-5">
              {/* Playtable Header */}
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-serif text-[21px] leading-tight text-ink">Playtable</h2>
                  <p className="text-[11.5px] text-slate">Shared toys · Live on both screens</p>
                </div>
                <span className="w-2.5 h-2.5 rounded-full bg-wax vesper-wax-glow shrink-0" />
              </div>

              {/* Music Loom Tactile Mini-Card (reflects live shared cells in real time) */}
              <div className="rounded-2xl bg-paper/55 border border-hairline p-3.5 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink">
                    <Music2 className="w-3.5 h-3.5 text-wax" />
                    <span>{t("ritualMusicLoom")}</span>
                  </span>
                  <span className="text-[11px] text-slate tabular-nums">
                    {musicPattern.cells.length > 0
                      ? `${musicPattern.cells.length} notes · live`
                      : "make a beat"}
                  </span>
                </div>

                {/* Live 6-segment activity strip on dark inlay so amber/mint pebbles pop across all 4 themes */}
                <div
                  className="grid grid-cols-6 gap-1.5 rounded-xl bg-night-inlay p-1.5 border border-white/10"
                  aria-hidden="true"
                >
                  {[0, 1, 2, 3, 4, 5].map((bucket) => {
                    const hasCells = musicPattern.cells.length > 0;
                    const bucketCells = musicPattern.cells.filter(
                      (c) => Math.floor((c.col / 16) * 6) === bucket,
                    );
                    const hasPeer = bucketCells.some((c) => c.by === "stranger");
                    const hasMe = bucketCells.some((c) => c.by === "me");
                    const lit = hasCells
                      ? hasPeer
                        ? "bg-[#5EEAD4] shadow-[0_0_10px_rgba(94,234,212,0.45)]"
                        : hasMe
                          ? "bg-[#F5B769] shadow-[0_0_10px_rgba(245,183,105,0.45)]"
                          : "bg-white/[0.08]"
                      : bucket === 0 || bucket === 4
                        ? "bg-[#F5B769]/40"
                        : bucket === 2 || bucket === 5
                          ? "bg-[#5EEAD4]/40"
                          : "bg-white/[0.08]";
                    return (
                      <span
                        key={bucket}
                        className={`h-6 rounded-lg transition-all duration-200 ${lit}`}
                      />
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={handleOpenMusic}
                  className="w-full py-2 px-3 rounded-full bg-wax-soft hover:bg-wax text-wax hover:text-wax-ink border border-wax/35 text-[12px] font-medium transition-colors cursor-pointer active:scale-[0.98]"
                >
                  {peerMusicActive ? "● Join Duet" : "Open Duet"}
                </button>
              </div>

              {/* Live Starlight Canvas Portal */}
              <div className="rounded-2xl bg-paper/55 border border-hairline p-3.5 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink">
                    <Palette className="w-3.5 h-3.5 text-verdigris" />
                    <span>{t("ritualSharedCanvas")}</span>
                  </span>
                  <span className="text-[11px] text-verdigris shrink-0">
                    {peerCanvasActive ? "● live" : "draw together"}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleOpenCanvas}
                  aria-label={`${t("ritualSharedCanvas")} — ${studioPromptText}`}
                  className="group text-start flex flex-col gap-2 rounded-xl cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-wax/45"
                >
                  <StudioCanvasMirror strokes={canvasStrokes} remoteCursor={remoteCursor} />
                  <span className="w-full py-1.5 rounded-full bg-paper/70 border border-hairline group-hover:border-wax/45 text-center text-[12px] text-slate group-hover:text-ink transition-colors">
                    Open Canvas
                  </span>
                </button>
              </div>

              {/* Conversation Prompts */}
              <div className="flex flex-col gap-2">
                <span className="text-[11.5px] font-medium text-slate">Conversation toys</span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleDealQuestion("deeper")}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-paper/65 border border-hairline hover:border-wax/50 text-[12px] text-ink transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3 text-wax" />
                    <span>{t("ritualEmptyQuestion")}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDealDilemma()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-twilight-soft border border-twilight/30 hover:border-twilight text-[12px] text-ink transition-colors cursor-pointer"
                  >
                    <EyeOff className="w-3 h-3 text-twilight" />
                    <span>{t("ritualBlindReveal")}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleStartStory}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-paper/65 border border-hairline hover:border-verdigris/50 text-[12px] text-ink transition-colors cursor-pointer"
                  >
                    <BookOpen className="w-3 h-3 text-verdigris" />
                    <span>{t("ritualThreeWordStory")}</span>
                  </button>
                </div>
              </div>

              {/* Room Sound & Glowing Chime Pebbles */}
              <div className="rounded-2xl bg-paper/55 border border-hairline p-3.5 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink">
                    <span className="w-1.5 h-1.5 rounded-full bg-wax" />
                    <span>{t("ritualAmbientRoom")}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const idx = AMBIENT_SCENES.indexOf(ambientScene);
                      const next = AMBIENT_SCENES[(idx + 1) % AMBIENT_SCENES.length] ?? "off";
                      void onSendRitual({ op: "ambient", scene: next });
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] border transition-colors cursor-pointer ${
                      ambientScene !== "off"
                        ? "bg-verdigris-soft text-verdigris border-verdigris/40 font-medium"
                        : "bg-paper/60 border-hairline text-slate hover:text-ink"
                    }`}
                  >
                    <AudioLines className="w-3 h-3" />
                    <span>{sceneLabel(ambientScene)}</span>
                  </button>
                </div>

                <div className="grid grid-cols-5 gap-1.5" dir="ltr">
                  {CHIME_KEYS.map((label, idx) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => void onSendRitual({ op: "chime", note: idx })}
                      className={`h-8 rounded-full border text-[11px] font-medium transition-all active:scale-90 cursor-pointer ${
                        idx % 2 === 0
                          ? "bg-wax-soft border-wax/30 text-wax hover:border-wax"
                          : "bg-verdigris-soft border-verdigris/30 text-verdigris hover:border-verdigris"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* Cryptographic Inspector */}
      <CryptoInspector
        open={inspectorOpen}
        telemetry={telemetry}
        strangerAtmosphere={strangerAtmosphere}
        verifiedByUser={verifiedByUser}
        privacyVeil={privacyVeil}
        soundEnabled={soundEnabled}
        elapsed={elapsed}
        onToggleVerified={onToggleVerified}
        onTogglePrivacyVeil={() => setPrivacyVeil((v) => !v)}
        onToggleSound={onToggleSound}
        onBurn={handleBurnSmooth}
        onClose={() => setInspectorOpen(false)}
      />

      {/* Keepsake Share Modal */}
      <ShareModal open={shareOpen} source={shareSource} onClose={() => setShareOpen(false)} />

      {/* Shared Starlight Canvas Modal */}
      <SharedCanvasSheet
        open={canvasOpen}
        isConnected={isConnected}
        strokes={canvasStrokes}
        promptIdx={canvasPromptIdx}
        remoteCursor={remoteCursor}
        onSendRitual={onSendRitual}
        onClose={() => setCanvasOpen(false)}
      />

      {/* Shared Nocturnal Music Loom Modal */}
      <MusicLoomSheet
        open={musicOpen}
        isConnected={isConnected}
        pattern={musicPattern}
        onSendRitual={onSendRitual}
        onClose={() => setMusicOpen(false)}
      />

      {/* Keyboard Shortcuts Popover */}
      {shortcutsOpen && (
        <>
          <div
            className="fixed inset-0 z-30"
            onClick={() => setShortcutsOpen(false)}
            aria-hidden="true"
          />
          <aside
            role="dialog"
            aria-label={t("shortcutsAria")}
            className="fixed z-40 end-6 top-[76px] w-64 rounded-2xl vesper-modal p-4 flex flex-col gap-2.5 animate-panel-in"
          >
            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
              {t("shortcutsHeading")}
            </span>
            {[
              [t("shortcutSend"), "Enter"],
              [t("shortcutNewline"), "Shift + Enter"],
              [t("shortcutNext"), "Esc ×2"],
              [t("shortcutClose"), "Esc"],
            ].map(([label, keys]) => (
              <div key={label} className="flex items-center justify-between text-[12px]">
                <span className="text-ink/85">{label}</span>
                <kbd
                  dir="ltr"
                  className="px-1.5 py-0.5 rounded bg-linen-subtle border border-hairline font-mono text-[10px] text-slate"
                >
                  {keys}
                </kbd>
              </div>
            ))}
          </aside>
        </>
      )}
    </div>
  );
}
