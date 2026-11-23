import { AudioEventLedger } from '../AudioEngine';
import { DirectorCamera, drawVerticalGradientBg, renderHud } from '../CameraAndHUD';
import { CharacterRig } from '../CharacterRig';
import { DEFAULT_DESIGN_TOKENS } from '../designTokens';
import { buildCanvasFont } from '../fonts';
import { JuiceSystem, tweenVec2 } from '../PhysicsJuice';
import { createSeededRandom, hashSeed } from '../prng';
import { drawContactShadow, drawSceneryBackground, drawWeatherOverlay } from '../SceneryEngine';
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
  SeededRandom,
  SfxId,
  SimulationEngine,
  Vec2,
  WeatherType,
} from '../types';
import { FORMAT_DIMENSIONS } from '../types';
import { clamp, drawOutlinedText } from '../utils/draw';
import { buildEpisodeMetadata } from '../validation';
import { drawEmoteBubble, drawProp } from '../VectorProps';

function mapDramaEnvironmentToScenery(env: DramaEnvironment): SceneryTheme {
  switch (env) {
    case 'cozy_house':
    case 'birthday_room':
      return 'sunny_village';
    case 'prison_cell':
      return 'concrete_vault';
    case 'rainy_street':
      return 'night_yard';
    case 'sunny_park':
      return 'ocean_harbor';
    case 'luxury_mansion':
      return 'treasure_vault';
  }
}

interface FlatDramaSegment {
  startSec: number;
  endSec: number;
  environment: DramaEnvironment;
  weather: WeatherType;
  heroExpression: ExpressionState;
  villainExpression: ExpressionState;
  heroPos: Vec2;
  villainPos: Vec2;
  emoteIcon: EmoteIcon | null;
  villainEmote: EmoteIcon | null;
  caption?: string;
  bgmMood?: BgmMood;
  sfx?: SfxId;
  cameraZoom: number;
  props: Array<{ propId: PropId; pos: Vec2; scale: number }>;
}

interface NormalizedT3 {
  partNumber: 1 | 2 | 3;
  partBadge: PartBadge;
  cliffhangerText: string;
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

  const segments: FlatDramaSegment[] = [];
  const rawScenes = Array.isArray(p.scenes) ? (p.scenes as Array<Record<string, unknown>>) : [];

  for (const sc of rawScenes) {
    const env = (typeof sc.environment === 'string' ? sc.environment : 'cozy_house') as DramaEnvironment;
    const weather = (typeof sc.weather === 'string' ? sc.weather : 'clear') as WeatherType;
    const scStart = typeof sc.startSec === 'number' ? sc.startSec : 0;
    const scEnd = typeof sc.endSec === 'number' ? sc.endSec : config.durationSec;

    if (Array.isArray(sc.beats) && sc.beats.length > 0) {
      for (const rawBeat of sc.beats as Array<Record<string, unknown>>) {
        const bStart = typeof rawBeat.timeSec === 'number' ? rawBeat.timeSec : scStart;
        const bDur = typeof rawBeat.durationSec === 'number' ? rawBeat.durationSec : Math.max(0.5, scEnd - bStart);
        segments.push({
          startSec: bStart,
          endSec: bStart + bDur,
          environment: env,
          weather,
          heroExpression: (rawBeat.heroExpression as ExpressionState) ?? 'happy',
          villainExpression: (rawBeat.villainExpression as ExpressionState) ?? 'evil',
          heroPos: (rawBeat.heroTarget as Vec2) ?? { x: 0.34, y: 0.62 },
          villainPos: (rawBeat.villainTarget as Vec2) ?? { x: 0.72, y: 0.58 },
          emoteIcon: (rawBeat.heroEmote as EmoteIcon | null) ?? null,
          villainEmote: (rawBeat.villainEmote as EmoteIcon | null) ?? null,
          caption: typeof rawBeat.caption === 'string' ? rawBeat.caption : undefined,
          bgmMood: rawBeat.bgmMood as BgmMood | undefined,
          sfx: rawBeat.sfx as SfxId | undefined,
          cameraZoom: typeof rawBeat.cameraZoom === 'number' ? rawBeat.cameraZoom : 1.0,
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
      segments.push({
        startSec: scStart,
        endSec: scEnd,
        environment: env,
        weather,
        heroExpression: (sc.heroExpression as ExpressionState) ?? 'happy',
        villainExpression: (sc.villainExpression as ExpressionState) ?? 'evil',
        heroPos: (sc.heroPos as Vec2) ?? { x: 0.35, y: 0.62 },
        villainPos: (sc.villainPos as Vec2) ?? { x: 0.72, y: 0.58 },
        emoteIcon: (sc.emoteIcon as EmoteIcon | null) ?? null,
        villainEmote: (sc.villainEmote as EmoteIcon | null) ?? null,
        caption: typeof sc.caption === 'string' ? sc.caption : undefined,
        bgmMood: sc.bgmMood as BgmMood | undefined,
        sfx: sc.sfx as SfxId | undefined,
        cameraZoom: typeof sc.cameraZoom === 'number' ? sc.cameraZoom : 1.0,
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

    this.heroRig = new CharacterRig(config.characters.hero, hashSeed(seed, 'hero'), designTokens);
    this.villainRig = new CharacterRig(config.characters.villain, hashSeed(seed, 'villain'), designTokens);

    const seg0 = this.params.segments[0]!;
    this.heroCur = { x: seg0.heroPos.x * this.arenaW, y: seg0.heroPos.y * this.arenaH };
    this.villainCur = { x: seg0.villainPos.x * this.arenaW, y: seg0.villainPos.y * this.arenaH };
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

    const fromH = { x: prev.heroPos.x * this.arenaW, y: prev.heroPos.y * this.arenaH };
    const toH = { x: seg.heroPos.x * this.arenaW, y: seg.heroPos.y * this.arenaH };
    const fromV = { x: prev.villainPos.x * this.arenaW, y: prev.villainPos.y * this.arenaH };
    const toV = { x: seg.villainPos.x * this.arenaW, y: seg.villainPos.y * this.arenaH };

    const hop = Math.abs(Math.sin(localT * Math.PI * 3)) * (seg.heroExpression === 'crying' ? 8 : 24);
    const nextH = tweenVec2(fromH, toH, clamp(localT * 1.4, 0, 1), 'easeInOutCubic');
    nextH.y -= hop;
    const nextV = tweenVec2(fromV, toV, clamp(localT * 1.4, 0, 1), 'easeInOutCubic');

    const radius = this.config.format === '9:16' ? 74 : 78;
    this.heroRig.update(dt, nextH, radius, { lookAt: nextV });
    this.villainRig.update(dt, nextV, radius * 1.06, { lookAt: nextH });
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

    drawVerticalGradientBg(ctx, width, height, '#0F172A', '#1E293B');
    ctx.save();
    this.camera.applyTransform(ctx, width, height, this.juice.getShakeOffset());

    // 1. Rich Multi-Layer Studio Scenery Environment mapped from DramaEnvironment
    const floorY = this.renderEnvironment(ctx, width, height, seg.environment, seg.weather, timeSec);

    // 2. Scene Props
    for (const pr of seg.props) {
      drawProp(ctx, pr.propId, {
        x: pr.pos.x * width,
        y: pr.pos.y * height,
        size: 130 * pr.scale,
        timeSec,
      });
    }

    // 3. Contact Shadows + Characters
    const radius = this.config.format === '9:16' ? 74 : 78;
    const villainR = radius * 1.06;
    const heroAlt = Math.max(0, floorY - radius - this.heroCur.y);
    const villainAlt = Math.max(0, floorY - villainR - this.villainCur.y);
    drawContactShadow(ctx, this.villainCur.x, floorY, villainR, villainAlt);
    drawContactShadow(ctx, this.heroCur.x, floorY, radius, heroAlt);

    this.villainRig.render(ctx, { x: this.villainCur.x, y: this.villainCur.y, radius: villainR });
    this.heroRig.render(ctx, { x: this.heroCur.x, y: this.heroCur.y, radius });

    // 4. Wordless Emote Speech Bubbles
    if (seg.emoteIcon) {
      drawEmoteBubble(ctx, seg.emoteIcon, this.heroCur.x, this.heroCur.y - radius * 1.75, 86, timeSec);
    }
    if (seg.villainEmote) {
      drawEmoteBubble(ctx, seg.villainEmote, this.villainCur.x, this.villainCur.y - radius * 1.85, 86, timeSec);
    }

    // 5. Studio Weather Overlay (Rain + Splashes / Storm Lightning / Snow / Confetti / Stars)
    drawWeatherOverlay(ctx, width, height, seg.weather, timeSec, this.config.seed + Math.max(0, this.lastSegmentIdx) * 31);

    // 6. Particles
    this.juice.renderParticles(ctx);
    ctx.restore();

    // Story caption pill in center-safe region
    if (seg.caption) {
      const capY = this.config.format === '9:16' ? height * 0.27 : height * 0.24;
      drawOutlinedText(ctx, seg.caption.toUpperCase(), width * 0.5, capY, {
        font: buildCanvasFont('display', 52, 800),
        fillStyle: '#FFFFFF',
        strokeStyle: '#0B0C10',
        lineWidth: 9,
        extrudeOffsetY: 5,
      });
    }

    renderHud(
      ctx,
      {
        format: this.config.format,
        width,
        height,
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
  }

  private renderEnvironment(
    ctx: Canvas2DLike,
    w: number,
    h: number,
    env: DramaEnvironment,
    weather: WeatherType,
    timeSec: number,
  ): number {
    const scenery = mapDramaEnvironmentToScenery(env);
    const floorY = drawSceneryBackground(ctx, w, h, scenery, {
      timeSec,
      cameraX: (this.heroCur.x - w * 0.5) * 0.25,
      floorYRatio: 0.69,
      weather,
      roomLabel: env === 'prison_cell' ? 'CELL 01' : undefined,
      seed: this.config.seed + Math.max(0, this.lastSegmentIdx) * 19,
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
    } else if (env === 'prison_cell') {
      drawProp(ctx, 'prison_bars', { x: w * 0.5, y: h * 0.5, size: Math.min(w, h) * 0.52, timeSec });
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
