import { AudioEventLedger } from '../AudioEngine';
import { DirectorCamera, drawVerticalGradientBg, renderHud } from '../CameraAndHUD';
import { CharacterRig } from '../CharacterRig';
import type { BeatStageAction, StoryBeatSpec } from '../data/seedpitBlueprints';
import { DEFAULT_DESIGN_TOKENS } from '../designTokens';
import { buildCanvasFont, DISPLAY_FONT_FAMILY } from '../fonts';
import { JuiceSystem, tweenVec2 } from '../PhysicsJuice';
import { createSeededRandom, hashSeed } from '../prng';
import {
  drawContactShadow,
  drawSceneryBackground,
  drawSceneryForeground,
  drawWeatherOverlay,
  SCENERY_THEMES,
  SCENERY_VARIANTS,
} from '../SceneryEngine';
import type {
  AudioEvent,
  BgmMood,
  Canvas2DLike,
  DesignTokens,
  DramaEnvironment,
  EmoteIcon,
  EpisodeConfig,
  EpisodeMetadata,
  ExpressionState,
  PartBadge,
  PropId,
  RenderOptions,
  SceneryTheme,
  SceneryVariant,
  SeededRandom,
  SfxId,
  SimulationEngine,
  Vec2,
  WeatherType,
} from '../types';
import { FORMAT_DIMENSIONS } from '../types';
import { clamp, drawOutlinedText, fitTextSize } from '../utils/draw';
import { buildEpisodeMetadata } from '../validation';
import { drawEmoteBubble, drawProp } from '../VectorProps';
import { computeCameraBleedPx, solveBeatActionPose } from './beatChoreography';

export function mapDramaEnvironmentToScenery(env: DramaEnvironment): {
  theme: SceneryTheme;
  variant?: SceneryVariant;
} {
  switch (env) {
    case 'cozy_house':
      return { theme: 'sunny_village', variant: 'cozy_living_room' };
    case 'birthday_room':
      return { theme: 'sunny_village', variant: 'party_room' };
    case 'prison_cell':
      return { theme: 'concrete_vault', variant: 'prison_cell' };
    case 'rainy_street':
      return { theme: 'night_yard', variant: 'rainy_suburb' };
    case 'sunny_park':
      return { theme: 'sunny_village', variant: 'picnic_meadow' };
    case 'luxury_mansion':
      return { theme: 'treasure_vault' };
  }
}

function isSceneryTheme(val: unknown): val is SceneryTheme {
  return typeof val === 'string' && (SCENERY_THEMES as readonly string[]).includes(val);
}

function isSceneryVariant(val: unknown): val is SceneryVariant {
  return typeof val === 'string' && (SCENERY_VARIANTS as readonly string[]).includes(val);
}

interface FlatDramaSegment {
  startSec: number;
  endSec: number;
  environment: DramaEnvironment;
  scenery?: SceneryTheme;
  variant?: SceneryVariant;
  weather: WeatherType;
  heroExpression: ExpressionState;
  villainExpression: ExpressionState;
  heroPos: Vec2;
  villainPos: Vec2;
  memePos?: Vec2;
  emoteIcon: EmoteIcon | null;
  villainEmote: EmoteIcon | null;
  caption?: string;
  bgmMood?: BgmMood;
  sfx?: SfxId;
  cameraZoom: number;
  cameraFocus?: 'center' | 'hero' | 'villain' | 'meme';
  stageAction?: BeatStageAction;
  beatSpec?: StoryBeatSpec;
  props: Array<{ propId: PropId; pos: Vec2; scale: number }>;
}

interface NormalizedT3 {
  partNumber: 1 | 2 | 3;
  partBadge: PartBadge;
  cliffhangerText: string;
  hudStyle: 'classic' | 'cinema_clean';
  floorYRatio: number;
  segments: FlatDramaSegment[];
  particleDensity: number;
}

function normalizeT3Params(config: EpisodeConfig): NormalizedT3 {
  const p = config.params as Record<string, unknown>;
  const partNumber: 1 | 2 | 3 = p.partNumber === 2 ? 2 : p.partNumber === 3 ? 3 : 1;
  const partBadge: PartBadge =
    config.partBadge ??
    (partNumber === 1 ? 'PART 1' : partNumber === 2 ? 'PART 2' : 'PART 3 (FINAL)');
  const cliffhangerText =
    typeof p.cliffhangerText === 'string'
      ? p.cliffhangerText
      : config.ctaText ??
        (partNumber === 3 ? 'THE END — COMMENT NEXT STORY!' : `PART ${partNumber + 1} TOMORROW — SUBSCRIBE!`);
  const hudStyle: 'classic' | 'cinema_clean' = p.hudStyle === 'cinema_clean' ? 'cinema_clean' : 'classic';
  const floorYRatio =
    typeof p.floorYRatio === 'number' && Number.isFinite(p.floorYRatio)
      ? clamp(p.floorYRatio, 0.48, 0.78)
      : hudStyle === 'cinema_clean' && config.format === '9:16'
        ? 0.56
        : 0.69;

  const segments: FlatDramaSegment[] = [];
  const rawScenes = Array.isArray(p.scenes) ? (p.scenes as Array<Record<string, unknown>>) : [];

  for (const sc of rawScenes) {
    const env = (typeof sc.environment === 'string' ? sc.environment : 'cozy_house') as DramaEnvironment;
    const weather = (typeof sc.weather === 'string' ? sc.weather : 'clear') as WeatherType;
    const scStart = typeof sc.startSec === 'number' ? sc.startSec : 0;
    const scEnd = typeof sc.endSec === 'number' ? sc.endSec : config.durationSec;
    const scScenery = isSceneryTheme(sc.scenery) ? sc.scenery : undefined;
    const scVariant = isSceneryVariant(sc.variant) ? sc.variant : undefined;

    if (Array.isArray(sc.beats) && sc.beats.length > 0) {
      for (const rawBeat of sc.beats as Array<Record<string, unknown>>) {
        const bStart = typeof rawBeat.timeSec === 'number' ? rawBeat.timeSec : scStart;
        const bDur = typeof rawBeat.durationSec === 'number' ? rawBeat.durationSec : Math.max(0.5, scEnd - bStart);
        const focus = rawBeat.cameraFocus;
        const cameraFocus =
          focus === 'hero' || focus === 'villain' || focus === 'meme' || focus === 'center'
            ? focus
            : undefined;
        segments.push({
          startSec: bStart,
          endSec: bStart + bDur,
          environment: env,
          scenery: scScenery,
          variant: isSceneryVariant(rawBeat.variant) ? rawBeat.variant : scVariant,
          weather,
          heroExpression: (rawBeat.heroExpression as ExpressionState) ?? 'happy',
          villainExpression: (rawBeat.villainExpression as ExpressionState) ?? 'evil',
          heroPos: (rawBeat.heroTarget as Vec2) ?? { x: 0.34, y: 0.62 },
          villainPos: (rawBeat.villainTarget as Vec2) ?? { x: 0.72, y: 0.58 },
          memePos: rawBeat.memeTarget as Vec2 | undefined,
          emoteIcon: (rawBeat.heroEmote as EmoteIcon | null) ?? null,
          villainEmote: (rawBeat.villainEmote as EmoteIcon | null) ?? null,
          caption: typeof rawBeat.caption === 'string' ? rawBeat.caption : undefined,
          bgmMood: rawBeat.bgmMood as BgmMood | undefined,
          sfx: rawBeat.sfx as SfxId | undefined,
          cameraZoom: typeof rawBeat.cameraZoom === 'number' ? rawBeat.cameraZoom : 1.0,
          cameraFocus,
          stageAction: typeof rawBeat.stageAction === 'string' ? (rawBeat.stageAction as BeatStageAction) : undefined,
          beatSpec: (typeof rawBeat.beatSpec === 'object' && rawBeat.beatSpec !== null ? rawBeat.beatSpec : undefined) as StoryBeatSpec | undefined,
          props: Array.isArray(rawBeat.props)
            ? (rawBeat.props as Array<{ propId: PropId; pos: Vec2; scale?: number }>).map((pr) => ({
                propId: pr.propId,
                pos: pr.pos,
                scale: pr.scale ?? 1,
              }))
            : [],
        });
      }
    } else {
      const focus = sc.cameraFocus;
      const cameraFocus =
        focus === 'hero' || focus === 'villain' || focus === 'meme' || focus === 'center'
          ? focus
          : undefined;
      segments.push({
        startSec: scStart,
        endSec: scEnd,
        environment: env,
        scenery: scScenery,
        variant: scVariant,
        weather,
        heroExpression: (sc.heroExpression as ExpressionState) ?? 'happy',
        villainExpression: (sc.villainExpression as ExpressionState) ?? 'evil',
        heroPos: (sc.heroPos as Vec2) ?? { x: 0.35, y: 0.62 },
        villainPos: (sc.villainPos as Vec2) ?? { x: 0.72, y: 0.58 },
        memePos: sc.memePos as Vec2 | undefined,
        emoteIcon: (sc.emoteIcon as EmoteIcon | null) ?? null,
        villainEmote: (sc.villainEmote as EmoteIcon | null) ?? null,
        caption: typeof sc.caption === 'string' ? sc.caption : undefined,
        bgmMood: sc.bgmMood as BgmMood | undefined,
        sfx: sc.sfx as SfxId | undefined,
        cameraZoom: typeof sc.cameraZoom === 'number' ? sc.cameraZoom : 1.0,
        cameraFocus,
        stageAction: typeof sc.stageAction === 'string' ? (sc.stageAction as BeatStageAction) : undefined,
        beatSpec: (typeof sc.beatSpec === 'object' && sc.beatSpec !== null ? sc.beatSpec : undefined) as StoryBeatSpec | undefined,
        props: [],
      });
    }
  }

  if (segments.length === 0) {
    const d = config.durationSec;
    segments.push(
      {
        startSec: 0,
        endSec: d * 0.35,
        environment: 'cozy_house',
        weather: 'clear',
        heroExpression: 'happy',
        villainExpression: 'evil',
        heroPos: { x: 0.34, y: 0.6 },
        villainPos: { x: 0.72, y: 0.58 },
        emoteIcon: 'star_donut',
        villainEmote: 'anger',
        caption: 'COZY HOME',
        bgmMood: 'playful',
        sfx: 'pop',
        cameraZoom: 1,
        props: [],
      },
      {
        startSec: d * 0.35,
        endSec: d * 0.7,
        environment: 'rainy_street',
        weather: 'rain',
        heroExpression: 'crying',
        villainExpression: 'smug',
        heroPos: { x: 0.38, y: 0.64 },
        villainPos: { x: 0.74, y: 0.5 },
        emoteIcon: 'broken_heart',
        villainEmote: null,
        caption: 'LOCKED OUT!',
        bgmMood: 'intense',
        sfx: 'heart_break',
        cameraZoom: 1.08,
        props: [],
      },
      {
        startSec: d * 0.7,
        endSec: d,
        environment: 'luxury_mansion',
        weather: 'confetti',
        heroExpression: 'happy',
        villainExpression: 'panic',
        heroPos: { x: 0.45, y: 0.6 },
        villainPos: { x: 0.78, y: 0.62 },
        emoteIcon: 'heart',
        villainEmote: 'sweat',
        caption: partNumber === 3 ? 'THE END' : 'KARMA TIME!',
        bgmMood: 'karma',
        sfx: 'victory_jingle',
        cameraZoom: 1.05,
        props: [],
      },
    );
  }

  return {
    partNumber,
    partBadge,
    cliffhangerText,
    hudStyle,
    floorYRatio,
    segments,
    particleDensity:
      typeof p.particleDensity === 'number'
        ? clamp(p.particleDensity, 0, 2)
        : clamp(config.simulation?.particleDensity ?? 1.0, 0, 2),
  };
}

export class T3ShortsDrama3PartEngine implements SimulationEngine {
  public readonly templateId = 'T3_ShortsDrama3Part' as const;
  private config!: EpisodeConfig;
  private tokens: DesignTokens = DEFAULT_DESIGN_TOKENS;
  private params!: NormalizedT3;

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
  private lastSegmentIdx = -1;
  private heroCur: Vec2 = { x: 350, y: 1100 };
  private villainCur: Vec2 = { x: 750, y: 1100 };
  private heroRot = 0;
  private villainRot = 0;
  private propState = 0;
  private heroHiddenInCrate = false;
  private crouchFiredSeg = -1;
  private landFiredSeg = -1;
  private firedFoleyKeys = new Set<string>();

  public init(seed: number, config: EpisodeConfig, designTokens: DesignTokens = DEFAULT_DESIGN_TOKENS): void {
    this.config = config;
    this.tokens = designTokens;
    this.params = normalizeT3Params(config);
    this.rng = createSeededRandom(seed);
    this.juice = new JuiceSystem(hashSeed(seed, 't3_juice'));
    this.juice.densityMultiplier = this.params.particleDensity;
    this.camera.reset();
    this.audio.clear();

    this.frameIndex = 0;
    this.totalFrames = Math.max(1, Math.round(config.durationSec * config.fps));
    const dims = FORMAT_DIMENSIONS[config.format];
    this.arenaW = dims.width;
    this.arenaH = dims.height;
    this.lastSegmentIdx = -1;
    this.crouchFiredSeg = -1;
    this.landFiredSeg = -1;
    this.firedFoleyKeys.clear();
    this.heroRot = 0;
    this.villainRot = 0;
    this.propState = 0;
    this.heroHiddenInCrate = false;

    this.heroRig = new CharacterRig(config.characters.hero, hashSeed(seed, 'hero'), designTokens);
    this.villainRig = new CharacterRig(config.characters.villain, hashSeed(seed, 'villain'), designTokens);

    const floorY = this.arenaH * this.params.floorYRatio;
    const radius = this.config.format === '9:16' ? (this.params.hudStyle === 'cinema_clean' ? 80 : 74) : 78;
    const seg0 = this.params.segments[0]!;
    this.heroCur = { x: seg0.heroPos.x * this.arenaW, y: floorY - radius };
    this.villainCur = {
      x: seg0.villainPos.x * this.arenaW,
      y: seg0.villainPos.y < 0.52 ? seg0.villainPos.y * this.arenaH : floorY - radius * 1.06,
    };
    this.heroRig.setExpression(seg0.heroExpression, true);
    this.villainRig.setExpression(seg0.villainExpression, true);
  }

  private getSegmentAt(timeSec: number): { index: number; seg: FlatDramaSegment; prev: FlatDramaSegment; localT: number } {
    const segs = this.params.segments;
    for (let i = 0; i < segs.length; i += 1) {
      const s = segs[i]!;
      if (timeSec <= s.endSec || i === segs.length - 1) {
        const dur = Math.max(0.05, s.endSec - s.startSec);
        return {
          index: i,
          seg: s,
          prev: segs[Math.max(0, i - 1)]!,
          localT: clamp((timeSec - s.startSec) / dur, 0, 1),
        };
      }
    }
    const last = segs[segs.length - 1]!;
    return { index: segs.length - 1, seg: last, prev: last, localT: 1 };
  }

  public step(dt: number): void {
    const timeSec = this.frameIndex / this.config.fps;
    const { index, seg, prev, localT } = this.getSegmentAt(timeSec);

    if (index !== this.lastSegmentIdx) {
      this.lastSegmentIdx = index;
      this.heroRig.setExpression(seg.heroExpression);
      this.villainRig.setExpression(seg.villainExpression);
      if (seg.bgmMood) {
        this.audio.recordBgmMood(this.frameIndex, seg.bgmMood);
      }
      if (seg.sfx) {
        this.audio.recordSfx(this.frameIndex, seg.sfx, { gain: 0.9 });
      }
      if (seg.heroExpression === 'crying') {
        this.audio.recordVoice(this.frameIndex + 3, 'sad_whimper', this.config.characters.hero.voiceProfile.basePitchHz);
      } else if (seg.heroExpression === 'happy') {
        this.audio.recordVoice(this.frameIndex + 3, 'happy_chirp', this.config.characters.hero.voiceProfile.basePitchHz);
      }
      if (seg.villainExpression === 'angry' || seg.villainExpression === 'evil') {
        this.audio.recordVoice(this.frameIndex + 6, 'angry_growl', this.config.characters.villain.voiceProfile.basePitchHz);
        this.juice.addShake(0.28);
      }
      if (seg.weather === 'confetti') {
        this.juice.emitBurst('confetti', this.arenaW * 0.5, this.arenaH * 0.35, 36, '#FFD166', 140, 420, 10);
      }
      this.camera.targetZoom = seg.cameraZoom;
      this.camera.triggerPunchZoom(0.06);
    }

    const floorY = this.arenaH * this.params.floorYRatio;
    const radius = this.config.format === '9:16' ? (this.params.hudStyle === 'cinema_clean' ? 80 : 74) : 78;
    const villainR = radius * 1.06;

    const toHeroWorld = (v: Vec2): Vec2 => ({
      x: v.x * this.arenaW,
      y: floorY - radius,
    });
    const toVillainWorld = (v: Vec2): Vec2 => ({
      x: v.x * this.arenaW,
      y: v.y < 0.52 ? v.y * this.arenaH : floorY - villainR,
    });

    const fromH = toHeroWorld(seg.beatSpec?.actors.heroStart ?? prev.heroPos);
    const toH = toHeroWorld(seg.beatSpec?.actors.heroEnd ?? seg.heroPos);
    const fromV = toVillainWorld(seg.beatSpec?.actors.villainStart ?? prev.villainPos);
    const toV = toVillainWorld(seg.beatSpec?.actors.villainEnd ?? seg.villainPos);

    const action: BeatStageAction =
      seg.stageAction ??
      seg.beatSpec?.stageAction ??
      (seg.heroExpression === 'crying'
        ? 'reaction_cutaway'
        : seg.villainExpression === 'panic'
          ? 'karma_backfire'
          : index === 0
            ? 'enter_left'
            : 'walk_to_prop');

    const fireOnce = (tag: string, sfxId: SfxId, gain = 0.58, pitchMul = 1.0): void => {
      const key = `${index}:${tag}`;
      if (this.firedFoleyKeys.has(key)) return;
      this.firedFoleyKeys.add(key);
      this.audio.recordSfx(this.frameIndex, sfxId, { gain, pitchMul });
    };
    if (action === 'chase_across' || action === 'enter_left' || action === 'walk_to_prop') {
      if (localT >= 0.3) fireOnce('step1', action === 'chase_across' ? 'roll_tick' : 'footstep_patter', 0.48, 0.96);
      if (localT >= 0.65) fireOnce('step2', action === 'chase_across' ? 'roll_tick' : 'footstep_patter', 0.5, 1.06);
    } else if (action === 'disguise_scan') {
      if (localT >= 0.42) fireOnce('scan_tick', 'countdown_tick', 0.52, 1.0);
      if (localT >= 0.72) fireOnce('crate_pop', 'pop', 0.56, 1.08);
    } else if (action === 'dodge_obstacle') {
      if (localT >= 0.32) fireOnce('dodge_whoosh', 'whoosh', 0.58, 1.05);
      if (localT >= 0.68) fireOnce('dodge_land', 'comic_splat', 0.52, 1.12);
    } else if (action === 'operate_prop') {
      if (localT >= 0.44) fireOnce('prop_clang', 'metal_clang', 0.64, 0.95);
      if (localT >= 0.76) fireOnce('prop_lock', 'countdown_tick', 0.54, 1.15);
    } else if (action === 'reaction_cutaway') {
      if (localT >= 0.36) fireOnce('react_tick', 'countdown_tick', 0.5, 0.94);
      if (localT >= 0.62 && index === this.params.segments.length - 1) {
        fireOnce('tail_riser', 'riser_whoosh', 0.62, 1.04);
      }
      if (localT >= 0.84 && index === this.params.segments.length - 1) {
        fireOnce('tail_sting', 'pop', 0.66, 0.88);
      }
    }

    const propWorld = seg.props[0]
      ? { x: seg.props[0].pos.x * this.arenaW, y: seg.props[0].pos.y * this.arenaH }
      : seg.beatSpec?.props[0]
        ? { x: seg.beatSpec.props[0].pos.x * this.arenaW, y: seg.beatSpec.props[0].pos.y * this.arenaH }
        : undefined;

    const pose = solveBeatActionPose(action, {
      beatLocalT: localT,
      floorY,
      arenaW: this.arenaW,
      arenaH: this.arenaH,
      heroR: radius,
      villainR,
      heroStart: fromH,
      heroEnd: toH,
      villainStart: fromV,
      villainEnd: toV,
      propPos: propWorld,
    });

    const nextH = pose.heroPos;
    const nextV = toV.y < floorY - villainR - 20
      ? tweenVec2(fromV, toV, clamp(localT * 1.4, 0, 1), 'easeInOutCubic')
      : pose.villainPos;

    this.heroRot = pose.heroRot;
    this.villainRot = pose.villainRot;
    this.propState = pose.propState;
    this.heroHiddenInCrate = pose.heroHiddenInCrate;

    if (pose.heroCrouch > 0.12 && this.crouchFiredSeg !== index) {
      this.crouchFiredSeg = index;
      this.heroRig.triggerAnticipationCrouch(pose.heroCrouch);
    }
    if (pose.heroLandingSquash > 0.12 && this.landFiredSeg !== index) {
      this.landFiredSeg = index;
      this.heroRig.triggerImpactSquash(0, 1, pose.heroLandingSquash);
    }

    // Honor explicit cameraFocus ('hero' | 'villain' | 'meme' | 'center')
    const focus = seg.cameraFocus;
    if (focus === 'hero') {
      this.camera.targetX = clamp((nextH.x - this.arenaW * 0.5) * 0.36, -this.arenaW * 0.14, this.arenaW * 0.14);
      this.camera.targetY = clamp((nextH.y - (floorY - radius)) * 0.2, -this.arenaH * 0.08, this.arenaH * 0.08);
    } else if (focus === 'villain') {
      this.camera.targetX = clamp((nextV.x - this.arenaW * 0.5) * 0.36, -this.arenaW * 0.14, this.arenaW * 0.14);
      this.camera.targetY = clamp((nextV.y - (floorY - villainR)) * 0.25, -this.arenaH * 0.1, this.arenaH * 0.08);
    } else if (focus === 'meme') {
      const mx = (seg.memePos?.x ?? 0.5) * this.arenaW;
      this.camera.targetX = clamp((mx - this.arenaW * 0.5) * 0.36, -this.arenaW * 0.14, this.arenaW * 0.14);
      this.camera.targetY = 0;
    } else {
      this.camera.targetX = focus === 'center' ? 0 : pose.cameraTargetX;
      this.camera.targetY = 0;
    }

    if (pose.cameraTargetZoom > 1) {
      this.camera.targetZoom = Math.max(seg.cameraZoom, pose.cameraTargetZoom);
    }

    this.heroRig.update(dt, nextH, radius, { lookAt: nextV });
    this.villainRig.update(dt, nextV, villainR, { lookAt: nextH });
    this.heroCur = nextH;
    this.villainCur = nextV;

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
    const { seg } = this.getSegmentAt(timeSec);

    ctx.save();
    ctx.scale(width / this.arenaW, height / this.arenaH);
    const w = this.arenaW;
    const h = this.arenaH;

    drawVerticalGradientBg(ctx, w, h, '#0F172A', '#1E293B');
    ctx.save();
    this.camera.applyTransform(ctx, w, h, this.juice.getShakeOffset());

    const mapped = mapDramaEnvironmentToScenery(seg.environment);
    const activeTheme = seg.scenery ?? mapped.theme;
    const activeVariant = seg.variant ?? mapped.variant;
    const bleedPx = computeCameraBleedPx(this.camera, w, h);
    const segSeed = this.config.seed + Math.max(0, this.lastSegmentIdx) * 19;

    // 1. Rich Multi-Layer Studio Scenery Environment mapped from DramaEnvironment
    const floorY = this.renderEnvironment(
      ctx,
      w,
      h,
      seg.environment,
      activeTheme,
      activeVariant,
      seg.weather,
      timeSec,
      bleedPx,
      segSeed,
    );

    // 2. Scene Props
    for (const pr of seg.props) {
      const propSize = 130 * pr.scale;
      drawProp(ctx, pr.propId, {
        x: pr.pos.x * w,
        y: Math.min(floorY - propSize * 0.42, pr.pos.y * h),
        size: propSize,
        timeSec,
        state: this.propState,
      });
    }

    // 3. Contact Shadows + Characters
    const radius = this.config.format === '9:16' ? (this.params.hudStyle === 'cinema_clean' ? 80 : 74) : 78;
    const villainR = radius * 1.06;
    const heroAlt = Math.max(0, floorY - radius - this.heroCur.y);
    const villainAlt = Math.max(0, floorY - villainR - this.villainCur.y);
    drawContactShadow(ctx, this.villainCur.x, floorY, villainR, villainAlt);
    drawContactShadow(ctx, this.heroCur.x, floorY, radius, heroAlt);

    this.villainRig.render(ctx, {
      x: this.villainCur.x,
      y: this.villainCur.y,
      radius: villainR,
      rotation: this.villainRot,
    });
    if (this.heroHiddenInCrate) {
      drawProp(ctx, 'wooden_crate', {
        x: this.heroCur.x,
        y: this.heroCur.y - 4,
        size: radius * 2.3,
        timeSec,
        label: 'SHHH...',
      });
    } else {
      this.heroRig.render(ctx, {
        x: this.heroCur.x,
        y: this.heroCur.y,
        radius,
        rotation: this.heroRot,
      });
    }

    // 4. Wordless Emote Speech Bubbles
    if (seg.emoteIcon) {
      drawEmoteBubble(ctx, seg.emoteIcon, this.heroCur.x, this.heroCur.y - radius * 1.75, 86, timeSec);
    }
    if (seg.villainEmote) {
      drawEmoteBubble(ctx, seg.villainEmote, this.villainCur.x, this.villainCur.y - radius * 1.85, 86, timeSec);
    }

    // 5. Studio Weather Overlay (Rain + Splashes / Storm Lightning / Snow / Confetti / Stars)
    drawWeatherOverlay(ctx, w, h, seg.weather, timeSec, this.config.seed + Math.max(0, this.lastSegmentIdx) * 31);

    // 6. Particles & Foreground Parallax Layer
    this.juice.renderParticles(ctx);
    drawSceneryForeground(ctx, w, h, activeTheme, {
      timeSec,
      cameraX: this.camera.x,
      cameraY: this.camera.y,
      bleedPx,
      variant: activeVariant,
      floorYRatio: this.params.floorYRatio,
      weather: seg.weather,
      seed: segSeed,
    });
    ctx.restore();

    // Story caption pill in center-safe region (fitted cleanly inside safe width!)
    if (seg.caption && seg.caption.trim().length > 0) {
      const cap = seg.caption.toUpperCase();
      const capY = this.config.format === '9:16' ? h * 0.295 : h * 0.24;
      const maxCapW = this.config.format === '9:16' ? w * 0.74 : w * 0.8;
      const capSize = fitTextSize(ctx, cap, maxCapW, DISPLAY_FONT_FAMILY, 48, 20, 800);
      drawOutlinedText(ctx, cap, w * (this.config.format === '9:16' ? 0.44 : 0.5), capY, {
        font: buildCanvasFont('display', capSize, 800),
        fillStyle: '#FFFFFF',
        strokeStyle: '#0B0C10',
        lineWidth: Math.max(6, capSize * 0.18),
        extrudeOffsetY: 4,
        maxWidth: maxCapW,
      });
    }

    renderHud(
      ctx,
      {
        format: this.config.format,
        width: w,
        height: h,
        hudStyle: this.params.hudStyle,
        hookText: this.config.hookText,
        partBadge: this.params.partBadge,
        ctaText: progress >= 0.72 ? this.params.cliffhangerText : undefined,
        progress: {
          value: progress,
          heroColor: this.config.characters.hero.palette.bodyMid,
        },
        showSafeZones: options?.showSafeZones,
        timeSec,
      },
      this.tokens,
    );
    ctx.restore();
  }

  private renderEnvironment(
    ctx: Canvas2DLike,
    w: number,
    h: number,
    env: DramaEnvironment,
    scenery: SceneryTheme,
    variant: SceneryVariant | undefined,
    weather: WeatherType,
    timeSec: number,
    bleedPx: number,
    segSeed: number,
  ): number {
    const floorY = drawSceneryBackground(ctx, w, h, scenery, {
      timeSec,
      cameraX: this.camera.x,
      cameraY: this.camera.y,
      bleedPx,
      variant,
      floorYRatio: this.params.floorYRatio,
      weather,
      roomLabel: env === 'prison_cell' ? 'CELL 01' : undefined,
      seed: segSeed,
    });

    // Dramatic set-dressing overlays tailored to story environments
    if (env === 'birthday_room') {
      // Festive party bunting flags strung across the sunny village yard
      const colors = ['#FF3B5C', '#FFD166', '#4AE8C6', '#38BDF8'];
      ctx.save();
      ctx.strokeStyle = '#0B0C10';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.28);
      ctx.quadraticCurveTo(w * 0.5, h * 0.33, w, h * 0.28);
      ctx.stroke();

      for (let i = 0; i < 8; i += 1) {
        const u = (i + 0.5) / 8;
        const fx = u * w;
        const sag = Math.sin(u * Math.PI) * h * 0.025;
        const fy = h * 0.28 + sag;
        ctx.fillStyle = colors[i % colors.length]!;
        ctx.beginPath();
        ctx.moveTo(fx - 30, fy);
        ctx.lineTo(fx + 30, fy);
        ctx.lineTo(fx, fy + 48);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();

      drawContactShadow(ctx, w * 0.5, floorY, 56, 0);
      drawProp(ctx, 'birthday_cake', { x: w * 0.5, y: floorY - 52, size: 130, timeSec });
    }

    return floorY;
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
