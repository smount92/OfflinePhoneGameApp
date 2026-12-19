<script lang="ts">
  import {
    getCompletedClues,
    getNonogramMistakes,
    type CellMark,
    type NonogramMove,
    type NonogramState
  } from '../puzzles/nonogram';
  import type { NonogramRules } from '../core/types';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    board: NonogramState;
    rules: NonogramRules;
    hintLine: { axis: 'row' | 'col'; index: number } | null;
    onMove: (move: NonogramMove) => void;
  }

  let { board, rules, hintLine, onMove }: Props = $props();

  let tool: 'fill' | 'cross' = $state('fill');
  let zoom = $state(1);
  let viewportW = $state(390);
  let showRequestedMistakes = $state(false);
  let scrollEl: HTMLDivElement | undefined = $state();

  $effect(() => {
    if (!scrollEl) return;
    const ro = new ResizeObserver((entries) => {
      for (const e of entries) {
        viewportW = e.contentRect.width;
      }
    });
    ro.observe(scrollEl);
    return () => ro.disconnect();
  });

  // Active crosshair row/col & floating drag run-length counter
  let activeRow = $state<number | null>(null);
  let activeCol = $state<number | null>(null);
  let dragBadge = $state<{ x: number; y: number; count: number; mark: CellMark } | null>(null);

  $effect(() => {
    void board.puzzle.size;
    zoom = 1;
    showRequestedMistakes = false;
  });

  let size = $derived(board.puzzle.size);
  let maxRowClues = $derived(Math.max(...board.puzzle.rowClues.map((c) => c.length)));
  let maxColClues = $derived(Math.max(...board.puzzle.colClues.map((c) => c.length)));
  let rowClueW = $derived(Math.max(44, Math.min(126, maxRowClues * (size >= 20 ? 15 : 17) + 12)));
  let colClueH = $derived(Math.max(44, Math.min(126, maxColClues * (size >= 20 ? 15 : 17) + 10)));
  let baseCellPx = $derived.by(() => {
    const avail = Math.max(160, viewportW - rowClueW - 10);
    const fit = Math.floor(avail / size);
    if (size <= 5) return Math.min(54, Math.max(36, fit));
    if (size <= 10) return Math.min(36, Math.max(26, fit));
    if (size <= 15) return Math.min(26, Math.max(20, fit));
    return size <= 20 ? 19 : 17;
  });
  let cellPx = $derived(Math.round(baseCellPx * zoom));

  let rowCompleted = $derived.by(() => {
    const out: boolean[][] = [];
    const line = new Uint8Array(size);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) line[c] = board.grid[r * size + c];
      out.push(getCompletedClues(line, board.puzzle.rowClues[r]));
    }
    return out;
  });

  let colCompleted = $derived.by(() => {
    const out: boolean[][] = [];
    const line = new Uint8Array(size);
    for (let c = 0; c < size; c++) {
      for (let r = 0; r < size; r++) line[r] = board.grid[r * size + c];
      out.push(getCompletedClues(line, board.puzzle.colClues[c]));
    }
    return out;
  });

  let mistakes = $derived(
    rules.mistakeCheck === 'immediate' ||
      (rules.mistakeCheck === 'on-request' && showRequestedMistakes)
      ? getNonogramMistakes(board)
      : new Set<number>()
  );

  let strokePreview = $state<Map<number, CellMark>>(new Map());
  let strokeSession: {
    pointerId: number;
    startR: number;
    startC: number;
    initialVal: CellMark;
    targetVal: CellMark;
    axis: 'none' | 'row' | 'col';
    longPressTimer: ReturnType<typeof setTimeout> | null;
    moved: boolean;
  } | null = null;

  const activePointers = new Map<number, { x: number; y: number }>();
  let pinchStartDist = 0;
  let pinchStartZoom = 1;
  let lastMidX = 0;
  let lastMidY = 0;

  function getCellDisplay(idx: number): CellMark {
    const prev = strokePreview.get(idx);
    return prev !== undefined ? prev : (board.grid[idx] as CellMark);
  }

  function handleBoardPointerDown(e: PointerEvent) {
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.size === 2) {
      cancelStroke();
      const pts = [...activePointers.values()];
      pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchStartZoom = zoom;
      lastMidX = (pts[0].x + pts[1].x) / 2;
      lastMidY = (pts[0].y + pts[1].y) / 2;
      return;
    }

    if (activePointers.size !== 1) return;
    const cellEl = (e.target as HTMLElement).closest<HTMLElement>('[data-rc]');
    if (!cellEl) return;

    const [r, c] = cellEl.dataset.rc!.split(',').map(Number);
    activeRow = r;
    activeCol = c;
    const idx = r * size + c;
    const initialVal = board.grid[idx] as CellMark;
    const primaryMark: CellMark = tool === 'fill' ? 1 : 2;
    const targetVal: CellMark = initialVal === primaryMark ? 0 : primaryMark;

    const nextPreview = new Map<number, CellMark>();
    nextPreview.set(idx, targetVal);
    strokePreview = nextPreview;

    const timer = setTimeout(() => {
      if (strokeSession && !strokeSession.moved) {
        const altMark: CellMark = tool === 'fill' ? 2 : 1;
        const altTarget: CellMark = initialVal === altMark ? 0 : altMark;
        strokeSession.targetVal = altTarget;
        const m = new Map<number, CellMark>();
        m.set(idx, altTarget);
        strokePreview = m;
        haptics.drop();
        sound.tap();
      }
    }, 320);

    strokeSession = {
      pointerId: e.pointerId,
      startR: r,
      startC: c,
      initialVal,
      targetVal,
      axis: 'none',
      longPressTimer: timer,
      moved: false
    };
  }

  function handleBoardPointerMove(e: PointerEvent) {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.size === 2 && scrollEl) {
      const pts = [...activePointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (pinchStartDist > 10) {
        zoom = Math.max(0.75, Math.min(2.6, pinchStartZoom * (dist / pinchStartDist)));
      }
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      scrollEl.scrollLeft -= midX - lastMidX;
      scrollEl.scrollTop -= midY - lastMidY;
      lastMidX = midX;
      lastMidY = midY;
      return;
    }

    if (!strokeSession || strokeSession.pointerId !== e.pointerId) return;
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-rc]');
    if (!el) return;

    const [r, c] = el.dataset.rc!.split(',').map(Number);
    if (r === strokeSession.startR && c === strokeSession.startC) return;

    if (!strokeSession.moved) {
      strokeSession.moved = true;
      if (strokeSession.longPressTimer) {
        clearTimeout(strokeSession.longPressTimer);
        strokeSession.longPressTimer = null;
      }
    }

    if (strokeSession.axis === 'none') {
      const dr = Math.abs(r - strokeSession.startR);
      const dc = Math.abs(c - strokeSession.startC);
      strokeSession.axis = dr >= dc ? 'col' : 'row';
    }

    const lockedR = strokeSession.axis === 'row' ? strokeSession.startR : r;
    const lockedC = strokeSession.axis === 'col' ? strokeSession.startC : c;
    activeRow = lockedR;
    activeCol = lockedC;

    const prevSize = strokePreview.size;
    const nextPreview = new Map(strokePreview);
    let spanCount = 1;
    if (strokeSession.axis === 'row') {
      const minC = Math.min(strokeSession.startC, lockedC);
      const maxC = Math.max(strokeSession.startC, lockedC);
      spanCount = maxC - minC + 1;
      for (let cc = minC; cc <= maxC; cc++) {
        const idx = lockedR * size + cc;
        if (board.grid[idx] === strokeSession.initialVal) {
          nextPreview.set(idx, strokeSession.targetVal);
        }
      }
    } else {
      const minR = Math.min(strokeSession.startR, lockedR);
      const maxR = Math.max(strokeSession.startR, lockedR);
      spanCount = maxR - minR + 1;
      for (let rr = minR; rr <= maxR; rr++) {
        const idx = rr * size + lockedC;
        if (board.grid[idx] === strokeSession.initialVal) {
          nextPreview.set(idx, strokeSession.targetVal);
        }
      }
    }
    strokePreview = nextPreview;
    if (nextPreview.size > prevSize) {
      haptics.tap();
    }
    dragBadge = {
      x: e.clientX,
      y: e.clientY - 46,
      count: spanCount,
      mark: strokeSession.targetVal
    };
  }

  function cancelStroke() {
    if (strokeSession?.longPressTimer) clearTimeout(strokeSession.longPressTimer);
    strokeSession = null;
    strokePreview = new Map();
    activeRow = null;
    activeCol = null;
    dragBadge = null;
  }

  function handleBoardPointerUp(e: PointerEvent) {
    activePointers.delete(e.pointerId);
    if (!strokeSession || strokeSession.pointerId !== e.pointerId) return;
    if (strokeSession.longPressTimer) clearTimeout(strokeSession.longPressTimer);

    const changes: { index: number; value: CellMark }[] = [];
    for (const [index, value] of strokePreview.entries()) {
      if (board.grid[index] !== value) {
        changes.push({ index, value });
      }
    }
    strokeSession = null;
    strokePreview = new Map();
    activeRow = null;
    activeCol = null;
    dragBadge = null;

    if (changes.length > 0) {
      haptics.tap();
      sound.tap();
      onMove({ type: 'stroke', changes });
    }
  }
</script>

<div class="nono-wrap">
  <div
    class="nono-viewport"
    bind:this={scrollEl}
    onpointerdown={handleBoardPointerDown}
    onpointermove={handleBoardPointerMove}
    onpointerup={handleBoardPointerUp}
    onpointercancel={handleBoardPointerUp}
  >
    <div
      class="nono-table"
      style:--cell={`${cellPx}px`}
      style:--row-clue-w={`${rowClueW}px`}
      style:--col-clue-h={`${colClueH}px`}
      style:--size={size}
    >
      <div class="corner-cell">
        {#if zoom !== 1}
          <button class="zoom-reset" onclick={() => (zoom = 1)}>1×</button>
        {:else}
          <span class="size-tag">{size}×{size}</span>
        {/if}
      </div>

      <div class="col-clues-row">
        {#each board.puzzle.colClues as clues, c (c)}
          <div
            class={[
              'col-clue',
              (c + 1) % 5 === 0 && c !== size - 1 && 'bold-r',
              activeCol === c && 'active-axis',
              hintLine?.axis === 'col' && hintLine.index === c && 'hint-axis'
            ]}
          >
            {#each clues as num, i (i)}
              <span class={[colCompleted[c]?.[i] && 'dim']}>{num}</span>
            {/each}
          </div>
        {/each}
      </div>

      <div class="row-clues-col">
        {#each board.puzzle.rowClues as clues, r (r)}
          <div
            class={[
              'row-clue',
              (r + 1) % 5 === 0 && r !== size - 1 && 'bold-b',
              activeRow === r && 'active-axis',
              hintLine?.axis === 'row' && hintLine.index === r && 'hint-axis'
            ]}
          >
            {#each clues as num, i (i)}
              <span class={[rowCompleted[r]?.[i] && 'dim']}>{num}</span>
            {/each}
          </div>
        {/each}
      </div>

      <div class="nono-grid">
        {#each Array(size * size) as _, idx (idx)}
          {@const r = Math.floor(idx / size)}
          {@const c = idx % size}
          {@const mark = getCellDisplay(idx)}
          <div
            class={[
              'n-cell',
              mark === 1 && 'filled',
              mark === 2 && 'crossed',
              mistakes.has(idx) && 'mistake',
              (activeRow === r || activeCol === c) && mark === 0 && 'crosshair',
              (c + 1) % 5 === 0 && c !== size - 1 && 'bold-r',
              (r + 1) % 5 === 0 && r !== size - 1 && 'bold-b',
              ((hintLine?.axis === 'row' && hintLine.index === r) ||
                (hintLine?.axis === 'col' && hintLine.index === c)) &&
                'hint-cell'
            ]}
            data-rc={`${r},${c}`}
          >
            {#if mark === 2}
              <span class="cross-mark">×</span>
            {/if}
          </div>
        {/each}
      </div>
    </div>
  </div>

  {#if dragBadge && dragBadge.count > 1}
    <div
      class="drag-counter"
      style:transform={`translate3d(${dragBadge.x}px, ${dragBadge.y}px, 0) translate(-50%, -100%)`}
    >
      {dragBadge.mark === 1 ? '■' : dragBadge.mark === 2 ? '×' : '⌫'} {dragBadge.count}
    </div>
  {/if}

  <div class="nono-controls">
    <div class="mode-toggle">
      <button
        class={['mode-btn', tool === 'fill' && 'active']}
        onclick={() => { tool = 'fill'; haptics.tap(); }}
      >
        ■ Fill
      </button>
      <button
        class={['mode-btn', tool === 'cross' && 'active']}
        onclick={() => { tool = 'cross'; haptics.tap(); }}
      >
        × Cross
      </button>
    </div>

    {#if size >= 15}
      <div class="zoom-btns">
        <button class="z-btn" onclick={() => (zoom = Math.max(0.75, +(zoom - 0.25).toFixed(2)))}>−</button>
        <button class="z-btn" onclick={() => (zoom = Math.min(2.5, +(zoom + 0.25).toFixed(2)))}>＋</button>
      </div>
    {/if}

    {#if rules.mistakeCheck === 'on-request'}
      <button
        class="pill-btn"
        onclick={() => { showRequestedMistakes = !showRequestedMistakes; haptics.tap(); }}
      >
        ✓ Check
      </button>
    {/if}
  </div>
</div>

<style>
  .nono-wrap {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    padding: 6px;
    gap: 8px;
    position: relative;
  }

  .nono-viewport {
    flex: 1;
    min-height: 0;
    overflow: auto;
    display: flex;
    align-items: safe center;
    justify-content: safe center;
    touch-action: none;
    border-radius: 10px;
    background: var(--bg);
  }

  .nono-table {
    display: grid;
    grid-template-columns: var(--row-clue-w) calc(var(--size) * var(--cell));
    grid-template-rows: var(--col-clue-h) calc(var(--size) * var(--cell));
    position: relative;
  }

  .corner-cell {
    position: sticky;
    top: 0;
    left: 0;
    z-index: 30;
    background: var(--bg);
    border-right: 2px solid var(--cell-bold);
    border-bottom: 2px solid var(--cell-bold);
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .size-tag {
    font-size: 11px;
    color: var(--text-muted);
    font-weight: 600;
  }

  .zoom-reset {
    font-size: 12px;
    font-weight: 700;
    padding: 4px 8px;
    border-radius: 6px;
    background: var(--surface-2);
    border: 1px solid var(--border);
  }

  .col-clues-row {
    position: sticky;
    top: 0;
    z-index: 20;
    display: grid;
    grid-template-columns: repeat(var(--size), var(--cell));
    background: var(--surface);
    border-bottom: 2px solid var(--cell-bold);
  }

  .col-clue {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-end;
    gap: 1px;
    padding-bottom: 3px;
    font-size: clamp(10px, 2.4vw, 13px);
    font-weight: 700;
    line-height: 1.05;
    border-right: 1px solid var(--cell-border);
    transition: background 90ms ease;
  }

  .row-clues-col {
    position: sticky;
    left: 0;
    z-index: 20;
    display: grid;
    grid-template-rows: repeat(var(--size), var(--cell));
    background: var(--surface);
    border-right: 2px solid var(--cell-bold);
  }

  .row-clue {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 4px;
    padding-right: 5px;
    font-size: clamp(10px, 2.4vw, 13px);
    font-weight: 700;
    line-height: 1;
    border-bottom: 1px solid var(--cell-border);
    transition: background 90ms ease;
  }

  .active-axis {
    background: var(--accent-soft);
    color: var(--accent);
  }

  .dim {
    opacity: 0.28;
    text-decoration: line-through;
  }

  .hint-axis {
    background: rgba(245, 158, 11, 0.22);
    color: var(--warning);
  }

  .nono-grid {
    display: grid;
    grid-template-columns: repeat(var(--size), var(--cell));
    grid-template-rows: repeat(var(--size), var(--cell));
    background: var(--cell-bg);
  }

  .n-cell {
    width: var(--cell);
    height: var(--cell);
    border-right: 1px solid var(--cell-border);
    border-bottom: 1px solid var(--cell-border);
    display: flex;
    align-items: center;
    justify-content: center;
    position: relative;
  }

  .n-cell.crosshair {
    background: rgba(59, 130, 246, 0.08);
  }

  .n-cell.filled {
    background: var(--text);
    animation: cellFillPop 120ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  @keyframes cellFillPop {
    0% {
      transform: scale(0.72);
    }
    100% {
      transform: scale(1);
    }
  }

  .n-cell.mistake {
    box-shadow: inset 0 0 0 2px var(--danger);
  }

  .n-cell.hint-cell:not(.filled) {
    background: rgba(245, 158, 11, 0.12);
  }

  .cross-mark {
    color: var(--text-muted);
    font-size: calc(var(--cell) * 0.65);
    line-height: 1;
    font-weight: 600;
  }

  .bold-r {
    border-right: 2px solid var(--cell-bold);
  }

  .bold-b {
    border-bottom: 2px solid var(--cell-bold);
  }

  .drag-counter {
    position: fixed;
    top: 0;
    left: 0;
    z-index: 95;
    pointer-events: none;
    background: var(--accent);
    color: #fff;
    font-size: 14px;
    font-weight: 800;
    padding: 5px 11px;
    border-radius: 999px;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45);
    will-change: transform;
  }

  .nono-controls {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    flex-shrink: 0;
  }

  .mode-toggle {
    display: flex;
    background: var(--surface-2);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 3px;
    gap: 3px;
  }

  .mode-btn {
    padding: 8px 18px;
    border-radius: 9px;
    font-size: 14px;
    font-weight: 700;
    color: var(--text-muted);
    transition: background 120ms ease, color 120ms ease;
  }

  .mode-btn.active {
    background: var(--accent);
    color: #fff;
  }

  .zoom-btns {
    display: flex;
    gap: 4px;
  }

  .z-btn {
    width: 38px;
    height: 38px;
    border-radius: 10px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    font-size: 18px;
    font-weight: 700;
  }
</style>
