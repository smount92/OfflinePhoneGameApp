<script lang="ts">
  import { onMount } from 'svelte';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    onScoreRecord?: (score: number, won: boolean) => void;
  }

  let { onScoreRecord }: Props = $props();

  let canvas: HTMLCanvasElement | undefined = $state();
  let score = $state(0);
  let bestScore = $state(0);
  let nextTier = $state(0);
  let paused = $state(false);
  let gameOver = $state(false);
  let restartTrigger = $state(0);

  const TIERS = [
    { r: 16, color: '#38bdf8', label: '2', pts: 2 },
    { r: 22, color: '#34d399', label: '4', pts: 4 },
    { r: 29, color: '#facc15', label: '8', pts: 8 },
    { r: 36, color: '#fb923c', label: '16', pts: 16 },
    { r: 44, color: '#f43f5e', label: '32', pts: 32 },
    { r: 53, color: '#a855f7', label: '64', pts: 64 },
    { r: 63, color: '#ec4899', label: '128', pts: 128 },
    { r: 74, color: '#06b6d4', label: '256', pts: 256 },
    { r: 86, color: '#84cc16', label: '512', pts: 512 },
    { r: 98, color: '#f59e0b', label: '1K', pts: 1024 }
  ];

  interface Orb {
    id: number;
    tier: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
    age: number;
  }

  interface Spark {
    x: number;
    y: number;
    vx: number;
    vy: number;
    color: string;
    life: number;
  }

  function restartGame() {
    paused = false;
    gameOver = false;
    score = 0;
    restartTrigger++;
  }

  onMount(() => {
    try {
      const saved = Number(localStorage.getItem('pocket-suika-best') || '0');
      if (Number.isFinite(saved)) bestScore = saved;
    } catch {
      // ignore
    }
    const onVis = () => {
      if (document.hidden && !gameOver) paused = true;
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  });

  $effect(() => {
    void restartTrigger;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 360;
    let height = 520;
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
    const sparks: Spark[] = [];
    let curTier = Math.floor(Math.random() * 4);
    let upcomingTier = Math.floor(Math.random() * 4);
    nextTier = upcomingTier;
    let aimX = width / 2;
    let dropCd = 0;
    let dangerTimer = 0;
    const DANGER_Y = 92;

    function dropOrb() {
      if (gameOver || paused || dropCd > 0) return;
      const r = TIERS[curTier].r;
      const x = Math.max(r + 6, Math.min(width - r - 6, aimX));
      orbs.push({ id: nextId++, tier: curTier, x, y: 46, vx: (Math.random() - 0.5) * 8, vy: 20, age: 0 });
      curTier = upcomingTier;
      upcomingTier = Math.floor(Math.random() * 4);
      nextTier = upcomingTier;
      dropCd = 0.34;
      haptics.tap();
      sound.tap();
    }

    function updateAim(clientX: number) {
      const rect = canvas!.getBoundingClientRect();
      const r = TIERS[curTier].r;
      aimX = Math.max(r + 6, Math.min(width - r - 6, clientX - rect.left));
    }

    let pointerDown = false;
    function onPointerDown(e: PointerEvent) {
      if (gameOver || paused) return;
      pointerDown = true;
      updateAim(e.clientX);
    }
    function onPointerMove(e: PointerEvent) {
      if (paused) return;
      if (pointerDown || e.pointerType === 'mouse') updateAim(e.clientX);
    }
    function onPointerUp(e: PointerEvent) {
      if (!pointerDown) return;
      pointerDown = false;
      if (paused) return;
      updateAim(e.clientX);
      dropOrb();
    }

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    let lastTime = performance.now();
    let rafId = 0;

    function tick(now: number) {
      const dt = Math.min(0.03, (now - lastTime) / 1000);
      lastTime = now;

      if (!paused) {
        if (dropCd > 0) dropCd -= dt;

        if (!gameOver) {
        const subSteps = 4;
        const sdt = dt / subSteps;
        const gravity = 980;

        for (let s = 0; s < subSteps; s++) {
          for (const o of orbs) {
            o.age += sdt;
            o.vy += gravity * sdt;
            o.x += o.vx * sdt;
            o.y += o.vy * sdt;
            o.vx *= 0.996;
            o.vy *= 0.996;

            const r = TIERS[o.tier].r;
            if (o.x < r + 4) { o.x = r + 4; o.vx = Math.abs(o.vx) * 0.35; }
            if (o.x > width - r - 4) { o.x = width - r - 4; o.vx = -Math.abs(o.vx) * 0.35; }
            if (o.y > height - r - 4) { o.y = height - r - 4; o.vy = -Math.abs(o.vy) * 0.25; o.vx *= 0.92; }
          }

          // Circle-circle collisions & merges
          const toRemove = new Set<number>();
          const toAdd: Orb[] = [];

          for (let i = 0; i < orbs.length; i++) {
            const a = orbs[i];
            if (toRemove.has(a.id)) continue;
            for (let j = i + 1; j < orbs.length; j++) {
              const b = orbs[j];
              if (toRemove.has(b.id)) continue;
              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const dist = Math.hypot(dx, dy);
              const minD = TIERS[a.tier].r + TIERS[b.tier].r;

              if (dist < minD) {
                if (a.tier === b.tier && a.tier < TIERS.length - 1) {
                  // MERGE!
                  toRemove.add(a.id);
                  toRemove.add(b.id);
                  const newTier = a.tier + 1;
                  const mx = (a.x + b.x) / 2;
                  const my = (a.y + b.y) / 2;
                  toAdd.push({ id: nextId++, tier: newTier, x: mx, y: my, vx: 0, vy: -60, age: 0.5 });
                  score += TIERS[newTier].pts;
                  if (score > bestScore) {
                    bestScore = score;
                    try { localStorage.setItem('pocket-suika-best', String(bestScore)); } catch { /* ignore */ }
                  }
                  for (let k = 0; k < 10; k++) {
                    const ang = (Math.PI * 2 * k) / 10;
                    sparks.push({
                      x: mx,
                      y: my,
                      vx: Math.cos(ang) * 140,
                      vy: Math.sin(ang) * 140,
                      color: TIERS[newTier].color,
                      life: 1
                    });
                  }
                  haptics.drop();
                  sound.chime();
                  break;
                } else if (dist > 0.001) {
                  const nx = dx / dist;
                  const ny = dy / dist;
                  const overlap = (minD - dist) * 0.5;
                  a.x -= nx * overlap;
                  a.y -= ny * overlap;
                  b.x += nx * overlap;
                  b.y += ny * overlap;

                  const rvx = b.vx - a.vx;
                  const rvy = b.vy - a.vy;
                  const vn = rvx * nx + rvy * ny;
                  if (vn < 0) {
                    const imp = -vn * 0.62;
                    a.vx -= imp * nx;
                    a.vy -= imp * ny;
                    b.vx += imp * nx;
                    b.vy += imp * ny;
                  }
                }
              }
            }
          }

          if (toRemove.size > 0) {
            for (let i = orbs.length - 1; i >= 0; i--) {
              if (toRemove.has(orbs[i].id)) orbs.splice(i, 1);
            }
            orbs.push(...toAdd);
          }
        }

        // Check overflow danger line
        const overflowing = orbs.some((o) => o.age > 1.2 && o.y - TIERS[o.tier].r < DANGER_Y);
        if (overflowing) {
          dangerTimer += dt;
          if (dangerTimer >= 2.2) {
            gameOver = true;
            haptics.illegal();
            sound.illegal();
            onScoreRecord?.(score, score >= 1500);
          }
        } else {
          dangerTimer = Math.max(0, dangerTimer - dt * 2);
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.life -= dt * 3;
        if (sp.life <= 0) sparks.splice(i, 1);
      }
      }

      // ================= RENDER =================
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx!.fillStyle = '#070a14';
      ctx!.fillRect(0, 0, width, height);

      // Danger line
      ctx!.strokeStyle = dangerTimer > 0 ? 'rgba(239,68,68,0.85)' : 'rgba(148,163,184,0.28)';
      ctx!.setLineDash([7, 6]);
      ctx!.lineWidth = 2;
      ctx!.beginPath();
      ctx!.moveTo(0, DANGER_Y);
      ctx!.lineTo(width, DANGER_Y);
      ctx!.stroke();
      ctx!.setLineDash([]);

      // Aim guide & held orb
      if (!gameOver) {
        const t = TIERS[curTier];
        ctx!.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx!.lineWidth = 1.5;
        ctx!.beginPath();
        ctx!.moveTo(aimX, 46);
        ctx!.lineTo(aimX, height);
        ctx!.stroke();

        ctx!.fillStyle = t.color;
        ctx!.beginPath();
        ctx!.arc(aimX, 46, t.r, 0, Math.PI * 2);
        ctx!.fill();
        ctx!.fillStyle = '#0f172a';
        ctx!.font = '800 13px -apple-system, sans-serif';
        ctx!.textAlign = 'center';
        ctx!.textBaseline = 'middle';
        ctx!.fillText(t.label, aimX, 46);
      }

      // Physics orbs
      for (const o of orbs) {
        const t = TIERS[o.tier];
        ctx!.fillStyle = t.color;
        ctx!.beginPath();
        ctx!.arc(o.x, o.y, t.r, 0, Math.PI * 2);
        ctx!.fill();
        ctx!.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx!.lineWidth = 2;
        ctx!.stroke();

        ctx!.fillStyle = '#0f172a';
        ctx!.font = `900 ${Math.max(12, Math.floor(t.r * 0.55))}px -apple-system, sans-serif`;
        ctx!.textAlign = 'center';
        ctx!.textBaseline = 'middle';
        ctx!.fillText(t.label, o.x, o.y);
      }

      // Sparks
      for (const sp of sparks) {
        ctx!.globalAlpha = Math.max(0, sp.life);
        ctx!.fillStyle = sp.color;
        ctx!.beginPath();
        ctx!.arc(sp.x, sp.y, 4, 0, Math.PI * 2);
        ctx!.fill();
      }
      ctx!.globalAlpha = 1;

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
    };
  });
</script>

<div class="suika-wrap">
  <div class="suika-hud">
    <div class="s-pill">Score <strong>{score}</strong></div>
    <div class="s-pill muted">Best {bestScore}</div>
    <div class="s-pill next-pill">
      Next <span class="next-dot" style:background={TIERS[nextTier].color}></span>
    </div>
    {#if !gameOver}
      <button
        class="s-pill"
        onclick={() => { paused = !paused; haptics.tap(); }}
        aria-label={paused ? 'Resume' : 'Pause'}
      >
        {paused ? '▶' : '⏸'}
      </button>
    {/if}
    <button class="s-pill" onclick={restartGame}>↺</button>
  </div>

  <div class="tank-box">
    <canvas class="suika-canvas" bind:this={canvas}></canvas>
    {#if paused && !gameOver}
      <div class="over-mask">
        <h2>Paused</h2>
        <div class="pause-actions">
          <button class="pill-btn primary" onclick={() => { paused = false; haptics.tap(); }}>▶ Resume</button>
          <button class="pill-btn" onclick={restartGame}>↻ Restart</button>
        </div>
      </div>
    {/if}
    {#if gameOver}
      <div class="over-mask">
        <h2>Overflowed!</h2>
        <p>Score <strong>{score}</strong> · Best <strong>{bestScore}</strong></p>
        <button class="pill-btn primary" onclick={restartGame}>Play Again</button>
      </div>
    {/if}
  </div>
</div>

<style>
  .suika-wrap {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 8px 10px 12px;
    gap: 8px;
    touch-action: none;
  }

  .suika-hud {
    width: min(100%, 380px);
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 6px;
  }

  .s-pill {
    padding: 5px 11px;
    border-radius: 10px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    font-size: 12px;
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }

  .s-pill.muted { color: var(--text-muted); }

  .next-dot {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    display: inline-block;
  }

  .tank-box {
    position: relative;
    flex: 1;
    min-height: 0;
    width: min(100%, 380px);
    border-radius: 16px;
    overflow: hidden;
    border: 2px solid var(--border);
  }

  .suika-canvas {
    width: 100%;
    height: 100%;
    display: block;
  }

  .over-mask {
    position: absolute;
    inset: 0;
    background: rgba(5, 7, 14, 0.8);
    backdrop-filter: blur(5px);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
  }

  .over-mask h2 { margin: 0; font-size: 24px; }
  .over-mask p { margin: 0; color: var(--text-muted); }
  .pause-actions { display: flex; gap: 10px; }
</style>
