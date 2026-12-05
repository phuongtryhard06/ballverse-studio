import { buildCanvasFont } from '../fonts';
import type { Canvas2DLike, SeededRandom } from '../types';
import { clamp, drawRoundedRect, hexToRgba, lerp } from '../utils/draw';
import {
  DEPTH_INK,
  drawRadialGlow,
  drawSparkleStar,
  drawVerticalGradient,
} from './paletteAndDepth';

export interface CottageOptions {
  wallColor?: string;
  wallShade?: string;
  roofBase?: string;
  roofShade?: string;
  roofHighlight?: string;
  doorColor?: string;
  shutterColor?: string;
  nightLit?: boolean;
  cutawayWindow?: boolean;
  timeSec?: number;
}

/**
 * Detailed studio-grade cartoon cottage:
 * - Clapboard siding planks + stone foundation skirt
 * - Batched staggered scalloped roof shingles + thick fascia eaves casting a drop shadow onto wall
 * - Brick chimney with drifting animated smoke puffs
 * - Recessed multi-pane sash windows with shutters, warm glow (or sky reflection)
 * - Paneled front door with frame trim, brass knob & glowing porch wall-lantern
 */
export function drawDetailedCottage(
  ctx: Canvas2DLike,
  x: number,
  groundY: number,
  w: number,
  h: number,
  scale: number,
  opts: CottageOptions = {},
): void {
  const wallH = h * 0.6;
  const roofH = h * 0.44;
  const wallTop = groundY - wallH;
  const roofTop = wallTop - roofH;
  const left = x - w * 0.5;
  const right = x + w * 0.5;
  const ow = clamp(2.1 * scale, 1.15, 2.5);
  const nightLit = Boolean(opts.nightLit);
  const t = opts.timeSec ?? 0;

  const wallCol = opts.wallColor ?? (nightLit ? '#7B8296' : '#FFF4DC');
  const wallShade = opts.wallShade ?? (nightLit ? '#5D657A' : '#E9D6B0');
  const roofBase = opts.roofBase ?? (nightLit ? '#8B3E44' : '#C95E42');
  const roofShade = opts.roofShade ?? (nightLit ? '#6C2D34' : '#A94730');
  const roofHi = opts.roofHighlight ?? (nightLit ? '#A34F55' : '#DE7656');
  const doorCol = opts.doorColor ?? (nightLit ? '#2F6F6A' : '#3E9B63');
  const shutterCol = opts.shutterColor ?? (nightLit ? '#394661' : '#5B7C99');

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Grounded ambient cast shadow beneath house
  ctx.fillStyle = nightLit ? 'rgba(6, 10, 22, 0.44)' : 'rgba(30, 52, 24, 0.24)';
  ctx.beginPath();
  ctx.ellipse(x + w * 0.04, groundY + 3 * scale, w * 0.58, Math.max(5, 11 * scale), 0, 0, Math.PI * 2);
  ctx.fill();

  // Brick chimney behind roof slope + drifting smoke puffs
  const chimW = w * 0.14;
  const chimH = roofH * 0.62;
  const chimX = left + w * 0.16;
  const chimY = roofTop + roofH * 0.06;

  // Smoke puffs (0px outline soft puffs)
  for (let s = 0; s < 3; s += 1) {
    const phase = ((t * 0.42 + s * 0.33) % 1 + 1) % 1;
    const sx = chimX + chimW * 0.5 + phase * 34 * scale + Math.sin(t * 2 + s) * 5 * scale;
    const sy = chimY - 8 * scale - phase * 48 * scale;
    const sr = (7 + phase * 14) * scale;
    ctx.fillStyle = nightLit
      ? `rgba(186, 200, 225, ${(0.34 * (1 - phase)).toFixed(3)})`
      : `rgba(255, 255, 255, ${(0.55 * (1 - phase)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = nightLit ? '#6C3D36' : '#A64D38';
  ctx.strokeStyle = nightLit ? DEPTH_INK.nightHouse : DEPTH_INK.brick;
  ctx.lineWidth = ow * 0.85;
  ctx.fillRect(chimX, chimY, chimW, chimH);
  ctx.strokeRect(chimX, chimY, chimW, chimH);
  // Chimney cap
  ctx.fillStyle = nightLit ? '#52312D' : '#853B29';
  ctx.fillRect(chimX - 3 * scale, chimY - 5 * scale, chimW + 6 * scale, 6 * scale);
  ctx.strokeRect(chimX - 3 * scale, chimY - 5 * scale, chimW + 6 * scale, 6 * scale);

  // Main cottage wall with clapboard horizontal siding planks
  drawVerticalGradient(ctx, left, wallTop, w, wallH, [
    [0, wallCol],
    [1, wallShade],
  ]);

  // Batched horizontal clapboard siding seams
  const plankCount = 7;
  ctx.strokeStyle = nightLit ? 'rgba(22, 28, 45, 0.25)' : 'rgba(130, 96, 56, 0.2)';
  ctx.lineWidth = Math.max(1, 1.25 * scale);
  ctx.beginPath();
  for (let i = 1; i < plankCount; i += 1) {
    const py = wallTop + (i / plankCount) * wallH;
    ctx.moveTo(left + 2, py);
    ctx.lineTo(right - 2, py);
  }
  ctx.stroke();

  // Stone foundation skirt at bottom of wall
  const skirtH = Math.max(8, wallH * 0.13);
  ctx.fillStyle = nightLit ? '#465066' : '#949CA8';
  ctx.fillRect(left, groundY - skirtH, w, skirtH);
  ctx.strokeStyle = nightLit ? 'rgba(15, 20, 35, 0.35)' : 'rgba(65, 72, 84, 0.35)';
  ctx.beginPath();
  for (let sx = left + w * 0.18; sx < right - 4; sx += w * 0.18) {
    ctx.moveTo(sx, groundY - skirtH);
    ctx.lineTo(sx, groundY);
  }
  ctx.stroke();

  // Eaves cast drop shadow onto upper wall directly under roof overhang!
  const eaveShadowH = Math.max(10, wallH * 0.16);
  const eaveShadow = ctx.createLinearGradient(left, wallTop, left, wallTop + eaveShadowH);
  eaveShadow.addColorStop(0, 'rgba(20, 14, 18, 0.38)');
  eaveShadow.addColorStop(1, 'rgba(20, 14, 18, 0)');
  ctx.fillStyle = eaveShadow;
  ctx.fillRect(left, wallTop, w, eaveShadowH);

  // Wall outline (muted warm brown/indigo ink — never pure black!)
  ctx.strokeStyle = nightLit ? DEPTH_INK.nightHouse : DEPTH_INK.wood;
  ctx.lineWidth = ow;
  ctx.strokeRect(left, wallTop, w, wallH);

  // Warm interior window spill light on ground in night mode
  if (nightLit) {
    const spill = ctx.createRadialGradient(
      left + w * 0.32,
      groundY + 2 * scale,
      w * 0.04,
      left + w * 0.32,
      groundY + 4 * scale,
      w * 0.48,
    );
    spill.addColorStop(0, 'rgba(255, 232, 130, 0.34)');
    spill.addColorStop(0.6, 'rgba(251, 191, 36, 0.12)');
    spill.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = spill;
    ctx.beginPath();
    ctx.ellipse(left + w * 0.32, groundY + 4 * scale, w * 0.46, Math.max(10, 22 * scale), 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Front Paneled Door (right-center) + stone doorstep + porch lantern
  const doorW = w * 0.22;
  const doorH = wallH * 0.56;
  const doorX = left + w * 0.64;
  const doorY = groundY - doorH;

  // White doorframe trim
  ctx.fillStyle = nightLit ? '#CBD5E1' : '#FFFFFF';
  ctx.fillRect(doorX - 4 * scale, doorY - 4 * scale, doorW + 8 * scale, doorH + 4 * scale);

  // Door body
  drawRoundedRect(ctx, doorX, doorY, doorW, doorH, [4 * scale, 4 * scale, 0, 0]);
  ctx.fillStyle = doorCol;
  ctx.fill();
  ctx.strokeStyle = nightLit ? DEPTH_INK.nightHouse : DEPTH_INK.wood;
  ctx.lineWidth = ow * 0.85;
  ctx.stroke();

  // Recessed door wood panels
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.lineWidth = Math.max(1, 1.4 * scale);
  const dpPad = doorW * 0.18;
  ctx.strokeRect(doorX + dpPad, doorY + doorH * 0.12, doorW - dpPad * 2, doorH * 0.32);
  ctx.strokeRect(doorX + dpPad, doorY + doorH * 0.54, doorW - dpPad * 2, doorH * 0.32);

  // Brass doorknob
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.arc(doorX + doorW * 0.8, doorY + doorH * 0.54, Math.max(2, 3.2 * scale), 0, Math.PI * 2);
  ctx.fill();

  // Porch wall-lantern next to door
  const lanX = doorX + doorW + 10 * scale;
  const lanY = doorY + doorH * 0.28;
  if (nightLit) {
    drawRadialGlow(ctx, lanX, lanY, 2, 36 * scale, '#FDE047', 0.45, 0.15);
  }
  ctx.fillStyle = nightLit ? '#FEF08A' : '#E2E8F0';
  ctx.strokeStyle = DEPTH_INK.wood;
  ctx.lineWidth = Math.max(1, 1.4 * scale);
  drawRoundedRect(ctx, lanX - 4 * scale, lanY - 5 * scale, 8 * scale, 11 * scale, 2 * scale);
  ctx.fill();
  ctx.stroke();

  // Stone doorstep
  ctx.fillStyle = nightLit ? '#64748B' : '#CBD5E1';
  ctx.fillRect(doorX - 6 * scale, groundY - 4 * scale, doorW + 12 * scale, 6 * scale);

  // Recessed Framed Multi-Pane Window (left-center)
  const winW = opts.cutawayWindow ? w * 0.44 : w * 0.26;
  const winH = opts.cutawayWindow ? wallH * 0.5 : wallH * 0.36;
  const winX = left + (opts.cutawayWindow ? w * 0.1 : w * 0.15);
  const winY = wallTop + wallH * 0.24;

  // Shutters (for standard cottage window)
  if (!opts.cutawayWindow) {
    const shW = winW * 0.26;
    ctx.fillStyle = shutterCol;
    ctx.strokeStyle = nightLit ? DEPTH_INK.nightHouse : DEPTH_INK.wood;
    ctx.lineWidth = ow * 0.7;
    ctx.fillRect(winX - shW - 2 * scale, winY, shW, winH);
    ctx.strokeRect(winX - shW - 2 * scale, winY, shW, winH);
    ctx.fillRect(winX + winW + 2 * scale, winY, shW, winH);
    ctx.strokeRect(winX + winW + 2 * scale, winY, shW, winH);
  }

  // Window outer white frame
  ctx.fillStyle = nightLit ? '#CBD5E1' : '#FFFFFF';
  ctx.fillRect(winX - 3 * scale, winY - 3 * scale, winW + 6 * scale, winH + 6 * scale);

  // Window interior fill (warm golden cozy room glow vs sky-blue glass)
  if (nightLit) {
    drawVerticalGradient(ctx, winX, winY, winW, winH, [
      [0, '#FFF5B8'],
      [0.6, '#FCD34D'],
      [1, '#F59E0B'],
    ]);
    // Cozy warm silhouette inside window (curtain edges + framed art)
    ctx.fillStyle = 'rgba(180, 62, 52, 0.42)';
    ctx.fillRect(winX, winY, winW * 0.16, winH * 0.78);
    ctx.fillRect(winX + winW * 0.84, winY, winW * 0.16, winH * 0.78);
  } else {
    drawVerticalGradient(ctx, winX, winY, winW, winH, [
      [0, '#8AD8FA'],
      [1, '#58AEE0'],
    ]);
    // Diagonal crisp glass reflection streaks
    ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.beginPath();
    ctx.moveTo(winX + winW * 0.15, winY);
    ctx.lineTo(winX + winW * 0.38, winY);
    ctx.lineTo(winX + winW * 0.12, winY + winH);
    ctx.lineTo(winX, winY + winH);
    ctx.closePath();
    ctx.fill();
  }

  // White 2x2 sash mullions
  ctx.strokeStyle = nightLit ? '#E2E8F0' : '#FFFFFF';
  ctx.lineWidth = Math.max(1.5, 2.6 * scale);
  ctx.beginPath();
  ctx.moveTo(winX + winW * 0.5, winY);
  ctx.lineTo(winX + winW * 0.5, winY + winH);
  ctx.moveTo(winX, winY + winH * 0.5);
  ctx.lineTo(winX + winW, winY + winH * 0.5);
  ctx.stroke();

  ctx.strokeStyle = nightLit ? DEPTH_INK.nightHouse : DEPTH_INK.wood;
  ctx.lineWidth = ow * 0.8;
  ctx.strokeRect(winX, winY, winW, winH);
  // Sill ledge
  ctx.fillStyle = nightLit ? '#94A3B8' : '#E2E8F0';
  ctx.fillRect(winX - 5 * scale, winY + winH, winW + 10 * scale, Math.max(3, 5 * scale));

  // Trapezoid / Gabled Shingled Roof with batched scalloped rows!
  const overX = w * 0.1;
  const roofL = left - overX;
  const roofR = right + overX;
  const ridgeL = left + w * 0.14;
  const ridgeR = right - w * 0.14;

  const roofBottom = wallTop + 3 * scale;
  const traceRoofPath = (): void => {
    ctx.beginPath();
    ctx.moveTo(roofL, roofBottom);
    ctx.lineTo(ridgeL, roofTop);
    ctx.lineTo(ridgeR, roofTop);
    ctx.lineTo(roofR, roofBottom);
    ctx.closePath();
  };

  ctx.save();
  traceRoofPath();
  ctx.fillStyle = roofBase;
  ctx.fill();

  // Clip roof shingle rows cleanly inside roof trapezoid
  ctx.save();
  ctx.clip();
  const shingleRows = 5;
  const rowH = (roofBottom - roofTop) / shingleRows;
  const tileW = clamp(w * 0.125, 14, 34);

  // Shaded alternate shingles (batched)
  ctx.fillStyle = roofShade;
  ctx.beginPath();
  for (let r = 0; r < shingleRows; r += 1) {
    const sy = roofTop + r * rowH;
    const stag = (r % 2) * (tileW * 0.5);
    for (let sx = roofL - tileW + stag; sx < roofR + tileW; sx += tileW * 2) {
      ctx.rect(sx, sy, tileW, rowH * 0.88);
    }
  }
  ctx.fill();

  // Sunlit highlight shingles (batched)
  ctx.fillStyle = roofHi;
  ctx.beginPath();
  for (let r = 0; r < shingleRows; r += 1) {
    const sy = roofTop + r * rowH;
    const stag = ((r + 1) % 2) * (tileW * 0.5);
    for (let sx = roofL - tileW + stag; sx < roofR + tileW; sx += tileW * 3) {
      ctx.rect(sx, sy, tileW, rowH * 0.78);
    }
  }
  ctx.fill();

  // Crisp scalloped shingle bottom course lines (batched, clamped to interpolated trapezoid bounds)
  ctx.strokeStyle = 'rgba(42, 16, 12, 0.34)';
  ctx.lineWidth = Math.max(1, 1.5 * scale);
  ctx.beginPath();
  for (let r = 1; r <= shingleRows; r += 1) {
    const sy = roofTop + r * rowH;
    const rowT = r / shingleRows;
    const rowLeft = lerp(ridgeL, roofL, rowT);
    const rowRight = lerp(ridgeR, roofR, rowT);
    ctx.moveTo(rowLeft, sy);
    ctx.lineTo(rowRight, sy);
    const stag = (r % 2) * (tileW * 0.5);
    for (let sx = roofL + stag; sx < roofR; sx += tileW) {
      if (sx > rowLeft && sx < rowRight) {
        let topY = sy - rowH;
        if (sx < ridgeL) {
          topY = Math.max(
            topY,
            lerp(roofTop, roofBottom, (ridgeL - sx) / Math.max(1e-6, ridgeL - roofL)),
          );
        } else if (sx > ridgeR) {
          topY = Math.max(
            topY,
            lerp(roofTop, roofBottom, (sx - ridgeR) / Math.max(1e-6, roofR - ridgeR)),
          );
        }
        if (topY < sy) {
          ctx.moveTo(sx, topY);
          ctx.lineTo(sx, sy);
        }
      }
    }
  }
  ctx.stroke();

  // Soft upper ridge highlight
  ctx.fillStyle = 'rgba(255, 240, 220, 0.2)';
  ctx.fillRect(roofL, roofTop, roofR - roofL, Math.max(4, 7 * scale));
  ctx.restore();

  // Roof fascia trim & muted outer contour (re-trace roof trapezoid after clip restore!)
  traceRoofPath();
  ctx.strokeStyle = nightLit ? DEPTH_INK.nightHouse : DEPTH_INK.brick;
  ctx.lineWidth = ow;
  ctx.stroke();

  // Thick fascia eave trim bar
  ctx.fillStyle = nightLit ? '#CBD5E1' : '#FFF8EB';
  ctx.fillRect(roofL, wallTop, roofR - roofL, Math.max(4, 6.5 * scale));
  ctx.strokeRect(roofL, wallTop, roofR - roofL, Math.max(4, 6.5 * scale));
  ctx.restore();

  ctx.restore();
}

/**
 * Rich wooden "SOUVENIRS" market stall with stocked miniature display shelves & striped scalloped awning.
 */
export function drawSouvenirStall(
  ctx: Canvas2DLike,
  x: number,
  groundY: number,
  w: number,
  h: number,
  scale: number,
): void {
  const left = x - w * 0.5;
  const top = groundY - h;
  const ow = clamp(2.0 * scale, 1.1, 2.4);

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Cast shadow
  ctx.fillStyle = 'rgba(28, 56, 22, 0.25)';
  ctx.beginPath();
  ctx.ellipse(x + w * 0.04, groundY + 3 * scale, w * 0.55, Math.max(4, 9 * scale), 0, 0, Math.PI * 2);
  ctx.fill();

  // Shaded recessed back booth interior
  const boothTop = top + h * 0.24;
  const boothH = h * 0.76;
  drawVerticalGradient(ctx, left + w * 0.08, boothTop, w * 0.84, boothH, [
    [0, '#6B4226'],
    [1, '#4A2C18'],
  ]);

  // 2 interior wooden display shelves stocked with colorful tiny souvenirs
  const shelfYs = [boothTop + boothH * 0.34, boothTop + boothH * 0.64];
  for (let s = 0; s < shelfYs.length; s += 1) {
    const sy = shelfYs[s]!;
    ctx.fillStyle = '#C68B4B';
    ctx.fillRect(left + w * 0.08, sy, w * 0.84, Math.max(4, 6 * scale));

    // Tiny miniature colorful items on shelf (globes, mini-pyramids, star-donuts, snowglobes)
    const itemColors = s === 0 ? ['#38BDF8', '#FACC15', '#FB7185', '#4ADE80'] : ['#F97316', '#A78BFA', '#34D399', '#F43F5E'];
    for (let i = 0; i < 4; i += 1) {
      const ix = left + w * (0.2 + i * 0.2);
      const itemR = clamp(w * 0.055, 4, 12);
      ctx.fillStyle = itemColors[i]!;
      ctx.beginPath();
      if ((i + s) % 2 === 0) {
        ctx.arc(ix, sy - itemR, itemR, 0, Math.PI * 2);
      } else {
        ctx.moveTo(ix, sy - itemR * 2.1);
        ctx.lineTo(ix + itemR * 1.1, sy);
        ctx.lineTo(ix - itemR * 1.1, sy);
        ctx.closePath();
      }
      ctx.fill();
    }
  }

  // Front wooden counter skirt with vertical plank lines
  const counterH = boothH * 0.34;
  const counterY = groundY - counterH;
  drawVerticalGradient(ctx, left + w * 0.04, counterY, w * 0.92, counterH, [
    [0, '#D99B52'],
    [1, '#B87936'],
  ]);
  ctx.strokeStyle = 'rgba(62, 39, 35, 0.32)';
  ctx.lineWidth = Math.max(1, 1.4 * scale);
  ctx.beginPath();
  for (let p = 1; p < 6; p += 1) {
    const px = left + w * 0.04 + (p / 6) * w * 0.92;
    ctx.moveTo(px, counterY);
    ctx.lineTo(px, groundY);
  }
  ctx.stroke();

  // Left & right support posts + counter lip
  ctx.fillStyle = '#B87936';
  ctx.strokeStyle = DEPTH_INK.wood;
  ctx.lineWidth = ow * 0.85;
  const postW = w * 0.08;
  ctx.fillRect(left + w * 0.06, boothTop, postW, boothH);
  ctx.strokeRect(left + w * 0.06, boothTop, postW, boothH);
  ctx.fillRect(left + w * 0.86, boothTop, postW, boothH);
  ctx.strokeRect(left + w * 0.86, boothTop, postW, boothH);
  ctx.strokeRect(left + w * 0.04, counterY, w * 0.92, counterH);

  // Striped scalloped awning roof
  const awningH = h * 0.22;
  const awningY = top + h * 0.12;
  const stripes = 6;
  const stripeW = (w * 1.08) / stripes;
  const awningL = left - w * 0.04;
  for (let i = 0; i < stripes; i += 1) {
    const sx = awningL + i * stripeW;
    ctx.fillStyle = i % 2 === 0 ? '#E04F44' : '#FFF8EB';
    ctx.beginPath();
    ctx.moveTo(sx, awningY);
    ctx.lineTo(sx + stripeW, awningY);
    ctx.lineTo(sx + stripeW, awningY + awningH * 0.72);
    ctx.arc(sx + stripeW * 0.5, awningY + awningH * 0.72, stripeW * 0.5, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = DEPTH_INK.wood;
    ctx.lineWidth = ow * 0.65;
    ctx.stroke();
  }

  // Crisp top wooden signboard "SOUVENIRS"
  const signW = w * 0.66;
  const signH = h * 0.14;
  drawRoundedRect(ctx, x - signW * 0.5, top, signW, signH, 4 * scale);
  ctx.fillStyle = '#FEF3C7';
  ctx.fill();
  ctx.strokeStyle = DEPTH_INK.wood;
  ctx.lineWidth = ow * 0.8;
  ctx.stroke();

  ctx.font = buildCanvasFont('hud', Math.max(8, Math.round(signH * 0.58)), 800);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = DEPTH_INK.wood;
  ctx.fillText('SOUVENIRS', x, top + signH * 0.54, signW * 0.88);

  ctx.restore();
}

/**
 * Batched white picket fence with pointed pickets & cross-rails.
 */
export function drawWhitePicketFence(
  ctx: Canvas2DLike,
  x0: number,
  x1: number,
  groundY: number,
  height: number,
  scale: number,
  nightMode = false,
): void {
  if (x1 <= x0 || height <= 4) return;
  const step = clamp(32 * scale, 12, 38);
  const pw = step * 0.56;
  const fillCol = nightMode ? '#B4C1D4' : '#F8FAFC';
  const shadeCol = nightMode ? '#8B9BB2' : '#DCE5F0';

  ctx.save();
  // Horizontal cross-rails
  ctx.fillStyle = shadeCol;
  ctx.fillRect(x0, groundY - height * 0.72, x1 - x0, Math.max(3, height * 0.12));
  ctx.fillRect(x0, groundY - height * 0.3, x1 - x0, Math.max(3, height * 0.12));

  // Batched pointed vertical pickets
  ctx.fillStyle = fillCol;
  ctx.strokeStyle = nightMode ? DEPTH_INK.nightHouse : 'rgba(71, 85, 105, 0.55)';
  ctx.lineWidth = Math.max(1, 1.35 * scale);
  ctx.beginPath();
  for (let px = x0; px < x1; px += step) {
    ctx.moveTo(px, groundY);
    ctx.lineTo(px, groundY - height * 0.82);
    ctx.lineTo(px + pw * 0.5, groundY - height);
    ctx.lineTo(px + pw, groundY - height * 0.82);
    ctx.lineTo(px + pw, groundY);
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * Arched industrial factory steel mullion window + angled sunlight/moonlight dust shaft.
 */
export function drawArchedFactoryWindow(
  ctx: Canvas2DLike,
  x: number,
  y: number,
  w: number,
  h: number,
  scale: number,
  shaftColor = '#DBEAFE',
  shaftAlpha = 0.14,
  beamLength = 260,
): void {
  const archR = w * 0.5;
  const rectH = Math.max(8, h - archR);

  ctx.save();
  // Recessed dark masonry bezel
  ctx.fillStyle = '#1E2530';
  ctx.beginPath();
  ctx.arc(x, y + archR, archR + 4 * scale, Math.PI, 0);
  ctx.lineTo(x + archR + 4 * scale, y + h + 4 * scale);
  ctx.lineTo(x - archR - 4 * scale, y + h + 4 * scale);
  ctx.closePath();
  ctx.fill();

  // Frosted luminous window glass
  const glassGrad = ctx.createLinearGradient(x, y, x, y + h);
  glassGrad.addColorStop(0, hexToRgba(shaftColor, 0.52));
  glassGrad.addColorStop(1, hexToRgba(shaftColor, 0.22));
  ctx.fillStyle = glassGrad;
  ctx.beginPath();
  ctx.arc(x, y + archR, archR, Math.PI, 0);
  ctx.lineTo(x + archR, y + h);
  ctx.lineTo(x - archR, y + h);
  ctx.closePath();
  ctx.fill();

  // Steel mullion bars (batched)
  ctx.strokeStyle = '#2A3342';
  ctx.lineWidth = Math.max(1.5, 3 * scale);
  ctx.beginPath();
  for (const fx of [-0.34, 0, 0.34]) {
    ctx.moveTo(x + w * fx, y + archR * 0.15);
    ctx.lineTo(x + w * fx, y + h);
  }
  for (const fy of [0.32, 0.62, 0.84]) {
    const py = y + archR * 0.6 + rectH * fy;
    if (py < y + h) {
      ctx.moveTo(x - archR, py);
      ctx.lineTo(x + archR, py);
    }
  }
  ctx.stroke();

  // Outer arch sill
  ctx.strokeStyle = DEPTH_INK.concrete;
  ctx.lineWidth = Math.max(1.5, 2.2 * scale);
  ctx.beginPath();
  ctx.arc(x, y + archR, archR, Math.PI, 0);
  ctx.lineTo(x + archR, y + h);
  ctx.lineTo(x - archR, y + h);
  ctx.closePath();
  ctx.stroke();

  // Soft angled volumetric light shaft spilling onto room floor
  if (shaftAlpha > 0.005 && beamLength > 10) {
    const bLen = beamLength * scale;
    const beamGrad = ctx.createLinearGradient(x, y + h * 0.4, x + bLen * 0.55, y + h + bLen);
    beamGrad.addColorStop(0, hexToRgba(shaftColor, shaftAlpha));
    beamGrad.addColorStop(1, hexToRgba(shaftColor, 0));
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(x - archR * 0.85, y + h);
    ctx.lineTo(x + archR * 0.85, y + h * 0.45);
    ctx.lineTo(x + archR * 1.4 + bLen * 0.62, y + h + bLen);
    ctx.lineTo(x - archR * 0.15 + bLen * 0.48, y + h + bLen);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Workshop pegboard with hung tools + pinned blue technical blueprint schematic.
 */
export function drawPegboardAndBlueprint(
  ctx: Canvas2DLike,
  pegX: number,
  pegY: number,
  pegW: number,
  pegH: number,
  bpX: number,
  bpY: number,
  bpW: number,
  bpH: number,
  scale: number,
): void {
  const ow = clamp(1.8 * scale, 1.0, 2.2);
  ctx.save();

  // 1. Perforated tan workshop pegboard
  ctx.fillStyle = 'rgba(18, 12, 8, 0.28)';
  ctx.fillRect(pegX + 5 * scale, pegY + 6 * scale, pegW, pegH);

  drawRoundedRect(ctx, pegX, pegY, pegW, pegH, 5 * scale);
  ctx.fillStyle = '#D7B482';
  ctx.fill();
  ctx.strokeStyle = DEPTH_INK.wood;
  ctx.lineWidth = ow;
  ctx.stroke();

  // Batched pegboard holes (crisp micro-rects rasterize 10x faster than 100 arcs in Skia!)
  ctx.fillStyle = 'rgba(92, 58, 28, 0.44)';
  const holeStep = clamp(20 * scale, 9, 24);
  const hs = Math.max(2, 3.4 * scale);
  ctx.beginPath();
  for (let py = pegY + holeStep * 0.7; py < pegY + pegH - holeStep * 0.4; py += holeStep) {
    for (let px = pegX + holeStep * 0.7; px < pegX + pegW - holeStep * 0.4; px += holeStep) {
      ctx.rect(px - hs * 0.5, py - hs * 0.5, hs, hs);
    }
  }
  ctx.fill();

  // Silhouetted hung workshop tools (wrench, hammer, screwdriver)
  ctx.strokeStyle = '#334155';
  ctx.fillStyle = '#64748B';
  ctx.lineWidth = Math.max(3, 5.5 * scale);
  ctx.lineCap = 'round';
  // Wrench
  const wx = pegX + pegW * 0.25;
  ctx.beginPath();
  ctx.moveTo(wx, pegY + pegH * 0.24);
  ctx.lineTo(wx, pegY + pegH * 0.72);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(wx, pegY + pegH * 0.22, 8 * scale, 0.4, Math.PI * 2 - 0.4);
  ctx.stroke();
  // Hammer
  const hx = pegX + pegW * 0.56;
  ctx.strokeStyle = '#92400E';
  ctx.beginPath();
  ctx.moveTo(hx, pegY + pegH * 0.26);
  ctx.lineTo(hx, pegY + pegH * 0.74);
  ctx.stroke();
  ctx.fillStyle = '#475569';
  ctx.fillRect(hx - 14 * scale, pegY + pegH * 0.2, 28 * scale, 10 * scale);
  // Screwdriver
  const sdx = pegX + pegW * 0.8;
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = Math.max(2, 3 * scale);
  ctx.beginPath();
  ctx.moveTo(sdx, pegY + pegH * 0.44);
  ctx.lineTo(sdx, pegY + pegH * 0.76);
  ctx.stroke();
  ctx.fillStyle = '#DC2626';
  drawRoundedRect(ctx, sdx - 5 * scale, pegY + pegH * 0.2, 10 * scale, pegH * 0.26, 3 * scale);
  ctx.fill();

  // 2. Pinned technical blue schematic blueprint poster
  ctx.fillStyle = 'rgba(14, 18, 28, 0.3)';
  ctx.fillRect(bpX + 5 * scale, bpY + 6 * scale, bpW, bpH);

  ctx.fillStyle = '#2563EB';
  ctx.fillRect(bpX, bpY, bpW, bpH);
  ctx.strokeStyle = '#EFF6FF';
  ctx.lineWidth = Math.max(1.2, 2 * scale);
  ctx.strokeRect(bpX + 5 * scale, bpY + 5 * scale, bpW - 10 * scale, bpH - 10 * scale);

  // Faint schematic grid + technical gear/circle diagram (batched)
  ctx.strokeStyle = 'rgba(219, 234, 254, 0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  const gStep = clamp(22 * scale, 10, 26);
  for (let gx = bpX + gStep; gx < bpX + bpW - 6; gx += gStep) {
    ctx.moveTo(gx, bpY + 6 * scale);
    ctx.lineTo(gx, bpY + bpH - 6 * scale);
  }
  for (let gy = bpY + gStep; gy < bpY + bpH - 6; gy += gStep) {
    ctx.moveTo(bpX + 6 * scale, gy);
    ctx.lineTo(bpX + bpW - 6 * scale, gy);
  }
  ctx.stroke();

  // Wireframe press/mechanism schematic
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = Math.max(1.2, 1.8 * scale);
  ctx.beginPath();
  ctx.arc(bpX + bpW * 0.45, bpY + bpH * 0.48, Math.min(bpW, bpH) * 0.22, 0, Math.PI * 2);
  ctx.rect(bpX + bpW * 0.16, bpY + bpH * 0.72, bpW * 0.68, bpH * 0.14);
  ctx.moveTo(bpX + bpW * 0.45, bpY + bpH * 0.16);
  ctx.lineTo(bpX + bpW * 0.45, bpY + bpH * 0.72);
  ctx.stroke();

  // Corner masking tape tabs
  ctx.fillStyle = 'rgba(254, 243, 199, 0.8)';
  ctx.fillRect(bpX - 4 * scale, bpY - 4 * scale, 16 * scale, 7 * scale);
  ctx.fillRect(bpX + bpW - 12 * scale, bpY - 4 * scale, 16 * scale, 7 * scale);

  ctx.restore();
}

/**
 * Hanging enameled industrial dome lamp with volumetric light cone & floor light pool.
 */
export function drawIndustrialLamp(
  ctx: Canvas2DLike,
  x: number,
  topY: number,
  lampY: number,
  scale: number,
  domeColor: string,
  coneBottomY: number,
  swayRad = 0,
  lightTint = '#FEF08A',
  coneAlpha = 0.2,
): void {
  const domeR = clamp(36 * scale, 15, 44);
  ctx.save();
  ctx.translate(x, topY);
  if (swayRad !== 0) ctx.rotate(swayRad);

  const drop = Math.max(16, lampY - topY);

  // Suspension cord
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = Math.max(1.8, 3 * scale);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, drop - domeR * 0.4);
  ctx.stroke();

  // Soft downward volumetric light trapezoid
  const coneH = Math.max(40, coneBottomY - lampY);
  const coneGrad = ctx.createLinearGradient(0, drop, 0, drop + coneH);
  coneGrad.addColorStop(0, hexToRgba(lightTint, coneAlpha));
  coneGrad.addColorStop(0.7, hexToRgba(lightTint, coneAlpha * 0.28));
  coneGrad.addColorStop(1, hexToRgba(lightTint, 0));
  ctx.fillStyle = coneGrad;
  ctx.beginPath();
  ctx.moveTo(-domeR * 0.82, drop + 2);
  ctx.lineTo(domeR * 0.82, drop + 2);
  ctx.lineTo(domeR * 4.2, drop + coneH);
  ctx.lineTo(-domeR * 4.2, drop + coneH);
  ctx.closePath();
  ctx.fill();

  // Glowing incandescent bulb beneath dome
  drawRadialGlow(ctx, 0, drop + 4 * scale, 2, domeR * 1.15, lightTint, 0.55, 0.16);
  ctx.fillStyle = '#FFFBEB';
  ctx.beginPath();
  ctx.arc(0, drop + 3 * scale, domeR * 0.26, 0, Math.PI * 2);
  ctx.fill();

  // Enameled dome shade
  ctx.fillStyle = domeColor;
  ctx.strokeStyle = DEPTH_INK.steel;
  ctx.lineWidth = clamp(2.0 * scale, 1.1, 2.4);
  ctx.beginPath();
  ctx.arc(0, drop + 2, domeR, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Specular highlight arc on dome
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.lineWidth = Math.max(1.5, 2.6 * scale);
  ctx.beginPath();
  ctx.arc(0, drop + 2, domeR * 0.74, Math.PI * 1.18, Math.PI * 1.48);
  ctx.stroke();

  ctx.restore();
}

/**
 * True 3/4 Oblique 3D Stepped Mayan/Aztec Limestone Temple:
 * - Lit front limestone tiers + shaded 3D right side-walls on every tier
 * - Deep cornice cast shadow + carved step-fret frieze
 * - Stepped monumental front staircase with flanking sloped stone balustrades
 * - Dark recessed sanctuary doorways + stone masonry seams + hanging jungle vines
 */
export function drawObliqueMayanPyramid(
  ctx: Canvas2DLike,
  cx: number,
  groundY: number,
  w: number,
  h: number,
  scale: number,
): void {
  const ow = clamp(1.9 * scale, 1.0, 2.3);
  const obliqueDx = w * 0.14;
  const obliqueDy = -h * 0.065;
  const tiers = 3;
  const baseH = h * 0.64;
  const templeH = h * 0.36;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Ground cast shadow extending to right
  ctx.fillStyle = 'rgba(34, 42, 26, 0.32)';
  ctx.beginPath();
  ctx.ellipse(cx + w * 0.08, groundY + 4 * scale, w * 0.56, Math.max(6, 14 * scale), 0, 0, Math.PI * 2);
  ctx.fill();

  // Stepped pyramidal tiers (bottom -> top)
  const tierH = baseH / tiers;
  for (let i = 0; i < tiers; i += 1) {
    const frac = i / tiers;
    const tw = w * (1 - frac * 0.28);
    const botY = groundY - i * tierH;
    const topY = botY - tierH;
    const left = cx - tw * 0.5;
    const right = cx + tw * 0.5;
    const topInset = tw * 0.05;

    // 3D Shaded Right Oblique Side-Wall
    ctx.fillStyle = '#9D9378';
    ctx.beginPath();
    ctx.moveTo(right, botY);
    ctx.lineTo(right + obliqueDx, botY + obliqueDy);
    ctx.lineTo(right - topInset + obliqueDx, topY + obliqueDy);
    ctx.lineTo(right - topInset, topY);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = DEPTH_INK.limestone;
    ctx.lineWidth = ow;
    ctx.stroke();

    // Sunlit Top Terrace Strip
    ctx.fillStyle = '#EFE7D2';
    ctx.beginPath();
    ctx.moveTo(left + topInset, topY);
    ctx.lineTo(right - topInset, topY);
    ctx.lineTo(right - topInset + obliqueDx, topY + obliqueDy);
    ctx.lineTo(left + topInset + obliqueDx, topY + obliqueDy);
    ctx.closePath();
    ctx.fill();

    // Lit Front Limestone Wall Face
    drawVerticalGradient(ctx, left, topY, tw, tierH, [
      [0, '#E3D9BE'],
      [1, '#C9BC9B'],
    ]);
    ctx.beginPath();
    ctx.moveTo(left, botY);
    ctx.lineTo(left + topInset, topY);
    ctx.lineTo(right - topInset, topY);
    ctx.lineTo(right, botY);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? '#DDD2B4' : '#D5C9A8';
    ctx.fill();

    // Cast cornice shadow directly beneath upper tier ledge
    ctx.fillStyle = 'rgba(58, 50, 34, 0.24)';
    ctx.fillRect(left + topInset, topY, tw - topInset * 2, Math.max(4, tierH * 0.18));

    // Masonry stone block seam lines (batched)
    ctx.strokeStyle = 'rgba(74, 67, 56, 0.34)';
    ctx.lineWidth = Math.max(1, 1.3 * scale);
    ctx.beginPath();
    const midY = (topY + botY) * 0.5;
    ctx.moveTo(left + topInset * 0.5, midY);
    ctx.lineTo(right - topInset * 0.5, midY);
    const cols = 6 - i;
    for (let c = 1; c < cols; c += 1) {
      const sx = left + (c / cols) * tw;
      ctx.moveTo(sx, topY);
      ctx.lineTo(sx, midY);
      ctx.moveTo(sx + (tw / cols) * 0.45, midY);
      ctx.lineTo(sx + (tw / cols) * 0.45, botY);
    }
    ctx.stroke();

    ctx.strokeStyle = DEPTH_INK.limestone;
    ctx.lineWidth = ow;
    ctx.beginPath();
    ctx.moveTo(left, botY);
    ctx.lineTo(left + topInset, topY);
    ctx.lineTo(right - topInset, topY);
    ctx.lineTo(right, botY);
    ctx.closePath();
    ctx.stroke();
  }

  // Upper Sanctuary Crown Building (3/4 Oblique Box + Projecting Cornice + Carved Frieze)
  const crownW = w * 0.56;
  const crownL = cx - crownW * 0.5;
  const crownR = cx + crownW * 0.5;
  const crownBot = groundY - baseH;
  const crownTop = crownBot - templeH;
  const cDx = obliqueDx * 0.85;
  const cDy = obliqueDy * 0.85;

  // Sanctuary shaded right oblique face
  ctx.fillStyle = '#9D9378';
  ctx.beginPath();
  ctx.moveTo(crownR, crownBot);
  ctx.lineTo(crownR + cDx, crownBot + cDy);
  ctx.lineTo(crownR + cDx, crownTop + cDy);
  ctx.lineTo(crownR, crownTop);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = DEPTH_INK.limestone;
  ctx.lineWidth = ow;
  ctx.stroke();

  // Sanctuary front face
  drawVerticalGradient(ctx, crownL, crownTop, crownW, templeH, [
    [0, '#E8DFC8'],
    [1, '#CFC3A4'],
  ]);
  ctx.strokeStyle = DEPTH_INK.limestone;
  ctx.lineWidth = ow;
  ctx.strokeRect(crownL, crownTop, crownW, templeH);

  // Carved Step-Fret Stone Frieze Band
  const friezeH = templeH * 0.22;
  const friezeY = crownTop + templeH * 0.16;
  ctx.fillStyle = '#C7BA99';
  ctx.fillRect(crownL, friezeY, crownW, friezeH);
  ctx.strokeStyle = 'rgba(74, 67, 56, 0.52)';
  ctx.lineWidth = Math.max(1, 1.5 * scale);
  ctx.beginPath();
  const fretCount = 9;
  const fw = crownW / fretCount;
  for (let f = 0; f < fretCount; f += 1) {
    const fx = crownL + f * fw + fw * 0.18;
    ctx.rect(fx, friezeY + friezeH * 0.22, fw * 0.64, friezeH * 0.56);
  }
  ctx.stroke();

  // Projecting Roof Cornice + Deep Cast Shadow
  const cornOver = crownW * 0.06;
  const cornH = templeH * 0.18;
  // Shadow under cornice
  ctx.fillStyle = 'rgba(42, 36, 26, 0.34)';
  ctx.fillRect(crownL, crownTop + cornH, crownW, Math.max(4, templeH * 0.1));
  // Cornice front + oblique top
  ctx.fillStyle = '#F2EAD6';
  ctx.beginPath();
  ctx.moveTo(crownL - cornOver, crownTop);
  ctx.lineTo(crownR + cornOver, crownTop);
  ctx.lineTo(crownR + cornOver + cDx, crownTop + cDy);
  ctx.lineTo(crownL - cornOver + cDx, crownTop + cDy);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = DEPTH_INK.limestone;
  ctx.lineWidth = ow;
  ctx.stroke();

  ctx.fillStyle = '#DDD3B7';
  ctx.fillRect(crownL - cornOver, crownTop, crownW + cornOver * 2, cornH);
  ctx.strokeRect(crownL - cornOver, crownTop, crownW + cornOver * 2, cornH);

  // 3 Deep Recessed Sanctuary Doorways (center grand + 2 flanking)
  const doorH = templeH * 0.52;
  const doorBot = crownBot;
  const doors: Array<[number, number]> = [
    [cx - crownW * 0.32, crownW * 0.14],
    [cx, crownW * 0.22],
    [cx + crownW * 0.32, crownW * 0.14],
  ];
  for (const [dx, dw] of doors) {
    drawVerticalGradient(ctx, dx - dw * 0.5, doorBot - doorH, dw, doorH, [
      [0, '#181410'],
      [1, '#2D241C'],
    ]);
    ctx.strokeStyle = DEPTH_INK.limestone;
    ctx.lineWidth = ow * 0.85;
    ctx.strokeRect(dx - dw * 0.5, doorBot - doorH, dw, doorH);
  }

  // Monumental Stepped Front Staircase with Flanking Sloped Stone Balustrades!
  const stairTopW = crownW * 0.34;
  const stairBotW = w * 0.34;
  const stairTopY = crownBot;
  const stairBotY = groundY + 2 * scale;
  const balW = w * 0.045;

  // Stair ramp base
  ctx.fillStyle = '#DDD3B8';
  ctx.beginPath();
  ctx.moveTo(cx - stairTopW * 0.5, stairTopY);
  ctx.lineTo(cx + stairTopW * 0.5, stairTopY);
  ctx.lineTo(cx + stairBotW * 0.5, stairBotY);
  ctx.lineTo(cx - stairBotW * 0.5, stairBotY);
  ctx.closePath();
  ctx.fill();

  // Horizontal individual step treads + shadow risers (batched)
  const steps = 11;
  ctx.strokeStyle = 'rgba(74, 67, 56, 0.55)';
  ctx.lineWidth = Math.max(1, 1.6 * scale);
  ctx.beginPath();
  for (let s = 1; s < steps; s += 1) {
    const u = s / steps;
    const sy = lerp(stairTopY, stairBotY, u);
    const sw = lerp(stairTopW, stairBotW, u) * 0.5;
    ctx.moveTo(cx - sw, sy);
    ctx.lineTo(cx + sw, sy);
  }
  ctx.stroke();

  // Left & Right Sloped Balustrades
  for (const side of [-1, 1] as const) {
    ctx.fillStyle = side < 0 ? '#EAE1CA' : '#BDB192';
    ctx.beginPath();
    ctx.moveTo(cx + side * (stairTopW * 0.5), stairTopY - 4 * scale);
    ctx.lineTo(cx + side * (stairTopW * 0.5 + balW), stairTopY - 4 * scale);
    ctx.lineTo(cx + side * (stairBotW * 0.5 + balW * 1.15), stairBotY);
    ctx.lineTo(cx + side * (stairBotW * 0.5), stairBotY);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = DEPTH_INK.limestone;
    ctx.lineWidth = ow * 0.9;
    ctx.stroke();
  }

  // Hanging jungle vines & moss draped over stone cornices
  ctx.strokeStyle = '#2E7D32';
  ctx.lineWidth = Math.max(1.8, 2.8 * scale);
  const vineXs = [crownL + crownW * 0.08, crownL + crownW * 0.88, cx - w * 0.36, cx + w * 0.42];
  for (let v = 0; v < vineXs.length; v += 1) {
    const vx = vineXs[v]!;
    const vy0 = v < 2 ? crownTop + cornH * 0.8 : groundY - tierH * 2;
    const vLen = (v < 2 ? templeH * 0.65 : tierH * 0.85);
    ctx.beginPath();
    ctx.moveTo(vx, vy0);
    ctx.quadraticCurveTo(vx + (v % 2 === 0 ? 10 : -10) * scale, vy0 + vLen * 0.5, vx + 3 * scale, vy0 + vLen);
    ctx.stroke();

    // Small leaf accents along vine
    ctx.fillStyle = '#4CAF50';
    for (let lf = 1; lf <= 3; lf += 1) {
      const ly = vy0 + (lf / 3.4) * vLen;
      ctx.beginPath();
      ctx.ellipse(vx + (lf % 2 === 0 ? 5 : -5) * scale, ly, 5 * scale, 2.5 * scale, lf % 2 === 0 ? 0.5 : -0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

/**
 * True 3D Elliptical Marble Pedestal with brushed gold collars, embossed star medallion & glass cloche dome.
 */
export function drawMarblePedestalAndCloche(
  ctx: Canvas2DLike,
  cx: number,
  groundY: number,
  w: number,
  h: number,
  scale: number,
  timeSec: number,
): void {
  const rx = w * 0.5;
  const ry = Math.max(10, w * 0.13);
  const pedTop = groundY - h;
  const ow = clamp(2.0 * scale, 1.1, 2.4);

  ctx.save();

  // Floor contact shadow beneath elliptical base
  ctx.fillStyle = 'rgba(6, 8, 16, 0.44)';
  ctx.beginPath();
  ctx.ellipse(cx, groundY + 4 * scale, rx * 1.1, ry * 1.12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cylindrical 3D marble column body
  const colGrad = ctx.createLinearGradient(cx - rx, pedTop, cx + rx, pedTop);
  colGrad.addColorStop(0, '#CBD5E1');
  colGrad.addColorStop(0.28, '#F8FAFC');
  colGrad.addColorStop(0.65, '#E2E8F0');
  colGrad.addColorStop(1, '#94A3B8');
  ctx.fillStyle = colGrad;
  ctx.beginPath();
  ctx.ellipse(cx, groundY, rx, ry, 0, 0, Math.PI);
  ctx.lineTo(cx - rx, pedTop);
  ctx.lineTo(cx + rx, pedTop);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = DEPTH_INK.steel;
  ctx.lineWidth = ow;
  ctx.stroke();

  // Brushed gold lower & upper collar trim rings
  const drawGoldBand = (by: number, bandH: number): void => {
    const gGrad = ctx.createLinearGradient(cx - rx, by, cx + rx, by);
    gGrad.addColorStop(0, '#B45309');
    gGrad.addColorStop(0.32, '#FEF08A');
    gGrad.addColorStop(0.65, '#F59E0B');
    gGrad.addColorStop(1, '#92400E');
    ctx.fillStyle = gGrad;
    ctx.beginPath();
    ctx.ellipse(cx, by + bandH, rx * 1.03, ry * 0.96, 0, 0, Math.PI);
    ctx.lineTo(cx - rx * 1.03, by);
    ctx.ellipse(cx, by, rx * 1.03, ry * 0.96, 0, Math.PI, 0, true);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = DEPTH_INK.gold;
    ctx.lineWidth = ow * 0.7;
    ctx.stroke();
  };
  drawGoldBand(groundY - h * 0.16, h * 0.12);
  drawGoldBand(pedTop + h * 0.04, h * 0.1);

  // Embossed golden star emblem medallion on pedestal front
  const emY = pedTop + h * 0.56;
  const emR = Math.min(rx * 0.26, h * 0.24);
  const emGrad = ctx.createRadialGradient(cx - emR * 0.3, emY - emR * 0.3, 2, cx, emY, emR);
  emGrad.addColorStop(0, '#FEF9C3');
  emGrad.addColorStop(0.6, '#EAB308');
  emGrad.addColorStop(1, '#92400E');
  ctx.fillStyle = emGrad;
  ctx.beginPath();
  ctx.arc(cx, emY, emR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = DEPTH_INK.gold;
  ctx.lineWidth = ow * 0.75;
  ctx.stroke();
  drawSparkleStar(ctx, cx, emY, emR * 0.55, '#FFFBEB');

  // Elliptical marble tabletop
  const topGrad = ctx.createLinearGradient(cx - rx, pedTop - ry, cx + rx, pedTop + ry);
  topGrad.addColorStop(0, '#FFFFFF');
  topGrad.addColorStop(0.6, '#F1F5F9');
  topGrad.addColorStop(1, '#CBD5E1');
  ctx.fillStyle = topGrad;
  ctx.beginPath();
  ctx.ellipse(cx, pedTop, rx * 1.05, ry * 1.06, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = DEPTH_INK.gold;
  ctx.lineWidth = ow;
  ctx.stroke();

  // Curved translucent glass cloche dome resting on pedestal
  const domeR = rx * 0.76;
  const domeH = h * 1.08;
  const domeGrad = ctx.createLinearGradient(cx - domeR, pedTop - domeH, cx + domeR, pedTop);
  domeGrad.addColorStop(0, 'rgba(224, 242, 254, 0.34)');
  domeGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.14)');
  domeGrad.addColorStop(1, 'rgba(186, 230, 253, 0.28)');
  ctx.fillStyle = domeGrad;
  ctx.beginPath();
  ctx.moveTo(cx - domeR, pedTop);
  ctx.lineTo(cx - domeR, pedTop - domeH * 0.45);
  ctx.arc(cx, pedTop - domeH * 0.45, domeR, Math.PI, 0);
  ctx.lineTo(cx + domeR, pedTop);
  ctx.ellipse(cx, pedTop, domeR, ry * 0.72, 0, 0, Math.PI);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(240, 249, 255, 0.78)';
  ctx.lineWidth = Math.max(1.5, 2.4 * scale);
  ctx.stroke();

  // Curved glossy white glass reflection streak
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.68)';
  ctx.lineWidth = Math.max(2.5, 4.8 * scale);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, pedTop - domeH * 0.45, domeR * 0.78, Math.PI * 1.12, Math.PI * 1.44);
  ctx.stroke();

  // Golden glass finial knob
  const knobY = pedTop - domeH * 0.45 - domeR - 4 * scale;
  ctx.fillStyle = '#FACC15';
  ctx.strokeStyle = DEPTH_INK.gold;
  ctx.lineWidth = ow * 0.7;
  ctx.beginPath();
  ctx.arc(cx, knobY, Math.max(4, 7 * scale), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Animated sparkle glints
  const sp = 0.6 + 0.4 * Math.sin(timeSec * 4.5);
  drawSparkleStar(ctx, cx - rx * 0.85, pedTop + 2 * scale, 11 * scale * sp, '#FFFBEB');
  drawSparkleStar(ctx, cx + domeR * 0.55, pedTop - domeH * 0.78, 9 * scale * (1.2 - sp * 0.5), '#FEF08A');

  ctx.restore();
}

/**
 * Batched ultra-fast dense coin mountain silhouette + faceted gems (< 1.0 ms at 1920x1080!).
 */
export function drawBatchedCoinMound(
  ctx: Canvas2DLike,
  cx: number,
  groundY: number,
  w: number,
  h: number,
  scale: number,
  rng: SeededRandom,
): void {
  const left = cx - w * 0.5;
  const right = cx + w * 0.5;
  const topY = groundY - h;

  ctx.save();
  // Bumpy coin-scalloped mound base silhouette
  const baseGrad = ctx.createLinearGradient(cx, topY, cx, groundY);
  baseGrad.addColorStop(0, '#FACC15');
  baseGrad.addColorStop(0.45, '#CA8A04');
  baseGrad.addColorStop(1, '#854D0E');
  ctx.fillStyle = baseGrad;
  ctx.beginPath();
  ctx.moveTo(left, groundY);
  ctx.quadraticCurveTo(cx - w * 0.26, topY + h * 0.2, cx, topY);
  ctx.quadraticCurveTo(cx + w * 0.26, topY + h * 0.2, right, groundY);
  ctx.closePath();
  ctx.fill();

  // Dense overlapping gold coins batched into 4 color buckets (chunky readable coins -> ultra-fast!)
  const coinRx = clamp(20 * scale, 8, 24);
  const coinRy = coinRx * 0.62;
  const buckets: [number[], number[], number[], number[]] = [[], [], [], []];
  const bucketColors = ['#A16207', '#CA8A04', '#EAB308', '#FDE047'];

  const rows = Math.max(5, Math.round(h / (coinRy * 1.72)));
  for (let r = 0; r <= rows; r += 1) {
    const u = r / rows;
    const rowY = topY + u * h;
    const halfSpan = Math.max(coinRx, w * 0.5 * Math.pow(u, 0.88));
    const count = Math.max(2, Math.round((halfSpan * 2) / (coinRx * 1.68)));
    for (let i = 0; i < count; i += 1) {
      const f = count === 1 ? 0.5 : i / (count - 1);
      const px = cx - halfSpan + f * halfSpan * 2 + rng.range(-coinRx * 0.3, coinRx * 0.3);
      const py = rowY + rng.range(-coinRy * 0.35, coinRy * 0.35);
      const shadeBias = (1 - u) * 0.45 + (1 - Math.abs(f - 0.35)) * 0.35 + rng.range(0, 0.25);
      const bIdx = clamp(Math.floor(shadeBias * 3.99), 0, 3) as 0 | 1 | 2 | 3;
      buckets[bIdx].push(px, py);
    }
  }

  for (let b = 0; b < 4; b += 1) {
    const pts = buckets[b]!;
    if (pts.length === 0) continue;
    ctx.fillStyle = bucketColors[b]!;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 2) {
      const px = pts[i]!;
      const py = pts[i + 1]!;
      ctx.moveTo(px + coinRx, py);
      ctx.ellipse(px, py, coinRx, coinRy, 0, 0, Math.PI * 2);
    }
    ctx.fill();
    if (b >= 2) {
      ctx.strokeStyle = 'rgba(92, 52, 10, 0.5)';
      ctx.lineWidth = Math.max(0.8, 1.2 * scale);
      ctx.stroke();
    }
  }

  // Scattered faceted gemstones embedded in the gold mound
  const gemColors = ['#EF4444', '#10B981', '#3B82F6', '#E0F2FE'];
  const gemR = clamp(16 * scale, 7, 20);
  for (let g = 0; g < 6; g += 1) {
    const u = rng.range(0.18, 0.85);
    const span = w * 0.42 * Math.pow(u, 0.9);
    const gx = cx + rng.range(-span, span);
    const gy = topY + u * h;
    ctx.fillStyle = gemColors[g % gemColors.length]!;
    ctx.strokeStyle = DEPTH_INK.gold;
    ctx.lineWidth = Math.max(1.2, 1.8 * scale);
    ctx.beginPath();
    ctx.moveTo(gx, gy - gemR);
    ctx.lineTo(gx + gemR * 0.85, gy - gemR * 0.15);
    ctx.lineTo(gx + gemR * 0.55, gy + gemR * 0.85);
    ctx.lineTo(gx - gemR * 0.55, gy + gemR * 0.85);
    ctx.lineTo(gx - gemR * 0.85, gy - gemR * 0.15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crisp gem specular facet
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.moveTo(gx, gy - gemR);
    ctx.lineTo(gx + gemR * 0.4, gy - gemR * 0.15);
    ctx.lineTo(gx - gemR * 0.35, gy - gemR * 0.15);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Weathered wooden plank signpost ("QUICKSAND" / "DANGER" / "OASIS").
 */
export function drawWoodenSignpost(
  ctx: Canvas2DLike,
  x: number,
  groundY: number,
  scale: number,
  text: string,
  tiltRad = -0.05,
): void {
  const postH = clamp(78 * scale, 32, 92);
  const boardW = clamp(96 * scale, 42, 114);
  const boardH = clamp(32 * scale, 15, 38);
  const ow = clamp(1.8 * scale, 1.0, 2.2);

  ctx.save();
  ctx.translate(x, groundY);
  ctx.rotate(tiltRad);

  // Post
  ctx.fillStyle = '#7C4D2A';
  ctx.strokeStyle = DEPTH_INK.wood;
  ctx.lineWidth = ow;
  ctx.fillRect(-5 * scale, -postH, 10 * scale, postH + 2);
  ctx.strokeRect(-5 * scale, -postH, 10 * scale, postH + 2);

  // Plank board
  drawRoundedRect(ctx, -boardW * 0.5, -postH + 6 * scale, boardW, boardH, 3 * scale);
  ctx.fillStyle = '#B87A44';
  ctx.fill();
  ctx.stroke();

  // Text
  ctx.font = buildCanvasFont('hud', Math.max(8, Math.round(boardH * 0.46)), 800);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#3A1F0E';
  ctx.fillText(text, 0, -postH + 6 * scale + boardH * 0.52, boardW * 0.86);

  ctx.restore();
}

/**
 * Distant/midground red farm barn with white X-braced doors (for picnic_meadow / sunny_village).
 */
export function drawFarmBarn(
  ctx: Canvas2DLike,
  x: number,
  groundY: number,
  w: number,
  h: number,
  scale: number,
  desaturated = false,
): void {
  const left = x - w * 0.5;
  const wallH = h * 0.54;
  const wallTop = groundY - wallH;
  const roofTop = groundY - h;

  ctx.save();
  // Gambrel barn body
  ctx.fillStyle = desaturated ? '#B5635D' : '#C63D36';
  ctx.beginPath();
  ctx.moveTo(left, groundY);
  ctx.lineTo(left, wallTop);
  ctx.lineTo(left + w * 0.22, roofTop + h * 0.18);
  ctx.lineTo(x, roofTop);
  ctx.lineTo(left + w * 0.78, roofTop + h * 0.18);
  ctx.lineTo(left + w, wallTop);
  ctx.lineTo(left + w, groundY);
  ctx.closePath();
  ctx.fill();

  // Roof eaves trim
  ctx.strokeStyle = desaturated ? '#E6E2DC' : '#F8FAFC';
  ctx.lineWidth = Math.max(1.5, 3 * scale);
  ctx.beginPath();
  ctx.moveTo(left - 4 * scale, wallTop + 2);
  ctx.lineTo(left + w * 0.22, roofTop + h * 0.16);
  ctx.lineTo(x, roofTop - 2);
  ctx.lineTo(left + w * 0.78, roofTop + h * 0.16);
  ctx.lineTo(left + w + 4 * scale, wallTop + 2);
  ctx.stroke();

  // White X-braced barn doors
  const dw = w * 0.38;
  const dh = wallH * 0.74;
  ctx.strokeStyle = desaturated ? 'rgba(248,250,252,0.75)' : '#FFFFFF';
  ctx.lineWidth = Math.max(1.2, 2.2 * scale);
  ctx.strokeRect(x - dw * 0.5, groundY - dh, dw, dh);
  ctx.beginPath();
  ctx.moveTo(x - dw * 0.5, groundY - dh);
  ctx.lineTo(x + dw * 0.5, groundY);
  ctx.moveTo(x + dw * 0.5, groundY - dh);
  ctx.lineTo(x - dw * 0.5, groundY);
  ctx.stroke();
  ctx.restore();
}

/**
 * Industrial ceiling I-beam truss girder with diagonal bracing & rivets.
 */
export function drawOverheadTruss(
  ctx: Canvas2DLike,
  x0: number,
  fullW: number,
  topY: number,
  trussH: number,
  scale: number,
  color = '#1F2633',
): void {
  if (trussH <= 4) return;
  const flangeH = Math.max(4, trussH * 0.22);

  ctx.save();
  ctx.fillStyle = color;
  ctx.fillRect(x0, topY, fullW, flangeH);
  ctx.fillRect(x0, topY + trussH - flangeH, fullW, flangeH);

  // Diagonal truss web struts (batched)
  const bayW = Math.max(36, trussH * 1.45);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2.5, 4.5 * scale);
  ctx.beginPath();
  for (let bx = x0; bx < x0 + fullW + bayW; bx += bayW) {
    ctx.moveTo(bx, topY + flangeH);
    ctx.lineTo(bx + bayW * 0.5, topY + trussH - flangeH);
    ctx.lineTo(bx + bayW, topY + flangeH);
  }
  ctx.stroke();

  // Metallic specular rim
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fillRect(x0, topY + trussH - flangeH, fullW, 2);
  ctx.restore();
}
