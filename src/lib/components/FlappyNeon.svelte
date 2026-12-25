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
  let phase = $state<'ready' | 'playing' | 'dead'>('ready');
  let paused = $state(false);
  let restartTrigger = $state(0);

  function restart() {
    score = 0;
    phase = 'ready';
    paused = false;
    restartTrigger++;
  }

  onMount(() => {
    try {
      const saved = Number(localStorage.getItem('pocket-flappy-best') || '0');
      if (Number.isFinite(saved)) bestScore = saved;
    } catch { /* ignore */ }
  });

  $effect(() => {
    void restartTrigger;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 380;
    let height = 640;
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

    let birdY = height * 0.45;
    let birdVy = 0;
    const birdX = Math.min(120, width * 0.28);
    const birdR = 14;

    interface Pipe {
      x: number;
      gapY: number;
      gapH: number;
      passed: boolean;
    }
    interface Spark {
      x: number;
      y: number;
      vx: number;
      vy: number;
      life: number;
    }

    const pipes: Pipe[] = [];
    const sparks: Spark[] = [];
    let spawnDist = 0;
    let scrollX = 0;

    function flap() {
      if (phase === 'dead' || paused) return;
      if (phase === 'ready') phase = 'playing';
      birdVy = -355;
      for (let i = 0; i < 6; i++) {
        sparks.push({
          x: birdX - 10,
          y: birdY + (Math.random() - 0.5) * 10,
          vx: -70 - Math.random() * 60,
          vy: (Math.random() - 0.5) * 90,
          life: 1
        });
      }
      haptics.tap();
      sound.tap();
    }

    function die() {
      if (phase === 'dead') return;
      phase = 'dead';
      haptics.illegal();
      sound.illegal();
      onScoreRecord?.(score, score >= 25);
    }

    function onPointerDown() { flap(); }
    function onKeyDown(e: KeyboardEvent) {
      if (paused) return;
      if (e.code === 'Space' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (phase === 'dead') restart();
        else flap();
      }
    }
    function onVisibilityChange() {
      if (document.hidden && phase !== 'dead') paused = true;
    }

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('visibilitychange', onVisibilityChange);

    let lastTime = performance.now();
    let rafId = 0;

    function tick(now: number) {
      const dt = Math.min(0.035, (now - lastTime) / 1000);
      lastTime = now;

      if (!paused) {
        if (phase === 'ready') {
        birdY = height * 0.45 + Math.sin(now * 0.005) * 12;
        scrollX += 60 * dt;
      } else if (phase === 'playing') {
        const speed = 175 + Math.min(90, score * 2.5);
        scrollX += speed * dt;
        birdVy += 980 * dt;
        birdY += birdVy * dt;

        spawnDist += speed * dt;
        if (spawnDist >= 225) {
          spawnDist = 0;
          const gapH = Math.max(124, 162 - score * 0.7);
          const margin = 80 + gapH / 2;
          const gapY = margin + Math.random() * Math.max(40, height - margin * 2 - 40);
          pipes.push({ x: width + 40, gapY, gapH, passed: false });
        }

        const pipeW = 54;
        for (let i = pipes.length - 1; i >= 0; i--) {
          const p = pipes[i];
          p.x -= speed * dt;
          if (!p.passed && p.x + pipeW / 2 < birdX) {
            p.passed = true;
            score++;
            if (score > bestScore) {
              bestScore = score;
              try { localStorage.setItem('pocket-flappy-best', String(bestScore)); } catch { /* ignore */ }
            }
            haptics.drop();
            sound.chime();
          }
          // Collision
          if (birdX + birdR > p.x && birdX - birdR < p.x + pipeW) {
            if (birdY - birdR < p.gapY - p.gapH / 2 || birdY + birdR > p.gapY + p.gapH / 2) {
              die();
            }
          }
          if (p.x + pipeW < -20) pipes.splice(i, 1);
        }

        if (birdY + birdR > height - 26 || birdY - birdR < 0) {
          die();
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        sparks[i].x += sparks[i].vx * dt;
        sparks[i].y += sparks[i].vy * dt;
        sparks[i].life -= dt * 3;
        if (sparks[i].life <= 0) sparks.splice(i, 1);
      }
      }

      // ================= RENDER =================
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      const grad = ctx!.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, '#050816');
      grad.addColorStop(1, '#111827');
      ctx!.fillStyle = grad;
      ctx!.fillRect(0, 0, width, height);

      // Parallax skyline
      ctx!.fillStyle = 'rgba(56, 189, 248, 0.08)';
      const bW = 52;
      const offset = (scrollX * 0.25) % bW;
      for (let i = -1; i < width / bW + 2; i++) {
        const idx = Math.floor(scrollX * 0.25 / bW) + i;
        const bh = 60 + ((Math.abs(idx * 37) % 5) * 28);
        ctx!.fillRect(i * bW - offset, height - 26 - bh, bW - 6, bh);
      }

      // Glowing pipes
      const pipeW = 54;
      for (const p of pipes) {
        const topH = p.gapY - p.gapH / 2;
        const botY = p.gapY + p.gapH / 2;
        ctx!.fillStyle = '#0f766e';
        ctx!.strokeStyle = '#2dd4bf';
        ctx!.lineWidth = 2.5;
        ctx!.fillRect(p.x, 0, pipeW, topH);
        ctx!.strokeRect(p.x, -2, pipeW, topH + 2);
        ctx!.fillRect(p.x, botY, pipeW, height - botY);
        ctx!.strokeRect(p.x, botY, pipeW, height - botY + 2);
      }

      // Ground
      ctx!.fillStyle = '#1e293b';
      ctx!.fillRect(0, height - 26, width, 26);
      ctx!.fillStyle = '#ec4899';
      ctx!.fillRect(0, height - 26, width, 3);

      // Thrust sparks
      for (const sp of sparks) {
        ctx!.globalAlpha = Math.max(0, sp.life);
        ctx!.fillStyle = '#facc15';
        ctx!.beginPath();
        ctx!.arc(sp.x, sp.y, 4, 0, Math.PI * 2);
        ctx!.fill();
      }
      ctx!.globalAlpha = 1;

      // Bird
      ctx!.save();
      ctx!.translate(birdX, birdY);
      ctx!.rotate(Math.max(-0.5, Math.min(1.1, birdVy / 450)));
      ctx!.fillStyle = '#38bdf8';
      ctx!.beginPath();
      ctx!.arc(0, 0, birdR, 0, Math.PI * 2);
      ctx!.fill();
      ctx!.strokeStyle = '#ffffff';
      ctx!.lineWidth = 2.5;
      ctx!.stroke();
      ctx!.fillStyle = '#ffffff';
      ctx!.beginPath();
      ctx!.arc(5, -4, 4, 0, Math.PI * 2);
      ctx!.fill();
      ctx!.fillStyle = '#0f172a';
      ctx!.beginPath();
      ctx!.arc(6.5, -4, 2, 0, Math.PI * 2);
      ctx!.fill();
      ctx!.restore();

      rafId = requestAnimationFrame(tick);
    }

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      canvas?.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  });
</script>

<div class="flappy-wrap">
  <canvas class="flappy-canvas" bind:this={canvas}></canvas>

  <div class="big-score">{score}</div>

  {#if phase !== 'dead'}
    <button
      class="pause-pill"
      onpointerdown={(e) => e.stopPropagation()}
      onclick={() => (paused = !paused)}
      aria-label={paused ? 'Resume game' : 'Pause game'}
    >
      ⏸
    </button>
  {/if}

  {#if phase === 'ready' && !paused}
    <div class="tap-prompt">TAP ANYWHERE TO FLY</div>
  {/if}

  {#if paused && phase !== 'dead'}
    <div class="over-mask">
      <div class="over-card">
        <h2>Paused</h2>
        <div class="pause-actions">
          <button class="pill-btn primary" onclick={() => (paused = false)}>▶ Resume</button>
          <button class="pill-btn" onclick={restart}>↻ Restart</button>
        </div>
      </div>
    </div>
  {/if}

  {#if phase === 'dead'}
    <div class="over-mask">
      <div class="over-card">
        <h2>Crashed!</h2>
        <div class="medal">
          {score >= 50 ? '🏆 Gold' : score >= 25 ? '🥈 Silver' : score >= 10 ? '🥉 Bronze' : '✦ Keep Flying'}
        </div>
        <div class="go-stats">
          <div><span>Score</span><strong>{score}</strong></div>
          <div><span>Best</span><strong>{bestScore}</strong></div>
        </div>
        <button class="pill-btn primary" onclick={restart}>Fly Again</button>
      </div>
    </div>
  {/if}
</div>

<style>
  .flappy-wrap {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
    touch-action: none;
  }

  .flappy-canvas {
    width: 100%;
    height: 100%;
    display: block;
  }

  .big-score {
    position: absolute;
    top: 18px;
    left: 50%;
    transform: translateX(-50%);
    font-size: 44px;
    font-weight: 900;
    color: #fff;
    text-shadow: 0 4px 16px rgba(0, 0, 0, 0.7);
    pointer-events: none;
  }

  .tap-prompt {
    position: absolute;
    bottom: 24%;
    left: 50%;
    transform: translateX(-50%);
    padding: 8px 16px;
    border-radius: 999px;
    background: rgba(8, 12, 22, 0.75);
    border: 1px solid rgba(56, 189, 248, 0.45);
    color: #38bdf8;
    font-size: 13px;
    font-weight: 800;
    letter-spacing: 0.08em;
    pointer-events: none;
  }

  .over-mask {
    position: absolute;
    inset: 0;
    background: rgba(3, 6, 14, 0.74);
    backdrop-filter: blur(6px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
  }

  .over-card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 20px;
    padding: 22px;
    width: 100%;
    max-width: 300px;
    text-align: center;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .over-card h2 { margin: 0; font-size: 24px; }
  .medal { font-size: 15px; font-weight: 800; color: #facc15; }

  .go-stats {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 8px;
    background: var(--surface-2);
    border-radius: 12px;
    padding: 10px;
  }

  .go-stats > div { display: flex; flex-direction: column; }
  .go-stats span { font-size: 11px; color: var(--text-muted); }
  .go-stats strong { font-size: 20px; }

  .pause-pill {
    position: absolute;
    top: 12px;
    right: 12px;
    background: rgba(8, 12, 22, 0.78);
    backdrop-filter: blur(8px);
    border: 1px solid rgba(148, 163, 184, 0.28);
    border-radius: 10px;
    padding: 5px 10px;
    font-size: 13px;
    color: #f8fafc;
    cursor: pointer;
    z-index: 10;
  }

  .pause-actions {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
</style>
