import { Volume2, VolumeX } from "lucide-react";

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
  const statusLabel = !poolReachable
    ? "offline"
    : matchingCount > 0
      ? `${matchingCount} in pool`
      : "pool ready";

  return (
    <header className="w-full shrink-0 z-20 px-4 sm:px-6 pt-4 pb-1">
      <nav className="max-w-5xl mx-auto flex items-center justify-between gap-3 bg-[#12141A]/80 backdrop-blur-md border border-white/[0.07] rounded-full px-5 py-2.5">
        <button
          type="button"
          onClick={onLogoClick}
          className="flex items-center gap-2.5 group focus:outline-none cursor-pointer"
          aria-label="Vesper home"
        >
          <span className="w-2 h-2 rounded-full bg-[#E6A960] vesper-ember-glow transition-transform duration-300 group-hover:scale-125" />
          <span className="font-serif text-[21px] leading-none tracking-[-0.015em] text-[#F3F2EE] lowercase">
            vesper
          </span>
        </button>

        <div className="flex items-center gap-2.5 sm:gap-4">
          <div
            className="flex items-center gap-2 px-3 py-1 rounded-full bg-[#0D0E12]/90 border border-white/[0.07]"
            title="Active chats disconnect from signaling; only strangers currently matching appear here"
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                poolReachable
                  ? "bg-[#34D399] vesper-emerald-glow animate-pulse"
                  : "bg-[#E6A960] animate-pulse"
              }`}
            />
            <span className="font-mono text-[11px] tracking-[0.02em] text-[#8A8F9B] tabular-nums">
              {statusLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? "Mute ambient chimes" : "Enable ambient chimes"}
            aria-pressed={soundEnabled}
            title={soundEnabled ? "Sound on" : "Sound muted"}
            className="flex items-center justify-center w-8 h-8 rounded-full text-[#8A8F9B] hover:text-[#F3F2EE] hover:bg-white/[0.06] transition-colors duration-150 cursor-pointer active:scale-95"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenSecurity}
            className="text-[13px] text-[#8A8F9B] hover:text-[#F3F2EE] transition-colors duration-150 cursor-pointer px-1"
          >
            Security
          </button>
        </div>
      </nav>
    </header>
  );
}
