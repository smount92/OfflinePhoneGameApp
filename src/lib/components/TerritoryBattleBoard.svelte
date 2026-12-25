<script lang="ts">
  import {
    buildOnTile,
    createInitialTbMods,
    createTerritoryBattle,
    drawTbRelics,
    getBuildingCost,
    getMissileCost,
    launchAttack,
    launchMissile,
    launchNavalInvasion,
    MAX_TB_ACTS,
    stepTerritoryBattle,
    TB_MAP_STYLES,
    type TbBattleState,
    type TbBuildingKind,
    type TbMapStyle,
    type TbRelicDef,
    type TbRunMods
  } from '../roguelike/territoryBattle';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    onScoreRecord?: (score: number, won: boolean) => void;
  }

  let { onScoreRecord }: Props = $props();

  let canvas: HTMLCanvasElement | undefined = $state();
  let mods = $state<TbRunMods>(createInitialTbMods());
  let ownedRelics = $state<{ id: string; name: string; icon: string; color: string; count: number }[]>([]);
  let relicChoices = $state<TbRelicDef[]>([]);

  // Reactive HUD snapshots synced from the live simulation loop
  let act = $state(1);
  let playerTroops = $state(420);
  let playerMaxTroops = $state(1200);
  let playerGold = $state(80);
  let controlPct = $state(4);
  let missileCd = $state(0);
  let status = $state<TbBattleState['status']>('playing');

  let mapStyle = $state<TbMapStyle>('continent');
  let topEmpires = $state<
    { id: number; name: string; color: string; borderColor: string; pct: number; isPlayer: boolean }[]
  >([]);
  let sendFraction = $state(0.5);
  let toolMode = $state<'attack' | TbBuildingKind | 'missile'>('attack');
  let gameSpeed = $state<1 | 2>(1);
  let paused = $state(false);
  let toast = $state('');
  let restartTick = $state(0);

  let activeStyleMeta = $derived(TB_MAP_STYLES.find((s) => s.id === mapStyle) ?? TB_MAP_STYLES[0]);
  let cityCost = $derived(getBuildingCost('city', mods, true));
  let factoryCost = $derived(getBuildingCost('factory', mods, true));
  let bunkerCost = $derived(getBuildingCost('bunker', mods, true));
  let missileCost = $derived(getMissileCost(mods, true));

  // Non-reactive reference to live simulation so 60fps loop stays zero-overhead
  let liveBattle: TbBattleState = createTerritoryBattle(1, createInitialTbMods());
  let mapDirty = true;

  // Map transform metrics for pointer hit-testing
  let mapRect = { x: 0, y: 0, w: 300, h: 200 };

  function showToast(msg: string) {
    toast = msg;
    setTimeout(() => {
      if (toast === msg) toast = '';
    }, 1700);
  }

  function formatNum(n: number): string {
    if (n >= 10000) return `${(n / 1000).toFixed(1)}k`;
    if (n >= 1000) return `${(n / 1000).toFixed(2)}k`;
    return String(Math.floor(n));
  }

  function syncHud() {
    const p = liveBattle.nations[0];
    act = liveBattle.act;
    playerTroops = Math.floor(p?.troops ?? 0);
    playerMaxTroops = p?.maxTroops ?? 1000;
    playerGold = Math.floor(p?.gold ?? 0);
    controlPct = Math.round(((p?.tileCount ?? 0) / Math.max(1, liveBattle.landTotal)) * 100);
    missileCd = Math.ceil(liveBattle.missileCd);
    topEmpires = liveBattle.nations
      .filter((n) => n.alive)
      .slice()
      .sort((a, b) => b.tileCount - a.tileCount)
      .slice(0, 3)
      .map((n) => ({
        id: n.id,
        name: n.isPlayer ? 'You' : n.name,
        color: n.color,
        borderColor: n.borderColor,
        pct: Math.round((n.tileCount / Math.max(1, liveBattle.landTotal)) * 100),
        isPlayer: n.isPlayer
      }));
    if (status !== liveBattle.status) {
      status = liveBattle.status;
      if (status === 'won-act') {
        haptics.win();
        sound.win();
        relicChoices = drawTbRelics(3);
      } else if (status === 'won-run') {
        haptics.win();
        sound.win();
        onScoreRecord?.(liveBattle.act * 1000 + controlPct * 10, true);
      } else if (status === 'lost') {
        haptics.illegal();
        sound.illegal();
        onScoreRecord?.(liveBattle.act * 400 + controlPct * 5, false);
      }
    }
  }

  function startNewRun(nextStyle: TbMapStyle = mapStyle) {
    mapStyle = nextStyle;
    mods = createInitialTbMods();
    ownedRelics = [];
    relicChoices = [];
    liveBattle = createTerritoryBattle(1, mods, mapStyle);
    mapDirty = true;
    toolMode = 'attack';
    paused = false;
    status = 'playing';
    syncHud();
    restartTick++;
    haptics.drop();
    sound.chime();
  }

  function pickRelic(r: TbRelicDef) {
    r.apply(mods);
    mods = { ...mods };
    const ex = ownedRelics.find((x) => x.id === r.id);
    if (ex) {
      ex.count += 1;
      ownedRelics = [...ownedRelics];
    } else {
      ownedRelics = [...ownedRelics, { id: r.id, name: r.name, icon: r.icon, color: r.color, count: 1 }];
    }
    const nextAct = liveBattle.act + 1;
    liveBattle = createTerritoryBattle(nextAct, mods, mapStyle);
    mapDirty = true;
    relicChoices = [];
    toolMode = 'attack';
    status = 'playing';
    syncHud();
    haptics.win();
    sound.chime();
  }

  function handleCanvasTap(e: PointerEvent) {
    if (!canvas || paused || liveBattle.status !== 'playing') return;
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    const gx = Math.floor(((px - mapRect.x) / mapRect.w) * liveBattle.width);
    const gy = Math.floor(((py - mapRect.y) / mapRect.h) * liveBattle.height);
    if (gx < 0 || gx >= liveBattle.width || gy < 0 || gy >= liveBattle.height) return;

    const owner = liveBattle.grid[gy * liveBattle.width + gx];

    if (toolMode === 'missile') {
      if (owner === -1) { showToast('Target enemy land!'); haptics.illegal(); return; }
      if (launchMissile(liveBattle, 1, gx, gy)) {
        toolMode = 'attack';
        haptics.win();
        sound.chime();
        showToast('🚀 Tactical Warhead Launched!');
        syncHud();
      } else {
        haptics.illegal();
        showToast(liveBattle.missileCd > 0 ? `Reloading (${Math.ceil(liveBattle.missileCd)}s)` : `Need $${missileCost}`);
      }
      return;
    }

    if (toolMode === 'city' || toolMode === 'factory' || toolMode === 'bunker') {
      if (owner !== 1) {
        haptics.illegal();
        showToast('Tap inside your Azure territory!');
        return;
      }
      if (buildOnTile(liveBattle, 1, gx, gy, toolMode)) {
        toolMode = 'attack';
        haptics.drop();
        sound.chime();
        syncHud();
      } else {
        haptics.illegal();
        showToast('Too close to another building or low Gold');
      }
      return;
    }

    // Default Attack mode: tap neutral (0) or rival nation (>1)
    if (owner === -1) return;
    if (owner === 1) {
      showToast('Tap neutral land or an enemy shore to invade!');
      return;
    }
    if (launchAttack(liveBattle, 1, owner, sendFraction)) {
      haptics.drop();
      sound.move();
      syncHud();
    } else if (launchNavalInvasion(liveBattle, 1, gx, gy, sendFraction)) {
      haptics.drop();
      sound.move();
      showToast('⛵ Naval Invasion Launched!');
      syncHud();
    } else {
      haptics.illegal();
      showToast('Need coast & ≥40 troops for ⛵ Sea Invasion');
    }
  }

  function hexToRgb(hex: string): [number, number, number] {
    const v = parseInt(hex.slice(1), 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  }

  $effect(() => {
    void restartTick;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Offscreen bitmap for ultra-fast terrain + territory borders
    const off = document.createElement('canvas');
    off.width = liveBattle.width;
    off.height = liveBattle.height;
    const offCtx = off.getContext('2d')!;
    const imgData = offCtx.createImageData(liveBattle.width, liveBattle.height);

    let width = 390;
    let height = 520;
    let dpr = 1;
    function resize() {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(120, rect.width);
      height = Math.max(120, rect.height);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);

      const aspect = liveBattle.width / liveBattle.height;
      const padTop = 62;
      const availW = width - 12;
      const availH = Math.max(100, height - padTop - 12);
      if (availW / availH > aspect) {
        mapRect.h = availH;
        mapRect.w = availH * aspect;
      } else {
        mapRect.w = availW;
        mapRect.h = availW / aspect;
      }
      mapRect.x = (width - mapRect.w) / 2;
      mapRect.y = padTop + (availH - mapRect.h) / 2;
    }
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    function onVis() {
      if (document.hidden && liveBattle.status === 'playing') paused = true;
    }
    document.addEventListener('visibilitychange', onVis);

    function rebuildMapBitmap() {
      const { width: gw, height: gh, grid, nations } = liveBattle;
      const data = imgData.data;
      const colors: [number, number, number][] = [[148, 163, 184]];
      const borders: [number, number, number][] = [[203, 213, 225]];
      for (const n of nations) {
        colors[n.id] = hexToRgb(n.color);
        borders[n.id] = hexToRgb(n.borderColor);
      }

      for (let y = 0; y < gh; y++) {
        for (let x = 0; x < gw; x++) {
          const idx = y * gw + x;
          const o = grid[idx];
          const p = idx * 4;
          if (o === -1) {
            // Deep ocean with subtle coastline glow
            const nearLand =
              (x > 0 && grid[idx - 1] >= 0) ||
              (x + 1 < gw && grid[idx + 1] >= 0) ||
              (y > 0 && grid[idx - gw] >= 0) ||
              (y + 1 < gh && grid[idx + gw] >= 0);
            data[p] = nearLand ? 16 : 8;
            data[p + 1] = nearLand ? 52 : 22;
            data[p + 2] = nearLand ? 84 : 42;
            data[p + 3] = 255;
          } else {
            const isEdge =
              (x > 0 && grid[idx - 1] !== o) ||
              (x + 1 < gw && grid[idx + 1] !== o) ||
              (y > 0 && grid[idx - gw] !== o) ||
              (y + 1 < gh && grid[idx + gw] !== o);
            const rgb = isEdge ? (o === 0 ? [95, 112, 134] : borders[o]) : (o === 0 ? [58, 72, 92] : colors[o]);
            data[p] = rgb[0];
            data[p + 1] = rgb[1];
            data[p + 2] = rgb[2];
            data[p + 3] = 255;
          }
        }
      }
      offCtx.putImageData(imgData, 0, 0);
      mapDirty = false;
    }

    let lastTime = performance.now();
    let hudAccum = 0;
    let rafId = 0;

    function tick(now: number) {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (!paused && liveBattle.status === 'playing') {
        const res = stepTerritoryBattle(liveBattle, dt * gameSpeed);
        if (res.tilesChanged) mapDirty = true;
        if (res.missileImpact) {
          haptics.win();
          sound.move();
        }
        hudAccum += dt;
        if (hudAccum >= 0.14 || liveBattle.status !== 'playing') {
          hudAccum = 0;
          syncHud();
        }
      }

      if (mapDirty) rebuildMapBitmap();

      // Render frame
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx!.fillStyle = '#06111f';
      ctx!.fillRect(0, 0, width, height);

      // Blit crisp terrain bitmap
      ctx!.imageSmoothingEnabled = false;
      ctx!.drawImage(off, mapRect.x, mapRect.y, mapRect.w, mapRect.h);
      ctx!.imageSmoothingEnabled = true;

      const cellW = mapRect.w / liveBattle.width;
      const cellH = mapRect.h / liveBattle.height;

      // Active Frontline Battle Sparks
      for (const w of liveBattle.waves) {
        ctx!.fillStyle = w.attackerId === 1 ? '#fde047' : '#ffffff';
        const step = Math.max(1, Math.floor(w.frontier.length / 26));
        for (let i = 0; i < w.frontier.length; i += step) {
          const idx = w.frontier[i];
          const fx = mapRect.x + (idx % liveBattle.width + 0.5) * cellW;
          const fy = mapRect.y + (Math.floor(idx / liveBattle.width) + 0.5) * cellH;
          ctx!.fillRect(fx - 1.5, fy - 1.5, 3, 3);
        }
      }

      // Buildings
      ctx!.textAlign = 'center';
      ctx!.textBaseline = 'middle';
      for (const bl of liveBattle.buildings) {
        const bx = mapRect.x + (bl.x + 0.5) * cellW;
        const by = mapRect.y + (bl.y + 0.5) * cellH;
        ctx!.fillStyle = 'rgba(6, 12, 24, 0.72)';
        ctx!.beginPath();
        ctx!.arc(bx, by, 7.5, 0, Math.PI * 2);
        ctx!.fill();
        ctx!.font = '10px sans-serif';
        ctx!.fillText(bl.kind === 'city' ? '🏙' : bl.kind === 'factory' ? '🏭' : '🛡', bx, by + 0.5);
      }

      // Naval Invasion Transport Boats
      for (const bt of liveBattle.boats) {
        const x1 = mapRect.x + (bt.fromX + 0.5) * cellW;
        const y1 = mapRect.y + (bt.fromY + 0.5) * cellH;
        const x2 = mapRect.x + (bt.toX + 0.5) * cellW;
        const y2 = mapRect.y + (bt.toY + 0.5) * cellH;
        const bx = x1 + (x2 - x1) * bt.progress;
        const by = y1 + (y2 - y1) * bt.progress;
        const atkNat = liveBattle.nations[bt.attackerId - 1];
        const glowColor = atkNat?.borderColor ?? '#38bdf8';

        // Sea lane dashed wake
        ctx!.strokeStyle = bt.attackerId === 1 ? 'rgba(56, 189, 248, 0.55)' : 'rgba(248, 250, 252, 0.38)';
        ctx!.lineWidth = 1.6;
        ctx!.setLineDash([4, 4]);
        ctx!.beginPath();
        ctx!.moveTo(x1, y1);
        ctx!.lineTo(x2, y2);
        ctx!.stroke();
        ctx!.setLineDash([]);

        // Glowing transport halo + boat icon
        ctx!.save();
        ctx!.fillStyle = 'rgba(6, 18, 36, 0.85)';
        ctx!.strokeStyle = glowColor;
        ctx!.lineWidth = 1.8;
        ctx!.shadowColor = glowColor;
        ctx!.shadowBlur = 8;
        ctx!.beginPath();
        ctx!.arc(bx, by, 9, 0, Math.PI * 2);
        ctx!.fill();
        ctx!.stroke();
        ctx!.shadowBlur = 0;
        ctx!.font = '11px sans-serif';
        ctx!.fillText('⛵', bx, by + 0.5);

        // Compact troop count tag below boat
        ctx!.font = '800 8.5px -apple-system, sans-serif';
        ctx!.fillStyle = '#e0f2fe';
        ctx!.fillText(formatNum(bt.troops), bx, by + 14);
        ctx!.restore();
      }

      // Flying Missiles
      for (const m of liveBattle.missiles) {
        const x1 = mapRect.x + (m.fromX + 0.5) * cellW;
        const y1 = mapRect.y + (m.fromY + 0.5) * cellH;
        const x2 = mapRect.x + (m.toX + 0.5) * cellW;
        const y2 = mapRect.y + (m.toY + 0.5) * cellH;
        const mx = x1 + (x2 - x1) * m.progress;
        const my = y1 + (y2 - y1) * m.progress - Math.sin(m.progress * Math.PI) * 38;

        ctx!.strokeStyle = 'rgba(251, 146, 60, 0.65)';
        ctx!.lineWidth = 2;
        ctx!.setLineDash([4, 3]);
        ctx!.beginPath();
        ctx!.moveTo(x1, y1);
        ctx!.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 - 52, x2, y2);
        ctx!.stroke();
        ctx!.setLineDash([]);

        ctx!.fillStyle = '#fde047';
        ctx!.beginPath();
        ctx!.arc(mx, my, 4.5, 0, Math.PI * 2);
        ctx!.fill();
      }

      // Explosions
      for (const ex of liveBattle.explosions) {
        const exX = mapRect.x + (ex.x + 0.5) * cellW;
        const exY = mapRect.y + (ex.y + 0.5) * cellH;
        ctx!.strokeStyle = ex.color;
        ctx!.globalAlpha = Math.max(0, ex.life);
        ctx!.lineWidth = 3;
        ctx!.beginPath();
        ctx!.arc(exX, exY, ex.r * cellW, 0, Math.PI * 2);
        ctx!.stroke();
        ctx!.fillStyle = 'rgba(249, 115, 22, 0.35)';
        ctx!.fill();
      }
      ctx!.globalAlpha = 1;

      // Nation Centroid Troop Badges
      for (const n of liveBattle.nations) {
        if (!n.alive || n.tileCount < 8) continue;
        const cx = mapRect.x + (n.centroidX + 0.5) * cellW;
        const cy = mapRect.y + (n.centroidY + 0.5) * cellH;
        const pct = Math.round((n.tileCount / Math.max(1, liveBattle.landTotal)) * 100);
        const label = `${n.stunTimer > 0 ? '⚡' : ''}${formatNum(n.troops)} · ${pct}%`;

        ctx!.font = '800 10.5px -apple-system, sans-serif';
        const tw = ctx!.measureText(label).width + 10;
        ctx!.fillStyle = n.isPlayer ? 'rgba(15, 23, 42, 0.88)' : 'rgba(6, 10, 18, 0.72)';
        ctx!.beginPath();
        ctx!.roundRect(cx - tw / 2, cy - 9, tw, 18, 9);
        ctx!.fill();
        if (n.isPlayer) {
          ctx!.strokeStyle = '#60a5fa';
          ctx!.lineWidth = 1.4;
          ctx!.stroke();
        }
        ctx!.fillStyle = n.isPlayer ? '#f8fafc' : '#e2e8f0';
        ctx!.fillText(label, cx, cy + 0.5);
      }

      rafId = requestAnimationFrame(tick);
    }

    syncHud();
    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
    };
  });
</script>

<div class="tb-wrap">
  <div class="tb-map-pane">
    <canvas class="tb-canvas" bind:this={canvas} onpointerdown={handleCanvasTap}></canvas>

    <div class="tb-top-stack">
      <div class="tb-top-hud">
        <div class="tb-pill">Act <strong>{act}/{MAX_TB_ACTS}</strong></div>
        <button
          class="tb-pill act-pill"
          onclick={() => (paused = true)}
          title="Switch map archetype"
        >
          {activeStyleMeta.icon} {activeStyleMeta.label}
        </button>
        <div class="tb-pill troops">⚔ <strong>{formatNum(playerTroops)}</strong>/{formatNum(playerMaxTroops)}</div>
        <div class="tb-pill gold">💰 ${playerGold}</div>
        <div class="tb-pill">🗺 {controlPct}%</div>
        <button
          class="tb-pill act-pill"
          onclick={() => (gameSpeed = gameSpeed === 1 ? 2 : 1)}
          title="Toggle game speed"
        >
          {gameSpeed}×
        </button>
        <button
          class="tb-pill act-pill"
          onclick={() => (paused = !paused)}
          aria-label="Pause"
        >
          ⏸
        </button>
      </div>

      {#if topEmpires.length > 0}
        <div class="tb-leaders" aria-label="Top empires">
          {#each topEmpires as emp, idx (emp.id)}
            <span
              class={['leader-pill', emp.isPlayer && 'is-you']}
              style:border-color={emp.borderColor}
            >
              <span class="leader-dot" style:background={emp.color}></span>
              <span class="leader-rank">#{idx + 1}</span>
              <span class="leader-name">{emp.name}</span>
              <strong>{emp.pct}%</strong>
            </span>
          {/each}
        </div>
      {/if}
    </div>

    {#if ownedRelics.length > 0}
      <div class="relic-strip">
        {#each ownedRelics as r (r.id)}
          <span class="relic-chip" style:border-color={r.color}>
            {r.icon} {r.name}{#if r.count > 1} <strong>×{r.count}</strong>{/if}
          </span>
        {/each}
      </div>
    {/if}

    {#if toast}
      <div class="tb-toast">{toast}</div>
    {/if}
  </div>

  <!-- Real-Time Command Dock (Bottom in Portrait, Right Sidebar in Landscape!) -->
  <div class="tb-dock">
    <div class="send-bar">
      <span class="send-lbl">Send:</span>
      {#each [0.25, 0.5, 0.75, 0.95] as frac}
        <button
          class={['frac-btn', sendFraction === frac && 'active']}
          onclick={() => { sendFraction = frac; toolMode = 'attack'; haptics.tap(); }}
        >
          {Math.round(frac * 100)}%
        </button>
      {/each}
    </div>

    <div class="tool-grid">
      <button
        class={['tool-btn', toolMode === 'attack' && 'active']}
        onclick={() => (toolMode = 'attack')}
      >
        <span>⚔ Invade</span>
        <small>Land / ⛵ Sea</small>
      </button>
      <button
        class={['tool-btn', toolMode === 'city' && 'active']}
        disabled={playerGold < cityCost}
        onclick={() => (toolMode = toolMode === 'city' ? 'attack' : 'city')}
      >
        <span>🏙 City</span>
        <small>${cityCost}</small>
      </button>
      <button
        class={['tool-btn', toolMode === 'factory' && 'active']}
        disabled={playerGold < factoryCost}
        onclick={() => (toolMode = toolMode === 'factory' ? 'attack' : 'factory')}
      >
        <span>🏭 Factory</span>
        <small>${factoryCost}</small>
      </button>
      <button
        class={['tool-btn', toolMode === 'bunker' && 'active']}
        disabled={playerGold < bunkerCost}
        onclick={() => (toolMode = toolMode === 'bunker' ? 'attack' : 'bunker')}
      >
        <span>🛡 Bunker</span>
        <small>${bunkerCost}</small>
      </button>
      <button
        class={['tool-btn missile', toolMode === 'missile' && 'active']}
        disabled={playerGold < missileCost || missileCd > 0}
        onclick={() => (toolMode = toolMode === 'missile' ? 'attack' : 'missile')}
      >
        <span>🚀 Missile</span>
        <small>{missileCd > 0 ? `${missileCd}s` : `$${missileCost}`}</small>
      </button>
    </div>
  </div>

  <!-- Pause Modal -->
  {#if paused && status === 'playing'}
    <div class="over-mask" onclick={() => (paused = false)} role="presentation">
      <div class="over-card" onclick={(e) => e.stopPropagation()} role="dialog" tabindex="-1" aria-label="Paused">
        <div class="eyebrow">TERRITORY BATTLE · PAUSED</div>
        <h3>Real-Time Conquest</h3>

        <div class="map-picker">
          <div class="mp-label">MAP ARCHETYPE (STARTS NEW RUN)</div>
          <div class="mp-grid">
            {#each TB_MAP_STYLES as st (st.id)}
              <button
                class={['mp-btn', mapStyle === st.id && 'active']}
                onclick={() => startNewRun(st.id)}
              >
                <strong>{st.icon} {st.label}</strong>
                <span>{st.desc}</span>
              </button>
            {/each}
          </div>
        </div>

        <ul class="guide-list">
          <li><strong>Invade Land & Sea:</strong> Tap adjacent land for a front-line wave, or tap across water to launch a <strong>⛵ Naval Invasion</strong>!</li>
          <li><strong>Compound Growth:</strong> Keep troops near 30–70% of your cap for maximum interest growth.</li>
          <li><strong>Build & Nuke:</strong> Cities raise cap, Factories print Gold, Bunkers fortify borders, and Missiles vaporize armies.</li>
          <li><strong>Win the Act:</strong> Reach <strong>72%</strong> landmass control to draft a stackable Relic (8 Acts total).</li>
        </ul>
        <div style="display:flex;gap:8px;">
          <button class="pill-btn" style="flex:1" onclick={() => startNewRun(mapStyle)}>↻ Restart</button>
          <button class="pill-btn primary" style="flex:1.4" onclick={() => (paused = false)}>▶ Resume</button>
        </div>
      </div>
    </div>
  {/if}

  <!-- Between-Act Relic Draft -->
  {#if status === 'won-act' && relicChoices.length > 0}
    <div class="over-mask">
      <div class="over-card">
        <div class="eyebrow">ACT {act} CONQUERED! ({controlPct}% CONTROL)</div>
        <h3>Draft a Stackable Relic</h3>
        <div class="relic-list">
          {#each relicChoices as r (r.id)}
            {@const owned = ownedRelics.find((x) => x.id === r.id)?.count ?? 0}
            <button class="relic-btn" style:--rc={r.color} onclick={() => pickRelic(r)}>
              <span class="r-ic">{r.icon}</span>
              <div class="r-b">
                <strong>
                  {r.name}
                  {#if owned > 0}<span class="stk">×{owned + 1}</span>{/if}
                </strong>
                <span>{r.desc}</span>
              </div>
            </button>
          {/each}
        </div>
      </div>
    </div>
  {/if}

  <!-- Victory or Defeat -->
  {#if status === 'won-run' || status === 'lost'}
    <div class="over-mask">
      <div class="over-card">
        <h2>{status === 'won-run' ? '👑 World Dominated!' : 'Empire Collapsed'}</h2>
        <p>Reached Act {act}/{MAX_TB_ACTS} · {controlPct}% Control · {ownedRelics.length} Relics</p>
        <div class="map-picker">
          <div class="mp-label">CHOOSE MAP ARCHETYPE</div>
          <div class="mp-grid">
            {#each TB_MAP_STYLES as st (st.id)}
              <button
                class={['mp-btn', mapStyle === st.id && 'active']}
                onclick={() => { mapStyle = st.id; haptics.tap(); }}
              >
                <strong>{st.icon} {st.label}</strong>
                <span>{st.desc}</span>
              </button>
            {/each}
          </div>
        </div>
        <button class="pill-btn primary" onclick={() => startNewRun(mapStyle)}>New Campaign</button>
      </div>
    </div>
  {/if}
</div>

<style>
  .tb-wrap {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    background: #06111f;
    position: relative;
    overflow: hidden;
  }

  .tb-map-pane {
    flex: 1;
    min-height: 0;
    position: relative;
  }

  .tb-canvas {
    width: 100%;
    height: 100%;
    display: block;
    touch-action: none;
  }

  .tb-top-stack {
    position: absolute;
    top: 6px;
    left: 6px;
    right: 6px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    pointer-events: none;
  }

  .tb-top-hud {
    display: flex;
    justify-content: center;
    gap: 4px;
    flex-wrap: wrap;
    pointer-events: none;
  }

  .tb-leaders {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 4px;
    flex-wrap: wrap;
    pointer-events: none;
  }

  .leader-pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 7px;
    border-radius: 999px;
    background: rgba(6, 12, 24, 0.84);
    border: 1px solid rgba(148, 163, 184, 0.35);
    font-size: 10px;
    font-weight: 700;
    color: #e2e8f0;
    backdrop-filter: blur(4px);
  }
  .leader-pill.is-you {
    background: rgba(15, 32, 64, 0.92);
    color: #ffffff;
  }
  .leader-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex-shrink: 0;
  }
  .leader-rank {
    opacity: 0.65;
    font-weight: 800;
  }
  .leader-name {
    max-width: 68px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .tb-pill {
    padding: 3px 8px;
    border-radius: 999px;
    background: rgba(6, 12, 24, 0.86);
    border: 1px solid rgba(148, 163, 184, 0.3);
    font-size: 11px;
    font-weight: 700;
    backdrop-filter: blur(5px);
  }
  .tb-pill.troops { color: #93c5fd; border-color: rgba(56, 189, 248, 0.45); }
  .tb-pill.gold { color: #facc15; border-color: rgba(250, 204, 21, 0.45); }
  .tb-pill.act-pill { pointer-events: auto; color: #f8fafc; border-color: rgba(56, 189, 248, 0.5); }

  .relic-strip {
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

  .relic-chip {
    font-size: 10px;
    font-weight: 800;
    padding: 2px 7px;
    border-radius: 999px;
    background: rgba(6, 12, 24, 0.86);
    border: 1px solid;
  }

  .tb-toast {
    position: absolute;
    top: 66px;
    left: 50%;
    transform: translateX(-50%);
    background: rgba(15, 23, 42, 0.94);
    border: 1px solid #facc15;
    color: #fde047;
    padding: 4px 11px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 800;
    white-space: nowrap;
  }

  .tb-dock {
    background: rgba(8, 14, 26, 0.96);
    border-top: 1px solid var(--border);
    padding: 7px 9px calc(9px + var(--safe-bottom));
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .send-bar {
    display: flex;
    align-items: center;
    gap: 5px;
  }

  .send-lbl {
    font-size: 11px;
    font-weight: 800;
    color: var(--text-muted);
    margin-right: 2px;
  }

  .frac-btn {
    flex: 1;
    padding: 5px 4px;
    border-radius: 8px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    font-size: 11.5px;
    font-weight: 800;
  }
  .frac-btn.active {
    background: rgba(37, 99, 235, 0.35);
    border-color: #60a5fa;
    color: #fff;
  }

  .tool-grid {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 5px;
  }

  .tool-btn {
    padding: 6px 3px;
    border-radius: 10px;
    background: var(--surface-2);
    border: 1.5px solid var(--border);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1px;
    font-size: 10.5px;
    font-weight: 800;
  }
  .tool-btn small { font-size: 9.5px; color: #facc15; }
  .tool-btn.active { border-color: #38bdf8; background: rgba(56, 189, 248, 0.2); }
  .tool-btn.missile { border-color: rgba(239, 68, 68, 0.5); }
  .tool-btn.missile.active { border-color: #ef4444; background: rgba(239, 68, 68, 0.25); }

  @media (orientation: landscape) and (min-width: 640px) {
    .tb-wrap {
      flex-direction: row;
    }
    .tb-dock {
      width: 240px;
      border-top: none;
      border-left: 1px solid var(--border);
      justify-content: center;
      padding: 10px;
    }
    .tool-grid {
      grid-template-columns: repeat(2, 1fr);
    }
    .tool-btn.missile {
      grid-column: span 2;
    }
  }

  .over-mask {
    position: absolute; inset: 0; background: rgba(3, 6, 14, 0.84); backdrop-filter: blur(6px);
    display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 30;
  }
  .over-card {
    background: var(--surface); border: 1px solid var(--border); border-radius: 20px;
    padding: 18px; width: 100%; max-width: 365px; text-align: center;
    display: flex; flex-direction: column; gap: 10px;
  }
  .eyebrow { font-size: 11px; font-weight: 900; letter-spacing: 0.08em; color: #facc15; }
  .over-card h2, .over-card h3 { margin: 0; }
  .guide-list {
    margin: 0; padding-left: 18px; text-align: left; font-size: 12px;
    color: var(--text-muted); display: flex; flex-direction: column; gap: 6px;
  }
  .relic-list { display: flex; flex-direction: column; gap: 8px; }
  .relic-btn {
    display: flex; align-items: center; gap: 12px; padding: 11px; border-radius: 13px;
    background: var(--surface-2); border: 1.5px solid var(--rc); text-align: left;
  }
  .r-ic { font-size: 22px; }
  .r-b { display: flex; flex-direction: column; gap: 2px; }
  .r-b strong { font-size: 13.5px; display: flex; align-items: center; gap: 6px; }
  .r-b span { font-size: 11.5px; color: var(--text-muted); }
  .stk {
    font-size: 10px; padding: 1px 6px; border-radius: 999px;
    background: rgba(34, 197, 94, 0.22); color: #86efac;
  }

  .map-picker {
    display: flex;
    flex-direction: column;
    gap: 6px;
    text-align: left;
  }
  .mp-label {
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.06em;
    color: #94a3b8;
    text-align: center;
  }
  .mp-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 6px;
  }
  .mp-btn {
    padding: 7px 8px;
    border-radius: 11px;
    background: var(--surface-2);
    border: 1.5px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: 2px;
    text-align: left;
    color: #f8fafc;
    cursor: pointer;
  }
  .mp-btn strong { font-size: 11.5px; }
  .mp-btn span { font-size: 9.5px; color: var(--text-muted); line-height: 1.25; }
  .mp-btn.active {
    border-color: #38bdf8;
    background: rgba(56, 189, 248, 0.18);
  }
</style>
