import { ArrowLeft, ArrowRight, Feather, Flame, Share2, Sparkles } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { chimes } from "../audio/chimes";
import { useI18n } from "../i18n";
import { translateCoarseAge, translateVibe } from "../i18n/helpers";
import {
  buildLocalAtmosphere,
  formatAtmosphere,
  type StrangerAtmosphere,
  sanitizeAtmosphere,
} from "../p2p/atmosphere";
import { LanguagePicker } from "./LanguagePicker";
import { ShareModal, type ShareSource } from "./ShareModal";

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
  const { locale, t } = useI18n();
  const [draft, setDraft] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [burning, setBurning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Strictly in-memory receipt IDs for this tab so drawing never returns your own note.
  const [myReceiptIds, setMyReceiptIds] = useState<string[]>([]);
  const [sealedNotice, setSealedNotice] = useState(false);
  const [revealed, setRevealed] = useState<RevealedNote | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [emptyVaultNotice, setEmptyVaultNotice] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches) {
      textareaRef.current?.focus();
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (shareOpen) {
          setShareOpen(false);
          return;
        }
        onBack();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onBack, shareOpen]);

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
          lang: locale,
        }),
      });

      const data = (await res.json()) as {
        receiptId?: string;
        received?: { text: string; atmosphere: unknown; coarseAge: string } | null;
        error?: string;
      };

      if (!res.ok) {
        setError(data.error ?? t("notesErrorSeal"));
        return;
      }

      if (data.receiptId) {
        setMyReceiptIds((prev) => [...prev.slice(-15), data.receiptId!]);
      }

      setDraft("");
      setSealedNotice(true);
      setBurning(false);
      if (soundEnabled) chimes.playMatched();

      if (data.received && typeof data.received.text === "string") {
        setRevealed({
          text: data.received.text,
          atmosphere: sanitizeAtmosphere(data.received.atmosphere),
          coarseAge: data.received.coarseAge,
        });
      } else {
        setRevealed(null);
        setEmptyVaultNotice(t("notesEmptyAfterSeal"));
      }
    } catch {
      setError(t("notesErrorNetwork"));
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
        body: JSON.stringify({ excludeIds: myReceiptIds, lang: locale }),
      });

      const data = (await res.json()) as {
        note?: { text: string; atmosphere: unknown; coarseAge: string } | null;
        error?: string;
      };

      if (!res.ok) {
        setError(data.error ?? t("notesErrorDraw"));
        return;
      }

      if (data.note && typeof data.note.text === "string") {
        setBurning(false);
        if (soundEnabled) chimes.playIncoming();
        setRevealed({
          text: data.note.text,
          atmosphere: sanitizeAtmosphere(data.note.atmosphere),
          coarseAge: data.note.coarseAge,
        });
      } else {
        setRevealed(null);
        setEmptyVaultNotice(t("notesEmptyVault"));
      }
    } catch {
      setError(t("notesErrorNetwork"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleBurnFromScreen = () => {
    setShareOpen(false);
    setBurning(true);
    window.setTimeout(() => {
      setRevealed(null);
      setSealedNotice(false);
      setEmptyVaultNotice(null);
      setError(null);
      setBurning(false);
    }, 240);
  };

  const revealedAtmo = useMemo(
    () =>
      revealed?.atmosphere
        ? formatAtmosphere(revealed.atmosphere, locale, (v) => translateVibe(v, t))
        : null,
    [locale, revealed?.atmosphere, t],
  );

  const shareSource = useMemo<ShareSource | null>(
    () =>
      revealed
        ? {
            kind: "note",
            text: revealed.text,
            atmosphereLabel: revealedAtmo,
            ageLabel: translateCoarseAge(revealed.coarseAge, t),
          }
        : null,
    [revealed, revealedAtmo, t],
  );

  return (
    <div className="min-h-dvh flex flex-col justify-between bg-[#090A0D] text-[#F3F2EE] animate-fade-in">
      {/* Unified Floating Pill Header */}
      <header className="w-full shrink-0 z-20 px-3 sm:px-6 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-4 pb-1">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-2 sm:gap-3 bg-[#12141A]/80 backdrop-blur-md border border-white/[0.07] rounded-full px-3 sm:px-5 py-2 sm:py-2.5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 sm:gap-2 text-[13px] text-[#8A8F9B] hover:text-[#F3F2EE] transition-colors cursor-pointer shrink-0 py-0.5"
          >
            <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180" />
            <span>{t("backButton")}</span>
            <kbd className="hidden sm:inline-flex px-1.5 py-0.5 rounded bg-[#1A1D26] font-mono text-[10px] text-[#8A8F9B] border border-white/[0.06]">
              Esc
            </kbd>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <span className="font-serif text-[19px] sm:text-[20px] leading-none tracking-[-0.015em] text-[#F3F2EE] lowercase">
              vesper
            </span>
            <span className="hidden sm:inline text-[#666B77]">·</span>
            <span className="hidden sm:inline font-mono text-[11px] text-[#8A8F9B]">
              {t("deadDropTag")}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <LanguagePicker compact />

            <div className="hidden sm:inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1 rounded-full bg-[#34D399]/[0.08] border border-[#34D399]/25 whitespace-nowrap shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-[#34D399] vesper-emerald-glow shrink-0" />
              <span className="font-mono text-[10px] sm:text-[11px] text-[#34D399] tracking-[0.04em]">
                <span className="hidden md:inline">{t("notesBadgeFull")}</span>
                <span className="md:hidden">{t("notesBadgeShort")}</span>
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Dual-Pane Editorial Dead-Drop Canvas */}
      <main className="flex-1 flex items-center justify-center px-3 sm:px-6 py-6 sm:py-10 vesper-hero-halo">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6 items-stretch">
          {/* Left Pane: Compose & Seal */}
          <section className="min-w-0 rounded-2xl bg-[#12141A] border border-white/[0.08] p-5 sm:p-8 flex flex-col justify-between gap-6">
            <div className="flex flex-col gap-5">
              <div className="flex flex-col gap-2">
                <h1 className="font-serif text-[28px] sm:text-[34px] leading-[1.16] tracking-[-0.015em] text-[#F3F2EE]">
                  {t("notesTitle")}
                </h1>
                <p className="text-[14px] leading-[1.6] text-[#8A8F9B]">{t("notesSubtitle")}</p>
              </div>

              <form id="dead-drop-form" onSubmit={handleExchange} className="flex flex-col gap-4">
                <div className="relative">
                  <textarea
                    ref={textareaRef}
                    rows={5}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value.slice(0, MAX_NOTE_CHARS))}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                        e.preventDefault();
                        void handleExchange();
                      }
                    }}
                    placeholder={t("notesPlaceholder")}
                    aria-label={t("notesTextareaAria")}
                    dir="auto"
                    className="w-full rounded-xl bg-[#0D0E12] border border-white/[0.08] focus:border-[#E6A960]/50 outline-none resize-none p-4 pb-8 text-[16px] leading-[1.6] text-[#F3F2EE] placeholder:text-[#666B77] transition-colors vesper-scroll"
                  />
                  <span className="absolute bottom-3 end-3.5 font-mono text-[11px] text-[#666B77] tabular-nums">
                    {draft.length}/{MAX_NOTE_CHARS}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={shareAtmosphere}
                    onClick={onToggleShareAtmosphere}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border font-mono text-[11px] transition-colors cursor-pointer ${
                      shareAtmosphere
                        ? "bg-[#E6A960]/[0.09] border-[#E6A960]/35 text-[#F4BE7C]"
                        : "bg-[#0D0E12] border-white/[0.07] text-[#8A8F9B] hover:border-white/[0.15]"
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        shareAtmosphere ? "bg-[#E6A960]" : "bg-[#666B77]"
                      }`}
                    />
                    <span>
                      {t("notesAttachVibe", {
                        state: shareAtmosphere ? t("stateOn") : t("stateOff"),
                      })}
                    </span>
                  </button>

                  <span className="hidden sm:inline font-mono text-[10px] text-[#666B77]" dir="ltr">
                    ⌘/Ctrl + Enter
                  </span>
                </div>

                {error && (
                  <p role="alert" className="font-mono text-[12px] text-[#F87171]">
                    {error}
                  </p>
                )}
              </form>
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-5 border-t border-white/[0.06]">
              <button
                type="submit"
                form="dead-drop-form"
                disabled={submitting || draft.trim().length === 0}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 sm:py-2.5 rounded-full bg-[#E6A960] hover:bg-[#F4BE7C] disabled:bg-[#1E212B] disabled:text-[#666B77] text-[#090A0D] text-[14px] font-medium transition-all active:scale-[0.98] cursor-pointer disabled:cursor-default"
              >
                <Feather className="w-3.5 h-3.5 shrink-0" />
                <span>{submitting ? t("notesSealing") : t("notesSealExchange")}</span>
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleDrawOnly()}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 sm:py-2.5 rounded-full border border-white/[0.1] hover:border-white/[0.2] text-[13px] text-[#8A8F9B] hover:text-[#F3F2EE] transition-colors cursor-pointer disabled:opacity-50"
              >
                <span>{t("notesReadStranger")}</span>
              </button>
            </div>
          </section>

          {/* Right Pane: Revealed Stranger Note or Calm Empty Envelope */}
          {revealed ? (
            <section
              className={`min-w-0 rounded-2xl vesper-ember-card border border-[#E6A960]/25 p-5 sm:p-8 flex flex-col justify-between gap-6 ${
                burning ? "animate-burn-out" : "animate-panel-in"
              }`}
            >
              <div className="flex flex-col gap-5 sm:gap-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#E6A960]">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    <span>{t("notesFromStranger")}</span>
                  </span>
                  <span className="font-mono text-[11px] text-[#8A8F9B] whitespace-nowrap">
                    {translateCoarseAge(revealed.coarseAge, t)}
                  </span>
                </div>

                <blockquote
                  dir="auto"
                  className="font-serif text-[21px] sm:text-[26px] leading-[1.45] text-[#F3F2EE] whitespace-pre-wrap break-words [overflow-wrap:anywhere] py-1 sm:py-2"
                >
                  &ldquo;{revealed.text}&rdquo;
                </blockquote>
              </div>

              <div className="flex flex-col gap-4">
                <div className="rounded-xl bg-[#0D0E12]/90 border border-white/[0.06] px-4 py-3.5 flex flex-col gap-2">
                  <div className="inline-flex items-center gap-2 font-mono text-[11px] text-[#34D399]">
                    <Flame className="w-3.5 h-3.5 shrink-0" />
                    <span>{t("notesBurnedNotice")}</span>
                  </div>
                  {revealedAtmo && (
                    <span className="self-start px-2.5 py-0.5 rounded-full bg-[#E6A960]/[0.08] border border-[#E6A960]/25 font-mono text-[11px] text-[#E6A960]">
                      {revealedAtmo}
                    </span>
                  )}
                  {sealedNotice && (
                    <span className="font-mono text-[11px] text-[#8A8F9B]">
                      {t("notesSealedNotice")}
                    </span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-between gap-2.5 sm:gap-3">
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setShareOpen(true)}
                      aria-label={t("shareNoteAria")}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-3 sm:py-2.5 rounded-full border border-[#E6A960]/35 bg-[#E6A960]/[0.08] hover:bg-[#E6A960]/15 text-[13px] text-[#F4BE7C] transition-colors cursor-pointer active:scale-95"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>{t("shareButton")}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleBurnFromScreen}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-3 sm:py-2.5 rounded-full border border-white/[0.09] hover:border-[#F87171]/40 hover:bg-[#F87171]/10 text-[13px] text-[#8A8F9B] hover:text-[#FCA5A5] transition-colors cursor-pointer active:scale-95"
                    >
                      <Flame className="w-3.5 h-3.5" />
                      <span>{t("notesBurnFromScreen")}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={onStartChat}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 sm:py-2.5 rounded-full border border-white/[0.1] hover:border-[#E6A960]/45 hover:bg-[#E6A960]/[0.08] text-[13px] text-[#F3F2EE] transition-colors cursor-pointer active:scale-95"
                  >
                    <span>{t("notesMeetLive")}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#E6A960] rtl:rotate-180" />
                  </button>
                </div>
              </div>
            </section>
          ) : (
            <section className="min-w-0 rounded-2xl bg-[#0D0E12]/80 border border-dashed border-white/[0.09] p-5 sm:p-8 flex flex-col items-center justify-center text-center gap-4 min-h-[240px] sm:min-h-[300px]">
              <div className="w-11 h-11 rounded-full bg-[#12141A] border border-white/[0.08] flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-[#E6A960]/80" />
              </div>

              {emptyVaultNotice ? (
                <div className="max-w-sm flex flex-col gap-2.5 animate-fade-in">
                  <h2 className="font-serif text-[22px] text-[#F3F2EE]">
                    {sealedNotice ? t("notesSealedTitle") : t("notesQuietTitle")}
                  </h2>
                  <p className="text-[13px] leading-[1.6] text-[#8A8F9B]">{emptyVaultNotice}</p>
                  <button
                    type="button"
                    onClick={onStartChat}
                    className="mt-2 self-center inline-flex items-center gap-2 px-4 py-2 rounded-full border border-white/[0.1] hover:border-[#E6A960]/45 text-[13px] text-[#C5C8D0] hover:text-[#F3F2EE] transition-colors cursor-pointer"
                  >
                    <span>{t("notesMeetLive")}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#E6A960] rtl:rotate-180" />
                  </button>
                </div>
              ) : (
                <div className="max-w-xs flex flex-col gap-2">
                  <h2 className="font-serif italic text-[22px] text-[#F3F2EE]/85">
                    {t("notesPlaceholderTitle")}
                  </h2>
                  <p className="text-[13px] leading-[1.6] text-[#666B77]">
                    {t("notesPlaceholderDesc")}
                  </p>
                </div>
              )}
            </section>
          )}
        </div>
      </main>

      <ShareModal open={shareOpen} source={shareSource} onClose={() => setShareOpen(false)} />

      <footer className="w-full shrink-0 border-t border-white/[0.05] bg-[#0B0C10]/60 pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 font-mono text-[11px] text-[#666B77] text-center sm:text-start">
          <span>{t("notesFooterLeft")}</span>
          <span>{t("notesFooterRight")}</span>
        </div>
      </footer>
    </div>
  );
}
