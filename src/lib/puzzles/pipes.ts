import { SeededRng, RNG_VERSION } from '../core/rng';
import type { PipesRules } from '../core/types';

export const PIPE_COLORS = [
  '#ef4444', // red
  '#3b82f6', // blue
  '#22c55e', // green
  '#facc15', // yellow
  '#a855f7', // purple
  '#f97316', // orange
  '#06b6d4', // cyan
  '#ec4899', // pink
  '#84cc16'  // lime
];

export interface PipePair {
  colorIdx: number;
  start: number; // cell index
  end: number;   // cell index
}

export interface PipesPuzzle {
  size: number;
  pairs: PipePair[];
  endpoints: Int8Array; // -1 or colorIdx
}

export interface PipesMove {
  type: 'set-path';
  colorIdx: number;
  path: number[];
}

export interface PipesState {
  puzzle: PipesPuzzle;
  paths: Record<number, number[]>; // colorIdx -> list of cell indices
  won: boolean;
}

const DIRS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1]
];

/**
 * Generates a guaranteed 100%-fillable Flow Free board by building a deterministic
 * serpentine Hamiltonian path over the N×N grid, applying random path-reversing
 * backbite / corner swaps to create organic twists, and slicing into color flows!
 */
export function generatePipesPuzzle(
  seed: number,
  size: number,
  rngVersion = RNG_VERSION
): PipesPuzzle {
  const rng = new SeededRng(seed, rngVersion);
  const total = size * size;

  // Build initial serpentine Hamiltonian path covering every single cell
  let ham: number[] = [];
  for (let r = 0; r < size; r++) {
    if (r % 2 === 0) {
      for (let c = 0; c < size; c++) ham.push(r * size + c);
    } else {
      for (let c = size - 1; c >= 0; c--) ham.push(r * size + c);
    }
  }

  // Apply Backbite moves to randomize the Hamiltonian path into organic twists
  const backbiteSteps = total * 8;
  for (let step = 0; step < backbiteSteps; step++) {
    // Randomly operate on head or tail
    if (rng.next() < 0.5) ham.reverse();
    const head = ham[0];
    const hr = Math.floor(head / size);
    const hc = head % size;
    const neighbors: number[] = [];
    for (const [dr, dc] of DIRS) {
      const nr = hr + dr;
      const nc = hc + dc;
      if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
        const nIdx = nr * size + nc;
        if (nIdx !== ham[1]) neighbors.push(nIdx);
      }
    }
    if (neighbors.length === 0) continue;
    const chosen = neighbors[rng.nextInt(neighbors.length)];
    const pos = ham.indexOf(chosen);
    if (pos > 1) {
      // Reverse prefix 0..pos-1
      const prefix = ham.slice(0, pos).reverse();
      ham = [...prefix, ...ham.slice(pos)];
    }
  }

  // Slice the Hamiltonian path into K flows (each length >= 3)
  const targetFlows = Math.min(PIPE_COLORS.length, Math.max(4, size + (size >= 7 ? 1 : 0)));
  const pairs: PipePair[] = [];
  const endpoints = new Int8Array(total).fill(-1);

  let cursor = 0;
  let colorIdx = 0;
  while (cursor < total && colorIdx < targetFlows) {
    const remaining = total - cursor;
    const flowsLeft = targetFlows - colorIdx;
    let len: number;
    if (flowsLeft === 1) {
      len = remaining;
    } else {
      const minLen = 3;
      const maxLen = Math.max(minLen, remaining - (flowsLeft - 1) * 3);
      const avg = Math.floor(remaining / flowsLeft);
      const spread = Math.max(1, Math.floor(avg * 0.45));
      len = Math.max(minLen, Math.min(maxLen, avg + rng.nextInt(spread * 2 + 1) - spread));
    }

    const seg = ham.slice(cursor, cursor + len);
    const start = seg[0];
    const end = seg[seg.length - 1];
    pairs.push({ colorIdx, start, end });
    endpoints[start] = colorIdx;
    endpoints[end] = colorIdx;
    cursor += len;
    colorIdx++;
  }

  return { size, pairs, endpoints };
}

export function isFlowConnected(pair: PipePair, path: number[] | undefined): boolean {
  if (!path || path.length < 2) return false;
  const first = path[0];
  const last = path[path.length - 1];
  return (
    (first === pair.start && last === pair.end) ||
    (first === pair.end && last === pair.start)
  );
}

export function isPipesWon(state: PipesState): boolean {
  const { size, pairs } = state.puzzle;
  const occupied = new Set<number>();
  for (const pair of pairs) {
    const path = state.paths[pair.colorIdx];
    if (!isFlowConnected(pair, path)) return false;
    for (const idx of path) occupied.add(idx);
  }
  return occupied.size === size * size;
}

export function createInitialPipesState(
  seed: number,
  rules: PipesRules,
  rngVersion = RNG_VERSION
): PipesState {
  const puzzle = generatePipesPuzzle(seed, rules.size, rngVersion);
  return {
    puzzle,
    paths: {},
    won: false
  };
}

export function applyPipesMove(state: PipesState, move: PipesMove): boolean {
  if (move.type !== 'set-path') return false;
  const { colorIdx, path } = move;

  // Trim any other color paths that intersect with this newly drawn path
  const newCells = new Set(path);
  for (const key of Object.keys(state.paths)) {
    const c = Number(key);
    if (c === colorIdx) continue;
    const other = state.paths[c];
    if (!other) continue;
    const hitIdx = other.findIndex((cell) => newCells.has(cell));
    if (hitIdx !== -1) {
      state.paths[c] = hitIdx > 0 ? other.slice(0, hitIdx) : [];
    }
  }

  state.paths[colorIdx] = path.slice();
  state.won = isPipesWon(state);
  return true;
}

export function replayPipes(
  seed: number,
  rules: PipesRules,
  moves: PipesMove[],
  moveIndex: number,
  rngVersion = RNG_VERSION
): PipesState {
  const state = createInitialPipesState(seed, rules, rngVersion);
  const limit = Math.max(0, Math.min(moveIndex, moves.length));
  for (let i = 0; i < limit; i++) {
    applyPipesMove(state, moves[i]);
  }
  return state;
}
