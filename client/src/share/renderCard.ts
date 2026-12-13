import { drawNocturnalStrokes } from "../components/RitualCards";
import type { TimelineItem } from "../p2p/protocol";

export type ShareFormat = "auto" | "square" | "story";
export type PaperEdition = "obsidian" | "linen" | "indigo";

interface CardPalette {
  outerBg: string;
  haloInner: string;
  haloMid: string;
  haloOuter: string;
  cardTop: string;
  cardMid: string;
  cardBottom: string;
  cardStroke: string;
  divider: string;
  ink: string;
  slate: string;
  muted: string;
  wax: string;
  waxSoft: string;
  waxBorder: string;
  verdigris: string;
  verdigrisSoft: string;
  verdigrisBorder: string;
  twilight: string;
  meBubbleBg: string;
  meBubbleBorder: string;
  peerBubbleBg: string;
  peerBubbleBorder: string;
  ritualBg: string;
  ritualBorder: string;
  optBg: string;
  fadeStart: string;
  fadeEnd: string;
}

const CARD_PALETTES: Record<PaperEdition, CardPalette> = {
  obsidian: {
    outerBg: "#131117",
    haloInner: "rgba(245, 183, 105, 0.16)",
    haloMid: "rgba(94, 234, 212, 0.06)",
    haloOuter: "rgba(19, 17, 23, 0)",
    cardTop: "#1F1B26",
    cardMid: "#1B1822",
    cardBottom: "#17141D",
    cardStroke: "rgba(255, 245, 235, 0.12)",
    divider: "rgba(255, 245, 235, 0.09)",
    ink: "#F7F2EB",
    slate: "#B8AEA4",
    muted: "#948B84",
    wax: "#F5B769",
    waxSoft: "rgba(245, 183, 105, 0.16)",
    waxBorder: "rgba(245, 183, 105, 0.42)",
    verdigris: "#5EEAD4",
    verdigrisSoft: "rgba(94, 234, 212, 0.14)",
    verdigrisBorder: "rgba(94, 234, 212, 0.36)",
    twilight: "#F4978E",
    meBubbleBg: "rgba(245, 183, 105, 0.14)",
    meBubbleBorder: "rgba(245, 183, 105, 0.34)",
    peerBubbleBg: "#24202C",
    peerBubbleBorder: "rgba(255, 245, 235, 0.1)",
    ritualBg: "#221E29",
    ritualBorder: "rgba(255, 245, 235, 0.11)",
    optBg: "#14111A",
    fadeStart: "rgba(23, 20, 29, 0)",
    fadeEnd: "rgba(23, 20, 29, 0.96)",
  },
  indigo: {
    outerBg: "#0E1426",
    haloInner: "rgba(121, 151, 242, 0.14)",
    haloMid: "rgba(220, 93, 66, 0.05)",
    haloOuter: "rgba(14, 20, 38, 0)",
    cardTop: "#172242",
    cardMid: "#131C38",
    cardBottom: "#101830",
    cardStroke: "rgba(245, 240, 230, 0.12)",
    divider: "rgba(245, 240, 230, 0.09)",
    ink: "#F5F0E6",
    slate: "#A8B2CA",
    muted: "#7884A3",
    wax: "#DC5D42",
    waxSoft: "rgba(220, 93, 66, 0.16)",
    waxBorder: "rgba(220, 93, 66, 0.38)",
    verdigris: "#4CC3A4",
    verdigrisSoft: "rgba(76, 195, 164, 0.14)",
    verdigrisBorder: "rgba(76, 195, 164, 0.35)",
    twilight: "#7997F2",
    meBubbleBg: "rgba(121, 151, 242, 0.16)",
    meBubbleBorder: "rgba(121, 151, 242, 0.34)",
    peerBubbleBg: "#1B2648",
    peerBubbleBorder: "rgba(245, 240, 230, 0.1)",
    ritualBg: "#182342",
    ritualBorder: "rgba(245, 240, 230, 0.11)",
    optBg: "#0F162B",
    fadeStart: "rgba(16, 24, 48, 0)",
    fadeEnd: "rgba(16, 24, 48, 0.96)",
  },
  linen: {
    outerBg: "#EFE9DC",
    haloInner: "rgba(200, 75, 49, 0.08)",
    haloMid: "rgba(46, 68, 138, 0.04)",
    haloOuter: "rgba(239, 233, 220, 0)",
    cardTop: "#FCF9F4",
    cardMid: "#FBF8F2",
    cardBottom: "#F6F1E8",
    cardStroke: "rgba(23, 32, 59, 0.14)",
    divider: "rgba(23, 32, 59, 0.1)",
    ink: "#17203B",
    slate: "#56607A",
    muted: "#7C8498",
    wax: "#C84B31",
    waxSoft: "rgba(200, 75, 49, 0.1)",
    waxBorder: "rgba(200, 75, 49, 0.32)",
    verdigris: "#226A59",
    verdigrisSoft: "rgba(34, 106, 89, 0.1)",
    verdigrisBorder: "rgba(34, 106, 89, 0.32)",
    twilight: "#2E448A",
    meBubbleBg: "#E8ECF5",
    meBubbleBorder: "rgba(46, 68, 138, 0.22)",
    peerBubbleBg: "#F5F0E6",
    peerBubbleBorder: "rgba(23, 32, 59, 0.11)",
    ritualBg: "#F5F0E6",
    ritualBorder: "rgba(23, 32, 59, 0.12)",
    optBg: "#FBF8F2",
    fadeStart: "rgba(246, 241, 232, 0)",
    fadeEnd: "rgba(246, 241, 232, 0.96)",
  },
};

export interface CardLabels {
  you: string;
  stranger: string;
  footer: string;
  noteMeta: string;
  e2eBadge: string;
  blindReveal: string;
  threeWordStory: string;
  sharedCanvas: string;
  musicLoom: string;
  sameWavelength: string;
  differentWorlds: string;
}

export interface ChatCardOptions {
  items: TimelineItem[];
  format: ShareFormat;
  edition?: PaperEdition;
  atmosphereLabel: string | null;
  showTimestamps: boolean;
  locale: string;
  dir: "ltr" | "rtl";
  hostLabel: string;
  labels: CardLabels;
}

export interface NoteCardOptions {
  text: string;
  atmosphereLabel: string | null;
  ageLabel: string | null;
  format: ShareFormat;
  edition?: PaperEdition;
  dir: "ltr" | "rtl";
  hostLabel: string;
  labels: CardLabels;
}

export interface RenderedCard {
  dataUrl: string;
  width: number;
  height: number;
  truncated: boolean;
  canvas: HTMLCanvasElement;
}

const CARD_WIDTH = 1080;
const OUTER_PAD = 44;
const CARD_RADIUS = 36;
const INNER_PAD_X = 52;
const INNER_PAD_Y = 44;
const HEADER_HEIGHT = 64;
const FOOTER_HEIGHT = 56;
const MAX_AUTO_HEIGHT = 3200;
const MIN_AUTO_HEIGHT = 620;

const FONT_SERIF = '"Newsreader", Georgia, "Times New Roman", serif';
const FONT_SANS = '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", sans-serif';
const FONT_MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

const RTL_CHAR_RE = /[\u0591-\u07FF\uFB1D-\uFDFD\uFE70-\uFEFC]/;
const LTR_CHAR_RE = /[A-Za-z\u00C0-\u02B8\u0370-\u052F]/;

/** Returns "rtl" or "ltr" based on the first strong directional character in a string. */
export function detectTextDirection(text: string, fallback: "ltr" | "rtl"): "ltr" | "rtl" {
  for (const ch of text) {
    if (RTL_CHAR_RE.test(ch)) return "rtl";
    if (LTR_CHAR_RE.test(ch)) return "ltr";
  }
  return fallback;
}

/** Smart default selection: up to the latest 6 timeline items for crisp social cards. */
export function selectDefaultMessageIds(items: ReadonlyArray<{ id: string }>, limit = 6): string[] {
  return items.slice(-limit).map((m) => m.id);
}

/** Resolves a clean public attribution host (never leaks localhost/127.0.0.1). */
export function resolveShareHost(): string {
  if (typeof window === "undefined") return "vesper.vaari.dev";
  const { hostname, host } = window.location;
  if (!hostname || hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]") {
    return "vesper.vaari.dev";
  }
  return host;
}

/**
 * Wraps text into lines that fit within `maxWidth`, respecting explicit newlines
 * and gracefully breaking long unbroken tokens (URLs, CJK without spaces).
 */
export function wrapText(
  text: string,
  maxWidth: number,
  measure: (segment: string) => number,
): string[] {
  const lines: string[] = [];
  const paragraphs = text.replace(/\r\n/g, "\n").split("\n");

  for (const para of paragraphs) {
    if (para.length === 0) {
      lines.push("");
      continue;
    }

    // Split keeping whitespace runs so wrapping preserves spacing naturally
    const tokens = para.match(/\S+\s*|\s+/g) ?? [para];
    let current = "";

    for (const token of tokens) {
      const candidate = current + token;
      if (measure(candidate.trimEnd()) <= maxWidth) {
        current = candidate;
        continue;
      }

      if (current.trimEnd().length > 0) {
        lines.push(current.trimEnd());
        current = "";
      }

      const trimmedToken = token.trimStart();
      if (measure(trimmedToken.trimEnd()) <= maxWidth) {
        current = trimmedToken;
        continue;
      }

      // Token itself exceeds maxWidth (long URL or CJK sequence): break by grapheme/codepoint
      let chunk = "";
      for (const ch of Array.from(trimmedToken)) {
        const next = chunk + ch;
        if (chunk.length > 0 && measure(next) > maxWidth) {
          lines.push(chunk);
          chunk = ch;
        } else {
          chunk = next;
        }
      }
      current = chunk;
    }

    if (current.trimEnd().length > 0 || lines.length === 0) {
      lines.push(current.trimEnd());
    }
  }

  return lines;
}

export function buildTwitterIntentUrl(hostLabel: string): string {
  // Privacy invariant: NEVER place chat message text in external URL query strings.
  const caption = `https://${hostLabel}`;
  return `https://x.com/intent/tweet?text=${encodeURIComponent(caption)}`;
}

export function buildWhatsAppIntentUrl(hostLabel: string): string {
  // Privacy invariant: NEVER place chat message text in external URL query strings.
  const caption = `https://${hostLabel}`;
  return `https://api.whatsapp.com/send?text=${encodeURIComponent(caption)}`;
}

export function canNativeShareFiles(): boolean {
  if (typeof navigator === "undefined") return false;
  if (typeof navigator.share !== "function" || typeof navigator.canShare !== "function") {
    return false;
  }
  try {
    const probe = new File([new Uint8Array([137, 80, 78, 71])], "vesper.png", {
      type: "image/png",
    });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

export function canCopyImageToClipboard(): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.clipboard?.write === "function" &&
    typeof ClipboardItem !== "undefined"
  );
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Could not encode PNG"));
      },
      "image/png",
      1,
    );
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radii: number | [number, number, number, number],
): void {
  const [tl, tr, br, bl] = Array.isArray(radii) ? radii : [radii, radii, radii, radii];
  const rTL = Math.min(tl, w / 2, h / 2);
  const rTR = Math.min(tr, w / 2, h / 2);
  const rBR = Math.min(br, w / 2, h / 2);
  const rBL = Math.min(bl, w / 2, h / 2);

  ctx.beginPath();
  ctx.moveTo(x + rTL, y);
  ctx.lineTo(x + w - rTR, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rTR);
  ctx.lineTo(x + w, y + h - rBR);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rBR, y + h);
  ctx.lineTo(x + rBL, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rBL);
  ctx.lineTo(x, y + rTL);
  ctx.quadraticCurveTo(x, y, x + rTL, y);
  ctx.closePath();
}

function drawBackdropAndFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  p: CardPalette,
): { cardX: number; cardY: number; cardW: number; cardH: number } {
  ctx.fillStyle = p.outerBg;
  ctx.fillRect(0, 0, width, height);

  const halo = ctx.createRadialGradient(
    width * 0.5,
    height * 0.14,
    20,
    width * 0.5,
    height * 0.14,
    width * 0.72,
  );
  halo.addColorStop(0, p.haloInner);
  halo.addColorStop(0.42, p.haloMid);
  halo.addColorStop(1, p.haloOuter);
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, width, height);

  const cardX = OUTER_PAD;
  const cardY = OUTER_PAD;
  const cardW = width - OUTER_PAD * 2;
  const cardH = height - OUTER_PAD * 2;

  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, CARD_RADIUS);
  const surfaceGrad = ctx.createLinearGradient(0, cardY, 0, cardY + Math.min(cardH, 420));
  surfaceGrad.addColorStop(0, p.cardTop);
  surfaceGrad.addColorStop(0.45, p.cardMid);
  surfaceGrad.addColorStop(1, p.cardBottom);
  ctx.fillStyle = surfaceGrad;
  ctx.fill();

  ctx.lineWidth = 1.5;
  ctx.strokeStyle = p.cardStroke;
  ctx.stroke();
  ctx.restore();

  return { cardX, cardY, cardW, cardH };
}

function drawCardHeader(
  ctx: CanvasRenderingContext2D,
  cardX: number,
  cardY: number,
  cardW: number,
  dir: "ltr" | "rtl",
  badgeText: string,
  badgeWax: boolean,
  p: CardPalette,
): number {
  const left = cardX + INNER_PAD_X;
  const right = cardX + cardW - INNER_PAD_X;
  const centerY = cardY + INNER_PAD_Y + HEADER_HEIGHT / 2;
  const isRtl = dir === "rtl";

  ctx.save();
  const dotX = isRtl ? right - 8 : left + 8;
  ctx.fillStyle = p.wax;
  ctx.beginPath();
  ctx.arc(dotX, centerY, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = `500 38px ${FONT_SERIF}`;
  ctx.fillStyle = p.ink;
  ctx.textBaseline = "middle";
  ctx.direction = "ltr";
  ctx.textAlign = isRtl ? "right" : "left";
  ctx.fillText("vesper", isRtl ? dotX - 20 : dotX + 20, centerY - 1);
  ctx.restore();

  ctx.save();
  ctx.font = `500 19px ${FONT_MONO}`;
  ctx.direction = dir;
  const maxBadgeTextW = cardW - INNER_PAD_X * 2 - 220;
  let pillLabel = badgeText;
  while (pillLabel.length > 6 && ctx.measureText(pillLabel).width > maxBadgeTextW) {
    pillLabel = `${pillLabel.slice(0, -2)}…`;
  }
  const textW = ctx.measureText(pillLabel).width;
  const pillW = Math.min(textW + 48, maxBadgeTextW + 48);
  const pillH = 40;
  const pillX = isRtl ? left : right - pillW;
  const pillY = centerY - pillH / 2;

  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 999);
  ctx.fillStyle = badgeWax ? p.waxSoft : p.verdigrisSoft;
  ctx.fill();
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = badgeWax ? p.waxBorder : p.verdigrisBorder;
  ctx.stroke();

  const bDotX = isRtl ? pillX + pillW - 18 : pillX + 18;
  ctx.fillStyle = badgeWax ? p.wax : p.verdigris;
  ctx.beginPath();
  ctx.arc(bDotX, centerY, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = badgeWax ? p.wax : p.verdigris;
  ctx.textBaseline = "middle";
  ctx.textAlign = isRtl ? "right" : "left";
  ctx.fillText(pillLabel, isRtl ? bDotX - 12 : bDotX + 12, centerY + 0.5);
  ctx.restore();

  const dividerY = cardY + INNER_PAD_Y + HEADER_HEIGHT + 16;
  ctx.strokeStyle = p.divider;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(left, dividerY);
  ctx.lineTo(right, dividerY);
  ctx.stroke();

  return dividerY;
}

function drawCardFooter(
  ctx: CanvasRenderingContext2D,
  cardX: number,
  cardY: number,
  cardW: number,
  cardH: number,
  dir: "ltr" | "rtl",
  footerText: string,
  hostLabel: string,
  p: CardPalette,
): void {
  const left = cardX + INNER_PAD_X;
  const right = cardX + cardW - INNER_PAD_X;
  const dividerY = cardY + cardH - INNER_PAD_Y - FOOTER_HEIGHT;
  const centerY = dividerY + 18 + (FOOTER_HEIGHT - 18) / 2;
  const isRtl = dir === "rtl";

  ctx.strokeStyle = p.divider;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(left, dividerY);
  ctx.lineTo(right, dividerY);
  ctx.stroke();

  ctx.save();
  ctx.font = `500 20px ${FONT_MONO}`;
  ctx.direction = "ltr";
  const hostW = ctx.measureText(hostLabel).width;
  ctx.fillStyle = p.wax;
  ctx.textBaseline = "middle";
  ctx.textAlign = isRtl ? "left" : "right";
  ctx.fillText(hostLabel, isRtl ? left : right, centerY);
  ctx.restore();

  ctx.save();
  ctx.font = `400 19px ${FONT_MONO}`;
  ctx.direction = dir;
  const maxFooterW = cardW - INNER_PAD_X * 2 - hostW - 44;
  let label = footerText;
  while (label.length > 6 && ctx.measureText(label).width > maxFooterW) {
    label = `${label.slice(0, -2)}…`;
  }
  const dotX = isRtl ? right - 5 : left + 5;
  ctx.fillStyle = p.verdigris;
  ctx.beginPath();
  ctx.arc(dotX, centerY, 4.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = p.slate;
  ctx.textBaseline = "middle";
  ctx.textAlign = isRtl ? "right" : "left";
  ctx.fillText(label, isRtl ? dotX - 14 : dotX + 14, centerY);
  ctx.restore();
}

type LayoutEntry =
  | {
      kind: "message";
      item: Extract<TimelineItem, { kind: "message" }>;
      lines: string[];
      textDir: "ltr" | "rtl";
      bubbleW: number;
      bubbleH: number;
      showSenderLabel: boolean;
      showTimeLabel: boolean;
      timeText: string;
      gapBefore: number;
      sameAsPrev: boolean;
      sameAsNext: boolean;
    }
  | {
      kind: "question";
      item: Extract<TimelineItem, { kind: "question" }>;
      lines: string[];
      textDir: "ltr" | "rtl";
      cardH: number;
      gapBefore: number;
    }
  | {
      kind: "dilemma";
      item: Extract<TimelineItem, { kind: "dilemma" }>;
      linesA: string[];
      linesB: string[];
      cardH: number;
      gapBefore: number;
    }
  | {
      kind: "story";
      item: Extract<TimelineItem, { kind: "story" }>;
      fullText: string;
      lines: string[];
      textDir: "ltr" | "rtl";
      cardH: number;
      gapBefore: number;
    }
  | {
      kind: "artwork";
      item: Extract<TimelineItem, { kind: "artwork" }>;
      artH: number;
      cardH: number;
      gapBefore: number;
    }
  | {
      kind: "music";
      item: Extract<TimelineItem, { kind: "music" }>;
      gridH: number;
      cardH: number;
      gapBefore: number;
    };

function layoutChatBubbles(
  ctx: CanvasRenderingContext2D,
  options: ChatCardOptions,
  contentWidth: number,
  scale: number,
): { items: LayoutEntry[]; totalHeight: number } {
  const fontSize = Math.round(30 * scale);
  const lineHeight = Math.round(44 * scale);
  const serifSize = Math.round(33 * scale);
  const serifLineHeight = Math.round(47 * scale);
  const padX = Math.round(28 * scale);
  const padY = Math.round(22 * scale);
  const labelHeight = Math.round(28 * scale);
  const timeHeight = Math.round(26 * scale);
  const maxBubbleW = Math.round(contentWidth * 0.8);
  const maxTextW = maxBubbleW - padX * 2;
  const minBubbleW = Math.round(92 * scale);

  const items: LayoutEntry[] = [];
  let totalHeight = 0;

  options.items.forEach((entry, idx) => {
    const prev = options.items[idx - 1];
    const next = options.items[idx + 1];

    if (entry.kind === "message") {
      ctx.font = `400 ${fontSize}px ${FONT_SANS}`;
      const measure = (s: string) => ctx.measureText(s).width;
      const sameAsPrev =
        prev?.kind === "message" &&
        prev.sender === entry.sender &&
        entry.timestamp - prev.timestamp < 90_000;
      const sameAsNext =
        next?.kind === "message" &&
        next.sender === entry.sender &&
        next.timestamp - entry.timestamp < 90_000;

      const lines = wrapText(entry.text, maxTextW, measure);
      let widest = 0;
      for (const line of lines) widest = Math.max(widest, measure(line));

      const bubbleW = Math.max(minBubbleW, Math.min(maxBubbleW, Math.ceil(widest + padX * 2 + 2)));
      const bubbleH = Math.max(Math.round(62 * scale), lines.length * lineHeight + padY * 2);
      const showSenderLabel = !sameAsPrev;
      const showTimeLabel = options.showTimestamps && !sameAsNext;
      const gapBefore =
        idx === 0 ? 0 : sameAsPrev ? Math.round(10 * scale) : Math.round(26 * scale);
      const timeText = showTimeLabel
        ? new Date(entry.timestamp).toLocaleTimeString(options.locale, {
            hour: "2-digit",
            minute: "2-digit",
          })
        : "";

      totalHeight +=
        gapBefore +
        (showSenderLabel ? labelHeight : 0) +
        bubbleH +
        (showTimeLabel ? timeHeight : 0);

      items.push({
        kind: "message",
        item: entry,
        lines,
        textDir: detectTextDirection(entry.text, options.dir),
        bubbleW,
        bubbleH,
        showSenderLabel,
        showTimeLabel,
        timeText,
        gapBefore,
        sameAsPrev,
        sameAsNext,
      });
      return;
    }

    const gapBefore = idx === 0 ? 0 : Math.round(28 * scale);

    if (entry.kind === "question") {
      ctx.font = `400 ${serifSize}px ${FONT_SERIF}`;
      const lines = wrapText(
        entry.prompt,
        contentWidth - Math.round(64 * scale),
        (s) => ctx.measureText(s).width,
      );
      const cardH =
        Math.round(76 * scale) + lines.length * serifLineHeight + Math.round(28 * scale);
      totalHeight += gapBefore + cardH;
      items.push({
        kind: "question",
        item: entry,
        lines,
        textDir: detectTextDirection(entry.prompt, options.dir),
        cardH,
        gapBefore,
      });
      return;
    }

    if (entry.kind === "dilemma") {
      const optFont = Math.round(24 * scale);
      const optLineH = Math.round(34 * scale);
      ctx.font = `500 ${optFont}px ${FONT_SANS}`;
      const colW = Math.floor((contentWidth - Math.round(80 * scale)) / 2) - Math.round(32 * scale);
      const linesA = wrapText(entry.optionA, colW, (s) => ctx.measureText(s).width);
      const linesB = wrapText(entry.optionB, colW, (s) => ctx.measureText(s).width);
      const boxH = Math.max(linesA.length, linesB.length) * optLineH + Math.round(58 * scale);
      const cardH = Math.round(82 * scale) + boxH + Math.round(24 * scale);
      totalHeight += gapBefore + cardH;
      items.push({ kind: "dilemma", item: entry, linesA, linesB, cardH, gapBefore });
      return;
    }

    if (entry.kind === "story") {
      const fullText = entry.segments.map((s) => s.text).join(" ");
      ctx.font = `400 ${serifSize}px ${FONT_SERIF}`;
      const lines = wrapText(
        fullText,
        contentWidth - Math.round(64 * scale),
        (s) => ctx.measureText(s).width,
      );
      const cardH =
        Math.round(76 * scale) + lines.length * serifLineHeight + Math.round(28 * scale);
      totalHeight += gapBefore + cardH;
      items.push({
        kind: "story",
        item: entry,
        fullText,
        lines,
        textDir: detectTextDirection(fullText, options.dir),
        cardH,
        gapBefore,
      });
      return;
    }

    if (entry.kind === "artwork") {
      const artH = Math.round((contentWidth - Math.round(32 * scale)) * 0.56);
      const cardH = Math.round(66 * scale) + artH + Math.round(20 * scale);
      totalHeight += gapBefore + cardH;
      items.push({ kind: "artwork", item: entry, artH, cardH, gapBefore });
      return;
    }

    if (entry.kind === "music") {
      const gridH = Math.round(168 * scale);
      const cardH = Math.round(74 * scale) + gridH + Math.round(24 * scale);
      totalHeight += gapBefore + cardH;
      items.push({ kind: "music", item: entry, gridH, cardH, gapBefore });
    }
  });

  return { items, totalHeight };
}

function getFixedHeight(format: ShareFormat): number | null {
  if (format === "square") return 1080;
  if (format === "story") return 1920;
  return null;
}

export async function renderChatCard(options: ChatCardOptions): Promise<RenderedCard> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");

  const cardW = CARD_WIDTH - OUTER_PAD * 2;
  const contentWidth = cardW - INNER_PAD_X * 2;
  const chromeHeight = OUTER_PAD * 2 + INNER_PAD_Y * 2 + HEADER_HEIGHT + 16 + FOOTER_HEIGHT + 72;

  const fixedH = getFixedHeight(options.format);
  let scale = 1;
  let layout = layoutChatBubbles(ctx, options, contentWidth, scale);

  if (fixedH !== null) {
    const availH = fixedH - chromeHeight;
    // Gently scale typography down to 0.78x before truncating so 1:1 and 9:16 fit comfortably
    if (layout.totalHeight > availH) {
      for (const candidate of [0.92, 0.85, 0.78]) {
        const nextLayout = layoutChatBubbles(ctx, options, contentWidth, candidate);
        scale = candidate;
        layout = nextLayout;
        if (layout.totalHeight <= availH) break;
      }
    }
  }

  const targetHeight =
    fixedH !== null
      ? fixedH
      : Math.max(
          MIN_AUTO_HEIGHT,
          Math.min(MAX_AUTO_HEIGHT, Math.ceil(layout.totalHeight + chromeHeight)),
        );

  canvas.width = CARD_WIDTH;
  canvas.height = targetHeight;

  const p = CARD_PALETTES[options.edition ?? "indigo"];
  const { cardX, cardY, cardH } = drawBackdropAndFrame(ctx, CARD_WIDTH, targetHeight, p);
  const badgeText = options.atmosphereLabel ?? options.labels.e2eBadge;
  const headerBottomY = drawCardHeader(
    ctx,
    cardX,
    cardY,
    cardW,
    options.dir,
    badgeText,
    Boolean(options.atmosphereLabel),
    p,
  );

  const footerTopY = cardY + cardH - INNER_PAD_Y - FOOTER_HEIGHT;
  const bodyTopY = headerBottomY + 36;
  const bodyBottomY = footerTopY - 36;
  const availBodyH = bodyBottomY - bodyTopY;

  const truncated = layout.totalHeight > availBodyH + 1;
  const startY = truncated
    ? bodyTopY
    : bodyTopY + Math.max(0, Math.floor((availBodyH - layout.totalHeight) / 2));

  const contentLeft = cardX + INNER_PAD_X;
  const contentRight = cardX + cardW - INNER_PAD_X;
  const isRtl = options.dir === "rtl";

  const fontSize = Math.round(30 * scale);
  const lineHeight = Math.round(44 * scale);
  const padX = Math.round(28 * scale);
  const padY = Math.round(22 * scale);
  const labelHeight = Math.round(28 * scale);
  const timeHeight = Math.round(26 * scale);
  const rLg = Math.round(28 * scale);
  const rMd = Math.round(11 * scale);
  const rTail = Math.round(8 * scale);

  // Clip message stream cleanly within the body region
  ctx.save();
  ctx.beginPath();
  ctx.rect(cardX + 2, bodyTopY - 8, cardW - 4, availBodyH + 16);
  ctx.clip();

  let cursorY = startY;
  const serifSize = Math.round(33 * scale);
  const serifLineHeight = Math.round(47 * scale);

  for (const entry of layout.items) {
    cursorY += entry.gapBefore;

    if (entry.kind === "message") {
      const isMe = entry.item.sender === "me";
      const alignRight = isRtl ? !isMe : isMe;
      const bubbleX = alignRight ? contentRight - entry.bubbleW : contentLeft;

      if (entry.showSenderLabel) {
        ctx.save();
        ctx.font = `500 ${Math.round(18 * scale)}px ${FONT_MONO}`;
        ctx.direction = options.dir;
        ctx.fillStyle = isMe ? p.wax : p.slate;
        ctx.textBaseline = "alphabetic";
        ctx.textAlign = alignRight ? "right" : "left";
        const labelX = alignRight ? contentRight - 6 : contentLeft + 6;
        ctx.fillText(
          isMe ? options.labels.you : options.labels.stranger,
          labelX,
          cursorY + labelHeight - Math.round(9 * scale),
        );
        ctx.restore();
        cursorY += labelHeight;
      }

      const radii: [number, number, number, number] = alignRight
        ? [rLg, entry.sameAsPrev ? rMd : rLg, entry.sameAsNext ? rMd : rTail, rLg]
        : [entry.sameAsPrev ? rMd : rLg, rLg, rLg, entry.sameAsNext ? rMd : rTail];

      ctx.save();
      drawRoundedRect(ctx, bubbleX, cursorY, entry.bubbleW, entry.bubbleH, radii);
      ctx.fillStyle = isMe ? p.meBubbleBg : p.peerBubbleBg;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = isMe ? p.meBubbleBorder : p.peerBubbleBorder;
      ctx.stroke();

      ctx.font = `400 ${fontSize}px ${FONT_SANS}`;
      ctx.fillStyle = p.ink;
      ctx.textBaseline = "top";
      ctx.direction = entry.textDir;
      const textIsRtl = entry.textDir === "rtl";
      ctx.textAlign = textIsRtl ? "right" : "left";
      const textX = textIsRtl ? bubbleX + entry.bubbleW - padX : bubbleX + padX;
      let lineY = cursorY + padY + Math.round((lineHeight - fontSize) / 4);
      for (const line of entry.lines) {
        ctx.fillText(line, textX, lineY);
        lineY += lineHeight;
      }
      ctx.restore();

      cursorY += entry.bubbleH;

      if (entry.showTimeLabel) {
        ctx.save();
        ctx.font = `400 ${Math.round(17 * scale)}px ${FONT_MONO}`;
        ctx.fillStyle = p.muted;
        ctx.direction = "ltr";
        ctx.textBaseline = "top";
        ctx.textAlign = alignRight ? "right" : "left";
        const timeX = alignRight ? contentRight - 6 : contentLeft + 6;
        ctx.fillText(entry.timeText, timeX, cursorY + Math.round(7 * scale));
        ctx.restore();
        cursorY += timeHeight;
      }
      continue;
    }

    // Inline Ritual Card Frame
    ctx.save();
    drawRoundedRect(ctx, contentLeft, cursorY, contentWidth, entry.cardH, Math.round(24 * scale));
    ctx.fillStyle = p.ritualBg;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = p.ritualBorder;
    ctx.stroke();

    const innerPad = Math.round(32 * scale);

    if (entry.kind === "question") {
      ctx.font = `500 ${Math.round(17 * scale)}px ${FONT_MONO}`;
      ctx.fillStyle = p.wax;
      ctx.textBaseline = "top";
      ctx.textAlign = isRtl ? "right" : "left";
      ctx.fillText(
        entry.item.tier.toUpperCase(),
        isRtl ? contentRight - innerPad : contentLeft + innerPad,
        cursorY + Math.round(24 * scale),
      );

      ctx.font = `italic 400 ${serifSize}px ${FONT_SERIF}`;
      ctx.fillStyle = p.ink;
      ctx.direction = entry.textDir;
      const tRtl = entry.textDir === "rtl";
      ctx.textAlign = tRtl ? "right" : "left";
      let ly = cursorY + Math.round(64 * scale);
      for (const line of entry.lines) {
        ctx.fillText(line, tRtl ? contentRight - innerPad : contentLeft + innerPad, ly);
        ly += serifLineHeight;
      }
    } else if (entry.kind === "dilemma") {
      const revealed = entry.item.myPick !== null && entry.item.peerPick !== null;
      const matched = revealed && entry.item.myPick === entry.item.peerPick;

      ctx.font = `500 ${Math.round(17 * scale)}px ${FONT_MONO}`;
      ctx.fillStyle = p.slate;
      ctx.textBaseline = "top";
      ctx.textAlign = isRtl ? "right" : "left";
      ctx.fillText(
        options.labels.blindReveal.toUpperCase(),
        isRtl ? contentRight - innerPad : contentLeft + innerPad,
        cursorY + Math.round(24 * scale),
      );

      if (revealed) {
        ctx.fillStyle = matched ? p.verdigris : p.wax;
        ctx.textAlign = isRtl ? "left" : "right";
        ctx.fillText(
          matched ? options.labels.sameWavelength : options.labels.differentWorlds,
          isRtl ? contentLeft + innerPad : contentRight - innerPad,
          cursorY + Math.round(24 * scale),
        );
      }

      const gap = Math.round(16 * scale);
      const colW = Math.floor((contentWidth - innerPad * 2 - gap) / 2);
      const boxY = cursorY + Math.round(66 * scale);
      const boxH = entry.cardH - Math.round(90 * scale);
      const optFont = Math.round(24 * scale);
      const optLineH = Math.round(34 * scale);

      for (const [colIdx, key, optLines] of [
        [0, "A", entry.linesA],
        [1, "B", entry.linesB],
      ] as const) {
        const bx = contentLeft + innerPad + colIdx * (colW + gap);
        const byMe = entry.item.myPick === key;
        const byPeer = revealed && entry.item.peerPick === key;
        drawRoundedRect(ctx, bx, boxY, colW, boxH, Math.round(16 * scale));
        ctx.fillStyle = byMe && byPeer ? p.verdigrisSoft : byMe ? p.waxSoft : p.optBg;
        ctx.fill();
        ctx.strokeStyle = byMe && byPeer ? p.verdigrisBorder : byMe ? p.waxBorder : p.ritualBorder;
        ctx.stroke();

        ctx.font = `500 ${optFont}px ${FONT_SANS}`;
        ctx.fillStyle = p.ink;
        ctx.direction = options.dir;
        ctx.textAlign = isRtl ? "right" : "left";
        let ly = boxY + Math.round(18 * scale);
        for (const l of optLines) {
          ctx.fillText(
            l,
            isRtl ? bx + colW - Math.round(16 * scale) : bx + Math.round(16 * scale),
            ly,
          );
          ly += optLineH;
        }

        const tags: string[] = [];
        if (byMe) tags.push(options.labels.you);
        if (byPeer) tags.push(options.labels.stranger);
        if (tags.length > 0) {
          ctx.font = `500 ${Math.round(16 * scale)}px ${FONT_MONO}`;
          ctx.fillStyle = byPeer && !byMe ? p.verdigris : p.wax;
          ctx.fillText(
            tags.join(" · "),
            isRtl ? bx + colW - Math.round(16 * scale) : bx + Math.round(16 * scale),
            boxY + boxH - Math.round(28 * scale),
          );
        }
      }
    } else if (entry.kind === "story") {
      ctx.font = `500 ${Math.round(17 * scale)}px ${FONT_MONO}`;
      ctx.fillStyle = p.twilight;
      ctx.textBaseline = "top";
      ctx.textAlign = isRtl ? "right" : "left";
      ctx.fillText(
        options.labels.threeWordStory.toUpperCase(),
        isRtl ? contentRight - innerPad : contentLeft + innerPad,
        cursorY + Math.round(24 * scale),
      );

      ctx.font = `400 ${serifSize}px ${FONT_SERIF}`;
      ctx.fillStyle = p.ink;
      ctx.direction = entry.textDir;
      const tRtl = entry.textDir === "rtl";
      ctx.textAlign = tRtl ? "right" : "left";
      let ly = cursorY + Math.round(64 * scale);
      for (const line of entry.lines) {
        ctx.fillText(line, tRtl ? contentRight - innerPad : contentLeft + innerPad, ly);
        ly += serifLineHeight;
      }
    } else if (entry.kind === "artwork") {
      ctx.font = `500 ${Math.round(17 * scale)}px ${FONT_MONO}`;
      ctx.fillStyle = p.wax;
      ctx.textBaseline = "top";
      ctx.textAlign = isRtl ? "right" : "left";
      ctx.fillText(
        `${options.labels.sharedCanvas.toUpperCase()} · ${entry.item.prompt}`,
        isRtl ? contentRight - innerPad : contentLeft + innerPad,
        cursorY + Math.round(22 * scale),
      );

      const artX = contentLeft + Math.round(16 * scale);
      const artY = cursorY + Math.round(58 * scale);
      const artW = contentWidth - Math.round(32 * scale);
      ctx.save();
      drawRoundedRect(ctx, artX, artY, artW, entry.artH, Math.round(16 * scale));
      ctx.clip();
      ctx.translate(artX, artY);
      drawNocturnalStrokes(ctx, artW, entry.artH, entry.item.strokes, 4 * scale);
      ctx.restore();
    } else if (entry.kind === "music") {
      ctx.font = `500 ${Math.round(17 * scale)}px ${FONT_MONO}`;
      ctx.textBaseline = "top";

      const bpmText = `${entry.item.bpm} BPM`;
      ctx.direction = "ltr";
      const bpmW = ctx.measureText(bpmText).width;
      ctx.fillStyle = p.slate;
      ctx.textAlign = isRtl ? "left" : "right";
      ctx.fillText(
        bpmText,
        isRtl ? contentLeft + innerPad : contentRight - innerPad,
        cursorY + Math.round(22 * scale),
      );

      ctx.direction = options.dir;
      const maxTitleW = Math.max(80, contentWidth - innerPad * 2 - bpmW - Math.round(24 * scale));
      let musicTitle = `${options.labels.musicLoom.toUpperCase()} · ${entry.item.title}`;
      while (musicTitle.length > 6 && ctx.measureText(musicTitle).width > maxTitleW) {
        musicTitle = `${musicTitle.slice(0, -2)}…`;
      }
      ctx.fillStyle = p.wax;
      ctx.textAlign = isRtl ? "right" : "left";
      ctx.fillText(
        musicTitle,
        isRtl ? contentRight - innerPad : contentLeft + innerPad,
        cursorY + Math.round(22 * scale),
      );

      const gx = contentLeft + Math.round(20 * scale);
      const gy = cursorY + Math.round(62 * scale);
      const gw = contentWidth - Math.round(40 * scale);
      const gh = entry.gridH;

      drawRoundedRect(ctx, gx, gy, gw, gh, Math.round(16 * scale));
      ctx.fillStyle = p.optBg;
      ctx.fill();
      ctx.strokeStyle = p.ritualBorder;
      ctx.stroke();

      const pad = Math.round(12 * scale);
      const cellGap = Math.round(5 * scale);
      const cols = 16;
      const rows = 6;
      const cw = (gw - pad * 2 - cellGap * (cols - 1)) / cols;
      const ch = (gh - pad * 2 - cellGap * (rows - 1)) / rows;

      const activeMap = new Map<string, "me" | "stranger">();
      for (const c of entry.item.cells) {
        activeMap.set(`${c.row}:${c.col}`, c.by);
      }

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cx = gx + pad + c * (cw + cellGap);
          const cy = gy + pad + r * (ch + cellGap);
          const owner = activeMap.get(`${r}:${c}`);
          drawRoundedRect(ctx, cx, cy, cw, ch, Math.round(5 * scale));
          if (owner) {
            ctx.fillStyle = owner === "me" ? p.wax : p.verdigris;
            ctx.fill();
          } else {
            ctx.fillStyle = c % 4 === 0 ? p.cardStroke : p.divider;
            ctx.fill();
          }
        }
      }
    }

    ctx.restore();
    cursorY += entry.cardH;
  }

  // Soft bottom fade if fixed-aspect card truncated overflowing messages
  if (truncated) {
    const fadeH = 96;
    const fade = ctx.createLinearGradient(0, bodyBottomY - fadeH, 0, bodyBottomY + 8);
    fade.addColorStop(0, p.fadeStart);
    fade.addColorStop(1, p.fadeEnd);
    ctx.fillStyle = fade;
    ctx.fillRect(cardX + 2, bodyBottomY - fadeH, cardW - 4, fadeH + 8);
  }
  ctx.restore();

  drawCardFooter(
    ctx,
    cardX,
    cardY,
    cardW,
    cardH,
    options.dir,
    options.labels.footer,
    options.hostLabel,
    p,
  );

  return {
    dataUrl: canvas.toDataURL("image/png"),
    width: CARD_WIDTH,
    height: targetHeight,
    truncated,
    canvas,
  };
}

export async function renderNoteCard(options: NoteCardOptions): Promise<RenderedCard> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");

  const cardW = CARD_WIDTH - OUTER_PAD * 2;
  const contentWidth = cardW - INNER_PAD_X * 2 - 24;
  const noteDir = detectTextDirection(options.text, options.dir);
  const isRtl = noteDir === "rtl";

  // Pick editorial serif scale based on note length
  let fontSize = options.text.length <= 120 ? 44 : options.text.length <= 280 ? 36 : 30;
  let lineHeight = Math.round(fontSize * 1.46);
  ctx.font = `400 ${fontSize}px ${FONT_SERIF}`;
  let lines = wrapText(options.text, contentWidth, (s) => ctx.measureText(s).width);

  const fixedH = getFixedHeight(options.format);
  const chromeHeight = OUTER_PAD * 2 + INNER_PAD_Y * 2 + HEADER_HEIGHT + 16 + FOOTER_HEIGHT + 190;

  if (fixedH !== null) {
    const availH = fixedH - chromeHeight;
    while (lines.length * lineHeight > availH && fontSize > 24) {
      fontSize -= 3;
      lineHeight = Math.round(fontSize * 1.44);
      ctx.font = `400 ${fontSize}px ${FONT_SERIF}`;
      lines = wrapText(options.text, contentWidth, (s) => ctx.measureText(s).width);
    }
  }

  const quoteBlockH = lines.length * lineHeight;
  const targetHeight =
    fixedH !== null
      ? fixedH
      : Math.max(660, Math.min(MAX_AUTO_HEIGHT, Math.ceil(quoteBlockH + chromeHeight + 40)));

  canvas.width = CARD_WIDTH;
  canvas.height = targetHeight;

  const p = CARD_PALETTES[options.edition ?? "indigo"];
  const { cardX, cardY, cardH } = drawBackdropAndFrame(ctx, CARD_WIDTH, targetHeight, p);
  const badgeText = options.atmosphereLabel ?? options.labels.e2eBadge;
  const headerBottomY = drawCardHeader(
    ctx,
    cardX,
    cardY,
    cardW,
    options.dir,
    badgeText,
    Boolean(options.atmosphereLabel),
    p,
  );

  const footerTopY = cardY + cardH - INNER_PAD_Y - FOOTER_HEIGHT;
  const bodyTopY = headerBottomY + 40;
  const bodyBottomY = footerTopY - 40;
  const availBodyH = bodyBottomY - bodyTopY;
  const totalBlockH = 56 + quoteBlockH + 46;
  const truncated = totalBlockH > availBodyH + 1;
  const startY = truncated
    ? bodyTopY
    : bodyTopY + Math.max(0, Math.floor((availBodyH - totalBlockH) / 2));

  const left = cardX + INNER_PAD_X + 12;
  const right = cardX + cardW - INNER_PAD_X - 12;

  ctx.save();
  ctx.beginPath();
  ctx.rect(cardX + 2, bodyTopY - 8, cardW - 4, availBodyH + 16);
  ctx.clip();

  // Terracotta opening quotation glyph
  ctx.font = `italic 400 84px ${FONT_SERIF}`;
  ctx.fillStyle = p.wax;
  ctx.textBaseline = "top";
  ctx.textAlign = isRtl ? "right" : "left";
  ctx.fillText(isRtl ? "”" : "“", isRtl ? right : left, startY - 12);

  // Editorial serif quote
  ctx.font = `400 ${fontSize}px ${FONT_SERIF}`;
  ctx.fillStyle = p.ink;
  ctx.direction = noteDir;
  ctx.textAlign = isRtl ? "right" : "left";
  let y = startY + 56;
  for (const line of lines) {
    ctx.fillText(line, isRtl ? right : left, y);
    y += lineHeight;
  }

  // Burned-after-reading metadata line
  const metaParts = [options.labels.noteMeta];
  if (options.ageLabel) metaParts.push(options.ageLabel);
  ctx.font = `400 20px ${FONT_MONO}`;
  ctx.fillStyle = p.verdigris;
  ctx.direction = options.dir;
  ctx.textAlign = options.dir === "rtl" ? "right" : "left";
  ctx.fillText(metaParts.join(" · "), options.dir === "rtl" ? right : left, y + 24);

  if (truncated) {
    const fadeH = 96;
    const fade = ctx.createLinearGradient(0, bodyBottomY - fadeH, 0, bodyBottomY + 8);
    fade.addColorStop(0, p.fadeStart);
    fade.addColorStop(1, p.fadeEnd);
    ctx.fillStyle = fade;
    ctx.fillRect(cardX + 2, bodyBottomY - fadeH, cardW - 4, fadeH + 8);
  }
  ctx.restore();

  drawCardFooter(
    ctx,
    cardX,
    cardY,
    cardW,
    cardH,
    options.dir,
    options.labels.footer,
    options.hostLabel,
    p,
  );

  return {
    dataUrl: canvas.toDataURL("image/png"),
    width: CARD_WIDTH,
    height: targetHeight,
    truncated,
    canvas,
  };
}
