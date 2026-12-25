<script lang="ts">
  import {
    C4_COLS,
    C4_ROWS,
    createConnect4State,
    dropConnect4,
    getBestConnect4Move
  } from '../board/connect4';
  import type { BoardGameRules } from '../core/types';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    rules: BoardGameRules;
    onUpdateRules: (next: BoardGameRules) => void;
    onGameEnd?: (won: boolean) => void;
  }

  let { rules, onUpdateRules, onGameEnd }: Props = $props();

  let game = $state(createConnect4State());
  let aiThinking = $state(false);
  let lastDropped = $state<number | null>(null);

  function reset() {
    game = createConnect4State();
    aiThinking = false;
    lastDropped = null;
  }

  function playColumn(col: number) {
    if (aiThinking || game.winner !== null) return;
    const res = dropConnect4(game, col);
    if (!res.ok) {
      haptics.illegal();
      return;
    }
    lastDropped = res.row * C4_COLS + col;
    game = { ...game, grid: game.grid.slice() };
    haptics.drop();
    sound.tap();

    if (game.winner !== null) {
      if (game.winner === 1) { haptics.win(); sound.win(); }
      onGameEnd?.(game.winner === 1);
      return;
    }

    if (rules.mode === 'ai' && game.turn === 2) {
      aiThinking = true;
      setTimeout(() => {
        const aiCol = getBestConnect4Move(game.grid, 2, rules.aiLevel);
        if (aiCol !== -1) {
          const aiRes = dropConnect4(game, aiCol);
          if (aiRes.ok) lastDropped = aiRes.row * C4_COLS + aiCol;
          game = { ...game, grid: game.grid.slice() };
          haptics.tap();
          sound.tap();
          if (game.winner !== null) {
            onGameEnd?.(game.winner === 1);
          }
        }
        aiThinking = false;
      }, 240);
    }
  }
</script>

<div class="c4-wrap">
  <div class="c4-controls">
    <div class="seg">
      <button class:active={rules.mode === 'ai'} onclick={() => { onUpdateRules({ ...rules, mode: 'ai' }); reset(); }}>vs AI</button>
      <button class:active={rules.mode === '2p'} onclick={() => { onUpdateRules({ ...rules, mode: '2p' }); reset(); }}>2P</button>
    </div>
    {#if rules.mode === 'ai'}
      <div class="seg">
        {#each ['easy', 'medium', 'hard'] as const as lv (lv)}
          <button class:active={rules.aiLevel === lv} onclick={() => { onUpdateRules({ ...rules, aiLevel: lv }); reset(); }}>
            {lv[0].toUpperCase() + lv.slice(1)}
          </button>
        {/each}
      </div>
    {/if}
    <button class="pill-btn" onclick={reset}>↺</button>
  </div>

  <div class="turn-banner">
    {#if game.winner === 1}
      <span class="dot p1"></span> {rules.mode === 'ai' ? 'You Win!' : 'Red Wins!'}
    {:else if game.winner === 2}
      <span class="dot p2"></span> {rules.mode === 'ai' ? 'AI Wins!' : 'Gold Wins!'}
    {:else if game.winner === 'draw'}
      Draw!
    {:else if aiThinking}
      <span class="dot p2"></span> AI thinking…
    {:else}
      <span class={['dot', game.turn === 1 ? 'p1' : 'p2']}></span>
      {game.turn === 1 ? (rules.mode === 'ai' ? 'Your Turn' : 'Red Turn') : 'Gold Turn'}
    {/if}
  </div>

  <div class="c4-board">
    {#each Array(C4_ROWS * C4_COLS) as _, idx (idx)}
      {@const col = idx % C4_COLS}
      {@const val = game.grid[idx]}
      {@const isWin = game.winLine.includes(idx)}
      <button
        class="c4-slot"
        onclick={() => playColumn(col)}
        aria-label={`Drop in column ${col + 1}`}
      >
        <div
          class={[
            'disc',
            val === 1 && 'p1',
            val === 2 && 'p2',
            lastDropped === idx && 'dropped',
            lastDropped === idx && val !== 0 && !isWin && 'last-move',
            isWin && 'win'
          ]}
        ></div>
      </button>
    {/each}
  </div>

  {#if game.winner !== null}
    <button class="pill-btn primary" onclick={reset}>Play Again</button>
  {/if}
</div>

<style>
  .c4-wrap {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 12px;
    gap: 14px;
  }

  .c4-controls {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    justify-content: center;
  }

  .seg {
    display: flex;
    background: var(--surface-2);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 2px;
    gap: 2px;
  }

  .seg button {
    padding: 6px 10px;
    border-radius: 8px;
    font-size: 12px;
    font-weight: 700;
    color: var(--text-muted);
  }

  .seg button.active {
    background: var(--accent);
    color: #fff;
  }

  .turn-banner {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 16px;
    font-weight: 800;
  }

  .dot {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    display: inline-block;
  }

  .dot.p1, .disc.p1 {
    background: radial-gradient(circle at 30% 30%, #fb7185, #e11d48);
  }

  .dot.p2, .disc.p2 {
    background: radial-gradient(circle at 30% 30%, #fde047, #eab308);
  }

  .c4-board {
    width: min(100%, 400px);
    aspect-ratio: 7 / 6;
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    grid-template-rows: repeat(6, 1fr);
    gap: 6px;
    padding: 10px;
    border-radius: 18px;
    background: linear-gradient(160deg, #1d4ed8, #1e3a8a);
    border: 2px solid rgba(147, 197, 253, 0.35);
    box-shadow: 0 14px 36px rgba(0, 0, 0, 0.5);
  }

  .c4-slot {
    padding: 0;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .disc {
    width: 100%;
    height: 100%;
    border-radius: 50%;
    background: #060913;
    box-shadow: inset 0 3px 6px rgba(0, 0, 0, 0.65);
  }

  .disc.p1, .disc.p2 {
    box-shadow: inset 0 2px 4px rgba(255, 255, 255, 0.4), 0 3px 8px rgba(0, 0, 0, 0.4);
  }

  .disc.dropped {
    animation: dropIn 200ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .disc.last-move {
    box-shadow:
      0 0 0 2px #0f172a,
      0 0 0 4.5px #facc15,
      0 0 16px rgba(250, 204, 21, 0.9),
      inset 0 2px 4px rgba(255, 255, 255, 0.45);
    animation: dropIn 200ms cubic-bezier(0.22, 1, 0.36, 1), lastGlow 1.8s ease-in-out 220ms infinite;
  }

  .disc.win {
    box-shadow: 0 0 0 3px #ffffff, 0 0 18px rgba(255, 255, 255, 0.85);
  }

  @keyframes dropIn {
    0% { transform: translateY(-90px) scale(0.9); }
    100% { transform: translateY(0) scale(1); }
  }

  @keyframes lastGlow {
    0%, 100% {
      box-shadow:
        0 0 0 2px #0f172a,
        0 0 0 4.5px #facc15,
        0 0 12px rgba(250, 204, 21, 0.7),
        inset 0 2px 4px rgba(255, 255, 255, 0.45);
    }
    50% {
      box-shadow:
        0 0 0 2px #0f172a,
        0 0 0 5px #fde047,
        0 0 20px rgba(250, 204, 21, 1),
        inset 0 2px 4px rgba(255, 255, 255, 0.45);
    }
  }
</style>
