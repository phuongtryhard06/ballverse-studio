import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { after, before, test } from 'node:test';

import {
  TEST_IDS,
  byTestId,
  captureCanvasSnapshot,
  launchStudioBrowser,
  openStudioPage,
} from '../lib/browser.mjs';
import { PROJECT_ROOT } from '../lib/cli.mjs';
import { assertOriginalIpMetadata } from '../lib/fixtures.mjs';
import {
  analyzeLoudness,
  analyzeVolume,
  assertValidThumbnailPng,
  assertValidVideoMp4,
  validateMetadataJson,
} from '../lib/media.mjs';
import { acquireStudioServer } from '../lib/server.mjs';

let server;
let browser;

before(async () => {
  server = await acquireStudioServer({ startupTimeoutMs: 45_000 });
  browser = await launchStudioBrowser();
});

after(async () => {
  if (browser) await browser.close();
  if (server) await server.stop();
});

test('T4.01 Workflow 1: Interactive Shorts 9:16 Creator Journey (Customize -> SafeZone -> Scrub -> Thumbnail -> SSE MP4 -> Forensic QA)', { timeout: 120_000 }, async () => {
  const slug = `wf1_shorts_${crypto.randomBytes(4).toString('hex')}`;
  const session = await openStudioPage(browser, server.uiUrl);

  try {
    // 1. Choose 9:16 + T1_ShortsPhysicsNote
    await byTestId(session.page, TEST_IDS.formatSelect).selectOption('9:16');
    await byTestId(session.page, TEST_IDS.templateSelect).selectOption('T1_ShortsPhysicsNote');

    // 2. Customize brand Hero & Villain
    await byTestId(session.page, TEST_IDS.heroNameInput).fill('Kori');
    await byTestId(session.page, TEST_IDS.heroColorInput).fill('#38bdf8');
    await byTestId(session.page, TEST_IDS.heroAccessorySelect).selectOption('cap');
    await byTestId(session.page, TEST_IDS.villainNameInput).fill('Nox');
    await byTestId(session.page, TEST_IDS.villainGlowInput).fill('#ff5500');
    await byTestId(session.page, TEST_IDS.villainAccessorySelect).selectOption('mini_horns');

    // Compact duration to 3.0s for crisp workflow execution while running full pipeline
    const cfg = JSON.parse(await byTestId(session.page, TEST_IDS.jsonEditor).inputValue());
    cfg.id = slug;
    cfg.slug = slug;
    cfg.durationSec = 3.0;
    cfg.title = 'Kori Dodges Nox In The Rotating Cage!';
    await byTestId(session.page, TEST_IDS.jsonEditor).fill(JSON.stringify(cfg, null, 2));

    // 3. Toggle Safe Zone Guide ON & confirm visible
    await byTestId(session.page, TEST_IDS.safeZoneToggle).click();
    await byTestId(session.page, TEST_IDS.safeZoneOverlay).waitFor({ state: 'visible' });

    // 4. Scrub timeline & confirm animated frames
    const s0 = await captureCanvasSnapshot(session.page);
    await byTestId(session.page, TEST_IDS.timelineScrubber).evaluate((el) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(el, '90');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await session.page.waitForTimeout(150);
    const s90 = await captureCanvasSnapshot(session.page);
    assert.notStrictEqual(s90.hash, s0.hash);

    // 5. Generate 1280x720 Thumbnail Preview
    await byTestId(session.page, TEST_IDS.generateThumbnailBtn).click();
    await byTestId(session.page, TEST_IDS.thumbnailPreviewImg).waitFor({ state: 'visible', timeout: 15_000 });

    // 6. Trigger real backend SSE Render MP4
    await byTestId(session.page, TEST_IDS.renderMp4Btn).click();
    await session.page.waitForFunction(
      (id) => /Completed/i.test(document.querySelector(`[data-testid="${id}"]`)?.textContent || ''),
      TEST_IDS.renderStatusText,
      { timeout: 90_000 }
    );

    // 7. Full forensic inspection of output bundle
    const epDir = path.join(PROJECT_ROOT, 'output', slug);
    const mp4Path = path.join(epDir, 'video.mp4');
    const thumbPath = path.join(epDir, 'thumbnail.png');
    const metaPath = path.join(epDir, 'metadata.json');

    await assertValidVideoMp4(mp4Path, { width: 1080, height: 1920, fps: 60, minDurationSec: 2.75, maxDurationSec: 3.25 });
    const vol = await analyzeVolume(mp4Path);
    assert.ok(vol.maxVolumeDb > -20);
    const lufs = await analyzeLoudness(mp4Path);
    assert.ok(lufs.integratedLufs >= -18 && lufs.integratedLufs <= -10, `LUFS out of range: ${lufs.integratedLufs}`);
    await assertValidThumbnailPng(thumbPath);

    const meta = JSON.parse(await fs.readFile(metaPath, 'utf8'));
    validateMetadataJson(meta, { templateId: 'T1_ShortsPhysicsNote', format: '9:16', width: 1080, height: 1920, fps: 60 });
    assertOriginalIpMetadata(meta, 'workflow-1');
    assert.ok(meta.title.includes('Kori') && meta.title.includes('Nox'));
    session.assertZeroPageErrors('workflow-1');
  } finally {
    await session.close();
    await fs.rm(path.join(PROJECT_ROOT, 'output', slug), { recursive: true, force: true });
  }
});
