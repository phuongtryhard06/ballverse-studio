import { DEFAULT_DESIGN_TOKENS } from './designTokens';
import { createSeededRandom } from './prng';
import type {
  AccessoryType,
  Canvas2DLike,
  CharacterConfig,
  DesignTokens,
  ExpressionState,
  SeededRandom,
  Vec2,
} from './types';
import { clamp, drawRoundedRect, hexToRgba, lerp } from './utils/draw';

export interface TrailPoint {
  x: number;
  y: number;
  radius: number;
}

export interface RigParticleEvent {
  kind: 'sweat_drop' | 'tear_drop' | 'crumb' | 'spark';
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
}

export interface CharacterRenderParams {
  x: number;
  y: number;
  radius: number;
  rotation?: number;
  alpha?: number;
  scale?: number;
  overrideExpression?: ExpressionState;
  lookAt?: Vec2 | null;
  crackProgress?: number; // 0..1 optional crack overlay
}

interface ExpressionTarget {
  browAngle: number; // radians inward tilt (+ angry, - worried/sad)
  browLift: number; // -1..1
  eyeOpen: number; // 0..1.35
  pupilScale: number; // 0.6..1.35
  mouthMode:
    | 'neutral'
    | 'smile'
    | 'open_o'
    | 'smug'
    | 'evil_grin'
    | 'frown'
    | 'wavy'
    | 'crying'
    | 'munch'
    | 'dizzy';
  mouthOpen: number;
  tremble: number;
  glowPulse: number;
}

const EXPRESSION_TARGETS: Record<ExpressionState, ExpressionTarget> = {
  idle: {
    browAngle: 0,
    browLift: 0,
    eyeOpen: 1.0,
    pupilScale: 1.0,
    mouthMode: 'neutral',
    mouthOpen: 0.12,
    tremble: 0,
    glowPulse: 0.25,
  },
  happy: {
    browAngle: -0.05,
    browLift: 0.25,
    eyeOpen: 0.0, // curved ^^ eyes
    pupilScale: 1.0,
    mouthMode: 'smile',
    mouthOpen: 0.35,
    tremble: 0,
    glowPulse: 0.3,
  },
  surprised: {
    browAngle: -0.15,
    browLift: 0.65,
    eyeOpen: 1.25,
    pupilScale: 0.85,
    mouthMode: 'open_o',
    mouthOpen: 0.9,
    tremble: 0.08,
    glowPulse: 0.45,
  },
  smug: {
    browAngle: 0.22,
    browLift: 0.1,
    eyeOpen: 0.72,
    pupilScale: 0.95,
    mouthMode: 'smug',
    mouthOpen: 0.2,
    tremble: 0,
    glowPulse: 0.5,
  },
  evil: {
    browAngle: 0.42,
    browLift: -0.25,
    eyeOpen: 0.85,
    pupilScale: 0.82,
    mouthMode: 'evil_grin',
    mouthOpen: 0.55,
    tremble: 0.05,
    glowPulse: 0.85,
  },
  angry: {
    browAngle: 0.56,
    browLift: -0.35,
    eyeOpen: 0.95,
    pupilScale: 0.78,
    mouthMode: 'frown',
    mouthOpen: 0.4,
    tremble: 0.35,
    glowPulse: 1.0,
  },
  panic: {
    browAngle: -0.32,
    browLift: 0.75,
    eyeOpen: 1.32,
    pupilScale: 0.65,
    mouthMode: 'wavy',
    mouthOpen: 0.5,
    tremble: 0.85,
    glowPulse: 1.15,
  },
  crying: {
    browAngle: -0.45,
    browLift: 0.35,
    eyeOpen: 0.75,
    pupilScale: 0.95,
    mouthMode: 'crying',
    mouthOpen: 0.65,
    tremble: 0.3,
    glowPulse: 0.2,
  },
  eating: {
    browAngle: -0.05,
    browLift: 0.2,
    eyeOpen: 0.65,
    pupilScale: 1.05,
    mouthMode: 'munch',
    mouthOpen: 0.85,
    tremble: 0.1,
    glowPulse: 0.35,
  },
  dizzy: {
    browAngle: -0.2,
    browLift: 0.2,
    eyeOpen: 1.1,
    pupilScale: 1.0,
    mouthMode: 'dizzy',
    mouthOpen: 0.35,
    tremble: 0.4,
    glowPulse: 0.15,
  },
};

export class CharacterRig {
  public config: CharacterConfig;
  public readonly tokens: DesignTokens;
  private rng: SeededRandom;

  public expression: ExpressionState = 'idle';
  private timeSec = 0;

  // Blended facial values
  private curBrowAngle = 0;
  private curBrowLift = 0;
  private curEyeOpen = 1.0;
  private curPupilScale = 1.0;
  private curMouthOpen = 0.12;
  private curTremble = 0;
  private curGlowPulse = 0.25;

  // Eye tracking (normalized offset -1..1)
  private gazeX = 0;
  private gazeY = 0;

  // Auto-blinking
  private blinkCooldown = 2.6;
  private blinkProgress = 0; // 0 = open, >0 = blinking
  private blinkDuration = 0.14;

  // Squash & Stretch (spring damped)
  private scaleX = 1;
  private scaleY = 1;
  private scaleVelX = 0;
  private scaleVelY = 0;
  private squashAngle = 0;

  // Accessory spring inertia
  private accessoryAngle = 0;
  private accessoryVel = 0;

  // Velocity tracking for automatic velocity stretch & trail
  private prevX: number | null = null;
  private prevY: number | null = null;
  private vx = 0;
  private vy = 0;
  private trail: TrailPoint[] = [];

  // Particle timers
  private sweatTimer = 0;
  private tearTimer = 0;
  private crumbTimer = 0;
  private pendingParticles: RigParticleEvent[] = [];

  constructor(
    config: CharacterConfig,
    seed = 1,
    tokens: DesignTokens = DEFAULT_DESIGN_TOKENS,
  ) {
    this.config = config;
    this.tokens = tokens;
    this.rng = createSeededRandom(seed);
    this.blinkCooldown = this.rng.range(2.2, 4.8);
  }

  public reset(seed?: number): void {
    if (seed !== undefined) {
      this.rng = createSeededRandom(seed);
    }
    this.expression = 'idle';
    this.timeSec = 0;
    this.curBrowAngle = 0;
    this.curBrowLift = 0;
    this.curEyeOpen = 1;
    this.curPupilScale = 1;
    this.curMouthOpen = 0.12;
    this.curTremble = 0;
    this.curGlowPulse = 0.25;
    this.gazeX = 0;
    this.gazeY = 0;
    this.blinkCooldown = this.rng.range(2.2, 4.8);
    this.blinkProgress = 0;
    this.scaleX = 1;
    this.scaleY = 1;
    this.scaleVelX = 0;
    this.scaleVelY = 0;
    this.squashAngle = 0;
    this.accessoryAngle = 0;
    this.accessoryVel = 0;
    this.prevX = null;
    this.prevY = null;
    this.vx = 0;
    this.vy = 0;
    this.trail = [];
    this.sweatTimer = 0;
    this.tearTimer = 0;
    this.crumbTimer = 0;
    this.pendingParticles = [];
  }

  public setExpression(expr: ExpressionState, immediate = false): void {
    this.expression = expr;
    if (immediate) {
      const target = EXPRESSION_TARGETS[expr];
      this.curBrowAngle = target.browAngle;
      this.curBrowLift = target.browLift;
      this.curEyeOpen = target.eyeOpen;
      this.curPupilScale = target.pupilScale;
      this.curMouthOpen = target.mouthOpen;
      this.curTremble = target.tremble;
      this.curGlowPulse = target.glowPulse;
    }
  }

  public triggerImpactSquash(normalX: number, normalY: number, strength = 0.28): void {
    const clamped = clamp(strength, 0.08, 0.45);
    this.squashAngle = Math.atan2(normalY, normalX);
    // Squash along normal axis (X in rotated frame), stretch perpendicular (Y)
    const sx = clamp(1 - clamped, 0.55, 1.55);
    const sy = clamp(1 / sx, 0.55, 1.55);
    this.scaleX = sx;
    this.scaleY = sy;
    this.scaleVelX = 0;
    this.scaleVelY = 0;
    this.accessoryVel += (normalX >= 0 ? -1 : 1) * clamped * 16;
  }

  public triggerAnticipationCrouch(amount = 0.22): void {
    const clamped = clamp(amount, 0.05, 0.35);
    this.squashAngle = Math.PI / 2;
    this.scaleX = clamp(1 - clamped, 0.55, 1.55);
    this.scaleY = clamp(1 / this.scaleX, 0.55, 1.55);
    this.scaleVelX = 0;
    this.scaleVelY = 0;
  }

  public clearTrail(): void {
    this.trail = [];
  }

  public drainParticles(): RigParticleEvent[] {
    if (this.pendingParticles.length === 0) {
      return [];
    }
    const out = this.pendingParticles;
    this.pendingParticles = [];
    return out;
  }

  public update(
    dt: number,
    pos: Vec2,
    radius: number,
    options?: {
      vx?: number;
      vy?: number;
      lookAt?: Vec2 | null;
      expression?: ExpressionState;
      emitReactiveParticles?: boolean;
    },
  ): void {
    this.timeSec += dt;
    if (options?.expression && options.expression !== this.expression) {
      this.expression = options.expression;
    }

    // Velocity calculation
    if (options?.vx !== undefined && options?.vy !== undefined) {
      this.vx = options.vx;
      this.vy = options.vy;
    } else if (this.prevX !== null && this.prevY !== null && dt > 0) {
      this.vx = (pos.x - this.prevX) / dt;
      this.vy = (pos.y - this.prevY) / dt;
    } else {
      this.vx = 0;
      this.vy = 0;
    }
    this.prevX = pos.x;
    this.prevY = pos.y;

    // Expression smooth blending
    const target = EXPRESSION_TARGETS[this.expression];
    const blend = clamp(1 - Math.exp(-14 * dt), 0, 1);
    this.curBrowAngle = lerp(this.curBrowAngle, target.browAngle, blend);
    this.curBrowLift = lerp(this.curBrowLift, target.browLift, blend);
    this.curEyeOpen = lerp(this.curEyeOpen, target.eyeOpen, blend);
    this.curPupilScale = lerp(this.curPupilScale, target.pupilScale, blend);
    this.curMouthOpen = lerp(this.curMouthOpen, target.mouthOpen, blend);
    this.curTremble = lerp(this.curTremble, target.tremble, blend);
    this.curGlowPulse = lerp(this.curGlowPulse, target.glowPulse, blend);

    // Gaze tracking via atan2
    let targetGazeX = 0;
    let targetGazeY = 0;
    if (options?.lookAt) {
      const dx = options.lookAt.x - pos.x;
      const dy = options.lookAt.y - pos.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1e-3) {
        const angle = Math.atan2(dy, dx);
        const mag = clamp(dist / Math.max(radius * 3.2, 40), 0.15, 1.0);
        targetGazeX = Math.cos(angle) * mag;
        targetGazeY = Math.sin(angle) * mag;
      }
    }
    const gazeBlend = clamp(1 - Math.exp(-12 * dt), 0, 1);
    this.gazeX = lerp(this.gazeX, targetGazeX, gazeBlend);
    this.gazeY = lerp(this.gazeY, targetGazeY, gazeBlend);

    // Deterministic auto-blinking (suppressed during happy/dizzy/panic/crying)
    const suppressBlink =
      this.expression === 'happy' ||
      this.expression === 'dizzy' ||
      this.expression === 'panic' ||
      this.expression === 'crying';
    if (suppressBlink) {
      this.blinkProgress = 0;
    } else if (this.blinkProgress > 0) {
      this.blinkProgress += dt / this.blinkDuration;
      if (this.blinkProgress >= 1) {
        this.blinkProgress = 0;
        this.blinkCooldown = this.rng.range(2.2, 4.8);
      }
    } else {
      this.blinkCooldown -= dt;
      if (this.blinkCooldown <= 0) {
        this.blinkProgress = 0.001;
      }
    }

    // Spring-damped squash & stretch + velocity stretch
    const speed = Math.hypot(this.vx, this.vy);
    let targetSx = 1;
    let targetSy = 1;
    if (speed > 240) {
      const stretch = clamp((speed - 240) / 2600, 0, 0.28);
      targetSx = 1 + stretch;
      targetSy = 1 / targetSx;
      if (Math.abs(this.scaleX - 1) < 0.08 && Math.abs(this.scaleY - 1) < 0.08) {
        this.squashAngle = Math.atan2(this.vy, this.vx);
      }
    }
    const stiffness = 240;
    const damping = 18;
    const ax = (targetSx - this.scaleX) * stiffness - this.scaleVelX * damping;
    const ay = (targetSy - this.scaleY) * stiffness - this.scaleVelY * damping;
    this.scaleVelX += ax * dt;
    this.scaleVelY += ay * dt;
    this.scaleX = clamp(this.scaleX + this.scaleVelX * dt, 0.55, 1.55);
    this.scaleY = clamp(this.scaleY + this.scaleVelY * dt, 0.55, 1.55);

    // Accessory spring-lag angular inertia (+/- 35 deg)
    const maxAccRad = (35 * Math.PI) / 180;
    const targetAccAngle = this.config.accessory.springBounce
      ? clamp(-this.vx * 0.00055, -maxAccRad, maxAccRad)
      : 0;
    const accAccel = (targetAccAngle - this.accessoryAngle) * 140 - this.accessoryVel * 12;
    this.accessoryVel += accAccel * dt;
    this.accessoryAngle = clamp(this.accessoryAngle + this.accessoryVel * dt, -maxAccRad, maxAccRad);

    // Trail buffer
    if (this.config.trail.enabled && this.config.trail.maxLength > 0) {
      this.trail.push({ x: pos.x, y: pos.y, radius });
      while (this.trail.length > this.config.trail.maxLength) {
        this.trail.shift();
      }
    } else if (this.trail.length > 0) {
      this.trail = [];
    }

    // Automatic reactive particle emissions
    if (options?.emitReactiveParticles !== false) {
      if (this.expression === 'panic') {
        this.sweatTimer -= dt;
        if (this.sweatTimer <= 0) {
          this.sweatTimer = 0.22;
          const side = this.rng.chance(0.5) ? 1 : -1;
          this.pendingParticles.push({
            kind: 'sweat_drop',
            x: pos.x + side * radius * 0.92,
            y: pos.y - radius * 0.45,
            vx: side * this.rng.range(90, 170),
            vy: this.rng.range(-170, -80),
            color: this.tokens.palette.sweatCyan,
            size: Math.max(5, radius * 0.16),
          });
        }
      }
      if (this.expression === 'crying') {
        this.tearTimer -= dt;
        if (this.tearTimer <= 0) {
          this.tearTimer = 0.16;
          const side = this.rng.chance(0.5) ? 1 : -1;
          this.pendingParticles.push({
            kind: 'tear_drop',
            x: pos.x + side * radius * 0.3,
            y: pos.y + radius * 0.05,
            vx: side * this.rng.range(60, 130),
            vy: this.rng.range(-40, 40),
            color: this.tokens.palette.sweatCyan,
            size: Math.max(4, radius * 0.13),
          });
        }
      }
      if (this.expression === 'eating') {
        this.crumbTimer -= dt;
        if (this.crumbTimer <= 0) {
          this.crumbTimer = 0.18;
          this.pendingParticles.push({
            kind: 'crumb',
            x: pos.x + this.rng.range(-radius * 0.25, radius * 0.25),
            y: pos.y + radius * 0.35,
            vx: this.rng.range(-120, 120),
            vy: this.rng.range(-150, -40),
            color: '#FFD166',
            size: Math.max(3, radius * 0.1),
          });
        }
      }
    }
  }

  public renderTrail(ctx: Canvas2DLike): void {
    if (!this.config.trail.enabled || this.trail.length < 2) {
      return;
    }
    ctx.save();
    for (let i = 0; i < this.trail.length - 1; i += 1) {
      const pt = this.trail[i]!;
      const t = (i + 1) / this.trail.length;
      const r = Math.max(2, pt.radius * (0.28 + 0.58 * t));
      ctx.globalAlpha = this.config.trail.fadeAlpha * t * t;
      ctx.fillStyle = this.config.trail.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  public render(ctx: Canvas2DLike, params: CharacterRenderParams): void {
    const { x, y, radius, rotation = 0, alpha = 1, scale = 1, overrideExpression, lookAt, crackProgress = 0 } = params;
    const r = Math.max(4, radius * scale);
    if (alpha <= 0.001) {
      return;
    }

    const expr = overrideExpression ?? this.expression;
    const target = EXPRESSION_TARGETS[expr];
    const browAngle = overrideExpression ? target.browAngle : this.curBrowAngle;
    const browLift = overrideExpression ? target.browLift : this.curBrowLift;
    const eyeOpenBase = overrideExpression ? target.eyeOpen : this.curEyeOpen;
    const pupilScale = overrideExpression ? target.pupilScale : this.curPupilScale;
    const mouthOpen = overrideExpression ? target.mouthOpen : this.curMouthOpen;
    const tremble = overrideExpression ? target.tremble : this.curTremble;
    const glowPulse = overrideExpression ? target.glowPulse : this.curGlowPulse;

    // Optional instant lookAt override (useful for Thumbnails)
    let gx = this.gazeX;
    let gy = this.gazeY;
    if (lookAt) {
      const dx = lookAt.x - x;
      const dy = lookAt.y - y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1e-3) {
        const ang = Math.atan2(dy, dx);
        const mag = clamp(dist / Math.max(r * 3, 40), 0.2, 1.0);
        gx = Math.cos(ang) * mag;
        gy = Math.sin(ang) * mag;
      }
    }

    // Deterministic sinusoidal tremble
    const trembleAmp = tremble * Math.max(1.2, r * 0.045);
    const tx = trembleAmp > 0 ? Math.sin(this.timeSec * 62 + r) * trembleAmp : 0;
    const ty = trembleAmp > 0 ? Math.cos(this.timeSec * 53 + r * 0.5) * trembleAmp : 0;

    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.translate(x + tx, y + ty);

    // Apply squash-and-stretch along squash axis
    if (!overrideExpression && (Math.abs(this.scaleX - 1) > 0.002 || Math.abs(this.scaleY - 1) > 0.002)) {
      ctx.rotate(this.squashAngle);
      ctx.scale(this.scaleX, this.scaleY);
      ctx.rotate(-this.squashAngle);
    }

    if (rotation !== 0) {
      ctx.rotate(rotation);
    }

    // 1. Accessory behind/top of body
    this.renderAccessory(ctx, r);

    // 2. Body path + outer neon glow (Villain/Hybrid)
    const { palette } = this.config;
    const outlineWidth = Math.max(2, r * palette.outlineWidthRatio);
    const pulseWave = 0.86 + 0.22 * Math.sin(this.timeSec * 7.5);
    const glowBlur = palette.glowColor
      ? r * palette.glowBlurRatio * clamp(0.65 + glowPulse * 0.55, 0.5, 1.5) * pulseWave
      : 0;

    if (palette.glowColor && glowBlur > 0.5) {
      ctx.save();
      ctx.shadowColor = palette.glowColor;
      ctx.shadowBlur = glowBlur;
      ctx.fillStyle = palette.bodyOuter;
      this.traceBodyPath(ctx, r);
      ctx.fill();
      ctx.restore();
    }

    // 3. Radial gradient spherical fill
    const bodyGrad = ctx.createRadialGradient(-r * 0.3, -r * 0.32, r * 0.08, 0, 0, r * 1.08);
    bodyGrad.addColorStop(0, palette.bodyInner);
    bodyGrad.addColorStop(0.55, palette.bodyMid);
    bodyGrad.addColorStop(1, palette.bodyOuter);

    ctx.fillStyle = bodyGrad;
    this.traceBodyPath(ctx, r);
    ctx.fill();

    // 4. Glossy cartoon specular highlight (top-left pill)
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(-r * 0.34, -r * 0.38, r * 0.24, r * 0.13, -0.58, 0, Math.PI * 2);
    ctx.fillStyle = hexToRgba('#FFFFFF', this.config.role === 'villain' ? 0.22 : 0.45);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-r * 0.14, -r * 0.52, r * 0.065, 0, Math.PI * 2);
    ctx.fillStyle = hexToRgba('#FFFFFF', this.config.role === 'villain' ? 0.18 : 0.38);
    ctx.fill();
    ctx.restore();

    // 5. Optional crack lines (for growing/damaged states)
    if (crackProgress > 0.05) {
      this.renderBodyCracks(ctx, r, clamp(crackProgress, 0, 1));
    }

    // 6. Dual-contrast rim & bold outline (high-contrast dark/light readability)
    if (palette.innerRimColor && (palette.innerRimWidthRatio ?? 0) > 0) {
      const innerRimW = Math.max(1.5, r * (palette.innerRimWidthRatio ?? 0.04));
      ctx.save();
      this.traceBodyPath(ctx, Math.max(2, r - outlineWidth * 0.55));
      ctx.strokeStyle = palette.innerRimColor;
      ctx.lineWidth = innerRimW;
      ctx.stroke();
      ctx.restore();
    }

    // Main thick dark outline
    ctx.save();
    this.traceBodyPath(ctx, r);
    ctx.strokeStyle = palette.outlineColor;
    ctx.lineWidth = outlineWidth;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();

    // Villain / Hybrid luminous outer rim stroke (or crisp light contrast rim for Hero)
    if (palette.glowRimStrokeColor) {
      ctx.save();
      if (palette.glowColor) {
        ctx.shadowColor = palette.glowColor;
        ctx.shadowBlur = glowBlur * 0.55;
      }
      this.traceBodyPath(ctx, r + outlineWidth * 0.18);
      ctx.strokeStyle = palette.glowRimStrokeColor;
      ctx.lineWidth = Math.max(2, outlineWidth * 0.65);
      ctx.stroke();
      ctx.restore();
    } else if (this.config.role === 'hero') {
      // Subtle crisp outer light halo ring so Hero pops cleanly off pitch-black cages & dark vaults
      ctx.save();
      this.traceBodyPath(ctx, r + outlineWidth * 0.52);
      ctx.strokeStyle = hexToRgba(this.tokens.palette.contrastRimLight, 0.85);
      ctx.lineWidth = Math.max(1.5, outlineWidth * 0.36);
      ctx.stroke();
      ctx.restore();
    }

    // 7. Facial Rig (Cheeks, Eyes, Brows, Mouth, Expression Accents)
    const blinkFactor =
      this.blinkProgress > 0 && !overrideExpression
        ? 1 - Math.sin(this.blinkProgress * Math.PI)
        : 1;
    const effectiveEyeOpen = eyeOpenBase * blinkFactor;

    this.renderFace(ctx, r, expr, {
      browAngle,
      browLift,
      eyeOpen: effectiveEyeOpen,
      pupilScale,
      mouthMode: target.mouthMode,
      mouthOpen,
      gx,
      gy,
    });

    ctx.restore();
  }

  private traceBodyPath(ctx: Canvas2DLike, r: number): void {
    if (this.config.shape === 'rounded_box') {
      const w = r * 1.82;
      const h = r * 2.02;
      drawRoundedRect(ctx, -w / 2, -h / 2, w, h, r * 0.34);
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.closePath();
    }
  }

  private renderBodyCracks(ctx: Canvas2DLike, r: number, progress: number): void {
    ctx.save();
    ctx.strokeStyle = this.config.palette.glowRimStrokeColor ?? '#FF2A7A';
    ctx.lineWidth = Math.max(1.8, r * 0.032);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = 0.85 * progress;
    const branches = Math.max(2, Math.ceil(progress * 5));
    for (let i = 0; i < branches; i += 1) {
      const a = (i * 2.1 + 0.5) % (Math.PI * 2);
      const len = r * (0.35 + 0.52 * progress);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.96, Math.sin(a) * r * 0.96);
      ctx.lineTo(
        Math.cos(a + 0.14) * (r * 0.96 - len * 0.5),
        Math.sin(a + 0.14) * (r * 0.96 - len * 0.5),
      );
      ctx.lineTo(
        Math.cos(a - 0.12) * Math.max(r * 0.12, r * 0.96 - len),
        Math.sin(a - 0.12) * Math.max(r * 0.12, r * 0.96 - len),
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderAccessory(ctx: Canvas2DLike, r: number): void {
    const acc = this.config.accessory;
    const type: AccessoryType = acc.type;
    if (type === 'none') {
      return;
    }

    const s = r * acc.scale;
    const outlineW = Math.max(2, r * 0.06);

    ctx.save();
    ctx.translate(0, -r * 0.94);
    ctx.rotate(this.accessoryAngle);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = this.config.palette.outlineColor;
    ctx.lineWidth = outlineW;

    switch (type) {
      case 'sprout': {
        // Stem
        ctx.beginPath();
        ctx.moveTo(0, s * 0.08);
        ctx.quadraticCurveTo(s * 0.04, -s * 0.25, 0, -s * 0.42);
        ctx.stroke();
        // Left leaf
        ctx.fillStyle = acc.primaryColor;
        ctx.beginPath();
        ctx.ellipse(-s * 0.22, -s * 0.42, s * 0.24, s * 0.12, -0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Right leaf
        ctx.fillStyle = acc.secondaryColor ?? acc.primaryColor;
        ctx.beginPath();
        ctx.ellipse(s * 0.2, -s * 0.37, s * 0.2, s * 0.1, 0.42, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'mini_horns': {
        for (const side of [-1, 1] as const) {
          ctx.save();
          ctx.translate(side * s * 0.48, s * 0.16);
          ctx.rotate(side * 0.32);
          ctx.fillStyle = acc.primaryColor;
          ctx.beginPath();
          ctx.moveTo(-s * 0.14, s * 0.08);
          ctx.quadraticCurveTo(side * s * 0.08, -s * 0.22, side * s * 0.16, -s * 0.44);
          ctx.quadraticCurveTo(s * 0.14, -s * 0.14, s * 0.15, s * 0.08);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        break;
      }
      case 'antenna': {
        ctx.beginPath();
        ctx.moveTo(0, s * 0.06);
        ctx.lineTo(0, -s * 0.44);
        ctx.stroke();
        ctx.fillStyle = acc.secondaryColor ?? acc.primaryColor;
        ctx.beginPath();
        ctx.arc(0, -s * 0.5, s * 0.14, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'crown': {
        ctx.fillStyle = acc.primaryColor;
        ctx.beginPath();
        ctx.moveTo(-s * 0.42, s * 0.1);
        ctx.lineTo(-s * 0.48, -s * 0.34);
        ctx.lineTo(-s * 0.18, -s * 0.12);
        ctx.lineTo(0, -s * 0.48);
        ctx.lineTo(s * 0.18, -s * 0.12);
        ctx.lineTo(s * 0.48, -s * 0.34);
        ctx.lineTo(s * 0.42, s * 0.1);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        if (acc.secondaryColor) {
          ctx.fillStyle = acc.secondaryColor;
          ctx.beginPath();
          ctx.arc(0, -s * 0.1, s * 0.08, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'halo': {
        ctx.save();
        ctx.shadowColor = acc.primaryColor;
        ctx.shadowBlur = s * 0.25;
        ctx.strokeStyle = acc.primaryColor;
        ctx.lineWidth = Math.max(3, s * 0.11);
        ctx.beginPath();
        ctx.ellipse(0, -s * 0.32, s * 0.48, s * 0.14, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        break;
      }
      case 'cap': {
        ctx.fillStyle = acc.primaryColor;
        ctx.beginPath();
        ctx.arc(0, s * 0.14, s * 0.58, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = acc.secondaryColor ?? acc.primaryColor;
        ctx.beginPath();
        ctx.ellipse(s * 0.36, s * 0.12, s * 0.42, s * 0.12, 0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'bow': {
        ctx.fillStyle = acc.primaryColor;
        for (const side of [-1, 1] as const) {
          ctx.beginPath();
          ctx.ellipse(side * s * 0.24, -s * 0.12, s * 0.24, s * 0.15, side * 0.25, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.fillStyle = acc.secondaryColor ?? acc.primaryColor;
        ctx.beginPath();
        ctx.arc(0, -s * 0.12, s * 0.11, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      }
    }

    ctx.restore();
  }

  private renderFace(
    ctx: Canvas2DLike,
    r: number,
    expr: ExpressionState,
    state: {
      browAngle: number;
      browLift: number;
      eyeOpen: number;
      pupilScale: number;
      mouthMode: ExpressionTarget['mouthMode'];
      mouthOpen: number;
      gx: number;
      gy: number;
    },
  ): void {
    const { face } = this.config;
    const m = this.tokens.characterMetrics;
    const eyeSpacing = r * m.eyeSpacingRatio;
    const eyeY = r * m.eyeYOffsetRatio;
    const eyeR = r * m.eyeRadiusRatio;
    const mouthY = r * m.mouthYOffsetRatio;

    // Slight face parallax toward gaze direction
    const faceShiftX = state.gx * r * 0.08;
    const faceShiftY = state.gy * r * 0.06;

    ctx.save();
    ctx.translate(faceShiftX, faceShiftY);

    // Optional LCD bezel for pixel_lcd meme brick
    if (face.eyeStyle === 'pixel_lcd') {
      ctx.save();
      drawRoundedRect(ctx, -r * 0.66, -r * 0.48, r * 1.32, r * 0.92, r * 0.16);
      ctx.fillStyle = face.scleraColor;
      ctx.fill();
      ctx.strokeStyle = this.config.palette.outlineColor;
      ctx.lineWidth = Math.max(2, r * 0.05);
      ctx.stroke();
      ctx.restore();
    }

    // Cheek blush for cute characters
    if (face.cheekBlushColor && expr !== 'angry' && expr !== 'evil') {
      ctx.save();
      ctx.fillStyle = hexToRgba(face.cheekBlushColor, expr === 'happy' || expr === 'eating' ? 0.55 : 0.32);
      ctx.beginPath();
      ctx.ellipse(-eyeSpacing * 1.32, eyeY + eyeR * 1.15, r * 0.13, r * 0.075, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(eyeSpacing * 1.32, eyeY + eyeR * 1.15, r * 0.13, r * 0.075, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Eyes
    for (const side of [-1, 1] as const) {
      const ex = side * eyeSpacing;
      this.renderEye(ctx, ex, eyeY, eyeR, r, side, expr, state);
    }

    // Eyebrows (drawn for expressive states or villain/hybrid)
    const showBrows =
      this.config.role === 'villain' ||
      this.config.role === 'hybrid' ||
      Math.abs(state.browAngle) > 0.12 ||
      Math.abs(state.browLift) > 0.3;
    if (showBrows && face.eyeStyle !== 'pixel_lcd') {
      const browLen = eyeR * 1.48;
      const browThick = Math.max(2.2, r * 0.068);
      for (const side of [-1, 1] as const) {
        const bx = side * eyeSpacing;
        const by = eyeY - eyeR * (1.28 + state.browLift * 0.42);
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(-side * state.browAngle);
        ctx.lineCap = 'round';
        // On dark villain bodies, add luminous rim stroke under thick brow so angry expression pops clearly
        if (this.config.role === 'villain' && this.config.palette.glowRimStrokeColor) {
          ctx.strokeStyle = this.config.palette.glowRimStrokeColor;
          ctx.lineWidth = browThick * 1.45;
          ctx.beginPath();
          ctx.moveTo(-browLen * 0.5, 0);
          ctx.lineTo(browLen * 0.5, 0);
          ctx.stroke();
        }
        ctx.strokeStyle = face.browColor;
        ctx.lineWidth = browThick;
        ctx.beginPath();
        ctx.moveTo(-browLen * 0.5, 0);
        ctx.lineTo(browLen * 0.5, 0);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Anger vein mark on forehead when angry
    if (expr === 'angry') {
      ctx.save();
      ctx.translate(r * 0.48, -r * 0.48);
      ctx.strokeStyle = this.tokens.palette.alarmRed;
      ctx.lineWidth = Math.max(2, r * 0.055);
      ctx.lineCap = 'round';
      const v = r * 0.13;
      ctx.beginPath();
      ctx.moveTo(-v, -v * 0.4);
      ctx.quadraticCurveTo(-v * 0.2, -v * 0.2, -v * 0.4, -v);
      ctx.moveTo(v, -v * 0.4);
      ctx.quadraticCurveTo(v * 0.2, -v * 0.2, v * 0.4, -v);
      ctx.moveTo(-v, v * 0.4);
      ctx.quadraticCurveTo(-v * 0.2, v * 0.2, -v * 0.4, v);
      ctx.moveTo(v, v * 0.4);
      ctx.quadraticCurveTo(v * 0.2, v * 0.2, v * 0.4, v);
      ctx.stroke();
      ctx.restore();
    }

    // Static panic sweat droplet attached to forehead (high-CTR cartoon reaction)
    if (expr === 'panic') {
      this.renderForeheadSweat(ctx, -r * 0.62, -r * 0.46, r * 0.14);
      this.renderForeheadSweat(ctx, r * 0.65, -r * 0.34, r * 0.12);
    }

    // Mouth
    this.renderMouth(ctx, 0, mouthY, r, state.mouthMode, state.mouthOpen);

    ctx.restore();
  }

  private renderEye(
    ctx: Canvas2DLike,
    ex: number,
    ey: number,
    eyeR: number,
    bodyR: number,
    side: -1 | 1,
    expr: ExpressionState,
    state: { eyeOpen: number; pupilScale: number; gx: number; gy: number },
  ): void {
    const { face } = this.config;
    ctx.save();
    ctx.translate(ex, ey);

    if (expr === 'dizzy') {
      // Spiral eyes
      ctx.strokeStyle = face.eyeStyle === 'sclera_iris' ? face.scleraColor : face.eyeColor;
      ctx.lineWidth = Math.max(2, bodyR * 0.048);
      ctx.lineCap = 'round';
      ctx.beginPath();
      const turns = 2.2;
      const steps = 22;
      const spin = this.timeSec * 6 * side;
      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        const a = t * turns * Math.PI * 2 + spin;
        const rr = t * eyeR * 1.05;
        const px = Math.cos(a) * rr;
        const py = Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (expr === 'happy' || state.eyeOpen < 0.12) {
      // Iconic curved happy ^^ eyes (BallVerse hero style)
      ctx.strokeStyle = face.eyeStyle === 'sclera_iris' ? face.scleraColor : face.eyeColor;
      ctx.lineWidth = Math.max(2.5, bodyR * 0.065);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, eyeR * 0.25, eyeR * 0.85, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const ry = Math.max(1.5, eyeR * clamp(state.eyeOpen, 0.15, 1.35));

    if (face.eyeStyle === 'pixel_lcd') {
      ctx.fillStyle = face.eyeColor;
      const w = eyeR * 1.25;
      const h = ry * 1.45;
      ctx.fillRect(-w / 2 + state.gx * eyeR * 0.2, -h / 2 + state.gy * eyeR * 0.2, w, h);
      ctx.restore();
      return;
    }

    if (face.eyeStyle === 'sclera_iris' || expr === 'panic') {
      // White sclera + colored iris + dark pupil + specular dot
      const scleraRx = eyeR * (expr === 'panic' ? 1.28 : 1.15);
      const scleraRy = ry * (expr === 'panic' ? 1.2 : 1.05);
      ctx.fillStyle = face.scleraColor;
      ctx.beginPath();
      ctx.ellipse(0, 0, scleraRx, scleraRy, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = this.config.palette.outlineColor;
      ctx.lineWidth = Math.max(1.5, bodyR * 0.04);
      ctx.stroke();

      const maxOffset = Math.max(1, scleraRx * 0.36);
      const ix = state.gx * maxOffset;
      const iy = state.gy * maxOffset * 0.8;
      const irisR = Math.max(2, eyeR * 0.56 * state.pupilScale);

      ctx.fillStyle = face.eyeColor;
      ctx.beginPath();
      ctx.arc(ix, iy, irisR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0B0C10';
      ctx.beginPath();
      ctx.arc(ix, iy, irisR * 0.5, 0, Math.PI * 2);
      ctx.fill();

      // Tiny eye glint
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ix - irisR * 0.3, iy - irisR * 0.32, Math.max(1.2, irisR * 0.26), 0, Math.PI * 2);
      ctx.fill();
    } else if (face.eyeStyle === 'starry') {
      // Glowing 4-point star eyes for Nova hybrid
      ctx.fillStyle = face.scleraColor;
      ctx.beginPath();
      ctx.ellipse(0, 0, eyeR * 1.1, ry * 1.05, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = this.config.palette.outlineColor;
      ctx.lineWidth = Math.max(1.5, bodyR * 0.04);
      ctx.stroke();

      ctx.fillStyle = face.eyeColor;
      const sr = eyeR * 0.72 * state.pupilScale;
      const ox = state.gx * eyeR * 0.24;
      const oy = state.gy * eyeR * 0.2;
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const ang = (i * Math.PI) / 4;
        const dist = i % 2 === 0 ? sr : sr * 0.34;
        const sx = ox + Math.cos(ang) * dist;
        const sy = oy + Math.sin(ang) * dist;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fill();
    } else {
      // Iconic cute glossy dot eyes (Hero style)
      const px = state.gx * eyeR * 0.35;
      const py = state.gy * eyeR * 0.3;
      const dotR = Math.max(2, eyeR * 0.92 * state.pupilScale);
      ctx.fillStyle = face.eyeColor;
      ctx.beginPath();
      ctx.ellipse(px, py, dotR * 0.92, Math.max(2, ry * 0.95), 0, 0, Math.PI * 2);
      ctx.fill();

      // Dual anime sparkle dots
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(px - dotR * 0.28, py - dotR * 0.3, Math.max(1.2, dotR * 0.3), 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px + dotR * 0.24, py + dotR * 0.22, Math.max(0.9, dotR * 0.14), 0, Math.PI * 2);
      ctx.fill();
    }

    // Crying eye puddle highlight
    if (expr === 'crying') {
      ctx.fillStyle = hexToRgba(this.tokens.palette.sweatCyan, 0.75);
      ctx.beginPath();
      ctx.ellipse(0, ry * 0.78, eyeR * 0.92, eyeR * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private renderForeheadSweat(ctx: Canvas2DLike, x: number, y: number, size: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = this.tokens.palette.sweatCyan;
    ctx.strokeStyle = this.config.palette.outlineColor;
    ctx.lineWidth = Math.max(1.5, size * 0.22);
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.quadraticCurveTo(size * 0.85, size * 0.2, 0, size);
    ctx.quadraticCurveTo(-size * 0.85, size * 0.2, 0, -size);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private renderMouth(
    ctx: Canvas2DLike,
    mx: number,
    my: number,
    r: number,
    mode: ExpressionTarget['mouthMode'],
    mouthOpen: number,
  ): void {
    const { face } = this.config;
    const strokeW = Math.max(2, r * 0.058);

    ctx.save();
    ctx.translate(mx, my);
    ctx.strokeStyle = face.mouthColor;
    ctx.fillStyle = face.mouthColor;
    ctx.lineWidth = strokeW;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    switch (mode) {
      case 'neutral': {
        ctx.beginPath();
        ctx.arc(0, -r * 0.02, r * 0.14, 0.18 * Math.PI, 0.82 * Math.PI);
        ctx.stroke();
        break;
      }
      case 'smile': {
        ctx.beginPath();
        ctx.arc(0, -r * 0.06, r * 0.22, 0.12 * Math.PI, 0.88 * Math.PI);
        ctx.stroke();
        break;
      }
      case 'open_o': {
        const rx = r * 0.135;
        const ry = r * (0.14 + mouthOpen * 0.06);
        ctx.fillStyle = this.config.role === 'villain' ? '#FF2A7A' : face.mouthColor;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        if (this.config.role === 'villain') {
          ctx.strokeStyle = face.mouthColor;
          ctx.stroke();
        }
        break;
      }
      case 'smug': {
        ctx.beginPath();
        ctx.moveTo(-r * 0.18, r * 0.03);
        ctx.quadraticCurveTo(r * 0.04, r * 0.12, r * 0.24, -r * 0.06);
        ctx.stroke();
        break;
      }
      case 'evil_grin': {
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = this.config.palette.outlineColor;
        ctx.lineWidth = Math.max(1.8, strokeW * 0.8);
        ctx.beginPath();
        ctx.moveTo(-r * 0.34, -r * 0.04);
        ctx.quadraticCurveTo(0, r * 0.08, r * 0.34, -r * 0.04);
        ctx.quadraticCurveTo(0, r * 0.32, -r * 0.34, -r * 0.04);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'frown': {
        ctx.beginPath();
        ctx.moveTo(-r * 0.24, r * 0.1);
        ctx.quadraticCurveTo(0, -r * 0.12, r * 0.24, r * 0.1);
        ctx.stroke();
        break;
      }
      case 'wavy': {
        const w = r * 0.34;
        const amp = r * 0.065;
        ctx.beginPath();
        ctx.moveTo(-w, 0);
        ctx.quadraticCurveTo(-w * 0.65, -amp, -w * 0.33, 0);
        ctx.quadraticCurveTo(0, amp, w * 0.33, 0);
        ctx.quadraticCurveTo(w * 0.65, -amp, w, 0);
        ctx.stroke();
        break;
      }
      case 'crying': {
        ctx.fillStyle = '#E63946';
        ctx.beginPath();
        ctx.ellipse(0, r * 0.04, r * 0.18, r * 0.14, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = face.mouthColor;
        ctx.stroke();
        break;
      }
      case 'munch': {
        const chomp = 0.45 + 0.55 * Math.abs(Math.sin(this.timeSec * 15));
        ctx.fillStyle = '#FF5D8F';
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.22, r * (0.08 + chomp * 0.15), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = this.config.palette.outlineColor;
        ctx.lineWidth = Math.max(1.8, strokeW * 0.8);
        ctx.stroke();
        break;
      }
      case 'dizzy': {
        ctx.beginPath();
        ctx.ellipse(0, r * 0.03, r * 0.16, r * 0.09, 0.18, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
    }

    ctx.restore();
  }
}
