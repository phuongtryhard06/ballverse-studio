import { AudioEventLedger } from '../AudioEngine';
import {
  DirectorCamera,
  drawRadialSunburst,
  drawVerticalGradientBg,
  renderHud,
} from '../CameraAndHUD';
import { CharacterRig } from '../CharacterRig';
import type { BeatStageAction, StoryBeatSpec } from '../data/seedpitBlueprints';
import { DEFAULT_DESIGN_TOKENS, getSafeZonesForFormat, rectToPixels } from '../designTokens';
import { buildCanvasFont, DISPLAY_FONT_FAMILY, HUD_FONT_FAMILY } from '../fonts';
import { JuiceSystem, arcJumpVec2, evaluateEasing } from '../PhysicsJuice';
import { createSeededRandom, hashSeed } from '../prng';
import {
  drawContactShadow,
  drawHazardStripe,
  drawSceneryBackground,
  drawSceneryForeground,
  drawSceneTransition,
  drawWeatherOverlay,
  isIndustrialScenery,
  SCENERY_THEMES,
  SCENERY_VARIANTS,
} from '../SceneryEngine';
import type {
  AccessoryType,
  AudioEvent,
  BgmMood,
  Canvas2DLike,
  ChapterMarker,
  CharacterConfig,
  DesignTokens,
  EpisodeConfig,
  EpisodeMetadata,
  PropId,
  RenderOptions,
  SceneryTheme,
  SceneryVariant,
  SeededRandom,
  SfxId,
  SimulationEngine,
  T10BossSpec,
  Vec2,
  VoiceId,
} from '../types';
import { FORMAT_DIMENSIONS } from '../types';
import {
  clamp,
  drawOutlinedText,
  drawRoundedRect,
  fitTextSize,
  hexToRgba,
  lerp,
} from '../utils/draw';
import { buildEpisodeMetadata } from '../validation';
import { drawEmoteBubble, drawProp } from '../VectorProps';
import { computeCameraBleedPx } from './beatChoreography';

type T10AttackPattern = T10BossSpec['attackPattern'];

interface NormalizedBoss {
  bossNumber: number;
  name: string;
  title: string;
  scenery: SceneryTheme;
  variant?: SceneryVariant;
  stageAction?: BeatStageAction;
  beatSpec?: StoryBeatSpec;
  maxHp: number;
  attackPattern: T10AttackPattern;
  bodyInner: string;
  bodyMid: string;
  bodyOuter: string;
  glowColor: string;
  accessory: AccessoryType;
  rewardUpgradeName: string;
  rewardUpgradeIcon: PropId;
  weight: number;
  bgmMood: BgmMood;
}

interface NormalizedT10 {
  campaignTitle: string;
  startingHeroPower: number;
  showUpgradeShop: boolean;
  bosses: NormalizedBoss[];
  victoryBannerText: string;
  particleDensity: number;
}

interface T10Slice {
  phase: 'intro' | 'boss' | 'victory';
  bossIdx: number;
  subPhase: 'enter' | 'fight' | 'defeat' | 'upgrade';
  localT: number;
  subT: number;
  boss: NormalizedBoss;
}

interface HeroProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
}

const VALID_PATTERNS: readonly T10AttackPattern[] = [
  'radial_orbs',
  'sweeping_laser',
  'meteor_slam',
  'minion_swarm',
  'dual_beams',
  'nova_storm',
];

const DEFAULT_BOSSES: ReadonlyArray<Omit<NormalizedBoss, 'weight'>> = [
  {
    bossNumber: 1,
    name: 'Cyber Crusher',
    title: 'NEON GATEKEEPER',
    scenery: 'neon_cyber_city',
    maxHp: 1000,
    attackPattern: 'radial_orbs',
    bodyInner: '#38BDF8',
    bodyMid: '#1D4ED8',
    bodyOuter: '#0F172A',
    glowColor: '#00E5FF',
    accessory: 'antenna',
    rewardUpgradeName: 'TURBO HAMMER',
    rewardUpgradeIcon: 'hammer',
    bgmMood: 'intense',
  },
  {
    bossNumber: 2,
    name: 'Laser Warden',
    title: 'PRISM SENTINEL',
    scenery: 'laser_lab',
    maxHp: 2200,
    attackPattern: 'sweeping_laser',
    bodyInner: '#FF8FA3',
    bodyMid: '#E11D48',
    bodyOuter: '#4C0519',
    glowColor: '#FF004C',
    accessory: 'mini_horns',
    rewardUpgradeName: 'PLASMA LASER',
    rewardUpgradeIcon: 'laser_beam',
    bgmMood: 'intense',
  },
  {
    bossNumber: 3,
    name: 'Magma Titan',
    title: 'VOLCANO COLOSSUS',
    scenery: 'volcano_lava',
    maxHp: 3800,
    attackPattern: 'meteor_slam',
    bodyInner: '#FDE047',
    bodyMid: '#EA580C',
    bodyOuter: '#431407',
    glowColor: '#FF7B00',
    accessory: 'mini_horns',
    rewardUpgradeName: 'MEGA BOMB',
    rewardUpgradeIcon: 'bomb',
    bgmMood: 'intense',
  },
  {
    bossNumber: 4,
    name: 'Frost Hive',
    title: 'GLACIER OVERLORD',
    scenery: 'antarctica_ice',
    maxHp: 5600,
    attackPattern: 'minion_swarm',
    bodyInner: '#E0F2FE',
    bodyMid: '#0284C7',
    bodyOuter: '#082F49',
    glowColor: '#38BDF8',
    accessory: 'crown',
    rewardUpgradeName: 'HOMING MISSILE',
    rewardUpgradeIcon: 'missile',
    bgmMood: 'intense',
  },
  {
    bossNumber: 5,
    name: 'Pharaoh Prism',
    title: 'ANCIENT EMPEROR',
    scenery: 'desert_pyramids',
    maxHp: 8000,
    attackPattern: 'dual_beams',
    bodyInner: '#FEF08A',
    bodyMid: '#CA8A04',
    bodyOuter: '#422006',
    glowColor: '#FFD166',
    accessory: 'crown',
    rewardUpgradeName: 'SOLAR CORE',
    rewardUpgradeIcon: 'mini_sun',
    bgmMood: 'intense',
  },
  {
    bossNumber: 6,
    name: 'Omega Vex',
    title: 'COSMIC FINAL BOSS',
    scenery: 'deep_space_glass',
    maxHp: 12000,
    attackPattern: 'nova_storm',
    bodyInner: '#C084FC',
    bodyMid: '#581C87',
    bodyOuter: '#0D041A',
    glowColor: '#FF006E',
    accessory: 'crown',
    rewardUpgradeName: 'ULTIMATE STAR-DONUT',
    rewardUpgradeIcon: 'star_donut',
    bgmMood: 'intense',
  },
];

function isSceneryTheme(val: unknown): val is SceneryTheme {
  return typeof val === 'string' && (SCENERY_THEMES as readonly string[]).includes(val);
}

function isSceneryVariant(val: unknown): val is SceneryVariant {
  return typeof val === 'string' && (SCENERY_VARIANTS as readonly string[]).includes(val);
}

function isPattern(val: unknown): val is T10AttackPattern {
  return typeof val === 'string' && (VALID_PATTERNS as readonly string[]).includes(val);
}

function normalizeT10Params(config: EpisodeConfig): NormalizedT10 {
  const p = config.params as Record<string, unknown>;
  const campaignTitle =
    typeof p.campaignTitle === 'string' && p.campaignTitle.trim().length > 0
      ? p.campaignTitle.trim()
      : 'ULTIMATE BOSS RUSH';
  const startingHeroPower = clamp(
    typeof p.startingHeroPower === 'number' && Number.isFinite(p.startingHeroPower)
      ? Math.round(p.startingHeroPower)
      : 100,
    10,
    99999,
  );
  const showUpgradeShop = typeof p.showUpgradeShop === 'boolean' ? p.showUpgradeShop : true;
  const victoryBannerText =
    typeof p.victoryBannerText === 'string' && p.victoryBannerText.trim().length > 0
      ? p.victoryBannerText.trim()
      : `${config.characters.hero.name.toUpperCase()} CONQUERED ALL BOSSES!`;

  const rawBosses = Array.isArray(p.bosses) ? (p.bosses as Array<Record<string, unknown>>) : [];
  let bosses: NormalizedBoss[] = [];

  if (rawBosses.length > 0) {
    bosses = rawBosses.map((b, idx) => {
      const def = DEFAULT_BOSSES[idx % DEFAULT_BOSSES.length]!;
      return {
        bossNumber: typeof b.bossNumber === 'number' ? Math.max(1, Math.round(b.bossNumber)) : idx + 1,
        name: typeof b.name === 'string' && b.name.trim().length > 0 ? b.name.trim() : def.name,
        title: typeof b.title === 'string' && b.title.trim().length > 0 ? b.title.trim() : def.title,
        scenery: isSceneryTheme(b.scenery) ? b.scenery : def.scenery,
        variant: isSceneryVariant(b.variant) ? b.variant : undefined,
        stageAction: typeof b.stageAction === 'string' ? (b.stageAction as BeatStageAction) : undefined,
        beatSpec: (typeof b.beatSpec === 'object' && b.beatSpec !== null ? b.beatSpec : undefined) as StoryBeatSpec | undefined,
        maxHp:
          typeof b.maxHp === 'number' && Number.isFinite(b.maxHp) && b.maxHp > 0
            ? Math.round(b.maxHp)
            : def.maxHp,
        attackPattern: isPattern(b.attackPattern) ? b.attackPattern : def.attackPattern,
        bodyInner: typeof b.bodyInner === 'string' ? b.bodyInner : def.bodyInner,
        bodyMid: typeof b.bodyMid === 'string' ? b.bodyMid : def.bodyMid,
        bodyOuter: typeof b.bodyOuter === 'string' ? b.bodyOuter : def.bodyOuter,
        glowColor: typeof b.glowColor === 'string' ? b.glowColor : def.glowColor,
        accessory: (typeof b.accessory === 'string' ? b.accessory : def.accessory) as AccessoryType,
        rewardUpgradeName:
          typeof b.rewardUpgradeName === 'string' && b.rewardUpgradeName.trim().length > 0
            ? b.rewardUpgradeName.trim()
            : def.rewardUpgradeName,
        rewardUpgradeIcon: (typeof b.rewardUpgradeIcon === 'string'
          ? b.rewardUpgradeIcon
          : def.rewardUpgradeIcon) as PropId,
        weight:
          typeof b.durationSec === 'number' && Number.isFinite(b.durationSec) && b.durationSec > 0
            ? b.durationSec
            : 1,
        bgmMood: (typeof b.bgmMood === 'string' ? b.bgmMood : def.bgmMood) as BgmMood,
      };
    });
  } else {
    bosses = DEFAULT_BOSSES.map((def) => ({ ...def, weight: 1 }));
  }

  return {
    campaignTitle,
    startingHeroPower,
    showUpgradeShop,
    bosses,
    victoryBannerText,
    particleDensity:
      typeof p.particleDensity === 'number'
        ? clamp(p.particleDensity, 0, 2)
        : clamp(config.simulation?.particleDensity ?? 1.0, 0, 2),
  };
}

function buildBossCharacterConfig(boss: NormalizedBoss): CharacterConfig {
  return {
    id: `boss_${boss.bossNumber}`,
    name: boss.name,
    role: 'villain',
    shape: 'circle',
    palette: {
      bodyInner: boss.bodyInner,
      bodyMid: boss.bodyMid,
      bodyOuter: boss.bodyOuter,
      outlineColor: '#0B0C10',
      outlineWidthRatio: 0.065,
      glowColor: boss.glowColor,
      glowBlurRatio: 0.45,
      glowRimStrokeColor: boss.glowColor,
    },
    face: {
      eyeStyle: 'sclera_iris',
      eyeColor: boss.glowColor,
      scleraColor: '#FFFFFF',
      browColor: '#0B0C10',
      mouthColor: '#FFFFFF',
    },
    accessory: {
      type: boss.accessory,
      primaryColor: '#FFD166',
      secondaryColor: boss.glowColor,
      scale: 1.05,
      springBounce: true,
    },
    voiceProfile: {
      basePitchHz: 145,
      timbre: 'sawtooth',
      vocalizationGain: 0.85,
    },
    trail: {
      enabled: true,
      color: boss.glowColor,
      maxLength: 10,
      fadeAlpha: 0.45,
    },
  };
}

export class T10LongVsBossRushEngine implements SimulationEngine {
  public readonly templateId = 'T10_LongVsBossRush' as const;
  private config!: EpisodeConfig;
  private tokens: DesignTokens = DEFAULT_DESIGN_TOKENS;
  private params!: NormalizedT10;
  private rng!: SeededRandom;
  private seed = 1010;

  private juice!: JuiceSystem;
  private camera = new DirectorCamera();
  private audio = new AudioEventLedger();
  private heroRig!: CharacterRig;
  private bossRigs: CharacterRig[] = [];

  private frameIndex = 0;
  private totalFrames = 180;
  private arenaW = 1920;
  private arenaH = 1080;

  private introDur = 0;
  private victoryDur = 0;
  private bossStarts: number[] = [];
  private bossDurations: number[] = [];

  private lastBossIdx = -1;
  private lastSubKey = '';
  private heroPos: Vec2 = { x: 340, y: 740 };
  private bossPos: Vec2 = { x: 1450, y: 540 };
  private heroRot = 0;
  private bossRot = 0;
  private heroDuck = false;
  private crouchCycleKey = '';
  private landCycleKey = '';
  private bossHpRatio = 1;
  private bossLagHpRatio = 1;
  private heroHpRatio = 1;
  private heroLagHpRatio = 1;
  private bossHitFlash = 0;
  private nextAttackBucket = -1;
  private projectiles: HeroProjectile[] = [];

  public init(seed: number, config: EpisodeConfig, designTokens: DesignTokens = DEFAULT_DESIGN_TOKENS): void {
    this.seed = seed;
    this.config = config;
    this.tokens = designTokens;
    this.params = normalizeT10Params(config);
    this.rng = createSeededRandom(hashSeed(seed, 't10_core'));

    this.juice = new JuiceSystem(hashSeed(seed, 't10_juice'));
    this.juice.densityMultiplier = this.params.particleDensity;
    this.juice.shakeIntensityMultiplier = clamp(config.simulation?.screenShakeIntensity ?? 1.0, 0, 2);
    this.juice.hitStopEnabled = config.simulation?.hitStopEnabled ?? true;
    this.camera.reset();
    this.audio.clear();

    this.frameIndex = 0;
    this.totalFrames = Math.max(1, Math.round(config.durationSec * config.fps));
    const dims = FORMAT_DIMENSIONS[config.format];
    this.arenaW = dims.width;
    this.arenaH = dims.height;

    const dur = config.durationSec;
    this.introDur = clamp(dur * 0.06, Math.min(0.24, dur * 0.14), 4.5);
    this.victoryDur = clamp(dur * 0.1, Math.min(0.3, dur * 0.16), 10.0);
    const bossesTotalDur = Math.max(0.2, dur - this.introDur - this.victoryDur);
    const totalWeight = this.params.bosses.reduce((acc, b) => acc + b.weight, 0) || 1;

    this.bossStarts = [];
    this.bossDurations = [];
    let cursor = this.introDur;
    for (const b of this.params.bosses) {
      const bd = (b.weight / totalWeight) * bossesTotalDur;
      this.bossStarts.push(cursor);
      this.bossDurations.push(bd);
      cursor += bd;
    }

    this.heroRig = new CharacterRig(config.characters.hero, hashSeed(seed, 't10_hero'), designTokens);
    this.bossRigs = this.params.bosses.map(
      (b, idx) => new CharacterRig(buildBossCharacterConfig(b), hashSeed(seed, `boss_${idx}`), designTokens),
    );

    this.lastBossIdx = -1;
    this.lastSubKey = '';
    this.heroRot = 0;
    this.bossRot = 0;
    this.heroDuck = false;
    this.crouchCycleKey = '';
    this.landCycleKey = '';
    this.bossHpRatio = 1;
    this.bossLagHpRatio = 1;
    this.heroHpRatio = 1;
    this.heroLagHpRatio = 1;
    this.bossHitFlash = 0;
    this.nextAttackBucket = -1;
    this.projectiles = [];
    this.heroRig.setExpression('happy', true);
    this.emitBgmMood('intense');
  }

  private emitSfx(sfxId: SfxId, opts?: { gain?: number; pitchMul?: number; pan?: number; frameOffset?: number }): void {
    const f = this.frameIndex + (opts?.frameOffset ?? 0);
    this.audio.record({
      frameIndex: f,
      timeSec: f / this.config.fps,
      type: 'sfx',
      sfxId,
      gain: opts?.gain ?? 0.85,
      pitchMul: opts?.pitchMul ?? 1.0,
      pan: opts?.pan ?? 0,
    });
  }

  private emitNote(noteIndex: number, opts?: { gain?: number; pan?: number; frameOffset?: number }): void {
    const f = this.frameIndex + (opts?.frameOffset ?? 0);
    this.audio.record({
      frameIndex: f,
      timeSec: f / this.config.fps,
      type: 'note',
      scale: this.config.audio.scale,
      noteIndex,
      instrument: this.config.audio.instrument,
      gain: opts?.gain ?? 0.8,
      pan: opts?.pan ?? 0,
    });
  }

  private emitVoice(voiceId: VoiceId, basePitchHz: number, frameOffset = 0): void {
    const f = this.frameIndex + frameOffset;
    this.audio.record({
      frameIndex: f,
      timeSec: f / this.config.fps,
      type: 'voice',
      voiceId,
      basePitchHz,
      gain: 0.78,
      pan: 0,
    });
  }

  private emitBgmMood(bgmMood: BgmMood): void {
    this.audio.record({
      frameIndex: this.frameIndex,
      timeSec: this.frameIndex / this.config.fps,
      type: 'bgm_mood',
      bgmMood,
    });
  }

  private getFloorYRatio(): number {
    return this.config.format === '9:16' ? 0.65 : 0.78;
  }

  private getHeroLevel(slice: T10Slice): number {
    if (slice.phase === 'intro') return 1;
    if (slice.phase === 'victory') return this.params.bosses.length + 1;
    return slice.bossIdx + 1 + (slice.subPhase === 'upgrade' ? 1 : 0);
  }

  private getHeroPower(level: number): number {
    return Math.round(this.params.startingHeroPower * Math.pow(1.65, Math.max(0, level - 1)));
  }

  private getTimelineSlice(timeSec: number): T10Slice {
    const bosses = this.params.bosses;
    if (timeSec < this.introDur) {
      const lt = clamp(timeSec / Math.max(0.05, this.introDur), 0, 1);
      return {
        phase: 'intro',
        bossIdx: 0,
        subPhase: 'enter',
        localT: lt,
        subT: lt,
        boss: bosses[0]!,
      };
    }

    const vicStart = this.config.durationSec - this.victoryDur;
    if (timeSec >= vicStart) {
      const lt = clamp((timeSec - vicStart) / Math.max(0.05, this.victoryDur), 0, 1);
      return {
        phase: 'victory',
        bossIdx: bosses.length - 1,
        subPhase: 'upgrade',
        localT: lt,
        subT: lt,
        boss: bosses[bosses.length - 1]!,
      };
    }

    let bIdx = bosses.length - 1;
    for (let i = 0; i < bosses.length; i += 1) {
      const s = this.bossStarts[i]!;
      const e = s + this.bossDurations[i]!;
      if (timeSec < e || i === bosses.length - 1) {
        bIdx = i;
        break;
      }
    }

    const bStart = this.bossStarts[bIdx]!;
    const bDur = Math.max(0.05, this.bossDurations[bIdx]!);
    const localT = clamp((timeSec - bStart) / bDur, 0, 1);
    const hasShop = this.params.showUpgradeShop && bDur >= 0.4;

    let subPhase: T10Slice['subPhase'] = 'fight';
    let subT = 0;
    if (localT < 0.14) {
      subPhase = 'enter';
      subT = clamp(localT / 0.14, 0, 1);
    } else if (localT < 0.76) {
      subPhase = 'fight';
      subT = clamp((localT - 0.14) / 0.62, 0, 1);
    } else if (!hasShop || localT < 0.87) {
      subPhase = 'defeat';
      subT = clamp((localT - 0.76) / (hasShop ? 0.11 : 0.24), 0, 1);
    } else {
      subPhase = 'upgrade';
      subT = clamp((localT - 0.87) / 0.13, 0, 1);
    }

    return {
      phase: 'boss',
      bossIdx: bIdx,
      subPhase,
      localT,
      subT,
      boss: bosses[bIdx]!,
    };
  }

  public step(dt: number): void {
    const stepDt = dt > 0 ? dt : 1 / this.config.fps;
    const timeSec = this.frameIndex / this.config.fps;
    const slice = this.getTimelineSlice(timeSec);
    const subKey = `${slice.phase}_${slice.bossIdx}_${slice.subPhase}`;

    if (slice.phase === 'boss' && slice.bossIdx !== this.lastBossIdx) {
      this.lastBossIdx = slice.bossIdx;
      this.nextAttackBucket = -1;
      this.bossHpRatio = 1;
      this.bossLagHpRatio = 1;
      this.heroHpRatio = 1;
      this.heroLagHpRatio = 1;
      this.projectiles = [];
      this.heroRig.clearTrail();
      this.emitBgmMood(slice.boss.bgmMood);
    }

    if (subKey !== this.lastSubKey) {
      this.lastSubKey = subKey;
      this.onSubPhaseEnter(slice);
    }

    // Consume hit-stop freeze frames briefly on giant crits without desyncing timeline
    const frozen = this.juice.consumeHitStop();
    const effDt = frozen ? stepDt * 0.25 : stepDt;

    const floorY = this.arenaH * this.getFloorYRatio();
    const isVert = this.config.format === '9:16';
    const heroR = isVert ? 48 : 54;
    const bossR = isVert ? 98 : 122;
    this.heroRot = 0;
    this.bossRot = 0;
    this.heroDuck = false;

    if (slice.phase === 'intro') {
      const enterU = evaluateEasing('easeInOutCubic', slice.localT);
      const fromX = this.arenaW * 0.1;
      this.heroPos = { x: lerp(fromX, this.arenaW * 0.24, enterU), y: floorY - heroR };
      this.heroRot = (this.heroPos.x - fromX) / Math.max(12, heroR);
      this.bossPos = { x: this.arenaW * 0.74, y: floorY - bossR };
      this.camera.targetX = 0;
    } else if (slice.phase === 'victory') {
      const vicU = evaluateEasing('easeOutBack', clamp(slice.localT * 1.4, 0, 1));
      const fromX = this.arenaW * 0.26;
      this.heroPos = { x: lerp(fromX, this.arenaW * 0.5, vicU), y: floorY - heroR * 1.2 };
      this.heroRot = (this.heroPos.x - fromX) / Math.max(12, heroR);
      this.camera.targetX = 0;
      if (this.frameIndex % Math.max(8, Math.round(this.config.fps * 0.45)) === 0) {
        this.juice.emitBurst('confetti', this.arenaW * this.rng.range(0.18, 0.82), this.arenaH * 0.24, 14, '#FFD166', 110, 340, 11);
      }
    } else {
      this.updateBossFight(slice, floorY, heroR, bossR, timeSec, effDt);
    }

    // Update Hero energy projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i -= 1) {
      const pr = this.projectiles[i]!;
      pr.x += pr.vx * effDt;
      pr.y += pr.vy * effDt;
      pr.life -= effDt;
      if (pr.life <= 0) {
        this.projectiles.splice(i, 1);
      }
    }

    this.bossHitFlash = Math.max(0, this.bossHitFlash - stepDt * 5);
    this.bossLagHpRatio = lerp(this.bossLagHpRatio, this.bossHpRatio, clamp(stepDt * 4.5, 0, 1));
    this.heroLagHpRatio = lerp(this.heroLagHpRatio, this.heroHpRatio, clamp(stepDt * 4.5, 0, 1));

    this.heroRig.update(effDt, this.heroPos, heroR, { lookAt: this.bossPos });
    const activeBossRig = this.bossRigs[slice.bossIdx];
    if (activeBossRig) {
      activeBossRig.update(effDt, this.bossPos, bossR, { lookAt: this.heroPos });
      for (const rp of activeBossRig.drainParticles()) {
        this.juice.spawnParticle(rp);
      }
    }
    for (const rp of this.heroRig.drainParticles()) {
      this.juice.spawnParticle(rp);
    }

    this.juice.update(stepDt);
    this.camera.update(stepDt);
    this.frameIndex += 1;
  }

  private onSubPhaseEnter(slice: T10Slice): void {
    const activeBossRig = this.bossRigs[slice.bossIdx];
    if (slice.phase === 'intro') {
      this.emitSfx('alarm', { gain: 0.72 });
      this.juice.spawnPopup(this.params.campaignTitle.toUpperCase(), this.arenaW * 0.5, this.arenaH * 0.38, {
        color: '#FEE364',
        fontSize: 44,
        life: 1.0,
      });
      return;
    }

    if (slice.phase === 'victory') {
      this.heroRig.setExpression('happy');
      this.camera.triggerPunchZoom(0.14);
      this.emitSfx('victory_jingle', { gain: 0.96 });
      this.emitVoice('happy_chirp', this.config.characters.hero.voiceProfile.basePitchHz, 4);
      this.emitBgmMood('karma');
      this.juice.emitBurst('confetti', this.arenaW * 0.5, this.arenaH * 0.3, 80, '#FFD166', 180, 560, 12);
      this.juice.spawnPopup(this.params.victoryBannerText.toUpperCase(), this.arenaW * 0.5, this.arenaH * 0.28, {
        color: '#FEE364',
        fontSize: 50,
        life: 1.8,
      });
      return;
    }

    if (slice.subPhase === 'enter') {
      this.heroRig.setExpression('surprised');
      activeBossRig?.setExpression('evil', true);
      this.bossHpRatio = 0.05;
      this.bossLagHpRatio = 0.05;
      this.juice.addShake(0.45);
      this.camera.triggerPunchZoom(0.1);
      this.emitSfx('metal_clang', { gain: 0.85 });
      this.emitVoice('angry_growl', 145, 3);
      this.juice.spawnPopup(`BOSS ${slice.boss.bossNumber}: ${slice.boss.name.toUpperCase()}`, this.arenaW * 0.5, this.arenaH * 0.34, {
        color: '#FF3B5C',
        fontSize: 48,
        life: 1.0,
      });
    } else if (slice.subPhase === 'fight') {
      this.heroRig.setExpression('angry');
      activeBossRig?.setExpression('angry');
      this.bossHpRatio = 1.0;
      this.bossLagHpRatio = 1.0;
      this.emitSfx('whoosh', { gain: 0.76 });
    } else if (slice.subPhase === 'defeat') {
      this.bossHpRatio = 0;
      this.heroRig.setExpression('happy');
      activeBossRig?.setExpression('dizzy');
      this.juice.addShake(0.75);
      this.juice.triggerHitStop(3);
      this.camera.triggerPunchZoom(0.18);
      this.emitSfx('explosion', { gain: 0.96 });
      this.emitVoice('panic_gasp', 150, 2);
      this.juice.emitBurst('flame', this.bossPos.x, this.bossPos.y, 44, slice.boss.glowColor, 180, 540, 12);
      this.juice.emitBurst('shockwave_ring', this.bossPos.x, this.bossPos.y, 1, '#FEE364', 0, 0, 32);
      this.juice.spawnPopup(`${slice.boss.name.toUpperCase()} DEFEATED!`, this.arenaW * 0.5, this.arenaH * 0.34, {
        color: '#22C55E',
        fontSize: 52,
        life: 1.0,
      });
    } else if (slice.subPhase === 'upgrade') {
      this.heroRig.setExpression('happy');
      this.heroHpRatio = 1.0;
      this.heroLagHpRatio = 1.0;
      this.emitBgmMood('playful');
      this.emitSfx('victory_jingle', { gain: 0.86 });
      this.emitNote(slice.bossIdx * 2 + 2, { frameOffset: 2 });
      this.emitNote(slice.bossIdx * 2 + 4, { frameOffset: 6 });
      this.emitNote(slice.bossIdx * 2 + 6, { frameOffset: 10 });
      this.juice.emitBurst('spark', this.arenaW * 0.5, this.arenaH * 0.48, 36, '#FEE364', 140, 400, 10);
    }
  }

  private updateBossFight(
    slice: T10Slice,
    floorY: number,
    heroR: number,
    bossR: number,
    timeSec: number,
    _dt: number,
  ): void {
    const isVert = this.config.format === '9:16';
    const heroHomeX = this.arenaW * (isVert ? 0.24 : 0.22);
    const bossHomeX = this.arenaW * (isVert ? 0.72 : 0.76);
    const bossHoverY = floorY - bossR - (isVert ? 120 : 105);

    if (slice.subPhase === 'enter') {
      const drop = evaluateEasing('easeOutBounce', slice.subT);
      this.heroPos = { x: heroHomeX, y: floorY - heroR };
      this.bossPos = { x: bossHomeX, y: lerp(-bossR, bossHoverY, drop) };
      this.bossHpRatio = clamp(slice.subT, 0.05, 1);
      this.bossLagHpRatio = this.bossHpRatio;
      this.camera.targetX = 0;
      return;
    }

    if (slice.subPhase === 'defeat') {
      const stepU = evaluateEasing('easeInOutCubic', clamp(slice.subT * 1.4, 0, 1));
      this.heroPos = { x: lerp(heroHomeX, heroHomeX + 86, stepU), y: floorY - heroR };
      this.heroRot = (this.heroPos.x - heroHomeX) / Math.max(12, heroR);
      const dropU = evaluateEasing('easeOutBounce', slice.subT);
      this.bossPos = {
        x: lerp(bossHomeX, bossHomeX + 36, slice.subT),
        y: lerp(bossHoverY, floorY - bossR * 0.8, dropU),
      };
      this.bossRot = slice.subT * Math.PI * 2;
      this.bossHpRatio = 0;
      this.camera.targetX = 0;
      return;
    }

    if (slice.subPhase === 'upgrade') {
      const centerU = evaluateEasing('easeInOutCubic', clamp(slice.subT * 1.8, 0, 1));
      this.heroPos = { x: lerp(heroHomeX + 60, this.arenaW * 0.5, centerU), y: floorY - heroR };
      this.heroRot = (this.heroPos.x - heroHomeX) / Math.max(12, heroR);
      this.camera.targetX = 0;
      return;
    }

    // Active combat loop: Hero performs attack-reactive dodges & counters; Boss telegraphs lunges/slams
    const attackCount = 6;
    const bucket = Math.floor(slice.subT * attackCount);
    const localCycle = (slice.subT * attackCount) % 1;
    const cycleKey = `${slice.bossIdx}_${bucket}`;
    const dashSpan = isVert ? 130 : 210;
    const pattern = slice.boss.attackPattern;

    if (pattern === 'sweeping_laser' || pattern === 'dual_beams') {
      // Crouch-slide low under laser sweep, then roll forward into counter stance
      if (localCycle < 0.18) {
        this.heroPos = { x: heroHomeX, y: floorY - heroR };
        if (this.crouchCycleKey !== cycleKey) {
          this.crouchCycleKey = cycleKey;
          this.heroRig.triggerAnticipationCrouch(0.28);
        }
      } else if (localCycle < 0.56) {
        const slideU = (localCycle - 0.18) / 0.38;
        this.heroDuck = true;
        const hx = lerp(heroHomeX, heroHomeX + dashSpan, evaluateEasing('easeInOutCubic', slideU));
        this.heroPos = { x: hx, y: floorY - heroR * 0.72 };
        this.heroRot = (hx - heroHomeX) / Math.max(12, heroR);
      } else {
        const retU = (localCycle - 0.56) / 0.44;
        const hx = lerp(heroHomeX + dashSpan, heroHomeX, evaluateEasing('easeInOutCubic', retU));
        this.heroPos = { x: hx, y: floorY - heroR };
        this.heroRot = (hx - heroHomeX) / Math.max(12, heroR);
      }
      const lungeWave = Math.sin(localCycle * Math.PI);
      this.bossPos = {
        x: bossHomeX - lungeWave * 36,
        y: bossHoverY + Math.sin(localCycle * Math.PI * 2) * 14,
      };
    } else if (pattern === 'meteor_slam') {
      // Boss telegraphs lift -> slams onto arena floor -> Hero leaps shockwave!
      if (localCycle < 0.32) {
        const liftU = evaluateEasing('easeInOutCubic', localCycle / 0.32);
        this.bossPos = { x: bossHomeX, y: lerp(bossHoverY, bossHoverY - 76, liftU) };
      } else if (localCycle < 0.54) {
        const slamU = (localCycle - 0.32) / 0.22;
        this.bossPos = { x: lerp(bossHomeX, bossHomeX - 42, slamU), y: lerp(bossHoverY - 76, floorY - bossR, slamU * slamU) };
      } else {
        const recU = (localCycle - 0.54) / 0.46;
        this.bossPos = { x: lerp(bossHomeX - 42, bossHomeX, recU), y: lerp(floorY - bossR, bossHoverY, evaluateEasing('easeOutBack', recU)) };
      }

      if (localCycle < 0.34) {
        this.heroPos = { x: heroHomeX, y: floorY - heroR };
        if (localCycle > 0.2 && this.crouchCycleKey !== cycleKey) {
          this.crouchCycleKey = cycleKey;
          this.heroRig.triggerAnticipationCrouch(0.26);
        }
      } else if (localCycle < 0.82) {
        const jU = (localCycle - 0.34) / 0.48;
        this.heroPos = arcJumpVec2(
          { x: heroHomeX, y: floorY - heroR },
          { x: heroHomeX + dashSpan * 0.75, y: floorY - heroR },
          jU,
          this.arenaH * 0.2,
        );
        this.heroRot = jU * Math.PI * 2;
      } else {
        const landU = (localCycle - 0.82) / 0.18;
        this.heroPos = {
          x: lerp(heroHomeX + dashSpan * 0.75, heroHomeX, evaluateEasing('easeInOutCubic', landU)),
          y: floorY - heroR,
        };
        if (this.landCycleKey !== cycleKey) {
          this.landCycleKey = cycleKey;
          this.heroRig.triggerImpactSquash(0, 1, 0.28);
        }
      }
    } else {
      // radial_orbs / minion_swarm / nova_storm: anticipation crouch -> parabolic dash jump -> grounded counter
      if (localCycle < 0.18) {
        this.heroPos = { x: heroHomeX, y: floorY - heroR };
        if (this.crouchCycleKey !== cycleKey) {
          this.crouchCycleKey = cycleKey;
          this.heroRig.triggerAnticipationCrouch(0.24);
        }
      } else if (localCycle < 0.74) {
        const jU = (localCycle - 0.18) / 0.56;
        const targetX = bucket % 2 === 0 ? heroHomeX + dashSpan : heroHomeX + dashSpan * 0.65;
        this.heroPos = arcJumpVec2(
          { x: heroHomeX, y: floorY - heroR },
          { x: targetX, y: floorY - heroR },
          jU,
          this.arenaH * 0.18,
        );
        this.heroRot = jU * Math.PI * 2;
      } else {
        const retU = (localCycle - 0.74) / 0.26;
        const fromX = bucket % 2 === 0 ? heroHomeX + dashSpan : heroHomeX + dashSpan * 0.65;
        this.heroPos = {
          x: lerp(fromX, heroHomeX, evaluateEasing('easeInOutCubic', retU)),
          y: floorY - heroR,
        };
        if (this.landCycleKey !== cycleKey) {
          this.landCycleKey = cycleKey;
          this.heroRig.triggerImpactSquash(0, 1, 0.24);
        }
      }
      const lungeU = localCycle < 0.45 ? localCycle / 0.45 : 1 - (localCycle - 0.45) / 0.55;
      this.bossPos = {
        x: bossHomeX - Math.sin(lungeU * Math.PI) * 44,
        y: bossHoverY - Math.sin(localCycle * Math.PI) * 28,
      };
    }

    this.camera.targetX = clamp((this.heroPos.x - this.arenaW * 0.36) * 0.18, -this.arenaW * 0.1, this.arenaW * 0.1);

    // Fire counter-attack hit once per bucket!
    if (bucket !== this.nextAttackBucket && bucket < attackCount) {
      this.nextAttackBucket = bucket;
      const isCrit = bucket === attackCount - 1 || bucket % 2 === 1;
      const nextHp = clamp(1 - (bucket + 1) / attackCount, 0.04, 1);
      this.bossHpRatio = nextHp;
      this.bossHitFlash = 1.0;
      // Dramatic boss graze chip damage on mid-fight exchanges for fighting-game tension!
      if (bucket === 1 || bucket === 3) {
        this.heroHpRatio = clamp(this.heroHpRatio - (bucket === 3 ? 0.28 : 0.22), 0.26, 1);
      }

      const heroLevel = this.getHeroLevel(slice);
      const dmgVal = Math.round((slice.boss.maxHp / attackCount) * (isCrit ? 1.25 : 0.9));
      const dx = this.bossPos.x - this.heroPos.x;
      const dy = this.bossPos.y - this.heroPos.y;
      this.projectiles.push({
        x: this.heroPos.x + heroR,
        y: this.heroPos.y,
        vx: dx * 3.8,
        vy: dy * 3.8,
        color: isCrit ? '#FEE364' : this.config.characters.hero.palette.bodyMid,
        life: 0.28,
      });

      this.juice.addShake(isCrit ? 0.36 : 0.18);
      if (isCrit) {
        this.juice.triggerHitStop(2);
        this.camera.triggerPunchZoom(0.08);
      }
      this.emitSfx(isCrit ? 'explosion' : 'laser_zap', {
        gain: isCrit ? 0.85 : 0.68,
        pitchMul: 0.95 + bucket * 0.06,
      });
      this.emitNote(bucket + heroLevel, { gain: 0.72 });
      this.juice.emitBurst('spark', this.bossPos.x - bossR * 0.4, this.bossPos.y, isCrit ? 22 : 12, '#FEE364', 150, 420, 9);
      this.juice.spawnPopup(
        isCrit ? `CRIT -${dmgVal}!` : `-${dmgVal}`,
        this.bossPos.x + this.rng.range(-40, 40),
        this.bossPos.y - bossR * 0.8,
        {
          color: isCrit ? '#FEE364' : '#FFFFFF',
          fontSize: isCrit ? 44 : 34,
          life: 0.72,
        },
      );
    }
  }

  public render(ctx: Canvas2DLike, width: number, height: number, options?: RenderOptions): void {
    const timeSec = this.frameIndex / this.config.fps;
    const progress = clamp(this.frameIndex / Math.max(1, this.totalFrames), 0, 1);
    const slice = this.getTimelineSlice(timeSec);
    const heroLevel = this.getHeroLevel(slice);
    const heroPower = this.getHeroPower(heroLevel);

    ctx.save();
    ctx.fillStyle = '#060A14';
    ctx.fillRect(0, 0, width, height);
    ctx.scale(width / this.arenaW, height / this.arenaH);
    const w = this.arenaW;
    const h = this.arenaH;

    if (slice.phase === 'intro') {
      this.renderCampaignIntro(ctx, w, h, timeSec);
    } else if (slice.phase === 'victory') {
      this.renderGrandVictory(ctx, w, h, slice, timeSec, heroLevel);
    } else {
      this.renderBossArena(ctx, w, h, slice, timeSec, heroLevel);
      if (slice.subPhase === 'upgrade') {
        this.renderUpgradeShopModal(ctx, w, h, slice, heroLevel, heroPower, timeSec);
      } else {
        this.renderDualFightingHpBars(ctx, w, h, slice.boss, heroLevel, timeSec);
      }
    }

    // Smooth scene transition entering each boss arena
    if (slice.phase === 'boss' && slice.localT < 0.07) {
      const tp = 1 - clamp(slice.localT / 0.07, 0, 1);
      drawSceneTransition(ctx, w, h, slice.bossIdx % 2 === 0 ? 'flash_cut' : 'iris_wipe', tp, w * 0.5, h * 0.5);
    }

    renderHud(
      ctx,
      {
        format: this.config.format,
        width: w,
        height: h,
        hookText: this.config.hookText,
        levelBadgeText:
          slice.phase === 'victory'
            ? `MAX LVL ${heroLevel} HERO!`
            : slice.phase === 'intro'
              ? this.params.campaignTitle.toUpperCase()
              : `BOSS ${slice.boss.bossNumber}/${this.params.bosses.length}: ${slice.boss.name.toUpperCase()}`,
        counterLabel: `LVL ${heroLevel} PWR`,
        counterValue: `${heroPower}`,
        progress: {
          value: progress,
          heroColor: this.config.characters.hero.palette.bodyMid,
        },
        ctaText: slice.phase === 'victory' ? this.config.ctaText : undefined,
        showSafeZones: options?.showSafeZones,
        timeSec,
      },
      this.tokens,
    );

    // Subtle Roguelite "BEST" record notch on the campaign progress rail
    this.renderRogueliteBestNotch(ctx, w, h, progress, timeSec);

    ctx.restore();
  }

  private renderCampaignIntro(ctx: Canvas2DLike, w: number, h: number, timeSec: number): void {
    drawVerticalGradientBg(ctx, w, h, '#1C0D2E', '#090714');
    drawRadialSunburst(ctx, w * 0.5, h * 0.54, Math.hypot(w, h) * 0.68, '#170924', '#2F0E3E', timeSec * 0.3, 18);

    const floorY = h * this.getFloorYRatio();
    // Sleek dark/neon arena floor trim (no industrial hazard stripe on intro card)
    ctx.fillStyle = '#1E1B4B';
    ctx.fillRect(0, floorY, w, h - floorY);
    ctx.fillStyle = '#A855F7';
    ctx.fillRect(0, floorY, w, 5);
    ctx.strokeStyle = '#0B0C10';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, floorY);
    ctx.lineTo(w, floorY);
    ctx.stroke();

    // Hero on left facing boss silhouettes lined up on right
    const hr = this.config.format === '9:16' ? 54 : 64;
    drawContactShadow(ctx, this.heroPos.x, floorY, hr, Math.max(0, floorY - (this.heroPos.y + hr)));
    this.heroRig.render(ctx, {
      x: this.heroPos.x,
      y: this.heroPos.y,
      radius: hr,
      rotation: this.heroRot,
      overrideExpression: 'angry',
    });

    const count = Math.min(6, this.bossRigs.length);
    for (let i = 0; i < count; i += 1) {
      const rig = this.bossRigs[i]!;
      const bx = lerp(w * 0.54, w * 0.86, i / Math.max(1, count - 1));
      const br = 52 + i * 4;
      const by = floorY - br - (i % 2) * 58;
      drawContactShadow(ctx, bx, floorY, br, Math.max(0, floorY - (by + br)));
      rig.render(ctx, { x: bx, y: by, radius: br, overrideExpression: 'evil' });
    }

    drawOutlinedText(ctx, `${this.params.bosses.length} GIANT BOSSES AWAIT!`, w * 0.5, h * 0.25, {
      font: buildCanvasFont('display', fitTextSize(ctx, `${this.params.bosses.length} GIANT BOSSES AWAIT!`, w * 0.78, DISPLAY_FONT_FAMILY, 50, 22, 800), 800),
      fillStyle: '#FEE364',
      strokeStyle: '#0B0C10',
      lineWidth: 8,
    });
    this.juice.renderPopups(ctx);
  }

  private renderBossArena(
    ctx: Canvas2DLike,
    w: number,
    h: number,
    slice: T10Slice,
    timeSec: number,
    heroLevel: number,
  ): void {
    const floorRatio = this.getFloorYRatio();
    const bleedPx = computeCameraBleedPx(this.camera, w, h);
    const bossSeed = hashSeed(this.seed, slice.bossIdx);

    ctx.save();
    this.camera.applyTransform(ctx, w, h, this.juice.getShakeOffset());

    const floorY = drawSceneryBackground(ctx, w, h, slice.boss.scenery, {
      timeSec,
      cameraX: this.camera.x,
      cameraY: this.camera.y,
      bleedPx,
      variant: slice.boss.variant,
      floorYRatio: floorRatio,
      roomLabel: slice.boss.title,
      seed: bossSeed,
    });

    if (isIndustrialScenery(slice.boss.scenery)) {
      drawHazardStripe(ctx, 0, floorY, w, 16, 22);
    } else {
      ctx.fillStyle = hexToRgba('#0B0C10', 0.25);
      ctx.fillRect(-bleedPx, floorY, w + bleedPx * 2, 6);
    }

    const isVert = this.config.format === '9:16';
    const heroR = isVert ? 48 : 54;
    const bossR = isVert ? 98 : 122;

    // Render boss attack pattern during fight
    if (slice.subPhase === 'fight') {
      this.renderBossAttackPattern(ctx, w, h, floorY, slice.boss, timeSec);
    }

    // Hero level-up glowing aura rings (grows richer with heroLevel!)
    if (heroLevel > 1) {
      ctx.save();
      ctx.strokeStyle = hexToRgba('#FEE364', 0.55);
      ctx.lineWidth = 4 + Math.min(6, heroLevel);
      ctx.beginPath();
      ctx.arc(this.heroPos.x, this.heroPos.y, heroR + 12 + Math.sin(timeSec * 10) * 5, 0, Math.PI * 2);
      ctx.stroke();
      // Orbiting unlocked power-up mini icons
      const unlocked = Math.min(heroLevel - 1, this.params.bosses.length);
      for (let u = 0; u < unlocked; u += 1) {
        const ang = timeSec * 2.8 + (u / Math.max(1, unlocked)) * Math.PI * 2;
        const ox = this.heroPos.x + Math.cos(ang) * (heroR + 36);
        const oy = this.heroPos.y + Math.sin(ang) * (heroR + 26);
        drawProp(ctx, this.params.bosses[u]!.rewardUpgradeIcon, { x: ox, y: oy, size: 36, timeSec });
      }
      ctx.restore();
    }

    // Hero energy counter-attack bolts
    for (const pr of this.projectiles) {
      ctx.save();
      ctx.shadowColor = pr.color;
      ctx.shadowBlur = 18;
      ctx.fillStyle = pr.color;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Contact shadows & Characters
    drawContactShadow(ctx, this.heroPos.x, floorY, heroR, Math.max(0, floorY - (this.heroPos.y + heroR)));
    this.heroRig.renderTrail(ctx);
    if (this.heroDuck) {
      ctx.save();
      ctx.translate(this.heroPos.x, floorY);
      ctx.scale(1.22, 0.72);
      this.heroRig.render(ctx, { x: 0, y: -heroR, radius: heroR, rotation: this.heroRot });
      ctx.restore();
    } else {
      this.heroRig.render(ctx, { x: this.heroPos.x, y: this.heroPos.y, radius: heroR, rotation: this.heroRot });
    }

    const bossRig = this.bossRigs[slice.bossIdx];
    if (bossRig && slice.subPhase !== 'upgrade') {
      drawContactShadow(ctx, this.bossPos.x, floorY, bossR * 0.9, Math.max(0, floorY - (this.bossPos.y + bossR)));
      bossRig.renderTrail(ctx);
      bossRig.render(ctx, {
        x: this.bossPos.x,
        y: this.bossPos.y,
        radius: bossR,
        rotation: this.bossRot,
        crackProgress: slice.subPhase === 'defeat' ? 1 : clamp(1 - this.bossHpRatio, 0, 0.85),
        alpha: slice.subPhase === 'defeat' ? clamp(1 - slice.subT * 0.85, 0.15, 1) : 1,
      });

      // White hit-flash feedback ring when Hero lands a counter-attack
      if (this.bossHitFlash > 0.05) {
        ctx.save();
        ctx.fillStyle = hexToRgba('#FFFFFF', this.bossHitFlash * 0.55);
        ctx.beginPath();
        ctx.arc(this.bossPos.x, this.bossPos.y, bossR * 1.04, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    this.juice.renderParticles(ctx);
    this.juice.renderPopups(ctx);

    drawSceneryForeground(ctx, w, h, slice.boss.scenery, {
      timeSec,
      cameraX: this.camera.x,
      cameraY: this.camera.y,
      bleedPx,
      variant: slice.boss.variant,
      floorYRatio: floorRatio,
      seed: bossSeed,
    });
    ctx.restore();
  }

  private renderBossAttackPattern(
    ctx: Canvas2DLike,
    w: number,
    _h: number,
    floorY: number,
    boss: NormalizedBoss,
    timeSec: number,
  ): void {
    const bx = this.bossPos.x;
    const by = this.bossPos.y;
    ctx.save();

    switch (boss.attackPattern) {
      case 'radial_orbs': {
        const ringCycle = (timeSec * 1.2) % 1;
        const dist = lerp(90, 560, ringCycle);
        const count = 8;
        ctx.shadowColor = boss.glowColor;
        ctx.shadowBlur = 16;
        for (let i = 0; i < count; i += 1) {
          const a = timeSec * 1.1 + (i / count) * Math.PI * 2;
          const ox = bx + Math.cos(a) * dist;
          const oy = by + Math.sin(a) * dist;
          ctx.fillStyle = boss.glowColor;
          ctx.beginPath();
          ctx.arc(ox, oy, 18, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(ox, oy, 8, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'sweeping_laser': {
        const sweepAngle = Math.PI + Math.sin(timeSec * 2.4) * 0.42;
        const len = w * 0.78;
        const ex = bx + Math.cos(sweepAngle) * len;
        const ey = by + Math.sin(sweepAngle) * len;
        ctx.shadowColor = '#FF004C';
        ctx.shadowBlur = 24;
        ctx.strokeStyle = '#FF004C';
        ctx.lineWidth = 26;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.strokeStyle = '#FFF0F5';
        ctx.lineWidth = 9;
        ctx.stroke();
        break;
      }
      case 'meteor_slam': {
        for (let m = 0; m < 3; m += 1) {
          const cyc = (timeSec * 1.3 + m * 0.33) % 1;
          const mx = w * (0.2 + m * 0.16);
          const my = lerp(floorY - 520, floorY - 26, cyc * cyc);
          drawProp(ctx, 'mini_sun', { x: mx, y: my, size: 74, timeSec: timeSec + m });
        }
        // Floor shockwave arc
        const waveR = ((timeSec * 420) % 520) + 60;
        ctx.strokeStyle = hexToRgba('#FF7B00', clamp(1 - waveR / 580, 0, 1));
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(bx, floorY, waveR, Math.PI, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'minion_swarm': {
        for (let d = 0; d < 5; d += 1) {
          const ang = timeSec * 2.5 + (d / 5) * Math.PI * 2;
          const dx = lerp(bx, this.heroPos.x + 120, 0.35 + 0.3 * Math.sin(timeSec * 2.2 + d)) + Math.cos(ang) * 90;
          const dy = by + Math.sin(ang) * 110;
          ctx.fillStyle = boss.bodyMid;
          ctx.strokeStyle = '#0B0C10';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(dx, dy, 22, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(dx - 6, dy - 2, 4, 0, Math.PI * 2);
          ctx.arc(dx + 6, dy - 2, 4, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
      case 'dual_beams': {
        const len = w * 0.72;
        for (const dir of [-1, 1] as const) {
          const ang = Math.PI + dir * (0.18 + 0.25 * Math.sin(timeSec * 3.2));
          ctx.shadowColor = boss.glowColor;
          ctx.shadowBlur = 20;
          ctx.strokeStyle = boss.glowColor;
          ctx.lineWidth = 18;
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(ang) * len, by + Math.sin(ang) * len);
          ctx.stroke();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 6;
          ctx.stroke();
        }
        break;
      }
      case 'nova_storm': {
        // Rotating cosmic vortex + orbs + twin lightning beams!
        ctx.strokeStyle = hexToRgba(boss.glowColor, 0.55);
        ctx.lineWidth = 6;
        for (let ring = 1; ring <= 3; ring += 1) {
          ctx.beginPath();
          ctx.arc(bx, by, ring * 115 + Math.sin(timeSec * 8 + ring) * 12, 0, Math.PI * 2);
          ctx.stroke();
        }
        for (let i = 0; i < 10; i += 1) {
          const a = timeSec * 2.2 + (i / 10) * Math.PI * 2;
          const dist = 160 + (i % 2) * 130;
          ctx.fillStyle = i % 2 === 0 ? '#FEE364' : boss.glowColor;
          ctx.beginPath();
          ctx.arc(bx + Math.cos(a) * dist, by + Math.sin(a) * dist, 16, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
    }

    ctx.restore();
  }

  private renderDualFightingHpBars(
    ctx: Canvas2DLike,
    w: number,
    h: number,
    boss: NormalizedBoss,
    heroLevel: number,
    timeSec: number,
  ): void {
    const isVert = this.config.format === '9:16';
    const zones = getSafeZonesForFormat(this.config.format, this.tokens);
    const slot = rectToPixels(zones.livesBar, w, h);
    const totalW = isVert ? slot.w : Math.min(w * 0.72, 1280);
    const barH = isVert ? 42 : 48;
    const centerX = isVert ? slot.x + slot.w * 0.5 : w * 0.5;
    const topY = isVert ? slot.y + 4 : slot.y + 6;
    const vsGap = isVert ? 34 : 42;
    const halfW = (totalW - vsGap * 2) * 0.5;

    const leftX = centerX - vsGap - halfW;
    const rightX = centerX + vsGap;

    ctx.save();

    // --- LEFT BAR: HERO HP (fills right-to-left toward VS emblem, classic fighting game!) ---
    drawRoundedRect(ctx, leftX, topY, halfW, barH, 14);
    ctx.fillStyle = hexToRgba('#0F172A', 0.92);
    ctx.fill();
    ctx.strokeStyle = this.heroHpRatio < 0.35 && Math.sin(timeSec * 16) > 0 ? '#FF3B5C' : '#0B0C10';
    ctx.lineWidth = 4.5;
    ctx.stroke();

    const innerW = halfW - 10;
    if (this.heroLagHpRatio > 0.005) {
      const lagW = Math.max(10, innerW * this.heroLagHpRatio);
      drawRoundedRect(ctx, leftX + halfW - 5 - lagW, topY + 5, lagW, barH - 10, 10);
      ctx.fillStyle = '#FEF08A';
      ctx.fill();
    }
    if (this.heroHpRatio > 0.005) {
      const fillW = Math.max(10, innerW * this.heroHpRatio);
      const heroGrad = ctx.createLinearGradient(leftX, topY, leftX + halfW, topY);
      heroGrad.addColorStop(0, '#4AE8C6');
      heroGrad.addColorStop(0.55, '#22C55E');
      heroGrad.addColorStop(1, '#FEE364');
      drawRoundedRect(ctx, leftX + halfW - 5 - fillW, topY + 5, fillW, barH - 10, 10);
      ctx.fillStyle = heroGrad;
      ctx.fill();
    }

    const heroMaxHp = 100 * heroLevel;
    const heroCurHp = Math.round(heroMaxHp * this.heroHpRatio);
    const heroLabel = `${this.config.characters.hero.name.toUpperCase()} ${heroCurHp}/${heroMaxHp}`;
    drawOutlinedText(ctx, heroLabel, leftX + halfW * 0.5, topY + barH * 0.5 + 1, {
      font: buildCanvasFont('hud', fitTextSize(ctx, heroLabel, halfW - 22, HUD_FONT_FAMILY, 19, 11, 800), 800),
      fillStyle: '#FFFFFF',
      strokeStyle: '#0B0C10',
      lineWidth: 4,
    });

    // --- RIGHT BAR: GIANT BOSS HP (fills left-to-right from VS emblem) ---
    drawRoundedRect(ctx, rightX, topY, halfW, barH, 14);
    ctx.fillStyle = hexToRgba('#0F172A', 0.92);
    ctx.fill();
    ctx.strokeStyle = this.bossHpRatio < 0.25 && Math.sin(timeSec * 16) > 0 ? '#FEE364' : '#0B0C10';
    ctx.lineWidth = 4.5;
    ctx.stroke();

    if (this.bossLagHpRatio > 0.005) {
      const lagW = Math.max(10, innerW * this.bossLagHpRatio);
      drawRoundedRect(ctx, rightX + 5, topY + 5, lagW, barH - 10, 10);
      ctx.fillStyle = '#FEF08A';
      ctx.fill();
    }
    if (this.bossHpRatio > 0.005) {
      const fillW = Math.max(10, innerW * this.bossHpRatio);
      const bossGrad = ctx.createLinearGradient(rightX, topY, rightX + halfW, topY);
      bossGrad.addColorStop(0, '#DC2626');
      bossGrad.addColorStop(0.55, '#EF4444');
      bossGrad.addColorStop(1, '#FF7B00');
      drawRoundedRect(ctx, rightX + 5, topY + 5, fillW, barH - 10, 10);
      ctx.fillStyle = bossGrad;
      ctx.fill();
    }

    const curHp = Math.round(boss.maxHp * this.bossHpRatio);
    const bossLabel = `${boss.name.toUpperCase()} ${curHp}/${boss.maxHp}`;
    drawOutlinedText(ctx, bossLabel, rightX + halfW * 0.5, topY + barH * 0.5 + 1, {
      font: buildCanvasFont('hud', fitTextSize(ctx, bossLabel, halfW - 22, HUD_FONT_FAMILY, 19, 11, 800), 800),
      fillStyle: '#FFFFFF',
      strokeStyle: '#0B0C10',
      lineWidth: 4,
    });

    // --- CENTER "VS" MEDALLION EMBLEM ---
    const vsR = isVert ? 27 : 31;
    const vsPulse = 1 + 0.06 * Math.sin(timeSec * 10);
    ctx.save();
    ctx.translate(centerX, topY + barH * 0.5);
    ctx.scale(vsPulse, vsPulse);
    const vsGrad = ctx.createRadialGradient(-6, -6, 4, 0, 0, vsR);
    vsGrad.addColorStop(0, '#FEF08A');
    vsGrad.addColorStop(0.55, '#F59E0B');
    vsGrad.addColorStop(1, '#991B1B');
    ctx.fillStyle = vsGrad;
    ctx.strokeStyle = '#0B0C10';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, vsR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    drawOutlinedText(ctx, 'VS', 0, 2, {
      font: buildCanvasFont('display', isVert ? 26 : 30, 800),
      fillStyle: '#FFFFFF',
      strokeStyle: '#0B0C10',
      lineWidth: 5,
    });
    ctx.restore();

    ctx.restore();
  }

  private renderRogueliteBestNotch(
    ctx: Canvas2DLike,
    w: number,
    h: number,
    progress: number,
    timeSec: number,
  ): void {
    const zones = getSafeZonesForFormat(this.config.format, this.tokens);
    const bar = rectToPixels(zones.progressBar, w, h);
    const bossCount = Math.max(1, this.params.bosses.length);
    const bestRatio = 0.68; // Previous roguelite run high-water mark
    const surpassed = progress >= bestRatio;

    ctx.save();
    // Subtle boss segment ticks on the campaign progress rail
    ctx.strokeStyle = hexToRgba('#0B0C10', 0.65);
    ctx.lineWidth = 2.5;
    for (let i = 1; i < bossCount; i += 1) {
      const tx = bar.x + (i / bossCount) * bar.w;
      ctx.beginPath();
      ctx.moveTo(tx, bar.y + 4);
      ctx.lineTo(tx, bar.y + bar.h - 4);
      ctx.stroke();
    }

    // Vertical Roguelite "BEST" notch line + compact tag above bar
    const notchX = bar.x + bestRatio * bar.w;
    const notchColor = surpassed ? '#4ADE80' : '#FEE364';
    ctx.strokeStyle = notchColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(notchX, bar.y - 8);
    ctx.lineTo(notchX, bar.y + bar.h + 4);
    ctx.stroke();

    const tagText = surpassed ? 'NEW BEST!' : 'BEST';
    const tagW = surpassed ? 106 : 62;
    const tagH = 22;
    const pulse = surpassed ? 1 + 0.08 * Math.sin(timeSec * 14) : 1;
    ctx.save();
    ctx.translate(notchX, bar.y - 19);
    ctx.scale(pulse, pulse);
    drawRoundedRect(ctx, -tagW * 0.5, -tagH * 0.5, tagW, tagH, 7);
    ctx.fillStyle = surpassed ? '#15803D' : '#92400E';
    ctx.fill();
    ctx.strokeStyle = notchColor;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    drawOutlinedText(ctx, tagText, 0, 0.5, {
      font: buildCanvasFont('hud', 12, 800),
      fillStyle: '#FFFFFF',
      strokeStyle: '#0B0C10',
      lineWidth: 3,
    });
    ctx.restore();

    ctx.restore();
  }

  private renderUpgradeShopModal(
    ctx: Canvas2DLike,
    w: number,
    h: number,
    slice: T10Slice,
    heroLevel: number,
    heroPower: number,
    timeSec: number,
  ): void {
    const popScale = evaluateEasing('easeOutBack', clamp(slice.subT * 2.8, 0, 1));
    ctx.save();
    ctx.fillStyle = hexToRgba('#060914', 0.62);
    ctx.fillRect(0, 0, w, h);

    const mw = w * (this.config.format === '9:16' ? 0.74 : 0.54);
    const mh = this.config.format === '9:16' ? 370 : 390;
    ctx.translate(w * 0.5, h * (this.config.format === '9:16' ? 0.45 : 0.48));
    ctx.scale(popScale, popScale);

    drawRoundedRect(ctx, -mw / 2, -mh / 2, mw, mh, 28);
    ctx.fillStyle = '#0F172A';
    ctx.fill();
    ctx.strokeStyle = '#FEE364';
    ctx.lineWidth = 7;
    ctx.stroke();

    drawOutlinedText(ctx, 'UPGRADE SHOP — POWER-UP UNLOCKED!', 0, -mh * 0.36, {
      font: buildCanvasFont('display', fitTextSize(ctx, 'UPGRADE SHOP — POWER-UP UNLOCKED!', mw - 50, DISPLAY_FONT_FAMILY, 34, 16, 800), 800),
      fillStyle: '#FEE364',
      strokeStyle: '#0B0C10',
      lineWidth: 6,
    });

    // Unlocked upgrade prop spotlight
    drawProp(ctx, slice.boss.rewardUpgradeIcon, {
      x: 0,
      y: -mh * 0.04 + Math.sin(timeSec * 6) * 8,
      size: 136,
      timeSec,
    });

    drawOutlinedText(ctx, `+ ${slice.boss.rewardUpgradeName.toUpperCase()}`, 0, mh * 0.2, {
      font: buildCanvasFont('display', 36, 800),
      fillStyle: '#00E5FF',
      strokeStyle: '#0B0C10',
      lineWidth: 6,
    });

    drawOutlinedText(
      ctx,
      `${this.config.characters.hero.name.toUpperCase()}: LVL ${heroLevel - 1} -> LVL ${heroLevel}  (PWR ${heroPower})`,
      0,
      mh * 0.36,
      {
        font: buildCanvasFont('hud', 22, 800),
        fillStyle: '#4ADE80',
        strokeStyle: '#0B0C10',
        lineWidth: 4.5,
      },
    );
    ctx.restore();
  }

  private renderGrandVictory(
    ctx: Canvas2DLike,
    w: number,
    h: number,
    _slice: T10Slice,
    timeSec: number,
    heroLevel: number,
  ): void {
    const floorRatio = this.getFloorYRatio();
    const bleedPx = computeCameraBleedPx(this.camera, w, h);
    const vicSeed = hashSeed(this.seed, 'victory');

    ctx.save();
    this.camera.applyTransform(ctx, w, h, this.juice.getShakeOffset());

    const floorY = drawSceneryBackground(ctx, w, h, 'treasure_vault', {
      timeSec,
      cameraX: this.camera.x,
      cameraY: this.camera.y,
      bleedPx,
      floorYRatio: floorRatio,
      roomLabel: 'ALL BOSSES CLEARED',
      seed: vicSeed,
    });

    drawRadialSunburst(ctx, w * 0.5, floorY - 180, Math.max(w, h) * 0.7, hexToRgba('#451A03', 0.45), hexToRgba('#F59E0B', 0.24), timeSec * 0.4, 18);

    const hr = this.config.format === '9:16' ? 68 : 78;
    drawContactShadow(ctx, this.heroPos.x, floorY, hr, Math.max(0, floorY - (this.heroPos.y + hr)));

    // Orbiting ring of ALL unlocked upgrades around the max-level Hero!
    for (let i = 0; i < this.params.bosses.length; i += 1) {
      const ang = timeSec * 2.2 + (i / this.params.bosses.length) * Math.PI * 2;
      const ox = this.heroPos.x + Math.cos(ang) * (hr * 2.2);
      const oy = this.heroPos.y + Math.sin(ang) * (hr * 1.45);
      drawProp(ctx, this.params.bosses[i]!.rewardUpgradeIcon, { x: ox, y: oy, size: 68, timeSec });
    }

    this.heroRig.render(ctx, {
      x: this.heroPos.x,
      y: this.heroPos.y,
      radius: hr,
      rotation: this.heroRot,
      overrideExpression: 'happy',
    });
    drawEmoteBubble(ctx, 'heart', this.heroPos.x + hr * 1.1, this.heroPos.y - hr * 1.3, 66, timeSec);

    drawOutlinedText(ctx, `MAX LEVEL ${heroLevel} — ${this.params.victoryBannerText.toUpperCase()}`, w * 0.5, h * 0.3, {
      font: buildCanvasFont('display', fitTextSize(ctx, `MAX LEVEL ${heroLevel} — ${this.params.victoryBannerText.toUpperCase()}`, w * 0.78, DISPLAY_FONT_FAMILY, 46, 18, 800), 800),
      fillStyle: '#FEE364',
      strokeStyle: '#0B0C10',
      lineWidth: 7,
    });

    drawWeatherOverlay(ctx, w, h, 'confetti', timeSec, this.seed);
    this.juice.renderParticles(ctx);
    this.juice.renderPopups(ctx);

    drawSceneryForeground(ctx, w, h, 'treasure_vault', {
      timeSec,
      cameraX: this.camera.x,
      cameraY: this.camera.y,
      bleedPx,
      floorYRatio: floorRatio,
      seed: vicSeed,
    });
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
    const chapters: ChapterMarker[] = [
      { timeSec: 0, frameIndex: 0, title: `Campaign Start: ${this.params.campaignTitle}` },
    ];
    for (let i = 0; i < this.params.bosses.length; i += 1) {
      const b = this.params.bosses[i]!;
      const t = this.bossStarts[i]!;
      chapters.push({
        timeSec: t,
        frameIndex: Math.round(t * this.config.fps),
        title: `Boss ${b.bossNumber}: ${b.name} (${b.title})`,
      });
    }
    const vicStart = Math.max(0, this.config.durationSec - this.victoryDur);
    chapters.push({
      timeSec: vicStart,
      frameIndex: Math.round(vicStart * this.config.fps),
      title: `Victory: ${this.params.victoryBannerText}`,
    });
    return buildEpisodeMetadata(this.config, chapters);
  }
}
