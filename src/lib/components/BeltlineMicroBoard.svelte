<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import {
    GRID_COLS,
    GRID_ROWS,
    ITEMS,
    MACHINE_COSTS,
    MACHINE_META,
    MILESTONES,
    RECIPE_ORDER,
    RECIPES,
    STORAGE_KEY,
    TECH_UPGRADES,
    applyOfflineProgress,
    buyTechUpgrade,
    createInitialFactory,
    deserializeFactory,
    getActiveMilestone,
    getItemSellValue,
    getTechCost,
    getThroughputStats,
    placeMachine,
    removeMachine,
    rotateDir,
    serializeFactory,
    setAssemblerRecipe,
    stepFactory,
    type Dir,
    type FactoryState,
    type ItemId,
    type Machine,
    type MachineType,
    type OfflineReport,
    type RecipeId,
    type TechId,
    type ToolType
  } from '../roguelike/beltlineMicro';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    onScoreRecord?: (score: number, won: boolean) => void;
  }

  let { onScoreRecord }: Props = $props();

  // Reactive UI state (NEVER named `state` per Svelte 5 rules)
  let factory = $state<FactoryState>(createInitialFactory());
  let selectedTool = $state<ToolType>('belt');
  let facingDir = $state<Dir>('E');
  let defaultRecipe = $state<RecipeId>('iron_gear');
  let simSpeed = $state<1 | 2>(1);
  let paused = $state(false);
  let showModal = $state<'none' | 'tech' | 'milestones' | 'recipes' | 'pause'>('none');
  let pickerCell = $state<{ x: number; y: number } | null>(null);
  let showResetConfirm = $state(false);
  let offlineBanner = $state<OfflineReport | null>(null);
  let toast = $state('');
  let launchBanner = $state(false);

  // Live HUD counters updated on a throttled cadence so DOM stays silky at 60fps
  let hudCredits = $state(200);
  let hudItemsPerMin = $state(0);
  let hudCreditsPerMin = $state(0);
  let hudTotalDelivered = $state(0);
  let hudCompletedCount = $state(0);
  let hudActiveMilestoneId = $state<string | null>(MILESTONES[0].id);
  let hudActiveMilestoneProgress = $state(0);
  let hudRocketLaunched = $state(false);
  let hudVersion = $state(0); // bumped on purchases/upgrades to refresh modal derived UI

  // Canvas & layout refs
  let stageEl: HTMLDivElement | undefined = $state();
  let canvasEl: HTMLCanvasElement | undefined = $state();
  let tileSize = 36;
  let offsetX = 0;
  let offsetY = 0;
  let canvasW = 504;
  let canvasH = 360;

  // Pointer drag state for smooth belt auto-routing & bulldozing
  let isDragging = false;
  let dragLastCell: { x: number; y: number } | null = null;
  let dragMovedCells = 0;
  let hoverCell: { x: number; y: number } | null = null;

  // Visual juice: floating credit pops & hub pulse
  interface FloatPop {
    x: number;
    y: number;
    text: string;
    color: string;
    life: number;
  }
  const floatPops: FloatPop[] = [];
  let hubPulse = 0;

  let rafId = 0;
  let lastFrameMs = 0;
  let lastSaveMs = 0;
  let lastHudSyncMs = 0;
  let toastTimer: ReturnType<typeof setTimeout> | null = null;

  const DIR_ARROWS: Record<Dir, string> = {
    N: '↑',
    E: '→',
    S: '↓',
    W: '←'
  };

  const TOOL_LIST: Array<{ id: ToolType; icon: string; label: string; cost?: number; color: string }> = [
    { id: 'miner', icon: '⛏', label: 'Miner', cost: MACHINE_COSTS.miner, color: '#38bdf8' },
    { id: 'belt', icon: '➔', label: 'Belt', cost: MACHINE_COSTS.belt, color: '#f59e0b' },
    { id: 'splitter', icon: '🔀', label: 'Split', cost: MACHINE_COSTS.splitter, color: '#a855f7' },
    { id: 'smelter', icon: '🔥', label: 'Smelt', cost: MACHINE_COSTS.smelter, color: '#f97316' },
    { id: 'assembler', icon: '⚙', label: 'Asm', cost: MACHINE_COSTS.assembler, color: '#06b6d4' },
    { id: 'bulldoze', icon: '🗑', label: 'Clear', color: '#ef4444' }
  ];

  let activeMilestone = $derived.by(() => {
    void hudVersion;
    return MILESTONES.find((m) => m.id === hudActiveMilestoneId) ?? null;
  });

  let pickerMachine = $derived.by(() => {
    void hudVersion;
    if (!pickerCell) return null;
    const m = factory.grid[pickerCell.y]?.[pickerCell.x]?.machine ?? null;
    return m && m.type === 'assembler' ? m : null;
  });

  function showToast(msg: string) {
    toast = msg;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (toast === msg) toast = '';
    }, 2200);
  }

  function syncHud() {
    const stats = getThroughputStats(factory);
    hudCredits = factory.credits;
    hudItemsPerMin = stats.itemsPerMin;
    hudCreditsPerMin = stats.creditsPerMin;
    hudTotalDelivered = factory.totalDelivered;
    hudCompletedCount = factory.completedMilestones.length;
    hudRocketLaunched = factory.rocketLaunched;
    const ms = getActiveMilestone(factory);
    hudActiveMilestoneId = ms ? ms.id : null;
    hudActiveMilestoneProgress = ms ? factory.delivered[ms.itemId] ?? 0 : 0;
  }

  function saveFactory() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, serializeFactory(factory));
      }
    } catch {
      // Ignore quota errors
    }
  }

  function loadFactory() {
    try {
      if (typeof localStorage === 'undefined') return;
      const raw = localStorage.getItem(STORAGE_KEY);
      const loaded = deserializeFactory(raw);
      if (loaded) {
        const elapsedSec = (Date.now() - (loaded.lastSavedAt || Date.now())) / 1000;
        const report = applyOfflineProgress(loaded, elapsedSec);
        factory = loaded;
        if (report) {
          offlineBanner = report;
        }
      }
    } catch {
      // Start fresh on parse error
    }
    syncHud();
  }

  function handleResetFactory() {
    factory = createInitialFactory();
    floatPops.length = 0;
    offlineBanner = null;
    launchBanner = false;
    showResetConfirm = false;
    showModal = 'none';
    pickerCell = null;
    paused = false;
    saveFactory();
    syncHud();
    hudVersion += 1;
    haptics.drop();
    sound.flip();
    showToast('Factory reset — fresh grid ready!');
  }

  function handleRotateTool() {
    facingDir = rotateDir(facingDir, true);
    haptics.tap();
    sound.tap();
  }

  function handleToggleSpeed() {
    simSpeed = simSpeed === 1 ? 2 : 1;
    haptics.tap();
    sound.tap();
  }

  function handleTogglePause() {
    if (paused) {
      paused = false;
      if (showModal === 'pause') showModal = 'none';
      showResetConfirm = false;
    } else {
      paused = true;
      pickerCell = null;
      showResetConfirm = false;
      showModal = 'pause';
    }
    haptics.tap();
    sound.tap();
  }

  function handleResumeFromPause() {
    paused = false;
    showModal = 'none';
    showResetConfirm = false;
    haptics.tap();
    sound.tap();
  }

  function handlePickRecipe(recipeId: RecipeId) {
    if (!pickerCell) return;
    const rec = setAssemblerRecipe(factory, pickerCell.x, pickerCell.y, recipeId);
    if (rec) {
      defaultRecipe = rec.id;
      hudVersion += 1;
      saveFactory();
      haptics.tap();
      sound.tap();
      showToast(`⚙ ${rec.name} selected`);
    }
    pickerCell = null;
  }

  function handleRotatePickerAssembler() {
    if (!pickerCell) return;
    const m = factory.grid[pickerCell.y]?.[pickerCell.x]?.machine;
    if (m && m.type === 'assembler') {
      m.dir = rotateDir(m.dir, true);
      hudVersion += 1;
      saveFactory();
      haptics.tap();
      sound.tap();
    }
  }

  function handleBuyTech(techId: TechId) {
    const res = buyTechUpgrade(factory, techId);
    if (res.ok) {
      haptics.drop();
      sound.chime();
      syncHud();
      hudVersion += 1;
      saveFactory();
      const def = TECH_UPGRADES.find((t) => t.id === techId);
      if (def) showToast(`${def.icon} ${def.name} Lv.${factory.tech[techId]}!`);
    } else {
      haptics.illegal();
      sound.illegal();
      if (res.reason) showToast(res.reason);
    }
  }

  function formatDuration(sec: number): string {
    if (sec < 60) return `${sec}s`;
    const mins = Math.floor(sec / 60);
    if (mins < 60) return `${mins}m`;
    const hrs = Math.floor(mins / 60);
    const remM = mins % 60;
    return `${hrs}h ${remM}m`;
  }

  // --- Coordinate Mapping & Pointer Input ---
  function updateCanvasLayout() {
    if (!stageEl || !canvasEl) return;
    const rect = stageEl.getBoundingClientRect();
    const availW = Math.max(240, Math.floor(rect.width));
    const availH = Math.max(180, Math.floor(rect.height));

    const pad = 6;
    const rawTile = Math.floor(Math.min((availW - pad * 2) / GRID_COLS, (availH - pad * 2) / GRID_ROWS));
    tileSize = Math.max(18, rawTile);

    canvasW = availW;
    canvasH = availH;
    offsetX = Math.floor((canvasW - tileSize * GRID_COLS) / 2);
    offsetY = Math.floor((canvasH - tileSize * GRID_ROWS) / 2);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvasEl.width = Math.floor(canvasW * dpr);
    canvasEl.height = Math.floor(canvasH * dpr);
    canvasEl.style.width = `${canvasW}px`;
    canvasEl.style.height = `${canvasH}px`;
    const ctx = canvasEl.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  function clientToCell(clientX: number, clientY: number): { x: number; y: number } | null {
    if (!canvasEl) return null;
    const rect = canvasEl.getBoundingClientRect();
    const px = clientX - rect.left - offsetX;
    const py = clientY - rect.top - offsetY;
    const cx = Math.floor(px / tileSize);
    const cy = Math.floor(py / tileSize);
    if (cx < 0 || cx >= GRID_COLS || cy < 0 || cy >= GRID_ROWS) return null;
    return { x: cx, y: cy };
  }

  function stepDirBetween(from: { x: number; y: number }, to: { x: number; y: number }): Dir | null {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    if (dx === 0 && dy === 0) return null;
    if (Math.abs(dx) >= Math.abs(dy)) {
      return dx > 0 ? 'E' : 'W';
    }
    return dy > 0 ? 'S' : 'N';
  }

  function applyToolAt(x: number, y: number, dir: Dir, isTap: boolean) {
    const cell = factory.grid[y][x];
    if (cell.isHub) {
      if (isTap) {
        showModal = 'milestones';
        haptics.tap();
      }
      return;
    }

    if (selectedTool === 'bulldoze') {
      const res = removeMachine(factory, x, y);
      if (res.ok) {
        haptics.tap();
        sound.flip();
        if (res.refund) {
          floatPops.push({
            x: offsetX + (x + 0.5) * tileSize,
            y: offsetY + (y + 0.3) * tileSize,
            text: `+$${res.refund}`,
            color: '#4ade80',
            life: 0.9
          });
        }
        syncHud();
      }
      return;
    }

    // Tapping an existing Assembler opens the crisp Recipe Picker modal
    if (isTap && cell.machine && cell.machine.type === 'assembler') {
      pickerCell = { x, y };
      haptics.tap();
      sound.tap();
      return;
    }

    const res = placeMachine(factory, x, y, selectedTool as MachineType, dir, defaultRecipe);
    if (res.ok) {
      haptics.pickup();
      sound.move();
      syncHud();
    } else if (isTap && res.reason && res.reason !== 'Already placed') {
      haptics.illegal();
      sound.illegal();
      showToast(res.reason);
    }
  }

  function onPointerDown(e: PointerEvent) {
    if (!canvasEl) return;
    canvasEl.setPointerCapture(e.pointerId);
    const cell = clientToCell(e.clientX, e.clientY);
    if (!cell) return;
    isDragging = true;
    dragLastCell = cell;
    dragMovedCells = 0;
    hoverCell = cell;
    applyToolAt(cell.x, cell.y, facingDir, true);
  }

  function onPointerMove(e: PointerEvent) {
    const cell = clientToCell(e.clientX, e.clientY);
    hoverCell = cell;
    if (!isDragging || !cell || !dragLastCell) return;
    if (cell.x === dragLastCell.x && cell.y === dragLastCell.y) return;

    dragMovedCells += 1;
    const stepDir = stepDirBetween(dragLastCell, cell);

    if (selectedTool === 'belt' && stepDir) {
      // Auto-orient the previous belt to point into this new cell, then place the new belt facing stepDir!
      const prevCell = factory.grid[dragLastCell.y][dragLastCell.x];
      if (prevCell.machine && prevCell.machine.type === 'belt') {
        prevCell.machine.dir = stepDir;
      }
      facingDir = stepDir;
      applyToolAt(cell.x, cell.y, stepDir, false);
    } else if (selectedTool === 'bulldoze') {
      applyToolAt(cell.x, cell.y, facingDir, false);
    }

    dragLastCell = cell;
  }

  function onPointerUp(e: PointerEvent) {
    if (canvasEl && canvasEl.hasPointerCapture(e.pointerId)) {
      canvasEl.releasePointerCapture(e.pointerId);
    }
    isDragging = false;
    dragLastCell = null;
    dragMovedCells = 0;
  }

  function onPointerLeave() {
    hoverCell = null;
  }

  function onKeyDown(e: KeyboardEvent) {
    if (pickerCell) {
      if (e.key === 'Escape') pickerCell = null;
      return;
    }
    if (showModal !== 'none') {
      if (e.key === 'Escape') {
        if (showModal === 'pause') {
          handleResumeFromPause();
        } else {
          showModal = 'none';
        }
      }
      return;
    }
    if (e.key === 'Escape') {
      handleTogglePause();
    } else if (e.key === 'r' || e.key === 'R') {
      handleRotateTool();
    } else if (e.key === ' ') {
      e.preventDefault();
      handleTogglePause();
    } else if (e.key === '1') {
      selectedTool = 'miner';
    } else if (e.key === '2') {
      selectedTool = 'belt';
    } else if (e.key === '3') {
      selectedTool = 'splitter';
    } else if (e.key === '4') {
      selectedTool = 'smelter';
    } else if (e.key === '5') {
      selectedTool = 'assembler';
    } else if (e.key === '6' || e.key === 'x' || e.key === 'X') {
      selectedTool = 'bulldoze';
    }
  }

  // --- Crisp Canvas Rendering ---
  function dirToAngle(dir: Dir): number {
    switch (dir) {
      case 'E':
        return 0;
      case 'S':
        return Math.PI / 2;
      case 'W':
        return Math.PI;
      case 'N':
        return -Math.PI / 2;
    }
  }

  function edgePoint(cx: number, cy: number, dir: Dir, half: number): { x: number; y: number } {
    switch (dir) {
      case 'N':
        return { x: cx, y: cy - half };
      case 'E':
        return { x: cx + half, y: cy };
      case 'S':
        return { x: cx, y: cy + half };
      case 'W':
        return { x: cx - half, y: cy };
    }
  }

  function drawItemShape(
    ctx: CanvasRenderingContext2D,
    itemId: ItemId,
    x: number,
    y: number,
    r: number,
    timeSec: number
  ) {
    const def = ITEMS[itemId];
    ctx.save();
    ctx.translate(x, y);

    // Subtle drop shadow
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.arc(1, 1.5, r, 0, Math.PI * 2);
    ctx.fill();

    switch (def.shape) {
      case 'ore': {
        ctx.fillStyle = def.color;
        ctx.beginPath();
        ctx.moveTo(-r * 0.85, -r * 0.25);
        ctx.lineTo(-r * 0.2, -r * 0.9);
        ctx.lineTo(r * 0.75, -r * 0.5);
        ctx.lineTo(r * 0.85, r * 0.45);
        ctx.lineTo(0, r * 0.9);
        ctx.lineTo(-r * 0.8, r * 0.55);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = def.accent;
        ctx.beginPath();
        ctx.arc(-r * 0.22, -r * 0.28, r * 0.3, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'plate': {
        ctx.fillStyle = def.color;
        ctx.strokeStyle = def.accent;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(-r * 0.9, -r * 0.65, r * 1.8, r * 1.3, 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(-r * 0.65, -r * 0.4, r * 1.3, r * 0.28);
        break;
      }
      case 'gear': {
        ctx.rotate(timeSec * 1.8);
        ctx.fillStyle = def.color;
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 1;
        const teeth = 6;
        ctx.beginPath();
        for (let i = 0; i < teeth * 2; i++) {
          const rad = i % 2 === 0 ? r * 1.05 : r * 0.68;
          const a = (i * Math.PI) / teeth;
          if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
          else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'wire': {
        ctx.strokeStyle = def.color;
        ctx.lineWidth = Math.max(1.8, r * 0.34);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = def.accent;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.42, 0, Math.PI * 1.5);
        ctx.stroke();
        break;
      }
      case 'circuit': {
        ctx.fillStyle = '#15803d';
        ctx.strokeStyle = '#86efac';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(-r * 0.85, -r * 0.85, r * 1.7, r * 1.7, 2);
        ctx.fill();
        ctx.stroke();
        // Gold trace & black IC
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(-r * 0.55, -r * 0.12, r * 1.1, r * 0.24);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(-r * 0.35, -r * 0.35, r * 0.7, r * 0.7);
        break;
      }
      case 'chip': {
        ctx.fillStyle = '#0891b2';
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(-r * 0.82, -r * 0.82, r * 1.64, r * 1.64, 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ecfeff';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'rocket': {
        ctx.fillStyle = '#e11d48';
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.95, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
    }
    ctx.restore();
  }

  function drawMachine(
    ctx: CanvasRenderingContext2D,
    m: Machine,
    x: number,
    y: number,
    ts: number,
    timeSec: number
  ) {
    const px = offsetX + x * ts;
    const py = offsetY + y * ts;
    const cx = px + ts / 2;
    const cy = py + ts / 2;
    const pad = Math.max(2, ts * 0.08);

    if (m.type === 'belt') {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(dirToAngle(m.dir));

      // Belt track
      const bw = ts * 0.72;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-ts / 2, -bw / 2, ts, bw);

      // Metallic rails
      ctx.fillStyle = '#475569';
      ctx.fillRect(-ts / 2, -bw / 2, ts, 2.2);
      ctx.fillRect(-ts / 2, bw / 2 - 2.2, ts, 2.2);

      // Animated scrolling chevrons
      const beltMult = 1 + (factory.tech.expressBelts ?? 0) * 0.35;
      const scroll = ((paused ? 0 : timeSec) * 1.45 * beltMult) % 1;
      ctx.strokeStyle = (factory.tech.expressBelts ?? 0) >= 2 ? '#38bdf8' : '#f59e0b';
      ctx.lineWidth = Math.max(1.5, ts * 0.065);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = -1; i <= 1; i++) {
        const ox = (i + scroll - 0.5) * (ts * 0.5);
        if (ox < -ts * 0.48 || ox > ts * 0.48) continue;
        ctx.beginPath();
        ctx.moveTo(ox - ts * 0.12, -bw * 0.24);
        ctx.lineTo(ox + ts * 0.08, 0);
        ctx.lineTo(ox - ts * 0.12, bw * 0.24);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (m.type === 'splitter') {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(dirToAngle(m.dir));

      // Splitter housing
      ctx.fillStyle = '#2e1065';
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-ts / 2 + pad, -ts / 2 + pad, ts - pad * 2, ts - pad * 2, 5);
      ctx.fill();
      ctx.stroke();

      // Rear intake notch
      ctx.fillStyle = '#c084fc';
      ctx.beginPath();
      ctx.moveTo(-ts * 0.36, -ts * 0.12);
      ctx.lineTo(-ts * 0.18, 0);
      ctx.lineTo(-ts * 0.36, ts * 0.12);
      ctx.closePath();
      ctx.fill();

      // Left (top in local coords) & Right (bottom in local coords) output arrows
      const leftActive = !m.splitToggle;
      ctx.fillStyle = leftActive ? '#fde047' : '#9333ea';
      ctx.beginPath();
      ctx.moveTo(-ts * 0.12, -ts * 0.18);
      ctx.lineTo(0, -ts * 0.38);
      ctx.lineTo(ts * 0.12, -ts * 0.18);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = !leftActive ? '#fde047' : '#9333ea';
      ctx.beginPath();
      ctx.moveTo(-ts * 0.12, ts * 0.18);
      ctx.lineTo(0, ts * 0.38);
      ctx.lineTo(ts * 0.12, ts * 0.18);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
      return;
    }

    // Miner, Smelter, Assembler base chassis
    ctx.save();
    const bgMap: Record<string, string> = {
      miner: '#0c4a6e',
      smelter: '#7c2d12',
      assembler: '#164e63'
    };
    const borderMap: Record<string, string> = {
      miner: '#38bdf8',
      smelter: (m.fuelTimer ?? 0) > 0 ? '#fde047' : '#fb923c',
      assembler: '#22d3ee'
    };

    ctx.fillStyle = bgMap[m.type] ?? '#1e293b';
    ctx.strokeStyle = borderMap[m.type] ?? '#94a3b8';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(px + pad, py + pad, ts - pad * 2, ts - pad * 2, 6);
    ctx.fill();
    ctx.stroke();

    // Output directional chute arrow on edge
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(dirToAngle(m.dir));
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(ts * 0.25, -ts * 0.14);
    ctx.lineTo(ts * 0.46, 0);
    ctx.lineTo(ts * 0.25, ts * 0.14);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Machine-specific animated core
    if (m.type === 'miner') {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(m.active && !paused ? timeSec * 4.5 : 0);
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, ts * 0.21, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, -ts * 0.1);
        ctx.lineTo(0, -ts * 0.28);
        ctx.stroke();
      }
      ctx.restore();
    } else if (m.type === 'smelter') {
      const flicker = m.active && !paused ? 0.85 + Math.sin(timeSec * 16) * 0.18 : 0.4;
      const flameR = ts * 0.22 * flicker;
      const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, flameR * 1.4);
      grad.addColorStop(0, '#fef08a');
      grad.addColorStop(0.55, (m.fuelTimer ?? 0) > 0 ? '#38bdf8' : '#f97316');
      grad.addColorStop(1, 'rgba(249,115,22,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, flameR * 1.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (m.type === 'assembler') {
      // Rotating gear backdrop
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(m.active && !paused ? timeSec * 2.5 : 0);
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, ts * 0.27, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Recipe output item badge right in the center
      const rec = RECIPES[m.recipeId ?? 'iron_gear'];
      drawItemShape(ctx, rec.output, cx, cy, ts * 0.19, timeSec);
    }

    // Bottom progress bar when working
    if (m.workProgress > 0.01) {
      const barW = ts - pad * 3.2;
      const barH = Math.max(2.5, ts * 0.08);
      const bx = px + pad * 1.6;
      const by = py + ts - pad - barH - 1.5;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(bx, by, barW, barH);
      ctx.fillStyle = m.type === 'smelter' ? '#fb923c' : '#22d3ee';
      ctx.fillRect(bx, by, barW * Math.min(1, m.workProgress), barH);
    }

    ctx.restore();
  }

  function renderFrame(timeMs: number) {
    if (!canvasEl) return;
    const ctx = canvasEl.getContext('2d');
    if (!ctx) return;
    const timeSec = timeMs / 1000;
    const ts = tileSize;

    // Background
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, canvasW, canvasH);

    // Subtle grid backdrop frame
    ctx.fillStyle = '#0c1322';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(offsetX - 2, offsetY - 2, GRID_COLS * ts + 4, GRID_ROWS * ts + 4, 8);
    ctx.fill();
    ctx.stroke();

    // Pass 1: Floor tiles & Ore patches
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        const cell = factory.grid[y][x];
        const px = offsetX + x * ts;
        const py = offsetY + y * ts;

        // Subtle checkerboard industrial steel
        ctx.fillStyle = (x + y) % 2 === 0 ? '#0f172a' : '#111c33';
        ctx.fillRect(px + 0.5, py + 0.5, ts - 1, ts - 1);

        if (cell.ore) {
          const item = ITEMS[cell.ore];
          ctx.fillStyle = `${item.color}28`;
          ctx.fillRect(px + 1, py + 1, ts - 2, ts - 2);

          // Mineral vein speckles
          ctx.fillStyle = `${item.color}99`;
          ctx.beginPath();
          ctx.arc(px + ts * 0.28, py + ts * 0.34, ts * 0.11, 0, Math.PI * 2);
          ctx.arc(px + ts * 0.66, py + ts * 0.62, ts * 0.13, 0, Math.PI * 2);
          ctx.arc(px + ts * 0.42, py + ts * 0.72, ts * 0.08, 0, Math.PI * 2);
          ctx.fill();

          // Ore badge (only if no machine covers it, or small corner tag)
          if (!cell.machine) {
            ctx.fillStyle = item.accent;
            ctx.font = `700 ${Math.max(9, Math.floor(ts * 0.28))}px ui-monospace, SFMono-Regular, monospace`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(item.short, px + ts * 0.5, py + ts * 0.5);
          }
        }
      }
    }

    // Pass 2: Central 2x2 Launch Hub at (6..7, 4..5)
    {
      const hx = offsetX + 6 * ts;
      const hy = offsetY + 4 * ts;
      const hw = 2 * ts;
      const hh = 2 * ts;

      ctx.save();
      const pulseGlow = 0.22 + hubPulse * 0.55;
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = factory.rocketLaunched ? '#fde047' : '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(hx + 2, hy + 2, hw - 4, hh - 4, 8);
      ctx.fill();
      ctx.stroke();

      // Inner glowing pad
      const grad = ctx.createRadialGradient(hx + hw / 2, hy + hh / 2, 4, hx + hw / 2, hy + hh / 2, hw * 0.52);
      grad.addColorStop(0, `rgba(56, 189, 248, ${pulseGlow})`);
      grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(hx + 3, hy + 3, hw - 6, hh - 6);

      // Corner hazard marks
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.75;
      const m = Math.max(5, Math.min(8, Math.floor(ts * 0.19)));
      ctx.strokeRect(hx + m, hy + m, hw - m * 2, hh - m * 2);

      // Rocket icon + HUB label (crisp padding so text never crowds orange border)
      ctx.font = `${Math.max(14, Math.floor(ts * 0.54))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🚀', hx + hw / 2, hy + hh * 0.4);

      const hubInnerW = Math.max(24, hw - m * 2 - 8);
      const hubFontSize = Math.max(7, Math.min(10, Math.floor(ts * 0.17)));
      ctx.fillStyle = '#e2e8f0';
      ctx.font = `800 ${hubFontSize}px ui-sans-serif, system-ui, sans-serif`;
      ctx.fillText('LAUNCH HUB', hx + hw / 2, hy + hh * 0.72, hubInnerW);
      ctx.restore();
    }

    // Pass 3: Placed Machines
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        const m = factory.grid[y][x].machine;
        if (m) {
          drawMachine(ctx, m, x, y, ts, timeSec);
        }
      }
    }

    // Pass 4: Moving Items on Belts & Splitters (drawn on top so they glide seamlessly!)
    const itemRadius = Math.max(4.5, ts * 0.22);
    for (let y = 0; y < GRID_ROWS; y++) {
      for (let x = 0; x < GRID_COLS; x++) {
        const m = factory.grid[y][x].machine;
        if (!m || !m.item) continue;

        const cx = offsetX + (x + 0.5) * ts;
        const cy = offsetY + (y + 0.5) * ts;
        const half = ts * 0.5;
        const p = m.item.progress;

        const startPt = edgePoint(cx, cy, m.item.fromDir, half);
        const exitDir = m.type === 'splitter' ? m.dir : m.dir;
        const endPt = edgePoint(cx, cy, exitDir, half);

        let ix: number;
        let iy: number;
        if (p <= 0.5) {
          const t = p * 2;
          ix = startPt.x + (cx - startPt.x) * t;
          iy = startPt.y + (cy - startPt.y) * t;
        } else {
          const t = (p - 0.5) * 2;
          ix = cx + (endPt.x - cx) * t;
          iy = cy + (endPt.y - cy) * t;
        }

        drawItemShape(ctx, m.item.id, ix, iy, itemRadius, timeSec);
      }
    }

    // Pass 5: Hover Ghost Preview
    if (hoverCell) {
      const { x, y } = hoverCell;
      const cell = factory.grid[y][x];
      if (!cell.isHub) {
        const px = offsetX + x * ts;
        const py = offsetY + y * ts;
        ctx.save();
        ctx.strokeStyle = selectedTool === 'bulldoze' ? '#ef4444' : '#fde047';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(px + 2, py + 2, ts - 4, ts - 4);
        ctx.restore();
      }
    }

    // Pass 6: Floating credit pops
    for (let i = floatPops.length - 1; i >= 0; i--) {
      const pop = floatPops[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, pop.life));
      ctx.fillStyle = pop.color;
      ctx.font = `800 ${Math.max(11, Math.floor(ts * 0.34))}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }
  }

  function loop(now: number) {
    if (!lastFrameMs) lastFrameMs = now;
    const rawDt = Math.min(0.1, (now - lastFrameMs) / 1000);
    lastFrameMs = now;

    if (!paused) {
      const ev = stepFactory(factory, rawDt * simSpeed);
      if (ev.deliveredCount > 0) {
        hubPulse = 1;
        if (floatPops.length < 14) {
          floatPops.push({
            x: offsetX + 7 * tileSize + (Math.random() - 0.5) * tileSize * 0.8,
            y: offsetY + 4.3 * tileSize,
            text: `+$${ev.creditsGained}`,
            color: '#fde047',
            life: 1.0
          });
        }
      }
      if (ev.milestonesCompleted.length > 0) {
        for (const ms of ev.milestonesCompleted) {
          haptics.win();
          sound.chime();
          showToast(`🏆 Milestone: ${ms.title} (+$${ms.reward}!)`);
        }
        hudVersion += 1;
        saveFactory();
      }
      if (ev.rocketLaunchedNow) {
        launchBanner = true;
        haptics.win();
        sound.win();
        onScoreRecord?.(factory.totalCreditsEarned, true);
      }
    }

    // Animate visual particles
    hubPulse = Math.max(0, hubPulse - rawDt * 2.8);
    for (let i = floatPops.length - 1; i >= 0; i--) {
      floatPops[i].y -= rawDt * 24;
      floatPops[i].life -= rawDt * 1.15;
      if (floatPops[i].life <= 0) floatPops.splice(i, 1);
    }

    renderFrame(now);

    if (now - lastHudSyncMs > 180) {
      syncHud();
      lastHudSyncMs = now;
    }

    if (now - lastSaveMs > 5000) {
      saveFactory();
      lastSaveMs = now;
    }

    rafId = requestAnimationFrame(loop);
  }

  let resizeObserver: ResizeObserver | null = null;

  function onVisibilityChange() {
    if (document.hidden) {
      paused = true;
      saveFactory();
    }
  }

  onMount(() => {
    loadFactory();
    updateCanvasLayout();

    if (stageEl && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => updateCanvasLayout());
      resizeObserver.observe(stageEl);
    }
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('visibilitychange', onVisibilityChange);
    rafId = requestAnimationFrame(loop);
  });

  onDestroy(() => {
    if (rafId) cancelAnimationFrame(rafId);
    if (resizeObserver) resizeObserver.disconnect();
    if (toastTimer) clearTimeout(toastTimer);
    window.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    saveFactory();
  });
</script>

<div class="beltline-shell">
  <!-- Top HUD Bar -->
  <header class="hud-bar">
    <div class="hud-left">
      <div class="stat-pill credits" title="Credits">
        <span class="pill-icon">💰</span>
        <span class="pill-val">${hudCredits.toLocaleString()}</span>
      </div>
      <div class="stat-pill throughput" title="Live Throughput">
        <span class="pill-val">{hudItemsPerMin}<small>/m</small></span>
        <span class="pill-sub">${hudCreditsPerMin}/m</span>
      </div>
    </div>

    <!-- Active Milestone Mini Tracker -->
    <button
      class="milestone-pill"
      onclick={() => {
        showModal = 'milestones';
        haptics.tap();
      }}
      title="View Factory Milestones"
    >
      {#if activeMilestone}
        <span class="ms-label">
          🏆 {activeMilestone.index}/8 {ITEMS[activeMilestone.itemId].short}
          <strong>{Math.min(hudActiveMilestoneProgress, activeMilestone.target)}/{activeMilestone.target}</strong>
        </span>
        <span class="ms-bar">
          <span
            class="ms-fill"
            style:width={`${Math.min(100, (hudActiveMilestoneProgress / activeMilestone.target) * 100)}%`}
          ></span>
        </span>
      {:else}
        <span class="ms-label">🚀 All 8 Milestones Complete!</span>
      {/if}
    </button>

    <div class="hud-right">
      <button class="ctrl-btn" class:active={simSpeed === 2} onclick={handleToggleSpeed} title="Toggle Speed">
        {simSpeed}×
      </button>
      <button class="ctrl-btn" class:paused={paused} onclick={handleTogglePause} title="Pause / Resume">
        {paused ? '▶' : '⏸'}
      </button>
      <button
        class="ctrl-btn tech-btn"
        onclick={() => {
          showModal = 'tech';
          haptics.tap();
        }}
        title="Tech Upgrades"
      >
        ⚡
      </button>
    </div>
  </header>

  <!-- Main Workspace (adapts between Portrait stacked & Landscape side-dock) -->
  <div class="workspace">
    <div class="canvas-stage" bind:this={stageEl}>
      <canvas
        bind:this={canvasEl}
        onpointerdown={onPointerDown}
        onpointermove={onPointerMove}
        onpointerup={onPointerUp}
        onpointercancel={onPointerUp}
        onpointerleave={onPointerLeave}
      ></canvas>

      {#if paused}
        <div class="pause-badge">PAUSED</div>
      {/if}

      {#if toast}
        <div class="toast-banner">{toast}</div>
      {/if}

      {#if offlineBanner}
        <div class="offline-card">
          <div class="offline-title">🛸 Offline Drones Report</div>
          <div class="offline-body">
            Away <strong>{formatDuration(offlineBanner.elapsedSec)}</strong> — collected
            <strong>+${offlineBanner.creditsEarned.toLocaleString()}</strong>
            (~{offlineBanner.estimatedItems} items)
          </div>
          <button class="offline-ok" onclick={() => (offlineBanner = null)}>Collect</button>
        </div>
      {/if}

      {#if launchBanner}
        <div class="launch-card">
          <div class="launch-title">🚀 ORBITAL ROCKET LAUNCHED!</div>
          <div class="launch-body">
            All 8 Factory Milestones achieved! Total earned:
            <strong>${factory.totalCreditsEarned.toLocaleString()}</strong>. Keep optimizing in Endless Mode!
          </div>
          <button class="offline-ok" onclick={() => (launchBanner = false)}>Keep Building</button>
        </div>
      {/if}
    </div>

    <!-- Tool Dock -->
    <aside class="tool-dock">
      <div class="tool-grid">
        {#each TOOL_LIST as tool}
          <button
            class="tool-btn"
            class:selected={selectedTool === tool.id}
            class:danger={tool.id === 'bulldoze'}
            style:--tool-color={tool.color}
            onclick={() => {
              selectedTool = tool.id;
              haptics.tap();
              sound.tap();
            }}
          >
            <span class="tool-icon">{tool.icon}</span>
            <span class="tool-label">{tool.label}</span>
            {#if tool.cost !== undefined}
              <span class="tool-cost">${tool.cost}</span>
            {:else}
              <span class="tool-cost refund">100%</span>
            {/if}
          </button>
        {/each}
      </div>

      <div class="dock-actions">
        <button class="action-btn rotate-btn" onclick={handleRotateTool} title="Rotate machine (R)">
          <span class="rot-arrow">{DIR_ARROWS[facingDir]}</span>
          <span>↻ Rotate</span>
        </button>
        <button
          class="action-btn"
          onclick={() => {
            showModal = 'recipes';
            haptics.tap();
          }}
        >
          📖 Guide
        </button>
        <button
          class="action-btn"
          onclick={() => {
            showModal = 'tech';
            haptics.tap();
          }}
        >
          ⚡ Tech
        </button>
      </div>

      <div class="tool-hint">
        {#if selectedTool === 'bulldoze'}
          Tap or drag to clear machines (100% refund)
        {:else}
          {MACHINE_META[selectedTool].hint}
        {/if}
      </div>
    </aside>
  </div>

  <!-- Pause Modal -->
  {#if showModal === 'pause'}
    <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
    <div class="modal-backdrop" onclick={handleResumeFromPause}>
      <div class="modal-panel pause-panel" onclick={(e) => e.stopPropagation()}>
        <div class="pause-header">
          <h3>⏸ Factory Paused</h3>
          <div class="pause-stats">
            <span>💰 ${hudCredits.toLocaleString()}</span>
            <span>⚡ {hudItemsPerMin}/m</span>
            <span>🏆 {hudCompletedCount}/8</span>
          </div>
        </div>
        <div class="pause-menu">
          <button class="pause-btn primary" onclick={handleResumeFromPause}>
            ▶ Resume
          </button>
          <button
            class="pause-btn"
            onclick={() => {
              showModal = 'tech';
              haptics.tap();
              sound.tap();
            }}
          >
            ⚡ Tech & Goals
          </button>
          <button
            class="pause-btn"
            onclick={() => {
              showModal = 'recipes';
              haptics.tap();
              sound.tap();
            }}
          >
            📖 Guide
          </button>
          {#if !showResetConfirm}
            <button
              class="pause-btn danger"
              onclick={() => {
                showResetConfirm = true;
                haptics.tap();
              }}
            >
              ↻ Reset Factory
            </button>
          {:else}
            <div class="pause-reset-confirm">
              <span class="reset-warn">Wipe grid & progress?</span>
              <div class="pause-reset-btns">
                <button class="reset-confirm" onclick={handleResetFactory}>Confirm Reset</button>
                <button class="reset-cancel" onclick={() => (showResetConfirm = false)}>Cancel</button>
              </div>
            </div>
          {/if}
        </div>
      </div>
    </div>
  {/if}

  <!-- Assembler Recipe Picker Modal -->
  {#if pickerCell && pickerMachine}
    {@const _v = hudVersion}
    {@const activeRecipeId = pickerMachine.recipeId ?? 'iron_gear'}
    <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
    <div class="modal-backdrop" onclick={() => (pickerCell = null)}>
      <div class="modal-panel picker-panel" onclick={(e) => e.stopPropagation()}>
        <div class="picker-header">
          <div class="picker-title">
            <span>⚙ Assembler Recipe</span>
            <span class="picker-dir">Out: {DIR_ARROWS[pickerMachine.dir]}</span>
          </div>
          <div class="picker-head-actions">
            <button class="picker-rot-btn" onclick={handleRotatePickerAssembler} title="Rotate output">
              ↻ Rotate
            </button>
            <button class="picker-close" onclick={() => (pickerCell = null)}>✕</button>
          </div>
        </div>

        <div class="picker-list">
          {#each RECIPE_ORDER as rid}
            {@const rec = RECIPES[rid]}
            {@const outItem = ITEMS[rec.output]}
            {@const sellVal = getItemSellValue(factory, rec.output)}
            {@const isCurrent = activeRecipeId === rid}
            <button
              class="picker-row"
              class:active={isCurrent}
              onclick={() => handlePickRecipe(rid)}
            >
              <div class="picker-row-main">
                <div class="picker-row-name">
                  <span class="picker-dot" style:background={outItem.color}></span>
                  <strong>{rec.name}</strong>
                  {#if isCurrent}
                    <span class="picker-active-tag">ACTIVE</span>
                  {/if}
                </div>
                <div class="picker-row-io">
                  {#each Object.entries(rec.inputs) as [inId, qty], idx}
                    {#if idx > 0} + {/if}{qty}× {ITEMS[inId as ItemId].name}
                  {/each}
                  → {rec.outputCount}× {outItem.name}
                </div>
              </div>
              <div class="picker-row-val">
                <strong>${sellVal}{rec.outputCount > 1 ? ' ea' : ''}</strong>
                <span>{rec.craftTime}s</span>
              </div>
            </button>
          {/each}
        </div>
      </div>
    </div>
  {/if}

  <!-- Tech / Milestones / Recipes Modal -->
  {#if showModal === 'tech' || showModal === 'milestones' || showModal === 'recipes'}
    <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
    <div class="modal-backdrop" onclick={() => (showModal = 'none')}>
      <div class="modal-panel" onclick={(e) => e.stopPropagation()}>
        <div class="modal-tabs">
          <button class:active={showModal === 'tech'} onclick={() => (showModal = 'tech')}>
            ⚡ Tech
          </button>
          <button class:active={showModal === 'milestones'} onclick={() => (showModal = 'milestones')}>
            🏆 Goals ({hudCompletedCount}/8)
          </button>
          <button class:active={showModal === 'recipes'} onclick={() => (showModal = 'recipes')}>
            📖 Recipes
          </button>
          <button class="modal-close" onclick={() => (showModal = 'none')}>✕</button>
        </div>

        <div class="modal-body">
          {#if showModal === 'tech'}
            {@const _v = hudVersion}
            <div class="modal-credits">Credits: <strong>${hudCredits.toLocaleString()}</strong></div>
            <div class="card-list">
              {#each TECH_UPGRADES as upg}
                {@const lvl = factory.tech[upg.id] ?? 0}
                {@const maxed = lvl >= upg.maxLevel}
                {@const cost = getTechCost(factory, upg.id)}
                <div class="upgrade-card">
                  <div class="upg-info">
                    <div class="upg-title">
                      <span>{upg.icon} {upg.name}</span>
                      <span class="upg-lvl">Lv.{lvl}/{upg.maxLevel}</span>
                    </div>
                    <div class="upg-desc">{upg.description}</div>
                  </div>
                  <button
                    class="buy-btn"
                    disabled={maxed || hudCredits < cost}
                    onclick={() => handleBuyTech(upg.id)}
                  >
                    {maxed ? 'MAX' : `$${cost.toLocaleString()}`}
                  </button>
                </div>
              {/each}
            </div>
          {:else if showModal === 'milestones'}
            {@const _v = hudVersion}
            <div class="card-list">
              {#each MILESTONES as ms}
                {@const done = factory.completedMilestones.includes(ms.id)}
                {@const cur = Math.min(factory.delivered[ms.itemId] ?? 0, ms.target)}
                <div class="milestone-card" class:done>
                  <div class="ms-head">
                    <span>
                      {done ? '✅' : '🎯'} {ms.index}. {ms.title}
                    </span>
                    <span class="ms-reward">+${ms.reward.toLocaleString()}</span>
                  </div>
                  <div class="ms-sub">
                    Deliver {ms.target} {ITEMS[ms.itemId].name} ({cur}/{ms.target})
                  </div>
                  <div class="ms-track">
                    <div class="ms-track-fill" style:width={`${(cur / ms.target) * 100}%`}></div>
                  </div>
                </div>
              {/each}
            </div>
            <div class="reset-row">
              {#if !showResetConfirm}
                <button class="reset-btn" onclick={() => (showResetConfirm = true)}>
                  🗑 Reset Factory
                </button>
              {:else}
                <span class="reset-warn">Wipe grid & progress?</span>
                <button class="reset-confirm" onclick={handleResetFactory}>Confirm Reset</button>
                <button class="reset-cancel" onclick={() => (showResetConfirm = false)}>Cancel</button>
              {/if}
            </div>
          {:else if showModal === 'recipes'}
            <div class="guide-section">
              <h4>🔥 Smelter (Auto-detects Ore)</h4>
              <div class="recipe-row"><span>Iron Ore (Fe) → Iron Plate</span><strong>${getItemSellValue(factory, 'iron_plate')}</strong></div>
              <div class="recipe-row"><span>Copper Ore (Cu) → Copper Plate</span><strong>${getItemSellValue(factory, 'copper_plate')}</strong></div>
              <div class="recipe-row"><span>Silicon (Si) → Silicon Wafer</span><strong>${getItemSellValue(factory, 'silicon_wafer')}</strong></div>
              <div class="recipe-row"><span>Coal (C) → +50% Smelter Speed (12s) or Sell</span><strong>${getItemSellValue(factory, 'coal')}</strong></div>
            </div>
            <div class="guide-section">
              <h4>⚙ Assembler (Tap placed Assembler to pick recipe)</h4>
              {#each RECIPE_ORDER as rid}
                {@const rec = RECIPES[rid]}
                <div class="recipe-row">
                  <span><strong>{rec.name}</strong>: {rec.summary}</span>
                  <strong>${getItemSellValue(factory, rec.output)}</strong>
                </div>
              {/each}
            </div>
            <div class="guide-section tips">
              <h4>💡 Pro Tips</h4>
              <p>• <strong>Drag Belts</strong> across tiles to auto-orient corners in one smooth stroke.</p>
              <p>• <strong>Splitters</strong> alternate items Left & Right — great for feeding 2 Assemblers from 1 Smelter.</p>
              <p>• <strong>Bulldoze</strong> gives a <strong>100% refund</strong> so redesigning is always free!</p>
            </div>
          {/if}
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
  .beltline-shell {
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    min-height: 0;
    background: #070b14;
    color: #e2e8f0;
    font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
    user-select: none;
    -webkit-user-select: none;
    overflow: hidden;
  }

  /* Top HUD */
  .hud-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    padding: 6px 8px;
    background: #0f172a;
    border-bottom: 1px solid #1e293b;
    flex-shrink: 0;
  }

  .hud-left,
  .hud-right {
    display: flex;
    align-items: center;
    gap: 5px;
    flex-shrink: 0;
  }

  .stat-pill {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px 8px;
    border-radius: 8px;
    background: #1e293b;
    border: 1px solid #334155;
    font-size: 0.82rem;
    font-weight: 700;
    white-space: nowrap;
  }

  .stat-pill.credits {
    color: #fde047;
    border-color: rgba(250, 204, 21, 0.35);
  }

  .stat-pill.throughput {
    color: #38bdf8;
    gap: 6px;
  }

  .pill-sub {
    color: #4ade80;
    font-size: 0.72rem;
    font-weight: 600;
  }

  .milestone-pill {
    flex: 1;
    min-width: 0;
    max-width: 240px;
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding: 4px 8px;
    background: #172554;
    border: 1px solid #1d4ed8;
    border-radius: 8px;
    color: #e0f2fe;
    cursor: pointer;
    text-align: left;
  }

  .ms-label {
    font-size: 0.72rem;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .ms-bar {
    height: 4px;
    border-radius: 99px;
    background: rgba(15, 23, 42, 0.7);
    overflow: hidden;
  }

  .ms-fill {
    display: block;
    height: 100%;
    background: linear-gradient(90deg, #38bdf8, #4ade80);
    transition: width 0.2s ease;
  }

  .ctrl-btn {
    padding: 5px 9px;
    border-radius: 8px;
    border: 1px solid #334155;
    background: #1e293b;
    color: #f8fafc;
    font-weight: 700;
    font-size: 0.8rem;
    cursor: pointer;
    line-height: 1.1;
  }

  .ctrl-btn.active {
    background: #0284c7;
    border-color: #38bdf8;
  }

  .ctrl-btn.paused {
    background: #b45309;
    border-color: #fbbf24;
  }

  .ctrl-btn.tech-btn {
    background: #4c1d95;
    border-color: #a855f7;
  }

  /* Workspace: Portrait default (column) */
  .workspace {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .canvas-stage {
    position: relative;
    flex: 1;
    min-height: 0;
    width: 100%;
    overflow: hidden;
    touch-action: none;
  }

  canvas {
    display: block;
    touch-action: none;
    cursor: crosshair;
  }

  .pause-badge {
    position: absolute;
    top: 10px;
    left: 50%;
    transform: translateX(-50%);
    background: rgba(180, 83, 9, 0.92);
    color: #fef3c7;
    padding: 4px 12px;
    border-radius: 999px;
    font-size: 0.75rem;
    font-weight: 800;
    letter-spacing: 0.08em;
    pointer-events: none;
  }

  .toast-banner {
    position: absolute;
    bottom: 10px;
    left: 50%;
    transform: translateX(-50%);
    background: rgba(15, 23, 42, 0.94);
    border: 1px solid #38bdf8;
    color: #f8fafc;
    padding: 6px 12px;
    border-radius: 10px;
    font-size: 0.78rem;
    font-weight: 600;
    max-width: 90%;
    text-align: center;
    pointer-events: none;
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45);
  }

  .offline-card,
  .launch-card {
    position: absolute;
    top: 14px;
    left: 50%;
    transform: translateX(-50%);
    width: min(320px, 90%);
    background: rgba(15, 23, 42, 0.96);
    border: 1.5px solid #38bdf8;
    border-radius: 12px;
    padding: 12px;
    text-align: center;
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.65);
    z-index: 5;
  }

  .launch-card {
    border-color: #fde047;
    background: rgba(30, 27, 75, 0.96);
  }

  .offline-title,
  .launch-title {
    font-weight: 800;
    font-size: 0.92rem;
    color: #fde047;
    margin-bottom: 4px;
  }

  .offline-body,
  .launch-body {
    font-size: 0.8rem;
    color: #cbd5e1;
    margin-bottom: 10px;
    line-height: 1.35;
  }

  .offline-ok {
    padding: 6px 16px;
    border-radius: 8px;
    border: none;
    background: #0284c7;
    color: #fff;
    font-weight: 700;
    font-size: 0.8rem;
    cursor: pointer;
  }

  /* Tool Dock */
  .tool-dock {
    flex-shrink: 0;
    background: #0f172a;
    border-top: 1px solid #1e293b;
    padding: 6px 8px 8px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .tool-grid {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 5px;
  }

  .tool-btn {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 1px;
    padding: 5px 2px;
    border-radius: 9px;
    border: 1.5px solid #334155;
    background: #1e293b;
    color: #e2e8f0;
    cursor: pointer;
    transition: transform 0.08s ease, border-color 0.12s ease;
  }

  .tool-btn:active {
    transform: scale(0.95);
  }

  .tool-btn.selected {
    border-color: var(--tool-color, #38bdf8);
    background: rgba(56, 189, 248, 0.16);
    box-shadow: 0 0 0 1px var(--tool-color, #38bdf8) inset;
  }

  .tool-btn.danger.selected {
    background: rgba(239, 68, 68, 0.2);
  }

  .tool-icon {
    font-size: 1rem;
    line-height: 1.1;
  }

  .tool-label {
    font-size: 0.68rem;
    font-weight: 700;
  }

  .tool-cost {
    font-size: 0.64rem;
    color: #fde047;
    font-weight: 700;
  }

  .tool-cost.refund {
    color: #4ade80;
  }

  .dock-actions {
    display: grid;
    grid-template-columns: 1.4fr 1fr 1fr;
    gap: 6px;
  }

  .action-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    padding: 7px 8px;
    border-radius: 9px;
    border: 1px solid #334155;
    background: #1e293b;
    color: #f8fafc;
    font-weight: 700;
    font-size: 0.78rem;
    cursor: pointer;
  }

  .rotate-btn {
    background: #1e3a8a;
    border-color: #3b82f6;
  }

  .rot-arrow {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    border-radius: 5px;
    background: #fde047;
    color: #0f172a;
    font-weight: 900;
    font-size: 0.85rem;
  }

  .tool-hint {
    font-size: 0.7rem;
    color: #94a3b8;
    text-align: center;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* Landscape Adaptive Layout: dock on right so 14x10 grid gets maximum height */
  @media (orientation: landscape) and (min-width: 640px) {
    .hud-bar {
      padding: 4px 8px;
    }

    .workspace {
      flex-direction: row;
    }

    .tool-dock {
      width: 188px;
      border-top: none;
      border-left: 1px solid #1e293b;
      padding: 5px 6px;
      gap: 4px;
      justify-content: space-between;
      overflow-y: auto;
    }

    .tool-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 4px;
    }

    .tool-btn {
      padding: 4px 3px;
      gap: 0;
      border-radius: 7px;
    }

    .tool-icon {
      font-size: 0.88rem;
      line-height: 1.05;
    }

    .tool-label {
      font-size: 0.64rem;
      line-height: 1.1;
    }

    .tool-cost {
      font-size: 0.58rem;
      line-height: 1.05;
    }

    .dock-actions {
      grid-template-columns: 1fr 1fr;
      gap: 4px;
    }

    .rotate-btn {
      grid-column: 1 / -1;
    }

    .action-btn {
      padding: 5px 6px;
      font-size: 0.72rem;
      border-radius: 7px;
      gap: 4px;
    }

    .rot-arrow {
      width: 17px;
      height: 17px;
      font-size: 0.76rem;
    }

    .tool-hint {
      white-space: normal;
      font-size: 0.63rem;
      line-height: 1.18;
      text-align: left;
    }
  }

  /* Modal */
  .modal-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(2, 6, 23, 0.76);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 12px;
    z-index: 50;
  }

  .modal-panel {
    width: min(460px, 100%);
    max-height: 85vh;
    background: #0f172a;
    border: 1.5px solid #334155;
    border-radius: 14px;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.7);
  }

  .modal-tabs {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 8px;
    background: #1e293b;
    border-bottom: 1px solid #334155;
  }

  .modal-tabs button {
    flex: 1;
    padding: 7px 6px;
    border-radius: 8px;
    border: 1px solid transparent;
    background: transparent;
    color: #94a3b8;
    font-weight: 700;
    font-size: 0.78rem;
    cursor: pointer;
  }

  .modal-tabs button.active {
    background: #0f172a;
    color: #f8fafc;
    border-color: #38bdf8;
  }

  .modal-tabs .modal-close {
    flex: 0 0 auto;
    width: 32px;
    color: #cbd5e1;
  }

  .modal-body {
    padding: 12px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .modal-credits {
    font-size: 0.85rem;
    color: #fde047;
    text-align: right;
  }

  .card-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .upgrade-card,
  .milestone-card {
    background: #1e293b;
    border: 1px solid #334155;
    border-radius: 10px;
    padding: 9px 10px;
  }

  .upgrade-card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  .upg-title {
    display: flex;
    align-items: center;
    gap: 6px;
    font-weight: 700;
    font-size: 0.85rem;
  }

  .upg-lvl {
    font-size: 0.72rem;
    color: #38bdf8;
    background: rgba(56, 189, 248, 0.14);
    padding: 1px 6px;
    border-radius: 99px;
  }

  .upg-desc {
    font-size: 0.74rem;
    color: #94a3b8;
    margin-top: 2px;
  }

  .buy-btn {
    padding: 7px 12px;
    border-radius: 8px;
    border: none;
    background: #0284c7;
    color: #fff;
    font-weight: 800;
    font-size: 0.8rem;
    cursor: pointer;
    flex-shrink: 0;
  }

  .buy-btn:disabled {
    background: #334155;
    color: #64748b;
    cursor: not-allowed;
  }

  .milestone-card.done {
    border-color: rgba(74, 222, 128, 0.5);
    background: rgba(20, 83, 45, 0.25);
  }

  .ms-head {
    display: flex;
    justify-content: space-between;
    font-weight: 700;
    font-size: 0.84rem;
  }

  .ms-reward {
    color: #fde047;
  }

  .ms-sub {
    font-size: 0.74rem;
    color: #94a3b8;
    margin: 3px 0 6px;
  }

  .ms-track {
    height: 6px;
    background: #0f172a;
    border-radius: 99px;
    overflow: hidden;
  }

  .ms-track-fill {
    height: 100%;
    background: linear-gradient(90deg, #38bdf8, #4ade80);
  }

  .guide-section {
    background: #1e293b;
    border: 1px solid #334155;
    border-radius: 10px;
    padding: 10px;
  }

  .guide-section h4 {
    margin: 0 0 6px;
    font-size: 0.84rem;
    color: #38bdf8;
  }

  .recipe-row {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    font-size: 0.76rem;
    padding: 4px 0;
    border-bottom: 1px solid rgba(51, 65, 85, 0.5);
  }

  .recipe-row:last-child {
    border-bottom: none;
  }

  .recipe-row strong {
    color: #fde047;
  }

  .tips p {
    margin: 4px 0;
    font-size: 0.76rem;
    color: #cbd5e1;
    line-height: 1.35;
  }

  .reset-row {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    padding-top: 4px;
  }

  .reset-btn,
  .reset-cancel {
    padding: 6px 10px;
    border-radius: 8px;
    border: 1px solid #475569;
    background: #1e293b;
    color: #cbd5e1;
    font-size: 0.76rem;
    font-weight: 600;
    cursor: pointer;
  }

  .reset-confirm {
    padding: 6px 10px;
    border-radius: 8px;
    border: none;
    background: #dc2626;
    color: #fff;
    font-size: 0.76rem;
    font-weight: 700;
    cursor: pointer;
  }

  .reset-warn {
    font-size: 0.76rem;
    color: #fca5a5;
  }

  /* Pause Modal */
  .pause-panel {
    width: min(320px, 100%);
    padding: 16px;
    gap: 12px;
  }

  .pause-header {
    text-align: center;
  }

  .pause-header h3 {
    margin: 0 0 6px;
    font-size: 1.05rem;
    color: #f8fafc;
  }

  .pause-stats {
    display: flex;
    justify-content: center;
    gap: 10px;
    font-size: 0.74rem;
    font-weight: 700;
    color: #94a3b8;
  }

  .pause-menu {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .pause-btn {
    width: 100%;
    padding: 10px 12px;
    border-radius: 10px;
    border: 1px solid #334155;
    background: #1e293b;
    color: #f8fafc;
    font-size: 0.88rem;
    font-weight: 700;
    cursor: pointer;
    transition: transform 0.08s ease, background 0.12s ease;
  }

  .pause-btn:active {
    transform: scale(0.97);
  }

  .pause-btn.primary {
    background: linear-gradient(135deg, #0284c7, #06b6d4);
    border-color: #38bdf8;
    color: #fff;
  }

  .pause-btn.danger {
    border-color: rgba(239, 68, 68, 0.45);
    color: #fca5a5;
  }

  .pause-reset-confirm {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 8px;
    border-radius: 10px;
    background: rgba(127, 29, 29, 0.25);
    border: 1px solid rgba(239, 68, 68, 0.45);
  }

  .pause-reset-btns {
    display: flex;
    gap: 8px;
  }

  /* Assembler Recipe Picker Modal */
  .picker-panel {
    width: min(400px, 100%);
  }

  .picker-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 10px 12px;
    background: #1e293b;
    border-bottom: 1px solid #334155;
  }

  .picker-title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-weight: 800;
    font-size: 0.9rem;
    color: #f8fafc;
  }

  .picker-dir {
    font-size: 0.72rem;
    padding: 2px 6px;
    border-radius: 6px;
    background: rgba(56, 189, 248, 0.16);
    color: #7dd3fc;
  }

  .picker-head-actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .picker-rot-btn,
  .picker-close {
    padding: 4px 8px;
    border-radius: 7px;
    border: 1px solid #475569;
    background: #0f172a;
    color: #e2e8f0;
    font-size: 0.74rem;
    font-weight: 700;
    cursor: pointer;
  }

  .picker-list {
    padding: 10px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    overflow-y: auto;
  }

  .picker-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 9px 10px;
    border-radius: 10px;
    border: 1.5px solid #334155;
    background: #1e293b;
    color: #e2e8f0;
    text-align: left;
    cursor: pointer;
    transition: border-color 0.12s ease, background 0.12s ease;
  }

  .picker-row.active {
    border-color: #22d3ee;
    background: rgba(6, 182, 212, 0.16);
  }

  .picker-row-main {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .picker-row-name {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 0.84rem;
  }

  .picker-dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .picker-active-tag {
    font-size: 0.62rem;
    font-weight: 800;
    padding: 1px 5px;
    border-radius: 99px;
    background: #06b6d4;
    color: #04111f;
  }

  .picker-row-io {
    font-size: 0.72rem;
    color: #94a3b8;
  }

  .picker-row-val {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    flex-shrink: 0;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }

  .picker-row-val strong {
    font-size: 0.84rem;
    color: #fde047;
  }

  .picker-row-val span {
    font-size: 0.68rem;
    color: #64748b;
  }
</style>
