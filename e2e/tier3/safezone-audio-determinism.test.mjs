import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { after, before, test } from 'node:test';

import { TEST_IDS, byTestId, launchStudioBrowser, openStudioPage } from '../lib/browser.mjs';
import { PROJECT_ROOT, cleanupTempDir, createTempDir, runRenderCli, withTemporaryAudioAssets } from '../lib/cli.mjs';
import { cloneFixture, writeTempFixture } from '../lib/fixtures.mjs';
import {
  compareRgbaBuffers,
  extractAudioPcmBuffer,
  extractVideoFrameRgba,
  writeSyntheticWav,
} from '../lib/media.mjs';
import { acquireStudioServer, apiRequest, consumeSseEvents } from '../lib/server.mjs';

let server;
let browser;

function uniqueSlug(prefix) {
  return `${prefix}_${crypto.randomBytes(4).toString('hex')}`;
}

before(async () => {
  server = await acquireStudioServer({ startupTimeoutMs: 45_000 });
  browser = await launchStudioBrowser();
});

after(async () => {
  if (browser) await browser.close();
  if (server) await server.stop();
});

test('T3.12 Safe Zone ON vs OFF export zero-leakage: exported MP4 pixels are byte-identical (diffRatio === 0)', async () => {
  const slugOff = uniqueSlug('sz_off');
  const slugOn = uniqueSlug('sz_on');
  const cfgOff = cloneFixture('t1-physics-9x16.json', { id: slugOff, slug: slugOff, durationSec: 1.5, seed: 777 });
  const cfgOn = cloneFixture('t1-physics-9x16.json', { id: slugOn, slug: slugOn, durationSec: 1.5, seed: 777 });

  const session = await openStudioPage(browser, server.uiUrl);
  try {
    // Export with Safe Zone OFF
    await byTestId(session.page, TEST_IDS.jsonEditor).fill(JSON.stringify(cfgOff, null, 2));
    await byTestId(session.page, TEST_IDS.renderMp4Btn).click();
    await session.page.waitForFunction(
      (id) => /Completed/i.test(document.querySelector(`[data-testid="${id}"]`)?.textContent || ''),
      TEST_IDS.renderStatusText,
      { timeout: 60_000 }
    );

    // Toggle Safe Zone ON and export identical seed/config
    await byTestId(session.page, TEST_IDS.safeZoneToggle).click();
    await byTestId(session.page, TEST_IDS.safeZoneOverlay).waitFor({ state: 'visible' });
    await byTestId(session.page, TEST_IDS.jsonEditor).fill(JSON.stringify(cfgOn, null, 2));
    await byTestId(session.page, TEST_IDS.renderMp4Btn).click();
    await session.page.waitForFunction(
      ({ id, name }) => {
        const txt = document.querySelector(`[data-testid="${id}"]`)?.textContent || '';
        return txt.includes('Completed') && txt.includes(name);
      },
      { id: TEST_IDS.renderStatusText, name: slugOn },
      { timeout: 60_000 }
    );

    const fOff = await extractVideoFrameRgba(path.join(PROJECT_ROOT, 'output', slugOff, 'video.mp4'), 0.75, 1080, 1920);
    const fOn = await extractVideoFrameRgba(path.join(PROJECT_ROOT, 'output', slugOn, 'video.mp4'), 0.75, 1080, 1920);
    const diff = compareRgbaBuffers(fOff, fOn);
    assert.strictEqual(diff.diffRatio, 0, `Safe Zone overlay leaked into exported MP4! diffRatio=${diff.diffRatio}`);
  } finally {
    await session.close();
    await fs.rm(path.join(PROJECT_ROOT, 'output', slugOff), { recursive: true, force: true });
    await fs.rm(path.join(PROJECT_ROOT, 'output', slugOn), { recursive: true, force: true });
  }
});

test('T3.13 CLI vs Web API determinism: identical seed/config yields pixel-identical MP4 frames', async () => {
  const tmpDir = await createTempDir('e2e-t3-det-');
  const slugApi = uniqueSlug('det_api');
  const slugCli = uniqueSlug('det_cli');
  try {
    const baseOverrides = { durationSec: 1.5, seed: 4242 };
    const cfgCli = cloneFixture('t1-physics-9x16.json', { ...baseOverrides, id: slugCli, slug: slugCli });
    const cfgApi = cloneFixture('t1-physics-9x16.json', { ...baseOverrides, id: slugApi, slug: slugApi });

    const cfgPath = await writeTempFixture(tmpDir, `${slugCli}.json`, cfgCli);
    const cliOut = path.join(tmpDir, 'cli_out');
    const cliRes = await runRenderCli(['--config', cfgPath, '--out', cliOut]);
    assert.strictEqual(cliRes.code, 0, cliRes.stderr);

    const apiStart = await apiRequest(server.apiUrl, '/api/render', { method: 'POST', body: { config: cfgApi } });
    assert.strictEqual(apiStart.status, 202);
    const events = await consumeSseEvents(`${server.apiUrl}/api/render/${apiStart.json.jobId}/events`, { timeoutMs: 60_000 });
    assert.ok(events.some((e) => e.event === 'completed'));

    const fCli = await extractVideoFrameRgba(path.join(cliOut, slugCli, 'video.mp4'), 0.8, 1080, 1920);
    const fApi = await extractVideoFrameRgba(path.join(PROJECT_ROOT, 'output', slugApi, 'video.mp4'), 0.8, 1080, 1920);
    const diff = compareRgbaBuffers(fCli, fApi);
    assert.strictEqual(diff.diffRatio, 0, `CLI vs API drift detected: diffRatio=${diff.diffRatio}`);
  } finally {
    await cleanupTempDir(tmpDir);
    await fs.rm(path.join(PROJECT_ROOT, 'output', slugApi), { recursive: true, force: true });
  }
});

test('T3.14 Audio source matrix: procedural BGM vs staged drop-in WAV alters decoded audio PCM stream', async () => {
  const tmpDir = await createTempDir('e2e-t3-audiomix-');
  try {
    const sProc = uniqueSlug('aud_proc');
    const sDrop = uniqueSlug('aud_drop');
    const cfgProc = cloneFixture('t1-physics-9x16.json', { id: sProc, slug: sProc, durationSec: 1.5, seed: 333 });
    const cfgDrop = cloneFixture('t1-physics-9x16.json', { id: sDrop, slug: sDrop, durationSec: 1.5, seed: 333 });
    const pProc = await writeTempFixture(tmpDir, 'proc.json', cfgProc);
    const pDrop = await writeTempFixture(tmpDir, 'drop.json', cfgDrop);
    const outRoot = path.join(tmpDir, 'out');

    const r1 = await runRenderCli(['--config', pProc, '--out', outRoot]);
    assert.strictEqual(r1.code, 0, r1.stderr);

    const wavTmp = path.join(tmpDir, 'custom_bgm.wav');
    await writeSyntheticWav(wavTmp, { durationSec: 1.5, freqHz: 880 });
    const wavBytes = await fs.readFile(wavTmp);

    await withTemporaryAudioAssets({ 'bgm/playful.wav': wavBytes }, async () => {
      const r2 = await runRenderCli(['--config', pDrop, '--out', outRoot]);
      assert.strictEqual(r2.code, 0, r2.stderr);
    });

    const pcm1 = await extractAudioPcmBuffer(path.join(outRoot, sProc, 'video.mp4'));
    const pcm2 = await extractAudioPcmBuffer(path.join(outRoot, sDrop, 'video.mp4'));
    assert.ok(pcm1.data.byteLength > 10_000 && pcm2.data.byteLength > 10_000);
    assert.strictEqual(pcm1.data.equals(pcm2.data), false, 'Drop-in WAV must change final mixed audio PCM');
  } finally {
    await cleanupTempDir(tmpDir);
  }
});

test('T3.15 Audio volume matrix: bgmVolume=0 vs bgmVolume=0.6 produces distinct audio mixes', async () => {
  const tmpDir = await createTempDir('e2e-t3-volmat-');
  try {
    const s0 = uniqueSlug('bgm0');
    const s1 = uniqueSlug('bgm6');
    const c0 = cloneFixture('t5-heist-16x9.json', { id: s0, slug: s0, durationSec: 1.5, audio: { bgmVolume: 0, bgmEnabled: false } });
    const c1 = cloneFixture('t5-heist-16x9.json', { id: s1, slug: s1, durationSec: 1.5, audio: { bgmVolume: 0.6, bgmEnabled: true } });
    const p0 = await writeTempFixture(tmpDir, 'c0.json', c0);
    const p1 = await writeTempFixture(tmpDir, 'c1.json', c1);
    const outRoot = path.join(tmpDir, 'out');

    assert.strictEqual((await runRenderCli(['--config', p0, '--out', outRoot])).code, 0);
    assert.strictEqual((await runRenderCli(['--config', p1, '--out', outRoot])).code, 0);

    const pcm0 = await extractAudioPcmBuffer(path.join(outRoot, s0, 'video.mp4'));
    const pcm1 = await extractAudioPcmBuffer(path.join(outRoot, s1, 'video.mp4'));
    assert.ok(pcm0.data.byteLength > 10_000 && pcm1.data.byteLength > 10_000);
    assert.strictEqual(pcm0.data.equals(pcm1.data), false);
  } finally {
    await cleanupTempDir(tmpDir);
  }
});

test('T3.16 Independent CLI runs with identical seed produce identical frame buffers while different seeds diverge', async () => {
  const tmpDir = await createTempDir('e2e-t3-seeds-');
  try {
    const sa = uniqueSlug('seed_a');
    const sb = uniqueSlug('seed_b');
    const sc = uniqueSlug('seed_c');
    const pa = await writeTempFixture(tmpDir, 'a.json', cloneFixture('t1-physics-9x16.json', { id: sa, slug: sa, durationSec: 1.5, seed: 901 }));
    const pb = await writeTempFixture(tmpDir, 'b.json', cloneFixture('t1-physics-9x16.json', { id: sb, slug: sb, durationSec: 1.5, seed: 901 }));
    const pc = await writeTempFixture(tmpDir, 'c.json', cloneFixture('t1-physics-9x16.json', { id: sc, slug: sc, durationSec: 1.5, seed: 902 }));
    const outRoot = path.join(tmpDir, 'out');

    assert.strictEqual((await runRenderCli(['--config', pa, '--out', outRoot])).code, 0);
    assert.strictEqual((await runRenderCli(['--config', pb, '--out', outRoot])).code, 0);
    assert.strictEqual((await runRenderCli(['--config', pc, '--out', outRoot])).code, 0);

    const fa = await extractVideoFrameRgba(path.join(outRoot, sa, 'video.mp4'), 0.9, 1080, 1920);
    const fb = await extractVideoFrameRgba(path.join(outRoot, sb, 'video.mp4'), 0.9, 1080, 1920);
    const fc = await extractVideoFrameRgba(path.join(outRoot, sc, 'video.mp4'), 0.9, 1080, 1920);
    assert.strictEqual(compareRgbaBuffers(fa, fb).diffRatio, 0);
    assert.ok(compareRgbaBuffers(fa, fc).diffRatio > 0.001);
  } finally {
    await cleanupTempDir(tmpDir);
  }
});
