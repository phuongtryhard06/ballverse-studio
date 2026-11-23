import { AudioEventLedger } from '../AudioEngine';
import { DirectorCamera, drawVerticalGradientBg, renderHud } from '../CameraAndHUD';
import { CharacterRig } from '../CharacterRig';
import { DEFAULT_DESIGN_TOKENS } from '../designTokens';
import { buildCanvasFont } from '../fonts';
import { JuiceSystem } from '../PhysicsJuice';
import { hashSeed } from '../prng';
import { drawContactShadow, drawSceneryBackground } from '../SceneryEngine';
import type {
  AudioEvent,
  Canvas2DLike,
  ChapterMarker,
  DesignTokens,
  EpisodeConfig,
  EpisodeMetadata,
  PropId,
  RenderOptions,
  SimulationEngine,
  T6GagType,
} from '../types';
import { FORMAT_DIMENSIONS } from '../types';
import { clamp, drawOutlinedText, hexToRgba, lerp } from '../utils/draw';
import { buildEpisodeMetadata } from '../validation';
import { drawProp } from '../VectorProps';

interface FlatSizeItem {
  name: string;
  chapterTitle: string;
  log10Meters: number;
  displaySize: string;
  isInfinity: boolean;
  color: string;
  propId?: PropId;
  gag: T6GagType;
  bgTop: string;
  bgBottom: string;
}

interface NormalizedT6 {
  items: FlatSizeItem[];
  particleDensity: number;
}

const CHAPTER_THEMES: Array<[string, string]> = [
  ['#0C1B33', '#070E1B'],
  ['#1E293B', '#0F172A'],
  ['#1E1B4B', '#09071A'],
  ['#2E1065', '#0B0418'],
  ['#4C0519', '#140309'],
];

export function formatMetricScientific(log10Meters: number, isInfinity = false): string {
  if (isInfinity || log10Meters >= 34) return '∞ ABSOLUTE INFINITY';
  if (log10Meters < -9) return `10^${log10Meters.toFixed(0)} m`;
  if (log10Meters < -6) return `${Math.pow(10, log10Meters + 9).toFixed(1)} nm`;
  if (log10Meters < -3) return `${Math.pow(10, log10Meters + 6).toFixed(1)} µm`;
  if (log10Meters < -2) return `${Math.pow(10, log10Meters + 3).toFixed(1)} mm`;
  if (log10Meters < 0) return `${Math.pow(10, log10Meters + 2).toFixed(1)} cm`;
  if (log10Meters < 3) return `${Math.pow(10, log10Meters).toFixed(1)} m`;
  if (log10Meters < 9) return `${Math.round(Math.pow(10, log10Meters - 3)).toLocaleString('en-US')} km`;
  if (log10Meters < 16) return `${(Math.pow(10, log10Meters) / 1.496e11).toFixed(1)} AU`;
  return `${(Math.pow(10, log10Meters) / 9.461e15).toExponential(1)} ly`;
}

function normalizeT6Params(config: EpisodeConfig): NormalizedT6 {
  const p = config.params as Record<string, unknown>;
  const items: FlatSizeItem[] = [];

  if (Array.isArray(p.chapters) && p.chapters.length > 0) {
    (p.chapters as Array<Record<string, unknown>>).forEach((ch, chIdx) => {
      const th = CHAPTER_THEMES[chIdx % CHAPTER_THEMES.length]!;
      const chTitle = typeof ch.title === 'string' ? ch.title : `Chapter ${chIdx + 1}`;
      const bgTop = typeof ch.backgroundColorTop === 'string' ? ch.backgroundColorTop : th[0];
      const bgBottom = typeof ch.backgroundColorBottom === 'string' ? ch.backgroundColorBottom : th[1];
      const chItems = Array.isArray(ch.items) ? (ch.items as Array<Record<string, unknown>>) : [];
      for (const it of chItems) {
        const log10 = typeof it.log10Meters === 'number' ? it.log10Meters : 0;
        const isInf = Boolean(it.isInfinity);
        items.push({
          name: typeof it.name === 'string' ? it.name : 'Object',
          chapterTitle: chTitle,
          log10Meters: log10,
          displaySize: typeof it.displaySize === 'string' ? it.displaySize : formatMetricScientific(log10, isInf),
          isInfinity: isInf,
          color: typeof it.color === 'string' ? it.color : '#38BDF8',
          propId: typeof it.propId === 'string' ? (it.propId as PropId) : undefined,
          gag: (typeof it.gag === 'string' ? it.gag : 'none') as T6GagType,
          bgTop,
          bgBottom,
        });
      }
    });
  } else if (Array.isArray(p.items) && p.items.length > 0) {
    let chCounter = 0;
    let prevCh = '';
    for (const raw of p.items as Array<Record<string, unknown>>) {
      const chTitle = typeof raw.chapter === 'string' ? raw.chapter : 'Cosmic Scale';
      if (chTitle !== prevCh) {
        chCounter += 1;
        prevCh = chTitle;
      }
      const th = CHAPTER_THEMES[(chCounter - 1) % CHAPTER_THEMES.length]!;
      const log10 = typeof raw.log10Meters === 'number' ? raw.log10Meters : 0;
      const isInf = Boolean(raw.isInfinity);
      items.push({
        name: typeof raw.name === 'string' ? raw.name : 'Object',
        chapterTitle: chTitle,
        log10Meters: log10,
        displaySize: typeof raw.displaySize === 'string' ? raw.displaySize : formatMetricScientific(log10, isInf),
        isInfinity: isInf,
        color: typeof raw.color === 'string' ? raw.color : '#38BDF8',
        propId: typeof raw.propId === 'string' ? (raw.propId as PropId) : undefined,
        gag: (typeof raw.gag === 'string' ? raw.gag : 'none') as T6GagType,
        bgTop: th[0],
        bgBottom: th[1],
      });
    }
  }

  if (items.length === 0) {
    const defaults: Array<[string, string, number, string, T6GagType]> = [
      ['Planck Foam', 'Quantum World', -35, '#A855F7', 'none'],
      ['Spicy Star-Donut', 'Everyday Snacks', -1, '#FF6B35', 'spicy_fire'],
      ['Brik Brick', 'Everyday Snacks', 0, '#64748B', 'hard_tooth_break'],
      ['Planet Earth', 'Planetary Scale', 7.1, '#38BDF8', 'villain_steal'],
      ['Milky Way Galaxy', 'Galactic Scale', 21, '#C084FC', 'none'],
      ['Vex-Only Universe', 'Parallel Universes', 27, '#FF006E', 'villain_universe'],
      ['Absolute Infinity', 'Beyond Multiverse', 35, '#FFD166', 'none'],
    ];
    defaults.forEach(([name, ch, log10, color, gag], idx) => {
      const th = CHAPTER_THEMES[idx % CHAPTER_THEMES.length]!;
      items.push({
        name,
        chapterTitle: ch,
        log10Meters: log10,
        displaySize: formatMetricScientific(log10, log10 >= 35),
        isInfinity: log10 >= 35,
        color,
        gag,
        bgTop: th[0],
        bgBottom: th[1],
      });
    });
  }

  return {
    items,
    particleDensity:
      typeof p.particleDensity === 'number'
        ? clamp(p.particleDensity, 0, 2)
        : clamp(config.simulation?.particleDensity ?? 1.0, 0, 2),
  };
}

export class T6LongSizeComparisonEngine implements SimulationEngine {
  public readonly templateId = 'T6_LongSizeComparison' as const;
  private config!: EpisodeConfig;
  private tokens: DesignTokens = DEFAULT_DESIGN_TOKENS;
  private params!: NormalizedT6;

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
  private lastEatenIdx = -1;

  public init(seed: number, config: EpisodeConfig, designTokens: DesignTokens = DEFAULT_DESIGN_TOKENS): void {
    this.config = config;
    this.tokens = designTokens;
    this.params = normalizeT6Params(config);
    this.juice = new JuiceSystem(hashSeed(seed, 't6_juice'));
    this.juice.densityMultiplier = this.params.particleDensity;
    this.camera.reset();
    this.camera.log10Scale = this.params.items[0]!.log10Meters;
    this.camera.targetLog10Scale = this.params.items[0]!.log10Meters;
    this.audio.clear();

    this.frameIndex = 0;
    this.totalFrames = Math.max(1, Math.round(config.durationSec * config.fps));
    const dims = FORMAT_DIMENSIONS[config.format];
    this.arenaW = dims.width;
    this.arenaH = dims.height;
    this.lastEatenIdx = -1;

    this.heroRig = new CharacterRig(config.characters.hero, hashSeed(seed, 'hero'), designTokens);
    this.villainRig = new CharacterRig(config.characters.villain, hashSeed(seed, 'villain'), designTokens);
    if (config.characters.meme) {
      this.memeRig = new CharacterRig(config.characters.meme, hashSeed(seed, 'meme'), designTokens);
    }

    this.heroRig.setExpression('eating', true);
    this.villainRig.setExpression('surprised', true);
    this.audio.recordBgmMood(0, 'playful');
  }

  private getItemSlice(timeSec: number): { idx: number; localT: number; item: FlatSizeItem } {
    const perItem = Math.max(0.1, this.config.durationSec / this.params.items.length);
    const idx = Math.min(this.params.items.length - 1, Math.floor(timeSec / perItem));
    const localT = clamp((timeSec - idx * perItem) / perItem, 0, 1);
    return { idx, localT, item: this.params.items[idx]! };
  }

  public step(dt: number): void {
    const timeSec = this.frameIndex / this.config.fps;
    const { idx, localT, item } = this.getItemSlice(timeSec);

    this.camera.targetLog10Scale = item.log10Meters;

    if (localT >= 0.52 && this.lastEatenIdx < idx) {
      this.lastEatenIdx = idx;
      const biteX = this.arenaW * 0.56;
      const biteY = this.arenaH * 0.56;

      if (item.gag === 'hard_tooth_break') {
        this.heroRig.setExpression('dizzy');
        this.heroRig.triggerImpactSquash(-1, 0, 0.35);
        this.juice.addShake(0.5);
        this.audio.recordSfx(this.frameIndex, 'metal_clang', { gain: 0.95 });
        this.juice.emitBurst('spark', biteX, biteY, 20, '#00F5D4', 180, 460, 8);
        this.juice.spawnPopup('TOO HARD!', biteX, biteY - 120, { color: '#00F5D4', fontSize: 52, life: 0.85 });
      } else if (item.gag === 'spicy_fire') {
        this.heroRig.setExpression('panic');
        this.juice.addShake(0.42);
        this.audio.recordSfx(this.frameIndex, 'explosion', { gain: 0.85 });
        this.juice.emitBurst('flame', biteX - 80, biteY, 26, '#FF5400', 180, 520, 12);
        this.juice.spawnPopup('SO SPICY!', biteX, biteY - 120, { color: '#FF5400', fontSize: 54, life: 0.85 });
      } else if (item.gag === 'villain_steal' || item.gag === 'villain_universe') {
        this.heroRig.setExpression('eating');
        this.villainRig.setExpression('panic');
        this.audio.recordSfx(this.frameIndex, 'munch', { gain: 0.9 });
        this.audio.recordVoice(this.frameIndex + 3, 'panic_gasp', this.config.characters.villain.voiceProfile.basePitchHz);
        this.juice.emitBurst('crumb', biteX, biteY, 18, item.color, 120, 380, 9);
        this.juice.spawnPopup('GULPED!', biteX, biteY - 120, { color: '#FEE364', fontSize: 52, life: 0.85 });
      } else {
        this.heroRig.setExpression(item.isInfinity ? 'happy' : 'eating');
        this.audio.recordSfx(this.frameIndex, item.isInfinity ? 'victory_jingle' : 'munch', { gain: 0.9 });
        this.audio.recordNote(this.frameIndex + 2, this.config.audio.scale, idx * 2, this.config.audio.instrument);
        this.juice.emitBurst(item.isInfinity ? 'confetti' : 'crumb', biteX, biteY, 24, item.color, 140, 420, 10);
        this.juice.spawnPopup(item.isInfinity ? '∞ COMPLETE!' : 'YUM! +BIGGER', biteX, biteY - 120, {
          color: '#FEE364',
          fontSize: 50,
          life: 0.8,
        });
      }
      this.camera.triggerPunchZoom(0.08);
      if (idx === Math.floor(this.params.items.length * 0.6)) {
        this.audio.recordBgmMood(this.frameIndex, 'intense');
      }
    }

    const heroRadius = this.config.format === '9:16' ? 92 : 118;
    const heroX = this.arenaW * (0.28 + 0.08 * Math.sin(localT * Math.PI));
    const heroY = this.arenaH * 0.56;
    const targetX = this.arenaW * 0.64;
    const targetY = this.arenaH * 0.56;

    this.heroRig.update(dt, { x: heroX, y: heroY }, heroRadius, { lookAt: { x: targetX, y: targetY } });
    this.villainRig.update(dt, { x: this.arenaW * 0.84, y: this.arenaH * 0.58 }, heroRadius * 0.65, {
      lookAt: { x: heroX, y: heroY },
    });
    if (this.memeRig) {
      this.memeRig.update(dt, { x: targetX, y: targetY }, heroRadius * 0.72, { lookAt: { x: heroX, y: heroY } });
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
    const { idx, localT, item } = this.getItemSlice(timeSec);

    drawVerticalGradientBg(ctx, width, height, item.bgTop, item.bgBottom);

    ctx.save();
    this.camera.applyTransform(ctx, width, height, this.juice.getShakeOffset());

    const floorYRatio = this.config.format === '9:16' ? 0.68 : 0.78;
    const floorY = drawSceneryBackground(ctx, width, height, 'deep_space_glass', {
      timeSec,
      cameraX: this.camera.log10Scale * 48,
      floorYRatio,
      accentColor: item.color,
      reflectiveFloor: true,
      seed: this.config.seed + idx * 13,
    });

    // Subtle chapter mood tint blended gently over cosmic sky above horizon
    const chapterTint = ctx.createLinearGradient(0, 0, 0, floorY);
    chapterTint.addColorStop(0, hexToRgba(item.bgTop, 0.28));
    chapterTint.addColorStop(1, hexToRgba(item.bgBottom, 0.14));
    ctx.fillStyle = chapterTint;
    ctx.fillRect(0, 0, width, floorY);

    // Logarithmic Scale Ruler ticks along glossy reflective horizon
    ctx.strokeStyle = hexToRgba('#E0F2FE', 0.45);
    ctx.lineWidth = 3;
    const tickSpacing = 120;
    const scrollOffset = ((this.camera.log10Scale * 120) % tickSpacing + tickSpacing) % tickSpacing;
    for (let tx = -scrollOffset; tx < width + tickSpacing; tx += tickSpacing) {
      ctx.beginPath();
      ctx.moveTo(tx, floorY);
      ctx.lineTo(tx, floorY + 20);
      ctx.stroke();
    }

    const heroRadius = this.config.format === '9:16' ? 92 : 118;
    const heroX = width * (0.28 + 0.08 * Math.sin(localT * Math.PI));
    const heroY = floorY - heroRadius;

    // Target Scale Object shrinking smoothly into Hero's mouth when eaten!
    const eatenFactor = localT > 0.55 && item.gag !== 'hard_tooth_break' ? clamp(1 - (localT - 0.55) / 0.35, 0, 1) : 1;
    const objBaseR = clamp(
      this.camera.log10ToScreenRadius(item.log10Meters, heroRadius * 0.95),
      heroRadius * 0.45,
      heroRadius * 1.45,
    );
    const objR = objBaseR * eatenFactor;
    const objX = lerp(width * 0.64, heroX + heroRadius * 0.6, 1 - eatenFactor);
    const objY = floorY - Math.max(24, objR);

    // Soft glossy glass-floor mirror reflections under Hero & target scale object
    const drawGlassReflection = (rx: number, rSize: number, color: string): void => {
      if (rSize <= 4) return;
      const g = ctx.createRadialGradient(rx, floorY + rSize * 0.36, 4, rx, floorY + rSize * 0.36, rSize * 0.92);
      g.addColorStop(0, hexToRgba(color, 0.34));
      g.addColorStop(1, hexToRgba(color, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(rx, floorY + rSize * 0.36, rSize * 0.92, Math.max(14, rSize * 0.26), 0, 0, Math.PI * 2);
      ctx.fill();
    };
    drawGlassReflection(heroX, heroRadius, this.config.characters.hero.palette.bodyMid);
    if (objR > 4) {
      drawGlassReflection(objX, objR, item.color);
      drawContactShadow(ctx, objX, floorY, objR * 0.88, 0);
    }

    if (objR > 4) {
      if (item.gag === 'hard_tooth_break' && this.memeRig) {
        this.memeRig.render(ctx, { x: objX, y: objY, radius: objR * 0.85 });
      } else if (item.gag === 'villain_universe') {
        // Parallel "Villain-Only Universe" sphere packed with glowing villain silhouettes!
        ctx.save();
        ctx.shadowColor = this.config.characters.villain.palette.glowColor ?? '#FF006E';
        ctx.shadowBlur = 35;
        ctx.fillStyle = '#2E0948';
        ctx.beginPath();
        ctx.arc(objX, objY, objR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FF2A7A';
        ctx.lineWidth = 7;
        ctx.stroke();
        ctx.restore();
        this.villainRig.render(ctx, { x: objX, y: objY, radius: objR * 0.58, overrideExpression: 'evil' });
      } else if (item.propId) {
        drawProp(ctx, item.propId, { x: objX, y: objY, size: objR * 2, timeSec });
      } else {
        // Crisp luminous celestial/scale sphere
        ctx.save();
        ctx.shadowColor = item.color;
        ctx.shadowBlur = item.isInfinity ? 48 : 22;
        const grad = ctx.createRadialGradient(objX - objR * 0.3, objY - objR * 0.3, objR * 0.1, objX, objY, objR);
        grad.addColorStop(0, '#FFFFFF');
        grad.addColorStop(0.45, item.color);
        grad.addColorStop(1, '#0B0C10');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(objX, objY, objR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0B0C10';
        ctx.lineWidth = 6;
        ctx.stroke();
        ctx.restore();

        if (item.isInfinity) {
          drawOutlinedText(ctx, '∞', objX, objY, {
            font: buildCanvasFont('display', Math.max(42, objR * 1.05), 800),
            fillStyle: '#FEE364',
            strokeStyle: '#0B0C10',
            lineWidth: 8,
          });
        }
      }

      // Item Name & Scientific Measurement Label
      drawOutlinedText(ctx, item.name.toUpperCase(), objX, objY - objR - 54, {
        font: buildCanvasFont('display', this.config.format === '9:16' ? 32 : 40, 800),
        fillStyle: '#FFFFFF',
        strokeStyle: '#0B0C10',
        lineWidth: 7,
      });
      drawOutlinedText(ctx, item.displaySize, objX, objY - objR - 18, {
        font: buildCanvasFont('hud', 24, 800),
        fillStyle: '#FEE364',
        strokeStyle: '#0B0C10',
        lineWidth: 5,
      });
    }

    // Hero munching & Villain watching in shock!
    drawContactShadow(ctx, heroX, floorY, heroRadius, 0);
    this.heroRig.render(ctx, { x: heroX, y: heroY, radius: heroRadius });
    if (item.gag === 'villain_steal' || idx >= this.params.items.length - 2) {
      drawGlassReflection(
        width * 0.86,
        heroRadius * 0.65,
        this.config.characters.villain.palette.glowColor ?? '#FF2A7A',
      );
      drawContactShadow(ctx, width * 0.86, floorY, heroRadius * 0.65, 0);
      this.villainRig.render(ctx, { x: width * 0.86, y: floorY - heroRadius * 0.65, radius: heroRadius * 0.65 });
    }

    this.juice.renderParticles(ctx);
    this.juice.renderPopups(ctx);
    ctx.restore();

    renderHud(
      ctx,
      {
        format: this.config.format,
        width,
        height,
        hookText: this.config.hookText,
        levelBadgeText: item.chapterTitle.toUpperCase(),
        counterLabel: 'CURRENT SCALE',
        counterValue: item.displaySize,
        progress: {
          value: progress,
          heroColor: this.config.characters.hero.palette.bodyMid,
        },
        ctaText: idx === this.params.items.length - 1 ? this.config.ctaText : undefined,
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
    const perItem = Math.max(0.1, this.config.durationSec / this.params.items.length);
    let lastChapter = '';
    this.params.items.forEach((it, idx) => {
      if (it.chapterTitle !== lastChapter) {
        lastChapter = it.chapterTitle;
        const t = idx * perItem;
        chapters.push({
          timeSec: t,
          frameIndex: Math.round(t * this.config.fps),
          title: `${it.chapterTitle} (${it.displaySize})`,
        });
      }
    });
    return buildEpisodeMetadata(this.config, chapters);
  }
}
