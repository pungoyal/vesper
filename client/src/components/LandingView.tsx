import { useEffect } from "react";
import { Check, Feather, ShieldCheck } from "lucide-react";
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
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (modalOpen) return;
      if (e.key === "Enter" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === "BUTTON" || tag === "A") return;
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

      <main className="relative flex-1 flex items-center justify-center px-6 py-16 vesper-hero-halo">
        <div className="w-full max-w-[680px] mx-auto flex flex-col items-center text-center">
          <button
            type="button"
            onClick={onOpenSecurity}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#34D399]/[0.08] border border-[#34D399]/25 hover:border-[#34D399]/45 transition-colors duration-200 mb-8 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#34D399]" />
            <span className="font-mono text-[11px] tracking-[0.06em] text-[#34D399] uppercase">
              P2P · ECDH AES-256 · ZERO LOGS
            </span>
          </button>

          <h1 className="font-serif text-[36px] sm:text-[52px] leading-[1.14] tracking-[-0.02em] font-normal text-[#F3F2EE] mb-5">
            Speak freely with a <em className="italic font-normal text-[#F3F2EE]">stranger.</em>
          </h1>

          <p className="text-[15px] sm:text-[16px] leading-[1.6] text-[#8A8F9B] max-w-lg mb-10">
            Direct browser-to-browser text or burn-after-reading notes. No accounts, no history,
            nothing saved.
          </p>

          {/* Dual CTAs: Live P2P Chat + Asynchronous Dead-Drop Note */}
          <div className="flex flex-wrap items-center justify-center gap-3.5">
            <button
              type="button"
              onClick={onStartMatch}
              className="group inline-flex items-center gap-3.5 pl-7 pr-5 py-3.5 rounded-full bg-[#E6A960] text-[#090A0D] hover:bg-[#F4BE7C] transition-all duration-200 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E6A960]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#090A0D] cursor-pointer shadow-[0_0_32px_-8px_rgba(230,169,96,0.45)]"
            >
              <span className="text-[15px] font-medium tracking-[-0.01em]">Meet a Stranger</span>
              <kbd className="hidden sm:inline-flex items-center justify-center px-2 py-0.5 rounded bg-[#090A0D]/15 font-mono text-[11px] text-[#090A0D]/80">
                Enter
              </kbd>
            </button>

            <button
              type="button"
              onClick={onOpenNotes}
              className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-full bg-[#12141A]/90 border border-white/[0.11] hover:border-[#E6A960]/45 hover:bg-[#16181F] text-[#F3F2EE] transition-all duration-200 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E6A960]/40 cursor-pointer"
            >
              <Feather className="w-4 h-4 text-[#E6A960]" />
              <span className="text-[15px] font-medium tracking-[-0.01em]">Leave a Message</span>
              {notesWaiting && (
                <span
                  className="w-1.5 h-1.5 rounded-full bg-[#34D399] vesper-emerald-glow"
                  title="Unread stranger notes are waiting in the vault"
                />
              )}
            </button>
          </div>

          {/* Opt-in privacy-first preferences (off by default, RAM only) */}
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              role="switch"
              aria-checked={shareAtmosphere}
              onClick={onToggleShareAtmosphere}
              title="Optional: share coarse region & 15m-rounded local time (derived from browser timezone — never reads IP or city)"
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-[12px] transition-colors duration-150 cursor-pointer ${
                shareAtmosphere
                  ? "bg-[#E6A960]/[0.09] border-[#E6A960]/35 text-[#F3F2EE]"
                  : "bg-transparent border-white/[0.08] text-[#8A8F9B] hover:border-white/[0.16] hover:text-[#C5C8D0]"
              }`}
            >
              <span
                className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center transition-colors ${
                  shareAtmosphere
                    ? "bg-[#E6A960] border-[#E6A960] text-[#090A0D]"
                    : "border-white/25"
                }`}
              >
                {shareAtmosphere && <Check className="w-2.5 h-2.5 stroke-[3]" />}
              </span>
              <span>Share coarse region &amp; local time</span>
            </button>

            {turnAvailable && (
              <button
                type="button"
                role="switch"
                aria-checked={relayOnly}
                onClick={onToggleRelayOnly}
                title="Route WebRTC via TURN relay so your IP is never exposed to the stranger"
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-[12px] transition-colors duration-150 cursor-pointer ${
                  relayOnly
                    ? "bg-[#34D399]/[0.1] border-[#34D399]/35 text-[#34D399]"
                    : "bg-transparent border-white/[0.08] text-[#8A8F9B] hover:border-white/[0.16] hover:text-[#C5C8D0]"
                }`}
              >
                <span
                  className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center transition-colors ${
                    relayOnly
                      ? "bg-[#34D399] border-[#34D399] text-[#090A0D]"
                      : "border-white/25"
                  }`}
                >
                  {relayOnly && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                </span>
                <span>Hide IP via TURN relay</span>
              </button>
            )}
          </div>
        </div>
      </main>

      <footer className="w-full shrink-0 border-t border-white/[0.06] bg-[#0B0C10]/85">
        <div className="max-w-5xl mx-auto px-6 py-5 grid grid-cols-1 md:grid-cols-3 gap-5 md:gap-6">
          <div className="flex flex-col gap-0.5">
            <span className="text-[14px] font-medium text-[#F3F2EE]">Direct P2P Tunnel</span>
            <span className="text-[13px] text-[#8A8F9B]">Signaling drops once connected</span>
          </div>
          <div className="flex flex-col gap-0.5 md:items-center md:text-center">
            <span className="text-[14px] font-medium text-[#F3F2EE]">Verified E2E Crypto</span>
            <span className="text-[13px] text-[#8A8F9B]">Ephemeral keys &amp; 256B padding</span>
          </div>
          <div className="flex flex-col gap-0.5 md:items-end md:text-right">
            <span className="text-[14px] font-medium text-[#F3F2EE]">Burn-After-Reading</span>
            <span className="text-[13px] text-[#8A8F9B]">Chats &amp; notes live only in RAM</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
