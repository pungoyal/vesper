import { ArrowUp, RefreshCw, Sparkles, Trash2, Undo2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "../i18n";
import type { RemoteCursorState } from "../p2p/useVesperSession";
import { CANVAS_PROMPTS } from "../rituals/decks";
import {
  CANVAS_INKS,
  type CanvasInkColor,
  type CanvasStroke,
  type RitualEvent,
} from "../rituals/types";
import { drawNocturnalStrokes } from "./RitualCards";

interface SharedCanvasSheetProps {
  open: boolean;
  isConnected: boolean;
  strokes: CanvasStroke[];
  promptIdx: number;
  remoteCursor: RemoteCursorState | null;
  onSendRitual: (event: RitualEvent) => Promise<void>;
  onClose: () => void;
}

const CANVAS_W = 960;
const CANVAS_H = 600;

export function SharedCanvasSheet({
  open,
  isConnected,
  strokes,
  promptIdx,
  remoteCursor,
  onSendRitual,
  onClose,
}: SharedCanvasSheetProps) {
  const { t } = useI18n();
  const [ink, setInk] = useState<CanvasInkColor>(CANVAS_INKS[0]!);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef<{
    strokeId: string;
    color: CanvasInkColor;
    pending: Array<[number, number]>;
    lastSentAt: number;
    lastPoint: [number, number] | null;
  } | null>(null);
  const lastCursorSentRef = useRef<number>(0);

  const promptText = CANVAS_PROMPTS[promptIdx % CANVAS_PROMPTS.length] ?? CANVAS_PROMPTS[0]!;

  // Escape closes canvas sheet cleanly
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, onClose]);

  // Redraw strokes on every update
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    drawNocturnalStrokes(ctx, CANVAS_W, CANVAS_H, strokes, 4.5);
  }, [open, strokes]);

  const flushStrokeBatch = useCallback(
    (force = false) => {
      const active = drawingRef.current;
      if (!active || active.pending.length === 0) return;
      const now = Date.now();
      if (!force && now - active.lastSentAt < 65 && active.pending.length < 18) return;
      const batch = active.pending.splice(0, 64);
      active.lastSentAt = now;
      void onSendRitual({
        op: "canvas_stroke",
        strokeId: active.strokeId,
        color: active.color,
        points: batch,
      });
    },
    [onSendRitual],
  );

  const toNormalized = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    return [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isConnected) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toNormalized(e);
    const strokeId =
      typeof crypto.randomUUID === "function"
        ? crypto.randomUUID().slice(0, 16)
        : `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

    drawingRef.current = {
      strokeId,
      color: ink,
      pending: [pt],
      lastSentAt: 0,
      lastPoint: pt,
    };
    flushStrokeBatch(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isConnected) return;
    const pt = toNormalized(e);
    const active = drawingRef.current;

    if (active) {
      const prev = active.lastPoint;
      if (!prev || Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) > 0.004) {
        active.pending.push(pt);
        active.lastPoint = pt;
        flushStrokeBatch(false);
      }
    }

    const now = Date.now();
    if (now - lastCursorSentRef.current >= 90) {
      lastCursorSentRef.current = now;
      void onSendRitual({
        op: "canvas_cursor",
        x: pt[0],
        y: pt[1],
        color: ink,
        active: true,
      });
    }
  };

  const finishStroke = () => {
    if (drawingRef.current) {
      flushStrokeBatch(true);
      drawingRef.current = null;
    }
  };

  const handlePointerLeave = () => {
    finishStroke();
    if (isConnected) {
      void onSendRitual({ op: "canvas_cursor", x: 0.5, y: 0.5, color: ink, active: false });
    }
  };

  const myLastStroke = [...strokes].reverse().find((s) => s.sender === "me");

  const handleUndo = () => {
    if (!myLastStroke || !isConnected) return;
    void onSendRitual({ op: "canvas_undo", strokeId: myLastStroke.id });
  };

  const handleClear = () => {
    if (strokes.length === 0 || !isConnected) return;
    void onSendRitual({ op: "canvas_clear" });
  };

  const handleShufflePrompt = () => {
    if (!isConnected) return;
    const nextIdx = (promptIdx + 1) % CANVAS_PROMPTS.length;
    void onSendRitual({ op: "canvas_prompt", promptIdx: nextIdx });
  };

  const handleDropToChat = () => {
    if (strokes.length === 0 || !isConnected) return;
    const id =
      typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `art-${Date.now().toString(36)}`;
    void onSendRitual({ op: "canvas_drop", id, prompt: promptText });
    onClose();
  };

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center p-2 sm:p-5">
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-sm animate-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("ritualSharedCanvas")}
        className="relative z-10 w-full max-w-[600px] max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-2.5rem)] rounded-2xl bg-[#12141A] border border-white/[0.1] shadow-[0_32px_90px_-16px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden animate-panel-in"
      >
        {/* Top Bar with Prompt Pill */}
        <div className="shrink-0 px-3.5 sm:px-5 py-3 flex items-center justify-between gap-2 border-b border-white/[0.07]">
          <button
            type="button"
            disabled={!isConnected}
            onClick={handleShufflePrompt}
            className="min-w-0 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#0D0E12] border border-white/[0.09] hover:border-[#E6A960]/40 text-[12px] sm:text-[13px] text-[#F3F2EE] transition-colors cursor-pointer disabled:opacity-60"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#E6A960] shrink-0" />
            <span dir="auto" className="truncate">
              {promptText}
            </span>
            <RefreshCw className="w-3 h-3 text-[#8A8F9B] shrink-0" />
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label={t("ritualCloseCanvasAria")}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#8A8F9B] hover:text-[#F3F2EE] hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Nocturnal Constellation Surface */}
        <div className="p-2.5 sm:p-3.5 bg-[#090A0D]/70">
          <div className="relative rounded-xl overflow-hidden border border-white/[0.08] bg-[#0A0B0F]">
            <canvas
              ref={canvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishStroke}
              onPointerCancel={finishStroke}
              onPointerLeave={handlePointerLeave}
              style={{ touchAction: "none" }}
              className="w-full h-auto block cursor-crosshair select-none"
            />

            {/* Live glowing Stranger cursor */}
            {remoteCursor?.active && (
              <div
                style={{
                  left: `${remoteCursor.x * 100}%`,
                  top: `${remoteCursor.y * 100}%`,
                }}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex items-center gap-1.5 transition-[left,top] duration-75"
              >
                <span
                  style={{
                    backgroundColor: remoteCursor.color,
                    boxShadow: `0 0 12px 2px ${remoteCursor.color}`,
                  }}
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                />
                <span className="px-2 py-0.5 rounded-full bg-[#12141A]/90 border border-[#34D399]/35 font-mono text-[10px] text-[#34D399] whitespace-nowrap">
                  {t("shareCardStranger")}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Ink Palette & Actions */}
        <div className="shrink-0 px-3.5 sm:px-5 py-3.5 border-t border-white/[0.07] flex flex-col gap-3">
          {/* 5 Nocturnal Ink Dots */}
          <div className="flex items-center justify-center gap-3">
            {CANVAS_INKS.map((color) => {
              const selected = ink === color;
              return (
                <button
                  key={color}
                  type="button"
                  onClick={() => setInk(color)}
                  aria-label={color}
                  aria-pressed={selected}
                  style={{ backgroundColor: color }}
                  className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full transition-transform cursor-pointer ${
                    selected
                      ? "ring-2 ring-offset-2 ring-offset-[#12141A] ring-[#F3F2EE] scale-110"
                      : "opacity-75 hover:opacity-100"
                  }`}
                />
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!myLastStroke || !isConnected}
                onClick={handleUndo}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#0D0E12] border border-white/[0.1] hover:border-white/[0.2] text-[12.5px] text-[#C5C8D0] disabled:opacity-40 cursor-pointer disabled:cursor-default"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>{t("ritualCanvasUndo")}</span>
              </button>

              <button
                type="button"
                disabled={strokes.length === 0 || !isConnected}
                onClick={handleClear}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#0D0E12] border border-white/[0.1] hover:border-[#F87171]/40 text-[12.5px] text-[#C5C8D0] hover:text-[#FCA5A5] disabled:opacity-40 cursor-pointer disabled:cursor-default"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t("ritualCanvasClear")}</span>
              </button>
            </div>

            <button
              type="button"
              disabled={strokes.length === 0 || !isConnected}
              onClick={handleDropToChat}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#E6A960] hover:bg-[#F4BE7C] disabled:bg-[#1E212B] disabled:text-[#666B77] text-[#090A0D] text-[13px] font-medium transition-all active:scale-[0.98] cursor-pointer disabled:cursor-default"
            >
              <span>{t("ritualCanvasDrop")}</span>
              <ArrowUp className="w-3.5 h-3.5 stroke-[2.5]" />
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
