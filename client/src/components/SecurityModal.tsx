import { useEffect } from "react";
import { Flame, GlobeLock, KeyRound, Network, ShieldCheck, X } from "lucide-react";

interface SecurityModalProps {
  open: boolean;
  onClose: () => void;
}

export function SecurityModal({ open, onClose }: SecurityModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/70 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="security-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90dvh] overflow-y-auto vesper-scroll rounded-2xl bg-[#12141A] border border-white/[0.09] p-6 sm:p-8 flex flex-col gap-5 animate-panel-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.06em] text-[#34D399] mb-2">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Privacy-First Architecture</span>
            </div>
            <h2
              id="security-modal-title"
              className="font-serif text-[26px] leading-[1.2] text-[#F3F2EE]"
            >
              How Vesper protects your privacy
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close security details"
            className="p-1.5 rounded-full text-[#8A8F9B] hover:text-[#F3F2EE] hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-col gap-3.5 text-[14px] leading-[1.6] text-[#8A8F9B]">
          <div className="flex gap-3.5 p-3.5 rounded-xl bg-[#0D0E12] border border-white/[0.06]">
            <Network className="w-4 h-4 text-[#E6A960] shrink-0 mt-1" />
            <div>
              <h3 className="text-[#F3F2EE] font-medium text-[14px] mb-0.5">
                Direct WebRTC P2P + Signaling Drop-Off
              </h3>
              <p className="text-[13px]">
                A stateless, zero-log signaling server only pairs two sockets and relays initial
                WebRTC offers. The instant the encrypted P2P channel opens, both browsers{" "}
                <span className="text-[#F3F2EE]/90">disconnect from signaling</span> — the server
                cannot observe messages, typing, or even how long you chatted.
              </p>
            </div>
          </div>

          <div className="flex gap-3.5 p-3.5 rounded-xl bg-[#0D0E12] border border-white/[0.06]">
            <KeyRound className="w-4 h-4 text-[#34D399] shrink-0 mt-1" />
            <div>
              <h3 className="text-[#F3F2EE] font-medium text-[14px] mb-0.5">
                Double E2E Crypto, 256B Padding &amp; Visual SAS
              </h3>
              <p className="text-[13px]">
                Inside WebRTC DTLS, both browsers generate non-extractable{" "}
                <span className="font-mono text-[#F3F2EE]/90">ECDH P-256</span> keys, derive an{" "}
                <span className="font-mono text-[#F3F2EE]/90">AES-256-GCM</span> key via{" "}
                <span className="font-mono text-[#F3F2EE]/90">HKDF-SHA256</span>, pad every frame
                to fixed 256-byte buckets to mask message length, and enforce replay protection.
                Compare the 4-symbol safety code with your stranger to rule out interception.
              </p>
            </div>
          </div>

          <div className="flex gap-3.5 p-3.5 rounded-xl bg-[#0D0E12] border border-white/[0.06]">
            <Flame className="w-4 h-4 text-[#F87171] shrink-0 mt-1" />
            <div>
              <h3 className="text-[#F3F2EE] font-medium text-[14px] mb-0.5">
                Zero Persistence &amp; Zero Third-Party Requests
              </h3>
              <p className="text-[13px]">
                All fonts and assets are self-hosted under a strict Content-Security-Policy. No
                accounts, cookies, localStorage, analytics, camera, or microphone. Keys and messages
                exist only in volatile RAM and are destroyed on exit.
              </p>
            </div>
          </div>

          <div className="flex gap-3.5 p-3.5 rounded-xl bg-[#0D0E12] border border-[#E6A960]/20">
            <GlobeLock className="w-4 h-4 text-[#E6A960] shrink-0 mt-1" />
            <div>
              <h3 className="text-[#F3F2EE] font-medium text-[14px] mb-0.5">
                Honest Notes on P2P IPs &amp; Async Notes
              </h3>
              <p className="text-[13px]">
                Direct WebRTC exposes your public IP to the matched stranger&apos;s browser — use a
                VPN (or TURN relay mode when configured) for IP anonymity. Asynchronous{" "}
                <span className="text-[#F3F2EE]/90">Leave a Message</span> notes cannot be P2P since
                the reader isn&apos;t online yet; they are encrypted in server RAM with an ephemeral
                per-boot AES-256-GCM key, burned on first read, and expire after 24 hours.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-white/[0.07]">
          <span className="font-mono text-[11px] text-[#666B77]">
            Self-Hosted · Strict CSP · 0 Bytes Stored
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full bg-[#1D2029] hover:bg-[#262A36] text-[13px] font-medium text-[#F3F2EE] transition-colors cursor-pointer"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
