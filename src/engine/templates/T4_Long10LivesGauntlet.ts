import { AudioEventLedger } from '../AudioEngine';
import { DirectorCamera, drawVerticalGradientBg, renderHud } from '../CameraAndHUD';
import { CharacterRig } from '../CharacterRig';
import type { BeatStageAction, StoryBeatSpec } from '../data/seedpitBlueprints';
import { DEFAULT_DESIGN_TOKENS } from '../designTokens';
import { buildCanvasFont } from '../fonts';
import { JuiceSystem, arcJumpVec2, evaluateEasing } from '../PhysicsJuice';
import { createSeededRandom, hashSeed } from '../prng';
import {
  drawContactShadow,
  drawFloorReflection,
  drawSceneryBackground,
  drawSceneryForeground,
  drawWeatherOverlay,
  SCENERY_THEMES,
  SCENERY_VARIANTS,
} from '../SceneryEngine';
import type {
  AudioEvent,
  Canvas2DLike,
  ChapterMarker,
  DesignTokens,
  EpisodeConfig,
  EpisodeMetadata,
  PropId,
  RenderOptions,
  SceneryTheme,
  SceneryVariant,
  SeededRandom,
  SimulationEngine,
} from '../types';
import { FORMAT_DIMENSIONS } from '../types';
import { clamp, drawOutlinedText, lerp } from '../utils/draw';
import { buildEpisodeMetadata } from '../validation';
import { drawProp } from '../VectorProps';
import { computeCameraBleedPx, solveBeatActionPose } from './beatChoreography';

interface NormalizedLevel {
  index: number;
  name: string;
  statLabel: string;
  hazardProp: PropId;
  hazardType?: string;
  scenery: SceneryTheme;
  variant?: SceneryVariant;
  stageAction?: BeatStageAction;
  beatSpec?: StoryBeatSpec;
  bgTop: string;
  bgBottom: string;
  accentColor: string;
  losesLife: boolean;
  gagText: string;
  isBoss: boolean;
}

function isSceneryTheme(val: unknown): val is SceneryTheme {
  return typeof val === 'string' && (SCENERY_THEMES as readonly string[]).includes(val);
}

function isSceneryVariant(val: unknown): val is SceneryVariant {
  return typeof val === 'string' && (SCENERY_VARIANTS as readonly string[]).includes(val);
}

const GAUNTLET_ROTATION_THEMES: readonly SceneryTheme[] = [
  'deep_space_glass',
  'volcano_lava',
  'antarctica_ice',
  'furnace_boiler',
  'gravity_chamber',
  'laser_lab',
];

function selectGauntletScenery(
  name: string,
  hazardType: string | undefined,
  idx: number,
  isBoss: boolean,
  theme: string,
): SceneryTheme {
  const lower = name.toLowerCase();
  if (/furnace|boiler|oven|steam/.test(lower)) return 'furnace_boiler';
  if (hazardType === 'fire' || /volcan|lava|magma|inferno|mercury|venus|sun|star|ash/.test(lower)) {
    return idx % 3 === 1 ? 'furnace_boiler' : 'volcano_lava';
  }
  if (hazardType === 'ice' || /ice|frost|snow|arctic|antarctica|neptune|uranus|pluto|cold|frozen/.test(lower)) {
    return 'antarctica_ice';
  }
  if (hazardType === 'lasers' || /laser|lab|beam/.test(lower)) {
    return 'laser_lab';
  }
  if (
    hazardType === 'black_hole' ||
    /black hole|nebula|space|galaxy|neutron|jupiter|saturn|mars|moon|earth|universe|cosmos|woh/.test(lower)
  ) {
    return 'deep_space_glass';
  }
  if (hazardType === 'gravity_crush' || /gravity|chamber|crush/.test(lower)) {
    return idx % 2 === 0 ? 'deep_space_glass' : 'gravity_chamber';
  }
  if (isBoss) {
    return theme === 'planets_gravity' ? 'deep_space_glass' : 'volcano_lava';
  }
  return GAUNTLET_ROTATION_THEMES[idx % GAUNTLET_ROTATION_THEMES.length]!;
}

interface NormalizedT4 {
  startingLives: number;
  coldOpenSec: number;
  levels: NormalizedLevel[];
  particleDensity: number;
}

const DEFAULT_LEVEL_PALETTES: Array<[string, string, string]> = [
  ['#0F172A', '#1E3A8A', '#38BDF8'],
  ['#431407', '#9A3412', '#FB923C'],
  ['#1E1B4B', '#4C1D95', '#A855F7'],
  ['#064E3B', '#047857', '#34D399'],
  ['#450A0A', '#991B1B', '#F87171'],
  ['#172554', '#1E40AF', '#60A5FA'],
];

function normalizeT4Params(config: EpisodeConfig): NormalizedT4 {
  const p = config.params as Record<string, unknown>;
  const startingLives = clamp(
    typeof p.startingLives === 'number'
      ? Math.round(p.startingLives)
      : typeof p.initialLives === 'number'
        ? Math.round(p.initialLives)
        : 10,
    1,
    15,
  );
  const coldOpenSec = clamp(
    typeof p.coldOpenDurationSec === 'number'
      ? p.coldOpenDurationSec
      : typeof p.coldOpenSec === 'number'
        ? p.coldOpenSec
        : config.durationSec >= 15
          ? 2.5
          : 0,
    0,
    Math.max(0, config.durationSec * 0.25),
  );

  const themeStr = typeof p.theme === 'string' ? p.theme : 'planets_gravity';
  const rawLevels = Array.isArray(p.levels) ? (p.levels as Array<Record<string, unknown>>) : [];
  let levels: NormalizedLevel[] = [];

  if (rawLevels.length > 0) {
    levels = rawLevels.map((lv, idx) => {
      const pal = DEFAULT_LEVEL_PALETTES[idx % DEFAULT_LEVEL_PALETTES.length]!;
      const hazardType = typeof lv.hazardType === 'string' ? lv.hazardType : undefined;
      const hazardProp = (
        typeof lv.hazardProp === 'string'
          ? lv.hazardProp
          : hazardType === 'lasers'
            ? 'laser_beam'
            : hazardType === 'fire' || hazardType === 'black_hole'
              ? 'mini_sun'
              : hazardType === 'boss_trap'
                ? 'bomb'
                : 'trap'
      ) as PropId;
      const name = typeof lv.name === 'string' ? lv.name : `Level ${idx + 1}`;
      const isBoss = Boolean(lv.isBoss) || idx === rawLevels.length - 1;
      return {
        index: typeof lv.levelNumber === 'number' ? lv.levelNumber : typeof lv.index === 'number' ? lv.index : idx + 1,
        name,
        statLabel:
          typeof lv.statLabel === 'string'
            ? lv.statLabel
            : typeof lv.subtitle === 'string'
              ? lv.subtitle
              : `${((idx + 1) * 3.2).toFixed(1)} m/s²`,
        hazardProp,
        hazardType,
        scenery: isSceneryTheme(lv.scenery) ? lv.scenery : selectGauntletScenery(name, hazardType, idx, isBoss, themeStr),
        variant: isSceneryVariant(lv.variant) ? lv.variant : undefined,
        stageAction: typeof lv.stageAction === 'string' ? (lv.stageAction as BeatStageAction) : undefined,
        beatSpec: (typeof lv.beatSpec === 'object' && lv.beatSpec !== null ? lv.beatSpec : undefined) as StoryBeatSpec | undefined,
        bgTop: typeof lv.backgroundColorTop === 'string' ? lv.backgroundColorTop : pal[0],
        bgBottom: typeof lv.backgroundColorBottom === 'string' ? lv.backgroundColorBottom : pal[1],
        accentColor: typeof lv.accentColor === 'string' ? lv.accentColor : pal[2],
        losesLife: Boolean(lv.losesLife),
        gagText:
          typeof lv.gagText === 'string'
            ? lv.gagText
            : lv.losesLife
              ? '-1 LIFE!'
              : idx === rawLevels.length - 1
                ? 'CLUTCH WIN!'
                : 'CLEARED!',
        isBoss,
      };
    });
  } else {
    const count = clamp(typeof p.stageCount === 'number' ? Math.round(p.stageCount) : 6, 1, 30);
    const props: PropId[] = ['wooden_crate', 'trap', 'laser_beam', 'bomb', 'missile', 'mini_sun'];
    for (let i = 0; i < count; i += 1) {
      const pal = DEFAULT_LEVEL_PALETTES[i % DEFAULT_LEVEL_PALETTES.length]!;
      const isBoss = i === count - 1;
      const losesLife = !isBoss && i > 0 && i % 2 === 1;
      const name = isBoss ? `BOSS WORLD ${i + 1}` : `WORLD ${i + 1}`;
      levels.push({
        index: i + 1,
        name,
        statLabel: `${(1.6 * Math.pow(1.6, i)).toFixed(1)} m/s²`,
        hazardProp: props[i % props.length]!,
        scenery: GAUNTLET_ROTATION_THEMES[i % GAUNTLET_ROTATION_THEMES.length]!,
        bgTop: pal[0],
        bgBottom: pal[1],
        accentColor: pal[2],
        losesLife,
        gagText: losesLife ? '-1 LIFE!' : isBoss ? 'CLUTCH!' : 'EASY!',
        isBoss,
      });
    }
  }

  return {
    startingLives,
    coldOpenSec,
    levels,
    particleDensity:
      typeof p.particleDensity === 'number'
        ? clamp(p.particleDensity, 0, 2)
        : clamp(config.simulation?.particleDensity ?? 1.0, 0, 2),
  };
}

export class T4Long10LivesGauntletEngine implements SimulationEngine {
  public readonly templateId = 'T4_Long10LivesGauntlet' as const;
  private config!: EpisodeConfig;
  private tokens: DesignTokens = DEFAULT_DESIGN_TOKENS;
  private params!: NormalizedT4;

  private rng!: SeededRandom;
  private juice!: JuiceSystem;
  private camera = new DirectorCamera();
  private audio = new AudioEventLedger();
  private heroRig!: CharacterRig;
  private villainRig!: CharacterRig;

  private frameIndex = 0;
  private totalFrames = 180;
  private arenaW = 1920;
  private arenaH = 1080;

  private currentLives = 10;
  private lastLevelIdx = -1;
  private lastOutcomeLevel = -1;
  private crouchFiredLevel = -1;
  private landFiredLevel = -1;
  private heroPos = { x: 300, y: 700 };
  private villainPos = { x: 1500, y: 650 };
  private heroRot = 0;
  private villainRot = 0;
  private propState = 0;

  public init(seed: number, config: EpisodeConfig, designTokens: DesignTokens = DEFAULT_DESIGN_TOKENS): void {
    this.config = config;
    this.tokens = designTokens;
    this.params = normalizeT4Params(config);
    this.rng = createSeededRandom(seed);
    this.juice = new JuiceSystem(hashSeed(seed, 't4_juice'));
    this.juice.densityMultiplier = this.params.particleDensity;
    this.camera.reset();
    this.audio.clear();

    this.frameIndex = 0;
    this.totalFrames = Math.max(1, Math.round(config.durationSec * config.fps));
    const dims = FORMAT_DIMENSIONS[config.format];
    this.arenaW = dims.width;
    this.arenaH = dims.height;

    this.currentLives = this.params.startingLives;
    this.lastLevelIdx = -1;
    this.lastOutcomeLevel = -1;
    this.crouchFiredLevel = -1;
    this.landFiredLevel = -1;
    this.heroRot = 0;
    this.villainRot = 0;
    this.propState = 0;

    this.heroRig = new CharacterRig(config.characters.hero, hashSeed(seed, 'hero'), designTokens);
    this.villainRig = new CharacterRig(config.characters.villain, hashSeed(seed, 'villain'), designTokens);
    this.heroRig.setExpression('happy', true);
    this.villainRig.setExpression('evil', true);

    this.audio.recordBgmMood(0, 'playful');
  }

  private getLevelSlice(timeSec: number): { inColdOpen: boolean; idx: number; localT: number; level: NormalizedLevel } {
    if (timeSec < this.params.coldOpenSec) {
      return {
        inColdOpen: true,
        idx: this.params.levels.length - 1,
        localT: clamp(timeSec / Math.max(0.1, this.params.coldOpenSec), 0, 1),
        level: this.params.levels[this.params.levels.length - 1]!,
      };
    }
    const playableDur = Math.max(0.2, this.config.durationSec - this.params.coldOpenSec);
    const elapsed = clamp(timeSec - this.params.coldOpenSec, 0, playableDur);
    const levelDur = playableDur / this.params.levels.length;
    const idx = Math.min(this.params.levels.length - 1, Math.floor(elapsed / levelDur));
    const localT = clamp((elapsed - idx * levelDur) / Math.max(0.05, levelDur), 0, 1);
    return { inColdOpen: false, idx, localT, level: this.params.levels[idx]! };
  }

  public step(dt: number): void {
    const timeSec = this.frameIndex / this.config.fps;
    const { inColdOpen, idx, localT, level } = this.getLevelSlice(timeSec);

    const floorY = this.arenaH * (this.config.format === '9:16' ? 0.65 : 0.78);
    const radius = this.config.format === '9:16' ? 54 : 62;

    if (!inColdOpen && idx !== this.lastLevelIdx) {
      this.lastLevelIdx = idx;
      this.audio.recordSfx(this.frameIndex, 'whoosh', { gain: 0.75 });
      this.audio.recordNote(this.frameIndex + 2, this.config.audio.scale, idx * 2, this.config.audio.instrument);
      if (level.isBoss) {
        this.audio.recordBgmMood(this.frameIndex, 'intense');
        this.audio.recordSfx(this.frameIndex + 4, 'alarm', { gain: 0.85 });
      }
      this.heroRig.setExpression(level.isBoss ? 'surprised' : 'happy');
      this.villainRig.setExpression(level.isBoss ? 'evil' : 'smug');
    }

    // Trigger level outcome at 62% of level duration
    if (!inColdOpen && localT >= 0.62 && this.lastOutcomeLevel < idx) {
      this.lastOutcomeLevel = idx;
      const hx = this.arenaW * 0.52;
      const hy = floorY - radius;
      if (level.losesLife) {
        this.currentLives = Math.max(1, this.currentLives - 1);
        this.heroRig.setExpression('dizzy');
        this.heroRig.triggerImpactSquash(0, 1, 0.36);
        this.villainRig.setExpression('evil');
        this.juice.addShake(0.65);
        this.juice.triggerHitStop(3);
        this.camera.triggerPunchZoom(0.12);
        this.audio.recordSfx(this.frameIndex, 'heart_break', { gain: 0.95 });
        this.audio.recordSfx(this.frameIndex + 2, 'explosion', { gain: 0.8 });
        this.audio.recordVoice(this.frameIndex + 4, 'panic_gasp', this.config.characters.hero.voiceProfile.basePitchHz);
        this.juice.emitBurst('broken_heart', hx, hy - 40, 8, '#FF3B5C', 140, 380, 14);
        this.juice.emitBurst('flame', hx, hy, 18, '#FF7B00', 140, 440, 10);
        this.juice.spawnPopup(level.gagText, hx, hy - 110, { color: '#FF3B5C', fontSize: 56, life: 0.85 });
      } else {
        this.heroRig.setExpression('happy');
        this.villainRig.setExpression(level.isBoss ? 'panic' : 'angry');
        this.camera.triggerPunchZoom(0.08);
        this.audio.recordSfx(this.frameIndex, level.isBoss ? 'victory_jingle' : 'boing', { gain: 0.9 });
        if (level.isBoss) {
          this.audio.recordBgmMood(this.frameIndex, 'karma');
          this.juice.emitBurst('confetti', this.arenaW * 0.5, floorY - 220, 48, '#FFD166', 180, 520, 12);
        } else {
          this.juice.emitBurst('spark', hx, hy, 14, '#4AE8C6', 140, 360, 8);
        }
        this.juice.spawnPopup(level.gagText, hx, hy - 110, { color: '#FEE364', fontSize: 56, life: 0.85 });
      }
    }

    // Grounded hazard-aware / StoryBeatSpec choreography (zero Math.sin bounce!)
    const startPt = { x: this.arenaW * 0.16, y: floorY - radius };
    const endPt = { x: this.arenaW * 0.82, y: floorY - radius };
    const villainHome = { x: this.arenaW * 0.85, y: floorY - radius * 1.12 };
    const stageAction = level.stageAction ?? level.beatSpec?.stageAction;
    const poseKey = inColdOpen ? -1 : idx;

    if (stageAction && stageAction !== 'dodge_obstacle') {
      const pose = solveBeatActionPose(stageAction, {
        beatLocalT: localT,
        floorY,
        arenaW: this.arenaW,
        arenaH: this.arenaH,
        heroR: radius,
        villainR: radius * 1.12,
        heroStart: startPt,
        heroEnd: endPt,
        villainStart: { x: this.arenaW * 0.78, y: floorY - radius * 1.12 },
        villainEnd: villainHome,
        propPos: { x: this.arenaW * 0.5, y: floorY - 90 },
      });
      this.heroPos = pose.heroPos;
      this.villainPos = pose.villainPos;
      this.heroRot = pose.heroRot;
      this.villainRot = pose.villainRot;
      this.propState = pose.propState;
      if (pose.heroCrouch > 0.12 && this.crouchFiredLevel !== poseKey) {
        this.crouchFiredLevel = poseKey;
        this.heroRig.triggerAnticipationCrouch(pose.heroCrouch);
      }
      if (pose.heroLandingSquash > 0.12 && this.landFiredLevel !== poseKey) {
        this.landFiredLevel = poseKey;
        this.heroRig.triggerImpactSquash(0, 1, pose.heroLandingSquash);
      }
    } else {
      // Anticipation crouch (0..0.18) -> hazard-aware dodge jump (0.18..0.78) -> grounded landing (0.78..1.0)
      if (localT < 0.18) {
        const approachU = evaluateEasing('easeInOutCubic', localT / 0.18);
        this.heroPos = { x: lerp(startPt.x, this.arenaW * 0.24, approachU), y: floorY - radius };
        this.heroRot = (this.heroPos.x - startPt.x) / radius;
        if (this.crouchFiredLevel !== poseKey && localT > 0.08) {
          this.crouchFiredLevel = poseKey;
          this.heroRig.triggerAnticipationCrouch(0.24);
        }
      } else if (localT < 0.78) {
        const jumpU = (localT - 0.18) / 0.6;
        const arcH = level.losesLife && localT > 0.52 ? this.arenaH * 0.11 : this.arenaH * 0.23;
        const jumpDest = level.losesLife ? { x: this.arenaW * 0.64, y: floorY - radius } : endPt;
        this.heroPos = arcJumpVec2({ x: this.arenaW * 0.24, y: floorY - radius }, jumpDest, jumpU, arcH);
        this.heroRot = jumpU * Math.PI * (level.losesLife ? 1.5 : 2);
      } else {
        const landU = (localT - 0.78) / 0.22;
        const fromX = level.losesLife ? this.arenaW * 0.64 : endPt.x;
        this.heroPos = { x: lerp(fromX, endPt.x, evaluateEasing('easeInOutCubic', landU)), y: floorY - radius };
        this.heroRot = (level.losesLife ? 1.5 : 2) * Math.PI;
        if (this.landFiredLevel !== poseKey) {
          this.landFiredLevel = poseKey;
          this.heroRig.triggerImpactSquash(0, 1, level.losesLife ? 0.32 : 0.24);
        }
      }

      // Villain grounded taunt step-forward -> recoil/celebrate
      const vTaunt = localT < 0.55 ? evaluateEasing('easeInOutCubic', localT / 0.55) : 1 - clamp((localT - 0.55) / 0.3, 0, 1);
      const vX = level.losesLife
        ? lerp(this.arenaW * 0.84, this.arenaW * 0.78, clamp(localT * 1.4, 0, 1))
        : lerp(this.arenaW * 0.8, this.arenaW * 0.88, clamp((localT - 0.58) / 0.35, 0, 1)) - vTaunt * 24;
      this.villainPos = { x: vX, y: floorY - radius * 1.12 };
      this.villainRot = (vX - this.arenaW * 0.82) / (radius * 1.12);
      this.propState = localT > 0.55 ? 1 : clamp(localT / 0.55, 0, 0.8);
    }

    this.camera.targetX = clamp((this.heroPos.x - this.arenaW * 0.5) * 0.16, -this.arenaW * 0.1, this.arenaW * 0.1);

    this.heroRig.update(dt, this.heroPos, radius, { lookAt: this.villainPos });
    this.villainRig.update(dt, this.villainPos, radius * 1.12, { lookAt: this.heroPos });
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
    const { inColdOpen, idx, localT, level } = this.getLevelSlice(timeSec);

    ctx.save();
    ctx.scale(width / this.arenaW, height / this.arenaH);
    const w = this.arenaW;
    const h = this.arenaH;

    // Safety backdrop bleed behind camera shake
    drawVerticalGradientBg(ctx, w, h, level.bgTop, level.bgBottom);

    ctx.save();
    this.camera.applyTransform(ctx, w, h, this.juice.getShakeOffset());

    const floorYRatio = this.config.format === '9:16' ? 0.65 : 0.78;
    const isSpaceGlass = level.scenery === 'deep_space_glass';
    const isGlossyFloor =
      isSpaceGlass ||
      level.scenery === 'neon_cyber_city' ||
      level.scenery === 'antarctica_ice' ||
      level.scenery === 'laser_lab';
    const bleedPx = computeCameraBleedPx(this.camera, w, h);
    const floorY = drawSceneryBackground(ctx, w, h, level.scenery, {
      timeSec,
      cameraX: this.camera.x,
      cameraY: this.camera.y,
      bleedPx,
      variant: level.variant,
      floorYRatio,
      accentColor: level.accentColor,
      reflectiveFloor: isSpaceGlass,
      roomLabel:
        level.scenery === 'gravity_chamber' || level.scenery === 'furnace_boiler' || level.scenery === 'laser_lab'
          ? `LEVEL ${level.index}`
          : undefined,
      seed: this.config.seed + idx * 37,
    });

    // Giant planetary/hazard centerpiece in middle of arena + grounded shadow / floor reflection
    const propSize = this.config.format === '9:16' ? 165 : 210;
    const hazardY = floorY - propSize * 0.48;
    const radius = this.config.format === '9:16' ? 54 : 62;
    const heroAlt = Math.max(0, floorY - radius - this.heroPos.y);
    const villainAlt = Math.max(0, floorY - radius * 1.12 - this.villainPos.y);

    if (isGlossyFloor) {
      drawFloorReflection(ctx, w * 0.5, floorY, propSize * 0.48, level.accentColor, {
        timeSec,
        alpha: 0.34,
      });
      drawFloorReflection(ctx, this.heroPos.x, floorY, radius, this.config.characters.hero.palette.bodyMid, {
        altitude: heroAlt,
        timeSec,
        alpha: 0.36,
      });
      drawFloorReflection(
        ctx,
        this.villainPos.x,
        floorY,
        radius * 1.12,
        this.config.characters.villain.palette.glowColor ?? '#FF2A7A',
        { altitude: villainAlt, timeSec, alpha: 0.34 },
      );
    }

    drawContactShadow(ctx, w * 0.5, floorY, propSize * 0.44, 0);
    drawProp(ctx, level.hazardProp, {
      x: w * 0.5,
      y: hazardY,
      size: propSize,
      timeSec,
      state: this.propState,
    });

    // Characters + dynamic jump-altitude contact shadows
    drawContactShadow(ctx, this.villainPos.x, floorY, radius * 1.12, villainAlt);
    drawContactShadow(ctx, this.heroPos.x, floorY, radius, heroAlt);

    this.heroRig.renderTrail(ctx);
    this.villainRig.render(ctx, {
      x: this.villainPos.x,
      y: this.villainPos.y,
      radius: radius * 1.12,
      rotation: this.villainRot,
    });
    this.heroRig.render(ctx, {
      x: this.heroPos.x,
      y: this.heroPos.y,
      radius,
      rotation: this.heroRot,
    });

    // Atmospheric weather overlay on arctic glacier levels
    if (level.scenery === 'antarctica_ice') {
      drawWeatherOverlay(ctx, w, h, 'snow', timeSec, this.config.seed + idx * 17);
    }

    this.juice.renderParticles(ctx);
    this.juice.renderPopups(ctx);
    drawSceneryForeground(ctx, w, h, level.scenery, {
      timeSec,
      cameraX: this.camera.x,
      cameraY: this.camera.y,
      bleedPx,
      variant: level.variant,
      floorYRatio,
      accentColor: level.accentColor,
      seed: this.config.seed + idx * 37,
    });
    ctx.restore();

    // Level dramatic callout banner (like "LIFE 8 / BURNED TO ASH")
    if (inColdOpen) {
      drawOutlinedText(ctx, `${this.params.startingLives} LIVES — CAN ${this.config.characters.hero.name.toUpperCase()} SURVIVE?`, w * 0.5, h * 0.34, {
        font: buildCanvasFont('display', this.config.format === '9:16' ? 40 : 54, 800),
        fillStyle: '#FEE364',
        strokeStyle: '#0B0C10',
        lineWidth: 9,
        maxWidth: w * 0.86,
      });
    } else if (localT < 0.32) {
      const popScale = evaluateEasing('easeOutBack', clamp(localT / 0.2, 0, 1));
      ctx.save();
      ctx.translate(w * 0.5, h * (this.config.format === '9:16' ? 0.34 : 0.3));
      ctx.scale(popScale, popScale);
      drawOutlinedText(ctx, level.name.toUpperCase(), 0, 0, {
        font: buildCanvasFont('display', this.config.format === '9:16' ? 46 : 60, 800),
        fillStyle: '#FFFFFF',
        strokeStyle: '#0B0C10',
        lineWidth: 9,
      });
      drawOutlinedText(ctx, level.statLabel, 0, 52, {
        font: buildCanvasFont('hud', 28, 800),
        fillStyle: level.accentColor,
        strokeStyle: '#0B0C10',
        lineWidth: 6,
      });
      ctx.restore();
    }

    renderHud(
      ctx,
      {
        format: this.config.format,
        width: w,
        height: h,
        hookText: this.config.hookText,
        lives: { current: this.currentLives, max: this.params.startingLives },
        levelBadgeText: `LEVEL ${idx + 1}/${this.params.levels.length}`,
        counterLabel: 'STAT',
        counterValue: level.statLabel,
        progress: {
          value: progress,
          heroColor: this.config.characters.hero.palette.bodyMid,
        },
        ctaText: progress > 0.86 ? this.config.ctaText : undefined,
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
    const chapters: ChapterMarker[] = [];
    const playableDur = Math.max(0.2, this.config.durationSec - this.params.coldOpenSec);
    const levelDur = playableDur / this.params.levels.length;
    if (this.params.coldOpenSec > 0) {
      chapters.push({ timeSec: 0, frameIndex: 0, title: 'Cold Open — 10 Lives Challenge' });
    }
    for (let i = 0; i < this.params.levels.length; i += 1) {
      const lv = this.params.levels[i]!;
      const t = i === 0 && this.params.coldOpenSec === 0 ? 0 : this.params.coldOpenSec + i * levelDur;
      chapters.push({
        timeSec: t,
        frameIndex: Math.round(t * this.config.fps),
        title: `Level ${lv.index}: ${lv.name} (${lv.statLabel})`,
      });
    }
    return buildEpisodeMetadata(this.config, chapters);
  }
}
