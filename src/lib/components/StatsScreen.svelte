<script lang="ts">
  import { GAME_BY_ID } from '../core/games';
  import type { GameStatsEntry } from '../core/types';

  interface Props {
    stats: Record<string, GameStatsEntry>;
    onClose: () => void;
  }

  let { stats, onClose }: Props = $props();

  let entries = $derived(
    Object.values(stats).sort((a, b) => a.gameId.localeCompare(b.gameId) || a.ruleLabel.localeCompare(b.ruleLabel))
  );

  function fmtTime(ms: number | null): string {
    if (ms === null) return '—';
    const totalSec = Math.floor(ms / 1000);
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }
</script>

<div class="modal-backdrop" onclick={onClose} role="presentation">
  <div class="modal-sheet" onclick={(e) => e.stopPropagation()} role="dialog" aria-label="Statistics">
    <div class="modal-header">
      <h2>Statistics</h2>
      <button class="icon-close" onclick={onClose} aria-label="Close">✕</button>
    </div>

    {#if entries.length === 0}
      <p class="empty-msg">No completed games yet. Stats are recorded per game and rule setting.</p>
    {:else}
      <div class="stats-list">
        {#each entries as entry (entry.key)}
          {@const meta = GAME_BY_ID[entry.gameId]}
          {@const winRate = entry.played > 0 ? Math.round((entry.won / entry.played) * 100) : 0}
          <div class="stat-card">
            <div class="stat-title">
              <span class="g-name">{meta?.name ?? entry.gameId}</span>
              <span class="g-rule">{entry.ruleLabel}</span>
            </div>
            <div class="stat-grid">
              <div><span class="k">Played</span><span class="v">{entry.played}</span></div>
              <div><span class="k">Won</span><span class="v">{entry.won}</span></div>
              <div><span class="k">Win %</span><span class="v">{winRate}%</span></div>
              <div><span class="k">Best Time</span><span class="v">{fmtTime(entry.bestTimeMs)}</span></div>
              <div><span class="k">Fewest</span><span class="v">{entry.fewestMoves ?? '—'}</span></div>
              <div><span class="k">Streak</span><span class="v">{entry.currentStreak} (best {entry.bestStreak})</span></div>
            </div>
          </div>
        {/each}
      </div>
    {/if}
  </div>
</div>

<style>
  .empty-msg {
    margin: 8px 0;
    color: var(--text-muted);
    font-size: 14px;
    line-height: 1.5;
  }

  .stats-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .stat-card {
    background: var(--surface-2);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .stat-title {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
  }

  .g-name {
    font-weight: 700;
    font-size: 15px;
  }

  .g-rule {
    font-size: 12px;
    color: var(--text-muted);
  }

  .stat-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
  }

  .stat-grid > div {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .k {
    font-size: 11px;
    color: var(--text-muted);
  }

  .v {
    font-size: 14px;
    font-weight: 700;
  }
</style>
