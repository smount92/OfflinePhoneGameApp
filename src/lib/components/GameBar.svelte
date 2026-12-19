<script lang="ts">
  interface Props {
    canUndo: boolean;
    canRedo: boolean;
    leftHanded?: boolean;
    onUndo: () => void;
    onRedo: () => void;
    onHint: () => void;
    onRestart: () => void;
    onNewGame: () => void;
    onSettings: () => void;
  }

  let {
    canUndo,
    canRedo,
    leftHanded = false,
    onUndo,
    onRedo,
    onHint,
    onRestart,
    onNewGame,
    onSettings
  }: Props = $props();
</script>

<nav class="game-bar" class:left-handed={leftHanded} aria-label="Game controls">
  <button class="bar-btn" onclick={onUndo} disabled={!canUndo} aria-label="Undo">
    <span class="bar-icon">↶</span>
    <span class="bar-label">Undo</span>
  </button>
  <button class="bar-btn" onclick={onRedo} disabled={!canRedo} aria-label="Redo">
    <span class="bar-icon">↷</span>
    <span class="bar-label">Redo</span>
  </button>
  <button class="bar-btn" onclick={onHint} aria-label="Hint">
    <span class="bar-icon">✦</span>
    <span class="bar-label">Hint</span>
  </button>
  <button class="bar-btn" onclick={onRestart} aria-label="Restart">
    <span class="bar-icon">↺</span>
    <span class="bar-label">Restart</span>
  </button>
  <button class="bar-btn" onclick={onNewGame} aria-label="New game">
    <span class="bar-icon">＋</span>
    <span class="bar-label">New</span>
  </button>
  <button class="bar-btn" onclick={onSettings} aria-label="Settings">
    <span class="bar-icon">⚙</span>
    <span class="bar-label">Rules</span>
  </button>
</nav>

<style>
  .game-bar {
    display: flex;
    align-items: stretch;
    justify-content: space-around;
    background: var(--surface);
    border-top: 1px solid var(--border);
    padding: 6px 4px calc(6px + var(--safe-bottom));
    flex-shrink: 0;
  }

  .game-bar.left-handed {
    flex-direction: row-reverse;
  }

  .bar-btn {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    padding: 6px 2px;
    border-radius: 10px;
    min-height: 48px;
    transition: background 120ms ease, transform 100ms ease;
  }

  .bar-btn:active:not(:disabled) {
    background: var(--surface-2);
    transform: scale(0.94);
  }

  .bar-icon {
    font-size: 19px;
    line-height: 1;
  }

  .bar-label {
    font-size: 11px;
    color: var(--text-muted);
    font-weight: 500;
  }
</style>
