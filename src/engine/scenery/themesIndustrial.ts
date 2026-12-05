import type { Canvas2DLike, SceneryRenderOptions, SeededRandom } from '../types';
import { clamp, drawRoundedRect, hexToRgba } from '../utils/draw';
import {
  drawArchedFactoryWindow,
  drawBatchedCoinMound,
  drawIndustrialLamp,
  drawMarblePedestalAndCloche,
  drawOverheadTruss,
  drawPegboardAndBlueprint,
} from './architecture';
import { drawVolumetricBeam } from './lighting';
import { drawConcreteWall, drawPerspectiveFloor } from './materials';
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

/**
 * 7. CONCRETE VAULT — Studio industrial security cutaway chamber:
 *    Overhead steel I-beam truss + weathered concrete panels w/ stains & cracks +
 *    Arched factory mullion windows casting angled volumetric shafts +
 *    CCTV monitor bank, red electrical breaker box w/ dangling conduits, framed blueprint,
 *    hooded lamps, 2.5D perspective concrete floor w/ wall-floor AO & steel floor grate!
 *    (Subtle corner wall plaque <= 14px ONLY if opts.roomLabel is set — ZERO giant stencil!)
 */
export function renderConcreteVault(
  ctx: Canvas2DLike,
  m: StageMetrics,
  opts: SceneryRenderOptions,
  _rng: SeededRandom,
): void {
  const { x0, y0, fullW, horizonY, scale, t, camX, w } = m;
  const accent = opts.accentColor ?? '#F5C419';

  // Weathered concrete panel wall with bolts, grime & cracks
  drawConcreteWall(ctx, x0, y0, fullW, horizonY - y0 + 12, opts.seed ?? 201, scale, {
    topHex: '#353E4B',
    midHex: '#46505F',
    bottomHex: '#2B333F',
    scrollX: camX * 0.45,
  });

  // Overhead riveted industrial steel I-beam truss
  drawOverheadTruss(ctx, x0, fullW, y0, clamp(46 * scale, 18, 54), scale, '#1E2530');

  // Side reinforced structural steel columns (framing room depth)
  const colW = clamp(44 * scale, 18, 54);
  for (const cx of [w * 0.025, w * 0.975 - colW]) {
    drawVerticalGradient(ctx, cx, y0, colW, horizonY - y0 + 8, [
      [0, '#2B3442'],
      [0.5, '#374151'],
      [1, '#1F2633'],
    ]);
    ctx.strokeStyle = DEPTH_INK.concrete;
    ctx.lineWidth = m.midStroke;
    ctx.strokeRect(cx, y0, colW, horizonY - y0 + 8);
  }

  // Arched Factory Mullion Windows casting angled dust shafts across the vault!
  const winW = clamp(128 * scale, 56, 154);
  const winH = clamp(185 * scale, 82, 224);
  const winY = horizonY * 0.2;
  drawArchedFactoryWindow(ctx, w * 0.24 - camX * 0.25, winY, winW, winH, scale, '#DCEBFA', 0.14, 280);
  drawArchedFactoryWindow(ctx, w * 0.76 - camX * 0.25, winY, winW, winH, scale, '#DCEBFA', 0.14, 280);

  // Recessed upper ventilation grate (center)
  const ventW = clamp(148 * scale, 64, 180);
  const ventH = clamp(56 * scale, 24, 68);
  const ventX = w * 0.5 - ventW * 0.5 - camX * 0.25;
  const ventY = horizonY * 0.18;
  drawRoundedRect(ctx, ventX, ventY, ventW, ventH, 4 * scale);
  ctx.fillStyle = '#181E27';
  ctx.fill();
  ctx.strokeStyle = DEPTH_INK.concrete;
  ctx.lineWidth = m.midStroke;
  ctx.stroke();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = Math.max(1.5, 2.5 * scale);
  ctx.beginPath();
  for (let i = 1; i <= 4; i += 1) {
    const sy = ventY + (i / 5) * ventH;
    ctx.moveTo(ventX + 6 * scale, sy);
    ctx.lineTo(ventX + ventW - 6 * scale, sy);
  }
  ctx.stroke();

  // Environmental Storytelling Wall Props: CCTV Monitor Bank (left) & Red Breaker Box (right)
  const propShift = camX * 0.45;
  const cctvX = w * 0.09 - propShift * 0.35;
  const cctvY = horizonY - clamp(180 * scale, 78, 215);
  const cctvW = clamp(132 * scale, 58, 158);
  const cctvH = clamp(88 * scale, 40, 106);

  drawRoundedRect(ctx, cctvX, cctvY, cctvW, cctvH, 6 * scale);
  ctx.fillStyle = '#1F2937';
  ctx.fill();
  ctx.strokeStyle = DEPTH_INK.concrete;
  ctx.lineWidth = m.midStroke;
  ctx.stroke();

  // 2 glowing miniature security CRT feeds inside console
  const scrW = cctvW * 0.4;
  const scrH = cctvH * 0.62;
  for (let s = 0; s < 2; s += 1) {
    const sx = cctvX + cctvW * (0.07 + s * 0.46);
    const sy = cctvY + cctvH * 0.14;
    ctx.fillStyle = s === 0 ? '#0F2E4A' : '#1E293B';
    ctx.fillRect(sx, sy, scrW, scrH);
    ctx.fillStyle = s === 0 ? 'rgba(56, 189, 248, 0.35)' : 'rgba(239, 68, 68, 0.32)';
    ctx.fillRect(sx + 3 * scale, sy + scrH * 0.45, scrW - 6 * scale, 3 * scale);
    // Blinking REC dot
    if ((Math.floor(t * 2.5) + s) % 2 === 0) {
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(sx + scrW - 6 * scale, sy + 6 * scale, 2.6 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Red electrical breaker box + curved wall conduits on right wall
  const bx = w * 0.85 - propShift * 0.35;
  const by = horizonY - clamp(195 * scale, 84, 232);
  const bw = clamp(72 * scale, 34, 88);
  const bh = clamp(94 * scale, 44, 114);
  // Conduits
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = Math.max(2.5, 4.5 * scale);
  ctx.beginPath();
  ctx.moveTo(bx + bw * 0.3, by);
  ctx.lineTo(bx + bw * 0.3, y0);
  ctx.moveTo(bx + bw * 0.7, by + bh);
  ctx.quadraticCurveTo(bx + bw * 0.7, horizonY - 12 * scale, bx + bw * 1.4, horizonY - 12 * scale);
  ctx.stroke();

  drawRoundedRect(ctx, bx, by, bw, bh, 5 * scale);
  ctx.fillStyle = '#B91C1C';
  ctx.fill();
  ctx.strokeStyle = DEPTH_INK.steel;
  ctx.lineWidth = m.midStroke;
  ctx.stroke();
  // Lightning bolt badge on breaker door
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.moveTo(bx + bw * 0.54, by + bh * 0.24);
  ctx.lineTo(bx + bw * 0.34, by + bh * 0.54);
  ctx.lineTo(bx + bw * 0.5, by + bh * 0.54);
  ctx.lineTo(bx + bw * 0.42, by + bh * 0.78);
  ctx.lineTo(bx + bw * 0.66, by + bh * 0.46);
  ctx.lineTo(bx + bw * 0.5, by + bh * 0.46);
  ctx.closePath();
  ctx.fill();

  // Pinned subtle pegboard + schematic blueprint in mid-center bay
  const bpW = clamp(120 * scale, 52, 145);
  const bpH = clamp(92 * scale, 42, 112);
  drawPegboardAndBlueprint(
    ctx,
    w * 0.39 - propShift * 0.35,
    horizonY - clamp(210 * scale, 92, 248),
    bpW * 0.9,
    bpH,
    w * 0.53 - propShift * 0.35,
    horizonY - clamp(210 * scale, 92, 248),
    bpW,
    bpH,
    scale,
  );

  // Hooded hanging industrial ceiling lamps with soft cones
  const sway = Math.sin(t * 1.1) * 0.025;
  drawIndustrialLamp(ctx, w * 0.33, y0 + 20 * scale, horizonY * 0.24, scale, '#334155', m.floorY, sway, '#FEF3C7', 0.16);
  drawIndustrialLamp(ctx, w * 0.67, y0 + 20 * scale, horizonY * 0.24, scale, '#334155', m.floorY, -sway, '#FEF3C7', 0.16);

  // Optional stenciled bunker level number (only rendered when opts.levelStencil is set)
  drawStenciledLevelNumber(ctx, m, opts.levelStencil);

  // Subtle corner industrial wall plaque ONLY if roomLabel passed (<= 14px!)
  drawDiegeticWallPlaque(ctx, m, opts.roomLabel, accent);

  // 2.5D perspective concrete floor with wall-floor AO, baseboard kickplate & floor grate
  drawPerspectiveFloor(ctx, m, 'concrete_tiles', {
    seed: opts.seed ?? 201,
    baseboardHex: '#1F2633',
    withGrate: true,
    withHazardEdge: true,
  });
}

/**
 * 8. LASER LAB — High-tech sci-fi cleanroom cutaway:
 *    Recessed titanium wall bays, panoramic dark observation window showing deep lab bay behind,
 *    ceiling sliding gantry rail, blinking server racks, glowing cyan LED trim,
 *    oscilloscope + schematic screens, 2.5D glossy ceramic tile floor!
 */
export function renderLaserLab(
  ctx: Canvas2DLike,
  m: StageMetrics,
  opts: SceneryRenderOptions,
  _rng: SeededRandom,
): void {
  const { x0, y0, fullW, horizonY, scale, t, camX, w } = m;
  const accent = opts.accentColor ?? '#00E5FF';

  // Clean titanium lab walls
  drawConcreteWall(ctx, x0, y0, fullW, horizonY - y0 + 12, opts.seed ?? 202, scale, {
    topHex: '#C8D8EA',
    midHex: '#B3C7DF',
    bottomHex: '#8FA8C6',
    panelW: 240 * scale,
    panelH: 180 * scale,
    withCracks: false,
    withGrime: false,
    scrollX: camX * 0.4,
  });

  // Overhead sleek brushed-steel gantry rail
  const railH = clamp(34 * scale, 16, 42);
  drawVerticalGradient(ctx, x0, y0, fullW, railH, [
    [0, '#1E293B'],
    [1, '#334155'],
  ]);
  ctx.fillStyle = hexToRgba(accent, 0.72);
  ctx.fillRect(x0, y0 + railH - 3 * scale, fullW, 3 * scale);

  // Panoramic Recessed Observation Window showing dark deep test chamber behind glass!
  const winW = clamp(w * 0.46, 150, 860);
  const winH = clamp(horizonY * 0.42, 65, 290);
  const winX = w * 0.5 - winW * 0.5 - camX * 0.22;
  const winY = horizonY * 0.2;

  drawRoundedRect(ctx, winX - 6 * scale, winY - 6 * scale, winW + 12 * scale, winH + 12 * scale, 10 * scale);
  ctx.fillStyle = '#334155';
  ctx.fill();

  drawVerticalGradient(ctx, winX, winY, winW, winH, [
    [0, '#0C1729'],
    [0.65, '#132744'],
    [1, '#1C3B61'],
  ]);

  // Subtle deep structural ribs inside observation bay
  ctx.fillStyle = 'rgba(30, 58, 95, 0.48)';
  ctx.beginPath();
  for (let i = 1; i <= 5; i += 1) {
    ctx.rect(winX + (i / 6) * winW - 6 * scale, winY, 12 * scale, winH);
  }
  ctx.fill();

  // Animated laser calibration pulse line inside observation chamber
  const scanY = winY + winH * (0.3 + 0.4 * (0.5 + 0.5 * Math.sin(t * 2.1)));
  ctx.strokeStyle = hexToRgba(accent, 0.65);
  ctx.lineWidth = Math.max(1.5, 2.5 * scale);
  ctx.beginPath();
  ctx.moveTo(winX + 8 * scale, scanY);
  ctx.lineTo(winX + winW - 8 * scale, scanY);
  ctx.stroke();

  // Diagonal crisp glass sheen reflection across observation window
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.moveTo(winX + winW * 0.12, winY);
  ctx.lineTo(winX + winW * 0.28, winY);
  ctx.lineTo(winX + winW * 0.08, winY + winH);
  ctx.lineTo(winX, winY + winH);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = DEPTH_INK.steel;
  ctx.lineWidth = m.midStroke;
  ctx.strokeRect(winX, winY, winW, winH);

  // Flanking Server Rack Cabinets (left & right) with blinking status LEDs!
  const rackW = clamp(104 * scale, 48, 128);
  const rackH = clamp(245 * scale, 108, 296);
  const rackY = horizonY - rackH + 4 * scale;
  const racks = [w * 0.06 - camX * 0.32, w * 0.94 - rackW - camX * 0.32];
  for (let r = 0; r < racks.length; r += 1) {
    const rx = racks[r]!;
    drawRoundedRect(ctx, rx, rackY, rackW, rackH, 6 * scale);
    ctx.fillStyle = '#253143';
    ctx.fill();
    ctx.strokeStyle = DEPTH_INK.steel;
    ctx.lineWidth = m.midStroke;
    ctx.stroke();

    // Server blade slots & blinking LEDs
    for (let u = 0; u < 6; u += 1) {
      const uy = rackY + 14 * scale + u * (rackH * 0.14);
      ctx.fillStyle = '#141C28';
      ctx.fillRect(rx + 10 * scale, uy, rackW - 20 * scale, rackH * 0.09);

      const ledOn = ((Math.floor(t * 3.5) + u * 3 + r) % 4) !== 0;
      ctx.fillStyle = u % 3 === 0 ? '#22C55E' : ledOn ? accent : '#475569';
      ctx.beginPath();
      ctx.arc(rx + rackW - 18 * scale, uy + rackH * 0.045, 3 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Oscilloscope holographic waveform display panel (lower-left of window)
  const oscX = winX + 16 * scale;
  const oscY = winY + winH + 18 * scale;
  const oscW = clamp(148 * scale, 64, 180);
  const oscH = clamp(70 * scale, 32, 86);
  if (oscY + oscH < horizonY - 8 * scale) {
    drawRoundedRect(ctx, oscX, oscY, oscW, oscH, 5 * scale);
    ctx.fillStyle = '#0F1B2D';
    ctx.fill();
    ctx.strokeStyle = DEPTH_INK.steel;
    ctx.lineWidth = m.fineStroke;
    ctx.stroke();

    ctx.strokeStyle = '#34D399';
    ctx.lineWidth = Math.max(1.5, 2.2 * scale);
    ctx.beginPath();
    for (let i = 0; i <= 18; i += 1) {
      const fx = oscX + 8 * scale + (i / 18) * (oscW - 16 * scale);
      const fy = oscY + oscH * 0.5 + Math.sin(i * 0.75 + t * 5) * oscH * 0.28;
      if (i === 0) ctx.moveTo(fx, fy);
      else ctx.lineTo(fx, fy);
    }
    ctx.stroke();
  }

  // Glowing Glass Plasma Specimen Tank (right mid-wall) balancing oscilloscope on left!
  const tankW = clamp(66 * scale, 28, 82);
  const tankH = clamp(150 * scale, 64, 182);
  const tankX = w * 0.78 - camX * 0.32;
  const tankY = horizonY - tankH + 4 * scale;
  drawRadialGlow(ctx, tankX, tankY + tankH * 0.5, 4, tankW * 1.4, accent, 0.28, 0.1);
  ctx.fillStyle = '#334155';
  ctx.strokeStyle = DEPTH_INK.steel;
  ctx.lineWidth = m.fineStroke;
  drawRoundedRect(ctx, tankX - tankW * 0.54, tankY, tankW * 1.08, 16 * scale, 4 * scale);
  ctx.fill();
  ctx.stroke();
  drawRoundedRect(ctx, tankX - tankW * 0.54, tankY + tankH - 18 * scale, tankW * 1.08, 18 * scale, 4 * scale);
  ctx.fill();
  ctx.stroke();

  const liqGrad = ctx.createLinearGradient(tankX - tankW * 0.44, tankY, tankX + tankW * 0.44, tankY);
  liqGrad.addColorStop(0, 'rgba(14, 165, 233, 0.45)');
  liqGrad.addColorStop(0.45, 'rgba(186, 230, 253, 0.65)');
  liqGrad.addColorStop(1, 'rgba(2, 132, 199, 0.48)');
  ctx.fillStyle = liqGrad;
  ctx.fillRect(tankX - tankW * 0.44, tankY + 16 * scale, tankW * 0.88, tankH - 34 * scale);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.strokeRect(tankX - tankW * 0.44, tankY + 16 * scale, tankW * 0.88, tankH - 34 * scale);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  for (let b = 0; b < 4; b += 1) {
    const by = tankY + tankH - 24 * scale - wrapMod(t * 42 + b * 28 * scale, Math.max(24, tankH - 46 * scale));
    const bx = tankX + Math.sin(t * 2 + b * 2.1) * tankW * 0.22;
    ctx.beginPath();
    ctx.arc(bx, by, 3.2 * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle recessed architectural cleanroom dado trim strip
  ctx.fillStyle = 'rgba(51, 65, 85, 0.2)';
  ctx.fillRect(x0, horizonY - 22 * scale, fullW, 10 * scale);

  drawDiegeticWallPlaque(ctx, m, opts.roomLabel, accent);

  // Glossy 2.5D ceramic cleanroom floor with cyan LED baseboard strip
  drawPerspectiveFloor(ctx, m, 'lab_ceramic', {
    seed: opts.seed ?? 202,
    accentColor: accent,
  });
}

/**
 * 9. GRAVITY CHAMBER — Deep sci-fi magnetic containment chamber:
 *    Receding concentric containment rings, magnetic wall coils, glowing plasma conduit pillars,
 *    holographic gravity readout, and 2.5D grated energy catwalk over glowing turbine core!
 */
export function renderGravityChamber(
  ctx: Canvas2DLike,
  m: StageMetrics,
  opts: SceneryRenderOptions,
  rng: SeededRandom,
): void {
  const { x0, y0, fullW, horizonY, scale, t, camX, w } = m;
  const accent = opts.accentColor ?? '#C084FC';
  const cx = w * 0.5 - camX * 0.14;
  const cy = horizonY * 0.54;

  // Deep obsidian-violet chamber backdrop
  drawVerticalGradient(ctx, x0, y0, fullW, horizonY - y0 + 16, [
    [0, '#130B29'],
    [0.52, '#211245'],
    [1, '#140B2D'],
  ]);

  // Central ambient plasma core glow
  drawRadialGlow(ctx, cx, cy, 18 * scale, Math.min(w, horizonY) * 0.75, accent, 0.34, 0.12);

  // Concentric receding cylindrical containment rings (0px harsh black -> muted glowing violet rims)
  for (let i = 4; i >= 1; i -= 1) {
    const rx = (w * 0.12 + i * w * 0.11);
    const ry = (horizonY * 0.18 + i * horizonY * 0.15);
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(139, 92, 246, 0.28)' : 'rgba(56, 189, 248, 0.22)';
    ctx.lineWidth = Math.max(3, (7 + i * 2) * scale);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Heavy Magnetic Coil Wall Ribs + Glowing Vertical Plasma Conduit Tubes (left & right)
  const tubeXs = [w * 0.12 - camX * 0.28, w * 0.88 - camX * 0.28];
  const tubeW = clamp(28 * scale, 12, 36);
  for (let i = 0; i < tubeXs.length; i += 1) {
    const tx = tubeXs[i]!;
    // Glowing outer plasma column
    drawRadialGlow(ctx, tx, horizonY * 0.5, 4, 88 * scale, accent, 0.32, 0.1);

    // Metallic top & bottom collar housings
    ctx.fillStyle = '#2A1D4D';
    ctx.strokeStyle = DEPTH_INK.plum;
    ctx.lineWidth = m.midStroke;
    ctx.fillRect(tx - tubeW * 0.85, y0, tubeW * 1.7, 34 * scale);
    ctx.fillRect(tx - tubeW * 0.85, horizonY - 28 * scale, tubeW * 1.7, 32 * scale);

    // Glowing plasma tube core
    const tGrad = ctx.createLinearGradient(tx - tubeW * 0.5, 0, tx + tubeW * 0.5, 0);
    tGrad.addColorStop(0, '#6D28D9');
    tGrad.addColorStop(0.5, '#F5D0FE');
    tGrad.addColorStop(1, '#6D28D9');
    ctx.fillStyle = tGrad;
    ctx.fillRect(tx - tubeW * 0.45, y0 + 28 * scale, tubeW * 0.9, horizonY - y0 - 52 * scale);

    // Rising plasma energy pulses inside tube
    for (let p = 0; p < 3; p += 1) {
      const py = horizonY - 30 * scale - wrapMod(t * 140 + p * 160 + i * 70, Math.max(60, horizonY - 60 * scale));
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.ellipse(tx, py, tubeW * 0.36, 7 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Horizontal magnetic stabilizer rings around tube
    ctx.fillStyle = '#3B2866';
    for (let r = 1; r <= 4; r += 1) {
      const ry = y0 + (r / 5) * (horizonY - y0);
      ctx.fillRect(tx - tubeW * 0.72, ry, tubeW * 1.44, 7 * scale);
    }
  }

  // Holographic Floating Gravity Readout Panel (center-upper)
  const holoW = clamp(210 * scale, 90, 260);
  const holoH = clamp(92 * scale, 42, 114);
  const holoX = cx - holoW * 0.5;
  const holoY = horizonY * 0.22 + Math.sin(t * 2.2) * 5 * scale;
  drawRoundedRect(ctx, holoX, holoY, holoW, holoH, 8 * scale);
  ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(192, 132, 252, 0.65)';
  ctx.lineWidth = Math.max(1.2, 2 * scale);
  ctx.stroke();

  // Holographic upward anti-gravity chevrons
  ctx.strokeStyle = 'rgba(240, 171, 252, 0.78)';
  ctx.lineWidth = Math.max(2, 3.2 * scale);
  ctx.beginPath();
  for (let c = 0; c < 3; c += 1) {
    const cyOff = wrapMod(-t * 36 + c * 22 * scale, holoH * 0.65);
    const ay = holoY + holoH * 0.82 - cyOff;
    ctx.moveTo(cx - 20 * scale, ay + 8 * scale);
    ctx.lineTo(cx, ay);
    ctx.lineTo(cx + 20 * scale, ay + 8 * scale);
  }
  ctx.stroke();

  // Rising glowing anti-gravity plasma motes (batched)
  ctx.fillStyle = 'rgba(232, 121, 249, 0.65)';
  ctx.beginPath();
  for (let i = 0; i < 20; i += 1) {
    const mx = x0 + wrapMod(rng.range(0, fullW) - camX * 0.35, fullW);
    const my = horizonY - wrapMod(rng.range(0, horizonY) + t * rng.range(28, 70), horizonY);
    const mr = rng.range(2, 4.8) * scale;
    ctx.moveTo(mx + mr, my);
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
  }
  ctx.fill();

  drawDiegeticWallPlaque(ctx, m, opts.roomLabel, accent);

  // 2.5D grated energy catwalk revealing glowing violet under-floor turbine core!
  drawPerspectiveFloor(ctx, m, 'iron_catwalk', {
    seed: opts.seed ?? 203,
    accentColor: accent,
    baseboardHex: '#2E1C56',
  });
}

/**
 * 10. FURNACE BOILER — Heavy iron boiler room & glowing firebox (ZERO giant wall text!):
 *     Dark riveted boiler plate panels, huge arched furnace firebox mouth w/ iron grate bars
 *     and molten glow, clustered copper/iron steam pipes w/ brass gauges, red valves & steam puffs,
 *     dramatic orange under-lighting & 2.5D iron catwalk over glowing molten slag trough!
 */
export function renderFurnaceBoiler(
  ctx: Canvas2DLike,
  m: StageMetrics,
  opts: SceneryRenderOptions,
  _rng: SeededRandom,
): void {
  const { x0, y0, fullW, horizonY, scale, t, camX, w } = m;
  const accent = opts.accentColor ?? '#F97316';
  const flicker = 0.88 + 0.12 * Math.sin(t * 11.5);

  // Heavy dark riveted iron boiler room wall
  drawConcreteWall(ctx, x0, y0, fullW, horizonY - y0 + 12, opts.seed ?? 204, scale, {
    topHex: '#261D1C',
    midHex: '#362724',
    bottomHex: '#221715',
    panelW: 210 * scale,
    panelH: 165 * scale,
    scrollX: camX * 0.4,
  });

  // Dramatic warm orange bounce under-glow across boiler wall
  const underGlow = ctx.createLinearGradient(x0, horizonY - horizonY * 0.52, x0, horizonY);
  underGlow.addColorStop(0, 'rgba(249, 115, 22, 0)');
  underGlow.addColorStop(1, `rgba(249, 115, 22, ${(0.28 * flicker).toFixed(3)})`);
  ctx.fillStyle = underGlow;
  ctx.fillRect(x0, horizonY - horizonY * 0.52, fullW, horizonY * 0.52);

  drawOverheadTruss(ctx, x0, fullW, y0, clamp(42 * scale, 18, 52), scale, '#191312');

  // Huge Arched Iron Furnace Firebox Dome (center-left) with glowing molten core behind grate bars!
  const fbX = w * 0.36 - camX * 0.3;
  const fbW = clamp(285 * scale, 125, 345);
  const fbH = clamp(255 * scale, 112, 310);
  const fbTop = horizonY - fbH + 6 * scale;

  // Cast iron boiler housing
  const boilerGrad = ctx.createLinearGradient(fbX - fbW * 0.5, fbTop, fbX + fbW * 0.5, fbTop);
  boilerGrad.addColorStop(0, '#2B2424');
  boilerGrad.addColorStop(0.35, '#463A38');
  boilerGrad.addColorStop(0.75, '#332A29');
  boilerGrad.addColorStop(1, '#1E1818');
  ctx.fillStyle = boilerGrad;
  ctx.strokeStyle = DEPTH_INK.volcano;
  ctx.lineWidth = m.midStroke;
  ctx.beginPath();
  ctx.arc(fbX, fbTop + fbW * 0.36, fbW * 0.5, Math.PI, 0);
  ctx.lineTo(fbX + fbW * 0.5, horizonY + 8);
  ctx.lineTo(fbX - fbW * 0.5, horizonY + 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Arched glowing furnace firebox mouth
  const mouthR = fbW * 0.3;
  const mouthY = horizonY - fbH * 0.32;
  drawRadialGlow(ctx, fbX, mouthY, 8, mouthR * 2.4 * flicker, '#FF6B00', 0.45, 0.16);

  const fireGrad = ctx.createRadialGradient(fbX, mouthY + mouthR * 0.3, mouthR * 0.1, fbX, mouthY, mouthR * 1.2);
  fireGrad.addColorStop(0, '#FFFBEB');
  fireGrad.addColorStop(0.35, '#FACC15');
  fireGrad.addColorStop(0.72, '#F97316');
  fireGrad.addColorStop(1, '#9A3412');
  ctx.fillStyle = fireGrad;
  ctx.beginPath();
  ctx.arc(fbX, mouthY, mouthR, Math.PI, 0);
  ctx.lineTo(fbX + mouthR, horizonY + 4);
  ctx.lineTo(fbX - mouthR, horizonY + 4);
  ctx.closePath();
  ctx.fill();

  // Dark iron furnace grate bars across firebox mouth
  ctx.strokeStyle = '#1E1615';
  ctx.lineWidth = Math.max(2.5, 5 * scale);
  ctx.beginPath();
  for (let i = -2; i <= 2; i += 1) {
    const gx = fbX + i * mouthR * 0.34;
    ctx.moveTo(gx, mouthY - mouthR);
    ctx.lineTo(gx, horizonY + 4);
  }
  ctx.stroke();

  ctx.strokeStyle = '#1C1414';
  ctx.lineWidth = Math.max(3, 6 * scale);
  ctx.beginPath();
  ctx.arc(fbX, mouthY, mouthR, Math.PI, 0);
  ctx.lineTo(fbX + mouthR, horizonY + 4);
  ctx.lineTo(fbX - mouthR, horizonY + 4);
  ctx.closePath();
  ctx.stroke();

  // Clustered Copper & Cast-Iron Steam Pipes + Brass Pressure Gauges + Red Spoked Valves (right & top)
  const pipeX1 = w * 0.72 - camX * 0.32;
  const pipeX2 = w * 0.84 - camX * 0.32;
  const pipeW = clamp(24 * scale, 11, 30);

  for (const [px, isCopper] of [
    [pipeX1, true],
    [pipeX2, false],
    [w * 0.1 - camX * 0.32, false],
  ] as const) {
    const pGrad = ctx.createLinearGradient(px - pipeW * 0.5, 0, px + pipeW * 0.5, 0);
    if (isCopper) {
      pGrad.addColorStop(0, '#7C3A1D');
      pGrad.addColorStop(0.35, '#D97B48');
      pGrad.addColorStop(0.75, '#9A4822');
      pGrad.addColorStop(1, '#582511');
    } else {
      pGrad.addColorStop(0, '#272B33');
      pGrad.addColorStop(0.35, '#596170');
      pGrad.addColorStop(0.75, '#373C47');
      pGrad.addColorStop(1, '#1C1F26');
    }
    ctx.fillStyle = pGrad;
    ctx.fillRect(px - pipeW * 0.5, y0, pipeW, horizonY - y0 + 8);
    ctx.strokeStyle = DEPTH_INK.volcano;
    ctx.lineWidth = m.fineStroke;
    ctx.strokeRect(px - pipeW * 0.5, y0, pipeW, horizonY - y0 + 8);

    // Flanged pipe couplings
    ctx.fillStyle = isCopper ? '#B45309' : '#475569';
    for (const fy of [0.32, 0.68]) {
      ctx.fillRect(px - pipeW * 0.74, horizonY * fy, pipeW * 1.48, 8 * scale);
    }
  }

  // Riveted Secondary Pressure Tank Vessel on right wall (adds architectural density)
  const vX = w * 0.88 - camX * 0.3;
  const vW = clamp(128 * scale, 56, 156);
  const vH = clamp(210 * scale, 92, 254);
  const vTop = horizonY - vH + 6 * scale;
  const vGrad = ctx.createLinearGradient(vX - vW * 0.5, vTop, vX + vW * 0.5, vTop);
  vGrad.addColorStop(0, '#2A2220');
  vGrad.addColorStop(0.35, '#4A3832');
  vGrad.addColorStop(0.75, '#332622');
  vGrad.addColorStop(1, '#1C1514');
  ctx.fillStyle = vGrad;
  ctx.strokeStyle = DEPTH_INK.volcano;
  ctx.lineWidth = m.midStroke;
  drawRoundedRect(ctx, vX - vW * 0.5, vTop, vW, vH, [vW * 0.45, vW * 0.45, 4 * scale, 4 * scale]);
  ctx.fill();
  ctx.stroke();
  // Glowing amber molten sight-glass level window on pressure tank
  drawRoundedRect(ctx, vX - 10 * scale, vTop + vH * 0.34, 20 * scale, vH * 0.42, 6 * scale);
  ctx.fillStyle = '#EA580C';
  ctx.fill();
  ctx.fillStyle = '#FEF08A';
  ctx.fillRect(vX - 5 * scale, vTop + vH * 0.46, 10 * scale, vH * 0.24);
  ctx.strokeStyle = DEPTH_INK.volcano;
  ctx.stroke();

  // Horizontal connecting steam pipe + animated escaping white steam puff!
  const hPipeY = horizonY * 0.36;
  ctx.fillStyle = '#B06135';
  ctx.fillRect(fbX + fbW * 0.35, hPipeY, Math.max(40, pipeX2 - fbX - fbW * 0.35), pipeW * 0.72);
  ctx.strokeStyle = DEPTH_INK.volcano;
  ctx.strokeRect(fbX + fbW * 0.35, hPipeY, Math.max(40, pipeX2 - fbX - fbW * 0.35), pipeW * 0.72);

  // Brass Pressure Gauge + animated needle
  const gaugeX = pipeX1;
  const gaugeY = horizonY * 0.52;
  const gaugeR = clamp(24 * scale, 12, 30);
  ctx.fillStyle = '#FDE68A';
  ctx.strokeStyle = '#92400E';
  ctx.lineWidth = Math.max(2.5, 4.5 * scale);
  ctx.beginPath();
  ctx.arc(gaugeX, gaugeY, gaugeR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const needleAng = -Math.PI * 0.75 + (0.65 + 0.25 * Math.sin(t * 4.2)) * Math.PI * 1.25;
  ctx.strokeStyle = '#DC2626';
  ctx.lineWidth = Math.max(1.8, 2.8 * scale);
  ctx.beginPath();
  ctx.moveTo(gaugeX, gaugeY);
  ctx.lineTo(gaugeX + Math.cos(needleAng) * gaugeR * 0.72, gaugeY + Math.sin(needleAng) * gaugeR * 0.72);
  ctx.stroke();

  // Red spoked pressure valve wheel on pipeX2 + drifting white steam puffs
  const valY = horizonY * 0.58;
  const valR = clamp(20 * scale, 10, 24);
  ctx.strokeStyle = '#DC2626';
  ctx.lineWidth = Math.max(2.8, 4.5 * scale);
  ctx.beginPath();
  ctx.arc(pipeX2, valY, valR, 0, Math.PI * 2);
  ctx.moveTo(pipeX2 - valR, valY);
  ctx.lineTo(pipeX2 + valR, valY);
  ctx.moveTo(pipeX2, valY - valR);
  ctx.lineTo(pipeX2, valY + valR);
  ctx.stroke();

  // Animated steam puffs venting from upper copper flange
  for (let s = 0; s < 4; s += 1) {
    const p = wrapMod(t * 0.75 + s * 0.25, 1);
    const sx = pipeX1 - p * 46 * scale;
    const sy = hPipeY - p * 54 * scale;
    const sr = (8 + p * 18) * scale;
    ctx.fillStyle = `rgba(241, 245, 249, ${(0.36 * (1 - p)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle corner plaque ONLY (ZERO giant centered room watermark!)
  drawDiegeticWallPlaque(ctx, m, opts.roomLabel, accent);

  // 2.5D heavy iron catwalk floor over glowing molten slag trough
  drawPerspectiveFloor(ctx, m, 'iron_catwalk', {
    seed: opts.seed ?? 204,
    accentColor: '#FF6B00',
    baseboardHex: '#261A18',
  });
}

/**
 * 11. TREASURE VAULT — Royal dark-marble vault w/ soaring arched columns, golden chandeliers,
 *     ultra-fast batched dense gold coin mountains + faceted gems (< 1.5 ms!),
 *     true 3D elliptical marble pedestal + glass cloche dome, ornate studded chest & plush crimson velvet carpet!
 */
export function renderTreasureVault(
  ctx: Canvas2DLike,
  m: StageMetrics,
  opts: SceneryRenderOptions,
  rng: SeededRandom,
): void {
  const { x0, y0, fullW, horizonY, scale, t, camX, w } = m;

  // Deep palatial dark-obsidian & slate marble backdrop
  drawVerticalGradient(ctx, x0, y0, fullW, horizonY - y0 + 16, [
    [0, '#14111E'],
    [0.52, '#221C30'],
    [1, '#1A1626'],
  ]);

  // Soaring Arched Dark-Marble Vault Columns (0px heavy black -> subtle architectural depth!)
  const archCount = 4;
  const archW = fullW / archCount;
  const archShift = wrapMod(camX * 0.2, archW);
  for (let i = -1; i <= archCount + 1; i += 1) {
    const ax = x0 + i * archW - archShift;
    // Recessed darker archway niche
    ctx.fillStyle = 'rgba(10, 8, 18, 0.42)';
    ctx.beginPath();
    ctx.arc(ax + archW * 0.5, horizonY * 0.42, archW * 0.36, Math.PI, 0);
    ctx.lineTo(ax + archW * 0.86, horizonY + 8);
    ctx.lineTo(ax + archW * 0.14, horizonY + 8);
    ctx.closePath();
    ctx.fill();

    // Fluted marble pillar with warm golden rim catch-light
    const pw = archW * 0.18;
    const colGrad = ctx.createLinearGradient(ax - pw * 0.5, 0, ax + pw * 0.5, 0);
    colGrad.addColorStop(0, '#2B243B');
    colGrad.addColorStop(0.45, '#3E3554');
    colGrad.addColorStop(1, '#1E182B');
    ctx.fillStyle = colGrad;
    ctx.fillRect(ax - pw * 0.5, y0, pw, horizonY - y0 + 8);
    ctx.fillStyle = 'rgba(250, 204, 21, 0.14)';
    ctx.fillRect(ax - pw * 0.46, y0, 3 * scale, horizonY - y0);
  }

  // Dramatic golden overhead skylight shafts converging onto center pedestal
  drawVolumetricBeam(ctx, w * 0.5, y0, 140 * scale, w * 0.5, horizonY + 40 * scale, 480 * scale, '#FDE047', 0.15);

  // Hanging ornate golden chandeliers (left & right upper arches)
  for (const fx of [0.22, 0.78]) {
    const chX = w * fx - camX * 0.16;
    const chY = horizonY * 0.2;
    const chW = clamp(92 * scale, 42, 112);
    ctx.strokeStyle = '#CA8A04';
    ctx.lineWidth = Math.max(1.8, 3 * scale);
    ctx.beginPath();
    ctx.moveTo(chX, y0);
    ctx.lineTo(chX, chY);
    ctx.moveTo(chX - chW * 0.5, chY);
    ctx.quadraticCurveTo(chX, chY + 18 * scale, chX + chW * 0.5, chY);
    ctx.stroke();

    for (const cxOff of [-0.46, 0, 0.46]) {
      const lx = chX + chW * cxOff;
      drawRadialGlow(ctx, lx, chY - 6 * scale, 2, 34 * scale, '#FEF08A', 0.42, 0.12);
      ctx.fillStyle = '#FFFBEB';
      ctx.beginPath();
      ctx.arc(lx, chY - 4 * scale, 4 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Ultra-fast Batched Dense Gold Coin Mountains + Faceted Gems (left & right!)
  const midShift = camX * 0.35;
  drawBatchedCoinMound(ctx, w * 0.16 - midShift * 0.4, horizonY + 12 * scale, clamp(420 * scale, 180, 520), clamp(290 * scale, 125, 350), scale, rng);
  drawBatchedCoinMound(ctx, w * 0.84 - midShift * 0.4, horizonY + 12 * scale, clamp(450 * scale, 190, 550), clamp(330 * scale, 140, 395), scale, rng);

  // 2.5D Dark Polished Marble + Plush Crimson Velvet Carpet Runner Floor!
  drawPerspectiveFloor(ctx, m, 'marble_carpet', {
    seed: opts.seed ?? 205,
    baseboardHex: '#92400E',
  });

  // Ornate Iron-Studded Wooden Treasure Chest overflowing with gold & gems (far right)
  const chestX = w * 0.87 - midShift * 0.45;
  const chestY = horizonY + 14 * scale;
  const chestW = clamp(118 * scale, 52, 144);
  const chestH = clamp(72 * scale, 32, 88);
  // Overflowing gems peek from top
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.ellipse(chestX, chestY - chestH * 0.86, chestW * 0.44, chestH * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#EF4444';
  ctx.beginPath();
  ctx.arc(chestX - chestW * 0.18, chestY - chestH * 0.96, 7 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#10B981';
  ctx.beginPath();
  ctx.arc(chestX + chestW * 0.16, chestY - chestH * 0.94, 7 * scale, 0, Math.PI * 2);
  ctx.fill();

  drawVerticalGradient(ctx, chestX - chestW * 0.5, chestY - chestH * 0.82, chestW, chestH * 0.82, [
    [0, '#8B4F24'],
    [1, '#582F13'],
  ]);
  ctx.strokeStyle = DEPTH_INK.wood;
  ctx.lineWidth = m.midStroke;
  ctx.strokeRect(chestX - chestW * 0.5, chestY - chestH * 0.82, chestW, chestH * 0.82);
  // Gold metal reinforcement bands + keyhole clasp
  ctx.fillStyle = '#EAB308';
  ctx.fillRect(chestX - chestW * 0.5, chestY - chestH * 0.84, chestW, 8 * scale);
  ctx.fillRect(chestX - chestW * 0.36, chestY - chestH * 0.82, 9 * scale, chestH * 0.82);
  ctx.fillRect(chestX + chestW * 0.27, chestY - chestH * 0.82, 9 * scale, chestH * 0.82);
  drawRoundedRect(ctx, chestX - 10 * scale, chestY - chestH * 0.62, 20 * scale, 22 * scale, 4 * scale);
  ctx.fillStyle = '#FDE047';
  ctx.fill();
  ctx.strokeStyle = DEPTH_INK.gold;
  ctx.stroke();

  // Centerpiece True 3D Elliptical Marble Pedestal + Curved Glass Cloche Dome!
  drawMarblePedestalAndCloche(
    ctx,
    w * 0.5 - midShift * 0.3,
    horizonY + 14 * scale,
    clamp(210 * scale, 92, 255),
    clamp(92 * scale, 42, 114),
    scale,
    t,
  );

  // Twinkling ambient gold dust sparkles
  for (let i = 0; i < 8; i += 1) {
    const sx = w * (0.08 + i * 0.12) + Math.sin(t * 1.5 + i) * 14 * scale;
    const sy = horizonY - rng.range(24, 240) * scale;
    const sp = 0.4 + 0.6 * Math.abs(Math.sin(t * 3.4 + i * 1.9));
    drawSparkleStar(ctx, sx, sy, 7 * scale * sp, '#FEF9C3');
  }

  drawDiegeticWallPlaque(ctx, m, opts.roomLabel, '#FACC15');
}
