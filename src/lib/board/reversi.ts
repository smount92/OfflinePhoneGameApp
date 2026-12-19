export type RevPlayer = 1 | 2; // 1 = Black/Dark, 2 = White/Light

export interface ReversiState {
  grid: number[]; // 64 cells: 0, 1, 2
  turn: RevPlayer;
  winner: RevPlayer | 'draw' | null;
  lastMove: number | null;
}

const DIRS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1]
];

const WEIGHTS = [
  100, -25, 10, 5, 5, 10, -25, 100,
  -25, -40, -2, -2, -2, -2, -40, -25,
  10, -2, 5, 1, 1, 5, -2, 10,
  5, -2, 1, 1, 1, 1, -2, 5,
  5, -2, 1, 1, 1, 1, -2, 5,
  10, -2, 5, 1, 1, 5, -2, 10,
  -25, -40, -2, -2, -2, -2, -40, -25,
  100, -25, 10, 5, 5, 10, -25, 100
];

export function createReversiState(): ReversiState {
  const grid = new Array<number>(64).fill(0);
  grid[3 * 8 + 3] = 2;
  grid[3 * 8 + 4] = 1;
  grid[4 * 8 + 3] = 1;
  grid[4 * 8 + 4] = 2;
  return { grid, turn: 1, winner: null, lastMove: null };
}

export function getFlips(grid: number[], idx: number, player: RevPlayer): number[] {
  if (grid[idx] !== 0) return [];
  const opp: RevPlayer = player === 1 ? 2 : 1;
  const r0 = Math.floor(idx / 8);
  const c0 = idx % 8;
  const flips: number[] = [];

  for (const [dr, dc] of DIRS) {
    const line: number[] = [];
    let r = r0 + dr;
    let c = c0 + dc;
    while (r >= 0 && r < 8 && c >= 0 && c < 8 && grid[r * 8 + c] === opp) {
      line.push(r * 8 + c);
      r += dr;
      c += dc;
    }
    if (line.length > 0 && r >= 0 && r < 8 && c >= 0 && c < 8 && grid[r * 8 + c] === player) {
      flips.push(...line);
    }
  }
  return flips;
}

export function getValidReversiMoves(grid: number[], player: RevPlayer): number[] {
  const moves: number[] = [];
  for (let i = 0; i < 64; i++) {
    if (getFlips(grid, i, player).length > 0) moves.push(i);
  }
  return moves;
}

export function countReversiDiscs(grid: number[]): { p1: number; p2: number } {
  let p1 = 0;
  let p2 = 0;
  for (const v of grid) {
    if (v === 1) p1++;
    else if (v === 2) p2++;
  }
  return { p1, p2 };
}

export function applyReversiMove(state: ReversiState, idx: number): boolean {
  if (state.winner !== null) return false;
  const flips = getFlips(state.grid, idx, state.turn);
  if (flips.length === 0) return false;

  state.grid[idx] = state.turn;
  for (const f of flips) state.grid[f] = state.turn;
  state.lastMove = idx;

  const opp: RevPlayer = state.turn === 1 ? 2 : 1;
  if (getValidReversiMoves(state.grid, opp).length > 0) {
    state.turn = opp;
  } else if (getValidReversiMoves(state.grid, state.turn).length === 0) {
    const { p1, p2 } = countReversiDiscs(state.grid);
    state.winner = p1 > p2 ? 1 : p2 > p1 ? 2 : 'draw';
  }
  return true;
}

export function getBestReversiMove(
  grid: number[],
  ai: RevPlayer,
  level: 'easy' | 'medium' | 'hard'
): number {
  const moves = getValidReversiMoves(grid, ai);
  if (moves.length === 0) return -1;
  if (level === 'easy' && Math.random() < 0.4) {
    return moves[Math.floor(Math.random() * moves.length)];
  }

  const opp: RevPlayer = ai === 1 ? 2 : 1;
  const maxDepth = level === 'easy' ? 1 : level === 'medium' ? 3 : 4;

  function evalGrid(g: number[]): number {
    let sc = 0;
    for (let i = 0; i < 64; i++) {
      if (g[i] === ai) sc += WEIGHTS[i];
      else if (g[i] === opp) sc -= WEIGHTS[i];
    }
    return sc + (getValidReversiMoves(g, ai).length - getValidReversiMoves(g, opp).length) * 6;
  }

  function minimax(g: number[], depth: number, alpha: number, beta: number, turn: RevPlayer): number {
    if (depth === 0) return evalGrid(g);
    const ms = getValidReversiMoves(g, turn);
    if (ms.length === 0) return evalGrid(g);

    const nextTurn: RevPlayer = turn === 1 ? 2 : 1;
    if (turn === ai) {
      let best = -Infinity;
      for (const m of ms) {
        const copy = g.slice();
        const fl = getFlips(copy, m, turn);
        copy[m] = turn;
        for (const f of fl) copy[f] = turn;
        const val = minimax(copy, depth - 1, alpha, beta, nextTurn);
        if (val > best) best = val;
        if (best > alpha) alpha = best;
        if (alpha >= beta) break;
      }
      return best;
    } else {
      let best = Infinity;
      for (const m of ms) {
        const copy = g.slice();
        const fl = getFlips(copy, m, turn);
        copy[m] = turn;
        for (const f of fl) copy[f] = turn;
        const val = minimax(copy, depth - 1, alpha, beta, nextTurn);
        if (val < best) best = val;
        if (best < beta) beta = best;
        if (alpha >= beta) break;
      }
      return best;
    }
  }

  let bestMove = moves[0];
  let bestVal = -Infinity;
  for (const m of moves) {
    const copy = grid.slice();
    const fl = getFlips(copy, m, ai);
    copy[m] = ai;
    for (const f of fl) copy[f] = ai;
    const val = minimax(copy, maxDepth - 1, -Infinity, Infinity, opp);
    if (val > bestVal) {
      bestVal = val;
      bestMove = m;
    }
  }
  return bestMove;
}
