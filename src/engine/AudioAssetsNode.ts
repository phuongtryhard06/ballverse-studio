import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { AUDIO_SAMPLE_RATE, type ExternalAudioAssets, type StereoPcmBuffer } from './AudioEngine';

const AUDIO_EXT_RE = /\.(wav|mp3|ogg|flac|m4a)$/i;

function decodeAudioFileToStereoPcm(filePath: string): StereoPcmBuffer | null {
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size < 44) {
      return null;
    }
    const raw = execFileSync(
      'ffmpeg',
      [
        '-v',
        'error',
        '-i',
        filePath,
        '-f',
        'f32le',
        '-acodec',
        'pcm_f32le',
        '-ac',
        '2',
        '-ar',
        String(AUDIO_SAMPLE_RATE),
        'pipe:1',
      ],
      {
        maxBuffer: 128 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );

    if (!raw || raw.byteLength < 8) {
      return null;
    }
    const sampleFrames = Math.floor(raw.byteLength / 8);
    const left = new Float32Array(sampleFrames);
    const right = new Float32Array(sampleFrames);
    const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
    for (let i = 0; i < sampleFrames; i += 1) {
      left[i] = view.getFloat32(i * 8, true);
      right[i] = view.getFloat32(i * 8 + 4, true);
    }
    return { left, right, sampleRate: AUDIO_SAMPLE_RATE };
  } catch {
    // Graceful fallback on corrupt/unreadable drop-in files
    return null;
  }
}

export function listDropInAudioAssets(assetsDir: string): { sfx: string[]; bgm: string[] } {
  const listDir = (sub: string): string[] => {
    const dir = path.join(assetsDir, sub);
    if (!fs.existsSync(dir)) return [];
    try {
      return fs
        .readdirSync(dir)
        .filter((f) => AUDIO_EXT_RE.test(f))
        .sort();
    } catch {
      return [];
    }
  };
  return {
    sfx: listDir('sfx'),
    bgm: listDir('bgm'),
  };
}

export function loadDropInAudioAssets(assetsDir: string): ExternalAudioAssets {
  const sfxMap = new Map<string, StereoPcmBuffer>();
  const bgmMap = new Map<string, StereoPcmBuffer>();

  const loadFolder = (sub: 'sfx' | 'bgm', target: Map<string, StereoPcmBuffer>): void => {
    const dir = path.join(assetsDir, sub);
    if (!fs.existsSync(dir)) return;
    let files: string[];
    try {
      files = fs
        .readdirSync(dir)
        .filter((f) => AUDIO_EXT_RE.test(f))
        .sort();
    } catch {
      return;
    }

    for (const file of files) {
      const fullPath = path.join(dir, file);
      const decoded = decodeAudioFileToStereoPcm(fullPath);
      if (decoded && decoded.left.length > 0) {
        const key = file.replace(AUDIO_EXT_RE, '');
        target.set(key, decoded);
        target.set(file, decoded);
      }
    }
  };

  loadFolder('sfx', sfxMap);
  loadFolder('bgm', bgmMap);

  return { sfx: sfxMap, bgm: bgmMap };
}
