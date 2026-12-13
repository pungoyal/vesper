import type { BrushSize, CanvasStroke, CanvasTool, SymmetryMode } from "./types";

/** Shared deterministic starfield coordinates for the nocturnal constellation canvas & snapshots. */
export const STARFIELD_DOTS: ReadonlyArray<readonly [number, number, number]> = [
  [0.09, 0.14, 1.3],
  [0.21, 0.08, 1.0],
  [0.37, 0.19, 1.4],
  [0.54, 0.11, 1.1],
  [0.73, 0.15, 1.5],
  [0.88, 0.09, 1.0],
  [0.14, 0.42, 1.1],
  [0.46, 0.36, 1.0],
  [0.84, 0.39, 1.3],
  [0.07, 0.71, 1.2],
  [0.29, 0.64, 1.0],
  [0.62, 0.72, 1.4],
  [0.91, 0.67, 1.1],
  [0.18, 0.89, 1.2],
  [0.49, 0.86, 1.0],
  [0.78, 0.91, 1.3],
];

const SIZE_MULT: Record<BrushSize, number> = {
  s: 0.52,
  m: 1,
  l: 1.95,
};

/** Deterministic pseudo-random helper so stardust particles render identically on both peers & PNG exports. */
function hash01(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function getSymmetryTransforms(
  sym: SymmetryMode,
): Array<(pt: [number, number]) => [number, number]> {
  if (sym === 2) {
    return [([x, y]) => [x, y], ([x, y]) => [1 - x, y]];
  }
  if (sym === 4) {
    return [
      ([x, y]) => [x, y],
      ([x, y]) => [1 - x, y],
      ([x, y]) => [x, 1 - y],
      ([x, y]) => [1 - x, 1 - y],
    ];
  }
  return [([x, y]) => [x, y]];
}

function drawSinglePath(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  points: ReadonlyArray<[number, number]>,
  tool: CanvasTool,
  color: string,
  lineWidth: number,
): void {
  if (points.length === 0) return;

  if (tool === "stardust") {
    ctx.save();
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = lineWidth * 3.2;

    for (let i = 0; i < points.length; i++) {
      const [nx, ny] = points[i]!;
      const px = nx * width;
      const py = ny * height;
      const spread = lineWidth * 4.5;
      // 3 deterministic sparkles per point
      for (let k = 0; k < 3; k++) {
        const seed = nx * 131 + ny * 257 + i * 17 + k * 31;
        const angle = hash01(seed) * Math.PI * 2;
        const dist = hash01(seed + 7) * spread;
        const radius = Math.max(0.8, (0.4 + hash01(seed + 13) * 0.95) * (lineWidth * 0.55));
        const sx = px + Math.cos(angle) * dist;
        const sy = py + Math.sin(angle) * dist;
        ctx.globalAlpha = 0.45 + hash01(seed + 19) * 0.55;
        ctx.beginPath();
        ctx.arc(sx, sy, radius, 0, Math.PI * 2);
        ctx.fill();
      }
      // Occasional 4-point star glint
      if (i % 5 === 0) {
        const arm = lineWidth * 1.6;
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1, lineWidth * 0.28);
        ctx.beginPath();
        ctx.moveTo(px - arm, py);
        ctx.lineTo(px + arm, py);
        ctx.moveTo(px, py - arm);
        ctx.lineTo(px, py + arm);
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

  if (tool === "line") {
    const [x0, y0] = points[0]!;
    const [x1, y1] = points[points.length - 1]!;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineCap = "round";
    ctx.lineWidth = lineWidth * 0.85;
    ctx.shadowColor = color;
    ctx.shadowBlur = lineWidth * 3.2;

    ctx.beginPath();
    ctx.moveTo(x0 * width, y0 * height);
    ctx.lineTo(x1 * width, y1 * height);
    ctx.stroke();

    // Glowing constellation endpoint star-nodes
    const nodeR = Math.max(2.4, lineWidth * 0.82);
    for (const [nx, ny] of [
      [x0, y0],
      [x1, y1],
    ] as const) {
      ctx.beginPath();
      ctx.arc(nx * width, ny * height, nodeR, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (tool === "eraser") {
    ctx.strokeStyle = "#110E16";
    ctx.fillStyle = "#110E16";
    ctx.lineWidth = lineWidth * 3.2;
    ctx.shadowBlur = 0;
  } else if (tool === "aurora") {
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.24;
    ctx.lineWidth = lineWidth * 3.4;
    ctx.shadowColor = color;
    ctx.shadowBlur = lineWidth * 5;
  } else {
    // Luminous glow pen
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.shadowColor = color;
    ctx.shadowBlur = lineWidth * 3.4;
  }

  if (points.length === 1) {
    const [x, y] = points[0]!;
    ctx.beginPath();
    ctx.arc(x * width, y * height, ctx.lineWidth * 0.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    const [x0, y0] = points[0]!;
    ctx.moveTo(x0 * width, y0 * height);
    for (let i = 1; i < points.length; i++) {
      const [px, py] = points[i - 1]!;
      const [cx, cy] = points[i]!;
      const mx = ((px + cx) / 2) * width;
      const my = ((py + cy) / 2) * height;
      ctx.quadraticCurveTo(px * width, py * height, mx, my);
    }
    const [lx, ly] = points[points.length - 1]!;
    ctx.lineTo(lx * width, ly * height);
    ctx.stroke();
  }
  ctx.restore();
}

export interface DrawCanvasOptions {
  baseLineWidth?: number;
  guideSymmetry?: SymmetryMode;
  showGrid?: boolean;
}

/**
 * Renders the nocturnal obsidian backdrop + starfield/grid + all multi-brush strokes
 * identically across Live P2P Canvas, Async Sketchpad, inline ArtworkCard, and 1080px PNG exports.
 */
export function renderNocturnalCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  strokes: readonly CanvasStroke[],
  options: DrawCanvasOptions = {},
): void {
  const baseLineWidth = options.baseLineWidth ?? 4.2;
  ctx.fillStyle = "#110E16";
  ctx.fillRect(0, 0, width, height);

  // Subtle warm candlelit midnight velvet sheen
  const grad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.42,
    10,
    width * 0.5,
    height * 0.42,
    Math.max(width, height) * 0.72,
  );
  grad.addColorStop(0, "rgba(245, 183, 105, 0.085)");
  grad.addColorStop(0.55, "rgba(94, 234, 212, 0.035)");
  grad.addColorStop(1, "rgba(10, 8, 14, 0.36)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle starfield or dot grid
  if (options.showGrid) {
    ctx.fillStyle = "rgba(243, 242, 238, 0.14)";
    const cols = 16;
    const rows = 10;
    for (let c = 1; c < cols; c++) {
      for (let r = 1; r < rows; r++) {
        ctx.beginPath();
        ctx.arc((c / cols) * width, (r / rows) * height, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    for (const [sx, sy, sr] of STARFIELD_DOTS) {
      ctx.fillStyle = "rgba(243, 242, 238, 0.24)";
      ctx.beginPath();
      ctx.arc(sx * width, sy * height, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Draw all strokes with their tool, brush size, and mirror/mandala symmetry
  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    const tool: CanvasTool = stroke.tool ?? "glow";
    const size: BrushSize = stroke.size ?? "m";
    const sym: SymmetryMode = stroke.sym ?? 1;
    const lineWidth = baseLineWidth * SIZE_MULT[size];
    const transforms = getSymmetryTransforms(sym);

    for (const transform of transforms) {
      const transformedPoints = stroke.points.map(transform);
      drawSinglePath(ctx, width, height, transformedPoints, tool, stroke.color, lineWidth);
    }
  }

  // Subtle symmetry axis guides (only drawn inside interactive studio when symmetry > 1)
  if (options.guideSymmetry && options.guideSymmetry > 1) {
    ctx.save();
    ctx.strokeStyle = "rgba(230, 169, 96, 0.18)";
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(width / 2, 0);
    ctx.lineTo(width / 2, height);
    if (options.guideSymmetry === 4) {
      ctx.moveTo(0, height / 2);
      ctx.lineTo(width, height / 2);
    }
    ctx.stroke();
    ctx.restore();
  }
}
