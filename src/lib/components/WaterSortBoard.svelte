<script lang="ts">
  import {
    canPour,
    isTubeComplete,
    SORT_COLORS,
    TUBE_CAPACITY,
    type WaterSortMove,
    type WaterSortState
  } from '../puzzles/waterSort';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    board: WaterSortState;
    hintMove: WaterSortMove | null;
    onMove: (move: WaterSortMove) => void;
  }

  let { board, hintMove, onMove }: Props = $props();

  let selectedTube = $state<number | null>(null);

  function handleTubeTap(idx: number) {
    if (selectedTube === null) {
      if (board.tubes[idx].length === 0 || isTubeComplete(board.tubes[idx])) {
        haptics.illegal();
        return;
      }
      selectedTube = idx;
      haptics.pickup();
      sound.tap();
      return;
    }

    if (selectedTube === idx) {
      selectedTube = null;
      haptics.tap();
      return;
    }

    if (canPour(board.tubes, selectedTube, idx)) {
      const from = selectedTube;
      selectedTube = null;
      haptics.drop();
      sound.move();
      onMove({ type: 'pour', from, to: idx });
    } else if (board.tubes[idx].length > 0 && !isTubeComplete(board.tubes[idx])) {
      selectedTube = idx;
      haptics.pickup();
      sound.tap();
    } else {
      selectedTube = null;
      haptics.illegal();
      sound.illegal();
    }
  }
</script>

<div class="sort-wrap">
  <div class="tubes-grid" style:--cols={board.tubes.length <= 8 ? 4 : 6}>
    {#each board.tubes as tube, idx (idx)}
      {@const isSel = selectedTube === idx}
      {@const isDone = isTubeComplete(tube)}
      {@const isLegalTarget = selectedTube !== null && canPour(board.tubes, selectedTube, idx)}
      {@const isHintFrom = hintMove?.from === idx}
      {@const isHintTo = hintMove?.to === idx}
      <button
        class={[
          'tube-btn',
          isSel && 'selected',
          isDone && 'complete',
          isLegalTarget && 'legal',
          (isHintFrom || isHintTo) && 'hinted'
        ]}
        onclick={() => handleTubeTap(idx)}
        aria-label={`Tube ${idx + 1} with ${tube.length} layers`}
      >
        <div class="tube-glass">
          <div class="tube-rim"></div>
          <div class="liquid-stack">
            {#each tube as colorIdx, layerIdx (layerIdx)}
              <div
                class="liquid-layer"
                style:background={SORT_COLORS[colorIdx % SORT_COLORS.length]}
                style:height={`${100 / TUBE_CAPACITY}%`}
              ></div>
            {/each}
          </div>
          {#if isDone}
            <span class="done-star">★</span>
          {/if}
        </div>
      </button>
    {/each}
  </div>
  <p class="sort-tip">Tap a tube to pick up, then tap another to pour matching colors</p>
</div>

<style>
  .sort-wrap {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 16px 12px;
    gap: 18px;
  }

  .tubes-grid {
    width: min(100%, 420px);
    display: grid;
    grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
    gap: 18px 12px;
    justify-items: center;
  }

  .tube-btn {
    padding: 6px;
    transition: transform 160ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .tube-btn.selected {
    transform: translateY(-16px) scale(1.04);
  }

  .tube-glass {
    width: 56px;
    height: 158px;
    border: 2.5px solid rgba(255, 255, 255, 0.32);
    border-top: none;
    border-radius: 6px 6px 28px 28px;
    background: linear-gradient(90deg, rgba(255, 255, 255, 0.09) 0%, rgba(255, 255, 255, 0.02) 40%, rgba(255, 255, 255, 0.07) 100%);
    position: relative;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    box-shadow: inset 0 -4px 12px rgba(0, 0, 0, 0.45), 0 8px 20px rgba(0, 0, 0, 0.35);
    transition: border-color 140ms ease, box-shadow 140ms ease;
  }

  .tube-btn.selected .tube-glass {
    border-color: var(--accent);
    box-shadow: 0 0 20px rgba(59, 130, 246, 0.45);
  }

  .tube-btn.legal .tube-glass {
    border-color: var(--success);
  }

  .tube-btn.hinted .tube-glass {
    border-color: var(--warning);
    box-shadow: 0 0 18px rgba(245, 158, 11, 0.5);
  }

  .tube-btn.complete .tube-glass {
    border-color: rgba(34, 197, 94, 0.7);
  }

  .tube-rim {
    position: absolute;
    top: 0;
    left: -2px;
    right: -2px;
    height: 5px;
    border-bottom: 2px solid rgba(255, 255, 255, 0.25);
  }

  .liquid-stack {
    width: 100%;
    height: 88%;
    display: flex;
    flex-direction: column-reverse;
  }

  .liquid-layer {
    width: 100%;
    box-shadow: inset 0 2px 0 rgba(255, 255, 255, 0.32);
    transition: height 160ms ease;
    animation: layerIn 180ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  @keyframes layerIn {
    0% {
      transform: scaleY(0.2);
      transform-origin: bottom;
    }
    100% {
      transform: scaleY(1);
    }
  }

  .done-star {
    position: absolute;
    top: 8px;
    left: 50%;
    transform: translateX(-50%);
    color: #fff;
    font-size: 16px;
    text-shadow: 0 2px 8px rgba(0, 0, 0, 0.6);
  }

  .sort-tip {
    margin: 0;
    font-size: 12px;
    color: var(--text-muted);
    text-align: center;
  }
</style>
