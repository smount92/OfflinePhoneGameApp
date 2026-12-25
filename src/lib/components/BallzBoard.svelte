<script lang="ts">
  import { onMount } from 'svelte';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    onScoreRecord?: (score: number, won: boolean) => void;
  }

  let { onScoreRecord }: Props = $props();

  let canvas: HTMLCanvasElement | undefined = $state();
  let round = $state(1);
  let bestRound = $state(1);
  let ballCount = $state(1);
  let fastMode = $state(false);
  let isShooting = $state(false);
  let paused = $state(false);
  let gameOver = $state(false);
  let restartTrigger = $state(0);

  const COLS = 7;
  const ROWS = 9;

  interface Brick {
    row: number;
    col: number;
    hp: number;
    maxHp: number;
  }

  interface Pickup {
    row: number;
    col: number;
    taken: boolean;
  }

  interface Ball {
    x: number;
    y: number;
    vx: number;
    vy: number;
    active: boolean;
  }

  function brickColor(hp: number): string {
    const hue = (200 - Math.min(200, hp * 6) + 360) % 360;
    return `hsl(${hue}, 85%, 54%)`;
  }

  function restartGame() {
    paused = false;
    gameOver = false;
    round = 1;
    ballCount = 1;
    fastMode = false;
    isShooting = false;
    restartTrigger++;
  }

  onMount(() => {
    try {
      const saved = Number(localStorage.getItem('pocket-ballz-best') || '1');
      if (Number.isFinite(saved) && saved >= 1) bestRound = saved;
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
    let height = 540;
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

    let bricks: Brick[] = [];
    let pickups: Pickup[] = [];
    let balls: Ball[] = [];
    let launchX = width / 2;
    let nextLaunchX: number | null = null;
    let pendingToFire = 0;
    let fireTimer = 0;
    let fireAngle = -Math.PI / 2;
    let curRound = 1;
    let curBalls = 1;
    let extraBalls = 0;
    let aiming = false;
    let aimAngle = -Math.PI / 2;

    function spawnRow(rNum: number) {
      for (const b of bricks) b.row += 1;
      for (const p of pickups) p.row += 1;
      pickups = pickups.filter((p) => !p.taken && p.row < ROWS);

      // Check game over
      if (bricks.some((b) => b.row >= ROWS - 1)) {
        gameOver = true;
        haptics.illegal();
        sound.illegal();
        onScoreRecord?.(curRound, curRound >= 20);
        return;
      }

      const pickupCol = Math.floor(Math.random() * COLS);
      pickups.push({ row: 1, col: pickupCol, taken: false });

      let placed = 0;
      for (let c = 0; c < COLS; c++) {
        if (c === pickupCol) continue;
        if (Math.random() < 0.56 || (c === COLS - 1 && placed === 0)) {
          const hp = Math.random() < 0.2 ? rNum * 2 : rNum;
          bricks.push({ row: 1, col: c, hp, maxHp: hp });
          placed++;
        }
      }
    }

    spawnRow(1);

    function getMetrics() {
      const pad = 10;
      const cellW = (width - pad * 2) / COLS;
      const cellH = Math.min(cellW * 0.82, (height - 90) / ROWS);
      const floorY = height - 24;
      return { pad, cellW, cellH, floorY };
    }

    function updateAim(clientX: number, clientY: number) {
      const rect = canvas!.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const { floorY } = getMetrics();
      const dx = x - launchX;
      const dy = y - floorY;
      let a = Math.atan2(dy, dx);
      // Clamp upward aiming angle
      if (a > -0.14) a = a > Math.PI / 2 ? -Math.PI + 0.14 : -0.14;
      if (a < -Math.PI + 0.14) a = -Math.PI + 0.14;
      aimAngle = a;
    }

    function onPointerDown(e: PointerEvent) {
      if (gameOver || paused || isShooting) return;
      aiming = true;
      updateAim(e.clientX, e.clientY);
    }
    function onPointerMove(e: PointerEvent) {
      if (!aiming || paused) return;
      updateAim(e.clientX, e.clientY);
    }
    function onPointerUp() {
      if (!aiming) return;
      if (paused) {
        aiming = false;
        return;
      }
      aiming = false;
      isShooting = true;
      fireAngle = aimAngle;
      pendingToFire = curBalls;
      fireTimer = 0;
      nextLaunchX = null;
      extraBalls = 0;
      balls = [];
      haptics.pickup();
    }

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    let lastTime = performance.now();
    let rafId = 0;

    function tick(now: number) {
      const rawDt = Math.min(0.035, (now - lastTime) / 1000);
      lastTime = now;
      const steps = fastMode ? 3 : 1;
      const { pad, cellW, cellH, floorY } = getMetrics();
      const ballR = 6.5;

      if (!paused && !gameOver) {
      for (let st = 0; st < steps; st++) {
        const dt = rawDt;
        if (isShooting) {
          if (pendingToFire > 0) {
            fireTimer -= dt;
            if (fireTimer <= 0) {
              fireTimer = 0.055;
              pendingToFire--;
              const speed = 640;
              balls.push({
                x: launchX,
                y: floorY - ballR,
                vx: Math.cos(fireAngle) * speed,
                vy: Math.sin(fireAngle) * speed,
                active: true
              });
            }
          }

          let activeCount = 0;
          for (const b of balls) {
            if (!b.active) continue;
            activeCount++;
            b.x += b.vx * dt;
            b.y += b.vy * dt;

            // Walls
            if (b.x < pad + ballR) { b.x = pad + ballR; b.vx = Math.abs(b.vx); }
            if (b.x > width - pad - ballR) { b.x = width - pad - ballR; b.vx = -Math.abs(b.vx); }
            if (b.y < 14 + ballR) { b.y = 14 + ballR; b.vy = Math.abs(b.vy); }

            // Floor return
            if (b.y > floorY) {
              b.active = false;
              if (nextLaunchX === null) {
                nextLaunchX = Math.max(pad + 18, Math.min(width - pad - 18, b.x));
              }
              continue;
            }

            // Pickups
            for (const p of pickups) {
              if (p.taken) continue;
              const px = pad + (p.col + 0.5) * cellW;
              const py = 20 + (p.row + 0.5) * cellH;
              if (Math.hypot(b.x - px, b.y - py) < ballR + 11) {
                p.taken = true;
                extraBalls++;
                haptics.tap();
                sound.chime();
              }
            }

            // Bricks collision
            for (let i = bricks.length - 1; i >= 0; i--) {
              const br = bricks[i];
              const rx = pad + br.col * cellW + 3;
              const ry = 20 + br.row * cellH + 3;
              const rw = cellW - 6;
              const rh = cellH - 6;
              const cx = Math.max(rx, Math.min(b.x, rx + rw));
              const cy = Math.max(ry, Math.min(b.y, ry + rh));
              const dx = b.x - cx;
              const dy = b.y - cy;
              if (dx * dx + dy * dy <= ballR * ballR) {
                if (Math.abs(dx) > Math.abs(dy)) b.vx = -b.vx;
                else b.vy = -b.vy;
                br.hp -= 1;
                sound.tap();
                if (br.hp <= 0) {
                  bricks.splice(i, 1);
                  haptics.tap();
                }
                break;
              }
            }
          }

          if (pendingToFire === 0 && activeCount === 0) {
            isShooting = false;
            fastMode = false;
            if (nextLaunchX !== null) launchX = nextLaunchX;
            curBalls += extraBalls;
            ballCount = curBalls;
            curRound++;
            round = curRound;
            if (curRound > bestRound) {
              bestRound = curRound;
              try { localStorage.setItem('pocket-ballz-best', String(bestRound)); } catch { /* ignore */ }
            }
            spawnRow(curRound);
          }
        }
      }
      }

      // ================= RENDER =================
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx!.fillStyle = '#070a14';
      ctx!.fillRect(0, 0, width, height);

      // Danger line
      const dangerY = 20 + (ROWS - 1) * cellH;
      ctx!.strokeStyle = 'rgba(239, 68, 68, 0.35)';
      ctx!.setLineDash([6, 6]);
      ctx!.lineWidth = 1.5;
      ctx!.beginPath();
      ctx!.moveTo(pad, dangerY);
      ctx!.lineTo(width - pad, dangerY);
      ctx!.stroke();
      ctx!.setLineDash([]);

      // Bricks
      for (const br of bricks) {
        const rx = pad + br.col * cellW + 3;
        const ry = 20 + br.row * cellH + 3;
        const rw = cellW - 6;
        const rh = cellH - 6;
        ctx!.fillStyle = brickColor(br.hp);
        ctx!.beginPath();
        ctx!.roundRect(rx, ry, rw, rh, 8);
        ctx!.fill();
        ctx!.fillStyle = '#ffffff';
        ctx!.font = '800 15px -apple-system, sans-serif';
        ctx!.textAlign = 'center';
        ctx!.textBaseline = 'middle';
        ctx!.fillText(String(br.hp), rx + rw / 2, ry + rh / 2);
      }

      // +1 Pickups
      for (const p of pickups) {
        if (p.taken) continue;
        const px = pad + (p.col + 0.5) * cellW;
        const py = 20 + (p.row + 0.5) * cellH;
        ctx!.strokeStyle = '#22c55e';
        ctx!.lineWidth = 2.5;
        ctx!.beginPath();
        ctx!.arc(px, py, 10, 0, Math.PI * 2);
        ctx!.stroke();
        ctx!.fillStyle = '#22c55e';
        ctx!.font = '800 11px -apple-system, sans-serif';
        ctx!.textAlign = 'center';
        ctx!.textBaseline = 'middle';
        ctx!.fillText('+1', px, py);
      }

      // Dotted Aim Laser
      if (aiming && !isShooting) {
        ctx!.fillStyle = 'rgba(255, 255, 255, 0.78)';
        let px = launchX;
        let py = floorY - ballR;
        let dx = Math.cos(aimAngle) * 14;
        let dy = Math.sin(aimAngle) * 14;
        for (let k = 0; k < 24; k++) {
          px += dx;
          py += dy;
          if (px < pad + ballR || px > width - pad - ballR) dx = -dx;
          if (py < 20) break;
          ctx!.beginPath();
          ctx!.arc(px, py, 2.8, 0, Math.PI * 2);
          ctx!.fill();
        }
      }

      // Launcher ball
      ctx!.fillStyle = '#ffffff';
      ctx!.beginPath();
      ctx!.arc(launchX, floorY - ballR, ballR, 0, Math.PI * 2);
      ctx!.fill();
      if (!isShooting) {
        ctx!.fillStyle = '#38bdf8';
        ctx!.font = '800 12px -apple-system, sans-serif';
        ctx!.textAlign = 'center';
        ctx!.fillText(`×${curBalls}`, launchX, floorY + 12);
      }

      // Active flying balls
      ctx!.fillStyle = '#f8fafc';
      for (const b of balls) {
        if (!b.active) continue;
        ctx!.beginPath();
        ctx!.arc(b.x, b.y, ballR, 0, Math.PI * 2);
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
    };
  });
</script>

<div class="ballz-wrap">
  <div class="ballz-hud">
    <div class="b-pill">Round <strong>{round}</strong></div>
    <div class="b-pill">Balls <strong>×{ballCount}</strong></div>
    <div class="b-pill muted">Best {bestRound}</div>
    {#if isShooting}
      <button class={['b-pill', 'fast-btn', fastMode && 'active']} onclick={() => (fastMode = !fastMode)}>
        ⏩ 3×
      </button>
    {/if}
    {#if !gameOver}
      <button
        class="b-pill pause-btn"
        onclick={() => { paused = !paused; haptics.tap(); }}
        aria-label={paused ? 'Resume' : 'Pause'}
      >
        {paused ? '▶' : '⏸'}
      </button>
    {/if}
  </div>

  <div class="canvas-box">
    <canvas class="ballz-canvas" bind:this={canvas}></canvas>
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
        <h2>Game Over</h2>
        <p>Reached Round <strong>{round}</strong> · Best <strong>{bestRound}</strong></p>
        <button class="pill-btn primary" onclick={restartGame}>Play Again</button>
      </div>
    {/if}
  </div>
</div>

<style>
  .ballz-wrap {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 8px 10px 12px;
    gap: 8px;
    touch-action: none;
  }

  .ballz-hud {
    width: min(100%, 400px);
    display: flex;
    justify-content: center;
    gap: 6px;
  }

  .b-pill {
    padding: 5px 11px;
    border-radius: 10px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    font-size: 12px;
  }

  .b-pill.muted {
    color: var(--text-muted);
  }

  .fast-btn.active {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }

  .canvas-box {
    position: relative;
    flex: 1;
    min-height: 0;
    width: min(100%, 400px);
    border-radius: 16px;
    overflow: hidden;
    border: 1px solid var(--border);
  }

  .ballz-canvas {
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
