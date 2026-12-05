import type {
  Canvas2DLike,
  SceneryRenderOptions,
  SceneryVariant,
  SeededRandom,
} from '../types';
import { clamp, drawRoundedRect, hexToRgba, lerp } from '../utils/draw';
import {
  drawDetailedCottage,
  drawFarmBarn,
  drawIndustrialLamp,
  drawOverheadTruss,
  drawPegboardAndBlueprint,
  drawWhitePicketFence,
} from './architecture';
import {
  drawGrassTuftsAndFlowers,
  drawLayeredBush,
  drawLayeredCartoonTree,
  drawPainterlyCloud,
} from './foliage';
import { drawVolumetricBeam } from './lighting';
import {
  drawBrickWall,
  drawConcreteWall,
  drawHazardStripe,
  drawPerspectiveFloor,
  drawWoodWainscotWall,
  STONE_BRICK_PALETTE,
  TERRACOTTA_BRICK_PALETTE,
} from './materials';
import {
  DEPTH_INK,
  drawDiegeticWallPlaque,
  drawRadialGlow,
  drawSparkleStar,
  drawStenciledLevelNumber,
  drawVerticalGradient,
  type StageMetrics,
  wrapMod,
} from './paletteAndDepth';

export function renderSceneryVariant(
  ctx: Canvas2DLike,
  m: StageMetrics,
  variant: SceneryVariant,
  opts: SceneryRenderOptions,
  rng: SeededRandom,
): void {
  switch (variant) {
    case 'brick_workshop':
      renderBrickWorkshop(ctx, m, opts);
      break;
    case 'cozy_living_room':
      renderCozyLivingRoom(ctx, m, opts);
      break;
    case 'rainy_suburb':
      renderRainySuburb(ctx, m, opts, rng);
      break;
    case 'party_room':
      renderPartyRoom(ctx, m, opts, rng);
      break;
    case 'prison_cell':
      renderPrisonCell(ctx, m, opts);
      break;
    case 'picnic_meadow':
      renderPicnicMeadow(ctx, m, opts, rng);
      break;
    case 'underground_cavern':
      renderUndergroundCavern(ctx, m, opts, rng);
      break;
    case 'underground_shaft':
      renderUndergroundShaft(ctx, m, opts);
      break;
    case 'crystal_cavern':
      renderCrystalCavern(ctx, m, opts, rng);
      break;
    case 'lava_core':
      renderLavaCore(ctx, m, opts, rng);
      break;
    case 'moon_surface':
      renderMoonSurface(ctx, m, opts, rng);
      break;
    case 'cozy_garden':
      renderCozyGarden(ctx, m, opts, rng);
      break;
  }
}

/**
 * VARIANT 1: BRICK WORKSHOP — Warm terracotta cel-shaded running-bond brick wall,
 * perforated pegboard with tools, pinned technical blue schematic poster,
 * hanging green enameled workshop lamp with warm light cone, sturdy workbench + red toolbox,
 * and 2.5D concrete studio floor w/ hazard border & hairline cracks!
 */
function renderBrickWorkshop(
  ctx: Canvas2DLike,
  m: StageMetrics,
  opts: SceneryRenderOptions,
): void {
  const { x0, y0, fullW, horizonY, scale, t, camX, w } = m;

  // Batched running-bond terracotta brick wall (4 color buckets + grime AO + mortar cracks!)
  drawBrickWall(ctx, x0, y0, fullW, horizonY - y0 + 12, opts.seed ?? 101, scale, TERRACOTTA_BRICK_PALETTE, camX * 0.42);

  // Dark steel ceiling beam rail
  drawOverheadTruss(ctx, x0, fullW, y0, clamp(34 * scale, 15, 42), scale, '#1F1B1A');

  // Perforated tan pegboard w/ hung tools + pinned blue technical blueprint schematic
  const propShift = camX * 0.42;
  const pegW = clamp(210 * scale, 90, 255);
  const pegH = clamp(150 * scale, 66, 185);
  const bpW = clamp(168 * scale, 74, 205);
  const bpH = clamp(148 * scale, 64, 180);
  const wallPropY = horizonY - clamp(265 * scale, 118, 320);

  drawPegboardAndBlueprint(
    ctx,
    w * 0.14 - propShift * 0.35,
    wallPropY,
    pegW,
    pegH,
    w * 0.56 - propShift * 0.35,
    wallPropY + 8 * scale,
    bpW,
    bpH,
    scale,
  );

  // Sturdy wooden workshop bench + red metal toolbox on right wall
  const benchW = clamp(210 * scale, 90, 255);
  const benchH = clamp(92 * scale, 40, 112);
  const benchX = w * 0.84 - propShift * 0.35;
  const benchTop = horizonY + 8 * scale - benchH;

  // Bench legs
  ctx.fillStyle = '#5C3A21';
  ctx.strokeStyle = DEPTH_INK.wood;
  ctx.lineWidth = m.midStroke;
  ctx.fillRect(benchX - benchW * 0.44, benchTop + 12 * scale, 14 * scale, benchH - 10 * scale);
  ctx.strokeRect(benchX - benchW * 0.44, benchTop + 12 * scale, 14 * scale, benchH - 10 * scale);
  ctx.fillRect(benchX + benchW * 0.44 - 14 * scale, benchTop + 12 * scale, 14 * scale, benchH - 10 * scale);
  ctx.strokeRect(benchX + benchW * 0.44 - 14 * scale, benchTop + 12 * scale, 14 * scale, benchH - 10 * scale);
  // Bench thick tabletop
  drawRoundedRect(ctx, benchX - benchW * 0.5, benchTop, benchW, 18 * scale, 3 * scale);
  ctx.fillStyle = '#B87A42';
  ctx.fill();
  ctx.stroke();

  // Red metal toolbox sitting on bench
  const tbW = benchW * 0.42;
  const tbH = benchH * 0.38;
  drawRoundedRect(ctx, benchX - tbW * 0.65, benchTop - tbH, tbW, tbH, 4 * scale);
  ctx.fillStyle = '#DC2626';
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(benchX - tbW * 0.22, benchTop - tbH * 0.62, tbW * 0.24, 5 * scale);

  // Iconic Hanging Green Enameled Workshop Dome Lamps with warm volumetric cones!
  const sway = Math.sin(t * 1.2) * 0.025;
  drawIndustrialLamp(ctx, w * 0.28, y0 + 18 * scale, horizonY * 0.22, scale, '#166534', m.floorY, sway, '#FEF08A', 0.22);
  drawIndustrialLamp(ctx, w * 0.72, y0 + 18 * scale, horizonY * 0.22, scale, '#166534', m.floorY, -sway, '#FEF08A', 0.2);

  drawDiegeticWallPlaque(ctx, m, opts.roomLabel, '#F5C419');

  // 2.5D concrete studio floor with diagonal yellow-black hazard border & floor cracks
  drawPerspectiveFloor(ctx, m, 'concrete_tiles', {
    seed: opts.seed ?? 101,
    baseboardHex: '#3B2820',
    withGrate: false,
    withHazardEdge: true,
  });
}

/**
 * VARIANT 2: COZY LIVING ROOM — Warm cream striped wallpaper + oak wainscoting,
 * framed cozy curtained window looking out at weather, wooden bookshelf w/ colorful books,
 * gold-framed wall art, warm floor lamp + pendant glow, and plush woven rug on 2.5D hardwood floor!
 */
function renderCozyLivingRoom(
  ctx: Canvas2DLike,
  m: StageMetrics,
  opts: SceneryRenderOptions,
): void {
  const { x0, y0, fullW, horizonY, scale, t, camX, w } = m;
  const isStormyOut = opts.weather === 'rain' || opts.weather === 'storm' || opts.weather === 'night_stars';

  // Warm cream striped wallpaper + oak vertical wainscoting + chair rail + baseboard
  drawWoodWainscotWall(ctx, x0, y0, fullW, horizonY - y0 + 10, scale, {
    wallpaperTop: '#F8ECD4',
    wallpaperBottom: '#EAD7B5',
    stripeColor: 'rgba(186, 146, 98, 0.14)',
    woodTop: '#9A633A',
    woodBottom: '#6E4222',
    railRatio: 0.64,
  });

  const shift = camX * 0.3;

  // Cozy Framed Living Room Window (center-left) showing outdoor sky + swaying curtains!
  const winW = clamp(220 * scale, 96, 268);
  const winH = clamp(180 * scale, 78, 220);
  const winX = w * 0.24 - winW * 0.5 - shift * 0.4;
  const winY = horizonY * 0.19;

  // Outside view inside window
  drawVerticalGradient(ctx, winX, winY, winW, winH, isStormyOut
    ? [
        [0, '#1B254B'],
        [1, '#314175'],
      ]
    : [
        [0, '#60B7F5'],
        [1, '#CBEFFD'],
      ]);
  // Tiny sun or moon visible through window
  ctx.fillStyle = isStormyOut ? '#F8FAFC' : '#FEF08A';
  ctx.beginPath();
  ctx.arc(winX + winW * 0.72, winY + winH * 0.28, clamp(16 * scale, 7, 20), 0, Math.PI * 2);
  ctx.fill();
  // Distant tree hill peek in bottom of window
  ctx.fillStyle = isStormyOut ? '#1E3A34' : '#5BB64A';
  ctx.beginPath();
  ctx.arc(winX + winW * 0.34, winY + winH * 1.05, winW * 0.42, Math.PI, 0);
  ctx.arc(winX + winW * 0.78, winY + winH * 1.08, winW * 0.34, Math.PI, 0);
  ctx.fill();

  // White window mullions & crisp frame
  ctx.strokeStyle = '#FFFDF8';
  ctx.lineWidth = Math.max(2.5, 4.5 * scale);
  ctx.strokeRect(winX, winY, winW, winH);
  ctx.beginPath();
  ctx.moveTo(winX + winW * 0.5, winY);
  ctx.lineTo(winX + winW * 0.5, winY + winH);
  ctx.moveTo(winX, winY + winH * 0.5);
  ctx.lineTo(winX + winW, winY + winH * 0.5);
  ctx.stroke();

  // Warm soft terracotta pleated curtains flanking window + brass curtain rod
  ctx.strokeStyle = '#7C4A22';
  ctx.lineWidth = Math.max(3, 5 * scale);
  ctx.beginPath();
  ctx.moveTo(winX - 28 * scale, winY - 12 * scale);
  ctx.lineTo(winX + winW + 28 * scale, winY - 12 * scale);
  ctx.stroke();
  for (const side of [-1, 1] as const) {
    const cxEdge = side < 0 ? winX - 18 * scale : winX + winW + 18 * scale;
    const cxIn = side < 0 ? winX + winW * 0.16 : winX + winW * 0.84;
    ctx.fillStyle = '#C95A49';
    ctx.strokeStyle = DEPTH_INK.wood;
    ctx.lineWidth = m.fineStroke;
    ctx.beginPath();
    ctx.moveTo(cxEdge, winY - 10 * scale);
    ctx.lineTo(cxIn, winY - 10 * scale);
    ctx.quadraticCurveTo(cxEdge + side * 6 * scale, winY + winH * 0.58, cxEdge - side * 4 * scale, winY + winH + 14 * scale);
    ctx.lineTo(cxEdge + side * 24 * scale, winY + winH + 14 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Gold-Framed Cozy Wall Portrait (center)
  const artW = clamp(120 * scale, 52, 146);
  const artH = clamp(96 * scale, 42, 118);
  const artX = w * 0.54 - artW * 0.5 - shift * 0.4;
  const artY = horizonY * 0.22;
  ctx.fillStyle = 'rgba(42, 24, 12, 0.22)';
  ctx.fillRect(artX + 5 * scale, artY + 6 * scale, artW, artH);
  ctx.fillStyle = '#D97706';
  ctx.strokeStyle = DEPTH_INK.wood;
  ctx.lineWidth = m.midStroke;
  ctx.fillRect(artX, artY, artW, artH);
  ctx.strokeRect(artX, artY, artW, artH);
  // Stylized sunny hills mini-painting inside frame
  const pad = 9 * scale;
  ctx.fillStyle = '#93C5FD';
  ctx.fillRect(artX + pad, artY + pad, artW - pad * 2, artH - pad * 2);
  ctx.fillStyle = '#4ADE80';
  ctx.beginPath();
  ctx.arc(artX + artW * 0.36, artY + artH - pad, artW * 0.34, Math.PI, 0);
  ctx.arc(artX + artW * 0.72, artY + artH - pad, artW * 0.26, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.arc(artX + artW * 0.7, artY + artH * 0.34, 8 * scale, 0, Math.PI * 2);
  ctx.fill();

  // Tall Oak Bookshelf packed with colorful book spines (right)
  const shW = clamp(152 * scale, 66, 186);
  const shH = clamp(248 * scale, 110, 300);
  const shX = w * 0.84 - shW * 0.5 - shift * 0.4;
  const shY = horizonY + 8 * scale - shH;

  drawRoundedRect(ctx, shX, shY, shW, shH, 4 * scale);
  ctx.fillStyle = '#7C4825';
  ctx.fill();
  ctx.strokeStyle = DEPTH_INK.wood;
  ctx.lineWidth = m.midStroke;
  ctx.stroke();

  const bookColors = ['#EF4444', '#3B82F6', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899'];
  for (let shelf = 0; shelf < 3; shelf += 1) {
    const sy = shY + 14 * scale + shelf * (shH * 0.3);
    const cellH = shH * 0.24;
    ctx.fillStyle = '#4B2A14';
    ctx.fillRect(shX + 10 * scale, sy, shW - 20 * scale, cellH);

    // Colorful book spines resting on shelf
    let bx = shX + 14 * scale;
    for (let b = 0; b < 6; b += 1) {
      const bw = (shW - 32 * scale) / 6.6;
      const bh = cellH * (0.68 + ((b + shelf) % 3) * 0.1);
      ctx.fillStyle = bookColors[(b + shelf * 2) % bookColors.length]!;
      ctx.fillRect(bx, sy + cellH - bh, bw - 2 * scale, bh);
      bx += bw;
    }
  }

  // Warm Standing Floor Lamp beside bookshelf casting amber glow!
  const lampX = w * 0.7 - shift * 0.4;
  const lampTop = horizonY - clamp(210 * scale, 92, 255);
  drawRadialGlow(ctx, lampX, lampTop + 18 * scale, 8 * scale, 160 * scale, '#FDE047', 0.32, 0.1);
  ctx.strokeStyle = '#5C3A21';
  ctx.lineWidth = Math.max(3, 5 * scale);
  ctx.beginPath();
  ctx.moveTo(lampX, lampTop + 26 * scale);
  ctx.lineTo(lampX, horizonY + 6 * scale);
  ctx.stroke();
  ctx.fillStyle = '#452814';
  ctx.beginPath();
  ctx.ellipse(lampX, horizonY + 8 * scale, 22 * scale, 6 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  // Warm cream lampshade
  ctx.fillStyle = '#FEF3C7';
  ctx.strokeStyle = DEPTH_INK.wood;
  ctx.lineWidth = m.midStroke;
  ctx.beginPath();
  ctx.moveTo(lampX - 18 * scale, lampTop);
  ctx.lineTo(lampX + 18 * scale, lampTop);
  ctx.lineTo(lampX + 28 * scale, lampTop + 34 * scale);
  ctx.lineTo(lampX - 28 * scale, lampTop + 34 * scale);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cozy Terracotta Potted Houseplant on left (2-pass clean foliage!) balancing bookshelf on right
  const plantX = w * 0.1 - shift * 0.4;
  const plantY = horizonY + 8 * scale;
  const potW = clamp(44 * scale, 20, 54);
  const potH = clamp(38 * scale, 18, 46);
  drawLayeredBush(ctx, plantX, plantY - potH + 4 * scale, potW * 1.65, potH * 1.45, scale, {
    base: '#3FA34D',
    highlight: '#6AD16E',
    shadow: '#277035',
    outline: DEPTH_INK.foliage,
  });
  ctx.fillStyle = '#C9643B';
  ctx.strokeStyle = DEPTH_INK.wood;
  ctx.lineWidth = m.midStroke;
  ctx.beginPath();
  ctx.moveTo(plantX - potW * 0.42, plantY);
  ctx.lineTo(plantX - potW * 0.54, plantY - potH);
  ctx.lineTo(plantX + potW * 0.54, plantY - potH);
  ctx.lineTo(plantX + potW * 0.42, plantY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#DC794F';
  ctx.fillRect(plantX - potW * 0.6, plantY - potH - 4 * scale, potW * 1.2, 9 * scale);
  ctx.strokeRect(plantX - potW * 0.6, plantY - potH - 4 * scale, potW * 1.2, 9 * scale);

  // Warm Overhead Hanging Pendant Lamp (center)
  drawIndustrialLamp(ctx, w * 0.5, y0, horizonY * 0.16, scale, '#D97757', m.floorY, Math.sin(t * 0.8) * 0.012, '#FEF08A', 0.18);

  // 2.5D Varnished Oak Hardwood Plank Floor!
  drawPerspectiveFloor(ctx, m, 'hardwood', {
    seed: opts.seed ?? 301,
    baseboardHex: '#5A341A',
  });

  // Plush Oval Woven Living Room Rug resting cleanly on 2.5D floor!
  const rugRx = clamp(w * 0.28, 120, 480);
  const rugRy = clamp(m.stageDepth * 0.56, 16, 48);
  const rugY = m.floorY + m.stageDepth * 0.12;
  ctx.fillStyle = '#B9473A';
  ctx.beginPath();
  ctx.ellipse(w * 0.5, rugY, rugRx, rugRy, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#FDE68A';
  ctx.lineWidth = Math.max(2, 4 * scale);
  ctx.beginPath();
  ctx.ellipse(w * 0.5, rugY, rugRx * 0.84, rugRy * 0.8, 0, 0, Math.PI * 2);
  ctx.stroke();
}

/**
 * VARIANT 3: RAINY SUBURB — Stormy moonlit neighborhood street matching iconic drama Short:
 * Deep stormy indigo sky + billowing 0px storm clouds + pale moon ->
 * Silhouetted distant suburb roofs -> Detailed shingled clapboard house w/ glowing cutaway party window
 * beside a glass bus-stop shelter w/ ironic sunny poster + glowing streetlamps ->
 * Beveled concrete sidewalk curb + 2.5D wet rain-slicked asphalt street w/ shimmering puddles & ripples!
 */
function renderRainySuburb(
  ctx: Canvas2DLike,
  m: StageMetrics,
  opts: SceneryRenderOptions,
  rng: SeededRandom,
): void {
  const { x0, y0, fullW, horizonY, scale, t, camX, w } = m;

  // Stormy deep indigo-slate night sky
  drawVerticalGradient(ctx, x0, y0, fullW, horizonY - y0 + 24, [
    [0, '#11162B'],
    [0.45, '#1D2545'],
    [0.85, '#2C3761'],
    [1, '#3B4876'],
  ]);

  // Pale glowing moon peeking behind storm clouds
  const moonX = w * 0.86 - camX * 0.04;
  const moonY = horizonY * 0.2;
  drawRadialGlow(ctx, moonX, moonY, 10 * scale, 105 * scale, '#CBD5E1', 0.34, 0.12);
  ctx.fillStyle = '#F1F5F9';
  ctx.beginPath();
  ctx.arc(moonX, moonY, clamp(34 * scale, 15, 42), 0, Math.PI * 2);
  ctx.fill();

  // Heavy dark billowing storm clouds (0px outline!)
  for (let i = 0; i < 6; i += 1) {
    const cx = wrapMod(i * 290 * scale + t * 14 - camX * 0.1, fullW + 360) + x0 - 160;
    const cy = horizonY * (0.14 + (i % 2) * 0.14);
    const cw = rng.range(180, 280) * scale;
    drawPainterlyCloud(ctx, cx, cy, cw, cw * 0.42, 0.78, '#283358', '#171E38');
  }

  // Far silhouetted neighborhood hills & houses with tiny warm distant window dots (0px outline)
  ctx.fillStyle = '#18213D';
  ctx.beginPath();
  ctx.moveTo(x0, horizonY + 12);
  for (let hx = x0; hx <= m.x1 + 90; hx += 90) {
    ctx.lineTo(hx, horizonY - (36 + Math.sin((hx + camX * 0.15) * 0.005) * 20) * scale);
  }
  ctx.lineTo(m.x1, horizonY + 12);
  ctx.closePath();
  ctx.fill();

  // Midground dark-green night bushes along neighborhood yard edge (2-pass clean!)
  const wetBushPal = {
    base: '#1B3E36',
    highlight: '#255248',
    shadow: '#112924',
    outline: DEPTH_INK.foliageNight,
  };
  const midShift = camX * 0.42;
  drawLayeredBush(ctx, w * 0.46 - midShift * 0.45, horizonY + 6 * scale, 130 * scale, 78 * scale, scale, wetBushPal);
  drawLayeredBush(ctx, w * 0.92 - midShift * 0.45, horizonY + 6 * scale, 145 * scale, 86 * scale, scale, wetBushPal);

  // Detailed Clapboard Shingled Suburban House w/ Glowing Warm Cutaway Window (left)
  drawDetailedCottage(
    ctx,
    w * 0.22 - midShift * 0.45,
    horizonY + 8 * scale,
    clamp(275 * scale, 118, 330),
    clamp(255 * scale, 110, 305),
    scale,
    { nightLit: true, cutawayWindow: true, timeSec: t },
  );

  // Cozy wooden doghouse nestled beside neighborhood bushes between house & bus stop!
  const dhX = w * 0.44 - midShift * 0.45;
  const dhW = clamp(66 * scale, 30, 80);
  const dhH = clamp(56 * scale, 26, 68);
  const dhY = horizonY + 8 * scale;
  ctx.fillStyle = '#6D4A32';
  ctx.strokeStyle = DEPTH_INK.nightHouse;
  ctx.lineWidth = m.midStroke;
  ctx.fillRect(dhX - dhW * 0.44, dhY - dhH * 0.68, dhW * 0.88, dhH * 0.68);
  ctx.strokeRect(dhX - dhW * 0.44, dhY - dhH * 0.68, dhW * 0.88, dhH * 0.68);
  // Dark arched doghouse doorway
  ctx.fillStyle = '#141826';
  ctx.beginPath();
  ctx.arc(dhX, dhY - dhH * 0.28, dhW * 0.2, Math.PI, 0);
  ctx.lineTo(dhX + dhW * 0.2, dhY);
  ctx.lineTo(dhX - dhW * 0.2, dhY);
  ctx.closePath();
  ctx.fill();
  // Doghouse gabled roof
  ctx.fillStyle = '#7C363B';
  ctx.beginPath();
  ctx.moveTo(dhX - dhW * 0.56, dhY - dhH * 0.62);
  ctx.lineTo(dhX, dhY - dhH);
  ctx.lineTo(dhX + dhW * 0.56, dhY - dhH * 0.62);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glass Bus-Stop Shelter with Wooden Bench & Ironic Sunny Beach Poster (right-center)!
  const bsX = w * 0.74 - midShift * 0.45;
  const bsW = clamp(210 * scale, 92, 255);
  const bsH = clamp(152 * scale, 68, 185);
  const bsTop = horizonY + 6 * scale - bsH;
  const bsLeft = bsX - bsW * 0.5;

  // Translucent luminous misty glass back wall
  ctx.fillStyle = 'rgba(186, 214, 244, 0.3)';
  ctx.fillRect(bsLeft + 8 * scale, bsTop + 14 * scale, bsW - 16 * scale, bsH - 14 * scale);

  // Ironic bright sunny poster framed on left side of bus shelter!
  const pW = bsW * 0.34;
  const pH = bsH * 0.58;
  const pX = bsLeft + 16 * scale;
  const pY = bsTop + 26 * scale;
  drawVerticalGradient(ctx, pX, pY, pW, pH, [
    [0, '#38BDF8'],
    [0.7, '#BAE6FD'],
    [1, '#86EFAC'],
  ]);
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.arc(pX + pW * 0.5, pY + pH * 0.34, pW * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = Math.max(1.5, 2.5 * scale);
  ctx.strokeRect(pX, pY, pW, pH);

  // Wooden bus-stop bench
  ctx.fillStyle = '#8B5A2B';
  ctx.fillRect(bsLeft + bsW * 0.46, horizonY - 28 * scale, bsW * 0.46, 8 * scale);
  ctx.fillStyle = '#334155';
  ctx.fillRect(bsLeft + bsW * 0.5, horizonY - 20 * scale, 6 * scale, 24 * scale);
  ctx.fillRect(bsLeft + bsW * 0.84, horizonY - 20 * scale, 6 * scale, 24 * scale);

  // Metal shelter posts + sloped roof canopy + blue circular bus-stop sign
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = Math.max(3, 5 * scale);
  ctx.strokeRect(bsLeft + 6 * scale, bsTop + 12 * scale, bsW - 12 * scale, bsH - 8 * scale);
  ctx.fillStyle = '#334155';
  ctx.fillRect(bsLeft - 6 * scale, bsTop + 4 * scale, bsW + 12 * scale, 12 * scale);

  // Blue bus sign post on left edge
  const signX = bsLeft - 24 * scale;
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = Math.max(2.5, 4 * scale);
  ctx.beginPath();
  ctx.moveTo(signX, bsTop - 10 * scale);
  ctx.lineTo(signX, horizonY + 8 * scale);
  ctx.stroke();
  ctx.fillStyle = '#2563EB';
  ctx.strokeStyle = '#F8FAFC';
  ctx.lineWidth = Math.max(1.5, 2.5 * scale);
  ctx.beginPath();
  ctx.arc(signX, bsTop - 10 * scale, clamp(15 * scale, 7, 19), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Glowing Warm Streetlamp Cone between house & bus stop!
  const slX = w * 0.49 - midShift * 0.45;
  const slTop = horizonY - clamp(265 * scale, 118, 320);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = Math.max(3, 5.5 * scale);
  ctx.beginPath();
  ctx.moveTo(slX, horizonY + 6 * scale);
  ctx.lineTo(slX, slTop + 14 * scale);
  ctx.quadraticCurveTo(slX, slTop, slX + 26 * scale, slTop);
  ctx.stroke();
  drawVolumetricBeam(ctx, slX + 26 * scale, slTop + 6 * scale, 22 * scale, slX + 26 * scale, m.floorY + 30 * scale, 220 * scale, '#FDE68A', 0.22);
  drawRadialGlow(ctx, slX + 26 * scale, slTop + 6 * scale, 3, 44 * scale, '#FEF08A', 0.65, 0.22);

  // 2.5D Wet Rain-Slicked Asphalt Street with Beveled Curb, Puddles & Ripples!
  drawPerspectiveFloor(ctx, m, 'asphalt_wet', {
    seed: opts.seed ?? 302,
    accentColor: '#FDE68A',
  });
}

/**
 * VARIANT 4: PARTY ROOM — Festive indoor celebration hall:
 * Wood wainscot walls + crimson pleated velvet side drapes w/ gold tiebacks,
 * swaying triangular party bunting garlands, glossy floating balloons, disco spotlight beams,
 * festive buffet table & 2.5D varnished hardwood dance floor!
 */
function renderPartyRoom(
  ctx: Canvas2DLike,
  m: StageMetrics,
  opts: SceneryRenderOptions,
  rng: SeededRandom,
): void {
  const { x0, y0, fullW, horizonY, scale, t, w } = m;

  // Rich festive wood wainscot & deep royal-plum patterned wallpaper
  drawWoodWainscotWall(ctx, x0, y0, fullW, horizonY - y0 + 12, scale, {
    wallpaperTop: '#2E1A47',
    wallpaperBottom: '#432568',
    stripeColor: 'rgba(255, 255, 255, 0.05)',
    woodTop: '#8C4E2C',
    woodBottom: '#5D3119',
    railRatio: 0.66,
  });

  // Sweeping Festive Disco Spotlight Beams ('screen')
  const sway = Math.sin(t * 2.1) * w * 0.1;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  drawVolumetricBeam(ctx, w * 0.22, y0, 28 * scale, w * 0.36 + sway, horizonY + 80 * scale, 220 * scale, '#F472B6', 0.22);
  drawVolumetricBeam(ctx, w * 0.78, y0, 28 * scale, w * 0.64 - sway, horizonY + 80 * scale, 220 * scale, '#38BDF8', 0.22);
  drawVolumetricBeam(ctx, w * 0.5, y0, 32 * scale, w * 0.5 + sway * 0.5, horizonY + 80 * scale, 240 * scale, '#FACC15', 0.18);
  ctx.restore();

  // Spinning Mirror Disco Ball hanging top-center
  const dbR = clamp(32 * scale, 14, 40);
  const dbY = y0 + clamp(68 * scale, 30, 82);
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = Math.max(1.5, 2.5 * scale);
  ctx.beginPath();
  ctx.moveTo(w * 0.5, y0);
  ctx.lineTo(w * 0.5, dbY - dbR);
  ctx.stroke();
  const dbGrad = ctx.createRadialGradient(w * 0.5 - dbR * 0.3, dbY - dbR * 0.3, 2, w * 0.5, dbY, dbR);
  dbGrad.addColorStop(0, '#FFFFFF');
  dbGrad.addColorStop(0.55, '#CBD5E1');
  dbGrad.addColorStop(1, '#475569');
  ctx.fillStyle = dbGrad;
  ctx.beginPath();
  ctx.arc(w * 0.5, dbY, dbR, 0, Math.PI * 2);
  ctx.fill();
  drawSparkleStar(ctx, w * 0.5 - dbR * 0.35, dbY - dbR * 0.25, 10 * scale, '#FFFFFF');

  // Swaying Colorful Triangular Bunting Garlands draped across ceiling!
  const flagPalette = ['#EF4444', '#FACC15', '#38BDF8', '#4ADE80', '#F472B6', '#A855F7'];
  const drawGarland = (gx0: number, gx1: number, gyTop: number, sag: number): void => {
    ctx.strokeStyle = '#FEF3C7';
    ctx.lineWidth = Math.max(1.2, 2 * scale);
    ctx.beginPath();
    ctx.moveTo(gx0, gyTop);
    ctx.quadraticCurveTo((gx0 + gx1) * 0.5, gyTop + sag, gx1, gyTop);
    ctx.stroke();

    const flags = 9;
    for (let i = 1; i < flags; i += 1) {
      const u = i / flags;
      const fx = gx0 + (gx1 - gx0) * u;
      const fy = gyTop + 4 * sag * u * (1 - u);
      const fw = ((gx1 - gx0) / flags) * 0.42;
      const fh = clamp(28 * scale, 12, 34);
      ctx.fillStyle = flagPalette[i % flagPalette.length]!;
      ctx.beginPath();
      ctx.moveTo(fx - fw, fy);
      ctx.lineTo(fx + fw, fy);
      ctx.lineTo(fx, fy + fh);
      ctx.closePath();
      ctx.fill();
    }
  };
  drawGarland(x0, w * 0.5, y0 + 20 * scale, 64 * scale);
  drawGarland(w * 0.5, m.x1, y0 + 20 * scale, 64 * scale);

  // Pleated Crimson Velvet Side Theater Curtains with Gold Tiebacks!
  const curtW = clamp(w * 0.12, 54, 210);
  for (const side of [-1, 1] as const) {
    const cx0 = side < 0 ? x0 : m.x1 - curtW;
    drawVerticalGradient(ctx, cx0, y0, curtW, horizonY - y0 + 10, [
      [0, '#991B1B'],
      [0.5, '#B91C1C'],
      [1, '#7F1D1D'],
    ]);
    // Pleat shadows
    ctx.fillStyle = 'rgba(30, 6, 10, 0.28)';
    for (let p = 0; p < 3; p += 1) {
      ctx.fillRect(cx0 + (p / 3) * curtW, y0, curtW * 0.14, horizonY - y0 + 10);
    }
    // Gold tieback ribbon
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(cx0, horizonY * 0.62, curtW, 8 * scale);
  }

  // Festive Buffet Table with Party Tablecloth (center-right background)
  const tblW = clamp(240 * scale, 105, 290);
  const tblH = clamp(76 * scale, 34, 92);
  const tblX = w * 0.72 - tblW * 0.5;
  const tblY = horizonY + 8 * scale - tblH;
  drawRoundedRect(ctx, tblX, tblY, tblW, tblH, [8 * scale, 8 * scale, 0, 0]);
  ctx.fillStyle = '#FFF7ED';
  ctx.fill();
  ctx.strokeStyle = DEPTH_INK.wood;
  ctx.lineWidth = m.midStroke;
  ctx.stroke();
  // Festive red scallop runner on table edge
  ctx.fillStyle = '#EF4444';
  ctx.fillRect(tblX, tblY, tblW, tblH * 0.28);

  // Glossy Floating Party Balloons bobbing gently in background
  const balloons: Array<[number, number, string]> = [
    [0.18, 0.44, '#EF4444'],
    [0.23, 0.36, '#FACC15'],
    [0.82, 0.38, '#38BDF8'],
    [0.87, 0.48, '#F472B6'],
  ];
  for (let i = 0; i < balloons.length; i += 1) {
    const [fx, fy, col] = balloons[i]!;
    const bx = w * fx;
    const by = horizonY * fy + Math.sin(t * 2.4 + i * 1.5) * 9 * scale;
    const br = clamp(26 * scale, 12, 32);

    // String
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = Math.max(1, 1.5 * scale);
    ctx.beginPath();
    ctx.moveTo(bx, by + br * 1.15);
    ctx.quadraticCurveTo(bx + 8 * scale, by + br * 2.4, bx - 4 * scale, by + br * 3.4);
    ctx.stroke();

    ctx.fillStyle = col;
    ctx.strokeStyle = DEPTH_INK.plum;
    ctx.lineWidth = m.fineStroke;
    ctx.beginPath();
    ctx.ellipse(bx, by, br * 0.88, br * 1.08, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Glossy specular oval
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.ellipse(bx - br * 0.3, by - br * 0.36, br * 0.2, br * 0.34, -0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2.5D Polished Party Hardwood Floor + festive ambient shimmer!
  drawPerspectiveFloor(ctx, m, 'hardwood', {
    seed: opts.seed ?? 304,
    topColor: '#995C3A',
    bottomColor: '#5B311C',
    baseboardHex: '#432011',
  });

  // Scattered party confetti specks resting on floor (batched)
  for (let c = 0; c < 4; c += 1) {
    ctx.fillStyle = flagPalette[c]!;
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const cx = rng.range(w * 0.1, w * 0.9);
      const cy = horizonY + rng.range(8, Math.max(16, m.stageDepth * 1.3));
      ctx.rect(cx, cy, 7 * scale, 4 * scale);
    }
    ctx.fill();
  }
}

/**
 * VARIANT 5: PRISON CELL — Moody stone-brick cutaway jail cell:
 * Weathered cool gray-slate stone brick wall w/ damp grime & scratched tally marks,
 * high recessed barred moonlight window casting an angled pale-blue moonlight beam onto floor,
 * bolted steel wall bunk bed w/ folded blanket, heavy riveted cell door frame,
 * and 2.5D cold cracked concrete cell floor! (Foreground iron bars added by drawSceneryForeground!)
 */
function renderPrisonCell(
  ctx: Canvas2DLike,
  m: StageMetrics,
  opts: SceneryRenderOptions,
): void {
  const { x0, y0, fullW, horizonY, scale, camX, w } = m;

  // Batched cool slate stone-brick cell wall
  drawBrickWall(ctx, x0, y0, fullW, horizonY - y0 + 12, opts.seed ?? 305, scale, STONE_BRICK_PALETTE, camX * 0.35);

  // Dark upper cell ceiling shadow band
  const ceilAO = ctx.createLinearGradient(x0, y0, x0, y0 + horizonY * 0.24);
  ceilAO.addColorStop(0, 'rgba(7, 10, 18, 0.72)');
  ceilAO.addColorStop(1, 'rgba(7, 10, 18, 0)');
  ctx.fillStyle = ceilAO;
  ctx.fillRect(x0, y0, fullW, horizonY * 0.24);

  // High Recessed Barred Moonlight Window (upper-left) + Sharp Angled Moonlight Shaft!
  const winW = clamp(152 * scale, 68, 184);
  const winH = clamp(96 * scale, 44, 118);
  const winX = w * 0.22 - camX * 0.2;
  const winY = horizonY * 0.16;

  // Outer recessed dark stone frame
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(winX - 8 * scale, winY - 8 * scale, winW + 16 * scale, winH + 16 * scale);
  // Night moonlight glass
  drawVerticalGradient(ctx, winX, winY, winW, winH, [
    [0, '#1E3A5F'],
    [1, '#60A5FA'],
  ]);
  // Window iron vertical bars
  ctx.fillStyle = '#0F172A';
  for (let b = 1; b <= 4; b += 1) {
    ctx.fillRect(winX + (b / 5) * winW - 3 * scale, winY, 6 * scale, winH);
  }
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = m.midStroke;
  ctx.strokeRect(winX, winY, winW, winH);

  // Angled volumetric pale-blue moonlight beam falling across back wall & onto cell floor!
  drawVolumetricBeam(
    ctx,
    winX + winW * 0.5,
    winY + winH,
    winW * 0.9,
    winX + winW * 1.9,
    m.floorY + 50 * scale,
    winW * 1.7,
    '#BAE6FD',
    0.16,
  );

  // Scratched Chalk Tally Marks on Stone Wall ("||||/ ||||/")
  const tx = w * 0.44 - camX * 0.35;
  const ty = horizonY * 0.56;
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.48)';
  ctx.lineWidth = Math.max(1.2, 2.2 * scale);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let grp = 0; grp < 2; grp += 1) {
    const gx = tx + grp * 46 * scale;
    for (let s = 0; s < 4; s += 1) {
      ctx.moveTo(gx + s * 8 * scale, ty);
      ctx.lineTo(gx + s * 8 * scale + 1 * scale, ty + 24 * scale);
    }
    ctx.moveTo(gx - 3 * scale, ty + 20 * scale);
    ctx.lineTo(gx + 28 * scale, ty + 4 * scale);
  }
  ctx.stroke();

  // Bolted Steel Wall Bunk Bed with Folded Blanket & Pillow (right side)
  const bedW = clamp(235 * scale, 102, 285);
  const bedH = clamp(20 * scale, 10, 24);
  const bedX = w * 0.68 - camX * 0.35;
  const bedY = horizonY - clamp(68 * scale, 30, 82);

  // Support chains from wall to bunk
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = Math.max(1.5, 2.5 * scale);
  ctx.beginPath();
  ctx.moveTo(bedX + 12 * scale, bedY - 76 * scale);
  ctx.lineTo(bedX + 12 * scale, bedY);
  ctx.moveTo(bedX + bedW - 12 * scale, bedY - 76 * scale);
  ctx.lineTo(bedX + bedW - 12 * scale, bedY);
  ctx.stroke();

  // Mattress + folded muted navy-olive blanket + bright pillow
  drawRoundedRect(ctx, bedX + 4 * scale, bedY - 19 * scale, bedW - 8 * scale, 21 * scale, 6 * scale);
  ctx.fillStyle = '#E2E8F0';
  ctx.fill();
  ctx.strokeStyle = DEPTH_INK.steel;
  ctx.lineWidth = m.fineStroke;
  ctx.stroke();
  drawRoundedRect(ctx, bedX + 10 * scale, bedY - 28 * scale, 52 * scale, 15 * scale, 6 * scale);
  ctx.fillStyle = '#F8FAFC';
  ctx.fill();
  ctx.stroke();
  drawRoundedRect(ctx, bedX + bedW * 0.34, bedY - 21 * scale, bedW * 0.6, 23 * scale, 5 * scale);
  ctx.fillStyle = '#36536E';
  ctx.fill();
  ctx.stroke();

  // Heavy steel bunk frame & legs
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(bedX, bedY, bedW, bedH * 0.62);
  ctx.fillRect(bedX + 6 * scale, bedY + 8 * scale, 9 * scale, horizonY + 8 * scale - bedY);
  ctx.fillRect(bedX + bedW - 15 * scale, bedY + 8 * scale, 9 * scale, horizonY + 8 * scale - bedY);

  // 2.5D Cold Cracked Concrete Cell Floor
  drawPerspectiveFloor(ctx, m, 'concrete_tiles', {
    seed: opts.seed ?? 305,
    topColor: '#3A4352',
    bottomColor: '#1E242E',
    baseboardHex: '#181E27',
    withGrate: false,
    withHazardEdge: false,
  });

  // Subtle rectangular moonlight projection pool on cell floor!
  ctx.fillStyle = 'rgba(186, 230, 253, 0.14)';
  ctx.beginPath();
  ctx.moveTo(winX + winW * 0.9, horizonY + 12 * scale);
  ctx.lineTo(winX + winW * 2.1, horizonY + 12 * scale);
  ctx.lineTo(winX + winW * 2.4, m.floorY + 34 * scale);
  ctx.lineTo(winX + winW * 1.15, m.floorY + 34 * scale);
  ctx.closePath();
  ctx.fill();
}

/**
 * VARIANT 6: PICNIC MEADOW — Iconic sunlit farmyard hills + snow-capped mountains + red barn +
 * white rail fence + 2-pass lush trees behind a true 2.5D perspective red-and-white checkered picnic blanket
 * with a woven wicker picnic basket!
 */
function renderPicnicMeadow(
  ctx: Canvas2DLike,
  m: StageMetrics,
  opts: SceneryRenderOptions,
  rng: SeededRandom,
): void {
  const { x0, y0, fullW, horizonY, scale, t, camX, w } = m;

  // Bright clear picnic sky
  drawVerticalGradient(ctx, x0, y0, fullW, horizonY - y0 + 24, [
    [0, '#44A3EC'],
    [0.52, '#86D4FB'],
    [1, '#E0F7FF'],
  ]);

  // Balanced fluffy 0px clouds across left, center & right sky
  const cloudSpots: Array<[number, number, number]> = [
    [0.14, 0.22, 180],
    [0.42, 0.16, 215],
    [0.68, 0.28, 170],
    [0.88, 0.18, 195],
  ];
  for (let i = 0; i < cloudSpots.length; i += 1) {
    const [fx, fy, cwRaw] = cloudSpots[i]!;
    const cx = wrapMod(w * fx + t * (7 + i * 2) - camX * 0.08, w + 320) - 160;
    const cy = horizonY * fy;
    drawPainterlyCloud(ctx, cx, cy, cwRaw * scale, cwRaw * 0.38 * scale, 0.94, '#FFFFFF', '#D7EFFB');
  }

  // Far snow-capped blue-white alpine peaks (0px outline)
  ctx.fillStyle = '#A8CFE6';
  ctx.beginPath();
  ctx.moveTo(x0, horizonY + 8);
  const mPts: Array<[number, number]> = [
    [-0.08, 0.36],
    [0.18, 0.56],
    [0.42, 0.32],
    [0.68, 0.52],
    [0.92, 0.34],
    [1.12, 0.44],
  ];
  for (const [fx, fy] of mPts) {
    ctx.lineTo(w * fx - camX * 0.08, horizonY - horizonY * fy);
  }
  ctx.lineTo(m.x1, horizonY + 8);
  ctx.closePath();
  ctx.fill();

  // Crisp soft snow caps on alpine peaks (0px outline)
  ctx.fillStyle = 'rgba(248, 253, 255, 0.85)';
  for (const [fx, fy] of [mPts[1]!, mPts[3]!]) {
    const px = w * fx - camX * 0.08;
    const py = horizonY - horizonY * fy;
    const sh = horizonY * fy * 0.32;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + sh * 1.1, py + sh);
    ctx.quadraticCurveTo(px + sh * 0.35, py + sh * 0.78, px, py + sh * 1.04);
    ctx.quadraticCurveTo(px - sh * 0.4, py + sh * 0.76, px - sh * 1.05, py + sh);
    ctx.closePath();
    ctx.fill();
  }

  // Rolling sunny green farmyard hills (0px outline!)
  ctx.fillStyle = '#7ED26A';
  ctx.beginPath();
  ctx.moveTo(x0, horizonY + 12);
  for (let hx = x0; hx <= m.x1 + 80; hx += 80) {
    ctx.lineTo(hx, horizonY - (42 + Math.sin((hx + camX * 0.18) * 0.0048) * 26) * scale);
  }
  ctx.lineTo(m.x1, horizonY + 12);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#5DBE4E';
  ctx.beginPath();
  ctx.moveTo(x0, horizonY + 14);
  for (let hx = x0; hx <= m.x1 + 80; hx += 80) {
    ctx.lineTo(hx, horizonY - (18 + Math.sin((hx + camX * 0.28 + 180) * 0.006) * 14) * scale);
  }
  ctx.lineTo(m.x1, horizonY + 14);
  ctx.closePath();
  ctx.fill();

  // Distant Red Farm Barn + Mini Cottage + Clean 2-Pass Lush Meadow Trees!
  const midShift = camX * 0.35;
  drawFarmBarn(ctx, w * 0.16 - midShift * 0.4, horizonY - 12 * scale, clamp(128 * scale, 56, 154), clamp(98 * scale, 44, 118), scale, false);
  drawDetailedCottage(ctx, w * 0.84 - midShift * 0.4, horizonY - 8 * scale, clamp(135 * scale, 58, 162), clamp(126 * scale, 54, 150), scale * 0.72, {
    timeSec: t,
  });
  drawLayeredCartoonTree(ctx, w * 0.34 - midShift * 0.45, horizonY - 4 * scale, clamp(152 * scale, 66, 182), scale * 0.82, rng, {
    withApples: true,
  });
  drawLayeredCartoonTree(ctx, w * 0.68 - midShift * 0.45, horizonY - 6 * scale, clamp(142 * scale, 62, 170), scale * 0.78, rng, {
    withApples: false,
  });

  // White wooden farm picket fence running behind picnic blanket
  drawWhitePicketFence(ctx, x0, m.x1, horizonY + 2 * scale, clamp(32 * scale, 14, 40), scale * 0.85, false);

  // Subtle green meadow grass strip peeking right along horizon edge
  drawGrassTuftsAndFlowers(ctx, x0, m.x1, horizonY - 4 * scale, horizonY + 8 * scale, 22, scale, rng, '#398A2B');

  // Iconic 2.5D Perspective Red-and-White Checkered Picnic Blanket Floor!
  drawPerspectiveFloor(ctx, m, 'checkered_cloth', { seed: opts.seed ?? 306 });

  // Woven Wicker Picnic Basket sitting on right-back corner of picnic blanket!
  const bkX = w * 0.83 - midShift * 0.35;
  const bkY = horizonY + m.stageDepth * 0.42;
  const bkW = clamp(132 * scale, 56, 160);
  const bkH = clamp(92 * scale, 40, 112);

  // Ground shadow under basket
  ctx.fillStyle = 'rgba(84, 24, 24, 0.28)';
  ctx.beginPath();
  ctx.ellipse(bkX + 4 * scale, bkY + 4 * scale, bkW * 0.56, 12 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Arched wicker handle
  ctx.strokeStyle = '#925B28';
  ctx.lineWidth = Math.max(4, 7 * scale);
  ctx.beginPath();
  ctx.arc(bkX, bkY - bkH * 0.78, bkW * 0.34, Math.PI, 0);
  ctx.stroke();

  // Basket body + cross-weave pattern
  drawRoundedRect(ctx, bkX - bkW * 0.5, bkY - bkH * 0.82, bkW, bkH * 0.82, 8 * scale);
  ctx.fillStyle = '#C98E4B';
  ctx.fill();
  ctx.strokeStyle = DEPTH_INK.wood;
  ctx.lineWidth = m.midStroke;
  ctx.stroke();

  // Batched wicker weave lines
  ctx.strokeStyle = 'rgba(92, 52, 18, 0.36)';
  ctx.lineWidth = Math.max(1, 1.8 * scale);
  ctx.beginPath();
  for (let r = 1; r <= 4; r += 1) {
    const wy = bkY - bkH * 0.82 + (r / 5) * bkH * 0.82;
    ctx.moveTo(bkX - bkW * 0.48, wy);
    ctx.lineTo(bkX + bkW * 0.48, wy);
  }
  for (let c = 1; c <= 5; c += 1) {
    const wx = bkX - bkW * 0.5 + (c / 6) * bkW;
    ctx.moveTo(wx, bkY - bkH * 0.8);
    ctx.lineTo(wx, bkY - 2);
  }
  ctx.stroke();

  // Red-white napkin peeking under lid
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(bkX - bkW * 0.52, bkY - bkH * 0.84, bkW * 1.04, 14 * scale);
  ctx.fillStyle = '#EF4444';
  ctx.fillRect(bkX - bkW * 0.52, bkY - bkH * 0.84, bkW * 1.04, 6 * scale);
  ctx.strokeStyle = DEPTH_INK.wood;
  ctx.strokeRect(bkX - bkW * 0.52, bkY - bkH * 0.84, bkW * 1.04, 14 * scale);
}

/**
 * VARIANT 7: UNDERGROUND CAVERN — Subterranean rock strata tunnel cutaway:
 * Faceted dark-slate cavern arch ceiling w/ hanging stalactites, stratified sedimentary rock walls
 * w/ embedded dinosaur fossil ribs & ammonite spiral, glowing cyan & amethyst crystal clusters,
 * warm drill/lantern shaft from upper cave roof, and 2.5D crystalline cavern stone floor!
 */
function renderUndergroundCavern(
  ctx: Canvas2DLike,
  m: StageMetrics,
  opts: SceneryRenderOptions,
  rng: SeededRandom,
): void {
  const { x0, y0, fullW, horizonY, scale, t, camX, w } = m;
  const accent = opts.accentColor ?? '#38BDF8';

  // Deep subterranean slate-indigo cavern backdrop
  drawVerticalGradient(ctx, x0, y0, fullW, horizonY - y0 + 24, [
    [0, '#0D101B'],
    [0.42, '#1A2033'],
    [0.82, '#272E45'],
    [1, '#1E2438'],
  ]);

  // Stratified sedimentary rock wall bands (0px outline soft geological layers!)
  const bandColors = ['rgba(68, 76, 102, 0.28)', 'rgba(42, 48, 68, 0.34)', 'rgba(84, 70, 62, 0.2)'];
  for (let b = 0; b < 4; b += 1) {
    const by = y0 + ((b + 0.6) / 4.4) * (horizonY - y0);
    ctx.fillStyle = bandColors[b % bandColors.length]!;
    ctx.beginPath();
    ctx.moveTo(x0, by);
    for (let sx = x0; sx <= m.x1 + 90; sx += 90) {
      ctx.lineTo(sx, by + Math.sin((sx + camX * 0.25) * 0.008 + b * 2) * 18 * scale);
    }
    ctx.lineTo(m.x1, by + 58 * scale);
    ctx.lineTo(x0, by + 58 * scale);
    ctx.closePath();
    ctx.fill();
  }

  // Soft warm lantern/drill shaft piercing down from an upper cavern fissure
  drawVolumetricBeam(ctx, w * 0.5, y0, 82 * scale, w * 0.52, horizonY + 54 * scale, 340 * scale, '#FEF3C7', 0.16);

  // Layered Craggy Cavern Side Rock Arches framing subterranean tunnel depth!
  ctx.fillStyle = '#151928';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(w * 0.24, y0);
  ctx.lineTo(w * 0.14, horizonY * 0.34);
  ctx.lineTo(w * 0.19, horizonY * 0.66);
  ctx.lineTo(w * 0.09, horizonY + 12);
  ctx.lineTo(x0, horizonY + 12);
  ctx.closePath();
  ctx.moveTo(m.x1, y0);
  ctx.lineTo(w * 0.76, y0);
  ctx.lineTo(w * 0.85, horizonY * 0.32);
  ctx.lineTo(w * 0.8, horizonY * 0.68);
  ctx.lineTo(w * 0.91, horizonY + 12);
  ctx.lineTo(m.x1, horizonY + 12);
  ctx.closePath();
  ctx.fill();

  // Wooden Mine-Shaft Timber Support Arch & Warm Hanging Lantern on left side!
  const beamX = w * 0.22 - camX * 0.28;
  const beamW = clamp(20 * scale, 9, 25);
  ctx.fillStyle = '#6B4226';
  ctx.strokeStyle = DEPTH_INK.wood;
  ctx.lineWidth = m.fineStroke;
  ctx.fillRect(beamX, y0 + 20 * scale, beamW, horizonY - y0 - 12 * scale);
  ctx.strokeRect(beamX, y0 + 20 * scale, beamW, horizonY - y0 - 12 * scale);
  // Diagonal brace strut
  ctx.beginPath();
  ctx.moveTo(beamX + beamW, horizonY * 0.28);
  ctx.lineTo(beamX + beamW + 52 * scale, y0 + 24 * scale);
  ctx.lineTo(beamX + beamW + 68 * scale, y0 + 24 * scale);
  ctx.lineTo(beamX + beamW, horizonY * 0.28 + 18 * scale);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Warm glowing miner's lantern hanging from timber brace
  const mlX = beamX + beamW + 30 * scale;
  const mlY = horizonY * 0.34;
  drawRadialGlow(ctx, mlX, mlY, 4, 125 * scale, '#FBBF24', 0.42, 0.14);
  ctx.fillStyle = '#FEF08A';
  ctx.strokeStyle = DEPTH_INK.wood;
  drawRoundedRect(ctx, mlX - 8 * scale, mlY - 11 * scale, 16 * scale, 22 * scale, 4 * scale);
  ctx.fill();
  ctx.stroke();

  // Dramatic Embedded Prehistoric Dinosaur Ribcage & Skull Fossil in Back Rock Wall!
  const fosX = w * 0.65 - camX * 0.26;
  const fosY = horizonY * 0.44;
  ctx.strokeStyle = 'rgba(235, 228, 210, 0.44)';
  ctx.fillStyle = 'rgba(235, 228, 210, 0.34)';
  ctx.lineWidth = Math.max(2.5, 5.2 * scale);
  ctx.lineCap = 'round';
  // Dino fossil skull silhouette on left of ribcage
  ctx.beginPath();
  ctx.ellipse(fosX - 96 * scale, fosY + 4 * scale, 32 * scale, 20 * scale, -0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1C2236';
  ctx.beginPath();
  ctx.arc(fosX - 104 * scale, fosY - 1 * scale, 6 * scale, 0, Math.PI * 2);
  ctx.fill();
  // Curved spine + sweeping fossil ribs
  ctx.beginPath();
  ctx.moveTo(fosX - 66 * scale, fosY + 8 * scale);
  ctx.quadraticCurveTo(fosX + 12 * scale, fosY - 22 * scale, fosX + 106 * scale, fosY + 14 * scale);
  for (let r = -2; r <= 4; r += 1) {
    const rx = fosX + r * 20 * scale;
    ctx.moveTo(rx, fosY - 4 * scale);
    ctx.quadraticCurveTo(rx + 6 * scale, fosY + 32 * scale, rx - 8 * scale, fosY + 54 * scale);
  }
  ctx.stroke();

  // Hanging Faceted Cavern Ceiling & Dramatic Stalactites (batched polygon silhouette)
  const ceilShift = wrapMod(camX * 0.3, 180 * scale);
  ctx.fillStyle = '#111522';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(m.x1, y0);
  ctx.lineTo(m.x1, y0 + 62 * scale);
  for (let sx = m.x1 + 120 * scale - ceilShift; sx >= x0 - 120 * scale; sx -= 88 * scale) {
    const stH = (48 + ((Math.abs(Math.round(sx)) * 17) % 94)) * scale;
    ctx.lineTo(sx, y0 + 28 * scale);
    ctx.lineTo(sx - 24 * scale, y0 + 28 * scale + stH);
    ctx.lineTo(sx - 50 * scale, y0 + 24 * scale);
  }
  ctx.lineTo(x0, y0 + 62 * scale);
  ctx.closePath();
  ctx.fill();

  // 2.5D Crystalline Cavern Stone Stage Floor!
  drawPerspectiveFloor(ctx, m, 'cavern_rock', {
    seed: opts.seed ?? 307,
    accentColor: accent,
  });

  // Dramatic Oversized Glowing Luminescent Cyan & Amethyst Crystal Spire Clusters!
  const drawCrystalCluster = (cx: number, cy: number, baseScale: number, mainHex: string, hiHex: string): void => {
    const pulse = 0.85 + 0.15 * Math.sin(t * 2.8 + cx * 0.02);
    drawRadialGlow(ctx, cx, cy - 52 * baseScale, 8, 175 * baseScale * pulse, mainHex, 0.46, 0.18);

    const shards: Array<[number, number, number, number]> = [
      [-34, 88, 26, -0.34],
      [-12, 128, 32, -0.1],
      [14, 152, 36, 0.08],
      [38, 96, 26, 0.32],
    ];
    for (const [ox, sh, sw, rot] of shards) {
      ctx.save();
      ctx.translate(cx + ox * baseScale, cy);
      ctx.rotate(rot);
      ctx.fillStyle = mainHex;
      ctx.strokeStyle = DEPTH_INK.cavern;
      ctx.lineWidth = m.midStroke;
      ctx.beginPath();
      ctx.moveTo(-sw * 0.5 * baseScale, 4);
      ctx.lineTo(-sw * 0.44 * baseScale, -sh * 0.72 * baseScale);
      ctx.lineTo(0, -sh * baseScale);
      ctx.lineTo(sw * 0.44 * baseScale, -sh * 0.72 * baseScale);
      ctx.lineTo(sw * 0.5 * baseScale, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Bright luminous crystal facet bevel
      ctx.fillStyle = hexToRgba(hiHex, 0.74);
      ctx.beginPath();
      ctx.moveTo(0, -sh * baseScale);
      ctx.lineTo(-sw * 0.44 * baseScale, -sh * 0.72 * baseScale);
      ctx.lineTo(-sw * 0.08 * baseScale, 2);
      ctx.lineTo(0, 2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  };

  const cShift = camX * 0.42;
  drawCrystalCluster(w * 0.12 - cShift * 0.4, horizonY + 14 * scale, scale, '#06B6D4', '#E0F2FE');
  drawCrystalCluster(w * 0.39 - cShift * 0.4, horizonY + 10 * scale, scale * 0.72, '#A855F7', '#F3E8FF');
  drawCrystalCluster(w * 0.87 - cShift * 0.4, horizonY + 14 * scale, scale * 1.08, '#22D3EE', '#ECFEFF');
  drawCrystalCluster(w * 0.66 - cShift * 0.4, horizonY + 10 * scale, scale * 0.68, '#C084FC', '#FAF5FF');

  // Floating ambient bioluminescent cavern dust sparkles
  for (let i = 0; i < 12; i += 1) {
    const sx = w * rng.range(0.08, 0.92);
    const sy = horizonY - rng.range(24, horizonY * 0.7) + Math.sin(t * 1.8 + i) * 10 * scale;
    const sp = 0.5 + 0.5 * Math.sin(t * 3 + i * 2);
    drawSparkleStar(ctx, sx, sy, 6.5 * scale * sp, i % 2 === 0 ? '#67E8F9' : '#E9D5FF');
  }
}

/**
 * VARIANT 8: UNDERGROUND SHAFT — Vertical bunker elevator / escalator shaft:
 * Deep subterranean concrete/rock shaft walls, vertical steel guide rails,
 * diagonal escalator/ladder rails with moving direction chevrons, caution hazard strips,
 * optional stenciled level number, and 2.5D grated steel elevator catwalk!
 */
function renderUndergroundShaft(
  ctx: Canvas2DLike,
  m: StageMetrics,
  opts: SceneryRenderOptions,
): void {
  const { x0, y0, fullW, horizonY, scale, t, camX, camY, w } = m;
  const accent = opts.accentColor ?? '#F59E0B';
  const dir = opts.shaftDirection === 'up' ? -1 : 1;

  // Subterranean rock-concrete shaft wall
  drawConcreteWall(ctx, x0, y0, fullW, horizonY - y0 + 14, opts.seed ?? 408, scale, {
    topHex: '#1B2230',
    midHex: '#283142',
    bottomHex: '#151B26',
    panelW: 190 * scale,
    panelH: 150 * scale,
    scrollX: camX * 0.35,
  });

  // Recessed central vertical elevator shaft channel with moving cable guide
  const shaftW = clamp(w * 0.48, 220, 920);
  const shaftX = w * 0.5 - shaftW * 0.5 - camX * 0.18;
  drawVerticalGradient(ctx, shaftX, y0, shaftW, horizonY - y0 + 10, [
    [0, '#0D131F'],
    [0.5, '#162033'],
    [1, '#0F172A'],
  ]);

  // Diagonal maintenance escalator / shaft ladder rail running across back wall
  const railX0 = shaftX + shaftW * 0.1;
  const railX1 = shaftX + shaftW * 0.9;
  const railY0 = dir > 0 ? y0 + 18 * scale : horizonY - 22 * scale;
  const railY1 = dir > 0 ? horizonY - 22 * scale : y0 + 18 * scale;

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = Math.max(8, 16 * scale);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(railX0, railY0);
  ctx.lineTo(railX1, railY1);
  ctx.stroke();

  // Animated escalator steps / ladder rungs moving along shaft rail
  const steps = 10;
  const stepShift = wrapMod(t * 0.55 * dir + camY * 0.004, 1);
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = Math.max(2.5, 4.5 * scale);
  ctx.beginPath();
  for (let i = 0; i < steps; i += 1) {
    const u = wrapMod(i / steps + stepShift, 1);
    const rx = lerp(railX0, railX1, u);
    const ry = lerp(railY0, railY1, u);
    ctx.moveTo(rx - 14 * scale, ry - 4 * scale);
    ctx.lineTo(rx + 14 * scale, ry - 4 * scale);
  }
  ctx.stroke();

  // Glowing directional shaft chevrons on side rails
  for (const fx of [shaftX + 18 * scale, shaftX + shaftW - 18 * scale]) {
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(fx - 10 * scale, y0, 20 * scale, horizonY - y0);
    ctx.strokeStyle = hexToRgba(accent, 0.72);
    ctx.lineWidth = Math.max(2, 3 * scale);
    ctx.beginPath();
    for (let c = 0; c < 4; c += 1) {
      const cy = y0 + wrapMod(c * (horizonY * 0.25) + t * 80 * dir + camY * 0.4, Math.max(60, horizonY - y0));
      ctx.moveTo(fx - 7 * scale, cy - 5 * scale * dir);
      ctx.lineTo(fx, cy + 5 * scale * dir);
      ctx.lineTo(fx + 7 * scale, cy - 5 * scale * dir);
    }
    ctx.stroke();
  }

  // Caution warning strips flanking shaft walls + warm amber shaft beacons
  const stripW = clamp(24 * scale, 10, 30);
  drawHazardStripe(ctx, shaftX - stripW, y0, stripW, horizonY - y0 + 4, 14 * scale);
  drawHazardStripe(ctx, shaftX + shaftW, y0, stripW, horizonY - y0 + 4, 14 * scale);

  const pulse = 0.55 + 0.45 * Math.sin(t * 6);
  for (const bx of [w * 0.14 - camX * 0.22, w * 0.86 - camX * 0.22]) {
    drawRadialGlow(ctx, bx, horizonY * 0.28, 3, 56 * scale * pulse, '#F59E0B', 0.42, 0.14);
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(bx, horizonY * 0.28, 7 * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  drawStenciledLevelNumber(ctx, m, opts.levelStencil);
  drawDiegeticWallPlaque(ctx, m, opts.roomLabel, accent);

  drawPerspectiveFloor(ctx, m, 'iron_catwalk', {
    seed: opts.seed ?? 408,
    accentColor: accent,
    baseboardHex: '#1E293B',
  });
}

/**
 * VARIANT 9: CRYSTAL CAVERN — Luminous deep indigo subterranean geode:
 * Deep midnight-violet crystal walls, sharp amethyst stalactites,
 * glowing faceted crystal spires with luminous internal bevels, warm lantern pool,
 * and 2.5D glowing amethyst-veined cavern stone floor!
 */
function renderCrystalCavern(
  ctx: Canvas2DLike,
  m: StageMetrics,
  opts: SceneryRenderOptions,
  rng: SeededRandom,
): void {
  const { x0, y0, fullW, horizonY, scale, t, camX, w } = m;
  const accent = opts.accentColor ?? '#E879F9';

  // Deep luminous royal-indigo cavern backdrop
  drawVerticalGradient(ctx, x0, y0, fullW, horizonY - y0 + 24, [
    [0, '#070A1F'],
    [0.45, '#131842'],
    [0.82, '#22215E'],
    [1, '#191947'],
  ]);

  // Ambient central crystal bloom
  drawRadialGlow(ctx, w * 0.5, horizonY * 0.58, 12 * scale, Math.min(w, horizonY) * 0.72, '#38BDF8', 0.28, 0.1);

  // Faceted deep-indigo stalactite ceiling silhouette (batched)
  const ceilShift = wrapMod(camX * 0.28, 160 * scale);
  ctx.fillStyle = '#0B0E28';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(m.x1, y0);
  ctx.lineTo(m.x1, y0 + 54 * scale);
  for (let sx = m.x1 + 110 * scale - ceilShift; sx >= x0 - 110 * scale; sx -= 76 * scale) {
    const stH = (44 + ((Math.abs(Math.round(sx)) * 19) % 86)) * scale;
    ctx.lineTo(sx, y0 + 24 * scale);
    ctx.lineTo(sx - 18 * scale, y0 + 24 * scale + stH);
    ctx.lineTo(sx - 40 * scale, y0 + 22 * scale);
  }
  ctx.lineTo(x0, y0 + 54 * scale);
  ctx.closePath();
  ctx.fill();

  // 2.5D crystal cavern rock floor
  drawPerspectiveFloor(ctx, m, 'cavern_rock', {
    seed: opts.seed ?? 409,
    accentColor: accent,
  });

  // Glowing faceted crystal spires flanking chamber
  const drawCrystalSpire = (cx: number, cy: number, sMul: number, mainCol: string, hiCol: string): void => {
    const h = 155 * scale * sMul;
    const cw = 42 * scale * sMul;
    const pulse = 0.86 + 0.14 * Math.sin(t * 2.5 + cx * 0.02);
    drawRadialGlow(ctx, cx, cy - h * 0.45, 4, h * 0.9 * pulse, mainCol, 0.36, 0.12);

    ctx.fillStyle = mainCol;
    ctx.strokeStyle = DEPTH_INK.plum;
    ctx.lineWidth = m.midStroke;
    ctx.beginPath();
    ctx.moveTo(cx - cw * 0.5, cy + 4);
    ctx.lineTo(cx - cw * 0.42, cy - h * 0.7);
    ctx.lineTo(cx, cy - h);
    ctx.lineTo(cx + cw * 0.42, cy - h * 0.68);
    ctx.lineTo(cx + cw * 0.5, cy + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bright luminous crystal facet
    ctx.fillStyle = hexToRgba(hiCol, 0.72);
    ctx.beginPath();
    ctx.moveTo(cx, cy - h);
    ctx.lineTo(cx - cw * 0.42, cy - h * 0.7);
    ctx.lineTo(cx - cw * 0.08, cy + 2);
    ctx.lineTo(cx, cy + 2);
    ctx.closePath();
    ctx.fill();
  };

  const cShift = camX * 0.36;
  drawCrystalSpire(w * 0.11 - cShift * 0.4, horizonY + 12 * scale, 1.05, '#06B6D4', '#E0F2FE');
  drawCrystalSpire(w * 0.17 - cShift * 0.4, horizonY + 14 * scale, 0.76, '#A855F7', '#F3E8FF');
  drawCrystalSpire(w * 0.84 - cShift * 0.4, horizonY + 14 * scale, 0.82, '#E879F9', '#FAE8FF');
  drawCrystalSpire(w * 0.9 - cShift * 0.4, horizonY + 12 * scale, 1.12, '#22D3EE', '#ECFEFF');
  drawCrystalSpire(w * 0.46 - cShift * 0.3, horizonY + 8 * scale, 0.65, '#818CF8', '#E0E7FF');

  // Floating luminescent crystal dust particles (batched)
  ctx.fillStyle = 'rgba(233, 213, 255, 0.72)';
  ctx.beginPath();
  for (let i = 0; i < 18; i += 1) {
    const px = w * rng.range(0.06, 0.94);
    const py = horizonY - rng.range(18, horizonY * 0.78) + Math.sin(t * 2 + i) * 10 * scale;
    const pr = rng.range(1.6, 3.6) * scale;
    ctx.moveTo(px + pr, py);
    ctx.arc(px, py, pr, 0, Math.PI * 2);
  }
  ctx.fill();
}

/**
 * VARIANT 10: LAVA CORE — Pressurized inner-core magma chamber:
 * Intense crimson-obsidian heat walls, heavy curved titanium pressure bulkheads,
 * glowing branching molten magma wall veins, pressure vent plumes,
 * and 2.5D glowing iron catwalk suspended over white-hot planetary core!
 */
function renderLavaCore(
  ctx: Canvas2DLike,
  m: StageMetrics,
  opts: SceneryRenderOptions,
  rng: SeededRandom,
): void {
  const { x0, y0, fullW, horizonY, scale, t, camX, w } = m;
  const accent = opts.accentColor ?? '#FF5500';
  const flicker = 0.88 + 0.12 * Math.sin(t * 9.5);

  // Superheated inner-core crimson-to-obsidian gradient
  drawVerticalGradient(ctx, x0, y0, fullW, horizonY - y0 + 24, [
    [0, '#160608'],
    [0.42, '#3A0E11'],
    [0.78, '#6B1C14'],
    [1, '#A12A14'],
  ]);

  // Central core pressure glow
  drawRadialGlow(ctx, w * 0.5, horizonY * 0.76, 18 * scale, Math.min(w, horizonY) * 0.78 * flicker, '#FF6B00', 0.44, 0.16);

  // Branching glowing molten magma veins across back rock wall (3 batched passes)
  const veins: Array<Array<[number, number]>> = [];
  for (let v = 0; v < 5; v += 1) {
    let vx = w * (0.14 + v * 0.18) - camX * 0.25;
    let vy = y0 + 18 * scale;
    const pts: Array<[number, number]> = [[vx, vy]];
    for (let s = 0; s < 4; s += 1) {
      vx += rng.range(-36, 36) * scale;
      vy += (horizonY - y0) * 0.22;
      pts.push([vx, vy]);
    }
    veins.push(pts);
  }
  const strokeVeins = (col: string, lw: number): void => {
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const pts of veins) {
      ctx.moveTo(pts[0]![0], pts[0]![1]);
      for (let i = 1; i < pts.length; i += 1) {
        ctx.lineTo(pts[i]![0], pts[i]![1]);
      }
    }
    ctx.stroke();
  };
  strokeVeins('rgba(234, 88, 12, 0.52)', Math.max(7, 14 * scale));
  strokeVeins('#FF7A00', Math.max(3, 6 * scale));
  strokeVeins('#FEF08A', Math.max(1.4, 2.5 * scale));

  // Heavy curved heat-shield pressure bulkheads on left & right walls
  const ribW = clamp(64 * scale, 28, 82);
  for (const side of [-1, 1] as const) {
    const rx = side < 0 ? x0 : m.x1 - ribW;
    ctx.fillStyle = '#241416';
    ctx.strokeStyle = DEPTH_INK.volcano;
    ctx.lineWidth = m.midStroke;
    ctx.fillRect(rx, y0, ribW, horizonY - y0 + 10);
    ctx.strokeRect(rx, y0, ribW, horizonY - y0 + 10);
    // Glowing pressure slit vents
    ctx.fillStyle = '#FF7A00';
    for (let k = 1; k <= 4; k += 1) {
      const vy = y0 + (k / 5) * (horizonY - y0);
      ctx.fillRect(rx + ribW * 0.24, vy, ribW * 0.52, 8 * scale);
    }
  }

  // Rising glowing core embers (batched)
  ctx.fillStyle = 'rgba(254, 240, 138, 0.82)';
  ctx.beginPath();
  for (let i = 0; i < 16; i += 1) {
    const ex = x0 + wrapMod(rng.range(0, fullW) + Math.sin(t * 2.4 + i) * 20 * scale, fullW);
    const ey = horizonY - wrapMod(rng.range(0, horizonY) + t * rng.range(45, 90), horizonY);
    const er = rng.range(1.5, 3.4) * scale;
    ctx.moveTo(ex + er, ey);
    ctx.arc(ex, ey, er, 0, Math.PI * 2);
  }
  ctx.fill();

  drawDiegeticWallPlaque(ctx, m, opts.roomLabel, accent);

  drawPerspectiveFloor(ctx, m, 'iron_catwalk', {
    seed: opts.seed ?? 410,
    accentColor: '#FF5500',
    baseboardHex: '#2C0E0A',
  });
}

/**
 * VARIANT 11: MOON SURFACE — Starry deep cosmos, iconic Earthrise horizon disc,
 * distant lunar crater ridges & 2.5D silver-regolith cratered moon surface!
 */
function renderMoonSurface(
  ctx: Canvas2DLike,
  m: StageMetrics,
  _opts: SceneryRenderOptions,
  rng: SeededRandom,
): void {
  const { x0, y0, y1, fullW, horizonY, scale, t, camX, w } = m;

  // Deep velvety starry cosmos sky
  drawVerticalGradient(ctx, x0, y0, fullW, horizonY - y0 + 18, [
    [0, '#02040D'],
    [0.55, '#070E22'],
    [1, '#0F1A36'],
  ]);

  // Crisp batched starfield + twinkling hero stars
  ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
  ctx.beginPath();
  for (let i = 0; i < 54; i += 1) {
    const sx = wrapMod(rng.range(0, w) - camX * 0.03, w);
    const sy = rng.range(Math.max(6, y0 + 8), horizonY * 0.82);
    const sr = rng.range(1, 2.3) * scale;
    ctx.moveTo(sx + sr, sy);
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
  }
  ctx.fill();

  for (let i = 0; i < 6; i += 1) {
    const sx = wrapMod(rng.range(0, w) - camX * 0.04, w);
    const sy = rng.range(horizonY * 0.08, horizonY * 0.56);
    const pulse = 0.55 + 0.45 * Math.sin(t * 2.5 + i * 1.6);
    drawSparkleStar(ctx, sx, sy, 6 * scale * pulse, '#E0F2FE');
  }

  // Iconic Luminous Earthrise Disc in Lunar Sky
  const ex = w * 0.24 - camX * 0.05;
  const ey = horizonY * 0.34;
  const er = clamp(66 * scale, 28, 84);
  drawRadialGlow(ctx, ex, ey, er * 0.78, er * 1.48, '#38BDF8', 0.42, 0.14);

  const earthGrad = ctx.createRadialGradient(ex - er * 0.28, ey - er * 0.26, er * 0.1, ex, ey, er);
  earthGrad.addColorStop(0, '#60D5FF');
  earthGrad.addColorStop(0.55, '#0284C7');
  earthGrad.addColorStop(1, '#082F49');
  ctx.fillStyle = earthGrad;
  ctx.beginPath();
  ctx.arc(ex, ey, er, 0, Math.PI * 2);
  ctx.fill();

  // Stylized emerald continents & cloud curl clipped inside Earthrise disc
  ctx.save();
  ctx.beginPath();
  ctx.arc(ex, ey, er * 0.98, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#4ADE80';
  ctx.beginPath();
  ctx.ellipse(ex - er * 0.2, ey - er * 0.14, er * 0.36, er * 0.24, -0.3, 0, Math.PI * 2);
  ctx.ellipse(ex + er * 0.34, ey + er * 0.16, er * 0.28, er * 0.32, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
  ctx.beginPath();
  ctx.ellipse(ex - er * 0.08, ey - er * 0.48, er * 0.52, er * 0.12, 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Distant silver-slate lunar crater ridge silhouettes (0px outline)
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.moveTo(x0, horizonY + 12);
  for (let hx = x0; hx <= m.x1 + 80; hx += 80) {
    const hy = horizonY - (26 + Math.abs(Math.sin((hx + camX * 0.16) * 0.006)) * 42) * scale;
    ctx.lineTo(hx, hy);
  }
  ctx.lineTo(m.x1, horizonY + 12);
  ctx.closePath();
  ctx.fill();

  // 2.5D Cratered Silver Lunar Regolith Floor
  const floorH = Math.max(18, y1 - horizonY);
  drawVerticalGradient(ctx, x0, horizonY, fullW, floorH, [
    [0, '#CBD5E1'],
    [0.36, '#94A3B8'],
    [1, '#475569'],
  ]);

  // Foreshortened shaded lunar craters across ground
  for (let c = 0; c < 6; c += 1) {
    const cx = wrapMod(rng.range(0, fullW) - camX * 0.85, fullW) + x0;
    const cy = horizonY + rng.range(16, Math.max(26, floorH * 0.65));
    const rx = rng.range(38, 84) * scale;
    const ry = rx * 0.26;
    ctx.fillStyle = 'rgba(51, 65, 85, 0.55)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.52)';
    ctx.lineWidth = Math.max(1.5, 2.5 * scale);
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2 * scale, rx, ry, 0, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
  }

  // Crisp bright lunar horizon edge
  ctx.fillStyle = 'rgba(241, 245, 249, 0.38)';
  ctx.fillRect(x0, horizonY, fullW, Math.max(2, 3 * scale));
}

/**
 * VARIANT 12: COZY GARDEN — Sunlit flowerbed, wooden picket fence, warm garden lantern,
 * and central stone sprout-pedestal lawn!
 */
function renderCozyGarden(
  ctx: Canvas2DLike,
  m: StageMetrics,
  opts: SceneryRenderOptions,
  rng: SeededRandom,
): void {
  const { x0, y0, fullW, horizonY, floorY, scale, t, camX, w } = m;

  // Warm sunlit pastel garden sky
  drawVerticalGradient(ctx, x0, y0, fullW, horizonY - y0 + 24, [
    [0, '#4FA8EC'],
    [0.52, '#99DCFA'],
    [0.86, '#DDF6E8'],
    [1, '#FEF6D8'],
  ]);

  // Fluffy drifting clouds (0px outline)
  for (let i = 0; i < 4; i += 1) {
    const cx = wrapMod(rng.range(0, w + 280) + t * (8 + i * 2) - camX * 0.08, w + 320) - 160;
    const cy = horizonY * rng.range(0.14, 0.42);
    const cw = rng.range(130, 210) * scale;
    drawPainterlyCloud(ctx, cx, cy, cw, cw * 0.4, 0.92, '#FFFFFF', '#DDF3FC');
  }

  // Rolling sage garden hills (0px outline)
  ctx.fillStyle = '#84CC7B';
  ctx.beginPath();
  ctx.moveTo(x0, horizonY + 12);
  for (let hx = x0; hx <= m.x1 + 80; hx += 80) {
    ctx.lineTo(hx, horizonY - (34 + Math.sin((hx + camX * 0.2) * 0.005) * 22) * scale);
  }
  ctx.lineTo(m.x1, horizonY + 12);
  ctx.closePath();
  ctx.fill();

  // Cozy cottage tucked in far left background
  const midShift = camX * 0.42;
  drawDetailedCottage(
    ctx,
    w * 0.16 - midShift * 0.4,
    horizonY + 6 * scale,
    clamp(185 * scale, 82, 224),
    clamp(176 * scale, 78, 210),
    scale * 0.85,
    { timeSec: t },
  );

  // 2.5D lush meadow garden lawn
  drawPerspectiveFloor(ctx, m, 'meadow_grass', { seed: opts.seed ?? 412 });

  // White wooden picket fence spanning across garden
  drawWhitePicketFence(ctx, x0, m.x1, horizonY + 4 * scale, clamp(44 * scale, 18, 52), scale, false);

  // Lush 2-pass flowering garden bushes & shade tree
  const bushPal = { base: '#3CA340', highlight: '#6AD15B', shadow: '#27772C', outline: DEPTH_INK.foliage };
  drawLayeredBush(ctx, w * 0.34 - midShift * 0.42, horizonY + 10 * scale, 96 * scale, 54 * scale, scale, bushPal);
  drawLayeredBush(ctx, w * 0.7 - midShift * 0.42, horizonY + 10 * scale, 108 * scale, 60 * scale, scale, bushPal);
  drawLayeredCartoonTree(ctx, w * 0.88 - midShift * 0.4, horizonY + 10 * scale, clamp(220 * scale, 90, 260), scale, rng, {
    withApples: true,
  });

  // Central flat mossy garden stone pedestal area
  const pedX = w * 0.5 - midShift * 0.25;
  const pedY = horizonY + m.stageDepth * 0.42;
  const pedW = clamp(180 * scale, 78, 220);
  ctx.fillStyle = '#94A3B8';
  ctx.strokeStyle = DEPTH_INK.limestone;
  ctx.lineWidth = m.midStroke;
  ctx.beginPath();
  ctx.ellipse(pedX, pedY, pedW * 0.5, 16 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Warm garden lantern post beside stone pedestal
  const lanX = w * 0.62 - midShift * 0.4;
  const lanTop = horizonY - clamp(132 * scale, 56, 158);
  ctx.fillStyle = '#4B3626';
  ctx.strokeStyle = DEPTH_INK.wood;
  ctx.lineWidth = m.fineStroke;
  ctx.fillRect(lanX - 4 * scale, lanTop, 8 * scale, horizonY + 8 * scale - lanTop);
  ctx.strokeRect(lanX - 4 * scale, lanTop, 8 * scale, horizonY + 8 * scale - lanTop);
  drawRadialGlow(ctx, lanX, lanTop, 3, 72 * scale, '#FEF08A', 0.44, 0.14);
  ctx.fillStyle = '#FEF08A';
  drawRoundedRect(ctx, lanX - 9 * scale, lanTop - 10 * scale, 18 * scale, 20 * scale, 4 * scale);
  ctx.fill();
  ctx.stroke();

  // Vibrant flowerbed tufts & blossoms across meadow
  const soilStartY = floorY + m.stageDepth * 0.46;
  drawGrassTuftsAndFlowers(ctx, x0, m.x1, horizonY + 8 * scale, soilStartY, 40, scale, rng, '#2E7D32', [
    '#F43F5E',
    '#FACC15',
    '#A855F7',
    '#FB923C',
  ]);
}

