<script lang="ts">
  import {
    createStarterDeck,
    drawRewardCards,
    generateFloorChoices,
    RELIC_LIBRARY,
    spawnSpireEncounter,
    upgradeSpireCard,
    type MapNode,
    type SpireCard,
    type SpireEnemy,
    type SpireRelic
  } from '../roguelike/spireAscent';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    onScoreRecord?: (score: number, won: boolean) => void;
  }

  let { onScoreRecord }: Props = $props();

  let screen = $state<'map' | 'combat' | 'reward' | 'campfire' | 'shop' | 'won' | 'lost'>('map');
  let floor = $state(1);
  let floorChoices = $state<MapNode[]>([]);
  let hp = $state(75);
  let maxHp = $state(75);
  let gold = $state(45);
  let deck = $state<SpireCard[]>([]);
  let relics = $state<SpireRelic[]>([]);

  // Combat state
  let enemies = $state<SpireEnemy[]>([]);
  let selectedEnemyIdx = $state(0);
  let drawPile = $state<SpireCard[]>([]);
  let hand = $state<SpireCard[]>([]);
  let discardPile = $state<SpireCard[]>([]);
  let energy = $state(3);
  let maxEnergy = $state(3);
  let block = $state(0);
  let strength = $state(0);
  let metallicize = $state(0);
  let fumes = $state(0);
  let isEliteCombat = $state(false);
  let isBossCombat = $state(false);

  // Rewards & Shop
  let rewardCards = $state<SpireCard[]>([]);
  let rewardGold = $state(0);
  let shopCards = $state<{ card: SpireCard; cost: number }[]>([]);

  function shuffle<T>(arr: T[]): T[] {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function startNewRun() {
    floor = 1;
    hp = 75;
    maxHp = 75;
    gold = 45;
    deck = createStarterDeck();
    relics = [RELIC_LIBRARY[0]]; // Start with Burning Blood
    floorChoices = generateFloorChoices(1);
    screen = 'map';
  }

  function drawCards(n: number) {
    for (let i = 0; i < n; i++) {
      if (drawPile.length === 0) {
        if (discardPile.length === 0) break;
        drawPile = shuffle(discardPile);
        discardPile = [];
      }
      const next = drawPile[0];
      drawPile = drawPile.slice(1);
      hand = [...hand, next];
    }
  }

  function enterNode(node: MapNode) {
    haptics.drop();
    sound.tap();
    if (node.kind === 'campfire') {
      screen = 'campfire';
      return;
    }
    if (node.kind === 'shop') {
      shopCards = drawRewardCards(4).map((card) => ({ card, cost: 35 + Math.floor(Math.random() * 25) }));
      screen = 'shop';
      return;
    }

    // Start Combat
    isEliteCombat = node.kind === 'elite';
    isBossCombat = node.kind === 'boss';
    enemies = spawnSpireEncounter(floor, node.kind);
    selectedEnemyIdx = 0;
    drawPile = shuffle(deck);
    hand = [];
    discardPile = [];
    strength = relics.some((r) => r.id === 'vajra') ? 2 : 0;
    block = relics.some((r) => r.id === 'anchor') ? 10 : 0;
    metallicize = 0;
    fumes = 0;
    energy = maxEnergy + (relics.some((r) => r.id === 'lantern') ? 1 : 0);
    drawCards(5 + (relics.some((r) => r.id === 'bag') ? 2 : 0));
    screen = 'combat';
  }

  function dealDamageToEnemy(e: SpireEnemy, baseDmg: number) {
    let dmg = baseDmg;
    if (e.vuln > 0) dmg = Math.floor(dmg * 1.5);
    const blocked = Math.min(e.block, dmg);
    e.block -= blocked;
    e.hp = Math.max(0, e.hp - (dmg - blocked));
  }

  function checkCombatVictory(): boolean {
    if (enemies.every((e) => e.hp <= 0)) {
      haptics.win();
      sound.win();
      if (relics.some((r) => r.id === 'blood')) {
        hp = Math.min(maxHp, hp + 6);
      }
      if (isBossCombat) {
        screen = 'won';
        onScoreRecord?.(floor * 100 + hp, true);
        return true;
      }
      rewardGold = isEliteCombat ? 42 : 22;
      gold += rewardGold;
      if (isEliteCombat) {
        const unowned = RELIC_LIBRARY.filter((r) => !relics.some((o) => o.id === r.id));
        if (unowned.length > 0) {
          relics = [...relics, unowned[Math.floor(Math.random() * unowned.length)]];
        }
      }
      rewardCards = drawRewardCards(3);
      screen = 'reward';
      return true;
    }
    // Auto-shift target to first living enemy
    if ((enemies[selectedEnemyIdx]?.hp ?? 0) <= 0) {
      const alive = enemies.findIndex((e) => e.hp > 0);
      if (alive !== -1) selectedEnemyIdx = alive;
    }
    return false;
  }

  function playCard(card: SpireCard) {
    if (screen !== 'combat' || energy < card.cost) {
      haptics.illegal();
      return;
    }
    energy -= card.cost;
    hand = hand.filter((c) => c.uid !== card.uid);
    if (!card.exhaust) discardPile = [...discardPile, card];

    const target = enemies[selectedEnemyIdx] ?? enemies.find((e) => e.hp > 0);
    const poisonBonus = relics.some((r) => r.id === 'skull') ? 2 : 0;

    if (card.block) block += card.block;
    if (card.energy) energy += card.energy;
    if (card.strGain) strength += card.strGain;
    if (card.metalGain) metallicize += card.metalGain;
    if (card.fumesGain) fumes += card.fumesGain;

    if (card.bodySlam && target) {
      dealDamageToEnemy(target, block + strength);
    } else if (card.dmg) {
      const hits = card.hits ?? 1;
      const dmgPerHit = card.dmg + strength * (card.strMult ?? 1);
      for (let h = 0; h < hits; h++) {
        if (card.aoe) {
          for (const e of enemies) if (e.hp > 0) dealDamageToEnemy(e, dmgPerHit);
        } else if (target && target.hp > 0) {
          dealDamageToEnemy(target, dmgPerHit);
        }
      }
    }

    if (card.vuln && target && target.hp > 0) target.vuln += card.vuln;
    if (card.poison && target && target.hp > 0) target.poison += card.poison + poisonBonus;
    if (card.doublePoison && target && target.hp > 0) target.poison *= 2;
    if (card.draw) drawCards(card.draw);

    enemies = [...enemies];
    haptics.drop();
    sound.move();
    checkCombatVictory();
  }

  function endTurn() {
    if (screen !== 'combat') return;
    if (metallicize > 0) block += metallicize;

    // Discard hand
    discardPile = [...discardPile, ...hand];
    hand = [];

    // Enemy turn: poison ticks, then intents
    for (const e of enemies) {
      if (e.hp <= 0) continue;
      e.block = 0;
      if (e.poison > 0) {
        e.hp = Math.max(0, e.hp - e.poison);
        e.poison = Math.max(0, e.poison - 1);
      }
      if (e.hp <= 0) continue;

      if (e.intentKind === 'attack') {
        const blocked = Math.min(block, e.intentVal);
        block -= blocked;
        hp = Math.max(0, hp - (e.intentVal - blocked));
      } else if (e.intentKind === 'block') {
        e.block += e.intentVal;
      }

      if (e.vuln > 0) e.vuln--;
      if (e.weak > 0) e.weak--;

      // Pick next intent
      if (Math.random() < 0.72) {
        e.intentKind = 'attack';
        e.intentVal = (e.boss ? 13 : 7 + floor) + Math.floor(Math.random() * 4);
      } else {
        e.intentKind = 'block';
        e.intentVal = e.boss ? 14 : 7 + floor;
      }
    }

    enemies = [...enemies];
    if (hp <= 0) {
      screen = 'lost';
      haptics.illegal();
      sound.illegal();
      onScoreRecord?.(floor * 100, false);
      return;
    }

    if (checkCombatVictory()) return;

    // Start next player turn
    block = 0;
    energy = maxEnergy;
    if (fumes > 0) {
      const pBonus = relics.some((r) => r.id === 'skull') ? 2 : 0;
      for (const e of enemies) if (e.hp > 0) e.poison += fumes + pBonus;
    }
    drawCards(5);
    haptics.tap();
  }

  function advanceFloor() {
    floor++;
    floorChoices = generateFloorChoices(floor);
    screen = 'map';
  }

  function pickRewardCard(card: SpireCard | null) {
    if (card) deck = [...deck, card];
    haptics.drop();
    sound.chime();
    advanceFloor();
  }

  function campfireRest() {
    hp = Math.min(maxHp, hp + Math.round(maxHp * 0.35));
    haptics.drop();
    sound.chime();
    advanceFloor();
  }

  function campfireUpgrade(card: SpireCard) {
    upgradeSpireCard(card);
    deck = [...deck];
    haptics.win();
    sound.chime();
    advanceFloor();
  }

  function buyShopCard(item: { card: SpireCard; cost: number }) {
    if (gold < item.cost) { haptics.illegal(); return; }
    gold -= item.cost;
    deck = [...deck, item.card];
    shopCards = shopCards.filter((x) => x.card.uid !== item.card.uid);
    haptics.drop();
    sound.chime();
  }

  startNewRun();
</script>

<div class="sp-wrap">
  <!-- Top Status Strip -->
  <div class="sp-top">
    <div class="sp-pill">Floor <strong>{floor}/8</strong></div>
    <div class="sp-pill hp">♥ {hp}/{maxHp}</div>
    <div class="sp-pill gold">${gold}</div>
    <div class="sp-pill">Deck {deck.length}</div>
  </div>

  {#if relics.length > 0}
    <div class="relic-strip">
      {#each relics as r (r.id)}
        <span class="relic-pip" title={`${r.name}: ${r.desc}`}>{r.icon} {r.name}</span>
      {/each}
    </div>
  {/if}

  {#if screen === 'map'}
    <div class="center-panel">
      <div class="eyebrow">FLOOR {floor} OF 8</div>
      <h2>Choose Your Path</h2>
      <div class="node-grid">
        {#each floorChoices as node (node.id)}
          <button class={['node-btn', `n-${node.kind}`]} onclick={() => enterNode(node)}>
            <span class="n-ic">{node.icon}</span>
            <strong>{node.label}</strong>
          </button>
        {/each}
      </div>
    </div>
  {:else if screen === 'campfire'}
    <div class="center-panel">
      <div class="eyebrow">🔥 CAMPFIRE</div>
      <h2>Rest or Forge</h2>
      <button class="pill-btn primary" onclick={campfireRest}>
        ♥ Rest (+{Math.round(maxHp * 0.35)} HP)
      </button>
      <div class="sub-hdr">Or tap a card to Upgrade (+3 effect):</div>
      <div class="upg-grid">
        {#each deck.filter((c) => !c.upgraded).slice(0, 6) as card (card.uid)}
          <button class="mini-card" onclick={() => campfireUpgrade(card)}>
            <strong>{card.icon} {card.name}</strong>
            <span>{card.desc}</span>
          </button>
        {/each}
      </div>
    </div>
  {:else if screen === 'shop'}
    <div class="center-panel">
      <div class="eyebrow">🛒 SPIRE MERCHANT</div>
      <div class="upg-grid">
        {#each shopCards as item (item.card.uid)}
          <button class="mini-card" disabled={gold < item.cost} onclick={() => buyShopCard(item)}>
            <div style="display:flex;justify-content:space-between;">
              <strong>{item.card.icon} {item.card.name}</strong>
              <span style="color:#facc15;font-weight:800">${item.cost}</span>
            </div>
            <span>{item.card.desc}</span>
          </button>
        {/each}
      </div>
      <button class="pill-btn primary" onclick={advanceFloor}>Leave Shop →</button>
    </div>
  {:else if screen === 'reward'}
    <div class="center-panel">
      <div class="eyebrow">VICTORY · +${rewardGold} GOLD</div>
      <h2>Add a Card to Your Deck</h2>
      <div class="upg-grid">
        {#each rewardCards as card (card.uid)}
          <button class={['mini-card', `t-${card.type}`]} onclick={() => pickRewardCard(card)}>
            <div style="display:flex;justify-content:space-between;">
              <strong>{card.icon} {card.name}</strong>
              <span class="e-cost">{card.cost}⚡</span>
            </div>
            <span>{card.desc}</span>
          </button>
        {/each}
      </div>
      <button class="pill-btn" onclick={() => pickRewardCard(null)}>Skip Card →</button>
    </div>
  {:else if screen === 'combat'}
    <!-- Enemies -->
    <div class="combat-enemies">
      {#each enemies as e, idx (e.id)}
        {#if e.hp > 0}
          <button
            class={['sp-enemy', selectedEnemyIdx === idx && 'targeted', e.boss && 'boss']}
            onclick={() => (selectedEnemyIdx = idx)}
          >
            <div class="intent">
              {e.intentKind === 'attack' ? `⚔ ${e.intentVal}` : `🛡 +${e.intentVal}`}
            </div>
            <div class="en-ic">{e.icon}</div>
            <div class="en-nm">{e.name}</div>
            <div class="hp-bar"><div class="hp-fill" style:width={`${(e.hp / e.maxHp) * 100}%`}></div></div>
            <div class="en-st">
              {e.hp}/{e.maxHp}
              {#if e.block > 0}<span class="st-b">🛡{e.block}</span>{/if}
              {#if e.vuln > 0}<span class="st-v">V{e.vuln}</span>{/if}
              {#if e.poison > 0}<span class="st-p">☠{e.poison}</span>{/if}
            </div>
          </button>
        {/if}
      {/each}
    </div>

    <!-- Player Combat Bar -->
    <div class="hero-status">
      <div class="energy-orb">{energy}/{maxEnergy}⚡</div>
      <div class="status-tags">
        {#if block > 0}<span class="s-tag blk">🛡 {block} Block</span>{/if}
        {#if strength > 0}<span class="s-tag str">🔥 +{strength} Str</span>{/if}
        {#if metallicize > 0}<span class="s-tag blk">⚙ +{metallicize}/t</span>{/if}
        {#if fumes > 0}<span class="s-tag psn">☠ +{fumes}/t</span>{/if}
      </div>
      <button class="pill-btn primary" onclick={endTurn}>End Turn</button>
    </div>

    <!-- Hand of Cards -->
    <div class="sp-hand">
      {#each hand as card (card.uid)}
        <button
          class={['sp-card', `t-${card.type}`, energy < card.cost && 'unplayable']}
          onclick={() => playCard(card)}
        >
          <div class="sc-top">
            <span class="sc-cost">{card.cost}</span>
            <span class="sc-ic">{card.icon}</span>
          </div>
          <div class="sc-name">{card.name}</div>
          <div class="sc-desc">{card.desc}</div>
        </button>
      {/each}
    </div>

    <div class="pile-counts">
      <span>Draw: {drawPile.length}</span>
      <span>Discard: {discardPile.length}</span>
    </div>
  {/if}

  {#if screen === 'won' || screen === 'lost'}
    <div class="over-mask">
      <div class="over-card">
        <h2>{screen === 'won' ? '👑 Spire Conquered!' : 'Defeated'}</h2>
        <p>Reached Floor {floor}/8 · {deck.length} Cards · {relics.length} Relics</p>
        <button class="pill-btn primary" onclick={startNewRun}>Climb Again</button>
      </div>
    </div>
  {/if}
</div>

<style>
  .sp-wrap {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 8px 10px calc(10px + var(--safe-bottom));
    gap: 8px;
    background: radial-gradient(ellipse at 50% 0%, #1e1330 0%, #070812 72%);
    position: relative;
    overflow: hidden;
  }

  .sp-top { display: flex; justify-content: center; gap: 6px; }
  .sp-pill {
    padding: 4px 10px; border-radius: 999px; background: var(--surface-2);
    border: 1px solid var(--border); font-size: 12px; font-weight: 700;
  }
  .sp-pill.hp { color: #fca5a5; border-color: rgba(239, 68, 68, 0.4); }
  .sp-pill.gold { color: #facc15; border-color: rgba(250, 204, 21, 0.4); }

  .relic-strip {
    display: flex; gap: 5px; justify-content: center; flex-wrap: wrap;
  }
  .relic-pip {
    font-size: 10.5px; padding: 2px 8px; border-radius: 999px;
    background: rgba(168, 85, 247, 0.16); border: 1px solid rgba(168, 85, 247, 0.4); color: #e9d5ff;
  }

  .center-panel {
    flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center;
    gap: 12px; width: 100%; max-width: 390px; margin: 0 auto; overflow-y: auto;
  }

  .eyebrow { font-size: 11px; font-weight: 900; letter-spacing: 0.1em; color: #facc15; }
  .center-panel h2 { margin: 0; font-size: 22px; }
  .sub-hdr { font-size: 12px; color: var(--text-muted); }

  .node-grid { display: flex; flex-direction: column; gap: 10px; width: 100%; }
  .node-btn {
    display: flex; align-items: center; gap: 14px; padding: 16px; border-radius: 16px;
    background: var(--surface-2); border: 1.5px solid var(--border); font-size: 16px;
  }
  .node-btn.n-elite { border-color: #a855f7; }
  .node-btn.n-boss { border-color: #ef4444; background: rgba(239, 68, 68, 0.16); }
  .node-btn.n-campfire { border-color: #fb923c; }
  .node-btn.n-shop { border-color: #facc15; }
  .n-ic { font-size: 24px; }

  .upg-grid { display: flex; flex-direction: column; gap: 8px; width: 100%; }
  .mini-card {
    padding: 11px 12px; border-radius: 12px; background: var(--surface-2);
    border: 1.5px solid var(--border); text-align: left; display: flex; flex-direction: column; gap: 3px;
  }
  .mini-card.t-attack { border-color: #f43f5e; }
  .mini-card.t-skill { border-color: #38bdf8; }
  .mini-card.t-power { border-color: #a855f7; }
  .mini-card span { font-size: 12px; color: var(--text-muted); }
  .e-cost { color: #facc15; font-weight: 900; }

  .combat-enemies { display: flex; justify-content: center; gap: 10px; margin: auto 0; }
  .sp-enemy {
    flex: 1; max-width: 155px; background: var(--surface); border: 1.5px solid var(--border);
    border-radius: 14px; padding: 10px; display: flex; flex-direction: column; align-items: center; gap: 4px;
  }
  .sp-enemy.targeted { border-color: #facc15; box-shadow: 0 0 16px rgba(250, 204, 21, 0.25); }
  .sp-enemy.boss { border-color: #ef4444; }
  .intent { font-size: 12px; font-weight: 900; color: #fca5a5; background: rgba(239, 68, 68, 0.18); padding: 2px 8px; border-radius: 6px; }
  .en-ic { font-size: 36px; line-height: 1.1; }
  .en-nm { font-size: 13px; font-weight: 800; }
  .hp-bar { width: 100%; height: 6px; border-radius: 999px; background: rgba(255, 255, 255, 0.12); overflow: hidden; }
  .hp-fill { height: 100%; background: #ef4444; transition: width 160ms ease; }
  .en-st { font-size: 11px; color: var(--text-muted); display: flex; gap: 5px; font-weight: 700; }
  .st-b { color: #38bdf8; }
  .st-v { color: #f97316; }
  .st-p { color: #22c55e; }

  .hero-status {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    background: rgba(8, 12, 22, 0.72); border: 1px solid var(--border); border-radius: 14px; padding: 7px 10px;
  }
  .energy-orb {
    padding: 6px 11px; border-radius: 999px; background: #eab308; color: #0f172a;
    font-size: 15px; font-weight: 900; flex-shrink: 0;
  }
  .status-tags { display: flex; gap: 5px; flex-wrap: wrap; flex: 1; }
  .s-tag { font-size: 11px; font-weight: 800; padding: 2px 7px; border-radius: 6px; }
  .s-tag.blk { background: rgba(56, 189, 248, 0.2); color: #7dd3fc; }
  .s-tag.str { background: rgba(249, 115, 22, 0.22); color: #fdba74; }
  .s-tag.psn { background: rgba(34, 197, 94, 0.2); color: #86efac; }

  .sp-hand {
    display: flex; gap: 6px; overflow-x: auto; padding: 6px 2px;
  }

  .sp-card {
    min-width: 96px; max-width: 112px; flex: 1; border-radius: 12px; padding: 8px 7px;
    background: linear-gradient(160deg, var(--surface-2), var(--surface));
    border: 1.5px solid var(--border); display: flex; flex-direction: column; gap: 4px; text-align: left;
    transition: transform 100ms ease, opacity 120ms ease;
  }
  .sp-card:active:not(.unplayable) { transform: translateY(-6px) scale(0.97); }
  .sp-card.t-attack { border-color: #f43f5e; }
  .sp-card.t-skill { border-color: #38bdf8; }
  .sp-card.t-power { border-color: #a855f7; }
  .sp-card.unplayable { opacity: 0.36; }

  .sc-top { display: flex; justify-content: space-between; align-items: center; }
  .sc-cost {
    width: 20px; height: 20px; border-radius: 50%; background: #facc15; color: #0f172a;
    font-size: 11px; font-weight: 900; display: flex; align-items: center; justify-content: center;
  }
  .sc-ic { font-size: 16px; }
  .sc-name { font-size: 12px; font-weight: 800; line-height: 1.1; }
  .sc-desc { font-size: 10px; color: var(--text-muted); line-height: 1.25; }

  .pile-counts {
    display: flex; justify-content: space-between; font-size: 11px; color: var(--text-muted); padding: 0 4px;
  }

  .over-mask {
    position: absolute; inset: 0; background: rgba(3, 6, 14, 0.82); backdrop-filter: blur(6px);
    display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 30;
  }
  .over-card {
    background: var(--surface); border: 1px solid var(--border); border-radius: 20px;
    padding: 22px; width: 100%; max-width: 310px; text-align: center; display: flex; flex-direction: column; gap: 10px;
  }
  .over-card h2 { margin: 0; font-size: 24px; }
  .over-card p { margin: 0; color: var(--text-muted); font-size: 13px; }
</style>
