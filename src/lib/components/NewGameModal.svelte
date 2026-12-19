<script lang="ts">
  import { getLocalDateString, parseSeedInput } from '../core/rng';

  interface Props {
    currentSeed: number;
    hasProgress: boolean;
    onNewRandom: () => void;
    onPlayDaily: () => void;
    onPlaySeed: (seed: number) => void;
    onRestart: () => void;
    onClose: () => void;
  }

  let {
    currentSeed,
    hasProgress,
    onNewRandom,
    onPlayDaily,
    onPlaySeed,
    onRestart,
    onClose
  }: Props = $props();

  let seedText = $state('');
  let pendingAction: (() => void) | null = $state(null);
  let pendingLabel = $state('');

  function requestAction(label: string, fn: () => void) {
    if (hasProgress) {
      pendingLabel = label;
      pendingAction = fn;
    } else {
      fn();
      onClose();
    }
  }

  function handleSeedSubmit(e: SubmitEvent) {
    e.preventDefault();
    const parsed = parseSeedInput(seedText);
    if (parsed !== null) {
      requestAction(`Start seed #${parsed}`, () => onPlaySeed(parsed));
    }
  }
</script>

<div class="modal-backdrop" onclick={onClose} role="presentation">
  <div class="modal-sheet" onclick={(e) => e.stopPropagation()} role="dialog" aria-label="New Game">
    <div class="modal-header">
      <h2>New Game</h2>
      <button class="icon-close" onclick={onClose} aria-label="Close">✕</button>
    </div>

    {#if pendingAction}
      <p class="warn">Discard the game in progress and {pendingLabel.toLowerCase()}?</p>
      <div class="confirm-row">
        <button class="pill-btn" onclick={() => (pendingAction = null)}>Cancel</button>
        <button
          class="pill-btn danger"
          onclick={() => {
            const fn = pendingAction!;
            pendingAction = null;
            fn();
            onClose();
          }}
        >
          Discard & Start
        </button>
      </div>
    {:else}
      <div class="seed-meta">Current seed: <strong>#{currentSeed}</strong></div>

      <button class="pill-btn primary" onclick={() => requestAction('Start a new random game', onNewRandom)}>
        New Random Game
      </button>

      <button class="pill-btn" onclick={() => requestAction(`Play today's daily (${getLocalDateString()})`, onPlayDaily)}>
        Daily Puzzle ({getLocalDateString()})
      </button>

      <button class="pill-btn" onclick={() => requestAction(`Restart seed #${currentSeed}`, onRestart)}>
        Restart Current Deal (#{currentSeed})
      </button>

      <form class="seed-form" onsubmit={handleSeedSubmit}>
        <input
          type="text"
          inputmode="numeric"
          placeholder="Enter seed number..."
          bind:value={seedText}
        />
        <button class="pill-btn" type="submit" disabled={!seedText.trim()}>Play</button>
      </form>
    {/if}
  </div>
</div>

<style>
  .seed-meta {
    font-size: 13px;
    color: var(--text-muted);
  }

  .seed-form {
    display: flex;
    gap: 8px;
  }

  .seed-form input {
    flex: 1;
    min-width: 0;
  }

  .warn {
    margin: 4px 0;
    font-size: 15px;
    line-height: 1.45;
  }

  .confirm-row {
    display: flex;
    gap: 10px;
  }

  .confirm-row .pill-btn {
    flex: 1;
  }
</style>
