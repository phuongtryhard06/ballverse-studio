import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import path from 'node:path';
import { test } from 'node:test';

import { cleanupTempDir, createTempDir, runRenderCli, withTemporaryAudioAssets } from '../lib/cli.mjs';
import { cloneFixture, writeTempFixture } from '../lib/fixtures.mjs';
import { analyzeVolume, assertValidVideoMp4 } from '../lib/media.mjs';

function uniqueSlug(prefix) {
  return `${prefix}_${crypto.randomBytes(4).toString('hex')}`;
}

test('T2.31 Zero-byte WAV in assets/sfx/boing.wav falls back gracefully to procedural synth', async () => {
  const tmpDir = await createTempDir('e2e-t2-zerowav-');
  try {
    const slug = uniqueSlug('zerowav');
    const cfg = cloneFixture('t1-physics-9x16.json', { id: slug, slug, durationSec: 1.5 });
    const cfgPath = await writeTempFixture(tmpDir, `${slug}.json`, cfg);
    const outRoot = path.join(tmpDir, 'out');

    await withTemporaryAudioAssets({ 'sfx/boing.wav': Buffer.alloc(0) }, async () => {
      const res = await runRenderCli(['--config', cfgPath, '--out', outRoot]);
      assert.strictEqual(res.code, 0, res.stderr);
      const mp4 = path.join(outRoot, slug, 'video.mp4');
      await assertValidVideoMp4(mp4, { width: 1080, height: 1920, fps: 60 });
      const vol = await analyzeVolume(mp4);
      assert.ok(vol.maxVolumeDb > -25);
    });
  } finally {
    await cleanupTempDir(tmpDir);
  }
});

test('T2.32 Corrupt garbage bytes in assets/bgm/playful.wav fall back gracefully without crashing FFmpeg', async () => {
  const tmpDir = await createTempDir('e2e-t2-corruptwav-');
  try {
    const slug = uniqueSlug('corruptwav');
    const cfg = cloneFixture('t1-physics-9x16.json', { id: slug, slug, durationSec: 1.5 });
    const cfgPath = await writeTempFixture(tmpDir, `${slug}.json`, cfg);
    const outRoot = path.join(tmpDir, 'out');

    await withTemporaryAudioAssets({ 'bgm/playful.wav': Buffer.from('NOT_A_VALID_RIFF_WAV_FILE_PAYLOAD_1234567890') }, async () => {
      const res = await runRenderCli(['--config', cfgPath, '--out', outRoot]);
      assert.strictEqual(res.code, 0, res.stderr);
      await assertValidVideoMp4(path.join(outRoot, slug, 'video.mp4'), { width: 1080, height: 1920, fps: 60 });
    });
  } finally {
    await cleanupTempDir(tmpDir);
  }
});

test('T2.33 All audio volumes set to 0 still muxes a valid silent AAC stereo 48kHz stream', async () => {
  const tmpDir = await createTempDir('e2e-t2-silent-');
  try {
    const slug = uniqueSlug('silent');
    const cfg = cloneFixture('t1-physics-9x16.json', {
      id: slug,
      slug,
      durationSec: 1.5,
      audio: { masterVolume: 0, noteVolume: 0, sfxVolume: 0, bgmVolume: 0, bgmEnabled: false },
    });
    const cfgPath = await writeTempFixture(tmpDir, `${slug}.json`, cfg);
    const outRoot = path.join(tmpDir, 'out');

    const res = await runRenderCli(['--config', cfgPath, '--out', outRoot]);
    assert.strictEqual(res.code, 0, res.stderr);
    const mp4 = path.join(outRoot, slug, 'video.mp4');
    await assertValidVideoMp4(mp4, { width: 1080, height: 1920, fps: 60, expectSilent: true });
    const vol = await analyzeVolume(mp4);
    assert.ok(vol.maxVolumeDb <= -60 || vol.maxVolumeDb === -Infinity, `Expected silent audio, got ${vol.maxVolumeDb} dB`);
  } finally {
    await cleanupTempDir(tmpDir);
  }
});

test('T2.34 particleDensity=0 renders valid animated MP4 cleanly with zero crashes', async () => {
  const tmpDir = await createTempDir('e2e-t2-nopart-');
  try {
    const slug = uniqueSlug('nopart');
    const cfg = cloneFixture('t2-multiplier-9x16.json', {
      id: slug,
      slug,
      durationSec: 1.5,
      params: { particleDensity: 0 },
    });
    const cfgPath = await writeTempFixture(tmpDir, `${slug}.json`, cfg);
    const outRoot = path.join(tmpDir, 'out');
    const res = await runRenderCli(['--config', cfgPath, '--out', outRoot]);
    assert.strictEqual(res.code, 0, res.stderr);
    await assertValidVideoMp4(path.join(outRoot, slug, 'video.mp4'), { width: 1080, height: 1920, fps: 60 });
  } finally {
    await cleanupTempDir(tmpDir);
  }
});

test('T2.35 Minimum boundary durationSec=1 renders valid 60-frame MP4', async () => {
  const tmpDir = await createTempDir('e2e-t2-1sec-');
  try {
    const slug = uniqueSlug('onesec');
    const cfg = cloneFixture('t1-physics-9x16.json', { id: slug, slug, durationSec: 1.0 });
    const cfgPath = await writeTempFixture(tmpDir, `${slug}.json`, cfg);
    const outRoot = path.join(tmpDir, 'out');
    const res = await runRenderCli(['--config', cfgPath, '--out', outRoot]);
    assert.strictEqual(res.code, 0, res.stderr);
    await assertValidVideoMp4(path.join(outRoot, slug, 'video.mp4'), {
      width: 1080,
      height: 1920,
      fps: 60,
      minDurationSec: 0.85,
      maxDurationSec: 1.2,
    });
  } finally {
    await cleanupTempDir(tmpDir);
  }
});

test('T2.36 T4 gauntlet boundary stageCount=1 and stageCount=30 both render cleanly', async () => {
  const tmpDir = await createTempDir('e2e-t2-stages-');
  try {
    const s1 = uniqueSlug('st1');
    const cfg1 = cloneFixture('t4-gauntlet-16x9.json', {
      id: s1,
      slug: s1,
      durationSec: 1.5,
      params: { stageCount: 1, levels: [] },
    });
    const p1 = await writeTempFixture(tmpDir, `${s1}.json`, cfg1);
    const out1 = path.join(tmpDir, 'out1');
    const r1 = await runRenderCli(['--config', p1, '--out', out1]);
    assert.strictEqual(r1.code, 0, r1.stderr);

    const s30 = uniqueSlug('st30');
    const cfg30 = cloneFixture('t4-gauntlet-16x9.json', {
      id: s30,
      slug: s30,
      durationSec: 2.0,
      params: { stageCount: 30, levels: [] },
    });
    const p30 = await writeTempFixture(tmpDir, `${s30}.json`, cfg30);
    const out30 = path.join(tmpDir, 'out30');
    const r30 = await runRenderCli(['--config', p30, '--out', out30]);
    assert.strictEqual(r30.code, 0, r30.stderr);
  } finally {
    await cleanupTempDir(tmpDir);
  }
});

test('T2.37 bgmEnabled=false still produces audible SFX and collision notes', async () => {
  const tmpDir = await createTempDir('e2e-t2-nobgm-');
  try {
    const slug = uniqueSlug('nobgm');
    const cfg = cloneFixture('t1-physics-9x16.json', {
      id: slug,
      slug,
      durationSec: 2.0,
      audio: { bgmEnabled: false, bgmVolume: 0 },
    });
    const cfgPath = await writeTempFixture(tmpDir, `${slug}.json`, cfg);
    const outRoot = path.join(tmpDir, 'out');
    const res = await runRenderCli(['--config', cfgPath, '--out', outRoot]);
    assert.strictEqual(res.code, 0, res.stderr);
    const vol = await analyzeVolume(path.join(outRoot, slug, 'video.mp4'));
    assert.ok(vol.maxVolumeDb > -25, `Expected audible SFX/notes when BGM off, got ${vol.maxVolumeDb}`);
  } finally {
    await cleanupTempDir(tmpDir);
  }
});
