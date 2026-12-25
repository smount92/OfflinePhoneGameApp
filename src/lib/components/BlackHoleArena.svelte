<script lang="ts">
  import { onMount } from 'svelte';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    onScoreRecord?: (score: number, won: boolean) => void;
  }

  let { onScoreRecord }: Props = $props();

  let canvas: HTMLCanvasElement | undefined = $state();
  let timeLeft = $state(90);
  let playerScore = $state(0);
  let bestScore = $state(0);
  let leaderboard = $state<{ name: string; score: number; isPlayer: boolean; color: string }[]>([]);
  let roundOver = $state(false);
  let paused = $state(false);
  let finalRank = $state(1);
  let restartTrigger = $state(0);

  const CITY = 2400;
  const BOT_NAMES = ['Vortex', 'Abyss', 'Gravity', 'Eclipse', 'Nova'];
  const BOT_COLORS = ['#f43f5e', '#a855f7', '#f59e0b', '#10b981', '#ec4899'];

  interface PropObj {
    x: number;
    y: number;
    r: number;
    val: number;
    color: string;
    shape: 'circle' | 'rect';
    eaten: boolean;
  }

  interface Hole {
    id: number;
    name: string;
    isPlayer: boolean;
    color: string;
    x: number;
    y: number;
    score: number;
    aiAngle: number;
    aiTimer: number;
  }

  function holeRadius(sc: number): number {
    return 24 + Math.sqrt(sc) * 2.15;
  }

  function restartGame() {
    roundOver = false;
    paused = false;
    timeLeft = 90;
    playerScore = 0;
    restartTrigger++;
  }

  onMount(() => {
    try {
      const saved = Number(localStorage.getItem('pocket-hole-best') || '0');
      if (Number.isFinite(saved)) bestScore = saved;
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

    // Populate neon city props across 6 size tiers
    const props: PropObj[] = [];
    const tiers = [
      { count: 110, r: 9, val: 2, color: '#fb923c', shape: 'circle' as const },   // cones
      { count: 80, r: 16, val: 5, color: '#22c55e', shape: 'circle' as const },   // trees
      { count: 55, r: 24, val: 12, color: '#38bdf8', shape: 'rect' as const },    // cars
      { count: 35, r: 36, val: 26, color: '#facc15', shape: 'rect' as const },    // trucks
      { count: 26, r: 54, val: 55, color: '#c084fc', shape: 'rect' as const },    // houses
      { count: 16, r: 80, val: 120, color: '#f472b6', shape: 'rect' as const }    // towers
    ];
    for (const t of tiers) {
      for (let i = 0; i < t.count; i++) {
        props.push({
          x: 90 + Math.random() * (CITY - 180),
          y: 90 + Math.random() * (CITY - 180),
          r: t.r,
          val: t.val,
          color: t.color,
          shape: t.shape,
          eaten: false
        });
      }
    }

    const holes: Hole[] = [
      { id: 0, name: 'You', isPlayer: true, color: '#38bdf8', x: CITY / 2, y: CITY / 2, score: 0, aiAngle: 0, aiTimer: 0 }
    ];
    for (let i = 0; i < 5; i++) {
      holes.push({
        id: i + 1,
        name: BOT_NAMES[i],
        isPlayer: false,
        color: BOT_COLORS[i],
        x: 200 + Math.random() * (CITY - 400),
        y: 200 + Math.random() * (CITY - 400),
        score: Math.floor(Math.random() * 12),
        aiAngle: Math.random() * Math.PI * 2,
        aiTimer: 0
      });
    }

    let joyId: number | null = null;
    let joyOrigin: { x: number; y: number } | null = null;
    let joyCurrent: { x: number; y: number } | null = null;
    let moveX = 0;
    let moveY = 0;

    function onPointerDown(e: PointerEvent) {
      if (paused || roundOver) return;
      if (joyId === null) {
        joyId = e.pointerId;
        const rect = canvas!.getBoundingClientRect();
        joyOrigin = { x: e.clientX - rect.left, y: e.clientY - rect.top };
        joyCurrent = { ...joyOrigin };
      }
    }
    function onPointerMove(e: PointerEvent) {
      const rect = canvas!.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (e.pointerId === joyId && joyOrigin) {
        joyCurrent = { x, y };
        const dx = x - joyOrigin.x;
        const dy = y - joyOrigin.y;
        const d = Math.hypot(dx, dy);
        if (d > 6) {
          const mag = Math.min(1, d / 44);
          moveX = (dx / d) * mag;
          moveY = (dy / d) * mag;
        } else {
          moveX = 0;
          moveY = 0;
        }
      } else if (e.pointerType === 'mouse') {
        const dx = x - width / 2;
        const dy = y - height / 2;
        const d = Math.hypot(dx, dy);
        if (d > 10) {
          const mag = Math.min(1, d / 90);
          moveX = (dx / d) * mag;
          moveY = (dy / d) * mag;
        } else {
          moveX = 0;
          moveY = 0;
        }
      }
    }
    function onPointerUp(e: PointerEvent) {
      if (e.pointerId === joyId) {
        joyId = null;
        joyOrigin = null;
        joyCurrent = null;
        moveX = 0;
        moveY = 0;
      }
    }

    function onVisibilityChange() {
      if (document.hidden && !roundOver) paused = true;
    }

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    document.addEventListener('visibilitychange', onVisibilityChange);

    let camX = CITY / 2;
    let camY = CITY / 2;
    let camZoom = 0.9;
    let remaining = 90;
    let hudTimer = 0;
    let lastTime = performance.now();
    let rafId = 0;

    function tick(now: number) {
      const dt = Math.min(0.04, (now - lastTime) / 1000);
      lastTime = now;

      if (!roundOver && !paused) {
        remaining = Math.max(0, remaining - dt);
        timeLeft = Math.ceil(remaining);

        for (const h of holes) {
          const r = holeRadius(h.score);
          const speed = Math.max(115, 225 - r * 0.45);

          if (h.isPlayer) {
            h.x += moveX * speed * dt;
            h.y += moveY * speed * dt;
          } else {
            h.aiTimer -= dt;
            if (h.aiTimer <= 0) {
              h.aiTimer = 0.35 + Math.random() * 0.4;
              let best: PropObj | null = null;
              let bestDist = 420;
              for (let i = 0; i < props.length; i += 2) {
                const p = props[i];
                if (p.eaten || p.r >= r * 0.92) continue;
                const d = Math.hypot(p.x - h.x, p.y - h.y);
                if (d < bestDist) {
                  bestDist = d;
                  best = p;
                }
              }
              if (best) h.aiAngle = Math.atan2(best.y - h.y, best.x - h.x);
              else h.aiAngle += (Math.random() - 0.5) * 1.4;
            }
            if (h.x < 120) h.aiAngle = 0;
            if (h.x > CITY - 120) h.aiAngle = Math.PI;
            if (h.y < 120) h.aiAngle = Math.PI / 2;
            if (h.y > CITY - 120) h.aiAngle = -Math.PI / 2;
            h.x += Math.cos(h.aiAngle) * speed * 0.85 * dt;
            h.y += Math.sin(h.aiAngle) * speed * 0.85 * dt;
          }

          h.x = Math.max(r, Math.min(CITY - r, h.x));
          h.y = Math.max(r, Math.min(CITY - r, h.y));

          // Swallow smaller city props
          for (const p of props) {
            if (p.eaten || p.r >= r * 0.95) continue;
            const d = Math.hypot(p.x - h.x, p.y - h.y);
            if (d < r - p.r * 0.25) {
              p.eaten = true;
              h.score += p.val;
              if (h.isPlayer) {
                if (p.val >= 25) { haptics.drop(); sound.chime(); }
                else haptics.tap();
              }
            }
          }
        }

        // Bigger hole swallows smaller hole!
        for (let i = 0; i < holes.length; i++) {
          for (let j = i + 1; j < holes.length; j++) {
            const a = holes[i];
            const b = holes[j];
            const ra = holeRadius(a.score);
            const rb = holeRadius(b.score);
            const d = Math.hypot(a.x - b.x, a.y - b.y);
            if (ra > rb * 1.25 && d < ra - rb * 0.3) {
              a.score += Math.max(15, Math.floor(b.score * 0.35));
              b.score = Math.floor(b.score * 0.5);
              b.x = 200 + Math.random() * (CITY - 400);
              b.y = 200 + Math.random() * (CITY - 400);
              if (a.isPlayer) { haptics.win(); sound.chime(); }
            } else if (rb > ra * 1.25 && d < rb - ra * 0.3) {
              b.score += Math.max(15, Math.floor(a.score * 0.35));
              a.score = Math.floor(a.score * 0.5);
              a.x = 200 + Math.random() * (CITY - 400);
              a.y = 200 + Math.random() * (CITY - 400);
              if (b.isPlayer) { haptics.win(); sound.chime(); }
            }
          }
        }

        const me = holes[0];
        camX += (me.x - camX) * 0.14;
        camY += (me.y - camY) * 0.14;
        const targetZoom = Math.max(0.32, Math.min(1.0, 1.05 / (1 + holeRadius(me.score) * 0.011)));
        camZoom += (targetZoom - camZoom) * 0.06;

        hudTimer += dt;
        if (hudTimer >= 0.16) {
          hudTimer = 0;
          playerScore = me.score;
          if (playerScore > bestScore) {
            bestScore = playerScore;
            try { localStorage.setItem('pocket-hole-best', String(bestScore)); } catch { /* ignore */ }
          }
          leaderboard = holes
            .slice()
            .sort((a, b) => b.score - a.score)
            .map((h) => ({ name: h.name, score: h.score, isPlayer: h.isPlayer, color: h.color }));
        }

        if (remaining <= 0) {
          roundOver = true;
          const sorted = holes.slice().sort((a, b) => b.score - a.score);
          finalRank = sorted.findIndex((h) => h.isPlayer) + 1;
          haptics.win();
          sound.win();
          onScoreRecord?.(me.score, finalRank === 1);
        }
      }

      // ================= RENDER =================
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx!.fillStyle = '#090d16';
      ctx!.fillRect(0, 0, width, height);

      ctx!.save();
      ctx!.translate(width / 2, height / 2);
      ctx!.scale(camZoom, camZoom);
      ctx!.translate(-camX, -camY);

      // City road grid
      ctx!.strokeStyle = 'rgba(148, 163, 184, 0.12)';
      ctx!.lineWidth = 22;
      ctx!.beginPath();
      for (let g = 0; g <= CITY; g += 240) {
        ctx!.moveTo(g, 0); ctx!.lineTo(g, CITY);
        ctx!.moveTo(0, g); ctx!.lineTo(CITY, g);
      }
      ctx!.stroke();

      ctx!.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx!.lineWidth = 8;
      ctx!.strokeRect(0, 0, CITY, CITY);

      // Draw holes first (on the ground)
      const spin = now * 0.005;
      for (const h of holes) {
        const r = holeRadius(h.score);
        ctx!.fillStyle = '#000000';
        ctx!.beginPath();
        ctx!.arc(h.x, h.y, r, 0, Math.PI * 2);
        ctx!.fill();
        ctx!.strokeStyle = h.color;
        ctx!.lineWidth = Math.max(4, r * 0.12);
        ctx!.stroke();

        // Swirling inner vortex ring
        ctx!.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx!.lineWidth = 2;
        ctx!.beginPath();
        ctx!.arc(h.x, h.y, r * 0.65, spin, spin + Math.PI * 1.3);
        ctx!.stroke();

        ctx!.fillStyle = '#ffffff';
        ctx!.font = `800 ${Math.max(12, Math.min(24, r * 0.36))}px -apple-system, sans-serif`;
        ctx!.textAlign = 'center';
        ctx!.fillText(h.name, h.x, h.y - r - 10);
      }

      // Draw city props
      const viewW = width / camZoom;
      const viewH = height / camZoom;
      for (const p of props) {
        if (p.eaten) continue;
        if (Math.abs(p.x - camX) > viewW * 0.65 + p.r || Math.abs(p.y - camY) > viewH * 0.65 + p.r) continue;
        ctx!.fillStyle = p.color;
        if (p.shape === 'circle') {
          ctx!.beginPath();
          ctx!.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx!.fill();
        } else {
          ctx!.fillRect(p.x - p.r, p.y - p.r * 0.72, p.r * 2, p.r * 1.44);
          ctx!.strokeStyle = 'rgba(255,255,255,0.28)';
          ctx!.lineWidth = 2;
          ctx!.strokeRect(p.x - p.r, p.y - p.r * 0.72, p.r * 2, p.r * 1.44);
        }
      }

      ctx!.restore();

      // Floating joystick
      if (joyOrigin && joyCurrent && !roundOver) {
        const dx = joyCurrent.x - joyOrigin.x;
        const dy = joyCurrent.y - joyOrigin.y;
        const d = Math.min(44, Math.hypot(dx, dy));
        const a = Math.atan2(dy, dx);
        ctx!.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx!.lineWidth = 2;
        ctx!.beginPath();
        ctx!.arc(joyOrigin.x, joyOrigin.y, 44, 0, Math.PI * 2);
        ctx!.stroke();
        ctx!.fillStyle = 'rgba(56,189,248,0.6)';
        ctx!.beginPath();
        ctx!.arc(joyOrigin.x + Math.cos(a) * d, joyOrigin.y + Math.sin(a) * d, 15, 0, Math.PI * 2);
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
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  });
</script>

<div class="hole-wrap">
  <canvas class="hole-canvas" bind:this={canvas}></canvas>

  <div class="hud-top-left">
    <div class="hud-row">
      {#if !roundOver}
        <button
          class="pause-pill"
          onpointerdown={(e) => e.stopPropagation()}
          onclick={() => (paused = !paused)}
          aria-label={paused ? 'Resume game' : 'Pause game'}
        >
          ⏸
        </button>
      {/if}
      <div class="stat-pill timer">⏱ {timeLeft}s</div>
    </div>
    <div class="stat-pill">Score <strong>{playerScore}</strong></div>
    <div class="stat-pill muted">Best {bestScore}</div>
  </div>

  <div class="hud-leaderboard">
    <div class="lb-title">CITY RANK</div>
    {#each leaderboard.slice(0, 5) as row, i (i)}
      <div class={['lb-row', row.isPlayer && 'me']}>
        <span class="lb-dot" style:background={row.color}></span>
        <span class="lb-name">{row.name}</span>
        <span class="lb-len">{row.score}</span>
      </div>
    {/each}
  </div>

  {#if paused && !roundOver}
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

  {#if roundOver}
    <div class="gameover-overlay">
      <div class="gameover-card">
        <h2>{finalRank === 1 ? '🏆 #1 Winner!' : `Finished #${finalRank}`}</h2>
        <div class="go-stats">
          <div><span>Score</span><strong>{playerScore}</strong></div>
          <div><span>Best</span><strong>{bestScore}</strong></div>
        </div>
        <button class="pill-btn primary" onclick={restartGame}>Play Again</button>
      </div>
    </div>
  {/if}
</div>

<style>
  .hole-wrap {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
    touch-action: none;
    background: #090d16;
  }

  .hole-canvas {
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
    background: rgba(8, 12, 22, 0.78);
    backdrop-filter: blur(8px);
    border: 1px solid rgba(148, 163, 184, 0.24);
    border-radius: 10px;
    padding: 4px 10px;
    font-size: 12px;
  }

  .stat-pill.timer {
    color: #facc15;
    font-weight: 800;
  }

  .stat-pill.muted {
    color: #94a3b8;
  }

  .hud-leaderboard {
    position: absolute;
    top: 10px;
    right: 10px;
    width: 128px;
    background: rgba(8, 12, 22, 0.78);
    backdrop-filter: blur(8px);
    border: 1px solid rgba(148, 163, 184, 0.24);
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
    color: #fff;
    font-weight: 800;
  }

  .lb-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
  }

  .lb-name {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .gameover-overlay {
    position: absolute;
    inset: 0;
    background: rgba(3, 6, 14, 0.75);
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
    padding: 22px;
    width: 100%;
    max-width: 310px;
    text-align: center;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .gameover-card h2 {
    margin: 0;
    font-size: 24px;
  }

  .go-stats {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 8px;
    background: var(--surface-2);
    border-radius: 12px;
    padding: 10px;
  }

  .go-stats > div {
    display: flex;
    flex-direction: column;
  }

  .go-stats span {
    font-size: 11px;
    color: var(--text-muted);
  }

  .go-stats strong {
    font-size: 20px;
  }
</style>
