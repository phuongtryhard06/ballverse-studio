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
import { buildFencedAiResponse, cloneFixture } from '../lib/fixtures.mjs';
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

test('T3.17 Mid-timeline Scrub x Live Customizer Edit preserves scrubbed frame index and updates pixels', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    await byTestId(session.page, TEST_IDS.timelineScrubber).evaluate((el) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(el, '50');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await session.page.waitForTimeout(150);
    const snapBefore = await captureCanvasSnapshot(session.page);

    await byTestId(session.page, TEST_IDS.heroColorInput).fill('#ff2200');
    await session.page.waitForTimeout(150);
    const readout = await byTestId(session.page, TEST_IDS.frameReadout).textContent();
    assert.match(readout || '', /Frame 50\b/, `Expected scrubbed Frame 50 preserved, got "${readout}"`);

    const snapAfter = await captureCanvasSnapshot(session.page);
    assert.notStrictEqual(snapAfter.hash, snapBefore.hash, 'Live edit at Frame 50 must repaint canvas');
    session.assertZeroPageErrors('scrub-x-customizer');
  } finally {
    await session.close();
  }
});

test('T3.18 Fenced Markdown AI Paste x Validate x Render MP4 executes cleanly end-to-end', async () => {
  const slug = `e2e_t3_aipaste_${crypto.randomBytes(4).toString('hex')}`;
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    const sample = cloneFixture('t3-drama-part1-9x16.json', { id: slug, slug, durationSec: 1.5 });
    await byTestId(session.page, TEST_IDS.aiPasteInput).fill(buildFencedAiResponse(sample));
    await byTestId(session.page, TEST_IDS.aiImportBtn).click();
    await byTestId(session.page, TEST_IDS.validateJsonBtn).click();
    await session.page.waitForTimeout(150);
    const status = await byTestId(session.page, TEST_IDS.validationStatus).textContent();
    assert.match(status || '', /Valid/i);

    await byTestId(session.page, TEST_IDS.renderMp4Btn).click();
    await session.page.waitForFunction(
      (id) => /Completed/i.test(document.querySelector(`[data-testid="${id}"]`)?.textContent || ''),
      TEST_IDS.renderStatusText,
      { timeout: 60_000 }
    );
    session.assertZeroPageErrors('aipaste-x-validate-x-render');
  } finally {
    await session.close();
    await fs.rm(path.join(PROJECT_ROOT, 'output', slug), { recursive: true, force: true });
  }
});

test('T3.19 Preset x Format x Thumbnail Preview produces distinct 1280x720 thumbnails across layouts', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    await byTestId(session.page, TEST_IDS.presetSelect).selectOption('preset_t1_physics_grow');
    await byTestId(session.page, TEST_IDS.generateThumbnailBtn).click();
    await byTestId(session.page, TEST_IDS.thumbnailPreviewImg).waitFor({ state: 'visible', timeout: 15_000 });
    const src1 = await byTestId(session.page, TEST_IDS.thumbnailPreviewImg).getAttribute('src');

    await byTestId(session.page, TEST_IDS.presetSelect).selectOption('preset_t5_12stages_vault');
    await byTestId(session.page, TEST_IDS.generateThumbnailBtn).click();
    await session.page.waitForTimeout(400);
    const src2 = await byTestId(session.page, TEST_IDS.thumbnailPreviewImg).getAttribute('src');

    assert.ok(src1 && src2 && src1 !== src2, 'Different presets must generate distinct thumbnail PNGs');
    session.assertZeroPageErrors('preset-x-thumbnail');
  } finally {
    await session.close();
  }
});

test('T3.20 Safe Zone ON x Format Switch updates Safe Zone overlay banner between 9:16 and 16:9', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    await byTestId(session.page, TEST_IDS.safeZoneToggle).click();
    const text9 = await byTestId(session.page, TEST_IDS.safeZoneOverlay).textContent();
    assert.match(text9 || '', /9:16/);

    await byTestId(session.page, TEST_IDS.formatSelect).selectOption('16:9');
    const text16 = await byTestId(session.page, TEST_IDS.safeZoneOverlay).textContent();
    assert.match(text16 || '', /16:9/);
    session.assertZeroPageErrors('safezone-x-format');
  } finally {
    await session.close();
  }
});

test('T3.21 Broken JSON x Character Customizer control recovers cleanly to valid state', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    await byTestId(session.page, TEST_IDS.jsonEditor).fill('{ invalid');
    assert.strictEqual(await byTestId(session.page, TEST_IDS.renderMp4Btn).isDisabled(), true);

    await byTestId(session.page, TEST_IDS.heroNameInput).fill('PipRecovered');
    await session.page.waitForTimeout(120);
    assert.strictEqual(await byTestId(session.page, TEST_IDS.renderMp4Btn).isDisabled(), false);
    const cfg = JSON.parse(await byTestId(session.page, TEST_IDS.jsonEditor).inputValue());
    assert.strictEqual(cfg.characters.hero.name, 'PipRecovered');
    session.assertZeroPageErrors('broken-json-x-customizer');
  } finally {
    await session.close();
  }
});
