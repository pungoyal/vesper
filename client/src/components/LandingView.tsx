import { Feather, ShieldCheck } from "lucide-react";
import { useEffect } from "react";
import { useI18n } from "../i18n";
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
  onOpenNotes: () => void;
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
  onOpenNotes,
}: LandingViewProps) {
  const { t } = useI18n();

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

      <main className="relative flex-1 flex items-center justify-center px-6 py-14 vesper-hero-halo">
        <div className="w-full max-w-[680px] mx-auto flex flex-col items-center text-center">
          <button
            type="button"
            onClick={onOpenSecurity}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#34D399]/[0.08] border border-[#34D399]/25 hover:border-[#34D399]/45 transition-colors duration-200 mb-8 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
            <span className="font-mono text-[11px] tracking-[0.06em] text-[#34D399] uppercase">
              {t("landingBadge")}
            </span>
          </button>

          <h1 className="font-serif text-[36px] sm:text-[54px] leading-[1.14] tracking-[-0.02em] font-normal text-[#F3F2EE] mb-5">
            {t("landingTitleBefore")}
            <em className="italic font-normal text-[#E6A960]">{t("landingTitleAccent")}</em>
          </h1>

          <p className="text-[15px] sm:text-[16px] leading-[1.6] text-[#8A8F9B] max-w-xl text-balance mb-10">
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
