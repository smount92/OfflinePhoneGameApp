import type { GameId } from './types';

export const RNG_VERSION = 1;

/**
 * Mulberry32 deterministic 32-bit PRNG (versioned as RNG_VERSION = 1).
 * Same seed + version always produces the exact same sequence.
 */
export class SeededRng {
  private state: number;
  readonly seed: number;
  readonly version: number;

  constructor(seed: number, version = RNG_VERSION) {
    this.version = version;
    this.seed = normalizeSeed(seed);
    // Mix version and seed so future versions can diverge cleanly while preserving v1 seeds
    this.state = (this.seed ^ (version * 0x9e3779b9)) >>> 0;
  }

  /** Returns float in [0, 1) */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Returns integer in [0, max) */
  nextInt(max: number): number {
    if (max <= 0) return 0;
    return Math.floor(this.next() * max);
  }

  /** Fisher-Yates in-place shuffle */
  shuffle<T>(items: T[]): T[] {
    for (let i = items.length - 1; i > 0; i--) {
      const j = this.nextInt(i + 1);
      const tmp = items[i];
      items[i] = items[j];
      items[j] = tmp;
    }
    return items;
  }

  /** Clone current RNG state */
  fork(salt: number): SeededRng {
    return new SeededRng((this.seed ^ Math.imul(salt, 0x85ebca6b)) >>> 0, this.version);
  }
}

export function normalizeSeed(seed: number): number {
  const n = Math.abs(Math.floor(Number.isFinite(seed) ? seed : 1)) % 999999999;
  return n === 0 ? 1 : n;
}

export function parseSeedInput(raw: string): number | null {
  const cleaned = raw.trim().replace(/^#/, '');
  if (!cleaned) return null;
  if (/^\d+$/.test(cleaned)) {
    const parsed = Number.parseInt(cleaned, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      return normalizeSeed(parsed);
    }
  }
  // Allow short alphanumeric codes by hashing deterministically
  let h = 2166136261 >>> 0;
  for (let i = 0; i < cleaned.length; i++) {
    h ^= cleaned.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return normalizeSeed(h);
}

export function randomSeed(): number {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return (buf[0] % 899999) + 100000; // crisp 6-digit seed code
  }
  return Math.floor(Math.random() * 899999) + 100000;
}

export function getLocalDateString(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Deterministic daily seed derived purely from local date + gameId.
 * Zero network calls.
 */
export function getDailySeed(gameId: GameId, dateStr = getLocalDateString()): number {
  const key = `v${RNG_VERSION}:${dateStr}:${gameId}`;
  let h = 2166136261 >>> 0;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h % 899999) + 100000;
}
