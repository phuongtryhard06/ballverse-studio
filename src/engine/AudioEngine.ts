import { createSeededRandom } from './prng';
import type {
  AudioEvent,
  BgmMood,
  EpisodeAudioConfig,
  MusicalScale,
  NoteInstrument,
  SfxId,
  VoiceId,
} from './types';
import { clamp } from './utils/draw';

export const AUDIO_SAMPLE_RATE = 48000;
export const TARGET_LUFS = -14.0;
export const TRUE_PEAK_CEILING_LINEAR = Math.pow(10, -1.0 / 20); // -1.0 dBTP (~0.891)

// Semitone offsets from root MIDI note
export const MUSICAL_SCALES: Readonly<Record<MusicalScale, readonly number[]>> = {
  pentatonic_major: [0, 2, 4, 7, 9],
  pentatonic_minor: [0, 3, 5, 7, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  lydian: [0, 2, 4, 6, 7, 9, 11],
};

export function scaleNoteToFreq(
  scale: MusicalScale,
  noteIndex: number,
  rootMidi = 60, // C4
): number {
  const intervals = MUSICAL_SCALES[scale] ?? MUSICAL_SCALES.pentatonic_major;
  const idx = Math.max(0, Math.floor(noteIndex));
  const octave = Math.floor(idx / intervals.length);
  const degree = idx % intervals.length;
  // Cap pitch around 3 octaves above root so high combos stay musical, never piercing
  const midi = rootMidi + Math.min(36, octave * 12 + intervals[degree]!);
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// === 1. Frame-Accurate AudioEvent Ledger ===

export class AudioEventLedger {
  private events: AudioEvent[] = [];

  public clear(): void {
    this.events = [];
  }

  public record(event: AudioEvent): void {
    this.events.push({ ...event });
  }

  public recordNote(
    frameIndex: number,
    scale: MusicalScale,
    noteIndex: number,
    instrument: NoteInstrument,
    options?: { gain?: number; pan?: number },
  ): void {
    this.record({
      frameIndex,
      timeSec: frameIndex / 60,
      type: 'note',
      scale,
      noteIndex,
      instrument,
      gain: options?.gain ?? 0.8,
      pan: options?.pan ?? 0,
    });
  }

  public recordSfx(
    frameIndex: number,
    sfxId: SfxId,
    options?: { gain?: number; pitchMul?: number; pan?: number },
  ): void {
    this.record({
      frameIndex,
      timeSec: frameIndex / 60,
      type: 'sfx',
      sfxId,
      gain: options?.gain ?? 0.85,
      pitchMul: options?.pitchMul ?? 1.0,
      pan: options?.pan ?? 0,
    });
  }

  public recordVoice(
    frameIndex: number,
    voiceId: VoiceId,
    basePitchHz: number,
    options?: { gain?: number; pan?: number },
  ): void {
    this.record({
      frameIndex,
      timeSec: frameIndex / 60,
      type: 'voice',
      voiceId,
      basePitchHz,
      gain: options?.gain ?? 0.75,
      pan: options?.pan ?? 0,
    });
  }

  public recordBgmMood(frameIndex: number, bgmMood: BgmMood): void {
    this.record({
      frameIndex,
      timeSec: frameIndex / 60,
      type: 'bgm_mood',
      bgmMood,
    });
  }

  public drain(): AudioEvent[] {
    if (this.events.length === 0) return [];
    const out = this.events;
    this.events = [];
    return out;
  }
}

// === 2. External Drop-In Sample Buffer Map (Populated by Node AudioMixerNode when present) ===

export interface StereoPcmBuffer {
  left: Float32Array;
  right: Float32Array;
  sampleRate: number;
}

export interface ExternalAudioAssets {
  sfx: ReadonlyMap<string, StereoPcmBuffer>;
  bgm: ReadonlyMap<string, StereoPcmBuffer>;
}

// === 3. Pure-TypeScript 48kHz Stereo Offline Synthesizer ===

function mixMonoIntoStereo(
  left: Float32Array,
  right: Float32Array,
  startSample: number,
  mono: Float32Array,
  gain: number,
  pan = 0,
): void {
  const p = clamp(pan, -1, 1);
  const gL = gain * Math.cos(((p + 1) * Math.PI) / 4);
  const gR = gain * Math.sin(((p + 1) * Math.PI) / 4);
  const len = Math.min(mono.length, left.length - startSample);
  if (startSample < 0 || len <= 0) return;
  for (let i = 0; i < len; i += 1) {
    const s = mono[i]!;
    const idx = startSample + i;
    left[idx] = left[idx]! + s * gL;
    right[idx] = right[idx]! + s * gR;
  }
}

function mixStereoIntoStereo(
  left: Float32Array,
  right: Float32Array,
  startSample: number,
  src: StereoPcmBuffer,
  gain: number,
): void {
  const len = Math.min(src.left.length, left.length - startSample);
  if (startSample < 0 || len <= 0) return;
  for (let i = 0; i < len; i += 1) {
    const idx = startSample + i;
    left[idx] = left[idx]! + src.left[i]! * gain;
    right[idx] = right[idx]! + src.right[i]! * gain;
  }
}

export function synthNoteMono(
  freq: number,
  instrument: NoteInstrument,
  sampleRate = AUDIO_SAMPLE_RATE,
): Float32Array {
  const dur = instrument === 'soft_synth' ? 0.34 : 0.28;
  const n = Math.floor(dur * sampleRate);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const t = i / sampleRate;
    const attack = Math.min(1, t / 0.004);
    let env: number;
    let wave: number;

    if (instrument === 'marimba') {
      env = attack * Math.exp(-t * 12);
      const body = Math.sin(2 * Math.PI * freq * t);
      const overtone = 0.28 * Math.sin(2 * Math.PI * freq * 4 * t) * Math.exp(-t * 28);
      wave = body + overtone;
    } else if (instrument === 'kalimba') {
      env = attack * Math.exp(-t * 9.5);
      const body = Math.sin(2 * Math.PI * freq * t);
      const tine = 0.34 * Math.sin(2 * Math.PI * freq * 2.92 * t) * Math.exp(-t * 20);
      wave = body + tine;
    } else {
      // soft_synth warm triangle + subtle chorus sine
      env = attack * Math.exp(-t * 7.5);
      const p1 = (t * freq) % 1;
      const tri = 4 * Math.abs(p1 - 0.5) - 1;
      const sub = 0.3 * Math.sin(2 * Math.PI * freq * 0.5 * t);
      wave = 0.72 * tri + sub;
    }

    out[i] = wave * env * 0.62;
  }
  return out;
}

export function synthSfxMono(
  sfxId: SfxId,
  pitchMul = 1.0,
  sampleRate = AUDIO_SAMPLE_RATE,
): Float32Array {
  const rng = createSeededRandom(sfxId.length * 1009 + Math.round(pitchMul * 100));
  const p = clamp(pitchMul, 0.5, 2.2);

  const alloc = (sec: number): Float32Array => new Float32Array(Math.floor(sec * sampleRate));

  switch (sfxId) {
    case 'boing': {
      const out = alloc(0.28);
      let phase = 0;
      for (let i = 0; i < out.length; i += 1) {
        const t = i / sampleRate;
        const f = (190 + 360 * Math.pow(t / 0.28, 0.7) + 38 * Math.sin(t * 55)) * p;
        phase += (2 * Math.PI * f) / sampleRate;
        const env = Math.min(1, t / 0.005) * Math.exp(-t * 9.5);
        out[i] = Math.sin(phase) * env * 0.7;
      }
      return out;
    }
    case 'pop': {
      const out = alloc(0.11);
      let phase = 0;
      for (let i = 0; i < out.length; i += 1) {
        const t = i / sampleRate;
        const f = (340 + 780 * Math.exp(-t * 38)) * p;
        phase += (2 * Math.PI * f) / sampleRate;
        const env = Math.min(1, t / 0.002) * Math.exp(-t * 32);
        out[i] = Math.sin(phase) * env * 0.85;
      }
      return out;
    }
    case 'munch': {
      const out = alloc(0.18);
      for (let i = 0; i < out.length; i += 1) {
        const t = i / sampleRate;
        const burst = Math.sin(t * Math.PI * 16) > 0 ? 1 : 0.25;
        const env = Math.exp(-t * 16) * burst;
        const noise = rng.range(-1, 1);
        const crunch = Math.sin(2 * Math.PI * 240 * p * t) * 0.45 + noise * 0.55;
        out[i] = crunch * env * 0.65;
      }
      return out;
    }
    case 'whoosh': {
      const out = alloc(0.24);
      let lp = 0;
      for (let i = 0; i < out.length; i += 1) {
        const t = i / sampleRate;
        const env = Math.sin((t / 0.24) * Math.PI);
        const raw = rng.range(-1, 1);
        const alpha = 0.04 + 0.16 * env;
        lp += alpha * (raw - lp);
        out[i] = lp * env * 0.9;
      }
      return out;
    }
    case 'alarm': {
      const out = alloc(0.42);
      let phase = 0;
      for (let i = 0; i < out.length; i += 1) {
        const t = i / sampleRate;
        const f = (t % 0.14 < 0.07 ? 880 : 660) * p;
        phase += (2 * Math.PI * f) / sampleRate;
        const env = Math.min(1, t / 0.01) * Math.min(1, (0.42 - t) / 0.03);
        const sq = Math.sin(phase) >= 0 ? 0.55 : -0.55;
        out[i] = (sq * 0.45 + Math.sin(phase) * 0.55) * env * 0.58;
      }
      return out;
    }
    case 'heart_break': {
      const out = alloc(0.38);
      let phase = 0;
      for (let i = 0; i < out.length; i += 1) {
        const t = i / sampleRate;
        const f = (460 - 290 * (t / 0.38)) * p;
        phase += (2 * Math.PI * Math.max(70, f)) / sampleRate;
        const crack = t < 0.06 ? rng.range(-0.6, 0.6) * Math.exp(-t * 45) : 0;
        const env = Math.exp(-t * 6.5);
        out[i] = (Math.sin(phase) * 0.65 + crack) * env * 0.8;
      }
      return out;
    }
    case 'explosion': {
      const out = alloc(0.65);
      let lp = 0;
      let phase = 0;
      for (let i = 0; i < out.length; i += 1) {
        const t = i / sampleRate;
        const f = Math.max(38, 125 * Math.exp(-t * 4.5));
        phase += (2 * Math.PI * f) / sampleRate;
        const sub = Math.sin(phase) * Math.exp(-t * 4.2);
        const raw = rng.range(-1, 1);
        lp += 0.075 * (raw - lp);
        const rumble = lp * Math.exp(-t * 3.8);
        out[i] = Math.tanh((sub * 0.85 + rumble * 1.35) * 1.4) * 0.78;
      }
      return out;
    }
    case 'victory_jingle': {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      const out = alloc(0.68);
      for (let idx = 0; idx < notes.length; idx += 1) {
        const start = Math.floor(idx * 0.11 * sampleRate);
        const tone = synthNoteMono(notes[idx]! * p, 'marimba', sampleRate);
        for (let i = 0; i < tone.length && start + i < out.length; i += 1) {
          out[start + i] = out[start + i]! + tone[i]! * 0.85;
        }
      }
      return out;
    }
    case 'metal_clang': {
      const out = alloc(0.35);
      for (let i = 0; i < out.length; i += 1) {
        const t = i / sampleRate;
        const env = Math.min(1, t / 0.002) * Math.exp(-t * 10);
        const s =
          Math.sin(2 * Math.PI * 520 * p * t) * 0.5 +
          Math.sin(2 * Math.PI * 1190 * p * t) * 0.35 +
          Math.sin(2 * Math.PI * 2410 * p * t) * 0.25;
        out[i] = s * env * 0.68;
      }
      return out;
    }
    case 'laser_zap': {
      const out = alloc(0.22);
      let phase = 0;
      for (let i = 0; i < out.length; i += 1) {
        const t = i / sampleRate;
        const f = (1650 * Math.exp(-t * 14) + 180) * p;
        phase += (2 * Math.PI * f) / sampleRate;
        const env = Math.min(1, t / 0.003) * Math.exp(-t * 11);
        out[i] = Math.tanh(Math.sin(phase) * 2.2) * env * 0.62;
      }
      return out;
    }
    case 'slice': {
      const out = alloc(0.16);
      let hpPrev = 0;
      for (let i = 0; i < out.length; i += 1) {
        const t = i / sampleRate;
        const raw = rng.range(-1, 1);
        const hp = raw - hpPrev * 0.85;
        hpPrev = raw;
        const sheen = Math.sin(2 * Math.PI * (2200 - 1100 * (t / 0.16)) * p * t);
        const env = Math.min(1, t / 0.004) * Math.exp(-t * 22);
        out[i] = (hp * 0.5 + sheen * 0.45) * env * 0.72;
      }
      return out;
    }
    case 'countdown_tick': {
      const out = alloc(0.08);
      for (let i = 0; i < out.length; i += 1) {
        const t = i / sampleRate;
        const env = Math.min(1, t / 0.002) * Math.exp(-t * 48);
        out[i] = Math.sin(2 * Math.PI * 1100 * p * t) * env * 0.72;
      }
      return out;
    }
  }
}

export function synthVoiceMono(
  voiceId: VoiceId,
  basePitchHz = 520,
  sampleRate = AUDIO_SAMPLE_RATE,
): Float32Array {
  const dur = voiceId === 'sad_whimper' ? 0.34 : 0.22;
  const out = new Float32Array(Math.floor(dur * sampleRate));
  const base = clamp(basePitchHz, 110, 1200);
  let phase = 0;
  for (let i = 0; i < out.length; i += 1) {
    const t = i / sampleRate;
    const u = t / dur;
    let f = base;
    if (voiceId === 'happy_chirp') {
      f = base * (0.9 + 0.55 * Math.sin(u * Math.PI));
    } else if (voiceId === 'panic_gasp') {
      f = base * (1.0 + 0.7 * u + 0.08 * Math.sin(t * 75));
    } else if (voiceId === 'angry_growl') {
      f = base * (0.78 - 0.16 * u) + 18 * Math.sin(t * 58);
    } else {
      f = base * (1.05 - 0.45 * u);
    }
    phase += (2 * Math.PI * Math.max(70, f)) / sampleRate;
    const env = Math.min(1, t / 0.015) * Math.min(1, (dur - t) / 0.04);
    const wave =
      voiceId === 'angry_growl'
        ? Math.tanh(Math.sin(phase) * 2.5) * 0.65
        : Math.sin(phase) * 0.7 + Math.sin(phase * 2) * 0.22;
    out[i] = wave * env * 0.56;
  }
  return out;
}

// === 4. Procedural 4-Mood BGM Generator (Tempo-Locked + Smooth Crossfades) ===

function renderProceduralBgm(
  left: Float32Array,
  right: Float32Array,
  durationSec: number,
  initialMood: BgmMood,
  moodChanges: Array<{ timeSec: number; mood: BgmMood }>,
  volume: number,
  sampleRate = AUDIO_SAMPLE_RATE,
): void {
  if (volume <= 0.001) return;
  const sortedChanges = [...moodChanges].sort((a, b) => a.timeSec - b.timeSec);
  const totalSamples = left.length;
  const beatDur = 0.4; // 150 BPM energetic cartoon pulse
  const chordTable: Record<Exclude<BgmMood, 'silent'>, number[]> = {
    playful: [261.63, 329.63, 392.0, 329.63, 293.66, 349.23, 440.0, 392.0],
    scheming: [220.0, 233.08, 261.63, 220.0, 196.0, 233.08, 246.94, 220.0],
    intense: [164.81, 196.0, 220.0, 246.94, 164.81, 220.0, 261.63, 293.66],
    karma: [293.66, 369.99, 440.0, 587.33, 329.63, 415.3, 493.88, 659.25],
  };

  let changeIdx = 0;
  let activeMood: BgmMood = initialMood;
  let prevMood: BgmMood = initialMood;
  let crossfadeRem = 0;
  const crossfadeLen = Math.floor(0.25 * sampleRate);

  const sampleMood = (mood: BgmMood, t: number): number => {
    if (mood === 'silent') return 0;
    const seq = chordTable[mood];
    const step = Math.floor(t / beatDur);
    const localT = t - step * beatDur;
    const freq = seq[step % seq.length]!;
    const bassFreq = freq * 0.5;
    const pluckEnv = Math.min(1, localT / 0.008) * Math.exp(-localT * 6.5);
    const bassEnv = Math.min(1, localT / 0.01) * Math.exp(-localT * 4.5);
    const melody = Math.sin(2 * Math.PI * freq * localT) * pluckEnv * 0.24;
    const bass = Math.sin(2 * Math.PI * bassFreq * localT) * bassEnv * 0.28;
    const hat =
      step % 2 === 1 && localT < 0.03
        ? Math.sin(2 * Math.PI * 3600 * localT) * Math.exp(-localT * 90) * 0.08
        : 0;
    return melody + bass + hat;
  };

  const maxSamples = Math.min(totalSamples, Math.floor(durationSec * sampleRate));
  for (let i = 0; i < maxSamples; i += 1) {
    const t = i / sampleRate;
    while (changeIdx < sortedChanges.length && sortedChanges[changeIdx]!.timeSec <= t) {
      const nextMood = sortedChanges[changeIdx]!.mood;
      if (nextMood !== activeMood) {
        prevMood = activeMood;
        activeMood = nextMood;
        crossfadeRem = crossfadeLen;
      }
      changeIdx += 1;
    }

    let s: number;
    if (crossfadeRem > 0) {
      const alpha = 1 - crossfadeRem / crossfadeLen;
      s = sampleMood(prevMood, t) * (1 - alpha) + sampleMood(activeMood, t) * alpha;
      crossfadeRem -= 1;
    } else {
      s = sampleMood(activeMood, t);
    }

    const out = s * volume;
    left[i] = left[i]! + out;
    right[i] = right[i]! + out;
  }
}

// === 5. Loudness Normalization (-14 LUFS approx K-weighted RMS + -1.0 dBTP Limiter) ===

function computeApproximateLufs(left: Float32Array, right: Float32Array): number {
  const n = left.length;
  if (n === 0) return -70;
  // ITU-R BS.1770 gating approximation using 400ms overlapping blocks
  const blockSize = Math.floor(AUDIO_SAMPLE_RATE * 0.4);
  const hop = Math.floor(blockSize / 4);
  const blockEnergies: number[] = [];

  for (let start = 0; start + blockSize <= n; start += hop) {
    let sumSq = 0;
    for (let i = start; i < start + blockSize; i += 1) {
      const l = left[i]!;
      const r = right[i]!;
      sumSq += l * l + r * r;
    }
    const meanSq = sumSq / blockSize;
    if (meanSq > 1e-7) {
      blockEnergies.push(meanSq);
    }
  }

  if (blockEnergies.length === 0) {
    let totalSq = 0;
    for (let i = 0; i < n; i += 1) {
      totalSq += left[i]! * left[i]! + right[i]! * right[i]!;
    }
    const meanSq = totalSq / Math.max(1, n);
    if (meanSq <= 1e-10) return -70;
    return -0.691 + 10 * Math.log10(meanSq);
  }

  // Relative gate (-10 LU below ungated average)
  const ungatedAvg = blockEnergies.reduce((a, b) => a + b, 0) / blockEnergies.length;
  const relThresh = ungatedAvg * 0.1;
  const gated = blockEnergies.filter((e) => e >= relThresh);
  const finalEnergy =
    gated.length > 0 ? gated.reduce((a, b) => a + b, 0) / gated.length : ungatedAvg;
  return -0.691 + 10 * Math.log10(Math.max(1e-10, finalEnergy));
}

function normalizeAndLimitStereo(
  left: Float32Array,
  right: Float32Array,
  targetLufs = TARGET_LUFS,
): void {
  const currentLufs = computeApproximateLufs(left, right);
  if (currentLufs <= -65) {
    return; // Intentional silent mix (all volumes = 0)
  }

  const gainDb = clamp(targetLufs - currentLufs, -18, 24);
  const gainLinear = Math.pow(10, gainDb / 20);
  const ceiling = TRUE_PEAK_CEILING_LINEAR;

  for (let i = 0; i < left.length; i += 1) {
    const l = left[i]! * gainLinear;
    const r = right[i]! * gainLinear;
    // Soft knee true-peak limiter below -1.0 dBTP
    left[i] = Math.abs(l) > ceiling * 0.85 ? Math.tanh(l / ceiling) * ceiling : l;
    right[i] = Math.abs(r) > ceiling * 0.85 ? Math.tanh(r / ceiling) * ceiling : r;
  }
}

// === 6. Complete Offline Render & RIFF WAV Encoder ===

export function renderOfflineAudioPcm(
  events: readonly AudioEvent[],
  durationSec: number,
  audioConfig: EpisodeAudioConfig,
  externalAssets?: ExternalAudioAssets,
): StereoPcmBuffer {
  const totalSamples = Math.max(1, Math.ceil(durationSec * AUDIO_SAMPLE_RATE));
  const fxLeft = new Float32Array(totalSamples);
  const fxRight = new Float32Array(totalSamples);
  const bgmLeft = new Float32Array(totalSamples);
  const bgmRight = new Float32Array(totalSamples);

  const masterVol = clamp(audioConfig.masterVolume, 0, 1.5);
  const noteVol = clamp(audioConfig.noteVolume, 0, 1.5);
  const sfxVol = clamp(audioConfig.sfxVolume, 0, 1.5);
  const bgmVol = audioConfig.bgmEnabled ? clamp(audioConfig.bgmVolume, 0, 1.5) : 0;

  // Polyphony throttle per frame window (avoid clipping on giant swarms)
  const noteCountPerWindow = new Map<number, number>();
  const moodChanges: Array<{ timeSec: number; mood: BgmMood }> = [];

  for (const ev of events) {
    if (ev.type === 'bgm_mood' && ev.bgmMood) {
      moodChanges.push({ timeSec: ev.timeSec, mood: ev.bgmMood });
      continue;
    }

    const eventTimeSec = Number.isFinite(ev.timeSec) ? ev.timeSec : ev.frameIndex / 60;
    const startSample = Math.max(0, Math.round(eventTimeSec * AUDIO_SAMPLE_RATE));
    if (startSample >= totalSamples) continue;

    if (ev.type === 'note' && noteVol > 0.001) {
      const bucket = Math.floor(eventTimeSec * 30);
      const count = noteCountPerWindow.get(bucket) ?? 0;
      if (count >= 4) continue;
      noteCountPerWindow.set(bucket, count + 1);

      const scale = ev.scale ?? audioConfig.scale;
      const inst = ev.instrument ?? audioConfig.instrument;
      const freq = scaleNoteToFreq(scale, ev.noteIndex ?? 0);
      const mono = synthNoteMono(freq, inst, AUDIO_SAMPLE_RATE);
      mixMonoIntoStereo(
        fxLeft,
        fxRight,
        startSample,
        mono,
        (ev.gain ?? 0.8) * noteVol * 0.72,
        ev.pan ?? 0,
      );
    } else if (ev.type === 'sfx' && ev.sfxId && sfxVol > 0.001) {
      const ext = externalAssets?.sfx.get(ev.sfxId);
      if (ext) {
        mixStereoIntoStereo(fxLeft, fxRight, startSample, ext, (ev.gain ?? 0.85) * sfxVol);
      } else {
        const mono = synthSfxMono(ev.sfxId, ev.pitchMul ?? 1.0, AUDIO_SAMPLE_RATE);
        mixMonoIntoStereo(
          fxLeft,
          fxRight,
          startSample,
          mono,
          (ev.gain ?? 0.85) * sfxVol * 0.85,
          ev.pan ?? 0,
        );
      }
    } else if (ev.type === 'voice' && ev.voiceId && sfxVol > 0.001) {
      const mono = synthVoiceMono(ev.voiceId, ev.basePitchHz ?? 540, AUDIO_SAMPLE_RATE);
      mixMonoIntoStereo(
        fxLeft,
        fxRight,
        startSample,
        mono,
        (ev.gain ?? 0.75) * sfxVol * 0.75,
        ev.pan ?? 0,
      );
    }
  }

  // BGM layer (drop-in WAV/MP3 if selected/available, else procedural 4-mood BGM)
  if (bgmVol > 0.001) {
    const requestedTrack = audioConfig.bgmTrack?.replace(/\.(wav|mp3)$/i, '');
    const extBgm =
      (requestedTrack ? externalAssets?.bgm.get(requestedTrack) : undefined) ??
      (externalAssets && externalAssets.bgm.size > 0
        ? externalAssets.bgm.values().next().value
        : undefined);
    if (extBgm && extBgm.left.length > 0) {
      // Loop external BGM cleanly across full episode duration
      for (let i = 0; i < totalSamples; i += 1) {
        const idx = i % extBgm.left.length;
        bgmLeft[i] = extBgm.left[idx]! * bgmVol * 0.55;
        bgmRight[i] = extBgm.right[idx]! * bgmVol * 0.55;
      }
    } else {
      const initialMood: BgmMood =
        audioConfig.bgmMood ??
        ((audioConfig.bgmTrack as BgmMood | undefined) &&
        ['playful', 'scheming', 'intense', 'karma', 'silent'].includes(audioConfig.bgmTrack ?? '')
          ? (audioConfig.bgmTrack as BgmMood)
          : 'playful');
      renderProceduralBgm(
        bgmLeft,
        bgmRight,
        durationSec,
        initialMood,
        moodChanges,
        bgmVol * 0.65,
        AUDIO_SAMPLE_RATE,
      );
    }
  }

  // Mix FX + Sidechain-Ducked BGM
  const outLeft = new Float32Array(totalSamples);
  const outRight = new Float32Array(totalSamples);
  let fxEnv = 0;
  for (let i = 0; i < totalSamples; i += 1) {
    const fl = fxLeft[i]!;
    const fr = fxRight[i]!;
    const mag = Math.max(Math.abs(fl), Math.abs(fr));
    fxEnv = mag > fxEnv ? fxEnv * 0.92 + mag * 0.08 : fxEnv * 0.9992;
    const duck = clamp(1 - fxEnv * 0.55, 0.42, 1.0);
    outLeft[i] = (fl + bgmLeft[i]! * duck) * masterVol;
    outRight[i] = (fr + bgmRight[i]! * duck) * masterVol;
  }

  if (masterVol > 0.001 && (noteVol > 0.001 || sfxVol > 0.001 || bgmVol > 0.001)) {
    normalizeAndLimitStereo(outLeft, outRight, TARGET_LUFS);
  }

  return {
    left: outLeft,
    right: outRight,
    sampleRate: AUDIO_SAMPLE_RATE,
  };
}

export function encodeWavBuffer(pcm: StereoPcmBuffer): Uint8Array {
  const numChannels = 2;
  const bitsPerSample = 16;
  const numSamples = pcm.left.length;
  const dataSize = numSamples * numChannels * (bitsPerSample / 8);
  const buf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buf);

  const writeStr = (offset: number, s: string): void => {
    for (let i = 0; i < s.length; i += 1) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, pcm.sampleRate, true);
  view.setUint32(28, pcm.sampleRate * numChannels * (bitsPerSample / 8), true);
  view.setUint16(32, numChannels * (bitsPerSample / 8), true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i += 1) {
    const l = clamp(pcm.left[i]!, -1, 1);
    const r = clamp(pcm.right[i]!, -1, 1);
    view.setInt16(offset, Math.round(l * 32767), true);
    offset += 2;
    view.setInt16(offset, Math.round(r * 32767), true);
    offset += 2;
  }

  return new Uint8Array(buf);
}

// === 7. Browser Live Web Audio Preview Player ===

export class LiveWebAudioPlayer {
  private ctx: AudioContext | null = null;
  public enabled = false;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx && !this.ctx) {
        this.ctx = new AudioCtx({ sampleRate: AUDIO_SAMPLE_RATE });
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
    }
  }

  public playEvents(events: readonly AudioEvent[], audioConfig: EpisodeAudioConfig): void {
    if (!this.enabled || !this.ctx || events.length === 0) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    const master = clamp(audioConfig.masterVolume, 0, 1.2);
    if (master <= 0.001) return;

    // Play at most 3 simultaneous sounds per frame in live preview
    let played = 0;
    for (const ev of events) {
      if (played >= 3) break;
      let mono: Float32Array | null = null;
      let gain = master;
      if (ev.type === 'note' && audioConfig.noteVolume > 0.01) {
        const freq = scaleNoteToFreq(ev.scale ?? audioConfig.scale, ev.noteIndex ?? 0);
        mono = synthNoteMono(freq, ev.instrument ?? audioConfig.instrument, this.ctx.sampleRate);
        gain *= audioConfig.noteVolume * (ev.gain ?? 0.7) * 0.5;
      } else if (ev.type === 'sfx' && ev.sfxId && audioConfig.sfxVolume > 0.01) {
        mono = synthSfxMono(ev.sfxId, ev.pitchMul ?? 1.0, this.ctx.sampleRate);
        gain *= audioConfig.sfxVolume * (ev.gain ?? 0.8) * 0.55;
      } else if (ev.type === 'voice' && ev.voiceId && audioConfig.sfxVolume > 0.01) {
        mono = synthVoiceMono(ev.voiceId, ev.basePitchHz ?? 520, this.ctx.sampleRate);
        gain *= audioConfig.sfxVolume * (ev.gain ?? 0.7) * 0.5;
      }

      if (mono && mono.length > 0) {
        const buffer = this.ctx.createBuffer(1, mono.length, this.ctx.sampleRate);
        buffer.copyToChannel(new Float32Array(mono), 0);
        const src = this.ctx.createBufferSource();
        src.buffer = buffer;
        const g = this.ctx.createGain();
        g.gain.value = clamp(gain, 0, 1);
        src.connect(g);
        g.connect(this.ctx.destination);
        src.start();
        played += 1;
      }
    }
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
