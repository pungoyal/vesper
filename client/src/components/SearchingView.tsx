import {
  AudioLines,
  CheckCircle2,
  Circle,
  Feather,
  Flame,
  Loader2,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { soundscape } from "../audio/soundscape";
import { useI18n } from "../i18n";
import type { TranslationKey } from "../i18n/en";
import { translateCoarseAge, translateVibe } from "../i18n/helpers";
import { formatAtmosphere, type StrangerAtmosphere, sanitizeAtmosphere } from "../p2p/atmosphere";
import type { SessionPhase } from "../p2p/protocol";
import { pickNextItem, QUESTION_DECK } from "../rituals/decks";
import { type AmbientScene, CHIME_KEYS, type RitualPreset } from "../rituals/types";
import { TopBar } from "./TopBar";

interface SearchingViewProps {
  phase: SessionPhase;
  matchingCount: number;
  notesWaiting: boolean;
  poolReachable: boolean;
  soundEnabled: boolean;
  statusNote: TranslationKey | null;
  pendingRitual: RitualPreset | null;
  modalOpen: boolean;
  onToggleSound: () => void;
  onOpenSecurity: () => void;
  onSelectPendingRitual: (preset: RitualPreset) => void;
  onClearPendingRitual: () => void;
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
        className={`font-mono text-[12px] tracking-[0.015em] transition-colors duration-300 ${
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
}

export function SearchingView({
  phase,
  notesWaiting,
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
  onCancel,
}: SearchingViewProps) {
  const { locale, meta, t } = useI18n();
  const [bridgeNote, setBridgeNote] = useState<BridgeNote | null>(null);
  const [bridgeEmpty, setBridgeEmpty] = useState(false);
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

  // Live <-> Async bridge: unwrap a burn-on-read note while staying in the live matchmaking queue
  const handleDrawWhileWaiting = async () => {
    if (drawingNote) return;
    setDrawingNote(true);
    setBridgeEmpty(false);
    try {
      const res = await fetch("/api/notes/draw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ lang: locale }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        note?: { text: string; atmosphere: unknown; coarseAge: string } | null;
      };
      if (data.note && typeof data.note.text === "string") {
        setBridgeNote({
          text: data.note.text,
          coarseAge: data.note.coarseAge,
          atmosphere: sanitizeAtmosphere(data.note.atmosphere),
        });
      } else {
        setBridgeNote(null);
        setBridgeEmpty(true);
      }
    } catch {
      // ignore network hiccup while matchmaking stays alive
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
          {/* Left Column: Quiet Astronomical Pairing Beacon */}
          <div className="lg:col-span-5 flex flex-col items-center lg:items-start text-center lg:text-start">
            <div
              aria-hidden="true"
              className="relative w-36 h-36 flex items-center justify-center mb-6"
            >
              <div className="absolute inset-0 rounded-full border border-hairline" />
              <div className="absolute inset-5 rounded-full border border-hairline-strong" />
              <div className="absolute inset-10 rounded-full border border-twilight/25" />

              <div className="absolute inset-3 rounded-full border border-wax/35 animate-ripple-1" />
              <div className="absolute inset-3 rounded-full border border-twilight/30 animate-ripple-2" />
              <div className="absolute inset-3 rounded-full border border-verdigris/25 animate-ripple-3" />

              <div className="relative flex items-center justify-center animate-ember">
                <div className="absolute w-10 h-10 rounded-full bg-wax/20 blur-md" />
                <div className="w-3 h-3 rounded-full bg-wax vesper-wax-glow" />
              </div>
            </div>

            <h1 className="font-serif text-[32px] sm:text-[36px] leading-[1.16] tracking-[-0.02em] font-normal text-ink mb-6">
              {headline}
            </h1>

            <div className="w-full max-w-[340px] flex flex-col items-start gap-3 mb-5 text-start">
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
              <div className="mb-4 inline-flex items-center gap-2 ps-3.5 pe-2 py-1.5 rounded-full bg-wax-soft border border-wax/30 font-mono text-[11px] text-wax">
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
              <p className="font-mono text-[11px] text-muted mb-4 max-w-sm">
                {t("searchingLangPref", { lang: meta.name })}
              </p>
            )}

            {statusNote && (
              <p className="font-mono text-[11px] text-slate mb-5 max-w-sm">{t(statusNote)}</p>
            )}

            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-full bg-linen border border-hairline-strong hover:border-ink/40 text-slate hover:text-ink transition-all duration-200 active:scale-95 cursor-pointer"
            >
              <span className="text-[14px]">{t("cancelButton")}</span>
              <kbd className="px-1.5 py-0.5 rounded bg-linen-subtle text-muted font-mono text-[11px] border border-hairline">
                Esc
              </kbd>
            </button>
          </div>

          {/* Right Column: Live <-> Async Bridge (Never a Dead Waiting Screen) */}
          <section className="lg:col-span-7 rounded-2xl vesper-card p-5 sm:p-7 flex flex-col gap-5">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-hairline">
              <h2 className="font-serif text-[22px] text-ink">{t("deadDropTag")}</h2>
              <span className="font-mono text-[10.5px] uppercase tracking-[0.09em] text-muted">
                {t("securityColNotesShort")}
              </span>
            </div>

            {/* Unwrap a stranger's Dead-Drop note right while staying in the queue */}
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

                <blockquote
                  dir="auto"
                  className="font-serif text-[20px] leading-[1.45] text-ink whitespace-pre-wrap break-words"
                >
                  &ldquo;{bridgeNote.text}&rdquo;
                </blockquote>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-hairline">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[10.5px] text-verdigris">
                      {t("notesBurnedNotice")}
                    </span>
                    {bridgeAtmo && (
                      <span className="font-mono text-[10.5px] text-slate">· {bridgeAtmo}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setBridgeNote(null)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-hairline hover:border-wax/50 font-mono text-[11px] text-slate hover:text-wax cursor-pointer"
                  >
                    <Flame className="w-3 h-3" />
                    <span>{t("notesBurnFromScreen")}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-linen-subtle/75 border border-hairline p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex flex-col gap-1.5">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] text-wax">
                    <span className="w-1.5 h-1.5 rounded-full bg-wax" />
                    <span>{notesWaiting ? t("notesWaitingTitle") : t("notesBadgeShort")}</span>
                  </span>
                  <p className="font-serif text-[20px] leading-snug text-ink">
                    {bridgeEmpty ? t("notesQuietTitle") : t("notesPlaceholderTitle")}
                  </p>
                  <p className="text-[13px] leading-relaxed text-slate max-w-md">
                    {bridgeEmpty ? t("notesEmptyVault") : t("notesSubtitle")}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={drawingNote}
                  onClick={() => void handleDrawWhileWaiting()}
                  className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-linen border border-wax/45 hover:bg-wax hover:text-wax-ink text-wax text-[13px] font-medium transition-all cursor-pointer disabled:opacity-50"
                >
                  <Feather className="w-3.5 h-3.5" />
                  <span>{t("notesReadStranger")}</span>
                </button>
              </div>
            )}

            {/* Prep Mood & Queue an Opening Ritual */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10.5px] uppercase tracking-[0.09em] text-slate">
                  {t("ritualQuestionDeck")}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setPreviewQuestion(pickNextItem(QUESTION_DECK.midnight, previewQuestion))
                  }
                  className="inline-flex items-center gap-1 font-mono text-[11px] text-twilight hover:text-wax cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>{t("ritualDrawAnother")}</span>
                </button>
              </div>

              <div className="rounded-xl bg-night-inlay text-night-ink p-4 sm:p-5 flex flex-col gap-3">
                <p dir="auto" className="font-serif italic text-[19px] leading-[1.38]">
                  &ldquo;{previewQuestion}&rdquo;
                </p>
                {!pendingRitual && (
                  <button
                    type="button"
                    onClick={() => onSelectPendingRitual("question")}
                    className="self-start inline-flex items-center gap-1.5 font-mono text-[11px] text-[#F4BE7C] hover:underline cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>{t("ritualEmptyQuestion")}</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    setWaitAmbient((cur) =>
                      cur === "rain" ? "ember" : cur === "ember" ? "off" : "rain",
                    )
                  }
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border font-mono text-[11px] transition-colors cursor-pointer ${
                    waitAmbient !== "off"
                      ? "bg-twilight text-wax-ink border-twilight"
                      : "bg-linen-subtle border-hairline text-slate hover:text-ink"
                  }`}
                >
                  <AudioLines className="w-3.5 h-3.5" />
                  <span>
                    {waitAmbient === "rain"
                      ? t("ritualSceneRain")
                      : waitAmbient === "ember"
                        ? t("ritualSceneEmber")
                        : t("ritualAmbientRoom")}
                  </span>
                </button>

                <div className="flex items-center gap-1.5" dir="ltr">
                  <span className="font-mono text-[10px] text-muted me-1">
                    {t("ritualChimeShort")}
                  </span>
                  {CHIME_KEYS.map((label, idx) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => {
                        if (soundEnabled) soundscape.playChime(idx);
                      }}
                      className="w-7 h-7 rounded-full bg-paper border border-hairline-strong hover:border-wax/60 hover:text-wax font-mono text-[10.5px] text-ink transition-all active:scale-90 cursor-pointer"
                    >
                      {label}
                    </button>
                  ))}
                </div>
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
