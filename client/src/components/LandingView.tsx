import { useEffect } from "react";
import { ShieldCheck } from "lucide-react";
import { TopBar } from "./TopBar";

interface LandingViewProps {
  onlineCount: number;
  signalingReady: boolean;
  soundEnabled: boolean;
  modalOpen: boolean;
  onToggleSound: () => void;
  onOpenSecurity: () => void;
  onStartMatch: () => void;
}

export function LandingView({
  onlineCount,
  signalingReady,
  soundEnabled,
  modalOpen,
  onToggleSound,
  onOpenSecurity,
  onStartMatch,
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
        onlineCount={onlineCount}
        signalingReady={signalingReady}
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
            Direct browser-to-browser text. No accounts, no history, nothing saved.
          </p>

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
        </div>
      </main>

      <footer className="w-full shrink-0 border-t border-white/[0.06] bg-[#0B0C10]/85">
        <div className="max-w-5xl mx-auto px-6 py-5 grid grid-cols-1 md:grid-cols-3 gap-5 md:gap-6">
          <div className="flex flex-col gap-0.5">
            <span className="text-[14px] font-medium text-[#F3F2EE]">Direct P2P Tunnel</span>
            <span className="text-[13px] text-[#8A8F9B]">Messages never touch a server</span>
          </div>
          <div className="flex flex-col gap-0.5 md:items-center md:text-center">
            <span className="text-[14px] font-medium text-[#F3F2EE]">Verified E2E Crypto</span>
            <span className="text-[13px] text-[#8A8F9B]">Ephemeral keys &amp; visual safety code</span>
          </div>
          <div className="flex flex-col gap-0.5 md:items-end md:text-right">
            <span className="text-[14px] font-medium text-[#F3F2EE]">Zero Footprint</span>
            <span className="text-[13px] text-[#8A8F9B]">Lives only in memory, wiped on exit</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
