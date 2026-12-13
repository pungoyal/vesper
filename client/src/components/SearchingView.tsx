import { CheckCircle2, Circle, Loader2, Sparkles, X } from "lucide-react";
import { useEffect } from "react";
import { useI18n } from "../i18n";
import type { TranslationKey } from "../i18n/en";
import type { SessionPhase } from "../p2p/protocol";
import type { RitualPreset } from "../rituals/types";
import { TopBar } from "./TopBar";

interface SearchingViewProps {
  phase: SessionPhase;
  matchingCount: number;
  poolReachable: boolean;
  soundEnabled: boolean;
  statusNote: TranslationKey | null;
  pendingRitual: RitualPreset | null;
  modalOpen: boolean;
  onToggleSound: () => void;
  onOpenSecurity: () => void;
  onClearPendingRitual: () => void;
  onCancel: () => void;
}

type StepState = "done" | "active" | "pending";

function StepRow({ label, state }: { label: string; state: StepState }) {
  return (
    <div className="flex items-center gap-3 w-full">
      {state === "done" && <CheckCircle2 className="w-[17px] h-[17px] text-[#34D399] shrink-0" />}
      {state === "active" && (
        <Loader2 className="w-[17px] h-[17px] text-[#E6A960] animate-spin shrink-0" />
      )}
      {state === "pending" && <Circle className="w-[17px] h-[17px] text-[#8A8F9B]/35 shrink-0" />}

      <span
        className={`font-mono text-[12px] tracking-[0.015em] transition-colors duration-300 ${
          state === "done"
            ? "text-[#34D399]"
            : state === "active"
              ? "text-[#F4BE7C]"
              : "text-[#8A8F9B]/50"
        }`}
      >
        {label}
      </span>
    </div>
  );
}

export function SearchingView({
  phase,
  matchingCount,
  poolReachable,
  soundEnabled,
  statusNote,
  pendingRitual,
  modalOpen,
  onToggleSound,
  onOpenSecurity,
  onClearPendingRitual,
  onCancel,
}: SearchingViewProps) {
  const { meta, t } = useI18n();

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

  return (
    <div className="min-h-dvh flex flex-col justify-between bg-[#090A0D] text-[#F3F2EE] animate-fade-in">
      <TopBar
        matchingCount={matchingCount}
        poolReachable={poolReachable}
        soundEnabled={soundEnabled}
        onToggleSound={onToggleSound}
        onOpenSecurity={onOpenSecurity}
        onLogoClick={onCancel}
      />

      <main className="flex-1 flex flex-col items-center justify-center px-6 py-12 vesper-hero-halo">
        <div className="w-full max-w-[680px] flex flex-col items-center text-center">
          {/* Concentric Nocturnal Radar Graphic */}
          <div
            aria-hidden="true"
            className="relative w-44 h-44 flex items-center justify-center mb-8"
          >
            <div className="absolute inset-0 rounded-full border border-white/[0.06]" />
            <div className="absolute inset-6 rounded-full border border-white/[0.08]" />
            <div className="absolute inset-12 rounded-full border border-white/[0.11]" />

            <div className="absolute inset-4 rounded-full border border-[#E6A960]/30 animate-ripple-1" />
            <div className="absolute inset-4 rounded-full border border-[#34D399]/25 animate-ripple-2" />
            <div className="absolute inset-4 rounded-full border border-white/15 animate-ripple-3" />

            <div className="relative flex items-center justify-center animate-ember">
              <div className="absolute w-11 h-11 rounded-full bg-[#E6A960]/15 blur-md" />
              <div className="absolute w-6 h-6 rounded-full bg-[#34D399]/15 blur-sm" />
              <div className="w-3 h-3 rounded-full bg-[#E6A960] vesper-core-ember" />
            </div>
          </div>

          <h1 className="font-serif text-[30px] sm:text-[34px] leading-[1.2] tracking-[-0.015em] font-normal text-[#F3F2EE] mb-7">
            {headline}
          </h1>

          {/* Live 3-step cryptographic choreography */}
          <div className="w-full max-w-[340px] flex flex-col items-start gap-3.5 mb-5 text-start">
            <StepRow
              label={phase === "waiting" ? t("searchingStep1Waiting") : t("searchingStep1Matched")}
              state={step1}
            />
            <StepRow label={t("searchingStep2")} state={step2} />
            <StepRow label={t("searchingStep3")} state={step3} />
          </div>

          {pendingRitualLabel && (
            <div className="mb-5 inline-flex items-center gap-2 ps-3.5 pe-2 py-1.5 rounded-full bg-[#E6A960]/[0.09] border border-[#E6A960]/30 font-mono text-[11px] text-[#F4BE7C]">
              <Sparkles className="w-3.5 h-3.5 text-[#E6A960] shrink-0" />
              <span>{t("searchingWithRitual", { ritual: pendingRitualLabel })}</span>
              <button
                type="button"
                onClick={onClearPendingRitual}
                aria-label={t("cancelButton")}
                className="w-5 h-5 rounded-full hover:bg-white/[0.1] flex items-center justify-center text-[#E6A960]/80 hover:text-[#F3F2EE] cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          {phase === "waiting" && (
            <p className="font-mono text-[11px] text-[#666B77] mb-5 max-w-sm">
              {t("searchingLangPref", { lang: meta.name })}
            </p>
          )}

          {statusNote && (
            <p className="font-mono text-[11px] text-[#8A8F9B] mb-6 max-w-sm">{t(statusNote)}</p>
          )}

          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-full bg-transparent border border-white/[0.1] hover:border-white/[0.2] hover:bg-[#12141A] text-[#8A8F9B] hover:text-[#F3F2EE] transition-all duration-200 active:scale-95 cursor-pointer"
          >
            <span className="text-[14px]">{t("cancelButton")}</span>
            <kbd className="px-1.5 py-0.5 rounded bg-[#16181F] text-[#8A8F9B]/80 font-mono text-[11px] border border-white/[0.08]">
              Esc
            </kbd>
          </button>
        </div>
      </main>

      <footer className="w-full shrink-0 border-t border-white/[0.05] bg-[#0B0C10]/60 pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-3 text-[12px] text-[#666B77]">
          <span>{t("searchingFooterBrand")}</span>
          <button
            type="button"
            onClick={onOpenSecurity}
            className="font-mono text-[11px] text-[#8A8F9B] hover:text-[#F3F2EE] transition-colors cursor-pointer shrink-0"
          >
            {t("howItWorks")}
          </button>
        </div>
      </footer>
    </div>
  );
}
