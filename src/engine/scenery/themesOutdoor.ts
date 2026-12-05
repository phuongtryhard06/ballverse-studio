import type { Canvas2DLike, SceneryRenderOptions, SeededRandom } from '../types';
import { clamp, drawRoundedRect, hexToRgba, lerp } from '../utils/draw';
import {
  drawDetailedCottage,
  drawFarmBarn,
  drawObliqueMayanPyramid,
  drawSouvenirStall,
  drawWhitePicketFence,
  drawWoodenSignpost,
} from './architecture';
import {
  drawGrassTuftsAndFlowers,
  drawLayeredBush,
  drawLayeredCartoonTree,
  drawPainterlyCloud,
  drawPineTree,
  drawSaguaroCactus,
} from './foliage';
import { drawVolumetricBeam } from './lighting';
import { drawPerspectiveFloor, drawSubsoilCutaway } from './materials';
import {
  DEPTH_INK,
  drawRadialGlow,
  drawSparkleStar,
  drawVerticalGradient,
  type StageMetrics,
  wrapMod,
} from './paletteAndDepth';

/**
 * 1. SUNNY VILLAGE — 5-layer depth stack matching studio cartoon standards:
 *    L0 Luminous sky + radiant sun + 0px painterly clouds
 *    L1 Hazy snow-capped alpine peaks (0px outline)
 *    L2 Rolling sunlit sage hills + distant farm barn & trees (0px)
 *    L3 Detailed terracotta-shingled cottage (chimney w/ smoke), stocked SOUVENIRS stall,
 *       2-pass union-canopy apple trees, white picket fence
 *    L4 2.5D lush meadow floor w/ grass tufts & wildflowers + refined subsoil cutaway below feet!
 */
export function renderSunnyVillage(
  ctx: Canvas2DLike,
  m: StageMetrics,
  _opts: SceneryRenderOptions,
  rng: SeededRandom,
): void {
  const { x0, y0, fullW, horizonY, floorY, scale, t, camX, w } = m;

  // L0: Vibrant daylight sky gradient
  drawVerticalGradient(ctx, x0, y0, fullW, horizonY - y0 + 24, [
    [0, '#4FA8EC'],
    [0.48, '#8DD5FA'],
    [0.85, '#C8EEFC'],
    [1, '#E6F9FF'],
  ]);

  // Radiant golden sun with soft layered radial halo (zero blur API overhead)
  const sunX = w * 0.84 - camX * 0.04;
  const sunY = horizonY * 0.22;
  const sunR = clamp(54 * scale, 22, 68);
  drawRadialGlow(ctx, sunX, sunY, sunR * 0.5, sunR * 3.8, '#FFF7B0', 0.48, 0.16);
  ctx.fillStyle = '#FFF9C4';
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(sunX - sunR * 0.16, sunY - sunR * 0.16, sunR * 0.62, 0, Math.PI * 2);
  ctx.fill();

  // Fluffy 0px-outline painterly clouds drifting across sky
  for (let i = 0; i < 5; i += 1) {
    const cx = wrapMod(rng.range(0, w + 320) + t * (10 + i * 3) - camX * 0.1, w + 360) - 180;
    const cy = horizonY * rng.range(0.14, 0.44);
    const cw = rng.range(135, 220) * scale;
    drawPainterlyCloud(ctx, cx, cy, cw, cw * 0.42, 0.92, '#FFFFFF', '#D6EEFB');
  }

  // L1: Distant snow-capped alpine mountain range (0px outline + atmospheric haze!)
  const mtnShift = wrapMod(camX * 0.12, w * 0.8);
  ctx.fillStyle = '#9BC6DF';
  ctx.beginPath();
  ctx.moveTo(x0, horizonY + 12);
  const peaks: Array<[number, number]> = [
    [-0.1, 0.42],
    [0.14, 0.26],
    [0.34, 0.44],
    [0.56, 0.2],
    [0.78, 0.38],
    [0.98, 0.24],
    [1.18, 0.4],
  ];
  for (const [fx, fy] of peaks) {
    ctx.lineTo(w * fx - mtnShift * 0.35, horizonY - horizonY * fy);
  }
  ctx.lineTo(m.x1, horizonY + 12);
  ctx.closePath();
  ctx.fill();

  // Soft snow caps on mountain peaks (0px outline)
  ctx.fillStyle = 'rgba(244, 250, 255, 0.78)';
  for (const [fx, fy] of [peaks[1]!, peaks[3]!, peaks[5]!]) {
    const px = w * fx - mtnShift * 0.35;
    const py = horizonY - horizonY * fy;
    const sh = horizonY * fy * 0.34;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + sh * 1.15, py + sh);
    ctx.quadraticCurveTo(px + sh * 0.35, py + sh * 0.78, px, py + sh * 1.05);
    ctx.quadraticCurveTo(px - sh * 0.45, py + sh * 0.75, px - sh * 1.05, py + sh);
    ctx.closePath();
    ctx.fill();
  }

  // L2: Rolling aerial-haze sage hills (0px outline!)
  const hillShift = camX * 0.22;
  ctx.fillStyle = '#89C982';
  ctx.beginPath();
  ctx.moveTo(x0, horizonY + 12);
  for (let hx = x0; hx <= m.x1 + 80; hx += 80) {
    const hy = horizonY - (42 + Math.sin((hx + hillShift) * 0.0045) * 32 + Math.cos((hx + hillShift) * 0.002) * 18) * scale;
    ctx.lineTo(hx, hy);
  }
  ctx.lineTo(m.x1, horizonY + 12);
  ctx.closePath();
  ctx.fill();

  // Closer warm emerald hill ridge + distant desaturated farm barn & background trees
  ctx.fillStyle = '#6DC065';
  ctx.beginPath();
  ctx.moveTo(x0, horizonY + 14);
  for (let hx = x0; hx <= m.x1 + 80; hx += 80) {
    const hy = horizonY - (22 + Math.sin((hx + hillShift * 1.3 + 220) * 0.0055) * 20) * scale;
    ctx.lineTo(hx, hy);
  }
  ctx.lineTo(m.x1, horizonY + 14);
  ctx.closePath();
  ctx.fill();

  // Distant atmospheric barn & hazy trees on hill crest (0px outline)
  drawFarmBarn(ctx, w * 0.46 - camX * 0.28, horizonY - 14 * scale, 74 * scale, 56 * scale, scale * 0.72, true);
  drawLayeredCartoonTree(ctx, w * 0.38 - camX * 0.32, horizonY - 10 * scale, 96 * scale, scale * 0.65, rng, { desaturated: true });
  drawLayeredCartoonTree(ctx, w * 0.54 - camX * 0.32, horizonY - 12 * scale, 88 * scale, scale * 0.6, rng, { desaturated: true });

  // L3: Grounded 2.5D walkable lush meadow plane
  drawPerspectiveFloor(ctx, m, 'meadow_grass', { seed: 701 });

  // Midground White Picket Fence running cleanly along horizonY
  drawWhitePicketFence(ctx, x0, m.x1, horizonY + 5 * scale, clamp(42 * scale, 18, 52), scale, false);

  // Midground Detailed Cottage (left) + Stocked Souvenir Stall (right) + Clean 2-Pass Apple Trees!
  const midShift = camX * 0.55;
  drawLayeredCartoonTree(ctx, w * 0.06 - midShift * 0.4, horizonY + 8 * scale, clamp(230 * scale, 95, 270), scale, rng, {
    withApples: true,
  });
  drawDetailedCottage(
    ctx,
    w * 0.22 - midShift * 0.45,
    horizonY + 10 * scale,
    clamp(235 * scale, 95, 280),
    clamp(225 * scale, 90, 265),
    scale,
    { timeSec: t },
  );
  drawSouvenirStall(
    ctx,
    w * 0.78 - midShift * 0.45,
    horizonY + 10 * scale,
    clamp(195 * scale, 82, 235),
    clamp(178 * scale, 74, 215),
    scale,
  );
  drawLayeredCartoonTree(ctx, w * 0.94 - midShift * 0.4, horizonY + 10 * scale, clamp(245 * scale, 100, 285), scale, rng, {
    withApples: true,
  });

  // Clean 2-pass bushes tucked beside fence & cottage
  const bushPal = { base: '#3CA340', highlight: '#6AD15B', shadow: '#27772C', outline: DEPTH_INK.foliage };
  drawLayeredBush(ctx, w * 0.36 - midShift * 0.45, horizonY + 12 * scale, 74 * scale, 44 * scale, scale, bushPal);
  drawLayeredBush(ctx, w * 0.65 - midShift * 0.45, horizonY + 12 * scale, 82 * scale, 48 * scale, scale, bushPal);

  // L4: Grass tufts & tiny wildflowers across the 2.5D walkable meadow band
  const soilStartY = floorY + m.stageDepth * 0.44;
  drawGrassTuftsAndFlowers(ctx, x0, m.x1, horizonY + 8 * scale, soilStartY - 8 * scale, 32, scale, rng, '#398A2B');

  // Refined stratified subsoil cutaway positioned cleanly BELOW character feet!
  drawSubsoilCutaway(ctx, m, soilStartY, 701, false);
}

/**
 * 2. NIGHT YARD — Moonlit cozy backyard matching studio reference:
 *    Starry deep indigo sky + cratered luminous moon + moonlit clouds ->
 *    Detailed shingled cottage with warm glowing window spilling golden light onto yard ->
 *    Warm yard lantern post, white picket fence, grooved tree stump, clean 2-pass dark bushes,
 *    glowing fireflies, 2.5D grass & stone path above dark subsoil cutaway!
 */
export function renderNightYard(
  ctx: Canvas2DLike,
  m: StageMetrics,
  _opts: SceneryRenderOptions,
  rng: SeededRandom,
): void {
  const { x0, y0, fullW, horizonY, floorY, scale, t, camX, w } = m;

  // Deep velvety midnight sky
  drawVerticalGradient(ctx, x0, y0, fullW, horizonY - y0 + 24, [
    [0, '#070D21'],
    [0.48, '#121E3E'],
    [0.85, '#1D2F59'],
    [1, '#283D6B'],
  ]);

  // Twinkling batched starfield
  ctx.fillStyle = 'rgba(224, 242, 254, 0.85)';
  ctx.beginPath();
  for (let i = 0; i < 42; i += 1) {
    const sx = wrapMod(rng.range(0, w) - camX * 0.05, w);
    const sy = rng.range(Math.max(8, y0 + 12), horizonY * 0.74);
    const sr = rng.range(1.1, 2.8) * scale;
    ctx.moveTo(sx + sr, sy);
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
  }
  ctx.fill();

  for (let i = 0; i < 6; i += 1) {
    const sx = wrapMod(rng.range(0, w) - camX * 0.05, w);
    const sy = rng.range(horizonY * 0.08, horizonY * 0.55);
    const pulse = 0.55 + 0.45 * Math.sin(t * 2.8 + i * 1.7);
    drawSparkleStar(ctx, sx, sy, 6.5 * scale * pulse, '#FEF9C3');
  }

  // Luminous cratered full moon + atmospheric halo
  const moonX = w * 0.85 - camX * 0.04;
  const moonY = horizonY * 0.22;
  const moonR = clamp(50 * scale, 22, 62);
  drawRadialGlow(ctx, moonX, moonY, moonR * 0.6, moonR * 3.8, '#DBEAFE', 0.34, 0.12);
  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
  ctx.fill();
  // Subtle moon craters
  ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.beginPath();
  ctx.arc(moonX - moonR * 0.26, moonY - moonR * 0.14, moonR * 0.2, 0, Math.PI * 2);
  ctx.arc(moonX + moonR * 0.24, moonY + moonR * 0.22, moonR * 0.15, 0, Math.PI * 2);
  ctx.arc(moonX + moonR * 0.12, moonY - moonR * 0.34, moonR * 0.1, 0, Math.PI * 2);
  ctx.fill();

  // Translucent drifting moonlit clouds (0px outline)
  for (let i = 0; i < 4; i += 1) {
    const cx = wrapMod(rng.range(0, w + 280) + t * (6 + i * 2) - camX * 0.09, w + 320) - 160;
    const cy = horizonY * rng.range(0.18, 0.46);
    const cw = rng.range(140, 220) * scale;
    drawPainterlyCloud(ctx, cx, cy, cw, cw * 0.38, 0.36, '#465B89', '#25355C');
  }

  // Far silhouetted nocturnal rolling hills (0px outline)
  ctx.fillStyle = '#14223B';
  ctx.beginPath();
  ctx.moveTo(x0, horizonY + 12);
  for (let hx = x0; hx <= m.x1 + 80; hx += 80) {
    const hy = horizonY - (34 + Math.sin((hx + camX * 0.18) * 0.005) * 24) * scale;
    ctx.lineTo(hx, hy);
  }
  ctx.lineTo(m.x1, horizonY + 12);
  ctx.closePath();
  ctx.fill();

  // 2.5D moonlit meadow lawn
  drawPerspectiveFloor(ctx, m, 'meadow_grass', { seed: 102, nightMode: true });

  // Stone paved yard path segment on right half of 2.5D ground
  const pathTop = horizonY + m.stageDepth * 0.25;
  const pathH = m.stageDepth * 0.85;
  drawVerticalGradient(ctx, w * 0.46, pathTop, m.x1 - w * 0.46, pathH, [
    [0, '#5E6472'],
    [1, '#3D4350'],
  ]);
  ctx.fillStyle = 'rgba(226, 232, 240, 0.14)';
  ctx.fillRect(w * 0.46, pathTop, m.x1 - w * 0.46, Math.max(2, 3 * scale));

  // White picket fence on left/center + cozy metal garden watering can beside fence!
  drawWhitePicketFence(ctx, x0, w * 0.56, horizonY + 5 * scale, clamp(42 * scale, 18, 52), scale, true);

  const canX = w * 0.4 - camX * 0.45 * 0.45;
  const canY = horizonY + 12 * scale;
  const canS = clamp(scale, 0.35, 1.3);
  ctx.fillStyle = '#64748B';
  ctx.strokeStyle = DEPTH_INK.nightHouse;
  ctx.lineWidth = m.fineStroke;
  ctx.beginPath();
  ctx.moveTo(canX - 10 * canS, canY);
  ctx.lineTo(canX - 8 * canS, canY - 18 * canS);
  ctx.lineTo(canX + 8 * canS, canY - 18 * canS);
  ctx.lineTo(canX + 10 * canS, canY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Watering can spout & handle
  ctx.beginPath();
  ctx.moveTo(canX + 8 * canS, canY - 6 * canS);
  ctx.lineTo(canX + 20 * canS, canY - 18 * canS);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(canX - 8 * canS, canY - 10 * canS, 6 * canS, Math.PI * 0.5, Math.PI * 1.5);
  ctx.stroke();

  // Detailed Moonlit Shingled Cottage with warm glowing windows spilling light onto yard!
  const midShift = camX * 0.45;
  drawDetailedCottage(
    ctx,
    w * 0.19 - midShift * 0.45,
    horizonY + 10 * scale,
    clamp(240 * scale, 98, 285),
    clamp(230 * scale, 94, 275),
    scale,
    { nightLit: true, timeSec: t },
  );

  // Clean 2-pass dark emerald night bushes & moonlit tree on right
  const nightBushPal = {
    base: '#1E4635',
    highlight: '#2B624B',
    shadow: '#122E23',
    outline: DEPTH_INK.foliageNight,
  };
  drawLayeredCartoonTree(ctx, w * 0.9 - midShift * 0.4, horizonY + 10 * scale, clamp(235 * scale, 96, 275), scale, rng, {
    nightMode: true,
  });
  drawLayeredBush(ctx, w * 0.74 - midShift * 0.45, horizonY + 10 * scale, 128 * scale, 74 * scale, scale, nightBushPal);
  drawLayeredBush(ctx, w * 0.37 - midShift * 0.45, horizonY + 10 * scale, 78 * scale, 46 * scale, scale, nightBushPal);

  // Warm Glowing Yard Lantern Post
  const postX = w * 0.68 - midShift * 0.45;
  const postH = clamp(150 * scale, 65, 175);
  const postTop = horizonY + 6 * scale - postH;
  ctx.fillStyle = '#3B2B23';
  ctx.strokeStyle = DEPTH_INK.nightHouse;
  ctx.lineWidth = m.midStroke;
  ctx.fillRect(postX - 5 * scale, postTop, 10 * scale, postH);
  ctx.strokeRect(postX - 5 * scale, postTop, 10 * scale, postH);
  ctx.fillRect(postX - 5 * scale, postTop, 36 * scale, 8 * scale);

  const lX = postX + 26 * scale;
  const lY = postTop + 18 * scale;
  drawRadialGlow(ctx, lX, lY, 4, 105 * scale, '#FDE047', 0.42, 0.14);
  ctx.fillStyle = '#FEF08A';
  drawRoundedRect(ctx, lX - 8 * scale, lY - 10 * scale, 16 * scale, 20 * scale, 3 * scale);
  ctx.fill();
  ctx.stroke();

  // Grooved Wooden Tree Stump in center-midground
  const stX = w * 0.48 - midShift * 0.45;
  const stW = clamp(66 * scale, 28, 78);
  const stH = clamp(54 * scale, 22, 64);
  const stY = horizonY + 12 * scale;
  ctx.fillStyle = '#5E4230';
  ctx.strokeStyle = DEPTH_INK.wood;
  ctx.lineWidth = m.midStroke;
  ctx.beginPath();
  ctx.moveTo(stX - stW * 0.56, stY);
  ctx.quadraticCurveTo(stX - stW * 0.44, stY - stH * 0.5, stX - stW * 0.42, stY - stH);
  ctx.lineTo(stX + stW * 0.42, stY - stH);
  ctx.quadraticCurveTo(stX + stW * 0.44, stY - stH * 0.5, stX + stW * 0.56, stY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Stump top rings
  ctx.fillStyle = '#8A674C';
  ctx.beginPath();
  ctx.ellipse(stX, stY - stH, stW * 0.42, stH * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Animated glowing golden fireflies drifting over bushes (3 batched passes — zero per-firefly gradient allocations)
  const fireflies: Array<[number, number, number]> = [];
  for (let f = 0; f < 10; f += 1) {
    const fx = w * rng.range(0.08, 0.92) + Math.sin(t * 1.4 + f * 2.1) * 24 * scale;
    const fy = horizonY - rng.range(10, 120) * scale + Math.cos(t * 1.9 + f) * 14 * scale;
    const pulse = 0.4 + 0.6 * Math.abs(Math.sin(t * 3.1 + f * 1.3));
    fireflies.push([fx, fy, pulse]);
  }
  ctx.fillStyle = 'rgba(254, 240, 138, 0.14)';
  ctx.beginPath();
  for (const [fx, fy, pulse] of fireflies) {
    const r = 14 * scale * pulse;
    ctx.moveTo(fx + r, fy);
    ctx.arc(fx, fy, r, 0, Math.PI * 2);
  }
  ctx.fill();

  ctx.fillStyle = 'rgba(254, 240, 138, 0.36)';
  ctx.beginPath();
  for (const [fx, fy, pulse] of fireflies) {
    const r = 7 * scale * pulse;
    ctx.moveTo(fx + r, fy);
    ctx.arc(fx, fy, r, 0, Math.PI * 2);
  }
  ctx.fill();

  ctx.fillStyle = '#FFFBEB';
  ctx.beginPath();
  const coreR = 2.2 * scale;
  for (const [fx, fy] of fireflies) {
    ctx.moveTo(fx + coreR, fy);
    ctx.arc(fx, fy, coreR, 0, Math.PI * 2);
  }
  ctx.fill();

  // Grass tufts + wildflowers + refined night subsoil cutaway
  const soilStartY = floorY + m.stageDepth * 0.46;
  drawGrassTuftsAndFlowers(ctx, x0, m.x1, horizonY + 8 * scale, soilStartY - 6 * scale, 26, scale, rng, '#1D4D37', [
    '#A78BFA',
    '#93C5FD',
    '#E0E7FF',
  ]);
  drawSubsoilCutaway(ctx, m, soilStartY, 102, true);
}

/**
 * 3. DESERT PYRAMIDS — Atmospheric golden sunset desert (0px outline on distant pyramids & dunes!):
 *    Sunset sky + radiant low sun + distant atmospheric Giza pyramids & Sphinx silhouette ->
 *    Sculpted layered dunes -> midground sandstone ruins, ribbed saguaro cacti, wooden QUICKSAND signpost ->
 *    2.5D wind-rippled golden sand stage floor!
 */
export function renderDesertPyramids(
  ctx: Canvas2DLike,
  m: StageMetrics,
  _opts: SceneryRenderOptions,
  rng: SeededRandom,
): void {
  const { x0, y0, fullW, horizonY, scale, t, camX, w } = m;

  // Warm dusty sunset apricot-to-sky gradient
  drawVerticalGradient(ctx, x0, y0, fullW, horizonY - y0 + 24, [
    [0, '#4E82C6'],
    [0.36, '#E89B62'],
    [0.72, '#F7BE72'],
    [1, '#FCE39C'],
  ]);

  // Low radiant desert sun + golden haze glow
  const sunX = w * 0.52 - camX * 0.04;
  const sunY = horizonY * 0.56;
  const sunR = clamp(68 * scale, 28, 86);
  drawRadialGlow(ctx, sunX, sunY, sunR * 0.4, sunR * 4.5, '#FEF3C7', 0.56, 0.2);
  ctx.fillStyle = '#FFFBEB';
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
  ctx.fill();

  // Warm sunset wispy clouds (0px outline)
  for (let i = 0; i < 4; i += 1) {
    const cx = wrapMod(rng.range(0, w + 320) + t * (6 + i * 2) - camX * 0.07, w + 360) - 180;
    const cy = horizonY * rng.range(0.14, 0.36);
    const cw = rng.range(145, 230) * scale;
    drawPainterlyCloud(ctx, cx, cy, cw, cw * 0.3, 0.65, '#FFF1D0', '#F4B47B');
  }

  // Far Atmospheric Giza Pyramids (0px outline! Lit golden left face + warm-umber shaded right face)
  const drawFarPyramid = (px: number, baseW: number, pyH: number, hazeAlpha: number): void => {
    const pyTop = horizonY - pyH;
    const ridgeX = px + baseW * 0.14;
    // Left sunlit face
    ctx.fillStyle = hazeAlpha > 0.2 ? '#D9A462' : '#D49449';
    ctx.beginPath();
    ctx.moveTo(px - baseW * 0.5, horizonY + 8);
    ctx.lineTo(px, pyTop);
    ctx.lineTo(ridgeX, horizonY + 8);
    ctx.closePath();
    ctx.fill();

    // Right shaded warm-umber face
    ctx.fillStyle = hazeAlpha > 0.2 ? '#AA7444' : '#965B30';
    ctx.beginPath();
    ctx.moveTo(px, pyTop);
    ctx.lineTo(px + baseW * 0.5, horizonY + 8);
    ctx.lineTo(ridgeX, horizonY + 8);
    ctx.closePath();
    ctx.fill();

    // Subtle sunlit golden rim highlight along left slope
    ctx.strokeStyle = 'rgba(255, 245, 200, 0.55)';
    ctx.lineWidth = Math.max(1.5, 3 * scale);
    ctx.beginPath();
    ctx.moveTo(px - baseW * 0.5, horizonY + 6);
    ctx.lineTo(px, pyTop);
    ctx.stroke();

    // Faint weathered sandstone block course striations
    ctx.strokeStyle = 'rgba(92, 52, 24, 0.16)';
    ctx.lineWidth = Math.max(0.8, 1.1 * scale);
    ctx.beginPath();
    for (let r = 1; r < 6; r += 1) {
      const u = r / 6;
      const ry = lerp(pyTop, horizonY, u);
      ctx.moveTo(lerp(px, px - baseW * 0.5, u), ry);
      ctx.lineTo(lerp(px, px + baseW * 0.5, u), ry);
    }
    ctx.stroke();
  };

  const pShift = camX * 0.12;
  drawFarPyramid(w * 0.24 - pShift, clamp(340 * scale, 130, 410), clamp(230 * scale, 90, 275), 0.28);
  drawFarPyramid(w * 0.78 - pShift, clamp(420 * scale, 160, 500), clamp(285 * scale, 110, 340), 0.1);
  drawFarPyramid(w * 0.56 - pShift, clamp(210 * scale, 84, 255), clamp(145 * scale, 56, 175), 0.35);

  // Distant Sphinx Silhouette (0px outline, atmospheric sandstone haze)
  const spX = w * 0.08 - camX * 0.18;
  const spS = clamp(scale, 0.35, 1.3);
  ctx.fillStyle = '#B87D4B';
  ctx.beginPath();
  ctx.moveTo(spX - 45 * spS, horizonY + 4);
  ctx.lineTo(spX - 38 * spS, horizonY - 26 * spS);
  ctx.lineTo(spX - 24 * spS, horizonY - 56 * spS);
  ctx.lineTo(spX - 6 * spS, horizonY - 56 * spS);
  ctx.lineTo(spX + 4 * spS, horizonY - 34 * spS);
  ctx.lineTo(spX + 48 * spS, horizonY - 30 * spS);
  ctx.lineTo(spX + 62 * spS, horizonY + 4);
  ctx.closePath();
  ctx.fill();

  // Layered smooth sculpted dunes (0px outline — lit crests + violet-amber shadow troughs!)
  ctx.fillStyle = '#E5AD5E';
  ctx.beginPath();
  ctx.moveTo(x0, horizonY + 14);
  for (let dx = x0; dx <= m.x1 + 80; dx += 80) {
    const dy = horizonY - (28 + Math.sin((dx + camX * 0.22) * 0.0042) * 24) * scale;
    ctx.lineTo(dx, dy);
  }
  ctx.lineTo(m.x1, horizonY + 14);
  ctx.closePath();
  ctx.fill();

  // Secondary warm golden midground dune ridge
  ctx.fillStyle = '#D99949';
  ctx.beginPath();
  ctx.moveTo(x0, horizonY + 16);
  for (let dx = x0; dx <= m.x1 + 80; dx += 80) {
    const dy = horizonY - (12 + Math.sin((dx + camX * 0.36 + 240) * 0.0055) * 14) * scale;
    ctx.lineTo(dx, dy);
  }
  ctx.lineTo(m.x1, horizonY + 16);
  ctx.closePath();
  ctx.fill();

  // 2.5D wind-rippled golden sand stage floor
  drawPerspectiveFloor(ctx, m, 'sand_ripples', { seed: 303 });

  // Midground weathered sandstone ruin arch (left) + saguaro cacti + wooden QUICKSAND signpost
  const midShift = camX * 0.45;
  const colX = w * 0.14 - midShift * 0.4;
  const colW = clamp(26 * scale, 12, 32);
  const colH = clamp(122 * scale, 52, 145);
  ctx.fillStyle = '#D9A76A';
  ctx.strokeStyle = DEPTH_INK.sandstone;
  ctx.lineWidth = m.midStroke;
  ctx.fillRect(colX, horizonY + 6 * scale - colH, colW, colH);
  ctx.strokeRect(colX, horizonY + 6 * scale - colH, colW, colH);
  ctx.fillRect(colX + colW * 2.4, horizonY + 6 * scale - colH * 0.72, colW, colH * 0.72);
  ctx.strokeRect(colX + colW * 2.4, horizonY + 6 * scale - colH * 0.72, colW, colH * 0.72);
  // Broken stone lintel slab
  ctx.fillStyle = '#E6BB7E';
  ctx.fillRect(colX - 8 * scale, horizonY + 6 * scale - colH - 16 * scale, colW * 2.1, 18 * scale);
  ctx.strokeRect(colX - 8 * scale, horizonY + 6 * scale - colH - 16 * scale, colW * 2.1, 18 * scale);

  drawSaguaroCactus(ctx, w * 0.33 - midShift * 0.45, horizonY + 12 * scale, clamp(104 * scale, 46, 124), scale, false);
  drawSaguaroCactus(ctx, w * 0.89 - midShift * 0.45, horizonY + 12 * scale, clamp(118 * scale, 50, 140), scale, true);
  drawWoodenSignpost(ctx, w * 0.41 - midShift * 0.45, horizonY + 12 * scale, scale, 'QUICKSAND', -0.06);

  // Desert Palm Oasis silhouette on right-mid dune (curved trunk + layered palm fronds)
  const palmX = w * 0.82 - midShift * 0.36;
  const palmY = horizonY + 6 * scale;
  const palmH = clamp(128 * scale, 54, 154);
  ctx.strokeStyle = '#7C512D';
  ctx.lineWidth = Math.max(4, 9 * scale);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(palmX, palmY);
  ctx.quadraticCurveTo(palmX - 18 * scale, palmY - palmH * 0.55, palmX - 8 * scale, palmY - palmH);
  ctx.stroke();
  const topX = palmX - 8 * scale;
  const topY = palmY - palmH;
  ctx.fillStyle = '#3B7A3E';
  for (const [ang, len] of [
    [-2.6, 52],
    [-2.0, 58],
    [-0.8, 56],
    [-0.2, 48],
    [0.35, 42],
  ] as const) {
    const fl = len * scale;
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(
      topX + Math.cos(ang) * fl * 0.55,
      topY + Math.sin(ang) * fl * 0.45 - 10 * scale,
      topX + Math.cos(ang) * fl,
      topY + Math.sin(ang) * fl + 12 * scale,
    );
    ctx.quadraticCurveTo(
      topX + Math.cos(ang) * fl * 0.5,
      topY + Math.sin(ang) * fl * 0.72 + 4 * scale,
      topX,
      topY + 4 * scale,
    );
    ctx.closePath();
    ctx.fill();
  }

  // Drifting sunlit desert dust motes (batched)
  ctx.fillStyle = 'rgba(255, 245, 210, 0.48)';
  ctx.beginPath();
  for (let i = 0; i < 18; i += 1) {
    const px = wrapMod(rng.range(0, fullW) + t * rng.range(18, 42), fullW) + x0;
    const py = horizonY - rng.range(10, horizonY * 0.55) + Math.sin(t * 2 + i) * 8 * scale;
    const pr = rng.range(1.4, 3.2) * scale;
    ctx.moveTo(px + pr, py);
    ctx.arc(px, py, pr, 0, Math.PI * 2);
  }
  ctx.fill();
}

/**
 * 4. OCEAN HARBOR — Sunlit coastal bay, atmospheric 0px skyline + iconic ribbed Opera sails,
 *    glittering rippled ocean w/ bobbing sailboat, and 2.5D beveled wooden harbor timber pier!
 */
export function renderOceanHarbor(
  ctx: Canvas2DLike,
  m: StageMetrics,
  _opts: SceneryRenderOptions,
  rng: SeededRandom,
): void {
  const { x0, y0, fullW, horizonY, scale, t, camX, w } = m;
  const seaTop = horizonY * 0.6;

  // Bright coastal sky
  drawVerticalGradient(ctx, x0, y0, fullW, seaTop - y0 + 8, [
    [0, '#389AE6'],
    [0.52, '#7ACBF8'],
    [1, '#D7F4FF'],
  ]);

  // Coastal sun & clouds (0px outline)
  const sunX = w * 0.22 - camX * 0.04;
  const sunY = seaTop * 0.34;
  const sunR = clamp(46 * scale, 20, 56);
  drawRadialGlow(ctx, sunX, sunY, sunR * 0.4, sunR * 3.5, '#FFFBEB', 0.48, 0.16);
  ctx.fillStyle = '#FFFDE7';
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 4; i += 1) {
    const cx = wrapMod(rng.range(0, w + 320) + t * (9 + i * 2) - camX * 0.08, w + 360) - 180;
    const cy = seaTop * rng.range(0.18, 0.62);
    const cw = rng.range(140, 225) * scale;
    drawPainterlyCloud(ctx, cx, cy, cw, cw * 0.38, 0.9, '#FFFFFF', '#CFEBFB');
  }

  // Distant Atmospheric Coastal Skyline (0px outline! Soft misty blue-gray stepped towers + suspension bridge)
  const skyShift = camX * 0.14;
  ctx.fillStyle = '#9BC2DC';
  ctx.beginPath();
  for (let i = 0; i < 16; i += 1) {
    const bx = wrapMod(i * 125 * scale - skyShift, fullW + 250 * scale) + x0 - 120 * scale;
    const bw = rng.range(48, 92) * scale;
    const bh = rng.range(45, 148) * scale;
    ctx.rect(bx, seaTop - bh, bw, bh + 4);
  }
  ctx.fill();

  // Subtle suspension bridge cables across distant bay (left-center)
  const brX = w * 0.36 - skyShift * 0.7;
  const brSpan = clamp(320 * scale, 130, 390);
  const brH = clamp(92 * scale, 40, 110);
  ctx.strokeStyle = 'rgba(116, 152, 182, 0.78)';
  ctx.lineWidth = Math.max(1.8, 3.2 * scale);
  ctx.beginPath();
  ctx.moveTo(brX - brSpan * 0.5, seaTop);
  ctx.quadraticCurveTo(brX, seaTop - brH * 1.4, brX + brSpan * 0.5, seaTop);
  ctx.moveTo(brX - brSpan * 0.45, seaTop - brH * 0.32);
  ctx.lineTo(brX + brSpan * 0.45, seaTop - brH * 0.32);
  ctx.stroke();

  // Coastal Red-and-White Striped Lighthouse on far-left headland (atmospheric)
  const lhX = w * 0.1 - skyShift * 0.6;
  const lhH = clamp(96 * scale, 42, 118);
  const lhW = clamp(24 * scale, 10, 30);
  // Rocky headland base
  ctx.fillStyle = '#6D8DA6';
  ctx.beginPath();
  ctx.ellipse(lhX, seaTop + 2, lhW * 1.8, lhW * 0.42, 0, Math.PI, 0);
  ctx.fill();
  // Tapered white tower with 2 red stripes + beacon cupola
  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  ctx.moveTo(lhX - lhW * 0.5, seaTop);
  ctx.lineTo(lhX - lhW * 0.32, seaTop - lhH);
  ctx.lineTo(lhX + lhW * 0.32, seaTop - lhH);
  ctx.lineTo(lhX + lhW * 0.5, seaTop);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#E0534A';
  ctx.fillRect(lhX - lhW * 0.43, seaTop - lhH * 0.36, lhW * 0.86, lhH * 0.16);
  ctx.fillRect(lhX - lhW * 0.37, seaTop - lhH * 0.72, lhW * 0.74, lhH * 0.15);
  ctx.fillStyle = '#FEF08A';
  ctx.fillRect(lhX - lhW * 0.24, seaTop - lhH - 10 * scale, lhW * 0.48, 10 * scale);
  ctx.fillStyle = '#DC2626';
  ctx.beginPath();
  ctx.moveTo(lhX - lhW * 0.32, seaTop - lhH - 10 * scale);
  ctx.lineTo(lhX, seaTop - lhH - 22 * scale);
  ctx.lineTo(lhX + lhW * 0.32, seaTop - lhH - 10 * scale);
  ctx.closePath();
  ctx.fill();

  // Iconic Ribbed White Harbor Opera Sails (right-mid distance, subtle atmospheric shading)
  const opX = w * 0.78 - camX * 0.2;
  const opS = clamp(scale, 0.35, 1.3);
  const sails: Array<[number, number, number]> = [
    [-76, 78, 72],
    [-22, 108, 86],
    [38, 86, 76],
    [84, 58, 56],
  ];
  for (const [ox, sh, sw] of sails) {
    const sx = opX + ox * opS;
    const sailGrad = ctx.createLinearGradient(sx, seaTop - sh * opS, sx + sw * opS, seaTop);
    sailGrad.addColorStop(0, '#FFFFFF');
    sailGrad.addColorStop(0.65, '#E2EFF8');
    sailGrad.addColorStop(1, '#B6D0E4');
    ctx.fillStyle = sailGrad;
    ctx.beginPath();
    ctx.moveTo(sx - sw * 0.45 * opS, seaTop);
    ctx.quadraticCurveTo(sx - sw * 0.1 * opS, seaTop - sh * opS, sx + sw * 0.52 * opS, seaTop - sh * 0.92 * opS);
    ctx.quadraticCurveTo(sx + sw * 0.38 * opS, seaTop - sh * 0.3 * opS, sx + sw * 0.26 * opS, seaTop);
    ctx.closePath();
    ctx.fill();
  }
  // Opera base plinth
  ctx.fillStyle = '#CBD9E6';
  ctx.fillRect(opX - 135 * opS, seaTop - 12 * opS, 270 * opS, 14 * opS);

  // Sparkling Turquoise-Sapphire Ocean Band
  const seaH = Math.max(24, horizonY - seaTop);
  drawVerticalGradient(ctx, x0, seaTop, fullW, seaH + 10, [
    [0, '#1D84CC'],
    [0.45, '#1996DB'],
    [1, '#126BA8'],
  ]);

  // Sunlit water glitter column beneath sun
  ctx.fillStyle = 'rgba(255, 251, 210, 0.55)';
  ctx.beginPath();
  for (let r = 0; r < 11; r += 1) {
    const u = r / 10;
    const gy = seaTop + 8 * scale + u * (seaH - 14 * scale);
    const gw = lerp(24, 96, u) * scale + Math.sin(t * 3.8 + r * 1.4) * 14 * scale;
    const gx = sunX - gw * 0.5 + Math.sin(t * 2.2 + r) * 8 * scale;
    ctx.rect(gx, gy, gw, Math.max(2, 3.5 * scale));
  }
  ctx.fill();

  // Layered white ocean wave crests (batched)
  ctx.strokeStyle = 'rgba(224, 246, 255, 0.45)';
  ctx.lineWidth = Math.max(1.2, 2.0 * scale);
  ctx.beginPath();
  for (let i = 0; i < 18; i += 1) {
    const wx = wrapMod(rng.range(0, fullW) - camX * 0.35 + Math.sin(t * 1.6 + i) * 14, fullW) + x0;
    const wy = seaTop + rng.range(10, Math.max(18, seaH - 12));
    const wl = rng.range(26, 62) * scale;
    ctx.moveTo(wx, wy);
    ctx.quadraticCurveTo(wx + wl * 0.5, wy - 3 * scale, wx + wl, wy);
  }
  ctx.stroke();

  // Bobbing distant sailboat silhouette
  const boatX = wrapMod(w * 0.54 + t * 14 - camX * 0.25, w + 160) - 80;
  const boatY = seaTop + seaH * 0.36 + Math.sin(t * 2.4) * 3 * scale;
  const bs = clamp(scale, 0.35, 1.3);
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(boatX - 24 * bs, boatY);
  ctx.lineTo(boatX + 24 * bs, boatY);
  ctx.lineTo(boatX + 16 * bs, boatY + 9 * bs);
  ctx.lineTo(boatX - 18 * bs, boatY + 9 * bs);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  ctx.moveTo(boatX, boatY - 2 * bs);
  ctx.lineTo(boatX, boatY - 38 * bs);
  ctx.lineTo(boatX + 20 * bs, boatY - 4 * bs);
  ctx.closePath();
  ctx.fill();

  // 2.5D Beveled Wooden Harbor Timber Pier Floor!
  drawPerspectiveFloor(ctx, m, 'timber_pier', { seed: 404 });

  // Sturdy Harbor Wooden Piling Posts + Draped Mooring Ropes along pier edge (horizonY)
  const postStep = clamp(240 * scale, 105, 290);
  const pShift = wrapMod(camX * 0.72, postStep);
  const railY = horizonY - clamp(46 * scale, 20, 56);

  // Draped thick hemp mooring ropes between pilings
  ctx.strokeStyle = '#C79B63';
  ctx.lineWidth = Math.max(2.5, 5 * scale);
  ctx.beginPath();
  for (let px = x0 - pShift; px < m.x1 + postStep; px += postStep) {
    ctx.moveTo(px, railY + 12 * scale);
    ctx.quadraticCurveTo(px + postStep * 0.5, railY + 34 * scale, px + postStep, railY + 12 * scale);
  }
  ctx.stroke();

  // Wooden piling posts
  for (let px = x0 - pShift; px < m.x1 + postStep; px += postStep) {
    const pw = clamp(22 * scale, 10, 26);
    const ph = clamp(56 * scale, 24, 68);
    drawVerticalGradient(ctx, px - pw * 0.5, horizonY + 8 * scale - ph, pw, ph, [
      [0, '#A16C3C'],
      [1, '#6D4322'],
    ]);
    ctx.strokeStyle = DEPTH_INK.wood;
    ctx.lineWidth = m.midStroke;
    ctx.strokeRect(px - pw * 0.5, horizonY + 8 * scale - ph, pw, ph);
    // Cap highlight
    ctx.fillStyle = '#C68F59';
    ctx.fillRect(px - pw * 0.56, horizonY + 8 * scale - ph - 3 * scale, pw * 1.12, 6 * scale);
  }

  // Red-and-white life preserver ring mounted on a left-side piling
  const lpX = w * 0.14 - wrapMod(camX * 0.45, 240) * 0.15;
  const lpY = horizonY - 12 * scale;
  const lpR = clamp(18 * scale, 9, 22);
  ctx.strokeStyle = '#F8FAFC';
  ctx.lineWidth = Math.max(4, 7 * scale);
  ctx.beginPath();
  ctx.arc(lpX, lpY, lpR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#EF4444';
  for (let q = 0; q < 4; q += 1) {
    ctx.beginPath();
    ctx.arc(lpX, lpY, lpR, q * Math.PI * 0.5 - 0.25, q * Math.PI * 0.5 + 0.25);
    ctx.stroke();
  }
}

/**
 * 5. ANCIENT TEMPLE — True 3/4 oblique 3D stepped Mayan limestone temple in misty jungle:
 *    Emerald-gold misty sky + diagonal jungle sunbeams -> hazy distant temple ruins (0px) ->
 *    Layered rainforest canopy silhouettes -> hero 3/4 oblique 3D stepped Mayan pyramid w/ shaded side walls,
 *    staircase balustrades & hanging vines + flickering stone braziers -> 2.5D mossy cracked flagstone courtyard!
 */
export function renderAncientTemple(
  ctx: Canvas2DLike,
  m: StageMetrics,
  _opts: SceneryRenderOptions,
  rng: SeededRandom,
): void {
  const { x0, y0, fullW, horizonY, floorY, scale, t, camX, w } = m;

  // Golden-emerald humid rainforest sky
  drawVerticalGradient(ctx, x0, y0, fullW, horizonY - y0 + 24, [
    [0, '#4E9CD1'],
    [0.45, '#89C8D9'],
    [0.82, '#CBE7C9'],
    [1, '#E6F0C2'],
  ]);

  // Soft painterly clouds + diagonal rainforest mist sunbeams
  for (let i = 0; i < 3; i += 1) {
    const cx = wrapMod(rng.range(0, w + 260) + t * 7 - camX * 0.06, w + 300) - 150;
    const cy = horizonY * rng.range(0.14, 0.34);
    drawPainterlyCloud(ctx, cx, cy, 175 * scale, 64 * scale, 0.72, '#FFFFFF', '#DDF0E0');
  }
  drawVolumetricBeam(ctx, w * 0.16, y0, 95 * scale, w * 0.38, horizonY, 240 * scale, '#FEF9C3', 0.16);
  drawVolumetricBeam(ctx, w * 0.72, y0, 80 * scale, w * 0.88, horizonY, 210 * scale, '#FEF9C3', 0.13);

  // Far atmospheric rainforest ridge & misty distant ruin silhouette (0px outline)
  ctx.fillStyle = '#6FA384';
  ctx.beginPath();
  ctx.moveTo(x0, horizonY + 12);
  for (let hx = x0; hx <= m.x1 + 70; hx += 70) {
    const hy = horizonY - (48 + Math.sin((hx + camX * 0.14) * 0.0065) * 28) * scale;
    ctx.lineTo(hx, hy);
  }
  ctx.lineTo(m.x1, horizonY + 12);
  ctx.closePath();
  ctx.fill();

  // Midground lush rainforest canopy treeline framing left & right (2-pass clean bushes, muted green!)
  const junglePal = {
    base: '#2D6A3E',
    highlight: '#448C4E',
    shadow: '#1B492A',
    outline: DEPTH_INK.foliage,
  };
  drawLayeredBush(ctx, w * 0.09 - camX * 0.25, horizonY + 8 * scale, 260 * scale, 155 * scale, scale, junglePal, false);
  drawLayeredBush(ctx, w * 0.91 - camX * 0.25, horizonY + 8 * scale, 275 * scale, 162 * scale, scale, junglePal, false);

  // 2.5D Mossy Cracked Flagstone Temple Courtyard Floor
  drawPerspectiveFloor(ctx, m, 'flagstone', { seed: 505 });

  // Hero 3/4 Oblique 3D Stepped Mayan/Aztec Limestone Pyramid!
  const pyrW = clamp(m.isPortrait ? w * 0.72 : w * 0.44, 240, 820);
  const pyrH = clamp(horizonY * 0.76, 130, 520);
  drawObliqueMayanPyramid(ctx, w * 0.5 - camX * 0.32, horizonY + 10 * scale, pyrW, pyrH, scale);

  // Flanking Carved Stone Fire Braziers with multi-layered flickering flames & warm bounce glow!
  const brazierOffsets = [-pyrW * 0.56, pyrW * 0.56];
  for (let b = 0; b < brazierOffsets.length; b += 1) {
    const bx = w * 0.5 - camX * 0.32 + brazierOffsets[b]!;
    const by = horizonY + 12 * scale;
    const bw = clamp(42 * scale, 18, 52);
    const bh = clamp(54 * scale, 24, 66);

    // Warm golden-orange bounce glow on nearby temple stones
    const flicker = 0.86 + 0.14 * Math.sin(t * 14 + b * 2.4);
    drawRadialGlow(ctx, bx, by - bh - 12 * scale, 4, 92 * scale * flicker, '#FB923C', 0.34, 0.12);

    // Carved stone brazier pedestal
    ctx.fillStyle = '#A89F86';
    ctx.strokeStyle = DEPTH_INK.limestone;
    ctx.lineWidth = m.midStroke;
    ctx.beginPath();
    ctx.moveTo(bx - bw * 0.48, by);
    ctx.lineTo(bx - bw * 0.32, by - bh * 0.65);
    ctx.lineTo(bx - bw * 0.58, by - bh);
    ctx.lineTo(bx + bw * 0.58, by - bh);
    ctx.lineTo(bx + bw * 0.32, by - bh * 0.65);
    ctx.lineTo(bx + bw * 0.48, by);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Layered flickering flame
    const sway = Math.sin(t * 11 + b * 3) * 4 * scale;
    const fh = clamp(34 * scale * flicker, 14, 44);
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.moveTo(bx - bw * 0.36, by - bh);
    ctx.quadraticCurveTo(bx - bw * 0.15, by - bh - fh * 0.85, bx + sway, by - bh - fh);
    ctx.quadraticCurveTo(bx + bw * 0.25, by - bh - fh * 0.72, bx + bw * 0.36, by - bh);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.moveTo(bx - bw * 0.18, by - bh);
    ctx.quadraticCurveTo(bx, by - bh - fh * 0.62, bx + sway * 0.5, by - bh - fh * 0.68);
    ctx.quadraticCurveTo(bx + bw * 0.14, by - bh - fh * 0.45, bx + bw * 0.18, by - bh);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle refined subsoil edge only at extreme bottom
  const soilY = floorY + m.stageDepth * 0.56;
  if (m.y1 - soilY > 18) {
    drawSubsoilCutaway(ctx, m, soilY, 505, false);
  }
}

/**
 * 6. ANTARCTICA ICE — Sweeping translucent aurora borealis in polar twilight sky,
 *    faceted 0px-outline crystal glacier peaks, dark polar sea w/ tabular icebergs,
 *    snowy pines & 2.5D glossy translucent turquoise ice shelf w/ jagged pressure cracks!
 */
export function renderAntarcticaIce(
  ctx: Canvas2DLike,
  m: StageMetrics,
  _opts: SceneryRenderOptions,
  rng: SeededRandom,
): void {
  const { x0, y0, fullW, horizonY, scale, t, camX, w } = m;
  const seaTop = horizonY * 0.72;

  // Polar twilight sky gradient (indigo -> cool ice-blue -> lavender-rose horizon)
  drawVerticalGradient(ctx, x0, y0, fullW, seaTop - y0 + 16, [
    [0, '#102447'],
    [0.36, '#1D477A'],
    [0.72, '#5998C8'],
    [1, '#CBE6F8'],
  ]);

  // Sweeping Vivid Shimmering Multi-Ribbon Aurora Borealis ('screen' composite, 0px outline)
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const ribbons: Array<[number, string, string, number, number]> = [
    [0.2, '#34D399', '#06B6D4', 0, 0.55],
    [0.3, '#2DD4BF', '#818CF8', 1.6, 0.48],
    [0.4, '#38BDF8', '#C084FC', 3.1, 0.38],
  ];
  for (const [yFrac, colA, colB, phase, alpha] of ribbons) {
    const baseY = horizonY * yFrac;
    const ribH = clamp(120 * scale, 48, 150);
    const aGrad = ctx.createLinearGradient(x0, baseY - ribH * 0.9, x0, baseY + ribH * 0.45);
    aGrad.addColorStop(0, hexToRgba(colB, 0));
    aGrad.addColorStop(0.45, hexToRgba(colA, alpha));
    aGrad.addColorStop(0.72, hexToRgba(colB, alpha * 0.52));
    aGrad.addColorStop(1, hexToRgba(colA, 0));
    ctx.fillStyle = aGrad;
    ctx.beginPath();
    ctx.moveTo(x0, baseY);
    for (let sx = x0; sx <= m.x1 + 60; sx += 60) {
      const sy = baseY + Math.sin(sx * 0.0038 + t * 0.9 + phase) * 34 * scale + Math.cos(sx * 0.0075 - t * 0.4) * 14 * scale;
      ctx.lineTo(sx, sy - ribH * 0.85);
    }
    for (let sx = m.x1 + 60; sx >= x0; sx -= 60) {
      const sy = baseY + Math.sin(sx * 0.0038 + t * 0.9 + phase) * 34 * scale + Math.cos(sx * 0.0075 - t * 0.4) * 14 * scale;
      ctx.lineTo(sx, sy + ribH * 0.3);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Pale low polar sun halo
  const sunX = w * 0.8 - camX * 0.03;
  const sunY = seaTop * 0.38;
  drawRadialGlow(ctx, sunX, sunY, 12 * scale, 130 * scale, '#E0F2FE', 0.5, 0.18);
  ctx.fillStyle = '#F8FDFF';
  ctx.beginPath();
  ctx.arc(sunX, sunY, clamp(30 * scale, 14, 38), 0, Math.PI * 2);
  ctx.fill();

  // Far Hazy Polar Mountain Silhouette Range (0px outline — natural asymmetric alpine crest!)
  const gShift = camX * 0.1;
  ctx.fillStyle = '#6EA5CE';
  ctx.beginPath();
  ctx.moveTo(x0, seaTop + 8);
  const farRange: Array<[number, number]> = [
    [-0.08, 0.25],
    [0.06, 0.44],
    [0.16, 0.32],
    [0.29, 0.62],
    [0.39, 0.48],
    [0.51, 0.28],
    [0.64, 0.54],
    [0.72, 0.42],
    [0.85, 0.66],
    [0.98, 0.38],
    [1.12, 0.48],
  ];
  for (const [fx, fy] of farRange) {
    ctx.lineTo(w * fx - gShift * 0.3, seaTop - seaTop * fy);
  }
  ctx.lineTo(m.x1, seaTop + 8);
  ctx.closePath();
  ctx.fill();

  // Closer Asymmetric Faceted Crystal Glacier Ranges (lit snow-white left slopes + cool cyan shaded right slopes)
  const drawGlacierMassif = (cx: number, baseW: number, maxH: number, subX: number, subH: number): void => {
    const p1x = cx;
    const p1y = seaTop - maxH;
    const p2x = cx + subX;
    const p2y = seaTop - subH;

    // Main peak sunlit left facet
    ctx.fillStyle = '#EEF9FF';
    ctx.beginPath();
    ctx.moveTo(cx - baseW * 0.56, seaTop + 6);
    ctx.lineTo(cx - baseW * 0.24, seaTop - maxH * 0.58);
    ctx.lineTo(p1x, p1y);
    ctx.lineTo(cx + baseW * 0.08, seaTop - maxH * 0.44);
    ctx.lineTo(cx + baseW * 0.02, seaTop + 6);
    ctx.closePath();
    ctx.fill();

    // Main peak cool-cyan shaded right facet
    ctx.fillStyle = '#8CC8EB';
    ctx.beginPath();
    ctx.moveTo(p1x, p1y);
    ctx.lineTo(cx + baseW * 0.26, seaTop - maxH * 0.46);
    ctx.lineTo(cx + baseW * 0.54, seaTop + 6);
    ctx.lineTo(cx + baseW * 0.02, seaTop + 6);
    ctx.lineTo(cx + baseW * 0.08, seaTop - maxH * 0.44);
    ctx.closePath();
    ctx.fill();

    // Secondary jagged shoulder peak
    ctx.fillStyle = '#D9F2FE';
    ctx.beginPath();
    ctx.moveTo(p2x - baseW * 0.28, seaTop + 6);
    ctx.lineTo(p2x, p2y);
    ctx.lineTo(p2x + baseW * 0.05, seaTop + 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6FB5DE';
    ctx.beginPath();
    ctx.moveTo(p2x, p2y);
    ctx.lineTo(p2x + baseW * 0.3, seaTop + 6);
    ctx.lineTo(p2x + baseW * 0.05, seaTop + 6);
    ctx.closePath();
    ctx.fill();
  };

  drawGlacierMassif(w * 0.2 - gShift * 0.48, 360 * scale, 195 * scale, 125 * scale, 128 * scale);
  drawGlacierMassif(w * 0.72 - gShift * 0.48, 410 * scale, 220 * scale, -145 * scale, 138 * scale);

  // Atmospheric polar mist hugging glacier base
  const mist = ctx.createLinearGradient(x0, seaTop - 48 * scale, x0, seaTop + 10);
  mist.addColorStop(0, 'rgba(224, 244, 255, 0)');
  mist.addColorStop(1, 'rgba(224, 244, 255, 0.58)');
  ctx.fillStyle = mist;
  ctx.fillRect(x0, seaTop - 48 * scale, fullW, 58 * scale);

  // Dark Polar Sea Band with floating ice floes & tabular icebergs
  const seaH = Math.max(18, horizonY - seaTop);
  drawVerticalGradient(ctx, x0, seaTop, fullW, seaH + 10, [
    [0, '#164572'],
    [0.6, '#12365C'],
    [1, '#0C2542'],
  ]);

  // Floating tabular icebergs & ice floes
  for (let b = 0; b < 4; b += 1) {
    const bx = wrapMod(w * (0.14 + b * 0.26) - camX * 0.28, w + 220) - 110;
    const by = seaTop + seaH * (0.48 + (b % 2) * 0.22);
    const bw = rng.range(72, 130) * scale;
    const bh = rng.range(18, 34) * scale;
    ctx.fillStyle = '#E0F7FF';
    ctx.beginPath();
    ctx.moveTo(bx - bw * 0.5, by);
    ctx.lineTo(bx - bw * 0.36, by - bh);
    ctx.lineTo(bx + bw * 0.34, by - bh * 0.92);
    ctx.lineTo(bx + bw * 0.5, by);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7DD3FC';
    ctx.fillRect(bx - bw * 0.44, by, bw * 0.88, 4 * scale);
  }

  // Midground snow-capped polar pines on far-left & far-right snowbanks
  drawPineTree(ctx, w * 0.08 - camX * 0.38, horizonY + 4 * scale, clamp(128 * scale, 54, 152), scale, true, '#3B6E8C', '#284F6B');
  drawPineTree(ctx, w * 0.14 - camX * 0.38, horizonY + 6 * scale, clamp(96 * scale, 42, 114), scale, true, '#477D9C', '#2E5875');
  drawPineTree(ctx, w * 0.91 - camX * 0.38, horizonY + 5 * scale, clamp(134 * scale, 56, 158), scale, true, '#3B6E8C', '#284F6B');

  // 2.5D Glossy Translucent Turquoise Ice Shelf Stage Floor!
  drawPerspectiveFloor(ctx, m, 'ice_shelf', { seed: 606 });

  // Jagged Crystalline Ice-Shelf Rim along shoreline edge (horizonY)
  ctx.fillStyle = '#EBF9FF';
  ctx.beginPath();
  ctx.moveTo(x0, horizonY + 6 * scale);
  for (let ix = x0; ix <= m.x1 + 70; ix += 70) {
    const jag = ((Math.abs(Math.round(ix)) * 13) % 9) * scale;
    ctx.lineTo(ix, horizonY - 5 * scale + jag * 0.6);
  }
  ctx.lineTo(m.x1, horizonY + 6 * scale);
  ctx.closePath();
  ctx.fill();

  // Soft snowdrift mounds along far edges of ice shelf
  ctx.fillStyle = 'rgba(248, 253, 255, 0.9)';
  ctx.beginPath();
  ctx.ellipse(w * 0.12 - camX * 0.42, horizonY + 5 * scale, 115 * scale, 14 * scale, 0, 0, Math.PI * 2);
  ctx.ellipse(w * 0.88 - camX * 0.42, horizonY + 5 * scale, 128 * scale, 16 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
}
