import { DEFAULT_DESIGN_TOKENS } from './designTokens';
import { buildCanvasFont } from './fonts';
import type { Canvas2DLike, EmoteIcon, PropId } from './types';
import { clamp, drawOutlinedText, drawRoundedRect, hexToRgba, lerp } from './utils/draw';

export interface PropDrawOptions {
  x: number;
  y: number;
  size: number;
  rotation?: number;
  timeSec?: number;
  alpha?: number;
  state?: number; // 0..1 (e.g. door open, fuse burn, heart cracked, light pulse)
  label?: string;
}

const OUTLINE = DEFAULT_DESIGN_TOKENS.palette.outlineDark;

export function drawProp(ctx: Canvas2DLike, propId: PropId, opts: PropDrawOptions): void {
  const { x, y, size, rotation = 0, timeSec = 0, alpha = 1, state = 0, label } = opts;
  if (size <= 1 || alpha <= 0.001) {
    return;
  }

  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.translate(x, y);
  if (rotation !== 0) {
    ctx.rotate(rotation);
  }
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const ow = Math.max(2, size * 0.06);

  switch (propId) {
    case 'star_donut':
      drawStarDonut(ctx, size, ow);
      break;
    case 'vault_door':
      drawVaultDoor(ctx, size, ow, timeSec, state);
      break;
    case 'wooden_crate':
      drawWoodenCrate(ctx, size, ow, label ?? 'ONE WAY ->');
      break;
    case 'parachute':
      drawParachute(ctx, size, ow, timeSec);
      break;
    case 'earth_globe':
      drawEarthGlobe(ctx, size, ow, timeSec);
      break;
    case 'knife':
      drawKnife(ctx, size, ow);
      break;
    case 'hammer':
      drawHammer(ctx, size, ow);
      break;
    case 'trap':
      drawBearTrap(ctx, size, ow, state);
      break;
    case 'bomb':
      drawBomb(ctx, size, ow, timeSec);
      break;
    case 'missile':
      drawMissile(ctx, size, ow, timeSec);
      break;
    case 'laser_beam':
      drawLaserBeam(ctx, size, ow, timeSec);
      break;
    case 'mini_sun':
      drawMiniSun(ctx, size, ow, timeSec);
      break;
    case 'birthday_cake':
      drawBirthdayCake(ctx, size, ow, timeSec);
      break;
    case 'house':
      drawHouse(ctx, size, ow, state);
      break;
    case 'prison_bars':
      drawPrisonBars(ctx, size, ow);
      break;
    case 'heart':
      drawHeart(ctx, size, ow, state < 0.5 ? '#FF3B5C' : '#4A5568', state >= 0.5);
      break;
    case 'padlock':
      drawPadlock(ctx, size, ow, state >= 0.5);
      break;
    case 'alarm_light':
      drawAlarmLight(ctx, size, ow, timeSec);
      break;
    case 'security_camera':
      drawSecurityCamera(ctx, size, ow, timeSec);
      break;
  }

  ctx.restore();
}

function drawStarDonut(ctx: Canvas2DLike, s: number, ow: number): void {
  const r = s * 0.5;
  // Dough base
  const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r);
  grad.addColorStop(0, '#FFE599');
  grad.addColorStop(0.65, '#F6B93B');
  grad.addColorStop(1, '#CC8E35');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  ctx.stroke();

  // Pink frosting wavy ring
  ctx.fillStyle = '#FF6B9D';
  ctx.beginPath();
  const bumps = 8;
  for (let i = 0; i <= bumps * 4; i += 1) {
    const a = (i / (bumps * 4)) * Math.PI * 2;
    const rad = r * (0.76 + 0.11 * Math.sin(a * bumps));
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = ow * 0.65;
  ctx.stroke();

  // Sprinkles
  const sprinkleColors = ['#FFF176', '#4AE8C6', '#FFFFFF', '#00E5FF'];
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    ctx.save();
    ctx.translate(Math.cos(a) * r * 0.58, Math.sin(a) * r * 0.58);
    ctx.rotate(a + 0.7);
    ctx.fillStyle = sprinkleColors[i % sprinkleColors.length]!;
    drawRoundedRect(ctx, -r * 0.12, -r * 0.04, r * 0.24, r * 0.08, r * 0.04);
    ctx.fill();
    ctx.restore();
  }

  // Star center hole
  ctx.fillStyle = '#141824';
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const rad = i % 2 === 0 ? r * 0.34 : r * 0.16;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow * 0.7;
  ctx.stroke();
}

function drawVaultDoor(ctx: Canvas2DLike, s: number, ow: number, timeSec: number, openState: number): void {
  const r = s * 0.5;
  const openAmt = clamp(openState, 0, 1);

  // Warm golden treasure halo escaping rim when vault is opening
  if (openAmt > 0.02) {
    const halo = ctx.createRadialGradient(0, 0, r * 0.68, 0, 0, r * (1.2 + openAmt * 0.25));
    halo.addColorStop(0, hexToRgba('#FEF08A', 0.65 * openAmt));
    halo.addColorStop(0.55, hexToRgba('#F59E0B', 0.32 * openAmt));
    halo.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, r * (1.2 + openAmt * 0.25), 0, Math.PI * 2);
    ctx.fill();
  }

  // Heavy 3D side hinge barrel (left edge)
  ctx.fillStyle = '#475569';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow * 0.9;
  drawRoundedRect(ctx, -r * 1.08, -r * 0.36, r * 0.24, r * 0.72, r * 0.08);
  ctx.fill();
  ctx.stroke();

  // Outer 3D beveled gold/bronze vault ring
  const outerGrad = ctx.createLinearGradient(-r, -r, r, r);
  outerGrad.addColorStop(0, '#FFF3B0');
  outerGrad.addColorStop(0.28, '#F4C44E');
  outerGrad.addColorStop(0.68, '#B87D1E');
  outerGrad.addColorStop(1, '#6C430B');
  ctx.fillStyle = outerGrad;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow * 1.05;
  ctx.stroke();

  // Specular metallic highlight crescent along upper-left bevel
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = Math.max(2.5, r * 0.055);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.92, Math.PI * 1.08, Math.PI * 1.56);
  ctx.stroke();

  // Recessed brushed gunmetal inner steel chamber
  const innerGrad = ctx.createRadialGradient(-r * 0.22, -r * 0.24, r * 0.06, 0, 0, r * 0.8);
  innerGrad.addColorStop(0, '#94A3B8');
  innerGrad.addColorStop(0.45, '#556275');
  innerGrad.addColorStop(0.85, '#333D4D');
  innerGrad.addColorStop(1, '#1E2530');
  ctx.fillStyle = innerGrad;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.79, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow * 0.9;
  ctx.stroke();

  // Heavy cylindrical locking pistons radiating around rim (8 radial bolts)
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    ctx.save();
    ctx.rotate(a);
    // Recessed piston slot
    ctx.fillStyle = '#1E2530';
    drawRoundedRect(ctx, r * 0.62, -r * 0.065, r * 0.34, r * 0.13, r * 0.03);
    ctx.fill();
    // Brushed steel locking bolt
    const boltExtend = lerp(r * 0.74, r * 0.62, openAmt);
    const boltGrad = ctx.createLinearGradient(0, -r * 0.05, 0, r * 0.05);
    boltGrad.addColorStop(0, '#F1F5F9');
    boltGrad.addColorStop(0.5, '#94A3B8');
    boltGrad.addColorStop(1, '#475569');
    ctx.fillStyle = boltGrad;
    drawRoundedRect(ctx, boltExtend, -r * 0.05, r * 0.2, r * 0.1, r * 0.03);
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = ow * 0.48;
    ctx.stroke();
    ctx.restore();
  }

  // Deep recessed circular gear well
  ctx.fillStyle = '#252E3C';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow * 0.65;
  ctx.stroke();

  // Heavy spinning brass vault wheel with 6 contoured spokes & outer rim
  ctx.save();
  ctx.rotate(timeSec * 1.45 + openAmt * Math.PI * 2);

  // Subtle cast shadow beneath wheel
  ctx.strokeStyle = 'rgba(10, 14, 24, 0.38)';
  ctx.lineWidth = Math.max(4, r * 0.11);
  ctx.beginPath();
  ctx.arc(r * 0.03, r * 0.04, r * 0.45, 0, Math.PI * 2);
  ctx.stroke();

  // 6 brass spokes with dark outline casing
  for (let i = 0; i < 6; i += 1) {
    const a = (i * Math.PI) / 3;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = Math.max(5, r * 0.14);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * r * 0.48, Math.sin(a) * r * 0.48);
    ctx.stroke();

    ctx.strokeStyle = '#F5C44E';
    ctx.lineWidth = Math.max(3, r * 0.085);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * r * 0.46, Math.sin(a) * r * 0.46);
    ctx.stroke();
  }

  // Wheel outer brass ring
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = Math.max(6, r * 0.15);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.46, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#FDE047';
  ctx.lineWidth = Math.max(3.5, r * 0.085);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.46, 0, Math.PI * 2);
  ctx.stroke();

  // Center lock status hub with glossy indicator lens
  const hubGrad = ctx.createRadialGradient(-r * 0.05, -r * 0.05, r * 0.02, 0, 0, r * 0.22);
  if (openAmt > 0.45) {
    hubGrad.addColorStop(0, '#86EFAC');
    hubGrad.addColorStop(0.6, '#22C55E');
    hubGrad.addColorStop(1, '#14532D');
  } else {
    hubGrad.addColorStop(0, '#FCA5A5');
    hubGrad.addColorStop(0.6, '#EC2926');
    hubGrad.addColorStop(1, '#7F1D1D');
  }
  ctx.fillStyle = hubGrad;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.21, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow * 0.72;
  ctx.stroke();

  // Tiny center lens specular dot
  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.beginPath();
  ctx.arc(-r * 0.06, -r * 0.06, r * 0.055, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawWoodenCrate(ctx: Canvas2DLike, s: number, ow: number, label: string): void {
  const half = s * 0.5;
  const frameW = s * 0.135;

  // Recessed inner pine plank panel
  const innerGrad = ctx.createLinearGradient(-half, -half, half, half);
  innerGrad.addColorStop(0, '#D49449');
  innerGrad.addColorStop(0.55, '#BD7B34');
  innerGrad.addColorStop(1, '#9A5E22');
  drawRoundedRect(ctx, -half, -half, s, s, s * 0.05);
  ctx.fillStyle = innerGrad;
  ctx.fill();

  // Horizontal inner wood plank seams + subtle wood grain streaks
  ctx.strokeStyle = 'rgba(74, 38, 12, 0.55)';
  ctx.lineWidth = Math.max(1.2, ow * 0.45);
  ctx.beginPath();
  for (let i = 1; i <= 3; i += 1) {
    const py = -half + frameW + ((s - frameW * 2) * i) / 4;
    ctx.moveTo(-half + frameW, py);
    ctx.lineTo(half - frameW, py);
  }
  ctx.stroke();

  // Recessed diagonal cross-brace plank with drop shadow
  ctx.save();
  ctx.beginPath();
  ctx.rect(-half + frameW, -half + frameW, s - frameW * 2, s - frameW * 2);
  ctx.clip();

  ctx.strokeStyle = 'rgba(54, 26, 8, 0.35)';
  ctx.lineWidth = Math.max(4, s * 0.14);
  ctx.beginPath();
  ctx.moveTo(-half + frameW + s * 0.02, -half + frameW + s * 0.04);
  ctx.lineTo(half - frameW + s * 0.02, half - frameW + s * 0.04);
  ctx.stroke();

  ctx.strokeStyle = '#D99B52';
  ctx.lineWidth = Math.max(3.5, s * 0.125);
  ctx.beginPath();
  ctx.moveTo(-half + frameW, -half + frameW);
  ctx.lineTo(half - frameW, half - frameW);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(74, 38, 12, 0.72)';
  ctx.lineWidth = Math.max(1.2, ow * 0.42);
  ctx.beginPath();
  ctx.moveTo(-half + frameW, -half + frameW - s * 0.062);
  ctx.lineTo(half - frameW, half - frameW - s * 0.062);
  ctx.moveTo(-half + frameW, -half + frameW + s * 0.062);
  ctx.lineTo(half - frameW, half - frameW + s * 0.062);
  ctx.stroke();
  ctx.restore();

  // 3D Mitered Outer Frame Slats (sunlit top/left bevel vs shaded bottom/right)
  ctx.fillStyle = '#E8B36B'; // Top sunlit frame
  ctx.beginPath();
  ctx.moveTo(-half, -half);
  ctx.lineTo(half, -half);
  ctx.lineTo(half - frameW, -half + frameW);
  ctx.lineTo(-half + frameW, -half + frameW);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#DF9F53'; // Left lit frame
  ctx.beginPath();
  ctx.moveTo(-half, -half);
  ctx.lineTo(-half + frameW, -half + frameW);
  ctx.lineTo(-half + frameW, half - frameW);
  ctx.lineTo(-half, half);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#B87430'; // Right shaded frame
  ctx.beginPath();
  ctx.moveTo(half, -half);
  ctx.lineTo(half, half);
  ctx.lineTo(half - frameW, half - frameW);
  ctx.lineTo(half - frameW, -half + frameW);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#9E5E22'; // Bottom shaded frame
  ctx.beginPath();
  ctx.moveTo(-half, half);
  ctx.lineTo(-half + frameW, half - frameW);
  ctx.lineTo(half - frameW, half - frameW);
  ctx.lineTo(half, half);
  ctx.closePath();
  ctx.fill();

  // Inner frame bevel shadow & miter joint lines
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow * 0.65;
  ctx.strokeRect(-half + frameW, -half + frameW, s - frameW * 2, s - frameW * 2);

  ctx.strokeStyle = 'rgba(54, 28, 10, 0.55)';
  ctx.lineWidth = Math.max(1.2, ow * 0.4);
  ctx.beginPath();
  ctx.moveTo(-half, -half);
  ctx.lineTo(-half + frameW, -half + frameW);
  ctx.moveTo(half, -half);
  ctx.lineTo(half - frameW, -half + frameW);
  ctx.moveTo(-half, half);
  ctx.lineTo(-half + frameW, half - frameW);
  ctx.moveTo(half, half);
  ctx.lineTo(half - frameW, half - frameW);
  ctx.stroke();

  // 8 iron corner nail rivets
  const nailOff = half - frameW * 0.5;
  const nailR = Math.max(1.5, s * 0.022);
  ctx.fillStyle = '#334155';
  const nailPts: Array<[number, number]> = [
    [-nailOff, -nailOff + frameW * 0.32],
    [-nailOff + frameW * 0.32, -nailOff],
    [nailOff, -nailOff + frameW * 0.32],
    [nailOff - frameW * 0.32, -nailOff],
    [-nailOff, nailOff - frameW * 0.32],
    [-nailOff + frameW * 0.32, nailOff],
    [nailOff, nailOff - frameW * 0.32],
    [nailOff - frameW * 0.32, nailOff],
  ];
  ctx.beginPath();
  for (const [nx, ny] of nailPts) {
    ctx.moveTo(nx + nailR, ny);
    ctx.arc(nx, ny, nailR, 0, Math.PI * 2);
  }
  ctx.fill();

  // Crisp outer cartoon contour
  drawRoundedRect(ctx, -half, -half, s, s, s * 0.05);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  ctx.stroke();

  // Crisp slightly angled red rubber-stamped shipping stencil
  ctx.save();
  ctx.translate(0, s * 0.18);
  ctx.rotate(-0.045);
  const stampW = s * 0.72;
  const stampH = s * 0.24;
  drawRoundedRect(ctx, -stampW * 0.5, -stampH * 0.5, stampW, stampH, s * 0.03);
  ctx.fillStyle = 'rgba(255, 248, 225, 0.86)';
  ctx.fill();
  ctx.strokeStyle = '#DC2626';
  ctx.lineWidth = Math.max(1.5, s * 0.024);
  ctx.stroke();

  drawOutlinedText(ctx, label, 0, s * 0.008, {
    font: buildCanvasFont('hud', Math.max(9, s * 0.125), 800),
    fillStyle: '#DC2626',
    strokeStyle: '#FFF7E0',
    lineWidth: Math.max(1.5, s * 0.02),
    maxWidth: stampW * 0.86,
  });
  ctx.restore();
}

function drawParachute(ctx: Canvas2DLike, s: number, ow: number, timeSec: number): void {
  const r = s * 0.5;
  const sway = Math.sin(timeSec * 3.5) * 0.08;
  ctx.rotate(sway);

  // Suspension cords
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = Math.max(1.8, ow * 0.45);
  for (const fx of [-0.85, -0.35, 0.35, 0.85]) {
    ctx.beginPath();
    ctx.moveTo(fx * r, 0);
    ctx.lineTo(fx * r * 0.18, r * 0.95);
    ctx.stroke();
  }

  // Striped red/white canopy
  const stripes = 5;
  for (let i = 0; i < stripes; i += 1) {
    const a0 = Math.PI + (i / stripes) * Math.PI;
    const a1 = Math.PI + ((i + 1) / stripes) * Math.PI;
    ctx.fillStyle = i % 2 === 0 ? '#EF4444' : '#F8FAFC';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r, a0, a1);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = ow * 0.7;
    ctx.stroke();
  }
}

function drawEarthGlobe(ctx: Canvas2DLike, s: number, ow: number, timeSec: number): void {
  const r = s * 0.5;

  // Soft outer atmospheric cyan aura (gradient — zero blur stalls)
  const aura = ctx.createRadialGradient(0, 0, r * 0.84, 0, 0, r * 1.24);
  aura.addColorStop(0, 'rgba(56, 189, 248, 0.52)');
  aura.addColorStop(0.6, 'rgba(56, 189, 248, 0.16)');
  aura.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.24, 0, Math.PI * 2);
  ctx.fill();

  // Deep multi-stop oceanic sphere
  const ocean = ctx.createRadialGradient(-r * 0.34, -r * 0.32, r * 0.08, 0, 0, r);
  ocean.addColorStop(0, '#60D5FF');
  ocean.addColorStop(0.42, '#0EA5E9');
  ocean.addColorStop(0.78, '#0369A1');
  ocean.addColorStop(1, '#082F49');
  ctx.fillStyle = ocean;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  // Clip organic continents, polar ice caps, swirling clouds & flight arcs inside globe
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.985, 0, Math.PI * 2);
  ctx.clip();

  const shift = ((timeSec * 12) % (r * 2.4)) - r * 1.2;

  // Stylized multi-point organic landmass polygons (Americas, Eurasia-Africa, Island chains)
  const continents: Array<Array<[number, number]>> = [
    // Western landmass (North -> Central -> South)
    [
      [-0.78, -0.52],
      [-0.42, -0.62],
      [-0.22, -0.34],
      [-0.36, -0.06],
      [-0.18, 0.12],
      [-0.26, 0.54],
      [-0.46, 0.62],
      [-0.56, 0.24],
      [-0.68, -0.02],
      [-0.84, -0.24],
    ],
    // Eastern landmass (Eurasia + Africa silhouette)
    [
      [0.06, -0.58],
      [0.58, -0.64],
      [0.86, -0.36],
      [0.72, -0.02],
      [0.44, 0.04],
      [0.54, 0.38],
      [0.32, 0.58],
      [0.14, 0.3],
      [0.18, 0.02],
      [-0.02, -0.22],
    ],
    // Southern island continent
    [
      [0.64, 0.28],
      [0.92, 0.24],
      [0.96, 0.52],
      [0.72, 0.56],
    ],
  ];

  const landGrad = ctx.createLinearGradient(-r, -r, r, r);
  landGrad.addColorStop(0, '#6EE787');
  landGrad.addColorStop(0.55, '#34B865');
  landGrad.addColorStop(1, '#1E7E45');

  ctx.fillStyle = landGrad;
  ctx.strokeStyle = '#14532D';
  ctx.lineWidth = Math.max(1.2, ow * 0.42);
  ctx.lineJoin = 'round';

  for (const wrapOff of [-r * 2.4, 0, r * 2.4]) {
    const dx = shift * 0.28 + wrapOff;
    for (const poly of continents) {
      ctx.beginPath();
      for (let i = 0; i < poly.length; i += 1) {
        const px = poly[i]![0] * r + dx;
        const py = poly[i]![1] * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // Arctic & Antarctic polar ice caps
  ctx.fillStyle = 'rgba(240, 249, 255, 0.9)';
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.94, r * 0.65, r * 0.2, 0, 0, Math.PI * 2);
  ctx.ellipse(0, r * 0.96, r * 0.72, r * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wispy swirling white atmospheric cloud bands
  ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
  for (let c = 0; c < 3; c += 1) {
    const cy = r * (-0.42 + c * 0.42);
    const cx = ((shift * (0.45 + c * 0.15) + c * r * 0.7) % (r * 2.2)) - r * 1.1;
    drawRoundedRect(ctx, cx - r * 0.42, cy - r * 0.06, r * 0.84, r * 0.12, r * 0.06);
    ctx.fill();
  }

  // World-tour dashed red trajectory arcs with destination marker pins
  ctx.strokeStyle = '#FF3B5C';
  ctx.lineWidth = Math.max(2, r * 0.044);
  ctx.setLineDash([r * 0.08, r * 0.055]);
  ctx.beginPath();
  ctx.moveTo(-r * 0.46, -r * 0.22);
  ctx.quadraticCurveTo(0, -r * 0.66, r * 0.42, -r * 0.12);
  ctx.moveTo(r * 0.42, -r * 0.12);
  ctx.quadraticCurveTo(r * 0.18, r * 0.28, -r * 0.22, r * 0.42);
  ctx.stroke();
  ctx.setLineDash([]);

  for (const [px, py] of [
    [-0.46, -0.22],
    [0.42, -0.12],
    [-0.22, 0.42],
  ] as const) {
    ctx.fillStyle = '#FEF08A';
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = Math.max(1.5, r * 0.035);
    ctx.beginPath();
    ctx.arc(px * r, py * r, r * 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Spherical limb shading + curved glass specular highlight
  const shade = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.45, 0, 0, r);
  shade.addColorStop(0, 'rgba(255, 255, 255, 0)');
  shade.addColorStop(0.78, 'rgba(6, 20, 42, 0.12)');
  shade.addColorStop(1, 'rgba(4, 14, 34, 0.48)');
  ctx.fillStyle = shade;
  ctx.fillRect(-r, -r, r * 2, r * 2);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.beginPath();
  ctx.ellipse(-r * 0.34, -r * 0.36, r * 0.26, r * 0.14, -0.65, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Outer bold cartoon outline
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
}

function drawKnife(ctx: Canvas2DLike, s: number, ow: number): void {
  const half = s * 0.5;
  // Handle
  ctx.fillStyle = '#334155';
  drawRoundedRect(ctx, -half, -s * 0.09, s * 0.34, s * 0.18, s * 0.05);
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  ctx.stroke();
  // Blade
  const bladeGrad = ctx.createLinearGradient(-half + s * 0.32, -s * 0.14, half, s * 0.14);
  bladeGrad.addColorStop(0, '#F8FAFC');
  bladeGrad.addColorStop(1, '#94A3B8');
  ctx.fillStyle = bladeGrad;
  ctx.beginPath();
  ctx.moveTo(-half + s * 0.32, -s * 0.12);
  ctx.lineTo(half * 0.92, -s * 0.12);
  ctx.quadraticCurveTo(half, 0, half * 0.58, s * 0.14);
  ctx.lineTo(-half + s * 0.32, s * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawHammer(ctx: Canvas2DLike, s: number, ow: number): void {
  // Handle
  ctx.fillStyle = '#B45309';
  drawRoundedRect(ctx, -s * 0.07, -s * 0.15, s * 0.14, s * 0.65, s * 0.05);
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  ctx.stroke();
  // Heavy head
  ctx.fillStyle = '#64748B';
  drawRoundedRect(ctx, -s * 0.42, -s * 0.48, s * 0.84, s * 0.38, s * 0.08);
  ctx.fill();
  ctx.stroke();
  // Accent stripe
  ctx.fillStyle = '#EC2926';
  ctx.fillRect(-s * 0.08, -s * 0.46, s * 0.16, s * 0.34);
}

function drawBearTrap(ctx: Canvas2DLike, s: number, ow: number, snapped: number): void {
  const half = s * 0.5;
  ctx.fillStyle = '#475569';
  drawRoundedRect(ctx, -half, s * 0.06, s, s * 0.2, s * 0.06);
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  ctx.stroke();

  // Pressure plate
  ctx.fillStyle = '#EC2926';
  ctx.beginPath();
  ctx.arc(0, s * 0.12, s * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Jagged teeth jaws
  const tilt = lerp(0.15, 0.72, clamp(snapped, 0, 1));
  for (const side of [-1, 1] as const) {
    ctx.save();
    ctx.translate(side * s * 0.36, s * 0.06);
    ctx.rotate(-side * tilt);
    ctx.fillStyle = '#CBD5E1';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-side * s * 0.22, -s * 0.28);
    ctx.lineTo(-side * s * 0.08, -s * 0.18);
    ctx.lineTo(-side * s * 0.18, -s * 0.02);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawBomb(ctx: Canvas2DLike, s: number, ow: number, timeSec: number): void {
  const r = s * 0.4;
  // Cap
  ctx.fillStyle = '#475569';
  drawRoundedRect(ctx, -r * 0.3, -r * 1.15, r * 0.6, r * 0.3, r * 0.08);
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  ctx.stroke();

  // Sphere
  const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.25, r * 0.1, 0, r * 0.08, r);
  grad.addColorStop(0, '#4B5563');
  grad.addColorStop(0.55, '#1F2937');
  grad.addColorStop(1, '#090B10');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, r * 0.08, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Fuse & glowing spark
  ctx.strokeStyle = '#D97706';
  ctx.lineWidth = Math.max(2.5, ow * 0.75);
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.15);
  ctx.quadraticCurveTo(r * 0.35, -r * 1.55, r * 0.62, -r * 1.25);
  ctx.stroke();

  const sparkR = r * (0.22 + 0.08 * Math.sin(timeSec * 28));
  ctx.save();
  ctx.shadowColor = '#FF9E00';
  ctx.shadowBlur = r * 0.5;
  ctx.fillStyle = '#FFE66D';
  ctx.beginPath();
  ctx.arc(r * 0.62, -r * 1.25, sparkR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMissile(ctx: Canvas2DLike, s: number, ow: number, timeSec: number): void {
  const half = s * 0.5;
  // Exhaust flame
  const flameLen = s * (0.28 + 0.1 * Math.sin(timeSec * 36));
  ctx.fillStyle = '#FF7B00';
  ctx.beginPath();
  ctx.moveTo(-half * 0.78, -s * 0.12);
  ctx.lineTo(-half * 0.78 - flameLen, 0);
  ctx.lineTo(-half * 0.78, s * 0.12);
  ctx.closePath();
  ctx.fill();

  // Fins
  ctx.fillStyle = '#EC2926';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  for (const side of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(-half * 0.75, side * s * 0.12);
    ctx.lineTo(-half * 0.92, side * s * 0.34);
    ctx.lineTo(-half * 0.35, side * s * 0.14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Body
  ctx.fillStyle = '#E2E8F0';
  ctx.beginPath();
  ctx.moveTo(-half * 0.78, -s * 0.16);
  ctx.lineTo(half * 0.45, -s * 0.16);
  ctx.quadraticCurveTo(half, 0, half * 0.45, s * 0.16);
  ctx.lineTo(-half * 0.78, s * 0.16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Red nose cone
  ctx.fillStyle = '#EC2926';
  ctx.beginPath();
  ctx.moveTo(half * 0.42, -s * 0.16);
  ctx.quadraticCurveTo(half, 0, half * 0.42, s * 0.16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawLaserBeam(ctx: Canvas2DLike, s: number, ow: number, timeSec: number): void {
  const pulse = 0.88 + 0.18 * Math.sin(timeSec * 30);
  const beamW = s * 1.4;
  const beamH = s * 0.22 * pulse;
  ctx.save();
  ctx.shadowColor = '#FF004C';
  ctx.shadowBlur = s * 0.38;
  ctx.fillStyle = hexToRgba('#FF004C', 0.85);
  drawRoundedRect(ctx, -beamW / 2, -beamH / 2, beamW, beamH, beamH / 2);
  ctx.fill();
  ctx.fillStyle = '#FFF0F5';
  drawRoundedRect(ctx, -beamW / 2, -beamH * 0.26, beamW, beamH * 0.52, beamH * 0.26);
  ctx.fill();
  ctx.restore();

  // Emitter muzzle on left
  ctx.fillStyle = '#334155';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  drawRoundedRect(ctx, -beamW / 2 - s * 0.16, -s * 0.2, s * 0.26, s * 0.4, s * 0.06);
  ctx.fill();
  ctx.stroke();
}

function drawMiniSun(ctx: Canvas2DLike, s: number, ow: number, timeSec: number): void {
  const r = s * 0.44;
  ctx.save();
  ctx.shadowColor = '#FF7B00';
  ctx.shadowBlur = r * 0.75;
  // Rotating corona spikes
  ctx.save();
  ctx.rotate(timeSec * 1.2);
  ctx.fillStyle = '#FF9E00';
  ctx.beginPath();
  const spikes = 12;
  for (let i = 0; i < spikes * 2; i += 1) {
    const a = (i * Math.PI) / spikes;
    const rad = i % 2 === 0 ? r * 1.26 : r * 0.92;
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const grad = ctx.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.1, 0, 0, r);
  grad.addColorStop(0, '#FFF9C4');
  grad.addColorStop(0.55, '#FFD166');
  grad.addColorStop(1, '#FF5400');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  ctx.stroke();
  ctx.restore();
}

function drawBirthdayCake(ctx: Canvas2DLike, s: number, ow: number, timeSec: number): void {
  // Glossy footed porcelain cake stand
  ctx.fillStyle = '#E2E8F0';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow * 0.85;
  ctx.beginPath();
  ctx.moveTo(-s * 0.16, s * 0.42);
  ctx.lineTo(s * 0.16, s * 0.42);
  ctx.lineTo(s * 0.26, s * 0.54);
  ctx.lineTo(-s * 0.26, s * 0.54);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  ctx.ellipse(0, s * 0.41, s * 0.5, s * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Helper for a shaded cylindrical sponge tier + scalloped dripping pink icing
  const drawTier = (tw: number, th: number, topY: number, icingColor: string): void => {
    const spongeGrad = ctx.createLinearGradient(-tw * 0.5, topY, tw * 0.5, topY);
    spongeGrad.addColorStop(0, '#FEF3C7');
    spongeGrad.addColorStop(0.35, '#FDE68A');
    spongeGrad.addColorStop(0.82, '#F5C451');
    spongeGrad.addColorStop(1, '#D99B2B');
    drawRoundedRect(ctx, -tw * 0.5, topY, tw, th, s * 0.05);
    ctx.fillStyle = spongeGrad;
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = ow * 0.9;
    ctx.stroke();

    // Jam filling stripe mid-tier
    ctx.fillStyle = '#F472B6';
    ctx.fillRect(-tw * 0.48, topY + th * 0.56, tw * 0.96, th * 0.12);

    // Scalloped dripping strawberry icing cap
    const drips = 5;
    const step = tw / drips;
    ctx.fillStyle = icingColor;
    ctx.beginPath();
    ctx.moveTo(-tw * 0.52, topY + th * 0.26);
    ctx.lineTo(-tw * 0.52, topY - s * 0.02);
    ctx.quadraticCurveTo(0, topY - s * 0.08, tw * 0.52, topY - s * 0.02);
    ctx.lineTo(tw * 0.52, topY + th * 0.26);
    for (let i = drips - 1; i >= 0; i -= 1) {
      const dxR = -tw * 0.5 + (i + 1) * step;
      const dxL = -tw * 0.5 + i * step;
      const dripDepth = topY + th * (i % 2 === 0 ? 0.48 : 0.36);
      ctx.quadraticCurveTo((dxL + dxR) * 0.5, dripDepth, dxL, topY + th * 0.24);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = ow * 0.72;
    ctx.stroke();

    // Piped white cream pearl trim along tier base
    const pearls = 6;
    const pr = Math.max(2, s * 0.036);
    ctx.fillStyle = '#FFFDF8';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = ow * 0.42;
    for (let i = 0; i < pearls; i += 1) {
      const px = -tw * 0.42 + (i / (pearls - 1)) * tw * 0.84;
      ctx.beginPath();
      ctx.arc(px, topY + th - pr * 0.4, pr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  };

  // Bottom Tier + Upper Tier
  drawTier(s * 0.86, s * 0.34, s * 0.08, '#FF6B9D');
  drawTier(s * 0.58, s * 0.26, -s * 0.16, '#FF85B3');

  // 3 Diagonal-Striped Festive Candles + Glowing Halo Flames!
  const candleCols = ['#38BDF8', '#4ADE80', '#A855F7'];
  const candleXs = [-s * 0.17, 0, s * 0.17];
  for (let i = 0; i < candleXs.length; i += 1) {
    const cx = candleXs[i]!;
    const cw = s * 0.075;
    const ch = s * 0.24;
    const cy = -s * 0.4;

    drawRoundedRect(ctx, cx - cw * 0.5, cy, cw, ch, s * 0.02);
    ctx.fillStyle = candleCols[i]!;
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.fillRect(cx - cw * 0.45, cy + ch * 0.24, cw * 0.9, ch * 0.14);
    ctx.fillRect(cx - cw * 0.45, cy + ch * 0.6, cw * 0.9, ch * 0.14);
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = ow * 0.65;
    ctx.stroke();

    // Glowing halo + teardrop candle flame
    const flicker = Math.sin(timeSec * 18 + i * 2.1) * s * 0.016;
    const fy = cy - s * 0.08;
    const halo = ctx.createRadialGradient(cx + flicker, fy, 1, cx + flicker, fy, s * 0.14);
    halo.addColorStop(0, 'rgba(254, 240, 138, 0.75)');
    halo.addColorStop(0.55, 'rgba(251, 146, 60, 0.25)');
    halo.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx + flicker, fy, s * 0.14, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FF9F1C';
    ctx.beginPath();
    ctx.moveTo(cx, cy - s * 0.01);
    ctx.quadraticCurveTo(cx + s * 0.06, fy + s * 0.02, cx + flicker, fy - s * 0.08);
    ctx.quadraticCurveTo(cx - s * 0.06, fy + s * 0.02, cx, cy - s * 0.01);
    ctx.fill();

    ctx.fillStyle = '#FFFBEB';
    ctx.beginPath();
    ctx.ellipse(cx + flicker * 0.4, fy + s * 0.01, s * 0.024, s * 0.045, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHouse(ctx: Canvas2DLike, s: number, ow: number, damaged: number): void {
  const w = s * 0.78;
  const h = s * 0.5;
  const wallTop = -h * 0.12;
  const roofTop = -s * 0.52;
  const isDamaged = damaged > 0.5;

  // Brick chimney behind roof
  ctx.fillStyle = isDamaged ? '#6B2828' : '#A64D38';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow * 0.85;
  ctx.fillRect(-w * 0.34, roofTop + s * 0.03, w * 0.16, h * 0.45);
  ctx.strokeRect(-w * 0.34, roofTop + s * 0.03, w * 0.16, h * 0.45);

  // Main house wall with clapboard horizontal siding planks
  const wallGrad = ctx.createLinearGradient(0, wallTop, 0, wallTop + h);
  wallGrad.addColorStop(0, isDamaged ? '#CBD5E1' : '#FFF7E0');
  wallGrad.addColorStop(1, isDamaged ? '#94A3B8' : '#E7D1A7');
  drawRoundedRect(ctx, -w * 0.5, wallTop, w, h, s * 0.03);
  ctx.fillStyle = wallGrad;
  ctx.fill();

  ctx.strokeStyle = 'rgba(92, 62, 34, 0.25)';
  ctx.lineWidth = Math.max(1, ow * 0.35);
  ctx.beginPath();
  for (let i = 1; i <= 4; i += 1) {
    const py = wallTop + (i / 5) * h;
    ctx.moveTo(-w * 0.48, py);
    ctx.lineTo(w * 0.48, py);
  }
  ctx.stroke();

  // Stone foundation skirt + eaves drop shadow under roof
  ctx.fillStyle = '#8A94A6';
  ctx.fillRect(-w * 0.5, wallTop + h * 0.85, w, h * 0.15);
  ctx.fillStyle = 'rgba(28, 16, 12, 0.28)';
  ctx.fillRect(-w * 0.5, wallTop, w, h * 0.15);

  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  drawRoundedRect(ctx, -w * 0.5, wallTop, w, h, s * 0.03);
  ctx.stroke();

  // Shuttered multi-pane window (right side)
  const wx = w * 0.14;
  const wy = wallTop + h * 0.24;
  const ww = w * 0.24;
  const wh = w * 0.24;
  ctx.fillStyle = isDamaged ? '#475569' : '#4E7496';
  ctx.fillRect(wx - ww * 0.26, wy, ww * 0.22, wh);
  ctx.fillRect(wx + ww * 1.04, wy, ww * 0.22, wh);

  ctx.fillStyle = isDamaged ? '#64748B' : '#FEF08A';
  ctx.fillRect(wx, wy, ww, wh);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = Math.max(1.2, ow * 0.42);
  ctx.beginPath();
  ctx.moveTo(wx + ww * 0.5, wy);
  ctx.lineTo(wx + ww * 0.5, wy + wh);
  ctx.moveTo(wx, wy + wh * 0.5);
  ctx.lineTo(wx + ww, wy + wh * 0.5);
  ctx.stroke();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow * 0.65;
  ctx.strokeRect(wx, wy, ww, wh);

  // Arched Paneled Front Door + Brass Handle (left-center)
  const dw = w * 0.25;
  const dh = h * 0.58;
  const dx = -w * 0.32;
  const dy = wallTop + h - dh;
  drawRoundedRect(ctx, dx, dy, dw, dh, [dw * 0.45, dw * 0.45, 0, 0]);
  ctx.fillStyle = isDamaged ? '#52525B' : '#3E9B63';
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow * 0.78;
  ctx.stroke();
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.arc(dx + dw * 0.74, dy + dh * 0.58, Math.max(1.8, s * 0.025), 0, Math.PI * 2);
  ctx.fill();

  // Multi-row Shingled Gabled Roof + Crisp Fascia Trim
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-w * 0.64, wallTop + s * 0.03);
  ctx.lineTo(0, roofTop);
  ctx.lineTo(w * 0.64, wallTop + s * 0.03);
  ctx.closePath();
  ctx.fillStyle = isDamaged ? '#991B1B' : '#D25E41';
  ctx.fill();

  // Clipped shingle rows
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(62, 22, 14, 0.38)';
  ctx.lineWidth = Math.max(1.2, ow * 0.42);
  const rows = 4;
  for (let r = 1; r <= rows; r += 1) {
    const ry = lerp(roofTop, wallTop + s * 0.03, r / rows);
    ctx.beginPath();
    ctx.moveTo(-w * 0.64, ry);
    ctx.lineTo(w * 0.64, ry);
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  ctx.stroke();
  ctx.restore();

  // Optional comic damage cracks when damaged > 0.5
  if (isDamaged) {
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = Math.max(1.8, ow * 0.65);
    ctx.beginPath();
    ctx.moveTo(-w * 0.04, wallTop + h * 0.14);
    ctx.lineTo(w * 0.06, wallTop + h * 0.36);
    ctx.lineTo(-w * 0.02, wallTop + h * 0.56);
    ctx.lineTo(w * 0.08, wallTop + h * 0.74);
    ctx.stroke();
  }
}

function drawPrisonBars(ctx: Canvas2DLike, s: number, ow: number): void {
  const half = s * 0.5;
  ctx.fillStyle = '#64748B';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow * 0.8;
  // Top & bottom rails
  drawRoundedRect(ctx, -half, -half, s, s * 0.12, s * 0.04);
  ctx.fill();
  ctx.stroke();
  drawRoundedRect(ctx, -half, half - s * 0.12, s, s * 0.12, s * 0.04);
  ctx.fill();
  ctx.stroke();
  // Vertical bars
  const count = 5;
  for (let i = 0; i < count; i += 1) {
    const bx = -half + s * 0.12 + (i / (count - 1)) * (s * 0.76);
    drawRoundedRect(ctx, bx - s * 0.04, -half + s * 0.08, s * 0.08, s * 0.84, s * 0.02);
    ctx.fill();
    ctx.stroke();
  }
}

export function drawHeart(
  ctx: Canvas2DLike,
  s: number,
  ow: number,
  fillColor: string,
  cracked = false,
): void {
  const r = s * 0.48;
  ctx.save();
  ctx.fillStyle = fillColor;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  ctx.beginPath();
  ctx.moveTo(0, r * 0.82);
  ctx.bezierCurveTo(-r * 1.15, r * 0.15, -r * 1.05, -r * 0.88, 0, -r * 0.34);
  ctx.bezierCurveTo(r * 1.05, -r * 0.88, r * 1.15, r * 0.15, 0, r * 0.82);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (cracked) {
    ctx.strokeStyle = '#0B0C10';
    ctx.lineWidth = Math.max(2, ow * 0.8);
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.32);
    ctx.lineTo(-r * 0.14, 0);
    ctx.lineTo(r * 0.12, r * 0.25);
    ctx.lineTo(-r * 0.05, r * 0.7);
    ctx.stroke();
  } else {
    ctx.fillStyle = hexToRgba('#FFFFFF', 0.4);
    ctx.beginPath();
    ctx.ellipse(-r * 0.34, -r * 0.28, r * 0.16, r * 0.1, -0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPadlock(ctx: Canvas2DLike, s: number, ow: number, unlocked: boolean): void {
  const w = s * 0.68;
  const h = s * 0.52;
  // Shackle
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = Math.max(3, s * 0.11);
  ctx.beginPath();
  const shackleShift = unlocked ? -s * 0.14 : 0;
  ctx.arc(0, -h * 0.2 + shackleShift, w * 0.3, Math.PI, unlocked ? -0.15 : 0);
  ctx.stroke();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow * 0.5;
  ctx.stroke();

  // Body
  ctx.fillStyle = unlocked ? '#22C55E' : '#F59E0B';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  drawRoundedRect(ctx, -w / 2, -h * 0.2, w, h, s * 0.1);
  ctx.fill();
  ctx.stroke();

  // Keyhole
  ctx.fillStyle = OUTLINE;
  ctx.beginPath();
  ctx.arc(0, h * 0.22, s * 0.08, 0, Math.PI * 2);
  ctx.fill();
}

function drawAlarmLight(ctx: Canvas2DLike, s: number, ow: number, timeSec: number): void {
  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 14);
  ctx.save();
  ctx.shadowColor = '#EC2926';
  ctx.shadowBlur = s * (0.25 + 0.45 * pulse);
  ctx.fillStyle = pulse > 0.5 ? '#FF3B5C' : '#991B1B';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.32, Math.PI, 0);
  ctx.lineTo(s * 0.32, s * 0.22);
  ctx.lineTo(-s * 0.32, s * 0.22);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Base
  ctx.fillStyle = '#334155';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  drawRoundedRect(ctx, -s * 0.42, s * 0.2, s * 0.84, s * 0.18, s * 0.05);
  ctx.fill();
  ctx.stroke();
}

function drawSecurityCamera(ctx: Canvas2DLike, s: number, ow: number, timeSec: number): void {
  const sweep = Math.sin(timeSec * 2.2) * 0.3;
  ctx.save();
  ctx.rotate(sweep);
  // Spotlight cone
  ctx.fillStyle = hexToRgba('#EC2926', 0.18);
  ctx.beginPath();
  ctx.moveTo(s * 0.3, 0);
  ctx.lineTo(s * 1.8, -s * 0.55);
  ctx.lineTo(s * 1.8, s * 0.55);
  ctx.closePath();
  ctx.fill();

  // Camera body
  ctx.fillStyle = '#E2E8F0';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  drawRoundedRect(ctx, -s * 0.38, -s * 0.2, s * 0.7, s * 0.4, s * 0.08);
  ctx.fill();
  ctx.stroke();
  // Red lens
  ctx.fillStyle = '#EC2926';
  ctx.beginPath();
  ctx.arc(s * 0.22, 0, s * 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawEmoteBubble(
  ctx: Canvas2DLike,
  icon: EmoteIcon,
  x: number,
  y: number,
  size: number,
  timeSec = 0,
): void {
  if (size <= 2) {
    return;
  }
  const bob = Math.sin(timeSec * 6) * size * 0.05;
  const r = size * 0.52;
  const ow = Math.max(2, size * 0.065);

  ctx.save();
  ctx.translate(x, y + bob);

  // Speech bubble pill + tail
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-r * 0.22, r * 0.88);
  ctx.lineTo(0, r * 1.24);
  ctx.lineTo(r * 0.22, r * 0.88);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Icon glyph inside
  const glyphSize = size * 0.54;
  switch (icon) {
    case 'heart':
      drawHeart(ctx, glyphSize, ow * 0.65, '#FF3B5C', false);
      break;
    case 'broken_heart':
      drawHeart(ctx, glyphSize, ow * 0.65, '#FF3B5C', true);
      break;
    case 'star_donut':
      drawStarDonut(ctx, glyphSize, ow * 0.6);
      break;
    case 'sweat':
      ctx.fillStyle = DEFAULT_DESIGN_TOKENS.palette.sweatCyan;
      ctx.beginPath();
      ctx.moveTo(0, -glyphSize * 0.42);
      ctx.quadraticCurveTo(glyphSize * 0.35, glyphSize * 0.1, 0, glyphSize * 0.42);
      ctx.quadraticCurveTo(-glyphSize * 0.35, glyphSize * 0.1, 0, -glyphSize * 0.42);
      ctx.fill();
      ctx.stroke();
      break;
    default: {
      const symbolMap: Record<string, { text: string; color: string }> = {
        exclamation: { text: '!', color: '#EC2926' },
        question: { text: '?', color: '#2563EB' },
        anger: { text: '#', color: '#EC2926' },
        music: { text: '♪', color: '#9333EA' },
        skull: { text: '✕', color: '#0B0C10' },
        money: { text: '$', color: '#16A34A' },
        zzz: { text: 'Zzz', color: '#3B82F6' },
        idea: { text: '★', color: '#F59E0B' },
      };
      const spec = symbolMap[icon] ?? { text: '!', color: '#EC2926' };
      drawOutlinedText(ctx, spec.text, 0, 1, {
        font: buildCanvasFont('display', Math.max(12, glyphSize * 0.72), 800),
        fillStyle: spec.color,
        strokeStyle: OUTLINE,
        lineWidth: Math.max(1.5, ow * 0.45),
      });
      break;
    }
  }

  ctx.restore();
}
