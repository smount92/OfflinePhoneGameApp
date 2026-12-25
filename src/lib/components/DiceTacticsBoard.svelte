<script lang="ts">
  import {
    createInitialRunMods,
    createStartingParty,
    faceColor,
    faceIcon,
    faceLabel,
    generateDiceRewards,
    MAX_DICE_WAVES,
    spawnEnemyWave,
    type DiceDifficulty,
    type DiceEnemy,
    type DiceHero,
    type DiceItem,
    type DiceReward,
    type DiceRunMods
  } from '../roguelike/diceTactics';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    onScoreRecord?: (score: number, won: boolean) => void;
  }

  let { onScoreRecord }: Props = $props();

  let wave = $state(1);
  let difficulty = $state<DiceDifficulty>('normal');
  let heroes = $state<DiceHero[]>([]);
  let enemies = $state<DiceEnemy[]>([]);
  let items = $state<DiceItem[]>([]);
  let mods = $state<DiceRunMods>(createInitialRunMods());
  let mana = $state(0);
  let rerollsLeft = $state(2);
  let phase = $state<'roll' | 'assign' | 'reward' | 'won' | 'lost'>('roll');
  let selectedHeroIdx = $state<number | null>(null);
  let selectedSpell = $state<'burst-dmg' | 'burst-shield' | 'fireball' | null>(null);
  let rewards = $state<DiceReward[]>([]);
  let inspectedHero = $state<DiceHero | null>(null);
  let isRolling = $state(false);
  let combatBanner = $state('');

  interface TurnSnapshot {
    heroes: DiceHero[];
    enemies: DiceEnemy[];
    mana: number;
  }
  let undoStack = $state<TurnSnapshot[]>([]);

  function showBanner(msg: string) {
    combatBanner = msg;
    setTimeout(() => {
      if (combatBanner === msg) combatBanner = '';
    }, 1500);
  }

  function rollUnlockedDice() {
    isRolling = true;
    for (const h of heroes) {
      if (h.hp <= 0 || h.locked) continue;
      h.rolledIdx = Math.floor(Math.random() * 6);
    }
    heroes = [...heroes];
    haptics.tap();
    sound.flip();
    setTimeout(() => {
      isRolling = false;
    }, 220);
  }

  function startTurn() {
    for (const h of heroes) {
      h.shield = 0;
      h.locked = false;
      h.used = h.hp <= 0;
    }
    const living = heroes.map((h, i) => (h.hp > 0 ? i : -1)).filter((i) => i !== -1);
    for (const e of enemies) {
      if (e.targetHeroIdx !== -1 && (heroes[e.targetHeroIdx]?.hp ?? 0) <= 0) {
        e.targetHeroIdx = living[Math.floor(Math.random() * living.length)] ?? 0;
      }
    }
    if (mods.startMana > 0) mana += mods.startMana;
    rerollsLeft = 2 + mods.bonusRerolls;
    selectedHeroIdx = null;
    selectedSpell = null;
    undoStack = [];
    phase = 'roll';
    rollUnlockedDice();
  }

  function startNewRun(diff: DiceDifficulty = difficulty) {
    difficulty = diff;
    wave = 1;
    mana = 0;
    items = [];
    mods = createInitialRunMods();
    heroes = createStartingParty();
    enemies = spawnEnemyWave(1, heroes, difficulty);
    inspectedHero = null;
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
      if (wave >= MAX_DICE_WAVES) {
        phase = 'won';
        onScoreRecord?.(wave, true);
      } else {
        for (const h of heroes) {
          h.poison = 0;
          if (h.hp <= 0) h.hp = mods.phoenix ? h.maxHp : Math.ceil(h.maxHp / 2);
          else h.hp = Math.min(h.maxHp, h.hp + 2);
        }
        rewards = generateDiceRewards(
          heroes,
          items.map((it) => it.id),
          wave
        );
        phase = 'reward';
      }
      return true;
    }
    return false;
  }

  function calcDamage(base: number, target: DiceEnemy): number {
    let dmg = base;
    if (mods.executioner && target.hp <= target.maxHp / 2) dmg += 2;
    return dmg;
  }

  function handleHeroDieTap(idx: number) {
    const h = heroes[idx];

    // Revive die can target a dead hero!
    if (phase === 'assign' && selectedHeroIdx !== null) {
      const actor = heroes[selectedHeroIdx];
      const face = actor.faces[actor.rolledIdx];
      if (!actor.used && face.kind === 'revive') {
        pushUndo();
        if (h.hp <= 0) {
          h.hp = Math.min(h.maxHp, face.value);
          showBanner(`🪽 Revived ${h.name}!`);
        } else {
          h.hp = Math.min(h.maxHp, h.hp + face.value);
        }
        actor.used = true;
        selectedHeroIdx = null;
        heroes = [...heroes];
        haptics.win();
        sound.chime();
        return;
      }
    }

    if (h.hp <= 0) return;

    if (phase === 'roll') {
      h.locked = !h.locked;
      heroes = [...heroes];
      haptics.tap();
      return;
    }

    if (phase !== 'assign') return;

    if (selectedSpell === 'burst-shield') {
      if (mana < 2) return;
      pushUndo();
      mana -= 2;
      h.shield += 2 + mods.spellPower;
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
        if (face.kind === 'shield') {
          h.shield += face.value;
          if (mods.mirrorShield) mana += 1;
        }
        if (face.kind === 'heal') {
          h.hp = Math.min(h.maxHp, h.hp + face.value);
          h.poison = 0;
        }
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
    if (face.kind === 'blank') {
      haptics.illegal();
      return;
    }

    if (face.kind === 'mana') {
      pushUndo();
      mana += face.value;
      h.used = true;
      heroes = [...heroes];
      haptics.drop();
      sound.chime();
      return;
    }

    if (face.kind === 'cleave') {
      pushUndo();
      for (const e of enemies) {
        if (e.hp > 0) e.hp = Math.max(0, e.hp - calcDamage(face.value, e));
      }
      if (mods.vampiric) h.hp = Math.min(h.maxHp, h.hp + 1);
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
      e.hp = Math.max(0, e.hp - (2 + mods.spellPower));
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
      if (!actor.used && (face.kind === 'damage' || face.kind === 'poison' || face.kind === 'weaken')) {
        pushUndo();
        if (face.kind === 'damage') {
          e.hp = Math.max(0, e.hp - calcDamage(face.value, e));
          if (mods.vampiric) actor.hp = Math.min(actor.maxHp, actor.hp + 1);
        }
        if (face.kind === 'poison') {
          e.hp = Math.max(0, e.hp - 1);
          e.poison += face.value;
        }
        if (face.kind === 'weaken') {
          e.hp = Math.max(0, e.hp - 1);
          e.intentDmg = Math.max(0, e.intentDmg - face.value);
          showBanner(`⬇ Weakened ${e.name} (−${face.value} ATK)`);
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
    const dmg = 3 + mods.spellPower;
    for (const e of enemies) if (e.hp > 0) e.hp = Math.max(0, e.hp - dmg);
    enemies = [...enemies];
    haptics.win();
    sound.chime();
    checkWaveCleared();
  }

  function endPlayerTurn() {
    if (phase !== 'assign') return;
    for (const e of enemies) {
      if (e.hp > 0 && e.poison > 0) {
        e.hp = Math.max(0, e.hp - e.poison);
      }
    }
    if (checkWaveCleared()) return;

    for (const e of enemies) {
      if (e.hp <= 0) continue;
      const targets = e.targetHeroIdx === -1 ? heroes : [heroes[e.targetHeroIdx]];
      for (const h of targets) {
        if (!h || h.hp <= 0) continue;
        const blocked = Math.min(h.shield, e.intentDmg);
        h.shield -= blocked;
        h.hp = Math.max(0, h.hp - (e.intentDmg - blocked));
        if (e.intentPoison && e.intentDmg > blocked) {
          h.poison += e.intentPoison;
        }
      }
    }

    // Hero poison ticks
    for (const h of heroes) {
      if (h.hp > 0 && h.poison > 0) {
        h.hp = Math.max(0, h.hp - h.poison);
        h.poison = Math.max(0, h.poison - 1);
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

    const living = heroes.map((h, i) => (h.hp > 0 ? i : -1)).filter((i) => i !== -1);
    for (const e of enemies) {
      if (e.hp > 0) {
        if (e.targetHeroIdx !== -1) {
          e.targetHeroIdx = living[Math.floor(Math.random() * living.length)] ?? 0;
        }
        // Restore base intent if weakened
        if (e.intentDmg === 0) e.intentDmg = 2 + Math.floor(wave / 4);
      }
    }
    startTurn();
  }

  function chooseReward(r: DiceReward) {
    r.apply(heroes, mods);
    if (r.item) {
      const existing = items.find((x) => x.id === r.item!.id);
      if (existing) {
        existing.count += 1;
        items = [...items];
      } else {
        items = [...items, { ...r.item, count: 1 }];
      }
    }
    wave++;
    heroes = [...heroes];
    enemies = spawnEnemyWave(wave, heroes, difficulty);
    haptics.drop();
    sound.chime();
    startTurn();
  }

  startNewRun();
</script>

<div class="dt-wrap">
  <div class="dt-top">
    <div class="dt-pill">Wave <strong>{wave}/{MAX_DICE_WAVES}</strong></div>
    <div class="dt-pill mana">✦ Mana <strong>{mana}</strong></div>
    <button
      class="dt-pill diff-btn"
      title="Cycle difficulty (starts new run)"
      onclick={() => startNewRun(difficulty === 'normal' ? 'hard' : difficulty === 'hard' ? 'nightmare' : 'normal')}
    >
      {difficulty === 'nightmare' ? '💀 Nightmare' : difficulty === 'hard' ? '🔥 Hard' : '⚔ Normal'}
    </button>
  </div>

  {#if items.length > 0}
    <div class="items-strip">
      {#each items as it (it.id)}
        <span class="item-pip" style:border-color={it.color} title={it.desc}>
          {it.icon} {it.name}{#if it.count > 1} <strong>×{it.count}</strong>{/if}
        </span>
      {/each}
    </div>
  {/if}

  {#if combatBanner}
    <div class="dt-banner">{combatBanner}</div>
  {/if}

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
            ⚔ {e.intentDmg}{#if e.intentPoison}+☠{e.intentPoison}{/if} → {e.targetHeroIdx === -1 ? 'ALL' : heroes[e.targetHeroIdx]?.name ?? '?'}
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
        ⚡ Zap {2 + mods.spellPower} (2✦)
      </button>
      <button
        class={['sp-btn', selectedSpell === 'burst-shield' && 'active']}
        disabled={mana < 2}
        onclick={() => { selectedHeroIdx = null; selectedSpell = selectedSpell === 'burst-shield' ? null : 'burst-shield'; }}
      >
        🛡 Ward {2 + mods.spellPower} (2✦)
      </button>
      <button class="sp-btn" disabled={mana < 4} onclick={castFireball}>
        🔥 AoE {3 + mods.spellPower} (4✦)
      </button>
    </div>
  {/if}

  <!-- 5 Heroes + Their Dice -->
  <div class="heroes-list">
    {#each heroes as h, i (h.id)}
      {@const face = h.faces[h.rolledIdx]}
      {@const incoming = incomingDamageFor(i)}
      {@const lethal = h.hp > 0 && incoming >= h.hp + h.shield}
      <div
        class={[
          'hero-row',
          h.hp <= 0 && 'dead',
          selectedHeroIdx === i && 'selected',
          lethal && 'lethal'
        ]}
      >
        <button class="h-info-btn" title="Inspect hero die" onclick={() => (inspectedHero = h)}>
          <span class="h-avatar" style:border-color={h.color}>{h.icon}</span>
          <span class="info-dot">ⓘ</span>
        </button>

        <button class="h-main-btn" onclick={() => handleHeroDieTap(i)}>
          <div class="h-stats">
            <div class="h-name">
              <span>{h.name} <small class="tier-tag">T{h.tier}</small></span>
              {#if incoming > 0 && h.hp > 0}
                <span class={['inc-tag', lethal && 'is-lethal']}>
                  {lethal ? '☠' : '−'}{incoming}
                </span>
              {/if}
            </div>
            <div class="hp-bar small"><div class="hp-fill green" style:width={`${(h.hp / h.maxHp) * 100}%`}></div></div>
            <div class="h-hp">
              ♥ {h.hp}/{h.maxHp}
              {#if h.shield > 0}<span class="shd">🛡{h.shield}</span>{/if}
              {#if h.poison > 0}<span class="psn">☠{h.poison}</span>{/if}
            </div>
          </div>

          <div
            class={['hero-die', h.locked && 'locked', h.used && 'used', isRolling && !h.locked && h.hp > 0 && 'rolling']}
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
      </div>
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

  {#if inspectedHero}
    <div class="over-mask" role="dialog" aria-label="Die Inspector">
      <div class="over-card">
        <div class="rw-eyebrow">TIER {inspectedHero.tier} HERO DIE</div>
        <h3>{inspectedHero.icon} {inspectedHero.name} · ♥ {inspectedHero.hp}/{inspectedHero.maxHp}</h3>
        <div class="die-net">
          {#each inspectedHero.faces as f, idx}
            <div
              class={['net-face', inspectedHero.rolledIdx === idx && 'current']}
              style:--fc={faceColor(f.kind)}
            >
              <span class="nf-ic">{faceIcon(f.kind)}</span>
              <strong>{f.value > 0 ? f.value : '—'}</strong>
              <span class="nf-lbl">{faceLabel(f.kind)}</span>
            </div>
          {/each}
        </div>
        <button class="pill-btn primary" onclick={() => (inspectedHero = null)}>Close</button>
      </div>
    </div>
  {/if}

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
        <h2>{phase === 'won' ? '🏆 Crimson Dragon Slain!' : 'Party Fallen'}</h2>
        <p>Reached Wave {wave}/{MAX_DICE_WAVES} · {items.length} Party Items</p>
        <button class="pill-btn primary" onclick={() => startNewRun(difficulty)}>New Expedition</button>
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
    gap: 6px;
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

  .items-strip {
    display: flex;
    justify-content: center;
    flex-wrap: wrap;
    gap: 4px;
  }

  .item-pip {
    font-size: 10px;
    font-weight: 800;
    padding: 2px 7px;
    border-radius: 999px;
    background: rgba(15, 23, 42, 0.85);
    border: 1px solid;
  }

  .dt-banner {
    text-align: center;
    font-size: 11.5px;
    font-weight: 800;
    color: #fde047;
    background: rgba(250, 204, 21, 0.14);
    border: 1px solid rgba(250, 204, 21, 0.35);
    border-radius: 8px;
    padding: 3px 8px;
  }

  .enemies-row {
    display: flex;
    justify-content: center;
    gap: 7px;
  }

  .enemy-card {
    flex: 1;
    max-width: 118px;
    background: var(--surface);
    border: 1.5px solid var(--border);
    border-radius: 12px;
    padding: 6px 5px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
  }

  .enemy-card.boss { border-color: #ef4444; box-shadow: 0 0 16px rgba(239, 68, 68, 0.28); }
  .enemy-card.targetable { border-color: #facc15; }

  .e-intent {
    font-size: 9px;
    font-weight: 800;
    color: #fca5a5;
    background: rgba(239, 68, 68, 0.16);
    padding: 2px 5px;
    border-radius: 6px;
    white-space: nowrap;
  }

  .e-icon { font-size: 24px; line-height: 1.1; }
  .e-name { font-size: 10.5px; font-weight: 800; text-align: center; }
  .e-hp { font-size: 10.5px; color: var(--text-muted); font-weight: 700; }
  .psn { color: #22c55e; margin-left: 3px; }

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
    font-size: 11px;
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
    gap: 6px;
    padding: 6px 9px;
    border-radius: 13px;
    background: var(--surface);
    border: 1.5px solid var(--border);
    transition: border-color 120ms ease;
  }

  .hero-row.selected { border-color: #facc15; background: rgba(250, 204, 21, 0.08); }
  .hero-row.lethal { border-color: rgba(239, 68, 68, 0.7); }
  .hero-row.dead { opacity: 0.42; }

  .h-info-btn {
    position: relative;
    padding: 0;
    background: transparent;
    border: none;
    flex-shrink: 0;
  }

  .info-dot {
    position: absolute;
    bottom: -4px;
    right: -4px;
    font-size: 10px;
    background: var(--surface-3);
    border-radius: 50%;
    padding: 0 3px;
    color: #93c5fd;
  }

  .h-avatar {
    width: 36px; height: 36px; border-radius: 10px;
    background: var(--surface-2); border: 1.5px solid;
    display: flex; align-items: center; justify-content: center; font-size: 18px;
  }

  .h-main-btn {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    background: transparent;
    border: none;
    padding: 0;
    text-align: left;
  }

  .h-stats { flex: 1; max-width: 170px; display: flex; flex-direction: column; gap: 3px; }
  .h-name { font-size: 12.5px; font-weight: 800; display: flex; align-items: center; justify-content: space-between; gap: 4px; }
  .tier-tag { font-size: 9.5px; color: #94a3b8; font-weight: 800; }
  .h-hp { font-size: 11px; color: var(--text-muted); font-weight: 700; }
  .shd { color: #93c5fd; margin-left: 4px; }

  .inc-tag { font-size: 10px; padding: 1px 5px; border-radius: 5px; background: rgba(245, 158, 11, 0.2); color: #fbbf24; }
  .inc-tag.is-lethal { background: rgba(239, 68, 68, 0.3); color: #fca5a5; }

  .hero-die {
    width: 48px;
    height: 48px;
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
    transition: transform 160ms ease;
  }

  .hero-die.rolling { transform: rotate(14deg) scale(1.08); }
  .hero-die.locked { box-shadow: 0 0 0 2px #facc15; }
  .hero-die.used { opacity: 0.28; filter: grayscale(1); }

  .d-ic { font-size: 17px; line-height: 1; }
  .d-val { font-size: 12.5px; font-weight: 900; line-height: 1; color: #fff; }
  .lock-pip { position: absolute; top: -6px; right: -6px; font-size: 11px; }

  .dt-actions { display: flex; gap: 8px; }
  .dt-actions .pill-btn { flex: 1; }

  .over-mask {
    position: absolute; inset: 0; background: rgba(3, 6, 14, 0.84); backdrop-filter: blur(6px);
    display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 30;
  }

  .over-card {
    background: var(--surface); border: 1px solid var(--border); border-radius: 20px;
    padding: 18px; width: 100%; max-width: 355px; text-align: center;
    display: flex; flex-direction: column; gap: 10px;
  }

  .die-net {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
  }

  .net-face {
    padding: 9px 6px;
    border-radius: 11px;
    background: var(--surface-2);
    border: 1.5px solid var(--fc);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    color: var(--fc);
  }
  .net-face.current { box-shadow: 0 0 0 2px #facc15; }
  .nf-ic { font-size: 18px; }
  .net-face strong { color: #fff; font-size: 14px; }
  .nf-lbl { font-size: 10px; color: var(--text-muted); }

  .rw-eyebrow { font-size: 11px; font-weight: 900; color: #facc15; letter-spacing: 0.08em; }
  .over-card h2, .over-card h3 { margin: 0; }
  .rw-list { display: flex; flex-direction: column; gap: 8px; }
  .rw-btn {
    display: flex; align-items: center; gap: 12px; padding: 11px; border-radius: 13px;
    background: var(--surface-2); border: 1.5px solid var(--rc); text-align: left;
  }
  .rw-ic { font-size: 22px; }
  .rw-b { display: flex; flex-direction: column; gap: 2px; }
  .rw-b strong { font-size: 13.5px; }
  .rw-b span { font-size: 11.5px; color: var(--text-muted); }
</style>
