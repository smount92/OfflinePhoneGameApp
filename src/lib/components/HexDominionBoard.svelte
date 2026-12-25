<script lang="ts">
  import {
    buildStructureOnHex,
    computeFactionIncome,
    createInitialImperialMods,
    createRealmMap,
    drawDoctrines,
    endPlayerTurn,
    FACTION_PRESETS,
    getFarmCost,
    getHexDefense,
    getReachableHexes,
    getUnitCost,
    MAX_REALMS,
    moveUnit,
    recruitUnitOnHex,
    UNIT_ICONS,
    UNIT_NAMES,
    type DoctrineDef,
    type HexCell,
    type HexGameState,
    type ImperialMods
  } from '../roguelike/hexDominion';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    onScoreRecord?: (score: number, won: boolean) => void;
  }

  let { onScoreRecord }: Props = $props();

  let canvas: HTMLCanvasElement | undefined = $state();
  let mods = $state<ImperialMods>(createInitialImperialMods());
  let ownedDoctrines = $state<{ id: string; name: string; icon: string; color: string; count: number }[]>([]);
  let game = $state<HexGameState>(createRealmMap(1, createInitialImperialMods()));
  let selectedKey = $state<string | null>(null);
  let buildMode = $state<'none' | 'unit1' | 'unit2' | 'farm' | 'tower'>('none');
  let doctrineChoices = $state<DoctrineDef[]>([]);
  let undoStack = $state<HexGameState[]>([]);
  let showHelp = $state(false);
  let toast = $state('');

  // Layout cache for hit-testing
  let hexSize = 26;
  let originX = 195;
  let originY = 240;

  let playerFaction = $derived(game.factions[1]);
  let playerIncome = $derived(computeFactionIncome(game, 1));
  let totalHexes = $derived(Object.keys(game.cells).length);
  let controlPct = $derived(Math.round((playerIncome.hexCount / Math.max(1, totalHexes)) * 100));
  let unit1Cost = $derived(getUnitCost(1, game.mods, true));
  let unit2Cost = $derived(getUnitCost(2, game.mods, true));
  let farmCost = $derived(getFarmCost(game.mods, true));

  let reachable = $derived(
    selectedKey && game.cells[selectedKey]
      ? getReachableHexes(game, game.cells[selectedKey])
      : new Set<string>()
  );

  function showToast(msg: string) {
    toast = msg;
    setTimeout(() => {
      if (toast === msg) toast = '';
    }, 1700);
  }

  function startNewCampaign() {
    mods = createInitialImperialMods();
    ownedDoctrines = [];
    game = createRealmMap(1, mods);
    selectedKey = null;
    buildMode = 'none';
    doctrineChoices = [];
    undoStack = [];
    haptics.drop();
    sound.chime();
  }

  function pushUndo() {
    undoStack = [...undoStack.slice(-12), JSON.parse(JSON.stringify(game))];
  }

  function undoMove() {
    if (undoStack.length === 0) return;
    game = undoStack[undoStack.length - 1];
    undoStack = undoStack.slice(0, -1);
    selectedKey = null;
    buildMode = 'none';
    haptics.tap();
  }

  function handleEndTurn() {
    if (game.status !== 'playing') return;
    undoStack = [];
    selectedKey = null;
    buildMode = 'none';
    endPlayerTurn(game);
    game = { ...game };
    haptics.drop();
    sound.flip();
    checkEndStates();
  }

  function checkEndStates() {
    if (game.status === 'won-realm') {
      haptics.win();
      sound.win();
      doctrineChoices = drawDoctrines(3);
    } else if (game.status === 'won-campaign') {
      haptics.win();
      sound.win();
      onScoreRecord?.(game.realm * 100 + controlPct, true);
    } else if (game.status === 'lost') {
      haptics.illegal();
      sound.illegal();
      onScoreRecord?.(game.realm * 50, false);
    }
  }

  function pickDoctrine(doc: DoctrineDef) {
    doc.apply(mods);
    const ex = ownedDoctrines.find((d) => d.id === doc.id);
    if (ex) {
      ex.count += 1;
      ownedDoctrines = [...ownedDoctrines];
    } else {
      ownedDoctrines = [...ownedDoctrines, { id: doc.id, name: doc.name, icon: doc.icon, color: doc.color, count: 1 }];
    }
    const nextRealm = game.realm + 1;
    game = createRealmMap(nextRealm, mods);
    doctrineChoices = [];
    selectedKey = null;
    buildMode = 'none';
    undoStack = [];
    haptics.win();
    sound.chime();
  }

  function axialToPixel(q: number, r: number): { x: number; y: number } {
    const x = hexSize * (1.5 * q);
    const y = hexSize * ((Math.sqrt(3) / 2) * q + Math.sqrt(3) * r);
    return { x: originX + x, y: originY + y };
  }

  function findHexAtPixel(px: number, py: number): HexCell | null {
    let best: HexCell | null = null;
    let bestD = hexSize * 0.96;
    for (const cell of Object.values(game.cells)) {
      const p = axialToPixel(cell.q, cell.r);
      const d = Math.hypot(px - p.x, py - p.y);
      if (d < bestD) {
        bestD = d;
        best = cell;
      }
    }
    return best;
  }

  function handleCanvasTap(e: PointerEvent) {
    if (!canvas || game.status !== 'playing') return;
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const hit = findHexAtPixel(px, py);
    if (!hit) {
      selectedKey = null;
      return;
    }

    // 1. Placement / Build mode
    if (buildMode !== 'none') {
      if (hit.owner !== 1) {
        haptics.illegal();
        showToast('Tap one of your Azure (Blue) hexes!');
        return;
      }
      pushUndo();
      let ok = false;
      if (buildMode === 'unit1') ok = recruitUnitOnHex(game, 1, hit.key, 1);
      else if (buildMode === 'unit2') ok = recruitUnitOnHex(game, 1, hit.key, 2);
      else if (buildMode === 'farm') ok = buildStructureOnHex(game, 1, hit.key, 'farm');
      else if (buildMode === 'tower') ok = buildStructureOnHex(game, 1, hit.key, 'tower');

      if (ok) {
        game = { ...game };
        haptics.drop();
        sound.chime();
        if (buildMode === 'unit1' || buildMode === 'unit2') {
          selectedKey = hit.key;
        }
        buildMode = 'none';
      } else {
        undoStack = undoStack.slice(0, -1);
        haptics.illegal();
        showToast('Cannot place here (need empty hex or lower-tier unit)');
      }
      return;
    }

    // 2. Move / Attack if a unit is already selected
    if (selectedKey && reachable.has(hit.key)) {
      pushUndo();
      const ok = moveUnit(game, selectedKey, hit.key);
      if (ok) {
        game = { ...game };
        selectedKey = null;
        haptics.drop();
        sound.move();
        checkEndStates();
        return;
      }
    }

    // 3. Select a friendly unit that can move
    if (hit.owner === 1 && hit.unitTier > 0 && !hit.unitMoved) {
      selectedKey = selectedKey === hit.key ? null : hit.key;
      haptics.pickup();
      return;
    }

    // 4. Tap enemy hex for defense info
    if (hit.owner > 1) {
      const def = getHexDefense(game, hit);
      showToast(`${FACTION_PRESETS[hit.owner].name} · Defense Lv.${def} (Need Lv.${Math.min(4, def + 1)}+)`);
    }
    selectedKey = null;
  }

  function drawHexPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI / 3) * i;
      const vx = cx + r * Math.cos(ang);
      const vy = cy + r * Math.sin(ang);
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
  }

  // Re-render canvas whenever game state, selection, or size changes
  $effect(() => {
    void game;
    void selectedKey;
    void buildMode;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = () => {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(100, rect.width);
      const h = Math.max(100, rect.height);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);

      // Compute tight auto-fit hexSize for current map bounds
      const cells = Object.values(game.cells);
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const c of cells) {
        const ux = 1.5 * c.q;
        const uy = (Math.sqrt(3) / 2) * c.q + Math.sqrt(3) * c.r;
        minX = Math.min(minX, ux - 1.1);
        maxX = Math.max(maxX, ux + 1.1);
        minY = Math.min(minY, uy - 1.1);
        maxY = Math.max(maxY, uy + 1.1);
      }
      const spanX = Math.max(1, maxX - minX);
      const spanY = Math.max(1, maxY - minY);
      hexSize = Math.min((w - 22) / spanX, (h - 52) / spanY);
      originX = w / 2 - ((minX + maxX) / 2) * hexSize;
      originY = h / 2 + 14 - ((minY + maxY) / 2) * hexSize;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Ocean background
      const grad = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, Math.max(w, h) * 0.72);
      grad.addColorStop(0, '#0f2942');
      grad.addColorStop(1, '#06111f');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Pass 1: 3D bevel shadow under island
      for (const c of cells) {
        const p = axialToPixel(c.q, c.r);
        drawHexPath(ctx, p.x, p.y + 4, hexSize - 1);
        ctx.fillStyle = 'rgba(2, 6, 23, 0.65)';
        ctx.fill();
      }

      // Pass 2: Hex bodies
      for (const c of cells) {
        const p = axialToPixel(c.q, c.r);
        const preset = FACTION_PRESETS[c.owner];
        drawHexPath(ctx, p.x, p.y, hexSize - 1.4);
        ctx.fillStyle = preset.color;
        ctx.fill();

        // Subtle inner highlight
        ctx.strokeStyle = c.owner === 0 ? 'rgba(148, 163, 184, 0.28)' : preset.lightColor;
        ctx.lineWidth = c.owner === 1 ? 1.8 : 1.2;
        ctx.stroke();

        // Highlight valid targets
        if (selectedKey === c.key) {
          drawHexPath(ctx, p.x, p.y, hexSize - 2.5);
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 3;
          ctx.stroke();
        } else if (reachable.has(c.key)) {
          drawHexPath(ctx, p.x, p.y, hexSize - 2.5);
          ctx.fillStyle = c.owner === 1 ? 'rgba(34, 197, 94, 0.28)' : 'rgba(248, 113, 113, 0.32)';
          ctx.fill();
          ctx.strokeStyle = c.owner === 1 ? '#4ade80' : '#fca5a5';
          ctx.lineWidth = 2.4;
          ctx.stroke();
        } else if (buildMode !== 'none' && c.owner === 1) {
          const valid =
            (buildMode === 'farm' || buildMode === 'tower')
              ? c.building === 'none' && c.unitTier === 0
              : c.building !== 'tower' && c.unitTier + (buildMode === 'unit2' ? 2 : 1) <= 4;
          if (valid) {
            drawHexPath(ctx, p.x, p.y, hexSize - 2.5);
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 2.2;
            ctx.stroke();
          }
        }

        // Building icon
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (c.building !== 'none') {
          const bIcon =
            c.building === 'capital' ? '🏰' : c.building === 'farm' ? '🌾' : c.building === 'tower' ? '🗼' : '⛏';
          ctx.font = `${Math.round(hexSize * 0.72)}px sans-serif`;
          ctx.fillText(bIcon, p.x, c.unitTier > 0 ? p.y - hexSize * 0.28 : p.y);
        }

        // Unit badge
        if (c.unitTier > 0) {
          const uy = c.building !== 'none' ? p.y + hexSize * 0.24 : p.y;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
          ctx.beginPath();
          ctx.arc(p.x, uy, hexSize * 0.44, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = c.owner === 1 && !c.unitMoved ? '#4ade80' : '#e2e8f0';
          ctx.lineWidth = c.owner === 1 && !c.unitMoved ? 2.2 : 1.3;
          ctx.stroke();

          ctx.font = `${Math.round(hexSize * 0.48)}px sans-serif`;
          ctx.fillText(UNIT_ICONS[c.unitTier], p.x, uy - 1);

          // Small tier number pill
          ctx.fillStyle = '#facc15';
          ctx.font = `900 ${Math.max(9, Math.round(hexSize * 0.34))}px sans-serif`;
          ctx.fillText(String(c.unitTier), p.x + hexSize * 0.34, uy + hexSize * 0.32);
        }
      }
    };

    render();
    const ro = new ResizeObserver(render);
    ro.observe(canvas);
    return () => ro.disconnect();
  });
</script>

<div class="hd-wrap">
  <!-- Interactive Hex Map -->
  <div class="hd-map-pane">
    <canvas class="hd-canvas" bind:this={canvas} onpointerdown={handleCanvasTap}></canvas>

    <div class="hd-top-float">
      <div class="hd-pill">Realm <strong>{game.realm}/{MAX_REALMS}</strong> · T{game.turn}</div>
      <div class="hd-pill gold">💰 ${playerFaction.gold} <small>({playerIncome.net >= 0 ? '+' : ''}{playerIncome.net}/t)</small></div>
      <div class="hd-pill">🗺 {controlPct}%</div>
      <button class="hd-pill help-btn" onclick={() => (showHelp = true)}>⏸</button>
    </div>

    {#if ownedDoctrines.length > 0}
      <div class="doc-strip">
        {#each ownedDoctrines as d (d.id)}
          <span class="doc-chip" style:border-color={d.color}>
            {d.icon} {d.name}{#if d.count > 1} <strong>×{d.count}</strong>{/if}
          </span>
        {/each}
      </div>
    {/if}

    {#if toast}
      <div class="hd-toast">{toast}</div>
    {/if}
  </div>

  <!-- Command Dock (Bottom in Portrait, Right Sidebar in Landscape!) -->
  <div class="hd-dock">
    <div class="dock-hint">
      {#if buildMode !== 'none'}
        Tap an Azure hex to place · <button class="link-btn" onclick={() => (buildMode = 'none')}>Cancel</button>
      {:else if selectedKey && game.cells[selectedKey]}
        Selected {UNIT_NAMES[game.cells[selectedKey].unitTier]} (Lv.{game.cells[selectedKey].unitTier}) — Tap green/red hex
      {:else}
        Tap a green-ringed unit to move, or recruit below (72% map = Victory)
      {/if}
    </div>

    <div class="dock-grid">
      <button
        class={['act-btn', buildMode === 'unit1' && 'active']}
        disabled={playerFaction.gold < unit1Cost}
        onclick={() => { selectedKey = null; buildMode = buildMode === 'unit1' ? 'none' : 'unit1'; }}
      >
        <span>🪓 Lv.1</span>
        <small>${unit1Cost}</small>
      </button>
      <button
        class={['act-btn', buildMode === 'unit2' && 'active']}
        disabled={playerFaction.gold < unit2Cost}
        onclick={() => { selectedKey = null; buildMode = buildMode === 'unit2' ? 'none' : 'unit2'; }}
      >
        <span>🔱 Lv.2</span>
        <small>${unit2Cost}</small>
      </button>
      <button
        class={['act-btn', buildMode === 'farm' && 'active']}
        disabled={playerFaction.gold < farmCost}
        onclick={() => { selectedKey = null; buildMode = buildMode === 'farm' ? 'none' : 'farm'; }}
      >
        <span>🌾 Farm</span>
        <small>${farmCost}</small>
      </button>
      <button
        class={['act-btn', buildMode === 'tower' && 'active']}
        disabled={playerFaction.gold < 15}
        onclick={() => { selectedKey = null; buildMode = buildMode === 'tower' ? 'none' : 'tower'; }}
      >
        <span>🗼 Tower</span>
        <small>$15</small>
      </button>
    </div>

    <div class="dock-turn">
      <button class="pill-btn" disabled={undoStack.length === 0} onclick={undoMove}>↶ Undo</button>
      <button class="pill-btn primary" onclick={handleEndTurn}>End Turn →</button>
    </div>
  </div>

  <!-- Pause / How-to-Play Modal -->
  {#if showHelp}
    <div class="over-mask" onclick={() => (showHelp = false)} role="presentation">
      <div class="over-card" onclick={(e) => e.stopPropagation()} role="dialog" tabindex="-1" aria-label="Hex Dominion Menu">
        <div class="eyebrow">HEX DOMINION · PAUSED</div>
        <h3>Tactical Conquest Guide</h3>
        <ul class="guide-list">
          <li><strong>Merge Units:</strong> Drop a unit onto a friendly unit to upgrade (Lv.1 → Lv.4 Baron).</li>
          <li><strong>Defense Power:</strong> Units, Capitals & Towers protect themselves + all adjacent hexes. Attack with a strictly higher tier!</li>
          <li><strong>Encircle & Starve:</strong> Cut off an enemy unit from all friendly neighbors and it collapses!</li>
          <li><strong>Win Realm:</strong> Conquer all rivals or reach <strong>72%</strong> map control to draft a stackable Imperial Doctrine.</li>
        </ul>
        <div style="display:flex;gap:8px;">
          <button class="pill-btn" style="flex:1" onclick={() => { showHelp = false; startNewCampaign(); }}>↻ Restart</button>
          <button class="pill-btn primary" style="flex:1.4" onclick={() => (showHelp = false)}>▶ Resume</button>
        </div>
      </div>
    </div>
  {/if}

  <!-- Between-Realm Roguelike Doctrine Draft -->
  {#if game.status === 'won-realm' && doctrineChoices.length > 0}
    <div class="over-mask">
      <div class="over-card">
        <div class="eyebrow">REALM {game.realm} CONQUERED!</div>
        <h3>Choose an Imperial Doctrine</h3>
        <div class="doc-list">
          {#each doctrineChoices as doc (doc.id)}
            {@const owned = ownedDoctrines.find((d) => d.id === doc.id)?.count ?? 0}
            <button class="doc-btn" style:--dc={doc.color} onclick={() => pickDoctrine(doc)}>
              <span class="doc-ic">{doc.icon}</span>
              <div class="doc-b">
                <strong>
                  {doc.name}
                  {#if owned > 0}<span class="stk">×{owned + 1}</span>{/if}
                </strong>
                <span>{doc.desc}</span>
              </div>
            </button>
          {/each}
        </div>
      </div>
    </div>
  {/if}

  <!-- Campaign Victory or Defeat -->
  {#if game.status === 'won-campaign' || game.status === 'lost'}
    <div class="over-mask">
      <div class="over-card">
        <h2>{game.status === 'won-campaign' ? '👑 Emperor of the Isles!' : 'Empire Fallen'}</h2>
        <p>Reached Realm {game.realm}/{MAX_REALMS} · Turn {game.turn} · {ownedDoctrines.length} Doctrines</p>
        <button class="pill-btn primary" onclick={startNewCampaign}>New Campaign</button>
      </div>
    </div>
  {/if}
</div>

<style>
  .hd-wrap {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    background: #06111f;
    position: relative;
    overflow: hidden;
  }

  .hd-map-pane {
    flex: 1;
    min-height: 0;
    position: relative;
  }

  .hd-canvas {
    width: 100%;
    height: 100%;
    display: block;
    touch-action: none;
  }

  .hd-top-float {
    position: absolute;
    top: 8px;
    left: 8px;
    right: 8px;
    display: flex;
    justify-content: center;
    gap: 5px;
    flex-wrap: wrap;
    pointer-events: none;
  }

  .hd-pill {
    padding: 4px 9px;
    border-radius: 999px;
    background: rgba(8, 15, 30, 0.84);
    border: 1px solid rgba(148, 163, 184, 0.28);
    font-size: 11.5px;
    font-weight: 700;
    backdrop-filter: blur(6px);
  }
  .hd-pill.gold { color: #facc15; border-color: rgba(250, 204, 21, 0.45); }
  .hd-pill.help-btn { pointer-events: auto; color: #93c5fd; border-color: rgba(56, 189, 248, 0.45); }

  .doc-strip {
    position: absolute;
    bottom: 6px;
    left: 8px;
    right: 8px;
    display: flex;
    justify-content: center;
    gap: 4px;
    flex-wrap: wrap;
    pointer-events: none;
  }

  .doc-chip {
    font-size: 10px;
    font-weight: 800;
    padding: 2px 7px;
    border-radius: 999px;
    background: rgba(8, 15, 30, 0.85);
    border: 1px solid;
  }

  .hd-toast {
    position: absolute;
    top: 44px;
    left: 50%;
    transform: translateX(-50%);
    background: rgba(15, 23, 42, 0.94);
    border: 1px solid #facc15;
    color: #fde047;
    padding: 5px 12px;
    border-radius: 999px;
    font-size: 11.5px;
    font-weight: 800;
    white-space: nowrap;
  }

  .hd-dock {
    background: rgba(9, 14, 26, 0.96);
    border-top: 1px solid var(--border);
    padding: 8px 10px calc(10px + var(--safe-bottom));
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .dock-hint {
    text-align: center;
    font-size: 11px;
    color: var(--text-muted);
    font-weight: 600;
  }

  .link-btn {
    background: transparent;
    border: none;
    color: #38bdf8;
    font-weight: 800;
    text-decoration: underline;
    padding: 0 4px;
  }

  .dock-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 6px;
  }

  .act-btn {
    padding: 7px 4px;
    border-radius: 11px;
    background: var(--surface-2);
    border: 1.5px solid var(--border);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1px;
    font-size: 11.5px;
    font-weight: 800;
  }
  .act-btn small { font-size: 10px; color: #facc15; }
  .act-btn.active { border-color: #38bdf8; background: rgba(56, 189, 248, 0.18); }

  .dock-turn {
    display: flex;
    gap: 8px;
  }
  .dock-turn .pill-btn { flex: 1; }

  /* Landscape adaptive layout! */
  @media (orientation: landscape) and (min-width: 640px) {
    .hd-wrap {
      flex-direction: row;
    }
    .hd-dock {
      width: 245px;
      border-top: none;
      border-left: 1px solid var(--border);
      justify-content: center;
      padding: 12px;
    }
    .dock-grid {
      grid-template-columns: repeat(2, 1fr);
    }
  }

  .over-mask {
    position: absolute; inset: 0; background: rgba(3, 6, 14, 0.84); backdrop-filter: blur(6px);
    display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 30;
  }
  .over-card {
    background: var(--surface); border: 1px solid var(--border); border-radius: 20px;
    padding: 18px; width: 100%; max-width: 360px; text-align: center;
    display: flex; flex-direction: column; gap: 10px;
  }
  .eyebrow { font-size: 11px; font-weight: 900; letter-spacing: 0.08em; color: #facc15; }
  .over-card h2, .over-card h3 { margin: 0; }
  .guide-list {
    margin: 0; padding-left: 18px; text-align: left; font-size: 12px;
    color: var(--text-muted); display: flex; flex-direction: column; gap: 6px;
  }
  .doc-list { display: flex; flex-direction: column; gap: 8px; }
  .doc-btn {
    display: flex; align-items: center; gap: 12px; padding: 11px; border-radius: 13px;
    background: var(--surface-2); border: 1.5px solid var(--dc); text-align: left;
  }
  .doc-ic { font-size: 22px; }
  .doc-b { display: flex; flex-direction: column; gap: 2px; }
  .doc-b strong { font-size: 13.5px; display: flex; align-items: center; gap: 6px; }
  .doc-b span { font-size: 11.5px; color: var(--text-muted); }
  .stk {
    font-size: 10px; padding: 1px 6px; border-radius: 999px;
    background: rgba(34, 197, 94, 0.22); color: #86efac;
  }
</style>
