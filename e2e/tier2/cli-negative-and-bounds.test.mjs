import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test } from 'node:test';

import { cleanupTempDir, createTempDir, runRenderCli } from '../lib/cli.mjs';
import { FIXTURES_DIR, cloneFixture, writeTempFixture } from '../lib/fixtures.mjs';

test('T2.01 CLI rejects missing --config file with exit code 2', async () => {
  const res = await runRenderCli(['--config', 'episodes/does_not_exist_999.json']);
  assert.strictEqual(res.code, 2);
});

test('T2.02 CLI rejects malformed JSON syntax fixture with exit code 2', async () => {
  const res = await runRenderCli(['--config', path.join(FIXTURES_DIR, 'invalid/malformed-syntax.json')]);
  assert.strictEqual(res.code, 2);
});

test('T2.03 CLI rejects unknown templateId fixture with exit code 2', async () => {
  const res = await runRenderCli(['--config', path.join(FIXTURES_DIR, 'invalid/invalid-template.json')]);
  assert.strictEqual(res.code, 2);
});

test('T2.04 CLI rejects unsupported format (4:3) fixture with exit code 2', async () => {
  const res = await runRenderCli(['--config', path.join(FIXTURES_DIR, 'invalid/invalid-format.json')]);
  assert.strictEqual(res.code, 2);
});

test('T2.05 CLI rejects negative durationSec fixture with exit code 2', async () => {
  const res = await runRenderCli(['--config', path.join(FIXTURES_DIR, 'invalid/negative-duration.json')]);
  assert.strictEqual(res.code, 2);
});

test('T2.06 CLI rejects fps=0 fixture with exit code 2', async () => {
  const res = await runRenderCli(['--config', path.join(FIXTURES_DIR, 'invalid/zero-fps.json')]);
  assert.strictEqual(res.code, 2);
});

test('T2.07 CLI rejects path-traversal episode id/slug fixture with exit code 2', async () => {
  const res = await runRenderCli(['--config', path.join(FIXTURES_DIR, 'invalid/traversal-episode-id.json')]);
  assert.strictEqual(res.code, 2);
});

test('T2.08 CLI rejects odd width or odd height (yuv420p guard) with exit code 2', async () => {
  const cfgPath = path.join(FIXTURES_DIR, 't1-physics-9x16.json');
  const rW = await runRenderCli(['--config', cfgPath, '--width', '1081', '--dry-run']);
  assert.strictEqual(rW.code, 2);
  const rH = await runRenderCli(['--config', cfgPath, '--height', '1921', '--dry-run']);
  assert.strictEqual(rH.code, 2);
});

test('T2.09 CLI rejects empty --batch directory and missing --batch directory with exit code 2', async () => {
  const tmpDir = await createTempDir('e2e-t2-emptybatch-');
  try {
    const rEmpty = await runRenderCli(['--batch', tmpDir]);
    assert.strictEqual(rEmpty.code, 2);
    const rMiss = await runRenderCli(['--batch', path.join(tmpDir, 'nope')]);
    assert.strictEqual(rMiss.code, 2);
  } finally {
    await cleanupTempDir(tmpDir);
  }
});

test('T2.10 CLI --batch partial failure continues without --fail-fast and stops immediately with --fail-fast', async () => {
  const tmpDir = await createTempDir('e2e-t2-partialbatch-');
  try {
    const batchDir = path.join(tmpDir, 'batch');
    const outContinue = path.join(tmpDir, 'out_continue');
    const outFailFast = path.join(tmpDir, 'out_failfast');
    await fs.mkdir(batchDir, { recursive: true });

    const s2 = `ok_ep_${crypto.randomBytes(3).toString('hex')}`;
    await fs.writeFile(path.join(batchDir, '01_bad.json'), '{ malformed', 'utf8');
    await writeTempFixture(batchDir, '02_good.json', cloneFixture('t1-physics-9x16.json', { id: s2, slug: s2 }));

    const rCont = await runRenderCli(['--batch', batchDir, '--out', outContinue, '--thumbnail-only']);
    assert.strictEqual(rCont.code, 2);
    assert.strictEqual(fsSync.existsSync(path.join(outContinue, s2, 'thumbnail.png')), true);

    const rFast = await runRenderCli(['--batch', batchDir, '--out', outFailFast, '--thumbnail-only', '--fail-fast']);
    assert.strictEqual(rFast.code, 2);
    assert.strictEqual(fsSync.existsSync(path.join(outFailFast, s2, 'thumbnail.png')), false);
  } finally {
    await cleanupTempDir(tmpDir);
  }
});

test('T2.11 CLI rejects unknown flags and mutually exclusive --config + --batch with exit code 2', async () => {
  const rUnk = await runRenderCli(['--not-a-real-flag']);
  assert.strictEqual(rUnk.code, 2);
  const rBoth = await runRenderCli(['--config', path.join(FIXTURES_DIR, 't1-physics-9x16.json'), '--batch', 'episodes']);
  assert.strictEqual(rBoth.code, 2);
});
