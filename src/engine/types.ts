import type { BeatStageAction, StoryBeatSpec } from './data/seedpitBlueprints';

// === 1. Canonical Primitives, Geometry & Formats ===

export interface Vec2 {
  x: number;
  y: number;
}

export type VideoFormat = '9:16' | '16:9';

export const FORMAT_DIMENSIONS: Readonly<
  Record<VideoFormat, Readonly<{ width: number; height: number }>>
> = {
  '9:16': { width: 1080, height: 1920 },
  '16:9': { width: 1920, height: 1080 },
};

export const FIXED_FPS = 60 as const;
export const FIXED_DT = 1 / FIXED_FPS;

export type TemplateId =
  | 'T1_ShortsPhysicsNote'
  | 'T2_ShortsMultiplier'
  | 'T3_ShortsDrama3Part'
  | 'T4_Long10LivesGauntlet'
  | 'T5_Long12StagesHeist'
  | 'T6_LongSizeComparison'
  | 'T7_Long100DoorsEscape'
  | 'T8_LongEvolutionTournament'
  | 'T9_LongStoryAdventureMovie'
  | 'T10_LongVsBossRush';

export type SceneryTheme =
  | 'night_yard'
  | 'concrete_vault'
  | 'laser_lab'
  | 'gravity_chamber'
  | 'furnace_boiler'
  | 'treasure_vault'
  | 'sunny_village'
  | 'desert_pyramids'
  | 'ocean_harbor'
  | 'ancient_temple'
  | 'antarctica_ice'
  | 'volcano_lava'
  | 'neon_cyber_city'
  | 'deep_space_glass';

export type SceneryVariant =
  | 'brick_workshop'
  | 'cozy_living_room'
  | 'rainy_suburb'
  | 'party_room'
  | 'prison_cell'
  | 'picnic_meadow'
  | 'underground_cavern'
  | 'underground_shaft'
  | 'crystal_cavern'
  | 'lava_core'
  | 'moon_surface'
  | 'cozy_garden';

export type SceneTransitionKind = 'none' | 'iris_wipe' | 'slide_pan' | 'flash_cut' | 'curtain_drop';

export type ExpressionState =
  | 'idle'
  | 'happy'
  | 'surprised'
  | 'smug'
  | 'evil'
  | 'angry'
  | 'panic'
  | 'crying'
  | 'eating'
  | 'dizzy';

export type AccessoryType =
  | 'none'
  | 'sprout'
  | 'mini_horns'
  | 'antenna'
  | 'crown'
  | 'halo'
  | 'cap'
  | 'bow';

export type MusicalScale =
  | 'pentatonic_major'
  | 'pentatonic_minor'
  | 'major'
  | 'minor'
  | 'chromatic'
  | 'lydian';

export type SfxId =
  | 'boing'
  | 'pop'
  | 'munch'
  | 'whoosh'
  | 'alarm'
  | 'heart_break'
  | 'explosion'
  | 'victory_jingle'
  | 'metal_clang'
  | 'laser_zap'
  | 'slice'
  | 'countdown_tick'
  | 'roll_tick'
  | 'footstep_patter'
  | 'drill_buzz'
  | 'bubble_bloop'
  | 'ice_crack'
  | 'fire_whoosh'
  | 'spring_boing'
  | 'record_scratch'
  | 'comic_splat'
  | 'riser_whoosh';

export type VoiceId = 'happy_chirp' | 'panic_gasp' | 'angry_growl' | 'sad_whimper';

export type BgmMood = 'playful' | 'scheming' | 'intense' | 'karma' | 'silent';

export type CharacterRole = 'hero' | 'villain' | 'meme' | 'hybrid';
export type CharacterShape = 'circle' | 'rounded_box';
export type EyeStyle = 'dot' | 'sclera_iris' | 'pixel_lcd' | 'starry';
export type VoiceTimbre = 'sine' | 'triangle' | 'sawtooth' | 'square' | 'fm_bell';
export type NoteInstrument = 'marimba' | 'kalimba' | 'soft_synth';
export type ThumbnailLayout = 'vault_confrontation' | 'split_panic' | 'world_action';
export type PartBadge = 'PART 1' | 'PART 2' | 'PART 3 (FINAL)';

export type CharacterMaterialEffect =
  | 'none'
  | 'frozen_ice'
  | 'spicy_fire'
  | 'soot_burnt'
  | 'chocolate'
  | 'gold_shine'
  | 'cube_crushed'
  | 'potted_cactus';

export type HeldPropHandSide = 'left' | 'right' | 'both' | 'head';

export interface HeldPropSpec {
  propId: PropId;
  handSide: HeldPropHandSide;
  angle?: number;
  scale?: number;
  state?: number;
}

export type HudStyle = 'classic' | 'cinema_clean' | 'level_dots' | 'depth_ruler';

export type CameraShotType =
  | 'wide_establishing'
  | 'two_shot'
  | 'close_up_hero'
  | 'close_up_villain'
  | 'vertical_shaft'
  | 'dutch_tilt';

export type PropId =
  | 'star_donut'
  | 'vault_door'
  | 'wooden_crate'
  | 'parachute'
  | 'earth_globe'
  | 'knife'
  | 'hammer'
  | 'trap'
  | 'bomb'
  | 'missile'
  | 'laser_beam'
  | 'mini_sun'
  | 'birthday_cake'
  | 'house'
  | 'prison_bars'
  | 'heart'
  | 'padlock'
  | 'alarm_light'
  | 'security_camera'
  | 'watering_can'
  | 'sprout_pot'
  | 'flashlight'
  | 'chainsaw'
  | 'remote_control'
  | 'popcorn_bucket'
  | 'chili_pepper'
  | 'cactus_pot'
  | 'giant_fan'
  | 'boulder';

export type WeaponId =
  | 'knife'
  | 'hammer'
  | 'trap'
  | 'bomb'
  | 'missile'
  | 'laser_beam'
  | 'mini_sun';

export type EmoteIcon =
  | 'heart'
  | 'broken_heart'
  | 'exclamation'
  | 'question'
  | 'anger'
  | 'music'
  | 'skull'
  | 'star_donut'
  | 'money'
  | 'zzz'
  | 'idea'
  | 'sweat'
  | 'sprout'
  | 'key'
  | 'lock'
  | 'fire'
  | 'ice'
  | 'arrow_right';

export type DramaEnvironment =
  | 'cozy_house'
  | 'birthday_room'
  | 'prison_cell'
  | 'rainy_street'
  | 'sunny_park'
  | 'luxury_mansion';

export type WeatherType = 'clear' | 'rain' | 'storm' | 'snow' | 'confetti' | 'night_stars';

export type ParticleKind =
  | 'crumb'
  | 'spark'
  | 'smoke_cloud'
  | 'broken_heart'
  | 'confetti'
  | 'sweat_drop'
  | 'tear_drop'
  | 'shard'
  | 'flame'
  | 'ice'
  | 'shockwave_ring';

export type EasingName =
  | 'linear'
  | 'easeInOutCubic'
  | 'easeOutBack'
  | 'easeOutBounce'
  | 'easeInExpo'
  | 'spring';

// === 2. Deterministic Seeded PRNG Contract ===

export interface SeededRandom {
  readonly seed: number;
  next(): number; // [0, 1) via Mulberry32
  range(min: number, max: number): number;
  int(min: number, maxInclusive: number): number;
  chance(probability: number): boolean;
  pick<T>(items: readonly T[]): T;
}

// === 3. Cross-Runtime Canvas 2D Contract (DOM CanvasRenderingContext2D & @napi-rs/canvas SKRSContext2D) ===

export type CanvasFillRuleLike = 'evenodd' | 'nonzero';
export type CanvasLineCapLike = 'butt' | 'round' | 'square';
export type CanvasLineJoinLike = 'bevel' | 'miter' | 'round';
export type CanvasTextAlignLike = 'center' | 'end' | 'left' | 'right' | 'start';
export type CanvasTextBaselineLike =
  | 'alphabetic'
  | 'bottom'
  | 'hanging'
  | 'ideographic'
  | 'middle'
  | 'top';

export type GlobalCompositeOperationLike =
  | 'color'
  | 'color-burn'
  | 'color-dodge'
  | 'copy'
  | 'darken'
  | 'destination-atop'
  | 'destination-in'
  | 'destination-out'
  | 'destination-over'
  | 'difference'
  | 'exclusion'
  | 'hard-light'
  | 'hue'
  | 'lighten'
  | 'lighter'
  | 'luminosity'
  | 'multiply'
  | 'overlay'
  | 'saturation'
  | 'screen'
  | 'soft-light'
  | 'source-atop'
  | 'source-in'
  | 'source-out'
  | 'source-over'
  | 'xor';

export interface CanvasMatrix2DInitLike {
  a?: number;
  b?: number;
  c?: number;
  d?: number;
  e?: number;
  f?: number;
  m11?: number;
  m12?: number;
  m21?: number;
  m22?: number;
  m41?: number;
  m42?: number;
}

export interface CanvasGradientLike {
  addColorStop(offset: number, color: string): void;
}

export interface CanvasPatternLike {
  setTransform(transform?: CanvasMatrix2DInitLike): void;
}

export interface TextMetricsLike {
  readonly width: number;
  readonly actualBoundingBoxAscent?: number;
  readonly actualBoundingBoxDescent?: number;
}

/**
 * Strict common subset of standard DOM `CanvasRenderingContext2D` (TS 5.8 lib.dom.d.ts)
 * and `@napi-rs/canvas@1.2.0` `SKRSContext2D`.
 *
 * Intentionally omits platform-divergent rounded-rect helpers (use `drawRoundedRect`
 * in `src/engine/utils/draw.ts`) and `drawImage` (pure vector engine).
 */
export interface Canvas2DLike {
  fillStyle: string | CanvasGradientLike | CanvasPatternLike;
  strokeStyle: string | CanvasGradientLike | CanvasPatternLike;
  lineWidth: number;
  lineCap: CanvasLineCapLike;
  lineJoin: CanvasLineJoinLike;
  miterLimit: number;
  lineDashOffset: number;
  globalAlpha: number;
  globalCompositeOperation: GlobalCompositeOperationLike;
  shadowColor: string;
  shadowBlur: number;
  shadowOffsetX: number;
  shadowOffsetY: number;
  font: string;
  textAlign: CanvasTextAlignLike;
  textBaseline: CanvasTextBaselineLike;

  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  rotate(angle: number): void;
  scale(x: number, y: number): void;
  transform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  resetTransform(): void;

  beginPath(): void;
  closePath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  arc(
    x: number,
    y: number,
    radius: number,
    startAngle: number,
    endAngle: number,
    counterclockwise?: boolean,
  ): void;
  arcTo(x1: number, y1: number, x2: number, y2: number, radius: number): void;
  ellipse(
    x: number,
    y: number,
    radiusX: number,
    radiusY: number,
    rotation: number,
    startAngle: number,
    endAngle: number,
    counterclockwise?: boolean,
  ): void;
  quadraticCurveTo(cpx: number, cpy: number, x: number, y: number): void;
  bezierCurveTo(
    cp1x: number,
    cp1y: number,
    cp2x: number,
    cp2y: number,
    x: number,
    y: number,
  ): void;
  rect(x: number, y: number, w: number, h: number): void;

  fill(fillRule?: CanvasFillRuleLike): void;
  stroke(): void;
  clip(fillRule?: CanvasFillRuleLike): void;

  clearRect(x: number, y: number, w: number, h: number): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  strokeRect(x: number, y: number, w: number, h: number): void;

  setLineDash(segments: number[]): void;
  getLineDash(): number[];

  createLinearGradient(x0: number, y0: number, x1: number, y1: number): CanvasGradientLike;
  createRadialGradient(
    x0: number,
    y0: number,
    r0: number,
    x1: number,
    y1: number,
    r1: number,
  ): CanvasGradientLike;

  fillText(text: string, x: number, y: number, maxWidth?: number): void;
  strokeText(text: string, x: number, y: number, maxWidth?: number): void;
  measureText(text: string): TextMetricsLike;
}

// === 4. DesignTokens & Safe Zones ===

export interface SafeZoneRect {
  x: number; // Normalized 0..1
  y: number; // Normalized 0..1
  w: number; // Normalized 0..1
  h: number; // Normalized 0..1
  label?: string;
  severity?: 'strict' | 'organic';
}

export interface FormatSafeZones {
  actionSafe: SafeZoneRect;
  titleSafe?: SafeZoneRect;
  organicSafe?: SafeZoneRect;
  hookBanner: SafeZoneRect;
  livesBar: SafeZoneRect;
  levelBadge: SafeZoneRect;
  counterBox: SafeZoneRect;
  progressBar: SafeZoneRect;
  ctaBanner: SafeZoneRect;
  blockedRegions: SafeZoneRect[];
}

export interface DesignTokens {
  version: string;
  auditedAt: string;
  palette: {
    outlineDark: string;
    contrastRimLight: string;
    sweatCyan: string;
    heartRed: string;
    heartEmptyGray: string;
    alarmRed: string;
    hudBadgeNavy: string;
    progressStartCyan: string;
    progressEndOrange: string;
    titleGoldTop: string;
    titleGoldMid: string;
    titleGoldBottom: string;
    splitRayDark: string;
    splitRayBright: string;
  };
  characterMetrics: {
    outlineWidthRatio: number;
    innerRimWidthRatio: number;
    villainGlowBlurRatio: number;
    eyeSpacingRatio: number;
    eyeYOffsetRatio: number;
    eyeRadiusRatio: number;
    mouthYOffsetRatio: number;
  };
  typography: {
    displayFontFamily: string;
    hudFontFamily: string;
    titleStrokeRatio: number;
  };
  safeZones: Record<VideoFormat, FormatSafeZones>;
  pacing: {
    shortsBeatSec: number;
    longBeatSec: number;
    hookDurationSec: number;
    cliffhangerDurationSec: number;
    defaultHitStopFrames: number;
  };
  audio: {
    sampleRate: 48000;
    targetLufs: -14;
    truePeakDb: -1.0;
    targetSfxDensityPerSec: number;
  };
}

// === 5. Character Customizer Schema ===

export interface CharacterConfig {
  id: string;
  name: string;
  role: CharacterRole;
  shape: CharacterShape;
  palette: {
    bodyInner: string;
    bodyMid: string;
    bodyOuter: string;
    outlineColor: string;
    outlineWidthRatio: number;
    innerRimColor?: string;
    innerRimWidthRatio?: number;
    glowColor?: string;
    glowBlurRatio: number;
    glowRimStrokeColor?: string;
  };
  face: {
    eyeStyle: EyeStyle;
    eyeColor: string;
    scleraColor: string;
    browColor: string;
    mouthColor: string;
    cheekBlushColor?: string;
  };
  accessory: {
    type: AccessoryType;
    primaryColor: string;
    secondaryColor?: string;
    scale: number;
    springBounce: boolean;
  };
  voiceProfile: {
    basePitchHz: number;
    timbre: VoiceTimbre;
    vocalizationGain: number;
  };
  favoriteProp?: string;
  trail: {
    enabled: boolean;
    color: string;
    maxLength: number;
    fadeAlpha: number;
  };
}

// === 6. Audio Event ===

export interface AudioEvent {
  frameIndex: number;
  timeSec: number;
  type: 'note' | 'sfx' | 'voice' | 'bgm_mood';
  scale?: MusicalScale;
  noteIndex?: number;
  instrument?: NoteInstrument;
  sfxId?: SfxId;
  voiceId?: VoiceId;
  basePitchHz?: number;
  timbre?: VoiceTimbre;
  syllables?: number;
  phraseSeed?: number;
  bgmMood?: BgmMood;
  gain?: number;
  pitchMul?: number;
  pan?: number;
}

// === 7. Template-Specific Parameter Contracts (T1Params .. T6Params) ===

export interface T1Params {
  variant: 'grow_on_miss' | 'multiply_on_hit' | 'gravity_jump';
  cageShape: 'circle' | 'polygon';
  cageSides: number;
  cageRotationSpeed: number;
  cageRadiusRatio: number;
  cageGapAngleDeg?: number;
  growthRatePercent: number;
  multiplyFactor: 2 | 3;
  gravity: number;
  restitution: number;
  initialSpeed: number;
  maxPhysicsBodies: number;
  shatterAtProgress: number;
  crackHitsThreshold: number;
  counterLabel: string;
  subSteps?: number;
  climaxTitle?: string;
  scenery?: SceneryTheme;
  sceneryVariant?: SceneryVariant;
  chapters?: Array<{ title: string; scenery?: SceneryTheme }>;
}

export interface T2EscalationTier {
  name: string;
  weapon: WeaponId;
  durationSec: number;
  targetCount: number;
  villainExpression: ExpressionState;
  heroExpression: ExpressionState;
  bgmMood?: BgmMood;
  popupText?: string;
  scenery?: SceneryTheme;
  variant?: SceneryVariant;
  stageAction?: BeatStageAction;
  beatSpec?: StoryBeatSpec;
}

export interface T2Params {
  ruleMode: 'multiply_count' | 'grow_size';
  ruleLabel: string;
  multiplierPerTier: number;
  tiers: T2EscalationTier[];
  maxVisualBodies: number;
  climaxCrushDurationSec: number;
  counterLabel: string;
  scenery?: SceneryTheme;
  variant?: SceneryVariant;
}

export interface T3DramaPropPlacement {
  propId: PropId;
  pos: Vec2;
  scale?: number;
  rotationDeg?: number;
}

export interface T3DramaBeat {
  timeSec: number;
  durationSec: number;
  caption?: string;
  heroTarget?: Vec2;
  villainTarget?: Vec2;
  memeTarget?: Vec2;
  heroExpression: ExpressionState;
  villainExpression: ExpressionState;
  memeExpression?: ExpressionState;
  heroEmote?: EmoteIcon | null;
  villainEmote?: EmoteIcon | null;
  cameraZoom?: number;
  cameraFocus?: 'center' | 'hero' | 'villain' | 'meme';
  sfx?: SfxId;
  voice?: VoiceId;
  bgmMood?: BgmMood;
  screenShake?: number;
  props?: T3DramaPropPlacement[];
  stageAction?: BeatStageAction;
  beatSpec?: StoryBeatSpec;
  variant?: SceneryVariant;
}

export interface T3DramaScene {
  id: string;
  environment: DramaEnvironment;
  weather: WeatherType;
  startSec: number;
  endSec: number;
  scenery?: SceneryTheme;
  variant?: SceneryVariant;
  beats: T3DramaBeat[];
}

export interface T3Params {
  partNumber: 1 | 2 | 3;
  seriesTitle: string;
  cliffhangerText?: string;
  scenes: T3DramaScene[];
}

export type T4HazardType =
  | 'gravity_crush'
  | 'spikes'
  | 'lasers'
  | 'fire'
  | 'ice'
  | 'wind'
  | 'black_hole'
  | 'boss_trap';

export interface T4GauntletLevel {
  levelNumber: number;
  name: string;
  statLabel: string;
  gravityMul: number;
  hazardType: T4HazardType;
  hazardIntensity: number;
  backgroundColorTop: string;
  backgroundColorBottom: string;
  accentColor: string;
  durationSec?: number;
  losesLife: boolean;
  nearMiss?: boolean;
  villainSabotage?: boolean;
  gagProp?: PropId;
  bgmMood?: BgmMood;
  isBoss?: boolean;
  scenery?: SceneryTheme;
  variant?: SceneryVariant;
  stageAction?: BeatStageAction;
  beatSpec?: StoryBeatSpec;
}

export interface T4Params {
  theme: 'planets_gravity' | 'villain_traps' | 'speed_levels' | 'temperature_or_weight';
  startingLives: number;
  coldOpenDurationSec: number;
  coldOpenHeadline?: string;
  showProgressBar: boolean;
  levels: T4GauntletLevel[];
  endingOutcome: 'clutch_victory' | 'game_over_twist';
}

export type T5SolutionType =
  | 'bounce_over'
  | 'squeeze_under'
  | 'brik_smash'
  | 'parachute_drift'
  | 'donut_bait'
  | 'button_accident'
  | 'disguise'
  | 'ricochet';

export interface T5HeistStage {
  stageNumber: number;
  name: string;
  locationLabel?: string;
  obstacleProp: PropId;
  solutionType: T5SolutionType;
  setupCaption?: string;
  solutionCaption?: string;
  villainReaction: ExpressionState;
  durationSec?: number;
  accentColor: string;
  mapPos: Vec2;
  bgmMood?: BgmMood;
  scenery?: SceneryTheme;
  variant?: SceneryVariant;
  stageAction?: BeatStageAction;
  beatSpec?: StoryBeatSpec;
}

export interface T5Params {
  theme: 'security_vault' | 'countries_world' | 'escape_rooms';
  overviewDurationSec: number;
  mapTitle: string;
  splitScreenEnabled: boolean;
  stages: T5HeistStage[];
  secretReveal: {
    title: string;
    prop: PropId;
    caption: string;
    villainExpression: ExpressionState;
    heroExpression: ExpressionState;
  };
}

export type T6GagType =
  | 'none'
  | 'spicy_fire'
  | 'hard_tooth_break'
  | 'villain_steal'
  | 'villain_universe';

export interface T6SizeItem {
  name: string;
  log10Meters: number;
  displaySize: string;
  isInfinity?: boolean;
  color: string;
  accentColor?: string;
  propId?: PropId;
  gag: T6GagType;
  gagCaption?: string;
  durationSec?: number;
  scenery?: SceneryTheme;
  variant?: SceneryVariant;
  stageAction?: BeatStageAction;
  beatSpec?: StoryBeatSpec;
}

export interface T6SizeChapter {
  chapterNumber: number;
  title: string;
  backgroundColorTop: string;
  backgroundColorBottom: string;
  bgmMood?: BgmMood;
  scenery?: SceneryTheme;
  variant?: SceneryVariant;
  items: T6SizeItem[];
}

export interface T6Params {
  mode: 'eat_everything' | 'race_to_infinity';
  unitSystem: 'metric_scientific';
  chapters: T6SizeChapter[];
}

export interface T7DoorRoom {
  roomNumber: number;
  title: string;
  scenery: SceneryTheme;
  trapType: 'lasers' | 'crusher' | 'wrecking_balls' | 'fire_jets' | 'gravity_flip' | 'moving_saws' | 'motion_sensor' | 'giant_boulder' | 'vault_lock';
  solutionHint: string;
  heroExpression: ExpressionState;
  villainReaction: ExpressionState;
  hasSplitScreen?: boolean;
  durationSec?: number;
  bgmMood?: BgmMood;
  variant?: SceneryVariant;
  stageAction?: BeatStageAction;
  beatSpec?: StoryBeatSpec;
}

export interface T7Params {
  facilityTitle: string;
  totalDoorsLabel: number;
  towerCutawayEnabled: boolean;
  rooms: T7DoorRoom[];
  finalVaultRewardProp: PropId;
  finalRevealCaption: string;
}

export interface T8ContestantSpec {
  id: string;
  name: string;
  bodyInner: string;
  bodyMid: string;
  bodyOuter: string;
  accessory: AccessoryType;
  powerStat: number;
  speedStat: number;
  isHero?: boolean;
  isVillain?: boolean;
}

export interface T8RoundSpec {
  roundNumber: number;
  title: string;
  arenaMode: 'shrinking_ring' | 'glass_bridge' | 'meteor_rain' | 'floor_is_lava' | 'laser_sweep' | 'final_duel';
  scenery: SceneryTheme;
  eliminationsCount: number;
  durationSec?: number;
  bgmMood?: BgmMood;
  variant?: SceneryVariant;
  stageAction?: BeatStageAction;
  beatSpec?: StoryBeatSpec;
}

export interface T8Params {
  tournamentTitle: string;
  contestantCount: number;
  contestants?: T8ContestantSpec[];
  rounds: T8RoundSpec[];
  winnerId?: string;
  trophyCaption: string;
}

export interface T9StoryBeat {
  offsetRatio: number; // 0..1 within act
  caption: string;
  action: 'travel' | 'sneak' | 'chase' | 'trap_dodge' | 'disguise' | 'argument' | 'teamwork' | 'climax_clash' | 'celebrate';
  heroPos: Vec2;
  villainPos: Vec2;
  memePos?: Vec2;
  heroExpression: ExpressionState;
  villainExpression: ExpressionState;
  heroEmote?: EmoteIcon | null;
  villainEmote?: EmoteIcon | null;
  prop?: PropId;
  sfx?: SfxId;
  voice?: VoiceId;
  cameraZoom?: number;
  screenShake?: number;
  stageAction?: BeatStageAction;
  beatSpec?: StoryBeatSpec;
  props?: Array<{ propId: PropId; pos: Vec2; role?: string }>;
  cameraTargetX?: number;
  cameraTargetY?: number;
  cameraTiltDeg?: number;
  cameraShot?: CameraShotType;
  tetheredCam?: 'none' | 'hero' | 'villain' | 'both';
  comicCallout?: string;
  comicPopup?: { text: string; target?: 'hero' | 'villain' | 'center'; color?: string };
  thoughtChain?: { actor: 'hero' | 'villain'; icons: EmoteIcon[]; arrow?: boolean };
  polaroidCard?: { title?: string; scenery?: SceneryTheme; heroExpr?: ExpressionState; villainExpr?: ExpressionState };
  heroSquash?: { sx: number; sy: number; angle?: number };
  villainSquash?: { sx: number; sy: number; angle?: number };
  heroMaterial?: CharacterMaterialEffect;
  villainMaterial?: CharacterMaterialEffect;
  heldProps?: { hero?: HeldPropSpec; villain?: HeldPropSpec };
  bgmMood?: BgmMood;
}

export interface T9StoryAct {
  actNumber: number;
  title: string;
  locationLabel: string;
  scenery: SceneryTheme;
  variant?: SceneryVariant;
  weather: WeatherType;
  transitionIn: SceneTransitionKind;
  durationSec: number;
  bgmMood: BgmMood;
  narrationSubtitle: string;
  beats: T9StoryBeat[];
  levelNumber?: number;
  depthMeters?: number;
  depthStartMeters?: number;
  depthEndMeters?: number;
  silentActing?: boolean;
  hudStyle?: HudStyle;
  levelStencil?: string | number;
  shaftDirection?: 'down' | 'up';
}

export interface T9Params {
  movieTitle: string;
  logline: string;
  promptSummary?: string;
  showCinematicBars: boolean;
  acts: T9StoryAct[];
  endingCardText: string;
  hudStyle?: HudStyle;
  silentActing?: boolean;
  particleDensity?: number;
}

export interface T10BossSpec {
  bossNumber: number;
  name: string;
  title: string;
  scenery: SceneryTheme;
  maxHp: number;
  attackPattern: 'radial_orbs' | 'sweeping_laser' | 'meteor_slam' | 'minion_swarm' | 'dual_beams' | 'nova_storm';
  bodyInner: string;
  bodyMid: string;
  bodyOuter: string;
  glowColor: string;
  accessory: AccessoryType;
  rewardUpgradeName: string;
  rewardUpgradeIcon: PropId;
  durationSec?: number;
  bgmMood?: BgmMood;
  variant?: SceneryVariant;
  stageAction?: BeatStageAction;
  beatSpec?: StoryBeatSpec;
}

export interface T10Params {
  campaignTitle: string;
  startingHeroPower: number;
  showUpgradeShop: boolean;
  bosses: T10BossSpec[];
  victoryBannerText: string;
}

export interface SceneryRenderOptions {
  timeSec: number;
  cameraX?: number;
  cameraY?: number;
  floorYRatio?: number;
  accentColor?: string;
  roomLabel?: string;
  weather?: WeatherType;
  reflectiveFloor?: boolean;
  seed?: number;
  variant?: SceneryVariant;
  bleedPx?: number;
  levelStencil?: string | number;
  shaftDirection?: 'down' | 'up';
}

export interface PromptDirectorRequest {
  prompt: string;
  durationSec?: number;
  format?: VideoFormat;
  fps?: 30 | 60;
  templateId?: TemplateId | 'auto';
  sceneryPreference?: SceneryTheme | 'auto';
  language?: 'vi' | 'en';
  seed?: number;
  blueprintId?: string;
  characters?: {
    hero?: Partial<CharacterConfig>;
    villain?: Partial<CharacterConfig>;
  };
}

export interface TemplateParamsMap {
  T1_ShortsPhysicsNote: T1Params;
  T2_ShortsMultiplier: T2Params;
  T3_ShortsDrama3Part: T3Params;
  T4_Long10LivesGauntlet: T4Params;
  T5_Long12StagesHeist: T5Params;
  T6_LongSizeComparison: T6Params;
  T7_Long100DoorsEscape: T7Params;
  T8_LongEvolutionTournament: T8Params;
  T9_LongStoryAdventureMovie: T9Params;
  T10_LongVsBossRush: T10Params;
}

export type AnyTemplateParams = TemplateParamsMap[TemplateId];

// === 8. Episode Config (Canonical Schema v1.0) ===

export interface SimulationTuning {
  speedMultiplier?: number;
  particleDensity?: number;
  screenShakeIntensity?: number;
  hitStopEnabled?: boolean;
}

export interface EpisodeAudioConfig {
  masterVolume: number;
  noteVolume: number;
  sfxVolume: number;
  bgmVolume: number;
  scale: MusicalScale;
  instrument: NoteInstrument;
  bgmEnabled: boolean;
  bgmTrack?: string;
  bgmMood?: BgmMood;
  externalAssetsDir?: string;
}

export interface EpisodeThumbnailConfig {
  layout: ThumbnailLayout;
  headline: string;
  heroExpression: ExpressionState;
  villainExpression: ExpressionState;
  accentProp?: string;
}

export interface EpisodeYoutubeMeta {
  titleSuggestions?: string[];
  description?: string;
  hashtags?: string[];
  pinnedComment?: string;
  relatedVideoTitle?: string;
}

export interface EpisodeConfig {
  schemaVersion: '1.0';
  id: string;
  title: string;
  slug: string;
  templateId: TemplateId;
  format: VideoFormat;
  fps: 30 | 60;
  durationSec: number;
  seed: number;
  hookText: string;
  ctaText?: string;
  partBadge?: PartBadge | null;
  characters: {
    hero: CharacterConfig;
    villain: CharacterConfig;
    meme?: CharacterConfig;
    hybrid?: CharacterConfig;
  };
  audio: EpisodeAudioConfig;
  thumbnail: EpisodeThumbnailConfig;
  simulation?: SimulationTuning;
  youtubeMeta?: EpisodeYoutubeMeta;
  params: Record<string, unknown>;
}

export type TypedEpisodeConfig<T extends TemplateId = TemplateId> = Omit<
  EpisodeConfig,
  'templateId' | 'params'
> & {
  templateId: T;
  params: TemplateParamsMap[T];
};

// === 9. Shared SimulationEngine Contract ===

export interface RenderOptions {
  showSafeZones?: boolean;
  debugPhysics?: boolean;
}

export interface ChapterMarker {
  timeSec: number;
  frameIndex: number;
  title: string;
}

export interface EpisodeMetadata {
  episodeId: string;
  title: string;
  templateId: TemplateId;
  format: VideoFormat;
  width: number;
  height: number;
  resolution: string;
  fps: number;
  totalFrames: number;
  durationSec: number;
  seed: number;
  chapters: ChapterMarker[];
  description: string;
  hashtags: string[];
  titleSuggestions: string[];
  titleVariants: string[];
  pinnedComment: string;
  relatedVideoTitle?: string;
  generatedAt?: string;
}

export interface SimulationEngine {
  readonly templateId: TemplateId;
  init(seed: number, config: EpisodeConfig, designTokens?: DesignTokens): void;
  step(dt: number): void;
  render(ctx: Canvas2DLike, width: number, height: number, options?: RenderOptions): void;
  drainAudioEvents(): AudioEvent[];
  getCurrentFrame(): number;
  getTotalFrames(): number;
  getMetadata(): EpisodeMetadata;
}
