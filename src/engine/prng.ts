import type { SeededRandom } from './types';

const FLOAT_SCRATCH = new ArrayBuffer(8);
const FLOAT_VIEW = new DataView(FLOAT_SCRATCH);

export function normalizeSeed(seed: number): number {
  if (Number.isNaN(seed)) {
    return 0x6d2b79f5;
  }
  if (seed === Infinity) {
    return 0x9e3779b9;
  }
  if (seed === -Infinity) {
    return 0x85ebca6b;
  }
  if (Number.isInteger(seed)) {
    return seed >>> 0;
  }

  FLOAT_VIEW.setFloat64(0, seed, true);
  const lo = FLOAT_VIEW.getUint32(0, true);
  const hi = FLOAT_VIEW.getUint32(4, true);
  return (Math.imul(lo ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(hi ^ 0xc2b2ae35, 0x27d4eb2f)) >>> 0;
}

export function hashSeed(baseSeed: number, salt: number | string): number {
  let h = normalizeSeed(baseSeed);

  if (typeof salt === 'number') {
    const s = normalizeSeed(salt);
    h = Math.imul(h ^ s, 0x85ebca6b);
  } else {
    for (let i = 0; i < salt.length; i += 1) {
      h = Math.imul(h ^ salt.charCodeAt(i), 0x01000193);
    }
  }

  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

export function createSeededRandom(seed: number): SeededRandom {
  const normalizedSeed = normalizeSeed(seed);
  let state = normalizedSeed;

  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    get seed(): number {
      return normalizedSeed;
    },

    next,

    range(min: number, max: number): number {
      if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) {
        throw new RangeError(`SeededRandom.range: invalid finite bounds [${min}, ${max}]`);
      }
      const r = next();
      if (min === max) {
        return min;
      }
      const value = min + r * (max - min);
      if (value < min) {
        return min;
      }
      if (value >= max) {
        return Math.max(min, min + (max - min) * (1 - Number.EPSILON));
      }
      return value;
    },

    int(min: number, maxInclusive: number): number {
      if (!Number.isFinite(min) || !Number.isFinite(maxInclusive)) {
        throw new RangeError(`SeededRandom.int: bounds must be finite [${min}, ${maxInclusive}]`);
      }
      const lo = Math.ceil(min);
      const hi = Math.floor(maxInclusive);
      if (lo > hi) {
        throw new RangeError(`SeededRandom.int: no integer in range [${min}, ${maxInclusive}]`);
      }
      const r = next();
      return Math.min(hi, lo + Math.floor(r * (hi - lo + 1)));
    },

    chance(probability: number): boolean {
      const r = next();
      if (!Number.isFinite(probability) || probability <= 0) {
        return false;
      }
      if (probability >= 1) {
        return true;
      }
      return r < probability;
    },

    pick<T>(items: readonly T[]): T {
      if (items.length === 0) {
        throw new RangeError('SeededRandom.pick: cannot pick from an empty array');
      }
      const r = next();
      const idx = Math.min(items.length - 1, Math.floor(r * items.length));
      return items[idx]!;
    },
  };
}
