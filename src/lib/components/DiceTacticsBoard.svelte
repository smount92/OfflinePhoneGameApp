<script lang="ts">
  import {
    createStartingParty,
    faceColor,
    faceIcon,
    generateDiceRewards,
    spawnEnemyWave,
    type DiceEnemy,
    type DiceHero,
    type DiceReward
  } from '../roguelike/diceTactics';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    onScoreRecord?: (score: number, won: boolean) => void;
  }

  let { onScoreRecord }: Props = $props();

  let wave = $state(1);
  let heroes = $state<DiceHero[]>([]);
  let enemies = $state<DiceEnemy[]>([]);
  let mana = $state(0);
  let rerollsLeft = $state(2);
  let phase = $state<'roll' | 'assign' | 'reward' | 'won' | 'lost'>('roll');
  let selectedHeroIdx = $state<number | null>(null);
  let selectedSpell = $state<'burst-dmg' | 'burst-shield' | 'fireball' | null>(null);
  let rewards = $state<DiceReward[]>([]);

  interface TurnSnapshot {
    heroes: DiceHero[];
    enemies: DiceEnemy[];
    mana: number;
  }
  let undoStack = $state<TurnSnapshot[]>([]);

  function rollUnlockedDice() {
    for (const h of heroes) {
      if (h.hp <= 0 || h.locked) continue;
      h.rolledIdx = Math.floor(Math.random() * 6);
    }
    heroes = [...heroes];
    haptics.tap();
    sound.flip();
  }

  function startTurn() {
    for (const h of heroes) {
      h.shield = 0;
      h.locked = false;
      h.used = h.hp <= 0;
    }
    // Re-target dead hero intents
    const living = heroes.map((h, i) => (h.hp > 0 ? i : -1)).filter((i) => i !== -1);
    for (const e of enemies) {
      if (e.targetHeroIdx !== -1 && (heroes[e.targetHeroIdx]?.hp ?? 0) <= 0) {
        e.targetHeroIdx = living[Math.floor(Math.random() * living.length)] ?? 0;
      }
    }
    rerollsLeft = 2;
    selectedHeroIdx = null;
    selectedSpell = null;
    undoStack = [];
    phase = 'roll';
    rollUnlockedDice();
  }

  function startNewRun() {
    wave = 1;
    mana = 0;
    heroes = createStartingParty();
    enemies = spawnEnemyWave(1, heroes);
    startTurn();
  }

  function pushUndo() {
    undoStack = [
      ...undoStack,
      {
        heroes: JSON.parse(JSON.stringify(heroes)),
        enemies: JSON.parse(JSON.stringify(enemies)),
        mana
      }
    ];
  }

  function undoAction() {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    undoStack = undoStack.slice(0, -1);
    heroes = prev.heroes;
    enemies = prev.enemies;
    mana = prev.mana;
    selectedHeroIdx = null;
    selectedSpell = null;
    haptics.tap();
  }

  function handleReroll() {
    if (phase !== 'roll' || rerollsLeft <= 0) return;
    rerollsLeft--;
    rollUnlockedDice();
  }

  function finishRolling() {
    phase = 'assign';
    selectedHeroIdx = null;
    haptics.drop();
  }

  function incomingDamageFor(heroIdx: number): number {
    let total = 0;
    for (const e of enemies) {
      if (e.hp <= 0) continue;
      if (e.targetHeroIdx === -1 || e.targetHeroIdx === heroIdx) total += e.intentDmg;
    }
    return total;
  }

  function checkWaveCleared() {
    if (enemies.every((e) => e.hp <= 0)) {
      haptics.win();
      sound.win();
      if (wave >= 12) {
        phase = 'won';
        onScoreRecord?.(wave, true);
      } else {
        // Revive knocked-out heroes at half HP between waves
        for (const h of heroes) {
          if (h.hp <= 0) h.hp = Math.ceil(h.maxHp / 2);
          else h.hp = Math.min(h.maxHp, h.hp + 2);
        }
        rewards = generateDiceRewards(heroes);
        phase = 'reward';
      }
      return true;
    }
    return false;
  }

  function handleHeroDieTap(idx: number) {
    const h = heroes[idx];
    if (h.hp <= 0) return;

    if (phase === 'roll') {
      h.locked = !h.locked;
      heroes = [...heroes];
      haptics.tap();
      return;
    }

    if (phase !== 'assign') return;

    // If a spell or ally-targeting die is active, apply to this hero!
    if (selectedSpell === 'burst-shield') {
      if (mana < 2) return;
      pushUndo();
      mana -= 2;
      h.shield += 2;
      selectedSpell = null;
      heroes = [...heroes];
      haptics.drop();
      sound.chime();
      return;
    }

    if (selectedHeroIdx !== null) {
      const actor = heroes[selectedHeroIdx];
      const face = actor.faces[actor.rolledIdx];
      if (!actor.used && (face.kind === 'shield' || face.kind === 'heal')) {
        pushUndo();
        if (face.kind === 'shield') h.shield += face.value;
        if (face.kind === 'heal') h.hp = Math.min(h.maxHp, h.hp + face.value);
        actor.used = true;
        selectedHeroIdx = null;
        heroes = [...heroes];
        haptics.drop();
        sound.chime();
        return;
      }
    }

    if (h.used) return;
    const face = h.faces[h.rolledIdx];
    if (face.kind === 'blank') { haptics.illegal(); return; }

    // Mana applies immediately on tap!
    if (face.kind === 'mana') {
      pushUndo();
      mana += face.value;
      h.used = true;
      heroes = [...heroes];
      haptics.drop();
      sound.chime();
      return;
    }

    // Cleave hits ALL enemies immediately!
    if (face.kind === 'cleave') {
      pushUndo();
      for (const e of enemies) if (e.hp > 0) e.hp = Math.max(0, e.hp - face.value);
      h.used = true;
      heroes = [...heroes];
      enemies = [...enemies];
      haptics.drop();
      sound.move();
      checkWaveCleared();
      return;
    }

    selectedSpell = null;
    selectedHeroIdx = selectedHeroIdx === idx ? null : idx;
    haptics.pickup();
  }

  function handleEnemyTap(enemyIdx: number) {
    if (phase !== 'assign') return;
    const e = enemies[enemyIdx];
    if (!e || e.hp <= 0) return;

    if (selectedSpell === 'burst-dmg') {
      if (mana < 2) return;
      pushUndo();
      mana -= 2;
      e.hp = Math.max(0, e.hp - 2);
      selectedSpell = null;
      enemies = [...enemies];
      haptics.drop();
      sound.move();
      checkWaveCleared();
      return;
    }

    if (selectedHeroIdx !== null) {
      const actor = heroes[selectedHeroIdx];
      const face = actor.faces[actor.rolledIdx];
      if (!actor.used && (face.kind === 'damage' || face.kind === 'poison')) {
        pushUndo();
        if (face.kind === 'damage') e.hp = Math.max(0, e.hp - face.value);
        if (face.kind === 'poison') {
          e.hp = Math.max(0, e.hp - 1);
          e.poison += face.value;
        }
        actor.used = true;
        selectedHeroIdx = null;
        heroes = [...heroes];
        enemies = [...enemies];
        haptics.drop();
        sound.move();
        checkWaveCleared();
      }
    }
  }

  function castFireball() {
    if (phase !== 'assign' || mana < 4) return;
    pushUndo();
    mana -= 4;
    for (const e of enemies) if (e.hp > 0) e.hp = Math.max(0, e.hp - 3);
    enemies = [...enemies];
    haptics.win();
    sound.chime();
    checkWaveCleared();
  }

  function endPlayerTurn() {
    if (phase !== 'assign') return;
    // Poison ticks on enemies first
    for (const e of enemies) {
      if (e.hp > 0 && e.poison > 0) {
        e.hp = Math.max(0, e.hp - e.poison);
      }
    }
    if (checkWaveCleared()) return;

    // Enemies execute telegraphed attacks
    for (const e of enemies) {
      if (e.hp <= 0) continue;
      const targets = e.targetHeroIdx === -1 ? heroes : [heroes[e.targetHeroIdx]];
      for (const h of targets) {
        if (!h || h.hp <= 0) continue;
        const blocked = Math.min(h.shield, e.intentDmg);
        h.shield -= blocked;
        h.hp = Math.max(0, h.hp - (e.intentDmg - blocked));
      }
    }

    heroes = [...heroes];
    enemies = [...enemies];
    haptics.illegal();

    if (heroes.every((h) => h.hp <= 0)) {
      phase = 'lost';
      sound.illegal();
      onScoreRecord?.(wave, false);
      return;
    }

    // Re-pick enemy targets for next turn
    const living = heroes.map((h, i) => (h.hp > 0 ? i : -1)).filter((i) => i !== -1);
    for (const e of enemies) {
      if (e.hp > 0 && e.targetHeroIdx !== -1) {
        e.targetHeroIdx = living[Math.floor(Math.random() * living.length)] ?? 0;
      }
    }
    startTurn();
  }

  function chooseReward(r: DiceReward) {
    r.apply(heroes);
    wave++;
    heroes = [...heroes];
    enemies = spawnEnemyWave(wave, heroes);
    haptics.drop();
    sound.chime();
    startTurn();
  }

  startNewRun();
</script>

<div class="dt-wrap">
  <div class="dt-top">
    <div class="dt-pill">Wave <strong>{wave}/12</strong></div>
    <div class="dt-pill mana">✦ Mana <strong>{mana}</strong></div>
    <div class="dt-pill">{phase === 'roll' ? `Rerolls: ${rerollsLeft}` : 'Assign Dice'}</div>
  </div>

  <!-- Enemies Row -->
  <div class="enemies-row">
    {#each enemies as e, i (e.id)}
      {#if e.hp > 0}
        <button
          class={['enemy-card', e.boss && 'boss', (selectedHeroIdx !== null || selectedSpell === 'burst-dmg') && 'targetable']}
          style:--ec={e.color}
          onclick={() => handleEnemyTap(i)}
        >
          <div class="e-intent">
            ⚔ {e.intentDmg} → {e.targetHeroIdx === -1 ? 'ALL' : heroes[e.targetHeroIdx]?.name ?? '?'}
          </div>
          <div class="e-icon">{e.icon}</div>
          <div class="e-name">{e.name}</div>
          <div class="hp-bar"><div class="hp-fill" style:width={`${(e.hp / e.maxHp) * 100}%`}></div></div>
          <div class="e-hp">
            {e.hp}/{e.maxHp} {#if e.poison > 0}<span class="psn">☠{e.poison}</span>{/if}
          </div>
        </button>
      {/if}
    {/each}
  </div>

  <!-- Spells Bar (in Assign phase) -->
  {#if phase === 'assign'}
    <div class="spell-bar">
      <button
        class={['sp-btn', selectedSpell === 'burst-dmg' && 'active']}
        disabled={mana < 2}
        onclick={() => { selectedHeroIdx = null; selectedSpell = selectedSpell === 'burst-dmg' ? null : 'burst-dmg'; }}
      >
        ⚡ Zap 2 (2✦)
      </button>
      <button
        class={['sp-btn', selectedSpell === 'burst-shield' && 'active']}
        disabled={mana < 2}
        onclick={() => { selectedHeroIdx = null; selectedSpell = selectedSpell === 'burst-shield' ? null : 'burst-shield'; }}
      >
        🛡 Ward 2 (2✦)
      </button>
      <button class="sp-btn" disabled={mana < 4} onclick={castFireball}>
        🔥 AoE 3 (4✦)
      </button>
    </div>
  {/if}

  <!-- 5 Heroes + Their Dice -->
  <div class="heroes-list">
    {#each heroes as h, i (h.id)}
      {@const face = h.faces[h.rolledIdx]}
      {@const incoming = incomingDamageFor(i)}
      {@const lethal = h.hp > 0 && incoming >= h.hp + h.shield}
      <button
        class={[
          'hero-row',
          h.hp <= 0 && 'dead',
          selectedHeroIdx === i && 'selected',
          lethal && 'lethal'
        ]}
        onclick={() => handleHeroDieTap(i)}
      >
        <div class="h-left">
          <span class="h-avatar" style:border-color={h.color}>{h.icon}</span>
          <div class="h-stats">
            <div class="h-name">
              {h.name}
              {#if incoming > 0 && h.hp > 0}
                <span class={['inc-tag', lethal && 'is-lethal']}>
                  {lethal ? '☠' : '−'}{incoming}
                </span>
              {/if}
            </div>
            <div class="hp-bar small"><div class="hp-fill green" style:width={`${(h.hp / h.maxHp) * 100}%`}></div></div>
            <div class="h-hp">
              ♥ {h.hp}/{h.maxHp} {#if h.shield > 0}<span class="shd">🛡{h.shield}</span>{/if}
            </div>
          </div>
        </div>

        <div
          class={['hero-die', h.locked && 'locked', h.used && 'used']}
          style:--fc={faceColor(face.kind)}
        >
          <span class="d-ic">{faceIcon(face.kind)}</span>
          {#if face.value > 0}
            <span class="d-val">{face.value}</span>
          {/if}
          {#if h.locked && phase === 'roll'}
            <span class="lock-pip">🔒</span>
          {/if}
        </div>
      </button>
    {/each}
  </div>

  <!-- Bottom Controls -->
  <div class="dt-actions">
    {#if phase === 'roll'}
      <button class="pill-btn" disabled={rerollsLeft <= 0} onclick={handleReroll}>
        🎲 Reroll ({rerollsLeft})
      </button>
      <button class="pill-btn primary" onclick={finishRolling}>
        Keep & Assign →
      </button>
    {:else if phase === 'assign'}
      <button class="pill-btn" disabled={undoStack.length === 0} onclick={undoAction}>
        ↶ Undo
      </button>
      <button class="pill-btn primary" onclick={endPlayerTurn}>
        End Turn →
      </button>
    {/if}
  </div>

  {#if phase === 'reward'}
    <div class="over-mask">
      <div class="over-card">
        <div class="rw-eyebrow">WAVE {wave} CLEARED!</div>
        <h3>Choose a Party Upgrade</h3>
        <div class="rw-list">
          {#each rewards as r (r.id)}
            <button class="rw-btn" style:--rc={r.color} onclick={() => chooseReward(r)}>
              <span class="rw-ic">{r.icon}</span>
              <div class="rw-b">
                <strong>{r.title}</strong>
                <span>{r.desc}</span>
              </div>
            </button>
          {/each}
        </div>
      </div>
    </div>
  {/if}

  {#if phase === 'won' || phase === 'lost'}
    <div class="over-mask">
      <div class="over-card">
        <h2>{phase === 'won' ? '🏆 Dragon Slain!' : 'Party Fallen'}</h2>
        <p>Reached Wave {wave}/12</p>
        <button class="pill-btn primary" onclick={startNewRun}>New Expedition</button>
      </div>
    </div>
  {/if}
</div>

<style>
  .dt-wrap {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 8px 10px calc(10px + var(--safe-bottom));
    gap: 8px;
    background: radial-gradient(ellipse at 50% 0%, #171c2e 0%, #070912 75%);
    position: relative;
  }

  .dt-top {
    display: flex;
    justify-content: center;
    gap: 6px;
  }

  .dt-pill {
    padding: 4px 10px;
    border-radius: 999px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    font-size: 12px;
  }

  .dt-pill.mana { color: #38bdf8; border-color: rgba(56, 189, 248, 0.45); }

  .enemies-row {
    display: flex;
    justify-content: center;
    gap: 8px;
  }

  .enemy-card {
    flex: 1;
    max-width: 118px;
    background: var(--surface);
    border: 1.5px solid var(--border);
    border-radius: 12px;
    padding: 7px 6px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
  }

  .enemy-card.boss { border-color: #ef4444; box-shadow: 0 0 16px rgba(239, 68, 68, 0.25); }
  .enemy-card.targetable { border-color: #facc15; }

  .e-intent {
    font-size: 9.5px;
    font-weight: 800;
    color: #fca5a5;
    background: rgba(239, 68, 68, 0.16);
    padding: 2px 6px;
    border-radius: 6px;
    white-space: nowrap;
  }

  .e-icon { font-size: 26px; line-height: 1.1; }
  .e-name { font-size: 11px; font-weight: 800; }
  .e-hp { font-size: 10.5px; color: var(--text-muted); font-weight: 700; }
  .psn { color: #22c55e; }

  .hp-bar {
    width: 100%;
    height: 5px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.12);
    overflow: hidden;
  }

  .hp-fill { height: 100%; background: #ef4444; transition: width 180ms ease; }
  .hp-fill.green { background: #22c55e; }

  .spell-bar {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;
  }

  .sp-btn {
    padding: 6px 4px;
    border-radius: 9px;
    background: rgba(56, 189, 248, 0.12);
    border: 1px solid rgba(56, 189, 248, 0.35);
    color: #7dd3fc;
    font-size: 11.5px;
    font-weight: 800;
  }

  .sp-btn.active { background: #0284c7; color: #fff; }

  .heroes-list {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 6px;
  }

  .hero-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 7px 10px;
    border-radius: 13px;
    background: var(--surface);
    border: 1.5px solid var(--border);
    text-align: left;
    transition: border-color 120ms ease, transform 90ms ease;
  }

  .hero-row.selected { border-color: #facc15; background: rgba(250, 204, 21, 0.08); }
  .hero-row.lethal { border-color: rgba(239, 68, 68, 0.7); }
  .hero-row.dead { opacity: 0.38; }

  .h-left { display: flex; align-items: center; gap: 10px; flex: 1; min-width: 0; }
  .h-avatar {
    width: 36px; height: 36px; border-radius: 10px;
    background: var(--surface-2); border: 1.5px solid;
    display: flex; align-items: center; justify-content: center; font-size: 18px; flex-shrink: 0;
  }

  .h-stats { flex: 1; max-width: 155px; display: flex; flex-direction: column; gap: 3px; }
  .h-name { font-size: 13px; font-weight: 800; display: flex; align-items: center; gap: 6px; }
  .h-hp { font-size: 11px; color: var(--text-muted); font-weight: 700; }
  .shd { color: #93c5fd; margin-left: 4px; }

  .inc-tag { font-size: 10px; padding: 1px 5px; border-radius: 5px; background: rgba(245, 158, 11, 0.2); color: #fbbf24; }
  .inc-tag.is-lethal { background: rgba(239, 68, 68, 0.3); color: #fca5a5; }

  .hero-die {
    width: 50px;
    height: 50px;
    border-radius: 11px;
    background: linear-gradient(155deg, var(--surface-3), var(--surface-2));
    border: 2px solid var(--fc);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    position: relative;
    color: var(--fc);
    box-shadow: 0 4px 10px rgba(0, 0, 0, 0.4);
  }

  .hero-die.locked { box-shadow: 0 0 0 2px #facc15; }
  .hero-die.used { opacity: 0.28; filter: grayscale(1); }

  .d-ic { font-size: 18px; line-height: 1; }
  .d-val { font-size: 13px; font-weight: 900; line-height: 1; color: #fff; }
  .lock-pip { position: absolute; top: -6px; right: -6px; font-size: 11px; }

  .dt-actions { display: flex; gap: 8px; }
  .dt-actions .pill-btn { flex: 1; }

  .over-mask {
    position: absolute; inset: 0; background: rgba(3, 6, 14, 0.82); backdrop-filter: blur(6px);
    display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 30;
  }

  .over-card {
    background: var(--surface); border: 1px solid var(--border); border-radius: 20px;
    padding: 20px; width: 100%; max-width: 350px; text-align: center;
    display: flex; flex-direction: column; gap: 10px;
  }

  .rw-eyebrow { font-size: 11px; font-weight: 900; color: #facc15; letter-spacing: 0.08em; }
  .over-card h2, .over-card h3 { margin: 0; }
  .rw-list { display: flex; flex-direction: column; gap: 8px; }
  .rw-btn {
    display: flex; align-items: center; gap: 12px; padding: 11px; border-radius: 13px;
    background: var(--surface-2); border: 1.5px solid var(--rc); text-align: left;
  }
  .rw-ic { font-size: 22px; }
  .rw-b { display: flex; flex-direction: column; gap: 2px; }
  .rw-b strong { font-size: 14px; }
  .rw-b span { font-size: 11.5px; color: var(--text-muted); }
</style>
