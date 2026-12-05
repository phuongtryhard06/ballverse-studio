import {
  ALL_STORY_BLUEPRINTS,
  LONG_FORM_STORY_BLUEPRINTS,
  LONG_SHORTS_PAIRS,
  SHORTS_STORY_BLUEPRINTS,
  findMatchingBlueprints,
  getBlueprintById,
  pickCompanionShortBlueprint,
  type BeatStageAction,
  type BlueprintProvenanceMetrics,
  type CrawledStoryBlueprint,
  type StoryArchetype,
  type StoryBeatSpec,
} from './data/seedpitBlueprints';
import { cloneCast, DEFAULT_CAST } from './presets/characters';
import { createSeededRandom, hashSeed } from './prng';
import { SCENERY_THEME_CATALOG, SCENERY_THEMES } from './SceneryEngine';
import type {
  AccessoryType,
  BgmMood,
  CameraShotType,
  CharacterConfig,
  CharacterMaterialEffect,
  DramaEnvironment,
  EmoteIcon,
  EpisodeConfig,
  ExpressionState,
  HeldPropSpec,
  HudStyle,
  MusicalScale,
  NoteInstrument,
  PropId,
  PromptDirectorRequest,
  SceneTransitionKind,
  SceneryTheme,
  SceneryVariant,
  SeededRandom,
  SfxId,
  T10BossSpec,
  T10Params,
  T1Params,
  T2EscalationTier,
  T2Params,
  T3DramaBeat,
  T3DramaScene,
  T3Params,
  T4GauntletLevel,
  T4HazardType,
  T4Params,
  T5HeistStage,
  T5Params,
  T5SolutionType,
  T6GagType,
  T6Params,
  T6SizeChapter,
  T7DoorRoom,
  T7Params,
  T8ContestantSpec,
  T8Params,
  T8RoundSpec,
  T9Params,
  T9StoryAct,
  T9StoryBeat,
  TemplateId,
  ThumbnailLayout,
  Vec2,
  VideoFormat,
  VoiceId,
  WeaponId,
  WeatherType,
} from './types';
import { clamp } from './utils/draw';
import { formatTimestamp, sanitizeSlug } from './validation';

export {
  ALL_STORY_BLUEPRINTS,
  LONG_FORM_STORY_BLUEPRINTS,
  LONG_SHORTS_PAIRS,
  SHORTS_STORY_BLUEPRINTS,
  findMatchingBlueprints,
  getBlueprintById,
  pickCompanionShortBlueprint,
  type BeatStageAction,
  type CrawledStoryBlueprint,
  type StoryBeatSpec,
};

export interface DurationRange {
  minSec: number;
  maxSec: number;
}

export interface DurationRangePreset {
  id: string;
  labelVi: string;
  labelEn: string;
  minSec: number;
  maxSec: number;
}

export const DURATION_RANGE_PRESETS: readonly DurationRangePreset[] = [
  { id: 'shorts', labelVi: 'Shorts 26–56s', labelEn: 'Shorts 26–56s', minSec: 26, maxSec: 56 },
  { id: '1_2m', labelVi: '1–2 phút', labelEn: '1–2 min', minSec: 65, maxSec: 118 },
  { id: '2_4m', labelVi: '2–4 phút', labelEn: '2–4 min', minSec: 150, maxSec: 238 },
  { id: '4_6m', labelVi: '4–6 phút', labelEn: '4–6 min', minSec: 252, maxSec: 356 },
  { id: '6_9m', labelVi: '6–9p (RPM)', labelEn: '6–9m (RPM)', minSec: 407, maxSec: 534 },
  { id: '9_12m', labelVi: '9–12 phút', labelEn: '9–12 min', minSec: 548, maxSec: 744 },
] as const;

export type PacingCurveKind = 'standard' | 'exponential_ramp' | 'emotional_breather';

export type TwistEngineId =
  | 'cosmic_tiny_anticlimax'
  | 'villain_bonus_level'
  | 'brik_disguise_sign_flip'
  | 'polaroid_heart_whiplash'
  | 'moon_overshoot_cactus';

export interface SignatureTwistEngine {
  id: TwistEngineId;
  labelVi: string;
  labelEn: string;
  finaleCaptionVi: (hero: string, villain: string) => string;
  finaleCaptionEn: (hero: string, villain: string) => string;
  narrationVi: (hero: string, villain: string) => string;
  narrationEn: (hero: string, villain: string) => string;
  endingCardVi: (hero: string, villain: string) => string;
  endingCardEn: (hero: string, villain: string) => string;
  revealProp: PropId;
}

export const SIGNATURE_TWIST_ENGINES: Readonly<Record<TwistEngineId, SignatureTwistEngine>> = {
  cosmic_tiny_anticlimax: {
    id: 'cosmic_tiny_anticlimax',
    labelVi: 'Nghịch lý Vũ Trụ → Siêu Nhỏ (99 HP / Mảnh Bánh)',
    labelEn: 'Cosmic to Tiny Anti-Climax (99 HP Mosquito / Last Crumb)',
    finaleCaptionVi: (h, v) => `CHỊU NỔI BIG BANG — NHƯNG 1 CON MUỖI ĐỐT ${h.toUpperCase()} CÒN 99 HP (${v.toUpperCase()} K.O.)!`,
    finaleCaptionEn: (h, v) => `TANKS BIG BANG — 1 TINY MOSQUITO DROPS ${h.toUpperCase()} TO 99 HP (${v.toUpperCase()} K.O.)!`,
    narrationVi: (h, v) =>
      `Sau khi vượt qua hố đen và vụ nổ Big Bang ở 100/100 HP, một cú châm tí hon bất ngờ khiến ${h} tụt đúng 1 HP còn ${v} vẫn ngã gục hài hước!`,
    narrationEn: (h, v) =>
      `After tanking black holes and the Big Bang unscathed, one absurdly tiny poke drops ${h} to 99 HP while ${v} still suffers comedic K.O.!`,
    endingCardVi: (h) => `${h.toUpperCase()} VẪN KHỎE RE ^^ — BÌNH LUẬN THỬ THÁCH TIẾP THEO!`,
    endingCardEn: (h) => `${h.toUpperCase()} IS STILL FINE ^^ — COMMENT NEXT TEST!`,
    revealProp: 'star_donut',
  },
  villain_bonus_level: {
    id: 'villain_bonus_level',
    labelVi: 'Trùm Cuối Hóa Màn Bonus 1 km/h',
    labelEn: 'Villain Becomes the 1 km/h Bonus Level',
    finaleCaptionVi: (_h, v) => `MÀN BONUS CUỐI: ${v.toUpperCase()} SAY XANH MẶT TRÊN NGỰA NHÚN 1 KM/H!`,
    finaleCaptionEn: (_h, v) => `BONUS FINALE: ${v.toUpperCase()} DIZZY GREEN ON 1 KM/H SPRING HORSE!`,
    narrationVi: (h, v) =>
      `Sau loạt thử thách xuyên Dải Ngân Hà, màn Bonus cuối cùng lại là chính ${v} say chóng mặt trên con ngựa nhún 1 km/h trong khi ${h} cười tươi!`,
    narrationEn: (h, v) =>
      `After conquering Milky Way tracks, the Bonus Finale stars ${v} turning dizzy green on a 1 km/h coin-op spring horse while ${h} grins!`,
    endingCardVi: (_h, v) => `MÀN BONUS: ${v.toUpperCase()} 1 KM/H — BÌNH LUẬN TRÒ CHƠI TIẾP THEO!`,
    endingCardEn: (_h, v) => `BONUS RIDE: ${v.toUpperCase()} 1 KM/H — COMMENT NEXT RIDE!`,
    revealProp: 'birthday_cake',
  },
  brik_disguise_sign_flip: {
    id: 'brik_disguise_sign_flip',
    labelVi: 'Robot Brik Lỗi Quét — Lật Biển Cấm Ngược',
    labelEn: 'Robot Brik Scanner Glitch — Rule Reversal Sign Flip',
    finaleCaptionVi: (h, v) => `BRIK BÁO LỖI 2 ${v.toUpperCase()} — ĐÁ ${v.toUpperCase()} RA NGOÀI, ĐỔI BIỂN "CẤM ${v.toUpperCase()}"!`,
    finaleCaptionEn: (h, v) => `BRIK SCANS TWO ${v.toUpperCase()}ES — KICKS REAL ${v.toUpperCase()} OUT & FLIPS SIGN!`,
    narrationVi: (h, v) =>
      `${h} cải trang thành chính ${v}, khiến màn hình LCD của Robot Brik quá tải, đá thẳng ${v} thật ra cửa và lật biển báo thành "CẤM ${v.toUpperCase()}"!`,
    narrationEn: (h, v) =>
      `${h} disguises as ${v} — Robot Brik's chest LCD glitches, boots the real ${v} outside, and flips the sign to "NO ${v.toUpperCase()}ES ALLOWED"!`,
    endingCardVi: (_h, v) => `BIỂN BÁO ĐÃ ĐỔI: CẤM ${v.toUpperCase()}! ĐĂNG KÝ XEM TẬP SAU!`,
    endingCardEn: (_h, v) => `SIGN FLIPPED: NO ${v.toUpperCase()}ES ALLOWED! SUBSCRIBE!`,
    revealProp: 'security_camera',
  },
  polaroid_heart_whiplash: {
    id: 'polaroid_heart_whiplash',
    labelVi: 'Phòng Trái Tim Ảnh Polaroid & Ghế Điều Khiển',
    labelEn: 'Polaroid Heart Room Whiplash & Control Throne',
    finaleCaptionVi: (h, v) => `PHÒNG TRÁI TIM ĐẦY ẢNH POLAROID CHỤP CHUNG — ${h.toUpperCase()} CHIẾM GHẾ ĐIỀU KHIỂN ${v.toUpperCase()}!`,
    finaleCaptionEn: (h, v) => `POLAROID HEART ROOM REVEAL — ${h.toUpperCase()} HIJACKS ${v.toUpperCase()}'S CONTROL THRONE!`,
    narrationVi: (h, v) =>
      `Đột nhập vào căn phòng sâu nhất, ${v} khựng lại trước tường ảnh Polaroid kỷ niệm chụp chung với ${h} — rồi ${h} chiếm ghế điều khiển bắt ${v} nhảy múa!`,
    narrationEn: (h, v) =>
      `Inside the deepest chamber, a glowing Heart Room full of cheerful Polaroid photos gives ${v} emotional whiplash before ${h} hijacks the control throne!`,
    endingCardVi: (_h, v) => `BÍ MẬT TRONG ĐẦU ${v.toUpperCase()} ĐÃ LỘ — BÌNH LUẬN TẬP TIẾP THEO!`,
    endingCardEn: (_h, v) => `${v.toUpperCase()}'S SECRET REVEALED — COMMENT NEXT EPISODE!`,
    revealProp: 'heart',
  },
  moon_overshoot_cactus: {
    id: 'moon_overshoot_cactus',
    labelVi: 'Vọt Lố Mặt Trăng — Cây Đậu Thần & Chậu Xương Rồng',
    labelEn: 'Moon Overshoot — Emerald Beanstalk & Potted Cactus Karma',
    finaleCaptionVi: (h, v) => `${h.toUpperCase()} VỌT LÊN MẶT TRĂNG TRƯỢT CÂY ĐẬU THẦN VỀ NHÀ — ${v.toUpperCase()} HÓA XƯƠNG RỒNG!`,
    finaleCaptionEn: (h, v) => `${h.toUpperCase()} OVERSHOOTS TO MOON, SLIDES BEANSTALK HOME — ${v.toUpperCase()} BECOMES CACTUS!`,
    narrationVi: (h, v) =>
      `Cú phản lực từ tâm Trái Đất bắn ${h} vọt lố tận Mặt Trăng! ${h} mọc cây đậu thần trượt êm ru về nhà và tưới ${v} thành chậu xương rồng cọc cằn!`,
    narrationEn: (h, v) =>
      `Launching from the core overshoots straight to the Moon — ${h} slides home down an emerald sprout-beanstalk and leaves ${v} potted as a grumpy cactus!`,
    endingCardVi: (h) => `${h.toUpperCase()} VỀ NHÀ AN TOÀN — ĐĂNG KÝ ĐỂ XEM HÀNH TRÌNH MỚI!`,
    endingCardEn: (h) => `${h.toUpperCase()} MADE IT HOME — SUBSCRIBE FOR THE NEXT ODYSSEY!`,
    revealProp: 'earth_globe',
  },
};

export interface BlueprintBeatSeed {
  titleVi: string;
  titleEn: string;
  captionVi: string;
  captionEn: string;
  scenery: SceneryTheme;
  prop: PropId;
  statLabel?: string;
}

export interface HarvestedStoryBlueprint {
  id: string;
  templateId: TemplateId;
  defaultFormat: VideoFormat;
  naturalDurationSec: number;
  pacingCurve: PacingCurveKind;
  twistId: TwistEngineId;
  matchPatterns: RegExp[];
  hookVi: string;
  hookEn: string;
  titleVi: string;
  titleEn: string;
  scenerySequence: readonly SceneryTheme[];
  beatSeeds: readonly BlueprintBeatSeed[];
  archetype?: StoryArchetype;
  loglineVi?: string;
  loglineEn?: string;
  ruleMechanic?: string;
  storyBeats?: readonly StoryBeatSpec[];
  companionIds?: readonly string[];
  sourceProvenance?: BlueprintProvenanceMetrics;
  ctaPromptEn?: string;
  ctaPromptVi?: string;
}

function escapeRegExpLiteral(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function sanitizeBeatCaption(raw: string): string {
  return raw
    .replace(/\s*\((?=[^)]*_)[a-z0-9_]+,\s*[a-z0-9_]+\)\.?/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function truncateHookAtWordBoundary(raw: string, maxLen = 56): string {
  const normalized = raw.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLen) return normalized;
  const window = normalized.slice(0, maxLen + 1);
  const lastSpace = window.lastIndexOf(' ');
  let cut =
    lastSpace >= Math.floor(maxLen * 0.4)
      ? window.slice(0, lastSpace).trim()
      : normalized.slice(0, maxLen).trim();
  cut = cut.replace(/[,;:\-–—]+$/g, '').trim();
  while (
    /\s+(?:to|the|a|an|of|in|on|at|for|from|with|and|or|is|are|was|were|be|he|she|it|every)$/i.test(cut) &&
    cut.length > 22
  ) {
    const idx = cut.lastIndexOf(' ');
    if (idx < 16) break;
    cut = cut.slice(0, idx).replace(/[,;:\-–—]+$/g, '').trim();
  }
  return cut;
}

function recoverTruncatedBlueprintHook(
  hookText: string,
  titleText: string,
  heroName: string,
  villainName: string,
): string {
  const cleanHook = hookText.replace(/\s+/g, ' ').trim();
  if (!cleanHook) return cleanHook;
  const cleanTitle = titleText
    .split('|')[0]!
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '')
    .replace(/\bPIP\b/g, heroName.toUpperCase())
    .replace(/\bVEX\b/g, villainName.toUpperCase())
    .replace(/\s+/g, ' ')
    .trim();
  if (
    cleanTitle.length > cleanHook.length &&
    cleanTitle.toLowerCase().startsWith(cleanHook.toLowerCase()) &&
    /[a-zA-Z0-9À-ỹ]/.test(cleanTitle[cleanHook.length] ?? '')
  ) {
    return cleanTitle;
  }
  return cleanHook;
}

export function crawledToHarvestedBlueprint(bp: CrawledStoryBlueprint): HarvestedStoryBlueprint {
  const kwGroup = bp.keywords
    .map((k) => k.trim().toLowerCase())
    .filter((k) => k.length >= 2)
    .slice(0, 14)
    .map(escapeRegExpLiteral);

  return {
    id: bp.id,
    templateId: bp.recommendedTemplate,
    defaultFormat: bp.format,
    naturalDurationSec: bp.naturalDurationSec,
    pacingCurve: bp.pacingCurve,
    twistId: bp.twistId,
    matchPatterns: kwGroup.length > 0 ? [new RegExp(`\\b(${kwGroup.join('|')})\\b`, 'i')] : [],
    hookVi: bp.hookBannerVi,
    hookEn: bp.hookBannerEn,
    titleVi: bp.titleVi,
    titleEn: bp.titleEn,
    scenerySequence: bp.scenerySequence,
    beatSeeds: bp.beats.map((b) => ({
      titleVi: b.titleVi,
      titleEn: b.titleEn,
      captionVi: sanitizeBeatCaption(b.visualActionVi),
      captionEn: sanitizeBeatCaption(b.visualActionEn),
      scenery: b.scenery,
      prop: b.props[0]?.propId ?? 'star_donut',
      statLabel: b.hudCue?.subBadge,
    })),
    archetype: bp.archetype,
    loglineVi: bp.loglineVi,
    loglineEn: bp.loglineEn,
    ruleMechanic: bp.ruleMechanic,
    storyBeats: bp.beats,
    companionIds: bp.companionIds,
    sourceProvenance: bp.sourceProvenance,
    ctaPromptEn: bp.ctaPromptEn,
    ctaPromptVi: bp.ctaPromptVi,
  };
}

export const HARVESTED_STORY_BLUEPRINTS: readonly HarvestedStoryBlueprint[] =
  ALL_STORY_BLUEPRINTS.map(crawledToHarvestedBlueprint);

const HARVESTED_BY_ID: ReadonlyMap<string, HarvestedStoryBlueprint> = new Map(
  HARVESTED_STORY_BLUEPRINTS.map((bp) => [bp.id, bp]),
);

const BLUEPRINT_STOPWORDS = new Set<string>([
  'pip', 'vex', 'brik', 'nova', 'the', 'and', 'for', 'from', 'with', 'into', 'onto',
  'over', 'past', 'save', 'mission', 'base', 'war', 'story', 'movie', 'epic', 'adventure',
  'world', 'worlds', 'can', 'how', 'what', 'why', 'where', 'when', 'that', 'this', 'his',
  'her', 'their', 'our', 'you', 'your', 'launches', 'head', 'heading', 'trapped', 'inside',
  'around', 'sneak', 'prank', 'cua', 'va', 'trong', 'qua', 'den', 'tu', 'voi', 'de', 'bi',
  'cho', 'la', 'mot', 'cac', 'nhung', 'nay', 'kia', 'sao', 'nao', 'cuoc', 'hanh', 'trinh',
  'phieu', 'luu', 'vung', 'dat', 'the', 'gioi', 'all', 'every', 'get', 'gets', 'only',
]);

const BLUEPRINT_SYNONYMS: Readonly<Record<string, readonly string[]>> = {
  bao_mat: ['vault', 'security', '12', 'laser'],
  ket_sat: ['vault', 'security', '12'],
  tia_laser: ['laser', 'scanner'],
  trong_luc: ['gravity'],
  dau_truong: ['battle', 'royale', 'arena', 'tournament'],
  cau_kinh: ['glass', 'bridge'],
  sinh_ton: ['survival', 'lives'],
  tien_hoa: ['evolution', 'tier'],
  giap: ['armor', 'upgrade'],
  vu_khi: ['weapons', 'upgrade'],
  sieu_boss: ['boss', 'bosses'],
  trum: ['boss', 'bosses'],
  nang_cap: ['upgrade', 'level'],
  trai_dat: ['earth', 'center'],
  tam_trai_dat: ['center', 'earth', 'core'],
  chon_song: ['buried', 'bury'],
  dung_nham: ['lava', 'magma', 'volcano'],
  nui_lua: ['volcano', 'lava'],
  dai_duong: ['ocean', 'sea'],
  ben_cang: ['harbor'],
  nam_cuc: ['ice', 'antarctica'],
  sa_mac: ['desert', 'pyramid'],
  vu_tru: ['space', 'universe', 'galaxy'],
  cua_bay: ['doors', 'trap', 'tower'],
  tang_thap: ['floors', 'tower', 'levels'],
};

function stemToken(w: string): string {
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && w.endsWith('es') && !w.endsWith('ses')) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

function tokenizeWords(raw: string): Set<string> {
  const folded = foldVietnamese(raw);
  const out = new Set<string>();
  for (const part of folded.split(/[^a-z0-9]+/)) {
    if (part.length >= 2) {
      out.add(part);
      out.add(stemToken(part));
    }
  }
  return out;
}

function extractSubstantiveTopicTokens(prompt: string): string[] {
  const folded = foldVietnamese(prompt);
  const rawParts = folded.split(/[^a-z0-9]+/).filter(Boolean);
  const tokens = new Set<string>();
  for (const part of rawParts) {
    if ((part.length >= 3 || /^\d{2,}$/.test(part)) && !BLUEPRINT_STOPWORDS.has(part)) {
      tokens.add(part);
    }
  }
  const underscored = folded.replace(/[^a-z0-9]+/g, '_');
  for (const [phrase, targets] of Object.entries(BLUEPRINT_SYNONYMS)) {
    const cleanPhrase = phrase.replace(/_/g, ' ');
    if (folded.includes(cleanPhrase) || underscored.includes(phrase)) {
      for (const t of targets) tokens.add(t);
    }
  }
  return Array.from(tokens);
}

interface BlueprintMatchScore {
  bp: CrawledStoryBlueprint;
  thematicScore: number;
  matchedTokens: number;
  titleHits: number;
}

function scoreBlueprintThematic(
  bp: CrawledStoryBlueprint,
  topicTokens: readonly string[],
): BlueprintMatchScore {
  const titleWords = tokenizeWords(`${bp.titleEn} ${bp.titleVi}`);
  const kwWords = tokenizeWords(`${bp.keywords.join(' ')} ${bp.scenerySequence.join(' ')}`);
  const bodyWords = tokenizeWords(
    `${bp.loglineEn} ${bp.loglineVi} ${bp.ruleMechanic} ${bp.beats
      .slice(0, 6)
      .map((b) => `${b.titleEn} ${b.titleVi}`)
      .join(' ')}`,
  );

  let titleHits = 0;
  let kwHits = 0;
  let bodyHits = 0;
  let matchedTokens = 0;

  for (const rawTok of topicTokens) {
    const tok = stemToken(rawTok);
    const inTitle = titleWords.has(rawTok) || titleWords.has(tok);
    const inKw = kwWords.has(rawTok) || kwWords.has(tok);
    const inBody = bodyWords.has(rawTok) || bodyWords.has(tok);
    if (inTitle) titleHits += 1;
    if (inKw) kwHits += 1;
    if (inBody) bodyHits += 1;
    if (inTitle || inKw || inBody) matchedTokens += 1;
  }

  return {
    bp,
    thematicScore: titleHits * 12 + kwHits * 6 + bodyHits * 3,
    matchedTokens,
    titleHits,
  };
}

export function matchHarvestedBlueprint(
  prompt: string,
  format?: VideoFormat,
  templateId?: TemplateId,
  blueprintId?: string,
  options?: { allowWeakFallbackForSpecializedTemplate?: boolean },
): HarvestedStoryBlueprint | null {
  if (blueprintId) {
    const exact = HARVESTED_BY_ID.get(blueprintId);
    if (exact) return exact;
    const crawled = getBlueprintById(blueprintId);
    if (crawled) return crawledToHarvestedBlueprint(crawled);
  }

  let targetTemplate = templateId;
  if (!targetTemplate) {
    const detected = detectTemplateWithConfidence(prompt);
    if (detected.score >= 4) {
      targetTemplate = detected.templateId;
    }
  }

  const topicTokens = extractSubstantiveTopicTokens(prompt);
  const basePool = findMatchingBlueprints(prompt, format, targetTemplate);
  const pool =
    targetTemplate
      ? basePool.filter((bp) => bp.recommendedTemplate === targetTemplate)
      : basePool;
  const searchPool = pool.length > 0 ? pool : basePool;
  if (searchPool.length === 0) return null;

  const scored = searchPool
    .map((bp) => scoreBlueprintThematic(bp, topicTokens))
    .sort((a, b) => {
      if (b.thematicScore !== a.thematicScore) return b.thematicScore - a.thematicScore;
      if (b.matchedTokens !== a.matchedTokens) return b.matchedTokens - a.matchedTokens;
      return b.bp.sourceProvenance.observedViews - a.bp.sourceProvenance.observedViews;
    });

  const best = scored[0];
  if (!best) return null;

  if (!targetTemplate) {
    // Auto mode without strong template detection: require genuine strong thematic alignment
    // so single weak words ("deep", "peppers", "moon") never hijack into T6 or unrelated blueprints.
    if (best.matchedTokens < 3 || (best.titleHits < 2 && best.thematicScore < 30)) {
      return null;
    }
    return HARVESTED_BY_ID.get(best.bp.id) ?? crawledToHarvestedBlueprint(best.bp);
  }

  if (targetTemplate === 'T9_LongStoryAdventureMovie') {
    // Explicit/detected T9: only adopt a harvested T9 blueprint if >=2 substantive tokens genuinely align.
    if (best.matchedTokens < 2 || (best.titleHits < 1 && best.thematicScore < 18)) {
      return null;
    }
    return HARVESTED_BY_ID.get(best.bp.id) ?? crawledToHarvestedBlueprint(best.bp);
  }

  // Specialized templates (T4-T8, T10, T1-T3): allow strong thematic matches or optional structural fallback
  if (best.matchedTokens >= 2 || best.thematicScore >= 12 || options?.allowWeakFallbackForSpecializedTemplate) {
    return HARVESTED_BY_ID.get(best.bp.id) ?? crawledToHarvestedBlueprint(best.bp);
  }
  return null;
}

export interface DirectorCompileRequest extends Omit<PromptDirectorRequest, 'durationSec' | 'format'> {
  durationSec?: number;
  durationRange?: DurationRange;
  format?: VideoFormat;
  blueprintId?: string;
}

export type LongFormDirectorRequest = DirectorCompileRequest;
export type CompiledDirectorResult = PromptDirectorResult;

export interface StoryPairBeatMapEntry {
  beatId: string;
  title: string;
  phase: StoryBeatSpec['phase'];
  scenery: SceneryTheme;
  longTimeRangeSec: [number, number];
  shortsTimeRangeSec: [number, number];
}

export interface CompiledStoryPairResult {
  sharedStoryId: string;
  blueprintId: string;
  shortsBlueprintId: string;
  longForm: CompiledDirectorResult;
  shorts: CompiledDirectorResult;
  beatMap: StoryPairBeatMapEntry[];
}

export interface PromptDirectorChapterPreview {
  index: number;
  timeSec: number;
  timestamp: string;
  title: string;
  scenery?: SceneryTheme;
}

export interface PromptDirectorSummary {
  templateId: TemplateId;
  durationSec: number;
  formattedDuration: string;
  fps: 30 | 60;
  language: 'vi' | 'en';
  estimatedChapters: number;
  sceneries: SceneryTheme[];
  chapters: PromptDirectorChapterPreview[];
  blueprintId?: string;
  twistId?: TwistEngineId;
}

export interface PromptDirectorResult {
  config: EpisodeConfig;
  summary: PromptDirectorSummary;
}

export type StoryPhase =
  | 'cold_open_hook'
  | 'rising_obstacle'
  | 'midpoint_gag_cctv'
  | 'penultimate_twist'
  | 'climax_reveal';

export interface StoryPhaseBlueprint {
  phase: StoryPhase;
  actPrefixVi: readonly string[];
  actPrefixEn: readonly string[];
  openingAction: T9StoryBeat['action'];
  conflictAction: T9StoryBeat['action'];
  counterAction: T9StoryBeat['action'];
  payoffAction: T9StoryBeat['action'];
  bgmMood: BgmMood;
  cameraPeakZoom: number;
  shakeIntensity: number;
}

export const STORY_ARC_BLUEPRINTS: Readonly<Record<StoryPhase, StoryPhaseBlueprint>> = {
  cold_open_hook: {
    phase: 'cold_open_hook',
    actPrefixVi: ['Mở Màn Chấn Động', 'Cú Lừa Khởi Đầu', 'Bắt Đầu Hành Trình'],
    actPrefixEn: ['Cold Open Chaos', 'The Bait & Hook', 'Adventure Begins'],
    openingAction: 'travel',
    conflictAction: 'sneak',
    counterAction: 'trap_dodge',
    payoffAction: 'chase',
    bgmMood: 'playful',
    cameraPeakZoom: 1.12,
    shakeIntensity: 6,
  },
  rising_obstacle: {
    phase: 'rising_obstacle',
    actPrefixVi: ['Bẫy Liên Hoàn Tại', 'Cuộc Rượt Đuổi Ở', 'Đột Kích Xuyên', 'Màn Cải Trang Tại'],
    actPrefixEn: ['Trap Gauntlet at', 'High-Speed Chase in', 'Sneak Raid Through', 'Disguise Hijinks at'],
    openingAction: 'sneak',
    conflictAction: 'trap_dodge',
    counterAction: 'disguise',
    payoffAction: 'travel',
    bgmMood: 'scheming',
    cameraPeakZoom: 1.15,
    shakeIntensity: 8,
  },
  midpoint_gag_cctv: {
    phase: 'midpoint_gag_cctv',
    actPrefixVi: ['Pha Thoát Hiểm Hài Hước Ở', 'Gậy Ông Đập Lưng Ông Tại', 'Camera Bắt Trọn Cú Lừa Ở'],
    actPrefixEn: ['Hilarious Near-Miss at', 'CCTV Panic Backfire in', 'Accidental Genius Gag at'],
    openingAction: 'disguise',
    conflictAction: 'argument',
    counterAction: 'teamwork',
    payoffAction: 'celebrate',
    bgmMood: 'playful',
    cameraPeakZoom: 1.2,
    shakeIntensity: 10,
  },
  penultimate_twist: {
    phase: 'penultimate_twist',
    actPrefixVi: ['Cú Lật Kèo Nguy Hiểm Tại', 'Siêu Bẫy Khẩn Cấp Ở', 'Bức Tường Cuối Cùng Tại'],
    actPrefixEn: ['Darkest Hour Trap at', 'Emergency Overdrive in', 'The Impossible Wall at'],
    openingAction: 'chase',
    conflictAction: 'climax_clash',
    counterAction: 'teamwork',
    payoffAction: 'trap_dodge',
    bgmMood: 'intense',
    cameraPeakZoom: 1.24,
    shakeIntensity: 13,
  },
  climax_reveal: {
    phase: 'climax_reveal',
    actPrefixVi: ['Đại Chiến Cuối & Kho Báu Bí Mật', 'Cao Trào Phản Đòn & Bí Mật Vỡ Lở'],
    actPrefixEn: ['Grand Climax & Secret Reveal', 'Ultimate Karma Showdown'],
    openingAction: 'sneak',
    conflictAction: 'climax_clash',
    counterAction: 'climax_clash',
    payoffAction: 'celebrate',
    bgmMood: 'karma',
    cameraPeakZoom: 1.26,
    shakeIntensity: 16,
  },
};

const SCENERY_META_MAP: ReadonlyMap<SceneryTheme, { labelVi: string; labelEn: string }> = new Map(
  SCENERY_THEME_CATALOG.map((item) => [item.id, { labelVi: item.labelVi, labelEn: item.labelEn }]),
);

const VI_DIACRITIC_RE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
const VI_WORD_RE =
  /\b(phut|cua|thap|tang|hanh trinh|phieu luu|cau chuyen|vong quanh|the gioi|dai chien|ket sat|dau truong|trum|nang cap|vu khi|bao mat|mang|sinh ton|kich thuoc|vu tru|sa mac|nui lua|nam cuc|kho bau|lang que|ben cang|me cung|quai vat|dot nhap|vung dat)\b/i;

export function foldVietnamese(raw: string): string {
  return raw
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function sanitizeOriginalIpText(raw: string): string {
  if (!raw) return '';
  let text = raw;

  // Strip raw URLs & competitor social handles / hashtags
  text = text.replace(/https?:\/\/[^\s)]+/gi, '');
  text = text.replace(/\b(?:www\.)?(?:youtube\.com|youtu\.be)\/[^\s)]*/gi, '');
  text = text.replace(/@seedp\w*\b/gi, '');
  text = text.replace(/#(?:seed\w*|kevin\w*|nokia\w*|minecraft\w*)\b/gi, '');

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
    [/\b(is|am|was|just|still)\s+a\s+seed\b/g, '$1 a sprout'],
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
    [/\bKevin\b/g, 'Vex'],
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

  // Defense-in-depth for derivative/compound/underscored remnants
  text = text.replace(/seedp[a-z0-9_]*/gi, 'BallVerse');
  text = text.replace(/kevin[a-z0-9_]*/gi, 'Vex');
  text = text.replace(/nokia[a-z0-9_]*/gi, 'Brik');
  text = text.replace(/(?<![a-zA-Z])seeds(?![a-zA-Z])/gi, 'Pips');
  text = text.replace(/(?<![a-zA-Z])seed(?![a-zA-Z])/gi, 'Pip');

  return text
    .replace(/[ \t]+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function detectLanguageFromPrompt(prompt: string): 'vi' | 'en' {
  if (VI_DIACRITIC_RE.test(prompt)) return 'vi';
  if (VI_WORD_RE.test(foldVietnamese(prompt))) return 'vi';
  return 'en';
}

interface TemplateRule {
  templateId: TemplateId;
  strongFolded: RegExp[];
  softRaw: RegExp[];
  softFolded: RegExp[];
}

const TEMPLATE_DETECTION_RULES: readonly TemplateRule[] = [
  {
    templateId: 'T7_Long100DoorsEscape',
    strongFolded: [
      /\b\d+\s*(cua|doors?|tang|floors?|rooms?)\b/,
      /\b(cua bay|phong bay|thap bao mat|tang thap|vuot tang|vuot cua|trap tower|100 doors|escape tower|me cung)\b/,
    ],
    softRaw: [/\b(cửa|tầng|thoát hiểm|phòng bẫy)\b/u, /(?<!kim tự )\btháp\b/u],
    softFolded: [/\b(doors?|escape|maze|thoat hiem|trap room)\b/],
  },
  {
    templateId: 'T8_LongEvolutionTournament',
    strongFolded: [
      /\b(dau truong|battle royale|vong loai|loai tru|giai dau|tournament|elimination|glass bridge|cau kinh|squid)\b/,
    ],
    softRaw: [/\b(sinh tồn|tranh tài|vô địch)\b/u],
    softFolded: [/\b(sinh ton|arena|tranh tai|vo dich|champion|survival game)\b/],
  },
  {
    templateId: 'T10_LongVsBossRush',
    strongFolded: [
      /\b(boss rush|danh boss|dai chien.*boss|sieu boss|nang cap vu khi|boss fight|vs\s*\d*\s*boss)\b/,
    ],
    softRaw: [/\b(trùm|nâng cấp|chiến đấu|quái vật|vũ khí)\b/u],
    softFolded: [/\b(boss|nang cap|upgrade|chien dau|quai vat|vu khi|monster|titan)\b/],
  },
  {
    templateId: 'T5_Long12StagesHeist',
    strongFolded: [
      /\b(ket sat|dot nhap|heist|12 cap do|12 stages|12 levels|security vault|pha khoa|trom donut)\b/,
    ],
    softRaw: [/\b(bảo mật|trộm|két)\b/u],
    softFolded: [/\b(vault|bao mat|security|steal|camera)\b/],
  },
  {
    templateId: 'T4_Long10LivesGauntlet',
    strongFolded: [/\b(10 mang|10 lives|gauntlet|thu thach.*mang|hanh tinh.*trong luc|planet gravity)\b/],
    softRaw: [/\b(mạng|hành tinh|trọng lực)\b/u],
    softFolded: [/\b(lives|hanh tinh|trong luc|gravity|planet)\b/],
  },
  {
    templateId: 'T6_LongSizeComparison',
    strongFolded: [
      /\b(kich thuoc|size comparison|an ca the gioi|eat everything|vo cuc|infinity|nuot chung|tu nho den lon)\b/,
    ],
    softRaw: [/\b(kích thước|vô cực|đa vũ trụ)\b/u],
    softFolded: [/\b(size|khong lo hoa|micro|multiverse|da vu tru)\b/],
  },
  {
    templateId: 'T1_ShortsPhysicsNote',
    strongFolded: [/\b(physics note|grow on miss|long xoay|cage shatter|music bounce)\b/],
    softRaw: [/\b(nốt nhạc)\b/u],
    softFolded: [/\b(cage|not nhac|pentatonic)\b/],
  },
  {
    templateId: 'T2_ShortsMultiplier',
    strongFolded: [/\b(nhan doi|multiply|every hit|1,000,000|cat doi)\b/],
    softRaw: [],
    softFolded: [/\b(x2|x3|slice)\b/],
  },
  {
    templateId: 'T3_ShortsDrama3Part',
    strongFolded: [/\b(drama|part 1|part 2|part 3|phan 1|phan 2|phan 3|duoi ra khoi nha|kicked out)\b/],
    softRaw: [/\b(bi kịch)\b/u],
    softFolded: [/\b(bi kich|rainy street|moved out)\b/],
  },
];

export function detectTemplateWithConfidence(prompt: string): { templateId: TemplateId; score: number } {
  const lowerRaw = prompt.toLowerCase();
  const folded = foldVietnamese(prompt);
  let bestTemplate: TemplateId = 'T9_LongStoryAdventureMovie';
  let bestScore = 0;

  for (const rule of TEMPLATE_DETECTION_RULES) {
    let score = 0;
    for (const re of rule.strongFolded) {
      if (re.test(folded)) score += 5;
    }
    for (const re of rule.softRaw) {
      if (re.test(lowerRaw)) score += 2;
    }
    for (const re of rule.softFolded) {
      if (re.test(folded)) score += 2;
    }
    if (score > bestScore) {
      bestScore = score;
      bestTemplate = rule.templateId;
    }
  }

  // Narrative/adventure keywords reinforce T9 when competing with weak soft matches
  const storyBoost =
    /\b(hanh trinh|phieu luu|cau chuyen|phim|vong quanh the gioi|vung dat|adventure|story|movie|journey|world tour|odyssey)\b/.test(
      folded,
    )
      ? 4
      : 0;
  if (storyBoost >= bestScore) {
    return { templateId: 'T9_LongStoryAdventureMovie', score: Math.max(storyBoost, bestScore) };
  }

  return { templateId: bestTemplate, score: bestScore };
}

export function detectTemplateFromPrompt(prompt: string): TemplateId {
  return detectTemplateWithConfidence(prompt).templateId;
}

const SCENERY_KEYWORDS: ReadonlyArray<{ theme: SceneryTheme; rawPatterns: RegExp[]; foldedPatterns: RegExp[] }> = [
  {
    theme: 'sunny_village',
    rawPatterns: [/\b(làng quê|làng|ngôi nhà|cánh đồng|công viên|khu vườn)\b/u],
    foldedPatterns: [/\b(lang que|ngoi nha|dong co|cong vien|khu vuon|village|meadow|sunny|park|farm|garden|backyard|lawn|patio)\b/],
  },
  {
    theme: 'night_yard',
    rawPatterns: [/\b(đêm|sân vườn)\b/u],
    foldedPatterns: [/\b(ban dem|dem trang|san vuon|night|yard|midnight)\b/],
  },
  {
    theme: 'desert_pyramids',
    rawPatterns: [/\b(sa mạc|kim tự tháp|ai cập)\b/u],
    foldedPatterns: [/\b(sa mac|kim tu thap|ai cap|desert|pyramid|egypt|dune|sand)\b/],
  },
  {
    theme: 'ocean_harbor',
    rawPatterns: [/\b(biển|đại dương|bến cảng|cảng|hòn đảo|đảo)\b/u],
    foldedPatterns: [/\b(bien|dai duong|ben cang|hon dao|ocean|sea|harbor|port|island|beach)\b/],
  },
  {
    theme: 'antarctica_ice',
    rawPatterns: [/\b(băng|tuyết|nam cực|bắc cực|đóng băng)\b/u],
    foldedPatterns: [/\b(bang gia|bang tuyet|nam cuc|bac cuc|dong bang|ice|snow|antarctica|glacier|frozen|arctic)\b/],
  },
  {
    theme: 'volcano_lava',
    rawPatterns: [/\b(núi lửa|dung nham|nham thạch)\b/u],
    foldedPatterns: [/\b(nui lua|dung nham|nham thach|hoa diem|volcano|lava|magma|molten|inferno)\b/],
  },
  {
    theme: 'neon_cyber_city',
    rawPatterns: [/\b(thành phố|tương lai|đô thị)\b/u],
    foldedPatterns: [/\b(thanh pho|cyber|tuong lai|neon|do thi|city|cyberpunk|future|metropolis|tokyo)\b/],
  },
  {
    theme: 'deep_space_glass',
    rawPatterns: [/\b(vũ trụ|không gian|thiên hà|ngân hà|ngôi sao|hành tinh|mặt trăng)\b/u],
    foldedPatterns: [/\b(vu tru|khong gian|thien ha|ngan ha|ngoi sao|mat trang|space|lunar|moon|crater|galaxy|cosmos|nebula|planet|starfield|astronaut)\b/],
  },
  {
    theme: 'ancient_temple',
    rawPatterns: [/\b(đền|cổ đại|khu rừng|rừng|tàn tích)\b/u],
    foldedPatterns: [/\b(den co|den da|co dai|khu rung|tan tich|temple|ancient|jungle|ruins|forest)\b/],
  },
  {
    theme: 'laser_lab',
    rawPatterns: [/\b(phòng thí nghiệm|khoa học)\b/u],
    foldedPatterns: [/\b(phong thi nghiem|laser|khoa hoc|robot|lab|laboratory|tech|science)\b/],
  },
  {
    theme: 'gravity_chamber',
    rawPatterns: [/\b(trọng lực|không trọng lực)\b/u],
    foldedPatterns: [/\b(trong luc|khong trong luc|gravity|zero-g|anti-gravity|chamber)\b/],
  },
  {
    theme: 'furnace_boiler',
    rawPatterns: [/\b(lò lửa|lò hơi|nhà máy|áp suất)\b/u],
    foldedPatterns: [/\b(lo lua|lo hoi|nha may|ap suat|furnace|boiler|factory|fire pit|steam)\b/],
  },
  {
    theme: 'treasure_vault',
    rawPatterns: [/\b(kho báu|vàng|kim cương|châu báu)\b/u],
    foldedPatterns: [/\b(kho bau|kim cuong|chau bau|treasure|gold|diamond|gem|riches)\b/],
  },
  {
    theme: 'concrete_vault',
    rawPatterns: [/\b(hầm|két sắt|bê tông|nhà ngục|tầng tháp|tháp bảo mật)\b/u],
    foldedPatterns: [/\b(ket sat|be tong|nha nguc|vault|bunker|concrete|prison|security|tower|tang thap|thap bao mat|thap bay)\b/],
  },
];

const CURATED_ARCS: Readonly<Record<TemplateId, readonly SceneryTheme[]>> = {
  T1_ShortsPhysicsNote: ['neon_cyber_city', 'deep_space_glass', 'laser_lab'],
  T2_ShortsMultiplier: ['laser_lab', 'furnace_boiler', 'volcano_lava', 'deep_space_glass'],
  T3_ShortsDrama3Part: ['sunny_village', 'night_yard', 'ocean_harbor', 'treasure_vault'],
  T4_Long10LivesGauntlet: [
    'deep_space_glass',
    'desert_pyramids',
    'volcano_lava',
    'antarctica_ice',
    'gravity_chamber',
    'laser_lab',
    'furnace_boiler',
    'neon_cyber_city',
  ],
  T5_Long12StagesHeist: [
    'concrete_vault',
    'laser_lab',
    'gravity_chamber',
    'furnace_boiler',
    'neon_cyber_city',
    'ancient_temple',
    'antarctica_ice',
    'treasure_vault',
  ],
  T6_LongSizeComparison: [
    'sunny_village',
    'ocean_harbor',
    'neon_cyber_city',
    'volcano_lava',
    'deep_space_glass',
  ],
  T7_Long100DoorsEscape: [
    'concrete_vault',
    'laser_lab',
    'gravity_chamber',
    'furnace_boiler',
    'neon_cyber_city',
    'antarctica_ice',
    'ancient_temple',
    'volcano_lava',
    'deep_space_glass',
    'treasure_vault',
  ],
  T8_LongEvolutionTournament: [
    'neon_cyber_city',
    'ocean_harbor',
    'desert_pyramids',
    'antarctica_ice',
    'volcano_lava',
    'gravity_chamber',
    'laser_lab',
    'deep_space_glass',
  ],
  T9_LongStoryAdventureMovie: [
    'sunny_village',
    'ocean_harbor',
    'desert_pyramids',
    'ancient_temple',
    'antarctica_ice',
    'volcano_lava',
    'neon_cyber_city',
    'deep_space_glass',
    'laser_lab',
    'treasure_vault',
    'night_yard',
    'gravity_chamber',
    'furnace_boiler',
    'concrete_vault',
  ],
  T10_LongVsBossRush: [
    'night_yard',
    'ancient_temple',
    'desert_pyramids',
    'antarctica_ice',
    'furnace_boiler',
    'volcano_lava',
    'neon_cyber_city',
    'gravity_chamber',
    'laser_lab',
    'deep_space_glass',
    'treasure_vault',
  ],
};

export function extractExplicitPromptSceneries(prompt: string): SceneryTheme[] {
  const lowerRaw = prompt.toLowerCase();
  const folded = foldVietnamese(prompt);
  const found: Array<{ theme: SceneryTheme; pos: number }> = [];

  for (const entry of SCENERY_KEYWORDS) {
    let earliest = Infinity;
    for (const re of entry.rawPatterns) {
      const m = re.exec(lowerRaw);
      if (m && m.index < earliest) {
        earliest = m.index;
      }
    }
    for (const re of entry.foldedPatterns) {
      const m = re.exec(folded);
      if (m && m.index < earliest) {
        earliest = m.index;
      }
    }
    if (earliest < Infinity) {
      found.push({ theme: entry.theme, pos: earliest });
    }
  }

  found.sort((a, b) => a.pos - b.pos);
  const ordered: SceneryTheme[] = [];
  for (const item of found) {
    if (!ordered.includes(item.theme)) {
      ordered.push(item.theme);
    }
  }
  return ordered;
}

export function extractSceneriesFromPrompt(
  prompt: string,
  targetCount: number,
  rng: SeededRandom,
  preferred?: SceneryTheme | 'auto',
  templateId: TemplateId = 'T9_LongStoryAdventureMovie',
): SceneryTheme[] {
  const ordered: SceneryTheme[] = [];

  if (preferred && preferred !== 'auto' && SCENERY_THEMES.includes(preferred)) {
    ordered.push(preferred);
  }
  for (const theme of extractExplicitPromptSceneries(prompt)) {
    if (!ordered.includes(theme)) {
      ordered.push(theme);
    }
  }

  const foldedPrompt = foldVietnamese(prompt);
  const isSpaceFocused =
    /\b(deep space|lunar|crater|moon base|space rescue|astronaut|spacecraft)\b/.test(foldedPrompt) &&
    !/\b(desert|ocean|village|antarctica|jungle|sa mac|bien|nam cuc)\b/.test(foldedPrompt);
  const isGardenFocused =
    /\b(garden|cozy|prank|backyard|lawn|patio|khu vuon)\b/.test(foldedPrompt) &&
    !/\b(space|lunar|volcano|ocean|antarctica|sa mac|vu tru|nui lua)\b/.test(foldedPrompt);
  const isCoreFocused =
    /\b(underground|drill|shaft|molten|lava core|core)\b/.test(foldedPrompt) &&
    !/\b(ocean|desert|space|lunar)\b/.test(foldedPrompt);

  const fallbackArc: readonly SceneryTheme[] = isSpaceFocused
    ? ['deep_space_glass', 'gravity_chamber', 'laser_lab', 'neon_cyber_city', 'concrete_vault']
    : isGardenFocused
      ? ['sunny_village', 'night_yard', 'ancient_temple', 'treasure_vault', 'desert_pyramids']
      : isCoreFocused
        ? ['concrete_vault', 'ancient_temple', 'treasure_vault', 'furnace_boiler', 'volcano_lava']
        : (CURATED_ARCS[templateId] ?? SCENERY_THEMES);

  const fillCandidates: SceneryTheme[] = [];
  for (const t of fallbackArc) {
    if (!ordered.includes(t)) fillCandidates.push(t);
  }
  if (!isSpaceFocused && !isGardenFocused) {
    for (const t of SCENERY_THEMES) {
      if (!ordered.includes(t) && !fillCandidates.includes(t)) fillCandidates.push(t);
    }
  }

  if (!isSpaceFocused && !isGardenFocused && fillCandidates.length > 2 && rng.chance(0.5)) {
    const swapIdx = rng.int(0, Math.min(3, fillCandidates.length - 1));
    const tmp = fillCandidates[0]!;
    fillCandidates[0] = fillCandidates[swapIdx]!;
    fillCandidates[swapIdx] = tmp;
  }

  const pool = [...ordered, ...fillCandidates];
  const result: SceneryTheme[] = [];
  for (let i = 0; i < Math.max(1, targetCount); i += 1) {
    let chosen: SceneryTheme;
    if (i < pool.length) {
      chosen = pool[i]!;
    } else {
      chosen = pool[i % pool.length]!;
    }
    const prev = result[result.length - 1];
    if (prev && chosen === prev) {
      chosen = pool[(pool.indexOf(chosen) + 1) % pool.length]!;
    }
    result.push(chosen);
  }
  return result;
}

function pickNonRepeatingScenery(
  desired: SceneryTheme,
  prev: SceneryTheme | undefined,
  fallbackPool: readonly SceneryTheme[],
): SceneryTheme {
  if (!prev || desired !== prev) return desired;
  for (const cand of fallbackPool) {
    if (cand !== prev) return cand;
  }
  return desired === 'deep_space_glass' ? 'treasure_vault' : 'deep_space_glass';
}

function extractExplicitSegmentCount(prompt: string): { count: number | null; labelTotal: number | null } {
  const folded = foldVietnamese(prompt);
  const re =
    /\b(\d{1,3})\s*(?:vung dat|tang thap|tang|cua|phong|boss|trum|vong|man|cap do|giai doan|chuong|hoi|acts?|chapters?|rooms?|doors?|floors?|stages?|levels?|rounds?|bosses|worlds?|biomes?|lands?)\b/i;
  const match = re.exec(folded);
  if (!match) return { count: null, labelTotal: null };
  const n = Number(match[1]);
  if (!Number.isFinite(n) || n < 3) return { count: null, labelTotal: null };
  if (n <= 24) return { count: n, labelTotal: n };
  return { count: null, labelTotal: Math.min(999, n) };
}

function computeChapterCount(durationSec: number, minCount = 4, maxCount = 20): number {
  let target: number;
  if (durationSec <= 45) {
    target = 4;
  } else if (durationSec <= 90) {
    target = 5;
  } else if (durationSec <= 150) {
    target = 7;
  } else if (durationSec <= 220) {
    target = 9;
  } else if (durationSec <= 360) {
    target = Math.round(durationSec / 24);
  } else if (durationSec <= 540) {
    target = Math.round(durationSec / 28);
  } else {
    target = Math.round(durationSec / 34);
  }
  return Math.max(minCount, Math.min(maxCount, target));
}

function enforceZeroRoundMinute(sec: number, minSec: number, maxSec: number, rng: SeededRandom): number {
  let out = Math.max(minSec, Math.min(maxSec, Math.round(sec)));
  if (maxSec <= minSec) return out;
  // Zero-Round-Minute Law: real viral videos never land on :00 (and rarely :30)
  const needsNudge = out % 60 === 0 || (maxSec - minSec >= 24 && out % 30 === 0);
  if (needsNudge) {
    const offsets = [7, -9, 13, -11, 4, -6, 17, -14, 3, -3, 1, -1];
    const startIdx = rng.int(0, 5);
    for (let k = 0; k < offsets.length; k += 1) {
      const delta = offsets[(startIdx + k) % offsets.length]!;
      const cand = out + delta;
      if (cand >= minSec && cand <= maxSec && cand % 60 !== 0) {
        out = cand;
        break;
      }
    }
  }
  return out;
}

function resolveOrganicDuration(
  req: DirectorCompileRequest,
  explicitCount: number | null,
  blueprint: HarvestedStoryBlueprint | null,
  rng: SeededRandom,
): { durationSec: number; segmentCount: number } {
  if (req.durationRange) {
    const minSec = Math.max(15, Math.min(900, Math.round(req.durationRange.minSec)));
    const maxSec = Math.max(minSec, Math.min(900, Math.round(req.durationRange.maxSec)));

    // 1. If a harvested blueprint's natural duration lies inside [minSec, maxSec], gravitate organically around it
    let targetCenter = (minSec + maxSec) * 0.5;
    if (blueprint && blueprint.naturalDurationSec >= minSec && blueprint.naturalDurationSec <= maxSec) {
      targetCenter = blueprint.naturalDurationSec + rng.int(-14, 14);
    } else if (minSec >= 360 && maxSec >= 510 && maxSec <= 545) {
      // Mid-roll RPM sweet spot (8:02–8:54, median 8:09 = 489s)
      targetCenter = rng.int(482, Math.min(maxSec, 534));
    } else if (minSec >= 20 && maxSec <= 60) {
      // Viral Shorts sweet spot (median ~43s, 34s–54s)
      targetCenter = rng.int(Math.max(minSec, 34), Math.min(maxSec, 54));
    }

    const segmentCount = explicitCount ?? computeChapterCount(targetCenter, 4, 22);
    // Synthesize natural chapter lengths (Intro ~15-20s, Middle ~24-36s, Finale +35%)
    const avgTarget = targetCenter / Math.max(1, segmentCount);
    let rawSum = 0;
    for (let i = 0; i < segmentCount; i += 1) {
      const phaseFactor = i === 0 ? 0.65 : i === segmentCount - 1 ? 1.35 : rng.range(0.88, 1.14);
      rawSum += Math.max(4, Math.round(avgTarget * phaseFactor + rng.range(-2.2, 2.2)));
    }
    const naturalSec = enforceZeroRoundMinute(rawSum, minSec, maxSec, rng);
    return { durationSec: naturalSec, segmentCount };
  }

  const exactSec = Math.max(
    15,
    Math.min(900, Math.round(typeof req.durationSec === 'number' && Number.isFinite(req.durationSec) ? req.durationSec : 180)),
  );
  const segmentCount = explicitCount ?? computeChapterCount(exactSec, 4, 22);
  return { durationSec: exactSec, segmentCount };
}

function distributeOrganicDurations(
  totalSec: number,
  count: number,
  rng: SeededRandom,
  finaleBoost = 1.35,
  pacingCurve: PacingCurveKind = 'standard',
): number[] {
  if (count <= 1) return [totalSec];
  const weights: number[] = [];

  if (pacingCurve === 'exponential_ramp') {
    // Roguelite Boss Rush pacing: Run 1 fast fail -> Final Run epic sweep (17s -> 84s ratio)
    for (let i = 0; i < count; i += 1) {
      const t = i / Math.max(1, count - 1);
      const ramp = 0.48 + Math.pow(t, 1.35) * 1.2;
      weights.push(Math.max(0.38, ramp * rng.range(0.92, 1.08)));
    }
  } else if (pacingCurve === 'emotional_breather') {
    // Narrative Heist / Mind Palace pacing: action rooms crisp, Memory & Secret rooms + Finale expanded
    const memIdx = Math.floor(count * 0.58);
    const secIdx = Math.max(memIdx + 1, Math.floor(count * 0.8));
    for (let i = 0; i < count; i += 1) {
      let base = 0.92;
      if (i === 0) base = 0.76;
      else if (i === count - 1) base = Math.max(1.42, finaleBoost);
      else if (i === memIdx || i === secIdx) base = 1.38;
      weights.push(Math.max(0.5, base * rng.range(0.9, 1.1)));
    }
  } else {
    // Harvested 416-chapter standard ratio: Intro ~15-20s (0.62x), Middle ~24-36s (1.0x), Finale +35% (1.35x)
    const midpointIdx = Math.floor(count * 0.5);
    for (let i = 0; i < count; i += 1) {
      let base: number;
      if (i === 0) base = 0.64; // Snappy 15-20s cold open hook
      else if (i === count - 1) base = Math.max(1.35, finaleBoost); // +35% longer finale for twist payoff
      else if (i === midpointIdx) base = 1.1; // Midpoint gag + CCTV reaction beat
      else if (i === count - 2) base = 1.12; // Penultimate darkest-hour twist
      else base = 1.0;
      weights.push(Math.max(0.48, base * rng.range(0.88, 1.13)));
    }
  }

  const weightSum = weights.reduce((a, b) => a + b, 0);
  const durations = weights.map((w) => Math.max(3, Math.round((totalSec * w) / weightSum)));
  const sum = durations.reduce((a, b) => a + b, 0);
  const diff = totalSec - sum;
  durations[durations.length - 1] = Math.max(3, durations[durations.length - 1]! + diff);
  return durations;
}

interface SelectedBlueprintBeat {
  seed: BlueprintBeatSeed;
  spec?: StoryBeatSpec;
  repeated: boolean;
}

function resolveBlueprintBeatIndex(seedCount: number, index: number, total: number): { seedIdx: number; repeated: boolean } {
  if (seedCount <= 1 || index === 0) return { seedIdx: 0, repeated: false };
  if (index >= total - 1) return { seedIdx: seedCount - 1, repeated: false };

  if (total <= seedCount) {
    // Strictly monotonic mapping across [0 .. seedCount - 1] so no beats are skipped
    const minIdx = index;
    const maxIdx = seedCount - 1 - (total - 1 - index);
    const raw = Math.round((index / Math.max(1, total - 1)) * (seedCount - 1));
    return { seedIdx: Math.max(minIdx, Math.min(maxIdx, raw)), repeated: false };
  }

  // total > seedCount: cycle middle beats smoothly so every segment has a real StoryBeatSpec
  if (seedCount <= 2) {
    return { seedIdx: index % seedCount, repeated: index >= seedCount };
  }
  const midLen = seedCount - 2;
  const cyclePos = index - 1;
  return {
    seedIdx: 1 + (cyclePos % midLen),
    repeated: cyclePos >= midLen,
  };
}

function selectBlueprintBeatWithSpec(
  blueprint: HarvestedStoryBlueprint | null,
  index: number,
  total: number,
): SelectedBlueprintBeat | null {
  if (!blueprint || blueprint.beatSeeds.length === 0) return null;
  const { seedIdx, repeated } = resolveBlueprintBeatIndex(blueprint.beatSeeds.length, index, total);
  const seed = blueprint.beatSeeds[seedIdx];
  if (!seed) return null;
  const spec = blueprint.storyBeats?.[seedIdx];
  return { seed, spec, repeated };
}

function selectBlueprintBeat(
  blueprint: HarvestedStoryBlueprint | null,
  index: number,
  total: number,
): BlueprintBeatSeed | null {
  const picked = selectBlueprintBeatWithSpec(blueprint, index, total);
  return picked ? picked.seed : null;
}

function classifyStoryPhase(index: number, total: number): StoryPhase {
  if (index === 0) return 'cold_open_hook';
  if (index === total - 1) return 'climax_reveal';
  if (total >= 4 && index === total - 2) return 'penultimate_twist';
  if (total >= 5 && index === Math.floor(total * 0.5)) return 'midpoint_gag_cctv';
  return 'rising_obstacle';
}

function weatherForScenery(scenery: SceneryTheme, isFinale: boolean): WeatherType {
  if (isFinale) return 'confetti';
  switch (scenery) {
    case 'antarctica_ice':
      return 'snow';
    case 'night_yard':
    case 'deep_space_glass':
      return 'night_stars';
    case 'volcano_lava':
    case 'furnace_boiler':
      return 'storm';
    case 'ocean_harbor':
      return 'rain';
    default:
      return 'clear';
  }
}

function getSceneryLabel(scenery: SceneryTheme, lang: 'vi' | 'en'): string {
  const meta = SCENERY_META_MAP.get(scenery);
  if (!meta) return scenery.replace(/_/g, ' ');
  return lang === 'vi' ? meta.labelVi : meta.labelEn;
}

function extractShortPromptTopic(prompt: string, lang: 'vi' | 'en'): string {
  const cleaned = sanitizeOriginalIpText(prompt)
    .replace(/\s+/g, ' ')
    .replace(/^\d+\s*(?:phút|phut|min|mins|minutes?|giây|giay|sec|secs|s)\s*[:\-–—]?\s*/i, '')
    .trim();
  if (!cleaned) {
    return lang === 'vi' ? 'Cuộc Phiêu Lưu Huyền Thoại' : 'Epic BallVerse Adventure';
  }
  return cleaned.length > 64 ? truncateHookAtWordBoundary(cleaned, 64) : cleaned;
}

function buildHookText(
  templateId: TemplateId,
  heroName: string,
  villainName: string,
  count: number,
  lang: 'vi' | 'en',
): string {
  const h = heroName.toUpperCase();
  const v = villainName.toUpperCase();
  let raw: string;
  if (lang === 'vi') {
    switch (templateId) {
      case 'T7_Long100DoorsEscape':
        raw = `${h} VƯỢT ${count} CỬA BẪY CỦA ${v}!`;
        break;
      case 'T8_LongEvolutionTournament':
        raw = `ĐẤU TRƯỜNG SINH TỒN: AI VÔ ĐỊCH?!`;
        break;
      case 'T10_LongVsBossRush':
        raw = `${h} ĐẠI CHIẾN ${count} SIÊU BOSS!`;
        break;
      case 'T5_Long12StagesHeist':
        raw = `ĐỘT NHẬP KÉT SẮT ${count} LỚP CỦA ${v}!`;
        break;
      case 'T4_Long10LivesGauntlet':
        raw = `10 MẠNG SỐNG SÓT QUA ${count} MÀN!`;
        break;
      case 'T6_LongSizeComparison':
        raw = `${h} NUỐT CHỬNG CẢ VŨ TRỤ!`;
        break;
      case 'T1_ShortsPhysicsNote':
        raw = `${v} LỚN DẦN SAU MỖI CÚ NÉ!`;
        break;
      case 'T2_ShortsMultiplier':
        raw = `MỖI ĐÒN ĐÁNH NHÂN ĐÔI ${h}!`;
        break;
      case 'T3_ShortsDrama3Part':
        raw = `${v} ĐUỔI ${h} RA KHỎI NHÀ!`;
        break;
      default:
        raw = `${h} PHIÊU LƯU QUA ${count} VÙNG ĐẤT!`;
        break;
    }
  } else {
    switch (templateId) {
      case 'T7_Long100DoorsEscape':
        raw = `${h} ESCAPES ${count} DEADLY DOORS!`;
        break;
      case 'T8_LongEvolutionTournament':
        raw = `SURVIVAL ARENA: LAST BALL WINS!`;
        break;
      case 'T10_LongVsBossRush':
        raw = `${h} VS ${count} MEGA BOSSES!`;
        break;
      case 'T5_Long12StagesHeist':
        raw = `BREAKING ${v}'S ${count}-STAGE VAULT!`;
        break;
      case 'T4_Long10LivesGauntlet':
        raw = `10 LIVES TO SURVIVE ${count} WORLDS!`;
        break;
      case 'T6_LongSizeComparison':
        raw = `${h} EATS EVERYTHING TO INFINITY!`;
        break;
      case 'T1_ShortsPhysicsNote':
        raw = `${v} GROWS EVERY SINGLE MISS!`;
        break;
      case 'T2_ShortsMultiplier':
        raw = `EVERY HIT MULTIPLIES ${h} x2!`;
        break;
      case 'T3_ShortsDrama3Part':
        raw = `${v} LOCKED ${h} OUTSIDE!`;
        break;
      default:
        raw = `${h}'S ${count}-WORLD EPIC MOVIE!`;
        break;
    }
  }
  return truncateHookAtWordBoundary(raw, 56);
}

function buildThumbnailConfig(
  templateId: TemplateId,
  count: number,
  lang: 'vi' | 'en',
): EpisodeConfig['thumbnail'] {
  const layoutMap: Record<TemplateId, ThumbnailLayout> = {
    T1_ShortsPhysicsNote: 'world_action',
    T2_ShortsMultiplier: 'split_panic',
    T3_ShortsDrama3Part: 'split_panic',
    T4_Long10LivesGauntlet: 'world_action',
    T5_Long12StagesHeist: 'vault_confrontation',
    T6_LongSizeComparison: 'world_action',
    T7_Long100DoorsEscape: 'vault_confrontation',
    T8_LongEvolutionTournament: 'split_panic',
    T9_LongStoryAdventureMovie: 'world_action',
    T10_LongVsBossRush: 'world_action',
  };

  const propMap: Record<TemplateId, PropId> = {
    T1_ShortsPhysicsNote: 'star_donut',
    T2_ShortsMultiplier: 'mini_sun',
    T3_ShortsDrama3Part: 'house',
    T4_Long10LivesGauntlet: 'earth_globe',
    T5_Long12StagesHeist: 'vault_door',
    T6_LongSizeComparison: 'earth_globe',
    T7_Long100DoorsEscape: 'vault_door',
    T8_LongEvolutionTournament: 'bomb',
    T9_LongStoryAdventureMovie: 'earth_globe',
    T10_LongVsBossRush: 'laser_beam',
  };

  let headline: string;
  if (lang === 'vi') {
    switch (templateId) {
      case 'T7_Long100DoorsEscape':
        headline = `${count} CỬA BẪY!`;
        break;
      case 'T8_LongEvolutionTournament':
        headline = 'ĐẤU TRƯỜNG SINH TỒN!';
        break;
      case 'T10_LongVsBossRush':
        headline = `${count} SIÊU BOSS!`;
        break;
      case 'T5_Long12StagesHeist':
        headline = 'KÉT SẮT BÍ MẬT!';
        break;
      case 'T4_Long10LivesGauntlet':
        headline = '10 MẠNG SINH TỬ!';
        break;
      case 'T6_LongSizeComparison':
        headline = 'NUỐT VŨ TRỤ!';
        break;
      default:
        headline = `${count} VÙNG ĐẤT!`;
        break;
    }
  } else {
    switch (templateId) {
      case 'T7_Long100DoorsEscape':
        headline = `${count} DEADLY DOORS!`;
        break;
      case 'T8_LongEvolutionTournament':
        headline = 'FINAL SURVIVOR!';
        break;
      case 'T10_LongVsBossRush':
        headline = `${count} MEGA BOSSES!`;
        break;
      case 'T5_Long12StagesHeist':
        headline = `${count} VAULT LEVELS!`;
        break;
      case 'T4_Long10LivesGauntlet':
        headline = '10 LIVES LEFT!';
        break;
      case 'T6_LongSizeComparison':
        headline = 'TO INFINITY!';
        break;
      default:
        headline = `${count} EPIC WORLDS!`;
        break;
    }
  }

  return {
    layout: layoutMap[templateId],
    headline,
    heroExpression: templateId === 'T10_LongVsBossRush' ? 'smug' : 'surprised',
    villainExpression: templateId === 'T8_LongEvolutionTournament' ? 'evil' : 'angry',
    accentProp: propMap[templateId],
  };
}

// === Template-Specific Multi-Minute Storyboard Builders ===

function inferSemanticSceneryForT9(
  semanticText: string,
  preferred: SceneryTheme,
  prevScenery: SceneryTheme | undefined,
  pool: readonly SceneryTheme[],
  isFirst: boolean,
  isLast: boolean,
  twist: SignatureTwistEngine,
): { scenery: SceneryTheme; variant?: SceneryVariant } {
  const lower = foldVietnamese(semanticText);
  let candidates: Array<{ scenery: SceneryTheme; variant?: SceneryVariant }> = [];

  if (isLast && twist.id === 'moon_overshoot_cactus') {
    candidates = [
      { scenery: 'deep_space_glass', variant: 'moon_surface' },
      { scenery: 'sunny_village', variant: 'cozy_garden' },
      { scenery: 'night_yard', variant: 'cozy_garden' },
    ];
  } else if (/\b(moons?|lunar|space|orbit|galax(?:y|ies)|cosmos|stars?|universe|planets?|vu tru|mat trang)\b/.test(lower)) {
    candidates = [
      { scenery: 'deep_space_glass', variant: /\b(moons?|lunar|mat trang)\b/.test(lower) ? 'moon_surface' : undefined },
      { scenery: 'neon_cyber_city', variant: 'moon_surface' },
    ];
  } else if (/\b(diamonds?|crystals?|gems?|geodes?|amethysts?|kim cuong|pha le)\b/.test(lower)) {
    candidates = [
      { scenery: 'treasure_vault', variant: 'crystal_cavern' },
      { scenery: 'ancient_temple', variant: 'crystal_cavern' },
    ];
  } else if (
    /\b(core|magma|lava|volcan(?:o|oes)|molten|inferno|boilers?|furnaces?|popcorn|mantle|crust|tectonic|dung nham|nui lua|loi trai dat)\b/.test(
      lower,
    )
  ) {
    candidates = [
      {
        scenery: 'volcano_lava',
        variant: /\b(core|mantle|inner|magma|loi|dung nham)\b/.test(lower) ? 'lava_core' : undefined,
      },
      { scenery: 'furnace_boiler', variant: 'lava_core' },
      { scenery: 'treasure_vault', variant: 'crystal_cavern' },
    ];
  } else if (
    /\b(drills?|shafts?|mines?|jackhammers?|escalators?|elevators?|buried|excavat\w*|holes?|dug|kola|khoan|ham mo|thang may)\b/.test(
      lower,
    )
  ) {
    candidates = [
      { scenery: 'concrete_vault', variant: 'underground_shaft' },
      { scenery: 'furnace_boiler', variant: 'underground_shaft' },
    ];
  } else if (
    /\b(caves?|caverns?|tunnels?|mushrooms?|fossils?|dinos?|t-rex|skeletons?|underground|midnight zone|deepest fish|hang dong|khung long)\b/.test(
      lower,
    )
  ) {
    candidates = [
      { scenery: 'ancient_temple', variant: 'underground_cavern' },
      { scenery: 'treasure_vault', variant: 'crystal_cavern' },
      { scenery: 'concrete_vault', variant: 'underground_cavern' },
    ];
  } else if (
    /\b(oceans?|seas?|water|harbors?|submarines?|whales?|trench\w*|waves?|twilight zone|titanic|fish|mariana|abyss|smokers?|squids?|bien|dai duong)\b/.test(
      lower,
    )
  ) {
    candidates = [
      { scenery: 'ocean_harbor' },
      { scenery: 'antarctica_ice' },
      { scenery: 'ancient_temple', variant: 'underground_cavern' },
    ];
  } else if (/\b(ice|snow|glaciers?|freeze|frozen|antarctica|cryo|frost|blizzards?|bang|tuyet|nam cuc)\b/.test(lower)) {
    candidates = [
      { scenery: 'antarctica_ice' },
      { scenery: 'night_yard', variant: 'crystal_cavern' },
    ];
  } else if (
    /\b(gardens?|sprouts?|flowers?|picnic|meadows?|home|surface|villages?|sunny|lang que|vuon|mam)\b/.test(lower)
  ) {
    candidates = [
      { scenery: 'sunny_village', variant: 'cozy_garden' },
      { scenery: 'night_yard', variant: 'cozy_garden' },
    ];
  } else if (/\b(lasers?|scanners?|cctv|security|robots?|cyber|neon|conveyor|bao mat)\b/.test(lower)) {
    candidates = [{ scenery: 'laser_lab' }, { scenery: 'neon_cyber_city' }];
  } else if (/\b(gravity|zero-g|float|trong luc)\b/.test(lower)) {
    candidates = [{ scenery: 'gravity_chamber' }, { scenery: 'deep_space_glass' }];
  } else if (/\b(deserts?|pyramids?|sand|dunes?|egypt|sa mac|kim tu thap)\b/.test(lower)) {
    candidates = [{ scenery: 'desert_pyramids' }, { scenery: 'ancient_temple' }];
  } else if (isFirst) {
    candidates = [
      { scenery: 'sunny_village', variant: 'cozy_garden' },
      { scenery: 'night_yard', variant: 'cozy_garden' },
    ];
  }

  for (const cand of candidates) {
    if (!prevScenery || cand.scenery !== prevScenery) {
      return cand;
    }
  }

  const chosen = pickNonRepeatingScenery(preferred, prevScenery, pool);
  const variantDefaults: Partial<Record<SceneryTheme, SceneryVariant>> = {
    sunny_village: isFirst ? 'cozy_garden' : 'picnic_meadow',
    concrete_vault: 'underground_shaft',
    treasure_vault: 'crystal_cavern',
    furnace_boiler: 'lava_core',
    deep_space_glass: isLast ? 'moon_surface' : undefined,
  };
  return { scenery: chosen, variant: variantDefaults[chosen] };
}

function buildDistinctT9BeatSpec(opts: {
  beatIndex: number;
  startSec: number;
  durationSec: number;
  phase: StoryBeatSpec['phase'];
  titleEn: string;
  titleVi: string;
  visualActionEn: string;
  visualActionVi: string;
  scenery: SceneryTheme;
  weather: WeatherType;
  camera: StoryBeatSpec['camera'];
  transitionIn: SceneTransitionKind;
  stageAction: BeatStageAction;
  heroStart: Vec2;
  heroEnd: Vec2;
  heroExpression: ExpressionState;
  villainStart: Vec2;
  villainEnd: Vec2;
  villainExpression: ExpressionState;
  propId: PropId;
  propPos: Vec2;
  propRole: StoryBeatSpec['props'][number]['role'];
  sfxCue: SfxId;
  bgmMood: BgmMood;
}): StoryBeatSpec {
  return {
    beatIndex: opts.beatIndex,
    startSec: opts.startSec,
    durationSec: opts.durationSec,
    phase: opts.phase,
    titleEn: opts.titleEn,
    titleVi: opts.titleVi,
    visualActionEn: opts.visualActionEn,
    visualActionVi: opts.visualActionVi,
    scenery: opts.scenery,
    weather: opts.weather,
    camera: opts.camera,
    transitionIn: opts.transitionIn,
    stageAction: opts.stageAction,
    actors: {
      heroStart: opts.heroStart,
      heroEnd: opts.heroEnd,
      heroExpression: opts.heroExpression,
      villainStart: opts.villainStart,
      villainEnd: opts.villainEnd,
      villainExpression: opts.villainExpression,
    },
    props: [{ propId: opts.propId, role: opts.propRole, pos: opts.propPos }],
    sfxCue: opts.sfxCue,
    bgmMood: opts.bgmMood,
  };
}

function buildT9StoryParams(
  topic: string,
  durationSec: number,
  count: number,
  sceneries: SceneryTheme[],
  heroName: string,
  villainName: string,
  lang: 'vi' | 'en',
  rng: SeededRandom,
  blueprint: HarvestedStoryBlueprint | null,
  twist: SignatureTwistEngine,
  format: VideoFormat = '16:9',
): { params: T9Params; chapters: PromptDirectorChapterPreview[] } {
  const floorYRatio = format === '9:16' ? 0.64 : 0.76;
  const r = format === '9:16' ? 54 : 62;
  const arenaH = format === '9:16' ? 1920 : 1080;
  const heroGroundY = Number((floorYRatio - r / arenaH).toFixed(3));
  const villainGroundY = Number((floorYRatio - (r * 1.12) / arenaH).toFixed(3));
  const memeGroundY = Number((floorYRatio - (r * 0.9) / arenaH).toFixed(3));

  const durations = distributeOrganicDurations(
    durationSec,
    count,
    rng,
    1.35,
    blueprint?.pacingCurve ?? 'standard',
  );
  const transitions: SceneTransitionKind[] = ['iris_wipe', 'slide_pan', 'flash_cut', 'curtain_drop'];
  const propsPool: PropId[] = [
    'star_donut',
    'parachute',
    'wooden_crate',
    'earth_globe',
    'laser_beam',
    'padlock',
    'bomb',
    'vault_door',
    'mini_sun',
    'birthday_cake',
    'security_camera',
    'hammer',
  ];

  const isUndergroundDepthPrompt =
    /\b(center of the earth|earth|core|magma|mine|drill|deepest|underground|depth|buried|6,?371|chon|tam trai dat|dia tang|loi|khoan|ham sau|hang dong)\b/i.test(
      `${foldVietnamese(topic)} ${blueprint?.titleEn ?? ''}`,
    );
  const hudStyle: HudStyle = isUndergroundDepthPrompt ? 'depth_ruler' : 'level_dots';

  const risingGagsVi = [
    `${heroName} ngụy trang thùng gỗ lướt thẳng qua mũi ${villainName}!`,
    `Brik vô tình bấm nhầm nút khiến bẫy của ${villainName} quay ngược lại!`,
    `${heroName} dùng dù bay lượn cực mượt qua bẫy laser dày đặc!`,
    `${villainName} soi camera CCTV và hoảng hốt khi thấy ${heroName} đang ăn donut!`,
  ];
  const risingGagsEn = [
    `${heroName} sneaks right past ${villainName} inside a wooden crate!`,
    `Brik accidentally hits the switch — ${villainName}'s trap backfires!`,
    `${heroName} parachute-drifts cleanly over the high-voltage laser grid!`,
    `${villainName} checks CCTV in shock as ${heroName} calmly munches a donut!`,
  ];

  const acts: T9StoryAct[] = [];
  const chapters: PromptDirectorChapterPreview[] = [];
  let cursorSec = 0;

  const foldedTopic = foldVietnamese(topic);
  const isSpaceMissionPrompt = /\b(space|moon|lunar|crater|galaxy|cosmos|planet|orbit|astronaut)\b/.test(
    foldedTopic,
  );
  const isGardenPrankPrompt = /\b(garden|cozy|prank|backyard|lawn|cactus|chili|pepper|vuon)\b/.test(
    foldedTopic,
  );

  for (let i = 0; i < count; i += 1) {
    const prevScenery = acts[acts.length - 1]?.scenery;
    const pickedBeat = selectBlueprintBeatWithSpec(blueprint, i, count);
    const seedBeat = pickedBeat?.seed ?? null;
    const seedSpec = pickedBeat?.spec;
    const preferredScenery = sceneries[i % sceneries.length] ?? seedBeat?.scenery ?? 'sunny_village';

    const dur = durations[i]!;
    const phase = classifyStoryPhase(i, count);
    const bp = STORY_ARC_BLUEPRINTS[phase];
    const isFirst = phase === 'cold_open_hook';
    const isLast = phase === 'climax_reveal';
    const isMidGag = phase === 'midpoint_gag_cctv';
    const isTwist = phase === 'penultimate_twist';

    let scenery: SceneryTheme;
    let variant: SceneryVariant | undefined;

    if (seedBeat && !pickedBeat?.repeated) {
      const resolvedEnv = inferSemanticSceneryForT9(
        `${seedBeat.titleEn} ${seedBeat.titleVi}`,
        preferredScenery,
        prevScenery,
        sceneries,
        isFirst,
        isLast,
        twist,
      );
      scenery = resolvedEnv.scenery;
      variant = resolvedEnv.variant;
    } else {
      // Pure prompt-driven organic scenery selection (respects prompt setting & never duplicates consecutively)
      const organicDesired: SceneryTheme =
        isFirst && isGardenPrankPrompt
          ? 'sunny_village'
          : isLast && isSpaceMissionPrompt
            ? 'deep_space_glass'
            : isLast && isGardenPrankPrompt
              ? 'sunny_village'
              : preferredScenery;
      scenery = pickNonRepeatingScenery(organicDesired, prevScenery, sceneries);
      if (scenery === 'deep_space_glass' && isSpaceMissionPrompt) {
        variant = 'moon_surface';
      } else if (scenery === 'sunny_village') {
        variant = isGardenPrankPrompt ? (i % 2 === 0 ? 'cozy_garden' : 'picnic_meadow') : isFirst ? 'cozy_garden' : 'picnic_meadow';
      } else if (scenery === 'concrete_vault') {
        variant = 'underground_shaft';
      } else if (scenery === 'treasure_vault') {
        variant = 'crystal_cavern';
      } else if (scenery === 'volcano_lava' || scenery === 'furnace_boiler') {
        variant = isUndergroundDepthPrompt ? 'lava_core' : undefined;
      } else if (scenery === 'night_yard' && isGardenPrankPrompt) {
        variant = 'cozy_garden';
      }
    }
    const loc = getSceneryLabel(scenery, lang);

    const prefixPool = lang === 'vi' ? bp.actPrefixVi : bp.actPrefixEn;
    const prefix = prefixPool[i % prefixPool.length]!;
    const actTitle =
      seedBeat && !pickedBeat?.repeated
        ? lang === 'vi'
          ? `Hồi ${i + 1}: ${seedBeat.titleVi}`
          : `Act ${i + 1}: ${seedBeat.titleEn}`
        : lang === 'vi'
          ? isLast
            ? `Hồi ${i + 1}: ${prefix} — ${loc}`
            : `Hồi ${i + 1}: ${prefix} ${loc}`
          : isLast
            ? `Act ${i + 1}: ${prefix} — ${loc}`
            : `Act ${i + 1}: ${prefix} ${loc}`;

    const narrationSubtitle = isLast
      ? lang === 'vi'
        ? twist.narrationVi(heroName, villainName)
        : twist.narrationEn(heroName, villainName)
      : seedBeat && !pickedBeat?.repeated
        ? lang === 'vi'
          ? `${sanitizeBeatCaption(seedBeat.captionVi)} (${loc})`
          : `${sanitizeBeatCaption(seedBeat.captionEn)} (${loc})`
        : lang === 'vi'
          ? isFirst
            ? `Mở màn bất ngờ: ${villainName} giấu kho báu và thách thức ${heroName} trong "${topic}"!`
            : isMidGag
              ? `Pha tấu hài đỉnh cao tại ${loc}: ${risingGagsVi[i % risingGagsVi.length]!}`
              : isTwist
                ? `Nguy cấp tại ${loc}! ${villainName} tung siêu bẫy cuối cùng tưởng như đã chặn đứng ${heroName}!`
                : `Chặng ${i + 1} tại ${loc}: ${risingGagsVi[i % risingGagsVi.length]!}`
          : isFirst
            ? `Cold open: ${villainName} hides the prize and traps ${heroName} in "${topic}"!`
            : isMidGag
              ? `Midpoint comedy twist at ${loc}: ${risingGagsEn[i % risingGagsEn.length]!}`
              : isTwist
                ? `Darkest hour at ${loc}! ${villainName} unleashes the overdrive mega-trap!`
                : `Stage ${i + 1} at ${loc}: ${risingGagsEn[i % risingGagsEn.length]!}`;

    // Distinct per-beat props so beats never stamp 4x duplicate prop payloads
    const setupProp: PropId = isFirst
      ? isSpaceMissionPrompt
        ? 'flashlight'
        : 'sprout_pot'
      : isGardenPrankPrompt && i % 2 === 1
        ? 'cactus_pot'
        : variant === 'crystal_cavern' || scenery === 'treasure_vault'
          ? 'flashlight'
          : scenery === 'antarctica_ice'
            ? 'chili_pepper'
            : scenery === 'ocean_harbor'
              ? 'wooden_crate'
              : variant === 'cozy_garden'
                ? 'watering_can'
                : 'flashlight';
    const trapProp: PropId =
      scenery === 'laser_lab' || isSpaceMissionPrompt
        ? 'laser_beam'
        : variant === 'underground_shaft' || scenery === 'concrete_vault'
          ? 'trap'
          : scenery === 'volcano_lava' || scenery === 'furnace_boiler' || variant === 'lava_core'
            ? 'bomb'
            : scenery === 'antarctica_ice'
              ? 'giant_fan'
              : isGardenPrankPrompt
                ? 'cactus_pot'
                : 'hammer';
    const counterProp: PropId = isMidGag
      ? 'popcorn_bucket'
      : isGardenPrankPrompt
        ? 'chili_pepper'
        : bp.counterAction === 'disguise'
          ? 'wooden_crate'
          : scenery === 'antarctica_ice'
            ? 'chili_pepper'
            : scenery === 'volcano_lava' || scenery === 'deep_space_glass'
              ? 'parachute'
              : 'boulder';
    const payoffProp: PropId = isLast
      ? twist.id === 'moon_overshoot_cactus'
        ? 'cactus_pot'
        : twist.revealProp
      : seedBeat
        ? seedBeat.prop
        : propsPool[(i * 3 + rng.int(0, 2)) % propsPool.length]!;

    const hStartX = seedSpec ? seedSpec.actors.heroStart.x : 0.18 + (i % 2) * 0.04;
    const hEndX = seedSpec ? seedSpec.actors.heroEnd.x : 0.58;
    const vStartX = seedSpec ? seedSpec.actors.villainStart.x : 0.78;
    const vEndX = seedSpec ? seedSpec.actors.villainEnd.x : 0.84;
    const hMidX = Number(((hStartX + hEndX) * 0.5).toFixed(3));
    const vMidX = Number(((vStartX + vEndX) * 0.5).toFixed(3));

    const conflictHeroY =
      bp.conflictAction === 'trap_dodge' || bp.conflictAction === 'climax_clash'
        ? Number((heroGroundY - 0.055).toFixed(3))
        : heroGroundY;
    const counterHeroY =
      bp.counterAction === 'trap_dodge' || bp.counterAction === 'climax_clash'
        ? Number((heroGroundY - 0.055).toFixed(3))
        : heroGroundY;
    const counterVillainY =
      bp.counterAction === 'climax_clash'
        ? Number((villainGroundY - 0.14).toFixed(3))
        : villainGroundY;
    const payoffHeroY =
      bp.payoffAction === 'trap_dodge'
        ? Number((heroGroundY - 0.048).toFixed(3))
        : heroGroundY;
    const payoffStageAction: BeatStageAction = isLast
      ? twist.id === 'moon_overshoot_cactus'
        ? 'karma_backfire'
        : 'twist_reveal'
      : 'chase_across';
    const payoffVillainY =
      payoffStageAction === 'karma_backfire'
        ? Number((villainGroundY - 0.14).toFixed(3))
        : villainGroundY;

    const actWeather = seedSpec?.weather ?? weatherForScenery(scenery, isLast);
    const actBgm = seedSpec?.bgmMood ?? bp.bgmMood;
    const actTrans =
      isFirst
        ? 'none'
        : seedSpec?.transitionIn && seedSpec.transitionIn !== 'none'
          ? seedSpec.transitionIn
          : transitions[(i - 1) % transitions.length]!;

    // Normalized screenShake in 0.15..0.85 (replacing raw integer 4..16)
    const shakeConflict = Number(Math.min(0.65, Math.max(0.15, (bp.shakeIntensity / 20) * 0.72)).toFixed(2));
    const shakeCounter = Number(Math.min(0.85, Math.max(0.25, bp.shakeIntensity / 20)).toFixed(2));

    const beat0Stage: BeatStageAction = isFirst ? 'enter_left' : 'walk_to_prop';
    const beat1Stage: BeatStageAction =
      variant === 'underground_shaft'
        ? 'elevator_transit'
        : bp.conflictAction === 'trap_dodge'
          ? 'dodge_obstacle'
          : 'operate_prop';
    const beat2Stage: BeatStageAction =
      bp.counterAction === 'disguise'
        ? 'disguise_scan'
        : bp.counterAction === 'climax_clash'
          ? 'karma_backfire'
          : bp.counterAction === 'teamwork'
            ? 'operate_prop'
            : 'dodge_obstacle';

    const beat1Shot: CameraShotType =
      variant === 'underground_shaft'
        ? 'vertical_shaft'
        : isMidGag || isTwist
          ? 'dutch_tilt'
          : 'two_shot';
    const beat1Tilt = beat1Shot === 'dutch_tilt' ? (i % 2 === 0 ? 7.5 : -7.5) : 0;
    const beat2Shot: CameraShotType = isMidGag
      ? 'close_up_villain'
      : isTwist
        ? 'dutch_tilt'
        : 'close_up_hero';
    const beat2Tilt = beat2Shot === 'dutch_tilt' ? (i % 2 === 0 ? -8 : 8) : 0;

    const heroMaterialB1: CharacterMaterialEffect | undefined =
      scenery === 'antarctica_ice' ? 'frozen_ice' : undefined;
    const villainMaterialB2: CharacterMaterialEffect | undefined =
      scenery === 'volcano_lava' || scenery === 'furnace_boiler' || variant === 'lava_core'
        ? 'soot_burnt'
        : scenery === 'concrete_vault'
          ? 'cube_crushed'
          : scenery === 'antarctica_ice'
            ? 'frozen_ice'
            : undefined;
    const villainMaterialB3: CharacterMaterialEffect | undefined =
      isLast && twist.id === 'moon_overshoot_cactus' ? 'potted_cactus' : undefined;

    const beat0ThoughtIcons: EmoteIcon[] = isFirst
      ? ['sprout', 'heart']
      : scenery === 'antarctica_ice'
        ? ['ice', 'fire']
        : ['key', 'lock'];
    const beat1ThoughtIcons: EmoteIcon[] =
      scenery === 'volcano_lava' || scenery === 'furnace_boiler'
        ? ['idea', 'fire']
        : ['idea', 'anger'];

    const beat0Held: { hero?: HeldPropSpec; villain?: HeldPropSpec } | undefined = isFirst
      ? { hero: { propId: 'watering_can', handSide: 'right', state: 0.5 } }
      : variant === 'underground_cavern' || variant === 'crystal_cavern'
        ? { hero: { propId: 'flashlight', handSide: 'right', state: 0.85 } }
        : undefined;
    const beat1Held: { hero?: HeldPropSpec; villain?: HeldPropSpec } = {
      villain: { propId: i % 2 === 0 ? 'remote_control' : 'chainsaw', handSide: 'left', state: 0.7 },
    };
    const beat2Held: { hero?: HeldPropSpec; villain?: HeldPropSpec } | undefined =
      counterProp === 'chili_pepper'
        ? { hero: { propId: 'chili_pepper', handSide: 'right' } }
        : undefined;

    const beat0Caption =
      lang === 'vi'
        ? isFirst
          ? `${villainName} khiêu khích ${heroName}!`
          : `${heroName} đặt chân tới ${loc}`
        : isFirst
          ? `${villainName} taunts ${heroName}!`
          : `${heroName} arrives at ${loc}`;
    const beat1Caption =
      lang === 'vi'
        ? isMidGag
          ? `Bẫy của ${villainName} sắp sập xuống!`
          : isTwist
            ? `${villainName} bật chế độ SIÊU NGUY HIỂM!`
            : `${villainName} kích hoạt bẫy tại ${loc}!`
        : isMidGag
          ? `${villainName}'s trap almost catches ${heroName}!`
          : isTwist
            ? `${villainName} triggers OVERDRIVE MEGA-TRAP!`
            : `${villainName} springs a surprise trap!`;
    const beat2Caption =
      lang === 'vi'
        ? isMidGag
          ? `CÚ LỪA! ${villainName} sốc nặng trên màn hình CCTV!`
          : isLast
            ? `${heroName} & Brik tung đòn quyết định!`
            : `${heroName} phản công siêu thông minh!`
        : isMidGag
          ? `PLOT TWIST! ${villainName} panics on CCTV!`
          : isLast
            ? `${heroName} & Brik unleash the final counter!`
            : `${heroName} pulls off a genius counter-move!`;
    const beat3Caption = isLast
      ? lang === 'vi'
        ? twist.finaleCaptionVi(heroName, villainName)
        : twist.finaleCaptionEn(heroName, villainName)
      : lang === 'vi'
        ? isTwist
          ? `${heroName} thoát hiểm sát nút — tiến vào trận cuối!`
          : `Vượt ${loc} thành công — ${villainName} cay cú!`
        : isTwist
          ? `CLUTCH ESCAPE — ON TO THE FINAL SHOWDOWN!`
          : `${loc} cleared — ${villainName} rages!`;

    const beat1Sfx: SfxId =
      scenery === 'antarctica_ice'
        ? 'ice_crack'
        : variant === 'underground_shaft'
          ? 'drill_buzz'
          : isTwist || isLast
            ? 'laser_zap'
            : 'alarm';
    const beat2Sfx: SfxId = isLast
      ? 'explosion'
      : isMidGag
        ? 'record_scratch'
        : 'spring_boing';

    const beats: T9StoryBeat[] = [
      {
        offsetRatio: 0.0,
        caption: beat0Caption,
        action: bp.openingAction,
        stageAction: beat0Stage,
        beatSpec: buildDistinctT9BeatSpec({
          beatIndex: 0,
          startSec: cursorSec,
          durationSec: Math.max(1, Number((dur * 0.27).toFixed(2))),
          phase: isFirst ? 'hook' : 'setup',
          titleEn: `${actTitle} — Setup`,
          titleVi: `${actTitle} — Mở đầu`,
          visualActionEn: beat0Caption,
          visualActionVi: beat0Caption,
          scenery,
          weather: actWeather,
          camera: 'wide_establishing',
          transitionIn: actTrans,
          stageAction: beat0Stage,
          heroStart: { x: hStartX, y: heroGroundY },
          heroEnd: { x: hMidX, y: heroGroundY },
          heroExpression: isTwist ? 'panic' : isFirst ? 'happy' : 'surprised',
          villainStart: { x: vStartX, y: villainGroundY },
          villainEnd: { x: vMidX, y: villainGroundY },
          villainExpression: isMidGag ? 'smug' : 'evil',
          propId: setupProp,
          propPos: { x: 0.52, y: 0.72 },
          propRole: isFirst ? 'goal' : 'obstacle',
          sfxCue: isFirst ? 'pop' : 'footstep_patter',
          bgmMood: actBgm,
        }),
        props: [{ propId: setupProp, pos: { x: 0.52, y: 0.72 }, role: isFirst ? 'goal' : 'obstacle' }],
        heldProps: beat0Held,
        thoughtChain: { actor: 'hero', icons: beat0ThoughtIcons, arrow: true },
        cameraShot: 'wide_establishing',
        tetheredCam: 'none',
        heroPos: { x: hStartX, y: heroGroundY },
        villainPos: { x: vStartX, y: villainGroundY },
        memePos: { x: 0.13, y: memeGroundY },
        heroExpression: isTwist ? 'panic' : isFirst ? 'happy' : 'surprised',
        villainExpression: isMidGag ? 'smug' : 'evil',
        heroEmote: isTwist ? 'sweat' : isFirst ? 'star_donut' : 'question',
        villainEmote: 'idea',
        prop: setupProp,
        sfx: isFirst ? 'pop' : 'footstep_patter',
        voice: 'happy_chirp',
        cameraZoom: 0.96,
        screenShake: 0,
      },
      {
        offsetRatio: 0.27,
        caption: beat1Caption,
        action: bp.conflictAction,
        stageAction: beat1Stage,
        beatSpec: buildDistinctT9BeatSpec({
          beatIndex: 1,
          startSec: Number((cursorSec + dur * 0.27).toFixed(2)),
          durationSec: Math.max(1, Number((dur * 0.31).toFixed(2))),
          phase: 'escalation',
          titleEn: `${actTitle} — Trap`,
          titleVi: `${actTitle} — Bẫy`,
          visualActionEn: beat1Caption,
          visualActionVi: beat1Caption,
          scenery,
          weather: actWeather,
          camera: variant === 'underground_shaft' ? 'vertical_cutaway' : 'medium_action',
          transitionIn: 'none',
          stageAction: beat1Stage,
          heroStart: { x: hMidX, y: heroGroundY },
          heroEnd: { x: Math.min(0.74, Number((hMidX + 0.12).toFixed(3))), y: conflictHeroY },
          heroExpression: isMidGag ? 'surprised' : 'panic',
          villainStart: { x: vMidX, y: villainGroundY },
          villainEnd: { x: vEndX, y: villainGroundY },
          villainExpression: 'evil',
          propId: trapProp,
          propPos: { x: 0.6, y: 0.7 },
          propRole: 'weapon',
          sfxCue: beat1Sfx,
          bgmMood: actBgm,
        }),
        props: [{ propId: trapProp, pos: { x: 0.6, y: 0.7 }, role: 'weapon' }],
        heldProps: beat1Held,
        heroMaterial: heroMaterialB1,
        thoughtChain: { actor: 'villain', icons: beat1ThoughtIcons, arrow: true },
        cameraShot: beat1Shot,
        cameraTiltDeg: beat1Tilt,
        tetheredCam: variant === 'underground_shaft' || isMidGag || isTwist ? 'villain' : i % 2 === 0 ? 'villain' : 'none',
        heroPos: { x: hMidX, y: conflictHeroY },
        villainPos: { x: vMidX, y: villainGroundY },
        memePos: { x: 0.26, y: memeGroundY },
        heroExpression: isMidGag ? 'surprised' : 'panic',
        villainExpression: 'evil',
        heroEmote: 'exclamation',
        villainEmote: isMidGag ? 'money' : 'anger',
        prop: isLast ? 'mini_sun' : trapProp,
        sfx: beat1Sfx,
        voice: 'panic_gasp',
        cameraZoom: Number(clamp(bp.cameraPeakZoom - 0.04, 1.04, 1.35).toFixed(2)),
        screenShake: shakeConflict,
      },
      {
        offsetRatio: 0.58,
        caption: beat2Caption,
        action: bp.counterAction,
        stageAction: beat2Stage,
        beatSpec: buildDistinctT9BeatSpec({
          beatIndex: 2,
          startSec: Number((cursorSec + dur * 0.58).toFixed(2)),
          durationSec: Math.max(1, Number((dur * 0.24).toFixed(2))),
          phase: isMidGag ? 'midpoint_twist' : isLast ? 'climax' : 'escalation',
          titleEn: `${actTitle} — Counter`,
          titleVi: `${actTitle} — Phản công`,
          visualActionEn: beat2Caption,
          visualActionVi: beat2Caption,
          scenery,
          weather: actWeather,
          camera: isMidGag ? 'pip_villain_cam' : 'closeup_reaction',
          transitionIn: 'none',
          stageAction: beat2Stage,
          heroStart: { x: hMidX, y: heroGroundY },
          heroEnd: { x: Math.min(0.84, Number(((hMidX + hEndX) * 0.5).toFixed(3))), y: counterHeroY },
          heroExpression: isMidGag ? 'eating' : 'smug',
          villainStart: { x: vMidX, y: villainGroundY },
          villainEnd: { x: vEndX, y: counterVillainY },
          villainExpression: 'panic',
          propId: counterProp,
          propPos: { x: 0.44, y: 0.7 },
          propRole: bp.counterAction === 'disguise' ? 'disguise' : 'goal',
          sfxCue: beat2Sfx,
          bgmMood: actBgm,
        }),
        props: [{ propId: counterProp, pos: { x: 0.44, y: 0.7 }, role: bp.counterAction === 'disguise' ? 'disguise' : 'goal' }],
        heldProps: beat2Held,
        villainMaterial: villainMaterialB2,
        polaroidCard:
          (isTwist && twist.id === 'polaroid_heart_whiplash') || (isMidGag && i % 2 === 1)
            ? {
                title: `${heroName.toUpperCase()} & ${villainName.toUpperCase()}`,
                scenery: 'sunny_village',
                heroExpr: 'happy',
                villainExpr: 'happy',
              }
            : undefined,
        comicPopup:
          isMidGag || isLast || isTwist
            ? {
                text: isLast ? 'KARMA!' : isMidGag ? 'WAIT WHAT?!' : 'BONK!',
                target: 'villain',
                color: '#FEE364',
              }
            : undefined,
        cameraShot: beat2Shot,
        cameraTiltDeg: beat2Tilt,
        tetheredCam: isMidGag ? 'both' : beat2Shot === 'close_up_hero' ? 'villain' : 'hero',
        heroPos: { x: Math.min(0.84, Number(((hMidX + hEndX) * 0.5).toFixed(3))), y: counterHeroY },
        villainPos: { x: vEndX, y: counterVillainY },
        memePos: { x: 0.42, y: memeGroundY },
        heroExpression: isMidGag ? 'eating' : 'smug',
        villainExpression: 'panic',
        heroEmote: 'idea',
        villainEmote: 'sweat',
        prop: counterProp,
        sfx: beat2Sfx,
        voice: 'angry_growl',
        cameraZoom: Number(clamp(bp.cameraPeakZoom + 0.14, 1.15, 1.65).toFixed(2)),
        screenShake: shakeCounter,
      },
      {
        offsetRatio: 0.82,
        caption: beat3Caption,
        action: bp.payoffAction,
        stageAction: payoffStageAction,
        beatSpec: buildDistinctT9BeatSpec({
          beatIndex: 3,
          startSec: Number((cursorSec + dur * 0.82).toFixed(2)),
          durationSec: Math.max(1, Number((dur * 0.18).toFixed(2))),
          phase: isLast ? 'karma_payoff' : 'escalation',
          titleEn: `${actTitle} — Payoff`,
          titleVi: `${actTitle} — Kết màn`,
          visualActionEn: beat3Caption,
          visualActionVi: beat3Caption,
          scenery,
          weather: actWeather,
          camera: 'wide_establishing',
          transitionIn: 'none',
          stageAction: payoffStageAction,
          heroStart: { x: hMidX, y: heroGroundY },
          heroEnd: { x: hEndX, y: payoffHeroY },
          heroExpression: isLast ? 'eating' : 'happy',
          villainStart: { x: vMidX, y: villainGroundY },
          villainEnd: { x: Math.max(0.68, vEndX), y: payoffVillainY },
          villainExpression: isLast ? 'dizzy' : isMidGag ? 'panic' : 'angry',
          propId: payoffProp,
          propPos: { x: 0.66, y: 0.72 },
          propRole: 'goal',
          sfxCue: isLast ? 'victory_jingle' : 'riser_whoosh',
          bgmMood: isLast ? 'karma' : actBgm,
        }),
        props: [{ propId: payoffProp, pos: { x: 0.66, y: 0.72 }, role: 'goal' }],
        villainMaterial: villainMaterialB3,
        cameraShot: isLast ? 'two_shot' : 'wide_establishing',
        tetheredCam: 'none',
        heroPos: { x: hEndX, y: payoffHeroY },
        villainPos: { x: Math.max(0.68, vEndX), y: payoffVillainY },
        memePos: { x: 0.34, y: memeGroundY },
        heroExpression: isLast ? 'eating' : 'happy',
        villainExpression: isLast ? 'dizzy' : isMidGag ? 'panic' : 'angry',
        heroEmote: isLast ? 'heart' : 'star_donut',
        villainEmote: isLast ? 'skull' : 'anger',
        prop: payoffProp,
        sfx: isLast ? 'victory_jingle' : 'riser_whoosh',
        voice: 'happy_chirp',
        cameraZoom: isLast ? 1.14 : 1.0,
        screenShake: isLast ? 0.35 : 0,
      },
    ];

    const depthMax = 6371;
    const depthStartMeters = isUndergroundDepthPrompt
      ? isFirst
        ? 0
        : isLast
          ? depthMax
          : Math.round(((i - 1) / Math.max(1, count - 2)) * depthMax)
      : undefined;
    const depthEndMeters = isUndergroundDepthPrompt
      ? isLast
        ? 0
        : Math.round((i / Math.max(1, count - 2)) * depthMax)
      : undefined;

    acts.push({
      actNumber: i + 1,
      levelNumber: i + 1,
      title: actTitle,
      locationLabel: loc,
      scenery,
      variant,
      weather: actWeather,
      transitionIn: actTrans,
      durationSec: dur,
      bgmMood: actBgm,
      narrationSubtitle,
      silentActing: true,
      levelStencil: scenery === 'concrete_vault' || variant === 'underground_shaft' ? i + 1 : undefined,
      shaftDirection: variant === 'underground_shaft' ? (isLast ? 'up' : 'down') : undefined,
      depthStartMeters,
      depthEndMeters,
      depthMeters: depthEndMeters,
      beats,
    });

    chapters.push({
      index: i + 1,
      timeSec: cursorSec,
      timestamp: formatTimestamp(cursorSec),
      title: actTitle,
      scenery,
    });
    cursorSec += dur;
  }

  return {
    params: {
      movieTitle: topic,
      logline:
        lang === 'vi'
          ? `Phim hoạt hình ${count} hồi (mở màn kịch tính, tấu hài CCTV, cú lật kèo & twist ${twist.labelVi}) của ${heroName} vs ${villainName}.`
          : `An epic ${count}-act animated movie (${twist.labelEn}) starring ${heroName} vs ${villainName}.`,
      promptSummary: topic,
      showCinematicBars: false,
      hudStyle,
      silentActing: true,
      acts,
      endingCardText:
        lang === 'vi'
          ? twist.endingCardVi(heroName, villainName)
          : twist.endingCardEn(heroName, villainName),
    },
    chapters,
  };
}

function buildT7DoorsParams(
  topic: string,
  durationSec: number,
  count: number,
  totalDoorsLabel: number,
  sceneries: SceneryTheme[],
  heroName: string,
  villainName: string,
  lang: 'vi' | 'en',
  rng: SeededRandom,
  blueprint: HarvestedStoryBlueprint | null,
  twist: SignatureTwistEngine,
): { params: T7Params; chapters: PromptDirectorChapterPreview[] } {
  const durations = distributeOrganicDurations(durationSec, count, rng, 1.35, blueprint?.pacingCurve ?? 'standard');
  const traps: T7DoorRoom['trapType'][] = [
    'lasers',
    'crusher',
    'wrecking_balls',
    'fire_jets',
    'gravity_flip',
    'moving_saws',
    'motion_sensor',
    'giant_boulder',
  ];

  const trapNamesVi: Record<T7DoorRoom['trapType'], string> = {
    lasers: 'Hành Lang Tia Laser',
    crusher: 'Máy Ép Thủy Lực',
    wrecking_balls: 'Quả Cầu Thép Lắc',
    fire_jets: 'Đường Hầm Lửa Phun',
    gravity_flip: 'Phòng Đảo Trọng Lực',
    moving_saws: 'Cưa Xích Di Động',
    motion_sensor: 'Cảm Biến Quét Thân Nhiệt',
    giant_boulder: 'Đá Lăn Khổng Lồ',
    vault_lock: 'Két Sắt Tầng Thượng',
  };

  const trapNamesEn: Record<T7DoorRoom['trapType'], string> = {
    lasers: 'Laser Grid Hall',
    crusher: 'Hydraulic Crusher Pit',
    wrecking_balls: 'Pendulum Wrecking Chamber',
    fire_jets: 'Blazing Fire Jets',
    gravity_flip: 'Zero-G Gravity Flip',
    moving_saws: 'Spinning Saw Corridor',
    motion_sensor: 'Motion Scanner Room',
    giant_boulder: 'Giant Boulder Run',
    vault_lock: 'Master Vault Lock',
  };

  const hintsVi: Record<T7DoorRoom['trapType'], string> = {
    lasers: `${heroName} bật nhảy nhịp nhàng qua tia laser!`,
    crusher: `${heroName} lách siêu tốc ngay trước khi máy sập!`,
    wrecking_balls: `Brik đỡ đòn giúp ${heroName} băng qua!`,
    fire_jets: `${heroName} canh đúng nhịp tắt lửa để vọt qua!`,
    gravity_flip: `${heroName} lộn trần nhà né sạch chướng ngại!`,
    moving_saws: `${heroName} nhảy dù bay qua lưỡi cưa!`,
    motion_sensor: `${heroName} trốn trong thùng gỗ đánh lừa camera!`,
    giant_boulder: `${heroName} bứt tốc bỏ xa tảng đá khổng lồ!`,
    vault_lock: `${heroName} giải mã khóa cuối — ${villainName} sụp đổ!`,
  };

  const hintsEn: Record<T7DoorRoom['trapType'], string> = {
    lasers: `${heroName} rhythm-hops under every laser beam!`,
    crusher: `${heroName} dashes clean before the smash!`,
    wrecking_balls: `Brik tanks the wrecking ball for ${heroName}!`,
    fire_jets: `${heroName} times the flame pause perfectly!`,
    gravity_flip: `${heroName} walks the ceiling upside-down!`,
    moving_saws: `${heroName} glides over the saws with a parachute!`,
    motion_sensor: `${heroName} hides inside a crate to fool scanners!`,
    giant_boulder: `${heroName} turbo-rolls ahead of the boulder!`,
    vault_lock: `${heroName} cracks the final vault — ${villainName} panics!`,
  };

  const rooms: T7DoorRoom[] = [];
  const chapters: PromptDirectorChapterPreview[] = [];
  let cursorSec = 0;

  for (let i = 0; i < count; i += 1) {
    const isLast = i === count - 1;
    const prevScenery = rooms[rooms.length - 1]?.scenery;
    const pickedBeat = selectBlueprintBeatWithSpec(blueprint, i, count);
    const seedBeat = pickedBeat?.seed ?? null;
    const seedSpec = pickedBeat?.spec;
    const desiredScenery = isLast ? 'treasure_vault' : seedBeat?.scenery ?? sceneries[i % sceneries.length]!;
    const scenery = pickNonRepeatingScenery(desiredScenery, prevScenery, sceneries);
    const trapType: T7DoorRoom['trapType'] = isLast ? 'vault_lock' : traps[i % traps.length]!;
    const doorNum =
      totalDoorsLabel > count
        ? isLast
          ? totalDoorsLabel
          : Math.max(1, Math.round(1 + (i / Math.max(1, count - 1)) * (totalDoorsLabel - 1)))
        : i + 1;
    const dur = durations[i]!;
    const title =
      seedBeat && !pickedBeat?.repeated
        ? lang === 'vi'
          ? `Cửa ${doorNum}: ${seedBeat.titleVi}`
          : `Door #${doorNum}: ${seedBeat.titleEn}`
        : lang === 'vi'
          ? `Cửa ${doorNum}: ${trapNamesVi[trapType]}`
          : `Door #${doorNum}: ${trapNamesEn[trapType]}`;

    rooms.push({
      roomNumber: doorNum,
      title,
      scenery,
      trapType,
      solutionHint: isLast
        ? lang === 'vi'
          ? twist.finaleCaptionVi(heroName, villainName)
          : twist.finaleCaptionEn(heroName, villainName)
        : seedBeat && !pickedBeat?.repeated
          ? lang === 'vi'
            ? seedBeat.captionVi
            : seedBeat.captionEn
          : lang === 'vi'
            ? hintsVi[trapType]
            : hintsEn[trapType],
      heroExpression: isLast ? 'eating' : seedSpec?.actors.heroExpression ?? (i % 3 === 1 ? 'surprised' : 'happy'),
      villainReaction: isLast ? 'panic' : seedSpec?.actors.villainExpression ?? (i === 0 ? 'smug' : i > count * 0.6 ? 'panic' : 'angry'),
      hasSplitScreen: i % 2 === 1 || isLast || Boolean(seedSpec?.hudCue?.showVexCam),
      durationSec: dur,
      bgmMood: seedSpec?.bgmMood ?? (isLast ? 'karma' : i > count * 0.65 ? 'intense' : 'scheming'),
      stageAction: seedSpec?.stageAction,
      beatSpec: seedSpec,
    });

    chapters.push({
      index: i + 1,
      timeSec: cursorSec,
      timestamp: formatTimestamp(cursorSec),
      title,
      scenery,
    });
    cursorSec += dur;
  }

  return {
    params: {
      facilityTitle: topic,
      totalDoorsLabel,
      towerCutawayEnabled: true,
      rooms,
      finalVaultRewardProp: twist.revealProp,
      finalRevealCaption:
        lang === 'vi'
          ? twist.finaleCaptionVi(heroName, villainName)
          : twist.finaleCaptionEn(heroName, villainName),
    },
    chapters,
  };
}

function buildT8TournamentParams(
  topic: string,
  durationSec: number,
  count: number,
  sceneries: SceneryTheme[],
  hero: CharacterConfig,
  villain: CharacterConfig,
  lang: 'vi' | 'en',
  rng: SeededRandom,
  blueprint: HarvestedStoryBlueprint | null,
  twist: SignatureTwistEngine,
): { params: T8Params; chapters: PromptDirectorChapterPreview[] } {
  const durations = distributeOrganicDurations(durationSec, count, rng, 1.35, blueprint?.pacingCurve ?? 'standard');
  const modes: T8RoundSpec['arenaMode'][] = [
    'shrinking_ring',
    'glass_bridge',
    'meteor_rain',
    'floor_is_lava',
    'laser_sweep',
  ];

  const modeNamesVi: Record<T8RoundSpec['arenaMode'], string> = {
    shrinking_ring: 'Vòng Bo Thu Hẹp',
    glass_bridge: 'Cầu Kính Sinh Tử',
    meteor_rain: 'Mưa Thiên Thạch',
    floor_is_lava: 'Sàn Dung Nham Nóng Chảy',
    laser_sweep: 'Quét Tia Laser Tốc Độ',
    final_duel: 'Chung Kết 1v1 Đỉnh Cao',
  };

  const modeNamesEn: Record<T8RoundSpec['arenaMode'], string> = {
    shrinking_ring: 'Shrinking Ring Showdown',
    glass_bridge: 'Glass Bridge Elimination',
    meteor_rain: 'Meteor Shower Chaos',
    floor_is_lava: 'Floor Is Molten Lava',
    laser_sweep: 'Hyper Laser Sweep',
    final_duel: 'Grand 1v1 Championship Duel',
  };

  const contestantCount = Math.min(32, Math.max(8, count * 2 + 4));
  const rivalNames = [
    'Zuzu', 'Kiro', 'Poko', 'Bloop', 'Mizu', 'Taro', 'Fizu', 'Lumo',
    'Neko', 'Sora', 'Kiki', 'Roku', 'Piko', 'Momo', 'Jiro', 'Yuzu',
    'Vivi', 'Dodo', 'Bubu', 'Tiki', 'Chibi', 'Koko', 'Riri', 'Zara',
    'Milo', 'Toto', 'Puff', 'Foxy', 'Lulu', 'Bibi',
  ];
  const rivalColors: Array<[string, string, string]> = [
    ['#E0F2FE', '#38BDF8', '#0369A1'],
    ['#FEF3C7', '#F59E0B', '#B45309'],
    ['#DCFCE7', '#22C55E', '#15803D'],
    ['#FCE7F3', '#EC4899', '#9D174D'],
    ['#EDE9FE', '#8B5CF6', '#5B21B6'],
    ['#FFEDD5', '#F97316', '#C2410C'],
  ];
  const accList: AccessoryType[] = ['none', 'cap', 'bow', 'antenna', 'halo', 'sprout'];

  const contestants: T8ContestantSpec[] = [
    {
      id: hero.id,
      name: hero.name,
      bodyInner: hero.palette.bodyInner,
      bodyMid: hero.palette.bodyMid,
      bodyOuter: hero.palette.bodyOuter,
      accessory: hero.accessory.type,
      powerStat: 88,
      speedStat: 94,
      isHero: true,
    },
    {
      id: villain.id,
      name: villain.name,
      bodyInner: villain.palette.bodyInner,
      bodyMid: villain.palette.bodyMid,
      bodyOuter: villain.palette.bodyOuter,
      accessory: villain.accessory.type,
      powerStat: 92,
      speedStat: 86,
      isVillain: true,
    },
  ];

  for (let i = 2; i < contestantCount; i += 1) {
    const col = rivalColors[(i - 2) % rivalColors.length]!;
    contestants.push({
      id: `rival_${i}`,
      name: rivalNames[(i - 2) % rivalNames.length]!,
      bodyInner: col[0],
      bodyMid: col[1],
      bodyOuter: col[2],
      accessory: accList[rng.int(0, accList.length - 1)]!,
      powerStat: rng.int(55, 89),
      speedStat: rng.int(55, 89),
    });
  }

  // Distribute eliminations so contestantCount -> 2 before final_duel -> 1 winner
  let remaining = contestantCount;
  const rounds: T8RoundSpec[] = [];
  const chapters: PromptDirectorChapterPreview[] = [];
  let cursorSec = 0;

  for (let i = 0; i < count; i += 1) {
    const isLast = i === count - 1;
    const pickedBeat = selectBlueprintBeatWithSpec(blueprint, i, count);
    const seedBeat = pickedBeat?.seed ?? null;
    const seedSpec = pickedBeat?.spec;
    const prevScenery = rounds[rounds.length - 1]?.scenery;
    const scenery = pickNonRepeatingScenery(seedBeat?.scenery ?? sceneries[i % sceneries.length]!, prevScenery, sceneries);
    const arenaMode: T8RoundSpec['arenaMode'] = isLast ? 'final_duel' : modes[i % modes.length]!;
    const roundsLeft = count - i;
    const elim = isLast
      ? Math.max(1, remaining - 1)
      : Math.max(1, Math.floor((remaining - 2) / Math.max(1, roundsLeft - 1)));
    remaining = Math.max(1, remaining - elim);
    const dur = durations[i]!;
    const title =
      seedBeat && !pickedBeat?.repeated
        ? lang === 'vi'
          ? seedBeat.titleVi
          : seedBeat.titleEn
        : lang === 'vi'
          ? `Vòng ${i + 1}: ${modeNamesVi[arenaMode]}`
          : `Round ${i + 1}: ${modeNamesEn[arenaMode]}`;

    rounds.push({
      roundNumber: i + 1,
      title,
      arenaMode,
      scenery,
      eliminationsCount: elim,
      durationSec: dur,
      bgmMood: seedSpec?.bgmMood ?? (isLast ? 'karma' : i > count * 0.5 ? 'intense' : 'playful'),
      stageAction: seedSpec?.stageAction,
      beatSpec: seedSpec,
    });

    chapters.push({
      index: i + 1,
      timeSec: cursorSec,
      timestamp: formatTimestamp(cursorSec),
      title,
      scenery,
    });
    cursorSec += dur;
  }

  return {
    params: {
      tournamentTitle: topic,
      contestantCount,
      contestants,
      rounds,
      winnerId: hero.id,
      trophyCaption:
        lang === 'vi'
          ? twist.finaleCaptionVi(hero.name, villain.name)
          : twist.finaleCaptionEn(hero.name, villain.name),
    },
    chapters,
  };
}

function buildT10BossRushParams(
  topic: string,
  durationSec: number,
  count: number,
  sceneries: SceneryTheme[],
  heroName: string,
  villainName: string,
  lang: 'vi' | 'en',
  rng: SeededRandom,
  blueprint: HarvestedStoryBlueprint | null,
  twist: SignatureTwistEngine,
): { params: T10Params; chapters: PromptDirectorChapterPreview[] } {
  const durations = distributeOrganicDurations(
    durationSec,
    count,
    rng,
    1.38,
    blueprint?.pacingCurve ?? 'exponential_ramp',
  );
  const patterns: T10BossSpec['attackPattern'][] = [
    'radial_orbs',
    'sweeping_laser',
    'meteor_slam',
    'minion_swarm',
    'dual_beams',
    'nova_storm',
  ];

  const bossArchetypes: Array<{
    nameVi: string;
    nameEn: string;
    titleVi: string;
    titleEn: string;
    colors: [string, string, string, string];
    acc: AccessoryType;
    upgradeVi: string;
    upgradeEn: string;
    icon: PropId;
  }> = [
    {
      nameVi: 'Golem Bê Tông',
      nameEn: 'Iron Crusher',
      titleVi: 'Kẻ Gác Cổng Thép',
      titleEn: 'Gatekeeper Titan',
      colors: ['#94A3B8', '#475569', '#1E293B', '#38BDF8'],
      acc: 'cap',
      upgradeVi: 'Búa Chấn Động Lv.2',
      upgradeEn: 'Shock Hammer Lv.2',
      icon: 'hammer',
    },
    {
      nameVi: 'Vua Bão Cát',
      nameEn: 'Pharaoh Dune',
      titleVi: 'Chúa Tể Kim Tự Tháp',
      titleEn: 'Pyramid Warlord',
      colors: ['#FDE68A', '#D97706', '#78350F', '#F59E0B'],
      acc: 'crown',
      upgradeVi: 'Khiên Phản Đòn Lv.3',
      upgradeEn: 'Reflect Shield Lv.3',
      icon: 'wooden_crate',
    },
    {
      nameVi: 'Quái Vật Băng Giá',
      nameEn: 'Frost Leviathan',
      titleVi: 'Bạo Chúa Nam Cực',
      titleEn: 'Glacier Colossus',
      colors: ['#E0F2FE', '#0284C7', '#0C4A6E', '#00E5FF'],
      acc: 'mini_horns',
      upgradeVi: 'Tên Lửa Băng Lv.4',
      upgradeEn: 'Cryo Missile Lv.4',
      icon: 'missile',
    },
    {
      nameVi: 'Lõi Dung Nham',
      nameEn: 'Magma Core',
      titleVi: 'Thần Núi Lửa',
      titleEn: 'Inferno Overlord',
      colors: ['#FED7AA', '#EA580C', '#7C2D12', '#FF4500'],
      acc: 'mini_horns',
      upgradeVi: 'Bom Nhiệt Hạch Lv.5',
      upgradeEn: 'Plasma Bomb Lv.5',
      icon: 'bomb',
    },
    {
      nameVi: 'Robot Laser X9',
      nameEn: 'Mecha Sentinel',
      titleVi: 'Cỗ Máy Thành Phố Neon',
      titleEn: 'Cyber City Enforcer',
      colors: ['#C4B5FD', '#6D28D9', '#2E1065', '#E879F9'],
      acc: 'antenna',
      upgradeVi: 'Pháo Laser Siêu Thanh Lv.6',
      upgradeEn: 'Hyper Laser Cannon Lv.6',
      icon: 'laser_beam',
    },
    {
      nameVi: `Omega ${villainName} Nova`,
      nameEn: `Omega ${villainName} Nova`,
      titleVi: 'Trùm Cuối Vũ Trụ',
      titleEn: 'Final Cosmic Overlord',
      colors: ['#581C87', '#1E0B36', '#090312', '#FF006E'],
      acc: 'crown',
      upgradeVi: 'Mặt Trời Tối Thượng MAX',
      upgradeEn: 'Mini-Sun Ultimate MAX',
      icon: 'mini_sun',
    },
  ];

  const bosses: T10BossSpec[] = [];
  const chapters: PromptDirectorChapterPreview[] = [];
  let cursorSec = 0;

  for (let i = 0; i < count; i += 1) {
    const isLast = i === count - 1;
    const arch = isLast
      ? bossArchetypes[bossArchetypes.length - 1]!
      : bossArchetypes[i % (bossArchetypes.length - 1)]!;
    const pickedBeat = selectBlueprintBeatWithSpec(blueprint, i, count);
    const seedBeat = pickedBeat?.seed ?? null;
    const seedSpec = pickedBeat?.spec;
    const prevScenery = bosses[bosses.length - 1]?.scenery;
    const scenery = pickNonRepeatingScenery(
      isLast ? 'deep_space_glass' : seedBeat?.scenery ?? sceneries[i % sceneries.length]!,
      prevScenery,
      sceneries,
    );
    const dur = durations[i]!;
    const suffix = !isLast && i >= bossArchetypes.length - 1 ? ` MK-${Math.floor(i / 5) + 1}` : '';
    const bossName = `${lang === 'vi' ? arch.nameVi : arch.nameEn}${suffix}`;
    const bossTitle =
      seedBeat && !pickedBeat?.repeated
        ? lang === 'vi'
          ? seedBeat.titleVi
          : seedBeat.titleEn
        : lang === 'vi'
          ? arch.titleVi
          : arch.titleEn;
    const maxHp = isLast ? Math.max(5000, count * 1200) : Math.round(350 * Math.pow(1.45, i));

    bosses.push({
      bossNumber: i + 1,
      name: bossName,
      title: bossTitle,
      scenery,
      maxHp,
      attackPattern: isLast ? 'nova_storm' : patterns[i % (patterns.length - 1)]!,
      bodyInner: arch.colors[0],
      bodyMid: arch.colors[1],
      bodyOuter: arch.colors[2],
      glowColor: arch.colors[3],
      accessory: arch.acc,
      rewardUpgradeName: lang === 'vi' ? arch.upgradeVi : arch.upgradeEn,
      rewardUpgradeIcon: seedBeat?.prop ?? arch.icon,
      durationSec: dur,
      bgmMood: seedSpec?.bgmMood ?? (isLast ? 'karma' : i > count * 0.5 ? 'intense' : 'scheming'),
      stageAction: seedSpec?.stageAction,
      beatSpec: seedSpec,
    });

    const chTitle =
      seedBeat && !pickedBeat?.repeated
        ? lang === 'vi'
          ? `${seedBeat.titleVi} (${maxHp} HP)`
          : `${seedBeat.titleEn} (${maxHp} HP)`
        : `Boss ${i + 1}: ${bossName} (${maxHp} HP)`;
    chapters.push({
      index: i + 1,
      timeSec: cursorSec,
      timestamp: formatTimestamp(cursorSec),
      title: chTitle,
      scenery,
    });
    cursorSec += dur;
  }

  return {
    params: {
      campaignTitle: topic,
      startingHeroPower: 100,
      showUpgradeShop: true,
      bosses,
      victoryBannerText:
        lang === 'vi'
          ? twist.finaleCaptionVi(heroName, villainName)
          : twist.finaleCaptionEn(heroName, villainName),
    },
    chapters,
  };
}

function buildT4GauntletParams(
  topic: string,
  durationSec: number,
  count: number,
  sceneries: SceneryTheme[],
  lang: 'vi' | 'en',
  rng: SeededRandom,
  blueprint: HarvestedStoryBlueprint | null,
): { params: T4Params; chapters: PromptDirectorChapterPreview[] } {
  const coldOpenSec = durationSec >= 30 ? 3 : 2;
  const durations = distributeOrganicDurations(
    Math.max(10, durationSec - coldOpenSec),
    count,
    rng,
    1.35,
    blueprint?.pacingCurve ?? 'standard',
  );
  const hazards: T4HazardType[] = [
    'gravity_crush',
    'lasers',
    'fire',
    'spikes',
    'ice',
    'wind',
    'black_hole',
    'boss_trap',
  ];
  const palettes: Array<[string, string, string]> = [
    ['#0F172A', '#1E3A8A', '#38BDF8'],
    ['#431407', '#9A3412', '#FB923C'],
    ['#1E1B4B', '#4C1D95', '#A855F7'],
    ['#064E3B', '#047857', '#34D399'],
    ['#450A0A', '#991B1B', '#F87171'],
    ['#172554', '#1E40AF', '#60A5FA'],
  ];

  const levels: T4GauntletLevel[] = [];
  const chapters: PromptDirectorChapterPreview[] = [];
  let cursorSec = 0;
  let livesLost = 0;
  const maxLosses = Math.min(9, Math.max(3, count - 2));

  for (let i = 0; i < count; i += 1) {
    const isLast = i === count - 1;
    const pickedBeat = selectBlueprintBeatWithSpec(blueprint, i, count);
    const seedBeat = pickedBeat?.seed ?? null;
    const seedSpec = pickedBeat?.spec;
    const prevScenery = chapters[chapters.length - 1]?.scenery;
    const scenery = pickNonRepeatingScenery(seedBeat?.scenery ?? sceneries[i % sceneries.length]!, prevScenery, sceneries);
    const loc = getSceneryLabel(scenery, lang);
    const pal = palettes[i % palettes.length]!;
    const hazard = isLast ? 'boss_trap' : hazards[i % (hazards.length - 1)]!;
    const losesLife = !isLast && i > 0 && livesLost < maxLosses && (i % 2 === 1 || livesLost < Math.floor(i * 0.7));
    if (losesLife) livesLost += 1;
    const grav = Number((1.6 + i * 2.4).toFixed(1));
    const dur = durations[i]!;
    const name =
      seedBeat && !pickedBeat?.repeated
        ? lang === 'vi'
          ? seedBeat.titleVi
          : seedBeat.titleEn
        : lang === 'vi'
          ? `Màn ${i + 1}: ${loc}`
          : `Stage ${i + 1}: ${loc}`;

    levels.push({
      levelNumber: i + 1,
      name,
      statLabel: seedBeat?.statLabel ?? `${grav} m/s²`,
      gravityMul: Number((0.4 + i * 0.28).toFixed(2)),
      hazardType: hazard,
      hazardIntensity: Number(Math.min(1, 0.35 + (i / Math.max(1, count - 1)) * 0.65).toFixed(2)),
      backgroundColorTop: pal[0],
      backgroundColorBottom: pal[1],
      accentColor: pal[2],
      durationSec: dur,
      losesLife,
      nearMiss: !losesLife && i > 0,
      villainSabotage: i % 3 === 2 || isLast,
      gagProp: seedSpec?.props[0]?.propId ?? seedBeat?.prop,
      bgmMood: seedSpec?.bgmMood ?? (isLast ? 'karma' : i > count * 0.6 ? 'intense' : 'playful'),
      isBoss: isLast,
      scenery,
      stageAction: seedSpec?.stageAction,
      beatSpec: seedSpec,
    });

    chapters.push({
      index: i + 1,
      timeSec: i === 0 ? 0 : cursorSec + coldOpenSec,
      timestamp: formatTimestamp(i === 0 ? 0 : cursorSec + coldOpenSec),
      title: name,
      scenery,
    });
    cursorSec += dur;
  }

  return {
    params: {
      theme: 'planets_gravity',
      startingLives: 10,
      coldOpenDurationSec: coldOpenSec,
      coldOpenHeadline: topic.toUpperCase().slice(0, 38),
      showProgressBar: true,
      levels,
      endingOutcome: 'clutch_victory',
    },
    chapters,
  };
}

function mapActionToT5Solution(
  action: BeatStageAction | undefined,
  fallback: T5SolutionType,
): T5SolutionType {
  switch (action) {
    case 'disguise_scan':
      return 'disguise';
    case 'operate_prop':
      return 'button_accident';
    case 'dodge_obstacle':
      return fallback === 'squeeze_under' ? 'squeeze_under' : 'bounce_over';
    case 'walk_to_prop':
      return 'donut_bait';
    case 'karma_backfire':
      return 'ricochet';
    case 'split_multiply':
      return 'brik_smash';
    case 'elevator_transit':
      return 'parachute_drift';
    default:
      return fallback;
  }
}

function buildT5HeistParams(
  topic: string,
  durationSec: number,
  count: number,
  sceneries: SceneryTheme[],
  heroName: string,
  villainName: string,
  lang: 'vi' | 'en',
  rng: SeededRandom,
  blueprint: HarvestedStoryBlueprint | null,
  twist: SignatureTwistEngine,
): { params: T5Params; chapters: PromptDirectorChapterPreview[] } {
  const overviewSec = durationSec >= 30 ? 3 : 2;
  const durations = distributeOrganicDurations(
    Math.max(10, durationSec - overviewSec),
    count,
    rng,
    1.38,
    blueprint?.pacingCurve ?? 'emotional_breather',
  );
  const props: PropId[] = ['laser_beam', 'padlock', 'security_camera', 'trap', 'wooden_crate', 'alarm_light', 'vault_door'];
  const solutions: T5SolutionType[] = [
    'bounce_over',
    'brik_smash',
    'disguise',
    'squeeze_under',
    'parachute_drift',
    'donut_bait',
    'button_accident',
    'ricochet',
  ];
  const accents = ['#38BDF8', '#F59E0B', '#A855F7', '#22C55E', '#EC2926', '#00E5FF'];

  const stages: T5HeistStage[] = [];
  const chapters: PromptDirectorChapterPreview[] = [];
  let cursorSec = 0;

  for (let i = 0; i < count; i += 1) {
    const isLast = i === count - 1;
    const pickedBeat = selectBlueprintBeatWithSpec(blueprint, i, count);
    const seedBeat = pickedBeat?.seed ?? null;
    const seedSpec = pickedBeat?.spec;
    const prevScenery = chapters[chapters.length - 1]?.scenery;
    const scenery = pickNonRepeatingScenery(seedBeat?.scenery ?? sceneries[i % sceneries.length]!, prevScenery, sceneries);
    const loc = getSceneryLabel(scenery, lang);
    const dur = durations[i]!;
    const name =
      seedBeat && !pickedBeat?.repeated
        ? lang === 'vi'
          ? seedBeat.titleVi
          : seedBeat.titleEn
        : lang === 'vi'
          ? isLast
            ? `Cấp ${i + 1}: Cửa Két Sắt Tối Mật`
            : `Cấp ${i + 1}: Bảo Mật ${loc}`
          : isLast
            ? `Level ${i + 1}: Master Secret Vault`
            : `Level ${i + 1}: ${loc} Defense`;

    const fallbackSol = solutions[i % solutions.length]!;
    const solutionType = i < solutions.length ? fallbackSol : mapActionToT5Solution(seedSpec?.stageAction, fallbackSol);

    stages.push({
      stageNumber: i + 1,
      name,
      locationLabel: loc,
      scenery,
      obstacleProp: isLast ? 'vault_door' : seedBeat?.prop ?? props[i % (props.length - 1)]!,
      solutionType,
      setupCaption:
        lang === 'vi' ? `${villainName} khóa chặt lớp #${i + 1}!` : `${villainName} locks Stage #${i + 1}!`,
      solutionCaption:
        seedBeat && !pickedBeat?.repeated
          ? lang === 'vi'
            ? seedBeat.captionVi
            : seedBeat.captionEn
          : lang === 'vi'
            ? `${heroName} vượt ải siêu mượt!`
            : `${heroName} outsmarts the defense!`,
      villainReaction: isLast ? 'panic' : seedSpec?.actors.villainExpression ?? (i === 0 ? 'smug' : i > count * 0.5 ? 'panic' : 'angry'),
      durationSec: dur,
      accentColor: accents[i % accents.length]!,
      mapPos: {
        x: Number((0.14 + (i / Math.max(1, count - 1)) * 0.72).toFixed(2)),
        y: Number((0.68 - (i % 3) * 0.16).toFixed(2)),
      },
      bgmMood: seedSpec?.bgmMood ?? (isLast ? 'karma' : i > count * 0.6 ? 'intense' : 'scheming'),
      stageAction: seedSpec?.stageAction,
      beatSpec: seedSpec,
    });

    chapters.push({
      index: i + 1,
      timeSec: i === 0 ? 0 : cursorSec + overviewSec,
      timestamp: formatTimestamp(i === 0 ? 0 : cursorSec + overviewSec),
      title: name,
      scenery,
    });
    cursorSec += dur;
  }

  return {
    params: {
      theme: 'security_vault',
      overviewDurationSec: overviewSec,
      mapTitle: topic.toUpperCase().slice(0, 36),
      splitScreenEnabled: true,
      stages,
      secretReveal: {
        title: lang === 'vi' ? twist.labelVi : twist.labelEn,
        prop: twist.revealProp,
        caption:
          lang === 'vi'
            ? twist.finaleCaptionVi(heroName, villainName)
            : twist.finaleCaptionEn(heroName, villainName),
        villainExpression: 'panic',
        heroExpression: 'eating',
      },
    },
    chapters,
  };
}

function buildT6SizeParams(
  durationSec: number,
  lang: 'vi' | 'en',
  villainName: string,
  sceneries: SceneryTheme[] = [],
  blueprint: HarvestedStoryBlueprint | null = null,
): { params: T6Params; chapters: PromptDirectorChapterPreview[] } {
  const chapterDefs: Array<{
    titleVi: string;
    titleEn: string;
    top: string;
    bottom: string;
    mood: BgmMood;
    scenery: SceneryTheme;
    variant?: SceneryVariant;
    items: Array<{ nameVi: string; nameEn: string; log10: number; size: string; color: string; prop?: PropId; gag: T6GagType; isInf?: boolean }>;
  }> = [
    {
      titleVi: 'Thế Giới Vi Mô',
      titleEn: 'Micro World',
      top: '#0C1B33',
      bottom: '#070E1B',
      mood: 'playful',
      scenery: 'laser_lab',
      items: [
        { nameVi: 'Hạt Đường Nhỏ', nameEn: 'Sugar Crystal', log10: -4, size: '0.1 mm', color: '#E0FBFC', gag: 'none' },
        { nameVi: 'Hạt Cát Vàng', nameEn: 'Sand Grain', log10: -3, size: '1 mm', color: '#FDE68A', gag: 'none' },
        { nameVi: 'Viên Kẹo Dẻo', nameEn: 'Gummy Drop', log10: -2, size: '1.5 cm', color: '#FF8FA3', gag: 'none' },
      ],
    },
    {
      titleVi: 'Đồ Ăn & Vật Dụng',
      titleEn: 'Everyday Snacks',
      top: '#1E293B',
      bottom: '#0F172A',
      mood: 'playful',
      scenery: 'sunny_village',
      variant: 'picnic_meadow',
      items: [
        { nameVi: 'Star-Donut Siêu Cay', nameEn: 'Spicy Star-Donut', log10: -1, size: '12 cm', color: '#FF6B35', prop: 'star_donut', gag: 'spicy_fire' },
        { nameVi: 'Bánh Sinh Nhật', nameEn: 'Birthday Cake', log10: -0.5, size: '35 cm', color: '#F472B6', prop: 'birthday_cake', gag: 'none' },
        { nameVi: 'Khối Brik Cứng', nameEn: 'Solid Brik Block', log10: 0, size: '1.2 m', color: '#64748B', gag: 'hard_tooth_break' },
      ],
    },
    {
      titleVi: 'Công Trình & Đô Thị',
      titleEn: 'Mega Landmarks',
      top: '#1E1B4B',
      bottom: '#09071A',
      mood: 'scheming',
      scenery: 'neon_cyber_city',
      items: [
        { nameVi: 'Ngôi Nhà Ấm Cúng', nameEn: 'Cozy House', log10: 1.1, size: '12 m', color: '#38BDF8', prop: 'house', gag: 'none' },
        { nameVi: 'Tháp Két Sắt Vex', nameEn: `${villainName}'s Vault Tower`, log10: 2.5, size: '320 m', color: '#A855F7', prop: 'vault_door', gag: 'none' },
        { nameVi: 'Núi Lửa Khổng Lồ', nameEn: 'Giant Volcano', log10: 3.9, size: '8 km', color: '#F97316', gag: 'spicy_fire' },
      ],
    },
    {
      titleVi: 'Quy Mô Hành Tinh',
      titleEn: 'Planetary Scale',
      top: '#172554',
      bottom: '#090E23',
      mood: 'intense',
      scenery: 'deep_space_glass',
      variant: 'moon_surface',
      items: [
        { nameVi: 'Mặt Trăng', nameEn: 'The Moon', log10: 6.5, size: '3,474 km', color: '#CBD5E1', gag: 'none' },
        { nameVi: 'Hành Tinh Trái Đất', nameEn: 'Planet Earth', log10: 7.1, size: '12,742 km', color: '#38BDF8', prop: 'earth_globe', gag: 'villain_steal' },
        { nameVi: 'Mặt Trời Rực Cháy', nameEn: 'The Sun', log10: 9.1, size: '1.39M km', color: '#FFD166', prop: 'mini_sun', gag: 'spicy_fire' },
      ],
    },
    {
      titleVi: 'Thiên Hà & Vũ Trụ',
      titleEn: 'Galaxies & Cosmos',
      top: '#2E1065',
      bottom: '#0B0418',
      mood: 'intense',
      scenery: 'gravity_chamber',
      items: [
        { nameVi: 'Hố Đen Siêu Lớn', nameEn: 'Supermassive Black Hole', log10: 13.8, size: '400 AU', color: '#7C3AED', gag: 'none' },
        { nameVi: 'Ngân Hà Milky Way', nameEn: 'Milky Way Galaxy', log10: 21.0, size: '105,700 ly', color: '#818CF8', gag: 'none' },
        { nameVi: `Vũ Trụ Riêng Của ${villainName}`, nameEn: `${villainName}-Only Universe`, log10: 26.9, size: '93B ly', color: '#FF006E', gag: 'villain_universe' },
      ],
    },
    {
      titleVi: 'Vượt Qua Đa Vũ Trụ',
      titleEn: 'Beyond Multiverse',
      top: '#4C0519',
      bottom: '#140309',
      mood: 'karma',
      scenery: 'deep_space_glass',
      items: [
        { nameVi: 'Đa Vũ Trụ Lượng Tử', nameEn: 'Quantum Multiverse', log10: 31, size: '10^31 m', color: '#2DD4BF', gag: 'none' },
        { nameVi: 'Vô Cực Tuyệt Đối', nameEn: 'Absolute Infinity', log10: 35, size: '∞', color: '#FFD166', gag: 'none', isInf: true },
      ],
    },
  ];

  const selectedChapters = durationSec <= 45 ? chapterDefs.slice(0, 4) : chapterDefs;
  const totalItems = selectedChapters.reduce((acc, c) => acc + c.items.length, 0);
  const perItemSec = Math.max(2, durationSec / Math.max(1, totalItems));

  const chapters: T6SizeChapter[] = [];
  const previews: PromptDirectorChapterPreview[] = [];
  const cosmicSceneryCycle: readonly SceneryTheme[] = [
    'deep_space_glass',
    'gravity_chamber',
    'neon_cyber_city',
    'laser_lab',
  ];
  let cursorSec = 0;
  let globalItemIdx = 0;
  const storyBeats = blueprint?.storyBeats ?? [];

  selectedChapters.forEach((ch, idx) => {
    const prevScenery = chapters[chapters.length - 1]?.scenery;
    const rawScenery = ch.scenery ?? sceneries[idx % Math.max(1, sceneries.length)] ?? 'deep_space_glass';
    const chScenery = pickNonRepeatingScenery(rawScenery, prevScenery, cosmicSceneryCycle);
    const title = lang === 'vi' ? ch.titleVi : ch.titleEn;
    previews.push({
      index: idx + 1,
      timeSec: Math.round(cursorSec),
      timestamp: formatTimestamp(cursorSec),
      title,
      scenery: chScenery,
    });
    chapters.push({
      chapterNumber: idx + 1,
      title,
      backgroundColorTop: ch.top,
      backgroundColorBottom: ch.bottom,
      bgmMood: ch.mood,
      scenery: chScenery,
      variant: ch.variant,
      items: ch.items.map((it) => {
        const beatSpec =
          storyBeats.length > 0
            ? storyBeats[Math.min(storyBeats.length - 1, Math.floor((globalItemIdx / Math.max(1, totalItems)) * storyBeats.length))]
            : undefined;
        globalItemIdx += 1;
        cursorSec += perItemSec;
        return {
          name: lang === 'vi' ? it.nameVi : it.nameEn,
          log10Meters: it.log10,
          displaySize: it.size,
          isInfinity: it.isInf,
          color: it.color,
          propId: it.prop ?? beatSpec?.props[0]?.propId,
          gag: it.gag,
          durationSec: Number(perItemSec.toFixed(2)),
          scenery: chScenery,
          variant: ch.variant,
          stageAction: beatSpec?.stageAction,
          beatSpec,
        };
      }),
    });
  });

  return {
    params: {
      mode: 'eat_everything',
      unitSystem: 'metric_scientific',
      chapters,
    },
    chapters: previews,
  };
}

function mapPropToWeapon(prop: PropId | undefined, fallback: WeaponId): WeaponId {
  switch (prop) {
    case 'knife':
    case 'hammer':
    case 'trap':
    case 'bomb':
    case 'missile':
    case 'laser_beam':
    case 'mini_sun':
      return prop;
    case 'vault_door':
    case 'padlock':
      return 'trap';
    case 'earth_globe':
      return 'mini_sun';
    case 'security_camera':
    case 'alarm_light':
      return 'laser_beam';
    default:
      return fallback;
  }
}

function mapSceneryToDramaEnv(scenery: SceneryTheme, beatText: string): { env: DramaEnvironment; variant: SceneryVariant } {
  const lower = beatText.toLowerCase();
  if (lower.includes('birthday') || lower.includes('cake') || lower.includes('party') || lower.includes('tiec') || lower.includes('sinh nhat')) {
    return { env: 'birthday_room', variant: 'party_room' };
  }
  switch (scenery) {
    case 'concrete_vault':
    case 'laser_lab':
    case 'gravity_chamber':
    case 'furnace_boiler':
      return { env: 'prison_cell', variant: 'prison_cell' };
    case 'night_yard':
      return { env: 'rainy_street', variant: 'rainy_suburb' };
    case 'ocean_harbor':
    case 'ancient_temple':
      return { env: 'sunny_park', variant: 'picnic_meadow' };
    case 'treasure_vault':
      return { env: 'luxury_mansion', variant: 'cozy_living_room' };
    default:
      return { env: 'cozy_house', variant: 'cozy_living_room' };
  }
}

function buildShortTemplateParams(
  templateId: 'T1_ShortsPhysicsNote' | 'T2_ShortsMultiplier' | 'T3_ShortsDrama3Part',
  topic: string,
  durationSec: number,
  sceneries: SceneryTheme[],
  heroName: string,
  villainName: string,
  lang: 'vi' | 'en',
  rng: SeededRandom,
  blueprint: HarvestedStoryBlueprint | null,
  twist: SignatureTwistEngine,
  format: VideoFormat = '9:16',
): { params: Record<string, unknown>; chapters: PromptDirectorChapterPreview[]; partBadge: 'PART 1' | 'PART 2' | 'PART 3 (FINAL)' | null } {
  const storyBeats = blueprint?.storyBeats ?? [];
  const leadScenery = sceneries[0] ?? blueprint?.scenerySequence[0] ?? 'neon_cyber_city';

  if (templateId === 'T1_ShortsPhysicsNote') {
    const foldedTopic = foldVietnamese(`${topic} ${blueprint?.ruleMechanic ?? ''}`);
    const variant: T1Params['variant'] = /multiply|nhan|split|x2|x3/.test(foldedTopic)
      ? 'multiply_on_hit'
      : /gravity|trong luc|jump/.test(foldedTopic)
        ? 'gravity_jump'
        : 'grow_on_miss';
    const isPolygon = /hex|oct|poly|da giac|vuong|square/.test(foldedTopic);
    const p: T1Params = {
      variant,
      cageShape: isPolygon ? 'polygon' : 'circle',
      cageSides: isPolygon ? (rng.chance(0.5) ? 6 : 8) : 12,
      cageRotationSpeed: 0.85,
      cageRadiusRatio: 0.37,
      growthRatePercent: 11.5,
      multiplyFactor: 2,
      gravity: 900,
      restitution: 0.98,
      initialSpeed: 760,
      maxPhysicsBodies: 120,
      shatterAtProgress: 0.86,
      crackHitsThreshold: 18,
      counterLabel: lang === 'vi' ? 'NÉ ĐÒN' : 'DODGES',
      climaxTitle: lang === 'vi' ? 'VỠ LỒNG!' : 'CAGE SHATTERED!',
      scenery: leadScenery,
    };

    const chapters: PromptDirectorChapterPreview[] =
      storyBeats.length >= 3
        ? storyBeats.map((b, idx) => {
            const t = Math.round((idx / Math.max(1, storyBeats.length)) * durationSec);
            return {
              index: idx + 1,
              timeSec: t,
              timestamp: formatTimestamp(t),
              title: lang === 'vi' ? b.titleVi : b.titleEn,
              scenery: b.scenery,
            };
          })
        : [
            { index: 1, timeSec: 0, timestamp: '0:00', title: topic, scenery: leadScenery },
            {
              index: 2,
              timeSec: Math.round(durationSec * 0.5),
              timestamp: formatTimestamp(durationSec * 0.5),
              title: lang === 'vi' ? 'Tăng tốc tối đa' : 'Maximum Speed',
              scenery: sceneries[1 % sceneries.length] ?? leadScenery,
            },
            {
              index: 3,
              timeSec: Math.round(durationSec * 0.85),
              timestamp: formatTimestamp(durationSec * 0.85),
              title: lang === 'vi' ? 'Vỡ lồng cao trào' : 'Cage Shatter Finale',
              scenery: sceneries[2 % sceneries.length] ?? leadScenery,
            },
          ];

    p.chapters = chapters.map((c) => ({ title: c.title, scenery: c.scenery }));
    return {
      params: p as unknown as Record<string, unknown>,
      chapters,
      partBadge: null,
    };
  }

  if (templateId === 'T2_ShortsMultiplier') {
    const defaultWeapons: WeaponId[] = ['knife', 'hammer', 'trap', 'bomb', 'missile', 'laser_beam', 'mini_sun'];
    const tierCount = storyBeats.length >= 4 ? storyBeats.length : defaultWeapons.length;
    const tierDur = Math.max(2, Number((durationSec / tierCount).toFixed(2)));
    const tiers: T2EscalationTier[] = [];
    for (let idx = 0; idx < tierCount; idx += 1) {
      const beatSpec = storyBeats[idx];
      const fallbackWeapon = defaultWeapons[idx % defaultWeapons.length]!;
      const weapon = mapPropToWeapon(beatSpec?.props[0]?.propId, fallbackWeapon);
      const tierScenery = beatSpec?.scenery ?? sceneries[idx % Math.max(1, sceneries.length)] ?? 'concrete_vault';
      tiers.push({
        name: beatSpec
          ? lang === 'vi'
            ? beatSpec.titleVi
            : beatSpec.titleEn
          : `TIER ${idx + 1}: ${weapon.toUpperCase()}`,
        weapon,
        durationSec: tierDur,
        targetCount: Math.pow(10, Math.min(6, idx + 1)),
        villainExpression: beatSpec?.actors.villainExpression ?? (idx > 3 ? 'panic' : 'evil'),
        heroExpression: beatSpec?.actors.heroExpression ?? 'happy',
        bgmMood: beatSpec?.bgmMood ?? (idx > 4 ? 'intense' : 'scheming'),
        popupText: beatSpec?.hudCue?.popupText,
        scenery: tierScenery,
        stageAction: beatSpec?.stageAction,
        beatSpec,
      });
    }

    const foldedMech = foldVietnamese(`${topic} ${blueprint?.ruleMechanic ?? ''}`);
    const ruleMode: T2Params['ruleMode'] = /grow|size|bigger|lon hon|to hon/.test(foldedMech)
      ? 'grow_size'
      : 'multiply_count';
    const rawRuleLabel = blueprint
      ? (lang === 'vi' ? blueprint.hookVi : blueprint.hookEn)
          .replace(/\bPIP\b/g, heroName.toUpperCase())
          .replace(/\bVEX\b/g, villainName.toUpperCase())
      : '';
    const p: T2Params = {
      ruleMode,
      ruleLabel:
        rawRuleLabel.trim().length > 0
          ? rawRuleLabel.slice(0, 42)
          : lang === 'vi'
            ? `MỖI ĐÒN = x2 ${heroName.toUpperCase()}`
            : `EVERY HIT = x2 ${heroName.toUpperCase()}`,
      multiplierPerTier: 2,
      tiers,
      maxVisualBodies: 180,
      climaxCrushDurationSec: Math.min(4, durationSec * 0.15),
      counterLabel: heroName.toUpperCase(),
      scenery: tiers[0]?.scenery ?? 'concrete_vault',
      variant: 'brick_workshop',
    };
    return {
      params: p as unknown as Record<string, unknown>,
      chapters: tiers.map((t, idx) => {
        const ts = idx === 0 ? 0 : Math.round(idx * tierDur);
        return {
          index: idx + 1,
          timeSec: ts,
          timestamp: formatTimestamp(ts),
          title: t.name,
          scenery: t.scenery,
        };
      }),
      partBadge: null,
    };
  }

  // T3_ShortsDrama3Part
  const floorYRatio = format === '9:16' ? 0.64 : 0.76;
  const r = format === '9:16' ? 54 : 62;
  const arenaH = format === '9:16' ? 1920 : 1080;
  const heroGroundY = Number((floorYRatio - r / arenaH).toFixed(3));
  const villainGroundY = Number((floorYRatio - (r * 1.12) / arenaH).toFixed(3));

  const foldedPrompt = foldVietnamese(topic);
  const partMatch = /\b(?:part|phan)\s*(1|2|3)\b/.exec(foldedPrompt);
  const partNumber: 1 | 2 | 3 =
    blueprint?.sourceProvenance?.seriesPartGroup?.partNumber ??
    (partMatch?.[1] === '2' ? 2 : partMatch?.[1] === '3' ? 3 : 1);
  const partBadge: 'PART 1' | 'PART 2' | 'PART 3 (FINAL)' =
    partNumber === 1 ? 'PART 1' : partNumber === 2 ? 'PART 2' : 'PART 3 (FINAL)';

  let scenes: T3DramaScene[];
  if (storyBeats.length >= 2) {
    const totalRawDur = storyBeats.reduce((sum, b) => sum + Math.max(1, b.durationSec), 0);
    let cursor = 0;
    scenes = storyBeats.map((b, idx) => {
      const isLast = idx === storyBeats.length - 1;
      const segDur = isLast
        ? Math.max(1, Number((durationSec - cursor).toFixed(2)))
        : Math.max(1, Number(((Math.max(1, b.durationSec) / totalRawDur) * durationSec).toFixed(2)));
      const startSec = Number(cursor.toFixed(2));
      const endSec = isLast ? durationSec : Number((cursor + segDur).toFixed(2));
      cursor = endSec;

      const envInfo = mapSceneryToDramaEnv(b.scenery, `${b.titleEn} ${b.props.map((pr) => pr.propId).join(' ')}`);
      const cameraFocus: T3DramaBeat['cameraFocus'] =
        b.camera === 'closeup_reaction'
          ? 'hero'
          : b.camera === 'pip_villain_cam'
            ? 'villain'
            : 'center';

      return {
        id: `scene_${idx + 1}`,
        environment: envInfo.env,
        weather: b.weather,
        startSec,
        endSec,
        scenery: b.scenery,
        variant: envInfo.variant,
        beats: [
          {
            timeSec: startSec,
            durationSec: Math.max(1, Number((endSec - startSec).toFixed(2))),
            caption: lang === 'vi' ? b.titleVi : b.titleEn,
            heroTarget: { x: b.actors.heroEnd.x, y: heroGroundY },
            villainTarget: { x: b.actors.villainEnd.x, y: villainGroundY },
            heroExpression: b.actors.heroExpression,
            villainExpression: b.actors.villainExpression,
            cameraZoom: b.camera === 'closeup_reaction' ? 1.14 : b.camera === 'wide_establishing' ? 0.96 : 1.04,
            cameraFocus,
            sfx: b.sfxCue,
            bgmMood: b.bgmMood,
            props: b.props.map((pr) => ({ propId: pr.propId, pos: pr.pos, scale: 1 })),
            stageAction: b.stageAction,
            beatSpec: b,
            variant: envInfo.variant,
          },
        ],
      };
    });
  } else {
    const envs: DramaEnvironment[] = ['cozy_house', 'rainy_street', 'sunny_park', 'luxury_mansion'];
    const segDur = Math.max(4, Math.round(durationSec / 4));
    scenes = envs.map((env, idx) => {
      const startSec = idx * segDur;
      const endSec = idx === envs.length - 1 ? durationSec : (idx + 1) * segDur;
      const mappedScenery = sceneries[idx % Math.max(1, sceneries.length)] ?? 'sunny_village';
      return {
        id: `scene_${idx + 1}`,
        environment: env,
        weather: env === 'rainy_street' ? 'rain' : idx === 3 ? 'confetti' : 'clear',
        startSec,
        endSec,
        scenery: mappedScenery,
        beats: [
          {
            timeSec: startSec,
            durationSec: Math.max(1, endSec - startSec),
            caption:
              lang === 'vi'
                ? idx === 0
                  ? `${heroName} chia sẻ Star-Donut`
                  : idx === 1
                    ? `${villainName} nổi cơn ghen tức!`
                    : idx === 2
                      ? `${heroName} đứng lên làm lại!`
                      : `${heroName} thành công rực rỡ!`
                : idx === 0
                  ? `${heroName} shares a Star-Donut`
                  : idx === 1
                    ? `${villainName} gets jealous!`
                    : idx === 2
                      ? `${heroName} bounces back!`
                      : `${heroName} wins big!`,
            heroExpression: idx === 1 ? 'crying' : idx === 3 ? 'happy' : 'surprised',
            villainExpression: idx === 3 ? 'panic' : idx === 1 ? 'evil' : 'smug',
            heroTarget: { x: 0.34, y: heroGroundY },
            villainTarget: { x: 0.72, y: villainGroundY },
            cameraFocus: idx === 1 ? 'villain' : idx === 3 ? 'hero' : 'center',
            stageAction: idx === 0 ? 'enter_left' : idx === 1 ? 'operate_prop' : idx === 2 ? 'walk_to_prop' : 'twist_reveal',
            bgmMood: idx === 3 ? 'karma' : idx === 1 ? 'intense' : 'playful',
            sfx: idx === 1 ? 'heart_break' : idx === 3 ? 'victory_jingle' : 'pop',
          },
        ],
      };
    });
  }

  const cliffhanger =
    blueprint && ((lang === 'vi' ? blueprint.ctaPromptVi : blueprint.ctaPromptEn)?.trim().length ?? 0) > 0
      ? (lang === 'vi' ? blueprint.ctaPromptVi : blueprint.ctaPromptEn)!
      : lang === 'vi'
        ? twist.endingCardVi(heroName, villainName)
        : twist.endingCardEn(heroName, villainName);

  const p: T3Params = {
    partNumber,
    seriesTitle: topic.toUpperCase().slice(0, 32),
    cliffhangerText: cliffhanger,
    scenes,
  };
  return {
    params: p as unknown as Record<string, unknown>,
    chapters: scenes.map((s, idx) => ({
      index: idx + 1,
      timeSec: Math.round(s.startSec),
      timestamp: formatTimestamp(s.startSec),
      title: s.beats[0]?.caption ?? `Scene ${idx + 1}`,
      scenery: s.scenery,
    })),
    partBadge,
  };
}

export function extractChapterOutline(config: EpisodeConfig): PromptDirectorChapterPreview[] {
  const p = config.params as Record<string, unknown>;
  const out: PromptDirectorChapterPreview[] = [];

  const pushAccumulated = (
    items: Array<Record<string, unknown>>,
    defaultPrefix: string,
    initialOffsetSec = 0,
  ): void => {
    let cursor = 0;
    const avgDur = Math.max(1, (config.durationSec - initialOffsetSec) / Math.max(1, items.length));
    items.forEach((item, idx) => {
      const t = idx === 0 ? 0 : Math.min(config.durationSec - 1, Math.round(cursor + initialOffsetSec));
      const title =
        typeof item.title === 'string'
          ? item.title
          : typeof item.name === 'string'
            ? item.name
            : `${defaultPrefix} ${idx + 1}`;
      const scenery = typeof item.scenery === 'string' ? (item.scenery as SceneryTheme) : undefined;
      out.push({
        index: idx + 1,
        timeSec: t,
        timestamp: formatTimestamp(t),
        title,
        scenery,
      });
      const dur = typeof item.durationSec === 'number' && item.durationSec > 0 ? item.durationSec : avgDur;
      cursor += dur;
    });
  };

  if (Array.isArray(p.acts) && p.acts.length > 0) {
    pushAccumulated(p.acts as Array<Record<string, unknown>>, 'Act');
  } else if (Array.isArray(p.rooms) && p.rooms.length > 0) {
    pushAccumulated(p.rooms as Array<Record<string, unknown>>, 'Door');
  } else if (Array.isArray(p.rounds) && p.rounds.length > 0) {
    pushAccumulated(p.rounds as Array<Record<string, unknown>>, 'Round');
  } else if (Array.isArray(p.bosses) && p.bosses.length > 0) {
    pushAccumulated(p.bosses as Array<Record<string, unknown>>, 'Boss');
  } else if (Array.isArray(p.stages) && p.stages.length > 0) {
    const ov = typeof p.overviewDurationSec === 'number' ? p.overviewDurationSec : 0;
    pushAccumulated(p.stages as Array<Record<string, unknown>>, 'Stage', ov);
  } else if (Array.isArray(p.levels) && p.levels.length > 0) {
    const co = typeof p.coldOpenDurationSec === 'number' ? p.coldOpenDurationSec : 0;
    pushAccumulated(p.levels as Array<Record<string, unknown>>, 'Level', co);
  } else if (Array.isArray(p.chapters) && p.chapters.length > 0) {
    pushAccumulated(p.chapters as Array<Record<string, unknown>>, 'Chapter');
  } else if (Array.isArray(p.scenes) && p.scenes.length > 0) {
    (p.scenes as Array<Record<string, unknown>>).forEach((sc, idx) => {
      const t = typeof sc.startSec === 'number' ? Math.round(sc.startSec) : Math.round((idx / Math.max(1, (p.scenes as unknown[]).length)) * config.durationSec);
      out.push({
        index: idx + 1,
        timeSec: t,
        timestamp: formatTimestamp(t),
        title: typeof sc.caption === 'string' ? sc.caption : `Scene ${idx + 1}`,
      });
    });
  } else {
    out.push({ index: 1, timeSec: 0, timestamp: '0:00', title: config.title });
  }

  return out;
}

export function compileLongFormPromptWithSummary(req: DirectorCompileRequest): PromptDirectorResult {
  const rawPrompt = sanitizeOriginalIpText((req.prompt ?? '').trim());
  const effectivePrompt =
    rawPrompt.length > 0
      ? rawPrompt
      : 'Pip embarks on an epic multi-world adventure against Vex';

  const format: VideoFormat = req.format === '9:16' ? '9:16' : '16:9';
  const fps: 30 | 60 = req.fps === 30 ? 30 : 60;
  const lang: 'vi' | 'en' = req.language ?? detectLanguageFromPrompt(effectivePrompt);

  let matchedBlueprint: HarvestedStoryBlueprint | null = null;
  let templateId: TemplateId;

  if (req.blueprintId) {
    matchedBlueprint = matchHarvestedBlueprint(effectivePrompt, undefined, undefined, req.blueprintId);
    templateId =
      req.templateId && req.templateId !== 'auto'
        ? req.templateId
        : matchedBlueprint
          ? matchedBlueprint.templateId
          : detectTemplateFromPrompt(effectivePrompt);
  } else if (req.templateId && req.templateId !== 'auto') {
    templateId = req.templateId;
    const allowFallback = templateId !== 'T9_LongStoryAdventureMovie';
    matchedBlueprint =
      matchHarvestedBlueprint(effectivePrompt, format, templateId, undefined, {
        allowWeakFallbackForSpecializedTemplate: allowFallback,
      }) ??
      matchHarvestedBlueprint(effectivePrompt, undefined, templateId, undefined, {
        allowWeakFallbackForSpecializedTemplate: allowFallback,
      });
  } else {
    const detected = detectTemplateWithConfidence(effectivePrompt);
    if (detected.score >= 4) {
      templateId = detected.templateId;
      const allowFallback = templateId !== 'T9_LongStoryAdventureMovie';
      matchedBlueprint =
        matchHarvestedBlueprint(effectivePrompt, format, templateId, undefined, {
          allowWeakFallbackForSpecializedTemplate: allowFallback,
        }) ??
        matchHarvestedBlueprint(effectivePrompt, undefined, templateId, undefined, {
          allowWeakFallbackForSpecializedTemplate: allowFallback,
        });
    } else {
      matchedBlueprint = matchHarvestedBlueprint(effectivePrompt, format);
      templateId = matchedBlueprint ? matchedBlueprint.templateId : detected.templateId;
    }
  }

  const rangeKey = req.durationRange
    ? `${req.durationRange.minSec}-${req.durationRange.maxSec}`
    : String(req.durationSec ?? 180);
  const derivedSeed =
    typeof req.seed === 'number' && Number.isFinite(req.seed)
      ? Math.round(req.seed)
      : (hashSeed(202607, `${effectivePrompt}|${rangeKey}|${format}|${fps}|${templateId}|${matchedBlueprint?.id ?? ''}`) % 900000) + 1000;
  const rng = createSeededRandom(derivedSeed);

  const explicit = extractExplicitSegmentCount(effectivePrompt);
  const resolved = resolveOrganicDuration(req, explicit.count, matchedBlueprint, rng);
  const durationSec = resolved.durationSec;
  const segmentCount = resolved.segmentCount;
  const totalDoorsLabel = explicit.labelTotal ?? segmentCount;

  const twistIds: readonly TwistEngineId[] = [
    'cosmic_tiny_anticlimax',
    'villain_bonus_level',
    'brik_disguise_sign_flip',
    'polaroid_heart_whiplash',
    'moon_overshoot_cactus',
  ];
  const twistId: TwistEngineId = matchedBlueprint?.twistId ?? rng.pick(twistIds);
  const twist = SIGNATURE_TWIST_ENGINES[twistId];

  // Copyright-safe original cast merged with optional user overrides
  const cast = cloneCast(DEFAULT_CAST);
  if (req.characters?.hero) {
    cast.hero = {
      ...cast.hero,
      ...req.characters.hero,
      name: sanitizeOriginalIpText(req.characters.hero.name?.trim() || cast.hero.name),
      palette: { ...cast.hero.palette, ...(req.characters.hero.palette ?? {}) },
      face: { ...cast.hero.face, ...(req.characters.hero.face ?? {}) },
      accessory: { ...cast.hero.accessory, ...(req.characters.hero.accessory ?? {}) },
      voiceProfile: { ...cast.hero.voiceProfile, ...(req.characters.hero.voiceProfile ?? {}) },
      trail: { ...cast.hero.trail, ...(req.characters.hero.trail ?? {}) },
    };
  }
  if (req.characters?.villain) {
    cast.villain = {
      ...cast.villain,
      ...req.characters.villain,
      name: sanitizeOriginalIpText(req.characters.villain.name?.trim() || cast.villain.name),
      palette: { ...cast.villain.palette, ...(req.characters.villain.palette ?? {}) },
      face: { ...cast.villain.face, ...(req.characters.villain.face ?? {}) },
      accessory: { ...cast.villain.accessory, ...(req.characters.villain.accessory ?? {}) },
      voiceProfile: { ...cast.villain.voiceProfile, ...(req.characters.villain.voiceProfile ?? {}) },
      trail: { ...cast.villain.trail, ...(req.characters.villain.trail ?? {}) },
    };
  }

  const heroName = cast.hero.name;
  const villainName = cast.villain.name;
  const topic = extractShortPromptTopic(effectivePrompt, lang);

  const promptExplicitSceneries = extractExplicitPromptSceneries(effectivePrompt);
  const extractedSceneries = extractSceneriesFromPrompt(
    effectivePrompt,
    segmentCount,
    rng,
    req.sceneryPreference ?? 'auto',
    templateId,
  );
  const sceneries: SceneryTheme[] = [];
  if (matchedBlueprint && (!req.sceneryPreference || req.sceneryPreference === 'auto')) {
    const mergedOrder: SceneryTheme[] = [];
    for (const s of promptExplicitSceneries) {
      if (!mergedOrder.includes(s)) mergedOrder.push(s);
    }
    for (const s of matchedBlueprint.scenerySequence) {
      if (!mergedOrder.includes(s)) mergedOrder.push(s);
    }
    for (const s of extractedSceneries) {
      if (!mergedOrder.includes(s)) mergedOrder.push(s);
    }
    for (let idx = 0; idx < segmentCount; idx += 1) {
      const prev = sceneries[idx - 1];
      const base = mergedOrder[idx % mergedOrder.length]!;
      sceneries.push(pickNonRepeatingScenery(base, prev, mergedOrder));
    }
  } else {
    sceneries.push(...extractedSceneries);
  }

  let params: Record<string, unknown>;
  let chapters: PromptDirectorChapterPreview[];
  let partBadge: 'PART 1' | 'PART 2' | 'PART 3 (FINAL)' | null =
    templateId === 'T3_ShortsDrama3Part' ? 'PART 1' : null;

  switch (templateId) {
    case 'T9_LongStoryAdventureMovie': {
      const built = buildT9StoryParams(
        topic,
        durationSec,
        segmentCount,
        sceneries,
        heroName,
        villainName,
        lang,
        rng,
        matchedBlueprint,
        twist,
        format,
      );
      params = built.params as unknown as Record<string, unknown>;
      chapters = built.chapters;
      break;
    }
    case 'T7_Long100DoorsEscape': {
      const built = buildT7DoorsParams(
        topic,
        durationSec,
        segmentCount,
        totalDoorsLabel,
        sceneries,
        heroName,
        villainName,
        lang,
        rng,
        matchedBlueprint,
        twist,
      );
      params = built.params as unknown as Record<string, unknown>;
      chapters = built.chapters;
      break;
    }
    case 'T8_LongEvolutionTournament': {
      const roundCount = explicit.count ?? computeChapterCount(durationSec, 4, 14);
      const built = buildT8TournamentParams(
        topic,
        durationSec,
        roundCount,
        sceneries,
        cast.hero,
        cast.villain,
        lang,
        rng,
        matchedBlueprint,
        twist,
      );
      params = built.params as unknown as Record<string, unknown>;
      chapters = built.chapters;
      break;
    }
    case 'T10_LongVsBossRush': {
      const bossCount = explicit.count ?? computeChapterCount(durationSec, 4, 14);
      const built = buildT10BossRushParams(
        topic,
        durationSec,
        bossCount,
        sceneries,
        heroName,
        villainName,
        lang,
        rng,
        matchedBlueprint,
        twist,
      );
      params = built.params as unknown as Record<string, unknown>;
      chapters = built.chapters;
      break;
    }
    case 'T4_Long10LivesGauntlet': {
      const built = buildT4GauntletParams(topic, durationSec, segmentCount, sceneries, lang, rng, matchedBlueprint);
      params = built.params as unknown as Record<string, unknown>;
      chapters = built.chapters;
      break;
    }
    case 'T5_Long12StagesHeist': {
      const built = buildT5HeistParams(
        topic,
        durationSec,
        segmentCount,
        sceneries,
        heroName,
        villainName,
        lang,
        rng,
        matchedBlueprint,
        twist,
      );
      params = built.params as unknown as Record<string, unknown>;
      chapters = built.chapters;
      break;
    }
    case 'T6_LongSizeComparison': {
      const built = buildT6SizeParams(durationSec, lang, villainName, sceneries, matchedBlueprint);
      params = built.params as unknown as Record<string, unknown>;
      chapters = built.chapters;
      break;
    }
    default: {
      const built = buildShortTemplateParams(
        templateId,
        topic,
        durationSec,
        sceneries,
        heroName,
        villainName,
        lang,
        rng,
        matchedBlueprint,
        twist,
        format,
      );
      params = built.params;
      chapters = built.chapters;
      partBadge = built.partBadge;
      break;
    }
  }

  const foldedTopic = foldVietnamese(topic);
  const slugBase = sanitizeSlug(`dir_${templateId.slice(0, 3).toLowerCase()}_${foldedTopic}`, 'director_episode');
  const title = `${topic} — ${heroName} vs ${villainName}`;

  const rawHookFromBp = matchedBlueprint
    ? recoverTruncatedBlueprintHook(
        (lang === 'vi' ? matchedBlueprint.hookVi : matchedBlueprint.hookEn)
          .replace(/\bPIP\b/g, heroName.toUpperCase())
          .replace(/\bVEX\b/g, villainName.toUpperCase()),
        lang === 'vi' ? matchedBlueprint.titleVi : matchedBlueprint.titleEn,
        heroName,
        villainName,
      )
    : '';
  const rawHook =
    matchedBlueprint?.archetype === 'S1_Drama3Part'
      ? rawHookFromBp
      : rawHookFromBp.trim().length > 0
        ? rawHookFromBp
        : buildHookText(templateId, heroName, villainName, totalDoorsLabel, lang);
  const hookText = truncateHookAtWordBoundary(rawHook, 56);
  const ctaText =
    lang === 'vi'
      ? 'BÌNH LUẬN Ý TƯỞNG TẬP TIẾP THEO & ĐĂNG KÝ KÊNH!'
      : 'COMMENT THE NEXT CHALLENGE & SUBSCRIBE!';

  const audioScaleMap: Record<TemplateId, MusicalScale> = {
    T1_ShortsPhysicsNote: 'pentatonic_major',
    T2_ShortsMultiplier: 'pentatonic_minor',
    T3_ShortsDrama3Part: 'minor',
    T4_Long10LivesGauntlet: 'pentatonic_major',
    T5_Long12StagesHeist: 'pentatonic_minor',
    T6_LongSizeComparison: 'lydian',
    T7_Long100DoorsEscape: 'pentatonic_minor',
    T8_LongEvolutionTournament: 'major',
    T9_LongStoryAdventureMovie: 'lydian',
    T10_LongVsBossRush: 'minor',
  };

  const instrumentMap: Record<TemplateId, NoteInstrument> = {
    T1_ShortsPhysicsNote: 'marimba',
    T2_ShortsMultiplier: 'soft_synth',
    T3_ShortsDrama3Part: 'kalimba',
    T4_Long10LivesGauntlet: 'marimba',
    T5_Long12StagesHeist: 'soft_synth',
    T6_LongSizeComparison: 'kalimba',
    T7_Long100DoorsEscape: 'soft_synth',
    T8_LongEvolutionTournament: 'marimba',
    T9_LongStoryAdventureMovie: 'kalimba',
    T10_LongVsBossRush: 'soft_synth',
  };

  const uniqueSceneries: SceneryTheme[] = [];
  for (const s of sceneries) {
    if (!uniqueSceneries.includes(s)) uniqueSceneries.push(s);
  }
  for (const ch of chapters) {
    if (ch.scenery && !uniqueSceneries.includes(ch.scenery)) {
      uniqueSceneries.push(ch.scenery);
    }
  }

  const titleSuggestions =
    lang === 'vi'
      ? [
          title,
          `${heroName} Đối Đầu ${villainName}: ${topic}!`,
          `Liệu ${heroName} Có Vượt Qua ${chapters.length} Thử Thách Không?!`,
        ]
      : [
          title,
          `${heroName} vs ${villainName}: ${topic}!`,
          `Can ${heroName} Survive All ${chapters.length} Chapters?!`,
        ];

  const hashtags =
    lang === 'vi'
      ? [
          '#BallVerse',
          '#HoatHinh2D',
          '#Animation',
          format === '9:16' ? '#Shorts' : '#PhimHoatHinh',
          '#Cartoon',
          `#${sanitizeSlug(heroName, 'Pip')}`,
        ]
      : [
          '#BallVerse',
          '#2DAnimation',
          '#Cartoon',
          format === '9:16' ? '#Shorts' : '#FullEpisode',
          '#Physics',
          `#${sanitizeSlug(heroName, 'Pip')}`,
        ];

  const description =
    lang === 'vi'
      ? `${heroName} và đồng đội bước vào hành trình "${topic}" trước loạt bẫy cực gắt từ ${villainName}!`
      : `${heroName} takes on "${topic}" against ${villainName}'s wildest gauntlet!`;

  const pinnedComment =
    lang === 'vi'
      ? `Bạn thích phân cảnh nào nhất trong "${topic}"? Bình luận thử thách tiếp theo cho ${heroName} & ${villainName} nhé!`
      : `Which chapter in "${topic}" was your favorite? Comment what ${heroName} & ${villainName} should do next!`;

  const config: EpisodeConfig = {
    schemaVersion: '1.0',
    id: slugBase,
    title,
    slug: slugBase,
    templateId,
    format,
    fps,
    durationSec,
    seed: derivedSeed,
    hookText,
    ctaText,
    partBadge,
    characters: cast,
    audio: {
      masterVolume: 0.92,
      noteVolume: 0.82,
      sfxVolume: 0.88,
      bgmVolume: 0.46,
      scale: audioScaleMap[templateId],
      instrument: instrumentMap[templateId],
      bgmEnabled: true,
      bgmMood: templateId === 'T7_Long100DoorsEscape' || templateId === 'T5_Long12StagesHeist' ? 'scheming' : 'playful',
    },
    thumbnail: buildThumbnailConfig(templateId, totalDoorsLabel, lang),
    simulation: {
      speedMultiplier: 1.0,
      particleDensity: durationSec >= 240 ? 0.85 : 1.0,
      screenShakeIntensity: 1.0,
      hitStopEnabled: true,
    },
    youtubeMeta: {
      titleSuggestions,
      description,
      hashtags,
      pinnedComment,
    },
    params,
  };

  return {
    config,
    summary: {
      templateId,
      durationSec,
      formattedDuration: formatTimestamp(durationSec),
      fps,
      language: lang,
      estimatedChapters: chapters.length,
      sceneries: uniqueSceneries,
      chapters,
      blueprintId: matchedBlueprint?.id,
      twistId,
    },
  };
}

export function compileLongFormPrompt(req: DirectorCompileRequest): EpisodeConfig {
  return compileLongFormPromptWithSummary(req).config;
}

export function compileStoryPair(req: LongFormDirectorRequest): CompiledStoryPairResult {
  const rawPrompt = sanitizeOriginalIpText((req.prompt ?? '').trim());
  const effectivePrompt =
    rawPrompt.length > 0
      ? rawPrompt
      : 'Pip embarks on an epic multi-world adventure against Vex';
  const lang: 'vi' | 'en' = req.language ?? detectLanguageFromPrompt(effectivePrompt);
  const fps: 30 | 60 = req.fps === 30 ? 30 : 60;

  let longBp: CrawledStoryBlueprint | undefined;
  let shortBp: CrawledStoryBlueprint | undefined;

  if (req.blueprintId) {
    const requested = getBlueprintById(req.blueprintId);
    if (requested?.format === '16:9') {
      longBp = requested;
      shortBp = pickCompanionShortBlueprint(longBp.id, effectivePrompt);
    } else if (requested?.format === '9:16') {
      shortBp = requested;
      const pairMatch = LONG_SHORTS_PAIRS.find(
        (p) => p.shortBlueprintIds.includes(requested.id) || requested.companionIds.includes(p.longBlueprintId),
      );
      longBp =
        (pairMatch ? getBlueprintById(pairMatch.longBlueprintId) : undefined) ??
        LONG_FORM_STORY_BLUEPRINTS.find((b) => requested.companionIds.includes(b.id)) ??
        findMatchingBlueprints(effectivePrompt, '16:9')[0];
    }
  }

  if (!longBp) {
    const detected = detectTemplateWithConfidence(effectivePrompt);
    const targetLongTpl =
      req.templateId && req.templateId !== 'auto'
        ? req.templateId
        : detected.score >= 4
          ? detected.templateId
          : undefined;
    const rankedLong = findMatchingBlueprints(effectivePrompt, '16:9', targetLongTpl);
    longBp =
      (targetLongTpl ? rankedLong.find((b) => b.recommendedTemplate === targetLongTpl) : undefined) ??
      rankedLong[0] ??
      LONG_FORM_STORY_BLUEPRINTS[0]!;
  }

  if (!shortBp) {
    shortBp =
      pickCompanionShortBlueprint(longBp.id, effectivePrompt) ??
      findMatchingBlueprints(effectivePrompt, '9:16')[0] ??
      SHORTS_STORY_BLUEPRINTS[0]!;
  }

  const baseSeed =
    typeof req.seed === 'number' && Number.isFinite(req.seed)
      ? Math.round(req.seed)
      : (hashSeed(202610, `${effectivePrompt}|${longBp.id}|${shortBp.id}|${fps}`) % 900000) + 1000;
  const sharedStoryId = `pair_${sanitizeSlug(longBp.id.replace(/^bp_long_/, ''), 'story').slice(0, 28)}_${baseSeed}`;

  const longForm = compileLongFormPromptWithSummary({
    ...req,
    prompt: effectivePrompt,
    format: '16:9',
    fps,
    language: lang,
    seed: baseSeed,
    blueprintId: longBp.id,
    durationRange: req.durationRange ?? (req.durationSec ? undefined : { minSec: 150, maxSec: 238 }),
  });

  const pairSpec =
    LONG_SHORTS_PAIRS.find((p) => p.longBlueprintId === longBp.id && p.shortBlueprintIds.includes(shortBp.id)) ??
    LONG_SHORTS_PAIRS.find((p) => p.longBlueprintId === longBp.id);
  const bridge = pairSpec ? (lang === 'vi' ? pairSpec.hookBridgeVi : pairSpec.hookBridgeEn) : '';
  const shortsPrompt = bridge ? `${effectivePrompt} — ${bridge}` : effectivePrompt;

  const shorts = compileLongFormPromptWithSummary({
    ...req,
    prompt: shortsPrompt,
    format: '9:16',
    fps,
    language: lang,
    seed: baseSeed + 1,
    blueprintId: shortBp.id,
    templateId: shortBp.recommendedTemplate,
    durationSec: undefined,
    durationRange: { minSec: 26, maxSec: 56 },
    characters: {
      hero: longForm.config.characters.hero,
      villain: longForm.config.characters.villain,
    },
  });

  longForm.config.youtubeMeta = {
    ...(longForm.config.youtubeMeta ?? {}),
    relatedVideoTitle: shorts.config.title,
  };
  shorts.config.youtubeMeta = {
    ...(shorts.config.youtubeMeta ?? {}),
    relatedVideoTitle: longForm.config.title,
  };

  const longChs = longForm.summary.chapters;
  const shortChs = shorts.summary.chapters;
  const mapCount = Math.max(1, shortChs.length);
  const beatMap: StoryPairBeatMapEntry[] = [];

  for (let i = 0; i < mapCount; i += 1) {
    const sCh = shortChs[i];
    const sStart = sCh ? sCh.timeSec : Math.round((i / mapCount) * shorts.config.durationSec);
    const nextS = shortChs[i + 1]?.timeSec ?? shorts.config.durationSec;
    const sEnd = Math.max(sStart + 1, nextS);

    const lIdx = Math.min(longChs.length - 1, Math.floor((i / mapCount) * longChs.length));
    const nextLIdx = Math.min(longChs.length, Math.floor(((i + 1) / mapCount) * longChs.length));
    const lStart = longChs[lIdx]?.timeSec ?? Math.round((i / mapCount) * longForm.config.durationSec);
    const lEndRaw =
      nextLIdx < longChs.length && nextLIdx > lIdx
        ? longChs[nextLIdx]!.timeSec
        : i === mapCount - 1
          ? longForm.config.durationSec
          : longChs[Math.min(longChs.length - 1, lIdx + 1)]?.timeSec ?? longForm.config.durationSec;
    const lEnd = Math.max(lStart + 1, lEndRaw);

    const shortBeat = shortBp.beats[Math.min(shortBp.beats.length - 1, i)];
    beatMap.push({
      beatId: `${sharedStoryId}_beat_${i + 1}`,
      title: sCh?.title ?? (lang === 'vi' ? shortBeat?.titleVi : shortBeat?.titleEn) ?? `Beat ${i + 1}`,
      phase: shortBeat?.phase ?? (i === 0 ? 'hook' : i === mapCount - 1 ? 'karma_payoff' : 'escalation'),
      scenery: sCh?.scenery ?? shortBeat?.scenery ?? longChs[lIdx]?.scenery ?? longForm.summary.sceneries[0] ?? 'sunny_village',
      longTimeRangeSec: [lStart, lEnd],
      shortsTimeRangeSec: [sStart, sEnd],
    });
  }

  return {
    sharedStoryId,
    blueprintId: longBp.id,
    shortsBlueprintId: shortBp.id,
    longForm,
    shorts,
    beatMap,
  };
}
