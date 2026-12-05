import { createSeededRandom, hashSeed } from '../prng';
import type {
  Canvas2DLike,
  SceneryRenderOptions,
  SceneryTheme,
} from '../types';
import { clamp, hexToRgba } from '../utils/draw';
import {
  computeStageMetrics,
  DEPTH_INK,
  drawRadialGlow,
  type StageMetrics,
  wrapMod,
} from './paletteAndDepth';

export interface ContactShadowOptions {
  lightDirX?: number; // -1 (light on left -> shadow right) .. +1 (light on right -> shadow left)
  tintHex?: string;   // Subtle biome-matched ambient shadow tint (e.g. '#102040' ice/night, '#3D1E0A' desert)
  groundScaleY?: number;
}

/**
 * Upgraded Grounded Contact Shadow:
 * 100% backward-compatible with `(ctx, x, floorY, radius, altitude?)`,
 * adding optional directional light offset & biome-matched ambient shadow tint.
 */
export function drawContactShadow(
  ctx: Canvas2DLike,
  x: number,
  floorY: number,
  radius: number,
  altitude = 0,
  opts?: ContactShadowOptions,
): void {
  if (!Number.isFinite(radius) || radius <= 0) return;
  const safeAlt = Number.isFinite(altitude) ? Math.max(0, altitude) : 0;
  const heightFactor = clamp(1 - safeAlt / Math.max(120, radius * 5), 0.2, 1);
  const lightDirX = clamp(opts?.lightDirX ?? 0, -1, 1);
  const tint = opts?.tintHex ?? '#060910';
  const yScale = clamp(opts?.groundScaleY ?? 1, 0.5, 1.6);
  const shiftX = -lightDirX * (radius * 0.14 + safeAlt * 0.16);

  ctx.save();
  // Soft directional ambient penumbra
  ctx.fillStyle = hexToRgba(tint, 0.2 * heightFactor);
  ctx.beginPath();
  ctx.ellipse(
    x + shiftX,
    floorY + 3,
    radius * (1.12 + Math.abs(lightDirX) * 0.1) * heightFactor,
    Math.max(4, radius * 0.24 * heightFactor * yScale),
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();

  // Crisp grounded core occlusion directly beneath feet/base
  ctx.fillStyle = hexToRgba(tint, 0.4 * heightFactor);
  ctx.beginPath();
  ctx.ellipse(
    x + shiftX * 0.35,
    floorY + 2,
    radius * 0.72 * heightFactor,
    Math.max(2.5, radius * 0.13 * heightFactor * yScale),
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.restore();
}

export interface FloorReflectionOptions {
  altitude?: number;
  timeSec?: number;
  alpha?: number;
  ripples?: boolean;
  shape?: 'circle' | 'rounded_box';
}

/**
 * Crisp vertical-gradient masked specular floor mirror reflection + optional ripple scanlines
 * for glossy/wet themes (deep_space_glass, neon_cyber_city, antarctica_ice, rainy_suburb, laser_lab).
 */
export function drawFloorReflection(
  ctx: Canvas2DLike,
  x: number,
  floorY: number,
  radius: number,
  colorHex: string,
  opts: FloorReflectionOptions = {},
): void {
  if (!Number.isFinite(radius) || radius <= 1) return;
  const altitude = Math.max(0, opts.altitude ?? 0);
  const fade = clamp(1 - altitude / Math.max(160, radius * 4.2), 0.08, 1);
  const baseAlpha = clamp(opts.alpha ?? 0.42, 0.02, 0.85) * fade;
  const reflH = radius * 1.48;
  const reflY = floorY + altitude * 0.45 + 2;
  const t = opts.timeSec ?? 0;

  ctx.save();
  // Clip strictly below floorY so reflection never leaks into the wall/sky
  ctx.beginPath();
  ctx.rect(x - radius * 1.5, floorY, radius * 3, reflH + altitude + 24);
  ctx.clip();

  // Vertically-squashed gradient-masked mirrored silhouette
  const reflGrad = ctx.createLinearGradient(x, floorY, x, reflY + reflH);
  reflGrad.addColorStop(0, hexToRgba(colorHex, baseAlpha));
  reflGrad.addColorStop(0.55, hexToRgba(colorHex, baseAlpha * 0.38));
  reflGrad.addColorStop(1, hexToRgba(colorHex, 0));

  ctx.fillStyle = reflGrad;
  ctx.beginPath();
  if (opts.shape === 'rounded_box') {
    ctx.rect(x - radius * 0.88, reflY, radius * 1.76, reflH * 0.88);
  } else {
    ctx.ellipse(x, reflY + reflH * 0.46, radius * 0.96, reflH * 0.48, 0, 0, Math.PI * 2);
  }
  ctx.fill();

  // Crisp bright inner core reflection near contact line
  const coreGrad = ctx.createLinearGradient(x, floorY, x, floorY + radius * 0.55);
  coreGrad.addColorStop(0, hexToRgba('#FFFFFF', baseAlpha * 0.52));
  coreGrad.addColorStop(1, hexToRgba('#FFFFFF', 0));
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.ellipse(x, reflY + radius * 0.16, radius * 0.62, Math.max(3, radius * 0.18), 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle shimmering horizontal ripple scanlines across reflection
  if (opts.ripples !== false) {
    ctx.strokeStyle = hexToRgba('#FFFFFF', baseAlpha * 0.36);
    ctx.lineWidth = Math.max(1, radius * 0.025);
    ctx.beginPath();
    for (let i = 1; i <= 4; i += 1) {
      const sy = reflY + (i / 5) * reflH * 0.78;
      const sway = Math.sin(t * 3.6 + i * 1.4) * radius * 0.12;
      const halfW = radius * (0.76 - i * 0.13);
      ctx.moveTo(x - halfW + sway, sy);
      ctx.lineTo(x + halfW + sway, sy);
    }
    ctx.stroke();
  }

  ctx.restore();
}

export function drawVolumetricBeam(
  ctx: Canvas2DLike,
  topX: number,
  topY: number,
  topW: number,
  botX: number,
  botY: number,
  botW: number,
  colorHex: string,
  alpha: number,
): void {
  if (alpha <= 0.002) return;
  const grad = ctx.createLinearGradient(topX, topY, botX, botY);
  grad.addColorStop(0, hexToRgba(colorHex, alpha));
  grad.addColorStop(0.65, hexToRgba(colorHex, alpha * 0.35));
  grad.addColorStop(1, hexToRgba(colorHex, 0));

  ctx.save();
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(topX - topW * 0.5, topY);
  ctx.lineTo(topX + topW * 0.5, topY);
  ctx.lineTo(botX + botW * 0.5, botY);
  ctx.lineTo(botX - botW * 0.5, botY);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawAtmosphericVignette(
  ctx: Canvas2DLike,
  m: StageMetrics,
  colorHex: string,
  edgeAlpha: number,
): void {
  if (edgeAlpha <= 0.002) return;
  const bandX = Math.max(24, m.fullW * 0.14);
  const bandY = Math.max(20, m.fullH * 0.15);
  const aEdge = clamp(edgeAlpha * 0.82, 0, 0.85);

  ctx.save();
  // Top & Bottom edge bands
  const topG = ctx.createLinearGradient(0, m.y0, 0, m.y0 + bandY);
  topG.addColorStop(0, hexToRgba(colorHex, aEdge));
  topG.addColorStop(1, hexToRgba(colorHex, 0));
  ctx.fillStyle = topG;
  ctx.fillRect(m.x0, m.y0, m.fullW, bandY);

  const botG = ctx.createLinearGradient(0, m.y1, 0, m.y1 - bandY);
  botG.addColorStop(0, hexToRgba(colorHex, aEdge * 0.92));
  botG.addColorStop(1, hexToRgba(colorHex, 0));
  ctx.fillStyle = botG;
  ctx.fillRect(m.x0, m.y1 - bandY, m.fullW, bandY);

  // Left & Right edge bands
  const leftG = ctx.createLinearGradient(m.x0, 0, m.x0 + bandX, 0);
  leftG.addColorStop(0, hexToRgba(colorHex, aEdge * 0.85));
  leftG.addColorStop(1, hexToRgba(colorHex, 0));
  ctx.fillStyle = leftG;
  ctx.fillRect(m.x0, m.y0, bandX, m.fullH);

  const rightG = ctx.createLinearGradient(m.x1, 0, m.x1 - bandX, 0);
  rightG.addColorStop(0, hexToRgba(colorHex, aEdge * 0.85));
  rightG.addColorStop(1, hexToRgba(colorHex, 0));
  ctx.fillStyle = rightG;
  ctx.fillRect(m.x1 - bandX, m.y0, bandX, m.fullH);
  ctx.restore();
}

export function drawSunBloom(
  ctx: Canvas2DLike,
  x: number,
  y: number,
  radius: number,
  innerHex: string,
  outerHex: string,
  alpha: number,
): void {
  if (radius <= 2 || alpha <= 0.002) return;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const grad = ctx.createRadialGradient(x, y, radius * 0.05, x, y, radius);
  grad.addColorStop(0, hexToRgba(innerHex, alpha));
  grad.addColorStop(0.45, hexToRgba(outerHex, alpha * 0.36));
  grad.addColorStop(1, hexToRgba(outerHex, 0));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCornerGrassSilhouette(
  ctx: Canvas2DLike,
  m: StageMetrics,
  color: string,
  accentColor: string,
  swaySpeed = 1.6,
): void {
  const { x0, x1, y1, scale, t, camX } = m;
  const parallax = wrapMod(camX * 1.25, 160) * 0.14;
  const cornerW = Math.min(m.w * 0.15, 220 * scale);
  const bladeH = clamp(66 * scale, 24, 82);

  ctx.save();
  ctx.fillStyle = color;
  for (const side of [-1, 1] as const) {
    const baseEdge = side < 0 ? x0 - parallax : x1 - parallax;
    ctx.beginPath();
    ctx.moveTo(side < 0 ? x0 : x1, y1 + 4);
    for (let i = 0; i < 6; i += 1) {
      const f = i / 5;
      const bx = side < 0 ? baseEdge + f * cornerW : baseEdge - f * cornerW;
      const h = bladeH * (1 - f * 0.56);
      const sway = Math.sin(t * swaySpeed + i * 1.1 + side) * 6 * scale;
      ctx.lineTo(bx - side * 8 * scale, y1 + 2);
      ctx.quadraticCurveTo(bx + sway * 0.5, y1 - h * 0.55, bx + sway + side * 12 * scale, y1 - h);
      ctx.quadraticCurveTo(bx + sway * 0.6 + side * 16 * scale, y1 - h * 0.42, bx + side * 18 * scale, y1 + 2);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Subtle rim highlight on corner blades
  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.ellipse(x0 + cornerW * 0.24, y1 - bladeH * 0.15, cornerW * 0.32, bladeH * 0.22, -0.25, 0, Math.PI * 2);
  ctx.ellipse(x1 - cornerW * 0.24, y1 - bladeH * 0.15, cornerW * 0.32, bladeH * 0.22, 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawIndustrialCornerFraming(
  ctx: Canvas2DLike,
  m: StageMetrics,
  beamColor: string,
  dustTint: string,
): void {
  const { x0, x1, y0, fullW, scale, t } = m;
  const cornerL = Math.min(m.w * 0.14, 210 * scale);
  const cornerH = Math.min(m.h * 0.09, 84 * scale);

  ctx.save();
  // Upper-left & upper-right angled steel gusset brackets (framing without blocking HUD/stage!)
  ctx.fillStyle = beamColor;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x0 + cornerL, y0);
  ctx.lineTo(x0, y0 + cornerH);
  ctx.closePath();
  ctx.moveTo(x1, y0);
  ctx.lineTo(x1 - cornerL, y0);
  ctx.lineTo(x1, y0 + cornerH);
  ctx.closePath();
  ctx.fill();

  // Overhead draped hanging industrial cable silhouette near top-left edge
  ctx.strokeStyle = 'rgba(12, 16, 24, 0.65)';
  ctx.lineWidth = Math.max(2, 3.5 * scale);
  ctx.beginPath();
  ctx.moveTo(x0, y0 + cornerH * 0.45);
  ctx.quadraticCurveTo(x0 + cornerL * 0.62, y0 + cornerH * 1.15, x0 + cornerL * 1.18, y0);
  ctx.stroke();

  // Gentle floating volumetric dust motes (batched)
  const rng = createSeededRandom(hashSeed(913, 'fg_dust'));
  ctx.fillStyle = hexToRgba(dustTint, 0.32);
  ctx.beginPath();
  for (let i = 0; i < 14; i += 1) {
    const dx = x0 + wrapMod(rng.range(0, fullW) + Math.sin(t * 0.6 + i) * 18 * scale, fullW);
    const dy = y0 + wrapMod(rng.range(0, m.fullH * 0.82) - t * rng.range(6, 14), m.fullH * 0.82);
    const dr = rng.range(1.4, 3.2) * scale;
    ctx.moveTo(dx + dr, dy);
    ctx.arc(dx, dy, dr, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.restore();
}

/**
 * Dedicated Foreground Depth & Grading Pass:
 * Called AFTER characters/props/particles and BEFORE HUD.
 * Adds 1.25x parallax corner framing, prison bars (for prison_cell), volumetric dust/embers,
 * horizontal lens-flare glints, and tasteful edge vignetting — always leaving >= 82% central stage unobstructed!
 */
export function drawSceneryForeground(
  ctx: Canvas2DLike,
  w: number,
  h: number,
  theme: SceneryTheme,
  opts: SceneryRenderOptions,
): void {
  const floorY = h * clamp(opts.floorYRatio ?? 0.78, 0.25, 0.94);
  const m = computeStageMetrics(w, h, floorY, opts);
  const { x0, x1, y0, y1, fullW, fullH, scale, t } = m;
  const accent = opts.accentColor ?? '#38BDF8';

  ctx.save();

  // 1. Dedicated Interior / Story Variants foreground framing first
  if (opts.variant === 'prison_cell') {
    // Heavy foreground iron prison cell bars framing outer left & right edges (center 74%+ clear!)
    const barW = clamp(14 * scale, 6, 18);
    const leftBars = [m.w * 0.045, m.w * 0.115];
    const rightBars = [m.w * 0.885, m.w * 0.955];
    for (const bx of [...leftBars, ...rightBars]) {
      const grad = ctx.createLinearGradient(bx - barW * 0.5, 0, bx + barW * 0.5, 0);
      grad.addColorStop(0, '#0F172A');
      grad.addColorStop(0.35, '#475569');
      grad.addColorStop(0.65, '#1E293B');
      grad.addColorStop(1, '#090D16');
      ctx.fillStyle = grad;
      ctx.fillRect(bx - barW * 0.5, y0, barW, fullH);
      ctx.strokeStyle = DEPTH_INK.foregroundProp;
      ctx.lineWidth = Math.max(1.2, 2 * scale);
      ctx.strokeRect(bx - barW * 0.5, y0, barW, fullH);
    }
    // Top & bottom iron cross-bars along extreme edges
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(x0, y0, fullW, Math.max(10, 14 * scale));
    ctx.fillRect(x0, y1 - Math.max(10, 14 * scale), fullW, Math.max(10, 14 * scale));
    drawAtmosphericVignette(ctx, m, '#070B14', 0.42);
    ctx.restore();
    return;
  }

  if (opts.variant === 'brick_workshop') {
    drawIndustrialCornerFraming(ctx, m, '#231D1B', '#FDE68A');
    drawAtmosphericVignette(ctx, m, '#1A0F0A', 0.24);
    ctx.restore();
    return;
  }

  if (opts.variant === 'cozy_living_room') {
    // Warm cozy edge vignette + soft top-center pendant rim wash
    drawSunBloom(ctx, m.w * 0.5, m.h * 0.14, m.w * 0.34, '#FEF08A', '#F59E0B', 0.14);
    drawAtmosphericVignette(ctx, m, '#1D120A', 0.28);
    ctx.restore();
    return;
  }

  if (opts.variant === 'rainy_suburb') {
    drawCornerGrassSilhouette(ctx, m, '#0E1F21', 'rgba(30, 58, 70, 0.35)', 2.4);
    drawAtmosphericVignette(ctx, m, '#081024', 0.36);
    ctx.restore();
    return;
  }

  if (opts.variant === 'party_room') {
    // Subtle corner festive bokeh glints + sweeping disco wash
    const sweep = Math.sin(t * 1.9) * m.w * 0.12;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    drawVolumetricBeam(ctx, m.w * 0.15, y0, 26 * scale, m.w * 0.36 + sweep, y1, 210 * scale, '#F472B6', 0.12);
    drawVolumetricBeam(ctx, m.w * 0.85, y0, 26 * scale, m.w * 0.64 - sweep, y1, 210 * scale, '#38BDF8', 0.12);
    ctx.restore();
    drawAtmosphericVignette(ctx, m, '#160B24', 0.22);
    ctx.restore();
    return;
  }

  if (opts.variant === 'picnic_meadow') {
    drawCornerGrassSilhouette(ctx, m, '#256122', 'rgba(74, 222, 128, 0.22)', 1.5);
    drawSunBloom(ctx, m.w * 0.82, m.h * 0.12, m.w * 0.32, '#FFFBEB', '#FDE047', 0.2);
    ctx.restore();
    return;
  }

  if (opts.variant === 'underground_cavern') {
    // Craggy dark cavern corner silhouettes + floating crystal sparkles
    const cw = Math.min(m.w * 0.13, 190 * scale);
    const ch = Math.min(m.h * 0.16, 150 * scale);
    ctx.fillStyle = '#0F121B';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + cw, y0);
    ctx.lineTo(x0 + cw * 0.62, y0 + ch * 0.48);
    ctx.lineTo(x0 + cw * 0.28, y0 + ch);
    ctx.lineTo(x0, y0 + ch * 1.1);
    ctx.closePath();
    ctx.moveTo(x1, y0);
    ctx.lineTo(x1 - cw, y0);
    ctx.lineTo(x1 - cw * 0.55, y0 + ch * 0.56);
    ctx.lineTo(x1 - cw * 0.24, y0 + ch * 0.95);
    ctx.lineTo(x1, y0 + ch * 1.05);
    ctx.closePath();
    ctx.fill();
    drawAtmosphericVignette(ctx, m, '#070912', 0.42);
    ctx.restore();
    return;
  }

  if (opts.variant === 'underground_shaft') {
    drawIndustrialCornerFraming(ctx, m, '#18202C', '#F59E0B');
    drawAtmosphericVignette(ctx, m, '#070B14', 0.34);
    ctx.restore();
    return;
  }

  if (opts.variant === 'crystal_cavern') {
    drawSunBloom(ctx, m.w * 0.5, m.horizonY * 0.5, m.w * 0.32, '#E879F9', '#38BDF8', 0.14);
    drawAtmosphericVignette(ctx, m, '#05081A', 0.38);
    ctx.restore();
    return;
  }

  if (opts.variant === 'lava_core') {
    drawIndustrialCornerFraming(ctx, m, '#241110', '#FB923C');
    drawAtmosphericVignette(ctx, m, '#1A0505', 0.38);
    ctx.restore();
    return;
  }

  if (opts.variant === 'moon_surface') {
    drawSunBloom(ctx, m.w * 0.24, m.horizonY * 0.34, m.w * 0.28, '#BAE6FD', '#38BDF8', 0.14);
    drawAtmosphericVignette(ctx, m, '#02040D', 0.32);
    ctx.restore();
    return;
  }

  if (opts.variant === 'cozy_garden') {
    drawCornerGrassSilhouette(ctx, m, '#256122', 'rgba(74, 222, 128, 0.22)', 1.5);
    drawSunBloom(ctx, m.w * 0.78, m.h * 0.14, m.w * 0.32, '#FFFBEB', '#FDE047', 0.18);
    ctx.restore();
    return;
  }

  // 2. Canonical 14 SceneryTheme foreground layers
  switch (theme) {
    case 'sunny_village':
      drawCornerGrassSilhouette(ctx, m, '#246422', 'rgba(134, 239, 172, 0.18)', 1.5);
      drawSunBloom(ctx, m.w * 0.84, m.h * 0.14, m.w * 0.3, '#FFFBEB', '#FDE047', 0.2);
      break;

    case 'night_yard':
      drawCornerGrassSilhouette(ctx, m, '#0C1E1B', 'rgba(56, 189, 248, 0.12)', 1.2);
      drawAtmosphericVignette(ctx, m, '#050A18', 0.34);
      break;

    case 'desert_pyramids':
      // Warm sunlit dust motes + golden sunset sun-flare bloom
      drawSunBloom(ctx, m.w * 0.52, m.horizonY * 0.56, m.w * 0.38, '#FEF3C7', '#F59E0B', 0.22);
      drawCornerGrassSilhouette(ctx, m, '#6C3B1A', 'rgba(245, 158, 11, 0.14)', 1.1);
      break;

    case 'ocean_harbor': {
      // Corner silhouetted tropical palm fronds framing top-right / top-left subtly
      const fLen = Math.min(m.w * 0.13, 180 * scale);
      ctx.fillStyle = '#153A32';
      for (const side of [-1, 1] as const) {
        const ox = side < 0 ? x0 : x1;
        for (let b = 0; b < 3; b += 1) {
          const ang = (0.28 + b * 0.26) + Math.sin(t * 1.4 + b) * 0.03;
          ctx.beginPath();
          ctx.moveTo(ox, y0);
          ctx.quadraticCurveTo(
            ox - side * Math.cos(ang) * fLen * 0.6,
            y0 + Math.sin(ang) * fLen * 0.35,
            ox - side * Math.cos(ang) * fLen,
            y0 + Math.sin(ang) * fLen,
          );
          ctx.quadraticCurveTo(
            ox - side * Math.cos(ang) * fLen * 0.45,
            y0 + Math.sin(ang) * fLen * 0.72,
            ox,
            y0 + 10 * scale,
          );
          ctx.closePath();
          ctx.fill();
        }
      }
      drawSunBloom(ctx, m.w * 0.2, m.h * 0.14, m.w * 0.28, '#FFFBEB', '#7DD3FC', 0.18);
      break;
    }

    case 'ancient_temple': {
      // Foreground jungle vine leaves framing lower corners + warm misty temple shafts
      drawCornerGrassSilhouette(ctx, m, '#163D22', 'rgba(74, 222, 128, 0.18)', 1.3);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      drawVolumetricBeam(ctx, m.w * 0.22, y0, 75 * scale, m.w * 0.38, y1, 220 * scale, '#FEF08A', 0.09);
      ctx.restore();
      drawAtmosphericVignette(ctx, m, '#102014', 0.2);
      break;
    }

    case 'antarctica_ice': {
      // Translucent crystal ice shards tucked into bottom corners + cool polar glow
      const cw = Math.min(m.w * 0.11, 160 * scale);
      const ch = clamp(68 * scale, 26, 84);
      ctx.fillStyle = 'rgba(186, 230, 253, 0.34)';
      ctx.beginPath();
      ctx.moveTo(x0, y1);
      ctx.lineTo(x0 + cw * 0.36, y1 - ch);
      ctx.lineTo(x0 + cw, y1);
      ctx.closePath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1 - cw * 0.42, y1 - ch * 0.92);
      ctx.lineTo(x1 - cw, y1);
      ctx.closePath();
      ctx.fill();
      drawSunBloom(ctx, m.w * 0.78, m.h * 0.16, m.w * 0.3, '#E0F2FE', '#38BDF8', 0.16);
      break;
    }

    case 'concrete_vault':
      drawIndustrialCornerFraming(ctx, m, '#181E27', '#E2E8F0');
      drawAtmosphericVignette(ctx, m, '#090D16', 0.28);
      break;

    case 'laser_lab':
      drawIndustrialCornerFraming(ctx, m, '#142033', accent);
      drawAtmosphericVignette(ctx, m, '#081326', 0.22);
      break;

    case 'gravity_chamber':
      drawIndustrialCornerFraming(ctx, m, '#1B1130', '#C084FC');
      drawSunBloom(ctx, m.w * 0.5, m.horizonY * 0.48, m.w * 0.34, '#E879F9', '#6366F1', 0.12);
      drawAtmosphericVignette(ctx, m, '#0B0618', 0.32);
      break;

    case 'furnace_boiler': {
      drawIndustrialCornerFraming(ctx, m, '#1B1110', '#FB923C');
      // Rising hot glowing ember sparks in foreground (batched)
      const rng = createSeededRandom(hashSeed(303, 'furnace_fg'));
      ctx.fillStyle = 'rgba(253, 186, 116, 0.75)';
      ctx.beginPath();
      for (let i = 0; i < 16; i += 1) {
        const ex = x0 + wrapMod(rng.range(0, fullW) + Math.sin(t * 2.2 + i) * 20 * scale, fullW);
        const ey = y0 + wrapMod(rng.range(0, fullH) - t * rng.range(45, 95), fullH);
        const er = rng.range(1.6, 3.6) * scale;
        ctx.moveTo(ex + er, ey);
        ctx.arc(ex, ey, er, 0, Math.PI * 2);
      }
      ctx.fill();
      drawAtmosphericVignette(ctx, m, '#1A0805', 0.34);
      break;
    }

    case 'treasure_vault':
      drawSunBloom(ctx, m.w * 0.5, m.h * 0.18, m.w * 0.36, '#FEF9C3', '#F59E0B', 0.16);
      drawAtmosphericVignette(ctx, m, '#140B04', 0.28);
      break;

    case 'volcano_lava': {
      // Volcanic basalt corner rocks + glowing drifting ash embers + warm heat bloom
      const rw = Math.min(m.w * 0.12, 175 * scale);
      const rh = clamp(62 * scale, 24, 78);
      ctx.fillStyle = '#14090A';
      ctx.beginPath();
      ctx.moveTo(x0, y1);
      ctx.lineTo(x0 + rw * 0.45, y1 - rh);
      ctx.lineTo(x0 + rw, y1);
      ctx.closePath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1 - rw * 0.5, y1 - rh * 0.9);
      ctx.lineTo(x1 - rw, y1);
      ctx.closePath();
      ctx.fill();

      const rng = createSeededRandom(hashSeed(404, 'volcano_fg'));
      ctx.fillStyle = 'rgba(255, 200, 90, 0.8)';
      ctx.beginPath();
      for (let i = 0; i < 18; i += 1) {
        const ex = x0 + wrapMod(rng.range(0, fullW) + Math.sin(t * 2.5 + i) * 26 * scale, fullW);
        const ey = y0 + wrapMod(rng.range(0, fullH) - t * rng.range(55, 110), fullH);
        const er = rng.range(1.5, 3.6) * scale;
        ctx.moveTo(ex + er, ey);
        ctx.arc(ex, ey, er, 0, Math.PI * 2);
      }
      ctx.fill();
      drawAtmosphericVignette(ctx, m, '#1A0605', 0.34);
      break;
    }

    case 'neon_cyber_city': {
      // Subtle foreground bokeh sparks + crisp horizontal cyber lens glint
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      drawRadialGlow(ctx, m.w * 0.14, m.horizonY, 4, 140 * scale, '#FF2A7A', 0.24, 0.08);
      drawRadialGlow(ctx, m.w * 0.86, m.horizonY, 4, 140 * scale, '#00E5FF', 0.24, 0.08);
      ctx.restore();
      drawAtmosphericVignette(ctx, m, '#070518', 0.3);
      break;
    }

    case 'deep_space_glass': {
      // Iconic horizontal anamorphic lens flare glint along cosmic horizon
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const flareW = m.w * 0.56;
      const flareH = Math.max(4, 9 * scale);
      const flareGrad = ctx.createLinearGradient(m.w * 0.5 - flareW * 0.5, m.horizonY, m.w * 0.5 + flareW * 0.5, m.horizonY);
      flareGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
      flareGrad.addColorStop(0.5, 'rgba(224, 242, 254, 0.45)');
      flareGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = flareGrad;
      ctx.fillRect(m.w * 0.5 - flareW * 0.5, m.horizonY - flareH * 0.5, flareW, flareH);
      ctx.restore();
      drawAtmosphericVignette(ctx, m, '#030612', 0.26);
      break;
    }
  }

  ctx.restore();
}
