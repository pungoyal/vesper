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
  type PaperEdition,
  type RenderedCard,
  renderChatCard,
  renderNoteCard,
  resolveShareHost,
  type ShareFormat,
  selectDefaultMessageIds,
} from "../share/renderCard";
import { useTheme } from "../theme";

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
  const { theme } = useTheme();
  const defaultEdition = (): PaperEdition =>
    theme === "paper" ? "linen" : theme === "indigo" ? "indigo" : "obsidian";
  const [format, setFormat] = useState<ShareFormat>("auto");
  const [edition, setEdition] = useState<PaperEdition>(defaultEdition);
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

  useEffect(() => {
    if (open && !wasOpenRef.current && source) {
      setFormat("auto");
      setEdition(theme === "paper" ? "linen" : theme === "indigo" ? "indigo" : "obsidian");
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
  }, [open, source, theme]);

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
      musicLoom: t("ritualMusicLoom"),
      sameWavelength: t("ritualSameWavelength"),
      differentWorlds: t("ritualDifferentWorlds"),
    }),
    [t],
  );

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
              edition,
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
              edition,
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
    edition,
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

      if (nativeShareAvailable) {
        await handleNativeShare();
        return;
      }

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
        if (prev.length <= 1) return prev;
        return prev.filter((item) => item !== id);
      }
      return [...prev, id];
    });
  };

  if (!open || !source) return null;

  const totalMessages = source.kind === "chat" ? source.items.length : 0;

  const describeItem = (item: TimelineItem): { tag: string; isWax: boolean; preview: string } => {
    switch (item.kind) {
      case "message":
        return {
          tag: item.sender === "me" ? t("shareCardYou") : t("shareCardStranger"),
          isWax: item.sender === "me",
          preview: item.text,
        };
      case "question":
        return { tag: t("ritualQuestionDeck"), isWax: true, preview: item.prompt };
      case "dilemma":
        return {
          tag: t("ritualBlindReveal"),
          isWax: false,
          preview: `${item.optionA} / ${item.optionB}`,
        };
      case "story":
        return {
          tag: t("ritualThreeWordStory"),
          isWax: false,
          preview: item.segments.map((s) => s.text).join(" "),
        };
      case "artwork":
        return { tag: t("ritualSharedCanvas"), isWax: true, preview: item.prompt };
      case "music":
        return {
          tag: t("ritualMusicLoom"),
          isWax: true,
          preview: `${item.title} · ${item.bpm} BPM`,
        };
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-2 sm:p-5">
      <div
        className="fixed inset-0 bg-night-inlay/55 backdrop-blur-sm animate-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("shareScreenshotTitle")}
        className="relative z-10 w-full max-w-[920px] max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2.5rem)] rounded-2xl vesper-modal flex flex-col overflow-hidden animate-panel-in"
      >
        {/* Keepsake Atelier Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-hairline">
          <div className="min-w-0">
            <h2 className="font-serif text-[20px] sm:text-[22px] leading-tight text-ink truncate">
              {t("shareScreenshotTitle")}
            </h2>
            <p className="font-mono text-[10.5px] text-verdigris flex items-center gap-1.5 mt-0.5 truncate">
              <ShieldCheck className="w-3 h-3 shrink-0" />
              <span className="truncate">{t("sharePrivacyNote")}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t("shareCloseAria")}
            className="flex items-center justify-center w-8 h-8 rounded-full text-slate hover:text-ink hover:bg-linen-subtle transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body: Live Gallery Print Stage + Print Controls */}
        <div className="flex-1 min-h-0 overflow-y-auto vesper-scroll grid grid-cols-1 lg:grid-cols-[1.12fr_0.88fr]">
          {/* Preview Mat */}
          <div className="bg-linen-subtle/90 p-4 sm:p-6 flex flex-col items-center justify-center gap-2.5 border-b lg:border-b-0 lg:border-e border-hairline">
            {rendered ? (
              <img
                src={rendered.dataUrl}
                alt={t("shareScreenshotTitle")}
                className="max-w-full max-h-[28dvh] sm:max-h-[42dvh] lg:max-h-[58dvh] w-auto h-auto rounded-xl border border-hairline-strong shadow-2xl object-contain"
              />
            ) : (
              <div className="w-full h-48 rounded-xl bg-linen border border-hairline animate-pulse" />
            )}

            {rendered?.truncated && (
              <p className="font-mono text-[11px] text-wax text-center">{t("shareOverflowHint")}</p>
            )}
          </div>

          {/* Print Controls & Actions */}
          <div className="flex flex-col justify-between min-w-0">
            <div className="p-4 sm:p-5 flex flex-col gap-4">
              {/* Format Presets */}
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-linen-subtle border border-hairline">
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
                        ? "bg-ink text-paper"
                        : "text-slate hover:text-ink border border-transparent"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Paper Edition Swatch Toggle */}
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ["obsidian", "Obsidian", "#090A0D", "#E6A960"],
                    ["linen", "Paper", "#F5F0E6", "#C84B31"],
                    ["indigo", "Indigo", "#131C38", "#7997F2"],
                  ] as const
                ).map(([id, label, bg, accent]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={edition === id}
                    onClick={() => setEdition(id)}
                    className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border text-[12px] font-medium transition-colors cursor-pointer ${
                      edition === id
                        ? "bg-linen border-ink text-ink"
                        : "bg-paper border-hairline text-slate hover:text-ink"
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-hairline-strong flex items-center justify-center shrink-0"
                      style={{ backgroundColor: bg }}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: accent }}
                      />
                    </span>
                    <span className="truncate">{label}</span>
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
                          ? "bg-wax-soft border-wax/35 text-ink"
                          : "bg-paper border-hairline text-slate"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${showVibe ? "bg-wax" : "bg-muted"}`}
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
                          ? "bg-wax-soft border-wax/35 text-ink"
                          : "bg-paper border-hairline text-slate"
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          showTimestamps ? "bg-wax" : "bg-muted"
                        }`}
                      />
                      <span>{t("shareShowTime")}</span>
                    </button>
                  )}
                </div>
              )}

              {/* Selective Moments Picker */}
              {source.kind === "chat" && totalMessages > 1 && (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-slate">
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
                          className="px-2 py-0.5 rounded-md bg-paper border border-hairline font-mono text-[10.5px] text-slate hover:text-ink cursor-pointer"
                        >
                          {t("shareSelectRecent")}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedIds(source.items.map((m) => m.id))}
                        className="px-2 py-0.5 rounded-md bg-paper border border-hairline font-mono text-[10.5px] text-slate hover:text-ink cursor-pointer"
                      >
                        {t("shareSelectAll")}
                      </button>
                    </div>
                  </div>

                  <div className="max-h-36 overflow-y-auto vesper-scroll rounded-xl bg-paper border border-hairline p-1.5 flex flex-col gap-1">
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
                              ? "bg-linen-subtle text-ink"
                              : "text-muted hover:bg-linen-subtle/50"
                          }`}
                        >
                          <span
                            className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                              active ? "bg-wax border-wax text-wax-ink" : "border-hairline-strong"
                            }`}
                          >
                            {active && <Check className="w-3 h-3 stroke-[2.75]" />}
                          </span>
                          <span
                            className={`font-mono text-[10px] shrink-0 ${
                              desc.isWax ? "text-wax" : "text-slate"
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

            {/* Action Buttons */}
            <div className="sticky bottom-0 z-10 bg-linen/95 backdrop-blur-md px-4 sm:px-5 py-3.5 sm:py-4 flex flex-col gap-2 border-t border-hairline">
              {statusMessage && (
                <output className="px-3 py-2 rounded-xl bg-verdigris-soft border border-verdigris/30 font-mono text-[11px] text-verdigris text-center animate-fade-in">
                  {statusMessage}
                </output>
              )}

              {nativeShareAvailable ? (
                <button
                  type="button"
                  disabled={!rendered}
                  onClick={() => void handleNativeShare()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-full bg-wax hover:bg-wax-hover text-wax-ink text-[14px] font-medium transition-all active:scale-[0.98] cursor-pointer disabled:opacity-50"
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
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-full bg-wax hover:bg-wax-hover text-wax-ink text-[14px] font-medium transition-all active:scale-[0.98] cursor-pointer disabled:opacity-50"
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

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={!rendered}
                  onClick={() => void handleSocialLaunch("X")}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-paper border border-hairline-strong hover:border-ink/40 text-[12.5px] font-medium text-ink transition-colors active:scale-[0.98] cursor-pointer disabled:opacity-50"
                >
                  <XLogo className="w-3.5 h-3.5 shrink-0" />
                  <span>X</span>
                </button>

                <button
                  type="button"
                  disabled={!rendered}
                  onClick={() => void handleSocialLaunch("WhatsApp")}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-paper border border-hairline-strong hover:border-verdigris/60 text-[12.5px] font-medium text-ink transition-colors active:scale-[0.98] cursor-pointer disabled:opacity-50"
                >
                  <WhatsAppLogo className="w-4 h-4 shrink-0 text-[#25D366]" />
                  <span className="truncate">WhatsApp</span>
                </button>

                <button
                  type="button"
                  disabled={!rendered}
                  onClick={() => void triggerDownload()}
                  className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-paper border border-hairline-strong hover:border-wax/50 text-[12.5px] font-medium text-ink transition-colors active:scale-[0.98] cursor-pointer disabled:opacity-50"
                >
                  {downloadedState ? (
                    <Check className="w-3.5 h-3.5 shrink-0 text-verdigris" />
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
