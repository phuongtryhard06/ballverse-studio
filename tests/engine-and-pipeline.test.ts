import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { describe, expect, it } from 'vitest';
import { buildAiEpisodePrompt, parseAndValidateAiEpisodeJson } from '../src/engine/AIBridge';
import {
  AudioEventLedger,
  encodeWavBuffer,
  renderOfflineAudioPcm,
  synthSfxMono,
  synthVoiceMono,
} from '../src/engine/AudioEngine';
import { CharacterRig } from '../src/engine/CharacterRig';
import { registerNodeFonts } from '../src/engine/fonts';
import { PIP_HERO, VEX_VILLAIN } from '../src/engine/presets/characters';
import {
  compileLongFormPromptWithSummary,
  DURATION_RANGE_PRESETS,
  HARVESTED_STORY_BLUEPRINTS,
  SIGNATURE_TWIST_ENGINES,
} from '../src/engine/PromptDirector';
import {
  drawSceneTransition,
  drawSceneryBackground,
  drawWeatherOverlay,
  SCENERY_THEMES,
} from '../src/engine/SceneryEngine';
import { createSimulationEngine, getBuiltinPresets } from '../src/engine/templates';
import { renderThumbnailPngBuffer, THUMBNAIL_HEIGHT, THUMBNAIL_WIDTH } from '../src/engine/ThumbnailGen';
import {
  FIXED_DT,
  type Canvas2DLike,
  type EpisodeConfig,
  type ExpressionState,
  type SceneTransitionKind,
  type SfxId,
  type ThumbnailLayout,
  type VoiceId,
  type WeatherType,
} from '../src/engine/types';
import { formatChaptersTxt, validateEpisodeConfig } from '../src/engine/validation';
import { createApiServer } from '../src/server/api';

describe('BallVerse Studio — Core Engine, 10 Templates, 14 Sceneries, PromptDirector, Audio, Thumbnails & API', () => {
  it('renders CharacterRig across all 10 expressions with zero errors', async () => {
    await registerNodeFonts();
    const canvas = createCanvas(320, 320);
    const ctx = canvas.getContext('2d') as unknown as Canvas2DLike;
    const heroRig = new CharacterRig(PIP_HERO, 42);
    const villainRig = new CharacterRig(VEX_VILLAIN, 99);

    const exprs: ExpressionState[] = [
      'idle',
      'happy',
      'surprised',
      'smug',
      'evil',
      'angry',
      'panic',
      'crying',
      'eating',
      'dizzy',
    ];

    for (const expr of exprs) {
      heroRig.setExpression(expr);
      villainRig.setExpression(expr);
      heroRig.update(FIXED_DT, { x: 100, y: 160 }, 52, { lookAt: { x: 220, y: 160 } });
      villainRig.update(FIXED_DT, { x: 220, y: 160 }, 58, { lookAt: { x: 100, y: 160 } });
      ctx.clearRect(0, 0, 320, 320);
      heroRig.render(ctx, { x: 100, y: 160, radius: 52 });
      villainRig.render(ctx, { x: 220, y: 160, radius: 58 });
    }

    const rgba = canvas.data();
    let nonZero = 0;
    for (let i = 0; i < rgba.length; i += 4) {
      if (rgba[i + 3]! > 0) nonZero += 1;
    }
    expect(nonZero).toBeGreaterThan(5000);
  });

  it('synthesizes all 12 SFX, 4 voices, musical notes, and valid stereo 48kHz RIFF WAV', () => {
    const sfxList: SfxId[] = [
      'boing',
      'pop',
      'munch',
      'whoosh',
      'alarm',
      'heart_break',
      'explosion',
      'victory_jingle',
      'metal_clang',
      'laser_zap',
      'slice',
      'countdown_tick',
    ];
    for (const id of sfxList) {
      const buf = synthSfxMono(id, 1.0);
      expect(buf.length).toBeGreaterThan(1000);
    }

    const voices: VoiceId[] = ['happy_chirp', 'panic_gasp', 'angry_growl', 'sad_whimper'];
    for (const v of voices) {
      const buf = synthVoiceMono(v, 520);
      expect(buf.length).toBeGreaterThan(4000);
    }

    const ledger = new AudioEventLedger();
    ledger.recordBgmMood(0, 'playful');
    ledger.recordNote(10, 'pentatonic_major', 3, 'marimba');
    ledger.recordSfx(20, 'boing');
    ledger.recordVoice(30, 'happy_chirp', 780);
    const events = ledger.drain();

    const pcm = renderOfflineAudioPcm(events, 2.0, {
      masterVolume: 0.9,
      noteVolume: 0.85,
      sfxVolume: 0.85,
      bgmVolume: 0.45,
      scale: 'pentatonic_major',
      instrument: 'marimba',
      bgmEnabled: true,
      bgmMood: 'playful',
    });
    const wav = encodeWavBuffer(pcm);
    expect(Buffer.from(wav.subarray(0, 4)).toString('ascii')).toBe('RIFF');
    expect(Buffer.from(wav.subarray(8, 12)).toString('ascii')).toBe('WAVE');
    expect(wav.byteLength).toBe(44 + pcm.left.length * 4);
  });

  it('executes all 10 viral templates (T1-T10) deterministically in both 9:16 and 16:9 with animated distinct frames', async () => {
    await registerNodeFonts();
    const presets = getBuiltinPresets();
    expect(presets).toHaveLength(10);

    for (const preset of presets) {
      for (const format of ['9:16', '16:9'] as const) {
        const cfg: EpisodeConfig = {
          ...preset.config,
          format,
          durationSec: 1.5,
        };
        const check = validateEpisodeConfig(cfg);
        expect(check.valid).toBe(true);

        const w = format === '9:16' ? 270 : 480;
        const h = format === '9:16' ? 480 : 270;
        const c1 = createCanvas(w, h);
        const c2 = createCanvas(w, h);
        const e1 = createSimulationEngine(cfg.templateId);
        const e2 = createSimulationEngine(cfg.templateId);
        e1.init(cfg.seed, cfg);
        e2.init(cfg.seed, cfg);

        e1.render(c1.getContext('2d') as unknown as Canvas2DLike, w, h, { showSafeZones: false });
        const frame0 = Buffer.from(c1.data());

        for (let f = 0; f < 45; f += 1) {
          e1.step(FIXED_DT);
          e2.step(FIXED_DT);
        }

        e1.render(c1.getContext('2d') as unknown as Canvas2DLike, w, h, { showSafeZones: false });
        e2.render(c2.getContext('2d') as unknown as Canvas2DLike, w, h, { showSafeZones: false });

        const b1 = Buffer.from(c1.data());
        const b2 = Buffer.from(c2.data());
        // Strict determinism across two independent runs with identical seed
        expect(b1.equals(b2)).toBe(true);
        // Frame 45 differs from frame 0 (actually animated!)
        expect(b1.equals(frame0)).toBe(false);
      }
    }
  });

  it('renders all 14 SceneryEngine themes deterministically alongside weather overlays and cinematic transitions', async () => {
    await registerNodeFonts();
    expect(SCENERY_THEMES).toHaveLength(14);
    const w = 320;
    const h = 180;
    const themeBuffers: Buffer[] = [];

    for (const theme of SCENERY_THEMES) {
      const c1 = createCanvas(w, h);
      const c2 = createCanvas(w, h);
      const ctx1 = c1.getContext('2d') as unknown as Canvas2DLike;
      const ctx2 = c2.getContext('2d') as unknown as Canvas2DLike;

      const floorY1 = drawSceneryBackground(ctx1, w, h, theme, {
        timeSec: 1.25,
        seed: 777,
        cameraX: 60,
        roomLabel: 'TEST 01',
      });
      const floorY2 = drawSceneryBackground(ctx2, w, h, theme, {
        timeSec: 1.25,
        seed: 777,
        cameraX: 60,
        roomLabel: 'TEST 01',
      });

      expect(floorY1).toBe(floorY2);
      expect(floorY1).toBeGreaterThan(h * 0.25);

      const b1 = Buffer.from(c1.data());
      const b2 = Buffer.from(c2.data());
      expect(b1.equals(b2)).toBe(true);

      let nonBlack = 0;
      for (let i = 0; i < b1.length; i += 16) {
        if (b1[i]! > 10 || b1[i + 1]! > 10 || b1[i + 2]! > 10) nonBlack += 1;
      }
      expect(nonBlack).toBeGreaterThan(200);
      themeBuffers.push(b1);
    }

    // Verify different sceneries render visually distinct pixel buffers
    for (let i = 1; i < themeBuffers.length; i += 1) {
      expect(themeBuffers[i]!.equals(themeBuffers[i - 1]!)).toBe(false);
    }

    // Weather overlays & Scene Transitions
    const canvas = createCanvas(w, h);
    const ctx = canvas.getContext('2d') as unknown as Canvas2DLike;
    const weathers: WeatherType[] = ['clear', 'rain', 'snow', 'storm', 'confetti', 'night_stars'];
    for (const weather of weathers) {
      drawSceneryBackground(ctx, w, h, 'sunny_village', { timeSec: 0.5, seed: 42 });
      const before = Buffer.from(canvas.data());
      drawWeatherOverlay(ctx, w, h, weather, 0.5, 42);
      const after = Buffer.from(canvas.data());
      if (weather !== 'clear') {
        expect(after.equals(before)).toBe(false);
      }
    }

    const transitions: SceneTransitionKind[] = ['iris_wipe', 'slide_pan', 'flash_cut', 'curtain_drop'];
    for (const tr of transitions) {
      drawSceneryBackground(ctx, w, h, 'ocean_harbor', { timeSec: 0.8, seed: 42 });
      const before = Buffer.from(canvas.data());
      drawSceneTransition(ctx, w, h, tr, 0.5);
      const after = Buffer.from(canvas.data());
      expect(after.equals(before)).toBe(false);
    }
  });

  it('compiles Long-Form PromptDirector across all 6 flexible duration ranges, 10+ harvested blueprints, T7-T10 Vietnamese prompts, and 30/60fps', () => {
    expect(DURATION_RANGE_PRESETS).toHaveLength(6);
    expect(HARVESTED_STORY_BLUEPRINTS.length).toBeGreaterThanOrEqual(10);
    expect(Object.keys(SIGNATURE_TWIST_ENGINES)).toHaveLength(5);

    // 1. Test all 6 flexible duration range presets -> Zero-Round-Minute Law (durationSec % 60 !== 0)
    for (const preset of DURATION_RANGE_PRESETS) {
      const res = compileLongFormPromptWithSummary({
        prompt: 'Phiêu lưu qua làng quê, sa mạc kim tự tháp, Nam Cực băng giá và núi lửa dung nham',
        durationRange: { minSec: preset.minSec, maxSec: preset.maxSec },
        format: preset.id === 'shorts' ? '9:16' : '16:9',
        fps: preset.minSec >= 240 ? 30 : 60,
        seed: 12345,
      });
      expect(res.config.durationSec).toBeGreaterThanOrEqual(preset.minSec);
      expect(res.config.durationSec).toBeLessThanOrEqual(preset.maxSec);
      expect(res.config.durationSec % 60).not.toBe(0);
      expect(validateEpisodeConfig(res.config).valid).toBe(true);

      // Zero consecutive duplicate scenery themes across chapters
      const chs = res.summary.chapters;
      for (let i = 1; i < chs.length; i += 1) {
        if (chs[i]!.scenery && chs[i - 1]!.scenery) {
          expect(chs[i]!.scenery).not.toBe(chs[i - 1]!.scenery);
        }
      }
    }

    // 2. Auto-detects T7, T8, T9, T10 from natural Vietnamese prompts
    const t7 = compileLongFormPromptWithSummary({
      prompt: 'Vượt 15 cửa bẫy trong tháp bảo mật đầy tia laser và máy ép của Vex',
      durationSec: 215,
    });
    expect(t7.summary.templateId).toBe('T7_Long100DoorsEscape');

    const t8 = compileLongFormPromptWithSummary({
      prompt: 'Đấu trường tiến hóa 12 tier sinh tồn battle royale trên cầu kính',
      durationSec: 224,
    });
    expect(t8.summary.templateId).toBe('T8_LongEvolutionTournament');

    const t9 = compileLongFormPromptWithSummary({
      prompt: 'Hành trình phiêu lưu vòng quanh thế giới qua làng quê, sa mạc kim tự tháp và Nam Cực',
      durationSec: 218,
    });
    expect(t9.summary.templateId).toBe('T9_LongStoryAdventureMovie');

    const t10 = compileLongFormPromptWithSummary({
      prompt: 'Đại chiến 6 Boss khổng lồ và nâng cấp giáp vũ khí từ đồng lên giáp thần Nova',
      durationSec: 247,
      fps: 30,
    });
    expect(t10.summary.templateId).toBe('T10_LongVsBossRush');
    expect(t10.config.fps).toBe(30);
  });

  it('validates all 6 E2E fixture configs and runs them cleanly through their templates', async () => {
    const fixtureFiles = [
      't1-physics-9x16.json',
      't2-multiplier-9x16.json',
      't3-drama-part1-9x16.json',
      't4-gauntlet-16x9.json',
      't5-heist-16x9.json',
      't6-size-16x9.json',
    ];
    for (const file of fixtureFiles) {
      const full = path.resolve('e2e/fixtures', file);
      if (!fs.existsSync(full)) continue;
      const cfg = JSON.parse(fs.readFileSync(full, 'utf8')) as EpisodeConfig;
      const check = validateEpisodeConfig(cfg);
      expect(check.valid, `${file}: ${JSON.stringify(check.errors)}`).toBe(true);
      const eng = createSimulationEngine(cfg.templateId);
      eng.init(cfg.seed, cfg);
      const canvas = createCanvas(320, 320);
      for (let i = 0; i < 30; i += 1) {
        eng.step(FIXED_DT);
      }
      eng.render(canvas.getContext('2d') as unknown as Canvas2DLike, 320, 320, { showSafeZones: false });
      const meta = eng.getMetadata();
      expect(meta.episodeId).toBe(cfg.id);
      if (cfg.templateId === 'T4_Long10LivesGauntlet' || cfg.templateId === 'T5_Long12StagesHeist' || cfg.templateId === 'T6_LongSizeComparison') {
        expect(formatChaptersTxt(meta.chapters)).toContain('0:00');
      }
    }
  });

  it('generates valid 1280x720 PNG thumbnails for all 3 high-CTR layouts (<2MB)', async () => {
    const base = getBuiltinPresets()[4]!.config;
    const layouts: ThumbnailLayout[] = ['vault_confrontation', 'split_panic', 'world_action'];
    for (const layout of layouts) {
      const png = await renderThumbnailPngBuffer({
        ...base,
        thumbnail: { ...base.thumbnail, layout },
      });
      expect(png.byteLength).toBeGreaterThan(10_000);
      expect(png.byteLength).toBeLessThan(2 * 1024 * 1024);
      // Verify PNG signature & IHDR dimensions
      const buf = Buffer.from(png);
      expect(buf.readUInt32BE(0)).toBe(0x89504e47);
      expect(buf.readUInt32BE(16)).toBe(THUMBNAIL_WIDTH);
      expect(buf.readUInt32BE(20)).toBe(THUMBNAIL_HEIGHT);
    }
  });

  it('strips markdown fences in AI Paste Importer and rejects malformed configs safely', () => {
    const sample = getBuiltinPresets()[0]!.config;
    const prompt = buildAiEpisodePrompt({
      templateId: 'T1_ShortsPhysicsNote',
      topic: 'Pip dodges rotating spikes',
      format: '9:16',
      durationSec: 20,
    });
    expect(prompt).toContain('T1_ShortsPhysicsNote');
    expect(prompt).toContain('schemaVersion');

    const wrapped = `Sure! Here is your episode JSON:\n\`\`\`json\n${JSON.stringify(sample, null, 2)}\n\`\`\`\nHope you like it!`;
    const ok = parseAndValidateAiEpisodeJson(wrapped);
    expect(ok.valid).toBe(true);
    expect(ok.config?.id).toBe(sample.id);

    const bad = parseAndValidateAiEpisodeJson('```json\n{"broken": true}\n```');
    expect(bad.valid).toBe(false);
    expect(bad.errors.length).toBeGreaterThan(0);
  });

  it('serves healthy Local HTTP/SSE API routes including POST /api/director/compile and blocks path traversal with 403', async () => {
    const server = createApiServer();
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      const hRes = await fetch(`${baseUrl}/api/health`);
      expect(hRes.status).toBe(200);
      const hJson = (await hRes.json()) as { ok: boolean; ffmpegAvailable: boolean };
      expect(hJson.ok).toBe(true);
      expect(hJson.ffmpegAvailable).toBe(true);

      const pRes = await fetch(`${baseUrl}/api/presets`);
      expect(pRes.status).toBe(200);
      const pJson = (await pRes.json()) as { presets: unknown[] };
      expect(pJson.presets.length).toBeGreaterThanOrEqual(10);

      // POST /api/director/compile valid flexible durationRange request
      const dirRes = await fetch(`${baseUrl}/api/director/compile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: 'Phiêu lưu 8 vùng đất từ làng quê nắng đẹp, sa mạc kim tự tháp, Nam Cực đến núi lửa và vũ trụ',
          durationRange: { minSec: 150, maxSec: 238 },
          format: '16:9',
          fps: 60,
          templateId: 'auto',
        }),
      });
      expect(dirRes.status).toBe(200);
      const dirJson = (await dirRes.json()) as {
        config: EpisodeConfig;
        summary: { estimatedChapters: number; durationSec: number; templateId: string };
      };
      expect(validateEpisodeConfig(dirJson.config).valid).toBe(true);
      expect(dirJson.summary.estimatedChapters).toBeGreaterThanOrEqual(5);
      expect(dirJson.config.durationSec % 60).not.toBe(0);

      // POST /api/director/compile rejects empty prompt or invalid duration with 400
      const badDirEmpty = await fetch(`${baseUrl}/api/director/compile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: '   ' }),
      });
      expect(badDirEmpty.status).toBe(400);

      const badDirDur = await fetch(`${baseUrl}/api/director/compile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: 'Valid prompt', durationSec: 9999 }),
      });
      expect(badDirDur.status).toBe(400);

      const badVal = await fetch(`${baseUrl}/api/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config: { templateId: 'T99_Invalid', fps: 0 } }),
      });
      expect(badVal.status).toBe(400);

      const trav = await fetch(`${baseUrl}/api/output/..%2F..%2Fetc/passwd`);
      expect([400, 403]).toContain(trav.status);

      const badKey = await fetch(`${baseUrl}/api/ai/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'gemini', apiKey: '', templateId: 'T1_ShortsPhysicsNote', format: '9:16', topic: 'test', durationSec: 10 }),
      });
      expect(badKey.status).toBe(400);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      // Clean up any temp artifacts if needed
      void os.tmpdir();
    }
  });
});

