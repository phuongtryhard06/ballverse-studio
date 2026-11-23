import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execCommand } from './cli.mjs';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const SAFE_SLUG_RE = /^[a-zA-Z0-9_-]+$/;
const VALID_TEMPLATE_IDS = new Set([
  'T1_ShortsPhysicsNote',
  'T2_ShortsMultiplier',
  'T3_ShortsDrama3Part',
  'T4_Long10LivesGauntlet',
  'T5_Long12StagesHeist',
  'T6_LongSizeComparison',
  'T7_Long100DoorsEscape',
  'T8_LongEvolutionTournament',
  'T9_LongStoryAdventureMovie',
  'T10_LongVsBossRush',
]);
const VALID_FORMATS = new Set(['9:16', '16:9']);

function toFiniteNumber(value) {
  if (value === null || value === undefined || value === '' || value === 'N/A') return NaN;
  const num = Number(value);
  return Number.isFinite(num) ? num : NaN;
}

function parseDbToken(token) {
  if (typeof token !== 'string') return NaN;
  const lower = token.trim().toLowerCase();
  if (lower === '-inf' || lower === '-infinity') return -Infinity;
  if (lower === '+inf' || lower === 'inf' || lower === 'infinity') return Infinity;
  return Number(lower);
}

/**
 * Parses ffprobe frame rate strings such as "60/1", "60000/1001", or numeric strings.
 * Returns NaN on invalid or zero-denominator rates.
 *
 * @param {string|number|null|undefined} rateStr
 * @returns {number}
 */
export function parseFrameRate(rateStr) {
  if (typeof rateStr === 'number') {
    return Number.isFinite(rateStr) && rateStr > 0 ? rateStr : NaN;
  }
  if (typeof rateStr !== 'string') return NaN;
  const trimmed = rateStr.trim();
  if (!trimmed || trimmed === 'N/A') return NaN;
  if (trimmed.includes('/')) {
    const parts = trimmed.split('/');
    if (parts.length !== 2) return NaN;
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0 || num < 0) return NaN;
    return num / den;
  }
  const value = Number(trimmed);
  return Number.isFinite(value) && value >= 0 ? value : NaN;
}

/**
 * Probes a media file via ffprobe and returns normalized video, audio, and container metadata.
 *
 * @param {string} filePath
 * @returns {Promise<{video: object|null, audio: object|null, format: object, raw: object}>}
 */
export async function probeMedia(filePath) {
  const res = await execCommand('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'format=filename,nb_streams,format_name,duration,size,bit_rate:stream=index,codec_type,codec_name,profile,pix_fmt,width,height,r_frame_rate,avg_frame_rate,nb_frames,duration,sample_rate,channels,channel_layout,bit_rate',
    '-of',
    'json',
    filePath,
  ]);

  if (res.code !== 0) {
    throw new Error(`ffprobe failed (exit ${res.code}) for "${filePath}": ${res.stderr.trim()}`);
  }

  let raw;
  try {
    raw = JSON.parse(res.stdout);
  } catch (err) {
    throw new Error(`ffprobe returned invalid JSON for "${filePath}": ${err.message}`);
  }

  const streams = Array.isArray(raw.streams) ? raw.streams : [];
  const rawVideo = streams.find((s) => s.codec_type === 'video') || null;
  const rawAudio = streams.find((s) => s.codec_type === 'audio') || null;
  const rawFormat = raw.format || {};

  const video = rawVideo
    ? {
        ...rawVideo,
        width: toFiniteNumber(rawVideo.width),
        height: toFiniteNumber(rawVideo.height),
        rFps: parseFrameRate(rawVideo.r_frame_rate),
        avgFps: parseFrameRate(rawVideo.avg_frame_rate),
        fps: parseFrameRate(rawVideo.avg_frame_rate || rawVideo.r_frame_rate),
        nbFrames: toFiniteNumber(rawVideo.nb_frames),
        durationSec: toFiniteNumber(rawVideo.duration),
        bitRate: toFiniteNumber(rawVideo.bit_rate),
      }
    : null;

  const audio = rawAudio
    ? {
        ...rawAudio,
        sampleRate: toFiniteNumber(rawAudio.sample_rate),
        channels: toFiniteNumber(rawAudio.channels),
        durationSec: toFiniteNumber(rawAudio.duration),
        bitRate: toFiniteNumber(rawAudio.bit_rate),
      }
    : null;

  const format = {
    ...rawFormat,
    durationSec: toFiniteNumber(rawFormat.duration ?? rawVideo?.duration ?? rawAudio?.duration),
    sizeBytes: toFiniteNumber(rawFormat.size),
    bitRate: toFiniteNumber(rawFormat.bit_rate),
    nbStreams: toFiniteNumber(rawFormat.nb_streams),
  };

  return { video, audio, format, raw };
}

/**
 * Pure-Node ISO BMFF / MP4 top-level box scanner verifying +faststart (moov before mdat).
 * Supports 32-bit, 64-bit extended (size === 1), and EOF-terminated (size === 0) boxes via
 * file-handle seeking without reading large mdat payloads into memory.
 *
 * @param {string} mp4Path
 * @returns {Promise<{boxes: Array<{type: string, offset: number, size: number, headerSize: number}>, hasFtyp: boolean, hasMoov: boolean, hasMdat: boolean, moovOffset: number, mdatOffset: number, faststart: boolean}>}
 */
export async function checkMp4Faststart(mp4Path) {
  const fh = await fs.open(mp4Path, 'r');
  try {
    const stat = await fh.stat();
    const fileSize = stat.size;
    if (fileSize < 8) {
      throw new Error(`Invalid MP4 file "${mp4Path}": too small (${fileSize} bytes)`);
    }

    const boxes = [];
    const header = Buffer.alloc(16);
    let offset = 0;

    while (offset < fileSize) {
      const remaining = fileSize - offset;
      if (remaining < 8) {
        throw new Error(
          `Truncated MP4 box header in "${mp4Path}" at offset ${offset} (${remaining} trailing bytes)`
        );
      }

      const toRead = Math.min(16, remaining);
      const { bytesRead } = await fh.read(header, 0, toRead, offset);
      if (bytesRead < 8) {
        throw new Error(`Short read parsing MP4 box header at offset ${offset} in "${mp4Path}"`);
      }

      const size32 = header.readUInt32BE(0);
      for (let i = 4; i < 8; i++) {
        const b = header[i];
        if (b < 0x20 || b > 0x7e) {
          throw new Error(
            `Invalid MP4 box type bytes at offset ${offset} in "${mp4Path}": ${header.subarray(4, 8).toString('hex')}`
          );
        }
      }
      const type = header.subarray(4, 8).toString('ascii');

      let boxSize;
      let headerSize;
      if (size32 === 0) {
        boxSize = remaining;
        headerSize = 8;
      } else if (size32 === 1) {
        if (bytesRead < 16 || remaining < 16) {
          throw new Error(
            `Truncated 64-bit MP4 box "${type}" header at offset ${offset} in "${mp4Path}"`
          );
        }
        const size64 = header.readBigUInt64BE(8);
        if (size64 < 16n || size64 > BigInt(remaining) || size64 > BigInt(Number.MAX_SAFE_INTEGER)) {
          throw new Error(
            `Invalid 64-bit MP4 box size (${size64}) for "${type}" at offset ${offset} in "${mp4Path}"`
          );
        }
        boxSize = Number(size64);
        headerSize = 16;
      } else if (size32 >= 8) {
        boxSize = size32;
        headerSize = 8;
      } else {
        throw new Error(
          `Invalid MP4 box size ${size32} for "${type}" at offset ${offset} in "${mp4Path}"`
        );
      }

      if (boxSize <= 0 || offset + boxSize > fileSize) {
        throw new Error(
          `Truncated MP4 box "${type}" at offset ${offset} in "${mp4Path}": extends to ${offset + boxSize} > ${fileSize}`
        );
      }

      boxes.push({ type, offset, size: boxSize, headerSize });
      offset += boxSize;
    }

    const ftyp = boxes.find((b) => b.type === 'ftyp') || null;
    const moov = boxes.find((b) => b.type === 'moov') || null;
    const mdat = boxes.find((b) => b.type === 'mdat') || null;

    return {
      boxes,
      hasFtyp: Boolean(ftyp),
      hasMoov: Boolean(moov),
      hasMdat: Boolean(mdat),
      moovOffset: moov ? moov.offset : -1,
      mdatOffset: mdat ? mdat.offset : -1,
      faststart: Boolean(moov && mdat && moov.offset < mdat.offset),
    };
  } finally {
    await fh.close();
  }
}

/**
 * Parses FFmpeg `volumedetect` filter stderr output.
 * Supports negative/positive floats and `-inf`.
 *
 * @param {string} stderr
 * @returns {{meanVolumeDb: number, maxVolumeDb: number, nSamples: number|null}}
 */
export function parseVolumedetectOutput(stderr) {
  if (typeof stderr !== 'string') {
    throw new Error('parseVolumedetectOutput expects stderr string');
  }
  const meanMatches = [...stderr.matchAll(/mean_volume:\s*([+-]?\d+(?:\.\d+)?|-inf)\s*dB/gi)];
  const maxMatches = [...stderr.matchAll(/max_volume:\s*([+-]?\d+(?:\.\d+)?|-inf)\s*dB/gi)];
  const sampleMatches = [...stderr.matchAll(/n_samples:\s*(\d+)/gi)];

  const meanMatch = meanMatches.at(-1);
  const maxMatch = maxMatches.at(-1);
  const samplesMatch = sampleMatches.at(-1);

  if (!meanMatch || !maxMatch) {
    throw new Error(
      `Failed to parse volumedetect output (mean_volume/max_volume missing). Tail: ${stderr.slice(-400)}`
    );
  }

  return {
    meanVolumeDb: parseDbToken(meanMatch[1]),
    maxVolumeDb: parseDbToken(maxMatch[1]),
    nSamples: samplesMatch ? Number(samplesMatch[1]) : null,
  };
}

/**
 * Runs FFmpeg `volumedetect` against the audio track of a media file.
 *
 * @param {string} mp4Path
 * @returns {Promise<{meanVolumeDb: number, maxVolumeDb: number, nSamples: number|null}>}
 */
export async function analyzeVolume(mp4Path) {
  const res = await execCommand('ffmpeg', [
    '-hide_banner',
    '-nostats',
    '-v',
    'info',
    '-i',
    mp4Path,
    '-vn',
    '-af',
    'volumedetect',
    '-f',
    'null',
    '-',
  ]);

  if (res.code !== 0) {
    throw new Error(`ffmpeg volumedetect failed (exit ${res.code}) for "${mp4Path}": ${res.stderr.trim()}`);
  }
  return parseVolumedetectOutput(res.stderr);
}

/**
 * Parses FFmpeg `ebur128=peak=true:framelog=quiet` stderr output.
 * Slices from the final `Summary:` header to ignore per-frame logs, and handles
 * both `dBFS` (actual FFmpeg output) and `dBTP` units as well as `-inf`.
 *
 * @param {string} stderr
 * @returns {{integratedLufs: number, truePeakDb: number}}
 */
export function parseEbur128Output(stderr) {
  if (typeof stderr !== 'string') {
    throw new Error('parseEbur128Output expects stderr string');
  }

  const summaryIdx = stderr.lastIndexOf('Summary:');
  const section = summaryIdx >= 0 ? stderr.slice(summaryIdx) : stderr;

  const iMatch =
    section.match(/Integrated loudness:[\s\S]*?\bI:\s*([+-]?\d+(?:\.\d+)?|-inf)\s*LUFS/i) ||
    section.match(/^\s*I:\s*([+-]?\d+(?:\.\d+)?|-inf)\s*LUFS/im);
  const peakMatch =
    section.match(/True peak:[\s\S]*?\bPeak:\s*([+-]?\d+(?:\.\d+)?|-inf)\s*dB(?:FS|TP)?/i) ||
    section.match(/^\s*Peak:\s*([+-]?\d+(?:\.\d+)?|-inf)\s*dB(?:FS|TP)?/im);

  if (!iMatch || !peakMatch) {
    throw new Error(
      `Failed to parse ebur128 Summary output (I/Peak missing). Tail: ${stderr.slice(-500)}`
    );
  }

  return {
    integratedLufs: parseDbToken(iMatch[1]),
    truePeakDb: parseDbToken(peakMatch[1]),
  };
}

/**
 * Runs FFmpeg EBU R128 loudness and true-peak measurement against the audio track.
 *
 * @param {string} mp4Path
 * @returns {Promise<{integratedLufs: number, truePeakDb: number}>}
 */
export async function analyzeLoudness(mp4Path) {
  const res = await execCommand('ffmpeg', [
    '-hide_banner',
    '-nostats',
    '-v',
    'info',
    '-i',
    mp4Path,
    '-vn',
    '-af',
    'ebur128=peak=true:framelog=quiet',
    '-f',
    'null',
    '-',
  ]);

  if (res.code !== 0) {
    throw new Error(`ffmpeg ebur128 failed (exit ${res.code}) for "${mp4Path}": ${res.stderr.trim()}`);
  }
  return parseEbur128Output(res.stderr);
}

/**
 * Verifies a rendered MP4 against BallVerse Studio production video/audio/container contracts.
 *
 * @param {string} mp4Path
 * @param {object} [options={}]
 * @param {number} [options.width]
 * @param {number} [options.height]
 * @param {number} [options.fps=60]
 * @param {number} [options.minDurationSec]
 * @param {number} [options.maxDurationSec]
 * @param {boolean} [options.expectSilent=false]
 * @param {boolean} [options.requireFaststart=true]
 * @param {boolean} [options.checkAudioVolume=true]
 * @param {number[]} [options.allowedSampleRates=[44100, 48000]]
 * @returns {Promise<{probe: object, faststart: object, volume: object|null}>}
 */
export async function assertValidVideoMp4(mp4Path, options = {}) {
  const {
    width,
    height,
    fps = 60,
    minDurationSec,
    maxDurationSec,
    expectSilent = false,
    requireFaststart = true,
    checkAudioVolume = true,
    allowedSampleRates = [44100, 48000],
  } = options;

  const probe = await probeMedia(mp4Path);
  const faststart = await checkMp4Faststart(mp4Path);

  assert.ok(probe.video, `Expected video stream in ${mp4Path}`);
  assert.strictEqual(probe.video.codec_name, 'h264', `Expected H.264 video codec in ${mp4Path}`);
  assert.strictEqual(probe.video.pix_fmt, 'yuv420p', `Expected yuv420p pixel format in ${mp4Path}`);

  if (width !== undefined) {
    assert.strictEqual(probe.video.width, width, `Expected width ${width} in ${mp4Path}`);
  } else {
    assert.ok(
      Number.isInteger(probe.video.width) && probe.video.width > 0 && probe.video.width % 2 === 0,
      `Expected positive even video width in ${mp4Path}, got ${probe.video.width}`
    );
  }

  if (height !== undefined) {
    assert.strictEqual(probe.video.height, height, `Expected height ${height} in ${mp4Path}`);
  } else {
    assert.ok(
      Number.isInteger(probe.video.height) && probe.video.height > 0 && probe.video.height % 2 === 0,
      `Expected positive even video height in ${mp4Path}, got ${probe.video.height}`
    );
  }

  if (fps !== undefined && fps !== null) {
    assert.strictEqual(
      probe.video.r_frame_rate,
      `${fps}/1`,
      `Expected r_frame_rate ${fps}/1 in ${mp4Path}, got ${probe.video.r_frame_rate}`
    );
    assert.ok(
      Number.isFinite(probe.video.avgFps) &&
        probe.video.avgFps >= fps - 0.1 &&
        probe.video.avgFps <= fps + 0.1,
      `Expected avg_frame_rate within [${fps - 0.1}, ${fps + 0.1}] in ${mp4Path}, got ${probe.video.avg_frame_rate} (${probe.video.avgFps})`
    );
  }

  assert.ok(faststart.hasFtyp, `Expected ftyp MP4 box in ${mp4Path}`);
  assert.ok(faststart.hasMoov, `Expected moov MP4 box in ${mp4Path}`);
  assert.ok(faststart.hasMdat, `Expected mdat MP4 box in ${mp4Path}`);
  if (requireFaststart) {
    assert.strictEqual(
      faststart.faststart,
      true,
      `Expected MP4 +faststart (moov before mdat) in ${mp4Path}, got moovOffset=${faststart.moovOffset}, mdatOffset=${faststart.mdatOffset}`
    );
  }

  assert.ok(probe.audio, `Expected stereo AAC audio stream in ${mp4Path}`);
  assert.strictEqual(probe.audio.codec_name, 'aac', `Expected AAC audio codec in ${mp4Path}`);
  assert.strictEqual(probe.audio.channels, 2, `Expected 2-channel stereo audio in ${mp4Path}`);
  assert.ok(
    allowedSampleRates.includes(probe.audio.sampleRate),
    `Expected audio sample_rate in [${allowedSampleRates.join(', ')}] in ${mp4Path}, got ${probe.audio.sampleRate}`
  );

  const durationSec = probe.format.durationSec;
  assert.ok(
    Number.isFinite(durationSec) && durationSec > 0,
    `Expected positive duration in ${mp4Path}, got ${durationSec}`
  );
  if (minDurationSec !== undefined) {
    assert.ok(
      durationSec >= minDurationSec,
      `Expected duration >= ${minDurationSec}s in ${mp4Path}, got ${durationSec}s`
    );
  }
  if (maxDurationSec !== undefined) {
    assert.ok(
      durationSec <= maxDurationSec,
      `Expected duration <= ${maxDurationSec}s in ${mp4Path}, got ${durationSec}s`
    );
  }

  let volume = null;
  if (checkAudioVolume) {
    volume = await analyzeVolume(mp4Path);
    if (expectSilent) {
      assert.ok(
        volume.maxVolumeDb <= -55,
        `Expected silent audio track (maxVolumeDb <= -55) in ${mp4Path}, got ${volume.maxVolumeDb} dB`
      );
    } else {
      assert.ok(
        volume.maxVolumeDb > -55,
        `Expected non-silent audio track (maxVolumeDb > -55) in ${mp4Path}, got ${volume.maxVolumeDb} dB`
      );
    }
  }

  return { probe, faststart, volume };
}

/**
 * Pure-Node PNG header and IHDR chunk validator.
 *
 * @param {string} pngPath
 * @returns {Promise<{width: number, height: number, bitDepth: number, colorType: number, bytes: number}>}
 */
export async function inspectPng(pngPath) {
  const fh = await fs.open(pngPath, 'r');
  try {
    const stat = await fh.stat();
    const bytes = stat.size;
    if (bytes < 33) {
      throw new Error(`Invalid PNG "${pngPath}": file too small (${bytes} bytes)`);
    }

    const buf = Buffer.alloc(33);
    const { bytesRead } = await fh.read(buf, 0, 33, 0);
    if (bytesRead < 33) {
      throw new Error(`Short read inspecting PNG header for "${pngPath}"`);
    }

    if (!buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
      throw new Error(
        `Invalid PNG signature in "${pngPath}": ${buf.subarray(0, 8).toString('hex')}`
      );
    }

    const ihdrLen = buf.readUInt32BE(8);
    const chunkType = buf.subarray(12, 16).toString('ascii');
    if (ihdrLen !== 13 || chunkType !== 'IHDR') {
      throw new Error(
        `Invalid PNG IHDR chunk in "${pngPath}": type="${chunkType}", length=${ihdrLen}`
      );
    }

    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    const bitDepth = buf[24];
    const colorType = buf[25];

    if (width <= 0 || height <= 0) {
      throw new Error(`Invalid PNG dimensions (${width}x${height}) in "${pngPath}"`);
    }

    return { width, height, bitDepth, colorType, bytes };
  } finally {
    await fh.close();
  }
}

/**
 * Asserts a YouTube thumbnail PNG matches 1280x720 and 10 KB..2 MB bounds.
 *
 * @param {string} pngPath
 * @param {object} [options={}]
 * @returns {Promise<{width: number, height: number, bitDepth: number, colorType: number, bytes: number}>}
 */
export async function assertValidThumbnailPng(pngPath, options = {}) {
  const {
    width = 1280,
    height = 720,
    minBytes = 10 * 1024,
    maxBytes = 2 * 1024 * 1024,
  } = options;

  const info = await inspectPng(pngPath);
  assert.strictEqual(info.width, width, `Expected thumbnail width ${width} in ${pngPath}`);
  assert.strictEqual(info.height, height, `Expected thumbnail height ${height} in ${pngPath}`);
  assert.ok(
    info.bytes >= minBytes,
    `Expected thumbnail size >= ${minBytes} bytes in ${pngPath}, got ${info.bytes}`
  );
  assert.ok(
    info.bytes <= maxBytes,
    `Expected thumbnail size <= ${maxBytes} bytes in ${pngPath}, got ${info.bytes}`
  );
  return info;
}

/**
 * Extracts a single video frame at `timeSec` into raw RGBA bytes via FFmpeg.
 *
 * @param {string} mp4Path
 * @param {number} [timeSec=0]
 * @param {number} [width]
 * @param {number} [height]
 * @returns {Promise<{width: number, height: number, data: Buffer}>}
 */
export async function extractVideoFrameRgba(mp4Path, timeSec = 0, width, height) {
  let targetW = width;
  let targetH = height;
  if (targetW === undefined || targetH === undefined) {
    const probe = await probeMedia(mp4Path);
    assert.ok(probe.video, `Cannot extract frame: no video stream in ${mp4Path}`);
    targetW = probe.video.width;
    targetH = probe.video.height;
  }

  const expectedBytes = targetW * targetH * 4;
  const maxBytes = Math.max(64 * 1024 * 1024, expectedBytes + 1024 * 1024);

  const res = await execCommand(
    'ffmpeg',
    [
      '-hide_banner',
      '-v',
      'error',
      '-ss',
      String(Math.max(0, timeSec)),
      '-i',
      mp4Path,
      '-frames:v',
      '1',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      'pipe:1',
    ],
    { encoding: 'buffer', maxBytes }
  );

  if (res.code !== 0) {
    throw new Error(
      `ffmpeg frame extraction failed (exit ${res.code}) at t=${timeSec}s for "${mp4Path}": ${res.stderr.trim()}`
    );
  }
  assert.strictEqual(
    res.stdoutBuffer.length,
    expectedBytes,
    `Expected ${expectedBytes} RGBA bytes (${targetW}x${targetH}) at t=${timeSec}s in "${mp4Path}", got ${res.stdoutBuffer.length}`
  );

  return { width: targetW, height: targetH, data: res.stdoutBuffer };
}

/**
 * Decodes a PNG file into raw RGBA bytes via FFmpeg.
 *
 * @param {string} pngPath
 * @returns {Promise<{width: number, height: number, data: Buffer}>}
 */
export async function decodePngToRgba(pngPath) {
  const { width, height } = await inspectPng(pngPath);
  const expectedBytes = width * height * 4;
  const maxBytes = Math.max(64 * 1024 * 1024, expectedBytes + 1024 * 1024);

  const res = await execCommand(
    'ffmpeg',
    [
      '-hide_banner',
      '-v',
      'error',
      '-i',
      pngPath,
      '-frames:v',
      '1',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      'pipe:1',
    ],
    { encoding: 'buffer', maxBytes }
  );

  if (res.code !== 0) {
    throw new Error(`ffmpeg PNG decode failed (exit ${res.code}) for "${pngPath}": ${res.stderr.trim()}`);
  }
  assert.strictEqual(
    res.stdoutBuffer.length,
    expectedBytes,
    `Expected ${expectedBytes} RGBA bytes (${width}x${height}) decoding "${pngPath}", got ${res.stdoutBuffer.length}`
  );

  return { width, height, data: res.stdoutBuffer };
}

/**
 * Decodes the audio track of a media file to signed 16-bit little-endian interleaved PCM.
 *
 * @param {string} mp4Path
 * @param {object} [options={}]
 * @returns {Promise<{sampleRate: number, channels: number, data: Buffer}>}
 */
export async function extractAudioPcmBuffer(mp4Path, options = {}) {
  const { sampleRate = 48000, channels = 2, maxBytes = 64 * 1024 * 1024 } = options;

  const res = await execCommand(
    'ffmpeg',
    [
      '-hide_banner',
      '-v',
      'error',
      '-i',
      mp4Path,
      '-vn',
      '-acodec',
      'pcm_s16le',
      '-ar',
      String(sampleRate),
      '-ac',
      String(channels),
      '-f',
      's16le',
      'pipe:1',
    ],
    { encoding: 'buffer', maxBytes }
  );

  if (res.code !== 0) {
    throw new Error(
      `ffmpeg PCM audio extraction failed (exit ${res.code}) for "${mp4Path}": ${res.stderr.trim()}`
    );
  }
  if (res.stdoutBuffer.length === 0) {
    throw new Error(`ffmpeg PCM audio extraction returned 0 bytes for "${mp4Path}"`);
  }

  return { sampleRate, channels, data: res.stdoutBuffer };
}

/**
 * Computes color richness, non-black coverage, luma mean/std, and bottom-right YouTube
 * duration-pill corner gradient edge density over an RGBA image buffer.
 *
 * @param {{width: number, height: number, data: Buffer|Uint8Array}} rgba
 * @returns {{width: number, height: number, totalPixels: number, uniqueColorSampleCount: number, nonBlackRatio: number, meanLuma: number, stdLuma: number, bottomRightCornerEdgeRatio: number}}
 */
export function computeRgbaStats(rgba) {
  const { width, height, data } = rgba || {};
  if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) {
    throw new Error(`Invalid RGBA dimensions: ${width}x${height}`);
  }
  const totalPixels = width * height;
  if (!(Buffer.isBuffer(data) || data instanceof Uint8Array) || data.length < totalPixels * 4) {
    throw new Error(
      `Invalid RGBA buffer length: expected >= ${totalPixels * 4}, got ${data?.length}`
    );
  }

  const step = totalPixels <= 65536 ? 1 : Math.max(1, Math.floor(Math.sqrt(totalPixels / 16384)));
  const uniqueColors = new Set();
  let sampled = 0;
  let nonBlack = 0;
  let lumaSum = 0;
  let lumaSqSum = 0;

  for (let y = 0; y < height; y += step) {
    const rowOffset = y * width * 4;
    for (let x = 0; x < width; x += step) {
      const idx = rowOffset + x * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      const bucket = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      uniqueColors.add(bucket);

      if (r > 12 || g > 12 || b > 12) nonBlack++;

      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      lumaSum += luma;
      lumaSqSum += luma * luma;
      sampled++;
    }
  }

  const meanLuma = sampled > 0 ? lumaSum / sampled : 0;
  const variance = sampled > 0 ? Math.max(0, lumaSqSum / sampled - meanLuma * meanLuma) : 0;
  const stdLuma = Math.sqrt(variance);
  const nonBlackRatio = sampled > 0 ? nonBlack / sampled : 0;

  // YouTube duration pill bottom-right corner scaled proportionally from 1280x720 (220x90)
  const cornerW = Math.max(2, Math.round((width * 220) / 1280));
  const cornerH = Math.max(2, Math.round((height * 90) / 720));
  const x0 = Math.max(0, width - cornerW);
  const y0 = Math.max(0, height - cornerH);

  let cornerComparisons = 0;
  let edgePixels = 0;
  const lumaAt = (px, py) => {
    const idx = (py * width + px) * 4;
    return 0.2126 * data[idx] + 0.7152 * data[idx + 1] + 0.0722 * data[idx + 2];
  };

  for (let y = y0; y < height - 1; y++) {
    for (let x = x0; x < width - 1; x++) {
      const c = lumaAt(x, y);
      const gx = Math.abs(lumaAt(x + 1, y) - c);
      const gy = Math.abs(lumaAt(x, y + 1) - c);
      if (gx + gy > 28) edgePixels++;
      cornerComparisons++;
    }
  }

  const bottomRightCornerEdgeRatio = cornerComparisons > 0 ? edgePixels / cornerComparisons : 0;

  return {
    width,
    height,
    totalPixels,
    uniqueColorSampleCount: uniqueColors.size,
    nonBlackRatio,
    meanLuma,
    stdLuma,
    bottomRightCornerEdgeRatio,
  };
}

/**
 * Compares two equal-length RGBA buffers (or `{ data }` RGBA frames) pixel-by-pixel.
 *
 * @param {Buffer|Uint8Array|{data: Buffer|Uint8Array}} bufA
 * @param {Buffer|Uint8Array|{data: Buffer|Uint8Array}} bufB
 * @returns {{exactMatch: boolean, differingPixels: number, totalPixels: number, meanAbsDiff: number, diffRatio: number}}
 */
export function compareRgbaBuffers(bufA, bufB) {
  const a = Buffer.isBuffer(bufA) || bufA instanceof Uint8Array ? bufA : bufA?.data;
  const b = Buffer.isBuffer(bufB) || bufB instanceof Uint8Array ? bufB : bufB?.data;

  if (!(Buffer.isBuffer(a) || a instanceof Uint8Array) || !(Buffer.isBuffer(b) || b instanceof Uint8Array)) {
    throw new Error('compareRgbaBuffers expects two RGBA Buffer/Uint8Array inputs');
  }
  if (a.length !== b.length || a.length === 0 || a.length % 4 !== 0) {
    throw new Error(
      `compareRgbaBuffers length mismatch or invalid RGBA byte length: ${a.length} vs ${b.length}`
    );
  }

  const totalPixels = a.length / 4;
  let differingPixels = 0;
  let sumAbsDiff = 0;

  for (let i = 0; i < a.length; i += 4) {
    const dr = Math.abs(a[i] - b[i]);
    const dg = Math.abs(a[i + 1] - b[i + 1]);
    const db = Math.abs(a[i + 2] - b[i + 2]);
    const da = Math.abs(a[i + 3] - b[i + 3]);
    if (dr !== 0 || dg !== 0 || db !== 0 || da !== 0) {
      differingPixels++;
      sumAbsDiff += dr + dg + db + da;
    }
  }

  return {
    exactMatch: differingPixels === 0,
    differingPixels,
    totalPixels,
    meanAbsDiff: sumAbsDiff / a.length,
    diffRatio: differingPixels / totalPixels,
  };
}

/**
 * Pure-Node RIFF/WAVE 16-bit PCM synthetic sine-wave audio writer.
 *
 * @param {string} filePath
 * @param {object} [options={}]
 * @param {number} [options.freqHz=440]
 * @param {number} [options.durationSec=0.5]
 * @param {number} [options.sampleRate=48000]
 * @param {number} [options.channels=2]
 * @param {number} [options.amplitude=0.4]
 * @returns {Promise<{filePath: string, bytes: number, numFrames: number, sampleRate: number, channels: number, durationSec: number}>}
 */
export async function writeSyntheticWav(filePath, options = {}) {
  const {
    freqHz = 440,
    durationSec = 0.5,
    sampleRate = 48000,
    channels = 2,
    amplitude = 0.4,
  } = options;

  const bitsPerSample = 16;
  const blockAlign = channels * (bitsPerSample / 8);
  const byteRate = sampleRate * blockAlign;
  const numFrames = Math.max(1, Math.round(durationSec * sampleRate));
  const dataSize = numFrames * blockAlign;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16); // PCM fmt chunk size
  buf.writeUInt16LE(1, 20); // PCM format = 1
  buf.writeUInt16LE(channels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(byteRate, 28);
  buf.writeUInt16LE(blockAlign, 32);
  buf.writeUInt16LE(bitsPerSample, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(dataSize, 40);

  const clampedAmp = Math.max(0, Math.min(1, amplitude));
  const fadeFrames = numFrames > sampleRate * 0.02 ? Math.round(sampleRate * 0.005) : 0;

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    let env = 1;
    if (fadeFrames > 0) {
      if (i < fadeFrames) env = i / fadeFrames;
      else if (i >= numFrames - fadeFrames) env = (numFrames - 1 - i) / fadeFrames;
    }
    const raw = Math.sin((2 * Math.PI * freqHz * i) / sampleRate) * clampedAmp * env * 32767;
    const sample = Math.max(-32768, Math.min(32767, Math.round(raw)));
    for (let ch = 0; ch < channels; ch++) {
      buf.writeInt16LE(sample, offset);
      offset += 2;
    }
  }

  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, buf);

  return {
    filePath,
    bytes: buf.length,
    numFrames,
    sampleRate,
    channels,
    durationSec: numFrames / sampleRate,
  };
}

/**
 * Parses YouTube-formatted chapters.txt lines (`0:00 Title`, `00:00 Title`, or `H:MM:SS Title`).
 *
 * @param {string} text
 * @returns {Array<{lineNumber: number, timestamp: string, timeSec: number, title: string}>}
 */
export function parseChaptersTxt(text) {
  if (typeof text !== 'string') {
    throw new Error('parseChaptersTxt expects a string');
  }
  const lines = text.split(/\r?\n/);
  const entries = [];

  for (let idx = 0; idx < lines.length; idx++) {
    const trimmed = lines[idx].trim();
    if (!trimmed) continue;

    const match = trimmed.match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\s+(.+)$/);
    if (!match) {
      throw new Error(`Invalid chapters.txt line ${idx + 1}: "${trimmed}"`);
    }

    const hours = match[1] !== undefined ? Number(match[1]) : 0;
    const minutes = Number(match[2]);
    const seconds = Number(match[3]);
    const title = match[4].trim();

    if (seconds >= 60 || (match[1] !== undefined && minutes >= 60)) {
      throw new Error(`Invalid chapter timestamp on line ${idx + 1}: "${trimmed}"`);
    }
    if (!title) {
      throw new Error(`Missing chapter title on line ${idx + 1}`);
    }

    const timestamp =
      match[1] !== undefined
        ? `${match[1]}:${match[2]}:${match[3]}`
        : `${match[2]}:${match[3]}`;

    entries.push({
      lineNumber: idx + 1,
      timestamp,
      timeSec: hours * 3600 + minutes * 60 + seconds,
      title,
    });
  }

  return entries;
}

/**
 * Validates YouTube chapter rules: 0:00 start, minimum entry count, strictly ascending timestamps,
 * optional minimum spacing between consecutive chapters, and upper duration bound.
 *
 * @param {string} text
 * @param {object} [options={}]
 * @param {number} [options.minEntries=3]
 * @param {number} [options.minSpacingSec=10]
 * @param {number} [options.maxDurationSec]
 * @returns {Array<{lineNumber: number, timestamp: string, timeSec: number, title: string}>}
 */
export function assertValidChaptersTxt(text, options = {}) {
  const { minEntries = 3, minSpacingSec = 10, maxDurationSec } = options;
  const entries = parseChaptersTxt(text);

  assert.ok(
    entries.length >= minEntries,
    `Expected at least ${minEntries} chapter entries, found ${entries.length}`
  );
  assert.strictEqual(
    entries[0].timeSec,
    0,
    `First chapter must start at 0:00, got ${entries[0].timestamp} (${entries[0].timeSec}s)`
  );

  for (let i = 0; i < entries.length; i++) {
    if (maxDurationSec !== undefined) {
      assert.ok(
        entries[i].timeSec < maxDurationSec,
        `Chapter "${entries[i].title}" at ${entries[i].timeSec}s must be < ${maxDurationSec}s`
      );
    }
    if (i > 0) {
      const delta = entries[i].timeSec - entries[i - 1].timeSec;
      assert.ok(
        delta > 0,
        `Chapter timestamps must be strictly ascending: ${entries[i - 1].timestamp} -> ${entries[i].timestamp}`
      );
      if (minSpacingSec > 0) {
        assert.ok(
          delta >= minSpacingSec,
          `Chapters must be spaced by >= ${minSpacingSec}s: ${entries[i - 1].timestamp} -> ${entries[i].timestamp} (${delta}s)`
        );
      }
    }
  }

  return entries;
}

function parseResolutionField(resolution) {
  if (typeof resolution === 'string') {
    const m = resolution.trim().match(/^(\d+)\s*[x×]\s*(\d+)$/i);
    if (!m) return null;
    const width = Number(m[1]);
    const height = Number(m[2]);
    return width > 0 && height > 0 ? { width, height } : null;
  }
  if (resolution && typeof resolution === 'object' && !Array.isArray(resolution)) {
    const width = Number(resolution.width);
    const height = Number(resolution.height);
    return Number.isInteger(width) && width > 0 && Number.isInteger(height) && height > 0
      ? { width, height }
      : null;
  }
  return null;
}

/**
 * Validates all 13 required keys of `metadata.json` per PROJECT.md § Interface Contracts #4.
 * Accepts string ("1080x1920" / "1080×1920") or object ({ width, height }) for `resolution`.
 * Throws by default on any validation violation unless `expected.throwOnError === false`.
 *
 * @param {object} meta
 * @param {object} [expected={}]
 * @returns {{valid: boolean, errors: string[], resolution: {width: number, height: number}|null}}
 */
export function validateMetadataJson(meta, expected = {}) {
  const { throwOnError = true } = expected;
  const errors = [];

  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) {
    errors.push('metadata.json root must be a JSON object');
    if (throwOnError) throw new Error(`Invalid metadata.json: ${errors.join('; ')}`);
    return { valid: false, errors, resolution: null };
  }

  // 1. episodeId
  if (typeof meta.episodeId !== 'string' || !SAFE_SLUG_RE.test(meta.episodeId)) {
    errors.push(`episodeId must be a safe slug string, got ${JSON.stringify(meta.episodeId)}`);
  } else if (expected.episodeId !== undefined && meta.episodeId !== expected.episodeId) {
    errors.push(`episodeId expected "${expected.episodeId}", got "${meta.episodeId}"`);
  }

  // 2. templateId
  if (typeof meta.templateId !== 'string' || !VALID_TEMPLATE_IDS.has(meta.templateId)) {
    errors.push(`templateId must be a valid TemplateId enum, got ${JSON.stringify(meta.templateId)}`);
  } else if (expected.templateId !== undefined && meta.templateId !== expected.templateId) {
    errors.push(`templateId expected "${expected.templateId}", got "${meta.templateId}"`);
  }

  // 3. format
  if (typeof meta.format !== 'string' || !VALID_FORMATS.has(meta.format)) {
    errors.push(`format must be "9:16" or "16:9", got ${JSON.stringify(meta.format)}`);
  } else if (expected.format !== undefined && meta.format !== expected.format) {
    errors.push(`format expected "${expected.format}", got "${meta.format}"`);
  }

  // 4. resolution
  const parsedResolution = parseResolutionField(meta.resolution);
  if (!parsedResolution) {
    errors.push(
      `resolution must be "WxH"/"W×H" string or { width, height }, got ${JSON.stringify(meta.resolution)}`
    );
  } else {
    if (parsedResolution.width % 2 !== 0 || parsedResolution.height % 2 !== 0) {
      errors.push(`resolution dimensions must be even, got ${parsedResolution.width}x${parsedResolution.height}`);
    }
    if (expected.width !== undefined && parsedResolution.width !== expected.width) {
      errors.push(`resolution.width expected ${expected.width}, got ${parsedResolution.width}`);
    }
    if (expected.height !== undefined && parsedResolution.height !== expected.height) {
      errors.push(`resolution.height expected ${expected.height}, got ${parsedResolution.height}`);
    }
    if (expected.width === undefined && expected.height === undefined) {
      if (meta.format === '9:16' && parsedResolution.height <= parsedResolution.width) {
        errors.push(`9:16 resolution must be portrait, got ${parsedResolution.width}x${parsedResolution.height}`);
      }
      if (meta.format === '16:9' && parsedResolution.width <= parsedResolution.height) {
        errors.push(`16:9 resolution must be landscape, got ${parsedResolution.width}x${parsedResolution.height}`);
      }
    }
  }

  // 5. fps
  if (typeof meta.fps !== 'number' || !Number.isFinite(meta.fps) || meta.fps <= 0) {
    errors.push(`fps must be a positive finite number, got ${JSON.stringify(meta.fps)}`);
  } else if (expected.fps !== undefined && meta.fps !== expected.fps) {
    errors.push(`fps expected ${expected.fps}, got ${meta.fps}`);
  }

  // 6. durationSec
  if (
    typeof meta.durationSec !== 'number' ||
    !Number.isFinite(meta.durationSec) ||
    meta.durationSec <= 0
  ) {
    errors.push(`durationSec must be a positive finite number, got ${JSON.stringify(meta.durationSec)}`);
  } else if (expected.durationSec !== undefined) {
    const tol = expected.durationToleranceSec ?? 0.5;
    if (Math.abs(meta.durationSec - expected.durationSec) > tol) {
      errors.push(
        `durationSec expected ${expected.durationSec} (±${tol}), got ${meta.durationSec}`
      );
    }
  }

  // 7. title
  if (typeof meta.title !== 'string' || meta.title.trim().length === 0) {
    errors.push('title must be a non-empty string');
  }

  // 8. titleVariants
  if (
    !Array.isArray(meta.titleVariants) ||
    meta.titleVariants.some((v) => typeof v !== 'string' || v.trim().length === 0)
  ) {
    errors.push('titleVariants must be an array of non-empty strings');
  }

  // 9. description
  if (typeof meta.description !== 'string' || meta.description.trim().length === 0) {
    errors.push('description must be a non-empty string');
  }

  // 10. chapters
  if (!Array.isArray(meta.chapters)) {
    errors.push('chapters must be an array');
  } else {
    for (let i = 0; i < meta.chapters.length; i++) {
      const ch = meta.chapters[i];
      const hasTime =
        (typeof ch?.timeSec === 'number' && Number.isFinite(ch.timeSec) && ch.timeSec >= 0) ||
        (typeof ch?.timestamp === 'string' && ch.timestamp.trim().length > 0);
      if (!ch || typeof ch !== 'object' || typeof ch.title !== 'string' || !ch.title.trim() || !hasTime) {
        errors.push(`chapters[${i}] must have non-empty title and valid timeSec or timestamp`);
      }
    }
    if (expected.minChapters !== undefined && meta.chapters.length < expected.minChapters) {
      errors.push(`chapters expected >= ${expected.minChapters} entries, got ${meta.chapters.length}`);
    }
  }

  // 11. hashtags
  if (
    !Array.isArray(meta.hashtags) ||
    meta.hashtags.some((h) => typeof h !== 'string' || h.trim().length === 0)
  ) {
    errors.push('hashtags must be an array of non-empty strings');
  }

  // 12. pinnedComment
  if (typeof meta.pinnedComment !== 'string' || meta.pinnedComment.trim().length === 0) {
    errors.push('pinnedComment must be a non-empty string');
  }

  // 13. generatedAt
  if (typeof meta.generatedAt !== 'string' || Number.isNaN(Date.parse(meta.generatedAt))) {
    errors.push(`generatedAt must be a valid ISO-8601 timestamp string, got ${JSON.stringify(meta.generatedAt)}`);
  }

  const valid = errors.length === 0;
  if (!valid && throwOnError) {
    throw new Error(`Invalid metadata.json: ${errors.join('; ')}`);
  }

  return { valid, errors, resolution: parsedResolution };
}
