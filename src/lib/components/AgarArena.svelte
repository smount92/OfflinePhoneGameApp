<script lang="ts">
  import { onMount } from 'svelte';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    onScoreRecord?: (score: number, won: boolean) => void;
  }

  let { onScoreRecord }: Props = $props();

  let canvas: HTMLCanvasElement | undefined = $state();
  let totalMass = $state(35);
  let bestMass = $state(0);
  let eatenCount = $state(0);
  let leaderboard = $state<{ name: string; mass: number; isPlayer: boolean; color: string }[]>([]);
  let gameOver = $state(false);
  let paused = $state(false);
  let eatenBy = $state('');
  let restartTrigger = $state(0);

  let splitRequest = $state(0);
  let ejectRequest = $state(0);

  const WORLD = 2800;
  const BOT_COUNT = 16;
  const MAX_FOOD = 420;
  const VIRUS_COUNT = 12;

  const COLORS = [
    '#38bdf8', '#f43f5e', '#34d399', '#facc15', '#c084fc',
    '#fb923c', '#2dd4bf', '#a3e635', '#f472b6', '#818cf8'
  ];

  const BOT_NAMES = [
    'Titan', 'Blob', 'Nebula', 'Quark', 'Giga', 'Atom', 'Plasm', 'Ion',
    'Spark', 'Core', 'Orb', 'Void', 'Mote', 'CellX', 'Flux', 'Echo'
  ];

  interface Food {
    x: number;
    y: number;
    vx: number;
    vy: number;
    mass: number;
    color: string;
  }

  interface Virus {
    x: number;
    y: number;
    r: number;
  }

  interface Cell {
    id: number;
    ownerId: number;
    name: string;
    isPlayer: boolean;
    color: string;
    x: number;
    y: number;
    vx: number;
    vy: number;
    mass: number;
    mergeTimer: number;
    aiAngle: number;
    aiTimer: number;
  }

  function radiusOf(mass: number): number {
    return Math.sqrt(mass) * 4.4;
  }

  function restartGame() {
    gameOver = false;
    paused = false;
    eatenBy = '';
    eatenCount = 0;
    totalMass = 35;
    restartTrigger++;
  }

  onMount(() => {
    try {
      const saved = Number(localStorage.getItem('pocket-agar-best') || '0');
      if (Number.isFinite(saved)) bestMass = saved;
    } catch {
      // ignore
    }
  });

  $effect(() => {
    void restartTrigger;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;

    function resize() {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
    }
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let nextCellId = 1;
    const foods: Food[] = [];
    const viruses: Virus[] = [];
    let cells: Cell[] = [];

    function spawnFood(x?: number, y?: number, mass = 1.5, vx = 0, vy = 0, color?: string) {
      foods.push({
        x: x ?? Math.random() * WORLD,
        y: y ?? Math.random() * WORLD,
        vx,
        vy,
        mass,
        color: color ?? COLORS[Math.floor(Math.random() * COLORS.length)]
      });
    }

    function spawnBot(ownerId: number, idx: number) {
      cells.push({
        id: nextCellId++,
        ownerId,
        name: BOT_NAMES[idx % BOT_NAMES.length],
        isPlayer: false,
        color: COLORS[(idx + 1) % COLORS.length],
        x: 150 + Math.random() * (WORLD - 300),
        y: 150 + Math.random() * (WORLD - 300),
        vx: 0,
        vy: 0,
        mass: 24 + Math.random() * 80,
        mergeTimer: 0,
        aiAngle: Math.random() * Math.PI * 2,
        aiTimer: 0
      });
    }

    for (let i = 0; i < MAX_FOOD; i++) spawnFood();
    for (let i = 0; i < VIRUS_COUNT; i++) {
      viruses.push({
        x: 200 + Math.random() * (WORLD - 400),
        y: 200 + Math.random() * (WORLD - 400),
        r: 44
      });
    }

    // Player starts at center
    cells.push({
      id: nextCellId++,
      ownerId: 0,
      name: 'You',
      isPlayer: true,
      color: '#38bdf8',
      x: WORLD / 2,
      y: WORLD / 2,
      vx: 0,
      vy: 0,
      mass: 36,
      mergeTimer: 0,
      aiAngle: 0,
      aiTimer: 0
    });

    for (let i = 0; i < BOT_COUNT; i++) spawnBot(i + 1, i);

    let aimAngle = 0;
    let aimPower = 0;
    let steerPointerId: number | null = null;
    let joyOrigin: { x: number; y: number } | null = null;
    let joyCurrent: { x: number; y: number } | null = null;

    function doSplit() {
      const playerCells = cells.filter((c) => c.isPlayer);
      if (playerCells.length >= 8) return;
      let didSplit = false;
      const spawned: Cell[] = [];
      for (const c of playerCells) {
        if (c.mass < 40 || playerCells.length + spawned.length >= 8) continue;
        const half = c.mass / 2;
        c.mass = half;
        c.mergeTimer = 8;
        spawned.push({
          ...c,
          id: nextCellId++,
          mass: half,
          vx: Math.cos(aimAngle) * 520,
          vy: Math.sin(aimAngle) * 520,
          mergeTimer: 8
        });
        didSplit = true;
      }
      if (didSplit) {
        cells.push(...spawned);
        haptics.drop();
        sound.move();
      }
    }

    function doEject() {
      let did = false;
      for (const c of cells) {
        if (!c.isPlayer || c.mass < 32) continue;
        c.mass -= 10;
        const r = radiusOf(c.mass);
        spawnFood(
          c.x + Math.cos(aimAngle) * (r + 12),
          c.y + Math.sin(aimAngle) * (r + 12),
          9,
          Math.cos(aimAngle) * 440,
          Math.sin(aimAngle) * 440,
          c.color
        );
        did = true;
      }
      if (did) {
        haptics.tap();
        sound.tap();
      }
    }

    let lastSplitReq = splitRequest;
    let lastEjectReq = ejectRequest;

    function onPointerDown(e: PointerEvent) {
      if (paused || gameOver) return;
      if (steerPointerId === null) {
        steerPointerId = e.pointerId;
        const rect = canvas!.getBoundingClientRect();
        joyOrigin = { x: e.clientX - rect.left, y: e.clientY - rect.top };
        joyCurrent = { ...joyOrigin };
      }
    }

    function onPointerMove(e: PointerEvent) {
      const rect = canvas!.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (e.pointerId === steerPointerId && joyOrigin) {
        joyCurrent = { x, y };
        const dx = x - joyOrigin.x;
        const dy = y - joyOrigin.y;
        const d = Math.hypot(dx, dy);
        if (d > 5) {
          aimAngle = Math.atan2(dy, dx);
          aimPower = Math.min(1, d / 44);
        } else {
          aimPower = 0;
        }
      } else if (e.pointerType === 'mouse') {
        const dx = x - width / 2;
        const dy = y - height / 2;
        const d = Math.hypot(dx, dy);
        if (d > 8) {
          aimAngle = Math.atan2(dy, dx);
          aimPower = Math.min(1, d / 90);
        } else {
          aimPower = 0;
        }
      }
    }

    function onPointerUp(e: PointerEvent) {
      if (e.pointerId === steerPointerId) {
        steerPointerId = null;
        joyOrigin = null;
        joyCurrent = null;
        aimPower = 0;
      }
    }

    function onKeyDown(e: KeyboardEvent) {
      if (paused || gameOver) return;
      if (e.code === 'Space') doSplit();
      if (e.code === 'KeyW') doEject();
    }

    function onVisibilityChange() {
      if (document.hidden && !gameOver) paused = true;
    }

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('visibilitychange', onVisibilityChange);

    let camX = WORLD / 2;
    let camY = WORLD / 2;
    let camZoom = 0.9;
    let lastTime = performance.now();
    let hudTimer = 0;
    let rafId = 0;

    function tick(now: number) {
      const dt = Math.min(0.04, (now - lastTime) / 1000);
      lastTime = now;

      if (!paused) {
        if (splitRequest !== lastSplitReq) {
          lastSplitReq = splitRequest;
          doSplit();
        }
        if (ejectRequest !== lastEjectReq) {
          lastEjectReq = ejectRequest;
          doEject();
        }

        while (foods.length < MAX_FOOD) spawnFood();

      // Update food velocity (ejected pellets)
      for (const f of foods) {
        if (Math.abs(f.vx) > 1 || Math.abs(f.vy) > 1) {
          f.x = Math.max(10, Math.min(WORLD - 10, f.x + f.vx * dt));
          f.y = Math.max(10, Math.min(WORLD - 10, f.y + f.vy * dt));
          f.vx *= 0.9;
          f.vy *= 0.9;
        }
      }

      // Update cells
      for (const c of cells) {
        if (c.mergeTimer > 0) c.mergeTimer = Math.max(0, c.mergeTimer - dt);
        const speed = Math.max(72, 240 * Math.pow(c.mass, -0.18));

        if (c.isPlayer) {
          c.x += (Math.cos(aimAngle) * speed * aimPower + c.vx) * dt;
          c.y += (Math.sin(aimAngle) * speed * aimPower + c.vy) * dt;
        } else {
          // Bot AI: flee bigger threats, chase smaller prey, else eat food
          c.aiTimer -= dt;
          if (c.aiTimer <= 0) {
            c.aiTimer = 0.25 + Math.random() * 0.35;
            let threat: Cell | null = null;
            let prey: Cell | null = null;
            let bestThreatD = 320;
            let bestPreyD = 300;
            for (const o of cells) {
              if (o.ownerId === c.ownerId) continue;
              const d = Math.hypot(o.x - c.x, o.y - c.y);
              if (o.mass > c.mass * 1.18 && d < bestThreatD) {
                bestThreatD = d;
                threat = o;
              } else if (c.mass > o.mass * 1.2 && d < bestPreyD) {
                bestPreyD = d;
                prey = o;
              }
            }
            if (threat) {
              c.aiAngle = Math.atan2(c.y - threat.y, c.x - threat.x);
            } else if (prey) {
              c.aiAngle = Math.atan2(prey.y - c.y, prey.x - c.x);
            } else {
              // Find nearest food
              let nearestF: Food | null = null;
              let bestD = 380;
              for (let i = 0; i < foods.length; i += 2) {
                const f = foods[i];
                const d = Math.hypot(f.x - c.x, f.y - c.y);
                if (d < bestD) {
                  bestD = d;
                  nearestF = f;
                }
              }
              if (nearestF) {
                c.aiAngle = Math.atan2(nearestF.y - c.y, nearestF.x - c.x);
              } else {
                c.aiAngle += (Math.random() - 0.5) * 1.2;
              }
            }
          }
          // Soft wall bounce
          if (c.x < 120) c.aiAngle = 0;
          if (c.x > WORLD - 120) c.aiAngle = Math.PI;
          if (c.y < 120) c.aiAngle = Math.PI / 2;
          if (c.y > WORLD - 120) c.aiAngle = -Math.PI / 2;

          c.x += (Math.cos(c.aiAngle) * speed * 0.88 + c.vx) * dt;
          c.y += (Math.sin(c.aiAngle) * speed * 0.88 + c.vy) * dt;
        }

        c.vx *= 0.91;
        c.vy *= 0.91;
        const r = radiusOf(c.mass);
        c.x = Math.max(r, Math.min(WORLD - r, c.x));
        c.y = Math.max(r, Math.min(WORLD - r, c.y));

        // Gentle mass decay for very large cells
        if (c.mass > 180) {
          c.mass -= c.mass * 0.002 * dt;
        }

        // Eat food
        for (let i = foods.length - 1; i >= 0; i--) {
          const f = foods[i];
          const dx = c.x - f.x;
          const dy = c.y - f.y;
          if (dx * dx + dy * dy < r * r) {
            c.mass += f.mass;
            foods.splice(i, 1);
          }
        }
      }

      // Own split-cell repulsion / merging
      const removedIds = new Set<number>();
      for (let i = 0; i < cells.length; i++) {
        const a = cells[i];
        if (removedIds.has(a.id)) continue;
        for (let j = i + 1; j < cells.length; j++) {
          const b = cells[j];
          if (removedIds.has(b.id)) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          const ra = radiusOf(a.mass);
          const rb = radiusOf(b.mass);

          if (a.ownerId === b.ownerId) {
            if (a.mergeTimer <= 0 && b.mergeTimer <= 0 && dist < Math.max(ra, rb) * 0.75) {
              a.mass += b.mass;
              removedIds.add(b.id);
            } else if (dist < ra + rb && dist > 0.01) {
              const overlap = (ra + rb - dist) * 0.35;
              const nx = dx / dist;
              const ny = dy / dist;
              a.x -= nx * overlap;
              a.y -= ny * overlap;
              b.x += nx * overlap;
              b.y += ny * overlap;
            }
            continue;
          }

          // Cell eats smaller enemy cell (requires 15% larger mass)
          if (a.mass > b.mass * 1.15 && dist < ra - rb * 0.35) {
            a.mass += b.mass;
            removedIds.add(b.id);
            if (a.isPlayer) {
              eatenCount += 1;
              haptics.drop();
              sound.chime();
            }
            if (b.isPlayer) eatenBy = a.name;
          } else if (b.mass > a.mass * 1.15 && dist < rb - ra * 0.35) {
            b.mass += a.mass;
            removedIds.add(a.id);
            if (b.isPlayer) {
              eatenCount += 1;
              haptics.drop();
              sound.chime();
            }
            if (a.isPlayer) eatenBy = b.name;
          }
        }
      }

      // Virus popping for large cells (mass > 125)
      const virusSpawns: Cell[] = [];
      for (const c of cells) {
        if (removedIds.has(c.id) || c.mass < 125) continue;
        const r = radiusOf(c.mass);
        for (const v of viruses) {
          if (Math.hypot(c.x - v.x, c.y - v.y) < r - 8) {
            // Pop into 4 pieces
            const pieceMass = c.mass / 4;
            c.mass = pieceMass;
            c.mergeTimer = 10;
            for (let k = 0; k < 3; k++) {
              const ang = (Math.PI * 2 * k) / 3 + Math.random() * 0.4;
              virusSpawns.push({
                ...c,
                id: nextCellId++,
                mass: pieceMass,
                vx: Math.cos(ang) * 340,
                vy: Math.sin(ang) * 340,
                mergeTimer: 10
              });
            }
            v.x = 200 + Math.random() * (WORLD - 400);
            v.y = 200 + Math.random() * (WORLD - 400);
            if (c.isPlayer) {
              haptics.illegal();
              sound.illegal();
            }
            break;
          }
        }
      }

      if (removedIds.size > 0 || virusSpawns.length > 0) {
        cells = cells.filter((c) => !removedIds.has(c.id));
        cells.push(...virusSpawns);
      }

      // Check player alive & respawn bots
      const playerCells = cells.filter((c) => c.isPlayer);
      if (playerCells.length === 0 && !gameOver) {
        gameOver = true;
        haptics.illegal();
        sound.illegal();
        onScoreRecord?.(totalMass, totalMass >= 250);
      }

      const activeOwners = new Set(cells.map((c) => c.ownerId));
      for (let i = 1; i <= BOT_COUNT; i++) {
        if (!activeOwners.has(i)) spawnBot(i, i - 1);
      }

      // Smooth camera centering on player's cells
      if (playerCells.length > 0) {
        let sumX = 0;
        let sumY = 0;
        let sumM = 0;
        for (const pc of playerCells) {
          sumX += pc.x * pc.mass;
          sumY += pc.y * pc.mass;
          sumM += pc.mass;
        }
        camX += (sumX / sumM - camX) * 0.14;
        camY += (sumY / sumM - camY) * 0.14;
        const targetZoom = Math.max(0.36, Math.min(1.0, 1.15 / (1 + Math.pow(sumM, 0.28) * 0.18)));
        camZoom += (targetZoom - camZoom) * 0.06;
      }

      // Update HUD
      hudTimer += dt;
      if (hudTimer >= 0.16) {
        hudTimer = 0;
        const byOwner = new Map<number, { name: string; mass: number; isPlayer: boolean; color: string }>();
        for (const c of cells) {
          const prev = byOwner.get(c.ownerId);
          if (prev) prev.mass += c.mass;
          else byOwner.set(c.ownerId, { name: c.name, mass: c.mass, isPlayer: c.isPlayer, color: c.color });
        }
        const sorted = [...byOwner.values()].sort((a, b) => b.mass - a.mass);
        leaderboard = sorted.slice(0, 5).map((r) => ({ ...r, mass: Math.floor(r.mass) }));
        const me = byOwner.get(0);
        if (me) {
          totalMass = Math.floor(me.mass);
          if (totalMass > bestMass) {
            bestMass = totalMass;
            try {
              localStorage.setItem('pocket-agar-best', String(bestMass));
            } catch {
              // ignore
            }
          }
        }
      }
      }

      // ================= RENDER =================
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx!.fillStyle = '#070a14';
      ctx!.fillRect(0, 0, width, height);

      ctx!.save();
      ctx!.translate(width / 2, height / 2);
      ctx!.scale(camZoom, camZoom);
      ctx!.translate(-camX, -camY);

      // Subtle arena grid
      const gridStep = 70;
      const viewW = width / camZoom;
      const viewH = height / camZoom;
      const startX = Math.max(0, Math.floor((camX - viewW / 2) / gridStep) * gridStep);
      const endX = Math.min(WORLD, camX + viewW / 2 + gridStep);
      const startY = Math.max(0, Math.floor((camY - viewH / 2) / gridStep) * gridStep);
      const endY = Math.min(WORLD, camY + viewH / 2 + gridStep);

      ctx!.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx!.lineWidth = 1.5;
      ctx!.beginPath();
      for (let gx = startX; gx <= endX; gx += gridStep) {
        ctx!.moveTo(gx, startY);
        ctx!.lineTo(gx, endY);
      }
      for (let gy = startY; gy <= endY; gy += gridStep) {
        ctx!.moveTo(startX, gy);
        ctx!.lineTo(endX, gy);
      }
      ctx!.stroke();

      // Arena border
      ctx!.strokeStyle = 'rgba(56, 189, 248, 0.5)';
      ctx!.lineWidth = 8;
      ctx!.strokeRect(0, 0, WORLD, WORLD);

      // Food pellets
      for (const f of foods) {
        if (Math.abs(f.x - camX) > viewW * 0.6 || Math.abs(f.y - camY) > viewH * 0.6) continue;
        ctx!.fillStyle = f.color;
        ctx!.beginPath();
        ctx!.arc(f.x, f.y, f.mass > 4 ? 10 : 5.5, 0, Math.PI * 2);
        ctx!.fill();
      }

      // Draw cells sorted by mass (smaller underneath bigger!)
      const drawCells = cells.slice().sort((a, b) => a.mass - b.mass);
      const wobbleT = now * 0.004;
      for (const c of drawCells) {
        const r = radiusOf(c.mass);
        if (Math.abs(c.x - camX) > viewW * 0.65 + r || Math.abs(c.y - camY) > viewH * 0.65 + r) continue;

        ctx!.fillStyle = c.color;
        ctx!.strokeStyle = 'rgba(255, 255, 255, 0.32)';
        ctx!.lineWidth = Math.max(3, r * 0.08);
        ctx!.beginPath();
        const pts = 24;
        for (let k = 0; k <= pts; k++) {
          const a = (Math.PI * 2 * k) / pts;
          const wob = 1 + Math.sin(a * 5 + wobbleT + c.id) * 0.022;
          const px = c.x + Math.cos(a) * r * wob;
          const py = c.y + Math.sin(a) * r * wob;
          if (k === 0) ctx!.moveTo(px, py);
          else ctx!.lineTo(px, py);
        }
        ctx!.closePath();
        ctx!.fill();
        ctx!.stroke();

        // Name & mass
        ctx!.fillStyle = '#ffffff';
        ctx!.font = `800 ${Math.max(11, Math.min(26, r * 0.42))}px -apple-system, sans-serif`;
        ctx!.textAlign = 'center';
        ctx!.textBaseline = 'middle';
        ctx!.fillText(c.name, c.x, c.y - (r > 26 ? 6 : 0));
        if (r > 26) {
          ctx!.font = `600 ${Math.max(10, Math.min(18, r * 0.28))}px -apple-system, sans-serif`;
          ctx!.fillStyle = 'rgba(255,255,255,0.8)';
          ctx!.fillText(String(Math.floor(c.mass)), c.x, c.y + r * 0.34);
        }
      }

      // Spiky green viruses
      for (const v of viruses) {
        if (Math.abs(v.x - camX) > viewW * 0.65 + v.r || Math.abs(v.y - camY) > viewH * 0.65 + v.r) continue;
        ctx!.fillStyle = 'rgba(34, 197, 94, 0.35)';
        ctx!.strokeStyle = '#22c55e';
        ctx!.lineWidth = 3;
        ctx!.beginPath();
        const spikes = 22;
        for (let k = 0; k <= spikes * 2; k++) {
          const a = (Math.PI * k) / spikes;
          const rad = k % 2 === 0 ? v.r + 6 : v.r - 3;
          const vx = v.x + Math.cos(a) * rad;
          const vy = v.y + Math.sin(a) * rad;
          if (k === 0) ctx!.moveTo(vx, vy);
          else ctx!.lineTo(vx, vy);
        }
        ctx!.closePath();
        ctx!.fill();
        ctx!.stroke();
      }

      ctx!.restore();

      // Floating joystick indicator
      if (joyOrigin && joyCurrent) {
        const dx = joyCurrent.x - joyOrigin.x;
        const dy = joyCurrent.y - joyOrigin.y;
        const dist = Math.min(44, Math.hypot(dx, dy));
        const ang = Math.atan2(dy, dx);
        ctx!.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx!.lineWidth = 2;
        ctx!.beginPath();
        ctx!.arc(joyOrigin.x, joyOrigin.y, 44, 0, Math.PI * 2);
        ctx!.stroke();
        ctx!.fillStyle = 'rgba(56,189,248,0.55)';
        ctx!.beginPath();
        ctx!.arc(joyOrigin.x + Math.cos(ang) * dist, joyOrigin.y + Math.sin(ang) * dist, 16, 0, Math.PI * 2);
        ctx!.fill();
      }

      // Square minimap (bottom-left)
      const mapSize = 84;
      const mapX = 14;
      const mapY = height - 16 - mapSize;
      ctx!.fillStyle = 'rgba(8, 12, 22, 0.75)';
      ctx!.strokeStyle = 'rgba(148, 163, 184, 0.32)';
      ctx!.lineWidth = 1.5;
      ctx!.fillRect(mapX, mapY, mapSize, mapSize);
      ctx!.strokeRect(mapX, mapY, mapSize, mapSize);

      for (const c of cells) {
        const mx = mapX + (c.x / WORLD) * mapSize;
        const my = mapY + (c.y / WORLD) * mapSize;
        ctx!.fillStyle = c.isPlayer ? '#ffffff' : c.color;
        ctx!.beginPath();
        ctx!.arc(mx, my, c.isPlayer ? 3.5 : 2, 0, Math.PI * 2);
        ctx!.fill();
      }

      rafId = requestAnimationFrame(tick);
    }

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      canvas?.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  });
</script>

<div class="arena-wrap">
  <canvas class="arena-canvas" bind:this={canvas}></canvas>

  <div class="hud-top-left">
    <div class="hud-row">
      {#if !gameOver}
        <button
          class="pause-pill"
          onpointerdown={(e) => e.stopPropagation()}
          onclick={() => (paused = !paused)}
          aria-label={paused ? 'Resume game' : 'Pause game'}
        >
          ⏸
        </button>
      {/if}
      <div class="stat-pill">Mass <strong>{totalMass}</strong></div>
    </div>
    <div class="stat-pill">Eaten <strong>{eatenCount}</strong></div>
    <div class="stat-pill muted">Best {bestMass}</div>
  </div>

  <div class="hud-leaderboard">
    <div class="lb-title">TOP 5</div>
    {#each leaderboard as row, i (i)}
      <div class={['lb-row', row.isPlayer && 'me']}>
        <span class="lb-dot" style:background={row.color}></span>
        <span class="lb-name">{row.name}</span>
        <span class="lb-len">{row.mass}</span>
      </div>
    {/each}
  </div>

  {#if !gameOver}
    <div class="action-cluster">
      <button
        class="act-btn eject"
        onpointerdown={(e) => {
          e.stopPropagation();
          ejectRequest++;
        }}
        aria-label="Eject mass"
      >
        ● EJECT
      </button>
      <button
        class="act-btn split"
        onpointerdown={(e) => {
          e.stopPropagation();
          splitRequest++;
        }}
        aria-label="Split cell"
      >
        ⑂ SPLIT
      </button>
    </div>
  {/if}

  {#if paused && !gameOver}
    <div class="gameover-overlay">
      <div class="gameover-card">
        <h2>Paused</h2>
        <div class="pause-actions">
          <button class="pill-btn primary" onclick={() => (paused = false)}>▶ Resume</button>
          <button class="pill-btn" onclick={restartGame}>↻ Restart</button>
        </div>
      </div>
    </div>
  {/if}

  {#if gameOver}
    <div class="gameover-overlay">
      <div class="gameover-card">
        <h2>Absorbed!</h2>
        <p class="go-sub">Eaten by {eatenBy || 'a larger cell'}</p>
        <div class="go-stats">
          <div><span>Mass</span><strong>{totalMass}</strong></div>
          <div><span>Eaten</span><strong>{eatenCount}</strong></div>
          <div><span>Best</span><strong>{bestMass}</strong></div>
        </div>
        <button class="pill-btn primary" onclick={restartGame}>Play Again</button>
      </div>
    </div>
  {/if}
</div>

<style>
  .arena-wrap {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
    touch-action: none;
    background: #070a14;
  }

  .arena-canvas {
    width: 100%;
    height: 100%;
    display: block;
  }

  .hud-top-left {
    position: absolute;
    top: 10px;
    left: 10px;
    display: flex;
    flex-direction: column;
    gap: 5px;
    pointer-events: none;
  }

  .hud-row {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .pause-pill {
    pointer-events: auto;
    background: rgba(8, 12, 22, 0.78);
    backdrop-filter: blur(8px);
    border: 1px solid rgba(148, 163, 184, 0.28);
    border-radius: 10px;
    padding: 4px 9px;
    font-size: 12px;
    line-height: 1.2;
    color: #f8fafc;
    cursor: pointer;
  }

  .pause-actions {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .stat-pill {
    background: rgba(8, 12, 22, 0.72);
    backdrop-filter: blur(8px);
    border: 1px solid rgba(148, 163, 184, 0.22);
    border-radius: 10px;
    padding: 4px 10px;
    font-size: 12px;
    color: #e2e8f0;
  }

  .stat-pill.muted {
    color: #94a3b8;
  }

  .hud-leaderboard {
    position: absolute;
    top: 10px;
    right: 10px;
    width: 132px;
    background: rgba(8, 12, 22, 0.72);
    backdrop-filter: blur(8px);
    border: 1px solid rgba(148, 163, 184, 0.22);
    border-radius: 12px;
    padding: 7px 9px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    pointer-events: none;
  }

  .lb-title {
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.08em;
    color: #94a3b8;
  }

  .lb-row {
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: 11px;
    color: #cbd5e1;
  }

  .lb-row.me {
    color: #ffffff;
    font-weight: 800;
  }

  .lb-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .lb-name {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .lb-len {
    font-variant-numeric: tabular-nums;
  }

  .action-cluster {
    position: absolute;
    right: 14px;
    bottom: 18px;
    display: flex;
    gap: 10px;
    align-items: flex-end;
  }

  .act-btn {
    border-radius: 50%;
    color: #fff;
    font-weight: 800;
    border: 2px solid rgba(255, 255, 255, 0.32);
    transition: transform 80ms ease;
  }

  .act-btn:active {
    transform: scale(0.9);
  }

  .act-btn.eject {
    width: 62px;
    height: 62px;
    font-size: 11px;
    background: radial-gradient(circle at 30% 30%, rgba(16, 185, 129, 0.9), rgba(5, 150, 105, 0.85));
    box-shadow: 0 6px 18px rgba(16, 185, 129, 0.4);
  }

  .act-btn.split {
    width: 78px;
    height: 78px;
    font-size: 13px;
    background: radial-gradient(circle at 30% 30%, rgba(59, 130, 246, 0.95), rgba(37, 99, 235, 0.9));
    box-shadow: 0 8px 22px rgba(59, 130, 246, 0.45);
  }

  .gameover-overlay {
    position: absolute;
    inset: 0;
    background: rgba(3, 6, 14, 0.72);
    backdrop-filter: blur(6px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    z-index: 30;
  }

  .gameover-card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 20px;
    padding: 22px 20px;
    width: 100%;
    max-width: 320px;
    text-align: center;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .gameover-card h2 {
    margin: 0;
    font-size: 24px;
  }

  .go-sub {
    margin: -6px 0 0;
    font-size: 13px;
    color: var(--text-muted);
  }

  .go-stats {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
    background: var(--surface-2);
    border-radius: 12px;
    padding: 10px;
  }

  .go-stats > div {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .go-stats span {
    font-size: 11px;
    color: var(--text-muted);
  }

  .go-stats strong {
    font-size: 18px;
  }
</style>
