import { drawRadialSunburst, drawVerticalGradientBg } from './CameraAndHUD';
import { CharacterRig } from './CharacterRig';
import { DEFAULT_DESIGN_TOKENS } from './designTokens';
import { buildCanvasFont, DISPLAY_FONT_FAMILY, registerNodeFonts } from './fonts';
import {
  drawContactShadow,
  drawFloorReflection,
  drawSceneryBackground,
  drawSceneryForeground,
} from './SceneryEngine';
import type { Canvas2DLike, DesignTokens, EpisodeConfig, PropId, SceneryTheme } from './types';
import { drawOutlinedText, drawRoundedRect, fitTextSize, hexToRgba } from './utils/draw';
import { drawProp } from './VectorProps';

export const THUMBNAIL_WIDTH = 1280;
export const THUMBNAIL_HEIGHT = 720;

export function renderThumbnailToCanvas(
  ctx: Canvas2DLike,
  config: EpisodeConfig,
  tokens: DesignTokens = DEFAULT_DESIGN_TOKENS,
): void {
  const w = THUMBNAIL_WIDTH;
  const h = THUMBNAIL_HEIGHT;
  const layout = config.thumbnail.layout ?? 'vault_confrontation';
  const accentProp = (config.thumbnail.accentProp ?? config.characters.hero.favoriteProp ?? 'vault_door') as PropId;
  const headline = (config.thumbnail.headline || config.hookText || config.title).trim().toUpperCase();

  const heroRig = new CharacterRig(config.characters.hero, config.seed + 11, tokens);
  const villainRig = new CharacterRig(config.characters.villain, config.seed + 29, tokens);

  if (layout === 'split_panic') {
    // Left CCTV security terminal housing upgraded concrete_vault vs Right red radial sunburst Villain panic!
    drawVerticalGradientBg(ctx, w * 0.5, h, '#102442', '#07101E');

    // Right dramatic red sunburst panel
    ctx.save();
    ctx.beginPath();
    ctx.rect(w * 0.5, 0, w * 0.5, h);
    ctx.clip();
    drawRadialSunburst(
      ctx,
      w * 0.75,
      h * 0.52,
      w * 0.65,
      tokens.palette.splitRayDark,
      tokens.palette.splitRayBright,
      0.15,
      16,
    );
    ctx.restore();

    // Left CCTV monitor frame with clipped upgraded concrete_vault interior + foreground framing
    const monX = 44;
    const monY = 174;
    const monW = w * 0.43;
    const monH = h - 220;

    ctx.save();
    drawRoundedRect(ctx, monX, monY, monW, monH, 22);
    ctx.clip();

    ctx.save();
    ctx.translate(monX, monY);
    const monOpts = {
      timeSec: 1.2,
      floorYRatio: 0.78,
      accentColor: '#F5C419',
      seed: config.seed + 19,
    };
    const monFloorY = drawSceneryBackground(ctx, monW, monH, 'concrete_vault', monOpts);

    // Subtle cool blue CCTV monitor tint & scanlines
    ctx.fillStyle = 'rgba(14, 34, 66, 0.28)';
    ctx.fillRect(0, 0, monW, monH);
    ctx.fillStyle = 'rgba(147, 197, 253, 0.08)';
    for (let sy = 0; sy < monH; sy += 8) {
      ctx.fillRect(0, sy, monW, 2);
    }

    drawContactShadow(ctx, monW * 0.34, monFloorY, 82, 0, { tintHex: '#0F172A', lightDirX: -0.25 });
    drawProp(ctx, accentProp, { x: monW * 0.34, y: monFloorY - 82, size: 174, timeSec: 1.2, state: 0.25 });
    drawContactShadow(ctx, monW * 0.6, monFloorY, 88, 0, { tintHex: '#0F172A', lightDirX: -0.25 });
    drawFloorReflection(ctx, monW * 0.6, monFloorY, 78, config.characters.hero.palette.bodyMid, {
      timeSec: 1.2,
      alpha: 0.22,
    });
    heroRig.render(ctx, {
      x: monW * 0.6,
      y: monFloorY - 94,
      radius: 86,
      overrideExpression: config.thumbnail.heroExpression,
      lookAt: { x: monW * 1.4, y: monFloorY - 104 },
    });

    drawSceneryForeground(ctx, monW, monH, 'concrete_vault', monOpts);

    // Red security target reticle locked onto Hero
    ctx.strokeStyle = '#EC2926';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(monW * 0.6, monFloorY - 94, 114, 0, Math.PI * 2);
    ctx.stroke();

    // REC indicator top-left of monitor
    ctx.fillStyle = '#EC2926';
    ctx.beginPath();
    ctx.arc(28, 28, 9, 0, Math.PI * 2);
    ctx.fill();
    drawOutlinedText(ctx, 'REC CAM-01', 46, 28, {
      font: buildCanvasFont('hud', 22, 800),
      fillStyle: '#FFFFFF',
      strokeStyle: '#0B0C10',
      lineWidth: 5,
      align: 'left',
    });
    ctx.restore();
    ctx.restore();

    // Monitor outer crisp steel-blue bezel
    ctx.save();
    drawRoundedRect(ctx, monX, monY, monW, monH, 22);
    ctx.strokeStyle = '#93C5FD';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.restore();

    // Center comic divider
    ctx.fillStyle = '#0B0C10';
    ctx.fillRect(w * 0.5 - 9, 0, 18, h);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(w * 0.5 - 2, 0, 4, h);

    // Giant Panicked Villain on Right (kept clearly below top headline and away from bottom-right duration pill)
    villainRig.render(ctx, {
      x: w * 0.74,
      y: h * 0.57,
      radius: 152,
      overrideExpression: config.thumbnail.villainExpression,
      lookAt: { x: w * 0.25, y: h * 0.52 },
    });
  } else if (layout === 'world_action') {
    // Rich upgraded cartoon world backdrop (ocean_harbor / sunny_village) + dynamic central action prop
    const worldTheme: SceneryTheme =
      accentProp === 'earth_globe' || accentProp === 'parachute' || accentProp === 'missile'
        ? 'ocean_harbor'
        : 'sunny_village';
    const worldOpts = {
      timeSec: 1.8,
      floorYRatio: 0.82,
      seed: config.seed + 31,
    };
    const floorY = drawSceneryBackground(ctx, w, h, worldTheme, worldOpts);

    // Subtle sunlit radial focal spotlight behind central action prop
    const focalGlow = ctx.createRadialGradient(w * 0.54, h * 0.52, 32, w * 0.54, h * 0.52, 360);
    focalGlow.addColorStop(0, hexToRgba('#FEF08A', 0.44));
    focalGlow.addColorStop(0.6, hexToRgba('#38BDF8', 0.14));
    focalGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = focalGlow;
    ctx.fillRect(0, 0, w, h);

    const shadowTint = worldTheme === 'ocean_harbor' ? '#24180E' : '#1B4332';

    // Central luminous upgraded centerpiece prop
    drawContactShadow(ctx, w * 0.55, floorY, 165, 22, { tintHex: shadowTint, lightDirX: -0.3 });
    drawProp(ctx, accentProp, { x: w * 0.55, y: h * 0.56, size: 386, timeSec: 1.8 });
    if (accentProp === 'earth_globe') {
      drawProp(ctx, 'parachute', { x: w * 0.57, y: h * 0.34, size: 162, timeSec: 0.4 });
      drawProp(ctx, 'wooden_crate', { x: w * 0.57, y: h * 0.53, size: 128, timeSec: 0.4, label: 'ONE WAY ->' });
    }

    // Giant Villain bottom-left with biome-tinted grounded contact shadow
    drawContactShadow(ctx, w * 0.2, floorY, 165, 8, { tintHex: shadowTint, lightDirX: -0.3 });
    villainRig.render(ctx, {
      x: w * 0.2,
      y: h * 0.62,
      radius: 168,
      overrideExpression: config.thumbnail.villainExpression,
      lookAt: { x: w * 0.68, y: h * 0.46 },
    });

    // Hero raised cleanly upper-right (generous headroom below title & well above bottom-right duration pill!)
    drawContactShadow(ctx, w * 0.8, floorY, 118, Math.max(0, floorY - h * 0.46 - 118), {
      tintHex: shadowTint,
      lightDirX: -0.3,
    });
    heroRig.render(ctx, {
      x: w * 0.8,
      y: h * 0.46,
      radius: 118,
      overrideExpression: config.thumbnail.heroExpression,
      lookAt: { x: w * 0.2, y: h * 0.62 },
    });

    drawSceneryForeground(ctx, w, h, worldTheme, worldOpts);
  } else {
    // vault_confrontation: upgraded concrete_vault or treasure_vault + 3D metallic vault door + floor reflection!
    const isTreasure =
      accentProp === 'star_donut' ||
      accentProp === 'birthday_cake' ||
      accentProp === 'heart' ||
      /TREASURE|SECRET|GOLD|RICH/.test(headline);
    const vaultTheme: SceneryTheme = isTreasure ? 'treasure_vault' : 'concrete_vault';
    const vaultOpts = {
      timeSec: 0.5,
      floorYRatio: 0.82,
      accentColor: '#F59E0B',
      seed: config.seed + 7,
    };
    const floorY = drawSceneryBackground(ctx, w, h, vaultTheme, vaultOpts);

    // Warm golden backlight glow behind centerpiece so Hero & Villain pop at small mobile sizes
    const glow = ctx.createRadialGradient(w * 0.48, h * 0.54, 40, w * 0.48, h * 0.54, 440);
    glow.addColorStop(0, hexToRgba('#FFD166', 0.48));
    glow.addColorStop(0.55, hexToRgba('#F59E0B', 0.18));
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    const shadowTint = isTreasure ? '#1E1108' : '#0F172A';

    // Massive upgraded 3D metallic vault door / centerpiece + subtle floor bounce reflection
    const showDualVaultAndAccent = accentProp !== 'vault_door' && /VAULT/.test(headline);
    drawContactShadow(ctx, w * 0.47, floorY, 185, 0, { tintHex: shadowTint, lightDirX: 0 });
    drawFloorReflection(ctx, w * 0.47, floorY, 165, '#F59E0B', { timeSec: 0.5, alpha: 0.2 });
    if (showDualVaultAndAccent) {
      drawProp(ctx, 'vault_door', { x: w * 0.47, y: h * 0.55, size: 410, timeSec: 0.5, state: 0.38 });
      drawProp(ctx, accentProp, { x: w * 0.47, y: floorY - 84, size: 176, timeSec: 0.5, state: 0.65 });
    } else {
      drawProp(ctx, accentProp, { x: w * 0.47, y: h * 0.54, size: 424, timeSec: 0.5, state: 0.35 });
    }

    // Giant Angry Villain bottom-left + grounded shadow & subtle rim reflection
    drawContactShadow(ctx, w * 0.21, floorY, 172, 8, { tintHex: shadowTint, lightDirX: 0.2 });
    drawFloorReflection(ctx, w * 0.21, floorY, 152, config.characters.villain.palette.glowColor ?? '#FF2A7A', {
      timeSec: 0.5,
      alpha: 0.22,
    });
    villainRig.render(ctx, {
      x: w * 0.21,
      y: h * 0.62,
      radius: 166,
      overrideExpression: config.thumbnail.villainExpression,
      lookAt: { x: w * 0.78, y: h * 0.52 },
    });

    // Giant Surprised Hero center-right (cleared cleanly below top headline & above bottom-right duration pill)
    const heroY = h * 0.53;
    const heroR = 136;
    const heroAlt = Math.max(0, floorY - heroY - heroR);
    drawContactShadow(ctx, w * 0.78, floorY, heroR, heroAlt, { tintHex: shadowTint, lightDirX: -0.2 });
    drawFloorReflection(ctx, w * 0.78, floorY, heroR * 0.88, config.characters.hero.palette.bodyMid, {
      timeSec: 0.5,
      altitude: heroAlt,
      alpha: 0.24,
    });
    heroRig.render(ctx, {
      x: w * 0.78,
      y: heroY,
      radius: heroR,
      overrideExpression: config.thumbnail.heroExpression,
      lookAt: { x: w * 0.21, y: h * 0.62 },
    });

    drawSceneryForeground(ctx, w, h, vaultTheme, vaultOpts);
  }

  // Top Bold Chunky Gold-Orange Comic Headline (2-4 punchy words, strict top safe zone)
  const maxTextW = w - 120;
  const fontSize = fitTextSize(ctx, headline, maxTextW, DISPLAY_FONT_FAMILY, 118, 44, 800);
  const titleGrad = ctx.createLinearGradient(0, 32, 0, 32 + fontSize * 1.15);
  titleGrad.addColorStop(0, tokens.palette.titleGoldTop);
  titleGrad.addColorStop(0.55, tokens.palette.titleGoldMid);
  titleGrad.addColorStop(1, tokens.palette.titleGoldBottom);

  drawOutlinedText(ctx, headline, w * 0.5, 96, {
    font: buildCanvasFont('display', fontSize, 800),
    fillStyle: titleGrad,
    strokeStyle: tokens.palette.outlineDark,
    lineWidth: Math.max(12, fontSize * 0.2),
    extrudeOffsetY: Math.max(7, fontSize * 0.1),
    extrudeColor: '#0B0C10',
    maxWidth: maxTextW,
  });
}

export async function renderThumbnailPngBuffer(
  config: EpisodeConfig,
  tokens: DesignTokens = DEFAULT_DESIGN_TOKENS,
): Promise<Uint8Array> {
  await registerNodeFonts();
  const canvasMod = (await import(/* @vite-ignore */ '@napi-rs/' + 'canvas')) as {
    createCanvas: (w: number, h: number) => {
      getContext: (type: '2d') => Canvas2DLike;
      encode: (format: 'png') => Promise<Buffer>;
      toBuffer?: (mime: 'image/png') => Buffer;
    };
  };

  const canvas = canvasMod.createCanvas(THUMBNAIL_WIDTH, THUMBNAIL_HEIGHT);
  const ctx = canvas.getContext('2d');
  renderThumbnailToCanvas(ctx, config, tokens);

  const buf = typeof canvas.encode === 'function' ? await canvas.encode('png') : canvas.toBuffer!('image/png');
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
}
