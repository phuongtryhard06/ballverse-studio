import { FORMAT_DIMENSIONS, type ChapterMarker, type EpisodeConfig, type EpisodeMetadata, type TemplateId, type VideoFormat } from './types';

export interface ValidationErrorItem {
  path: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationErrorItem[];
  summary?: {
    templateId: TemplateId;
    format: VideoFormat;
    width: number;
    height: number;
    fps: number;
    totalFrames: number;
    durationSec: number;
  };
}

export const VALID_TEMPLATE_IDS: ReadonlySet<TemplateId> = new Set([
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

export const VALID_FORMATS: ReadonlySet<VideoFormat> = new Set(['9:16', '16:9']);

const HEX_COLOR_RE = /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{4}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$/;
const SAFE_SLUG_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}$/;

export function isTraversalString(value: string): boolean {
  return (
    value.includes('..') ||
    value.includes('/') ||
    value.includes('\\') ||
    value.includes('\0') ||
    value.trim().length === 0
  );
}

export function sanitizeSlug(raw: string, fallback = 'episode'): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '')
    .slice(0, 80);
  return cleaned.length > 0 ? cleaned : fallback;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function validateCharacter(
  char: unknown,
  pathPrefix: string,
  errors: ValidationErrorItem[],
): void {
  if (!isRecord(char)) {
    errors.push({ path: pathPrefix, message: 'must be a CharacterConfig object' });
    return;
  }
  if (typeof char.name !== 'string' || char.name.trim().length === 0) {
    errors.push({ path: `${pathPrefix}.name`, message: 'must be a non-empty string' });
  }
  if (!isRecord(char.palette)) {
    errors.push({ path: `${pathPrefix}.palette`, message: 'must be an object' });
  } else {
    for (const key of ['bodyInner', 'bodyMid', 'bodyOuter', 'outlineColor'] as const) {
      const val = char.palette[key];
      if (typeof val !== 'string' || !HEX_COLOR_RE.test(val)) {
        errors.push({ path: `${pathPrefix}.palette.${key}`, message: 'must be a valid HEX color' });
      }
    }
    if (
      char.palette.glowColor !== undefined &&
      (typeof char.palette.glowColor !== 'string' || !HEX_COLOR_RE.test(char.palette.glowColor))
    ) {
      errors.push({ path: `${pathPrefix}.palette.glowColor`, message: 'must be a valid HEX color' });
    }
  }
  if (!isRecord(char.face)) {
    errors.push({ path: `${pathPrefix}.face`, message: 'must be an object' });
  }
  if (!isRecord(char.accessory)) {
    errors.push({ path: `${pathPrefix}.accessory`, message: 'must be an object' });
  }
}

export function validateEpisodeConfig(input: unknown): ValidationResult {
  const errors: ValidationErrorItem[] = [];

  if (!isRecord(input)) {
    return {
      valid: false,
      errors: [{ path: '$', message: 'EpisodeConfig must be a JSON object' }],
    };
  }

  if (input.schemaVersion !== undefined && input.schemaVersion !== '1.0') {
    errors.push({ path: '$.schemaVersion', message: 'must be "1.0"' });
  }

  if (typeof input.id !== 'string' || input.id.trim().length === 0) {
    errors.push({ path: '$.id', message: 'must be a non-empty string' });
  } else if (isTraversalString(input.id) || !SAFE_SLUG_RE.test(input.id)) {
    errors.push({
      path: '$.id',
      message: 'must be a safe identifier without path traversal characters',
    });
  }

  if (typeof input.slug === 'string') {
    if (isTraversalString(input.slug) || !SAFE_SLUG_RE.test(input.slug)) {
      errors.push({
        path: '$.slug',
        message: 'must be a safe slug without path traversal characters',
      });
    }
  } else if (input.slug !== undefined) {
    errors.push({ path: '$.slug', message: 'must be a string when provided' });
  }

  if (typeof input.title !== 'string' || input.title.trim().length === 0) {
    errors.push({ path: '$.title', message: 'must be a non-empty string' });
  }

  if (typeof input.templateId !== 'string' || !VALID_TEMPLATE_IDS.has(input.templateId as TemplateId)) {
    errors.push({
      path: '$.templateId',
      message: `must be one of: ${Array.from(VALID_TEMPLATE_IDS).join(', ')}`,
    });
  }

  if (typeof input.format !== 'string' || !VALID_FORMATS.has(input.format as VideoFormat)) {
    errors.push({ path: '$.format', message: 'must be "9:16" or "16:9"' });
  }

  if (
    typeof input.fps !== 'number' ||
    !Number.isFinite(input.fps) ||
    (input.fps !== 30 && input.fps !== 60)
  ) {
    errors.push({ path: '$.fps', message: 'must be 30 or 60' });
  }

  if (
    typeof input.durationSec !== 'number' ||
    !Number.isFinite(input.durationSec) ||
    input.durationSec < 0.5 ||
    input.durationSec > 900
  ) {
    errors.push({ path: '$.durationSec', message: 'must be a finite number in [0.5, 900]' });
  }

  if (typeof input.seed !== 'number' || !Number.isFinite(input.seed)) {
    errors.push({ path: '$.seed', message: 'must be a finite number' });
  }

  if (typeof input.hookText !== 'string') {
    errors.push({ path: '$.hookText', message: 'must be a string' });
  }

  if (!isRecord(input.characters)) {
    errors.push({ path: '$.characters', message: 'must be an object with hero and villain' });
  } else {
    validateCharacter(input.characters.hero, '$.characters.hero', errors);
    validateCharacter(input.characters.villain, '$.characters.villain', errors);
  }

  if (!isRecord(input.audio)) {
    errors.push({ path: '$.audio', message: 'must be an EpisodeAudioConfig object' });
  } else {
    for (const volKey of ['masterVolume', 'noteVolume', 'sfxVolume', 'bgmVolume'] as const) {
      const v = input.audio[volKey];
      if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 2) {
        errors.push({ path: `$.audio.${volKey}`, message: 'must be a finite number in [0, 2]' });
      }
    }
  }

  if (!isRecord(input.thumbnail)) {
    errors.push({ path: '$.thumbnail', message: 'must be an EpisodeThumbnailConfig object' });
  } else if (typeof input.thumbnail.headline !== 'string' || input.thumbnail.headline.trim().length === 0) {
    errors.push({ path: '$.thumbnail.headline', message: 'must be a non-empty string' });
  }

  if (!isRecord(input.params)) {
    errors.push({ path: '$.params', message: 'must be an object' });
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const cfg = input as unknown as EpisodeConfig;
  const dims = FORMAT_DIMENSIONS[cfg.format];
  const totalFrames = Math.max(1, Math.round(cfg.durationSec * cfg.fps));
  return {
    valid: true,
    errors: [],
    summary: {
      templateId: cfg.templateId,
      format: cfg.format,
      width: dims.width,
      height: dims.height,
      fps: cfg.fps,
      totalFrames,
      durationSec: cfg.durationSec,
    },
  };
}

export function formatTimestamp(sec: number): string {
  const totalSec = Math.max(0, Math.floor(sec));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatChaptersTxt(chapters: readonly ChapterMarker[]): string {
  if (chapters.length === 0) return '';
  return (
    chapters
      .map((ch) => `${formatTimestamp(ch.timeSec)} ${ch.title}`)
      .join('\n') + '\n'
  );
}

/**
 * Ensures YouTube chapter rules when durationSec >= 20s:
 * - starts at 0:00
 * - at least 3 strictly ascending entries
 * - spacing >= 10s between entries when total duration permits (durationSec >= 20s)
 */
export function normalizeChaptersForYoutube(
  raw: readonly ChapterMarker[],
  durationSec: number,
  fps = 60,
): ChapterMarker[] {
  if (raw.length === 0) return [];
  const sorted = [...raw].sort((a, b) => a.timeSec - b.timeSec);
  const first: ChapterMarker = {
    timeSec: 0,
    frameIndex: 0,
    title: sorted[0]!.title,
  };

  if (durationSec >= 20) {
    // Guarantee >=10s spacing and >=3 chapters if possible
    const out: ChapterMarker[] = [first];
    for (let i = 1; i < sorted.length; i += 1) {
      const candidate = sorted[i]!;
      const prev = out[out.length - 1]!;
      const minTime = prev.timeSec + 10;
      const t = Math.floor(candidate.timeSec);
      if (t >= minTime && t < durationSec - 1) {
        out.push({
          timeSec: t,
          frameIndex: Math.round(t * fps),
          title: candidate.title,
        });
      }
    }
    // If input had >=3 chapters but compressed <10s, redistribute cleanly across durationSec
    if (out.length < 3 && sorted.length >= 3 && durationSec >= 22) {
      const maxSlots = Math.floor((durationSec - 1) / 10) + 1;
      const targetCount = Math.min(Math.max(3, sorted.length), maxSlots);
      const step = Math.max(10, Math.floor(durationSec / Math.max(1, targetCount)));
      const redistributed: ChapterMarker[] = [];
      for (let i = 0; i < targetCount; i += 1) {
        const t = i === 0 ? 0 : i * step;
        if (i > 0 && (t < redistributed[i - 1]!.timeSec + 10 || t >= durationSec - 1)) {
          break;
        }
        const src =
          i === targetCount - 1
            ? sorted[sorted.length - 1]!
            : sorted[Math.min(sorted.length - 1, Math.floor((i / targetCount) * sorted.length))]!;
        redistributed.push({
          timeSec: t,
          frameIndex: Math.round(t * fps),
          title: src.title,
        });
      }
      return redistributed;
    }
    return out;
  }

  // Short test durations (e.g. 3s fixtures): preserve strictly ascending markers starting at 0:00
  const out: ChapterMarker[] = [first];
  for (let i = 1; i < sorted.length; i += 1) {
    const c = sorted[i]!;
    const prev = out[out.length - 1]!;
    const t = Math.max(prev.timeSec + 1, Math.round(c.timeSec));
    if (t < durationSec) {
      out.push({ timeSec: t, frameIndex: Math.round(t * fps), title: c.title });
    }
  }
  return out;
}

export function buildEpisodeMetadata(
  config: EpisodeConfig,
  chapters: readonly ChapterMarker[],
): EpisodeMetadata {
  const dims = FORMAT_DIMENSIONS[config.format];
  const totalFrames = Math.max(1, Math.round(config.durationSec * config.fps));
  const normChapters = normalizeChaptersForYoutube(chapters, config.durationSec, config.fps);
  const titleSuggestions =
    config.youtubeMeta?.titleSuggestions && config.youtubeMeta.titleSuggestions.length > 0
      ? [...config.youtubeMeta.titleSuggestions]
      : [
          config.title,
          `${config.characters.hero.name} vs ${config.characters.villain.name}: ${config.hookText}`,
          `Can ${config.characters.hero.name} Survive ${config.characters.villain.name}?!`,
        ];

  const hashtags =
    config.youtubeMeta?.hashtags && config.youtubeMeta.hashtags.length > 0
      ? [...config.youtubeMeta.hashtags]
      : [
          '#BallVerse',
          config.format === '9:16' ? '#Shorts' : '#Animation',
          '#2DAnimation',
          '#Physics',
          '#Cartoon',
        ];

  const rawBaseDesc =
    config.youtubeMeta?.description ??
    `${config.characters.hero.name} takes on ${config.characters.villain.name} in ${config.title}!`;
  const cleanBaseDesc = rawBaseDesc
    .replace(/\s*\n+(?:Episode Chapters|Chapters|Mục lục phân cảnh)\s*:[\s\S]*$/i, '')
    .trim();
  const chapterBlock = normChapters.length > 0 ? `\n\nChapters:\n${formatChaptersTxt(normChapters).trim()}` : '';
  const description = cleanBaseDesc + chapterBlock + `\n\n${hashtags.join(' ')}`;

  return {
    episodeId: config.id,
    title: config.title,
    templateId: config.templateId,
    format: config.format,
    width: dims.width,
    height: dims.height,
    resolution: `${dims.width}x${dims.height}`,
    fps: config.fps,
    totalFrames,
    durationSec: config.durationSec,
    seed: config.seed,
    chapters: normChapters,
    description,
    hashtags,
    titleSuggestions,
    titleVariants: titleSuggestions,
    pinnedComment:
      config.youtubeMeta?.pinnedComment ??
      `What should ${config.characters.villain.name} try NEXT against ${config.characters.hero.name}? Comment below!`,
    relatedVideoTitle: config.youtubeMeta?.relatedVideoTitle,
    generatedAt: new Date().toISOString(),
  };
}

export const buildStandardMetadata = buildEpisodeMetadata;
