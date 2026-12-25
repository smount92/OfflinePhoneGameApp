<script lang="ts">
  import { onMount } from 'svelte';
  import {
    createInitialSwarmBuild,
    drawUpgradeCards,
    recordCardPick,
    STARTING_CLASSES,
    SYNERGIES,
    type CardRarity,
    type SwarmBuild,
    type SynergyTag,
    type UpgradeCard
  } from '../arcade/swarmData';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    onScoreRecord?: (score: number, won: boolean) => void;
  }

  let { onScoreRecord }: Props = $props();

  let canvas: HTMLCanvasElement | undefined = $state();
  let selectedClassId = $state<string | null>(null);
  let build = $state<SwarmBuild>(createInitialSwarmBuild('volt-striker'));

  let level = $state(1);
  let xpPct = $state(0);
  let kills = $state(0);
  let elapsedSec = $state(0);
  let bestKills = $state(0);
  let bossInfo = $state<{ name: string; hpPct: number } | null>(null);
  let activeBanner = $state<string | null>(null);
  let gameOver = $state(false);
  let showBuildDrawer = $state(false);
  let draftState = $state<{ title: string; cards: UpgradeCard[]; highRarity: boolean } | null>(null);
  let restartTrigger = $state(0);

  const RARITY_COLOR: Record<CardRarity, string> = {
    common: '#94a3b8',
    rare: '#38bdf8',
    epic: '#c084fc',
    legendary: '#facc15'
  };

  let activeSynergies = $derived(
    (Object.keys(SYNERGIES) as SynergyTag[])
      .map((tag) => ({ meta: SYNERGIES[tag], count: build.tags[tag] }))
      .filter((s) => s.count > 0)
      .sort((a, b) => b.count - a.count)
  );

  function startRun(classId: string) {
    selectedClassId = classId;
    build = createInitialSwarmBuild(classId);
    level = 1;
    xpPct = 0;
    kills = 0;
    elapsedSec = 0;
    bossInfo = null;
    activeBanner = null;
    gameOver = false;
    showBuildDrawer = false;
    draftState = null;
    restartTrigger++;
    haptics.drop();
    sound.chime();
  }

  function backToClassSelect() {
    selectedClassId = null;
    gameOver = false;
    draftState = null;
    showBuildDrawer = false;
  }

  function pickCard(card: UpgradeCard) {
    recordCardPick(build, card);
    build = { ...build };
    draftState = null;
    haptics.drop();
    sound.chime();
  }

  function rerollDraft() {
    if (!draftState || build.rerolls <= 0) return;
    build.rerolls -= 1;
    build = { ...build };
    draftState = {
      ...draftState,
      cards: drawUpgradeCards(build, draftState.highRarity)
    };
    haptics.tap();
    sound.flip();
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
    } catch { /* ignore */ }
  });

  $effect(() => {
    void restartTrigger;
    if (!canvas || !selectedClassId) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 390;
    let height = 720;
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

    const hero = {
      x: 0,
      y: 0,
      xp: 0,
      xpNext: 14,
      hurtFlash: 0,
      moveDist: 0,
      shake: 0
    };

    interface Enemy {
      id: number;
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
      ranged?: boolean;
      shootCd?: number;
      bossName?: string;
      burnTimer: number;
      burnDps: number;
      chillTimer: number;
      hitFlash: number;
    }
    interface EnemyBullet {
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      dmg: number;
      life: number;
    }
    interface Projectile {
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      dmg: number;
      life: number;
      kind: 'bolt' | 'rail' | 'frost' | 'missile' | 'scythe';
      color: string;
      pierce: number;
      bounces: number;
      hitIds: Set<number>;
      age: number;
      angle: number;
    }
    interface LavaPool { x: number; y: number; r: number; life: number; dmg: number; }
    interface VoidWell { x: number; y: number; r: number; life: number; dmg: number; }
    interface Arc { x1: number; y1: number; x2: number; y2: number; life: number; color: string; }
    interface Ring { x: number; y: number; r: number; maxR: number; life: number; color: string; }
    interface Gem { x: number; y: number; val: number; color: string; magnetAll?: boolean; }
    interface Chest { x: number; y: number; phase: number; }
    interface Shrine { x: number; y: number; progress: number; kind: 'relic' | 'magnet'; }
    interface FloatText { x: number; y: number; text: string; color: string; life: number; big?: boolean; }
    interface Particle { x: number; y: number; vx: number; vy: number; color: string; life: number; size: number; }

    let nextEnemyId = 1;
    const enemies: Enemy[] = [];
    const enemyBullets: EnemyBullet[] = [];
    const projectiles: Projectile[] = [];
    let siphonCd = 0;
    let critHealCd = 0;
    const pools: LavaPool[] = [];
    const wells: VoidWell[] = [];
    const arcs: Arc[] = [];
    const rings: Ring[] = [];
    const gems: Gem[] = [];
    const chests: Chest[] = [];
    const shrines: Shrine[] = [];
    const floatTexts: FloatText[] = [];
    const particles: Particle[] = [];

    function showBanner(msg: string) {
      activeBanner = msg;
      setTimeout(() => {
        if (activeBanner === msg) activeBanner = null;
      }, 2200);
    }

    function spawnParticles(x: number, y: number, color: string, count = 6, speed = 110) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = speed * (0.4 + Math.random() * 0.8);
        particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, color, life: 1, size: 2.5 + Math.random() * 3 });
      }
    }

    function addFloat(x: number, y: number, text: string, color: string, big = false) {
      if (floatTexts.length > 48) floatTexts.shift();
      floatTexts.push({ x: x + (Math.random() - 0.5) * 14, y: y - 10, text, color, life: 1, big });
    }

    function healHero(amount: number) {
      if (amount <= 0) return;
      const missing = build.maxHp - build.hp;
      if (amount <= missing) {
        build.hp += amount;
      } else {
        build.hp = build.maxHp;
        if (build.vampiric > 0) {
          build.shield = Math.min(build.maxHp * 0.4, build.shield + (amount - missing) * 0.5);
        }
      }
    }

    function triggerChainLightning(fromX: number, fromY: number, dmg: number, bounces: number) {
      const hit = new Set<number>();
      let cx = fromX;
      let cy = fromY;
      for (let b = 0; b < bounces; b++) {
        let best: Enemy | null = null;
        let bestD = 260;
        for (const e of enemies) {
          if (e.hp <= 0 || hit.has(e.id)) continue;
          const d = Math.hypot(e.x - cx, e.y - cy);
          if (d < bestD) { bestD = d; best = e; }
        }
        if (!best) break;
        hit.add(best.id);
        arcs.push({ x1: cx, y1: cy, x2: best.x, y2: best.y, life: 0.24, color: '#fde047' });
        damageEnemy(best, dmg, 'volt');
        if (build.tags.volt >= 4) {
          rings.push({ x: best.x, y: best.y, r: 8, maxR: 62 * build.areaMult, life: 1, color: '#facc15' });
          for (const other of enemies) {
            if (other.id !== best.id && other.hp > 0 && Math.hypot(other.x - best.x, other.y - best.y) < 62 * build.areaMult) {
              damageEnemy(other, dmg * 0.45, 'volt', true);
            }
          }
        }
        cx = best.x;
        cy = best.y;
      }
    }

    function damageEnemy(
      e: Enemy,
      rawDmg: number,
      element: 'normal' | 'pyro' | 'frost' | 'volt' | 'blade' | 'void' = 'normal',
      suppressCritProc = false
    ) {
      if (e.hp <= 0) return;

      let mult = build.dmgMult;
      if (element === 'frost' && build.frostfire && e.burnTimer > 0) {
        mult *= 1.65;
      }

      const critChance = build.critChance + (build.tags.crit >= 2 ? 0.15 : 0);
      const isCrit = Math.random() < critChance;
      let finalDmg = rawDmg * mult;
      if (isCrit) {
        const cm = build.critMult + (element === 'blade' && build.tags.blade >= 4 ? 0.6 : 0);
        finalDmg *= cm;
      }

      e.hp -= finalDmg;
      e.hitFlash = 0.1;

      if (element === 'pyro') {
        e.burnTimer = 3.2;
        e.burnDps = Math.max(e.burnDps, 12 * build.dmgMult * (build.tags.pyro >= 2 ? 1.6 : 1));
      } else if (element === 'frost') {
        e.chillTimer = 2.8;
      }

      if (isCrit) {
        addFloat(e.x, e.y, `${Math.round(finalDmg)}!`, '#facc15', true);
        if (!suppressCritProc && build.tags.crit >= 4 && critHealCd <= 0) {
          critHealCd = 0.85;
          healHero(2);
          const ang = Math.atan2(e.y - hero.y, e.x - hero.x);
          projectiles.push({
            x: hero.x, y: hero.y, vx: Math.cos(ang) * 520, vy: Math.sin(ang) * 520,
            r: 4, dmg: 16, life: 0.9, kind: 'bolt', color: '#f43f5e',
            pierce: 2, bounces: 0, hitIds: new Set(), age: 0, angle: ang
          });
        }
        if (build.vampiric > 0 && siphonCd <= 0) {
          siphonCd = 0.48;
          healHero(1.4 + 0.85 * build.vampiric);
        }
      } else if (Math.random() < 0.35 || e.boss) {
        const col = element === 'pyro' ? '#fb923c' : element === 'frost' ? '#38bdf8' : element === 'void' ? '#c084fc' : '#f8fafc';
        addFloat(e.x, e.y, `${Math.round(finalDmg)}`, col);
      }

      // Executioner's Mark / Void 4 execute
      const execThresh = Math.max(build.executeThreshold, element === 'void' && build.tags.void >= 4 ? 0.2 : 0);
      if (!e.boss && e.hp > 0 && execThresh > 0 && e.hp / e.maxHp <= execThresh) {
        e.hp = 0;
        addFloat(e.x, e.y, 'EXEC!', '#ef4444', true);
      }

      if (e.hp <= 0) {
        kills++;
        if (kills > bestKills) {
          bestKills = kills;
          try { localStorage.setItem('pocket-swarm-best', String(bestKills)); } catch { /* ignore */ }
        }
        if (build.vampiric > 0 && siphonCd <= 0) {
          siphonCd = 0.48;
          healHero(1.6 + 0.9 * build.vampiric);
        }
        spawnParticles(e.x, e.y, e.color, e.boss ? 22 : 6, e.boss ? 220 : 100);

        // Pyro 4 / Frostfire death explosion
        if ((build.tags.pyro >= 4 || build.frostfire) && e.burnTimer > 0) {
          const rad = 76 * build.areaMult;
          rings.push({ x: e.x, y: e.y, r: 10, maxR: rad, life: 1, color: '#fb923c' });
          for (const o of enemies) {
            if (o.id !== e.id && o.hp > 0 && Math.hypot(o.x - e.x, o.y - e.y) < rad) {
              damageEnemy(o, 28 * build.dmgMult, 'pyro', true);
            }
          }
        }
        // Frost 4 shatter into ice shards
        if (build.tags.frost >= 4 && e.chillTimer > 0) {
          for (let k = 0; k < 4; k++) {
            const a = (Math.PI * 2 * k) / 4 + Math.random() * 0.4;
            projectiles.push({
              x: e.x, y: e.y, vx: Math.cos(a) * 340, vy: Math.sin(a) * 340,
              r: 5, dmg: 18, life: 0.65, kind: 'frost', color: '#38bdf8',
              pierce: 1, bounces: 0, hitIds: new Set([e.id]), age: 0, angle: a
            });
          }
        }

        if (e.boss) {
          chests.push({ x: e.x, y: e.y, phase: 0 });
          hero.shake = 10;
          showBanner('★ BOSS DEFEATED — GRAB THE CHEST! ★');
          haptics.win();
          sound.win();
        } else {
          gems.push({
            x: e.x,
            y: e.y,
            val: e.xpVal,
            color: e.xpVal >= 6 ? '#c084fc' : '#34d399'
          });
        }
      }
    }

    // Input (touch joystick + keyboard)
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
        moveX = 0; moveY = 0;
      }
    }
    function onPointerUp(e: PointerEvent) {
      if (e.pointerId === joyId) {
        joyId = null; joyOrigin = null; joyCurrent = null; moveX = 0; moveY = 0;
      }
    }
    function onKeyDown(e: KeyboardEvent) { keys.add(e.key.toLowerCase()); }
    function onKeyUp(e: KeyboardEvent) { keys.delete(e.key.toLowerCase()); }

    function onVisibilityChange() {
      if (document.hidden && !gameOver && !draftState) {
        showBuildDrawer = true;
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange);
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    let timeAlive = 0;
    let spawnTimer = 0;
    let bossTimer = 42;
    let bossCount = 0;
    let shrineTimer = 20;

    // Weapon cooldowns
    const cd = { bolts: 0, lightning: 0, frost: 0, meteor: 0, void: 0, scythe: 0, missiles: 0 };
    let bladeAngle = 0;
    let lastTime = performance.now();
    let rafId = 0;

    const BOSS_NAMES = ['Crimson Ravager', 'Void Warden', 'Storm Titan', 'Apex Leviathan'];

    function spawnEnemy(isBoss = false) {
      const a = Math.random() * Math.PI * 2;
      const dist = Math.max(width, height) * 0.62 + 70;
      // Exponential late-game escalation so builds stay tense past 90s
      const scale = 1 + timeAlive / 34 + Math.pow(Math.max(0, timeAlive - 70) / 52, 1.75);
      const dmgScale = 1 + timeAlive / 95;
      const spdScale = Math.min(1.45, 1 + timeAlive / 360);
      if (isBoss) {
        const name = BOSS_NAMES[bossCount % BOSS_NAMES.length];
        bossCount++;
        showBanner(`⚠ ${name.toUpperCase()} APPROACHES!`);
        hero.shake = 7;
        enemies.push({
          id: nextEnemyId++,
          x: hero.x + Math.cos(a) * dist,
          y: hero.y + Math.sin(a) * dist,
          r: 26,
          hp: 340 * scale,
          maxHp: 340 * scale,
          speed: 88 * spdScale,
          color: '#ef4444',
          xpVal: 25,
          dmg: 26 * dmgScale,
          boss: true,
          shootCd: 3.2,
          bossName: name,
          burnTimer: 0, burnDps: 0, chillTimer: 0, hitFlash: 0
        });
        return;
      }
      const roll = Math.random();
      if (timeAlive >= 40 && roll > 0.88) {
        // Ranged Void Spitter — fires plasma orbs you must dodge!
        enemies.push({
          id: nextEnemyId++, x: hero.x + Math.cos(a) * dist, y: hero.y + Math.sin(a) * dist,
          r: 13, hp: 34 * scale, maxHp: 34 * scale, speed: 68 * spdScale,
          color: '#f43f5e', xpVal: 6, dmg: 14 * dmgScale, boss: false, ranged: true, shootCd: 2.2,
          burnTimer: 0, burnDps: 0, chillTimer: 0, hitFlash: 0
        });
      } else if (roll < 0.56) {
        enemies.push({
          id: nextEnemyId++, x: hero.x + Math.cos(a) * dist, y: hero.y + Math.sin(a) * dist,
          r: 11, hp: 22 * scale, maxHp: 22 * scale, speed: (76 + Math.random() * 18) * spdScale,
          color: '#38bdf8', xpVal: 2, dmg: 12 * dmgScale, boss: false, burnTimer: 0, burnDps: 0, chillTimer: 0, hitFlash: 0
        });
      } else if (roll < 0.82) {
        enemies.push({
          id: nextEnemyId++, x: hero.x + Math.cos(a) * dist, y: hero.y + Math.sin(a) * dist,
          r: 9, hp: 15 * scale, maxHp: 15 * scale, speed: (118 + Math.random() * 18) * spdScale,
          color: '#fb923c', xpVal: 3, dmg: 11 * dmgScale, boss: false, burnTimer: 0, burnDps: 0, chillTimer: 0, hitFlash: 0
        });
      } else {
        enemies.push({
          id: nextEnemyId++, x: hero.x + Math.cos(a) * dist, y: hero.y + Math.sin(a) * dist,
          r: 16, hp: 64 * scale, maxHp: 64 * scale, speed: 60 * spdScale,
          color: '#a855f7', xpVal: 7, dmg: 19 * dmgScale, boss: false, burnTimer: 0, burnDps: 0, chillTimer: 0, hitFlash: 0
        });
      }
    }

    function spawnShrine() {
      const a = Math.random() * Math.PI * 2;
      const d = 290 + Math.random() * 180;
      shrines.push({
        x: hero.x + Math.cos(a) * d,
        y: hero.y + Math.sin(a) * d,
        progress: 0,
        kind: Math.random() < 0.65 ? 'relic' : 'magnet'
      });
      showBanner('✦ ARENA SHRINE APPEARED — FOLLOW THE ARROW!');
    }

    function tick(now: number) {
      const dt = Math.min(0.04, (now - lastTime) / 1000);
      lastTime = now;

      const paused = gameOver || draftState !== null || showBuildDrawer;

      if (!paused) {
        timeAlive += dt;
        elapsedSec = Math.floor(timeAlive);
        if (siphonCd > 0) siphonCd -= dt;
        if (critHealCd > 0) critHealCd -= dt;
        if (hero.hurtFlash > 0) hero.hurtFlash -= dt;
        if (hero.shake > 0) hero.shake = Math.max(0, hero.shake - dt * 28);

        // Berserker fire-rate boost when low HP
        const hpRatio = build.hp / build.maxHp;
        const berserkMult = build.berserker ? 1 / (1 + (1 - hpRatio)) : 1;
        const effCd = build.cooldownMult * berserkMult;

        // Movement
        let vx = moveX;
        let vy = moveY;
        if (keys.has('w') || keys.has('arrowup')) vy -= 1;
        if (keys.has('s') || keys.has('arrowdown')) vy += 1;
        if (keys.has('a') || keys.has('arrowleft')) vx -= 1;
        if (keys.has('d') || keys.has('arrowright')) vx += 1;
        const mag = Math.hypot(vx, vy);
        if (mag > 1) { vx /= mag; vy /= mag; }
        const stepX = vx * build.speed * dt;
        const stepY = vy * build.speed * dt;
        hero.x += stepX;
        hero.y += stepY;

        // Static Stride relic: moving charges free lightning!
        if (build.staticStride) {
          hero.moveDist += Math.hypot(stepX, stepY);
          if (hero.moveDist >= 175 && enemies.length > 0) {
            hero.moveDist = 0;
            triggerChainLightning(hero.x, hero.y, 26, 3 + (build.tags.volt >= 2 ? 2 : 0));
          }
        }

        // Spawning enemies, bosses & shrines
        const spawnInterval = Math.max(0.14, 0.68 - timeAlive * 0.0045);
        spawnTimer -= dt;
        if (spawnTimer <= 0 && enemies.length < 110) {
          spawnTimer = spawnInterval;
          spawnEnemy(false);
        }
        bossTimer -= dt;
        if (bossTimer <= 0) {
          bossTimer = 45;
          spawnEnemy(true);
        }
        shrineTimer -= dt;
        if (shrineTimer <= 0 && shrines.length < 2) {
          shrineTimer = 32;
          spawnShrine();
        }

        const sortedEnemies = enemies
          .filter((e) => e.hp > 0)
          .sort((a, b) => Math.hypot(a.x - hero.x, a.y - hero.y) - Math.hypot(b.x - hero.x, b.y - hero.y));

        // 1. Plasma Bolts -> Railgun Barrage
        if (build.weapons.bolts > 0) {
          cd.bolts -= dt;
          if (cd.bolts <= 0 && sortedEnemies.length > 0) {
            const lv = build.weapons.bolts;
            const evo = lv >= 5;
            cd.bolts = Math.max(0.16, (0.58 - lv * 0.06) * effCd);
            const count = lv + build.bonusProjectiles;
            for (let i = 0; i < count; i++) {
              const target = sortedEnemies[i % sortedEnemies.length];
              const ang = Math.atan2(target.y - hero.y, target.x - hero.x) + (i >= sortedEnemies.length ? (Math.random() - 0.5) * 0.25 : 0);
              projectiles.push({
                x: hero.x, y: hero.y,
                vx: Math.cos(ang) * (evo ? 660 : 440),
                vy: Math.sin(ang) * (evo ? 660 : 440),
                r: evo ? 6 : 4.5,
                dmg: (evo ? 32 : 14 + lv * 5),
                life: 1.3,
                kind: evo ? 'rail' : 'bolt',
                color: evo ? '#facc15' : '#fef08a',
                pierce: evo ? 5 : 1,
                bounces: build.ricochetBounces,
                hitIds: new Set(),
                age: 0,
                angle: ang
              });
            }
          }
        }

        // 2. Orbiting Sawblades -> Phantom Chakrams
        if (build.weapons.blades > 0) {
          const lv = build.weapons.blades;
          const evo = lv >= 5;
          const spinBoost = build.tags.blade >= 2 ? 1.35 : 1;
          bladeAngle += (2.9 + lv * 0.35) * spinBoost * dt;
          const count = lv + 1 + (evo ? 2 : 0);
          const orbit = (56 + lv * 7) * build.areaMult;
          const bladeR = (evo ? 13 : 9) * build.areaMult;
          for (let b = 0; b < count; b++) {
            const ba = bladeAngle + (Math.PI * 2 * b) / count;
            const bx = hero.x + Math.cos(ba) * orbit;
            const by = hero.y + Math.sin(ba) * orbit;
            for (const e of sortedEnemies) {
              if (Math.hypot(e.x - bx, e.y - by) < e.r + bladeR) {
                damageEnemy(e, (evo ? 78 : 34 + lv * 11) * dt * 5, 'blade');
              }
            }
          }
        }

        // 3. Chain Lightning -> Thunderstorm
        if (build.weapons.lightning > 0) {
          cd.lightning -= dt;
          if (cd.lightning <= 0 && sortedEnemies.length > 0) {
            const lv = build.weapons.lightning;
            const evo = lv >= 5;
            cd.lightning = Math.max(0.45, (1.6 - lv * 0.16) * effCd);
            const bounces = lv + 2 + (evo ? 3 : 0) + (build.tags.volt >= 2 ? 2 : 0);
            triggerChainLightning(hero.x, hero.y, evo ? 56 : 26 + lv * 10, bounces);
            sound.chime();
          }
        }

        // 4. Cryo Shards -> Blizzard Nova
        if (build.weapons.frost > 0) {
          cd.frost -= dt;
          if (cd.frost <= 0) {
            const lv = build.weapons.frost;
            const evo = lv >= 5;
            cd.frost = Math.max(0.55, (1.45 - lv * 0.14) * effCd);
            const count = (evo ? 12 : lv + 2) + build.bonusProjectiles;
            const baseAng = sortedEnemies[0] ? Math.atan2(sortedEnemies[0].y - hero.y, sortedEnemies[0].x - hero.x) : 0;
            for (let i = 0; i < count; i++) {
              const ang = evo ? (Math.PI * 2 * i) / count : baseAng + (i - (count - 1) / 2) * 0.22;
              projectiles.push({
                x: hero.x, y: hero.y,
                vx: Math.cos(ang) * 380, vy: Math.sin(ang) * 380,
                r: 6, dmg: evo ? 38 : 16 + lv * 6, life: 1.15,
                kind: 'frost', color: '#38bdf8',
                pierce: evo ? 4 : 2, bounces: build.ricochetBounces,
                hitIds: new Set(), age: 0, angle: ang
              });
            }
          }
        }

        // 5. Meteor Barrage -> Inferno Cataclysm
        if (build.weapons.meteor > 0) {
          cd.meteor -= dt;
          if (cd.meteor <= 0 && sortedEnemies.length > 0) {
            const lv = build.weapons.meteor;
            const evo = lv >= 5;
            cd.meteor = Math.max(0.95, (2.3 - lv * 0.2) * effCd);
            const drops = (evo ? 3 : Math.min(2, 1 + Math.floor(lv / 3))) + Math.floor(build.bonusProjectiles / 2);
            for (let d = 0; d < drops; d++) {
              const target = sortedEnemies[Math.min(sortedEnemies.length - 1, Math.floor(Math.random() * Math.min(8, sortedEnemies.length)))];
              const rad = (evo ? 96 : 58 + lv * 7) * build.areaMult;
              rings.push({ x: target.x, y: target.y, r: 8, maxR: rad, life: 1, color: '#fb923c' });
              pools.push({ x: target.x, y: target.y, r: rad * 0.78, life: evo ? 4.5 : 3.2, dmg: (evo ? 34 : 14 + lv * 5) });
              spawnParticles(target.x, target.y, '#fb923c', 12, 150);
              hero.shake = Math.max(hero.shake, 4);
              for (const e of sortedEnemies) {
                if (Math.hypot(e.x - target.x, e.y - target.y) < rad) {
                  damageEnemy(e, evo ? 72 : 30 + lv * 10, 'pyro');
                }
              }
            }
            haptics.drop();
          }
        }

        // 6. Void Singularity -> Event Horizon
        if (build.weapons.void > 0) {
          cd.void -= dt;
          if (cd.void <= 0 && sortedEnemies.length > 0) {
            const lv = build.weapons.void;
            const evo = lv >= 5;
            cd.void = Math.max(1.8, (3.6 - lv * 0.28) * effCd);
            const target = sortedEnemies[Math.min(sortedEnemies.length - 1, 3)];
            const rad = (evo ? 135 : 82 + lv * 10) * build.areaMult * (build.tags.void >= 2 ? 1.3 : 1);
            wells.push({ x: target.x, y: target.y, r: rad, life: evo ? 4.2 : 3.0, dmg: evo ? 44 : 18 + lv * 6 });
          }
        }

        // 7. Boomerang Scythe -> Reaper Vortex
        if (build.weapons.scythe > 0) {
          cd.scythe -= dt;
          if (cd.scythe <= 0) {
            const lv = build.weapons.scythe;
            const evo = lv >= 5;
            cd.scythe = Math.max(0.75, (1.8 - lv * 0.16) * effCd);
            const count = Math.min(4, 1 + Math.floor(lv / 2)) + build.bonusProjectiles;
            const baseAng = sortedEnemies[0] ? Math.atan2(sortedEnemies[0].y - hero.y, sortedEnemies[0].x - hero.x) : Math.random() * Math.PI * 2;
            for (let i = 0; i < count; i++) {
              const ang = baseAng + (i * Math.PI * 2) / count;
              projectiles.push({
                x: hero.x, y: hero.y,
                vx: Math.cos(ang) * 340, vy: Math.sin(ang) * 340,
                r: (evo ? 16 : 11) * build.areaMult,
                dmg: evo ? 62 : 24 + lv * 8,
                life: 1.75,
                kind: 'scythe',
                color: evo ? '#f43f5e' : '#e2e8f0',
                pierce: 99,
                bounces: 0,
                hitIds: new Set(),
                age: 0,
                angle: ang
              });
            }
          }
        }

        // 8. Homing Missiles -> Swarm Salvo
        if (build.weapons.missiles > 0) {
          cd.missiles -= dt;
          if (cd.missiles <= 0 && sortedEnemies.length > 0) {
            const lv = build.weapons.missiles;
            const evo = lv >= 5;
            cd.missiles = Math.max(0.65, (1.65 - lv * 0.16) * effCd);
            const count = (evo ? 5 : 1 + Math.floor(lv / 2)) + build.bonusProjectiles;
            for (let i = 0; i < count; i++) {
              const ang = Math.random() * Math.PI * 2;
              projectiles.push({
                x: hero.x, y: hero.y,
                vx: Math.cos(ang) * 240, vy: Math.sin(ang) * 240,
                r: 6, dmg: evo ? 54 : 24 + lv * 8, life: 2.2,
                kind: 'missile', color: '#f97316',
                pierce: 1, bounces: 0, hitIds: new Set(), age: 0, angle: ang
              });
            }
          }
        }

        // Update Lava Pools
        for (let i = pools.length - 1; i >= 0; i--) {
          const p = pools[i];
          p.life -= dt;
          for (const e of sortedEnemies) {
            if (Math.hypot(e.x - p.x, e.y - p.y) < p.r) {
              damageEnemy(e, p.dmg * dt * 2.4, 'pyro', true);
            }
          }
          if (p.life <= 0) pools.splice(i, 1);
        }

        // Update Void Wells (physically pull enemies inward!)
        for (let i = wells.length - 1; i >= 0; i--) {
          const w = wells[i];
          w.life -= dt;
          for (const e of sortedEnemies) {
            const dx = w.x - e.x;
            const dy = w.y - e.y;
            const d = Math.hypot(dx, dy);
            if (d < w.r && d > 4) {
              const pull = (e.boss ? 45 : 155) * (build.tags.void >= 2 ? 1.35 : 1);
              e.x += (dx / d) * pull * dt;
              e.y += (dy / d) * pull * dt;
              damageEnemy(e, w.dmg * dt * 2.2, 'void', true);
            }
          }
          if (w.life <= 0) wells.splice(i, 1);
        }

        // Update Projectiles
        for (let i = projectiles.length - 1; i >= 0; i--) {
          const pr = projectiles[i];
          pr.age += dt;
          pr.life -= dt;

          if (pr.kind === 'scythe') {
            pr.angle += 12 * dt;
            if (pr.age > 0.55) {
              // Curve back toward hero!
              const dx = hero.x - pr.x;
              const dy = hero.y - pr.y;
              const d = Math.hypot(dx, dy) || 1;
              pr.vx += (dx / d) * 900 * dt;
              pr.vy += (dy / d) * 900 * dt;
              if (pr.age > 0.85 && pr.hitIds.size > 0) pr.hitIds.clear();
            }
          } else if (pr.kind === 'missile' && sortedEnemies.length > 0) {
            const target = sortedEnemies[0];
            const desired = Math.atan2(target.y - pr.y, target.x - pr.x);
            pr.vx += Math.cos(desired) * 680 * dt;
            pr.vy += Math.sin(desired) * 680 * dt;
            const sp = Math.hypot(pr.vx, pr.vy);
            if (sp > 390) { pr.vx = (pr.vx / sp) * 390; pr.vy = (pr.vy / sp) * 390; }
            pr.angle = Math.atan2(pr.vy, pr.vx);
          }

          pr.x += pr.vx * dt;
          pr.y += pr.vy * dt;

          let remove = pr.life <= 0;
          for (const e of sortedEnemies) {
            if (e.hp <= 0 || pr.hitIds.has(e.id)) continue;
            if (Math.hypot(e.x - pr.x, e.y - pr.y) < e.r + pr.r) {
              pr.hitIds.add(e.id);
              const el = pr.kind === 'frost' ? 'frost' : pr.kind === 'missile' ? 'pyro' : pr.kind === 'scythe' ? 'blade' : 'volt';
              damageEnemy(e, pr.dmg, el);
              if (pr.kind === 'missile') {
                const rad = 48 * build.areaMult;
                rings.push({ x: pr.x, y: pr.y, r: 6, maxR: rad, life: 1, color: '#f97316' });
                for (const o of sortedEnemies) {
                  if (o.id !== e.id && Math.hypot(o.x - pr.x, o.y - pr.y) < rad) damageEnemy(o, pr.dmg * 0.6, 'pyro', true);
                }
              }
              pr.pierce--;
              if (pr.pierce <= 0) {
                if (pr.bounces > 0) {
                  pr.bounces--;
                  pr.pierce = 1;
                  const nextTarget = sortedEnemies.find((o) => o.hp > 0 && !pr.hitIds.has(o.id) && Math.hypot(o.x - pr.x, o.y - pr.y) < 220);
                  if (nextTarget) {
                    const ang = Math.atan2(nextTarget.y - pr.y, nextTarget.x - pr.x);
                    const sp = Math.hypot(pr.vx, pr.vy);
                    pr.vx = Math.cos(ang) * sp;
                    pr.vy = Math.sin(ang) * sp;
                  } else {
                    remove = true;
                  }
                } else {
                  remove = true;
                }
                break;
              }
            }
          }
          if (remove) projectiles.splice(i, 1);
        }

        // Update Enemies & Boss HUD
        let activeBoss: Enemy | null = null;
        for (let i = enemies.length - 1; i >= 0; i--) {
          const e = enemies[i];
          if (e.hp <= 0) {
            enemies.splice(i, 1);
            continue;
          }
          if (e.boss) activeBoss = e;
          if (e.hitFlash > 0) e.hitFlash -= dt;
          if (e.burnTimer > 0) {
            e.burnTimer -= dt;
            damageEnemy(e, e.burnDps * dt, 'pyro', true);
            if (e.hp <= 0) { enemies.splice(i, 1); continue; }
          }
          if (e.chillTimer > 0) e.chillTimer -= dt;

          const slowFactor = e.chillTimer > 0 ? (build.tags.frost >= 2 ? 0.55 : 0.72) : 1;
          const dx = hero.x - e.x;
          const dy = hero.y - e.y;
          const d = Math.hypot(dx, dy);
          if (d > 1) {
            e.x += (dx / d) * e.speed * slowFactor * dt;
            e.y += (dy / d) * e.speed * slowFactor * dt;
          }
          // Boss & Ranged Spitter plasma bullets
          if ((e.boss || e.ranged) && e.shootCd !== undefined && d < 420) {
            e.shootCd -= dt;
            if (e.shootCd <= 0) {
              if (e.boss) {
                e.shootCd = 3.5;
                const bolts = 8;
                const baseA = Math.atan2(dy, dx);
                for (let k = 0; k < bolts; k++) {
                  const ba = baseA + (Math.PI * 2 * k) / bolts;
                  enemyBullets.push({ x: e.x, y: e.y, vx: Math.cos(ba) * 195, vy: Math.sin(ba) * 195, r: 6, dmg: e.dmg * 0.55, life: 3.0 });
                }
              } else {
                e.shootCd = 2.8;
                const ba = Math.atan2(dy, dx);
                enemyBullets.push({ x: e.x, y: e.y, vx: Math.cos(ba) * 215, vy: Math.sin(ba) * 215, r: 5, dmg: e.dmg * 0.75, life: 2.6 });
              }
            }
          }
          if (d < e.r + 14) {
            const rawHit = e.dmg * dt * 2.1 * (1 - build.armor);
            if (build.shield > 0) {
              const absorbed = Math.min(build.shield, rawHit);
              build.shield -= absorbed;
              build.hp -= rawHit - absorbed;
            } else {
              build.hp -= rawHit;
            }
            if (hero.hurtFlash <= 0 && build.thornsNova) {
              rings.push({ x: hero.x, y: hero.y, r: 12, maxR: 95, life: 1, color: '#38bdf8' });
              for (const o of sortedEnemies) {
                const od = Math.hypot(o.x - hero.x, o.y - hero.y);
                if (od < 95 && od > 1) { o.x += ((o.x - hero.x) / od) * 32; o.y += ((o.y - hero.y) / od) * 32; }
              }
            }
            hero.hurtFlash = 0.14;
            if (build.hp <= 0) {
              build.hp = 0;
              gameOver = true;
              haptics.illegal();
              sound.illegal();
              onScoreRecord?.(kills, timeAlive >= 120);
              break;
            }
          }
        }
        bossInfo = activeBoss
          ? { name: activeBoss.bossName ?? 'Boss', hpPct: Math.max(0, Math.round((activeBoss.hp / activeBoss.maxHp) * 100)) }
          : null;

        // Collect Boss Chests
        for (let i = chests.length - 1; i >= 0; i--) {
          const ch = chests[i];
          ch.phase += dt * 4;
          if (Math.hypot(ch.x - hero.x, ch.y - hero.y) < 30) {
            chests.splice(i, 1);
            build.rerolls += 1;
            healHero(build.maxHp * 0.4);
            haptics.win();
            sound.win();
            draftState = {
              title: 'BOSS TREASURE CHEST',
              cards: drawUpgradeCards(build, true),
              highRarity: true
            };
          }
        }

        // Charge Arena Shrines
        for (let i = shrines.length - 1; i >= 0; i--) {
          const sh = shrines[i];
          if (Math.hypot(sh.x - hero.x, sh.y - hero.y) < 46) {
            sh.progress += dt / 1.8;
            if (sh.progress >= 1) {
              shrines.splice(i, 1);
              haptics.win();
              sound.win();
              if (sh.kind === 'magnet') {
                for (const g of gems) g.magnetAll = true;
                showBanner('🧲 MAP-WIDE XP VACUUM ACTIVATED!');
              } else {
                draftState = {
                  title: 'ANCIENT SHRINE BLESSING',
                  cards: drawUpgradeCards(build, true),
                  highRarity: true
                };
              }
            }
          }
        }

        // XP Gems
        for (let i = gems.length - 1; i >= 0; i--) {
          const g = gems[i];
          const dx = hero.x - g.x;
          const dy = hero.y - g.y;
          const d = Math.hypot(dx, dy);
          if (d < 22) {
            hero.xp += g.val * build.xpMult;
            gems.splice(i, 1);
            if (hero.xp >= hero.xpNext) {
              hero.xp -= hero.xpNext;
              level++;
              hero.xpNext = Math.floor(hero.xpNext * 1.36 + 8);
              haptics.win();
              sound.win();
              draftState = {
                title: `LEVEL ${level} — PULL A CARD`,
                cards: drawUpgradeCards(build, level % 5 === 0),
                highRarity: level % 5 === 0
              };
            }
            xpPct = Math.min(100, Math.round((hero.xp / hero.xpNext) * 100));
          } else if (g.magnetAll || d < build.magnetR) {
            const pullSpeed = g.magnetAll ? 580 : 370;
            g.x += (dx / d) * pullSpeed * dt;
            g.y += (dy / d) * pullSpeed * dt;
          }
        }

        // Update Enemy Plasma Bullets
        for (let i = enemyBullets.length - 1; i >= 0; i--) {
          const eb = enemyBullets[i];
          eb.x += eb.vx * dt;
          eb.y += eb.vy * dt;
          eb.life -= dt;
          if (eb.life <= 0) { enemyBullets.splice(i, 1); continue; }
          if (Math.hypot(eb.x - hero.x, eb.y - hero.y) < eb.r + 13) {
            enemyBullets.splice(i, 1);
            const dmgTaken = eb.dmg * (1 - build.armor);
            if (build.shield > 0) {
              const abs = Math.min(build.shield, dmgTaken);
              build.shield -= abs;
              build.hp -= dmgTaken - abs;
            } else {
              build.hp -= dmgTaken;
            }
            hero.hurtFlash = 0.16;
            haptics.tap();
            if (build.hp <= 0) {
              build.hp = 0;
              gameOver = true;
              haptics.illegal();
              sound.illegal();
              onScoreRecord?.(kills, timeAlive >= 120);
              break;
            }
          }
        }

        for (let i = arcs.length - 1; i >= 0; i--) { arcs[i].life -= dt; if (arcs[i].life <= 0) arcs.splice(i, 1); }
        for (let i = rings.length - 1; i >= 0; i--) {
          rings[i].r += (rings[i].maxR - rings[i].r) * 0.24;
          rings[i].life -= dt * 3.2;
          if (rings[i].life <= 0) rings.splice(i, 1);
        }
        for (let i = particles.length - 1; i >= 0; i--) {
          particles[i].x += particles[i].vx * dt;
          particles[i].y += particles[i].vy * dt;
          particles[i].life -= dt * 2.8;
          if (particles[i].life <= 0) particles.splice(i, 1);
        }
        for (let i = floatTexts.length - 1; i >= 0; i--) {
          floatTexts[i].y -= 28 * dt;
          floatTexts[i].life -= dt * 1.6;
          if (floatTexts[i].life <= 0) floatTexts.splice(i, 1);
        }
      }

      // ================= RENDER =================
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx!.fillStyle = '#060812';
      ctx!.fillRect(0, 0, width, height);

      const shakeX = hero.shake > 0 ? (Math.random() - 0.5) * hero.shake : 0;
      const shakeY = hero.shake > 0 ? (Math.random() - 0.5) * hero.shake : 0;

      ctx!.save();
      ctx!.translate(width / 2 - hero.x + shakeX, height / 2 - hero.y + shakeY);

      // Arena grid
      const step = 64;
      const sx = Math.floor((hero.x - width / 2) / step) * step;
      const ex = hero.x + width / 2 + step;
      const sy = Math.floor((hero.y - height / 2) / step) * step;
      const ey = hero.y + height / 2 + step;
      ctx!.strokeStyle = 'rgba(139, 92, 246, 0.08)';
      ctx!.lineWidth = 1;
      ctx!.beginPath();
      for (let x = sx; x <= ex; x += step) { ctx!.moveTo(x, sy); ctx!.lineTo(x, ey); }
      for (let y = sy; y <= ey; y += step) { ctx!.moveTo(sx, y); ctx!.lineTo(ex, y); }
      ctx!.stroke();

      // Lava Pools
      for (const p of pools) {
        ctx!.fillStyle = `rgba(234, 88, 12, ${Math.min(0.42, p.life * 0.2)})`;
        ctx!.beginPath();
        ctx!.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx!.fill();
      }

      // Void Wells
      for (const w of wells) {
        ctx!.fillStyle = 'rgba(88, 28, 135, 0.35)';
        ctx!.strokeStyle = 'rgba(192, 132, 252, 0.75)';
        ctx!.lineWidth = 2.5;
        ctx!.beginPath();
        ctx!.arc(w.x, w.y, w.r, 0, Math.PI * 2);
        ctx!.fill();
        ctx!.stroke();
        ctx!.fillStyle = '#000000';
        ctx!.beginPath();
        ctx!.arc(w.x, w.y, w.r * 0.25, 0, Math.PI * 2);
        ctx!.fill();
      }

      // Arena Shrines
      for (const sh of shrines) {
        ctx!.strokeStyle = sh.kind === 'magnet' ? '#38bdf8' : '#facc15';
        ctx!.lineWidth = 3;
        ctx!.beginPath();
        ctx!.arc(sh.x, sh.y, 44, 0, Math.PI * 2);
        ctx!.stroke();
        if (sh.progress > 0) {
          ctx!.fillStyle = sh.kind === 'magnet' ? 'rgba(56,189,248,0.28)' : 'rgba(250,204,21,0.28)';
          ctx!.beginPath();
          ctx!.arc(sh.x, sh.y, 44 * sh.progress, 0, Math.PI * 2);
          ctx!.fill();
        }
        ctx!.fillStyle = '#ffffff';
        ctx!.font = '800 18px sans-serif';
        ctx!.textAlign = 'center';
        ctx!.textBaseline = 'middle';
        ctx!.fillText(sh.kind === 'magnet' ? '🧲' : '✦', sh.x, sh.y);
      }

      // Boss Treasure Chests
      for (const ch of chests) {
        const bob = Math.sin(ch.phase) * 3;
        ctx!.fillStyle = '#facc15';
        ctx!.beginPath();
        ctx!.roundRect(ch.x - 14, ch.y - 11 + bob, 28, 22, 5);
        ctx!.fill();
        ctx!.strokeStyle = '#ffffff';
        ctx!.lineWidth = 2;
        ctx!.stroke();
      }

      // Shockwave rings
      for (const ring of rings) {
        ctx!.strokeStyle = ring.color;
        ctx!.globalAlpha = Math.max(0, ring.life);
        ctx!.lineWidth = 4;
        ctx!.beginPath();
        ctx!.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
        ctx!.stroke();
      }
      ctx!.globalAlpha = 1;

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
        ctx!.fillStyle = e.hitFlash > 0 ? '#ffffff' : e.chillTimer > 0 ? '#38bdf8' : e.color;
        ctx!.beginPath();
        ctx!.arc(e.x, e.y, e.r, 0, Math.PI * 2);
        ctx!.fill();
        if (e.burnTimer > 0) {
          ctx!.strokeStyle = '#fb923c';
          ctx!.lineWidth = 2.5;
          ctx!.stroke();
        } else if (e.boss) {
          ctx!.strokeStyle = '#fef08a';
          ctx!.lineWidth = 3.5;
          ctx!.stroke();
        }
      }

      // Enemy Plasma Bullets
      for (const eb of enemyBullets) {
        ctx!.fillStyle = '#f43f5e';
        ctx!.beginPath();
        ctx!.arc(eb.x, eb.y, eb.r, 0, Math.PI * 2);
        ctx!.fill();
        ctx!.strokeStyle = '#fecdd3';
        ctx!.lineWidth = 2;
        ctx!.stroke();
      }

      // Projectiles
      for (const pr of projectiles) {
        ctx!.fillStyle = pr.color;
        if (pr.kind === 'scythe') {
          ctx!.save();
          ctx!.translate(pr.x, pr.y);
          ctx!.rotate(pr.angle);
          ctx!.strokeStyle = pr.color;
          ctx!.lineWidth = 3.5;
          ctx!.beginPath();
          ctx!.arc(0, 0, pr.r, 0, Math.PI * 1.35);
          ctx!.stroke();
          ctx!.restore();
        } else if (pr.kind === 'rail') {
          ctx!.strokeStyle = '#facc15';
          ctx!.lineWidth = 4;
          ctx!.beginPath();
          ctx!.moveTo(pr.x, pr.y);
          ctx!.lineTo(pr.x - pr.vx * 0.035, pr.y - pr.vy * 0.035);
          ctx!.stroke();
        } else {
          ctx!.beginPath();
          ctx!.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2);
          ctx!.fill();
        }
      }

      // Lightning arcs
      for (const a of arcs) {
        ctx!.strokeStyle = a.color;
        ctx!.lineWidth = 3;
        ctx!.beginPath();
        ctx!.moveTo(a.x1, a.y1);
        ctx!.lineTo((a.x1 + a.x2) / 2 + (Math.random() - 0.5) * 20, (a.y1 + a.y2) / 2 + (Math.random() - 0.5) * 20);
        ctx!.lineTo(a.x2, a.y2);
        ctx!.stroke();
      }

      // Orbiting Sawblades
      if (build.weapons.blades > 0) {
        const lv = build.weapons.blades;
        const evo = lv >= 5;
        const count = lv + 1 + (evo ? 2 : 0);
        const orbit = (56 + lv * 7) * build.areaMult;
        const bladeR = (evo ? 13 : 9) * build.areaMult;
        for (let b = 0; b < count; b++) {
          const ba = bladeAngle + (Math.PI * 2 * b) / count;
          const bx = hero.x + Math.cos(ba) * orbit;
          const by = hero.y + Math.sin(ba) * orbit;
          ctx!.fillStyle = evo ? '#f43f5e' : '#22d3ee';
          ctx!.beginPath();
          ctx!.arc(bx, by, bladeR, 0, Math.PI * 2);
          ctx!.fill();
          ctx!.strokeStyle = '#ffffff';
          ctx!.lineWidth = 2;
          ctx!.stroke();
        }
      }

      // Particles
      for (const pt of particles) {
        ctx!.globalAlpha = Math.max(0, pt.life);
        ctx!.fillStyle = pt.color;
        ctx!.beginPath();
        ctx!.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx!.fill();
      }
      ctx!.globalAlpha = 1;

      // Hero + Overshield + HP Bar
      if (build.shield > 0) {
        ctx!.strokeStyle = 'rgba(56, 189, 248, 0.75)';
        ctx!.lineWidth = 3;
        ctx!.beginPath();
        ctx!.arc(hero.x, hero.y, 19, 0, Math.PI * 2);
        ctx!.stroke();
      }
      ctx!.fillStyle = hero.hurtFlash > 0 ? '#ef4444' : '#ffffff';
      ctx!.beginPath();
      ctx!.arc(hero.x, hero.y, 14, 0, Math.PI * 2);
      ctx!.fill();
      ctx!.strokeStyle = '#38bdf8';
      ctx!.lineWidth = 3.5;
      ctx!.stroke();

      const bw = 40;
      ctx!.fillStyle = 'rgba(0,0,0,0.7)';
      ctx!.fillRect(hero.x - bw / 2, hero.y + 21, bw, 5);
      ctx!.fillStyle = build.hp / build.maxHp > 0.35 ? '#22c55e' : '#ef4444';
      ctx!.fillRect(hero.x - bw / 2, hero.y + 21, bw * Math.max(0, build.hp / build.maxHp), 5);

      // Floating damage numbers
      ctx!.textAlign = 'center';
      for (const ft of floatTexts) {
        ctx!.globalAlpha = Math.max(0, ft.life);
        ctx!.fillStyle = ft.color;
        ctx!.font = `${ft.big ? '900 15px' : '700 12px'} -apple-system, sans-serif`;
        ctx!.fillText(ft.text, ft.x, ft.y);
      }
      ctx!.globalAlpha = 1;

      ctx!.restore();

      // Off-screen Shrine/Chest edge beacon arrow
      const beaconTarget = chests[0] ?? shrines[0];
      if (beaconTarget) {
        const dx = beaconTarget.x - hero.x;
        const dy = beaconTarget.y - hero.y;
        if (Math.abs(dx) > width * 0.45 || Math.abs(dy) > height * 0.45) {
          const ang = Math.atan2(dy, dx);
          const exPos = width / 2 + Math.cos(ang) * (Math.min(width, height) * 0.42);
          const eyPos = height / 2 + Math.sin(ang) * (Math.min(width, height) * 0.42);
          ctx!.fillStyle = '#facc15';
          ctx!.beginPath();
          ctx!.arc(exPos, eyPos, 10, 0, Math.PI * 2);
          ctx!.fill();
          ctx!.fillStyle = '#0f172a';
          ctx!.font = '900 12px sans-serif';
          ctx!.textAlign = 'center';
          ctx!.textBaseline = 'middle';
          ctx!.fillText('★', exPos, eyPos);
        }
      }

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
      document.removeEventListener('visibilitychange', onVisibilityChange);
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
  {#if !selectedClassId}
    <div class="class-select">
      <div class="cs-head">
        <div class="cs-eyebrow">ROGUELIKE DECKBUILD SURVIVOR</div>
        <h2>Choose Your Loadout</h2>
        <p>Pull random rarity cards, stack synergies (2/4), and evolve weapons at Lv.5</p>
      </div>
      <div class="class-grid">
        {#each STARTING_CLASSES as cls (cls.id)}
          <button class="class-card" style:--cls-col={cls.color} onclick={() => startRun(cls.id)}>
            <span class="cls-icon">{cls.icon}</span>
            <div class="cls-info">
              <strong>{cls.name}</strong>
              <span>{cls.tagline}</span>
            </div>
          </button>
        {/each}
      </div>
      <button class="pill-btn primary" onclick={() => startRun('random')}>🎲 Random Loadout</button>
    </div>
  {:else}
    <canvas class="swarm-canvas" bind:this={canvas}></canvas>

    <div class="xp-bar-track">
      <div class="xp-bar-fill" style:width={`${xpPct}%`}></div>
    </div>

    <div class="swarm-hud">
      <button class="s-pill build-btn" onclick={() => (showBuildDrawer = !showBuildDrawer)}>
        ⏸ Build ({build.cards.length})
      </button>
      <div class="s-pill">Lv.{level} · {formatSec(elapsedSec)}</div>
      <div class="s-pill">☠ {kills}</div>
      <div class="s-pill muted">Best {bestKills}</div>
    </div>

    {#if activeSynergies.length > 0}
      <div class="syn-strip">
        {#each activeSynergies.slice(0, 5) as s (s.meta.tag)}
          <span
            class={['syn-chip', s.count >= 2 && 'tier1', s.count >= 4 && 'tier2']}
            style:--sc={s.meta.color}
          >
            {s.meta.icon} {s.count}
          </span>
        {/each}
      </div>
    {/if}

    {#if bossInfo}
      <div class="boss-bar">
        <div class="boss-name">⚠ {bossInfo.name}</div>
        <div class="boss-track">
          <div class="boss-fill" style:width={`${bossInfo.hpPct}%`}></div>
        </div>
      </div>
    {/if}

    {#if activeBanner}
      <div class="event-banner">{activeBanner}</div>
    {/if}

    {#if draftState}
      <div class="overlay-box">
        <div class="upgrade-sheet">
          <div class="up-eyebrow">{draftState.title}</div>
          <div class="up-list">
            {#each draftState.cards as card (card.id)}
              <button
                class={['up-card', `rar-${card.rarity}`]}
                style:--rar-col={RARITY_COLOR[card.rarity]}
                onclick={() => pickCard(card)}
              >
                <span class="up-icon">{card.icon}</span>
                <div class="up-body">
                  <div class="up-top-row">
                    <strong>{card.title}</strong>
                    <div style="display:flex;gap:4px;align-items:center;">
                      {#if (build.cards.find((c) => c.id === card.id)?.count ?? 0) > 0}
                        <span class="stack-tag">×{(build.cards.find((c) => c.id === card.id)?.count ?? 0) + 1} STACKS</span>
                      {/if}
                      <span class="rar-tag">{card.rarity.toUpperCase()}</span>
                    </div>
                  </div>
                  <span class="up-desc">{card.desc}</span>
                  <div class="tag-row">
                    {#each card.tags as t (t)}
                      <span class="mini-tag" style:color={SYNERGIES[t].color}>
                        {SYNERGIES[t].icon} {SYNERGIES[t].name} ({build.tags[t] + 1})
                      </span>
                    {/each}
                  </div>
                </div>
              </button>
            {/each}
          </div>
          {#if build.rerolls > 0}
            <button class="pill-btn" onclick={rerollDraft}>
              🎲 Reroll Cards ({build.rerolls} left)
            </button>
          {/if}
        </div>
      </div>
    {/if}

    {#if showBuildDrawer}
      <div class="overlay-box" onclick={() => (showBuildDrawer = false)} role="presentation">
        <div class="upgrade-sheet" onclick={(e) => e.stopPropagation()} role="dialog" tabindex="-1" aria-label="Build Inspector">
          <div class="up-eyebrow">PAUSED · ACTIVE BUILD</div>
          <div class="stat-summary">
            <span>DMG {Math.round(build.dmgMult * 100)}%</span>
            <span>CRIT {Math.round(build.critChance * 100)}%</span>
            <span>CD {Math.round(build.cooldownMult * 100)}%</span>
            <span>ARM {Math.round(build.armor * 100)}%</span>
            <span>+PROJ {build.bonusProjectiles}</span>
            <span>HP {Math.ceil(build.hp)}/{build.maxHp}</span>
          </div>
          {#if build.cards.length > 0}
            <div class="cards-stack-list">
              {#each build.cards as c (c.id)}
                <span class="card-stack-chip" style:border-color={RARITY_COLOR[c.rarity]}>
                  {c.icon} {c.title}{#if c.count > 1} <strong>×{c.count}</strong>{/if}
                </span>
              {/each}
            </div>
          {/if}
          <div class="syn-list">
            {#each activeSynergies as s (s.meta.tag)}
              <div class="syn-detail">
                <strong style:color={s.meta.color}>{s.meta.icon} {s.meta.name} ({s.count})</strong>
                <span>{s.count >= 4 ? `★ ${s.meta.tier4Desc}` : s.count >= 2 ? `✓ ${s.meta.tier2Desc}` : `Need 2 for: ${s.meta.tier2Desc}`}</span>
              </div>
            {/each}
          </div>
          <div style="display:flex;gap:8px;">
            <button class="pill-btn" style="flex:1" onclick={backToClassSelect}>Classes</button>
            <button class="pill-btn" style="flex:1" onclick={() => startRun(selectedClassId!)}>Restart</button>
            <button class="pill-btn primary" style="flex:1.4" onclick={() => (showBuildDrawer = false)}>▶ Resume</button>
          </div>
        </div>
      </div>
    {/if}

    {#if gameOver}
      <div class="overlay-box">
        <div class="gameover-card">
          <h2>Run Ended</h2>
          <p class="go-sub">Survived {formatSec(elapsedSec)} · Level {level} · {build.cards.length} Cards</p>
          <div class="go-stats">
            <div><span>Kills</span><strong>{kills}</strong></div>
            <div><span>Best</span><strong>{bestKills}</strong></div>
          </div>
          <div style="display:flex;gap:8px;">
            <button class="pill-btn" style="flex:1" onclick={backToClassSelect}>Classes</button>
            <button class="pill-btn primary" style="flex:1" onclick={() => startRun(selectedClassId!)}>Retry</button>
          </div>
        </div>
      </div>
    {/if}
  {/if}
</div>

<style>
  .swarm-wrap {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
    touch-action: none;
    background: #060812;
  }

  .class-select {
    height: 100%;
    overflow-y: auto;
    padding: 20px 16px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 16px;
  }

  .cs-head {
    text-align: center;
    max-width: 360px;
  }

  .cs-eyebrow {
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.1em;
    color: var(--arcade-accent);
  }

  .cs-head h2 {
    margin: 4px 0 4px;
    font-size: 24px;
    font-weight: 900;
  }

  .cs-head p {
    margin: 0;
    font-size: 13px;
    color: var(--text-muted);
  }

  .class-grid {
    width: min(100%, 400px);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .class-card {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 14px;
    border-radius: 16px;
    background: linear-gradient(155deg, var(--surface-2), var(--surface));
    border: 1.5px solid var(--border);
    text-align: left;
    transition: transform 90ms ease, border-color 120ms ease;
  }

  .class-card:active {
    transform: scale(0.97);
    border-color: var(--cls-col);
  }

  .cls-icon {
    width: 44px;
    height: 44px;
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid var(--cls-col);
    color: var(--cls-col);
    font-size: 22px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .cls-info {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .cls-info strong { font-size: 16px; }
  .cls-info span { font-size: 12px; color: var(--text-muted); }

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
    background: linear-gradient(90deg, #38bdf8, #a855f7, #ec4899);
    transition: width 140ms ease;
  }

  .swarm-hud {
    position: absolute;
    top: 10px;
    left: 8px;
    right: 8px;
    display: flex;
    justify-content: center;
    gap: 5px;
    pointer-events: none;
  }

  .s-pill {
    background: rgba(8, 12, 22, 0.8);
    backdrop-filter: blur(8px);
    border: 1px solid rgba(148, 163, 184, 0.25);
    border-radius: 999px;
    padding: 4px 10px;
    font-size: 11.5px;
    font-weight: 800;
  }

  .build-btn {
    pointer-events: auto;
    border-color: rgba(56, 189, 248, 0.55);
    color: #38bdf8;
  }

  .s-pill.muted { color: var(--text-muted); font-weight: 600; }

  .syn-strip {
    position: absolute;
    top: 42px;
    left: 8px;
    right: 8px;
    display: flex;
    justify-content: center;
    gap: 5px;
    pointer-events: none;
  }

  .syn-chip {
    font-size: 11px;
    font-weight: 800;
    padding: 2px 8px;
    border-radius: 999px;
    background: rgba(8, 12, 22, 0.72);
    border: 1px solid rgba(255, 255, 255, 0.14);
    color: var(--text-muted);
  }

  .syn-chip.tier1 {
    border-color: var(--sc);
    color: var(--sc);
  }

  .syn-chip.tier2 {
    background: var(--sc);
    color: #060812;
    box-shadow: 0 0 12px var(--sc);
  }

  .boss-bar {
    position: absolute;
    top: 72px;
    left: 50%;
    transform: translateX(-50%);
    width: min(88%, 320px);
    background: rgba(8, 12, 22, 0.85);
    border: 1px solid rgba(239, 68, 68, 0.55);
    border-radius: 10px;
    padding: 5px 10px;
    pointer-events: none;
  }

  .boss-name {
    font-size: 11px;
    font-weight: 900;
    color: #fca5a5;
    text-align: center;
    margin-bottom: 4px;
  }

  .boss-track {
    height: 7px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.12);
    overflow: hidden;
  }

  .boss-fill {
    height: 100%;
    background: linear-gradient(90deg, #ef4444, #f97316);
    transition: width 120ms ease;
  }

  .event-banner {
    position: absolute;
    top: 118px;
    left: 50%;
    transform: translateX(-50%);
    padding: 6px 14px;
    border-radius: 999px;
    background: rgba(250, 204, 21, 0.2);
    border: 1px solid #facc15;
    color: #fef08a;
    font-size: 12px;
    font-weight: 900;
    white-space: nowrap;
    pointer-events: none;
  }

  .overlay-box {
    position: absolute;
    inset: 0;
    background: rgba(3, 6, 14, 0.8);
    backdrop-filter: blur(7px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 14px;
    z-index: 30;
  }

  .upgrade-sheet,
  .gameover-card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 20px;
    padding: 18px;
    width: 100%;
    max-width: 370px;
    max-height: 85vh;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 12px;
    text-align: center;
  }

  .up-eyebrow {
    font-size: 12px;
    font-weight: 900;
    letter-spacing: 0.1em;
    color: #facc15;
  }

  .up-list {
    display: flex;
    flex-direction: column;
    gap: 9px;
  }

  .up-card {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px;
    border-radius: 14px;
    background: linear-gradient(155deg, var(--surface-2), var(--surface));
    border: 1.5px solid var(--rar-col);
    text-align: left;
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.35);
    transition: transform 90ms ease;
  }

  .up-card.rar-legendary {
    box-shadow: 0 0 22px rgba(250, 204, 21, 0.32);
  }

  .up-card:active { transform: scale(0.97); }

  .up-icon {
    width: 42px;
    height: 42px;
    border-radius: 11px;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid var(--rar-col);
    color: var(--rar-col);
    font-size: 21px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .up-body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .up-top-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }

  .up-top-row strong { font-size: 14.5px; }

  .rar-tag {
    font-size: 9px;
    font-weight: 900;
    padding: 2px 6px;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.08);
    color: var(--rar-col);
  }

  .up-desc {
    font-size: 12px;
    color: var(--text-muted);
    line-height: 1.3;
  }

  .tag-row {
    display: flex;
    gap: 8px;
    margin-top: 2px;
  }

  .mini-tag {
    font-size: 10.5px;
    font-weight: 800;
  }

  .stat-summary {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 6px;
    background: var(--surface-2);
    border-radius: 12px;
    padding: 10px;
    font-size: 12px;
    font-weight: 700;
  }

  .syn-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
    text-align: left;
  }

  .syn-detail {
    display: flex;
    flex-direction: column;
    background: var(--surface-2);
    border-radius: 10px;
    padding: 8px 10px;
    font-size: 12px;
    gap: 2px;
  }

  .syn-detail span { color: var(--text-muted); font-size: 11px; }

  .gameover-card h2 { margin: 0; font-size: 24px; }
  .go-sub { margin: -4px 0 0; font-size: 13px; color: var(--text-muted); }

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

  .stack-tag {
    font-size: 9.5px;
    font-weight: 900;
    padding: 2px 6px;
    border-radius: 999px;
    background: rgba(34, 197, 94, 0.22);
    color: #86efac;
    border: 1px solid rgba(34, 197, 94, 0.45);
  }

  .cards-stack-list {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    max-height: 92px;
    overflow-y: auto;
  }

  .card-stack-chip {
    font-size: 10.5px;
    font-weight: 700;
    padding: 2px 7px;
    border-radius: 999px;
    background: var(--surface-2);
    border: 1px solid;
  }
</style>
