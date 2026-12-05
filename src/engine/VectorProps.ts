import { DEFAULT_DESIGN_TOKENS } from './designTokens';
import { buildCanvasFont, DISPLAY_FONT_FAMILY, HUD_FONT_FAMILY } from './fonts';
import type { Canvas2DLike, EmoteIcon, ExpressionState, PropId, SceneryTheme } from './types';
import { clamp, drawOutlinedText, drawRoundedRect, fitTextSize, hexToRgba, lerp } from './utils/draw';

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
    case 'watering_can':
      drawWateringCan(ctx, size, ow, timeSec, state);
      break;
    case 'sprout_pot':
      drawSproutPot(ctx, size, ow, timeSec, state);
      break;
    case 'flashlight':
      drawFlashlight(ctx, size, ow, state);
      break;
    case 'chainsaw':
      drawChainsaw(ctx, size, ow, timeSec);
      break;
    case 'remote_control':
      drawRemoteControl(ctx, size, ow, timeSec, state);
      break;
    case 'popcorn_bucket':
      drawPopcornBucket(ctx, size, ow);
      break;
    case 'chili_pepper':
      drawChiliPepper(ctx, size, ow, timeSec, state);
      break;
    case 'cactus_pot':
      drawCactusPot(ctx, size, ow);
      break;
    case 'giant_fan':
      drawGiantFan(ctx, size, ow, timeSec, state);
      break;
    case 'boulder':
      drawBoulder(ctx, size, ow);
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

function drawWateringCan(
  ctx: Canvas2DLike,
  s: number,
  ow: number,
  timeSec: number,
  pourState: number,
): void {
  const bw = s * 0.48;
  const bh = s * 0.44;
  const bodyX = -s * 0.14;
  const bodyY = -s * 0.04;

  // Curved top & rear handle
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = Math.max(3, s * 0.09);
  ctx.beginPath();
  ctx.arc(bodyX - bw * 0.06, bodyY - bh * 0.12, bw * 0.62, Math.PI * 0.88, Math.PI * 1.98);
  ctx.stroke();
  ctx.strokeStyle = '#7DD3FC';
  ctx.lineWidth = Math.max(1.8, s * 0.045);
  ctx.beginPath();
  ctx.arc(bodyX - bw * 0.06, bodyY - bh * 0.12, bw * 0.62, Math.PI * 0.88, Math.PI * 1.98);
  ctx.stroke();

  // Tapered angled spout + brass sprinkler rose
  ctx.fillStyle = '#0EA5E9';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow * 0.85;
  ctx.beginPath();
  ctx.moveTo(bodyX + bw * 0.42, bodyY + bh * 0.28);
  ctx.lineTo(s * 0.42, -s * 0.2);
  ctx.lineTo(s * 0.36, -s * 0.28);
  ctx.lineTo(bodyX + bw * 0.36, bodyY + bh * 0.02);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Brass rose head
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.ellipse(s * 0.42, -s * 0.24, s * 0.075, s * 0.12, -0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Watering can body
  const bodyGrad = ctx.createLinearGradient(bodyX - bw * 0.5, bodyY, bodyX + bw * 0.5, bodyY);
  bodyGrad.addColorStop(0, '#BAE6FD');
  bodyGrad.addColorStop(0.45, '#38BDF8');
  bodyGrad.addColorStop(1, '#0284C7');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(bodyX - bw * 0.5, bodyY + bh * 0.5);
  ctx.lineTo(bodyX - bw * 0.42, bodyY - bh * 0.5);
  ctx.lineTo(bodyX + bw * 0.42, bodyY - bh * 0.5);
  ctx.lineTo(bodyX + bw * 0.5, bodyY + bh * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  ctx.stroke();

  // Top half-hood collar
  ctx.fillStyle = '#0369A1';
  drawRoundedRect(ctx, bodyX - bw * 0.44, bodyY - bh * 0.56, bw * 0.88, bh * 0.16, s * 0.03);
  ctx.fill();
  ctx.stroke();

  // Optional water drops streaming when pouring (state > 0.15)
  if (pourState > 0.15) {
    ctx.fillStyle = '#BAE6FD';
    for (let i = 0; i < 4; i += 1) {
      const phase = ((timeSec * 3.2 + i * 0.25) % 1 + 1) % 1;
      const dx = s * 0.46 + i * s * 0.035;
      const dy = -s * 0.15 + phase * s * 0.46;
      ctx.beginPath();
      ctx.arc(dx, dy, Math.max(1.8, s * 0.03), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawSproutPot(
  ctx: Canvas2DLike,
  s: number,
  ow: number,
  timeSec: number,
  growState: number,
): void {
  const potW = s * 0.58;
  const potH = s * 0.42;
  const potTop = s * 0.04;
  const sway = Math.sin(timeSec * 3.2) * 0.07;

  // Sprout stem & twin leaves
  ctx.save();
  ctx.translate(0, potTop);
  ctx.rotate(sway);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = Math.max(3, s * 0.08);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(s * 0.04, -s * 0.22, 0, -s * 0.36);
  ctx.stroke();
  ctx.strokeStyle = '#22C55E';
  ctx.lineWidth = Math.max(2, s * 0.045);
  ctx.stroke();

  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow * 0.78;
  ctx.fillStyle = '#A3F73B';
  ctx.beginPath();
  ctx.ellipse(-s * 0.16, -s * 0.34, s * 0.18, s * 0.095, -0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#4ADE80';
  ctx.beginPath();
  ctx.ellipse(s * 0.16, -s * 0.3, s * 0.16, s * 0.085, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (growState > 0.35) {
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(0, -s * 0.44, s * 0.085, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Potting soil rim
  ctx.fillStyle = '#4A2C18';
  ctx.beginPath();
  ctx.ellipse(0, potTop, potW * 0.44, s * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();

  // Terracotta flower pot trapezoid + flared lip
  const potGrad = ctx.createLinearGradient(-potW * 0.5, potTop, potW * 0.5, potTop);
  potGrad.addColorStop(0, '#F08A65');
  potGrad.addColorStop(0.55, '#D4623F');
  potGrad.addColorStop(1, '#9E3E22');
  ctx.fillStyle = potGrad;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  ctx.beginPath();
  ctx.moveTo(-potW * 0.46, potTop);
  ctx.lineTo(potW * 0.46, potTop);
  ctx.lineTo(potW * 0.34, potTop + potH);
  ctx.lineTo(-potW * 0.34, potTop + potH);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  drawRoundedRect(ctx, -potW * 0.54, potTop - s * 0.04, potW * 1.08, s * 0.11, s * 0.03);
  ctx.fillStyle = '#EA7B56';
  ctx.fill();
  ctx.stroke();
}

function drawFlashlight(ctx: Canvas2DLike, s: number, ow: number, beamState: number): void {
  const beamStrength = beamState > 0 ? clamp(beamState, 0.25, 1) : 0.85;
  // Soft light beam cone extending right
  const beamGrad = ctx.createLinearGradient(s * 0.28, 0, s * 0.95, 0);
  beamGrad.addColorStop(0, hexToRgba('#FEF08A', 0.45 * beamStrength));
  beamGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(s * 0.28, -s * 0.14);
  ctx.lineTo(s * 0.96, -s * 0.44);
  ctx.lineTo(s * 0.96, s * 0.44);
  ctx.lineTo(s * 0.28, s * 0.14);
  ctx.closePath();
  ctx.fill();

  // Yellow body handle
  const bodyGrad = ctx.createLinearGradient(0, -s * 0.12, 0, s * 0.12);
  bodyGrad.addColorStop(0, '#FEF08A');
  bodyGrad.addColorStop(0.45, '#FACC15');
  bodyGrad.addColorStop(1, '#CA8A04');
  drawRoundedRect(ctx, -s * 0.46, -s * 0.11, s * 0.54, s * 0.22, s * 0.06);
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  ctx.stroke();

  // Red power button
  ctx.fillStyle = '#EF4444';
  drawRoundedRect(ctx, -s * 0.14, -s * 0.16, s * 0.14, s * 0.07, s * 0.025);
  ctx.fill();
  ctx.stroke();

  // Flared slate bezel head
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(s * 0.04, -s * 0.12);
  ctx.lineTo(s * 0.28, -s * 0.2);
  ctx.lineTo(s * 0.28, s * 0.2);
  ctx.lineTo(s * 0.04, s * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing lens face
  ctx.fillStyle = '#FFFBEB';
  ctx.fillRect(s * 0.26, -s * 0.17, s * 0.06, s * 0.34);
  ctx.strokeRect(s * 0.26, -s * 0.17, s * 0.06, s * 0.34);
}

function drawChainsaw(ctx: Canvas2DLike, s: number, ow: number, timeSec: number): void {
  // Animated saw chain teeth along guide bar
  const teethCount = 7;
  const barLeft = -s * 0.04;
  const barRight = s * 0.48;
  const barW = barRight - barLeft;
  const shift = ((timeSec * 3.5) % 1 + 1) % 1;

  ctx.fillStyle = '#CBD5E1';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow * 0.55;
  for (let i = 0; i < teethCount; i += 1) {
    const u = ((i + shift) / teethCount) % 1;
    const tx = lerp(barLeft + s * 0.03, barRight - s * 0.04, u);
    ctx.fillRect(tx - s * 0.02, -s * 0.11, s * 0.04, s * 0.22);
    ctx.strokeRect(tx - s * 0.02, -s * 0.11, s * 0.04, s * 0.22);
  }

  // Steel guide bar
  const barGrad = ctx.createLinearGradient(0, -s * 0.08, 0, s * 0.08);
  barGrad.addColorStop(0, '#E2E8F0');
  barGrad.addColorStop(1, '#64748B');
  drawRoundedRect(ctx, barLeft, -s * 0.08, barW, s * 0.16, s * 0.08);
  ctx.fillStyle = barGrad;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow * 0.85;
  ctx.stroke();

  // Rear grip handle + top tubular handlebar
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = Math.max(3, s * 0.08);
  ctx.beginPath();
  ctx.moveTo(-s * 0.38, s * 0.14);
  ctx.lineTo(-s * 0.48, -s * 0.1);
  ctx.lineTo(-s * 0.3, -s * 0.12);
  ctx.moveTo(-s * 0.18, -s * 0.14);
  ctx.quadraticCurveTo(-s * 0.1, -s * 0.34, s * 0.04, -s * 0.14);
  ctx.stroke();

  // Crimson engine casing
  const engGrad = ctx.createLinearGradient(-s * 0.38, -s * 0.18, -s * 0.02, s * 0.18);
  engGrad.addColorStop(0, '#F87171');
  engGrad.addColorStop(0.5, '#EF4444');
  engGrad.addColorStop(1, '#991B1B');
  drawRoundedRect(ctx, -s * 0.4, -s * 0.18, s * 0.42, s * 0.36, s * 0.08);
  ctx.fillStyle = engGrad;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  ctx.stroke();

  // Engine vent slots
  ctx.fillStyle = '#1E293B';
  for (let v = 0; v < 3; v += 1) {
    ctx.fillRect(-s * 0.32 + v * s * 0.08, -s * 0.08, s * 0.04, s * 0.16);
  }
}

function drawRemoteControl(
  ctx: Canvas2DLike,
  s: number,
  ow: number,
  timeSec: number,
  state: number,
): void {
  // Antenna + glowing signal tip
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = Math.max(2.5, ow * 0.75);
  ctx.beginPath();
  ctx.moveTo(s * 0.1, -s * 0.24);
  ctx.lineTo(s * 0.1, -s * 0.48);
  ctx.stroke();

  const pulse = 0.65 + 0.35 * Math.sin(timeSec * 9);
  ctx.fillStyle = state > 0.3 || pulse > 0.7 ? '#FF3B5C' : '#991B1B';
  ctx.beginPath();
  ctx.arc(s * 0.1, -s * 0.5, s * 0.075, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Dark slate handheld remote casing
  const bw = s * 0.46;
  const bh = s * 0.72;
  drawRoundedRect(ctx, -bw * 0.5, -bh * 0.34, bw, bh, s * 0.08);
  ctx.fillStyle = '#334155';
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  ctx.stroke();

  // Top cyan status window
  ctx.fillStyle = '#0F172A';
  drawRoundedRect(ctx, -bw * 0.36, -bh * 0.26, bw * 0.72, bh * 0.18, s * 0.03);
  ctx.fill();
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(-bw * 0.26, -bh * 0.19, bw * 0.52, s * 0.035);

  // Big glossy red trigger button
  const btnScale = state > 0.4 ? 0.88 : 1;
  ctx.fillStyle = '#EF4444';
  ctx.beginPath();
  ctx.arc(0, bh * 0.12, bw * 0.26 * btnScale, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Small directional ticks below
  ctx.fillStyle = '#94A3B8';
  ctx.fillRect(-bw * 0.26, bh * 0.42, bw * 0.18, s * 0.06);
  ctx.fillRect(bw * 0.08, bh * 0.42, bw * 0.18, s * 0.06);
}

function drawPopcornBucket(ctx: Canvas2DLike, s: number, ow: number): void {
  const topW = s * 0.68;
  const botW = s * 0.46;
  const topY = -s * 0.12;
  const botY = s * 0.46;

  // Fluffy mound of overflowing buttered popcorn puffs
  const puffs: Array<[number, number, number, string]> = [
    [-0.22, -0.18, 0.13, '#FDE68A'],
    [0.2, -0.17, 0.13, '#FDE68A'],
    [-0.12, -0.3, 0.15, '#FFFBEB'],
    [0.12, -0.32, 0.14, '#FEF08A'],
    [0.0, -0.38, 0.16, '#FFFDF5'],
    [-0.26, -0.09, 0.11, '#FFFBEB'],
    [0.26, -0.09, 0.11, '#FFFBEB'],
    [0.0, -0.22, 0.16, '#FFFBEB'],
  ];
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow * 0.72;
  for (const [px, py, pr, col] of puffs) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(px * s, py * s, pr * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Striped red-and-white cinema bucket trapezoid
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-topW * 0.5, topY);
  ctx.lineTo(topW * 0.5, topY);
  ctx.lineTo(botW * 0.5, botY);
  ctx.lineTo(-botW * 0.5, botY);
  ctx.closePath();
  ctx.fillStyle = '#FFFDF8';
  ctx.fill();

  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#EF4444';
  const stripes = 5;
  for (let i = 0; i < stripes; i += 2) {
    const u0 = i / stripes - 0.5;
    const u1 = (i + 1) / stripes - 0.5;
    ctx.beginPath();
    ctx.moveTo(u0 * topW, topY);
    ctx.lineTo(u1 * topW, topY);
    ctx.lineTo(u1 * botW, botY);
    ctx.lineTo(u0 * botW, botY);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  ctx.stroke();
  ctx.restore();

  // Golden top rim trim
  drawRoundedRect(ctx, -topW * 0.53, topY - s * 0.04, topW * 1.06, s * 0.09, s * 0.03);
  ctx.fillStyle = '#FACC15';
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow * 0.8;
  ctx.stroke();
}

function drawChiliPepper(
  ctx: Canvas2DLike,
  s: number,
  ow: number,
  timeSec: number,
  state: number,
): void {
  // Optional wavy heat wisps when fiery
  if (state > 0.2) {
    ctx.strokeStyle = 'rgba(255, 140, 0, 0.72)';
    ctx.lineWidth = Math.max(1.8, s * 0.035);
    for (const wx of [-s * 0.16, s * 0.12]) {
      const wave = Math.sin(timeSec * 8 + wx) * s * 0.05;
      ctx.beginPath();
      ctx.moveTo(wx, -s * 0.22);
      ctx.quadraticCurveTo(wx + wave, -s * 0.36, wx - wave * 0.6, -s * 0.48);
      ctx.stroke();
    }
  }

  // Curved fiery red chili pod
  const podGrad = ctx.createLinearGradient(-s * 0.3, -s * 0.2, s * 0.3, s * 0.35);
  podGrad.addColorStop(0, '#FF4D4D');
  podGrad.addColorStop(0.5, '#DC2626');
  podGrad.addColorStop(1, '#7F1D1D');
  ctx.fillStyle = podGrad;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  ctx.beginPath();
  ctx.moveTo(-s * 0.16, -s * 0.24);
  ctx.bezierCurveTo(s * 0.32, -s * 0.22, s * 0.44, s * 0.18, s * 0.2, s * 0.44);
  ctx.bezierCurveTo(s * 0.06, s * 0.22, -s * 0.12, s * 0.14, -s * 0.3, -s * 0.06);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glossy specular highlight on pepper curve
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = Math.max(2, s * 0.045);
  ctx.beginPath();
  ctx.moveTo(-s * 0.06, -s * 0.12);
  ctx.quadraticCurveTo(s * 0.18, -s * 0.04, s * 0.21, s * 0.22);
  ctx.stroke();

  // Green calyx cap & curly stem
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow * 0.8;
  ctx.fillStyle = '#22C55E';
  ctx.beginPath();
  ctx.moveTo(-s * 0.32, -s * 0.06);
  ctx.quadraticCurveTo(-s * 0.28, -s * 0.28, -s * 0.12, -s * 0.26);
  ctx.lineTo(-s * 0.18, -s * 0.08);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-s * 0.24, -s * 0.22);
  ctx.quadraticCurveTo(-s * 0.36, -s * 0.38, -s * 0.22, -s * 0.46);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = Math.max(3, s * 0.08);
  ctx.stroke();
  ctx.strokeStyle = '#16A34A';
  ctx.lineWidth = Math.max(1.8, s * 0.045);
  ctx.stroke();
}

function drawCactusPot(ctx: Canvas2DLike, s: number, ow: number): void {
  const potTop = s * 0.12;
  const potW = s * 0.54;
  const potH = s * 0.34;

  // Side cactus arms
  ctx.fillStyle = '#22C55E';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow * 0.85;
  drawRoundedRect(ctx, -s * 0.34, -s * 0.22, s * 0.22, s * 0.12, s * 0.06);
  ctx.fill();
  ctx.stroke();
  drawRoundedRect(ctx, -s * 0.34, -s * 0.32, s * 0.12, s * 0.2, s * 0.06);
  ctx.fill();
  ctx.stroke();

  drawRoundedRect(ctx, s * 0.12, -s * 0.16, s * 0.22, s * 0.12, s * 0.06);
  ctx.fill();
  ctx.stroke();
  drawRoundedRect(ctx, s * 0.22, -s * 0.28, s * 0.12, s * 0.2, s * 0.06);
  ctx.fill();
  ctx.stroke();

  // Main central cactus column
  const cacGrad = ctx.createLinearGradient(-s * 0.16, 0, s * 0.16, 0);
  cacGrad.addColorStop(0, '#4ADE80');
  cacGrad.addColorStop(0.6, '#22C55E');
  cacGrad.addColorStop(1, '#15803D');
  drawRoundedRect(ctx, -s * 0.17, -s * 0.4, s * 0.34, s * 0.56, s * 0.16);
  ctx.fillStyle = cacGrad;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  ctx.stroke();

  // Vertical cactus rib line + tiny spine ticks
  ctx.strokeStyle = '#14532D';
  ctx.lineWidth = Math.max(1.2, ow * 0.45);
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.36);
  ctx.lineTo(0, potTop);
  ctx.stroke();

  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = Math.max(1.2, s * 0.025);
  ctx.beginPath();
  for (const [sx, sy, dir] of [
    [-0.17, -0.26, -1],
    [-0.17, -0.06, -1],
    [0.17, -0.22, 1],
    [0.17, -0.02, 1],
  ] as const) {
    ctx.moveTo(sx * s, sy * s);
    ctx.lineTo((sx + dir * 0.07) * s, (sy - 0.03) * s);
  }
  ctx.stroke();

  // Cute pink desert flower bloom on top
  ctx.fillStyle = '#F472B6';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow * 0.65;
  ctx.beginPath();
  ctx.arc(-s * 0.05, -s * 0.43, s * 0.065, 0, Math.PI * 2);
  ctx.arc(s * 0.05, -s * 0.43, s * 0.065, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FEF08A';
  ctx.beginPath();
  ctx.arc(0, -s * 0.43, s * 0.045, 0, Math.PI * 2);
  ctx.fill();

  // Terracotta flower pot base
  ctx.fillStyle = '#D4623F';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  ctx.beginPath();
  ctx.moveTo(-potW * 0.46, potTop);
  ctx.lineTo(potW * 0.46, potTop);
  ctx.lineTo(potW * 0.34, potTop + potH);
  ctx.lineTo(-potW * 0.34, potTop + potH);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  drawRoundedRect(ctx, -potW * 0.54, potTop - s * 0.03, potW * 1.08, s * 0.09, s * 0.03);
  ctx.fillStyle = '#EA7B56';
  ctx.fill();
  ctx.stroke();
}

function drawGiantFan(
  ctx: Canvas2DLike,
  s: number,
  ow: number,
  timeSec: number,
  windState: number,
): void {
  const r = s * 0.42;

  // Heavy industrial steel support legs
  ctx.fillStyle = '#334155';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow * 0.85;
  ctx.fillRect(-r * 0.72, r * 0.65, r * 0.32, r * 0.45);
  ctx.strokeRect(-r * 0.72, r * 0.65, r * 0.32, r * 0.45);
  ctx.fillRect(r * 0.4, r * 0.65, r * 0.32, r * 0.45);
  ctx.strokeRect(r * 0.4, r * 0.65, r * 0.32, r * 0.45);

  // Outer turbine steel casing ring
  ctx.fillStyle = '#64748B';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  ctx.stroke();

  // Recessed dark wind tunnel
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Rotating metallic propeller blades
  ctx.save();
  ctx.rotate(timeSec * 14);
  ctx.fillStyle = '#38BDF8';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow * 0.65;
  for (let b = 0; b < 4; b += 1) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.ellipse(r * 0.38, 0, r * 0.36, r * 0.14, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Center spinner hub
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Crisp wind gust ribbons when blowing
  if (windState > 0.15) {
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.75)';
    ctx.lineWidth = Math.max(2, s * 0.04);
    for (let i = -1; i <= 1; i += 1) {
      const wy = i * r * 0.42;
      const offset = ((timeSec * 2.5 + i * 0.3) % 1) * s * 0.14;
      ctx.beginPath();
      ctx.moveTo(r * 0.9 + offset, wy);
      ctx.lineTo(r * 1.45 + offset, wy);
      ctx.stroke();
    }
  }
}

function drawBoulder(ctx: Canvas2DLike, s: number, ow: number): void {
  const r = s * 0.48;
  const pts: Array<[number, number]> = [
    [-0.92, 0.24],
    [-0.84, -0.42],
    [-0.36, -0.88],
    [0.26, -0.92],
    [0.82, -0.52],
    [0.96, 0.12],
    [0.72, 0.76],
    [0.08, 0.92],
    [-0.64, 0.78],
  ];

  const rockGrad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.08, 0, 0, r);
  rockGrad.addColorStop(0, '#CBD5E1');
  rockGrad.addColorStop(0.55, '#64748B');
  rockGrad.addColorStop(1, '#334155');
  ctx.fillStyle = rockGrad;
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 1) {
    const px = pts[i]![0] * r;
    const py = pts[i]![1] * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  // Sunlit upper-left bevel facet
  ctx.fillStyle = 'rgba(241, 245, 249, 0.28)';
  ctx.beginPath();
  ctx.moveTo(-0.84 * r, -0.42 * r);
  ctx.lineTo(-0.36 * r, -0.88 * r);
  ctx.lineTo(0.26 * r, -0.92 * r);
  ctx.lineTo(-0.12 * r, -0.22 * r);
  ctx.closePath();
  ctx.fill();

  // Jagged granite cracks
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.58)';
  ctx.lineWidth = Math.max(1.8, ow * 0.6);
  ctx.beginPath();
  ctx.moveTo(-r * 0.45, -r * 0.24);
  ctx.lineTo(-r * 0.08, r * 0.04);
  ctx.lineTo(r * 0.22, -r * 0.14);
  ctx.moveTo(-r * 0.08, r * 0.04);
  ctx.lineTo(r * 0.12, r * 0.46);
  ctx.stroke();

  // Outer cartoon contour
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  ctx.beginPath();
  for (let i = 0; i < pts.length; i += 1) {
    const px = pts[i]![0] * r;
    const py = pts[i]![1] * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
}

export function drawEmoteGlyph(
  ctx: Canvas2DLike,
  icon: EmoteIcon,
  glyphSize: number,
  ow: number,
  timeSec = 0,
): void {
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
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = Math.max(1.8, ow * 0.62);
      ctx.beginPath();
      ctx.moveTo(0, -glyphSize * 0.48);
      ctx.bezierCurveTo(glyphSize * 0.44, -glyphSize * 0.04, glyphSize * 0.46, glyphSize * 0.36, 0, glyphSize * 0.46);
      ctx.bezierCurveTo(-glyphSize * 0.46, glyphSize * 0.36, -glyphSize * 0.44, -glyphSize * 0.04, 0, -glyphSize * 0.48);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.beginPath();
      ctx.ellipse(-glyphSize * 0.11, glyphSize * 0.08, glyphSize * 0.07, glyphSize * 0.14, -0.25, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'sprout': {
      ctx.save();
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = Math.max(2, ow * 0.7);
      ctx.beginPath();
      ctx.moveTo(0, glyphSize * 0.34);
      ctx.lineTo(0, -glyphSize * 0.12);
      ctx.stroke();
      ctx.fillStyle = '#4ADE80';
      ctx.lineWidth = Math.max(1.5, ow * 0.5);
      ctx.beginPath();
      ctx.ellipse(-glyphSize * 0.2, -glyphSize * 0.16, glyphSize * 0.22, glyphSize * 0.12, -0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#A3F73B';
      ctx.beginPath();
      ctx.ellipse(glyphSize * 0.2, -glyphSize * 0.12, glyphSize * 0.2, glyphSize * 0.11, 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 'key': {
      ctx.save();
      ctx.fillStyle = '#FACC15';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = Math.max(1.5, ow * 0.52);
      ctx.beginPath();
      ctx.arc(-glyphSize * 0.24, 0, glyphSize * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(-glyphSize * 0.06, -glyphSize * 0.06, glyphSize * 0.48, glyphSize * 0.12);
      ctx.strokeRect(-glyphSize * 0.06, -glyphSize * 0.06, glyphSize * 0.48, glyphSize * 0.12);
      ctx.fillRect(glyphSize * 0.2, glyphSize * 0.06, glyphSize * 0.09, glyphSize * 0.14);
      ctx.fillRect(glyphSize * 0.33, glyphSize * 0.06, glyphSize * 0.09, glyphSize * 0.11);
      ctx.restore();
      break;
    }
    case 'lock':
      drawPadlock(ctx, glyphSize * 0.92, Math.max(1.5, ow * 0.55), false);
      break;
    case 'fire': {
      ctx.save();
      const sway = Math.sin(timeSec * 8) * glyphSize * 0.04;
      ctx.fillStyle = '#F97316';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = Math.max(1.5, ow * 0.5);
      ctx.beginPath();
      ctx.moveTo(0, glyphSize * 0.4);
      ctx.bezierCurveTo(-glyphSize * 0.42, glyphSize * 0.28, -glyphSize * 0.34, -glyphSize * 0.12, sway, -glyphSize * 0.44);
      ctx.bezierCurveTo(glyphSize * 0.34, -glyphSize * 0.12, glyphSize * 0.42, glyphSize * 0.28, 0, glyphSize * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.moveTo(0, glyphSize * 0.34);
      ctx.bezierCurveTo(-glyphSize * 0.2, glyphSize * 0.22, -glyphSize * 0.16, 0, sway * 0.5, -glyphSize * 0.18);
      ctx.bezierCurveTo(glyphSize * 0.16, 0, glyphSize * 0.2, glyphSize * 0.22, 0, glyphSize * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      break;
    }
    case 'ice': {
      ctx.save();
      ctx.strokeStyle = '#0284C7';
      ctx.lineWidth = Math.max(2, glyphSize * 0.12);
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i += 1) {
        const a = (i * Math.PI) / 3;
        const r = glyphSize * 0.38;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        ctx.lineTo(-Math.cos(a) * r, -Math.sin(a) * r);
        ctx.stroke();
      }
      ctx.fillStyle = '#BAE6FD';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = Math.max(1.2, ow * 0.45);
      ctx.beginPath();
      ctx.moveTo(0, -glyphSize * 0.24);
      ctx.lineTo(glyphSize * 0.22, 0);
      ctx.lineTo(0, glyphSize * 0.24);
      ctx.lineTo(-glyphSize * 0.22, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 'arrow_right': {
      ctx.save();
      ctx.fillStyle = '#38BDF8';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = Math.max(1.4, ow * 0.48);
      ctx.beginPath();
      ctx.moveTo(-glyphSize * 0.36, -glyphSize * 0.14);
      ctx.lineTo(glyphSize * 0.04, -glyphSize * 0.14);
      ctx.lineTo(glyphSize * 0.04, -glyphSize * 0.3);
      ctx.lineTo(glyphSize * 0.38, 0);
      ctx.lineTo(glyphSize * 0.04, glyphSize * 0.3);
      ctx.lineTo(glyphSize * 0.04, glyphSize * 0.14);
      ctx.lineTo(-glyphSize * 0.36, glyphSize * 0.14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      break;
    }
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
  drawEmoteGlyph(ctx, icon, size * 0.54, ow, timeSec);

  ctx.restore();
}

export interface ThoughtChainOptions {
  size?: number;
  timeSec?: number;
  arrow?: boolean;
  side?: 'left' | 'right';
  alpha?: number;
}

export function drawThoughtChain(
  ctx: Canvas2DLike,
  icons: readonly EmoteIcon[],
  x: number,
  y: number,
  opts: ThoughtChainOptions = {},
): void {
  if (icons.length === 0) return;
  const size = clamp(opts.size ?? 54, 24, 140);
  const timeSec = opts.timeSec ?? 0;
  const showArrow = Boolean(opts.arrow) && icons.length > 1;
  const alpha = clamp(opts.alpha ?? 1, 0, 1);
  if (alpha <= 0.001) return;

  const bob = Math.sin(timeSec * 4.2) * size * 0.05;
  const ow = Math.max(2, size * 0.06);
  const slotStep = size * 0.86;
  const arrowStep = showArrow ? size * 0.44 : 0;
  const totalSlotsW = icons.length * slotStep + Math.max(0, icons.length - 1) * arrowStep;
  const pillW = Math.max(size * 1.35, totalSlotsW + size * 0.45);
  const pillH = size * 1.15;

  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y + bob);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Trailing thought cloud puffs leading toward thinker
  const puffDir = opts.side === 'right' ? 1 : -1;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  for (const [ox, oy, pr] of [
    [puffDir * size * 0.26, pillH * 0.68, size * 0.16],
    [puffDir * size * 0.42, pillH * 0.96, size * 0.1],
  ] as const) {
    ctx.beginPath();
    ctx.arc(ox, oy, pr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Main cloud-pill thought bubble
  drawRoundedRect(ctx, -pillW * 0.5, -pillH * 0.5, pillW, pillH, pillH * 0.48);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = ow;
  ctx.stroke();

  // Render icon chain + optional arrow_right connectors
  let cursorX = -totalSlotsW * 0.5 + slotStep * 0.5;
  const glyphSize = size * 0.62;
  for (let i = 0; i < icons.length; i += 1) {
    ctx.save();
    ctx.translate(cursorX, 0);
    drawEmoteGlyph(ctx, icons[i]!, glyphSize, ow, timeSec);
    ctx.restore();

    if (showArrow && i < icons.length - 1) {
      const arrowX = cursorX + slotStep * 0.5 + arrowStep * 0.5;
      ctx.save();
      ctx.translate(arrowX, 0);
      drawEmoteGlyph(ctx, 'arrow_right', glyphSize * 0.68, ow * 0.85, timeSec);
      ctx.restore();
    }
    cursorX += slotStep + arrowStep;
  }

  ctx.restore();
}

export interface PolaroidCardOptions {
  title?: string;
  scenery?: SceneryTheme;
  heroExpr?: ExpressionState;
  villainExpr?: ExpressionState;
  angleDeg?: number;
  timeSec?: number;
  alpha?: number;
}

export function drawPolaroidCard(
  ctx: Canvas2DLike,
  x: number,
  y: number,
  width: number,
  opts: PolaroidCardOptions = {},
): void {
  const w = clamp(width, 64, 480);
  const h = w * 1.18;
  const pad = w * 0.085;
  const photoW = w - pad * 2;
  const photoH = w * 0.84;
  const angleRad = ((opts.angleDeg ?? -6.5) * Math.PI) / 180;
  const alpha = clamp(opts.alpha ?? 1, 0, 1);
  if (alpha <= 0.001) return;

  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  ctx.rotate(angleRad);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Soft cast drop shadow behind Polaroid print
  drawRoundedRect(ctx, -w * 0.5 + 8, -h * 0.5 + 10, w, h, w * 0.04);
  ctx.fillStyle = 'rgba(6, 10, 20, 0.42)';
  ctx.fill();

  // Ivory white Polaroid paper frame
  drawRoundedRect(ctx, -w * 0.5, -h * 0.5, w, h, w * 0.04);
  ctx.fillStyle = '#FFFDF7';
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = Math.max(2.5, w * 0.024);
  ctx.stroke();

  // Red masking tape tab holding photo at top
  ctx.fillStyle = 'rgba(239, 68, 68, 0.82)';
  ctx.fillRect(-w * 0.16, -h * 0.54, w * 0.32, h * 0.075);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = Math.max(1.5, w * 0.012);
  ctx.strokeRect(-w * 0.16, -h * 0.54, w * 0.32, h * 0.075);

  // Inner photo frame
  const px = -photoW * 0.5;
  const py = -h * 0.5 + pad;
  ctx.save();
  ctx.beginPath();
  ctx.rect(px, py, photoW, photoH);
  ctx.clip();

  // Warm sunset memory sky (or subtle theme tint)
  const isCold = opts.scenery === 'antarctica_ice' || opts.scenery === 'night_yard';
  const skyGrad = ctx.createLinearGradient(0, py, 0, py + photoH);
  if (isCold) {
    skyGrad.addColorStop(0, '#1D4ED8');
    skyGrad.addColorStop(0.6, '#93C5FD');
    skyGrad.addColorStop(1, '#E0F2FE');
  } else {
    skyGrad.addColorStop(0, '#60A5FA');
    skyGrad.addColorStop(0.55, '#FDBA74');
    skyGrad.addColorStop(1, '#FEF08A');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(px, py, photoW, photoH);

  // Rolling sunny meadow hill inside photo
  ctx.fillStyle = isCold ? '#7DD3FC' : '#4ADE80';
  ctx.beginPath();
  ctx.arc(px + photoW * 0.3, py + photoH * 1.05, photoW * 0.55, Math.PI, 0);
  ctx.arc(px + photoW * 0.82, py + photoH * 1.08, photoW * 0.45, Math.PI, 0);
  ctx.fill();

  // Mini smiling Pip, Vex & Brik memory silhouettes standing together!
  const charY = py + photoH * 0.72;
  const rPip = photoW * 0.135;
  const rVex = photoW * 0.145;
  const rBrik = photoW * 0.115;

  // Brik (left)
  const bx = -photoW * 0.28;
  drawRoundedRect(ctx, bx - rBrik, charY - rBrik, rBrik * 2, rBrik * 2, rBrik * 0.3);
  ctx.fillStyle = '#64748B';
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = Math.max(1.5, w * 0.012);
  ctx.stroke();
  ctx.fillStyle = '#00F5D4';
  ctx.fillRect(bx - rBrik * 0.52, charY - rBrik * 0.25, rBrik * 0.3, rBrik * 0.3);
  ctx.fillRect(bx + rBrik * 0.22, charY - rBrik * 0.25, rBrik * 0.3, rBrik * 0.3);

  // Pip (center)
  const hpx = 0;
  ctx.fillStyle = '#4AE8C6';
  ctx.beginPath();
  ctx.arc(hpx, charY, rPip, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Mini sprout
  ctx.fillStyle = '#A3F73B';
  ctx.beginPath();
  ctx.ellipse(hpx - rPip * 0.25, charY - rPip * 1.18, rPip * 0.28, rPip * 0.14, -0.4, 0, Math.PI * 2);
  ctx.ellipse(hpx + rPip * 0.22, charY - rPip * 1.14, rPip * 0.24, rPip * 0.12, 0.4, 0, Math.PI * 2);
  ctx.fill();
  // Happy ^^ eyes & smile
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = Math.max(1.4, w * 0.011);
  for (const s of [-1, 1] as const) {
    ctx.beginPath();
    ctx.arc(hpx + s * rPip * 0.32, charY - rPip * 0.05, rPip * 0.16, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(hpx, charY + rPip * 0.2, rPip * 0.24, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  // Vex (right, smiling with mini horns!)
  const vx = photoW * 0.28;
  ctx.fillStyle = '#2E1065';
  ctx.beginPath();
  ctx.arc(vx, charY - (rVex - rPip), rVex, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FF2A7A';
  for (const s of [-1, 1] as const) {
    ctx.beginPath();
    ctx.moveTo(vx + s * rVex * 0.35, charY - rVex * 0.82);
    ctx.lineTo(vx + s * rVex * 0.62, charY - rVex * 1.32);
    ctx.lineTo(vx + s * rVex * 0.72, charY - rVex * 0.72);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(vx - rVex * 0.3, charY - rVex * 0.1, rVex * 0.16, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(vx + rVex * 0.3, charY - rVex * 0.1, rVex * 0.16, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();

  // Diagonal glossy photo glare ribbon
  ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
  ctx.beginPath();
  ctx.moveTo(px + photoW * 0.12, py);
  ctx.lineTo(px + photoW * 0.34, py);
  ctx.lineTo(px + photoW * 0.08, py + photoH);
  ctx.lineTo(px, py + photoH);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = Math.max(1.8, w * 0.014);
  ctx.strokeRect(px, py, photoW, photoH);

  // Bottom Polaroid handwritten-style caption strip
  const label = (opts.title?.trim() || 'OLD MEMORIES').toUpperCase();
  const capY = py + photoH + (h * 0.5 - (py + photoH)) * 0.52;
  const fontSize = fitTextSize(ctx, label, photoW - 8, HUD_FONT_FAMILY, Math.max(12, w * 0.11), 9, 800);
  ctx.font = buildCanvasFont('hud', fontSize, 800);
  ctx.fillStyle = '#1E293B';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, capY, photoW - 6);

  ctx.restore();
}

export interface ComicBurstPopupOptions {
  color?: string;
  textColor?: string;
  scale?: number;
  size?: number;
  rotationDeg?: number;
  alpha?: number;
}

export function drawComicBurstPopup(
  ctx: Canvas2DLike,
  text: string,
  x: number,
  y: number,
  opts: ComicBurstPopupOptions = {},
): void {
  const trimmed = text.trim();
  if (trimmed.length === 0) return;
  const scale = clamp(opts.scale ?? 1, 0.15, 2.5);
  const alpha = clamp(opts.alpha ?? 1, 0, 1);
  if (alpha <= 0.001) return;

  const baseW = Math.max(opts.size ?? 132, trimmed.length * 16 + 44);
  const rx = baseW * 0.56;
  const ry = (opts.size ?? 132) * 0.38;
  const spikes = 14;
  const rot = ((opts.rotationDeg ?? -4) * Math.PI) / 180;

  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';

  const traceBurst = (dx: number, dy: number): void => {
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i += 1) {
      const a = (i / (spikes * 2)) * Math.PI * 2;
      const isOuter = i % 2 === 0;
      const jitter = isOuter ? 1 + ((i * 7) % 3) * 0.08 : 0.66;
      const px = dx + Math.cos(a) * rx * jitter;
      const py = dy + Math.sin(a) * ry * jitter;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  // Offset comic shadow
  traceBurst(5, 6);
  ctx.fillStyle = OUTLINE;
  ctx.fill();

  // Vibrant jagged starburst fill + crisp black contour
  traceBurst(0, 0);
  ctx.fillStyle = opts.color ?? '#FEE364';
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 4.5;
  ctx.stroke();

  const label = trimmed.toUpperCase();
  const fontSize = fitTextSize(ctx, label, rx * 1.4, DISPLAY_FONT_FAMILY, 34, 14, 800);
  drawOutlinedText(ctx, label, 0, 1, {
    font: buildCanvasFont('display', fontSize, 800),
    fillStyle: opts.textColor ?? '#FFFFFF',
    strokeStyle: OUTLINE,
    lineWidth: 6,
    maxWidth: rx * 1.48,
  });

  ctx.restore();
}

