import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { createCanvas } from '@napi-rs/canvas';
import { describe, expect, it } from 'vitest';
import { registerNodeFonts } from '../src/engine/fonts';
import {
  drawContactShadow,
  drawFloorReflection,
  drawHazardStripe,
  drawSceneryBackground,
  drawSceneryForeground,
  isIndustrialScenery,
  SCENERY_THEME_CATALOG,
  SCENERY_THEMES,
  SCENERY_VARIANTS,
} from '../src/engine/SceneryEngine';
import { getBuiltinPresets } from '../src/engine/templates';
import {
  renderThumbnailPngBuffer,
  THUMBNAIL_HEIGHT,
  THUMBNAIL_WIDTH,
} from '../src/engine/ThumbnailGen';
import type {
  Canvas2DLike,
  PropId,
  SceneryTheme,
  SceneryVariant,
  ThumbnailLayout,
} from '../src/engine/types';
import { drawProp } from '../src/engine/VectorProps';

const PROJECT_ROOT = path.resolve(import.meta.dirname, '..');

function sha256(buf: Buffer | Uint8Array): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function listTsFilesRecursive(dir: string): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listTsFilesRecursive(full));
    } else if (entry.isFile() && entry.name.endsWith('.ts')) {
      out.push(full);
    }
  }
  return out;
}

describe('Milestone M9 — Studio-Grade 2D Scenery Craft, Purity, Determinism & 1080p Perf Gate', () => {
  it('preserves SCENERY_THEMES (14), adds SCENERY_VARIANTS (12), and enforces exact isIndustrialScenery truth table', () => {
    expect(SCENERY_THEMES).toHaveLength(14);
    expect(SCENERY_THEME_CATALOG).toHaveLength(14);
    expect(SCENERY_VARIANTS).toHaveLength(12);

    const expectedIndustrial = new Set<SceneryTheme>([
      'concrete_vault',
      'laser_lab',
      'gravity_chamber',
      'furnace_boiler',
    ]);
    for (const theme of SCENERY_THEMES) {
      expect(isIndustrialScenery(theme), `isIndustrialScenery(${theme})`).toBe(
        expectedIndustrial.has(theme),
      );
    }

    expect([...SCENERY_VARIANTS]).toEqual([
      'brick_workshop',
      'cozy_living_room',
      'rainy_suburb',
      'party_room',
      'prison_cell',
      'picnic_meadow',
      'underground_cavern',
      'underground_shaft',
      'crystal_cavern',
      'lava_core',
      'moon_surface',
      'cozy_garden',
    ]);
  });

  it('proves byte-for-byte SHA-256 determinism & visual distinctness across all 14 themes + 12 variants + foreground + reflections', async () => {
    await registerNodeFonts();
    const w = 320;
    const h = 180;
    const hashes = new Set<string>();

    const renderScene = (theme: SceneryTheme, variant?: SceneryVariant): { hash: string; floorY: number } => {
      const canvas = createCanvas(w, h);
      const ctx: Canvas2DLike = canvas.getContext('2d');
      const opts = {
        timeSec: 1.75,
        cameraX: 85,
        seed: 2026,
        variant,
        roomLabel: 'SEC-04',
      };
      const floorY = drawSceneryBackground(ctx, w, h, theme, opts);
      drawContactShadow(ctx, w * 0.35, floorY, 26, 0, { lightDirX: -0.25, tintHex: '#102030' });
      drawFloorReflection(ctx, w * 0.65, floorY, 24, '#4AE8C6', { timeSec: 1.75, alpha: 0.38 });
      drawSceneryForeground(ctx, w, h, theme, opts);
      return { hash: sha256(canvas.data()), floorY };
    };

    for (const theme of SCENERY_THEMES) {
      const a = renderScene(theme);
      const b = renderScene(theme);
      expect(a.floorY).toBe(b.floorY);
      expect(a.hash, `theme ${theme} determinism`).toBe(b.hash);
      expect(hashes.has(a.hash), `theme ${theme} must be visually distinct`).toBe(false);
      hashes.add(a.hash);
    }

    for (const variant of SCENERY_VARIANTS) {
      const a = renderScene('concrete_vault', variant);
      const b = renderScene('concrete_vault', variant);
      expect(a.floorY).toBe(b.floorY);
      expect(a.hash, `variant ${variant} determinism`).toBe(b.hash);
      expect(hashes.has(a.hash), `variant ${variant} must be visually distinct`).toBe(false);
      hashes.add(a.hash);
    }

    expect(hashes.size).toBe(26);
  });

  it('meets strict 1920x1080 @napi-rs/canvas performance budget (<= 6.0 ms/frame bg, <= 8.0 ms/frame bg+fg) across ALL 26 scenes', async () => {
    await registerNodeFonts();
    const w = 1920;
    const h = 1080;

    const scenes: Array<{ label: string; theme: SceneryTheme; variant?: SceneryVariant }> = [
      ...SCENERY_THEMES.map((theme) => ({ label: theme, theme })),
      ...SCENERY_VARIANTS.map((variant) => ({
        label: `variant:${variant}`,
        theme: 'concrete_vault' as SceneryTheme,
        variant,
      })),
    ];

    const warmupFrames = 2;
    const sampleFrames = 8;

    for (const scene of scenes) {
      const canvas = createCanvas(w, h);
      const ctx: Canvas2DLike = canvas.getContext('2d');
      const baseOpts = {
        timeSec: 1.5,
        cameraX: 120,
        seed: 777,
        variant: scene.variant,
        roomLabel: 'BAY-01',
      };

      for (let i = 0; i < warmupFrames; i += 1) {
        drawSceneryBackground(ctx, w, h, scene.theme, { ...baseOpts, timeSec: 1.5 + i * 0.05 });
        drawSceneryForeground(ctx, w, h, scene.theme, { ...baseOpts, timeSec: 1.5 + i * 0.05 });
      }

      const bgStart = performance.now();
      for (let i = 0; i < sampleFrames; i += 1) {
        drawSceneryBackground(ctx, w, h, scene.theme, {
          ...baseOpts,
          timeSec: 2.0 + i * 0.04,
          cameraX: 120 + i * 18,
        });
      }
      const bgAvgMs = (performance.now() - bgStart) / sampleFrames;

      const combStart = performance.now();
      for (let i = 0; i < sampleFrames; i += 1) {
        const frameOpts = {
          ...baseOpts,
          timeSec: 3.0 + i * 0.04,
          cameraX: 200 + i * 18,
        };
        drawSceneryBackground(ctx, w, h, scene.theme, frameOpts);
        drawSceneryForeground(ctx, w, h, scene.theme, frameOpts);
      }
      const combAvgMs = (performance.now() - combStart) / sampleFrames;

      expect(bgAvgMs, `${scene.label} 1080p bg avg ${bgAvgMs.toFixed(2)}ms <= 6.0ms`).toBeLessThanOrEqual(6.0);
      expect(combAvgMs, `${scene.label} 1080p bg+fg avg ${combAvgMs.toFixed(2)}ms <= 8.0ms`).toBeLessThanOrEqual(8.0);
    }
  }, 60_000);

  it('enforces static purity audit across SceneryEngine.ts and src/engine/scenery/**/*.ts', () => {
    const targets = [
      path.join(PROJECT_ROOT, 'src', 'engine', 'SceneryEngine.ts'),
      ...listTsFilesRecursive(path.join(PROJECT_ROOT, 'src', 'engine', 'scenery')),
    ];
    expect(targets.length).toBeGreaterThanOrEqual(10);

    const banned: Array<{ name: string; regex: RegExp }> = [
      { name: 'ctx.roundRect', regex: /\.roundRect\s*\(/ },
      { name: 'Math.random', regex: /\bMath\.random\b/ },
      { name: 'Date.now', regex: /\bDate\.now\b/ },
      { name: 'performance.now', regex: /\bperformance\.now\b/ },
      { name: 'ctx.filter', regex: /\.filter\s*=/ },
      { name: 'shadowBlur', regex: /\bshadowBlur\b/ },
      { name: 'Node built-in import', regex: /from\s+['"]node:/ },
      { name: 'fs/path/child_process import', regex: /from\s+['"](fs|path|os|crypto|child_process)['"]/ },
      { name: 'banned competitor IP (seedpit/kevin/nokia)', regex: /\b(seedpit|kevin|nokia)\b/i },
    ];

    for (const file of targets) {
      const text = fs.readFileSync(file, 'utf8');
      for (const { name, regex } of banned) {
        expect(regex.test(text), `${path.relative(PROJECT_ROOT, file)} must not contain ${name}`).toBe(false);
      }
    }
  });

  it('handles 9:16 & 16:9 aspects, bleedPx overdraw (0/64/128), extreme cameraX (-5000/0/+5000), and compact roomLabel plaque', async () => {
    await registerNodeFonts();
    const aspects: Array<[number, number]> = [
      [1080, 1920],
      [1920, 1080],
    ];

    for (const [w, h] of aspects) {
      const canvas = createCanvas(w, h);
      const ctx: Canvas2DLike = canvas.getContext('2d');

      for (const camX of [-5000, 0, 5000]) {
        const floorY = drawSceneryBackground(ctx, w, h, 'sunny_village', {
          timeSec: 1.1,
          cameraX: camX,
          bleedPx: 64,
          seed: 42,
        });
        expect(Number.isFinite(floorY)).toBe(true);
        drawSceneryForeground(ctx, w, h, 'sunny_village', {
          timeSec: 1.1,
          cameraX: camX,
          bleedPx: 64,
          seed: 42,
        });
      }

      // Check variant on portrait & landscape with bleedPx=128
      const vFloor = drawSceneryBackground(ctx, w, h, 'concrete_vault', {
        timeSec: 0.9,
        variant: 'prison_cell',
        bleedPx: 128,
        cameraX: -2500,
        roomLabel: 'CELL BLOCK B',
      });
      expect(vFloor).toBeGreaterThan(h * 0.5);
      drawSceneryForeground(ctx, w, h, 'concrete_vault', {
        timeSec: 0.9,
        variant: 'prison_cell',
        bleedPx: 128,
      });
    }

    // Verify bleedPx genuinely paints outside [0, w] when translated inward!
    const pad = 64;
    const cw = 320;
    const ch = 180;
    const canvas = createCanvas(cw + pad * 2, ch + pad * 2);
    const ctx: Canvas2DLike = canvas.getContext('2d');
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, cw + pad * 2, ch + pad * 2);
    ctx.save();
    ctx.translate(pad, pad);
    drawSceneryBackground(ctx, cw, ch, 'sunny_village', { timeSec: 0.5, bleedPx: pad, seed: 5 });
    ctx.restore();
    const rgba = canvas.data();
    // Pixel (10, 10) is inside the -bleedPx overdraw zone and must NOT remain pure black!
    const idx = (10 * (cw + pad * 2) + 10) * 4;
    expect(rgba[idx]! + rgba[idx + 1]! + rgba[idx + 2]!).toBeGreaterThan(60);

    // Verify drawHazardStripe backward compatibility
    const hCanvas = createCanvas(200, 40);
    drawHazardStripe(hCanvas.getContext('2d'), 0, 8, 200, 20, 16);
    expect(hCanvas.data().some((b) => b > 180)).toBe(true);
  });

  it('renders upgraded centerpiece VectorProps & all 3 ThumbnailGen layouts (1280x720 < 2MB)', async () => {
    await registerNodeFonts();
    const propCanvas = createCanvas(600, 240);
    const propCtx: Canvas2DLike = propCanvas.getContext('2d');
    const props: PropId[] = ['vault_door', 'wooden_crate', 'earth_globe', 'birthday_cake', 'house'];
    props.forEach((propId, idx) => {
      drawProp(propCtx, propId, {
        x: 60 + idx * 120,
        y: 120,
        size: 96,
        timeSec: 1.2,
        state: 0.35,
      });
    });
    const propRgba = propCanvas.data();
    let opaqueCount = 0;
    for (let i = 3; i < propRgba.length; i += 4) {
      if (propRgba[i]! > 200) opaqueCount += 1;
    }
    expect(opaqueCount).toBeGreaterThan(15_000);

    const base = getBuiltinPresets()[4]!.config;
    const layouts: ThumbnailLayout[] = ['split_panic', 'world_action', 'vault_confrontation'];
    for (const layout of layouts) {
      const png = await renderThumbnailPngBuffer({
        ...base,
        thumbnail: {
          ...base.thumbnail,
          layout,
          accentProp: layout === 'world_action' ? 'earth_globe' : 'vault_door',
        },
      });
      expect(png.byteLength).toBeGreaterThan(25_000);
      expect(png.byteLength).toBeLessThan(2 * 1024 * 1024);
      const buf = Buffer.from(png);
      expect(buf.readUInt32BE(0)).toBe(0x89504e47);
      expect(buf.readUInt32BE(16)).toBe(THUMBNAIL_WIDTH);
      expect(buf.readUInt32BE(20)).toBe(THUMBNAIL_HEIGHT);
    }
  });
});
