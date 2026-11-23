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
import { JuiceSystem, evaluateEasing } from '../PhysicsJuice';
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
  ExpressionState,
  RenderOptions,
  SceneryTheme,
  SceneryVariant,
  SeededRandom,
  SfxId,
  SimulationEngine,
  T8ContestantSpec,
  T8RoundSpec,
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

type T8ArenaMode = T8RoundSpec['arenaMode'];

interface NormalizedRound {
  roundNumber: number;
  title: string;
  arenaMode: T8ArenaMode;
  scenery: SceneryTheme;
  variant?: SceneryVariant;
  stageAction?: BeatStageAction;
  beatSpec?: StoryBeatSpec;
  eliminationsCount: number;
  weight: number;
  bgmMood: BgmMood;
}

interface NormalizedT8 {
  tournamentTitle: string;
  contestantCount: number;
  customContestants: T8ContestantSpec[];
  rounds: NormalizedRound[];
  winnerId?: string;
  trophyCaption: string;
  particleDensity: number;
}

interface ContestantRuntime {
  id: string;
  name: string;
  config: CharacterConfig;
  rig: CharacterRig;
  powerStat: number;
  speedStat: number;
  isHero: boolean;
  isVillain: boolean;
  alive: boolean;
  eliminatedRound: number; // -1 if winner
  eliminatedAtLocalT: number; // 0..1 within eliminatedRound
  eliminatedFired: boolean;
  placement: number; // 1 = champion, 2 = runner-up, etc.
  x: number;
  y: number;
  vx: number;
  vy: number;
  phaseOffset: number;
  flyOutProgress: number;
  flyDirX: number;
  flyDirY: number;
}

interface T8Slice {
  phase: 'intro' | 'round' | 'podium';
  roundIdx: number;
  localT: number;
  round: NormalizedRound;
}

const VALID_ARENA_MODES: readonly T8ArenaMode[] = [
  'shrinking_ring',
  'glass_bridge',
  'meteor_rain',
  'floor_is_lava',
  'laser_sweep',
  'final_duel',
];

const PROCEDURAL_ROSTER_NAMES: readonly string[] = [
  'Blaze',
  'Frost',
  'Volt',
  'Ruby',
  'Cobalt',
  'Minty',
  'Coral',
  'Onyx',
  'Luma',
  'Echo',
  'Zest',
  'Aero',
  'Plum',
  'Fizz',
  'Kite',
  'Tango',
  'Miso',
  'Glim',
  'Cosmo',
  'Drift',
  'Pebble',
  'Nori',
  'Boba',
  'Quartz',
  'Amber',
  'Tidal',
  'Spark',
  'Vibe',
  'Pixel',
  'Jolt',
];

const PROCEDURAL_PALETTES: ReadonlyArray<readonly [string, string, string]> = [
  ['#FFF0F6', '#FF6B9D', '#C9184A'],
  ['#FFF8DB', '#FFD166', '#E09F3E'],
  ['#E0F2FE', '#38BDF8', '#0284C7'],
  ['#F3E8FF', '#C084FC', '#7E22CE'],
  ['#DCFCE7', '#4ADE80', '#15803D'],
  ['#FFEDD5', '#FB923C', '#C2410C'],
  ['#FEF9C3', '#FACC15', '#A16207'],
  ['#E0E7FF', '#818CF8', '#3730A3'],
  ['#FCE7F3', '#F472B6', '#BE185D'],
  ['#CCFBF1', '#2DD4BF', '#0F766E'],
  ['#FEE2E2', '#F87171', '#B91C1C'],
  ['#F1F5F9', '#94A3B8', '#334155'],
];

const PROCEDURAL_ACCESSORIES: readonly AccessoryType[] = [
  'cap',
  'bow',
  'antenna',
  'halo',
  'sprout',
  'none',
  'mini_horns',
  'crown',
];

const DEFAULT_ROUNDS: ReadonlyArray<{
  title: string;
  arenaMode: T8ArenaMode;
  scenery: SceneryTheme;
  bgmMood: BgmMood;
}> = [
  { title: 'Neon Shrinking Ring', arenaMode: 'shrinking_ring', scenery: 'neon_cyber_city', bgmMood: 'playful' },
  { title: 'Sky Glass Bridge', arenaMode: 'glass_bridge', scenery: 'ocean_harbor', bgmMood: 'scheming' },
  { title: 'Cosmic Meteor Rain', arenaMode: 'meteor_rain', scenery: 'desert_pyramids', bgmMood: 'intense' },
  { title: 'Floor Is Molten Lava', arenaMode: 'floor_is_lava', scenery: 'volcano_lava', bgmMood: 'intense' },
  { title: 'Orbital Laser Sweep', arenaMode: 'laser_sweep', scenery: 'laser_lab', bgmMood: 'intense' },
  { title: 'Grand Championship Duel', arenaMode: 'final_duel', scenery: 'deep_space_glass', bgmMood: 'intense' },
];

function isSceneryTheme(val: unknown): val is SceneryTheme {
  return typeof val === 'string' && (SCENERY_THEMES as readonly string[]).includes(val);
}

function isSceneryVariant(val: unknown): val is SceneryVariant {
  return typeof val === 'string' && (SCENERY_VARIANTS as readonly string[]).includes(val);
}

function isArenaMode(val: unknown): val is T8ArenaMode {
  return typeof val === 'string' && (VALID_ARENA_MODES as readonly string[]).includes(val);
}

function normalizeT8Params(config: EpisodeConfig): NormalizedT8 {
  const p = config.params as Record<string, unknown>;
  const tournamentTitle =
    typeof p.tournamentTitle === 'string' && p.tournamentTitle.trim().length > 0
      ? p.tournamentTitle.trim()
      : 'BALLVERSE BATTLE ROYALE';
  const contestantCount = clamp(
    typeof p.contestantCount === 'number' && Number.isFinite(p.contestantCount)
      ? Math.round(p.contestantCount)
      : 16,
    8,
    32,
  );
  const customContestants = Array.isArray(p.contestants)
    ? (p.contestants as T8ContestantSpec[])
    : [];
  const winnerId = typeof p.winnerId === 'string' && p.winnerId.trim().length > 0 ? p.winnerId.trim() : undefined;
  const trophyCaption =
    typeof p.trophyCaption === 'string' && p.trophyCaption.trim().length > 0
      ? p.trophyCaption.trim()
      : `${config.characters.hero.name.toUpperCase()} IS THE CHAMPION!`;

  const rawRounds = Array.isArray(p.rounds) ? (p.rounds as Array<Record<string, unknown>>) : [];
  let rounds: NormalizedRound[] = [];

  if (rawRounds.length > 0) {
    rounds = rawRounds.map((r, idx) => {
      const def = DEFAULT_ROUNDS[idx % DEFAULT_ROUNDS.length]!;
      return {
        roundNumber: typeof r.roundNumber === 'number' ? Math.max(1, Math.round(r.roundNumber)) : idx + 1,
        title: typeof r.title === 'string' && r.title.trim().length > 0 ? r.title.trim() : def.title,
        arenaMode: isArenaMode(r.arenaMode) ? r.arenaMode : def.arenaMode,
        scenery: isSceneryTheme(r.scenery) ? r.scenery : def.scenery,
        variant: isSceneryVariant(r.variant) ? r.variant : undefined,
        stageAction: typeof r.stageAction === 'string' ? (r.stageAction as BeatStageAction) : undefined,
        beatSpec: (typeof r.beatSpec === 'object' && r.beatSpec !== null ? r.beatSpec : undefined) as StoryBeatSpec | undefined,
        eliminationsCount:
          typeof r.eliminationsCount === 'number' && Number.isFinite(r.eliminationsCount)
            ? Math.max(1, Math.round(r.eliminationsCount))
            : Math.max(1, Math.floor(contestantCount / Math.max(1, rawRounds.length))),
        weight:
          typeof r.durationSec === 'number' && Number.isFinite(r.durationSec) && r.durationSec > 0
            ? r.durationSec
            : 1,
        bgmMood: (typeof r.bgmMood === 'string' ? r.bgmMood : def.bgmMood) as BgmMood,
      };
    });
  } else {
    rounds = DEFAULT_ROUNDS.map((def, idx) => ({
      roundNumber: idx + 1,
      title: def.title,
      arenaMode: def.arenaMode,
      scenery: def.scenery,
      eliminationsCount: idx === DEFAULT_ROUNDS.length - 1 ? 1 : Math.max(1, Math.floor((contestantCount - 2) / (DEFAULT_ROUNDS.length - 1))),
      weight: 1,
      bgmMood: def.bgmMood,
    }));
  }

  return {
    tournamentTitle,
    contestantCount,
    customContestants,
    rounds,
    winnerId,
    trophyCaption,
    particleDensity:
      typeof p.particleDensity === 'number'
        ? clamp(p.particleDensity, 0, 2)
        : clamp(config.simulation?.particleDensity ?? 1.0, 0, 2),
  };
}

export class T8LongEvolutionTournamentEngine implements SimulationEngine {
  public readonly templateId = 'T8_LongEvolutionTournament' as const;
  private config!: EpisodeConfig;
  private tokens: DesignTokens = DEFAULT_DESIGN_TOKENS;
  private params!: NormalizedT8;
  private rng!: SeededRandom;
  private seed = 808;

  private juice!: JuiceSystem;
  private camera = new DirectorCamera();
  private audio = new AudioEventLedger();

  private contestants: ContestantRuntime[] = [];
  private recentElimFeed: string[] = [];
  private elimBanner: { text: string; accent: string; timer: number; maxTimer: number } | null = null;

  private frameIndex = 0;
  private totalFrames = 180;
  private arenaW = 1920;
  private arenaH = 1080;

  private introDur = 0;
  private podiumDur = 0;
  private roundStarts: number[] = [];
  private roundDurations: number[] = [];

  private lastPhaseKey = '';

  public init(seed: number, config: EpisodeConfig, designTokens: DesignTokens = DEFAULT_DESIGN_TOKENS): void {
    this.seed = seed;
    this.config = config;
    this.tokens = designTokens;
    this.params = normalizeT8Params(config);
    this.rng = createSeededRandom(hashSeed(seed, 't8_core'));

    this.juice = new JuiceSystem(hashSeed(seed, 't8_juice'));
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
    this.introDur = clamp(dur * 0.08, Math.min(0.26, dur * 0.14), 6.0);
    this.podiumDur = clamp(dur * 0.13, Math.min(0.32, dur * 0.18), 14.0);
    const roundsTotalDur = Math.max(0.2, dur - this.introDur - this.podiumDur);
    const totalWeight = this.params.rounds.reduce((acc, r) => acc + r.weight, 0) || 1;

    this.roundStarts = [];
    this.roundDurations = [];
    let cursor = this.introDur;
    for (const r of this.params.rounds) {
      const rd = (r.weight / totalWeight) * roundsTotalDur;
      this.roundStarts.push(cursor);
      this.roundDurations.push(rd);
      cursor += rd;
    }

    this.lastPhaseKey = '';
    this.recentElimFeed = [];
    this.elimBanner = null;
    this.buildContestants(seed);
    this.scheduleEliminations(seed);
    this.emitBgmMood('playful');
  }

  private buildContestants(seed: number): void {
    const rng = createSeededRandom(hashSeed(seed, 't8_roster'));
    const list: ContestantRuntime[] = [];
    const total = this.params.contestantCount;

    const pushChar = (
      id: string,
      cfg: CharacterConfig,
      powerStat: number,
      speedStat: number,
      isHero: boolean,
      isVillain: boolean,
      idx: number,
    ): void => {
      const angle = (idx / Math.max(1, total)) * Math.PI * 2;
      list.push({
        id,
        name: cfg.name,
        config: cfg,
        rig: new CharacterRig(cfg, hashSeed(seed, `c_${idx}`), this.tokens),
        powerStat,
        speedStat,
        isHero,
        isVillain,
        alive: true,
        eliminatedRound: -1,
        eliminatedAtLocalT: 1,
        eliminatedFired: false,
        placement: total,
        x: this.arenaW * 0.5 + Math.cos(angle) * 200,
        y: this.arenaH * 0.54 + Math.sin(angle) * 140,
        vx: 0,
        vy: 0,
        phaseOffset: rng.range(0, Math.PI * 2),
        flyOutProgress: 0,
        flyDirX: Math.cos(angle),
        flyDirY: -0.8,
      });
    };

    // Always start with Hero and Villain so the rivalry anchors the tournament
    pushChar(this.config.characters.hero.id, this.config.characters.hero, 95, 96, true, false, 0);
    pushChar(this.config.characters.villain.id, this.config.characters.villain, 94, 92, false, true, 1);

    let idx = 2;
    if (this.config.characters.meme && idx < total) {
      pushChar(this.config.characters.meme.id, this.config.characters.meme, 88, 72, false, false, idx++);
    }
    if (this.config.characters.hybrid && idx < total) {
      pushChar(this.config.characters.hybrid.id, this.config.characters.hybrid, 91, 90, false, false, idx++);
    }

    // Add custom specs from params.contestants if provided
    for (const spec of this.params.customContestants) {
      if (list.length >= total) break;
      if (list.some((c) => c.id === spec.id)) continue;
      const cfg: CharacterConfig = {
        id: spec.id,
        name: spec.name,
        role: spec.isVillain ? 'villain' : 'hero',
        shape: 'circle',
        palette: {
          bodyInner: spec.bodyInner,
          bodyMid: spec.bodyMid,
          bodyOuter: spec.bodyOuter,
          outlineColor: '#0B0C10',
          outlineWidthRatio: 0.075,
          innerRimColor: '#FFFFFF',
          innerRimWidthRatio: 0.04,
          glowBlurRatio: spec.isVillain ? 0.3 : 0,
          glowColor: spec.isVillain ? spec.bodyMid : undefined,
        },
        face: {
          eyeStyle: spec.isVillain ? 'sclera_iris' : 'dot',
          eyeColor: '#11151C',
          scleraColor: '#FFFFFF',
          browColor: '#0B0C10',
          mouthColor: '#11151C',
          cheekBlushColor: '#FF8FA3',
        },
        accessory: {
          type: spec.accessory,
          primaryColor: '#FFD166',
          secondaryColor: '#38BDF8',
          scale: 0.95,
          springBounce: true,
        },
        voiceProfile: { basePitchHz: rng.range(420, 860), timbre: 'triangle', vocalizationGain: 0.7 },
        trail: { enabled: true, color: spec.bodyMid, maxLength: 8, fadeAlpha: 0.35 },
      };
      pushChar(spec.id, cfg, spec.powerStat, spec.speedStat, Boolean(spec.isHero), Boolean(spec.isVillain), idx++);
    }

    // Fill remaining up to contestantCount with vibrant procedural contestants
    let nameCursor = 0;
    while (list.length < total) {
      const pal = PROCEDURAL_PALETTES[nameCursor % PROCEDURAL_PALETTES.length]!;
      const rawName = PROCEDURAL_ROSTER_NAMES[nameCursor % PROCEDURAL_ROSTER_NAMES.length]!;
      const name = nameCursor >= PROCEDURAL_ROSTER_NAMES.length ? `${rawName}${nameCursor}` : rawName;
      const acc = PROCEDURAL_ACCESSORIES[nameCursor % PROCEDURAL_ACCESSORIES.length]!;
      const cfg: CharacterConfig = {
        id: `contestant_${list.length + 1}`,
        name,
        role: 'hero',
        shape: 'circle',
        palette: {
          bodyInner: pal[0],
          bodyMid: pal[1],
          bodyOuter: pal[2],
          outlineColor: '#0B0C10',
          outlineWidthRatio: 0.075,
          innerRimColor: '#FFFFFF',
          innerRimWidthRatio: 0.04,
          glowBlurRatio: 0,
        },
        face: {
          eyeStyle: nameCursor % 4 === 0 ? 'starry' : 'dot',
          eyeColor: '#11151C',
          scleraColor: '#FFFFFF',
          browColor: '#0B0C10',
          mouthColor: '#11151C',
          cheekBlushColor: '#FF8FA3',
        },
        accessory: {
          type: acc,
          primaryColor: pal[1],
          secondaryColor: '#FFFFFF',
          scale: 0.92,
          springBounce: true,
        },
        voiceProfile: { basePitchHz: rng.range(460, 880), timbre: 'sine', vocalizationGain: 0.65 },
        trail: { enabled: true, color: pal[1], maxLength: 7, fadeAlpha: 0.3 },
      };
      pushChar(cfg.id, cfg, rng.int(55, 89), rng.int(55, 92), false, false, idx++);
      nameCursor += 1;
    }

    this.contestants = list;
  }

  private scheduleEliminations(seed: number): void {
    const rng = createSeededRandom(hashSeed(seed, 't8_elim_order'));
    const winner =
      this.contestants.find((c) => c.id === this.params.winnerId) ??
      this.contestants.find((c) => c.isHero) ??
      this.contestants[0]!;
    const runnerUp =
      this.contestants.find((c) => c !== winner && c.isVillain) ??
      this.contestants.find((c) => c !== winner) ??
      winner;

    // Shuffle all non-winner, non-runnerUp contestants deterministically
    const fodder = this.contestants.filter((c) => c !== winner && c !== runnerUp);
    for (let i = fodder.length - 1; i > 0; i -= 1) {
      const j = rng.int(0, i);
      const tmp = fodder[i]!;
      fodder[i] = fodder[j]!;
      fodder[j] = tmp;
    }

    // Elimination queue: fodder first, then runner-up in the final round
    const queue: ContestantRuntime[] = [...fodder, runnerUp];
    const totalRounds = this.params.rounds.length;
    const elimCounts: number[] = new Array(totalRounds).fill(0);

    if (totalRounds === 1) {
      elimCounts[0] = queue.length;
    } else {
      // Reserve 1 elimination (the runner-up!) for the final round
      elimCounts[totalRounds - 1] = 1;
      let remaining = queue.length - 1;
      const earlierRounds = totalRounds - 1;
      for (let r = 0; r < earlierRounds; r += 1) {
        const roundsLeft = earlierRounds - r;
        const desired = this.params.rounds[r]!.eliminationsCount;
        const count =
          r === earlierRounds - 1
            ? remaining
            : clamp(desired, Math.min(1, remaining), Math.max(0, remaining - (roundsLeft - 1)));
        elimCounts[r] = count;
        remaining -= count;
      }
      if (remaining > 0) {
        elimCounts[totalRounds - 1] = (elimCounts[totalRounds - 1] ?? 0) + remaining;
      }
    }

    let cursor = 0;
    let placeRank = this.contestants.length;
    for (let r = 0; r < totalRounds; r += 1) {
      const n = elimCounts[r]!;
      for (let k = 0; k < n && cursor < queue.length; k += 1) {
        const c = queue[cursor++]!;
        c.eliminatedRound = r;
        c.eliminatedAtLocalT = lerp(0.24, 0.86, (k + 0.5) / Math.max(1, n));
        c.placement = placeRank--;
      }
    }

    winner.eliminatedRound = -1;
    winner.placement = 1;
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
      gain: 0.75,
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

  private getTimelineSlice(timeSec: number): T8Slice {
    const rounds = this.params.rounds;
    if (timeSec < this.introDur) {
      return {
        phase: 'intro',
        roundIdx: 0,
        localT: clamp(timeSec / Math.max(0.05, this.introDur), 0, 1),
        round: rounds[0]!,
      };
    }

    const podiumStart = this.config.durationSec - this.podiumDur;
    if (timeSec >= podiumStart) {
      return {
        phase: 'podium',
        roundIdx: rounds.length - 1,
        localT: clamp((timeSec - podiumStart) / Math.max(0.05, this.podiumDur), 0, 1),
        round: rounds[rounds.length - 1]!,
      };
    }

    let rIdx = rounds.length - 1;
    for (let i = 0; i < rounds.length; i += 1) {
      const start = this.roundStarts[i]!;
      const end = start + this.roundDurations[i]!;
      if (timeSec < end || i === rounds.length - 1) {
        rIdx = i;
        break;
      }
    }
    const rStart = this.roundStarts[rIdx]!;
    const rDur = Math.max(0.05, this.roundDurations[rIdx]!);
    return {
      phase: 'round',
      roundIdx: rIdx,
      localT: clamp((timeSec - rStart) / rDur, 0, 1),
      round: rounds[rIdx]!,
    };
  }

  public step(dt: number): void {
    const stepDt = dt > 0 ? dt : 1 / this.config.fps;
    const timeSec = this.frameIndex / this.config.fps;
    const slice = this.getTimelineSlice(timeSec);
    const phaseKey = `${slice.phase}_${slice.roundIdx}`;

    if (phaseKey !== this.lastPhaseKey) {
      this.lastPhaseKey = phaseKey;
      if (slice.phase === 'intro') {
        this.emitSfx('countdown_tick', { gain: 0.85 });
        this.juice.spawnPopup(`${this.contestants.length} BALLS ENTER!`, this.arenaW * 0.5, this.arenaH * 0.36, {
          color: '#FEE364',
          fontSize: 54,
          life: 1.1,
        });
      } else if (slice.phase === 'round') {
        this.emitSfx('whoosh', { gain: 0.82 });
        this.emitBgmMood(slice.round.bgmMood);
        this.juice.spawnPopup(
          `ROUND ${slice.round.roundNumber}: ${slice.round.title.toUpperCase()}`,
          this.arenaW * 0.5,
          this.arenaH * 0.32,
          { color: '#00E5FF', fontSize: 44, life: 1.1 },
        );
      } else if (slice.phase === 'podium') {
        this.emitSfx('victory_jingle', { gain: 0.96 });
        this.emitBgmMood('karma');
        const champ = this.contestants.find((c) => c.placement === 1) ?? this.contestants[0]!;
        this.emitVoice('happy_chirp', champ.config.voiceProfile.basePitchHz, 4);
        this.camera.triggerPunchZoom(0.14);
        this.juice.emitBurst('confetti', this.arenaW * 0.5, this.arenaH * 0.32, 75, '#FFD166', 180, 560, 12);
        this.juice.spawnPopup(this.params.trophyCaption.toUpperCase(), this.arenaW * 0.5, this.arenaH * 0.28, {
          color: '#FEE364',
          fontSize: 52,
          life: 1.6,
        });
      }
    }

    const cx = this.arenaW * 0.5;
    const cy = this.arenaH * (this.config.format === '9:16' ? 0.52 : 0.56);
    const radiusScale = this.contestants.length > 20 ? 0.8 : 1.0;
    const baseR = (this.config.format === '9:16' ? 30 : 34) * radiusScale;

    // Update each contestant position, expressions, and trigger eliminations
    for (let i = 0; i < this.contestants.length; i += 1) {
      const c = this.contestants[i]!;
      const shouldBeEliminated =
        (slice.phase === 'round' &&
          c.eliminatedRound >= 0 &&
          (c.eliminatedRound < slice.roundIdx ||
            (c.eliminatedRound === slice.roundIdx && slice.localT >= c.eliminatedAtLocalT))) ||
        (slice.phase === 'podium' && c.placement > 1);

      if (shouldBeEliminated && !c.eliminatedFired && slice.phase === 'round' && c.eliminatedRound === slice.roundIdx) {
        c.eliminatedFired = true;
        c.alive = false;
        c.flyOutProgress = 0.001;
        this.triggerEliminationJuice(c, slice);
      } else if (shouldBeEliminated && c.alive) {
        c.alive = false;
        c.eliminatedFired = true;
        c.flyOutProgress = 1;
      }

      if (c.alive) {
        this.updateAliveContestant(c, i, slice, timeSec, cx, cy, baseR);
      } else if (c.flyOutProgress < 1) {
        c.flyOutProgress = clamp(c.flyOutProgress + stepDt * 1.9, 0, 1);
        c.x += c.flyDirX * 720 * stepDt;
        c.y += (c.flyDirY * 620 + 950 * c.flyOutProgress) * stepDt;
        c.rig.setExpression('dizzy');
        c.rig.update(stepDt, { x: c.x, y: c.y }, baseR);
      }
    }

    if (slice.phase === 'podium' && this.frameIndex % Math.max(8, Math.round(this.config.fps * 0.45)) === 0) {
      this.juice.emitBurst('confetti', this.arenaW * this.rng.range(0.2, 0.8), this.arenaH * 0.25, 14, '#FFD166', 100, 320, 10);
    }

    if (this.elimBanner) {
      this.elimBanner.timer = Math.max(0, this.elimBanner.timer - stepDt);
      if (this.elimBanner.timer <= 0) {
        this.elimBanner = null;
      }
    }

    this.juice.update(stepDt);
    this.camera.update(stepDt);
    this.frameIndex += 1;
  }

  private triggerEliminationJuice(c: ContestantRuntime, slice: T8Slice): void {
    const mode = slice.round.arenaMode;
    const isFinalKO = mode === 'final_duel' || c.placement === 2;
    this.juice.addShake(isFinalKO ? 0.65 : 0.28);
    if (isFinalKO) {
      this.juice.triggerHitStop(3);
      this.camera.triggerPunchZoom(0.16);
    }

    const sfx: SfxId =
      mode === 'laser_sweep'
        ? 'laser_zap'
        : mode === 'glass_bridge'
          ? 'slice'
          : 'explosion';
    this.emitSfx(sfx, { gain: isFinalKO ? 0.96 : 0.74, pitchMul: this.rng.range(0.9, 1.15) });
    this.emitNote(this.contestants.length - c.placement, { gain: 0.7 });
    if (c.isVillain || isFinalKO) {
      this.emitVoice('panic_gasp', c.config.voiceProfile.basePitchHz, 2);
    }

    const particleKind =
      mode === 'glass_bridge'
        ? 'shard'
        : mode === 'floor_is_lava' || mode === 'meteor_rain'
          ? 'flame'
          : 'spark';
    this.juice.emitBurst(particleKind, c.x, c.y, isFinalKO ? 42 : 20, c.config.palette.bodyMid, 160, 480, 10);
    this.juice.emitBurst('shockwave_ring', c.x, c.y, 1, '#FF3B5C', 0, 0, isFinalKO ? 34 : 18);
    this.juice.spawnPopup(`${c.name.toUpperCase()} ELIMINATED!`, clamp(c.x, 220, this.arenaW - 220), clamp(c.y - 45, 240, this.arenaH - 220), {
      color: '#FF3B5C',
      fontSize: isFinalKO ? 48 : 34,
      life: 0.95,
    });

    const elimBannerSpec: Record<T8ArenaMode, { suffix: string; accent: string }> = {
      floor_is_lava: { suffix: 'ELIMINATED BY LAVA!', accent: '#FF5400' },
      meteor_rain: { suffix: 'BURIED!', accent: '#F59E0B' },
      glass_bridge: { suffix: 'SHATTERED OUT!', accent: '#38BDF8' },
      laser_sweep: { suffix: 'ZAPPED BY LASER!', accent: '#FF004C' },
      shrinking_ring: { suffix: 'RINGED OUT!', accent: '#A855F7' },
      final_duel: { suffix: 'K.O. — BURIED!', accent: '#FEE364' },
    };
    const spec = elimBannerSpec[mode];
    this.elimBanner = {
      text: `${c.name.toUpperCase()} ${spec.suffix}`,
      accent: spec.accent,
      timer: 2.4,
      maxTimer: 2.4,
    };

    this.recentElimFeed.unshift(`X ${c.name.toUpperCase()} (#${c.placement})`);
    if (this.recentElimFeed.length > 4) {
      this.recentElimFeed.pop();
    }
  }

  private updateAliveContestant(
    c: ContestantRuntime,
    idx: number,
    slice: T8Slice,
    timeSec: number,
    cx: number,
    cy: number,
    baseR: number,
  ): void {
    const dt = 1 / this.config.fps;
    if (slice.phase === 'intro') {
      const cols = this.config.format === '9:16' ? 4 : 8;
      const rows = Math.ceil(this.contestants.length / cols);
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const gridW = this.arenaW * (this.config.format === '9:16' ? 0.72 : 0.76);
      const gridH = this.arenaH * (this.config.format === '9:16' ? 0.34 : 0.44);
      const gx = (this.arenaW - gridW) * 0.5 + ((col + 0.5) / cols) * gridW;
      const gy = this.arenaH * (this.config.format === '9:16' ? 0.36 : 0.34) + ((row + 0.5) / Math.max(1, rows)) * gridH;
      const stagger = clamp((slice.localT * 1.4 - (idx / Math.max(1, this.contestants.length)) * 0.35) / 0.65, 0, 1);
      const arriveE = evaluateEasing('easeOutBack', stagger);
      const startX = col < cols / 2 ? -baseR : this.arenaW + baseR;
      c.x = lerp(startX, gx, arriveE);
      c.y = gy;
      c.rig.setExpression(c.isVillain ? 'evil' : 'happy');
      c.rig.update(dt, { x: c.x, y: c.y }, baseR);
      return;
    }

    if (slice.phase === 'podium') {
      const floorY = this.arenaH * (this.config.format === '9:16' ? 0.64 : 0.76);
      const rise = evaluateEasing('easeOutBack', clamp(slice.localT * 2.2, 0, 1));
      c.x = cx;
      c.y = floorY - 225 * rise - baseR * 1.4 - 6;
      c.rig.setExpression('happy');
      c.rig.update(dt, { x: c.x, y: c.y }, baseR * 1.5);
      return;
    }

    // Active round gameplay motion tailored to arenaMode (goal-directed steering & dodging!)
    const mode = slice.round.arenaMode;
    const imminentElim = c.eliminatedRound === slice.roundIdx && c.eliminatedAtLocalT - slice.localT < 0.14;
    let expr: ExpressionState = imminentElim
      ? 'panic'
      : c.isVillain
        ? 'evil'
        : c.isHero
          ? 'happy'
          : 'idle';

    switch (mode) {
      case 'shrinking_ring': {
        const maxRing = Math.min(this.arenaW, this.arenaH) * (this.config.format === '9:16' ? 0.34 : 0.33);
        const ringR = lerp(maxRing, maxRing * 0.44, slice.localT);
        const laneFrac = 0.28 + ((idx % 4) / 3) * 0.44;
        const targetOrbit = imminentElim ? ringR * 0.98 : ringR * laneFrac;
        const angle = (idx / Math.max(1, this.contestants.length)) * Math.PI * 2 + slice.localT * (1.8 + (idx % 3) * 0.35);
        const tx = cx + Math.cos(angle) * targetOrbit;
        const ty = cy + Math.sin(angle) * targetOrbit * 0.72;
        c.x = lerp(c.x, tx, clamp(dt * 6, 0, 1));
        c.y = lerp(c.y, ty, clamp(dt * 6, 0, 1));
        c.flyDirX = Math.cos(angle);
        c.flyDirY = Math.sin(angle);
        break;
      }
      case 'glass_bridge': {
        const leftX = this.arenaW * 0.14;
        const rightX = this.arenaW * 0.84;
        const laneY = cy + (idx % 2 === 0 ? -72 : 72);
        const stepProg = clamp(slice.localT * 0.92 + ((idx % 4) * 0.04), 0.04, 0.96);
        const tileStep = (stepProg * 5) % 1;
        const hop = Math.sin(tileStep * Math.PI) * 38;
        c.x = lerp(leftX, rightX, stepProg);
        c.y = laneY - hop;
        c.flyDirX = 0.2;
        c.flyDirY = 1.2;
        break;
      }
      case 'meteor_rain': {
        const floorY = this.arenaH * (this.config.format === '9:16' ? 0.64 : 0.76);
        const homeSlot = ((idx + 0.5) / Math.max(1, this.contestants.length)) * 0.68 - 0.34;
        let goalX = cx + homeSlot * this.arenaW;
        let dodgeArc = 0;
        for (let m = 0; m < 4; m += 1) {
          const cycle = (timeSec * 1.15 + m * 0.27) % 1;
          const mx = this.arenaW * (0.2 + m * 0.2 + Math.sin(m * 3.1) * 0.04);
          const dx = goalX - mx;
          if (Math.abs(dx) < 88) {
            goalX += (dx >= 0 ? 1 : -1) * (94 - Math.abs(dx));
            if (cycle > 0.68 && !imminentElim) {
              dodgeArc = Math.max(dodgeArc, Math.sin(((cycle - 0.68) / 0.32) * Math.PI) * 52);
            }
          }
        }
        c.x = lerp(c.x, clamp(goalX, this.arenaW * 0.12, this.arenaW * 0.88), clamp(dt * 6.5, 0, 1));
        c.y = floorY - baseR - dodgeArc;
        c.flyDirX = c.x >= cx ? 0.9 : -0.9;
        c.flyDirY = -1.1;
        break;
      }
      case 'floor_is_lava': {
        const platCount = 4;
        const swapPhase = Math.floor(slice.localT * 3);
        const platIdx = (idx + swapPhase) % platCount;
        const nextPlatIdx = (idx + swapPhase + 1) % platCount;
        const subHopT = (slice.localT * 3) % 1;
        const isHopping = subHopT > 0.78 && !imminentElim;
        const curPx = this.arenaW * (0.2 + (platIdx / (platCount - 1)) * 0.6);
        const nxtPx = this.arenaW * (0.2 + (nextPlatIdx / (platCount - 1)) * 0.6);
        const curPy = cy + Math.sin(timeSec * 2.5 + platIdx * 1.4) * 28;
        const nxtPy = cy + Math.sin(timeSec * 2.5 + nextPlatIdx * 1.4) * 28;
        const slotOff = ((idx % 4) - 1.5) * 28;
        if (isHopping) {
          const u = (subHopT - 0.78) / 0.22;
          c.x = lerp(curPx + slotOff, nxtPx + slotOff, u);
          c.y = lerp(curPy, nxtPy, u) - 16 - baseR - Math.sin(u * Math.PI) * 68;
        } else {
          c.x = lerp(c.x, curPx + slotOff, clamp(dt * 8, 0, 1));
          c.y = curPy - 16 - baseR;
        }
        c.flyDirX = c.x >= cx ? 0.5 : -0.5;
        c.flyDirY = 1.3;
        break;
      }
      case 'laser_sweep': {
        const orbit = Math.min(this.arenaW, this.arenaH) * 0.24;
        const ang = (idx / Math.max(1, this.contestants.length)) * Math.PI * 2 + slice.localT * 2.2;
        const beamAngle = timeSec * 2.7;
        const diff = Math.abs(Math.sin(ang - beamAngle));
        const jumpOver = diff < 0.28 && !imminentElim ? Math.cos((diff / 0.28) * (Math.PI * 0.5)) * 68 : 0;
        c.x = cx + Math.cos(ang) * orbit;
        c.y = cy + Math.sin(ang) * orbit * 0.65 - jumpOver;
        c.flyDirX = Math.cos(ang);
        c.flyDirY = -0.9;
        break;
      }
      case 'final_duel': {
        const floorY = this.arenaH * (this.config.format === '9:16' ? 0.64 : 0.76);
        const side = c.placement === 1 ? -1 : 1;
        const duelT = slice.localT;
        let dist = this.arenaW * 0.24;
        let leapY = 0;
        if (duelT < 0.2) {
          dist = lerp(this.arenaW * 0.28, this.arenaW * 0.22, evaluateEasing('easeInOutCubic', duelT / 0.2));
        } else if (duelT < 0.45) {
          const u = (duelT - 0.2) / 0.25;
          dist = lerp(this.arenaW * 0.22, 68, Math.sin(u * Math.PI));
          leapY = Math.sin(u * Math.PI) * 72;
        } else if (duelT < 0.6) {
          dist = this.arenaW * 0.22;
        } else if (duelT < 0.85) {
          const u = (duelT - 0.6) / 0.25;
          dist = lerp(this.arenaW * 0.22, 64, Math.sin(u * Math.PI));
          leapY = Math.sin(u * Math.PI) * 86;
        } else {
          dist = lerp(this.arenaW * 0.2, this.arenaW * 0.28, (duelT - 0.85) / 0.15);
        }
        c.x = cx + side * dist;
        c.y = floorY - baseR * 1.5 - leapY;
        c.flyDirX = side * 1.3;
        c.flyDirY = -1.1;
        expr = c.placement === 1 ? 'angry' : imminentElim ? 'panic' : 'evil';
        if (dist < 82 && this.frameIndex % 6 === 0) {
          this.juice.emitBurst('spark', cx, floorY - 120, 12, '#FEE364', 180, 440, 8);
          this.juice.addShake(0.22);
        }
        break;
      }
    }

    const r = mode === 'final_duel' ? baseR * 1.65 : baseR;
    c.rig.setExpression(expr);
    c.rig.update(dt, { x: c.x, y: c.y }, r, { lookAt: { x: cx, y: cy } });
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

    if (slice.phase === 'intro') {
      this.renderTournamentIntro(ctx, w, h, slice, timeSec);
    } else if (slice.phase === 'podium') {
      this.renderChampionPodium(ctx, w, h, slice, timeSec);
    } else {
      this.renderArenaRound(ctx, w, h, slice, timeSec);
    }

    // Smooth round transition
    if (slice.phase === 'round' && slice.localT < 0.08) {
      const tp = 1 - clamp(slice.localT / 0.08, 0, 1);
      drawSceneTransition(ctx, w, h, slice.roundIdx % 2 === 0 ? 'iris_wipe' : 'flash_cut', tp, w * 0.5, h * 0.5);
    }

    const aliveCount = this.contestants.filter((c) => c.alive).length;
    if (slice.phase === 'round') {
      this.renderLiveLeaderboardOverlay(ctx, w, h, aliveCount, slice.roundIdx);
      if (this.elimBanner) {
        this.renderEliminationCalloutBanner(ctx, w, h, timeSec, slice.round.scenery);
      }
    }

    renderHud(
      ctx,
      {
        format: this.config.format,
        width: w,
        height: h,
        hookText: this.config.hookText,
        levelBadgeText:
          slice.phase === 'podium'
            ? 'CHAMPION CROWNED!'
            : slice.phase === 'intro'
              ? this.params.tournamentTitle.toUpperCase()
              : `ROUND ${slice.round.roundNumber}/${this.params.rounds.length}: ${slice.round.title}`,
        counterLabel: 'ALIVE',
        counterValue: `${aliveCount}/${this.contestants.length}`,
        progress: {
          value: progress,
          heroColor: this.config.characters.hero.palette.bodyMid,
        },
        ctaText: slice.phase === 'podium' ? this.config.ctaText : undefined,
        showSafeZones: options?.showSafeZones,
        timeSec,
      },
      this.tokens,
    );

    ctx.restore();
  }

  private renderTournamentIntro(
    ctx: Canvas2DLike,
    w: number,
    h: number,
    slice: T8Slice,
    timeSec: number,
  ): void {
    drawVerticalGradientBg(ctx, w, h, '#141B36', '#090D1A');
    drawRadialSunburst(ctx, w * 0.5, h * 0.52, Math.hypot(w, h) * 0.65, '#11182E', '#1B274C', timeSec * 0.25, 18);

    const radiusScale = this.contestants.length > 20 ? 0.78 : 1.0;
    const r = (this.config.format === '9:16' ? 30 : 34) * radiusScale;
    const revealCount = Math.max(1, Math.ceil(slice.localT * this.contestants.length * 1.4));

    for (let i = 0; i < Math.min(revealCount, this.contestants.length); i += 1) {
      const c = this.contestants[i]!;
      c.rig.render(ctx, { x: c.x, y: c.y, radius: r });
      drawOutlinedText(ctx, c.name.toUpperCase(), c.x, c.y + r + 18, {
        font: buildCanvasFont('hud', 15, 800),
        fillStyle: c.isHero ? '#4AE8C6' : c.isVillain ? '#FF3B5C' : '#F8FAFC',
        strokeStyle: '#0B0C10',
        lineWidth: 3.5,
      });
    }

    drawOutlinedText(ctx, `${this.contestants.length} CONTESTANTS — ONLY 1 WINS!`, w * 0.5, h * (this.config.format === '9:16' ? 0.28 : 0.24), {
      font: buildCanvasFont('display', fitTextSize(ctx, `${this.contestants.length} CONTESTANTS — ONLY 1 WINS!`, w * 0.76, DISPLAY_FONT_FAMILY, 46, 20, 800), 800),
      fillStyle: '#FEE364',
      strokeStyle: '#0B0C10',
      lineWidth: 7,
    });
    this.juice.renderPopups(ctx);
  }

  private renderArenaRound(
    ctx: Canvas2DLike,
    w: number,
    h: number,
    slice: T8Slice,
    timeSec: number,
  ): void {
    const floorRatio = this.config.format === '9:16' ? 0.64 : 0.76;
    const bleedPx = computeCameraBleedPx(this.camera, w, h);
    const roundSeed = hashSeed(this.seed, slice.roundIdx);

    ctx.save();
    this.camera.applyTransform(ctx, w, h, this.juice.getShakeOffset());

    const floorY = drawSceneryBackground(ctx, w, h, slice.round.scenery, {
      timeSec,
      cameraX: this.camera.x,
      cameraY: this.camera.y,
      bleedPx,
      variant: slice.round.variant,
      floorYRatio: floorRatio,
      roomLabel: `ROUND ${slice.round.roundNumber}`,
      seed: roundSeed,
    });

    const cx = w * 0.5;
    const cy = h * (this.config.format === '9:16' ? 0.52 : 0.56);
    const mode = slice.round.arenaMode;
    const isIndustrial = isIndustrialScenery(slice.round.scenery);

    // Draw mode-specific interactive arena floor/hazards
    if (mode === 'shrinking_ring') {
      const maxRing = Math.min(w, h) * (this.config.format === '9:16' ? 0.34 : 0.33);
      const ringR = lerp(maxRing, maxRing * 0.44, slice.localT);
      // Danger outer red zone
      ctx.save();
      ctx.fillStyle = hexToRgba('#EF4444', 0.2);
      ctx.beginPath();
      ctx.ellipse(cx, cy, maxRing * 1.12, maxRing * 0.82, 0, 0, Math.PI * 2);
      ctx.fill();
      // Safe glowing neon ring platform
      const safeGrad = ctx.createRadialGradient(cx, cy, 20, cx, cy, ringR);
      safeGrad.addColorStop(0, '#1E293B');
      safeGrad.addColorStop(1, '#0F172A');
      ctx.fillStyle = safeGrad;
      ctx.strokeStyle = '#00E5FF';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.ellipse(cx, cy, ringR, ringR * 0.74, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (mode === 'glass_bridge') {
      const cols = 6;
      const startX = w * 0.14;
      const totalW = w * 0.72;
      const tileW = totalW / cols - 12;
      for (const laneOffset of [-72, 72] as const) {
        for (let k = 0; k < cols; k += 1) {
          const tx = startX + k * (totalW / cols);
          const ty = cy + laneOffset - 22;
          const cracked = ((k + (laneOffset > 0 ? 1 : 0)) % 3 === 0) && slice.localT > (k / cols) * 0.8;
          ctx.fillStyle = cracked ? hexToRgba('#EF4444', 0.35) : hexToRgba('#38BDF8', 0.32);
          ctx.strokeStyle = cracked ? '#FCA5A5' : '#E0F2FE';
          ctx.lineWidth = 4;
          drawRoundedRect(ctx, tx, ty, tileW, 48, 8);
          ctx.fill();
          ctx.stroke();
        }
      }
    } else if (mode === 'meteor_rain') {
      if (isIndustrial) {
        drawHazardStripe(ctx, 0, floorY, w, 16, 20);
      } else {
        ctx.fillStyle = hexToRgba('#0B0C10', 0.25);
        ctx.fillRect(-bleedPx, floorY, w + bleedPx * 2, 6);
      }
      // Falling flaming meteors
      for (let m = 0; m < 4; m += 1) {
        const cycle = (timeSec * 1.15 + m * 0.27) % 1;
        const mx = w * (0.2 + m * 0.2 + Math.sin(m * 3.1) * 0.04);
        const my = lerp(h * 0.12, floorY - 30, cycle * cycle);
        // Ground target ring
        ctx.strokeStyle = hexToRgba('#EF4444', 0.8);
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(mx, floorY, 46 * cycle, 12 * cycle, 0, 0, Math.PI * 2);
        ctx.stroke();
        drawProp(ctx, 'mini_sun', { x: mx, y: my, size: 78, timeSec: timeSec + m });
      }
    } else if (mode === 'floor_is_lava') {
      const lavaY = floorY - 30 - slice.localT * 42;
      const lavaGrad = ctx.createLinearGradient(0, lavaY, 0, h);
      lavaGrad.addColorStop(0, '#FF7B00');
      lavaGrad.addColorStop(0.4, '#DC2626');
      lavaGrad.addColorStop(1, '#7F1D1D');
      ctx.fillStyle = lavaGrad;
      ctx.fillRect(-bleedPx, lavaY, w + bleedPx * 2, h - lavaY + bleedPx);
      // Bubbling magma crests
      ctx.fillStyle = '#FEE364';
      for (let b = 0; b < 9; b += 1) {
        const bx = w * (0.08 + b * 0.105);
        const br = 10 + 8 * Math.abs(Math.sin(timeSec * 5 + b * 1.7));
        ctx.beginPath();
        ctx.arc(bx, lavaY + 8, br, 0, Math.PI * 2);
        ctx.fill();
      }
      // 4 Floating Steel Safe Platforms
      for (let p = 0; p < 4; p += 1) {
        const px = w * (0.2 + (p / 3) * 0.6);
        const py = cy + Math.sin(timeSec * 2.5 + p * 1.4) * 28;
        drawRoundedRect(ctx, px - 88, py - 16, 176, 32, 10);
        ctx.fillStyle = '#475569';
        ctx.fill();
        ctx.strokeStyle = '#0B0C10';
        ctx.lineWidth = 5;
        ctx.stroke();
        if (isIndustrial) {
          drawHazardStripe(ctx, px - 82, py - 12, 164, 10, 14);
        } else {
          ctx.fillStyle = '#94A3B8';
          ctx.fillRect(px - 80, py - 11, 160, 6);
        }
      }
    } else if (mode === 'laser_sweep') {
      // Rotating twin laser sweeper turret in center
      const beamAngle = timeSec * 2.7;
      const beamLen = Math.min(w, h) * 0.44;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(beamAngle);
      ctx.shadowColor = '#FF004C';
      ctx.shadowBlur = 24;
      ctx.strokeStyle = '#FF004C';
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(-beamLen, 0);
      ctx.lineTo(beamLen, 0);
      ctx.stroke();
      ctx.strokeStyle = '#FFF0F5';
      ctx.lineWidth = 6;
      ctx.stroke();
      // Center hub
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#0B0C10';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (mode === 'final_duel') {
      if (isIndustrial) {
        drawHazardStripe(ctx, 0, floorY, w, 18, 22);
      } else {
        ctx.fillStyle = hexToRgba('#00E5FF', 0.25);
        ctx.fillRect(-bleedPx, floorY - 3, w + bleedPx * 2, 6);
      }
      // Dramatic VS lightning divider aura
      ctx.save();
      const auraGrad = ctx.createRadialGradient(cx, cy, 20, cx, cy, 280);
      auraGrad.addColorStop(0, hexToRgba('#FEE364', 0.32));
      auraGrad.addColorStop(1, hexToRgba('#FEE364', 0));
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, 280, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Render all active + flying-out contestants sorted by Y for depth
    const radiusScale = this.contestants.length > 20 ? 0.8 : 1.0;
    const baseR = (this.config.format === '9:16' ? 30 : 34) * radiusScale;
    const drawRadius = mode === 'final_duel' ? baseR * 1.65 : baseR;
    const visible = this.contestants
      .filter((c) => c.alive || c.flyOutProgress < 1)
      .sort((a, b) => a.y - b.y);

    for (const c of visible) {
      if (mode === 'meteor_rain' || mode === 'final_duel') {
        drawContactShadow(ctx, c.x, floorY, drawRadius, Math.max(0, floorY - (c.y + drawRadius)));
      }
      c.rig.renderTrail(ctx);
      c.rig.render(ctx, {
        x: c.x,
        y: c.y,
        radius: drawRadius,
        rotation: c.alive ? 0 : c.flyOutProgress * Math.PI * 4,
      });
      if (c.alive && (c.isHero || c.isVillain || visible.length <= 10)) {
        drawOutlinedText(ctx, c.name.toUpperCase(), c.x, c.y - drawRadius - 18, {
          font: buildCanvasFont('hud', mode === 'final_duel' ? 24 : 16, 800),
          fillStyle: c.isHero ? '#4AE8C6' : c.isVillain ? '#FF3B5C' : '#FFFFFF',
          strokeStyle: '#0B0C10',
          lineWidth: 4,
        });
        // Crisp Power Tier Evolution badge (LVL 1 -> MAX) for top surviving contestants
        this.renderPowerTierBadge(ctx, c.x, c.y + drawRadius + 16, this.getContestantTierLabel(c, slice), mode === 'final_duel');
      }
    }

    this.juice.renderParticles(ctx);
    this.juice.renderPopups(ctx);

    drawSceneryForeground(ctx, w, h, slice.round.scenery, {
      timeSec,
      cameraX: this.camera.x,
      cameraY: this.camera.y,
      bleedPx,
      variant: slice.round.variant,
      floorYRatio: floorRatio,
      seed: roundSeed,
    });
    ctx.restore();
  }

  private getContestantTierLabel(c: ContestantRuntime, slice: T8Slice): { label: string; bg: string; border: string } {
    const totalRounds = Math.max(1, this.params.rounds.length);
    const roundLvl = slice.phase === 'podium' ? totalRounds + 1 : slice.roundIdx + 1;
    const bonus = c.isHero || c.isVillain || c.powerStat >= 85 ? 1 : 0;
    const tier = roundLvl + bonus;
    const isMax = slice.phase === 'podium' ? c.placement === 1 : slice.round.arenaMode === 'final_duel' && c.placement === 1;
    if (isMax || tier >= totalRounds + 1) {
      return { label: 'MAX', bg: '#F59E0B', border: '#FEF08A' };
    }
    const palette: Array<[string, string]> = [
      ['#0284C7', '#7DD3FC'],
      ['#16A34A', '#86EFAC'],
      ['#9333EA', '#D8B4FE'],
      ['#E11D48', '#FDA4AF'],
      ['#EA580C', '#FDBA74'],
    ];
    const pair = palette[Math.min(palette.length - 1, Math.max(0, tier - 1))]!;
    return { label: `LVL ${tier}`, bg: pair[0], border: pair[1] };
  }

  private renderPowerTierBadge(
    ctx: Canvas2DLike,
    cx: number,
    cy: number,
    tier: { label: string; bg: string; border: string },
    large = false,
  ): void {
    const bw = large ? 74 : 56;
    const bh = large ? 28 : 22;
    ctx.save();
    drawRoundedRect(ctx, cx - bw * 0.5, cy - bh * 0.5, bw, bh, 8);
    ctx.fillStyle = tier.bg;
    ctx.fill();
    ctx.strokeStyle = tier.border;
    ctx.lineWidth = large ? 3 : 2.2;
    ctx.stroke();
    drawOutlinedText(ctx, tier.label, cx, cy + 0.5, {
      font: buildCanvasFont('hud', large ? 16 : 12, 800),
      fillStyle: '#FFFFFF',
      strokeStyle: '#0B0C10',
      lineWidth: 3,
    });
    ctx.restore();
  }

  private renderEliminationCalloutBanner(
    ctx: Canvas2DLike,
    w: number,
    h: number,
    timeSec: number,
    scenery: SceneryTheme,
  ): void {
    if (!this.elimBanner) return;
    const zones = getSafeZonesForFormat(this.config.format, this.tokens);
    const box = rectToPixels(zones.livesBar, w, h);
    const elapsed = this.elimBanner.maxTimer - this.elimBanner.timer;
    const enterScale = evaluateEasing('easeOutBack', clamp(elapsed / 0.22, 0, 1));
    const exitAlpha = this.elimBanner.timer < 0.35 ? clamp(this.elimBanner.timer / 0.35, 0, 1) : 1;
    const flash = Math.sin(timeSec * 24) > 0;
    const scrollShift = Math.sin(timeSec * 10) * 6;

    ctx.save();
    ctx.globalAlpha = exitAlpha;
    ctx.translate(box.x + box.w * 0.5 + scrollShift, box.y + box.h * 0.5);
    ctx.scale(enterScale, enterScale);

    const bw = Math.min(box.w, 660);
    const bh = Math.max(46, box.h * 0.88);
    drawRoundedRect(ctx, -bw / 2, -bh / 2, bw, bh, 14);
    ctx.fillStyle = flash ? '#7F1D1D' : '#1E0A16';
    ctx.fill();
    ctx.strokeStyle = flash ? '#FEE364' : this.elimBanner.accent;
    ctx.lineWidth = 4.5;
    ctx.stroke();

    // Left & right hazard trim accents on industrial biomes; sleek solid warning bevels elsewhere
    if (isIndustrialScenery(scenery)) {
      drawHazardStripe(ctx, -bw / 2 + 8, -bh / 2 + 8, 18, bh - 16, 10);
      drawHazardStripe(ctx, bw / 2 - 26, -bh / 2 + 8, 18, bh - 16, 10);
    } else {
      ctx.fillStyle = flash ? '#F59E0B' : '#EF4444';
      drawRoundedRect(ctx, -bw / 2 + 10, -bh / 2 + 9, 10, bh - 18, 5);
      ctx.fill();
      drawRoundedRect(ctx, bw / 2 - 20, -bh / 2 + 9, 10, bh - 18, 5);
      ctx.fill();
    }

    const textSize = fitTextSize(ctx, this.elimBanner.text, bw - 82, DISPLAY_FONT_FAMILY, 30, 15, 800);
    drawOutlinedText(ctx, this.elimBanner.text, 0, 1, {
      font: buildCanvasFont('display', textSize, 800),
      fillStyle: flash ? '#FEE364' : '#FFFFFF',
      strokeStyle: '#0B0C10',
      lineWidth: 5.5,
      maxWidth: bw - 74,
    });
    ctx.restore();
  }

  private renderLiveLeaderboardOverlay(
    ctx: Canvas2DLike,
    w: number,
    h: number,
    aliveCount: number,
    roundIdx: number,
  ): void {
    const isVert = this.config.format === '9:16';
    const panelW = isVert ? 270 : 286;
    const panelH = isVert ? 156 : 210;
    const px = isVert ? w * 0.06 : w - panelW - 110;
    const py = isVert ? h * 0.30 : h * 0.16;

    ctx.save();
    drawRoundedRect(ctx, px, py, panelW, panelH, 16);
    ctx.fillStyle = hexToRgba('#0F172A', 0.82);
    ctx.fill();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    const topTierStr = roundIdx >= this.params.rounds.length - 1 ? 'MAX' : `LVL ${roundIdx + 2}`;
    drawOutlinedText(ctx, `ROSTER (${aliveCount} LEFT · ${topTierStr})`, px + panelW * 0.5, py + 22, {
      font: buildCanvasFont('hud', 14, 800),
      fillStyle: '#FEE364',
      strokeStyle: '#0B0C10',
      lineWidth: 3.5,
      maxWidth: panelW - 20,
    });

    // Mini avatar status dots grid
    const cols = 8;
    const dotAreaW = panelW - 28;
    const dotStepX = dotAreaW / cols;
    const startY = py + 48;
    for (let i = 0; i < this.contestants.length; i += 1) {
      const c = this.contestants[i]!;
      const col = i % cols;
      const row = Math.floor(i / cols);
      const dx = px + 14 + (col + 0.5) * dotStepX;
      const dy = startY + row * 24;
      if (dy > py + panelH - 64) break;
      ctx.fillStyle = c.alive ? c.config.palette.bodyMid : '#334155';
      ctx.strokeStyle = c.alive ? '#FFFFFF' : '#EF4444';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(dx, dy, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (!c.alive) {
        ctx.strokeStyle = '#EF4444';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(dx - 5, dy - 5);
        ctx.lineTo(dx + 5, dy + 5);
        ctx.moveTo(dx + 5, dy - 5);
        ctx.lineTo(dx - 5, dy + 5);
        ctx.stroke();
      }
    }

    // Recent elimination ticker
    for (let f = 0; f < Math.min(2, this.recentElimFeed.length); f += 1) {
      drawOutlinedText(ctx, this.recentElimFeed[f]!, px + 16, py + panelH - 42 + f * 22, {
        font: buildCanvasFont('hud', 14, 800),
        fillStyle: '#FCA5A5',
        strokeStyle: '#0B0C10',
        lineWidth: 3,
        align: 'left',
        maxWidth: panelW - 28,
      });
    }

    ctx.restore();
  }

  private renderChampionPodium(
    ctx: Canvas2DLike,
    w: number,
    h: number,
    slice: T8Slice,
    timeSec: number,
  ): void {
    const floorRatio = this.config.format === '9:16' ? 0.65 : 0.78;
    const bleedPx = computeCameraBleedPx(this.camera, w, h);
    const podSeed = hashSeed(this.seed, 'podium');

    ctx.save();
    this.camera.applyTransform(ctx, w, h, this.juice.getShakeOffset());

    const floorY = drawSceneryBackground(ctx, w, h, 'treasure_vault', {
      timeSec,
      cameraX: this.camera.x,
      cameraY: this.camera.y,
      bleedPx,
      floorYRatio: floorRatio,
      roomLabel: 'CHAMPION PODIUM',
      seed: podSeed,
    });

    drawRadialSunburst(ctx, w * 0.5, floorY - 220, Math.max(w, h) * 0.7, hexToRgba('#451A03', 0.45), hexToRgba('#F59E0B', 0.22), timeSec * 0.35, 16);

    const rise = evaluateEasing('easeOutBack', clamp(slice.localT * 2.2, 0, 1));
    const stepW = this.config.format === '9:16' ? 190 : 250;
    const heights = [145, 225, 115]; // 2nd, 1st, 3rd
    const colors = ['#CBD5E1', '#FFD166', '#D97706'];
    const labels = ['2ND', '1ST', '3RD'];
    const offsets = [-stepW, 0, stepW];

    const first = this.contestants.find((c) => c.placement === 1) ?? this.contestants[0]!;
    const second = this.contestants.find((c) => c.placement === 2) ?? this.contestants[1] ?? first;
    const third = this.contestants.find((c) => c.placement === 3) ?? this.contestants[2] ?? second;
    const trio = [second, first, third];

    for (let i = 0; i < 3; i += 1) {
      const ph = heights[i]! * rise;
      const px = w * 0.5 + offsets[i]! - stepW * 0.46;
      const py = floorY - ph;
      drawRoundedRect(ctx, px, py, stepW * 0.92, ph, 14);
      ctx.fillStyle = colors[i]!;
      ctx.fill();
      ctx.strokeStyle = '#0B0C10';
      ctx.lineWidth = 6;
      ctx.stroke();

      drawOutlinedText(ctx, labels[i]!, w * 0.5 + offsets[i]!, py + ph * 0.5, {
        font: buildCanvasFont('display', 42, 800),
        fillStyle: '#FFFFFF',
        strokeStyle: '#0B0C10',
        lineWidth: 7,
      });

      const c = trio[i]!;
      const r = i === 1 ? 66 : 48;
      const cx = w * 0.5 + offsets[i]!;
      const cy = py - r - 6;
      c.rig.render(ctx, {
        x: cx,
        y: cy,
        radius: r,
        overrideExpression: i === 1 ? 'happy' : i === 0 ? 'crying' : 'surprised',
      });

      if (i === 1) {
        drawEmoteBubble(ctx, 'heart', cx + r * 1.15, cy - r * 1.1, 60, timeSec);
        drawProp(ctx, 'star_donut', { x: cx - r * 1.35, y: cy - r * 0.7, size: 78, timeSec });
      }
      drawOutlinedText(ctx, c.name.toUpperCase(), cx, py - r * 2.25, {
        font: buildCanvasFont('hud', fitTextSize(ctx, c.name.toUpperCase(), stepW * 0.9, HUD_FONT_FAMILY, 24, 14, 800), 800),
        fillStyle: i === 1 ? '#FEE364' : '#F8FAFC',
        strokeStyle: '#0B0C10',
        lineWidth: 5,
      });
      this.renderPowerTierBadge(ctx, cx, py + 26, this.getContestantTierLabel(c, slice), i === 1);
    }

    drawWeatherOverlay(ctx, w, h, 'confetti', timeSec, this.seed);
    this.juice.renderParticles(ctx);
    this.juice.renderPopups(ctx);

    drawSceneryForeground(ctx, w, h, 'treasure_vault', {
      timeSec,
      cameraX: this.camera.x,
      cameraY: this.camera.y,
      bleedPx,
      floorYRatio: floorRatio,
      seed: podSeed,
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
      { timeSec: 0, frameIndex: 0, title: `Tournament Roster (${this.contestants.length} Balls)` },
    ];
    for (let i = 0; i < this.params.rounds.length; i += 1) {
      const r = this.params.rounds[i]!;
      const t = this.roundStarts[i]!;
      chapters.push({
        timeSec: t,
        frameIndex: Math.round(t * this.config.fps),
        title: `Round ${r.roundNumber}: ${r.title}`,
      });
    }
    const podiumStart = Math.max(0, this.config.durationSec - this.podiumDur);
    chapters.push({
      timeSec: podiumStart,
      frameIndex: Math.round(podiumStart * this.config.fps),
      title: `Champion Podium: ${this.params.trophyCaption}`,
    });
    return buildEpisodeMetadata(this.config, chapters);
  }
}
