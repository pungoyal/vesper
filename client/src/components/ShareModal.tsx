import { Check, Copy, Download, Share2, ShieldCheck, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "../i18n";
import type { TimelineItem } from "../p2p/protocol";
import {
  buildTwitterIntentUrl,
  buildWhatsAppIntentUrl,
  canCopyImageToClipboard,
  canNativeShareFiles,
  canvasToPngBlob,
  type RenderedCard,
  renderChatCard,
  renderNoteCard,
  resolveShareHost,
  type ShareFormat,
  selectDefaultMessageIds,
} from "../share/renderCard";

export type ShareSource =
  | {
      kind: "chat";
      items: TimelineItem[];
      atmosphereLabel: string | null;
    }
  | {
      kind: "note";
      text: string;
      atmosphereLabel: string | null;
      ageLabel: string | null;
    };

interface ShareModalProps {
  open: boolean;
  source: ShareSource | null;
  onClose: () => void;
}

function XLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" className={className}>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function WhatsAppLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" className={className}>
      <path d="M12.03 2C6.51 2 2.02 6.48 2.02 12c0 1.97.57 3.89 1.65 5.54L2 22l4.6-1.58A9.96 9.96 0 0 0 12.03 22c5.52 0 10-4.48 10-10S17.55 2 12.03 2m5.81 14.14c-.24.68-1.42 1.3-1.97 1.38-.5.07-1.14.1-1.84-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.29-5.06-4.49-.15-.2-1.21-1.61-1.21-3.07s.76-2.18 1.03-2.48c.27-.3.59-.37.79-.37h.57c.18 0 .43-.07.67.51.24.59.84 2.04.91 2.19.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.38-.44.51-.15.15-.3.31-.13.61.17.3.77 1.27 1.66 2.06 1.14 1.02 2.1 1.33 2.4 1.48.3.15.47.12.64-.07.17-.2.74-.86.94-1.16.2-.3.39-.25.67-.15.27.1 1.73.82 2.03.97.3.15.49.22.57.34.07.12.07.72-.17 1.4" />
    </svg>
  );
}

export function ShareModal({ open, source, onClose }: ShareModalProps) {
  const { locale, meta, t } = useI18n();
  const [format, setFormat] = useState<ShareFormat>("auto");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showVibe, setShowVibe] = useState(true);
  const [showTimestamps, setShowTimestamps] = useState(false);
  const [rendered, setRendered] = useState<RenderedCard | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [copiedState, setCopiedState] = useState(false);
  const [downloadedState, setDownloadedState] = useState(false);

  const statusTimerRef = useRef<number | null>(null);
  const wasOpenRef = useRef(false);
  const nativeShareAvailable = useMemo(() => canNativeShareFiles(), []);
  const clipboardAvailable = useMemo(() => canCopyImageToClipboard(), []);
  const hostLabel = useMemo(() => resolveShareHost(), []);

  // Reset smart defaults only when transitioning closed -> open
  useEffect(() => {
    if (open && !wasOpenRef.current && source) {
      setFormat("auto");
      setShowVibe(Boolean(source.atmosphereLabel));
      setShowTimestamps(false);
      setStatusMessage(null);
      setCopiedState(false);
      setDownloadedState(false);
      if (source.kind === "chat") {
        setSelectedIds(selectDefaultMessageIds(source.items));
      } else {
        setSelectedIds([]);
      }
    }
    wasOpenRef.current = open;
  }, [open, source]);

  // Clean up status timers and dereference preview data URL on close
  useEffect(() => {
    if (!open) {
      setRendered(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current);
      }
    };
  }, []);

  const flashStatus = useCallback((msg: string) => {
    setStatusMessage(msg);
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
    }
    statusTimerRef.current = window.setTimeout(() => {
      setStatusMessage(null);
      setCopiedState(false);
      setDownloadedState(false);
      statusTimerRef.current = null;
    }, 4000);
  }, []);

  const selectedItems = useMemo(() => {
    if (source?.kind !== "chat") return [];
    const idSet = new Set(selectedIds);
    const filtered = source.items.filter((m) => idSet.has(m.id));
    return filtered.length > 0 ? filtered : source.items.slice(-1);
  }, [selectedIds, source]);

  const cardLabels = useMemo(
    () => ({
      you: t("shareCardYou"),
      stranger: t("shareCardStranger"),
      footer: t("shareCardFooter"),
      noteMeta: t("shareCardNoteMeta"),
      e2eBadge: t("e2eVerifiedShort"),
      blindReveal: t("ritualBlindReveal"),
      threeWordStory: t("ritualThreeWordStory"),
      sharedCanvas: t("ritualSharedCanvas"),
      sameWavelength: t("ritualSameWavelength"),
      differentWorlds: t("ritualDifferentWorlds"),
    }),
    [t],
  );

  // Render crisp PNG locally in browser RAM whenever options change
  useEffect(() => {
    if (!open || !source) return;
    let cancelled = false;

    const run = async () => {
      const atmo = showVibe ? source.atmosphereLabel : null;
      const result =
        source.kind === "chat"
          ? await renderChatCard({
              items: selectedItems,
              format,
              atmosphereLabel: atmo,
              showTimestamps,
              locale,
              dir: meta.dir,
              hostLabel,
              labels: cardLabels,
            })
          : await renderNoteCard({
              text: source.text,
              atmosphereLabel: atmo,
              ageLabel: source.ageLabel,
              format,
              dir: meta.dir,
              hostLabel,
              labels: cardLabels,
            });

      if (!cancelled) {
        setRendered(result);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [
    cardLabels,
    format,
    hostLabel,
    locale,
    meta.dir,
    open,
    selectedItems,
    showTimestamps,
    showVibe,
    source,
  ]);

  const fileName = source?.kind === "note" ? "vesper-note.png" : "vesper-chat.png";

  const triggerDownload = useCallback(async () => {
    if (!rendered) return;
    const blob = await canvasToPngBlob(rendered.canvas);
    const url = URL.createObjectURL(blob);
    try {
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } finally {
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    setDownloadedState(true);
    flashStatus(t("shareDownloaded"));
  }, [fileName, flashStatus, rendered, t]);

  const copyImageToClipboard = useCallback(async (): Promise<boolean> => {
    if (!rendered || !clipboardAvailable) return false;
    try {
      const blob = await canvasToPngBlob(rendered.canvas);
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      setCopiedState(true);
      flashStatus(t("shareCopied"));
      return true;
    } catch {
      return false;
    }
  }, [clipboardAvailable, flashStatus, rendered, t]);

  const handleNativeShare = useCallback(async () => {
    if (!rendered) return;
    try {
      const blob = await canvasToPngBlob(rendered.canvas);
      const file = new File([blob], fileName, { type: "image/png" });
      await navigator.share({
        files: [file],
        title: "vesper",
      });
    } catch (err) {
      if ((err as Error | undefined)?.name === "AbortError") return;
      await triggerDownload();
    }
  }, [fileName, rendered, triggerDownload]);

  const handleSocialLaunch = useCallback(
    async (app: "X" | "WhatsApp") => {
      if (!rendered) return;

      // Mobile browsers with Web Share Level 2 can attach the PNG directly into WhatsApp/X
      if (nativeShareAvailable) {
        await handleNativeShare();
        return;
      }

      // Desktop: copy PNG to clipboard (or download fallback) first, then open composer
      const copied = await copyImageToClipboard();
      if (copied) {
        flashStatus(t("sharePasteHint", { app }));
      } else {
        await triggerDownload();
        flashStatus(t("shareSavedHint", { app }));
      }

      const url =
        app === "X" ? buildTwitterIntentUrl(hostLabel) : buildWhatsAppIntentUrl(hostLabel);
      window.open(url, "_blank", "noopener,noreferrer");
    },
    [
      copyImageToClipboard,
      flashStatus,
      handleNativeShare,
      hostLabel,
      nativeShareAvailable,
      rendered,
      t,
      triggerDownload,
    ],
  );

  const toggleMessageId = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        // Keep at least one message selected so the card is never empty
        if (prev.length <= 1) return prev;
        return prev.filter((item) => item !== id);
      }
      return [...prev, id];
    });
  };

  if (!open || !source) return null;

  const totalMessages = source.kind === "chat" ? source.items.length : 0;

  const describeItem = (item: TimelineItem): { tag: string; isAmber: boolean; preview: string } => {
    switch (item.kind) {
      case "message":
        return {
          tag: item.sender === "me" ? t("shareCardYou") : t("shareCardStranger"),
          isAmber: item.sender === "me",
          preview: item.text,
        };
      case "question":
        return { tag: t("ritualQuestionDeck"), isAmber: true, preview: item.prompt };
      case "dilemma":
        return {
          tag: t("ritualBlindReveal"),
          isAmber: false,
          preview: `${item.optionA} / ${item.optionB}`,
        };
      case "story":
        return {
          tag: t("ritualThreeWordStory"),
          isAmber: false,
          preview: item.segments.map((s) => s.text).join(" "),
        };
      case "artwork":
        return { tag: t("ritualSharedCanvas"), isAmber: true, preview: item.prompt };
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-5">
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-sm animate-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("shareScreenshotTitle")}
        className="relative z-10 w-full max-w-[900px] max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2.5rem)] rounded-2xl bg-[#12141A] border border-white/[0.1] shadow-[0_32px_90px_-16px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden animate-panel-in"
      >
        {/* Modal Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-white/[0.07]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-full bg-[#E6A960]/12 border border-[#E6A960]/30 flex items-center justify-center shrink-0">
              <Share2 className="w-3.5 h-3.5 text-[#E6A960]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[15px] sm:text-[16px] font-medium text-[#F3F2EE] truncate">
                {t("shareScreenshotTitle")}
              </h2>
              <p className="font-mono text-[10.5px] text-[#34D399]/90 flex items-center gap-1 truncate">
                <ShieldCheck className="w-3 h-3 shrink-0" />
                <span className="truncate">{t("sharePrivacyNote")}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t("shareCloseAria")}
            className="flex items-center justify-center w-8 h-8 rounded-full text-[#8A8F9B] hover:text-[#F3F2EE] hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body: Live Preview + Controls */}
        <div className="flex-1 min-h-0 overflow-y-auto vesper-scroll grid grid-cols-1 lg:grid-cols-[1.12fr_0.88fr]">
          {/* Preview Stage */}
          <div className="bg-[#090A0D]/90 p-3.5 sm:p-5 flex flex-col items-center justify-center gap-2.5 border-b lg:border-b-0 lg:border-e border-white/[0.07]">
            {rendered ? (
              <img
                src={rendered.dataUrl}
                alt={t("shareScreenshotTitle")}
                className="max-w-full max-h-[28dvh] sm:max-h-[42dvh] lg:max-h-[58dvh] w-auto h-auto rounded-xl border border-white/[0.08] shadow-2xl object-contain"
              />
            ) : (
              <div className="w-full h-48 rounded-xl bg-[#12141A] border border-white/[0.06] animate-pulse" />
            )}

            {rendered?.truncated && (
              <p className="font-mono text-[11px] text-[#E6A960]/90 text-center">
                {t("shareOverflowHint")}
              </p>
            )}
          </div>

          {/* Controls & Share Actions */}
          <div className="flex flex-col justify-between min-w-0">
            <div className="p-4 sm:p-5 flex flex-col gap-3.5 sm:gap-4">
              {/* Aspect Ratio Presets */}
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#0D0E12] border border-white/[0.07]">
                {(
                  [
                    ["auto", t("shareFormatAuto")],
                    ["square", t("shareFormatSquare")],
                    ["story", t("shareFormatStory")],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setFormat(value)}
                    aria-pressed={format === value}
                    className={`py-2 px-2 rounded-lg text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      format === value
                        ? "bg-[#E6A960]/16 text-[#F4BE7C] border border-[#E6A960]/35"
                        : "text-[#8A8F9B] hover:text-[#F3F2EE] border border-transparent"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Privacy & Display Toggles */}
              {(source.atmosphereLabel || source.kind === "chat") && (
                <div className="flex flex-wrap items-center gap-2">
                  {source.atmosphereLabel && (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={showVibe}
                      onClick={() => setShowVibe((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border font-mono text-[11px] transition-colors cursor-pointer ${
                        showVibe
                          ? "bg-[#E6A960]/[0.1] border-[#E6A960]/35 text-[#F4BE7C]"
                          : "bg-[#0D0E12] border-white/[0.08] text-[#8A8F9B]"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          showVibe ? "bg-[#E6A960]" : "bg-[#666B77]"
                        }`}
                      />
                      <span>{t("shareShowVibe")}</span>
                    </button>
                  )}

                  {source.kind === "chat" && (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={showTimestamps}
                      onClick={() => setShowTimestamps((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border font-mono text-[11px] transition-colors cursor-pointer ${
                        showTimestamps
                          ? "bg-[#E6A960]/[0.1] border-[#E6A960]/35 text-[#F4BE7C]"
                          : "bg-[#0D0E12] border-white/[0.08] text-[#8A8F9B]"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          showTimestamps ? "bg-[#E6A960]" : "bg-[#666B77]"
                        }`}
                      />
                      <span>{t("shareShowTime")}</span>
                    </button>
                  )}
                </div>
              )}

              {/* Selective Message Picker (Chat Mode) */}
              {source.kind === "chat" && totalMessages > 1 && (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-[#8A8F9B]">
                      {t("shareSelectMessages", {
                        selected: selectedItems.length,
                        total: totalMessages,
                      })}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {totalMessages > 6 && (
                        <button
                          type="button"
                          onClick={() => setSelectedIds(selectDefaultMessageIds(source.items))}
                          className="px-2 py-0.5 rounded-md bg-[#0D0E12] border border-white/[0.08] font-mono text-[10.5px] text-[#8A8F9B] hover:text-[#F3F2EE] cursor-pointer"
                        >
                          {t("shareSelectRecent")}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedIds(source.items.map((m) => m.id))}
                        className="px-2 py-0.5 rounded-md bg-[#0D0E12] border border-white/[0.08] font-mono text-[10.5px] text-[#8A8F9B] hover:text-[#F3F2EE] cursor-pointer"
                      >
                        {t("shareSelectAll")}
                      </button>
                    </div>
                  </div>

                  <div className="max-h-36 overflow-y-auto vesper-scroll rounded-xl bg-[#0D0E12] border border-white/[0.07] p-1.5 flex flex-col gap-1">
                    {source.items.map((item) => {
                      const active = selectedIds.includes(item.id);
                      const desc = describeItem(item);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => toggleMessageId(item.id)}
                          aria-pressed={active}
                          className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-start text-[12px] transition-colors cursor-pointer ${
                            active
                              ? "bg-white/[0.06] text-[#F3F2EE]"
                              : "text-[#666B77] hover:bg-white/[0.03]"
                          }`}
                        >
                          <span
                            className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                              active
                                ? "bg-[#E6A960] border-[#E6A960] text-[#090A0D]"
                                : "border-white/[0.15]"
                            }`}
                          >
                            {active && <Check className="w-3 h-3 stroke-[2.75]" />}
                          </span>
                          <span
                            className={`font-mono text-[10px] shrink-0 ${
                              desc.isAmber ? "text-[#E6A960]" : "text-[#8A8F9B]"
                            }`}
                          >
                            {desc.tag}
                          </span>
                          <span dir="auto" className="truncate flex-1 min-w-0">
                            {desc.preview}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Action Buttons (sticky at bottom on mobile for instant 1-tap sharing) */}
            <div className="sticky bottom-0 z-10 bg-[#12141A]/95 backdrop-blur-md px-4 sm:px-5 py-3.5 sm:py-4 flex flex-col gap-2 border-t border-white/[0.07]">
              {statusMessage && (
                <output className="px-3 py-2 rounded-xl bg-[#34D399]/10 border border-[#34D399]/25 font-mono text-[11px] text-[#34D399] text-center animate-fade-in">
                  {statusMessage}
                </output>
              )}

              {/* Primary CTA: Native Share on Mobile, Copy Image on Desktop */}
              {nativeShareAvailable ? (
                <button
                  type="button"
                  disabled={!rendered}
                  onClick={() => void handleNativeShare()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-full bg-[#E6A960] hover:bg-[#F4BE7C] text-[#090A0D] text-[14px] font-medium transition-all active:scale-[0.98] cursor-pointer disabled:opacity-50"
                >
                  <Share2 className="w-4 h-4 shrink-0" />
                  <span>{t("shareNativeButton")}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!rendered}
                  onClick={() => {
                    if (clipboardAvailable) {
                      void copyImageToClipboard().then((ok) => {
                        if (!ok) void triggerDownload();
                      });
                    } else {
                      void triggerDownload();
                    }
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-full bg-[#E6A960] hover:bg-[#F4BE7C] text-[#090A0D] text-[14px] font-medium transition-all active:scale-[0.98] cursor-pointer disabled:opacity-50"
                >
                  {copiedState ? (
                    <Check className="w-4 h-4 shrink-0" />
                  ) : clipboardAvailable ? (
                    <Copy className="w-4 h-4 shrink-0" />
                  ) : (
                    <Download className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {copiedState
                      ? t("shareCopied")
                      : clipboardAvailable
                        ? t("shareCopyImage")
                        : t("shareDownloadPng")}
                  </span>
                </button>
              )}

              {/* Secondary Row: X (Twitter), WhatsApp, Save PNG */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={!rendered}
                  onClick={() => void handleSocialLaunch("X")}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#0D0E12] border border-white/[0.1] hover:border-white/[0.25] text-[12.5px] font-medium text-[#F3F2EE] transition-colors active:scale-[0.98] cursor-pointer disabled:opacity-50"
                >
                  <XLogo className="w-3.5 h-3.5 shrink-0" />
                  <span>X</span>
                </button>

                <button
                  type="button"
                  disabled={!rendered}
                  onClick={() => void handleSocialLaunch("WhatsApp")}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#0D0E12] border border-white/[0.1] hover:border-[#25D366]/45 hover:text-[#4ADE80] text-[12.5px] font-medium text-[#F3F2EE] transition-colors active:scale-[0.98] cursor-pointer disabled:opacity-50"
                >
                  <WhatsAppLogo className="w-4 h-4 shrink-0 text-[#25D366]" />
                  <span className="truncate">WhatsApp</span>
                </button>

                <button
                  type="button"
                  disabled={!rendered}
                  onClick={() => void triggerDownload()}
                  className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#0D0E12] border border-white/[0.1] hover:border-[#E6A960]/45 text-[12.5px] font-medium text-[#C5C8D0] hover:text-[#F3F2EE] transition-colors active:scale-[0.98] cursor-pointer disabled:opacity-50"
                >
                  {downloadedState ? (
                    <Check className="w-3.5 h-3.5 shrink-0 text-[#34D399]" />
                  ) : (
                    <Download className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="truncate">{t("shareDownloadPng")}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
