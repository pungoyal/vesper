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
      <nav className="max-w-6xl mx-auto flex items-center justify-between gap-1.5 sm:gap-3 vesper-card rounded-full px-3 sm:px-5 py-2 sm:py-2.5">
        <button
          type="button"
          onClick={onLogoClick}
          className="flex items-center gap-2 shrink-0 group rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-wax/50 cursor-pointer"
          aria-label={t("homeAria")}
        >
          <span className="w-7 h-7 rounded-full bg-wax-soft border border-wax/25 flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-105">
            <VesperStar className="w-3 h-3 transition-transform duration-300 group-hover:rotate-45" />
          </span>
          <span className="font-serif text-[20px] sm:text-[22px] leading-none tracking-[-0.02em] text-ink lowercase font-medium">
            vesper
          </span>
        </button>

        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <div
            className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1 rounded-full bg-paper/45 border border-hairline whitespace-nowrap"
            title={`${statusLabel} — ${t("poolTooltip")}`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                poolReachable
                  ? "bg-verdigris vesper-verdigris-glow animate-pulse"
                  : "bg-wax animate-pulse"
              }`}
            />
            <span className="sr-only sm:not-sr-only text-[11.5px] text-slate tabular-nums">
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
            title={t("securityButton")}
            className="inline-flex items-center justify-center gap-1.5 w-7 h-7 sm:w-auto sm:h-auto sm:px-3.5 sm:py-1.5 rounded-full bg-wax-soft border border-wax/25 hover:border-wax/55 text-ink text-[12px] font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-wax shrink-0" />
            <span className="sr-only sm:not-sr-only">{t("securityButton")}</span>
          </button>

          <ThemeToggle />
        </div>
      </nav>
    </header>
  );
}
