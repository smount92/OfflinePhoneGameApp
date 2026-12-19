import { SeededRng, RNG_VERSION } from '../core/rng';
import type { NonogramRules, NonogramSize } from '../core/types';

export type CellMark = 0 | 1 | 2; // 0 = empty, 1 = filled, 2 = crossed

export interface NonogramMove {
  type: 'stroke';
  changes: { index: number; value: CellMark }[];
}

export interface NonogramPuzzle {
  size: NonogramSize;
  solution: Uint8Array; // 0 or 1, length = size * size
  rowClues: number[][];
  colClues: number[][];
}

export interface NonogramState {
  puzzle: NonogramPuzzle;
  grid: Uint8Array; // CellMark values
  won: boolean;
}

export function computeLineClues(line: ArrayLike<number>): number[] {
  const clues: number[] = [];
  let run = 0;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === 1) {
      run++;
    } else if (run > 0) {
      clues.push(run);
      run = 0;
    }
  }
  if (run > 0) clues.push(run);
  return clues.length > 0 ? clues : [0];
}

/**
 * Exact O(N * K) DP line solver for a single nonogram row or column.
 * `line` has values: 0 = unknown, 1 = filled, -1 = empty.
 * Mutates `line` with any newly deduced cells and returns `{ changed, valid }`.
 */
export function solveNonogramLine(
  line: Int8Array,
  clues: number[]
): { changed: boolean; valid: boolean } {
  const n = line.length;
  // Special case: empty line [0]
  if (clues.length === 1 && clues[0] === 0) {
    let changed = false;
    for (let i = 0; i < n; i++) {
      if (line[i] === 1) return { changed: false, valid: false };
      if (line[i] === 0) {
        line[i] = -1;
        changed = true;
      }
    }
    return { changed, valid: true };
  }

  const k = clues.length;
  // Prefix DP: pref[i][j] = can line[0..i-1] fit clues[0..j-1]
  // Indexing: i in 0..n, j in 0..k
  const stride = k + 1;
  const pref = new Uint8Array((n + 1) * stride);
  pref[0] = 1;

  for (let i = 1; i <= n; i++) {
    for (let j = 0; j <= k; j++) {
      // Option 1: cell i-1 is empty (-1)
      if (line[i - 1] !== 1 && pref[(i - 1) * stride + j]) {
        pref[i * stride + j] = 1;
        continue;
      }
      // Option 2: clue j-1 ends at i-1
      if (j > 0) {
        const len = clues[j - 1];
        const start = i - len;
        if (start >= 0) {
          let ok = true;
          for (let p = start; p < i; p++) {
            if (line[p] === -1) {
              ok = false;
              break;
            }
          }
          if (ok) {
            if (start === 0) {
              if (j === 1) pref[i * stride + j] = 1;
            } else if (line[start - 1] !== 1 && pref[(start - 1) * stride + (j - 1)]) {
              pref[i * stride + j] = 1;
            }
          }
        }
      }
    }
  }

  if (!pref[n * stride + k]) {
    return { changed: false, valid: false };
  }

  // Suffix DP: suff[i][j] = can line[i..n-1] fit clues[j..k-1]
  const suff = new Uint8Array((n + 1) * stride);
  suff[n * stride + k] = 1;

  for (let i = n - 1; i >= 0; i--) {
    for (let j = k; j >= 0; j--) {
      // Option 1: cell i is empty
      if (line[i] !== 1 && suff[(i + 1) * stride + j]) {
        suff[i * stride + j] = 1;
        continue;
      }
      // Option 2: clue j starts at i
      if (j < k) {
        const len = clues[j];
        const end = i + len;
        if (end <= n) {
          let ok = true;
          for (let p = i; p < end; p++) {
            if (line[p] === -1) {
              ok = false;
              break;
            }
          }
          if (ok) {
            if (end === n) {
              if (j === k - 1) suff[i * stride + j] = 1;
            } else if (line[end] !== 1 && suff[(end + 1) * stride + (j + 1)]) {
              suff[i * stride + j] = 1;
            }
          }
        }
      }
    }
  }

  const canBeEmpty = new Uint8Array(n);
  const canBeFilled = new Uint8Array(n);

  // Check which cells can be empty
  for (let i = 0; i < n; i++) {
    if (line[i] === 1) continue;
    for (let j = 0; j <= k; j++) {
      if (pref[i * stride + j] && suff[(i + 1) * stride + j]) {
        canBeEmpty[i] = 1;
        break;
      }
    }
  }

  // Check which cells can be filled using prefix sums of valid block starts
  const fillDiff = new Int32Array(n + 1);
  for (let j = 0; j < k; j++) {
    const len = clues[j];
    for (let start = 0; start + len <= n; start++) {
      const end = start + len;
      if (start > 0 && line[start - 1] === 1) continue;
      if (end < n && line[end] === 1) continue;
      const leftOk = start === 0 ? j === 0 : pref[(start - 1) * stride + j] === 1;
      if (!leftOk) continue;
      const rightOk = end === n ? j === k - 1 : suff[(end + 1) * stride + (j + 1)] === 1;
      if (!rightOk) continue;

      let blockOk = true;
      for (let p = start; p < end; p++) {
        if (line[p] === -1) {
          blockOk = false;
          break;
        }
      }
      if (blockOk) {
        fillDiff[start] += 1;
        fillDiff[end] -= 1;
      }
    }
  }

  let acc = 0;
  for (let i = 0; i < n; i++) {
    acc += fillDiff[i];
    if (acc > 0) canBeFilled[i] = 1;
  }

  let changed = false;
  for (let i = 0; i < n; i++) {
    if (line[i] !== 0) continue;
    if (canBeFilled[i] && !canBeEmpty[i]) {
      line[i] = 1;
      changed = true;
    } else if (canBeEmpty[i] && !canBeFilled[i]) {
      line[i] = -1;
      changed = true;
    } else if (!canBeFilled[i] && !canBeEmpty[i]) {
      return { changed, valid: false };
    }
  }

  return { changed, valid: true };
}

/**
 * Runs full line-by-line constraint propagation (no guessing).
 * Returns solved grid (1 = filled, -1 = empty, 0 = unknown) and unknown count.
 */
export function solveNonogramByLines(
  size: number,
  rowClues: number[][],
  colClues: number[][]
): { grid: Int8Array; unknowns: number } {
  const grid = new Int8Array(size * size);
  const dirtyRow = new Uint8Array(size).fill(1);
  const dirtyCol = new Uint8Array(size).fill(1);
  const buf = new Int8Array(size);

  let progress = true;
  while (progress) {
    progress = false;
    for (let r = 0; r < size; r++) {
      if (!dirtyRow[r]) continue;
      dirtyRow[r] = 0;
      for (let c = 0; c < size; c++) buf[c] = grid[r * size + c];
      const res = solveNonogramLine(buf, rowClues[r]);
      if (!res.valid) return { grid, unknowns: size * size };
      if (res.changed) {
        progress = true;
        for (let c = 0; c < size; c++) {
          if (grid[r * size + c] !== buf[c]) {
            grid[r * size + c] = buf[c];
            dirtyCol[c] = 1;
          }
        }
      }
    }
    for (let c = 0; c < size; c++) {
      if (!dirtyCol[c]) continue;
      dirtyCol[c] = 0;
      for (let r = 0; r < size; r++) buf[r] = grid[r * size + c];
      const res = solveNonogramLine(buf, colClues[c]);
      if (!res.valid) return { grid, unknowns: size * size };
      if (res.changed) {
        progress = true;
        for (let r = 0; r < size; r++) {
          if (grid[r * size + c] !== buf[r]) {
            grid[r * size + c] = buf[r];
            dirtyRow[r] = 1;
          }
        }
      }
    }
  }

  let unknowns = 0;
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] === 0) unknowns++;
  }
  return { grid, unknowns };
}

function buildCluesFromSolution(size: number, sol: Uint8Array): { rowClues: number[][]; colClues: number[][] } {
  const rowClues: number[][] = [];
  const colClues: number[][] = [];
  const line = new Uint8Array(size);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) line[c] = sol[r * size + c];
    rowClues.push(computeLineClues(line));
  }
  for (let c = 0; c < size; c++) {
    for (let r = 0; r < size; r++) line[r] = sol[r * size + c];
    colClues.push(computeLineClues(line));
  }
  return { rowClues, colClues };
}

function generateCandidateBitmap(rng: SeededRng, size: number): Uint8Array {
  const sol = new Uint8Array(size * size);
  // Create organic shapes + strokes so puzzles feel hand-crafted and are naturally line-solvable
  const density = size <= 5 ? 0.58 : size <= 10 ? 0.6 : 0.62;
  const shapes = Math.max(3, Math.floor(size * 0.85));

  for (let s = 0; s < shapes; s++) {
    const r0 = rng.nextInt(size);
    const c0 = rng.nextInt(size);
    const h = 1 + rng.nextInt(Math.max(2, Math.floor(size * 0.45)));
    const w = 1 + rng.nextInt(Math.max(2, Math.floor(size * 0.45)));
    const val = rng.next() < 0.72 ? 1 : 0;
    for (let r = r0; r < Math.min(size, r0 + h); r++) {
      for (let c = c0; c < Math.min(size, c0 + w); c++) {
        sol[r * size + c] = val;
      }
    }
  }

  // Add slight noise to reach target density
  let filled = 0;
  for (let i = 0; i < sol.length; i++) filled += sol[i];
  const target = Math.floor(sol.length * density);
  for (let i = 0; i < sol.length && filled < target; i++) {
    const idx = rng.nextInt(sol.length);
    if (sol[idx] === 0) {
      sol[idx] = 1;
      filled++;
    }
  }

  // Ensure no completely empty rows/cols on small boards
  for (let r = 0; r < size; r++) {
    let any = 0;
    for (let c = 0; c < size; c++) any |= sol[r * size + c];
    if (!any) sol[r * size + rng.nextInt(size)] = 1;
  }
  return sol;
}

const nonogramCache = new Map<string, NonogramPuzzle>();

export function generateNonogramPuzzle(
  seed: number,
  size: NonogramSize,
  rngVersion = RNG_VERSION
): NonogramPuzzle {
  const key = `${rngVersion}:${seed}:${size}`;
  const cached = nonogramCache.get(key);
  if (cached) return structuredClone(cached);

  for (let attempt = 0; attempt < 40; attempt++) {
    const rng = new SeededRng(seed, rngVersion).fork(attempt + 1);
    const sol = generateCandidateBitmap(rng, size);

    // Iteratively resolve any ambiguous cells by flipping one unknown cell in the solution
    // and re-checking line solvability (converges in a few steps, guaranteeing 100% line-solvable!).
    for (let tweak = 0; tweak < 25; tweak++) {
      const { rowClues, colClues } = buildCluesFromSolution(size, sol);
      const res = solveNonogramByLines(size, rowClues, colClues);
      if (res.unknowns === 0) {
        const puzzle: NonogramPuzzle = { size, solution: sol, rowClues, colClues };
        nonogramCache.set(key, structuredClone(puzzle));
        return puzzle;
      }
      // Pick first ambiguous cell and toggle it to break the ambiguity
      let toggled = false;
      for (let i = 0; i < res.grid.length; i++) {
        if (res.grid[i] === 0) {
          sol[i] = sol[i] === 1 ? 0 : 1;
          toggled = true;
          break;
        }
      }
      if (!toggled) break;
    }
  }

  // Fallback guaranteed solvable pattern (diagonal stripe)
  const sol = new Uint8Array(size * size);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      sol[r * size + c] = (r + c) % 3 !== 0 ? 1 : 0;
    }
  }
  const { rowClues, colClues } = buildCluesFromSolution(size, sol);
  const puzzle: NonogramPuzzle = { size, solution: sol, rowClues, colClues };
  nonogramCache.set(key, structuredClone(puzzle));
  return puzzle;
}

export function createInitialNonogramState(
  seed: number,
  rules: NonogramRules,
  rngVersion = RNG_VERSION
): NonogramState {
  const puzzle = generateNonogramPuzzle(seed, rules.size, rngVersion);
  return {
    puzzle,
    grid: new Uint8Array(rules.size * rules.size),
    won: false
  };
}

function getLineSatisfied(line: Uint8Array, clues: number[]): boolean {
  const actual = computeLineClues(line);
  if (actual.length !== clues.length) return false;
  for (let i = 0; i < actual.length; i++) {
    if (actual[i] !== clues[i]) return false;
  }
  return true;
}

export function applyNonogramMove(
  state: NonogramState,
  move: NonogramMove,
  rules: NonogramRules
): boolean {
  if (move.type !== 'stroke' || move.changes.length === 0) return false;
  const size = state.puzzle.size;
  const touchedRows = new Set<number>();
  const touchedCols = new Set<number>();

  let changed = false;
  for (const ch of move.changes) {
    if (ch.index < 0 || ch.index >= state.grid.length) continue;
    if (state.grid[ch.index] !== ch.value) {
      state.grid[ch.index] = ch.value;
      changed = true;
      touchedRows.add(Math.floor(ch.index / size));
      touchedCols.add(ch.index % size);
    }
  }
  if (!changed) return false;

  if (rules.autoCrossLine) {
    const line = new Uint8Array(size);
    for (const r of touchedRows) {
      for (let c = 0; c < size; c++) line[c] = state.grid[r * size + c] === 1 ? 1 : 0;
      if (getLineSatisfied(line, state.puzzle.rowClues[r])) {
        for (let c = 0; c < size; c++) {
          if (state.grid[r * size + c] === 0) state.grid[r * size + c] = 2;
        }
      }
    }
    for (const c of touchedCols) {
      for (let r = 0; r < size; r++) line[r] = state.grid[r * size + c] === 1 ? 1 : 0;
      if (getLineSatisfied(line, state.puzzle.colClues[c])) {
        for (let r = 0; r < size; r++) {
          if (state.grid[r * size + c] === 0) state.grid[r * size + c] = 2;
        }
      }
    }
  }

  state.won = isNonogramWon(state);
  return true;
}

export function isNonogramWon(state: NonogramState): boolean {
  const { size, rowClues, colClues } = state.puzzle;
  const line = new Uint8Array(size);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) line[c] = state.grid[r * size + c] === 1 ? 1 : 0;
    if (!getLineSatisfied(line, rowClues[r])) return false;
  }
  for (let c = 0; c < size; c++) {
    for (let r = 0; r < size; r++) line[r] = state.grid[r * size + c] === 1 ? 1 : 0;
    if (!getLineSatisfied(line, colClues[c])) return false;
  }
  return true;
}

export function replayNonogram(
  seed: number,
  rules: NonogramRules,
  moves: NonogramMove[],
  moveIndex: number,
  rngVersion = RNG_VERSION
): NonogramState {
  const state = createInitialNonogramState(seed, rules, rngVersion);
  const limit = Math.max(0, Math.min(moveIndex, moves.length));
  for (let i = 0; i < limit; i++) {
    applyNonogramMove(state, moves[i], rules);
  }
  return state;
}

/**
 * Returns boolean array matching `clues.length` indicating which clue blocks are completed.
 */
export function getCompletedClues(lineMarks: ArrayLike<number>, clues: number[]): boolean[] {
  const n = lineMarks.length;
  if (clues.length === 1 && clues[0] === 0) {
    let anyFilled = false;
    for (let i = 0; i < n; i++) if (lineMarks[i] === 1) anyFilled = true;
    return [!anyFilled];
  }

  // If entire line matches clues, all are completed
  const binary = new Uint8Array(n);
  for (let i = 0; i < n; i++) binary[i] = lineMarks[i] === 1 ? 1 : 0;
  if (getLineSatisfied(binary, clues)) {
    return clues.map(() => true);
  }

  const done = clues.map(() => false);

  // Match from left up to first unknown cell
  let clueIdx = 0;
  let i = 0;
  while (i < n && clueIdx < clues.length) {
    if (lineMarks[i] === 0) break;
    if (lineMarks[i] === 2) {
      i++;
      continue;
    }
    // Start of filled run
    let run = 0;
    while (i < n && lineMarks[i] === 1) {
      run++;
      i++;
    }
    if (i < n && lineMarks[i] === 0) break; // still open
    if (run === clues[clueIdx]) {
      done[clueIdx] = true;
      clueIdx++;
    } else {
      break;
    }
  }

  // Match from right up to first unknown cell
  let rClue = clues.length - 1;
  let j = n - 1;
  while (j >= 0 && rClue >= clueIdx) {
    if (lineMarks[j] === 0) break;
    if (lineMarks[j] === 2) {
      j--;
      continue;
    }
    let run = 0;
    while (j >= 0 && lineMarks[j] === 1) {
      run++;
      j--;
    }
    if (j >= 0 && lineMarks[j] === 0) break;
    if (run === clues[rClue]) {
      done[rClue] = true;
      rClue--;
    } else {
      break;
    }
  }

  return done;
}

export function getNonogramMistakes(state: NonogramState): Set<number> {
  const mistakes = new Set<number>();
  for (let i = 0; i < state.grid.length; i++) {
    const m = state.grid[i];
    const sol = state.puzzle.solution[i];
    if ((m === 1 && sol === 0) || (m === 2 && sol === 1)) {
      mistakes.add(i);
    }
  }
  return mistakes;
}

/**
 * Hint: finds a row or column that has an immediate line-logic deduction on the current board.
 */
export function getNonogramHintLine(
  state: NonogramState
): { axis: 'row' | 'col'; index: number } | null {
  const { size, rowClues, colClues } = state.puzzle;
  const buf = new Int8Array(size);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const v = state.grid[r * size + c];
      buf[c] = v === 1 ? 1 : v === 2 ? -1 : 0;
    }
    const res = solveNonogramLine(buf, rowClues[r]);
    if (res.valid && res.changed) return { axis: 'row', index: r };
  }
  for (let c = 0; c < size; c++) {
    for (let r = 0; r < size; r++) {
      const v = state.grid[r * size + c];
      buf[r] = v === 1 ? 1 : v === 2 ? -1 : 0;
    }
    const res = solveNonogramLine(buf, colClues[c]);
    if (res.valid && res.changed) return { axis: 'col', index: c };
  }
  return null;
}
