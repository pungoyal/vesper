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

const RITUAL_SHORTCUTS: ReadonlyArray<{
  preset: RitualPreset;
  labelKey: TranslationKey;
  descKey: TranslationKey;
  hoverClass: string;
}> = [
  {
    preset: "question",
    labelKey: "ritualQuestionDeck",
    descKey: "landingRitualDescQuestion",
    hoverClass: "hover:border-[#E6A960]/45 hover:text-[#F4BE7C]",
  },
  {
    preset: "dilemma",
    labelKey: "ritualBlindReveal",
    descKey: "landingRitualDescDilemma",
    hoverClass: "hover:border-[#34D399]/45 hover:text-[#34D399]",
  },
  {
    preset: "story",
    labelKey: "ritualThreeWordStory",
    descKey: "landingRitualDescStory",
    hoverClass: "hover:border-[#93C5FD]/45 hover:text-[#93C5FD]",
  },
  {
    preset: "canvas",
    labelKey: "ritualSharedCanvas",
    descKey: "landingRitualDescCanvas",
    hoverClass: "hover:border-[#FDA4AF]/45 hover:text-[#FDA4AF]",
  },
  {
    preset: "ambient",
    labelKey: "ritualAmbientRoom",
    descKey: "landingRitualDescAmbient",
    hoverClass: "hover:border-[#E6A960]/45 hover:text-[#F4BE7C]",
  },
];

function RitualIcon({ preset }: { preset: RitualPreset }) {
  switch (preset) {
    case "question":
      return <Sparkles className="w-3.5 h-3.5 text-[#E6A960] shrink-0" />;
    case "dilemma":
      return <EyeOff className="w-3.5 h-3.5 text-[#34D399] shrink-0" />;
    case "story":
      return <BookOpen className="w-3.5 h-3.5 text-[#93C5FD] shrink-0" />;
    case "canvas":
      return <Palette className="w-3.5 h-3.5 text-[#FDA4AF] shrink-0" />;
    case "ambient":
      return <AudioLines className="w-3.5 h-3.5 text-[#E6A960] shrink-0" />;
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
  const [hoveredPreset, setHoveredPreset] = useState<RitualPreset | null>(null);
  const activeShortcut = hoveredPreset
    ? RITUAL_SHORTCUTS.find((item) => item.preset === hoveredPreset)
    : null;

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

      <main className="relative flex-1 flex items-center justify-center px-5 sm:px-6 py-10 sm:py-12 vesper-hero-halo">
        <div className="w-full max-w-[760px] mx-auto flex flex-col items-center text-center">
          <button
            type="button"
            onClick={onOpenSecurity}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#34D399]/[0.08] border border-[#34D399]/25 hover:border-[#34D399]/45 transition-colors duration-200 mb-7 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
            <span className="font-mono text-[11px] tracking-[0.06em] text-[#34D399] uppercase">
              {t("landingBadge")}
            </span>
          </button>

          <h1 className="font-serif text-[36px] sm:text-[54px] leading-[1.14] tracking-[-0.02em] font-normal text-[#F3F2EE] mb-4">
            {t("landingTitleBefore")}
            <em className="italic font-normal text-[#E6A960]">{t("landingTitleAccent")}</em>
          </h1>

          <p className="text-[15px] sm:text-[16px] leading-[1.6] text-[#8A8F9B] max-w-xl text-balance mb-8 sm:mb-9">
            {t("landingSubtitle")}
          </p>

          {/* Dual-mode CTAs with crisp 1-second micro-clarifiers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5 w-full max-w-[520px] mb-8">
            <div className="flex flex-col items-center gap-2.5">
              <button
                type="button"
                onClick={onStartMatch}
                className="w-full inline-flex items-center justify-center gap-3 px-6 py-3.5 rounded-full bg-[#E6A960] text-[#090A0D] hover:bg-[#F4BE7C] transition-all duration-200 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E6A960]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#090A0D] cursor-pointer shadow-[0_0_32px_-8px_rgba(230,169,96,0.45)]"
              >
                <span className="text-[15px] font-medium tracking-[-0.01em]">
                  {t("ctaMeetStranger")}
                </span>
                <kbd className="hidden sm:inline-flex items-center justify-center px-2 py-0.5 rounded bg-[#090A0D]/15 font-mono text-[11px] text-[#090A0D]/80 shrink-0">
                  Enter
                </kbd>
              </button>
              <span className="text-[12px] text-[#666B77]">{t("ctaMeetSub")}</span>
            </div>

            <div className="flex flex-col items-center gap-2.5">
              <button
                type="button"
                onClick={onOpenNotes}
                className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-full bg-[#12141A]/90 border border-white/[0.11] hover:border-[#E6A960]/45 hover:bg-[#16181F] text-[#F3F2EE] transition-all duration-200 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E6A960]/40 cursor-pointer"
              >
                <Feather className="w-4 h-4 text-[#E6A960] shrink-0" />
                <span className="text-[15px] font-medium tracking-[-0.01em]">
                  {t("ctaLeaveMessage")}
                </span>
                {notesWaiting && (
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-[#34D399] vesper-emerald-glow shrink-0"
                    title={t("notesWaitingTitle")}
                  />
                )}
              </button>
              <span className="text-[12px] text-[#666B77]">{t("ctaLeaveSub")}</span>
            </div>
          </div>

          {/* 1-Click Ritual Launchers (Live P2P or Async Dead-Drop Vault) */}
          <section
            aria-label={t("landingRitualsHeading")}
            className="w-full max-w-[760px] flex flex-col items-center gap-3 mb-8"
          >
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.11em] text-[#666B77] whitespace-nowrap">
                {t("landingRitualsHeading")}
              </span>

              <fieldset
                aria-label={t("landingRitualsModeAria")}
                className="inline-flex items-center p-0.5 rounded-full bg-[#12141A] border border-white/[0.08]"
              >
                <button
                  type="button"
                  aria-pressed={ritualMode === "live"}
                  onClick={() => setRitualMode("live")}
                  className={`px-2.5 py-0.5 rounded-full font-mono text-[10.5px] transition-colors cursor-pointer ${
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
                  className={`px-2.5 py-0.5 rounded-full font-mono text-[10.5px] transition-colors cursor-pointer ${
                    ritualMode === "async"
                      ? "bg-[#34D399]/16 text-[#34D399]"
                      : "text-[#8A8F9B] hover:text-[#F3F2EE]"
                  }`}
                >
                  {t("securityColNotesShort")}
                </button>
              </fieldset>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              {RITUAL_SHORTCUTS.map(({ preset, labelKey, descKey, hoverClass }) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onStartWithRitual(preset, ritualMode)}
                  onMouseEnter={() => setHoveredPreset(preset)}
                  onMouseLeave={() => setHoveredPreset((cur) => (cur === preset ? null : cur))}
                  onFocus={() => setHoveredPreset(preset)}
                  onBlur={() => setHoveredPreset((cur) => (cur === preset ? null : cur))}
                  title={t(descKey)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#12141A]/80 border border-white/[0.08] text-[12.5px] text-[#C5C8D0] transition-all duration-150 active:scale-[0.97] cursor-pointer ${hoverClass}`}
                >
                  <RitualIcon preset={preset} />
                  <span>{t(labelKey)}</span>
                </button>
              ))}
            </div>

            <p className="min-h-[18px] text-[12px] text-[#8A8F9B]/85 transition-opacity duration-150">
              {activeShortcut
                ? t(activeShortcut.descKey)
                : ritualMode === "live"
                  ? t("landingRitualsHint")
                  : t("landingRitualsAsyncHint")}
            </p>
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
