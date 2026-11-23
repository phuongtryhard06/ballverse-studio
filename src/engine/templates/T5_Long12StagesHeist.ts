import { AudioEventLedger } from '../AudioEngine';
import {
  DirectorCamera,
  drawVerticalGradientBg,
  renderHud,
  renderSplitScreen,
} from '../CameraAndHUD';
import { CharacterRig } from '../CharacterRig';
import type { BeatStageAction, StoryBeatSpec } from '../data/seedpitBlueprints';
import { DEFAULT_DESIGN_TOKENS } from '../designTokens';
import { buildCanvasFont, DISPLAY_FONT_FAMILY } from '../fonts';
import { JuiceSystem, arcJumpVec2, evaluateEasing } from '../PhysicsJuice';
import { hashSeed } from '../prng';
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
  ChapterMarker,
  DesignTokens,
  EpisodeConfig,
  EpisodeMetadata,
  ExpressionState,
  PropId,
  RenderOptions,
  SceneryTheme,
  SceneryVariant,
  SimulationEngine,
  T5SolutionType,
  Vec2,
} from '../types';
import { FORMAT_DIMENSIONS } from '../types';
import { clamp, drawOutlinedText, drawRoundedRect, fitTextSize, hexToRgba, lerp } from '../utils/draw';
import { buildEpisodeMetadata } from '../validation';
import { drawEmoteBubble, drawProp } from '../VectorProps';
import { computeCameraBleedPx } from './beatChoreography';

const VALID_T5_SOLUTIONS: readonly T5SolutionType[] = [
  'bounce_over',
  'squeeze_under',
  'brik_smash',
  'parachute_drift',
  'donut_bait',
  'button_accident',
  'disguise',
  'ricochet',
];

function isT5Solution(val: unknown): val is T5SolutionType {
  return typeof val === 'string' && (VALID_T5_SOLUTIONS as readonly string[]).includes(val);
}

function isSceneryTheme(val: unknown): val is SceneryTheme {
  return typeof val === 'string' && (SCENERY_THEMES as readonly string[]).includes(val);
}

function isSceneryVariant(val: unknown): val is SceneryVariant {
  return typeof val === 'string' && (SCENERY_VARIANTS as readonly string[]).includes(val);
}

function inferDefaultSolution(prop: PropId, idx: number): T5SolutionType {
  switch (prop) {
    case 'laser_beam':
      return idx % 2 === 0 ? 'bounce_over' : 'squeeze_under';
    case 'padlock':
      return 'brik_smash';
    case 'security_camera':
    case 'wooden_crate':
      return 'disguise';
    case 'vault_door':
      return 'button_accident';
    case 'trap':
      return 'parachute_drift';
    default:
      return VALID_T5_SOLUTIONS[idx % VALID_T5_SOLUTIONS.length]!;
  }
}

interface NormalizedStage {
  index: number;
  name: string;
  locationLabel?: string;
  obstacleProp: PropId;
  solutionType: T5SolutionType;
  setupCaption: string;
  solutionCaption: string;
  heroExpression: ExpressionState;
  villainReaction: ExpressionState;
  accentColor: string;
  mapPos: Vec2;
  scenery?: SceneryTheme;
  variant?: SceneryVariant;
  stageAction?: BeatStageAction;
  beatSpec?: StoryBeatSpec;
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

  const heroUpper = config.characters.hero.name.toUpperCase();
  const villainUpper = config.characters.villain.name.toUpperCase();

  if (rawStages.length > 0) {
    stages = rawStages.map((st, idx) => {
      const obstacleProp = (typeof st.obstacleProp === 'string'
        ? st.obstacleProp
        : DEFAULT_STAGE_PROPS[idx % DEFAULT_STAGE_PROPS.length]!) as PropId;
      const solutionType = isT5Solution(st.solutionType)
        ? st.solutionType
        : inferDefaultSolution(obstacleProp, idx);
      const rawMap = st.mapPos as { x?: unknown; y?: unknown } | undefined;
      const mapPos: Vec2 =
        rawMap && typeof rawMap.x === 'number' && typeof rawMap.y === 'number'
          ? { x: clamp(rawMap.x, 0.08, 0.92), y: clamp(rawMap.y, 0.15, 0.85) }
          : {
              x: 0.14 + (idx / Math.max(1, rawStages.length - 1)) * 0.72,
              y: 0.68 - (idx % 3) * 0.16,
            };

      return {
        index:
          typeof st.stageNumber === 'number'
            ? st.stageNumber
            : typeof st.index === 'number'
              ? st.index
              : idx + 1,
        name: typeof st.name === 'string' ? st.name : `Level ${idx + 1}`,
        locationLabel: typeof st.locationLabel === 'string' ? st.locationLabel : undefined,
        obstacleProp,
        solutionType,
        setupCaption:
          typeof st.setupCaption === 'string' && st.setupCaption.trim().length > 0
            ? st.setupCaption.trim()
            : `${villainUpper} LOCKS STAGE ${idx + 1}!`,
        solutionCaption:
          typeof st.solutionCaption === 'string' && st.solutionCaption.trim().length > 0
            ? st.solutionCaption.trim()
            : typeof st.solutionSummary === 'string' && st.solutionSummary.trim().length > 0
              ? st.solutionSummary.trim()
              : `${heroUpper} CLEARS THE DEFENSE!`,
        heroExpression: (typeof st.heroExpression === 'string' ? st.heroExpression : 'happy') as ExpressionState,
        villainReaction: (typeof st.villainReaction === 'string'
          ? st.villainReaction
          : typeof st.villainExpression === 'string'
            ? st.villainExpression
            : idx === 0
              ? 'smug'
              : 'panic') as ExpressionState,
        accentColor: typeof st.accentColor === 'string' ? st.accentColor : accents[idx % accents.length]!,
        mapPos,
        scenery: isSceneryTheme(st.scenery) ? st.scenery : undefined,
        variant: isSceneryVariant(st.variant) ? st.variant : undefined,
        stageAction: typeof st.stageAction === 'string' ? (st.stageAction as BeatStageAction) : undefined,
        beatSpec: (typeof st.beatSpec === 'object' && st.beatSpec !== null ? st.beatSpec : undefined) as StoryBeatSpec | undefined,
      };
    });
  } else {
    const count = clamp(typeof p.stageCount === 'number' ? Math.round(p.stageCount) : 8, 1, 20);
    for (let i = 0; i < count; i += 1) {
      const obstacleProp = DEFAULT_STAGE_PROPS[i % DEFAULT_STAGE_PROPS.length]!;
      stages.push({
        index: i + 1,
        name: theme === 'countries_world' ? `Country ${i + 1}` : `Security Level ${i + 1}`,
        obstacleProp,
        solutionType: VALID_T5_SOLUTIONS[i % VALID_T5_SOLUTIONS.length]!,
        setupCaption: `${villainUpper} ARMS LEVEL ${i + 1}!`,
        solutionCaption: `${heroUpper} CLEARS LEVEL ${i + 1}!`,
        heroExpression: 'happy',
        villainReaction: i < 2 ? 'smug' : 'panic',
        accentColor: accents[i % accents.length]!,
        mapPos: {
          x: 0.14 + (i / Math.max(1, count - 1)) * 0.72,
          y: 0.68 - (i % 3) * 0.16,
        },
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
  private memePos: Vec2 = { x: 200, y: 720 };
  private heroRot = 0;
  private villainRot = 0;
  private propState = 0;
  private heroHiddenInCrate = false;
  private baitPos: Vec2 | null = null;
  private buttonActive = false;
  private heroParachuteActive = false;
  private heroSquashY = 1;
  private stageBurstKey = '';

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
    this.heroRot = 0;
    this.villainRot = 0;
    this.propState = 0;
    this.heroHiddenInCrate = false;
    this.baitPos = null;
    this.buttonActive = false;
    this.heroParachuteActive = false;
    this.heroSquashY = 1;
    this.stageBurstKey = '';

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
    const villainR = radius * 1.12;
    const startX = this.arenaW * 0.16;
    const endX = this.arenaW * 0.76;
    const midX = this.arenaW * 0.5;
    const heroGroundY = floorY - radius;
    const villainGroundY = floorY - villainR;

    const moveT =
      slice.phase === 'overview'
        ? 0
        : slice.beat === 'setup'
          ? 0
          : slice.beat === 'solution'
            ? clamp((slice.localT - 0.25) / 0.43, 0, 1)
            : 1;
    const setupT = slice.beat === 'setup' ? clamp(slice.localT / 0.25, 0, 1) : 1;

    this.heroRot = 0;
    this.villainRot = 0;
    this.propState = 0;
    this.heroHiddenInCrate = false;
    this.baitPos = null;
    this.buttonActive = false;
    this.heroParachuteActive = false;
    this.heroSquashY = 1;
    this.memePos = { x: this.arenaW * 0.14, y: floorY - radius * 0.9 };

    if (slice.phase === 'overview') {
      const enterU = evaluateEasing('easeInOutCubic', slice.localT);
      this.heroPos = { x: lerp(this.arenaW * 0.12, this.arenaW * 0.26, enterU), y: heroGroundY };
      this.heroRot = (this.heroPos.x - this.arenaW * 0.12) / radius;
      this.villainPos = { x: this.arenaW * 0.84, y: villainGroundY };
      this.camera.targetX = 0;
    } else if (slice.phase === 'secret') {
      const secretU = evaluateEasing('easeInOutCubic', clamp(slice.localT * 1.3, 0, 1));
      this.heroPos = { x: lerp(this.arenaW * 0.16, this.arenaW * 0.28, secretU), y: heroGroundY };
      this.villainPos = { x: lerp(this.arenaW * 0.82, this.arenaW * 0.74, secretU), y: villainGroundY };
      this.memePos = { x: this.arenaW * 0.13, y: floorY - radius * 0.9 };
      this.camera.targetX = 0;
    } else {
      // Genuine per-solution acting for ALL 8 T5SolutionType behaviors!
      const sol = slice.stage.solutionType;
      const villainHomeX = this.arenaW * 0.86;

      switch (sol) {
        case 'bounce_over': {
          if (slice.beat === 'setup') {
            this.heroPos = { x: lerp(this.arenaW * 0.12, startX, setupT), y: heroGroundY };
            this.heroRot = (this.heroPos.x - this.arenaW * 0.12) / radius;
          } else {
            this.heroPos = arcJumpVec2(
              { x: startX, y: heroGroundY },
              { x: endX, y: heroGroundY },
              moveT,
              this.arenaH * 0.24,
            );
            this.heroRot = moveT * Math.PI * 2;
          }
          this.propState = moveT > 0.5 ? 1 : 0;
          this.villainPos = { x: villainHomeX + (moveT > 0.7 ? 20 : 0), y: villainGroundY };
          break;
        }

        case 'squeeze_under': {
          if (slice.beat === 'setup') {
            this.heroPos = { x: lerp(this.arenaW * 0.12, startX, setupT), y: heroGroundY };
          } else {
            const u = evaluateEasing('easeInOutCubic', moveT);
            const squeezing = moveT > 0.18 && moveT < 0.82;
            this.heroSquashY = squeezing ? 0.58 : 1;
            const hx = lerp(startX, endX, u);
            this.heroPos = { x: hx, y: floorY - radius * this.heroSquashY };
            this.heroRot = (hx - startX) / radius;
          }
          this.propState = moveT > 0.45 ? 0.4 : 0;
          this.villainPos = { x: villainHomeX, y: villainGroundY };
          break;
        }

        case 'brik_smash': {
          const heroApproach = clamp(moveT / 0.35, 0, 1);
          const brikCharge = clamp((moveT - 0.12) / 0.38, 0, 1);
          const smashed = moveT >= 0.48;
          this.memePos = {
            x: lerp(this.arenaW * 0.1, midX - radius * 0.9, evaluateEasing('easeInExpo', brikCharge)),
            y: floorY - radius * 0.9,
          };
          if (smashed && this.stageBurstKey !== `${slice.stageIdx}_smash`) {
            this.stageBurstKey = `${slice.stageIdx}_smash`;
            this.juice.emitBurst('spark', midX, floorY - 80, 22, '#00F5D4', 160, 460, 9);
            this.juice.addShake(0.38);
            this.audio.recordSfx(this.frameIndex, 'metal_clang', { gain: 0.9 });
          }
          this.propState = smashed ? clamp((moveT - 0.48) / 0.25, 0, 1) : 0;
          const postSmashWalk = clamp((moveT - 0.48) / 0.52, 0, 1);
          const hx =
            slice.beat === 'setup'
              ? startX
              : moveT < 0.48
                ? lerp(startX, this.arenaW * 0.34, heroApproach)
                : lerp(this.arenaW * 0.34, endX, evaluateEasing('easeInOutCubic', postSmashWalk));
          this.heroPos = { x: hx, y: heroGroundY };
          this.heroRot = (hx - startX) / radius;
          this.villainPos = { x: clamp(villainHomeX + (smashed ? 26 : 0), midX + 120, this.arenaW - villainR), y: villainGroundY };
          break;
        }

        case 'parachute_drift': {
          if (slice.beat === 'setup') {
            this.heroPos = { x: startX, y: heroGroundY };
          } else if (moveT < 0.22) {
            const launchU = moveT / 0.22;
            this.heroPos = {
              x: lerp(startX, this.arenaW * 0.28, launchU),
              y: lerp(heroGroundY, floorY - this.arenaH * 0.32, evaluateEasing('easeOutBack', launchU)),
            };
          } else {
            const glideU = (moveT - 0.22) / 0.78;
            this.heroParachuteActive = glideU < 0.92;
            const sway = Math.sin(glideU * Math.PI * 2) * (this.arenaW * 0.04);
            this.heroPos = {
              x: lerp(this.arenaW * 0.28, endX, glideU) + sway,
              y: lerp(floorY - this.arenaH * 0.32, heroGroundY, evaluateEasing('easeInOutCubic', glideU)),
            };
          }
          this.propState = moveT > 0.55 ? 0.5 : 0;
          this.villainPos = { x: villainHomeX, y: villainGroundY };
          break;
        }

        case 'donut_bait': {
          const baitTargetX = this.arenaW * 0.62;
          if (slice.beat === 'setup') {
            this.heroPos = { x: startX, y: heroGroundY };
            this.villainPos = { x: villainHomeX, y: villainGroundY };
          } else {
            const tossU = clamp(moveT / 0.35, 0, 1);
            this.baitPos = arcJumpVec2(
              { x: startX + radius, y: heroGroundY - 20 },
              { x: baitTargetX, y: floorY - 34 },
              tossU,
              150,
            );
            const lureU = clamp((moveT - 0.22) / 0.45, 0, 1);
            const vx = lerp(villainHomeX, baitTargetX + villainR * 1.15, evaluateEasing('easeInOutCubic', lureU));
            this.villainPos = { x: vx, y: villainGroundY };
            if (lureU > 0.65) {
              this.villainRig.setExpression('eating');
            }
            const sneakU = clamp((moveT - 0.35) / 0.65, 0, 1);
            const hx = lerp(startX, endX, evaluateEasing('easeInOutCubic', sneakU));
            this.heroPos = { x: hx, y: heroGroundY };
            this.heroRot = (hx - startX) / radius;
          }
          this.propState = moveT > 0.5 ? 0.8 : 0;
          break;
        }

        case 'button_accident': {
          const pressU = clamp(moveT / 0.35, 0, 1);
          this.buttonActive = moveT >= 0.35;
          this.propState = this.buttonActive ? clamp((moveT - 0.35) / 0.35, 0, 1) : 0;
          if (this.buttonActive && this.stageBurstKey !== `${slice.stageIdx}_btn`) {
            this.stageBurstKey = `${slice.stageIdx}_btn`;
            this.juice.emitBurst('spark', midX, floorY - 120, 24, '#FEE364', 180, 480, 10);
            this.juice.addShake(0.4);
          }
          const hx =
            slice.beat === 'setup'
              ? startX
              : moveT < 0.35
                ? lerp(startX, this.arenaW * 0.34, pressU)
                : lerp(this.arenaW * 0.34, endX, evaluateEasing('easeInOutCubic', (moveT - 0.35) / 0.65));
          this.heroPos = { x: hx, y: heroGroundY };
          this.heroRot = (hx - startX) / radius;
          if (this.buttonActive) {
            const knockU = clamp((moveT - 0.35) / 0.55, 0, 1);
            this.villainPos = arcJumpVec2(
              { x: this.arenaW * 0.78, y: villainGroundY },
              { x: this.arenaW * 0.9, y: villainGroundY },
              knockU,
              110,
            );
            this.villainRot = knockU * Math.PI * 2.5;
            this.villainRig.setExpression('dizzy');
          } else {
            this.villainPos = { x: this.arenaW * 0.78, y: villainGroundY };
          }
          break;
        }

        case 'disguise': {
          if (slice.beat === 'setup') {
            this.heroPos = { x: startX, y: heroGroundY };
            this.heroHiddenInCrate = false;
            this.villainPos = { x: villainHomeX, y: villainGroundY };
          } else if (moveT < 0.34) {
            const u = evaluateEasing('easeInOutCubic', moveT / 0.34);
            this.heroPos = { x: lerp(startX, midX - 24, u), y: heroGroundY };
            this.heroHiddenInCrate = moveT > 0.16;
            this.villainPos = { x: villainHomeX, y: villainGroundY };
          } else if (moveT < 0.64) {
            // Frozen inside crate while Villain/camera scans past!
            this.heroPos = { x: midX - 24, y: heroGroundY };
            this.heroHiddenInCrate = true;
            const scanU = Math.sin(((moveT - 0.34) / 0.3) * Math.PI);
            this.villainPos = { x: lerp(villainHomeX, midX + radius * 2.6, scanU), y: villainGroundY };
          } else {
            const u = evaluateEasing('easeInOutCubic', (moveT - 0.64) / 0.36);
            this.heroPos = { x: lerp(midX - 24, endX, u), y: heroGroundY };
            this.heroHiddenInCrate = moveT < 0.88;
            this.villainPos = { x: villainHomeX, y: villainGroundY };
          }
          this.propState = moveT > 0.6 ? 0.6 : 0;
          break;
        }

        case 'ricochet': {
          if (slice.beat === 'setup') {
            this.heroPos = { x: startX, y: heroGroundY };
          } else if (moveT < 0.33) {
            const u = moveT / 0.33;
            this.heroPos = {
              x: lerp(startX, this.arenaW * 0.36, u),
              y: lerp(heroGroundY, this.arenaH * 0.28, u),
            };
          } else if (moveT < 0.66) {
            const u = (moveT - 0.33) / 0.33;
            this.heroPos = {
              x: lerp(this.arenaW * 0.36, this.arenaW * 0.64, u),
              y: lerp(this.arenaH * 0.28, floorY - this.arenaH * 0.22, u),
            };
          } else {
            const u = (moveT - 0.66) / 0.34;
            this.heroPos = {
              x: lerp(this.arenaW * 0.64, endX, u),
              y: lerp(floorY - this.arenaH * 0.22, heroGroundY, u),
            };
          }
          this.heroRot = moveT * Math.PI * 4;
          this.propState = moveT > 0.5 ? 0.9 : 0;
          this.villainPos = { x: villainHomeX, y: villainGroundY };
          break;
        }
      }

      this.camera.targetX = clamp((this.heroPos.x - this.arenaW * 0.5) * 0.22, -this.arenaW * 0.12, this.arenaW * 0.12);
    }

    this.heroRig.update(dt, this.heroPos, radius, { lookAt: this.villainPos });
    this.villainRig.update(dt, this.villainPos, villainR, { lookAt: this.heroPos });
    if (this.memeRig) {
      this.memeRig.update(dt, this.memePos, radius * 0.9, {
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

    ctx.save();
    ctx.scale(width / this.arenaW, height / this.arenaH);
    const w = this.arenaW;
    const h = this.arenaH;

    if (slice.phase === 'stage' && slice.beat === 'reaction' && this.params.splitScreenEnabled) {
      // Iconic Split-Screen CCTV (Left) vs Panicked Villain on Red Radial Rays (Right)!
      const cctvScenery = slice.stage.scenery ?? selectHeistScenery(this.params.theme, slice.stageIdx, false);
      renderSplitScreen(
        ctx,
        {
          format: this.config.format,
          width: w,
          height: h,
          timeSec,
          cctvLabel: `LEVEL ${slice.stage.index}/${this.params.stages.length}`,
          renderLeftCctv: (c, pw, ph) => {
            drawSceneryBackground(c, pw, ph, cctvScenery, {
              timeSec,
              floorYRatio: 0.78,
              accentColor: slice.stage.accentColor,
              variant: slice.stage.variant,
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

            drawSceneryForeground(c, pw, ph, cctvScenery, {
              timeSec,
              floorYRatio: 0.78,
              accentColor: slice.stage.accentColor,
              variant: slice.stage.variant,
              seed: this.config.seed + slice.stageIdx * 23,
            });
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
      drawVerticalGradientBg(ctx, w, h, '#241405', '#140B02');
      ctx.save();
      this.camera.applyTransform(ctx, w, h, this.juice.getShakeOffset());

      const bleedPx = computeCameraBleedPx(this.camera, w, h);
      const floorY = drawSceneryBackground(ctx, w, h, 'treasure_vault', {
        timeSec,
        cameraX: this.camera.x,
        cameraY: this.camera.y,
        bleedPx,
        floorYRatio: 0.71,
        accentColor: '#FACC15',
        seed: this.config.seed + 777,
      });

      // Position revealed secret prop cleanly inside the glowing marble cloche dome
      const pedW = clamp(w * 0.26, 150, 360);
      const pedH = clamp(floorY * 0.17, 62, 118);
      const domeCenterY = floorY - pedH - pedW * 0.24;
      const revealScale = evaluateEasing('easeOutBack', clamp(slice.localT * 2.5, 0, 1));
      const propSize = clamp(pedW * 0.48, 86, 166) * revealScale;

      // Soft warm radiance halo behind revealed artifact
      const halo = ctx.createRadialGradient(
        w * 0.5,
        domeCenterY,
        10,
        w * 0.5,
        domeCenterY,
        propSize * 0.85,
      );
      halo.addColorStop(0, hexToRgba('#FEF08A', 0.55));
      halo.addColorStop(1, hexToRgba('#F59E0B', 0));
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(w * 0.5, domeCenterY, propSize * 0.85, 0, Math.PI * 2);
      ctx.fill();

      drawProp(ctx, this.params.secretReveal.prop, {
        x: w * 0.5,
        y: domeCenterY,
        size: propSize,
        timeSec,
      });

      const heroR = this.config.format === '9:16' ? 60 : 68;
      const villainR = heroR * 1.08;
      drawContactShadow(ctx, this.heroPos.x, floorY, heroR, 0);
      drawContactShadow(ctx, this.villainPos.x, floorY, villainR, 0);
      if (this.memeRig) {
        drawContactShadow(ctx, this.memePos.x, floorY, heroR * 0.84, 0);
        this.memeRig.render(ctx, { x: this.memePos.x, y: floorY - heroR * 0.84, radius: heroR * 0.84 });
      }
      this.heroRig.render(ctx, { x: this.heroPos.x, y: floorY - heroR, radius: heroR });
      this.villainRig.render(ctx, { x: this.villainPos.x, y: floorY - villainR, radius: villainR });
      this.juice.renderParticles(ctx);
      this.juice.renderPopups(ctx);

      drawSceneryForeground(ctx, w, h, 'treasure_vault', {
        timeSec,
        cameraX: this.camera.x,
        cameraY: this.camera.y,
        bleedPx,
        floorYRatio: 0.71,
        accentColor: '#FACC15',
        seed: this.config.seed + 777,
      });
      ctx.restore();
    } else {
      // Rotating Studio Scenery Chamber / World Stage Action View
      drawVerticalGradientBg(ctx, w, h, '#1D2434', '#0F141F');
      ctx.save();
      this.camera.applyTransform(ctx, w, h, this.juice.getShakeOffset());

      const floorYRatio = this.config.format === '9:16' ? 0.65 : 0.78;
      const scenery = slice.stage.scenery ?? selectHeistScenery(this.params.theme, slice.stageIdx, slice.phase === 'overview');
      const bleedPx = computeCameraBleedPx(this.camera, w, h);
      const stageSeed = this.config.seed + slice.stageIdx * 41;
      const floorY = drawSceneryBackground(ctx, w, h, scenery, {
        timeSec,
        cameraX: this.camera.x,
        cameraY: this.camera.y,
        bleedPx,
        variant: slice.stage.variant,
        floorYRatio,
        accentColor: slice.stage.accentColor,
        roomLabel:
          this.params.theme !== 'countries_world' && slice.phase !== 'overview'
            ? slice.stage.locationLabel ?? `LEVEL ${slice.stage.index}`
            : undefined,
        seed: stageSeed,
      });

      // Security spotlight sweep cone on industrial vault & escape rooms
      if (this.params.theme !== 'countries_world') {
        const sweep = Math.sin(timeSec * 2.6) * w * 0.24;
        ctx.fillStyle = hexToRgba(this.buttonActive ? '#22C55E' : '#EC2926', 0.14);
        ctx.beginPath();
        ctx.moveTo(w * 0.68, h * 0.14);
        ctx.lineTo(w * 0.42 + sweep, floorY);
        ctx.lineTo(w * 0.62 + sweep, floorY);
        ctx.closePath();
        ctx.fill();
      }

      // Central stage obstacle prop + grounded contact shadow
      const obsSize = this.config.format === '9:16' ? 160 : 210;
      const obsY =
        slice.stage.solutionType === 'squeeze_under'
          ? floorY - obsSize * 0.72
          : floorY - obsSize * 0.48;
      drawContactShadow(ctx, w * 0.5, floorY, obsSize * 0.44, 0);
      drawProp(ctx, slice.phase === 'overview' ? 'vault_door' : slice.stage.obstacleProp, {
        x: w * 0.5,
        y: obsY,
        size: obsSize,
        timeSec,
        state: this.propState,
      });

      // Solution-specific interactive props (donut bait, parachute, switch button)
      if (this.baitPos) {
        drawProp(ctx, 'star_donut', { x: this.baitPos.x, y: this.baitPos.y, size: 78, timeSec });
      }
      if (slice.stage.solutionType === 'button_accident') {
        drawProp(ctx, 'trap', {
          x: w * 0.34,
          y: floorY - 22,
          size: 74,
          timeSec,
          state: this.buttonActive ? 1 : 0,
        });
      }

      // Alarm light mounted on industrial wall
      if (this.params.theme !== 'countries_world') {
        drawProp(ctx, 'alarm_light', {
          x: w * 0.84,
          y: h * 0.28,
          size: 82,
          timeSec,
        });
      }

      // Active Villain & Brik actors on stage
      const radius = this.config.format === '9:16' ? 54 : 62;
      const villainR = radius * 1.12;
      drawContactShadow(ctx, this.villainPos.x, floorY, villainR, Math.max(0, floorY - villainR - this.villainPos.y));
      this.villainRig.render(ctx, {
        x: this.villainPos.x,
        y: this.villainPos.y,
        radius: villainR,
        rotation: this.villainRot,
      });

      if (this.memeRig && (slice.stage.solutionType === 'brik_smash' || slice.stage.obstacleProp === 'padlock')) {
        const br = radius * 0.9;
        drawContactShadow(ctx, this.memePos.x, floorY, br, Math.max(0, floorY - br - this.memePos.y));
        this.memeRig.render(ctx, { x: this.memePos.x, y: this.memePos.y, radius: br, overrideExpression: 'angry' });
      }

      // Hero with dynamic jump-altitude contact shadow, crate stealth, parachute, or squeeze squash
      const heroAltitude = Math.max(0, floorY - radius - this.heroPos.y);
      drawContactShadow(ctx, this.heroPos.x, floorY, radius, heroAltitude);
      this.heroRig.renderTrail(ctx);

      if (this.heroParachuteActive) {
        drawProp(ctx, 'parachute', {
          x: this.heroPos.x,
          y: this.heroPos.y - radius * 1.45,
          size: radius * 2.4,
          timeSec,
        });
      }

      if (this.heroHiddenInCrate) {
        drawProp(ctx, 'wooden_crate', {
          x: this.heroPos.x,
          y: this.heroPos.y - 4,
          size: radius * 2.35,
          timeSec,
          label: 'STEALTH',
        });
        drawEmoteBubble(ctx, 'sweat', this.heroPos.x + radius * 0.85, this.heroPos.y - radius * 1.4, 56, timeSec);
      } else if (this.heroSquashY < 0.95) {
        ctx.save();
        ctx.translate(this.heroPos.x, floorY);
        ctx.scale(1 / Math.sqrt(this.heroSquashY), this.heroSquashY);
        this.heroRig.render(ctx, { x: 0, y: -radius, radius, rotation: this.heroRot });
        ctx.restore();
      } else {
        this.heroRig.render(ctx, {
          x: this.heroPos.x,
          y: this.heroPos.y,
          radius,
          rotation: this.heroRot,
        });
      }

      this.juice.renderParticles(ctx);
      this.juice.renderPopups(ctx);

      drawSceneryForeground(ctx, w, h, scenery, {
        timeSec,
        cameraX: this.camera.x,
        cameraY: this.camera.y,
        bleedPx,
        variant: slice.stage.variant,
        floorYRatio,
        accentColor: slice.stage.accentColor,
        seed: stageSeed,
      });
      ctx.restore();

      // Setup / Solution caption banner placed cleanly in lower floor apron (16:9) or upper-safe slot (9:16)
      if (slice.phase === 'stage') {
        const capText = slice.beat === 'setup' ? slice.stage.setupCaption : slice.stage.solutionCaption;
        if (capText.trim().length > 0) {
          const isVert = this.config.format === '9:16';
          const boxW = isVert ? w * 0.72 : Math.min(w * 0.66, 920);
          const boxH = isVert ? 46 : 40;
          const bx = isVert ? w * 0.065 : (w - boxW) * 0.5;
          const by = isVert ? h * 0.296 : floorY + 2;
          ctx.save();
          drawRoundedRect(ctx, bx, by, boxW, boxH, 14);
          ctx.fillStyle = hexToRgba('#090D1A', 0.86);
          ctx.fill();
          ctx.strokeStyle = slice.beat === 'setup' ? '#EF4444' : '#22C55E';
          ctx.lineWidth = 3.5;
          ctx.stroke();
          const fontSize = fitTextSize(ctx, capText.toUpperCase(), boxW - 36, DISPLAY_FONT_FAMILY, 24, 13, 800);
          drawOutlinedText(ctx, capText.toUpperCase(), bx + boxW * 0.5, by + boxH * 0.5 + 1, {
            font: buildCanvasFont('display', fontSize, 800),
            fillStyle: slice.beat === 'setup' ? '#FCA5A5' : '#FEE364',
            strokeStyle: '#0B0C10',
            lineWidth: 5,
            maxWidth: boxW - 28,
          });
          ctx.restore();
        }
      }
    }

    renderHud(
      ctx,
      {
        format: this.config.format,
        width: w,
        height: h,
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
