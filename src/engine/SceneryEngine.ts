import { createSeededRandom, hashSeed } from './prng';
import {
  type ContactShadowOptions,
  drawContactShadow,
  drawFloorReflection,
  drawSceneryForeground,
  type FloorReflectionOptions,
} from './scenery/lighting';
import { drawHazardStripe, drawPerspectiveFloor } from './scenery/materials';
import {
  computeStageMetrics,
  drawSparkleStar,
  drawStenciledLevelNumber,
  drawVerticalGradient,
  isIndustrialScenery,
  SCENERY_THEME_CATALOG,
  SCENERY_THEMES,
  SCENERY_VARIANTS,
  type SceneryThemeMeta,
  wrapMod,
} from './scenery/paletteAndDepth';
import {
  renderConcreteVault,
  renderFurnaceBoiler,
  renderGravityChamber,
  renderLaserLab,
  renderTreasureVault,
} from './scenery/themesIndustrial';
import { renderSceneryVariant } from './scenery/themesInteriorVariants';
import {
  renderAncientTemple,
  renderAntarcticaIce,
  renderDesertPyramids,
  renderNightYard,
  renderOceanHarbor,
  renderSunnyVillage,
} from './scenery/themesOutdoor';
import {
  renderDeepSpaceGlass,
  renderNeonCyberCity,
  renderVolcanoLava,
} from './scenery/themesSciFi';
import type {
  Canvas2DLike,
  SceneTransitionKind,
  SceneryRenderOptions,
  SceneryTheme,
  WeatherType,
} from './types';
import { clamp, lerp } from './utils/draw';

export {
  drawContactShadow,
  drawFloorReflection,
  drawHazardStripe,
  drawSceneryForeground,
  drawStenciledLevelNumber,
  isIndustrialScenery,
  SCENERY_THEME_CATALOG,
  SCENERY_THEMES,
  SCENERY_VARIANTS,
  type ContactShadowOptions,
  type FloorReflectionOptions,
  type SceneryThemeMeta,
};

const OUTLINE = '#0B0C10';

function easeOutCubic(t: number): number {
  const c = clamp(t, 0, 1);
  return 1 - Math.pow(1 - c, 3);
}

// === Main Scenery Dispatcher ===

export function drawSceneryBackground(
  ctx: Canvas2DLike,
  w: number,
  h: number,
  theme: SceneryTheme,
  opts: SceneryRenderOptions,
): number {
  const safeH = Math.max(1, Number.isFinite(h) ? h : 1080);
  const floorY = safeH * clamp(opts.floorYRatio ?? 0.78, 0.25, 0.94);
  const m = computeStageMetrics(w, safeH, floorY, opts);
  const rngKey = opts.variant ? `variant_${opts.variant}` : theme;
  const rng = createSeededRandom(hashSeed(opts.seed ?? 101, rngKey));

  ctx.save();
  if (opts.variant) {
    renderSceneryVariant(ctx, m, opts.variant, opts, rng);
  } else {
    switch (theme) {
      case 'night_yard':
        renderNightYard(ctx, m, opts, rng);
        break;
      case 'concrete_vault':
        renderConcreteVault(ctx, m, opts, rng);
        break;
      case 'laser_lab':
        renderLaserLab(ctx, m, opts, rng);
        break;
      case 'gravity_chamber':
        renderGravityChamber(ctx, m, opts, rng);
        break;
      case 'furnace_boiler':
        renderFurnaceBoiler(ctx, m, opts, rng);
        break;
      case 'treasure_vault':
        renderTreasureVault(ctx, m, opts, rng);
        break;
      case 'sunny_village':
        renderSunnyVillage(ctx, m, opts, rng);
        break;
      case 'desert_pyramids':
        renderDesertPyramids(ctx, m, opts, rng);
        break;
      case 'ocean_harbor':
        renderOceanHarbor(ctx, m, opts, rng);
        break;
      case 'ancient_temple':
        renderAncientTemple(ctx, m, opts, rng);
        break;
      case 'antarctica_ice':
        renderAntarcticaIce(ctx, m, opts, rng);
        break;
      case 'volcano_lava':
        renderVolcanoLava(ctx, m, opts, rng);
        break;
      case 'neon_cyber_city':
        renderNeonCyberCity(ctx, m, opts, rng);
        break;
      case 'deep_space_glass':
        renderDeepSpaceGlass(ctx, m, opts, rng);
        break;
    }
  }

  // Optional reflective floor glass overlay when requested explicitly on non-reflective themes
  if (
    opts.reflectiveFloor &&
    !opts.variant &&
    theme !== 'deep_space_glass' &&
    theme !== 'neon_cyber_city'
  ) {
    ctx.globalAlpha = 0.48;
    drawPerspectiveFloor(ctx, m, 'space_glass', {
      seed: opts.seed ?? 101,
      accentColor: opts.accentColor ?? '#38BDF8',
    });
  }

  ctx.restore();
  return floorY;
}

// === Foreground Weather Layer ===

export function drawWeatherOverlay(
  ctx: Canvas2DLike,
  w: number,
  h: number,
  weather: WeatherType,
  timeSec: number,
  seed = 101,
): void {
  if (weather === 'clear') return;

  const rng = createSeededRandom(hashSeed(seed, `weather_${weather}`));
  ctx.save();

  if (weather === 'rain' || weather === 'storm') {
    const isStorm = weather === 'storm';
    const count = isStorm ? 96 : 60;
    const windDx = isStorm ? -28 : -15;
    const dropLen = isStorm ? 52 : 38;
    const fallSpeed = isStorm ? 1280 : 980;

    // Storm lightning flash + crisp layered forked lightning bolt (zero blur API calls!)
    if (isStorm) {
      const cycle = wrapMod(timeSec, 3.6);
      if (cycle < 0.22) {
        const flashAlpha = Math.sin((cycle / 0.22) * Math.PI) * 0.34;
        ctx.fillStyle = `rgba(224, 242, 254, ${flashAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);

        const boltX = w * (0.28 + 0.44 * rng.next());
        const traceBolt = (): void => {
          ctx.beginPath();
          ctx.moveTo(boltX, 0);
          ctx.lineTo(boltX - 24, h * 0.14);
          ctx.lineTo(boltX + 12, h * 0.22);
          ctx.lineTo(boltX - 18, h * 0.38);
        };
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        traceBolt();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 16;
        ctx.stroke();
        traceBolt();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 5;
        ctx.stroke();
      }
    }

    // Two batched depth layers of crisp slanted rain streaks
    ctx.lineCap = 'round';
    const nearDrops: number[] = [];
    const farDrops: number[] = [];
    for (let i = 0; i < count; i += 1) {
      const layer = i % 2;
      const spd = fallSpeed * (layer === 0 ? 1.15 : 0.8);
      const baseX = rng.range(0, w + 160);
      const baseY = rng.range(0, h + 160);
      const x = wrapMod(baseX + timeSec * windDx * 14, w + 140) - 70;
      const y = wrapMod(baseY + timeSec * spd, h + 140) - 70;
      const dy = dropLen * (layer === 0 ? 1 : 0.75);
      if (layer === 0) nearDrops.push(x, y, x + windDx, y + dy);
      else farDrops.push(x, y, x + windDx, y + dy);
    }

    ctx.strokeStyle = 'rgba(147, 197, 253, 0.42)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i < farDrops.length; i += 4) {
      ctx.moveTo(farDrops[i]!, farDrops[i + 1]!);
      ctx.lineTo(farDrops[i + 2]!, farDrops[i + 3]!);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(186, 230, 253, 0.72)';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    for (let i = 0; i < nearDrops.length; i += 4) {
      ctx.moveTo(nearDrops[i]!, nearDrops[i + 1]!);
      ctx.lineTo(nearDrops[i + 2]!, nearDrops[i + 3]!);
    }
    ctx.stroke();

    // Animated raindrop ground splashes along lower horizon band
    const splashCount = isStorm ? 18 : 12;
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.6)';
    ctx.lineWidth = 2;
    for (let s = 0; s < splashCount; s += 1) {
      const life = wrapMod(timeSec * 3.2 + rng.range(0, 1), 1);
      const sx = rng.range(w * 0.05, w * 0.95);
      const sy = h * rng.range(0.7, 0.86);
      const sr = 4 + life * 16;
      ctx.globalAlpha = 1 - life;
      ctx.beginPath();
      ctx.ellipse(sx, sy, sr, sr * 0.32, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (weather === 'snow') {
    const count = 68;
    const nearFlakes: number[] = [];
    const farFlakes: number[] = [];
    const sparkleFlakes: number[] = [];

    for (let i = 0; i < count; i += 1) {
      const depth = i % 3;
      const speed = depth === 0 ? 135 : depth === 1 ? 95 : 65;
      const swayAmp = depth === 0 ? 34 : 22;
      const phase = rng.range(0, Math.PI * 2);
      const baseX = rng.range(0, w);
      const baseY = rng.range(0, h);
      const x = wrapMod(baseX + Math.sin(timeSec * 1.8 + phase) * swayAmp, w);
      const y = wrapMod(baseY + timeSec * speed, h + 40) - 20;
      const r = depth === 0 ? rng.range(4.5, 7.5) : rng.range(2.2, 4.4);
      if (depth === 0) {
        nearFlakes.push(x, y, r);
        if (i % 6 === 0) sparkleFlakes.push(x, y, r * 1.85);
      } else {
        farFlakes.push(x, y, r);
      }
    }

    ctx.fillStyle = 'rgba(224, 242, 254, 0.68)';
    ctx.beginPath();
    for (let i = 0; i < farFlakes.length; i += 3) {
      ctx.moveTo(farFlakes[i]! + farFlakes[i + 2]!, farFlakes[i + 1]!);
      ctx.arc(farFlakes[i]!, farFlakes[i + 1]!, farFlakes[i + 2]!, 0, Math.PI * 2);
    }
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.beginPath();
    for (let i = 0; i < nearFlakes.length; i += 3) {
      ctx.moveTo(nearFlakes[i]! + nearFlakes[i + 2]!, nearFlakes[i + 1]!);
      ctx.arc(nearFlakes[i]!, nearFlakes[i + 1]!, nearFlakes[i + 2]!, 0, Math.PI * 2);
    }
    ctx.fill();

    for (let i = 0; i < sparkleFlakes.length; i += 3) {
      drawSparkleStar(ctx, sparkleFlakes[i]!, sparkleFlakes[i + 1]!, sparkleFlakes[i + 2]!, 'rgba(255, 255, 255, 0.88)');
    }
  } else if (weather === 'confetti') {
    const palette = ['#FF3B5C', '#FFD166', '#38BDF8', '#4AE8C6', '#A855F7', '#FF9F1C'];
    const count = 64;
    for (let i = 0; i < count; i += 1) {
      const color = palette[i % palette.length]!;
      const speed = rng.range(120, 240);
      const sway = rng.range(18, 46);
      const phase = rng.range(0, Math.PI * 2);
      const x = wrapMod(rng.range(0, w) + Math.sin(timeSec * 2.4 + phase) * sway, w);
      const y = wrapMod(rng.range(0, h) + timeSec * speed, h + 60) - 30;
      const cw = rng.range(8, 15);
      const ch = rng.range(5, 10);
      const spin = timeSec * rng.range(3, 6) + phase;
      const flip = Math.max(0.22, Math.abs(Math.cos(spin)));

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(spin * 0.6);
      ctx.scale(1, flip);
      ctx.fillStyle = color;
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.6;
      ctx.fillRect(-cw * 0.5, -ch * 0.5, cw, ch);
      ctx.strokeRect(-cw * 0.5, -ch * 0.5, cw, ch);
      ctx.restore();
    }
  } else if (weather === 'night_stars') {
    for (let i = 0; i < 36; i += 1) {
      const sx = rng.range(w * 0.03, w * 0.97);
      const sy = rng.range(h * 0.04, h * 0.62);
      const phase = rng.range(0, Math.PI * 2);
      const pulse = 0.35 + 0.65 * Math.abs(Math.sin(timeSec * 2.6 + phase));
      const sr = rng.range(2.2, 6.5) * pulse;
      drawSparkleStar(ctx, sx, sy, sr, i % 4 === 0 ? '#FEF08A' : '#E0F2FE');
    }

    const shootPhase = wrapMod(timeSec, 4.2);
    if (shootPhase < 0.75) {
      const u = shootPhase / 0.75;
      const sx = lerp(w * 0.85, w * 0.35, u);
      const sy = lerp(h * 0.1, h * 0.34, u);
      const tail = ctx.createLinearGradient(sx, sy, sx + 95, sy - 46);
      tail.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
      tail.addColorStop(1, 'rgba(186, 230, 253, 0)');
      ctx.strokeStyle = tail;
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 95, sy - 46);
      ctx.stroke();
    }
  }

  ctx.restore();
}

// === Cinematic Scene Transitions ===

export function drawSceneTransition(
  ctx: Canvas2DLike,
  w: number,
  h: number,
  kind: SceneTransitionKind,
  progress: number,
  focusX = w * 0.5,
  focusY = h * 0.5,
): void {
  if (kind === 'none') return;
  const p = clamp(progress, 0, 1);
  if (p >= 0.999) return;

  ctx.save();
  if (kind === 'iris_wipe') {
    const maxR = Math.max(
      Math.hypot(focusX, focusY),
      Math.hypot(w - focusX, focusY),
      Math.hypot(focusX, h - focusY),
      Math.hypot(w - focusX, h - focusY),
    );
    const openR = maxR * easeOutCubic(p);

    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    if (openR > 1) {
      ctx.moveTo(focusX + openR, focusY);
      ctx.arc(focusX, focusY, openR, 0, Math.PI * 2);
    }
    ctx.fill('evenodd');

    if (openR > 2) {
      ctx.strokeStyle = '#FEE364';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(focusX, focusY, openR, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (kind === 'slide_pan') {
    const eased = easeOutCubic(p);
    const slant = Math.min(w * 0.14, 140);
    const leadX = lerp(w + slant, -slant, eased);

    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(leadX, 0);
    ctx.lineTo(leadX - slant, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(leadX, 0);
    ctx.lineTo(leadX - slant, h);
    ctx.stroke();

    ctx.strokeStyle = '#FEE364';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(leadX - 12, 0);
    ctx.lineTo(leadX - slant - 12, h);
    ctx.stroke();
  } else if (kind === 'flash_cut') {
    const alpha = Math.pow(1 - p, 1.75);
    const grad = ctx.createRadialGradient(focusX, focusY, 10, focusX, focusY, Math.hypot(w, h) * 0.75);
    grad.addColorStop(0, `rgba(255, 255, 255, ${clamp(alpha * 1.1, 0, 1).toFixed(3)})`);
    grad.addColorStop(0.6, `rgba(254, 240, 138, ${clamp(alpha * 0.85, 0, 1).toFixed(3)})`);
    grad.addColorStop(1, `rgba(255, 255, 255, ${clamp(alpha * 0.65, 0, 1).toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else if (kind === 'curtain_drop') {
    const smoothP = p * p * (3 - 2 * p);
    const curtainBottom = h * (1 - smoothP);
    if (curtainBottom > 1) {
      drawVerticalGradient(ctx, 0, 0, w, curtainBottom, [
        [0, '#7F1D1D'],
        [0.65, '#B91C1C'],
        [1, '#991B1B'],
      ]);

      const pleatW = clamp(w / 10, 54, 160);
      for (let px = 0; px < w; px += pleatW) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
        ctx.fillRect(px, 0, pleatW * 0.32, curtainBottom);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.fillRect(px + pleatW * 0.45, 0, pleatW * 0.2, curtainBottom);
      }

      ctx.fillStyle = '#FACC15';
      ctx.fillRect(0, curtainBottom - 16, w, 16);
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, curtainBottom);
      ctx.lineTo(w, curtainBottom);
      ctx.stroke();
    }
  }
  ctx.restore();
}
