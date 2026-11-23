import { AudioEventLedger } from '../AudioEngine';
import {
  DirectorCamera,
  drawRadialSunburst,
  renderHud,
} from '../CameraAndHUD';
import { CharacterRig } from '../CharacterRig';
import type { BeatStageAction, StoryBeatSpec } from '../data/seedpitBlueprints';
import { DEFAULT_DESIGN_TOKENS } from '../designTokens';
import { buildCanvasFont, DISPLAY_FONT_FAMILY } from '../fonts';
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
  AudioEvent,
  BgmMood,
  Canvas2DLike,
  ChapterMarker,
  DesignTokens,
  EmoteIcon,
  EpisodeConfig,
  EpisodeMetadata,
  ExpressionState,
  PropId,
  RenderOptions,
  SceneryTheme,
  SceneryVariant,
  SceneTransitionKind,
  SeededRandom,
  SfxId,
  SimulationEngine,
  T9StoryAct,
  T9StoryBeat,
  Vec2,
  VoiceId,
  WeatherType,
} from '../types';
import { FORMAT_DIMENSIONS } from '../types';
import {
  clamp,
  drawOutlinedText,
  drawRoundedRect,
  fitTextSize,
  hexToRgba,
  lerp,
  wrapText,
} from '../utils/draw';
import { buildEpisodeMetadata } from '../validation';
import { drawEmoteBubble, drawProp } from '../VectorProps';
import {
  computeCameraBleedPx,
  mapT9ActionToBeatStageAction,
  solveBeatActionPose,
} from './beatChoreography';

type T9Action = T9StoryBeat['action'];

interface NormalizedBeat {
  offsetRatio: number;
  caption: string;
  action: T9Action;
  stageAction?: BeatStageAction;
  beatSpec?: StoryBeatSpec;
  props?: Array<{ propId: PropId; pos: Vec2; role?: string }>;
  heroPos: Vec2;
  villainPos: Vec2;
  memePos?: Vec2;
  heroExpression: ExpressionState;
  villainExpression: ExpressionState;
  heroEmote: EmoteIcon | null;
  villainEmote: EmoteIcon | null;
  prop?: PropId;
  sfx?: SfxId;
  voice?: VoiceId;
  cameraZoom: number;
  screenShake: number;
}

interface NormalizedAct {
  actNumber: number;
  title: string;
  locationLabel: string;
  scenery: SceneryTheme;
  variant?: SceneryVariant;
  weather: WeatherType;
  transitionIn: SceneTransitionKind;
  weight: number;
  bgmMood: BgmMood;
  narrationSubtitle: string;
  beats: NormalizedBeat[];
}

interface NormalizedT9 {
  movieTitle: string;
  logline: string;
  showCinematicBars: boolean;
  acts: NormalizedAct[];
  endingCardText: string;
  particleDensity: number;
}

interface T9Slice {
  phase: 'opening' | 'act' | 'ending';
  actIdx: number;
  actLocalT: number;
  actDurSec: number;
  act: NormalizedAct;
  beatIdx: number;
  beatLocalT: number;
  beat: NormalizedBeat;
  prevBeat: NormalizedBeat;
}

const VALID_ACTIONS: readonly T9Action[] = [
  'travel',
  'sneak',
  'chase',
  'trap_dodge',
  'disguise',
  'argument',
  'teamwork',
  'climax_clash',
  'celebrate',
];

const VALID_TRANSITIONS: readonly SceneTransitionKind[] = [
  'none',
  'iris_wipe',
  'slide_pan',
  'flash_cut',
  'curtain_drop',
];

const VALID_WEATHERS: readonly WeatherType[] = [
  'clear',
  'rain',
  'storm',
  'snow',
  'confetti',
  'night_stars',
];

function isSceneryTheme(val: unknown): val is SceneryTheme {
  return typeof val === 'string' && (SCENERY_THEMES as readonly string[]).includes(val);
}

function isSceneryVariant(val: unknown): val is SceneryVariant {
  return typeof val === 'string' && (SCENERY_VARIANTS as readonly string[]).includes(val);
}

function isAction(val: unknown): val is T9Action {
  return typeof val === 'string' && (VALID_ACTIONS as readonly string[]).includes(val);
}

function isTransition(val: unknown): val is SceneTransitionKind {
  return typeof val === 'string' && (VALID_TRANSITIONS as readonly string[]).includes(val);
}

function isWeather(val: unknown): val is WeatherType {
  return typeof val === 'string' && (VALID_WEATHERS as readonly string[]).includes(val);
}

function defaultActsForStory(heroName: string, villainName: string): T9StoryAct[] {
  return [
    {
      actNumber: 1,
      title: 'The Missing Star-Donut',
      locationLabel: 'SUNNY VILLAGE',
      scenery: 'sunny_village',
      weather: 'clear',
      transitionIn: 'iris_wipe',
      durationSec: 30,
      bgmMood: 'playful',
      narrationSubtitle: `${heroName} discovers ${villainName} stole the Golden Star-Donut at sunrise!`,
      beats: [
        {
          offsetRatio: 0.0,
          caption: `${heroName} enjoys a peaceful morning walk`,
          action: 'travel',
          heroPos: { x: 0.28, y: 0.72 },
          villainPos: { x: 0.78, y: 0.72 },
          heroExpression: 'happy',
          villainExpression: 'evil',
          heroEmote: 'star_donut',
          villainEmote: 'idea',
          prop: 'star_donut',
          sfx: 'pop',
        },
        {
          offsetRatio: 0.5,
          caption: `${villainName} snatches the donut and dashes away!`,
          action: 'chase',
          heroPos: { x: 0.44, y: 0.72 },
          villainPos: { x: 0.84, y: 0.72 },
          heroExpression: 'surprised',
          villainExpression: 'smug',
          heroEmote: 'exclamation',
          villainEmote: 'money',
          prop: 'star_donut',
          sfx: 'whoosh',
          voice: 'panic_gasp',
        },
      ],
    },
    {
      actNumber: 2,
      title: 'Harbor Stealth Chase',
      locationLabel: 'OCEAN HARBOR',
      scenery: 'ocean_harbor',
      weather: 'rain',
      transitionIn: 'slide_pan',
      durationSec: 30,
      bgmMood: 'scheming',
      narrationSubtitle: `Under pouring rain at the harbor, ${heroName} disguises inside a crate to slip past!`,
      beats: [
        {
          offsetRatio: 0.0,
          caption: `${heroName} sneaks behind cargo crates`,
          action: 'disguise',
          heroPos: { x: 0.32, y: 0.72 },
          villainPos: { x: 0.68, y: 0.72 },
          heroExpression: 'smug',
          villainExpression: 'surprised',
          heroEmote: 'sweat',
          villainEmote: 'question',
          prop: 'wooden_crate',
          sfx: 'pop',
        },
        {
          offsetRatio: 0.55,
          caption: `Brik joins the team to clear the harbor traps!`,
          action: 'teamwork',
          heroPos: { x: 0.42, y: 0.72 },
          villainPos: { x: 0.82, y: 0.72 },
          memePos: { x: 0.25, y: 0.72 },
          heroExpression: 'happy',
          villainExpression: 'angry',
          heroEmote: 'idea',
          villainEmote: 'anger',
          prop: 'padlock',
          sfx: 'metal_clang',
        },
      ],
    },
    {
      actNumber: 3,
      title: 'Volcano Trap Showdown',
      locationLabel: 'MOLTEN VOLCANO',
      scenery: 'volcano_lava',
      weather: 'storm',
      transitionIn: 'flash_cut',
      durationSec: 30,
      bgmMood: 'intense',
      narrationSubtitle: `At the volcano summit, ${heroName} and ${villainName} clash in an epic energy beam battle!`,
      beats: [
        {
          offsetRatio: 0.0,
          caption: `${heroName} leaps through fiery traps!`,
          action: 'trap_dodge',
          heroPos: { x: 0.34, y: 0.72 },
          villainPos: { x: 0.72, y: 0.72 },
          heroExpression: 'surprised',
          villainExpression: 'evil',
          heroEmote: 'exclamation',
          villainEmote: 'anger',
          prop: 'bomb',
          sfx: 'boing',
        },
        {
          offsetRatio: 0.45,
          caption: `FINAL CLASH FOR THE STAR-DONUT!`,
          action: 'climax_clash',
          heroPos: { x: 0.36, y: 0.72 },
          villainPos: { x: 0.66, y: 0.72 },
          heroExpression: 'angry',
          villainExpression: 'panic',
          heroEmote: 'exclamation',
          villainEmote: 'sweat',
          prop: 'mini_sun',
          sfx: 'explosion',
          cameraZoom: 1.14,
          screenShake: 0.45,
        },
      ],
    },
    {
      actNumber: 4,
      title: 'Cosmic Victory Celebration',
      locationLabel: 'STARLIGHT VILLAGE',
      scenery: 'night_yard',
      weather: 'confetti',
      transitionIn: 'curtain_drop',
      durationSec: 30,
      bgmMood: 'karma',
      narrationSubtitle: `${heroName} reclaims the Star-Donut and shares a slice under the starry sky!`,
      beats: [
        {
          offsetRatio: 0.0,
          caption: `${heroName} celebrates with friends!`,
          action: 'celebrate',
          heroPos: { x: 0.42, y: 0.72 },
          villainPos: { x: 0.76, y: 0.72 },
          memePos: { x: 0.24, y: 0.72 },
          heroExpression: 'happy',
          villainExpression: 'crying',
          heroEmote: 'heart',
          villainEmote: 'broken_heart',
          prop: 'birthday_cake',
          sfx: 'victory_jingle',
          voice: 'happy_chirp',
        },
      ],
    },
  ];
}

function normalizeVec2(v: unknown, fallback: Vec2): Vec2 {
  if (typeof v === 'object' && v !== null) {
    const rec = v as Record<string, unknown>;
    if (typeof rec.x === 'number' && typeof rec.y === 'number') {
      return { x: clamp(rec.x, 0.08, 0.92), y: clamp(rec.y, 0.25, 0.86) };
    }
  }
  return fallback;
}

function normalizeT9Params(config: EpisodeConfig): NormalizedT9 {
  const p = config.params as Record<string, unknown>;
  const movieTitle =
    typeof p.movieTitle === 'string' && p.movieTitle.trim().length > 0
      ? p.movieTitle.trim()
      : config.title;
  const logline =
    typeof p.logline === 'string' && p.logline.trim().length > 0
      ? p.logline.trim()
      : `${config.characters.hero.name} embarks on an unforgettable cartoon adventure!`;
  const showCinematicBars = typeof p.showCinematicBars === 'boolean' ? p.showCinematicBars : true;
  const endingCardText =
    typeof p.endingCardText === 'string' && p.endingCardText.trim().length > 0
      ? p.endingCardText.trim()
      : 'THE END — WHAT STORY SHOULD WE MAKE NEXT?';

  const rawActs = Array.isArray(p.acts) && p.acts.length > 0
    ? (p.acts as Array<Record<string, unknown>>)
    : (defaultActsForStory(config.characters.hero.name, config.characters.villain.name) as unknown as Array<Record<string, unknown>>);

  const acts: NormalizedAct[] = rawActs.map((a, idx) => {
    const scenery: SceneryTheme = isSceneryTheme(a.scenery)
      ? a.scenery
      : SCENERY_THEMES[idx % SCENERY_THEMES.length]!;
    const weather: WeatherType = isWeather(a.weather) ? a.weather : 'clear';
    const transitionIn: SceneTransitionKind = isTransition(a.transitionIn)
      ? a.transitionIn
      : VALID_TRANSITIONS[(idx % (VALID_TRANSITIONS.length - 1)) + 1]!;
    const narrationSubtitle =
      typeof a.narrationSubtitle === 'string' && a.narrationSubtitle.trim().length > 0
        ? a.narrationSubtitle.trim()
        : typeof a.title === 'string'
          ? a.title
          : `Act ${idx + 1}`;
    const rawBeats = Array.isArray(a.beats) ? (a.beats as Array<Record<string, unknown>>) : [];
    const beats: NormalizedBeat[] =
      rawBeats.length > 0
        ? rawBeats
            .map((b, bIdx) => ({
              offsetRatio:
                typeof b.offsetRatio === 'number' && Number.isFinite(b.offsetRatio)
                  ? clamp(b.offsetRatio, 0, 0.99)
                  : bIdx / Math.max(1, rawBeats.length),
              caption:
                typeof b.caption === 'string' ? b.caption.trim() : '',
              action: isAction(b.action) ? b.action : VALID_ACTIONS[bIdx % VALID_ACTIONS.length]!,
              stageAction: typeof b.stageAction === 'string' ? (b.stageAction as BeatStageAction) : undefined,
              beatSpec: (typeof b.beatSpec === 'object' && b.beatSpec !== null ? b.beatSpec : undefined) as StoryBeatSpec | undefined,
              props: Array.isArray(b.props)
                ? (b.props as Array<{ propId: PropId; pos: Vec2; role?: string }>)
                : undefined,
              heroPos: normalizeVec2(b.heroPos, { x: 0.32, y: 0.72 }),
              villainPos: normalizeVec2(b.villainPos, { x: 0.72, y: 0.72 }),
              memePos: b.memePos ? normalizeVec2(b.memePos, { x: 0.2, y: 0.72 }) : undefined,
              heroExpression: (typeof b.heroExpression === 'string' ? b.heroExpression : 'happy') as ExpressionState,
              villainExpression: (typeof b.villainExpression === 'string' ? b.villainExpression : 'evil') as ExpressionState,
              heroEmote: (typeof b.heroEmote === 'string' ? b.heroEmote : null) as EmoteIcon | null,
              villainEmote: (typeof b.villainEmote === 'string' ? b.villainEmote : null) as EmoteIcon | null,
              prop: typeof b.prop === 'string' ? (b.prop as PropId) : undefined,
              sfx: typeof b.sfx === 'string' ? (b.sfx as SfxId) : undefined,
              voice: typeof b.voice === 'string' ? (b.voice as VoiceId) : undefined,
              cameraZoom:
                typeof b.cameraZoom === 'number' && Number.isFinite(b.cameraZoom)
                  ? clamp(b.cameraZoom, 0.85, 1.45)
                  : 1.0,
              screenShake:
                typeof b.screenShake === 'number' && Number.isFinite(b.screenShake)
                  ? clamp(b.screenShake, 0, 1)
                  : 0,
            }))
            .sort((x, y) => x.offsetRatio - y.offsetRatio)
        : [
            {
              offsetRatio: 0,
              caption: narrationSubtitle,
              action: VALID_ACTIONS[idx % VALID_ACTIONS.length]!,
              heroPos: { x: 0.34, y: 0.72 },
              villainPos: { x: 0.72, y: 0.72 },
              heroExpression: 'happy',
              villainExpression: 'evil',
              heroEmote: 'exclamation',
              villainEmote: 'anger',
              cameraZoom: 1,
              screenShake: 0,
            },
          ];

    return {
      actNumber: typeof a.actNumber === 'number' ? Math.max(1, Math.round(a.actNumber)) : idx + 1,
      title: typeof a.title === 'string' && a.title.trim().length > 0 ? a.title.trim() : `Act ${idx + 1}`,
      locationLabel:
        typeof a.locationLabel === 'string' && a.locationLabel.trim().length > 0
          ? a.locationLabel.trim()
          : scenery.replace(/_/g, ' ').toUpperCase(),
      scenery,
      variant: isSceneryVariant(a.variant) ? a.variant : undefined,
      weather,
      transitionIn,
      weight:
        typeof a.durationSec === 'number' && Number.isFinite(a.durationSec) && a.durationSec > 0
          ? a.durationSec
          : 1,
      bgmMood: (typeof a.bgmMood === 'string' ? a.bgmMood : 'playful') as BgmMood,
      narrationSubtitle,
      beats,
    };
  });

  return {
    movieTitle,
    logline,
    showCinematicBars,
    acts,
    endingCardText,
    particleDensity:
      typeof p.particleDensity === 'number'
        ? clamp(p.particleDensity, 0, 2)
        : clamp(config.simulation?.particleDensity ?? 1.0, 0, 2),
  };
}

export class T9LongStoryAdventureMovieEngine implements SimulationEngine {
  public readonly templateId = 'T9_LongStoryAdventureMovie' as const;
  private config!: EpisodeConfig;
  private tokens: DesignTokens = DEFAULT_DESIGN_TOKENS;
  private params!: NormalizedT9;
  private rng!: SeededRandom;
  private seed = 909;

  private juice!: JuiceSystem;
  private camera = new DirectorCamera();
  private audio = new AudioEventLedger();
  private heroRig!: CharacterRig;
  private villainRig!: CharacterRig;
  private memeRig?: CharacterRig;
  private hybridRig?: CharacterRig;

  private frameIndex = 0;
  private totalFrames = 180;
  private arenaW = 1920;
  private arenaH = 1080;

  private openingDur = 0;
  private endingDur = 0;
  private actStarts: number[] = [];
  private actDurations: number[] = [];

  private lastActIdx = -1;
  private lastBeatKey = '';

  private heroPos: Vec2 = { x: 500, y: 740 };
  private villainPos: Vec2 = { x: 1320, y: 740 };
  private memePos: Vec2 = { x: 320, y: 740 };
  private hybridPos: Vec2 = { x: 380, y: 660 };
  private heroRot = 0;
  private villainRot = 0;
  private propState = 0;
  private propScale = 1;
  private heroHiddenInCrate = false;
  private crouchFiredBeat = '';
  private landFiredBeat = '';
  private cameraPanX = 0;

  public init(seed: number, config: EpisodeConfig, designTokens: DesignTokens = DEFAULT_DESIGN_TOKENS): void {
    this.seed = seed;
    this.config = config;
    this.tokens = designTokens;
    this.params = normalizeT9Params(config);
    this.rng = createSeededRandom(hashSeed(seed, 't9_core'));

    this.juice = new JuiceSystem(hashSeed(seed, 't9_juice'));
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
    this.openingDur = clamp(dur * 0.06, Math.min(0.24, dur * 0.14), 5.0);
    this.endingDur = clamp(dur * 0.09, Math.min(0.28, dur * 0.16), 10.0);
    const actsTotalDur = Math.max(0.2, dur - this.openingDur - this.endingDur);
    const totalWeight = this.params.acts.reduce((acc, a) => acc + a.weight, 0) || 1;

    this.actStarts = [];
    this.actDurations = [];
    let cursor = this.openingDur;
    for (const a of this.params.acts) {
      const ad = (a.weight / totalWeight) * actsTotalDur;
      this.actStarts.push(cursor);
      this.actDurations.push(ad);
      cursor += ad;
    }

    this.lastActIdx = -1;
    this.lastBeatKey = '';
    this.cameraPanX = 0;
    this.propState = 0;
    this.propScale = 1;
    this.heroHiddenInCrate = false;
    this.crouchFiredBeat = '';
    this.landFiredBeat = '';

    this.heroRig = new CharacterRig(config.characters.hero, hashSeed(seed, 't9_hero'), designTokens);
    this.villainRig = new CharacterRig(config.characters.villain, hashSeed(seed, 't9_villain'), designTokens);
    if (config.characters.meme) {
      this.memeRig = new CharacterRig(config.characters.meme, hashSeed(seed, 't9_meme'), designTokens);
    }
    if (config.characters.hybrid) {
      this.hybridRig = new CharacterRig(config.characters.hybrid, hashSeed(seed, 't9_hybrid'), designTokens);
    }

    this.heroRig.setExpression('happy', true);
    this.villainRig.setExpression('evil', true);
    this.emitBgmMood(this.params.acts[0]!.bgmMood);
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
      gain: opts?.gain ?? 0.72,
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
      gain: 0.76,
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
    return this.config.format === '9:16' ? 0.64 : 0.76;
  }

  private getTimelineSlice(timeSec: number): T9Slice {
    const acts = this.params.acts;
    const firstAct = acts[0]!;
    if (timeSec < this.openingDur) {
      return {
        phase: 'opening',
        actIdx: 0,
        actLocalT: clamp(timeSec / Math.max(0.05, this.openingDur), 0, 1),
        actDurSec: this.openingDur,
        act: firstAct,
        beatIdx: 0,
        beatLocalT: clamp(timeSec / Math.max(0.05, this.openingDur), 0, 1),
        beat: firstAct.beats[0]!,
        prevBeat: firstAct.beats[0]!,
      };
    }

    const endStart = this.config.durationSec - this.endingDur;
    const lastAct = acts[acts.length - 1]!;
    if (timeSec >= endStart) {
      const lb = lastAct.beats[lastAct.beats.length - 1]!;
      const lt = clamp((timeSec - endStart) / Math.max(0.05, this.endingDur), 0, 1);
      return {
        phase: 'ending',
        actIdx: acts.length - 1,
        actLocalT: lt,
        actDurSec: this.endingDur,
        act: lastAct,
        beatIdx: lastAct.beats.length - 1,
        beatLocalT: lt,
        beat: lb,
        prevBeat: lb,
      };
    }

    let actIdx = acts.length - 1;
    for (let i = 0; i < acts.length; i += 1) {
      const s = this.actStarts[i]!;
      const e = s + this.actDurations[i]!;
      if (timeSec < e || i === acts.length - 1) {
        actIdx = i;
        break;
      }
    }

    const act = acts[actIdx]!;
    const actStart = this.actStarts[actIdx]!;
    const actDurSec = Math.max(0.05, this.actDurations[actIdx]!);
    const actLocalT = clamp((timeSec - actStart) / actDurSec, 0, 1);

    let beatIdx = 0;
    for (let b = 0; b < act.beats.length; b += 1) {
      if (actLocalT >= act.beats[b]!.offsetRatio) {
        beatIdx = b;
      }
    }
    const beat = act.beats[beatIdx]!;
    const prevBeat = beatIdx > 0 ? act.beats[beatIdx - 1]! : beat;
    const nextOffset = beatIdx + 1 < act.beats.length ? act.beats[beatIdx + 1]!.offsetRatio : 1.0;
    const span = Math.max(0.05, nextOffset - beat.offsetRatio);
    const beatLocalT = clamp((actLocalT - beat.offsetRatio) / span, 0, 1);

    return {
      phase: 'act',
      actIdx,
      actLocalT,
      actDurSec,
      act,
      beatIdx,
      beatLocalT,
      beat,
      prevBeat,
    };
  }

  public step(dt: number): void {
    const stepDt = dt > 0 ? dt : 1 / this.config.fps;
    const timeSec = this.frameIndex / this.config.fps;
    const slice = this.getTimelineSlice(timeSec);
    const beatKey = `${slice.phase}_${slice.actIdx}_${slice.beatIdx}`;

    if (slice.phase === 'act' && slice.actIdx !== this.lastActIdx) {
      this.lastActIdx = slice.actIdx;
      this.heroRig.clearTrail();
      this.villainRig.clearTrail();
      this.emitSfx('whoosh', { gain: 0.72 });
      this.emitNote(slice.actIdx * 2, { frameOffset: 2 });
      this.emitBgmMood(slice.act.bgmMood);
    }

    if (beatKey !== this.lastBeatKey) {
      this.lastBeatKey = beatKey;
      this.onBeatTransition(slice);
    }

    const floorY = this.arenaH * this.getFloorYRatio();
    const radius = this.config.format === '9:16' ? 54 : 62;
    this.heroRot = 0;
    this.villainRot = 0;
    this.propState = 0;
    this.propScale = 1;
    this.heroHiddenInCrate = false;

    if (slice.phase === 'opening') {
      const enterU = evaluateEasing('easeInOutCubic', slice.actLocalT);
      const startX = this.arenaW * 0.22;
      this.heroPos = { x: lerp(startX, this.arenaW * 0.34, enterU), y: floorY - radius };
      this.heroRot = (this.heroPos.x - startX) / Math.max(12, radius);
      this.villainPos = { x: lerp(this.arenaW * 0.78, this.arenaW * 0.68, enterU), y: floorY - radius * 1.12 };
      this.camera.targetX = 0;
      this.camera.targetZoom = 1.04;
    } else if (slice.phase === 'ending') {
      const endU = evaluateEasing('easeInOutCubic', clamp(slice.actLocalT * 1.4, 0, 1));
      const hFrom = this.arenaW * 0.32;
      this.heroPos = { x: lerp(hFrom, this.arenaW * 0.42, endU), y: floorY - radius };
      this.heroRot = (this.heroPos.x - hFrom) / Math.max(12, radius);
      this.villainPos = { x: this.arenaW * 0.72, y: floorY - radius * 1.12 };
      this.memePos = { x: lerp(this.arenaW * 0.16, this.arenaW * 0.24, endU), y: floorY - radius * 0.9 };
      this.camera.targetX = 0;
      this.camera.targetZoom = 1.02;
      if (this.frameIndex % Math.max(8, Math.round(this.config.fps * 0.45)) === 0) {
        this.juice.emitBurst('confetti', this.arenaW * this.rng.range(0.2, 0.8), this.arenaH * 0.26, 12, '#FFD166', 100, 320, 10);
      }
    } else {
      this.updateActChoreography(slice, floorY, radius, stepDt, beatKey);
    }

    this.hybridPos = {
      x: clamp(this.heroPos.x - 115, radius, this.arenaW - radius),
      y: slice.beat.action === 'climax_clash' ? this.heroPos.y - 82 : floorY - radius * 0.82,
    };

    this.heroRig.update(stepDt, this.heroPos, radius, { lookAt: this.villainPos });
    this.villainRig.update(stepDt, this.villainPos, radius * 1.12, { lookAt: this.heroPos });
    if (this.memeRig) {
      this.memeRig.update(stepDt, this.memePos, radius * 0.9, { lookAt: this.heroPos });
    }
    if (this.hybridRig) {
      this.hybridRig.update(stepDt, this.hybridPos, radius * 0.82, { lookAt: this.villainPos });
    }

    for (const rp of [...this.heroRig.drainParticles(), ...this.villainRig.drainParticles()]) {
      this.juice.spawnParticle(rp);
    }

    this.juice.update(stepDt);
    this.camera.update(stepDt);
    this.frameIndex += 1;
  }

  private onBeatTransition(slice: T9Slice): void {
    if (slice.phase === 'opening') {
      this.heroRig.setExpression('happy');
      this.villainRig.setExpression('evil');
      this.emitSfx('pop', { gain: 0.78 });
      return;
    }

    if (slice.phase === 'ending') {
      this.heroRig.setExpression('happy');
      this.villainRig.setExpression('crying');
      this.emitSfx('victory_jingle', { gain: 0.94 });
      this.emitVoice('happy_chirp', this.config.characters.hero.voiceProfile.basePitchHz, 4);
      this.emitBgmMood('karma');
      this.juice.emitBurst('confetti', this.arenaW * 0.5, this.arenaH * 0.34, 60, '#FFD166', 160, 500, 12);
      return;
    }

    const b = slice.beat;
    this.heroRig.setExpression(b.heroExpression);
    this.villainRig.setExpression(b.villainExpression);
    this.camera.targetZoom = b.cameraZoom;

    if (b.screenShake > 0) {
      this.juice.addShake(b.screenShake);
    }
    if (b.sfx) {
      this.emitSfx(b.sfx, { gain: 0.84 });
    } else if (b.action === 'climax_clash') {
      this.emitSfx('explosion', { gain: 0.9 });
    } else if (b.action === 'trap_dodge') {
      this.emitSfx('boing', { gain: 0.8 });
    } else if (b.action === 'celebrate') {
      this.emitSfx('victory_jingle', { gain: 0.85 });
    }

    if (b.voice) {
      const pitch =
        b.voice === 'angry_growl'
          ? this.config.characters.villain.voiceProfile.basePitchHz
          : this.config.characters.hero.voiceProfile.basePitchHz;
      this.emitVoice(b.voice, pitch, 3);
    }

    if (b.action === 'climax_clash') {
      this.camera.triggerPunchZoom(0.14);
      this.juice.addShake(Math.max(0.4, b.screenShake));
      this.juice.triggerHitStop(2);
      this.juice.emitBurst('shockwave_ring', this.arenaW * 0.5, this.arenaH * this.getFloorYRatio() - 90, 1, '#FEE364', 0, 0, 26);
    } else if (b.action === 'celebrate') {
      this.juice.emitBurst('confetti', this.arenaW * 0.5, this.arenaH * 0.36, 36, '#FFD166', 140, 440, 11);
    }
  }

  private updateActChoreography(
    slice: T9Slice,
    floorY: number,
    radius: number,
    stepDt: number,
    beatKey: string,
  ): void {
    const b = slice.beat;
    const prev = slice.prevBeat;
    const isAirborneBeat =
      b.action === 'trap_dodge' ||
      b.action === 'climax_clash' ||
      b.stageAction === 'karma_backfire' ||
      b.stageAction === 'dodge_obstacle';

    const toWorld = (v: Vec2, r: number, allowLift: boolean): Vec2 => ({
      x: v.x * this.arenaW,
      y: allowLift && v.y <= 0.62 ? Math.min(floorY - r, v.y * this.arenaH) : floorY - r,
    });

    const stageAction = b.stageAction ?? mapT9ActionToBeatStageAction(b.action);
    const heroStart = toWorld(b.beatSpec?.actors.heroStart ?? prev.heroPos, radius, false);
    const heroEnd = toWorld(b.beatSpec?.actors.heroEnd ?? b.heroPos, radius, isAirborneBeat);
    const villainStart = toWorld(b.beatSpec?.actors.villainStart ?? prev.villainPos, radius * 1.12, false);
    const villainEnd = toWorld(b.beatSpec?.actors.villainEnd ?? b.villainPos, radius * 1.12, isAirborneBeat);
    const propWorld = b.props?.[0]
      ? { x: b.props[0].pos.x * this.arenaW, y: floorY - 56 }
      : b.beatSpec?.props?.[0]
        ? { x: b.beatSpec.props[0].pos.x * this.arenaW, y: floorY - 56 }
        : { x: (heroEnd.x + villainEnd.x) * 0.5, y: floorY - 56 };

    const pose = solveBeatActionPose(stageAction, {
      beatLocalT: slice.beatLocalT,
      floorY,
      arenaW: this.arenaW,
      arenaH: this.arenaH,
      heroR: radius,
      villainR: radius * 1.12,
      heroStart,
      heroEnd,
      villainStart,
      villainEnd,
      propPos: propWorld,
      allowAirborne: true,
    });

    this.heroPos = pose.heroPos;
    this.villainPos = pose.villainPos;
    this.heroRot = pose.heroRot;
    this.villainRot = pose.villainRot;
    this.propState = pose.propState;
    this.propScale = pose.propScale;
    this.heroHiddenInCrate = pose.heroHiddenInCrate || b.action === 'disguise';

    const baseMeme = toWorld(b.memePos ?? { x: 0.18, y: 0.72 }, radius * 0.9, false);
    const prevMeme = toWorld(prev.memePos ?? { x: 0.14, y: 0.72 }, radius * 0.9, false);
    const memeU = evaluateEasing('easeInOutCubic', clamp(slice.beatLocalT * 1.35, 0, 1));
    this.memePos = {
      x: lerp(prevMeme.x, baseMeme.x, memeU),
      y: floorY - radius * 0.9,
    };

    if (pose.heroCrouch > 0.12 && this.crouchFiredBeat !== beatKey) {
      this.crouchFiredBeat = beatKey;
      this.heroRig.triggerAnticipationCrouch(pose.heroCrouch);
    }
    if (pose.heroLandingSquash > 0.12 && this.landFiredBeat !== beatKey) {
      this.landFiredBeat = beatKey;
      this.heroRig.triggerImpactSquash(0, 1, pose.heroLandingSquash);
    }

    if (b.action === 'travel') {
      this.cameraPanX += stepDt * 75;
    } else if (b.action === 'sneak') {
      this.cameraPanX += stepDt * 24;
    } else if (b.action === 'chase') {
      this.cameraPanX += stepDt * 170;
      if (this.frameIndex % 7 === 0) {
        this.juice.emitBurst('smoke_cloud', this.heroPos.x - 36, floorY - 8, 2, '#E2E8F0', 40, 120, 12);
      }
    } else if (b.action === 'teamwork' && this.frameIndex % 10 === 0) {
      this.juice.emitBurst('spark', (this.heroPos.x + this.memePos.x) * 0.5, this.heroPos.y - 40, 6, '#00E5FF', 80, 220, 7);
    } else if (b.action === 'climax_clash' && this.frameIndex % 5 === 0) {
      const midX = (this.heroPos.x + this.villainPos.x) * 0.5;
      const midY = (this.heroPos.y + this.villainPos.y) * 0.5;
      this.juice.emitBurst('spark', midX, midY, 8, '#FEE364', 180, 460, 8);
      this.juice.addShake(0.14);
    }

    this.camera.targetX = pose.cameraTargetX;
    if (pose.cameraTargetZoom > 1) {
      this.camera.targetZoom = Math.max(b.cameraZoom, pose.cameraTargetZoom);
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

    const floorRatio = this.getFloorYRatio();
    const bleedPx = computeCameraBleedPx(this.camera, w, h);
    const actSeed = hashSeed(this.seed, slice.actIdx);

    ctx.save();
    this.camera.applyTransform(ctx, w, h, this.juice.getShakeOffset());

    const floorY = drawSceneryBackground(ctx, w, h, slice.act.scenery, {
      timeSec,
      cameraX: this.cameraPanX + this.camera.x,
      cameraY: this.camera.y,
      bleedPx,
      variant: slice.act.variant,
      floorYRatio: floorRatio,
      roomLabel: slice.act.locationLabel,
      weather: slice.act.weather,
      seed: actSeed,
    });

    const radius = this.config.format === '9:16' ? 54 : 62;

    // Action-specific visual setpieces
    if (slice.phase === 'act') {
      this.renderActionEffects(ctx, w, h, floorY, slice, timeSec);
    } else if (slice.phase === 'ending') {
      drawRadialSunburst(ctx, w * 0.5, h * 0.45, Math.max(w, h) * 0.7, hexToRgba('#0F172A', 0.35), hexToRgba('#F59E0B', 0.16), timeSec * 0.3, 16);
    }

    // Interactive story prop (grounded on floor, animated via propState/propScale)
    if (slice.phase === 'act' && slice.beat.prop && !this.heroHiddenInCrate) {
      const propX = slice.beat.props?.[0]
        ? slice.beat.props[0].pos.x * w
        : (this.heroPos.x + this.villainPos.x) * 0.5;
      const propY = floorY - 56;
      drawContactShadow(ctx, propX, floorY, 44 * this.propScale, 0);
      drawProp(ctx, slice.beat.prop, {
        x: propX,
        y: propY,
        size: 112 * this.propScale,
        timeSec,
        state: this.propState,
      });
    }

    // Optional Meme (Brik) & Hybrid (Nova) sidekicks on teamwork / celebrate / ending / memePos beats
    if (this.memeRig && (slice.beat.memePos || slice.beat.action === 'teamwork' || slice.beat.action === 'celebrate' || slice.phase === 'ending')) {
      const mr = radius * 0.9;
      drawContactShadow(ctx, this.memePos.x, floorY, mr, Math.max(0, floorY - (this.memePos.y + mr)));
      this.memeRig.render(ctx, { x: this.memePos.x, y: this.memePos.y, radius: mr, overrideExpression: 'happy' });
    }
    if (this.hybridRig && (slice.beat.action === 'teamwork' || slice.beat.action === 'climax_clash')) {
      const hr = radius * 0.8;
      drawContactShadow(ctx, this.hybridPos.x, floorY, hr, Math.max(0, floorY - (this.hybridPos.y + hr)));
      this.hybridRig.render(ctx, { x: this.hybridPos.x, y: this.hybridPos.y, radius: hr, overrideExpression: 'smug' });
    }

    // Contact shadows + Hero & Villain
    const heroAlt = Math.max(0, floorY - (this.heroPos.y + radius));
    const vilAlt = Math.max(0, floorY - (this.villainPos.y + radius * 1.12));
    drawContactShadow(ctx, this.heroPos.x, floorY, radius, heroAlt);
    drawContactShadow(ctx, this.villainPos.x, floorY, radius * 1.12, vilAlt);

    this.heroRig.renderTrail(ctx);
    this.villainRig.renderTrail(ctx);

    if (slice.phase === 'act' && this.heroHiddenInCrate) {
      drawProp(ctx, slice.beat.prop ?? 'wooden_crate', {
        x: this.heroPos.x,
        y: this.heroPos.y - 4,
        size: radius * 2.4,
        timeSec,
        label: 'SHHH...',
      });
    } else {
      this.heroRig.render(ctx, { x: this.heroPos.x, y: this.heroPos.y, radius, rotation: this.heroRot });
    }
    this.villainRig.render(ctx, {
      x: this.villainPos.x,
      y: this.villainPos.y,
      radius: radius * 1.12,
      rotation: this.villainRot,
    });

    // Expressive wordless emote bubbles
    if (slice.phase === 'act') {
      if (slice.beat.heroEmote) {
        drawEmoteBubble(ctx, slice.beat.heroEmote, this.heroPos.x - radius * 0.35, this.heroPos.y - radius * 1.55, 64, timeSec);
      }
      if (slice.beat.villainEmote) {
        drawEmoteBubble(ctx, slice.beat.villainEmote, this.villainPos.x + radius * 0.35, this.villainPos.y - radius * 1.65, 64, timeSec);
      }
    }

    this.juice.renderParticles(ctx);
    this.juice.renderPopups(ctx);

    drawSceneryForeground(ctx, w, h, slice.act.scenery, {
      timeSec,
      cameraX: this.cameraPanX + this.camera.x,
      cameraY: this.camera.y,
      bleedPx,
      variant: slice.act.variant,
      floorYRatio: floorRatio,
      weather: slice.act.weather,
      seed: actSeed,
    });
    ctx.restore();

    // Weather overlay
    drawWeatherOverlay(ctx, w, h, slice.phase === 'ending' ? 'confetti' : slice.act.weather, timeSec, hashSeed(this.seed, slice.actIdx));

    // Smooth scene transition into each act
    if (slice.phase === 'act' && slice.actLocalT < 0.08 && slice.act.transitionIn !== 'none') {
      const tp = 1 - clamp(slice.actLocalT / 0.08, 0, 1);
      drawSceneTransition(ctx, w, h, slice.act.transitionIn, tp, w * 0.5, h * 0.5);
    }

    // Optional cinematic letterbox bars (thin enough to stay outside safe zone HUD!)
    if (this.params.showCinematicBars) {
      const barH = this.config.format === '9:16' ? h * 0.03 : h * 0.042;
      ctx.fillStyle = '#05070D';
      ctx.fillRect(0, 0, w, barH);
      ctx.fillRect(0, h - barH, w, barH);
    }

    // Phase-specific cinematic overlays: Opening Title Card, Act Title Card, Subtitle Box, or Ending Card
    if (slice.phase === 'opening') {
      this.renderMovieTitleCard(ctx, w, h, slice.actLocalT);
    } else if (slice.phase === 'ending') {
      this.renderEndingCard(ctx, w, h, slice.actLocalT);
    } else {
      // Act Title Card splash during start of each act
      const titleCardFrac = slice.actDurSec >= 4 ? Math.min(0.16, 2.2 / slice.actDurSec) : 0.14;
      if (slice.actLocalT < titleCardFrac) {
        const alpha = slice.actLocalT > titleCardFrac * 0.72
          ? clamp((titleCardFrac - slice.actLocalT) / (titleCardFrac * 0.28), 0, 1)
          : 1;
        this.renderActTitleSplash(ctx, w, h, slice.act, alpha);
      }
      // Circular "VEX CAM" / "PIP CAM" PiP Reaction Cam during suspense/confrontation beats
      const camActions: readonly T9Action[] = ['sneak', 'trap_dodge', 'disguise', 'argument', 'climax_clash'];
      if (camActions.includes(slice.beat.action)) {
        this.renderPipReactionCam(ctx, w, h, slice, timeSec);
      }

      // Bilingual-friendly narration subtitle bar (displays act.narrationSubtitle during establishing or empty beat caption!)
      const hasNarration = slice.act.narrationSubtitle.trim().length > 0;
      const showNarration =
        hasNarration &&
        (slice.beat.caption.trim().length === 0 || (slice.beatIdx === 0 && slice.beatLocalT < 0.65));
      const subText = showNarration
        ? slice.act.narrationSubtitle
        : slice.beat.caption || slice.act.narrationSubtitle;
      if (subText.trim().length > 0) {
        this.renderSubtitleBar(ctx, w, h, subText);
      }
    }

    renderHud(
      ctx,
      {
        format: this.config.format,
        width: w,
        height: h,
        hookText: slice.phase === 'opening' ? undefined : this.config.hookText,
        levelBadgeText:
          slice.phase === 'opening'
            ? 'ORIGINAL MOVIE'
            : slice.phase === 'ending'
              ? 'FINALE'
              : `ACT ${slice.act.actNumber}/${this.params.acts.length}: ${slice.act.locationLabel}`,
        progress: {
          value: progress,
          heroColor: this.config.characters.hero.palette.bodyMid,
        },
        ctaText: slice.phase === 'ending' ? this.config.ctaText : undefined,
        showSafeZones: options?.showSafeZones,
        timeSec,
      },
      this.tokens,
    );

    ctx.restore();
  }

  private renderActionEffects(
    ctx: Canvas2DLike,
    w: number,
    _h: number,
    floorY: number,
    slice: T9Slice,
    timeSec: number,
  ): void {
    const action = slice.beat.action;
    if (action === 'chase') {
      // Dynamic anime speed lines
      ctx.save();
      ctx.strokeStyle = hexToRgba('#FFFFFF', 0.24);
      ctx.lineWidth = 4;
      for (let i = 0; i < 8; i += 1) {
        const ly = floorY - 380 + i * 48;
        const lx = ((timeSec * 900 + i * 240) % (w + 300)) - 150;
        ctx.beginPath();
        ctx.moveTo(w - lx, ly);
        ctx.lineTo(w - lx - 140, ly);
        ctx.stroke();
      }
      ctx.restore();
    } else if (action === 'trap_dodge') {
      // Hazard floor spikes underneath jump arc (hazard stripe strictly industrial-only!)
      const sx = this.heroPos.x - 110;
      if (isIndustrialScenery(slice.act.scenery)) {
        drawHazardStripe(ctx, sx, floorY - 12, 220, 12, 16);
      } else {
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(sx, floorY - 12, 220, 12);
        ctx.strokeStyle = '#0B0C10';
        ctx.lineWidth = 3;
        ctx.strokeRect(sx, floorY - 12, 220, 12);
      }
      ctx.fillStyle = '#CBD5E1';
      ctx.strokeStyle = '#0B0C10';
      ctx.lineWidth = 4;
      for (let i = 0; i < 5; i += 1) {
        const tx = sx + i * 44;
        ctx.beginPath();
        ctx.moveTo(tx, floorY - 10);
        ctx.lineTo(tx + 22, floorY - 54);
        ctx.lineTo(tx + 44, floorY - 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else if (action === 'climax_clash') {
      // Twin opposing anime energy beams colliding mid-air!
      const midX = (this.heroPos.x + this.villainPos.x) * 0.5 + Math.sin(timeSec * 12) * 28;
      const midY = (this.heroPos.y + this.villainPos.y) * 0.5;
      const pulse = 20 + Math.sin(timeSec * 30) * 6;
      ctx.save();
      // Hero cyan beam
      ctx.shadowColor = '#00E5FF';
      ctx.shadowBlur = 24;
      ctx.strokeStyle = '#00E5FF';
      ctx.lineWidth = pulse;
      ctx.beginPath();
      ctx.moveTo(this.heroPos.x + 40, this.heroPos.y);
      ctx.lineTo(midX, midY);
      ctx.stroke();
      // Villain magenta beam
      ctx.shadowColor = '#FF006E';
      ctx.strokeStyle = '#FF006E';
      ctx.beginPath();
      ctx.moveTo(this.villainPos.x - 40, this.villainPos.y);
      ctx.lineTo(midX, midY);
      ctx.stroke();
      // Central energy clash orb
      ctx.shadowColor = '#FEE364';
      ctx.fillStyle = '#FFF9C4';
      ctx.beginPath();
      ctx.arc(midX, midY, 34 + Math.sin(timeSec * 36) * 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (action === 'teamwork') {
      // Golden synergy ring linking Hero & Meme
      ctx.save();
      ctx.strokeStyle = hexToRgba('#FEE364', 0.72);
      ctx.lineWidth = 5;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.moveTo(this.memePos.x, this.memePos.y);
      ctx.lineTo(this.heroPos.x, this.heroPos.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  private renderMovieTitleCard(ctx: Canvas2DLike, w: number, h: number, localT: number): void {
    const scale = evaluateEasing('easeOutBack', clamp(localT * 2.5, 0, 1));
    ctx.save();
    ctx.fillStyle = hexToRgba('#060914', 0.62);
    ctx.fillRect(0, 0, w, h);

    const cardW = w * (this.config.format === '9:16' ? 0.76 : 0.72);
    const cardH = h * (this.config.format === '9:16' ? 0.2 : 0.3);
    ctx.translate(w * 0.5, h * 0.44);
    ctx.scale(scale, scale);

    drawRoundedRect(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 28);
    ctx.fillStyle = hexToRgba('#0F172A', 0.92);
    ctx.fill();
    ctx.strokeStyle = '#FEE364';
    ctx.lineWidth = 6;
    ctx.stroke();

    const title = this.params.movieTitle.toUpperCase();
    const titleSize = fitTextSize(ctx, title, cardW - 60, DISPLAY_FONT_FAMILY, 56, 22, 800);
    drawOutlinedText(ctx, title, 0, -cardH * 0.14, {
      font: buildCanvasFont('display', titleSize, 800),
      fillStyle: '#FEE364',
      strokeStyle: '#0B0C10',
      lineWidth: 8,
      maxWidth: cardW - 44,
    });

    const logFont = buildCanvasFont('hud', this.config.format === '9:16' ? 22 : 24, 700);
    const lines = wrapText(ctx, this.params.logline, cardW - 80, logFont).slice(0, 2);
    for (let i = 0; i < lines.length; i += 1) {
      drawOutlinedText(ctx, lines[i]!, 0, cardH * 0.16 + i * 32, {
        font: logFont,
        fillStyle: '#E2E8F0',
        strokeStyle: '#0B0C10',
        lineWidth: 4,
        maxWidth: cardW - 60,
      });
    }
    ctx.restore();
  }

  private renderActTitleSplash(
    ctx: Canvas2DLike,
    w: number,
    h: number,
    act: NormalizedAct,
    alpha: number,
  ): void {
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    const bw = w * (this.config.format === '9:16' ? 0.72 : 0.56);
    const bh = 114;
    const bx = (w - bw) * 0.5;
    const by = h * (this.config.format === '9:16' ? 0.30 : 0.20);

    drawRoundedRect(ctx, bx, by, bw, bh, 22);
    ctx.fillStyle = hexToRgba('#0B1120', 0.88);
    ctx.fill();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 4.5;
    ctx.stroke();

    const trimmedTitle = act.title.trim();
    const hasActPrefix = /^(?:act|hồi)\s*\d+\s*[:—-]/i.test(trimmedTitle);
    const actHeading = hasActPrefix
      ? trimmedTitle.toUpperCase()
      : `ACT ${act.actNumber}: ${trimmedTitle.toUpperCase()}`;
    const hSize = fitTextSize(ctx, actHeading, bw - 48, DISPLAY_FONT_FAMILY, 38, 18, 800);
    drawOutlinedText(ctx, actHeading, w * 0.5, by + 42, {
      font: buildCanvasFont('display', hSize, 800),
      fillStyle: '#FEE364',
      strokeStyle: '#0B0C10',
      lineWidth: 6,
      maxWidth: bw - 36,
    });
    drawOutlinedText(ctx, act.locationLabel.toUpperCase(), w * 0.5, by + 84, {
      font: buildCanvasFont('hud', 20, 800),
      fillStyle: '#38BDF8',
      strokeStyle: '#0B0C10',
      lineWidth: 4,
      maxWidth: bw - 40,
    });
    ctx.restore();
  }

  private renderPipReactionCam(
    ctx: Canvas2DLike,
    w: number,
    h: number,
    slice: T9Slice,
    timeSec: number,
  ): void {
    const isVert = this.config.format === '9:16';
    const camR = isVert ? 58 : 70;
    // Top-right safe area (16:9 inside 90% actionSafe; 9:16 left of 192px Shorts right rail)
    const cx = isVert ? w * 0.71 : w * 0.875;
    const cy = isVert ? h * 0.295 : h * 0.235;
    const popScale = evaluateEasing('easeOutBack', clamp(slice.beatLocalT * 4.5, 0, 1));

    // Show Villain CAM on sneak/disguise/trap_dodge, alternate Hero/Villain CAM on argument/climax_clash
    const showHeroCam =
      (slice.beat.action === 'argument' || slice.beat.action === 'climax_clash') &&
      (slice.actIdx + slice.beatIdx) % 2 === 1;
    const camRig = showHeroCam ? this.heroRig : this.villainRig;
    const camExpr = showHeroCam ? slice.beat.heroExpression : slice.beat.villainExpression;
    const camName = (
      showHeroCam ? this.config.characters.hero.name : this.config.characters.villain.name
    ).toUpperCase();
    const camLabel = `${camName} CAM`;
    const ringColor = showHeroCam ? '#22C55E' : '#FF2A7A';
    const bgTop = showHeroCam ? '#064E3B' : '#4C0519';
    const bgBot = showHeroCam ? '#022C22' : '#1A0410';

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(popScale, popScale);

    // Subtle drop glow behind circular lens
    ctx.save();
    ctx.shadowColor = ringColor;
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#0B0C10';
    ctx.beginPath();
    ctx.arc(0, 0, camR + 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Clipped circular live close-up lens
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, camR, 0, Math.PI * 2);
    ctx.clip();

    const grad = ctx.createRadialGradient(-camR * 0.2, -camR * 0.2, camR * 0.1, 0, 0, camR * 1.1);
    grad.addColorStop(0, bgTop);
    grad.addColorStop(1, bgBot);
    ctx.fillStyle = grad;
    ctx.fillRect(-camR, -camR, camR * 2, camR * 2);

    // Live close-up character expression inside lens
    const bobY = Math.sin(timeSec * 8) * 3;
    camRig.render(ctx, {
      x: 0,
      y: camR * 0.12 + bobY,
      radius: camR * 0.78,
      overrideExpression: camExpr,
      lookAt: { x: showHeroCam ? 90 : -90, y: 10 },
    });

    // Subtle security monitor scanlines
    ctx.fillStyle = hexToRgba('#FFFFFF', 0.06);
    for (let sy = -camR; sy < camR; sy += 6) {
      ctx.fillRect(-camR, sy, camR * 2, 2);
    }
    ctx.restore();

    // Crisp double-ring border (outer dark outline + vibrant colored inner lens ring)
    ctx.strokeStyle = '#0B0C10';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(0, 0, camR + 2, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(0, 0, camR, 0, Math.PI * 2);
    ctx.stroke();

    // Blinking red ● REC badge on upper-left arc
    const recBlink = Math.floor(timeSec * 3) % 2 === 0;
    const recW = 58;
    const recH = 22;
    drawRoundedRect(ctx, -camR - 6, -camR - 2, recW, recH, 8);
    ctx.fillStyle = hexToRgba('#0B0C10', 0.9);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.stroke();

    if (recBlink) {
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(-camR + 6, -camR + 9, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    drawOutlinedText(ctx, 'REC', -camR + 28, -camR + 9.5, {
      font: buildCanvasFont('hud', 12, 800),
      fillStyle: '#FFFFFF',
      strokeStyle: '#0B0C10',
      lineWidth: 2.5,
    });

    // Bottom pill label ("VEX CAM" / "PIP CAM")
    const pillW = Math.max(122, camR * 1.9);
    const pillH = 30;
    drawRoundedRect(ctx, -pillW * 0.5, camR - 10, pillW, pillH, 10);
    ctx.fillStyle = showHeroCam ? '#16A34A' : '#DC2626';
    ctx.fill();
    ctx.strokeStyle = '#0B0C10';
    ctx.lineWidth = 4;
    ctx.stroke();
    drawOutlinedText(ctx, camLabel, 0, camR + 5.5, {
      font: buildCanvasFont('display', 19, 800),
      fillStyle: '#FFFFFF',
      strokeStyle: '#0B0C10',
      lineWidth: 4,
      maxWidth: pillW - 14,
    });

    ctx.restore();
  }

  private renderSubtitleBar(ctx: Canvas2DLike, w: number, h: number, text: string): void {
    const isVert = this.config.format === '9:16';
    const boxW = isVert ? w * 0.74 : w * 0.68;
    const fontSize = isVert ? 24 : 26;
    const font = buildCanvasFont('hud', fontSize, 800);
    const lines = wrapText(ctx, text, boxW - 44, font).slice(0, 2);
    if (lines.length === 0) return;

    const lineH = fontSize + 10;
    const boxH = lines.length * lineH + 24;
    const bx = isVert ? w * 0.065 : (w - boxW) * 0.5;
    // Safely above progressBar in both 16:9 (progressBar at 904/1080) and 9:16 (progressBar at 1096/1920)
    const by = isVert ? h * 0.55 - boxH : h * 0.81 - boxH;

    ctx.save();
    drawRoundedRect(ctx, bx, by, boxW, boxH, 18);
    ctx.fillStyle = hexToRgba('#090D1A', 0.84);
    ctx.fill();
    ctx.strokeStyle = hexToRgba('#FFFFFF', 0.28);
    ctx.lineWidth = 3;
    ctx.stroke();

    for (let i = 0; i < lines.length; i += 1) {
      drawOutlinedText(ctx, lines[i]!, bx + boxW * 0.5, by + 16 + lineH * (i + 0.45), {
        font,
        fillStyle: '#FFFFFF',
        strokeStyle: '#0B0C10',
        lineWidth: 5,
        maxWidth: boxW - 32,
      });
    }
    ctx.restore();
  }

  private renderEndingCard(ctx: Canvas2DLike, w: number, h: number, localT: number): void {
    const scale = evaluateEasing('easeOutBack', clamp(localT * 2.4, 0, 1));
    ctx.save();
    const cardW = w * (this.config.format === '9:16' ? 0.76 : 0.66);
    const cardH = 148;
    ctx.translate(w * 0.5, h * (this.config.format === '9:16' ? 0.34 : 0.3));
    ctx.scale(scale, scale);

    drawRoundedRect(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 24);
    ctx.fillStyle = hexToRgba('#0F172A', 0.9);
    ctx.fill();
    ctx.strokeStyle = '#FEE364';
    ctx.lineWidth = 5;
    ctx.stroke();

    const endText = this.params.endingCardText.toUpperCase();
    const size = fitTextSize(ctx, endText, cardW - 56, DISPLAY_FONT_FAMILY, 42, 18, 800);
    drawOutlinedText(ctx, endText, 0, 0, {
      font: buildCanvasFont('display', size, 800),
      fillStyle: '#FEE364',
      strokeStyle: '#0B0C10',
      lineWidth: 7,
      maxWidth: cardW - 40,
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
      { timeSec: 0, frameIndex: 0, title: `Opening: ${this.params.movieTitle}` },
    ];
    for (let i = 0; i < this.params.acts.length; i += 1) {
      const a = this.params.acts[i]!;
      const t = this.actStarts[i]!;
      const trimmedActTitle = a.title.trim();
      const hasActPrefix = /^(?:act|hồi)\s*\d+\s*[:—-]/i.test(trimmedActTitle);
      chapters.push({
        timeSec: t,
        frameIndex: Math.round(t * this.config.fps),
        title: hasActPrefix ? trimmedActTitle : `Act ${a.actNumber}: ${trimmedActTitle}`,
      });
    }
    const endStart = Math.max(0, this.config.durationSec - this.endingDur);
    chapters.push({
      timeSec: endStart,
      frameIndex: Math.round(endStart * this.config.fps),
      title: `Ending: ${this.params.endingCardText}`,
    });
    return buildEpisodeMetadata(this.config, chapters);
  }
}
