import type { Canvas2DLike, SeededRandom } from '../types';
import { clamp } from '../utils/draw';
import { DEPTH_INK } from './paletteAndDepth';

export interface BlobLobe {
  x: number;
  y: number;
  r: number;
}

export interface CleanBlobPalette {
  base: string;
  highlight: string;
  shadow: string;
  outline: string;
}

/**
 * Two-Pass Clean Union-Silhouette Painter (Permanently eliminates D1 internal arc-stroke chords!).
 * - Pass 1: Fill inflated silhouette circles (r + outlineWidth) in muted outline color (ZERO stroke!)
 * - Pass 2: Fill interior base circles (r) with ZERO stroke, completely erasing any internal edges!
 * - Pass 3: Soft underside shadow puffs + sunlit upper-left highlight puffs (strictly inside base circles).
 */
export function drawCleanBlobSilhouette(
  ctx: Canvas2DLike,
  lobes: readonly BlobLobe[],
  palette: CleanBlobPalette,
  outlineWidth: number,
): void {
  if (lobes.length === 0) return;

  // Pass 1: Inflated outer contour silhouette (single batched fill — zero internal chords!)
  if (outlineWidth > 0.2) {
    ctx.fillStyle = palette.outline;
    ctx.beginPath();
    for (const l of lobes) {
      const or = l.r + outlineWidth;
      ctx.moveTo(l.x + or, l.y);
      ctx.arc(l.x, l.y, or, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  // Pass 2: Base interior silhouette fill (single batched fill — completely seamless!)
  ctx.fillStyle = palette.base;
  ctx.beginPath();
  for (const l of lobes) {
    ctx.moveTo(l.x + l.r, l.y);
    ctx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
  }
  ctx.fill();

  // Pass 3a: Deep underside crescent shadow lobes (offset cleanly inside lower lobes)
  let minY = Infinity;
  let maxY = -Infinity;
  for (const l of lobes) {
    if (l.y - l.r < minY) minY = l.y - l.r;
    if (l.y + l.r > maxY) maxY = l.y + l.r;
  }
  const midY = (minY + maxY) * 0.52;

  ctx.fillStyle = palette.shadow;
  ctx.beginPath();
  for (const l of lobes) {
    if (l.y >= midY - l.r * 0.25) {
      const sr = l.r * 0.72;
      const sx = l.x + l.r * 0.14;
      const sy = l.y + l.r * 0.22;
      ctx.moveTo(sx + sr, sy);
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    }
  }
  ctx.fill();

  // Pass 3b: Upper-left sunlit highlight puffs
  ctx.fillStyle = palette.highlight;
  ctx.beginPath();
  for (const l of lobes) {
    if (l.y <= midY + l.r * 0.25) {
      const hr = l.r * 0.56;
      const hx = l.x - l.r * 0.22;
      const hy = l.y - l.r * 0.24;
      ctx.moveTo(hx + hr, hy);
      ctx.arc(hx, hy, hr, 0, Math.PI * 2);
    }
  }
  ctx.fill();
}

export interface TreeDrawOptions {
  withApples?: boolean;
  nightMode?: boolean;
  autumnTint?: boolean;
  desaturated?: boolean;
}

/**
 * Studio-grade 2-pass union-canopy cartoon tree with tapered bark trunk, root flare, cast ground shadow & apples.
 */
export function drawLayeredCartoonTree(
  ctx: Canvas2DLike,
  x: number,
  groundY: number,
  height: number,
  scale: number,
  rng: SeededRandom,
  opts: TreeDrawOptions = {},
): void {
  const trunkW = height * 0.135;
  const trunkH = height * 0.54;
  const canopyY = groundY - trunkH * 0.92;
  const cr = height * 0.34;
  const ow = opts.desaturated ? 0 : clamp(2.2 * scale, 1.2, 2.6);

  // Grounded directional cast shadow ellipse
  ctx.fillStyle = opts.nightMode ? 'rgba(6, 12, 24, 0.36)' : 'rgba(22, 68, 28, 0.26)';
  ctx.beginPath();
  ctx.ellipse(x + height * 0.08, groundY + 3 * scale, height * 0.32, Math.max(4, height * 0.065), 0, 0, Math.PI * 2);
  ctx.fill();

  // Tapered organic trunk with subtle root flare
  const trunkBase = opts.nightMode ? '#3A2820' : opts.desaturated ? '#6A5B52' : '#855331';
  const trunkShade = opts.nightMode ? '#271A14' : opts.desaturated ? '#584B44' : '#653C21';

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x - trunkW * 0.72, groundY + 2);
  ctx.quadraticCurveTo(x - trunkW * 0.44, groundY - trunkH * 0.35, x - trunkW * 0.36, canopyY);
  ctx.lineTo(x + trunkW * 0.36, canopyY);
  ctx.quadraticCurveTo(x + trunkW * 0.44, groundY - trunkH * 0.35, x + trunkW * 0.74, groundY + 2);
  ctx.closePath();
  ctx.fillStyle = trunkBase;
  ctx.fill();

  // Right-side trunk shading
  ctx.fillStyle = trunkShade;
  ctx.beginPath();
  ctx.moveTo(x + trunkW * 0.05, canopyY);
  ctx.lineTo(x + trunkW * 0.36, canopyY);
  ctx.quadraticCurveTo(x + trunkW * 0.44, groundY - trunkH * 0.35, x + trunkW * 0.74, groundY + 2);
  ctx.lineTo(x + trunkW * 0.14, groundY + 2);
  ctx.closePath();
  ctx.fill();

  if (ow > 0) {
    ctx.strokeStyle = opts.nightMode ? '#1F1510' : DEPTH_INK.wood;
    ctx.lineWidth = ow;
    ctx.beginPath();
    ctx.moveTo(x - trunkW * 0.72, groundY + 2);
    ctx.quadraticCurveTo(x - trunkW * 0.44, groundY - trunkH * 0.35, x - trunkW * 0.36, canopyY);
    ctx.moveTo(x + trunkW * 0.36, canopyY);
    ctx.quadraticCurveTo(x + trunkW * 0.44, groundY - trunkH * 0.35, x + trunkW * 0.74, groundY + 2);
    ctx.stroke();

    // Subtle bark streaks
    ctx.strokeStyle = 'rgba(42, 24, 14, 0.42)';
    ctx.lineWidth = Math.max(1, 1.3 * scale);
    ctx.beginPath();
    ctx.moveTo(x - trunkW * 0.14, groundY - trunkH * 0.16);
    ctx.lineTo(x - trunkW * 0.1, groundY - trunkH * 0.42);
    ctx.moveTo(x + trunkW * 0.16, groundY - trunkH * 0.48);
    ctx.lineTo(x + trunkW * 0.12, groundY - trunkH * 0.74);
    ctx.stroke();
  }
  ctx.restore();

  // 7-lobe lush organic union canopy (ZERO internal intersecting strokes!)
  const lobes: BlobLobe[] = [
    { x: x - cr * 0.72, y: canopyY + cr * 0.08, r: cr * 0.62 },
    { x: x + cr * 0.72, y: canopyY + cr * 0.06, r: cr * 0.64 },
    { x: x - cr * 0.46, y: canopyY - cr * 0.48, r: cr * 0.64 },
    { x: x + cr * 0.48, y: canopyY - cr * 0.46, r: cr * 0.62 },
    { x, y: canopyY - cr * 0.68, r: cr * 0.68 },
    { x: x - cr * 0.18, y: canopyY + cr * 0.14, r: cr * 0.62 },
    { x: x + cr * 0.24, y: canopyY + cr * 0.12, r: cr * 0.58 },
  ];

  const palette: CleanBlobPalette = opts.nightMode
    ? {
        base: '#214E3A',
        highlight: '#2E6A4E',
        shadow: '#153427',
        outline: DEPTH_INK.foliageNight,
      }
    : opts.desaturated
      ? {
          base: '#689F73',
          highlight: '#7FB486',
          shadow: '#548460',
          outline: DEPTH_INK.foliage,
        }
      : opts.autumnTint
        ? {
            base: '#D97736',
            highlight: '#F4A24E',
            shadow: '#A84E1D',
            outline: DEPTH_INK.wood,
          }
        : {
            base: '#49B842',
            highlight: '#73D658',
            shadow: '#2F8A32',
            outline: DEPTH_INK.foliage,
          };

  drawCleanBlobSilhouette(ctx, lobes, palette, ow);

  // Shiny red apples with tiny crisp highlight dots (batched)
  if (opts.withApples && !opts.desaturated) {
    const ar = Math.max(3.5, cr * 0.13);
    const appleOffsets: Array<[number, number]> = [
      [-0.58, -0.1],
      [0.14, -0.52],
      [0.56, -0.06],
      [-0.22, -0.26],
      [0.34, 0.12],
    ];
    ctx.fillStyle = '#E53935';
    ctx.beginPath();
    for (const [ox, oy] of appleOffsets) {
      const ax = x + cr * (ox + rng.range(-0.06, 0.06));
      const ay = canopyY + cr * (oy + rng.range(-0.05, 0.05));
      ctx.moveTo(ax + ar, ay);
      ctx.arc(ax, ay, ar, 0, Math.PI * 2);
    }
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    for (const [ox, oy] of appleOffsets) {
      const ax = x + cr * ox - ar * 0.3;
      const ay = canopyY + cr * oy - ar * 0.3;
      ctx.moveTo(ax + ar * 0.32, ay);
      ctx.arc(ax, ay, ar * 0.32, 0, Math.PI * 2);
    }
    ctx.fill();
  }
}

/**
 * Clean 2-pass multi-lobe cartoon bush (ZERO internal intersecting arcs!).
 */
export function drawLayeredBush(
  ctx: Canvas2DLike,
  x: number,
  groundY: number,
  w: number,
  h: number,
  scale: number,
  palette: CleanBlobPalette,
  outline = true,
): void {
  const lobes: BlobLobe[] = [
    { x: x - w * 0.34, y: groundY - h * 0.32, r: h * 0.42 },
    { x: x - w * 0.14, y: groundY - h * 0.56, r: h * 0.52 },
    { x: x + w * 0.14, y: groundY - h * 0.52, r: h * 0.48 },
    { x: x + w * 0.36, y: groundY - h * 0.3, r: h * 0.4 },
    { x, y: groundY - h * 0.28, r: h * 0.46 },
  ];

  ctx.save();
  ctx.beginPath();
  ctx.rect(x - w * 0.9, groundY - h * 1.4, w * 1.8, h * 1.4 + 2);
  ctx.clip();
  drawCleanBlobSilhouette(ctx, lobes, palette, outline ? clamp(2.0 * scale, 1.1, 2.4) : 0);
  ctx.restore();
}

/**
 * Painterly 0px-outline multi-puff cartoon cloud with flat bottom shading.
 */
export function drawPainterlyCloud(
  ctx: Canvas2DLike,
  x: number,
  y: number,
  w: number,
  h: number,
  alpha = 0.92,
  topColor = '#FFFFFF',
  shadeColor = '#DCEEFB',
): void {
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);

  // Soft underside belly tint
  ctx.fillStyle = shadeColor;
  ctx.beginPath();
  ctx.ellipse(x, y + h * 0.16, w * 0.46, h * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();

  // Main upper multi-puff silhouette (single batched fill — zero outline!)
  ctx.fillStyle = topColor;
  ctx.beginPath();
  const puffs: Array<[number, number, number]> = [
    [-0.34, 0.08, 0.28],
    [-0.16, -0.14, 0.36],
    [0.08, -0.2, 0.4],
    [0.29, -0.04, 0.3],
    [0.42, 0.12, 0.22],
    [0.0, 0.08, 0.32],
  ];
  for (const [ox, oy, rad] of puffs) {
    const px = x + w * ox;
    const py = y + h * oy;
    const pr = Math.min(w * 0.34, h * rad * 1.45);
    ctx.moveTo(px + pr, py);
    ctx.arc(px, py, pr, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.restore();
}

/**
 * Layered alpine/polar conifer pine tree (optional crisp snow caps).
 */
export function drawPineTree(
  ctx: Canvas2DLike,
  x: number,
  groundY: number,
  height: number,
  scale: number,
  snowy: boolean,
  bodyColor: string,
  shadeColor: string,
  outlineWidth = 0,
): void {
  const halfW = height * 0.32;
  const trunkW = height * 0.1;
  const trunkH = height * 0.22;

  ctx.fillStyle = '#4A3628';
  ctx.fillRect(x - trunkW * 0.5, groundY - trunkH, trunkW, trunkH + 2);

  for (let tier = 0; tier < 3; tier += 1) {
    const tBot = groundY - trunkH * 0.72 - tier * height * 0.24;
    const tTop = tBot - height * (0.38 - tier * 0.04);
    const tw = halfW * (1 - tier * 0.2);

    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.moveTo(x, tTop);
    ctx.lineTo(x + tw, tBot);
    ctx.lineTo(x - tw, tBot);
    ctx.closePath();
    ctx.fill();

    // Right-side cool shade
    ctx.fillStyle = shadeColor;
    ctx.beginPath();
    ctx.moveTo(x, tTop);
    ctx.lineTo(x + tw, tBot);
    ctx.lineTo(x, tBot);
    ctx.closePath();
    ctx.fill();

    if (snowy) {
      const snowY = tTop + (tBot - tTop) * 0.44;
      const snowW = tw * 0.44;
      ctx.fillStyle = '#F0F9FF';
      ctx.beginPath();
      ctx.moveTo(x, tTop);
      ctx.lineTo(x + snowW, snowY);
      ctx.quadraticCurveTo(x + snowW * 0.45, snowY + 4 * scale, x, snowY - 2 * scale);
      ctx.quadraticCurveTo(x - snowW * 0.45, snowY + 4 * scale, x - snowW, snowY);
      ctx.closePath();
      ctx.fill();
    }

    if (outlineWidth > 0) {
      ctx.strokeStyle = DEPTH_INK.foliageNight;
      ctx.lineWidth = outlineWidth;
      ctx.beginPath();
      ctx.moveTo(x, tTop);
      ctx.lineTo(x + tw, tBot);
      ctx.lineTo(x - tw, tBot);
      ctx.closePath();
      ctx.stroke();
    }
  }
}

/**
 * Batched clustered 3-blade grass tufts + tiny 4-petal wildflowers across a 2.5D meadow band.
 */
export function drawGrassTuftsAndFlowers(
  ctx: Canvas2DLike,
  x0: number,
  x1: number,
  yMin: number,
  yMax: number,
  count: number,
  scale: number,
  rng: SeededRandom,
  bladeColor: string,
  flowerColors: readonly string[] = ['#FEF08A', '#F472B6', '#FFFFFF', '#93C5FD'],
): void {
  if (count <= 0 || x1 <= x0 || yMax <= yMin) return;

  // Batched grass blades
  ctx.strokeStyle = bladeColor;
  ctx.lineWidth = Math.max(1.4, 2.3 * scale);
  ctx.lineCap = 'round';
  ctx.beginPath();
  const flowerSpots: Array<[number, number, number]> = [];

  for (let i = 0; i < count; i += 1) {
    const gx = rng.range(x0, x1);
    const gy = rng.range(yMin, yMax);
    const gh = rng.range(8, 17) * scale;
    ctx.moveTo(gx, gy);
    ctx.quadraticCurveTo(gx - gh * 0.25, gy - gh * 0.6, gx - gh * 0.45, gy - gh * 0.85);
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + gh * 0.06, gy - gh);
    ctx.moveTo(gx, gy);
    ctx.quadraticCurveTo(gx + gh * 0.28, gy - gh * 0.58, gx + gh * 0.48, gy - gh * 0.82);

    if (i % 4 === 0 && flowerColors.length > 0) {
      flowerSpots.push([gx + rng.range(-5, 5) * scale, gy - gh * 0.72, i % flowerColors.length]);
    }
  }
  ctx.stroke();

  // Batched wildflowers by color bucket
  const fr = Math.max(2.2, 3.6 * scale);
  for (let c = 0; c < flowerColors.length; c += 1) {
    ctx.fillStyle = flowerColors[c]!;
    ctx.beginPath();
    for (const [fx, fy, ci] of flowerSpots) {
      if (ci !== c) continue;
      ctx.moveTo(fx + fr, fy);
      ctx.arc(fx, fy, fr, 0, Math.PI * 2);
    }
    ctx.fill();
  }
}

/**
 * Ribbed desert saguaro cactus with muted dark-green outline.
 */
export function drawSaguaroCactus(
  ctx: Canvas2DLike,
  x: number,
  groundY: number,
  height: number,
  scale: number,
  flipped = false,
): void {
  const w = height * 0.22;
  const dir = flipped ? -1 : 1;
  const ow = clamp(2.0 * scale, 1.1, 2.4);

  ctx.save();
  ctx.translate(x, groundY);
  ctx.scale(dir, 1);

  // Ground shadow
  ctx.fillStyle = 'rgba(116, 62, 22, 0.28)';
  ctx.beginPath();
  ctx.ellipse(w * 0.4, 2 * scale, w * 1.4, Math.max(3, w * 0.3), 0, 0, Math.PI * 2);
  ctx.fill();

  const drawLimb = (fillColor: string, expand: number): void => {
    ctx.fillStyle = fillColor;
    // Main trunk
    ctx.beginPath();
    ctx.arc(0, -height + w * 0.5, w * 0.5 + expand, Math.PI, 0);
    ctx.lineTo(w * 0.5 + expand, 2);
    ctx.lineTo(-w * 0.5 - expand, 2);
    ctx.closePath();
    ctx.fill();

    // Left arm
    const laY = -height * 0.56;
    const armW = w * 0.36;
    ctx.lineWidth = armW * 2 + expand * 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = fillColor;
    ctx.beginPath();
    ctx.moveTo(-w * 0.3, laY);
    ctx.lineTo(-w * 1.15, laY);
    ctx.lineTo(-w * 1.15, laY - height * 0.28);
    ctx.stroke();

    // Right arm (higher)
    const raY = -height * 0.42;
    ctx.beginPath();
    ctx.moveTo(w * 0.3, raY);
    ctx.lineTo(w * 1.05, raY);
    ctx.lineTo(w * 1.05, raY - height * 0.22);
    ctx.stroke();
  };

  // Two-pass clean cactus silhouette!
  drawLimb(DEPTH_INK.foliage, ow);
  drawLimb('#4D9B45', 0);

  // Subtle vertical rib highlight
  ctx.strokeStyle = 'rgba(167, 243, 150, 0.35)';
  ctx.lineWidth = Math.max(1, 1.8 * scale);
  ctx.beginPath();
  ctx.moveTo(-w * 0.16, -height * 0.88);
  ctx.lineTo(-w * 0.16, -4 * scale);
  ctx.stroke();

  ctx.restore();
}
