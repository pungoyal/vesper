import {
  ArrowUp,
  Download,
  Eraser,
  FlipHorizontal2,
  Grid2x2,
  PenTool,
  Redo2,
  RefreshCw,
  Slash,
  Sparkles,
  Trash2,
  Undo2,
  Wand2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "../i18n";
import type { RemoteCursorState } from "../p2p/useVesperSession";
import { renderNocturnalCanvas } from "../rituals/canvasEngine";
import { CANVAS_PROMPTS } from "../rituals/decks";
import {
  BRUSH_SIZES,
  type BrushSize,
  CANVAS_INKS,
  type CanvasInkColor,
  type CanvasStroke,
  type CanvasTool,
  type RitualEvent,
  type SymmetryMode,
} from "../rituals/types";

interface SharedCanvasSheetProps {
  open: boolean;
  isConnected: boolean;
  strokes: CanvasStroke[];
  promptIdx: number;
  remoteCursor: RemoteCursorState | null;
  onSendRitual: (event: RitualEvent) => Promise<void>;
  onClose: () => void;
}

const CANVAS_W = 1120;
const CANVAS_H = 680;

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
  const [tool, setTool] = useState<CanvasTool>("glow");
  const [lastDrawTool, setLastDrawTool] = useState<Exclude<CanvasTool, "eraser">>("glow");
  const [ink, setInk] = useState<CanvasInkColor>(CANVAS_INKS[0]!);
  const [size, setSize] = useState<BrushSize>("m");
  const [sym, setSym] = useState<SymmetryMode>(1);
  const [showGrid, setShowGrid] = useState(false);
  const [redoStack, setRedoStack] = useState<CanvasStroke[]>([]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<CanvasStroke[]>(strokes);
  strokesRef.current = strokes;

  // Immediate 60fps local preview stroke (bypasses React render latency while dragging)
  const activeStrokeRef = useRef<{
    strokeId: string;
    color: CanvasInkColor;
    tool: CanvasTool;
    size: BrushSize;
    sym: SymmetryMode;
    allPoints: Array<[number, number]>;
    pendingBatch: Array<[number, number]>;
    lastSentAt: number;
  } | null>(null);
  const lastCursorSentRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);

  const promptText = CANVAS_PROMPTS[promptIdx % CANVAS_PROMPTS.length] ?? CANVAS_PROMPTS[0]!;

  const paintCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const active = activeStrokeRef.current;
    const renderList: CanvasStroke[] = active
      ? [
          ...strokesRef.current.filter((s) => s.id !== active.strokeId),
          {
            id: active.strokeId,
            sender: "me",
            color: active.color,
            tool: active.tool,
            size: active.size,
            sym: active.sym,
            points: active.allPoints,
          },
        ]
      : strokesRef.current;

    renderNocturnalCanvas(ctx, CANVAS_W, CANVAS_H, renderList, {
      baseLineWidth: 4.5,
      guideSymmetry: sym,
      showGrid,
    });
  }, [showGrid, sym]);

  const schedulePaint = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      paintCanvas();
    });
  }, [paintCanvas]);

  useEffect(() => {
    if (!open) return;
    paintCanvas();
  }, [open, strokes, paintCanvas]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const myLastStroke = [...strokes].reverse().find((s) => s.sender === "me");

  const handleUndo = useCallback(() => {
    if (!myLastStroke || !isConnected) return;
    setRedoStack((prev) => [...prev.slice(-19), myLastStroke]);
    void onSendRitual({ op: "canvas_undo", strokeId: myLastStroke.id });
  }, [isConnected, myLastStroke, onSendRitual]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0 || !isConnected) return;
    const restored = redoStack[redoStack.length - 1]!;
    setRedoStack((prev) => prev.slice(0, -1));
    // Re-send in <= 64 point chunks to stay strictly inside wire bounds
    for (let i = 0; i < restored.points.length; i += 64) {
      void onSendRitual({
        op: "canvas_stroke",
        strokeId: restored.id,
        color: restored.color,
        tool: restored.tool ?? "glow",
        size: restored.size ?? "m",
        sym: restored.sym ?? 1,
        points: restored.points.slice(i, i + 64),
      });
    }
  }, [isConnected, onSendRitual, redoStack]);

  // Pro studio keyboard shortcuts: Esc, Cmd/Ctrl+Z, Cmd/Ctrl+Shift+Z, 1-5 tools, [ / ] brush size
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        e.stopImmediatePropagation();
        handleRedo();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const toolMap: Record<string, CanvasTool> = {
        "1": "glow",
        "2": "stardust",
        "3": "aurora",
        "4": "line",
        "5": "eraser",
      };
      if (toolMap[e.key]) {
        const next = toolMap[e.key]!;
        setTool(next);
        if (next !== "eraser") setLastDrawTool(next);
      } else if (e.key === "[") {
        setSize((cur) => (cur === "l" ? "m" : "s"));
      } else if (e.key === "]") {
        setSize((cur) => (cur === "s" ? "m" : "l"));
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [handleRedo, handleUndo, onClose, open]);

  const flushStrokeBatch = useCallback(
    (force = false) => {
      const active = activeStrokeRef.current;
      if (!active || active.pendingBatch.length === 0) return;
      const now = Date.now();
      if (!force && now - active.lastSentAt < 65 && active.pendingBatch.length < 18) return;
      const batch = active.pendingBatch.splice(0, 64);
      active.lastSentAt = now;
      void onSendRitual({
        op: "canvas_stroke",
        strokeId: active.strokeId,
        color: active.color,
        tool: active.tool,
        size: active.size,
        sym: active.sym,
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

    setRedoStack([]);
    activeStrokeRef.current = {
      strokeId,
      color: ink,
      tool,
      size,
      sym,
      allPoints: [pt],
      pendingBatch: tool === "line" ? [] : [pt],
      lastSentAt: 0,
    };
    schedulePaint();
    if (tool !== "line") flushStrokeBatch(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isConnected) return;
    const pt = toNormalized(e);
    const active = activeStrokeRef.current;

    if (active) {
      if (active.tool === "line") {
        // Live rubber-band straight constellation line from start -> current pointer
        active.allPoints = [active.allPoints[0]!, pt];
        schedulePaint();
      } else {
        const prev = active.allPoints[active.allPoints.length - 1];
        if (!prev || Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) > 0.004) {
          active.allPoints.push(pt);
          active.pendingBatch.push(pt);
          schedulePaint();
          flushStrokeBatch(false);
        }
      }
    }

    const now = Date.now();
    if (now - lastCursorSentRef.current >= 85) {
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
    const active = activeStrokeRef.current;
    if (!active) return;
    if (active.tool === "line") {
      // Send clean 2-point constellation vector on release
      const pts =
        active.allPoints.length >= 2
          ? [active.allPoints[0]!, active.allPoints[active.allPoints.length - 1]!]
          : [active.allPoints[0]!];
      active.pendingBatch = pts;
      flushStrokeBatch(true);
    } else {
      flushStrokeBatch(true);
    }
    activeStrokeRef.current = null;
    schedulePaint();
  };

  const handlePointerLeave = () => {
    finishStroke();
    if (isConnected) {
      void onSendRitual({ op: "canvas_cursor", x: 0.5, y: 0.5, color: ink, active: false });
    }
  };

  const handleClear = () => {
    if (strokes.length === 0 || !isConnected) return;
    setRedoStack([]);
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

  const handleSaveDirectPng = () => {
    const canvas = document.createElement("canvas");
    canvas.width = CANVAS_W;
    canvas.height = CANVAS_H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    renderNocturnalCanvas(ctx, CANVAS_W, CANVAS_H, strokes, {
      baseLineWidth: 4.5,
      showGrid,
    });
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "vesper-canvas.png";
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, "image/png");
  };

  const cycleSymmetry = () => {
    setSym((cur) => (cur === 1 ? 2 : cur === 2 ? 4 : 1));
  };

  if (!open) return null;

  const selectTool = (next: CanvasTool) => {
    setTool(next);
    if (next !== "eraser") setLastDrawTool(next);
  };

  const selectInk = (color: CanvasInkColor) => {
    setInk(color);
    // Procreate micro-UX: picking an ink while erasing smoothly returns to your last brush
    if (tool === "eraser") setTool(lastDrawTool);
  };

  return createPortal(
    <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center p-1.5 sm:p-4">
      <div
        className="fixed inset-0 bg-black/80 backdrop-blur-sm animate-fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("ritualSharedCanvas")}
        className="relative z-10 w-full max-w-[820px] max-h-[calc(100dvh-0.75rem)] sm:max-h-[calc(100dvh-2rem)] rounded-2xl bg-[#12141A] border border-white/[0.1] shadow-[0_32px_90px_-16px_rgba(0,0,0,0.88)] flex flex-col overflow-hidden animate-panel-in"
      >
        {/* Top Studio Bar: Prompt + Symmetry + Grid + Close */}
        <div className="shrink-0 px-3 sm:px-5 py-2.5 sm:py-3 flex items-center justify-between gap-2 border-b border-white/[0.07]">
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

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={cycleSymmetry}
              aria-pressed={sym > 1}
              title={t("canvasSymmetryTitle")}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border font-mono text-[11px] transition-colors cursor-pointer ${
                sym > 1
                  ? "bg-[#E6A960]/15 border-[#E6A960]/45 text-[#F4BE7C]"
                  : "bg-[#0D0E12] border-white/[0.08] text-[#8A8F9B] hover:text-[#F3F2EE]"
              }`}
            >
              <FlipHorizontal2 className="w-3.5 h-3.5" />
              <span dir="ltr">{sym === 1 ? "1×" : sym === 2 ? "2×" : "4×"}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowGrid((g) => !g)}
              aria-pressed={showGrid}
              aria-label={t("canvasGridAria")}
              title={t("canvasGridAria")}
              className={`w-8 h-8 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                showGrid
                  ? "bg-[#34D399]/12 border-[#34D399]/40 text-[#34D399]"
                  : "bg-[#0D0E12] border-white/[0.08] text-[#8A8F9B] hover:text-[#F3F2EE]"
              }`}
            >
              <Grid2x2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label={t("ritualCloseCanvasAria")}
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#8A8F9B] hover:text-[#F3F2EE] hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Expansive 60fps Starry Drawing Surface */}
        <div className="flex-1 min-h-0 p-2 sm:p-3 bg-[#090A0D]/75 flex items-center justify-center overflow-hidden">
          <div className="relative w-full max-h-full aspect-[1120/680] rounded-xl overflow-hidden border border-white/[0.08] bg-[#0A0B0F]">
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
              className="w-full h-full block cursor-crosshair select-none"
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

        {/* Bottom Floating Studio Dock */}
        <div className="shrink-0 px-3 sm:px-5 py-3 border-t border-white/[0.07] flex flex-col gap-2.5 bg-[#12141A]">
          {/* Row 1: 5 Tools + 3 Sizes + Undo / Redo / Clear */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* 5 Expressive Nocturnal Brushes */}
            <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[#0D0E12] border border-white/[0.08]">
              {(
                [
                  ["glow", t("canvasToolGlow"), PenTool],
                  ["stardust", t("canvasToolStardust"), Sparkles],
                  ["aurora", t("canvasToolAurora"), Wand2],
                  ["line", t("canvasToolLine"), Slash],
                  ["eraser", t("canvasToolEraser"), Eraser],
                ] as const
              ).map(([key, label, Icon]) => {
                const active = tool === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => selectTool(key)}
                    aria-pressed={active}
                    aria-label={label}
                    title={label}
                    className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-[11.5px] font-medium transition-colors cursor-pointer ${
                      active
                        ? "bg-[#E6A960]/18 text-[#F4BE7C] border border-[#E6A960]/40"
                        : "text-[#8A8F9B] hover:text-[#F3F2EE] border border-transparent"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden md:inline">{label}</span>
                  </button>
                );
              })}
            </div>

            {/* Brush Size Dots + Undo/Redo/Clear */}
            <div className="flex items-center gap-1.5">
              <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[#0D0E12] border border-white/[0.08]">
                {BRUSH_SIZES.map((sz) => {
                  const active = size === sz;
                  const dotSize =
                    sz === "s" ? "w-1.5 h-1.5" : sz === "m" ? "w-2.5 h-2.5" : "w-3.5 h-3.5";
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setSize(sz)}
                      aria-pressed={active}
                      aria-label={`${t("canvasSizeAria")} ${sz.toUpperCase()}`}
                      className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                        active
                          ? "bg-white/[0.12] text-[#F3F2EE]"
                          : "text-[#8A8F9B] hover:text-[#F3F2EE]"
                      }`}
                    >
                      <span className={`rounded-full bg-current ${dotSize}`} />
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={!myLastStroke || !isConnected}
                onClick={handleUndo}
                aria-label={t("ritualCanvasUndo")}
                title={t("ritualCanvasUndo")}
                className="w-8 h-8 rounded-full bg-[#0D0E12] border border-white/[0.09] hover:border-white/[0.2] flex items-center justify-center text-[#C5C8D0] disabled:opacity-35 cursor-pointer disabled:cursor-default"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                disabled={redoStack.length === 0 || !isConnected}
                onClick={handleRedo}
                aria-label={t("canvasRedo")}
                title={t("canvasRedo")}
                className="w-8 h-8 rounded-full bg-[#0D0E12] border border-white/[0.09] hover:border-white/[0.2] flex items-center justify-center text-[#C5C8D0] disabled:opacity-35 cursor-pointer disabled:cursor-default"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                disabled={strokes.length === 0 || !isConnected}
                onClick={handleClear}
                aria-label={t("ritualCanvasClear")}
                title={t("ritualCanvasClear")}
                className="w-8 h-8 rounded-full bg-[#0D0E12] border border-white/[0.09] hover:border-[#F87171]/40 flex items-center justify-center text-[#C5C8D0] hover:text-[#FCA5A5] disabled:opacity-35 cursor-pointer disabled:cursor-default"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Row 2: 8 Nocturnal Ink Swatches + Direct Save PNG + Drop to Chat */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
              {CANVAS_INKS.map((color) => {
                const selected = ink === color && tool !== "eraser";
                return (
                  <button
                    key={color}
                    type="button"
                    onClick={() => selectInk(color)}
                    aria-label={color}
                    aria-pressed={selected}
                    style={{ backgroundColor: color }}
                    className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full transition-transform cursor-pointer ${
                      selected
                        ? "ring-2 ring-offset-2 ring-offset-[#12141A] ring-[#F3F2EE] scale-110"
                        : tool === "eraser"
                          ? "opacity-45 hover:opacity-90"
                          : "opacity-80 hover:opacity-100"
                    }`}
                  />
                );
              })}
            </div>

            <div className="flex items-center gap-2 ms-auto">
              <button
                type="button"
                disabled={strokes.length === 0}
                onClick={handleSaveDirectPng}
                aria-label={t("shareDownloadPng")}
                title={t("shareDownloadPng")}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#0D0E12] border border-white/[0.1] hover:border-[#E6A960]/40 text-[12px] text-[#C5C8D0] hover:text-[#F3F2EE] disabled:opacity-35 cursor-pointer disabled:cursor-default"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t("shareDownloadPng")}</span>
              </button>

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
      </div>
    </div>,
    document.body,
  );
}
