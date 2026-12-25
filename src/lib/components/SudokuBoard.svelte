<script lang="ts">
  import {
    getSudokuConflicts,
    getSudokuMistakes,
    getSudokuRemainingCounts,
    type SudokuMove,
    type SudokuState
  } from '../puzzles/sudoku';
  import type { SudokuRules } from '../core/types';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    board: SudokuState;
    rules: SudokuRules;
    hintCell: number | null;
    onMove: (move: SudokuMove) => void;
  }

  let { board, rules, hintCell, onMove }: Props = $props();

  let selectedCell: number | null = $state(null);
  let activeDigit: number | null = $state(null);
  let notesMode = $state(false);
  let showRequestedMistakes = $state(false);

  // AAA ripple animation state when a row, column, or 3x3 box is completed
  let rippleDelays = $state<Map<number, number>>(new Map());
  let lastPlacedIdx = $state<number | null>(null);
  let prevValues: number[] = [];

  $effect(() => {
    const vals = board.values;
    showRequestedMistakes = false;

    if (prevValues.length === 81) {
      let changedIdx = -1;
      for (let i = 0; i < 81; i++) {
        if (vals[i] !== prevValues[i] && vals[i] !== 0) {
          changedIdx = i;
          break;
        }
      }
      if (changedIdx !== -1) {
        lastPlacedIdx = changedIdx;
        const r = Math.floor(changedIdx / 9);
        const c = changedIdx % 9;
        const br = Math.floor(r / 3) * 3;
        const bc = Math.floor(c / 3) * 3;

        const checkUnit = (cells: number[]): boolean => {
          let mask = 0;
          for (const idx of cells) {
            const v = vals[idx];
            if (v === 0) return false;
            mask |= 1 << v;
          }
          return mask === 0x3fe;
        };

        const rowCells = Array.from({ length: 9 }, (_, k) => r * 9 + k);
        const colCells = Array.from({ length: 9 }, (_, k) => k * 9 + c);
        const boxCells: number[] = [];
        for (let dr = 0; dr < 3; dr++) {
          for (let dc = 0; dc < 3; dc++) {
            boxCells.push((br + dr) * 9 + (bc + dc));
          }
        }

        const nextRipples = new Map<number, number>();
        const addUnitRipple = (cells: number[]) => {
          for (const idx of cells) {
            const cr = Math.floor(idx / 9);
            const cc = idx % 9;
            const dist = Math.abs(cr - r) + Math.abs(cc - c);
            const existing = nextRipples.get(idx);
            const delay = dist * 35;
            if (existing === undefined || delay < existing) {
              nextRipples.set(idx, delay);
            }
          }
        };

        if (checkUnit(rowCells)) addUnitRipple(rowCells);
        if (checkUnit(colCells)) addUnitRipple(colCells);
        if (checkUnit(boxCells)) addUnitRipple(boxCells);

        if (nextRipples.size > 0) {
          rippleDelays = nextRipples;
          sound.chime();
          haptics.drop();
          setTimeout(() => {
            rippleDelays = new Map();
          }, 680);
        }
      }
    }
    prevValues = vals.slice();
  });

  let remaining = $derived(getSudokuRemainingCounts(board.values));
  let conflicts = $derived(getSudokuConflicts(board.values));
  let mistakes = $derived(
    rules.mistakeCheck === 'immediate' ||
      (rules.mistakeCheck === 'on-request' && showRequestedMistakes)
      ? getSudokuMistakes(board)
      : new Set<number>()
  );

  let highlightedDigit = $derived.by(() => {
    if (selectedCell !== null && board.values[selectedCell] !== 0) {
      return board.values[selectedCell];
    }
    return activeDigit;
  });

  function isPeer(idx: number): boolean {
    if (selectedCell === null || idx === selectedCell) return false;
    const r1 = Math.floor(selectedCell / 9);
    const c1 = selectedCell % 9;
    const r2 = Math.floor(idx / 9);
    const c2 = idx % 9;
    return (
      r1 === r2 ||
      c1 === c2 ||
      (Math.floor(r1 / 3) === Math.floor(r2 / 3) && Math.floor(c1 / 3) === Math.floor(c2 / 3))
    );
  }

  function handleCellTap(idx: number) {
    if (activeDigit !== null && board.puzzle.givens[idx] === 0) {
      selectedCell = idx;
      applyDigitToCell(idx, activeDigit);
      return;
    }
    selectedCell = idx;
    if (board.values[idx] !== 0) {
      activeDigit = null;
    }
    haptics.tap();
    sound.tap();
  }

  function handleDigitTap(d: number) {
    if (selectedCell !== null && board.puzzle.givens[selectedCell] === 0) {
      applyDigitToCell(selectedCell, d);
      return;
    }
    activeDigit = activeDigit === d ? null : d;
    selectedCell = null;
    haptics.tap();
    sound.tap();
  }

  function applyDigitToCell(idx: number, d: number) {
    if (notesMode) {
      if (board.values[idx] !== 0) {
        haptics.illegal();
        sound.illegal();
        return;
      }
      haptics.tap();
      sound.tap();
      onMove({ type: 'note', index: idx, digit: d });
    } else {
      const nextVal = board.values[idx] === d ? 0 : d;
      haptics.drop();
      sound.tap();
      onMove({ type: 'set', index: idx, value: nextVal });
    }
  }

  function handleErase() {
    if (selectedCell === null || board.puzzle.givens[selectedCell] !== 0) return;
    haptics.tap();
    sound.tap();
    onMove({ type: 'clear-cell', index: selectedCell });
  }

  function handleAutoNotes() {
    haptics.tap();
    sound.tap();
    onMove({ type: 'auto-notes' });
  }
</script>

<div class="sudoku-wrap">
  <div class="sudoku-grid" role="grid" aria-label="Sudoku board">
    {#each board.values as val, idx (idx)}
      {@const r = Math.floor(idx / 9)}
      {@const c = idx % 9}
      {@const isGiven = board.puzzle.givens[idx] !== 0}
      {@const isSel = selectedCell === idx}
      {@const isSame = highlightedDigit !== null && val === highlightedDigit && val !== 0}
      {@const isConflict = conflicts.has(idx)}
      {@const isMistake = mistakes.has(idx)}
      {@const isHint = hintCell === idx}
      {@const rippleDelay = rippleDelays.get(idx)}
      <button
        class={[
          'cell',
          isGiven && 'given',
          isSel && 'selected',
          !isSel && isPeer(idx) && 'peer',
          isSame && !isSel && 'same',
          (isConflict || isMistake) && 'conflict',
          isHint && 'hint',
          (c === 2 || c === 5) && 'b-right',
          (r === 2 || r === 5) && 'b-bottom',
          rippleDelay !== undefined && 'rippling'
        ]}
        style:--ripple-delay={rippleDelay !== undefined ? `${rippleDelay}ms` : '0ms'}
        onclick={() => handleCellTap(idx)}
        aria-label={`Row ${r + 1} Column ${c + 1}${val ? ` value ${val}` : ' empty'}`}
      >
        {#if val !== 0}
          <span class={['val', lastPlacedIdx === idx && !isGiven && 'pop']}>{val}</span>
        {:else if board.notes[idx] !== 0}
          <div class="notes-grid">
            {#each [1, 2, 3, 4, 5, 6, 7, 8, 9] as d (d)}
              <span class={['note-num', highlightedDigit === d && 'note-hi']}>
                {board.notes[idx] & (1 << d) ? d : ''}
              </span>
            {/each}
          </div>
        {/if}
      </button>
    {/each}
  </div>

  <div class="sudoku-tools">
    <button
      class={['tool-btn', notesMode && 'active']}
      onclick={() => { notesMode = !notesMode; haptics.tap(); }}
    >
      ✎ Notes {notesMode ? 'ON' : 'OFF'}
    </button>
    <button class="tool-btn" onclick={handleAutoNotes}>
      ⊞ Candidates
    </button>
    <button class="tool-btn" onclick={handleErase} disabled={selectedCell === null}>
      ⌫ Erase
    </button>
    {#if rules.mistakeCheck === 'on-request'}
      <button
        class={['tool-btn', showRequestedMistakes && 'active']}
        onclick={() => { showRequestedMistakes = !showRequestedMistakes; haptics.tap(); }}
      >
        ✓ Check
      </button>
    {/if}
  </div>

  <div class="digit-pad">
    {#each [1, 2, 3, 4, 5, 6, 7, 8, 9] as d (d)}
      <button
        class={['digit-btn', activeDigit === d && 'locked', remaining[d] === 0 && 'done']}
        onclick={() => handleDigitTap(d)}
      >
        <span class="d-num">{d}</span>
        <span class="d-rem">{remaining[d]}</span>
      </button>
    {/each}
  </div>
</div>

<style>
  .sudoku-wrap {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 8px 10px;
    gap: 12px;
  }

  .sudoku-grid {
    width: min(100%, 420px, 56vh);
    aspect-ratio: 1;
    display: grid;
    grid-template-columns: repeat(9, 1fr);
    grid-template-rows: repeat(9, 1fr);
    border: 2px solid var(--cell-bold);
    border-radius: 10px;
    overflow: hidden;
    background: var(--cell-bg);
    box-shadow: 0 8px 28px rgba(0, 0, 0, 0.35);
  }

  .cell {
    border-right: 1px solid var(--cell-border);
    border-bottom: 1px solid var(--cell-border);
    display: flex;
    align-items: center;
    justify-content: center;
    position: relative;
    padding: 0;
    background: var(--cell-bg);
    transition: background 110ms ease;
  }

  .cell.b-right {
    border-right: 2px solid var(--cell-bold);
  }

  .cell.b-bottom {
    border-bottom: 2px solid var(--cell-bold);
  }

  .cell.given {
    background: var(--cell-given);
  }

  .cell.peer {
    background: var(--cell-peer);
    box-shadow: inset 0 0 0 1px rgba(59, 130, 246, 0.12);
  }

  .cell.same {
    background: var(--cell-same);
    box-shadow: inset 0 0 0 1.5px rgba(96, 165, 250, 0.55);
  }

  .cell.same .val {
    color: #93c5fd;
    text-shadow: 0 0 10px rgba(59, 130, 246, 0.65);
  }

  .cell.selected {
    background: var(--cell-selected);
    box-shadow: inset 0 0 0 2.5px #93c5fd, 0 0 14px rgba(59, 130, 246, 0.45);
    z-index: 2;
  }

  .cell.selected .val {
    color: #ffffff;
  }

  .cell.hint {
    box-shadow: inset 0 0 0 2.5px var(--warning);
    z-index: 3;
  }

  .cell.rippling::after {
    content: '';
    position: absolute;
    inset: 0;
    background: rgba(59, 130, 246, 0.45);
    pointer-events: none;
    animation: unitRipple 520ms cubic-bezier(0.22, 1, 0.36, 1) var(--ripple-delay, 0ms) both;
  }

  @keyframes unitRipple {
    0% {
      opacity: 0;
      transform: scale(0.75);
    }
    35% {
      opacity: 1;
      transform: scale(1);
    }
    100% {
      opacity: 0;
      transform: scale(1.06);
    }
  }

  .val {
    font-size: clamp(18px, 5.2vw, 26px);
    font-weight: 700;
    color: var(--accent);
  }

  .val.pop {
    animation: digitPop 170ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  @keyframes digitPop {
    0% {
      transform: scale(0.6);
      opacity: 0.4;
    }
    70% {
      transform: scale(1.12);
    }
    100% {
      transform: scale(1);
      opacity: 1;
    }
  }

  .cell.given .val {
    color: var(--text);
  }

  .cell.conflict .val {
    color: var(--danger);
  }

  .notes-grid {
    width: 100%;
    height: 100%;
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    grid-template-rows: repeat(3, 1fr);
    padding: 1px;
  }

  .note-num {
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: clamp(8px, 2.1vw, 11px);
    color: var(--text-muted);
    line-height: 1;
  }

  .note-num.note-hi {
    color: #ffffff;
    background: rgba(59, 130, 246, 0.72);
    border-radius: 3px;
    font-weight: 900;
  }

  .sudoku-tools {
    width: min(100%, 420px);
    display: flex;
    gap: 6px;
  }

  .tool-btn {
    flex: 1;
    padding: 9px 6px;
    border-radius: 11px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    font-size: 12px;
    font-weight: 600;
    transition: transform 90ms ease, background 120ms ease;
  }

  .tool-btn:active:not(:disabled) {
    transform: scale(0.95);
  }

  .tool-btn.active {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }

  .digit-pad {
    width: min(100%, 420px);
    display: grid;
    grid-template-columns: repeat(9, 1fr);
    gap: 4px;
  }

  .digit-btn {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 8px 2px;
    border-radius: 11px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    min-height: 54px;
    transition: transform 90ms cubic-bezier(0.22, 1, 0.36, 1), opacity 140ms ease, background 120ms ease;
  }

  .digit-btn:active {
    transform: scale(0.9);
  }

  .digit-btn.locked {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
    box-shadow: 0 4px 14px rgba(59, 130, 246, 0.4);
  }

  .digit-btn.done {
    opacity: 0.25;
  }

  .d-num {
    font-size: 20px;
    font-weight: 700;
    line-height: 1.1;
  }

  .d-rem {
    font-size: 10px;
    color: var(--text-muted);
  }

  .digit-btn.locked .d-rem {
    color: rgba(255, 255, 255, 0.85);
  }
</style>
