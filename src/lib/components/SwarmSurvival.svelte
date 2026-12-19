<script lang="ts">
  import { onMount } from 'svelte';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    onScoreRecord?: (score: number, won: boolean) => void;
  }

  let { onScoreRecord }: Props = $props();

  interface UpgradeOption {
    id: string;
    title: string;
    desc: string;
    icon: string;
    apply: () => void;
  }

  let canvas: HTMLCanvasElement | undefined = $state();
  let level = $state(1);
  let xpPct = $state(0);
  let kills = $state(0);
  let elapsedSec = $state(0);
  let bestKills = $state(0);
  let hp = $state(100);
  let maxHp = $state(100);
  let gameOver = $state(false);
  let upgradeChoices = $state<UpgradeOption[] | null>(null);
  let restartTrigger = $state(0);

  function restartGame() {
    gameOver = false;
    upgradeChoices = null;
    level = 1;
    xpPct = 0;
    kills = 0;
    elapsedSec = 0;
    hp = 100;
    maxHp = 100;
    restartTrigger++;
  }

  function formatSec(s: number): string {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${String(sec).padStart(2, '0')}`;
  }

  onMount(() => {
    try {
      const saved = Number(localStorage.getItem('pocket-swarm-best') || '0');
      if (Number.isFinite(saved)) bestKills = saved;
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

    // Player stats & weapons
    const player = {
      x: 0,
      y: 0,
      speed: 175,
      hp: 100,
      maxHp: 100,
      xp: 0,
      xpNext: 12,
      level: 1,
      magnetR: 95,
      boltLevel: 1,
      bladeLevel: 1,
      lightningLevel: 0,
      novaLevel: 0,
      hurtFlash: 0
    };

    interface Enemy {
      x: number;
      y: number;
      r: number;
      hp: number;
      maxHp: number;
      speed: number;
      color: string;
      xpVal: number;
      dmg: number;
      boss: boolean;
    }
    interface Bullet {
      x: number;
      y: number;
      vx: number;
      vy: number;
      dmg: number;
      life: number;
    }
    interface Gem {
      x: number;
      y: number;
      val: number;
      color: string;
    }
    interface LightningArc {
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      life: number;
    }
    interface NovaRing {
      x: number;
      y: number;
      r: number;
      maxR: number;
      life: number;
    }

    const enemies: Enemy[] = [];
    const bullets: Bullet[] = [];
    const gems: Gem[] = [];
    const arcs: LightningArc[] = [];
    const rings: NovaRing[] = [];

    function buildUpgrades(): UpgradeOption[] {
      const pool: UpgradeOption[] = [
        {
          id: 'bolt',
          icon: '☄',
          title: `Plasma Bolts Lv.${player.boltLevel + 1}`,
          desc: '+1 projectile & faster fire rate',
          apply: () => { player.boltLevel++; }
        },
        {
          id: 'blade',
          icon: '✦',
          title: `Orbit Blades Lv.${player.bladeLevel + 1}`,
          desc: '+1 spinning blade & larger orbit',
          apply: () => { player.bladeLevel++; }
        },
        {
          id: 'lightning',
          icon: '⚡',
          title: player.lightningLevel === 0 ? 'Unlock Chain Lightning' : `Lightning Lv.${player.lightningLevel + 1}`,
          desc: 'Auto-zaps nearby enemies with high damage',
          apply: () => { player.lightningLevel++; }
        },
        {
          id: 'nova',
          icon: '◎',
          title: player.novaLevel === 0 ? 'Unlock Nova Pulse' : `Nova Pulse Lv.${player.novaLevel + 1}`,
          desc: 'Periodic shockwave pushes & damages swarms',
          apply: () => { player.novaLevel++; }
        },
        {
          id: 'magnet',
          icon: '🧲',
          title: 'XP Vacuum +40%',
          desc: 'Pull XP gems from much farther away',
          apply: () => { player.magnetR += 48; }
        },
        {
          id: 'heal',
          icon: '♥',
          title: 'Vitality Boost',
          desc: '+25 Max HP & restore 50% health',
          apply: () => {
            player.maxHp += 25;
            player.hp = Math.min(player.maxHp, player.hp + player.maxHp * 0.5);
            maxHp = player.maxHp;
            hp = Math.ceil(player.hp);
          }
        }
      ];
      // Shuffle & pick 3
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      return pool.slice(0, 3);
    }

    // Input (touch joystick + WASD/Arrows)
    let joyId: number | null = null;
    let joyOrigin: { x: number; y: number } | null = null;
    let joyCurrent: { x: number; y: number } | null = null;
    let moveX = 0;
    let moveY = 0;
    const keys = new Set<string>();

    function onPointerDown(e: PointerEvent) {
      if (joyId === null) {
        joyId = e.pointerId;
        const rect = canvas!.getBoundingClientRect();
        joyOrigin = { x: e.clientX - rect.left, y: e.clientY - rect.top };
        joyCurrent = { ...joyOrigin };
      }
    }
    function onPointerMove(e: PointerEvent) {
      if (e.pointerId !== joyId || !joyOrigin) return;
      const rect = canvas!.getBoundingClientRect();
      joyCurrent = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      const dx = joyCurrent.x - joyOrigin.x;
      const dy = joyCurrent.y - joyOrigin.y;
      const d = Math.hypot(dx, dy);
      if (d > 6) {
        const mag = Math.min(1, d / 44);
        moveX = (dx / d) * mag;
        moveY = (dy / d) * mag;
      } else {
        moveX = 0;
        moveY = 0;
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
    function onKeyDown(e: KeyboardEvent) { keys.add(e.key.toLowerCase()); }
    function onKeyUp(e: KeyboardEvent) { keys.delete(e.key.toLowerCase()); }

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    let spawnTimer = 0;
    let bossTimer = 28;
    let boltCd = 0;
    let lightningCd = 0;
    let novaCd = 0;
    let bladeAngle = 0;
    let timeAlive = 0;
    let lastTime = performance.now();
    let rafId = 0;

    function spawnEnemy(isBoss = false) {
      const a = Math.random() * Math.PI * 2;
      const dist = Math.max(width, height) * 0.62 + 80;
      const scale = 1 + timeAlive / 45;
      if (isBoss) {
        enemies.push({
          x: player.x + Math.cos(a) * dist,
          y: player.y + Math.sin(a) * dist,
          r: 24,
          hp: 140 * scale,
          maxHp: 140 * scale,
          speed: 78,
          color: '#ef4444',
          xpVal: 18,
          dmg: 22,
          boss: true
        });
        return;
      }
      const roll = Math.random();
      if (roll < 0.62) {
        enemies.push({
          x: player.x + Math.cos(a) * dist,
          y: player.y + Math.sin(a) * dist,
          r: 11,
          hp: 18 * scale,
          maxHp: 18 * scale,
          speed: 74 + Math.random() * 18,
          color: '#38bdf8',
          xpVal: 2,
          dmg: 10,
          boss: false
        });
      } else if (roll < 0.88) {
        enemies.push({
          x: player.x + Math.cos(a) * dist,
          y: player.y + Math.sin(a) * dist,
          r: 9,
          hp: 12 * scale,
          maxHp: 12 * scale,
          speed: 112 + Math.random() * 15,
          color: '#fb923c',
          xpVal: 3,
          dmg: 9,
          boss: false
        });
      } else {
        enemies.push({
          x: player.x + Math.cos(a) * dist,
          y: player.y + Math.sin(a) * dist,
          r: 16,
          hp: 46 * scale,
          maxHp: 46 * scale,
          speed: 55,
          color: '#a855f7',
          xpVal: 6,
          dmg: 16,
          boss: false
        });
      }
    }

    function damageEnemy(e: Enemy, amount: number) {
      e.hp -= amount;
      if (e.hp <= 0) {
        kills++;
        if (kills > bestKills) {
          bestKills = kills;
          try { localStorage.setItem('pocket-swarm-best', String(bestKills)); } catch { /* ignore */ }
        }
        gems.push({
          x: e.x,
          y: e.y,
          val: e.xpVal,
          color: e.boss ? '#facc15' : e.xpVal >= 5 ? '#c084fc' : '#34d399'
        });
      }
    }

    function tick(now: number) {
      const dt = Math.min(0.04, (now - lastTime) / 1000);
      lastTime = now;

      const paused = gameOver || upgradeChoices !== null;

      if (!paused) {
        timeAlive += dt;
        elapsedSec = Math.floor(timeAlive);

        // Combine touch + keyboard movement
        let vx = moveX;
        let vy = moveY;
        if (keys.has('w') || keys.has('arrowup')) vy -= 1;
        if (keys.has('s') || keys.has('arrowdown')) vy += 1;
        if (keys.has('a') || keys.has('arrowleft')) vx -= 1;
        if (keys.has('d') || keys.has('arrowright')) vx += 1;
        const mag = Math.hypot(vx, vy);
        if (mag > 1) { vx /= mag; vy /= mag; }
        player.x += vx * player.speed * dt;
        player.y += vy * player.speed * dt;
        if (player.hurtFlash > 0) player.hurtFlash -= dt;

        // Spawn escalating swarm
        const spawnInterval = Math.max(0.16, 0.72 - timeAlive * 0.005);
        spawnTimer -= dt;
        if (spawnTimer <= 0 && enemies.length < 95) {
          spawnTimer = spawnInterval;
          spawnEnemy(false);
        }
        bossTimer -= dt;
        if (bossTimer <= 0) {
          bossTimer = 30;
          spawnEnemy(true);
        }

        // Weapon 1: Auto-targeting Plasma Bolts
        boltCd -= dt;
        if (boltCd <= 0 && enemies.length > 0) {
          boltCd = Math.max(0.22, 0.62 - player.boltLevel * 0.06);
          const sorted = enemies
            .slice()
            .sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y));
          const count = Math.min(player.boltLevel, sorted.length);
          for (let i = 0; i < count; i++) {
            const target = sorted[i];
            const ang = Math.atan2(target.y - player.y, target.x - player.x);
            bullets.push({
              x: player.x,
              y: player.y,
              vx: Math.cos(ang) * 420,
              vy: Math.sin(ang) * 420,
              dmg: 14 + player.boltLevel * 5,
              life: 1.4
            });
          }
          sound.tap();
        }

        // Weapon 2: Orbiting Blades
        bladeAngle += (2.8 + player.bladeLevel * 0.35) * dt;
        const bladeCount = player.bladeLevel + 1;
        const bladeOrbit = 54 + player.bladeLevel * 7;
        for (let b = 0; b < bladeCount; b++) {
          const ba = bladeAngle + (Math.PI * 2 * b) / bladeCount;
          const bx = player.x + Math.cos(ba) * bladeOrbit;
          const by = player.y + Math.sin(ba) * bladeOrbit;
          for (const e of enemies) {
            if (e.hp <= 0) continue;
            if (Math.hypot(e.x - bx, e.y - by) < e.r + 12) {
              damageEnemy(e, (42 + player.bladeLevel * 12) * dt * 5);
            }
          }
        }

        // Weapon 3: Chain Lightning
        if (player.lightningLevel > 0) {
          lightningCd -= dt;
          if (lightningCd <= 0 && enemies.length > 0) {
            lightningCd = Math.max(0.75, 1.8 - player.lightningLevel * 0.15);
            const strikes = Math.min(player.lightningLevel + 1, enemies.length);
            for (let k = 0; k < strikes; k++) {
              const target = enemies[Math.floor(Math.random() * enemies.length)];
              if (Math.hypot(target.x - player.x, target.y - player.y) < 340) {
                damageEnemy(target, 32 + player.lightningLevel * 14);
                arcs.push({ x1: player.x, y1: player.y, x2: target.x, y2: target.y, life: 0.22 });
              }
            }
            sound.chime();
          }
        }

        // Weapon 4: Nova Pulse
        if (player.novaLevel > 0) {
          novaCd -= dt;
          if (novaCd <= 0) {
            novaCd = Math.max(1.8, 3.6 - player.novaLevel * 0.25);
            const maxR = 120 + player.novaLevel * 28;
            rings.push({ x: player.x, y: player.y, r: 16, maxR, life: 1 });
            for (const e of enemies) {
              const d = Math.hypot(e.x - player.x, e.y - player.y);
              if (d < maxR && d > 1) {
                damageEnemy(e, 24 + player.novaLevel * 10);
                e.x += ((e.x - player.x) / d) * 34;
                e.y += ((e.y - player.y) / d) * 34;
              }
            }
            haptics.drop();
          }
        }

        // Update bullets
        for (let i = bullets.length - 1; i >= 0; i--) {
          const b = bullets[i];
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.life -= dt;
          let hit = false;
          for (const e of enemies) {
            if (e.hp <= 0) continue;
            if (Math.hypot(e.x - b.x, e.y - b.y) < e.r + 5) {
              damageEnemy(e, b.dmg);
              hit = true;
              break;
            }
          }
          if (hit || b.life <= 0) bullets.splice(i, 1);
        }

        // Update enemies & player collision
        for (let i = enemies.length - 1; i >= 0; i--) {
          const e = enemies[i];
          if (e.hp <= 0) {
            enemies.splice(i, 1);
            continue;
          }
          const dx = player.x - e.x;
          const dy = player.y - e.y;
          const d = Math.hypot(dx, dy);
          if (d > 1) {
            e.x += (dx / d) * e.speed * dt;
            e.y += (dy / d) * e.speed * dt;
          }
          if (d < e.r + 14) {
            player.hp -= e.dmg * dt * 2.2;
            player.hurtFlash = 0.14;
            hp = Math.max(0, Math.ceil(player.hp));
            if (player.hp <= 0) {
              gameOver = true;
              haptics.illegal();
              sound.illegal();
              onScoreRecord?.(kills, timeAlive >= 90);
              break;
            }
          }
        }

        // Update XP gems & magnetic vacuum
        for (let i = gems.length - 1; i >= 0; i--) {
          const g = gems[i];
          const dx = player.x - g.x;
          const dy = player.y - g.y;
          const d = Math.hypot(dx, dy);
          if (d < 20) {
            player.xp += g.val;
            gems.splice(i, 1);
            if (player.xp >= player.xpNext) {
              player.xp -= player.xpNext;
              player.level++;
              player.xpNext = Math.floor(player.xpNext * 1.38 + 6);
              level = player.level;
              haptics.win();
              sound.win();
              upgradeChoices = buildUpgrades();
            }
            xpPct = Math.min(100, Math.round((player.xp / player.xpNext) * 100));
          } else if (d < player.magnetR) {
            g.x += (dx / d) * 340 * dt;
            g.y += (dy / d) * 340 * dt;
          }
        }

        for (let i = arcs.length - 1; i >= 0; i--) {
          arcs[i].life -= dt;
          if (arcs[i].life <= 0) arcs.splice(i, 1);
        }
        for (let i = rings.length - 1; i >= 0; i--) {
          rings[i].r += (rings[i].maxR - rings[i].r) * 0.22;
          rings[i].life -= dt * 3;
          if (rings[i].life <= 0) rings.splice(i, 1);
        }
      }

      // ================= RENDER =================
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx!.fillStyle = '#070913';
      ctx!.fillRect(0, 0, width, height);

      ctx!.save();
      ctx!.translate(width / 2 - player.x, height / 2 - player.y);

      // Infinite grid floor
      const step = 64;
      const sx = Math.floor((player.x - width / 2) / step) * step;
      const ex = player.x + width / 2 + step;
      const sy = Math.floor((player.y - height / 2) / step) * step;
      const ey = player.y + height / 2 + step;
      ctx!.strokeStyle = 'rgba(139, 92, 246, 0.08)';
      ctx!.lineWidth = 1;
      ctx!.beginPath();
      for (let x = sx; x <= ex; x += step) { ctx!.moveTo(x, sy); ctx!.lineTo(x, ey); }
      for (let y = sy; y <= ey; y += step) { ctx!.moveTo(sx, y); ctx!.lineTo(ex, y); }
      ctx!.stroke();

      // Nova rings
      for (const ring of rings) {
        ctx!.strokeStyle = `rgba(236, 72, 153, ${Math.max(0, ring.life)})`;
        ctx!.lineWidth = 5;
        ctx!.beginPath();
        ctx!.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
        ctx!.stroke();
      }

      // XP Gems
      for (const g of gems) {
        ctx!.fillStyle = g.color;
        ctx!.beginPath();
        ctx!.moveTo(g.x, g.y - 5);
        ctx!.lineTo(g.x + 4, g.y);
        ctx!.lineTo(g.x, g.y + 5);
        ctx!.lineTo(g.x - 4, g.y);
        ctx!.closePath();
        ctx!.fill();
      }

      // Enemies
      for (const e of enemies) {
        ctx!.fillStyle = e.color;
        ctx!.beginPath();
        ctx!.arc(e.x, e.y, e.r, 0, Math.PI * 2);
        ctx!.fill();
        if (e.boss) {
          ctx!.strokeStyle = '#fef08a';
          ctx!.lineWidth = 3;
          ctx!.stroke();
        }
      }

      // Bullets
      ctx!.fillStyle = '#fef08a';
      for (const b of bullets) {
        ctx!.beginPath();
        ctx!.arc(b.x, b.y, 4.5, 0, Math.PI * 2);
        ctx!.fill();
      }

      // Lightning arcs
      ctx!.strokeStyle = '#fde047';
      ctx!.lineWidth = 3;
      for (const a of arcs) {
        ctx!.beginPath();
        ctx!.moveTo(a.x1, a.y1);
        ctx!.lineTo((a.x1 + a.x2) / 2 + (Math.random() - 0.5) * 18, (a.y1 + a.y2) / 2 + (Math.random() - 0.5) * 18);
        ctx!.lineTo(a.x2, a.y2);
        ctx!.stroke();
      }

      // Orbiting blades
      const bladeCount = player.bladeLevel + 1;
      const bladeOrbit = 54 + player.bladeLevel * 7;
      for (let b = 0; b < bladeCount; b++) {
        const ba = bladeAngle + (Math.PI * 2 * b) / bladeCount;
        const bx = player.x + Math.cos(ba) * bladeOrbit;
        const by = player.y + Math.sin(ba) * bladeOrbit;
        ctx!.fillStyle = '#22d3ee';
        ctx!.beginPath();
        ctx!.arc(bx, by, 8.5, 0, Math.PI * 2);
        ctx!.fill();
        ctx!.strokeStyle = '#ffffff';
        ctx!.lineWidth = 2;
        ctx!.stroke();
      }

      // Player hero
      ctx!.fillStyle = player.hurtFlash > 0 ? '#ef4444' : '#ffffff';
      ctx!.beginPath();
      ctx!.arc(player.x, player.y, 14, 0, Math.PI * 2);
      ctx!.fill();
      ctx!.strokeStyle = '#38bdf8';
      ctx!.lineWidth = 3.5;
      ctx!.stroke();

      // HP bar under hero
      const bw = 38;
      ctx!.fillStyle = 'rgba(0,0,0,0.65)';
      ctx!.fillRect(player.x - bw / 2, player.y + 20, bw, 5);
      ctx!.fillStyle = player.hp / player.maxHp > 0.35 ? '#22c55e' : '#ef4444';
      ctx!.fillRect(player.x - bw / 2, player.y + 20, bw * Math.max(0, player.hp / player.maxHp), 5);

      ctx!.restore();

      // Floating joystick
      if (joyOrigin && joyCurrent && !paused) {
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
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  });
</script>

<div class="swarm-wrap">
  <canvas class="swarm-canvas" bind:this={canvas}></canvas>

  <div class="xp-bar-track">
    <div class="xp-bar-fill" style:width={`${xpPct}%`}></div>
  </div>

  <div class="swarm-hud">
    <div class="s-pill">Lv.{level}</div>
    <div class="s-pill">{formatSec(elapsedSec)}</div>
    <div class="s-pill">☠ {kills}</div>
    <div class="s-pill muted">Best {bestKills}</div>
  </div>

  {#if upgradeChoices}
    <div class="overlay-box">
      <div class="upgrade-sheet">
        <div class="up-eyebrow">LEVEL {level}</div>
        <h2>Choose an Upgrade</h2>
        <div class="up-list">
          {#each upgradeChoices as opt (opt.id)}
            <button
              class="up-card"
              onclick={() => {
                opt.apply();
                upgradeChoices = null;
                haptics.drop();
                sound.chime();
              }}
            >
              <span class="up-icon">{opt.icon}</span>
              <div class="up-body">
                <strong>{opt.title}</strong>
                <span>{opt.desc}</span>
              </div>
            </button>
          {/each}
        </div>
      </div>
    </div>
  {/if}

  {#if gameOver}
    <div class="overlay-box">
      <div class="gameover-card">
        <h2>Overwhelmed!</h2>
        <p class="go-sub">Survived {formatSec(elapsedSec)} · Level {level}</p>
        <div class="go-stats">
          <div><span>Kills</span><strong>{kills}</strong></div>
          <div><span>Best</span><strong>{bestKills}</strong></div>
        </div>
        <button class="pill-btn primary" onclick={restartGame}>Play Again</button>
      </div>
    </div>
  {/if}
</div>

<style>
  .swarm-wrap {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
    touch-action: none;
    background: #070913;
  }

  .swarm-canvas {
    width: 100%;
    height: 100%;
    display: block;
  }

  .xp-bar-track {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 5px;
    background: rgba(255, 255, 255, 0.1);
    pointer-events: none;
  }

  .xp-bar-fill {
    height: 100%;
    background: linear-gradient(90deg, #38bdf8, #a855f7);
    transition: width 140ms ease;
  }

  .swarm-hud {
    position: absolute;
    top: 12px;
    left: 10px;
    right: 10px;
    display: flex;
    justify-content: center;
    gap: 6px;
    pointer-events: none;
  }

  .s-pill {
    background: rgba(8, 12, 22, 0.78);
    backdrop-filter: blur(8px);
    border: 1px solid rgba(148, 163, 184, 0.25);
    border-radius: 999px;
    padding: 4px 11px;
    font-size: 12px;
    font-weight: 800;
  }

  .s-pill.muted {
    color: var(--text-muted);
    font-weight: 600;
  }

  .overlay-box {
    position: absolute;
    inset: 0;
    background: rgba(3, 6, 14, 0.76);
    backdrop-filter: blur(6px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    z-index: 30;
  }

  .upgrade-sheet,
  .gameover-card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 20px;
    padding: 20px;
    width: 100%;
    max-width: 350px;
    display: flex;
    flex-direction: column;
    gap: 12px;
    text-align: center;
  }

  .up-eyebrow {
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.1em;
    color: var(--arcade-accent);
  }

  .upgrade-sheet h2,
  .gameover-card h2 {
    margin: 0;
    font-size: 22px;
  }

  .up-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .up-card {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px;
    border-radius: 14px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    text-align: left;
    transition: transform 90ms ease, border-color 120ms ease;
  }

  .up-card:active {
    transform: scale(0.97);
    border-color: var(--accent);
  }

  .up-icon {
    width: 40px;
    height: 40px;
    border-radius: 10px;
    background: rgba(56, 189, 248, 0.18);
    color: #38bdf8;
    font-size: 20px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .up-body {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .up-body strong {
    font-size: 15px;
  }

  .up-body span {
    font-size: 12px;
    color: var(--text-muted);
  }

  .go-sub {
    margin: -4px 0 0;
    font-size: 13px;
    color: var(--text-muted);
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
