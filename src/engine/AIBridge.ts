import { cloneCast, DEFAULT_CAST } from './presets/characters';
import { compileLongFormPrompt } from './PromptDirector';
import { SCENERY_THEMES } from './SceneryEngine';
import { getBuiltinPresets } from './templates';
import type { CharacterConfig, EpisodeConfig, TemplateId, VideoFormat } from './types';
import { sanitizeSlug, validateEpisodeConfig } from './validation';

export interface AiPromptRequest {
  templateId: TemplateId;
  topic: string;
  format: VideoFormat;
  durationSec: number;
  fps?: 30 | 60;
  language?: 'vi' | 'en';
  characters?: {
    hero?: Partial<CharacterConfig>;
    villain?: Partial<CharacterConfig>;
  };
}

export interface AiGenerateRequest extends AiPromptRequest {
  provider: 'gemini' | 'openai';
  apiKey: string;
  model?: string;
  baseUrl?: string;
}

export class AiBridgeError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = 'AiBridgeError';
    this.statusCode = statusCode;
  }
}

const TEMPLATE_GUIDANCE: Readonly<Record<TemplateId, string>> = {
  T1_ShortsPhysicsNote: 'Rotating physics cage with musical bounces, grow-on-miss or multiply-on-hit, and cage shatter climax.',
  T2_ShortsMultiplier: 'Escalating weapon tiers where every hit multiplies the hero count exponentially until villain panic.',
  T3_ShortsDrama3Part: 'Emotional 3-part narrative Shorts series with scene/weather shifts and cliffhanger CTA.',
  T4_Long10LivesGauntlet: '10-lives survival gauntlet across escalating worlds/planets with clutch boss ending.',
  T5_Long12StagesHeist: 'Multi-stage security vault heist with split-screen villain monitor and secret reward reveal.',
  T6_LongSizeComparison: 'Logarithmic size comparison eating everything from micro particles to planets, galaxies, and Absolute Infinity.',
  T7_Long100DoorsEscape: 'Multi-floor trap tower escape (lasers, crushers, fire jets, gravity flip, moving saws, vault lock) with tower cutaway and split-screen reactions.',
  T8_LongEvolutionTournament: 'Multi-round survival battle royale tournament (shrinking ring, glass bridge, meteor rain, floor is lava, laser sweep, final 1v1 duel).',
  T9_LongStoryAdventureMovie: 'Multi-act cinematic cartoon movie across varied worlds (acts with narration subtitles, weather, transitions, and 4 action beats per act).',
  T10_LongVsBossRush: 'Boss rush campaign with escalating mega-boss HP, attack patterns, weapon upgrade shop between fights, and final Omega boss.',
};

export function buildAiEpisodePrompt(req: AiPromptRequest): string {
  const presets = getBuiltinPresets();
  const fps: 30 | 60 = req.fps === 30 ? 30 : 60;
  const presetMatch = presets.find((p) => p.templateId === req.templateId);
  const useLongFormCompiler = !presetMatch || req.durationSec >= 60;

  let sampleConfig: EpisodeConfig;
  let heroName: string;
  let villainName: string;

  if (useLongFormCompiler) {
    sampleConfig = compileLongFormPrompt({
      prompt: req.topic,
      durationSec: Math.max(15, Math.min(900, Math.round(req.durationSec))),
      format: req.format,
      fps,
      templateId: req.templateId,
      language: req.language,
      characters: req.characters,
    });
    heroName = sampleConfig.characters.hero.name;
    villainName = sampleConfig.characters.villain.name;
  } else {
    const reference = presetMatch.config;
    heroName = req.characters?.hero?.name ?? reference.characters.hero.name;
    villainName = req.characters?.villain?.name ?? reference.characters.villain.name;
    const cast = cloneCast(DEFAULT_CAST);

    sampleConfig = {
      ...reference,
      id: sanitizeSlug(`${req.templateId}_${req.topic}`, 'ai_episode'),
      slug: sanitizeSlug(`${req.templateId}_${req.topic}`, 'ai_episode'),
      format: req.format,
      fps,
      durationSec: req.durationSec,
      characters: {
        ...cast,
        hero: { ...cast.hero, ...(req.characters?.hero ?? {}), name: heroName },
        villain: { ...cast.villain, ...(req.characters?.villain ?? {}), name: villainName },
      },
    };
  }

  const isLongForm = req.durationSec >= 60;
  const longFormRules = isLongForm
    ? [
        `5. LONG-FORM MULTI-MINUTE PACING (${req.durationSec}s): design distinct chapters/acts/rooms/rounds/bosses (15-35s each) with zero repetitive filler, escalating stakes, and clear YouTube chapter progression starting at 0:00.`,
        `6. SCENERY VARIETY: choose rich environments from the 14 supported SceneryThemes: ${SCENERY_THEMES.join(', ')}.`,
      ]
    : [
        `5. SCENERY THEMES (for T7-T10 or world scenes): ${SCENERY_THEMES.join(', ')}.`,
      ];

  return [
    `You are the Lead Episode Director for BallVerse Studio (non-verbal 2D procedural animation engine supporting T1-T10 templates & 15s-900s episodes).`,
    `Generate a valid EpisodeConfig v1.0 JSON for template "${req.templateId}" in format "${req.format}" (${req.durationSec}s @ ${fps}fps).`,
    `TEMPLATE BRIEF: ${TEMPLATE_GUIDANCE[req.templateId]}`,
    ``,
    `TOPIC: ${req.topic}`,
    `CHARACTERS: Hero = "${heroName}" (cute, innocent, unstoppable), Villain = "${villainName}" (scheming, glowing neon rim, always backfires).`,
    ``,
    `STRICT RULES:`,
    `1. Return ONLY valid JSON (matching schemaVersion "1.0" and fps ${fps}).`,
    `2. HookText must be punchy ALL-CAPS (<= 40 chars). Thumbnail headline must be 2-4 words.`,
    `3. Use original character names ("${heroName}" and "${villainName}") — do NOT copy third-party characters.`,
    `4. Pacing DNA: immediate 3s visual hook, escalating tension, comedic karma payoff, engaging pinnedComment.`,
    ...longFormRules,
    ``,
    `REFERENCE JSON SCHEMA EXAMPLE (adapt title, hookText, ctaText, thumbnail, youtubeMeta, and params to the topic):`,
    '```json',
    JSON.stringify(sampleConfig, null, 2),
    '```',
  ].join('\n');
}

export function extractJsonFromText(rawText: string): string {
  const trimmed = rawText.trim();
  // Strip ```json ... ``` or ``` ... ``` markdown fences if present
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    return fenceMatch[1].trim();
  }
  // Otherwise locate outermost JSON object braces
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1).trim();
  }
  return trimmed;
}

export const extractJsonFromAiText = extractJsonFromText;

export function parseAndValidateAiEpisodeJson(rawText: string): {
  valid: boolean;
  config?: EpisodeConfig;
  errors: Array<{ path: string; message: string }>;
} {
  const jsonText = extractJsonFromText(rawText);
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    return {
      valid: false,
      errors: [
        {
          path: '$',
          message: `Invalid JSON syntax: ${err instanceof Error ? err.message : String(err)}`,
        },
      ],
    };
  }

  const check = validateEpisodeConfig(parsed);
  if (!check.valid) {
    return { valid: false, errors: check.errors };
  }

  return {
    valid: true,
    config: parsed as EpisodeConfig,
    errors: [],
  };
}

export async function generateEpisodeViaAi(req: AiGenerateRequest): Promise<EpisodeConfig> {
  if (!req.apiKey || req.apiKey.trim().length === 0) {
    throw new AiBridgeError('API key is required', 400);
  }

  const prompt = buildAiEpisodePrompt(req);
  let response: Response;

  try {
    if (req.provider === 'gemini') {
      const model = req.model ?? 'gemini-2.5-flash';
      const base = (req.baseUrl ?? 'https://generativelanguage.googleapis.com').replace(/\/$/, '');
      const url = `${base}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(req.apiKey)}`;
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
        signal: AbortSignal.timeout(45_000),
      });
    } else if (req.provider === 'openai') {
      const model = req.model ?? 'gpt-4o-mini';
      const base = (req.baseUrl ?? 'https://api.openai.com/v1').replace(/\/$/, '');
      const url = `${base}/chat/completions`;
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${req.apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: 'Return strictly valid EpisodeConfig v1.0 JSON.' },
            { role: 'user', content: prompt },
          ],
          response_format: { type: 'json_object' },
        }),
        signal: AbortSignal.timeout(45_000),
      });
    } else {
      throw new AiBridgeError('Unsupported provider (expected "gemini" or "openai")', 400);
    }
  } catch (err) {
    if (err instanceof AiBridgeError) throw err;
    throw new AiBridgeError('Upstream AI request failed', 502);
  }

  if (response.status === 401 || response.status === 403) {
    throw new AiBridgeError('AI provider rejected credentials (unauthorized)', 401);
  }
  if (response.status === 429) {
    throw new AiBridgeError('AI provider rate limit exceeded', 429);
  }
  if (!response.ok) {
    throw new AiBridgeError(`AI provider returned HTTP ${response.status}`, 502);
  }

  let body: Record<string, unknown>;
  try {
    body = (await response.json()) as Record<string, unknown>;
  } catch {
    throw new AiBridgeError('AI provider returned non-JSON response', 502);
  }

  let contentText = '';
  if (req.provider === 'gemini') {
    const candidates = body.candidates as Array<{ content?: { parts?: Array<{ text?: string }> } }> | undefined;
    contentText = candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  } else {
    const choices = body.choices as Array<{ message?: { content?: string } }> | undefined;
    contentText = choices?.[0]?.message?.content ?? '';
  }

  const validated = parseAndValidateAiEpisodeJson(contentText);
  if (!validated.valid || !validated.config) {
    throw new AiBridgeError(
      `AI generated invalid EpisodeConfig: ${validated.errors.map((e) => `${e.path}: ${e.message}`).join('; ')}`,
      502,
    );
  }

  return validated.config;
}
