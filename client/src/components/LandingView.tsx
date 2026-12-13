import {
  AudioLines,
  BookOpen,
  EyeOff,
  Feather,
  Palette,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useI18n } from "../i18n";
import type { TranslationKey } from "../i18n/en";
import type { RitualPreset } from "../rituals/types";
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

const RITUAL_CARDS: ReadonlyArray<{
  preset: RitualPreset;
  labelKey: TranslationKey;
  descKey: TranslationKey;
  iconBg: string;
  hoverBorder: string;
}> = [
  {
    preset: "question",
    labelKey: "ritualQuestionDeck",
    descKey: "landingRitualDescQuestion",
    iconBg: "bg-[#E6A960]/12 border-[#E6A960]/25 text-[#E6A960]",
    hoverBorder: "hover:border-[#E6A960]/45 hover:bg-[#161821]",
  },
  {
    preset: "dilemma",
    labelKey: "ritualBlindReveal",
    descKey: "landingRitualDescDilemma",
    iconBg: "bg-[#34D399]/12 border-[#34D399]/25 text-[#34D399]",
    hoverBorder: "hover:border-[#34D399]/45 hover:bg-[#161821]",
  },
  {
    preset: "story",
    labelKey: "ritualThreeWordStory",
    descKey: "landingRitualDescStory",
    iconBg: "bg-[#93C5FD]/12 border-[#93C5FD]/25 text-[#93C5FD]",
    hoverBorder: "hover:border-[#93C5FD]/45 hover:bg-[#161821]",
  },
  {
    preset: "canvas",
    labelKey: "ritualSharedCanvas",
    descKey: "landingRitualDescCanvas",
    iconBg: "bg-[#FDA4AF]/12 border-[#FDA4AF]/25 text-[#FDA4AF]",
    hoverBorder: "hover:border-[#FDA4AF]/45 hover:bg-[#161821]",
  },
  {
    preset: "ambient",
    labelKey: "ritualAmbientRoom",
    descKey: "landingRitualDescAmbient",
    iconBg: "bg-[#E6A960]/12 border-[#E6A960]/25 text-[#F4BE7C]",
    hoverBorder: "hover:border-[#E6A960]/45 hover:bg-[#161821]",
  },
];

function RitualIcon({ preset }: { preset: RitualPreset }) {
  switch (preset) {
    case "question":
      return <Sparkles className="w-4 h-4 shrink-0" />;
    case "dilemma":
      return <EyeOff className="w-4 h-4 shrink-0" />;
    case "story":
      return <BookOpen className="w-4 h-4 shrink-0" />;
    case "canvas":
      return <Palette className="w-4 h-4 shrink-0" />;
    case "ambient":
      return <AudioLines className="w-4 h-4 shrink-0" />;
  }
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
  const { t } = useI18n();
  const [ritualMode, setRitualMode] = useState<"live" | "async">("live");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (modalOpen) return;
      if (e.key === "Enter" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === "BUTTON" || tag === "A" || tag === "INPUT") return;
        e.preventDefault();
        onStartMatch();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen, onStartMatch]);

  return (
    <div className="min-h-dvh flex flex-col justify-between bg-[#090A0D] text-[#F3F2EE] animate-fade-in">
      <TopBar
        matchingCount={matchingCount}
        poolReachable={poolReachable}
        soundEnabled={soundEnabled}
        onToggleSound={onToggleSound}
        onOpenSecurity={onOpenSecurity}
      />

      <main className="relative flex-1 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-10 vesper-hero-halo">
        <div className="w-full max-w-[820px] mx-auto flex flex-col items-center text-center">
          {/* Cryptographic Promise Pill */}
          <button
            type="button"
            onClick={onOpenSecurity}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#34D399]/[0.08] border border-[#34D399]/25 hover:border-[#34D399]/45 transition-colors duration-200 mb-6 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
            <span className="font-mono text-[11px] tracking-[0.06em] text-[#34D399] uppercase">
              {t("landingBadge")}
            </span>
          </button>

          {/* Editorial Hero */}
          <h1 className="font-serif text-[36px] sm:text-[54px] leading-[1.12] tracking-[-0.02em] font-normal text-[#F3F2EE] mb-4">
            {t("landingTitleBefore")}
            <em className="italic font-normal text-[#E6A960]">{t("landingTitleAccent")}</em>
          </h1>

          <p className="text-[15px] sm:text-[16px] leading-[1.6] text-[#8A8F9B] max-w-xl text-balance mb-7 sm:mb-8">
            {t("landingSubtitle")}
          </p>

          {/* Flagship Dual-Mode CTAs */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 w-full max-w-[480px] mb-7 sm:mb-8">
            <button
              type="button"
              onClick={onStartMatch}
              title={t("ctaMeetSub")}
              className="flex-1 inline-flex items-center justify-center gap-3 px-6 py-3.5 rounded-full bg-[#E6A960] text-[#090A0D] hover:bg-[#F4BE7C] transition-all duration-200 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E6A960]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#090A0D] cursor-pointer shadow-[0_0_34px_-8px_rgba(230,169,96,0.5)]"
            >
              <span className="text-[15px] font-medium tracking-[-0.01em] whitespace-nowrap">
                {t("ctaMeetStranger")}
              </span>
              <kbd className="hidden sm:inline-flex items-center justify-center px-2 py-0.5 rounded bg-[#090A0D]/15 font-mono text-[11px] text-[#090A0D]/80 shrink-0">
                Enter
              </kbd>
            </button>

            <button
              type="button"
              onClick={onOpenNotes}
              title={t("ctaLeaveSub")}
              className="flex-1 inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-full bg-[#12141A]/90 border border-white/[0.11] hover:border-[#E6A960]/45 hover:bg-[#16181F] text-[#F3F2EE] transition-all duration-200 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E6A960]/40 cursor-pointer"
            >
              {notesWaiting ? (
                <span
                  className="w-2 h-2 rounded-full bg-[#34D399] vesper-emerald-glow shrink-0"
                  title={t("notesWaitingTitle")}
                />
              ) : (
                <Feather className="w-4 h-4 text-[#E6A960] shrink-0" />
              )}
              <span className="text-[15px] font-medium tracking-[-0.01em] whitespace-nowrap">
                {t("ctaLeaveMessage")}
              </span>
            </button>
          </div>

          {/* Unified Nocturnal Rituals Launch Dock (Stitch v2) */}
          <section
            aria-label={t("landingRitualsHeading")}
            className="w-full rounded-2xl bg-[#111318]/85 border border-white/[0.08] p-4 sm:p-5 flex flex-col gap-4 mb-6 text-start"
          >
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="font-mono text-[10.5px] uppercase tracking-[0.11em] text-[#8A8F9B]">
                  {t("landingRitualsHeading")}
                </span>
                <span className="text-[11.5px] text-[#666B77] hidden sm:inline">
                  {ritualMode === "live" ? t("landingRitualsHint") : t("landingRitualsAsyncHint")}
                </span>
              </div>

              <fieldset
                aria-label={t("landingRitualsModeAria")}
                className="inline-flex items-center p-0.5 rounded-full bg-[#090A0D]/90 border border-white/[0.08] shrink-0"
              >
                <button
                  type="button"
                  aria-pressed={ritualMode === "live"}
                  onClick={() => setRitualMode("live")}
                  className={`px-3 py-1 rounded-full font-mono text-[11px] transition-colors cursor-pointer ${
                    ritualMode === "live"
                      ? "bg-[#E6A960]/18 text-[#F4BE7C]"
                      : "text-[#8A8F9B] hover:text-[#F3F2EE]"
                  }`}
                >
                  {t("securityColChatShort")}
                </button>
                <button
                  type="button"
                  aria-pressed={ritualMode === "async"}
                  onClick={() => setRitualMode("async")}
                  className={`px-3 py-1 rounded-full font-mono text-[11px] transition-colors cursor-pointer ${
                    ritualMode === "async"
                      ? "bg-[#34D399]/16 text-[#34D399]"
                      : "text-[#8A8F9B] hover:text-[#F3F2EE]"
                  }`}
                >
                  {t("securityColNotesShort")}
                </button>
              </fieldset>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {RITUAL_CARDS.map(({ preset, labelKey, descKey, iconBg, hoverBorder }, idx) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onStartWithRitual(preset, ritualMode)}
                  className={`group flex ${
                    idx === 4
                      ? "col-span-2 sm:col-span-1 flex-row sm:flex-col items-center sm:items-start"
                      : "flex-col items-start"
                  } gap-2.5 p-3.5 rounded-xl bg-[#0D0E12]/90 border border-white/[0.07] text-start transition-all duration-150 active:scale-[0.98] cursor-pointer ${hoverBorder}`}
                >
                  <span
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105 ${iconBg}`}
                  >
                    <RitualIcon preset={preset} />
                  </span>
                  <div className="flex flex-col gap-1 min-w-0">
                    <span className="text-[13px] font-medium text-[#F3F2EE] leading-snug">
                      {t(labelKey)}
                    </span>
                    <span className="text-[11.5px] leading-[1.38] text-[#8A8F9B]">
                      {t(descKey)}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Whisper-quiet inline privacy preferences (RAM only) */}
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              role="switch"
              aria-checked={shareAtmosphere}
              aria-label={t("prefAtmosphereAria")}
              onClick={onToggleShareAtmosphere}
              title={t("prefAtmosphereTitle")}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border font-mono text-[11px] tracking-[0.02em] transition-colors duration-150 cursor-pointer ${
                shareAtmosphere
                  ? "bg-[#E6A960]/[0.09] border-[#E6A960]/35 text-[#F4BE7C]"
                  : "bg-[#12141A]/60 border-white/[0.07] text-[#8A8F9B] hover:border-white/[0.15] hover:text-[#C5C8D0]"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full transition-colors shrink-0 ${
                  shareAtmosphere ? "bg-[#E6A960]" : "bg-[#666B77]"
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
                className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border font-mono text-[11px] tracking-[0.02em] transition-colors duration-150 cursor-pointer ${
                  relayOnly
                    ? "bg-[#34D399]/[0.1] border-[#34D399]/35 text-[#34D399]"
                    : "bg-[#12141A]/60 border-white/[0.07] text-[#8A8F9B] hover:border-white/[0.15] hover:text-[#C5C8D0]"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full transition-colors shrink-0 ${
                    relayOnly ? "bg-[#34D399]" : "bg-[#666B77]"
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
      </main>

      <footer className="w-full shrink-0 border-t border-white/[0.05] bg-[#0B0C10]/60 pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-5xl mx-auto px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 font-mono text-[11px] text-[#666B77] text-center">
          <span>{t("footerPillar1")}</span>
          <span>{t("footerPillar2")}</span>
          <span>{t("footerPillar3")}</span>
        </div>
      </footer>
    </div>
  );
}
