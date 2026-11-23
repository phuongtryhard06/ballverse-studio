import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { after, before, test } from 'node:test';

import { PROJECT_ROOT, withTemporaryAudioAssets } from '../lib/cli.mjs';
import { cloneFixture } from '../lib/fixtures.mjs';
import { inspectPng, writeSyntheticWav } from '../lib/media.mjs';
import { acquireStudioServer, apiRequest, consumeSseEvents, startMockAiServer } from '../lib/server.mjs';

let server;

before(async () => {
  server = await acquireStudioServer({ startupTimeoutMs: 45_000 });
});

after(async () => {
  if (server) await server.stop();
});

test('T1.41 GET /api/health reports ok=true with ffmpeg and ffprobe available', async () => {
  const res = await apiRequest(server.apiUrl, '/api/health');
  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.json.ok, true);
  assert.strictEqual(res.json.ffmpegAvailable, true);
  assert.strictEqual(res.json.ffprobeAvailable, true);
});

test('T1.42 GET /api/presets returns all 6 built-in templates and file presets', async () => {
  const res = await apiRequest(server.apiUrl, '/api/presets');
  assert.strictEqual(res.status, 200);
  assert.ok(Array.isArray(res.json.presets));
  assert.ok(res.json.presets.length >= 6);
  const tids = new Set(res.json.presets.map((p) => p.templateId));
  for (const req of ['T1_ShortsPhysicsNote', 'T2_ShortsMultiplier', 'T3_ShortsDrama3Part', 'T4_Long10LivesGauntlet', 'T5_Long12StagesHeist', 'T6_LongSizeComparison']) {
    assert.ok(tids.has(req), `Missing preset for ${req}`);
  }
});

test('T1.43 GET /api/assets/audio detects staged drop-in WAVs in assets/sfx/ and assets/bgm/', async () => {
  const tmpWavBuf = await (async () => {
    const p = path.join(PROJECT_ROOT, 'assets', 'sfx');
    await fs.mkdir(p, { recursive: true });
    return p;
  })();
  assert.ok(tmpWavBuf);

  const synthPath = path.join('/tmp', `e2e_probe_${crypto.randomBytes(4).toString('hex')}.wav`);
  await writeSyntheticWav(synthPath, { durationSec: 0.3, freqHz: 660 });
  const wavBytes = await fs.readFile(synthPath);
  await fs.rm(synthPath, { force: true });

  await withTemporaryAudioAssets(
    { 'sfx/e2e_ping.wav': wavBytes, 'bgm/e2e_loop.wav': wavBytes },
    async () => {
      const res = await apiRequest(server.apiUrl, '/api/assets/audio');
      assert.strictEqual(res.status, 200);
      assert.ok(res.json.sfx.includes('e2e_ping.wav'));
      assert.ok(res.json.bgm.includes('e2e_loop.wav'));
    }
  );
});

test('T1.44 POST /api/validate returns 200 with exact resolution and totalFrames summary', async () => {
  const cfg = cloneFixture('t1-physics-9x16.json', { durationSec: 2.0 });
  const res = await apiRequest(server.apiUrl, '/api/validate', { method: 'POST', body: { config: cfg } });
  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.json.valid, true);
  assert.strictEqual(res.json.summary.width, 1080);
  assert.strictEqual(res.json.summary.height, 1920);
  assert.strictEqual(res.json.summary.totalFrames, 120);
});

test('T1.45 POST /api/thumbnail returns raw 1280x720 image/png bytes', async () => {
  const cfg = cloneFixture('t5-heist-16x9.json');
  const res = await apiRequest(server.apiUrl, '/api/thumbnail', { method: 'POST', body: { config: cfg } });
  assert.strictEqual(res.status, 200);
  assert.match(res.headers['content-type'] || '', /image\/png/);
  const tmpPng = path.join('/tmp', `e2e_thumb_${crypto.randomBytes(4).toString('hex')}.png`);
  try {
    await fs.writeFile(tmpPng, res.buffer);
    const info = await inspectPng(tmpPng);
    assert.strictEqual(info.width, 1280);
    assert.strictEqual(info.height, 720);
  } finally {
    await fs.rm(tmpPng, { force: true });
  }
});

test('T1.46 POST /api/thumbnail?encoding=json returns dataUrl with width=1280 and height=720', async () => {
  const cfg = cloneFixture('t4-gauntlet-16x9.json');
  const res = await apiRequest(server.apiUrl, '/api/thumbnail?encoding=json', { method: 'POST', body: { config: cfg } });
  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.json.width, 1280);
  assert.strictEqual(res.json.height, 720);
  assert.ok(res.json.dataUrl.startsWith('data:image/png;base64,'));
});

test('T1.47 POST /api/render -> SSE /events -> GET /api/render/:id -> GET /api/output artifacts', async () => {
  const slug = `e2e_t1_api_${crypto.randomBytes(4).toString('hex')}`;
  const cfg = cloneFixture('t1-physics-9x16.json', { id: slug, slug, durationSec: 1.5 });
  try {
    const startRes = await apiRequest(server.apiUrl, '/api/render', { method: 'POST', body: { config: cfg } });
    assert.strictEqual(startRes.status, 202);
    const { jobId } = startRes.json;
    assert.ok(jobId);

    const events = await consumeSseEvents(`${server.apiUrl}/api/render/${jobId}/events`, { timeoutMs: 60_000 });
    assert.ok(events.some((e) => e.event === 'completed'), 'Expected SSE completed event');

    const statusRes = await apiRequest(server.apiUrl, `/api/render/${jobId}`);
    assert.strictEqual(statusRes.status, 200);
    assert.strictEqual(statusRes.json.status, 'completed');

    const mp4Res = await apiRequest(server.apiUrl, `/api/output/${slug}/video.mp4`);
    assert.strictEqual(mp4Res.status, 200);
    assert.ok(mp4Res.buffer.byteLength > 20_000);

    const metaRes = await apiRequest(server.apiUrl, `/api/output/${slug}/metadata.json`);
    assert.strictEqual(metaRes.status, 200);
    assert.strictEqual(metaRes.json.episodeId, slug);
  } finally {
    await fs.rm(path.join(PROJECT_ROOT, 'output', slug), { recursive: true, force: true });
  }
});

test('T1.48 POST /api/ai/prompt generates prompt for requested templateId and topic', async () => {
  const res = await apiRequest(server.apiUrl, '/api/ai/prompt', {
    method: 'POST',
    body: { templateId: 'T5_Long12StagesHeist', topic: 'Secret cookie bunker', format: '16:9', durationSec: 30 },
  });
  assert.strictEqual(res.status, 200);
  assert.strictEqual(res.json.templateId, 'T5_Long12StagesHeist');
  assert.ok(res.json.prompt.includes('Secret cookie bunker'));
});

test('T1.49 POST /api/ai/generate works cleanly against local mock OpenAI server', async () => {
  const sample = cloneFixture('t1-physics-9x16.json', { id: 'mock_ai_ep', slug: 'mock_ai_ep' });
  const mock = await startMockAiServer(() => ({
    status: 200,
    body: { choices: [{ message: { content: JSON.stringify(sample) } }] },
  }));
  try {
    const res = await apiRequest(server.apiUrl, '/api/ai/generate', {
      method: 'POST',
      body: {
        provider: 'openai',
        apiKey: 'sk-test-local-mock',
        baseUrl: mock.url,
        templateId: 'T1_ShortsPhysicsNote',
        topic: 'Mock AI Test',
        format: '9:16',
        durationSec: 2.5,
      },
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.json.valid, true);
    assert.strictEqual(res.json.config.id, 'mock_ai_ep');
  } finally {
    await mock.close();
  }
});

test('T1.50 Phase 0 deliverable docs/COMPETITOR_TECH_AUDIT.md exists and is substantive', async () => {
  const text = await fs.readFile(path.join(PROJECT_ROOT, 'docs', 'COMPETITOR_TECH_AUDIT.md'), 'utf8');
  assert.ok(text.length > 5000);
  assert.match(text, /seedpit/i);
  assert.match(text, /DesignTokens|Safe Zone/i);
});

test('T1.51 Phase 3 deliverable docs/PHASE3_QA_REPORT.md exists and documents both Flagships', async () => {
  const text = await fs.readFile(path.join(PROJECT_ROOT, 'docs', 'PHASE3_QA_REPORT.md'), 'utf8');
  assert.ok(text.length > 1500);
  assert.match(text, /flagship_shorts_9x16/);
  assert.match(text, /flagship_long_16x9/);
  assert.match(text, /LUFS/);
});

test('T1.52 Vietnamese README.md and docs/USER_GUIDE.md exist and document CLI + Web Studio workflow', async () => {
  const readme = await fs.readFile(path.join(PROJECT_ROOT, 'README.md'), 'utf8');
  const guide = await fs.readFile(path.join(PROJECT_ROOT, 'docs', 'USER_GUIDE.md'), 'utf8');
  assert.ok(readme.length > 1000 && guide.length > 1500);
  assert.match(readme, /npm run dev/);
  assert.match(readme, /npm run render/);
  assert.match(guide, /Safe Zone/);
  assert.match(guide, /assets\/sfx|Prompt Director|SceneryEngine/);
});

test('T1.53 POST /api/director/compile compiles Vietnamese prompt with flexible 2-4m duration range into non-round multi-minute EpisodeConfig with >=6 chapters', async () => {
  const res = await apiRequest(server.apiUrl, '/api/director/compile', {
    method: 'POST',
    body: {
      prompt: 'Phiêu lưu vòng quanh thế giới 8 vùng đất từ làng quê nắng đẹp, sa mạc kim tự tháp, Nam Cực băng giá đến núi lửa dung nham và vũ trụ sâu thẳm',
      durationRange: { minSec: 150, maxSec: 238 },
      format: '16:9',
      fps: 60,
      templateId: 'auto',
    },
  });
  assert.strictEqual(res.status, 200);
  assert.ok(res.json.config && res.json.summary);
  assert.strictEqual(res.json.config.format, '16:9');
  assert.ok(res.json.config.durationSec >= 150 && res.json.config.durationSec <= 238);
  assert.notStrictEqual(res.json.config.durationSec % 60, 0, 'Expected non-round durationSec');
  assert.ok(res.json.summary.estimatedChapters >= 6);
  assert.ok(Array.isArray(res.json.summary.chapters) && res.json.summary.chapters.length >= 6);
  assert.ok(res.json.summary.sceneries.length >= 4);

  const valRes = await apiRequest(server.apiUrl, '/api/validate', {
    method: 'POST',
    body: { config: res.json.config },
  });
  assert.strictEqual(valRes.status, 200);
  assert.strictEqual(valRes.json.valid, true);
});

