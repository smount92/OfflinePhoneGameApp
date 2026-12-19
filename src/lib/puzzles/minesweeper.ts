import { SeededRng, RNG_VERSION } from '../core/rng';
import type { MinesweeperRules } from '../core/types';

export type MinesweeperMove =
  | { type: 'reveal'; r: number; c: number }
  | { type: 'flag'; r: number; c: number }
  | { type: 'chord'; r: number; c: number };

export interface MinesweeperState {
  rows: number;
  cols: number;
  mineCount: number;
  initialized: boolean;
  mines: Uint8Array; // 0 or 1
  adjacent: Uint8Array; // 0..8
  revealed: Uint8Array; // 0 or 1
  flagged: Uint8Array; // 0 or 1
  status: 'playing' | 'won' | 'lost';
  explodedIndex: number | null;
  seed: number;
  rngVersion: number;
}

export function getMinesweeperDimensions(rules: MinesweeperRules): {
  rows: number;
  cols: number;
  mines: number;
} {
  switch (rules.preset) {
    case 'beginner':
      return { rows: 9, cols: 9, mines: 10 };
    case 'intermediate':
      return { rows: 16, cols: 16, mines: 40 };
    case 'expert':
      // 16x30 tall for portrait!
      return { rows: 30, cols: 16, mines: 99 };
    case 'custom': {
      const rows = Math.max(5, Math.min(30, Math.floor(rules.customRows)));
      const cols = Math.max(5, Math.min(24, Math.floor(rules.customCols)));
      const maxMines = Math.max(1, rows * cols - 10);
      const mines = Math.max(1, Math.min(maxMines, Math.floor(rules.customMines)));
      return { rows, cols, mines };
    }
  }
}

function getNeighbors(r: number, c: number, rows: number, cols: number): number[] {
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    const nr = r + dr;
    if (nr < 0 || nr >= rows) continue;
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nc = c + dc;
      if (nc < 0 || nc >= cols) continue;
      out.push(nr * cols + nc);
    }
  }
  return out;
}

function computeAdjacent(mines: Uint8Array, rows: number, cols: number): Uint8Array {
  const adj = new Uint8Array(rows * cols);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (mines[r * cols + c]) continue;
      let count = 0;
      for (const n of getNeighbors(r, c, rows, cols)) {
        count += mines[n];
      }
      adj[r * cols + c] = count;
    }
  }
  return adj;
}

/**
 * Pure-logic Minesweeper solver (no guessing) starting from (startR, startC).
 * Uses single-cell deduction + coupled subset deduction + endgame mine-count deduction.
 */
export function isMinesweeperLogicSolvable(
  rows: number,
  cols: number,
  mines: Uint8Array,
  adj: Uint8Array,
  mineCount: number,
  startR: number,
  startC: number
): boolean {
  const total = rows * cols;
  const safeTotal = total - mineCount;
  const rev = new Uint8Array(total);
  const flg = new Uint8Array(total);
  let revCount = 0;
  let flgCount = 0;

  const neighbors: number[][] = new Array(total);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      neighbors[r * cols + c] = getNeighbors(r, c, rows, cols);
    }
  }

  function reveal(idx: number): void {
    if (rev[idx]) return;
    const queue = [idx];
    rev[idx] = 1;
    revCount++;
    while (queue.length > 0) {
      const curr = queue.pop()!;
      if (adj[curr] === 0) {
        for (const n of neighbors[curr]) {
          if (!rev[n] && !flg[n]) {
            rev[n] = 1;
            revCount++;
            queue.push(n);
          }
        }
      }
    }
  }

  reveal(startR * cols + startC);

  while (revCount < safeTotal) {
    let progress = false;
    const frontier: { idx: number; remMines: number; hidden: number[] }[] = [];

    // 1. Single-cell rules
    for (let i = 0; i < total; i++) {
      if (!rev[i] || adj[i] === 0) continue;
      let f = 0;
      const hidden: number[] = [];
      for (const n of neighbors[i]) {
        if (flg[n]) f++;
        else if (!rev[n]) hidden.push(n);
      }
      if (hidden.length === 0) continue;
      const rem = adj[i] - f;
      if (rem === 0) {
        for (const h of hidden) reveal(h);
        progress = true;
      } else if (rem === hidden.length) {
        for (const h of hidden) {
          if (!flg[h]) {
            flg[h] = 1;
            flgCount++;
          }
        }
        progress = true;
      } else {
        frontier.push({ idx: i, remMines: rem, hidden });
      }
    }
    if (progress) continue;

    // 2. Coupled subset rules (pair of frontier cells)
    for (let a = 0; a < frontier.length && !progress; a++) {
      const fa = frontier[a];
      for (let b = 0; b < frontier.length; b++) {
        if (a === b) continue;
        const fb = frontier[b];
        if (fa.hidden.length >= fb.hidden.length) continue;
        // Check if fa.hidden is a strict subset of fb.hidden
        let isSubset = true;
        for (const h of fa.hidden) {
          if (!fb.hidden.includes(h)) {
            isSubset = false;
            break;
          }
        }
        if (!isSubset) continue;
        const diff = fb.hidden.filter((h) => !fa.hidden.includes(h));
        const diffMines = fb.remMines - fa.remMines;
        if (diffMines === 0) {
          for (const h of diff) reveal(h);
          progress = true;
          break;
        } else if (diffMines === diff.length) {
          for (const h of diff) {
            if (!flg[h]) {
              flg[h] = 1;
              flgCount++;
            }
          }
          progress = true;
          break;
        }
      }
    }
    if (progress) continue;

    // 3. Global remaining mine count
    if (flgCount === mineCount) {
      for (let i = 0; i < total; i++) {
        if (!rev[i] && !flg[i]) reveal(i);
      }
      progress = true;
    }

    if (!progress) return false;
  }

  return revCount === safeTotal;
}

function placeMines(
  state: MinesweeperState,
  firstR: number,
  firstC: number,
  noGuess: boolean
): void {
  const { rows, cols, mineCount } = state;
  const total = rows * cols;
  const safeSet = new Set<number>([firstR * cols + firstC, ...getNeighbors(firstR, firstC, rows, cols)]);

  const candidates: number[] = [];
  for (let i = 0; i < total; i++) {
    if (!safeSet.has(i)) candidates.push(i);
  }

  const maxAttempts = noGuess ? (total > 300 ? 120 : 220) : 1;
  const baseSalt = firstR * 997 + firstC * 31 + 17;

  let chosenMines: Uint8Array | null = null;
  let chosenAdj: Uint8Array | null = null;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const rng = new SeededRng(state.seed, state.rngVersion).fork(baseSalt + attempt * 131);
    const pool = candidates.slice();
    rng.shuffle(pool);

    const mines = new Uint8Array(total);
    const count = Math.min(mineCount, pool.length);
    for (let i = 0; i < count; i++) {
      mines[pool[i]] = 1;
    }
    const adj = computeAdjacent(mines, rows, cols);

    if (!noGuess || isMinesweeperLogicSolvable(rows, cols, mines, adj, count, firstR, firstC)) {
      chosenMines = mines;
      chosenAdj = adj;
      break;
    }
    if (!chosenMines) {
      chosenMines = mines;
      chosenAdj = adj;
    }
  }

  state.mines = chosenMines!;
  state.adjacent = chosenAdj!;
  state.initialized = true;
}

export function createInitialMinesweeperState(
  seed: number,
  rules: MinesweeperRules,
  rngVersion = RNG_VERSION
): MinesweeperState {
  const { rows, cols, mines } = getMinesweeperDimensions(rules);
  const total = rows * cols;
  return {
    rows,
    cols,
    mineCount: mines,
    initialized: false,
    mines: new Uint8Array(total),
    adjacent: new Uint8Array(total),
    revealed: new Uint8Array(total),
    flagged: new Uint8Array(total),
    status: 'playing',
    explodedIndex: null,
    seed,
    rngVersion
  };
}

function floodReveal(state: MinesweeperState, startIdx: number): void {
  const { rows, cols, revealed, flagged, adjacent } = state;
  const queue = [startIdx];
  revealed[startIdx] = 1;
  while (queue.length > 0) {
    const idx = queue.pop()!;
    if (adjacent[idx] === 0) {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      for (const n of getNeighbors(r, c, rows, cols)) {
        if (!revealed[n] && !flagged[n]) {
          revealed[n] = 1;
          queue.push(n);
        }
      }
    }
  }
}

function checkMinesweeperWin(state: MinesweeperState): boolean {
  const total = state.rows * state.cols;
  let revealedCount = 0;
  for (let i = 0; i < total; i++) {
    if (state.revealed[i]) revealedCount++;
  }
  return revealedCount === total - state.mineCount;
}

export function applyMinesweeperMove(
  state: MinesweeperState,
  move: MinesweeperMove,
  rules: MinesweeperRules
): boolean {
  if (state.status !== 'playing') return false;
  const { rows, cols } = state;
  if (move.r < 0 || move.r >= rows || move.c < 0 || move.c >= cols) return false;
  const idx = move.r * cols + move.c;

  if (move.type === 'flag') {
    if (state.revealed[idx]) return false;
    state.flagged[idx] = state.flagged[idx] ? 0 : 1;
    return true;
  }

  if (move.type === 'reveal') {
    if (state.revealed[idx] || state.flagged[idx]) return false;
    if (!state.initialized) {
      placeMines(state, move.r, move.c, rules.noGuess);
    }
    if (state.mines[idx]) {
      state.revealed[idx] = 1;
      state.explodedIndex = idx;
      state.status = 'lost';
      return true;
    }
    floodReveal(state, idx);
    if (checkMinesweeperWin(state)) {
      state.status = 'won';
      // Auto-flag remaining mines on win
      for (let i = 0; i < state.mines.length; i++) {
        if (state.mines[i]) state.flagged[i] = 1;
      }
    }
    return true;
  }

  if (move.type === 'chord') {
    if (!state.initialized || !state.revealed[idx] || state.adjacent[idx] === 0) return false;
    const neighbors = getNeighbors(move.r, move.c, rows, cols);
    let flags = 0;
    for (const n of neighbors) flags += state.flagged[n];
    if (flags !== state.adjacent[idx]) return false;

    let anyChanged = false;
    for (const n of neighbors) {
      if (state.revealed[n] || state.flagged[n]) continue;
      anyChanged = true;
      if (state.mines[n]) {
        state.revealed[n] = 1;
        state.explodedIndex = n;
        state.status = 'lost';
      } else {
        floodReveal(state, n);
      }
    }
    if (!anyChanged) return false;
    if (state.status === 'playing' && checkMinesweeperWin(state)) {
      state.status = 'won';
      for (let i = 0; i < state.mines.length; i++) {
        if (state.mines[i]) state.flagged[i] = 1;
      }
    }
    return true;
  }

  return false;
}

export function replayMinesweeper(
  seed: number,
  rules: MinesweeperRules,
  moves: MinesweeperMove[],
  moveIndex: number,
  rngVersion = RNG_VERSION
): MinesweeperState {
  const state = createInitialMinesweeperState(seed, rules, rngVersion);
  const limit = Math.max(0, Math.min(moveIndex, moves.length));
  for (let i = 0; i < limit; i++) {
    applyMinesweeperMove(state, moves[i], rules);
  }
  return state;
}

/**
 * Non-solver hint: finds a revealed frontier cell where simple single-cell logic applies
 * (all remaining neighbors are safe or mines). No look-ahead.
 */
export function getMinesweeperHintCell(state: MinesweeperState): number | null {
  if (!state.initialized || state.status !== 'playing') return null;
  const { rows, cols } = state;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      if (!state.revealed[idx] || state.adjacent[idx] === 0) continue;
      const neighbors = getNeighbors(r, c, rows, cols);
      let flags = 0;
      const hidden: number[] = [];
      for (const n of neighbors) {
        if (state.flagged[n]) flags++;
        else if (!state.revealed[n]) hidden.push(n);
      }
      if (hidden.length === 0) continue;
      const rem = state.adjacent[idx] - flags;
      if (rem === 0 || rem === hidden.length) {
        return hidden[0];
      }
    }
  }
  return null;
}
