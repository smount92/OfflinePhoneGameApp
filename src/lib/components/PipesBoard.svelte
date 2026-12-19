<script lang="ts">
  import {
    isFlowConnected,
    PIPE_COLORS,
    type PipesMove,
    type PipesState
  } from '../puzzles/pipes';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    board: PipesState;
    onMove: (move: PipesMove) => void;
  }

  let { board, onMove }: Props = $props();

  let size = $derived(board.puzzle.size);
  let drawingColor = $state<number | null>(null);
  let draftPath = $state<number[]>([]);
  let gridEl: HTMLDivElement | undefined = $state();

  let activePaths = $derived.by(() => {
    const merged: Record<number, number[]> = { ...board.paths };
    if (drawingColor !== null) {
      merged[drawingColor] = draftPath;
    }
    return merged;
  });

  let connectedCount = $derived(
    board.puzzle.pairs.filter((p) => isFlowConnected(p, activePaths[p.colorIdx])).length
  );

  let fillPct = $derived.by(() => {
    const used = new Set<number>();
    for (const p of Object.values(activePaths)) {
      for (const idx of p ?? []) used.add(idx);
    }
    return Math.round((used.size / (size * size)) * 100);
  });

  function isAdjacent(a: number, b: number): boolean {
    const ar = Math.floor(a / size);
    const ac = a % size;
    const br = Math.floor(b / size);
    const bc = b % size;
    return Math.abs(ar - br) + Math.abs(ac - bc) === 1;
  }

  function cellAtPointer(clientX: number, clientY: number): number | null {
    if (!gridEl) return null;
    const rect = gridEl.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    if (x < 0 || y < 0 || x >= rect.width || y >= rect.height) return null;
    const c = Math.floor((x / rect.width) * size);
    const r = Math.floor((y / rect.height) * size);
    if (r < 0 || r >= size || c < 0 || c >= size) return null;
    return r * size + c;
  }

  function handlePointerDown(e: PointerEvent) {
    const idx = cellAtPointer(e.clientX, e.clientY);
    if (idx === null) return;

    const epColor = board.puzzle.endpoints[idx];
    if (epColor !== -1) {
      drawingColor = epColor;
      draftPath = [idx];
      haptics.pickup();
      sound.tap();
      return;
    }

    // Or resume drawing from an existing path cell
    for (const [key, path] of Object.entries(board.paths)) {
      const pos = path.indexOf(idx);
      if (pos !== -1) {
        drawingColor = Number(key);
        draftPath = path.slice(0, pos + 1);
        haptics.pickup();
        return;
      }
    }
  }

  function handlePointerMove(e: PointerEvent) {
    if (drawingColor === null || draftPath.length === 0) return;
    const idx = cellAtPointer(e.clientX, e.clientY);
    if (idx === null) return;

    const last = draftPath[draftPath.length - 1];
    if (idx === last) return;

    // Backtrack if moving onto previous cell in draftPath
    const backPos = draftPath.indexOf(idx);
    if (backPos !== -1) {
      draftPath = draftPath.slice(0, backPos + 1);
      haptics.tap();
      return;
    }

    // Cannot pass through another color's endpoint
    const ep = board.puzzle.endpoints[idx];
    if (ep !== -1 && ep !== drawingColor) return;

    // Stop extending if we already reached the matching endpoint
    const pair = board.puzzle.pairs.find((p) => p.colorIdx === drawingColor);
    if (pair && isFlowConnected(pair, draftPath)) return;

    if (isAdjacent(last, idx)) {
      draftPath = [...draftPath, idx];
      haptics.tap();
      if (pair && isFlowConnected(pair, draftPath)) {
        sound.chime();
        haptics.drop();
      }
    }
  }

  function handlePointerUp() {
    if (drawingColor === null) return;
    const colorIdx = drawingColor;
    const path = draftPath.slice();
    drawingColor = null;
    draftPath = [];
    onMove({ type: 'set-path', colorIdx, path });
  }

  function pathPoints(path: number[]): string {
    return path
      .map((idx) => {
        const r = Math.floor(idx / size);
        const c = idx % size;
        const x = ((c + 0.5) / size) * 100;
        const y = ((r + 0.5) / size) * 100;
        return `${x},${y}`;
      })
      .join(' ');
  }
</script>

<svelte:window onpointermove={handlePointerMove} onpointerup={handlePointerUp} onpointercancel={handlePointerUp} />

<div class="pipes-wrap">
  <div class="pipes-hud">
    <div class="p-pill">Flows <strong>{connectedCount}/{board.puzzle.pairs.length}</strong></div>
    <div class="p-pill">Grid <strong>{fillPct}%</strong></div>
  </div>

  <div
    class="pipes-board"
    style:--size={size}
    bind:this={gridEl}
    onpointerdown={handlePointerDown}
    role="application"
    aria-label="Neon Pipes grid"
  >
    {#each Array(size * size) as _, idx (idx)}
      <div class="p-cell"></div>
    {/each}

    <svg class="pipes-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
      {#each board.puzzle.pairs as pair (pair.colorIdx)}
        {@const path = activePaths[pair.colorIdx]}
        {@const color = PIPE_COLORS[pair.colorIdx % PIPE_COLORS.length]}
        {#if path && path.length >= 2}
          <polyline
            points={pathPoints(path)}
            fill="none"
            stroke={color}
            stroke-width={Math.max(4.5, 36 / size)}
            stroke-linecap="round"
            stroke-linejoin="round"
            opacity="0.9"
          />
        {/if}
        {#each [pair.start, pair.end] as ep (ep)}
          {@const r = Math.floor(ep / size)}
          {@const c = ep % size}
          <circle
            cx={((c + 0.5) / size) * 100}
            cy={((r + 0.5) / size) * 100}
            r={Math.max(3.6, 30 / size)}
            fill={color}
            stroke="#ffffff"
            stroke-width="0.9"
          />
        {/each}
      {/each}
    </svg>
  </div>

  <p class="pipes-tip">Connect every matching color pair and fill 100% of the board</p>
</div>

<style>
  .pipes-wrap {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 12px;
    gap: 14px;
    touch-action: none;
  }

  .pipes-hud {
    display: flex;
    gap: 10px;
  }

  .p-pill {
    padding: 6px 14px;
    border-radius: 10px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    font-size: 13px;
  }

  .pipes-board {
    position: relative;
    width: min(100%, 400px, 58vh);
    aspect-ratio: 1;
    display: grid;
    grid-template-columns: repeat(var(--size), 1fr);
    grid-template-rows: repeat(var(--size), 1fr);
    background: var(--surface);
    border: 2px solid var(--border);
    border-radius: 14px;
    overflow: hidden;
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45);
  }

  .p-cell {
    border-right: 1px solid var(--cell-border);
    border-bottom: 1px solid var(--cell-border);
  }

  .pipes-svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }

  .pipes-tip {
    margin: 0;
    font-size: 12px;
    color: var(--text-muted);
    text-align: center;
  }
</style>
