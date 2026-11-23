import { createSeededRandom, hashSeed } from '../prng';
import type { Canvas2DLike } from '../types';
import { clamp, drawRoundedRect, hexToRgba, lerp } from '../utils/draw';
import {
  DEPTH_INK,
  drawVerticalGradient,
  type StageMetrics,
  wrapMod,
} from './paletteAndDepth';

export interface BrickWallPalette {
  mortar: string;
  buckets: readonly [string, string, string, string];
  highlight: string;
  grimeRgba: string;
  crackColor: string;
}

export const TERRACOTTA_BRICK_PALETTE: BrickWallPalette = {
  mortar: '#573628',
  buckets: ['#B85D3B', '#A64F31', '#C66B46', '#97452B'],
  highlight: 'rgba(255, 220, 185, 0.18)',
  grimeRgba: 'rgba(28, 16, 12, 0.44)',
  crackColor: 'rgba(42, 22, 16, 0.55)',
};

export const STONE_BRICK_PALETTE: BrickWallPalette = {
  mortar: '#222A35',
  buckets: ['#475569', '#3F4C5E', '#526175', '#364152'],
  highlight: 'rgba(226, 232, 240, 0.14)',
  grimeRgba: 'rgba(10, 14, 22, 0.52)',
  crackColor: 'rgba(15, 23, 42, 0.62)',
};

/**
 * Batched running-bond cel-shaded brick wall:
 * Uses 4 shared color buckets + 1 batched top bevel path -> < 0.7 ms at 1920x1080!
 */
export function drawBrickWall(
  ctx: Canvas2DLike,
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
  scale: number,
  palette: BrickWallPalette = TERRACOTTA_BRICK_PALETTE,
  scrollX = 0,
): void {
  if (w <= 0 || h <= 0) return;
  const rng = createSeededRandom(hashSeed(seed, 'brick_wall'));

  const brickW = clamp(96 * scale, 32, 108);
  const brickH = clamp(38 * scale, 15, 44);
  const mortarGap = clamp(3.6 * scale, 1.5, 4.4);

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  // Base mortar fill
  ctx.fillStyle = palette.mortar;
  ctx.fillRect(x, y, w, h);

  const shiftX = wrapMod(scrollX, brickW * 2);
  const rows = Math.ceil(h / brickH) + 1;
  const cols = Math.ceil(w / brickW) + 3;

  const bucketRects: [number[], number[], number[], number[]] = [[], [], [], []];

  for (let row = 0; row < rows; row += 1) {
    const by = y + row * brickH;
    const rowStagger = (row % 2) * (brickW * 0.5);
    for (let col = -2; col < cols; col += 1) {
      const bx = x + col * brickW + rowStagger - shiftX;
      if (bx + brickW < x || bx > x + w) continue;
      const cellHash = Math.abs(((row * 73856093) ^ ((col + 1024) * 19349663) ^ seed) | 0);
      const bucketIdx = (cellHash % 4) as 0 | 1 | 2 | 3;
      const rx = bx + mortarGap * 0.5;
      const ry = by + mortarGap * 0.5;
      const rw = brickW - mortarGap;
      const rh = brickH - mortarGap;
      bucketRects[bucketIdx].push(rx, ry, rw, rh);
    }
  }

  // 4 batched color fills
  for (let b = 0; b < 4; b += 1) {
    const rects = bucketRects[b]!;
    if (rects.length === 0) continue;
    ctx.fillStyle = palette.buckets[b]!;
    ctx.beginPath();
    for (let i = 0; i < rects.length; i += 4) {
      ctx.rect(rects[i]!, rects[i + 1]!, rects[i + 2]!, rects[i + 3]!);
    }
    ctx.fill();
  }

  // Fast batched horizontal top-edge brick bevel gleam (1 line per course instead of 400 sub-rects!)
  ctx.strokeStyle = palette.highlight;
  ctx.lineWidth = Math.max(1.2, 2.2 * scale);
  ctx.beginPath();
  for (let row = 0; row < rows; row += 1) {
    const ly = y + row * brickH + mortarGap * 0.65 + 1;
    ctx.moveTo(x, ly);
    ctx.lineTo(x + w, ly);
  }
  ctx.stroke();

  // Top & bottom atmospheric wall shading + grime AO near floor
  const grimeTop = ctx.createLinearGradient(x, y, x, y + h * 0.24);
  grimeTop.addColorStop(0, 'rgba(12, 8, 6, 0.34)');
  grimeTop.addColorStop(1, 'rgba(12, 8, 6, 0)');
  ctx.fillStyle = grimeTop;
  ctx.fillRect(x, y, w, h * 0.24);

  const grimeBot = ctx.createLinearGradient(x, y + h * 0.72, x, y + h);
  grimeBot.addColorStop(0, 'rgba(12, 8, 6, 0)');
  grimeBot.addColorStop(1, palette.grimeRgba);
  ctx.fillStyle = grimeBot;
  ctx.fillRect(x, y + h * 0.72, w, h * 0.28);

  // Deterministic hairline mortar cracks
  ctx.strokeStyle = palette.crackColor;
  ctx.lineWidth = Math.max(1, 1.4 * scale);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let c = 0; c < 5; c += 1) {
    let cx = x + rng.range(w * 0.08, w * 0.92);
    let cy = y + rng.range(h * 0.14, h * 0.78);
    ctx.moveTo(cx, cy);
    for (let seg = 0; seg < 4; seg += 1) {
      cx += rng.range(-20, 20) * scale;
      cy += rng.range(10, 28) * scale;
      ctx.lineTo(cx, cy);
    }
  }
  ctx.stroke();

  ctx.restore();
}

export interface ConcreteWallOptions {
  topHex?: string;
  midHex?: string;
  bottomHex?: string;
  panelW?: number;
  panelH?: number;
  withBolts?: boolean;
  withCracks?: boolean;
  withGrime?: boolean;
  scrollX?: number;
}

/**
 * Weathered architectural concrete / steel panel wall with inset bevels, grime streaks & hairline cracks.
 */
export function drawConcreteWall(
  ctx: Canvas2DLike,
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
  scale: number,
  opts: ConcreteWallOptions = {},
): void {
  if (w <= 0 || h <= 0) return;
  const rng = createSeededRandom(hashSeed(seed, 'concrete_wall'));
  const topHex = opts.topHex ?? '#3A424E';
  const midHex = opts.midHex ?? '#4B5563';
  const bottomHex = opts.bottomHex ?? '#2F3743';
  const panelW = clamp(opts.panelW ?? 220 * scale, 72, 260);
  const panelH = clamp(opts.panelH ?? 175 * scale, 56, 210);
  const scrollX = wrapMod(opts.scrollX ?? 0, panelW);

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  drawVerticalGradient(ctx, x, y, w, h, [
    [0, topHex],
    [0.52, midHex],
    [1, bottomHex],
  ]);

  // Subtle tonal variance across panels (2 batched buckets)
  const darkPanels: number[] = [];
  const lightPanels: number[] = [];
  const boltCoords: number[] = [];

  for (let py = y; py < y + h; py += panelH) {
    for (let px = x - scrollX; px < x + w + panelW; px += panelW) {
      const idx = Math.abs(Math.floor(px / panelW) * 31 + Math.floor(py / panelH) * 17 + seed);
      if (idx % 3 === 0) {
        darkPanels.push(px + 2, py + 2, panelW - 4, panelH - 4);
      } else if (idx % 3 === 1) {
        lightPanels.push(px + 2, py + 2, panelW - 4, panelH - 4);
      }
      if (opts.withBolts !== false) {
        const inset = Math.max(7, 11 * scale);
        boltCoords.push(
          px + inset,
          py + inset,
          px + panelW - inset,
          py + inset,
          px + inset,
          py + panelH - inset,
          px + panelW - inset,
          py + panelH - inset,
        );
      }
    }
  }

  ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.beginPath();
  for (let i = 0; i < darkPanels.length; i += 4) {
    ctx.rect(darkPanels[i]!, darkPanels[i + 1]!, darkPanels[i + 2]!, darkPanels[i + 3]!);
  }
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.beginPath();
  for (let i = 0; i < lightPanels.length; i += 4) {
    ctx.rect(lightPanels[i]!, lightPanels[i + 1]!, lightPanels[i + 2]!, lightPanels[i + 3]!);
  }
  ctx.fill();

  // Panel inset seams + subtle highlight bevels (2 batched strokes)
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.lineWidth = Math.max(1.2, 2.0 * scale);
  ctx.beginPath();
  for (let px = x - scrollX; px <= x + w + panelW; px += panelW) {
    ctx.moveTo(px, y);
    ctx.lineTo(px, y + h);
  }
  for (let py = y; py <= y + h; py += panelH) {
    ctx.moveTo(x, py);
    ctx.lineTo(x + w, py);
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.lineWidth = Math.max(1, 1.3 * scale);
  ctx.beginPath();
  for (let px = x - scrollX; px <= x + w + panelW; px += panelW) {
    ctx.moveTo(px + 2, y);
    ctx.lineTo(px + 2, y + h);
  }
  for (let py = y; py <= y + h; py += panelH) {
    ctx.moveTo(x, py + 2);
    ctx.lineTo(x + w, py + 2);
  }
  ctx.stroke();

  // Batched panel corner bolts
  if (boltCoords.length > 0) {
    const br = Math.max(2, 3.2 * scale);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.48)';
    ctx.beginPath();
    for (let i = 0; i < boltCoords.length; i += 2) {
      const bx = boltCoords[i]!;
      const by = boltCoords[i + 1]!;
      ctx.moveTo(bx + br, by);
      ctx.arc(bx, by, br, 0, Math.PI * 2);
    }
    ctx.fill();

    ctx.fillStyle = 'rgba(226, 232, 240, 0.25)';
    ctx.beginPath();
    for (let i = 0; i < boltCoords.length; i += 2) {
      const bx = boltCoords[i]! - br * 0.28;
      const by = boltCoords[i + 1]! - br * 0.28;
      ctx.moveTo(bx + br * 0.45, by);
      ctx.arc(bx, by, br * 0.45, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  // Vertical grime & rain streaks
  if (opts.withGrime !== false) {
    for (let g = 0; g < 8; g += 1) {
      const gx = x + rng.range(w * 0.04, w * 0.96);
      const gw = rng.range(14, 48) * scale;
      const gh = rng.range(h * 0.16, h * 0.42);
      const gy = g % 2 === 0 ? y : y + h - gh;
      const gGrad = ctx.createLinearGradient(gx, gy, gx, gy + gh);
      if (g % 2 === 0) {
        gGrad.addColorStop(0, 'rgba(12, 16, 24, 0.28)');
        gGrad.addColorStop(1, 'rgba(12, 16, 24, 0)');
      } else {
        gGrad.addColorStop(0, 'rgba(12, 16, 24, 0)');
        gGrad.addColorStop(1, 'rgba(12, 16, 24, 0.34)');
      }
      ctx.fillStyle = gGrad;
      ctx.fillRect(gx, gy, gw, gh);
    }
  }

  // Hairline concrete cracks
  if (opts.withCracks !== false) {
    ctx.strokeStyle = 'rgba(15, 20, 28, 0.55)';
    ctx.lineWidth = Math.max(1, 1.5 * scale);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let c = 0; c < 6; c += 1) {
      let cx = x + rng.range(w * 0.07, w * 0.93);
      let cy = y + rng.range(h * 0.12, h * 0.82);
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 5; s += 1) {
        cx += rng.range(-18, 18) * scale;
        cy += rng.range(8, 22) * scale;
        ctx.lineTo(cx, cy);
      }
    }
    ctx.stroke();
  }

  ctx.restore();
}

export interface WoodWainscotOptions {
  wallpaperTop: string;
  wallpaperBottom: string;
  stripeColor: string;
  woodTop: string;
  woodBottom: string;
  railRatio?: number;
}

/**
 * Interior wallpaper + vertical wood wainscot paneling + chair rail + baseboard.
 */
export function drawWoodWainscotWall(
  ctx: Canvas2DLike,
  x: number,
  y: number,
  w: number,
  h: number,
  scale: number,
  opts: WoodWainscotOptions,
): void {
  if (w <= 0 || h <= 0) return;
  const railY = y + h * (opts.railRatio ?? 0.62);

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  // Upper wallpaper gradient
  drawVerticalGradient(ctx, x, y, w, railY - y, [
    [0, opts.wallpaperTop],
    [1, opts.wallpaperBottom],
  ]);

  // Subtle vertical wallpaper stripes (batched)
  const stripeW = clamp(42 * scale, 18, 52);
  ctx.fillStyle = opts.stripeColor;
  ctx.beginPath();
  for (let sx = x; sx < x + w; sx += stripeW * 2) {
    ctx.rect(sx, y, stripeW, railY - y);
  }
  ctx.fill();

  // Lower vertical wood wainscoting
  const wainH = y + h - railY;
  drawVerticalGradient(ctx, x, railY, w, wainH, [
    [0, opts.woodTop],
    [1, opts.woodBottom],
  ]);

  // Inset vertical wood panels (batched)
  const panelStep = clamp(86 * scale, 34, 108);
  const pad = Math.max(5, 8 * scale);
  ctx.strokeStyle = 'rgba(30, 16, 8, 0.36)';
  ctx.lineWidth = Math.max(1.2, 1.8 * scale);
  ctx.beginPath();
  for (let px = x + pad; px < x + w; px += panelStep) {
    ctx.rect(px, railY + pad * 1.6, panelStep - pad * 2, Math.max(10, wainH - pad * 3.8));
  }
  ctx.stroke();

  // Chair rail molding & drop shadow
  const railH = Math.max(7, 12 * scale);
  ctx.fillStyle = 'rgba(20, 10, 6, 0.28)';
  ctx.fillRect(x, railY + railH, w, Math.max(4, 7 * scale));

  ctx.fillStyle = opts.woodTop;
  ctx.fillRect(x, railY, w, railH);
  ctx.fillStyle = 'rgba(255, 240, 210, 0.22)';
  ctx.fillRect(x, railY, w, Math.max(2, railH * 0.26));
  ctx.strokeStyle = DEPTH_INK.wood;
  ctx.lineWidth = Math.max(1.2, 1.8 * scale);
  ctx.beginPath();
  ctx.moveTo(x, railY);
  ctx.lineTo(x + w, railY);
  ctx.moveTo(x, railY + railH);
  ctx.lineTo(x + w, railY + railH);
  ctx.stroke();

  // Baseboard trim
  const baseH = Math.max(10, 16 * scale);
  ctx.fillStyle = opts.woodBottom;
  ctx.fillRect(x, y + h - baseH, w, baseH);
  ctx.fillStyle = 'rgba(255, 240, 210, 0.14)';
  ctx.fillRect(x, y + h - baseH, w, 2);

  ctx.restore();
}

export type FloorSurfaceStyle =
  | 'concrete_tiles'
  | 'lab_ceramic'
  | 'hardwood'
  | 'asphalt_wet'
  | 'sand_ripples'
  | 'flagstone'
  | 'ice_shelf'
  | 'cracked_basalt'
  | 'space_glass'
  | 'checkered_cloth'
  | 'cavern_rock'
  | 'timber_pier'
  | 'marble_carpet'
  | 'meadow_grass'
  | 'iron_catwalk';

export interface PerspectiveFloorOptions {
  seed?: number;
  accentColor?: string;
  baseboardHex?: string;
  topColor?: string;
  bottomColor?: string;
  withHazardEdge?: boolean;
  withGrate?: boolean;
  nightMode?: boolean;
}

/**
 * True 2.5D Walkable Stage Floor:
 * Extends cleanly from m.horizonY (wall/horizon base) down past m.floorY to m.y1,
 * featuring wall-to-floor Ambient Occlusion contact shading & foreshortened perspective texture.
 */
export function drawPerspectiveFloor(
  ctx: Canvas2DLike,
  m: StageMetrics,
  style: FloorSurfaceStyle,
  opts: PerspectiveFloorOptions = {},
): void {
  const { x0, y1, fullW, horizonY, floorY, scale, camX, t } = m;
  const floorH = Math.max(16, y1 - horizonY);
  const seed = opts.seed ?? 101;
  const accent = opts.accentColor ?? '#38BDF8';
  const rng = createSeededRandom(hashSeed(seed, `floor_${style}`));

  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, horizonY, fullW, floorH);
  ctx.clip();

  if (style === 'concrete_tiles') {
    drawVerticalGradient(ctx, x0, horizonY, fullW, floorH, [
      [0, opts.topColor ?? '#555F6E'],
      [0.35, '#46505F'],
      [1, opts.bottomColor ?? '#2B323D'],
    ]);

    // Perspective seam grid
    drawPerspectiveGridLines(ctx, m, 11, 4, 'rgba(15, 23, 42, 0.34)', 'rgba(255, 255, 255, 0.08)');

    // Optional recessed central industrial floor grate
    if (opts.withGrate !== false) {
      const grateW = Math.min(m.w * 0.36, 460 * scale);
      const grateH = Math.max(14, m.stageDepth * 0.56);
      const gx = m.w * 0.5 - grateW * 0.5;
      const gy = horizonY + m.stageDepth * 0.24;
      ctx.fillStyle = '#181E27';
      ctx.beginPath();
      ctx.moveTo(gx + grateH * 0.3, gy);
      ctx.lineTo(gx + grateW - grateH * 0.3, gy);
      ctx.lineTo(gx + grateW, gy + grateH);
      ctx.lineTo(gx, gy + grateH);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(1.5, 2.2 * scale);
      ctx.beginPath();
      const bars = 12;
      for (let i = 1; i < bars; i += 1) {
        const u = i / bars;
        ctx.moveTo(lerp(gx + grateH * 0.3, gx + grateW - grateH * 0.3, u), gy);
        ctx.lineTo(lerp(gx, gx + grateW, u), gy + grateH);
      }
      ctx.stroke();
    }

    // Subtle hairline floor cracks
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.lineWidth = Math.max(1, 1.4 * scale);
    ctx.beginPath();
    for (let c = 0; c < 4; c += 1) {
      let cx = x0 + rng.range(fullW * 0.08, fullW * 0.92);
      let cy = horizonY + rng.range(10, floorH * 0.72);
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 3; s += 1) {
        cx += rng.range(-24, 24) * scale;
        cy += rng.range(6, 16) * scale;
        ctx.lineTo(cx, cy);
      }
    }
    ctx.stroke();

    if (opts.withHazardEdge) {
      drawHazardStripe(ctx, x0, floorY + m.stageDepth * 0.46, fullW, Math.max(10, 14 * scale), Math.max(14, 22 * scale));
    }
  } else if (style === 'lab_ceramic') {
    drawVerticalGradient(ctx, x0, horizonY, fullW, floorH, [
      [0, '#D7E5F4'],
      [0.32, '#B6CCE4'],
      [0.72, '#8CA8C8'],
      [1, '#6885A8'],
    ]);

    // Glossy specular sheen band
    const sheen = ctx.createLinearGradient(x0, horizonY, x0 + fullW * 0.85, y1);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
    sheen.addColorStop(0.45, 'rgba(255, 255, 255, 0.04)');
    sheen.addColorStop(1, 'rgba(56, 189, 248, 0.14)');
    ctx.fillStyle = sheen;
    ctx.fillRect(x0, horizonY, fullW, floorH);

    drawPerspectiveGridLines(ctx, m, 12, 4, 'rgba(30, 58, 95, 0.24)', 'rgba(255, 255, 255, 0.35)');

    // Glowing cyan LED floor-wall trim
    ctx.fillStyle = hexToRgba(accent, 0.75);
    ctx.fillRect(x0, horizonY, fullW, Math.max(3, 5 * scale));
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.fillRect(x0, horizonY, fullW, Math.max(1.5, 2 * scale));
  } else if (style === 'hardwood') {
    drawVerticalGradient(ctx, x0, horizonY, fullW, floorH, [
      [0, opts.topColor ?? '#B07241'],
      [0.45, '#995E32'],
      [1, opts.bottomColor ?? '#6E401F'],
    ]);

    // Perspective plank rows
    const rows = 7;
    ctx.strokeStyle = 'rgba(48, 24, 10, 0.42)';
    ctx.lineWidth = Math.max(1, 1.5 * scale);
    ctx.beginPath();
    let prevY = horizonY;
    for (let r = 1; r <= rows; r += 1) {
      const u = (r / rows) * (r / rows);
      const ry = horizonY + u * floorH;
      ctx.moveTo(x0, ry);
      ctx.lineTo(x0 + fullW, ry);
      const step = lerp(110, 230, u) * scale;
      const offset = wrapMod(camX * lerp(0.55, 1.05, u) + r * 53, step);
      for (let px = x0 - offset; px < x0 + fullW; px += step) {
        ctx.moveTo(px, prevY);
        ctx.lineTo(px + (px - m.w * 0.5) * 0.06, ry);
      }
      prevY = ry;
    }
    ctx.stroke();

    // Warm varnished specular wash
    const gloss = ctx.createLinearGradient(m.w * 0.2, horizonY, m.w * 0.8, y1);
    gloss.addColorStop(0, 'rgba(255, 238, 200, 0.14)');
    gloss.addColorStop(0.5, 'rgba(255, 238, 200, 0.03)');
    gloss.addColorStop(1, 'rgba(40, 20, 8, 0.18)');
    ctx.fillStyle = gloss;
    ctx.fillRect(x0, horizonY, fullW, floorH);
  } else if (style === 'asphalt_wet') {
    const sidewalkH = Math.max(18, m.stageDepth * 0.62);
    const curbH = Math.max(6, 10 * scale);
    const roadTop = horizonY + sidewalkH + curbH;

    // Wet concrete sidewalk
    drawVerticalGradient(ctx, x0, horizonY, fullW, sidewalkH, [
      [0, '#4B5568'],
      [1, '#394253'],
    ]);
    // Sidewalk slab joints
    const slabW = clamp(120 * scale, 48, 150);
    const swShift = wrapMod(camX * 0.85, slabW);
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.lineWidth = Math.max(1, 1.6 * scale);
    ctx.beginPath();
    for (let sx = x0 - swShift; sx < x0 + fullW + slabW; sx += slabW) {
      ctx.moveTo(sx, horizonY);
      ctx.lineTo(sx - 10 * scale, horizonY + sidewalkH);
    }
    ctx.stroke();

    // Beveled concrete curb
    ctx.fillStyle = '#64748B';
    ctx.fillRect(x0, horizonY + sidewalkH, fullW, curbH * 0.48);
    ctx.fillStyle = '#2B3444';
    ctx.fillRect(x0, horizonY + sidewalkH + curbH * 0.48, fullW, curbH * 0.52);

    // Rain-slicked dark asphalt road
    drawVerticalGradient(ctx, x0, roadTop, fullW, Math.max(8, y1 - roadTop), [
      [0, '#242B3A'],
      [0.45, '#1B212E'],
      [1, '#111621'],
    ]);

    // Dashed road lane markings
    const laneY = roadTop + Math.min(floorH * 0.28, 46 * scale);
    const dashPeriod = clamp(150 * scale, 60, 180);
    const dashShift = wrapMod(camX, dashPeriod);
    ctx.fillStyle = 'rgba(226, 232, 240, 0.26)';
    ctx.beginPath();
    for (let dx = x0 - dashShift; dx < x0 + fullW + dashPeriod; dx += dashPeriod) {
      ctx.rect(dx, laneY, dashPeriod * 0.45, Math.max(3, 5 * scale));
    }
    ctx.fill();

    // Shimmering rain puddles with concentric ripple rings
    for (let p = 0; p < 5; p += 1) {
      const px = wrapMod(rng.range(0, m.w) - camX * 0.92, m.w + 200) - 100;
      const py = roadTop + rng.range(10, Math.max(18, (y1 - roadTop) * 0.58));
      const rx = rng.range(42, 88) * scale;
      const ry = rx * 0.22;

      const pGrad = ctx.createRadialGradient(px, py, rx * 0.1, px, py, rx);
      pGrad.addColorStop(0, hexToRgba(accent, 0.34));
      pGrad.addColorStop(0.65, 'rgba(96, 165, 250, 0.22)');
      pGrad.addColorStop(1, 'rgba(30, 58, 138, 0.06)');
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // Animated water ripple ring
      const phase = wrapMod(t * 1.4 + p * 0.37, 1);
      ctx.strokeStyle = `rgba(224, 242, 254, ${(0.55 * (1 - phase)).toFixed(3)})`;
      ctx.lineWidth = Math.max(1, 1.4 * scale);
      ctx.beginPath();
      ctx.ellipse(px, py, rx * (0.18 + phase * 0.62), ry * (0.18 + phase * 0.62), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (style === 'sand_ripples') {
    drawVerticalGradient(ctx, x0, horizonY, fullW, floorH, [
      [0, '#E9BC6F'],
      [0.32, '#DFA553'],
      [0.72, '#C88538'],
      [1, '#9E6024'],
    ]);

    // Wind-rippled sand dune bands (2 batched fills for lit & shaded ripples)
    ctx.strokeStyle = 'rgba(130, 68, 20, 0.22)';
    ctx.lineWidth = Math.max(1.5, 2.6 * scale);
    ctx.beginPath();
    for (let r = 0; r < 6; r += 1) {
      const ry = horizonY + ((r + 0.7) / 6.5) * floorH;
      const waveAmp = lerp(3, 8, r / 6) * scale;
      const shift = wrapMod(camX * lerp(0.6, 1.05, r / 6), 240);
      ctx.moveTo(x0, ry);
      for (let sx = x0; sx <= x0 + fullW + 80; sx += 80) {
        const wy = ry + Math.sin((sx + shift) * 0.018 + r * 1.3) * waveAmp;
        ctx.lineTo(sx, wy);
      }
    }
    ctx.stroke();

    // Sunlit ripple crests
    ctx.strokeStyle = 'rgba(255, 244, 204, 0.32)';
    ctx.lineWidth = Math.max(1, 1.6 * scale);
    ctx.beginPath();
    for (let r = 0; r < 5; r += 1) {
      const ry = horizonY + ((r + 0.55) / 6.5) * floorH;
      const shift = wrapMod(camX * lerp(0.6, 1.0, r / 5), 240);
      ctx.moveTo(x0, ry);
      for (let sx = x0; sx <= x0 + fullW + 90; sx += 90) {
        ctx.lineTo(sx, ry + Math.sin((sx + shift) * 0.018 + r * 1.3) * 4 * scale);
      }
    }
    ctx.stroke();

    // Scattered warm desert pebbles (batched)
    ctx.fillStyle = 'rgba(120, 63, 22, 0.32)';
    ctx.beginPath();
    for (let i = 0; i < 24; i += 1) {
      const px = wrapMod(rng.range(0, fullW) - camX * 0.9, fullW) + x0;
      const py = horizonY + rng.range(10, floorH * 0.85);
      const pr = rng.range(2.2, 5.5) * scale;
      ctx.moveTo(px + pr, py);
      ctx.ellipse(px, py, pr, pr * 0.45, 0, 0, Math.PI * 2);
    }
    ctx.fill();
  } else if (style === 'flagstone') {
    drawVerticalGradient(ctx, x0, horizonY, fullW, floorH, [
      [0, '#A89E82'],
      [0.45, '#8A8065'],
      [1, '#5D5542'],
    ]);

    // Batched ancient stone slabs + mossy crevice accents
    const rows = 5;
    ctx.strokeStyle = 'rgba(54, 48, 36, 0.55)';
    ctx.lineWidth = Math.max(1.4, 2.2 * scale);
    ctx.beginPath();
    let prevY = horizonY;
    for (let r = 1; r <= rows; r += 1) {
      const u = Math.pow(r / rows, 1.35);
      const ry = horizonY + u * floorH;
      ctx.moveTo(x0, ry);
      ctx.lineTo(x0 + fullW, ry);
      const step = lerp(95, 195, u) * scale;
      const off = wrapMod(camX * lerp(0.65, 1.05, u) + r * 47, step);
      for (let sx = x0 - off; sx < x0 + fullW; sx += step) {
        ctx.moveTo(sx, prevY);
        ctx.lineTo(sx + (sx - m.w * 0.5) * 0.05, ry);
      }
      prevY = ry;
    }
    ctx.stroke();

    // Mossy patches along crevices (batched)
    ctx.fillStyle = 'rgba(63, 134, 68, 0.52)';
    ctx.beginPath();
    for (let i = 0; i < 18; i += 1) {
      const mx = wrapMod(rng.range(0, fullW) - camX * 0.85, fullW) + x0;
      const my = horizonY + rng.range(6, floorH * 0.78);
      const mr = rng.range(10, 26) * scale;
      ctx.moveTo(mx + mr, my);
      ctx.ellipse(mx, my, mr, mr * 0.3, 0, 0, Math.PI * 2);
    }
    ctx.fill();
  } else if (style === 'ice_shelf') {
    drawVerticalGradient(ctx, x0, horizonY, fullW, floorH, [
      [0, '#EBF9FF'],
      [0.24, '#C5EDFD'],
      [0.64, '#7DD3FC'],
      [1, '#2B89C7'],
    ]);

    // Internal translucent crystal facets (batched)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.beginPath();
    for (let i = 0; i < 7; i += 1) {
      const fx = x0 + (i / 6) * fullW - wrapMod(camX * 0.5, 240);
      ctx.moveTo(fx, horizonY);
      ctx.lineTo(fx + 95 * scale, horizonY);
      ctx.lineTo(fx + 25 * scale, y1);
      ctx.lineTo(fx - 45 * scale, y1);
      ctx.closePath();
    }
    ctx.fill();

    // Jagged pressure cracks in ice
    ctx.strokeStyle = 'rgba(14, 116, 144, 0.52)';
    ctx.lineWidth = Math.max(1.2, 1.9 * scale);
    ctx.beginPath();
    for (let c = 0; c < 6; c += 1) {
      let cx = x0 + rng.range(fullW * 0.06, fullW * 0.94);
      let cy = horizonY + rng.range(8, floorH * 0.35);
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 4; s += 1) {
        cx += rng.range(-38, 38) * scale;
        cy += rng.range(14, 34) * scale;
        ctx.lineTo(cx, cy);
      }
    }
    ctx.stroke();

    // Bright icy specular horizon rim
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillRect(x0, horizonY, fullW, Math.max(2.5, 4 * scale));
  } else if (style === 'cracked_basalt') {
    // Fractured dark volcanic basalt crust with organic branching glowing magma fissures (NO pill buttons!)
    drawVerticalGradient(ctx, x0, horizonY, fullW, floorH, [
      [0, '#2B1D1D'],
      [0.45, '#1D1315'],
      [1, '#100A0C'],
    ]);

    // Deep molten under-glow bleeding through horizon seam
    const rimGlow = ctx.createLinearGradient(x0, horizonY, x0, horizonY + Math.min(48 * scale, floorH * 0.45));
    rimGlow.addColorStop(0, 'rgba(255, 115, 0, 0.48)');
    rimGlow.addColorStop(1, 'rgba(255, 115, 0, 0)');
    ctx.fillStyle = rimGlow;
    ctx.fillRect(x0, horizonY, fullW, Math.min(48 * scale, floorH * 0.45));

    // Irregular polygonal basalt slab highlights
    ctx.fillStyle = 'rgba(92, 58, 54, 0.28)';
    ctx.beginPath();
    for (let i = 0; i < 12; i += 1) {
      const bx = x0 + (i / 11) * fullW + rng.range(-25, 25) * scale;
      const by = horizonY + rng.range(8, floorH * 0.68);
      const bw = rng.range(56, 128) * scale;
      const bh = rng.range(16, 36) * scale;
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + bw * 0.72, by - bh * 0.18);
      ctx.lineTo(bx + bw, by + bh * 0.42);
      ctx.lineTo(bx + bw * 0.3, by + bh);
      ctx.lineTo(bx - bw * 0.14, by + bh * 0.55);
      ctx.closePath();
    }
    ctx.fill();

    // Interconnected Voronoi-like volcanic basalt crust fracture web (horizontal + diagonal foreshortened seams!)
    const pulse = 0.85 + 0.15 * Math.sin(t * 3.4);
    const fissurePaths: Array<Array<[number, number]>> = [];
    const cols = 7;
    const rows = 3;
    const gridPts: Array<Array<[number, number]>> = [];

    for (let r = 0; r <= rows; r += 1) {
      const u = Math.pow(r / rows, 1.32);
      const rowY = horizonY + 5 * scale + u * (floorH - 8 * scale);
      const rowPts: Array<[number, number]> = [];
      for (let c = 0; c <= cols; c += 1) {
        const baseX = x0 + (c / cols) * fullW + (r % 2 === 1 ? (fullW / cols) * 0.42 : 0);
        const jitterX = rng.range(-34, 34) * scale;
        const jitterY = r === 0 ? rng.range(0, 6) * scale : rng.range(-10, 10) * scale;
        rowPts.push([baseX + jitterX, rowY + jitterY]);
      }
      gridPts.push(rowPts);
    }

    // Connect horizontal foreshortened magma rivers + slanted basalt plate fracture joints
    for (let r = 0; r <= rows; r += 1) {
      const row = gridPts[r]!;
      for (let c = 0; c < cols; c += 1) {
        const pA = row[c]!;
        const pB = row[c + 1]!;
        if (r > 0 && (r + c) % 3 !== 0) {
          const midX = (pA[0] + pB[0]) * 0.5 + rng.range(-12, 12) * scale;
          const midY = (pA[1] + pB[1]) * 0.5 + rng.range(-6, 6) * scale;
          fissurePaths.push([pA, [midX, midY], pB]);
        }
        if (r < rows) {
          const pDown = gridPts[r + 1]![c]!;
          const midX = (pA[0] + pDown[0]) * 0.5 + rng.range(-18, 18) * scale;
          const midY = (pA[1] + pDown[1]) * 0.5;
          fissurePaths.push([pA, [midX, midY], pDown]);
        }
      }
    }

    const traceFissures = (): void => {
      ctx.beginPath();
      for (const pts of fissurePaths) {
        ctx.moveTo(pts[0]![0], pts[0]![1]);
        for (let i = 1; i < pts.length; i += 1) {
          ctx.lineTo(pts[i]![0], pts[i]![1]);
        }
      }
    };

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    traceFissures();
    ctx.strokeStyle = `rgba(234, 88, 12, ${(0.48 * pulse).toFixed(3)})`;
    ctx.lineWidth = Math.max(6, 12 * scale);
    ctx.stroke();

    traceFissures();
    ctx.strokeStyle = `rgba(255, 146, 20, ${(0.9 * pulse).toFixed(3)})`;
    ctx.lineWidth = Math.max(3, 5.5 * scale);
    ctx.stroke();

    traceFissures();
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = Math.max(1.3, 2.2 * scale);
    ctx.stroke();
  } else if (style === 'space_glass') {
    // Iconic ultra-glossy reflective cosmic glass stage floor
    drawVerticalGradient(ctx, x0, horizonY, fullW, floorH, [
      [0, '#4F77AD'],
      [0.08, '#243A64'],
      [0.42, '#131D3A'],
      [1, '#070B19'],
    ]);

    // Ambient nebula reflection wash across the glossy floor
    const refl = ctx.createRadialGradient(m.w * 0.5, horizonY, 12, m.w * 0.5, horizonY + floorH * 0.35, m.w * 0.62);
    refl.addColorStop(0, hexToRgba(accent, 0.34));
    refl.addColorStop(0.5, 'rgba(139, 92, 246, 0.16)');
    refl.addColorStop(1, 'rgba(7, 11, 25, 0)');
    ctx.fillStyle = refl;
    ctx.fillRect(x0, horizonY, fullW, floorH);

    // Subtle crisp glass perspective tile grid
    drawPerspectiveGridLines(ctx, m, 14, 5, 'rgba(148, 197, 255, 0.2)', 'rgba(255, 255, 255, 0.08)');

    // Razor-bright glowing glass horizon bloom line
    const bloomH = Math.max(12, 24 * scale);
    const hGlow = ctx.createLinearGradient(x0, horizonY, x0, horizonY + bloomH);
    hGlow.addColorStop(0, 'rgba(224, 242, 254, 0.85)');
    hGlow.addColorStop(0.28, hexToRgba(accent, 0.42));
    hGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = hGlow;
    ctx.fillRect(x0, horizonY, fullW, bloomH);

    ctx.fillStyle = '#F0F9FF';
    ctx.fillRect(x0, horizonY, fullW, Math.max(2, 3 * scale));
  } else if (style === 'checkered_cloth') {
    // True 2.5D perspective red-and-white checkered picnic blanket
    drawVerticalGradient(ctx, x0, horizonY, fullW, floorH, [
      [0, '#FFF8F8'],
      [1, '#F1E2E2'],
    ]);

    const cols = 10;
    const rows = 5;
    const vanishX = m.w * 0.5;
    const redDark: Array<[number, number, number, number, number, number, number, number]> = [];
    const redLight: Array<[number, number, number, number, number, number, number, number]> = [];

    const rowY = (r: number): number => horizonY + Math.pow(r / rows, 1.35) * floorH;
    const colXAt = (c: number, depthU: number): number => {
      const spread = lerp(1.02, 1.95, depthU);
      const norm = c / cols - 0.5;
      return vanishX + norm * fullW * spread;
    };

    for (let r = 0; r < rows; r += 1) {
      const u0 = Math.pow(r / rows, 1.35);
      const u1 = Math.pow((r + 1) / rows, 1.35);
      const yA = rowY(r);
      const yB = rowY(r + 1);
      for (let c = -2; c < cols + 2; c += 1) {
        const isEven = ((r + c) & 1) === 0;
        const isRedBand = (r & 1) === 0 || (c & 1) === 0;
        if (!isRedBand) continue;
        const quad: [number, number, number, number, number, number, number, number] = [
          colXAt(c, u0),
          yA,
          colXAt(c + 1, u0),
          yA,
          colXAt(c + 1, u1),
          yB,
          colXAt(c, u1),
          yB,
        ];
        if (isEven) redDark.push(quad);
        else redLight.push(quad);
      }
    }

    const drawQuads = (
      quads: Array<[number, number, number, number, number, number, number, number]>,
      color: string,
    ): void => {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (const q of quads) {
        ctx.moveTo(q[0], q[1]);
        ctx.lineTo(q[2], q[3]);
        ctx.lineTo(q[4], q[5]);
        ctx.lineTo(q[6], q[7]);
        ctx.closePath();
      }
      ctx.fill();
    };

    drawQuads(redLight, 'rgba(239, 68, 68, 0.36)');
    drawQuads(redDark, 'rgba(220, 38, 38, 0.82)');

    // Soft fold shadow at back edge of picnic cloth
    ctx.strokeStyle = 'rgba(153, 27, 27, 0.45)';
    ctx.lineWidth = Math.max(1.5, 2.2 * scale);
    ctx.beginPath();
    ctx.moveTo(x0, horizonY + 1);
    ctx.lineTo(x0 + fullW, horizonY + 1);
    ctx.stroke();
  } else if (style === 'cavern_rock') {
    drawVerticalGradient(ctx, x0, horizonY, fullW, floorH, [
      [0, '#3D4254'],
      [0.4, '#2A2F3F'],
      [1, '#181B26'],
    ]);

    // Craggy rock strata ledges (batched)
    ctx.fillStyle = 'rgba(20, 24, 34, 0.44)';
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const rx = x0 + (i / 9) * fullW;
      const ry = horizonY + rng.range(10, floorH * 0.72);
      const rw = rng.range(80, 170) * scale;
      const rh = rng.range(12, 26) * scale;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + rw * 0.6, ry - rh * 0.25);
      ctx.lineTo(rx + rw, ry + rh * 0.35);
      ctx.lineTo(rx + rw * 0.4, ry + rh);
      ctx.closePath();
    }
    ctx.fill();

    // Embedded glowing crystal veins
    ctx.strokeStyle = hexToRgba(accent, 0.55);
    ctx.lineWidth = Math.max(1.5, 2.2 * scale);
    ctx.beginPath();
    for (let v = 0; v < 5; v += 1) {
      let vx = x0 + rng.range(fullW * 0.08, fullW * 0.92);
      let vy = horizonY + rng.range(12, floorH * 0.45);
      ctx.moveTo(vx, vy);
      for (let s = 0; s < 3; s += 1) {
        vx += rng.range(-36, 36) * scale;
        vy += rng.range(10, 26) * scale;
        ctx.lineTo(vx, vy);
      }
    }
    ctx.stroke();
  } else if (style === 'timber_pier') {
    drawVerticalGradient(ctx, x0, horizonY, fullW, floorH, [
      [0, '#D4A36A'],
      [0.4, '#BC854D'],
      [1, '#8A5B2F'],
    ]);

    // Foreshortened wooden deck planks with horizontal depth lines + nail heads
    const plankW = clamp(76 * scale, 28, 92);
    const vanishX = m.w * 0.5;
    const shift = wrapMod(camX * 0.85, plankW);

    ctx.strokeStyle = 'rgba(62, 39, 35, 0.52)';
    ctx.lineWidth = Math.max(1.4, 2.1 * scale);
    ctx.beginPath();
    for (let px = x0 - plankW - shift; px < x0 + fullW + plankW * 2; px += plankW) {
      const botX = vanishX + (px - vanishX) * 1.42;
      ctx.moveTo(px, horizonY);
      ctx.lineTo(botX, y1);
    }
    // Cross-beam seam
    const beamY = horizonY + m.stageDepth * 0.48;
    ctx.moveTo(x0, beamY);
    ctx.lineTo(x0 + fullW, beamY);
    ctx.stroke();

    // Batched nail heads along cross-beam
    ctx.fillStyle = 'rgba(54, 34, 22, 0.65)';
    const nr = Math.max(1.6, 2.5 * scale);
    ctx.beginPath();
    for (let px = x0 - plankW - shift; px < x0 + fullW + plankW; px += plankW) {
      const nx = vanishX + (px + plankW * 0.35 - vanishX) * 1.12;
      ctx.moveTo(nx + nr, beamY - 6 * scale);
      ctx.arc(nx, beamY - 6 * scale, nr, 0, Math.PI * 2);
      ctx.moveTo(nx + nr, beamY + 6 * scale);
      ctx.arc(nx, beamY + 6 * scale, nr, 0, Math.PI * 2);
    }
    ctx.fill();

    // Crisp harbor pier front timber edge highlight
    ctx.fillStyle = 'rgba(255, 240, 200, 0.25)';
    ctx.fillRect(x0, horizonY, fullW, Math.max(2, 3.5 * scale));
  } else if (style === 'marble_carpet') {
    // Dark polished marble tiles + plush royal crimson velvet carpet runner
    drawVerticalGradient(ctx, x0, horizonY, fullW, floorH, [
      [0, '#2B2F3C'],
      [0.45, '#1F2330'],
      [1, '#12151F'],
    ]);
    drawPerspectiveGridLines(ctx, m, 12, 4, 'rgba(255, 255, 255, 0.1)', 'rgba(251, 191, 36, 0.08)');

    // Plush crimson velvet runner with gold trim borders
    const runnerTopW = m.w * 0.44;
    const runnerBotW = m.w * 0.64;
    const cx = m.w * 0.5;
    const rugGrad = ctx.createLinearGradient(cx, horizonY, cx, y1);
    rugGrad.addColorStop(0, '#B91C1C');
    rugGrad.addColorStop(0.5, '#991B1B');
    rugGrad.addColorStop(1, '#7F1D1D');
    ctx.fillStyle = rugGrad;
    ctx.beginPath();
    ctx.moveTo(cx - runnerTopW * 0.5, horizonY);
    ctx.lineTo(cx + runnerTopW * 0.5, horizonY);
    ctx.lineTo(cx + runnerBotW * 0.5, y1);
    ctx.lineTo(cx - runnerBotW * 0.5, y1);
    ctx.closePath();
    ctx.fill();

    // Gold embroidered trim lines
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = Math.max(2, 4.5 * scale);
    ctx.beginPath();
    ctx.moveTo(cx - runnerTopW * 0.44, horizonY);
    ctx.lineTo(cx - runnerBotW * 0.44, y1);
    ctx.moveTo(cx + runnerTopW * 0.44, horizonY);
    ctx.lineTo(cx + runnerBotW * 0.44, y1);
    ctx.stroke();
  } else if (style === 'meadow_grass') {
    const isNight = Boolean(opts.nightMode);
    drawVerticalGradient(ctx, x0, horizonY, fullW, floorH, isNight
      ? [
          [0, '#2B5B44'],
          [0.35, '#214736'],
          [1, '#152F24'],
        ]
      : [
          [0, '#74C947'],
          [0.32, '#5BB63A'],
          [0.75, '#43962E'],
          [1, '#317623'],
        ]);

    // Soft mowed meadow horizontal bands for 2.5D depth
    ctx.fillStyle = isNight ? 'rgba(255, 255, 255, 0.04)' : 'rgba(255, 255, 210, 0.1)';
    ctx.beginPath();
    ctx.rect(x0, horizonY + m.stageDepth * 0.18, fullW, m.stageDepth * 0.28);
    ctx.rect(x0, horizonY + m.stageDepth * 0.85, fullW, m.stageDepth * 0.42);
    ctx.fill();
  } else if (style === 'iron_catwalk') {
    // True 2.5D perspective brushed-steel catwalk deck with glowing under-floor molten/plasma mesh slots!
    drawVerticalGradient(ctx, x0, horizonY, fullW, floorH, [
      [0, '#3B4252'],
      [0.36, '#2A303D'],
      [1, '#181C24'],
    ]);

    // Glowing recessed under-floor energy/molten channels running parallel in 2.5D perspective
    const slotTop = horizonY + m.stageDepth * 0.28;
    const slotBot = Math.min(y1 - 8 * scale, floorY + m.stageDepth * 0.56);
    if (slotBot > slotTop + 8) {
      const glowGrad = ctx.createLinearGradient(x0, slotTop, x0, slotBot);
      glowGrad.addColorStop(0, hexToRgba(accent, 0.72));
      glowGrad.addColorStop(0.55, hexToRgba(accent, 0.45));
      glowGrad.addColorStop(1, hexToRgba(accent, 0.16));
      ctx.fillStyle = glowGrad;
      ctx.fillRect(x0, slotTop, fullW, slotBot - slotTop);

      // Perspective converging iron grate ribs over glowing trough (batched!)
      const vanishX = m.w * 0.5;
      const cols = 18;
      const step = fullW / cols;
      const shift = wrapMod(camX * 0.75, step);
      ctx.strokeStyle = '#1D222C';
      ctx.lineWidth = Math.max(2.5, 5.2 * scale);
      ctx.beginPath();
      for (let i = -3; i <= cols + 3; i += 1) {
        const topX = x0 + i * step - shift;
        const botX = vanishX + (topX - vanishX) * 1.65;
        ctx.moveTo(topX, slotTop - 2);
        ctx.lineTo(botX, slotBot + 2);
      }
      // Horizontal foreshortened cross-slats
      for (let r = 0; r <= 4; r += 1) {
        const ry = lerp(slotTop, slotBot, Math.pow(r / 4, 1.25));
        ctx.moveTo(x0, ry);
        ctx.lineTo(x0 + fullW, ry);
      }
      ctx.stroke();

      // Crisp specular highlight rim on iron deck borders
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(x0, slotTop - 3 * scale, fullW, 2.5 * scale);
      ctx.fillRect(x0, slotBot, fullW, 2.5 * scale);
    }

    // Solid beveled steel walkway curbs front & back
    ctx.fillStyle = '#333A48';
    ctx.fillRect(x0, horizonY, fullW, Math.max(8, m.stageDepth * 0.25));
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(x0, horizonY, fullW, 2 * scale);
  }

  // Mandatory Wall-to-Floor Ambient Occlusion contact strip along horizonY!
  if (style !== 'space_glass' && style !== 'meadow_grass') {
    const aoH = clamp(m.stageDepth * 0.42, 12, 34);
    const ao = ctx.createLinearGradient(x0, horizonY, x0, horizonY + aoH);
    ao.addColorStop(0, 'rgba(8, 12, 22, 0.42)');
    ao.addColorStop(0.55, 'rgba(8, 12, 22, 0.14)');
    ao.addColorStop(1, 'rgba(8, 12, 22, 0)');
    ctx.fillStyle = ao;
    ctx.fillRect(x0, horizonY, fullW, aoH);
  }

  // Optional crisp architectural baseboard / wall-floor kickplate
  if (opts.baseboardHex) {
    const kickH = Math.max(5, 8 * scale);
    ctx.fillStyle = opts.baseboardHex;
    ctx.fillRect(x0, horizonY - kickH * 0.5, fullW, kickH);
  }

  ctx.restore();
}

function drawPerspectiveGridLines(
  ctx: Canvas2DLike,
  m: StageMetrics,
  cols: number,
  rows: number,
  lineColor: string,
  highlightColor: string,
): void {
  const { x0, y1, fullW, horizonY, scale, camX } = m;
  const floorH = Math.max(10, y1 - horizonY);
  const vanishX = m.w * 0.5;
  const step = fullW / cols;
  const shift = wrapMod(camX * 0.72, step);

  ctx.strokeStyle = lineColor;
  ctx.lineWidth = Math.max(1, 1.5 * scale);
  ctx.beginPath();
  for (let i = -2; i <= cols + 2; i += 1) {
    const topX = x0 + i * step - shift;
    const botX = vanishX + (topX - vanishX) * 1.65;
    ctx.moveTo(topX, horizonY);
    ctx.lineTo(botX, y1);
  }
  for (let r = 1; r <= rows; r += 1) {
    const ry = horizonY + Math.pow(r / rows, 1.45) * floorH;
    ctx.moveTo(x0, ry);
    ctx.lineTo(x0 + fullW, ry);
  }
  ctx.stroke();

  // Thin specular top edge on horizontal depth seams
  ctx.strokeStyle = highlightColor;
  ctx.lineWidth = Math.max(0.8, 1.1 * scale);
  ctx.beginPath();
  for (let r = 1; r <= rows; r += 1) {
    const ry = horizonY + Math.pow(r / rows, 1.45) * floorH + 1.5;
    ctx.moveTo(x0, ry);
    ctx.lineTo(x0 + fullW, ry);
  }
  ctx.stroke();
}

/**
 * Refined stratified subsoil cutaway placed cleanly BELOW the 2.5D walkable grass band.
 * Features scalloped overhanging grass lip, smooth pebbles, buried cartoon bones, roots & pink earthworm.
 */
export function drawSubsoilCutaway(
  ctx: Canvas2DLike,
  m: StageMetrics,
  soilStartY: number,
  seed: number,
  nightMode = false,
): void {
  const { x0, y1, fullW, scale, camX } = m;
  const soilH = y1 - soilStartY;
  if (soilH <= 8) return;

  const rng = createSeededRandom(hashSeed(seed, 'subsoil'));
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, soilStartY - 12 * scale, fullW, soilH + 12 * scale);
  ctx.clip();

  // Stratified topsoil -> mid subsoil -> deep bedrock bands
  drawVerticalGradient(ctx, x0, soilStartY, fullW, soilH, nightMode
    ? [
        [0, '#443225'],
        [0.42, '#33241A'],
        [1, '#201610'],
      ]
    : [
        [0, '#7C4F2B'],
        [0.38, '#653D20'],
        [0.78, '#4D2D17'],
        [1, '#3A2110'],
      ]);

  // Subtle wavy geological strata band
  ctx.fillStyle = nightMode ? 'rgba(18, 12, 8, 0.28)' : 'rgba(58, 30, 14, 0.24)';
  ctx.beginPath();
  const strataY = soilStartY + soilH * 0.42;
  ctx.moveTo(x0, strataY);
  for (let sx = x0; sx <= x0 + fullW + 80; sx += 80) {
    ctx.lineTo(sx, strataY + Math.sin((sx + camX * 0.8) * 0.015) * 8 * scale);
  }
  ctx.lineTo(x0 + fullW, y1);
  ctx.lineTo(x0, y1);
  ctx.closePath();
  ctx.fill();

  // Batched smooth buried pebbles
  ctx.fillStyle = nightMode ? 'rgba(110, 118, 130, 0.42)' : 'rgba(176, 162, 142, 0.45)';
  ctx.beginPath();
  for (let i = 0; i < 16; i += 1) {
    const px = wrapMod(rng.range(0, fullW) - camX * 0.95, fullW) + x0;
    const py = soilStartY + rng.range(soilH * 0.2, soilH * 0.85);
    const rx = rng.range(5, 13) * scale;
    const ry = rx * 0.62;
    ctx.moveTo(px + rx, py);
    ctx.ellipse(px, py, rx, ry, rng.range(-0.4, 0.4), 0, Math.PI * 2);
  }
  ctx.fill();

  // 2 small buried cartoon white bones (only when soil band has room)
  if (soilH > 42 * scale) {
    for (let b = 0; b < 2; b += 1) {
      const bx = wrapMod(m.w * (0.24 + b * 0.54) - camX * 0.95, m.w + 180) - 90;
      const by = soilStartY + soilH * (0.48 + b * 0.16);
      const bl = clamp(24 * scale, 10, 30);
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(b === 0 ? -0.22 : 0.28);
      ctx.fillStyle = nightMode ? '#B8B5AA' : '#F3EDE0';
      ctx.strokeStyle = DEPTH_INK.wood;
      ctx.lineWidth = Math.max(1, 1.3 * scale);
      ctx.beginPath();
      ctx.rect(-bl * 0.5, -bl * 0.13, bl, bl * 0.26);
      ctx.arc(-bl * 0.52, -bl * 0.14, bl * 0.16, 0, Math.PI * 2);
      ctx.arc(-bl * 0.52, bl * 0.14, bl * 0.16, 0, Math.PI * 2);
      ctx.arc(bl * 0.52, -bl * 0.14, bl * 0.16, 0, Math.PI * 2);
      ctx.arc(bl * 0.52, bl * 0.14, bl * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Friendly segmented pink earthworm in daytime soil
    if (!nightMode) {
      const wx = wrapMod(m.w * 0.68 - camX * 0.95, m.w + 160) - 80;
      const wy = soilStartY + soilH * 0.36;
      const wl = clamp(32 * scale, 14, 38);
      ctx.strokeStyle = '#F48FB1';
      ctx.lineWidth = Math.max(3.5, 6.5 * scale);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(wx - wl * 0.5, wy);
      ctx.bezierCurveTo(wx - wl * 0.18, wy - 7 * scale, wx + wl * 0.18, wy + 7 * scale, wx + wl * 0.5, wy - 2 * scale);
      ctx.stroke();
    }
  }

  // Scalloped overhanging grass turf lip casting shadow onto soil
  const lipStep = clamp(44 * scale, 18, 54);
  const lipShift = wrapMod(camX * 0.95, lipStep);
  const lipDepth = Math.max(7, 12 * scale);

  // Drop shadow directly below lip
  ctx.fillStyle = 'rgba(18, 10, 4, 0.36)';
  ctx.beginPath();
  ctx.moveTo(x0, soilStartY - 2);
  for (let lx = x0 - lipShift; lx <= x0 + fullW + lipStep; lx += lipStep) {
    ctx.quadraticCurveTo(lx + lipStep * 0.5, soilStartY + lipDepth + 5 * scale, lx + lipStep, soilStartY + 3 * scale);
  }
  ctx.lineTo(x0 + fullW, soilStartY - 4);
  ctx.closePath();
  ctx.fill();

  // Overhanging turf scallops
  ctx.fillStyle = nightMode ? '#1F4B36' : '#4EA932';
  ctx.beginPath();
  ctx.moveTo(x0, soilStartY - 4 * scale);
  ctx.lineTo(x0 + fullW, soilStartY - 4 * scale);
  ctx.lineTo(x0 + fullW, soilStartY + 2);
  for (let lx = x0 + fullW + lipStep - lipShift; lx >= x0 - lipStep; lx -= lipStep) {
    ctx.quadraticCurveTo(lx - lipStep * 0.5, soilStartY + lipDepth, lx - lipStep, soilStartY + 1);
  }
  ctx.closePath();
  ctx.fill();

  // Soft muted outline along grass lip edge
  ctx.strokeStyle = nightMode ? DEPTH_INK.foliageNight : DEPTH_INK.foliage;
  ctx.lineWidth = Math.max(1.2, 1.8 * scale);
  ctx.beginPath();
  for (let lx = x0 - lipShift; lx <= x0 + fullW + lipStep; lx += lipStep) {
    if (lx === x0 - lipShift) ctx.moveTo(lx, soilStartY + 1);
    ctx.quadraticCurveTo(lx + lipStep * 0.5, soilStartY + lipDepth, lx + lipStep, soilStartY + 1);
  }
  ctx.stroke();

  ctx.restore();
}

/**
 * Crisp industrial diagonal hazard stripe (batched stripes for fast rendering).
 */
export function drawHazardStripe(
  ctx: Canvas2DLike,
  x: number,
  y: number,
  w: number,
  h: number,
  stripeWidth = 22,
): void {
  if (w <= 0 || h <= 0) return;
  const sw = Math.max(6, stripeWidth);

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  const yellowGrad = ctx.createLinearGradient(x, y, x, y + h);
  yellowGrad.addColorStop(0, '#FFE055');
  yellowGrad.addColorStop(0.55, '#F5C419');
  yellowGrad.addColorStop(1, '#D69E0E');
  ctx.fillStyle = yellowGrad;
  ctx.fillRect(x, y, w, h);

  // Single batched path for all black hazard chevrons
  ctx.fillStyle = '#14171F';
  const slant = h * 0.85;
  ctx.beginPath();
  for (let sx = x - slant - sw * 2; sx < x + w + slant + sw * 2; sx += sw * 2) {
    ctx.moveTo(sx, y + h);
    ctx.lineTo(sx + slant, y);
    ctx.lineTo(sx + slant + sw, y);
    ctx.lineTo(sx + sw, y + h);
    ctx.closePath();
  }
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.fillRect(x, y, w, Math.max(2, h * 0.16));
  ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
  ctx.fillRect(x, y + h - Math.max(2, h * 0.16), w, Math.max(2, h * 0.16));
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = DEPTH_INK.steel;
  ctx.lineWidth = Math.max(1.5, Math.min(3, h * 0.14));
  ctx.strokeRect(x, y, w, h);
  ctx.restore();
}

export { drawRoundedRect };
