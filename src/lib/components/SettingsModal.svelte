<script lang="ts">
  import { GAME_BY_ID } from '../core/games';
  import type { GameId, GameRulesMap, GlobalSettings } from '../core/types';

  interface Props {
    globalSettings: GlobalSettings;
    gameRules: GameRulesMap;
    activeGameId: GameId | null;
    onUpdateGlobal: (next: GlobalSettings) => void;
    onUpdateRules: <K extends GameId>(gameId: K, next: GameRulesMap[K]) => void;
    onExportBackup: () => void;
    onImportBackup: (file: File) => void;
    onClose: () => void;
  }

  let {
    globalSettings,
    gameRules,
    activeGameId,
    onUpdateGlobal,
    onUpdateRules,
    onExportBackup,
    onImportBackup,
    onClose
  }: Props = $props();

  let fileInput: HTMLInputElement | undefined = $state();

  function toggleGlobal<K extends keyof GlobalSettings>(key: K) {
    onUpdateGlobal({
      ...globalSettings,
      [key]: !globalSettings[key]
    });
  }

  function handleFileChange(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) {
      onImportBackup(file);
      input.value = '';
    }
  }
</script>

<div class="modal-backdrop" onclick={onClose} role="presentation">
  <div class="modal-sheet" onclick={(e) => e.stopPropagation()} role="dialog" aria-label="Settings">
    <div class="modal-header">
      <h2>{activeGameId ? `${GAME_BY_ID[activeGameId].name} & Settings` : 'Settings'}</h2>
      <button class="icon-close" onclick={onClose} aria-label="Close">✕</button>
    </div>

    {#if activeGameId}
      <section class="sec">
        <h3>Game Rules</h3>
        {#if activeGameId === 'klondike'}
          {@const r = gameRules.klondike}
          <div class="row">
            <span>Draw count</span>
            <div class="seg">
              <button class:active={r.drawCount === 1} onclick={() => onUpdateRules('klondike', { ...r, drawCount: 1 })}>Draw 1</button>
              <button class:active={r.drawCount === 3} onclick={() => onUpdateRules('klondike', { ...r, drawCount: 3 })}>Draw 3</button>
            </div>
          </div>
          <div class="row">
            <span>Stock passes</span>
            <div class="seg">
              <button class:active={r.passLimit === 'unlimited'} onclick={() => onUpdateRules('klondike', { ...r, passLimit: 'unlimited' })}>Unlimited</button>
              <button class:active={r.passLimit === 3} onclick={() => onUpdateRules('klondike', { ...r, passLimit: 3 })}>3 passes</button>
            </div>
          </div>
        {:else if activeGameId === 'spider'}
          {@const r = gameRules.spider}
          <div class="row">
            <span>Suits</span>
            <div class="seg">
              <button class:active={r.suits === 1} onclick={() => onUpdateRules('spider', { ...r, suits: 1 })}>1</button>
              <button class:active={r.suits === 2} onclick={() => onUpdateRules('spider', { ...r, suits: 2 })}>2</button>
              <button class:active={r.suits === 4} onclick={() => onUpdateRules('spider', { ...r, suits: 4 })}>4</button>
            </div>
          </div>
          <label class="toggle-row">
            <span>Allow dealing with empty column</span>
            <input
              type="checkbox"
              checked={r.allowDealWithEmptyColumn}
              onchange={() => onUpdateRules('spider', { ...r, allowDealWithEmptyColumn: !r.allowDealWithEmptyColumn })}
            />
          </label>
        {:else if activeGameId === 'freecell'}
          {@const r = gameRules.freecell}
          <div class="row">
            <span>Free cells</span>
            <div class="seg">
              <button class:active={r.freeCells === 2} onclick={() => onUpdateRules('freecell', { ...r, freeCells: 2 })}>2</button>
              <button class:active={r.freeCells === 3} onclick={() => onUpdateRules('freecell', { ...r, freeCells: 3 })}>3</button>
              <button class:active={r.freeCells === 4} onclick={() => onUpdateRules('freecell', { ...r, freeCells: 4 })}>4</button>
            </div>
          </div>
        {:else if activeGameId === 'forty-thieves'}
          {@const r = gameRules['forty-thieves']}
          <label class="toggle-row">
            <span>Move same-suit runs as shortcut</span>
            <input
              type="checkbox"
              checked={r.moveRuns}
              onchange={() => onUpdateRules('forty-thieves', { ...r, moveRuns: !r.moveRuns })}
            />
          </label>
        {:else if activeGameId === 'yukon' || activeGameId === 'russian' || activeGameId === 'alaska' || activeGameId === 'scorpion'}
          {@const r = gameRules[activeGameId]}
          <div class="row">
            <span>Empty column accepts</span>
            <div class="seg">
              <button class:active={r.emptyColumn === 'king'} onclick={() => onUpdateRules(activeGameId, { emptyColumn: 'king' })}>King only</button>
              <button class:active={r.emptyColumn === 'any'} onclick={() => onUpdateRules(activeGameId, { emptyColumn: 'any' })}>Any card</button>
            </div>
          </div>
        {:else if activeGameId === 'sudoku'}
          {@const r = gameRules.sudoku}
          <div class="row">
            <span>Difficulty</span>
            <div class="seg">
              {#each ['easy', 'medium', 'hard', 'expert'] as const as diff (diff)}
                <button class:active={r.difficulty === diff} onclick={() => onUpdateRules('sudoku', { ...r, difficulty: diff })}>
                  {diff[0].toUpperCase() + diff.slice(1)}
                </button>
              {/each}
            </div>
          </div>
          <label class="toggle-row">
            <span>Auto-candidates</span>
            <input
              type="checkbox"
              checked={r.autoCandidates}
              onchange={() => onUpdateRules('sudoku', { ...r, autoCandidates: !r.autoCandidates })}
            />
          </label>
          <div class="row">
            <span>Mistake checking</span>
            <div class="seg">
              <button class:active={r.mistakeCheck === 'off'} onclick={() => onUpdateRules('sudoku', { ...r, mistakeCheck: 'off' })}>Off</button>
              <button class:active={r.mistakeCheck === 'on-request'} onclick={() => onUpdateRules('sudoku', { ...r, mistakeCheck: 'on-request' })}>Check</button>
              <button class:active={r.mistakeCheck === 'immediate'} onclick={() => onUpdateRules('sudoku', { ...r, mistakeCheck: 'immediate' })}>Live</button>
            </div>
          </div>
        {:else if activeGameId === 'nonogram'}
          {@const r = gameRules.nonogram}
          <div class="row">
            <span>Grid size</span>
            <div class="seg">
              {#each [5, 10, 15, 20, 25] as const as sz (sz)}
                <button class:active={r.size === sz} onclick={() => onUpdateRules('nonogram', { ...r, size: sz })}>{sz}</button>
              {/each}
            </div>
          </div>
          <label class="toggle-row">
            <span>Auto-cross completed lines</span>
            <input
              type="checkbox"
              checked={r.autoCrossLine}
              onchange={() => onUpdateRules('nonogram', { ...r, autoCrossLine: !r.autoCrossLine })}
            />
          </label>
          <div class="row">
            <span>Mistake checking</span>
            <div class="seg">
              <button class:active={r.mistakeCheck === 'off'} onclick={() => onUpdateRules('nonogram', { ...r, mistakeCheck: 'off' })}>Off</button>
              <button class:active={r.mistakeCheck === 'on-request'} onclick={() => onUpdateRules('nonogram', { ...r, mistakeCheck: 'on-request' })}>Check</button>
              <button class:active={r.mistakeCheck === 'immediate'} onclick={() => onUpdateRules('nonogram', { ...r, mistakeCheck: 'immediate' })}>Live</button>
            </div>
          </div>
        {:else if activeGameId === 'minesweeper'}
          {@const r = gameRules.minesweeper}
          <div class="row">
            <span>Board</span>
            <div class="seg">
              {#each ['beginner', 'intermediate', 'expert', 'custom'] as const as p (p)}
                <button class:active={r.preset === p} onclick={() => onUpdateRules('minesweeper', { ...r, preset: p })}>
                  {p === 'beginner' ? '9×9' : p === 'intermediate' ? '16×16' : p === 'expert' ? '16×30' : 'Custom'}
                </button>
              {/each}
            </div>
          </div>
          {#if r.preset === 'custom'}
            <div class="custom-grid">
              <label>Rows <input type="number" min="5" max="30" value={r.customRows} onchange={(e) => onUpdateRules('minesweeper', { ...r, customRows: Number((e.target as HTMLInputElement).value) })} /></label>
              <label>Cols <input type="number" min="5" max="24" value={r.customCols} onchange={(e) => onUpdateRules('minesweeper', { ...r, customCols: Number((e.target as HTMLInputElement).value) })} /></label>
              <label>Mines <input type="number" min="1" max="200" value={r.customMines} onchange={(e) => onUpdateRules('minesweeper', { ...r, customMines: Number((e.target as HTMLInputElement).value) })} /></label>
            </div>
          {/if}
          <label class="toggle-row">
            <span>No-guess mode</span>
            <input type="checkbox" checked={r.noGuess} onchange={() => onUpdateRules('minesweeper', { ...r, noGuess: !r.noGuess })} />
          </label>
          <label class="toggle-row">
            <span>Swap tap & long-press (tap flags)</span>
            <input type="checkbox" checked={r.swapTapFlag} onchange={() => onUpdateRules('minesweeper', { ...r, swapTapFlag: !r.swapTapFlag })} />
          </label>
          <label class="toggle-row">
            <span>Allow undo last tap on loss</span>
            <input type="checkbox" checked={r.allowUndoOnLoss} onchange={() => onUpdateRules('minesweeper', { ...r, allowUndoOnLoss: !r.allowUndoOnLoss })} />
          </label>
        {:else if activeGameId === 'sort'}
          {@const r = gameRules.sort}
          <div class="row">
            <span>Colors</span>
            <div class="seg">
              {#each [6, 8, 10] as const as cnt (cnt)}
                <button class:active={r.colors === cnt} onclick={() => onUpdateRules('sort', { colors: cnt })}>{cnt}</button>
              {/each}
            </div>
          </div>
        {:else if activeGameId === 'pipes'}
          {@const r = gameRules.pipes}
          <div class="row">
            <span>Grid size</span>
            <div class="seg">
              {#each [5, 6, 7, 8] as const as sz (sz)}
                <button class:active={r.size === sz} onclick={() => onUpdateRules('pipes', { size: sz })}>{sz}×{sz}</button>
              {/each}
            </div>
          </div>
        {:else if activeGameId === 'wordguess'}
          {@const r = gameRules.wordguess}
          <label class="toggle-row">
            <span>Hard mode</span>
            <input type="checkbox" checked={r.hardMode} onchange={() => onUpdateRules('wordguess', { hardMode: !r.hardMode })} />
          </label>
        {:else if activeGameId === 'mahjong'}
          {@const r = gameRules.mahjong}
          <div class="row">
            <span>Layout</span>
            <div class="seg">
              <button class:active={r.layout === 'classic'} onclick={() => onUpdateRules('mahjong', { layout: 'classic' })}>Classic (84)</button>
              <button class:active={r.layout === 'compact'} onclick={() => onUpdateRules('mahjong', { layout: 'compact' })}>Compact (56)</button>
            </div>
          </div>
        {/if}
        <p class="note">Deal/size changes apply to new games; play options apply immediately.</p>
      </section>
    {/if}

    <section class="sec">
      <h3>Global Settings</h3>
      <div class="row">
        <span>Theme</span>
        <div class="seg">
          <button class:active={globalSettings.theme === 'dark'} onclick={() => onUpdateGlobal({ ...globalSettings, theme: 'dark' })}>True Black</button>
          <button class:active={globalSettings.theme === 'light'} onclick={() => onUpdateGlobal({ ...globalSettings, theme: 'light' })}>Light</button>
        </div>
      </div>
      <div class="row">
        <span>Table felt</span>
        <div class="seg">
          {#each ['emerald', 'midnight', 'crimson', 'oled'] as const as f (f)}
            <button class:active={globalSettings.feltTheme === f} onclick={() => onUpdateGlobal({ ...globalSettings, feltTheme: f })}>
              {f === 'oled' ? 'Black' : f[0].toUpperCase() + f.slice(1)}
            </button>
          {/each}
        </div>
      </div>
      <div class="row">
        <span>Accent</span>
        <div class="seg">
          {#each ['blue', 'pink', 'emerald', 'amber', 'violet'] as const as a (a)}
            <button class:active={globalSettings.accentTheme === a} onclick={() => onUpdateGlobal({ ...globalSettings, accentTheme: a })}>
              {a[0].toUpperCase() + a.slice(1)}
            </button>
          {/each}
        </div>
      </div>
      <label class="toggle-row">
        <span>Four-colour deck</span>
        <input type="checkbox" checked={globalSettings.fourColorDeck} onchange={() => toggleGlobal('fourColorDeck')} />
      </label>
      <label class="toggle-row">
        <span>Auto-move safe cards to foundation</span>
        <input type="checkbox" checked={globalSettings.autoFoundation} onchange={() => toggleGlobal('autoFoundation')} />
      </label>
      <label class="toggle-row">
        <span>Haptic feedback</span>
        <input type="checkbox" checked={globalSettings.haptics} onchange={() => toggleGlobal('haptics')} />
      </label>
      <label class="toggle-row">
        <span>Sound effects</span>
        <input type="checkbox" checked={globalSettings.sound} onchange={() => toggleGlobal('sound')} />
      </label>
      <label class="toggle-row">
        <span>Left-handed bottom bar</span>
        <input type="checkbox" checked={globalSettings.leftHanded} onchange={() => toggleGlobal('leftHanded')} />
      </label>
      <label class="toggle-row">
        <span>Show timer</span>
        <input type="checkbox" checked={globalSettings.showTimer} onchange={() => toggleGlobal('showTimer')} />
      </label>
    </section>

    <section class="sec">
      <h3>Backup</h3>
      <div class="backup-row">
        <button class="pill-btn" onclick={onExportBackup}>Export JSON</button>
        <button class="pill-btn" onclick={() => fileInput?.click()}>Import JSON</button>
        <input
          bind:this={fileInput}
          type="file"
          accept="application/json,.json"
          style="display:none"
          onchange={handleFileChange}
        />
      </div>
    </section>
  </div>
</div>

<style>
  .sec {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding-top: 6px;
    border-top: 1px solid var(--border);
  }

  .sec h3 {
    margin: 0;
    font-size: 12px;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--text-muted);
  }

  .row,
  .toggle-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    font-size: 14px;
    min-height: 36px;
  }

  .toggle-row input[type='checkbox'] {
    width: 20px;
    height: 20px;
    accent-color: var(--accent);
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
    padding: 5px 10px;
    border-radius: 8px;
    font-size: 12px;
    font-weight: 600;
    color: var(--text-muted);
  }

  .seg button.active {
    background: var(--accent);
    color: #fff;
  }

  .custom-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
  }

  .custom-grid label {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 12px;
    color: var(--text-muted);
  }

  .custom-grid input {
    width: 100%;
    padding: 6px 8px;
  }

  .note {
    margin: 0;
    font-size: 11px;
    color: var(--text-muted);
  }

  .backup-row {
    display: flex;
    gap: 10px;
  }

  .backup-row .pill-btn {
    flex: 1;
  }
</style>
