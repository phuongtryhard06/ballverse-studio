import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { after, before, test } from 'node:test';

import { TEST_IDS, byTestId, launchStudioBrowser, openStudioPage } from '../lib/browser.mjs';
import { PROJECT_ROOT } from '../lib/cli.mjs';
import { buildFencedAiResponse, cloneFixture } from '../lib/fixtures.mjs';
import {
  assertValidChaptersTxt,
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

test('T4.02 Workflow 2: AI Prompt -> Fenced JSON Import -> Long-Form 16:9 Render -> YouTube Chapters QA', { timeout: 240_000 }, async () => {
  const slug = `wf2_ai_long_${crypto.randomBytes(4).toString('hex')}`;
  const session = await openStudioPage(browser, server.uiUrl);

  try {
    await byTestId(session.page, TEST_IDS.formatSelect).selectOption('16:9');
    await byTestId(session.page, TEST_IDS.templateSelect).selectOption('T5_Long12StagesHeist');
    await byTestId(session.page, TEST_IDS.aiTopicInput).fill('Pip cracks Vex 3-stage secret vault');
    await byTestId(session.page, TEST_IDS.aiBuildPromptBtn).click();
    await session.page.waitForTimeout(250);
    const promptOut = await byTestId(session.page, TEST_IDS.aiPromptOutput).inputValue();
    assert.ok(promptOut.includes('T5_Long12StagesHeist'));

    // Paste a 30s 3-stage T5 episode wrapped in ```json fences (guarantees >=3 YouTube chapters spaced >=10s)
    const cfg = cloneFixture('t5-heist-16x9.json', { id: slug, slug, durationSec: 30.0 });
    await byTestId(session.page, TEST_IDS.aiPasteInput).fill(buildFencedAiResponse(cfg));
    await byTestId(session.page, TEST_IDS.aiImportBtn).click();
    await byTestId(session.page, TEST_IDS.validateJsonBtn).click();
    await session.page.waitForTimeout(150);

    await byTestId(session.page, TEST_IDS.renderMp4Btn).click();
    await session.page.waitForFunction(
      (id) => /Completed/i.test(document.querySelector(`[data-testid="${id}"]`)?.textContent || ''),
      TEST_IDS.renderStatusText,
      { timeout: 200_000 }
    );

    const epDir = path.join(PROJECT_ROOT, 'output', slug);
    await assertValidVideoMp4(path.join(epDir, 'video.mp4'), {
      width: 1920,
      height: 1080,
      fps: 60,
      minDurationSec: 29.5,
      maxDurationSec: 30.5,
    });
    await assertValidThumbnailPng(path.join(epDir, 'thumbnail.png'));
    const meta = JSON.parse(await fs.readFile(path.join(epDir, 'metadata.json'), 'utf8'));
    validateMetadataJson(meta, { templateId: 'T5_Long12StagesHeist', format: '16:9', width: 1920, height: 1080, fps: 60 });
    const chaptersText = await fs.readFile(path.join(epDir, 'chapters.txt'), 'utf8');
    assertValidChaptersTxt(chaptersText, { minEntries: 3, minSpacingSec: 10, maxDurationSec: 31 });
    session.assertZeroPageErrors('workflow-2');
  } finally {
    await session.close();
    await fs.rm(path.join(PROJECT_ROOT, 'output', slug), { recursive: true, force: true });
  }
});
