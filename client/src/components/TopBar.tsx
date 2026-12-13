import { ShieldCheck, Volume2, VolumeX } from "lucide-react";
import { useI18n } from "../i18n";
import { LanguagePicker } from "./LanguagePicker";
import { ThemeToggle } from "./ThemeToggle";

interface TopBarProps {
  matchingCount: number;
  poolReachable: boolean;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onOpenSecurity: () => void;
  onLogoClick?: () => void;
}

export function VesperStar({ className = "w-3 h-3" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      className={`text-wax shrink-0 ${className}`}
    >
      <path d="M8 0.8L9.7 6.3L15.2 8L9.7 9.7L8 15.2L6.3 9.7L0.8 8L6.3 6.3L8 0.8Z" />
    </svg>
  );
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
    <header className="w-full shrink-0 z-20 px-3 sm:px-6 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-5 pb-1">
      <nav className="max-w-6xl mx-auto flex items-center justify-between gap-1.5 sm:gap-3 bg-linen/90 backdrop-blur-md border border-hairline rounded-full px-2.5 sm:px-5 py-2 sm:py-2.5 shadow-[var(--v-card-shadow)]">
        <button
          type="button"
          onClick={onLogoClick}
          className="flex items-center gap-1.5 sm:gap-2 shrink-0 group focus:outline-none cursor-pointer"
          aria-label={t("homeAria")}
        >
          <span className="font-serif text-[19px] sm:text-[23px] leading-none tracking-[-0.02em] text-ink lowercase font-medium">
            vesper
          </span>
          <VesperStar className="w-2.5 h-2.5 sm:w-3 sm:h-3 transition-transform duration-300 group-hover:rotate-45 group-hover:scale-110" />
        </button>

        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <div
            className="flex items-center gap-1.5 sm:gap-2 px-1.5 sm:px-3 py-1 rounded-full bg-linen-subtle/80 border border-hairline whitespace-nowrap"
            title={`${statusLabel} — ${t("poolTooltip")}`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                poolReachable ? "bg-twilight animate-pulse" : "bg-wax animate-pulse"
              }`}
            />
            <span className="sr-only sm:not-sr-only font-mono text-[11px] tracking-[0.02em] text-slate tabular-nums">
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
            className="flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full text-slate hover:text-ink hover:bg-tint/70 border border-transparent hover:border-hairline transition-colors duration-150 cursor-pointer active:scale-95 shrink-0"
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSecurity}
            className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1 sm:py-1.5 rounded-full bg-verdigris-soft border border-verdigris/25 hover:border-verdigris/50 text-verdigris text-[11px] sm:text-[12px] font-mono transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ShieldCheck className="hidden sm:block w-3.5 h-3.5 shrink-0" />
            <span className="max-w-[68px] sm:max-w-none truncate">{t("securityButton")}</span>
          </button>

          <ThemeToggle />
        </div>
      </nav>
    </header>
  );
}
