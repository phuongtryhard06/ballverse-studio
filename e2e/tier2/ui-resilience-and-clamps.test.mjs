import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import {
  TEST_IDS,
  byTestId,
  captureCanvasSnapshot,
  launchStudioBrowser,
  openStudioPage,
} from '../lib/browser.mjs';
import { cloneFixture } from '../lib/fixtures.mjs';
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

test('T2.22 Broken JSON in editor freezes last valid Canvas and disables Render MP4 button', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    await session.page.evaluate(() => document.fonts.ready);
    await session.page.waitForTimeout(150);
    const validSnap = await captureCanvasSnapshot(session.page);
    await byTestId(session.page, TEST_IDS.jsonEditor).fill('{ broken json !!!');
    await session.page.waitForTimeout(150);

    const disabled = await byTestId(session.page, TEST_IDS.renderMp4Btn).isDisabled();
    assert.strictEqual(disabled, true, 'Expected render button disabled while JSON is broken');
    const status = await byTestId(session.page, TEST_IDS.validationStatus).textContent();
    assert.match(status || '', /Malformed|Invalid/i);
    const frozenSnap = await captureCanvasSnapshot(session.page);
    assert.strictEqual(frozenSnap.hash, validSnap.hash, 'Canvas should remain frozen on last valid frame');
    session.assertZeroPageErrors('broken-json-freeze');
  } finally {
    await session.close();
  }
});

test('T2.23 Fixing broken JSON back to valid config immediately re-enables Render MP4 button', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    const editor = byTestId(session.page, TEST_IDS.jsonEditor);
    const original = await editor.inputValue();
    await editor.fill('not valid json');
    assert.strictEqual(await byTestId(session.page, TEST_IDS.renderMp4Btn).isDisabled(), true);
    await editor.fill(original);
    assert.strictEqual(await byTestId(session.page, TEST_IDS.renderMp4Btn).isDisabled(), false);
    session.assertZeroPageErrors('recover-valid-json');
  } finally {
    await session.close();
  }
});

test('T2.24 Malformed AI Paste import rejects gracefully and preserves current valid EpisodeConfig', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    const beforeJson = await byTestId(session.page, TEST_IDS.jsonEditor).inputValue();
    await byTestId(session.page, TEST_IDS.aiPasteInput).fill('Here is garbage text with no valid config');
    await byTestId(session.page, TEST_IDS.aiImportBtn).click();
    await session.page.waitForTimeout(150);
    const afterJson = await byTestId(session.page, TEST_IDS.jsonEditor).inputValue();
    assert.strictEqual(afterJson, beforeJson, 'Current valid script must be preserved on invalid AI paste');
    session.assertZeroPageErrors('garbage-ai-paste');
  } finally {
    await session.close();
  }
});

test('T2.25 Step -1 at Frame 0 clamps cleanly at Frame 0 without negative frame index', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    await byTestId(session.page, TEST_IDS.restartBtn).click();
    await byTestId(session.page, TEST_IDS.stepBackBtn).click();
    await byTestId(session.page, TEST_IDS.stepBackBtn).click();
    const readout = await byTestId(session.page, TEST_IDS.frameReadout).textContent();
    assert.match(readout || '', /Frame 0\b/);
    session.assertZeroPageErrors('step-back-clamp');
  } finally {
    await session.close();
  }
});

test('T2.26 Step +1 at last frame clamps cleanly at totalFrames - 1', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    const cfg = cloneFixture('t1-physics-9x16.json', { durationSec: 1.0 });
    await byTestId(session.page, TEST_IDS.jsonEditor).fill(JSON.stringify(cfg, null, 2));
    await session.page.waitForTimeout(120);

    await byTestId(session.page, TEST_IDS.timelineScrubber).evaluate((el) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(el, el.max);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await byTestId(session.page, TEST_IDS.stepForwardBtn).click();
    await byTestId(session.page, TEST_IDS.stepForwardBtn).click();
    const readout = await byTestId(session.page, TEST_IDS.frameReadout).textContent();
    assert.match(readout || '', /Frame 59 \/ 59/);
    session.assertZeroPageErrors('step-fwd-clamp');
  } finally {
    await session.close();
  }
});

test('T2.27 Backward timeline seek reproduces byte-identical Canvas pixels (deterministic seeking)', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    const setFrame = async (f) => {
      await byTestId(session.page, TEST_IDS.timelineScrubber).evaluate((el, val) => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(el, String(val));
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }, f);
      await session.page.waitForTimeout(120);
    };

    await setFrame(45);
    const snapA = await captureCanvasSnapshot(session.page);
    await setFrame(120);
    await setFrame(45);
    const snapB = await captureCanvasSnapshot(session.page);
    assert.strictEqual(snapB.hash, snapA.hash, 'Backward seek must reproduce identical deterministic frame');
    session.assertZeroPageErrors('backward-seek-determinism');
  } finally {
    await session.close();
  }
});

test('T2.28 60-character Hook text auto-fits on Canvas without error or overflow crash', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    const cfg = cloneFixture('t1-physics-9x16.json', {
      hookText: 'THIS IS AN ULTRA LONG SIXTY CHARACTER VIRAL HOOK TEST STRING!',
    });
    await byTestId(session.page, TEST_IDS.jsonEditor).fill(JSON.stringify(cfg, null, 2));
    await session.page.waitForTimeout(150);
    const snap = await captureCanvasSnapshot(session.page);
    assert.ok(snap.nonBlackRatio > 0.02);
    session.assertZeroPageErrors('long-hook-autofit');
  } finally {
    await session.close();
  }
});

test('T2.29 8-word long Thumbnail headline still produces valid 1280x720 preview PNG cleanly', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    const cfg = cloneFixture('t5-heist-16x9.json', {
      thumbnail: { headline: 'CAN PIP BREAK THROUGH ALL TWELVE IMPOSSIBLE LEVELS' },
    });
    await byTestId(session.page, TEST_IDS.jsonEditor).fill(JSON.stringify(cfg, null, 2));
    await byTestId(session.page, TEST_IDS.generateThumbnailBtn).click();
    const img = byTestId(session.page, TEST_IDS.thumbnailPreviewImg);
    await img.waitFor({ state: 'visible', timeout: 15_000 });
    const dims = await img.evaluate((el) => ({ w: el.naturalWidth, h: el.naturalHeight }));
    assert.strictEqual(dims.w, 1280);
    assert.strictEqual(dims.h, 720);
    session.assertZeroPageErrors('long-thumb-headline');
  } finally {
    await session.close();
  }
});

test('T2.30 Semantic validation error (invalid hex color) is rejected cleanly by Validate JSON', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    const cfg = cloneFixture('t1-physics-9x16.json');
    cfg.characters.hero.palette.bodyMid = 'NOT_A_HEX';
    await byTestId(session.page, TEST_IDS.jsonEditor).fill(JSON.stringify(cfg, null, 2));
    await byTestId(session.page, TEST_IDS.validateJsonBtn).click();
    await session.page.waitForTimeout(150);
    const status = await byTestId(session.page, TEST_IDS.validationStatus).textContent();
    assert.match(status || '', /Invalid|Failed|HEX/i);
    assert.strictEqual(await byTestId(session.page, TEST_IDS.renderMp4Btn).isDisabled(), true);
    session.assertZeroPageErrors('invalid-hex-ui');
  } finally {
    await session.close();
  }
});
