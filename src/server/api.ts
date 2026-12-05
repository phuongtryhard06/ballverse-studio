import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import { AiBridgeError, buildAiEpisodePrompt, generateEpisodeViaAi } from '../engine/AIBridge';
import { listDropInAudioAssets } from '../engine/AudioAssetsNode';
import { ExportCancelledError, exportEpisode, type ExportProgress, type ExportStage } from '../engine/Exporter';
import {
  ALL_STORY_BLUEPRINTS,
  LONG_FORM_STORY_BLUEPRINTS,
  LONG_SHORTS_PAIRS,
  SHORTS_STORY_BLUEPRINTS,
  compileLongFormPromptWithSummary,
  compileStoryPair,
  findMatchingBlueprints,
  getBlueprintById,
  sanitizeBeatCaption,
  type CrawledStoryBlueprint,
  type DirectorCompileRequest,
  type DurationRange,
} from '../engine/PromptDirector';
import type { StoryArchetype } from '../engine/data/seedpitBlueprints';
import { SCENERY_THEMES } from '../engine/SceneryEngine';
import { getBuiltinPresets, type BuiltinPresetEntry } from '../engine/templates';
import { renderThumbnailPngBuffer, THUMBNAIL_HEIGHT, THUMBNAIL_WIDTH } from '../engine/ThumbnailGen';
import type { EpisodeConfig, SceneryTheme, TemplateId, VideoFormat } from '../engine/types';
import { isTraversalString, sanitizeSlug, validateEpisodeConfig, VALID_FORMATS, VALID_TEMPLATE_IDS } from '../engine/validation';

const ALL_VALID_TEMPLATE_IDS: ReadonlySet<TemplateId> = new Set<TemplateId>([
  ...VALID_TEMPLATE_IDS,
  'T7_Long100DoorsEscape',
  'T8_LongEvolutionTournament',
  'T9_LongStoryAdventureMovie',
  'T10_LongVsBossRush',
]);

const VALID_SCENERY_THEMES: ReadonlySet<SceneryTheme> = new Set<SceneryTheme>(SCENERY_THEMES);

const VALID_ARCHETYPES: ReadonlySet<StoryArchetype> = new Set<StoryArchetype>([
  'S1_Drama3Part',
  'S2_EscalationChallenge',
  'S3_RulePhysicsLoop',
  'S4_DisguiseSocialGag',
  'L1_10LivesGauntlet',
  'L2_12StagesHeist',
  'L3_SizeComparison',
  'L4_100DoorsBiomes',
  'L5_BossRushRoguelite',
  'L6_EvolutionArcade',
  'L7_StoryOdysseyMovie',
]);

function sanitizeBlueprintForApi(bp: CrawledStoryBlueprint): CrawledStoryBlueprint {
  return {
    ...bp,
    beats: bp.beats.map((b) => ({
      ...b,
      visualActionEn: sanitizeBeatCaption(b.visualActionEn),
      visualActionVi: sanitizeBeatCaption(b.visualActionVi),
    })),
  };
}

function blueprintMatchesQuery(bp: CrawledStoryBlueprint, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = [
    bp.id,
    bp.titleEn,
    bp.titleVi,
    bp.loglineEn,
    bp.loglineVi,
    bp.archetype,
    bp.recommendedTemplate,
    bp.ruleMechanic,
    ...bp.keywords,
    ...bp.scenerySequence,
  ]
    .join(' ')
    .toLowerCase();
  if (hay.includes(q)) return true;
  const tokens = q.split(/[\s,;|/]+/).filter((t) => t.length >= 2);
  return tokens.length > 0 && tokens.some((tok) => hay.includes(tok));
}

function parseDirectorPayload(
  body: Record<string, unknown>,
  options: { defaultDurationSec?: number; requireFormatDefault?: VideoFormat },
): { ok: true; request: DirectorCompileRequest } | { ok: false; error: string; errors: Array<{ path: string; message: string }> } {
  const rawPrompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  if (rawPrompt.length === 0) {
    return {
      ok: false,
      error: 'prompt must be a non-empty string',
      errors: [{ path: '$.prompt', message: 'must be a non-empty string' }],
    };
  }

  let durationRange: DurationRange | undefined;
  if (body.durationRange !== undefined && body.durationRange !== null) {
    const dr = body.durationRange as Record<string, unknown>;
    if (
      typeof dr !== 'object' ||
      typeof dr.minSec !== 'number' ||
      typeof dr.maxSec !== 'number' ||
      !Number.isFinite(dr.minSec) ||
      !Number.isFinite(dr.maxSec) ||
      dr.minSec < 15 ||
      dr.maxSec > 900 ||
      dr.minSec > dr.maxSec
    ) {
      return {
        ok: false,
        error: 'durationRange must have finite minSec/maxSec with 15 <= minSec <= maxSec <= 900',
        errors: [{ path: '$.durationRange', message: 'must have 15 <= minSec <= maxSec <= 900' }],
      };
    }
    durationRange = { minSec: dr.minSec, maxSec: dr.maxSec };
  }

  const durationSec =
    body.durationSec === undefined || body.durationSec === null
      ? durationRange
        ? undefined
        : options.defaultDurationSec
      : body.durationSec;
  if (
    durationSec !== undefined &&
    (typeof durationSec !== 'number' ||
      !Number.isFinite(durationSec) ||
      durationSec < 15 ||
      durationSec > 900)
  ) {
    return {
      ok: false,
      error: 'durationSec must be a finite number in [15, 900]',
      errors: [{ path: '$.durationSec', message: 'must be a finite number between 15 and 900' }],
    };
  }

  let format: VideoFormat | undefined = options.requireFormatDefault;
  if (body.format !== undefined && body.format !== null) {
    if (typeof body.format !== 'string' || !VALID_FORMATS.has(body.format as VideoFormat)) {
      return {
        ok: false,
        error: 'format must be "9:16" or "16:9"',
        errors: [{ path: '$.format', message: 'must be "9:16" or "16:9"' }],
      };
    }
    format = body.format as VideoFormat;
  }

  const fps = body.fps === undefined || body.fps === null ? 60 : body.fps;
  if (fps !== 30 && fps !== 60) {
    return {
      ok: false,
      error: 'fps must be 30 or 60',
      errors: [{ path: '$.fps', message: 'must be 30 or 60' }],
    };
  }

  const templateId = (body.templateId ?? 'auto') as TemplateId | 'auto';
  if (templateId !== 'auto' && !ALL_VALID_TEMPLATE_IDS.has(templateId)) {
    return {
      ok: false,
      error: 'Invalid templateId',
      errors: [{ path: '$.templateId', message: 'must be "auto" or a valid templateId T1-T10' }],
    };
  }

  const sceneryPreference = (body.sceneryPreference ?? 'auto') as SceneryTheme | 'auto';
  if (sceneryPreference !== 'auto' && !VALID_SCENERY_THEMES.has(sceneryPreference)) {
    return {
      ok: false,
      error: 'Invalid sceneryPreference',
      errors: [{ path: '$.sceneryPreference', message: 'must be "auto" or a valid SceneryTheme' }],
    };
  }

  if (body.language !== undefined && body.language !== null && body.language !== 'vi' && body.language !== 'en') {
    return {
      ok: false,
      error: 'language must be "vi" or "en"',
      errors: [{ path: '$.language', message: 'must be "vi" or "en"' }],
    };
  }

  if (body.seed !== undefined && body.seed !== null && (typeof body.seed !== 'number' || !Number.isFinite(body.seed))) {
    return {
      ok: false,
      error: 'seed must be a finite number',
      errors: [{ path: '$.seed', message: 'must be a finite number' }],
    };
  }

  let blueprintId: string | undefined;
  if (body.blueprintId !== undefined && body.blueprintId !== null) {
    if (typeof body.blueprintId !== 'string' || body.blueprintId.trim().length === 0) {
      return {
        ok: false,
        error: 'blueprintId must be a non-empty string when provided',
        errors: [{ path: '$.blueprintId', message: 'must be a non-empty string' }],
      };
    }
    const candidateId = body.blueprintId.trim();
    if (!getBlueprintById(candidateId)) {
      return {
        ok: false,
        error: `Unknown blueprintId "${candidateId}"`,
        errors: [{ path: '$.blueprintId', message: `Unknown blueprintId "${candidateId}"` }],
      };
    }
    blueprintId = candidateId;
  }

  return {
    ok: true,
    request: {
      prompt: rawPrompt,
      durationSec: durationSec as number | undefined,
      durationRange,
      format,
      fps,
      templateId,
      sceneryPreference,
      language: (body.language ?? undefined) as 'vi' | 'en' | undefined,
      seed: (body.seed ?? undefined) as number | undefined,
      blueprintId,
      characters: body.characters as DirectorCompileRequest['characters'],
    },
  };
}

interface RenderJobState {
  jobId: string;
  episodeName: string;
  outputDir: string;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  stage: ExportStage | 'queued' | 'failed' | 'cancelled';
  currentFrame: number;
  totalFrames: number;
  percent: number;
  etaSec: number;
  outputs?: {
    videoUrl?: string;
    thumbnailUrl?: string;
    metadataUrl?: string;
    chaptersUrl?: string;
  };
  error?: string;
  abortController: AbortController;
  sseClients: Set<ServerResponse>;
}

const PROJECT_ROOT = process.cwd();
const OUTPUT_ROOT = path.resolve(PROJECT_ROOT, 'output');
const ASSETS_ROOT = path.resolve(PROJECT_ROOT, 'assets');
const EPISODES_ROOT = path.resolve(PROJECT_ROOT, 'episodes');

const jobs = new Map<string, RenderJobState>();
let activeJobId: string | null = null;

function checkBinaryAvailable(cmd: string): boolean {
  try {
    execFileSync(cmd, ['-version'], { stdio: 'ignore', timeout: 3000 });
    return true;
  } catch {
    return false;
  }
}

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(body);
}

async function readJsonBody(req: IncomingMessage, maxBytes = 4 * 1024 * 1024): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new SyntaxError('Invalid JSON request body'));
      }
    });
    req.on('error', reject);
  });
}

function serializeJob(job: RenderJobState) {
  return {
    jobId: job.jobId,
    episodeName: job.episodeName,
    outputDir: job.outputDir,
    status: job.status,
    stage: job.stage,
    currentFrame: job.currentFrame,
    totalFrames: job.totalFrames,
    percent: job.percent,
    etaSec: job.etaSec,
    outputs: job.outputs,
    error: job.error,
  };
}

function broadcastSse(job: RenderJobState, eventName: string, data: unknown): void {
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of job.sseClients) {
    try {
      client.write(frame);
    } catch {
      job.sseClients.delete(client);
    }
  }
}

function closeSseClients(job: RenderJobState): void {
  for (const client of job.sseClients) {
    try {
      client.end();
    } catch {
      // ignore
    }
  }
  job.sseClients.clear();
}

function loadAllPresets(): BuiltinPresetEntry[] {
  const presets = [...getBuiltinPresets()];
  if (fs.existsSync(EPISODES_ROOT)) {
    const files = fs
      .readdirSync(EPISODES_ROOT)
      .filter((f) => f.endsWith('.json'))
      .sort();
    for (const file of files) {
      try {
        const parsed = JSON.parse(fs.readFileSync(path.join(EPISODES_ROOT, file), 'utf8')) as unknown;
        const check = validateEpisodeConfig(parsed);
        if (check.valid) {
          const cfg = parsed as EpisodeConfig;
          presets.push({
            id: cfg.id,
            name: `[File] ${cfg.title}`,
            templateId: cfg.templateId,
            format: cfg.format,
            source: 'file',
            config: cfg,
          });
        }
      } catch {
        // skip invalid files in episodes/
      }
    }
  }
  return presets;
}

const MIME_BY_FILE: Record<string, string> = {
  'video.mp4': 'video/mp4',
  'thumbnail.png': 'image/png',
  'metadata.json': 'application/json; charset=utf-8',
  'chapters.txt': 'text/plain; charset=utf-8',
};

export function createApiServer(): http.Server {
  const ffmpegAvailable = checkBinaryAvailable('ffmpeg');
  const ffprobeAvailable = checkBinaryAvailable('ffprobe');

  return http.createServer(async (req, res) => {
    try {
      if (req.method === 'OPTIONS') {
        res.writeHead(204, {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
        });
        res.end();
        return;
      }

      const rawUrl = req.url ?? '/';
      // Detect raw path traversal sequences BEFORE URL normalization collapses `..`!
      if (rawUrl.includes('..') || rawUrl.includes('%2e%2e') || rawUrl.includes('%2E%2E') || rawUrl.includes('\\')) {
        sendJson(res, 403, { error: 'Path traversal forbidden' });
        return;
      }

      const url = new URL(rawUrl, 'http://127.0.0.1');
      const pathname = url.pathname;

      // 1. GET /api/health
      if (req.method === 'GET' && pathname === '/api/health') {
        sendJson(res, 200, {
          ok: true,
          ffmpegAvailable,
          ffprobeAvailable,
          version: '1.0.0',
        });
        return;
      }

      // 2. GET /api/presets
      if (req.method === 'GET' && pathname === '/api/presets') {
        sendJson(res, 200, { presets: loadAllPresets() });
        return;
      }

      // 2b. GET /api/blueprints (95 crawled IP-clean story blueprints & 17 Long+Shorts pairs)
      if (req.method === 'GET' && pathname === '/api/blueprints') {
        const formatRaw = url.searchParams.get('format');
        let formatFilter: VideoFormat | undefined;
        if (formatRaw !== null && formatRaw.trim() !== '') {
          const fTrim = formatRaw.trim();
          if (!VALID_FORMATS.has(fTrim as VideoFormat)) {
            sendJson(res, 400, {
              error: 'format must be "9:16" or "16:9"',
              errors: [{ path: '$.format', message: 'must be "9:16" or "16:9"' }],
            });
            return;
          }
          formatFilter = fTrim as VideoFormat;
        }

        const archetypeRaw = url.searchParams.get('archetype');
        let archetypeFilter: StoryArchetype | undefined;
        if (archetypeRaw !== null && archetypeRaw.trim() !== '') {
          const aTrim = archetypeRaw.trim();
          if (!VALID_ARCHETYPES.has(aTrim as StoryArchetype)) {
            sendJson(res, 400, {
              error: 'Invalid archetype',
              errors: [{ path: '$.archetype', message: 'must be a valid StoryArchetype' }],
            });
            return;
          }
          archetypeFilter = aTrim as StoryArchetype;
        }

        const templateRaw = url.searchParams.get('templateId');
        let templateFilter: TemplateId | undefined;
        if (templateRaw !== null && templateRaw.trim() !== '') {
          const tTrim = templateRaw.trim();
          if (!ALL_VALID_TEMPLATE_IDS.has(tTrim as TemplateId)) {
            sendJson(res, 400, {
              error: 'Invalid templateId',
              errors: [{ path: '$.templateId', message: 'must be a valid templateId T1-T10' }],
            });
            return;
          }
          templateFilter = tTrim as TemplateId;
        }

        const limitRaw = url.searchParams.get('limit');
        let limitValue: number | undefined;
        if (limitRaw !== null) {
          const lTrim = limitRaw.trim();
          if (!/^\d+$/.test(lTrim)) {
            sendJson(res, 400, {
              error: 'limit must be a positive integer between 1 and 200',
              errors: [{ path: '$.limit', message: 'must be a positive integer between 1 and 200' }],
            });
            return;
          }
          const parsedLimit = Number(lTrim);
          if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 200) {
            sendJson(res, 400, {
              error: 'limit must be a positive integer between 1 and 200',
              errors: [{ path: '$.limit', message: 'must be a positive integer between 1 and 200' }],
            });
            return;
          }
          limitValue = parsedLimit;
        }

        const qRaw = (url.searchParams.get('q') ?? '').trim();
        let matched: CrawledStoryBlueprint[];
        if (qRaw.length > 0) {
          const ranked = findMatchingBlueprints(qRaw, formatFilter, templateFilter);
          matched = ranked.filter((bp) => blueprintMatchesQuery(bp, qRaw));
        } else {
          matched = ALL_STORY_BLUEPRINTS.filter((bp) => {
            if (formatFilter && bp.format !== formatFilter) return false;
            if (templateFilter && bp.recommendedTemplate !== templateFilter) return false;
            return true;
          });
        }

        if (archetypeFilter) {
          matched = matched.filter((bp) => bp.archetype === archetypeFilter);
        }

        const filteredCount = matched.length;
        const sliced = limitValue !== undefined ? matched.slice(0, limitValue) : matched;
        const blueprints = sliced.map(sanitizeBlueprintForApi);

        sendJson(res, 200, {
          total: ALL_STORY_BLUEPRINTS.length,
          filtered: filteredCount,
          counts: {
            longForm: LONG_FORM_STORY_BLUEPRINTS.length,
            shorts: SHORTS_STORY_BLUEPRINTS.length,
            pairs: LONG_SHORTS_PAIRS.length,
          },
          blueprints,
          pairs: LONG_SHORTS_PAIRS,
        });
        return;
      }

      // 3. GET /api/assets/audio
      if (req.method === 'GET' && pathname === '/api/assets/audio') {
        sendJson(res, 200, listDropInAudioAssets(ASSETS_ROOT));
        return;
      }

      // 4. POST /api/validate
      if (req.method === 'POST' && pathname === '/api/validate') {
        const body = (await readJsonBody(req)) as Record<string, unknown>;
        const target = 'config' in body && body.config !== undefined ? body.config : body;
        const result = validateEpisodeConfig(target);
        sendJson(res, result.valid ? 200 : 400, result);
        return;
      }

      // 5. POST /api/thumbnail
      if (req.method === 'POST' && pathname === '/api/thumbnail') {
        const body = (await readJsonBody(req)) as Record<string, unknown>;
        const target = 'config' in body && body.config !== undefined ? body.config : body;
        const result = validateEpisodeConfig(target);
        if (!result.valid) {
          sendJson(res, 400, result);
          return;
        }
        const pngBytes = await renderThumbnailPngBuffer(target as EpisodeConfig);
        if (url.searchParams.get('encoding') === 'json') {
          const b64 = Buffer.from(pngBytes).toString('base64');
          sendJson(res, 200, {
            dataUrl: `data:image/png;base64,${b64}`,
            width: THUMBNAIL_WIDTH,
            height: THUMBNAIL_HEIGHT,
            bytes: pngBytes.byteLength,
          });
          return;
        }
        res.writeHead(200, {
          'Content-Type': 'image/png',
          'Content-Length': String(pngBytes.byteLength),
          'Cache-Control': 'no-store',
          'Access-Control-Allow-Origin': '*',
        });
        res.end(Buffer.from(pngBytes));
        return;
      }

      // 6. POST /api/render
      if (req.method === 'POST' && pathname === '/api/render') {
        if (activeJobId) {
          const active = jobs.get(activeJobId);
          if (active && (active.status === 'queued' || active.status === 'running')) {
            sendJson(res, 409, {
              error: 'Another render job is already in progress',
              activeJobId,
            });
            return;
          }
          activeJobId = null;
        }

        const body = (await readJsonBody(req)) as Record<string, unknown>;
        const rawConfig = 'config' in body && body.config !== undefined ? body.config : body;
        const check = validateEpisodeConfig(rawConfig);
        if (!check.valid || !check.summary) {
          sendJson(res, 400, check);
          return;
        }

        const cfg = rawConfig as EpisodeConfig;
        const requestedName =
          typeof body.outputName === 'string' && body.outputName.trim().length > 0
            ? body.outputName.trim()
            : cfg.slug ?? cfg.id;
        if (isTraversalString(requestedName)) {
          sendJson(res, 400, {
            valid: false,
            errors: [{ path: '$.outputName', message: 'unsafe outputName rejected' }],
          });
          return;
        }

        const episodeName = sanitizeSlug(requestedName, 'episode');
        const outputDir = path.resolve(OUTPUT_ROOT, episodeName);
        const jobId = crypto.randomUUID();
        const abortController = new AbortController();

        const job: RenderJobState = {
          jobId,
          episodeName,
          outputDir,
          status: 'running',
          stage: 'initializing',
          currentFrame: 0,
          totalFrames: check.summary.totalFrames,
          percent: 0,
          etaSec: 0,
          abortController,
          sseClients: new Set(),
        };
        jobs.set(jobId, job);
        activeJobId = jobId;

        sendJson(res, 202, {
          jobId,
          episodeName,
          outputDir,
          totalFrames: job.totalFrames,
        });

        // Kick off background headless export cleanly
        let lastStage: string = 'initializing';
        void exportEpisode(cfg, {
          outputRootDir: OUTPUT_ROOT,
          episodeName,
          assetsDir: ASSETS_ROOT,
          signal: abortController.signal,
          onProgress: (p: ExportProgress) => {
            const safeStage = p.stage === 'completed' ? 'muxing_mp4' : p.stage;
            job.stage = safeStage;
            job.currentFrame = p.currentFrame;
            job.totalFrames = p.totalFrames;
            job.percent = Math.min(99, p.percent);
            job.etaSec = p.etaSec;
            if (safeStage !== lastStage) {
              lastStage = safeStage;
              broadcastSse(job, 'stage', serializeJob(job));
            }
            broadcastSse(job, 'progress', serializeJob(job));
          },
        })
          .then((result) => {
            job.status = 'completed';
            job.stage = 'completed';
            job.currentFrame = result.totalFrames;
            job.percent = 100;
            job.etaSec = 0;
            job.outputs = {
              videoUrl: `/api/output/${encodeURIComponent(result.episodeName)}/video.mp4`,
              thumbnailUrl: `/api/output/${encodeURIComponent(result.episodeName)}/thumbnail.png`,
              metadataUrl: `/api/output/${encodeURIComponent(result.episodeName)}/metadata.json`,
              ...(result.chaptersPath
                ? { chaptersUrl: `/api/output/${encodeURIComponent(result.episodeName)}/chapters.txt` }
                : {}),
            };
            if (activeJobId === jobId) activeJobId = null;
            broadcastSse(job, 'completed', serializeJob(job));
            closeSseClients(job);
          })
          .catch((err) => {
            if (activeJobId === jobId) activeJobId = null;
            if (err instanceof ExportCancelledError || abortController.signal.aborted) {
              job.status = 'cancelled';
              job.stage = 'cancelled';
              broadcastSse(job, 'cancelled', serializeJob(job));
            } else {
              job.status = 'failed';
              job.stage = 'failed';
              job.error = err instanceof Error ? err.message : String(err);
              broadcastSse(job, 'failed', serializeJob(job));
            }
            closeSseClients(job);
          });
        return;
      }

      // 7, 8, 9. /api/render/:jobId(/events|/cancel)
      const renderMatch = pathname.match(/^\/api\/render\/([^/]+)(?:\/(events|cancel))?$/);
      if (renderMatch) {
        const jobId = decodeURIComponent(renderMatch[1]!);
        const sub = renderMatch[2];
        const job = jobs.get(jobId);
        if (!job) {
          sendJson(res, 404, { error: `Render job "${jobId}" not found` });
          return;
        }

        if (req.method === 'GET' && !sub) {
          sendJson(res, 200, serializeJob(job));
          return;
        }

        if (req.method === 'GET' && sub === 'events') {
          res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
            'Access-Control-Allow-Origin': '*',
          });
          // Send immediate snapshot; if already terminal, emit terminal event & close
          if (job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') {
            res.write(`event: ${job.status}\ndata: ${JSON.stringify(serializeJob(job))}\n\n`);
            res.end();
            return;
          }
          res.write(`event: progress\ndata: ${JSON.stringify(serializeJob(job))}\n\n`);
          job.sseClients.add(res);
          req.on('close', () => {
            job.sseClients.delete(res);
          });
          return;
        }

        if (req.method === 'POST' && sub === 'cancel') {
          job.abortController.abort();
          job.status = 'cancelled';
          job.stage = 'cancelled';
          if (activeJobId === jobId) activeJobId = null;
          broadcastSse(job, 'cancelled', serializeJob(job));
          closeSseClients(job);
          sendJson(res, 200, { jobId, status: 'cancelled' });
          return;
        }
      }

      // 10. POST /api/ai/prompt
      if (req.method === 'POST' && pathname === '/api/ai/prompt') {
        const body = (await readJsonBody(req)) as Record<string, unknown>;
        const templateId = body.templateId as TemplateId;
        const format = (body.format ?? '9:16') as VideoFormat;
        const topic = typeof body.topic === 'string' && body.topic.trim().length > 0 ? body.topic.trim() : 'Epic Viral Challenge';
        const durationSec = typeof body.durationSec === 'number' && body.durationSec > 0 ? body.durationSec : 24;
        const fps: 30 | 60 = body.fps === 30 ? 30 : 60;

        if (!ALL_VALID_TEMPLATE_IDS.has(templateId)) {
          sendJson(res, 400, { error: 'Invalid templateId' });
          return;
        }
        if (!VALID_FORMATS.has(format)) {
          sendJson(res, 400, { error: 'Invalid format' });
          return;
        }

        const prompt = buildAiEpisodePrompt({
          templateId,
          topic,
          format,
          durationSec,
          fps,
          language: body.language === 'vi' || body.language === 'en' ? body.language : undefined,
          characters: body.characters as { hero?: Partial<EpisodeConfig['characters']['hero']>; villain?: Partial<EpisodeConfig['characters']['villain']> } | undefined,
        });
        sendJson(res, 200, { prompt, templateId });
        return;
      }

      // 11. POST /api/ai/generate
      if (req.method === 'POST' && pathname === '/api/ai/generate') {
        const body = (await readJsonBody(req)) as Record<string, unknown>;
        const provider = body.provider;
        const apiKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
        const templateId = body.templateId as TemplateId;
        const format = (body.format ?? '9:16') as VideoFormat;
        const topic = typeof body.topic === 'string' && body.topic.trim().length > 0 ? body.topic.trim() : 'Epic Challenge';
        const durationSec = typeof body.durationSec === 'number' && body.durationSec > 0 ? body.durationSec : 24;
        const fps: 30 | 60 = body.fps === 30 ? 30 : 60;

        if (provider !== 'gemini' && provider !== 'openai') {
          sendJson(res, 400, { error: 'provider must be "gemini" or "openai"' });
          return;
        }
        if (!apiKey) {
          sendJson(res, 400, { error: 'apiKey is required' });
          return;
        }
        if (!ALL_VALID_TEMPLATE_IDS.has(templateId) || !VALID_FORMATS.has(format)) {
          sendJson(res, 400, { error: 'Invalid templateId or format' });
          return;
        }

        try {
          const config = await generateEpisodeViaAi({
            provider,
            apiKey,
            model: typeof body.model === 'string' ? body.model : undefined,
            baseUrl: typeof body.baseUrl === 'string' ? body.baseUrl : undefined,
            templateId,
            topic,
            format,
            durationSec,
            fps,
            language: body.language === 'vi' || body.language === 'en' ? body.language : undefined,
            characters: body.characters as { hero?: Partial<EpisodeConfig['characters']['hero']>; villain?: Partial<EpisodeConfig['characters']['villain']> } | undefined,
          });
          sendJson(res, 200, { config, valid: true });
        } catch (err) {
          if (err instanceof AiBridgeError) {
            sendJson(res, err.statusCode, { error: err.message });
          } else {
            sendJson(res, 502, { error: 'AI generation failed' });
          }
        }
        return;
      }

      // 11b. POST /api/director/compile (Zero-API-Key Multi-Minute Prompt-to-Episode Compiler)
      if (req.method === 'POST' && pathname === '/api/director/compile') {
        const body = (await readJsonBody(req)) as Record<string, unknown>;
        const parsed = parseDirectorPayload(body, {
          defaultDurationSec: 180,
          requireFormatDefault: '16:9',
        });
        if (!parsed.ok) {
          sendJson(res, 400, { error: parsed.error, errors: parsed.errors });
          return;
        }
        const result = compileLongFormPromptWithSummary(parsed.request);
        sendJson(res, 200, {
          config: result.config,
          summary: result.summary,
        });
        return;
      }

      // 11c. POST /api/director/compile-pair (Synchronized Long-Form 16:9 + Shorts 9:16 Pair Compiler)
      if (req.method === 'POST' && pathname === '/api/director/compile-pair') {
        const body = (await readJsonBody(req)) as Record<string, unknown>;
        const parsed = parseDirectorPayload(body, {});
        if (!parsed.ok) {
          sendJson(res, 400, { error: parsed.error, errors: parsed.errors });
          return;
        }
        const pairResult = compileStoryPair(parsed.request);
        sendJson(res, 200, {
          sharedStoryId: pairResult.sharedStoryId,
          blueprintId: pairResult.blueprintId,
          shortsBlueprintId: pairResult.shortsBlueprintId,
          longForm: pairResult.longForm,
          shorts: pairResult.shorts,
          beatMap: pairResult.beatMap,
        });
        return;
      }

      // 11d. GET /api/outputs (list rendered output bundles with metadata summary)
      if (req.method === 'GET' && pathname === '/api/outputs') {
        const items: Array<{
          name: string;
          hasVideo: boolean;
          hasThumbnail: boolean;
          hasMetadata: boolean;
          hasChapters: boolean;
          videoUrl?: string;
          thumbnailUrl?: string;
          metadataUrl?: string;
          chaptersUrl?: string;
          sizeBytes: number;
          updatedAtMs: number;
          title?: string;
          durationSec?: number;
          format?: VideoFormat;
        }> = [];
        if (fs.existsSync(OUTPUT_ROOT)) {
          for (const entry of fs.readdirSync(OUTPUT_ROOT, { withFileTypes: true })) {
            if (!entry.isDirectory()) continue;
            const epDir = path.join(OUTPUT_ROOT, entry.name);
            const videoPath = path.join(epDir, 'video.mp4');
            const thumbPath = path.join(epDir, 'thumbnail.png');
            const metaPath = path.join(epDir, 'metadata.json');
            const chapPath = path.join(epDir, 'chapters.txt');
            const hasVideo = fs.existsSync(videoPath) && fs.statSync(videoPath).isFile();
            const hasThumbnail = fs.existsSync(thumbPath) && fs.statSync(thumbPath).isFile();
            const hasMetadata = fs.existsSync(metaPath) && fs.statSync(metaPath).isFile();
            const hasChapters = fs.existsSync(chapPath) && fs.statSync(chapPath).isFile();
            if (!hasVideo && !hasThumbnail) continue;
            const statTarget = hasVideo ? fs.statSync(videoPath) : fs.statSync(thumbPath);
            let title: string | undefined;
            let durationSec: number | undefined;
            let format: VideoFormat | undefined;
            if (hasMetadata) {
              try {
                const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as Record<string, unknown>;
                if (typeof meta.title === 'string') title = meta.title;
                if (typeof meta.durationSec === 'number') durationSec = meta.durationSec;
                if (meta.format === '9:16' || meta.format === '16:9') format = meta.format;
              } catch {
                // ignore malformed metadata
              }
            }
            const enc = encodeURIComponent(entry.name);
            items.push({
              name: entry.name,
              hasVideo,
              hasThumbnail,
              hasMetadata,
              hasChapters,
              ...(hasVideo ? { videoUrl: `/api/output/${enc}/video.mp4` } : {}),
              ...(hasThumbnail ? { thumbnailUrl: `/api/output/${enc}/thumbnail.png` } : {}),
              ...(hasMetadata ? { metadataUrl: `/api/output/${enc}/metadata.json` } : {}),
              ...(hasChapters ? { chaptersUrl: `/api/output/${enc}/chapters.txt` } : {}),
              sizeBytes: hasVideo ? statTarget.size : 0,
              updatedAtMs: statTarget.mtimeMs,
              title,
              durationSec,
              format,
            });
          }
        }
        items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        sendJson(res, 200, { outputs: items });
        return;
      }

      // 12. GET /api/output/:episodeName/:fileName (with HTTP Range support for video seeking)
      const outputMatch = pathname.match(/^\/api\/output\/([^/]+)\/([^/]+)$/);
      if (req.method === 'GET' && outputMatch) {
        const epName = decodeURIComponent(outputMatch[1]!);
        const fileName = decodeURIComponent(outputMatch[2]!);
        if (isTraversalString(epName) || isTraversalString(fileName) || !(fileName in MIME_BY_FILE)) {
          sendJson(res, 403, { error: 'Forbidden output path or unsupported file name' });
          return;
        }
        const resolved = path.resolve(OUTPUT_ROOT, epName, fileName);
        if (!resolved.startsWith(OUTPUT_ROOT + path.sep)) {
          sendJson(res, 403, { error: 'Path traversal forbidden' });
          return;
        }
        if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
          sendJson(res, 404, { error: 'Output artifact not found' });
          return;
        }
        const stat = fs.statSync(resolved);
        const rangeHeader = req.headers.range;
        if (rangeHeader && fileName === 'video.mp4') {
          const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
          if (match) {
            const start = match[1] ? Number.parseInt(match[1], 10) : 0;
            const end = match[2] ? Math.min(stat.size - 1, Number.parseInt(match[2], 10)) : stat.size - 1;
            if (Number.isFinite(start) && Number.isFinite(end) && start <= end && start < stat.size) {
              res.writeHead(206, {
                'Content-Type': MIME_BY_FILE[fileName]!,
                'Content-Range': `bytes ${start}-${end}/${stat.size}`,
                'Accept-Ranges': 'bytes',
                'Content-Length': String(end - start + 1),
                'Cache-Control': 'no-store',
                'Access-Control-Allow-Origin': '*',
              });
              fs.createReadStream(resolved, { start, end }).pipe(res);
              return;
            }
          }
        }
        res.writeHead(200, {
          'Content-Type': MIME_BY_FILE[fileName]!,
          'Content-Length': String(stat.size),
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'no-store',
          'Access-Control-Allow-Origin': '*',
        });
        fs.createReadStream(resolved).pipe(res);
        return;
      }

      sendJson(res, 404, { error: `Route not found: ${req.method} ${pathname}` });
    } catch (err) {
      if (err instanceof SyntaxError) {
        sendJson(res, 400, { valid: false, errors: [{ path: '$', message: err.message }] });
        return;
      }
      sendJson(res, 500, { error: err instanceof Error ? err.message : 'Internal server error' });
    }
  });
}

// Run directly when executed as standalone API server
const isDirectEntry =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  path.resolve(process.argv[1]).endsWith(path.join('server', 'api.ts'));

if (isDirectEntry) {
  const port = Number(process.env.BALLVERSE_API_PORT ?? process.env.API_PORT ?? process.env.PORT ?? 3001);
  const server = createApiServer();
  server.listen(port, '127.0.0.1', () => {
    console.log(`[BallVerse API] Listening on http://127.0.0.1:${port}`);
  });
}
