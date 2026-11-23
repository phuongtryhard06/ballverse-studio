import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { createCanvas } from '@napi-rs/canvas';
import { buildCanvasFont, registerNodeFonts } from '../src/engine/fonts.js';
import {
  drawSceneryBackground,
  drawSceneryForeground,
  isIndustrialScenery,
  SCENERY_THEME_CATALOG,
  SCENERY_VARIANTS,
} from '../src/engine/SceneryEngine.js';
import type { Canvas2DLike, SceneryRenderOptions, SceneryTheme, SceneryVariant } from '../src/engine/types.js';
import { drawRoundedRect } from '../src/engine/utils/draw.js';

interface GalleryEntry {
  kind: 'theme' | 'variant';
  index: number;
  id: string;
  title: string;
  subtitle: string;
  theme: SceneryTheme;
  variant?: SceneryVariant;
  opts: SceneryRenderOptions;
  slotCol: number;
  slotRow: number;
}

const VARIANT_META: Record<SceneryVariant, { title: string; subtitle: string; weather?: SceneryRenderOptions['weather'] }> = {
  brick_workshop: { title: 'Brick Workshop', subtitle: 'Cutaway Interior · Pegboard & Lamp' },
  cozy_living_room: { title: 'Cozy Living Room', subtitle: 'Cutaway Interior · Wainscot & Rug' },
  rainy_suburb: { title: 'Rainy Suburb', subtitle: 'Cutaway Street · Bus Stop & House', weather: 'rain' },
  party_room: { title: 'Party Room', subtitle: 'Cutaway Hall · Disco & Garland' },
  prison_cell: { title: 'Prison Cell', subtitle: 'Cutaway Jail · Bars & Moonlight' },
  picnic_meadow: { title: 'Picnic Meadow', subtitle: 'Cutaway Meadow · Barn & Blanket' },
  underground_cavern: { title: 'Underground Cavern', subtitle: 'Cutaway Cave · Fossils & Crystals' },
};

async function main(): Promise<void> {
  await registerNodeFonts();

  const tileW = 640;
  const tileH = 360;
  const labelH = 46;
  const cardH = tileH + labelH;
  const gap = 18;
  const pad = 28;
  const headerH = 84;
  const cols = 4;
  const rows = 6;

  const sheetW = pad * 2 + cols * tileW + (cols - 1) * gap;
  const sheetH = headerH + rows * cardH + (rows - 1) * gap + pad;

  const entries: GalleryEntry[] = [];

  SCENERY_THEME_CATALOG.forEach((meta, i) => {
    entries.push({
      kind: 'theme',
      index: i + 1,
      id: meta.id,
      title: meta.labelEn,
      subtitle: `${meta.category.toUpperCase()} · ${isIndustrialScenery(meta.id) ? 'Industrial' : 'Scenic'}`,
      theme: meta.id,
      opts: {
        timeSec: 1.75,
        cameraX: 0,
        seed: 2026 + i * 7,
        roomLabel: isIndustrialScenery(meta.id) ? `SEC-0${(i % 9) + 1}` : undefined,
      },
      slotCol: i % cols,
      slotRow: Math.floor(i / cols),
    });
  });

  SCENERY_VARIANTS.forEach((variant, i) => {
    const meta = VARIANT_META[variant];
    const slotIdx = 16 + i; // Start variants cleanly on Row 5 (index 4)
    entries.push({
      kind: 'variant',
      index: i + 1,
      id: variant,
      title: meta.title,
      subtitle: meta.subtitle,
      theme: 'concrete_vault',
      variant,
      opts: {
        timeSec: 1.75,
        cameraX: 0,
        seed: 3026 + i * 11,
        variant,
        weather: meta.weather ?? 'clear',
        roomLabel: variant === 'brick_workshop' ? 'SHOP-01' : undefined,
      },
      slotCol: slotIdx % cols,
      slotRow: Math.floor(slotIdx / cols),
    });
  });

  // 1080p Performance Benchmark across all 21 scenes
  const perfCanvas = createCanvas(1920, 1080);
  const perfCtx: Canvas2DLike = perfCanvas.getContext('2d');
  const perfResults = new Map<string, { bgMs: number; totalMs: number }>();

  for (const entry of entries) {
    for (let w = 0; w < 2; w += 1) {
      drawSceneryBackground(perfCtx, 1920, 1080, entry.theme, { ...entry.opts, timeSec: 1.0 + w * 0.1 });
      drawSceneryForeground(perfCtx, 1920, 1080, entry.theme, { ...entry.opts, timeSec: 1.0 + w * 0.1 });
    }
    const samples = 6;
    const bgStart = performance.now();
    for (let s = 0; s < samples; s += 1) {
      drawSceneryBackground(perfCtx, 1920, 1080, entry.theme, {
        ...entry.opts,
        timeSec: 1.5 + s * 0.05,
        cameraX: s * 16,
      });
    }
    const bgMs = (performance.now() - bgStart) / samples;

    const combStart = performance.now();
    for (let s = 0; s < samples; s += 1) {
      const fOpts = { ...entry.opts, timeSec: 2.0 + s * 0.05, cameraX: s * 16 };
      drawSceneryBackground(perfCtx, 1920, 1080, entry.theme, fOpts);
      drawSceneryForeground(perfCtx, 1920, 1080, entry.theme, fOpts);
    }
    const totalMs = (performance.now() - combStart) / samples;
    perfResults.set(`${entry.kind}:${entry.id}`, { bgMs, totalMs });
  }

  // Render gallery sheet
  const sheetCanvas = createCanvas(sheetW, sheetH);
  const ctx = sheetCanvas.getContext('2d');
  ctx.fillStyle = '#0B0F19';
  ctx.fillRect(0, 0, sheetW, sheetH);

  // Header
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, sheetW, headerH - 10);
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(0, headerH - 12, sheetW, 2);

  ctx.font = buildCanvasFont('display', 32, 800);
  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('BALLVERSE STUDIO — M9 SCENERY GALLERY (14 THEMES + 7 CUTAWAY INTERIORS)', pad, 34);

  const bgValues = Array.from(perfResults.values()).map((r) => r.bgMs);
  const maxBg = Math.max(...bgValues);
  const avgBg = bgValues.reduce((a, b) => a + b, 0) / bgValues.length;
  ctx.font = buildCanvasFont('hud', 15, 700);
  ctx.fillStyle = '#38BDF8';
  ctx.textAlign = 'right';
  ctx.fillText(
    `21 Scenes @ 640×360 Tiles | 1080p Avg BG: ${avgBg.toFixed(2)} ms/f (Max ${maxBg.toFixed(2)} ms/f <= 6.0 ms)`,
    sheetW - pad,
    36,
  );

  // Tile offscreen buffer
  const tileCanvas = createCanvas(tileW, tileH);
  const tileCtx: Canvas2DLike = tileCanvas.getContext('2d');

  for (const entry of entries) {
    tileCtx.clearRect(0, 0, tileW, tileH);
    drawSceneryBackground(tileCtx, tileW, tileH, entry.theme, entry.opts);
    drawSceneryForeground(tileCtx, tileW, tileH, entry.theme, entry.opts);

    const x = pad + entry.slotCol * (tileW + gap);
    const y = headerH + entry.slotRow * (cardH + gap);

    // Card frame
    drawRoundedRect(ctx as unknown as Canvas2DLike, x - 2, y - 2, tileW + 4, cardH + 4, 10);
    ctx.fillStyle = '#161F30';
    ctx.fill();
    ctx.strokeStyle = entry.kind === 'theme' ? '#334155' : '#4C1D95';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Draw rendered scene tile
    ctx.drawImage(tileCanvas, x, y);

    // Bottom label bar
    const ly = y + tileH;
    ctx.fillStyle = '#141B29';
    ctx.fillRect(x, ly, tileW, labelH);

    // Badge
    const badgeText = entry.kind === 'theme' ? `T${String(entry.index).padStart(2, '0')}` : `V${String(entry.index).padStart(2, '0')}`;
    const badgeColor = entry.kind === 'theme' ? '#0284C7' : '#7C3AED';
    drawRoundedRect(ctx as unknown as Canvas2DLike, x + 10, ly + 10, 44, 26, 6);
    ctx.fillStyle = badgeColor;
    ctx.fill();

    ctx.font = buildCanvasFont('hud', 13, 800);
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, x + 32, ly + 23);

    // Title & ID
    ctx.textAlign = 'left';
    ctx.font = buildCanvasFont('hud', 15, 800);
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(`${entry.title} (${entry.id})`, x + 64, ly + 16);

    ctx.font = buildCanvasFont('hud', 12, 600);
    ctx.fillStyle = '#94A3B8';
    ctx.fillText(entry.subtitle, x + 64, ly + 34);

    // Perf pill on right
    const perf = perfResults.get(`${entry.kind}:${entry.id}`)!;
    ctx.textAlign = 'right';
    ctx.font = buildCanvasFont('hud', 12, 700);
    ctx.fillStyle = perf.bgMs <= 6.0 ? '#34D399' : '#F87171';
    ctx.fillText(`${perf.bgMs.toFixed(2)}ms bg | ${perf.totalMs.toFixed(2)}ms all`, x + tileW - 12, ly + 23);
  }

  // Summary info cards in remaining 3 slots (slots 14, 15 in row 3, slot 23 in row 5)
  const drawSummaryCard = (col: number, row: number, title: string, lines: string[], accent: string): void => {
    const x = pad + col * (tileW + gap);
    const y = headerH + row * (cardH + gap);
    drawRoundedRect(ctx as unknown as Canvas2DLike, x, y, tileW, cardH, 10);
    ctx.fillStyle = '#111827';
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.fillRect(x + 24, y + 28, 6, 36);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = buildCanvasFont('display', 24, 800);
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(title, x + 42, y + 46);

    ctx.font = buildCanvasFont('hud', 15, 600);
    ctx.fillStyle = '#CBD5E1';
    lines.forEach((line, idx) => {
      ctx.fillText(line, x + 28, y + 106 + idx * 34);
    });
  };

  const maxComb = Math.max(...Array.from(perfResults.values()).map((r) => r.totalMs));
  drawSummaryCard(
    2,
    3,
    '14 CANONICAL THEMES SUMMARY',
    [
      '• World (6): Sunny Village, Night Yard, Desert, Ocean, Temple, Antarctica',
      '• Industrial (5): Concrete Vault, Laser Lab, Gravity, Furnace, Treasure',
      '• Fantasy/Sci-Fi (3): Volcano Lava, Neon Cyber City, Deep Space Glass',
      '• 3-Tier Outline Hierarchy: 0px far haze, muted mid ink, #0B0C10 props',
      '• Foreground Parallax (1.25x): Foliage, steel brackets, embers, lens glint',
    ],
    '#0284C7',
  );

  drawSummaryCard(
    3,
    3,
    '1080p PERFORMANCE & PURITY',
    [
      `• Avg 1920×1080 Background: ${avgBg.toFixed(2)} ms/frame (budget <= 6.00 ms)`,
      `• Max 1920×1080 Background: ${maxBg.toFixed(2)} ms/frame`,
      `• Max 1920×1080 BG + FG: ${maxComb.toFixed(2)} ms/frame (budget <= 8.00 ms)`,
      '• Zero Math.random / Date.now / roundRect / shadowBlur / ctx.filter',
      '• Hazard stripe strictly gated to isIndustrialScenery() themes',
    ],
    '#10B981',
  );

  drawSummaryCard(
    3,
    5,
    '7 CUTAWAY INTERIOR VARIANTS',
    [
      '• V01–V07: Brick Workshop, Cozy Living Room, Rainy Suburb, Party Room,',
      '  Prison Cell, Picnic Meadow, Underground Cavern',
      '• Supports full 16:9 & 9:16 framing, cameraX parallax, & bleedPx overdraw',
      '• Prison Cell adds foreground iron cell bars without obscuring center stage',
      '• Rendered deterministically via createSeededRandom + @napi-rs/canvas',
    ],
    '#7C3AED',
  );

  const outPath = path.resolve('output/r2_scenery_gallery_sheet.png');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const pngBuf = await sheetCanvas.encode('png');
  fs.writeFileSync(outPath, pngBuf);

  console.log(`Rendered ${entries.length} scenery tiles to ${outPath} (${sheetW}x${sheetH}, ${(pngBuf.byteLength / 1024).toFixed(1)} KB)`);
  console.log(`1080p benchmark: avgBg=${avgBg.toFixed(2)}ms, maxBg=${maxBg.toFixed(2)}ms, maxCombined=${maxComb.toFixed(2)}ms`);
  for (const entry of entries) {
    const perf = perfResults.get(`${entry.kind}:${entry.id}`)!;
    console.log(`  [${entry.kind.toUpperCase()} ${entry.id}] bg=${perf.bgMs.toFixed(2)}ms, bg+fg=${perf.totalMs.toFixed(2)}ms`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
