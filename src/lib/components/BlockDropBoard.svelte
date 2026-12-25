<script lang="ts">
  import { onMount } from 'svelte';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    onScoreRecord?: (score: number, won: boolean) => void;
  }

  let { onScoreRecord }: Props = $props();

  const N = 8;

  interface Piece {
    id: number;
    cells: [number, number][]; // [r, c] offsets
    rows: number;
    cols: number;
    color: string;
  }

  const SHAPES: [number, number][][] = [
    [[0, 0]],
    [[0, 0], [0, 1]],
    [[0, 0], [1, 0]],
    [[0, 0], [0, 1], [0, 2]],
    [[0, 0], [1, 0], [2, 0]],
    [[0, 0], [0, 1], [0, 2], [0, 3]],
    [[0, 0], [1, 0], [2, 0], [3, 0]],
    [[0, 0], [0, 1], [1, 0], [1, 1]],
    [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]],
    [[0, 0], [1, 0], [1, 1]],
    [[0, 1], [1, 0], [1, 1]],
    [[0, 0], [0, 1], [1, 0]],
    [[0, 0], [0, 1], [1, 1]],
    [[0, 0], [1, 0], [2, 0], [2, 1]],
    [[0, 1], [1, 1], [2, 1], [2, 0]],
    [[0, 0], [0, 1], [0, 2], [1, 1]],
    [[0, 0], [0, 1], [1, 1], [1, 2]],
    [[0, 1], [0, 2], [1, 0], [1, 1]]
  ];

  const COLORS = ['#38bdf8', '#f43f5e', '#10b981', '#f59e0b', '#a855f7', '#ec4899', '#22d3ee'];

  let nextPieceId = 1;
  function makeRandomPiece(): Piece {
    const cells = SHAPES[Math.floor(Math.random() * SHAPES.length)];
    const rows = Math.max(...cells.map(([r]) => r)) + 1;
    const cols = Math.max(...cells.map(([, c]) => c)) + 1;
    return {
      id: nextPieceId++,
      cells,
      rows,
      cols,
      color: COLORS[Math.floor(Math.random() * COLORS.length)]
    };
  }

  interface FloatPop {
    id: number;
    text: string;
    xPct: number;
    yPct: number;
    kind: 'normal' | 'clear' | 'combo';
  }

  let grid = $state<(string | null)[]>(Array(N * N).fill(null));
  let tray = $state<(Piece | null)[]>([null, null, null]);
  let score = $state(0);
  let bestScore = $state(0);
  let comboBanner = $state<{ text: string; id: number } | null>(null);
  let floatPops = $state<FloatPop[]>([]);
  let popSeq = 0;
  let placedCells = $state<Set<number>>(new Set());
  let flashingCells = $state<Set<number>>(new Set());
  let clearStreak = $state(0);
  let shaking = $state(false);
  let gameOver = $state(false);
  let gridEl: HTMLDivElement | undefined = $state();

  // Dragging state
  let dragging = $state<{
    trayIdx: number;
    piece: Piece;
    pointerId: number;
    x: number;
    y: number;
    hoverR: number | null;
    hoverC: number | null;
    valid: boolean;
  } | null>(null);

  function canPlace(g: (string | null)[], piece: Piece, r0: number, c0: number): boolean {
    for (const [dr, dc] of piece.cells) {
      const r = r0 + dr;
      const c = c0 + dc;
      if (r < 0 || r >= N || c < 0 || c >= N) return false;
      if (g[r * N + c] !== null) return false;
    }
    return true;
  }

  function anyPieceFits(g: (string | null)[], pieces: (Piece | null)[]): boolean {
    for (const p of pieces) {
      if (!p) continue;
      for (let r = 0; r <= N - p.rows; r++) {
        for (let c = 0; c <= N - p.cols; c++) {
          if (canPlace(g, p, r, c)) return true;
        }
      }
    }
    return false;
  }

  function startNew() {
    grid = Array(N * N).fill(null);
    tray = [makeRandomPiece(), makeRandomPiece(), makeRandomPiece()];
    score = 0;
    gameOver = false;
    comboBanner = null;
    floatPops = [];
    placedCells = new Set();
    flashingCells = new Set();
    clearStreak = 0;
  }

  // Compute preview cells & lines that WOULD clear if dropped at hoverR/hoverC
  let previewInfo = $derived.by(() => {
    const ghost = new Set<number>();
    const willClear = new Set<number>();
    if (!dragging || !dragging.valid || dragging.hoverR === null || dragging.hoverC === null) {
      return { ghost, willClear };
    }
    for (const [dr, dc] of dragging.piece.cells) {
      ghost.add((dragging.hoverR + dr) * N + (dragging.hoverC + dc));
    }
    for (let r = 0; r < N; r++) {
      let full = true;
      for (let c = 0; c < N; c++) {
        const idx = r * N + c;
        if (grid[idx] === null && !ghost.has(idx)) {
          full = false;
          break;
        }
      }
      if (full) for (let c = 0; c < N; c++) willClear.add(r * N + c);
    }
    for (let c = 0; c < N; c++) {
      let full = true;
      for (let r = 0; r < N; r++) {
        const idx = r * N + c;
        if (grid[idx] === null && !ghost.has(idx)) {
          full = false;
          break;
        }
      }
      if (full) for (let r = 0; r < N; r++) willClear.add(r * N + c);
    }
    return { ghost, willClear };
  });

  function updateHover(clientX: number, clientY: number, piece: Piece) {
    if (!gridEl) return { hoverR: null, hoverC: null, valid: false };
    const rect = gridEl.getBoundingClientRect();
    const cellSize = rect.width / N;
    // Offset upward by 72px so thumb never covers the piece!
    const anchorX = clientX;
    const anchorY = clientY - 72;
    const pieceW = piece.cols * cellSize;
    const pieceH = piece.rows * cellSize;
    const topLeftX = anchorX - pieceW / 2;
    const topLeftY = anchorY - pieceH / 2;

    const c = Math.round((topLeftX - rect.left) / cellSize);
    const r = Math.round((topLeftY - rect.top) / cellSize);
    if (r < -1 || c < -1 || r > N || c > N) {
      return { hoverR: null, hoverC: null, valid: false };
    }
    const valid = canPlace(grid, piece, r, c);
    return { hoverR: r, hoverC: c, valid };
  }

  function handlePieceDown(e: PointerEvent, trayIdx: number) {
    const piece = tray[trayIdx];
    if (!piece || gameOver) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    haptics.pickup();
    const hv = updateHover(e.clientX, e.clientY, piece);
    dragging = {
      trayIdx,
      piece,
      pointerId: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      ...hv
    };
  }

  function handlePointerMove(e: PointerEvent) {
    if (!dragging || e.pointerId !== dragging.pointerId) return;
    const hv = updateHover(e.clientX, e.clientY, dragging.piece);
    dragging = { ...dragging, x: e.clientX, y: e.clientY, ...hv };
  }

  function handlePointerUp(e: PointerEvent) {
    if (!dragging || e.pointerId !== dragging.pointerId) return;
    const d = dragging;
    dragging = null;

    if (!d.valid || d.hoverR === null || d.hoverC === null) {
      haptics.illegal();
      return;
    }

    const next = grid.slice();
    const newlyPlaced = new Set<number>();
    let sumR = 0;
    let sumC = 0;
    const baseR = d.hoverR;
    const baseC = d.hoverC;
    for (const [dr, dc] of d.piece.cells) {
      const cellR = baseR + dr;
      const cellC = baseC + dc;
      const idx = cellR * N + cellC;
      next[idx] = d.piece.color;
      newlyPlaced.add(idx);
      sumR += cellR;
      sumC += cellC;
    }

    // Check full rows and columns
    const fullRows: number[] = [];
    const fullCols: number[] = [];
    for (let r = 0; r < N; r++) {
      let ok = true;
      for (let c = 0; c < N; c++) if (next[r * N + c] === null) ok = false;
      if (ok) fullRows.push(r);
    }
    for (let c = 0; c < N; c++) {
      let ok = true;
      for (let r = 0; r < N; r++) if (next[r * N + c] === null) ok = false;
      if (ok) fullCols.push(c);
    }

    const linesCleared = fullRows.length + fullCols.length;
    const clearedSet = new Set<number>();
    for (const r of fullRows) for (let c = 0; c < N; c++) {
      next[r * N + c] = null;
      clearedSet.add(r * N + c);
    }
    for (const c of fullCols) for (let r = 0; r < N; r++) {
      next[r * N + c] = null;
      clearedSet.add(r * N + c);
    }

    grid = next;
    const streakBonus = linesCleared > 0 ? clearStreak * 20 : 0;
    const gained = d.piece.cells.length * 5 + linesCleared * linesCleared * 40 + streakBonus;
    score += gained;

    // Pop animation for placed cells that weren't immediately cleared
    const keptPlaced = new Set([...newlyPlaced].filter((i) => !clearedSet.has(i)));
    placedCells = keptPlaced;
    setTimeout(() => {
      if (placedCells === keptPlaced) placedCells = new Set();
    }, 220);

    const dropX = ((sumC / d.piece.cells.length + 0.5) / N) * 100;
    const dropY = ((sumR / d.piece.cells.length + 0.5) / N) * 100;
    const popId = ++popSeq;
    const newPop: FloatPop = {
      id: popId,
      text: `+${gained}`,
      xPct: Math.max(14, Math.min(86, dropX)),
      yPct: Math.max(14, Math.min(86, dropY)),
      kind: linesCleared >= 2 ? 'combo' : linesCleared === 1 ? 'clear' : 'normal'
    };
    floatPops = [...floatPops.slice(-8), newPop];
    setTimeout(() => {
      floatPops = floatPops.filter((p) => p.id !== popId);
    }, 780);

    if (linesCleared > 0) {
      clearStreak++;
      flashingCells = clearedSet;
      setTimeout(() => {
        if (flashingCells === clearedSet) flashingCells = new Set();
      }, 360);
      haptics.win();
      sound.chime();
      shaking = true;
      setTimeout(() => (shaking = false), 200);
      const comboMult = Math.max(linesCleared, clearStreak);
      comboBanner = {
        text:
          linesCleared > 1
            ? `COMBO ×${linesCleared}! +${gained}`
            : clearStreak > 1
              ? `COMBO ×${comboMult}! +${gained}`
              : `LINE CLEAR! +${gained}`,
        id: Date.now()
      };
    } else {
      clearStreak = 0;
      haptics.drop();
      sound.tap();
    }

    if (score > bestScore) {
      bestScore = score;
      try {
        localStorage.setItem('pocket-blocks-best', String(bestScore));
      } catch {
        // ignore
      }
    }

    const nextTray = tray.slice();
    nextTray[d.trayIdx] = null;
    if (nextTray.every((p) => p === null)) {
      tray = [makeRandomPiece(), makeRandomPiece(), makeRandomPiece()];
    } else {
      tray = nextTray;
    }

    if (!anyPieceFits(grid, tray)) {
      gameOver = true;
      haptics.illegal();
      sound.illegal();
      onScoreRecord?.(score, score >= 1000);
    }
  }

  onMount(() => {
    try {
      const saved = Number(localStorage.getItem('pocket-blocks-best') || '0');
      if (Number.isFinite(saved)) bestScore = saved;
    } catch {
      // ignore
    }
    startNew();
  });
</script>

<svelte:window onpointermove={handlePointerMove} onpointerup={handlePointerUp} onpointercancel={handlePointerUp} />

<div class="blocks-wrap">
  <div class="blocks-hud">
    <div class="score-box">
      <span class="s-label">SCORE</span>
      <strong class="s-val">{score}</strong>
    </div>
    <div class="score-box">
      <span class="s-label">BEST</span>
      <strong class="s-val">{bestScore}</strong>
    </div>
    <button class="pill-btn" onclick={startNew}>↺ New</button>
  </div>

  <div class={['board-shell', shaking && 'shake']}>
    <div class="block-grid" bind:this={gridEl}>
      {#each grid as color, idx (idx)}
        {@const isGhost = previewInfo.ghost.has(idx)}
        {@const isClear = previewInfo.willClear.has(idx)}
        {@const isPlaced = placedCells.has(idx)}
        {@const isFlashing = flashingCells.has(idx)}
        <div
          class={[
            'b-cell',
            color && 'filled',
            isGhost && 'ghost',
            isClear && 'will-clear',
            isPlaced && 'just-placed',
            isFlashing && 'clear-flash'
          ]}
          style:background={color ?? (isGhost ? dragging?.piece.color : undefined)}
        ></div>
      {/each}
    </div>

    <div class="float-layer" aria-hidden="true">
      {#each floatPops as pop (pop.id)}
        <div
          class={['float-pop', pop.kind]}
          style:left={`${pop.xPct}%`}
          style:top={`${pop.yPct}%`}
        >
          {pop.text}
        </div>
      {/each}
    </div>

    {#if comboBanner}
      {#key comboBanner.id}
        <div class="combo-banner">{comboBanner.text}</div>
      {/key}
    {/if}

    {#if gameOver}
      <div class="over-mask">
        <h2>No Moves Left!</h2>
        <p>Score: <strong>{score}</strong> · Best: <strong>{bestScore}</strong></p>
        <button class="pill-btn primary" onclick={startNew}>Play Again</button>
      </div>
    {/if}
  </div>

  <div class="piece-tray">
    {#each tray as piece, i (piece?.id ?? `empty-${i}`)}
      <div class="tray-slot">
        {#if piece}
          <div
            class={['piece-preview', dragging?.trayIdx === i && 'hidden']}
            style:--r={piece.rows}
            style:--c={piece.cols}
            onpointerdown={(e) => handlePieceDown(e, i)}
            role="button"
            tabindex="0"
          >
            {#each Array(piece.rows * piece.cols) as _, idx (idx)}
              {@const r = Math.floor(idx / piece.cols)}
              {@const c = idx % piece.cols}
              {@const active = piece.cells.some(([pr, pc]) => pr === r && pc === c)}
              <div class={['p-mini', active && 'on']} style:background={active ? piece.color : undefined}></div>
            {/each}
          </div>
        {/if}
      </div>
    {/each}
  </div>

  {#if dragging}
    <div
      class="drag-piece"
      style:transform={`translate3d(${dragging.x}px, ${dragging.y - 72}px, 0) translate(-50%, -50%)`}
      style:--r={dragging.piece.rows}
      style:--c={dragging.piece.cols}
    >
      {#each Array(dragging.piece.rows * dragging.piece.cols) as _, idx (idx)}
        {@const r = Math.floor(idx / dragging.piece.cols)}
        {@const c = idx % dragging.piece.cols}
        {@const active = dragging.piece.cells.some(([pr, pc]) => pr === r && pc === c)}
        <div class={['p-drag', active && 'on']} style:background={active ? dragging.piece.color : undefined}></div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .blocks-wrap {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    padding: 10px 12px 14px;
    gap: 12px;
    touch-action: none;
  }

  .blocks-hud {
    width: min(100%, 390px);
    display: flex;
    gap: 8px;
  }

  .score-box {
    flex: 1;
    background: var(--surface-2);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 6px 10px;
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  .s-label {
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.08em;
    color: var(--text-muted);
  }

  .s-val {
    font-size: 20px;
    font-weight: 800;
  }

  .board-shell {
    position: relative;
    width: min(100%, 390px, 52vh);
    aspect-ratio: 1;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 16px;
    padding: 8px;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
  }

  .board-shell.shake {
    animation: microShake 180ms ease-out;
  }

  @keyframes microShake {
    0%, 100% { transform: translate3d(0, 0, 0); }
    25% { transform: translate3d(-4px, 2px, 0); }
    75% { transform: translate3d(4px, -2px, 0); }
  }

  .block-grid {
    width: 100%;
    height: 100%;
    display: grid;
    grid-template-columns: repeat(8, 1fr);
    grid-template-rows: repeat(8, 1fr);
    gap: 4px;
  }

  .b-cell {
    border-radius: 6px;
    background: var(--surface-2);
    border: 1px solid rgba(255, 255, 255, 0.04);
    transition: transform 100ms ease, opacity 100ms ease;
  }

  .b-cell.filled {
    box-shadow: inset 0 2px 0 rgba(255, 255, 255, 0.35), 0 2px 6px rgba(0, 0, 0, 0.35);
    border-color: rgba(255, 255, 255, 0.25);
  }

  .b-cell.ghost {
    opacity: 0.45;
  }

  .b-cell.will-clear {
    box-shadow: 0 0 14px rgba(250, 204, 21, 0.85), inset 0 0 0 2px #facc15;
  }

  .b-cell.just-placed {
    animation: blockPop 200ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .b-cell.clear-flash {
    animation: clearFlash 350ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  @keyframes blockPop {
    0% { transform: scale(0.76); filter: brightness(1.3); }
    60% { transform: scale(1.08); }
    100% { transform: scale(1); filter: brightness(1); }
  }

  @keyframes clearFlash {
    0% {
      background: #fef08a;
      transform: scale(1.12);
      box-shadow: 0 0 18px rgba(250, 204, 21, 0.95);
    }
    55% {
      background: #facc15;
      transform: scale(0.95);
      box-shadow: 0 0 10px rgba(250, 204, 21, 0.5);
    }
    100% {
      background: var(--surface-2);
      transform: scale(1);
      box-shadow: none;
    }
  }

  .float-layer {
    position: absolute;
    inset: 8px;
    pointer-events: none;
    overflow: hidden;
    z-index: 5;
  }

  .float-pop {
    position: absolute;
    transform: translate(-50%, -50%);
    font-size: 16px;
    font-weight: 900;
    color: #f8fafc;
    text-shadow: 0 2px 8px rgba(0, 0, 0, 0.8);
    animation: popRise 760ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
    white-space: nowrap;
  }

  .float-pop.clear {
    font-size: 20px;
    color: #fde047;
    text-shadow: 0 2px 12px rgba(250, 204, 21, 0.6), 0 2px 6px rgba(0, 0, 0, 0.85);
  }

  .float-pop.combo {
    font-size: 23px;
    color: #f472b6;
    text-shadow: 0 2px 14px rgba(236, 72, 153, 0.7), 0 2px 6px rgba(0, 0, 0, 0.85);
  }

  @keyframes popRise {
    0% { opacity: 0; transform: translate(-50%, -20%) scale(0.7); }
    20% { opacity: 1; transform: translate(-50%, -55%) scale(1.12); }
    100% { opacity: 0; transform: translate(-50%, -135%) scale(0.96); }
  }

  .combo-banner {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    background: linear-gradient(135deg, #f59e0b, #ec4899);
    color: #fff;
    font-size: 20px;
    font-weight: 900;
    padding: 8px 18px;
    border-radius: 999px;
    box-shadow: 0 10px 28px rgba(236, 72, 153, 0.55);
    pointer-events: none;
    animation: comboPop 750ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
  }

  @keyframes comboPop {
    0% { opacity: 0; transform: translate(-50%, -30%) scale(0.6); }
    25% { opacity: 1; transform: translate(-50%, -50%) scale(1.08); }
    100% { opacity: 0; transform: translate(-50%, -85%) scale(1); }
  }

  .piece-tray {
    width: min(100%, 390px);
    height: 112px;
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;
  }

  .tray-slot {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 14px;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 8px;
  }

  .piece-preview {
    display: grid;
    grid-template-rows: repeat(var(--r), 18px);
    grid-template-columns: repeat(var(--c), 18px);
    gap: 3px;
    cursor: grab;
  }

  .piece-preview.hidden {
    opacity: 0.15;
  }

  .p-mini {
    width: 18px;
    height: 18px;
    border-radius: 4px;
  }

  .p-mini.on {
    box-shadow: inset 0 1.5px 0 rgba(255, 255, 255, 0.35);
  }

  .drag-piece {
    position: fixed;
    top: 0;
    left: 0;
    pointer-events: none;
    z-index: 95;
    display: grid;
    grid-template-rows: repeat(var(--r), 34px);
    grid-template-columns: repeat(var(--c), 34px);
    gap: 4px;
    filter: drop-shadow(0 12px 24px rgba(0, 0, 0, 0.6));
    will-change: transform;
  }

  .p-drag {
    width: 34px;
    height: 34px;
    border-radius: 6px;
  }

  .p-drag.on {
    box-shadow: inset 0 2px 0 rgba(255, 255, 255, 0.4);
  }

  .over-mask {
    position: absolute;
    inset: 0;
    border-radius: 16px;
    background: rgba(5, 7, 14, 0.82);
    backdrop-filter: blur(5px);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
  }

  .over-mask h2 {
    margin: 0;
    font-size: 24px;
  }

  .over-mask p {
    margin: 0;
    color: var(--text-muted);
  }
</style>
