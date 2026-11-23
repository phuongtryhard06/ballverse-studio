import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';

import { cleanupTempDir, createTempDir, runRenderCli } from '../lib/cli.mjs';
import {
  assertOriginalIpConfig,
  assertOriginalIpMetadata,
  cloneFixture,
  loadFixture,
  writeTempFixture,
} from '../lib/fixtures.mjs';
import {
  analyzeVolume,
  assertValidChaptersTxt,
  assertValidThumbnailPng,
  assertValidVideoMp4,
  compareRgbaBuffers,
  computeRgbaStats,
  extractVideoFrameRgba,
  validateMetadataJson,
} from '../lib/media.mjs';

function uniqueSlug(prefix) {
  return `${prefix}_${crypto.randomBytes(4).toString('hex')}`;
}

async function renderAndVerifyFixture(fixtureName, expected) {
  const tmpDir = await createTempDir(`e2e-t1-${expected.tag}-`);
  try {
    const slug = uniqueSlug(expected.tag);
    const cfg = cloneFixture(fixtureName, { id: slug, slug, durationSec: expected.durationSec });
    assertOriginalIpConfig(cfg, fixtureName);
    const cfgPath = await writeTempFixture(tmpDir, `${slug}.json`, cfg);
    const outRoot = path.join(tmpDir, 'out');

    const res = await runRenderCli(['--config', cfgPath, '--out', outRoot]);
    assert.strictEqual(res.code, 0, `CLI failed for ${fixtureName}:\n${res.stdout}\n${res.stderr}`);

    const epDir = path.join(outRoot, slug);
    const mp4Path = path.join(epDir, 'video.mp4');
    const thumbPath = path.join(epDir, 'thumbnail.png');
    const metaPath = path.join(epDir, 'metadata.json');

    await assertValidVideoMp4(mp4Path, {
      width: expected.width,
      height: expected.height,
      fps: 60,
      minDurationSec: expected.durationSec - 0.25,
      maxDurationSec: expected.durationSec + 0.25,
      allowedSampleRates: [48000],
    });

    const vol = await analyzeVolume(mp4Path);
    assert.ok(vol.maxVolumeDb > -25, `Expected audible audio for ${fixtureName}, got ${vol.maxVolumeDb}`);

    const fEarly = await extractVideoFrameRgba(mp4Path, 0.3, expected.width, expected.height);
    const fLate = await extractVideoFrameRgba(mp4Path, expected.durationSec - 0.3, expected.width, expected.height);
    const stats = computeRgbaStats(fLate);
    assert.ok(stats.uniqueColorSampleCount >= 8, `Expected non-blank frames for ${fixtureName}`);
    const diff = compareRgbaBuffers(fEarly, fLate);
    assert.ok(diff.diffRatio > 0.005, `Expected animated distinct frames for ${fixtureName}, diff=${diff.diffRatio}`);

    await assertValidThumbnailPng(thumbPath);
    const meta = JSON.parse(await fs.readFile(metaPath, 'utf8'));
    validateMetadataJson(meta, {
      templateId: expected.templateId,
      format: expected.format,
      width: expected.width,
      height: expected.height,
      fps: 60,
      durationSec: expected.durationSec,
    });
    assertOriginalIpMetadata(meta, fixtureName);

    if (expected.expectChapters) {
      const chapPath = path.join(epDir, 'chapters.txt');
      assert.strictEqual(fsSync.existsSync(chapPath), true, `Missing chapters.txt for ${fixtureName}`);
      const chapText = await fs.readFile(chapPath, 'utf8');
      assertValidChaptersTxt(chapText, { minEntries: 2, minSpacingSec: 1, maxDurationSec: expected.durationSec + 1 });
    }
  } finally {
    await cleanupTempDir(tmpDir);
  }
}

test('T1.01 CLI --help exits 0 and documents --config, --batch, --out, --dry-run, --thumbnail-only', async () => {
  const res = await runRenderCli(['--help']);
  assert.strictEqual(res.code, 0);
  assert.match(res.stdout, /--config/);
  assert.match(res.stdout, /--batch/);
  assert.match(res.stdout, /--out/);
  assert.match(res.stdout, /--dry-run/);
  assert.match(res.stdout, /--thumbnail-only/);
});

test('T1.02 CLI --dry-run validates episode without creating output artifacts', async () => {
  const tmpDir = await createTempDir('e2e-t1-dryrun-');
  try {
    const slug = uniqueSlug('dryrun');
    const cfg = cloneFixture('t1-physics-9x16.json', { id: slug, slug });
    const cfgPath = await writeTempFixture(tmpDir, `${slug}.json`, cfg);
    const outRoot = path.join(tmpDir, 'out');
    const res = await runRenderCli(['--config', cfgPath, '--out', outRoot, '--dry-run']);
    assert.strictEqual(res.code, 0, res.stderr);
    assert.strictEqual(fsSync.existsSync(path.join(outRoot, slug, 'video.mp4')), false);
  } finally {
    await cleanupTempDir(tmpDir);
  }
});

test('T1.03 CLI --thumbnail-only emits 1280x720 PNG and metadata.json without video.mp4', async () => {
  const tmpDir = await createTempDir('e2e-t1-thumbonly-');
  try {
    const slug = uniqueSlug('thumbonly');
    const cfg = cloneFixture('t5-heist-16x9.json', { id: slug, slug });
    const cfgPath = await writeTempFixture(tmpDir, `${slug}.json`, cfg);
    const outRoot = path.join(tmpDir, 'out');
    const res = await runRenderCli(['--config', cfgPath, '--out', outRoot, '--thumbnail-only']);
    assert.strictEqual(res.code, 0, res.stderr);
    const epDir = path.join(outRoot, slug);
    assert.strictEqual(fsSync.existsSync(path.join(epDir, 'video.mp4')), false);
    await assertValidThumbnailPng(path.join(epDir, 'thumbnail.png'));
    const meta = JSON.parse(await fs.readFile(path.join(epDir, 'metadata.json'), 'utf8'));
    validateMetadataJson(meta, { templateId: 'T5_Long12StagesHeist' });
  } finally {
    await cleanupTempDir(tmpDir);
  }
});

test('T1.04 CLI --duration override adjusts output video duration cleanly', async () => {
  const tmpDir = await createTempDir('e2e-t1-durov-');
  try {
    const slug = uniqueSlug('durov');
    const cfg = cloneFixture('t1-physics-9x16.json', { id: slug, slug, durationSec: 10 });
    const cfgPath = await writeTempFixture(tmpDir, `${slug}.json`, cfg);
    const outRoot = path.join(tmpDir, 'out');
    const res = await runRenderCli(['--config', cfgPath, '--out', outRoot, '--duration', '1.5']);
    assert.strictEqual(res.code, 0, res.stderr);
    await assertValidVideoMp4(path.join(outRoot, slug, 'video.mp4'), {
      width: 1080,
      height: 1920,
      fps: 60,
      minDurationSec: 1.3,
      maxDurationSec: 1.75,
    });
  } finally {
    await cleanupTempDir(tmpDir);
  }
});

test('T1.05 CLI --width and --height even overrides render requested dimensions', async () => {
  const tmpDir = await createTempDir('e2e-t1-dimov-');
  try {
    const slug = uniqueSlug('dimov');
    const cfg = cloneFixture('t1-physics-9x16.json', { id: slug, slug, durationSec: 1.5 });
    const cfgPath = await writeTempFixture(tmpDir, `${slug}.json`, cfg);
    const outRoot = path.join(tmpDir, 'out');
    const res = await runRenderCli(['--config', cfgPath, '--out', outRoot, '--width', '540', '--height', '960']);
    assert.strictEqual(res.code, 0, res.stderr);
    await assertValidVideoMp4(path.join(outRoot, slug, 'video.mp4'), {
      width: 540,
      height: 960,
      fps: 60,
      minDurationSec: 1.3,
      maxDurationSec: 1.75,
    });
  } finally {
    await cleanupTempDir(tmpDir);
  }
});

test('T1.06 Template T1_ShortsPhysicsNote renders full 9:16 60fps animated MP4 + thumbnail + metadata', async () => {
  await renderAndVerifyFixture('t1-physics-9x16.json', {
    tag: 't1',
    templateId: 'T1_ShortsPhysicsNote',
    format: '9:16',
    width: 1080,
    height: 1920,
    durationSec: 2.0,
    expectChapters: false,
  });
});

test('T1.07 Template T2_ShortsMultiplier renders full 9:16 60fps animated MP4 + thumbnail + metadata', async () => {
  await renderAndVerifyFixture('t2-multiplier-9x16.json', {
    tag: 't2',
    templateId: 'T2_ShortsMultiplier',
    format: '9:16',
    width: 1080,
    height: 1920,
    durationSec: 2.0,
    expectChapters: false,
  });
});

test('T1.08 Template T3_ShortsDrama3Part renders full 9:16 60fps animated MP4 + thumbnail + metadata', async () => {
  await renderAndVerifyFixture('t3-drama-part1-9x16.json', {
    tag: 't3',
    templateId: 'T3_ShortsDrama3Part',
    format: '9:16',
    width: 1080,
    height: 1920,
    durationSec: 2.0,
    expectChapters: false,
  });
});

test('T1.09 Template T4_Long10LivesGauntlet renders full 16:9 60fps animated MP4 + chapters.txt', async () => {
  await renderAndVerifyFixture('t4-gauntlet-16x9.json', {
    tag: 't4',
    templateId: 'T4_Long10LivesGauntlet',
    format: '16:9',
    width: 1920,
    height: 1080,
    durationSec: 2.5,
    expectChapters: true,
  });
});

test('T1.10 Template T5_Long12StagesHeist renders full 16:9 60fps animated MP4 + chapters.txt', async () => {
  await renderAndVerifyFixture('t5-heist-16x9.json', {
    tag: 't5',
    templateId: 'T5_Long12StagesHeist',
    format: '16:9',
    width: 1920,
    height: 1080,
    durationSec: 2.5,
    expectChapters: true,
  });
});

test('T1.11 Template T6_LongSizeComparison renders full 16:9 60fps animated MP4 + chapters.txt', async () => {
  await renderAndVerifyFixture('t6-size-16x9.json', {
    tag: 't6',
    templateId: 'T6_LongSizeComparison',
    format: '16:9',
    width: 1920,
    height: 1080,
    durationSec: 2.5,
    expectChapters: true,
  });
});

test('T1.12 CLI --batch renders multiple episode configs in sorted order with exit 0', async () => {
  const tmpDir = await createTempDir('e2e-t1-batch-');
  try {
    const batchDir = path.join(tmpDir, 'batch');
    const outRoot = path.join(tmpDir, 'out');
    await fs.mkdir(batchDir, { recursive: true });
    const s1 = uniqueSlug('b1');
    const s2 = uniqueSlug('b2');
    await writeTempFixture(batchDir, '01_t1.json', cloneFixture('t1-physics-9x16.json', { id: s1, slug: s1, durationSec: 1.5 }));
    await writeTempFixture(batchDir, '02_t5.json', cloneFixture('t5-heist-16x9.json', { id: s2, slug: s2, durationSec: 1.5 }));

    const res = await runRenderCli(['--batch', batchDir, '--out', outRoot]);
    assert.strictEqual(res.code, 0, res.stderr);
    assert.match(res.stdout, /2 succeeded, 0 failed/i);
    assert.strictEqual(fsSync.existsSync(path.join(outRoot, s1, 'video.mp4')), true);
    assert.strictEqual(fsSync.existsSync(path.join(outRoot, s2, 'video.mp4')), true);
  } finally {
    await cleanupTempDir(tmpDir);
  }
});

test('T1.13 CLI --dir alias works identically to --batch with --thumbnail-only', async () => {
  const tmpDir = await createTempDir('e2e-t1-diralias-');
  try {
    const batchDir = path.join(tmpDir, 'batch');
    const outRoot = path.join(tmpDir, 'out');
    await fs.mkdir(batchDir, { recursive: true });
    const s1 = uniqueSlug('d1');
    const s2 = uniqueSlug('d2');
    await writeTempFixture(batchDir, 'a.json', cloneFixture('t2-multiplier-9x16.json', { id: s1, slug: s1 }));
    await writeTempFixture(batchDir, 'b.json', cloneFixture('t4-gauntlet-16x9.json', { id: s2, slug: s2 }));

    const res = await runRenderCli(['--dir', batchDir, '--out', outRoot, '--thumbnail-only']);
    assert.strictEqual(res.code, 0, res.stderr);
    await assertValidThumbnailPng(path.join(outRoot, s1, 'thumbnail.png'));
    await assertValidThumbnailPng(path.join(outRoot, s2, 'thumbnail.png'));
  } finally {
    await cleanupTempDir(tmpDir);
  }
});

test('T1.14 CLI --batch --dry-run validates entire project episodes/ library cleanly', async () => {
  const res = await runRenderCli(['--batch', 'episodes', '--dry-run']);
  assert.strictEqual(res.code, 0, res.stderr);
  assert.match(res.stdout, /0 failed/i);
});

test('T1.15 All canonical E2E fixtures use copyright-safe original character IP (no Seed/Kevin/Nokia)', () => {
  for (const name of ['t1-physics-9x16.json', 't2-multiplier-9x16.json', 't3-drama-part1-9x16.json', 't4-gauntlet-16x9.json', 't5-heist-16x9.json', 't6-size-16x9.json']) {
    assertOriginalIpConfig(loadFixture(name), name);
  }
});
