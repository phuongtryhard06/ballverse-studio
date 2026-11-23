import { AudioEventLedger } from '../AudioEngine';
import {
  DirectorCamera,
  drawVerticalGradientBg,
  renderHud,
  renderSplitScreen,
} from '../CameraAndHUD';
import { CharacterRig } from '../CharacterRig';
import { DEFAULT_DESIGN_TOKENS } from '../designTokens';
import { buildCanvasFont } from '../fonts';
import { JuiceSystem, arcJumpVec2, evaluateEasing } from '../PhysicsJuice';
import { hashSeed } from '../prng';
import { drawContactShadow, drawSceneryBackground } from '../SceneryEngine';
import type {
  AudioEvent,
  Canvas2DLike,
  ChapterMarker,
  DesignTokens,
  EpisodeConfig,
  EpisodeMetadata,
  ExpressionState,
  PropId,
  RenderOptions,
  SceneryTheme,
  SimulationEngine,
  Vec2,
} from '../types';
import { FORMAT_DIMENSIONS } from '../types';
import { clamp, drawOutlinedText, hexToRgba } from '../utils/draw';
import { buildEpisodeMetadata } from '../validation';
import { drawProp } from '../VectorProps';

interface NormalizedStage {
  index: number;
  name: string;
  obstacleProp: PropId;
  solutionCaption: string;
  heroExpression: ExpressionState;
  villainReaction: ExpressionState;
  accentColor: string;
}

interface NormalizedT5 {
  theme: 'security_vault' | 'countries_world' | 'escape_rooms';
  overviewDurationSec: number;
  splitScreenEnabled: boolean;
  stages: NormalizedStage[];
  secretReveal: {
    title: string;
    prop: PropId;
    caption: string;
  };
  particleDensity: number;
}

const DEFAULT_STAGE_PROPS: PropId[] = [
  'laser_beam',
  'padlock',
  'security_camera',
  'trap',
  'wooden_crate',
  'vault_door',
];

const INDUSTRIAL_STAGE_THEMES: readonly SceneryTheme[] = [
  'concrete_vault',
  'laser_lab',
  'gravity_chamber',
  'furnace_boiler',
];

const WORLD_STAGE_THEMES: readonly SceneryTheme[] = [
  'sunny_village',
  'desert_pyramids',
  'ocean_harbor',
  'ancient_temple',
  'antarctica_ice',
  'night_yard',
  'neon_cyber_city',
  'volcano_lava',
];

function selectHeistScenery(
  theme: NormalizedT5['theme'],
  stageIdx: number,
  isOverview: boolean,
): SceneryTheme {
  if (theme === 'countries_world') {
    if (isOverview) return 'sunny_village';
    return WORLD_STAGE_THEMES[stageIdx % WORLD_STAGE_THEMES.length]!;
  }
  if (isOverview) return 'concrete_vault';
  return INDUSTRIAL_STAGE_THEMES[stageIdx % INDUSTRIAL_STAGE_THEMES.length]!;
}

function normalizeT5Params(config: EpisodeConfig): NormalizedT5 {
  const p = config.params as Record<string, unknown>;
  const theme =
    p.theme === 'countries_world'
      ? 'countries_world'
      : p.theme === 'escape_rooms'
        ? 'escape_rooms'
        : 'security_vault';
  const splitScreenEnabled =
    typeof p.splitScreenEnabled === 'boolean'
      ? p.splitScreenEnabled
      : typeof p.enableSplitScreen === 'boolean'
        ? p.enableSplitScreen
        : true;
  const overviewDurationSec = clamp(
    typeof p.overviewDurationSec === 'number'
      ? p.overviewDurationSec
      : config.durationSec >= 12
        ? 2.2
        : 0,
    0,
    Math.max(0, config.durationSec * 0.2),
  );

  const rawStages = Array.isArray(p.stages) ? (p.stages as Array<Record<string, unknown>>) : [];
  let stages: NormalizedStage[] = [];
  const accents = ['#38BDF8', '#F59E0B', '#A855F7', '#22C55E', '#EC2926', '#00E5FF'];

  if (rawStages.length > 0) {
    stages = rawStages.map((st, idx) => ({
      index:
        typeof st.stageNumber === 'number'
          ? st.stageNumber
          : typeof st.index === 'number'
            ? st.index
            : idx + 1,
      name: typeof st.name === 'string' ? st.name : `Level ${idx + 1}`,
      obstacleProp: (typeof st.obstacleProp === 'string'
        ? st.obstacleProp
        : DEFAULT_STAGE_PROPS[idx % DEFAULT_STAGE_PROPS.length]!) as PropId,
      solutionCaption:
        typeof st.solutionCaption === 'string'
          ? st.solutionCaption
          : typeof st.solutionSummary === 'string'
            ? st.solutionSummary
            : `${config.characters.hero.name.toUpperCase()} SNEAKS PAST!`,
      heroExpression: (typeof st.heroExpression === 'string' ? st.heroExpression : 'happy') as ExpressionState,
      villainReaction: (typeof st.villainReaction === 'string'
        ? st.villainReaction
        : typeof st.villainExpression === 'string'
          ? st.villainExpression
          : idx === 0
            ? 'smug'
            : 'panic') as ExpressionState,
      accentColor: typeof st.accentColor === 'string' ? st.accentColor : accents[idx % accents.length]!,
    }));
  } else {
    const count = clamp(typeof p.stageCount === 'number' ? Math.round(p.stageCount) : 6, 1, 20);
    for (let i = 0; i < count; i += 1) {
      stages.push({
        index: i + 1,
        name: theme === 'countries_world' ? `Country ${i + 1}` : `Security Level ${i + 1}`,
        obstacleProp: DEFAULT_STAGE_PROPS[i % DEFAULT_STAGE_PROPS.length]!,
        solutionCaption: 'CLEARED!',
        heroExpression: 'happy',
        villainReaction: i < 2 ? 'smug' : 'panic',
        accentColor: accents[i % accents.length]!,
      });
    }
  }

  const rawSecret = (p.secretReveal as Record<string, unknown> | undefined) ?? {};
  return {
    theme,
    overviewDurationSec,
    splitScreenEnabled,
    stages,
    secretReveal: {
      title: typeof rawSecret.title === 'string' ? rawSecret.title : 'SECRET VAULT REVEALED!',
      prop: (typeof rawSecret.prop === 'string' ? rawSecret.prop : 'star_donut') as PropId,
      caption: typeof rawSecret.caption === 'string' ? rawSecret.caption : 'VEX HID THE DONUTS!',
    },
    particleDensity:
      typeof p.particleDensity === 'number'
        ? clamp(p.particleDensity, 0, 2)
        : clamp(config.simulation?.particleDensity ?? 1.0, 0, 2),
  };
}

export class T5Long12StagesHeistEngine implements SimulationEngine {
  public readonly templateId = 'T5_Long12StagesHeist' as const;
  private config!: EpisodeConfig;
  private tokens: DesignTokens = DEFAULT_DESIGN_TOKENS;
  private params!: NormalizedT5;

  private juice!: JuiceSystem;
  private camera = new DirectorCamera();
  private audio = new AudioEventLedger();
  private heroRig!: CharacterRig;
  private villainRig!: CharacterRig;
  private memeRig?: CharacterRig;

  private frameIndex = 0;
  private totalFrames = 180;
  private arenaW = 1920;
  private arenaH = 1080;

  private lastStageIdx = -1;
  private lastBeatKey = '';
  private heroPos: Vec2 = { x: 250, y: 720 };
  private villainPos: Vec2 = { x: 1500, y: 650 };

  public init(seed: number, config: EpisodeConfig, designTokens: DesignTokens = DEFAULT_DESIGN_TOKENS): void {
    this.config = config;
    this.tokens = designTokens;
    this.params = normalizeT5Params(config);
    this.juice = new JuiceSystem(hashSeed(seed, 't5_juice'));
    this.juice.densityMultiplier = this.params.particleDensity;
    this.camera.reset();
    this.audio.clear();

    this.frameIndex = 0;
    this.totalFrames = Math.max(1, Math.round(config.durationSec * config.fps));
    const dims = FORMAT_DIMENSIONS[config.format];
    this.arenaW = dims.width;
    this.arenaH = dims.height;
    this.lastStageIdx = -1;
    this.lastBeatKey = '';

    this.heroRig = new CharacterRig(config.characters.hero, hashSeed(seed, 'hero'), designTokens);
    this.villainRig = new CharacterRig(config.characters.villain, hashSeed(seed, 'villain'), designTokens);
    if (config.characters.meme) {
      this.memeRig = new CharacterRig(config.characters.meme, hashSeed(seed, 'meme'), designTokens);
    }

    this.heroRig.setExpression('surprised', true);
    this.villainRig.setExpression('smug', true);
    this.audio.recordBgmMood(0, 'scheming');
  }

  private getTimelineSlice(timeSec: number): {
    phase: 'overview' | 'stage' | 'secret';
    stageIdx: number;
    beat: 'setup' | 'solution' | 'reaction';
    localT: number;
    stage: NormalizedStage;
  } {
    const secretDur = Math.min(4.0, this.config.durationSec * 0.16);
    if (timeSec < this.params.overviewDurationSec) {
      return {
        phase: 'overview',
        stageIdx: 0,
        beat: 'setup',
        localT: clamp(timeSec / Math.max(0.1, this.params.overviewDurationSec), 0, 1),
        stage: this.params.stages[0]!,
      };
    }
    const secretStart = this.config.durationSec - secretDur;
    if (timeSec >= secretStart) {
      return {
        phase: 'secret',
        stageIdx: this.params.stages.length - 1,
        beat: 'solution',
        localT: clamp((timeSec - secretStart) / Math.max(0.1, secretDur), 0, 1),
        stage: this.params.stages[this.params.stages.length - 1]!,
      };
    }

    const stagesDur = Math.max(0.2, secretStart - this.params.overviewDurationSec);
    const elapsed = clamp(timeSec - this.params.overviewDurationSec, 0, stagesDur);
    const perStage = stagesDur / this.params.stages.length;
    const stageIdx = Math.min(this.params.stages.length - 1, Math.floor(elapsed / perStage));
    const sT = clamp((elapsed - stageIdx * perStage) / Math.max(0.05, perStage), 0, 1);
    const beat: 'setup' | 'solution' | 'reaction' =
      sT < 0.25 ? 'setup' : sT < 0.68 ? 'solution' : 'reaction';
    return {
      phase: 'stage',
      stageIdx,
      beat,
      localT: sT,
      stage: this.params.stages[stageIdx]!,
    };
  }

  public step(dt: number): void {
    const timeSec = this.frameIndex / this.config.fps;
    const slice = this.getTimelineSlice(timeSec);
    const beatKey = `${slice.phase}_${slice.stageIdx}_${slice.beat}`;

    if (slice.phase === 'stage' && slice.stageIdx !== this.lastStageIdx) {
      this.lastStageIdx = slice.stageIdx;
      this.audio.recordSfx(this.frameIndex, 'whoosh', { gain: 0.78 });
      this.audio.recordNote(
        this.frameIndex + 2,
        this.config.audio.scale,
        slice.stageIdx * 2,
        this.config.audio.instrument,
      );
    }

    if (beatKey !== this.lastBeatKey) {
      this.lastBeatKey = beatKey;
      if (slice.phase === 'stage') {
        if (slice.beat === 'setup') {
          this.heroRig.setExpression('surprised');
          this.villainRig.setExpression('evil');
          this.audio.recordSfx(this.frameIndex, 'metal_clang', { gain: 0.72 });
        } else if (slice.beat === 'solution') {
          this.heroRig.setExpression(slice.stage.heroExpression);
          this.heroRig.triggerAnticipationCrouch(0.2);
          this.audio.recordSfx(this.frameIndex, 'boing', { gain: 0.85 });
          this.juice.spawnPopup(
            `STAGE ${slice.stage.index} CLEARED!`,
            this.arenaW * 0.5,
            this.arenaH * 0.36,
            { color: '#22C55E', fontSize: 48, life: 0.75 },
          );
        } else if (slice.beat === 'reaction') {
          this.villainRig.setExpression(slice.stage.villainReaction);
          this.juice.addShake(0.35);
          this.camera.triggerPunchZoom(0.1);
          this.audio.recordSfx(this.frameIndex, 'alarm', { gain: 0.8 });
          this.audio.recordVoice(
            this.frameIndex + 3,
            'panic_gasp',
            this.config.characters.villain.voiceProfile.basePitchHz,
          );
          if (slice.stageIdx >= Math.floor(this.params.stages.length / 2)) {
            this.audio.recordBgmMood(this.frameIndex, 'intense');
          }
        }
      } else if (slice.phase === 'secret') {
        this.heroRig.setExpression('eating');
        this.villainRig.setExpression('crying');
        this.audio.recordSfx(this.frameIndex, 'victory_jingle', { gain: 0.95 });
        this.audio.recordBgmMood(this.frameIndex, 'karma');
        this.juice.emitBurst('confetti', this.arenaW * 0.5, this.arenaH * 0.35, 55, '#FFD166', 180, 520, 12);
        this.juice.spawnPopup(this.params.secretReveal.caption, this.arenaW * 0.5, this.arenaH * 0.3, {
          color: '#FEE364',
          fontSize: 56,
          life: 1.4,
        });
      }
    }

    const floorY = this.arenaH * (this.config.format === '9:16' ? 0.65 : 0.78);
    const radius = this.config.format === '9:16' ? 54 : 62;
    const moveT = slice.beat === 'setup' ? 0 : slice.beat === 'solution' ? clamp((slice.localT - 0.25) / 0.43, 0, 1) : 1;

    this.heroPos = arcJumpVec2(
      { x: this.arenaW * 0.18, y: floorY - radius },
      { x: this.arenaW * 0.8, y: floorY - radius },
      moveT,
      this.arenaH * 0.2,
    );
    this.villainPos = { x: this.arenaW * 0.78, y: floorY - radius * 1.1 };

    this.heroRig.update(dt, this.heroPos, radius, { lookAt: this.villainPos });
    this.villainRig.update(dt, this.villainPos, radius * 1.15, { lookAt: this.heroPos });
    if (this.memeRig) {
      this.memeRig.update(dt, { x: this.arenaW * 0.5, y: floorY - radius }, radius * 0.9, {
        lookAt: this.heroPos,
      });
    }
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
    const slice = this.getTimelineSlice(timeSec);

    if (slice.phase === 'stage' && slice.beat === 'reaction' && this.params.splitScreenEnabled) {
      // Iconic Split-Screen CCTV (Left) vs Panicked Villain on Red Radial Rays (Right)!
      const cctvScenery = selectHeistScenery(this.params.theme, slice.stageIdx, false);
      renderSplitScreen(
        ctx,
        {
          format: this.config.format,
          width,
          height,
          timeSec,
          cctvLabel: `LEVEL ${slice.stage.index}/${this.params.stages.length}`,
          renderLeftCctv: (c, pw, ph) => {
            drawSceneryBackground(c, pw, ph, cctvScenery, {
              timeSec,
              floorYRatio: 0.78,
              accentColor: slice.stage.accentColor,
              seed: this.config.seed + slice.stageIdx * 23,
            });
            // Cool blue security-feed monitor grade
            c.fillStyle = 'rgba(8, 22, 46, 0.56)';
            c.fillRect(0, 0, pw, ph);

            // Mini cutaway blueprint grid
            c.strokeStyle = hexToRgba('#38BDF8', 0.34);
            c.lineWidth = 2.5;
            const cols = 4;
            const rows = 3;
            const gx = pw * 0.14;
            const gy = ph * 0.28;
            const gw = pw * 0.72;
            const gh = ph * 0.48;
            c.fillStyle = 'rgba(10, 25, 48, 0.42)';
            c.fillRect(gx, gy, gw, gh);
            c.strokeRect(gx, gy, gw, gh);
            for (let i = 1; i < cols; i += 1) {
              c.beginPath();
              c.moveTo(gx + (gw * i) / cols, gy);
              c.lineTo(gx + (gw * i) / cols, gy + gh);
              c.stroke();
            }
            for (let j = 1; j < rows; j += 1) {
              c.beginPath();
              c.moveTo(gx, gy + (gh * j) / rows);
              c.lineTo(gx + gw, gy + (gh * j) / rows);
              c.stroke();
            }

            // Hero spotted inside current chamber + glowing red target reticle!
            const cellIdx = slice.stageIdx % (cols * rows);
            const cx = gx + ((cellIdx % cols) + 0.5) * (gw / cols);
            const cy = gy + (Math.floor(cellIdx / cols) + 0.5) * (gh / rows);
            this.heroRig.render(c, { x: cx, y: cy, radius: Math.min(pw, ph) * 0.06, overrideExpression: 'happy' });

            const reticleR = Math.min(pw, ph) * (0.11 + 0.015 * Math.sin(timeSec * 12));
            c.strokeStyle = '#EC2926';
            c.lineWidth = 6;
            c.beginPath();
            c.arc(cx, cy, reticleR, 0, Math.PI * 2);
            c.stroke();
          },
          renderRightReaction: (c, pw, ph) => {
            const vr = Math.min(pw, ph) * 0.28;
            this.villainRig.render(c, {
              x: pw * 0.5,
              y: ph * 0.54,
              radius: vr,
              overrideExpression: slice.stage.villainReaction,
            });
            drawOutlinedText(c, 'HOW?!', pw * 0.5, ph * 0.27, {
              font: buildCanvasFont('display', 50, 800),
              fillStyle: '#FEE364',
              strokeStyle: '#0B0C10',
              lineWidth: 8,
            });
          },
        },
        this.tokens,
      );
    } else if (slice.phase === 'secret') {
      // Rich Golden Treasure Vault Reveal (hundreds of layered coins, gems, chest, carpet, marble cloche!)
      drawVerticalGradientBg(ctx, width, height, '#241405', '#140B02');
      ctx.save();
      this.camera.applyTransform(ctx, width, height, this.juice.getShakeOffset());

      const floorY = drawSceneryBackground(ctx, width, height, 'treasure_vault', {
        timeSec,
        floorYRatio: 0.71,
        accentColor: '#FACC15',
        seed: this.config.seed + 777,
      });

      // Position revealed secret prop cleanly inside the glowing marble cloche dome
      const pedW = clamp(width * 0.26, 150, 360);
      const pedH = clamp(floorY * 0.17, 62, 118);
      const domeCenterY = floorY - pedH - pedW * 0.24;
      const revealScale = evaluateEasing('easeOutBack', clamp(slice.localT * 2.5, 0, 1));
      const propSize = clamp(pedW * 0.48, 86, 166) * revealScale;

      // Soft warm radiance halo behind revealed artifact
      const halo = ctx.createRadialGradient(
        width * 0.5,
        domeCenterY,
        10,
        width * 0.5,
        domeCenterY,
        propSize * 0.85,
      );
      halo.addColorStop(0, hexToRgba('#FEF08A', 0.55));
      halo.addColorStop(1, hexToRgba('#F59E0B', 0));
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(width * 0.5, domeCenterY, propSize * 0.85, 0, Math.PI * 2);
      ctx.fill();

      drawProp(ctx, this.params.secretReveal.prop, {
        x: width * 0.5,
        y: domeCenterY,
        size: propSize,
        timeSec,
      });

      const heroR = this.config.format === '9:16' ? 60 : 68;
      const villainR = heroR * 1.08;
      drawContactShadow(ctx, width * 0.26, floorY, heroR, 0);
      drawContactShadow(ctx, width * 0.74, floorY, villainR, 0);
      if (this.memeRig) {
        drawContactShadow(ctx, width * 0.13, floorY, heroR * 0.84, 0);
        this.memeRig.render(ctx, { x: width * 0.13, y: floorY - heroR * 0.84, radius: heroR * 0.84 });
      }
      this.heroRig.render(ctx, { x: width * 0.26, y: floorY - heroR, radius: heroR });
      this.villainRig.render(ctx, { x: width * 0.74, y: floorY - villainR, radius: villainR });
      this.juice.renderParticles(ctx);
      this.juice.renderPopups(ctx);
      ctx.restore();
    } else {
      // Rotating Studio Scenery Chamber / World Stage Action View
      drawVerticalGradientBg(ctx, width, height, '#1D2434', '#0F141F');
      ctx.save();
      this.camera.applyTransform(ctx, width, height, this.juice.getShakeOffset());

      const floorYRatio = this.config.format === '9:16' ? 0.65 : 0.78;
      const scenery = selectHeistScenery(this.params.theme, slice.stageIdx, slice.phase === 'overview');
      const floorY = drawSceneryBackground(ctx, width, height, scenery, {
        timeSec,
        cameraX: (this.heroPos.x - width * 0.5) * 0.28,
        floorYRatio,
        accentColor: slice.stage.accentColor,
        roomLabel:
          this.params.theme !== 'countries_world' && slice.phase !== 'overview'
            ? `LEVEL ${slice.stage.index}`
            : undefined,
        seed: this.config.seed + slice.stageIdx * 41,
      });

      // Security spotlight sweep cone on industrial vault & escape rooms
      if (this.params.theme !== 'countries_world') {
        const sweep = Math.sin(timeSec * 2.6) * width * 0.24;
        ctx.fillStyle = hexToRgba('#EC2926', 0.14);
        ctx.beginPath();
        ctx.moveTo(width * 0.68, height * 0.14);
        ctx.lineTo(width * 0.42 + sweep, floorY);
        ctx.lineTo(width * 0.62 + sweep, floorY);
        ctx.closePath();
        ctx.fill();
      }

      // Central stage obstacle prop + grounded contact shadow
      const obsSize = this.config.format === '9:16' ? 160 : 210;
      drawContactShadow(ctx, width * 0.5, floorY, obsSize * 0.44, 0);
      drawProp(ctx, slice.phase === 'overview' ? 'vault_door' : slice.stage.obstacleProp, {
        x: width * 0.5,
        y: floorY - obsSize * 0.48,
        size: obsSize,
        timeSec,
        state: slice.beat === 'solution' ? clamp((slice.localT - 0.25) / 0.43, 0, 1) : 0,
      });

      // Alarm light mounted on industrial wall
      if (this.params.theme !== 'countries_world') {
        drawProp(ctx, 'alarm_light', {
          x: width * 0.84,
          y: height * 0.28,
          size: 82,
          timeSec,
        });
      }

      // Optional Brik cameo on padlock stage with grounded contact shadow
      if (this.memeRig && slice.stage.obstacleProp === 'padlock') {
        drawContactShadow(ctx, width * 0.42, floorY, 56, 0);
        this.memeRig.render(ctx, { x: width * 0.42, y: floorY - 58, radius: 56 });
      }

      // Hero with dynamic jump-altitude contact shadow & trail
      const radius = this.config.format === '9:16' ? 54 : 62;
      const heroAltitude = Math.max(0, floorY - radius - this.heroPos.y);
      drawContactShadow(ctx, this.heroPos.x, floorY, radius, heroAltitude);
      this.heroRig.renderTrail(ctx);
      this.heroRig.render(ctx, { x: this.heroPos.x, y: this.heroPos.y, radius });

      this.juice.renderParticles(ctx);
      this.juice.renderPopups(ctx);
      ctx.restore();
    }

    renderHud(
      ctx,
      {
        format: this.config.format,
        width,
        height,
        hookText: this.config.hookText,
        padlockProgress: {
          completed: slice.phase === 'secret' ? this.params.stages.length : slice.stageIdx + (slice.beat === 'reaction' ? 1 : 0),
          total: this.params.stages.length,
        },
        levelBadgeText:
          slice.phase === 'secret'
            ? 'SECRET UNLOCKED!'
            : `STAGE ${slice.stage.index}/${this.params.stages.length}: ${slice.stage.name}`,
        progress: {
          value: progress,
          heroColor: this.config.characters.hero.palette.bodyMid,
        },
        ctaText: slice.phase === 'secret' ? this.config.ctaText : undefined,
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
    const chapters: ChapterMarker[] = [];
    const secretDur = Math.min(4.0, this.config.durationSec * 0.16);
    const secretStart = this.config.durationSec - secretDur;
    const stagesDur = Math.max(0.2, secretStart - this.params.overviewDurationSec);
    const perStage = stagesDur / this.params.stages.length;

    if (this.params.overviewDurationSec > 0) {
      chapters.push({ timeSec: 0, frameIndex: 0, title: 'Mission Overview' });
    }
    for (let i = 0; i < this.params.stages.length; i += 1) {
      const st = this.params.stages[i]!;
      const t = i === 0 && this.params.overviewDurationSec === 0 ? 0 : this.params.overviewDurationSec + i * perStage;
      chapters.push({
        timeSec: t,
        frameIndex: Math.round(t * this.config.fps),
        title: `Stage ${st.index}: ${st.name}`,
      });
    }
    chapters.push({
      timeSec: secretStart,
      frameIndex: Math.round(secretStart * this.config.fps),
      title: `Secret Reveal: ${this.params.secretReveal.title}`,
    });
    return buildEpisodeMetadata(this.config, chapters);
  }
}
