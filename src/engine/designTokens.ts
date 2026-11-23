import { DISPLAY_FONT_FAMILY, HUD_FONT_FAMILY } from './fonts';
import type { DesignTokens, FormatSafeZones, SafeZoneRect, VideoFormat } from './types';

export const DEFAULT_DESIGN_TOKENS: DesignTokens = {
  version: '1.0.0',
  auditedAt: '2026-11-22',
  palette: {
    outlineDark: '#0B0C10',
    contrastRimLight: '#FFFFFF',
    sweatCyan: '#8AD8F8',
    heartRed: '#FF3B5C',
    heartEmptyGray: '#4A5568',
    alarmRed: '#EC2926',
    hudBadgeNavy: '#131B3A',
    progressStartCyan: '#00E5FF',
    progressEndOrange: '#FF7B00',
    titleGoldTop: '#FEE364',
    titleGoldMid: '#FFCD4E',
    titleGoldBottom: '#FDAA28',
    splitRayDark: '#280507',
    splitRayBright: '#6D1210',
  },
  characterMetrics: {
    outlineWidthRatio: 0.075,
    innerRimWidthRatio: 0.045,
    villainGlowBlurRatio: 0.38,
    eyeSpacingRatio: 0.295,
    eyeYOffsetRatio: -0.05,
    eyeRadiusRatio: 0.145,
    mouthYOffsetRatio: 0.32,
  },
  typography: {
    displayFontFamily: DISPLAY_FONT_FAMILY,
    hudFontFamily: HUD_FONT_FAMILY,
    titleStrokeRatio: 0.18,
  },
  safeZones: {
    '9:16': {
      actionSafe: {
        x: 48 / 1080,
        y: 288 / 1920,
        w: 840 / 1080,
        h: 960 / 1920,
        label: 'Shorts Action Safe (Strict Ad-Safe)',
        severity: 'strict',
      },
      titleSafe: {
        x: 60 / 1080,
        y: 296 / 1920,
        w: 816 / 1080,
        h: 944 / 1920,
        label: 'Shorts Title Safe',
        severity: 'strict',
      },
      organicSafe: {
        x: 48 / 1080,
        y: 288 / 1920,
        w: 840 / 1080,
        h: 1252 / 1920,
        label: 'Shorts Organic Safe',
        severity: 'organic',
      },
      hookBanner: {
        x: 60 / 1080,
        y: 296 / 1920,
        w: 816 / 1080,
        h: 112 / 1920,
        label: 'Hook Banner',
      },
      livesBar: {
        x: 60 / 1080,
        y: 416 / 1920,
        w: 816 / 1080,
        h: 64 / 1920,
        label: '10 Lives Bar',
      },
      levelBadge: {
        x: 60 / 1080,
        y: 488 / 1920,
        w: 360 / 1080,
        h: 64 / 1920,
        label: 'Level Badge',
      },
      counterBox: {
        x: 520 / 1080,
        y: 488 / 1920,
        w: 356 / 1080,
        h: 72 / 1920,
        label: 'Counter Box',
      },
      progressBar: {
        x: 68 / 1080,
        y: 1096 / 1920,
        w: 800 / 1080,
        h: 36 / 1920,
        label: 'Progress Bar',
      },
      ctaBanner: {
        x: 60 / 1080,
        y: 1144 / 1920,
        w: 816 / 1080,
        h: 92 / 1920,
        label: 'CTA Banner',
      },
      blockedRegions: [
        {
          x: 0,
          y: 0,
          w: 1,
          h: 288 / 1920,
          label: 'Shorts Top UI (288px)',
          severity: 'strict',
        },
        {
          x: 0,
          y: 288 / 1920,
          w: 48 / 1080,
          h: 1632 / 1920,
          label: 'Shorts Left Margin (48px)',
          severity: 'strict',
        },
        {
          x: 888 / 1080,
          y: 288 / 1920,
          w: 192 / 1080,
          h: 1632 / 1920,
          label: 'Shorts Right Action Rail (192px)',
          severity: 'strict',
        },
        {
          x: 48 / 1080,
          y: 1248 / 1920,
          w: 840 / 1080,
          h: 292 / 1920,
          label: 'Shorts Ad-Safe Bottom Band (292px)',
          severity: 'strict',
        },
        {
          x: 48 / 1080,
          y: 1540 / 1920,
          w: 840 / 1080,
          h: 380 / 1920,
          label: 'Shorts Organic Bottom UI (380px)',
          severity: 'organic',
        },
      ],
    },
    '16:9': {
      actionSafe: {
        x: 96 / 1920,
        y: 54 / 1080,
        w: 1728 / 1920,
        h: 972 / 1080,
        label: '16:9 Action Safe (90%)',
        severity: 'strict',
      },
      titleSafe: {
        x: 192 / 1920,
        y: 108 / 1080,
        w: 1536 / 1920,
        h: 864 / 1080,
        label: '16:9 Title Safe (80%)',
        severity: 'strict',
      },
      levelBadge: {
        x: 112 / 1920,
        y: 66 / 1080,
        w: 360 / 1920,
        h: 76 / 1080,
        label: 'Level Badge',
      },
      hookBanner: {
        x: 520 / 1920,
        y: 66 / 1080,
        w: 880 / 1920,
        h: 84 / 1080,
        label: 'Hook Banner',
      },
      counterBox: {
        x: 1448 / 1920,
        y: 66 / 1080,
        w: 360 / 1920,
        h: 76 / 1080,
        label: 'Counter Box',
      },
      livesBar: {
        x: 580 / 1920,
        y: 158 / 1080,
        w: 760 / 1920,
        h: 64 / 1080,
        label: '10 Lives Bar',
      },
      ctaBanner: {
        x: 420 / 1920,
        y: 812 / 1080,
        w: 1080 / 1920,
        h: 80 / 1080,
        label: 'CTA Banner',
      },
      progressBar: {
        x: 360 / 1920,
        y: 904 / 1080,
        w: 1200 / 1920,
        h: 36 / 1080,
        label: 'Progress Bar',
      },
      blockedRegions: [
        {
          x: 0,
          y: 0,
          w: 1,
          h: 54 / 1080,
          label: 'Top Overscan (5%)',
          severity: 'strict',
        },
        {
          x: 0,
          y: 54 / 1080,
          w: 96 / 1920,
          h: 926 / 1080,
          label: 'Left Overscan (5%)',
          severity: 'strict',
        },
        {
          x: 1824 / 1920,
          y: 54 / 1080,
          w: 96 / 1920,
          h: 891 / 1080,
          label: 'Right Overscan (5%)',
          severity: 'strict',
        },
        {
          x: 0,
          y: 980 / 1080,
          w: 1,
          h: 100 / 1080,
          label: 'YouTube Bottom Scrubber (100px)',
          severity: 'strict',
        },
        {
          x: 1590 / 1920,
          y: 945 / 1080,
          w: 330 / 1920,
          h: 135 / 1080,
          label: 'Duration Badge Corner',
          severity: 'organic',
        },
      ],
    },
  },
  pacing: {
    shortsBeatSec: 2.0,
    longBeatSec: 4.5,
    hookDurationSec: 3.0,
    cliffhangerDurationSec: 3.0,
    defaultHitStopFrames: 3,
  },
  audio: {
    sampleRate: 48000,
    targetLufs: -14,
    truePeakDb: -1.0,
    targetSfxDensityPerSec: 2.5,
  },
};

export function getSafeZonesForFormat(
  format: VideoFormat,
  tokens: DesignTokens = DEFAULT_DESIGN_TOKENS,
): FormatSafeZones {
  return tokens.safeZones[format];
}

export function rectToPixels(
  rect: SafeZoneRect,
  width: number,
  height: number,
): { x: number; y: number; w: number; h: number } {
  return {
    x: rect.x * width,
    y: rect.y * height,
    w: rect.w * width,
    h: rect.h * height,
  };
}

export function rectsOverlap(a: SafeZoneRect, b: SafeZoneRect, epsilon = 1e-9): boolean {
  return (
    a.x + epsilon < b.x + b.w &&
    a.x + a.w > b.x + epsilon &&
    a.y + epsilon < b.y + b.h &&
    a.y + a.h > b.y + epsilon
  );
}

export function rectContains(outer: SafeZoneRect, inner: SafeZoneRect, epsilon = 1e-9): boolean {
  return (
    inner.x >= outer.x - epsilon &&
    inner.y >= outer.y - epsilon &&
    inner.x + inner.w <= outer.x + outer.w + epsilon &&
    inner.y + inner.h <= outer.y + outer.h + epsilon
  );
}
