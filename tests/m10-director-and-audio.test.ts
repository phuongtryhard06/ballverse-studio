import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { IP_DENYLIST_PATTERNS, assertZeroIpLeaks } from '../src/cli/crawl';
import { AUDIO_SAMPLE_RATE, renderOfflineAudioPcm } from '../src/engine/AudioEngine';
import {
  ALL_STORY_BLUEPRINTS,
  HARVESTED_STORY_BLUEPRINTS,
  LONG_FORM_STORY_BLUEPRINTS,
  SHORTS_STORY_BLUEPRINTS,
  compileLongFormPromptWithSummary,
  compileStoryPair,
  sanitizeBeatCaption,
  sanitizeOriginalIpText,
  truncateHookAtWordBoundary,
} from '../src/engine/PromptDirector';
import { getBuiltinPresets } from '../src/engine/templates';
import { T9LongStoryAdventureMovieEngine } from '../src/engine/templates/T9_LongStoryAdventureMovie';
import type {
  AudioEvent,
  EpisodeConfig,
  T2Params,
  T3Params,
  T4Params,
  T5Params,
  T6Params,
  T7Params,
  T8Params,
  T9Params,
  T10Params,
} from '../src/engine/types';
import { validateEpisodeConfig } from '../src/engine/validation';

const ROOT_DIR = path.resolve(__dirname, '..');

describe('M10 — 95-Blueprint PromptDirector, compileStoryPair, Grounded T9, 30fps Audio & Paired Presets', () => {
  it('wires all 95 blueprints (35 Long + 60 Shorts, 827+ beats) while preserving Vietnamese T7-T10 detection and multi-world T1.53', () => {
    expect(LONG_FORM_STORY_BLUEPRINTS.length).toBeGreaterThanOrEqual(35);
    expect(SHORTS_STORY_BLUEPRINTS.length).toBeGreaterThanOrEqual(60);
    expect(HARVESTED_STORY_BLUEPRINTS.length).toBe(ALL_STORY_BLUEPRINTS.length);
    expect(HARVESTED_STORY_BLUEPRINTS.length).toBeGreaterThanOrEqual(95);

    const totalBeats = HARVESTED_STORY_BLUEPRINTS.reduce((acc, b) => acc + (b.storyBeats?.length ?? 0), 0);
    expect(totalBeats).toBeGreaterThanOrEqual(827);

    // Explicit T1.54 & T7..T10 Vietnamese prompt detection must stay intact
    const t7 = compileLongFormPromptWithSummary({
      prompt: 'Vượt 12 tầng tháp bảo mật đầy tia laser, máy ép, lò lửa và bẫy trọng lực của Vex để đoạt kho báu donut bí mật',
      durationRange: { minSec: 150, maxSec: 238 },
      format: '16:9',
    });
    expect(t7.summary.templateId).toBe('T7_Long100DoorsEscape');
    expect(t7.summary.blueprintId).toBeDefined();
    expect((t7.config.params as unknown as T7Params).rooms.some((r) => Boolean(r.stageAction && r.beatSpec))).toBe(true);

    const t8 = compileLongFormPromptWithSummary({
      prompt: 'Đấu trường tiến hóa 12 tier sinh tồn battle royale trên cầu kính',
      durationSec: 224,
    });
    expect(t8.summary.templateId).toBe('T8_LongEvolutionTournament');
    expect((t8.config.params as unknown as T8Params).rounds.some((r) => Boolean(r.stageAction))).toBe(true);

    const t9 = compileLongFormPromptWithSummary({
      prompt: 'Phiêu lưu vòng quanh thế giới 8 vùng đất từ làng quê nắng đẹp, sa mạc kim tự tháp, Nam Cực băng giá đến núi lửa dung nham và vũ trụ sâu thẳm',
      durationRange: { minSec: 150, maxSec: 238 },
      format: '16:9',
    });
    expect(t9.summary.templateId).toBe('T9_LongStoryAdventureMovie');
    expect(t9.summary.estimatedChapters).toBeGreaterThanOrEqual(6);
    expect(t9.summary.sceneries.length).toBeGreaterThanOrEqual(4);

    const t10 = compileLongFormPromptWithSummary({
      prompt: 'Đại chiến 6 Boss khổng lồ và nâng cấp giáp vũ khí từ đồng lên giáp thần Nova',
      durationSec: 247,
      fps: 30,
    });
    expect(t10.summary.templateId).toBe('T10_LongVsBossRush');
    expect((t10.config.params as unknown as T10Params).bosses.some((b) => Boolean(b.stageAction))).toBe(true);

    // T4, T5, T6 StoryBeatSpec & scenery forwarding
    const t5 = compileLongFormPromptWithSummary({
      prompt: "What's Inside Vex's VAULT? 12 security levels",
      blueprintId: 'bp_long_what_s_inside_vex_s_vault',
      format: '16:9',
    });
    expect(t5.summary.templateId).toBe('T5_Long12StagesHeist');
    const t5Params = t5.config.params as unknown as T5Params;
    expect(t5Params.stages.length).toBeGreaterThanOrEqual(6);
    expect(t5Params.stages.some((s) => Boolean(s.stageAction && s.beatSpec && s.scenery))).toBe(true);

    const t4Bp = LONG_FORM_STORY_BLUEPRINTS.find((b) => b.recommendedTemplate === 'T4_Long10LivesGauntlet')!;
    const t4 = compileLongFormPromptWithSummary({
      prompt: t4Bp.titleEn,
      blueprintId: t4Bp.id,
      format: '16:9',
    });
    expect(t4.summary.templateId).toBe('T4_Long10LivesGauntlet');
    expect((t4.config.params as unknown as T4Params).levels.some((l) => Boolean(l.scenery && l.stageAction))).toBe(true);

    const t6 = compileLongFormPromptWithSummary({
      prompt: 'Pip eats every food to infinity',
      blueprintId: 'bp_long_pip_eats_every_food_every_bite',
      format: '16:9',
    });
    expect(t6.summary.templateId).toBe('T6_LongSizeComparison');
    const t6Params = t6.config.params as unknown as T6Params;
    expect(t6Params.chapters.every((ch) => Boolean(ch.scenery))).toBe(true);
    expect(t6Params.chapters.some((ch) => ch.variant === 'picnic_meadow')).toBe(true);
  });

  it('sanitizes competitor IP derivatives, handles, hashtags, and URLs cleanly with zero IP leaks', () => {
    const dirtyPrompt =
      'Seeds and Seedpite team up with Kevinette on Nokia3310 in Minecraft against seed_boss @seedpit #seedpite https://youtu.be/abc123!';
    const cleaned = sanitizeOriginalIpText(dirtyPrompt);
    for (const pat of IP_DENYLIST_PATTERNS) {
      expect(pat.test(cleaned), `Cleaned string matched ${pat}: ${cleaned}`).toBe(false);
    }
    expect(/\b(seed|kevin|seedpit|nokia)\b/i.test(cleaned)).toBe(false);

    const compiled = compileLongFormPromptWithSummary({
      prompt: dirtyPrompt,
      durationRange: { minSec: 150, maxSec: 238 },
      characters: {
        hero: { name: 'Seedpite' },
        villain: { name: 'Kevinette' },
      },
    });
    assertZeroIpLeaks(compiled.config, 'compiled.config');
    assertZeroIpLeaks(compiled.summary, 'compiled.summary');
  });

  it('exports compileStoryPair returning synchronized 16:9 + 9:16 configs, mutual relatedVideoTitle, and ascending beatMap', () => {
    const pair = compileStoryPair({
      prompt: 'Vex buried Pip at the center of the earth 6,371 km odyssey across volcano lava and ocean harbor',
      language: 'en',
      fps: 30,
      seed: 424242,
    });

    expect(pair.sharedStoryId).toMatch(/^pair_/);
    expect(pair.blueprintId).toBe(pair.longForm.summary.blueprintId);
    expect(pair.shortsBlueprintId).toBe(pair.shorts.summary.blueprintId);

    expect(pair.longForm.config.format).toBe('16:9');
    expect(pair.shorts.config.format).toBe('9:16');
    expect(pair.longForm.config.fps).toBe(30);
    expect(pair.shorts.config.fps).toBe(30);

    expect(validateEpisodeConfig(pair.longForm.config).valid).toBe(true);
    expect(validateEpisodeConfig(pair.shorts.config).valid).toBe(true);

    expect(pair.longForm.config.youtubeMeta?.relatedVideoTitle).toBe(pair.shorts.config.title);
    expect(pair.shorts.config.youtubeMeta?.relatedVideoTitle).toBe(pair.longForm.config.title);

    expect(pair.longForm.config.characters.hero.name).toBe(pair.shorts.config.characters.hero.name);
    expect(pair.longForm.config.characters.villain.name).toBe(pair.shorts.config.characters.villain.name);

    expect(pair.beatMap.length).toBeGreaterThanOrEqual(3);
    let prevLongStart = -1;
    let prevShortStart = -1;
    for (const entry of pair.beatMap) {
      expect(entry.longTimeRangeSec[0]).toBeGreaterThanOrEqual(prevLongStart);
      expect(entry.longTimeRangeSec[1]).toBeGreaterThan(entry.longTimeRangeSec[0]);
      expect(entry.shortsTimeRangeSec[0]).toBeGreaterThanOrEqual(prevShortStart);
      expect(entry.shortsTimeRangeSec[1]).toBeGreaterThan(entry.shortsTimeRangeSec[0]);
      prevLongStart = entry.longTimeRangeSec[0];
      prevShortStart = entry.shortsTimeRangeSec[0];
    }
    assertZeroIpLeaks(pair, 'compileStoryPair');
  });

  it('wires Shorts blueprints (T1, T2, T3) into buildShortTemplateParams including S1_Drama3Part, cameraFocus, and StoryBeatSpecs', () => {
    const t1Bp = SHORTS_STORY_BLUEPRINTS.find((b) => b.recommendedTemplate === 'T1_ShortsPhysicsNote')!;
    const t2Bp = SHORTS_STORY_BLUEPRINTS.find((b) => b.recommendedTemplate === 'T2_ShortsMultiplier')!;
    const s1Bp = SHORTS_STORY_BLUEPRINTS.find((b) => b.archetype === 'S1_Drama3Part')!;

    const t1 = compileLongFormPromptWithSummary({
      prompt: t1Bp.titleEn,
      blueprintId: t1Bp.id,
      format: '9:16',
      durationRange: { minSec: 26, maxSec: 56 },
    });
    expect(t1.summary.templateId).toBe('T1_ShortsPhysicsNote');
    expect(t1.summary.chapters.length).toBeGreaterThanOrEqual(3);
    expect(validateEpisodeConfig(t1.config).valid).toBe(true);

    const t2 = compileLongFormPromptWithSummary({
      prompt: t2Bp.titleEn,
      blueprintId: t2Bp.id,
      format: '9:16',
      durationRange: { minSec: 26, maxSec: 56 },
    });
    expect(t2.summary.templateId).toBe('T2_ShortsMultiplier');
    const t2p = t2.config.params as unknown as T2Params;
    expect(t2p.tiers.length).toBeGreaterThanOrEqual(4);
    expect(t2p.tiers.every((t) => Boolean(t.scenery && t.stageAction && t.beatSpec))).toBe(true);
    expect(validateEpisodeConfig(t2.config).valid).toBe(true);

    const s1 = compileLongFormPromptWithSummary({
      prompt: s1Bp.titleEn,
      blueprintId: s1Bp.id,
      format: '9:16',
      durationRange: { minSec: 26, maxSec: 56 },
    });
    expect(s1.summary.templateId).toBe('T3_ShortsDrama3Part');
    expect(s1.config.hookText).toBe('');
    const s1p = s1.config.params as unknown as T3Params;
    expect(s1p.scenes.length).toBeGreaterThanOrEqual(4);
    expect(s1p.scenes.every((sc) => Boolean(sc.scenery && sc.variant && sc.beats[0]?.stageAction && sc.beats[0]?.cameraFocus))).toBe(true);
    expect(validateEpisodeConfig(s1.config).valid).toBe(true);
  });

  it('keeps buildT9StoryParams characters grounded at floorY - r (not floating at 0.54..0.68) and lifts only on jump/backfire beats', () => {
    const t9 = compileLongFormPromptWithSummary({
      prompt: 'Hành trình phiêu lưu của Pip vượt sa mạc, đại dương và núi lửa chống lại Vex',
      templateId: 'T9_LongStoryAdventureMovie',
      format: '16:9',
      durationSec: 185,
    });
    const params = t9.config.params as unknown as T9Params;
    expect(params.acts.length).toBeGreaterThanOrEqual(4);

    for (const act of params.acts) {
      for (const beat of act.beats) {
        if (beat.action !== 'trap_dodge' && beat.action !== 'climax_clash') {
          expect(beat.heroPos.y, `Grounded heroPos.y in ${act.title}/${beat.action}`).toBeGreaterThanOrEqual(0.69);
          expect(beat.heroPos.y).toBeLessThanOrEqual(0.76);
        }
        if (beat.stageAction !== 'karma_backfire') {
          expect(beat.villainPos.y, `Grounded villainPos.y in ${act.title}/${beat.action}`).toBeGreaterThanOrEqual(0.68);
        }
        expect(beat.stageAction).toBeDefined();
      }
    }
  });

  it('places offline AudioEngine events using ev.timeSec so 30fps audio plays at true wall-clock time', () => {
    const events: AudioEvent[] = [
      {
        frameIndex: 450, // At 30fps, frame 450 = 15.0s (at 60fps it would have been 7.5s!)
        timeSec: 15.0,
        type: 'sfx',
        sfxId: 'boing',
        gain: 1.0,
      },
    ];
    const pcm = renderOfflineAudioPcm(events, 20.0, {
      masterVolume: 1.0,
      noteVolume: 0,
      sfxVolume: 1.0,
      bgmVolume: 0,
      scale: 'pentatonic_major',
      instrument: 'marimba',
      bgmEnabled: false,
    });

    const beforeEndSample = Math.floor(14.9 * AUDIO_SAMPLE_RATE);
    let maxEarly = 0;
    for (let i = 0; i < beforeEndSample; i += 1) {
      const a = Math.abs(pcm.left[i]!);
      if (a > maxEarly) maxEarly = a;
    }
    expect(maxEarly).toBe(0);

    const startSample = Math.round(15.0 * AUDIO_SAMPLE_RATE);
    const windowEnd = Math.min(pcm.left.length, startSample + Math.round(0.25 * AUDIO_SAMPLE_RATE));
    let maxAtTarget = 0;
    for (let i = startSample; i < windowEnd; i += 1) {
      const a = Math.abs(pcm.left[i]!);
      if (a > maxAtTarget) maxAtTarget = a;
    }
    expect(maxAtTarget).toBeGreaterThan(0.1);
  });

  it('validates paired episodes/r2_paired_* presets, preserves 10 builtin presets, and accepts --fps 30 in render CLI', () => {
    expect(getBuiltinPresets()).toHaveLength(10);

    const longPath = path.join(ROOT_DIR, 'episodes', 'r2_paired_long_16x9.json');
    const shortPath = path.join(ROOT_DIR, 'episodes', 'r2_paired_short_9x16.json');
    expect(fs.existsSync(longPath)).toBe(true);
    expect(fs.existsSync(shortPath)).toBe(true);

    const longCfg = JSON.parse(fs.readFileSync(longPath, 'utf8')) as EpisodeConfig;
    const shortCfg = JSON.parse(fs.readFileSync(shortPath, 'utf8')) as EpisodeConfig;

    expect(validateEpisodeConfig(longCfg).valid).toBe(true);
    expect(validateEpisodeConfig(shortCfg).valid).toBe(true);
    expect(longCfg.format).toBe('16:9');
    expect(shortCfg.format).toBe('9:16');
    expect(longCfg.youtubeMeta?.relatedVideoTitle).toBe(shortCfg.title);
    expect(shortCfg.youtubeMeta?.relatedVideoTitle).toBe(longCfg.title);
    assertZeroIpLeaks(longCfg, 'episodes/r2_paired_long_16x9.json');
    assertZeroIpLeaks(shortCfg, 'episodes/r2_paired_short_9x16.json');

    // Verify CLI --fps 30 --dry-run succeeds cleanly
    const stdout = execFileSync(
      process.execPath,
      [
        path.join(ROOT_DIR, 'node_modules', 'tsx', 'dist', 'cli.mjs'),
        path.join(ROOT_DIR, 'src', 'cli', 'render.ts'),
        '--config',
        longPath,
        '--fps',
        '30',
        '--dry-run',
      ],
      { cwd: ROOT_DIR, encoding: 'utf8' },
    );
    expect(stdout).toContain('[DRY-RUN] OK');
    expect(stdout).toContain('@30fps');
  });

  it('never cuts hookText mid-word across long blueprint hooks and keeps r2_paired_long_16x9 clean', () => {
    // Direct word-boundary helper behavior
    expect(truncateHookAtWordBoundary('Vex buried Pip at the CENTER of the EARTH', 56)).toBe(
      'Vex buried Pip at the CENTER of the EARTH',
    );
    expect(truncateHookAtWordBoundary('Alpha Beta Gamma Delta Epsilon Zeta Eta', 24)).toBe('Alpha Beta Gamma Delta');

    const checkIds = [
      'bp_long_vex_buried_pip_at_the_center',
      'bp_long_pip_eats_beyond_the_universe_from',
      'bp_long_pip_vs_40_voxel_mobs_he',
      'bp_short_every_bounce_pip_doubles_can_he',
      'bp_short_vex_vs_pip_rock_paper_scissors',
    ];
    for (const id of checkIds) {
      const bp = ALL_STORY_BLUEPRINTS.find((b) => b.id === id)!;
      const compiled = compileLongFormPromptWithSummary({
        prompt: bp.titleEn,
        blueprintId: bp.id,
        format: bp.format,
        language: 'en',
      });
      expect(compiled.config.hookText.length).toBeLessThanOrEqual(56);
      expect(compiled.config.hookText).not.toMatch(/\b(?:EAR|P|E|Infi|BIGG)\s*$/);
    }

    const r2Long = JSON.parse(
      fs.readFileSync(path.join(ROOT_DIR, 'episodes', 'r2_paired_long_16x9.json'), 'utf8'),
    ) as EpisodeConfig;
    expect(r2Long.hookText).toBe('Vex buried Pip at the CENTER of the EARTH');
    const r2Params = r2Long.params as unknown as T9Params;
    for (const act of r2Params.acts) {
      expect(act.narrationSubtitle ?? '').not.toMatch(/\([a-z0-9_]+,\s*[a-z0-9_]+\)/i);
    }
  });

  it('strips raw (prop_id, scenery_id) tags from T9 subtitles/captions and prevents ACT N: ACT N: double prefixes', () => {
    expect(
      sanitizeBeatCaption('Vex catches Pip — Pip enters left while Vex schemes ahead (star_donut, volcano_lava).'),
    ).toBe('Vex catches Pip — Pip enters left while Vex schemes ahead');
    // Preserves non-snake-case parenthetical citations
    expect(sanitizeBeatCaption('Dolphin (offshore): 450 kg (SeaWorld, NAMMCO)')).toBe(
      'Dolphin (offshore): 450 kg (SeaWorld, NAMMCO)',
    );

    // Every blueprint compiled via PromptDirector must emit zero snake_case pairs in user-visible params
    for (const bp of ALL_STORY_BLUEPRINTS) {
      const res = compileLongFormPromptWithSummary({
        prompt: bp.titleEn,
        blueprintId: bp.id,
        format: bp.format,
        language: 'en',
      });
      const visibleParams = JSON.parse(
        JSON.stringify(res.config.params, (k, v) => (k === 'beatSpec' ? undefined : v)),
      );
      expect(JSON.stringify(visibleParams), `Visible snake_case leak in ${bp.id}`).not.toMatch(
        /\((?=[^)]*_)[a-z0-9_]+,\s*[a-z0-9_]+\)/i,
      );
    }

    // T9 getMetadata() must not double-prefix Act N: Act N:
    const r2Long = JSON.parse(
      fs.readFileSync(path.join(ROOT_DIR, 'episodes', 'r2_paired_long_16x9.json'), 'utf8'),
    ) as EpisodeConfig;
    const t9Eng = new T9LongStoryAdventureMovieEngine();
    t9Eng.init(r2Long.seed, r2Long);
    const meta = t9Eng.getMetadata();
    for (const ch of meta.chapters) {
      expect(ch.title).not.toMatch(/\b(act|hồi)\s*\d+\s*:\s*(act|hồi)\s*\d+\s*:/i);
    }
  });
});
