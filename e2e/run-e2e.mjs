#!/usr/bin/env node
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { TEST_IDS } from './lib/browser.mjs';
import {
  PROJECT_ROOT,
  cleanupTempDir,
  createTempDir,
  execCommand,
  withTemporaryAudioAssets,
} from './lib/cli.mjs';
import {
  FIXTURES_DIR,
  INVALID_FIXTURE_NAMES,
  VALID_FIXTURE_NAMES,
  assertOriginalIpConfig,
  assertOriginalIpMetadata,
  buildFencedAiResponse,
  cloneFixture,
  loadFixture,
  validateEpisodeConfigFixture,
  writeTempFixture,
} from './lib/fixtures.mjs';
import {
  assertValidChaptersTxt,
  assertValidThumbnailPng,
  checkMp4Faststart,
  compareRgbaBuffers,
  computeRgbaStats,
  inspectPng,
  parseChaptersTxt,
  parseEbur128Output,
  parseFrameRate,
  parseVolumedetectOutput,
  validateMetadataJson,
  writeSyntheticWav,
} from './lib/media.mjs';
import {
  apiRequest,
  consumeSseEvents,
  findFreePort,
  rawHttpRequest,
  startMockAiServer,
} from './lib/server.mjs';

const __filename = fileURLToPath(import.meta.url);
const E2E_DIR = path.dirname(__filename);

const TIER_THRESHOLDS = Object.freeze({
  1: 50,
  2: 35,
  3: 20,
  4: 5,
});

const USAGE = `BallVerse Studio — Standalone Opaque-Box E2E Test Runner

Usage:
  node e2e/run-e2e.mjs --self-check [--strict-tiers]
  node e2e/run-e2e.mjs --tier <1|2|3|4> [--tier <N> ...]
  node e2e/run-e2e.mjs --all
  node e2e/run-e2e.mjs --help

Options:
  --tier <1|2|3|4>   Execute all *.test.mjs files in e2e/tier<N>/ sequentially (--test-concurrency=1)
  --all              Execute Tiers 1 -> 2 -> 3 -> 4 sequentially
  --self-check       Verify syntax, opaque-box isolation, anti-stub hygiene, fixtures, helper self-tests & tier counts
  --strict-tiers     With --self-check, enforce TEST_INFRA.md minimum test counts (T1>=50, T2>=35, T3>=20, T4>=5)
  --help, -h         Print this usage message and exit 0
`;

function parseArgs(argv) {
  const opts = {
    help: false,
    selfCheck: false,
    strictTiers: false,
    all: false,
    tiers: [],
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--self-check') {
      opts.selfCheck = true;
    } else if (arg === '--strict-tiers') {
      opts.strictTiers = true;
    } else if (arg === '--all') {
      opts.all = true;
    } else if (arg === '--tier' || arg.startsWith('--tier=')) {
      const val = arg === '--tier' ? argv[++i] : arg.slice('--tier='.length);
      if (!val || !/^[1-4]$/.test(val)) {
        return { error: `Invalid --tier value "${val ?? ''}". Expected 1, 2, 3, or 4.` };
      }
      const tierNum = Number(val);
      if (!opts.tiers.includes(tierNum)) opts.tiers.push(tierNum);
    } else {
      return { error: `Unknown argument: ${arg}` };
    }
  }

  if (opts.all) {
    opts.tiers = [1, 2, 3, 4];
  }

  if (!opts.help && !opts.selfCheck && opts.tiers.length === 0) {
    return { error: 'No execution mode specified. Pass --self-check, --tier <1-4>, --all, or --help.' };
  }

  return { opts };
}

function walkFiles(dir, predicate, results = []) {
  if (!fsSync.existsSync(dir)) return results;
  const entries = fsSync.readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name)
  );
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, predicate, results);
    } else if (entry.isFile() && predicate(full)) {
      results.push(full);
    }
  }
  return results;
}

/**
 * Strips JavaScript single-line (`//`) and block (`/* ... *\/`) comments while preserving
 * string and template literals (optionally blanking string contents too).
 */
function stripJsComments(source, blankStrings = false) {
  let out = '';
  let i = 0;
  const len = source.length;
  let state = 'code'; // code | sq | dq | tpl | line | block

  while (i < len) {
    const ch = source[i];
    const next = source[i + 1];

    if (state === 'code') {
      if (ch === '/' && next === '/') {
        state = 'line';
        out += '  ';
        i += 2;
        continue;
      }
      if (ch === '/' && next === '*') {
        state = 'block';
        out += '  ';
        i += 2;
        continue;
      }
      if (ch === "'") {
        state = 'sq';
        out += ch;
        i++;
        continue;
      }
      if (ch === '"') {
        state = 'dq';
        out += ch;
        i++;
        continue;
      }
      if (ch === '`') {
        state = 'tpl';
        out += ch;
        i++;
        continue;
      }
      out += ch;
      i++;
    } else if (state === 'line') {
      if (ch === '\n') {
        state = 'code';
        out += '\n';
      } else {
        out += ' ';
      }
      i++;
    } else if (state === 'block') {
      if (ch === '*' && next === '/') {
        state = 'code';
        out += '  ';
        i += 2;
      } else {
        out += ch === '\n' ? '\n' : ' ';
        i++;
      }
    } else {
      const quote = state === 'sq' ? "'" : state === 'dq' ? '"' : '`';
      if (ch === '\\' && i + 1 < len) {
        out += blankStrings ? '  ' : ch + next;
        i += 2;
        continue;
      }
      if (ch === quote) {
        state = 'code';
        out += ch;
        i++;
        continue;
      }
      out += blankStrings ? (ch === '\n' ? '\n' : ' ') : ch;
      i++;
    }
  }
  return out;
}

function extractModuleSpecifiers(codeWithoutComments) {
  const specifiers = [];
  const patterns = [
    /\b(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"`]([^'"`]+)['"`]\s*\)/g,
    /\brequire\s*\(\s*['"`]([^'"`]+)['"`]\s*\)/g,
  ];
  for (const re of patterns) {
    let m;
    while ((m = re.exec(codeWithoutComments)) !== null) {
      specifiers.push(m[1]);
    }
  }
  return specifiers;
}

function makeSyntheticMp4Box(type, payloadBytes, mode = '32bit') {
  if (mode === '64bit') {
    const total = 16 + payloadBytes;
    const buf = Buffer.alloc(total);
    buf.writeUInt32BE(1, 0);
    buf.write(type, 4, 'ascii');
    buf.writeBigUInt64BE(BigInt(total), 8);
    return buf;
  }
  if (mode === 'eof') {
    const buf = Buffer.alloc(8 + payloadBytes);
    buf.writeUInt32BE(0, 0);
    buf.write(type, 4, 'ascii');
    return buf;
  }
  const total = 8 + payloadBytes;
  const buf = Buffer.alloc(total);
  buf.writeUInt32BE(total, 0);
  buf.write(type, 4, 'ascii');
  return buf;
}

function makeSyntheticPngBuffer(width, height, totalBytes = 12 * 1024) {
  const buf = Buffer.alloc(Math.max(33, totalBytes));
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  buf.writeUInt32BE(13, 8);
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  buf[24] = 8; // bitDepth
  buf[25] = 6; // RGBA
  return buf;
}

async function runHelperSelfTests() {
  const tmpDir = await createTempDir('ballverse-e2e-selfcheck-');
  try {
    // 1. cli.mjs: createTempDir, cleanupTempDir confinement, execCommand, withTemporaryAudioAssets
    assert.ok(tmpDir.startsWith(path.resolve(os.tmpdir()) + path.sep));
    const disposableDir = await createTempDir('ballverse-e2e-disposable-');
    await fs.writeFile(path.join(disposableDir, 'probe.txt'), 'ok', 'utf8');
    await cleanupTempDir(disposableDir);
    assert.strictEqual(fsSync.existsSync(disposableDir), false, 'cleanupTempDir must delete temp dir');
    await assert.rejects(
      () => cleanupTempDir(PROJECT_ROOT),
      /outside os\.tmpdir/i,
      'cleanupTempDir must refuse non-tmp directory'
    );

    const execRes = await execCommand(process.execPath, ['-e', "process.stdout.write('cli-ok')"]);
    assert.strictEqual(execRes.code, 0);
    assert.strictEqual(execRes.stdout, 'cli-ok');
    assert.strictEqual(execRes.timedOut, false);

    // Test withTemporaryAudioAssets strictly inside isolated tmpDir (never touching repo assets/)
    const mockAssetsDir = path.join(tmpDir, 'mock-assets');
    const existingSfx = path.join(mockAssetsDir, 'sfx', 'boing.wav');
    await fs.mkdir(path.dirname(existingSfx), { recursive: true });
    await fs.writeFile(existingSfx, Buffer.from('ORIGINAL-BOING'));

    await assert.rejects(
      () =>
        withTemporaryAudioAssets(
          {
            'sfx/boing.wav': Buffer.from('OVERRIDDEN-BOING'),
            'bgm/temp_track.wav': Buffer.from('TEMP-BGM'),
          },
          async ({ writtenPaths }) => {
            assert.strictEqual(writtenPaths.length, 2);
            assert.strictEqual((await fs.readFile(existingSfx)).toString('utf8'), 'OVERRIDDEN-BOING');
            assert.strictEqual(
              fsSync.existsSync(path.join(mockAssetsDir, 'bgm', 'temp_track.wav')),
              true
            );
            throw new Error('intentional rollback test');
          },
          { baseDir: mockAssetsDir }
        ),
      /intentional rollback test/
    );

    assert.strictEqual(
      (await fs.readFile(existingSfx)).toString('utf8'),
      'ORIGINAL-BOING',
      'withTemporaryAudioAssets must restore pre-existing file after throw'
    );
    assert.strictEqual(
      fsSync.existsSync(path.join(mockAssetsDir, 'bgm', 'temp_track.wav')),
      false,
      'withTemporaryAudioAssets must delete newly created file after throw'
    );
    assert.strictEqual(
      fsSync.existsSync(path.join(mockAssetsDir, 'bgm')),
      false,
      'withTemporaryAudioAssets must remove newly created empty dir after throw'
    );
    await assert.rejects(
      () => withTemporaryAudioAssets({ '../escape.wav': 'bad' }, async () => {}, { baseDir: mockAssetsDir }),
      /escapes assets directory/i
    );

    // 2. media.mjs: writeSyntheticWav
    const wavPath = path.join(tmpDir, 'tone.wav');
    const wavInfo = await writeSyntheticWav(wavPath, {
      freqHz: 440,
      durationSec: 0.1,
      sampleRate: 48000,
      channels: 2,
      amplitude: 0.5,
    });
    assert.strictEqual(wavInfo.bytes, 44 + 4800 * 4);
    const wavBuf = await fs.readFile(wavPath);
    assert.strictEqual(wavBuf.subarray(0, 4).toString('ascii'), 'RIFF');
    assert.strictEqual(wavBuf.subarray(8, 12).toString('ascii'), 'WAVE');
    assert.strictEqual(wavBuf.readUInt16LE(22), 2);
    assert.strictEqual(wavBuf.readUInt32LE(24), 48000);
    let wavNonZero = false;
    for (let i = 44; i < wavBuf.length; i += 2) {
      if (wavBuf.readInt16LE(i) !== 0) {
        wavNonZero = true;
        break;
      }
    }
    assert.strictEqual(wavNonZero, true, 'Synthetic WAV must contain non-zero PCM signal');

    // 3. media.mjs: inspectPng & assertValidThumbnailPng
    const validPng = path.join(tmpDir, 'thumb.png');
    await fs.writeFile(validPng, makeSyntheticPngBuffer(1280, 720, 16 * 1024));
    const pngInfo = await inspectPng(validPng);
    assert.deepStrictEqual(pngInfo, {
      width: 1280,
      height: 720,
      bitDepth: 8,
      colorType: 6,
      bytes: 16 * 1024,
    });
    await assertValidThumbnailPng(validPng);

    const tinyPng = path.join(tmpDir, 'tiny.png');
    await fs.writeFile(tinyPng, makeSyntheticPngBuffer(1280, 720, 64));
    await assert.rejects(() => assertValidThumbnailPng(tinyPng), /size >=/i);

    const corruptPng = path.join(tmpDir, 'corrupt.png');
    await fs.writeFile(corruptPng, Buffer.alloc(64, 0xaa));
    await assert.rejects(() => inspectPng(corruptPng), /Invalid PNG signature/i);

    // 4. media.mjs: checkMp4Faststart (32-bit, 64-bit, EOF, reversed, invalid, truncated)
    const mp4Fast32 = path.join(tmpDir, 'fast32.mp4');
    await fs.writeFile(
      mp4Fast32,
      Buffer.concat([
        makeSyntheticMp4Box('ftyp', 16),
        makeSyntheticMp4Box('moov', 32),
        makeSyntheticMp4Box('mdat', 64),
      ])
    );
    const fast32Res = await checkMp4Faststart(mp4Fast32);
    assert.strictEqual(fast32Res.faststart, true);
    assert.strictEqual(fast32Res.hasFtyp, true);
    assert.strictEqual(fast32Res.moovOffset, 24);
    assert.strictEqual(fast32Res.mdatOffset, 64);

    const mp4Fast64 = path.join(tmpDir, 'fast64.mp4');
    await fs.writeFile(
      mp4Fast64,
      Buffer.concat([
        makeSyntheticMp4Box('ftyp', 16),
        makeSyntheticMp4Box('moov', 32, '64bit'),
        makeSyntheticMp4Box('mdat', 64, 'eof'),
      ])
    );
    const fast64Res = await checkMp4Faststart(mp4Fast64);
    assert.strictEqual(fast64Res.faststart, true);
    assert.strictEqual(fast64Res.boxes[1].headerSize, 16);

    const mp4Slow = path.join(tmpDir, 'slow.mp4');
    await fs.writeFile(
      mp4Slow,
      Buffer.concat([
        makeSyntheticMp4Box('ftyp', 16),
        makeSyntheticMp4Box('mdat', 64),
        makeSyntheticMp4Box('moov', 32),
      ])
    );
    const slowRes = await checkMp4Faststart(mp4Slow);
    assert.strictEqual(slowRes.faststart, false);

    const mp4InvalidSize = path.join(tmpDir, 'bad-size.mp4');
    const badSizeBuf = Buffer.alloc(16);
    badSizeBuf.writeUInt32BE(4, 0);
    badSizeBuf.write('ftyp', 4, 'ascii');
    await fs.writeFile(mp4InvalidSize, badSizeBuf);
    await assert.rejects(() => checkMp4Faststart(mp4InvalidSize), /Invalid MP4 box size/i);

    const mp4Trunc = path.join(tmpDir, 'trunc.mp4');
    await fs.writeFile(mp4Trunc, makeSyntheticMp4Box('ftyp', 32).subarray(0, 20));
    await assert.rejects(() => checkMp4Faststart(mp4Trunc), /Truncated MP4 box/i);

    // 5. media.mjs: parseFrameRate, parseVolumedetectOutput, parseEbur128Output
    assert.strictEqual(parseFrameRate('60/1'), 60);
    assert.ok(Math.abs(parseFrameRate('60000/1001') - 59.9400599) < 0.001);
    assert.ok(Number.isNaN(parseFrameRate('0/0')));
    assert.ok(Number.isNaN(parseFrameRate('N/A')));

    const volSig = parseVolumedetectOutput(
      '[Parsed_volumedetect_0 @ 0x0] n_samples: 0\n[Parsed_volumedetect_0 @ 0x1] n_samples: 96000\n[Parsed_volumedetect_0 @ 0x1] mean_volume: -15.2 dB\n[Parsed_volumedetect_0 @ 0x1] max_volume: -12.0 dB\n'
    );
    assert.strictEqual(volSig.meanVolumeDb, -15.2);
    assert.strictEqual(volSig.maxVolumeDb, -12.0);
    assert.strictEqual(volSig.nSamples, 96000);

    const volSilence = parseVolumedetectOutput('mean_volume: -inf dB\nmax_volume: -91.0 dB\n');
    assert.strictEqual(volSilence.meanVolumeDb, -Infinity);
    assert.strictEqual(volSilence.maxVolumeDb, -91.0);
    assert.throws(() => parseVolumedetectOutput('no volume metrics here'));

    const ebuMultiFrame = [
      '[Parsed_ebur128_0 @ 0x1] t: 0.4   M: -5.0 S: -5.0     I: -5.0 LUFS     LRA: 0.0 LU',
      '[Parsed_ebur128_0 @ 0x1] Summary:',
      '  Integrated loudness:',
      '    I:         -14.2 LUFS',
      '    Threshold: -24.2 LUFS',
      '  True peak:',
      '    Peak:       -1.1 dBFS',
    ].join('\n');
    const ebuRes = parseEbur128Output(ebuMultiFrame);
    assert.strictEqual(ebuRes.integratedLufs, -14.2);
    assert.strictEqual(ebuRes.truePeakDb, -1.1);

    const ebuSilence = parseEbur128Output(
      'Summary:\n  Integrated loudness:\n    I: -70.0 LUFS\n  True peak:\n    Peak: -inf dBFS\n'
    );
    assert.strictEqual(ebuSilence.integratedLufs, -70.0);
    assert.strictEqual(ebuSilence.truePeakDb, -Infinity);

    const ebuDbtp = parseEbur128Output(
      'Summary:\n  Integrated loudness:\n    I: -13.8 LUFS\n  True peak:\n    Peak: -0.9 dBTP\n'
    );
    assert.strictEqual(ebuDbtp.truePeakDb, -0.9);
    assert.throws(() => parseEbur128Output('Summary:\n  nothing here'));

    // 6. media.mjs: chapters.txt & validateMetadataJson
    const validChapters = '0:00 Intro\n0:10 Stage 2 Laser Trap\n0:20 Final Secret Vault\n';
    const parsedCh = assertValidChaptersTxt(validChapters, {
      minEntries: 3,
      minSpacingSec: 10,
      maxDurationSec: 30,
    });
    assert.strictEqual(parsedCh.length, 3);
    assert.strictEqual(parseChaptersTxt('00:00 Start\n01:02:03 Finale').length, 2);
    assert.throws(() => assertValidChaptersTxt('0:05 Late Start\n0:15 Mid\n0:25 End'));
    assert.throws(() => assertValidChaptersTxt('0:00 Start\n0:20 Jump\n0:10 Back'));
    assert.throws(() =>
      assertValidChaptersTxt('0:00 Start\n0:05 TooClose\n0:15 End', { minSpacingSec: 10 })
    );

    const sampleMeta = {
      episodeId: 'pip_test_01',
      templateId: 'T4_Long10LivesGauntlet',
      format: '16:9',
      resolution: '1920x1080',
      fps: 60,
      durationSec: 30,
      title: 'Pip Survives 10 Lives Planet Gauntlet!',
      titleVariants: ['Pip vs 10 Lives!', 'Can Pip Survive Jupiter?'],
      description: 'Original non-verbal vector animation starring Pip and Vex.',
      chapters: [
        { timeSec: 0, title: 'Moon Bounce' },
        { timeSec: 10, title: 'Mars Trap' },
        { timeSec: 20, title: 'Jupiter Boss' },
      ],
      hashtags: ['#BallVerse', '#Animation', '#Shorts'],
      pinnedComment: 'Which planet was hardest for Pip?',
      generatedAt: '2026-11-22T15:55:00.000Z',
    };
    const metaCheckStr = validateMetadataJson(sampleMeta, { width: 1920, height: 1080, fps: 60 });
    assert.strictEqual(metaCheckStr.valid, true);
    assert.deepStrictEqual(metaCheckStr.resolution, { width: 1920, height: 1080 });

    const metaCheckObj = validateMetadataJson({
      ...sampleMeta,
      resolution: { width: 1920, height: 1080 },
    });
    assert.strictEqual(metaCheckObj.valid, true);

    const metaMissing = { ...sampleMeta };
    delete metaMissing.pinnedComment;
    assert.throws(() => validateMetadataJson(metaMissing), /pinnedComment/);
    const metaNonThrow = validateMetadataJson(metaMissing, { throwOnError: false });
    assert.strictEqual(metaNonThrow.valid, false);
    assert.ok(metaNonThrow.errors.length >= 1);

    // 7. media.mjs: computeRgbaStats & compareRgbaBuffers
    const w = 64;
    const h = 36;
    const rgbaA = Buffer.alloc(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        rgbaA[idx] = (x * 4) & 0xff;
        rgbaA[idx + 1] = (y * 7) & 0xff;
        rgbaA[idx + 2] = 128;
        rgbaA[idx + 3] = 255;
      }
    }
    const statsA = computeRgbaStats({ width: w, height: h, data: rgbaA });
    assert.ok(statsA.uniqueColorSampleCount >= 16);
    assert.ok(statsA.nonBlackRatio > 0.9);
    assert.ok(statsA.stdLuma > 10);
    assert.ok(statsA.bottomRightCornerEdgeRatio < 0.1);

    const rgbaB = Buffer.from(rgbaA);
    assert.strictEqual(compareRgbaBuffers(rgbaA, rgbaB).exactMatch, true);
    assert.strictEqual(compareRgbaBuffers(rgbaA, rgbaB).diffRatio, 0);
    rgbaB[0] = (rgbaB[0] + 50) & 0xff;
    const diffRes = compareRgbaBuffers(rgbaA, rgbaB);
    assert.strictEqual(diffRes.exactMatch, false);
    assert.strictEqual(diffRes.differingPixels, 1);

    // 8. fixtures.mjs: cloneFixture, writeTempFixture, buildFencedAiResponse, original IP checks
    const cloned = cloneFixture('t1-physics-9x16.json', {
      durationSec: 4,
      characters: { hero: { name: 'Kori' } },
    });
    assert.strictEqual(cloned.durationSec, 4);
    assert.strictEqual(cloned.characters.hero.name, 'Kori');
    assert.strictEqual(cloned.characters.villain.name, 'Vex');
    assert.strictEqual(loadFixture('t1-physics-9x16.json').durationSec, 2.5);

    const writtenFixturePath = await writeTempFixture(tmpDir, 'cloned.json', cloned);
    assert.strictEqual(JSON.parse(await fs.readFile(writtenFixturePath, 'utf8')).durationSec, 4);

    const fenced = buildFencedAiResponse(cloned);
    assert.ok(fenced.includes('```json'));
    assert.ok(fenced.includes('"T1_ShortsPhysicsNote"'));

    // Original IP checks must ignore raw JSON key `"seed"` and reject banned names
    assertOriginalIpConfig(cloned);
    assert.throws(
      () => assertOriginalIpConfig(cloneFixture('t1-physics-9x16.json', { characters: { hero: { name: 'Seed' } } })),
      /Original IP violation/i
    );
    assert.throws(
      () => assertOriginalIpMetadata({ ...sampleMeta, title: 'Kevin Escapes SEEDPIT!' }),
      /Original IP violation/i
    );

    // 9. server.mjs: findFreePort, startMockAiServer, apiRequest, rawHttpRequest, consumeSseEvents
    const freePort = await findFreePort();
    assert.ok(Number.isInteger(freePort) && freePort > 0);

    const mockSrv = await startMockAiServer((reqRecord, res) => {
      if (reqRecord.url === '/echo') {
        return { status: 200, body: { ok: true, received: reqRecord.body } };
      }
      if (reqRecord.url === '/sse') {
        res.writeHead(200, {
          'content-type': 'text/event-stream',
          'cache-control': 'no-cache',
          connection: 'keep-alive',
        });
        res.write('event: stage\ndata: {"stage":"rendering_frames"}\n\n');
        res.write('event: progress\ndata: {"percent":50,"currentFrame":75}\n\n');
        res.write('event: completed\ndata: {"status":"completed","percent":100}\n\n');
        res.end();
        return;
      }
      return { status: 403, body: { seenUrl: reqRecord.url } };
    });

    try {
      const echoResp = await apiRequest(mockSrv.url, '/echo', {
        method: 'POST',
        body: { hello: 'ballverse' },
      });
      assert.strictEqual(echoResp.status, 200);
      assert.strictEqual(echoResp.json.received.hello, 'ballverse');

      const traversalPath = '/api/output/../../etc/passwd';
      const rawResp = await rawHttpRequest(mockSrv.url, traversalPath);
      assert.strictEqual(rawResp.status, 403);
      assert.strictEqual(
        rawResp.json.seenUrl,
        traversalPath,
        'rawHttpRequest must transmit literal .. path without client-side normalization'
      );

      const sseEvents = await consumeSseEvents(`${mockSrv.url}/sse`, { timeoutMs: 5000 });
      assert.strictEqual(sseEvents.length, 3);
      assert.strictEqual(sseEvents[0].event, 'stage');
      assert.strictEqual(sseEvents[1].data.percent, 50);
      assert.strictEqual(sseEvents[2].event, 'completed');
    } finally {
      await mockSrv.close();
    }

    // 10. browser.mjs: TEST_IDS frozen 38-key contract (no Playwright browser launch during --self-check)
    const idKeys = Object.keys(TEST_IDS);
    const idValues = Object.values(TEST_IDS);
    assert.strictEqual(Object.isFrozen(TEST_IDS), true, 'TEST_IDS must be frozen');
    assert.strictEqual(idKeys.length, 38, `Expected exactly 38 TEST_IDS, got ${idKeys.length}`);
    assert.strictEqual(new Set(idValues).size, 38, 'All 38 TEST_IDS values must be unique');
  } finally {
    await cleanupTempDir(tmpDir);
  }
}

async function runSelfCheck(strictTiers) {
  const failures = [];
  const logPass = (label, detail) => console.log(`  [PASS] ${label}${detail ? ` — ${detail}` : ''}`);
  const logFail = (label, detail) => {
    failures.push(`${label}: ${detail}`);
    console.error(`  [FAIL] ${label} — ${detail}`);
  };

  console.log('=== BallVerse Studio E2E Self-Check ===\n');

  // 1. node --check on every .mjs under e2e/
  const allMjsFiles = walkFiles(E2E_DIR, (f) => f.endsWith('.mjs'));
  let syntaxFailures = 0;
  for (const filePath of allMjsFiles) {
    const res = spawnSync(process.execPath, ['--check', filePath], { encoding: 'utf8' });
    if (res.status !== 0) {
      syntaxFailures++;
      logFail('Syntax Check', `${path.relative(PROJECT_ROOT, filePath)}: ${res.stderr.trim()}`);
    }
  }
  if (syntaxFailures === 0) {
    logPass('Syntax Check (node --check)', `${allMjsFiles.length} .mjs file(s) passed`);
  }

  // 2. Opaque-box isolation check: ZERO src/ imports in any e2e/**/*.mjs
  const forbiddenSrcSpecifierRe = /(?:^|\/)(?:\.\.\/)*src(?:\/|$)|ballverse-studio\/src(?:\/|$)/;
  let isolationViolations = 0;
  for (const filePath of allMjsFiles) {
    const raw = await fs.readFile(filePath, 'utf8');
    const codeNoComments = stripJsComments(raw, false);
    const specifiers = extractModuleSpecifiers(codeNoComments);
    for (const spec of specifiers) {
      if (forbiddenSrcSpecifierRe.test(spec)) {
        isolationViolations++;
        logFail(
          'Opaque-Box Isolation',
          `${path.relative(PROJECT_ROOT, filePath)} imports forbidden internal path "${spec}"`
        );
      }
    }
  }
  if (isolationViolations === 0) {
    logPass('Opaque-Box Isolation (0 src/ imports)', `verified across ${allMjsFiles.length} file(s)`);
  }

  // 3. Anti-stub scan across e2e/tier*/*.test.mjs
  const tierTestFiles = [1, 2, 3, 4].flatMap((tier) =>
    walkFiles(path.join(E2E_DIR, `tier${tier}`), (f) => f.endsWith('.test.mjs'))
  );
  const stubPatterns = [
    { name: 'vacuous assert.ok(true)', re: /\bassert(?:\.ok)?\s*\(\s*true\s*(?:,|\))/ },
    {
      name: 'vacuous assert.(strict)Equal(true, true)',
      re: /\bassert\.(?:strict)?[Ee]qual\s*\(\s*true\s*,\s*true\s*(?:,|\))/,
    },
    {
      name: 'vacuous assert.(strict)Equal(1, 1)',
      re: /\bassert\.(?:strict)?[Ee]qual\s*\(\s*1\s*,\s*1\s*(?:,|\))/,
    },
    {
      name: 'vacuous assert.deep(Strict)Equal({}, {})',
      re: /\bassert\.deep(?:Strict)?[Ee]qual\s*\(\s*\{\s*\}\s*,\s*\{\s*\}\s*(?:,|\))/,
    },
    { name: 'skipped test', re: /\b(?:test|it|describe)\.skip\s*\(/ },
    { name: 'todo test', re: /\b(?:test|it|describe)\.todo\s*\(/ },
    { name: 'skip/todo option', re: /\{\s*(?:skip|todo)\s*:\s*true\b/ },
    { name: 'not-implemented placeholder', re: /throw\s+new\s+Error\s*\(\s*['"]not implemented/i },
  ];
  const todoCommentRe = /\/\/[^\n]*\b(?:TODO|FIXME)\b|\/\*[\s\S]*?\b(?:TODO|FIXME)\b[\s\S]*?\*\//;

  let stubViolations = 0;
  for (const filePath of tierTestFiles) {
    const raw = await fs.readFile(filePath, 'utf8');
    const codeNoComments = stripJsComments(raw, false);
    for (const { name, re } of stubPatterns) {
      if (re.test(codeNoComments)) {
        stubViolations++;
        logFail('Anti-Stub Scan', `${path.relative(PROJECT_ROOT, filePath)} matched ${name}`);
      }
    }
    if (todoCommentRe.test(raw)) {
      stubViolations++;
      logFail('Anti-Stub Scan', `${path.relative(PROJECT_ROOT, filePath)} contains TODO/FIXME marker`);
    }
  }
  if (stubViolations === 0) {
    logPass('Anti-Stub Hygiene', `0 stub/vacuous patterns across ${tierTestFiles.length} test file(s)`);
  }

  // 4. Fixture schema & original-IP validation (valid + invalid)
  const discoveredValidJson = fsSync.existsSync(FIXTURES_DIR)
    ? fsSync
        .readdirSync(FIXTURES_DIR, { withFileTypes: true })
        .filter((d) => d.isFile() && d.name.endsWith('.json'))
        .map((d) => d.name)
    : [];
  const validToCheck = [...new Set([...VALID_FIXTURE_NAMES, ...discoveredValidJson])].sort();
  let fixtureErrors = 0;

  for (const name of validToCheck) {
    try {
      const cfg = loadFixture(name);
      const res = validateEpisodeConfigFixture(cfg);
      if (!res.valid) {
        fixtureErrors++;
        logFail(
          'Valid Fixture Schema',
          `${name}: ${res.errors.map((e) => `${e.path} ${e.message}`).join('; ')}`
        );
      } else {
        assertOriginalIpConfig(cfg, name);
      }
    } catch (err) {
      fixtureErrors++;
      logFail('Valid Fixture Schema', `${name}: ${err.message}`);
    }
  }

  const expectedInvalidFields = {
    'invalid/invalid-template.json': 'templateId',
    'invalid/invalid-format.json': 'format',
    'invalid/negative-duration.json': 'durationSec',
    'invalid/zero-fps.json': 'fps',
    'invalid/traversal-episode-id.json': 'id',
  };

  for (const relName of INVALID_FIXTURE_NAMES) {
    const fullPath = path.join(FIXTURES_DIR, relName);
    if (!fsSync.existsSync(fullPath)) {
      fixtureErrors++;
      logFail('Invalid Fixture Check', `Missing required negative fixture: ${relName}`);
      continue;
    }
    const rawText = await fs.readFile(fullPath, 'utf8');
    if (relName === 'invalid/malformed-syntax.json') {
      let parsedOk = false;
      try {
        JSON.parse(rawText);
        parsedOk = true;
      } catch {
        // expected SyntaxError
      }
      if (parsedOk) {
        fixtureErrors++;
        logFail('Invalid Fixture Check', `${relName} unexpectedly parsed as valid JSON`);
      }
    } else {
      try {
        const cfg = JSON.parse(rawText);
        const res = validateEpisodeConfigFixture(cfg);
        if (res.valid) {
          fixtureErrors++;
          logFail('Invalid Fixture Check', `${relName} unexpectedly passed schema validation`);
        } else {
          const expectedPath = expectedInvalidFields[relName];
          if (expectedPath && !res.errors.some((e) => e.path === expectedPath)) {
            fixtureErrors++;
            logFail(
              'Invalid Fixture Check',
              `${relName} failed validation but did not report expected field "${expectedPath}"`
            );
          }
        }
      } catch (err) {
        fixtureErrors++;
        logFail('Invalid Fixture Check', `${relName} failed to parse JSON: ${err.message}`);
      }
    }
  }

  if (fixtureErrors === 0) {
    logPass(
      'Canonical & Negative Fixtures',
      `${validToCheck.length} valid fixtures + ${INVALID_FIXTURE_NAMES.length} negative fixtures verified`
    );
  }

  // 5. Pure-Node Helper Self-Tests
  try {
    await runHelperSelfTests();
    logPass(
      'Helper Self-Tests',
      'cli, media, server (loopback HTTP/raw/SSE), browser (38 TEST_IDS), fixtures all verified'
    );
  } catch (err) {
    logFail('Helper Self-Tests', err?.stack || err?.message || String(err));
  }

  // 6. Per-tier test discovery & counts
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0 };
  const fileCounts = { 1: 0, 2: 0, 3: 0, 4: 0 };
  const testCallRe = /(?:^|[^\w.$])(?:test|it)\s*\(/g;

  console.log('\nDiscovered Test Counts:');
  for (const tier of [1, 2, 3, 4]) {
    const files = walkFiles(path.join(E2E_DIR, `tier${tier}`), (f) => f.endsWith('.test.mjs'));
    fileCounts[tier] = files.length;
    for (const filePath of files) {
      const raw = await fs.readFile(filePath, 'utf8');
      const stripped = stripJsComments(raw, true);
      const matches = stripped.match(testCallRe);
      counts[tier] += matches ? matches.length : 0;
    }
    const threshold = TIER_THRESHOLDS[tier];
    console.log(
      `  Tier ${tier}: ${counts[tier]} test(s) across ${fileCounts[tier]} file(s) (gate >= ${threshold})`
    );
  }

  const totalTests = counts[1] + counts[2] + counts[3] + counts[4];
  console.log(`  Total : ${totalTests} test(s)`);

  if (strictTiers) {
    for (const tier of [1, 2, 3, 4]) {
      const threshold = TIER_THRESHOLDS[tier];
      if (counts[tier] < threshold) {
        logFail(
          'Strict Tier Threshold',
          `Tier ${tier} has ${counts[tier]} test(s), required >= ${threshold}`
        );
      }
    }
    if (totalTests < 110) {
      logFail('Strict Tier Threshold', `Total suite has ${totalTests} test(s), required >= 110`);
    }
  }

  console.log('');
  if (failures.length > 0) {
    console.error(`Self-check FAILED with ${failures.length} error(s).`);
    return 1;
  }
  console.log('Self-check PASSED (0 errors).');
  return 0;
}

function runSingleTier(tierNum) {
  const tierDir = path.join(E2E_DIR, `tier${tierNum}`);
  const tierFiles = walkFiles(tierDir, (f) => f.endsWith('.test.mjs'));

  if (tierFiles.length === 0) {
    console.error(`[Tier ${tierNum}] No *.test.mjs files found in ${path.relative(PROJECT_ROOT, tierDir)}`);
    return Promise.resolve({ tier: tierNum, exitCode: 1, fileCount: 0, durationMs: 0 });
  }

  console.log(`\n=== Running Tier ${tierNum} (${tierFiles.length} file(s), sequential) ===`);
  const startTime = Date.now();

  return new Promise((resolve) => {
    const child = spawn(
      process.execPath,
      ['--test', '--test-concurrency=1', '--test-reporter=spec', ...tierFiles],
      {
        cwd: PROJECT_ROOT,
        stdio: 'inherit',
        env: process.env,
      }
    );

    const forwardSigint = () => {
      try {
        child.kill('SIGINT');
      } catch {
        // ignore
      }
    };
    const forwardSigterm = () => {
      try {
        child.kill('SIGTERM');
      } catch {
        // ignore
      }
    };

    process.on('SIGINT', forwardSigint);
    process.on('SIGTERM', forwardSigterm);

    child.on('exit', (code, signal) => {
      process.off('SIGINT', forwardSigint);
      process.off('SIGTERM', forwardSigterm);
      const exitCode = signal ? 1 : (code ?? 1);
      resolve({
        tier: tierNum,
        exitCode,
        fileCount: tierFiles.length,
        durationMs: Date.now() - startTime,
      });
    });

    child.on('error', (err) => {
      process.off('SIGINT', forwardSigint);
      process.off('SIGTERM', forwardSigterm);
      console.error(`[Tier ${tierNum}] Failed to spawn node --test: ${err.message}`);
      resolve({
        tier: tierNum,
        exitCode: 1,
        fileCount: tierFiles.length,
        durationMs: Date.now() - startTime,
      });
    });
  });
}

async function main() {
  const { opts, error } = parseArgs(process.argv.slice(2));
  if (error) {
    console.error(`Error: ${error}\n`);
    console.error(USAGE);
    process.exit(2);
  }

  if (opts.help) {
    console.log(USAGE);
    process.exit(0);
  }

  if (opts.selfCheck) {
    const code = await runSelfCheck(opts.strictTiers);
    if (code !== 0 || opts.tiers.length === 0) {
      process.exit(code);
    }
  }

  const results = [];
  for (const tierNum of opts.tiers) {
    const res = await runSingleTier(tierNum);
    results.push(res);
  }

  console.log('\n=== E2E Execution Summary ===');
  let overallExit = 0;
  for (const r of results) {
    const status = r.exitCode === 0 ? 'PASS' : 'FAIL';
    if (r.exitCode !== 0) overallExit = 1;
    console.log(
      `  Tier ${r.tier}: ${status} (${r.fileCount} file(s), ${(r.durationMs / 1000).toFixed(2)}s)`
    );
  }

  process.exit(overallExit);
}

main().catch((err) => {
  console.error(err?.stack || err?.message || String(err));
  process.exit(1);
});
