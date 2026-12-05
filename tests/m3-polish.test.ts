import fs from 'node:fs';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { describe, expect, it } from 'vitest';
import { assertZeroIpLeaks } from '../src/cli/crawl';
import { DirectorCamera, computeTetherAnchorPoint } from '../src/engine/CameraAndHUD';
import { CharacterRig } from '../src/engine/CharacterRig';
import { DEFAULT_DESIGN_TOKENS, getSafeZonesForFormat, rectToPixels } from '../src/engine/designTokens';
import { registerNodeFonts } from '../src/engine/fonts';
import { PIP_HERO } from '../src/engine/presets/characters';
import { drawDetailedCottage } from '../src/engine/scenery/architecture';
import { getBuiltinPresets } from '../src/engine/templates';
import { T3ShortsDrama3PartEngine } from '../src/engine/templates/T3_ShortsDrama3Part';
import {
  T9LongStoryAdventureMovieEngine,
  computeChapterSplashRect,
  computeTetherBubbleRect,
  rectsOverlapPadded,
  resolveT9OverlayPositions,
} from '../src/engine/templates/T9_LongStoryAdventureMovie';
import { renderThumbnailPngBuffer } from '../src/engine/ThumbnailGen';
import type { AudioEvent, Canvas2DLike, EpisodeConfig, T3Params, T9Params } from '../src/engine/types';
import { validateEpisodeConfig } from '../src/engine/validation';

describe('Milestone M3 — Engine Polish Fixes (Cottage Roof, Spicy Fire, T9/HUD Collision Resolution & Beat BGM Drops)', () => {
  it('clips cottage roof shingles cleanly inside trapezoid and re-traces roof contour after ctx.restore()', () => {
    const w = 400;
    const h = 300;
    const canvas = createCanvas(w, h);
    const ctx = canvas.getContext('2d') as unknown as Canvas2DLike;

    drawDetailedCottage(ctx, 200, 260, 160, 160, 1.0, { timeSec: 0 });
    const data = canvas.data();
    const alphaAt = (px: number, py: number): number => data[(py * w + px) * 4 + 3] ?? 0;

    // Outside slanted roof edges on left & right (well left/right of ridge and chimney) must be transparent!
    // Left roof slant goes from (142.4, 93.6) to (104, 167); at y=110..145, x=106..114 is strictly outside slant.
    // Right roof slant goes from (257.6, 93.6) to (296, 167); at y=110..145, x=286..294 is strictly outside slant.
    for (const [x, y] of [
      [106, 118],
      [108, 130],
      [110, 142],
      [292, 118],
      [290, 130],
      [288, 142],
    ] as const) {
      expect(alphaAt(x, y), `leaked stroke outside roof at (${x}, ${y})`).toBe(0);
    }

    // Inside roof trapezoid must be painted solidly
    expect(alphaAt(200, 128)).toBe(255);
  });

  it('renders spicy_fire over cyan PIP_HERO as vibrant fiery orange/red without muddy olive blending', () => {
    const w = 300;
    const h = 300;
    const canvas = createCanvas(w, h);
    const ctx = canvas.getContext('2d') as unknown as Canvas2DLike;
    const rig = new CharacterRig(PIP_HERO, 19);

    rig.render(ctx, {
      x: 150,
      y: 150,
      radius: 80,
      overrideExpression: 'surprised',
      materialEffect: 'spicy_fire',
    });

    const data = canvas.data();
    const rgbaAt = (px: number, py: number): [number, number, number, number] => {
      const idx = (py * w + px) * 4;
      return [data[idx]!, data[idx + 1]!, data[idx + 2]!, data[idx + 3]!];
    };

    // Sample lower belly and lower-left/right body flanks (away from eyes/mouth/specular highlight)
    for (const [sx, sy] of [
      [150, 200],
      [115, 175],
      [185, 175],
    ] as const) {
      const [r, g, b, a] = rgbaAt(sx, sy);
      expect(a).toBe(255);
      expect(r, `red channel at (${sx}, ${sy})`).toBeGreaterThan(170);
      expect(r - g, `red-over-green fiery warmth at (${sx}, ${sy})`).toBeGreaterThan(35);
      expect(r - b, `red-over-blue fiery saturation at (${sx}, ${sy})`).toBeGreaterThan(95);
    }
  });

  it('anchors tether lines on character outer rim, clears 9:16 chapterSplash, suppresses stacked emotes, and keeps thoughtChain/comicPopup clear of HUD/tether/safe margins', async () => {
    await registerNodeFonts();

    // 1. Tether line anchor point sits at actorScreenR * 0.72 toward bubbleCenter
    const targetCenter = { x: 420, y: 740 };
    const bubbleCenter = { x: 220, y: 240 };
    const anchor = computeTetherAnchorPoint(targetCenter, bubbleCenter, 60);
    const distFromCenter = Math.hypot(anchor.x - targetCenter.x, anchor.y - targetCenter.y);
    expect(distFromCenter).toBeCloseTo(60 * 0.72, 2);
    expect(anchor.x).toBeLessThan(targetCenter.x);
    expect(anchor.y).toBeLessThan(targetCenter.y);

    // 2. 9:16 tetheredCam at h*0.315 clears chapterSplash at h*0.215
    const splash9 = computeChapterSplashRect('9:16', 1080, 1920, true);
    const tetherHero9 = computeTetherBubbleRect({ x: 1080 * 0.2, y: 1920 * 0.315 }, 46, 1, 'Pip');
    const tetherVil9 = computeTetherBubbleRect({ x: 1080 * 0.72, y: 1920 * 0.315 }, 46, 1, 'Vex');
    expect(rectsOverlapPadded(splash9, tetherHero9, 12)).toBe(false);
    expect(rectsOverlapPadded(splash9, tetherVil9, 12)).toBe(false);

    // 3. Collision-free resolution in 9:16 & 16:9 under zoom and close actor placement
    for (const format of ['16:9', '9:16'] as const) {
      const w = format === '9:16' ? 1080 : 1920;
      const h = format === '9:16' ? 1920 : 1080;
      const cam = new DirectorCamera();
      cam.reset(0, -h * 0.14, 1.42);
      const splash = computeChapterSplashRect(format, w, h, true);
      const tetherY = format === '9:16' ? h * 0.315 : h * 0.22;
      const tRadius = format === '9:16' ? 46 : 56;
      const tRects = [
        computeTetherBubbleRect({ x: format === '9:16' ? w * 0.2 : w * 0.135, y: tetherY }, tRadius, 1, 'Pip'),
        computeTetherBubbleRect({ x: format === '9:16' ? w * 0.72 : w * 0.865, y: tetherY }, tRadius, 1, 'Vex'),
      ];

      const res = resolveT9OverlayPositions({
        camera: cam,
        format,
        width: w,
        height: h,
        heroPos: { x: w * 0.42, y: h * 0.46 },
        villainPos: { x: w * 0.56, y: h * 0.46 },
        radius: format === '9:16' ? 54 : 62,
        thoughtChain: { actor: 'hero', icons: ['sprout', 'arrow_right', 'heart'], arrow: true },
        burstText: 'BONK!!',
        burstTarget: 'hero',
        heroEmote: 'exclamation',
        villainEmote: 'anger',
        tetherRects: tRects,
        chapterSplashRect: splash,
      });

      // Hero emote suppressed because both thoughtChain and comicPopup target hero
      expect(res.suppressHeroEmote).toBe(true);
      expect(res.heroEmoteWorld).toBeUndefined();
      // Villain emote stays active since comicPopup targets hero
      expect(res.suppressVillainEmote).toBe(false);
      expect(res.villainEmoteScreenRect).toBeDefined();

      const tcRect = res.thoughtChainScreenRect!;
      const popRect = res.comicPopupScreenRect!;
      expect(tcRect).toBeDefined();
      expect(popRect).toBeDefined();
      // Separated by >= 14px
      expect(rectsOverlapPadded(tcRect, popRect, 13.5)).toBe(false);

      // Clear of tetheredCam rects (16px padding) and chapterSplash
      for (const tr of tRects) {
        expect(rectsOverlapPadded(tcRect, tr, 15.5)).toBe(false);
        expect(rectsOverlapPadded(popRect, tr, 15.5)).toBe(false);
      }
      expect(rectsOverlapPadded(tcRect, splash, 13.5)).toBe(false);
      expect(rectsOverlapPadded(popRect, splash, 13.5)).toBe(false);

      // Inside actionSafe margins
      const safe = rectToPixels(getSafeZonesForFormat(format, DEFAULT_DESIGN_TOKENS).actionSafe, w, h);
      for (const box of [tcRect, popRect, res.villainEmoteScreenRect!]) {
        expect(box.x).toBeGreaterThanOrEqual(safe.x - 0.5);
        expect(box.y).toBeGreaterThanOrEqual(safe.y - 0.5);
        expect(box.x + box.w).toBeLessThanOrEqual(safe.x + safe.w + 0.5);
        expect(box.y + box.h).toBeLessThanOrEqual(safe.y + safe.h + 0.5);
      }
    }

    // 4. T9 beat-level bgmMood: 'silent' triggers duck and restores act bgmMood on next beat
    const base = getBuiltinPresets().find((p) => p.templateId === 'T9_LongStoryAdventureMovie')!.config;
    const silentBeatCfg: EpisodeConfig = {
      ...base,
      id: 'm3_silent_beat_test',
      fps: 30,
      durationSec: 12,
      params: {
        movieTitle: 'SILENT BEAT TEST',
        logline: 'Beat BGM duck check',
        showCinematicBars: false,
        hudStyle: 'cinema_clean',
        silentActing: true,
        endingCardText: 'DONE',
        acts: [
          {
            actNumber: 1,
            title: 'Zero-G Gag',
            locationLabel: 'GRAVITY',
            scenery: 'gravity_chamber',
            weather: 'clear',
            transitionIn: 'none',
            durationSec: 10,
            bgmMood: 'playful',
            narrationSubtitle: '',
            beats: [
              {
                offsetRatio: 0,
                caption: 'Setup',
                action: 'travel',
                heroPos: { x: 0.3, y: 0.72 },
                villainPos: { x: 0.72, y: 0.72 },
                heroExpression: 'surprised',
                villainExpression: 'evil',
              },
              {
                offsetRatio: 0.35,
                caption: 'Silence drop',
                action: 'sneak',
                bgmMood: 'silent',
                heroPos: { x: 0.42, y: 0.72 },
                villainPos: { x: 0.72, y: 0.72 },
                heroExpression: 'eating',
                villainExpression: 'panic',
              },
              {
                offsetRatio: 0.7,
                caption: 'Punchline',
                action: 'celebrate',
                heroPos: { x: 0.48, y: 0.72 },
                villainPos: { x: 0.76, y: 0.72 },
                heroExpression: 'happy',
                villainExpression: 'angry',
              },
            ],
          },
        ],
      },
    };

    const eng = new T9LongStoryAdventureMovieEngine();
    eng.init(42, silentBeatCfg);
    const events: AudioEvent[] = [];
    for (let f = 0; f < 360; f += 1) {
      eng.step(1 / 30);
      events.push(...eng.drainAudioEvents());
    }
    const moods = events.filter((e) => e.type === 'bgm_mood').map((e) => e.bgmMood);
    expect(moods).toContain('silent');
    const silentIdx = moods.indexOf('silent');
    expect(moods.slice(silentIdx + 1)).toContain('playful');
  });

  it('validates both original M3 episodes (zero IP leaks, 14 acts / 56 unique beats, T9+T3 simulation, chapters & thumbnails)', async () => {
    await registerNodeFonts();
    const rootDir = path.resolve(__dirname, '..');

    const longCfg = JSON.parse(
      fs.readFileSync(path.join(rootDir, 'episodes', 'm3_star_sprout_odyssey_16x9.json'), 'utf8'),
    ) as EpisodeConfig;
    const shortCfg = JSON.parse(
      fs.readFileSync(path.join(rootDir, 'episodes', 'm3_star_sprout_short_9x16.json'), 'utf8'),
    ) as EpisodeConfig;

    expect(validateEpisodeConfig(longCfg).valid).toBe(true);
    expect(validateEpisodeConfig(shortCfg).valid).toBe(true);
    expect(() => assertZeroIpLeaks(longCfg)).not.toThrow();
    expect(() => assertZeroIpLeaks(shortCfg)).not.toThrow();

    // Long-form checks: 14 acts, 56 unique beats, zero duplicate captions/beatSpecs/positions
    const t9p = longCfg.params as unknown as T9Params;
    expect(longCfg.durationSec).toBe(495);
    expect(longCfg.fps).toBe(30);
    expect(t9p.silentActing).toBe(true);
    expect(t9p.showCinematicBars).toBe(false);
    expect(t9p.acts).toHaveLength(14);
    const allBeats = t9p.acts.flatMap((a) => a.beats);
    expect(allBeats.length).toBe(56);
    expect(new Set(allBeats.map((b) => b.caption)).size).toBe(56);
    expect(new Set(allBeats.map((b) => JSON.stringify(b.beatSpec))).size).toBe(56);
    expect(new Set(allBeats.map((b) => JSON.stringify([b.heroPos, b.villainPos]))).size).toBe(56);

    const t9 = new T9LongStoryAdventureMovieEngine();
    t9.init(longCfg.seed, longCfg);
    const sampleFrames = new Set<number>([100, 350, 1200, 2300, 3400, 5600, 8200, 11400, 14400]);
    const cLong = createCanvas(480, 270);
    const ctxLong = cLong.getContext('2d') as unknown as Canvas2DLike;
    const renderedHashes = new Set<string>();
    const longEvents: AudioEvent[] = [];

    for (let f = 0; f < 14850; f += 1) {
      t9.step(1 / 30);
      longEvents.push(...t9.drainAudioEvents());
      if (sampleFrames.has(f)) {
        t9.render(ctxLong, 480, 270, { showSafeZones: false });
        renderedHashes.add(Buffer.from(cLong.data()).toString('base64').slice(0, 64));
      }
    }
    expect(renderedHashes.size).toBe(sampleFrames.size);
    const longMoods = longEvents.filter((e) => e.type === 'bgm_mood').map((e) => e.bgmMood);
    expect(longMoods).toContain('silent');
    const meta = t9.getMetadata();
    expect(meta.chapters.length).toBe(15);
    expect(meta.description.match(/Chapters:/gi) ?? []).toHaveLength(1);

    // Paired 9:16 Short checks: silent captions, empty hookText, T3 simulation
    const t3p = shortCfg.params as unknown as T3Params;
    expect(shortCfg.durationSec).toBe(42);
    expect(shortCfg.fps).toBe(60);
    expect(shortCfg.hookText).toBe('');
    expect(t3p.scenes).toHaveLength(3);
    for (const sc of t3p.scenes) {
      for (const b of sc.beats) {
        expect(b.caption).toBe('');
      }
    }

    const t3 = new T3ShortsDrama3PartEngine();
    t3.init(shortCfg.seed, shortCfg);
    const cShort = createCanvas(270, 480);
    const ctxShort = cShort.getContext('2d') as unknown as Canvas2DLike;
    for (let f = 0; f < 2520; f += 1) {
      t3.step(1 / 60);
      if (f === 120 || f === 1080 || f === 2100) {
        t3.render(ctxShort, 270, 480, { showSafeZones: false });
      }
    }
    expect(cShort.data().some((b) => b > 100)).toBe(true);

    // Thumbnail rendering checks
    const longThumb = await renderThumbnailPngBuffer(longCfg);
    const shortThumb = await renderThumbnailPngBuffer(shortCfg);
    expect(longThumb.byteLength).toBeGreaterThan(20_000);
    expect(shortThumb.byteLength).toBeGreaterThan(20_000);
  }, 30_000);
});
