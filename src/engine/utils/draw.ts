import type {
  Canvas2DLike,
  CanvasGradientLike,
  CanvasTextAlignLike,
  CanvasTextBaselineLike,
} from '../types';

export type CornerRadii = number | readonly [number, number, number, number];

export interface OutlinedTextOptions {
  font?: string;
  fillStyle?: string | CanvasGradientLike;
  strokeStyle?: string;
  lineWidth?: number;
  align?: CanvasTextAlignLike;
  baseline?: CanvasTextBaselineLike;
  maxWidth?: number;
  shadowColor?: string;
  shadowBlur?: number;
  shadowOffsetX?: number;
  shadowOffsetY?: number;
  extrudeOffsetY?: number;
  extrudeColor?: string;
}

export function clamp(val: number, min: number, max: number): number {
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  if (Number.isNaN(val)) {
    return lo;
  }
  return Math.min(hi, Math.max(lo, val));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function formatAlpha(alpha: number): string {
  return String(Number(clamp(alpha, 0, 1).toFixed(4)));
}

export function hexToRgba(hex: string, alpha: number): string {
  const clampedAlpha = Number.isNaN(alpha) ? 1 : clamp(alpha, 0, 1);
  const cleaned = hex.trim().replace(/^#/, '');

  if (!/^[0-9A-Fa-f]+$/.test(cleaned)) {
    return `rgba(0, 0, 0, ${formatAlpha(clampedAlpha)})`;
  }

  let r = 0;
  let g = 0;
  let b = 0;
  let hexAlpha = 1;

  if (cleaned.length === 3 || cleaned.length === 4) {
    r = parseInt(cleaned[0]! + cleaned[0]!, 16);
    g = parseInt(cleaned[1]! + cleaned[1]!, 16);
    b = parseInt(cleaned[2]! + cleaned[2]!, 16);
    if (cleaned.length === 4) {
      hexAlpha = parseInt(cleaned[3]! + cleaned[3]!, 16) / 255;
    }
  } else if (cleaned.length === 6 || cleaned.length === 8) {
    r = parseInt(cleaned.slice(0, 2), 16);
    g = parseInt(cleaned.slice(2, 4), 16);
    b = parseInt(cleaned.slice(4, 6), 16);
    if (cleaned.length === 8) {
      hexAlpha = parseInt(cleaned.slice(6, 8), 16) / 255;
    }
  } else {
    return `rgba(0, 0, 0, ${formatAlpha(clampedAlpha)})`;
  }

  return `rgba(${r}, ${g}, ${b}, ${formatAlpha(hexAlpha * clampedAlpha)})`;
}

function sanitizeRadius(value: number): number {
  if (!Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return value;
}

export function drawRoundedRect(
  ctx: Canvas2DLike,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: CornerRadii,
): void {
  const nx = w < 0 ? x + w : x;
  const ny = h < 0 ? y + h : y;
  const nw = Math.abs(w);
  const nh = Math.abs(h);

  if (nw === 0 || nh === 0) {
    ctx.beginPath();
    ctx.rect(nx, ny, nw, nh);
    return;
  }

  let tl: number;
  let tr: number;
  let br: number;
  let bl: number;

  if (typeof radius === 'number') {
    const r = sanitizeRadius(radius);
    tl = r;
    tr = r;
    br = r;
    bl = r;
  } else {
    tl = sanitizeRadius(radius[0]);
    tr = sanitizeRadius(radius[1]);
    br = sanitizeRadius(radius[2]);
    bl = sanitizeRadius(radius[3]);
  }

  let scale = 1;
  if (tl + tr > 0) {
    scale = Math.min(scale, nw / (tl + tr));
  }
  if (bl + br > 0) {
    scale = Math.min(scale, nw / (bl + br));
  }
  if (tl + bl > 0) {
    scale = Math.min(scale, nh / (tl + bl));
  }
  if (tr + br > 0) {
    scale = Math.min(scale, nh / (tr + br));
  }

  tl *= scale;
  tr *= scale;
  br *= scale;
  bl *= scale;

  ctx.beginPath();
  ctx.moveTo(nx + tl, ny);
  ctx.lineTo(nx + nw - tr, ny);
  if (tr > 0) {
    ctx.arcTo(nx + nw, ny, nx + nw, ny + tr, tr);
  }
  ctx.lineTo(nx + nw, ny + nh - br);
  if (br > 0) {
    ctx.arcTo(nx + nw, ny + nh, nx + nw - br, ny + nh, br);
  }
  ctx.lineTo(nx + bl, ny + nh);
  if (bl > 0) {
    ctx.arcTo(nx, ny + nh, nx, ny + nh - bl, bl);
  }
  ctx.lineTo(nx, ny + tl);
  if (tl > 0) {
    ctx.arcTo(nx, ny, nx + tl, ny, tl);
  }
  ctx.closePath();
}

export function drawOutlinedText(
  ctx: Canvas2DLike,
  text: string,
  x: number,
  y: number,
  options: OutlinedTextOptions = {},
): void {
  if (text.length === 0) {
    return;
  }

  const {
    font,
    fillStyle = '#FFFFFF',
    strokeStyle = '#0B0C10',
    lineWidth = 8,
    align = 'center',
    baseline = 'middle',
    maxWidth,
    shadowColor,
    shadowBlur,
    shadowOffsetX,
    shadowOffsetY,
    extrudeOffsetY,
    extrudeColor,
  } = options;

  const hasMaxWidth = maxWidth !== undefined && Number.isFinite(maxWidth) && maxWidth > 0;

  ctx.save();
  if (font) {
    ctx.font = font;
  }
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.miterLimit = 2;

  if (extrudeOffsetY !== undefined && extrudeOffsetY > 0) {
    const backingColor = extrudeColor ?? strokeStyle;
    ctx.fillStyle = backingColor;
    ctx.strokeStyle = backingColor;
    if (lineWidth > 0) {
      ctx.lineWidth = lineWidth;
      if (hasMaxWidth) {
        ctx.strokeText(text, x, y + extrudeOffsetY, maxWidth);
      } else {
        ctx.strokeText(text, x, y + extrudeOffsetY);
      }
    }
    if (hasMaxWidth) {
      ctx.fillText(text, x, y + extrudeOffsetY, maxWidth);
    } else {
      ctx.fillText(text, x, y + extrudeOffsetY);
    }
  }

  if (lineWidth > 0) {
    if (shadowColor !== undefined) {
      ctx.shadowColor = shadowColor;
    }
    if (shadowBlur !== undefined) {
      ctx.shadowBlur = shadowBlur;
    }
    if (shadowOffsetX !== undefined) {
      ctx.shadowOffsetX = shadowOffsetX;
    }
    if (shadowOffsetY !== undefined) {
      ctx.shadowOffsetY = shadowOffsetY;
    }

    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    if (hasMaxWidth) {
      ctx.strokeText(text, x, y, maxWidth);
    } else {
      ctx.strokeText(text, x, y);
    }
  }

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;

  ctx.fillStyle = fillStyle;
  if (hasMaxWidth) {
    ctx.fillText(text, x, y, maxWidth);
  } else {
    ctx.fillText(text, x, y);
  }

  ctx.restore();
}

export function fitTextSize(
  ctx: Canvas2DLike,
  text: string,
  maxWidth: number,
  fontFamily: string,
  maxSize: number,
  minSize: number,
  weight: string | number = 700,
): number {
  const lo = Math.max(1, Math.min(minSize, maxSize));
  const hi = Math.max(1, Math.max(minSize, maxSize));

  if (text.length === 0) {
    return hi;
  }
  if (!Number.isFinite(maxWidth) || maxWidth <= 0) {
    return lo;
  }

  ctx.save();
  try {
    const measureAt = (size: number): number => {
      ctx.font = `${weight} ${size}px ${fontFamily}`;
      return ctx.measureText(text).width;
    };

    if (measureAt(hi) <= maxWidth) {
      return hi;
    }
    if (measureAt(lo) > maxWidth) {
      return lo;
    }

    let low = lo;
    let high = hi;
    let best = lo;

    while (high - low > 0.5) {
      const mid = (low + high) / 2;
      if (measureAt(mid) <= maxWidth) {
        best = mid;
        low = mid;
      } else {
        high = mid;
      }
    }

    if (hi - lo >= 1) {
      const floored = Math.max(lo, Math.floor(best));
      return measureAt(floored) <= maxWidth ? floored : lo;
    }

    return Math.max(lo, Math.floor(best * 2) / 2);
  } finally {
    ctx.restore();
  }
}

export function wrapText(
  ctx: Canvas2DLike,
  text: string,
  maxWidth: number,
  font?: string,
): string[] {
  if (text.trim().length === 0) {
    return [];
  }

  const paragraphs = text.split(/\r?\n/);

  if (!Number.isFinite(maxWidth) || maxWidth <= 0) {
    return paragraphs.map((p) => p.trim()).filter((p) => p.length > 0);
  }

  if (font) {
    ctx.save();
    ctx.font = font;
  }

  try {
    const lines: string[] = [];

    const pushOversizedWord = (word: string): void => {
      let chunk = '';
      for (const ch of word) {
        const candidate = chunk + ch;
        if (chunk.length > 0 && ctx.measureText(candidate).width > maxWidth) {
          lines.push(chunk);
          chunk = ch;
        } else {
          chunk = candidate;
        }
      }
      if (chunk.length > 0) {
        lines.push(chunk);
      }
    };

    for (const paragraph of paragraphs) {
      const trimmed = paragraph.trim();
      if (trimmed.length === 0) {
        continue;
      }

      const words = trimmed.split(/\s+/);
      let currentLine = '';

      for (const word of words) {
        if (currentLine.length === 0) {
          if (ctx.measureText(word).width <= maxWidth) {
            currentLine = word;
          } else {
            pushOversizedWord(word);
          }
        } else {
          const candidate = `${currentLine} ${word}`;
          if (ctx.measureText(candidate).width <= maxWidth) {
            currentLine = candidate;
          } else {
            lines.push(currentLine);
            currentLine = '';
            if (ctx.measureText(word).width <= maxWidth) {
              currentLine = word;
            } else {
              pushOversizedWord(word);
            }
          }
        }
      }

      if (currentLine.length > 0) {
        lines.push(currentLine);
      }
    }

    return lines;
  } finally {
    if (font) {
      ctx.restore();
    }
  }
}
