<script lang="ts">
  import { onMount } from 'svelte';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    onScoreRecord?: (score: number, won: boolean) => void;
  }

  let { onScoreRecord }: Props = $props();

  let canvas: HTMLCanvasElement | undefined = $state();
  let score = $state(10);
  let kills = $state(0);
  let bestScore = $state(0);
  let rank = $state(1);
  let totalSnakes = $state(15);
  let leaderboard = $state<{ name: string; len: number; isPlayer: boolean; color: string }[]>([]);
  let gameOver = $state(false);
  let paused = $state(false);
  let isBoosting = $state(false);
  let killedBy = $state('');

  const ARENA_R = 2000;
  const BOT_COUNT = 14;
  const MAX_ORBS = 460;

  const SKINS = [
    ['#38bdf8', '#2563eb', '#60a5fa'],
    ['#f43f5e', '#e11d48', '#fb7185'],
    ['#34d399', '#059669', '#6ee7b7'],
    ['#facc15', '#ea580c', '#fde047'],
    ['#c084fc', '#7c3aed', '#e879f9'],
    ['#2dd4bf', '#0d9488', '#5eead4'],
    ['#fb923c', '#dc2626', '#fdba74'],
    ['#a3e635', '#16a34a', '#bef264']
  ];

  const BOT_NAMES = [
    'Viper', 'Nova', 'Pulse', 'Apex', 'Drift', 'Kobra', 'Flux',
    'Orbit', 'Volt', 'Ember', 'Prism', 'Echo', 'Zephyr', 'Fang'
  ];

  interface Vec2 {
    x: number;
    y: number;
  }

  interface Orb {
    x: number;
    y: number;
    value: number;
    color: string;
    phase: number;
  }

  interface Snake {
    id: number;
    name: string;
    isPlayer: boolean;
    skin: string[];
    segments: Vec2[];
    angle: number;
    targetAngle: number;
    mass: number; // determines length & radius
    boosting: boolean;
    alive: boolean;
    kills: number;
    aiTimer: number;
    aiGoalAngle: number;
    dropAccum: number;
  }

  interface BurstParticle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    color: string;
    life: number;
    size: number;
  }

  let restartTrigger = $state(0);

  function restartGame() {
    gameOver = false;
    paused = false;
    killedBy = '';
    kills = 0;
    score = 10;
    restartTrigger++;
  }

  onMount(() => {
    try {
      const savedBest = Number(localStorage.getItem('pocket-slither-best') || '0');
      if (Number.isFinite(savedBest)) bestScore = savedBest;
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

    let nextId = 1;
    const orbs: Orb[] = [];
    const particles: BurstParticle[] = [];
    const snakes: Snake[] = [];

    function randPos(margin = 220): Vec2 {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * (ARENA_R - margin);
      return { x: Math.cos(a) * r, y: Math.sin(a) * r };
    }

    function spawnOrb(pos?: Vec2, value = 1, color?: string) {
      const p = pos ?? randPos(60);
      const colors = ['#38bdf8', '#f472b6', '#34d399', '#facc15', '#a78bfa', '#fb923c'];
      orbs.push({
        x: p.x,
        y: p.y,
        value,
        color: color ?? colors[Math.floor(Math.random() * colors.length)],
        phase: Math.random() * Math.PI * 2
      });
    }

    function createSnake(isPlayer: boolean, name: string, skinIdx: number, initialMass?: number): Snake {
      const p = isPlayer ? { x: 0, y: 0 } : randPos(350);
      const angle = Math.random() * Math.PI * 2;
      const mass = initialMass ?? (isPlayer ? 24 : 20 + Math.random() * 65);
      const segCount = Math.max(10, Math.floor(mass * 0.75));
      const segments: Vec2[] = [];
      for (let i = 0; i < segCount; i++) {
        segments.push({
          x: p.x - Math.cos(angle) * i * 6.5,
          y: p.y - Math.sin(angle) * i * 6.5
        });
      }
      return {
        id: nextId++,
        name,
        isPlayer,
        skin: SKINS[skinIdx % SKINS.length],
        segments,
        angle,
        targetAngle: angle,
        mass,
        boosting: false,
        alive: true,
        kills: 0,
        aiTimer: 0,
        aiGoalAngle: angle,
        dropAccum: 0
      };
    }

    for (let i = 0; i < MAX_ORBS; i++) spawnOrb();

    const player = createSnake(true, 'You', 0, 24);
    snakes.push(player);
    for (let i = 0; i < BOT_COUNT; i++) {
      snakes.push(createSnake(false, BOT_NAMES[i % BOT_NAMES.length], i + 1));
    }

    // Steering input (touch thumbstick or mouse follow)
    let steerPointerId: number | null = null;
    let joyOrigin: Vec2 | null = null;
    let joyCurrent: Vec2 | null = null;
    let pointerBoost = false;
    let keyBoost = false;

    function onPointerDown(e: PointerEvent) {
      if (paused || gameOver) return;
      if (steerPointerId === null) {
        steerPointerId = e.pointerId;
        const rect = canvas!.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        joyOrigin = { x, y };
        joyCurrent = { x, y };
        if (e.pointerType === 'mouse' && e.button === 0) {
          pointerBoost = true;
          isBoosting = true;
        }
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
        if (Math.hypot(dx, dy) > 8) {
          player.targetAngle = Math.atan2(dy, dx);
        }
      } else if (e.pointerType === 'mouse') {
        const dx = x - width / 2;
        const dy = y - height / 2;
        if (Math.hypot(dx, dy) > 10) {
          player.targetAngle = Math.atan2(dy, dx);
        }
      }
    }

    function onPointerUp(e: PointerEvent) {
      if (e.pointerId === steerPointerId) {
        steerPointerId = null;
        joyOrigin = null;
        joyCurrent = null;
        pointerBoost = false;
        isBoosting = keyBoost;
      }
    }

    function onKeyDown(e: KeyboardEvent) {
      if (paused || gameOver) return;
      if (e.code === 'Space') {
        keyBoost = true;
        isBoosting = true;
      }
    }
    function onKeyUp(e: KeyboardEvent) {
      if (e.code === 'Space') {
        keyBoost = false;
        isBoosting = pointerBoost;
      }
    }

    function onVisibilityChange() {
      if (document.hidden && !gameOver) {
        paused = true;
        isBoosting = false;
        pointerBoost = false;
        keyBoost = false;
      }
    }

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    document.addEventListener('visibilitychange', onVisibilityChange);

    function snakeRadius(s: Snake): number {
      return Math.min(24, 9.5 + Math.pow(s.mass, 0.36) * 1.15);
    }

    function angleDiff(a: number, b: number): number {
      let d = b - a;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      return d;
    }

    function killSnake(victim: Snake, killerName: string) {
      if (!victim.alive) return;
      victim.alive = false;
      // Burst into rich glowing loot orbs!
      for (let i = 0; i < victim.segments.length; i += 2) {
        const seg = victim.segments[i];
        spawnOrb(
          {
            x: seg.x + (Math.random() - 0.5) * 18,
            y: seg.y + (Math.random() - 0.5) * 18
          },
          3.2,
          victim.skin[i % victim.skin.length]
        );
      }
      for (let i = 0; i < 18; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 2 + Math.random() * 5;
        particles.push({
          x: victim.segments[0].x,
          y: victim.segments[0].y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          color: victim.skin[0],
          life: 1,
          size: 4 + Math.random() * 5
        });
      }

      if (victim.isPlayer) {
        gameOver = true;
        killedBy = killerName;
        haptics.illegal();
        sound.illegal();
        const finalLen = Math.floor(victim.mass);
        if (finalLen > bestScore) {
          bestScore = finalLen;
          try {
            localStorage.setItem('pocket-slither-best', String(bestScore));
          } catch {
            // ignore
          }
        }
        onScoreRecord?.(finalLen, finalLen >= 150);
      }
    }

    function updateBotAI(s: Snake, dt: number) {
      const head = s.segments[0];
      const distFromCenter = Math.hypot(head.x, head.y);

      // 1. Steer away from arena boundary
      if (distFromCenter > ARENA_R - 260) {
        s.targetAngle = Math.atan2(-head.y, -head.x);
        s.boosting = false;
        return;
      }

      // 2. Dodge nearby enemy bodies ahead
      let dangerX = 0;
      let dangerY = 0;
      let hasDanger = false;
      for (const other of snakes) {
        if (!other.alive || other.id === s.id) continue;
        const step = Math.max(1, Math.floor(other.segments.length / 26));
        for (let i = 0; i < other.segments.length; i += step) {
          const seg = other.segments[i];
          const dx = seg.x - head.x;
          const dy = seg.y - head.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < 145 * 145) {
            dangerX -= dx;
            dangerY -= dy;
            hasDanger = true;
          }
        }
      }
      if (hasDanger) {
        s.targetAngle = Math.atan2(dangerY, dangerX);
        s.boosting = s.mass > 40 && Math.random() < 0.15;
        return;
      }

      // 3. Seek best nearby orb
      s.aiTimer -= dt;
      if (s.aiTimer <= 0) {
        s.aiTimer = 0.25 + Math.random() * 0.45;
        let bestOrb: Orb | null = null;
        let bestScoreVal = -1;
        for (let i = 0; i < orbs.length; i += 2) {
          const o = orbs[i];
          const d = Math.hypot(o.x - head.x, o.y - head.y);
          if (d < 360) {
            const val = (o.value * 120) / (d + 25);
            if (val > bestScoreVal) {
              bestScoreVal = val;
              bestOrb = o;
            }
          }
        }
        if (bestOrb) {
          s.aiGoalAngle = Math.atan2(bestOrb.y - head.y, bestOrb.x - head.x);
          s.boosting = bestOrb.value >= 3 && s.mass > 35;
        } else {
          s.aiGoalAngle = s.angle + (Math.random() - 0.5) * 1.4;
          s.boosting = false;
        }
      }
      s.targetAngle = s.aiGoalAngle;
    }

    let camX = 0;
    let camY = 0;
    let camZoom = 0.92;
    let lastTime = performance.now();
    let hudTimer = 0;
    let rafId = 0;

    function tick(now: number) {
      const dt = Math.min(0.04, (now - lastTime) / 1000);
      lastTime = now;

      if (!paused) {
        // Replenish ambient orbs
        while (orbs.length < MAX_ORBS) spawnOrb();

      // Update snakes
      for (const s of snakes) {
        if (!s.alive) continue;
        if (s.isPlayer) {
          s.boosting = isBoosting && s.mass > 16;
        } else {
          updateBotAI(s, dt);
        }

        const turnRate = s.boosting ? 4.4 : 5.3;
        const diff = angleDiff(s.angle, s.targetAngle);
        s.angle += Math.max(-turnRate * dt, Math.min(turnRate * dt, diff));

        const speed = s.boosting ? 285 : 172;
        const head = s.segments[0];
        const nx = head.x + Math.cos(s.angle) * speed * dt;
        const ny = head.y + Math.sin(s.angle) * speed * dt;

        // Boost sheds mass into glowing orbs
        if (s.boosting) {
          const lost = 7.5 * dt;
          s.mass = Math.max(14, s.mass - lost);
          s.dropAccum += lost;
          if (s.dropAccum >= 1.5) {
            s.dropAccum = 0;
            const tail = s.segments[s.segments.length - 1];
            spawnOrb({ x: tail.x, y: tail.y }, 1.1, s.skin[0]);
          }
        }

        // Move segments smoothly (follow-the-leader spacing)
        const targetSpacing = Math.max(5.5, snakeRadius(s) * 0.52);
        s.segments[0] = { x: nx, y: ny };
        for (let i = 1; i < s.segments.length; i++) {
          const prev = s.segments[i - 1];
          const curr = s.segments[i];
          const dx = curr.x - prev.x;
          const dy = curr.y - prev.y;
          const dist = Math.hypot(dx, dy);
          if (dist > targetSpacing && dist > 0.001) {
            const ratio = targetSpacing / dist;
            curr.x = prev.x + dx * ratio;
            curr.y = prev.y + dy * ratio;
          }
        }

        const desiredSegs = Math.max(10, Math.min(260, Math.floor(s.mass * 0.72)));
        while (s.segments.length < desiredSegs) {
          const tail = s.segments[s.segments.length - 1];
          s.segments.push({ x: tail.x, y: tail.y });
        }
        while (s.segments.length > desiredSegs) {
          s.segments.pop();
        }

        // Arena wall collision
        if (Math.hypot(nx, ny) > ARENA_R - snakeRadius(s)) {
          killSnake(s, 'Arena Wall');
          continue;
        }

        // Eat nearby orbs (with gentle magnetic pull!)
        const eatR = snakeRadius(s) + 14;
        const magnetR = eatR + 26;
        for (let i = orbs.length - 1; i >= 0; i--) {
          const o = orbs[i];
          const dx = nx - o.x;
          const dy = ny - o.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < eatR * eatR) {
            s.mass += o.value;
            orbs.splice(i, 1);
            if (s.isPlayer && o.value >= 2.5) {
              haptics.tap();
              sound.tap();
            }
          } else if (d2 < magnetR * magnetR) {
            o.x += dx * 0.14;
            o.y += dy * 0.14;
          }
        }
      }

      // Snake-vs-snake head-to-body collisions
      for (const s of snakes) {
        if (!s.alive) continue;
        const head = s.segments[0];
        const rHead = snakeRadius(s) * 0.78;
        for (const other of snakes) {
          if (!other.alive || other.id === s.id) continue;
          const rBody = snakeRadius(other) * 0.85;
          const hitDist2 = (rHead + rBody) * (rHead + rBody);
          for (let i = 1; i < other.segments.length; i++) {
            const seg = other.segments[i];
            const dx = head.x - seg.x;
            const dy = head.y - seg.y;
            if (dx * dx + dy * dy < hitDist2) {
              other.kills += 1;
              if (other.isPlayer) {
                kills = other.kills;
                haptics.drop();
                sound.chime();
              }
              killSnake(s, other.name);
              break;
            }
          }
          if (!s.alive) break;
        }
      }

      // Respawn dead bots so arena stays lively
      for (let i = 0; i < snakes.length; i++) {
        if (!snakes[i].alive && !snakes[i].isPlayer) {
          snakes[i] = createSnake(false, BOT_NAMES[i % BOT_NAMES.length], i + 1, 20 + Math.random() * 45);
        }
      }

      // Update particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.life -= dt * 2.2;
        if (p.life <= 0) particles.splice(i, 1);
      }

      // Camera smooth follow + dynamic zoom
      if (player.alive) {
        const head = player.segments[0];
        camX += (head.x - camX) * 0.14;
        camY += (head.y - camY) * 0.14;
        const targetZoom = Math.max(0.52, Math.min(0.95, 0.98 - Math.pow(player.mass, 0.28) * 0.085));
        camZoom += (targetZoom - camZoom) * 0.05;
      }

      // Update HUD ~6 times/sec
      hudTimer += dt;
      if (hudTimer >= 0.16) {
        hudTimer = 0;
        const alive = snakes.filter((s) => s.alive).sort((a, b) => b.mass - a.mass);
        totalSnakes = alive.length;
        const pIdx = alive.findIndex((s) => s.isPlayer);
        if (pIdx !== -1) rank = pIdx + 1;
        score = Math.floor(player.mass);
        if (score > bestScore) bestScore = score;
        leaderboard = alive.slice(0, 5).map((s) => ({
          name: s.name,
          len: Math.floor(s.mass),
          isPlayer: s.isPlayer,
          color: s.skin[0]
        }));
      }
      }

      // ================= RENDER =================
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx!.fillStyle = '#060913';
      ctx!.fillRect(0, 0, width, height);

      ctx!.save();
      ctx!.translate(width / 2, height / 2);
      ctx!.scale(camZoom, camZoom);
      ctx!.translate(-camX, -camY);

      // Hex / grid floor
      const gridStep = 80;
      const viewW = width / camZoom;
      const viewH = height / camZoom;
      const startX = Math.floor((camX - viewW / 2) / gridStep) * gridStep;
      const endX = camX + viewW / 2 + gridStep;
      const startY = Math.floor((camY - viewH / 2) / gridStep) * gridStep;
      const endY = camY + viewH / 2 + gridStep;

      ctx!.strokeStyle = 'rgba(56, 189, 248, 0.065)';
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

      // Arena boundary ring
      ctx!.strokeStyle = 'rgba(239, 68, 68, 0.75)';
      ctx!.lineWidth = 10;
      ctx!.beginPath();
      ctx!.arc(0, 0, ARENA_R, 0, Math.PI * 2);
      ctx!.stroke();

      // Glowing orbs
      const t = now * 0.004;
      for (const o of orbs) {
        if (Math.abs(o.x - camX) > viewW * 0.6 || Math.abs(o.y - camY) > viewH * 0.6) continue;
        const r = (o.value > 2 ? 7.5 : 4.5) + Math.sin(t + o.phase) * 1.1;
        ctx!.fillStyle = o.color;
        ctx!.beginPath();
        ctx!.arc(o.x, o.y, r, 0, Math.PI * 2);
        ctx!.fill();
      }

      // Burst particles
      for (const p of particles) {
        ctx!.globalAlpha = Math.max(0, p.life);
        ctx!.fillStyle = p.color;
        ctx!.beginPath();
        ctx!.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx!.fill();
      }
      ctx!.globalAlpha = 1;

      // Snakes
      const leaderId = leaderboard[0]?.isPlayer ? player.id : -1;
      for (const s of snakes) {
        if (!s.alive) continue;
        const r = snakeRadius(s);
        // Draw tail to head
        for (let i = s.segments.length - 1; i >= 0; i--) {
          const seg = s.segments[i];
          if (Math.abs(seg.x - camX) > viewW * 0.65 || Math.abs(seg.y - camY) > viewH * 0.65) continue;
          const color = s.skin[Math.floor(i / 2) % s.skin.length];
          const segR = i === s.segments.length - 1 ? r * 0.72 : r;
          ctx!.fillStyle = color;
          ctx!.beginPath();
          ctx!.arc(seg.x, seg.y, segR, 0, Math.PI * 2);
          ctx!.fill();
          if (s.boosting && i % 3 === 0) {
            ctx!.strokeStyle = 'rgba(255,255,255,0.45)';
            ctx!.lineWidth = 2;
            ctx!.stroke();
          }
        }

        // Expressive eyes on head
        const head = s.segments[0];
        const eyeOffset = r * 0.48;
        const eyeAngle = 0.55;
        for (const side of [-1, 1]) {
          const ex = head.x + Math.cos(s.angle + side * eyeAngle) * eyeOffset;
          const ey = head.y + Math.sin(s.angle + side * eyeAngle) * eyeOffset;
          ctx!.fillStyle = '#ffffff';
          ctx!.beginPath();
          ctx!.arc(ex, ey, r * 0.3, 0, Math.PI * 2);
          ctx!.fill();
          ctx!.fillStyle = '#0f172a';
          ctx!.beginPath();
          ctx!.arc(
            ex + Math.cos(s.angle) * r * 0.12,
            ey + Math.sin(s.angle) * r * 0.12,
            r * 0.15,
            0,
            Math.PI * 2
          );
          ctx!.fill();
        }

        // Nameplate
        ctx!.fillStyle = s.isPlayer ? '#ffffff' : 'rgba(226,232,240,0.75)';
        ctx!.font = `700 ${s.isPlayer ? 14 : 12}px -apple-system, sans-serif`;
        ctx!.textAlign = 'center';
        ctx!.fillText(s.id === leaderId ? `👑 ${s.name}` : s.name, head.x, head.y - r - 8);
      }

      ctx!.restore();

      // Floating virtual thumbstick indicator
      if (joyOrigin && joyCurrent) {
        const dx = joyCurrent.x - joyOrigin.x;
        const dy = joyCurrent.y - joyOrigin.y;
        const dist = Math.min(44, Math.hypot(dx, dy));
        const ang = Math.atan2(dy, dx);
        ctx!.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx!.lineWidth = 2;
        ctx!.beginPath();
        ctx!.arc(joyOrigin.x, joyOrigin.y, 44, 0, Math.PI * 2);
        ctx!.stroke();

        ctx!.fillStyle = 'rgba(56, 189, 248, 0.55)';
        ctx!.beginPath();
        ctx!.arc(joyOrigin.x + Math.cos(ang) * dist, joyOrigin.y + Math.sin(ang) * dist, 16, 0, Math.PI * 2);
        ctx!.fill();
      }

      // Circular radar minimap (bottom-left)
      const mapR = 44;
      const mapX = 16 + mapR;
      const mapY = height - 18 - mapR;
      ctx!.fillStyle = 'rgba(8, 12, 22, 0.75)';
      ctx!.strokeStyle = 'rgba(148, 163, 184, 0.32)';
      ctx!.lineWidth = 1.5;
      ctx!.beginPath();
      ctx!.arc(mapX, mapY, mapR, 0, Math.PI * 2);
      ctx!.fill();
      ctx!.stroke();

      for (const s of snakes) {
        if (!s.alive) continue;
        const mx = mapX + (s.segments[0].x / ARENA_R) * (mapR - 4);
        const my = mapY + (s.segments[0].y / ARENA_R) * (mapR - 4);
        ctx!.fillStyle = s.isPlayer ? '#ffffff' : s.skin[0];
        ctx!.beginPath();
        ctx!.arc(mx, my, s.isPlayer ? 3.5 : 2, 0, Math.PI * 2);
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
      window.removeEventListener('keyup', onKeyUp);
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
      <div class="stat-pill">Length <strong>{score}</strong></div>
    </div>
    <div class="stat-pill">Kills <strong>{kills}</strong> · #{rank}/{totalSnakes}</div>
    <div class="stat-pill muted">Best {bestScore}</div>
  </div>

  <div class="hud-leaderboard">
    <div class="lb-title">TOP 5</div>
    {#each leaderboard as row, i (i)}
      <div class={['lb-row', row.isPlayer && 'me']}>
        <span class="lb-dot" style:background={row.color}></span>
        <span class="lb-name">{row.name}</span>
        <span class="lb-len">{row.len}</span>
      </div>
    {/each}
  </div>

  {#if !gameOver}
    <button
      class={['boost-btn', isBoosting && 'active']}
      onpointerdown={(e) => {
        e.stopPropagation();
        isBoosting = true;
        haptics.pickup();
      }}
      onpointerup={(e) => {
        e.stopPropagation();
        isBoosting = false;
      }}
      onpointerleave={() => (isBoosting = false)}
      onpointercancel={() => (isBoosting = false)}
      aria-label="Boost speed"
    >
      ⚡ BOOST
    </button>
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
        <h2>Eliminated!</h2>
        <p class="go-sub">Ran into {killedBy}</p>
        <div class="go-stats">
          <div><span>Length</span><strong>{score}</strong></div>
          <div><span>Kills</span><strong>{kills}</strong></div>
          <div><span>Best</span><strong>{bestScore}</strong></div>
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
    background: #060913;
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

  .boost-btn {
    position: absolute;
    right: 16px;
    bottom: 20px;
    width: 82px;
    height: 82px;
    border-radius: 50%;
    background: radial-gradient(circle at 30% 30%, rgba(236, 72, 153, 0.9), rgba(190, 24, 93, 0.85));
    border: 2px solid rgba(255, 255, 255, 0.35);
    color: #fff;
    font-size: 13px;
    font-weight: 800;
    box-shadow: 0 8px 24px rgba(236, 72, 153, 0.45);
    transition: transform 90ms ease, box-shadow 90ms ease;
  }

  .boost-btn.active {
    transform: scale(0.92);
    box-shadow: 0 0 28px rgba(236, 72, 153, 0.85);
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
