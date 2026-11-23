import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const FIXTURES_DIR = path.resolve(__dirname, '../fixtures');

export const VALID_FIXTURE_NAMES = Object.freeze([
  't1-physics-9x16.json',
  't2-multiplier-9x16.json',
  't3-drama-part1-9x16.json',
  't3-drama-part2-9x16.json',
  't3-drama-part3-9x16.json',
  't4-gauntlet-16x9.json',
  't5-heist-16x9.json',
  't6-size-16x9.json',
]);

export const INVALID_FIXTURE_NAMES = Object.freeze([
  'invalid/malformed-syntax.json',
  'invalid/invalid-template.json',
  'invalid/invalid-format.json',
  'invalid/negative-duration.json',
  'invalid/zero-fps.json',
  'invalid/traversal-episode-id.json',
]);

/**
 * Word-boundary regex for banned cloned competitor IP strings.
 * Must ONLY be applied to user-facing strings (never raw JSON keys like `"seed"`).
 */
export const FORBIDDEN_CLONE_IP_RE = /\b(seed|kevin|seedpit|nokia)\b/i;

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const SAFE_SLUG_RE = /^[a-zA-Z0-9_-]+$/;

const TEMPLATE_IDS = new Set([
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
const VIDEO_FORMATS = new Set(['9:16', '16:9']);
const PART_BADGES = new Set(['PART 1', 'PART 2', 'PART 3 (FINAL)']);
const CHARACTER_ROLES = new Set(['hero', 'villain', 'meme', 'hybrid']);
const CHARACTER_SHAPES = new Set(['circle', 'rounded_box']);
const EYE_STYLES = new Set(['dot', 'sclera_iris', 'pixel_lcd', 'starry']);
const ACCESSORIES = new Set([
  'none',
  'sprout',
  'mini_horns',
  'antenna',
  'crown',
  'halo',
  'cap',
  'bow',
]);
const VOICE_TIMBRES = new Set(['sine', 'triangle', 'sawtooth', 'square', 'fm_bell']);
const MUSICAL_SCALES = new Set([
  'pentatonic_major',
  'pentatonic_minor',
  'major',
  'minor',
  'chromatic',
  'lydian',
]);
const INSTRUMENTS = new Set(['marimba', 'kalimba', 'soft_synth']);
const THUMBNAIL_LAYOUTS = new Set(['vault_confrontation', 'split_panic', 'world_action']);
const EXPRESSIONS = new Set([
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

function isPlainObject(val) {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function deepMerge(target, source) {
  if (!isPlainObject(source)) return source;
  const out = isPlainObject(target) ? { ...target } : {};
  for (const [key, value] of Object.entries(source)) {
    if (isPlainObject(value) && isPlainObject(out[key])) {
      out[key] = deepMerge(out[key], value);
    } else if (Array.isArray(value)) {
      out[key] = structuredClone(value);
    } else if (isPlainObject(value)) {
      out[key] = structuredClone(value);
    } else {
      out[key] = value;
    }
  }
  return out;
}

function resolveFixturePath(name) {
  if (typeof name !== 'string' || !name.trim()) {
    throw new Error(`Invalid fixture name: ${String(name)}`);
  }
  const resolved = path.resolve(FIXTURES_DIR, name);
  if (resolved === FIXTURES_DIR || !resolved.startsWith(FIXTURES_DIR + path.sep)) {
    throw new Error(`Fixture path escapes FIXTURES_DIR: ${name}`);
  }
  return resolved;
}

/**
 * Loads and parses a JSON fixture from `e2e/fixtures/`.
 *
 * @param {string} name
 * @returns {object}
 */
export function loadFixture(name) {
  const fullPath = resolveFixturePath(name);
  const text = fsSync.readFileSync(fullPath, 'utf8');
  return JSON.parse(text);
}

/**
 * Deep-clones a JSON fixture and recursively merges optional plain-object overrides.
 *
 * @param {string} name
 * @param {object} [overrides={}]
 * @returns {object}
 */
export function cloneFixture(name, overrides = {}) {
  const base = structuredClone(loadFixture(name));
  if (!overrides || Object.keys(overrides).length === 0) return base;
  return deepMerge(base, overrides);
}

/**
 * Writes an episode config object as formatted JSON inside `dir/filename`.
 *
 * @param {string} dir
 * @param {string} filename
 * @param {object} configObj
 * @returns {Promise<string>}
 */
export async function writeTempFixture(dir, filename, configObj) {
  await fs.mkdir(dir, { recursive: true });
  const filePath = path.join(dir, filename);
  await fs.writeFile(filePath, `${JSON.stringify(configObj, null, 2)}\n`, 'utf8');
  return filePath;
}

function validateNumberRange(value, min, max, fieldPath, errors) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    errors.push({ path: fieldPath, message: `must be a number in [${min}, ${max}]` });
  }
}

function validateHex(value, fieldPath, errors, required = true) {
  if (value === undefined && !required) return;
  if (typeof value !== 'string' || !HEX_COLOR_RE.test(value)) {
    errors.push({ path: fieldPath, message: 'must be a #RRGGBB hex color string' });
  }
}

function validateCharacterConfig(char, expectedRole, prefix, errors) {
  if (!isPlainObject(char)) {
    errors.push({ path: prefix, message: 'must be a CharacterConfig object' });
    return;
  }

  if (typeof char.id !== 'string' || char.id.trim().length === 0) {
    errors.push({ path: `${prefix}.id`, message: 'must be a non-empty string' });
  }
  if (typeof char.name !== 'string' || char.name.trim().length === 0) {
    errors.push({ path: `${prefix}.name`, message: 'must be a non-empty string' });
  }
  if (!CHARACTER_ROLES.has(char.role)) {
    errors.push({ path: `${prefix}.role`, message: 'must be hero|villain|meme|hybrid' });
  } else if (expectedRole && char.role !== expectedRole) {
    errors.push({ path: `${prefix}.role`, message: `expected role "${expectedRole}"` });
  }
  if (!CHARACTER_SHAPES.has(char.shape)) {
    errors.push({ path: `${prefix}.shape`, message: 'must be circle|rounded_box' });
  }

  // palette
  if (!isPlainObject(char.palette)) {
    errors.push({ path: `${prefix}.palette`, message: 'must be an object' });
  } else {
    const p = char.palette;
    validateHex(p.bodyInner, `${prefix}.palette.bodyInner`, errors, true);
    validateHex(p.bodyMid, `${prefix}.palette.bodyMid`, errors, true);
    validateHex(p.bodyOuter, `${prefix}.palette.bodyOuter`, errors, true);
    validateHex(p.outlineColor, `${prefix}.palette.outlineColor`, errors, true);
    validateNumberRange(p.outlineWidthRatio, 0.02, 0.2, `${prefix}.palette.outlineWidthRatio`, errors);
    validateHex(p.innerRimColor, `${prefix}.palette.innerRimColor`, errors, false);
    if (p.innerRimWidthRatio !== undefined) {
      validateNumberRange(p.innerRimWidthRatio, 0, 0.1, `${prefix}.palette.innerRimWidthRatio`, errors);
    }
    validateHex(p.glowColor, `${prefix}.palette.glowColor`, errors, false);
    validateNumberRange(p.glowBlurRatio, 0, 1.0, `${prefix}.palette.glowBlurRatio`, errors);
    validateHex(p.glowRimStrokeColor, `${prefix}.palette.glowRimStrokeColor`, errors, false);
  }

  // face
  if (!isPlainObject(char.face)) {
    errors.push({ path: `${prefix}.face`, message: 'must be an object' });
  } else {
    const f = char.face;
    if (!EYE_STYLES.has(f.eyeStyle)) {
      errors.push({ path: `${prefix}.face.eyeStyle`, message: 'must be dot|sclera_iris|pixel_lcd|starry' });
    }
    validateHex(f.eyeColor, `${prefix}.face.eyeColor`, errors, true);
    validateHex(f.scleraColor, `${prefix}.face.scleraColor`, errors, true);
    validateHex(f.browColor, `${prefix}.face.browColor`, errors, true);
    validateHex(f.mouthColor, `${prefix}.face.mouthColor`, errors, true);
    validateHex(f.cheekBlushColor, `${prefix}.face.cheekBlushColor`, errors, false);
  }

  // accessory
  if (!isPlainObject(char.accessory)) {
    errors.push({ path: `${prefix}.accessory`, message: 'must be an object' });
  } else {
    const a = char.accessory;
    if (!ACCESSORIES.has(a.type)) {
      errors.push({ path: `${prefix}.accessory.type`, message: 'must be a valid AccessoryType enum' });
    }
    validateHex(a.primaryColor, `${prefix}.accessory.primaryColor`, errors, true);
    validateHex(a.secondaryColor, `${prefix}.accessory.secondaryColor`, errors, false);
    if (typeof a.scale !== 'number' || !Number.isFinite(a.scale) || a.scale <= 0) {
      errors.push({ path: `${prefix}.accessory.scale`, message: 'must be a positive number' });
    }
    if (typeof a.springBounce !== 'boolean') {
      errors.push({ path: `${prefix}.accessory.springBounce`, message: 'must be a boolean' });
    }
  }

  // voiceProfile
  if (!isPlainObject(char.voiceProfile)) {
    errors.push({ path: `${prefix}.voiceProfile`, message: 'must be an object' });
  } else {
    const v = char.voiceProfile;
    if (typeof v.basePitchHz !== 'number' || !Number.isFinite(v.basePitchHz) || v.basePitchHz <= 0) {
      errors.push({ path: `${prefix}.voiceProfile.basePitchHz`, message: 'must be a positive number' });
    }
    if (!VOICE_TIMBRES.has(v.timbre)) {
      errors.push({
        path: `${prefix}.voiceProfile.timbre`,
        message: 'must be sine|triangle|sawtooth|square|fm_bell',
      });
    }
    validateNumberRange(v.vocalizationGain, 0, 1, `${prefix}.voiceProfile.vocalizationGain`, errors);
  }

  if (char.favoriteProp !== undefined && typeof char.favoriteProp !== 'string') {
    errors.push({ path: `${prefix}.favoriteProp`, message: 'must be a string when present' });
  }

  // trail
  if (!isPlainObject(char.trail)) {
    errors.push({ path: `${prefix}.trail`, message: 'must be an object' });
  } else {
    const t = char.trail;
    if (typeof t.enabled !== 'boolean') {
      errors.push({ path: `${prefix}.trail.enabled`, message: 'must be a boolean' });
    }
    validateHex(t.color, `${prefix}.trail.color`, errors, true);
    validateNumberRange(t.maxLength, 0, 20, `${prefix}.trail.maxLength`, errors);
    validateNumberRange(t.fadeAlpha, 0, 1, `${prefix}.trail.fadeAlpha`, errors);
  }
}

/**
 * Validates an `EpisodeConfig` v1.0 object strictly against PROJECT.md § Interface Contracts #1.
 *
 * @param {unknown} config
 * @returns {{valid: boolean, errors: Array<{path: string, message: string}>}}
 */
export function validateEpisodeConfigFixture(config) {
  const errors = [];
  if (!isPlainObject(config)) {
    return { valid: false, errors: [{ path: '$', message: 'config must be a JSON object' }] };
  }

  if (config.schemaVersion !== '1.0') {
    errors.push({ path: 'schemaVersion', message: 'must equal "1.0"' });
  }
  if (typeof config.id !== 'string' || !SAFE_SLUG_RE.test(config.id)) {
    errors.push({ path: 'id', message: 'must be a non-empty safe slug matching /^[a-zA-Z0-9_-]+$/' });
  }
  if (typeof config.title !== 'string' || config.title.trim().length === 0) {
    errors.push({ path: 'title', message: 'must be a non-empty string' });
  }
  if (typeof config.slug !== 'string' || !SAFE_SLUG_RE.test(config.slug)) {
    errors.push({ path: 'slug', message: 'must be a non-empty safe slug matching /^[a-zA-Z0-9_-]+$/' });
  }
  if (!TEMPLATE_IDS.has(config.templateId)) {
    errors.push({ path: 'templateId', message: `unknown templateId "${config.templateId}"` });
  }
  if (!VIDEO_FORMATS.has(config.format)) {
    errors.push({ path: 'format', message: 'must be "9:16" or "16:9"' });
  }
  if (config.fps !== 60 && config.fps !== 30) {
    errors.push({ path: 'fps', message: 'must equal 60 (or 30 for fast long-form)' });
  }
  if (
    typeof config.durationSec !== 'number' ||
    !Number.isFinite(config.durationSec) ||
    config.durationSec <= 0
  ) {
    errors.push({ path: 'durationSec', message: 'must be a positive finite number' });
  }
  if (typeof config.seed !== 'number' || !Number.isInteger(config.seed) || config.seed < 0) {
    errors.push({ path: 'seed', message: 'must be a non-negative integer' });
  }
  if (typeof config.hookText !== 'string' || config.hookText.trim().length === 0) {
    errors.push({ path: 'hookText', message: 'must be a non-empty string' });
  }
  if (config.ctaText !== undefined && typeof config.ctaText !== 'string') {
    errors.push({ path: 'ctaText', message: 'must be a string when present' });
  }
  if (
    config.partBadge !== undefined &&
    config.partBadge !== null &&
    !PART_BADGES.has(config.partBadge)
  ) {
    errors.push({
      path: 'partBadge',
      message: 'must be "PART 1", "PART 2", "PART 3 (FINAL)", or null',
    });
  }

  // characters
  if (!isPlainObject(config.characters)) {
    errors.push({ path: 'characters', message: 'must be an object with hero and villain' });
  } else {
    validateCharacterConfig(config.characters.hero, 'hero', 'characters.hero', errors);
    validateCharacterConfig(config.characters.villain, 'villain', 'characters.villain', errors);
    if (config.characters.meme !== undefined) {
      validateCharacterConfig(config.characters.meme, 'meme', 'characters.meme', errors);
    }
    if (config.characters.hybrid !== undefined) {
      validateCharacterConfig(config.characters.hybrid, 'hybrid', 'characters.hybrid', errors);
    }
  }

  // audio
  if (!isPlainObject(config.audio)) {
    errors.push({ path: 'audio', message: 'must be an object' });
  } else {
    const a = config.audio;
    validateNumberRange(a.masterVolume, 0, 1, 'audio.masterVolume', errors);
    validateNumberRange(a.noteVolume, 0, 1, 'audio.noteVolume', errors);
    validateNumberRange(a.sfxVolume, 0, 1, 'audio.sfxVolume', errors);
    validateNumberRange(a.bgmVolume, 0, 1, 'audio.bgmVolume', errors);
    if (!MUSICAL_SCALES.has(a.scale)) {
      errors.push({ path: 'audio.scale', message: 'must be a valid MusicalScale enum' });
    }
    if (!INSTRUMENTS.has(a.instrument)) {
      errors.push({ path: 'audio.instrument', message: 'must be marimba|kalimba|soft_synth' });
    }
    if (typeof a.bgmEnabled !== 'boolean') {
      errors.push({ path: 'audio.bgmEnabled', message: 'must be a boolean' });
    }
    if (a.bgmTrack !== undefined && typeof a.bgmTrack !== 'string') {
      errors.push({ path: 'audio.bgmTrack', message: 'must be a string when present' });
    }
    if (a.externalAssetsDir !== undefined && typeof a.externalAssetsDir !== 'string') {
      errors.push({ path: 'audio.externalAssetsDir', message: 'must be a string when present' });
    }
  }

  // thumbnail
  if (!isPlainObject(config.thumbnail)) {
    errors.push({ path: 'thumbnail', message: 'must be an object' });
  } else {
    const t = config.thumbnail;
    if (!THUMBNAIL_LAYOUTS.has(t.layout)) {
      errors.push({
        path: 'thumbnail.layout',
        message: 'must be vault_confrontation|split_panic|world_action',
      });
    }
    if (typeof t.headline !== 'string' || t.headline.trim().length === 0) {
      errors.push({ path: 'thumbnail.headline', message: 'must be a non-empty string' });
    }
    if (!EXPRESSIONS.has(t.heroExpression)) {
      errors.push({ path: 'thumbnail.heroExpression', message: 'must be a valid ExpressionState' });
    }
    if (!EXPRESSIONS.has(t.villainExpression)) {
      errors.push({
        path: 'thumbnail.villainExpression',
        message: 'must be a valid ExpressionState',
      });
    }
    if (t.accentProp !== undefined && typeof t.accentProp !== 'string') {
      errors.push({ path: 'thumbnail.accentProp', message: 'must be a string when present' });
    }
  }

  // youtubeMeta (optional)
  if (config.youtubeMeta !== undefined) {
    if (!isPlainObject(config.youtubeMeta)) {
      errors.push({ path: 'youtubeMeta', message: 'must be an object when present' });
    } else {
      const ym = config.youtubeMeta;
      if (
        ym.titleSuggestions !== undefined &&
        (!Array.isArray(ym.titleSuggestions) || ym.titleSuggestions.some((s) => typeof s !== 'string'))
      ) {
        errors.push({ path: 'youtubeMeta.titleSuggestions', message: 'must be a string array' });
      }
      if (
        ym.hashtags !== undefined &&
        (!Array.isArray(ym.hashtags) || ym.hashtags.some((s) => typeof s !== 'string'))
      ) {
        errors.push({ path: 'youtubeMeta.hashtags', message: 'must be a string array' });
      }
      for (const field of ['description', 'pinnedComment', 'relatedVideoTitle']) {
        if (ym[field] !== undefined && typeof ym[field] !== 'string') {
          errors.push({ path: `youtubeMeta.${field}`, message: 'must be a string' });
        }
      }
    }
  }

  // params
  if (!isPlainObject(config.params)) {
    errors.push({ path: 'params', message: 'must be a plain object' });
  } else {
    const p = config.params;
    if (config.templateId === 'T1_ShortsPhysicsNote') {
      if (p.cageSides !== undefined && (typeof p.cageSides !== 'number' || p.cageSides < 3)) {
        errors.push({ path: 'params.cageSides', message: 'must be >= 3' });
      }
      if (p.growthRate !== undefined && (typeof p.growthRate !== 'number' || p.growthRate <= 0)) {
        errors.push({ path: 'params.growthRate', message: 'must be > 0' });
      }
    }
    if (config.templateId === 'T2_ShortsMultiplier') {
      if (p.weapons !== undefined && (!Array.isArray(p.weapons) || p.weapons.length < 1)) {
        errors.push({ path: 'params.weapons', message: 'must be a non-empty array' });
      }
    }
    if (config.templateId === 'T6_LongSizeComparison' && Array.isArray(p.items)) {
      for (let i = 0; i < p.items.length; i++) {
        const curr = p.items[i]?.log10Meters;
        if (typeof curr !== 'number' || !Number.isFinite(curr)) {
          errors.push({ path: `params.items[${i}].log10Meters`, message: 'must be a finite number' });
        } else if (i > 0 && curr <= p.items[i - 1].log10Meters) {
          errors.push({
            path: `params.items[${i}].log10Meters`,
            message: 'must be strictly ascending',
          });
        }
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

function checkUserFacingStrings(entries, label) {
  for (const [fieldPath, value] of entries) {
    if (typeof value !== 'string') continue;
    if (FORBIDDEN_CLONE_IP_RE.test(value)) {
      throw new Error(
        `Original IP violation in ${label} (${fieldPath}): forbidden competitor token found in ${JSON.stringify(value)}`
      );
    }
  }
}

/**
 * Asserts that user-facing text fields of an EpisodeConfig contain zero banned competitor IP
 * tokens (Seed, Kevin, Seedpit, Nokia). Never inspects raw JSON keys such as `"seed"`.
 *
 * @param {object} config
 * @param {string} [label='EpisodeConfig']
 */
export function assertOriginalIpConfig(config, label = 'EpisodeConfig') {
  const fields = [
    ['title', config?.title],
    ['hookText', config?.hookText],
    ['ctaText', config?.ctaText],
    ['thumbnail.headline', config?.thumbnail?.headline],
    ['characters.hero.name', config?.characters?.hero?.name],
    ['characters.villain.name', config?.characters?.villain?.name],
    ['characters.meme.name', config?.characters?.meme?.name],
    ['characters.hybrid.name', config?.characters?.hybrid?.name],
    ['youtubeMeta.description', config?.youtubeMeta?.description],
    ['youtubeMeta.pinnedComment', config?.youtubeMeta?.pinnedComment],
    ['youtubeMeta.relatedVideoTitle', config?.youtubeMeta?.relatedVideoTitle],
  ];

  if (Array.isArray(config?.youtubeMeta?.titleSuggestions)) {
    config.youtubeMeta.titleSuggestions.forEach((v, i) =>
      fields.push([`youtubeMeta.titleSuggestions[${i}]`, v])
    );
  }
  if (Array.isArray(config?.youtubeMeta?.hashtags)) {
    config.youtubeMeta.hashtags.forEach((v, i) => fields.push([`youtubeMeta.hashtags[${i}]`, v]));
  }

  checkUserFacingStrings(fields, label);
}

/**
 * Asserts that user-facing strings of `metadata.json` contain zero banned competitor IP tokens.
 *
 * @param {object} meta
 * @param {string} [label='metadata.json']
 */
export function assertOriginalIpMetadata(meta, label = 'metadata.json') {
  const fields = [
    ['title', meta?.title],
    ['description', meta?.description],
    ['pinnedComment', meta?.pinnedComment],
  ];

  if (Array.isArray(meta?.titleVariants)) {
    meta.titleVariants.forEach((v, i) => fields.push([`titleVariants[${i}]`, v]));
  }
  if (Array.isArray(meta?.hashtags)) {
    meta.hashtags.forEach((v, i) => fields.push([`hashtags[${i}]`, v]));
  }
  if (Array.isArray(meta?.chapters)) {
    meta.chapters.forEach((ch, i) => fields.push([`chapters[${i}].title`, ch?.title]));
  }

  checkUserFacingStrings(fields, label);
}

/**
 * Wraps an EpisodeConfig JSON object in realistic conversational LLM preamble and ```json fences
 * for AI Paste JSON Importer tests.
 *
 * @param {object} config
 * @param {object} [options={}]
 * @returns {string}
 */
export function buildFencedAiResponse(config, options = {}) {
  const {
    preamble = 'Sure! Here is your BallVerse Studio episode JSON tailored to your active characters and pacing curve:',
    epilogue = 'Paste this JSON into the BallVerse Studio AI Importer and click Validate JSON before rendering.',
  } = options;

  return `${preamble}\n\n\`\`\`json\n${JSON.stringify(config, null, 2)}\n\`\`\`\n\n${epilogue}\n`;
}
