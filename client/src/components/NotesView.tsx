import { useEffect, useState } from "react";
import { ArrowLeft, BookOpen, Check, Feather, Flame, Lock, MessageSquare, Sparkles } from "lucide-react";
import {
  buildLocalAtmosphere,
  formatAtmosphere,
  sanitizeAtmosphere,
  type StrangerAtmosphere,
} from "../p2p/atmosphere";
import { chimes } from "../audio/chimes";

interface RevealedNote {
  text: string;
  atmosphere: StrangerAtmosphere | null;
  coarseAge: string;
}

interface NotesViewProps {
  soundEnabled: boolean;
  shareAtmosphere: boolean;
  onToggleShareAtmosphere: () => void;
  onBack: () => void;
  onStartChat: () => void;
}

const MAX_NOTE_CHARS = 600;

export function NotesView({
  soundEnabled,
  shareAtmosphere,
  onToggleShareAtmosphere,
  onBack,
  onStartChat,
}: NotesViewProps) {
  const [draft, setDraft] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Strictly in-memory receipt IDs for this tab so drawing never returns your own note.
  const [myReceiptIds, setMyReceiptIds] = useState<string[]>([]);
  const [sealedNotice, setSealedNotice] = useState(false);
  const [revealed, setRevealed] = useState<RevealedNote | null>(null);
  const [emptyVaultNotice, setEmptyVaultNotice] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onBack();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onBack]);

  const handleExchange = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || submitting) return;

    setSubmitting(true);
    setError(null);
    setEmptyVaultNotice(null);

    try {
      const res = await fetch("/api/notes/exchange", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          text,
          atmosphere: shareAtmosphere ? buildLocalAtmosphere() : null,
          excludeIds: myReceiptIds,
        }),
      });

      const data = (await res.json()) as {
        receiptId?: string;
        received?: { text: string; atmosphere: unknown; coarseAge: string } | null;
        error?: string;
      };

      if (!res.ok) {
        setError(data.error ?? "Could not seal note right now.");
        return;
      }

      if (data.receiptId) {
        setMyReceiptIds((prev) => [...prev.slice(-15), data.receiptId!]);
      }

      setDraft("");
      setSealedNotice(true);
      if (soundEnabled) chimes.playMatched();

      if (data.received && typeof data.received.text === "string") {
        setRevealed({
          text: data.received.text,
          atmosphere: sanitizeAtmosphere(data.received.atmosphere),
          coarseAge: data.received.coarseAge,
        });
      } else {
        setRevealed(null);
        setEmptyVaultNotice(
          "Your note is sealed in RAM for the next stranger. No unread notes were waiting in the vault yet.",
        );
      }
    } catch {
      setError("Network error while reaching the vault.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDrawOnly = async () => {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    setSealedNotice(false);
    setEmptyVaultNotice(null);

    try {
      const res = await fetch("/api/notes/draw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ excludeIds: myReceiptIds }),
      });

      const data = (await res.json()) as {
        note?: { text: string; atmosphere: unknown; coarseAge: string } | null;
        error?: string;
      };

      if (!res.ok) {
        setError(data.error ?? "Could not draw a note right now.");
        return;
      }

      if (data.note && typeof data.note.text === "string") {
        if (soundEnabled) chimes.playIncoming();
        setRevealed({
          text: data.note.text,
          atmosphere: sanitizeAtmosphere(data.note.atmosphere),
          coarseAge: data.note.coarseAge,
        });
      } else {
        setRevealed(null);
        setEmptyVaultNotice(
          "No unread stranger notes are waiting right now — be the first to leave one in the dark.",
        );
      }
    } catch {
      setError("Network error while reaching the vault.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleBurnFromScreen = () => {
    setRevealed(null);
    setSealedNotice(false);
    setEmptyVaultNotice(null);
    setError(null);
  };

  const revealedAtmo = revealed?.atmosphere ? formatAtmosphere(revealed.atmosphere) : null;

  return (
    <div className="min-h-dvh flex flex-col justify-between bg-[#090A0D] text-[#F3F2EE] animate-fade-in">
      <header className="w-full shrink-0 border-b border-white/[0.05] bg-[#0B0C10]/85 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-5 sm:px-6 h-16 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-[14px] text-[#8A8F9B] hover:text-[#F3F2EE] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
            <kbd className="hidden sm:inline-flex px-1.5 py-0.5 rounded bg-[#16181F] font-mono text-[10px] text-[#8A8F9B] border border-white/[0.07]">
              Esc
            </kbd>
          </button>

          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#34D399]/[0.08] border border-[#34D399]/25">
            <Lock className="w-3 h-3 text-[#34D399]" />
            <span className="font-mono text-[11px] text-[#34D399] tracking-[0.04em]">
              <span className="hidden sm:inline">RAM AES-256 VAULT · BURN AFTER READING · 24H TTL</span>
              <span className="sm:hidden">BURN AFTER READING</span>
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-5 sm:px-6 py-10 vesper-hero-halo">
        <div className="w-full max-w-[600px] flex flex-col gap-6">
          {/* Revealed Stranger Note Card */}
          {revealed ? (
            <div className="rounded-2xl bg-[#12141A] border border-[#E6A960]/25 p-6 sm:p-8 flex flex-col gap-6 animate-panel-in">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.06em] text-[#E6A960]">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Note from a stranger</span>
                </span>
                <span className="font-mono text-[11px] text-[#8A8F9B]">{revealed.coarseAge}</span>
              </div>

              <blockquote className="font-serif text-[22px] sm:text-[25px] leading-[1.48] text-[#F3F2EE] whitespace-pre-wrap break-words py-2">
                {revealed.text}
              </blockquote>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/[0.07]">
                <span className="font-mono text-[11px] text-[#34D399]">
                  Burned from vault · Visible only here
                </span>
                {revealedAtmo && (
                  <span className="font-mono text-[11px] text-[#E6A960]/90">{revealedAtmo}</span>
                )}
              </div>

              {sealedNotice && (
                <p className="font-mono text-[11px] text-[#8A8F9B] bg-[#0D0E12] border border-white/[0.06] rounded-xl px-3.5 py-2.5">
                  Your own note is sealed in RAM for the next stranger who arrives.
                </p>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleBurnFromScreen}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#E6A960] hover:bg-[#F4BE7C] text-[#090A0D] text-[14px] font-medium transition-colors cursor-pointer active:scale-95"
                >
                  <Flame className="w-4 h-4" />
                  <span>Burn &amp; Leave Another</span>
                </button>

                <button
                  type="button"
                  onClick={onStartChat}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-white/[0.1] hover:border-white/[0.22] text-[14px] text-[#C5C8D0] hover:text-[#F3F2EE] transition-colors cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Meet a Stranger Live</span>
                </button>
              </div>
            </div>
          ) : (
            /* Compose & Exchange Card */
            <div className="rounded-2xl bg-[#12141A] border border-white/[0.08] p-6 sm:p-8 flex flex-col gap-5 animate-panel-in">
              <div className="flex flex-col gap-2">
                <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.06em] text-[#E6A960]">
                  <Feather className="w-3.5 h-3.5" />
                  <span>Anonymous Dead-Drop</span>
                </div>
                <h1 className="font-serif text-[30px] sm:text-[34px] leading-[1.18] text-[#F3F2EE]">
                  Leave a note for a <em className="italic">stranger.</em>
                </h1>
                <p className="text-[14px] leading-[1.6] text-[#8A8F9B]">
                  Encrypted in volatile memory with an ephemeral key. Delivered once to a future
                  stranger, then burned forever — and you&apos;ll receive one left before you.
                </p>
              </div>

              <form onSubmit={handleExchange} className="flex flex-col gap-4">
                <div className="relative">
                  <textarea
                    rows={5}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value.slice(0, MAX_NOTE_CHARS))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                        e.preventDefault();
                        void handleExchange();
                      }
                    }}
                    placeholder="Write something honest for someone you'll never meet…"
                    aria-label="Your anonymous note for a stranger"
                    autoFocus
                    className="w-full rounded-xl bg-[#0D0E12] border border-white/[0.09] focus:border-[#E6A960]/55 outline-none resize-none p-4 text-[15px] sm:text-[16px] leading-[1.6] text-[#F3F2EE] placeholder:text-[#666B77] transition-colors vesper-scroll"
                  />
                  <span className="absolute bottom-3 right-3.5 font-mono text-[11px] text-[#666B77] tabular-nums">
                    {draft.length}/{MAX_NOTE_CHARS}
                  </span>
                </div>

                {/* Opt-in coarse region & local time */}
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={shareAtmosphere}
                    onClick={onToggleShareAtmosphere}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-[12px] transition-colors cursor-pointer ${
                      shareAtmosphere
                        ? "bg-[#E6A960]/[0.09] border-[#E6A960]/35 text-[#F3F2EE]"
                        : "bg-transparent border-white/[0.08] text-[#8A8F9B] hover:border-white/[0.16]"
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
                    <span>Attach coarse region &amp; local time</span>
                  </button>
                </div>

                {error && (
                  <p role="alert" className="font-mono text-[12px] text-[#F87171]">
                    {error}
                  </p>
                )}

                {emptyVaultNotice && (
                  <div className="rounded-xl bg-[#0D0E12] border border-[#34D399]/25 px-4 py-3 text-[13px] text-[#C5C8D0]">
                    {emptyVaultNotice}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={submitting || draft.trim().length === 0}
                    className="inline-flex items-center gap-2.5 px-6 py-3 rounded-full bg-[#E6A960] hover:bg-[#F4BE7C] disabled:bg-[#1E212B] disabled:text-[#666B77] text-[#090A0D] text-[14px] font-medium transition-all active:scale-[0.98] cursor-pointer disabled:cursor-default"
                  >
                    <Feather className="w-4 h-4" />
                    <span>{submitting ? "Sealing…" : "Seal & Exchange"}</span>
                  </button>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleDrawOnly()}
                    className="inline-flex items-center gap-2 px-4 py-3 rounded-full border border-white/[0.1] hover:border-white/[0.2] text-[13px] text-[#8A8F9B] hover:text-[#F3F2EE] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>Read a stranger&apos;s note</span>
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </main>

      <footer className="w-full shrink-0 border-t border-white/[0.05] bg-[#0B0C10]/60">
        <div className="max-w-5xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[#666B77]">
          <span>Zero disk · Zero accounts · Zero IPs · Self-delivery impossible by design</span>
          <span>Unread notes auto-burn after 24h or restart</span>
        </div>
      </footer>
    </div>
  );
}
