import {
  AudioLines,
  CheckCircle2,
  Circle,
  EyeOff,
  Feather,
  Flame,
  Loader2,
  Lock,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { soundscape } from "../audio/soundscape";
import { useI18n } from "../i18n";
import type { TranslationKey } from "../i18n/en";
import { translateCoarseAge, translateVibe } from "../i18n/helpers";
import { formatAtmosphere, type StrangerAtmosphere, sanitizeAtmosphere } from "../p2p/atmosphere";
import type { SessionPhase } from "../p2p/protocol";
import { renderNocturnalCanvas } from "../rituals/canvasEngine";
import { pickNextItem, QUESTION_DECK } from "../rituals/decks";
import {
  type AmbientScene,
  type CanvasStroke,
  CHIME_KEYS,
  type RitualPreset,
} from "../rituals/types";
import type { AsyncSketchStroke, NoteAmbientScene, NoteRitualPayload } from "./NotesView";
import { MusicCard } from "./RitualCards";
import { TopBar } from "./TopBar";

interface SearchingViewProps {
  phase: SessionPhase;
  matchingCount: number;
  notesWaiting: boolean;
  excludeNoteIds: string[];
  poolReachable: boolean;
  soundEnabled: boolean;
  statusNote: TranslationKey | null;
  pendingRitual: RitualPreset | null;
  modalOpen: boolean;
  onToggleSound: () => void;
  onOpenSecurity: () => void;
  onSelectPendingRitual: (preset: RitualPreset) => void;
  onClearPendingRitual: () => void;
  onLeaveMessage: () => void;
  onCancel: () => void;
}

type StepState = "done" | "active" | "pending";

function StepRow({ label, state }: { label: string; state: StepState }) {
  return (
    <div className="flex items-center gap-3 w-full">
      {state === "done" && <CheckCircle2 className="w-[17px] h-[17px] text-verdigris shrink-0" />}
      {state === "active" && (
        <Loader2 className="w-[17px] h-[17px] text-wax animate-spin shrink-0" />
      )}
      {state === "pending" && <Circle className="w-[17px] h-[17px] text-muted/50 shrink-0" />}

      <span
        className={`text-[13.5px] transition-colors duration-300 ${
          state === "done"
            ? "text-verdigris"
            : state === "active"
              ? "text-ink font-medium"
              : "text-muted"
        }`}
      >
        {label}
      </span>
    </div>
  );
}

interface BridgeNote {
  text: string;
  coarseAge: string;
  atmosphere: StrangerAtmosphere | null;
  ritual: NoteRitualPayload | null;
  ambient: NoteAmbientScene | null;
}

function BridgeSketchPreview({ strokes }: { strokes: AsyncSketchStroke[] }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const mapped: CanvasStroke[] = strokes.map((s, i) => ({
      id: `bs-${i}`,
      sender: "stranger",
      color: s.color,
      tool: s.tool ?? "glow",
      size: s.size ?? "m",
      sym: s.sym ?? 1,
      points: s.points,
    }));
    renderNocturnalCanvas(ctx, 640, 380, mapped, { baseLineWidth: 3.6 });
  }, [strokes]);

  return (
    <canvas
      ref={ref}
      width={640}
      height={380}
      className="w-full h-auto rounded-xl border border-white/10 bg-night-inlay block"
    />
  );
}

export function SearchingView({
  phase,
  notesWaiting,
  excludeNoteIds,
  matchingCount,
  poolReachable,
  soundEnabled,
  statusNote,
  pendingRitual,
  modalOpen,
  onToggleSound,
  onOpenSecurity,
  onSelectPendingRitual,
  onClearPendingRitual,
  onLeaveMessage,
  onCancel,
}: SearchingViewProps) {
  const { locale, meta, t } = useI18n();
  const [bridgeNote, setBridgeNote] = useState<BridgeNote | null>(null);
  const [bridgeDilemmaPick, setBridgeDilemmaPick] = useState<"A" | "B" | null>(null);
  const [bridgeEmpty, setBridgeEmpty] = useState(false);
  const [bridgeError, setBridgeError] = useState<string | null>(null);
  const [drawingNote, setDrawingNote] = useState(false);
  const [previewQuestion, setPreviewQuestion] = useState<string>(() =>
    pickNextItem(QUESTION_DECK.midnight),
  );
  const [waitAmbient, setWaitAmbient] = useState<AmbientScene>("off");

  useEffect(() => {
    soundscape.setScene(waitAmbient, soundEnabled);
    return () => {
      soundscape.stop();
    };
  }, [waitAmbient, soundEnabled]);

  const pendingRitualLabel =
    pendingRitual === "question"
      ? t("ritualQuestionDeck")
      : pendingRitual === "dilemma"
        ? t("ritualBlindReveal")
        : pendingRitual === "story"
          ? t("ritualThreeWordStory")
          : pendingRitual === "canvas"
            ? t("ritualSharedCanvas")
            : pendingRitual === "music"
              ? t("ritualMusicLoom")
              : pendingRitual === "ambient"
                ? t("ritualAmbientRoom")
                : null;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (modalOpen) return;
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen, onCancel]);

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

  // Live <-> Async bridge: unwrap a burn-on-read note (plain or ritual) while staying in the queue
  const handleDrawWhileWaiting = async () => {
    if (drawingNote) return;
    setDrawingNote(true);
    setBridgeEmpty(false);
    setBridgeError(null);
    setBridgeDilemmaPick(null);
    try {
      const res = await fetch("/api/notes/draw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ excludeIds: excludeNoteIds, lang: locale }),
      });
      const data = (await res.json()) as {
        note?: {
          text: string;
          atmosphere: unknown;
          ritual?: unknown;
          ambient?: unknown;
          coarseAge: string;
        } | null;
        error?: string;
      };
      if (!res.ok) {
        setBridgeError(data.error ?? t("notesErrorDraw"));
        return;
      }
      if (data.note && typeof data.note.text === "string") {
        const amb =
          data.note.ambient === "rain" ||
          data.note.ambient === "ember" ||
          data.note.ambient === "space" ||
          data.note.ambient === "cafe"
            ? data.note.ambient
            : null;
        setBridgeNote({
          text: data.note.text,
          coarseAge: data.note.coarseAge,
          atmosphere: sanitizeAtmosphere(data.note.atmosphere),
          ritual: (data.note.ritual as NoteRitualPayload | null | undefined) ?? null,
          ambient: amb,
        });
      } else {
        setBridgeNote(null);
        setBridgeEmpty(true);
      }
    } catch {
      setBridgeError(t("notesErrorNetwork"));
    } finally {
      setDrawingNote(false);
    }
  };

  const step1: StepState = phase === "waiting" ? "active" : "done";
  const step2: StepState =
    phase === "waiting" ? "pending" : phase === "connecting" ? "active" : "done";
  const step3: StepState = phase === "handshaking" ? "active" : "pending";

  const headline =
    phase === "handshaking"
      ? t("searchingHeadlineHandshaking")
      : phase === "connecting"
        ? t("searchingHeadlineConnecting")
        : t("searchingHeadlineWaiting");

  const bridgeAtmo = bridgeNote?.atmosphere
    ? formatAtmosphere(bridgeNote.atmosphere, locale, (v) => translateVibe(v, t))
    : null;

  return (
    <div className="min-h-dvh flex flex-col justify-between bg-paper text-ink animate-fade-in">
      <TopBar
        matchingCount={matchingCount}
        poolReachable={poolReachable}
        soundEnabled={soundEnabled}
        onToggleSound={onToggleSound}
        onOpenSecurity={onOpenSecurity}
        onLogoClick={onCancel}
      />

      <main className="flex-1 flex items-center px-4 sm:px-6 py-8 sm:py-12 vesper-salon-halo">
        <div className="w-full max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left Column: Warm Lantern Pairing Beacon */}
          <div className="lg:col-span-5 flex flex-col items-center lg:items-start text-center lg:text-start">
            <div
              aria-hidden="true"
              className="relative w-32 h-32 flex items-center justify-center mb-6"
            >
              <div className="absolute inset-0 rounded-full border border-hairline" />
              <div className="absolute inset-4 rounded-full border border-wax/25" />
              <div className="absolute inset-8 rounded-full border border-verdigris/25" />

              <div className="absolute inset-2 rounded-full border border-wax/35 animate-ripple-1" />
              <div className="absolute inset-2 rounded-full border border-verdigris/30 animate-ripple-2" />
              <div className="absolute inset-2 rounded-full border border-twilight/25 animate-ripple-3" />

              {/* Orbiting warm firefly dots */}
              <span className="absolute top-2 right-5 w-2 h-2 rounded-full bg-wax vesper-wax-glow" />
              <span className="absolute bottom-3 left-5 w-2 h-2 rounded-full bg-verdigris vesper-verdigris-glow" />

              <div className="relative w-12 h-12 rounded-full bg-wax-soft border border-wax/35 flex items-center justify-center animate-ember">
                <Sparkles className="w-5 h-5 text-wax" />
              </div>
            </div>

            <h1 className="font-serif text-[34px] sm:text-[40px] leading-[1.12] tracking-[-0.02em] font-normal text-ink mb-3">
              {headline}
            </h1>

            <p className="text-[14.5px] leading-[1.6] text-slate max-w-sm mb-6">
              Take a slow breath. We&apos;re gently pairing you with one other quiet soul for a
              private, unhurried room.
            </p>

            <div className="w-full max-w-[340px] flex flex-col items-start gap-3 mb-6 text-start">
              <StepRow
                label={
                  phase === "waiting" ? t("searchingStep1Waiting") : t("searchingStep1Matched")
                }
                state={step1}
              />
              <StepRow label={t("searchingStep2")} state={step2} />
              <StepRow label={t("searchingStep3")} state={step3} />
            </div>

            {pendingRitualLabel && (
              <div className="mb-4 inline-flex items-center gap-2 ps-3.5 pe-2 py-1.5 rounded-full bg-wax-soft border border-wax/30 text-[12px] text-wax">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>{t("searchingWithRitual", { ritual: pendingRitualLabel })}</span>
                <button
                  type="button"
                  onClick={onClearPendingRitual}
                  aria-label={t("cancelButton")}
                  className="w-5 h-5 rounded-full hover:bg-wax/15 flex items-center justify-center text-wax cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}

            {phase === "waiting" && (
              <p className="text-[12px] text-muted mb-5 max-w-sm">
                {t("searchingLangPref", { lang: meta.name })}
              </p>
            )}

            {statusNote && <p className="text-[12px] text-slate mb-5 max-w-sm">{t(statusNote)}</p>}

            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2.5">
              {phase === "waiting" && (
                <button
                  type="button"
                  onClick={onLeaveMessage}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-wax hover:bg-wax-hover text-wax-ink text-[14px] font-medium transition-all duration-200 active:scale-95 cursor-pointer vesper-amber-cta"
                >
                  <Feather className="w-4 h-4 shrink-0" />
                  <span>{t("ctaLeaveMessage")}</span>
                </button>
              )}

              <button
                type="button"
                onClick={onCancel}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-full vesper-card hover:border-wax/45 text-slate hover:text-ink transition-all duration-200 active:scale-95 cursor-pointer"
              >
                <span className="text-[14px]">{t("cancelButton")}</span>
                <kbd className="px-1.5 py-0.5 rounded bg-paper/60 text-muted font-mono text-[11px] border border-hairline">
                  Esc
                </kbd>
              </button>
            </div>
          </div>

          {/* Right Column: Cozy Companion Card (Passing Bottle + Warm-up Pebbles) */}
          <section className="lg:col-span-7 rounded-3xl vesper-card p-5 sm:p-7 flex flex-col gap-6">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-hairline">
              <h2 className="font-serif text-[23px] leading-tight text-ink">While you wait</h2>
              <span className="px-2.5 py-0.5 rounded-full bg-wax-soft border border-wax/25 text-[11px] font-medium text-wax">
                {t("deadDropTag")}
              </span>
            </div>

            {bridgeNote ? (
              <div className="rounded-xl vesper-envelope-card p-5 flex flex-col gap-4 animate-panel-in">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-wax">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{t("notesFromStranger")}</span>
                  </span>
                  <span className="font-mono text-[11px] text-muted">
                    {translateCoarseAge(bridgeNote.coarseAge, t)}
                  </span>
                </div>

                {/* Plain Letter */}
                {!bridgeNote.ritual && (
                  <blockquote
                    dir="auto"
                    className="font-serif text-[20px] leading-[1.45] text-ink whitespace-pre-wrap break-words"
                  >
                    &ldquo;{bridgeNote.text}&rdquo;
                  </blockquote>
                )}

                {/* Question + Answer */}
                {bridgeNote.ritual?.kind === "question" && (
                  <div className="flex flex-col gap-3">
                    <p dir="auto" className="font-serif italic text-[17px] text-slate">
                      {bridgeNote.ritual.prompt}
                    </p>
                    <blockquote
                      dir="auto"
                      className="font-serif text-[20px] leading-[1.45] text-ink whitespace-pre-wrap break-words"
                    >
                      &ldquo;{bridgeNote.text}&rdquo;
                    </blockquote>
                  </div>
                )}

                {/* Interactive Blind Reveal Dilemma */}
                {bridgeNote.ritual?.kind === "dilemma" && (
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-verdigris">
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>{t("ritualBlindReveal")}</span>
                      </span>
                      {bridgeDilemmaPick ? (
                        <span
                          className={`px-2.5 py-0.5 rounded-full border font-mono text-[10.5px] ${
                            bridgeDilemmaPick === bridgeNote.ritual.authorPick
                              ? "bg-verdigris-soft border-verdigris/35 text-verdigris"
                              : "bg-wax-soft border-wax/35 text-wax"
                          }`}
                        >
                          {bridgeDilemmaPick === bridgeNote.ritual.authorPick
                            ? t("ritualSameWavelength")
                            : t("ritualDifferentWorlds")}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-verdigris-soft border border-verdigris/30 font-mono text-[10.5px] text-verdigris">
                          <Lock className="w-3 h-3" />
                          <span>{t("ritualPeerLocked")}</span>
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {(
                        [
                          ["A", bridgeNote.ritual.optionA],
                          ["B", bridgeNote.ritual.optionB],
                        ] as const
                      ).map(([key, label]) => {
                        const myChoice = bridgeDilemmaPick === key;
                        const peerChoice =
                          bridgeDilemmaPick !== null &&
                          bridgeNote.ritual?.kind === "dilemma" &&
                          bridgeNote.ritual.authorPick === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            disabled={bridgeDilemmaPick !== null}
                            onClick={() => setBridgeDilemmaPick(key)}
                            className={`text-start rounded-xl p-3 border transition-all flex flex-col gap-1.5 ${
                              myChoice && peerChoice
                                ? "bg-verdigris-soft border-verdigris/45 text-ink"
                                : myChoice
                                  ? "bg-wax-soft border-wax/45 text-ink"
                                  : peerChoice
                                    ? "bg-tint border-twilight/30 text-ink"
                                    : "bg-paper border-hairline-strong hover:border-wax/50 text-ink cursor-pointer"
                            }`}
                          >
                            <span dir="auto" className="text-[13.5px] font-medium">
                              {label}
                            </span>
                            {(myChoice || peerChoice) && (
                              <div className="flex items-center gap-1.5">
                                {myChoice && (
                                  <span className="px-2 py-0.5 rounded-full bg-ink text-paper font-mono text-[9.5px]">
                                    {t("shareCardYou")}
                                  </span>
                                )}
                                {peerChoice && (
                                  <span className="px-2 py-0.5 rounded-full bg-wax text-wax-ink font-mono text-[9.5px]">
                                    {t("shareCardStranger")}
                                  </span>
                                )}
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 3-Word Story */}
                {bridgeNote.ritual?.kind === "story" && (
                  <p dir="auto" className="font-serif text-[20px] leading-[1.48]">
                    {bridgeNote.ritual.segments.map((seg, idx) => (
                      <span
                        key={`${idx}-${seg}`}
                        className={
                          idx === 0 ? "italic text-slate" : idx % 2 === 1 ? "text-ink" : "text-wax"
                        }
                      >
                        {idx > 0 ? " " : ""}
                        {seg}
                      </span>
                    ))}
                  </p>
                )}

                {/* Starlight Sketch */}
                {bridgeNote.ritual?.kind === "sketch" && (
                  <div className="flex flex-col gap-2.5">
                    <span className="font-mono text-[11px] text-wax">
                      {bridgeNote.ritual.prompt}
                    </span>
                    <BridgeSketchPreview strokes={bridgeNote.ritual.strokes} />
                  </div>
                )}

                {/* Music Loom Melody */}
                {bridgeNote.ritual?.kind === "music" && (
                  <MusicCard
                    item={{
                      kind: "music",
                      id: "bridge-music",
                      title: bridgeNote.ritual.title,
                      scale: bridgeNote.ritual.scale,
                      voice: bridgeNote.ritual.voice,
                      bpm: bridgeNote.ritual.bpm,
                      cells: bridgeNote.ritual.cells.map(([row, col]) => ({
                        row,
                        col,
                        by: "stranger",
                      })),
                      by: "stranger",
                      timestamp: Date.now(),
                    }}
                  />
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-hairline">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[10.5px] text-verdigris">
                      {t("notesBurnedNotice")}
                    </span>
                    {bridgeAtmo && (
                      <span className="font-mono text-[10.5px] text-slate">· {bridgeAtmo}</span>
                    )}
                    {bridgeNote.ambient && (
                      <button
                        type="button"
                        onClick={() =>
                          setWaitAmbient((cur) =>
                            cur === bridgeNote.ambient ? "off" : bridgeNote.ambient!,
                          )
                        }
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-mono text-[10.5px] cursor-pointer ${
                          waitAmbient === bridgeNote.ambient
                            ? "bg-twilight border-twilight text-twilight-ink font-medium"
                            : "bg-linen border-hairline-strong text-ink hover:border-twilight"
                        }`}
                      >
                        <AudioLines className="w-3 h-3" />
                        <span>{sceneLabel(bridgeNote.ambient)}</span>
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setBridgeNote(null);
                      setBridgeDilemmaPick(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-hairline hover:border-wax/50 font-mono text-[11px] text-slate hover:text-wax cursor-pointer"
                  >
                    <Flame className="w-3 h-3" />
                    <span>{t("notesBurnFromScreen")}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-paper/50 border border-hairline p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex flex-col gap-1.5">
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-wax">
                    <span className="w-1.5 h-1.5 rounded-full bg-wax" />
                    <span>{notesWaiting ? t("notesWaitingTitle") : t("notesBadgeShort")}</span>
                  </span>
                  <p className="font-serif text-[21px] leading-snug text-ink">
                    {bridgeEmpty ? t("notesQuietTitle") : t("notesPlaceholderTitle")}
                  </p>
                  <p className="text-[13px] leading-relaxed text-slate max-w-md">
                    {bridgeError ?? (bridgeEmpty ? t("notesEmptyVault") : t("notesSubtitle"))}
                  </p>
                </div>

                <div className="shrink-0 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={drawingNote}
                    onClick={() => void handleDrawWhileWaiting()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-wax-soft border border-wax/40 hover:bg-wax hover:text-wax-ink text-wax text-[13px] font-medium transition-all cursor-pointer disabled:opacity-50"
                  >
                    <Feather className="w-3.5 h-3.5" />
                    <span>{t("notesReadStranger")}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Warm up the room: Glowing Chime Pebbles + Cozy Sounds + Midnight Card */}
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <span className="text-[13.5px] font-medium text-ink">Warm up the room</span>
                <span className="text-[11.5px] text-muted">Tap a chime pebble</span>
              </div>

              <div className="grid grid-cols-5 gap-2" dir="ltr">
                {CHIME_KEYS.map((label, idx) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      if (soundEnabled) soundscape.playChime(idx);
                    }}
                    className={`h-11 rounded-2xl border flex items-center justify-center gap-1.5 text-[12px] font-medium transition-all active:scale-95 cursor-pointer ${
                      idx % 2 === 0
                        ? "bg-wax-soft border-wax/30 text-wax hover:border-wax"
                        : "bg-verdigris-soft border-verdigris/30 text-verdigris hover:border-verdigris"
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        idx % 2 === 0 ? "bg-wax" : "bg-verdigris"
                      }`}
                    />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ["rain", t("ritualSceneRain")],
                    ["ember", t("ritualSceneEmber")],
                  ] as const
                ).map(([scene, label]) => {
                  const active = waitAmbient === scene;
                  return (
                    <button
                      key={scene}
                      type="button"
                      onClick={() => setWaitAmbient((cur) => (cur === scene ? "off" : scene))}
                      aria-pressed={active}
                      className={`inline-flex items-center justify-center gap-2 py-2 px-3 rounded-full border text-[12.5px] transition-colors cursor-pointer ${
                        active
                          ? "bg-verdigris-soft text-verdigris border-verdigris/45 font-medium"
                          : "bg-paper/55 border-hairline text-slate hover:text-ink"
                      }`}
                    >
                      <AudioLines className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-2xl bg-night-inlay/80 text-night-ink border border-white/10 p-4 sm:p-5 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-wax">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{t("ritualQuestionDeck")}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewQuestion(pickNextItem(QUESTION_DECK.midnight, previewQuestion))
                    }
                    className="inline-flex items-center gap-1 text-[11.5px] text-night-muted hover:text-wax cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>{t("ritualDrawAnother")}</span>
                  </button>
                </div>
                <p dir="auto" className="font-serif italic text-[19px] leading-[1.38]">
                  &ldquo;{previewQuestion}&rdquo;
                </p>
                {!pendingRitual && (
                  <button
                    type="button"
                    onClick={() => onSelectPendingRitual("question")}
                    className="self-start inline-flex items-center gap-1.5 text-[12px] text-wax hover:underline cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>{t("ritualEmptyQuestion")}</span>
                  </button>
                )}
              </div>
            </div>
          </section>
        </div>
      </main>

      <footer className="w-full shrink-0 border-t border-hairline bg-linen/50 pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-3 text-[12px] text-muted">
          <span>{t("searchingFooterBrand")}</span>
          <button
            type="button"
            onClick={onOpenSecurity}
            className="font-mono text-[11px] text-slate hover:text-ink transition-colors cursor-pointer shrink-0"
          >
            {t("howItWorks")}
          </button>
        </div>
      </footer>
    </div>
  );
}
