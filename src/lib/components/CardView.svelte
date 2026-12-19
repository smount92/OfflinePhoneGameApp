<script lang="ts">
  import { rankLabel, suitSymbol, type Card } from '../cards/types';

  interface Props {
    card: Card;
    fourColor?: boolean;
    compact?: boolean;
    highlighted?: boolean;
    selected?: boolean;
    lifted?: boolean;
  }

  let {
    card,
    fourColor = false,
    compact = false,
    highlighted = false,
    selected = false,
    lifted = false
  }: Props = $props();

  let colorVar = $derived.by(() => {
    if (fourColor) {
      if (card.suit === 'hearts') return 'var(--card-red)';
      if (card.suit === 'diamonds') return 'var(--card-blue)';
      if (card.suit === 'clubs') return 'var(--card-green)';
      return 'var(--card-black)';
    }
    return card.suit === 'hearts' || card.suit === 'diamonds'
      ? 'var(--card-red)'
      : 'var(--card-black)';
  });

  let rank = $derived(rankLabel(card.rank));
  let sym = $derived(suitSymbol(card.suit));
  let isCourt = $derived(card.rank >= 11);
  let isAce = $derived(card.rank === 1);
</script>

<div
  class={[
    'card-shell',
    !card.faceUp && 'face-down',
    compact && 'compact',
    highlighted && 'highlighted',
    selected && 'selected',
    lifted && 'lifted'
  ]}
>
  {#if card.faceUp}
    <div class="card-face" style:color={colorVar}>
      <div class="corner-top">
        <span class="rank">{rank}</span>
        <span class="suit">{sym}</span>
      </div>

      <div class={['center-pip', isCourt && 'court', isAce && 'ace']}>
        {#if isCourt}
          <div class="court-badge">
            <span class="court-rank">{rank}</span>
            <span class="court-suit">{sym}</span>
          </div>
        {:else}
          <span class="pip-suit">{sym}</span>
        {/if}
      </div>

      {#if !compact}
        <div class="corner-bottom" aria-hidden="true">
          <span class="rank">{rank}</span>
          <span class="suit">{sym}</span>
        </div>
      {/if}
    </div>
  {:else}
    <div class="card-back">
      <div class="back-inner">
        <div class="back-emblem"></div>
      </div>
    </div>
  {/if}
</div>

<style>
  .card-shell {
    width: 100%;
    aspect-ratio: 5 / 7;
    border-radius: 8px;
    background: linear-gradient(160deg, #ffffff 0%, var(--card-bg) 70%, #eef2f7 100%);
    border: 1px solid var(--card-border);
    box-shadow:
      0 1px 0 rgba(255, 255, 255, 0.85) inset,
      0 2px 6px rgba(0, 0, 0, 0.44);
    overflow: hidden;
    position: relative;
    transition: box-shadow 150ms ease, border-color 150ms ease;
  }

  .card-shell.compact {
    border-radius: 5.5px;
  }

  .card-shell.lifted {
    box-shadow:
      0 14px 28px rgba(0, 0, 0, 0.58),
      0 4px 10px rgba(0, 0, 0, 0.35);
  }

  .card-shell.highlighted {
    box-shadow:
      0 0 0 2.5px var(--warning),
      0 6px 18px rgba(245, 158, 11, 0.52);
    border-color: var(--warning);
  }

  .card-shell.selected {
    box-shadow:
      0 0 0 2.5px var(--accent),
      0 12px 26px rgba(59, 130, 246, 0.42);
    border-color: var(--accent);
  }

  .card-face {
    width: 100%;
    height: 100%;
    position: relative;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 3px 4px;
  }

  .corner-top,
  .corner-bottom {
    display: flex;
    align-items: center;
    justify-content: space-between;
    line-height: 1;
    font-weight: 800;
    letter-spacing: -0.05em;
  }

  .corner-bottom {
    transform: rotate(180deg);
    opacity: 0.72;
  }

  .rank {
    font-size: clamp(13px, 3.6vw, 20px);
  }

  .suit {
    font-size: clamp(12px, 3.2vw, 18px);
  }

  .compact .corner-top {
    padding: 0;
  }

  .compact .rank {
    font-size: clamp(11px, 2.7vw, 17px);
  }

  .compact .suit {
    font-size: clamp(10px, 2.4vw, 15px);
  }

  .center-pip {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 0;
    padding-top: 3px;
  }

  .pip-suit {
    font-size: clamp(18px, 5.2vw, 34px);
    line-height: 1;
    opacity: 0.9;
  }

  .center-pip.ace .pip-suit {
    font-size: clamp(23px, 6.6vw, 42px);
    filter: drop-shadow(0 1px 1px rgba(0, 0, 0, 0.12));
  }

  .compact .pip-suit {
    font-size: clamp(13px, 3.5vw, 26px);
  }

  .compact .center-pip.ace .pip-suit {
    font-size: clamp(16px, 4.3vw, 30px);
  }

  .court-badge {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    width: 68%;
    height: 62%;
    border-radius: 5px;
    border: 1.5px solid currentColor;
    background: rgba(15, 23, 42, 0.04);
    gap: 1px;
  }

  .court-rank {
    font-size: clamp(13px, 3.8vw, 22px);
    font-weight: 900;
    line-height: 1;
  }

  .court-suit {
    font-size: clamp(11px, 3vw, 17px);
    line-height: 1;
  }

  .compact .court-badge {
    width: 82%;
    height: 74%;
    border-width: 1px;
  }

  .compact .court-rank {
    font-size: clamp(10px, 2.5vw, 15px);
  }

  .compact .court-suit {
    font-size: clamp(9px, 2.2vw, 13px);
  }

  .card-back {
    width: 100%;
    height: 100%;
    background: linear-gradient(145deg, var(--card-back-2), var(--card-back-1));
    padding: 3px;
  }

  .back-inner {
    width: 100%;
    height: 100%;
    border-radius: 5px;
    border: 1px solid rgba(255, 255, 255, 0.22);
    background-image:
      repeating-linear-gradient(
        45deg,
        rgba(255, 255, 255, 0.09) 0,
        rgba(255, 255, 255, 0.09) 2px,
        transparent 2px,
        transparent 7px
      ),
      repeating-linear-gradient(
        -45deg,
        rgba(255, 255, 255, 0.09) 0,
        rgba(255, 255, 255, 0.09) 2px,
        transparent 2px,
        transparent 7px
      );
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .back-emblem {
    width: 34%;
    aspect-ratio: 1;
    border-radius: 3px;
    transform: rotate(45deg);
    border: 1.5px solid rgba(255, 255, 255, 0.28);
    background: rgba(255, 255, 255, 0.06);
  }
</style>
