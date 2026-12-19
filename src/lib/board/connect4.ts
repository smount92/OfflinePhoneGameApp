export const C4_ROWS = 6;
export const C4_COLS = 7;

export type C4Player = 1 | 2; // 1 = Player (Red/Pink), 2 = AI/P2 (Yellow)

export interface C4State {
  grid: number[]; // 0, 1, or 2
  turn: C4Player;
  winner: C4Player | 'draw' | null;
  winLine: number[];
}

export function createConnect4State(): C4State {
  return {
    grid: new Array<number>(C4_ROWS * C4_COLS).fill(0),
    turn: 1,
    winner: null,
    winLine: []
  };
}

export function getDropRow(grid: number[], col: number): number {
  for (let r = C4_ROWS - 1; r >= 0; r--) {
    if (grid[r * C4_COLS + col] === 0) return r;
  }
  return -1;
}

export function findWinLine(grid: number[], player: C4Player): number[] {
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1]
  ];
  for (let r = 0; r < C4_ROWS; r++) {
    for (let c = 0; c < C4_COLS; c++) {
      if (grid[r * C4_COLS + c] !== player) continue;
      for (const [dr, dc] of dirs) {
        const line = [r * C4_COLS + c];
        for (let k = 1; k < 4; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= C4_ROWS || nc < 0 || nc >= C4_COLS) break;
          if (grid[nr * C4_COLS + nc] !== player) break;
          line.push(nr * C4_COLS + nc);
        }
        if (line.length === 4) return line;
      }
    }
  }
  return [];
}

export function dropConnect4(state: C4State, col: number): { ok: boolean; row: number } {
  if (state.winner !== null || col < 0 || col >= C4_COLS) return { ok: false, row: -1 };
  const row = getDropRow(state.grid, col);
  if (row === -1) return { ok: false, row: -1 };

  state.grid[row * C4_COLS + col] = state.turn;
  const winLine = findWinLine(state.grid, state.turn);
  if (winLine.length === 4) {
    state.winner = state.turn;
    state.winLine = winLine;
  } else if (state.grid.every((v) => v !== 0)) {
    state.winner = 'draw';
  } else {
    state.turn = state.turn === 1 ? 2 : 1;
  }
  return { ok: true, row };
}

function scoreWindow(w: number[], ai: C4Player): number {
  const opp = ai === 1 ? 2 : 1;
  let aiCnt = 0;
  let oppCnt = 0;
  let empty = 0;
  for (const v of w) {
    if (v === ai) aiCnt++;
    else if (v === opp) oppCnt++;
    else empty++;
  }
  if (aiCnt === 4) return 10000;
  if (aiCnt === 3 && empty === 1) return 14;
  if (aiCnt === 2 && empty === 2) return 3;
  if (oppCnt === 3 && empty === 1) return -18;
  return 0;
}

function evaluateBoard(grid: number[], ai: C4Player): number {
  let score = 0;
  // Center column preference
  for (let r = 0; r < C4_ROWS; r++) {
    if (grid[r * C4_COLS + 3] === ai) score += 4;
  }
  // Horizontal, vertical, diagonal windows
  for (let r = 0; r < C4_ROWS; r++) {
    for (let c = 0; c < C4_COLS - 3; c++) {
      score += scoreWindow([grid[r * 7 + c], grid[r * 7 + c + 1], grid[r * 7 + c + 2], grid[r * 7 + c + 3]], ai);
    }
  }
  for (let c = 0; c < C4_COLS; c++) {
    for (let r = 0; r < C4_ROWS - 3; r++) {
      score += scoreWindow([grid[r * 7 + c], grid[(r + 1) * 7 + c], grid[(r + 2) * 7 + c], grid[(r + 3) * 7 + c]], ai);
    }
  }
  for (let r = 0; r < C4_ROWS - 3; r++) {
    for (let c = 0; c < C4_COLS - 3; c++) {
      score += scoreWindow([grid[r * 7 + c], grid[(r + 1) * 7 + c + 1], grid[(r + 2) * 7 + c + 2], grid[(r + 3) * 7 + c + 3]], ai);
      score += scoreWindow([grid[(r + 3) * 7 + c], grid[(r + 2) * 7 + c + 1], grid[(r + 1) * 7 + c + 2], grid[r * 7 + c + 3]], ai);
    }
  }
  return score;
}

export function getBestConnect4Move(
  grid: number[],
  ai: C4Player,
  level: 'easy' | 'medium' | 'hard'
): number {
  const validCols = [3, 2, 4, 1, 5, 0, 6].filter((c) => getDropRow(grid, c) !== -1);
  if (validCols.length === 0) return -1;

  if (level === 'easy' && Math.random() < 0.35) {
    return validCols[Math.floor(Math.random() * validCols.length)];
  }

  const maxDepth = level === 'easy' ? 2 : level === 'medium' ? 4 : 5;
  const opp: C4Player = ai === 1 ? 2 : 1;

  function minimax(g: number[], depth: number, alpha: number, beta: number, maximizing: boolean): number {
    if (findWinLine(g, ai).length === 4) return 100000 + depth;
    if (findWinLine(g, opp).length === 4) return -100000 - depth;
    const cols = [3, 2, 4, 1, 5, 0, 6].filter((c) => getDropRow(g, c) !== -1);
    if (cols.length === 0) return 0;
    if (depth === 0) return evaluateBoard(g, ai);

    if (maximizing) {
      let best = -Infinity;
      for (const c of cols) {
        const r = getDropRow(g, c);
        g[r * 7 + c] = ai;
        const val = minimax(g, depth - 1, alpha, beta, false);
        g[r * 7 + c] = 0;
        if (val > best) best = val;
        if (best > alpha) alpha = best;
        if (alpha >= beta) break;
      }
      return best;
    } else {
      let best = Infinity;
      for (const c of cols) {
        const r = getDropRow(g, c);
        g[r * 7 + c] = opp;
        const val = minimax(g, depth - 1, alpha, beta, true);
        g[r * 7 + c] = 0;
        if (val < best) best = val;
        if (best < beta) beta = best;
        if (alpha >= beta) break;
      }
      return best;
    }
  }

  let bestCol = validCols[0];
  let bestVal = -Infinity;
  const copy = grid.slice();
  for (const c of validCols) {
    const r = getDropRow(copy, c);
    copy[r * 7 + c] = ai;
    const val = minimax(copy, maxDepth - 1, -Infinity, Infinity, false);
    copy[r * 7 + c] = 0;
    if (val > bestVal) {
      bestVal = val;
      bestCol = c;
    }
  }
  return bestCol;
}
