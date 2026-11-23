import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { after, before, test } from 'node:test';

import {
  TEST_IDS,
  byTestId,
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

test('T1.30 Preset selector lists built-in T1-T6 presets and loads chosen preset into JSON editor', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    const sel = byTestId(session.page, TEST_IDS.presetSelect);
    const optCount = await sel.locator('option').count();
    assert.ok(optCount >= 6, `Expected >=6 presets, got ${optCount}`);
    await sel.selectOption('preset_t4_10lives_gauntlet');
    const cfg = JSON.parse(await byTestId(session.page, TEST_IDS.jsonEditor).inputValue());
    assert.strictEqual(cfg.templateId, 'T4_Long10LivesGauntlet');
    session.assertZeroPageErrors('preset-select');
  } finally {
    await session.close();
  }
});

test('T1.31 Validate JSON button confirms valid EpisodeConfig v1.0 in validation-status', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    await byTestId(session.page, TEST_IDS.validateJsonBtn).click();
    await session.page.waitForTimeout(200);
    const status = await byTestId(session.page, TEST_IDS.validationStatus).textContent();
    assert.match(status || '', /Valid/i);
    session.assertZeroPageErrors('validate-json');
  } finally {
    await session.close();
  }
});

test('T1.32 Editing hookText inside JSON editor updates valid state without errors', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    const editor = byTestId(session.page, TEST_IDS.jsonEditor);
    const cfg = JSON.parse(await editor.inputValue());
    cfg.hookText = 'CUSTOM HOOK TEST!';
    await editor.fill(JSON.stringify(cfg, null, 2));
    await byTestId(session.page, TEST_IDS.validateJsonBtn).click();
    await session.page.waitForTimeout(150);
    const status = await byTestId(session.page, TEST_IDS.validationStatus).textContent();
    assert.match(status || '', /Valid/i);
    session.assertZeroPageErrors('edit-json');
  } finally {
    await session.close();
  }
});

test('T1.33 Generate Thumbnail Preview button renders live 1280x720 PNG image in right panel', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    await byTestId(session.page, TEST_IDS.generateThumbnailBtn).click();
    const img = byTestId(session.page, TEST_IDS.thumbnailPreviewImg);
    await img.waitFor({ state: 'visible', timeout: 15_000 });
    const src = await img.getAttribute('src');
    assert.ok(src && src.startsWith('data:image/png;base64,'));
    const dims = await img.evaluate((el) => ({ w: el.naturalWidth, h: el.naturalHeight }));
    assert.strictEqual(dims.w, 1280);
    assert.strictEqual(dims.h, 720);
    session.assertZeroPageErrors('thumbnail-preview');
  } finally {
    await session.close();
  }
});

test('T1.34 AI Prompt Builder generates schema-aware prompt including topic and templateId', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    await byTestId(session.page, TEST_IDS.aiTopicInput).fill('Pip escapes laser maze');
    await byTestId(session.page, TEST_IDS.aiBuildPromptBtn).click();
    await session.page.waitForTimeout(250);
    const out = await byTestId(session.page, TEST_IDS.aiPromptOutput).inputValue();
    assert.ok(out.includes('Pip escapes laser maze'));
    assert.ok(out.includes('schemaVersion'));
    session.assertZeroPageErrors('ai-prompt');
  } finally {
    await session.close();
  }
});

test('T1.35 AI Paste JSON Importer strips markdown ```json fences and loads episode config', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    const sample = cloneFixture('t2-multiplier-9x16.json', { title: 'Imported Fenced Multiplier' });
    const fenced = buildFencedAiResponse(sample);
    await byTestId(session.page, TEST_IDS.aiPasteInput).fill(fenced);
    await byTestId(session.page, TEST_IDS.aiImportBtn).click();
    await session.page.waitForTimeout(150);
    const cfg = JSON.parse(await byTestId(session.page, TEST_IDS.jsonEditor).inputValue());
    assert.strictEqual(cfg.title, 'Imported Fenced Multiplier');
    assert.strictEqual(cfg.templateId, 'T2_ShortsMultiplier');
    session.assertZeroPageErrors('ai-paste');
  } finally {
    await session.close();
  }
});

test('T1.36 AI provider selector supports Gemini and OpenAI and API key input is password masked', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    const prov = byTestId(session.page, TEST_IDS.aiProviderSelect);
    await prov.selectOption('openai');
    assert.strictEqual(await prov.inputValue(), 'openai');
    await prov.selectOption('gemini');
    assert.strictEqual(await prov.inputValue(), 'gemini');
    const inputType = await byTestId(session.page, TEST_IDS.aiApikeyInput).getAttribute('type');
    assert.strictEqual(inputType, 'password');
    session.assertZeroPageErrors('ai-provider');
  } finally {
    await session.close();
  }
});

test('T1.37 Bottom export bar displays initial ready status and progress bar at 0%', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    const statusText = await byTestId(session.page, TEST_IDS.renderStatusText).textContent();
    assert.match(statusText || '', /Ready/i);
    const pct = await byTestId(session.page, TEST_IDS.renderProgressBar).getAttribute('aria-valuenow');
    assert.strictEqual(pct, '0');
    session.assertZeroPageErrors('export-bar-idle');
  } finally {
    await session.close();
  }
});

test('T1.38 Clicking Render MP4 runs real backend export via SSE and displays downloadable artifact links', async () => {
  const slug = `e2e_t1_ui_${crypto.randomBytes(4).toString('hex')}`;
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    const cfg = cloneFixture('t1-physics-9x16.json', { id: slug, slug, durationSec: 1.5 });
    await byTestId(session.page, TEST_IDS.jsonEditor).fill(JSON.stringify(cfg, null, 2));
    await session.page.waitForTimeout(150);
    await byTestId(session.page, TEST_IDS.renderMp4Btn).click();

    await session.page.waitForFunction(
      (id) => {
        const el = document.querySelector(`[data-testid="${id}"]`);
        return Boolean(el && /Completed/i.test(el.textContent || ''));
      },
      TEST_IDS.renderStatusText,
      { timeout: 60_000 }
    );

    const links = byTestId(session.page, TEST_IDS.renderOutputLinks).locator('a');
    const count = await links.count();
    assert.ok(count >= 3, `Expected >=3 output links (video, thumbnail, metadata), got ${count}`);
    const pct = await byTestId(session.page, TEST_IDS.renderProgressBar).getAttribute('aria-valuenow');
    assert.strictEqual(pct, '100');
    session.assertZeroPageErrors('ui-render-mp4');
  } finally {
    await session.close();
    await fs.rm(path.join(PROJECT_ROOT, 'output', slug), { recursive: true, force: true });
  }
});

test('T1.39 Right-panel JSON editor syncs cleanly after switching back from preset to Character Customizer edit', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    await byTestId(session.page, TEST_IDS.presetSelect).selectOption('preset_t6_size_comparison');
    await byTestId(session.page, TEST_IDS.heroNameInput).fill('Kori');
    const cfg = JSON.parse(await byTestId(session.page, TEST_IDS.jsonEditor).inputValue());
    assert.strictEqual(cfg.templateId, 'T6_LongSizeComparison');
    assert.strictEqual(cfg.characters.hero.name, 'Kori');
    session.assertZeroPageErrors('preset-plus-customizer');
  } finally {
    await session.close();
  }
});

test('T1.40 AI Generate button surfaces clean validation message when API key is empty', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    await byTestId(session.page, TEST_IDS.aiApikeyInput).fill('');
    await byTestId(session.page, TEST_IDS.aiGenerateBtn).click();
    await session.page.waitForTimeout(150);
    const bodyText = await session.page.textContent('body');
    assert.match(bodyText || '', /API key/i);
    session.assertZeroPageErrors('ai-empty-key-ui');
  } finally {
    await session.close();
  }
});

test('T1.54 Long-Form Prompt Director UI compiles Vietnamese prompt across flexible duration range pills and populates clickable chapter timeline', async () => {
  const session = await openStudioPage(browser, server.uiUrl);
  try {
    const promptInput = byTestId(session.page, 'director-prompt-input');
    await promptInput.fill(
      'Vượt 12 tầng tháp bảo mật đầy tia laser, máy ép, lò lửa và bẫy trọng lực của Vex để đoạt kho báu donut bí mật'
    );
    await byTestId(session.page, 'director-range-pill-2_4m').click();
    await byTestId(session.page, 'director-compile-btn').click();

    const banner = byTestId(session.page, 'director-status-banner');
    await banner.waitFor({ state: 'visible', timeout: 10_000 });
    const bannerText = await banner.textContent();
    assert.match(bannerText || '', /T7_Long100DoorsEscape/);

    const chapterItems = byTestId(session.page, 'director-chapter-list').locator('[data-testid="director-chapter-item"]');
    const chCount = await chapterItems.count();
    assert.ok(chCount >= 6, `Expected >=6 compiled chapter items, got ${chCount}`);

    const cfg = JSON.parse(await byTestId(session.page, TEST_IDS.jsonEditor).inputValue());
    assert.strictEqual(cfg.templateId, 'T7_Long100DoorsEscape');
    assert.ok(cfg.durationSec >= 150 && cfg.durationSec <= 238);
    assert.notStrictEqual(cfg.durationSec % 60, 0);
    session.assertZeroPageErrors('director-ui-compile');
  } finally {
    await session.close();
  }
});

