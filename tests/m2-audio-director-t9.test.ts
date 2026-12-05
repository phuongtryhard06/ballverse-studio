import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { describe, expect, it } from 'vitest';
import {
  AUDIO_SAMPLE_RATE,
  LIMITER_SAFETY_CEILING_LINEAR,
  computeApproximateLufs,
  normalizeAndLimitStereo,
  renderOfflineAudioPcm,
  synthSfxMono,
  synthVoiceMono,
} from '../src/engine/AudioEngine';
import { registerNodeFonts } from '../src/engine/fonts';
import {
  compileLongFormPromptWithSummary,
  compileStoryPair,
} from '../src/engine/PromptDirector';
import { getBuiltinPresets } from '../src/engine/templates';
import { T9LongStoryAdventureMovieEngine } from '../src/engine/templates/T9_LongStoryAdventureMovie';
import {
  FIXED_DT,
  type AudioEvent,
  type BgmMood,
  type Canvas2DLike,
  type EpisodeConfig,
  type SfxId,
  type T9Params,
  type VoiceTimbre,
} from '../src/engine/types';
import { validateEpisodeConfig } from '../src/engine/validation';

const ROOT_DIR = path.resolve(__dirname, '..');

function sha256(buf: Buffer | Uint8Array): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

describe('Milestone M2 — Audio Mastering/Foley/Voices, PromptDirector T9 Fixes & T9 Full Acting/Camera Integration', () => {
  it('computes ITU-R BS.1770-4 K-weighted LUFS (high-shelf boosts ~3kHz over 100Hz) and limits hot transients <= -1.95 dBTP', () => {
    const dur = 1.6;
    const n = Math.floor(dur * AUDIO_SAMPLE_RATE);
    const makeStereoSine = (freqHz: number, amp: number): { l: Float32Array; r: Float32Array } => {
      const l = new Float32Array(n);
      const r = new Float32Array(n);
      for (let i = 0; i < n; i += 1) {
        const s = Math.sin((2 * Math.PI * freqHz * i) / AUDIO_SAMPLE_RATE) * amp;
        l[i] = s;
        r[i] = s;
      }
      return { l, r };
    };

    const lowTone = makeStereoSine(100, 0.25);
    const midTone = makeStereoSine(1000, 0.25);
    const highTone = makeStereoSine(3000, 0.25);
    const lufsLow = computeApproximateLufs(lowTone.l, lowTone.r);
    const lufsMid = computeApproximateLufs(midTone.l, midTone.r);
    const lufsHigh = computeApproximateLufs(highTone.l, highTone.r);
    // ITU-R BS.1770-4 combined Stage 1 (+4 dB shelf) + Stage 2 (38 Hz RLB):
    // 1 kHz stereo amp=0.25 -> ~ -12.04 LUFS; 3 kHz vs 100 Hz -> ~ +4.94 dB
    expect(Math.abs(lufsMid - (-12.04))).toBeLessThan(0.2);
    expect(lufsHigh - lufsLow).toBeGreaterThan(4.4);
    expect(lufsHigh - lufsLow).toBeLessThan(5.5);

    // Hot sparse transient mix normalized & limited by 2-pass lookahead limiter
    const hotL = new Float32Array(n);
    const hotR = new Float32Array(n);
    for (let i = 0; i < n; i += 1) {
      const t = i / AUDIO_SAMPLE_RATE;
      hotL[i] = Math.sin(2 * Math.PI * 330 * t) * 0.14;
      hotR[i] = Math.sin(2 * Math.PI * 330 * t) * 0.14;
    }
    // Inject extreme +9 dBFS transient bursts
    for (let k = 0; k < 400; k += 1) {
      const idx = Math.floor(n * 0.5) + k;
      const env = Math.sin((k / 400) * Math.PI);
      hotL[idx] = Math.sin(k * 0.45) * 2.8 * env;
      hotR[idx] = Math.sin(k * 0.45) * 2.8 * env;
    }

    normalizeAndLimitStereo(hotL, hotR, -14.0);
    let maxAbs = 0;
    for (let i = 0; i < n; i += 1) {
      maxAbs = Math.max(maxAbs, Math.abs(hotL[i]!), Math.abs(hotR[i]!));
    }
    expect(maxAbs).toBeLessThanOrEqual(LIMITER_SAFETY_CEILING_LINEAR + 1e-5);
    const finalLufs = computeApproximateLufs(hotL, hotR);
    expect(finalLufs).toBeGreaterThan(-15.0);
    expect(finalLufs).toBeLessThan(-13.2);
  });

  it('synthesizes all 10 new Foley SfxIds, all 5 VoiceTimbres with multi-syllables, and mood-varied BGM with 25ms silent drop', () => {
    const newSfx: SfxId[] = [
      'roll_tick',
      'footstep_patter',
      'drill_buzz',
      'bubble_bloop',
      'ice_crack',
      'fire_whoosh',
      'spring_boing',
      'record_scratch',
      'comic_splat',
      'riser_whoosh',
    ];
    const sfxHashes = new Set<string>();
    for (const sfx of newSfx) {
      const mono = synthSfxMono(sfx, 1.0);
      expect(mono.length, `${sfx} sample length`).toBeGreaterThan(1000);
      let peak = 0;
      for (let i = 0; i < mono.length; i += 1) {
        peak = Math.max(peak, Math.abs(mono[i]!));
      }
      expect(peak, `${sfx} non-silent`).toBeGreaterThan(0.1);
      expect(peak, `${sfx} headroom`).toBeLessThanOrEqual(0.98);
      sfxHashes.add(sha256(new Uint8Array(mono.buffer)));
    }
    expect(sfxHashes.size).toBe(10);

    // Voice timbres & multi-syllable phrases
    const timbres: VoiceTimbre[] = ['triangle', 'sawtooth', 'fm_bell', 'square', 'sine'];
    const timbreHashes = new Set<string>();
    for (const timbre of timbres) {
      const mono = synthVoiceMono('happy_chirp', 520, AUDIO_SAMPLE_RATE, {
        timbre,
        syllables: 3,
        phraseSeed: 77,
      });
      expect(mono.length).toBeGreaterThan(15000);
      timbreHashes.add(sha256(new Uint8Array(mono.buffer)));
    }
    expect(timbreHashes.size).toBe(5);

    // Verify renderOfflineAudioPcm forwards timbre & syllables differently from default
    const baseEv: AudioEvent = {
      frameIndex: 0,
      timeSec: 0,
      type: 'voice',
      voiceId: 'happy_chirp',
      basePitchHz: 600,
      gain: 0.9,
    };
    const pcmA = renderOfflineAudioPcm([{ ...baseEv, timbre: 'triangle', syllables: 1 }], 1.2, {
      masterVolume: 0.9,
      noteVolume: 0,
      sfxVolume: 0.9,
      bgmVolume: 0,
      scale: 'pentatonic_major',
      instrument: 'marimba',
      bgmEnabled: false,
    });
    const pcmB = renderOfflineAudioPcm([{ ...baseEv, timbre: 'fm_bell', syllables: 4, phraseSeed: 42 }], 1.2, {
      masterVolume: 0.9,
      noteVolume: 0,
      sfxVolume: 0.9,
      bgmVolume: 0,
      scale: 'pentatonic_major',
      instrument: 'marimba',
      bgmEnabled: false,
    });
    expect(Buffer.from(pcmA.left.buffer).equals(Buffer.from(pcmB.left.buffer))).toBe(false);

    // Verify BGM varies by mood & 'silent' ducks cleanly to 0 within 25ms
    const moodBuffers: Buffer[] = [];
    for (const mood of ['playful', 'scheming', 'intense', 'karma'] as BgmMood[]) {
      const pcm = renderOfflineAudioPcm([], 2.5, {
        masterVolume: 0.9,
        noteVolume: 0,
        sfxVolume: 0,
        bgmVolume: 0.7,
        scale: 'pentatonic_major',
        instrument: 'marimba',
        bgmEnabled: true,
        bgmMood: mood,
      });
      moodBuffers.push(Buffer.from(pcm.left.buffer));
    }
    expect(new Set(moodBuffers.map((b) => sha256(b))).size).toBe(4);

    // Silent mood duck test (starts intense, drops to silent at t=0.5s)
    const silentPcm = renderOfflineAudioPcm(
      [
        { frameIndex: 0, timeSec: 0, type: 'bgm_mood', bgmMood: 'intense' },
        { frameIndex: 30, timeSec: 0.5, type: 'bgm_mood', bgmMood: 'silent' },
      ],
      1.5,
      {
        masterVolume: 0.9,
        noteVolume: 0,
        sfxVolume: 0,
        bgmVolume: 0.7,
        scale: 'pentatonic_major',
        instrument: 'marimba',
        bgmEnabled: true,
        bgmMood: 'intense',
      },
    );
    const afterDuckStart = Math.round(0.55 * AUDIO_SAMPLE_RATE);
    let maxAfterDuck = 0;
    for (let i = afterDuckStart; i < silentPcm.left.length; i += 1) {
      maxAfterDuck = Math.max(maxAfterDuck, Math.abs(silentPcm.left[i]!));
    }
    expect(maxAfterDuck).toBe(0);
  });

  it('fixes duplicate Chapters in metadata.json, mid-word topic truncation, and PromptDirector T9 beat/scenery/shake/hudStyle output', () => {
    const pair = compileStoryPair({
      prompt: 'Vex buried Pip at the center of the earth 6,371 km odyssey across volcano lava and ocean harbor',
      language: 'en',
      fps: 30,
      seed: 424242,
    });
    const cfg = pair.longForm.config;
    expect(validateEpisodeConfig(cfg).valid).toBe(true);
    expect(cfg.title).not.toContain('ac...');

    // Metadata description must contain exactly ONE Chapters: block
    const t9 = new T9LongStoryAdventureMovieEngine();
    t9.init(cfg.seed, cfg);
    const meta = t9.getMetadata();
    const chapHeaders = meta.description.match(/Chapters:/gi) ?? [];
    expect(chapHeaders).toHaveLength(1);

    // Verify legacy r2_paired_long_16x9.json also produces exactly 1 Chapters: block via buildEpisodeMetadata
    const legacyCfg = JSON.parse(
      fs.readFileSync(path.join(ROOT_DIR, 'episodes', 'r2_paired_long_16x9.json'), 'utf8'),
    ) as EpisodeConfig;
    const legacyT9 = new T9LongStoryAdventureMovieEngine();
    legacyT9.init(legacyCfg.seed, legacyCfg);
    const legacyMeta = legacyT9.getMetadata();
    expect(legacyMeta.description.match(/Chapters:/gi) ?? []).toHaveLength(1);

    // Check PromptDirector T9 structural upgrades
    const params = cfg.params as unknown as T9Params;
    expect(params.hudStyle).toBe('depth_ruler');
    expect(params.silentActing).toBe(true);
    expect(params.showCinematicBars).toBe(false);

    for (const act of params.acts) {
      expect(act.beats).toHaveLength(4);
      const specSet = new Set(act.beats.map((b) => JSON.stringify(b.beatSpec)));
      const propsSet = new Set(act.beats.map((b) => JSON.stringify(b.props)));
      expect(specSet.size).toBe(4);
      expect(propsSet.size).toBe(4);
      for (const beat of act.beats) {
        if (beat.screenShake !== undefined) {
          expect(beat.screenShake).toBeGreaterThanOrEqual(0);
          expect(beat.screenShake).toBeLessThanOrEqual(0.85);
        }
      }
    }

    // Non-underground adventure uses 'level_dots'
    const worldAdventure = compileLongFormPromptWithSummary({
      prompt: 'Pip journeys around sunny village, desert pyramids, and snowy mountains to save the donut',
      templateId: 'T9_LongStoryAdventureMovie',
      durationSec: 125,
      fps: 30,
    });
    const wp = worldAdventure.config.params as unknown as T9Params;
    expect(wp.hudStyle).toBe('level_dots');
    expect(wp.silentActing).toBe(true);

    // Adversarial PromptDirector regression checks (auto & T9): zero weak-token T6/Titanic/Sports hijacking,
    // zero consecutive duplicate sceneries, prompt-aligned environments, and close_up_hero -> tetheredCam: 'villain'
    const adversarialCases = [
      {
        id: 'underground_core_heist',
        prompt: 'Vex trapped Pip inside an underground drill shaft heading to the molten lava core',
        expectedHud: 'depth_ruler',
        expectedScenery: 'volcano_lava',
        unexpectedBp: undefined,
      },
      {
        id: 'space_moon_rescue',
        prompt: "Pip launches into deep space moon rescue mission to save Brik from Vex's lunar crater base",
        expectedHud: 'level_dots',
        expectedScenery: 'deep_space_glass',
        expectedVariant: 'moon_surface',
        unexpectedBp: 'bp_long_how_deep_can_pip_go_15',
      },
      {
        id: 'cozy_garden_prank',
        prompt: 'Cozy garden prank war where Pip and Brik sneak past Vex with cactus pots and chili peppers',
        expectedHud: 'level_dots',
        expectedScenery: 'sunny_village',
        expectedVariant: 'cozy_garden',
        unexpectedBp: 'bp_long_vex_vs_pip_10_rounds_vex',
      },
    ] as const;

    for (const tc of adversarialCases) {
      for (const reqTpl of ['auto', 'T9_LongStoryAdventureMovie'] as const) {
        const res = compileLongFormPromptWithSummary({
          prompt: tc.prompt,
          templateId: reqTpl,
          durationSec: 185,
          fps: 30,
          format: '16:9',
        });
        expect(res.summary.templateId, `${tc.id} (${reqTpl})`).toBe('T9_LongStoryAdventureMovie');
        if (tc.unexpectedBp) {
          expect(res.summary.blueprintId).not.toBe(tc.unexpectedBp);
        }
        const tp = res.config.params as unknown as T9Params;
        expect(tp.hudStyle, `${tc.id} hudStyle`).toBe(tc.expectedHud);
        expect(tp.silentActing).toBe(true);
        expect(res.summary.chapters.some((c) => c.scenery === tc.expectedScenery)).toBe(true);
        if ('expectedVariant' in tc && tc.expectedVariant) {
          expect(tp.acts.some((a) => a.variant === tc.expectedVariant)).toBe(true);
        }
        // Zero consecutive duplicate scenery themes
        for (let i = 1; i < res.summary.chapters.length; i += 1) {
          expect(res.summary.chapters[i]!.scenery).not.toBe(res.summary.chapters[i - 1]!.scenery);
        }
        // Reviewer polish: close_up_hero must tether villain reaction bubble, not hero
        for (const act of tp.acts) {
          for (const beat of act.beats) {
            if (beat.cameraShot === 'close_up_hero') {
              expect(['villain', 'both']).toContain(beat.tetheredCam);
            }
          }
        }
      }
    }

    // T6_LongSizeComparison must also have zero consecutive duplicate sceneries across all 6 chapters
    const t6Compiled = compileLongFormPromptWithSummary({
      prompt: 'Pip eats everything size comparison to infinity',
      templateId: 'T6_LongSizeComparison',
      durationSec: 185,
      fps: 30,
      format: '16:9',
    });
    expect(t6Compiled.summary.chapters).toHaveLength(6);
    for (let i = 1; i < t6Compiled.summary.chapters.length; i += 1) {
      expect(t6Compiled.summary.chapters[i]!.scenery).not.toBe(t6Compiled.summary.chapters[i - 1]!.scenery);
    }
  });

  it('executes full M2 T9 features (cameraShots, tethered zoom, thoughtChain, polaroidCard, comicPopup, heldProps, materials, Foley, HUD modes) while preserving classic backward compatibility', async () => {
    await registerNodeFonts();
    const base = getBuiltinPresets().find((p) => p.templateId === 'T9_LongStoryAdventureMovie')!.config;

    const m2ShowcaseCfg: EpisodeConfig = {
      ...base,
      id: 'm2_t9_feature_check',
      fps: 30,
      format: '16:9',
      durationSec: 12,
      params: {
        movieTitle: 'M2 FULL SHOWCASE',
        logline: 'Silent acting & camera showcase',
        showCinematicBars: false,
        hudStyle: 'level_dots',
        silentActing: true,
        endingCardText: 'FIN',
        acts: [
          {
            actNumber: 1,
            levelNumber: 1,
            title: 'Garden Mystery',
            locationLabel: 'COZY GARDEN',
            scenery: 'sunny_village',
            variant: 'cozy_garden',
            weather: 'clear',
            transitionIn: 'none',
            durationSec: 5,
            bgmMood: 'playful',
            narrationSubtitle: 'SUBTITLE MUST BE SUPPRESSED',
            hudStyle: 'level_dots',
            silentActing: true,
            beats: [
              {
                offsetRatio: 0,
                caption: 'CAPTION MUST BE SUPPRESSED',
                action: 'travel',
                stageAction: 'enter_left',
                cameraShot: 'wide_establishing',
                tetheredCam: 'none',
                thoughtChain: { actor: 'hero', icons: ['sprout', 'heart'], arrow: true },
                heldProps: { hero: { propId: 'watering_can', handSide: 'right', state: 0.7 } },
                props: [
                  { propId: 'sprout_pot', pos: { x: 0.55, y: 0.72 }, role: 'goal' },
                  { propId: 'wooden_crate', pos: { x: 0.72, y: 0.72 }, role: 'obstacle' },
                ],
                heroPos: { x: 0.25, y: 0.7 },
                villainPos: { x: 0.8, y: 0.7 },
                heroExpression: 'happy',
                villainExpression: 'evil',
                voice: 'happy_chirp',
                cameraZoom: 0.94,
              },
              {
                offsetRatio: 0.5,
                caption: 'FLASHBACK!',
                action: 'argument',
                stageAction: 'reaction_cutaway',
                cameraShot: 'dutch_tilt',
                cameraTiltDeg: 9,
                tetheredCam: 'both',
                polaroidCard: { title: 'OLD DAYS', scenery: 'sunny_village', heroExpr: 'happy', villainExpr: 'happy' },
                comicPopup: { text: 'WAIT WHAT?!', target: 'villain', color: '#FEE364' },
                heroMaterial: 'frozen_ice',
                villainMaterial: 'soot_burnt',
                heroSquash: { sx: 1.18, sy: 0.85 },
                heroPos: { x: 0.38, y: 0.7 },
                villainPos: { x: 0.72, y: 0.7 },
                memePos: { x: 0.18, y: 0.7 },
                heroExpression: 'surprised',
                villainExpression: 'panic',
                voice: 'angry_growl',
                cameraZoom: 1.55,
              },
            ],
          },
          {
            actNumber: 2,
            levelNumber: 2,
            title: 'Elevator Shaft',
            locationLabel: 'SHAFT 04',
            scenery: 'concrete_vault',
            variant: 'underground_shaft',
            levelStencil: '4',
            shaftDirection: 'down',
            depthStartMeters: 120,
            depthEndMeters: 2400,
            weather: 'clear',
            transitionIn: 'slide_pan',
            durationSec: 5,
            bgmMood: 'intense',
            narrationSubtitle: 'SUBTITLE SUPPRESSED',
            hudStyle: 'depth_ruler',
            silentActing: true,
            beats: [
              {
                offsetRatio: 0,
                caption: '',
                action: 'trap_dodge',
                stageAction: 'elevator_transit',
                cameraShot: 'vertical_shaft',
                tetheredCam: 'villain',
                heroPos: { x: 0.45, y: 0.6 },
                villainPos: { x: 0.75, y: 0.7 },
                heroExpression: 'panic',
                villainExpression: 'smug',
                sfx: 'drill_buzz',
                cameraZoom: 1.2,
              },
            ],
          },
        ],
      },
    };

    const eng = new T9LongStoryAdventureMovieEngine();
    eng.init(777, m2ShowcaseCfg);

    const allEvents: AudioEvent[] = [];
    const renderFrames: string[] = [];
    for (let f = 0; f < 300; f += 1) {
      eng.step(1 / 30);
      allEvents.push(...eng.drainAudioEvents());
      if (f === 45 || f === 120 || f === 210) {
        const c = createCanvas(640, 360);
        eng.render(c.getContext('2d') as unknown as Canvas2DLike, 640, 360, { showSafeZones: false });
        renderFrames.push(sha256(c.data()));
      }
    }
    expect(new Set(renderFrames).size).toBe(3);

    // Check voice events carry timbre, syllables & stereo panning
    const voiceEvs = allEvents.filter((e) => e.type === 'voice');
    expect(voiceEvs.length).toBeGreaterThanOrEqual(2);
    expect(voiceEvs.some((v) => v.timbre === 'triangle' && (v.syllables ?? 0) >= 2)).toBe(true);
    expect(voiceEvs.some((v) => v.timbre === 'sawtooth' && (v.pan ?? 0) > 0.1)).toBe(true);

    // Check mid-beat Foley events fired
    const sfxIds = new Set(allEvents.filter((e) => e.type === 'sfx').map((e) => e.sfxId));
    expect(sfxIds.has('roll_tick')).toBe(true);
    expect(sfxIds.has('record_scratch')).toBe(true);
    expect(sfxIds.has('drill_buzz')).toBe(true);

    // Verify classic ep09 config backward compatibility
    const ep09 = JSON.parse(
      fs.readFileSync(path.join(ROOT_DIR, 'episodes', 'ep09_story_movie_16x9.json'), 'utf8'),
    ) as EpisodeConfig;
    const ep09Eng = new T9LongStoryAdventureMovieEngine();
    ep09Eng.init(ep09.seed, ep09);
    for (let f = 0; f < 90; f += 1) ep09Eng.step(FIXED_DT);
    const ep09Canvas = createCanvas(640, 360);
    ep09Eng.render(ep09Canvas.getContext('2d') as unknown as Canvas2DLike, 640, 360, { showSafeZones: false });
    expect(ep09Canvas.data().some((b) => b > 100)).toBe(true);
  });
});
