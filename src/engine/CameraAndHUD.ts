import type { CharacterRig } from './CharacterRig';
import { DEFAULT_DESIGN_TOKENS, getSafeZonesForFormat, rectToPixels } from './designTokens';
import { buildCanvasFont, DISPLAY_FONT_FAMILY, HUD_FONT_FAMILY } from './fonts';
import type {
  Canvas2DLike,
  CharacterConfig,
  CharacterMaterialEffect,
  DesignTokens,
  ExpressionState,
  HudStyle,
  PartBadge,
  Vec2,
  VideoFormat,
} from './types';
import {
  clamp,
  drawOutlinedText,
  drawRoundedRect,
  fitTextSize,
  hexToRgba,
  lerp,
} from './utils/draw';
import { drawHeart } from './VectorProps';

// === 1. Director Camera (Follow Lerp, Dutch Tilt Rotation, Punch-Zoom, Logarithmic Scale) ===

export class DirectorCamera {
  public x = 0;
  public y = 0;
  public zoom = 1;
  public rotation = 0; // radians (Dutch tilt)
  public targetX = 0;
  public targetY = 0;
  public targetZoom = 1;
  public targetRotation = 0;

  // Logarithmic scale camera (log10 meters, avoids IEEE-754 precision jitter)
  public log10Scale = 0;
  public targetLog10Scale = 0;

  private punchZoom = 0;

  public reset(x = 0, y = 0, zoom = 1): void {
    this.x = x;
    this.y = y;
    this.targetX = x;
    this.targetY = y;
    this.zoom = zoom;
    this.targetZoom = zoom;
    this.rotation = 0;
    this.targetRotation = 0;
    this.punchZoom = 0;
    this.log10Scale = 0;
    this.targetLog10Scale = 0;
  }

  public triggerPunchZoom(amount = 0.14): void {
    this.punchZoom = Math.max(this.punchZoom, clamp(amount, 0.02, 0.45));
  }

  public update(dt: number): void {
    const smooth = clamp(1 - Math.exp(-8.5 * dt), 0, 1);
    this.x = lerp(this.x, this.targetX, smooth);
    this.y = lerp(this.y, this.targetY, smooth);
    this.zoom = lerp(this.zoom, this.targetZoom, smooth);
    this.rotation = lerp(this.rotation, this.targetRotation, smooth);
    this.log10Scale = lerp(this.log10Scale, this.targetLog10Scale, clamp(1 - Math.exp(-5 * dt), 0, 1));
    this.punchZoom = Math.max(0, this.punchZoom - dt * 0.7);
  }

  public getEffectiveZoom(): number {
    return Math.max(0.1, this.zoom + this.punchZoom);
  }

  public applyTransform(
    ctx: Canvas2DLike,
    width: number,
    height: number,
    shake?: { ox: number; oy: number; rot: number },
  ): void {
    const z = this.getEffectiveZoom();
    const totalRot = this.rotation + (shake?.rot ?? 0);
    ctx.translate(width / 2 + (shake?.ox ?? 0), height / 2 + (shake?.oy ?? 0));
    if (totalRot !== 0) {
      ctx.rotate(totalRot);
    }
    ctx.scale(z, z);
    ctx.translate(-width / 2 - this.x, -height / 2 - this.y);
  }

  public worldToScreen(
    pt: Vec2,
    width: number,
    height: number,
    shake?: { ox: number; oy: number; rot: number },
  ): Vec2 {
    const z = this.getEffectiveZoom();
    const totalRot = this.rotation + (shake?.rot ?? 0);
    const dx = (pt.x - (width / 2 + this.x)) * z;
    const dy = (pt.y - (height / 2 + this.y)) * z;
    const cos = Math.cos(totalRot);
    const sin = Math.sin(totalRot);
    return {
      x: width / 2 + (shake?.ox ?? 0) + (dx * cos - dy * sin),
      y: height / 2 + (shake?.oy ?? 0) + (dx * sin + dy * cos),
    };
  }

  public screenToWorld(
    scr: Vec2,
    width: number,
    height: number,
    shake?: { ox: number; oy: number; rot: number },
  ): Vec2 {
    const z = this.getEffectiveZoom();
    const totalRot = this.rotation + (shake?.rot ?? 0);
    const sx = scr.x - (width / 2 + (shake?.ox ?? 0));
    const sy = scr.y - (height / 2 + (shake?.oy ?? 0));
    const cos = Math.cos(-totalRot);
    const sin = Math.sin(-totalRot);
    const dx = sx * cos - sy * sin;
    const dy = sx * sin + sy * cos;
    return {
      x: width / 2 + this.x + dx / z,
      y: height / 2 + this.y + dy / z,
    };
  }

  /**
   * Computes exact pixel radius in logarithmic camera space:
   * an object at `itemLog10Meters` renders at `referencePx * 10^(itemLog10 - cameraLog10)`.
   */
  public log10ToScreenRadius(itemLog10Meters: number, referencePx: number): number {
    const diff = clamp(itemLog10Meters - this.log10Scale, -6, 3.2);
    return referencePx * Math.pow(10, diff);
  }
}

// === 2. Split-Screen CCTV / Reaction Compositor ===

export interface SplitScreenSpec {
  format: VideoFormat;
  width: number;
  height: number;
  timeSec: number;
  cctvLabel?: string;
  renderLeftCctv: (ctx: Canvas2DLike, w: number, h: number) => void;
  renderRightReaction: (ctx: Canvas2DLike, w: number, h: number) => void;
}

export function renderSplitScreen(
  ctx: Canvas2DLike,
  spec: SplitScreenSpec,
  tokens: DesignTokens = DEFAULT_DESIGN_TOKENS,
): void {
  const { format, width, height, timeSec, cctvLabel = 'CAM-01 LIVE' } = spec;
  const isVertical = format === '9:16';

  const paneA = isVertical
    ? { x: 0, y: 0, w: width, h: Math.round(height * 0.55) }
    : { x: 0, y: 0, w: Math.round(width * 0.5), h: height };
  const paneB = isVertical
    ? { x: 0, y: paneA.h, w: width, h: height - paneA.h }
    : { x: paneA.w, y: 0, w: width - paneA.w, h: height };

  // Pane A: CCTV / Security Feed
  ctx.save();
  ctx.beginPath();
  ctx.rect(paneA.x, paneA.y, paneA.w, paneA.h);
  ctx.clip();
  ctx.translate(paneA.x, paneA.y);
  spec.renderLeftCctv(ctx, paneA.w, paneA.h);

  // Subtle CCTV scanlines & green/blue monitor border
  ctx.fillStyle = hexToRgba('#38BDF8', 0.06);
  for (let sy = 0; sy < paneA.h; sy += 8) {
    ctx.fillRect(0, sy, paneA.w, 2);
  }
  // REC blinking dot
  const recOn = Math.floor(timeSec * 2.5) % 2 === 0;
  const recX = paneA.w * 0.14;
  const recY = isVertical ? paneA.h * 0.34 : paneA.h * 0.14;
  if (recOn) {
    ctx.fillStyle = tokens.palette.alarmRed;
    ctx.beginPath();
    ctx.arc(recX, recY, 10, 0, Math.PI * 2);
    ctx.fill();
  }
  drawOutlinedText(ctx, `REC  ${cctvLabel}`, recX + 18, recY, {
    font: buildCanvasFont('hud', 22, 800),
    fillStyle: '#F8FAFC',
    strokeStyle: '#0B0C10',
    lineWidth: 5,
    align: 'left',
  });
  ctx.restore();

  // Pane B: Dramatic Red Radial Sunburst Reaction Background
  ctx.save();
  ctx.beginPath();
  ctx.rect(paneB.x, paneB.y, paneB.w, paneB.h);
  ctx.clip();
  ctx.translate(paneB.x, paneB.y);
  drawRadialSunburst(
    ctx,
    paneB.w / 2,
    paneB.h / 2,
    Math.hypot(paneB.w, paneB.h) * 0.85,
    tokens.palette.splitRayDark,
    tokens.palette.splitRayBright,
    timeSec * 0.45,
    16,
  );
  spec.renderRightReaction(ctx, paneB.w, paneB.h);
  ctx.restore();

  // Bold comic divider line
  ctx.save();
  ctx.strokeStyle = '#0B0C10';
  ctx.lineWidth = 14;
  ctx.beginPath();
  if (isVertical) {
    ctx.moveTo(0, paneA.h);
    ctx.lineTo(width, paneA.h);
  } else {
    ctx.moveTo(paneA.w, 0);
    ctx.lineTo(paneA.w, height);
  }
  ctx.stroke();

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();
}

export function drawRadialSunburst(
  ctx: Canvas2DLike,
  cx: number,
  cy: number,
  radius: number,
  colorDark: string,
  colorBright: string,
  rotationRad: number,
  rays = 16,
): void {
  ctx.save();
  ctx.fillStyle = colorDark;
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  ctx.translate(cx, cy);
  ctx.rotate(rotationRad);
  ctx.fillStyle = colorBright;
  const step = (Math.PI * 2) / rays;
  for (let i = 0; i < rays; i += 2) {
    const a0 = i * step;
    const a1 = (i + 1) * step;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, a0, a1);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// === 2b. Tethered Circular Face-Magnifier Bubble ===

export interface TetheredZoomBubbleSpec {
  rig: CharacterRig;
  targetScreenPos: Vec2;
  targetScreenRadius?: number;
  bubbleCenter: Vec2;
  radius: number;
  expression?: ExpressionState;
  ringColor?: string;
  bgTop?: string;
  bgBot?: string;
  label?: string;
  timeSec?: number;
  popScale?: number;
  lookAt?: Vec2 | null;
  vocalEnvelope?: number;
  materialEffect?: CharacterMaterialEffect;
  squashOverride?: { sx: number; sy: number; angle?: number };
}

export function computeTetherAnchorPoint(
  targetScreenPos: Vec2,
  bubbleCenter: Vec2,
  targetScreenRadius?: number,
): Vec2 {
  if (!targetScreenRadius || targetScreenRadius <= 0) {
    return { x: targetScreenPos.x, y: targetScreenPos.y };
  }
  const toBubbleX = bubbleCenter.x - targetScreenPos.x;
  const toBubbleY = bubbleCenter.y - targetScreenPos.y;
  const rawDist = Math.hypot(toBubbleX, toBubbleY);
  if (rawDist <= 1e-3) {
    return { x: targetScreenPos.x, y: targetScreenPos.y };
  }
  const rimOffset = targetScreenRadius * 0.72;
  if (rawDist <= rimOffset) {
    return { x: targetScreenPos.x, y: targetScreenPos.y };
  }
  return {
    x: targetScreenPos.x + (toBubbleX / rawDist) * rimOffset,
    y: targetScreenPos.y + (toBubbleY / rawDist) * rimOffset,
  };
}

export function renderTetheredZoomBubble(
  ctx: Canvas2DLike,
  spec: TetheredZoomBubbleSpec,
): void {
  const r = Math.max(12, spec.radius);
  const pop = clamp(spec.popScale ?? 1, 0.05, 1.5);
  const effR = r * pop;
  const bx = spec.bubbleCenter.x;
  const by = spec.bubbleCenter.y;
  const anchor = computeTetherAnchorPoint(
    spec.targetScreenPos,
    spec.bubbleCenter,
    spec.targetScreenRadius,
  );
  const tx = anchor.x;
  const ty = anchor.y;

  ctx.save();

  // 1. Crisp thin white pointer tether line from circular lens rim to character outer rim/crown
  const rawDist = Math.hypot(spec.targetScreenPos.x - bx, spec.targetScreenPos.y - by);
  const rimOffset = spec.targetScreenRadius && spec.targetScreenRadius > 0 ? spec.targetScreenRadius * 0.72 : 0;
  const dx = tx - bx;
  const dy = ty - by;
  const dist = Math.hypot(dx, dy);
  if (rawDist > rimOffset + effR + 4 && dist > effR + 4) {
    const ux = dx / dist;
    const uy = dy / dist;
    const rimX = bx + ux * effR;
    const rimY = by + uy * effR;

    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(11, 12, 16, 0.84)';
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(rimX, rimY);
    ctx.lineTo(tx, ty);
    ctx.stroke();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(rimX, rimY);
    ctx.lineTo(tx, ty);
    ctx.stroke();

    // Anchor dot right on character screen position
    ctx.fillStyle = '#0B0C10';
    ctx.beginPath();
    ctx.arc(tx, ty, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(tx, ty, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Circular Zoom Lens
  ctx.translate(bx, by);
  ctx.scale(pop, pop);

  const ringColor = spec.ringColor ?? '#FFFFFF';
  const bgTop = spec.bgTop ?? '#0F172A';
  const bgBot = spec.bgBot ?? '#020617';

  // Crisp backing halo
  ctx.fillStyle = 'rgba(11, 12, 16, 0.72)';
  ctx.beginPath();
  ctx.arc(0, 0, r + 4, 0, Math.PI * 2);
  ctx.fill();

  // Clipped face zoom view
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();

  const bgGrad = ctx.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.08, 0, 0, r * 1.1);
  bgGrad.addColorStop(0, bgTop);
  bgGrad.addColorStop(1, bgBot);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(-r, -r, r * 2, r * 2);

  spec.rig.render(ctx, {
    x: 0,
    y: r * 0.08,
    radius: r * 0.78,
    overrideExpression: spec.expression,
    lookAt: spec.lookAt,
    vocalEnvelope: spec.vocalEnvelope,
    materialEffect: spec.materialEffect,
    squashOverride: spec.squashOverride,
  });
  ctx.restore();

  // Outer dark rim + crisp colored lens ring
  ctx.strokeStyle = '#0B0C10';
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.arc(0, 0, r + 1, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = ringColor;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  // Optional compact label below lens
  if (spec.label && spec.label.trim().length > 0) {
    const text = spec.label.trim().toUpperCase();
    const pillW = clamp(text.length * 11 + 22, 68, r * 2.2);
    const pillH = 24;
    drawRoundedRect(ctx, -pillW * 0.5, r + 4, pillW, pillH, 10);
    ctx.fillStyle = 'rgba(11, 17, 32, 0.9)';
    ctx.fill();
    ctx.strokeStyle = '#0B0C10';
    ctx.lineWidth = 3;
    ctx.stroke();

    drawOutlinedText(ctx, text, 0, r + 4 + pillH * 0.52, {
      font: buildCanvasFont('hud', 14, 800),
      fillStyle: '#FFFFFF',
      strokeStyle: '#0B0C10',
      lineWidth: 3,
      maxWidth: pillW - 12,
    });
  }

  ctx.restore();
}

// === 3. Safe-Zone Adaptive HUD Components ===

export interface HudRenderState {
  format: VideoFormat;
  width: number;
  height: number;
  hookText?: string;
  hookAccentWord?: string;
  hookSubtext?: string;
  ctaText?: string;
  partBadge?: PartBadge | null;
  levelBadgeText?: string;
  counterLabel?: string;
  counterValue?: string;
  lives?: { current: number; max: number };
  progress?: { value: number; heroColor?: string; label?: string }; // 0..1
  padlockProgress?: { completed: number; total: number };
  showSafeZones?: boolean;
  timeSec?: number;
  hookFadeAfterSec?: number;
  persistentHook?: boolean;
  hudStyle?: HudStyle;
  levelDots?: { current: number; total: number; label?: string };
  depthRuler?: {
    currentMeters: number;
    maxMeters: number;
    milestones?: Array<{ meters: number; label: string }>;
    livesText?: string;
  };
  chapterSplash?: {
    title: string;
    subtitle?: string;
    elapsedSec: number;
    durationSec?: number;
    accentColor?: string;
  };
}

export function renderHud(
  ctx: Canvas2DLike,
  state: HudRenderState,
  tokens: DesignTokens = DEFAULT_DESIGN_TOKENS,
): void {
  const { format, width, height, timeSec = 0 } = state;
  const hudStyle: HudStyle = state.hudStyle ?? 'classic';
  const isClassic = hudStyle === 'classic';
  const zones = getSafeZonesForFormat(format, tokens);

  // 1. Top Hook Banner (strictly bounded inside hookBanner SafeZone, fades smoothly after Cold Open Intro)
  if (state.hookText && state.hookText.trim().length > 0) {
    const hookCutoff = state.hookFadeAfterSec ?? tokens.pacing.hookDurationSec;
    const hookAlpha = state.persistentHook
      ? 1
      : clamp(1 - (timeSec - (hookCutoff - 0.6)) / 0.85, 0, 1);

    if (hookAlpha > 0.01) {
      const box = rectToPixels(zones.hookBanner, width, height);
      const text = state.hookText.toUpperCase();
      const maxFont = format === '9:16' ? 58 : 52;
      const minFont = 22;
      const fontSize = fitTextSize(
        ctx,
        text,
        box.w - 28,
        DISPLAY_FONT_FAMILY,
        maxFont,
        minFont,
        800,
      );
      const titleGrad = ctx.createLinearGradient(0, box.y, 0, box.y + box.h);
      titleGrad.addColorStop(0, tokens.palette.titleGoldTop);
      titleGrad.addColorStop(0.55, tokens.palette.titleGoldMid);
      titleGrad.addColorStop(1, tokens.palette.titleGoldBottom);

      ctx.save();
      ctx.globalAlpha *= hookAlpha;
      drawOutlinedText(ctx, text, box.x + box.w / 2, box.y + box.h * (state.hookSubtext ? 0.4 : 0.52), {
        font: buildCanvasFont('display', fontSize, 800),
        fillStyle: titleGrad,
        strokeStyle: tokens.palette.outlineDark,
        lineWidth: Math.max(6, fontSize * tokens.typography.titleStrokeRatio),
        extrudeOffsetY: Math.max(3, fontSize * 0.08),
        maxWidth: box.w - 16,
      });

      if (state.hookSubtext) {
        const subSize = fitTextSize(
          ctx,
          state.hookSubtext.toUpperCase(),
          box.w - 40,
          HUD_FONT_FAMILY,
          24,
          14,
          800,
        );
        drawOutlinedText(
          ctx,
          state.hookSubtext.toUpperCase(),
          box.x + box.w / 2,
          box.y + box.h * 0.85,
          {
            font: buildCanvasFont('hud', subSize, 800),
            fillStyle: '#FF3B5C',
            strokeStyle: tokens.palette.outlineDark,
            lineWidth: 5,
            maxWidth: box.w - 24,
          },
        );
      }
      ctx.restore();
    }
  }

  // 2. 10 Lives Heart Bar
  if (state.lives && state.lives.max > 0) {
    const box = rectToPixels(zones.livesBar, width, height);
    ctx.save();
    drawRoundedRect(ctx, box.x, box.y, box.w, box.h, box.h * 0.45);
    ctx.fillStyle = hexToRgba(tokens.palette.hudBadgeNavy, 0.86);
    ctx.fill();
    ctx.strokeStyle = tokens.palette.outlineDark;
    ctx.lineWidth = 4;
    ctx.stroke();

    const maxHearts = clamp(state.lives.max, 1, 15);
    const padX = box.h * 0.55;
    const usableW = Math.max(20, box.w - padX * 2);
    const heartSize = Math.min(box.h * 0.66, (usableW / maxHearts) * 0.82);
    for (let i = 0; i < maxHearts; i += 1) {
      const hx = box.x + padX + ((i + 0.5) / maxHearts) * usableW;
      const hy = box.y + box.h / 2;
      const alive = i < state.lives.current;
      const pulse =
        alive && state.lives.current === 1
          ? 1 + 0.14 * Math.sin(timeSec * 12)
          : 1;
      ctx.save();
      ctx.translate(hx, hy);
      ctx.scale(pulse, pulse);
      drawHeart(
        ctx,
        heartSize,
        Math.max(2, heartSize * 0.08),
        alive ? tokens.palette.heartRed : tokens.palette.heartEmptyGray,
        !alive,
      );
      ctx.restore();
    }
    ctx.restore();
  }

  // 3. Padlock Chain Bar (12 Security Levels heist progression)
  if (state.padlockProgress && state.padlockProgress.total > 0) {
    const box = rectToPixels(zones.livesBar, width, height);
    ctx.save();
    drawRoundedRect(ctx, box.x, box.y, box.w, box.h, box.h * 0.45);
    ctx.fillStyle = hexToRgba('#0F172A', 0.9);
    ctx.fill();
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 3;
    ctx.stroke();

    const total = clamp(state.padlockProgress.total, 1, 20);
    const padX = 24;
    const usableW = Math.max(20, box.w - padX * 2);
    const slotW = usableW / total;
    for (let i = 0; i < total; i += 1) {
      const cx = box.x + padX + (i + 0.5) * slotW;
      const cy = box.y + box.h / 2;
      const unlocked = i < state.padlockProgress.completed;
      const r = Math.min(box.h * 0.28, slotW * 0.34);
      ctx.fillStyle = unlocked ? '#22C55E' : '#EF4444';
      ctx.strokeStyle = '#0B0C10';
      ctx.lineWidth = 2.5;
      drawRoundedRect(ctx, cx - r, cy - r * 0.7, r * 2, r * 1.5, 4);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4. Level / Part Badge (suppressed levelBadgeText in non-classic cinema modes)
  const badgeText = state.partBadge ?? (isClassic ? state.levelBadgeText : undefined);
  if (badgeText) {
    const box = rectToPixels(zones.levelBadge, width, height);
    ctx.save();
    drawRoundedRect(ctx, box.x, box.y, box.w, box.h, 16);
    ctx.fillStyle = state.partBadge ? tokens.palette.alarmRed : tokens.palette.hudBadgeNavy;
    ctx.fill();
    ctx.strokeStyle = tokens.palette.outlineDark;
    ctx.lineWidth = 4.5;
    ctx.stroke();

    const size = fitTextSize(ctx, badgeText, box.w - 28, HUD_FONT_FAMILY, 30, 14, 800);
    drawOutlinedText(ctx, badgeText, box.x + box.w / 2, box.y + box.h / 2, {
      font: buildCanvasFont('hud', size, 800),
      fillStyle: '#FFFFFF',
      strokeStyle: tokens.palette.outlineDark,
      lineWidth: 4,
      maxWidth: box.w - 20,
    });
    ctx.restore();
  }

  // 5. Counter Box (DODGES / COUNT / SIZE / SPEED)
  if (state.counterValue !== undefined) {
    const box = rectToPixels(zones.counterBox, width, height);
    ctx.save();
    drawRoundedRect(ctx, box.x, box.y, box.w, box.h, 16);
    ctx.fillStyle = hexToRgba(tokens.palette.hudBadgeNavy, 0.9);
    ctx.fill();
    ctx.strokeStyle = tokens.palette.outlineDark;
    ctx.lineWidth = 4.5;
    ctx.stroke();

    if (state.counterLabel) {
      drawOutlinedText(ctx, state.counterLabel.toUpperCase(), box.x + box.w / 2, box.y + box.h * 0.28, {
        font: buildCanvasFont('hud', 15, 800),
        fillStyle: '#94A3B8',
        strokeStyle: tokens.palette.outlineDark,
        lineWidth: 3,
        maxWidth: box.w - 18,
      });
    }
    const valSize = fitTextSize(
      ctx,
      state.counterValue,
      box.w - 24,
      DISPLAY_FONT_FAMILY,
      state.counterLabel ? 30 : 34,
      16,
      800,
    );
    drawOutlinedText(
      ctx,
      state.counterValue,
      box.x + box.w / 2,
      box.y + box.h * (state.counterLabel ? 0.7 : 0.52),
      {
        font: buildCanvasFont('display', valSize, 800),
        fillStyle: tokens.palette.titleGoldTop,
        strokeStyle: tokens.palette.outlineDark,
        lineWidth: 5,
        maxWidth: box.w - 16,
      },
    );
    ctx.restore();
  }

  // 6. Cyan-to-Orange Progress Bar with Hero Marker (classic mode only)
  if (isClassic && state.progress) {
    const box = rectToPixels(zones.progressBar, width, height);
    const p = clamp(state.progress.value, 0, 1);
    ctx.save();
    drawRoundedRect(ctx, box.x, box.y, box.w, box.h, box.h / 2);
    ctx.fillStyle = hexToRgba(tokens.palette.hudBadgeNavy, 0.9);
    ctx.fill();
    ctx.strokeStyle = tokens.palette.outlineDark;
    ctx.lineWidth = 4;
    ctx.stroke();

    const fillW = Math.max(box.h, box.w * p);
    const barGrad = ctx.createLinearGradient(box.x, 0, box.x + box.w, 0);
    barGrad.addColorStop(0, tokens.palette.progressStartCyan);
    barGrad.addColorStop(1, tokens.palette.progressEndOrange);
    drawRoundedRect(ctx, box.x + 3, box.y + 3, Math.max(0, fillW - 6), box.h - 6, (box.h - 6) / 2);
    ctx.fillStyle = barGrad;
    ctx.fill();

    // Circular Hero Marker Icon
    const mx = box.x + box.h / 2 + (box.w - box.h) * p;
    const my = box.y + box.h / 2;
    ctx.fillStyle = state.progress.heroColor ?? '#4AE8C6';
    ctx.strokeStyle = tokens.palette.outlineDark;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(mx, my, box.h * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 6b. Sleek Top-Center Level Dots Pill (hudStyle === 'level_dots')
  if (hudStyle === 'level_dots' && state.levelDots && state.levelDots.total > 0) {
    const total = clamp(Math.round(state.levelDots.total), 1, 20);
    const current = clamp(Math.round(state.levelDots.current), 1, total);
    const prefix = (state.levelDots.label ?? 'LEVEL').trim().toUpperCase();
    const label = `${prefix} ${current}/${total}`;
    const dotGap = format === '9:16' ? 18 : 22;
    const dotR = format === '9:16' ? 5.5 : 6.5;
    const labelW = label.length * 12 + 24;
    const pillW = Math.min(width * 0.78, labelW + total * dotGap + 28);
    const pillH = 38;
    const px = (width - pillW) * 0.5;
    const py = format === '9:16' ? height * 0.155 : height * 0.042;

    ctx.save();
    drawRoundedRect(ctx, px, py, pillW, pillH, pillH * 0.5);
    ctx.fillStyle = 'rgba(11, 17, 32, 0.84)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    drawOutlinedText(ctx, label, px + 18, py + pillH * 0.52, {
      font: buildCanvasFont('hud', 16, 800),
      fillStyle: '#F8FAFC',
      strokeStyle: tokens.palette.outlineDark,
      lineWidth: 3.5,
      align: 'left',
    });

    const dotsStartX = px + labelW + 10;
    const dotsUsableW = Math.max(24, px + pillW - 18 - dotsStartX);
    for (let i = 0; i < total; i += 1) {
      const dx = total === 1 ? dotsStartX + dotsUsableW * 0.5 : dotsStartX + (i / (total - 1)) * dotsUsableW;
      const dy = py + pillH * 0.5;
      const idx1 = i + 1;
      const isCurrent = idx1 === current;
      const isDone = idx1 < current;
      ctx.fillStyle = isCurrent ? '#FEE364' : isDone ? '#4ADE80' : 'rgba(148, 163, 184, 0.35)';
      ctx.beginPath();
      ctx.arc(dx, dy, isCurrent ? dotR * 1.25 : dotR, 0, Math.PI * 2);
      ctx.fill();
      if (isCurrent) {
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 6c. Slim Right-Edge Vertical Depth Ruler (hudStyle === 'depth_ruler')
  if (hudStyle === 'depth_ruler' && state.depthRuler) {
    const dr = state.depthRuler;
    const maxM = Math.max(1, dr.maxMeters);
    const curM = clamp(dr.currentMeters, 0, maxM);
    const ratio = clamp(curM / maxM, 0, 1);

    const rulerX = format === '9:16' ? width - 216 : width - 92;
    const trackTop = format === '9:16' ? height * 0.19 : height * 0.16;
    const trackBot = format === '9:16' ? height * 0.58 : height * 0.82;
    const trackH = Math.max(80, trackBot - trackTop);

    ctx.save();
    // Slim dark translucent vertical backing strip
    drawRoundedRect(ctx, rulerX - 18, trackTop - 14, 36, trackH + 28, 14);
    ctx.fillStyle = 'rgba(11, 17, 32, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.38)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Spine line
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.65)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(rulerX, trackTop);
    ctx.lineTo(rulerX, trackBot);
    ctx.stroke();

    // Depth scale ticks
    for (let i = 0; i <= 8; i += 1) {
      const u = i / 8;
      const ty = trackTop + u * trackH;
      const tickLen = i % 2 === 0 ? 12 : 7;
      ctx.beginPath();
      ctx.moveTo(rulerX - tickLen, ty);
      ctx.lineTo(rulerX, ty);
      ctx.stroke();
    }

    // Optional milestone labels
    if (dr.milestones) {
      for (const ms of dr.milestones) {
        const mu = clamp(ms.meters / maxM, 0, 1);
        const my = trackTop + mu * trackH;
        ctx.fillStyle = '#94A3B8';
        ctx.beginPath();
        ctx.arc(rulerX, my, 3.5, 0, Math.PI * 2);
        ctx.fill();
        drawOutlinedText(ctx, ms.label, rulerX - 24, my, {
          font: buildCanvasFont('hud', 12, 700),
          fillStyle: '#CBD5E1',
          strokeStyle: tokens.palette.outlineDark,
          lineWidth: 3,
          align: 'right',
        });
      }
    }

    // Active current depth marker + numeric pill
    const markerY = trackTop + ratio * trackH;
    ctx.fillStyle = '#38BDF8';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(rulerX, markerY, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const depthLabel =
      curM >= 10000
        ? `${(curM / 1000).toFixed(2)} km`
        : `${Math.round(curM).toLocaleString('en-US')} m`;
    const badgeW = Math.max(92, depthLabel.length * 12 + 24);
    drawRoundedRect(ctx, rulerX - 26 - badgeW, markerY - 16, badgeW, 32, 10);
    ctx.fillStyle = 'rgba(11, 17, 32, 0.9)';
    ctx.fill();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    drawOutlinedText(ctx, depthLabel, rulerX - 26 - badgeW * 0.5, markerY + 1, {
      font: buildCanvasFont('hud', 15, 800),
      fillStyle: '#FEE364',
      strokeStyle: tokens.palette.outlineDark,
      lineWidth: 3,
      maxWidth: badgeW - 12,
    });

    if (dr.livesText && dr.livesText.trim().length > 0) {
      const lt = dr.livesText.trim().toUpperCase();
      const lw = Math.max(118, lt.length * 12 + 28);
      drawRoundedRect(ctx, rulerX + 18 - lw, trackTop - 54, lw, 32, 12);
      ctx.fillStyle = 'rgba(127, 29, 29, 0.88)';
      ctx.fill();
      ctx.strokeStyle = '#FF3B5C';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      drawOutlinedText(ctx, lt, rulerX + 18 - lw * 0.5, trackTop - 37, {
        font: buildCanvasFont('hud', 15, 800),
        fillStyle: '#FFFFFF',
        strokeStyle: tokens.palette.outlineDark,
        lineWidth: 3,
        maxWidth: lw - 14,
      });
    }
    ctx.restore();
  }

  // 6d. Transient Auto-Fading Top-Center Chapter Splash Banner (2.5s default)
  if (state.chapterSplash && state.chapterSplash.title.trim().length > 0) {
    const splash = state.chapterSplash;
    const dur = Math.max(0.4, splash.durationSec ?? 2.5);
    const el = splash.elapsedSec;
    if (el >= 0 && el < dur) {
      const fadeIn = clamp(el / 0.22, 0, 1);
      const fadeOut = clamp((dur - el) / 0.42, 0, 1);
      const alpha = Math.min(fadeIn, fadeOut);
      if (alpha > 0.01) {
        const bw = Math.min(width * (format === '9:16' ? 0.74 : 0.52), 780);
        const bh = splash.subtitle ? 84 : 58;
        const bx = (width - bw) * 0.5;
        const by = format === '9:16' ? height * 0.215 : height * 0.105;

        ctx.save();
        ctx.globalAlpha *= alpha;
        drawRoundedRect(ctx, bx, by, bw, bh, 18);
        ctx.fillStyle = 'rgba(11, 17, 32, 0.86)';
        ctx.fill();
        ctx.strokeStyle = splash.accentColor ?? '#38BDF8';
        ctx.lineWidth = 3.5;
        ctx.stroke();

        const title = splash.title.trim().toUpperCase();
        const tSize = fitTextSize(ctx, title, bw - 36, DISPLAY_FONT_FAMILY, 30, 15, 800);
        drawOutlinedText(ctx, title, width * 0.5, by + (splash.subtitle ? 30 : bh * 0.52), {
          font: buildCanvasFont('display', tSize, 800),
          fillStyle: tokens.palette.titleGoldTop,
          strokeStyle: tokens.palette.outlineDark,
          lineWidth: 5,
          maxWidth: bw - 28,
        });

        if (splash.subtitle && splash.subtitle.trim().length > 0) {
          drawOutlinedText(ctx, splash.subtitle.trim().toUpperCase(), width * 0.5, by + 62, {
            font: buildCanvasFont('hud', 16, 800),
            fillStyle: '#38BDF8',
            strokeStyle: tokens.palette.outlineDark,
            lineWidth: 3.5,
            maxWidth: bw - 32,
          });
        }
        ctx.restore();
      }
    }
  }

  // 7. Bottom Safe CTA Banner
  if (state.ctaText && state.ctaText.trim().length > 0) {
    const box = rectToPixels(zones.ctaBanner, width, height);
    const cta = state.ctaText.toUpperCase();
    const size = fitTextSize(ctx, cta, box.w - 32, DISPLAY_FONT_FAMILY, 38, 18, 800);
    ctx.save();
    drawRoundedRect(ctx, box.x, box.y, box.w, box.h, 20);
    ctx.fillStyle = hexToRgba(tokens.palette.hudBadgeNavy, 0.88);
    ctx.fill();
    ctx.strokeStyle = tokens.palette.titleGoldMid;
    ctx.lineWidth = 4;
    ctx.stroke();

    drawOutlinedText(ctx, cta, box.x + box.w / 2, box.y + box.h / 2, {
      font: buildCanvasFont('display', size, 800),
      fillStyle: '#FFFFFF',
      strokeStyle: tokens.palette.outlineDark,
      lineWidth: 5,
      maxWidth: box.w - 24,
    });
    ctx.restore();
  }

  // 8. Preview-ONLY YouTube Safe Zone Guide Overlay (NEVER passed as true during headless export!)
  if (state.showSafeZones) {
    renderSafeZoneOverlay(ctx, format, width, height, tokens);
  }
}

export function renderSafeZoneOverlay(
  ctx: Canvas2DLike,
  format: VideoFormat,
  width: number,
  height: number,
  tokens: DesignTokens = DEFAULT_DESIGN_TOKENS,
): void {
  const zones = getSafeZonesForFormat(format, tokens);
  ctx.save();

  // Blocked YouTube UI regions in translucent red/amber
  for (const reg of zones.blockedRegions) {
    const r = rectToPixels(reg, width, height);
    ctx.fillStyle =
      reg.severity === 'organic'
        ? 'rgba(245, 158, 11, 0.22)'
        : 'rgba(239, 68, 68, 0.26)';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = reg.severity === 'organic' ? '#F59E0B' : '#EF4444';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
    if (reg.label) {
      ctx.fillStyle = '#FFFFFF';
      ctx.font = buildCanvasFont('hud', 16, 700);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(reg.label, r.x + 10, r.y + 8);
    }
  }

  // Green Action Safe outline
  const safe = rectToPixels(zones.actionSafe, width, height);
  ctx.strokeStyle = '#22C55E';
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 8]);
  ctx.strokeRect(safe.x, safe.y, safe.w, safe.h);

  ctx.setLineDash([]);
  ctx.restore();
}

export function drawVerticalGradientBg(
  ctx: Canvas2DLike,
  width: number,
  height: number,
  topColor: string,
  bottomColor: string,
): void {
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, topColor);
  grad.addColorStop(1, bottomColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
}

export function drawStarfield(
  ctx: Canvas2DLike,
  width: number,
  height: number,
  timeSec: number,
  count = 65,
): void {
  ctx.save();
  for (let i = 0; i < count; i += 1) {
    // Pure deterministic pseudo-random star layout
    const hx = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    const hy = Math.sin(i * 269.5 + 183.3) * 43758.5453;
    const sx = (hx - Math.floor(hx)) * width;
    const sy = (hy - Math.floor(hy)) * height;
    const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(timeSec * 2.2 + i * 1.7));
    const r = (i % 4 === 0 ? 3.2 : 1.8) * (0.7 + 0.3 * twinkle);
    ctx.fillStyle = hexToRgba('#FFFFFF', twinkle);
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function formatCharacterDisplayName(cfg: CharacterConfig): string {
  return (cfg.name || 'HERO').trim().toUpperCase();
}
