import { AudioEventLedger } from '../AudioEngine';
import {
  DirectorCamera,
  drawRadialSunburst,
  renderHud,
  renderTetheredZoomBubble,
  type TetheredZoomBubbleSpec,
} from '../CameraAndHUD';
import { CharacterRig } from '../CharacterRig';
import type { BeatStageAction, StoryBeatSpec } from '../data/seedpitBlueprints';
import { DEFAULT_DESIGN_TOKENS, getSafeZonesForFormat, rectToPixels } from '../designTokens';
import { buildCanvasFont, DISPLAY_FONT_FAMILY } from '../fonts';
import { JuiceSystem, evaluateEasing } from '../PhysicsJuice';
import { createSeededRandom, hashSeed } from '../prng';
import {
  drawContactShadow,
  drawHazardStripe,
  drawSceneryBackground,
  drawSceneryForeground,
  drawSceneTransition,
  drawWeatherOverlay,
  isIndustrialScenery,
  SCENERY_THEMES,
  SCENERY_VARIANTS,
} from '../SceneryEngine';
import type {
  AudioEvent,
  BgmMood,
  CameraShotType,
  Canvas2DLike,
  ChapterMarker,
  CharacterMaterialEffect,
  DesignTokens,
  EmoteIcon,
  EpisodeConfig,
  EpisodeMetadata,
  ExpressionState,
  HeldPropSpec,
  HudStyle,
  PropId,
  RenderOptions,
  SceneryTheme,
  SceneryVariant,
  SceneTransitionKind,
  SeededRandom,
  SfxId,
  SimulationEngine,
  T9StoryAct,
  T9StoryBeat,
  Vec2,
  VideoFormat,
  VoiceId,
  WeatherType,
} from '../types';
import { FORMAT_DIMENSIONS } from '../types';
import {
  clamp,
  drawOutlinedText,
  drawRoundedRect,
  fitTextSize,
  hexToRgba,
  lerp,
  wrapText,
} from '../utils/draw';
import { buildEpisodeMetadata } from '../validation';
import {
  drawComicBurstPopup,
  drawEmoteBubble,
  drawPolaroidCard,
  drawProp,
  drawThoughtChain,
} from '../VectorProps';
import {
  computeCameraBleedPx,
  mapT9ActionToBeatStageAction,
  solveBeatActionPose,
} from './beatChoreography';

type T9Action = T9StoryBeat['action'];

export interface RectBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ResolvedTetherEntry {
  actor: 'hero' | 'villain';
  spec: TetheredZoomBubbleSpec;
  rect: RectBox;
}

export function rectsOverlapPadded(a: RectBox, b: RectBox, pad = 0): boolean {
  return (
    a.x < b.x + b.w + pad &&
    a.x + a.w + pad > b.x &&
    a.y < b.y + b.h + pad &&
    a.y + a.h + pad > b.y
  );
}

function overlapAreaPadded(a: RectBox, b: RectBox, pad = 0): number {
  const ix0 = Math.max(a.x, b.x - pad);
  const iy0 = Math.max(a.y, b.y - pad);
  const ix1 = Math.min(a.x + a.w, b.x + b.w + pad);
  const iy1 = Math.min(a.y + a.h, b.y + b.h + pad);
  if (ix1 <= ix0 || iy1 <= iy0) return 0;
  return (ix1 - ix0) * (iy1 - iy0);
}

export function computeChapterSplashRect(
  format: VideoFormat,
  w: number,
  h: number,
  hasSubtitle: boolean,
): RectBox {
  const bw = Math.min(w * (format === '9:16' ? 0.74 : 0.52), 780);
  const bh = hasSubtitle ? 84 : 58;
  const bx = (w - bw) * 0.5;
  const by = format === '9:16' ? h * 0.215 : h * 0.105;
  return { x: bx, y: by, w: bw, h: bh };
}

export function computeTetherBubbleRect(
  center: Vec2,
  radius: number,
  popScale: number,
  label?: string,
): RectBox {
  const pop = clamp(popScale, 0.05, 1.5);
  const effR = Math.max(12, radius) * pop;
  const trimmed = label?.trim() ?? '';
  const pillHalfW =
    trimmed.length > 0
      ? clamp(trimmed.length * 11 + 22, 68, radius * 2.2) * 0.5 * pop
      : 0;
  const halfW = Math.max(effR + 6, pillHalfW);
  const extraBottom = trimmed.length > 0 ? 30 * pop : 6;
  return {
    x: center.x - halfW,
    y: center.y - effR - 6,
    w: halfW * 2,
    h: effR * 2 + 6 + extraBottom,
  };
}

export function computeThoughtChainWorldSize(
  icons: readonly EmoteIcon[],
  arrow: boolean,
  size = 48,
): { w: number; h: number } {
  const showArrow = arrow && icons.length > 1;
  const slotStep = size * 0.86;
  const arrowStep = showArrow ? size * 0.44 : 0;
  const totalSlotsW = icons.length * slotStep + Math.max(0, icons.length - 1) * arrowStep;
  const pillW = Math.max(size * 1.35, totalSlotsW + size * 0.45);
  const pillH = size * 1.15;
  return { w: pillW, h: pillH };
}

export function computeComicBurstWorldSize(
  text: string,
  size = 132,
): { w: number; h: number } {
  const trimmed = text.trim();
  const baseW = Math.max(size, trimmed.length * 16 + 44);
  const rx = baseW * 0.56 * 1.16;
  const ry = size * 0.38 * 1.16;
  return { w: rx * 2, h: ry * 2 };
}

function nudgeScreenCenterClear(
  center: Vec2,
  halfW: number,
  halfH: number,
  safeRect: RectBox,
  obstacles: ReadonlyArray<{ rect: RectBox; pad: number }>,
): Vec2 {
  const safeMinX = Math.min(safeRect.x + safeRect.w * 0.5, safeRect.x + halfW + 4);
  const safeMaxX = Math.max(safeRect.x + safeRect.w * 0.5, safeRect.x + safeRect.w - halfW - 4);
  const safeMinY = Math.min(safeRect.y + safeRect.h * 0.5, safeRect.y + halfH + 4);
  const safeMaxY = Math.max(safeRect.y + safeRect.h * 0.5, safeRect.y + safeRect.h - halfH - 4);

  const origX = clamp(center.x, safeMinX, safeMaxX);
  const origY = clamp(center.y, safeMinY, safeMaxY);
  let curX = origX;
  let curY = origY;

  const boxAt = (cx: number, cy: number): RectBox => ({
    x: cx - halfW,
    y: cy - halfH,
    w: halfW * 2,
    h: halfH * 2,
  });

  const scoreCandidate = (cx: number, cy: number): { overlap: number; dist: number } => {
    const box = boxAt(cx, cy);
    let overlap = 0;
    for (const obs of obstacles) {
      overlap += overlapAreaPadded(box, obs.rect, obs.pad);
    }
    return { overlap, dist: Math.hypot(cx - origX, cy - origY) };
  };

  for (let pass = 0; pass < 3; pass += 1) {
    let hadOverlap = false;
    for (const obs of obstacles) {
      const curBox = boxAt(curX, curY);
      if (!rectsOverlapPadded(curBox, obs.rect, obs.pad)) continue;
      hadOverlap = true;

      const upY = clamp(obs.rect.y - obs.pad - halfH, safeMinY, safeMaxY);
      const downY = clamp(obs.rect.y + obs.rect.h + obs.pad + halfH, safeMinY, safeMaxY);
      const leftX = clamp(obs.rect.x - obs.pad - halfW, safeMinX, safeMaxX);
      const rightX = clamp(obs.rect.x + obs.rect.w + obs.pad + halfW, safeMinX, safeMaxX);

      const candidates: Vec2[] = [
        { x: curX, y: upY },
        { x: curX, y: downY },
        { x: leftX, y: curY },
        { x: rightX, y: curY },
        { x: leftX, y: downY },
        { x: rightX, y: downY },
        { x: leftX, y: upY },
        { x: rightX, y: upY },
      ];

      let best = { x: curX, y: curY };
      let bestScore = scoreCandidate(curX, curY);
      for (const cand of candidates) {
        const s = scoreCandidate(cand.x, cand.y);
        if (
          s.overlap < bestScore.overlap - 1e-3 ||
          (Math.abs(s.overlap - bestScore.overlap) <= 1e-3 && s.dist < bestScore.dist)
        ) {
          best = cand;
          bestScore = s;
        }
      }
      curX = best.x;
      curY = best.y;
    }
    if (!hadOverlap) break;
  }

  return {
    x: clamp(curX, safeMinX, safeMaxX),
    y: clamp(curY, safeMinY, safeMaxY),
  };
}

export interface OverlayResolutionInput {
  camera: DirectorCamera;
  format: VideoFormat;
  width: number;
  height: number;
  shake?: { ox: number; oy: number; rot: number };
  tokens?: DesignTokens;
  heroPos: Vec2;
  villainPos: Vec2;
  radius: number;
  thoughtChain?: { actor: 'hero' | 'villain'; icons: EmoteIcon[]; arrow?: boolean };
  burstText?: string;
  burstTarget?: 'hero' | 'villain' | 'center';
  heroEmote?: EmoteIcon | null;
  villainEmote?: EmoteIcon | null;
  tetherRects: readonly RectBox[];
  chapterSplashRect?: RectBox;
  extraUiRects?: readonly RectBox[];
}

export interface OverlayResolutionOutput {
  suppressHeroEmote: boolean;
  suppressVillainEmote: boolean;
  thoughtChainWorld?: Vec2;
  thoughtChainScreenRect?: RectBox;
  comicPopupWorld?: Vec2;
  comicPopupScreenRect?: RectBox;
  heroEmoteWorld?: Vec2;
  heroEmoteScreenRect?: RectBox;
  villainEmoteWorld?: Vec2;
  villainEmoteScreenRect?: RectBox;
}

export function resolveT9OverlayPositions(input: OverlayResolutionInput): OverlayResolutionOutput {
  const {
    camera,
    format,
    width,
    height,
    shake,
    tokens = DEFAULT_DESIGN_TOKENS,
    heroPos,
    villainPos,
    radius,
    thoughtChain,
    burstText,
    burstTarget = 'villain',
    heroEmote,
    villainEmote,
    tetherRects,
    chapterSplashRect,
    extraUiRects = [],
  } = input;

  const safeRect = rectToPixels(getSafeZonesForFormat(format, tokens).actionSafe, width, height);
  const z = camera.getEffectiveZoom();
  const totalRot = camera.rotation + (shake?.rot ?? 0);
  const absCos = Math.abs(Math.cos(totalRot));
  const absSin = Math.abs(Math.sin(totalRot));

  const projectHalfExtents = (wWorld: number, hWorld: number): { hw: number; hh: number } => {
    const sw = (wWorld * 0.5) * z;
    const sh = (hWorld * 0.5) * z;
    return {
      hw: absCos * sw + absSin * sh,
      hh: absSin * sw + absCos * sh,
    };
  };

  const baseObstacles: Array<{ rect: RectBox; pad: number }> = [
    ...tetherRects.map((rect) => ({ rect, pad: 16 })),
    ...(chapterSplashRect ? [{ rect: chapterSplashRect, pad: 14 }] : []),
    ...extraUiRects.map((rect) => ({ rect, pad: 12 })),
  ];

  const hasTc = Boolean(thoughtChain && thoughtChain.icons.length > 0);
  const hasBurst = Boolean(burstText && burstText.trim().length > 0);

  const suppressHeroEmote = Boolean(
    (hasTc && thoughtChain!.actor === 'hero') || (hasBurst && burstTarget === 'hero'),
  );
  const suppressVillainEmote = Boolean(
    (hasTc && thoughtChain!.actor === 'villain') || (hasBurst && burstTarget === 'villain'),
  );

  let tcWorldRaw: Vec2 | undefined;
  let tcWorldSize: { w: number; h: number } | undefined;
  let thoughtChainWorld: Vec2 | undefined;
  let thoughtChainScreenRect: RectBox | undefined;

  if (hasTc && thoughtChain) {
    const isHeroTc = thoughtChain.actor === 'hero';
    const anchor = isHeroTc ? heroPos : villainPos;
    const rTc = isHeroTc ? radius : radius * 1.12;
    tcWorldRaw = {
      x: anchor.x + (isHeroTc ? rTc * 0.55 : -rTc * 0.55),
      y: anchor.y - rTc * 2.35,
    };
    tcWorldSize = computeThoughtChainWorldSize(thoughtChain.icons, thoughtChain.arrow ?? true, 48);
    const { hw, hh } = projectHalfExtents(tcWorldSize.w, tcWorldSize.h);
    const tcScr = camera.worldToScreen(tcWorldRaw, width, height, shake);
    const nudgedTcScr = nudgeScreenCenterClear(tcScr, hw, hh, safeRect, baseObstacles);
    thoughtChainWorld = camera.screenToWorld(nudgedTcScr, width, height, shake);
    thoughtChainScreenRect = {
      x: nudgedTcScr.x - hw,
      y: nudgedTcScr.y - hh,
      w: hw * 2,
      h: hh * 2,
    };
  }

  let comicPopupWorld: Vec2 | undefined;
  let comicPopupScreenRect: RectBox | undefined;

  if (hasBurst && burstText) {
    let bx =
      burstTarget === 'hero'
        ? heroPos.x
        : burstTarget === 'center'
          ? (heroPos.x + villainPos.x) * 0.5
          : villainPos.x;
    let by =
      burstTarget === 'hero'
        ? heroPos.y - radius * 2.0
        : burstTarget === 'center'
          ? Math.min(heroPos.y, villainPos.y) - radius * 1.9
          : villainPos.y - radius * 2.15;

    const popupSize = computeComicBurstWorldSize(burstText, 132);
    const { hw, hh } = projectHalfExtents(popupSize.w, popupSize.h);

    // World-space overlap resolution against thoughtChain (padded 14px)
    if (thoughtChainWorld && tcWorldSize) {
      const tcWorldRect: RectBox = {
        x: thoughtChainWorld.x - tcWorldSize.w * 0.5,
        y: thoughtChainWorld.y - tcWorldSize.h * 0.5,
        w: tcWorldSize.w,
        h: tcWorldSize.h,
      };
      const popupWorldRect: RectBox = {
        x: bx - popupSize.w * 0.5,
        y: by - popupSize.h * 0.5,
        w: popupSize.w,
        h: popupSize.h,
      };
      if (rectsOverlapPadded(tcWorldRect, popupWorldRect, 14)) {
        const aboveY = tcWorldRect.y - 14 - popupSize.h * 0.5;
        const aboveScr = camera.worldToScreen({ x: bx, y: aboveY }, width, height, shake);
        const aboveTop = aboveScr.y - hh;
        const aboveBox: RectBox = { x: aboveScr.x - hw, y: aboveTop, w: hw * 2, h: hh * 2 };
        const aboveHitsTopObs = baseObstacles.some((obs) => rectsOverlapPadded(aboveBox, obs.rect, obs.pad));
        if (aboveTop >= safeRect.y + 8 && !aboveHitsTopObs) {
          by = aboveY;
        } else {
          const rightX = tcWorldRect.x + tcWorldRect.w + 14 + popupSize.w * 0.5;
          const leftX = tcWorldRect.x - 14 - popupSize.w * 0.5;
          const rightScr = camera.worldToScreen({ x: rightX, y: by }, width, height, shake);
          const leftScr = camera.worldToScreen({ x: leftX, y: by }, width, height, shake);
          const rightFits = rightScr.x + hw <= safeRect.x + safeRect.w - 4;
          const leftFits = leftScr.x - hw >= safeRect.x + 4;
          if (rightFits && (!leftFits || bx >= thoughtChainWorld.x)) {
            bx = rightX;
          } else if (leftFits) {
            bx = leftX;
          } else {
            bx = Math.abs(rightScr.x - width * 0.5) <= Math.abs(leftScr.x - width * 0.5) ? rightX : leftX;
          }
        }
      }
    }

    const popupObstacles = thoughtChainScreenRect
      ? [...baseObstacles, { rect: thoughtChainScreenRect, pad: Math.max(14, 14 * z) }]
      : baseObstacles;
    const popupScr = camera.worldToScreen({ x: bx, y: by }, width, height, shake);
    const nudgedPopupScr = nudgeScreenCenterClear(popupScr, hw, hh, safeRect, popupObstacles);
    comicPopupWorld = camera.screenToWorld(nudgedPopupScr, width, height, shake);
    comicPopupScreenRect = {
      x: nudgedPopupScr.x - hw,
      y: nudgedPopupScr.y - hh,
      w: hw * 2,
      h: hh * 2,
    };
  }

  const emoteObstacles = [
    ...baseObstacles,
    ...(thoughtChainScreenRect ? [{ rect: thoughtChainScreenRect, pad: 12 }] : []),
    ...(comicPopupScreenRect ? [{ rect: comicPopupScreenRect, pad: 12 }] : []),
  ];
  const { hw: emoteHw, hh: emoteHh } = projectHalfExtents(68, 74);

  let heroEmoteWorld: Vec2 | undefined;
  let heroEmoteScreenRect: RectBox | undefined;
  if (heroEmote && !suppressHeroEmote) {
    const raw = { x: heroPos.x - radius * 0.35, y: heroPos.y - radius * 1.55 };
    const scr = camera.worldToScreen(raw, width, height, shake);
    const nudged = nudgeScreenCenterClear(scr, emoteHw, emoteHh, safeRect, emoteObstacles);
    heroEmoteWorld = camera.screenToWorld(nudged, width, height, shake);
    heroEmoteScreenRect = {
      x: nudged.x - emoteHw,
      y: nudged.y - emoteHh,
      w: emoteHw * 2,
      h: emoteHh * 2,
    };
  }

  let villainEmoteWorld: Vec2 | undefined;
  let villainEmoteScreenRect: RectBox | undefined;
  if (villainEmote && !suppressVillainEmote) {
    const raw = { x: villainPos.x + radius * 0.35, y: villainPos.y - radius * 1.65 };
    const scr = camera.worldToScreen(raw, width, height, shake);
    const allEmoteObs = heroEmoteScreenRect
      ? [...emoteObstacles, { rect: heroEmoteScreenRect, pad: 10 }]
      : emoteObstacles;
    const nudged = nudgeScreenCenterClear(scr, emoteHw, emoteHh, safeRect, allEmoteObs);
    villainEmoteWorld = camera.screenToWorld(nudged, width, height, shake);
    villainEmoteScreenRect = {
      x: nudged.x - emoteHw,
      y: nudged.y - emoteHh,
      w: emoteHw * 2,
      h: emoteHh * 2,
    };
  }

  return {
    suppressHeroEmote,
    suppressVillainEmote,
    thoughtChainWorld,
    thoughtChainScreenRect,
    comicPopupWorld,
    comicPopupScreenRect,
    heroEmoteWorld,
    heroEmoteScreenRect,
    villainEmoteWorld,
    villainEmoteScreenRect,
  };
}

interface NormalizedBeat {
  offsetRatio: number;
  caption: string;
  action: T9Action;
  stageAction?: BeatStageAction;
  beatSpec?: StoryBeatSpec;
  props?: Array<{ propId: PropId; pos: Vec2; scale?: number; role?: string }>;
  heroPos: Vec2;
  villainPos: Vec2;
  memePos?: Vec2;
  heroExpression: ExpressionState;
  villainExpression: ExpressionState;
  heroEmote: EmoteIcon | null;
  villainEmote: EmoteIcon | null;
  prop?: PropId;
  sfx?: SfxId;
  voice?: VoiceId;
  cameraZoom: number;
  screenShake: number;
  cameraTargetX?: number;
  cameraTargetY?: number;
  cameraTiltDeg?: number;
  cameraShot?: CameraShotType;
  tetheredCam?: 'none' | 'hero' | 'villain' | 'both';
  comicCallout?: string;
  comicPopup?: { text: string; target?: 'hero' | 'villain' | 'center'; color?: string };
  thoughtChain?: { actor: 'hero' | 'villain'; icons: EmoteIcon[]; arrow?: boolean };
  polaroidCard?: {
    title?: string;
    scenery?: SceneryTheme;
    heroExpr?: ExpressionState;
    villainExpr?: ExpressionState;
  };
  heroSquash?: { sx: number; sy: number; angle?: number };
  villainSquash?: { sx: number; sy: number; angle?: number };
  heroMaterial?: CharacterMaterialEffect;
  villainMaterial?: CharacterMaterialEffect;
  heldProps?: { hero?: HeldPropSpec; villain?: HeldPropSpec };
  bgmMood?: BgmMood;
}

interface NormalizedAct {
  actNumber: number;
  title: string;
  locationLabel: string;
  scenery: SceneryTheme;
  variant?: SceneryVariant;
  weather: WeatherType;
  transitionIn: SceneTransitionKind;
  weight: number;
  bgmMood: BgmMood;
  narrationSubtitle: string;
  beats: NormalizedBeat[];
  hudStyle?: HudStyle;
  silentActing?: boolean;
  levelNumber?: number;
  depthMeters?: number;
  depthStartMeters?: number;
  depthEndMeters?: number;
  levelStencil?: string | number;
  shaftDirection?: 'down' | 'up';
}

interface NormalizedT9 {
  movieTitle: string;
  logline: string;
  showCinematicBars: boolean;
  hudStyle: HudStyle;
  silentActing: boolean;
  acts: NormalizedAct[];
  endingCardText: string;
  particleDensity: number;
}

interface T9Slice {
  phase: 'opening' | 'act' | 'ending';
  actIdx: number;
  actLocalT: number;
  actDurSec: number;
  act: NormalizedAct;
  beatIdx: number;
  beatLocalT: number;
  beat: NormalizedBeat;
  prevBeat: NormalizedBeat;
}

const VALID_ACTIONS: readonly T9Action[] = [
  'travel',
  'sneak',
  'chase',
  'trap_dodge',
  'disguise',
  'argument',
  'teamwork',
  'climax_clash',
  'celebrate',
];

const VALID_TRANSITIONS: readonly SceneTransitionKind[] = [
  'none',
  'iris_wipe',
  'slide_pan',
  'flash_cut',
  'curtain_drop',
];

const VALID_WEATHERS: readonly WeatherType[] = [
  'clear',
  'rain',
  'storm',
  'snow',
  'confetti',
  'night_stars',
];

function isSceneryTheme(val: unknown): val is SceneryTheme {
  return typeof val === 'string' && (SCENERY_THEMES as readonly string[]).includes(val);
}

function isSceneryVariant(val: unknown): val is SceneryVariant {
  return typeof val === 'string' && (SCENERY_VARIANTS as readonly string[]).includes(val);
}

function isAction(val: unknown): val is T9Action {
  return typeof val === 'string' && (VALID_ACTIONS as readonly string[]).includes(val);
}

function isTransition(val: unknown): val is SceneTransitionKind {
  return typeof val === 'string' && (VALID_TRANSITIONS as readonly string[]).includes(val);
}

function isWeather(val: unknown): val is WeatherType {
  return typeof val === 'string' && (VALID_WEATHERS as readonly string[]).includes(val);
}

function defaultActsForStory(heroName: string, villainName: string): T9StoryAct[] {
  return [
    {
      actNumber: 1,
      title: 'The Missing Star-Donut',
      locationLabel: 'SUNNY VILLAGE',
      scenery: 'sunny_village',
      weather: 'clear',
      transitionIn: 'iris_wipe',
      durationSec: 30,
      bgmMood: 'playful',
      narrationSubtitle: `${heroName} discovers ${villainName} stole the Golden Star-Donut at sunrise!`,
      beats: [
        {
          offsetRatio: 0.0,
          caption: `${heroName} enjoys a peaceful morning walk`,
          action: 'travel',
          heroPos: { x: 0.28, y: 0.72 },
          villainPos: { x: 0.78, y: 0.72 },
          heroExpression: 'happy',
          villainExpression: 'evil',
          heroEmote: 'star_donut',
          villainEmote: 'idea',
          prop: 'star_donut',
          sfx: 'pop',
        },
        {
          offsetRatio: 0.5,
          caption: `${villainName} snatches the donut and dashes away!`,
          action: 'chase',
          heroPos: { x: 0.44, y: 0.72 },
          villainPos: { x: 0.84, y: 0.72 },
          heroExpression: 'surprised',
          villainExpression: 'smug',
          heroEmote: 'exclamation',
          villainEmote: 'money',
          prop: 'star_donut',
          sfx: 'whoosh',
          voice: 'panic_gasp',
        },
      ],
    },
    {
      actNumber: 2,
      title: 'Harbor Stealth Chase',
      locationLabel: 'OCEAN HARBOR',
      scenery: 'ocean_harbor',
      weather: 'rain',
      transitionIn: 'slide_pan',
      durationSec: 30,
      bgmMood: 'scheming',
      narrationSubtitle: `Under pouring rain at the harbor, ${heroName} disguises inside a crate to slip past!`,
      beats: [
        {
          offsetRatio: 0.0,
          caption: `${heroName} sneaks behind cargo crates`,
          action: 'disguise',
          heroPos: { x: 0.32, y: 0.72 },
          villainPos: { x: 0.68, y: 0.72 },
          heroExpression: 'smug',
          villainExpression: 'surprised',
          heroEmote: 'sweat',
          villainEmote: 'question',
          prop: 'wooden_crate',
          sfx: 'pop',
        },
        {
          offsetRatio: 0.55,
          caption: `Brik joins the team to clear the harbor traps!`,
          action: 'teamwork',
          heroPos: { x: 0.42, y: 0.72 },
          villainPos: { x: 0.82, y: 0.72 },
          memePos: { x: 0.25, y: 0.72 },
          heroExpression: 'happy',
          villainExpression: 'angry',
          heroEmote: 'idea',
          villainEmote: 'anger',
          prop: 'padlock',
          sfx: 'metal_clang',
        },
      ],
    },
    {
      actNumber: 3,
      title: 'Volcano Trap Showdown',
      locationLabel: 'MOLTEN VOLCANO',
      scenery: 'volcano_lava',
      weather: 'storm',
      transitionIn: 'flash_cut',
      durationSec: 30,
      bgmMood: 'intense',
      narrationSubtitle: `At the volcano summit, ${heroName} and ${villainName} clash in an epic energy beam battle!`,
      beats: [
        {
          offsetRatio: 0.0,
          caption: `${heroName} leaps through fiery traps!`,
          action: 'trap_dodge',
          heroPos: { x: 0.34, y: 0.72 },
          villainPos: { x: 0.72, y: 0.72 },
          heroExpression: 'surprised',
          villainExpression: 'evil',
          heroEmote: 'exclamation',
          villainEmote: 'anger',
          prop: 'bomb',
          sfx: 'boing',
        },
        {
          offsetRatio: 0.45,
          caption: `FINAL CLASH FOR THE STAR-DONUT!`,
          action: 'climax_clash',
          heroPos: { x: 0.36, y: 0.72 },
          villainPos: { x: 0.66, y: 0.72 },
          heroExpression: 'angry',
          villainExpression: 'panic',
          heroEmote: 'exclamation',
          villainEmote: 'sweat',
          prop: 'mini_sun',
          sfx: 'explosion',
          cameraZoom: 1.14,
          screenShake: 0.45,
        },
      ],
    },
    {
      actNumber: 4,
      title: 'Cosmic Victory Celebration',
      locationLabel: 'STARLIGHT VILLAGE',
      scenery: 'night_yard',
      weather: 'confetti',
      transitionIn: 'curtain_drop',
      durationSec: 30,
      bgmMood: 'karma',
      narrationSubtitle: `${heroName} reclaims the Star-Donut and shares a slice under the starry sky!`,
      beats: [
        {
          offsetRatio: 0.0,
          caption: `${heroName} celebrates with friends!`,
          action: 'celebrate',
          heroPos: { x: 0.42, y: 0.72 },
          villainPos: { x: 0.76, y: 0.72 },
          memePos: { x: 0.24, y: 0.72 },
          heroExpression: 'happy',
          villainExpression: 'crying',
          heroEmote: 'heart',
          villainEmote: 'broken_heart',
          prop: 'birthday_cake',
          sfx: 'victory_jingle',
          voice: 'happy_chirp',
        },
      ],
    },
  ];
}

function normalizeVec2(v: unknown, fallback: Vec2): Vec2 {
  if (typeof v === 'object' && v !== null) {
    const rec = v as Record<string, unknown>;
    if (typeof rec.x === 'number' && typeof rec.y === 'number') {
      return { x: clamp(rec.x, 0.08, 0.92), y: clamp(rec.y, 0.25, 0.86) };
    }
  }
  return fallback;
}

function isHudStyle(val: unknown): val is HudStyle {
  return val === 'classic' || val === 'cinema_clean' || val === 'level_dots' || val === 'depth_ruler';
}

function normalizeSquash(val: unknown): { sx: number; sy: number; angle?: number } | undefined {
  if (typeof val !== 'object' || val === null) return undefined;
  const r = val as Record<string, unknown>;
  if (typeof r.sx === 'number' && typeof r.sy === 'number') {
    return {
      sx: clamp(r.sx, 0.25, 2.4),
      sy: clamp(r.sy, 0.25, 2.4),
      angle: typeof r.angle === 'number' && Number.isFinite(r.angle) ? r.angle : undefined,
    };
  }
  return undefined;
}

function normalizeHeldSpec(val: unknown): HeldPropSpec | undefined {
  if (typeof val !== 'object' || val === null) return undefined;
  const r = val as Record<string, unknown>;
  if (typeof r.propId !== 'string') return undefined;
  const side =
    r.handSide === 'left' || r.handSide === 'right' || r.handSide === 'both' || r.handSide === 'head'
      ? r.handSide
      : 'right';
  return {
    propId: r.propId as PropId,
    handSide: side,
    angle: typeof r.angle === 'number' && Number.isFinite(r.angle) ? r.angle : undefined,
    scale: typeof r.scale === 'number' && Number.isFinite(r.scale) ? r.scale : undefined,
    state: typeof r.state === 'number' && Number.isFinite(r.state) ? r.state : undefined,
  };
}

function normalizeT9Params(config: EpisodeConfig): NormalizedT9 {
  const p = config.params as Record<string, unknown>;
  const movieTitle =
    typeof p.movieTitle === 'string' && p.movieTitle.trim().length > 0
      ? p.movieTitle.trim()
      : config.title;
  const logline =
    typeof p.logline === 'string' && p.logline.trim().length > 0
      ? p.logline.trim()
      : `${config.characters.hero.name} embarks on an unforgettable cartoon adventure!`;
  const hudStyle: HudStyle = isHudStyle(p.hudStyle) ? p.hudStyle : 'classic';
  const silentActing = typeof p.silentActing === 'boolean' ? p.silentActing : false;
  const showCinematicBars =
    typeof p.showCinematicBars === 'boolean' ? p.showCinematicBars : hudStyle === 'classic';
  const endingCardText =
    typeof p.endingCardText === 'string' && p.endingCardText.trim().length > 0
      ? p.endingCardText.trim()
      : 'THE END — WHAT STORY SHOULD WE MAKE NEXT?';

  const rawActs = Array.isArray(p.acts) && p.acts.length > 0
    ? (p.acts as Array<Record<string, unknown>>)
    : (defaultActsForStory(config.characters.hero.name, config.characters.villain.name) as unknown as Array<Record<string, unknown>>);

  const acts: NormalizedAct[] = rawActs.map((a, idx) => {
    const scenery: SceneryTheme = isSceneryTheme(a.scenery)
      ? a.scenery
      : SCENERY_THEMES[idx % SCENERY_THEMES.length]!;
    const weather: WeatherType = isWeather(a.weather) ? a.weather : 'clear';
    const transitionIn: SceneTransitionKind = isTransition(a.transitionIn)
      ? a.transitionIn
      : VALID_TRANSITIONS[(idx % (VALID_TRANSITIONS.length - 1)) + 1]!;
    const narrationSubtitle =
      typeof a.narrationSubtitle === 'string' && a.narrationSubtitle.trim().length > 0
        ? a.narrationSubtitle.trim()
        : typeof a.title === 'string'
          ? a.title
          : `Act ${idx + 1}`;
    const rawBeats = Array.isArray(a.beats) ? (a.beats as Array<Record<string, unknown>>) : [];
    const beats: NormalizedBeat[] =
      rawBeats.length > 0
        ? rawBeats
            .map((b, bIdx): NormalizedBeat => {
              const rawHeld =
                typeof b.heldProps === 'object' && b.heldProps !== null
                  ? (b.heldProps as Record<string, unknown>)
                  : undefined;
              const heldHero = rawHeld ? normalizeHeldSpec(rawHeld.hero) : undefined;
              const heldVillain = rawHeld ? normalizeHeldSpec(rawHeld.villain) : undefined;
              const rawTc =
                typeof b.thoughtChain === 'object' && b.thoughtChain !== null
                  ? (b.thoughtChain as Record<string, unknown>)
                  : undefined;
              const rawPolaroid =
                typeof b.polaroidCard === 'object' && b.polaroidCard !== null
                  ? (b.polaroidCard as Record<string, unknown>)
                  : undefined;
              const rawPopup =
                typeof b.comicPopup === 'object' && b.comicPopup !== null
                  ? (b.comicPopup as Record<string, unknown>)
                  : undefined;

              return {
                offsetRatio:
                  typeof b.offsetRatio === 'number' && Number.isFinite(b.offsetRatio)
                    ? clamp(b.offsetRatio, 0, 0.99)
                    : bIdx / Math.max(1, rawBeats.length),
                caption: typeof b.caption === 'string' ? b.caption.trim() : '',
                action: isAction(b.action) ? b.action : VALID_ACTIONS[bIdx % VALID_ACTIONS.length]!,
                stageAction:
                  typeof b.stageAction === 'string'
                    ? (b.stageAction as BeatStageAction)
                    : undefined,
                beatSpec: (typeof b.beatSpec === 'object' && b.beatSpec !== null
                  ? b.beatSpec
                  : undefined) as StoryBeatSpec | undefined,
                props: Array.isArray(b.props)
                  ? (b.props as Array<{ propId: PropId; pos: Vec2; scale?: number; role?: string }>)
                  : undefined,
                heroPos: normalizeVec2(b.heroPos, { x: 0.32, y: 0.72 }),
                villainPos: normalizeVec2(b.villainPos, { x: 0.72, y: 0.72 }),
                memePos: b.memePos ? normalizeVec2(b.memePos, { x: 0.2, y: 0.72 }) : undefined,
                heroExpression: (typeof b.heroExpression === 'string'
                  ? b.heroExpression
                  : 'happy') as ExpressionState,
                villainExpression: (typeof b.villainExpression === 'string'
                  ? b.villainExpression
                  : 'evil') as ExpressionState,
                heroEmote: (typeof b.heroEmote === 'string'
                  ? b.heroEmote
                  : null) as EmoteIcon | null,
                villainEmote: (typeof b.villainEmote === 'string'
                  ? b.villainEmote
                  : null) as EmoteIcon | null,
                prop: typeof b.prop === 'string' ? (b.prop as PropId) : undefined,
                sfx: typeof b.sfx === 'string' ? (b.sfx as SfxId) : undefined,
                voice: typeof b.voice === 'string' ? (b.voice as VoiceId) : undefined,
                cameraZoom:
                  typeof b.cameraZoom === 'number' && Number.isFinite(b.cameraZoom)
                    ? clamp(b.cameraZoom, 0.85, 1.85)
                    : 1.0,
                screenShake:
                  typeof b.screenShake === 'number' && Number.isFinite(b.screenShake)
                    ? clamp(b.screenShake, 0, 1)
                    : 0,
                cameraTargetX:
                  typeof b.cameraTargetX === 'number' && Number.isFinite(b.cameraTargetX)
                    ? b.cameraTargetX
                    : undefined,
                cameraTargetY:
                  typeof b.cameraTargetY === 'number' && Number.isFinite(b.cameraTargetY)
                    ? b.cameraTargetY
                    : undefined,
                cameraTiltDeg:
                  typeof b.cameraTiltDeg === 'number' && Number.isFinite(b.cameraTiltDeg)
                    ? clamp(b.cameraTiltDeg, -14, 14)
                    : undefined,
                cameraShot:
                  typeof b.cameraShot === 'string'
                    ? (b.cameraShot as CameraShotType)
                    : undefined,
                tetheredCam:
                  b.tetheredCam === 'none' ||
                  b.tetheredCam === 'hero' ||
                  b.tetheredCam === 'villain' ||
                  b.tetheredCam === 'both'
                    ? b.tetheredCam
                    : undefined,
                comicCallout:
                  typeof b.comicCallout === 'string' && b.comicCallout.trim().length > 0
                    ? b.comicCallout.trim()
                    : undefined,
                comicPopup:
                  rawPopup && typeof rawPopup.text === 'string' && rawPopup.text.trim().length > 0
                    ? {
                        text: rawPopup.text.trim(),
                        target:
                          rawPopup.target === 'hero' ||
                          rawPopup.target === 'villain' ||
                          rawPopup.target === 'center'
                            ? rawPopup.target
                            : undefined,
                        color: typeof rawPopup.color === 'string' ? rawPopup.color : undefined,
                      }
                    : undefined,
                thoughtChain:
                  rawTc && Array.isArray(rawTc.icons) && rawTc.icons.length > 0
                    ? {
                        actor: rawTc.actor === 'villain' ? 'villain' : 'hero',
                        icons: rawTc.icons as EmoteIcon[],
                        arrow: typeof rawTc.arrow === 'boolean' ? rawTc.arrow : true,
                      }
                    : undefined,
                polaroidCard: rawPolaroid
                  ? {
                      title: typeof rawPolaroid.title === 'string' ? rawPolaroid.title : undefined,
                      scenery: isSceneryTheme(rawPolaroid.scenery) ? rawPolaroid.scenery : undefined,
                      heroExpr:
                        typeof rawPolaroid.heroExpr === 'string'
                          ? (rawPolaroid.heroExpr as ExpressionState)
                          : undefined,
                      villainExpr:
                        typeof rawPolaroid.villainExpr === 'string'
                          ? (rawPolaroid.villainExpr as ExpressionState)
                          : undefined,
                    }
                  : undefined,
                heroSquash: normalizeSquash(b.heroSquash),
                villainSquash: normalizeSquash(b.villainSquash),
                heroMaterial:
                  typeof b.heroMaterial === 'string'
                    ? (b.heroMaterial as CharacterMaterialEffect)
                    : undefined,
                villainMaterial:
                  typeof b.villainMaterial === 'string'
                    ? (b.villainMaterial as CharacterMaterialEffect)
                    : undefined,
                heldProps:
                  heldHero || heldVillain
                    ? { hero: heldHero, villain: heldVillain }
                    : undefined,
                bgmMood: typeof b.bgmMood === 'string' ? (b.bgmMood as BgmMood) : undefined,
              };
            })
            .sort((x, y) => x.offsetRatio - y.offsetRatio)
        : [
            {
              offsetRatio: 0,
              caption: narrationSubtitle,
              action: VALID_ACTIONS[idx % VALID_ACTIONS.length]!,
              heroPos: { x: 0.34, y: 0.72 },
              villainPos: { x: 0.72, y: 0.72 },
              heroExpression: 'happy',
              villainExpression: 'evil',
              heroEmote: 'exclamation',
              villainEmote: 'anger',
              cameraZoom: 1,
              screenShake: 0,
            },
          ];

    return {
      actNumber: typeof a.actNumber === 'number' ? Math.max(1, Math.round(a.actNumber)) : idx + 1,
      title: typeof a.title === 'string' && a.title.trim().length > 0 ? a.title.trim() : `Act ${idx + 1}`,
      locationLabel:
        typeof a.locationLabel === 'string' && a.locationLabel.trim().length > 0
          ? a.locationLabel.trim()
          : scenery.replace(/_/g, ' ').toUpperCase(),
      scenery,
      variant: isSceneryVariant(a.variant) ? a.variant : undefined,
      weather,
      transitionIn,
      weight:
        typeof a.durationSec === 'number' && Number.isFinite(a.durationSec) && a.durationSec > 0
          ? a.durationSec
          : 1,
      bgmMood: (typeof a.bgmMood === 'string' ? a.bgmMood : 'playful') as BgmMood,
      narrationSubtitle,
      beats,
      hudStyle: isHudStyle(a.hudStyle) ? a.hudStyle : undefined,
      silentActing: typeof a.silentActing === 'boolean' ? a.silentActing : undefined,
      levelNumber:
        typeof a.levelNumber === 'number' && Number.isFinite(a.levelNumber)
          ? Math.max(1, Math.round(a.levelNumber))
          : undefined,
      depthMeters:
        typeof a.depthMeters === 'number' && Number.isFinite(a.depthMeters)
          ? Math.max(0, a.depthMeters)
          : undefined,
      depthStartMeters:
        typeof a.depthStartMeters === 'number' && Number.isFinite(a.depthStartMeters)
          ? Math.max(0, a.depthStartMeters)
          : undefined,
      depthEndMeters:
        typeof a.depthEndMeters === 'number' && Number.isFinite(a.depthEndMeters)
          ? Math.max(0, a.depthEndMeters)
          : undefined,
      levelStencil:
        typeof a.levelStencil === 'string' || typeof a.levelStencil === 'number'
          ? a.levelStencil
          : undefined,
      shaftDirection:
        a.shaftDirection === 'up' || a.shaftDirection === 'down' ? a.shaftDirection : undefined,
    };
  });

  return {
    movieTitle,
    logline,
    showCinematicBars,
    hudStyle,
    silentActing,
    acts,
    endingCardText,
    particleDensity:
      typeof p.particleDensity === 'number'
        ? clamp(p.particleDensity, 0, 2)
        : clamp(config.simulation?.particleDensity ?? 1.0, 0, 2),
  };
}

export class T9LongStoryAdventureMovieEngine implements SimulationEngine {
  public readonly templateId = 'T9_LongStoryAdventureMovie' as const;
  private config!: EpisodeConfig;
  private tokens: DesignTokens = DEFAULT_DESIGN_TOKENS;
  private params!: NormalizedT9;
  private rng!: SeededRandom;
  private seed = 909;

  private juice!: JuiceSystem;
  private camera = new DirectorCamera();
  private audio = new AudioEventLedger();
  private heroRig!: CharacterRig;
  private villainRig!: CharacterRig;
  private memeRig?: CharacterRig;
  private hybridRig?: CharacterRig;

  private frameIndex = 0;
  private totalFrames = 180;
  private arenaW = 1920;
  private arenaH = 1080;

  private openingDur = 0;
  private endingDur = 0;
  private actStarts: number[] = [];
  private actDurations: number[] = [];

  private lastActIdx = -1;
  private lastBeatKey = '';

  private heroPos: Vec2 = { x: 500, y: 740 };
  private villainPos: Vec2 = { x: 1320, y: 740 };
  private memePos: Vec2 = { x: 320, y: 740 };
  private hybridPos: Vec2 = { x: 380, y: 660 };
  private heroRot = 0;
  private villainRot = 0;
  private propState = 0;
  private propScale = 1;
  private heroHiddenInCrate = false;
  private crouchFiredBeat = '';
  private landFiredBeat = '';
  private cameraPanX = 0;
  private heroSquashOverride?: { sx: number; sy: number; angle?: number };
  private villainSquashOverride?: { sx: number; sy: number; angle?: number };
  private heroVoiceWindow: { startSec: number; syllables: number; voiceId: VoiceId } | null = null;
  private villainVoiceWindow: { startSec: number; syllables: number; voiceId: VoiceId } | null = null;
  private firedFoleyKeys = new Set<string>();
  private activeBgmMood: BgmMood = 'playful';

  public init(seed: number, config: EpisodeConfig, designTokens: DesignTokens = DEFAULT_DESIGN_TOKENS): void {
    this.seed = seed;
    this.config = config;
    this.tokens = designTokens;
    this.params = normalizeT9Params(config);
    this.rng = createSeededRandom(hashSeed(seed, 't9_core'));

    this.juice = new JuiceSystem(hashSeed(seed, 't9_juice'));
    this.juice.densityMultiplier = this.params.particleDensity;
    this.juice.shakeIntensityMultiplier = clamp(config.simulation?.screenShakeIntensity ?? 1.0, 0, 2);
    this.juice.hitStopEnabled = config.simulation?.hitStopEnabled ?? true;
    this.camera.reset();
    this.audio.clear();

    this.frameIndex = 0;
    this.totalFrames = Math.max(1, Math.round(config.durationSec * config.fps));
    const dims = FORMAT_DIMENSIONS[config.format];
    this.arenaW = dims.width;
    this.arenaH = dims.height;

    const dur = config.durationSec;
    this.openingDur = clamp(dur * 0.06, Math.min(0.24, dur * 0.14), 5.0);
    this.endingDur = clamp(dur * 0.09, Math.min(0.28, dur * 0.16), 10.0);
    const actsTotalDur = Math.max(0.2, dur - this.openingDur - this.endingDur);
    const totalWeight = this.params.acts.reduce((acc, a) => acc + a.weight, 0) || 1;

    this.actStarts = [];
    this.actDurations = [];
    let cursor = this.openingDur;
    for (const a of this.params.acts) {
      const ad = (a.weight / totalWeight) * actsTotalDur;
      this.actStarts.push(cursor);
      this.actDurations.push(ad);
      cursor += ad;
    }

    this.lastActIdx = -1;
    this.lastBeatKey = '';
    this.cameraPanX = 0;
    this.propState = 0;
    this.propScale = 1;
    this.heroHiddenInCrate = false;
    this.crouchFiredBeat = '';
    this.landFiredBeat = '';
    this.heroSquashOverride = undefined;
    this.villainSquashOverride = undefined;
    this.heroVoiceWindow = null;
    this.villainVoiceWindow = null;
    this.firedFoleyKeys.clear();

    this.heroRig = new CharacterRig(config.characters.hero, hashSeed(seed, 't9_hero'), designTokens);
    this.villainRig = new CharacterRig(config.characters.villain, hashSeed(seed, 't9_villain'), designTokens);
    if (config.characters.meme) {
      this.memeRig = new CharacterRig(config.characters.meme, hashSeed(seed, 't9_meme'), designTokens);
    }
    if (config.characters.hybrid) {
      this.hybridRig = new CharacterRig(config.characters.hybrid, hashSeed(seed, 't9_hybrid'), designTokens);
    }

    this.heroRig.setExpression('happy', true);
    this.villainRig.setExpression('evil', true);
    this.memeRig?.setExpression('happy', true);
    this.hybridRig?.setExpression('smug', true);
    this.activeBgmMood = this.params.acts[0]!.bgmMood;
    this.emitBgmMood(this.activeBgmMood);
  }

  private panFromX(x: number): number {
    return clamp((x / Math.max(1, this.arenaW)) * 2 - 1, -0.75, 0.75);
  }

  private emitSfx(sfxId: SfxId, opts?: { gain?: number; pitchMul?: number; pan?: number; frameOffset?: number }): void {
    const f = this.frameIndex + (opts?.frameOffset ?? 0);
    this.audio.record({
      frameIndex: f,
      timeSec: f / this.config.fps,
      type: 'sfx',
      sfxId,
      gain: opts?.gain ?? 0.85,
      pitchMul: opts?.pitchMul ?? 1.0,
      pan: opts?.pan ?? this.panFromX(this.heroPos.x),
    });
  }

  private emitNote(noteIndex: number, opts?: { gain?: number; pan?: number; frameOffset?: number }): void {
    const f = this.frameIndex + (opts?.frameOffset ?? 0);
    this.audio.record({
      frameIndex: f,
      timeSec: f / this.config.fps,
      type: 'note',
      scale: this.config.audio.scale,
      noteIndex,
      instrument: this.config.audio.instrument,
      gain: opts?.gain ?? 0.72,
      pan: opts?.pan ?? 0,
    });
  }

  private emitVoice(
    voiceId: VoiceId,
    basePitchHz: number,
    frameOffset = 0,
    actor: 'hero' | 'villain' | 'meme' | 'hybrid' = 'hero',
    syllables = 3,
    phraseSeed = 1,
  ): void {
    const f = this.frameIndex + frameOffset;
    const cfg =
      actor === 'villain'
        ? this.config.characters.villain
        : actor === 'meme' && this.config.characters.meme
          ? this.config.characters.meme
          : actor === 'hybrid' && this.config.characters.hybrid
            ? this.config.characters.hybrid
            : this.config.characters.hero;
    const actorX =
      actor === 'villain'
        ? this.villainPos.x
        : actor === 'meme'
          ? this.memePos.x
          : actor === 'hybrid'
            ? this.hybridPos.x
            : this.heroPos.x;
    const clampedSyl = clamp(Math.round(syllables), 1, 5);
    this.audio.record({
      frameIndex: f,
      timeSec: f / this.config.fps,
      type: 'voice',
      voiceId,
      basePitchHz: basePitchHz || cfg.voiceProfile.basePitchHz,
      timbre: cfg.voiceProfile.timbre,
      syllables: clampedSyl,
      phraseSeed,
      gain: 0.78,
      pan: this.panFromX(actorX),
    });
    const startSec = f / this.config.fps;
    if (actor === 'villain') {
      this.villainVoiceWindow = { startSec, syllables: clampedSyl, voiceId };
    } else if (actor === 'hero') {
      this.heroVoiceWindow = { startSec, syllables: clampedSyl, voiceId };
    }
  }

  private getVocalEnvelope(
    win: { startSec: number; syllables: number; voiceId: VoiceId } | null,
    timeSec: number,
  ): number {
    if (!win) return 0;
    const elapsed = timeSec - win.startSec;
    if (elapsed < 0) return 0;
    if (win.syllables <= 1) {
      const dur = win.voiceId === 'sad_whimper' ? 0.34 : 0.22;
      if (elapsed >= dur) return 0;
      return Math.sin((elapsed / dur) * Math.PI);
    }
    const stepDur = 0.14;
    const activeDur = win.voiceId === 'sad_whimper' ? 0.115 : 0.105;
    if (elapsed >= win.syllables * stepDur) return 0;
    const local = elapsed % stepDur;
    return local < activeDur ? Math.sin((local / activeDur) * Math.PI) : 0;
  }

  private emitBgmMood(bgmMood: BgmMood): void {
    this.audio.record({
      frameIndex: this.frameIndex,
      timeSec: this.frameIndex / this.config.fps,
      type: 'bgm_mood',
      bgmMood,
    });
  }

  private emitBgmMoodIfChanged(bgmMood: BgmMood): void {
    if (bgmMood === this.activeBgmMood) return;
    this.activeBgmMood = bgmMood;
    this.emitBgmMood(bgmMood);
  }

  private getFloorYRatio(): number {
    return this.config.format === '9:16' ? 0.64 : 0.76;
  }

  private getTimelineSlice(timeSec: number): T9Slice {
    const acts = this.params.acts;
    const firstAct = acts[0]!;
    if (timeSec < this.openingDur) {
      return {
        phase: 'opening',
        actIdx: 0,
        actLocalT: clamp(timeSec / Math.max(0.05, this.openingDur), 0, 1),
        actDurSec: this.openingDur,
        act: firstAct,
        beatIdx: 0,
        beatLocalT: clamp(timeSec / Math.max(0.05, this.openingDur), 0, 1),
        beat: firstAct.beats[0]!,
        prevBeat: firstAct.beats[0]!,
      };
    }

    const endStart = this.config.durationSec - this.endingDur;
    const lastAct = acts[acts.length - 1]!;
    if (timeSec >= endStart) {
      const lb = lastAct.beats[lastAct.beats.length - 1]!;
      const lt = clamp((timeSec - endStart) / Math.max(0.05, this.endingDur), 0, 1);
      return {
        phase: 'ending',
        actIdx: acts.length - 1,
        actLocalT: lt,
        actDurSec: this.endingDur,
        act: lastAct,
        beatIdx: lastAct.beats.length - 1,
        beatLocalT: lt,
        beat: lb,
        prevBeat: lb,
      };
    }

    let actIdx = acts.length - 1;
    for (let i = 0; i < acts.length; i += 1) {
      const s = this.actStarts[i]!;
      const e = s + this.actDurations[i]!;
      if (timeSec < e || i === acts.length - 1) {
        actIdx = i;
        break;
      }
    }

    const act = acts[actIdx]!;
    const actStart = this.actStarts[actIdx]!;
    const actDurSec = Math.max(0.05, this.actDurations[actIdx]!);
    const actLocalT = clamp((timeSec - actStart) / actDurSec, 0, 1);

    let beatIdx = 0;
    for (let b = 0; b < act.beats.length; b += 1) {
      if (actLocalT >= act.beats[b]!.offsetRatio) {
        beatIdx = b;
      }
    }
    const beat = act.beats[beatIdx]!;
    const prevBeat = beatIdx > 0 ? act.beats[beatIdx - 1]! : beat;
    const nextOffset = beatIdx + 1 < act.beats.length ? act.beats[beatIdx + 1]!.offsetRatio : 1.0;
    const span = Math.max(0.05, nextOffset - beat.offsetRatio);
    const beatLocalT = clamp((actLocalT - beat.offsetRatio) / span, 0, 1);

    return {
      phase: 'act',
      actIdx,
      actLocalT,
      actDurSec,
      act,
      beatIdx,
      beatLocalT,
      beat,
      prevBeat,
    };
  }

  public step(dt: number): void {
    const stepDt = dt > 0 ? dt : 1 / this.config.fps;
    const timeSec = this.frameIndex / this.config.fps;
    const slice = this.getTimelineSlice(timeSec);
    const beatKey = `${slice.phase}_${slice.actIdx}_${slice.beatIdx}`;

    if (slice.phase === 'act' && slice.actIdx !== this.lastActIdx) {
      this.lastActIdx = slice.actIdx;
      this.heroRig.clearTrail();
      this.villainRig.clearTrail();
      this.emitSfx('whoosh', { gain: 0.72 });
      this.emitNote(slice.actIdx * 2, { frameOffset: 2 });
      this.emitBgmMoodIfChanged(slice.beat.bgmMood ?? slice.act.bgmMood);
    }

    if (beatKey !== this.lastBeatKey) {
      this.lastBeatKey = beatKey;
      this.onBeatTransition(slice);
    }

    const floorY = this.arenaH * this.getFloorYRatio();
    const radius = this.config.format === '9:16' ? 54 : 62;
    this.heroRot = 0;
    this.villainRot = 0;
    this.propState = 0;
    this.propScale = 1;
    this.heroHiddenInCrate = false;

    this.heroSquashOverride = undefined;
    this.villainSquashOverride = undefined;

    if (slice.phase === 'opening') {
      const enterU = evaluateEasing('easeInOutCubic', slice.actLocalT);
      const startX = this.arenaW * 0.22;
      this.heroPos = { x: lerp(startX, this.arenaW * 0.34, enterU), y: floorY - radius };
      this.heroRot = (this.heroPos.x - startX) / Math.max(12, radius);
      this.villainPos = { x: lerp(this.arenaW * 0.78, this.arenaW * 0.68, enterU), y: floorY - radius * 1.12 };
      this.camera.targetX = 0;
      this.camera.targetY = 0;
      this.camera.targetRotation = 0;
      this.camera.targetZoom = 1.04;
    } else if (slice.phase === 'ending') {
      const endU = evaluateEasing('easeInOutCubic', clamp(slice.actLocalT * 1.4, 0, 1));
      const hFrom = this.arenaW * 0.32;
      this.heroPos = { x: lerp(hFrom, this.arenaW * 0.42, endU), y: floorY - radius };
      this.heroRot = (this.heroPos.x - hFrom) / Math.max(12, radius);
      this.villainPos = { x: this.arenaW * 0.72, y: floorY - radius * 1.12 };
      this.memePos = { x: lerp(this.arenaW * 0.16, this.arenaW * 0.24, endU), y: floorY - radius * 0.9 };
      this.camera.targetX = 0;
      this.camera.targetY = 0;
      this.camera.targetRotation = 0;
      this.camera.targetZoom = 1.02;
      if (this.frameIndex % Math.max(8, Math.round(this.config.fps * 0.45)) === 0) {
        this.juice.emitBurst('confetti', this.arenaW * this.rng.range(0.2, 0.8), this.arenaH * 0.26, 12, '#FFD166', 100, 320, 10);
      }
    } else {
      this.updateActChoreography(slice, floorY, radius, stepDt, beatKey);
    }

    const hybridR = radius * 0.82;
    const minHeroSep = radius + hybridR + 38;
    const minMemeSep = radius * 0.9 + hybridR + 30;
    const memeActive = Boolean(
      slice.beat.memePos ||
        slice.beat.action === 'teamwork' ||
        slice.beat.action === 'celebrate' ||
        slice.phase === 'ending',
    );
    const hasLeftStageProp =
      slice.phase === 'act' &&
      Boolean(slice.beat.props?.some((p) => p.pos.x < 0.25 && p.propId === 'giant_fan'));
    let hxCand = this.heroPos.x - minHeroSep;
    let hyCand =
      slice.beat.action === 'climax_clash'
        ? this.heroPos.y - 96
        : floorY - hybridR;
    const hitsMeme = (cx: number): boolean =>
      memeActive && Math.abs(cx - this.memePos.x) < minMemeSep;
    const hitsStageProp = (cx: number): boolean =>
      slice.phase === 'act' &&
      Boolean(
        slice.beat.props?.some(
          (p) =>
            p.role !== 'held_hero' &&
            p.role !== 'held_villain' &&
            p.role !== 'head_hero' &&
            p.role !== 'head_villain' &&
            Math.abs(cx - p.pos.x * this.arenaW) < hybridR + 58,
        ),
      );
    if (hxCand < hybridR * 1.4 || hasLeftStageProp || hitsMeme(hxCand) || hitsStageProp(hxCand)) {
      const midSpace = this.villainPos.x - this.heroPos.x;
      const rightCand = this.heroPos.x + minHeroSep;
      if (
        midSpace > minHeroSep + radius * 1.12 + hybridR + 28 &&
        !hitsMeme(rightCand) &&
        !hitsStageProp(rightCand)
      ) {
        hxCand = rightCand;
      } else {
        // Hover cleanly above-left in mid-air like a glowing star sprite!
        hxCand = clamp(this.heroPos.x - radius * 1.35, hybridR * 1.4, this.arenaW - hybridR * 1.4);
        hyCand = Math.max(hybridR * 2.4, this.heroPos.y - radius * 2.25);
      }
    }
    this.hybridPos = {
      x: clamp(hxCand, hybridR, this.arenaW - hybridR),
      y: hyCand,
    };

    this.heroRig.update(stepDt, this.heroPos, radius, { lookAt: this.villainPos });
    this.villainRig.update(stepDt, this.villainPos, radius * 1.12, { lookAt: this.heroPos });
    if (this.memeRig) {
      this.memeRig.update(stepDt, this.memePos, radius * 0.9, { lookAt: this.heroPos });
    }
    if (this.hybridRig) {
      this.hybridRig.update(stepDt, this.hybridPos, radius * 0.82, { lookAt: this.villainPos });
    }

    for (const rp of [...this.heroRig.drainParticles(), ...this.villainRig.drainParticles()]) {
      this.juice.spawnParticle(rp);
    }

    this.juice.update(stepDt);
    this.camera.update(stepDt);
    this.frameIndex += 1;
  }

  private onBeatTransition(slice: T9Slice): void {
    if (slice.phase === 'opening') {
      this.heroRig.setExpression('happy');
      this.villainRig.setExpression('evil');
      this.memeRig?.setExpression('happy');
      this.hybridRig?.setExpression('smug');
      this.emitSfx('pop', { gain: 0.78 });
      return;
    }

    if (slice.phase === 'ending') {
      this.heroRig.setExpression('happy');
      this.villainRig.setExpression('crying');
      this.memeRig?.setExpression('happy');
      this.hybridRig?.setExpression('happy');
      this.emitSfx('victory_jingle', { gain: 0.94 });
      this.emitVoice(
        'happy_chirp',
        this.config.characters.hero.voiceProfile.basePitchHz,
        4,
        'hero',
        3,
        hashSeed(this.seed, 'ending'),
      );
      this.emitBgmMoodIfChanged('karma');
      this.juice.emitBurst('confetti', this.arenaW * 0.5, this.arenaH * 0.34, 60, '#FFD166', 160, 500, 12);
      return;
    }

    const b = slice.beat;
    this.emitBgmMoodIfChanged(b.bgmMood ?? slice.act.bgmMood);
    this.heroRig.setExpression(b.heroExpression);
    this.villainRig.setExpression(b.villainExpression);

    if (this.memeRig) {
      const memeExpr: ExpressionState =
        b.action === 'celebrate'
          ? 'happy'
          : b.action === 'climax_clash'
            ? 'panic'
            : b.action === 'trap_dodge' || b.action === 'chase'
              ? 'surprised'
              : b.action === 'teamwork' || b.action === 'disguise'
                ? 'smug'
                : b.action === 'argument'
                  ? 'angry'
                  : 'happy';
      this.memeRig.setExpression(memeExpr);
    }
    if (this.hybridRig) {
      const hybridExpr: ExpressionState =
        b.action === 'celebrate' || b.action === 'teamwork'
          ? 'happy'
          : b.action === 'climax_clash'
            ? 'angry'
            : b.action === 'trap_dodge'
              ? 'panic'
              : 'smug';
      this.hybridRig.setExpression(hybridExpr);
    }

    this.camera.targetZoom = b.cameraZoom;

    if (b.screenShake > 0) {
      this.juice.addShake(b.screenShake);
    }
    if (b.sfx) {
      const sfxActorX = b.sfx === 'laser_zap' || b.sfx === 'alarm' ? this.villainPos.x : this.heroPos.x;
      this.emitSfx(b.sfx, { gain: 0.84, pan: this.panFromX(sfxActorX) });
    } else if (b.action === 'climax_clash') {
      this.emitSfx('explosion', { gain: 0.9, pan: 0 });
    } else if (b.action === 'trap_dodge') {
      this.emitSfx('boing', { gain: 0.8, pan: this.panFromX(this.heroPos.x) });
    } else if (b.action === 'celebrate') {
      this.emitSfx('victory_jingle', { gain: 0.85, pan: 0 });
    }

    if (b.voice) {
      const isVillainVoice = b.voice === 'angry_growl' || (b.voice === 'panic_gasp' && b.villainExpression === 'panic');
      const actor: 'hero' | 'villain' = isVillainVoice ? 'villain' : 'hero';
      const pitch =
        actor === 'villain'
          ? this.config.characters.villain.voiceProfile.basePitchHz
          : this.config.characters.hero.voiceProfile.basePitchHz;
      const sylCount = 2 + ((slice.actIdx + slice.beatIdx + b.voice.length) % 3); // 2..4 expressive syllables
      const pSeed = hashSeed(this.seed, `${slice.actIdx}_${slice.beatIdx}_${b.voice}`);
      this.emitVoice(b.voice, pitch, 3, actor, sylCount, pSeed);
    }

    if (b.action === 'climax_clash') {
      this.camera.triggerPunchZoom(0.14);
      this.juice.addShake(Math.max(0.4, b.screenShake));
      this.juice.triggerHitStop(2);
      this.juice.emitBurst('shockwave_ring', this.arenaW * 0.5, this.arenaH * this.getFloorYRatio() - 90, 1, '#FEE364', 0, 0, 26);
    } else if (b.action === 'celebrate') {
      this.juice.emitBurst('confetti', this.arenaW * 0.5, this.arenaH * 0.36, 36, '#FFD166', 140, 440, 11);
    }
  }

  private emitMidBeatFoley(slice: T9Slice, beatKey: string, stageAction: BeatStageAction): void {
    const t = slice.beatLocalT;
    const b = slice.beat;
    const fireOnce = (tag: string, sfxId: SfxId, actorX: number, gain = 0.62, pitchMul = 1.0): void => {
      const key = `${beatKey}:${tag}`;
      if (this.firedFoleyKeys.has(key)) return;
      this.firedFoleyKeys.add(key);
      this.emitSfx(sfxId, { gain, pitchMul, pan: this.panFromX(actorX) });
    };

    // Movement roll ticks & footstep patters synced to beat cadence
    if (
      (b.action === 'travel' || b.action === 'sneak' || b.action === 'chase' || stageAction === 'chase_across') &&
      t > 0.08 &&
      t < 0.88
    ) {
      const stepFrames = b.action === 'chase' ? Math.max(6, Math.round(this.config.fps * 0.22)) : Math.max(8, Math.round(this.config.fps * 0.32));
      if (this.frameIndex % stepFrames === 0) {
        const sfx: SfxId = b.action === 'sneak' ? 'footstep_patter' : 'roll_tick';
        this.emitSfx(sfx, {
          gain: b.action === 'sneak' ? 0.38 : 0.44,
          pitchMul: 0.92 + ((this.frameIndex / stepFrames) % 3) * 0.08,
          pan: this.panFromX(this.heroPos.x),
        });
      }
    }

    if (stageAction === 'dodge_obstacle' || b.action === 'trap_dodge') {
      if (t >= 0.18) fireOnce('jump_spring', 'spring_boing', this.heroPos.x, 0.65);
      if (t >= 0.78) fireOnce('land_splat', 'comic_splat', this.heroPos.x, 0.48, 1.15);
    }
    if (stageAction === 'elevator_transit' || slice.act.variant === 'underground_shaft') {
      if (t >= 0.25) fireOnce('shaft_drill', 'drill_buzz', this.heroPos.x, 0.56);
    }
    if (stageAction === 'karma_backfire') {
      if (t >= 0.12) fireOnce('karma_riser', 'riser_whoosh', this.villainPos.x, 0.58);
      if (t >= 0.24) fireOnce('karma_boing', 'spring_boing', this.villainPos.x, 0.7);
      if (t >= 0.8) fireOnce('karma_splat', 'comic_splat', this.villainPos.x, 0.72);
    }
    if (b.action === 'climax_clash') {
      if (t >= 0.08) fireOnce('clash_riser', 'riser_whoosh', this.arenaW * 0.5, 0.68);
      if (t >= 0.48) fireOnce('clash_zap', 'laser_zap', this.arenaW * 0.5, 0.72);
    }
    if (slice.act.scenery === 'antarctica_ice' || b.heroMaterial === 'frozen_ice' || b.villainMaterial === 'frozen_ice') {
      if (t >= 0.35) fireOnce('ice_snap', 'ice_crack', this.heroPos.x, 0.62);
    }
    if (
      slice.act.scenery === 'volcano_lava' ||
      slice.act.scenery === 'furnace_boiler' ||
      slice.act.variant === 'lava_core' ||
      b.heroMaterial === 'spicy_fire' ||
      b.villainMaterial === 'spicy_fire'
    ) {
      if (t >= 0.3) fireOnce('fire_jet', 'fire_whoosh', this.villainPos.x, 0.6);
    }
    if (slice.act.scenery === 'ocean_harbor' && t >= 0.45) {
      fireOnce('ocean_bloop', 'bubble_bloop', this.heroPos.x, 0.52);
    }
    if ((b.polaroidCard || b.action === 'argument') && t >= 0.22) {
      fireOnce('gag_scratch', 'record_scratch', this.villainPos.x, 0.62);
    }
    if (b.bgmMood === 'silent' && t > 0.08 && t < 0.94) {
      const pulseFrames = Math.max(12, Math.round(this.config.fps * 0.85));
      if (this.frameIndex % pulseFrames === 0) {
        const sfx: SfxId =
          b.heldProps?.hero?.propId === 'popcorn_bucket' || b.heroExpression === 'eating'
            ? 'munch'
            : 'countdown_tick';
        this.emitSfx(sfx, {
          gain: 0.48,
          pitchMul: 0.94 + ((this.frameIndex / pulseFrames) % 3) * 0.06,
          pan: this.panFromX(sfx === 'munch' ? this.heroPos.x : this.villainPos.x),
        });
      }
    }
  }

  private resolveTargetPx(raw: number, extent: number): number {
    return Math.abs(raw) <= 1.2 ? raw * extent : raw;
  }

  private updateActChoreography(
    slice: T9Slice,
    floorY: number,
    radius: number,
    stepDt: number,
    beatKey: string,
  ): void {
    const b = slice.beat;
    const prev = slice.prevBeat;
    const isAirborneBeat =
      b.action === 'trap_dodge' ||
      b.action === 'climax_clash' ||
      b.stageAction === 'karma_backfire' ||
      b.stageAction === 'dodge_obstacle';

    const toWorld = (v: Vec2, r: number, allowLift: boolean): Vec2 => ({
      x: v.x * this.arenaW,
      y: allowLift && v.y <= 0.62 ? Math.min(floorY - r, v.y * this.arenaH) : floorY - r,
    });

    const stageAction = b.stageAction ?? mapT9ActionToBeatStageAction(b.action);
    const heroStart = toWorld(b.beatSpec?.actors.heroStart ?? prev.heroPos, radius, false);
    const heroEnd = toWorld(b.beatSpec?.actors.heroEnd ?? b.heroPos, radius, isAirborneBeat);
    const villainStart = toWorld(b.beatSpec?.actors.villainStart ?? prev.villainPos, radius * 1.12, false);
    const villainEnd = toWorld(b.beatSpec?.actors.villainEnd ?? b.villainPos, radius * 1.12, isAirborneBeat);
    const propWorld = b.props?.[0]
      ? { x: b.props[0].pos.x * this.arenaW, y: floorY - 56 }
      : b.beatSpec?.props?.[0]
        ? { x: b.beatSpec.props[0].pos.x * this.arenaW, y: floorY - 56 }
        : { x: (heroEnd.x + villainEnd.x) * 0.5, y: floorY - 56 };

    const pose = solveBeatActionPose(stageAction, {
      beatLocalT: slice.beatLocalT,
      floorY,
      arenaW: this.arenaW,
      arenaH: this.arenaH,
      heroR: radius,
      villainR: radius * 1.12,
      heroStart,
      heroEnd,
      villainStart,
      villainEnd,
      propPos: propWorld,
      allowAirborne: true,
    });

    this.heroPos = pose.heroPos;
    this.villainPos = pose.villainPos;
    this.heroRot = pose.heroRot;
    this.villainRot = pose.villainRot;
    this.propState = pose.propState;
    this.propScale = pose.propScale;
    this.heroHiddenInCrate = pose.heroHiddenInCrate || b.action === 'disguise';
    this.heroSquashOverride = b.heroSquash ?? pose.heroSquash;
    this.villainSquashOverride = b.villainSquash ?? pose.villainSquash;

    const baseMeme = toWorld(b.memePos ?? { x: 0.18, y: 0.72 }, radius * 0.9, false);
    const prevMeme = toWorld(prev.memePos ?? { x: 0.14, y: 0.72 }, radius * 0.9, false);
    const memeU = evaluateEasing('easeInOutCubic', clamp(slice.beatLocalT * 1.35, 0, 1));
    this.memePos = {
      x: lerp(prevMeme.x, baseMeme.x, memeU),
      y: floorY - radius * 0.9,
    };

    // Zero-G gentle floating drift in gravity_chamber (Ch 7 popcorn break)
    if (slice.act.scenery === 'gravity_chamber' && b.action !== 'trap_dodge') {
      const floatT = this.frameIndex / Math.max(1, this.config.fps);
      this.heroPos = {
        x: this.heroPos.x,
        y: this.heroPos.y - (32 + Math.sin(floatT * 2.1) * 14),
      };
      this.memePos = {
        x: this.memePos.x,
        y: this.memePos.y - (26 + Math.cos(floatT * 1.9 + 0.8) * 12),
      };
    }

    if (pose.heroCrouch > 0.12 && this.crouchFiredBeat !== beatKey) {
      this.crouchFiredBeat = beatKey;
      this.heroRig.triggerAnticipationCrouch(pose.heroCrouch);
    }
    if (pose.heroLandingSquash > 0.12 && this.landFiredBeat !== beatKey) {
      this.landFiredBeat = beatKey;
      this.heroRig.triggerImpactSquash(0, 1, pose.heroLandingSquash);
    }

    if (b.action === 'travel') {
      this.cameraPanX += stepDt * 75;
    } else if (b.action === 'sneak') {
      this.cameraPanX += stepDt * 24;
    } else if (b.action === 'chase') {
      this.cameraPanX += stepDt * 170;
      if (this.frameIndex % 7 === 0) {
        this.juice.emitBurst('smoke_cloud', this.heroPos.x - 36, floorY - 8, 2, '#E2E8F0', 40, 120, 12);
      }
    } else if (b.action === 'teamwork' && this.frameIndex % 10 === 0) {
      this.juice.emitBurst('spark', (this.heroPos.x + this.memePos.x) * 0.5, this.heroPos.y - 40, 6, '#00E5FF', 80, 220, 7);
    } else if (b.action === 'climax_clash' && this.frameIndex % 5 === 0) {
      const midX = (this.heroPos.x + this.villainPos.x) * 0.5;
      const midY = (this.heroPos.y + this.villainPos.y) * 0.5;
      this.juice.emitBurst('spark', midX, midY, 8, '#FEE364', 180, 460, 8);
      this.juice.addShake(0.14);
    }

    this.emitMidBeatFoley(slice, beatKey, stageAction);

    // Cinematography: cameraShot + cameraTargetX/Y + Dutch tilt + zoom (0.85..1.85)
    let targetX = pose.cameraTargetX;
    let targetY = pose.cameraTargetY ?? 0;
    let targetZoom = Math.max(b.cameraZoom, pose.cameraTargetZoom > 1 ? pose.cameraTargetZoom : 0);
    let tiltDeg = pose.cameraTargetTiltDeg ?? 0;

    switch (b.cameraShot) {
      case 'wide_establishing':
        targetX = pose.cameraTargetX * 0.45;
        targetY = pose.cameraTargetY ?? 0;
        targetZoom = b.cameraZoom !== 1 ? b.cameraZoom : 0.94;
        break;
      case 'two_shot': {
        const midX = (this.heroPos.x + this.villainPos.x) * 0.5;
        targetX = (midX - this.arenaW * 0.5) * 0.5;
        targetY = (Math.min(this.heroPos.y, this.villainPos.y) - this.arenaH * 0.55) * 0.3;
        targetZoom = Math.max(b.cameraZoom, 1.12);
        break;
      }
      case 'close_up_hero':
        targetX = (this.heroPos.x - this.arenaW * 0.5) * 0.78;
        targetY = (this.heroPos.y - this.arenaH * 0.52) * 0.58;
        targetZoom = Math.max(b.cameraZoom, 1.52);
        break;
      case 'close_up_villain':
        targetX = (this.villainPos.x - this.arenaW * 0.5) * 0.78;
        targetY = (this.villainPos.y - this.arenaH * 0.52) * 0.58;
        targetZoom = Math.max(b.cameraZoom, 1.52);
        break;
      case 'vertical_shaft': {
        const dir = slice.act.shaftDirection === 'up' ? -1 : 1;
        const shaftPan = dir * lerp(-this.arenaH * 0.14, this.arenaH * 0.09, slice.beatLocalT);
        targetX = (this.heroPos.x - this.arenaW * 0.5) * 0.35;
        targetY = pose.cameraTargetY !== undefined ? (pose.cameraTargetY + shaftPan) * 0.65 : shaftPan;
        targetZoom = Math.max(b.cameraZoom, 1.14);
        break;
      }
      case 'dutch_tilt':
        tiltDeg = b.cameraTiltDeg ?? (slice.actIdx % 2 === 0 ? 8.5 : -8.5);
        targetZoom = Math.max(b.cameraZoom, 1.18);
        break;
    }

    if (b.cameraTargetX !== undefined) {
      targetX = this.resolveTargetPx(b.cameraTargetX, this.arenaW);
    }
    if (b.cameraTargetY !== undefined) {
      targetY = this.resolveTargetPx(b.cameraTargetY, this.arenaH);
    }
    if (b.cameraTiltDeg !== undefined) {
      tiltDeg = b.cameraTiltDeg;
    }

    this.camera.targetX = clamp(targetX, -this.arenaW * 0.24, this.arenaW * 0.24);
    this.camera.targetY = clamp(targetY, -this.arenaH * 0.22, this.arenaH * 0.18);
    this.camera.targetZoom = clamp(targetZoom, 0.85, 1.85);
    this.camera.targetRotation = (clamp(tiltDeg, -14, 14) * Math.PI) / 180;
  }

  private resolveTetheredSpecs(
    w: number,
    h: number,
    radius: number,
    activeHudStyle: HudStyle,
    slice: T9Slice,
    timeSec: number,
    shake: { ox: number; oy: number; rot: number },
    heroVocal: number,
    villainVocal: number,
    heroMat: CharacterMaterialEffect,
    villainMat: CharacterMaterialEffect,
    polaroidScreenRects: readonly RectBox[] = [],
  ): {
    specs: ResolvedTetherEntry[];
    useLegacyClassicCam: boolean;
  } {
    if (slice.phase !== 'act') {
      return { specs: [], useLegacyClassicCam: false };
    }
    const camActions: readonly T9Action[] = ['sneak', 'trap_dodge', 'disguise', 'argument', 'climax_clash'];
    const requestedTether = slice.beat.tetheredCam;
    const useTether =
      requestedTether === 'hero' ||
      requestedTether === 'villain' ||
      requestedTether === 'both' ||
      (activeHudStyle !== 'classic' &&
        requestedTether !== 'none' &&
        (camActions.includes(slice.beat.action) || this.camera.getEffectiveZoom() < 0.96));

    if (!useTether) {
      const useLegacyClassicCam =
        activeHudStyle === 'classic' &&
        requestedTether !== 'none' &&
        camActions.includes(slice.beat.action);
      return { specs: [], useLegacyClassicCam };
    }

    const mode =
      requestedTether ??
      ((slice.beat.action === 'argument' || slice.beat.action === 'climax_clash') &&
      (slice.actIdx + slice.beatIdx) % 2 === 1
        ? 'hero'
        : 'villain');
    const isVert = this.config.format === '9:16';
    const bRadius = isVert ? 46 : 56;
    const bubbleY = isVert ? (activeHudStyle !== 'classic' ? h * 0.315 : h * 0.265) : h * 0.22;
    const popScale = evaluateEasing('easeOutBack', clamp(slice.beatLocalT * 4.5, 0, 1));
    const z = this.camera.getEffectiveZoom();
    const specs: ResolvedTetherEntry[] = [];

    if (mode === 'hero' || mode === 'both') {
      const heroScr = this.camera.worldToScreen(this.heroPos, w, h, shake);
      let bubbleCenter = {
        x: isVert ? w * 0.2 : w * 0.135,
        y: bubbleY,
      };
      const label = this.config.characters.hero.name;
      let bubbleRect = computeTetherBubbleRect(bubbleCenter, bRadius, popScale, label);
      if (polaroidScreenRects.some((pr) => rectsOverlapPadded(bubbleRect, pr, 18))) {
        const candidates = [
          { x: isVert ? w * 0.18 : w * 0.12, y: h * 0.68 },
          { x: isVert ? w * 0.72 : w * 0.865, y: bubbleY },
        ];
        for (const cand of candidates) {
          const candRect = computeTetherBubbleRect(cand, bRadius, popScale, label);
          if (!polaroidScreenRects.some((pr) => rectsOverlapPadded(candRect, pr, 18))) {
            bubbleCenter = cand;
            bubbleRect = candRect;
            break;
          }
        }
      }
      specs.push({
        actor: 'hero',
        spec: {
          rig: this.heroRig,
          targetScreenPos: heroScr,
          targetScreenRadius: radius * z,
          bubbleCenter,
          radius: bRadius,
          expression: slice.beat.heroExpression,
          ringColor: '#22C55E',
          bgTop: '#064E3B',
          bgBot: '#022C22',
          label,
          timeSec,
          popScale,
          lookAt: { x: 90, y: 10 },
          vocalEnvelope: heroVocal,
          materialEffect: heroMat,
          squashOverride: this.heroSquashOverride,
        },
        rect: bubbleRect,
      });
    }

    if (mode === 'villain' || mode === 'both') {
      const vilScr = this.camera.worldToScreen(this.villainPos, w, h, shake);
      const bubbleCenter = {
        x: isVert
          ? activeHudStyle === 'depth_ruler'
            ? w * 0.66
            : w * 0.72
          : activeHudStyle === 'depth_ruler'
            ? w * 0.775
            : w * 0.865,
        y: bubbleY,
      };
      const label = this.config.characters.villain.name;
      specs.push({
        actor: 'villain',
        spec: {
          rig: this.villainRig,
          targetScreenPos: vilScr,
          targetScreenRadius: radius * 1.12 * z,
          bubbleCenter,
          radius: bRadius,
          expression: slice.beat.villainExpression,
          ringColor: '#FF2A7A',
          bgTop: '#4C0519',
          bgBot: '#1A0410',
          label,
          timeSec,
          popScale,
          lookAt: { x: -90, y: 10 },
          vocalEnvelope: villainVocal,
          materialEffect: villainMat,
          squashOverride: this.villainSquashOverride,
        },
        rect: computeTetherBubbleRect(bubbleCenter, bRadius, popScale, label),
      });
    }

    return { specs, useLegacyClassicCam: false };
  }

  public render(ctx: Canvas2DLike, width: number, height: number, options?: RenderOptions): void {
    const timeSec = this.frameIndex / this.config.fps;
    const progress = clamp(this.frameIndex / Math.max(1, this.totalFrames), 0, 1);
    const slice = this.getTimelineSlice(timeSec);
    const activeHudStyle: HudStyle =
      slice.phase === 'act' ? (slice.act.hudStyle ?? this.params.hudStyle) : this.params.hudStyle;
    const isSilentActing =
      slice.phase === 'act'
        ? (slice.act.silentActing ?? (this.params.silentActing || activeHudStyle !== 'classic'))
        : true;

    ctx.save();
    ctx.fillStyle = '#060A14';
    ctx.fillRect(0, 0, width, height);
    ctx.scale(width / this.arenaW, height / this.arenaH);
    const w = this.arenaW;
    const h = this.arenaH;

    const floorRatio = this.getFloorYRatio();
    const bleedPx = computeCameraBleedPx(this.camera, w, h);
    const actSeed = hashSeed(this.seed, slice.actIdx);
    const radius = this.config.format === '9:16' ? 54 : 62;
    const shake = this.juice.getShakeOffset();

    const heroVocal = this.getVocalEnvelope(this.heroVoiceWindow, timeSec);
    const villainVocal = this.getVocalEnvelope(this.villainVoiceWindow, timeSec);
    const heroMat: CharacterMaterialEffect = slice.phase === 'act' ? (slice.beat.heroMaterial ?? 'none') : 'none';
    const lastAct = this.params.acts[this.params.acts.length - 1];
    const lastBeatMat = lastAct?.beats[lastAct.beats.length - 1]?.villainMaterial;
    const villainMat: CharacterMaterialEffect =
      slice.phase === 'act'
        ? (slice.beat.villainMaterial ?? 'none')
        : slice.phase === 'ending' && lastBeatMat === 'potted_cactus'
          ? 'potted_cactus'
          : 'none';

    // Prevent Cold Open hookBanner (~0..3.3s) from overlapping top-center levelDots / chapterSplash
    const hookStillVisible =
      activeHudStyle !== 'classic' &&
      slice.phase !== 'opening' &&
      Boolean(this.config.hookText?.trim()) &&
      timeSec < this.tokens.pacing.hookDurationSec + 0.3;

    // Resolve chapterSplash + tetheredCam screen rects up front so world overlays never collide
    let chapterSplashForHud:
      | { title: string; subtitle?: string; elapsedSec: number; durationSec?: number; accentColor?: string }
      | undefined;
    let chapterSplashRect: RectBox | undefined;

    if (slice.phase === 'act' && activeHudStyle !== 'classic') {
      const trimmedTitle = slice.act.title.trim();
      const hasActPrefix = /^(?:act|hồi)\s*\d+\s*[:—-]/i.test(trimmedTitle);
      const actHeading = hasActPrefix
        ? trimmedTitle.toUpperCase()
        : `ACT ${slice.act.actNumber}: ${trimmedTitle.toUpperCase()}`;
      const elapsedSec = slice.actLocalT * slice.actDurSec;
      chapterSplashForHud = {
        title: actHeading,
        subtitle: slice.act.locationLabel,
        elapsedSec,
        durationSec: 2.5,
      };
      if (!hookStillVisible && elapsedSec >= 0 && elapsedSec < 2.5) {
        chapterSplashRect = computeChapterSplashRect(
          this.config.format,
          w,
          h,
          Boolean(slice.act.locationLabel?.trim()),
        );
      }
    }

    const extraUiRects: RectBox[] = [];
    if (hookStillVisible) {
      const zones = getSafeZonesForFormat(this.config.format, this.tokens);
      extraUiRects.push(rectToPixels(zones.hookBanner, w, h));
    } else if (activeHudStyle === 'level_dots' && slice.phase === 'act') {
      const total = clamp(Math.round(this.params.acts.length), 1, 20);
      const cur = clamp(Math.round(slice.act.levelNumber ?? slice.act.actNumber), 1, total);
      const label = `LEVEL ${cur}/${total}`;
      const dotGap = this.config.format === '9:16' ? 18 : 22;
      const pillW = Math.min(w * 0.78, label.length * 12 + 24 + total * dotGap + 28);
      extraUiRects.push({
        x: (w - pillW) * 0.5,
        y: this.config.format === '9:16' ? h * 0.155 : h * 0.042,
        w: pillW,
        h: 38,
      });
    }

    const floorYPreview = h * floorRatio;
    const prePolaroidRects: RectBox[] = [];
    if (slice.phase === 'act' && slice.beat.polaroidCard) {
      const cardPop = evaluateEasing('easeOutBack', clamp(slice.beatLocalT * 3.8, 0, 1));
      const ppx = w * 0.5;
      const ppy = Math.max(h * 0.3, floorYPreview - 260);
      const cardW = (this.config.format === '9:16' ? w * 0.28 : w * 0.145) * cardPop;
      if (cardW > 12) {
        const cardScr = this.camera.worldToScreen({ x: ppx, y: ppy }, w, h, shake);
        const z = this.camera.getEffectiveZoom();
        prePolaroidRects.push({
          x: cardScr.x - cardW * 0.5 * z,
          y: cardScr.y - cardW * 0.59 * z,
          w: cardW * z,
          h: cardW * 1.18 * z,
        });
      }
    }

    const { specs: tetheredSpecs, useLegacyClassicCam } = this.resolveTetheredSpecs(
      w,
      h,
      radius,
      activeHudStyle,
      slice,
      timeSec,
      shake,
      heroVocal,
      villainVocal,
      heroMat,
      villainMat,
      prePolaroidRects,
    );
    const tetherRects = tetheredSpecs.map((entry) => entry.rect);

    ctx.save();
    this.camera.applyTransform(ctx, w, h, shake);

    const floorY = drawSceneryBackground(ctx, w, h, slice.act.scenery, {
      timeSec,
      cameraX: this.cameraPanX + this.camera.x,
      cameraY: this.camera.y,
      bleedPx,
      variant: slice.act.variant,
      floorYRatio: floorRatio,
      roomLabel: slice.act.locationLabel,
      weather: slice.act.weather,
      seed: actSeed,
      levelStencil: slice.phase === 'act' ? slice.act.levelStencil : undefined,
      shaftDirection: slice.phase === 'act' ? slice.act.shaftDirection : undefined,
    });

    // Action-specific visual setpieces
    if (slice.phase === 'act') {
      this.renderActionEffects(ctx, w, h, floorY, slice, timeSec);
    } else if (slice.phase === 'ending') {
      drawRadialSunburst(ctx, w * 0.5, h * 0.45, Math.max(w, h) * 0.7, hexToRgba('#0F172A', 0.35), hexToRgba('#F59E0B', 0.16), timeSec * 0.3, 16);
    }

    // Resolve held props & stage props from beat.heldProps + beat.props[] + legacy beat.prop
    let heroHeldProp: HeldPropSpec | undefined = slice.beat.heldProps?.hero;
    let villainHeldProp: HeldPropSpec | undefined = slice.beat.heldProps?.villain;
    const stageProps: Array<{ propId: PropId; pos: Vec2; scale?: number; role?: string }> = [];

    if (slice.phase === 'act' && slice.beat.props && slice.beat.props.length > 0) {
      for (const entry of slice.beat.props) {
        if (entry.role === 'held_hero') {
          if (!heroHeldProp) heroHeldProp = { propId: entry.propId, handSide: 'right', state: this.propState };
        } else if (entry.role === 'head_hero') {
          if (!heroHeldProp) heroHeldProp = { propId: entry.propId, handSide: 'head', state: this.propState };
        } else if (entry.role === 'held_villain') {
          if (!villainHeldProp) villainHeldProp = { propId: entry.propId, handSide: 'left', state: this.propState };
        } else if (entry.role === 'head_villain') {
          if (!villainHeldProp) villainHeldProp = { propId: entry.propId, handSide: 'head', state: this.propState };
        } else {
          stageProps.push(entry);
        }
      }
    }

    // Render all stage entries in beat.props[], plus legacy beat.prop if not already present
    const polaroidScreenRects: RectBox[] = [];
    if (slice.phase === 'act') {
      let polaroidFromProps = false;
      for (const sp of stageProps) {
        if (sp.role === 'polaroid_card') {
          polaroidFromProps = true;
          const cardPop = evaluateEasing('easeOutBack', clamp(slice.beatLocalT * 4, 0, 1));
          const cardX = sp.pos.x * w;
          const cardY = Math.min(floorY - 120, sp.pos.y * h);
          const cardW = (w * 0.14) * cardPop;
          drawPolaroidCard(ctx, cardX, cardY, cardW, {
            scenery: slice.act.scenery,
            timeSec,
          });
          if (cardW > 12) {
            const cardScr = this.camera.worldToScreen({ x: cardX, y: cardY }, w, h, shake);
            const z = this.camera.getEffectiveZoom();
            polaroidScreenRects.push({
              x: cardScr.x - cardW * 0.5 * z,
              y: cardScr.y - cardW * 0.59 * z,
              w: cardW * z,
              h: cardW * 1.18 * z,
            });
          }
          continue;
        }
        if (this.heroHiddenInCrate && sp.propId === (slice.beat.prop ?? 'wooden_crate')) {
          continue;
        }
        const px = clamp(sp.pos.x, 0.08, 0.92) * w;
        const propSize = 112 * (sp.scale ?? 1) * this.propScale;
        const halfProp = propSize * 0.48;
        const isElevated = sp.pos.y <= 0.6;
        const py = isElevated ? Math.min(floorY - halfProp, sp.pos.y * h) : floorY - halfProp;
        const altitude = Math.max(0, floorY - (py + halfProp));
        drawContactShadow(ctx, px, floorY, Math.max(36, propSize * 0.42), altitude);
        drawProp(ctx, sp.propId, {
          x: px,
          y: py,
          size: propSize,
          timeSec,
          state: this.propState,
        });
      }

      const legacyProp = slice.beat.prop;
      const alreadyRenderedLegacy =
        !legacyProp ||
        stageProps.some((p) => p.propId === legacyProp) ||
        heroHeldProp?.propId === legacyProp ||
        villainHeldProp?.propId === legacyProp;
      if (legacyProp && !alreadyRenderedLegacy && !this.heroHiddenInCrate) {
        const propX = (this.heroPos.x + this.villainPos.x) * 0.5;
        const propY = floorY - 56;
        drawContactShadow(ctx, propX, floorY, 44 * this.propScale, 0);
        drawProp(ctx, legacyProp, {
          x: propX,
          y: propY,
          size: 112 * this.propScale,
          timeSec,
          state: this.propState,
        });
      }

      if (!polaroidFromProps && slice.beat.polaroidCard) {
        const cardPop = evaluateEasing('easeOutBack', clamp(slice.beatLocalT * 3.8, 0, 1));
        const px = w * 0.5;
        const py = Math.max(h * 0.3, floorY - 260);
        const cardW = (this.config.format === '9:16' ? w * 0.28 : w * 0.145) * cardPop;
        drawPolaroidCard(ctx, px, py, cardW, {
          title: slice.beat.polaroidCard.title,
          scenery: slice.beat.polaroidCard.scenery ?? slice.act.scenery,
          heroExpr: slice.beat.polaroidCard.heroExpr,
          villainExpr: slice.beat.polaroidCard.villainExpr,
          timeSec,
        });
        if (cardW > 12) {
          const cardScr = this.camera.worldToScreen({ x: px, y: py }, w, h, shake);
          const z = this.camera.getEffectiveZoom();
          polaroidScreenRects.push({
            x: cardScr.x - cardW * 0.5 * z,
            y: cardScr.y - cardW * 0.59 * z,
            w: cardW * z,
            h: cardW * 1.18 * z,
          });
        }
      }
    }

    // Animated Meme (Brik) & Hybrid (Nova) sidekicks (no static overrideExpression locks!)
    if (this.memeRig && (slice.beat.memePos || slice.beat.action === 'teamwork' || slice.beat.action === 'celebrate' || slice.phase === 'ending')) {
      const mr = radius * 0.9;
      drawContactShadow(ctx, this.memePos.x, floorY, mr, Math.max(0, floorY - (this.memePos.y + mr)));
      this.memeRig.render(ctx, { x: this.memePos.x, y: this.memePos.y, radius: mr });
    }
    if (this.hybridRig && (slice.beat.action === 'teamwork' || slice.beat.action === 'climax_clash')) {
      const hr = radius * 0.8;
      drawContactShadow(ctx, this.hybridPos.x, floorY, hr, Math.max(0, floorY - (this.hybridPos.y + hr)));
      this.hybridRig.render(ctx, { x: this.hybridPos.x, y: this.hybridPos.y, radius: hr });
    }

    // Contact shadows + Hero & Villain with lip-sync vocalEnvelope, squashOverride, materialEffect & heldProp
    const heroAlt = Math.max(0, floorY - (this.heroPos.y + radius));
    const vilAlt = Math.max(0, floorY - (this.villainPos.y + radius * 1.12));
    drawContactShadow(ctx, this.heroPos.x, floorY, radius, heroAlt);
    drawContactShadow(ctx, this.villainPos.x, floorY, radius * 1.12, vilAlt);

    this.heroRig.renderTrail(ctx);
    this.villainRig.renderTrail(ctx);

    if (slice.phase === 'act' && this.heroHiddenInCrate) {
      drawProp(ctx, slice.beat.prop ?? 'wooden_crate', {
        x: this.heroPos.x,
        y: this.heroPos.y - 4,
        size: radius * 2.4,
        timeSec,
        label: 'SHHH...',
      });
    } else {
      this.heroRig.render(ctx, {
        x: this.heroPos.x,
        y: this.heroPos.y,
        radius,
        rotation: this.heroRot,
        squashOverride: this.heroSquashOverride,
        materialEffect: heroMat,
        heldProp: slice.phase === 'act' ? heroHeldProp : undefined,
        vocalEnvelope: heroVocal,
      });
    }
    this.villainRig.render(ctx, {
      x: this.villainPos.x,
      y: this.villainPos.y,
      radius: radius * 1.12,
      rotation: this.villainRot,
      squashOverride: this.villainSquashOverride,
      materialEffect: villainMat,
      heldProp: slice.phase === 'act' ? villainHeldProp : undefined,
      vocalEnvelope: villainVocal,
    });

    // Expressive wordless emote bubbles, silent thought-icon chains & comic punchline popups (collision-free!)
    if (slice.phase === 'act') {
      const tc = slice.beat.thoughtChain;
      const burstText = slice.beat.comicPopup?.text ?? slice.beat.comicCallout;
      const burstActive = Boolean(burstText && slice.beatLocalT >= 0.1 && slice.beatLocalT <= 0.9);
      const burstTarget = slice.beat.comicPopup?.target ?? 'villain';

      const overlayLayout = resolveT9OverlayPositions({
        camera: this.camera,
        format: this.config.format,
        width: w,
        height: h,
        shake,
        tokens: this.tokens,
        heroPos: this.heroPos,
        villainPos: this.villainPos,
        radius,
        thoughtChain: tc,
        burstText: burstActive ? burstText : undefined,
        burstTarget,
        heroEmote: slice.beat.heroEmote,
        villainEmote: slice.beat.villainEmote,
        tetherRects,
        chapterSplashRect,
        extraUiRects: [...extraUiRects, ...polaroidScreenRects],
      });

      if (slice.beat.heroEmote && overlayLayout.heroEmoteWorld) {
        drawEmoteBubble(
          ctx,
          slice.beat.heroEmote,
          overlayLayout.heroEmoteWorld.x,
          overlayLayout.heroEmoteWorld.y,
          64,
          timeSec,
        );
      }
      if (slice.beat.villainEmote && overlayLayout.villainEmoteWorld) {
        drawEmoteBubble(
          ctx,
          slice.beat.villainEmote,
          overlayLayout.villainEmoteWorld.x,
          overlayLayout.villainEmoteWorld.y,
          64,
          timeSec,
        );
      }
      if (tc && tc.icons.length > 0 && overlayLayout.thoughtChainWorld) {
        drawThoughtChain(
          ctx,
          tc.icons,
          overlayLayout.thoughtChainWorld.x,
          overlayLayout.thoughtChainWorld.y,
          { size: 48, timeSec, arrow: tc.arrow ?? true, side: tc.actor === 'hero' ? 'left' : 'right' },
        );
      }

      if (burstActive && burstText && overlayLayout.comicPopupWorld) {
        const popU = clamp((slice.beatLocalT - 0.1) * 5.5, 0, 1);
        const fadeU = clamp((0.9 - slice.beatLocalT) * 5.5, 0, 1);
        drawComicBurstPopup(ctx, burstText, overlayLayout.comicPopupWorld.x, overlayLayout.comicPopupWorld.y, {
          color: slice.beat.comicPopup?.color ?? '#FEE364',
          scale: evaluateEasing('easeOutBack', popU) * Math.min(1, fadeU),
          alpha: fadeU,
        });
      }
    }

    this.juice.renderParticles(ctx);
    this.juice.renderPopups(ctx);

    drawSceneryForeground(ctx, w, h, slice.act.scenery, {
      timeSec,
      cameraX: this.cameraPanX + this.camera.x,
      cameraY: this.camera.y,
      bleedPx,
      variant: slice.act.variant,
      floorYRatio: floorRatio,
      weather: slice.act.weather,
      seed: actSeed,
    });
    ctx.restore();

    // Weather overlay
    drawWeatherOverlay(ctx, w, h, slice.phase === 'ending' ? 'confetti' : slice.act.weather, timeSec, hashSeed(this.seed, slice.actIdx));

    // Smooth snappy scene transition into each act (0.55s fixed duration)
    const elapsedActSec = slice.actLocalT * slice.actDurSec;
    if (slice.phase === 'act' && elapsedActSec < 0.55 && slice.act.transitionIn !== 'none') {
      const tp = 1 - clamp(elapsedActSec / 0.55, 0, 1);
      drawSceneTransition(ctx, w, h, slice.act.transitionIn, tp, w * 0.5, h * 0.5);
    }

    // Optional cinematic letterbox bars (thin enough to stay outside safe zone HUD!)
    if (this.params.showCinematicBars) {
      const barH = this.config.format === '9:16' ? h * 0.03 : h * 0.042;
      ctx.fillStyle = '#05070D';
      ctx.fillRect(0, 0, w, barH);
      ctx.fillRect(0, h - barH, w, barH);
    }

    // Phase-specific overlays & Tethered Circular Face-Magnifiers
    if (slice.phase === 'opening') {
      this.renderMovieTitleCard(ctx, w, h, slice.actLocalT);
    } else if (slice.phase === 'ending') {
      this.renderEndingCard(ctx, w, h, slice.actLocalT);
    } else {
      if (activeHudStyle === 'classic') {
        const titleCardFrac = slice.actDurSec >= 4 ? Math.min(0.16, 2.2 / slice.actDurSec) : 0.14;
        if (slice.actLocalT < titleCardFrac) {
          const alpha = slice.actLocalT > titleCardFrac * 0.72
            ? clamp((titleCardFrac - slice.actLocalT) / (titleCardFrac * 0.28), 0, 1)
            : 1;
          this.renderActTitleSplash(ctx, w, h, slice.act, alpha);
        }
      }

      // Tethered Circular Face-Magnifiers (resolved up front)
      if (tetheredSpecs.length > 0) {
        for (const entry of tetheredSpecs) {
          renderTetheredZoomBubble(ctx, entry.spec);
        }
      } else if (useLegacyClassicCam) {
        // Legacy floating VEX CAM / PIP CAM preserved strictly for classic mode
        this.renderPipReactionCam(ctx, w, h, slice, timeSec);
      }

      // Narration subtitle bar (suppressed completely when silentActing is enabled)
      if (!isSilentActing) {
        const hasNarration = slice.act.narrationSubtitle.trim().length > 0;
        const showNarration =
          hasNarration &&
          (slice.beat.caption.trim().length === 0 || (slice.beatIdx === 0 && slice.beatLocalT < 0.65));
        const subText = showNarration
          ? slice.act.narrationSubtitle
          : slice.beat.caption || slice.act.narrationSubtitle;
        if (subText.trim().length > 0) {
          this.renderSubtitleBar(ctx, w, h, subText);
        }
      }
    }

    // Compute depthRuler telemetry when activeHudStyle === 'depth_ruler'
    let depthRuler:
      | { currentMeters: number; maxMeters: number; livesText?: string }
      | undefined;
    if (activeHudStyle === 'depth_ruler' && slice.phase === 'act') {
      let maxMeters = 1;
      for (const a of this.params.acts) {
        if (a.depthMeters !== undefined) maxMeters = Math.max(maxMeters, a.depthMeters);
        if (a.depthStartMeters !== undefined) maxMeters = Math.max(maxMeters, a.depthStartMeters);
        if (a.depthEndMeters !== undefined) maxMeters = Math.max(maxMeters, a.depthEndMeters);
      }
      if (maxMeters <= 1) maxMeters = 6371;
      const currentMeters =
        slice.act.depthStartMeters !== undefined && slice.act.depthEndMeters !== undefined
          ? lerp(slice.act.depthStartMeters, slice.act.depthEndMeters, slice.actLocalT)
          : (slice.act.depthMeters ?? slice.act.actNumber * (maxMeters / Math.max(1, this.params.acts.length)));
      depthRuler = { currentMeters, maxMeters };
    }

    renderHud(
      ctx,
      {
        format: this.config.format,
        width: w,
        height: h,
        hudStyle: activeHudStyle,
        hookText: slice.phase === 'opening' ? undefined : this.config.hookText,
        levelBadgeText:
          slice.phase === 'opening'
            ? 'ORIGINAL MOVIE'
            : slice.phase === 'ending'
              ? 'FINALE'
              : `ACT ${slice.act.actNumber}/${this.params.acts.length}: ${slice.act.locationLabel}`,
        levelDots:
          activeHudStyle === 'level_dots' && slice.phase === 'act' && !hookStillVisible
            ? {
                current: slice.act.levelNumber ?? slice.act.actNumber,
                total: this.params.acts.length,
                label: 'LEVEL',
              }
            : undefined,
        depthRuler,
        chapterSplash: hookStillVisible ? undefined : chapterSplashForHud,
        progress: {
          value: progress,
          heroColor: this.config.characters.hero.palette.bodyMid,
        },
        ctaText: undefined,
        showSafeZones: options?.showSafeZones,
        timeSec,
      },
      this.tokens,
    );

    ctx.restore();
  }

  private renderActionEffects(
    ctx: Canvas2DLike,
    w: number,
    _h: number,
    floorY: number,
    slice: T9Slice,
    timeSec: number,
  ): void {
    const action = slice.beat.action;
    if (action === 'chase') {
      // Dynamic anime speed lines
      ctx.save();
      ctx.strokeStyle = hexToRgba('#FFFFFF', 0.24);
      ctx.lineWidth = 4;
      for (let i = 0; i < 8; i += 1) {
        const ly = floorY - 380 + i * 48;
        const lx = ((timeSec * 900 + i * 240) % (w + 300)) - 150;
        ctx.beginPath();
        ctx.moveTo(w - lx, ly);
        ctx.lineTo(w - lx - 140, ly);
        ctx.stroke();
      }
      ctx.restore();
    } else if (action === 'trap_dodge' && slice.beat.stageAction !== 'transform_env') {
      // Hazard floor spikes underneath jump arc (only when jumping over obstacle, not standing transform_env!)
      const sx = this.heroPos.x - 110;
      if (isIndustrialScenery(slice.act.scenery)) {
        drawHazardStripe(ctx, sx, floorY - 12, 220, 12, 16);
      } else {
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(sx, floorY - 12, 220, 12);
        ctx.strokeStyle = '#0B0C10';
        ctx.lineWidth = 3;
        ctx.strokeRect(sx, floorY - 12, 220, 12);
      }
      ctx.fillStyle = '#CBD5E1';
      ctx.strokeStyle = '#0B0C10';
      ctx.lineWidth = 4;
      for (let i = 0; i < 5; i += 1) {
        const tx = sx + i * 44;
        ctx.beginPath();
        ctx.moveTo(tx, floorY - 10);
        ctx.lineTo(tx + 22, floorY - 54);
        ctx.lineTo(tx + 44, floorY - 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else if (action === 'climax_clash') {
      // Twin opposing anime energy beams colliding mid-air!
      const midX = (this.heroPos.x + this.villainPos.x) * 0.5 + Math.sin(timeSec * 12) * 28;
      const midY = (this.heroPos.y + this.villainPos.y) * 0.5;
      const pulse = 20 + Math.sin(timeSec * 30) * 6;
      ctx.save();
      // Hero cyan beam
      ctx.shadowColor = '#00E5FF';
      ctx.shadowBlur = 24;
      ctx.strokeStyle = '#00E5FF';
      ctx.lineWidth = pulse;
      ctx.beginPath();
      ctx.moveTo(this.heroPos.x + 40, this.heroPos.y);
      ctx.lineTo(midX, midY);
      ctx.stroke();
      // Villain magenta beam
      ctx.shadowColor = '#FF006E';
      ctx.strokeStyle = '#FF006E';
      ctx.beginPath();
      ctx.moveTo(this.villainPos.x - 40, this.villainPos.y);
      ctx.lineTo(midX, midY);
      ctx.stroke();
      // Central energy clash orb
      ctx.shadowColor = '#FEE364';
      ctx.fillStyle = '#FFF9C4';
      ctx.beginPath();
      ctx.arc(midX, midY, 34 + Math.sin(timeSec * 36) * 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (action === 'teamwork') {
      // Golden synergy ring linking Hero & Meme
      ctx.save();
      ctx.strokeStyle = hexToRgba('#FEE364', 0.72);
      ctx.lineWidth = 5;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.moveTo(this.memePos.x, this.memePos.y);
      ctx.lineTo(this.heroPos.x, this.heroPos.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Signature Story Setpiece: Ch 13 Giant Emerald Star-Beanstalk Ascent
    if (slice.act.actNumber === 13 && slice.beatIdx >= 1) {
      const sproutProp = slice.beat.props?.find((p) => p.propId === 'sprout_pot');
      const baseX = (sproutProp?.pos.x ?? 0.52) * w;
      const growU =
        slice.beatIdx === 1
          ? evaluateEasing('easeOutBack', clamp(slice.beatLocalT * 1.15, 0.18, 1))
          : 1;
      const stalkH = (slice.beatIdx >= 2 ? floorY + 260 : floorY * 0.78) * growU;
      const topY = floorY - stalkH;

      ctx.save();
      // Radiant golden upward shaft aura
      const aura = ctx.createLinearGradient(baseX - 90, floorY, baseX + 90, topY);
      aura.addColorStop(0, 'rgba(74, 222, 128, 0.24)');
      aura.addColorStop(0.5, 'rgba(254, 240, 138, 0.28)');
      aura.addColorStop(1, 'rgba(74, 222, 128, 0.08)');
      ctx.fillStyle = aura;
      ctx.fillRect(baseX - 95, topY, 190, stalkH);

      // Thick braided emerald beanstalk trunk
      const segs = 16;
      const drawStalkPath = (offsetX: number, amp: number, phase: number): void => {
        ctx.beginPath();
        for (let i = 0; i <= segs; i += 1) {
          const u = i / segs;
          const sy = lerp(floorY - 24, topY, u);
          const sx = baseX + offsetX + Math.sin(u * Math.PI * 5 + phase + timeSec * 1.4) * amp;
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
      };

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      drawStalkPath(0, 18, 0);
      ctx.strokeStyle = '#0B0C10';
      ctx.lineWidth = 44;
      ctx.stroke();

      drawStalkPath(0, 18, 0);
      ctx.strokeStyle = '#16A34A';
      ctx.lineWidth = 34;
      ctx.stroke();

      drawStalkPath(-4, 18, 0);
      ctx.strokeStyle = '#4ADE80';
      ctx.lineWidth = 14;
      ctx.stroke();

      // Golden spiral energy vine wrapping the beanstalk
      drawStalkPath(0, 26, Math.PI * 0.8);
      ctx.strokeStyle = '#FEE364';
      ctx.lineWidth = 6;
      ctx.stroke();

      // Alternating giant beanstalk leaves & stepping platforms
      const leafCount = Math.max(2, Math.floor(stalkH / 92));
      for (let i = 1; i <= leafCount; i += 1) {
        const u = i / (leafCount + 0.5);
        const ly = lerp(floorY - 40, topY + 24, u);
        const side = i % 2 === 0 ? 1 : -1;
        const lx = baseX + Math.sin(u * Math.PI * 5 + timeSec * 1.4) * 18;
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(side * (0.28 + Math.sin(timeSec * 2.5 + i) * 0.05));
        ctx.fillStyle = i % 3 === 0 ? '#A3F73B' : '#22C55E';
        ctx.strokeStyle = '#0B0C10';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(side * 46, 0, 52, 22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(side * 82, 0);
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // Signature Story Setpiece: Ch 14 Giant Golden Star-Flower Bloom in Sunlit Garden
    if (slice.act.actNumber === 14) {
      const sproutProp = slice.beat.props?.find((p) => p.propId === 'sprout_pot');
      const fx = sproutProp ? sproutProp.pos.x * w : w * 0.52;
      const basePotY = floorY - 52;
      const bloomU = slice.beatIdx === 0 ? evaluateEasing('easeOutBack', clamp(slice.beatLocalT * 1.6, 0.35, 1)) : 1;
      const flowerScale = (slice.beatIdx === 0 ? 1.15 : 0.95) * bloomU;
      const sway = Math.sin(timeSec * 2.4) * 0.06;

      ctx.save();
      ctx.translate(fx, basePotY);
      ctx.rotate(sway);

      // Tall lush emerald flower stalk rising from sprout_pot
      ctx.strokeStyle = '#0B0C10';
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 8);
      ctx.quadraticCurveTo(18 * flowerScale, -95 * flowerScale, 0, -195 * flowerScale);
      ctx.stroke();
      ctx.strokeStyle = '#22C55E';
      ctx.lineWidth = 11;
      ctx.stroke();

      // Side leaves
      for (const side of [-1, 1] as const) {
        ctx.save();
        ctx.translate(side * 6, -90 * flowerScale);
        ctx.rotate(side * 0.45);
        ctx.fillStyle = '#4ADE80';
        ctx.strokeStyle = '#0B0C10';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(side * 34 * flowerScale, 0, 38 * flowerScale, 16 * flowerScale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Blooming Giant Pink-and-Gold Star Flower Crown
      ctx.translate(0, -205 * flowerScale);
      const glowR = 135 * flowerScale;
      const fGlow = ctx.createRadialGradient(0, 0, 12, 0, 0, glowR);
      fGlow.addColorStop(0, 'rgba(254, 240, 138, 0.72)');
      fGlow.addColorStop(0.55, 'rgba(244, 114, 182, 0.34)');
      fGlow.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = fGlow;
      ctx.beginPath();
      ctx.arc(0, 0, glowR, 0, Math.PI * 2);
      ctx.fill();

      const petals = 8;
      for (let i = 0; i < petals; i += 1) {
        const a = (i / petals) * Math.PI * 2 + timeSec * 0.25;
        ctx.save();
        ctx.rotate(a);
        ctx.fillStyle = i % 2 === 0 ? '#FF6B9D' : '#FF8FA3';
        ctx.strokeStyle = '#0B0C10';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.ellipse(46 * flowerScale, 0, 40 * flowerScale, 22 * flowerScale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Radiant 5-point Star-Flower Core
      ctx.fillStyle = '#FEE364';
      ctx.strokeStyle = '#0B0C10';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      for (let i = 0; i < 10; i += 1) {
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const r = (i % 2 === 0 ? 44 : 21) * flowerScale;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private renderMovieTitleCard(ctx: Canvas2DLike, w: number, h: number, localT: number): void {
    const scale = evaluateEasing('easeOutBack', clamp(localT * 2.5, 0, 1));
    ctx.save();
    ctx.fillStyle = hexToRgba('#060914', 0.62);
    ctx.fillRect(0, 0, w, h);

    const cardW = w * (this.config.format === '9:16' ? 0.76 : 0.72);
    const cardH = h * (this.config.format === '9:16' ? 0.2 : 0.3);
    ctx.translate(w * 0.5, h * 0.44);
    ctx.scale(scale, scale);

    drawRoundedRect(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 28);
    ctx.fillStyle = hexToRgba('#0F172A', 0.92);
    ctx.fill();
    ctx.strokeStyle = '#FEE364';
    ctx.lineWidth = 6;
    ctx.stroke();

    const title = this.params.movieTitle.toUpperCase();
    const titleSize = fitTextSize(ctx, title, cardW - 60, DISPLAY_FONT_FAMILY, 56, 22, 800);
    drawOutlinedText(ctx, title, 0, -cardH * 0.14, {
      font: buildCanvasFont('display', titleSize, 800),
      fillStyle: '#FEE364',
      strokeStyle: '#0B0C10',
      lineWidth: 8,
      maxWidth: cardW - 44,
    });

    const logFont = buildCanvasFont('hud', this.config.format === '9:16' ? 22 : 24, 700);
    const lines = wrapText(ctx, this.params.logline, cardW - 80, logFont).slice(0, 2);
    for (let i = 0; i < lines.length; i += 1) {
      drawOutlinedText(ctx, lines[i]!, 0, cardH * 0.16 + i * 32, {
        font: logFont,
        fillStyle: '#E2E8F0',
        strokeStyle: '#0B0C10',
        lineWidth: 4,
        maxWidth: cardW - 60,
      });
    }
    ctx.restore();
  }

  private renderActTitleSplash(
    ctx: Canvas2DLike,
    w: number,
    h: number,
    act: NormalizedAct,
    alpha: number,
  ): void {
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    const bw = w * (this.config.format === '9:16' ? 0.72 : 0.56);
    const bh = 114;
    const bx = (w - bw) * 0.5;
    const by = h * (this.config.format === '9:16' ? 0.30 : 0.20);

    drawRoundedRect(ctx, bx, by, bw, bh, 22);
    ctx.fillStyle = hexToRgba('#0B1120', 0.88);
    ctx.fill();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 4.5;
    ctx.stroke();

    const trimmedTitle = act.title.trim();
    const hasActPrefix = /^(?:act|hồi)\s*\d+\s*[:—-]/i.test(trimmedTitle);
    const actHeading = hasActPrefix
      ? trimmedTitle.toUpperCase()
      : `ACT ${act.actNumber}: ${trimmedTitle.toUpperCase()}`;
    const hSize = fitTextSize(ctx, actHeading, bw - 48, DISPLAY_FONT_FAMILY, 38, 18, 800);
    drawOutlinedText(ctx, actHeading, w * 0.5, by + 42, {
      font: buildCanvasFont('display', hSize, 800),
      fillStyle: '#FEE364',
      strokeStyle: '#0B0C10',
      lineWidth: 6,
      maxWidth: bw - 36,
    });
    drawOutlinedText(ctx, act.locationLabel.toUpperCase(), w * 0.5, by + 84, {
      font: buildCanvasFont('hud', 20, 800),
      fillStyle: '#38BDF8',
      strokeStyle: '#0B0C10',
      lineWidth: 4,
      maxWidth: bw - 40,
    });
    ctx.restore();
  }

  private renderPipReactionCam(
    ctx: Canvas2DLike,
    w: number,
    h: number,
    slice: T9Slice,
    timeSec: number,
  ): void {
    const isVert = this.config.format === '9:16';
    const camR = isVert ? 58 : 70;
    // Top-right safe area (16:9 inside 90% actionSafe; 9:16 left of 192px Shorts right rail)
    const cx = isVert ? w * 0.71 : w * 0.875;
    const cy = isVert ? h * 0.295 : h * 0.235;
    const popScale = evaluateEasing('easeOutBack', clamp(slice.beatLocalT * 4.5, 0, 1));

    // Show Villain CAM on sneak/disguise/trap_dodge, alternate Hero/Villain CAM on argument/climax_clash
    const showHeroCam =
      (slice.beat.action === 'argument' || slice.beat.action === 'climax_clash') &&
      (slice.actIdx + slice.beatIdx) % 2 === 1;
    const camRig = showHeroCam ? this.heroRig : this.villainRig;
    const camExpr = showHeroCam ? slice.beat.heroExpression : slice.beat.villainExpression;
    const camName = (
      showHeroCam ? this.config.characters.hero.name : this.config.characters.villain.name
    ).toUpperCase();
    const camLabel = `${camName} CAM`;
    const ringColor = showHeroCam ? '#22C55E' : '#FF2A7A';
    const bgTop = showHeroCam ? '#064E3B' : '#4C0519';
    const bgBot = showHeroCam ? '#022C22' : '#1A0410';

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(popScale, popScale);

    // Subtle drop glow behind circular lens
    ctx.save();
    ctx.shadowColor = ringColor;
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#0B0C10';
    ctx.beginPath();
    ctx.arc(0, 0, camR + 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Clipped circular live close-up lens
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, camR, 0, Math.PI * 2);
    ctx.clip();

    const grad = ctx.createRadialGradient(-camR * 0.2, -camR * 0.2, camR * 0.1, 0, 0, camR * 1.1);
    grad.addColorStop(0, bgTop);
    grad.addColorStop(1, bgBot);
    ctx.fillStyle = grad;
    ctx.fillRect(-camR, -camR, camR * 2, camR * 2);

    // Live close-up character expression inside lens
    const bobY = Math.sin(timeSec * 8) * 3;
    camRig.render(ctx, {
      x: 0,
      y: camR * 0.12 + bobY,
      radius: camR * 0.78,
      overrideExpression: camExpr,
      lookAt: { x: showHeroCam ? 90 : -90, y: 10 },
    });

    // Subtle security monitor scanlines
    ctx.fillStyle = hexToRgba('#FFFFFF', 0.06);
    for (let sy = -camR; sy < camR; sy += 6) {
      ctx.fillRect(-camR, sy, camR * 2, 2);
    }
    ctx.restore();

    // Crisp double-ring border (outer dark outline + vibrant colored inner lens ring)
    ctx.strokeStyle = '#0B0C10';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(0, 0, camR + 2, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(0, 0, camR, 0, Math.PI * 2);
    ctx.stroke();

    // Blinking red ● REC badge on upper-left arc
    const recBlink = Math.floor(timeSec * 3) % 2 === 0;
    const recW = 58;
    const recH = 22;
    drawRoundedRect(ctx, -camR - 6, -camR - 2, recW, recH, 8);
    ctx.fillStyle = hexToRgba('#0B0C10', 0.9);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.stroke();

    if (recBlink) {
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(-camR + 6, -camR + 9, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    drawOutlinedText(ctx, 'REC', -camR + 28, -camR + 9.5, {
      font: buildCanvasFont('hud', 12, 800),
      fillStyle: '#FFFFFF',
      strokeStyle: '#0B0C10',
      lineWidth: 2.5,
    });

    // Bottom pill label ("VEX CAM" / "PIP CAM")
    const pillW = Math.max(122, camR * 1.9);
    const pillH = 30;
    drawRoundedRect(ctx, -pillW * 0.5, camR - 10, pillW, pillH, 10);
    ctx.fillStyle = showHeroCam ? '#16A34A' : '#DC2626';
    ctx.fill();
    ctx.strokeStyle = '#0B0C10';
    ctx.lineWidth = 4;
    ctx.stroke();
    drawOutlinedText(ctx, camLabel, 0, camR + 5.5, {
      font: buildCanvasFont('display', 19, 800),
      fillStyle: '#FFFFFF',
      strokeStyle: '#0B0C10',
      lineWidth: 4,
      maxWidth: pillW - 14,
    });

    ctx.restore();
  }

  private renderSubtitleBar(ctx: Canvas2DLike, w: number, h: number, text: string): void {
    const isVert = this.config.format === '9:16';
    const boxW = isVert ? w * 0.74 : w * 0.68;
    const fontSize = isVert ? 24 : 26;
    const font = buildCanvasFont('hud', fontSize, 800);
    const lines = wrapText(ctx, text, boxW - 44, font).slice(0, 2);
    if (lines.length === 0) return;

    const lineH = fontSize + 10;
    const boxH = lines.length * lineH + 24;
    const bx = isVert ? w * 0.065 : (w - boxW) * 0.5;
    // Safely above progressBar in both 16:9 (progressBar at 904/1080) and 9:16 (progressBar at 1096/1920)
    const by = isVert ? h * 0.55 - boxH : h * 0.81 - boxH;

    ctx.save();
    drawRoundedRect(ctx, bx, by, boxW, boxH, 18);
    ctx.fillStyle = hexToRgba('#090D1A', 0.84);
    ctx.fill();
    ctx.strokeStyle = hexToRgba('#FFFFFF', 0.28);
    ctx.lineWidth = 3;
    ctx.stroke();

    for (let i = 0; i < lines.length; i += 1) {
      drawOutlinedText(ctx, lines[i]!, bx + boxW * 0.5, by + 16 + lineH * (i + 0.45), {
        font,
        fillStyle: '#FFFFFF',
        strokeStyle: '#0B0C10',
        lineWidth: 5,
        maxWidth: boxW - 32,
      });
    }
    ctx.restore();
  }

  private renderEndingCard(ctx: Canvas2DLike, w: number, h: number, localT: number): void {
    const scale = evaluateEasing('easeOutBack', clamp(localT * 2.4, 0, 1));
    ctx.save();
    const cardW = w * (this.config.format === '9:16' ? 0.76 : 0.66);
    const cardH = 148;
    ctx.translate(w * 0.5, h * (this.config.format === '9:16' ? 0.34 : 0.3));
    ctx.scale(scale, scale);

    drawRoundedRect(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 24);
    ctx.fillStyle = hexToRgba('#0F172A', 0.9);
    ctx.fill();
    ctx.strokeStyle = '#FEE364';
    ctx.lineWidth = 5;
    ctx.stroke();

    const endText = this.params.endingCardText.toUpperCase();
    const size = fitTextSize(ctx, endText, cardW - 56, DISPLAY_FONT_FAMILY, 42, 18, 800);
    drawOutlinedText(ctx, endText, 0, 0, {
      font: buildCanvasFont('display', size, 800),
      fillStyle: '#FEE364',
      strokeStyle: '#0B0C10',
      lineWidth: 7,
      maxWidth: cardW - 40,
    });
    ctx.restore();
  }

  public drainAudioEvents(): AudioEvent[] {
    return this.audio.drain();
  }

  public getCurrentFrame(): number {
    return this.frameIndex;
  }

  public getTotalFrames(): number {
    return this.totalFrames;
  }

  public getMetadata(): EpisodeMetadata {
    const firstAct = this.params.acts[0]!;
    const firstTitle = firstAct.title.trim();
    const firstHasPrefix = /^(?:act|hồi)\s*\d+\s*[:—-]/i.test(firstTitle);
    const chapters: ChapterMarker[] = [
      {
        timeSec: 0,
        frameIndex: 0,
        title: firstHasPrefix ? firstTitle : `Act ${firstAct.actNumber}: ${firstTitle}`,
      },
    ];
    for (let i = 1; i < this.params.acts.length; i += 1) {
      const a = this.params.acts[i]!;
      const t = this.actStarts[i]!;
      const trimmedActTitle = a.title.trim();
      const hasActPrefix = /^(?:act|hồi)\s*\d+\s*[:—-]/i.test(trimmedActTitle);
      chapters.push({
        timeSec: t,
        frameIndex: Math.round(t * this.config.fps),
        title: hasActPrefix ? trimmedActTitle : `Act ${a.actNumber}: ${trimmedActTitle}`,
      });
    }
    const endStart = Math.max(0, this.config.durationSec - this.endingDur);
    chapters.push({
      timeSec: endStart,
      frameIndex: Math.round(endStart * this.config.fps),
      title: `Ending: ${this.params.endingCardText}`,
    });
    return buildEpisodeMetadata(this.config, chapters);
  }
}
