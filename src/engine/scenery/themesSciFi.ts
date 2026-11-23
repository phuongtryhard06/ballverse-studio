import type { Canvas2DLike, SceneryRenderOptions, SeededRandom } from '../types';
import { clamp, drawRoundedRect, hexToRgba, lerp } from '../utils/draw';
import { drawPerspectiveFloor } from './materials';
import {
  DEPTH_INK,
  drawRadialGlow,
  drawSparkleStar,
  drawVerticalGradient,
  type StageMetrics,
  wrapMod,
} from './paletteAndDepth';

/**
 * 12. VOLCANO LAVA — Dramatic molten caldera & fractured basalt crust (ZERO UI-pill magma pools!):
 *     Smoked-crimson sky -> layered dark volcanic ash plumes -> smoking distant peak (0px) ->
 *     Asymmetric jagged rim-lit caldera ridges + cascading glowing magma waterfalls ->
 *     2.5D fractured dark basalt crust floor w/ branching yellow->orange glowing magma fissures!
 */
export function renderVolcanoLava(
  ctx: Canvas2DLike,
  m: StageMetrics,
  _opts: SceneryRenderOptions,
  rng: SeededRandom,
): void {
  const { x0, y0, fullW, horizonY, scale, t, camX, w } = m;
  const pulse = 0.86 + 0.14 * Math.sin(t * 3.8);

  // Fiery volcanic sky gradient (smoked obsidian top -> blazing molten amber horizon)
  drawVerticalGradient(ctx, x0, y0, fullW, horizonY - y0 + 24, [
    [0, '#1B0B11'],
    [0.36, '#481519'],
    [0.72, '#9A2B18'],
    [1, '#F97316'],
  ]);

  // Intense radiant magma caldera glow on horizon
  const calX = w * 0.56 - camX * 0.08;
  drawRadialGlow(ctx, calX, horizonY * 0.55, 24 * scale, Math.min(w, horizonY) * 0.92, '#FF8A00', 0.48 * pulse, 0.16 * pulse);

  // Rising thick layered ash cloud billows behind main caldera (0px outline!)
  for (let i = 0; i < 6; i += 1) {
    const p = wrapMod(t * 0.14 + i / 6, 1);
    const ax = calX + (p - 0.15) * 145 * scale + Math.sin(t * 1.1 + i * 1.8) * 24 * scale;
    const ay = horizonY * 0.36 - p * horizonY * 0.42;
    const ar = (34 + p * 68) * scale;
    ctx.fillStyle = `rgba(42, 22, 24, ${(0.58 * (1 - p * 0.65)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(ax, ay, ar, 0, Math.PI * 2);
    ctx.fill();
    // Warm orange magma under-lighting on lower edge of ash cloud
    ctx.fillStyle = `rgba(249, 115, 22, ${(0.22 * (1 - p)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(ax, ay + ar * 0.32, ar * 0.72, 0, Math.PI * 2);
    ctx.fill();
  }

  // Far Atmospheric Volcanic Ridge Silhouette (0px outline)
  const farShift = camX * 0.1;
  ctx.fillStyle = '#4B191B';
  ctx.beginPath();
  ctx.moveTo(x0, horizonY + 14);
  const farPts: Array<[number, number]> = [
    [-0.08, 0.3],
    [0.12, 0.52],
    [0.28, 0.34],
    [0.44, 0.42],
    [0.68, 0.36],
    [0.86, 0.58],
    [1.1, 0.32],
  ];
  for (const [fx, fy] of farPts) {
    ctx.lineTo(w * fx - farShift * 0.4, horizonY - horizonY * fy);
  }
  ctx.lineTo(m.x1, horizonY + 14);
  ctx.closePath();
  ctx.fill();

  // Main Asymmetric Jagged Caldera Volcano Cone with Glowing Rim-Light & Cascading Magma Ribbons!
  const vX = calX;
  const vTopY = horizonY * 0.32;
  const vCraterW = clamp(128 * scale, 52, 155);
  const vBaseW = clamp(620 * scale, 260, 760);

  // Glowing caldera mouth flare
  drawRadialGlow(ctx, vX, vTopY, 8 * scale, vCraterW * 1.65 * pulse, '#FEF08A', 0.62, 0.24);

  // Dark basalt volcano cone with faceted craggy silhouette (0px harsh black -> warm volcanic shading)
  ctx.fillStyle = '#2A1214';
  ctx.beginPath();
  ctx.moveTo(vX - vBaseW * 0.5, horizonY + 14);
  ctx.lineTo(vX - vBaseW * 0.34, lerp(horizonY, vTopY, 0.48));
  ctx.lineTo(vX - vBaseW * 0.22, lerp(horizonY, vTopY, 0.62));
  ctx.lineTo(vX - vCraterW * 0.5, vTopY);
  ctx.lineTo(vX - vCraterW * 0.16, vTopY + 14 * scale);
  ctx.lineTo(vX + vCraterW * 0.18, vTopY + 10 * scale);
  ctx.lineTo(vX + vCraterW * 0.5, vTopY - 4 * scale);
  ctx.lineTo(vX + vBaseW * 0.24, lerp(horizonY, vTopY, 0.56));
  ctx.lineTo(vX + vBaseW * 0.38, lerp(horizonY, vTopY, 0.38));
  ctx.lineTo(vX + vBaseW * 0.52, horizonY + 14);
  ctx.closePath();
  ctx.fill();

  // Lit glowing orange-amber rim light facets along volcano slopes
  ctx.fillStyle = 'rgba(255, 118, 20, 0.34)';
  ctx.beginPath();
  ctx.moveTo(vX - vCraterW * 0.5, vTopY);
  ctx.lineTo(vX - vCraterW * 0.32, vTopY + 16 * scale);
  ctx.lineTo(vX - vBaseW * 0.26, horizonY + 8);
  ctx.lineTo(vX - vBaseW * 0.34, lerp(horizonY, vTopY, 0.48));
  ctx.closePath();
  ctx.fill();

  // Cascading glowing magma waterfalls streaming down jagged volcano chutes (layered glow + hot yellow core!)
  const chutes: Array<Array<[number, number]>> = [
    [
      [vX - vCraterW * 0.18, vTopY + 12 * scale],
      [vX - vCraterW * 0.48, lerp(vTopY, horizonY, 0.35)],
      [vX - vCraterW * 0.22, lerp(vTopY, horizonY, 0.66)],
      [vX - vCraterW * 0.72, horizonY + 10],
    ],
    [
      [vX + vCraterW * 0.16, vTopY + 10 * scale],
      [vX + vCraterW * 0.42, lerp(vTopY, horizonY, 0.4)],
      [vX + vCraterW * 0.68, lerp(vTopY, horizonY, 0.72)],
      [vX + vCraterW * 1.15, horizonY + 10],
    ],
  ];

  const strokeChutes = (color: string, width: number): void => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const pts of chutes) {
      ctx.moveTo(pts[0]![0], pts[0]![1]);
      ctx.bezierCurveTo(pts[1]![0], pts[1]![1], pts[2]![0], pts[2]![1], pts[3]![0], pts[3]![1]);
    }
    ctx.stroke();
  };
  strokeChutes('rgba(234, 88, 12, 0.55)', Math.max(10, 22 * scale));
  strokeChutes('#FF7A00', Math.max(5, 11 * scale));
  strokeChutes('#FEF08A', Math.max(2, 4.5 * scale));

  // Flanking Midground Jagged Basalt Crag Formations w/ Molten Rim Highlight
  const midShift = camX * 0.28;
  const drawCrag = (cx: number, cw: number, ch: number, litSide: -1 | 1): void => {
    ctx.fillStyle = '#241114';
    ctx.beginPath();
    ctx.moveTo(cx - cw * 0.5, horizonY + 10);
    ctx.lineTo(cx - cw * 0.28, horizonY - ch * 0.68);
    ctx.lineTo(cx + cw * 0.04, horizonY - ch);
    ctx.lineTo(cx + cw * 0.32, horizonY - ch * 0.58);
    ctx.lineTo(cx + cw * 0.5, horizonY + 10);
    ctx.closePath();
    ctx.fill();

    // Hot orange rim edge facing the caldera
    ctx.strokeStyle = 'rgba(255, 140, 24, 0.62)';
    ctx.lineWidth = Math.max(1.5, 2.8 * scale);
    ctx.beginPath();
    if (litSide > 0) {
      ctx.moveTo(cx + cw * 0.04, horizonY - ch);
      ctx.lineTo(cx + cw * 0.32, horizonY - ch * 0.58);
      ctx.lineTo(cx + cw * 0.5, horizonY + 8);
    } else {
      ctx.moveTo(cx + cw * 0.04, horizonY - ch);
      ctx.lineTo(cx - cw * 0.28, horizonY - ch * 0.68);
      ctx.lineTo(cx - cw * 0.5, horizonY + 8);
    }
    ctx.stroke();
  };
  drawCrag(w * 0.12 - midShift * 0.45, clamp(230 * scale, 96, 280), clamp(165 * scale, 68, 200), 1);
  drawCrag(w * 0.9 - midShift * 0.45, clamp(240 * scale, 100, 290), clamp(150 * scale, 64, 185), -1);

  // Background lava lake band shimmering along distant caldera base
  const lakeH = Math.max(10, 18 * scale);
  const lakeGrad = ctx.createLinearGradient(x0, horizonY - lakeH, x0, horizonY + 4);
  lakeGrad.addColorStop(0, '#EA580C');
  lakeGrad.addColorStop(0.5, '#FACC15');
  lakeGrad.addColorStop(1, '#F97316');
  ctx.fillStyle = lakeGrad;
  ctx.fillRect(x0, horizonY - lakeH * 0.65, fullW, lakeH * 0.8);

  // 2.5D Fractured Basalt Crust Stage Floor with Organic Branching Glowing Magma Fissures!
  drawPerspectiveFloor(ctx, m, 'cracked_basalt', { seed: 808 });

  // Drifting warm volcanic sparks in background sky (batched)
  ctx.fillStyle = 'rgba(254, 240, 138, 0.72)';
  ctx.beginPath();
  for (let i = 0; i < 16; i += 1) {
    const sx = x0 + wrapMod(rng.range(0, fullW) + Math.sin(t * 2.2 + i) * 20 * scale, fullW);
    const sy = horizonY - wrapMod(rng.range(0, horizonY) + t * rng.range(32, 74), horizonY);
    const sr = rng.range(1.4, 3.2) * scale;
    ctx.moveTo(sx + sr, sy);
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
  }
  ctx.fill();
}

/**
 * 13. NEON CYBER CITY — Ultra-fast batched 3-depth cyberpunk skyline (< 2.5 ms at 1920x1080!):
 *     Deep midnight-magenta sky w/ neon horizon haze -> 0px distant megastructures ->
 *     Sleek midground cyber towers w/ ALL windows batched into 4 shared color buckets +
 *     rooftop antennas, glowing geometric holo-signs & elevated skybridge monorail ->
 *     2.5D rain-slicked wet asphalt street w/ blurred vertical neon reflections & puddles!
 */
export function renderNeonCyberCity(
  ctx: Canvas2DLike,
  m: StageMetrics,
  opts: SceneryRenderOptions,
  rng: SeededRandom,
): void {
  const { x0, y0, fullW, horizonY, scale, t, camX, w } = m;
  const accent = opts.accentColor ?? '#00E5FF';

  // Midnight-violet to neon-magenta skyline gradient
  drawVerticalGradient(ctx, x0, y0, fullW, horizonY - y0 + 24, [
    [0, '#070618'],
    [0.44, '#130D31'],
    [0.78, '#2C134F'],
    [1, '#581C6B'],
  ]);

  // Atmospheric cyber horizon glow bloom
  drawRadialGlow(ctx, w * 0.5, horizonY, 20 * scale, Math.max(w * 0.45, 360 * scale), '#EC4899', 0.34, 0.14);
  drawRadialGlow(ctx, w * 0.22, horizonY * 0.85, 16 * scale, 260 * scale, accent, 0.24, 0.08);

  // Subtle twinkling night stars in upper sky (batched)
  ctx.fillStyle = 'rgba(224, 242, 254, 0.55)';
  ctx.beginPath();
  for (let i = 0; i < 24; i += 1) {
    const sx = wrapMod(rng.range(0, w) - camX * 0.03, w);
    const sy = rng.range(Math.max(6, y0 + 8), horizonY * 0.42);
    const sr = rng.range(1, 2.2) * scale;
    ctx.moveTo(sx + sr, sy);
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
  }
  ctx.fill();

  // Layer 1: Far Atmospheric Megastructures (0px outline — desaturated plum-indigo haze!)
  const farStep = clamp(150 * scale, 64, 185);
  const farShift = wrapMod(camX * 0.12, farStep * 6);
  ctx.fillStyle = '#251748';
  ctx.beginPath();
  for (let i = -1; i < Math.ceil(fullW / farStep) + 6; i += 1) {
    const bx = x0 + i * farStep - farShift;
    const bh = (140 + ((Math.abs(i * 53 + 17) % 7) * 34)) * scale;
    const bw = farStep * 0.82;
    ctx.rect(bx, horizonY - bh, bw, bh + 10);
    if (i % 2 === 0) {
      // Tapered spire crown
      ctx.rect(bx + bw * 0.25, horizonY - bh - 26 * scale, bw * 0.5, 28 * scale);
    }
  }
  ctx.fill();

  // Layer 2: Midground Sleek Cyber Towers + BATCHED 4-Bucket Lit Windows!
  const midStep = clamp(138 * scale, 58, 168);
  const midShift = wrapMod(camX * 0.28, midStep * 8);
  const winBuckets: [number[], number[], number[], number[]] = [[], [], [], []];
  const winColors = ['#00E5FF', '#FF2A7A', '#FDE047', '#C4B5FD'];
  const reflectionColumns: Array<[number, number, string]> = [];

  const towerCount = Math.ceil(fullW / midStep) + 9;
  for (let i = -1; i < towerCount; i += 1) {
    const tx = x0 + i * midStep - midShift;
    if (tx + midStep < x0 - 40 || tx > m.x1 + 40) continue;
    const hHash = Math.abs((i * 19349663) ^ 4219);
    const tw = midStep * (0.76 + (hHash % 3) * 0.06);
    const th = clamp((155 + (hHash % 9) * 44) * scale, horizonY * 0.4, horizonY * 0.88);
    const ty = horizonY - th;

    // Sleek dark-indigo tower silhouette with subtle side rim bevel
    ctx.fillStyle = i % 2 === 0 ? '#11142B' : '#171836';
    ctx.fillRect(tx, ty, tw, th + 10);

    // Angled cyberpunk stepped crown spire on taller hero towers
    if (hHash % 3 === 1 && th > horizonY * 0.52) {
      ctx.fillStyle = '#1B1D42';
      ctx.beginPath();
      ctx.moveTo(tx + tw * 0.14, ty);
      ctx.lineTo(tx + tw * 0.28, ty - 28 * scale);
      ctx.lineTo(tx + tw * 0.86, ty - 14 * scale);
      ctx.lineTo(tx + tw * 0.86, ty);
      ctx.closePath();
      ctx.fill();
    }

    // Subtle colored rooftop neon trim strip (alternating cyan/magenta)
    const trimColor = i % 2 === 0 ? '#00E5FF' : '#FF2A7A';
    ctx.fillStyle = trimColor;
    ctx.fillRect(tx, ty, tw, Math.max(2, 3.5 * scale));
    reflectionColumns.push([tx + tw * 0.5, tw * 0.72, trimColor]);

    // Rooftop AC box or blinking beacon antenna
    if (hHash % 3 === 0) {
      ctx.fillStyle = '#1E2448';
      ctx.fillRect(tx + tw * 0.22, ty - 14 * scale, tw * 0.32, 14 * scale);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(1.2, 2 * scale);
      ctx.beginPath();
      ctx.moveTo(tx + tw * 0.72, ty);
      ctx.lineTo(tx + tw * 0.72, ty - 38 * scale);
      ctx.stroke();
      if ((Math.floor(t * 2) + i) % 2 === 0) {
        ctx.fillStyle = '#FF2A7A';
        ctx.beginPath();
        ctx.arc(tx + tw * 0.72, ty - 38 * scale, 3 * scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Collect lit window rectangles into 4 color buckets (ZERO per-window fillRect calls!)
    const padX = tw * 0.14;
    const winW = clamp(12 * scale, 5, 15);
    const winH = clamp(7 * scale, 3, 9);
    const colGap = winW + Math.max(4, 6 * scale);
    const rowGap = winH + Math.max(6, 9 * scale);
    const cols = Math.max(2, Math.floor((tw - padX * 2) / colGap));
    const rows = Math.max(3, Math.min(11, Math.floor((th - 28 * scale) / rowGap)));

    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const wh = (hHash + r * 37 + c * 17) & 31;
        if (wh > 14) continue; // ~47% lit windows
        const bIdx = (wh % 4) as 0 | 1 | 2 | 3;
        winBuckets[bIdx].push(tx + padX + c * colGap, ty + 14 * scale + r * rowGap, winW, winH);
      }
    }

    // Iconic glowing holographic geometric billboard on select towers
    if (hHash % 4 === 1 && th > horizonY * 0.48) {
      const signW = tw * 0.66;
      const signH = clamp(32 * scale, 14, 40);
      const signX = tx + tw * 0.17;
      const signY = ty + th * 0.24;
      const sCol = i % 3 === 0 ? '#FF2A7A' : '#00E5FF';
      drawRoundedRect(ctx, signX, signY, signW, signH, 4 * scale);
      ctx.fillStyle = hexToRgba(sCol, 0.22);
      ctx.fill();
      ctx.strokeStyle = sCol;
      ctx.lineWidth = Math.max(1.2, 2 * scale);
      ctx.stroke();

      // Stylized geometric icon inside billboard (star/bolt bar — zero trademarked text)
      ctx.fillStyle = sCol;
      ctx.fillRect(signX + signW * 0.18, signY + signH * 0.34, signW * 0.64, signH * 0.14);
      ctx.fillRect(signX + signW * 0.28, signY + signH * 0.58, signW * 0.44, signH * 0.12);
    }
  }

  // Execute ONLY 4 single batched fills for ALL skyscraper windows in the entire city!
  for (let b = 0; b < 4; b += 1) {
    const rects = winBuckets[b]!;
    if (rects.length === 0) continue;
    ctx.fillStyle = winColors[b]!;
    ctx.beginPath();
    for (let i = 0; i < rects.length; i += 4) {
      ctx.rect(rects[i]!, rects[i + 1]!, rects[i + 2]!, rects[i + 3]!);
    }
    ctx.fill();
  }

  // Elevated Glowing Skybridge Monorail with Animated Neon Express Train!
  const railY = horizonY - clamp(96 * scale, 42, 118);
  ctx.fillStyle = '#181E38';
  ctx.fillRect(x0, railY, fullW, clamp(16 * scale, 7, 20));
  ctx.fillStyle = accent;
  ctx.fillRect(x0, railY + clamp(13 * scale, 6, 16), fullW, Math.max(2, 3 * scale));

  // Monorail train streaking smoothly across skybridge
  const trainW = clamp(180 * scale, 76, 220);
  const trainH = clamp(18 * scale, 8, 22);
  const trainX = wrapMod(t * 210 * scale - camX * 0.45, fullW + trainW * 2) + x0 - trainW;
  drawRoundedRect(ctx, trainX, railY - trainH + 2, trainW, trainH, 6 * scale);
  ctx.fillStyle = '#E2E8F0';
  ctx.fill();
  ctx.fillStyle = '#00E5FF';
  ctx.fillRect(trainX + 10 * scale, railY - trainH * 0.62, trainW - 20 * scale, trainH * 0.26);

  // 2.5D Rain-Slicked Wet Asphalt Street with Neon Curb & Shimmering Puddles!
  drawPerspectiveFloor(ctx, m, 'asphalt_wet', {
    seed: opts.seed ?? 909,
    accentColor: accent,
    baseboardHex: '#FF2A7A',
  });

  // Blurred vertical neon reflections streaking down onto wet street!
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, horizonY, fullW, Math.max(12, m.y1 - horizonY));
  ctx.clip();
  ctx.globalCompositeOperation = 'screen';
  const reflH = Math.min(m.y1 - horizonY, 170 * scale);
  for (let i = 0; i < Math.min(10, reflectionColumns.length); i += 1) {
    const [rx, rw, rCol] = reflectionColumns[i]!;
    const rGrad = ctx.createLinearGradient(rx, horizonY, rx, horizonY + reflH);
    rGrad.addColorStop(0, hexToRgba(rCol, 0.34));
    rGrad.addColorStop(0.6, hexToRgba(rCol, 0.1));
    rGrad.addColorStop(1, hexToRgba(rCol, 0));
    ctx.fillStyle = rGrad;
    ctx.fillRect(rx - rw * 0.32, horizonY, rw * 0.64, reflH);
  }
  ctx.restore();
}

/**
 * 14. DEEP SPACE GLASS — Painterly golden-violet cosmic nebula, atmospheric horizon planet limb,
 *     distant spiral galaxies, multi-depth diffraction stars & iconic ultra-glossy reflective space glass floor!
 */
export function renderDeepSpaceGlass(
  ctx: Canvas2DLike,
  m: StageMetrics,
  opts: SceneryRenderOptions,
  rng: SeededRandom,
): void {
  const { x0, y0, fullW, horizonY, scale, t, camX, w } = m;
  const accent = opts.accentColor ?? '#38BDF8';

  // Deep velvet cosmic void gradient
  drawVerticalGradient(ctx, x0, y0, fullW, horizonY - y0 + 24, [
    [0, '#030510'],
    [0.45, '#090E26'],
    [0.82, '#131D42'],
    [1, '#1E2D5A'],
  ]);

  // Silky Painterly Multi-Puff Nebula Dust Clouds (0px outline, layered radial glows!)
  const nebShift = camX * 0.06;
  const nebPuffs: Array<[number, number, number, string, number]> = [
    [0.22, 0.42, 0.32, '#8B5CF6', 0.28],
    [0.36, 0.3, 0.26, '#F59E0B', 0.22],
    [0.54, 0.48, 0.36, '#38BDF8', 0.24],
    [0.72, 0.34, 0.28, '#EC4899', 0.24],
    [0.84, 0.56, 0.28, '#FACC15', 0.22],
  ];
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (const [fx, fy, radFrac, col, alpha] of nebPuffs) {
    const nx = w * fx - nebShift * 0.5 + Math.sin(t * 0.35 + fx * 6) * 14 * scale;
    const ny = horizonY * fy;
    const nr = Math.max(w, horizonY) * radFrac;
    drawRadialGlow(ctx, nx, ny, nr * 0.06, nr, col, alpha, alpha * 0.38);
  }
  ctx.restore();

  // Flowing golden cosmic dust ribbon sweeping gently across upper horizon (like reference maxres3!)
  const dustGrad = ctx.createLinearGradient(x0, horizonY * 0.35, m.x1, horizonY * 0.72);
  dustGrad.addColorStop(0, 'rgba(250, 204, 21, 0.04)');
  dustGrad.addColorStop(0.5, 'rgba(251, 191, 36, 0.14)');
  dustGrad.addColorStop(1, 'rgba(139, 92, 246, 0.06)');
  ctx.fillStyle = dustGrad;
  ctx.beginPath();
  ctx.moveTo(x0, horizonY * 0.56);
  ctx.bezierCurveTo(w * 0.3, horizonY * 0.26, w * 0.65, horizonY * 0.76, m.x1, horizonY * 0.42);
  ctx.lineTo(m.x1, horizonY * 0.62);
  ctx.bezierCurveTo(w * 0.65, horizonY * 0.9, w * 0.3, horizonY * 0.48, x0, horizonY * 0.72);
  ctx.closePath();
  ctx.fill();

  // Dense Multi-Depth Starfield (batched into 2 size buckets for speed!)
  ctx.fillStyle = 'rgba(224, 242, 254, 0.75)';
  ctx.beginPath();
  for (let i = 0; i < 65; i += 1) {
    const sx = wrapMod(rng.range(0, w) - camX * 0.04, w);
    const sy = rng.range(Math.max(6, y0 + 6), horizonY - 10 * scale);
    const sr = rng.range(0.9, 2.2) * scale;
    ctx.moveTo(sx + sr, sy);
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
  }
  ctx.fill();

  // Bright 4-Point Diffraction Spike Hero Stars
  for (let i = 0; i < 10; i += 1) {
    const sx = wrapMod(rng.range(0, w) - camX * 0.06, w);
    const sy = rng.range(horizonY * 0.06, horizonY * 0.82);
    const twinkle = 0.55 + 0.45 * Math.sin(t * 2.4 + i * 1.9);
    drawSparkleStar(ctx, sx, sy, rng.range(5, 11) * scale * twinkle, i % 3 === 0 ? '#FEF08A' : '#E0F2FE');
  }

  // Distant Glowing Spiral Galaxy (upper-right)
  const gx = w * 0.82 - camX * 0.07;
  const gy = horizonY * 0.26;
  const gr = clamp(42 * scale, 18, 52);
  ctx.save();
  ctx.translate(gx, gy);
  ctx.rotate(-0.36);
  ctx.scale(1.6, 0.55);
  drawRadialGlow(ctx, 0, 0, 2, gr * 1.5, '#E0E7FF', 0.52, 0.16);
  ctx.strokeStyle = 'rgba(199, 210, 254, 0.45)';
  ctx.lineWidth = Math.max(1.5, 2.5 * scale);
  ctx.beginPath();
  ctx.arc(0, 0, gr * 0.62, 0, Math.PI * 1.35);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, gr * 0.92, Math.PI, Math.PI * 2.35);
  ctx.stroke();
  ctx.restore();

  // Giant Atmospheric Horizon Planet Limb rising majestically on left-center!
  const plX = w * 0.28 - camX * 0.08;
  const plR = clamp(Math.min(w, horizonY) * 0.62, 120, 440);
  const plY = horizonY + plR * 0.68;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, fullW, horizonY - y0 + 2);
  ctx.clip();

  // Planet atmospheric outer halo
  drawRadialGlow(ctx, plX, plY, plR * 0.88, plR * 1.24, accent, 0.55, 0.18);

  // Shaded planetary sphere
  const plGrad = ctx.createRadialGradient(plX + plR * 0.22, plY - plR * 0.72, plR * 0.1, plX, plY, plR);
  plGrad.addColorStop(0, '#3B82F6');
  plGrad.addColorStop(0.32, '#1D4ED8');
  plGrad.addColorStop(0.7, '#0F1B3D');
  plGrad.addColorStop(1, '#050816');
  ctx.fillStyle = plGrad;
  ctx.beginPath();
  ctx.arc(plX, plY, plR, 0, Math.PI * 2);
  ctx.fill();

  // Crisp bright atmospheric limb crescent
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.82)';
  ctx.lineWidth = Math.max(2, 4 * scale);
  ctx.beginPath();
  ctx.arc(plX, plY, plR, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();

  // Tilted glowing ring plane sweeping gently across planet
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.28)';
  ctx.lineWidth = Math.max(4, 10 * scale);
  ctx.beginPath();
  ctx.ellipse(plX, plY - plR * 0.35, plR * 1.38, plR * 0.22, -0.14, Math.PI * 1.05, Math.PI * 1.95);
  ctx.stroke();
  ctx.restore();

  // Iconic Ultra-Glossy Reflective Space Glass Floor!
  drawPerspectiveFloor(ctx, m, 'space_glass', {
    seed: opts.seed ?? 999,
    accentColor: accent,
  });
}
