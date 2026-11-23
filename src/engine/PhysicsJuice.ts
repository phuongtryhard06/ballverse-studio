import Matter from 'matter-js';
import { buildCanvasFont } from './fonts';
import { createSeededRandom } from './prng';
import type {
  Canvas2DLike,
  EasingName,
  ParticleKind,
  SeededRandom,
  Vec2,
} from './types';
import { clamp, drawOutlinedText, hexToRgba, lerp } from './utils/draw';
import { drawHeart } from './VectorProps';

export const MAX_PARTICLES = 1500;
export const MAX_POPUPS = 30;
export const MAX_ACTIVE_PHYSICS_BODIES = 250;

export const PLANET_GRAVITY_PRESETS: Readonly<Record<string, number>> = {
  moon: 162,
  mars: 371,
  earth: 980,
  saturn: 1044,
  jupiter: 2479,
  sun: 3600,
};

// === 1. Deterministic Easing & Tween Helpers ===

export function evaluateEasing(name: EasingName, tRaw: number): number {
  const t = clamp(tRaw, 0, 1);
  switch (name) {
    case 'linear':
      return t;
    case 'easeInOutCubic':
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    case 'easeOutBack': {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    }
    case 'easeOutBounce': {
      const n1 = 7.5625;
      const d1 = 2.75;
      if (t < 1 / d1) {
        return n1 * t * t;
      } else if (t < 2 / d1) {
        const u = t - 1.5 / d1;
        return n1 * u * u + 0.75;
      } else if (t < 2.5 / d1) {
        const u = t - 2.25 / d1;
        return n1 * u * u + 0.9375;
      }
      const u = t - 2.625 / d1;
      return n1 * u * u + 0.984375;
    }
    case 'easeInExpo':
      return t === 0 ? 0 : Math.pow(2, 10 * t - 10);
    case 'spring':
      return t === 0 || t === 1
        ? t
        : 1 - Math.exp(-6.5 * t) * Math.cos(t * Math.PI * 3.5);
  }
}

export function tweenVec2(from: Vec2, to: Vec2, t: number, easing: EasingName = 'easeInOutCubic'): Vec2 {
  const e = evaluateEasing(easing, t);
  return {
    x: lerp(from.x, to.x, e),
    y: lerp(from.y, to.y, e),
  };
}

export function arcJumpVec2(from: Vec2, to: Vec2, t: number, arcHeight: number): Vec2 {
  const u = clamp(t, 0, 1);
  return {
    x: lerp(from.x, to.x, u),
    y: lerp(from.y, to.y, u) - Math.sin(u * Math.PI) * arcHeight,
  };
}

// === 2. Sub-Stepped 2D Circle & Rotating Polygon Cage Physics ===

export interface SimCircleBody {
  id: number;
  tag: 'hero' | 'villain' | 'clone' | 'prop';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  mass: number;
  restitution: number;
  alive: boolean;
}

export interface CageConfig {
  centerX: number;
  centerY: number;
  radius: number;
  shape: 'circle' | 'polygon';
  sides: number;
  rotation: number;
  rotationSpeed: number;
  shattered: boolean;
}

export interface CollisionHit {
  kind: 'wall' | 'pair';
  bodyA: SimCircleBody;
  bodyB?: SimCircleBody;
  nx: number;
  ny: number;
  impactSpeed: number;
  pointX: number;
  pointY: number;
}

export class SubStepCircleWorld {
  public bodies: SimCircleBody[] = [];
  public gravity = 980;
  public cage: CageConfig;
  public subSteps = 6;
  public logicalCount = 1;
  public crackHits = 0;
  private nextId = 1;

  constructor(cage: CageConfig, gravity = 980, subSteps = 6) {
    this.cage = { ...cage };
    this.gravity = gravity;
    this.subSteps = clamp(Math.round(subSteps), 4, 8);
  }

  public addBody(body: Omit<SimCircleBody, 'id' | 'alive' | 'mass'> & { mass?: number }): SimCircleBody {
    const created: SimCircleBody = {
      ...body,
      id: this.nextId++,
      mass: body.mass ?? Math.max(1, body.radius * body.radius * 0.01),
      alive: true,
    };
    this.bodies.push(created);
    return created;
  }

  public multiplyBody(
    source: SimCircleBody,
    factor: 2 | 3,
    maxBodies: number,
    rng: SeededRandom,
  ): SimCircleBody[] {
    this.logicalCount = Math.min(1_000_000_000, this.logicalCount * factor);
    const cap = Math.min(maxBodies, MAX_ACTIVE_PHYSICS_BODIES);
    const spawned: SimCircleBody[] = [];
    const toAdd = factor - 1;
    for (let i = 0; i < toAdd; i += 1) {
      if (this.bodies.length >= cap) {
        break;
      }
      const angle = rng.range(0, Math.PI * 2);
      const speed = Math.max(260, Math.hypot(source.vx, source.vy) * rng.range(0.88, 1.12));
      const offset = source.radius * 0.55;
      const clone = this.addBody({
        tag: source.tag === 'hero' ? 'clone' : source.tag,
        x: source.x + Math.cos(angle) * offset,
        y: source.y + Math.sin(angle) * offset,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 90,
        radius: Math.max(12, source.radius * 0.94),
        restitution: source.restitution,
      });
      spawned.push(clone);
    }
    return spawned;
  }

  public step(dt: number): CollisionHit[] {
    const hits: CollisionHit[] = [];
    const subDt = dt / this.subSteps;

    for (let s = 0; s < this.subSteps; s += 1) {
      this.cage.rotation += this.cage.rotationSpeed * subDt;

      // Integrate positions
      for (const b of this.bodies) {
        if (!b.alive) continue;
        b.vy += this.gravity * subDt;
        b.x += b.vx * subDt;
        b.y += b.vy * subDt;
      }

      // Cage boundary constraints (unless shattered!)
      if (!this.cage.shattered) {
        for (const b of this.bodies) {
          if (!b.alive) continue;
          const wallHit =
            this.cage.shape === 'polygon' && this.cage.sides >= 3
              ? this.resolvePolygonCage(b)
              : this.resolveCircleCage(b);
          if (wallHit) {
            this.crackHits += 1;
            hits.push(wallHit);
          }
        }
      }

      // Pairwise circle-circle elastic collisions
      const n = this.bodies.length;
      for (let i = 0; i < n; i += 1) {
        const a = this.bodies[i]!;
        if (!a.alive) continue;
        for (let j = i + 1; j < n; j += 1) {
          const b = this.bodies[j]!;
          if (!b.alive) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const minDist = a.radius + b.radius;
          const distSq = dx * dx + dy * dy;
          if (distSq < minDist * minDist && distSq > 1e-8) {
            const dist = Math.sqrt(distSq);
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = minDist - dist;
            const invMassA = 1 / Math.max(0.1, a.mass);
            const invMassB = 1 / Math.max(0.1, b.mass);
            const invTotal = invMassA + invMassB;

            a.x -= nx * overlap * (invMassA / invTotal);
            a.y -= ny * overlap * (invMassA / invTotal);
            b.x += nx * overlap * (invMassB / invTotal);
            b.y += ny * overlap * (invMassB / invTotal);

            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const velAlongNormal = rvx * nx + rvy * ny;
            if (velAlongNormal < 0) {
              const e = Math.min(a.restitution, b.restitution);
              const impulse = (-(1 + e) * velAlongNormal) / invTotal;
              a.vx -= impulse * invMassA * nx;
              a.vy -= impulse * invMassA * ny;
              b.vx += impulse * invMassB * nx;
              b.vy += impulse * invMassB * ny;
              hits.push({
                kind: 'pair',
                bodyA: a,
                bodyB: b,
                nx,
                ny,
                impactSpeed: Math.abs(velAlongNormal),
                pointX: a.x + nx * a.radius,
                pointY: a.y + ny * a.radius,
              });
            }
          }
        }
      }
    }

    return hits;
  }

  private resolveCircleCage(b: SimCircleBody): CollisionHit | null {
    const dx = b.x - this.cage.centerX;
    const dy = b.y - this.cage.centerY;
    const dist = Math.hypot(dx, dy);
    const maxR = Math.max(10, this.cage.radius - b.radius);
    if (dist > maxR && dist > 1e-6) {
      const nx = -dx / dist; // inward normal
      const ny = -dy / dist;
      b.x = this.cage.centerX - nx * maxR;
      b.y = this.cage.centerY - ny * maxR;

      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) {
        // Tangent spin impulse from rotating cage
        const tx = -ny;
        const ty = nx;
        const tangentialBoost = this.cage.rotationSpeed * this.cage.radius * 0.14;
        b.vx -= (1 + b.restitution) * vn * nx - tx * tangentialBoost * 0.15;
        b.vy -= (1 + b.restitution) * vn * ny - ty * tangentialBoost * 0.15;

        // Enforce lively minimum bounce speed so simulations stay exciting!
        const speed = Math.hypot(b.vx, b.vy);
        if (speed < 420) {
          const boost = 460 / Math.max(1, speed);
          b.vx *= boost;
          b.vy *= boost;
        } else if (speed > 1950) {
          const cap = 1950 / speed;
          b.vx *= cap;
          b.vy *= cap;
        }

        return {
          kind: 'wall',
          bodyA: b,
          nx,
          ny,
          impactSpeed: Math.abs(vn),
          pointX: this.cage.centerX - nx * this.cage.radius,
          pointY: this.cage.centerY - ny * this.cage.radius,
        };
      }
    }
    return null;
  }

  private resolvePolygonCage(b: SimCircleBody): CollisionHit | null {
    const sides = Math.max(3, Math.round(this.cage.sides));
    const apothem = this.cage.radius * Math.cos(Math.PI / sides);
    const relX = b.x - this.cage.centerX;
    const relY = b.y - this.cage.centerY;
    let deepestHit: CollisionHit | null = null;
    let maxPenetration = 0;

    for (let i = 0; i < sides; i += 1) {
      const faceAngle = this.cage.rotation + ((i + 0.5) / sides) * Math.PI * 2;
      const outX = Math.cos(faceAngle);
      const outY = Math.sin(faceAngle);
      const proj = relX * outX + relY * outY;
      const limit = Math.max(8, apothem - b.radius);
      const penetration = proj - limit;
      if (penetration > 0) {
        const nx = -outX;
        const ny = -outY;
        b.x += nx * penetration;
        b.y += ny * penetration;
        const vn = b.vx * nx + b.vy * ny;
        if (vn < 0) {
          const tx = -ny;
          const ty = nx;
          const spinKick = this.cage.rotationSpeed * apothem * 0.08;
          b.vx -= (1 + b.restitution) * vn * nx - tx * spinKick;
          b.vy -= (1 + b.restitution) * vn * ny - ty * spinKick;
          const speed = Math.hypot(b.vx, b.vy);
          if (speed < 440) {
            const mul = 480 / Math.max(1, speed);
            b.vx *= mul;
            b.vy *= mul;
          } else if (speed > 2000) {
            const cap = 2000 / speed;
            b.vx *= cap;
            b.vy *= cap;
          }
          if (penetration > maxPenetration) {
            maxPenetration = penetration;
            deepestHit = {
              kind: 'wall',
              bodyA: b,
              nx,
              ny,
              impactSpeed: Math.abs(vn),
              pointX: b.x - nx * b.radius,
              pointY: b.y - ny * b.radius,
            };
          }
        }
      }
    }

    return deepestHit;
  }

  public getPolygonVertices(): Vec2[] {
    const sides = Math.max(3, Math.round(this.cage.sides));
    const verts: Vec2[] = [];
    for (let i = 0; i < sides; i += 1) {
      const a = this.cage.rotation + (i / sides) * Math.PI * 2;
      verts.push({
        x: this.cage.centerX + Math.cos(a) * this.cage.radius,
        y: this.cage.centerY + Math.sin(a) * this.cage.radius,
      });
    }
    return verts;
  }
}

// === 3. Matter.js Deterministic Rigid-Body Helper ===

export class MatterRigidWorld {
  public readonly engine: Matter.Engine;

  constructor(gravityY = 1.0) {
    this.engine = Matter.Engine.create({
      gravity: { x: 0, y: gravityY, scale: 0.001 },
    });
  }

  public addCircle(x: number, y: number, radius: number, opts?: Matter.IBodyDefinition): Matter.Body {
    const body = Matter.Bodies.circle(x, y, radius, {
      restitution: 0.9,
      friction: 0.02,
      frictionAir: 0.002,
      ...opts,
    });
    Matter.Composite.add(this.engine.world, body);
    return body;
  }

  public addWall(x: number, y: number, w: number, h: number, angle = 0): Matter.Body {
    const wall = Matter.Bodies.rectangle(x, y, w, h, {
      isStatic: true,
      angle,
      restitution: 0.95,
    });
    Matter.Composite.add(this.engine.world, wall);
    return wall;
  }

  public step(dtSec: number): void {
    Matter.Engine.update(this.engine, dtSec * 1000);
  }
}

// === 4. Pooled Particle System, Trauma² Screen Shake, Hit-Stop & Comic Popups ===

interface Particle {
  active: boolean;
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  rotation: number;
  vRot: number;
  gravity: number;
}

interface FloatingPopup {
  text: string;
  x: number;
  y: number;
  vy: number;
  color: string;
  strokeColor: string;
  fontSize: number;
  life: number;
  maxLife: number;
}

export class JuiceSystem {
  private particles: Particle[] = [];
  private popups: FloatingPopup[] = [];
  private rng: SeededRandom;

  public densityMultiplier = 1.0;
  public shakeIntensityMultiplier = 1.0;
  public hitStopEnabled = true;

  private trauma = 0;
  private shakeTime = 0;
  private hitStopFrames = 0;

  constructor(seed = 1) {
    this.rng = createSeededRandom(seed);
    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      this.particles.push({
        active: false,
        kind: 'spark',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 4,
        color: '#FFFFFF',
        life: 0,
        maxLife: 1,
        rotation: 0,
        vRot: 0,
        gravity: 400,
      });
    }
  }

  public reset(seed?: number): void {
    if (seed !== undefined) {
      this.rng = createSeededRandom(seed);
    }
    for (const p of this.particles) {
      p.active = false;
    }
    this.popups = [];
    this.trauma = 0;
    this.shakeTime = 0;
    this.hitStopFrames = 0;
  }

  public addShake(amount: number): void {
    this.trauma = clamp(this.trauma + amount * this.shakeIntensityMultiplier, 0, 1);
  }

  public triggerHitStop(frames = 3): void {
    if (!this.hitStopEnabled) return;
    this.hitStopFrames = Math.max(this.hitStopFrames, Math.round(frames));
  }

  public consumeHitStop(): boolean {
    if (this.hitStopFrames > 0) {
      this.hitStopFrames -= 1;
      return true;
    }
    return false;
  }

  public getShakeOffset(): { ox: number; oy: number; rot: number } {
    if (this.trauma <= 0.001) {
      return { ox: 0, oy: 0, rot: 0 };
    }
    const shake = this.trauma * this.trauma;
    const maxPx = 22 * shake;
    const maxRot = 0.025 * shake;
    return {
      ox: Math.sin(this.shakeTime * 71.3) * maxPx,
      oy: Math.cos(this.shakeTime * 89.7) * maxPx,
      rot: Math.sin(this.shakeTime * 53.1) * maxRot,
    };
  }

  public spawnParticle(spec: {
    kind: ParticleKind;
    x: number;
    y: number;
    vx: number;
    vy: number;
    size: number;
    color: string;
    life?: number;
    gravity?: number;
  }): void {
    if (this.densityMultiplier <= 0) {
      return;
    }
    for (let i = 0; i < this.particles.length; i += 1) {
      const p = this.particles[i]!;
      if (!p.active) {
        p.active = true;
        p.kind = spec.kind;
        p.x = spec.x;
        p.y = spec.y;
        p.vx = spec.vx;
        p.vy = spec.vy;
        p.size = spec.size;
        p.color = spec.color;
        p.maxLife = spec.life ?? 0.65;
        p.life = p.maxLife;
        p.rotation = this.rng.range(0, Math.PI * 2);
        p.vRot = this.rng.range(-8, 8);
        p.gravity = spec.gravity ?? (spec.kind === 'smoke_cloud' || spec.kind === 'flame' ? -120 : 520);
        return;
      }
    }
  }

  public emitBurst(
    kind: ParticleKind,
    x: number,
    y: number,
    count: number,
    color: string,
    speedMin = 120,
    speedMax = 420,
    size = 8,
  ): void {
    const scaledCount = Math.round(count * clamp(this.densityMultiplier, 0, 2));
    if (scaledCount <= 0) return;

    if (kind === 'shockwave_ring') {
      this.spawnParticle({
        kind,
        x,
        y,
        vx: 0,
        vy: 0,
        size: Math.max(12, size),
        color,
        life: 0.42,
        gravity: 0,
      });
      return;
    }

    for (let i = 0; i < scaledCount; i += 1) {
      const a = this.rng.range(0, Math.PI * 2);
      const sp = this.rng.range(speedMin, speedMax);
      this.spawnParticle({
        kind,
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - (kind === 'confetti' ? 180 : 40),
        size: size * this.rng.range(0.65, 1.35),
        color:
          kind === 'confetti'
            ? this.rng.pick(['#FF3B5C', '#FFD166', '#4AE8C6', '#38BDF8', '#A855F7'])
            : color,
        life: this.rng.range(0.38, 0.92),
      });
    }
  }

  public spawnPopup(
    text: string,
    x: number,
    y: number,
    options?: {
      color?: string;
      strokeColor?: string;
      fontSize?: number;
      life?: number;
    },
  ): void {
    if (this.popups.length >= MAX_POPUPS) {
      this.popups.shift();
    }
    this.popups.push({
      text,
      x,
      y,
      vy: -115,
      color: options?.color ?? '#FFFFFF',
      strokeColor: options?.strokeColor ?? '#0B0C10',
      fontSize: options?.fontSize ?? 44,
      life: options?.life ?? 0.85,
      maxLife: options?.life ?? 0.85,
    });
  }

  public getActiveParticleCount(): number {
    let c = 0;
    for (const p of this.particles) {
      if (p.active) c += 1;
    }
    return c;
  }

  public getPopupCount(): number {
    return this.popups.length;
  }

  public update(dt: number): void {
    this.shakeTime += dt;
    this.trauma = Math.max(0, this.trauma - dt * 2.4);

    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      if (p.kind === 'shockwave_ring') {
        p.size += dt * 420;
      } else {
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rotation += p.vRot * dt;
      }
    }

    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const pop = this.popups[i]!;
      pop.life -= dt;
      if (pop.life <= 0) {
        this.popups.splice(i, 1);
        continue;
      }
      pop.y += pop.vy * dt;
      pop.vy *= Math.pow(0.18, dt);
    }
  }

  public renderParticles(ctx: Canvas2DLike): void {
    ctx.save();
    for (const p of this.particles) {
      if (!p.active) continue;
      const t = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = t;
      ctx.translate(p.x, p.y);

      if (p.kind === 'shockwave_ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(2, 10 * t);
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'broken_heart') {
        ctx.rotate(p.rotation);
        drawHeart(ctx, p.size * 1.4, 2, p.color, true);
      } else if (p.kind === 'sweat_drop' || p.kind === 'tear_drop') {
        ctx.rotate(Math.atan2(p.vy, p.vx) - Math.PI / 2);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#0B0C10';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.quadraticCurveTo(p.size * 0.7, p.size * 0.2, 0, p.size);
        ctx.quadraticCurveTo(-p.size * 0.7, p.size * 0.2, 0, -p.size);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'smoke_cloud') {
        ctx.fillStyle = hexToRgba(p.color, t * 0.8);
        ctx.strokeStyle = hexToRgba('#0B0C10', t * 0.7);
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * (1.5 - t * 0.5), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'confetti' || p.kind === 'shard' || p.kind === 'ice') {
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = '#0B0C10';
        ctx.lineWidth = 1.6;
        ctx.fillRect(-p.size * 0.6, -p.size * 0.35, p.size * 1.2, p.size * 0.7);
        ctx.strokeRect(-p.size * 0.6, -p.size * 0.35, p.size * 1.2, p.size * 0.7);
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(1.5, p.size * t), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  public renderPopups(ctx: Canvas2DLike): void {
    for (const pop of this.popups) {
      const progress = 1 - clamp(pop.life / pop.maxLife, 0, 1);
      const scale = progress < 0.2 ? evaluateEasing('easeOutBack', progress / 0.2) : 1;
      const alpha = progress > 0.72 ? clamp((1 - progress) / 0.28, 0, 1) : 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(pop.x, pop.y);
      ctx.scale(scale, scale);
      drawOutlinedText(ctx, pop.text, 0, 0, {
        font: buildCanvasFont('display', pop.fontSize, 800),
        fillStyle: pop.color,
        strokeStyle: pop.strokeColor,
        lineWidth: Math.max(5, pop.fontSize * 0.18),
        extrudeOffsetY: Math.max(3, pop.fontSize * 0.08),
      });
      ctx.restore();
    }
  }
}
