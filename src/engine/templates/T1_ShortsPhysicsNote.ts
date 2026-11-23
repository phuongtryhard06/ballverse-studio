import { AudioEventLedger } from '../AudioEngine';
import { DirectorCamera, drawStarfield, formatCharacterDisplayName, renderHud } from '../CameraAndHUD';
import { CharacterRig } from '../CharacterRig';
import { DEFAULT_DESIGN_TOKENS } from '../designTokens';
import { buildCanvasFont } from '../fonts';
import { JuiceSystem, SubStepCircleWorld, type SimCircleBody } from '../PhysicsJuice';
import { createSeededRandom, hashSeed } from '../prng';
import type {
  AudioEvent,
  Canvas2DLike,
  DesignTokens,
  EpisodeConfig,
  EpisodeMetadata,
  RenderOptions,
  SeededRandom,
  SimulationEngine,
} from '../types';
import { FORMAT_DIMENSIONS } from '../types';
import { clamp, drawOutlinedText, hexToRgba } from '../utils/draw';
import { buildEpisodeMetadata } from '../validation';

interface NormalizedT1 {
  variant: 'grow_on_miss' | 'multiply_on_hit' | 'gravity_jump';
  cageShape: 'circle' | 'polygon';
  cageSides: number;
  cageRotationSpeed: number;
  cageRadiusRatio: number;
  growthFactor: number; // e.g. 0.115
  multiplyFactor: 2 | 3;
  gravity: number;
  restitution: number;
  initialSpeed: number;
  maxBodies: number;
  shatterAtProgress: number;
  counterLabel: string;
  subSteps: number;
  climaxTitle: string;
  speedMul: number;
  particleDensity: number;
}

interface GhostDodgeRing {
  x: number;
  y: number;
  r: number;
  alpha: number;
}

function normalizeT1Params(config: EpisodeConfig): NormalizedT1 {
  const p = config.params as Record<string, unknown>;
  const rawGrowth =
    typeof p.growthRate === 'number'
      ? p.growthRate
      : typeof p.growthRatePercent === 'number'
        ? p.growthRatePercent / 100
        : 0.115;
  const variant =
    p.variant === 'multiply_on_hit' || p.variant === 'gravity_jump' ? p.variant : 'grow_on_miss';
  const cageSides = typeof p.cageSides === 'number' ? clamp(Math.round(p.cageSides), 3, 24) : 12;
  const cageShape =
    p.cageShape === 'polygon' || (p.cageShape !== 'circle' && cageSides <= 10) ? 'polygon' : 'circle';
  return {
    variant,
    cageShape,
    cageSides,
    cageRotationSpeed: typeof p.cageRotationSpeed === 'number' ? p.cageRotationSpeed : 0.75,
    cageRadiusRatio: typeof p.cageRadiusRatio === 'number' ? clamp(p.cageRadiusRatio, 0.28, 0.44) : 0.37,
    growthFactor: clamp(rawGrowth, 0.02, 0.4),
    multiplyFactor: p.multiplyFactor === 3 ? 3 : 2,
    gravity: typeof p.gravity === 'number' ? p.gravity : 920,
    restitution: typeof p.restitution === 'number' ? clamp(p.restitution, 0.75, 1.04) : 0.98,
    initialSpeed: typeof p.initialSpeed === 'number' ? p.initialSpeed : 760,
    maxBodies:
      typeof p.maxActiveBodies === 'number'
        ? p.maxActiveBodies
        : typeof p.maxPhysicsBodies === 'number'
          ? p.maxPhysicsBodies
          : 120,
    shatterAtProgress: typeof p.shatterAtProgress === 'number' ? clamp(p.shatterAtProgress, 0.65, 0.96) : 0.85,
    counterLabel: typeof p.counterLabel === 'string' ? p.counterLabel : 'DODGES',
    subSteps: typeof p.subSteps === 'number' ? clamp(Math.round(p.subSteps), 4, 8) : 6,
    climaxTitle: typeof p.climaxTitle === 'string' ? p.climaxTitle : 'CAGE SHATTERED!',
    speedMul:
      typeof p.speedMultiplier === 'number'
        ? clamp(p.speedMultiplier, 0.4, 2.5)
        : clamp(config.simulation?.speedMultiplier ?? 1.0, 0.4, 2.5),
    particleDensity:
      typeof p.particleDensity === 'number'
        ? clamp(p.particleDensity, 0, 2)
        : clamp(config.simulation?.particleDensity ?? 1.0, 0, 2),
  };
}

export class T1ShortsPhysicsNoteEngine implements SimulationEngine {
  public readonly templateId = 'T1_ShortsPhysicsNote' as const;
  private config!: EpisodeConfig;
  private tokens: DesignTokens = DEFAULT_DESIGN_TOKENS;
  private params!: NormalizedT1;

  private rng!: SeededRandom;
  private world!: SubStepCircleWorld;
  private juice!: JuiceSystem;
  private camera = new DirectorCamera();
  private audio = new AudioEventLedger();

  private heroRig!: CharacterRig;
  private villainRig!: CharacterRig;
  private heroBody!: SimCircleBody;
  private villainBody!: SimCircleBody;

  private frameIndex = 0;
  private totalFrames = 150;
  private noteIndex = 0;
  private dodgeCount = 0;
  private villainScaleMultiplier = 1.0;
  private initialVillainRadius = 38;
  private ghostRings: GhostDodgeRing[] = [];
  private shatterBannerAlpha = 0;
  private arenaW = 1080;
  private arenaH = 1920;

  public init(seed: number, config: EpisodeConfig, designTokens: DesignTokens = DEFAULT_DESIGN_TOKENS): void {
    this.config = config;
    this.tokens = designTokens;
    this.params = normalizeT1Params(config);
    this.rng = createSeededRandom(seed);
    this.audio.clear();
    this.frameIndex = 0;
    this.totalFrames = Math.max(1, Math.round(config.durationSec * config.fps));
    this.noteIndex = 0;
    this.dodgeCount = 0;
    this.villainScaleMultiplier = 1.0;
    this.ghostRings = [];
    this.shatterBannerAlpha = 0;

    const dims = FORMAT_DIMENSIONS[config.format];
    this.arenaW = dims.width;
    this.arenaH = dims.height;

    const minDim = Math.min(dims.width, dims.height);
    const cageRadius =
      config.format === '9:16'
        ? Math.min(minDim * 0.315, dims.height * 0.19)
        : minDim * this.params.cageRadiusRatio;
    const cageCenterX = dims.width * 0.5;
    const cageCenterY = config.format === '9:16' ? dims.height * 0.51 : dims.height * 0.54;

    this.world = new SubStepCircleWorld(
      {
        centerX: cageCenterX,
        centerY: cageCenterY,
        radius: cageRadius,
        shape: this.params.cageShape,
        sides: this.params.cageSides,
        rotation: 0,
        rotationSpeed: this.params.cageRotationSpeed,
        shattered: false,
      },
      this.params.gravity,
      this.params.subSteps,
    );

    this.juice = new JuiceSystem(hashSeed(seed, 't1_juice'));
    this.juice.densityMultiplier = this.params.particleDensity;
    this.juice.shakeIntensityMultiplier = config.simulation?.screenShakeIntensity ?? 1.0;
    this.juice.hitStopEnabled = config.simulation?.hitStopEnabled ?? true;
    this.camera.reset(0, 0, 1);

    this.heroRig = new CharacterRig(config.characters.hero, hashSeed(seed, 'hero'), designTokens);
    this.villainRig = new CharacterRig(config.characters.villain, hashSeed(seed, 'villain'), designTokens);
    this.heroRig.setExpression('happy', true);
    this.villainRig.setExpression('evil', true);

    const baseHeroR = Math.round(cageRadius * 0.115);
    this.initialVillainRadius = Math.round(cageRadius * 0.125);

    const angleH = this.rng.range(0.3, 1.1);
    const angleV = this.rng.range(2.2, 3.0);
    const sp = this.params.initialSpeed;

    this.heroBody = this.world.addBody({
      tag: 'hero',
      x: cageCenterX - cageRadius * 0.35,
      y: cageCenterY - cageRadius * 0.18,
      vx: Math.cos(angleH) * sp,
      vy: Math.sin(angleH) * sp - 180,
      radius: baseHeroR,
      restitution: this.params.restitution,
    });

    this.villainBody = this.world.addBody({
      tag: 'villain',
      x: cageCenterX + cageRadius * 0.32,
      y: cageCenterY - cageRadius * 0.22,
      vx: Math.cos(angleV) * sp * 1.08,
      vy: Math.sin(angleV) * sp - 140,
      radius: this.initialVillainRadius,
      restitution: this.params.restitution,
    });

    this.audio.recordBgmMood(0, config.audio.bgmMood ?? 'playful');
  }

  public step(dt: number): void {
    const scaledDt = dt * this.params.speedMul;
    const progress = clamp(this.frameIndex / Math.max(1, this.totalFrames), 0, 1);

    if (this.juice.consumeHitStop()) {
      this.juice.update(dt * 0.35);
      this.camera.update(dt);
      this.frameIndex += 1;
      return;
    }

    // Trigger dramatic cage shatter near climax!
    if (!this.world.cage.shattered && progress >= this.params.shatterAtProgress) {
      this.world.cage.shattered = true;
      this.shatterBannerAlpha = 1;
      this.juice.addShake(0.85);
      this.juice.triggerHitStop(this.tokens.pacing.defaultHitStopFrames);
      this.camera.triggerPunchZoom(0.16);
      this.audio.recordSfx(this.frameIndex, 'explosion', { gain: 0.95 });
      this.audio.recordSfx(this.frameIndex + 6, 'victory_jingle', { gain: 0.9 });
      this.audio.recordBgmMood(this.frameIndex, 'karma');
      this.heroRig.setExpression('happy');
      this.villainRig.setExpression('dizzy');

      // Shatter ring shards all around the cage perimeter
      const shards = 36;
      for (let i = 0; i < shards; i += 1) {
        const a = (i / shards) * Math.PI * 2;
        const sx = this.world.cage.centerX + Math.cos(a) * this.world.cage.radius;
        const sy = this.world.cage.centerY + Math.sin(a) * this.world.cage.radius;
        this.juice.spawnParticle({
          kind: 'shard',
          x: sx,
          y: sy,
          vx: Math.cos(a) * this.rng.range(240, 620),
          vy: Math.sin(a) * this.rng.range(240, 620) - 120,
          size: this.rng.range(10, 20),
          color: i % 2 === 0 ? '#FFFFFF' : this.config.characters.villain.palette.glowRimStrokeColor ?? '#FF2A7A',
          life: this.rng.range(0.7, 1.3),
        });
      }
      this.juice.emitBurst(
        'shockwave_ring',
        this.world.cage.centerX,
        this.world.cage.centerY,
        1,
        '#FFFFFF',
        0,
        0,
        this.world.cage.radius * 0.45,
      );
      this.juice.spawnPopup(
        this.params.climaxTitle,
        this.world.cage.centerX,
        this.world.cage.centerY - 40,
        { color: '#FEE364', fontSize: 56, life: 1.4 },
      );
    }

    const hits = this.world.step(scaledDt);
    let wallHitsThisFrame = 0;

    for (const hit of hits) {
      if (hit.kind === 'wall') {
        wallHitsThisFrame += 1;
        const pan = clamp((hit.pointX - this.arenaW / 2) / (this.arenaW * 0.45), -0.85, 0.85);
        if (wallHitsThisFrame <= 2) {
          this.audio.recordNote(
            this.frameIndex,
            this.config.audio.scale,
            this.noteIndex++,
            this.config.audio.instrument,
            { gain: 0.82, pan },
          );
        }

        if (hit.bodyA === this.heroBody) {
          this.heroRig.triggerImpactSquash(hit.nx, hit.ny, 0.24);
          this.juice.emitBurst(
            'spark',
            hit.pointX,
            hit.pointY,
            6,
            this.config.characters.hero.palette.bodyMid,
            100,
            320,
            6,
          );
          if (this.ghostRings.length < 18) {
            this.ghostRings.push({
              x: hit.bodyA.x,
              y: hit.bodyA.y,
              r: hit.bodyA.radius * 0.9,
              alpha: 0.55,
            });
          }
          if (this.params.variant === 'multiply_on_hit') {
            this.world.multiplyBody(this.heroBody, this.params.multiplyFactor, this.params.maxBodies, this.rng);
            this.dodgeCount = this.world.logicalCount;
            if (wallHitsThisFrame === 1) {
              this.juice.spawnPopup(
                `x${this.params.multiplyFactor}!`,
                hit.bodyA.x,
                hit.bodyA.y - hit.bodyA.radius - 16,
                { color: '#4AE8C6', fontSize: 40, life: 0.55 },
              );
            }
          } else {
            this.dodgeCount += 1;
            if (this.dodgeCount % 2 === 1) {
              this.juice.spawnPopup('BONK', hit.bodyA.x, hit.bodyA.y - hit.bodyA.radius - 18, {
                color: '#FFFFFF',
                fontSize: 34,
                life: 0.48,
              });
            }
          }
        } else if (hit.bodyA === this.villainBody) {
          this.villainRig.triggerImpactSquash(hit.nx, hit.ny, 0.26);
          this.juice.addShake(0.16);
          this.juice.emitBurst(
            'spark',
            hit.pointX,
            hit.pointY,
            8,
            this.config.characters.villain.palette.glowColor ?? '#FF006E',
            120,
            360,
            7,
          );

          if (this.params.variant === 'grow_on_miss') {
            const maxVillainR = this.world.cage.radius * 0.72;
            const nextR = Math.min(maxVillainR, this.villainBody.radius * (1 + this.params.growthFactor));
            this.villainBody.radius = nextR;
            this.villainBody.mass = nextR * nextR * 0.012;
            this.villainScaleMultiplier = nextR / Math.max(1, this.initialVillainRadius);
            this.dodgeCount += 1;

            const word =
              this.villainScaleMultiplier > 3.2
                ? 'ALMOST!'
                : this.dodgeCount % 2 === 0
                  ? 'WHIFF'
                  : 'MISSED';
            this.juice.spawnPopup(
              word,
              hit.bodyA.x,
              hit.bodyA.y - hit.bodyA.radius - 20,
              {
                color: word === 'ALMOST!' ? '#FF3B5C' : '#FFFFFF',
                fontSize: word === 'ALMOST!' ? 52 : 38,
                life: 0.58,
              },
            );
            if (this.dodgeCount % 3 === 0) {
              this.audio.recordVoice(
                this.frameIndex,
                'angry_growl',
                this.config.characters.villain.voiceProfile.basePitchHz,
              );
            }
          }
        }
      } else if (hit.kind === 'pair') {
        if (
          (hit.bodyA === this.heroBody && hit.bodyB === this.villainBody) ||
          (hit.bodyA === this.villainBody && hit.bodyB === this.heroBody)
        ) {
          this.heroRig.triggerImpactSquash(hit.nx, hit.ny, 0.32);
          this.villainRig.triggerImpactSquash(-hit.nx, -hit.ny, 0.25);
          this.juice.addShake(0.28);
          this.camera.triggerPunchZoom(0.08);
          this.audio.recordSfx(this.frameIndex, 'boing', { gain: 0.85, pitchMul: 1.15 });
          this.audio.recordVoice(
            this.frameIndex,
            'panic_gasp',
            this.config.characters.hero.voiceProfile.basePitchHz,
          );
          this.juice.emitBurst('shockwave_ring', hit.pointX, hit.pointY, 1, '#FFE66D', 0, 0, 26);
          this.juice.spawnPopup('CLOSE!', hit.pointX, hit.pointY - 30, {
            color: '#FFE66D',
            fontSize: 44,
            life: 0.55,
          });
        }
      }
    }

    // Dynamic expressions based on proximity & scale
    if (!this.world.cage.shattered) {
      const dist = Math.hypot(this.villainBody.x - this.heroBody.x, this.villainBody.y - this.heroBody.y);
      const dangerThreshold = this.heroBody.radius + this.villainBody.radius + 95;
      if (dist < dangerThreshold) {
        this.heroRig.setExpression('surprised');
        this.villainRig.setExpression('angry');
      } else if (this.villainScaleMultiplier > 2.4) {
        this.heroRig.setExpression('panic');
        this.villainRig.setExpression('evil');
      } else {
        this.heroRig.setExpression('happy');
        this.villainRig.setExpression(progress > 0.45 ? 'angry' : 'evil');
      }
      if (progress > 0.55 && this.frameIndex === Math.round(this.totalFrames * 0.55)) {
        this.audio.recordBgmMood(this.frameIndex, 'intense');
      }
    }

    // Update rigs & drain reactive sweat/crumb particles into juice pool
    this.heroRig.update(dt, { x: this.heroBody.x, y: this.heroBody.y }, this.heroBody.radius, {
      vx: this.heroBody.vx,
      vy: this.heroBody.vy,
      lookAt: { x: this.villainBody.x, y: this.villainBody.y },
    });
    this.villainRig.update(dt, { x: this.villainBody.x, y: this.villainBody.y }, this.villainBody.radius, {
      vx: this.villainBody.vx,
      vy: this.villainBody.vy,
      lookAt: { x: this.heroBody.x, y: this.heroBody.y },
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

    // 1. Pitch-dark high-contrast arena background (matches M2tgdgm_h3c!)
    ctx.fillStyle = '#07080F';
    ctx.fillRect(0, 0, width, height);
    drawStarfield(ctx, width, height, timeSec, 42);

    ctx.save();
    this.camera.applyTransform(ctx, width, height, this.juice.getShakeOffset());

    // 2. Ghost dodge rings left behind inside cage
    for (const gr of this.ghostRings) {
      ctx.save();
      ctx.strokeStyle = hexToRgba(this.config.characters.hero.palette.bodyMid, gr.alpha * 0.55);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(gr.x, gr.y, gr.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Glowing Rotating Arena Cage (circle or polygon) with progressive cracks!
    if (!this.world.cage.shattered) {
      const crackProgress = clamp(progress / this.params.shatterAtProgress, 0, 1);
      ctx.save();
      ctx.shadowColor = crackProgress > 0.65 ? '#FF2A7A' : '#FFFFFF';
      ctx.shadowBlur = 18 + crackProgress * 18;
      ctx.strokeStyle = crackProgress > 0.78 ? '#FFE66D' : '#F8FAFC';
      ctx.lineWidth = 8;

      if (this.world.cage.shape === 'polygon') {
        const verts = this.world.getPolygonVertices();
        ctx.beginPath();
        verts.forEach((v, idx) => {
          if (idx === 0) ctx.moveTo(v.x, v.y);
          else ctx.lineTo(v.x, v.y);
        });
        ctx.closePath();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(this.world.cage.centerX, this.world.cage.centerY, this.world.cage.radius, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4. Trails + Clones + Hero + Villain
    this.heroRig.renderTrail(ctx);
    this.villainRig.renderTrail(ctx);

    for (const b of this.world.bodies) {
      if (!b.alive) continue;
      if (b === this.heroBody) {
        this.heroRig.render(ctx, { x: b.x, y: b.y, radius: b.radius });
      } else if (b === this.villainBody) {
        this.villainRig.render(ctx, {
          x: b.x,
          y: b.y,
          radius: b.radius,
          crackProgress: this.villainScaleMultiplier > 2 ? clamp((this.villainScaleMultiplier - 2) / 3, 0, 0.9) : 0,
        });
        if (this.params.variant === 'grow_on_miss') {
          drawOutlinedText(ctx, `x${this.villainScaleMultiplier.toFixed(2)}`, b.x, b.y + b.radius + 26, {
            font: buildCanvasFont('hud', 26, 800),
            fillStyle: '#FFFFFF',
            strokeStyle: '#0B0C10',
            lineWidth: 5,
          });
        }
      } else {
        this.heroRig.render(ctx, {
          x: b.x,
          y: b.y,
          radius: b.radius,
          overrideExpression: 'happy',
        });
      }
    }

    // 5. Particles & Comic Impact Popups
    this.juice.renderParticles(ctx);
    this.juice.renderPopups(ctx);
    ctx.restore();

    // 6. Signature Survival Timer below cage (cleanly separated from cage rim & CTA!)
    const timerY =
      this.config.format === '9:16'
        ? this.world.cage.centerY + this.world.cage.radius + 95
        : height * 0.89;
    const heroName = formatCharacterDisplayName(this.config.characters.hero);
    drawOutlinedText(ctx, `${heroName} SURVIVED`, width * 0.5, timerY - 34, {
      font: buildCanvasFont('hud', 22, 800),
      fillStyle: '#CBD5E1',
      strokeStyle: '#0B0C10',
      lineWidth: 5,
    });
    drawOutlinedText(ctx, `${timeSec.toFixed(2)}s`, width * 0.5, timerY + 12, {
      font: buildCanvasFont('display', 56, 800),
      fillStyle: '#FFFFFF',
      strokeStyle: '#0B0C10',
      lineWidth: 8,
    });

    // 7. Safe-Zone Adaptive HUD
    const subtext =
      this.world.cage.shattered
        ? this.params.climaxTitle
        : progress > 0.65
          ? 'ONE MORE...'
          : `${formatCharacterDisplayName(this.config.characters.villain)} IS GETTING FASTER`;

    renderHud(
      ctx,
      {
        format: this.config.format,
        width,
        height,
        hookText: this.config.hookText,
        hookSubtext: subtext,
        counterLabel: this.params.counterLabel,
        counterValue: this.dodgeCount.toLocaleString('en-US'),
        progress:
          this.config.format === '16:9'
            ? {
                value: progress,
                heroColor: this.config.characters.hero.palette.bodyMid,
              }
            : undefined,
        ctaText: this.world.cage.shattered ? this.config.ctaText : undefined,
        showSafeZones: options?.showSafeZones,
        timeSec,
      },
      this.tokens,
    );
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
