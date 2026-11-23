import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';

import { cleanupTempDir, createTempDir, runRenderCli, withTemporaryAudioAssets } from '../lib/cli.mjs';
import { cloneFixture, writeTempFixture } from '../lib/fixtures.mjs';
import {
  assertValidThumbnailPng,
  assertValidVideoMp4,
  validateMetadataJson,
  writeSyntheticWav,
} from '../lib/media.mjs';

test('T4.03 Workflow 3: Headless Daily Batch Factory across all 6 templates (T1-T6) + Custom Drop-In Audio WAVs', { timeout: 180_000 }, async () => {
  const tmpDir = await createTempDir('e2e-wf3-batch-');
  try {
    const batchDir = path.join(tmpDir, 'batch');
    const outRoot = path.join(tmpDir, 'out');
    await fs.mkdir(batchDir, { recursive: true });

    const specs = [
      { file: '01_t1.json', fixture: 't1-physics-9x16.json', tid: 'T1_ShortsPhysicsNote', w: 1080, h: 1920, chapters: false },
      { file: '02_t2.json', fixture: 't2-multiplier-9x16.json', tid: 'T2_ShortsMultiplier', w: 1080, h: 1920, chapters: false },
      { file: '03_t3.json', fixture: 't3-drama-part1-9x16.json', tid: 'T3_ShortsDrama3Part', w: 1080, h: 1920, chapters: false },
      { file: '04_t4.json', fixture: 't4-gauntlet-16x9.json', tid: 'T4_Long10LivesGauntlet', w: 1920, h: 1080, chapters: true },
      { file: '05_t5.json', fixture: 't5-heist-16x9.json', tid: 'T5_Long12StagesHeist', w: 1920, h: 1080, chapters: true },
      { file: '06_t6.json', fixture: 't6-size-16x9.json', tid: 'T6_LongSizeComparison', w: 1920, h: 1080, chapters: true },
    ];

    const slugs = [];
    for (const s of specs) {
      const slug = `wf3_${s.tid.slice(0, 2).toLowerCase()}_${crypto.randomBytes(3).toString('hex')}`;
      slugs.push({ ...s, slug });
      await writeTempFixture(batchDir, s.file, cloneFixture(s.fixture, { id: slug, slug, durationSec: 1.5 }));
    }

    const sfxTmp = path.join(tmpDir, 'boing.wav');
    const bgmTmp = path.join(tmpDir, 'playful.wav');
    await writeSyntheticWav(sfxTmp, { durationSec: 0.25, freqHz: 520 });
    await writeSyntheticWav(bgmTmp, { durationSec: 1.5, freqHz: 330 });
    const sfxBytes = await fs.readFile(sfxTmp);
    const bgmBytes = await fs.readFile(bgmTmp);

    await withTemporaryAudioAssets({ 'sfx/boing.wav': sfxBytes, 'bgm/playful.wav': bgmBytes }, async () => {
      const res = await runRenderCli(['--batch', batchDir, '--out', outRoot], { timeoutMs: 180_000 });
      assert.strictEqual(res.code, 0, `Batch render failed:\n${res.stdout}\n${res.stderr}`);
      assert.match(res.stdout, /6 succeeded, 0 failed/i);
    });

    for (const item of slugs) {
      const epDir = path.join(outRoot, item.slug);
      await assertValidVideoMp4(path.join(epDir, 'video.mp4'), { width: item.w, height: item.h, fps: 60 });
      await assertValidThumbnailPng(path.join(epDir, 'thumbnail.png'));
      const meta = JSON.parse(await fs.readFile(path.join(epDir, 'metadata.json'), 'utf8'));
      validateMetadataJson(meta, { templateId: item.tid, width: item.w, height: item.h, fps: 60 });
      if (item.chapters) {
        assert.strictEqual(fsSync.existsSync(path.join(epDir, 'chapters.txt')), true);
      }
    }
  } finally {
    await cleanupTempDir(tmpDir);
  }
});
