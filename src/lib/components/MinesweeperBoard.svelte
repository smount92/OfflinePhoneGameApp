<script lang="ts">
  import type { MinesweeperMove, MinesweeperState } from '../puzzles/minesweeper';
  import type { MinesweeperRules } from '../core/types';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    board: MinesweeperState;
    rules: MinesweeperRules;
    hintCell: number | null;
    onMove: (move: MinesweeperMove) => void;
    onUndoLastTap: () => void;
  }

  let { board, rules, hintCell, onMove, onUndoLastTap }: Props = $props();

  let zoom = $state(1);
  let flagModeOverride = $state<boolean | null>(null);
  let viewportW = $state(390);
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

  let tapFlags = $derived(flagModeOverride !== null ? flagModeOverride : rules.swapTapFlag);

  // Cascading radial flood-reveal animation delays
  let revealWave = $state<Map<number, number>>(new Map());
  let lastTapCoord: { r: number; c: number } | null = null;
  let prevRevealed: Uint8Array | null = null;

  $effect(() => {
    void board.rows;
    void board.cols;
    zoom = 1;
  });

  $effect(() => {
    const rev = board.revealed;
    if (prevRevealed && prevRevealed.length === rev.length) {
      const originR = lastTapCoord?.r ?? 0;
      const originC = lastTapCoord?.c ?? 0;
      const nextWave = new Map<number, number>();
      for (let i = 0; i < rev.length; i++) {
        if (rev[i] === 1 && prevRevealed[i] === 0) {
          const r = Math.floor(i / board.cols);
          const c = i % board.cols;
          const dist = Math.hypot(r - originR, c - originC);
          nextWave.set(i, Math.min(260, Math.round(dist * 22)));
        }
      }
      if (nextWave.size > 1) {
        revealWave = nextWave;
        setTimeout(() => {
          revealWave = new Map();
        }, 420);
      }
    }
    prevRevealed = new Uint8Array(rev);
  });

  let flagsUsed = $derived.by(() => {
    let n = 0;
    for (let i = 0; i < board.flagged.length; i++) n += board.flagged[i];
    return n;
  });

  let remainingMines = $derived(board.mineCount - flagsUsed);
  let baseCellPx = $derived.by(() => {
    const avail = Math.max(260, viewportW - 14 - (board.cols - 1) * 2);
    const fit = Math.floor(avail / board.cols);
    return Math.max(17, Math.min(40, fit));
  });
  let cellPx = $derived(Math.round(baseCellPx * zoom));

  const NUM_COLORS = [
    '',
    '#3b82f6',
    '#22c55e',
    '#ef4444',
    '#a855f7',
    '#f97316',
    '#06b6d4',
    '#e2e8f0',
    '#94a3b8'
  ];

  const activePointers = new Map<number, { x: number; y: number }>();
  let pinchStartDist = 0;
  let pinchStartZoom = 1;
  let lastMidX = 0;
  let lastMidY = 0;

  let pressSession: {
    pointerId: number;
    r: number;
    c: number;
    startX: number;
    startY: number;
    timer: ReturnType<typeof setTimeout> | null;
    firedLong: boolean;
    cancelled: boolean;
  } | null = null;

  function triggerAction(r: number, c: number, isLong: boolean) {
    if (board.status !== 'playing') return;
    const idx = r * board.cols + c;
    lastTapCoord = { r, c };

    if (board.revealed[idx]) {
      if (board.adjacent[idx] > 0) {
        haptics.tap();
        sound.tap();
        onMove({ type: 'chord', r, c });
      }
      return;
    }

    const doFlag = tapFlags ? !isLong : isLong;
    if (doFlag) {
      haptics.pickup();
      sound.tap();
      onMove({ type: 'flag', r, c });
    } else {
      haptics.tap();
      sound.tap();
      onMove({ type: 'reveal', r, c });
    }
  }

  function handlePointerDown(e: PointerEvent) {
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.size === 2) {
      if (pressSession?.timer) clearTimeout(pressSession.timer);
      pressSession = null;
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

    if (e.pointerType === 'mouse' && e.button === 2) {
      triggerAction(r, c, true);
      return;
    }

    const timer = setTimeout(() => {
      if (pressSession && !pressSession.cancelled) {
        pressSession.firedLong = true;
        triggerAction(r, c, true);
      }
    }, 300);

    pressSession = {
      pointerId: e.pointerId,
      r,
      c,
      startX: e.clientX,
      startY: e.clientY,
      timer,
      firedLong: false,
      cancelled: false
    };
  }

  function handlePointerMove(e: PointerEvent) {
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

    if (pressSession && pressSession.pointerId === e.pointerId) {
      if (Math.hypot(e.clientX - pressSession.startX, e.clientY - pressSession.startY) > 10) {
        pressSession.cancelled = true;
        if (pressSession.timer) clearTimeout(pressSession.timer);
      }
    }
  }

  function handlePointerUp(e: PointerEvent) {
    activePointers.delete(e.pointerId);
    if (!pressSession || pressSession.pointerId !== e.pointerId) return;
    if (pressSession.timer) clearTimeout(pressSession.timer);
    const session = pressSession;
    pressSession = null;

    if (!session.cancelled && !session.firedLong) {
      triggerAction(session.r, session.c, false);
    }
  }
</script>

<div class="mine-wrap">
  <div class="mine-hud">
    <div class="mine-pill">✹ {remainingMines}</div>
    {#if rules.noGuess}
      <div class="mine-pill accent">No-Guess</div>
    {/if}
    <button
      class={['mine-pill', 'mode-toggle-pill', tapFlags && 'flag-active']}
      onclick={() => {
        flagModeOverride = !tapFlags;
        haptics.tap();
      }}
      aria-label="Toggle tap mode between Reveal and Flag"
    >
      {tapFlags ? '⚑ Tap: Flag' : '⛏ Tap: Reveal'}
    </button>
    {#if board.cols > 9 || board.rows > 16}
      <div class="zoom-btns">
        <button class="z-btn" onclick={() => (zoom = Math.max(0.75, +(zoom - 0.25).toFixed(2)))}>−</button>
        <button class="z-btn" onclick={() => (zoom = Math.min(2.4, +(zoom + 0.25).toFixed(2)))}>＋</button>
      </div>
    {/if}
  </div>

  <div
    class="mine-viewport"
    bind:this={scrollEl}
    onpointerdown={handlePointerDown}
    onpointermove={handlePointerMove}
    onpointerup={handlePointerUp}
    onpointercancel={handlePointerUp}
    oncontextmenu={(e) => e.preventDefault()}
  >
    <div
      class="mine-grid"
      style:--cols={board.cols}
      style:--cell={`${cellPx}px`}
    >
      {#each Array(board.rows * board.cols) as _, idx (idx)}
        {@const r = Math.floor(idx / board.cols)}
        {@const c = idx % board.cols}
        {@const isRev = board.revealed[idx] === 1}
        {@const isFlag = board.flagged[idx] === 1}
        {@const isMine = board.mines[idx] === 1}
        {@const isLost = board.status === 'lost'}
        {@const isWrongFlag = isLost && isFlag && !isMine}
        {@const showMine = isLost && isMine && !isFlag}
        {@const isExploded = board.explodedIndex === idx}
        {@const waveDelay = revealWave.get(idx)}
        <div
          class={[
            'm-cell',
            isRev && 'revealed',
            isExploded && 'exploded',
            isWrongFlag && 'wrong-flag',
            hintCell === idx && 'hint',
            waveDelay !== undefined && 'wave-in'
          ]}
          style:--wave-delay={waveDelay !== undefined ? `${waveDelay}ms` : '0ms'}
          data-rc={`${r},${c}`}
        >
          {#if isExploded}
            <span class="mine-sym">✹</span>
          {:else if isWrongFlag}
            <span class="wrong-sym">✕</span>
          {:else if showMine}
            <span class="mine-sym">✹</span>
          {:else if isFlag}
            <span class="flag-sym">⚑</span>
          {:else if isRev && board.adjacent[idx] > 0}
            <span class="adj-num" style:color={NUM_COLORS[board.adjacent[idx]]}>
              {board.adjacent[idx]}
            </span>
          {/if}
        </div>
      {/each}
    </div>
  </div>

  {#if board.status === 'lost'}
    <div class="loss-banner">
      <span>Hit a mine!</span>
      {#if rules.allowUndoOnLoss}
        <button class="pill-btn primary" onclick={onUndoLastTap}>↶ Undo Last Tap</button>
      {/if}
    </div>
  {/if}
</div>

<style>
  .mine-wrap {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    padding: 6px;
    gap: 8px;
  }

  .mine-hud {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    flex-wrap: wrap;
    flex-shrink: 0;
  }

  .mine-pill {
    padding: 5px 10px;
    border-radius: 9px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    font-size: 13px;
    font-weight: 700;
  }

  .mine-pill.accent {
    border-color: var(--accent);
    color: var(--accent);
  }

  .mode-toggle-pill {
    cursor: pointer;
    transition: transform 90ms ease, background 120ms ease, border-color 120ms ease;
  }

  .mode-toggle-pill:active {
    transform: scale(0.94);
  }

  .mode-toggle-pill.flag-active {
    background: rgba(239, 68, 68, 0.2);
    border-color: var(--danger);
    color: var(--danger);
  }

  .zoom-btns {
    display: flex;
    gap: 4px;
  }

  .z-btn {
    width: 30px;
    height: 30px;
    border-radius: 8px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    font-size: 16px;
    font-weight: 700;
  }

  .mine-viewport {
    flex: 1;
    min-height: 0;
    overflow: auto;
    display: flex;
    align-items: safe center;
    justify-content: safe center;
    touch-action: pan-x pan-y;
    border-radius: 10px;
  }

  .mine-grid {
    display: grid;
    grid-template-columns: repeat(var(--cols), var(--cell));
    gap: 2px;
    padding: 5px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 12px;
    box-shadow: 0 8px 26px rgba(0, 0, 0, 0.35);
  }

  .m-cell {
    width: var(--cell);
    height: var(--cell);
    border-radius: 5px;
    background: linear-gradient(160deg, var(--surface-3), var(--surface-2));
    border: 1px solid var(--border);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 800;
    font-size: calc(var(--cell) * 0.56);
    line-height: 1;
    transition: transform 80ms ease, background 110ms ease;
  }

  .m-cell:not(.revealed):active {
    transform: scale(0.9);
  }

  .m-cell.revealed {
    background: var(--bg);
    border-color: rgba(255, 255, 255, 0.05);
    box-shadow: none;
  }

  .m-cell.wave-in {
    animation: revealWave 190ms cubic-bezier(0.22, 1, 0.36, 1) var(--wave-delay, 0ms) both;
  }

  @keyframes revealWave {
    0% {
      transform: scale(0.76);
      background: var(--accent-soft);
    }
    100% {
      transform: scale(1);
    }
  }

  .m-cell.exploded {
    background: var(--danger);
    border-color: var(--danger);
    color: #fff;
    animation: mineBoom 280ms ease-out;
  }

  @keyframes mineBoom {
    0% {
      transform: scale(1.25);
      box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.7);
    }
    100% {
      transform: scale(1);
      box-shadow: 0 0 0 14px rgba(239, 68, 68, 0);
    }
  }

  .m-cell.wrong-flag {
    background: rgba(239, 68, 68, 0.25);
    border-color: var(--danger);
  }

  .m-cell.hint {
    box-shadow: inset 0 0 0 2px var(--warning);
  }

  .flag-sym {
    color: var(--danger);
    animation: flagDrop 150ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  @keyframes flagDrop {
    0% {
      transform: scale(0.4) translateY(-4px);
    }
    70% {
      transform: scale(1.18);
    }
    100% {
      transform: scale(1);
    }
  }

  .mine-sym {
    color: var(--text);
  }

  .wrong-sym {
    color: var(--danger);
  }

  .loss-banner {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 9px 14px;
    border-radius: 12px;
    background: rgba(239, 68, 68, 0.16);
    border: 1px solid var(--danger);
    font-weight: 700;
    flex-shrink: 0;
  }
</style>
