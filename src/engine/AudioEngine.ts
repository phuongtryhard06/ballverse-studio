import { createSeededRandom } from './prng';
import type {
  AudioEvent,
  BgmMood,
  EpisodeAudioConfig,
  MusicalScale,
  NoteInstrument,
  SfxId,
  VoiceId,
  VoiceTimbre,
} from './types';
import { clamp } from './utils/draw';

export const AUDIO_SAMPLE_RATE = 48000;
export const TARGET_LUFS = -14.0;
export const TRUE_PEAK_CEILING_LINEAR = Math.pow(10, -1.0 / 20); // -1.0 dBTP (~0.891)
export const LIMITER_CEILING_LINEAR = Math.pow(10, -3.5 / 20); // -3.5 dBTP (~0.6683)
export const LIMITER_SAFETY_CEILING_LINEAR = Math.pow(10, -3.4 / 20); // -3.4 dBTP (~0.6761)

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
    options?: {
      gain?: number;
      pan?: number;
      timbre?: VoiceTimbre;
      syllables?: number;
      phraseSeed?: number;
    },
  ): void {
    this.record({
      frameIndex,
      timeSec: frameIndex / 60,
      type: 'voice',
      voiceId,
      basePitchHz,
      timbre: options?.timbre,
      syllables: options?.syllables,
      phraseSeed: options?.phraseSeed,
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
        const sq =
          0.46 *
          (Math.sin(phase) +
            Math.sin(3 * phase) / 3 +
            Math.sin(5 * phase) / 5 +
            Math.sin(7 * phase) / 7);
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
    case 'roll_tick': {
      const out = alloc(0.05);
      let phase = 0;
      for (let i = 0; i < out.length; i += 1) {
        const t = i / sampleRate;
        const f = (260 - 150 * (t / 0.05)) * p;
        phase += (2 * Math.PI * Math.max(65, f)) / sampleRate;
        const env = Math.min(1, t / 0.0015) * Math.exp(-t * 68);
        const click = t < 0.005 ? rng.range(-0.35, 0.35) : 0;
        out[i] = (Math.sin(phase) * 0.7 + click) * env * 0.56;
      }
      return out;
    }
    case 'footstep_patter': {
      const out = alloc(0.11);
      let phase = 0;
      let lp = 0;
      for (let i = 0; i < out.length; i += 1) {
        const t = i / sampleRate;
        const f = (210 * Math.exp(-t * 28) + 95) * p;
        phase += (2 * Math.PI * f) / sampleRate;
        lp += 0.18 * (rng.range(-1, 1) - lp);
        const tap = Math.min(1, t / 0.002) * Math.exp(-t * 36);
        out[i] = (Math.sin(phase) * 0.55 + lp * 0.45) * tap * 0.62;
      }
      return out;
    }
    case 'drill_buzz': {
      const out = alloc(0.28);
      let phase = 0;
      let rattlePhase = 0;
      for (let i = 0; i < out.length; i += 1) {
        const t = i / sampleRate;
        const wobble = 1 + 0.12 * Math.sin(2 * Math.PI * 26 * t);
        const f = 118 * p * wobble;
        phase += (2 * Math.PI * f) / sampleRate;
        rattlePhase += (2 * Math.PI * 690 * p) / sampleRate;
        const saw =
          (Math.sin(phase) + 0.5 * Math.sin(phase * 2) + 0.33 * Math.sin(phase * 3)) * 0.55;
        const buzz = Math.sin(rattlePhase) * 0.25 + rng.range(-0.2, 0.2);
        const env = Math.min(1, t / 0.015) * Math.min(1, (0.28 - t) / 0.03);
        out[i] = Math.tanh((saw + buzz) * 1.4) * env * 0.58;
      }
      return out;
    }
    case 'bubble_bloop': {
      const out = alloc(0.14);
      let phase = 0;
      for (let i = 0; i < out.length; i += 1) {
        const t = i / sampleRate;
        const u = t / 0.14;
        const f = (250 + 760 * Math.pow(u, 1.4)) * p;
        phase += (2 * Math.PI * f) / sampleRate;
        const env = Math.min(1, t / 0.006) * Math.exp(-t * 18) * Math.min(1, (0.14 - t) / 0.015);
        out[i] = (Math.sin(phase) * 0.85 + Math.sin(phase * 2) * 0.15) * env * 0.78;
      }
      return out;
    }
    case 'ice_crack': {
      const out = alloc(0.24);
      let hpPrev = 0;
      for (let i = 0; i < out.length; i += 1) {
        const t = i / sampleRate;
        const raw = rng.range(-1, 1);
        const hp = raw - hpPrev * 0.9;
        hpPrev = raw;
        const snapEnv = t < 0.04 ? Math.exp(-t * 75) : Math.exp(-(t - 0.04) * 26) * 0.45;
        const shard1 = Math.sin(2 * Math.PI * 2450 * p * t) * Math.exp(-t * 24);
        const shard2 =
          t > 0.032 ? Math.sin(2 * Math.PI * 3720 * p * (t - 0.032)) * Math.exp(-(t - 0.032) * 28) : 0;
        const shard3 =
          t > 0.07 ? Math.sin(2 * Math.PI * 4980 * p * (t - 0.07)) * Math.exp(-(t - 0.07) * 32) : 0;
        out[i] = clamp(hp * snapEnv * 0.65 + (shard1 + shard2 + shard3) * 0.25, -0.95, 0.95) * 0.75;
      }
      return out;
    }
    case 'fire_whoosh': {
      const out = alloc(0.34);
      let lp = 0;
      let hpPrev = 0;
      for (let i = 0; i < out.length; i += 1) {
        const t = i / sampleRate;
        const u = t / 0.34;
        const env = Math.sin(u * Math.PI) * (0.65 + 0.35 * Math.sin(t * 42));
        const raw = rng.range(-1, 1);
        const hp = raw - hpPrev * 0.65;
        hpPrev = raw;
        lp += (0.05 + 0.22 * u) * (hp - lp);
        const roar = Math.sin(2 * Math.PI * (95 + 60 * u) * p * t) * 0.35;
        const crackle = rng.chance(0.015) ? rng.range(-0.6, 0.6) : 0;
        out[i] = clamp((lp * 1.15 + roar + crackle * 0.3) * env, -0.95, 0.95) * 0.78;
      }
      return out;
    }
    case 'spring_boing': {
      const out = alloc(0.36);
      let phase = 0;
      for (let i = 0; i < out.length; i += 1) {
        const t = i / sampleRate;
        const u = t / 0.36;
        const f = (180 + 380 * Math.pow(u, 0.55) + 115 * Math.sin(2 * Math.PI * 16 * t)) * p;
        phase += (2 * Math.PI * Math.max(80, f)) / sampleRate;
        const fm = Math.sin(phase + 0.6 * Math.exp(-t * 7) * Math.sin(phase * 2.0));
        const env = Math.min(1, t / 0.004) * Math.exp(-t * 6.8);
        out[i] = fm * env * 0.74;
      }
      return out;
    }
    case 'record_scratch': {
      const out = alloc(0.24);
      let phase = 0;
      for (let i = 0; i < out.length; i += 1) {
        const t = i / sampleRate;
        const u = t / 0.24;
        // Back-and-forth vinyl scrub velocity curve
        const sweep =
          u < 0.35
            ? 520 + 950 * (u / 0.35)
            : u < 0.68
              ? 1470 - 1220 * ((u - 0.35) / 0.33)
              : 250 + 680 * ((u - 0.68) / 0.32);
        phase += (2 * Math.PI * sweep * p) / sampleRate;
        const harmonic =
          Math.sin(phase) * 0.55 + Math.sin(phase * 2.02) * 0.28 + Math.sin(phase * 3.05) * 0.16;
        const grit = rng.range(-0.18, 0.18);
        const env = Math.min(1, t / 0.006) * Math.min(1, (0.24 - t) / 0.025);
        out[i] = Math.tanh((harmonic + grit) * 1.35) * env * 0.68;
      }
      return out;
    }
    case 'comic_splat': {
      const out = alloc(0.26);
      let phase = 0;
      let lp = 0;
      for (let i = 0; i < out.length; i += 1) {
        const t = i / sampleRate;
        const f = Math.max(65, 390 * Math.exp(-t * 14) * p);
        phase += (2 * Math.PI * f) / sampleRate;
        lp += 0.16 * (rng.range(-1, 1) - lp);
        const squelch = 0.5 + 0.5 * Math.sin(2 * Math.PI * 28 * t);
        const env = Math.min(1, t / 0.003) * Math.exp(-t * 11);
        out[i] = Math.tanh((Math.sin(phase) * 0.65 + lp * squelch * 0.9) * 1.4) * env * 0.76;
      }
      return out;
    }
    case 'riser_whoosh': {
      const out = alloc(0.48);
      let phase = 0;
      let lp = 0;
      for (let i = 0; i < out.length; i += 1) {
        const t = i / sampleRate;
        const u = t / 0.48;
        const f = (150 + 1250 * Math.pow(u, 2.2)) * p;
        phase += (2 * Math.PI * f) / sampleRate;
        lp += (0.04 + 0.24 * u) * (rng.range(-1, 1) - lp);
        const env = Math.pow(u, 1.35) * Math.min(1, (0.48 - t) / 0.025);
        out[i] = clamp((Math.sin(phase) * 0.48 + lp * 0.65) * env, -0.95, 0.95) * 0.78;
      }
      return out;
    }
  }
}

export interface SynthVoiceOptions {
  timbre?: VoiceTimbre;
  syllables?: number;
  phraseSeed?: number;
}

function sampleVoiceTimbreWave(timbre: VoiceTimbre, phase: number, modEnv: number): number {
  const norm = ((phase / (2 * Math.PI)) % 1 + 1) % 1;
  switch (timbre) {
    case 'triangle': {
      const tri = 4 * Math.abs(norm - 0.5) - 1;
      return tri * 0.78 + Math.sin(phase * 2) * 0.22;
    }
    case 'sawtooth': {
      const bandSaw =
        (Math.sin(phase) +
          0.5 * Math.sin(phase * 2) +
          0.33 * Math.sin(phase * 3) +
          0.22 * Math.sin(phase * 4) +
          0.14 * Math.sin(phase * 5)) *
        0.58;
      const sub = Math.sin(phase * 0.5) * 0.28;
      return Math.tanh((bandSaw + sub) * 1.25) * 0.85;
    }
    case 'fm_bell': {
      const modIdx = 1.6 * Math.max(0.2, modEnv);
      return Math.sin(phase + modIdx * Math.sin(phase * 2.41)) * 0.78 + Math.sin(phase * 2) * 0.2;
    }
    case 'square': {
      return (
        (Math.sin(phase) +
          0.33 * Math.sin(phase * 3) +
          0.2 * Math.sin(phase * 5) +
          0.12 * Math.sin(phase * 7)) *
        0.72
      );
    }
    case 'sine':
    default:
      return Math.sin(phase) * 0.82 + Math.sin(phase * 2) * 0.18;
  }
}

export function synthVoiceMono(
  voiceId: VoiceId,
  basePitchHz = 520,
  sampleRate = AUDIO_SAMPLE_RATE,
  options?: SynthVoiceOptions,
): Float32Array {
  const base = clamp(basePitchHz, 110, 1200);
  const timbre: VoiceTimbre =
    options?.timbre ??
    (voiceId === 'angry_growl'
      ? 'sawtooth'
      : voiceId === 'sad_whimper'
        ? 'sine'
        : 'triangle');
  const sylCount = options?.syllables !== undefined ? clamp(Math.round(options.syllables), 1, 5) : 1;

  if (sylCount <= 1) {
    const dur = voiceId === 'sad_whimper' ? 0.34 : 0.22;
    const out = new Float32Array(Math.floor(dur * sampleRate));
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
      const rawWave = sampleVoiceTimbreWave(timbre, phase, 1 - u);
      const wave = voiceId === 'angry_growl' && timbre === 'sine' ? Math.tanh(rawWave * 2.3) * 0.72 : rawWave;
      out[i] = wave * env * 0.56;
    }
    return out;
  }

  // Expressive multi-syllable cartoon phrase (matches 0.14s syllable grid for vocalEnvelope lip-sync)
  const rng = createSeededRandom((options?.phraseSeed ?? 1337) + voiceId.length * 97);
  const activeDur = voiceId === 'sad_whimper' ? 0.115 : 0.105;
  const stepDur = 0.14;
  const totalDur = sylCount * stepDur;
  const out = new Float32Array(Math.floor(totalDur * sampleRate));

  const pitchContours: number[] = [];
  for (let s = 0; s < sylCount; s += 1) {
    const u = s / Math.max(1, sylCount - 1);
    if (voiceId === 'happy_chirp') {
      pitchContours.push((s % 2 === 0 ? 0.96 : 1.18) + u * 0.18 + rng.range(-0.04, 0.05));
    } else if (voiceId === 'panic_gasp') {
      pitchContours.push(1.0 + u * 0.42 + rng.range(-0.04, 0.08));
    } else if (voiceId === 'angry_growl') {
      pitchContours.push(0.86 - u * 0.16 + rng.range(-0.05, 0.04));
    } else {
      pitchContours.push(1.05 - u * 0.34 + rng.range(-0.03, 0.03));
    }
  }

  let phase = 0;
  let lp = 0;
  for (let i = 0; i < out.length; i += 1) {
    const t = i / sampleRate;
    const sylIdx = Math.min(sylCount - 1, Math.floor(t / stepDur));
    const localT = t - sylIdx * stepDur;
    if (localT >= activeDur) {
      lp *= 0.85;
      continue;
    }
    const u = localT / activeDur;
    const sylPitchMul = pitchContours[sylIdx]!;
    let f = base * sylPitchMul;
    if (voiceId === 'happy_chirp') {
      f *= 0.92 + 0.32 * Math.sin(u * Math.PI);
    } else if (voiceId === 'panic_gasp') {
      f *= 1.0 + 0.38 * u + 0.06 * Math.sin(t * 72);
    } else if (voiceId === 'angry_growl') {
      f = f * (0.95 - 0.14 * u) + 16 * Math.sin(t * 54);
    } else {
      f *= 1.04 - 0.28 * u;
    }
    phase += (2 * Math.PI * Math.max(70, f)) / sampleRate;
    const env = Math.min(1, localT / 0.012) * Math.min(1, (activeDur - localT) / 0.022);
    const raw = sampleVoiceTimbreWave(timbre, phase, 1 - u);
    // Subtle vowel formant envelope per syllable
    const formantCut = clamp(0.18 + 0.25 * Math.sin(u * Math.PI), 0.1, 0.55);
    lp += formantCut * (raw - lp);
    const shaped = raw * 0.7 + lp * 0.3;
    out[i] = shaped * env * 0.58;
  }
  return out;
}

// === 4. Procedural 4-Mood BGM Generator (Mood-Varied BPM, Phase-Continuous + 25ms Comedy Silence Drop) ===

function moodStepDurationSec(mood: BgmMood): number {
  switch (mood) {
    case 'playful':
      return 30 / 128; // 128 BPM 8th-note bouncy pluck
    case 'scheming':
      return 30 / 108; // 108 BPM 8th-note staccato pizzicato
    case 'intense':
      return 30 / 160; // 160 BPM 8th-note driving synth/snare
    case 'karma':
      return 30 / 138; // 138 BPM 8th-note triumphant bells/brass
    case 'silent':
      return 30 / 120;
  }
}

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
  const chordTable: Record<Exclude<BgmMood, 'silent'>, number[]> = {
    playful: [261.63, 329.63, 392.0, 523.25, 293.66, 349.23, 440.0, 392.0],
    scheming: [220.0, 233.08, 261.63, 220.0, 196.0, 233.08, 246.94, 220.0],
    intense: [164.81, 196.0, 220.0, 246.94, 164.81, 220.0, 261.63, 293.66],
    karma: [293.66, 369.99, 440.0, 587.33, 329.63, 415.3, 493.88, 659.25],
  };

  let changeIdx = 0;
  let activeMood: BgmMood = initialMood;
  let lastNonSilentMood: Exclude<BgmMood, 'silent'> =
    initialMood === 'silent' ? 'playful' : initialMood;
  let prevMood: BgmMood = initialMood;
  let crossfadeRem = 0;
  const crossfadeLen = Math.floor(0.22 * sampleRate);

  // Phase-continuous step + oscillator accumulators
  let stepIndex = 0;
  let stepPhase = 0;
  let melPhase = 0;
  let bassPhase = 0;
  let arpPhase = 0;
  let muteEnv = activeMood === 'silent' ? 0 : 1;
  const duckStep = 1 / Math.max(1, Math.round(0.025 * sampleRate)); // 25ms smooth comedy silence duck
  const rng = createSeededRandom(9091);

  const sampleMoodLayer = (
    mood: Exclude<BgmMood, 'silent'>,
    step: number,
    localT: number,
    mPhase: number,
    bPhase: number,
    aPhase: number,
    noiseSample: number,
  ): number => {
    const seq = chordTable[mood];
    const freq = seq[step % seq.length]!;
    if (mood === 'playful') {
      const pluckEnv = Math.min(1, localT / 0.006) * Math.exp(-localT * 10.5);
      const bassEnv = step % 2 === 0 ? Math.min(1, localT / 0.008) * Math.exp(-localT * 7.5) : 0;
      const normM = ((mPhase / (2 * Math.PI)) % 1 + 1) % 1;
      const tri = 4 * Math.abs(normM - 0.5) - 1;
      const melody = (tri * 0.65 + Math.sin(mPhase) * 0.35) * pluckEnv * 0.25;
      const bass = Math.sin(bPhase) * bassEnv * 0.28;
      const shaker = step % 2 === 1 && localT < 0.028 ? noiseSample * Math.exp(-localT * 95) * 0.06 : 0;
      return melody + bass + shaker;
    }
    if (mood === 'scheming') {
      // Slinky 108 BPM staccato pizzicato bass + sneaking tick
      const stacEnv = Math.min(1, localT / 0.004) * Math.exp(-localT * 20);
      const bassEnv = Math.min(1, localT / 0.005) * Math.exp(-localT * 16);
      const melody = (step % 2 === 0 ? Math.sin(mPhase) * 0.75 + Math.sin(mPhase * 2) * 0.2 : 0) * stacEnv * 0.22;
      const bass = Math.sin(bPhase) * bassEnv * 0.32;
      const woodblock =
        step % 2 === 1 && localT < 0.024
          ? Math.sin(2 * Math.PI * 1180 * localT) * Math.exp(-localT * 110) * 0.09
          : 0;
      return melody + bass + woodblock;
    }
    if (mood === 'intense') {
      // 160 BPM driving synth + snare + hi-hat
      const driveEnv = Math.min(1, localT / 0.004) * Math.exp(-localT * 11);
      const bassEnv = Math.min(1, localT / 0.004) * Math.exp(-localT * 9);
      const synth = Math.tanh((Math.sin(mPhase) + 0.45 * Math.sin(mPhase * 2)) * 1.4) * driveEnv * 0.22;
      const bass = Math.tanh(Math.sin(bPhase) * 1.5) * bassEnv * 0.28;
      const snare =
        step % 4 === 2 && localT < 0.08
          ? (noiseSample * 0.65 + Math.sin(2 * Math.PI * 190 * localT) * 0.35) * Math.exp(-localT * 42) * 0.18
          : 0;
      const hat = localT < 0.022 ? noiseSample * Math.exp(-localT * 120) * 0.07 : 0;
      return synth + bass + snare + hat;
    }
    // 'karma': 138 BPM triumphant FM bells + warm fifths brass pad
    const bellEnv = Math.min(1, localT / 0.005) * Math.exp(-localT * 7.2);
    const padEnv = Math.min(1, localT / 0.02) * Math.exp(-localT * 3.5);
    const bell = Math.sin(mPhase + 1.1 * Math.exp(-localT * 9) * Math.sin(mPhase * 2.0)) * bellEnv * 0.24;
    const brassFifth = (Math.sin(bPhase) * 0.6 + Math.sin(aPhase) * 0.4) * padEnv * 0.24;
    const cymbal = step % 4 === 0 && localT < 0.06 ? noiseSample * Math.exp(-localT * 50) * 0.07 : 0;
    return bell + brassFifth + cymbal;
  };

  const maxSamples = Math.min(totalSamples, Math.floor(durationSec * sampleRate));
  const dt = 1 / sampleRate;
  for (let i = 0; i < maxSamples; i += 1) {
    const t = i / sampleRate;
    while (changeIdx < sortedChanges.length && sortedChanges[changeIdx]!.timeSec <= t) {
      const nextMood = sortedChanges[changeIdx]!.mood;
      if (nextMood !== activeMood) {
        prevMood = activeMood;
        activeMood = nextMood;
        if (nextMood !== 'silent') {
          lastNonSilentMood = nextMood;
        }
        crossfadeRem = nextMood === 'silent' || prevMood === 'silent' ? 0 : crossfadeLen;
      }
      changeIdx += 1;
    }

    const targetMute = activeMood === 'silent' ? 0 : 1;
    if (muteEnv > targetMute) {
      muteEnv = Math.max(targetMute, muteEnv - duckStep);
    } else if (muteEnv < targetMute) {
      muteEnv = Math.min(targetMute, muteEnv + duckStep);
    }

    const effectiveMood = activeMood === 'silent' ? lastNonSilentMood : activeMood;
    const stepDur = moodStepDurationSec(effectiveMood);
    stepPhase += dt / stepDur;
    if (stepPhase >= 1) {
      stepPhase -= 1;
      stepIndex += 1;
    }
    const localT = stepPhase * stepDur;
    const seq = chordTable[effectiveMood];
    const freq = seq[stepIndex % seq.length]!;
    melPhase += (2 * Math.PI * freq) / sampleRate;
    bassPhase += (2 * Math.PI * freq * 0.5) / sampleRate;
    arpPhase += (2 * Math.PI * freq * 1.5) / sampleRate;
    if (melPhase > Math.PI * 2048) melPhase %= Math.PI * 2;
    if (bassPhase > Math.PI * 2048) bassPhase %= Math.PI * 2;
    if (arpPhase > Math.PI * 2048) arpPhase %= Math.PI * 2;

    if (muteEnv <= 0.0001) {
      continue;
    }

    const noiseSample = rng.range(-1, 1);
    let s: number;
    if (crossfadeRem > 0 && prevMood !== 'silent') {
      const alpha = 1 - crossfadeRem / crossfadeLen;
      s =
        sampleMoodLayer(prevMood, stepIndex, localT, melPhase, bassPhase, arpPhase, noiseSample) * (1 - alpha) +
        sampleMoodLayer(effectiveMood, stepIndex, localT, melPhase, bassPhase, arpPhase, noiseSample) * alpha;
      crossfadeRem -= 1;
    } else {
      s = sampleMoodLayer(effectiveMood, stepIndex, localT, melPhase, bassPhase, arpPhase, noiseSample);
    }

    const out = s * volume * muteEnv;
    left[i] = left[i]! + out;
    right[i] = right[i]! + out;
  }
}

// === 5. ITU-R BS.1770-4 K-Weighted Loudness Normalization (-14 LUFS) & 2-Pass -2.0 dBTP Limiter ===

interface BiquadCoeffs {
  b0: number;
  b1: number;
  b2: number;
  a1: number;
  a2: number;
}

function computeBs1770Stage1Shelf(sampleRate: number): BiquadCoeffs {
  // ITU-R BS.1770-4 Stage 1 acoustic head-model high-shelf (+4 dB above ~1.68 kHz)
  const f0 = 1681.974450955533;
  const gDb = 3.999843853973347;
  const q = 0.7071752369554196;
  const k = Math.tan((Math.PI * f0) / sampleRate);
  const vh = Math.pow(10, gDb / 20);
  const vb = Math.pow(vh, 0.4996667741545416);
  const a0 = 1 + k / q + k * k;
  return {
    b0: (vh + (vb * k) / q + k * k) / a0,
    b1: (2 * (k * k - vh)) / a0,
    b2: (vh - (vb * k) / q + k * k) / a0,
    a1: (2 * (k * k - 1)) / a0,
    a2: (1 - k / q + k * k) / a0,
  };
}

function computeBs1770Stage2Rlb(sampleRate: number): BiquadCoeffs {
  // ITU-R BS.1770-4 Stage 2 Revised Low-frequency B-weighting (~38.1 Hz HPF)
  const f0 = 38.13547087602444;
  const q = 0.5003270373238773;
  const k = Math.tan((Math.PI * f0) / sampleRate);
  const a0 = 1 + k / q + k * k;
  return {
    b0: 1 / a0,
    b1: -2 / a0,
    b2: 1 / a0,
    a1: (2 * (k * k - 1)) / a0,
    a2: (1 - k / q + k * k) / a0,
  };
}

export function computeApproximateLufs(
  left: Float32Array,
  right: Float32Array,
  sampleRate = AUDIO_SAMPLE_RATE,
): number {
  const n = left.length;
  if (n === 0) return -70;

  const s1 = computeBs1770Stage1Shelf(sampleRate);
  const s2 = computeBs1770Stage2Rlb(sampleRate);

  // Transposed Direct Form II biquad states per channel (never mutating output PCM!)
  let s1L_z1 = 0, s1L_z2 = 0, s1R_z1 = 0, s1R_z2 = 0;
  let s2L_z1 = 0, s2L_z2 = 0, s2R_z1 = 0, s2R_z2 = 0;

  const subLen = Math.max(1, Math.floor(sampleRate * 0.1)); // 100ms hop sub-blocks
  const subEnergies: number[] = [];
  let subSq = 0;
  let subCount = 0;
  let totalSq = 0;

  for (let i = 0; i < n; i += 1) {
    const inL = left[i]!;
    const inR = right[i]!;

    // Stage 1 (+4 dB high-shelf)
    const y1L = s1.b0 * inL + s1L_z1;
    s1L_z1 = s1.b1 * inL - s1.a1 * y1L + s1L_z2;
    s1L_z2 = s1.b2 * inL - s1.a2 * y1L;

    const y1R = s1.b0 * inR + s1R_z1;
    s1R_z1 = s1.b1 * inR - s1.a1 * y1R + s1R_z2;
    s1R_z2 = s1.b2 * inR - s1.a2 * y1R;

    // Stage 2 (38 Hz RLB high-pass)
    const kwL = s2.b0 * y1L + s2L_z1;
    s2L_z1 = s2.b1 * y1L - s2.a1 * kwL + s2L_z2;
    s2L_z2 = s2.b2 * y1L - s2.a2 * kwL;

    const kwR = s2.b0 * y1R + s2R_z1;
    s2R_z1 = s2.b1 * y1R - s2.a1 * kwR + s2R_z2;
    s2R_z2 = s2.b2 * y1R - s2.a2 * kwR;

    const e = kwL * kwL + kwR * kwR;
    totalSq += e;
    subSq += e;
    subCount += 1;

    if (subCount === subLen) {
      subEnergies.push(subSq);
      subSq = 0;
      subCount = 0;
    }
  }

  // Combine 4 consecutive 100ms sub-blocks -> 400ms blocks with 75% overlap
  const blockSize = subLen * 4;
  const blockEnergies: number[] = [];
  const absThreshEnergy = Math.pow(10, (-70 + 0.691) / 10); // -70 LUFS absolute gate
  for (let j = 0; j + 3 < subEnergies.length; j += 1) {
    const meanSq =
      (subEnergies[j]! + subEnergies[j + 1]! + subEnergies[j + 2]! + subEnergies[j + 3]!) / blockSize;
    if (meanSq > absThreshEnergy) {
      blockEnergies.push(meanSq);
    }
  }

  if (blockEnergies.length === 0) {
    const meanSq = totalSq / Math.max(1, n);
    if (meanSq <= 1e-10) return -70;
    return -0.691 + 10 * Math.log10(meanSq);
  }

  // Relative gate (-10 LU below ungated average)
  let ungatedSum = 0;
  for (let i = 0; i < blockEnergies.length; i += 1) {
    ungatedSum += blockEnergies[i]!;
  }
  const ungatedAvg = ungatedSum / blockEnergies.length;
  const relThresh = ungatedAvg * 0.1;
  let gatedSum = 0;
  let gatedCount = 0;
  for (let i = 0; i < blockEnergies.length; i += 1) {
    const e = blockEnergies[i]!;
    if (e >= relThresh) {
      gatedSum += e;
      gatedCount += 1;
    }
  }
  const finalEnergy = gatedCount > 0 ? gatedSum / gatedCount : ungatedAvg;
  return -0.691 + 10 * Math.log10(Math.max(1e-10, finalEnergy));
}

function runTwoPassLookaheadLimiter(
  left: Float32Array,
  right: Float32Array,
  ceiling: number,
  safetyCeiling: number,
  sampleRate: number,
): void {
  const n = left.length;
  if (n === 0) return;

  const env = new Float32Array(n);
  const holdSamples = Math.max(1, Math.round(0.0025 * sampleRate)); // 2.5ms lookahead hold
  const attackCoeff = Math.exp(-1 / Math.max(1, 0.0018 * sampleRate)); // 1.8ms smooth lookahead pre-attack
  const releaseCoeff = Math.exp(-1 / Math.max(1, 0.065 * sampleRate)); // 65ms smooth release

  // Pass 1 (Backward lookahead peak scan + cubic inter-sample peak check + smooth pre-attack ramp)
  let heldGain = 1.0;
  let holdCounter = 0;
  for (let i = n - 1; i >= 0; i -= 1) {
    const l1 = left[i]!;
    const r1 = right[i]!;
    let peak = Math.max(Math.abs(l1), Math.abs(r1));
    if (i > 0 && i + 2 < n) {
      const interpL = (9 * (l1 + left[i + 1]!) - (left[i - 1]! + left[i + 2]!)) * 0.0625;
      const interpR = (9 * (r1 + right[i + 1]!) - (right[i - 1]! + right[i + 2]!)) * 0.0625;
      peak = Math.max(peak, Math.abs(interpL), Math.abs(interpR));
    }
    const reqGain = peak > ceiling ? ceiling / peak : 1.0;

    if (reqGain <= heldGain) {
      heldGain = reqGain;
      holdCounter = holdSamples;
    } else if (holdCounter > 0) {
      holdCounter -= 1;
    } else {
      heldGain = Math.min(reqGain, 1.0 - (1.0 - heldGain) * attackCoeff);
    }
    env[i] = heldGain;
  }

  // Pass 2 (Forward smooth release + stereo-linked gain application + safety ceiling)
  let curGain = env[0]!;
  for (let i = 0; i < n; i += 1) {
    const targetGain = env[i]!;
    if (targetGain < curGain) {
      curGain = targetGain;
    } else {
      curGain = targetGain - (targetGain - curGain) * releaseCoeff;
    }
    const l = left[i]! * curGain;
    const r = right[i]! * curGain;
    left[i] = clamp(l, -safetyCeiling, safetyCeiling);
    right[i] = clamp(r, -safetyCeiling, safetyCeiling);
  }
}

export function normalizeAndLimitStereo(
  left: Float32Array,
  right: Float32Array,
  targetLufs = TARGET_LUFS,
  sampleRate = AUDIO_SAMPLE_RATE,
): void {
  const currentLufs = computeApproximateLufs(left, right, sampleRate);
  if (currentLufs <= -65) {
    return; // Intentional silent mix (all volumes = 0)
  }

  const gainDb = clamp(targetLufs - currentLufs, -18, 24);
  const gainLinear = Math.pow(10, gainDb / 20);
  for (let i = 0; i < left.length; i += 1) {
    left[i] = left[i]! * gainLinear;
    right[i] = right[i]! * gainLinear;
  }

  runTwoPassLookaheadLimiter(
    left,
    right,
    LIMITER_CEILING_LINEAR,
    LIMITER_SAFETY_CEILING_LINEAR,
    sampleRate,
  );

  // Closed-loop makeup trim (up to 3 passes) if extreme transient limiting pulled LUFS > 0.35 LU below target
  for (let pass = 0; pass < 3; pass += 1) {
    const postLufs = computeApproximateLufs(left, right, sampleRate);
    if (postLufs <= -65 || postLufs >= targetLufs - 0.35) {
      break;
    }
    const makeupDb = clamp(targetLufs - postLufs, 0, 10);
    if (makeupDb < 0.05) break;
    const makeupLinear = Math.pow(10, makeupDb / 20);
    for (let i = 0; i < left.length; i += 1) {
      left[i] = left[i]! * makeupLinear;
      right[i] = right[i]! * makeupLinear;
    }
    runTwoPassLookaheadLimiter(
      left,
      right,
      LIMITER_CEILING_LINEAR,
      LIMITER_SAFETY_CEILING_LINEAR,
      sampleRate,
    );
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
      const mono = synthVoiceMono(ev.voiceId, ev.basePitchHz ?? 540, AUDIO_SAMPLE_RATE, {
        timbre: ev.timbre,
        syllables: ev.syllables,
        phraseSeed: ev.phraseSeed,
      });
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
        mono = synthVoiceMono(ev.voiceId, ev.basePitchHz ?? 520, this.ctx.sampleRate, {
          timbre: ev.timbre,
          syllables: ev.syllables,
          phraseSeed: ev.phraseSeed,
        });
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
