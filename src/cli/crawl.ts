import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  BgmMood,
  ExpressionState,
  PropId,
  SceneTransitionKind,
  SceneryTheme,
  SfxId,
  TemplateId,
  Vec2,
  WeatherType,
} from '../engine/types.js';

// ============================================================================
// 1. Constants & Shared Data Types
// ============================================================================

export const CHANNEL_HANDLE = '@seedpit';
export const CHANNEL_ID = 'UCTnl4K8C1l-lKqwjSmRVRAg';
export const CHANNEL_VIDEOS_URL = 'https://www.youtube.com/@seedpit/videos';
export const CHANNEL_SHORTS_URL = 'https://www.youtube.com/@seedpit/shorts';
export const CHANNEL_RSS_URL = `https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL_ID}`;

export const PRIORITY_LONG_IDS: readonly string[] = [
  '2DX_EH1bPW8',
  '6b7zUZT8pd4',
  'lZ2DLWmcJn8',
  'tUU0EEI77mA',
  'G0vwFgb2q48',
  '6qyl839tXmU',
  'B4yH488RR6Y',
  'oh6C6-n-WXw',
  'JC5ltudj2eg',
  '1Y8sKuRRFTM',
  'bgJa-GaYzVM',
  'TOPzb5x9BdM',
  'Dbqp33f-v4Q',
  '4KH3S4yGiZQ',
  'xmyfJE7062c',
];

export const PRIORITY_SHORT_IDS: readonly string[] = [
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
  'sn4A-77T35Q',
  '2BdQhZSc1NI',
  'Kpfj83SuYiE',
  'TJdmIad0zOQ',
  '0K6RnewYN8Y',
  '0dPEgLU9mSI',
  '0PxTRqcJzuw',
  's0lGExoWXjI',
  'OzZRUUiCTKA',
  '7IcPgbzl7OA',
  'G-6kKT4D7LI',
  'glDRGcsLDk4',
  'd98YRW89NEU',
  'Ev3XQMp5cBs',
  'WGJjMeds3kI',
  '7uLeSidAr9A',
  'JVqDz1kfKBI',
  'qyZEqMfA59Q',
  'l9imL0dqYmM',
  '_h2llFmllkk',
  '4tycNhSXWHM',
  'sgwZiR4UWj8',
  'agEXecOy-LM',
  'JOn_HQcz16o',
];

export const IP_DENYLIST_PATTERNS: readonly RegExp[] = [
  /\b(seedpit\w*|seedp\w*|kevin\w*|nokia\w*|seeds?)\b/i,
  /(seedp|kevin|nokia)/i,
  /@seedp/i,
  /youtube\.com|youtu\.be/i,
];

export type CrawlMode = 'full' | 'incremental' | 'parse-only';
export type CrawlVideoFormat = '16:9' | '9:16';

export type StoryArchetype =
  | 'S1_Drama3Part'
  | 'S2_EscalationChallenge'
  | 'S3_RulePhysicsLoop'
  | 'S4_DisguiseSocialGag'
  | 'L1_10LivesGauntlet'
  | 'L2_12StagesHeist'
  | 'L3_SizeComparison'
  | 'L4_100DoorsBiomes'
  | 'L5_BossRushRoguelite'
  | 'L6_EvolutionArcade'
  | 'L7_StoryOdysseyMovie';

export type BeatStageAction =
  | 'enter_left'
  | 'walk_to_prop'
  | 'operate_prop'
  | 'transform_env'
  | 'dodge_obstacle'
  | 'disguise_scan'
  | 'split_multiply'
  | 'chase_across'
  | 'elevator_transit'
  | 'reaction_cutaway'
  | 'karma_backfire'
  | 'twist_reveal';

export type CameraFraming =
  | 'wide_establishing'
  | 'medium_action'
  | 'closeup_reaction'
  | 'split_screen_cctv'
  | 'pip_villain_cam'
  | 'zoom_out_scale'
  | 'vertical_cutaway';

export type BlueprintTwistId =
  | 'cosmic_tiny_anticlimax'
  | 'villain_bonus_level'
  | 'brik_disguise_sign_flip'
  | 'polaroid_heart_whiplash'
  | 'moon_overshoot_cactus';

export interface CrawlCliOptions {
  help: boolean;
  mode: CrawlMode;
  longLimit: number | 'all';
  shortsLimit: number | 'all';
  comments: number;
  concurrency: number;
  outDir: string;
  tsOut: string;
}

export interface RawChapter {
  start_time: number;
  end_time: number;
  title: string;
}

export interface RawComment {
  id: string;
  author: string;
  text: string;
  like_count: number;
  is_pinned: boolean;
  timestamp: number;
}

export interface RawStoryboardSummary {
  hasStoryboards: boolean;
  spriteCount: number;
  maxResThumb?: string;
}

export interface RawVideoRecord {
  id: string;
  kind: 'long' | 'short';
  title: string;
  webpage_url: string;
  duration: number;
  duration_string: string;
  view_count: number;
  like_count: number;
  comment_count: number;
  upload_date: string;
  channel_id: string;
  width: number;
  height: number;
  fps: number;
  description: string;
  tags: string[];
  chapters: RawChapter[];
  comments: RawComment[];
  storyboard_summary: RawStoryboardSummary;
  crawled_at: string;
}

export interface FlatVideoEntry {
  id: string;
  title: string;
  view_count: number;
  duration: number | null;
  url: string;
}

export interface RawLongFormStore {
  channelHandle: string;
  channelId: string;
  crawledAt: string;
  flatIndexCount: number;
  recoveredCount: number;
  videos: RawVideoRecord[];
}

export interface RawShortsStore {
  channelHandle: string;
  channelId: string;
  crawledAt: string;
  flatIndexCount: number;
  deepCrawledCount: number;
  flatIndex: FlatVideoEntry[];
  videos: RawVideoRecord[];
}

export interface RssCheckResult {
  checked: boolean;
  ok: boolean;
  statusCode: number;
  entryCount: number;
  latestVideoIds: string[];
  error?: string;
}

export interface CrawlErrorRecord {
  id: string;
  kind: 'long' | 'short';
  attempts: number;
  error: string;
}

export interface CrawlReport {
  channelHandle: string;
  channelId: string;
  mode: CrawlMode;
  crawledAt: string;
  rssCheck: RssCheckResult;
  longForm: {
    flatIndexCount: number;
    recoveredCount: number;
    targetIdsRecovered: Record<string, { ok: boolean; duration: number; chapters: number; descLength: number }>;
    withChaptersCount: number;
    withCommentsCount: number;
  };
  shorts: {
    flatIndexCount: number;
    deepCrawledCount: number;
    withCommentsCount: number;
    priorityIdsCovered: string[];
    priorityIdsMissing: string[];
  };
  blueprints: {
    longFormCount: number;
    shortsCount: number;
    gagCatalogCount: number;
    longShortsPairCount: number;
    totalParsedBeats: number;
  };
  transientErrors: CrawlErrorRecord[];
  notes: string[];
}

export interface StoryBeatPropSpec {
  propId: PropId;
  role: 'obstacle' | 'weapon' | 'disguise' | 'furniture' | 'goal' | 'vehicle' | 'debris';
  pos: Vec2;
  stateChange?: string;
}

export interface StoryBeatSpec {
  beatIndex: number;
  startSec: number;
  durationSec: number;
  phase: 'hook' | 'setup' | 'escalation' | 'midpoint_twist' | 'climax' | 'karma_payoff' | 'cta';
  titleEn: string;
  titleVi: string;
  visualActionEn: string;
  visualActionVi: string;
  scenery: SceneryTheme;
  weather: WeatherType;
  camera: CameraFraming;
  transitionIn: SceneTransitionKind;
  stageAction: BeatStageAction;
  actors: {
    heroStart: Vec2;
    heroEnd: Vec2;
    heroExpression: ExpressionState;
    villainStart: Vec2;
    villainEnd: Vec2;
    villainExpression: ExpressionState;
    brikRole?: 'none' | 'bouncer_scanner' | 'shield_tank' | 'helper' | 'target_prop';
  };
  props: StoryBeatPropSpec[];
  hudCue?: {
    subBadge?: string;
    popupText?: string;
    showVexCam?: boolean;
  };
  sfxCue: SfxId;
  bgmMood: BgmMood;
}

export interface ResearchBlueprintProvenance {
  referenceVideoId: string;
  format: CrawlVideoFormat;
  observedDurationSec: number;
  observedViews: number;
  observedChapterCount: number;
  hasContactSheet: boolean;
  contactSheetPath?: string;
  seriesPartGroup?: {
    seriesId: string;
    partNumber: 1 | 2 | 3;
    linkedBlueprintIds: string[];
  };
}

export interface RuntimeBlueprintProvenance {
  format: CrawlVideoFormat;
  observedDurationSec: number;
  observedViews: number;
  observedChapterCount: number;
  hasContactSheet: boolean;
  seriesPartGroup?: {
    seriesId: string;
    partNumber: 1 | 2 | 3;
    linkedBlueprintIds: string[];
  };
}

export interface ResearchStoryBlueprint {
  id: string;
  sourceProvenance: ResearchBlueprintProvenance;
  archetype: StoryArchetype;
  recommendedTemplate: TemplateId;
  format: CrawlVideoFormat;
  naturalDurationSec: number;
  pacingCurve: 'standard' | 'exponential_ramp' | 'emotional_breather';
  twistId: BlueprintTwistId;
  titleEn: string;
  titleVi: string;
  hookBannerEn: string;
  hookBannerVi: string;
  loglineEn: string;
  loglineVi: string;
  ruleMechanic: string;
  keywords: string[];
  scenerySequence: SceneryTheme[];
  hudWidgets: string[];
  beats: StoryBeatSpec[];
  ctaPromptEn: string;
  ctaPromptVi: string;
  companionIds: string[];
}

export interface CrawledGagMechanic {
  id: string;
  category:
    | 'escalation_ladder'
    | 'disguise_gag'
    | 'trap_mechanism'
    | 'environmental_mutation'
    | 'karma_twist';
  nameEn: string;
  nameVi: string;
  steps: string[];
  propsUsed: PropId[];
  sceneries: SceneryTheme[];
  applicableTemplates: TemplateId[];
  sourceCount: number;
}

export interface LongShortsPairSpec {
  id: string;
  longBlueprintId: string;
  shortBlueprintIds: string[];
  sharedTheme: string;
  sharedThemeVi: string;
  sharedSceneries: SceneryTheme[];
  sharedMechanic: string;
  hookBridgeEn: string;
  hookBridgeVi: string;
}

export interface CrawlProvenanceSummary {
  auditedAt: string;
  channelLongFormIndexed: number;
  channelLongFormFullMetadata: number;
  channelShortsIndexed: number;
  channelShortsDeepMetadata: number;
  longFormBlueprintCount: number;
  shortsBlueprintCount: number;
  gagCatalogCount: number;
  longShortsPairCount: number;
  totalParsedBeats: number;
  medianLongDurationSec: number;
  medianShortsDurationSec: number;
}

export interface BlueprintDataset {
  provenance: CrawlProvenanceSummary;
  longFormBlueprints: ResearchStoryBlueprint[];
  shortsBlueprints: ResearchStoryBlueprint[];
  gagCatalog: CrawledGagMechanic[];
  longShortsPairs: LongShortsPairSpec[];
}

// ============================================================================
// 2. CLI Argument Parsing
// ============================================================================

export class CrawlCliError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CrawlCliError';
  }
}

export const HELP_TEXT = `BallVerse Studio — Dedicated @seedpit Channel Crawler & Story Blueprint Extractor

Usage:
  npm run crawl:seedpit -- [options]

Options:
  --mode <mode>         Crawl mode: full | incremental | parse-only (default: incremental)
  --long-limit <N|all>  Max Long-Form videos to deep-crawl (default: all)
  --shorts-limit <N|all> Max Shorts videos to deep-crawl (default: 100)
  --comments <N>        Max comments per fetched video (default: 5)
  --concurrency <N>     Parallel yt-dlp worker count, 1..6 (default: 2)
  --out-dir <path>      Output directory for raw & blueprint JSON (default: research/harvest)
  --ts-out <path>       Output path for browser-safe TS module (default: src/engine/data/seedpitBlueprints.ts)
  --help, -h            Show this help message
`;

function parseLimitArg(flag: string, value: string | undefined): number | 'all' {
  if (!value) {
    throw new CrawlCliError(`${flag} requires a positive integer or "all"`);
  }
  if (value.toLowerCase() === 'all') {
    return 'all';
  }
  if (!/^\d+$/.test(value)) {
    throw new CrawlCliError(`${flag} must be a positive integer or "all" (got "${value}")`);
  }
  const parsed = Number.parseInt(value, 10);
  if (parsed <= 0) {
    throw new CrawlCliError(`${flag} must be > 0 (got "${value}")`);
  }
  return parsed;
}

function parseNonNegIntArg(flag: string, value: string | undefined): number {
  if (!value || !/^\d+$/.test(value)) {
    throw new CrawlCliError(`${flag} requires a non-negative integer (got "${value ?? ''}")`);
  }
  return Number.parseInt(value, 10);
}

export function parseCliArgs(argv: readonly string[], cwd: string = process.cwd()): CrawlCliOptions {
  const opts: CrawlCliOptions = {
    help: false,
    mode: 'incremental',
    longLimit: 'all',
    shortsLimit: 100,
    comments: 5,
    concurrency: 2,
    outDir: path.resolve(cwd, 'research/harvest'),
    tsOut: path.resolve(cwd, 'src/engine/data/seedpitBlueprints.ts'),
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]!;
    if (token === '--help' || token === '-h') {
      opts.help = true;
      return opts;
    } else if (token === '--mode') {
      const val = argv[++i];
      if (val !== 'full' && val !== 'incremental' && val !== 'parse-only') {
        throw new CrawlCliError(`--mode must be full | incremental | parse-only (got "${val ?? ''}")`);
      }
      opts.mode = val;
    } else if (token === '--long-limit') {
      opts.longLimit = parseLimitArg('--long-limit', argv[++i]);
    } else if (token === '--shorts-limit') {
      opts.shortsLimit = parseLimitArg('--shorts-limit', argv[++i]);
    } else if (token === '--comments') {
      opts.comments = parseNonNegIntArg('--comments', argv[++i]);
    } else if (token === '--concurrency') {
      const c = parseNonNegIntArg('--concurrency', argv[++i]);
      if (c < 1 || c > 6) {
        throw new CrawlCliError(`--concurrency must be between 1 and 6 (got ${c})`);
      }
      opts.concurrency = c;
    } else if (token === '--out-dir') {
      const rawDir = argv[++i];
      if (!rawDir) throw new CrawlCliError('--out-dir requires a path');
      opts.outDir = path.resolve(cwd, rawDir);
    } else if (token === '--ts-out') {
      const rawTs = argv[++i];
      if (!rawTs) throw new CrawlCliError('--ts-out requires a path');
      opts.tsOut = path.resolve(cwd, rawTs);
    } else {
      throw new CrawlCliError(`Unknown CLI option: ${token}`);
    }
  }

  return opts;
}

// ============================================================================
// 3. IP Sanitization & Copyright-Safety Gate (Zero-Tolerance)
// ============================================================================

export function sanitizeCompetitorText(input: string): string {
  if (!input) return '';
  let text = input;

  // Strip raw URLs & competitor social handles / hashtags
  text = text.replace(/https?:\/\/[^\s)]+/gi, '');
  text = text.replace(/\b(?:www\.)?(?:youtube\.com|youtu\.be)\/[^\s)]*/gi, '');
  text = text.replace(/@seedp\w*\b/gi, '');
  text = text.replace(/#(?:seed\w*|kevin\w*|nokia\w*|minecraft\w*)\b/gi, '');

  // Phrase-level brand & cast substitutions (longest/most specific first)
  const replacements: ReadonlyArray<readonly [RegExp, string]> = [
    [/\bSEEDPIT\w*(?:\s+Official)?\b/gi, 'BallVerse'],
    [/\bSeedp\w*(?:\s+Official)?\b/gi, 'BallVerse'],
    [/\bNokia\s*3310\b/gi, 'Retro Brik'],
    [/\bNokia\w*\b/gi, 'Brik'],
    [/\bMinecraft\w*\b/gi, 'Voxel'],
    [/\bKEVIN\s+CAM\b/g, 'VEX CAM'],
    [/\bKevin\s+Cam\b/gi, 'VEX CAM'],
    [/\bKEVIN\s+ONLY\b/g, 'VEX ONLY'],
    [/\bKevin\s+Only\b/gi, 'VEX ONLY'],
    [/\bNO\s+SEEDS\s+ALLOWED\b/g, 'NO PIPS ALLOWED'],
    [/\bNo\s+Seeds\s+Allowed\b/gi, 'NO PIPS ALLOWED'],
    [/\bNO\s+KEVINS\s+ALLOWED\b/g, 'NO VEXES ALLOWED'],
    [/\bNo\s+Kevins\s+Allowed\b/gi, 'NO VEXES ALLOWED'],
    [/\bMini[\s-]+Seeds?\b/gi, 'Mini Pip'],
    [/\bMega[\s-]+Seeds?\b/gi, 'Mega Pip'],
    [/\bSuper[\s-]+Seeds?\b/gi, 'Super Pip'],
    [/\bGiant[\s-]+Seeds?\b/gi, 'Giant Pip'],
    [/\bEvil[\s-]+Seeds?\b/gi, 'Shadow Pip'],
    [/\bDark[\s-]+Seeds?\b/gi, 'Shadow Pip'],
    [/\b(is|am|was|just|still)\s+a\s+SEED\b/g, '$1 a SPROUT'],
    [/\b(is|am|was|just|still)\s+a\s+seed\b/gi, '$1 a sprout'],
    [/\bKEVINETTE['\u2019]S\b/g, "VEXETTE'S"],
    [/\bKevinette['\u2019]s\b/gi, "Vexette's"],
    [/\bKEVINETTES\b/g, 'VEXETTES'],
    [/\bKevinettes\b/gi, 'Vexettes'],
    [/\bKEVINETTE\b/g, 'VEXETTE'],
    [/\bKevinette\w*\b/gi, 'Vexette'],
    [/\bKEVIN['’]S\b/g, "VEX'S"],
    [/\bKevin['’]s\b/gi, "Vex's"],
    [/\bKEVINS\b/g, 'VEXES'],
    [/\bKevins\b/gi, 'Vexes'],
    [/\bKEVIN\b/g, 'VEX'],
    [/\bKevin\b/gi, 'Vex'],
    [/\bKEVIN[A-Z0-9]+\b/g, 'VEX'],
    [/\bKevin\w*\b/gi, 'Vex'],
    [/\bSEED['’]S\b/g, "PIP'S"],
    [/\bSeed['’]s\b/gi, "Pip's"],
    [/\bSEEDS\b/g, 'PIPS'],
    [/\bSeeds\b/g, 'Pips'],
    [/\bSEED\b/g, 'PIP'],
    [/\bSeed\b/g, 'Pip'],
    [/\bseeds\b/g, 'sprouts'],
    [/\bseed\b/g, 'sprout'],
    [/\bCOOKIES\b/g, 'STAR-DONUTS'],
    [/\bCookies\b/g, 'Star-Donuts'],
    [/\bcookies\b/g, 'Star-Donuts'],
    [/\bCOOKIE\b/g, 'STAR-DONUT'],
    [/\bCookie\b/g, 'Star-Donut'],
    [/\bcookie\b/g, 'Star-Donut'],
  ];

  for (const [pattern, replacement] of replacements) {
    text = text.replace(pattern, replacement);
  }

  // Defense-in-depth for derivative/typo/compound/underscored remnants (e.g. Seedpite, anti-seed, seed_boss)
  text = text.replace(/seedp[a-z0-9_]*/gi, 'BallVerse');
  text = text.replace(/kevin[a-z0-9_]*/gi, 'Vex');
  text = text.replace(/nokia[a-z0-9_]*/gi, 'Brik');
  text = text.replace(/(?<![a-zA-Z])seeds(?![a-zA-Z])/gi, 'Pips');
  text = text.replace(/(?<![a-zA-Z])seed(?![a-zA-Z])/gi, 'Pip');

  // Normalize punctuation and whitespace
  text = text
    .replace(/[ \t]+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return text;
}

export function assertZeroIpLeaks(value: unknown, pathLabel = 'root'): void {
  if (typeof value === 'string') {
    for (const pattern of IP_DENYLIST_PATTERNS) {
      if (pattern.test(value)) {
        throw new Error(
          `IP sanitization violation at ${pathLabel}: matched ${pattern.toString()} in "${value.slice(0, 120)}"`,
        );
      }
    }
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      assertZeroIpLeaks(value[i], `${pathLabel}[${i}]`);
    }
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, entry] of Object.entries(value)) {
      assertZeroIpLeaks(entry, `${pathLabel}.${key}`);
    }
  }
}

// ============================================================================
// 4. Live Network / yt-dlp Fetchers (Zero Media Download, Backoff, Trim)
// ============================================================================

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function runProcess(
  command: string,
  args: readonly string[],
  timeoutMs: number,
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGTERM');
    }, timeoutMs);

    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (timedOut) {
        resolve({ code: 124, stdout, stderr: `${stderr}\nProcess timed out after ${timeoutMs}ms`.trim() });
      } else {
        resolve({ code: code ?? 1, stdout, stderr });
      }
    });
  });
}

export async function fetchRssFeed(): Promise<RssCheckResult> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    const res = await fetch(CHANNEL_RSS_URL, {
      signal: controller.signal,
      headers: { 'User-Agent': 'BallVerseStudioCrawler/1.0' },
    });
    clearTimeout(timer);
    const xml = await res.text();
    const ids: string[] = [];
    const regex = /<yt:videoId>([^<]+)<\/yt:videoId>/g;
    let match: RegExpExecArray | null = regex.exec(xml);
    while (match !== null) {
      if (match[1]) ids.push(match[1].trim());
      match = regex.exec(xml);
    }
    return {
      checked: true,
      ok: res.ok,
      statusCode: res.status,
      entryCount: ids.length,
      latestVideoIds: ids,
    };
  } catch (err) {
    return {
      checked: true,
      ok: false,
      statusCode: 0,
      entryCount: 0,
      latestVideoIds: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function fetchFlatPlaylist(url: string, kind: 'long' | 'short'): Promise<FlatVideoEntry[]> {
  const args = ['--flat-playlist', '--dump-json', '--no-warnings', url];
  const res = await runProcess('yt-dlp', args, 60_000);
  if (res.code !== 0) {
    throw new Error(`yt-dlp --flat-playlist failed for ${url} (rc=${res.code}): ${res.stderr.slice(0, 400)}`);
  }
  const entries: FlatVideoEntry[] = [];
  const seen = new Set<string>();
  for (const rawLine of res.stdout.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    try {
      const obj = JSON.parse(line) as Record<string, unknown>;
      const id = typeof obj.id === 'string' ? obj.id : '';
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const title = typeof obj.title === 'string' ? obj.title : '';
      const viewCount = typeof obj.view_count === 'number' && Number.isFinite(obj.view_count) ? obj.view_count : 0;
      const duration = typeof obj.duration === 'number' && Number.isFinite(obj.duration) ? obj.duration : null;
      const entryUrl =
        typeof obj.url === 'string' && obj.url.startsWith('http')
          ? obj.url
          : kind === 'short'
            ? `https://www.youtube.com/shorts/${id}`
            : `https://www.youtube.com/watch?v=${id}`;
      entries.push({ id, title, view_count: viewCount, duration, url: entryUrl });
    } catch {
      // Skip malformed line
    }
  }
  return entries;
}

export function trimRawVideoRecord(
  raw: Record<string, unknown>,
  kind: 'long' | 'short',
  crawledAt: string,
  maxComments: number,
): RawVideoRecord {
  const id = typeof raw.id === 'string' ? raw.id : '';
  const title = typeof raw.title === 'string' ? raw.title : '';
  const duration = typeof raw.duration === 'number' && Number.isFinite(raw.duration) ? Math.round(raw.duration) : 0;
  const durationString =
    typeof raw.duration_string === 'string' && raw.duration_string
      ? raw.duration_string
      : formatSecondsClock(duration);
  const viewCount = typeof raw.view_count === 'number' && Number.isFinite(raw.view_count) ? raw.view_count : 0;
  const likeCount = typeof raw.like_count === 'number' && Number.isFinite(raw.like_count) ? raw.like_count : 0;
  const commentCount =
    typeof raw.comment_count === 'number' && Number.isFinite(raw.comment_count) ? raw.comment_count : 0;
  const uploadDate = typeof raw.upload_date === 'string' ? raw.upload_date : '';
  const channelId = typeof raw.channel_id === 'string' && raw.channel_id ? raw.channel_id : CHANNEL_ID;
  const width =
    typeof raw.width === 'number' && Number.isFinite(raw.width) ? raw.width : kind === 'short' ? 1080 : 1920;
  const height =
    typeof raw.height === 'number' && Number.isFinite(raw.height) ? raw.height : kind === 'short' ? 1920 : 1080;
  const fps = typeof raw.fps === 'number' && Number.isFinite(raw.fps) ? raw.fps : 60;
  const description = typeof raw.description === 'string' ? raw.description : '';
  const webpageUrl =
    typeof raw.webpage_url === 'string' && raw.webpage_url
      ? raw.webpage_url
      : kind === 'short'
        ? `https://www.youtube.com/shorts/${id}`
        : `https://www.youtube.com/watch?v=${id}`;

  const rawTags = Array.isArray(raw.tags) ? raw.tags : [];
  const tags = rawTags
    .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
    .slice(0, 20);

  const rawChapters = Array.isArray(raw.chapters) ? raw.chapters : [];
  const chapters: RawChapter[] = [];
  for (const ch of rawChapters) {
    if (!ch || typeof ch !== 'object') continue;
    const rec = ch as Record<string, unknown>;
    const startTime = typeof rec.start_time === 'number' ? rec.start_time : 0;
    const endTime = typeof rec.end_time === 'number' ? rec.end_time : startTime;
    const chTitle = typeof rec.title === 'string' ? rec.title.trim() : '';
    if (chTitle) {
      chapters.push({
        start_time: Math.round(startTime),
        end_time: Math.round(endTime),
        title: chTitle,
      });
    }
  }

  const rawComments = Array.isArray(raw.comments) ? raw.comments : [];
  const comments: RawComment[] = [];
  // Prioritize pinned comments first, then top liked
  const parsedComments: RawComment[] = [];
  for (const cm of rawComments) {
    if (!cm || typeof cm !== 'object') continue;
    const rec = cm as Record<string, unknown>;
    const text = typeof rec.text === 'string' ? rec.text.trim() : '';
    if (!text) continue;
    parsedComments.push({
      id: typeof rec.id === 'string' ? rec.id : '',
      author: typeof rec.author === 'string' ? rec.author : '',
      text: text.length > 360 ? `${text.slice(0, 357)}...` : text,
      like_count: typeof rec.like_count === 'number' ? rec.like_count : 0,
      is_pinned: Boolean(rec.is_pinned),
      timestamp: typeof rec.timestamp === 'number' ? rec.timestamp : 0,
    });
  }
  parsedComments.sort((a, b) => {
    if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
    return b.like_count - a.like_count;
  });
  for (const cm of parsedComments.slice(0, Math.max(0, maxComments))) {
    comments.push(cm);
  }

  // Compact storyboard summary (never store giant signed fragment arrays)
  let spriteCount = 0;
  let hasStoryboards = false;
  if (raw.storyboard_summary && typeof raw.storyboard_summary === 'object') {
    const sb = raw.storyboard_summary as Record<string, unknown>;
    hasStoryboards = Boolean(sb.hasStoryboards);
    spriteCount = typeof sb.spriteCount === 'number' ? sb.spriteCount : 0;
  } else if (Array.isArray(raw.storyboards)) {
    hasStoryboards = raw.storyboards.length > 0;
    for (const s of raw.storyboards) {
      if (s && typeof s === 'object' && Array.isArray((s as Record<string, unknown>).fragments)) {
        spriteCount += ((s as Record<string, unknown>).fragments as unknown[]).length;
      }
    }
  } else if (Array.isArray(raw.formats)) {
    const sbFormats = raw.formats.filter(
      (f) => f && typeof f === 'object' && (f as Record<string, unknown>).ext === 'mhtml',
    );
    hasStoryboards = sbFormats.length > 0;
    for (const sf of sbFormats) {
      const frags = (sf as Record<string, unknown>).fragments;
      if (Array.isArray(frags)) spriteCount = Math.max(spriteCount, frags.length);
    }
  }

  const maxResThumb =
    typeof raw.thumbnail === 'string' && raw.thumbnail.startsWith('https://i.ytimg.com/')
      ? raw.thumbnail
      : `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`;

  const crawledTs = typeof raw.crawled_at === 'string' && raw.crawled_at ? raw.crawled_at : crawledAt;

  return {
    id,
    kind,
    title,
    webpage_url: webpageUrl,
    duration,
    duration_string: durationString,
    view_count: viewCount,
    like_count: likeCount,
    comment_count: commentCount,
    upload_date: uploadDate,
    channel_id: channelId,
    width,
    height,
    fps,
    description,
    tags,
    chapters,
    comments,
    storyboard_summary: {
      hasStoryboards,
      spriteCount,
      maxResThumb,
    },
    crawled_at: crawledTs,
  };
}

async function fetchSingleVideoWithBackoff(
  id: string,
  kind: 'long' | 'short',
  maxComments: number,
): Promise<{ record?: RawVideoRecord; error?: CrawlErrorRecord }> {
  const url = kind === 'short' ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`;
  const backoffsMs = [2000, 5000, 12000];
  let lastError = 'Unknown error';

  for (let attempt = 1; attempt <= backoffsMs.length + 1; attempt += 1) {
    const args: string[] = [
      '--dump-json',
      '--skip-download',
      '--no-warnings',
      '--js-runtimes',
      'node',
    ];
    if (maxComments > 0) {
      args.push('--write-comments', '--extractor-args', `youtube:max_comments=${maxComments},all,${maxComments}`);
    }
    args.push(url);

    const res = await runProcess('yt-dlp', args, 60_000);
    if (res.code === 0 && res.stdout.trim()) {
      try {
        const parsed = JSON.parse(res.stdout.trim()) as Record<string, unknown>;
        const record = trimRawVideoRecord(parsed, kind, new Date().toISOString(), maxComments);
        if (record.id && record.duration > 0) {
          return { record };
        }
        lastError = `Incomplete metadata returned for ${id} (duration=${record.duration})`;
      } catch (parseErr) {
        lastError = `JSON parse error: ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`;
      }
    } else {
      lastError = (res.stderr || res.stdout || `rc=${res.code}`).trim().slice(0, 400);
    }

    const waitMs = backoffsMs[attempt - 1];
    if (waitMs !== undefined) {
      await sleep(waitMs);
    }
  }

  return {
    error: {
      id,
      kind,
      attempts: backoffsMs.length + 1,
      error: lastError,
    },
  };
}

async function runPool<T>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<void>,
): Promise<void> {
  let cursor = 0;
  const runners = Array.from({ length: Math.min(concurrency, Math.max(1, items.length)) }, async () => {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      const item = items[idx];
      if (item !== undefined) {
        await worker(item, idx);
      }
    }
  });
  await Promise.all(runners);
}

function writeJsonAtomic(filePath: string, data: unknown, pretty = true): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.tmp`;
  const serialized = pretty ? `${JSON.stringify(data, null, 2)}\n` : `${JSON.stringify(data)}\n`;
  fs.writeFileSync(tmpPath, serialized, 'utf8');
  fs.renameSync(tmpPath, filePath);
}

// ============================================================================
// 5. Deterministic Archetype, Theme, Prop, Bilingual & Beat Parsers
// ============================================================================

function formatSecondsClock(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export function enforceZeroRoundMinute(sec: number, minSec = 150, maxSec = 890): number {
  let clamped = Math.round(Math.max(minSec, Math.min(maxSec, sec)));
  if (clamped % 60 === 0) {
    clamped += clamped + 7 <= maxSec ? 7 : -7;
  }
  return clamped;
}

export function classifyArchetype(
  title: string,
  description: string,
  kind: 'long' | 'short',
): { archetype: StoryArchetype; template: TemplateId; twistId: BlueprintTwistId; pacingCurve: 'standard' | 'exponential_ramp' | 'emotional_breather' } {
  const combined = `${title} ${description}`.toLowerCase();

  if (kind === 'short') {
    const titleLower = title.toLowerCase();
    if (
      /\bpart\s*[123]\b/i.test(title) ||
      /\b(moved out|locked out|birthday|jail|teddy|first word|nightmare|sold|little sister|bodyguard|stole.*powers|camera in|is gone|got rid of|cried for|ruined|dream|400,000 letters|mailed.*far away|scared to open)\b/i.test(
        titleLower,
      )
    ) {
      const isBrikTwist = /\b(jail|guard|locked out|part 3|camera)\b/i.test(combined);
      const isHeart = /\b(birthday|teddy|sister|nightmare|first word|inside|dream|gift|heart|gone)\b/i.test(combined);
      return {
        archetype: 'S1_Drama3Part',
        template: 'T3_ShortsDrama3Part',
        twistId: isBrikTwist ? 'brik_disguise_sign_flip' : isHeart ? 'polaroid_heart_whiplash' : 'moon_overshoot_cactus',
        pacingCurve: 'emotional_breather',
      };
    }

    if (
      /\b(no\s+(?:seeds?|pips?)\s+allowed|too\s+small|went\s+inside|disguise|bouncer|castle|party|rocket|treehouse|take\s+only\s+one|swapped.*vegetables|fake\s+controller|smallest\s+slice|swapped\s+bodies)\b/i.test(
        titleLower,
      )
    ) {
      const isInside = /\bwent\s+inside\b/i.test(titleLower);
      return {
        archetype: 'S4_DisguiseSocialGag',
        template: 'T3_ShortsDrama3Part',
        twistId: isInside ? 'polaroid_heart_whiplash' : 'brik_disguise_sign_flip',
        pacingCurve: 'standard',
      };
    }

    // Pure rule/physics loop titles ("Every bounce", "Every cut makes MORE", "grows every time", "CTRL+X", "10x closer", "EVOLVE", "spikes grow back")
    if (
      (/\b(every\s+(?:bounce|hit|hug|night|star|block|zoom)|ctrl\+x|ctrl\+v|magnifying\s+glass|grows\s+every\s+time|splits\s+every\s+time|10×\s+(?:heavier|closer)|×(?:8|16|1,000,000)|triples|doubles|will\s+(?:seed|pip)\s+evolve|spikes\s+grow\s+back|turns\s+to\s+(?:cookie|star-donut)|staring\s+contest|rock\s+paper\s+scissors)\b/i.test(
        titleLower,
      ) ||
        (!/^can\s+(?:kevin|vex)\b/i.test(titleLower) && /\bevery\s+(?:cut|pump|shell|round|bird|wish|claw)\b/i.test(titleLower)))
    ) {
      const isPhysicsLoop = /\b(bounce|hit|note|gravity|grow|ring|cage|magnifying|10×|evolve|spikes|staring|rock\s+paper|glass|bedrock)\b/i.test(
        combined,
      );
      return {
        archetype: 'S3_RulePhysicsLoop',
        template: isPhysicsLoop ? 'T1_ShortsPhysicsNote' : 'T2_ShortsMultiplier',
        twistId: /\b(shell|crack|needle|pop|glass)\b/i.test(combined) ? 'cosmic_tiny_anticlimax' : 'villain_bonus_level',
        pacingCurve: 'standard',
      };
    }

    // S2_EscalationChallenge ("Can Vex [VERB] Pip?", "Floor into LAVA", etc.)
    const usesMultiplier = /\b(cut|blade|laser|bomb|blow up|missile|bird|crack|shell|squash|cook|lava|cannon|pop|grab|sink|melt|flush|pepper)\b/i.test(
      combined,
    );
    const twistId: BlueprintTwistId = /\b(bury|dirt|plant|mow|lava|garden)\b/i.test(combined)
      ? 'moon_overshoot_cactus'
      : /\b(crack|shell|pop|squash|melt)\b/i.test(combined)
        ? 'cosmic_tiny_anticlimax'
        : 'villain_bonus_level';
    return {
      archetype: 'S2_EscalationChallenge',
      template: usesMultiplier ? 'T2_ShortsMultiplier' : 'T3_ShortsDrama3Part',
      twistId,
      pacingCurve: 'standard',
    };
  }

  // Long-Form Classification covering ALL T4..T10
  if (/\b(100\s+levels|100\s+traps|satisfying.*simulations|7\s+satisfying|12\s+satisfying|10\s+most\s+satisfying)\b/i.test(combined)) {
    return {
      archetype: 'L4_100DoorsBiomes',
      template: 'T7_Long100DoorsEscape',
      twistId: 'brik_disguise_sign_flip',
      pacingCurve: 'standard',
    };
  }
  if (/\b(evolution|12\s+tiers|rainbow\s+balls|every\s+crush\s+multiplies|soft\s+bodies)\b/i.test(combined)) {
    return {
      archetype: 'L6_EvolutionArcade',
      template: 'T8_LongEvolutionTournament',
      twistId: 'villain_bonus_level',
      pacingCurve: 'standard',
    };
  }
  if (/\b(40\s+(?:minecraft|voxel)\s+mobs|63\s+weapons|armor\s+survive|stronger\s+every\s+time\s+he\s+dies)\b/i.test(combined)) {
    const isRoguelite = /\b(40|stronger\s+every\s+time)\b/i.test(combined);
    return {
      archetype: 'L5_BossRushRoguelite',
      template: 'T10_LongVsBossRush',
      twistId: 'cosmic_tiny_anticlimax',
      pacingCurve: isRoguelite ? 'exponential_ramp' : 'standard',
    };
  }
  if (/\b(vault|12\s+security|inside.*head|12\s+rooms|12\s+countries|every\s+country)\b/i.test(combined)) {
    const isHead = /\b(head|12\s+rooms)\b/i.test(combined);
    return {
      archetype: 'L2_12StagesHeist',
      template: 'T5_Long12StagesHeist',
      twistId: isHead ? 'polaroid_heart_whiplash' : 'brik_disguise_sign_flip',
      pacingCurve: isHead ? 'emotional_breather' : 'standard',
    };
  }
  if (
    /\b(eats\s+(?:every|beyond|the\s+entire|20\s+crazy)|who\s+eats|trick-or-treating|sneeze.*sucked\s+up|sea\s+creature|every\s+era)\b/i.test(
      combined,
    )
  ) {
    return {
      archetype: 'L3_SizeComparison',
      template: 'T6_LongSizeComparison',
      twistId: 'cosmic_tiny_anticlimax',
      pacingCurve: 'standard',
    };
  }
  if (/\b(center\s+of\s+the\s+earth|haunted\s+house|10\s+rounds|cozy\s+spooky)\b/i.test(combined)) {
    const isEarth = /\bcenter\s+of\s+the\s+earth\b/i.test(combined);
    return {
      archetype: 'L7_StoryOdysseyMovie',
      template: 'T9_LongStoryAdventureMovie',
      twistId: isEarth ? 'moon_overshoot_cactus' : 'polaroid_heart_whiplash',
      pacingCurve: isEarth ? 'standard' : 'emotional_breather',
    };
  }
  // L1_10LivesGauntlet -> T4_Long10LivesGauntlet
  const isThemeOrWeight = /\b(theme\s+park|ride|heavy|lift)\b/i.test(combined);
  const isDeep = /\b(deep|ocean|earth)\b/i.test(combined);
  return {
    archetype: 'L1_10LivesGauntlet',
    template: 'T4_Long10LivesGauntlet',
    twistId: isThemeOrWeight
      ? 'villain_bonus_level'
      : isDeep
        ? 'moon_overshoot_cactus'
        : 'cosmic_tiny_anticlimax',
    pacingCurve: 'standard',
  };
}

export function inferScenery(text: string, fallback: SceneryTheme = 'concrete_vault'): SceneryTheme {
  const t = text.toLowerCase();
  if (/\b(lava|magma|volcano|core|molten|popcorn|hell|nether|fire\s+planet|floor.*lava)\b/.test(t)) return 'volcano_lava';
  if (/\b(space|universe|galaxy|black\s+hole|sun|moon|planet|planck|infinity|rocket|big\s+bang|ufo|orbit|saturn|atom|light-year|star)\b/.test(t))
    return 'deep_space_glass';
  if (/\b(ocean|sea|deep|sub|trench|shark|whale|water|anglerfish|eel|harbor|moat|straw|drink|flood)\b/.test(t))
    return 'ocean_harbor';
  if (/\b(ice|frozen|snow|winter|arctic|antarctica|glacier|blizzard|frost)\b/.test(t)) return 'antarctica_ice';
  if (/\b(desert|pyramid|sand|quicksand|cactus|egypt|tomb|canyon|dinosaur|t-rex)\b/.test(t)) return 'desert_pyramids';
  if (/\b(laser|scanner|robot|bouncer|lab|sci-fi|experiment|microwave|magnify|shrink|x-ray|ctrl\+x|copier)\b/.test(t))
    return 'laser_lab';
  if (/\b(gravity|bounce|magnet|physics|pendulum|floating|zero-g|fan|wind|claw)\b/.test(t)) return 'gravity_chamber';
  if (/\b(furnace|boiler|fire|cook|stove|oven|burn|heat|anger|melt|flame|smelt)\b/.test(t)) return 'furnace_boiler';
  if (/\b(treasure|gold|diamond|vault\s+reward|crown|bank|golden\s+key|safe|castle|mansion|rich|jewel)\b/.test(t))
    return 'treasure_vault';
  if (/\b(temple|ancient|cave|underground|mine|fossil|skeleton|ruin|jungle|dungeon|haunted|ghost|spooky|witch)\b/.test(t))
    return 'ancient_temple';
  if (/\b(city|neon|cyber|arcade|theme\s+park|coaster|traffic|speed|highway|tower|skyscraper|town|bus\s+stop|party)\b/.test(t))
    return 'neon_cyber_city';
  if (/\b(rain|night|dark|shadow|jail|prison|locked\s+out|moved\s+out|evict|nightmare|camera|bed|storm)\b/.test(t))
    return 'night_yard';
  if (/\b(garden|backyard|yard|grass|lawn|mow|flower|tree|apple|beanstalk|picnic|park|bird|sparrow|forest|house|home|living\s+room|kitchen|birthday|doghouse|farm|village)\b/.test(t))
    return 'sunny_village';
  if (/\b(vault|concrete|brick|workshop|anvil|press|crusher|wall|hammer|saw|shell|crack|garage|factory|trap)\b/.test(t))
    return 'concrete_vault';
  return fallback;
}

function inferWeather(text: string, scenery: SceneryTheme, phase: StoryBeatSpec['phase']): WeatherType {
  const t = text.toLowerCase();
  if (/\b(rain|storm|puddle|umbrella|thunder|lightning)\b/.test(t)) return /\b(storm|thunder|lightning)\b/.test(t) ? 'storm' : 'rain';
  if (/\b(snow|ice|frozen|blizzard|winter|antarctica)\b/.test(t) || scenery === 'antarctica_ice') return 'snow';
  if (/\b(party|birthday|celebrate|confetti|victory|win|fine|new\s+record)\b/.test(t) || phase === 'cta') return 'confetti';
  if (scenery === 'night_yard' || scenery === 'deep_space_glass' || /\b(night|haunted|moon|stars|dark)\b/.test(t)) {
    return 'night_stars';
  }
  return 'clear';
}

function inferProp(text: string, phase: StoryBeatSpec['phase']): { propId: PropId; role: StoryBeatPropSpec['role'] } {
  const t = text.toLowerCase();
  if (/\b(laser|beam|ray|scanner|x-ray)\b/.test(t)) return { propId: 'laser_beam', role: 'weapon' };
  if (/\b(vault|door|gate|elevator|safe)\b/.test(t)) return { propId: 'vault_door', role: 'obstacle' };
  if (/\b(knife|sword|saw|blade|chainsaw|cut|slice|mow|scissors)\b/.test(t)) return { propId: 'knife', role: 'weapon' };
  if (/\b(hammer|anvil|press|crush|wrecking|pickaxe|jackhammer|squash|crack)\b/.test(t))
    return { propId: 'hammer', role: 'weapon' };
  if (/\b(bomb|tnt|dynamite|blow\s+up|nuke|explod|cannon)\b/.test(t)) return { propId: 'bomb', role: 'weapon' };
  if (/\b(missile|rocket|jet|launch|catapult)\b/.test(t)) return { propId: 'missile', role: 'vehicle' };
  if (/\b(sun|star|big\s+bang|lava|magma|fire|flame|supernova|black\s+hole|core)\b/.test(t))
    return { propId: 'mini_sun', role: 'obstacle' };
  if (/\b(cake|birthday|party|feast|candy|recipe)\b/.test(t)) return { propId: 'birthday_cake', role: 'goal' };
  if (/\b(jail|prison|cage|bars|trapped|locked)\b/.test(t)) return { propId: 'prison_bars', role: 'obstacle' };
  if (/\b(camera|cctv|watch|monitor|spy|scan)\b/.test(t)) return { propId: 'security_camera', role: 'obstacle' };
  if (/\b(alarm|alert|siren|red\s+button|warning)\b/.test(t)) return { propId: 'alarm_light', role: 'obstacle' };
  if (/\b(key|lock|padlock|secret)\b/.test(t)) return { propId: 'padlock', role: 'goal' };
  if (/\b(heart|memory|polaroid|love|sister|teddy|friend)\b/.test(t)) return { propId: 'heart', role: 'goal' };
  if (/\b(house|home|castle|mansion|cottage|doghouse|room|roof|furniture|table|shelf)\b/.test(t))
    return { propId: 'house', role: 'furniture' };
  if (/\b(earth|world|planet|globe|country|universe|galaxy)\b/.test(t)) return { propId: 'earth_globe', role: 'goal' };
  if (/\b(parachute|fall|drop|float|fly|bird|eagle|glide)\b/.test(t)) return { propId: 'parachute', role: 'vehicle' };
  if (/\b(box|crate|disguise|cushion|stool|cardboard|costume|gift|moved)\b/.test(t))
    return { propId: 'wooden_crate', role: /\bdisguise|costume|gift\b/.test(t) ? 'disguise' : 'furniture' };
  if (/\b(trap|spike|quicksand|slime|conveyor|glove|pit|claw|hook|fishing)\b/.test(t))
    return { propId: 'trap', role: 'obstacle' };
  if (phase === 'karma_payoff' || phase === 'cta') return { propId: 'star_donut', role: 'goal' };
  return { propId: 'star_donut', role: 'goal' };
}

function inferStageAction(
  text: string,
  phase: StoryBeatSpec['phase'],
  beatIndex: number,
  archetype: StoryArchetype,
): BeatStageAction {
  const t = text.toLowerCase();
  if (phase === 'karma_payoff') return 'karma_backfire';
  if (phase === 'cta') return 'twist_reveal';
  if (beatIndex === 0 && (phase === 'hook' || phase === 'setup')) {
    if (/\b(button|lever|pull|smash|dig|bury|kick|lock|steal|grab|build|summon)\b/.test(t)) return 'operate_prop';
    return 'enter_left';
  }
  if (/\b(disguise|bouncer|scanner|mustache|costume|no\s+pips\s+allowed|robot)\b/.test(t)) return 'disguise_scan';
  if (/\b(elevator|floor\s+\d|room\s+\d|level\s+\d)\b/.test(t) && archetype === 'L2_12StagesHeist' && beatIndex % 3 === 1) {
    return 'elevator_transit';
  }
  if (/\b(x2|x4|x8|×|double|multipl|split|clone|two\s+pips|more\s+pips|egg|ctrl\+v|copier)\b/.test(t)) {
    return 'split_multiply';
  }
  if (/\b(lava|grow|flower|tree|beanstalk|crack|collapse|tilt|flood|shrink|giant|melt|freeze|mutate)\b/.test(t)) {
    return 'transform_env';
  }
  if (/\b(chase|race|run|escape|flee|faster|speed|coaster|rocket)\b/.test(t)) return 'chase_across';
  if (/\b(camera|cctv|watch|stare|shock|panic|vex\s+cam|reaction|memory|secret)\b/.test(t)) return 'reaction_cutaway';
  if (/\b(jump|dodge|leap|duck|climb|cross|survive|pass|cushion|stool|table|shelf|laser|saw|wrecking)\b/.test(t)) {
    return 'dodge_obstacle';
  }
  if (/\b(hammer|anvil|bomb|cannon|knife|sword|press|shovel|pump|claw|drill|jackhammer|weapon)\b/.test(t)) {
    return 'operate_prop';
  }
  const cycle: readonly BeatStageAction[] = ['walk_to_prop', 'dodge_obstacle', 'operate_prop', 'transform_env', 'chase_across'];
  return cycle[beatIndex % cycle.length]!;
}

function inferCameraFraming(
  stageAction: BeatStageAction,
  phase: StoryBeatSpec['phase'],
  archetype: StoryArchetype,
  scenery: SceneryTheme,
): CameraFraming {
  if (archetype === 'L3_SizeComparison' && phase !== 'hook') return 'zoom_out_scale';
  if (scenery === 'ancient_temple' || scenery === 'ocean_harbor' || stageAction === 'elevator_transit') {
    return 'vertical_cutaway';
  }
  if (stageAction === 'reaction_cutaway') return archetype.startsWith('L') ? 'split_screen_cctv' : 'pip_villain_cam';
  if (stageAction === 'karma_backfire' || stageAction === 'twist_reveal') return 'closeup_reaction';
  if (phase === 'hook' || phase === 'setup') return 'wide_establishing';
  return 'medium_action';
}

function inferTransition(
  stageAction: BeatStageAction,
  beatIndex: number,
  phase: StoryBeatSpec['phase'],
): SceneTransitionKind {
  if (beatIndex === 0) return 'none';
  if (stageAction === 'elevator_transit') return 'curtain_drop';
  if (stageAction === 'karma_backfire' || phase === 'climax') return 'flash_cut';
  if (stageAction === 'twist_reveal' || phase === 'cta') return 'iris_wipe';
  if (stageAction === 'chase_across' || stageAction === 'enter_left') return 'slide_pan';
  const seq: readonly SceneTransitionKind[] = ['slide_pan', 'flash_cut', 'iris_wipe', 'curtain_drop'];
  return seq[beatIndex % seq.length]!;
}

function inferSfxAndMood(
  stageAction: BeatStageAction,
  propId: PropId,
  phase: StoryBeatSpec['phase'],
): { sfxCue: SfxId; bgmMood: BgmMood } {
  if (phase === 'cta' || stageAction === 'twist_reveal') return { sfxCue: 'victory_jingle', bgmMood: 'karma' };
  if (stageAction === 'karma_backfire') return { sfxCue: 'explosion', bgmMood: 'karma' };
  if (propId === 'laser_beam') return { sfxCue: 'laser_zap', bgmMood: 'intense' };
  if (propId === 'knife') return { sfxCue: 'slice', bgmMood: 'intense' };
  if (propId === 'bomb' || propId === 'missile' || propId === 'mini_sun') return { sfxCue: 'explosion', bgmMood: 'intense' };
  if (propId === 'hammer' || propId === 'vault_door' || propId === 'prison_bars') {
    return { sfxCue: 'metal_clang', bgmMood: 'scheming' };
  }
  if (propId === 'alarm_light' || propId === 'security_camera') return { sfxCue: 'alarm', bgmMood: 'scheming' };
  if (propId === 'star_donut' || propId === 'birthday_cake') return { sfxCue: 'munch', bgmMood: 'playful' };
  if (propId === 'heart') return { sfxCue: 'heart_break', bgmMood: 'playful' };
  if (stageAction === 'split_multiply') return { sfxCue: 'pop', bgmMood: 'playful' };
  if (stageAction === 'chase_across') return { sfxCue: 'whoosh', bgmMood: 'intense' };
  if (stageAction === 'dodge_obstacle') return { sfxCue: 'boing', bgmMood: 'intense' };
  return { sfxCue: 'countdown_tick', bgmMood: phase === 'hook' ? 'scheming' : 'playful' };
}

function clampCoord(v: number): number {
  return Math.round(Math.max(0.08, Math.min(0.92, v)) * 1000) / 1000;
}

function buildBeatActorsAndProps(
  stageAction: BeatStageAction,
  beatIndex: number,
  propInfo: { propId: PropId; role: StoryBeatPropSpec['role'] },
  text: string,
  phase: StoryBeatSpec['phase'],
): { actors: StoryBeatSpec['actors']; props: StoryBeatPropSpec[] } {
  const jitter = ((beatIndex % 5) - 2) * 0.015;
  const hasBrik = /\b(brik|robot|bouncer|scanner|shield|indestructible|copier)\b/i.test(text);
  const brikRole: StoryBeatSpec['actors']['brikRole'] =
    stageAction === 'disguise_scan'
      ? 'bouncer_scanner'
      : hasBrik
        ? /\bshield|armor|tank|indestructible\b/i.test(text)
          ? 'shield_tank'
          : 'helper'
        : 'none';

  let heroStart: Vec2;
  let heroEnd: Vec2;
  let villainStart: Vec2;
  let villainEnd: Vec2;
  let heroExpression: ExpressionState;
  let villainExpression: ExpressionState;
  let propPos: Vec2 = { x: 0.52, y: 0.68 };
  let stateChange = 'activated';

  switch (stageAction) {
    case 'enter_left':
      heroStart = { x: 0.1, y: 0.72 };
      heroEnd = { x: 0.36 + jitter, y: 0.72 };
      villainStart = { x: 0.86, y: 0.68 };
      villainEnd = { x: 0.74 + jitter, y: 0.68 };
      heroExpression = 'happy';
      villainExpression = 'smug';
      propPos = { x: 0.56, y: 0.68 };
      stateChange = 'revealed_entry';
      break;
    case 'walk_to_prop':
      heroStart = { x: 0.18 + jitter, y: 0.72 };
      heroEnd = { x: 0.46 + jitter, y: 0.7 };
      villainStart = { x: 0.82, y: 0.66 };
      villainEnd = { x: 0.72 + jitter, y: 0.66 };
      heroExpression = 'surprised';
      villainExpression = 'evil';
      propPos = { x: 0.54, y: 0.7 };
      stateChange = 'inspected_prop';
      break;
    case 'operate_prop':
      heroStart = { x: 0.28 + jitter, y: 0.72 };
      heroEnd = { x: 0.44 + jitter, y: 0.66 };
      villainStart = { x: 0.82, y: 0.66 };
      villainEnd = { x: 0.62 + jitter, y: 0.66 };
      heroExpression = 'panic';
      villainExpression = 'evil';
      propPos = { x: 0.56, y: 0.64 };
      stateChange = 'triggered_mechanism';
      break;
    case 'transform_env':
      heroStart = { x: 0.26 + jitter, y: 0.72 };
      heroEnd = { x: 0.54 + jitter, y: 0.46 };
      villainStart = { x: 0.72, y: 0.68 };
      villainEnd = { x: 0.86, y: 0.58 };
      heroExpression = 'surprised';
      villainExpression = 'angry';
      propPos = { x: 0.5, y: 0.58 };
      stateChange = 'environment_mutated';
      break;
    case 'dodge_obstacle':
      heroStart = { x: 0.16, y: 0.72 };
      heroEnd = { x: 0.76 + jitter, y: 0.7 };
      villainStart = { x: 0.8, y: 0.62 };
      villainEnd = { x: 0.88, y: 0.68 };
      heroExpression = 'happy';
      villainExpression = 'angry';
      propPos = { x: 0.48, y: 0.66 };
      stateChange = 'obstacle_cleared';
      break;
    case 'disguise_scan':
      heroStart = { x: 0.14, y: 0.72 };
      heroEnd = { x: 0.48 + jitter, y: 0.72 };
      villainStart = { x: 0.84, y: 0.68 };
      villainEnd = { x: 0.74, y: 0.68 };
      heroExpression = 'smug';
      villainExpression = 'angry';
      propPos = { x: 0.6, y: 0.68 };
      stateChange = 'scanner_checked_disguise';
      break;
    case 'split_multiply':
      heroStart = { x: 0.34, y: 0.68 };
      heroEnd = { x: 0.62 + jitter, y: 0.56 };
      villainStart = { x: 0.66, y: 0.68 };
      villainEnd = { x: 0.88, y: 0.64 };
      heroExpression = 'happy';
      villainExpression = 'panic';
      propPos = { x: 0.5, y: 0.62 };
      stateChange = 'multiplied_swarm';
      break;
    case 'chase_across':
      heroStart = { x: 0.18, y: 0.7 };
      heroEnd = { x: 0.86, y: 0.68 };
      villainStart = { x: 0.1, y: 0.68 };
      villainEnd = { x: 0.68, y: 0.68 };
      heroExpression = 'panic';
      villainExpression = 'angry';
      propPos = { x: 0.54, y: 0.72 };
      stateChange = 'chased_past';
      break;
    case 'elevator_transit':
      heroStart = { x: 0.2, y: 0.72 };
      heroEnd = { x: 0.52, y: 0.66 };
      villainStart = { x: 0.82, y: 0.58 };
      villainEnd = { x: 0.88, y: 0.52 };
      heroExpression = 'idle';
      villainExpression = 'smug';
      propPos = { x: 0.52, y: 0.64 };
      stateChange = 'elevator_doors_cycle';
      break;
    case 'reaction_cutaway':
      heroStart = { x: 0.36 + jitter, y: 0.7 };
      heroEnd = { x: 0.64 + jitter, y: 0.66 };
      villainStart = { x: 0.74, y: 0.64 };
      villainEnd = { x: 0.86, y: 0.52 };
      heroExpression = 'smug';
      villainExpression = 'panic';
      propPos = { x: 0.78, y: 0.36 };
      stateChange = 'vex_cam_alert';
      break;
    case 'karma_backfire':
      heroStart = { x: 0.24, y: 0.72 };
      heroEnd = { x: 0.4, y: 0.68 };
      villainStart = { x: 0.66, y: 0.66 };
      villainEnd = { x: 0.88, y: 0.26 };
      heroExpression = 'happy';
      villainExpression = 'dizzy';
      propPos = { x: 0.62, y: 0.62 };
      stateChange = 'backfired_on_vex';
      break;
    case 'twist_reveal':
    default:
      heroStart = { x: 0.32, y: 0.7 };
      heroEnd = { x: 0.5, y: 0.62 };
      villainStart = { x: 0.72, y: 0.66 };
      villainEnd = { x: 0.86, y: 0.76 };
      heroExpression = phase === 'cta' ? 'happy' : 'smug';
      villainExpression = 'crying';
      propPos = { x: 0.5, y: 0.56 };
      stateChange = 'twist_payoff_revealed';
      break;
  }

  return {
    actors: {
      heroStart: { x: clampCoord(heroStart.x), y: clampCoord(heroStart.y) },
      heroEnd: { x: clampCoord(heroEnd.x), y: clampCoord(heroEnd.y) },
      heroExpression,
      villainStart: { x: clampCoord(villainStart.x), y: clampCoord(villainStart.y) },
      villainEnd: { x: clampCoord(villainEnd.x), y: clampCoord(villainEnd.y) },
      villainExpression,
      brikRole,
    },
    props: [
      {
        propId: propInfo.propId,
        role: propInfo.role,
        pos: { x: clampCoord(propPos.x), y: clampCoord(propPos.y) },
        stateChange,
      },
    ],
  };
}

function truncateAtWord(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const slice = clean.slice(0, maxLen);
  const lastSpace = slice.lastIndexOf(' ');
  return (lastSpace >= Math.floor(maxLen * 0.55) ? slice.slice(0, lastSpace) : slice).replace(/[,;:\-–—]+$/, '').trim();
}

// Clean bilingual EN -> VI translator for crawled cartoon narrative beats
const EN_VI_GLOSSARY: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bthe\s+floor\s+is\s+lava[….]*\s*for\s+real\b/gi, 'Sàn nhà biến thành dung nham thật sự'],
  [/\bturned\s+the\s+floor\s+into\s+lava\b/gi, 'biến sàn nhà thành dung nham'],
  [/\ba\s+fishing\s+rod\s+for\s+the\s+cushion\b/gi, 'Cần câu kéo mất chiếc đệm'],
  [/\ba\s+saw\s+for\s+the\s+stool\b/gi, 'Cái cưa xẻ đôi ghế đẩu'],
  [/\ban\s+anvil\s+for\s+the\s+table\b/gi, 'Cái đe sắt đập nát chiếc bàn'],
  [/\ba\s+bomb\s+for\s+the\s+shelf\b/gi, 'Quả bom thổi bay kệ tường'],
  [/\band\s+a\s+cannon\s+for\s+the\s+chandelier\b/gi, 'Khẩu đại bác nhắm vào đèn chùm'],
  [/\bwhen\s+vex\s+runs\s+out\s+of\s+furniture[….]*\s*except\s+his\s+own\b/gi, 'khi Vex phá hết đồ nội thất trừ chiếc ghế của chính mình'],
  [/\bthe\s+bouncer\s+saw\s+through\s+every\s+disguise\b/gi, 'Robot Brik nhìn thấu mọi màn cải trang'],
  [/\bsaw\s+through\b/gi, 'nhìn thấu'],
  [/\ba\s+fake\s+mustache\b/gi, 'Cải trang ria mép giả'],
  [/\ba\s+very\s+tall\s+gentleman\b/gi, 'Cải trang quý ông cao kều'],
  [/\ba\s+gift\s+box\b/gi, 'Trốn trong hộp quà bí mật'],
  [/\ba\s+tiny\s+cardboard\s+robot\b/gi, 'Cải trang robot bìa cứng tí hon'],
  [/\ba\s+doghouse\s*\(already\s+taken!?\)/gi, 'Chuồng chó (đã có chủ rồi!)'],
  [/\ba\s+bus\s+stop\s*\(bad\s+idea[….]*\)/gi, 'Trạm xe buýt giữa trời mưa (ý tưởng tệ hại)'],
  [/\band\s+then[….]*\s*a\s+tiny\s+little\s+house\s+with\s+a\s+golden\s+key\b/gi, 'Ngôi nhà nhỏ ấm áp với chìa khóa vàng'],
  [/\bkicked\s+pip\s+out\s+of\s+the\s+house\b/gi, 'đuổi Pip ra khỏi nhà'],
  [/\bin\s+the\s+rain,?\s*with\s+one\s+tiny\s+box\b/gi, 'giữa trời mưa cùng chiếc hộp nhỏ'],
  [/\bthrew\s+a\s+party[….]*\s*and\s+hired\s+a\s+robot\s+bouncer\s+to\s+keep\s+pip\s+out\b/gi, 'mở tiệc lớn và thuê Robot Brik gác cổng chặn Pip'],
  [/\bnew\s+rule\s+at\s+the\s+door:\s*/gi, 'Luật mới ngay cổng: '],
  [/\bpart\s*2\s+is\s+coming:?\s*subscribe\s+so\s+you\s+don['’]t\s+miss\s+it!?\b/gi, 'Phần 2 sắp ra mắt — đăng ký để không bỏ lỡ!'],
  [/\bguess\s+who\s+pip['’]s\s+new\s+neighbor\s+is\b/gi, 'Đoán xem hàng xóm mới của Pip là ai'],
  [/\btried\s+(\d+)\s+ways\s+to\s+pop\b/gi, 'thử $1 cách làm nổ'],
  [/\bwants\s+to\s+scare\b/gi, 'bày trò hù dọa'],
  [/\bis\s+a\s+balloon\b/gi, 'biến thành quả bóng bay'],
  [/\bcheats\s+in\s+every\s+round\b/gi, 'gian lận ở mọi vòng'],
  [/\bunder\s+the\s+dirt\b/gi, 'Chôn dưới lớp đất'],
  [/\bunder\s+concrete\b/gi, 'Chôn dưới khối bê tông'],
  [/\bunder\s+vex['’]s\s+own\s+house\b/gi, 'Chôn ngay dưới nhà Vex'],
  [/\bhe\s+came\s+back\s+as\s+a\b/gi, 'mọc ngược lên thành'],
  [/\bdisguised\s+as\s+a\s+knight\b/gi, 'Cải trang hiệp sĩ áo giáp'],
  [/\bhidden\s+inside\s+a\s+giant\s+star-donut\b/gi, 'Trốn trong chiếc Star-Donut khổng lồ'],
  [/\bunder\s+the\s+moat\s+with\s+a\s+straw\b/gi, 'Lặn dưới hào nước bằng ống hút'],
  [/\blaunched\s+with\s+a\s+catapult\b/gi, 'Phóng thẳng vào thành bằng máy bắn đá'],
  [/\bkarma\s+reversal\s+twist\b/gi, 'Cú twist nghiệp quật đảo chiều'],
  [/\bcliffhanger\s*&\s*end\s*cta\b/gi, 'Màn kết mở & kêu gọi bình luận'],
  [/\bhook:\s*/gi, 'Mở màn: '],
  [/\bWhat's Inside\b/gi, 'Bí mật bên trong'],
  [/\bBreaks Through\b/gi, 'đột phá qua'],
  [/\bBreaks Into\b/gi, 'đột nhập vào'],
  [/\bSecurity Levels?\b/gi, 'tầng bảo mật'],
  [/\bCenter of the Earth\b/gi, 'tâm Trái Đất'],
  [/\bTheme Park Rides?\b/gi, 'trò chơi công viên giải trí'],
  [/\bSize Comparison\b/gi, 'So sánh kích thước'],
  [/\bSpeed Comparison\b/gi, 'So sánh tốc độ'],
  [/\bDepth Comparison\b/gi, 'So sánh độ sâu'],
  [/\bWeight Comparison\b/gi, 'So sánh trọng lượng'],
  [/\b10 Lives\b/gi, '10 Mạng'],
  [/\b100 Levels of\b/gi, '100 ải'],
  [/\bEvery Level is HARDER\b/gi, 'Mỗi ải khó hơn'],
  [/\bEvery Bite He Gets BIGGER\b/gi, 'Mỗi miếng lại to hơn'],
  [/\bEvery Cut Makes MORE\b/gi, 'Mỗi nhát cắt lại nhân đôi'],
  [/\bEvery Shell Hides Another\b/gi, 'Mỗi lớp vỏ lại ẩn một Pip mới'],
  [/\bEvery Pump is STRONGER\b/gi, 'Mỗi lần bơm lại mạnh hơn'],
  [/\bEvery Round is BIGGER\b/gi, 'Mỗi vòng lại hoành tráng hơn'],
  [/\bEvery Claw is BIGGER\b/gi, 'Mỗi cần gắp lại to hơn'],
  [/\bEvery Wish is BIGGER\b/gi, 'Mỗi điều ước lại lớn hơn'],
  [/\bNO PIPS ALLOWED\b/gi, 'CẤM PIP VÀO'],
  [/\bNO VEXES ALLOWED\b/gi, 'CẤM VEX VÀO'],
  [/\bVEX ONLY\b/gi, 'CHỈ DÀNH CHO VEX'],
  [/\bFLOOR into LAVA\b/gi, 'SÀN NHÀ THÀNH DUNG NHAM'],
  [/\bMOVED OUT\b/gi, 'DỌN RA RIÊNG'],
  [/\bLOCKED OUT\b/gi, 'BỊ KHÓA NGOÀI CỬA'],
  [/\bTOO SMALL\b/gi, 'QUÁ NHỎ BÉ'],
  [/\bINVINCIBLE\b/gi, 'BẤT KHẢ XÂM PHẠM'],
  [/\bHAUNTED HOUSE\b/gi, 'NGÔI NHÀ MA ÁM'],
  [/\bPART 1\b/gi, 'PHẦN 1'],
  [/\bPART 2\b/gi, 'PHẦN 2'],
  [/\bPART 3\s*\(FINAL\)/gi, 'PHẦN 3 (TẬP CUỐI)'],
  [/\bPART 3\b/gi, 'PHẦN 3'],
  [/\bCan Vex\b/gi, 'Vex có thể'],
  [/\bHow DEEP Can\b/gi, 'Lặn sâu cỡ nào cùng'],
  [/\bHow FAST Can\b/gi, 'Chạy nhanh cỡ nào cùng'],
  [/\bHow HEAVY Can\b/gi, 'Nâng nặng cỡ nào cùng'],
  [/\bEats EVERY\b/gi, 'ăn sạch mọi'],
  [/\bEats BEYOND\b/gi, 'nuốt trọn vượt ngoài'],
  [/\bEats the ENTIRE\b/gi, 'ăn cả'],
  [/\bRides EVERY\b/gi, 'chơi hết mọi'],
  [/\bDropped Pip in EVERY Country\b/gi, 'thả Pip khắp 12 quốc gia'],
  [/\bSurvive\b/gi, 'sống sót qua'],
  [/\bSteals?\b/gi, 'đánh cắp'],
  [/\bBuried\b/gi, 'chôn sống'],
  [/\bBury\b/gi, 'chôn'],
  [/\bCrack\b/gi, 'đập vỡ'],
  [/\bCut\b/gi, 'cắt đôi'],
  [/\bCook\b/gi, 'nấu chín'],
  [/\bMow\b/gi, 'cắt cỏ'],
  [/\bPop\b/gi, 'làm nổ'],
  [/\bSquash\b/gi, 'đè bẹp'],
  [/\bBlow Up\b/gi, 'cho nổ tung'],
  [/\bFeed\b/gi, 'cho ăn'],
  [/\bGrab\b/gi, 'gắp'],
  [/\bDrink\b/gi, 'hút'],
  [/\bVault Door\b/gi, 'cửa két sắt'],
  [/\bVault\b/gi, 'két sắt'],
  [/\bLasers?\b/gi, 'tia laser'],
  [/\bFace Scanner\b/gi, 'máy quét khuôn mặt'],
  [/\bConveyor Belt\b/gi, 'băng chuyền siêu tốc'],
  [/\bWrecking Balls?\b/gi, 'quả cầu phá hủy'],
  [/\bMotion Detector\b/gi, 'cảm biến chuyển động'],
  [/\bBoxing Gloves?\b/gi, 'găng tay đấm bốc'],
  [/\bGravity\b/gi, 'trọng lực'],
  [/\bFire Jets?\b/gi, 'vòi phun lửa'],
  [/\bJackhammer\b/gi, 'máy khoan địa chấn'],
  [/\bT-REX Skeleton\b/gi, 'bộ xương khủng long T-Rex'],
  [/\bT-REX\b/gi, 'khủng long T-Rex'],
  [/\bDiamonds?\b/gi, 'kim cương'],
  [/\bMagma\b/gi, 'dung nham'],
  [/\bPopcorn\b/gi, 'bỏng ngô'],
  [/\bLava\b/gi, 'dung nham'],
  [/\bOcean\b/gi, 'đại dương'],
  [/\bSubmarine\b/gi, 'tàu ngầm'],
  [/\bUniverse\b/gi, 'vũ trụ'],
  [/\bGalaxy\b/gi, 'thiên hà'],
  [/\bBlack Hole\b/gi, 'hố đen'],
  [/\bBig Bang\b/gi, 'vụ nổ Big Bang'],
  [/\bPlanck Length\b/gi, 'độ dài Planck'],
  [/\bAbsolute Infinity\b/gi, 'Vô cực Tuyệt đối'],
  [/\bWorld\b/gi, 'Thế giới'],
  [/\bLevel\b/gi, 'Tầng'],
  [/\bRoom\b/gi, 'Phòng'],
  [/\bStage\b/gi, 'Màn'],
  [/\bRounds?\b/gi, 'Vòng'],
  [/\bRun\b/gi, 'Lượt chạy'],
  [/\bArmor\b/gi, 'giáp'],
  [/\bWeapons?\b/gi, 'vũ khí'],
  [/\bTraps?\b/gi, 'bẫy'],
  [/\bBosses?\b/gi, 'trùm'],
  [/\bMobs?\b/gi, 'quái vật'],
  [/\bFishing Rod\b/gi, 'cần câu'],
  [/\bCushion\b/gi, 'chiếc đệm'],
  [/\bStool\b/gi, 'ghế đẩu'],
  [/\bTable\b/gi, 'chiếc bàn'],
  [/\bAnvil\b/gi, 'cái đe sắt'],
  [/\bShelf\b/gi, 'kệ tường'],
  [/\bBomb\b/gi, 'quả bom'],
  [/\bCannon\b/gi, 'khẩu đại bác'],
  [/\bChandelier\b/gi, 'đèn chùm'],
  [/\bDoghouse\b/gi, 'chuồng chó'],
  [/\bBus Stop\b/gi, 'trạm xe buýt'],
  [/\bTiny Little House\b/gi, 'ngôi nhà nhỏ ấm áp'],
  [/\bGolden Key\b/gi, 'chìa khóa vàng'],
  [/\bGiant Beanstalk\b/gi, 'cây đậu thần khổng lồ'],
  [/\bApple Tree\b/gi, 'cây táo'],
  [/\bFlower\b/gi, 'bông hoa'],
  [/\bConcrete\b/gi, 'bê tông'],
  [/\bDirt\b/gi, 'lớp đất'],
  [/\bCactus\b/gi, 'chậu xương rồng'],
  [/\bSparrow\b/gi, 'chim sẻ'],
  [/\bCrow\b/gi, 'quạ đen'],
  [/\bOstrich\b/gi, 'đà điểu'],
  [/\bGiant Eagle\b/gi, 'đại bàng khổng lồ'],
  [/\bBirds?\b/gi, 'đàn chim'],
  [/\bRobot Bouncer\b/gi, 'Robot Brik gác cổng'],
  [/\bDisguises?\b/gi, 'màn cải trang'],
  [/\bCastle\b/gi, 'lâu đài'],
  [/\bParty\b/gi, 'bữa tiệc'],
  [/\bRocket\b/gi, 'tên lửa'],
  [/\bBirthday\b/gi, 'sinh nhật'],
  [/\bJail\b/gi, 'nhà tù'],
  [/\bNightmare\b/gi, 'cơn ác mộng'],
  [/\bMagnifying Glass\b/gi, 'kính lúp phóng đại'],
  [/\bStaring Contest\b/gi, 'thi nhìn không chớp mắt'],
  [/\bRock Paper Scissors\b/gi, 'oẳn tù tì'],
  [/\bFinal Door\b/gi, 'cánh cửa cuối cùng'],
  [/\bFinale\b/gi, 'Màn kết'],
  [/\bMemories\b/gi, 'Ký ức'],
  [/\bSecrets?\b/gi, 'Bí mật'],
  [/\bHead\b/gi, 'tâm trí'],
  [/\bHouse\b/gi, 'ngôi nhà'],
  [/\bCave\b/gi, 'hang động'],
  [/\bForest\b/gi, 'khu rừng'],
  [/\bFrozen Peaks\b/gi, 'đỉnh băng tuyết'],
  [/\bFactory\b/gi, 'nhà máy'],
  [/\bDesert\b/gi, 'sa mạc'],
  [/\bCity\b/gi, 'thành phố'],
  [/\bSpace\b/gi, 'ngoài vũ trụ'],
  [/\bMoon\b/gi, 'Mặt Trăng'],
  [/\bSun\b/gi, 'Mặt Trời'],
  [/\bSprout\b/gi, 'mầm lá'],
  [/\bKnight\b/gi, 'hiệp sĩ'],
  [/\bCatapult\b/gi, 'máy bắn đá'],
  [/\bChainsaw\b/gi, 'cưa máy'],
  [/\bSword\b/gi, 'thanh kiếm'],
  [/\bKnife\b/gi, 'con dao'],
  [/\b(?:a|the)\s+saw\b(?!\s+through)/gi, 'cái cưa'],
  [/\bFeather\b/gi, 'cọng lông vũ'],
  [/\bMosquito\b/gi, 'con muỗi tí hon'],
  [/\bSewing Needle\b/gi, 'cây kim khâu'],
  [/\bCountries\b/gi, 'quốc gia'],
  [/\bCountry\b/gi, 'quốc gia'],
  [/\bFood\b/gi, 'món ăn'],
  [/\bRecipes?\b/gi, 'công thức'],
  [/\bSea Creatures?\b/gi, 'sinh vật biển'],
  [/\bSimulations?\b/gi, 'mô phỏng vật lý'],
  [/\bPhysics\b/gi, 'vật lý'],
  [/\bEvolution\b/gi, 'tiến hóa'],
  [/\bTiers?\b/gi, 'bậc'],
  [/\bRainbow Balls?\b/gi, 'bóng cầu vồng'],
  [/\bWent Inside\b/gi, 'chui vào bên trong'],
  [/\bTakes Control\b/gi, 'chiếm quyền điều khiển'],
  [/\bwhich\s+disguise\s+was\s+your\s+favorite\b/gi, 'Bạn thích màn cải trang nào nhất'],
  [/\bwould\s+you\s+survive\b/gi, 'Bạn có vượt qua nổi'],
  [/\btell\s+(?:me|us)\s+in\s+the\s+comments\b/gi, 'Bình luận bên dưới nhé'],
  [/\bcomment\s+below\b/gi, 'Bình luận bên dưới nhé'],
];

export function translatePhraseToVietnamese(enText: string, prefixVi?: string): string {
  let out = sanitizeCompetitorText(enText);
  out = out.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, '').replace(/\s+/g, ' ').trim();
  for (const [pattern, vi] of EN_VI_GLOSSARY) {
    out = out.replace(pattern, vi);
  }
  out = truncateAtWord(out.replace(/\s+/g, ' ').trim(), 86);
  if (prefixVi && out) {
    return `${prefixVi}: ${out}`;
  }
  return out || prefixVi || 'Cảnh hành động BallVerse';
}

function buildActionDescriptionPair(
  rawSegment: string,
  stageAction: BeatStageAction,
  scenery: SceneryTheme,
  propId: PropId,
): { en: string; vi: string } {
  const clean = truncateAtWord(
    sanitizeCompetitorText(rawSegment)
      .replace(/^[\p{Emoji}\u2600-\u27BF•\-–—*\uFE0F\u200D\s]+/u, '')
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, '')
      .trim(),
    68,
  );

  const stageActionVerbEn: Record<BeatStageAction, string> = {
    enter_left: 'Pip enters left while Vex schemes ahead',
    walk_to_prop: 'Pip moves directly toward the active prop',
    operate_prop: 'Vex triggers a contraption across the stage',
    transform_env: 'Environment mutates dramatically mid-beat',
    dodge_obstacle: 'Pip leaps cleanly past the active hazard',
    disguise_scan: 'Pip tests a disguise past Robot Brik scanner',
    split_multiply: 'Impact multiplies Pip across the arena',
    chase_across: 'High-speed directional chase sweeps across frame',
    elevator_transit: 'Brass elevator opens onto the next chamber',
    reaction_cutaway: 'VEX CAM catches Vex sweating in panic',
    karma_backfire: 'Vex’s own trap rebounds straight back',
    twist_reveal: 'Final comedic twist flips the entire outcome',
  };

  const stageActionVerbVi: Record<BeatStageAction, string> = {
    enter_left: 'Pip bước vào từ bên trái còn Vex âm thầm bày mưu',
    walk_to_prop: 'Pip tiến thẳng tới đạo cụ trung tâm',
    operate_prop: 'Vex kích hoạt cỗ máy bẫy giữa sân khấu',
    transform_env: 'Bối cảnh biến đổi ngoạn mục ngay trong cảnh',
    dodge_obstacle: 'Pip bật nhảy né gọn chướng ngại vật',
    disguise_scan: 'Pip thử màn cải trang trước máy quét Robot Brik',
    split_multiply: 'Cú va chạm làm Pip nhân bản áp đảo sân khấu',
    chase_across: 'Màn rượt đuổi tốc độ cao quét ngang khung hình',
    elevator_transit: 'Thang máy đồng mở cửa sang căn phòng mới',
    reaction_cutaway: 'VEX CAM bắt cận cảnh Vex toát mồ hôi hoảng loạn',
    karma_backfire: 'Bẫy của Vex phản tác dụng dội ngược vào chính Vex',
    twist_reveal: 'Cú twist hài hước cuối tập lật ngược thế cờ',
  };

  const detailEn = clean
    ? `${clean} — ${stageActionVerbEn[stageAction]} (${propId}, ${scenery}).`
    : `${stageActionVerbEn[stageAction]} (${propId}, ${scenery}).`;
  const translatedCore = clean ? translatePhraseToVietnamese(clean) : '';
  const detailVi = translatedCore
    ? `${truncateAtWord(translatedCore, 64)} — ${stageActionVerbVi[stageAction]}.`
    : `${stageActionVerbVi[stageAction]}.`;

  return {
    en: sanitizeCompetitorText(detailEn),
    vi: sanitizeCompetitorText(detailVi),
  };
}

function extractDescriptionSegments(description: string): {
  setupLine: string;
  bulletLines: string[];
  twistLine: string;
  ctaLine: string;
} {
  const sanitized = sanitizeCompetitorText(description);
  const rawLines = sanitized
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#') && !/^\d{1,2}:\d{2}\b/.test(l) && !/^REAL facts/i.test(l));

  let ctaLine = '';
  for (let i = rawLines.length - 1; i >= 0; i -= 1) {
    const line = rawLines[i]!;
    if (
      line.includes('👇') ||
      /\b(tell\s+(?:me|us)|comment|which\s+|would\s+you|how\s+many|guess\s+who|subscribe)\b/i.test(line)
    ) {
      ctaLine = line;
      break;
    }
  }

  const bulletLines: string[] = [];
  const proseLines: string[] = [];
  for (const line of rawLines) {
    if (line === ctaLine) continue;
    // Emoji-bulleted or arrow-chain or bullet-prefixed line
    if (/^(?:[\p{Emoji}\u2600-\u27BF•\-–—*]|\d+[.)])\s*\S/u.test(line) || line.includes('→') || line.includes('->')) {
      bulletLines.push(line);
    } else {
      proseLines.push(line);
    }
  }

  // Also detect short escalating sentence chains like "A sword. A chainsaw. A LASER." or comma-lists of tools
  if (bulletLines.length < 3) {
    for (const line of proseLines) {
      const sentenceParts = line
        .split(/(?<=[.!])\s+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 6 && s.length <= 75);
      if (sentenceParts.length >= 3) {
        for (const sp of sentenceParts) {
          if (bulletLines.length < 7) bulletLines.push(sp);
        }
      }
    }
  }

  const setupLine = proseLines[0] ?? bulletLines[0] ?? 'Vex launches a mischievous challenge against Pip.';
  let twistLine = '';
  for (let i = proseLines.length - 1; i >= 1; i -= 1) {
    const cand = proseLines[i]!;
    if (/\b(but|until|turns|finally|runs\s+out|one\s+last|guess|backfire|ends?\s+up|new\s+rule|meanwhile|every\s+time)\b/i.test(cand)) {
      twistLine = cand;
      break;
    }
  }
  if (!twistLine && proseLines.length >= 2) {
    twistLine = proseLines[proseLines.length - 1]!;
  }

  return { setupLine, bulletLines, twistLine, ctaLine };
}

function buildHudCue(
  beatIndex: number,
  totalBeats: number,
  phase: StoryBeatSpec['phase'],
  cleanTitle: string,
  archetype: StoryArchetype,
  stageAction: BeatStageAction,
): StoryBeatSpec['hudCue'] | undefined {
  const showVexCam =
    stageAction === 'reaction_cutaway' ||
    archetype === 'L3_SizeComparison' ||
    (phase === 'midpoint_twist' && archetype.startsWith('L'));

  const levelMatch = cleanTitle.match(/\b(?:LEVEL|WORLD|STAGE|ROOM|ROUND|RUN|TIER|SHELL)\s*\d+/i);
  const multMatch = cleanTitle.match(/(?:×|x)\s*\d[\d,]*/i);
  const subBadge = levelMatch
    ? levelMatch[0].toUpperCase()
    : archetype === 'L4_100DoorsBiomes'
      ? `STAGE ${beatIndex + 1}/${totalBeats}`
      : archetype === 'S2_EscalationChallenge' && phase === 'escalation'
        ? `STEP ${beatIndex}`
        : undefined;

  const popupText = multMatch
    ? `${multMatch[0].toUpperCase()}!`
    : stageAction === 'karma_backfire'
      ? 'KARMA!'
      : stageAction === 'split_multiply'
        ? 'x2!'
        : stageAction === 'disguise_scan'
          ? 'SCAN!'
          : undefined;

  if (!subBadge && !popupText && !showVexCam) return undefined;
  return {
    ...(subBadge ? { subBadge } : {}),
    ...(popupText ? { popupText } : {}),
    ...(showVexCam ? { showVexCam: true } : {}),
  };
}

export function parseDescriptionToBeats(input: {
  title: string;
  description: string;
  chapters?: readonly RawChapter[];
  durationSec: number;
  kind: 'long' | 'short';
  archetype?: StoryArchetype;
}): {
  beats: StoryBeatSpec[];
  ctaPromptEn: string;
  ctaPromptVi: string;
  loglineEn: string;
  loglineVi: string;
} {
  const cleanTitle = sanitizeCompetitorText(input.title || 'Pip vs Vex Adventure');
  const classified = input.archetype
    ? { archetype: input.archetype }
    : classifyArchetype(input.title, input.description, input.kind);
  const archetype = classified.archetype;
  const fallbackScenery = inferScenery(`${input.title} ${input.description}`, 'concrete_vault');
  const segments = extractDescriptionSegments(input.description || '');

  const ctaEn =
    segments.ctaLine && segments.ctaLine.length >= 10
      ? sanitizeCompetitorText(segments.ctaLine)
      : input.kind === 'short'
        ? 'Which moment made you laugh hardest? Comment below!'
        : 'What challenge should Vex throw at Pip next? Comment below!';
  const ctaVi = translatePhraseToVietnamese(ctaEn, 'Bình luận ngay');

  const loglineEn = sanitizeCompetitorText(
    segments.setupLine.length >= 14
      ? segments.setupLine
      : `${cleanTitle} — Pip faces Vex's escalating contraptions until karma flips the script.`,
  );
  const loglineVi = translatePhraseToVietnamese(loglineEn);

  const beats: StoryBeatSpec[] = [];

  if (input.kind === 'long') {
    const realChapters = (input.chapters ?? []).filter((c) => c.title.trim().length > 0);
    const targetDuration = enforceZeroRoundMinute(input.durationSec > 0 ? input.durationSec : 487, 156, 887);

    if (realChapters.length >= 6) {
      // Use real crawled chapter timestamps (capping to 22 beats if needed, preserving exact order)
      const capped = realChapters.slice(0, 22);
      const rawTotal = Math.max(
        1,
        capped.reduce((acc, c) => acc + Math.max(5, c.end_time - c.start_time), 0),
      );
      const scale = targetDuration / rawTotal;
      let cursorSec = 0;

      for (let i = 0; i < capped.length; i += 1) {
        const ch = capped[i]!;
        const isFirst = i === 0;
        const isLast = i === capped.length - 1;
        const isPenultimate = i === capped.length - 2;
        const isMid = i === Math.floor(capped.length / 2);

        const rawDur = Math.max(6, ch.end_time - ch.start_time);
        const durSec = isLast
          ? Math.max(8, Math.round(targetDuration - cursorSec))
          : Math.max(6, Math.round(rawDur * scale));

        const phase: StoryBeatSpec['phase'] = isFirst
          ? 'hook'
          : isLast
            ? 'karma_payoff'
            : isPenultimate
              ? 'climax'
              : isMid
                ? 'midpoint_twist'
                : 'escalation';

        const chCleanTitle = sanitizeCompetitorText(ch.title)
          .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, '')
          .trim() || `Chapter ${i + 1}`;
        const matchedBullet = segments.bulletLines[i] ?? segments.bulletLines[i % Math.max(1, segments.bulletLines.length)] ?? '';
        const combinedCue = `${chCleanTitle} ${matchedBullet}`;
        const scenery = inferScenery(combinedCue, fallbackScenery);
        const weather = inferWeather(combinedCue, scenery, phase);
        const propInfo = inferProp(combinedCue, phase);
        const stageAction = inferStageAction(combinedCue, phase, i, archetype);
        const camera = inferCameraFraming(stageAction, phase, archetype, scenery);
        const transitionIn = inferTransition(stageAction, i, phase);
        const { sfxCue, bgmMood } = inferSfxAndMood(stageAction, propInfo.propId, phase);
        const { actors, props } = buildBeatActorsAndProps(stageAction, i, propInfo, combinedCue, phase);
        const actionDesc = buildActionDescriptionPair(matchedBullet || chCleanTitle, stageAction, scenery, propInfo.propId);
        const hudCue = buildHudCue(i, capped.length, phase, chCleanTitle, archetype, stageAction);

        beats.push({
          beatIndex: i,
          startSec: Math.round(cursorSec),
          durationSec: durSec,
          phase,
          titleEn: chCleanTitle,
          titleVi: translatePhraseToVietnamese(chCleanTitle),
          visualActionEn: actionDesc.en,
          visualActionVi: actionDesc.vi,
          scenery,
          weather,
          camera,
          transitionIn,
          stageAction,
          actors,
          props,
          ...(hudCue ? { hudCue } : {}),
          sfxCue,
          bgmMood,
        });
        cursorSec += durSec;
      }
    } else {
      // Video has 0 or <6 chapters (e.g., rpEP62lkXYE or tttXTUAYqL4) -> build 7-10 structured beats from description/chapters
      const seedTexts: string[] = [];
      for (const ch of realChapters) seedTexts.push(ch.title);
      for (const b of segments.bulletLines) {
        if (seedTexts.length < 10) seedTexts.push(b);
      }
      const fallbackArcTitles = [
        `Cold Open: ${cleanTitle}`,
        'Stage 1: First Trap Calibration',
        'Stage 2: Escalating Physics Hazard',
        'Stage 3: Double-Speed Mechanical Test',
        'Midpoint Twist: Vex Cranks the Dial',
        'Stage 5: Chain-Reaction Overload',
        'Climax: Final Gauntlet Showdown',
        'Karma Payoff: Vex Gets Rebounded',
      ];
      while (seedTexts.length < 8) {
        seedTexts.push(fallbackArcTitles[seedTexts.length] ?? `Escalation Beat ${seedTexts.length + 1}`);
      }
      const totalBeats = Math.min(12, Math.max(7, seedTexts.length));
      const baseDur = Math.max(12, Math.floor(targetDuration / totalBeats));
      let cursorSec = 0;

      for (let i = 0; i < totalBeats; i += 1) {
        const isFirst = i === 0;
        const isLast = i === totalBeats - 1;
        const isPenultimate = i === totalBeats - 2;
        const isMid = i === Math.floor(totalBeats / 2);
        const phase: StoryBeatSpec['phase'] = isFirst
          ? 'hook'
          : isLast
            ? 'karma_payoff'
            : isPenultimate
              ? 'climax'
              : isMid
                ? 'midpoint_twist'
                : 'escalation';

        const durSec = isLast ? Math.max(10, targetDuration - cursorSec) : baseDur;
        const rawText = seedTexts[i] ?? `Stage ${i + 1}`;
        const beatTitleEn = sanitizeCompetitorText(rawText)
          .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, '')
          .slice(0, 72)
          .trim() || `Stage ${i + 1}`;
        const scenery = inferScenery(`${beatTitleEn} ${input.title}`, fallbackScenery);
        const weather = inferWeather(beatTitleEn, scenery, phase);
        const propInfo = inferProp(beatTitleEn, phase);
        const stageAction = inferStageAction(beatTitleEn, phase, i, archetype);
        const camera = inferCameraFraming(stageAction, phase, archetype, scenery);
        const transitionIn = inferTransition(stageAction, i, phase);
        const { sfxCue, bgmMood } = inferSfxAndMood(stageAction, propInfo.propId, phase);
        const { actors, props } = buildBeatActorsAndProps(stageAction, i, propInfo, beatTitleEn, phase);
        const actionDesc = buildActionDescriptionPair(rawText, stageAction, scenery, propInfo.propId);
        const hudCue = buildHudCue(i, totalBeats, phase, beatTitleEn, archetype, stageAction);

        beats.push({
          beatIndex: i,
          startSec: Math.round(cursorSec),
          durationSec: durSec,
          phase,
          titleEn: beatTitleEn,
          titleVi: translatePhraseToVietnamese(beatTitleEn),
          visualActionEn: actionDesc.en,
          visualActionVi: actionDesc.vi,
          scenery,
          weather,
          camera,
          transitionIn,
          stageAction,
          actors,
          props,
          ...(hudCue ? { hudCue } : {}),
          sfxCue,
          bgmMood,
        });
        cursorSec += durSec;
      }
    }
  } else {
    // Shorts beat script: 4..7 escalating beats + karma twist
    const targetDuration = Math.max(26, Math.min(83, Math.round(input.durationSec > 0 ? input.durationSec : 43)));
    const rawEscalations = segments.bulletLines.slice(0, 4);
    const desiredMiddleCount = Math.max(2, Math.min(4, rawEscalations.length || 3));

    const beatPlans: Array<{ phase: StoryBeatSpec['phase']; text: string; titleHint: string }> = [
      {
        phase: 'hook',
        text: segments.setupLine,
        titleHint: `Hook: ${truncateAtWord(cleanTitle, 46)}`,
      },
    ];

    for (let m = 0; m < desiredMiddleCount; m += 1) {
      const text =
        rawEscalations[m] ??
        `Escalation Attempt ${m + 1}: Vex upgrades the trap against Pip`;
      const cleanSnippet = truncateAtWord(
        sanitizeCompetitorText(text).replace(/^[\p{Emoji}\u2600-\u27BF•\-–—*\uFE0F\u200D\s]+/u, ''),
        56,
      );
      beatPlans.push({
        phase: m === desiredMiddleCount - 1 ? 'climax' : 'escalation',
        text,
        titleHint: cleanSnippet || `Attempt ${m + 1}`,
      });
    }

    beatPlans.push({
      phase: 'karma_payoff',
      text:
        segments.twistLine ||
        'Vex runs out of tricks and gets hit by an instant karma reversal!',
      titleHint: 'Karma Reversal Twist',
    });

    if (beatPlans.length < 6 && segments.ctaLine) {
      beatPlans.push({
        phase: 'cta',
        text: segments.ctaLine,
        titleHint: 'Cliffhanger & End CTA',
      });
    }

    const hookSec = Math.min(6, Math.max(4, Math.round(targetDuration * 0.12)));
    const endSec = Math.min(9, Math.max(6, Math.round(targetDuration * 0.18)));
    const middleTotal = Math.max(12, targetDuration - hookSec - endSec);
    const middleCount = Math.max(1, beatPlans.length - 2);
    const midPerBeat = Math.max(4, Math.floor(middleTotal / middleCount));

    let cursorSec = 0;
    for (let i = 0; i < beatPlans.length; i += 1) {
      const plan = beatPlans[i]!;
      const isFirst = i === 0;
      const isLast = i === beatPlans.length - 1;
      const durSec = isFirst
        ? hookSec
        : isLast
          ? Math.max(4, targetDuration - cursorSec)
          : midPerBeat;

      const beatTitleEn =
        truncateAtWord(
          sanitizeCompetitorText(plan.titleHint).replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, ''),
          60,
        ) || `Beat ${i + 1}`;
      // Use beat-specific text first so consecutive beats have distinct props & dynamic stageActions
      const beatTextCue = plan.text;
      const fallbackCue = `${plan.text} ${cleanTitle}`;
      const scenery = inferScenery(beatTextCue, fallbackScenery);
      const weather = inferWeather(fallbackCue, scenery, plan.phase);
      const propInfo = inferProp(beatTextCue, plan.phase);
      const stageAction = inferStageAction(beatTextCue, plan.phase, i, archetype);
      const camera = inferCameraFraming(stageAction, plan.phase, archetype, scenery);
      const transitionIn = inferTransition(stageAction, i, plan.phase);
      const { sfxCue, bgmMood } = inferSfxAndMood(stageAction, propInfo.propId, plan.phase);
      const { actors, props } = buildBeatActorsAndProps(stageAction, i, propInfo, fallbackCue, plan.phase);
      const actionDesc = buildActionDescriptionPair(plan.text, stageAction, scenery, propInfo.propId);
      const hudCue = buildHudCue(i, beatPlans.length, plan.phase, beatTitleEn, archetype, stageAction);

      beats.push({
        beatIndex: i,
        startSec: Math.round(cursorSec),
        durationSec: Math.max(3, durSec),
        phase: plan.phase,
        titleEn: beatTitleEn,
        titleVi: translatePhraseToVietnamese(beatTitleEn),
        visualActionEn: actionDesc.en,
        visualActionVi: actionDesc.vi,
        scenery,
        weather,
        camera,
        transitionIn,
        stageAction,
        actors,
        props,
        ...(hudCue ? { hudCue } : {}),
        sfxCue,
        bgmMood,
      });
      cursorSec += Math.max(3, durSec);
    }
  }

  return {
    beats,
    ctaPromptEn: ctaEn,
    ctaPromptVi: ctaVi,
    loglineEn,
    loglineVi,
  };
}

// ============================================================================
// 6. Blueprint, Gag Catalog, Trilogy Linker & Long-Shorts Pair Builder
// ============================================================================

function slugifyId(prefix: string, titleEn: string, existing: Set<string>): string {
  const baseSlug = sanitizeCompetitorText(titleEn)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .split('_')
    .filter((w) => w.length > 0 && !/^(seedpit|seed|seeds|kevin|kevins|nokia)$/.test(w))
    .slice(0, 6)
    .join('_');

  let candidate = `${prefix}_${baseSlug || 'episode'}`;
  let suffix = 2;
  while (existing.has(candidate)) {
    candidate = `${prefix}_${baseSlug || 'episode'}_${suffix}`;
    suffix += 1;
  }
  existing.add(candidate);
  return candidate;
}

function extractBilingualKeywords(titleEn: string, titleVi: string, description: string, sceneries: readonly SceneryTheme[]): string[] {
  const stopWords = new Set([
    'the', 'and', 'for', 'with', 'from', 'into', 'that', 'this', 'what', 'when', 'where', 'your', 'his', 'her',
    'can', 'will', 'all', 'one', 'two', 'out', 'off', 'gets', 'get', 'has', 'have', 'are', 'was', 'were', 'not',
    'you', 'they', 'them', 'how', 'who', 'every', 'make', 'makes', 'more', 'cua', 'cho', 'voi', 'trong', 'khi',
    'nhu', 'mot', 'hai', 'cac', 'nay', 'kia', 'nguoi', 'video', 'shorts', 'short', 'animation', 'funny', 'watch',
  ]);
  const kwSet = new Set<string>();
  const combined = `${sanitizeCompetitorText(titleEn)} ${sanitizeCompetitorText(titleVi)} ${sanitizeCompetitorText(description).slice(0, 300)}`;
  const tokens = combined
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !stopWords.has(t) && !/^(seedpit|seeds?|kevins?|nokia)$/.test(t));

  for (const tok of tokens) {
    kwSet.add(tok);
    if (kwSet.size >= 16) break;
  }
  for (const sc of sceneries) {
    kwSet.add(sc.replace(/_/g, ' '));
  }
  return Array.from(kwSet).slice(0, 18);
}

function buildHudWidgets(archetype: StoryArchetype, template: TemplateId): string[] {
  switch (archetype) {
    case 'S1_Drama3Part':
      return ['clean_silent_cinema', 'end_part_card'];
    case 'S2_EscalationChallenge':
      return ['top_hook_banner', 'step_sub_badge', 'karma_popup'];
    case 'S3_RulePhysicsLoop':
      return ['top_hook_banner', 'multiplier_counter', 'note_combo_meter'];
    case 'S4_DisguiseSocialGag':
      return ['top_hook_banner', 'brik_lcd_scanner', 'flippable_rule_sign'];
    case 'L1_10LivesGauntlet':
      return ['ten_lives_hearts', 'level_progress_bar', 'vertical_metric_ruler'];
    case 'L2_12StagesHeist':
      return ['stage_cutaway_map', 'split_screen_cctv', 'brass_elevator_indicator'];
    case 'L3_SizeComparison':
      return ['log_scale_readout', 'pip_vex_cam', 'size_milestone_rail'];
    case 'L4_100DoorsBiomes':
      return ['hundred_bead_biome_rail', 'new_record_badge', 'ten_lives_hearts'];
    case 'L5_BossRushRoguelite':
      return ['dual_hp_bars', 'forty_boss_best_bar', 'power_upgrade_card'];
    case 'L6_EvolutionArcade':
      return ['twelve_tier_ladder', 'merge_counter_hud', 'glass_arena_frame'];
    case 'L7_StoryOdysseyMovie':
    default:
      return template === 'T9_LongStoryAdventureMovie'
        ? ['cinematic_chapter_banner', 'pip_vex_cam', 'subtitle_ribbon']
        : ['level_progress_bar', 'subtitle_ribbon'];
  }
}

function buildRuleMechanic(archetype: StoryArchetype, cleanTitle: string): string {
  switch (archetype) {
    case 'S1_Drama3Part':
      return 'Wordless 3-part emotional escalation with weather contrast, expressive prop gags, and a cliffhanger sequel tag.';
    case 'S2_EscalationChallenge':
      return `Vex escalates through 4-5 bigger tools/traps (${cleanTitle}), each triggering a visible stage mutation until karma backfires.`;
    case 'S3_RulePhysicsLoop':
      return `Strict visual physics/multiplier rule (${cleanTitle}) where every hit scales size, count, or musical pitch until arena shatter.`;
    case 'S4_DisguiseSocialGag':
      return 'Pip tests escalating disguises past Robot Brik scanner until impersonating Vex triggers a scanner glitch and rule-sign flip.';
    case 'L1_10LivesGauntlet':
      return '10-Lives survival gauntlet across escalating worlds/metrics with strategic heart loss down to a 1/10 clutch boss victory.';
    case 'L2_12StagesHeist':
      return '12-stage architectural heist linked by brass elevator transitions, clever prop solutions, and split-screen Vex panic cutaways.';
    case 'L3_SizeComparison':
      return 'Continuous logarithmic scale escalation from tiny tabletop treats to cosmic dimensions paired with VEX CAM panic reactions.';
    case 'L4_100DoorsBiomes':
      return '100-trap multi-biome escape tracked on a 100-bead rail with NEW RECORD pops, COPY x2 chaos, and a Boss trap reversal.';
    case 'L5_BossRushRoguelite':
      return 'Roguelite weapon/boss gauntlet where each defeat upgrades Pip armor and power until clearing all bosses in an exponential ramp.';
    case 'L6_EvolutionArcade':
      return '12-tier merge and arena survival tournament tracking live merges, tier climbs, and chain-reaction physics collisions.';
    case 'L7_StoryOdysseyMovie':
    default:
      return 'Multi-act cinematic odyssey blending geological/architectural set pieces, escalating comedic traps, and a signature reversal finale.';
  }
}

function discoverExistingContactSheets(framesDir: string): Map<string, string> {
  const map = new Map<string, string>();
  if (!fs.existsSync(framesDir)) return map;
  for (const name of fs.readdirSync(framesDir).sort()) {
    if (!name.endsWith('.png')) continue;
    const harvestMatch = name.match(/^harvest_([A-Za-z0-9_-]{11})_sheet\.png$/);
    if (harvestMatch?.[1]) {
      map.set(harvestMatch[1], `research/frames/${name}`);
      continue;
    }
    const prefixMatch = name.match(/^([A-Za-z0-9_-]{11})_.*\.png$/);
    if (prefixMatch?.[1] && !map.has(prefixMatch[1])) {
      map.set(prefixMatch[1], `research/frames/${name}`);
    }
  }
  return map;
}

function buildGagAndTrapCatalog(allVideos: readonly RawVideoRecord[]): CrawledGagMechanic[] {
  const corpus = allVideos.map((v) => `${v.title} ${v.description}`.toLowerCase());
  const countMatches = (regex: RegExp): number => {
    let count = 0;
    for (const doc of corpus) {
      if (regex.test(doc)) count += 1;
    }
    return Math.max(1, count);
  };

  const specs: Array<Omit<CrawledGagMechanic, 'sourceCount'> & { matchRegex: RegExp }> = [
    // 1. escalation_ladder (5)
    {
      id: 'gag_lava_furniture_ladder',
      category: 'escalation_ladder',
      nameEn: 'Floor-is-Lava Furniture Removal Ladder',
      nameVi: 'Chuỗi phá nội thất trên sàn dung nham',
      steps: ['fishing rod grabs cushion', 'saw slices wooden stool', 'anvil smashes table', 'bomb blasts shelf', 'cannon aims at chandelier'],
      propsUsed: ['wooden_crate', 'knife', 'hammer', 'bomb', 'mini_sun'],
      sceneries: ['volcano_lava', 'sunny_village'],
      applicableTemplates: ['T2_ShortsMultiplier', 'T3_ShortsDrama3Part', 'T7_Long100DoorsEscape'],
      matchRegex: /\b(lava|floor|furniture|cushion|chandelier|magma)\b/,
    },
    {
      id: 'gag_cutting_blade_multiplier',
      category: 'escalation_ladder',
      nameEn: 'Blade-to-Laser Split Multiplier Ladder',
      nameVi: 'Thang nâng cấp dao → cưa → tia laser nhân bản',
      steps: ['tiny knife splits 1->2', 'steel sword splits 2->4', 'chainsaw multiplies swarm', 'orbital laser floods yard', 'town-size blade backfires'],
      propsUsed: ['knife', 'laser_beam', 'bomb'],
      sceneries: ['sunny_village', 'laser_lab', 'concrete_vault'],
      applicableTemplates: ['T2_ShortsMultiplier', 'T1_ShortsPhysicsNote'],
      matchRegex: /\b(cut|knife|sword|chainsaw|laser|multipl|split)\b/,
    },
    {
      id: 'gag_burial_botanical_growth',
      category: 'escalation_ladder',
      nameEn: 'Burial-to-Beanstalk Botanical Escalation',
      nameVi: 'Chuỗi chôn đất → bê tông → cây đậu thần khổng lồ',
      steps: ['bury under dirt -> blooms flower', 'pour concrete -> bursts apple tree', 'bury under house -> giant beanstalk lifts roof'],
      propsUsed: ['house', 'hammer', 'earth_globe'],
      sceneries: ['sunny_village', 'ancient_temple', 'deep_space_glass'],
      applicableTemplates: ['T3_ShortsDrama3Part', 'T9_LongStoryAdventureMovie'],
      matchRegex: /\b(bury|buried|dirt|concrete|flower|apple\s+tree|beanstalk|mow)\b/,
    },
    {
      id: 'gag_workshop_shell_cracker',
      category: 'escalation_ladder',
      nameEn: 'Brick Workshop Shell-Cracking Ladder',
      nameVi: 'Xưởng gạch đập vỏ: búa → máy ép → 1000 tấn → kim khâu',
      steps: ['mallet cracks outer shell', 'hydraulic press reveals inner Pip', 'twin laser tripod peels shell 3', '1000T anvil piles debris', 'tiny sewing needle pops final shell'],
      propsUsed: ['hammer', 'laser_beam', 'bomb', 'trap'],
      sceneries: ['concrete_vault', 'laser_lab', 'furnace_boiler'],
      applicableTemplates: ['T2_ShortsMultiplier', 'T4_Long10LivesGauntlet', 'T10_LongVsBossRush'],
      matchRegex: /\b(crack|shell|anvil|press|hammer|squash|armor|weapons)\b/,
    },
    {
      id: 'gag_bird_swallow_doubling',
      category: 'escalation_ladder',
      nameEn: 'Predator Escalation Doubling Chain',
      nameVi: 'Chuỗi nâng cấp chim săn mồi nhân đôi quân số',
      steps: ['sparrow hatches 2 Pips', 'crow hatches 4 Pips', 'ostrich hatches 8 Pips', 'giant eagle overflows nest onto Vex'],
      propsUsed: ['parachute', 'trap', 'star_donut'],
      sceneries: ['sunny_village', 'ocean_harbor'],
      applicableTemplates: ['T2_ShortsMultiplier', 'T1_ShortsPhysicsNote', 'T8_LongEvolutionTournament'],
      matchRegex: /\b(bird|sparrow|crow|ostrich|eagle|egg|double|2x|x2)\b/,
    },
    {
      id: 'gag_pump_inflation_ladder',
      category: 'escalation_ladder',
      nameEn: 'Pressure Pump & Claw Escalation Ladder',
      nameVi: 'Chuỗi máy bơm áp suất & cần gắp siêu to',
      steps: ['hand pump inflates Pip', 'industrial compressor stretches room', 'rocket thruster turbo-pump', 'oversized claw drops Vex instead'],
      propsUsed: ['trap', 'missile', 'bomb'],
      sceneries: ['concrete_vault', 'gravity_chamber', 'neon_cyber_city'],
      applicableTemplates: ['T1_ShortsPhysicsNote', 'T2_ShortsMultiplier', 'T4_Long10LivesGauntlet'],
      matchRegex: /\b(pop|pump|claw|grab|inflate|balloon|pressure)\b/,
    },
    // 2. disguise_gag (4)
    {
      id: 'gag_brik_lcd_disguise_parade',
      category: 'disguise_gag',
      nameEn: 'Robot Brik Chest-LCD Disguise Parade',
      nameVi: 'Diễu hành 5 màn cải trang trước máy quét LCD Robot Brik',
      steps: ['fake mustache scan rejected', 'tall trenchcoat topples', 'gift-box sneak spotted', 'cardboard robot detected', 'Vex disguise glitches Brik LCD'],
      propsUsed: ['wooden_crate', 'security_camera', 'birthday_cake'],
      sceneries: ['neon_cyber_city', 'night_yard', 'sunny_village'],
      applicableTemplates: ['T3_ShortsDrama3Part', 'T5_Long12StagesHeist'],
      matchRegex: /\b(disguise|bouncer|robot|party|mustache|allowed)\b/,
    },
    {
      id: 'gag_castle_siege_disguises',
      category: 'disguise_gag',
      nameEn: 'Castle Infiltration & Giant Treat Disguise',
      nameVi: 'Đột nhập lâu đài: hiệp sĩ → bánh khổng lồ → ống hút → máy bắn đá',
      steps: ['tin knight disguise booted', 'giant Star-Donut Trojan horse', 'underwater moat snorkel sneak', 'catapult launch multiplies Pips'],
      propsUsed: ['star_donut', 'house', 'missile', 'vault_door'],
      sceneries: ['treasure_vault', 'ocean_harbor', 'sunny_village'],
      applicableTemplates: ['T3_ShortsDrama3Part', 'T5_Long12StagesHeist'],
      matchRegex: /\b(castle|knight|moat|catapult|allowed|rocket)\b/,
    },
    {
      id: 'gag_vex_only_face_scanner',
      category: 'disguise_gag',
      nameEn: 'VEX ONLY Retinal Face Scanner Fake-Out',
      nameVi: 'Đánh lừa máy quét khuôn mặt CHỈ DÀNH CHO VEX',
      steps: ['alarm flashes red for Pip', 'Pip paints Vex horns on crate', 'scanner chimes green and unlocks vault door', 'real Vex gets locked outside'],
      propsUsed: ['security_camera', 'vault_door', 'alarm_light', 'wooden_crate'],
      sceneries: ['laser_lab', 'concrete_vault'],
      applicableTemplates: ['T5_Long12StagesHeist', 'T7_Long100DoorsEscape'],
      matchRegex: /\b(face\s+scanner|kevin\s+only|vex\s+only|vault|security)\b/,
    },
    {
      id: 'gag_height_chart_booster',
      category: 'disguise_gag',
      nameEn: 'Too-Small Height Bar Improvised Boosters',
      nameVi: 'Màn độn chiều cao vượt thanh đo công viên giải trí',
      steps: ['Pip stands under red height bar', 'stacks wooden crates and stilts', 'rides giant spring booster', 'launches past Vex straight into VIP coaster'],
      propsUsed: ['wooden_crate', 'parachute', 'alarm_light'],
      sceneries: ['neon_cyber_city', 'sunny_village'],
      applicableTemplates: ['T3_ShortsDrama3Part', 'T4_Long10LivesGauntlet'],
      matchRegex: /\b(too\s+small|theme\s+park|ride|coaster|height|carousel)\b/,
    },
    // 3. trap_mechanism (5)
    {
      id: 'gag_moving_laser_vault',
      category: 'trap_mechanism',
      nameEn: 'Sweeping Red Laser Grid & Mirror Deflection',
      nameVi: 'Lưới tia laser quét ngang & phản xạ gương',
      steps: ['moving red beams slice corridor', 'Pip crouches and times gap', 'Brik tank absorbs beam', 'deflected beam melts Vex console'],
      propsUsed: ['laser_beam', 'alarm_light', 'vault_door'],
      sceneries: ['laser_lab', 'concrete_vault'],
      applicableTemplates: ['T5_Long12StagesHeist', 'T7_Long100DoorsEscape'],
      matchRegex: /\b(laser|security|vault|room|traps)\b/,
    },
    {
      id: 'gag_gravity_flip_chamber',
      category: 'trap_mechanism',
      nameEn: 'Inverting Gravity & Giant Fan Tunnel',
      nameVi: 'Phòng đảo ngược trọng lực & quạt gió khổng lồ',
      steps: ['ceiling arrows flip gravity', 'crates float mid-air as stepping stones', 'giant turbine gusts Pip toward exit', 'gravity slams Vex into ceiling'],
      propsUsed: ['wooden_crate', 'parachute', 'alarm_light'],
      sceneries: ['gravity_chamber', 'deep_space_glass'],
      applicableTemplates: ['T5_Long12StagesHeist', 'T7_Long100DoorsEscape', 'T1_ShortsPhysicsNote'],
      matchRegex: /\b(gravity|fan|float|bounce|space|speed)\b/,
    },
    {
      id: 'gag_conveyor_motion_gloves',
      category: 'trap_mechanism',
      nameEn: 'Full-Speed Conveyor & Motion-Sensor Boxing Gloves',
      nameVi: 'Băng chuyền siêu tốc & găng đấm cảm biến chuyển động',
      steps: ['conveyor belt accelerates backward', 'motion reticle locks onto movement', 'Pip freezes statue-still under crate', 'gloves punch Vex inspecting belt'],
      propsUsed: ['trap', 'wooden_crate', 'security_camera'],
      sceneries: ['concrete_vault', 'furnace_boiler'],
      applicableTemplates: ['T5_Long12StagesHeist', 'T7_Long100DoorsEscape'],
      matchRegex: /\b(conveyor|motion|gloves|wrecking|slime|crusher|piston)\b/,
    },
    {
      id: 'gag_copy_x2_magnet_crane',
      category: 'trap_mechanism',
      nameEn: 'Yellow COPY x2 Photocopier & U-Magnet Crane',
      nameVi: 'Máy photocopy COPY x2 & cần cẩu nam châm chữ U',
      steps: ['Pip hops onto COPY x2 scanner', 'cloned Pips swarm trap switches', 'Vex deploys giant U-magnet crane', 'magnet pulls Vex’s own anvil onto crane'],
      propsUsed: ['laser_beam', 'hammer', 'trap'],
      sceneries: ['neon_cyber_city', 'desert_pyramids', 'concrete_vault'],
      applicableTemplates: ['T7_Long100DoorsEscape', 'T2_ShortsMultiplier'],
      matchRegex: /\b(copier|copy|ctrl\+v|magnet|crane|100\s+levels|clon)\b/,
    },
    {
      id: 'gag_sub_drill_trench_dive',
      category: 'trap_mechanism',
      nameEn: 'Vex-Eyed Submarine Morphing Into Core Drill',
      nameVi: 'Tàu ngầm mắt Vex hóa mũi khoan xoáy xuyên địa tầng',
      steps: ['clamped sub dives past reef sharks', 'headlights cut pitch-black abyssal trench', 'hull transforms into spinning core drill', 'geyser erupts launching Pip to harbor'],
      propsUsed: ['missile', 'alarm_light', 'earth_globe'],
      sceneries: ['ocean_harbor', 'ancient_temple', 'volcano_lava'],
      applicableTemplates: ['T4_Long10LivesGauntlet', 'T9_LongStoryAdventureMovie'],
      matchRegex: /\b(deep|ocean|sub|drill|jackhammer|trench|center\s+of\s+the\s+earth)\b/,
    },
    // 4. environmental_mutation (4)
    {
      id: 'gag_rainy_eviction_house_collapse',
      category: 'environmental_mutation',
      nameEn: 'Rainy Street Eviction & Bass-Cracked House Collapse',
      nameVi: 'Mưa đêm đuổi khỏi nhà & loa bass làm nứt sập tường nhà Vex',
      steps: ['door slams Pip into rainy sidewalk', 'doghouse and ironic sunny bus stop fail', 'tiny cottage glows warm gold inside', 'Vex cranks speaker until walls crack and tilt flat'],
      propsUsed: ['house', 'padlock', 'wooden_crate'],
      sceneries: ['night_yard', 'sunny_village'],
      applicableTemplates: ['T3_ShortsDrama3Part', 'T9_LongStoryAdventureMovie'],
      matchRegex: /\b(moved\s+out|locked\s+out|rain|doghouse|bus\s+stop|house|part\s+[123])\b/,
    },
    {
      id: 'gag_subterranean_geology_cutaway',
      category: 'environmental_mutation',
      nameEn: 'Stratified Earth Cutaway: Bones -> Diamonds -> Magma Popcorn',
      nameVi: 'Mặt cắt địa tầng: xương khủng long → hang kim cương → bỏng ngô dung nham',
      steps: ['topsoil shaft passes fossils and worms', 'awakened T-Rex skeleton chases Pip', 'glowing diamond cavern ricochets sparks', 'magma ocean pops giant popcorn geyser'],
      propsUsed: ['earth_globe', 'mini_sun', 'hammer'],
      sceneries: ['ancient_temple', 'treasure_vault', 'volcano_lava'],
      applicableTemplates: ['T9_LongStoryAdventureMovie', 'T4_Long10LivesGauntlet'],
      matchRegex: /\b(cave|t-rex|diamond|magma|popcorn|earth|underground|core)\b/,
    },
    {
      id: 'gag_picnic_cosmic_zoom_out',
      category: 'environmental_mutation',
      nameEn: 'Checkered Picnic Table Logarithmic Cosmic Zoom-Out',
      nameVi: 'Khăn picnic kẻ ô zoom-out liên hoàn tới quy mô vũ trụ',
      steps: ['single Star-Donut on checkered cloth', 'zoom out past white fence and farm', 'city skyline and tower scale jump', 'cosmic portal swallows solar system under VEX CAM'],
      propsUsed: ['star_donut', 'earth_globe', 'birthday_cake'],
      sceneries: ['sunny_village', 'neon_cyber_city', 'deep_space_glass'],
      applicableTemplates: ['T6_LongSizeComparison', 'T3_ShortsDrama3Part'],
      matchRegex: /\b(eats|food|size\s+comparison|bigger|universe|infinity|magnifying|picnic)\b/,
    },
    {
      id: 'gag_brass_elevator_mind_rooms',
      category: 'environmental_mutation',
      nameEn: 'In-World Brass Elevator 12-Chamber Mind Odyssey',
      nameVi: 'Thang máy đồng đi qua 12 căn phòng tâm trí đa bối cảnh',
      steps: ['brass elevator doors chime shut', 'indicator bulb shifts to next themed chamber', 'anger boiler and velvet dream theater unfold', 'secret safe unlocks control chair'],
      propsUsed: ['vault_door', 'heart', 'padlock'],
      sceneries: ['concrete_vault', 'furnace_boiler', 'treasure_vault', 'laser_lab'],
      applicableTemplates: ['T5_Long12StagesHeist', 'T9_LongStoryAdventureMovie'],
      matchRegex: /\b(inside.*head|12\s+rooms|vault|haunted\s+house|memories|secret)\b/,
    },
    // 5. karma_twist (5)
    {
      id: 'gag_cosmic_tiny_anticlimax',
      category: 'karma_twist',
      nameEn: 'Cosmic Tanking -> 1 Tiny Poke (99 HP / Sewing Needle)',
      nameVi: 'Chịu nổi Big Bang nhưng tụt 1 HP vì muỗi đốt / kim khâu tí hon',
      steps: ['Pip survives anvil, black hole, and Big Bang at 100 HP', 'tiny mosquito poke or sewing needle lands', 'HP ticks cleanly to 99 HP while Vex collapses K.O.'],
      propsUsed: ['mini_sun', 'star_donut', 'heart'],
      sceneries: ['deep_space_glass', 'concrete_vault'],
      applicableTemplates: ['T4_Long10LivesGauntlet', 'T6_LongSizeComparison', 'T10_LongVsBossRush', 'T2_ShortsMultiplier'],
      matchRegex: /\b(invincible|big\s+bang|63\s+weapons|crack|pop|infinity|every\s+food)\b/,
    },
    {
      id: 'gag_brik_sign_flip_reversal',
      category: 'karma_twist',
      nameEn: 'Brik Scanner Glitch & Flipped NO VEXES ALLOWED Sign',
      nameVi: 'Robot Brik lỗi quét 2 Vex — đá Vex thật & lật biển CẤM VEX',
      steps: ['Pip mirrors Vex silhouette', 'Brik chest LCD flashes dual-Vex error', 'Brik boots real Vex outside', 'wooden gate sign flips to NO VEXES ALLOWED'],
      propsUsed: ['security_camera', 'wooden_crate', 'alarm_light'],
      sceneries: ['neon_cyber_city', 'night_yard', 'treasure_vault'],
      applicableTemplates: ['T3_ShortsDrama3Part', 'T5_Long12StagesHeist', 'T7_Long100DoorsEscape'],
      matchRegex: /\b(no\s+seeds|no\s+pips|allowed|bouncer|party|castle|locked\s+out|jail)\b/,
    },
    {
      id: 'gag_moon_overshoot_potted_cactus',
      category: 'karma_twist',
      nameEn: 'Moon Overshoot & Potted Cactus Karma',
      nameVi: 'Vọt lố lên Mặt Trăng — trượt cây đậu thần & trồng Vex thành xương rồng',
      steps: ['rocket/beanstalk shoots past orbit to Moon', 'Pip slides back home cleanly', 'Vex gets watered into a grumpy potted cactus'],
      propsUsed: ['earth_globe', 'missile', 'house'],
      sceneries: ['deep_space_glass', 'sunny_village', 'desert_pyramids'],
      applicableTemplates: ['T9_LongStoryAdventureMovie', 'T3_ShortsDrama3Part', 'T4_Long10LivesGauntlet'],
      matchRegex: /\b(cactus|moon|beanstalk|bury|earth|384,400|plant)\b/,
    },
    {
      id: 'gag_polaroid_heart_control_chair',
      category: 'karma_twist',
      nameEn: 'Polaroid Heart-Room Whiplash & Control Throne Hijack',
      nameVi: 'Phòng trái tim đầy ảnh Polaroid & màn chiếm ghế điều khiển Vex',
      steps: ['Vex breaches innermost secret room', 'glowing walls show happy Pip-and-Vex Polaroid photos', 'Vex freezes in emotional whiplash before Pip hijacks control chair'],
      propsUsed: ['heart', 'star_donut', 'vault_door'],
      sceneries: ['treasure_vault', 'sunny_village', 'night_yard'],
      applicableTemplates: ['T5_Long12StagesHeist', 'T3_ShortsDrama3Part', 'T9_LongStoryAdventureMovie'],
      matchRegex: /\b(inside|heart|memories|head|birthday|teddy|sister|nightmare)\b/,
    },
    {
      id: 'gag_villain_bonus_level_1kmh',
      category: 'karma_twist',
      nameEn: 'Bonus Finale Level: Dizzy Vex at 1 km/h',
      nameVi: 'Màn Bonus cuối cùng: Vex say xanh mặt trên ngựa nhún 1 km/h',
      steps: ['Pip clears cosmic coasters, light speed, and black holes', 'Bonus Level card introduces Vex himself', 'Vex turns dizzy green at 1 km/h while Pip grins'],
      propsUsed: ['birthday_cake', 'alarm_light', 'star_donut'],
      sceneries: ['sunny_village', 'neon_cyber_city', 'deep_space_glass'],
      applicableTemplates: ['T4_Long10LivesGauntlet', 'T8_LongEvolutionTournament', 'T1_ShortsPhysicsNote'],
      matchRegex: /\b(ride|theme\s+park|fast|heavy|weight|speed|staring|evolution)\b/,
    },
  ];

  return specs.map(({ matchRegex, ...rest }) => ({
    ...rest,
    sourceCount: countMatches(matchRegex),
  }));
}

function extractLinkedShortIdsFromComments(comments: readonly RawComment[]): string[] {
  const linked: string[] = [];
  const seen = new Set<string>();
  const urlRe = /(?:youtube\.com\/shorts\/|youtu\.be\/|youtube\.com\/watch\?v=)([A-Za-z0-9_-]{11})/g;
  for (const cm of comments) {
    let m: RegExpExecArray | null = urlRe.exec(cm.text);
    while (m !== null) {
      if (m[1] && !seen.has(m[1])) {
        seen.add(m[1]);
        linked.push(m[1]);
      }
      m = urlRe.exec(cm.text);
    }
    urlRe.lastIndex = 0;
  }
  return linked;
}

function detectPartNumber(title: string): 1 | 2 | 3 | undefined {
  if (/\bpart\s*1\b/i.test(title)) return 1;
  if (/\bpart\s*2\b/i.test(title)) return 2;
  if (/\bpart\s*3\b/i.test(title)) return 3;
  return undefined;
}

function selectDiverseShortsForBlueprints(rawShorts: readonly RawVideoRecord[], targetCount = 60): RawVideoRecord[] {
  const valid = rawShorts.filter((v) => v.id && v.title && v.duration > 0);
  const byId = new Map(valid.map((v) => [v.id, v]));
  const selected: RawVideoRecord[] = [];
  const picked = new Set<string>();

  const add = (v: RawVideoRecord | undefined) => {
    if (!v || picked.has(v.id)) return;
    picked.add(v.id);
    selected.push(v);
  };

  // 1. All priority hit Shorts first
  for (const id of PRIORITY_SHORT_IDS) {
    add(byId.get(id));
  }

  // 2. All Part 1/2/3 trilogy Shorts so trilogy chains stay intact
  for (const v of valid) {
    if (detectPartNumber(v.title)) {
      add(v);
    }
  }

  // 3. Ensure balanced representation across S1..S4 archetypes, ordered by views desc then id
  const buckets: Record<string, RawVideoRecord[]> = {
    S1_Drama3Part: [],
    S2_EscalationChallenge: [],
    S3_RulePhysicsLoop: [],
    S4_DisguiseSocialGag: [],
  };

  const remaining = valid
    .filter((v) => !picked.has(v.id))
    .sort((a, b) => b.view_count - a.view_count || a.id.localeCompare(b.id));

  for (const v of remaining) {
    const cls = classifyArchetype(v.title, v.description, 'short');
    buckets[cls.archetype]?.push(v);
  }

  // Round-robin fill up to targetCount
  const order = ['S4_DisguiseSocialGag', 'S3_RulePhysicsLoop', 'S1_Drama3Part', 'S2_EscalationChallenge'] as const;
  let progress = true;
  while (selected.length < targetCount && progress) {
    progress = false;
    for (const arch of order) {
      const next = buckets[arch]?.shift();
      if (next) {
        add(next);
        progress = true;
        if (selected.length >= targetCount) break;
      }
    }
  }

  // Sort deterministically by observed views desc, then id asc
  selected.sort((a, b) => b.view_count - a.view_count || a.id.localeCompare(b.id));
  return selected;
}

function buildLongShortsPairs(
  longBlueprints: readonly ResearchStoryBlueprint[],
  shortsBlueprints: readonly ResearchStoryBlueprint[],
): LongShortsPairSpec[] {
  const longByRef = new Map(longBlueprints.map((b) => [b.sourceProvenance.referenceVideoId, b]));
  const shortByRef = new Map(shortsBlueprints.map((b) => [b.sourceProvenance.referenceVideoId, b]));

  const curatedSeeds: ReadonlyArray<{
    id: string;
    longRef: string;
    shortRefs: readonly string[];
    sharedTheme: string;
    sharedThemeVi: string;
    sharedMechanic: string;
    hookBridgeEn: string;
    hookBridgeVi: string;
  }> = [
    {
      id: 'pair_center_of_earth_burial',
      longRef: '6qyl839tXmU',
      shortRefs: ['EMELZHYcehM', 'ddztjSTVxAw', 'Kpfj83SuYiE'],
      sharedTheme: 'Subterranean Burial & Lava Mutation Odyssey',
      sharedThemeVi: 'Đào sâu tâm Trái Đất & cây đậu thần / sàn dung nham',
      sharedMechanic: 'Escalating terrain mutation from garden topsoil to magma core & giant beanstalk karma',
      hookBridgeEn: 'Watch how a single backyard shovel escalation turns into a 6,371 km race to Earth’s core!',
      hookBridgeVi: 'Từ một cú đào đất sân vườn thành cuộc đua 6.371 km xuyên tâm Trái Đất!',
    },
    {
      id: 'pair_vault_12_levels_disguise',
      longRef: 'tUU0EEI77mA',
      shortRefs: ['Z-NOIh3rEaE', 'AU178rc8yRQ', 'G-6kKT4D7LI'],
      sharedTheme: 'High-Security Vault & NO PIPS ALLOWED Infiltration',
      sharedThemeVi: 'Đột nhập két sắt 12 tầng & màn cải trang phá luật cấm Pip',
      sharedMechanic: 'Scanner traps, Robot Brik bouncers, and clever disguise reversals',
      hookBridgeEn: 'If Pip sneaks past Robot Brik at the gate, wait until you see all 12 Vault Security Levels!',
      hookBridgeVi: 'Pip đã vượt qua Robot Brik ở cổng — đón xem trọn bộ 12 tầng két sắt bảo mật!',
    },
    {
      id: 'pair_inside_head_emotional_whiplash',
      longRef: 'G0vwFgb2q48',
      shortRefs: ['cokgP1ymWXI', 'd98YRW89NEU'],
      sharedTheme: 'Inside-Mind 12 Chambers & Polaroid Heart Room',
      sharedThemeVi: 'Khám phá 12 căn phòng tâm trí & bí mật phòng trái tim Polaroid',
      sharedMechanic: 'Interior anatomical/mind rooms, PiP reaction cams, and emotional Polaroid whiplash',
      hookBridgeEn: 'See both sides of the mind-heist: inside Pip’s heart room and inside all 12 rooms of Vex’s head!',
      hookBridgeVi: 'Xem trọn hai chiều đột nhập: từ phòng trái tim của Pip đến 12 căn phòng trong đầu Vex!',
    },
    {
      id: 'pair_armor_63_weapons_workshop',
      longRef: 'bgJa-GaYzVM',
      shortRefs: ['b8jjgYatz0A', 'GnRSt5W9cUc', 'JVqDz1kfKBI'],
      sharedTheme: 'Indestructible Shell & 63-Weapon Escalation Test',
      sharedThemeVi: 'Thử độ bền lớp vỏ giáp & 63 vũ khí leo thang',
      sharedMechanic: 'Workshop-to-Big-Bang weapon ladder ending with tiny anti-climax payoff',
      hookBridgeEn: 'From brick-workshop shell cracking to surviving 63 weapons up to the Big Bang!',
      hookBridgeVi: 'Từ màn đập vỏ trong xưởng gạch đến thử thách chịu 63 vũ khí tới tận Big Bang!',
    },
    {
      id: 'pair_invincible_duel_squash_pop',
      longRef: 'Dbqp33f-v4Q',
      shortRefs: ['0K6RnewYN8Y', 'TJdmIad0zOQ', '2BdQhZSc1NI'],
      sharedTheme: 'Is Pip Invincible? 100 HP Stress Tests',
      sharedThemeVi: 'Thử nghiệm Pip bất khả xâm phạm: đè bẹp, bơm nổ & nấu chín',
      sharedMechanic: 'Rapid-fire slapstick destruction tests where Pip stays unscathed until a tiny twist',
      hookBridgeEn: 'Can Vex squash, pop, or cook Pip? Watch the full 100 HP invincibility showdown!',
      hookBridgeVi: 'Vex thử đè, bơm và nấu Pip — xem tập đầy đủ đại chiến 100 HP bất tử!',
    },
    {
      id: 'pair_100_traps_biomes_lava',
      longRef: 'B4yH488RR6Y',
      shortRefs: ['ddztjSTVxAw', '4tycNhSXWHM'],
      sharedTheme: '100 Escalating Traps Across 10 Biomes',
      sharedThemeVi: '100 ải bẫy 10 vùng đất & bẫy sàn dung nham',
      sharedMechanic: 'Sequential trap gauntlets, claw/magnet contraptions, and boss trap reversals',
      hookBridgeEn: 'Survived the living room lava floor? Now try 100 levels of Vex’s traps across 10 biomes!',
      hookBridgeVi: 'Vượt được sàn dung nham phòng khách? Thử sức ngay 100 ải bẫy qua 10 vùng đất!',
    },
    {
      id: 'pair_eats_every_food_donut_touch',
      longRef: 'oh6C6-n-WXw',
      shortRefs: ['7uLeSidAr9A', 'JOn_HQcz16o', 'l9imL0dqYmM'],
      sharedTheme: 'Star-Donut Feast & Logarithmic Growth Spree',
      sharedThemeVi: 'Đại tiệc Star-Donut & hành trình ăn càng nhiều càng khổng lồ',
      sharedMechanic: 'Food-triggered growth escalation, VEX CAM panic, and picnic-to-cosmos zoom-out',
      hookBridgeEn: 'One Star-Donut turns into an unstoppable appetite that outgrows the entire planet!',
      hookBridgeVi: 'Từ một chiếc Star-Donut biến thành đại tiệc khổng lồ nuốt trọn cả hành tinh!',
    },
    {
      id: 'pair_theme_park_too_small',
      longRef: '1Y8sKuRRFTM',
      shortRefs: ['sn4A-77T35Q'],
      sharedTheme: 'Theme Park Height Gate to Cosmic Roller Coaster',
      sharedThemeVi: 'Bị chê quá nhỏ ở cổng công viên → chinh phục 20 tàu lượn vũ trụ',
      sharedMechanic: 'Height-gate rejection escalating into 20 colossal theme park rides + 1 km/h Vex bonus ride',
      hookBridgeEn: 'Vex said Pip was too small for one ride — so Pip conquered all 20 rides across the galaxy!',
      hookBridgeVi: 'Vex chê Pip quá nhỏ cho một trò chơi — Pip liền chinh phục cả 20 trò xuyên thiên hà!',
    },
    {
      id: 'pair_12_countries_moved_out_trilogy',
      longRef: 'xmyfJE7062c',
      shortRefs: ['KShOvVb6jBE', 'wPJs3hbUKYE', 'KD93twH0Y_c'],
      sharedTheme: 'Evicted & Dropped Around the World — Pip Always Returns',
      sharedThemeVi: 'Bị đuổi ra riêng & thả khắp 12 quốc gia — Pip luôn quay về ngoạn mục',
      sharedMechanic: 'Wordless travel/eviction drama ending with Vex locked out of his own schemes',
      hookBridgeEn: 'Loved the Moved Out 3-part saga? Follow Pip returning home from 12 countries worldwide!',
      hookBridgeVi: 'Thích series 3 phần Dọn Ra Riêng? Xem tiếp Pip vượt 12 quốc gia quay về nhà!',
    },
    {
      id: 'pair_ocean_depth_straw_dive',
      longRef: 'JC5ltudj2eg',
      shortRefs: ['qyZEqMfA59Q', 'EMELZHYcehM'],
      sharedTheme: 'Deep Ocean Abyss & Subterranean Pressure Dive',
      sharedThemeVi: 'Lặn sâu đáy vực đại dương & hành trình khoan xuyên địa tầng',
      sharedMechanic: 'Vertical depth-ruler descent through water and strata with geyser karma finish',
      hookBridgeEn: 'From a giant straw gag straight into a 10,935 m ocean trench and Earth’s molten core!',
      hookBridgeVi: 'Từ màn ống hút hài hước thẳng xuống vực biển 10.935 m và lõi nóng Trái Đất!',
    },
    {
      id: 'pair_roguelite_40_bosses_gods',
      longRef: 'TOPzb5x9BdM',
      shortRefs: ['OzZRUUiCTKA', '7IcPgbzl7OA'],
      sharedTheme: 'Roguelite Power-Up Runs & Boss Rush Showdowns',
      sharedThemeVi: 'Nâng cấp giáp Roguelite & đại chiến 40 trùm siêu cấp',
      sharedMechanic: 'Exponential power scaling, boss defeats, and mirror-match combat payoffs',
      hookBridgeEn: 'Pip one-shots summoned bosses in Shorts — now watch all 10 roguelite upgrade runs!',
      hookBridgeVi: 'Pip hạ gục trùm trong Shorts — đón xem trọn bộ 10 lượt nâng cấp đánh 40 trùm!',
    },
    {
      id: 'pair_evolution_12_tiers_multiply',
      longRef: '4KH3S4yGiZQ',
      shortRefs: ['HewVWLHcRWg', 'glDRGcsLDk4'],
      sharedTheme: '12-Tier Ball Evolution & Exponential Swarm Copy',
      sharedThemeVi: 'Tiến hóa 12 bậc cầu vồng & nhân bản đội quân siêu tốc',
      sharedMechanic: 'Doubling/merging rules (`x2 -> x4 -> x8 -> x1,000,000`) filling the glass arena',
      hookBridgeEn: 'Watch exponential doubling evolve into a full 12-tier rainbow ball merge tournament!',
      hookBridgeVi: 'Từ màn nhân đôi đội quân tiến hóa thành giải đấu hợp nhất 12 bậc cầu vồng!',
    },
    {
      id: 'pair_haunted_house_nightmare_cam',
      longRef: '2DX_EH1bPW8',
      shortRefs: ['WGJjMeds3kI', 'Ev3XQMp5cBs'],
      sharedTheme: 'Spooky Haunted House & Midnight Security Cam Gags',
      sharedThemeVi: 'Ngôi nhà ma ám & camera bí mật lúc nửa đêm',
      sharedMechanic: 'Nighttime suspense lighting, surprise spooky props, and comedic reversal scares',
      hookBridgeEn: 'Vex’s hidden night camera was just the warm-up — enter the full Haunted House adventure!',
      hookBridgeVi: 'Camera quay lén nửa đêm mới chỉ là mở màn — bước vào hành trình Ngôi Nhà Ma Ám!',
    },
    {
      id: 'pair_25_ways_to_pop_pressure',
      longRef: '6b7zUZT8pd4',
      shortRefs: ['TJdmIad0zOQ', 'b8jjgYatz0A'],
      sharedTheme: '25 Escalating Pop & Crack Contraptions',
      sharedThemeVi: '25 cách thử làm nổ & đập vỡ Pip leo thang',
      sharedMechanic: 'Rapid tool escalation from tiny pin to colossal pressure machines',
      hookBridgeEn: 'One pump wasn’t enough — see 25 escalating contraptions try to pop Pip!',
      hookBridgeVi: 'Một lần bơm chưa đủ — xem trọn 25 cỗ máy leo thang tìm cách làm nổ Pip!',
    },
    {
      id: 'pair_10_rounds_duel_games',
      longRef: 'lZ2DLWmcJn8',
      shortRefs: ['sgwZiR4UWj8', '_h2llFmllkk'],
      sharedTheme: '10-Round Head-to-Head Rivalry Challenges',
      sharedThemeVi: '10 vòng thách đấu đối kháng Pip vs Vex',
      sharedMechanic: 'Round-by-round competitive escalation (staring contest, rock-paper-scissors, 10 rounds)',
      hookBridgeEn: 'Loved the escalating Rock-Paper-Scissors Short? Watch the full 10-round championship!',
      hookBridgeVi: 'Khoái màn Oẳn Tù Tì leo thang? Xem trọn giải đấu đối kháng 10 vòng cực căng!',
    },
    {
      id: 'pair_shrink_planck_magnifying',
      longRef: '2yHBUUiAEaA',
      shortRefs: ['agEXecOy-LM'],
      sharedTheme: 'Microscopic Shrink vs Giant Magnifying Glass',
      sharedThemeVi: 'Thu nhỏ dưới độ dài Planck & kính lúp phóng đại khổng lồ',
      sharedMechanic: 'Optical scale inversion from sub-atomic worlds to giant lens rays',
      hookBridgeEn: 'Vex’s magnifying glass made things giant — now he shrinks Pip below the Planck length!',
      hookBridgeVi: 'Kính lúp của Vex phóng to mọi thứ — lần này Vex thu nhỏ Pip xuống dưới độ dài Planck!',
    },
    {
      id: 'pair_crush_multiply_ctrl_v',
      longRef: 'tttXTUAYqL4',
      shortRefs: ['GnRSt5W9cUc', 'glDRGcsLDk4'],
      sharedTheme: 'Every Crush / Cut Multiplies Physics Chaos',
      sharedThemeVi: 'Mỗi cú ép / nhát cắt đều nhân bản hàng loạt',
      sharedMechanic: 'Exponential clone multiplication overwhelming Vex’s arena physics',
      hookBridgeEn: 'CTRL+V ×1,000,000 meets crushing physics walls in a full multi-stage survival test!',
      hookBridgeVi: 'CTRL+V ×1.000.000 kết hợp tường ép vật lý trong thử thách sống sót dài tập!',
    },
  ];

  const pairs: LongShortsPairSpec[] = [];
  for (const seed of curatedSeeds) {
    const longBp = longByRef.get(seed.longRef);
    if (!longBp) continue;
    const matchedShortIds: string[] = [];
    for (const sr of seed.shortRefs) {
      const sbp = shortByRef.get(sr);
      if (sbp) matchedShortIds.push(sbp.id);
    }
    if (matchedShortIds.length === 0) continue;

    const sharedSceneries = Array.from(
      new Set<SceneryTheme>([
        ...longBp.scenerySequence.slice(0, 3),
        ...(shortByRef.get(seed.shortRefs[0]!)?.scenerySequence.slice(0, 2) ?? []),
      ]),
    ).slice(0, 4);

    pairs.push({
      id: seed.id,
      longBlueprintId: longBp.id,
      shortBlueprintIds: matchedShortIds,
      sharedTheme: sanitizeCompetitorText(seed.sharedTheme),
      sharedThemeVi: sanitizeCompetitorText(seed.sharedThemeVi),
      sharedSceneries,
      sharedMechanic: sanitizeCompetitorText(seed.sharedMechanic),
      hookBridgeEn: sanitizeCompetitorText(seed.hookBridgeEn),
      hookBridgeVi: sanitizeCompetitorText(seed.hookBridgeVi),
    });
  }

  return pairs;
}

function median(nums: readonly number[]): number {
  if (nums.length === 0) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : Math.round(((sorted[mid - 1]! + sorted[mid]!) / 2) * 10) / 10;
}

export function buildBlueprintsFromRaw(params: {
  longStore: RawLongFormStore;
  shortsStore: RawShortsStore;
  framesDir?: string;
  auditedAtOverride?: string;
}): BlueprintDataset {
  const { longStore, shortsStore } = params;
  const framesMap = params.framesDir ? discoverExistingContactSheets(params.framesDir) : new Map<string, string>();

  // Derive deterministic timestamp strictly from raw crawl metadata (NEVER new Date())
  const allTimestamps = [
    longStore.crawledAt,
    shortsStore.crawledAt,
    ...longStore.videos.map((v) => v.crawled_at),
    ...shortsStore.videos.map((v) => v.crawled_at),
  ].filter((t): t is string => typeof t === 'string' && t.length > 0);
  allTimestamps.sort();
  const auditedAt = params.auditedAtOverride ?? allTimestamps[allTimestamps.length - 1] ?? '2026-11-23T00:00:00.000Z';

  const usedIds = new Set<string>();

  // 1. Build ALL Long-Form Blueprints (sorted by views desc, id asc)
  const sortedLongs = [...longStore.videos]
    .filter((v) => v.id && v.title && v.duration > 0)
    .sort((a, b) => b.view_count - a.view_count || a.id.localeCompare(b.id));

  const longFormBlueprints: ResearchStoryBlueprint[] = [];
  for (const raw of sortedLongs) {
    const cls = classifyArchetype(raw.title, raw.description, 'long');
    const titleEn = sanitizeCompetitorText(raw.title);
    const titleVi = translatePhraseToVietnamese(titleEn);
    const id = slugifyId('bp_long', titleEn, usedIds);
    // Ambient 1-hour outlier (3642s) gets a studio-usable Zero-Round-Minute duration (547s) while preserving observedDurationSec=3642
    const naturalDurationSec =
      raw.duration > 900
        ? enforceZeroRoundMinute(547, 407, 744)
        : enforceZeroRoundMinute(raw.duration, 156, 887);

    const parsed = parseDescriptionToBeats({
      title: raw.title,
      description: raw.description,
      chapters: raw.chapters,
      durationSec: naturalDurationSec,
      kind: 'long',
      archetype: cls.archetype,
    });

    const scenerySequence = Array.from(new Set(parsed.beats.map((b) => b.scenery)));
    const contactSheetPath = framesMap.get(raw.id);

    const hookBannerEn = sanitizeCompetitorText(titleEn.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, '').split('|')[0]?.trim() || titleEn).slice(0, 68);
    const hookBannerVi = translatePhraseToVietnamese(hookBannerEn).slice(0, 74);

    longFormBlueprints.push({
      id,
      sourceProvenance: {
        referenceVideoId: raw.id,
        format: '16:9',
        observedDurationSec: raw.duration,
        observedViews: raw.view_count,
        observedChapterCount: raw.chapters.length,
        hasContactSheet: Boolean(contactSheetPath),
        ...(contactSheetPath ? { contactSheetPath } : {}),
      },
      archetype: cls.archetype,
      recommendedTemplate: cls.template,
      format: '16:9',
      naturalDurationSec,
      pacingCurve: cls.pacingCurve,
      twistId: cls.twistId,
      titleEn,
      titleVi,
      hookBannerEn,
      hookBannerVi,
      loglineEn: parsed.loglineEn,
      loglineVi: parsed.loglineVi,
      ruleMechanic: buildRuleMechanic(cls.archetype, titleEn),
      keywords: extractBilingualKeywords(titleEn, titleVi, raw.description, scenerySequence),
      scenerySequence,
      hudWidgets: buildHudWidgets(cls.archetype, cls.template),
      beats: parsed.beats,
      ctaPromptEn: parsed.ctaPromptEn,
      ctaPromptVi: parsed.ctaPromptVi,
      companionIds: [],
    });
  }

  // 2. Build Diverse Shorts Blueprints (target 60 across S1..S4 and T1..T3)
  const selectedShorts = selectDiverseShortsForBlueprints(shortsStore.videos, 60);
  const shortsBlueprints: ResearchStoryBlueprint[] = [];
  const shortRefToBpId = new Map<string, string>();
  const shortRefToRaw = new Map<string, RawVideoRecord>();

  for (const raw of selectedShorts) {
    const cls = classifyArchetype(raw.title, raw.description, 'short');
    const titleEn = sanitizeCompetitorText(raw.title);
    const titleVi = translatePhraseToVietnamese(titleEn);
    const id = slugifyId('bp_short', titleEn, usedIds);
    shortRefToBpId.set(raw.id, id);
    shortRefToRaw.set(raw.id, raw);

    const naturalDurationSec = Math.max(26, Math.min(83, Math.round(raw.duration)));
    const parsed = parseDescriptionToBeats({
      title: raw.title,
      description: raw.description,
      durationSec: naturalDurationSec,
      kind: 'short',
      archetype: cls.archetype,
    });

    const scenerySequence = Array.from(new Set(parsed.beats.map((b) => b.scenery)));
    const contactSheetPath = framesMap.get(raw.id);

    // Pixel-verified S1 silent drama Shorts rule: ZERO top hook banner!
    const isSilentDrama = cls.archetype === 'S1_Drama3Part';
    const rawBanner = titleEn.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F]/gu, '').trim().slice(0, 52);
    const hookBannerEn = isSilentDrama ? '' : rawBanner.toUpperCase();
    const hookBannerVi = isSilentDrama ? '' : translatePhraseToVietnamese(rawBanner).toUpperCase().slice(0, 60);

    shortsBlueprints.push({
      id,
      sourceProvenance: {
        referenceVideoId: raw.id,
        format: '9:16',
        observedDurationSec: raw.duration,
        observedViews: raw.view_count,
        observedChapterCount: 0,
        hasContactSheet: Boolean(contactSheetPath),
        ...(contactSheetPath ? { contactSheetPath } : {}),
      },
      archetype: cls.archetype,
      recommendedTemplate: cls.template,
      format: '9:16',
      naturalDurationSec,
      pacingCurve: cls.pacingCurve,
      twistId: cls.twistId,
      titleEn,
      titleVi,
      hookBannerEn,
      hookBannerVi,
      loglineEn: parsed.loglineEn,
      loglineVi: parsed.loglineVi,
      ruleMechanic: buildRuleMechanic(cls.archetype, titleEn),
      keywords: extractBilingualKeywords(titleEn, titleVi, raw.description, scenerySequence),
      scenerySequence,
      hudWidgets: buildHudWidgets(cls.archetype, cls.template),
      beats: parsed.beats,
      ctaPromptEn: parsed.ctaPromptEn,
      ctaPromptVi: parsed.ctaPromptVi,
      companionIds: [],
    });
  }

  // 3. Link 3-part Shorts trilogies from pinned comments + PART 1/2/3 titles
  const refNeighbors = new Map<string, Set<string>>();
  const ensureNeighbor = (a: string, b: string) => {
    if (a === b) return;
    if (!refNeighbors.has(a)) refNeighbors.set(a, new Set());
    if (!refNeighbors.has(b)) refNeighbors.set(b, new Set());
    refNeighbors.get(a)!.add(b);
    refNeighbors.get(b)!.add(a);
  };

  for (const sbp of shortsBlueprints) {
    const raw = shortRefToRaw.get(sbp.sourceProvenance.referenceVideoId);
    if (!raw) continue;
    const commentLinks = extractLinkedShortIdsFromComments(raw.comments);
    for (const targetRef of commentLinks) {
      if (shortRefToBpId.has(targetRef)) {
        ensureNeighbor(raw.id, targetRef);
      }
    }
  }
  // Verified multi-part trilogy clusters observed across crawled pinned comments & PART 1/2/3 titles
  const knownTrilogyRefs: ReadonlyArray<readonly [string, readonly string[]]> = [
    ['series_moved_out_trilogy', ['KShOvVb6jBE', 'wPJs3hbUKYE', 'KD93twH0Y_c']],
    ['series_jail_escape_trilogy', ['0dPEgLU9mSI', 'LOFX-idKv58', 'bg-jJ8x-jWs']],
    ['series_vex_is_gone_trilogy', ['KHUOPZk3igA', 'V6yLE9Bes1c', 'POPMxwz0YcQ']],
    ['series_new_pip_999_trilogy', ['atZi_pxZfRA', 's0lGExoWXjI', 'vgYb3GihInE']],
    ['series_trap_escalation_trilogy', ['6np4k6rZ9UI', 'C5ACJu72xFQ', 'LEhNqPcEbS8']],
    ['series_boss_duel_trilogy', ['ZkxQwnC8R6A', 'OzZRUUiCTKA', '7IcPgbzl7OA']],
  ];
  for (const [, refs] of knownTrilogyRefs) {
    const present = refs.filter((r) => shortRefToBpId.has(r));
    for (let i = 0; i < present.length; i += 1) {
      for (let j = i + 1; j < present.length; j += 1) {
        ensureNeighbor(present[i]!, present[j]!);
      }
    }
  }

  const visitedRefs = new Set<string>();
  let seriesCounter = 1;
  for (const sbp of shortsBlueprints) {
    const refId = sbp.sourceProvenance.referenceVideoId;
    const partNum = detectPartNumber(sbp.titleEn);
    const neighbors = refNeighbors.get(refId);
    if (!partNum && (!neighbors || neighbors.size === 0)) continue;
    if (visitedRefs.has(refId)) continue;

    // BFS connected component
    const clusterRefs: string[] = [];
    const queue = [refId];
    visitedRefs.add(refId);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      clusterRefs.push(cur);
      for (const nxt of refNeighbors.get(cur) ?? []) {
        if (!visitedRefs.has(nxt)) {
          visitedRefs.add(nxt);
          queue.push(nxt);
        }
      }
    }

    clusterRefs.sort((a, b) => {
      const pa = detectPartNumber(shortRefToRaw.get(a)?.title ?? '') ?? 9;
      const pb = detectPartNumber(shortRefToRaw.get(b)?.title ?? '') ?? 9;
      return pa - pb || a.localeCompare(b);
    });

    const linkedBlueprintIds = clusterRefs
      .map((r) => shortRefToBpId.get(r))
      .filter((x): x is string => Boolean(x));

    const matchedNamed = knownTrilogyRefs.find(([, refs]) => refs.some((r) => clusterRefs.includes(r)));
    const seriesId = matchedNamed ? matchedNamed[0] : `series_trilogy_${seriesCounter++}`;

    for (let idx = 0; idx < clusterRefs.length; idx += 1) {
      const cRef = clusterRefs[idx]!;
      const targetBp = shortsBlueprints.find((b) => b.sourceProvenance.referenceVideoId === cRef);
      if (!targetBp) continue;
      const explicitPart = detectPartNumber(targetBp.titleEn);
      const partNumber: 1 | 2 | 3 = explicitPart ?? (idx === 0 ? 1 : idx === 1 ? 2 : 3);
      targetBp.sourceProvenance.seriesPartGroup = {
        seriesId,
        partNumber,
        linkedBlueprintIds,
      };
    }
  }

  // 4. Build Gag & Trap Catalog (tallied across ALL crawled Long + Shorts records)
  const gagCatalog = buildGagAndTrapCatalog([...longStore.videos, ...shortsStore.videos]);

  // 5. Build Long <-> Shorts Pairs and populate reciprocal companionIds
  const longShortsPairs = buildLongShortsPairs(longFormBlueprints, shortsBlueprints);
  const longById = new Map(longFormBlueprints.map((b) => [b.id, b]));
  const shortById = new Map(shortsBlueprints.map((b) => [b.id, b]));

  for (const pair of longShortsPairs) {
    const lbp = longById.get(pair.longBlueprintId);
    if (!lbp) continue;
    for (const sid of pair.shortBlueprintIds) {
      if (!lbp.companionIds.includes(sid)) lbp.companionIds.push(sid);
      const sbp = shortById.get(sid);
      if (sbp && !sbp.companionIds.includes(lbp.id)) {
        sbp.companionIds.push(lbp.id);
      }
    }
  }

  // Also ensure every Long-Form blueprint has at least 1 thematic companion Short by overlapping scenery/twist
  for (const lbp of longFormBlueprints) {
    if (lbp.companionIds.length > 0) continue;
    let bestShort: ResearchStoryBlueprint | undefined;
    let bestScore = -1;
    for (const sbp of shortsBlueprints) {
      let score = 0;
      for (const sc of lbp.scenerySequence) {
        if (sbp.scenerySequence.includes(sc)) score += 3;
      }
      if (lbp.twistId === sbp.twistId) score += 2;
      if (score > bestScore) {
        bestScore = score;
        bestShort = sbp;
      }
    }
    if (bestShort) {
      lbp.companionIds.push(bestShort.id);
      if (!bestShort.companionIds.includes(lbp.id)) {
        bestShort.companionIds.push(lbp.id);
      }
    }
  }

  const totalParsedBeats =
    longFormBlueprints.reduce((acc, b) => acc + b.beats.length, 0) +
    shortsBlueprints.reduce((acc, b) => acc + b.beats.length, 0);

  const provenance: CrawlProvenanceSummary = {
    auditedAt,
    channelLongFormIndexed: Math.max(longStore.flatIndexCount, longStore.videos.length),
    channelLongFormFullMetadata: longStore.videos.filter((v) => v.duration > 0 && v.description.length > 0).length,
    channelShortsIndexed: Math.max(shortsStore.flatIndexCount, shortsStore.flatIndex.length),
    channelShortsDeepMetadata: shortsStore.videos.filter((v) => v.duration > 0 && v.description.length > 0).length,
    longFormBlueprintCount: longFormBlueprints.length,
    shortsBlueprintCount: shortsBlueprints.length,
    gagCatalogCount: gagCatalog.length,
    longShortsPairCount: longShortsPairs.length,
    totalParsedBeats,
    medianLongDurationSec: median(longFormBlueprints.map((b) => b.sourceProvenance.observedDurationSec)),
    medianShortsDurationSec: median(shortsBlueprints.map((b) => b.sourceProvenance.observedDurationSec)),
  };

  return {
    provenance,
    longFormBlueprints,
    shortsBlueprints,
    gagCatalog,
    longShortsPairs,
  };
}

// ============================================================================
// 7. Browser-Safe TypeScript Module Generator (With Hard IP Leak Assertion)
// ============================================================================

function toRuntimeBlueprint(bp: ResearchStoryBlueprint): Omit<ResearchStoryBlueprint, 'sourceProvenance'> & {
  sourceProvenance: RuntimeBlueprintProvenance;
} {
  const { referenceVideoId: _ref, contactSheetPath: _cs, ...cleanProvenance } = bp.sourceProvenance;
  return {
    ...bp,
    sourceProvenance: cleanProvenance,
  };
}

export function generateTypeScriptModule(dataset: BlueprintDataset): string {
  const runtimeLong = dataset.longFormBlueprints.map(toRuntimeBlueprint);
  const runtimeShorts = dataset.shortsBlueprints.map(toRuntimeBlueprint);

  // HARD ZERO-TOLERANCE IP LEAK GATE BEFORE WRITING RUNTIME MODULE
  assertZeroIpLeaks(dataset.provenance, 'CRAWL_PROVENANCE');
  assertZeroIpLeaks(runtimeLong, 'LONG_FORM_STORY_BLUEPRINTS');
  assertZeroIpLeaks(runtimeShorts, 'SHORTS_STORY_BLUEPRINTS');
  assertZeroIpLeaks(dataset.gagCatalog, 'GAG_AND_TRAP_CATALOG');
  assertZeroIpLeaks(dataset.longShortsPairs, 'LONG_SHORTS_PAIRS');

  const lines: string[] = [
    '// AUTO-GENERATED BY src/cli/crawl.ts — DO NOT EDIT MANUALLY.',
    '// Pure browser-safe BallVerse Studio story blueprint library (100% original IP: Pip, Vex, Brik, Nova).',
    '',
    'import type {',
    '  BgmMood,',
    '  ExpressionState,',
    '  PropId,',
    '  SceneTransitionKind,',
    '  SceneryTheme,',
    '  SfxId,',
    '  TemplateId,',
    '  Vec2,',
    '  WeatherType,',
    "} from '../types.js';",
    '',
    "export type CrawlVideoFormat = '16:9' | '9:16';",
    '',
    'export type StoryArchetype =',
    "  | 'S1_Drama3Part'",
    "  | 'S2_EscalationChallenge'",
    "  | 'S3_RulePhysicsLoop'",
    "  | 'S4_DisguiseSocialGag'",
    "  | 'L1_10LivesGauntlet'",
    "  | 'L2_12StagesHeist'",
    "  | 'L3_SizeComparison'",
    "  | 'L4_100DoorsBiomes'",
    "  | 'L5_BossRushRoguelite'",
    "  | 'L6_EvolutionArcade'",
    "  | 'L7_StoryOdysseyMovie';",
    '',
    'export type BeatStageAction =',
    "  | 'enter_left'",
    "  | 'walk_to_prop'",
    "  | 'operate_prop'",
    "  | 'transform_env'",
    "  | 'dodge_obstacle'",
    "  | 'disguise_scan'",
    "  | 'split_multiply'",
    "  | 'chase_across'",
    "  | 'elevator_transit'",
    "  | 'reaction_cutaway'",
    "  | 'karma_backfire'",
    "  | 'twist_reveal';",
    '',
    'export type CameraFraming =',
    "  | 'wide_establishing'",
    "  | 'medium_action'",
    "  | 'closeup_reaction'",
    "  | 'split_screen_cctv'",
    "  | 'pip_villain_cam'",
    "  | 'zoom_out_scale'",
    "  | 'vertical_cutaway';",
    '',
    'export type BlueprintTwistId =',
    "  | 'cosmic_tiny_anticlimax'",
    "  | 'villain_bonus_level'",
    "  | 'brik_disguise_sign_flip'",
    "  | 'polaroid_heart_whiplash'",
    "  | 'moon_overshoot_cactus';",
    '',
    'export interface StoryBeatPropSpec {',
    '  propId: PropId;',
    "  role: 'obstacle' | 'weapon' | 'disguise' | 'furniture' | 'goal' | 'vehicle' | 'debris';",
    '  pos: Vec2;',
    '  stateChange?: string;',
    '}',
    '',
    'export interface StoryBeatSpec {',
    '  beatIndex: number;',
    '  startSec: number;',
    '  durationSec: number;',
    "  phase: 'hook' | 'setup' | 'escalation' | 'midpoint_twist' | 'climax' | 'karma_payoff' | 'cta';",
    '  titleEn: string;',
    '  titleVi: string;',
    '  visualActionEn: string;',
    '  visualActionVi: string;',
    '  scenery: SceneryTheme;',
    '  weather: WeatherType;',
    '  camera: CameraFraming;',
    '  transitionIn: SceneTransitionKind;',
    '  stageAction: BeatStageAction;',
    '  actors: {',
    '    heroStart: Vec2;',
    '    heroEnd: Vec2;',
    '    heroExpression: ExpressionState;',
    '    villainStart: Vec2;',
    '    villainEnd: Vec2;',
    '    villainExpression: ExpressionState;',
    "    brikRole?: 'none' | 'bouncer_scanner' | 'shield_tank' | 'helper' | 'target_prop';",
    '  };',
    '  props: StoryBeatPropSpec[];',
    '  hudCue?: {',
    '    subBadge?: string;',
    '    popupText?: string;',
    '    showVexCam?: boolean;',
    '  };',
    '  sfxCue: SfxId;',
    '  bgmMood: BgmMood;',
    '}',
    '',
    'export interface BlueprintProvenanceMetrics {',
    '  format: CrawlVideoFormat;',
    '  observedDurationSec: number;',
    '  observedViews: number;',
    '  observedChapterCount: number;',
    '  hasContactSheet: boolean;',
    '  seriesPartGroup?: {',
    '    seriesId: string;',
    '    partNumber: 1 | 2 | 3;',
    '    linkedBlueprintIds: string[];',
    '  };',
    '}',
    '',
    'export interface CrawledStoryBlueprint {',
    '  id: string;',
    '  sourceProvenance: BlueprintProvenanceMetrics;',
    '  archetype: StoryArchetype;',
    '  recommendedTemplate: TemplateId;',
    '  format: CrawlVideoFormat;',
    '  naturalDurationSec: number;',
    "  pacingCurve: 'standard' | 'exponential_ramp' | 'emotional_breather';",
    '  twistId: BlueprintTwistId;',
    '  titleEn: string;',
    '  titleVi: string;',
    '  hookBannerEn: string;',
    '  hookBannerVi: string;',
    '  loglineEn: string;',
    '  loglineVi: string;',
    '  ruleMechanic: string;',
    '  keywords: string[];',
    '  scenerySequence: SceneryTheme[];',
    '  hudWidgets: string[];',
    '  beats: StoryBeatSpec[];',
    '  ctaPromptEn: string;',
    '  ctaPromptVi: string;',
    '  companionIds: string[];',
    '}',
    '',
    'export interface CrawledGagMechanic {',
    '  id: string;',
    "  category: 'escalation_ladder' | 'disguise_gag' | 'trap_mechanism' | 'environmental_mutation' | 'karma_twist';",
    '  nameEn: string;',
    '  nameVi: string;',
    '  steps: string[];',
    '  propsUsed: PropId[];',
    '  sceneries: SceneryTheme[];',
    '  applicableTemplates: TemplateId[];',
    '  sourceCount: number;',
    '}',
    '',
    'export interface LongShortsPairSpec {',
    '  id: string;',
    '  longBlueprintId: string;',
    '  shortBlueprintIds: string[];',
    '  sharedTheme: string;',
    '  sharedThemeVi: string;',
    '  sharedSceneries: SceneryTheme[];',
    '  sharedMechanic: string;',
    '  hookBridgeEn: string;',
    '  hookBridgeVi: string;',
    '}',
    '',
    'export interface CrawlProvenanceSummary {',
    '  auditedAt: string;',
    '  channelLongFormIndexed: number;',
    '  channelLongFormFullMetadata: number;',
    '  channelShortsIndexed: number;',
    '  channelShortsDeepMetadata: number;',
    '  longFormBlueprintCount: number;',
    '  shortsBlueprintCount: number;',
    '  gagCatalogCount: number;',
    '  longShortsPairCount: number;',
    '  totalParsedBeats: number;',
    '  medianLongDurationSec: number;',
    '  medianShortsDurationSec: number;',
    '}',
    '',
    `export const CRAWL_PROVENANCE: Readonly<CrawlProvenanceSummary> = ${JSON.stringify(dataset.provenance, null, 2)};`,
    '',
    `export const LONG_FORM_STORY_BLUEPRINTS: readonly CrawledStoryBlueprint[] = ${JSON.stringify(runtimeLong)};`,
    '',
    `export const SHORTS_STORY_BLUEPRINTS: readonly CrawledStoryBlueprint[] = ${JSON.stringify(runtimeShorts)};`,
    '',
    'export const ALL_STORY_BLUEPRINTS: readonly CrawledStoryBlueprint[] = [',
    '  ...LONG_FORM_STORY_BLUEPRINTS,',
    '  ...SHORTS_STORY_BLUEPRINTS,',
    '];',
    '',
    `export const GAG_AND_TRAP_CATALOG: readonly CrawledGagMechanic[] = ${JSON.stringify(dataset.gagCatalog, null, 2)};`,
    '',
    `export const LONG_SHORTS_PAIRS: readonly LongShortsPairSpec[] = ${JSON.stringify(dataset.longShortsPairs, null, 2)};`,
    '',
    'const BLUEPRINT_BY_ID: ReadonlyMap<string, CrawledStoryBlueprint> = new Map(',
    '  ALL_STORY_BLUEPRINTS.map((bp) => [bp.id, bp]),',
    ');',
    '',
    'function normalizeQueryText(raw: string): string {',
    '  return raw',
    "    .normalize('NFD')",
    "    .replace(/[\\u0300-\\u036f]/g, '')",
    "    .replace(/đ/g, 'd')",
    "    .replace(/Đ/g, 'd')",
    '    .toLowerCase()',
    "    .replace(/[^a-z0-9\\s]/g, ' ')",
    "    .replace(/\\s+/g, ' ')",
    '    .trim();',
    '}',
    '',
    'const QUERY_SYNONYMS: Readonly<Record<string, readonly string[]>> = {',
    "  lava: ['dung nham', 'nui lua', 'magma', 'volcano'],",
    "  vault: ['ket sat', 'bao mat', 'security', '12 tang'],",
    "  laser: ['tia laser', 'may quet', 'scanner'],",
    "  earth: ['trai dat', 'tam trai dat', 'long dat', 'hang dong', 'buried', 'bury'],",
    "  ocean: ['dai duong', 'bien', 'tau ngam', 'lan sau', 'deep'],",
    "  space: ['vu tru', 'thien ha', 'ho den', 'mat trang', 'universe', 'infinity'],",
    "  food: ['mon an', 'star donut', 'banh', 'an', 'eat', 'eats'],",
    "  party: ['bua tiec', 'cai trang', 'disguise', 'bouncer', 'allowed'],",
    "  house: ['ngoi nha', 'ma am', 'haunted', 'don ra rieng', 'moved out'],",
    "  armor: ['giap', 'vu khi', 'weapons', 'crack', 'shell', 'invincible'],",
    "  boss: ['trum', 'quai vat', 'mobs', 'roguelite', 'evolution'],",
    "  traps: ['bay', '100 cua', '100 ai', '100 levels'],",
    "  speed: ['toc do', 'chay nhanh', 'fast', 'coaster', 'theme park'],",
    '};',
    '',
    'function expandQueryTokens(prompt: string): string[] {',
    '  const norm = normalizeQueryText(prompt);',
    '  if (!norm) return [];',
    "  const baseTokens = norm.split(' ').filter((t) => t.length >= 2);",
    '  const expanded = new Set<string>(baseTokens);',
    '  for (const [canonical, aliases] of Object.entries(QUERY_SYNONYMS)) {',
    '    if (norm.includes(canonical) || aliases.some((a) => norm.includes(a))) {',
    '      expanded.add(canonical);',
    '      for (const alias of aliases) {',
    "        for (const piece of alias.split(' ')) {",
    '          if (piece.length >= 2) expanded.add(piece);',
    '        }',
    '      }',
    '    }',
    '  }',
    '  return Array.from(expanded);',
    '}',
    '',
    'function scoreBlueprint(bp: CrawledStoryBlueprint, tokens: readonly string[], templateId?: TemplateId): number {',
    '  let score = 0;',
    '  if (templateId && bp.recommendedTemplate === templateId) {',
    '    score += 18;',
    '  }',
    '  if (tokens.length === 0) {',
    '    return score;',
    '  }',
    '  const titleHay = normalizeQueryText(`${bp.titleEn} ${bp.titleVi}`);',
    '  const keywordHay = normalizeQueryText(bp.keywords.join(" "));',
    '  const bodyHay = normalizeQueryText(',
    '    `${bp.loglineEn} ${bp.loglineVi} ${bp.ruleMechanic} ${bp.scenerySequence.join(" ")} ${bp.beats.slice(0, 6).map((b) => `${b.titleEn} ${b.titleVi}`).join(" ")}`,',
    '  );',
    '  for (const tok of tokens) {',
    '    if (titleHay.includes(tok)) score += 8;',
    '    if (keywordHay.includes(tok)) score += 5;',
    '    if (bodyHay.includes(tok)) score += 2;',
    '  }',
    '  return score;',
    '}',
    '',
    'export function getBlueprintById(id: string): CrawledStoryBlueprint | undefined {',
    '  return BLUEPRINT_BY_ID.get(id);',
    '}',
    '',
    'export function findMatchingBlueprints(',
    '  prompt: string,',
    '  format?: CrawlVideoFormat,',
    '  templateId?: TemplateId,',
    '): CrawledStoryBlueprint[] {',
    '  const pool = format',
    '    ? ALL_STORY_BLUEPRINTS.filter((bp) => bp.format === format)',
    '    : [...ALL_STORY_BLUEPRINTS];',
    '  const tokens = expandQueryTokens(prompt);',
    '  const scored = pool.map((bp) => ({',
    '    bp,',
    '    score: scoreBlueprint(bp, tokens, templateId),',
    '  }));',
    '  scored.sort((a, b) => {',
    '    if (b.score !== a.score) return b.score - a.score;',
    '    if (b.bp.sourceProvenance.observedViews !== a.bp.sourceProvenance.observedViews) {',
    '      return b.bp.sourceProvenance.observedViews - a.bp.sourceProvenance.observedViews;',
    '    }',
    '    return a.bp.id.localeCompare(b.bp.id);',
    '  });',
    '  return scored.map((entry) => entry.bp);',
    '}',
    '',
    'export function pickCompanionShortBlueprint(',
    '  longBlueprintId: string,',
    '  prompt?: string,',
    '): CrawledStoryBlueprint | undefined {',
    '  const longBp = BLUEPRINT_BY_ID.get(longBlueprintId);',
    '  const pair = LONG_SHORTS_PAIRS.find((p) => p.longBlueprintId === longBlueprintId);',
    '  const candidateIds = new Set<string>([',
    '    ...(pair?.shortBlueprintIds ?? []),',
    '    ...(longBp?.companionIds ?? []),',
    '  ]);',
    '  const candidates: CrawledStoryBlueprint[] = [];',
    '  for (const cid of candidateIds) {',
    '    const found = BLUEPRINT_BY_ID.get(cid);',
    "    if (found && found.format === '9:16') candidates.push(found);",
    '  }',
    '  if (candidates.length > 0) {',
    '    if (prompt && prompt.trim().length > 0) {',
    '      const tokens = expandQueryTokens(prompt);',
    '      const ranked = candidates',
    '        .map((bp) => ({ bp, score: scoreBlueprint(bp, tokens) }))',
    '        .sort((a, b) => b.score - a.score || b.bp.sourceProvenance.observedViews - a.bp.sourceProvenance.observedViews || a.bp.id.localeCompare(b.bp.id));',
    '      return ranked[0]?.bp;',
    '    }',
    '    return candidates[0];',
    '  }',
    '  if (!longBp) {',
    "    return findMatchingBlueprints(prompt ?? '', '9:16')[0];",
    '  }',
    '  const fallbackQuery = `${prompt ?? ""} ${longBp.titleEn} ${longBp.keywords.slice(0, 6).join(" ")}`;',
    "  return findMatchingBlueprints(fallbackQuery, '9:16')[0];",
    '}',
    '',
  ];

  const output = lines.join('\n');
  // Final verification on generated source string
  for (const pattern of IP_DENYLIST_PATTERNS) {
    const match = output.match(pattern);
    if (match) {
      throw new Error(`Generated TS module leaked forbidden token "${match[0]}" matching ${pattern.toString()}`);
    }
  }
  return output;
}

// ============================================================================
// 8. Full / Incremental / Parse-Only Orchestrator
// ============================================================================

function loadExistingRawStores(outDir: string): {
  longStore: RawLongFormStore | null;
  shortsStore: RawShortsStore | null;
  legacyLongRecords: RawVideoRecord[];
  legacyShortRecords: RawVideoRecord[];
} {
  const longPath = path.join(outDir, 'raw_longform_full.json');
  const shortsPath = path.join(outDir, 'raw_shorts_full.json');
  const legacyLongPath = path.join(outDir, 'full_longform_metadata.json');
  const legacyShortsPath = path.join(outDir, 'full_shorts_metadata.json');

  let longStore: RawLongFormStore | null = null;
  let shortsStore: RawShortsStore | null = null;
  const legacyLongRecords: RawVideoRecord[] = [];
  const legacyShortRecords: RawVideoRecord[] = [];

  if (fs.existsSync(longPath)) {
    try {
      longStore = JSON.parse(fs.readFileSync(longPath, 'utf8')) as RawLongFormStore;
    } catch {
      longStore = null;
    }
  }
  if (fs.existsSync(shortsPath)) {
    try {
      shortsStore = JSON.parse(fs.readFileSync(shortsPath, 'utf8')) as RawShortsStore;
    } catch {
      shortsStore = null;
    }
  }

  if (fs.existsSync(legacyLongPath)) {
    try {
      const arr = JSON.parse(fs.readFileSync(legacyLongPath, 'utf8')) as unknown;
      if (Array.isArray(arr)) {
        for (const item of arr) {
          if (!item || typeof item !== 'object') continue;
          const rec = item as Record<string, unknown>;
          if (typeof rec.duration === 'number' && rec.duration > 0 && typeof rec.description === 'string' && rec.description.length > 0) {
            legacyLongRecords.push(trimRawVideoRecord(rec, 'long', '2026-11-23T04:00:00.000Z', 5));
          }
        }
      }
    } catch {
      // Ignore corrupt legacy cache
    }
  }

  if (fs.existsSync(legacyShortsPath)) {
    try {
      const arr = JSON.parse(fs.readFileSync(legacyShortsPath, 'utf8')) as unknown;
      if (Array.isArray(arr)) {
        for (const item of arr) {
          if (!item || typeof item !== 'object') continue;
          const rec = item as Record<string, unknown>;
          if (typeof rec.duration === 'number' && rec.duration > 0 && typeof rec.description === 'string' && rec.description.length > 0) {
            legacyShortRecords.push(trimRawVideoRecord(rec, 'short', '2026-11-23T04:00:00.000Z', 5));
          }
        }
      }
    } catch {
      // Ignore corrupt legacy cache
    }
  }

  return { longStore, shortsStore, legacyLongRecords, legacyShortRecords };
}

function selectShortsCrawlQueue(
  flatIndex: readonly FlatVideoEntry[],
  rssIds: readonly string[],
  limit: number | 'all',
): FlatVideoEntry[] {
  const byId = new Map(flatIndex.map((e) => [e.id, e]));
  const maxCount = limit === 'all' ? flatIndex.length : Math.min(limit, flatIndex.length);
  const chosen: FlatVideoEntry[] = [];
  const seen = new Set<string>();

  const pushEntry = (e: FlatVideoEntry | undefined) => {
    if (!e || seen.has(e.id) || chosen.length >= maxCount) return;
    seen.add(e.id);
    chosen.push(e);
  };

  // 1. Mandatory priority Shorts
  for (const id of PRIORITY_SHORT_IDS) pushEntry(byId.get(id));

  // 2. Newest Shorts from RSS feed
  for (const id of rssIds) pushEntry(byId.get(id));

  // 3. All Part 1/2/3 trilogy items from flat index
  for (const e of flatIndex) {
    if (detectPartNumber(e.title)) pushEntry(e);
  }

  // 4. Diverse stratified pick across archetypes ordered by view_count desc
  const remaining = flatIndex
    .filter((e) => !seen.has(e.id))
    .sort((a, b) => b.view_count - a.view_count || a.id.localeCompare(b.id));

  const buckets: Record<string, FlatVideoEntry[]> = {
    S4_DisguiseSocialGag: [],
    S3_RulePhysicsLoop: [],
    S1_Drama3Part: [],
    S2_EscalationChallenge: [],
  };
  for (const e of remaining) {
    const cls = classifyArchetype(e.title, '', 'short');
    buckets[cls.archetype]?.push(e);
  }

  const order = ['S4_DisguiseSocialGag', 'S3_RulePhysicsLoop', 'S1_Drama3Part', 'S2_EscalationChallenge'] as const;
  let progress = true;
  while (chosen.length < maxCount && progress) {
    progress = false;
    for (const arch of order) {
      const next = buckets[arch]?.shift();
      if (next) {
        pushEntry(next);
        progress = true;
        if (chosen.length >= maxCount) break;
      }
    }
  }

  // 5. Fill any remaining quota with newest entries from top of flatIndex
  for (const e of flatIndex) {
    if (chosen.length >= maxCount) break;
    pushEntry(e);
  }

  return chosen;
}

export async function runCrawlPipeline(options: CrawlCliOptions): Promise<{
  dataset: BlueprintDataset;
  report?: CrawlReport;
}> {
  fs.mkdirSync(options.outDir, { recursive: true });
  const rawLongPath = path.join(options.outDir, 'raw_longform_full.json');
  const rawShortsPath = path.join(options.outDir, 'raw_shorts_full.json');
  const reportPath = path.join(options.outDir, 'crawl_report.json');
  const blueprintsJsonPath = path.join(options.outDir, 'seedpit_story_blueprints.json');
  const framesDir = path.resolve(options.outDir, '../frames');

  if (options.mode === 'parse-only') {
    if (!fs.existsSync(rawLongPath) || !fs.existsSync(rawShortsPath)) {
      throw new Error(
        `parse-only mode requires existing ${rawLongPath} and ${rawShortsPath}. Run --mode incremental or --mode full first.`,
      );
    }
    const longStore = JSON.parse(fs.readFileSync(rawLongPath, 'utf8')) as RawLongFormStore;
    const shortsStore = JSON.parse(fs.readFileSync(rawShortsPath, 'utf8')) as RawShortsStore;

    let reportAuditedAt: string | undefined;
    if (fs.existsSync(reportPath)) {
      try {
        const rep = JSON.parse(fs.readFileSync(reportPath, 'utf8')) as Partial<CrawlReport>;
        if (typeof rep.crawledAt === 'string' && rep.crawledAt) {
          reportAuditedAt = rep.crawledAt;
        }
      } catch {
        // Ignore
      }
    }

    const dataset = buildBlueprintsFromRaw({
      longStore,
      shortsStore,
      framesDir,
      auditedAtOverride: reportAuditedAt,
    });

    const tsContent = generateTypeScriptModule(dataset);
    writeBlueprintJsonCompactIfNeeded(blueprintsJsonPath, dataset);
    fs.mkdirSync(path.dirname(options.tsOut), { recursive: true });
    fs.writeFileSync(options.tsOut, tsContent, 'utf8');

    console.log(
      `[crawl:parse-only] Generated ${dataset.longFormBlueprints.length} Long-Form + ${dataset.shortsBlueprints.length} Shorts blueprints, ${dataset.gagCatalog.length} gags, ${dataset.longShortsPairs.length} pairs.`,
    );
    return { dataset };
  }

  // LIVE CRAWL (incremental | full)
  const crawlStartedAt = new Date().toISOString();
  const transientErrors: CrawlErrorRecord[] = [];
  console.log(`[crawl:${options.mode}] Checking RSS feed ${CHANNEL_RSS_URL}...`);
  const rssCheck = await fetchRssFeed();
  console.log(
    `[crawl:${options.mode}] RSS status=${rssCheck.statusCode} ok=${rssCheck.ok} entries=${rssCheck.entryCount}`,
  );

  console.log(`[crawl:${options.mode}] Fetching flat playlists for @seedpit/videos & @seedpit/shorts...`);
  const [longFlat, shortsFlat] = await Promise.all([
    fetchFlatPlaylist(CHANNEL_VIDEOS_URL, 'long'),
    fetchFlatPlaylist(CHANNEL_SHORTS_URL, 'short'),
  ]);
  console.log(
    `[crawl:${options.mode}] Flat index: ${longFlat.length} Long-Form videos, ${shortsFlat.length} Shorts.`,
  );

  const existing = options.mode === 'incremental'
    ? loadExistingRawStores(options.outDir)
    : { longStore: null, shortsStore: null, legacyLongRecords: [], legacyShortRecords: [] };

  // Seed Long-Form cache map
  const longMap = new Map<string, RawVideoRecord>();
  if (options.mode === 'incremental') {
    for (const r of existing.legacyLongRecords) longMap.set(r.id, r);
    for (const r of existing.longStore?.videos ?? []) {
      if (r.duration > 0 && r.description.length > 0) longMap.set(r.id, r);
    }
  }

  // Decide which Long-Form IDs to fetch live
  const longTargetList =
    options.longLimit === 'all' ? longFlat : longFlat.slice(0, options.longLimit);
  const topLongCommentIds = new Set(
    [...longFlat]
      .sort((a, b) => b.view_count - a.view_count)
      .slice(0, 12)
      .map((e) => e.id)
      .concat(PRIORITY_LONG_IDS.slice(0, 5)),
  );

  const longFetchQueue = longTargetList.filter((entry) => {
    if (options.mode === 'full') return true;
    const cached = longMap.get(entry.id);
    if (!cached || cached.duration <= 0 || cached.description.length === 0) return true;
    // Upgrade top Long-Form videos that lack comments yet
    if (options.comments > 0 && topLongCommentIds.has(entry.id) && cached.comments.length === 0) return true;
    return false;
  });

  console.log(
    `[crawl:${options.mode}] Long-Form queue: ${longFetchQueue.length} live fetch(es) (${longMap.size} cached).`,
  );

  let longCompletedSinceCheckpoint = 0;
  const saveLongCheckpoint = () => {
    const videos = Array.from(longMap.values()).sort(
      (a, b) => b.view_count - a.view_count || a.id.localeCompare(b.id),
    );
    const store: RawLongFormStore = {
      channelHandle: CHANNEL_HANDLE,
      channelId: CHANNEL_ID,
      crawledAt: crawlStartedAt,
      flatIndexCount: longFlat.length,
      recoveredCount: videos.length,
      videos,
    };
    writeJsonAtomic(rawLongPath, store, true);
  };

  await runPool(longFetchQueue, options.concurrency, async (entry) => {
    const wantComments = topLongCommentIds.has(entry.id) ? options.comments : 0;
    const res = await fetchSingleVideoWithBackoff(entry.id, 'long', wantComments);
    if (res.record) {
      longMap.set(res.record.id, res.record);
      console.log(
        `  [LONG OK] ${res.record.id} | ${res.record.duration}s | ${res.record.chapters.length}ch | ${res.record.comments.length}cm | ${res.record.title.slice(0, 52)}`,
      );
    } else if (res.error) {
      transientErrors.push(res.error);
      console.warn(`  [LONG FAIL] ${entry.id}: ${res.error.error.slice(0, 120)}`);
    }
    longCompletedSinceCheckpoint += 1;
    if (longCompletedSinceCheckpoint >= 10) {
      longCompletedSinceCheckpoint = 0;
      saveLongCheckpoint();
    }
  });
  saveLongCheckpoint();

  // Seed Shorts cache map
  const shortsMap = new Map<string, RawVideoRecord>();
  if (options.mode === 'incremental') {
    for (const r of existing.legacyShortRecords) shortsMap.set(r.id, r);
    for (const r of existing.shortsStore?.videos ?? []) {
      if (r.duration > 0 && r.description.length > 0) shortsMap.set(r.id, r);
    }
  }

  const shortsSelectedTargets = selectShortsCrawlQueue(shortsFlat, rssCheck.latestVideoIds, options.shortsLimit);
  const topShortCommentIds = new Set<string>([
    ...PRIORITY_SHORT_IDS.slice(0, 21),
    ...shortsFlat.filter((e) => detectPartNumber(e.title)).map((e) => e.id),
  ]);

  const shortsFetchQueue = shortsSelectedTargets.filter((entry) => {
    if (options.mode === 'full') return true;
    const cached = shortsMap.get(entry.id);
    if (!cached || cached.duration <= 0 || cached.description.length === 0) return true;
    if (options.comments > 0 && topShortCommentIds.has(entry.id) && cached.comments.length === 0) return true;
    return false;
  });

  console.log(
    `[crawl:${options.mode}] Shorts target=${shortsSelectedTargets.length}, live queue=${shortsFetchQueue.length} (${shortsMap.size} cached).`,
  );

  let shortsCompletedSinceCheckpoint = 0;
  const saveShortsCheckpoint = () => {
    const videos = Array.from(shortsMap.values()).sort(
      (a, b) => b.view_count - a.view_count || a.id.localeCompare(b.id),
    );
    const store: RawShortsStore = {
      channelHandle: CHANNEL_HANDLE,
      channelId: CHANNEL_ID,
      crawledAt: crawlStartedAt,
      flatIndexCount: shortsFlat.length,
      deepCrawledCount: videos.length,
      flatIndex: shortsFlat,
      videos,
    };
    writeJsonAtomic(rawShortsPath, store, false);
  };

  await runPool(shortsFetchQueue, options.concurrency, async (entry, idx) => {
    const wantComments = topShortCommentIds.has(entry.id) ? options.comments : 0;
    const res = await fetchSingleVideoWithBackoff(entry.id, 'short', wantComments);
    if (res.record) {
      shortsMap.set(res.record.id, res.record);
      console.log(
        `  [SHORT OK ${idx + 1}/${shortsFetchQueue.length}] ${res.record.id} | ${res.record.duration}s | ${res.record.comments.length}cm | ${res.record.title.slice(0, 48)}`,
      );
    } else if (res.error) {
      transientErrors.push(res.error);
      console.warn(`  [SHORT FAIL ${idx + 1}/${shortsFetchQueue.length}] ${entry.id}: ${res.error.error.slice(0, 120)}`);
    }
    shortsCompletedSinceCheckpoint += 1;
    if (shortsCompletedSinceCheckpoint >= 10) {
      shortsCompletedSinceCheckpoint = 0;
      saveShortsCheckpoint();
    }
  });
  saveShortsCheckpoint();

  const finalLongStore = JSON.parse(fs.readFileSync(rawLongPath, 'utf8')) as RawLongFormStore;
  const finalShortsStore = JSON.parse(fs.readFileSync(rawShortsPath, 'utf8')) as RawShortsStore;

  const dataset = buildBlueprintsFromRaw({
    longStore: finalLongStore,
    shortsStore: finalShortsStore,
    framesDir,
    auditedAtOverride: crawlStartedAt,
  });

  const tsContent = generateTypeScriptModule(dataset);
  writeBlueprintJsonCompactIfNeeded(blueprintsJsonPath, dataset);
  fs.mkdirSync(path.dirname(options.tsOut), { recursive: true });
  fs.writeFileSync(options.tsOut, tsContent, 'utf8');

  const requiredRecoveredIds = ['2DX_EH1bPW8', '6b7zUZT8pd4', 'lZ2DLWmcJn8'];
  const targetIdsRecovered: CrawlReport['longForm']['targetIdsRecovered'] = {};
  for (const tid of requiredRecoveredIds) {
    const rec = longMap.get(tid);
    targetIdsRecovered[tid] = {
      ok: Boolean(rec && rec.duration > 0 && rec.description.length > 0),
      duration: rec?.duration ?? 0,
      chapters: rec?.chapters.length ?? 0,
      descLength: rec?.description.length ?? 0,
    };
  }

  const requiredShortIds = [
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
  const priorityIdsCovered = requiredShortIds.filter((id) => shortsMap.has(id));
  const priorityIdsMissing = requiredShortIds.filter((id) => !shortsMap.has(id));

  const report: CrawlReport = {
    channelHandle: CHANNEL_HANDLE,
    channelId: CHANNEL_ID,
    mode: options.mode,
    crawledAt: crawlStartedAt,
    rssCheck,
    longForm: {
      flatIndexCount: finalLongStore.flatIndexCount,
      recoveredCount: finalLongStore.recoveredCount,
      targetIdsRecovered,
      withChaptersCount: finalLongStore.videos.filter((v) => v.chapters.length > 0).length,
      withCommentsCount: finalLongStore.videos.filter((v) => v.comments.length > 0).length,
    },
    shorts: {
      flatIndexCount: finalShortsStore.flatIndexCount,
      deepCrawledCount: finalShortsStore.deepCrawledCount,
      withCommentsCount: finalShortsStore.videos.filter((v) => v.comments.length > 0).length,
      priorityIdsCovered,
      priorityIdsMissing,
    },
    blueprints: {
      longFormCount: dataset.longFormBlueprints.length,
      shortsCount: dataset.shortsBlueprints.length,
      gagCatalogCount: dataset.gagCatalog.length,
      longShortsPairCount: dataset.longShortsPairs.length,
      totalParsedBeats: dataset.provenance.totalParsedBeats,
    },
    transientErrors,
    notes: [
      'Metadata-only crawl using yt-dlp --dump-json --skip-download --js-runtimes node (zero media downloads, zero auth bypass).',
      'Bulky streaming fields (formats, automatic_captions, subtitles, thumbnails, http_headers, heatmap) stripped to keep archive files compact (< 1 MB).',
      'Runtime module src/engine/data/seedpitBlueprints.ts passed strict zero-leak IP sanitization gate (Pip/Vex/Brik/Nova only).',
    ],
  };

  writeJsonAtomic(reportPath, report, true);
  console.log(
    `[crawl:${options.mode}] COMPLETE: Long=${finalLongStore.recoveredCount}/${finalLongStore.flatIndexCount}, Shorts=${finalShortsStore.deepCrawledCount}/${finalShortsStore.flatIndexCount}, Blueprints=${dataset.longFormBlueprints.length}L+${dataset.shortsBlueprints.length}S, Gags=${dataset.gagCatalog.length}, Pairs=${dataset.longShortsPairs.length}, Errors=${transientErrors.length}`,
  );
  return { dataset, report };
}

function writeBlueprintJsonCompactIfNeeded(filePath: string, dataset: BlueprintDataset): void {
  const pretty = `${JSON.stringify(dataset, null, 2)}\n`;
  if (Buffer.byteLength(pretty, 'utf8') < 960_000) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmp = `${filePath}.tmp`;
    fs.writeFileSync(tmp, pretty, 'utf8');
    fs.renameSync(tmp, filePath);
    return;
  }
  // Keep file strictly < 1 MB by compacting JSON serialization deterministically
  writeJsonAtomic(filePath, dataset, false);
}

// ============================================================================
// 9. CLI Main Entrypoint (Guarded for Vitest Importability)
// ============================================================================

const isMainModule = process.argv[1]
  ? path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))
  : false;

if (isMainModule) {
  (async () => {
    let options: CrawlCliOptions;
    try {
      options = parseCliArgs(process.argv.slice(2));
    } catch (err) {
      if (err instanceof CrawlCliError) {
        console.error(`Error: ${err.message}\n\n${HELP_TEXT}`);
        process.exit(2);
      }
      throw err;
    }

    if (options.help) {
      console.log(HELP_TEXT);
      process.exit(0);
    }

    await runCrawlPipeline(options);
  })().catch((err) => {
    console.error(`[crawl] Fatal error: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}
