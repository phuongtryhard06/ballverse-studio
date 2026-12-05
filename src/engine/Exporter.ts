import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadDropInAudioAssets } from './AudioAssetsNode';
import { renderOfflineAudioPcm, type StereoPcmBuffer } from './AudioEngine';
import { DEFAULT_DESIGN_TOKENS } from './designTokens';
import { registerNodeFonts } from './fonts';
import { createSimulationEngine } from './templates';
import { renderThumbnailPngBuffer } from './ThumbnailGen';
import {
  FIXED_DT,
  FORMAT_DIMENSIONS,
  type AudioEvent,
  type Canvas2DLike,
  type DesignTokens,
  type EpisodeConfig,
  type EpisodeMetadata,
} from './types';
import { formatChaptersTxt, isTraversalString, sanitizeSlug, validateEpisodeConfig } from './validation';

export type ExportStage =
  | 'initializing'
  | 'rendering_frames'
  | 'synthesizing_audio'
  | 'muxing_mp4'
  | 'generating_thumbnail'
  | 'writing_metadata'
  | 'completed';

export interface ExportProgress {
  stage: ExportStage;
  currentFrame: number;
  totalFrames: number;
  percent: number;
  etaSec: number;
}

export interface ExportOptions {
  outputRootDir: string;
  episodeName?: string;
  assetsDir?: string;
  width?: number;
  height?: number;
  fps?: number;
  durationSec?: number;
  thumbnailOnly?: boolean;
  tokens?: DesignTokens;
  signal?: AbortSignal;
  onProgress?: (progress: ExportProgress) => void;
}

export interface ExportResult {
  episodeName: string;
  outputDir: string;
  videoPath?: string;
  thumbnailPath: string;
  metadataPath: string;
  chaptersPath?: string;
  metadata: EpisodeMetadata;
  totalFrames: number;
  elapsedSec: number;
}

export class ExportCancelledError extends Error {
  constructor() {
    super('Export cancelled');
    this.name = 'ExportCancelledError';
  }
}

function writePcmToWavFile(wavPath: string, pcm: StereoPcmBuffer): void {
  const numChannels = 2;
  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;
  const numSamples = pcm.left.length;
  const dataSize = numSamples * numChannels * bytesPerSample;

  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 4, 'ascii');
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8, 4, 'ascii');
  header.write('fmt ', 12, 4, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(pcm.sampleRate, 24);
  header.writeUInt32LE(pcm.sampleRate * numChannels * bytesPerSample, 28);
  header.writeUInt16LE(numChannels * bytesPerSample, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 4, 'ascii');
  header.writeUInt32LE(dataSize, 40);

  const chunkSamples = 65536;
  const chunkBuf = Buffer.allocUnsafe(chunkSamples * numChannels * bytesPerSample);
  const fd = fs.openSync(wavPath, 'w');
  try {
    fs.writeSync(fd, header, 0, header.length);
    for (let start = 0; start < numSamples; start += chunkSamples) {
      const count = Math.min(chunkSamples, numSamples - start);
      let offset = 0;
      for (let i = 0; i < count; i += 1) {
        const idx = start + i;
        const l = Math.max(-1, Math.min(1, pcm.left[idx]!));
        const r = Math.max(-1, Math.min(1, pcm.right[idx]!));
        chunkBuf.writeInt16LE(Math.round(l * 32767), offset);
        offset += 2;
        chunkBuf.writeInt16LE(Math.round(r * 32767), offset);
        offset += 2;
      }
      fs.writeSync(fd, chunkBuf, 0, offset);
    }
  } finally {
    fs.closeSync(fd);
  }
}

export async function exportEpisode(
  rawConfig: EpisodeConfig,
  options: ExportOptions,
): Promise<ExportResult> {
  const startedNs = process.hrtime.bigint();
  const getElapsedSec = (): number => Number(process.hrtime.bigint() - startedNs) / 1e9;
  const check = validateEpisodeConfig(rawConfig);
  if (!check.valid) {
    throw new Error(
      `Invalid EpisodeConfig: ${check.errors.map((e) => `${e.path} ${e.message}`).join('; ')}`,
    );
  }

  const requestedFps = options.fps ?? rawConfig.fps;
  if (requestedFps !== 30 && requestedFps !== 60) {
    throw new Error(`Video fps must be 30 or 60 (got ${requestedFps})`);
  }
  const resolvedFps: 30 | 60 = requestedFps;

  const config: EpisodeConfig = {
    ...rawConfig,
    fps: resolvedFps,
    durationSec: options.durationSec ?? rawConfig.durationSec,
  };

  const baseDims = FORMAT_DIMENSIONS[config.format];
  const width = options.width ?? baseDims.width;
  const height = options.height ?? baseDims.height;

  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0 || width % 2 !== 0 || height % 2 !== 0) {
    throw new Error(`Video dimensions must be positive even integers for yuv420p (got ${width}x${height})`);
  }

  const rawName = options.episodeName ?? config.slug ?? config.id;
  if (isTraversalString(rawName)) {
    throw new Error(`Unsafe episode output name rejected: "${rawName}"`);
  }
  const episodeName = sanitizeSlug(rawName, 'episode');

  const resolvedRoot = path.resolve(options.outputRootDir);
  const outputDir = path.resolve(resolvedRoot, episodeName);
  if (!outputDir.startsWith(resolvedRoot + path.sep) && outputDir !== resolvedRoot) {
    throw new Error('Resolved output directory escapes output root');
  }
  fs.mkdirSync(outputDir, { recursive: true });

  const tokens = options.tokens ?? DEFAULT_DESIGN_TOKENS;
  const totalFrames = Math.max(1, Math.round(config.durationSec * config.fps));

  const emitProgress = (stage: ExportStage, currentFrame: number): void => {
    const elapsed = Math.max(0.001, getElapsedSec());
    const frameRatio = currentFrame / totalFrames;
    const percent =
      stage === 'completed'
        ? 100
        : stage === 'rendering_frames'
          ? Math.min(82, Math.round(frameRatio * 82))
          : stage === 'synthesizing_audio'
            ? 86
            : stage === 'muxing_mp4'
              ? 92
              : stage === 'generating_thumbnail'
                ? 96
                : stage === 'writing_metadata'
                  ? 99
                  : 1;
    const etaSec =
      frameRatio > 0.02 && stage === 'rendering_frames'
        ? Math.max(0, Math.round((elapsed / frameRatio) * (1 - frameRatio) + 1.5))
        : 0;
    options.onProgress?.({ stage, currentFrame, totalFrames, percent, etaSec });
  };

  emitProgress('initializing', 0);
  await registerNodeFonts();

  const engine = createSimulationEngine(config.templateId);
  engine.init(config.seed, config, tokens);

  // Thumbnail-only fast path
  if (options.thumbnailOnly) {
    emitProgress('generating_thumbnail', 0);
    const thumbPng = await renderThumbnailPngBuffer(config, tokens);
    const thumbnailPath = path.join(outputDir, 'thumbnail.png');
    fs.writeFileSync(thumbnailPath, thumbPng);

    emitProgress('writing_metadata', 0);
    const metadata = engine.getMetadata();
    const metadataPath = path.join(outputDir, 'metadata.json');
    fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2) + '\n', 'utf8');

    let chaptersPath: string | undefined;
    if (metadata.chapters.length > 0) {
      chaptersPath = path.join(outputDir, 'chapters.txt');
      fs.writeFileSync(chaptersPath, formatChaptersTxt(metadata.chapters), 'utf8');
    }

    emitProgress('completed', totalFrames);
    return {
      episodeName,
      outputDir,
      thumbnailPath,
      metadataPath,
      chaptersPath,
      metadata,
      totalFrames,
      elapsedSec: getElapsedSec(),
    };
  }

  // Full deterministic 60fps headless RGBA -> FFmpeg pipeline
  const canvasMod = (await import(/* @vite-ignore */ '@napi-rs/' + 'canvas')) as {
    createCanvas: (w: number, h: number) => {
      getContext: (type: '2d') => Canvas2DLike;
      data: () => Buffer;
    };
  };

  const canvas = canvasMod.createCanvas(width, height);
  const ctx = canvas.getContext('2d');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ballverse-render-'));
  const rawVideoPath = path.join(tmpDir, 'video_only.mp4');
  const wavPath = path.join(tmpDir, 'audio.wav');
  const finalMp4Path = path.join(outputDir, 'video.mp4');

  const allAudioEvents: AudioEvent[] = [];

  try {
    // 1. Spawn FFmpeg rawvideo -> H.264 encoder
    const videoFfmpeg = spawn(
      'ffmpeg',
      [
        '-y',
        '-v',
        'error',
        '-f',
        'rawvideo',
        '-pix_fmt',
        'rgba',
        '-s',
        `${width}x${height}`,
        '-r',
        String(config.fps),
        '-i',
        'pipe:0',
        '-an',
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-crf',
        '18',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        rawVideoPath,
      ],
      { stdio: ['pipe', 'ignore', 'pipe'] },
    );

    let ffmpegErr = '';
    videoFfmpeg.stderr.on('data', (chunk: Buffer) => {
      ffmpegErr += chunk.toString('utf8');
    });

    const onAbort = (): void => {
      try {
        videoFfmpeg.kill('SIGTERM');
      } catch {
        // ignore
      }
    };
    options.signal?.addEventListener('abort', onAbort, { once: true });

    const videoExitPromise = new Promise<number | null>((resolve, reject) => {
      videoFfmpeg.on('error', reject);
      videoFfmpeg.on('close', (code) => resolve(code));
    });

    const dt = 1 / config.fps || FIXED_DT;
    let lastProgressFrame = -1;
    let lastProgressPercent = -1;
    const minFrameStep = totalFrames > 1800 ? 15 : 6;
    const maxFrameGap = totalFrames > 1800 ? Math.max(15, Math.floor(totalFrames / 200)) : 6;

    for (let f = 0; f < totalFrames; f += 1) {
      if (options.signal?.aborted) {
        onAbort();
        throw new ExportCancelledError();
      }

      // Render frame STRICTLY with showSafeZones: false (zero overlay leakage!)
      engine.render(ctx, width, height, { showSafeZones: false });
      const rawRgba = canvas.data();

      if (!videoFfmpeg.stdin.write(rawRgba)) {
        await new Promise<void>((resolve, reject) => {
          const onDrain = (): void => {
            cleanup();
            resolve();
          };
          const onErr = (err: Error): void => {
            cleanup();
            reject(err);
          };
          const cleanup = (): void => {
            videoFfmpeg.stdin.off('drain', onDrain);
            videoFfmpeg.stdin.off('error', onErr);
          };
          videoFfmpeg.stdin.once('drain', onDrain);
          videoFfmpeg.stdin.once('error', onErr);
        });
      }

      engine.step(dt);
      const drained = engine.drainAudioEvents();
      if (drained.length > 0) {
        const frameTimeSec = f * dt;
        for (const ev of drained) {
          const evFrame = Math.max(f, ev.frameIndex);
          allAudioEvents.push({
            ...ev,
            frameIndex: evFrame,
            timeSec: ev.frameIndex >= f && ev.timeSec >= frameTimeSec ? ev.timeSec : evFrame * dt,
          });
        }
      }

      const nextPercent = Math.min(82, Math.round(((f + 1) / totalFrames) * 82));
      const shouldEmit =
        f === 0 ||
        f === totalFrames - 1 ||
        (f - lastProgressFrame >= minFrameStep &&
          (totalFrames <= 1800 ||
            nextPercent !== lastProgressPercent ||
            f - lastProgressFrame >= maxFrameGap));
      if (shouldEmit) {
        lastProgressFrame = f;
        lastProgressPercent = nextPercent;
        emitProgress('rendering_frames', f + 1);
      }
      if (f > 0 && f % 15 === 0) {
        await new Promise<void>((r) => setImmediate(r));
      }
    }

    videoFfmpeg.stdin.end();
    const videoCode = await videoExitPromise;
    options.signal?.removeEventListener('abort', onAbort);

    if (options.signal?.aborted) {
      throw new ExportCancelledError();
    }
    if (videoCode !== 0) {
      throw new Error(`FFmpeg video encode failed (exit ${videoCode}): ${ffmpegErr.trim()}`);
    }

    // 2. Synthesize & normalize offline 48kHz stereo WAV (-14 LUFS) + optional drop-in assets
    emitProgress('synthesizing_audio', totalFrames);
    const assetsDir = options.assetsDir ?? config.audio.externalAssetsDir ?? path.resolve(process.cwd(), 'assets');
    const externalAssets = loadDropInAudioAssets(assetsDir);
    const pcm = renderOfflineAudioPcm(allAudioEvents, config.durationSec, config.audio, externalAssets);
    writePcmToWavFile(wavPath, pcm);

    if (options.signal?.aborted) {
      throw new ExportCancelledError();
    }

    // 3. Mux video + AAC stereo 48kHz audio with +faststart (moov before mdat)
    emitProgress('muxing_mp4', totalFrames);
    await new Promise<void>((resolve, reject) => {
      const mux = spawn(
        'ffmpeg',
        [
          '-y',
          '-v',
          'error',
          '-i',
          rawVideoPath,
          '-i',
          wavPath,
          '-map',
          '0:v:0',
          '-map',
          '1:a:0',
          '-c:v',
          'copy',
          '-af',
          'alimiter=limit=-1.8dB:level=false:attack=2:release=50',
          '-c:a',
          'aac',
          '-b:a',
          '256k',
          '-ar',
          '48000',
          '-ac',
          '2',
          '-movflags',
          '+faststart',
          '-shortest',
          finalMp4Path,
        ],
        { stdio: ['ignore', 'ignore', 'pipe'] },
      );

      let muxErr = '';
      mux.stderr.on('data', (c: Buffer) => {
        muxErr += c.toString('utf8');
      });

      const onMuxAbort = (): void => {
        try {
          mux.kill('SIGTERM');
        } catch {
          // ignore
        }
      };
      options.signal?.addEventListener('abort', onMuxAbort, { once: true });

      mux.on('error', (err) => {
        options.signal?.removeEventListener('abort', onMuxAbort);
        reject(err);
      });
      mux.on('close', (code) => {
        options.signal?.removeEventListener('abort', onMuxAbort);
        if (options.signal?.aborted) reject(new ExportCancelledError());
        else if (code !== 0) reject(new Error(`FFmpeg mux failed (exit ${code}): ${muxErr.trim()}`));
        else resolve();
      });
    });

    // 4. Generate High-CTR 1280x720 Thumbnail PNG
    emitProgress('generating_thumbnail', totalFrames);
    const thumbPng = await renderThumbnailPngBuffer(config, tokens);
    const thumbnailPath = path.join(outputDir, 'thumbnail.png');
    fs.writeFileSync(thumbnailPath, thumbPng);

    // 5. Write metadata.json & YouTube chapters.txt
    emitProgress('writing_metadata', totalFrames);
    const metadata: EpisodeMetadata = {
      ...engine.getMetadata(),
      width,
      height,
      resolution: `${width}x${height}`,
      fps: config.fps,
      totalFrames,
      durationSec: config.durationSec,
    };
    const metadataPath = path.join(outputDir, 'metadata.json');
    fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2) + '\n', 'utf8');

    let chaptersPath: string | undefined;
    const isLongTemplate =
      config.templateId === 'T4_Long10LivesGauntlet' ||
      config.templateId === 'T5_Long12StagesHeist' ||
      config.templateId === 'T6_LongSizeComparison' ||
      config.templateId === 'T7_Long100DoorsEscape' ||
      config.templateId === 'T8_LongEvolutionTournament' ||
      config.templateId === 'T9_LongStoryAdventureMovie' ||
      config.templateId === 'T10_LongVsBossRush' ||
      config.durationSec >= 60;
    if (metadata.chapters.length > 0 || isLongTemplate) {
      chaptersPath = path.join(outputDir, 'chapters.txt');
      const chaptersContent =
        metadata.chapters.length > 0
          ? formatChaptersTxt(metadata.chapters)
          : `0:00 ${config.title}\n`;
      fs.writeFileSync(chaptersPath, chaptersContent, 'utf8');
    }

    emitProgress('completed', totalFrames);
    return {
      episodeName,
      outputDir,
      videoPath: finalMp4Path,
      thumbnailPath,
      metadataPath,
      chaptersPath,
      metadata,
      totalFrames,
      elapsedSec: getElapsedSec(),
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
