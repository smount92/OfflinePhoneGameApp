<script lang="ts">
  import { isTileFree, type MahjongMove, type MahjongState } from '../puzzles/mahjong';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    board: MahjongState;
    hintMove: MahjongMove | null;
    onMove: (move: MahjongMove) => void;
  }

  let { board, hintMove, onMove }: Props = $props();

  let selectedId = $state<number | null>(null);

  let activeTiles = $derived(
    board.tiles
      .filter((t) => !t.removed)
      .sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x)
  );

  let remainingPairs = $derived(Math.floor(activeTiles.length / 2));

  let bounds = $derived.by(() => {
    let maxX = 12;
    let maxY = 16;
    for (const t of board.tiles) {
      if (t.x + 2 > maxX) maxX = t.x + 2;
      if (t.y + 2 > maxY) maxY = t.y + 2;
    }
    return { maxX, maxY };
  });

  function handleTileTap(id: number) {
    const tile = board.tiles[id];
    if (!tile || tile.removed) return;
    if (!isTileFree(board.tiles, tile)) {
      haptics.illegal();
      return;
    }

    if (selectedId === null) {
      selectedId = id;
      haptics.pickup();
      sound.tap();
      return;
    }

    if (selectedId === id) {
      selectedId = null;
      haptics.tap();
      return;
    }

    const first = board.tiles[selectedId];
    if (first && !first.removed && first.kind === tile.kind) {
      const a = selectedId;
      selectedId = null;
      haptics.drop();
      sound.chime();
      onMove({ type: 'match', a, b: id });
    } else {
      selectedId = id;
      haptics.pickup();
      sound.tap();
    }
  }
</script>

<div class="mj-wrap">
  <div class="mj-hud">
    <div class="mj-pill">Pairs Left <strong>{remainingPairs}</strong></div>
  </div>

  <div class="mj-stage" style:--aspect={`${bounds.maxX} / ${bounds.maxY}`}>
    {#each activeTiles as tile (tile.id)}
      {@const free = isTileFree(board.tiles, tile)}
      {@const isSel = selectedId === tile.id}
      {@const isHint = hintMove?.a === tile.id || hintMove?.b === tile.id}
      <button
        class={['mj-tile', !free && 'locked', isSel && 'selected', isHint && 'hinted']}
        style:left={`${(tile.x / bounds.maxX) * 100}%`}
        style:top={`${(tile.y / bounds.maxY) * 100}%`}
        style:width={`${(2 / bounds.maxX) * 100}%`}
        style:height={`${(2 / bounds.maxY) * 100}%`}
        style:z-index={tile.z * 20 + tile.y}
        style:transform={`translate3d(${-tile.z * 3}px, ${-tile.z * 4}px, 0)`}
        onclick={() => handleTileTap(tile.id)}
        aria-label={`Mahjong tile ${tile.label}`}
      >
        <div class="tile-body" style:color={tile.color}>
          <span class="t-main">{tile.label}</span>
          <span class="t-sub">{tile.sub === 'bamboo' ? '🎋' : tile.sub}</span>
        </div>
      </button>
    {/each}
  </div>
</div>

<style>
  .mj-wrap {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 8px 12px;
    gap: 8px;
    background: var(--felt-bg);
  }

  .mj-hud {
    display: flex;
    gap: 8px;
    flex-shrink: 0;
  }

  .mj-pill {
    padding: 5px 12px;
    border-radius: 10px;
    background: rgba(0, 0, 0, 0.45);
    border: 1px solid rgba(255, 255, 255, 0.16);
    font-size: 13px;
  }

  .mj-stage {
    position: relative;
    width: min(100%, 380px);
    max-height: 100%;
    aspect-ratio: var(--aspect);
  }

  .mj-tile {
    position: absolute;
    padding: 2px;
    transition: transform 140ms ease, filter 120ms ease;
  }

  .tile-body {
    width: 100%;
    height: 100%;
    border-radius: 7px;
    background: linear-gradient(155deg, #fffdf7 0%, #f1ebd8 100%);
    border: 1px solid #cbd5e1;
    box-shadow:
      3px 4px 0 #15803d,
      4px 6px 10px rgba(0, 0, 0, 0.55);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 1px;
  }

  .mj-tile.locked .tile-body {
    filter: brightness(0.74);
  }

  .mj-tile.selected .tile-body {
    box-shadow:
      0 0 0 2.5px var(--accent),
      3px 4px 0 var(--accent),
      0 6px 16px rgba(59, 130, 246, 0.65);
  }

  .mj-tile.hinted .tile-body {
    box-shadow:
      0 0 0 2.5px var(--warning),
      3px 4px 0 var(--warning),
      0 6px 16px rgba(245, 158, 11, 0.65);
  }

  .t-main {
    font-size: clamp(16px, 4.6vw, 22px);
    font-weight: 900;
    line-height: 1;
  }

  .t-sub {
    font-size: clamp(10px, 2.8vw, 13px);
    font-weight: 800;
    line-height: 1;
    opacity: 0.85;
  }
</style>
