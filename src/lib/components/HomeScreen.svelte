<script lang="ts">
  import { GAME_BY_ID, GAMES } from '../core/games';
  import { getLocalDateString } from '../core/rng';
  import type { GameFamily, GameId, GameSave } from '../core/types';

  interface Props {
    saves: Partial<Record<GameId, GameSave>>;
    favorites: GameId[];
    onSelectGame: (gameId: GameId) => void;
    onPlayDaily: (gameId: GameId) => void;
    onToggleFavorite: (gameId: GameId) => void;
    onOpenStats: () => void;
    onOpenSettings: () => void;
  }

  let {
    saves,
    favorites,
    onSelectGame,
    onPlayDaily,
    onToggleFavorite,
    onOpenStats,
    onOpenSettings
  }: Props = $props();

  let filter = $state<'all' | GameFamily>('all');
  let searchQuery = $state('');

  let normalizedQuery = $derived(searchQuery.trim().toLowerCase());
  let isSearching = $derived(normalizedQuery.length > 0);

  function matchesSearch(g: (typeof GAMES)[number], q: string): boolean {
    if (!q) return true;
    return (
      g.name.toLowerCase().includes(q) ||
      g.tagline.toLowerCase().includes(q) ||
      g.family.toLowerCase().includes(q)
    );
  }

  let favSet = $derived(new Set(favorites));
  let allRoguelikes = $derived(GAMES.filter((g) => g.family === 'roguelike'));
  let allArcade = $derived(GAMES.filter((g) => g.family === 'arcade'));
  let allBoards = $derived(GAMES.filter((g) => g.family === 'board'));
  let allSolitaires = $derived(GAMES.filter((g) => g.family === 'solitaire'));
  let allPuzzles = $derived(GAMES.filter((g) => g.family === 'puzzle'));

  let favGames = $derived(GAMES.filter((g) => favSet.has(g.id) && matchesSearch(g, normalizedQuery)));
  let roguelikes = $derived(allRoguelikes.filter((g) => matchesSearch(g, normalizedQuery)));
  let arcade = $derived(allArcade.filter((g) => matchesSearch(g, normalizedQuery)));
  let boards = $derived(allBoards.filter((g) => matchesSearch(g, normalizedQuery)));
  let solitaires = $derived(allSolitaires.filter((g) => matchesSearch(g, normalizedQuery)));
  let puzzles = $derived(allPuzzles.filter((g) => matchesSearch(g, normalizedQuery)));
  let today = $derived(getLocalDateString());

  let visibleCount = $derived(
    ((filter === 'all' || filter === 'roguelike') ? roguelikes.length : 0) +
      ((filter === 'all' || filter === 'arcade') ? arcade.length : 0) +
      ((filter === 'all' || filter === 'board') ? boards.length : 0) +
      ((filter === 'all' || filter === 'solitaire') ? solitaires.length : 0) +
      ((filter === 'all' || filter === 'puzzle') ? puzzles.length : 0)
  );

  let mostRecentActive = $derived.by(() => {
    const active = Object.values(saves).filter(
      (s): s is GameSave =>
        Boolean(
          s &&
            GAME_BY_ID[s.gameId]?.family !== 'arcade' &&
            GAME_BY_ID[s.gameId]?.family !== 'board' &&
            GAME_BY_ID[s.gameId]?.family !== 'roguelike' &&
            s.status === 'playing' &&
            s.moveIndex > 0
        )
    );
    if (active.length === 0) return null;
    active.sort((a, b) => b.updatedAt - a.updatedAt);
    return active[0];
  });

  function getActiveSave(gameId: GameId): GameSave | null {
    const s = saves[gameId];
    return s && s.status === 'playing' && s.moveIndex > 0 ? s : null;
  }

  function playRandom() {
    const pick = GAMES[Math.floor(Math.random() * GAMES.length)];
    onSelectGame(pick.id);
  }
</script>

<div class="home-screen">
  <header class="home-header">
    <div>
      <h1>Pocket Arcade</h1>
      <p class="subtitle">{GAMES.length} Offline Games · Zero Network · {today}</p>
    </div>
    <div class="header-actions">
      <button class="hdr-btn" onclick={playRandom} aria-label="Random game" title="Surprise me">🎲</button>
      <button class="hdr-btn" onclick={onOpenStats} aria-label="Stats">📊</button>
      <button class="hdr-btn" onclick={onOpenSettings} aria-label="Settings">⚙</button>
    </div>
  </header>

  <div class="filter-bar" role="tablist">
    <button class={['f-pill', filter === 'all' && 'active']} onclick={() => (filter = 'all')}>
      All ({GAMES.length})
    </button>
    <button class={['f-pill', 'roguelike', filter === 'roguelike' && 'active']} onclick={() => (filter = 'roguelike')}>
      Roguelikes ({allRoguelikes.length})
    </button>
    <button class={['f-pill', 'arcade', filter === 'arcade' && 'active']} onclick={() => (filter = 'arcade')}>
      Arcade ({allArcade.length})
    </button>
    <button class={['f-pill', 'board', filter === 'board' && 'active']} onclick={() => (filter = 'board')}>
      Board ({allBoards.length})
    </button>
    <button class={['f-pill', 'solitaire', filter === 'solitaire' && 'active']} onclick={() => (filter = 'solitaire')}>
      Solitaire ({allSolitaires.length})
    </button>
    <button class={['f-pill', 'puzzle', filter === 'puzzle' && 'active']} onclick={() => (filter = 'puzzle')}>
      Puzzles ({allPuzzles.length})
    </button>
  </div>

  <div class="search-wrap">
    <div class="search-box">
      <span class="search-icon" aria-hidden="true">🔍</span>
      <input
        class="search-input"
        type="search"
        bind:value={searchQuery}
        placeholder={`Search ${GAMES.length} games...`}
        aria-label="Search games"
        autocomplete="off"
        spellcheck="false"
      />
      {#if isSearching}
        <button
          class="search-clear"
          onclick={() => (searchQuery = '')}
          aria-label="Clear search"
          title="Clear search"
        >✕</button>
      {/if}
    </div>
  </div>

  <main class="home-scroll">
    {#if visibleCount === 0}
      <div class="empty-state">
        <div class="empty-icon">🎮</div>
        <div class="empty-title">No games match "{searchQuery.trim()}"</div>
        <p class="empty-sub">
          {#if filter !== 'all'}
            Try searching across all categories or clearing your search.
          {:else}
            Try a different title, genre, or keyword.
          {/if}
        </p>
        <div class="empty-actions">
          {#if filter !== 'all'}
            <button class="pill-btn" onclick={() => (filter = 'all')}>Show All Categories</button>
          {/if}
          {#if isSearching}
            <button class="pill-btn primary" onclick={() => (searchQuery = '')}>Clear Search</button>
          {/if}
        </div>
      </div>
    {/if}

    {#if mostRecentActive && filter === 'all' && !isSearching}
      {@const meta = GAME_BY_ID[mostRecentActive.gameId]}
      <button class="continue-hero" onclick={() => onSelectGame(mostRecentActive.gameId)}>
        <div class="hero-left">
          <span class="hero-icon">{meta.icon}</span>
          <div>
            <div class="hero-eyebrow">Continue Playing</div>
            <div class="hero-title">{meta.name}</div>
            <div class="hero-meta">
              {mostRecentActive.moveIndex} moves · Seed #{mostRecentActive.seed}
            </div>
          </div>
        </div>
        <span class="hero-arrow">→</span>
      </button>
    {/if}

    {#if favGames.length > 0 && filter === 'all' && !isSearching}
      <section class="group">
        <h2 class="h-fav">★ Pinned Favorites</h2>
        <div class="game-grid">
          {#each favGames as game (game.id)}
            <div class={['game-card', `fam-${game.family}`]}>
              <button class="card-main" onclick={() => onSelectGame(game.id)}>
                <div class="card-top">
                  <span class={['icon-badge', game.family]}>{game.icon}</span>
                  <span
                    class="star-btn starred"
                    role="button"
                    tabindex="0"
                    onclick={(e) => { e.stopPropagation(); onToggleFavorite(game.id); }}
                    onkeydown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); onToggleFavorite(game.id); } }}
                    aria-label="Unpin favorite"
                  >★</span>
                </div>
                <div class="game-name">{game.name}</div>
                <div class="game-tag">{game.tagline}</div>
              </button>
            </div>
          {/each}
        </div>
      </section>
    {/if}

    {#if (filter === 'all' || filter === 'roguelike') && roguelikes.length > 0}
      <section class="group">
        <h2 class="h-roguelike">♛ Deep Roguelikes</h2>
        <div class="rogue-grid">
          {#each roguelikes as game (game.id)}
            <div class="rogue-banner-card">
              <button class="rogue-banner-btn" onclick={() => onSelectGame(game.id)}>
                {#if game.banner}
                  <img class="banner-img" src={game.banner} alt={game.name} loading="lazy" />
                {/if}
                <div class="banner-scrim"></div>
                <div class="banner-top">
                  <span class="icon-badge roguelike">{game.icon}</span>
                  <span
                    class={['star-btn', favSet.has(game.id) && 'starred']}
                    role="button"
                    tabindex="0"
                    onclick={(e) => { e.stopPropagation(); onToggleFavorite(game.id); }}
                    onkeydown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); onToggleFavorite(game.id); } }}
                    aria-label="Toggle favorite"
                  >{favSet.has(game.id) ? '★' : '☆'}</span>
                </div>
                <div class="banner-bottom">
                  <div class="game-name">{game.name}</div>
                  <div class="game-tag">{game.tagline}</div>
                </div>
              </button>
            </div>
          {/each}
        </div>
      </section>
    {/if}

    {#if (filter === 'all' || filter === 'arcade') && arcade.length > 0}
      <section class="group">
        <h2 class="h-arcade">⚡ Offline Arcade</h2>
        <div class="game-grid">
          {#each arcade as game (game.id)}
            <div class="game-card fam-arcade">
              <button class="card-main" onclick={() => onSelectGame(game.id)}>
                <div class="card-top">
                  <span class="icon-badge arcade">{game.icon}</span>
                  <span
                    class={['star-btn', favSet.has(game.id) && 'starred']}
                    role="button"
                    tabindex="0"
                    onclick={(e) => { e.stopPropagation(); onToggleFavorite(game.id); }}
                    onkeydown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); onToggleFavorite(game.id); } }}
                    aria-label="Toggle favorite"
                  >{favSet.has(game.id) ? '★' : '☆'}</span>
                </div>
                <div class="game-name">{game.name}</div>
                <div class="game-tag">{game.tagline}</div>
              </button>
            </div>
          {/each}
        </div>
      </section>
    {/if}

    {#if (filter === 'all' || filter === 'board') && boards.length > 0}
      <section class="group">
        <h2 class="h-board">♟ Board Games (AI & 2P)</h2>
        <div class="game-grid">
          {#each boards as game (game.id)}
            <div class="game-card fam-board">
              <button class="card-main" onclick={() => onSelectGame(game.id)}>
                <div class="card-top">
                  <span class="icon-badge board">{game.icon}</span>
                  <span
                    class={['star-btn', favSet.has(game.id) && 'starred']}
                    role="button"
                    tabindex="0"
                    onclick={(e) => { e.stopPropagation(); onToggleFavorite(game.id); }}
                    onkeydown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); onToggleFavorite(game.id); } }}
                    aria-label="Toggle favorite"
                  >{favSet.has(game.id) ? '★' : '☆'}</span>
                </div>
                <div class="game-name">{game.name}</div>
                <div class="game-tag">{game.tagline}</div>
              </button>
            </div>
          {/each}
        </div>
      </section>
    {/if}

    {#if (filter === 'all' || filter === 'solitaire') && solitaires.length > 0}
      <section class="group">
        <h2 class="h-solitaire">♠ Solitaire</h2>
        <div class="game-grid">
          {#each solitaires as game (game.id)}
            {@const activeSave = getActiveSave(game.id)}
            <div class={['game-card', 'fam-solitaire', activeSave && 'active']}>
              <button class="card-main" onclick={() => onSelectGame(game.id)}>
                <div class="card-top">
                  <span class="icon-badge solitaire">{game.icon}</span>
                  <div class="card-top-r">
                    {#if activeSave}
                      <span class="badge">{activeSave.moveIndex}m</span>
                    {/if}
                    <span
                      class={['star-btn', favSet.has(game.id) && 'starred']}
                      role="button"
                      tabindex="0"
                      onclick={(e) => { e.stopPropagation(); onToggleFavorite(game.id); }}
                      onkeydown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); onToggleFavorite(game.id); } }}
                      aria-label="Toggle favorite"
                    >{favSet.has(game.id) ? '★' : '☆'}</span>
                  </div>
                </div>
                <div class="game-name">{game.name}</div>
                <div class="game-tag">{game.tagline}</div>
              </button>
              <button
                class="daily-chip"
                onclick={() => onPlayDaily(game.id)}
                title="Play today's daily deal"
              >
                Daily ✦
              </button>
            </div>
          {/each}
        </div>
      </section>
    {/if}

    {#if (filter === 'all' || filter === 'puzzle') && puzzles.length > 0}
      <section class="group">
        <h2 class="h-puzzle">▦ Grid & Brain Puzzles</h2>
        <div class="game-grid">
          {#each puzzles as game (game.id)}
            {@const activeSave = getActiveSave(game.id)}
            <div class={['game-card', 'fam-puzzle', activeSave && 'active']}>
              <button class="card-main" onclick={() => onSelectGame(game.id)}>
                <div class="card-top">
                  <span class="icon-badge puzzle">{game.icon}</span>
                  <div class="card-top-r">
                    {#if activeSave}
                      <span class="badge">{activeSave.moveIndex}m</span>
                    {/if}
                    <span
                      class={['star-btn', favSet.has(game.id) && 'starred']}
                      role="button"
                      tabindex="0"
                      onclick={(e) => { e.stopPropagation(); onToggleFavorite(game.id); }}
                      onkeydown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); onToggleFavorite(game.id); } }}
                      aria-label="Toggle favorite"
                    >{favSet.has(game.id) ? '★' : '☆'}</span>
                  </div>
                </div>
                <div class="game-name">{game.name}</div>
                <div class="game-tag">{game.tagline}</div>
              </button>
              <button
                class="daily-chip"
                onclick={() => onPlayDaily(game.id)}
                title="Play today's daily puzzle"
              >
                Daily ✦
              </button>
            </div>
          {/each}
        </div>
      </section>
    {/if}
  </main>
</div>

<style>
  .home-screen {
    height: 100%;
    display: flex;
    flex-direction: column;
    padding-top: var(--safe-top);
    background:
      radial-gradient(ellipse at 15% 0%, rgba(236, 72, 153, 0.12), transparent 45%),
      radial-gradient(ellipse at 85% 5%, rgba(56, 189, 248, 0.12), transparent 45%),
      var(--bg);
  }

  .home-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 16px 10px;
    flex-shrink: 0;
  }

  .home-header h1 {
    margin: 0;
    font-size: 23px;
    font-weight: 900;
    letter-spacing: -0.03em;
  }

  .subtitle {
    margin: 2px 0 0;
    font-size: 12px;
    color: var(--text-muted);
  }

  .header-actions {
    display: flex;
    gap: 6px;
  }

  .hdr-btn {
    width: 38px;
    height: 38px;
    border-radius: 11px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    box-shadow: inset 0 1px 0 var(--glass-highlight);
    font-size: 17px;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: transform 95ms ease, border-color 120ms ease;
  }

  .hdr-btn:active {
    transform: scale(0.92);
  }

  .filter-bar {
    display: flex;
    gap: 6px;
    padding: 4px calc(14px + var(--safe-right)) 10px calc(14px + var(--safe-left));
    overflow-x: auto;
    flex-shrink: 0;
    scrollbar-width: none;
    -ms-overflow-style: none;
    -webkit-overflow-scrolling: touch;
  }

  .filter-bar::-webkit-scrollbar {
    display: none;
  }

  .f-pill {
    padding: 6px 12px;
    border-radius: 999px;
    background: var(--surface);
    border: 1px solid var(--border);
    box-shadow: inset 0 1px 0 var(--glass-highlight);
    font-size: 12px;
    font-weight: 700;
    color: var(--text-muted);
    white-space: nowrap;
    transition: transform 100ms ease, background 140ms ease, border-color 140ms ease, color 140ms ease;
  }

  .f-pill:active {
    transform: scale(0.95);
  }

  .f-pill.active {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.25), 0 3px 10px var(--accent-soft);
  }

  .f-pill.roguelike.active { background: var(--roguelike-accent); border-color: var(--roguelike-accent); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.25), 0 3px 12px rgba(168, 85, 247, 0.35); }
  .f-pill.arcade.active { background: var(--arcade-accent); border-color: var(--arcade-accent); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.25), 0 3px 12px rgba(236, 72, 153, 0.35); }
  .f-pill.board.active { background: var(--board-accent); border-color: var(--board-accent); color: #0f172a; box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35), 0 3px 12px rgba(245, 158, 11, 0.35); }
  .f-pill.solitaire.active { background: var(--solitaire-accent); border-color: var(--solitaire-accent); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.25), 0 3px 12px rgba(16, 185, 129, 0.35); }
  .f-pill.puzzle.active { background: var(--puzzle-accent); border-color: var(--puzzle-accent); color: #041018; box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35), 0 3px 12px rgba(56, 189, 248, 0.35); }

  .search-wrap {
    padding: 0 calc(14px + var(--safe-right)) 10px calc(14px + var(--safe-left));
    border-bottom: 1px solid var(--border);
    flex-shrink: 0;
  }

  .search-box {
    position: relative;
    display: flex;
    align-items: center;
  }

  .search-icon {
    position: absolute;
    left: 11px;
    font-size: 13px;
    opacity: 0.72;
    pointer-events: none;
  }

  .search-input {
    width: 100%;
    height: 36px;
    padding: 0 34px 0 33px;
    border-radius: 11px;
    background: var(--surface);
    border: 1px solid var(--border);
    box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.2);
    font-size: 13.5px;
    color: var(--text);
  }

  .search-input::placeholder {
    color: var(--text-muted);
    opacity: 0.85;
  }

  .search-input::-webkit-search-cancel-button {
    -webkit-appearance: none;
    appearance: none;
  }

  .search-clear {
    position: absolute;
    right: 6px;
    width: 24px;
    height: 24px;
    border-radius: 999px;
    background: var(--surface-3);
    color: var(--text-muted);
    font-size: 11px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: transform 90ms ease, color 120ms ease;
  }

  .search-clear:active {
    transform: scale(0.9);
  }

  .empty-state {
    margin: 20px auto;
    padding: 28px 20px;
    max-width: 360px;
    width: 100%;
    text-align: center;
    border-radius: 18px;
    background: var(--surface);
    border: 1px dashed var(--border);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
  }

  .empty-icon {
    font-size: 32px;
    opacity: 0.8;
  }

  .empty-title {
    font-size: 16px;
    font-weight: 800;
  }

  .empty-sub {
    margin: 0;
    font-size: 13px;
    color: var(--text-muted);
    line-height: 1.4;
  }

  .empty-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
    margin-top: 8px;
  }

  .home-scroll {
    flex: 1;
    overflow-y: auto;
    padding: 14px calc(14px + var(--safe-right)) calc(24px + var(--safe-bottom)) calc(14px + var(--safe-left));
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  .continue-hero {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 16px;
    border-radius: 18px;
    background:
      radial-gradient(circle at 0% 0%, rgba(59, 130, 246, 0.28), transparent 55%),
      radial-gradient(circle at 100% 100%, rgba(16, 185, 129, 0.16), transparent 55%),
      var(--surface);
    border: 1px solid rgba(59, 130, 246, 0.5);
    box-shadow:
      inset 0 1px 0 var(--glass-highlight),
      0 8px 22px rgba(0, 0, 0, 0.3);
    text-align: left;
    transition: transform 110ms ease, border-color 140ms ease, box-shadow 140ms ease;
  }

  .continue-hero:active {
    transform: scale(0.98);
  }

  .hero-left { display: flex; align-items: center; gap: 14px; }
  .hero-icon { font-size: 28px; line-height: 1; }
  .hero-eyebrow { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: var(--accent); }
  .hero-title { font-size: 18px; font-weight: 800; line-height: 1.2; }
  .hero-meta { font-size: 12px; color: var(--text-muted); margin-top: 2px; }
  .hero-arrow { font-size: 22px; font-weight: 700; color: var(--accent); }

  .group h2 {
    margin: 0 0 10px 2px;
    font-size: 13px;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    font-weight: 800;
  }

  .h-fav { color: #facc15; }
  .h-roguelike { color: #c084fc; }
  .h-arcade { color: var(--arcade-accent); }
  .h-board { color: var(--board-accent); }
  .h-solitaire { color: var(--solitaire-accent); }
  .h-puzzle { color: var(--puzzle-accent); }

  .game-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  @media (min-width: 640px) {
    .game-grid {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }

  .game-card {
    position: relative;
    background: linear-gradient(165deg, var(--surface-2) 0%, var(--surface) 100%);
    border: 1px solid var(--border);
    border-radius: 17px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    box-shadow:
      inset 0 1px 0 var(--glass-highlight),
      0 6px 18px rgba(0, 0, 0, 0.3);
    transition: transform 130ms cubic-bezier(0.22, 1, 0.36, 1), border-color 150ms ease, box-shadow 150ms ease;
  }

  .game-card.fam-roguelike {
    border-color: rgba(168, 85, 247, 0.44);
    background:
      radial-gradient(120% 85% at 0% 0%, rgba(168, 85, 247, 0.24) 0%, transparent 58%),
      radial-gradient(90% 70% at 100% 100%, rgba(192, 132, 252, 0.1) 0%, transparent 60%),
      linear-gradient(165deg, var(--surface-2) 0%, var(--surface) 100%);
  }

  .game-card.fam-arcade {
    border-color: rgba(236, 72, 153, 0.38);
    background:
      radial-gradient(120% 85% at 0% 0%, rgba(236, 72, 153, 0.22) 0%, transparent 56%),
      radial-gradient(90% 75% at 100% 100%, rgba(244, 114, 182, 0.1) 0%, transparent 60%),
      linear-gradient(165deg, var(--surface-2) 0%, var(--surface) 100%);
  }

  .game-card.fam-board {
    border-color: rgba(245, 158, 11, 0.38);
    background:
      radial-gradient(120% 85% at 0% 0%, rgba(245, 158, 11, 0.2) 0%, transparent 56%),
      radial-gradient(90% 75% at 100% 100%, rgba(251, 191, 36, 0.09) 0%, transparent 60%),
      linear-gradient(165deg, var(--surface-2) 0%, var(--surface) 100%);
  }

  .game-card.fam-solitaire {
    border-color: rgba(16, 185, 129, 0.36);
    background:
      radial-gradient(120% 85% at 0% 0%, rgba(16, 185, 129, 0.2) 0%, transparent 56%),
      radial-gradient(90% 75% at 100% 100%, rgba(52, 211, 153, 0.09) 0%, transparent 60%),
      linear-gradient(165deg, var(--surface-2) 0%, var(--surface) 100%);
  }

  .game-card.fam-puzzle {
    border-color: rgba(56, 189, 248, 0.36);
    background:
      radial-gradient(120% 85% at 0% 0%, rgba(56, 189, 248, 0.2) 0%, transparent 56%),
      radial-gradient(90% 75% at 100% 100%, rgba(125, 211, 252, 0.09) 0%, transparent 60%),
      linear-gradient(165deg, var(--surface-2) 0%, var(--surface) 100%);
  }

  .game-card.active {
    border-color: var(--accent);
    box-shadow:
      inset 0 1px 0 var(--glass-highlight),
      0 0 0 1px var(--accent-soft),
      0 6px 18px rgba(0, 0, 0, 0.32);
  }

  @media (hover: hover) {
    .game-card:hover {
      transform: translateY(-2px);
      box-shadow:
        inset 0 1px 0 rgba(255, 255, 255, 0.14),
        0 10px 26px rgba(0, 0, 0, 0.42);
    }
    .game-card.fam-arcade:hover { border-color: rgba(236, 72, 153, 0.65); }
    .game-card.fam-board:hover { border-color: rgba(245, 158, 11, 0.65); }
    .game-card.fam-solitaire:hover { border-color: rgba(16, 185, 129, 0.65); }
    .game-card.fam-puzzle:hover { border-color: rgba(56, 189, 248, 0.65); }
    .game-card.fam-roguelike:hover { border-color: rgba(168, 85, 247, 0.72); }
  }

  .game-card:active {
    transform: scale(0.97);
    box-shadow:
      inset 0 1px 0 var(--glass-highlight),
      0 3px 10px rgba(0, 0, 0, 0.28);
  }

  .card-main {
    padding: 12px 12px 11px;
    text-align: left;
    display: flex;
    flex-direction: column;
    gap: 5px;
    flex: 1;
  }

  .card-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 4px;
  }

  .card-top-r {
    display: flex;
    align-items: center;
    gap: 5px;
  }

  .icon-badge {
    width: 36px;
    height: 36px;
    border-radius: 11px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 19px;
    font-weight: 800;
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 3px 8px rgba(0, 0, 0, 0.22);
  }

  .icon-badge.roguelike { background: rgba(168, 85, 247, 0.22); color: #d8b4fe; border: 1px solid rgba(168, 85, 247, 0.45); }
  .icon-badge.arcade { background: rgba(236, 72, 153, 0.22); color: #f472b6; border: 1px solid rgba(236, 72, 153, 0.42); }
  .icon-badge.board { background: rgba(245, 158, 11, 0.22); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.42); }
  .icon-badge.solitaire { background: rgba(16, 185, 129, 0.2); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.38); }
  .icon-badge.puzzle { background: rgba(56, 189, 248, 0.2); color: #38bdf8; border: 1px solid rgba(56, 189, 248, 0.38); }

  .star-btn {
    font-size: 18px;
    line-height: 1;
    color: var(--text-muted);
    padding: 2px 4px;
    opacity: 0.65;
    transition: transform 100ms ease, opacity 120ms ease;
  }

  .star-btn:active {
    transform: scale(0.85);
  }

  .star-btn.starred {
    color: #facc15;
    opacity: 1;
  }

  .badge {
    font-size: 10px;
    font-weight: 700;
    padding: 2px 7px;
    border-radius: 999px;
    background: var(--accent-soft);
    color: var(--accent);
  }

  .game-name { font-size: 15.5px; font-weight: 800; letter-spacing: -0.015em; }
  .game-tag { font-size: 12px; color: var(--text-muted); line-height: 1.32; }

  .daily-chip {
    border-top: 1px solid rgba(255, 255, 255, 0.06);
    padding: 7px 12px;
    font-size: 11px;
    font-weight: 700;
    color: var(--text-muted);
    text-align: right;
    background: rgba(255, 255, 255, 0.03);
    transition: background 120ms ease, color 120ms ease;
  }

  .daily-chip:active {
    background: rgba(255, 255, 255, 0.08);
    color: var(--text);
  }

  .rogue-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  @media (min-width: 520px), (orientation: landscape) {
    .rogue-grid {
      grid-template-columns: repeat(auto-fill, minmax(165px, 1fr));
    }
  }

  .rogue-banner-card {
    border-radius: 17px;
    overflow: hidden;
    border: 1.5px solid rgba(168, 85, 247, 0.46);
    background: var(--surface-2);
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.14),
      0 8px 22px rgba(0, 0, 0, 0.42);
    transition: transform 130ms cubic-bezier(0.22, 1, 0.36, 1), border-color 150ms ease, box-shadow 150ms ease;
  }

  @media (hover: hover) {
    .rogue-banner-card:hover {
      transform: translateY(-2px);
      border-color: rgba(192, 132, 252, 0.8);
      box-shadow:
        inset 0 1px 0 rgba(255, 255, 255, 0.2),
        0 12px 28px rgba(0, 0, 0, 0.52);
    }

    .rogue-banner-card:hover .banner-img {
      transform: scale(1.04);
    }
  }

  .rogue-banner-card:active {
    transform: scale(0.97);
    border-color: #facc15;
  }

  .rogue-banner-btn {
    position: relative;
    width: 100%;
    aspect-ratio: 16 / 10;
    padding: 10px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    text-align: left;
    background: transparent;
    border: none;
    overflow: hidden;
  }

  .banner-img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    z-index: 0;
    transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .banner-scrim {
    position: absolute;
    inset: 0;
    background: linear-gradient(180deg, rgba(6, 9, 20, 0.22) 0%, rgba(6, 9, 20, 0.52) 50%, rgba(6, 9, 20, 0.94) 100%);
    z-index: 1;
  }

  .banner-top,
  .banner-bottom {
    position: relative;
    z-index: 2;
  }

  .banner-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .banner-top .star-btn {
    width: 28px;
    height: 28px;
    border-radius: 999px;
    background: rgba(6, 9, 20, 0.62);
    backdrop-filter: blur(4px);
    -webkit-backdrop-filter: blur(4px);
    display: flex;
    align-items: center;
    justify-content: center;
    opacity: 0.92;
  }

  .banner-bottom .game-name {
    color: #fff;
    text-shadow: 0 2px 8px rgba(0, 0, 0, 0.9);
  }

  .banner-bottom .game-tag {
    color: rgba(226, 232, 240, 0.88);
    text-shadow: 0 1px 4px rgba(0, 0, 0, 0.9);
  }

  @media (orientation: landscape) and (max-height: 500px) {
    .home-header {
      padding: 8px calc(14px + var(--safe-right)) 6px calc(14px + var(--safe-left));
    }

    .home-header h1 {
      font-size: 19px;
    }

    .hdr-btn {
      width: 34px;
      height: 34px;
      font-size: 15px;
    }

    .filter-bar {
      padding-bottom: 7px;
    }

    .search-wrap {
      padding-bottom: 7px;
    }

    .search-input {
      height: 32px;
      font-size: 13px;
    }
  }
</style>
