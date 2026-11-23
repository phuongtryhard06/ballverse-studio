import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fsSync from 'node:fs';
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
import { cleanupTempDir, createTempDir, runRenderCli } from '../lib/cli.mjs';
import {
  assertOriginalIpMetadata,
  cloneFixture,
  writeTempFixture,
} from '../lib/fixtures.mjs';
import {
  analyzeVolume,
  assertValidThumbnailPng,
  assertValidVideoMp4,
  compareRgbaBuffers,
  computeRgbaStats,
  decodePngToRgba,
  extractVideoFrameRgba,
  validateMetadataJson,
} from '../lib/media.mjs';
import { acquireStudioServer, apiRequest } from '../lib/server.mjs';

const TEMPLATE_FIXTURES = [
  { fixture: 't1-physics-9x16.json', templateId: 'T1_ShortsPhysicsNote' },
  { fixture: 't2-multiplier-9x16.json', templateId: 'T2_ShortsMultiplier' },
  { fixture: 't3-drama-part1-9x16.json', templateId: 'T3_ShortsDrama3Part' },
  { fixture: 't4-gauntlet-16x9.json', templateId: 'T4_Long10LivesGauntlet' },
  { fixture: 't5-heist-16x9.json', templateId: 'T5_Long12StagesHeist' },
  { fixture: 't6-size-16x9.json', templateId: 'T6_LongSizeComparison' },
];

let server;
let browser;

function uniqueSlug(prefix) {
  return `${prefix}_${crypto.randomBytes(4).toString('hex')}`;
}

function computeRegionNonBlackRatio(rgba, x0, y0, x1, y1) {
  const { width, height, data } = rgba;
  const startX = Math.max(0, Math.min(width - 1, Math.floor(x0)));
  const endX = Math.max(startX + 1, Math.min(width, Math.floor(x1)));
  const startY = Math.max(0, Math.min(height - 1, Math.floor(y0)));
  const endY = Math.max(startY + 1, Math.min(height, Math.floor(y1)));

  let sampled = 0;
  let nonBlack = 0;
  const stepX = Math.max(1, Math.floor((endX - startX) / 120));
  const stepY = Math.max(1, Math.floor((endY - startY) / 120));

  for (let y = startY; y < endY; y += stepY) {
    const rowOffset = y * width * 4;
    for (let x = startX; x < endX; x += stepX) {
      const idx = rowOffset + x * 4;
      if (data[idx] > 12 || data[idx + 1] > 12 || data[idx + 2] > 12) {
        nonBlack++;
      }
      sampled++;
    }
  }
  return sampled > 0 ? nonBlack / sampled : 0;
}

async function readEditorText(locator) {
  const tagName = await locator.evaluate((el) => el.tagName.toLowerCase());
  if (tagName === 'textarea' || tagName === 'input') {
    return locator.inputValue();
  }
  return (await locator.textContent()) ?? '';
}

async function setEditorText(locator, text) {
  const tagName = await locator.evaluate((el) => el.tagName.toLowerCase());
  if (tagName === 'textarea' || tagName === 'input') {
    await locator.fill(text);
  } else {
    await locator.evaluate((el, val) => {
      el.textContent = val;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, text);
  }
}

async function setColorControl(locator, hex) {
  const normalized = hex.toLowerCase();
  await locator.fill(normalized);
  await locator.evaluate((el, val) => {
    if (el.value.toLowerCase() !== val) {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      if (setter) setter.call(el, val);
      else el.value = val;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, normalized);
}

async function scrubToFraction(page, fraction) {
  const scrubber = byTestId(page, TEST_IDS.timelineScrubber);
  await scrubber.waitFor({ state: 'visible', timeout: 15_000 });
  await scrubber.evaluate((el, frac) => {
    const min = Number(el.min || 0);
    const max = Number(el.max || 100);
    const step = Number(el.step || 1);
    const raw = min + (max - min) * frac;
    const snapped = Number.isFinite(step) && step > 0 ? Math.round(raw / step) * step : Math.round(raw);
    const clamped = Math.max(min, Math.min(max, snapped));
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    if (setter) setter.call(el, String(clamped));
    else el.value = String(clamped);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, fraction);
}

async function runCrossFormatCliCheck({
  fixtureName,
  templateId,
  format,
  width,
  height,
  durationSec = 2.5,
  slugPrefix,
}) {
  const tmpDir = await createTempDir(`e2e-t3-${slugPrefix}-`);
  try {
    const slug = uniqueSlug(slugPrefix);
    const cfg = cloneFixture(fixtureName, {
      id: slug,
      slug,
      format,
      durationSec,
    });
    const cfgPath = await writeTempFixture(tmpDir, `${slug}.json`, cfg);
    const outRoot = path.join(tmpDir, 'out');

    const res = await runRenderCli(['--config', cfgPath, '--out', outRoot], { timeoutMs: 120_000 });
    assert.strictEqual(
      res.code,
      0,
      `CLI cross-format render failed for ${templateId} (${format}):\nstdout: ${res.stdout}\nstderr: ${res.stderr}`
    );

    const epDir = path.join(outRoot, slug);
    const mp4Path = path.join(epDir, 'video.mp4');
    const thumbPath = path.join(epDir, 'thumbnail.png');
    const metaPath = path.join(epDir, 'metadata.json');

    assert.strictEqual(fsSync.existsSync(mp4Path), true, `Missing video.mp4 in ${epDir}`);
    assert.strictEqual(fsSync.existsSync(thumbPath), true, `Missing thumbnail.png in ${epDir}`);
    assert.strictEqual(fsSync.existsSync(metaPath), true, `Missing metadata.json in ${epDir}`);

    const mp4Check = await assertValidVideoMp4(mp4Path, {
      width,
      height,
      fps: 60,
      minDurationSec: durationSec - 0.25,
      maxDurationSec: durationSec + 0.25,
      allowedSampleRates: [48000],
    });

    const vol = mp4Check.volume ?? (await analyzeVolume(mp4Path));
    assert.ok(
      vol.maxVolumeDb > -25,
      `Expected audible cross-format audio (maxVolumeDb > -25), got ${vol.maxVolumeDb} dB`
    );

    const earlyFrame = await extractVideoFrameRgba(mp4Path, 0.4, width, height);
    const midFrame = await extractVideoFrameRgba(mp4Path, 1.2, width, height);
    const lateFrame = await extractVideoFrameRgba(mp4Path, 2.0, width, height);

    const earlyStats = computeRgbaStats(earlyFrame);
    const lateStats = computeRgbaStats(lateFrame);
    assert.ok(
      earlyStats.uniqueColorSampleCount >= 8 && earlyStats.nonBlackRatio > 0.1,
      `Early frame in ${templateId} (${format}) looks blank: ${JSON.stringify(earlyStats)}`
    );
    assert.ok(
      lateStats.uniqueColorSampleCount >= 8 && lateStats.nonBlackRatio > 0.1,
      `Late frame in ${templateId} (${format}) looks blank: ${JSON.stringify(lateStats)}`
    );

    const animDiff = compareRgbaBuffers(earlyFrame, lateFrame);
    assert.ok(
      animDiff.diffRatio > 0.01,
      `Expected animated frames (diffRatio > 0.01) for ${templateId} (${format}), got ${animDiff.diffRatio}`
    );

    await assertValidThumbnailPng(thumbPath);
    const meta = JSON.parse(await fs.readFile(metaPath, 'utf8'));
    validateMetadataJson(meta, {
      templateId,
      format,
      width,
      height,
      fps: 60,
      durationSec,
    });
    assertOriginalIpMetadata(meta, `${templateId}-${format}`);

    return { earlyFrame, midFrame, lateFrame, meta, probe: mp4Check.probe };
  } finally {
    await cleanupTempDir(tmpDir);
  }
}

before(async () => {
  server = await acquireStudioServer({ startupTimeoutMs: 45_000 });
  browser = await launchStudioBrowser();
});

after(async () => {
  if (browser) {
    try {
      await browser.close();
    } catch {
      // ignore close errors
    }
  }
  if (server) {
    await server.stop();
  }
});

test(
  'T3.01 Format x Template validation matrix: all 6 templates (T1-T6) validate cleanly in 9:16',
  { timeout: 30_000 },
  async () => {
    for (const { fixture, templateId } of TEMPLATE_FIXTURES) {
      const cfg = cloneFixture(fixture, {
        id: uniqueSlug(`t3_01_${templateId.slice(0, 2).toLowerCase()}`),
        slug: uniqueSlug(`t3_01_${templateId.slice(0, 2).toLowerCase()}`),
        format: '9:16',
      });

      const res = await apiRequest(server.apiUrl, '/api/validate', {
        method: 'POST',
        body: { config: cfg },
      });

      assert.strictEqual(
        res.status,
        200,
        `POST /api/validate failed for ${templateId} in 9:16 (status ${res.status}): ${res.text}`
      );
      assert.strictEqual(res.json?.valid, true, `Expected valid=true for ${templateId} in 9:16`);
      assert.strictEqual(res.json?.summary?.templateId, templateId);
      assert.strictEqual(res.json?.summary?.format, '9:16');
      assert.strictEqual(res.json?.summary?.width, 1080);
      assert.strictEqual(res.json?.summary?.height, 1920);
      assert.strictEqual(res.json?.summary?.fps, 60);
    }
  }
);

test(
  'T3.02 Format x Template validation matrix: all 6 templates (T1-T6) validate cleanly in 16:9',
  { timeout: 30_000 },
  async () => {
    for (const { fixture, templateId } of TEMPLATE_FIXTURES) {
      const cfg = cloneFixture(fixture, {
        id: uniqueSlug(`t3_02_${templateId.slice(0, 2).toLowerCase()}`),
        slug: uniqueSlug(`t3_02_${templateId.slice(0, 2).toLowerCase()}`),
        format: '16:9',
      });

      const res = await apiRequest(server.apiUrl, '/api/validate', {
        method: 'POST',
        body: { config: cfg },
      });

      assert.strictEqual(
        res.status,
        200,
        `POST /api/validate failed for ${templateId} in 16:9 (status ${res.status}): ${res.text}`
      );
      assert.strictEqual(res.json?.valid, true, `Expected valid=true for ${templateId} in 16:9`);
      assert.strictEqual(res.json?.summary?.templateId, templateId);
      assert.strictEqual(res.json?.summary?.format, '16:9');
      assert.strictEqual(res.json?.summary?.width, 1920);
      assert.strictEqual(res.json?.summary?.height, 1080);
      assert.strictEqual(res.json?.summary?.fps, 60);
    }
  }
);

test(
  'T3.03 Cross-format render: T1_ShortsPhysicsNote rendered in 16:9 adapts arena & HUD cleanly',
  { timeout: 120_000 },
  async () => {
    const { midFrame } = await runCrossFormatCliCheck({
      fixtureName: 't1-physics-9x16.json',
      templateId: 'T1_ShortsPhysicsNote',
      format: '16:9',
      width: 1920,
      height: 1080,
      durationSec: 2.5,
      slugPrefix: 't3_03_t1_16x9',
    });

    const leftThirdNonBlack = computeRegionNonBlackRatio(midFrame, 0, 0, 640, 1080);
    const rightThirdNonBlack = computeRegionNonBlackRatio(midFrame, 1280, 0, 1920, 1080);
    assert.ok(
      leftThirdNonBlack > 0.15,
      `Expected painted left third without black pillarboxing (ratio > 0.15), got ${leftThirdNonBlack.toFixed(3)}`
    );
    assert.ok(
      rightThirdNonBlack > 0.15,
      `Expected painted right third without black pillarboxing (ratio > 0.15), got ${rightThirdNonBlack.toFixed(3)}`
    );
  }
);

test(
  'T3.04 Cross-format render: T2_ShortsMultiplier rendered in 16:9 produces valid animated 1920x1080 MP4',
  { timeout: 120_000 },
  async () => {
    await runCrossFormatCliCheck({
      fixtureName: 't2-multiplier-9x16.json',
      templateId: 'T2_ShortsMultiplier',
      format: '16:9',
      width: 1920,
      height: 1080,
      durationSec: 2.5,
      slugPrefix: 't3_04_t2_16x9',
    });
  }
);

test(
  'T3.05 Cross-format render: T3_ShortsDrama3Part rendered in 16:9 produces valid animated 1920x1080 MP4',
  { timeout: 120_000 },
  async () => {
    await runCrossFormatCliCheck({
      fixtureName: 't3-drama-part1-9x16.json',
      templateId: 'T3_ShortsDrama3Part',
      format: '16:9',
      width: 1920,
      height: 1080,
      durationSec: 2.5,
      slugPrefix: 't3_05_t3_16x9',
    });
  }
);

test(
  'T3.06 Cross-format render: T4_Long10LivesGauntlet rendered in 9:16 adapts 10-Lives HUD to 1080x1920',
  { timeout: 120_000 },
  async () => {
    const { midFrame } = await runCrossFormatCliCheck({
      fixtureName: 't4-gauntlet-16x9.json',
      templateId: 'T4_Long10LivesGauntlet',
      format: '9:16',
      width: 1080,
      height: 1920,
      durationSec: 2.5,
      slugPrefix: 't3_06_t4_9x16',
    });

    const topQuarterNonBlack = computeRegionNonBlackRatio(midFrame, 0, 0, 1080, 480);
    const bottomQuarterNonBlack = computeRegionNonBlackRatio(midFrame, 0, 1440, 1080, 1920);
    assert.ok(
      topQuarterNonBlack > 0.15,
      `Expected painted top quarter without vertical letterboxing (ratio > 0.15), got ${topQuarterNonBlack.toFixed(3)}`
    );
    assert.ok(
      bottomQuarterNonBlack > 0.15,
      `Expected painted bottom quarter without vertical letterboxing (ratio > 0.15), got ${bottomQuarterNonBlack.toFixed(3)}`
    );
  }
);

test(
  'T3.07 Cross-format render: T5_Long12StagesHeist rendered in 9:16 adapts Split-Screen to 1080x1920',
  { timeout: 120_000 },
  async () => {
    await runCrossFormatCliCheck({
      fixtureName: 't5-heist-16x9.json',
      templateId: 'T5_Long12StagesHeist',
      format: '9:16',
      width: 1080,
      height: 1920,
      durationSec: 2.5,
      slugPrefix: 't3_07_t5_9x16',
    });
  }
);

test(
  'T3.08 Cross-format render: T6_LongSizeComparison rendered in 9:16 adapts Logarithmic Zoom to 1080x1920',
  { timeout: 120_000 },
  async () => {
    await runCrossFormatCliCheck({
      fixtureName: 't6-size-16x9.json',
      templateId: 'T6_LongSizeComparison',
      format: '9:16',
      width: 1080,
      height: 1920,
      durationSec: 2.5,
      slugPrefix: 't3_08_t6_9x16',
    });
  }
);

test(
  'T3.09 Character Customizer x Web Canvas x MP4 keyframes: palette edits change pixels in BOTH preview & exported MP4',
  { timeout: 150_000 },
  async () => {
    const tmpDir = await createTempDir('e2e-t3-09-');
    const studio = await openStudioPage(browser, server.uiUrl);
    try {
      const { page } = studio;
      const slugA = uniqueSlug('t3_09_theme_a');
      const slugB = uniqueSlug('t3_09_theme_b');

      const themeA = cloneFixture('t1-physics-9x16.json', {
        id: slugA,
        slug: slugA,
        seed: 777,
        durationSec: 2,
      });

      const editor = byTestId(page, TEST_IDS.jsonEditor);
      await editor.waitFor({ state: 'visible', timeout: 15_000 });
      await setEditorText(editor, JSON.stringify(themeA, null, 2));
      await byTestId(page, TEST_IDS.validateJsonBtn).click();
      await byTestId(page, TEST_IDS.previewCanvas).waitFor({ state: 'visible', timeout: 15_000 });

      // Seek to midpoint (t=1.0s) so both Hero and Villain are prominently rendered
      await scrubToFraction(page, 0.5);
      await page.waitForFunction(
        (canvasId) => {
          const c = document.querySelector(`[data-testid="${canvasId}"]`);
          return Boolean(c && c.width > 0 && c.height > 0);
        },
        TEST_IDS.previewCanvas,
        { timeout: 10_000 }
      );
      const snapA = await captureCanvasSnapshot(page);
      assert.ok(
        snapA.uniqueColorSampleCount >= 8 && snapA.nonBlackRatio > 0.1,
        `Baseline Canvas snapshot A appears blank: ${JSON.stringify(snapA)}`
      );

      // Mutate Hero & Villain palette + accessories via Character Customizer UI controls
      await setColorControl(byTestId(page, TEST_IDS.heroColorInput), '#ff22cc');
      await byTestId(page, TEST_IDS.heroAccessorySelect).selectOption('crown');
      await setColorControl(byTestId(page, TEST_IDS.villainColorInput), '#0a2a66');
      await setColorControl(byTestId(page, TEST_IDS.villainGlowInput), '#00ff88');
      await byTestId(page, TEST_IDS.villainAccessorySelect).selectOption('halo');

      // Wait until Canvas repaints with mutated pixel hash
      await page.waitForFunction(
        ({ canvasId, prevHash }) => {
          const el = document.querySelector(`[data-testid="${canvasId}"]`);
          if (!el) return false;
          const ctx = el.getContext('2d');
          if (!ctx) return false;
          const data = ctx.getImageData(0, 0, el.width, el.height).data;
          let h1 = 0x811c9dc5;
          let h2 = 0x9e3779b9;
          for (let i = 0; i < data.length; i++) {
            h1 ^= data[i];
            h1 = Math.imul(h1, 0x01000193);
            h2 ^= data[i];
            h2 = Math.imul(h2, 0x85ebca6b);
          }
          const h = (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
          return h !== prevHash;
        },
        { canvasId: TEST_IDS.previewCanvas, prevHash: snapA.hash },
        { timeout: 10_000 }
      );

      const snapB = await captureCanvasSnapshot(page);
      assert.notStrictEqual(
        snapA.hash,
        snapB.hash,
        'Expected Web Canvas pixels to change after Character Customizer palette/accessory edits'
      );
      assert.ok(snapB.uniqueColorSampleCount >= 8 && snapB.nonBlackRatio > 0.1);

      const syncedConfig = JSON.parse(await readEditorText(editor));
      assert.strictEqual(syncedConfig.characters.hero.accessory.type, 'crown');
      assert.strictEqual(syncedConfig.characters.villain.accessory.type, 'halo');
      studio.assertZeroPageErrors('T3.09 Character Customizer Canvas sync');

      // Render Theme A and UI-synced Theme B via CLI with identical seed & duration
      const themeB = {
        ...syncedConfig,
        id: slugB,
        slug: slugB,
        seed: 777,
        durationSec: 2,
      };
      const cfgPathA = await writeTempFixture(tmpDir, `${slugA}.json`, themeA);
      const cfgPathB = await writeTempFixture(tmpDir, `${slugB}.json`, themeB);
      const outRoot = path.join(tmpDir, 'out');

      const resA = await runRenderCli(['--config', cfgPathA, '--out', outRoot], { timeoutMs: 90_000 });
      assert.strictEqual(resA.code, 0, `Theme A CLI render failed: ${resA.stderr}`);

      const resB = await runRenderCli(['--config', cfgPathB, '--out', outRoot], { timeoutMs: 90_000 });
      assert.strictEqual(resB.code, 0, `Theme B CLI render failed: ${resB.stderr}`);

      const mp4A = path.join(outRoot, slugA, 'video.mp4');
      const mp4B = path.join(outRoot, slugB, 'video.mp4');
      await assertValidVideoMp4(mp4A, { width: 1080, height: 1920, fps: 60 });
      await assertValidVideoMp4(mp4B, { width: 1080, height: 1920, fps: 60 });

      const frameA = await extractVideoFrameRgba(mp4A, 1.0, 1080, 1920);
      const frameB = await extractVideoFrameRgba(mp4B, 1.0, 1080, 1920);
      const mp4Diff = compareRgbaBuffers(frameA, frameB);
      assert.ok(
        mp4Diff.diffRatio > 0.01,
        `Expected exported MP4 keyframes at t=1.0s to differ after palette edits (diffRatio > 0.01), got ${mp4Diff.diffRatio}`
      );
    } finally {
      await studio.close();
      await cleanupTempDir(tmpDir);
    }
  }
);

test(
  'T3.10 Character Customizer x ThumbnailGen: changing Villain glow, Hero color & accessory changes 1280x720 PNG pixels',
  { timeout: 45_000 },
  async () => {
    const tmpDir = await createTempDir('e2e-t3-10-');
    try {
      const themeA = cloneFixture('t5-heist-16x9.json', {
        id: uniqueSlug('t3_10_a'),
        slug: uniqueSlug('t3_10_a'),
      });
      const themeB = cloneFixture('t5-heist-16x9.json', {
        id: uniqueSlug('t3_10_b'),
        slug: uniqueSlug('t3_10_b'),
        characters: {
          hero: {
            palette: {
              bodyInner: '#FFF4B8',
              bodyMid: '#FFD166',
              bodyOuter: '#E07A00',
            },
            accessory: {
              type: 'crown',
              primaryColor: '#FF2A7A',
            },
          },
          villain: {
            palette: {
              bodyInner: '#103B52',
              bodyMid: '#071E2E',
              bodyOuter: '#020B12',
              glowColor: '#00FFFF',
              glowBlurRatio: 0.65,
              glowRimStrokeColor: '#00F5D4',
            },
            accessory: {
              type: 'halo',
              primaryColor: '#00FFFF',
            },
          },
        },
      });

      const respA = await apiRequest(server.apiUrl, '/api/thumbnail', {
        method: 'POST',
        body: { config: themeA },
      });
      assert.strictEqual(respA.status, 200, `POST /api/thumbnail Theme A failed: ${respA.text}`);

      const respB = await apiRequest(server.apiUrl, '/api/thumbnail', {
        method: 'POST',
        body: { config: themeB },
      });
      assert.strictEqual(respB.status, 200, `POST /api/thumbnail Theme B failed: ${respB.text}`);

      const pngPathA = path.join(tmpDir, 'thumb-a.png');
      const pngPathB = path.join(tmpDir, 'thumb-b.png');
      await fs.writeFile(pngPathA, respA.buffer);
      await fs.writeFile(pngPathB, respB.buffer);

      await assertValidThumbnailPng(pngPathA);
      await assertValidThumbnailPng(pngPathB);

      const rgbaA = await decodePngToRgba(pngPathA);
      const rgbaB = await decodePngToRgba(pngPathB);
      const diff = compareRgbaBuffers(rgbaA, rgbaB);
      assert.ok(
        diff.diffRatio > 0.02,
        `Expected ThumbnailGen PNG pixels to change significantly (diffRatio > 0.02), got ${diff.diffRatio}`
      );
    } finally {
      await cleanupTempDir(tmpDir);
    }
  }
);

test(
  'T3.11 Character Customizer x Metadata & AI Prompt: custom brand Hero/Villain names propagate consistently',
  { timeout: 90_000 },
  async () => {
    const tmpDir = await createTempDir('e2e-t3-11-');
    try {
      const slug = uniqueSlug('t3_11_kiko_zorn');
      const customCfg = cloneFixture('t1-physics-9x16.json', {
        id: slug,
        slug,
        durationSec: 2,
        title: "Kiko Outsmarts Zorn's Rotating Music Cage!",
        hookText: 'KIKO VS ZORN!',
        characters: {
          hero: { id: 'kiko', name: 'Kiko' },
          villain: { id: 'zorn', name: 'Zorn' },
        },
      });
      delete customCfg.youtubeMeta;

      const cfgPath = await writeTempFixture(tmpDir, `${slug}.json`, customCfg);
      const outRoot = path.join(tmpDir, 'out');
      const cliRes = await runRenderCli(['--config', cfgPath, '--out', outRoot], { timeoutMs: 90_000 });
      assert.strictEqual(cliRes.code, 0, `CLI render for Kiko/Zorn failed: ${cliRes.stderr}`);

      const metaPath = path.join(outRoot, slug, 'metadata.json');
      const meta = JSON.parse(await fs.readFile(metaPath, 'utf8'));
      validateMetadataJson(meta, {
        templateId: 'T1_ShortsPhysicsNote',
        format: '9:16',
        width: 1080,
        height: 1920,
        fps: 60,
        durationSec: 2,
      });
      assertOriginalIpMetadata(meta, 'T3.11 custom brand metadata');

      const metaCorpus = [
        meta.title,
        ...(meta.titleVariants || []),
        meta.description,
        meta.pinnedComment,
        ...(meta.hashtags || []),
      ].join(' ');
      assert.ok(
        metaCorpus.includes('Kiko'),
        `Expected metadata.json user-facing fields to reference custom Hero "Kiko": ${metaCorpus}`
      );
      assert.ok(
        metaCorpus.includes('Zorn'),
        `Expected metadata.json user-facing fields to reference custom Villain "Zorn": ${metaCorpus}`
      );

      const promptRes = await apiRequest(server.apiUrl, '/api/ai/prompt', {
        method: 'POST',
        body: {
          templateId: 'T1_ShortsPhysicsNote',
          topic: 'Kiko vs Zorn Neon Octagon Challenge',
          format: '9:16',
          durationSec: 25,
          characters: customCfg.characters,
        },
      });
      assert.strictEqual(promptRes.status, 200, `POST /api/ai/prompt failed: ${promptRes.text}`);
      assert.strictEqual(promptRes.json?.templateId, 'T1_ShortsPhysicsNote');
      const promptText = promptRes.json?.prompt || '';
      assert.ok(promptText.length >= 200, `Expected substantial AI prompt (>=200 chars), got ${promptText.length}`);
      assert.ok(promptText.includes('Kiko'), 'Expected AI prompt to embed custom Hero name "Kiko"');
      assert.ok(promptText.includes('Zorn'), 'Expected AI prompt to embed custom Villain name "Zorn"');
    } finally {
      await cleanupTempDir(tmpDir);
    }
  }
);
