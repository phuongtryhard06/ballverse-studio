import assert from 'node:assert/strict';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';

import { PROJECT_ROOT } from '../lib/cli.mjs';
import { assertOriginalIpMetadata } from '../lib/fixtures.mjs';
import {
  analyzeLoudness,
  analyzeVolume,
  assertValidChaptersTxt,
  assertValidThumbnailPng,
  assertValidVideoMp4,
  compareRgbaBuffers,
  computeRgbaStats,
  extractVideoFrameRgba,
  validateMetadataJson,
} from '../lib/media.mjs';

test(
  'T4.05 Workflow 5: Phase 3 Flagship Production QA Audit (Sample A Shorts 9:16 + Sample B Long-Form 16:9 + Phase 0/3 Docs)',
  { timeout: 120_000 },
  async () => {
    const sampleADir = path.join(PROJECT_ROOT, 'output', 'flagship_shorts_9x16');
    const sampleBDir = path.join(PROJECT_ROOT, 'output', 'flagship_long_16x9');

    assert.strictEqual(fsSync.existsSync(sampleADir), true, 'Missing Flagship Sample A output/flagship_shorts_9x16');
    assert.strictEqual(fsSync.existsSync(sampleBDir), true, 'Missing Flagship Sample B output/flagship_long_16x9');

    // --- Sample A: Shorts 9:16 (20-30s, 1080x1920 @ 60fps) ---
    const mp4A = path.join(sampleADir, 'video.mp4');
    await assertValidVideoMp4(mp4A, {
      width: 1080,
      height: 1920,
      fps: 60,
      minDurationSec: 20,
      maxDurationSec: 30.5,
      requireFaststart: true,
    });

    const volA = await analyzeVolume(mp4A);
    assert.ok(volA.maxVolumeDb > -20, `Sample A audio too quiet: maxVolumeDb=${volA.maxVolumeDb}`);

    const loudA = await analyzeLoudness(mp4A);
    assert.ok(
      loudA.integratedLufs >= -16.0 && loudA.integratedLufs <= -12.0,
      `Sample A loudness out of -14 ± 2 LUFS target: ${loudA.integratedLufs} LUFS`
    );
    assert.ok(
      loudA.truePeakDb <= -0.5,
      `Sample A true peak exceeds -0.5 dBTP ceiling: ${loudA.truePeakDb} dB`
    );

    await assertValidThumbnailPng(path.join(sampleADir, 'thumbnail.png'));
    const metaA = JSON.parse(await fs.readFile(path.join(sampleADir, 'metadata.json'), 'utf8'));
    validateMetadataJson(metaA, {
      format: '9:16',
      width: 1080,
      height: 1920,
      fps: 60,
    });
    assertOriginalIpMetadata(metaA, 'flagship_shorts_9x16');

    const frameAStart = await extractVideoFrameRgba(mp4A, 1.0, 1080, 1920);
    const frameAMid = await extractVideoFrameRgba(mp4A, 10.0, 1080, 1920);
    assert.ok(computeRgbaStats(frameAMid).nonBlackRatio > 0.3, 'Sample A mid frame must not be blank');
    assert.ok(
      compareRgbaBuffers(frameAStart, frameAMid).diffRatio > 0.02,
      'Sample A video frames must animate over time'
    );

    // --- Sample B: Long-Form 16:9 (30s, 1920x1080 @ 60fps + YouTube chapters) ---
    const mp4B = path.join(sampleBDir, 'video.mp4');
    await assertValidVideoMp4(mp4B, {
      width: 1920,
      height: 1080,
      fps: 60,
      minDurationSec: 28,
      maxDurationSec: 32,
      requireFaststart: true,
    });

    const volB = await analyzeVolume(mp4B);
    assert.ok(volB.maxVolumeDb > -20, `Sample B audio too quiet: maxVolumeDb=${volB.maxVolumeDb}`);

    const loudB = await analyzeLoudness(mp4B);
    assert.ok(
      loudB.integratedLufs >= -16.0 && loudB.integratedLufs <= -12.0,
      `Sample B loudness out of -14 ± 2 LUFS target: ${loudB.integratedLufs} LUFS`
    );
    assert.ok(
      loudB.truePeakDb <= -0.5,
      `Sample B true peak exceeds -0.5 dBTP ceiling: ${loudB.truePeakDb} dB`
    );

    await assertValidThumbnailPng(path.join(sampleBDir, 'thumbnail.png'));
    const metaB = JSON.parse(await fs.readFile(path.join(sampleBDir, 'metadata.json'), 'utf8'));
    validateMetadataJson(metaB, {
      format: '16:9',
      width: 1920,
      height: 1080,
      fps: 60,
      minChapters: 3,
    });
    assertOriginalIpMetadata(metaB, 'flagship_long_16x9');

    const chaptersB = await fs.readFile(path.join(sampleBDir, 'chapters.txt'), 'utf8');
    assertValidChaptersTxt(chaptersB, { minEntries: 3, minSpacingSec: 10, maxDurationSec: 31 });

    const frameBStart = await extractVideoFrameRgba(mp4B, 1.0, 1920, 1080);
    const frameBMid = await extractVideoFrameRgba(mp4B, 16.0, 1920, 1080);
    assert.ok(computeRgbaStats(frameBMid).nonBlackRatio > 0.3, 'Sample B mid frame must not be blank');
    assert.ok(
      compareRgbaBuffers(frameBStart, frameBMid).diffRatio > 0.02,
      'Sample B video frames must animate over time'
    );

    // --- Phase 0, Phase 3 & Vietnamese User Deliverables Audit ---
    const auditMd = await fs.readFile(path.join(PROJECT_ROOT, 'docs', 'COMPETITOR_TECH_AUDIT.md'), 'utf8');
    assert.ok(auditMd.length > 5000, 'COMPETITOR_TECH_AUDIT.md must be substantive (>5 KB)');

    const qaMd = await fs.readFile(path.join(PROJECT_ROOT, 'docs', 'PHASE3_QA_REPORT.md'), 'utf8');
    assert.ok(qaMd.length > 1000, 'PHASE3_QA_REPORT.md must be substantive (>1 KB)');
    assert.match(qaMd, /flagship_shorts_9x16/i);
    assert.match(qaMd, /flagship_long_16x9/i);

    const readmeMd = await fs.readFile(path.join(PROJECT_ROOT, 'README.md'), 'utf8');
    assert.ok(readmeMd.length > 1000, 'README.md must be substantive');
    assert.match(readmeMd, /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i, 'README.md must be in Vietnamese');

    const guideMd = await fs.readFile(path.join(PROJECT_ROOT, 'docs', 'USER_GUIDE.md'), 'utf8');
    assert.ok(guideMd.length > 1500, 'docs/USER_GUIDE.md must be substantive');
    assert.match(guideMd, /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i, 'docs/USER_GUIDE.md must be in Vietnamese');
  }
);
