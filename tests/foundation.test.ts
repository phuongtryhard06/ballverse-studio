import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, GlobalFonts, type SKRSContext2D } from '@napi-rs/canvas';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DESIGN_TOKENS,
  getSafeZonesForFormat,
  rectContains,
  rectsOverlap,
  rectToPixels,
} from '../src/engine/designTokens';
import {
  BUNDLED_FONTS,
  buildCanvasFont,
  DISPLAY_FONT_FAMILY,
  DISPLAY_FONT_NAME,
  generateFontFaceCss,
  HUD_FONT_FAMILY,
  HUD_FONT_NAME,
  registerEngineFonts,
  registerFontsWithGlobalFonts,
  registerNodeFonts,
} from '../src/engine/fonts';
import {
  BRIK_MEME,
  CHARACTER_PRESET_LIST,
  CHARACTER_PRESETS,
  cloneCast,
  cloneCharacterConfig,
  DEFAULT_CAST,
  getCharacterPreset,
  MOCHI_AND_BYTE,
  NOVA_HYBRID,
  PIP_HERO,
  SUNNY_AND_GRIM,
  VEX_VILLAIN,
} from '../src/engine/presets/characters';
import { createSeededRandom, hashSeed, normalizeSeed } from '../src/engine/prng';
import {
  FIXED_DT,
  FIXED_FPS,
  FORMAT_DIMENSIONS,
  type Canvas2DLike,
  type SafeZoneRect,
  type TemplateId,
  type TypedEpisodeConfig,
} from '../src/engine/types';
import {
  clamp,
  drawOutlinedText,
  drawRoundedRect,
  fitTextSize,
  hexToRgba,
  lerp,
  wrapText,
} from '../src/engine/utils/draw';

const PROJECT_ROOT = path.resolve(import.meta.dirname, '..');

function listTsFilesRecursive(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listTsFilesRecursive(full));
    } else if (entry.isFile() && entry.name.endsWith('.ts')) {
      results.push(full);
    }
  }
  return results;
}

function createSpyCanvasContext(charWidthRatio = 0.6): {
  ctx: Canvas2DLike;
  calls: Array<{ method: string; args: unknown[] }>;
} {
  const calls: Array<{ method: string; args: unknown[] }> = [];
  let currentFont = '700 16px sans-serif';
  let lineDash: number[] = [];

  const parseFontSize = (fontStr: string): number => {
    const match = /(\d+(?:\.\d+)?)px/.exec(fontStr);
    return match ? Number(match[1]) : 16;
  };

  const stateStack: Array<{ font: string; lineJoin: Canvas2DLike['lineJoin'] }> = [];

  const ctx: Canvas2DLike = {
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    miterLimit: 10,
    lineDashOffset: 0,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    shadowColor: 'transparent',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    get font() {
      return currentFont;
    },
    set font(val: string) {
      currentFont = val;
    },
    textAlign: 'start',
    textBaseline: 'alphabetic',

    save() {
      stateStack.push({ font: currentFont, lineJoin: this.lineJoin });
      calls.push({ method: 'save', args: [] });
    },
    restore() {
      const prev = stateStack.pop();
      if (prev) {
        currentFont = prev.font;
        this.lineJoin = prev.lineJoin;
      }
      calls.push({ method: 'restore', args: [] });
    },
    translate(x, y) {
      calls.push({ method: 'translate', args: [x, y] });
    },
    rotate(angle) {
      calls.push({ method: 'rotate', args: [angle] });
    },
    scale(x, y) {
      calls.push({ method: 'scale', args: [x, y] });
    },
    transform(a, b, c, d, e, f) {
      calls.push({ method: 'transform', args: [a, b, c, d, e, f] });
    },
    setTransform(a, b, c, d, e, f) {
      calls.push({ method: 'setTransform', args: [a, b, c, d, e, f] });
    },
    resetTransform() {
      calls.push({ method: 'resetTransform', args: [] });
    },
    beginPath() {
      calls.push({ method: 'beginPath', args: [] });
    },
    closePath() {
      calls.push({ method: 'closePath', args: [] });
    },
    moveTo(x, y) {
      calls.push({ method: 'moveTo', args: [x, y] });
    },
    lineTo(x, y) {
      calls.push({ method: 'lineTo', args: [x, y] });
    },
    arc(x, y, radius, startAngle, endAngle, counterclockwise) {
      calls.push({ method: 'arc', args: [x, y, radius, startAngle, endAngle, counterclockwise] });
    },
    arcTo(x1, y1, x2, y2, radius) {
      calls.push({ method: 'arcTo', args: [x1, y1, x2, y2, radius] });
    },
    ellipse(x, y, rx, ry, rot, sa, ea, ccw) {
      calls.push({ method: 'ellipse', args: [x, y, rx, ry, rot, sa, ea, ccw] });
    },
    quadraticCurveTo(cpx, cpy, x, y) {
      calls.push({ method: 'quadraticCurveTo', args: [cpx, cpy, x, y] });
    },
    bezierCurveTo(cp1x, cp1y, cp2x, cp2y, x, y) {
      calls.push({ method: 'bezierCurveTo', args: [cp1x, cp1y, cp2x, cp2y, x, y] });
    },
    rect(x, y, w, h) {
      calls.push({ method: 'rect', args: [x, y, w, h] });
    },
    fill(rule) {
      calls.push({ method: 'fill', args: [rule] });
    },
    stroke() {
      calls.push({ method: 'stroke', args: [] });
    },
    clip(rule) {
      calls.push({ method: 'clip', args: [rule] });
    },
    clearRect(x, y, w, h) {
      calls.push({ method: 'clearRect', args: [x, y, w, h] });
    },
    fillRect(x, y, w, h) {
      calls.push({ method: 'fillRect', args: [x, y, w, h] });
    },
    strokeRect(x, y, w, h) {
      calls.push({ method: 'strokeRect', args: [x, y, w, h] });
    },
    setLineDash(segments) {
      lineDash = [...segments];
      calls.push({ method: 'setLineDash', args: [segments] });
    },
    getLineDash() {
      return [...lineDash];
    },
    createLinearGradient() {
      return { addColorStop() {} };
    },
    createRadialGradient() {
      return { addColorStop() {} };
    },
    fillText(text, x, y, maxWidth) {
      calls.push({ method: 'fillText', args: [text, x, y, maxWidth, this.lineJoin] });
    },
    strokeText(text, x, y, maxWidth) {
      calls.push({ method: 'strokeText', args: [text, x, y, maxWidth, this.lineJoin] });
    },
    measureText(text) {
      const size = parseFontSize(currentFont);
      return { width: text.length * size * charWidthRatio };
    },
  };

  return { ctx, calls };
}

describe('1. Core Types & Canvas2DLike Strict Parity', () => {
  it('freezes 60fps constants and exact 9:16 & 16:9 resolutions', () => {
    expect(FIXED_FPS).toBe(60);
    expect(FIXED_DT).toBe(1 / 60);
    expect(FORMAT_DIMENSIONS['9:16']).toEqual({ width: 1080, height: 1920 });
    expect(FORMAT_DIMENSIONS['16:9']).toEqual({ width: 1920, height: 1080 });
  });

  it('proves compile-time strict assignability of DOM CanvasRenderingContext2D and Skia SKRSContext2D to Canvas2DLike', () => {
    type AssertAssignable<T, U> = T extends U ? true : never;
    const domCheck: AssertAssignable<CanvasRenderingContext2D, Canvas2DLike> = true;
    const skiaCheck: AssertAssignable<SKRSContext2D, Canvas2DLike> = true;
    expect(domCheck).toBe(true);
    expect(skiaCheck).toBe(true);

    const checkTemplateKey = <T extends TemplateId>(
      _cfg?: TypedEpisodeConfig<T>,
    ): boolean => true;
    expect(checkTemplateKey<'T1_ShortsPhysicsNote'>()).toBe(true);
    expect(checkTemplateKey<'T2_ShortsMultiplier'>()).toBe(true);
    expect(checkTemplateKey<'T3_ShortsDrama3Part'>()).toBe(true);
    expect(checkTemplateKey<'T4_Long10LivesGauntlet'>()).toBe(true);
    expect(checkTemplateKey<'T5_Long12StagesHeist'>()).toBe(true);
    expect(checkTemplateKey<'T6_LongSizeComparison'>()).toBe(true);
  });
});

describe('2. Mulberry32 PRNG Determinism & Edge Cases', () => {
  it('reproduces identical 1000-step sequences for identical seeds', () => {
    for (const seed of [42, 0, -1337, 3.14159]) {
      const a = createSeededRandom(seed);
      const b = createSeededRandom(seed);
      expect(a.seed).toBe(b.seed);
      for (let i = 0; i < 1000; i += 1) {
        expect(a.next()).toBe(b.next());
      }
    }
  });

  it('diverges cleanly across distinct seeds including floats and signs', () => {
    const pairs: Array<[number, number]> = [
      [1, 2],
      [0.1, 0.9],
      [-1, 1],
    ];
    for (const [s1, s2] of pairs) {
      const a = createSeededRandom(s1);
      const b = createSeededRandom(s2);
      const seqA = Array.from({ length: 16 }, () => a.next());
      const seqB = Array.from({ length: 16 }, () => b.next());
      expect(seqA).not.toEqual(seqB);
    }
  });

  it('maintains finite [0, 1) bounds and uniform mean over 10,000 draws', () => {
    const rng = createSeededRandom(20261122);
    let sum = 0;
    for (let i = 0; i < 10_000; i += 1) {
      const v = rng.next();
      expect(Number.isFinite(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      sum += v;
    }
    const mean = sum / 10_000;
    expect(mean).toBeGreaterThanOrEqual(0.47);
    expect(mean).toBeLessThanOrEqual(0.53);
  });

  it('normalizes non-finite seeds and -0 deterministically and replays via rng.seed', () => {
    for (const weird of [Number.NaN, Infinity, -Infinity, -0]) {
      const rng = createSeededRandom(weird);
      expect(Number.isInteger(rng.seed)).toBe(true);
      expect(rng.seed).toBeGreaterThanOrEqual(0);
      expect(rng.seed).toBeLessThanOrEqual(0xffffffff);
      const replay = createSeededRandom(rng.seed);
      expect(Array.from({ length: 32 }, () => rng.next())).toEqual(
        Array.from({ length: 32 }, () => replay.next()),
      );
    }
    expect(normalizeSeed(-0)).toBe(0);
  });

  it('handles range, int, chance, pick, and hashSeed edge cases', () => {
    const rng = createSeededRandom(99);

    for (let i = 0; i < 500; i += 1) {
      const v = rng.range(-10, 25);
      expect(v).toBeGreaterThanOrEqual(-10);
      expect(v).toBeLessThan(25);
    }
    expect(rng.range(5, 5)).toBe(5);
    expect(() => rng.range(10, 5)).toThrow(RangeError);
    expect(() => rng.range(Number.NaN, 5)).toThrow(RangeError);

    const seen = new Set<number>();
    for (let i = 0; i < 500; i += 1) {
      const n = rng.int(1, 4);
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(4);
      seen.add(n);
    }
    expect(seen).toEqual(new Set([1, 2, 3, 4]));
    expect(rng.int(7, 7)).toBe(7);
    expect(() => rng.int(8, 2)).toThrow(RangeError);
    expect(() => rng.int(0.2, 0.8)).toThrow(RangeError);
    expect(() => rng.int(Number.NaN, 5)).toThrow(RangeError);

    for (let i = 0; i < 20; i += 1) {
      expect(rng.chance(0)).toBe(false);
      expect(rng.chance(-1)).toBe(false);
      expect(rng.chance(Number.NaN)).toBe(false);
      expect(rng.chance(1)).toBe(true);
      expect(rng.chance(2)).toBe(true);
    }
    const coin = Array.from({ length: 100 }, () => rng.chance(0.5));
    expect(coin.includes(true)).toBe(true);
    expect(coin.includes(false)).toBe(true);

    expect(rng.pick(['only'])).toBe('only');
    const items = ['a', 'b', 'c'] as const;
    const p1 = createSeededRandom(7).pick(items);
    const p2 = createSeededRandom(7).pick(items);
    expect(p1).toBe(p2);
    expect(() => rng.pick([])).toThrow(RangeError);

    expect(hashSeed(42, 'stage-1')).toBe(hashSeed(42, 'stage-1'));
    expect(hashSeed(42, 'stage-1')).not.toBe(hashSeed(42, 'stage-2'));
    expect(hashSeed(42, 1)).toBe(hashSeed(42, 1));
    expect(hashSeed(42, 1)).not.toBe(hashSeed(42, 2));
  });
});

describe('3. Static Determinism & No-roundRect Guard across src/engine/', () => {
  it('enforces zero banned non-deterministic APIs and zero ctx.roundRect calls in src/engine/', () => {
    const engineDir = path.join(PROJECT_ROOT, 'src', 'engine');
    const files = listTsFilesRecursive(engineDir);
    expect(files.length).toBeGreaterThanOrEqual(6);

    const bannedPatterns: Array<{ name: string; regex: RegExp }> = [
      { name: 'Math.random', regex: /\bMath\.random\b/ },
      { name: 'Date.now', regex: /\bDate\.now\b/ },
      { name: 'performance.now', regex: /\bperformance\.now\b/ },
      { name: '.roundRect(', regex: /\.roundRect\s*\(/ },
    ];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      for (const { name, regex } of bannedPatterns) {
        expect(regex.test(content), `${path.relative(PROJECT_ROOT, file)} must not contain ${name}`).toBe(
          false,
        );
      }
    }
  });
});

describe('4. Design Tokens & Safe Zone Geometry (9:16 & 16:9)', () => {
  it('contains valid HEX colors, audio targets, typography bindings, and calibrated metrics', () => {
    const hexRegex = /^#[0-9A-Fa-f]{6}$/;
    for (const [key, val] of Object.entries(DEFAULT_DESIGN_TOKENS.palette)) {
      expect(val, `palette.${key}`).toMatch(hexRegex);
    }

    expect(DEFAULT_DESIGN_TOKENS.audio.sampleRate).toBe(48000);
    expect(DEFAULT_DESIGN_TOKENS.audio.targetLufs).toBe(-14);
    expect(DEFAULT_DESIGN_TOKENS.audio.truePeakDb).toBe(-1.0);
    expect(DEFAULT_DESIGN_TOKENS.typography.displayFontFamily).toBe(DISPLAY_FONT_FAMILY);
    expect(DEFAULT_DESIGN_TOKENS.typography.hudFontFamily).toBe(HUD_FONT_FAMILY);
    expect(DEFAULT_DESIGN_TOKENS.characterMetrics.outlineWidthRatio).toBe(0.075);
    expect(DEFAULT_DESIGN_TOKENS.characterMetrics.innerRimWidthRatio).toBe(0.045);
  });

  it('verifies exact 9:16 (1080x1920) & 16:9 (1920x1080) pixel clearances and zero overlaps', () => {
    const sz916 = getSafeZonesForFormat('9:16');
    const act916 = rectToPixels(sz916.actionSafe, 1080, 1920);
    expect(Math.round(act916.x)).toBe(48);
    expect(Math.round(act916.y)).toBe(288);
    expect(Math.round(act916.w)).toBe(840);
    expect(Math.round(act916.h)).toBe(960);

    const org916 = rectToPixels(sz916.organicSafe!, 1080, 1920);
    expect(Math.round(org916.y + org916.h)).toBe(1540);
    expect(Math.round(rectToPixels(sz916.blockedRegions[0]!, 1080, 1920).h)).toBe(288);
    expect(Math.round(rectToPixels(sz916.blockedRegions[1]!, 1080, 1920).w)).toBe(48);
    expect(Math.round(rectToPixels(sz916.blockedRegions[2]!, 1080, 1920).w)).toBe(192);
    const strictBotPx =
      rectToPixels(sz916.blockedRegions[3]!, 1080, 1920).h +
      rectToPixels(sz916.blockedRegions[4]!, 1080, 1920).h;
    expect(Math.round(strictBotPx)).toBe(672);
    expect(Math.round(rectToPixels(sz916.blockedRegions[4]!, 1080, 1920).h)).toBe(380);

    const sz169 = getSafeZonesForFormat('16:9');
    const act169 = rectToPixels(sz169.actionSafe, 1920, 1080);
    const title169 = rectToPixels(sz169.titleSafe!, 1920, 1080);
    expect(Math.round(act169.w)).toBe(1728);
    expect(Math.round(act169.h)).toBe(972);
    expect(Math.round(title169.w)).toBe(1536);
    expect(Math.round(title169.h)).toBe(864);
    const scrubber169 = rectToPixels(sz169.blockedRegions[3]!, 1920, 1080);
    expect(Math.round(scrubber169.y)).toBe(980);
    expect(Math.round(scrubber169.h)).toBe(100);
    const badge169 = rectToPixels(sz169.blockedRegions[4]!, 1920, 1080);
    expect(Math.round(badge169.x)).toBe(1590);
    expect(Math.round(badge169.y)).toBe(945);
    expect(Math.round(badge169.w)).toBe(330);
    expect(Math.round(badge169.h)).toBe(135);

    const unitBounds: SafeZoneRect = { x: 0, y: 0, w: 1, h: 1 };
    for (const fmt of ['9:16', '16:9'] as const) {
      const sz = getSafeZonesForFormat(fmt);
      const hudRects: Array<[string, SafeZoneRect]> = [
        ['hookBanner', sz.hookBanner],
        ['livesBar', sz.livesBar],
        ['levelBadge', sz.levelBadge],
        ['counterBox', sz.counterBox],
        ['progressBar', sz.progressBar],
        ['ctaBanner', sz.ctaBanner],
      ];

      expect(rectContains(unitBounds, sz.actionSafe)).toBe(true);
      for (const blocked of sz.blockedRegions) {
        expect(rectContains(unitBounds, blocked)).toBe(true);
      }

      for (const [name, rect] of hudRects) {
        expect(rectContains(unitBounds, rect), `${fmt} ${name} in [0,1]`).toBe(true);
        expect(rectContains(sz.actionSafe, rect), `${fmt} ${name} inside actionSafe`).toBe(true);
        for (const blocked of sz.blockedRegions) {
          expect(
            rectsOverlap(rect, blocked),
            `${fmt} ${name} must not overlap blocked region ${blocked.label}`,
          ).toBe(false);
        }
      }

      for (let i = 0; i < hudRects.length; i += 1) {
        for (let j = i + 1; j < hudRects.length; j += 1) {
          const [nameA, rectA] = hudRects[i]!;
          const [nameB, rectB] = hudRects[j]!;
          expect(
            rectsOverlap(rectA, rectB),
            `${fmt} HUD rects ${nameA} and ${nameB} must not overlap`,
          ).toBe(false);
        }
      }
    }
  });
});

describe('5. Drawing & Math Utilities (src/engine/utils/draw.ts)', () => {
  it('handles clamp, lerp, and hexToRgba across valid & malformed inputs', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-3, 0, 10)).toBe(0);
    expect(clamp(15, 0, 10)).toBe(10);
    expect(clamp(5, 10, 0)).toBe(5);
    expect(clamp(Number.NaN, 2, 8)).toBe(2);

    expect(lerp(10, 20, 0)).toBe(10);
    expect(lerp(10, 20, 0.5)).toBe(15);
    expect(lerp(10, 20, 1)).toBe(20);
    expect(lerp(10, 20, 1.5)).toBe(25);

    expect(hexToRgba('#FFF', 0.5)).toBe('rgba(255, 255, 255, 0.5)');
    expect(hexToRgba('#0B0C10', 1)).toBe('rgba(11, 12, 16, 1)');
    expect(hexToRgba('FF006E', 2)).toBe('rgba(255, 0, 110, 1)');
    expect(hexToRgba('#F008', 1)).toBe('rgba(255, 0, 0, 0.5333)');
    expect(hexToRgba('#FF000080', 0.5)).toBe('rgba(255, 0, 0, 0.251)');
    expect(hexToRgba('not-a-color', 0.4)).toBe('rgba(0, 0, 0, 0.4)');
    expect(hexToRgba('#12', -1)).toBe('rgba(0, 0, 0, 0)');
  });

  it('traces rounded rects cleanly without calling native roundRect', () => {
    const { ctx, calls } = createSpyCanvasContext();
    drawRoundedRect(ctx, 10, 20, 200, 80, 16);
    drawRoundedRect(ctx, 10, 20, 200, 80, 0);
    drawRoundedRect(ctx, 10, 20, 200, 80, 9999);
    drawRoundedRect(ctx, 10, 20, 200, 80, [8, 16, 4, 24]);
    drawRoundedRect(ctx, 210, 100, -200, -80, -5);
    drawRoundedRect(ctx, 10, 20, 0, 80, 12);

    expect(calls.some((c) => c.method === 'beginPath')).toBe(true);
    expect(calls.some((c) => c.method === 'arcTo')).toBe(true);
    expect(calls.some((c) => c.method === 'closePath')).toBe(true);
    expect(calls.some((c) => c.method === 'fill' || c.method === 'stroke')).toBe(false);
  });

  it('draws outlined text with balanced save/restore, round joins, stroke before fill, and optional extrusion', () => {
    const { ctx, calls } = createSpyCanvasContext();
    drawOutlinedText(ctx, '', 100, 100);
    expect(calls.length).toBe(0);

    drawOutlinedText(ctx, 'LEVEL 12', 100, 50, {
      font: buildCanvasFont('display', 48),
      fillStyle: '#FEE364',
      strokeStyle: '#0B0C10',
      lineWidth: 8,
      extrudeOffsetY: 5,
    });

    const saves = calls.filter((c) => c.method === 'save').length;
    const restores = calls.filter((c) => c.method === 'restore').length;
    expect(saves).toBe(1);
    expect(restores).toBe(1);

    const textCalls = calls.filter((c) => c.method === 'strokeText' || c.method === 'fillText');
    expect(textCalls.length).toBe(4);
    expect(textCalls[0]!.method).toBe('strokeText');
    expect(textCalls[0]!.args[2]).toBe(55);
    expect(textCalls[2]!.method).toBe('strokeText');
    expect(textCalls[2]!.args[2]).toBe(50);
    expect(textCalls[3]!.method).toBe('fillText');
    expect(textCalls[3]!.args[2]).toBe(50);
    expect(textCalls[2]!.args[4]).toBe('round');
  });

  it('fits and wraps text cleanly across edge cases while restoring ctx.font', () => {
    const { ctx } = createSpyCanvasContext(0.6);
    ctx.font = '400 22px original';

    const wideFit = fitTextSize(ctx, 'CAN VEX CATCH PIP IN 12 LEVELS?', 300, DISPLAY_FONT_FAMILY, 72, 14);
    expect(wideFit).toBeGreaterThanOrEqual(14);
    expect(wideFit).toBeLessThan(72);
    expect(ctx.font).toBe('400 22px original');

    expect(fitTextSize(ctx, 'HI', 300, DISPLAY_FONT_FAMILY, 72, 14)).toBe(72);
    expect(fitTextSize(ctx, 'EXTREMELY LONG UNFITTABLE HEADLINE TEXT', 40, DISPLAY_FONT_FAMILY, 72, 14)).toBe(14);
    expect(fitTextSize(ctx, '', 300, DISPLAY_FONT_FAMILY, 60, 12)).toBe(60);
    expect(fitTextSize(ctx, 'TEST', 0, DISPLAY_FONT_FAMILY, 60, 12)).toBe(12);
    expect(fitTextSize(ctx, 'TEST', 300, DISPLAY_FONT_FAMILY, 12, 60)).toBe(60);

    expect(wrapText(ctx, '   \n  ', 200)).toEqual([]);
    const wrapped = wrapText(ctx, 'First line\nSecond line with many words to wrap cleanly', 180, '700 20px sans-serif');
    expect(wrapped[0]).toBe('First line');
    expect(wrapped.length).toBeGreaterThan(2);

    const broken = wrapText(ctx, 'SUPERCALIFRAGILISTICEXPIALIDOCIOUS', 80, '700 20px sans-serif');
    expect(broken.length).toBeGreaterThan(2);
    expect(broken.join('')).toBe('SUPERCALIFRAGILISTICEXPIALIDOCIOUS');
    expect(ctx.font).toBe('400 22px original');
  });
});

describe('6. Copyright-Safe Character Presets', () => {
  it('defines original Studio Bible cast + 2 alternate casts with zero competitor IP overlap', () => {
    const hexRegex = /^#[0-9A-Fa-f]{6}$/;
    expect(PIP_HERO.role).toBe('hero');
    expect(VEX_VILLAIN.role).toBe('villain');
    expect(BRIK_MEME.role).toBe('meme');
    expect(NOVA_HYBRID.role).toBe('hybrid');

    expect(CHARACTER_PRESET_LIST).toHaveLength(3);
    expect(CHARACTER_PRESET_LIST).toEqual([DEFAULT_CAST, SUNNY_AND_GRIM, MOCHI_AND_BYTE]);

    for (const cast of CHARACTER_PRESET_LIST) {
      expect(getCharacterPreset(cast.id)).toBe(cast);
      expect(CHARACTER_PRESETS[cast.id]).toBe(cast);
      for (const ch of [cast.hero, cast.villain, cast.meme, cast.hybrid]) {
        expect(ch.palette.bodyInner).toMatch(hexRegex);
        expect(ch.palette.bodyMid).toMatch(hexRegex);
        expect(ch.palette.bodyOuter).toMatch(hexRegex);
        expect(ch.palette.outlineColor).toMatch(hexRegex);
        expect(ch.palette.outlineWidthRatio).toBeGreaterThanOrEqual(0.02);
        expect(ch.palette.outlineWidthRatio).toBeLessThanOrEqual(0.2);
      }
      expect(cast.villain.palette.glowBlurRatio).toBeGreaterThan(0);
      expect(cast.villain.palette.glowColor).toMatch(hexRegex);
      expect(cast.hybrid.palette.glowBlurRatio).toBeGreaterThan(0);
      expect(cast.hybrid.palette.glowColor).toMatch(hexRegex);
    }

    const serialized = JSON.stringify(CHARACTER_PRESET_LIST);
    expect(/\b(seed|kevin|nokia|seedpit)\b/i.test(serialized)).toBe(false);
  });

  it('deep-clones character configs and casts without mutating frozen singletons', () => {
    const clonedHero = cloneCharacterConfig(PIP_HERO);
    clonedHero.palette.bodyMid = '#000000';
    clonedHero.accessory.type = 'crown';
    expect(PIP_HERO.palette.bodyMid).toBe('#4AE8C6');
    expect(PIP_HERO.accessory.type).toBe('sprout');

    const clonedCast = cloneCast(DEFAULT_CAST);
    clonedCast.villain.face.eyeColor = '#00FF00';
    expect(VEX_VILLAIN.face.eyeColor).toBe('#FF2A7A');
  });
});

describe('7. Vendored Static OFL Fonts, @napi-rs/canvas Skia & FFmpeg Toolchain', () => {
  it('verifies static TrueType magic bytes (00 01 00 00, glyf present, fvar absent) & OFL-LICENSES.txt', () => {
    const fontsDir = path.join(PROJECT_ROOT, 'public', 'fonts');
    for (const spec of BUNDLED_FONTS) {
      const buf = fs.readFileSync(path.join(fontsDir, spec.fileName));
      expect(buf.subarray(0, 4).equals(Buffer.from([0x00, 0x01, 0x00, 0x00]))).toBe(true);
      const numTables = buf.readUInt16BE(4);
      const tags = new Set<string>();
      for (let i = 0; i < numTables; i += 1) {
        tags.add(buf.subarray(12 + i * 16, 16 + i * 16).toString('latin1'));
      }
      expect(tags.has('glyf')).toBe(true);
      expect(tags.has('fvar')).toBe(false);
    }

    const licenseText = fs.readFileSync(path.join(fontsDir, 'OFL-LICENSES.txt'), 'utf8');
    expect(licenseText).toContain('SIL OPEN FONT LICENSE Version 1.1');
    expect(licenseText).toContain('LilitaOne-Regular.ttf');
    expect(licenseText).toContain('Montserrat-ExtraBold.ttf');
  });

  it('generates matching @font-face CSS, registers fonts in Skia GlobalFonts idempotently, and renders non-blank Skia pixels', async () => {
    expect(registerEngineFonts).toBe(registerNodeFonts);

    const css = generateFontFaceCss();
    expect(css).toContain(`font-family: '${DISPLAY_FONT_NAME}'`);
    expect(css).toContain(`font-family: '${HUD_FONT_NAME}'`);
    expect(css).toContain('font-weight: 100 900');

    expect(buildCanvasFont('display', 48)).toBe(`700 48px ${DISPLAY_FONT_FAMILY}`);
    expect(buildCanvasFont('hud', 28, 800)).toBe(`800 28px ${HUD_FONT_FAMILY}`);

    // Pure DI helper check on synthetic registry
    const fakeSet = new Set<string>();
    const diRes = registerFontsWithGlobalFonts(
      {
        has: (name) => fakeSet.has(name),
        registerFromPath: (_p, alias) => {
          if (alias) fakeSet.add(alias);
          return alias ?? 'ok';
        },
      },
      (fn) => `/virtual/${fn}`,
      () => true,
    );
    expect(diRes.missing).toEqual([]);
    expect(diRes.registered).toEqual([DISPLAY_FONT_NAME, HUD_FONT_NAME]);

    // Real Node + @napi-rs/canvas registration
    const first = await registerNodeFonts();
    expect(first.missing).toEqual([]);
    expect(GlobalFonts.has(DISPLAY_FONT_NAME)).toBe(true);
    expect(GlobalFonts.has(HUD_FONT_NAME)).toBe(true);

    const second = await registerNodeFonts();
    expect(second.alreadyLoaded).toBe(true);
    expect(second.missing).toEqual([]);

    // Real Skia render test (zero cast: SKRSContext2D directly as Canvas2DLike)
    const canvas = createCanvas(400, 160);
    const ctx: Canvas2DLike = canvas.getContext('2d');
    ctx.fillStyle = '#131B3A';
    ctx.fillRect(0, 0, 400, 160);

    drawRoundedRect(ctx, 20, 20, 360, 120, 24);
    ctx.fillStyle = '#1E0B36';
    ctx.fill();
    ctx.strokeStyle = '#FF2A7A';
    ctx.lineWidth = 6;
    ctx.stroke();

    drawOutlinedText(ctx, 'LEVEL 12', 200, 66, {
      font: buildCanvasFont('display', 44),
      fillStyle: '#FEE364',
      strokeStyle: '#0B0C10',
      lineWidth: 8,
    });
    drawOutlinedText(ctx, '10 LIVES → ∞', 200, 114, {
      font: buildCanvasFont('hud', 24, 800),
      fillStyle: '#FFFFFF',
      strokeStyle: '#0B0C10',
      lineWidth: 5,
    });

    const rgba = canvas.data();
    expect(rgba.length).toBe(400 * 160 * 4);
    let nonBgPixels = 0;
    for (let i = 0; i < rgba.length; i += 4) {
      if (rgba[i] !== 0x13 || rgba[i + 1] !== 0x1b || rgba[i + 2] !== 0x3a) {
        nonBgPixels += 1;
      }
    }
    expect(nonBgPixels).toBeGreaterThan(2000);
  });

  it('allocates full 1080x1920 @napi-rs/canvas raw RGBA buffer of exactly 8,294,400 bytes', () => {
    const fullCanvas = createCanvas(1080, 1920);
    const ctx = fullCanvas.getContext('2d');
    ctx.fillStyle = '#0B0C10';
    ctx.fillRect(0, 0, 1080, 1920);
    const buf = fullCanvas.data();
    expect(buf.length).toBe(1080 * 1920 * 4);
    expect(buf.length).toBe(8_294_400);
    expect(buf[0]).toBe(0x0b);
    expect(buf[1]).toBe(0x0c);
    expect(buf[2]).toBe(0x10);
    expect(buf[3]).toBe(0xff);
  });

  it('verifies full Ubuntu ffmpeg and ffprobe CLI availability with required encoders and filters', () => {
    const ffmpegVer = execFileSync('ffmpeg', ['-version'], { encoding: 'utf8' });
    const ffprobeVer = execFileSync('ffprobe', ['-version'], { encoding: 'utf8' });
    expect(ffmpegVer).toContain('ffmpeg version');
    expect(ffprobeVer).toContain('ffprobe version');

    const encoders = execFileSync('ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8' });
    expect(encoders).toMatch(/\blibx264\b/);
    expect(encoders).toMatch(/\baac\b/);

    const filters = execFileSync('ffmpeg', ['-hide_banner', '-filters'], { encoding: 'utf8' });
    for (const flt of ['loudnorm', 'ebur128', 'tile', 'select', 'showinfo', 'volumedetect']) {
      expect(filters, `ffmpeg filter ${flt}`).toMatch(new RegExp(`\\b${flt}\\b`));
    }
  });
});
