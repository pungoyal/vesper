import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  AudioLines,
  BookOpen,
  Check,
  Eraser,
  EyeOff,
  Feather,
  Flame,
  FlipHorizontal2,
  Grid2x2,
  Lock,
  Palette,
  PenTool,
  Redo2,
  RefreshCw,
  Share2,
  Slash,
  Sparkles,
  Trash2,
  Undo2,
  Wand2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { chimes } from "../audio/chimes";
import { soundscape } from "../audio/soundscape";
import { useI18n } from "../i18n";
import { translateCoarseAge, translateVibe } from "../i18n/helpers";
import {
  buildLocalAtmosphere,
  formatAtmosphere,
  type StrangerAtmosphere,
  sanitizeAtmosphere,
} from "../p2p/atmosphere";
import { renderNocturnalCanvas } from "../rituals/canvasEngine";
import {
  CANVAS_PROMPTS,
  DILEMMA_DECK,
  pickNextItem,
  QUESTION_DECK,
  STORY_SEEDS,
} from "../rituals/decks";
import {
  AMBIENT_SCENES,
  type AmbientScene,
  BRUSH_SIZES,
  type BrushSize,
  CANVAS_INKS,
  type CanvasInkColor,
  type CanvasStroke,
  type CanvasTool,
  normalizeStoryWords,
  type QuestionTier,
  type RitualPreset,
  type SymmetryMode,
  splitWords,
} from "../rituals/types";
import { LanguagePicker } from "./LanguagePicker";
import { ShareModal, type ShareSource } from "./ShareModal";

export type NoteAmbientScene = Exclude<AmbientScene, "off">;

export interface AsyncSketchStroke {
  color: CanvasInkColor;
  tool?: CanvasTool;
  size?: BrushSize;
  sym?: SymmetryMode;
  points: Array<[number, number]>;
}

export type NoteRitualPayload =
  | { kind: "question"; tier: QuestionTier; prompt: string }
  | { kind: "dilemma"; optionA: string; optionB: string; authorPick: "A" | "B" }
  | { kind: "story"; segments: string[]; maxTurns: number }
  | {
      kind: "sketch";
      prompt: string;
      strokes: AsyncSketchStroke[];
    };

interface RevealedNote {
  text: string;
  atmosphere: StrangerAtmosphere | null;
  ritual: NoteRitualPayload | null;
  ambient: NoteAmbientScene | null;
  coarseAge: string;
}

type ComposeTab = "note" | "question" | "dilemma" | "story" | "sketch";

interface NotesViewProps {
  soundEnabled: boolean;
  shareAtmosphere: boolean;
  initialPreset?: RitualPreset | null;
  onToggleShareAtmosphere: () => void;
  onBack: () => void;
  onStartChat: () => void;
}

const MAX_NOTE_CHARS = 600;
const SKETCH_W = 800;
const SKETCH_H = 480;
const MAX_ASYNC_STROKES = 50;
const MAX_ASYNC_POINTS = 80;

function presetToTab(preset?: RitualPreset | null): ComposeTab {
  if (preset === "question") return "question";
  if (preset === "dilemma") return "dilemma";
  if (preset === "story") return "story";
  if (preset === "canvas") return "sketch";
  return "note";
}

function SketchPreview({ strokes }: { strokes: AsyncSketchStroke[] }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const mapped: CanvasStroke[] = strokes.map((s, i) => ({
      id: `sk-${i}`,
      sender: "stranger",
      color: s.color,
      tool: s.tool ?? "glow",
      size: s.size ?? "m",
      sym: s.sym ?? 1,
      points: s.points,
    }));
    renderNocturnalCanvas(ctx, SKETCH_W, SKETCH_H, mapped, { baseLineWidth: 4.0 });
  }, [strokes]);

  return (
    <canvas
      ref={ref}
      width={SKETCH_W}
      height={SKETCH_H}
      className="w-full h-auto rounded-xl border border-white/[0.08] bg-[#0A0B0F] block"
    />
  );
}

export function NotesView({
  soundEnabled,
  shareAtmosphere,
  initialPreset,
  onToggleShareAtmosphere,
  onBack,
  onStartChat,
}: NotesViewProps) {
  const { locale, t } = useI18n();
  const [tab, setTab] = useState<ComposeTab>(() => presetToTab(initialPreset));
  const [ambient, setAmbient] = useState<AmbientScene>(() =>
    initialPreset === "ambient" ? "rain" : "off",
  );

  // Plain / Question draft
  const [draft, setDraft] = useState("");
  const [questionTier, setQuestionTier] = useState<QuestionTier>("deeper");
  const [questionPrompt, setQuestionPrompt] = useState<string>(() =>
    pickNextItem(QUESTION_DECK.deeper),
  );

  // Dilemma composer
  const [dilemmaOptA, setDilemmaOptA] = useState<string>(() => DILEMMA_DECK[0]!.optionA);
  const [dilemmaOptB, setDilemmaOptB] = useState<string>(() => DILEMMA_DECK[0]!.optionB);
  const [dilemmaPick, setDilemmaPick] = useState<"A" | "B" | null>(null);

  // 3-Word Story composer
  const [storySeed, setStorySeed] = useState<string>(() => pickNextItem(STORY_SEEDS));
  const [storyWords, setStoryWords] = useState("");

  // Async Nocturnal Sketch composer (full multi-brush studio parity)
  const [sketchPromptIdx, setSketchPromptIdx] = useState(0);
  const [sketchTool, setSketchTool] = useState<CanvasTool>("glow");
  const [sketchLastDrawTool, setSketchLastDrawTool] =
    useState<Exclude<CanvasTool, "eraser">>("glow");
  const [sketchSize, setSketchSize] = useState<BrushSize>("m");
  const [sketchSym, setSketchSym] = useState<SymmetryMode>(1);
  const [sketchGrid, setSketchGrid] = useState(false);
  const [sketchInk, setSketchInk] = useState<CanvasInkColor>(CANVAS_INKS[0]!);
  const [sketchStrokes, setSketchStrokes] = useState<AsyncSketchStroke[]>([]);
  const [sketchRedo, setSketchRedo] = useState<AsyncSketchStroke[]>([]);
  const sketchCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sketchDrawingRef = useRef<boolean>(false);

  // Vault state
  const [submitting, setSubmitting] = useState(false);
  const [burning, setBurning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [myReceiptIds, setMyReceiptIds] = useState<string[]>([]);
  const [sealedNotice, setSealedNotice] = useState(false);
  const [revealed, setRevealed] = useState<RevealedNote | null>(null);
  const [readerDilemmaPick, setReaderDilemmaPick] = useState<"A" | "B" | null>(null);
  const [storyContinueDraft, setStoryContinueDraft] = useState("");
  const [shareOpen, setShareOpen] = useState(false);
  const [emptyVaultNotice, setEmptyVaultNotice] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Sync procedural ambient room while inside Dead-Drop (cleaned up on unmount)
  useEffect(() => {
    soundscape.setScene(ambient, soundEnabled);
    return () => {
      soundscape.stop();
    };
  }, [ambient, soundEnabled]);

  useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches && (tab === "note" || tab === "question")) {
      textareaRef.current?.focus();
    }
  }, [tab]);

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

  // Redraw inline sketch composer canvas
  useEffect(() => {
    if (tab !== "sketch") return;
    const canvas = sketchCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const mapped: CanvasStroke[] = sketchStrokes.map((s, i) => ({
      id: `local-${i}`,
      sender: "me",
      color: s.color,
      tool: s.tool ?? "glow",
      size: s.size ?? "m",
      sym: s.sym ?? 1,
      points: s.points,
    }));
    renderNocturnalCanvas(ctx, SKETCH_W, SKETCH_H, mapped, {
      baseLineWidth: 4.0,
      guideSymmetry: sketchSym,
      showGrid: sketchGrid,
    });
  }, [sketchGrid, sketchStrokes, sketchSym, tab]);

  const toSketchPoint = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    return [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000];
  };

  const handleSketchDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    sketchDrawingRef.current = true;
    const pt = toSketchPoint(e);
    setSketchRedo([]);
    setSketchStrokes((prev) => {
      const next: AsyncSketchStroke[] = [
        ...prev,
        { color: sketchInk, tool: sketchTool, size: sketchSize, sym: sketchSym, points: [pt] },
      ];
      return next.length > MAX_ASYNC_STROKES ? next.slice(-MAX_ASYNC_STROKES) : next;
    });
  };

  const handleSketchMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!sketchDrawingRef.current) return;
    const pt = toSketchPoint(e);
    setSketchStrokes((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1]!;
      const copy = [...prev];
      if (last.tool === "line") {
        copy[copy.length - 1] = { ...last, points: [last.points[0]!, pt] };
        return copy;
      }
      if (last.points.length >= MAX_ASYNC_POINTS) return prev;
      const prevPt = last.points[last.points.length - 1];
      if (prevPt && Math.hypot(pt[0] - prevPt[0], pt[1] - prevPt[1]) < 0.006) return prev;
      copy[copy.length - 1] = { ...last, points: [...last.points, pt] };
      return copy;
    });
  };

  const handleSketchUp = () => {
    sketchDrawingRef.current = false;
  };

  const sceneLabel = (scene: AmbientScene) => {
    switch (scene) {
      case "off":
        return t("ritualSceneOff");
      case "rain":
        return t("ritualSceneRain");
      case "ember":
        return t("ritualSceneEmber");
      case "space":
        return t("ritualSceneSpace");
      case "cafe":
        return t("ritualSceneCafe");
    }
  };

  const cycleAmbient = () => {
    const idx = AMBIENT_SCENES.indexOf(ambient);
    const next = AMBIENT_SCENES[(idx + 1) % AMBIENT_SCENES.length] ?? "off";
    setAmbient(next);
  };

  const parseRevealed = (raw: {
    text: string;
    atmosphere: unknown;
    ritual?: unknown;
    ambient?: unknown;
    coarseAge: string;
  }): RevealedNote => ({
    text: raw.text,
    atmosphere: sanitizeAtmosphere(raw.atmosphere),
    ritual: (raw.ritual as NoteRitualPayload | null | undefined) ?? null,
    ambient:
      raw.ambient === "rain" ||
      raw.ambient === "ember" ||
      raw.ambient === "space" ||
      raw.ambient === "cafe"
        ? raw.ambient
        : null,
    coarseAge: raw.coarseAge,
  });

  const postExchange = async (text: string, ritual: NoteRitualPayload | null): Promise<boolean> => {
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
          ritual,
          ambient: ambient === "off" ? null : ambient,
          excludeIds: myReceiptIds,
          lang: locale,
        }),
      });

      const data = (await res.json()) as {
        receiptId?: string;
        received?: {
          text: string;
          atmosphere: unknown;
          ritual?: unknown;
          ambient?: unknown;
          coarseAge: string;
        } | null;
        error?: string;
      };

      if (!res.ok) {
        setError(data.error ?? t("notesErrorSeal"));
        return false;
      }

      if (data.receiptId) {
        setMyReceiptIds((prev) => [...prev.slice(-15), data.receiptId!]);
      }

      setSealedNotice(true);
      setBurning(false);
      setReaderDilemmaPick(null);
      setStoryContinueDraft("");
      if (soundEnabled) chimes.playMatched();

      if (data.received && typeof data.received.text === "string") {
        setRevealed(parseRevealed(data.received));
      } else {
        setRevealed(null);
        setEmptyVaultNotice(t("notesEmptyAfterSeal"));
      }
      return true;
    } catch {
      setError(t("notesErrorNetwork"));
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const sketchPrompt =
    CANVAS_PROMPTS[sketchPromptIdx % CANVAS_PROMPTS.length] ?? CANVAS_PROMPTS[0]!;
  const storyWordList = splitWords(storyWords);
  const storyValid = normalizeStoryWords(storyWords) !== null;

  const canSubmit =
    !submitting &&
    (tab === "note" || tab === "question"
      ? draft.trim().length > 0
      : tab === "dilemma"
        ? dilemmaOptA.trim().length > 0 && dilemmaOptB.trim().length > 0 && dilemmaPick !== null
        : tab === "story"
          ? storyValid
          : sketchStrokes.length > 0);

  const handleExchange = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!canSubmit) return;

    if (tab === "note") {
      const ok = await postExchange(draft.trim(), null);
      if (ok) setDraft("");
      return;
    }

    if (tab === "question") {
      const ok = await postExchange(draft.trim(), {
        kind: "question",
        tier: questionTier,
        prompt: questionPrompt,
      });
      if (ok) {
        setDraft("");
        setQuestionPrompt(pickNextItem(QUESTION_DECK[questionTier], questionPrompt));
      }
      return;
    }

    if (tab === "dilemma" && dilemmaPick) {
      const a = dilemmaOptA.trim();
      const b = dilemmaOptB.trim();
      const ok = await postExchange(`${a} / ${b}`, {
        kind: "dilemma",
        optionA: a,
        optionB: b,
        authorPick: dilemmaPick,
      });
      if (ok) {
        const nextD = pickNextItem(
          DILEMMA_DECK,
          DILEMMA_DECK.find((d) => d.optionA === a),
        );
        setDilemmaOptA(nextD.optionA);
        setDilemmaOptB(nextD.optionB);
        setDilemmaPick(null);
      }
      return;
    }

    if (tab === "story") {
      const clean = normalizeStoryWords(storyWords);
      if (!clean) return;
      const segments = [storySeed, clean];
      const ok = await postExchange(segments.join(" "), {
        kind: "story",
        segments,
        maxTurns: 8,
      });
      if (ok) {
        setStoryWords("");
        setStorySeed(pickNextItem(STORY_SEEDS, storySeed));
      }
      return;
    }

    if (tab === "sketch") {
      const ok = await postExchange(sketchPrompt, {
        kind: "sketch",
        prompt: sketchPrompt,
        strokes: sketchStrokes,
      });
      if (ok) setSketchStrokes([]);
    }
  };

  const handleContinueRevealedStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (revealed?.ritual?.kind !== "story" || submitting) return;
    const clean = normalizeStoryWords(storyContinueDraft);
    if (!clean) return;
    const nextSegments = [...revealed.ritual.segments, clean];
    await postExchange(nextSegments.join(" "), {
      kind: "story",
      segments: nextSegments,
      maxTurns: revealed.ritual.maxTurns,
    });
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
        note?: {
          text: string;
          atmosphere: unknown;
          ritual?: unknown;
          ambient?: unknown;
          coarseAge: string;
        } | null;
        error?: string;
      };

      if (!res.ok) {
        setError(data.error ?? t("notesErrorDraw"));
        return;
      }

      if (data.note && typeof data.note.text === "string") {
        setBurning(false);
        setReaderDilemmaPick(null);
        setStoryContinueDraft("");
        if (soundEnabled) chimes.playIncoming();
        setRevealed(parseRevealed(data.note));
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
      setReaderDilemmaPick(null);
      setStoryContinueDraft("");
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

  // Convert any revealed async ritual (or classic note) into a crisp shareable PNG source!
  const shareSource = useMemo<ShareSource | null>(() => {
    if (!revealed) return null;
    const ageLabel = translateCoarseAge(revealed.coarseAge, t);
    const r = revealed.ritual;
    if (!r) {
      return {
        kind: "note",
        text: revealed.text,
        atmosphereLabel: revealedAtmo,
        ageLabel,
      };
    }
    const ts = Date.now();
    if (r.kind === "question") {
      return {
        kind: "chat",
        atmosphereLabel: revealedAtmo,
        items: [
          {
            kind: "question",
            id: "async-q",
            ritualNumber: 1,
            tier: r.tier,
            prompt: r.prompt,
            by: "stranger",
            timestamp: ts,
          },
          {
            kind: "message",
            id: "async-a",
            sender: "stranger",
            text: revealed.text,
            timestamp: ts,
          },
        ],
      };
    }
    if (r.kind === "dilemma") {
      return {
        kind: "chat",
        atmosphereLabel: revealedAtmo,
        items: [
          {
            kind: "dilemma",
            id: "async-d",
            optionA: r.optionA,
            optionB: r.optionB,
            myPick: readerDilemmaPick,
            peerPick: readerDilemmaPick ? r.authorPick : null,
            by: "stranger",
            timestamp: ts,
          },
        ],
      };
    }
    if (r.kind === "story") {
      return {
        kind: "chat",
        atmosphereLabel: revealedAtmo,
        items: [
          {
            kind: "story",
            id: "async-st",
            segments: r.segments.map((text, idx) => ({
              sender: idx === 0 ? "seed" : idx % 2 === 1 ? "stranger" : "me",
              text,
            })),
            nextTurn: "me",
            finished: true,
            timestamp: ts,
          },
        ],
      };
    }
    return {
      kind: "chat",
      atmosphereLabel: revealedAtmo,
      items: [
        {
          kind: "artwork",
          id: "async-art",
          prompt: r.prompt,
          strokes: r.strokes.map((s, idx) => ({
            id: `a-${idx}`,
            sender: "stranger",
            color: s.color,
            tool: s.tool ?? "glow",
            size: s.size ?? "m",
            sym: s.sym ?? 1,
            points: s.points,
          })),
          by: "stranger",
          timestamp: ts,
        },
      ],
    };
  }, [readerDilemmaPick, revealed, revealedAtmo, t]);

  const continueWords = splitWords(storyContinueDraft);
  const continueValid = normalizeStoryWords(storyContinueDraft) !== null;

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
          {/* Left Pane: Compose & Seal (Note or Async Ritual) */}
          <section className="min-w-0 rounded-2xl bg-[#12141A] border border-white/[0.08] p-5 sm:p-8 flex flex-col justify-between gap-6">
            <div className="flex flex-col gap-5">
              <div className="flex flex-col gap-2">
                <h1 className="font-serif text-[28px] sm:text-[34px] leading-[1.16] tracking-[-0.015em] text-[#F3F2EE]">
                  {t("notesTitle")}
                </h1>
                <p className="text-[14px] leading-[1.6] text-[#8A8F9B]">{t("notesSubtitle")}</p>
              </div>

              {/* Compact Async Ritual Mode Tabs */}
              <div className="flex flex-wrap items-center gap-1.5" role="tablist">
                {(
                  [
                    ["note", t("notesTabNote"), Feather, "text-[#E6A960]"],
                    ["question", t("ritualQuestionDeck"), Sparkles, "text-[#E6A960]"],
                    ["dilemma", t("ritualBlindReveal"), EyeOff, "text-[#34D399]"],
                    ["story", t("ritualThreeWordStory"), BookOpen, "text-[#93C5FD]"],
                    ["sketch", t("ritualSharedCanvas"), Palette, "text-[#FDA4AF]"],
                  ] as const
                ).map(([key, label, Icon, iconColor]) => {
                  const active = tab === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setTab(key)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[12px] transition-colors cursor-pointer ${
                        active
                          ? "bg-[#E6A960]/14 border-[#E6A960]/40 text-[#F4BE7C]"
                          : "bg-[#0D0E12] border-white/[0.08] text-[#8A8F9B] hover:text-[#F3F2EE]"
                      }`}
                    >
                      <Icon
                        className={`w-3.5 h-3.5 shrink-0 ${active ? "text-[#E6A960]" : iconColor}`}
                      />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>

              <form id="dead-drop-form" onSubmit={handleExchange} className="flex flex-col gap-4">
                {/* Tab: Plain Note or Question Deck Answer */}
                {(tab === "note" || tab === "question") && (
                  <>
                    {tab === "question" && (
                      <div className="rounded-xl bg-[#0D0E12] border border-[#E6A960]/25 p-3.5 flex flex-col gap-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1">
                            {(["spark", "deeper", "midnight"] as const).map((tier) => (
                              <button
                                key={tier}
                                type="button"
                                onClick={() => {
                                  setQuestionTier(tier);
                                  setQuestionPrompt(pickNextItem(QUESTION_DECK[tier]));
                                }}
                                className={`px-2 py-0.5 rounded-full font-mono text-[10px] border cursor-pointer ${
                                  tier === questionTier
                                    ? "bg-[#E6A960]/15 border-[#E6A960]/45 text-[#F4BE7C]"
                                    : "border-white/[0.08] text-[#8A8F9B] hover:text-[#F3F2EE]"
                                }`}
                              >
                                {tier === "spark"
                                  ? t("ritualTierSpark")
                                  : tier === "deeper"
                                    ? t("ritualTierDeeper")
                                    : t("ritualTierMidnight")}
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setQuestionPrompt(
                                pickNextItem(QUESTION_DECK[questionTier], questionPrompt),
                              )
                            }
                            aria-label={t("ritualDrawAnother")}
                            className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[#8A8F9B] hover:text-[#F4BE7C] cursor-pointer"
                          >
                            <RefreshCw className="w-3 h-3" />
                          </button>
                        </div>
                        <p
                          dir="auto"
                          className="font-serif text-[18px] leading-[1.35] text-[#F3F2EE]"
                        >
                          {questionPrompt}
                        </p>
                      </div>
                    )}

                    <div className="relative">
                      <textarea
                        ref={textareaRef}
                        rows={tab === "question" ? 4 : 5}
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
                  </>
                )}

                {/* Tab: Async Blind Reveal Dilemma */}
                {tab === "dilemma" && (
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] text-[#8A8F9B]">
                        {t("notesDilemmaComposerHint")}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const next = pickNextItem(
                            DILEMMA_DECK,
                            DILEMMA_DECK.find((d) => d.optionA === dilemmaOptA),
                          );
                          setDilemmaOptA(next.optionA);
                          setDilemmaOptB(next.optionB);
                          setDilemmaPick(null);
                        }}
                        className="inline-flex items-center gap-1 font-mono text-[11px] text-[#8A8F9B] hover:text-[#F4BE7C] cursor-pointer shrink-0"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>{t("ritualNextDilemma")}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5">
                      {(
                        [
                          ["A", dilemmaOptA, setDilemmaOptA, t("ritualOptionAPlaceholder")],
                          ["B", dilemmaOptB, setDilemmaOptB, t("ritualOptionBPlaceholder")],
                        ] as const
                      ).map(([key, value, setter, placeholder]) => {
                        const selected = dilemmaPick === key;
                        return (
                          <div
                            key={key}
                            className={`flex items-center gap-2 rounded-xl border p-2 transition-colors ${
                              selected
                                ? "bg-[#E6A960]/12 border-[#E6A960]/50"
                                : "bg-[#0D0E12] border-white/[0.08]"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setDilemmaPick(key)}
                              aria-pressed={selected}
                              className={`w-8 h-8 rounded-lg flex items-center justify-center font-mono text-[12px] shrink-0 transition-colors cursor-pointer ${
                                selected
                                  ? "bg-[#E6A960] text-[#090A0D] font-semibold"
                                  : "bg-white/[0.05] text-[#8A8F9B] hover:text-[#F3F2EE]"
                              }`}
                            >
                              {selected ? <Check className="w-4 h-4" /> : key}
                            </button>
                            <input
                              type="text"
                              value={value}
                              onChange={(e) => setter(e.target.value.slice(0, 140))}
                              placeholder={placeholder}
                              aria-label={placeholder}
                              dir="auto"
                              className="flex-1 min-w-0 bg-transparent border-none outline-none text-[16px] text-[#F3F2EE] placeholder:text-[#666B77] py-1"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Tab: Async Pass-It-On 3-Word Story */}
                {tab === "story" && (
                  <div className="rounded-xl bg-[#0D0E12] border border-white/[0.08] p-4 flex flex-col gap-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#93C5FD]">
                        {t("ritualThreeWordStory")}
                      </span>
                      <button
                        type="button"
                        onClick={() => setStorySeed(pickNextItem(STORY_SEEDS, storySeed))}
                        className="inline-flex items-center gap-1 font-mono text-[11px] text-[#8A8F9B] hover:text-[#F4BE7C] cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                      </button>
                    </div>

                    <p dir="auto" className="font-serif text-[21px] leading-[1.45]">
                      <span className="italic text-[#C5C8D0]">{storySeed}</span>{" "}
                      <span className="text-[#F4BE7C]">{storyWords.trim() || "…"}</span>
                    </p>

                    <div className="flex items-center gap-2 rounded-full bg-[#12141A] border border-white/[0.1] focus-within:border-[#E6A960]/55 ps-4 pe-3 py-2">
                      <input
                        type="text"
                        value={storyWords}
                        onChange={(e) => setStoryWords(e.target.value.slice(0, 80))}
                        placeholder={t("ritualStoryPlaceholder")}
                        aria-label={t("ritualStoryPlaceholder")}
                        dir="auto"
                        className="flex-1 min-w-0 bg-transparent border-none outline-none text-[16px] text-[#F3F2EE] placeholder:text-[#666B77]"
                      />
                      <span
                        dir="ltr"
                        className={`font-mono text-[11px] tabular-nums shrink-0 ${
                          storyValid
                            ? "text-[#34D399]"
                            : storyWordList.length > 3
                              ? "text-[#F87171]"
                              : "text-[#666B77]"
                        }`}
                      >
                        {storyWordList.length}/3
                      </span>
                    </div>
                  </div>
                )}

                {/* Tab: Async Nocturnal Sketch Drop (Full Multi-Brush Studio) */}
                {tab === "sketch" && (
                  <div className="flex flex-col gap-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSketchPromptIdx((i) => (i + 1) % CANVAS_PROMPTS.length)}
                        className="min-w-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0D0E12] border border-white/[0.08] hover:border-[#E6A960]/40 text-[12px] text-[#C5C8D0] cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3 text-[#E6A960] shrink-0" />
                        <span className="truncate">{sketchPrompt}</span>
                        <RefreshCw className="w-3 h-3 text-[#666B77] shrink-0" />
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setSketchSym((s) => (s === 1 ? 2 : s === 2 ? 4 : 1))}
                          aria-pressed={sketchSym > 1}
                          title={t("canvasSymmetryTitle")}
                          className={`inline-flex items-center gap-1 px-2 h-7 rounded-full border font-mono text-[10.5px] cursor-pointer ${
                            sketchSym > 1
                              ? "bg-[#E6A960]/15 border-[#E6A960]/45 text-[#F4BE7C]"
                              : "bg-[#0D0E12] border-white/[0.08] text-[#8A8F9B]"
                          }`}
                        >
                          <FlipHorizontal2 className="w-3 h-3" />
                          <span dir="ltr">{sketchSym}×</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSketchGrid((g) => !g)}
                          aria-pressed={sketchGrid}
                          aria-label={t("canvasGridAria")}
                          className={`w-7 h-7 rounded-full border flex items-center justify-center cursor-pointer ${
                            sketchGrid
                              ? "bg-[#34D399]/12 border-[#34D399]/40 text-[#34D399]"
                              : "bg-[#0D0E12] border-white/[0.08] text-[#8A8F9B]"
                          }`}
                        >
                          <Grid2x2 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={sketchStrokes.length === 0}
                          onClick={() => {
                            const last = sketchStrokes[sketchStrokes.length - 1];
                            if (!last) return;
                            setSketchRedo((r) => [...r.slice(-19), last]);
                            setSketchStrokes((prev) => prev.slice(0, -1));
                          }}
                          aria-label={t("ritualCanvasUndo")}
                          className="w-7 h-7 rounded-full bg-[#0D0E12] border border-white/[0.08] flex items-center justify-center text-[#8A8F9B] hover:text-[#F3F2EE] disabled:opacity-35 cursor-pointer"
                        >
                          <Undo2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={sketchRedo.length === 0}
                          onClick={() => {
                            const restored = sketchRedo[sketchRedo.length - 1];
                            if (!restored) return;
                            setSketchRedo((r) => r.slice(0, -1));
                            setSketchStrokes((prev) => [...prev, restored]);
                          }}
                          aria-label={t("canvasRedo")}
                          className="w-7 h-7 rounded-full bg-[#0D0E12] border border-white/[0.08] flex items-center justify-center text-[#8A8F9B] hover:text-[#F3F2EE] disabled:opacity-35 cursor-pointer"
                        >
                          <Redo2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={sketchStrokes.length === 0}
                          onClick={() => {
                            setSketchRedo([]);
                            setSketchStrokes([]);
                          }}
                          aria-label={t("ritualCanvasClear")}
                          className="w-7 h-7 rounded-full bg-[#0D0E12] border border-white/[0.08] flex items-center justify-center text-[#8A8F9B] hover:text-[#FCA5A5] disabled:opacity-35 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <canvas
                      ref={sketchCanvasRef}
                      width={SKETCH_W}
                      height={SKETCH_H}
                      onPointerDown={handleSketchDown}
                      onPointerMove={handleSketchMove}
                      onPointerUp={handleSketchUp}
                      onPointerCancel={handleSketchUp}
                      onPointerLeave={handleSketchUp}
                      style={{ touchAction: "none" }}
                      className="w-full h-auto rounded-xl border border-white/[0.08] bg-[#0A0B0F] cursor-crosshair select-none block"
                    />

                    {/* Compact Brush + Size + 8-Ink Dock */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-0.5 p-0.5 rounded-full bg-[#0D0E12] border border-white/[0.08]">
                        {(
                          [
                            ["glow", t("canvasToolGlow"), PenTool],
                            ["stardust", t("canvasToolStardust"), Sparkles],
                            ["aurora", t("canvasToolAurora"), Wand2],
                            ["line", t("canvasToolLine"), Slash],
                            ["eraser", t("canvasToolEraser"), Eraser],
                          ] as const
                        ).map(([key, label, Icon]) => (
                          <button
                            key={key}
                            type="button"
                            onClick={() => {
                              setSketchTool(key);
                              if (key !== "eraser") setSketchLastDrawTool(key);
                            }}
                            aria-pressed={sketchTool === key}
                            aria-label={label}
                            title={label}
                            className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                              sketchTool === key
                                ? "bg-[#E6A960]/20 text-[#F4BE7C]"
                                : "text-[#8A8F9B] hover:text-[#F3F2EE]"
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" />
                          </button>
                        ))}
                      </div>

                      <div className="inline-flex items-center gap-0.5 p-0.5 rounded-full bg-[#0D0E12] border border-white/[0.08]">
                        {BRUSH_SIZES.map((sz) => {
                          const dot =
                            sz === "s" ? "w-1.5 h-1.5" : sz === "m" ? "w-2 h-2" : "w-3 h-3";
                          return (
                            <button
                              key={sz}
                              type="button"
                              onClick={() => setSketchSize(sz)}
                              aria-pressed={sketchSize === sz}
                              aria-label={`${t("canvasSizeAria")} ${sz.toUpperCase()}`}
                              className={`w-6 h-6 rounded-full flex items-center justify-center cursor-pointer ${
                                sketchSize === sz
                                  ? "bg-white/[0.12] text-[#F3F2EE]"
                                  : "text-[#8A8F9B]"
                              }`}
                            >
                              <span className={`rounded-full bg-current ${dot}`} />
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        {CANVAS_INKS.map((color) => (
                          <button
                            key={color}
                            type="button"
                            onClick={() => {
                              setSketchInk(color);
                              if (sketchTool === "eraser") setSketchTool(sketchLastDrawTool);
                            }}
                            aria-label={color}
                            aria-pressed={sketchInk === color && sketchTool !== "eraser"}
                            style={{ backgroundColor: color }}
                            className={`w-5 h-5 rounded-full transition-transform cursor-pointer ${
                              sketchInk === color && sketchTool !== "eraser"
                                ? "ring-2 ring-offset-2 ring-offset-[#12141A] ring-[#F3F2EE] scale-110"
                                : sketchTool === "eraser"
                                  ? "opacity-45"
                                  : "opacity-80 hover:opacity-100"
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Metadata Controls: Coarse Vibe + Ambient Room Soundscape */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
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

                    <button
                      type="button"
                      onClick={cycleAmbient}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border font-mono text-[11px] transition-colors cursor-pointer ${
                        ambient !== "off"
                          ? "bg-[#34D399]/10 border-[#34D399]/35 text-[#34D399]"
                          : "bg-[#0D0E12] border-white/[0.07] text-[#8A8F9B] hover:border-white/[0.15]"
                      }`}
                    >
                      <AudioLines className="w-3 h-3 shrink-0" />
                      <span>{sceneLabel(ambient)}</span>
                    </button>
                  </div>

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
                disabled={!canSubmit}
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

          {/* Right Pane: Revealed Stranger Note / Async Ritual or Calm Empty Envelope */}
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

                {/* Classic Note */}
                {!revealed.ritual && (
                  <blockquote
                    dir="auto"
                    className="font-serif text-[21px] sm:text-[26px] leading-[1.45] text-[#F3F2EE] whitespace-pre-wrap break-words [overflow-wrap:anywhere] py-1 sm:py-2"
                  >
                    &ldquo;{revealed.text}&rdquo;
                  </blockquote>
                )}

                {/* Revealed Question + Answer */}
                {revealed.ritual?.kind === "question" && (
                  <div className="flex flex-col gap-4">
                    <div className="pb-3.5 border-b border-white/[0.08] flex flex-col gap-1.5">
                      <span className="font-mono text-[10.5px] uppercase tracking-[0.09em] text-[#E6A960]">
                        {revealed.ritual.tier === "spark"
                          ? t("ritualTierSpark")
                          : revealed.ritual.tier === "deeper"
                            ? t("ritualTierDeeper")
                            : t("ritualTierMidnight")}
                      </span>
                      <p dir="auto" className="font-serif italic text-[19px] text-[#C5C8D0]">
                        {revealed.ritual.prompt}
                      </p>
                    </div>
                    <blockquote
                      dir="auto"
                      className="font-serif text-[21px] sm:text-[25px] leading-[1.45] text-[#F3F2EE] whitespace-pre-wrap break-words [overflow-wrap:anywhere]"
                    >
                      &ldquo;{revealed.text}&rdquo;
                    </blockquote>
                  </div>
                )}

                {/* Revealed Async Blind Reveal Dilemma */}
                {revealed.ritual?.kind === "dilemma" && (
                  <div className="flex flex-col gap-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.08em] text-[#34D399]">
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>{t("ritualBlindReveal")}</span>
                      </span>
                      {readerDilemmaPick ? (
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-mono text-[11px] ${
                            readerDilemmaPick === revealed.ritual.authorPick
                              ? "bg-[#34D399]/10 border-[#34D399]/35 text-[#34D399]"
                              : "bg-[#E6A960]/10 border-[#E6A960]/35 text-[#F4BE7C]"
                          }`}
                        >
                          {readerDilemmaPick === revealed.ritual.authorPick
                            ? t("ritualSameWavelength")
                            : t("ritualDifferentWorlds")}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#34D399]/10 border border-[#34D399]/30 font-mono text-[11px] text-[#34D399]">
                          <Lock className="w-3 h-3" />
                          <span>{t("ritualPeerLocked")}</span>
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-2.5">
                      {(
                        [
                          ["A", revealed.ritual.optionA],
                          ["B", revealed.ritual.optionB],
                        ] as const
                      ).map(([key, label]) => {
                        const myChoice = readerDilemmaPick === key;
                        const peerChoice =
                          readerDilemmaPick !== null &&
                          revealed.ritual?.kind === "dilemma" &&
                          revealed.ritual.authorPick === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            disabled={readerDilemmaPick !== null}
                            onClick={() => setReaderDilemmaPick(key)}
                            className={`text-start rounded-xl p-4 border transition-all flex flex-col gap-2 ${
                              myChoice && peerChoice
                                ? "bg-[#34D399]/14 border-[#34D399]/45 text-[#F3F2EE]"
                                : myChoice
                                  ? "bg-[#E6A960]/12 border-[#E6A960]/45 text-[#F3F2EE]"
                                  : peerChoice
                                    ? "bg-white/[0.06] border-white/[0.2] text-[#F3F2EE]"
                                    : "bg-[#0D0E12] border-white/[0.09] hover:border-[#E6A960]/45 text-[#F3F2EE] cursor-pointer"
                            }`}
                          >
                            <span dir="auto" className="text-[15px] font-medium">
                              {label}
                            </span>
                            <div className="flex items-center gap-1.5 min-h-[18px]">
                              {myChoice && (
                                <span className="px-2 py-0.5 rounded-full bg-[#E6A960]/20 text-[#F4BE7C] font-mono text-[10px]">
                                  {t("shareCardYou")}
                                </span>
                              )}
                              {peerChoice && (
                                <span className="px-2 py-0.5 rounded-full bg-[#34D399]/20 text-[#34D399] font-mono text-[10px]">
                                  {t("shareCardStranger")}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Revealed Pass-It-On 3-Word Story */}
                {revealed.ritual?.kind === "story" && (
                  <div className="flex flex-col gap-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#93C5FD]">
                        {t("ritualThreeWordStory")}
                      </span>
                      <span className="font-mono text-[11px] text-[#8A8F9B] tabular-nums" dir="ltr">
                        {revealed.ritual.segments.length}/{revealed.ritual.maxTurns}
                      </span>
                    </div>

                    <p dir="auto" className="font-serif text-[22px] sm:text-[25px] leading-[1.48]">
                      {revealed.ritual.segments.map((seg, idx) => (
                        <span
                          key={`${idx}-${seg}`}
                          className={
                            idx === 0
                              ? "italic text-[#C5C8D0]"
                              : idx % 2 === 1
                                ? "text-[#F3F2EE]"
                                : "text-[#F4BE7C]"
                          }
                        >
                          {idx > 0 ? " " : ""}
                          {seg}
                        </span>
                      ))}
                    </p>

                    {revealed.ritual.segments.length < revealed.ritual.maxTurns && (
                      <form
                        onSubmit={handleContinueRevealedStory}
                        className="flex items-center gap-2 rounded-full bg-[#0D0E12] border border-white/[0.1] focus-within:border-[#E6A960]/55 ps-3.5 pe-2 py-1.5"
                      >
                        <input
                          type="text"
                          value={storyContinueDraft}
                          onChange={(e) => setStoryContinueDraft(e.target.value.slice(0, 80))}
                          placeholder={t("notesStoryPassPlaceholder")}
                          aria-label={t("notesStoryPassPlaceholder")}
                          dir="auto"
                          className="flex-1 min-w-0 bg-transparent border-none outline-none text-[16px] text-[#F3F2EE] placeholder:text-[#666B77]"
                        />
                        <span
                          dir="ltr"
                          className={`font-mono text-[11px] tabular-nums shrink-0 ${
                            continueValid
                              ? "text-[#34D399]"
                              : continueWords.length > 3
                                ? "text-[#F87171]"
                                : "text-[#666B77]"
                          }`}
                        >
                          {continueWords.length}/3
                        </span>
                        <button
                          type="submit"
                          disabled={!continueValid || submitting}
                          aria-label={t("notesStoryPassAria")}
                          className="w-8 h-8 rounded-full bg-[#E6A960] hover:bg-[#F4BE7C] disabled:bg-[#1E212B] disabled:text-[#666B77] text-[#090A0D] flex items-center justify-center shrink-0 cursor-pointer disabled:cursor-default"
                        >
                          <ArrowUp className="w-3.5 h-3.5 stroke-[2.5]" />
                        </button>
                      </form>
                    )}
                  </div>
                )}

                {/* Revealed Nocturnal Sketch */}
                {revealed.ritual?.kind === "sketch" && (
                  <div className="flex flex-col gap-3">
                    <span className="font-mono text-[11px] text-[#E6A960]">
                      {revealed.ritual.prompt}
                    </span>
                    <SketchPreview strokes={revealed.ritual.strokes} />
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-4">
                <div className="rounded-xl bg-[#0D0E12]/90 border border-white/[0.06] px-4 py-3.5 flex flex-col gap-2">
                  <div className="inline-flex items-center gap-2 font-mono text-[11px] text-[#34D399]">
                    <Flame className="w-3.5 h-3.5 shrink-0" />
                    <span>{t("notesBurnedNotice")}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {revealedAtmo && (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#E6A960]/[0.08] border border-[#E6A960]/25 font-mono text-[11px] text-[#E6A960]">
                        {revealedAtmo}
                      </span>
                    )}
                    {revealed.ambient && (
                      <button
                        type="button"
                        onClick={() =>
                          setAmbient((cur) =>
                            cur === revealed.ambient ? "off" : revealed.ambient!,
                          )
                        }
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border font-mono text-[11px] cursor-pointer ${
                          ambient === revealed.ambient
                            ? "bg-[#34D399]/15 border-[#34D399]/40 text-[#34D399]"
                            : "bg-white/[0.04] border-white/[0.1] text-[#C5C8D0] hover:border-[#34D399]/35"
                        }`}
                      >
                        <AudioLines className="w-3 h-3" />
                        <span>{sceneLabel(revealed.ambient)}</span>
                      </button>
                    )}
                  </div>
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
