<script lang="ts">
  import {
    createStarterDeck,
    drawRewardCards,
    generateFloorChoices,
    makePotion,
    MAX_SPIRE_FLOORS,
    randomPotion,
    RELIC_LIBRARY,
    spawnSpireEncounter,
    SPIRE_CLASSES,
    SPIRE_EVENTS,
    upgradeSpireCard,
    type MapNode,
    type SpireCard,
    type SpireClassId,
    type SpireEnemy,
    type SpireEvent,
    type SpireEventOption,
    type SpirePotion,
    type SpireRelic
  } from '../roguelike/spireAscent';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    onScoreRecord?: (score: number, won: boolean) => void;
  }

  let { onScoreRecord }: Props = $props();

  let screen = $state<'class' | 'map' | 'combat' | 'reward' | 'campfire' | 'shop' | 'event' | 'won' | 'lost'>('class');
  let classId = $state<SpireClassId>('ironclad');
  let floor = $state(1);
  let floorChoices = $state<MapNode[]>([]);
  let hp = $state(80);
  let maxHp = $state(80);
  let gold = $state(50);
  let deck = $state<SpireCard[]>([]);
  let relics = $state<SpireRelic[]>([]);
  let potions = $state<SpirePotion[]>([]);
  let showDeckModal = $state(false);

  // Combat state
  let enemies = $state<SpireEnemy[]>([]);
  let selectedEnemyIdx = $state(0);
  let drawPile = $state<SpireCard[]>([]);
  let hand = $state<SpireCard[]>([]);
  let discardPile = $state<SpireCard[]>([]);
  let energy = $state(3);
  let maxEnergy = $state(3);
  let turnNum = $state(1);
  let block = $state(0);
  let strength = $state(0);
  let dexterity = $state(0);
  let metallicize = $state(0);
  let fumes = $state(0);
  let demonForm = $state(0);
  let focus = $state(0);
  let orbs = $state<number>(0); // Lightning Orbs (max 3)
  let attacksPlayed = $state(0);
  let isEliteCombat = $state(false);
  let isMidBossCombat = $state(false);
  let isBossCombat = $state(false);
  let combatMsg = $state('');

  // Rewards, Shop, Events
  let rewardCards = $state<SpireCard[]>([]);
  let rewardGold = $state(0);
  let rewardPotion = $state<SpirePotion | null>(null);
  let shopCards = $state<{ card: SpireCard; cost: number }[]>([]);
  let shopPotion = $state<{ potion: SpirePotion; cost: number } | null>(null);
  let removedInShop = $state(false);
  let showRemovePicker = $state(false);
  let currentEvent = $state<SpireEvent | null>(null);
  let eventResult = $state('');

  interface CombatPopup {
    id: number;
    targetKey: string;
    text: string;
    kind: 'dmg' | 'block' | 'orb' | 'poison' | 'heal' | 'buff';
    offsetX: number;
  }
  let popups = $state<CombatPopup[]>([]);
  let nextPopupId = 1;
  let hitEnemyIds = $state<Record<string, boolean>>({});
  let heroHitFlash = $state(false);

  function spawnPopup(targetKey: string, text: string, kind: CombatPopup['kind']) {
    const id = nextPopupId++;
    const offsetX = Math.round((Math.random() - 0.5) * 26);
    popups = [...popups, { id, targetKey, text, kind, offsetX }];
    if (kind === 'dmg' || kind === 'orb') {
      if (targetKey === 'hero') {
        heroHitFlash = true;
        setTimeout(() => {
          heroHitFlash = false;
        }, 220);
      } else {
        hitEnemyIds = { ...hitEnemyIds, [targetKey]: true };
        setTimeout(() => {
          const next = { ...hitEnemyIds };
          delete next[targetKey];
          hitEnemyIds = next;
        }, 220);
      }
    }
    setTimeout(() => {
      popups = popups.filter((p) => p.id !== id);
    }, 880);
  }

  function flashMsg(msg: string) {
    combatMsg = msg;
    setTimeout(() => {
      if (combatMsg === msg) combatMsg = '';
    }, 1500);
  }

  function shuffle<T>(arr: T[]): T[] {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function startRunWithClass(id: SpireClassId) {
    const cls = SPIRE_CLASSES.find((c) => c.id === id) ?? SPIRE_CLASSES[0];
    classId = cls.id;
    floor = 1;
    hp = cls.maxHp;
    maxHp = cls.maxHp;
    gold = 55;
    deck = createStarterDeck(cls.id);
    const starterRelic = RELIC_LIBRARY.find((r) => r.id === cls.starterRelicId) ?? RELIC_LIBRARY[0];
    relics = [starterRelic];
    potions = [makePotion('fire')];
    floorChoices = generateFloorChoices(1);
    showDeckModal = false;
    screen = 'map';
    haptics.drop();
    sound.chime();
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

  function grantRandomRelic(): SpireRelic | null {
    const unowned = RELIC_LIBRARY.filter((r) => !relics.some((o) => o.id === r.id));
    if (unowned.length === 0) return null;
    const picked = unowned[Math.floor(Math.random() * unowned.length)];
    relics = [...relics, picked];
    return picked;
  }

  function enterNode(node: MapNode) {
    haptics.drop();
    sound.tap();
    if (node.kind === 'campfire') {
      screen = 'campfire';
      return;
    }
    if (node.kind === 'event') {
      currentEvent = SPIRE_EVENTS[Math.floor(Math.random() * SPIRE_EVENTS.length)];
      eventResult = '';
      screen = 'event';
      return;
    }
    if (node.kind === 'shop') {
      shopCards = drawRewardCards(4, classId).map((card) => ({
        card,
        cost: 35 + Math.floor(Math.random() * 25)
      }));
      shopPotion = { potion: randomPotion(), cost: 30 };
      removedInShop = false;
      showRemovePicker = false;
      screen = 'shop';
      return;
    }

    // Start Combat
    popups = [];
    hitEnemyIds = {};
    heroHitFlash = false;
    isEliteCombat = node.kind === 'elite';
    isMidBossCombat = node.kind === 'midboss';
    isBossCombat = node.kind === 'boss';
    enemies = spawnSpireEncounter(floor, node.kind);
    selectedEnemyIdx = 0;
    drawPile = shuffle(deck);
    hand = [];
    discardPile = [];
    turnNum = 1;
    strength = relics.some((r) => r.id === 'vajra') ? 2 : 0;
    dexterity = 0;
    block = relics.some((r) => r.id === 'anchor') ? 10 : 0;
    metallicize = 0;
    fumes = 0;
    demonForm = 0;
    focus = 0;
    orbs = relics.some((r) => r.id === 'core') ? 1 : 0;
    attacksPlayed = 0;
    energy = maxEnergy + (relics.some((r) => r.id === 'lantern') ? 1 : 0);
    const extraDraw =
      (relics.some((r) => r.id === 'bag') ? 2 : 0) +
      (relics.some((r) => r.id === 'snake') ? 2 : 0);
    drawCards(5 + extraDraw);
    screen = 'combat';
  }

  function orbPassiveDmg(): number {
    return 4 + focus + (relics.some((r) => r.id === 'goldcable') ? 2 : 0);
  }

  function orbEvokeDmg(): number {
    return 9 + focus * 2 + (relics.some((r) => r.id === 'goldcable') ? 2 : 0);
  }

  function dealDamageToEnemy(e: SpireEnemy, baseDmg: number, kind: 'dmg' | 'orb' = 'dmg') {
    let dmg = baseDmg;
    if (e.vuln > 0) dmg = Math.floor(dmg * 1.5);
    const blocked = Math.min(e.block, dmg);
    e.block -= blocked;
    const hpLoss = dmg - blocked;
    e.hp = Math.max(0, e.hp - hpLoss);
    if (hpLoss > 0) {
      spawnPopup(e.id, kind === 'orb' ? `⚡${hpLoss}` : `-${hpLoss}`, kind);
    } else if (blocked > 0) {
      spawnPopup(e.id, `🛡-${blocked}`, 'block');
    }
  }

  function zapRandomEnemy(dmg: number) {
    const alive = enemies.filter((e) => e.hp > 0);
    if (alive.length === 0) return;
    const t = alive[Math.floor(Math.random() * alive.length)];
    dealDamageToEnemy(t, dmg, 'orb');
  }

  function channelOrbs(n: number) {
    for (let i = 0; i < n; i++) {
      if (orbs >= 3) {
        // Auto-evoke front orb when full!
        zapRandomEnemy(orbEvokeDmg());
      } else {
        orbs++;
      }
    }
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
      rewardGold = isMidBossCombat ? 65 : isEliteCombat ? 42 : 24;
      gold += rewardGold;
      if (isEliteCombat || isMidBossCombat) {
        grantRandomRelic();
      }
      rewardPotion = potions.length < 2 && Math.random() < 0.45 ? randomPotion() : null;
      if (rewardPotion) potions = [...potions, rewardPotion];
      rewardCards = drawRewardCards(3, classId);
      screen = 'reward';
      return true;
    }
    if ((enemies[selectedEnemyIdx]?.hp ?? 0) <= 0) {
      const alive = enemies.findIndex((e) => e.hp > 0);
      if (alive !== -1) selectedEnemyIdx = alive;
    }
    return false;
  }

  function usePotion(pot: SpirePotion) {
    if (screen !== 'combat') return;
    potions = potions.filter((p) => p.uid !== pot.uid);
    const target = enemies[selectedEnemyIdx] ?? enemies.find((e) => e.hp > 0);
    if (pot.id === 'fire' && target) {
      dealDamageToEnemy(target, 18);
      enemies = [...enemies];
      flashMsg('🔥 Fire Potion: 18 DMG!');
    } else if (pot.id === 'block') {
      block += 14;
      spawnPopup('hero', '+14 Block', 'block');
      flashMsg('🛡 +14 Block!');
    } else if (pot.id === 'energy') {
      energy += 2;
      spawnPopup('hero', '+2⚡', 'orb');
      flashMsg('⚡ +2 Energy!');
    } else if (pot.id === 'heal') {
      hp = Math.min(maxHp, hp + 15);
      spawnPopup('hero', '+15 HP', 'heal');
      flashMsg('🧪 Healed +15 HP!');
    }
    haptics.win();
    sound.chime();
    checkCombatVictory();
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

    if (card.type === 'attack') {
      attacksPlayed++;
      if (relics.some((r) => r.id === 'shuriken') && attacksPlayed % 3 === 0) {
        strength += 1;
        flashMsg('✴ Shuriken: +1 Strength!');
      }
    }

    if (card.block) {
      const gained = Math.max(0, card.block + dexterity);
      block += gained;
      if (gained > 0) spawnPopup('hero', `+${gained} Block`, 'block');
    }
    if (card.energy) {
      energy += card.energy;
      spawnPopup('hero', `+${card.energy}⚡`, 'orb');
    }
    if (card.strGain) {
      strength += card.strGain;
      spawnPopup('hero', `+${card.strGain} Str`, 'buff');
    }
    if (card.doubleStr) {
      strength *= 2;
      if (strength > 0) spawnPopup('hero', 'Str ×2', 'buff');
    }
    if (card.dexGain) {
      dexterity += card.dexGain;
      spawnPopup('hero', `+${card.dexGain} Dex`, 'buff');
    }
    if (card.metalGain) {
      metallicize += card.metalGain;
      spawnPopup('hero', `+${card.metalGain} Metal`, 'buff');
    }
    if (card.fumesGain) {
      fumes += card.fumesGain;
      spawnPopup('hero', `☠+${card.fumesGain}/t`, 'poison');
    }
    if (card.demonForm) {
      demonForm += card.demonForm;
      spawnPopup('hero', `+${card.demonForm} Demon`, 'buff');
    }
    if (card.focusGain) {
      focus += card.focusGain;
      spawnPopup('hero', `+${card.focusGain} Focus`, 'orb');
    }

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

    if (card.channelLightning) channelOrbs(card.channelLightning);
    if (card.evokeOrb && orbs > 0) {
      for (let i = 0; i < card.evokeOrb; i++) zapRandomEnemy(orbEvokeDmg());
      orbs--;
      flashMsg(`💠 Evoked Lightning (${orbEvokeDmg() * card.evokeOrb} DMG)!`);
    }

    if (card.vuln && target && target.hp > 0) target.vuln += card.vuln;
    if (card.weak && target && target.hp > 0) target.weak += card.weak;
    if (card.poison && target && target.hp > 0) {
      const pAmt = card.poison + poisonBonus;
      target.poison += pAmt;
      spawnPopup(target.id, `☠${pAmt}`, 'poison');
    }
    if (card.doublePoison && target && target.hp > 0) {
      target.poison *= 2;
      if (target.poison > 0) spawnPopup(target.id, `☠${target.poison}`, 'poison');
    }
    if (card.draw) drawCards(card.draw);

    enemies = [...enemies];
    haptics.drop();
    sound.move();
    checkCombatVictory();
  }

  function endTurn() {
    if (screen !== 'combat') return;

    // Lightning Orbs fire at end of player turn!
    if (orbs > 0) {
      const dmg = orbPassiveDmg();
      for (let i = 0; i < orbs; i++) zapRandomEnemy(dmg);
      enemies = [...enemies];
      if (checkCombatVictory()) return;
    }

    if (metallicize > 0) {
      block += metallicize;
      spawnPopup('hero', `+${metallicize} Block`, 'block');
    }
    if (block === 0 && relics.some((r) => r.id === 'orichalcum')) {
      block += 6;
      spawnPopup('hero', '+6 Block', 'block');
    }

    discardPile = [...discardPile, ...hand];
    hand = [];

    for (const e of enemies) {
      if (e.hp <= 0) continue;
      e.block = 0;
      if (e.poison > 0) {
        const pTick = e.poison;
        e.hp = Math.max(0, e.hp - pTick);
        e.poison = Math.max(0, e.poison - 1);
        spawnPopup(e.id, `☠${pTick}`, 'poison');
      }
      if (e.hp <= 0) continue;

      if (e.intentKind === 'attack') {
        const atkDmg = e.weak > 0 ? Math.floor(e.intentVal * 0.75) : e.intentVal;
        const blocked = Math.min(block, atkDmg);
        block -= blocked;
        const hpLoss = atkDmg - blocked;
        hp = Math.max(0, hp - hpLoss);
        if (hpLoss > 0) spawnPopup('hero', `-${hpLoss}`, 'dmg');
        else if (blocked > 0) spawnPopup('hero', '🛡 Blocked', 'block');
      } else if (e.intentKind === 'block') {
        e.block += e.intentVal;
        spawnPopup(e.id, `+${e.intentVal} Block`, 'block');
      }

      if (e.vuln > 0) e.vuln--;
      if (e.weak > 0) e.weak--;

      if (Math.random() < 0.72) {
        e.intentKind = 'attack';
        e.intentVal = (e.boss ? 14 : 7 + floor) + Math.floor(Math.random() * 4);
      } else {
        e.intentKind = 'block';
        e.intentVal = e.boss ? 15 : 7 + floor;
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

    // Next turn
    turnNum++;
    block = turnNum === 2 && relics.some((r) => r.id === 'horncleat') ? 12 : 0;
    energy = maxEnergy;
    if (demonForm > 0) strength += demonForm;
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

  function resolveEvent(opt: SpireEventOption) {
    haptics.drop();
    sound.chime();
    if (opt.effect === 'gold-hp') {
      gold += 75;
      hp = Math.max(1, hp - 10);
      eventResult = 'Snatched +75 Gold! Took 10 DMG escaping the trap.';
    } else if (opt.effect === 'heal') {
      const amt = Math.round(maxHp * 0.35);
      hp = Math.min(maxHp, hp + amt);
      eventResult = `Restored +${amt} HP from the glowing spring!`;
    } else if (opt.effect === 'upgrade-rand') {
      const unup = deck.filter((c) => !c.upgraded);
      if (unup.length > 0) {
        const picked = unup[Math.floor(Math.random() * unup.length)];
        upgradeSpireCard(picked);
        deck = [...deck];
        eventResult = `Upgraded ${picked.name}!`;
      } else {
        eventResult = 'All cards already upgraded! Gained +25 Gold instead.';
        gold += 25;
      }
    } else if (opt.effect === 'relic-hp') {
      hp = Math.max(1, hp - 12);
      const r = grantRandomRelic();
      eventResult = r ? `Gained Relic: ${r.icon} ${r.name}!` : 'No relics left; gained +60 Gold!';
      if (!r) gold += 60;
    } else if (opt.effect === 'gold-safe') {
      gold += 35;
      eventResult = 'Pocketed +35 Gold safely.';
    } else if (opt.effect === 'potion') {
      if (potions.length < 2) {
        const p = randomPotion();
        potions = [...potions, p];
        eventResult = `Found ${p.icon} ${p.name}!`;
      } else {
        gold += 30;
        eventResult = 'Potion belt full — sold it for +30 Gold!';
      }
    } else if (opt.effect === 'gamble') {
      if (Math.random() < 0.5) {
        gold += 40;
        const r = grantRandomRelic();
        eventResult = `JACKPOT! +40 Gold${r ? ` & ${r.icon} ${r.name}` : ''}!`;
      } else {
        hp = Math.max(1, hp - 10);
        eventResult = 'Spring trap! Lost 10 HP.';
      }
    }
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

  function buyShopPotion() {
    if (!shopPotion || gold < shopPotion.cost || potions.length >= 2) {
      haptics.illegal();
      return;
    }
    gold -= shopPotion.cost;
    potions = [...potions, shopPotion.potion];
    shopPotion = null;
    haptics.drop();
    sound.chime();
  }

  function removeCardFromDeck(card: SpireCard) {
    if (removedInShop || gold < 45 || deck.length <= 5) return;
    gold -= 45;
    deck = deck.filter((c) => c.uid !== card.uid);
    removedInShop = true;
    showRemovePicker = false;
    haptics.drop();
    sound.move();
  }
</script>

<div class="sp-wrap">
  {#if screen === 'class'}
    <div class="center-panel class-select-panel">
      <div class="hero-banner">
        <img src="./art/banner-spire-ascent.jpg" alt="Spire Ascent" class="hero-banner-img" />
        <div class="hero-banner-scrim"></div>
        <div class="hero-banner-copy">
          <div class="eyebrow">SPIRE ASCENT 2.0 · 12 FLOORS</div>
          <h2>Choose Your Climber</h2>
        </div>
      </div>
      <p class="sub-hdr">Each class has its own card pool, starter relic & combat mechanic</p>
      <div class="node-grid">
        {#each SPIRE_CLASSES as cls (cls.id)}
          <button
            class="class-btn"
            style:--cc={cls.color}
            onclick={() => startRunWithClass(cls.id)}
          >
            <span class="cls-ic">{cls.icon}</span>
            <div class="cls-b">
              <strong>{cls.name}</strong>
              <span>{cls.desc}</span>
            </div>
          </button>
        {/each}
      </div>
    </div>
  {:else}
    <!-- Top Status Strip -->
    <div class="sp-top">
      <div class="sp-pill">Floor <strong>{floor}/{MAX_SPIRE_FLOORS}</strong></div>
      <div class="sp-pill hp">♥ {hp}/{maxHp}</div>
      <div class="sp-pill gold">${gold}</div>
      <button class="sp-pill deck-btn" onclick={() => (showDeckModal = true)}>
        🃏 Deck ({deck.length})
      </button>
    </div>

    <!-- Relics & Potions Strip -->
    <div class="belt-row">
      <div class="relic-strip">
        {#each relics as r (r.id)}
          <span class="relic-pip" title={`${r.name}: ${r.desc}`}>{r.icon} {r.name}</span>
        {/each}
      </div>
      {#if potions.length > 0}
        <div class="potion-strip">
          {#each potions as p (p.uid)}
            <button
              class="pot-btn"
              disabled={screen !== 'combat'}
              title={p.desc}
              onclick={() => usePotion(p)}
            >
              {p.icon} {p.name}
            </button>
          {/each}
        </div>
      {/if}
    </div>

    {#if screen === 'map'}
      <div class="center-panel">
        <div class="eyebrow">FLOOR {floor} OF {MAX_SPIRE_FLOORS}</div>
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
    {:else if screen === 'event' && currentEvent}
      <div class="center-panel">
        <div class="eyebrow">❓ MYSTERY CHAMBER</div>
        <div class="ev-ic">{currentEvent.icon}</div>
        <h2>{currentEvent.title}</h2>
        <p class="ev-body">{currentEvent.body}</p>
        {#if eventResult}
          <div class="ev-res">{eventResult}</div>
          <button class="pill-btn primary" onclick={advanceFloor}>Continue Climb →</button>
        {:else}
          <div class="node-grid">
            {#each currentEvent.options as opt}
              <button class="mini-card" onclick={() => resolveEvent(opt)}>
                <strong>{opt.label}</strong>
                <span>{opt.desc}</span>
              </button>
            {/each}
          </div>
        {/if}
      </div>
    {:else if screen === 'campfire'}
      <div class="center-panel">
        <div class="eyebrow">🔥 CAMPFIRE</div>
        <h2>Rest or Forge</h2>
        <button class="pill-btn primary" onclick={campfireRest}>
          ♥ Rest (+{Math.round(maxHp * 0.35)} HP)
        </button>
        <div class="sub-hdr">Or tap a card to Upgrade:</div>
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
        {#if showRemovePicker}
          <div class="sub-hdr">Tap a card to permanently remove ($45):</div>
          <div class="upg-grid">
            {#each deck as card (card.uid)}
              <button class="mini-card" onclick={() => removeCardFromDeck(card)}>
                <strong>{card.icon} {card.name}</strong>
                <span>{card.desc}</span>
              </button>
            {/each}
          </div>
          <button class="pill-btn" onclick={() => (showRemovePicker = false)}>Cancel</button>
        {:else}
          <div class="upg-grid">
            {#each shopCards as item (item.card.uid)}
              <button class={['mini-card', `t-${item.card.type}`]} disabled={gold < item.cost} onclick={() => buyShopCard(item)}>
                <div style="display:flex;justify-content:space-between;">
                  <strong>{item.card.icon} {item.card.name}</strong>
                  <span style="color:#facc15;font-weight:800">${item.cost}</span>
                </div>
                <span>{item.card.desc}</span>
              </button>
            {/each}
          </div>
          <div class="shop-extras">
            {#if shopPotion}
              <button
                class="pill-btn"
                disabled={gold < shopPotion.cost || potions.length >= 2}
                onclick={buyShopPotion}
              >
                {shopPotion.potion.icon} {shopPotion.potion.name} (${shopPotion.cost})
              </button>
            {/if}
            <button
              class="pill-btn"
              disabled={removedInShop || gold < 45 || deck.length <= 5}
              onclick={() => (showRemovePicker = true)}
            >
              ✂ Remove Card ($45)
            </button>
          </div>
          <button class="pill-btn primary" onclick={advanceFloor}>Leave Shop →</button>
        {/if}
      </div>
    {:else if screen === 'reward'}
      <div class="center-panel">
        <div class="eyebrow">VICTORY · +${rewardGold} GOLD{rewardPotion ? ` · +${rewardPotion.icon}` : ''}</div>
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
      {#if combatMsg}
        <div class="sp-banner">{combatMsg}</div>
      {/if}

      <!-- Enemies -->
      <div class="combat-enemies">
        {#each enemies as e, idx (e.id)}
          {#if e.hp > 0}
            <button
              class={['sp-enemy', selectedEnemyIdx === idx && 'targeted', e.boss && 'boss', hitEnemyIds[e.id] && 'hit-flash']}
              onclick={() => (selectedEnemyIdx = idx)}
            >
              <div class="popup-layer">
                {#each popups.filter((p) => p.targetKey === e.id) as pop (pop.id)}
                  <span class={['float-pop', `fp-${pop.kind}`]} style:--ox={`${pop.offsetX}px`}>
                    {pop.text}
                  </span>
                {/each}
              </div>
              <div class="intent">
                {e.intentKind === 'attack'
                  ? `⚔ ${e.weak > 0 ? Math.floor(e.intentVal * 0.75) : e.intentVal}`
                  : `🛡 +${e.intentVal}`}
              </div>
              <div class="en-ic">{e.icon}</div>
              <div class="en-nm">{e.name}</div>
              <div class="hp-bar"><div class="hp-fill" style:width={`${(e.hp / e.maxHp) * 100}%`}></div></div>
              <div class="en-st">
                {e.hp}/{e.maxHp}
                {#if e.block > 0}<span class="st-b">🛡{e.block}</span>{/if}
                {#if e.vuln > 0}<span class="st-v">V{e.vuln}</span>{/if}
                {#if e.weak > 0}<span class="st-w">W{e.weak}</span>{/if}
                {#if e.poison > 0}<span class="st-p">☠{e.poison}</span>{/if}
              </div>
            </button>
          {:else if popups.some((p) => p.targetKey === e.id)}
            <div class="sp-enemy-ghost">
              <div class="popup-layer">
                {#each popups.filter((p) => p.targetKey === e.id) as pop (pop.id)}
                  <span class={['float-pop', `fp-${pop.kind}`]} style:--ox={`${pop.offsetX}px`}>
                    {pop.text}
                  </span>
                {/each}
              </div>
            </div>
          {/if}
        {/each}
      </div>

      <!-- Lightning Orbs Bar (Defect or orb cards) -->
      {#if classId === 'defect' || orbs > 0}
        <div class="orb-bar">
          {#each [0, 1, 2] as slot}
            <div class={['orb-slot', slot < orbs && 'filled']}>
              {#if slot < orbs}⚡{orbPassiveDmg()}{:else}○{/if}
            </div>
          {/each}
          {#if focus > 0}<span class="s-tag blk">🔋 +{focus} Focus</span>{/if}
        </div>
      {/if}

      <!-- Player Combat Bar -->
      <div class={['hero-status', heroHitFlash && 'hit-flash']}>
        <div class="popup-layer hero-pop-layer">
          {#each popups.filter((p) => p.targetKey === 'hero') as pop (pop.id)}
            <span class={['float-pop', `fp-${pop.kind}`]} style:--ox={`${pop.offsetX}px`}>
              {pop.text}
            </span>
          {/each}
        </div>
        <div class="energy-orb">{energy}/{maxEnergy}⚡</div>
        <div class="status-tags">
          {#if block > 0}<span class="s-tag blk">🛡 {block}</span>{/if}
          {#if strength > 0}<span class="s-tag str">🔥 +{strength} Str</span>{/if}
          {#if dexterity > 0}<span class="s-tag blk">👟 +{dexterity} Dex</span>{/if}
          {#if metallicize > 0}<span class="s-tag blk">⚙ +{metallicize}/t</span>{/if}
          {#if fumes > 0}<span class="s-tag psn">☠ +{fumes}/t</span>{/if}
          {#if demonForm > 0}<span class="s-tag str">😈 +{demonForm}/t</span>{/if}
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
        <span>Turn {turnNum}</span>
        <span>Discard: {discardPile.length}</span>
      </div>
    {/if}
  {/if}

  {#if showDeckModal}
    <div class="over-mask" role="dialog" aria-label="Deck Viewer">
      <div class="over-card deck-modal">
        <div class="eyebrow">YOUR DECK ({deck.length} CARDS)</div>
        <div class="deck-list">
          {#each deck as c (c.uid)}
            <div class={['deck-item', `t-${c.type}`]}>
              <span><strong>{c.cost}⚡</strong> {c.icon} {c.name}</span>
              <small>{c.desc}</small>
            </div>
          {/each}
        </div>
        <button class="pill-btn primary" onclick={() => (showDeckModal = false)}>Close</button>
      </div>
    </div>
  {/if}

  {#if screen === 'won' || screen === 'lost'}
    <div class="over-mask">
      <div class="over-card">
        <h2>{screen === 'won' ? '👑 Spire Conquered!' : 'Defeated'}</h2>
        <p>Reached Floor {floor}/{MAX_SPIRE_FLOORS} · {deck.length} Cards · {relics.length} Relics</p>
        <button class="pill-btn primary" onclick={() => (screen = 'class')}>Climb Again</button>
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
    gap: 6px;
    background: radial-gradient(ellipse at 50% 0%, #1e1330 0%, #070812 72%);
    position: relative;
    overflow: hidden;
  }

  .sp-top { display: flex; justify-content: center; gap: 5px; flex-wrap: wrap; }
  .sp-pill {
    padding: 4px 9px; border-radius: 999px; background: var(--surface-2);
    border: 1px solid var(--border); font-size: 11.5px; font-weight: 700;
  }
  .sp-pill.hp { color: #fca5a5; border-color: rgba(239, 68, 68, 0.4); }
  .sp-pill.gold { color: #facc15; border-color: rgba(250, 204, 21, 0.4); }
  .sp-pill.deck-btn { color: #93c5fd; border-color: rgba(56, 189, 248, 0.45); }

  .belt-row {
    display: flex; flex-direction: column; gap: 4px; align-items: center;
  }

  .relic-strip, .potion-strip {
    display: flex; gap: 5px; justify-content: center; flex-wrap: wrap;
  }
  .relic-pip {
    font-size: 10px; padding: 2px 7px; border-radius: 999px;
    background: rgba(168, 85, 247, 0.16); border: 1px solid rgba(168, 85, 247, 0.4); color: #e9d5ff;
  }

  .pot-btn {
    font-size: 10.5px; font-weight: 800; padding: 3px 9px; border-radius: 999px;
    background: rgba(16, 185, 129, 0.18); border: 1px solid #34d399; color: #a7f3d0;
  }
  .pot-btn:disabled { opacity: 0.5; }

  .sp-banner {
    text-align: center; font-size: 11.5px; font-weight: 800; color: #fde047;
    background: rgba(250, 204, 21, 0.14); border: 1px solid rgba(250, 204, 21, 0.35);
    border-radius: 8px; padding: 3px 8px;
  }

  .center-panel {
    flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center;
    gap: 11px; width: 100%; max-width: 390px; margin: 0 auto; overflow-y: auto;
  }
  .class-select-panel {
    justify-content: flex-start;
    padding-top: 2px;
  }

  .hero-banner {
    position: relative;
    width: 100%;
    height: 146px;
    border-radius: 16px;
    overflow: hidden;
    border: 1px solid rgba(255, 255, 255, 0.14);
    box-shadow: 0 10px 26px rgba(0, 0, 0, 0.52);
    flex-shrink: 0;
  }
  .hero-banner-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
    filter: saturate(1.12) contrast(1.04);
  }
  .hero-banner-scrim {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      to bottom,
      rgba(12, 8, 24, 0.14) 0%,
      rgba(12, 8, 24, 0.45) 52%,
      rgba(7, 8, 18, 0.94) 100%
    );
  }
  .hero-banner-copy {
    position: absolute;
    left: 14px;
    right: 14px;
    bottom: 11px;
    text-align: center;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .hero-banner-copy h2 {
    margin: 0;
    font-size: 22px;
    text-shadow: 0 2px 10px rgba(0, 0, 0, 0.75);
  }

  .eyebrow { font-size: 11px; font-weight: 900; letter-spacing: 0.1em; color: #facc15; }
  .center-panel h2 { margin: 0; font-size: 21px; }
  .sub-hdr { font-size: 12px; color: var(--text-muted); text-align: center; margin: 0; }

  .class-btn {
    display: flex; align-items: center; gap: 14px; padding: 14px; border-radius: 16px;
    background: var(--surface-2); border: 2px solid var(--cc); text-align: left; width: 100%;
  }
  .cls-ic { font-size: 28px; }
  .cls-b { display: flex; flex-direction: column; gap: 2px; }
  .cls-b strong { font-size: 16px; }
  .cls-b span { font-size: 11.5px; color: var(--text-muted); }

  .node-grid { display: flex; flex-direction: column; gap: 9px; width: 100%; }
  .node-btn {
    display: flex; align-items: center; gap: 14px; padding: 14px; border-radius: 15px;
    background: var(--surface-2); border: 1.5px solid var(--border); font-size: 15.5px;
  }
  .node-btn.n-elite { border-color: #a855f7; }
  .node-btn.n-event { border-color: #38bdf8; }
  .node-btn.n-midboss, .node-btn.n-boss { border-color: #ef4444; background: rgba(239, 68, 68, 0.16); }
  .node-btn.n-campfire { border-color: #fb923c; }
  .node-btn.n-shop { border-color: #facc15; }
  .n-ic { font-size: 22px; }

  .ev-ic { font-size: 42px; line-height: 1; }
  .ev-body { font-size: 13px; color: var(--text-muted); text-align: center; margin: 0; line-height: 1.4; }
  .ev-res {
    padding: 10px 14px; border-radius: 12px; background: rgba(56, 189, 248, 0.15);
    border: 1px solid #38bdf8; font-weight: 700; font-size: 13px; text-align: center;
  }

  .upg-grid { display: flex; flex-direction: column; gap: 7px; width: 100%; }
  .mini-card {
    padding: 10px 12px; border-radius: 12px; background: var(--surface-2);
    border: 1.5px solid var(--border); text-align: left; display: flex; flex-direction: column; gap: 2px;
  }
  .mini-card.t-attack { border-color: #f43f5e; }
  .mini-card.t-skill { border-color: #38bdf8; }
  .mini-card.t-power { border-color: #a855f7; }
  .mini-card span { font-size: 11.5px; color: var(--text-muted); }
  .e-cost { color: #facc15; font-weight: 900; }

  .shop-extras { display: flex; gap: 8px; width: 100%; }
  .shop-extras .pill-btn { flex: 1; font-size: 11.5px; }

  .combat-enemies { display: flex; justify-content: center; gap: 10px; margin: auto 0; }
  .sp-enemy {
    position: relative;
    flex: 1; max-width: 155px; background: var(--surface); border: 1.5px solid var(--border);
    border-radius: 14px; padding: 9px; display: flex; flex-direction: column; align-items: center; gap: 4px;
    transition: border-color 140ms ease, box-shadow 140ms ease;
  }
  .sp-enemy-ghost {
    position: relative;
    width: 0;
    height: 90px;
    pointer-events: none;
  }
  .sp-enemy.targeted { border-color: #facc15; box-shadow: 0 0 16px rgba(250, 204, 21, 0.25); }
  .sp-enemy.boss { border-color: #ef4444; }
  .sp-enemy.hit-flash, .hero-status.hit-flash {
    animation: spHitFlash 220ms ease-out;
  }

  .popup-layer {
    position: absolute;
    inset: 0;
    pointer-events: none;
    overflow: visible;
    z-index: 25;
  }
  .hero-pop-layer {
    top: -12px;
  }
  .float-pop {
    position: absolute;
    left: 50%;
    top: 18%;
    transform: translateX(calc(-50% + var(--ox, 0px)));
    font-size: 14px;
    font-weight: 900;
    letter-spacing: 0.02em;
    white-space: nowrap;
    text-shadow: 0 2px 6px rgba(0, 0, 0, 0.88), 0 0 2px rgba(0, 0, 0, 0.9);
    animation: spFloatUp 860ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
    pointer-events: none;
  }
  .fp-dmg { color: #fb7185; font-size: 16px; }
  .fp-block { color: #7dd3fc; }
  .fp-orb { color: #fde047; font-size: 15px; }
  .fp-poison { color: #4ade80; }
  .fp-heal { color: #34d399; font-size: 15px; }
  .fp-buff { color: #fb923c; }

  @keyframes spFloatUp {
    0% {
      opacity: 0;
      transform: translate(calc(-50% + var(--ox, 0px)), 8px) scale(0.8);
    }
    18% {
      opacity: 1;
      transform: translate(calc(-50% + var(--ox, 0px)), -6px) scale(1.1);
    }
    100% {
      opacity: 0;
      transform: translate(calc(-50% + var(--ox, 0px)), -44px) scale(0.95);
    }
  }

  @keyframes spHitFlash {
    0% {
      transform: translateX(0);
      box-shadow: inset 0 0 0 99px rgba(244, 63, 94, 0.28), 0 0 18px rgba(244, 63, 94, 0.55);
      border-color: #fb7185;
    }
    30% { transform: translateX(-4px); }
    65% { transform: translateX(3px); }
    100% { transform: translateX(0); }
  }
  .intent { font-size: 12px; font-weight: 900; color: #fca5a5; background: rgba(239, 68, 68, 0.18); padding: 2px 8px; border-radius: 6px; }
  .en-ic { font-size: 34px; line-height: 1.1; }
  .en-nm { font-size: 12.5px; font-weight: 800; }
  .hp-bar { width: 100%; height: 6px; border-radius: 999px; background: rgba(255, 255, 255, 0.12); overflow: hidden; }
  .hp-fill { height: 100%; background: #ef4444; transition: width 160ms ease; }
  .en-st { font-size: 11px; color: var(--text-muted); display: flex; gap: 5px; font-weight: 700; }
  .st-b { color: #38bdf8; }
  .st-v { color: #f97316; }
  .st-w { color: #c084fc; }
  .st-p { color: #22c55e; }

  .orb-bar {
    display: flex; justify-content: center; align-items: center; gap: 8px;
  }
  .orb-slot {
    width: 36px; height: 36px; border-radius: 50%;
    border: 1.5px dashed rgba(56, 189, 248, 0.45);
    display: flex; align-items: center; justify-content: center;
    font-size: 11px; font-weight: 900; color: rgba(148, 163, 184, 0.6);
  }
  .orb-slot.filled {
    border-style: solid; border-color: #38bdf8;
    background: radial-gradient(circle, rgba(56, 189, 248, 0.45), rgba(14, 116, 144, 0.25));
    color: #e0f2fe;
    box-shadow: 0 0 12px rgba(56, 189, 248, 0.5);
  }

  .hero-status {
    position: relative;
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    background: rgba(8, 12, 22, 0.72); border: 1px solid var(--border); border-radius: 14px; padding: 6px 10px;
  }
  .energy-orb {
    padding: 5px 10px; border-radius: 999px; background: #eab308; color: #0f172a;
    font-size: 14px; font-weight: 900; flex-shrink: 0;
  }
  .status-tags { display: flex; gap: 4px; flex-wrap: wrap; flex: 1; }
  .s-tag { font-size: 10.5px; font-weight: 800; padding: 2px 6px; border-radius: 6px; }
  .s-tag.blk { background: rgba(56, 189, 248, 0.2); color: #7dd3fc; }
  .s-tag.str { background: rgba(249, 115, 22, 0.22); color: #fdba74; }
  .s-tag.psn { background: rgba(34, 197, 94, 0.2); color: #86efac; }

  .sp-hand {
    display: flex; gap: 5px; overflow-x: auto; padding: 6px 2px;
  }

  .sp-card {
    min-width: 72px; max-width: 106px; flex: 1; border-radius: 11px; padding: 6px 5px;
    background: linear-gradient(160deg, var(--surface-2), var(--surface));
    border: 1.5px solid var(--border); display: flex; flex-direction: column; gap: 3px; text-align: left;
    transition: transform 100ms ease, opacity 120ms ease;
  }
  .sp-card:active:not(.unplayable) { transform: translateY(-6px) scale(0.97); }
  .sp-card.t-attack { border-color: #f43f5e; }
  .sp-card.t-skill { border-color: #38bdf8; }
  .sp-card.t-power { border-color: #a855f7; }
  .sp-card.unplayable { opacity: 0.36; }

  .sc-top { display: flex; justify-content: space-between; align-items: center; }
  .sc-cost {
    width: 19px; height: 19px; border-radius: 50%; background: #facc15; color: #0f172a;
    font-size: 11px; font-weight: 900; display: flex; align-items: center; justify-content: center;
  }
  .sc-ic { font-size: 15px; }
  .sc-name { font-size: 11.5px; font-weight: 800; line-height: 1.1; }
  .sc-desc { font-size: 9.8px; color: var(--text-muted); line-height: 1.2; }

  .pile-counts {
    display: flex; justify-content: space-between; font-size: 11px; color: var(--text-muted); padding: 0 4px;
  }

  .over-mask {
    position: absolute; inset: 0; background: rgba(3, 6, 14, 0.84); backdrop-filter: blur(6px);
    display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 30;
  }
  .over-card {
    background: var(--surface); border: 1px solid var(--border); border-radius: 20px;
    padding: 20px; width: 100%; max-width: 340px; text-align: center; display: flex; flex-direction: column; gap: 10px;
  }
  .over-card h2 { margin: 0; font-size: 22px; }
  .over-card p { margin: 0; color: var(--text-muted); font-size: 13px; }

  .deck-modal { max-height: 82%; }
  .deck-list {
    display: flex; flex-direction: column; gap: 6px; max-height: 360px; overflow-y: auto; text-align: left;
  }
  .deck-item {
    padding: 7px 10px; border-radius: 9px; background: var(--surface-2); border-left: 3px solid var(--border);
    display: flex; flex-direction: column; gap: 2px; font-size: 12px;
  }
  .deck-item.t-attack { border-left-color: #f43f5e; }
  .deck-item.t-skill { border-left-color: #38bdf8; }
  .deck-item.t-power { border-left-color: #a855f7; }
  .deck-item small { color: var(--text-muted); font-size: 10.5px; }
</style>
