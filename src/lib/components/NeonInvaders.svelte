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
  let wave = $state(1);
  let lives = $state(3);
  let gameOver = $state(false);
  let paused = $state(false);
  let restartTrigger = $state(0);

  function restart() {
    score = 0;
    wave = 1;
    lives = 3;
    gameOver = false;
    paused = false;
    restartTrigger++;
  }

  onMount(() => {
    try {
      const saved = Number(localStorage.getItem('pocket-invaders-best') || '0');
      if (Number.isFinite(saved)) bestScore = saved;
    } catch { /* ignore */ }
  });

  $effect(() => {
    void restartTrigger;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 380;
    let height = 620;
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

    interface Alien { x: number; y: number; hp: number; color: string; pts: number; }
    interface Shot { x: number; y: number; vx: number; vy: number; enemy: boolean; }
    interface Powerup { x: number; y: number; kind: 'triple' | 'rapid'; }

    let playerX = width / 2;
    let targetX = width / 2;
    let aliens: Alien[] = [];
    const shots: Shot[] = [];
    const powerups: Powerup[] = [];
    let alienDir = 1;
    let fireCd = 0;
    let enemyFireCd = 1.0;
    let tripleTimer = 0;
    let rapidTimer = 0;
    let curWave = 1;

    function spawnWave(w: number) {
      aliens = [];
      const cols = 7;
      const rows = Math.min(5, 3 + Math.floor(w / 2));
      const colors = ['#ec4899', '#a855f7', '#38bdf8', '#22c55e', '#facc15'];
      const spacingX = Math.min(46, (width - 60) / cols);
      const startX = (width - (cols - 1) * spacingX) / 2;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          aliens.push({
            x: startX + c * spacingX,
            y: 78 + r * 36,
            hp: r === 0 && w >= 2 ? 2 : 1,
            color: colors[r % colors.length],
            pts: (rows - r) * 15
          });
        }
      }
    }
    spawnWave(1);

    let dragging = false;
    function updateTarget(clientX: number) {
      const rect = canvas!.getBoundingClientRect();
      targetX = Math.max(24, Math.min(width - 24, clientX - rect.left));
    }
    function onPointerDown(e: PointerEvent) { if (paused || gameOver) return; dragging = true; updateTarget(e.clientX); }
    function onPointerMove(e: PointerEvent) { if (paused || gameOver) return; if (dragging || e.pointerType === 'mouse') updateTarget(e.clientX); }
    function onPointerUp() { dragging = false; }
    function onVisibilityChange() {
      if (document.hidden && !gameOver) paused = true;
    }

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    document.addEventListener('visibilitychange', onVisibilityChange);

    let lastTime = performance.now();
    let rafId = 0;

    function tick(now: number) {
      const dt = Math.min(0.035, (now - lastTime) / 1000);
      lastTime = now;
      const playerY = height - 48;

      if (!gameOver && !paused) {
        playerX += (targetX - playerX) * 0.24;
        if (tripleTimer > 0) tripleTimer -= dt;
        if (rapidTimer > 0) rapidTimer -= dt;

        // Auto-fire player lasers
        fireCd -= dt;
        if (fireCd <= 0) {
          fireCd = rapidTimer > 0 ? 0.14 : 0.28;
          if (tripleTimer > 0) {
            shots.push({ x: playerX, y: playerY - 14, vx: 0, vy: -520, enemy: false });
            shots.push({ x: playerX - 8, y: playerY - 10, vx: -85, vy: -500, enemy: false });
            shots.push({ x: playerX + 8, y: playerY - 10, vx: 85, vy: -500, enemy: false });
          } else {
            shots.push({ x: playerX, y: playerY - 14, vx: 0, vy: -520, enemy: false });
          }
          sound.tap();
        }

        // Move alien formation
        const speed = 38 + curWave * 10 + (35 - Math.min(35, aliens.length)) * 1.8;
        let hitEdge = false;
        for (const a of aliens) {
          a.x += alienDir * speed * dt;
          if (a.x < 22 || a.x > width - 22) hitEdge = true;
        }
        if (hitEdge) {
          alienDir = -alienDir;
          for (const a of aliens) {
            a.y += 18;
            if (a.y > playerY - 22) {
              gameOver = true;
              haptics.illegal();
              sound.illegal();
              onScoreRecord?.(score, curWave >= 4);
            }
          }
        }

        // Enemy fire
        enemyFireCd -= dt;
        if (enemyFireCd <= 0 && aliens.length > 0) {
          enemyFireCd = Math.max(0.35, 1.15 - curWave * 0.1);
          const shooter = aliens[Math.floor(Math.random() * aliens.length)];
          shots.push({ x: shooter.x, y: shooter.y + 12, vx: 0, vy: 260 + curWave * 20, enemy: true });
        }

        // Update shots
        for (let i = shots.length - 1; i >= 0; i--) {
          const s = shots[i];
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          if (s.y < -10 || s.y > height + 10) {
            shots.splice(i, 1);
            continue;
          }
          if (s.enemy) {
            if (Math.hypot(s.x - playerX, s.y - playerY) < 18) {
              shots.splice(i, 1);
              lives--;
              haptics.illegal();
              sound.illegal();
              if (lives <= 0) {
                gameOver = true;
                onScoreRecord?.(score, curWave >= 4);
              }
            }
          } else {
            for (let j = aliens.length - 1; j >= 0; j--) {
              const a = aliens[j];
              if (Math.abs(s.x - a.x) < 16 && Math.abs(s.y - a.y) < 14) {
                shots.splice(i, 1);
                a.hp--;
                if (a.hp <= 0) {
                  score += a.pts;
                  if (score > bestScore) {
                    bestScore = score;
                    try { localStorage.setItem('pocket-invaders-best', String(bestScore)); } catch { /* ignore */ }
                  }
                  if (Math.random() < 0.14) {
                    powerups.push({ x: a.x, y: a.y, kind: Math.random() < 0.5 ? 'triple' : 'rapid' });
                  }
                  aliens.splice(j, 1);
                  haptics.tap();
                }
                break;
              }
            }
          }
        }

        // Powerups
        for (let i = powerups.length - 1; i >= 0; i--) {
          const p = powerups[i];
          p.y += 140 * dt;
          if (Math.hypot(p.x - playerX, p.y - playerY) < 24) {
            if (p.kind === 'triple') tripleTimer = 7;
            else rapidTimer = 7;
            powerups.splice(i, 1);
            haptics.drop();
            sound.chime();
          } else if (p.y > height + 20) {
            powerups.splice(i, 1);
          }
        }

        if (aliens.length === 0) {
          curWave++;
          wave = curWave;
          haptics.win();
          sound.win();
          spawnWave(curWave);
        }
      }

      // ================= RENDER =================
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx!.fillStyle = '#050712';
      ctx!.fillRect(0, 0, width, height);

      // Aliens
      for (const a of aliens) {
        ctx!.fillStyle = a.color;
        ctx!.beginPath();
        ctx!.roundRect(a.x - 13, a.y - 10, 26, 20, 6);
        ctx!.fill();
        ctx!.fillStyle = '#050712';
        ctx!.fillRect(a.x - 7, a.y - 3, 4, 4);
        ctx!.fillRect(a.x + 3, a.y - 3, 4, 4);
      }

      // Powerups
      for (const p of powerups) {
        ctx!.fillStyle = p.kind === 'triple' ? '#facc15' : '#22d3ee';
        ctx!.beginPath();
        ctx!.arc(p.x, p.y, 11, 0, Math.PI * 2);
        ctx!.fill();
        ctx!.fillStyle = '#0f172a';
        ctx!.font = '900 11px -apple-system, sans-serif';
        ctx!.textAlign = 'center';
        ctx!.textBaseline = 'middle';
        ctx!.fillText(p.kind === 'triple' ? '3×' : '⚡', p.x, p.y);
      }

      // Shots
      for (const s of shots) {
        ctx!.fillStyle = s.enemy ? '#ef4444' : '#38bdf8';
        ctx!.fillRect(s.x - 2.5, s.y - 7, 5, 14);
      }

      // Player ship
      ctx!.fillStyle = '#38bdf8';
      ctx!.beginPath();
      ctx!.moveTo(playerX, playerY - 16);
      ctx!.lineTo(playerX + 18, playerY + 12);
      ctx!.lineTo(playerX - 18, playerY + 12);
      ctx!.closePath();
      ctx!.fill();
      ctx!.strokeStyle = '#ffffff';
      ctx!.lineWidth = 2;
      ctx!.stroke();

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

<div class="inv-wrap">
  <canvas class="inv-canvas" bind:this={canvas}></canvas>

  <div class="inv-hud">
    <div class="i-pill">Wave <strong>{wave}</strong></div>
    <div class="i-pill">Score <strong>{score}</strong></div>
    <div class="i-pill">{'♥'.repeat(Math.max(0, lives))}</div>
    <div class="i-pill muted">Best {bestScore}</div>
    {#if !gameOver}
      <button
        class="i-pill pause-pill"
        onpointerdown={(e) => e.stopPropagation()}
        onclick={() => (paused = !paused)}
        aria-label={paused ? 'Resume game' : 'Pause game'}
      >
        ⏸
      </button>
    {/if}
  </div>

  {#if paused && !gameOver}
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

  {#if gameOver}
    <div class="over-mask">
      <div class="over-card">
        <h2>Game Over</h2>
        <p>Wave {wave} · Score <strong>{score}</strong></p>
        <button class="pill-btn primary" onclick={restart}>Play Again</button>
      </div>
    </div>
  {/if}
</div>

<style>
  .inv-wrap {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
    touch-action: none;
  }

  .inv-canvas {
    width: 100%;
    height: 100%;
    display: block;
  }

  .inv-hud {
    position: absolute;
    top: 10px;
    left: 10px;
    right: 10px;
    display: flex;
    justify-content: center;
    gap: 6px;
    pointer-events: none;
  }

  .i-pill {
    padding: 4px 10px;
    border-radius: 999px;
    background: rgba(8, 12, 22, 0.78);
    border: 1px solid rgba(148, 163, 184, 0.25);
    font-size: 12px;
    color: #f8fafc;
  }

  .i-pill.muted { color: var(--text-muted); }

  .over-mask {
    position: absolute;
    inset: 0;
    background: rgba(3, 6, 14, 0.78);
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
  .over-card p { margin: 0; color: var(--text-muted); }

  .pause-pill {
    pointer-events: auto;
    cursor: pointer;
  }

  .pause-actions {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
</style>
