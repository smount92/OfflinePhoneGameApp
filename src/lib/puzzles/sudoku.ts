import { SeededRng, RNG_VERSION } from '../core/rng';
import type { SudokuDifficulty, SudokuRules } from '../core/types';

export type SudokuMove =
  | { type: 'set'; index: number; value: number }
  | { type: 'note'; index: number; digit: number }
  | { type: 'auto-notes' }
  | { type: 'clear-cell'; index: number };

export interface SudokuPuzzle {
  givens: number[]; // 81 ints, 0 = empty, 1..9 = given
  solution: number[]; // 81 ints, 1..9
  difficulty: SudokuDifficulty;
  techniqueLevel: number; // 1=naked single, 2=hidden single, 3=locked/pair, 4=expert
}

export interface SudokuState {
  puzzle: SudokuPuzzle;
  values: number[]; // 81 ints
  notes: number[]; // 81 bitmasks (bit d = 1 << d for d in 1..9)
  won: boolean;
}

const PEERS: number[][] = [];
const UNITS: number[][] = [];

// Precompute rows, cols, boxes, and peers
(function initGeometry() {
  for (let r = 0; r < 9; r++) {
    const row: number[] = [];
    for (let c = 0; c < 9; c++) row.push(r * 9 + c);
    UNITS.push(row);
  }
  for (let c = 0; c < 9; c++) {
    const col: number[] = [];
    for (let r = 0; r < 9; r++) col.push(r * 9 + c);
    UNITS.push(col);
  }
  for (let br = 0; br < 3; br++) {
    for (let bc = 0; bc < 3; bc++) {
      const box: number[] = [];
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          box.push((br * 3 + r) * 9 + (bc * 3 + c));
        }
      }
      UNITS.push(box);
    }
  }
  for (let i = 0; i < 81; i++) {
    const r = Math.floor(i / 9);
    const c = i % 9;
    const br = Math.floor(r / 3) * 3;
    const bc = Math.floor(c / 3) * 3;
    const set = new Set<number>();
    for (let k = 0; k < 9; k++) {
      set.add(r * 9 + k);
      set.add(k * 9 + c);
    }
    for (let dr = 0; dr < 3; dr++) {
      for (let dc = 0; dc < 3; dc++) {
        set.add((br + dr) * 9 + (bc + dc));
      }
    }
    set.delete(i);
    PEERS.push([...set]);
  }
})();

function boxOf(idx: number): number {
  const r = Math.floor(idx / 9);
  const c = idx % 9;
  return Math.floor(r / 3) * 3 + Math.floor(c / 3);
}

function generateFullSolution(rng: SeededRng): number[] {
  const grid = new Array<number>(81).fill(0);
  const rowMask = new Int32Array(9);
  const colMask = new Int32Array(9);
  const boxMask = new Int32Array(9);

  const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9];

  function solve(pos: number): boolean {
    if (pos === 81) return true;
    const r = Math.floor(pos / 9);
    const c = pos % 9;
    const b = Math.floor(r / 3) * 3 + Math.floor(c / 3);
    const used = rowMask[r] | colMask[c] | boxMask[b];

    // Copy and shuffle candidates
    const order = digits.slice();
    rng.shuffle(order);
    for (let i = 0; i < 9; i++) {
      const d = order[i];
      const bit = 1 << d;
      if (used & bit) continue;
      grid[pos] = d;
      rowMask[r] |= bit;
      colMask[c] |= bit;
      boxMask[b] |= bit;
      if (solve(pos + 1)) return true;
      grid[pos] = 0;
      rowMask[r] ^= bit;
      colMask[c] ^= bit;
      boxMask[b] ^= bit;
    }
    return false;
  }

  solve(0);
  return grid;
}

/**
 * Counts solutions up to `limit` (typically 2 for uniqueness check) using MRV heuristic.
 */
export function countSudokuSolutions(puzzle: number[], limit = 2): number {
  const grid = puzzle.slice();
  const rowMask = new Int32Array(9);
  const colMask = new Int32Array(9);
  const boxMask = new Int32Array(9);

  for (let i = 0; i < 81; i++) {
    const d = grid[i];
    if (d !== 0) {
      const r = Math.floor(i / 9);
      const c = i % 9;
      const b = Math.floor(r / 3) * 3 + Math.floor(c / 3);
      const bit = 1 << d;
      if ((rowMask[r] | colMask[c] | boxMask[b]) & bit) return 0;
      rowMask[r] |= bit;
      colMask[c] |= bit;
      boxMask[b] |= bit;
    }
  }

  let solutions = 0;

  function popcount9(mask: number): number {
    let n = 0;
    let m = mask;
    while (m) {
      m &= m - 1;
      n++;
    }
    return n;
  }

  function backtrack(): void {
    if (solutions >= limit) return;
    let bestIdx = -1;
    let bestMask = 0;
    let bestCount = 10;

    for (let i = 0; i < 81; i++) {
      if (grid[i] !== 0) continue;
      const r = Math.floor(i / 9);
      const c = i % 9;
      const b = Math.floor(r / 3) * 3 + Math.floor(c / 3);
      const avail = 0x3fe & ~(rowMask[r] | colMask[c] | boxMask[b]);
      if (avail === 0) return;
      const cnt = popcount9(avail);
      if (cnt < bestCount) {
        bestCount = cnt;
        bestIdx = i;
        bestMask = avail;
        if (cnt === 1) break;
      }
    }

    if (bestIdx === -1) {
      solutions++;
      return;
    }

    const r = Math.floor(bestIdx / 9);
    const c = bestIdx % 9;
    const b = Math.floor(r / 3) * 3 + Math.floor(c / 3);

    for (let d = 1; d <= 9; d++) {
      const bit = 1 << d;
      if (!(bestMask & bit)) continue;
      grid[bestIdx] = d;
      rowMask[r] |= bit;
      colMask[c] |= bit;
      boxMask[b] |= bit;
      backtrack();
      grid[bestIdx] = 0;
      rowMask[r] ^= bit;
      colMask[c] ^= bit;
      boxMask[b] ^= bit;
      if (solutions >= limit) return;
    }
  }

  backtrack();
  return solutions;
}

/**
 * Human-technique grader:
 * Level 1: Naked Singles
 * Level 2: Hidden Singles
 * Level 3: Locked Candidates (Pointing Pairs / Box-Line) + Naked Pairs
 * Level 4: Requires deeper techniques beyond Level 3
 */
export function gradeSudokuTechnique(puzzle: number[]): { solved: boolean; maxLevel: number } {
  const grid = puzzle.slice();
  const cands = new Int32Array(81);

  for (let i = 0; i < 81; i++) {
    cands[i] = grid[i] === 0 ? 0x3fe : 0;
  }
  for (let i = 0; i < 81; i++) {
    if (grid[i] !== 0) {
      const bit = 1 << grid[i];
      for (const p of PEERS[i]) cands[p] &= ~bit;
    }
  }

  function place(idx: number, d: number): void {
    grid[idx] = d;
    cands[idx] = 0;
    const bit = 1 << d;
    for (const p of PEERS[idx]) cands[p] &= ~bit;
  }

  function singleBitDigit(mask: number): number {
    if (mask === 0 || (mask & (mask - 1)) !== 0) return 0;
    for (let d = 1; d <= 9; d++) {
      if (mask === 1 << d) return d;
    }
    return 0;
  }

  let maxLevel = 1;

  while (true) {
    // 1. Naked Singles
    let progress = false;
    for (let i = 0; i < 81; i++) {
      if (grid[i] === 0) {
        const d = singleBitDigit(cands[i]);
        if (d) {
          place(i, d);
          progress = true;
        }
      }
    }
    if (progress) continue;

    // Check if solved
    let unsolved = 0;
    for (let i = 0; i < 81; i++) {
      if (grid[i] === 0) unsolved++;
    }
    if (unsolved === 0) return { solved: true, maxLevel };

    // 2. Hidden Singles
    for (const unit of UNITS) {
      for (let d = 1; d <= 9; d++) {
        const bit = 1 << d;
        let spot = -1;
        let count = 0;
        for (const idx of unit) {
          if (grid[idx] === d) {
            count = 2;
            break;
          }
          if (cands[idx] & bit) {
            spot = idx;
            count++;
            if (count > 1) break;
          }
        }
        if (count === 1 && spot !== -1) {
          place(spot, d);
          maxLevel = Math.max(maxLevel, 2);
          progress = true;
          break;
        }
      }
      if (progress) break;
    }
    if (progress) continue;

    // 3a. Locked Candidates (Pointing Pairs/Triples in boxes)
    for (let b = 0; b < 9; b++) {
      const boxCells = UNITS[18 + b];
      for (let d = 1; d <= 9; d++) {
        const bit = 1 << d;
        let row = -1;
        let col = -1;
        let sameRow = true;
        let sameCol = true;
        let count = 0;
        for (const idx of boxCells) {
          if (cands[idx] & bit) {
            const r = Math.floor(idx / 9);
            const c = idx % 9;
            if (count === 0) {
              row = r;
              col = c;
            } else {
              if (r !== row) sameRow = false;
              if (c !== col) sameCol = false;
            }
            count++;
          }
        }
        if (count >= 2 && sameRow && row !== -1) {
          for (const idx of UNITS[row]) {
            if (boxOf(idx) !== b && (cands[idx] & bit)) {
              cands[idx] &= ~bit;
              maxLevel = Math.max(maxLevel, 3);
              progress = true;
            }
          }
        }
        if (count >= 2 && sameCol && col !== -1) {
          for (const idx of UNITS[9 + col]) {
            if (boxOf(idx) !== b && (cands[idx] & bit)) {
              cands[idx] &= ~bit;
              maxLevel = Math.max(maxLevel, 3);
              progress = true;
            }
          }
        }
      }
    }
    if (progress) continue;

    // 3b. Naked Pairs
    for (const unit of UNITS) {
      const pairs: number[] = [];
      for (const idx of unit) {
        const m = cands[idx];
        if (m !== 0) {
          // popcount == 2
          const withoutOne = m & (m - 1);
          if (withoutOne !== 0 && (withoutOne & (withoutOne - 1)) === 0) {
            pairs.push(idx);
          }
        }
      }
      for (let i = 0; i < pairs.length; i++) {
        for (let j = i + 1; j < pairs.length; j++) {
          const m = cands[pairs[i]];
          if (m === cands[pairs[j]]) {
            for (const idx of unit) {
              if (idx !== pairs[i] && idx !== pairs[j] && (cands[idx] & m)) {
                cands[idx] &= ~m;
                maxLevel = Math.max(maxLevel, 3);
                progress = true;
              }
            }
          }
        }
      }
    }
    if (progress) continue;

    // Beyond Level 3 -> Expert
    return { solved: false, maxLevel: 4 };
  }
}

const TARGET_LEVEL: Record<SudokuDifficulty, number> = {
  easy: 1,
  medium: 2,
  hard: 3,
  expert: 4
};

const MAX_REMOVALS: Record<SudokuDifficulty, number> = {
  easy: 42,
  medium: 49,
  hard: 55,
  expert: 60
};

// Cache generated puzzles by key so replaying moves or re-opening is instant
const puzzleCache = new Map<string, SudokuPuzzle>();

export function generateSudokuPuzzle(
  seed: number,
  difficulty: SudokuDifficulty,
  rngVersion = RNG_VERSION
): SudokuPuzzle {
  const cacheKey = `${rngVersion}:${seed}:${difficulty}`;
  const cached = puzzleCache.get(cacheKey);
  if (cached) return structuredClone(cached);

  const target = TARGET_LEVEL[difficulty];
  const maxRemove = MAX_REMOVALS[difficulty];

  let bestPuzzle: SudokuPuzzle | null = null;
  let bestDistance = 99;

  const maxAttempts = difficulty === 'easy' ? 4 : difficulty === 'medium' ? 8 : 18;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const rng = new SeededRng(seed, rngVersion).fork(attempt + 1);
    const solution = generateFullSolution(rng);
    const givens = solution.slice();

    const indices = Array.from({ length: 81 }, (_, i) => i);
    rng.shuffle(indices);

    let removed = 0;
    for (const idx of indices) {
      if (removed >= maxRemove) break;
      const backup = givens[idx];
      givens[idx] = 0;

      if (countSudokuSolutions(givens, 2) !== 1) {
        givens[idx] = backup;
        continue;
      }

      if (difficulty === 'easy' || difficulty === 'medium') {
        const g = gradeSudokuTechnique(givens);
        if (!g.solved || g.maxLevel > target) {
          givens[idx] = backup;
          continue;
        }
      }

      removed++;
    }

    const grade = gradeSudokuTechnique(givens);
    const level = grade.solved ? grade.maxLevel : 4;
    const dist = Math.abs(level - target);

    if (dist < bestDistance) {
      bestDistance = dist;
      bestPuzzle = {
        givens: givens.slice(),
        solution,
        difficulty,
        techniqueLevel: level
      };
    }

    if (level === target) break;
  }

  const finalPuzzle = bestPuzzle!;
  puzzleCache.set(cacheKey, structuredClone(finalPuzzle));
  return finalPuzzle;
}

export function computeValidCandidates(values: number[], idx: number): number {
  if (values[idx] !== 0) return 0;
  let mask = 0x3fe;
  for (const p of PEERS[idx]) {
    if (values[p] !== 0) {
      mask &= ~(1 << values[p]);
    }
  }
  return mask;
}

export function createInitialSudokuState(
  seed: number,
  rules: SudokuRules,
  rngVersion = RNG_VERSION
): SudokuState {
  const puzzle = generateSudokuPuzzle(seed, rules.difficulty, rngVersion);
  const values = puzzle.givens.slice();
  const notes = new Array<number>(81).fill(0);
  if (rules.autoCandidates) {
    for (let i = 0; i < 81; i++) {
      if (values[i] === 0) notes[i] = computeValidCandidates(values, i);
    }
  }
  return { puzzle, values, notes, won: false };
}

export function applySudokuMove(state: SudokuState, move: SudokuMove, rules: SudokuRules): boolean {
  if (move.type === 'auto-notes') {
    for (let i = 0; i < 81; i++) {
      state.notes[i] = state.values[i] === 0 ? computeValidCandidates(state.values, i) : 0;
    }
    return true;
  }

  const idx = move.index;
  if (idx < 0 || idx >= 81) return false;
  if (state.puzzle.givens[idx] !== 0) return false;

  if (move.type === 'clear-cell') {
    state.values[idx] = 0;
    state.notes[idx] = rules.autoCandidates ? computeValidCandidates(state.values, idx) : 0;
    state.won = false;
    return true;
  }

  if (move.type === 'note') {
    if (state.values[idx] !== 0) return false;
    state.notes[idx] ^= 1 << move.digit;
    return true;
  }

  if (move.type === 'set') {
    const prev = state.values[idx];
    if (prev === move.value) return false;
    state.values[idx] = move.value;
    if (move.value !== 0) {
      state.notes[idx] = 0;
      const bit = 1 << move.value;
      for (const p of PEERS[idx]) {
        state.notes[p] &= ~bit;
      }
    }
    if (rules.autoCandidates) {
      for (let i = 0; i < 81; i++) {
        if (state.values[i] === 0) {
          state.notes[i] = computeValidCandidates(state.values, i);
        }
      }
    }
    state.won = isSudokuWon(state);
    return true;
  }

  return false;
}

export function isSudokuWon(state: SudokuState): boolean {
  for (let i = 0; i < 81; i++) {
    if (state.values[i] !== state.puzzle.solution[i]) return false;
  }
  return true;
}

export function replaySudoku(
  seed: number,
  rules: SudokuRules,
  moves: SudokuMove[],
  moveIndex: number,
  rngVersion = RNG_VERSION
): SudokuState {
  const state = createInitialSudokuState(seed, rules, rngVersion);
  const limit = Math.max(0, Math.min(moveIndex, moves.length));
  for (let i = 0; i < limit; i++) {
    applySudokuMove(state, moves[i], rules);
  }
  return state;
}

export function getSudokuConflicts(values: number[]): Set<number> {
  const conflicts = new Set<number>();
  for (let i = 0; i < 81; i++) {
    const v = values[i];
    if (v === 0) continue;
    for (const p of PEERS[i]) {
      if (values[p] === v) {
        conflicts.add(i);
        conflicts.add(p);
      }
    }
  }
  return conflicts;
}

export function getSudokuMistakes(state: SudokuState): Set<number> {
  const mistakes = new Set<number>();
  for (let i = 0; i < 81; i++) {
    if (state.values[i] !== 0 && state.values[i] !== state.puzzle.solution[i]) {
      mistakes.add(i);
    }
  }
  return mistakes;
}

export function getSudokuRemainingCounts(values: number[]): number[] {
  const counts = new Array<number>(10).fill(9);
  counts[0] = 0;
  for (let i = 0; i < 81; i++) {
    const v = values[i];
    if (v >= 1 && v <= 9) counts[v] = Math.max(0, counts[v] - 1);
  }
  return counts;
}

/**
 * Non-solver hint: finds an empty cell with the fewest legal candidates (naked single if any)
 * and highlights it without revealing a look-ahead solution.
 */
export function getSudokuHintCell(state: SudokuState): number | null {
  let bestIdx: number | null = null;
  let bestCount = 10;
  for (let i = 0; i < 81; i++) {
    if (state.values[i] !== 0) continue;
    const mask = computeValidCandidates(state.values, i);
    let cnt = 0;
    let m = mask;
    while (m) {
      m &= m - 1;
      cnt++;
    }
    if (cnt > 0 && cnt < bestCount) {
      bestCount = cnt;
      bestIdx = i;
      if (cnt === 1) break;
    }
  }
  return bestIdx;
}
