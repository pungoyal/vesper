import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCheck,
  Eye,
  EyeOff,
  Flame,
  Keyboard,
  Lock,
  Share2,
  ShieldCheck,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "../i18n";
import type { TranslationKey } from "../i18n/en";
import { translateVibe } from "../i18n/helpers";
import { formatAtmosphere, type StrangerAtmosphere } from "../p2p/atmosphere";
import type { ChatMessage, ConnectionTelemetry, SessionPhase } from "../p2p/protocol";
import { CryptoInspector } from "./CryptoInspector";
import { ShareModal, type ShareSource } from "./ShareModal";

interface ChatViewProps {
  phase: SessionPhase;
  messages: ChatMessage[];
  strangerTyping: boolean;
  strangerAtmosphere: StrangerAtmosphere | null;
  telemetry: ConnectionTelemetry;
  statusNote: TranslationKey | null;
  soundEnabled: boolean;
  verifiedByUser: boolean;
  onToggleSound: () => void;
  onToggleVerified: () => void;
  onSendMessage: (text: string) => Promise<void>;
  onTyping: (active: boolean) => void;
  onNextStranger: () => void;
  onBurn: () => void;
}

const MAX_MESSAGE_LENGTH = 2000;

function formatElapsed(startedAt: number | null, now: number): string {
  if (!startedAt) return "00:00";
  const totalSec = Math.max(0, Math.floor((now - startedAt) / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatTime(ts: number, locale: string): string {
  return new Date(ts).toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ChatView({
  phase,
  messages,
  strangerTyping,
  strangerAtmosphere,
  telemetry,
  statusNote,
  soundEnabled,
  verifiedByUser,
  onToggleSound,
  onToggleVerified,
  onSendMessage,
  onTyping,
  onNextStranger,
  onBurn,
}: ChatViewProps) {
  const { locale, t } = useI18n();
  const [draft, setDraft] = useState("");
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [privacyVeil, setPrivacyVeil] = useState(false);
  const [confirmNext, setConfirmNext] = useState(false);
  const [burningOut, setBurningOut] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [showJumpDown, setShowJumpDown] = useState(false);
  const [viewportHeight, setViewportHeight] = useState<number | null>(null);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const confirmTimerRef = useRef<number | null>(null);
  const isNearBottomRef = useRef(true);
  const lastStrangerCountRef = useRef(0);

  const isConnected = phase === "connected";
  const fp = telemetry.fingerprint;

  // iOS Safari & mobile soft keyboard viewport tracking
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const sync = () => setViewportHeight(Math.round(vv.height));
    sync();
    vv.addEventListener("resize", sync);
    return () => vv.removeEventListener("resize", sync);
  }, []);

  // Background-tab unread title pulse
  useEffect(() => {
    const strangerCount = messages.filter((m) => m.sender === "stranger").length;
    if (strangerCount > lastStrangerCountRef.current && document.hidden) {
      document.title = t("docTitleUnread");
    }
    lastStrangerCountRef.current = strangerCount;
  }, [messages, t]);

  useEffect(() => {
    const clearTitle = () => {
      if (!document.hidden) {
        document.title = t("docTitle");
      }
    };
    document.addEventListener("visibilitychange", clearTitle);
    window.addEventListener("focus", clearTitle);
    return () => {
      document.title = t("docTitle");
      document.removeEventListener("visibilitychange", clearTitle);
      window.removeEventListener("focus", clearTitle);
    };
  }, [t]);

  // Live session timer
  useEffect(() => {
    if (!isConnected || !telemetry.connectedAt) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isConnected, telemetry.connectedAt]);

  // Focus composer smoothly on desktop (fine pointer) so mobile keyboard doesn't pop open unexpectedly
  useEffect(() => {
    if (isConnected && window.matchMedia("(pointer: fine)").matches) {
      textareaRef.current?.focus();
    }
  }, [isConnected]);

  // Clean up confirm-next timer on unmount
  useEffect(() => {
    return () => {
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current);
      }
    };
  }, []);

  // Auto-scroll to bottom on new messages or typing indicator if near bottom
  const scrollToBottom = useCallback((smooth = true) => {
    const el = viewportRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: smooth ? "smooth" : "auto",
    });
    setShowJumpDown(false);
  }, []);

  useEffect(() => {
    if (isNearBottomRef.current) {
      scrollToBottom(true);
    } else if (messages.length > 0) {
      setShowJumpDown(true);
    }
  }, [messages.length, strangerTyping, phase, viewportHeight, scrollToBottom]);

  const handleScroll = () => {
    const el = viewportRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = distance < 100;
    isNearBottomRef.current = near;
    if (near) setShowJumpDown(false);
  };

  const triggerNextAction = useCallback(() => {
    if (!isConnected) {
      setConfirmNext(false);
      onNextStranger();
      return;
    }

    if (confirmNext) {
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current);
        confirmTimerRef.current = null;
      }
      setConfirmNext(false);
      setInspectorOpen(false);
      setShareOpen(false);
      onNextStranger();
      return;
    }

    setConfirmNext(true);
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current);
    }
    confirmTimerRef.current = window.setTimeout(() => {
      setConfirmNext(false);
      confirmTimerRef.current = null;
    }, 3500);
  }, [confirmNext, isConnected, onNextStranger]);

  const handleBurnSmooth = useCallback(() => {
    setShareOpen(false);
    setBurningOut(true);
    window.setTimeout(() => {
      onBurn();
    }, 220);
  }, [onBurn]);

  // Global keyboard ergonomics (Esc ×2 for Next, Enter on disconnect, type-anywhere focus)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (shareOpen) {
        if (e.key === "Escape") {
          e.preventDefault();
          setShareOpen(false);
        }
        return;
      }

      if (e.key === "Escape") {
        e.preventDefault();
        if (shortcutsOpen) {
          setShortcutsOpen(false);
          return;
        }
        if (inspectorOpen) {
          setInspectorOpen(false);
          return;
        }
        if (privacyVeil) {
          setPrivacyVeil(false);
          return;
        }
        triggerNextAction();
        return;
      }

      if (
        !isConnected &&
        e.key === "Enter" &&
        !inspectorOpen &&
        !shortcutsOpen &&
        !e.metaKey &&
        !e.ctrlKey
      ) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== "BUTTON") {
          e.preventDefault();
          onNextStranger();
        }
        return;
      }

      if (
        isConnected &&
        !inspectorOpen &&
        !shortcutsOpen &&
        !privacyVeil &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        e.key.length === 1 &&
        document.activeElement !== textareaRef.current
      ) {
        textareaRef.current?.focus();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    inspectorOpen,
    isConnected,
    onNextStranger,
    privacyVeil,
    shareOpen,
    shortcutsOpen,
    triggerNextAction,
  ]);

  // Auto-resize composer textarea cleanly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 136)}px`;
  }, [draft]);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || !isConnected) return;
    setDraft("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
    await onSendMessage(trimmed);
    scrollToBottom(true);
    textareaRef.current?.focus();
  };

  const handleComposerChange = (value: string) => {
    const bounded = value.slice(0, MAX_MESSAGE_LENGTH);
    setDraft(bounded);
    onTyping(bounded.trim().length > 0);
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const elapsed = formatElapsed(telemetry.connectedAt, now);
  const atmoLabel = useMemo(
    () =>
      strangerAtmosphere
        ? formatAtmosphere(strangerAtmosphere, locale, (v) => translateVibe(v, t))
        : null,
    [locale, strangerAtmosphere, t],
  );
  const shareSource = useMemo<ShareSource | null>(
    () => (messages.length > 0 ? { kind: "chat", messages, atmosphereLabel: atmoLabel } : null),
    [atmoLabel, messages],
  );

  return (
    <div
      style={viewportHeight ? { height: `${viewportHeight}px` } : undefined}
      className={`h-dvh flex flex-col bg-[#090A0D] text-[#F3F2EE] overflow-hidden ${
        burningOut ? "animate-burn-out" : "animate-fade-in"
      }`}
    >
      {/* Responsive Floating Header Bar */}
      <header className="w-full shrink-0 z-20 px-3 sm:px-6 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-4 pb-1">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-1.5 sm:gap-2 bg-[#12141A]/85 backdrop-blur-md border border-white/[0.07] rounded-full px-3 sm:px-5 py-2 sm:py-2.5">
          {/* Left: Brand & Live Status */}
          <div className="flex items-center gap-2 sm:gap-3.5 min-w-0 shrink-0">
            <button
              type="button"
              onClick={handleBurnSmooth}
              title={t("burnHomeTitle")}
              className="flex items-center gap-1.5 sm:gap-2 cursor-pointer hover:opacity-85 transition-opacity shrink-0"
            >
              <span className="w-2 h-2 rounded-full bg-[#E6A960] vesper-ember-glow shrink-0" />
              <span className="font-serif text-[19px] sm:text-[20px] leading-none tracking-[-0.015em] text-[#F3F2EE] lowercase">
                vesper
              </span>
            </button>

            <span className="hidden md:block h-3.5 w-px bg-white/[0.1]" />

            <div className="hidden sm:flex items-center gap-2 min-w-0">
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  isConnected ? "bg-[#34D399] vesper-emerald-glow" : "bg-[#8A8F9B]/50"
                }`}
              />
              <span className="hidden md:inline font-mono text-[11px] text-[#8A8F9B] tabular-nums truncate">
                {isConnected ? t("connectedElapsed", { elapsed }) : t("sessionEnded")}
              </span>
            </div>
          </div>

          {/* Center: Clickable E2E Cryptographic Verification Pill */}
          <button
            type="button"
            onClick={() => setInspectorOpen((prev) => !prev)}
            aria-expanded={inspectorOpen}
            aria-label={t("inspectCryptoAria")}
            dir="ltr"
            className={`flex items-center gap-1 sm:gap-2 px-2 sm:px-3.5 py-1.5 rounded-full border transition-all duration-150 cursor-pointer active:scale-[0.98] whitespace-nowrap shrink-0 ${
              inspectorOpen
                ? "bg-[#34D399]/18 border-[#34D399]/55 text-[#34D399]"
                : "bg-[#34D399]/[0.09] border-[#34D399]/25 hover:border-[#34D399]/45 text-[#34D399]"
            }`}
          >
            {verifiedByUser ? (
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Lock className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="hidden lg:inline font-mono text-[11px] tracking-[0.02em]">
              {verifiedByUser ? t("verifiedShort") : t("e2eVerifiedShort")} ·
            </span>
            <span className="text-[12px] sm:text-[13px] leading-none tracking-[0.04em] sm:tracking-[0.12em]">
              {fp ? fp.emojis.join(" ") : "····"}
            </span>
            {fp && (
              <span className="hidden sm:inline font-mono text-[11px] tracking-[0.04em] opacity-90">
                · {fp.hex}
              </span>
            )}
          </button>

          {/* Right: Share Screenshot, Privacy Veil, Sound Toggle, Next Stranger */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setInspectorOpen(false);
                  setShortcutsOpen(false);
                  setShareOpen(true);
                }}
                aria-label={t("shareScreenshotAria")}
                title={t("shareScreenshotTitle")}
                className="flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full text-[#E6A960] hover:text-[#F4BE7C] bg-[#E6A960]/[0.08] hover:bg-[#E6A960]/15 border border-[#E6A960]/25 transition-colors duration-150 cursor-pointer active:scale-95"
              >
                <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setPrivacyVeil((v) => !v)}
              aria-pressed={privacyVeil}
              aria-label={privacyVeil ? t("privacyVeilDisableAria") : t("privacyVeilEnableAria")}
              title={privacyVeil ? t("privacyVeilRevealTitle") : t("privacyVeilBlurTitle")}
              className={`hidden sm:flex items-center justify-center w-8 h-8 rounded-full transition-colors duration-150 cursor-pointer active:scale-95 ${
                privacyVeil
                  ? "text-[#E6A960] bg-[#E6A960]/12"
                  : "text-[#8A8F9B] hover:text-[#F3F2EE] hover:bg-white/[0.06]"
              }`}
            >
              {privacyVeil ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onToggleSound}
              aria-pressed={soundEnabled}
              aria-label={soundEnabled ? t("soundMuteAria") : t("soundEnableAria")}
              title={soundEnabled ? t("soundOnTitle") : t("soundMutedTitle")}
              className="hidden sm:flex items-center justify-center w-8 h-8 rounded-full text-[#8A8F9B] hover:text-[#F3F2EE] hover:bg-white/[0.06] transition-colors duration-150 cursor-pointer active:scale-95"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setShortcutsOpen((v) => !v)}
              aria-expanded={shortcutsOpen}
              aria-label={t("shortcutsAria")}
              title={t("shortcutsAria")}
              className={`hidden md:flex items-center justify-center w-8 h-8 rounded-full transition-colors duration-150 cursor-pointer active:scale-95 ${
                shortcutsOpen
                  ? "text-[#F3F2EE] bg-white/[0.08]"
                  : "text-[#8A8F9B] hover:text-[#F3F2EE] hover:bg-white/[0.06]"
              }`}
            >
              <Keyboard className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={triggerNextAction}
              className={`sm:ms-1 flex items-center gap-2 px-2.5 sm:px-3.5 py-1.5 rounded-full border transition-all duration-150 active:scale-95 cursor-pointer whitespace-nowrap ${
                confirmNext
                  ? "border-[#E6A960]/65 bg-[#E6A960]/15 text-[#F4BE7C]"
                  : "border-white/[0.1] text-[#C5C8D0] hover:text-[#F4BE7C] hover:border-[#E6A960]/45 hover:bg-[#E6A960]/[0.08]"
              }`}
            >
              <span className="text-[12.5px] sm:text-[13px] font-medium whitespace-nowrap">
                {confirmNext ? (
                  <>
                    <span className="hidden sm:inline">{t("confirmNextLong")}</span>
                    <span className="sm:hidden">{t("confirmNextShort")}</span>
                  </>
                ) : (
                  <>
                    <span className="hidden sm:inline">{t("nextStranger")}</span>
                    <span className="sm:hidden">{t("nextShort")}</span>
                  </>
                )}
              </span>
              {!confirmNext && (
                <kbd className="hidden md:inline-flex font-mono text-[10px] text-[#8A8F9B] px-1.5 py-0.5 rounded bg-[#1A1D26] border border-white/[0.06]">
                  Esc ×2
                </kbd>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Message Stream */}
      <main className="relative flex-1 min-h-0 overflow-hidden">
        <div
          ref={viewportRef}
          onScroll={handleScroll}
          className={`h-full overflow-y-auto vesper-scroll px-4 sm:px-6 py-6 sm:py-8 transition-[filter] duration-300 ${
            privacyVeil ? "blur-md select-none pointer-events-none" : ""
          }`}
        >
          <div
            role="log"
            aria-live="polite"
            aria-relevant="additions"
            className="max-w-[680px] mx-auto flex flex-col"
          >
            {/* Ephemeral Session Banner */}
            <div className="flex flex-col items-center gap-2 mb-7">
              <div className="px-4 py-1.5 rounded-full bg-[#12141A] border border-white/[0.07] font-mono text-[11px] text-[#8A8F9B] text-center">
                <span className="hidden sm:inline">{t("bannerFull")}</span>
                <span className="sm:hidden">{t("bannerShort")}</span>
              </div>

              {atmoLabel && (
                <div className="px-3 py-1 rounded-full bg-[#E6A960]/[0.07] border border-[#E6A960]/20 font-mono text-[11px] text-[#E6A960]/90">
                  {t("strangerBanner", { atmo: atmoLabel })}
                </div>
              )}
            </div>

            {/* Quiet Empty State */}
            {messages.length === 0 && isConnected && (
              <div className="my-16 flex flex-col items-center text-center gap-2 animate-fade-in">
                <p className="font-serif italic text-[22px] text-[#F3F2EE]/85">
                  {t("chatEmptyTitle")}
                </p>
                <p className="text-[13px] text-[#666B77]">{t("chatEmptySub")}</p>
              </div>
            )}

            {/* Grouped Messages */}
            {messages.map((msg, idx) => {
              const prev = messages[idx - 1];
              const next = messages[idx + 1];
              const isMe = msg.sender === "me";
              const sameAsPrev =
                prev?.sender === msg.sender && msg.timestamp - prev.timestamp < 90_000;
              const sameAsNext =
                next?.sender === msg.sender && next.timestamp - msg.timestamp < 90_000;

              const bubbleRounding = isMe
                ? `${sameAsPrev ? "rounded-se-md" : "rounded-se-2xl"} ${sameAsNext ? "rounded-ee-md" : "rounded-ee-sm"} rounded-s-2xl`
                : `${sameAsPrev ? "rounded-ss-md" : "rounded-ss-2xl"} ${sameAsNext ? "rounded-es-md" : "rounded-es-sm"} rounded-e-2xl`;

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col max-w-[85%] sm:max-w-[78%] min-w-0 animate-msg-in ${
                    isMe ? "self-end items-end" : "self-start items-start"
                  } ${sameAsPrev ? "mt-1" : idx === 0 ? "mt-0" : "mt-5"}`}
                >
                  <div
                    dir="auto"
                    className={`max-w-full px-4 sm:px-5 py-3 sm:py-3.5 text-[15px] sm:text-[16px] leading-[1.6] text-[#F3F2EE] whitespace-pre-wrap break-words [overflow-wrap:anywhere] ${bubbleRounding} ${
                      isMe
                        ? "bg-[#E6A960]/[0.09] border border-[#E6A960]/[0.24]"
                        : "bg-[#12141A] border border-white/[0.07]"
                    }`}
                  >
                    {msg.text}
                  </div>

                  {!sameAsNext && (
                    <div className="flex items-center gap-1.5 mt-1.5 px-1">
                      <span className="font-mono text-[11px] text-[#666B77] tabular-nums">
                        {formatTime(msg.timestamp, locale)}
                      </span>
                      {isMe &&
                        (msg.delivered ? (
                          <CheckCheck
                            className="w-3.5 h-3.5 text-[#34D399]"
                            aria-label={t("deliveredAria")}
                          />
                        ) : (
                          <Check
                            className="w-3.5 h-3.5 text-[#666B77]"
                            aria-label={t("sentAria")}
                          />
                        ))}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Breathing Typing Indicator */}
            {strangerTyping && isConnected && (
              <div className="flex items-center gap-2.5 mt-5 px-1.5 py-1 text-[#8A8F9B] animate-fade-in">
                <div className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#8A8F9B] animate-dot-1" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#8A8F9B] animate-dot-2" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#8A8F9B] animate-dot-3" />
                </div>
                <span className="text-[13px] italic text-[#8A8F9B]">{t("strangerTyping")}</span>
              </div>
            )}

            {/* Dignified Disconnect Notice */}
            {!isConnected && (
              <div className="mt-8 mb-4 flex flex-col items-center gap-3 animate-fade-in">
                <div className="px-4 py-2 rounded-full bg-[#12141A] border border-white/[0.08] font-mono text-[11px] text-[#8A8F9B] text-center">
                  {t(statusNote ?? "defaultDisconnectNote")}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Privacy Veil Overlay */}
        {privacyVeil && (
          <div className="absolute inset-0 z-20 flex items-center justify-center p-6 animate-fade-in">
            <button
              type="button"
              onClick={() => setPrivacyVeil(false)}
              className="flex items-center gap-2.5 px-5 py-2.5 rounded-full bg-[#12141A]/95 border border-white/[0.12] hover:border-[#E6A960]/45 text-[13px] text-[#F3F2EE] shadow-xl cursor-pointer transition-colors"
            >
              <EyeOff className="w-4 h-4 text-[#E6A960] shrink-0" />
              <span>{t("privacyVeilActive")}</span>
            </button>
          </div>
        )}

        {/* Jump to latest pill when scrolled up */}
        {showJumpDown && !privacyVeil && (
          <button
            type="button"
            onClick={() => scrollToBottom(true)}
            className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#16181F]/95 border border-white/[0.12] text-[12px] text-[#F3F2EE] hover:border-[#E6A960]/40 transition-colors cursor-pointer shadow-lg animate-fade-in"
          >
            <ArrowDown className="w-3.5 h-3.5 text-[#E6A960]" />
            <span>{t("latestMessages")}</span>
          </button>
        )}
      </main>

      {/* Cryptographic Inspector Popover / Sheet */}
      <CryptoInspector
        open={inspectorOpen}
        telemetry={telemetry}
        strangerAtmosphere={strangerAtmosphere}
        verifiedByUser={verifiedByUser}
        privacyVeil={privacyVeil}
        soundEnabled={soundEnabled}
        elapsed={elapsed}
        onToggleVerified={onToggleVerified}
        onTogglePrivacyVeil={() => setPrivacyVeil((v) => !v)}
        onToggleSound={onToggleSound}
        onBurn={handleBurnSmooth}
        onClose={() => setInspectorOpen(false)}
      />

      {/* Share Screenshot Modal */}
      <ShareModal open={shareOpen} source={shareSource} onClose={() => setShareOpen(false)} />

      {/* Quiet Keyboard Shortcuts Popover */}
      {shortcutsOpen && (
        <>
          <div
            className="fixed inset-0 z-30"
            onClick={() => setShortcutsOpen(false)}
            aria-hidden="true"
          />
          <aside
            role="dialog"
            aria-label={t("shortcutsAria")}
            className="fixed z-40 end-6 top-[76px] w-64 rounded-2xl bg-[#16181F]/95 backdrop-blur-xl border border-white/[0.1] p-4 flex flex-col gap-2.5 shadow-2xl animate-panel-in"
          >
            <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#666B77]">
              {t("shortcutsHeading")}
            </span>
            {[
              [t("shortcutSend"), "Enter"],
              [t("shortcutNewline"), "Shift + Enter"],
              [t("shortcutNext"), "Esc ×2"],
              [t("shortcutClose"), "Esc"],
            ].map(([label, keys]) => (
              <div key={label} className="flex items-center justify-between text-[12px]">
                <span className="text-[#C5C8D0]">{label}</span>
                <kbd
                  dir="ltr"
                  className="px-1.5 py-0.5 rounded bg-[#0D0E12] border border-white/[0.08] font-mono text-[10px] text-[#8A8F9B]"
                >
                  {keys}
                </kbd>
              </div>
            ))}
          </aside>
        </>
      )}

      {/* Bottom Floating Composer or Disconnected Action Bar */}
      <footer className="w-full shrink-0 px-3 sm:px-6 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-6 pt-2 z-20">
        {isConnected ? (
          <form
            onSubmit={handleSubmit}
            className="max-w-[680px] mx-auto flex items-end gap-2.5 sm:gap-3 bg-[#12141A] border border-white/[0.08] focus-within:border-[#E6A960]/50 rounded-[26px] ps-4 sm:ps-5 pe-2 sm:pe-2.5 py-2 transition-colors duration-200"
          >
            <textarea
              ref={textareaRef}
              rows={1}
              value={draft}
              onChange={(e) => handleComposerChange(e.target.value)}
              onKeyDown={handleComposerKeyDown}
              placeholder={t("composerPlaceholder")}
              aria-label={t("composerAria")}
              dir="auto"
              enterKeyHint="send"
              autoComplete="off"
              spellCheck
              className="flex-1 min-w-0 bg-transparent border-none outline-none resize-none text-[16px] leading-[1.5] text-[#F3F2EE] placeholder:text-[#666B77] py-1.5 max-h-[136px] vesper-scroll"
            />

            {draft.length > 1600 && (
              <span className="font-mono text-[10px] text-[#8A8F9B] pb-2.5 tabular-nums shrink-0">
                {MAX_MESSAGE_LENGTH - draft.length}
              </span>
            )}

            <button
              type="submit"
              disabled={draft.trim().length === 0}
              aria-label={t("sendAria")}
              className="w-10 h-10 sm:w-9 sm:h-9 rounded-full bg-[#E6A960] text-[#090A0D] hover:bg-[#F4BE7C] disabled:bg-[#1E212B] disabled:text-[#666B77] flex items-center justify-center transition-all duration-150 active:scale-95 shrink-0 cursor-pointer disabled:cursor-default"
            >
              <ArrowUp className="w-4 h-4 stroke-[2.25]" />
            </button>
          </form>
        ) : (
          <div className="max-w-[680px] mx-auto flex flex-col sm:flex-row sm:flex-wrap items-center justify-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={onNextStranger}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-3 px-6 sm:ps-6 sm:pe-4 py-3 rounded-full bg-[#E6A960] text-[#090A0D] hover:bg-[#F4BE7C] text-[14px] font-medium transition-all duration-150 active:scale-95 cursor-pointer"
            >
              <span>{t("meetAnotherStranger")}</span>
              <kbd className="hidden sm:inline-flex px-1.5 py-0.5 rounded bg-[#090A0D]/15 font-mono text-[11px] text-[#090A0D]/80">
                Enter
              </kbd>
            </button>

            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full border border-[#E6A960]/35 bg-[#E6A960]/[0.08] hover:bg-[#E6A960]/15 text-[14px] text-[#F4BE7C] transition-all duration-150 active:scale-95 cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>{t("shareScreenshotTitle")}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleBurnSmooth}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full border border-white/[0.1] hover:border-[#F87171]/40 hover:bg-[#F87171]/10 text-[14px] text-[#8A8F9B] hover:text-[#FCA5A5] transition-all duration-150 active:scale-95 cursor-pointer"
            >
              <Flame className="w-4 h-4" />
              <span>{t("burnAndReturn")}</span>
            </button>
          </div>
        )}
      </footer>
    </div>
  );
}
