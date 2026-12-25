<script lang="ts">
  import { onMount } from 'svelte';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    onScoreRecord?: (score: number, won: boolean) => void;
  }

  let { onScoreRecord }: Props = $props();

  const COLS = 10;
  const ROWS = 20;

  interface TetroDef {
    color: string;
    cells: [number, number][];
  }

  const PIECES: TetroDef[] = [
    { color: '#22d3ee', cells: [[1, 0], [1, 1], [1, 2], [1, 3]] }, // I
    { color: '#facc15', cells: [[0, 1], [0, 2], [1, 1], [1, 2]] }, // O
    { color: '#a855f7', cells: [[0, 1], [1, 0], [1, 1], [1, 2]] }, // T
    { color: '#22c55e', cells: [[0, 1], [0, 2], [1, 0], [1, 1]] }, // S
    { color: '#ef4444', cells: [[0, 0], [0, 1], [1, 1], [1, 2]] }, // Z
    { color: '#3b82f6', cells: [[0, 0], [1, 0], [1, 1], [1, 2]] }, // J
    { color: '#f97316', cells: [[0, 2], [1, 0], [1, 1], [1, 2]] }  // L
  ];

  let grid = $state<(string | null)[]>(Array(ROWS * COLS).fill(null));
  let curPiece = $state<{ cells: [number, number][]; color: string; r: number; c: number; kind: number } | null>(null);
  let nextKind = $state(0);
  let holdKind = $state<number | null>(null);
  let canHold = $state(true);
  let score = $state(0);
  let bestScore = $state(0);
  let lines = $state(0);
  let level = $state(1);
  let gameOver = $state(false);
  let paused = $state(false);

  let bag: number[] = [];
  function drawKind(): number {
    if (bag.length === 0) {
      bag = [0, 1, 2, 3, 4, 5, 6];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
    }
    return bag.pop()!;
  }

  function fits(cells: [number, number][], r0: number, c0: number, g = grid): boolean {
    for (const [dr, dc] of cells) {
      const r = r0 + dr;
      const c = c0 + dc;
      if (c < 0 || c >= COLS || r >= ROWS) return false;
      if (r >= 0 && g[r * COLS + c] !== null) return false;
    }
    return true;
  }

  function spawn(kind?: number) {
    const k = kind ?? nextKind;
    if (kind === undefined) nextKind = drawKind();
    const def = PIECES[k];
    const p = { cells: def.cells.map(([r, c]) => [r, c] as [number, number]), color: def.color, r: 0, c: 3, kind: k };
    if (!fits(p.cells, p.r, p.c)) {
      gameOver = true;
      haptics.illegal();
      sound.illegal();
      onScoreRecord?.(score, lines >= 40);
      return;
    }
    curPiece = p;
    canHold = true;
  }

  function startNew() {
    bag = [];
    grid = Array(ROWS * COLS).fill(null);
    score = 0;
    lines = 0;
    level = 1;
    holdKind = null;
    canHold = true;
    gameOver = false;
    paused = false;
    nextKind = drawKind();
    spawn(drawKind());
  }

  let ghostRow = $derived.by(() => {
    if (!curPiece) return 0;
    let gr = curPiece.r;
    while (fits(curPiece.cells, gr + 1, curPiece.c)) gr++;
    return gr;
  });

  function moveH(dc: number) {
    if (!curPiece || gameOver || paused) return;
    if (fits(curPiece.cells, curPiece.r, curPiece.c + dc)) {
      curPiece = { ...curPiece, c: curPiece.c + dc };
      haptics.tap();
    }
  }

  function rotateCW() {
    if (!curPiece || gameOver || paused) return;
    const rotated = curPiece.cells.map(([r, c]) => [c, 3 - r] as [number, number]);
    for (const kick of [0, -1, 1, -2, 2]) {
      if (fits(rotated, curPiece.r, curPiece.c + kick)) {
        curPiece = { ...curPiece, cells: rotated, c: curPiece.c + kick };
        haptics.tap();
        sound.tap();
        return;
      }
    }
  }

  function lockPiece() {
    if (!curPiece) return;
    const next = grid.slice();
    for (const [dr, dc] of curPiece.cells) {
      const r = curPiece.r + dr;
      const c = curPiece.c + dc;
      if (r >= 0 && r < ROWS) next[r * COLS + c] = curPiece.color;
    }

    // Clear full rows
    let cleared = 0;
    for (let r = ROWS - 1; r >= 0; r--) {
      let full = true;
      for (let c = 0; c < COLS; c++) if (next[r * COLS + c] === null) full = false;
      if (full) {
        cleared++;
        next.splice(r * COLS, COLS);
        next.unshift(...Array(COLS).fill(null));
        r++;
      }
    }

    grid = next;
    if (cleared > 0) {
      const pts = [0, 100, 300, 500, 800][cleared] * level;
      score += pts;
      lines += cleared;
      level = 1 + Math.floor(lines / 10);
      haptics.win();
      sound.chime();
    } else {
      haptics.drop();
      sound.tap();
    }

    if (score > bestScore) {
      bestScore = score;
      try { localStorage.setItem('pocket-tetro-best', String(bestScore)); } catch { /* ignore */ }
    }
    spawn();
  }

  function stepDown() {
    if (!curPiece || gameOver || paused) return;
    if (fits(curPiece.cells, curPiece.r + 1, curPiece.c)) {
      curPiece = { ...curPiece, r: curPiece.r + 1 };
    } else {
      lockPiece();
    }
  }

  function hardDrop() {
    if (!curPiece || gameOver || paused) return;
    const dropDist = ghostRow - curPiece.r;
    score += dropDist * 2;
    curPiece = { ...curPiece, r: ghostRow };
    lockPiece();
  }

  function doHold() {
    if (!curPiece || !canHold || gameOver || paused) return;
    const prevHold = holdKind;
    holdKind = curPiece.kind;
    canHold = false;
    if (prevHold !== null) spawn(prevHold);
    else spawn();
    canHold = false;
    haptics.tap();
  }

  function onKeyDown(e: KeyboardEvent) {
    if (gameOver || paused) return;
    if (e.key === 'ArrowLeft' || e.key === 'a') moveH(-1);
    else if (e.key === 'ArrowRight' || e.key === 'd') moveH(1);
    else if (e.key === 'ArrowUp' || e.key === 'w') rotateCW();
    else if (e.key === 'ArrowDown' || e.key === 's') stepDown();
    else if (e.key === ' ') { e.preventDefault(); hardDrop(); }
    else if (e.key === 'c' || e.key === 'Shift') doHold();
  }

  $effect(() => {
    function onVisibilityChange() {
      if (document.hidden && !gameOver) paused = true;
    }
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  });

  $effect(() => {
    if (gameOver || paused) return;
    const intervalMs = Math.max(120, 680 - (level - 1) * 55);
    const id = setInterval(stepDown, intervalMs);
    return () => clearInterval(id);
  });

  onMount(() => {
    try {
      const saved = Number(localStorage.getItem('pocket-tetro-best') || '0');
      if (Number.isFinite(saved)) bestScore = saved;
    } catch {
      // ignore
    }
    startNew();
  });

  // Render cells merged with active piece & ghost
  let displayCells = $derived.by(() => {
    const out = grid.map((color) => ({ color, ghost: false }));
    if (curPiece) {
      for (const [dr, dc] of curPiece.cells) {
        const gr = ghostRow + dr;
        const gc = curPiece.c + dc;
        if (gr >= 0 && gr < ROWS && out[gr * COLS + gc].color === null) {
          out[gr * COLS + gc] = { color: curPiece.color, ghost: true };
        }
      }
      for (const [dr, dc] of curPiece.cells) {
        const r = curPiece.r + dr;
        const c = curPiece.c + dc;
        if (r >= 0 && r < ROWS) {
          out[r * COLS + c] = { color: curPiece.color, ghost: false };
        }
      }
    }
    return out;
  });
</script>

<svelte:window onkeydown={onKeyDown} />

<div class="tetro-wrap">
  <div class="tetro-hud">
    <div class="t-pill">Score <strong>{score}</strong></div>
    <div class="t-pill">Lv.{level} · {lines}L</div>
    <div class="t-pill muted">Best {bestScore}</div>
    <button class="t-pill" onclick={doHold}>Hold</button>
    {#if !gameOver}
      <button
        class="t-pill pause-btn"
        onclick={() => (paused = !paused)}
        aria-label={paused ? 'Resume game' : 'Pause game'}
      >
        ⏸
      </button>
    {/if}
  </div>

  <div class="tetro-stage">
    <div class="tetro-grid">
      {#each displayCells as cell, idx (idx)}
        <div
          class={['t-cell', cell.color && !cell.ghost && 'filled', cell.ghost && 'ghost']}
          style:background={cell.color ?? undefined}
        ></div>
      {/each}
    </div>

    {#if paused && !gameOver}
      <div class="over-mask">
        <div class="gameover-card">
          <h2>Paused</h2>
          <div class="pause-actions">
            <button class="pill-btn primary" onclick={() => (paused = false)}>▶ Resume</button>
            <button class="pill-btn" onclick={startNew}>↻ Restart</button>
          </div>
        </div>
      </div>
    {/if}

    {#if gameOver}
      <div class="over-mask">
        <h2>Topped Out!</h2>
        <p>Score <strong>{score}</strong> · {lines} Lines</p>
        <button class="pill-btn primary" onclick={startNew}>Play Again</button>
      </div>
    {/if}
  </div>

  <div class="tetro-pad">
    <button class="pad-btn" onclick={() => moveH(-1)} aria-label="Move Left">◀</button>
    <button class="pad-btn" onclick={stepDown} aria-label="Soft Drop">▼</button>
    <button class="pad-btn" onclick={() => moveH(1)} aria-label="Move Right">▶</button>
    <button class="pad-btn accent" onclick={rotateCW} aria-label="Rotate">↻</button>
    <button class="pad-btn primary" onclick={hardDrop} aria-label="Hard Drop">⤓</button>
  </div>
</div>

<style>
  .tetro-wrap {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    padding: 8px 10px 10px;
    gap: 8px;
    touch-action: manipulation;
  }

  .tetro-hud {
    width: min(100%, 380px);
    display: flex;
    justify-content: center;
    gap: 6px;
  }

  .t-pill {
    padding: 5px 10px;
    border-radius: 10px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    font-size: 12px;
  }

  .t-pill.muted { color: var(--text-muted); }

  .tetro-stage {
    position: relative;
    flex: 1;
    min-height: 0;
    aspect-ratio: 1 / 2;
    max-width: 100%;
    background: var(--surface);
    border: 2px solid var(--border);
    border-radius: 12px;
    padding: 4px;
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
  }

  .tetro-grid {
    width: 100%;
    height: 100%;
    display: grid;
    grid-template-columns: repeat(10, 1fr);
    grid-template-rows: repeat(20, 1fr);
    gap: 1.5px;
  }

  .t-cell {
    border-radius: 3px;
    background: rgba(255, 255, 255, 0.03);
  }

  .t-cell.filled {
    box-shadow: inset 0 2px 0 rgba(255, 255, 255, 0.38);
  }

  .t-cell.ghost {
    opacity: 0.24;
  }

  .tetro-pad {
    width: min(100%, 380px);
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 6px;
    flex-shrink: 0;
  }

  .pad-btn {
    height: 52px;
    border-radius: 12px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    font-size: 20px;
    font-weight: 800;
    transition: transform 80ms ease;
  }

  .pad-btn:active { transform: scale(0.92); }
  .pad-btn.accent { background: rgba(168, 85, 247, 0.28); border-color: #a855f7; color: #e9d5ff; }
  .pad-btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; }

  .over-mask {
    position: absolute;
    inset: 0;
    border-radius: 12px;
    background: rgba(5, 7, 14, 0.82);
    backdrop-filter: blur(5px);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
  }

  .over-mask h2 { margin: 0; font-size: 22px; }
  .over-mask p { margin: 0; color: var(--text-muted); font-size: 13px; }

  .pause-btn {
    cursor: pointer;
    color: var(--text);
  }

  .gameover-card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 18px;
    padding: 18px 16px;
    width: calc(100% - 24px);
    max-width: 240px;
    text-align: center;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .pause-actions {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
</style>
