import { buildCanvasFont } from '../fonts';
import type {
  Canvas2DLike,
  SceneryRenderOptions,
  SceneryTheme,
  SceneryVariant,
} from '../types';
import { clamp, drawRoundedRect, hexToRgba } from '../utils/draw';

export const SCENERY_THEMES: readonly SceneryTheme[] = [
  'night_yard',
  'concrete_vault',
  'laser_lab',
  'gravity_chamber',
  'furnace_boiler',
  'treasure_vault',
  'sunny_village',
  'desert_pyramids',
  'ocean_harbor',
  'ancient_temple',
  'antarctica_ice',
  'volcano_lava',
  'neon_cyber_city',
  'deep_space_glass',
] as const;

export const SCENERY_VARIANTS: readonly SceneryVariant[] = [
  'brick_workshop',
  'cozy_living_room',
  'rainy_suburb',
  'party_room',
  'prison_cell',
  'picnic_meadow',
  'underground_cavern',
  'underground_shaft',
  'crystal_cavern',
  'lava_core',
  'moon_surface',
  'cozy_garden',
] as const;

export interface SceneryThemeMeta {
  id: SceneryTheme;
  labelVi: string;
  labelEn: string;
  category: 'industrial' | 'world' | 'fantasy_scifi';
}

export const SCENERY_THEME_CATALOG: readonly SceneryThemeMeta[] = [
  { id: 'night_yard', labelVi: 'Sân vườn đêm trăng sáng', labelEn: 'Moonlit Night Yard', category: 'world' },
  { id: 'concrete_vault', labelVi: 'Hầm bê tông bảo mật', labelEn: 'Concrete Security Vault', category: 'industrial' },
  { id: 'laser_lab', labelVi: 'Phòng thí nghiệm Laser', labelEn: 'High-Tech Laser Lab', category: 'industrial' },
  { id: 'gravity_chamber', labelVi: 'Phòng phản trọng lực tím', labelEn: 'Purple Gravity Chamber', category: 'industrial' },
  { id: 'furnace_boiler', labelVi: 'Lò lửa & ống áp suất', labelEn: 'Industrial Fire Furnace', category: 'industrial' },
  { id: 'treasure_vault', labelVi: 'Kho báu núi vàng & đá quý', labelEn: 'Golden Treasure Vault', category: 'industrial' },
  { id: 'sunny_village', labelVi: 'Làng quê nắng đẹp mây trôi', labelEn: 'Sunny Cartoon Village', category: 'world' },
  { id: 'desert_pyramids', labelVi: 'Sa mạc Kim Tự Tháp hoàng hôn', labelEn: 'Sunset Desert Pyramids', category: 'world' },
  { id: 'ocean_harbor', labelVi: 'Bến cảng đại dương phản chiếu', labelEn: 'Ocean Harbor Skyline', category: 'world' },
  { id: 'ancient_temple', labelVi: 'Đền đá cổ bậc thang', labelEn: 'Ancient Stone Temple', category: 'world' },
  { id: 'antarctica_ice', labelVi: 'Băng cực Nam Cực tuyết rơi', labelEn: 'Antarctica Glacier Ice', category: 'world' },
  { id: 'volcano_lava', labelVi: 'Núi lửa dung nham rực cháy', labelEn: 'Molten Lava Volcano', category: 'fantasy_scifi' },
  { id: 'neon_cyber_city', labelVi: 'Thành phố đêm Cyberpunk', labelEn: 'Neon Cyber City', category: 'fantasy_scifi' },
  { id: 'deep_space_glass', labelVi: 'Vũ trụ tinh vân & sàn kính', labelEn: 'Deep Space Reflective Floor', category: 'fantasy_scifi' },
] as const;

export function isIndustrialScenery(theme: SceneryTheme): boolean {
  return (
    theme === 'concrete_vault' ||
    theme === 'laser_lab' ||
    theme === 'gravity_chamber' ||
    theme === 'furnace_boiler'
  );
}

/**
 * 3-Tier Outline Hierarchy Tokens:
 * - Far layer: 0px outlines (desaturated atmospheric haze fills only)
 * - Midground layer: muted colored dark-value ink (1.5-2.5px at 1080p) — never pure #0B0C10
 * - Foreground interactive layer: bold #0B0C10 reserved for characters & active props
 */
export const DEPTH_INK = {
  wood: '#3E2723',
  brick: '#3B2218',
  foliage: '#1B4332',
  foliageNight: '#122922',
  concrete: '#263238',
  steel: '#1E293B',
  sandstone: '#5D4037',
  limestone: '#4A4338',
  ice: '#2C5282',
  volcano: '#2B110E',
  plum: '#2D1B4E',
  cyber: '#1E1B4B',
  gold: '#5C3A0B',
  nightHouse: '#1F243A',
  cavern: '#1C202E',
  foregroundProp: '#0B0C10',
} as const;

export interface StageMetrics {
  w: number;
  h: number;
  bleed: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  fullW: number;
  fullH: number;
  floorY: number;
  stageDepth: number;
  horizonY: number;
  scale: number;
  midStroke: number;
  fineStroke: number;
  isPortrait: boolean;
  t: number;
  camX: number;
  camY: number;
}

export function computeStageMetrics(
  w: number,
  h: number,
  floorY: number,
  opts: SceneryRenderOptions,
): StageMetrics {
  const safeW = Math.max(1, Number.isFinite(w) ? w : 1920);
  const safeH = Math.max(1, Number.isFinite(h) ? h : 1080);
  const bleed = Number.isFinite(opts.bleedPx) ? clamp(opts.bleedPx!, 0, 512) : 0;
  const isPortrait = safeH > safeW;
  const scale = clamp(Math.min(safeW, safeH) / 1080, 0.25, 1.5);
  const rawDepth = safeH * (isPortrait ? 0.048 : 0.068);
  const minDepth = Math.max(8, safeH * 0.045);
  const stageDepth = clamp(rawDepth, minDepth, 92);
  const horizonY = clamp(floorY - stageDepth, safeH * 0.14, floorY - Math.min(8, stageDepth * 0.5));
  const midStroke = clamp(2.1 * scale, 1.15, 2.5);
  const fineStroke = clamp(1.35 * scale, 0.85, 1.8);

  return {
    w: safeW,
    h: safeH,
    bleed,
    x0: -bleed,
    y0: -bleed,
    x1: safeW + bleed,
    y1: safeH + bleed,
    fullW: safeW + bleed * 2,
    fullH: safeH + bleed * 2,
    floorY,
    stageDepth,
    horizonY,
    scale,
    midStroke,
    fineStroke,
    isPortrait,
    t: Number.isFinite(opts.timeSec) ? opts.timeSec : 0,
    camX: Number.isFinite(opts.cameraX) ? opts.cameraX! : 0,
    camY: Number.isFinite(opts.cameraY) ? opts.cameraY! : 0,
  };
}

export function wrapMod(val: number, period: number): number {
  if (!Number.isFinite(val) || !Number.isFinite(period) || period <= 0) {
    return 0;
  }
  return ((val % period) + period) % period;
}

export function blendHex(hexA: string, hexB: string, factor: number): string {
  const f = clamp(factor, 0, 1);
  const parse = (hex: string): [number, number, number] => {
    const c = hex.replace(/^#/, '');
    if (c.length !== 6) return [128, 128, 128];
    return [
      parseInt(c.slice(0, 2), 16),
      parseInt(c.slice(2, 4), 16),
      parseInt(c.slice(4, 6), 16),
    ];
  };
  const [r1, g1, b1] = parse(hexA);
  const [r2, g2, b2] = parse(hexB);
  const r = Math.round(r1 + (r2 - r1) * f);
  const g = Math.round(g1 + (g2 - g1) * f);
  const b = Math.round(b1 + (b2 - b1) * f);
  const toHex = (n: number): string => clamp(n, 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function drawVerticalGradient(
  ctx: Canvas2DLike,
  x: number,
  y: number,
  w: number,
  h: number,
  stops: ReadonlyArray<readonly [number, string]>,
): void {
  if (w <= 0 || h <= 0) return;
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  for (const [offset, color] of stops) {
    grad.addColorStop(clamp(offset, 0, 1), color);
  }
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);
}

export function drawRadialGlow(
  ctx: Canvas2DLike,
  x: number,
  y: number,
  innerR: number,
  outerR: number,
  colorHex: string,
  innerAlpha: number,
  midAlpha = innerAlpha * 0.35,
): void {
  if (outerR <= 0 || innerAlpha <= 0.001) return;
  const r0 = Math.max(0, Math.min(innerR, outerR * 0.95));
  const grad = ctx.createRadialGradient(x, y, r0, x, y, outerR);
  grad.addColorStop(0, hexToRgba(colorHex, innerAlpha));
  grad.addColorStop(0.5, hexToRgba(colorHex, midAlpha));
  grad.addColorStop(1, hexToRgba(colorHex, 0));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, outerR, 0, Math.PI * 2);
  ctx.fill();
}

export function drawSparkleStar(
  ctx: Canvas2DLike,
  x: number,
  y: number,
  r: number,
  color: string,
): void {
  if (r <= 0.5) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + r * 0.14, y - r * 0.14, x + r, y);
  ctx.quadraticCurveTo(x + r * 0.14, y + r * 0.14, x, y + r);
  ctx.quadraticCurveTo(x - r * 0.14, y + r * 0.14, x - r, y);
  ctx.quadraticCurveTo(x - r * 0.14, y - r * 0.14, x, y - r);
  ctx.closePath();
  ctx.fill();
}

/**
 * Subtle diegetic riveted industrial corner plaque (replaces giant centered wall stencil text).
 * Font size is strictly capped at <= 14px and tucked cleanly in an upper wall bay.
 */
export function drawDiegeticWallPlaque(
  ctx: Canvas2DLike,
  m: StageMetrics,
  label: string | undefined,
  accentHex = '#F59E0B',
): void {
  if (!label) return;
  const trimmed = label.trim().slice(0, 28).toUpperCase();
  if (trimmed.length === 0) return;

  const fontSize = Math.min(14, Math.max(9, Math.round(13 * m.scale)));
  const padX = Math.max(8, 12 * m.scale);
  const plateH = Math.max(20, fontSize + 10);
  const plateW = clamp(trimmed.length * fontSize * 0.66 + padX * 2 + 12, 76, Math.min(260, m.w * 0.34));
  const px = clamp(m.w * 0.20 + m.camX * 0.18, m.w * 0.16, m.w * 0.28);
  const py = Math.max(m.h * 0.175, m.horizonY * 0.26);

  ctx.save();
  drawRoundedRect(ctx, px, py, plateW, plateH, 5);
  ctx.fillStyle = 'rgba(20, 27, 39, 0.72)';
  ctx.fill();
  ctx.strokeStyle = DEPTH_INK.steel;
  ctx.lineWidth = Math.max(1, m.fineStroke);
  ctx.stroke();

  // Left accent bar & corner rivets
  ctx.fillStyle = accentHex;
  ctx.fillRect(px + 3, py + 3, 4, plateH - 6);

  ctx.fillStyle = 'rgba(203, 213, 225, 0.55)';
  ctx.beginPath();
  ctx.arc(px + plateW - 6, py + 6, 1.8, 0, Math.PI * 2);
  ctx.arc(px + plateW - 6, py + plateH - 6, 1.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = buildCanvasFont('hud', fontSize, 800);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
  ctx.fillText(trimmed, px + padX + 2, py + plateH * 0.52, plateW - padX * 2 - 10);
  ctx.restore();
}

/**
 * Industrial stenciled level number painted onto bunker concrete / shaft walls.
 * Only draws when `levelStencil` is explicitly set (zero impact on existing scenes).
 */
export function drawStenciledLevelNumber(
  ctx: Canvas2DLike,
  m: StageMetrics,
  levelStencil: string | number | undefined,
): void {
  if (levelStencil === undefined || levelStencil === null) return;
  const text = String(levelStencil).trim().slice(0, 6).toUpperCase();
  if (text.length === 0) return;

  const sx = m.w * 0.5 - m.camX * 0.3;
  const sy = m.horizonY * 0.54;
  const fontSize = clamp(104 * m.scale, 38, 128);

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = buildCanvasFont('display', fontSize, 800);

  // Subtle weathered stencil frame brackets
  const boxW = clamp(text.length * fontSize * 0.68 + 36 * m.scale, 86 * m.scale, 280 * m.scale);
  const boxH = fontSize * 1.15;
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.22)';
  ctx.lineWidth = Math.max(2, 4 * m.scale);
  const bx = sx - boxW * 0.5;
  const by = sy - boxH * 0.5;
  const brk = 16 * m.scale;
  ctx.beginPath();
  ctx.moveTo(bx + brk, by);
  ctx.lineTo(bx, by);
  ctx.lineTo(bx, by + brk);
  ctx.moveTo(bx + boxW - brk, by);
  ctx.lineTo(bx + boxW, by);
  ctx.lineTo(bx + boxW, by + brk);
  ctx.moveTo(bx, by + boxH - brk);
  ctx.lineTo(bx, by + boxH);
  ctx.lineTo(bx + brk, by + boxH);
  ctx.moveTo(bx + boxW - brk, by + boxH);
  ctx.lineTo(bx + boxW, by + boxH);
  ctx.lineTo(bx + boxW, by + boxH - brk);
  ctx.stroke();

  // Painted shadow & matte stencil pigment
  ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
  ctx.fillText(text, sx + 3 * m.scale, sy + 4 * m.scale);
  ctx.fillStyle = 'rgba(226, 232, 240, 0.32)';
  ctx.fillText(text, sx, sy);

  // Stencil cut bridge slit across middle for authentic spray-stencil look
  ctx.fillStyle = 'rgba(43, 51, 63, 0.42)';
  ctx.fillRect(bx + 6 * m.scale, sy - 2 * m.scale, boxW - 12 * m.scale, Math.max(2, 4 * m.scale));
  ctx.restore();
}

