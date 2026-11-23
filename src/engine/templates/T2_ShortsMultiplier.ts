import { AudioEventLedger } from '../AudioEngine';
import { DirectorCamera, drawVerticalGradientBg, renderHud } from '../CameraAndHUD';
import { CharacterRig } from '../CharacterRig';
import type { BeatStageAction, StoryBeatSpec } from '../data/seedpitBlueprints';
import { DEFAULT_DESIGN_TOKENS } from '../designTokens';
import { JuiceSystem, evaluateEasing } from '../PhysicsJuice';
import { createSeededRandom, hashSeed } from '../prng';
import {
  drawContactShadow,
  drawSceneryBackground,
  drawSceneryForeground,
  SCENERY_THEMES,
  SCENERY_VARIANTS,
} from '../SceneryEngine';
import type {
  AudioEvent,
  Canvas2DLike,
  DesignTokens,
  EpisodeConfig,
  EpisodeMetadata,
  ExpressionState,
  RenderOptions,
  SceneryTheme,
  SceneryVariant,
  SeededRandom,
  SimulationEngine,
  WeaponId,
} from '../types';
import { FORMAT_DIMENSIONS } from '../types';
import { clamp, lerp } from '../utils/draw';
import { buildEpisodeMetadata } from '../validation';
import { drawProp } from '../VectorProps';
import { computeCameraBleedPx } from './beatChoreography';

interface SwarmBall {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

interface NormalizedTier {
  name: string;
  weapon: WeaponId;
  targetCount: number;
  villainExpression: ExpressionState;
  heroExpression: ExpressionState;
  scenery?: SceneryTheme;
  variant?: SceneryVariant;
  stageAction?: BeatStageAction;
  beatSpec?: StoryBeatSpec;
}

interface NormalizedT2 {
  ruleLabel: string;
  multiplyFactor: number;
  tiers: NormalizedTier[];
  maxVisualBodies: number;
  counterLabel: string;
  particleDensity: number;
  scenery: SceneryTheme;
  variant?: SceneryVariant;
}

function isSceneryTheme(val: unknown): val is SceneryTheme {
  return typeof val === 'string' && (SCENERY_THEMES as readonly string[]).includes(val);
}

function isSceneryVariant(val: unknown): val is SceneryVariant {
  return typeof val === 'string' && (SCENERY_VARIANTS as readonly string[]).includes(val);
}

const DEFAULT_WEAPONS: WeaponId[] = [
  'knife',
  'hammer',
  'trap',
  'bomb',
  'missile',
  'laser_beam',
  'mini_sun',
];

function normalizeT2Params(config: EpisodeConfig): NormalizedT2 {
  const p = config.params as Record<string, unknown>;
  const multiplyFactor = typeof p.multiplyFactor === 'number' ? Math.max(2, Math.round(p.multiplyFactor)) : 2;
  const maxVisualBodies = clamp(
    typeof p.maxVisualBodies === 'number'
      ? p.maxVisualBodies
      : typeof p.maxActiveBodies === 'number'
        ? p.maxActiveBodies
        : 180,
    24,
    240,
  );

  let tiers: NormalizedTier[] = [];
  if (Array.isArray(p.tiers) && p.tiers.length > 0) {
    tiers = p.tiers.map((raw, idx) => {
      const r = raw as Record<string, unknown>;
      return {
        name: typeof r.name === 'string' ? r.name : `TIER ${idx + 1}`,
        weapon: (typeof r.weapon === 'string' ? r.weapon : DEFAULT_WEAPONS[idx % DEFAULT_WEAPONS.length]!) as WeaponId,
        targetCount: typeof r.targetCount === 'number' ? r.targetCount : Math.pow(multiplyFactor, idx + 1),
        villainExpression: (typeof r.villainExpression === 'string' ? r.villainExpression : idx > 3 ? 'panic' : 'evil') as ExpressionState,
        heroExpression: (typeof r.heroExpression === 'string' ? r.heroExpression : 'happy') as ExpressionState,
        scenery: isSceneryTheme(r.scenery) ? r.scenery : undefined,
        variant: isSceneryVariant(r.variant) ? r.variant : undefined,
        stageAction: typeof r.stageAction === 'string' ? (r.stageAction as BeatStageAction) : undefined,
        beatSpec: (typeof r.beatSpec === 'object' && r.beatSpec !== null ? r.beatSpec : undefined) as StoryBeatSpec | undefined,
      };
    });
  } else {
    const weapons: WeaponId[] = Array.isArray(p.weapons) && p.weapons.length > 0
      ? (p.weapons as WeaponId[])
      : DEFAULT_WEAPONS;
    const targetCounter = typeof p.targetCounter === 'number' ? p.targetCounter : 1_000_000;
    tiers = weapons.map((w, idx) => {
      const frac = (idx + 1) / weapons.length;
      const count = Math.round(Math.pow(targetCounter, frac));
      return {
        name: w.replace(/_/g, ' ').toUpperCase(),
        weapon: w,
        targetCount: Math.max(multiplyFactor, count),
        villainExpression: idx < 2 ? 'evil' : idx < 4 ? 'angry' : 'panic',
        heroExpression: 'happy',
      };
    });
  }

  const scenery = isSceneryTheme(p.scenery) ? p.scenery : 'concrete_vault';
  const variant = isSceneryVariant(p.variant)
    ? p.variant
    : !isSceneryTheme(p.scenery)
      ? 'brick_workshop'
      : undefined;

  return {
    ruleLabel: typeof p.ruleLabel === 'string' ? p.ruleLabel : `EVERY HIT = x${multiplyFactor}`,
    multiplyFactor,
    tiers,
    maxVisualBodies,
    counterLabel: typeof p.counterLabel === 'string' ? p.counterLabel : `${config.characters.hero.name.toUpperCase()} COUNT`,
    particleDensity:
      typeof p.particleDensity === 'number'
        ? clamp(p.particleDensity, 0, 2)
        : clamp(config.simulation?.particleDensity ?? 1.0, 0, 2),
    scenery,
    variant,
  };
}

export class T2ShortsMultiplierEngine implements SimulationEngine {
  public readonly templateId = 'T2_ShortsMultiplier' as const;
  private config!: EpisodeConfig;
  private tokens: DesignTokens = DEFAULT_DESIGN_TOKENS;
  private params!: NormalizedT2;

  private rng!: SeededRandom;
  private juice!: JuiceSystem;
  private camera = new DirectorCamera();
  private audio = new AudioEventLedger();
  private heroRig!: CharacterRig;
  private villainRig!: CharacterRig;

  private frameIndex = 0;
  private totalFrames = 150;
  private arenaW = 1080;
  private arenaH = 1920;

  private swarm: SwarmBall[] = [];
  private logicalCount = 1;
  private lastTriggeredTier = -1;
  private villainX = 0;
  private villainRecoil = 0;
  private villainY = 0;
  private villainSquash = 1;
  private climaxTriggered = false;

  public init(seed: number, config: EpisodeConfig, designTokens: DesignTokens = DEFAULT_DESIGN_TOKENS): void {
    this.config = config;
    this.tokens = designTokens;
    this.params = normalizeT2Params(config);
    this.rng = createSeededRandom(seed);
    this.juice = new JuiceSystem(hashSeed(seed, 't2_juice'));
    this.juice.densityMultiplier = this.params.particleDensity;
    this.camera.reset();
    this.audio.clear();

    this.frameIndex = 0;
    this.totalFrames = Math.max(1, Math.round(config.durationSec * config.fps));
    const dims = FORMAT_DIMENSIONS[config.format];
    this.arenaW = dims.width;
    this.arenaH = dims.height;

    this.heroRig = new CharacterRig(config.characters.hero, hashSeed(seed, 'hero'), designTokens);
    this.villainRig = new CharacterRig(config.characters.villain, hashSeed(seed, 'villain'), designTokens);
    this.heroRig.setExpression('happy', true);
    this.villainRig.setExpression('evil', true);

    this.logicalCount = 1;
    this.lastTriggeredTier = -1;
    this.climaxTriggered = false;
    this.villainSquash = 1;
    this.villainX = dims.width * 0.74;
    this.villainRecoil = 0;
    this.villainY = dims.height * (config.format === '9:16' ? 0.56 : 0.68);

    this.swarm = [
      {
        x: dims.width * 0.45,
        y: dims.height * (config.format === '9:16' ? 0.55 : 0.66),
        vx: 120,
        vy: -140,
        r: config.format === '9:16' ? 54 : 58,
      },
    ];

    this.audio.recordBgmMood(0, 'scheming');
  }

  public step(dt: number): void {
    if (this.juice.consumeHitStop()) {
      this.juice.update(dt * 0.35);
      this.camera.update(dt);
      this.frameIndex += 1;
      return;
    }

    const progress = clamp(this.frameIndex / Math.max(1, this.totalFrames), 0, 1);
    const climaxStart = 0.84;
    const isClimax = progress >= climaxStart;
    const tiers = this.params.tiers;
    const tierFrac = clamp(progress / climaxStart, 0, 0.9999);
    const tierIdx = Math.min(tiers.length - 1, Math.floor(tierFrac * tiers.length));
    const tierLocalT = tierFrac * tiers.length - tierIdx;
    const tier = tiers[tierIdx]!;

    const floorY = this.arenaH * (this.config.format === '9:16' ? 0.64 : 0.8);
    const minX = this.arenaW * 0.1;
    const maxX = this.arenaW * 0.9;

    // Trigger weapon impact at 45% through each tier
    if (!isClimax && tierLocalT >= 0.45 && this.lastTriggeredTier < tierIdx) {
      this.lastTriggeredTier = tierIdx;
      this.logicalCount = Math.max(this.logicalCount * this.params.multiplyFactor, tier.targetCount);

      const desiredVisual = Math.min(
        this.params.maxVisualBodies,
        Math.max(2, Math.round(Math.pow(this.params.maxVisualBodies, (tierIdx + 1) / tiers.length))),
      );
      const shrinkR = clamp(54 - tierIdx * 4.5, 22, 54);
      while (this.swarm.length < desiredVisual) {
        const src = this.swarm[this.rng.int(0, this.swarm.length - 1)]!;
        const ang = this.rng.range(-Math.PI * 0.9, -Math.PI * 0.1);
        const sp = this.rng.range(240, 620);
        this.swarm.push({
          x: clamp(src.x + this.rng.range(-30, 30), minX + 20, maxX - 20),
          y: clamp(src.y + this.rng.range(-30, 10), this.arenaH * 0.3, floorY - 25),
          vx: Math.cos(ang) * sp,
          vy: Math.sin(ang) * sp,
          r: shrinkR * this.rng.range(0.85, 1.1),
        });
      }

      const impactX = this.arenaW * 0.45;
      const impactY = floorY - 90;
      const sfx =
        tier.weapon === 'knife'
          ? 'slice'
          : tier.weapon === 'laser_beam'
            ? 'laser_zap'
            : tier.weapon === 'bomb' || tier.weapon === 'missile' || tier.weapon === 'mini_sun'
              ? 'explosion'
              : 'metal_clang';

      this.audio.recordSfx(this.frameIndex, sfx, { gain: 0.9 });
      this.audio.recordNote(this.frameIndex + 2, this.config.audio.scale, tierIdx * 2, this.config.audio.instrument);
      if (tierIdx >= Math.floor(tiers.length / 2)) {
        this.audio.recordBgmMood(this.frameIndex, 'intense');
        this.audio.recordVoice(this.frameIndex + 4, 'panic_gasp', this.config.characters.villain.voiceProfile.basePitchHz);
      }

      this.juice.addShake(0.25 + tierIdx * 0.08);
      this.juice.triggerHitStop(2);
      this.camera.triggerPunchZoom(0.08 + tierIdx * 0.015);
      this.juice.emitBurst('spark', impactX, impactY, 16, '#FFD166', 150, 520, 8);
      this.juice.emitBurst('smoke_cloud', impactX, impactY, 8, '#E2E8F0', 80, 260, 22);
      this.juice.spawnPopup(
        `${this.logicalCount.toLocaleString('en-US')}!`,
        impactX,
        impactY - 60,
        { color: '#FEE364', fontSize: 52, life: 0.65 },
      );
      this.villainRig.setExpression(tier.villainExpression);
      this.villainRig.triggerImpactSquash(-1, 0, 0.22);
      this.villainRecoil = Math.min(this.arenaW * 0.14, this.villainRecoil + 26 + tierIdx * 6);
      this.heroRig.setExpression(tier.heroExpression);
    }

    // Climax: Mega Swarm squashes Villain flat!
    if (isClimax && !this.climaxTriggered) {
      this.climaxTriggered = true;
      this.audio.recordSfx(this.frameIndex, 'explosion', { gain: 0.95 });
      this.audio.recordSfx(this.frameIndex + 8, 'victory_jingle', { gain: 0.9 });
      this.audio.recordBgmMood(this.frameIndex, 'karma');
      this.villainRig.setExpression('dizzy');
      this.villainRig.triggerImpactSquash(0, 1, 0.42);
      this.juice.addShake(0.8);
      this.juice.spawnPopup('OVERWHELMED!', this.arenaW * 0.5, floorY - 180, {
        color: '#FF3B5C',
        fontSize: 58,
        life: 1.2,
      });
    }

    if (isClimax) {
      const cT = clamp((progress - climaxStart) / (1 - climaxStart), 0, 1);
      this.villainSquash = lerp(1, 0.32, evaluateEasing('easeOutBounce', cT));
    }

    // Simulate bouncing swarm
    for (const b of this.swarm) {
      b.vy += 1050 * dt;
      if (isClimax) {
        const vxTarget = (this.villainX - b.x) * 3.5;
        b.vx = lerp(b.vx, vxTarget, dt * 4);
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y + b.r > floorY) {
        b.y = floorY - b.r;
        b.vy = -Math.abs(b.vy) * 0.76 - this.rng.range(80, 220);
      }
      if (b.x - b.r < minX) {
        b.x = minX + b.r;
        b.vx = Math.abs(b.vx) * 0.85;
      } else if (b.x + b.r > maxX) {
        b.x = maxX - b.r;
        b.vx = -Math.abs(b.vx) * 0.85;
      }
    }

    const lead = this.swarm[0]!;
    this.villainRecoil = Math.max(0, this.villainRecoil - dt * 28);
    const targetVillainX = clamp(
      this.arenaW * 0.72 + this.villainRecoil + (tierIdx / Math.max(1, tiers.length)) * this.arenaW * 0.1,
      this.arenaW * 0.66,
      this.arenaW * 0.88,
    );
    this.villainX = lerp(this.villainX, targetVillainX, clamp(dt * 7, 0, 1));
    this.villainY = floorY - 68 * this.villainSquash;
    this.camera.targetX = clamp((lead.x - this.arenaW * 0.5) * 0.14, -this.arenaW * 0.08, this.arenaW * 0.08);
    this.heroRig.update(dt, { x: lead.x, y: lead.y }, lead.r, {
      vx: lead.vx,
      vy: lead.vy,
      lookAt: { x: this.villainX, y: this.villainY },
    });
    this.villainRig.update(dt, { x: this.villainX, y: this.villainY }, 68, {
      lookAt: { x: lead.x, y: lead.y },
    });
    for (const rp of [...this.heroRig.drainParticles(), ...this.villainRig.drainParticles()]) {
      this.juice.spawnParticle(rp);
    }

    this.juice.update(dt);
    this.camera.update(dt);
    this.frameIndex += 1;
  }

  public render(ctx: Canvas2DLike, width: number, height: number, options?: RenderOptions): void {
    const timeSec = this.frameIndex / this.config.fps;
    const progress = clamp(this.frameIndex / Math.max(1, this.totalFrames), 0, 1);
    const climaxStart = 0.84;
    const tierFrac = clamp(progress / climaxStart, 0, 0.9999);
    const tierIdx = Math.min(this.params.tiers.length - 1, Math.floor(tierFrac * this.params.tiers.length));
    const tierLocalT = tierFrac * this.params.tiers.length - tierIdx;
    const tier = this.params.tiers[tierIdx]!;

    ctx.save();
    ctx.scale(width / this.arenaW, height / this.arenaH);
    const w = this.arenaW;
    const h = this.arenaH;

    // Safety backdrop behind camera shake
    drawVerticalGradientBg(ctx, w, h, '#13172A', '#090C18');

    ctx.save();
    this.camera.applyTransform(ctx, w, h, this.juice.getShakeOffset());

    const floorYRatio = this.config.format === '9:16' ? 0.64 : 0.8;
    const activeScenery = tier.scenery ?? this.params.scenery;
    const activeVariant =
      tier.variant ??
      (activeScenery === this.params.scenery ? this.params.variant : undefined);
    const bleedPx = computeCameraBleedPx(this.camera, w, h);
    const floorY = drawSceneryBackground(ctx, w, h, activeScenery, {
      timeSec,
      cameraX: this.camera.x,
      cameraY: this.camera.y,
      bleedPx,
      variant: activeVariant,
      floorYRatio,
      roomLabel: activeScenery === 'concrete_vault' ? 'WORKSHOP-01' : undefined,
      seed: this.config.seed + tierIdx * 17,
    });

    // Active Weapon descending / striking
    if (progress < climaxStart) {
      const strikeT = tierLocalT < 0.5 ? tierLocalT / 0.5 : 1 - (tierLocalT - 0.5) / 0.5;
      const wx = lerp(w * 0.72, w * 0.42, evaluateEasing('easeOutBack', strikeT));
      const wy = lerp(floorY - 340, floorY - 95, evaluateEasing('easeInOutCubic', strikeT));
      drawProp(ctx, tier.weapon, {
        x: wx,
        y: wy,
        size: this.config.format === '9:16' ? 150 : 175,
        rotation: -0.45 + strikeT * 0.65,
        timeSec,
        state: strikeT,
      });
    }

    // Contact shadows & Villain on right (recoils on hits, gets squashed during climax!)
    const villainX = this.villainX || w * 0.76;
    drawContactShadow(ctx, villainX, floorY, 68 * Math.max(0.6, this.villainSquash), 0);
    const lead = this.swarm[0];
    if (lead) {
      drawContactShadow(ctx, lead.x, floorY, lead.r, Math.max(0, floorY - lead.y - lead.r));
    }

    ctx.save();
    ctx.translate(villainX, floorY);
    ctx.scale(1 / Math.sqrt(this.villainSquash), this.villainSquash);
    this.villainRig.render(ctx, { x: 0, y: -68, radius: 68 });
    ctx.restore();

    // Hero Swarm (LOD: lead ball uses full rig, clones use fast vector balls with face)
    for (let i = this.swarm.length - 1; i >= 0; i -= 1) {
      const b = this.swarm[i]!;
      this.heroRig.render(ctx, {
        x: b.x,
        y: b.y,
        radius: b.r,
        overrideExpression: i === 0 ? undefined : 'happy',
      });
    }

    this.juice.renderParticles(ctx);
    this.juice.renderPopups(ctx);

    drawSceneryForeground(ctx, w, h, activeScenery, {
      timeSec,
      cameraX: this.camera.x,
      cameraY: this.camera.y,
      bleedPx,
      variant: activeVariant,
      floorYRatio,
      seed: this.config.seed + tierIdx * 17,
    });
    ctx.restore();

    renderHud(
      ctx,
      {
        format: this.config.format,
        width: w,
        height: h,
        hookText: this.config.hookText,
        hookSubtext: this.params.ruleLabel,
        levelBadgeText: `WEAPON ${tierIdx + 1}/${this.params.tiers.length}: ${tier.name}`,
        counterLabel: this.params.counterLabel,
        counterValue: this.logicalCount.toLocaleString('en-US'),
        progress: {
          value: progress,
          heroColor: this.config.characters.hero.palette.bodyMid,
        },
        ctaText: progress >= climaxStart ? this.config.ctaText : undefined,
        showSafeZones: options?.showSafeZones,
        timeSec,
      },
      this.tokens,
    );
    ctx.restore();
  }

  public drainAudioEvents(): AudioEvent[] {
    return this.audio.drain();
  }

  public getCurrentFrame(): number {
    return this.frameIndex;
  }

  public getTotalFrames(): number {
    return this.totalFrames;
  }

  public getMetadata(): EpisodeMetadata {
    return buildEpisodeMetadata(this.config, []);
  }
}
