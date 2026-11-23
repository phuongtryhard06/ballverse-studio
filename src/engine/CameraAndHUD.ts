import { DEFAULT_DESIGN_TOKENS, getSafeZonesForFormat, rectToPixels } from './designTokens';
import { buildCanvasFont, DISPLAY_FONT_FAMILY, HUD_FONT_FAMILY } from './fonts';
import type {
  Canvas2DLike,
  CharacterConfig,
  DesignTokens,
  PartBadge,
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

// === 1. Director Camera (Follow Lerp, Punch-Zoom, Logarithmic Scale) ===

export class DirectorCamera {
  public x = 0;
  public y = 0;
  public zoom = 1;
  public targetX = 0;
  public targetY = 0;
  public targetZoom = 1;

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
    ctx.translate(width / 2 + (shake?.ox ?? 0), height / 2 + (shake?.oy ?? 0));
    if (shake?.rot) {
      ctx.rotate(shake.rot);
    }
    ctx.scale(z, z);
    ctx.translate(-width / 2 - this.x, -height / 2 - this.y);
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
}

export function renderHud(
  ctx: Canvas2DLike,
  state: HudRenderState,
  tokens: DesignTokens = DEFAULT_DESIGN_TOKENS,
): void {
  const { format, width, height, timeSec = 0 } = state;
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

  // 4. Level / Part Badge
  const badgeText = state.partBadge ?? state.levelBadgeText;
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

  // 6. Cyan-to-Orange Progress Bar with Hero Marker
  if (state.progress) {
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
