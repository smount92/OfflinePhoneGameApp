<script lang="ts">
  import {
    AIRSTRIKE_RADIUS,
    CITY_CAPTURE_RADIUS,
    createFrontlineScenario,
    deployAirstrike,
    DIFFICULTY_CONFIG,
    getFactionStats,
    issueMoveOrder,
    SCENARIOS,
    stepFrontline,
    stopUnits,
    toggleCityProduction,
    UNIT_STATS,
    WORLD_H,
    WORLD_W,
    type Difficulty,
    type FrontlineCity,
    type FrontlineSim,
    type FrontlineUnit,
    type GameStatus,
    type Vec2
  } from '../roguelike/frontlineDots';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  const STORAGE_KEY = 'pocket-frontline-dots-v1';

  interface SavedProgress {
    cleared: Record<string, Difficulty[]>;
  }

  interface Props {
    onScoreRecord?: (score: number, won: boolean) => void;
  }

  let { onScoreRecord }: Props = $props();

  function loadProgress(): SavedProgress {
    if (typeof localStorage === 'undefined') return { cleared: {} };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { cleared: {} };
      const parsed = JSON.parse(raw) as Partial<SavedProgress>;
      return { cleared: parsed.cleared && typeof parsed.cleared === 'object' ? parsed.cleared : {} };
    } catch {
      return { cleared: {} };
    }
  }

  function saveProgress(progress: SavedProgress): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Ignore storage quota errors
    }
  }

  let progress = $state<SavedProgress>(loadProgress());
  let scenarioIndex = $state(0);
  let difficulty = $state<Difficulty>('normal');
  let gameSpeed = $state<1 | 2>(1);
  let paused = $state(false);
  let showScenarios = $state(false);
  let showSupplyOverlay = $state(false);
  let toast = $state('');

  // Reactive HUD snapshots synced from live sim
  let gameStatus = $state<GameStatus>('playing');
  let blueCities = $state(1);
  let redCities = $state(1);
  let totalCities = $state(5);
  let blueSupplyUsed = $state(4);
  let blueSupplyCap = $state(5);
  let blueUnitsCount = $state(3);
  let blueUnsupplied = $state(0);
  let redUnitsCount = $state(3);
  let redUnsupplied = $state(0);
  let selectedCount = $state(0);
  let elapsedSec = $state(0);
  let blueLost = $state(0);
  let redLost = $state(0);
  let airstrikeCharge = $state(0.25);
  let strikeMode = $state(false);
  let blueBalancePct = $state(50);

  let canvas: HTMLCanvasElement | undefined = $state();

  // Non-reactive live simulation & rendering caches for zero-overhead 60fps loop
  let sim: FrontlineSim = createFrontlineScenario(0, 'normal');
  let selectedIds = new Set<number>();
  let terrainCache: HTMLCanvasElement | null = null;
  let terrainCacheScenario = '';

  // Map transform for pointer <-> world coordinates
  let mapTransform = { offsetX: 0, offsetY: 0, scale: 1 };

  // Pointer gesture tracking
  type GestureMode = 'none' | 'path' | 'box';
  let gestureMode: GestureMode = 'none';
  let activePointerId: number | null = null;
  let dragStartWorld: Vec2 = { x: 0, y: 0 };
  let dragCurrentWorld: Vec2 = { x: 0, y: 0 };
  let livePath: Vec2[] = [];
  let pointerMoved = false;
  let tappedUnitId: number | null = null;
  let tappedCityId: string | null = null;
  let lastTapTime = 0;
  let lastTapUnitId: number | null = null;

  let toastTimer: ReturnType<typeof setTimeout> | null = null;

  function showToast(msg: string) {
    toast = msg;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (toast === msg) toast = '';
    }, 1800);
  }

  function isScenarioCleared(id: string): boolean {
    return (progress.cleared[id]?.length ?? 0) > 0;
  }

  function markScenarioCleared(id: string, diff: Difficulty) {
    const existing = progress.cleared[id] ?? [];
    if (!existing.includes(diff)) {
      progress = {
        cleared: {
          ...progress.cleared,
          [id]: [...existing, diff]
        }
      };
      saveProgress(progress);
    }
  }

  function syncHud() {
    const bs = getFactionStats(sim, 'blue');
    const rs = getFactionStats(sim, 'red');
    blueCities = bs.cities;
    redCities = rs.cities;
    totalCities = sim.cities.length;
    blueSupplyUsed = bs.supplyUsed;
    blueSupplyCap = bs.supplyCap;
    blueUnitsCount = bs.unitCount;
    blueUnsupplied = bs.unsuppliedCount;
    redUnitsCount = rs.unitCount;
    redUnsupplied = rs.unsuppliedCount;
    elapsedSec = Math.floor(sim.elapsed);
    blueLost = sim.stats.blueLost;
    redLost = sim.stats.redLost;
    airstrikeCharge = sim.airstrikeCharge;
    const bluePower = bs.cities * 4 + bs.supplyUsed;
    const redPower = rs.cities * 4 + rs.supplyUsed;
    const totalPower = bluePower + redPower;
    blueBalancePct = totalPower > 0 ? Math.max(4, Math.min(96, Math.round((bluePower / totalPower) * 100))) : 50;

    // Prune dead units from selection
    let pruned = false;
    const aliveIds = new Set(sim.units.map((u) => u.id));
    for (const id of selectedIds) {
      if (!aliveIds.has(id)) {
        selectedIds.delete(id);
        pruned = true;
      }
    }
    if (pruned || selectedCount !== selectedIds.size) {
      selectedCount = selectedIds.size;
    }

    // Handle simulation events
    for (const ev of sim.events) {
      if (ev.type === 'capture') {
        if (ev.faction === 'blue') {
          haptics.drop();
          sound.chime();
          if (ev.label) showToast(`★ ${ev.label}`);
        } else if (ev.faction === 'red') {
          haptics.illegal();
          if (ev.label) showToast(`⚠ Lost ${ev.label.replace(' captured!', '').replace(' captured', '')}`);
        }
      } else if (ev.type === 'encircled') {
        sound.tap();
      } else if (ev.type === 'airstrike') {
        if (ev.label) showToast(`💥 ${ev.label}`);
      }
    }

    if (gameStatus !== sim.status) {
      gameStatus = sim.status;
      if (gameStatus === 'victory') {
        markScenarioCleared(sim.scenarioId, sim.difficulty);
        haptics.win();
        sound.win();
        const diffBonus = sim.difficulty === 'brutal' ? 1500 : sim.difficulty === 'hard' ? 900 : 400;
        const speedBonus = Math.max(0, 600 - Math.floor(sim.elapsed) * 3);
        const score = (sim.scenarioIndex + 1) * 500 + diffBonus + speedBonus + blueCities * 100;
        onScoreRecord?.(score, true);
      } else if (gameStatus === 'defeat') {
        haptics.illegal();
        sound.illegal();
        onScoreRecord?.(sim.stats.citiesCaptured * 120 + sim.stats.redLost * 40, false);
      }
    }
  }

  function startScenario(idx: number, diff: Difficulty = difficulty) {
    scenarioIndex = Math.max(0, Math.min(SCENARIOS.length - 1, idx));
    difficulty = diff;
    sim = createFrontlineScenario(scenarioIndex, difficulty);
    selectedIds.clear();
    selectedCount = 0;
    gestureMode = 'none';
    livePath = [];
    strikeMode = false;
    paused = false;
    showScenarios = false;
    gameStatus = 'playing';
    terrainCache = null;
    syncHud();
    haptics.drop();
    sound.chime();
    showToast(`${sim.scenarioName} — ${DIFFICULTY_CONFIG[difficulty].label}`);
  }

  function selectAllFriendly(filter?: 'light' | 'heavy') {
    selectedIds.clear();
    for (const u of sim.units) {
      if (u.faction !== 'blue') continue;
      if (filter && u.unitClass !== filter) continue;
      selectedIds.add(u.id);
    }
    selectedCount = selectedIds.size;
    haptics.tap();
    sound.tap();
    if (selectedCount === 0) {
      showToast(filter ? `No ${filter} divisions active` : 'No divisions active');
    }
  }

  function holdSelected() {
    if (selectedIds.size === 0) return;
    stopUnits(sim, Array.from(selectedIds));
    haptics.tap();
    sound.tap();
    showToast('Holding position');
  }

  function formatClock(sec: number): string {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  }

  // Coordinate conversions
  function clientToWorld(clientX: number, clientY: number): Vec2 {
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const cx = clientX - rect.left;
    const cy = clientY - rect.top;
    return {
      x: (cx - mapTransform.offsetX) / mapTransform.scale,
      y: (cy - mapTransform.offsetY) / mapTransform.scale
    };
  }

  function findFriendlyUnitAt(pt: Vec2, pad = 16): FrontlineUnit | null {
    let best: FrontlineUnit | null = null;
    let bestDist = Infinity;
    for (const u of sim.units) {
      if (u.faction !== 'blue') continue;
      const r = UNIT_STATS[u.unitClass].radius + pad;
      const d = Math.hypot(u.x - pt.x, u.y - pt.y);
      if (d <= r && d < bestDist) {
        bestDist = d;
        best = u;
      }
    }
    return best;
  }

  function findFriendlyCityAt(pt: Vec2, pad = 22): FrontlineCity | null {
    for (const c of sim.cities) {
      if (c.owner !== 'blue') continue;
      if (Math.hypot(c.x - pt.x, c.y - pt.y) <= pad) {
        return c;
      }
    }
    return null;
  }

  function onPointerDown(e: PointerEvent) {
    if (!canvas || paused || showScenarios || gameStatus !== 'playing') return;
    if (activePointerId !== null) return;

    const w = clientToWorld(e.clientX, e.clientY);

    if (strikeMode) {
      if (deployAirstrike(sim, w.x, w.y)) {
        strikeMode = false;
        haptics.win();
        sound.move();
        syncHud();
      } else {
        strikeMode = false;
        haptics.illegal();
      }
      return;
    }

    activePointerId = e.pointerId;
    canvas.setPointerCapture(e.pointerId);

    dragStartWorld = w;
    dragCurrentWorld = w;
    pointerMoved = false;
    livePath = [];

    const hitUnit = findFriendlyUnitAt(w, 16);
    const hitCity = hitUnit ? null : findFriendlyCityAt(w, 22);
    tappedUnitId = hitUnit ? hitUnit.id : null;
    tappedCityId = hitCity ? hitCity.id : null;

    if (hitUnit) {
      // If tapping an unselected unit, select it; if tapping an already-selected unit, keep multi-selection!
      if (!selectedIds.has(hitUnit.id)) {
        selectedIds.clear();
        selectedIds.add(hitUnit.id);
        selectedCount = selectedIds.size;
      }
      gestureMode = 'path';
      livePath = [{ x: hitUnit.x, y: hitUnit.y }];
      haptics.pickup();
    } else {
      gestureMode = 'box';
    }
  }

  function onPointerMove(e: PointerEvent) {
    if (activePointerId !== e.pointerId) return;
    const w = clientToWorld(e.clientX, e.clientY);
    dragCurrentWorld = w;
    const movedDist = Math.hypot(w.x - dragStartWorld.x, w.y - dragStartWorld.y);
    if (movedDist > 10) pointerMoved = true;

    if (gestureMode === 'path') {
      const last = livePath[livePath.length - 1];
      if (!last || Math.hypot(w.x - last.x, w.y - last.y) >= 16) {
        livePath.push({ x: w.x, y: w.y });
      }
    }
  }

  function onPointerUp(e: PointerEvent) {
    if (activePointerId !== e.pointerId) return;
    if (canvas) {
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    const w = clientToWorld(e.clientX, e.clientY);
    activePointerId = null;

    if (gestureMode === 'path') {
      if (pointerMoved && livePath.length >= 2) {
        // Issue drawn waypoint path!
        issueMoveOrder(sim, Array.from(selectedIds), livePath.slice(1), false);
        haptics.drop();
        sound.move();
      } else if (tappedUnitId !== null) {
        // Short tap on friendly unit -> check for double-tap (select all of same class)
        const now = performance.now();
        if (lastTapUnitId === tappedUnitId && now - lastTapTime < 340) {
          const u = sim.units.find((x) => x.id === tappedUnitId);
          if (u) {
            selectAllFriendly(u.unitClass);
            showToast(u.unitClass === 'light' ? 'Selected all ● Light' : 'Selected all ◆ Heavy');
          }
          lastTapUnitId = null;
        } else {
          selectedIds.clear();
          selectedIds.add(tappedUnitId);
          selectedCount = 1;
          lastTapTime = now;
          lastTapUnitId = tappedUnitId;
          haptics.tap();
          sound.tap();
        }
      }
    } else if (gestureMode === 'box') {
      if (pointerMoved) {
        // Marquee drag-box multi-select!
        const minX = Math.min(dragStartWorld.x, w.x);
        const maxX = Math.max(dragStartWorld.x, w.x);
        const minY = Math.min(dragStartWorld.y, w.y);
        const maxY = Math.max(dragStartWorld.y, w.y);
        selectedIds.clear();
        for (const u of sim.units) {
          if (u.faction !== 'blue') continue;
          if (u.x >= minX && u.x <= maxX && u.y >= minY && u.y <= maxY) {
            selectedIds.add(u.id);
          }
        }
        selectedCount = selectedIds.size;
        if (selectedCount > 0) {
          haptics.pickup();
          sound.tap();
        }
      } else if (tappedCityId !== null) {
        // Tap on friendly city toggles Light <-> Heavy production!
        const nextClass = toggleCityProduction(sim, tappedCityId, 'blue');
        if (nextClass) {
          const city = sim.cities.find((c) => c.id === tappedCityId);
          haptics.tap();
          sound.flip();
          showToast(`${city?.name ?? 'City'}: producing ${nextClass === 'light' ? '● Light (1 sup)' : '◆ Heavy (2 sup)'}`);
        }
      } else if (selectedIds.size > 0) {
        // Tap on map destination while units are selected -> smart pathfinding move order!
        issueMoveOrder(sim, Array.from(selectedIds), [w], true);
        sim.ripples.push({
          x: w.x,
          y: w.y,
          color: '#38bdf8',
          ttl: 0.35,
          maxTtl: 0.35,
          maxRadius: 22
        });
        haptics.drop();
        sound.move();
      }
    }

    gestureMode = 'none';
    livePath = [];
    tappedUnitId = null;
    tappedCityId = null;
  }

  function onPointerCancel() {
    activePointerId = null;
    gestureMode = 'none';
    livePath = [];
  }

  // Pre-render static terrain to offscreen canvas for crisp 60fps performance
  function ensureTerrainCache(): HTMLCanvasElement {
    if (terrainCache && terrainCacheScenario === sim.scenarioId) {
      return terrainCache;
    }
    const off = document.createElement('canvas');
    off.width = WORLD_W;
    off.height = WORLD_H;
    const ctx = off.getContext('2d')!;

    const cs = sim.cellSize;

    // Base plains
    ctx.fillStyle = '#1b2824';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Subtle terrain cell fills
    for (let r = 0; r < sim.rows; r++) {
      for (let c = 0; c < sim.cols; c++) {
        const t = sim.terrain[r * sim.cols + c];
        const x = c * cs;
        const y = r * cs;

        if (t === 'plains') {
          ctx.fillStyle = (c + r) % 2 === 0 ? '#1d2b26' : '#1b2823';
          ctx.fillRect(x, y, cs, cs);
        } else if (t === 'water') {
          ctx.fillStyle = (c + r) % 2 === 0 ? '#0c243b' : '#0a2035';
          ctx.fillRect(x, y, cs, cs);
          // Subtle wave highlight
          if ((c * 7 + r * 13) % 5 === 0) {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x + 3, y + cs * 0.5);
            ctx.quadraticCurveTo(x + cs * 0.5, y + cs * 0.32, x + cs - 3, y + cs * 0.5);
            ctx.stroke();
          }
        } else if (t === 'forest') {
          ctx.fillStyle = '#143326';
          ctx.fillRect(x, y, cs, cs);
          // Stylized tree canopy circles
          const seed = (c * 31 + r * 17) % 10;
          ctx.fillStyle = '#1c4d36';
          ctx.beginPath();
          ctx.arc(x + 6 + (seed % 3), y + 7, 5.2, 0, Math.PI * 2);
          ctx.arc(x + 14 - (seed % 2), y + 13, 5.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#256647';
          ctx.beginPath();
          ctx.arc(x + 11, y + 6 + (seed % 3), 4.0, 0, Math.PI * 2);
          ctx.fill();
        } else if (t === 'mountain') {
          ctx.fillStyle = '#22272f';
          ctx.fillRect(x, y, cs, cs);
          // Jagged ridge triangle
          ctx.fillStyle = '#333b48';
          ctx.beginPath();
          ctx.moveTo(x + 2, y + cs - 2);
          ctx.lineTo(x + cs * 0.5, y + 3);
          ctx.lineTo(x + cs - 2, y + cs - 2);
          ctx.closePath();
          ctx.fill();
          // Snow/ridge cap
          ctx.fillStyle = '#64748b';
          ctx.beginPath();
          ctx.moveTo(x + cs * 0.5, y + 3);
          ctx.lineTo(x + cs * 0.34, y + 9);
          ctx.lineTo(x + cs * 0.66, y + 9);
          ctx.closePath();
          ctx.fill();
        } else if (t === 'bridge') {
          ctx.fillStyle = '#0c243b';
          ctx.fillRect(x, y, cs, cs);
          // Steel/timber tactical bridge deck
          ctx.fillStyle = '#52525b';
          ctx.fillRect(x + 1, y + 1, cs - 2, cs - 2);
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(x + 1.5, y + 1.5, cs - 3, cs - 3);
          // Center lane dashes
          ctx.fillStyle = 'rgba(250, 204, 21, 0.45)';
          ctx.fillRect(x + cs * 0.5 - 2, y + cs * 0.5 - 1, 4, 2);
        }
      }
    }

    // Subtle tactical grid overlay
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
    ctx.lineWidth = 1;
    for (let c = 0; c <= sim.cols; c += 2) {
      ctx.beginPath();
      ctx.moveTo(c * cs, 0);
      ctx.lineTo(c * cs, WORLD_H);
      ctx.stroke();
    }
    for (let r = 0; r <= sim.rows; r += 2) {
      ctx.beginPath();
      ctx.moveTo(0, r * cs);
      ctx.lineTo(WORLD_W, r * cs);
      ctx.stroke();
    }

    terrainCache = off;
    terrainCacheScenario = sim.scenarioId;
    return off;
  }

  function renderFrame(nowMs: number) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = canvas.clientWidth;
    const cssH = canvas.clientHeight;
    if (cssW === 0 || cssH === 0) return;

    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#07111c';
    ctx.fillRect(0, 0, cssW, cssH);

    // Fit 800x520 world cleanly inside canvas with subtle padding
    const padX = 6;
    const padY = 6;
    const scale = Math.min((cssW - padX * 2) / WORLD_W, (cssH - padY * 2) / WORLD_H);
    const offsetX = (cssW - WORLD_W * scale) / 2;
    const offsetY = (cssH - WORLD_H * scale) / 2;
    mapTransform = { offsetX, offsetY, scale };

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    // 1. Static cached terrain
    const bg = ensureTerrainCache();
    ctx.drawImage(bg, 0, 0);

    // Map border
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, WORLD_W, WORLD_H);

    // 2. Optional Supply Overlay
    if (showSupplyOverlay) {
      const cs = sim.cellSize;
      for (let r = 0; r < sim.rows; r++) {
        for (let c = 0; c < sim.cols; c++) {
          const idx = r * sim.cols + c;
          const bSup = sim.blueSupplyCells[idx] === 1;
          const rSup = sim.redSupplyCells[idx] === 1;
          if (bSup && !rSup) {
            ctx.fillStyle = 'rgba(56, 189, 248, 0.13)';
            ctx.fillRect(c * cs, r * cs, cs, cs);
          } else if (rSup && !bSup) {
            ctx.fillStyle = 'rgba(248, 113, 113, 0.12)';
            ctx.fillRect(c * cs, r * cs, cs, cs);
          } else if (bSup && rSup) {
            ctx.fillStyle = 'rgba(250, 204, 21, 0.08)';
            ctx.fillRect(c * cs, r * cs, cs, cs);
          }
        }
      }
    }

    // 3. Ripples (captures / explosions / move pings / artillery shockwaves)
    for (const rp of sim.ripples) {
      const t = 1 - rp.ttl / rp.maxTtl;
      const rad = 8 + t * rp.maxRadius;
      ctx.save();
      ctx.strokeStyle = rp.color;
      ctx.globalAlpha = Math.max(0, (1 - t) * 0.85);
      ctx.lineWidth = rp.filled ? 3.2 : 2.5;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rad, 0, Math.PI * 2);
      if (rp.filled) {
        ctx.fillStyle = rp.color;
        ctx.globalAlpha = Math.max(0, (1 - t) * 0.28);
        ctx.fill();
        ctx.globalAlpha = Math.max(0, (1 - t) * 0.9);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 4. Cities
    for (const city of sim.cities) {
      const mainColor =
        city.owner === 'blue' ? '#38bdf8' : city.owner === 'red' ? '#f87171' : '#cbd5e1';
      const fillColor =
        city.owner === 'blue' ? '#0c4a6e' : city.owner === 'red' ? '#7f1d1d' : '#334155';

      // Subtle capture zone ring
      ctx.strokeStyle =
        city.owner === 'blue'
          ? 'rgba(56, 189, 248, 0.16)'
          : city.owner === 'red'
            ? 'rgba(248, 113, 113, 0.16)'
            : 'rgba(203, 213, 225, 0.14)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(city.x, city.y, CITY_CAPTURE_RADIUS, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // City fortress octagon
      ctx.save();
      ctx.translate(city.x, city.y);
      ctx.fillStyle = fillColor;
      ctx.strokeStyle = mainColor;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      const r = 16;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + Math.PI / 8;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Production progress ring (inner)
      if (city.owner !== 'neutral' && city.prodProgress > 0) {
        ctx.strokeStyle = city.owner === 'blue' ? '#7dd3fc' : '#fca5a5';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, 20, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * city.prodProgress);
        ctx.stroke();
      }

      // Capture progress ring (bold outer)
      if (city.captureProgress > 0 && city.captureFaction) {
        const capColor = city.captureFaction === 'blue' ? '#38bdf8' : '#ef4444';
        ctx.strokeStyle = city.contested ? '#facc15' : capColor;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, 25, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, city.captureProgress));
        ctx.stroke();
      }

      // Production class icon inside city (● Light or ◆ Heavy)
      ctx.fillStyle = '#f8fafc';
      if (city.owner !== 'neutral') {
        if (city.producing === 'light') {
          ctx.beginPath();
          ctx.arc(0, 0, 4.6, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.moveTo(0, -6);
          ctx.lineTo(6, 0);
          ctx.lineTo(0, 6);
          ctx.lineTo(-6, 0);
          ctx.closePath();
          ctx.fill();
        }
      } else {
        // Neutral star dot
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // City label
      ctx.font = '700 10px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(248, 250, 252, 0.88)';
      ctx.fillText(city.name, 0, 31);
      ctx.restore();
    }

    // 5. Unit waypoint paths (for friendly units)
    for (const u of sim.units) {
      if (u.faction !== 'blue' || u.waypoints.length === 0) continue;
      const isSel = selectedIds.has(u.id);
      ctx.save();
      ctx.strokeStyle = isSel ? 'rgba(56, 189, 248, 0.85)' : 'rgba(56, 189, 248, 0.34)';
      ctx.lineWidth = isSel ? 2.4 : 1.5;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(u.x, u.y);
      for (const wp of u.waypoints) {
        ctx.lineTo(wp.x, wp.y);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Destination marker
      const last = u.waypoints[u.waypoints.length - 1];
      ctx.fillStyle = isSel ? '#38bdf8' : 'rgba(56, 189, 248, 0.45)';
      ctx.beginPath();
      ctx.arc(last.x, last.y, isSel ? 3.5 : 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 6. Live drawn waypoint path during active touch/mouse drag
    if (gestureMode === 'path' && livePath.length >= 2) {
      ctx.save();
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = '#22d3ee';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(livePath[0].x, livePath[0].y);
      for (let i = 1; i < livePath.length; i++) {
        ctx.lineTo(livePath[i].x, livePath[i].y);
      }
      ctx.stroke();
      const end = livePath[livePath.length - 1];
      ctx.fillStyle = '#cffafe';
      ctx.beginPath();
      ctx.arc(end.x, end.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 7. Combat tracers
    for (const tr of sim.tracers) {
      ctx.save();
      ctx.strokeStyle = tr.color;
      ctx.globalAlpha = Math.max(0, tr.ttl / tr.maxTtl);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(tr.x1, tr.y1);
      ctx.lineTo(tr.x2, tr.y2);
      ctx.stroke();
      ctx.restore();
    }

    // 7.5 Crisp combat clash sparks
    for (const sp of sim.sparks) {
      const alpha = Math.max(0, sp.ttl / sp.maxTtl);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.size * (0.5 + 0.5 * alpha), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = sp.color;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(sp.x, sp.y);
      ctx.lineTo(sp.x - sp.vx * 0.04, sp.y - sp.vy * 0.04);
      ctx.stroke();
      ctx.restore();
    }

    // 8. Units
    const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.011);
    for (const u of sim.units) {
      const st = UNIT_STATS[u.unitClass];
      const isBlue = u.faction === 'blue';
      const isSel = selectedIds.has(u.id);

      ctx.save();
      ctx.translate(u.x, u.y);

      // Selection halo
      if (isSel) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, st.radius + 5.5, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Flashing amber encirclement / unsupplied warning ring!
      if (!u.supplied) {
        ctx.strokeStyle = `rgba(245, 158, 11, ${0.4 + pulse * 0.6})`;
        ctx.lineWidth = 2.6;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(0, 0, st.radius + 7.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Unit body: Light = Circle (●), Heavy = Diamond (◆)
      const bodyFill = isBlue ? '#2563eb' : '#dc2626';
      const bodyStroke = isBlue ? '#93c5fd' : '#fca5a5';

      ctx.fillStyle = bodyFill;
      ctx.strokeStyle = bodyStroke;
      ctx.lineWidth = 2;

      if (u.unitClass === 'light') {
        ctx.beginPath();
        ctx.arc(0, 0, st.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Inner dot
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(Math.cos(u.angle) * 2.5, Math.sin(u.angle) * 2.5, 2.3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const r = st.radius;
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(r, 0);
        ctx.lineTo(0, r);
        ctx.lineTo(-r, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Inner armored diamond core
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.moveTo(0, -3.5);
        ctx.lineTo(3.5, 0);
        ctx.lineTo(0, 3.5);
        ctx.lineTo(-3.5, 0);
        ctx.closePath();
        ctx.fill();
      }

      // HP bar (shown when damaged or selected)
      const hpRatio = Math.max(0, Math.min(1, u.hp / u.maxHp));
      if (hpRatio < 0.99 || isSel) {
        const bw = u.unitClass === 'heavy' ? 22 : 17;
        const bx = -bw / 2;
        const by = st.radius + 4;
        ctx.fillStyle = 'rgba(2, 6, 23, 0.8)';
        ctx.fillRect(bx, by, bw, 3.2);
        ctx.fillStyle = hpRatio > 0.5 ? '#4ade80' : hpRatio > 0.25 ? '#facc15' : '#ef4444';
        ctx.fillRect(bx, by, bw * hpRatio, 3.2);
      }

      // Flashing amber ⚠ badge above unsupplied units
      if (!u.supplied) {
        ctx.font = '900 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = `rgba(251, 191, 36, ${0.55 + pulse * 0.45})`;
        ctx.fillText('⚠', 0, -st.radius - 5);
      }

      ctx.restore();
    }

    // 9. Marquee selection box
    if (gestureMode === 'box' && pointerMoved) {
      const x = Math.min(dragStartWorld.x, dragCurrentWorld.x);
      const y = Math.min(dragStartWorld.y, dragCurrentWorld.y);
      const w = Math.abs(dragCurrentWorld.x - dragStartWorld.x);
      const h = Math.abs(dragCurrentWorld.y - dragStartWorld.y);
      ctx.save();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
      ctx.restore();
    }

    // 9.5 Airstrike targeting overlay
    if (strikeMode) {
      ctx.save();
      ctx.strokeStyle = `rgba(251, 146, 60, ${0.45 + pulse * 0.45})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(3, 3, WORLD_W - 6, WORLD_H - 6);
      ctx.setLineDash([]);
      ctx.restore();
    }

    ctx.restore();
  }

  // Main 60fps simulation & render loop + visibilitychange auto-pause
  $effect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let hudAccum = 0;

    const handleVisibility = () => {
      if (document.hidden && gameStatus === 'playing') {
        paused = true;
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    const loop = (now: number) => {
      const dt = Math.min(0.06, (now - lastTime) / 1000);
      lastTime = now;

      if (!paused && !showScenarios && sim.status === 'playing') {
        const steps = gameSpeed === 2 ? 2 : 1;
        for (let s = 0; s < steps; s++) {
          stepFrontline(sim, dt);
        }
        hudAccum += dt;
        if (hudAccum >= 0.12 || sim.events.length > 0 || sim.status !== gameStatus) {
          hudAccum = 0;
          syncHud();
        }
      }

      renderFrame(now);
      rafId = requestAnimationFrame(loop);
    };

    syncHud();
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  });
</script>

<div class="fd-wrap">
  <div class="fd-map-pane">
    <canvas
      bind:this={canvas}
      class="fd-canvas"
      onpointerdown={onPointerDown}
      onpointermove={onPointerMove}
      onpointerup={onPointerUp}
      onpointercancel={onPointerCancel}
    ></canvas>

    <!-- Compact Translucent Top HUD + Live Force Balance Bar -->
    <div class="fd-top-stack">
      <div class="fd-top-hud">
        <button class="fd-pill map-btn" onclick={() => (showScenarios = true)}>
          🗺 {SCENARIOS[scenarioIndex].name}
        </button>
        <div class="fd-pill cities">
          <span class="b-txt">■ {blueCities}</span>
          <span class="sep">/</span>
          <span class="r-txt">{redCities} ■</span>
        </div>
        <div class={['fd-pill', 'supply', (blueSupplyUsed > blueSupplyCap || blueUnsupplied > 0) && 'warn']}>
          ⚡ {blueSupplyUsed}/{blueSupplyCap}
          {#if blueUnsupplied > 0}
            <span class="amber">⚠{blueUnsupplied}</span>
          {/if}
        </div>
        <div class="fd-pill units">
          ● {blueUnitsCount} <span class="sep">vs</span> <span class="r-txt">{redUnitsCount}</span>
        </div>
        <div class="fd-pill clock">{formatClock(elapsedSec)}</div>
      </div>

      <div class="fd-balance-bar" aria-label="Force balance">
        <div class="bal-blue" style:width={`${blueBalancePct}%`}></div>
        <div class="bal-red" style:width={`${100 - blueBalancePct}%`}></div>
        <div class="bal-mid"></div>
      </div>
    </div>

    {#if strikeMode}
      <div class="fd-strike-banner">🎯 Tap map to call Artillery Barrage ({AIRSTRIKE_RADIUS}px AoE)</div>
    {:else if toast}
      <div class="fd-toast">{toast}</div>
    {/if}
  </div>

  <!-- Responsive Command Dock (Bottom in Portrait, Right Sidebar in Landscape) -->
  <div class="fd-dock">
    <div class="dock-row">
      <button
        class={['cmd-btn', selectedCount > 0 && selectedCount === blueUnitsCount && 'active']}
        onclick={() => selectAllFriendly()}
      >
        <span>All</span>
        <small>{blueUnitsCount}</small>
      </button>
      <button class="cmd-btn" onclick={() => selectAllFriendly('light')}>
        <span>● Light</span>
        <small>Fast</small>
      </button>
      <button class="cmd-btn" onclick={() => selectAllFriendly('heavy')}>
        <span>◆ Heavy</span>
        <small>Armor</small>
      </button>
      <button class="cmd-btn" disabled={selectedCount === 0} onclick={holdSelected}>
        <span>⏹ Hold</span>
        <small>{selectedCount > 0 ? `${selectedCount} sel` : 'Stop'}</small>
      </button>
    </div>

    <div class="dock-row util-row">
      <button
        class={['util-btn', 'strike-btn', airstrikeCharge >= 1 && 'ready', strikeMode && 'targeting']}
        disabled={airstrikeCharge < 1}
        style:--chg={`${Math.round(airstrikeCharge * 100)}%`}
        onclick={() => {
          strikeMode = !strikeMode;
          haptics.tap();
          sound.tap();
        }}
      >
        <span class="strike-lbl">
          {#if strikeMode}
            🎯 Target
          {:else if airstrikeCharge >= 1}
            💥 Strike
          {:else}
            💥 {Math.floor(airstrikeCharge * 100)}%
          {/if}
        </span>
      </button>
      <button
        class={['util-btn', showSupplyOverlay && 'active']}
        onclick={() => {
          showSupplyOverlay = !showSupplyOverlay;
          haptics.tap();
        }}
      >
        📡 Supply
      </button>
      <button
        class={['util-btn', gameSpeed === 2 && 'active']}
        onclick={() => {
          gameSpeed = gameSpeed === 1 ? 2 : 1;
          haptics.tap();
        }}
      >
        {gameSpeed === 1 ? '1×' : '2×'}
      </button>
      <button
        class="util-btn"
        onclick={() => {
          paused = !paused;
          haptics.tap();
        }}
      >
        {paused ? '▶ Play' : '⏸ Pause'}
      </button>
    </div>

    <div class="dock-hint">
      Drag dot: path • Drag map: select • Tap city: ●/◆
    </div>
  </div>

  <!-- Pause Modal -->
  {#if paused && !showScenarios && gameStatus === 'playing'}
    <div class="over-mask">
      <div class="over-card">
        <div class="eyebrow">TACTICAL PAUSE</div>
        <h2>{SCENARIOS[scenarioIndex].name}</h2>
        <p class="sub">{SCENARIOS[scenarioIndex].briefing}</p>

        <ul class="guide-list">
          <li><strong>Drag from ● / ◆</strong> to draw custom flanking waypoints.</li>
          <li><strong>Encirclement (⚠):</strong> Cut enemy paths to their cities to inflict -45% dmg, -30% speed & attrition.</li>
          <li><strong>Cities (+5 Supply):</strong> Hold 2.2s to capture. Tap friendly cities to toggle Light ● / Heavy ◆.</li>
          <li><strong>Artillery Barrage (💥 Strike):</strong> Charges over 18s while holding cities. Tap 💥 then tap the map to blast enemy choke points!</li>
          <li><strong>Forests:</strong> +35% defense; nimble for ● Light, slows ◆ Heavy.</li>
        </ul>

        <div class="modal-actions">
          <button class="btn-primary" onclick={() => (paused = false)}>▶ Resume</button>
          <button class="btn-sec" onclick={() => startScenario(scenarioIndex, difficulty)}>↻ Restart</button>
          <button
            class="btn-sec"
            onclick={() => {
              paused = false;
              showScenarios = true;
            }}
          >
            🗺 Scenarios
          </button>
        </div>
      </div>
    </div>
  {/if}

  <!-- Scenario & Difficulty Picker Modal -->
  {#if showScenarios}
    <div class="over-mask">
      <div class="over-card scenario-card">
        <div class="eyebrow">CAMPAIGN THEATER</div>
        <h2>Frontline Dots</h2>

        <div class="diff-bar">
          {#each (['normal', 'hard', 'brutal'] as const) as d}
            <button
              class={['diff-btn', difficulty === d && 'active']}
              onclick={() => {
                difficulty = d;
                haptics.tap();
              }}
            >
              {DIFFICULTY_CONFIG[d].label}
            </button>
          {/each}
        </div>

        <div class="scenario-list">
          {#each SCENARIOS as sc}
            <button
              class={['sc-btn', sc.index === scenarioIndex && 'current']}
              onclick={() => startScenario(sc.index, difficulty)}
            >
              <div class="sc-head">
                <strong>{sc.index + 1}. {sc.name}</strong>
                {#if isScenarioCleared(sc.id)}
                  <span class="cleared-badge">✓ Cleared</span>
                {/if}
              </div>
              <span class="sc-sub">{sc.subtitle}</span>
            </button>
          {/each}
        </div>

        <button class="btn-sec" onclick={() => (showScenarios = false)}>Close</button>
      </div>
    </div>
  {/if}

  <!-- Victory / Defeat Modal -->
  {#if gameStatus !== 'playing'}
    <div class="over-mask">
      <div class="over-card">
        <div class={['eyebrow', gameStatus === 'defeat' && 'defeat-eyebrow']}>
          {gameStatus === 'victory' ? 'SECTOR LIBERATED' : 'FRONTLINE COLLAPSED'}
        </div>
        <h2>{gameStatus === 'victory' ? 'Victory!' : 'Defeat'}</h2>
        <p class="sub">
          {SCENARIOS[scenarioIndex].name} • {DIFFICULTY_CONFIG[difficulty].label}
        </p>

        <div class="stat-grid">
          <div class="stat-box">
            <span>Time</span>
            <strong>{formatClock(elapsedSec)}</strong>
          </div>
          <div class="stat-box">
            <span>Cities</span>
            <strong>{blueCities}/{totalCities}</strong>
          </div>
          <div class="stat-box">
            <span>Red Destroyed</span>
            <strong>{redLost}</strong>
          </div>
          <div class="stat-box">
            <span>Blue Lost</span>
            <strong>{blueLost}</strong>
          </div>
        </div>

        <div class="modal-actions">
          {#if gameStatus === 'victory' && scenarioIndex < SCENARIOS.length - 1}
            <button class="btn-primary" onclick={() => startScenario(scenarioIndex + 1, difficulty)}>
              Next Scenario →
            </button>
          {/if}
          <button
            class={gameStatus === 'victory' && scenarioIndex < SCENARIOS.length - 1 ? 'btn-sec' : 'btn-primary'}
            onclick={() => startScenario(scenarioIndex, difficulty)}
          >
            ↻ Play Again
          </button>
          <button class="btn-sec" onclick={() => (showScenarios = true)}>🗺 Scenarios</button>
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
  .fd-wrap {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    background: #07111c;
    position: relative;
    overflow: hidden;
    user-select: none;
    -webkit-user-select: none;
  }

  .fd-map-pane {
    flex: 1;
    min-height: 0;
    position: relative;
  }

  .fd-canvas {
    width: 100%;
    height: 100%;
    display: block;
    touch-action: none;
    cursor: crosshair;
  }

  .fd-top-stack {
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

  .fd-top-hud {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 4px;
    flex-wrap: wrap;
    pointer-events: none;
  }

  .fd-balance-bar {
    position: relative;
    width: min(260px, 72%);
    height: 5px;
    border-radius: 999px;
    overflow: hidden;
    display: flex;
    background: rgba(15, 23, 42, 0.85);
    border: 1px solid rgba(148, 163, 184, 0.28);
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.45);
  }
  .bal-blue {
    background: linear-gradient(90deg, #2563eb, #38bdf8);
    transition: width 0.25s ease;
  }
  .bal-red {
    background: linear-gradient(90deg, #f87171, #dc2626);
    transition: width 0.25s ease;
  }
  .bal-mid {
    position: absolute;
    left: 50%;
    top: 0;
    bottom: 0;
    width: 1.5px;
    transform: translateX(-50%);
    background: rgba(248, 250, 252, 0.65);
  }

  .fd-pill {
    padding: 3px 8px;
    border-radius: 999px;
    background: rgba(7, 15, 28, 0.86);
    border: 1px solid rgba(148, 163, 184, 0.28);
    color: #e2e8f0;
    font-size: 11px;
    font-weight: 800;
    backdrop-filter: blur(5px);
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  .fd-pill.map-btn {
    pointer-events: auto;
    border-color: rgba(56, 189, 248, 0.55);
    color: #bae6fd;
    cursor: pointer;
  }

  .fd-pill.supply {
    color: #7dd3fc;
    border-color: rgba(56, 189, 248, 0.4);
  }
  .fd-pill.supply.warn {
    border-color: #f59e0b;
    color: #fde68a;
  }

  .b-txt { color: #60a5fa; }
  .r-txt { color: #f87171; }
  .amber { color: #fbbf24; }
  .sep { opacity: 0.5; font-weight: 600; }

  .fd-toast,
  .fd-strike-banner {
    position: absolute;
    top: 52px;
    left: 50%;
    transform: translateX(-50%);
    background: rgba(15, 23, 42, 0.94);
    border: 1px solid #38bdf8;
    color: #e0f2fe;
    padding: 4px 12px;
    border-radius: 999px;
    font-size: 11.5px;
    font-weight: 800;
    white-space: nowrap;
    pointer-events: none;
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45);
  }
  .fd-strike-banner {
    border-color: #f97316;
    color: #fed7aa;
  }

  .fd-dock {
    background: rgba(8, 15, 28, 0.96);
    border-top: 1px solid var(--border, rgba(148, 163, 184, 0.2));
    padding: 7px 9px calc(8px + var(--safe-bottom, 0px));
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .dock-row {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 5px;
  }

  .util-row {
    grid-template-columns: repeat(4, 1fr);
  }

  .strike-btn {
    position: relative;
    overflow: hidden;
  }
  .strike-btn::before {
    content: '';
    position: absolute;
    inset: 0;
    width: var(--chg, 0%);
    background: rgba(249, 115, 22, 0.24);
    transition: width 0.2s linear;
    pointer-events: none;
  }
  .strike-lbl {
    position: relative;
    z-index: 1;
  }
  .strike-btn:disabled {
    opacity: 0.72;
    cursor: default;
  }
  .strike-btn.ready {
    border-color: #f97316;
    color: #ffedd5;
    box-shadow: 0 0 10px rgba(249, 115, 22, 0.35);
  }
  .strike-btn.targeting {
    border-color: #fde047;
    background: rgba(249, 115, 22, 0.35);
    color: #ffffff;
  }

  .cmd-btn,
  .util-btn {
    border-radius: 10px;
    background: var(--surface-2, #152236);
    border: 1.5px solid var(--border, rgba(148, 163, 184, 0.22));
    color: #f1f5f9;
    font-weight: 800;
    cursor: pointer;
    transition: border-color 0.14s, background 0.14s;
  }

  .cmd-btn {
    padding: 6px 4px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1px;
    font-size: 11px;
  }
  .cmd-btn small {
    font-size: 9.5px;
    color: #94a3b8;
    font-weight: 700;
  }
  .cmd-btn:disabled {
    opacity: 0.42;
    cursor: default;
  }

  .util-btn {
    padding: 7px 6px;
    font-size: 11.5px;
  }

  .cmd-btn.active,
  .util-btn.active {
    border-color: #38bdf8;
    background: rgba(56, 189, 248, 0.22);
    color: #fff;
  }

  .dock-hint {
    text-align: center;
    font-size: 10px;
    color: #94a3b8;
    line-height: 1.3;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  @media (orientation: landscape) and (min-width: 640px) {
    .fd-wrap {
      flex-direction: row;
    }
    .fd-dock {
      width: 224px;
      border-top: none;
      border-left: 1px solid var(--border, rgba(148, 163, 184, 0.2));
      justify-content: center;
      padding: 10px;
      gap: 9px;
    }
    .dock-row {
      grid-template-columns: repeat(2, 1fr);
    }
    .util-row {
      grid-template-columns: repeat(2, 1fr);
    }
    .dock-hint {
      text-align: left;
      font-size: 10.5px;
      white-space: normal;
      overflow: visible;
    }
  }

  .over-mask {
    position: absolute;
    inset: 0;
    background: rgba(4, 9, 18, 0.84);
    backdrop-filter: blur(6px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 14px;
    z-index: 30;
  }

  .over-card {
    background: var(--surface, #0f172a);
    border: 1px solid var(--border, rgba(148, 163, 184, 0.24));
    border-radius: 20px;
    padding: 18px;
    width: 100%;
    max-width: 375px;
    max-height: 92%;
    overflow-y: auto;
    text-align: center;
    display: flex;
    flex-direction: column;
    gap: 10px;
    color: #f8fafc;
  }

  .eyebrow {
    font-size: 11px;
    font-weight: 900;
    letter-spacing: 0.08em;
    color: #38bdf8;
  }
  .eyebrow.defeat-eyebrow {
    color: #f87171;
  }

  .over-card h2 {
    margin: 0;
    font-size: 21px;
  }
  .sub {
    margin: 0;
    font-size: 12px;
    color: #94a3b8;
  }

  .guide-list {
    margin: 2px 0;
    padding-left: 18px;
    text-align: left;
    font-size: 12px;
    color: #cbd5e1;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .diff-bar {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;
  }
  .diff-btn {
    padding: 6px;
    border-radius: 10px;
    background: var(--surface-2, #1e293b);
    border: 1.5px solid var(--border, rgba(148, 163, 184, 0.24));
    color: #cbd5e1;
    font-size: 12px;
    font-weight: 800;
    cursor: pointer;
  }
  .diff-btn.active {
    border-color: #38bdf8;
    background: rgba(56, 189, 248, 0.22);
    color: #fff;
  }

  .scenario-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .sc-btn {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 9px 11px;
    border-radius: 12px;
    background: var(--surface-2, #1e293b);
    border: 1.5px solid var(--border, rgba(148, 163, 184, 0.2));
    color: #f8fafc;
    text-align: left;
    cursor: pointer;
  }
  .sc-btn.current {
    border-color: #38bdf8;
    background: rgba(56, 189, 248, 0.14);
  }
  .sc-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 13px;
  }
  .sc-sub {
    font-size: 11px;
    color: #94a3b8;
  }
  .cleared-badge {
    font-size: 10px;
    font-weight: 800;
    padding: 2px 7px;
    border-radius: 999px;
    background: rgba(34, 197, 94, 0.2);
    color: #86efac;
    border: 1px solid rgba(34, 197, 94, 0.45);
  }

  .stat-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 8px;
  }
  .stat-box {
    background: var(--surface-2, #1e293b);
    border-radius: 12px;
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .stat-box span {
    font-size: 10.5px;
    color: #94a3b8;
  }
  .stat-box strong {
    font-size: 16px;
  }

  .modal-actions {
    display: flex;
    flex-direction: column;
    gap: 7px;
    margin-top: 4px;
  }
  .btn-primary,
  .btn-sec {
    padding: 10px 14px;
    border-radius: 12px;
    font-size: 13.5px;
    font-weight: 800;
    cursor: pointer;
    border: none;
  }
  .btn-primary {
    background: linear-gradient(135deg, #2563eb, #0284c7);
    color: #fff;
  }
  .btn-sec {
    background: var(--surface-2, #1e293b);
    border: 1px solid var(--border, rgba(148, 163, 184, 0.28));
    color: #e2e8f0;
  }
</style>
