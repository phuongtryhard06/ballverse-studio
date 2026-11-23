import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';

import { cleanupTempDir, createTempDir, runRenderCli } from '../lib/cli.mjs';
import { assertOriginalIpMetadata, cloneFixture, writeTempFixture } from '../lib/fixtures.mjs';
import {
  assertValidThumbnailPng,
  assertValidVideoMp4,
  compareRgbaBuffers,
  extractVideoFrameRgba,
  validateMetadataJson,
} from '../lib/media.mjs';

test(
  'T4.04 Workflow 4: Multi-Episode Shorts 3-Part Drama Series (PART 1 / PART 2 / PART 3 FINAL) Batch Render & Distinct Frame QA',
  { timeout: 180_000 },
  async () => {
    const tmpDir = await createTempDir('e2e-wf4-drama-');
    try {
      const batchDir = path.join(tmpDir, 'series');
      const outRoot = path.join(tmpDir, 'out');
      await fs.mkdir(batchDir, { recursive: true });

      const suffix = crypto.randomBytes(3).toString('hex');
      const parts = [
        { file: '01_part1.json', fixture: 't3-drama-part1-9x16.json', slug: `wf4_drama_p1_${suffix}` },
        { file: '02_part2.json', fixture: 't3-drama-part2-9x16.json', slug: `wf4_drama_p2_${suffix}` },
        { file: '03_part3.json', fixture: 't3-drama-part3-9x16.json', slug: `wf4_drama_p3_${suffix}` },
      ];

      for (const p of parts) {
        const cfg = cloneFixture(p.fixture, { id: p.slug, slug: p.slug, durationSec: 2.0 });
        await writeTempFixture(batchDir, p.file, cfg);
      }

      const res = await runRenderCli(['--batch', batchDir, '--out', outRoot], { timeoutMs: 150_000 });
      assert.strictEqual(res.code, 0, `3-Part series batch render failed:\n${res.stdout}\n${res.stderr}`);
      assert.match(res.stdout, /3 succeeded, 0 failed/i);

      const midFrames = [];
      for (const p of parts) {
        const epDir = path.join(outRoot, p.slug);
        const mp4Path = path.join(epDir, 'video.mp4');
        const thumbPath = path.join(epDir, 'thumbnail.png');
        const metaPath = path.join(epDir, 'metadata.json');

        await assertValidVideoMp4(mp4Path, {
          width: 1080,
          height: 1920,
          fps: 60,
          minDurationSec: 1.7,
          maxDurationSec: 2.3,
        });
        await assertValidThumbnailPng(thumbPath);

        const meta = JSON.parse(await fs.readFile(metaPath, 'utf8'));
        validateMetadataJson(meta, {
          episodeId: p.slug,
          templateId: 'T3_ShortsDrama3Part',
          format: '9:16',
          width: 1080,
          height: 1920,
          fps: 60,
        });
        assertOriginalIpMetadata(meta, `wf4:${p.slug}`);

        const frame = await extractVideoFrameRgba(mp4Path, 1.0, 1080, 1920);
        midFrames.push({ slug: p.slug, frame });
      }

      // Verify all 3 parts produce distinct visual scenes (not duplicated copies)
      const diff12 = compareRgbaBuffers(midFrames[0].frame, midFrames[1].frame);
      const diff23 = compareRgbaBuffers(midFrames[1].frame, midFrames[2].frame);
      const diff13 = compareRgbaBuffers(midFrames[0].frame, midFrames[2].frame);

      assert.ok(
        diff12.diffRatio > 0.01,
        `Expected PART 1 and PART 2 to differ visually (diffRatio=${diff12.diffRatio})`
      );
      assert.ok(
        diff23.diffRatio > 0.01,
        `Expected PART 2 and PART 3 to differ visually (diffRatio=${diff23.diffRatio})`
      );
      assert.ok(
        diff13.diffRatio > 0.01,
        `Expected PART 1 and PART 3 to differ visually (diffRatio=${diff13.diffRatio})`
      );
    } finally {
      await cleanupTempDir(tmpDir);
    }
  }
);
