import { Volume2, VolumeX } from "lucide-react";
import { useI18n } from "../i18n";
import { LanguagePicker } from "./LanguagePicker";

interface TopBarProps {
  matchingCount: number;
  poolReachable: boolean;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onOpenSecurity: () => void;
  onLogoClick?: () => void;
}

export function TopBar({
  matchingCount,
  poolReachable,
  soundEnabled,
  onToggleSound,
  onOpenSecurity,
  onLogoClick,
}: TopBarProps) {
  const { t } = useI18n();
  const statusLabel = !poolReachable
    ? t("poolOffline")
    : matchingCount > 0
      ? t("poolWaiting", { count: matchingCount })
      : t("poolReady");

  return (
    <header className="w-full shrink-0 z-20 px-3 sm:px-6 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-4 pb-1">
      <nav className="max-w-5xl mx-auto flex items-center justify-between gap-2 sm:gap-3 bg-[#12141A]/80 backdrop-blur-md border border-white/[0.07] rounded-full px-3 sm:px-5 py-2 sm:py-2.5">
        <button
          type="button"
          onClick={onLogoClick}
          className="flex items-center gap-2 sm:gap-2.5 shrink-0 group focus:outline-none cursor-pointer"
          aria-label={t("homeAria")}
        >
          <span className="w-2 h-2 rounded-full bg-[#E6A960] vesper-ember-glow transition-transform duration-300 group-hover:scale-125 shrink-0" />
          <span className="font-serif text-[19px] sm:text-[21px] leading-none tracking-[-0.015em] text-[#F3F2EE] lowercase">
            vesper
          </span>
        </button>

        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          <div
            className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1 rounded-full bg-[#0D0E12]/90 border border-white/[0.07] whitespace-nowrap"
            title={`${statusLabel} — ${t("poolTooltip")}`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                poolReachable
                  ? "bg-[#34D399] vesper-emerald-glow animate-pulse"
                  : "bg-[#E6A960] animate-pulse"
              }`}
            />
            <span className="sr-only sm:not-sr-only font-mono text-[11px] tracking-[0.02em] text-[#8A8F9B] tabular-nums">
              {statusLabel}
            </span>
          </div>

          <LanguagePicker />

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? t("soundMuteAria") : t("soundEnableAria")}
            aria-pressed={soundEnabled}
            title={soundEnabled ? t("soundOnTitle") : t("soundMutedTitle")}
            className="flex items-center justify-center w-8 h-8 rounded-full text-[#8A8F9B] hover:text-[#F3F2EE] hover:bg-white/[0.06] transition-colors duration-150 cursor-pointer active:scale-95 shrink-0"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenSecurity}
            className="text-[12px] sm:text-[13px] text-[#8A8F9B] hover:text-[#F3F2EE] transition-colors duration-150 cursor-pointer px-1 whitespace-nowrap max-w-[96px] sm:max-w-none truncate"
          >
            {t("securityButton")}
          </button>
        </div>
      </nav>
    </header>
  );
}
