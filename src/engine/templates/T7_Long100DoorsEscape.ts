import { AudioEventLedger } from '../AudioEngine';
import {
  DirectorCamera,
  drawVerticalGradientBg,
  renderHud,
  renderSplitScreen,
} from '../CameraAndHUD';
import { CharacterRig } from '../CharacterRig';
import type { BeatStageAction, StoryBeatSpec } from '../data/seedpitBlueprints';
import { DEFAULT_DESIGN_TOKENS, getSafeZonesForFormat, rectToPixels } from '../designTokens';
import { buildCanvasFont, DISPLAY_FONT_FAMILY } from '../fonts';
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
  AudioEvent,
  BgmMood,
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
  SeededRandom,
  SfxId,
  SimulationEngine,
  T7DoorRoom,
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

type T7TrapType = T7DoorRoom['trapType'];

interface NormalizedRoom {
  roomNumber: number;
  title: string;
  scenery: SceneryTheme;
  variant?: SceneryVariant;
  stageAction?: BeatStageAction;
  beatSpec?: StoryBeatSpec;
  trapType: T7TrapType;
  solutionHint: string;
  heroExpression: ExpressionState;
  villainReaction: ExpressionState;
  hasSplitScreen: boolean;
  weight: number;
  bgmMood: BgmMood;
}

interface NormalizedT7 {
  facilityTitle: string;
  totalDoorsLabel: number;
  towerCutawayEnabled: boolean;
  rooms: NormalizedRoom[];
  finalVaultRewardProp: PropId;
  finalRevealCaption: string;
  particleDensity: number;
}

interface TimelineSlice {
  phase: 'intro_tower' | 'room' | 'finale';
  roomIdx: number;
  beat: 'interstitial' | 'enter' | 'dodge' | 'clear' | 'cctv';
  localT: number;
  room: NormalizedRoom;
  roomDurationSec: number;
}

const VALID_TRAPS: readonly T7TrapType[] = [
  'lasers',
  'crusher',
  'wrecking_balls',
  'fire_jets',
  'gravity_flip',
  'moving_saws',
  'motion_sensor',
  'giant_boulder',
  'vault_lock',
];

const BIOME_RAIL_COLORS: Readonly<Record<SceneryTheme, string>> = {
  night_yard: '#6366F1',
  concrete_vault: '#94A3B8',
  laser_lab: '#FF2A7A',
  gravity_chamber: '#A855F7',
  furnace_boiler: '#F97316',
  treasure_vault: '#FACC15',
  sunny_village: '#4ADE80',
  desert_pyramids: '#F59E0B',
  ocean_harbor: '#38BDF8',
  ancient_temple: '#D97706',
  antarctica_ice: '#67E8F9',
  volcano_lava: '#EF4444',
  neon_cyber_city: '#EC4899',
  deep_space_glass: '#818CF8',
};

const DEFAULT_ROOMS_SPEC: ReadonlyArray<{
  title: string;
  scenery: SceneryTheme;
  trapType: T7TrapType;
  solutionHint: string;
  heroExpression: ExpressionState;
  villainReaction: ExpressionState;
  bgmMood: BgmMood;
}> = [
  {
    title: 'Laser Security Hall',
    scenery: 'laser_lab',
    trapType: 'lasers',
    solutionHint: 'DUCK & SLIDE UNDER!',
    heroExpression: 'happy',
    villainReaction: 'smug',
    bgmMood: 'scheming',
  },
  {
    title: 'Hydraulic Crusher Bay',
    scenery: 'concrete_vault',
    trapType: 'crusher',
    solutionHint: 'TIME THE PISTON GAP!',
    heroExpression: 'surprised',
    villainReaction: 'evil',
    bgmMood: 'scheming',
  },
  {
    title: 'Wrecking Ball Pendulum',
    scenery: 'ancient_temple',
    trapType: 'wrecking_balls',
    solutionHint: 'BOUNCE THE SWING ARC!',
    heroExpression: 'happy',
    villainReaction: 'surprised',
    bgmMood: 'intense',
  },
  {
    title: 'Furnace Flame Corridor',
    scenery: 'furnace_boiler',
    trapType: 'fire_jets',
    solutionHint: 'HOP SAFE COOL VENTS!',
    heroExpression: 'surprised',
    villainReaction: 'angry',
    bgmMood: 'intense',
  },
  {
    title: 'Anti-Gravity Chamber',
    scenery: 'gravity_chamber',
    trapType: 'gravity_flip',
    solutionHint: 'FLIP TO THE CEILING!',
    heroExpression: 'smug',
    villainReaction: 'panic',
    bgmMood: 'intense',
  },
  {
    title: 'Cryo Buzzsaw Track',
    scenery: 'antarctica_ice',
    trapType: 'moving_saws',
    solutionHint: 'DOUBLE-JUMP THE SAW!',
    heroExpression: 'happy',
    villainReaction: 'angry',
    bgmMood: 'intense',
  },
  {
    title: 'Neon Motion Radar',
    scenery: 'neon_cyber_city',
    trapType: 'motion_sensor',
    solutionHint: 'CRATE STEALTH MODE!',
    heroExpression: 'smug',
    villainReaction: 'panic',
    bgmMood: 'scheming',
  },
  {
    title: 'Volcano Boulder Tunnel',
    scenery: 'volcano_lava',
    trapType: 'giant_boulder',
    solutionHint: 'TURBO SPRINT DASH!',
    heroExpression: 'panic',
    villainReaction: 'evil',
    bgmMood: 'intense',
  },
  {
    title: 'Pyramid Laser Maze',
    scenery: 'desert_pyramids',
    trapType: 'lasers',
    solutionHint: 'RICOCHET ACROSS GAPS!',
    heroExpression: 'happy',
    villainReaction: 'panic',
    bgmMood: 'intense',
  },
  {
    title: 'Harbor Gravity Dock',
    scenery: 'ocean_harbor',
    trapType: 'gravity_flip',
    solutionHint: 'FLOAT OVER SPIKES!',
    heroExpression: 'happy',
    villainReaction: 'angry',
    bgmMood: 'intense',
  },
  {
    title: 'Orbital Glass Gauntlet',
    scenery: 'deep_space_glass',
    trapType: 'moving_saws',
    solutionHint: 'STAR-DASH BYPASS!',
    heroExpression: 'smug',
    villainReaction: 'panic',
    bgmMood: 'intense',
  },
  {
    title: 'Final Vault Airlock',
    scenery: 'concrete_vault',
    trapType: 'vault_lock',
    solutionHint: 'CRACK THE 3-CODE DIAL!',
    heroExpression: 'happy',
    villainReaction: 'panic',
    bgmMood: 'intense',
  },
];

function isSceneryTheme(val: unknown): val is SceneryTheme {
  return typeof val === 'string' && (SCENERY_THEMES as readonly string[]).includes(val);
}

function isSceneryVariant(val: unknown): val is SceneryVariant {
  return typeof val === 'string' && (SCENERY_VARIANTS as readonly string[]).includes(val);
}

function isTrapType(val: unknown): val is T7TrapType {
  return typeof val === 'string' && (VALID_TRAPS as readonly string[]).includes(val);
}

function normalizeT7Params(config: EpisodeConfig): NormalizedT7 {
  const p = config.params as Record<string, unknown>;
  const facilityTitle =
    typeof p.facilityTitle === 'string' && p.facilityTitle.trim().length > 0
      ? p.facilityTitle.trim()
      : '100 DOORS MEGA TOWER';
  const totalDoorsLabel = clamp(
    typeof p.totalDoorsLabel === 'number' && Number.isFinite(p.totalDoorsLabel)
      ? Math.round(p.totalDoorsLabel)
      : 100,
    4,
    1000,
  );
  const towerCutawayEnabled =
    typeof p.towerCutawayEnabled === 'boolean' ? p.towerCutawayEnabled : true;
  const finalVaultRewardProp = (
    typeof p.finalVaultRewardProp === 'string' ? p.finalVaultRewardProp : 'star_donut'
  ) as PropId;
  const finalRevealCaption =
    typeof p.finalRevealCaption === 'string' && p.finalRevealCaption.trim().length > 0
      ? p.finalRevealCaption.trim()
      : 'DOOR 100 VAULT UNLOCKED!';

  const rawRooms = Array.isArray(p.rooms) ? (p.rooms as Array<Record<string, unknown>>) : [];
  let rooms: NormalizedRoom[] = [];

  if (rawRooms.length > 0) {
    rooms = rawRooms.map((r, idx) => {
      const def = DEFAULT_ROOMS_SPEC[idx % DEFAULT_ROOMS_SPEC.length]!;
      const defaultNum =
        idx === rawRooms.length - 1
          ? totalDoorsLabel
          : Math.max(1, Math.round(((idx + 1) / rawRooms.length) * totalDoorsLabel));
      return {
        roomNumber:
          typeof r.roomNumber === 'number' && Number.isFinite(r.roomNumber)
            ? Math.max(1, Math.round(r.roomNumber))
            : defaultNum,
        title: typeof r.title === 'string' && r.title.trim().length > 0 ? r.title.trim() : def.title,
        scenery: isSceneryTheme(r.scenery) ? r.scenery : def.scenery,
        variant: isSceneryVariant(r.variant) ? r.variant : undefined,
        stageAction: typeof r.stageAction === 'string' ? (r.stageAction as BeatStageAction) : undefined,
        beatSpec: (typeof r.beatSpec === 'object' && r.beatSpec !== null ? r.beatSpec : undefined) as StoryBeatSpec | undefined,
        trapType: isTrapType(r.trapType) ? r.trapType : def.trapType,
        solutionHint:
          typeof r.solutionHint === 'string' && r.solutionHint.trim().length > 0
            ? r.solutionHint.trim()
            : def.solutionHint,
        heroExpression: (typeof r.heroExpression === 'string'
          ? r.heroExpression
          : def.heroExpression) as ExpressionState,
        villainReaction: (typeof r.villainReaction === 'string'
          ? r.villainReaction
          : def.villainReaction) as ExpressionState,
        hasSplitScreen: typeof r.hasSplitScreen === 'boolean' ? r.hasSplitScreen : idx % 2 === 1 || idx === rawRooms.length - 1,
        weight:
          typeof r.durationSec === 'number' && Number.isFinite(r.durationSec) && r.durationSec > 0
            ? r.durationSec
            : 1,
        bgmMood: (typeof r.bgmMood === 'string' ? r.bgmMood : def.bgmMood) as BgmMood,
      };
    });
  } else {
    rooms = DEFAULT_ROOMS_SPEC.map((def, idx) => ({
      roomNumber:
        idx === DEFAULT_ROOMS_SPEC.length - 1
          ? totalDoorsLabel
          : Math.max(1, Math.round(((idx + 1) / DEFAULT_ROOMS_SPEC.length) * totalDoorsLabel)),
      title: def.title,
      scenery: def.scenery,
      trapType: def.trapType,
      solutionHint: def.solutionHint,
      heroExpression: def.heroExpression,
      villainReaction: def.villainReaction,
      hasSplitScreen: idx % 2 === 1 || idx === DEFAULT_ROOMS_SPEC.length - 1,
      weight: 1,
      bgmMood: def.bgmMood,
    }));
  }

  return {
    facilityTitle,
    totalDoorsLabel,
    towerCutawayEnabled,
    rooms,
    finalVaultRewardProp,
    finalRevealCaption,
    particleDensity:
      typeof p.particleDensity === 'number'
        ? clamp(p.particleDensity, 0, 2)
        : clamp(config.simulation?.particleDensity ?? 1.0, 0, 2),
  };
}

export class T7Long100DoorsEscapeEngine implements SimulationEngine {
  public readonly templateId = 'T7_Long100DoorsEscape' as const;
  private config!: EpisodeConfig;
  private tokens: DesignTokens = DEFAULT_DESIGN_TOKENS;
  private params!: NormalizedT7;
  private rng!: SeededRandom;
  private seed = 707;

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

  private introDur = 0;
  private finaleDur = 0;
  private roomStarts: number[] = [];
  private roomDurations: number[] = [];

  private lastRoomIdx = -1;
  private lastBeatKey = '';
  private heroPos: Vec2 = { x: 260, y: 760 };
  private villainPos: Vec2 = { x: 1400, y: 760 };
  private heroRotation = 0;
  private heroHiddenInCrate = false;

  public init(seed: number, config: EpisodeConfig, designTokens: DesignTokens = DEFAULT_DESIGN_TOKENS): void {
    this.seed = seed;
    this.config = config;
    this.tokens = designTokens;
    this.params = normalizeT7Params(config);
    this.rng = createSeededRandom(hashSeed(seed, 't7_core'));

    this.juice = new JuiceSystem(hashSeed(seed, 't7_juice'));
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

    // Allocate proportional timeline across intro cutaway, rooms, and final vault
    const dur = config.durationSec;
    this.introDur = this.params.towerCutawayEnabled
      ? clamp(dur * 0.075, Math.min(0.28, dur * 0.12), 6.0)
      : 0;
    this.finaleDur = clamp(dur * 0.11, Math.min(0.32, dur * 0.18), 14.0);
    const roomsTotalDur = Math.max(0.2, dur - this.introDur - this.finaleDur);

    const totalWeight = this.params.rooms.reduce((acc, r) => acc + r.weight, 0) || 1;
    this.roomStarts = [];
    this.roomDurations = [];
    let cursor = this.introDur;
    for (const r of this.params.rooms) {
      const rd = (r.weight / totalWeight) * roomsTotalDur;
      this.roomStarts.push(cursor);
      this.roomDurations.push(rd);
      cursor += rd;
    }

    this.lastRoomIdx = -1;
    this.lastBeatKey = '';
    this.heroPos = { x: this.arenaW * 0.16, y: this.getFloorY() - this.getHeroRadius() };
    this.villainPos = { x: this.arenaW * 0.78, y: this.getFloorY() - this.getHeroRadius() * 1.15 };
    this.heroRotation = 0;
    this.heroHiddenInCrate = false;

    this.heroRig = new CharacterRig(config.characters.hero, hashSeed(seed, 't7_hero'), designTokens);
    this.villainRig = new CharacterRig(config.characters.villain, hashSeed(seed, 't7_villain'), designTokens);
    if (config.characters.meme) {
      this.memeRig = new CharacterRig(config.characters.meme, hashSeed(seed, 't7_meme'), designTokens);
    }

    this.heroRig.setExpression('surprised', true);
    this.villainRig.setExpression('evil', true);
    this.emitBgmMood('scheming');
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
      gain: opts?.gain ?? 0.78,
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
    return this.config.format === '9:16' ? 0.64 : 0.78;
  }

  private getFloorY(): number {
    return this.arenaH * this.getFloorYRatio();
  }

  private getHeroRadius(): number {
    return this.config.format === '9:16' ? 50 : 58;
  }

  private getTimelineSlice(timeSec: number): TimelineSlice {
    const rooms = this.params.rooms;
    if (this.introDur > 0 && timeSec < this.introDur) {
      return {
        phase: 'intro_tower',
        roomIdx: 0,
        beat: 'interstitial',
        localT: clamp(timeSec / Math.max(0.05, this.introDur), 0, 1),
        room: rooms[0]!,
        roomDurationSec: this.introDur,
      };
    }

    const finaleStart = this.config.durationSec - this.finaleDur;
    if (timeSec >= finaleStart) {
      return {
        phase: 'finale',
        roomIdx: rooms.length - 1,
        beat: 'clear',
        localT: clamp((timeSec - finaleStart) / Math.max(0.05, this.finaleDur), 0, 1),
        room: rooms[rooms.length - 1]!,
        roomDurationSec: this.finaleDur,
      };
    }

    let roomIdx = rooms.length - 1;
    for (let i = 0; i < rooms.length; i += 1) {
      const start = this.roomStarts[i]!;
      const end = start + this.roomDurations[i]!;
      if (timeSec < end || i === rooms.length - 1) {
        roomIdx = i;
        break;
      }
    }

    const rStart = this.roomStarts[roomIdx]!;
    const rDur = Math.max(0.05, this.roomDurations[roomIdx]!);
    const localT = clamp((timeSec - rStart) / rDur, 0, 1);
    const room = rooms[roomIdx]!;

    const hasInterstitial =
      this.params.towerCutawayEnabled && roomIdx > 0 && roomIdx % 3 === 0 && rDur >= 6;
    const hasCctv = room.hasSplitScreen && rDur >= 1.2;

    let beat: TimelineSlice['beat'] = 'dodge';
    if (hasInterstitial && localT < 0.13) {
      beat = 'interstitial';
    } else if (localT < 0.25) {
      beat = 'enter';
    } else if (localT < 0.72) {
      beat = 'dodge';
    } else if (!hasCctv || localT < 0.85) {
      beat = 'clear';
    } else {
      beat = 'cctv';
    }

    return {
      phase: 'room',
      roomIdx,
      beat,
      localT,
      room,
      roomDurationSec: rDur,
    };
  }

  public step(dt: number): void {
    const stepDt = dt > 0 ? dt : 1 / this.config.fps;
    const timeSec = this.frameIndex / this.config.fps;
    const slice = this.getTimelineSlice(timeSec);
    const beatKey = `${slice.phase}_${slice.roomIdx}_${slice.beat}`;

    if (slice.phase === 'room' && slice.roomIdx !== this.lastRoomIdx) {
      this.lastRoomIdx = slice.roomIdx;
      this.heroRig.clearTrail();
      this.emitSfx('whoosh', { gain: 0.76 });
      this.emitNote(slice.roomIdx * 2, { frameOffset: 2 });
      this.emitBgmMood(slice.room.bgmMood);
    }

    if (beatKey !== this.lastBeatKey) {
      this.lastBeatKey = beatKey;
      this.onBeatEnter(slice);
    }

    const floorY = this.getFloorY();
    const ceilingY = this.arenaH * (this.config.format === '9:16' ? 0.30 : 0.22);
    const radius = this.getHeroRadius();
    this.heroRotation = 0;
    this.heroHiddenInCrate = false;

    if (slice.phase === 'room') {
      this.updateRoomMotion(slice, floorY, ceilingY, radius, timeSec, stepDt);
      const vRecoil = slice.beat === 'clear' ? clamp((slice.localT - 0.72) / 0.13, 0, 1) * 48 : 0;
      this.villainPos = {
        x: clamp(this.arenaW * 0.78 + vRecoil, this.arenaW * 0.68, this.arenaW * 0.9),
        y: floorY - radius * 1.15,
      };
      this.camera.targetX = clamp((this.heroPos.x - this.arenaW * 0.5) * 0.22, -this.arenaW * 0.12, this.arenaW * 0.12);
    } else if (slice.phase === 'finale') {
      const finU = evaluateEasing('easeInOutCubic', clamp(slice.localT * 1.35, 0, 1));
      const hx = lerp(this.arenaW * 0.18, this.arenaW * 0.34, finU);
      this.heroPos = { x: hx, y: floorY - radius };
      this.heroRotation = (hx - this.arenaW * 0.18) / Math.max(12, radius);
      this.villainPos = {
        x: lerp(this.arenaW * 0.72, this.arenaW * 0.84, finU),
        y: floorY - radius * 1.15,
      };
      this.camera.targetX = 0;
      if (this.frameIndex % Math.max(8, Math.round(this.config.fps * 0.45)) === 0) {
        this.juice.emitBurst('confetti', this.arenaW * this.rng.range(0.2, 0.8), this.arenaH * 0.28, 12, '#FFD166', 90, 320, 10);
      }
    } else {
      // Tower cutaway intro
      const climbY = lerp(this.arenaH * 0.78, this.arenaH * 0.28, evaluateEasing('easeInOutCubic', slice.localT));
      this.heroPos = { x: this.arenaW * 0.5, y: climbY };
      this.villainPos = { x: this.arenaW * 0.76, y: floorY - radius * 1.15 };
      this.camera.targetX = 0;
    }

    const lookTarget: Vec2 =
      slice.phase === 'finale'
        ? { x: this.arenaW * 0.5, y: floorY - 160 }
        : { x: this.arenaW * 0.88, y: floorY - radius };

    this.heroRig.update(stepDt, this.heroPos, radius, { lookAt: lookTarget });
    this.villainRig.update(
      stepDt,
      this.villainPos,
      radius * 1.15,
      { lookAt: this.heroPos },
    );
    if (this.memeRig) {
      this.memeRig.update(
        stepDt,
        { x: this.arenaW * 0.44, y: floorY - radius },
        radius * 0.92,
        { lookAt: this.heroPos },
      );
    }

    for (const rp of [...this.heroRig.drainParticles(), ...this.villainRig.drainParticles()]) {
      this.juice.spawnParticle(rp);
    }

    this.juice.update(stepDt);
    this.camera.update(stepDt);
    this.frameIndex += 1;
  }

  private onBeatEnter(slice: TimelineSlice): void {
    const heroName = this.config.characters.hero.name.toUpperCase();
    if (slice.phase === 'intro_tower') {
      this.emitSfx('alarm', { gain: 0.65 });
      this.juice.spawnPopup(this.params.facilityTitle.toUpperCase(), this.arenaW * 0.5, this.arenaH * 0.42, {
        color: '#FEE364',
        fontSize: 54,
        life: 1.2,
      });
      return;
    }

    if (slice.phase === 'finale') {
      this.heroRig.setExpression('eating');
      this.villainRig.setExpression('crying');
      this.camera.triggerPunchZoom(0.14);
      this.juice.addShake(0.45);
      this.emitSfx('victory_jingle', { gain: 0.95 });
      this.emitVoice('happy_chirp', this.config.characters.hero.voiceProfile.basePitchHz, 4);
      this.emitBgmMood('karma');
      this.juice.emitBurst('confetti', this.arenaW * 0.5, this.arenaH * 0.34, 65, '#FFD166', 180, 560, 12);
      this.juice.emitBurst('shockwave_ring', this.arenaW * 0.5, this.getFloorY() - 160, 1, '#FEE364', 0, 0, 26);
      this.juice.spawnPopup(this.params.finalRevealCaption.toUpperCase(), this.arenaW * 0.5, this.arenaH * 0.3, {
        color: '#FEE364',
        fontSize: 56,
        life: 1.6,
      });
      return;
    }

    if (slice.beat === 'enter') {
      this.heroRig.setExpression('surprised');
      this.villainRig.setExpression('evil');
      this.emitSfx('metal_clang', { gain: 0.72 });
      if (slice.room.trapType === 'lasers') {
        this.emitSfx('laser_zap', { gain: 0.68, frameOffset: 4 });
      }
    } else if (slice.beat === 'dodge') {
      this.heroRig.setExpression(slice.room.heroExpression);
      this.heroRig.triggerAnticipationCrouch(0.24);
      this.emitSfx('boing', { gain: 0.82 });
      this.juice.spawnPopup(slice.room.solutionHint.toUpperCase(), this.arenaW * 0.5, this.arenaH * 0.34, {
        color: '#00E5FF',
        fontSize: 44,
        life: 0.85,
      });
    } else if (slice.beat === 'clear') {
      this.heroRig.setExpression('happy');
      this.camera.triggerPunchZoom(0.08);
      this.emitSfx('pop', { gain: 0.85 });
      this.emitNote(slice.roomIdx * 2 + 4, { gain: 0.82 });
      this.emitVoice('happy_chirp', this.config.characters.hero.voiceProfile.basePitchHz, 2);
      this.juice.emitBurst('spark', this.arenaW * 0.85, this.getFloorY() - 90, 26, '#22C55E', 140, 420, 9);
      this.juice.spawnPopup(
        `DOOR ${slice.room.roomNumber} OPEN!`,
        this.arenaW * 0.5,
        this.arenaH * 0.36,
        { color: '#22C55E', fontSize: 52, life: 0.9 },
      );
    } else if (slice.beat === 'cctv') {
      this.villainRig.setExpression(slice.room.villainReaction);
      this.juice.addShake(0.38);
      this.camera.triggerPunchZoom(0.1);
      this.emitSfx('alarm', { gain: 0.78 });
      this.emitVoice('panic_gasp', this.config.characters.villain.voiceProfile.basePitchHz, 3);
      void heroName;
    }
  }

  private updateRoomMotion(
    slice: TimelineSlice,
    floorY: number,
    ceilingY: number,
    radius: number,
    timeSec: number,
    _dt: number,
  ): void {
    const startX = this.arenaW * 0.14;
    const endX = this.arenaW * 0.86;
    const dodgeT =
      slice.beat === 'enter' || slice.beat === 'interstitial'
        ? 0
        : slice.beat === 'dodge'
          ? clamp((slice.localT - 0.25) / 0.47, 0, 1)
          : 1;

    switch (slice.room.trapType) {
      case 'lasers': {
        // Duck & sprint under oscillating beams then leap over low beam
        const x = lerp(startX, endX, evaluateEasing('easeInOutCubic', dodgeT));
        const hop = dodgeT > 0.55 && dodgeT < 0.85 ? Math.sin(((dodgeT - 0.55) / 0.3) * Math.PI) * 145 : 0;
        const duck = dodgeT > 0.15 && dodgeT < 0.45 ? 12 : 0;
        this.heroPos = { x, y: floorY - radius + duck - hop };
        break;
      }
      case 'crusher': {
        // Stop-and-go sprint timing between hydraulic pistons (grounded rolling, zero Math.sin hop!)
        const stepProgress =
          dodgeT < 0.32
            ? evaluateEasing('easeInOutCubic', dodgeT / 0.32) * 0.36
            : dodgeT < 0.48
              ? 0.36
              : 0.36 + evaluateEasing('easeInOutCubic', (dodgeT - 0.48) / 0.52) * 0.64;
        const x = lerp(startX, endX, clamp(stepProgress, 0, 1));
        this.heroPos = { x, y: floorY - radius };
        this.heroRotation = (x - startX) / Math.max(12, radius);
        if (Math.sin(timeSec * 5.2) > 0.96 && slice.beat === 'dodge') {
          this.juice.addShake(0.18);
          this.juice.emitBurst('smoke_cloud', this.arenaW * 0.5, floorY - 8, 6, '#CBD5E1', 60, 180, 14);
        }
        break;
      }
      case 'wrecking_balls': {
        this.heroPos = arcJumpVec2(
          { x: startX, y: floorY - radius },
          { x: endX, y: floorY - radius },
          dodgeT,
          this.arenaH * 0.17,
        );
        this.heroRotation = dodgeT * Math.PI * 2;
        break;
      }
      case 'fire_jets': {
        const hops = 3;
        const sub = (dodgeT * hops) % 1;
        const x = lerp(startX, endX, dodgeT);
        const y = floorY - radius - Math.sin(sub * Math.PI) * (this.arenaH * 0.18);
        this.heroPos = { x, y };
        break;
      }
      case 'gravity_flip': {
        const x = lerp(startX, endX, dodgeT);
        const flipped = dodgeT > 0.18 && dodgeT < 0.82;
        const targetY = flipped ? ceilingY + radius + 16 : floorY - radius;
        const transitionT =
          dodgeT < 0.28
            ? clamp((dodgeT - 0.14) / 0.14, 0, 1)
            : dodgeT > 0.74
              ? 1 - clamp((dodgeT - 0.74) / 0.14, 0, 1)
              : 1;
        this.heroPos = { x, y: lerp(floorY - radius, ceilingY + radius + 16, evaluateEasing('easeInOutCubic', transitionT)) };
        this.heroRotation = lerp(0, Math.PI, transitionT);
        void targetY;
        break;
      }
      case 'moving_saws': {
        const x = lerp(startX, endX, dodgeT);
        const jumpHeight = Math.sin(clamp((dodgeT - 0.25) / 0.5, 0, 1) * Math.PI) * (this.arenaH * 0.24);
        this.heroPos = { x, y: floorY - radius - jumpHeight };
        if (dodgeT > 0.25 && dodgeT < 0.75) {
          this.heroRotation = (dodgeT - 0.25) * Math.PI * 4;
        }
        break;
      }
      case 'motion_sensor': {
        // True crate stealth: creep -> freeze motionless inside crate as radar sweeps -> creep to exit
        const midHoldX = lerp(startX, endX, 0.46);
        let x = startX;
        if (dodgeT < 0.3) {
          x = lerp(startX, midHoldX, evaluateEasing('easeInOutCubic', dodgeT / 0.3));
        } else if (dodgeT < 0.62) {
          x = midHoldX;
        } else {
          x = lerp(midHoldX, endX, evaluateEasing('easeInOutCubic', (dodgeT - 0.62) / 0.38));
        }
        this.heroPos = { x, y: floorY - radius };
        this.heroRotation = (x - startX) / Math.max(12, radius);
        this.heroHiddenInCrate = slice.beat === 'dodge' && dodgeT > 0.14 && dodgeT < 0.88;
        break;
      }
      case 'giant_boulder': {
        const x = lerp(startX + 80, endX, evaluateEasing('easeInOutCubic', dodgeT));
        this.heroPos = { x, y: floorY - radius };
        this.heroRotation = (x - startX) / Math.max(12, radius);
        if (slice.beat === 'dodge' && this.frameIndex % 6 === 0) {
          this.juice.addShake(0.12);
        }
        break;
      }
      case 'vault_lock': {
        const approach = clamp(dodgeT * 1.4, 0, 1);
        const dialX = lerp(startX, this.arenaW * 0.52, evaluateEasing('easeOutBack', approach));
        const x =
          slice.beat === 'clear'
            ? lerp(this.arenaW * 0.52, endX, evaluateEasing('easeInOutCubic', clamp((slice.localT - 0.72) / 0.13, 0, 1)))
            : dialX;
        this.heroPos = { x, y: floorY - radius };
        this.heroRotation = (x - startX) / Math.max(12, radius);
        break;
      }
    }
  }

  public render(ctx: Canvas2DLike, width: number, height: number, options?: RenderOptions): void {
    const timeSec = this.frameIndex / this.config.fps;
    const progress = clamp(this.frameIndex / Math.max(1, this.totalFrames), 0, 1);
    const slice = this.getTimelineSlice(timeSec);

    ctx.save();
    ctx.fillStyle = '#060A14';
    ctx.fillRect(0, 0, width, height);
    ctx.scale(width / this.arenaW, height / this.arenaH);
    const w = this.arenaW;
    const h = this.arenaH;

    if (slice.phase === 'intro_tower' || (slice.phase === 'room' && slice.beat === 'interstitial')) {
      this.renderTowerCutaway(ctx, w, h, slice, timeSec);
    } else if (slice.phase === 'room' && slice.beat === 'cctv') {
      this.renderCctvSplitScreen(ctx, w, h, slice, timeSec);
    } else if (slice.phase === 'finale') {
      this.renderFinalVault(ctx, w, h, slice, timeSec);
    } else {
      this.renderRoomGameplay(ctx, w, h, slice, timeSec);
    }

    // Smooth scene transition + Brass Industrial Elevator Door opening cue between chambers
    if (slice.phase === 'room' && slice.localT < 0.11 && slice.beat !== 'interstitial') {
      const openFrac = evaluateEasing('easeInOutCubic', clamp(slice.localT / 0.11, 0, 1));
      if (slice.localT < 0.045) {
        const tp = 1 - clamp(slice.localT / 0.045, 0, 1);
        drawSceneTransition(ctx, w, h, slice.roomIdx % 2 === 0 ? 'iris_wipe' : 'slide_pan', tp, w * 0.5, h * 0.5);
      }
      this.renderBrassElevatorDoors(ctx, w, h, openFrac, slice.room.roomNumber, timeSec);
    }

    const clearedCount =
      slice.phase === 'finale'
        ? this.params.totalDoorsLabel
        : slice.phase === 'intro_tower'
          ? 0
          : slice.beat === 'clear' || slice.beat === 'cctv'
            ? slice.room.roomNumber
            : Math.max(0, slice.room.roomNumber - 1);

    // Signature Multi-Color Biome Progress Rail + NEW RECORD! gold flash badge at top-center
    this.renderBiomeProgressRail(ctx, w, h, slice, timeSec);

    renderHud(
      ctx,
      {
        format: this.config.format,
        width: w,
        height: h,
        hookText: this.config.hookText,
        levelBadgeText:
          slice.phase === 'finale'
            ? `DOOR ${this.params.totalDoorsLabel}/${this.params.totalDoorsLabel} VAULT!`
            : slice.phase === 'intro_tower'
              ? this.params.facilityTitle.toUpperCase()
              : `DOOR ${slice.room.roomNumber}/${this.params.totalDoorsLabel}: ${slice.room.title}`,
        counterLabel: 'DOORS',
        counterValue: `${clearedCount}/${this.params.totalDoorsLabel}`,
        progress: {
          value: progress,
          heroColor: this.config.characters.hero.palette.bodyMid,
        },
        ctaText: slice.phase === 'finale' ? this.config.ctaText : undefined,
        showSafeZones: options?.showSafeZones,
        timeSec,
      },
      this.tokens,
    );

    ctx.restore();
  }

  private renderBrassElevatorDoors(
    ctx: Canvas2DLike,
    w: number,
    h: number,
    openFrac: number,
    doorNum: number,
    timeSec: number,
  ): void {
    const gapHalf = (w * 0.52) * clamp(openFrac, 0, 1);
    const leftEdge = w * 0.5 - gapHalf;
    const rightEdge = w * 0.5 + gapHalf;

    ctx.save();
    // Brushed brass metallic gradient for sliding elevator doors
    const drawPanel = (px: number, pw: number): void => {
      if (pw <= 1) return;
      const brassGrad = ctx.createLinearGradient(px, 0, px + pw, h);
      brassGrad.addColorStop(0, '#9A6B1C');
      brassGrad.addColorStop(0.35, '#E2B44B');
      brassGrad.addColorStop(0.65, '#B88428');
      brassGrad.addColorStop(1, '#5C3B09');
      ctx.fillStyle = brassGrad;
      ctx.fillRect(px, 0, pw, h);

      // Recessed architectural brass frame inlay + rivets
      ctx.strokeStyle = '#3B2305';
      ctx.lineWidth = 8;
      ctx.strokeRect(px + 26, 48, Math.max(0, pw - 52), h - 96);

      ctx.fillStyle = '#FDE68A';
      const rivetCount = 5;
      for (let r = 0; r < rivetCount; r += 1) {
        const ry = 84 + (r / (rivetCount - 1)) * (h - 168);
        ctx.beginPath();
        ctx.arc(px + 14, ry, 5, 0, Math.PI * 2);
        ctx.arc(px + pw - 14, ry, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    drawPanel(0, leftEdge);
    drawPanel(rightEdge, w - rightEdge);

    // Industrial hazard trim along inner seam edges
    if (leftEdge > 22) {
      drawHazardStripe(ctx, leftEdge - 22, 0, 22, h, 18);
    }
    if (w - rightEdge > 22) {
      drawHazardStripe(ctx, rightEdge, 0, 22, h, 18);
    }

    // Overhead brass elevator floor indicator dial fading out as doors part
    const dialAlpha = clamp(1 - openFrac * 1.15, 0, 1);
    if (dialAlpha > 0.04) {
      ctx.save();
      ctx.globalAlpha = dialAlpha;
      const cx = w * 0.5;
      const cy = h * 0.42;
      ctx.fillStyle = '#2B1B06';
      ctx.strokeStyle = '#F5C451';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(cx, cy, 118, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing green/amber elevator indicator lamp
      ctx.fillStyle = openFrac > 0.25 ? '#22C55E' : '#F59E0B';
      ctx.beginPath();
      ctx.arc(cx, cy - 82, 12 + Math.sin(timeSec * 16) * 2, 0, Math.PI * 2);
      ctx.fill();

      drawOutlinedText(ctx, `DOOR ${doorNum}`, cx, cy - 30, {
        font: buildCanvasFont('display', 40, 800),
        fillStyle: '#FEE364',
        strokeStyle: '#0B0C10',
        lineWidth: 6,
      });
      ctx.restore();
    }
    ctx.restore();
  }

  private renderBiomeProgressRail(
    ctx: Canvas2DLike,
    w: number,
    h: number,
    slice: TimelineSlice,
    timeSec: number,
  ): void {
    const zones = getSafeZonesForFormat(this.config.format, this.tokens);
    const box = rectToPixels(zones.livesBar, w, h);
    const rooms = this.params.rooms;
    const totalRooms = Math.max(1, rooms.length);
    const activeIdx =
      slice.phase === 'finale'
        ? totalRooms - 1
        : slice.phase === 'intro_tower'
          ? 0
          : slice.roomIdx;
    const activeFrac =
      slice.phase === 'finale'
        ? 1
        : slice.phase === 'intro_tower'
          ? 0
          : clamp((slice.roomIdx + slice.localT * 0.85) / totalRooms, 0, 1);

    ctx.save();
    // Capsule backing strictly inside top-center safe slot
    drawRoundedRect(ctx, box.x, box.y, box.w, box.h, box.h * 0.46);
    ctx.fillStyle = hexToRgba('#0B1120', 0.9);
    ctx.fill();
    ctx.strokeStyle = '#0B0C10';
    ctx.lineWidth = 4.5;
    ctx.stroke();

    const padX = 28;
    const railX = box.x + padX;
    const railW = Math.max(40, box.w - padX * 2);
    const railY = box.y + box.h * 0.5;
    const segH = Math.max(10, box.h * 0.24);
    const segW = railW / totalRooms;

    // Color-coded biome segments
    for (let i = 0; i < totalRooms; i += 1) {
      const rm = rooms[i]!;
      const col = BIOME_RAIL_COLORS[rm.scenery] ?? '#38BDF8';
      const sx = railX + i * segW;
      const reached = slice.phase === 'finale' || i <= activeIdx;
      ctx.fillStyle = reached ? col : hexToRgba(col, 0.28);
      drawRoundedRect(ctx, sx + 1.5, railY - segH * 0.5, Math.max(4, segW - 3), segH, segH * 0.4);
      ctx.fill();
    }

    // Discrete biome milestone beads along the rail
    const beadCount = Math.min(24, Math.max(totalRooms, 12));
    for (let b = 0; b < beadCount; b += 1) {
      const bf = b / Math.max(1, beadCount - 1);
      const rIdx = Math.min(totalRooms - 1, Math.floor(bf * totalRooms));
      const col = BIOME_RAIL_COLORS[rooms[rIdx]!.scenery] ?? '#38BDF8';
      const bx = railX + bf * railW;
      const passed = bf <= activeFrac;
      ctx.fillStyle = passed ? col : '#1E293B';
      ctx.strokeStyle = '#0B0C10';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bx, railY, passed ? 6.5 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Glowing active bead marker
    const curX = railX + activeFrac * railW;
    const pulse = 1 + 0.16 * Math.sin(timeSec * 12);
    ctx.save();
    ctx.shadowColor = '#FEE364';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#FEE364';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(curX, railY, 11 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // "NEW RECORD!" gold flash badge when crossing halfway or final stretch!
    const crossedHalfway = slice.phase === 'finale' || (slice.phase === 'room' && slice.roomIdx >= Math.floor(totalRooms * 0.5));
    if (crossedHalfway) {
      const flashPulse = 0.88 + 0.12 * Math.sin(timeSec * 14);
      const badgeW = 168;
      const badgeH = 34;
      const bx = Math.min(box.x + box.w - badgeW - 6, Math.max(box.x + 6, curX - badgeW * 0.5));
      const by = box.y + box.h + 6;

      ctx.save();
      ctx.translate(bx + badgeW * 0.5, by + badgeH * 0.5);
      ctx.scale(flashPulse, flashPulse);
      const goldGrad = ctx.createLinearGradient(0, -badgeH / 2, 0, badgeH / 2);
      goldGrad.addColorStop(0, '#FEF08A');
      goldGrad.addColorStop(0.55, '#F59E0B');
      goldGrad.addColorStop(1, '#B45309');
      drawRoundedRect(ctx, -badgeW / 2, -badgeH / 2, badgeW, badgeH, 10);
      ctx.fillStyle = goldGrad;
      ctx.fill();
      ctx.strokeStyle = '#0B0C10';
      ctx.lineWidth = 4;
      ctx.stroke();
      drawOutlinedText(ctx, 'NEW RECORD!', 0, 1, {
        font: buildCanvasFont('display', 20, 800),
        fillStyle: '#FFFFFF',
        strokeStyle: '#0B0C10',
        lineWidth: 4.5,
      });
      ctx.restore();
    }

    ctx.restore();
  }

  private renderTowerCutaway(
    ctx: Canvas2DLike,
    w: number,
    h: number,
    slice: TimelineSlice,
    timeSec: number,
  ): void {
    drawVerticalGradientBg(ctx, w, h, '#0E172A', '#060A14');

    // Subtle blueprint grid
    ctx.save();
    ctx.strokeStyle = hexToRgba('#38BDF8', 0.12);
    ctx.lineWidth = 2;
    const step = 72;
    for (let gx = 0; gx < w; gx += step) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }
    for (let gy = 0; gy < h; gy += step) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }
    ctx.restore();

    const isVert = this.config.format === '9:16';
    const towerW = isVert ? w * 0.72 : w * 0.56;
    const towerH = isVert ? h * 0.44 : h * 0.62;
    const tx = (w - towerW) * 0.5;
    const ty = isVert ? h * 0.30 : h * 0.24;

    // Tower metallic chassis
    ctx.save();
    drawRoundedRect(ctx, tx - 14, ty - 14, towerW + 28, towerH + 28, 26);
    ctx.fillStyle = '#1E293B';
    ctx.fill();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 6;
    ctx.stroke();

    // Hazard stripe base
    drawHazardStripe(ctx, tx, ty + towerH - 18, towerW, 18, 18);

    // Floors grid (3 cols x 4 rows = 12 cutaway chambers)
    const cols = 3;
    const rows = 4;
    const cellW = towerW / cols;
    const cellH = (towerH - 24) / rows;
    const activeFloor = slice.phase === 'intro_tower'
      ? Math.floor(slice.localT * Math.min(12, this.params.rooms.length))
      : slice.roomIdx;

    for (let idx = 0; idx < cols * rows; idx += 1) {
      const rowFromBottom = Math.floor(idx / cols);
      const colRaw = idx % cols;
      // Snake path left->right on even rows, right->left on odd rows
      const col = rowFromBottom % 2 === 0 ? colRaw : cols - 1 - colRaw;
      const cx = tx + col * cellW;
      const cy = ty + (rows - 1 - rowFromBottom) * cellH;
      const cleared = idx < activeFloor;
      const isCurrent = idx === Math.min(cols * rows - 1, activeFloor);
      const doorLabelNum =
        idx === cols * rows - 1
          ? this.params.totalDoorsLabel
          : Math.max(1, Math.round(((idx + 1) / (cols * rows)) * this.params.totalDoorsLabel));

      ctx.fillStyle = isCurrent
        ? hexToRgba('#F59E0B', 0.28)
        : cleared
          ? hexToRgba('#22C55E', 0.2)
          : hexToRgba('#0F172A', 0.85);
      ctx.strokeStyle = isCurrent ? '#FEE364' : cleared ? '#22C55E' : '#475569';
      ctx.lineWidth = isCurrent ? 5 : 3;
      drawRoundedRect(ctx, cx + 6, cy + 6, cellW - 12, cellH - 12, 12);
      ctx.fill();
      ctx.stroke();

      // Door arch silhouette inside each chamber
      const doorW = Math.min(34, cellW * 0.2);
      const doorH = Math.min(44, cellH * 0.45);
      ctx.fillStyle = idx === cols * rows - 1 ? '#FFD166' : cleared ? '#22C55E' : '#EF4444';
      drawRoundedRect(ctx, cx + cellW - doorW - 14, cy + cellH - doorH - 10, doorW, doorH, 8);
      ctx.fill();

      drawOutlinedText(ctx, `DOOR ${doorLabelNum}`, cx + cellW * 0.44, cy + cellH * 0.34, {
        font: buildCanvasFont('hud', isVert ? 18 : 20, 800),
        fillStyle: isCurrent ? '#FEE364' : '#F8FAFC',
        strokeStyle: '#0B0C10',
        lineWidth: 4,
      });

      if (isCurrent) {
        this.heroRig.render(ctx, {
          x: cx + cellW * 0.42,
          y: cy + cellH * 0.7,
          radius: Math.min(cellW, cellH) * 0.18,
          overrideExpression: 'happy',
        });
      }
      if (idx === cols * rows - 1 && !isCurrent) {
        this.villainRig.render(ctx, {
          x: cx + cellW * 0.36,
          y: cy + cellH * 0.66,
          radius: Math.min(cellW, cellH) * 0.2,
          overrideExpression: 'evil',
        });
      }
    }

    drawOutlinedText(
      ctx,
      slice.phase === 'intro_tower'
        ? `${this.params.totalDoorsLabel} DEADLY DOORS TO THE VAULT!`
        : `CLIMBING TO DOOR ${slice.room.roomNumber}!`,
      w * 0.5,
      ty - 42,
      {
        font: buildCanvasFont('display', isVert ? 34 : 42, 800),
        fillStyle: '#FEE364',
        strokeStyle: '#0B0C10',
        lineWidth: 7,
      },
    );

    ctx.restore();
    this.juice.renderParticles(ctx);
    this.juice.renderPopups(ctx);
  }

  private renderRoomGameplay(
    ctx: Canvas2DLike,
    w: number,
    h: number,
    slice: TimelineSlice,
    timeSec: number,
  ): void {
    const floorRatio = this.getFloorYRatio();
    const bleedPx = computeCameraBleedPx(this.camera, w, h);
    const roomSeed = hashSeed(this.seed, slice.roomIdx);

    ctx.save();
    this.camera.applyTransform(ctx, w, h, this.juice.getShakeOffset());

    const floorY = drawSceneryBackground(ctx, w, h, slice.room.scenery, {
      timeSec,
      cameraX: this.camera.x,
      cameraY: this.camera.y,
      bleedPx,
      variant: slice.room.variant,
      floorYRatio: floorRatio,
      roomLabel: `DOOR ${slice.room.roomNumber}`,
      seed: roomSeed,
    });

    // Architectural door chamber frame + ceiling beam (hazard stripe strictly industrial-only!)
    const ceilingY = h * (this.config.format === '9:16' ? 0.29 : 0.21);
    if (isIndustrialScenery(slice.room.scenery)) {
      drawHazardStripe(ctx, 0, floorY, w, 16, 22);
    } else {
      ctx.fillStyle = hexToRgba('#0B0C10', 0.24);
      ctx.fillRect(-bleedPx, floorY, w + bleedPx * 2, 6);
    }

    // Entry door (left) & Exit Blast Door #N (right)
    const doorOpen = slice.beat === 'clear' ? clamp((slice.localT - 0.72) / 0.1, 0, 1) : 0;
    this.drawBlastDoor(ctx, w * 0.06, floorY, 76, 170, true, 1, `IN`);
    this.drawBlastDoor(ctx, w * 0.94, floorY, 84, 185, doorOpen > 0.3, doorOpen, `#${slice.room.roomNumber}`);

    // Alarm light & CCTV camera mounted overhead
    drawProp(ctx, 'alarm_light', { x: w * 0.14, y: ceilingY + 20, size: 70, timeSec });
    drawProp(ctx, 'security_camera', { x: w * 0.84, y: ceilingY + 26, size: 76, timeSec });

    // Render trap-specific interactive obstacle
    this.renderTrap(ctx, w, h, floorY, ceilingY, slice, timeSec);

    // Optional Brik cameo on vault_lock room
    if (this.memeRig && slice.room.trapType === 'vault_lock') {
      const br = this.getHeroRadius() * 0.9;
      drawContactShadow(ctx, w * 0.36, floorY, br, 0);
      this.memeRig.render(ctx, { x: w * 0.36, y: floorY - br, radius: br, overrideExpression: 'smug' });
    }

    // Contact shadow + Hero (or Crate disguise!)
    const r = this.getHeroRadius();
    const alt = Math.max(0, floorY - (this.heroPos.y + r));
    drawContactShadow(ctx, this.heroPos.x, floorY, r, alt);
    this.heroRig.renderTrail(ctx);

    if (this.heroHiddenInCrate) {
      drawProp(ctx, 'wooden_crate', {
        x: this.heroPos.x,
        y: this.heroPos.y - 4,
        size: r * 2.35,
        timeSec,
        label: 'STEALTH',
      });
      drawEmoteBubble(ctx, 'sweat', this.heroPos.x + r * 0.9, this.heroPos.y - r * 1.45, 58, timeSec);
    } else {
      this.heroRig.render(ctx, {
        x: this.heroPos.x,
        y: this.heroPos.y,
        radius: r,
        rotation: this.heroRotation,
      });
      if (slice.beat === 'enter') {
        drawEmoteBubble(ctx, 'exclamation', this.heroPos.x + r * 0.95, this.heroPos.y - r * 1.35, 58, timeSec);
      } else if (slice.beat === 'clear') {
        drawEmoteBubble(ctx, 'idea', this.heroPos.x - r * 0.8, this.heroPos.y - r * 1.45, 58, timeSec);
      }
    }

    this.juice.renderParticles(ctx);
    this.juice.renderPopups(ctx);

    drawSceneryForeground(ctx, w, h, slice.room.scenery, {
      timeSec,
      cameraX: this.camera.x,
      cameraY: this.camera.y,
      bleedPx,
      variant: slice.room.variant,
      floorYRatio: floorRatio,
      seed: roomSeed,
    });
    ctx.restore();
  }

  private drawBlastDoor(
    ctx: Canvas2DLike,
    cx: number,
    floorY: number,
    dw: number,
    dh: number,
    isGreen: boolean,
    openFrac: number,
    tag: string,
  ): void {
    ctx.save();
    // Outer frame
    ctx.fillStyle = '#1E293B';
    ctx.strokeStyle = '#0B0C10';
    ctx.lineWidth = 6;
    drawRoundedRect(ctx, cx - dw / 2, floorY - dh, dw, dh, 12);
    ctx.fill();
    ctx.stroke();

    // Inner sliding panel
    const lift = dh * 0.78 * clamp(openFrac, 0, 1);
    ctx.fillStyle = isGreen ? '#064E3B' : '#334155';
    ctx.fillRect(cx - dw * 0.36, floorY - dh + 10, dw * 0.72, dh - 14);
    ctx.fillStyle = '#64748B';
    ctx.fillRect(cx - dw * 0.36, floorY - dh + 10, dw * 0.72, Math.max(8, dh - 14 - lift));

    // LED status header
    ctx.fillStyle = isGreen ? '#22C55E' : '#EF4444';
    drawRoundedRect(ctx, cx - dw * 0.42, floorY - dh - 34, dw * 0.84, 28, 8);
    ctx.fill();
    ctx.stroke();
    drawOutlinedText(ctx, tag, cx, floorY - dh - 20, {
      font: buildCanvasFont('hud', 18, 800),
      fillStyle: '#FFFFFF',
      strokeStyle: '#0B0C10',
      lineWidth: 3.5,
    });
    ctx.restore();
  }

  private renderTrap(
    ctx: Canvas2DLike,
    w: number,
    _h: number,
    floorY: number,
    ceilingY: number,
    slice: TimelineSlice,
    timeSec: number,
  ): void {
    const trap = slice.room.trapType;
    const chamberH = Math.max(220, floorY - ceilingY);

    switch (trap) {
      case 'lasers': {
        for (let i = 0; i < 3; i += 1) {
          const lx = w * (0.34 + i * 0.16);
          const wave = Math.sin(timeSec * 3.4 + i * 1.4);
          const gapY = ceilingY + chamberH * (0.45 + 0.22 * wave);
          const gapHalf = 92;
          ctx.save();
          ctx.shadowColor = '#FF004C';
          ctx.shadowBlur = 18;
          ctx.strokeStyle = '#FF004C';
          ctx.lineWidth = 14;
          ctx.beginPath();
          ctx.moveTo(lx, ceilingY);
          ctx.lineTo(lx, Math.max(ceilingY, gapY - gapHalf));
          ctx.moveTo(lx, Math.min(floorY, gapY + gapHalf));
          ctx.lineTo(lx, floorY);
          ctx.stroke();

          ctx.strokeStyle = '#FFE4EC';
          ctx.lineWidth = 5;
          ctx.stroke();
          ctx.restore();

          // Emitter nodes
          ctx.fillStyle = '#334155';
          ctx.strokeStyle = '#0B0C10';
          ctx.lineWidth = 4;
          drawRoundedRect(ctx, lx - 22, ceilingY - 12, 44, 24, 6);
          ctx.fill();
          ctx.stroke();
        }
        break;
      }
      case 'crusher': {
        for (let i = 0; i < 2; i += 1) {
          const cx = w * (0.4 + i * 0.22);
          const slam = Math.pow(0.5 + 0.5 * Math.sin(timeSec * 5.2 + i * Math.PI), 3);
          const pistonH = lerp(chamberH * 0.25, chamberH * 0.86, slam);
          const pw = 118;
          ctx.save();
          // Rod
          ctx.fillStyle = '#64748B';
          ctx.strokeStyle = '#0B0C10';
          ctx.lineWidth = 6;
          ctx.fillRect(cx - 22, ceilingY, 44, pistonH - 46);
          ctx.strokeRect(cx - 22, ceilingY, 44, pistonH - 46);
          // Crusher head
          drawRoundedRect(ctx, cx - pw / 2, ceilingY + pistonH - 54, pw, 54, 10);
          ctx.fillStyle = '#334155';
          ctx.fill();
          ctx.stroke();
          drawHazardStripe(ctx, cx - pw / 2 + 4, ceilingY + pistonH - 20, pw - 8, 16, 16);
          ctx.restore();
        }
        break;
      }
      case 'wrecking_balls': {
        for (let i = 0; i < 2; i += 1) {
          const anchorX = w * (0.4 + i * 0.24);
          const swing = Math.sin(timeSec * 3.1 + i * Math.PI) * 0.65;
          const chainLen = chamberH * 0.72;
          const bx = anchorX + Math.sin(swing) * chainLen;
          const by = ceilingY + Math.cos(swing) * chainLen;
          ctx.save();
          ctx.strokeStyle = '#94A3B8';
          ctx.lineWidth = 10;
          ctx.beginPath();
          ctx.moveTo(anchorX, ceilingY);
          ctx.lineTo(bx, by);
          ctx.stroke();
          // Spiked steel sphere
          const grad = ctx.createRadialGradient(bx - 16, by - 16, 6, bx, by, 52);
          grad.addColorStop(0, '#94A3B8');
          grad.addColorStop(1, '#1E293B');
          ctx.fillStyle = grad;
          ctx.strokeStyle = '#0B0C10';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.arc(bx, by, 50, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        break;
      }
      case 'fire_jets': {
        for (let i = 0; i < 3; i += 1) {
          const fx = w * (0.32 + i * 0.18);
          const active = Math.sin(timeSec * 4.5 + i * 2.1) > -0.1;
          const flameH = active ? chamberH * (0.42 + 0.15 * Math.sin(timeSec * 24 + i)) : 20;
          // Nozzle
          ctx.fillStyle = '#334155';
          ctx.strokeStyle = '#0B0C10';
          ctx.lineWidth = 5;
          drawRoundedRect(ctx, fx - 34, floorY - 26, 68, 26, 6);
          ctx.fill();
          ctx.stroke();
          if (active) {
            ctx.save();
            ctx.shadowColor = '#FF5400';
            ctx.shadowBlur = 24;
            ctx.fillStyle = '#FF5400';
            ctx.beginPath();
            ctx.moveTo(fx - 26, floorY - 24);
            ctx.quadraticCurveTo(fx - 40, floorY - flameH * 0.6, fx, floorY - flameH);
            ctx.quadraticCurveTo(fx + 40, floorY - flameH * 0.6, fx + 26, floorY - 24);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#FEE364';
            ctx.beginPath();
            ctx.moveTo(fx - 14, floorY - 24);
            ctx.quadraticCurveTo(fx, floorY - flameH * 0.72, fx + 14, floorY - 24);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
        }
        break;
      }
      case 'gravity_flip': {
        // Purple anti-gravity vertical field + floor spikes
        const gx = w * 0.28;
        const gw = w * 0.44;
        ctx.save();
        ctx.fillStyle = hexToRgba('#A855F7', 0.18);
        ctx.fillRect(gx, ceilingY, gw, chamberH);
        ctx.strokeStyle = hexToRgba('#C084FC', 0.65);
        ctx.lineWidth = 4;
        for (let k = 0; k < 4; k += 1) {
          const cy = floorY - (((timeSec * 140 + k * (chamberH / 4)) % chamberH));
          ctx.beginPath();
          ctx.moveTo(gx + gw * 0.35, cy + 16);
          ctx.lineTo(gx + gw * 0.5, cy - 10);
          ctx.lineTo(gx + gw * 0.65, cy + 16);
          ctx.stroke();
        }
        // Floor spikes inside zone
        ctx.fillStyle = '#CBD5E1';
        ctx.strokeStyle = '#0B0C10';
        ctx.lineWidth = 4;
        const spikeCount = 8;
        const sw = gw / spikeCount;
        for (let i = 0; i < spikeCount; i += 1) {
          const sx = gx + i * sw;
          ctx.beginPath();
          ctx.moveTo(sx, floorY);
          ctx.lineTo(sx + sw * 0.5, floorY - 48);
          ctx.lineTo(sx + sw, floorY);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
        break;
      }
      case 'moving_saws': {
        const trackX = w * 0.25;
        const trackW = w * 0.5;
        if (isIndustrialScenery(slice.room.scenery)) {
          drawHazardStripe(ctx, trackX, floorY - 12, trackW, 12, 16);
        } else {
          ctx.fillStyle = '#1E293B';
          ctx.fillRect(trackX, floorY - 10, trackW, 10);
          ctx.strokeStyle = '#0B0C10';
          ctx.lineWidth = 3;
          ctx.strokeRect(trackX, floorY - 10, trackW, 10);
        }
        const sawX = trackX + (0.5 + 0.45 * Math.sin(timeSec * 3.8)) * trackW;
        const sawY = floorY - 58;
        const sawR = 66;
        ctx.save();
        ctx.translate(sawX, sawY);
        ctx.rotate(timeSec * 14);
        ctx.fillStyle = '#E2E8F0';
        ctx.strokeStyle = '#0B0C10';
        ctx.lineWidth = 5;
        ctx.beginPath();
        const teeth = 14;
        for (let i = 0; i < teeth * 2; i += 1) {
          const a = (i * Math.PI) / teeth;
          const rad = i % 2 === 0 ? sawR : sawR * 0.72;
          const px = Math.cos(a) * rad;
          const py = Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#EC2926';
        ctx.beginPath();
        ctx.arc(0, 0, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        break;
      }
      case 'motion_sensor': {
        const sweep = Math.sin(timeSec * 2.3) * w * 0.24;
        ctx.save();
        ctx.fillStyle = hexToRgba('#00E5FF', 0.2);
        ctx.beginPath();
        ctx.moveTo(w * 0.5, ceilingY);
        ctx.lineTo(w * 0.36 + sweep, floorY);
        ctx.lineTo(w * 0.64 + sweep, floorY);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = hexToRgba('#00E5FF', 0.7);
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.restore();
        break;
      }
      case 'giant_boulder': {
        const dodgeT = slice.beat === 'dodge' ? clamp((slice.localT - 0.25) / 0.47, 0, 1) : slice.beat === 'clear' ? 1 : 0;
        const br = this.config.format === '9:16' ? 102 : 128;
        const bx = lerp(-br, w * 0.72, dodgeT);
        const by = floorY - br;
        drawContactShadow(ctx, bx, floorY, br * 0.9, 0);
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(dodgeT * Math.PI * 4);
        const grad = ctx.createRadialGradient(-br * 0.28, -br * 0.28, br * 0.1, 0, 0, br);
        grad.addColorStop(0, '#94A3B8');
        grad.addColorStop(0.65, '#475569');
        grad.addColorStop(1, '#1E293B');
        ctx.fillStyle = grad;
        ctx.strokeStyle = '#0B0C10';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(0, 0, br, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Rock facets
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-br * 0.4, -br * 0.2);
        ctx.lineTo(br * 0.1, br * 0.15);
        ctx.lineTo(br * 0.5, -br * 0.25);
        ctx.stroke();
        ctx.restore();
        break;
      }
      case 'vault_lock': {
        const openState = slice.beat === 'clear' ? 1 : clamp((slice.localT - 0.25) / 0.47, 0, 0.95);
        drawProp(ctx, 'vault_door', {
          x: w * 0.66,
          y: floorY - 125,
          size: 230,
          timeSec,
          state: openState,
        });
        drawProp(ctx, 'padlock', {
          x: w * 0.5,
          y: floorY - 110,
          size: 96,
          timeSec,
          state: openState,
        });
        break;
      }
    }
  }

  private renderCctvSplitScreen(
    ctx: Canvas2DLike,
    w: number,
    h: number,
    slice: TimelineSlice,
    timeSec: number,
  ): void {
    const reactions = ['HOW?!', 'STOP HIM!', 'IMPOSSIBLE!', 'LOCK DOOR 100!'];
    const shout = reactions[slice.roomIdx % reactions.length]!;

    renderSplitScreen(
      ctx,
      {
        format: this.config.format,
        width: w,
        height: h,
        timeSec,
        cctvLabel: `DOOR ${slice.room.roomNumber}/${this.params.totalDoorsLabel}`,
        renderLeftCctv: (c, pw, ph) => {
          drawVerticalGradientBg(c, pw, ph, '#0B1C32', '#050B16');
          const cols = 4;
          const rows = 3;
          const gx = pw * 0.12;
          const gy = ph * 0.26;
          const gw = pw * 0.76;
          const gh = ph * 0.52;
          c.strokeStyle = hexToRgba('#38BDF8', 0.35);
          c.lineWidth = 3;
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

          const cellIdx = slice.roomIdx % (cols * rows);
          const cx = gx + ((cellIdx % cols) + 0.5) * (gw / cols);
          const cy = gy + (rows - 1 - Math.floor(cellIdx / cols) + 0.5) * (gh / rows);
          this.heroRig.render(c, { x: cx, y: cy, radius: Math.min(pw, ph) * 0.065, overrideExpression: 'smug' });

          const reticleR = Math.min(pw, ph) * (0.11 + 0.015 * Math.sin(timeSec * 14));
          c.strokeStyle = '#EC2926';
          c.lineWidth = 6;
          c.beginPath();
          c.arc(cx, cy, reticleR, 0, Math.PI * 2);
          c.stroke();
        },
        renderRightReaction: (c, pw, ph) => {
          const vr = Math.min(pw, ph) * 0.27;
          this.villainRig.render(c, {
            x: pw * 0.5,
            y: ph * 0.55,
            radius: vr,
            overrideExpression: slice.room.villainReaction,
          });
          drawOutlinedText(c, shout, pw * 0.5, ph * 0.25, {
            font: buildCanvasFont('display', fitTextSize(c, shout, pw * 0.82, DISPLAY_FONT_FAMILY, 54, 24, 800), 800),
            fillStyle: '#FEE364',
            strokeStyle: '#0B0C10',
            lineWidth: 8,
          });
        },
      },
      this.tokens,
    );
  }

  private renderFinalVault(
    ctx: Canvas2DLike,
    w: number,
    h: number,
    slice: TimelineSlice,
    timeSec: number,
  ): void {
    const floorRatio = this.config.format === '9:16' ? 0.64 : 0.72;
    const bleedPx = computeCameraBleedPx(this.camera, w, h);
    const finSeed = hashSeed(this.seed, 'finale');

    ctx.save();
    this.camera.applyTransform(ctx, w, h, this.juice.getShakeOffset());

    const floorY = drawSceneryBackground(ctx, w, h, 'treasure_vault', {
      timeSec,
      cameraX: this.camera.x,
      cameraY: this.camera.y,
      bleedPx,
      floorYRatio: floorRatio,
      roomLabel: `DOOR ${this.params.totalDoorsLabel} VAULT`,
      seed: finSeed,
    });

    // Grand open vault door archway behind pedestal
    drawProp(ctx, 'vault_door', {
      x: w * 0.5,
      y: floorY - 210,
      size: 290,
      timeSec,
      state: 1,
      alpha: 0.45,
    });

    // Golden Treasure Pedestal
    const pedW = Math.min(440, w * 0.32);
    ctx.fillStyle = '#E2E8F0';
    ctx.strokeStyle = '#0B0C10';
    ctx.lineWidth = 7;
    drawRoundedRect(ctx, w * 0.5 - pedW / 2, floorY - 92, pedW, 92, 18);
    ctx.fill();
    ctx.stroke();

    // Glowing reward prop popping out
    const revealScale = evaluateEasing('easeOutBack', clamp(slice.localT * 2.6, 0, 1));
    const floatY = Math.sin(timeSec * 4.5) * 10;
    drawProp(ctx, this.params.finalVaultRewardProp, {
      x: w * 0.5,
      y: floorY - 172 + floatY,
      size: 168 * revealScale,
      timeSec,
    });

    const hr = this.getHeroRadius() * 1.1;
    const vr = hr * 1.1;
    drawContactShadow(ctx, this.heroPos.x, floorY, hr, Math.max(0, floorY - (this.heroPos.y + hr)));
    drawContactShadow(ctx, this.villainPos.x, floorY, vr, 0);
    this.heroRig.render(ctx, {
      x: this.heroPos.x,
      y: this.heroPos.y,
      radius: hr,
      rotation: this.heroRotation,
      overrideExpression: 'happy',
    });
    this.villainRig.render(ctx, { x: this.villainPos.x, y: floorY - vr, radius: vr, overrideExpression: 'crying' });

    drawEmoteBubble(ctx, 'heart', this.heroPos.x, this.heroPos.y - hr * 1.5, 62, timeSec);
    drawEmoteBubble(ctx, 'broken_heart', this.villainPos.x, floorY - vr * 2.45, 62, timeSec);

    drawWeatherOverlay(ctx, w, h, 'confetti', timeSec, this.seed);
    this.juice.renderParticles(ctx);
    this.juice.renderPopups(ctx);

    drawSceneryForeground(ctx, w, h, 'treasure_vault', {
      timeSec,
      cameraX: this.camera.x,
      cameraY: this.camera.y,
      bleedPx,
      floorYRatio: floorRatio,
      seed: finSeed,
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
    const chapters: ChapterMarker[] = [];
    if (this.introDur > 0) {
      chapters.push({
        timeSec: 0,
        frameIndex: 0,
        title: `Intro: ${this.params.facilityTitle}`,
      });
    }
    for (let i = 0; i < this.params.rooms.length; i += 1) {
      const r = this.params.rooms[i]!;
      const t = i === 0 && this.introDur === 0 ? 0 : this.roomStarts[i]!;
      chapters.push({
        timeSec: t,
        frameIndex: Math.round(t * this.config.fps),
        title: `Door ${r.roomNumber}: ${r.title}`,
      });
    }
    const finaleStart = Math.max(0, this.config.durationSec - this.finaleDur);
    chapters.push({
      timeSec: finaleStart,
      frameIndex: Math.round(finaleStart * this.config.fps),
      title: `Door ${this.params.totalDoorsLabel} Finale: ${this.params.finalRevealCaption}`,
    });
    return buildEpisodeMetadata(this.config, chapters);
  }
}
