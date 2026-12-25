<script lang="ts">
  import { suitSymbol } from '../cards/types';
  import {
    applyTarotToDeck,
    BOSS_BLINDS,
    createStandardPokerDeck,
    detectPokerHand,
    evaluatePlayedHand,
    getBlindTarget,
    INITIAL_HAND_LEVELS,
    JOKER_CATALOG,
    PLANET_CATALOG,
    pokerRankLabel,
    STARTING_DECKS,
    TAROT_CATALOG,
    VOUCHER_CATALOG,
    type BossBlindDef,
    type HandLevelInfo,
    type HandType,
    type JokerDef,
    type PlanetDef,
    type PokerCard,
    type RunScalers,
    type StartingDeckDef,
    type TarotDef,
    type VoucherDef
  } from '../roguelike/jokerPoker';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    onScoreRecord?: (score: number, won: boolean) => void;
  }

  let { onScoreRecord }: Props = $props();

  let phase = $state<'deck-select' | 'playing' | 'scoring' | 'shop' | 'won' | 'lost'>('deck-select');
  let activeDeckId = $state<StartingDeckDef['id']>('red');
  let ante = $state(1);
  let blindIdx = $state<0 | 1 | 2>(0);
  let bossBlind = $state<BossBlindDef>(BOSS_BLINDS[0]);
  let targetScore = $state(300);
  let roundScore = $state(0);
  let baseHands = $state(4);
  let baseDiscards = $state(3);
  let handsLeft = $state(4);
  let discardsLeft = $state(3);
  let money = $state(4);
  let maxJokers = $state(5);

  let masterDeck = $state<PokerCard[]>([]);
  let drawPile = $state<PokerCard[]>([]);
  let hand = $state<PokerCard[]>([]);
  let selectedIds = $state<Set<string>>(new Set());
  let sortMode = $state<'rank' | 'suit'>('rank');
  let showRunInfo = $state(false);

  let jokers = $state<JokerDef[]>([]);
  let vouchers = $state<Set<string>>(new Set());
  let handLevels = $state<Record<HandType, HandLevelInfo>>(structuredClone(INITIAL_HAND_LEVELS));
  let scalers = $state<RunScalers>({ greenMult: 0, vampireMult: 1, constellationMult: 1, hologramMult: 1 });

  // Scoring animation display
  let displayChips = $state(0);
  let displayMult = $state(0);
  let displayHandName = $state('');
  let activePopText = $state<string | null>(null);
  let activeJokerId = $state<string | null>(null);
  let activeCardId = $state<string | null>(null);

  // Shop inventory
  let shopJokers = $state<JokerDef[]>([]);
  let shopPlanets = $state<PlanetDef[]>([]);
  let shopTarots = $state<TarotDef[]>([]);
  let shopVoucher = $state<VoucherDef | null>(null);
  let rerollCost = $state(4);
  let shopMsg = $state<string | null>(null);

  function shuffle<T>(arr: T[]): T[] {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function sortHand(cards: PokerCard[]): PokerCard[] {
    const suitOrder = { spades: 0, hearts: 1, clubs: 2, diamonds: 3 };
    return cards.slice().sort((a, b) =>
      sortMode === 'rank'
        ? b.rank - a.rank || suitOrder[a.suit] - suitOrder[b.suit]
        : suitOrder[a.suit] - suitOrder[b.suit] || b.rank - a.rank
    );
  }

  function setSortMode(mode: 'rank' | 'suit') {
    if (sortMode === mode) return;
    sortMode = mode;
    hand = sortHand(hand);
    haptics.tap();
    sound.tap();
  }

  function drawToFull() {
    const needed = 8 - hand.length;
    if (needed <= 0) return;
    const drawn = drawPile.slice(0, needed);
    drawPile = drawPile.slice(drawn.length);
    hand = sortHand([...hand, ...drawn]);
  }

  function startBlind(nextAnte: number, nextBlind: 0 | 1 | 2) {
    ante = nextAnte;
    blindIdx = nextBlind;
    const boss = nextBlind === 2 ? BOSS_BLINDS[(nextAnte - 1) % BOSS_BLINDS.length] : undefined;
    if (boss) bossBlind = boss;
    targetScore = getBlindTarget(nextAnte, nextBlind, boss);
    roundScore = 0;
    handsLeft = baseHands;
    discardsLeft = boss?.zeroDiscards ? 0 : baseDiscards;
    selectedIds = new Set();
    drawPile = shuffle(masterDeck);
    hand = [];
    drawToFull();
    displayChips = 0;
    displayMult = 0;
    displayHandName = '';
    activePopText = null;
    activeCardId = null;
    activeJokerId = null;
    phase = 'playing';
  }

  function startRunWithDeck(deckId: StartingDeckDef['id']) {
    activeDeckId = deckId;
    masterDeck = createStandardPokerDeck(deckId);
    jokers = [];
    vouchers = new Set();
    handLevels = structuredClone(INITIAL_HAND_LEVELS);
    scalers = { greenMult: 0, vampireMult: 1, constellationMult: 1, hologramMult: 1 };
    baseHands = deckId === 'blue' ? 5 : 4;
    baseDiscards = deckId === 'red' ? 4 : 3;
    money = deckId === 'yellow' ? 14 : 4;
    maxJokers = 5;
    haptics.drop();
    sound.chime();
    startBlind(1, 0);
  }

  function rollShop() {
    const owned = new Set(jokers.map((j) => j.id));
    const availJokers = shuffle(JOKER_CATALOG.filter((j) => !owned.has(j.id)));
    shopJokers = availJokers.slice(0, vouchers.has('overstock') ? 3 : 2);
    shopPlanets = shuffle(PLANET_CATALOG).slice(0, 2);
    shopTarots = shuffle(TAROT_CATALOG).slice(0, 1);
    const availV = VOUCHER_CATALOG.filter((v) => !vouchers.has(v.id));
    shopVoucher = availV.length > 0 ? availV[Math.floor(Math.random() * availV.length)] : null;
  }

  function openShop() {
    const blindReward = blindIdx === 0 ? 3 : blindIdx === 1 ? 4 : 5;
    const interest = Math.min(5, Math.floor(money / 5));
    money += blindReward + handsLeft + interest;
    rerollCost = 4;
    shopMsg = `+$${blindReward} Blind · +$${handsLeft} Hands · +$${interest} Interest`;
    rollShop();
    phase = 'shop';
  }

  function toggleSelect(id: string) {
    if (phase !== 'playing') return;
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else if (next.size < 5) next.add(id);
    else { haptics.illegal(); return; }
    selectedIds = next;
    haptics.tap();
    sound.tap();
  }

  let selectedCards = $derived(hand.filter((c) => selectedIds.has(c.id)));
  let previewHand = $derived.by(() => {
    if (selectedCards.length === 0) return null;
    const det = detectPokerHand(selectedCards, jokers);
    const info = handLevels[det.handType];
    return { name: info.name, level: info.level, chips: info.chips, mult: info.mult };
  });

  function handleDiscard() {
    if (phase !== 'playing' || discardsLeft <= 0 || selectedIds.size === 0) return;
    discardsLeft -= 1;
    if (jokers.some((j) => j.id === 'green')) {
      scalers.greenMult = Math.max(0, scalers.greenMult - 1);
    }
    hand = hand.filter((c) => !selectedIds.has(c.id));
    selectedIds = new Set();
    drawToFull();
    haptics.tap();
    sound.flip();
  }

  async function handlePlayHand() {
    if (phase !== 'playing' || selectedCards.length === 0) return;
    const curBoss = blindIdx === 2 ? bossBlind : undefined;
    if (curBoss?.mustPlay5 && selectedCards.length !== 5) {
      haptics.illegal();
      sound.illegal();
      activePopText = 'Boss requires 5 cards!';
      setTimeout(() => (activePopText = null), 1200);
      return;
    }

    phase = 'scoring';
    const isFirstHand = handsLeft === baseHands;
    handsLeft -= 1;
    if (jokers.some((j) => j.id === 'green')) {
      scalers.greenMult += 2;
    }

    const played = selectedCards.slice();
    const held = hand.filter((c) => !selectedIds.has(c.id));
    const res = evaluatePlayedHand({
      played,
      held,
      jokers,
      handLevels,
      handsLeftAfter: handsLeft,
      isFirstHandOfRound: isFirstHand,
      discardsLeft,
      money,
      scalers,
      boss: curBoss
    });
    handLevels[res.handType].playedCount += 1;

    displayHandName = res.handName;
    displayChips = res.baseChips;
    displayMult = res.baseMult;

    for (const step of res.steps) {
      displayChips = step.chips;
      displayMult = step.mult;
      activePopText = step.label;
      activeJokerId = step.jokerId ?? null;
      activeCardId = step.cardId ?? null;
      haptics.tap();
      sound.chime();
      await new Promise((r) => setTimeout(r, 145));
    }

    activeJokerId = null;
    activeCardId = null;
    activePopText = `+${res.totalScore.toLocaleString()}!`;
    roundScore += res.totalScore;
    money += res.goldEarned;
    if (res.clonedCard) {
      masterDeck = [...masterDeck, res.clonedCard];
      scalers.hologramMult = Math.round((scalers.hologramMult + 0.25) * 100) / 100;
    }
    haptics.drop();
    sound.move();

    if (res.shatteredIds.length > 0) {
      const sh = new Set(res.shatteredIds);
      masterDeck = masterDeck.filter((c) => !sh.has(c.id));
    }

    await new Promise((r) => setTimeout(r, 400));
    activePopText = null;

    if (roundScore >= targetScore) {
      haptics.win();
      sound.win();
      if (ante >= 8 && blindIdx === 2) {
        phase = 'won';
        onScoreRecord?.(roundScore, true);
      } else {
        openShop();
      }
      return;
    }

    if (handsLeft <= 0) {
      phase = 'lost';
      haptics.illegal();
      sound.illegal();
      onScoreRecord?.(ante * 1000 + roundScore, false);
      return;
    }

    hand = held;
    selectedIds = new Set();
    drawToFull();
    phase = 'playing';
  }

  function buyJoker(j: JokerDef) {
    if (money < j.cost || jokers.length >= maxJokers) { haptics.illegal(); return; }
    money -= j.cost;
    jokers = [...jokers, j];
    shopJokers = shopJokers.filter((x) => x.id !== j.id);
    haptics.drop();
    sound.chime();
  }

  function sellJoker(id: string) {
    const j = jokers.find((x) => x.id === id);
    if (!j) return;
    money += Math.max(1, Math.floor(j.cost / 2));
    jokers = jokers.filter((x) => x.id !== id);
    haptics.tap();
  }

  function buyPlanet(p: PlanetDef) {
    if (money < p.cost) { haptics.illegal(); return; }
    money -= p.cost;
    const info = handLevels[p.hand];
    info.level += 1;
    info.chips += info.chipsPerLv;
    info.mult += info.multPerLv;
    handLevels = { ...handLevels };
    scalers.constellationMult = Math.round((scalers.constellationMult + 0.2) * 100) / 100;
    shopPlanets = shopPlanets.filter((x) => x.id !== p.id);
    shopMsg = `${info.name} → Lv.${info.level} (${info.chips} × ${info.mult})`;
    haptics.drop();
    sound.chime();
  }

  function buyTarot(t: TarotDef) {
    if (money < t.cost) { haptics.illegal(); return; }
    money -= t.cost;
    const res = applyTarotToDeck(masterDeck, t.id);
    shopMsg = res.msg;
    if (res.addedCard) {
      scalers.hologramMult = Math.round((scalers.hologramMult + 0.25) * 100) / 100;
    }
    masterDeck = [...masterDeck];
    shopTarots = shopTarots.filter((x) => x.id !== t.id);
    haptics.drop();
    sound.chime();
  }

  function buyVoucher(v: VoucherDef) {
    if (money < v.cost) { haptics.illegal(); return; }
    money -= v.cost;
    const next = new Set(vouchers);
    next.add(v.id);
    vouchers = next;
    if (v.id === 'grabber') baseHands += 1;
    if (v.id === 'wasteful') baseDiscards += 1;
    if (v.id === 'crystal') maxJokers = 6;
    shopVoucher = null;
    shopMsg = `Redeemed ${v.name}!`;
    haptics.win();
    sound.win();
  }

  function nextBlindFromShop() {
    if (blindIdx < 2) startBlind(ante, (blindIdx + 1) as 0 | 1 | 2);
    else startBlind(ante + 1, 0);
  }
</script>

<div class="jp-wrap">
  {#if phase === 'deck-select'}
    <div class="deck-select">
      <div class="jp-hero-banner">
        <img src="./art/banner-joker-poker.jpg" alt="Joker Poker" class="jp-hero-img" />
        <div class="jp-hero-scrim"></div>
        <div class="ds-head">
          <div class="ds-eyebrow">POKER ROGUELIKE · 36 JOKERS</div>
          <h2>Choose Your Deck</h2>
        </div>
      </div>
      <p class="ds-sub">Beat 8 Antes by combining Jokers, Planet upgrades, Vouchers & Tarot deck mutations.</p>
      <div class="ds-grid">
        {#each STARTING_DECKS as d (d.id)}
          <button class="ds-card" style:--dc={d.color} onclick={() => startRunWithDeck(d.id)}>
            <span class="ds-ic">{d.icon}</span>
            <div class="ds-info">
              <strong>{d.name}</strong>
              <span>{d.desc}</span>
            </div>
          </button>
        {/each}
      </div>
    </div>
  {:else}
    <!-- Top Ante / Score / Money Bar -->
    <div class="jp-top">
      <div class="blind-box">
        <div class="blind-tag">
          ANTE {ante}/8 · {blindIdx === 0 ? 'SMALL BLIND' : blindIdx === 1 ? 'BIG BLIND' : `BOSS: ${bossBlind.name}`}
        </div>
        {#if blindIdx === 2}
          <div class="boss-rule">{bossBlind.desc}</div>
        {/if}
        <div class="score-progress">
          <span>{roundScore.toLocaleString()}</span>
          <span class="slash">/</span>
          <span class="tgt">{targetScore.toLocaleString()}</span>
        </div>
        <div class="prog-track">
          <div
            class="prog-fill"
            style:width={roundScore <= 0 ? '0%' : `${Math.min(100, (roundScore / targetScore) * 100)}%`}
            style:opacity={roundScore <= 0 ? 0 : 1}
          ></div>
        </div>
      </div>

      <div class="meta-pills">
        <div class="m-pill money">${money}</div>
        <div class="m-pill hands">✋ {handsLeft} · 🗑 {discardsLeft}</div>
        <button class="m-pill info-btn" onclick={() => (showRunInfo = true)}>
          Deck ({masterDeck.length})
        </button>
      </div>
    </div>

    <!-- Active Joker Tray -->
    <div class="joker-tray" style:--jcols={maxJokers}>
      {#each jokers as j (j.id)}
        <button
          class={['joker-card', `rar-${j.rarity}`, activeJokerId === j.id && 'firing']}
          style:--jc={j.color}
          onclick={() => { if (phase === 'shop') sellJoker(j.id); }}
          title={`${j.name}: ${j.desc}${phase === 'shop' ? ' (Tap to sell)' : ''}`}
        >
          <span class="j-icon">{j.icon}</span>
          <span class="j-name">{j.name}</span>
          {#if phase === 'shop'}
            <span class="j-sell">Sell +${Math.max(1, Math.floor(j.cost / 2))}</span>
          {/if}
        </button>
      {/each}
      {#each Array(Math.max(0, maxJokers - jokers.length)) as _, i (i)}
        <div class="joker-empty">J</div>
      {/each}
    </div>

    {#if phase === 'shop'}
      <div class="shop-panel">
        <div class="shop-head">
          <h3>✦ SHOP</h3>
          {#if shopMsg}<span class="shop-msg">{shopMsg}</span>{/if}
        </div>

        <div class="shop-section">
          <div class="s-sub">Jokers ({jokers.length}/{maxJokers})</div>
          <div class="shop-row">
            {#each shopJokers as j (j.id)}
              <button class={['shop-item', `rar-${j.rarity}`]} style:--ic={j.color} onclick={() => buyJoker(j)} disabled={money < j.cost || jokers.length >= maxJokers}>
                <div class="si-top"><span class="si-ic">{j.icon}</span><strong>${j.cost}</strong></div>
                <div class="si-name">{j.name}</div>
                <div class="si-desc">{j.desc}</div>
              </button>
            {/each}
          </div>
        </div>

        <div class="shop-section">
          <div class="s-sub">Planets, Tarots & Voucher</div>
          <div class="shop-row">
            {#each shopPlanets as p (p.id)}
              <button class="shop-item planet" onclick={() => buyPlanet(p)} disabled={money < p.cost}>
                <div class="si-top"><span class="si-ic">{p.icon}</span><strong>${p.cost}</strong></div>
                <div class="si-name">{p.name}</div>
                <div class="si-desc">Lv+ {handLevels[p.hand].name}</div>
              </button>
            {/each}
            {#each shopTarots as t (t.id)}
              <button class="shop-item tarot" onclick={() => buyTarot(t)} disabled={money < t.cost}>
                <div class="si-top"><span class="si-ic">{t.icon}</span><strong>${t.cost}</strong></div>
                <div class="si-name">{t.name}</div>
                <div class="si-desc">{t.desc}</div>
              </button>
            {/each}
            {#if shopVoucher}
              <button class="shop-item voucher" onclick={() => buyVoucher(shopVoucher!)} disabled={money < shopVoucher.cost}>
                <div class="si-top"><span class="si-ic">{shopVoucher.icon}</span><strong>${shopVoucher.cost}</strong></div>
                <div class="si-name">{shopVoucher.name}</div>
                <div class="si-desc">{shopVoucher.desc}</div>
              </button>
            {/if}
          </div>
        </div>

        <div class="shop-actions">
          <button
            class="pill-btn"
            disabled={money < rerollCost}
            onclick={() => { money -= rerollCost; rerollCost += 1; rollShop(); haptics.tap(); }}
          >
            🎲 Reroll (${rerollCost})
          </button>
          <button class="pill-btn primary" onclick={nextBlindFromShop}>
            Next Blind →
          </button>
        </div>
      </div>
    {:else}
      <!-- Chips x Mult Scoreboard -->
      <div class="calc-board">
        <div class="hand-label">
          {#if phase === 'scoring'}
            {displayHandName}
          {:else if previewHand}
            {previewHand.name} <span class="lv-tag">Lv.{previewHand.level}</span>
          {:else}
            Select up to 5 cards
          {/if}
        </div>
        <div class="chips-mult-row">
          <div class="cm-box chips">{phase === 'scoring' ? displayChips : (previewHand?.chips ?? 0)}</div>
          <span class="cm-x">×</span>
          <div class="cm-box mult">{phase === 'scoring' ? displayMult : (previewHand?.mult ?? 0)}</div>
        </div>
        {#if activePopText}
          <div class="pop-badge">{activePopText}</div>
        {/if}
      </div>

      <!-- Quick Hand Sort Bar -->
      <div class="hand-toolbar">
        <span class="hand-sel-tag">Selected <strong>{selectedIds.size}/5</strong></span>
        <div class="sort-seg" role="group" aria-label="Sort hand">
          <button
            class={['sort-btn', sortMode === 'rank' && 'active']}
            onclick={() => setSortMode('rank')}
          >
            Sort Rank
          </button>
          <button
            class={['sort-btn', sortMode === 'suit' && 'active']}
            onclick={() => setSortMode('suit')}
          >
            Sort Suit
          </button>
        </div>
      </div>

      <!-- Hand of 8 Cards -->
      <div class="poker-hand">
        {#each hand as card (card.id)}
          {@const isSel = selectedIds.has(card.id)}
          {@const isRed = card.suit === 'hearts' || card.suit === 'diamonds'}
          <button
            class={[
              'p-card',
              isSel && 'selected',
              activeCardId === card.id && 'bouncing',
              card.enhancement !== 'none' && `enh-${card.enhancement}`
            ]}
            onclick={() => toggleSelect(card.id)}
          >
            <div class="pc-corner" style:color={isRed ? '#dc2626' : '#0f172a'}>
              <span class="pc-r">{pokerRankLabel(card.rank)}</span>
              <span class="pc-s">{suitSymbol(card.suit)}</span>
            </div>
            <div class="pc-mid" style:color={isRed ? '#dc2626' : '#0f172a'}>
              {suitSymbol(card.suit)}
            </div>
            {#if card.enhancement !== 'none'}
              <span class="enh-pip">{card.enhancement}</span>
            {/if}
          </button>
        {/each}
      </div>

      <!-- Bottom Action Bar -->
      <div class="jp-actions">
        <button class="pill-btn danger" disabled={phase !== 'playing' || discardsLeft <= 0 || selectedIds.size === 0} onclick={handleDiscard}>
          Discard ({selectedIds.size})
        </button>
        <button class="pill-btn primary" disabled={phase !== 'playing' || selectedIds.size === 0} onclick={handlePlayHand}>
          Play Hand
        </button>
      </div>
    {/if}
  {/if}

  {#if showRunInfo}
    <div class="over-mask" onclick={() => (showRunInfo = false)} role="presentation">
      <div class="over-card wide" onclick={(e) => e.stopPropagation()} role="dialog" tabindex="-1" aria-label="Poker Hand Levels">
        <h3>Poker Hand Levels</h3>
        <div class="hl-list">
          {#each Object.values(handLevels) as hl (hl.name)}
            <div class="hl-row">
              <strong>{hl.name} <span class="lv-tag">Lv.{hl.level}</span></strong>
              <span><b style="color:#60a5fa">{hl.chips}</b> × <b style="color:#fb7185">{hl.mult}</b></span>
            </div>
          {/each}
        </div>
        <button class="pill-btn primary" onclick={() => (showRunInfo = false)}>Close</button>
      </div>
    </div>
  {/if}

  {#if phase === 'won' || phase === 'lost'}
    <div class="over-mask">
      <div class="over-card">
        <h2>{phase === 'won' ? '🏆 Ante 8 Cleared!' : 'Blind Failed'}</h2>
        <p>Reached Ante {ante} · Best Score {roundScore.toLocaleString()}</p>
        <div style="display:flex;gap:8px;">
          <button class="pill-btn" style="flex:1" onclick={() => (phase = 'deck-select')}>Decks</button>
          <button class="pill-btn primary" style="flex:1" onclick={() => startRunWithDeck(activeDeckId)}>Retry</button>
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
  .jp-wrap {
    flex: 1; min-height: 0; display: flex; flex-direction: column; justify-content: space-between;
    padding: 8px 10px calc(10px + var(--safe-bottom)); gap: 8px; background: var(--felt-bg);
    position: relative; overflow: hidden;
  }

  .deck-select {
    flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: flex-start;
    gap: 12px; padding: 6px 8px 12px; overflow-y: auto;
  }
  .jp-hero-banner {
    position: relative;
    width: min(100%, 380px);
    height: 146px;
    border-radius: 16px;
    overflow: hidden;
    border: 1px solid rgba(255, 255, 255, 0.16);
    box-shadow: 0 10px 26px rgba(0, 0, 0, 0.55);
    flex-shrink: 0;
  }
  .jp-hero-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
    filter: saturate(1.12) contrast(1.04);
  }
  .jp-hero-scrim {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      to bottom,
      rgba(6, 12, 18, 0.15) 0%,
      rgba(6, 12, 18, 0.48) 52%,
      rgba(4, 10, 14, 0.94) 100%
    );
  }
  .ds-head {
    position: absolute;
    left: 14px;
    right: 14px;
    bottom: 10px;
    text-align: center;
  }
  .ds-eyebrow { font-size: 11px; font-weight: 900; letter-spacing: 0.1em; color: #facc15; }
  .ds-head h2 { margin: 2px 0 0; font-size: 23px; text-shadow: 0 2px 10px rgba(0, 0, 0, 0.8); }
  .ds-sub { margin: 0; font-size: 12px; color: var(--text-muted); text-align: center; max-width: 340px; }
  .ds-grid { width: min(100%, 380px); display: flex; flex-direction: column; gap: 10px; }
  .ds-card {
    display: flex; align-items: center; gap: 14px; padding: 14px; border-radius: 16px;
    background: rgba(6, 10, 18, 0.78); border: 1.5px solid var(--dc); text-align: left;
    transition: transform 90ms ease;
  }
  .ds-card:active { transform: scale(0.97); }
  .ds-ic {
    width: 44px; height: 44px; border-radius: 12px; background: rgba(255, 255, 255, 0.08);
    color: var(--dc); font-size: 22px; font-weight: 900; display: flex; align-items: center; justify-content: center; flex-shrink: 0;
  }
  .ds-info { display: flex; flex-direction: column; gap: 2px; }
  .ds-info strong { font-size: 16px; }
  .ds-info span { font-size: 12px; color: var(--text-muted); }

  .jp-top { display: flex; gap: 8px; align-items: stretch; }
  .blind-box {
    flex: 1; background: rgba(6, 10, 18, 0.75); border: 1px solid rgba(255, 255, 255, 0.14);
    border-radius: 12px; padding: 7px 10px; display: flex; flex-direction: column; gap: 3px;
  }
  .blind-tag { font-size: 10px; font-weight: 900; letter-spacing: 0.06em; color: #facc15; }
  .boss-rule { font-size: 10.5px; color: #fca5a5; }
  .score-progress { font-size: 18px; font-weight: 900; display: flex; align-items: baseline; gap: 4px; }
  .slash, .tgt { font-size: 13px; color: var(--text-muted); }
  .prog-track { height: 6px; border-radius: 999px; background: rgba(255, 255, 255, 0.12); overflow: hidden; }
  .prog-fill { height: 100%; background: linear-gradient(90deg, #38bdf8, #a855f7, #f43f5e); transition: width 220ms ease, opacity 180ms ease; }

  .meta-pills { display: flex; flex-direction: column; gap: 4px; justify-content: center; }
  .m-pill {
    padding: 3px 9px; border-radius: 8px; background: rgba(6, 10, 18, 0.78);
    border: 1px solid rgba(255, 255, 255, 0.15); font-size: 11.5px; font-weight: 800; text-align: center;
  }
  .m-pill.money { color: #facc15; border-color: rgba(250, 204, 21, 0.4); }
  .m-pill.hands { color: #93c5fd; }
  .m-pill.info-btn { color: #e2e8f0; border-color: rgba(148, 163, 184, 0.4); }

  .joker-tray { display: grid; grid-template-columns: repeat(var(--jcols, 5), 1fr); gap: 5px; flex-shrink: 0; }
  .joker-card, .joker-empty {
    height: 70px; border-radius: 9px; display: flex; flex-direction: column;
    align-items: center; justify-content: center; padding: 4px; text-align: center;
  }
  .joker-empty {
    border: 1.5px dashed rgba(255, 255, 255, 0.16); background: rgba(0, 0, 0, 0.22);
    color: rgba(255, 255, 255, 0.2); font-weight: 900;
  }
  .joker-card {
    background: linear-gradient(160deg, #1e293b, #0f172a); border: 1.5px solid var(--jc);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.45); gap: 2px; transition: transform 120ms ease;
  }
  .joker-card.rar-rare { box-shadow: 0 0 14px rgba(250, 204, 21, 0.35); }
  .joker-card.firing { transform: scale(1.14) translateY(-5px); box-shadow: 0 0 22px var(--jc); }
  .j-icon { font-size: 18px; line-height: 1; }
  .j-name { font-size: 8.5px; font-weight: 800; line-height: 1.1; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
  .j-sell { font-size: 8px; color: #facc15; font-weight: 800; }

  .calc-board {
    background: rgba(6, 10, 18, 0.78); border: 1px solid rgba(255, 255, 255, 0.14);
    border-radius: 16px; padding: 10px 14px; display: flex; flex-direction: column;
    align-items: center; gap: 6px; position: relative;
  }
  .hand-label { font-size: 15px; font-weight: 900; }
  .lv-tag { font-size: 11px; color: #38bdf8; background: rgba(56, 189, 248, 0.16); padding: 1px 6px; border-radius: 6px; }
  .chips-mult-row { display: flex; align-items: center; gap: 10px; }
  .cm-box { min-width: 82px; padding: 6px 12px; border-radius: 10px; font-size: 22px; font-weight: 900; text-align: center; color: #fff; }
  .cm-box.chips { background: #2563eb; box-shadow: 0 4px 14px rgba(37, 99, 235, 0.45); }
  .cm-box.mult { background: #e11d48; box-shadow: 0 4px 14px rgba(225, 29, 72, 0.45); }
  .cm-x { font-size: 20px; font-weight: 900; color: #facc15; }
  .pop-badge {
    position: absolute; top: -12px; right: 12px; padding: 3px 10px; border-radius: 999px;
    background: #facc15; color: #0f172a; font-size: 13px; font-weight: 900; box-shadow: 0 4px 12px rgba(250, 204, 21, 0.5);
  }

  .hand-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 0 2px;
  }
  .hand-sel-tag {
    font-size: 11px;
    color: var(--text-muted);
    font-weight: 700;
  }
  .hand-sel-tag strong { color: #facc15; }
  .sort-seg {
    display: inline-flex;
    padding: 2px;
    border-radius: 999px;
    background: rgba(6, 10, 18, 0.78);
    border: 1px solid rgba(255, 255, 255, 0.16);
    gap: 2px;
  }
  .sort-btn {
    padding: 4px 11px;
    border-radius: 999px;
    border: none;
    background: transparent;
    color: var(--text-muted);
    font-size: 11px;
    font-weight: 800;
    transition: background 140ms ease, color 140ms ease;
  }
  .sort-btn.active {
    background: #facc15;
    color: #0f172a;
    box-shadow: 0 2px 8px rgba(250, 204, 21, 0.35);
  }

  .poker-hand { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 3px; padding: 10px 0 4px; align-items: end; }
  .p-card {
    aspect-ratio: 5 / 7.5; border-radius: 7px; background: linear-gradient(160deg, #ffffff, #e2e8f0);
    border: 1.5px solid #94a3b8; box-shadow: 0 4px 10px rgba(0, 0, 0, 0.45);
    padding: 3px; display: flex; flex-direction: column; justify-content: space-between;
    position: relative; transition: transform 140ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 140ms ease;
  }
  .p-card.selected { transform: translateY(-18px) scale(1.05); border-color: #facc15; box-shadow: 0 0 0 2px #facc15, 0 12px 22px rgba(0, 0, 0, 0.6); z-index: 10; }
  .p-card.bouncing { transform: translateY(-28px) scale(1.12); box-shadow: 0 0 18px #38bdf8; z-index: 20; }
  .p-card.enh-glass { background: linear-gradient(155deg, rgba(224, 242, 254, 0.92), rgba(186, 230, 253, 0.78)); border-color: #38bdf8; }
  .p-card.enh-steel { background: linear-gradient(155deg, #cbd5e1, #94a3b8); }
  .p-card.enh-gold { background: linear-gradient(155deg, #fef08a, #eab308); }
  .p-card.enh-mult { border-color: #f43f5e; }
  .p-card.enh-bonus { border-color: #2563eb; }

  .pc-corner { display: flex; flex-direction: column; align-items: flex-start; line-height: 0.95; font-weight: 900; }
  .pc-r { font-size: clamp(12px, 3.3vw, 16px); }
  .pc-s { font-size: clamp(10px, 2.8vw, 13px); }
  .pc-mid { font-size: clamp(16px, 4.4vw, 24px); line-height: 1; text-align: center; }
  .enh-pip {
    position: absolute; bottom: 2px; left: 2px; right: 2px; font-size: 7.5px; font-weight: 900;
    text-transform: uppercase; background: rgba(15, 23, 42, 0.85); color: #fff; border-radius: 3px; padding: 1px 0;
  }

  .jp-actions { display: flex; gap: 8px; }
  .jp-actions .pill-btn { flex: 1; }

  .shop-panel {
    flex: 1; min-height: 0; overflow-y: auto; background: rgba(6, 10, 18, 0.86);
    border: 1px solid rgba(255, 255, 255, 0.16); border-radius: 16px; padding: 12px;
    display: flex; flex-direction: column; gap: 10px;
  }
  .shop-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .shop-head h3 { margin: 0; font-size: 16px; color: #facc15; }
  .shop-msg { font-size: 11px; color: #34d399; font-weight: 700; }
  .s-sub { font-size: 11px; color: var(--text-muted); font-weight: 700; margin-bottom: 5px; text-transform: uppercase; }
  .shop-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(105px, 1fr)); gap: 7px; }
  .shop-item {
    background: var(--surface-2); border: 1.5px solid var(--ic, var(--border)); border-radius: 12px;
    padding: 8px; text-align: left; display: flex; flex-direction: column; gap: 3px;
  }
  .shop-item.planet { border-color: #38bdf8; }
  .shop-item.tarot { border-color: #c084fc; }
  .shop-item.voucher { border-color: #facc15; background: rgba(250, 204, 21, 0.1); }
  .si-top { display: flex; justify-content: space-between; align-items: center; }
  .si-ic { font-size: 18px; }
  .si-top strong { color: #facc15; font-size: 13px; }
  .si-name { font-size: 12.5px; font-weight: 800; }
  .si-desc { font-size: 10px; color: var(--text-muted); line-height: 1.25; }
  .shop-actions { display: flex; gap: 8px; margin-top: auto; }
  .shop-actions .pill-btn { flex: 1; }

  .over-mask {
    position: absolute; inset: 0; background: rgba(3, 6, 14, 0.82); backdrop-filter: blur(6px);
    display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 30;
  }
  .over-card {
    background: var(--surface); border: 1px solid var(--border); border-radius: 20px;
    padding: 20px; width: 100%; max-width: 330px; text-align: center; display: flex; flex-direction: column; gap: 10px;
  }
  .over-card.wide { max-width: 370px; max-height: 82vh; overflow-y: auto; }
  .over-card h2, .over-card h3 { margin: 0; }
  .over-card p { margin: 0; color: var(--text-muted); font-size: 13px; }
  .hl-list { display: flex; flex-direction: column; gap: 5px; text-align: left; }
  .hl-row {
    display: flex; justify-content: space-between; align-items: center;
    padding: 6px 10px; border-radius: 8px; background: var(--surface-2); font-size: 12.5px;
  }
</style>
