<script lang="ts">
  import {
    getKeyboardStatuses,
    type WordGuessMove,
    type WordGuessState
  } from '../puzzles/wordGuess';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    board: WordGuessState;
    onMove: (move: WordGuessMove) => void;
  }

  let { board, onMove }: Props = $props();

  let currentInput = $state('');
  let shakeRow = $state(false);

  const KEY_ROWS = [
    ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
    ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
    ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', '⌫']
  ];

  let keyStatuses = $derived(getKeyboardStatuses(board));

  function pressKey(key: string) {
    if (board.status !== 'playing') return;

    if (key === '⌫' || key === 'BACKSPACE') {
      if (currentInput.length > 0) {
        currentInput = currentInput.slice(0, -1);
        haptics.tap();
      }
      return;
    }

    if (key === 'ENTER') {
      if (currentInput.length < 5) {
        shakeRow = true;
        haptics.illegal();
        sound.illegal();
        setTimeout(() => (shakeRow = false), 260);
        return;
      }
      const word = currentInput;
      currentInput = '';
      haptics.drop();
      sound.move();
      onMove({ type: 'guess', word });
      return;
    }

    if (/^[A-Z]$/.test(key) && currentInput.length < 5) {
      currentInput += key;
      haptics.tap();
      sound.tap();
    }
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Enter') pressKey('ENTER');
    else if (e.key === 'Backspace') pressKey('⌫');
    else if (/^[a-zA-Z]$/.test(e.key)) pressKey(e.key.toUpperCase());
  }
</script>

<svelte:window onkeydown={handleKeyDown} />

<div class="word-wrap">
  <div class="word-grid">
    {#each Array(6) as _, r (r)}
      {@const isSubmitted = r < board.guesses.length}
      {@const isCurrent = r === board.guesses.length && board.status === 'playing'}
      {@const rowWord = isSubmitted ? board.guesses[r] : isCurrent ? currentInput : ''}
      <div class={['word-row', isCurrent && shakeRow && 'shake']}>
        {#each Array(5) as __, c (c)}
          {@const ch = rowWord[c] ?? ''}
          {@const st = isSubmitted ? board.evaluations[r][c] : null}
          <div
            class={[
              'w-tile',
              ch && !st && 'filled',
              st === 'correct' && 'correct',
              st === 'present' && 'present',
              st === 'absent' && 'absent'
            ]}
            style:animation-delay={st ? `${c * 75}ms` : '0ms'}
          >
            {ch}
          </div>
        {/each}
      </div>
    {/each}
  </div>

  {#if board.status === 'lost'}
    <div class="answer-reveal">
      The word was <strong>{board.answer}</strong>
    </div>
  {/if}

  <div class="keyboard">
    {#each KEY_ROWS as row, ri (ri)}
      <div class="k-row">
        {#each row as k (k)}
          {@const st = keyStatuses[k]}
          <button
            class={[
              'k-btn',
              (k === 'ENTER' || k === '⌫') && 'wide',
              st === 'correct' && 'correct',
              st === 'present' && 'present',
              st === 'absent' && 'absent'
            ]}
            onclick={() => pressKey(k)}
          >
            {k}
          </button>
        {/each}
      </div>
    {/each}
  </div>
</div>

<style>
  .word-wrap {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: space-between;
    padding: 12px 8px 8px;
    gap: 10px;
  }

  .word-grid {
    display: flex;
    flex-direction: column;
    gap: 6px;
    width: min(100%, 310px);
    margin: auto 0;
  }

  .word-row {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 6px;
  }

  .word-row.shake {
    animation: rowShake 240ms ease-out;
  }

  @keyframes rowShake {
    0%, 100% { transform: translateX(0); }
    25% { transform: translateX(-6px); }
    75% { transform: translateX(6px); }
  }

  .w-tile {
    aspect-ratio: 1;
    border-radius: 10px;
    border: 2px solid var(--border);
    background: var(--surface);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 24px;
    font-weight: 900;
    transition: border-color 100ms ease;
  }

  .w-tile.filled {
    border-color: var(--text-muted);
    animation: tilePop 110ms ease-out;
  }

  @keyframes tilePop {
    0% { transform: scale(0.85); }
    60% { transform: scale(1.08); }
    100% { transform: scale(1); }
  }

  .w-tile.correct {
    background: #16a34a;
    border-color: #16a34a;
    color: #fff;
    animation: flipReveal 260ms ease both;
  }

  .w-tile.present {
    background: #d97706;
    border-color: #d97706;
    color: #fff;
    animation: flipReveal 260ms ease both;
  }

  .w-tile.absent {
    background: var(--surface-3);
    border-color: var(--surface-3);
    color: var(--text-muted);
    animation: flipReveal 260ms ease both;
  }

  @keyframes flipReveal {
    0% { transform: scaleY(0.2); }
    100% { transform: scaleY(1); }
  }

  .answer-reveal {
    padding: 8px 16px;
    border-radius: 10px;
    background: rgba(239, 68, 68, 0.16);
    border: 1px solid var(--danger);
    font-size: 14px;
  }

  .keyboard {
    width: min(100%, 440px);
    display: flex;
    flex-direction: column;
    gap: 6px;
    flex-shrink: 0;
  }

  .k-row {
    display: flex;
    justify-content: center;
    gap: 4px;
  }

  .k-btn {
    flex: 1;
    max-width: 40px;
    height: 46px;
    border-radius: 8px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    font-size: 14px;
    font-weight: 800;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: transform 80ms ease;
  }

  .k-btn:active {
    transform: scale(0.92);
  }

  .k-btn.wide {
    flex: 1.5;
    max-width: 64px;
    font-size: 11px;
  }

  .k-btn.correct {
    background: #16a34a;
    border-color: #16a34a;
    color: #fff;
  }

  .k-btn.present {
    background: #d97706;
    border-color: #d97706;
    color: #fff;
  }

  .k-btn.absent {
    opacity: 0.35;
  }
</style>
