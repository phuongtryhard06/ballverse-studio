import fs from 'node:fs';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { buildCanvasFont, registerNodeFonts } from '../src/engine/fonts.js';
import { compileLongFormPromptWithSummary } from '../src/engine/PromptDirector.js';
import { createSimulationEngine, getBuiltinPresets } from '../src/engine/templates/index.js';
import {
  FIXED_DT,
  type Canvas2DLike,
  type EpisodeConfig,
  type T5SolutionType,
} from '../src/engine/types.js';
import { drawRoundedRect } from '../src/engine/utils/draw.js';

interface StripTile {
  badge: string;
  title: string;
  subtitle: string;
  renderTile: (ctx: Canvas2DLike, w: number, h: number) => void;
}

function stepAndRender(
  config: EpisodeConfig,
  targetTimeSec: number,
  w: number,
  h: number,
  ctx: Canvas2DLike,
): void {
  const engine = createSimulationEngine(config.templateId);
  engine.init(config.seed, config);
  const dt = 1 / config.fps;
  const targetFrames = Math.max(0, Math.round(targetTimeSec * config.fps));
  for (let f = 0; f < targetFrames; f += 1) {
    engine.step(dt);
  }
  engine.render(ctx, w, h, { showSafeZones: false });
}

async function main(): Promise<void> {
  await registerNodeFonts();

  const presets = getBuiltinPresets();
  const byId = new Map(presets.map((p) => [p.templateId, p.config]));

  const tileW = 640;
  const tileH = 360;
  const labelH = 44;
  const cardH = tileH + labelH;
  const gap = 16;
  const pad = 24;
  const headerH = 76;
  const cols = 4;

  const tiles: StripTile[] = [];

  // --- Row 1: T3 Variants + cameraFocus & T2 Brick Workshop ---
  const t3Base = byId.get('T3_ShortsDrama3Part')!;
  const t3Custom: EpisodeConfig = {
    ...t3Base,
    format: '16:9',
    durationSec: 12,
    hookText: '',
    params: {
      partNumber: 1,
      seriesTitle: 'M10 DRAMA VARIANTS',
      scenes: [
        {
          id: 's1',
          environment: 'cozy_house',
          weather: 'clear',
          startSec: 0,
          endSec: 4,
          beats: [
            {
              timeSec: 0,
              durationSec: 4,
              caption: 'COZY LIVING ROOM (HERO FOCUS)',
              heroTarget: { x: 0.34, y: 0.65 },
              villainTarget: { x: 0.72, y: 0.65 },
              heroExpression: 'happy',
              villainExpression: 'evil',
              cameraFocus: 'hero',
              cameraZoom: 1.08,
              stageAction: 'enter_left',
            },
          ],
        },
        {
          id: 's2',
          environment: 'rainy_street',
          weather: 'rain',
          startSec: 4,
          endSec: 8,
          beats: [
            {
              timeSec: 4,
              durationSec: 4,
              caption: 'RAINY SUBURB (VILLAIN FOCUS)',
              heroTarget: { x: 0.36, y: 0.65 },
              villainTarget: { x: 0.78, y: 0.45 },
              heroExpression: 'crying',
              villainExpression: 'smug',
              cameraFocus: 'villain',
              cameraZoom: 1.08,
              stageAction: 'reaction_cutaway',
            },
          ],
        },
        {
          id: 's3',
          environment: 'prison_cell',
          weather: 'clear',
          startSec: 8,
          endSec: 12,
          beats: [
            {
              timeSec: 8,
              durationSec: 4,
              caption: 'PRISON CELL (EDGE IRON BARS)',
              heroTarget: { x: 0.38, y: 0.65 },
              villainTarget: { x: 0.72, y: 0.65 },
              heroExpression: 'surprised',
              villainExpression: 'angry',
              cameraFocus: 'center',
              stageAction: 'disguise_scan',
            },
          ],
        },
      ],
    },
  };

  tiles.push(
    {
      badge: 'T3-A',
      title: 'T3 Cozy Living Room + Hero Focus',
      subtitle: 'Empty hookText -> no hook banner · grounded',
      renderTile: (c, w, h) => stepAndRender(t3Custom, 2.2, w, h, c),
    },
    {
      badge: 'T3-B',
      title: 'T3 Rainy Suburb + Villain Focus',
      subtitle: 'cameraFocus="villain" pan + rain weather',
      renderTile: (c, w, h) => stepAndRender(t3Custom, 6.2, w, h, c),
    },
    {
      badge: 'T3-C',
      title: 'T3 Prison Cell Variant',
      subtitle: 'Edge iron bars FG (center stage unobstructed)',
      renderTile: (c, w, h) => stepAndRender(t3Custom, 10.2, w, h, c),
    },
    {
      badge: 'T2',
      title: 'T2 Brick Workshop + Villain Recoil',
      subtitle: 'SceneryEngine + Foreground + Contact Shadow',
      renderTile: (c, w, h) => {
        const t2Cfg: EpisodeConfig = { ...byId.get('T2_ShortsMultiplier')!, format: '16:9', durationSec: 12 };
        stepAndRender(t2Cfg, 6.5, w, h, c);
      },
    },
  );

  // --- Rows 2-3: T5 All 8 Solution Types at peak action ---
  const t5Base = byId.get('T5_Long12StagesHeist')!;
  const allSolutions: T5SolutionType[] = [
    'bounce_over',
    'squeeze_under',
    'brik_smash',
    'parachute_drift',
    'donut_bait',
    'button_accident',
    'disguise',
    'ricochet',
  ];
  const propsForSol: Record<T5SolutionType, string> = {
    bounce_over: 'laser_beam',
    squeeze_under: 'laser_beam',
    brik_smash: 'padlock',
    parachute_drift: 'trap',
    donut_bait: 'security_camera',
    button_accident: 'vault_door',
    disguise: 'wooden_crate',
    ricochet: 'laser_beam',
  };

  allSolutions.forEach((sol, idx) => {
    const cfg: EpisodeConfig = {
      ...t5Base,
      format: '16:9',
      durationSec: 10,
      params: {
        theme: 'security_vault',
        overviewDurationSec: 0,
        splitScreenEnabled: false,
        stages: [
          {
            stageNumber: 1,
            name: sol.toUpperCase(),
            obstacleProp: propsForSol[sol],
            solutionType: sol,
            setupCaption: `SETUP: ${sol}`,
            solutionCaption: `SOLVED VIA ${sol.toUpperCase()}!`,
            heroExpression: 'happy',
            villainReaction: 'panic',
            accentColor: '#38BDF8',
            mapPos: { x: 0.5, y: 0.5 },
          },
        ],
        secretReveal: {
          title: 'SECRET',
          prop: 'star_donut',
          caption: 'DONUTS!',
          villainExpression: 'crying',
          heroExpression: 'eating',
        },
      },
    };
    tiles.push({
      badge: `T5-${idx + 1}`,
      title: `T5 Solution: ${sol}`,
      subtitle: `Peak action @ 4.2s · prop=${propsForSol[sol]}`,
      renderTile: (c, w, h) => stepAndRender(cfg, 4.2, w, h, c),
    });
  });

  // --- Row 4: T6 Multi-Scenery Scale Chapters ---
  const t6Compiled = compileLongFormPromptWithSummary({
    prompt: 'Pip eats everything from micro sugar to cosmic infinity',
    templateId: 'T6_LongSizeComparison',
    format: '16:9',
    durationSec: 36,
    fps: 30,
    seed: 606,
  }).config;

  [
    { badge: 'T6-1', label: 'Micro World (Laser Lab)', t: 2.0 },
    { badge: 'T6-2', label: 'Snacks (Picnic Meadow)', t: 10.0 },
    { badge: 'T6-3', label: 'Landmarks (Neon Cyber City)', t: 18.0 },
    { badge: 'T6-4', label: 'Cosmos (Deep Space Glass)', t: 28.0 },
  ].forEach((entry) => {
    tiles.push({
      badge: entry.badge,
      title: `T6: ${entry.label}`,
      subtitle: `Multi-scenery + drawFloorReflection @ t=${entry.t}s`,
      renderTile: (c, w, h) => stepAndRender(t6Compiled, entry.t, w, h, c),
    });
  });

  // --- Row 5: T7 Outdoor vs Industrial Hazard Guard + Hook Fade 0.5s vs 4.0s ---
  const t7Base = byId.get('T7_Long100DoorsEscape')!;
  const t7TestCfg: EpisodeConfig = {
    ...t7Base,
    durationSec: 20,
    fps: 30,
    params: {
      facilityTitle: 'HAZARD GUARD TEST',
      totalDoorsLabel: 20,
      towerCutawayEnabled: false,
      finalVaultRewardProp: 'star_donut',
      finalRevealCaption: 'ESCAPED!',
      rooms: [
        {
          roomNumber: 1,
          title: 'Sunny Village Saw (Outdoor)',
          scenery: 'sunny_village',
          trapType: 'moving_saws',
          solutionHint: 'NO HAZARD STRIPE OUTDOORS!',
          heroExpression: 'happy',
          villainReaction: 'panic',
          hasSplitScreen: false,
        },
        {
          roomNumber: 2,
          title: 'Concrete Vault Saw (Industrial)',
          scenery: 'concrete_vault',
          trapType: 'moving_saws',
          solutionHint: 'INDUSTRIAL HAZARD STRIPE!',
          heroExpression: 'smug',
          villainReaction: 'angry',
          hasSplitScreen: false,
        },
      ],
    },
  };
  const t10Outdoor = compileLongFormPromptWithSummary({
    prompt: 'Battle 4 giant bosses across desert and volcano',
    templateId: 'T10_LongVsBossRush',
    format: '16:9',
    durationSec: 24,
    fps: 30,
    seed: 1010,
  }).config;

  tiles.push(
    {
      badge: 'T7-OUT',
      title: 'T7 Outdoor (t=0.5s Hook Visible)',
      subtitle: 'sunny_village: NO yellow-black stripe + hook ON',
      renderTile: (c, w, h) => stepAndRender(t7TestCfg, 0.5, w, h, c),
    },
    {
      badge: 'T7-IND',
      title: 'T7 Industrial (t=12.0s Hook Faded)',
      subtitle: 'concrete_vault: hazard stripe ON + hook OFF',
      renderTile: (c, w, h) => stepAndRender(t7TestCfg, 12.0, w, h, c),
    },
    {
      badge: 'T10-A',
      title: 'T10 Boss Fight (t=0.5s Hook ON)',
      subtitle: 'Intro & hook banner intact during Cold Open',
      renderTile: (c, w, h) => stepAndRender(t10Outdoor, 0.5, w, h, c),
    },
    {
      badge: 'T10-B',
      title: 'T10 Boss Fight (t=5.5s Hook Faded)',
      subtitle: 'Attack-reactive dodge + FG + hook faded',
      renderTile: (c, w, h) => stepAndRender(t10Outdoor, 5.5, w, h, c),
    },
  );

  // --- Row 6: T9 Grounded Acting + narrationSubtitle ---
  const t9Compiled = compileLongFormPromptWithSummary({
    prompt: 'Pip crosses sunny village, harbor, volcano and space to save the Star-Donut',
    templateId: 'T9_LongStoryAdventureMovie',
    format: '16:9',
    durationSec: 40,
    fps: 30,
    seed: 909,
  }).config;

  [
    { badge: 'T9-1', title: 'T9 Act 1 Establishing + Narration', t: 3.2 },
    { badge: 'T9-2', title: 'T9 Disguise Crate Stealth', t: 14.0 },
    { badge: 'T9-3', title: 'T9 Climax Clash / Karma Backfire', t: 25.0 },
    { badge: 'T9-4', title: 'T9 Grounded Celebration', t: 33.5 },
  ].forEach((entry) => {
    tiles.push({
      badge: entry.badge,
      title: entry.title,
      subtitle: `Grounded floorY + narrationSubtitle @ t=${entry.t}s`,
      renderTile: (c, w, h) => stepAndRender(t9Compiled, entry.t, w, h, c),
    });
  });

  const rows = Math.ceil(tiles.length / cols);
  const sheetW = pad * 2 + cols * tileW + (cols - 1) * gap;
  const sheetH = headerH + rows * cardH + (rows - 1) * gap + pad;

  const sheetCanvas = createCanvas(sheetW, sheetH);
  const ctx = sheetCanvas.getContext('2d');
  ctx.fillStyle = '#090D16';
  ctx.fillRect(0, 0, sheetW, sheetH);

  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, sheetW, headerH - 8);
  ctx.font = buildCanvasFont('display', 28, 800);
  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('BALLVERSE STUDIO — M10 GROUNDED ACTING, 8 HEIST SOLUTIONS, CAMERA & HAZARD QA STRIP', pad, 34);

  const tileCanvas = createCanvas(tileW, tileH);
  const tileCtx = tileCanvas.getContext('2d') as unknown as Canvas2DLike;

  tiles.forEach((tile, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = pad + col * (tileW + gap);
    const y = headerH + row * (cardH + gap);

    tileCtx.clearRect(0, 0, tileW, tileH);
    tile.renderTile(tileCtx, tileW, tileH);

    drawRoundedRect(ctx as unknown as Canvas2DLike, x - 2, y - 2, tileW + 4, cardH + 4, 10);
    ctx.fillStyle = '#161F30';
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.drawImage(tileCanvas, x, y);

    const ly = y + tileH;
    ctx.fillStyle = '#141B29';
    ctx.fillRect(x, ly, tileW, labelH);

    drawRoundedRect(ctx as unknown as Canvas2DLike, x + 8, ly + 9, 64, 26, 6);
    ctx.fillStyle = '#0284C7';
    ctx.fill();

    ctx.font = buildCanvasFont('hud', 12, 800);
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tile.badge, x + 40, ly + 22);

    ctx.textAlign = 'left';
    ctx.font = buildCanvasFont('hud', 14, 800);
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(tile.title, x + 82, ly + 15);

    ctx.font = buildCanvasFont('hud', 11, 600);
    ctx.fillStyle = '#94A3B8';
    ctx.fillText(tile.subtitle, x + 82, ly + 33);
  });

  const outPath = path.resolve('output/m10_acting_contact_strip.png');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const pngBuf = await sheetCanvas.encode('png');
  fs.writeFileSync(outPath, pngBuf);
  console.log(`Rendered ${tiles.length} M10 tiles to ${outPath} (${sheetW}x${sheetH}, ${(pngBuf.byteLength / 1024).toFixed(1)} KB)`);
  void FIXED_DT;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
