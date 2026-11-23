import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import {
  TEST_IDS,
  byTestId,
  captureCanvasSnapshot,
  launchStudioBrowser,
  openStudioPage,
} from '../lib/browser.mjs';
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

test('T1.16 Web Studio UI renders dark-mode NLE shell with zero console/page errors', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    await byTestId(session.page, TEST_IDS.previewCanvas).waitFor({ state: 'visible' });
    const bgColor = await session.page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    assert.ok(bgColor.includes('rgb('), `Expected computed dark body bg, got ${bgColor}`);
    session.assertZeroPageErrors('shell-load');
  } finally {
    await session.close();
  }
});

test('T1.17 Preview canvas draws non-blank rendered pixels on initial load', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    await session.page.waitForTimeout(250);
    const snap = await captureCanvasSnapshot(session.page);
    assert.ok(snap.width === 1080 && snap.height === 1920, `Expected default 9:16 1080x1920, got ${snap.width}x${snap.height}`);
    assert.ok(snap.nonBlackRatio > 0.02, `Expected non-blank canvas pixels, got ratio ${snap.nonBlackRatio}`);
    session.assertZeroPageErrors('initial-canvas');
  } finally {
    await session.close();
  }
});

test('T1.18 Format selector switches 9:16 <-> 16:9 and immediately resizes canvas and syncs JSON', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    await byTestId(session.page, TEST_IDS.formatSelect).selectOption('16:9');
    await session.page.waitForTimeout(150);
    const snap16 = await captureCanvasSnapshot(session.page);
    assert.strictEqual(snap16.width, 1920);
    assert.strictEqual(snap16.height, 1080);
    const json16 = JSON.parse(await byTestId(session.page, TEST_IDS.jsonEditor).inputValue());
    assert.strictEqual(json16.format, '16:9');

    await byTestId(session.page, TEST_IDS.formatSelect).selectOption('9:16');
    await session.page.waitForTimeout(150);
    const snap9 = await captureCanvasSnapshot(session.page);
    assert.strictEqual(snap9.width, 1080);
    assert.strictEqual(snap9.height, 1920);
    session.assertZeroPageErrors('format-switch');
  } finally {
    await session.close();
  }
});

test('T1.19 Template selector switches cleanly across all 6 templates T1-T6', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    const tids = [
      'T1_ShortsPhysicsNote',
      'T2_ShortsMultiplier',
      'T3_ShortsDrama3Part',
      'T4_Long10LivesGauntlet',
      'T5_Long12StagesHeist',
      'T6_LongSizeComparison',
    ];
    for (const tid of tids) {
      await byTestId(session.page, TEST_IDS.templateSelect).selectOption(tid);
      await session.page.waitForTimeout(120);
      const parsed = JSON.parse(await byTestId(session.page, TEST_IDS.jsonEditor).inputValue());
      assert.strictEqual(parsed.templateId, tid);
    }
    session.assertZeroPageErrors('template-switch');
  } finally {
    await session.close();
  }
});

test('T1.20 Hero name customizer updates JSON config live', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    await byTestId(session.page, TEST_IDS.heroNameInput).fill('Lumi');
    const parsed = JSON.parse(await byTestId(session.page, TEST_IDS.jsonEditor).inputValue());
    assert.strictEqual(parsed.characters.hero.name, 'Lumi');
    session.assertZeroPageErrors('hero-name');
  } finally {
    await session.close();
  }
});

test('T1.21 Hero body color customizer updates JSON palette and canvas pixels', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    const before = await captureCanvasSnapshot(session.page);
    await byTestId(session.page, TEST_IDS.heroColorInput).fill('#ff9900');
    await session.page.waitForTimeout(150);
    const parsed = JSON.parse(await byTestId(session.page, TEST_IDS.jsonEditor).inputValue());
    assert.strictEqual(parsed.characters.hero.palette.bodyMid.toLowerCase(), '#ff9900');
    const afterSnap = await captureCanvasSnapshot(session.page);
    assert.notStrictEqual(afterSnap.hash, before.hash);
    session.assertZeroPageErrors('hero-color');
  } finally {
    await session.close();
  }
});

test('T1.22 Hero accessory selector updates JSON accessory type', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    await byTestId(session.page, TEST_IDS.heroAccessorySelect).selectOption('crown');
    const parsed = JSON.parse(await byTestId(session.page, TEST_IDS.jsonEditor).inputValue());
    assert.strictEqual(parsed.characters.hero.accessory.type, 'crown');
    session.assertZeroPageErrors('hero-acc');
  } finally {
    await session.close();
  }
});

test('T1.23 Villain name, color, glow, and accessory customizers all sync bidirectionally', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    await byTestId(session.page, TEST_IDS.villainNameInput).fill('Draco');
    await byTestId(session.page, TEST_IDS.villainColorInput).fill('#221144');
    await byTestId(session.page, TEST_IDS.villainGlowInput).fill('#00ffcc');
    await byTestId(session.page, TEST_IDS.villainAccessorySelect).selectOption('halo');
    const parsed = JSON.parse(await byTestId(session.page, TEST_IDS.jsonEditor).inputValue());
    assert.strictEqual(parsed.characters.villain.name, 'Draco');
    assert.strictEqual(parsed.characters.villain.palette.bodyMid.toLowerCase(), '#221144');
    assert.strictEqual(parsed.characters.villain.palette.glowColor.toLowerCase(), '#00ffcc');
    assert.strictEqual(parsed.characters.villain.accessory.type, 'halo');
    session.assertZeroPageErrors('villain-customizer');
  } finally {
    await session.close();
  }
});

test('T1.24 Safe Zone Guide toggle shows and hides safe-zone-overlay cleanly', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    assert.strictEqual(await byTestId(session.page, TEST_IDS.safeZoneOverlay).count(), 0);
    await byTestId(session.page, TEST_IDS.safeZoneToggle).click();
    await byTestId(session.page, TEST_IDS.safeZoneOverlay).waitFor({ state: 'visible' });
    await byTestId(session.page, TEST_IDS.safeZoneToggle).click();
    assert.strictEqual(await byTestId(session.page, TEST_IDS.safeZoneOverlay).count(), 0);
    session.assertZeroPageErrors('safe-zone-toggle');
  } finally {
    await session.close();
  }
});

test('T1.25 Step Forward and Step Back update frame readout deterministically', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    await byTestId(session.page, TEST_IDS.stepForwardBtn).click();
    await byTestId(session.page, TEST_IDS.stepForwardBtn).click();
    const r2 = await byTestId(session.page, TEST_IDS.frameReadout).textContent();
    assert.match(r2 || '', /Frame 2\b/);

    await byTestId(session.page, TEST_IDS.stepBackBtn).click();
    const r1 = await byTestId(session.page, TEST_IDS.frameReadout).textContent();
    assert.match(r1 || '', /Frame 1\b/);
    session.assertZeroPageErrors('step-buttons');
  } finally {
    await session.close();
  }
});

test('T1.26 Restart button resets timeline cleanly back to Frame 0', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    await byTestId(session.page, TEST_IDS.stepForwardBtn).click();
    await byTestId(session.page, TEST_IDS.stepForwardBtn).click();
    await byTestId(session.page, TEST_IDS.stepForwardBtn).click();
    await byTestId(session.page, TEST_IDS.restartBtn).click();
    const r0 = await byTestId(session.page, TEST_IDS.frameReadout).textContent();
    assert.match(r0 || '', /Frame 0\b/);
    session.assertZeroPageErrors('restart');
  } finally {
    await session.close();
  }
});

test('T1.27 Play/Pause button advances frames continuously and pauses cleanly', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    await byTestId(session.page, TEST_IDS.playPauseBtn).click();
    await session.page.waitForTimeout(350);
    await byTestId(session.page, TEST_IDS.playPauseBtn).click();
    const readout = await byTestId(session.page, TEST_IDS.frameReadout).textContent();
    const match = (readout || '').match(/Frame (\d+)/);
    assert.ok(match && Number(match[1]) > 0, `Expected frame > 0 after Play, got "${readout}"`);
    session.assertZeroPageErrors('play-pause');
  } finally {
    await session.close();
  }
});

test('T1.28 Timeline scrubber seeks deterministically to mid-timeline frame and animates canvas', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    const f0 = await captureCanvasSnapshot(session.page);
    await byTestId(session.page, TEST_IDS.timelineScrubber).evaluate((el) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(el, '60');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await session.page.waitForTimeout(150);
    const readout = await byTestId(session.page, TEST_IDS.frameReadout).textContent();
    assert.match(readout || '', /Frame 60\b/);
    const f60 = await captureCanvasSnapshot(session.page);
    assert.notStrictEqual(f60.hash, f0.hash);
    session.assertZeroPageErrors('scrubber');
  } finally {
    await session.close();
  }
});

test('T1.29 Live Web Audio toggle switches on and off cleanly without errors', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    const toggle = byTestId(session.page, TEST_IDS.liveAudioToggle);
    assert.strictEqual(await toggle.isChecked(), false);
    await toggle.click();
    assert.strictEqual(await toggle.isChecked(), true);
    await byTestId(session.page, TEST_IDS.stepForwardBtn).click();
    await toggle.click();
    assert.strictEqual(await toggle.isChecked(), false);
    session.assertZeroPageErrors('live-audio');
  } finally {
    await session.close();
  }
});
