<script lang="ts">
  import { onMount } from 'svelte';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    onScoreRecord?: (score: number, won: boolean) => void;
  }

  let { onScoreRecord }: Props = $props();

  type Dir = 'left' | 'right' | 'up' | 'down';

  interface FloatPop {
    id: number;
    text: string;
    row: number;
    col: number;
    big?: boolean;
    isCombo?: boolean;
  }

  let grid = $state<number[]>(Array(16).fill(0));
  let mergedCells = $state<Set<number>>(new Set());
  let spawnedCell = $state<number | null>(null);
  let moveSeq = $state(0);
  let floatPops = $state<FloatPop[]>([]);
  let popSeq = 0;
  let score = $state(0);
  let bestScore = $state(0);
  let scoreDelta = $state<{ val: number; id: number } | null>(null);
  let history = $state<{ grid: number[]; score: number }[]>([]);
  let gameOver = $state(false);
  let won2048 = $state(false);

  const TILE_STYLES: Record<number, { bg: string; fg: string; glow?: string }> = {
    2: { bg: '#1e293b', fg: '#e2e8f0' },
    4: { bg: '#334155', fg: '#f8fafc' },
    8: { bg: '#ea580c', fg: '#ffffff' },
    16: { bg: '#f97316', fg: '#ffffff' },
    32: { bg: '#ef4444', fg: '#ffffff' },
    64: { bg: '#dc2626', fg: '#ffffff', glow: '0 0 18px rgba(239,68,68,0.45)' },
    128: { bg: '#eab308', fg: '#0f172a', glow: '0 0 20px rgba(234,179,8,0.5)' },
    256: { bg: '#facc15', fg: '#0f172a', glow: '0 0 22px rgba(250,204,21,0.55)' },
    512: { bg: '#10b981', fg: '#ffffff', glow: '0 0 22px rgba(16,185,129,0.55)' },
    1024: { bg: '#06b6d4', fg: '#ffffff', glow: '0 0 24px rgba(6,182,212,0.6)' },
    2048: { bg: '#a855f7', fg: '#ffffff', glow: '0 0 28px rgba(168,85,247,0.75)' }
  };

  function tileStyle(v: number) {
    return TILE_STYLES[v] ?? { bg: '#ec4899', fg: '#ffffff', glow: '0 0 28px rgba(236,72,153,0.75)' };
  }

  function spawnRandomTile(g: number[]): number | null {
    const empty: number[] = [];
    for (let i = 0; i < 16; i++) if (g[i] === 0) empty.push(i);
    if (empty.length === 0) return null;
    const idx = empty[Math.floor(Math.random() * empty.length)];
    g[idx] = Math.random() < 0.9 ? 2 : 4;
    return idx;
  }

  function hasMoves(g: number[]): boolean {
    for (let i = 0; i < 16; i++) {
      if (g[i] === 0) return true;
      const r = Math.floor(i / 4);
      const c = i % 4;
      if (c < 3 && g[i] === g[i + 1]) return true;
      if (r < 3 && g[i] === g[i + 4]) return true;
    }
    return false;
  }

  function startNew() {
    const g = Array(16).fill(0);
    spawnRandomTile(g);
    const second = spawnRandomTile(g);
    grid = g;
    score = 0;
    history = [];
    mergedCells = new Set();
    spawnedCell = second;
    floatPops = [];
    moveSeq++;
    gameOver = false;
    won2048 = false;
  }

  function slideLine(line: number[]): { out: number[]; gained: number; mergedIndices: number[] } {
    const nonZero = line.filter((v) => v !== 0);
    const out: number[] = [];
    const mergedIndices: number[] = [];
    let gained = 0;
    for (let i = 0; i < nonZero.length; i++) {
      if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
        const val = nonZero[i] * 2;
        out.push(val);
        mergedIndices.push(out.length - 1);
        gained += val;
        i++;
      } else {
        out.push(nonZero[i]);
      }
    }
    while (out.length < 4) out.push(0);
    return { out, gained, mergedIndices };
  }

  function move(dir: Dir) {
    if (gameOver) return;
    const next = grid.slice();
    const merged = new Set<number>();
    let totalGained = 0;
    let moved = false;

    for (let k = 0; k < 4; k++) {
      const indices: number[] = [];
      for (let j = 0; j < 4; j++) {
        if (dir === 'left') indices.push(k * 4 + j);
        else if (dir === 'right') indices.push(k * 4 + (3 - j));
        else if (dir === 'up') indices.push(j * 4 + k);
        else indices.push((3 - j) * 4 + k);
      }
      const line = indices.map((idx) => next[idx]);
      const { out, gained, mergedIndices } = slideLine(line);
      totalGained += gained;
      for (let j = 0; j < 4; j++) {
        if (next[indices[j]] !== out[j]) moved = true;
        next[indices[j]] = out[j];
      }
      for (const m of mergedIndices) merged.add(indices[m]);
    }

    if (!moved) {
      haptics.illegal();
      return;
    }

    history = [...history.slice(-40), { grid: grid.slice(), score }];
    const spawned = spawnRandomTile(next);
    grid = next;
    mergedCells = merged;
    spawnedCell = spawned;
    moveSeq++;
    score += totalGained;

    if (totalGained > 0) {
      scoreDelta = { val: totalGained, id: Date.now() };
      const addedPops: FloatPop[] = [];
      for (const mIdx of merged) {
        const val = next[mIdx];
        addedPops.push({
          id: ++popSeq,
          text: `+${val}`,
          row: Math.floor(mIdx / 4),
          col: mIdx % 4,
          big: val >= 64
        });
      }
      if (merged.size >= 2) {
        addedPops.push({
          id: ++popSeq,
          text: `COMBO ×${merged.size}!`,
          row: 1.5,
          col: 1.5,
          isCombo: true
        });
      }
      if (addedPops.length > 0) {
        const ids = new Set(addedPops.map((p) => p.id));
        floatPops = [...floatPops.slice(-10), ...addedPops];
        setTimeout(() => {
          floatPops = floatPops.filter((p) => !ids.has(p.id));
        }, 760);
      }
      haptics.drop();
      sound.chime();
    } else {
      haptics.tap();
      sound.tap();
    }

    if (score > bestScore) {
      bestScore = score;
      try {
        localStorage.setItem('pocket-2048-best', String(bestScore));
      } catch {
        // ignore
      }
    }

    if (!won2048 && next.some((v) => v >= 2048)) {
      won2048 = true;
      haptics.win();
      sound.win();
      onScoreRecord?.(score, true);
    }

    if (!hasMoves(next)) {
      gameOver = true;
      haptics.illegal();
      sound.illegal();
      onScoreRecord?.(score, won2048);
    }
  }

  function undo() {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    history = history.slice(0, -1);
    grid = prev.grid;
    score = prev.score;
    gameOver = false;
    mergedCells = new Set();
    spawnedCell = null;
    floatPops = [];
    haptics.tap();
  }

  // Swipe handling
  let swipeStart: { x: number; y: number } | null = null;
  function onPointerDown(e: PointerEvent) {
    swipeStart = { x: e.clientX, y: e.clientY };
  }
  function onPointerUp(e: PointerEvent) {
    if (!swipeStart) return;
    const dx = e.clientX - swipeStart.x;
    const dy = e.clientY - swipeStart.y;
    swipeStart = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'right' : 'left');
    else move(dy > 0 ? 'down' : 'up');
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'ArrowLeft' || e.key === 'a') move('left');
    else if (e.key === 'ArrowRight' || e.key === 'd') move('right');
    else if (e.key === 'ArrowUp' || e.key === 'w') move('up');
    else if (e.key === 'ArrowDown' || e.key === 's') move('down');
  }

  onMount(() => {
    try {
      const saved = Number(localStorage.getItem('pocket-2048-best') || '0');
      if (Number.isFinite(saved)) bestScore = saved;
    } catch {
      // ignore
    }
    startNew();
  });
</script>

<svelte:window onkeydown={onKeyDown} />

<div class="g2048-wrap" onpointerdown={onPointerDown} onpointerup={onPointerUp}>
  <div class="g2048-hud">
    <div class="score-box">
      <span class="s-label">SCORE</span>
      <strong class="s-val">{score}</strong>
      {#if scoreDelta}
        {#key scoreDelta.id}
          <span class="delta">+{scoreDelta.val}</span>
        {/key}
      {/if}
    </div>
    <div class="score-box">
      <span class="s-label">BEST</span>
      <strong class="s-val">{bestScore}</strong>
    </div>
    <button class="pill-btn" onclick={undo} disabled={history.length === 0}>↶ Undo</button>
    <button class="pill-btn" onclick={startNew}>↺ New</button>
  </div>

  <div class="board-frame">
    <div class="grid-2048">
      {#each grid as val, idx (idx)}
        {@const st = val ? tileStyle(val) : null}
        {@const isMerged = mergedCells.has(idx)}
        <div
          class={[
            'tile-slot',
            val > 0 && 'filled',
            isMerged && 'merged',
            spawnedCell === idx && 'spawned'
          ]}
          style:background={st ? st.bg : undefined}
          style:color={st ? st.fg : undefined}
          style:box-shadow={st?.glow}
        >
          {#if isMerged}
            {#key moveSeq}
              <span class="merge-flash" aria-hidden="true"></span>
            {/key}
          {/if}
          {#if val > 0}
            <span class={['tile-num', val >= 1000 && 'small']}>{val}</span>
          {/if}
        </div>
      {/each}
    </div>

    <div class="float-layer" aria-hidden="true">
      {#each floatPops as pop (pop.id)}
        <div
          class={['float-pop', pop.big && 'big', pop.isCombo && 'combo']}
          style:left={`${((pop.col + 0.5) / 4) * 100}%`}
          style:top={`${((pop.row + 0.5) / 4) * 100}%`}
        >
          {pop.text}
        </div>
      {/each}
    </div>

    {#if gameOver}
      <div class="over-mask">
        <h2>Game Over</h2>
        <p>Final Score: <strong>{score}</strong></p>
        <div style="display:flex;gap:10px;">
          <button class="pill-btn" onclick={undo} disabled={history.length === 0}>↶ Undo</button>
          <button class="pill-btn primary" onclick={startNew}>Play Again</button>
        </div>
      </div>
    {/if}
  </div>

  <p class="hint-tip">Swipe anywhere or use arrow keys to merge tiles to 2048</p>
</div>

<style>
  .g2048-wrap {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 12px;
    gap: 16px;
    touch-action: none;
  }

  .g2048-hud {
    width: min(100%, 400px);
    display: flex;
    align-items: stretch;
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
    position: relative;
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

  .delta {
    position: absolute;
    top: 2px;
    right: 8px;
    color: var(--success);
    font-size: 13px;
    font-weight: 800;
    animation: floatUp 600ms ease-out forwards;
    pointer-events: none;
  }

  @keyframes floatUp {
    0% {
      opacity: 1;
      transform: translateY(0);
    }
    100% {
      opacity: 0;
      transform: translateY(-20px);
    }
  }

  .board-frame {
    position: relative;
    width: min(100%, 400px);
    aspect-ratio: 1;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 18px;
    padding: 10px;
    box-shadow: 0 12px 34px rgba(0, 0, 0, 0.45);
  }

  .grid-2048 {
    width: 100%;
    height: 100%;
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    grid-template-rows: repeat(4, 1fr);
    gap: 10px;
  }

  .tile-slot {
    position: relative;
    border-radius: 12px;
    background: var(--surface-2);
    display: flex;
    align-items: center;
    justify-content: center;
    font-weight: 900;
    transition: background 120ms ease;
    overflow: hidden;
  }

  .tile-slot.spawned {
    animation: spawnPop 160ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .tile-slot.merged {
    animation: mergePop 210ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .merge-flash {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: radial-gradient(circle, rgba(255, 255, 255, 0.75) 0%, rgba(255, 255, 255, 0) 72%);
    box-shadow: inset 0 0 0 2.5px rgba(255, 255, 255, 0.9);
    pointer-events: none;
    animation: flashBurst 280ms ease-out forwards;
  }

  @keyframes flashBurst {
    0% { opacity: 0.95; transform: scale(0.82); }
    100% { opacity: 0; transform: scale(1.18); }
  }

  @keyframes spawnPop {
    0% {
      transform: scale(0.4);
      opacity: 0.2;
    }
    100% {
      transform: scale(1);
      opacity: 1;
    }
  }

  @keyframes mergePop {
    0% {
      transform: scale(0.84);
      filter: brightness(1.3);
    }
    55% {
      transform: scale(1.15);
      filter: brightness(1.15);
    }
    100% {
      transform: scale(1);
      filter: brightness(1);
    }
  }

  .float-layer {
    position: absolute;
    inset: 10px;
    pointer-events: none;
    z-index: 6;
    overflow: hidden;
  }

  .float-pop {
    position: absolute;
    transform: translate(-50%, -50%);
    font-size: 16px;
    font-weight: 900;
    color: #fde047;
    text-shadow: 0 2px 8px rgba(0, 0, 0, 0.85);
    animation: scoreFloat 740ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
    white-space: nowrap;
  }

  .float-pop.big {
    font-size: 20px;
    color: #fef08a;
    text-shadow: 0 0 12px rgba(250, 204, 21, 0.75), 0 2px 6px rgba(0, 0, 0, 0.85);
  }

  .float-pop.combo {
    padding: 5px 14px;
    border-radius: 999px;
    background: linear-gradient(135deg, #f59e0b, #ec4899);
    color: #ffffff;
    font-size: 16px;
    letter-spacing: 0.04em;
    box-shadow: 0 8px 22px rgba(236, 72, 153, 0.55);
    text-shadow: none;
    animation: comboFloat 760ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
  }

  @keyframes scoreFloat {
    0% { opacity: 0; transform: translate(-50%, -15%) scale(0.7); }
    22% { opacity: 1; transform: translate(-50%, -55%) scale(1.14); }
    100% { opacity: 0; transform: translate(-50%, -145%) scale(0.95); }
  }

  @keyframes comboFloat {
    0% { opacity: 0; transform: translate(-50%, -20%) scale(0.65); }
    24% { opacity: 1; transform: translate(-50%, -50%) scale(1.1); }
    100% { opacity: 0; transform: translate(-50%, -95%) scale(1); }
  }

  .tile-num {
    font-size: clamp(24px, 7.2vw, 34px);
    line-height: 1;
  }

  .tile-num.small {
    font-size: clamp(20px, 5.8vw, 26px);
  }

  .over-mask {
    position: absolute;
    inset: 0;
    border-radius: 18px;
    background: rgba(5, 7, 14, 0.8);
    backdrop-filter: blur(5px);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
  }

  .over-mask h2 {
    margin: 0;
    font-size: 26px;
  }

  .over-mask p {
    margin: 0;
    color: var(--text-muted);
  }

  .hint-tip {
    margin: 0;
    font-size: 12px;
    color: var(--text-muted);
  }
</style>
