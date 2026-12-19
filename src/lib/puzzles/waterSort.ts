import { SeededRng, RNG_VERSION } from '../core/rng';
import type { WaterSortRules } from '../core/types';

export const TUBE_CAPACITY = 4;

export const SORT_COLORS = [
  '#ef4444', // red
  '#3b82f6', // blue
  '#22c55e', // green
  '#facc15', // yellow
  '#a855f7', // purple
  '#f97316', // orange
  '#06b6d4', // cyan
  '#ec4899', // pink
  '#84cc16', // lime
  '#e2e8f0'  // silver
];

export interface WaterSortMove {
  type: 'pour';
  from: number;
  to: number;
}

export interface WaterSortState {
  tubes: number[][]; // bottom-to-top color indices (0..colors-1)
  colors: number;
  won: boolean;
}

export function isTubeComplete(tube: number[]): boolean {
  if (tube.length !== TUBE_CAPACITY) return false;
  const first = tube[0];
  return tube.every((c) => c === first);
}

export function isWaterSortWon(tubes: number[][]): boolean {
  return tubes.every((t) => t.length === 0 || isTubeComplete(t));
}

export function canPour(tubes: number[][], from: number, to: number): boolean {
  if (from === to || from < 0 || to < 0 || from >= tubes.length || to >= tubes.length) return false;
  const src = tubes[from];
  const dst = tubes[to];
  if (src.length === 0 || dst.length >= TUBE_CAPACITY) return false;
  if (isTubeComplete(src)) return false;
  const topColor = src[src.length - 1];
  if (dst.length === 0) {
    // Avoid pointless pour of an already uniform tube into an empty tube
    if (src.every((c) => c === topColor)) return false;
    return true;
  }
  return dst[dst.length - 1] === topColor;
}

export function createInitialWaterSortState(
  seed: number,
  rules: WaterSortRules,
  rngVersion = RNG_VERSION
): WaterSortState {
  const rng = new SeededRng(seed, rngVersion);
  const colors = rules.colors;
  // Build pool of 4 units per color and shuffle cleanly (with 2 empty helper tubes, 99.9%+ of deals are solvable;
  // ensure no tube starts already solved!)
  const tubes: number[][] = [];
  for (let attempt = 0; attempt < 15; attempt++) {
    const pool: number[] = [];
    for (let c = 0; c < colors; c++) {
      for (let k = 0; k < TUBE_CAPACITY; k++) pool.push(c);
    }
    rng.shuffle(pool);
    const candidate: number[][] = [];
    let anySolved = false;
    for (let i = 0; i < colors; i++) {
      const t = pool.slice(i * TUBE_CAPACITY, (i + 1) * TUBE_CAPACITY);
      if (isTubeComplete(t)) anySolved = true;
      candidate.push(t);
    }
    if (!anySolved || attempt === 14) {
      tubes.push(...candidate, [], []);
      break;
    }
  }

  return {
    tubes,
    colors,
    won: isWaterSortWon(tubes)
  };
}

export function applyWaterSortMove(state: WaterSortState, move: WaterSortMove): boolean {
  if (move.type !== 'pour') return false;
  if (!canPour(state.tubes, move.from, move.to)) return false;

  const src = state.tubes[move.from];
  const dst = state.tubes[move.to];
  const color = src[src.length - 1];

  while (src.length > 0 && src[src.length - 1] === color && dst.length < TUBE_CAPACITY) {
    dst.push(src.pop()!);
  }

  state.won = isWaterSortWon(state.tubes);
  return true;
}

export function replayWaterSort(
  seed: number,
  rules: WaterSortRules,
  moves: WaterSortMove[],
  moveIndex: number,
  rngVersion = RNG_VERSION
): WaterSortState {
  const state = createInitialWaterSortState(seed, rules, rngVersion);
  const limit = Math.max(0, Math.min(moveIndex, moves.length));
  for (let i = 0; i < limit; i++) {
    applyWaterSortMove(state, moves[i]);
  }
  return state;
}

export function getWaterSortHint(state: WaterSortState): WaterSortMove | null {
  // Prefer pouring onto matching non-empty tube first, then empty tube
  for (let from = 0; from < state.tubes.length; from++) {
    for (let to = 0; to < state.tubes.length; to++) {
      if (state.tubes[to].length > 0 && canPour(state.tubes, from, to)) {
        return { type: 'pour', from, to };
      }
    }
  }
  for (let from = 0; from < state.tubes.length; from++) {
    for (let to = 0; to < state.tubes.length; to++) {
      if (state.tubes[to].length === 0 && canPour(state.tubes, from, to)) {
        return { type: 'pour', from, to };
      }
    }
  }
  return null;
}
