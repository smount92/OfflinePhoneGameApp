<script lang="ts">
  import {
    applyReversiMove,
    countReversiDiscs,
    createReversiState,
    getBestReversiMove,
    getValidReversiMoves
  } from '../board/reversi';
  import type { BoardGameRules } from '../core/types';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    rules: BoardGameRules;
    onUpdateRules: (next: BoardGameRules) => void;
    onGameEnd?: (won: boolean) => void;
  }

  let { rules, onUpdateRules, onGameEnd }: Props = $props();

  let game = $state(createReversiState());
  let aiThinking = $state(false);

  let validMoves = $derived(
    game.winner === null && !aiThinking ? new Set(getValidReversiMoves(game.grid, game.turn)) : new Set<number>()
  );
  let counts = $derived(countReversiDiscs(game.grid));

  function reset() {
    game = createReversiState();
    aiThinking = false;
  }

  function scheduleAiIfNeeded() {
    if (rules.mode === 'ai' && game.winner === null && game.turn === 2) {
      aiThinking = true;
      setTimeout(() => {
        const move = getBestReversiMove(game.grid, 2, rules.aiLevel);
        if (move !== -1) {
          applyReversiMove(game, move);
          game = { ...game, grid: game.grid.slice() };
          haptics.tap();
          sound.tap();
        }
        aiThinking = false;
        if (game.winner !== null) {
          onGameEnd?.(game.winner === 1);
        } else if (game.turn === 2) {
          scheduleAiIfNeeded(); // player had no moves, AI goes again
        }
      }, 280);
    }
  }

  function handleCellTap(idx: number) {
    if (aiThinking || game.winner !== null) return;
    if (!applyReversiMove(game, idx)) {
      haptics.illegal();
      return;
    }
    game = { ...game, grid: game.grid.slice() };
    haptics.drop();
    sound.tap();

    if (game.winner !== null) {
      if (game.winner === 1) { haptics.win(); sound.win(); }
      onGameEnd?.(game.winner === 1);
      return;
    }
    scheduleAiIfNeeded();
  }
</script>

<div class="rev-wrap">
  <div class="rev-controls">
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

  <div class="score-bar">
    <div class={['score-chip', game.turn === 1 && game.winner === null && 'active']}>
      <span class="mini-disc d1"></span> {rules.mode === 'ai' ? 'You' : 'Dark'}: <strong>{counts.p1}</strong>
    </div>
    <div class={['score-chip', game.turn === 2 && game.winner === null && 'active']}>
      <span class="mini-disc d2"></span> {rules.mode === 'ai' ? 'AI' : 'Light'}: <strong>{counts.p2}</strong>
    </div>
  </div>

  <div class="rev-board">
    {#each game.grid as val, idx (idx)}
      {@const isLegal = validMoves.has(idx)}
      <button
        class={['r-cell', game.lastMove === idx && 'last']}
        onclick={() => handleCellTap(idx)}
        aria-label={`Cell ${idx + 1}`}
      >
        {#if val !== 0}
          <div class={['r-disc', val === 1 ? 'd1' : 'd2', game.lastMove === idx && 'last-move']}></div>
        {:else if isLegal}
          <div class="legal-dot"></div>
        {/if}
      </button>
    {/each}
  </div>

  {#if game.winner !== null}
    <div class="win-row">
      <strong>
        {game.winner === 1
          ? rules.mode === 'ai' ? 'You Win!' : 'Dark Wins!'
          : game.winner === 2
            ? rules.mode === 'ai' ? 'AI Wins!' : 'Light Wins!'
            : 'Draw!'}
      </strong>
      <button class="pill-btn primary" onclick={reset}>Play Again</button>
    </div>
  {/if}
</div>

<style>
  .rev-wrap {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 12px;
    gap: 12px;
  }

  .rev-controls {
    display: flex;
    gap: 8px;
    align-items: center;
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

  .score-bar {
    display: flex;
    gap: 10px;
  }

  .score-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 12px;
    border-radius: 10px;
    background: var(--surface-2);
    border: 1.5px solid var(--border);
    font-size: 13px;
  }

  .score-chip.active {
    border-color: var(--accent);
  }

  .mini-disc {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    display: inline-block;
  }

  .d1 {
    background: radial-gradient(circle at 30% 30%, #475569, #020617);
    border: 1px solid rgba(255, 255, 255, 0.25);
  }

  .d2 {
    background: radial-gradient(circle at 30% 30%, #ffffff, #cbd5e1);
  }

  .rev-board {
    width: min(100%, 400px);
    aspect-ratio: 1;
    display: grid;
    grid-template-columns: repeat(8, 1fr);
    grid-template-rows: repeat(8, 1fr);
    gap: 2px;
    padding: 6px;
    border-radius: 14px;
    background: #064e3b;
    border: 2px solid rgba(52, 211, 153, 0.35);
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
  }

  .r-cell {
    background: #047857;
    border-radius: 5px;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 4px;
  }

  .r-cell.last {
    background: #059669;
    box-shadow: inset 0 0 0 1.5px rgba(250, 204, 21, 0.55);
  }

  .r-disc {
    width: 100%;
    height: 100%;
    border-radius: 50%;
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.45);
    animation: flipPop 180ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .r-disc.last-move {
    box-shadow:
      0 0 0 2.5px #facc15,
      0 0 14px rgba(250, 204, 21, 0.9),
      0 2px 6px rgba(0, 0, 0, 0.45);
    animation: flipPop 180ms cubic-bezier(0.22, 1, 0.36, 1), lastRingPulse 1.8s ease-in-out 200ms infinite;
  }

  @keyframes flipPop {
    0% { transform: scale(0.75); }
    100% { transform: scale(1); }
  }

  @keyframes lastRingPulse {
    0%, 100% {
      box-shadow:
        0 0 0 2.5px #facc15,
        0 0 10px rgba(250, 204, 21, 0.65),
        0 2px 6px rgba(0, 0, 0, 0.45);
    }
    50% {
      box-shadow:
        0 0 0 3px #fde047,
        0 0 18px rgba(250, 204, 21, 1),
        0 2px 6px rgba(0, 0, 0, 0.45);
    }
  }

  .legal-dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.32);
  }

  .win-row {
    display: flex;
    align-items: center;
    gap: 12px;
    font-size: 16px;
  }
</style>
