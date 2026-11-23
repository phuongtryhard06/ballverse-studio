import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CrawlCliError,
  IP_DENYLIST_PATTERNS,
  assertZeroIpLeaks,
  classifyArchetype,
  parseCliArgs,
  parseDescriptionToBeats,
  runCrawlPipeline,
  sanitizeCompetitorText,
} from '../src/cli/crawl.js';
import {
  ALL_STORY_BLUEPRINTS,
  CRAWL_PROVENANCE,
  GAG_AND_TRAP_CATALOG,
  LONG_FORM_STORY_BLUEPRINTS,
  LONG_SHORTS_PAIRS,
  SHORTS_STORY_BLUEPRINTS,
  findMatchingBlueprints,
  getBlueprintById,
  pickCompanionShortBlueprint,
} from '../src/engine/data/seedpitBlueprints.js';

const ROOT_DIR = path.resolve(__dirname, '..');
const HARVEST_DIR = path.join(ROOT_DIR, 'research', 'harvest');
const TS_MODULE_PATH = path.join(ROOT_DIR, 'src', 'engine', 'data', 'seedpitBlueprints.ts');

const VALID_SCENERIES = new Set([
  'night_yard',
  'concrete_vault',
  'laser_lab',
  'gravity_chamber',
  'furnace_boiler',
  'treasure_vault',
  'sunny_village',
  'desert_pyramids',
  'ocean_harbor',
  'ancient_temple',
  'antarctica_ice',
  'volcano_lava',
  'neon_cyber_city',
  'deep_space_glass',
]);

const VALID_WEATHERS = new Set(['clear', 'rain', 'storm', 'snow', 'confetti', 'night_stars']);
const VALID_TRANSITIONS = new Set(['none', 'iris_wipe', 'slide_pan', 'flash_cut', 'curtain_drop']);
const VALID_EXPRESSIONS = new Set([
  'idle',
  'happy',
  'surprised',
  'smug',
  'evil',
  'angry',
  'panic',
  'crying',
  'eating',
  'dizzy',
]);
const VALID_PROPS = new Set([
  'star_donut',
  'vault_door',
  'wooden_crate',
  'parachute',
  'earth_globe',
  'knife',
  'hammer',
  'trap',
  'bomb',
  'missile',
  'laser_beam',
  'mini_sun',
  'birthday_cake',
  'house',
  'prison_bars',
  'heart',
  'padlock',
  'alarm_light',
  'security_camera',
]);
const VALID_SFX = new Set([
  'boing',
  'pop',
  'munch',
  'whoosh',
  'alarm',
  'heart_break',
  'explosion',
  'victory_jingle',
  'metal_clang',
  'laser_zap',
  'slice',
  'countdown_tick',
]);
const VALID_BGM = new Set(['playful', 'scheming', 'intense', 'karma', 'silent']);
const VALID_STAGE_ACTIONS = new Set([
  'enter_left',
  'walk_to_prop',
  'operate_prop',
  'transform_env',
  'dodge_obstacle',
  'disguise_scan',
  'split_multiply',
  'chase_across',
  'elevator_transit',
  'reaction_cutaway',
  'karma_backfire',
  'twist_reveal',
]);
const VALID_CAMERAS = new Set([
  'wide_establishing',
  'medium_action',
  'closeup_reaction',
  'split_screen_cctv',
  'pip_villain_cam',
  'zoom_out_scale',
  'vertical_cutaway',
]);

function sha256File(filePath: string): string {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

describe('M8 Dedicated @seedpit Crawler & Story Blueprints', () => {
  describe('1. Research Harvest Archives & Compact Size (< 1 MB)', () => {
    const archiveFiles = [
      'raw_longform_full.json',
      'raw_shorts_full.json',
      'crawl_report.json',
      'seedpit_story_blueprints.json',
    ];

    it('keeps every research/harvest JSON artifact strictly under 1 MB', () => {
      for (const name of archiveFiles) {
        const fullPath = path.join(HARVEST_DIR, name);
        expect(fs.existsSync(fullPath), `missing ${name}`).toBe(true);
        const bytes = fs.statSync(fullPath).size;
        expect(bytes, `${name} size ${bytes} bytes exceeds 1 MB`).toBeGreaterThan(200);
        expect(bytes, `${name} size ${bytes} bytes exceeds 1 MB`).toBeLessThan(1_048_576);
      }
    });

    it('recovered all 35/35 Long-Form videos including previously failed IDs', () => {
      const rawLong = JSON.parse(
        fs.readFileSync(path.join(HARVEST_DIR, 'raw_longform_full.json'), 'utf8'),
      ) as {
        recoveredCount: number;
        videos: Array<{ id: string; duration: number; description: string; chapters: unknown[] }>;
      };

      expect(rawLong.recoveredCount).toBeGreaterThanOrEqual(35);
      expect(rawLong.videos.length).toBeGreaterThanOrEqual(35);

      const byId = new Map(rawLong.videos.map((v) => [v.id, v]));
      for (const recoveredId of ['2DX_EH1bPW8', '6b7zUZT8pd4', 'lZ2DLWmcJn8']) {
        const rec = byId.get(recoveredId);
        expect(rec, `missing recovered Long-Form video ${recoveredId}`).toBeDefined();
        expect(rec!.duration).toBeGreaterThan(300);
        expect(rec!.description.length).toBeGreaterThan(100);
        expect(rec!.chapters.length).toBeGreaterThanOrEqual(5);
      }
    });

    it('indexed all 263+ Shorts and deep-crawled >= 90 including all 11 mandatory priority hits', () => {
      const rawShorts = JSON.parse(
        fs.readFileSync(path.join(HARVEST_DIR, 'raw_shorts_full.json'), 'utf8'),
      ) as {
        flatIndexCount: number;
        flatIndex: Array<{ id: string }>;
        deepCrawledCount: number;
        videos: Array<{ id: string; duration: number; description: string }>;
      };

      expect(rawShorts.flatIndexCount).toBeGreaterThanOrEqual(263);
      expect(rawShorts.flatIndex.length).toBeGreaterThanOrEqual(263);
      expect(rawShorts.deepCrawledCount).toBeGreaterThanOrEqual(90);
      expect(rawShorts.videos.length).toBeGreaterThanOrEqual(90);

      const byId = new Map(rawShorts.videos.map((v) => [v.id, v]));
      const mandatoryIds = [
        'ddztjSTVxAw',
        'KShOvVb6jBE',
        'wPJs3hbUKYE',
        'KD93twH0Y_c',
        'EMELZHYcehM',
        'HewVWLHcRWg',
        'AU178rc8yRQ',
        'b8jjgYatz0A',
        'Z-NOIh3rEaE',
        'cokgP1ymWXI',
        'GnRSt5W9cUc',
      ];
      for (const sid of mandatoryIds) {
        const rec = byId.get(sid);
        expect(rec, `missing mandatory Short ${sid}`).toBeDefined();
        expect(rec!.duration).toBeGreaterThanOrEqual(20);
        expect(rec!.description.length).toBeGreaterThan(40);
      }
    });
  });

  describe('2. Blueprint Schema, Coverage & Choreography Invariants', () => {
    it('exports >= 35 Long-Form blueprints covering all T4..T10 and Zero-Round-Minute Law', () => {
      expect(LONG_FORM_STORY_BLUEPRINTS.length).toBeGreaterThanOrEqual(35);
      expect(ALL_STORY_BLUEPRINTS.length).toBe(
        LONG_FORM_STORY_BLUEPRINTS.length + SHORTS_STORY_BLUEPRINTS.length,
      );

      const templates = new Set(LONG_FORM_STORY_BLUEPRINTS.map((b) => b.recommendedTemplate));
      for (const tpl of [
        'T4_Long10LivesGauntlet',
        'T5_Long12StagesHeist',
        'T6_LongSizeComparison',
        'T7_Long100DoorsEscape',
        'T8_LongEvolutionTournament',
        'T9_LongStoryAdventureMovie',
        'T10_LongVsBossRush',
      ] as const) {
        expect(templates.has(tpl), `missing Long-Form template ${tpl}`).toBe(true);
      }

      for (const bp of LONG_FORM_STORY_BLUEPRINTS) {
        expect(bp.format).toBe('16:9');
        expect(bp.naturalDurationSec % 60, `${bp.id} violated Zero-Round-Minute Law`).not.toBe(0);
        expect(bp.beats.length, `${bp.id} beat count out of range`).toBeGreaterThanOrEqual(6);
        expect(bp.beats.length, `${bp.id} beat count out of range`).toBeLessThanOrEqual(22);
      }
    });

    it('exports >= 45 Shorts blueprints covering all S1..S4 archetypes, T1..T3 templates, and S1 empty banner rule', () => {
      expect(SHORTS_STORY_BLUEPRINTS.length).toBeGreaterThanOrEqual(45);

      const archetypes = new Set(SHORTS_STORY_BLUEPRINTS.map((b) => b.archetype));
      for (const arch of [
        'S1_Drama3Part',
        'S2_EscalationChallenge',
        'S3_RulePhysicsLoop',
        'S4_DisguiseSocialGag',
      ] as const) {
        expect(archetypes.has(arch), `missing Shorts archetype ${arch}`).toBe(true);
      }

      const templates = new Set(SHORTS_STORY_BLUEPRINTS.map((b) => b.recommendedTemplate));
      for (const tpl of ['T1_ShortsPhysicsNote', 'T2_ShortsMultiplier', 'T3_ShortsDrama3Part'] as const) {
        expect(templates.has(tpl), `missing Shorts template ${tpl}`).toBe(true);
      }

      let linkedSeriesCount = 0;
      for (const bp of SHORTS_STORY_BLUEPRINTS) {
        expect(bp.format).toBe('9:16');
        expect(bp.beats.length, `${bp.id} Shorts beat count`).toBeGreaterThanOrEqual(4);
        expect(bp.beats.length, `${bp.id} Shorts beat count`).toBeLessThanOrEqual(7);
        if (bp.archetype === 'S1_Drama3Part') {
          expect(bp.hookBannerEn, `S1 ${bp.id} must have empty hookBannerEn`).toBe('');
          expect(bp.hookBannerVi, `S1 ${bp.id} must have empty hookBannerVi`).toBe('');
        } else {
          expect(bp.hookBannerEn.length, `${bp.id} needs non-empty hookBannerEn`).toBeGreaterThan(0);
          expect(bp.hookBannerVi.length, `${bp.id} needs non-empty hookBannerVi`).toBeGreaterThan(0);
        }
        if (bp.sourceProvenance.seriesPartGroup) {
          linkedSeriesCount += 1;
          for (const linkedId of bp.sourceProvenance.seriesPartGroup.linkedBlueprintIds) {
            expect(getBlueprintById(linkedId), `broken trilogy link ${linkedId}`).toBeDefined();
          }
        }
      }
      expect(linkedSeriesCount).toBeGreaterThanOrEqual(3);
    });

    it('enforces valid engine enums, bilingual text, and non-static A->B motion on EVERY beat', () => {
      const idSet = new Set<string>();
      const observedStageActions = new Set<string>();

      for (const bp of ALL_STORY_BLUEPRINTS) {
        expect(idSet.has(bp.id), `duplicate blueprint id ${bp.id}`).toBe(false);
        idSet.add(bp.id);
        expect(bp.titleEn.trim().length).toBeGreaterThan(0);
        expect(bp.titleVi.trim().length).toBeGreaterThan(0);
        expect(bp.loglineEn.trim().length).toBeGreaterThan(0);
        expect(bp.loglineVi.trim().length).toBeGreaterThan(0);
        expect(bp.scenerySequence.length).toBeGreaterThanOrEqual(1);

        for (const beat of bp.beats) {
          expect(VALID_SCENERIES.has(beat.scenery), `invalid scenery ${beat.scenery}`).toBe(true);
          expect(VALID_WEATHERS.has(beat.weather), `invalid weather ${beat.weather}`).toBe(true);
          expect(VALID_TRANSITIONS.has(beat.transitionIn), `invalid transition ${beat.transitionIn}`).toBe(true);
          expect(VALID_STAGE_ACTIONS.has(beat.stageAction), `invalid stageAction ${beat.stageAction}`).toBe(true);
          expect(VALID_CAMERAS.has(beat.camera), `invalid camera ${beat.camera}`).toBe(true);
          expect(VALID_SFX.has(beat.sfxCue), `invalid sfxCue ${beat.sfxCue}`).toBe(true);
          expect(VALID_BGM.has(beat.bgmMood), `invalid bgmMood ${beat.bgmMood}`).toBe(true);
          expect(VALID_EXPRESSIONS.has(beat.actors.heroExpression)).toBe(true);
          expect(VALID_EXPRESSIONS.has(beat.actors.villainExpression)).toBe(true);

          observedStageActions.add(beat.stageAction);

          expect(beat.titleEn.trim().length).toBeGreaterThan(0);
          expect(beat.titleVi.trim().length).toBeGreaterThan(0);
          expect(beat.visualActionEn.trim().length).toBeGreaterThan(0);
          expect(beat.visualActionVi.trim().length).toBeGreaterThan(0);

          for (const coord of [
            beat.actors.heroStart.x,
            beat.actors.heroStart.y,
            beat.actors.heroEnd.x,
            beat.actors.heroEnd.y,
            beat.actors.villainStart.x,
            beat.actors.villainStart.y,
            beat.actors.villainEnd.x,
            beat.actors.villainEnd.y,
          ]) {
            expect(coord).toBeGreaterThanOrEqual(0.08);
            expect(coord).toBeLessThanOrEqual(0.92);
          }

          const heroMoved =
            beat.actors.heroStart.x !== beat.actors.heroEnd.x ||
            beat.actors.heroStart.y !== beat.actors.heroEnd.y;
          const villainMoved =
            beat.actors.villainStart.x !== beat.actors.villainEnd.x ||
            beat.actors.villainStart.y !== beat.actors.villainEnd.y;
          const propMutated = beat.props.some((p) => Boolean(p.stateChange));

          expect(
            heroMoved || villainMoved || propMutated,
            `static beat found in ${bp.id} beat #${beat.beatIndex}`,
          ).toBe(true);

          for (const prop of beat.props) {
            expect(VALID_PROPS.has(prop.propId), `invalid propId ${prop.propId}`).toBe(true);
          }
        }
      }

      expect(observedStageActions.size).toBeGreaterThanOrEqual(8);
    });

    it('exports >= 20 Gag/Trap mechanics across all 5 categories and >= 12 reciprocal Long<->Shorts pairs', () => {
      expect(GAG_AND_TRAP_CATALOG.length).toBeGreaterThanOrEqual(20);
      const cats = new Set(GAG_AND_TRAP_CATALOG.map((g) => g.category));
      for (const c of [
        'escalation_ladder',
        'disguise_gag',
        'trap_mechanism',
        'environmental_mutation',
        'karma_twist',
      ] as const) {
        expect(cats.has(c), `missing gag category ${c}`).toBe(true);
      }
      for (const gag of GAG_AND_TRAP_CATALOG) {
        expect(gag.steps.length).toBeGreaterThanOrEqual(3);
        expect(gag.propsUsed.length).toBeGreaterThanOrEqual(1);
        expect(gag.sourceCount).toBeGreaterThanOrEqual(1);
        for (const p of gag.propsUsed) expect(VALID_PROPS.has(p)).toBe(true);
        for (const s of gag.sceneries) expect(VALID_SCENERIES.has(s)).toBe(true);
      }

      expect(LONG_SHORTS_PAIRS.length).toBeGreaterThanOrEqual(12);
      for (const pair of LONG_SHORTS_PAIRS) {
        const longBp = getBlueprintById(pair.longBlueprintId);
        expect(longBp, `missing pair longBlueprintId ${pair.longBlueprintId}`).toBeDefined();
        expect(longBp!.format).toBe('16:9');
        expect(pair.shortBlueprintIds.length).toBeGreaterThanOrEqual(1);
        for (const sid of pair.shortBlueprintIds) {
          const shortBp = getBlueprintById(sid);
          expect(shortBp, `missing pair shortBlueprintId ${sid}`).toBeDefined();
          expect(shortBp!.format).toBe('9:16');
          expect(longBp!.companionIds).toContain(sid);
          expect(shortBp!.companionIds).toContain(pair.longBlueprintId);
        }
      }
    });
  });

  describe('3. Zero-Tolerance Copyright-Safety & Browser-Safety Gates', () => {
    it('contains ZERO competitor IP leaks across ALL runtime exports and raw TS source', () => {
      expect(() => assertZeroIpLeaks(CRAWL_PROVENANCE, 'CRAWL_PROVENANCE')).not.toThrow();
      expect(() => assertZeroIpLeaks(LONG_FORM_STORY_BLUEPRINTS, 'LONG_FORM_STORY_BLUEPRINTS')).not.toThrow();
      expect(() => assertZeroIpLeaks(SHORTS_STORY_BLUEPRINTS, 'SHORTS_STORY_BLUEPRINTS')).not.toThrow();
      expect(() => assertZeroIpLeaks(ALL_STORY_BLUEPRINTS, 'ALL_STORY_BLUEPRINTS')).not.toThrow();
      expect(() => assertZeroIpLeaks(GAG_AND_TRAP_CATALOG, 'GAG_AND_TRAP_CATALOG')).not.toThrow();
      expect(() => assertZeroIpLeaks(LONG_SHORTS_PAIRS, 'LONG_SHORTS_PAIRS')).not.toThrow();

      // Ensure raw referenceVideoId is NEVER embedded in runtime blueprint objects
      for (const bp of ALL_STORY_BLUEPRINTS) {
        expect('referenceVideoId' in bp.sourceProvenance).toBe(false);
        expect('contactSheetPath' in bp.sourceProvenance).toBe(false);
      }

      const rawTs = fs.readFileSync(TS_MODULE_PATH, 'utf8');
      for (const pattern of IP_DENYLIST_PATTERNS) {
        expect(rawTs, `seedpitBlueprints.ts matched forbidden IP regex ${pattern}`).not.toMatch(pattern);
      }
    });

    it('ensures src/engine/data/seedpitBlueprints.ts is 100% browser-safe and deterministic', () => {
      const rawTs = fs.readFileSync(TS_MODULE_PATH, 'utf8');
      expect(rawTs).not.toMatch(/from\s+['"]node:/);
      expect(rawTs).not.toMatch(/from\s+['"](?:fs|path|child_process|os|url|crypto)['"]/);
      expect(rawTs).not.toMatch(/\bprocess\./);
      expect(rawTs).not.toMatch(/\bMath\.random\b/);
      expect(rawTs).not.toMatch(/\bDate\.now\b/);
      expect(rawTs).not.toMatch(/\bnew\s+Date\b/);
      expect(rawTs).toContain("from '../types.js'");
    });
  });

  describe('4. Offline --mode parse-only Byte-Determinism', () => {
    it('produces byte-identical JSON and TS outputs across consecutive offline parse-only runs', async () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bv-crawl-det-'));
      try {
        const harvestCopy = path.join(tmpDir, 'harvest');
        fs.mkdirSync(harvestCopy, { recursive: true });
        for (const f of ['raw_longform_full.json', 'raw_shorts_full.json', 'crawl_report.json']) {
          fs.copyFileSync(path.join(HARVEST_DIR, f), path.join(harvestCopy, f));
        }

        const tsOutA = path.join(tmpDir, 'runA.ts');
        const tsOutB = path.join(tmpDir, 'runB.ts');

        await runCrawlPipeline({
          help: false,
          mode: 'parse-only',
          longLimit: 'all',
          shortsLimit: 100,
          comments: 5,
          concurrency: 2,
          outDir: harvestCopy,
          tsOut: tsOutA,
        });
        const jsonHashA = sha256File(path.join(harvestCopy, 'seedpit_story_blueprints.json'));
        const tsHashA = sha256File(tsOutA);

        await runCrawlPipeline({
          help: false,
          mode: 'parse-only',
          longLimit: 'all',
          shortsLimit: 100,
          comments: 5,
          concurrency: 2,
          outDir: harvestCopy,
          tsOut: tsOutB,
        });
        const jsonHashB = sha256File(path.join(harvestCopy, 'seedpit_story_blueprints.json'));
        const tsHashB = sha256File(tsOutB);

        expect(jsonHashB).toBe(jsonHashA);
        expect(tsHashB).toBe(tsHashA);
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    });
  });

  describe('5. Query Helpers (Vietnamese + English Prompts)', () => {
    it('matches relevant blueprints for Vietnamese and English prompts with format/template filtering', () => {
      const viLava = findMatchingBlueprints('sàn nhà biến thành dung nham núi lửa', '9:16');
      expect(viLava.length).toBeGreaterThan(0);
      expect(viLava[0]!.format).toBe('9:16');
      expect(
        `${viLava[0]!.titleEn} ${viLava[0]!.scenerySequence.join(' ')}`.toLowerCase(),
      ).toMatch(/lava|volcano/);

      const viVault = findMatchingBlueprints('đột nhập két sắt 12 tầng bảo mật tia laser', '16:9', 'T5_Long12StagesHeist');
      expect(viVault.length).toBeGreaterThan(0);
      expect(viVault[0]!.recommendedTemplate).toBe('T5_Long12StagesHeist');

      const enTraps = findMatchingBlueprints('100 levels of traps biomes', '16:9');
      expect(enTraps.length).toBeGreaterThan(0);
      expect(enTraps[0]!.titleEn.toLowerCase()).toContain('100');

      const companion = pickCompanionShortBlueprint(viVault[0]!.id);
      expect(companion).toBeDefined();
      expect(companion!.format).toBe('9:16');

      const promptedCompanion = pickCompanionShortBlueprint(viVault[0]!.id, 'castle knight');
      expect(promptedCompanion).toBeDefined();
      expect(promptedCompanion!.format).toBe('9:16');
    });
  });

  describe('6. Parser, IP Sanitizer & CLI Unit Edge Cases', () => {
    it('sanitizes all competitor IP variants cleanly and rejects leaks via assertZeroIpLeaks', () => {
      const raw =
        "Kevin's Nokia 3310 guards @seedpit Vault! NO SEEDS ALLOWED — Seed is a SEED eating cookies on https://youtube.com/shorts/KShOvVb6jBE #seedpit #kevin #seed";
      const clean = sanitizeCompetitorText(raw);
      expect(clean).toContain("Vex's");
      expect(clean).toContain('Retro Brik');
      expect(clean).toContain('NO PIPS ALLOWED');
      expect(clean).toContain('Pip is a SPROUT');
      expect(clean).toContain('Star-Donuts');
      expect(() => assertZeroIpLeaks(clean)).not.toThrow();

      expect(() => assertZeroIpLeaks({ nested: 'Kevin stole the donut' })).toThrow();
      expect(() => assertZeroIpLeaks(['Nokia phone'])).toThrow();
      expect(() => assertZeroIpLeaks('check https://youtu.be/abc12345678')).toThrow();
      expect(() => assertZeroIpLeaks('Subscribe for the next Seedpite run.')).toThrow();
      expect(() => assertZeroIpLeaks('Meet KEVINETTE today')).toThrow();
      expect(() => assertZeroIpLeaks('Nokia3310')).toThrow();

      const derivatives = sanitizeCompetitorText(
        'Subscribe for the next Seedpite run! Meet KEVINETTE and Kevinette on Nokia3310 with KevinJr and seed_boss #seedpite #kevinette',
      );
      expect(derivatives).toContain('BallVerse');
      expect(derivatives).toContain('VEXETTE');
      expect(derivatives).toContain('Vexette');
      expect(derivatives).toContain('Brik');
      expect(derivatives).toContain('Vex');
      expect(derivatives).toContain('Pip_boss');
      expect(() => assertZeroIpLeaks(derivatives)).not.toThrow();
    });

    it('parses empty, malformed, emoji-bulleted, and arrow-chain descriptions deterministically', () => {
      const emptyShort = parseDescriptionToBeats({
        title: 'Can Kevin POP Seed?',
        description: '',
        durationSec: 41,
        kind: 'short',
      });
      expect(emptyShort.beats.length).toBeGreaterThanOrEqual(4);
      expect(emptyShort.beats.length).toBeLessThanOrEqual(7);
      expect(() => assertZeroIpLeaks(emptyShort)).not.toThrow();

      const emojiShort = parseDescriptionToBeats({
        title: 'Can Kevin BURY Seed? 🌱',
        description: [
          'Kevin buried Seed to get rid of him… but Seed is a SEED 🌱',
          '⛏️ Under the dirt → FLOWER 🌸',
          '🧱 Under CONCRETE → APPLE TREE 🍎',
          "🏠 Under Kevin's house → GIANT BEANSTALK",
          'Guess who ended up potted as a cactus? 🌵',
          'Would YOU try this? 👇',
        ].join('\n'),
        durationSec: 34,
        kind: 'short',
      });
      expect(emojiShort.beats.length).toBeGreaterThanOrEqual(5);
      expect(emojiShort.ctaPromptEn).toContain('Would YOU');
      expect(() => assertZeroIpLeaks(emojiShort)).not.toThrow();

      const noChapterLong = parseDescriptionToBeats({
        title: '10 Most Satisfying Physics Simulations',
        description: 'Pure kinetic physics with dominoes, lasers, and bouncing rings.',
        chapters: [],
        durationSec: 420,
        kind: 'long',
      });
      expect(noChapterLong.beats.length).toBeGreaterThanOrEqual(7);
      expect(() => assertZeroIpLeaks(noChapterLong)).not.toThrow();
    });

    it('classifies archetypes and parses CLI arguments accurately', () => {
      expect(classifyArchetype('Seed MOVED OUT PART 1', '', 'short').archetype).toBe('S1_Drama3Part');
      expect(classifyArchetype('NO SEEDS ALLOWED at PARTY', '', 'short').archetype).toBe('S4_DisguiseSocialGag');
      expect(classifyArchetype('Every cut makes MORE', '', 'short').archetype).toBe('S3_RulePhysicsLoop');
      expect(classifyArchetype('Can Kevin BURY Seed?', '', 'short').archetype).toBe('S2_EscalationChallenge');

      const parsed = parseCliArgs([
        '--mode',
        'parse-only',
        '--long-limit',
        'all',
        '--shorts-limit',
        '100',
        '--comments',
        '5',
        '--concurrency',
        '2',
      ]);
      expect(parsed.mode).toBe('parse-only');
      expect(parsed.longLimit).toBe('all');
      expect(parsed.shortsLimit).toBe(100);
      expect(parsed.comments).toBe(5);
      expect(parsed.concurrency).toBe(2);

      expect(() => parseCliArgs(['--mode', 'invalid'])).toThrow(CrawlCliError);
      expect(() => parseCliArgs(['--concurrency', '99'])).toThrow(CrawlCliError);
    });
  });
});
