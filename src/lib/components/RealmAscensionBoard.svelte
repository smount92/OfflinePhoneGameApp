<script lang="ts">
  import {
    abdicateRealm,
    BUILDINGS,
    buyBuilding,
    buyFactionUpgrade,
    buyResearchPerk,
    buyRunUpgrade,
    castSpell,
    chooseFaction,
    computeRealmStats,
    FACTION_UNLOCK_COINS,
    FACTIONS,
    formatBigNum,
    formatDuration,
    getBuildingBulkCost,
    getBuildingMilestoneInfo,
    getFactionUpgradeCost,
    getResearchCost,
    getSpellManaCost,
    loadRealmFromStorage,
    reincarnateRealm,
    RESEARCH_PERKS,
    RUN_UPGRADES,
    saveRealmToStorage,
    SPELLS,
    tapTreasury,
    tickRealm,
    toggleSpellAutoCast,
    TROPHIES,
    type BuildingId,
    type BuyMode,
    type FactionId,
    type OfflineReport,
    type RealmSave,
    type ResearchId,
    type SpellId
  } from '../roguelike/realmAscension';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    onScoreRecord?: (score: number, won: boolean) => void;
  }

  type TabId = 'realm' | 'magic' | 'upgrades' | 'prestige';

  interface FloatPop {
    id: number;
    text: string;
    crit: boolean;
    x: number;
    y: number;
  }

  let { onScoreRecord }: Props = $props();

  const initialLoad = loadRealmFromStorage(Date.now());
  let realm = $state<RealmSave>(initialLoad.save);
  let offlineModal = $state<OfflineReport | null>(initialLoad.offline);

  let activeTab = $state<TabId>('realm');
  let buyMode = $state<BuyMode>('1');
  let toast = $state('');
  let confirmPrestige = $state<'abdicate' | 'reincarnate' | null>(null);
  let floatPops = $state<FloatPop[]>([]);
  let popSeq = 0;

  let stats = $derived(computeRealmStats(realm));
  let activeFactionDef = $derived(FACTIONS.find((f) => f.id === realm.faction) ?? null);
  let canChooseFaction = $derived(
    realm.faction === null && (realm.runCoins >= FACTION_UNLOCK_COINS || realm.coins >= FACTION_UNLOCK_COINS)
  );
  let activeSpellEntries = $derived(
    SPELLS.filter((s) => (realm.activeSpells[s.id]?.remainingSec ?? 0) > 0)
  );
  let canReincarnate = $derived(realm.gems >= stats.reincarnationThreshold);
  let reincarnationPct = $derived(
    Math.min(100, (realm.gems / Math.max(1, stats.reincarnationThreshold)) * 100)
  );

  function showToast(msg: string) {
    toast = msg;
    setTimeout(() => {
      if (toast === msg) toast = '';
    }, 2200);
  }

  function announceTrophies(newIds: string[]) {
    if (newIds.length === 0) return;
    haptics.win();
    sound.chime();
    const first = TROPHIES.find((t) => t.id === newIds[0]);
    if (first) {
      showToast(`🏆 Trophy: ${first.name} (+5% income!)`);
    }
  }

  function persistNow() {
    saveRealmToStorage(realm, Date.now());
  }

  // Main 10Hz game loop + 4s auto-save
  $effect(() => {
    let lastMs = Date.now();
    const tickTimer = setInterval(() => {
      const now = Date.now();
      const dt = Math.min(2, (now - lastMs) / 1000);
      lastMs = now;
      const res = tickRealm(realm, dt);
      announceTrophies(res.newTrophies);
    }, 100);

    const saveTimer = setInterval(() => {
      persistNow();
    }, 4000);

    const onHide = () => {
      persistNow();
    };
    window.addEventListener('beforeunload', onHide);
    document.addEventListener('visibilitychange', onHide);

    return () => {
      clearInterval(tickTimer);
      clearInterval(saveTimer);
      window.removeEventListener('beforeunload', onHide);
      document.removeEventListener('visibilitychange', onHide);
      persistNow();
    };
  });

  function handleTap(e: MouseEvent) {
    const res = tapTreasury(realm);
    if (res.crit) {
      haptics.drop();
      sound.chime();
    } else {
      haptics.tap();
      sound.tap();
    }
    announceTrophies(res.newTrophies);

    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const x = Math.max(18, Math.min(82, ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100));
    const y = Math.max(15, Math.min(75, ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100));
    const id = ++popSeq;
    floatPops = [
      ...floatPops.slice(-6),
      {
        id,
        text: `${res.crit ? 'CRIT ' : ''}+${formatBigNum(res.earned)}`,
        crit: res.crit,
        x,
        y
      }
    ];
    setTimeout(() => {
      floatPops = floatPops.filter((p) => p.id !== id);
    }, 750);
  }

  function handleBuyBuilding(id: BuildingId) {
    const res = buyBuilding(realm, id, buyMode);
    if (res.bought > 0) {
      haptics.pickup();
      sound.move();
      announceTrophies(res.newTrophies);
      persistNow();
    } else {
      haptics.illegal();
      sound.illegal();
    }
  }

  function handleChooseFaction(factionId: FactionId) {
    if (chooseFaction(realm, factionId)) {
      haptics.win();
      sound.chime();
      const f = FACTIONS.find((x) => x.id === factionId);
      showToast(`Sworn to ${f?.icon ?? ''} ${f?.name ?? factionId}!`);
      persistNow();
    } else {
      haptics.illegal();
      sound.illegal();
    }
  }

  function handleBuyFactionUpgrade(upgradeId: string) {
    if (buyFactionUpgrade(realm, upgradeId)) {
      haptics.drop();
      sound.chime();
      persistNow();
    } else {
      haptics.illegal();
      sound.illegal();
    }
  }

  function handleBuyRunUpgrade(upgradeId: string) {
    if (buyRunUpgrade(realm, upgradeId)) {
      haptics.drop();
      sound.chime();
      persistNow();
    } else {
      haptics.illegal();
      sound.illegal();
    }
  }

  function handleCastSpell(id: SpellId) {
    const res = castSpell(realm, id);
    if (res.cast) {
      haptics.drop();
      sound.chime();
      if (id === 'tax_collection') {
        showToast(`💰 Tax Collected +${formatBigNum(res.instantCoins)} coins!`);
      } else if (id === 'lightning_strike' && res.targets?.length) {
        const names = res.targets
          .map((tid) => BUILDINGS.find((b) => b.id === tid)?.name ?? tid)
          .join(' & ');
        showToast(`⚡ Lightning struck ${names}!`);
      }
      announceTrophies(res.newTrophies);
      persistNow();
    } else {
      haptics.illegal();
      sound.illegal();
    }
  }

  function handleToggleAuto(id: SpellId) {
    const on = toggleSpellAutoCast(realm, id);
    haptics.tap();
    sound.tap();
    showToast(`Auto-cast ${on ? 'ON' : 'OFF'}`);
    persistNow();
  }

  function handleAbdicate() {
    if (stats.pendingGems <= 0) {
      haptics.illegal();
      sound.illegal();
      return;
    }
    const res = abdicateRealm(realm);
    confirmPrestige = null;
    if (res.gemsGained > 0) {
      haptics.win();
      sound.win();
      showToast(`💎 Abdicated for +${formatBigNum(res.gemsGained)} Gems!`);
      announceTrophies(res.newTrophies);
      const score = Math.floor(realm.reincarnation * 10000 + Math.log10(realm.totalCoins + 1) * 250 + realm.trophies.length * 100);
      onScoreRecord?.(score, realm.reincarnation > 0);
      persistNow();
    }
  }

  function handleReincarnate() {
    const res = reincarnateRealm(realm);
    confirmPrestige = null;
    if (res.reincarnated) {
      haptics.win();
      sound.win();
      showToast(`🔥 Reincarnated to R${res.newReincarnation}! +${res.apGained} AP`);
      announceTrophies(res.newTrophies);
      const score = Math.floor(realm.reincarnation * 10000 + Math.log10(realm.totalCoins + 1) * 250 + realm.trophies.length * 100);
      onScoreRecord?.(score, true);
      persistNow();
    } else {
      haptics.illegal();
      sound.illegal();
    }
  }

  function handleBuyResearch(id: ResearchId) {
    if (buyResearchPerk(realm, id)) {
      haptics.win();
      sound.chime();
      persistNow();
    } else {
      haptics.illegal();
      sound.illegal();
    }
  }

  function dismissOffline() {
    offlineModal = null;
    haptics.tap();
    sound.tap();
    persistNow();
  }
</script>

<div class="ra-shell">
  <!-- Top Resource Header -->
  <header class="ra-hud">
    <div class="ra-hud-row">
      <div class="ra-stat-main">
        <span class="ra-coin-icon">🪙</span>
        <div>
          <div class="ra-coin-val">{formatBigNum(realm.coins)}</div>
          <div class="ra-cps">+{formatBigNum(stats.cps)}/s</div>
        </div>
      </div>

      <div class="ra-badges">
        <div class="ra-pill gem-pill" title="Gems (+2% base income each)">
          <span>💎</span>
          <strong>{formatBigNum(realm.gems)}</strong>
          {#if stats.pendingGems > 0}
            <span class="ra-pending">+{formatBigNum(stats.pendingGems)}</span>
          {/if}
        </div>
        <div class="ra-pill r-pill" title="Reincarnation Tier">
          <strong>R{realm.reincarnation}</strong>
          {#if realm.ascensionPoints > 0}
            <span class="ra-ap">{realm.ascensionPoints} AP</span>
          {/if}
        </div>
      </div>
    </div>

    <!-- Mana Bar -->
    <div class="ra-mana-wrap">
      <div class="ra-mana-bar">
        <div
          class="ra-mana-fill"
          style="width: {Math.min(100, (realm.mana / Math.max(1, stats.maxMana)) * 100)}%"
        ></div>
        <span class="ra-mana-label">
          ✨ Mana {Math.floor(realm.mana)} / {Math.floor(stats.maxMana)} (+{stats.manaRegen.toFixed(1)}/s)
        </span>
      </div>
      {#if activeFactionDef}
        <span class="ra-faction-chip" style="border-color: {activeFactionDef.color}; color: {activeFactionDef.color}">
          {activeFactionDef.icon} {activeFactionDef.name}
        </span>
      {/if}
    </div>
  </header>

  <!-- Navigation Tabs -->
  <nav class="ra-tabs" aria-label="Realm Ascension Tabs">
    <button class:active={activeTab === 'realm'} onclick={() => { activeTab = 'realm'; haptics.tap(); }}>
      <span>🏰</span>
      <span>Realm</span>
    </button>
    <button class:active={activeTab === 'magic'} onclick={() => { activeTab = 'magic'; haptics.tap(); }}>
      <span>✨</span>
      <span>Spells</span>
      {#if canChooseFaction}
        <i class="ra-dot"></i>
      {/if}
    </button>
    <button class:active={activeTab === 'upgrades'} onclick={() => { activeTab = 'upgrades'; haptics.tap(); }}>
      <span>🔬</span>
      <span>Upgrades</span>
      {#if realm.ascensionPoints > 0}
        <i class="ra-dot"></i>
      {/if}
    </button>
    <button class:active={activeTab === 'prestige'} onclick={() => { activeTab = 'prestige'; haptics.tap(); }}>
      <span>💎</span>
      <span>Prestige</span>
      {#if stats.pendingGems > 0 || canReincarnate}
        <i class="ra-dot"></i>
      {/if}
    </button>
  </nav>

  <!-- Toast Banner -->
  {#if toast}
    <div class="ra-toast" role="status">{toast}</div>
  {/if}

  <!-- Main Scrollable Content -->
  <main class="ra-body">
    {#if activeTab === 'realm'}
      <div class="ra-realm-layout">
        <!-- Treasury Tap Card -->
        <section class="ra-tap-card">
          <button class="ra-tap-btn" onclick={handleTap}>
            <div class="ra-tap-orb">👑</div>
            <div class="ra-tap-copy">
              <strong>Tap Treasury</strong>
              <span>+{formatBigNum(stats.tapValue)} / tap</span>
            </div>
            {#each floatPops as pop (pop.id)}
              <span
                class="ra-float-pop"
                class:crit={pop.crit}
                style="left: {pop.x}%; top: {pop.y}%;"
              >
                {pop.text}
              </span>
            {/each}
          </button>

          <div class="ra-quick-meta">
            <span>👥 Assistants: <strong>{stats.assistants}</strong></span>
            <span>🏆 Bonus: <strong>×{stats.trophyMult.toFixed(2)}</strong></span>
            <span>⚡ Global: <strong>×{formatBigNum(stats.globalMult)}</strong></span>
          </div>

          {#if activeSpellEntries.length > 0}
            <div class="ra-active-spells">
              {#each activeSpellEntries as sp (sp.id)}
                {@const st = realm.activeSpells[sp.id]}
                <span class="ra-spell-chip" style="border-color: {sp.color}">
                  {sp.icon} {Math.ceil(st?.remainingSec ?? 0)}s
                </span>
              {/each}
            </div>
          {/if}
        </section>

        <!-- Buildings Section -->
        <section class="ra-buildings-sec">
          <div class="ra-sec-head">
            <h3>Realm Buildings ({stats.totalBuildings})</h3>
            <div class="ra-buy-toggle" role="group" aria-label="Buy amount">
              {#each (['1', '10', '100', 'max'] as BuyMode[]) as m}
                <button
                  class:active={buyMode === m}
                  onclick={() => { buyMode = m; haptics.tap(); }}
                >
                  {m === 'max' ? 'MAX' : `×${m}`}
                </button>
              {/each}
            </div>
          </div>

          <div class="ra-building-list">
            {#each BUILDINGS as b (b.id)}
              {@const owned = realm.buildings[b.id] ?? 0}
              {@const bulk = getBuildingBulkCost(realm, b.id, buyMode)}
              {@const canAfford = realm.coins >= bulk.cost && bulk.count > 0}
              {@const ms = getBuildingMilestoneInfo(owned, realm.research.res_architecture ?? 0)}
              {@const isStruck = realm.activeSpells.lightning_strike?.targets?.includes(b.id) ?? false}
              {@const prod = stats.buildingCps[b.id] ?? 0}
              <div class="ra-b-card" class:struck={isStruck}>
                <div class="ra-b-icon">{b.icon}</div>
                <div class="ra-b-info">
                  <div class="ra-b-top">
                    <strong>{b.name}</strong>
                    <span class="ra-b-owned">{owned}</span>
                    {#if ms.tier > 0}
                      <span class="ra-ms-badge">×{formatBigNum(ms.mult)}</span>
                    {/if}
                    {#if isStruck}
                      <span class="ra-strike-badge">⚡ STRUCK</span>
                    {/if}
                  </div>
                  <div class="ra-b-sub">
                    <span>+{formatBigNum(prod)}/s</span>
                    <span class="ra-ms-next">Next ×2: {owned}/{ms.nextTarget}</span>
                  </div>
                  <div class="ra-ms-bar">
                    <div class="ra-ms-fill" style="width: {ms.progressPct}%"></div>
                  </div>
                </div>
                <button
                  class="ra-buy-btn"
                  class:affordable={canAfford}
                  disabled={!canAfford}
                  onclick={() => handleBuyBuilding(b.id)}
                >
                  <span class="ra-buy-qty">+{bulk.count}</span>
                  <span class="ra-buy-cost">🪙 {formatBigNum(bulk.cost)}</span>
                </button>
              </div>
            {/each}
          </div>
        </section>
      </div>

    {:else if activeTab === 'magic'}
      <!-- Spells Panel -->
      <section class="ra-panel">
        <div class="ra-sec-head">
          <h3>✨ Arcane Spells</h3>
          <span class="ra-muted">Power ×{stats.spellPowerMult.toFixed(2)}</span>
        </div>

        <div class="ra-spell-grid">
          {#each SPELLS as sp (sp.id)}
            {@const cost = getSpellManaCost(realm, sp.id)}
            {@const active = realm.activeSpells[sp.id]}
            {@const canCast = realm.mana >= cost && (sp.id !== 'lightning_strike' || stats.totalBuildings > 0)}
            <div class="ra-spell-card" class:active={!!active} style="--sp-color: {sp.color}">
              <div class="ra-spell-top">
                <span class="ra-sp-icon">{sp.icon}</span>
                <div class="ra-sp-title">
                  <strong>{sp.name}</strong>
                  <small>{sp.desc}</small>
                </div>
                <button
                  class="ra-auto-btn"
                  class:on={realm.autoCast[sp.id]}
                  onclick={() => handleToggleAuto(sp.id)}
                  title="Toggle Auto-Cast"
                >
                  AUTO {realm.autoCast[sp.id] ? 'ON' : 'OFF'}
                </button>
              </div>

              {#if active}
                <div class="ra-sp-timer-bar">
                  <div
                    class="ra-sp-timer-fill"
                    style="width: {Math.min(100, (active.remainingSec / Math.max(1, active.durationSec)) * 100)}%"
                  ></div>
                  <span>{Math.ceil(active.remainingSec)}s remaining</span>
                </div>
              {/if}

              <button
                class="ra-cast-btn"
                class:affordable={canCast}
                disabled={!canCast}
                onclick={() => handleCastSpell(sp.id)}
              >
                Cast ({cost} Mana)
              </button>
            </div>
          {/each}
        </div>
      </section>

      <!-- Faction Treaty Panel -->
      <section class="ra-panel">
        <div class="ra-sec-head">
          <h3>🚩 Faction Allegiance</h3>
          {#if activeFactionDef}
            <span class="ra-align-tag" style="color: {activeFactionDef.color}">
              {activeFactionDef.alignment.toUpperCase()}
            </span>
          {:else}
            <span class="ra-muted">Unlocks at {formatBigNum(FACTION_UNLOCK_COINS)} run coins</span>
          {/if}
        </div>

        {#if activeFactionDef}
          <div class="ra-faction-active" style="border-color: {activeFactionDef.color}">
            <div class="ra-fa-head">
              <span class="ra-fa-icon">{activeFactionDef.icon}</span>
              <div>
                <strong>{activeFactionDef.name}</strong>
                <p>{activeFactionDef.passive}</p>
              </div>
            </div>

            <div class="ra-upg-list">
              {#each activeFactionDef.upgrades as upg (upg.id)}
                {@const owned = realm.factionUpgrades.includes(upg.id)}
                {@const cost = getFactionUpgradeCost(realm, upg.cost)}
                {@const affordable = !owned && realm.coins >= cost}
                <div class="ra-upg-row" class:owned>
                  <div class="ra-upg-copy">
                    <strong>{upg.name}</strong>
                    <small>{upg.desc}</small>
                  </div>
                  {#if owned}
                    <span class="ra-owned-tag">OWNED</span>
                  {:else}
                    <button
                      class="ra-buy-btn small"
                      class:affordable
                      disabled={!affordable}
                      onclick={() => handleBuyFactionUpgrade(upg.id)}
                    >
                      🪙 {formatBigNum(cost)}
                    </button>
                  {/if}
                </div>
              {/each}
            </div>
          </div>
        {:else}
          {#if !canChooseFaction}
            <div class="ra-lock-box">
              Earn <strong>{formatBigNum(FACTION_UNLOCK_COINS)}</strong> coins this run to unlock Faction Treaties
              ({formatBigNum(realm.runCoins)} / {formatBigNum(FACTION_UNLOCK_COINS)}).
            </div>
          {/if}

          <div class="ra-faction-grid">
            {#each FACTIONS as f (f.id)}
              <div class="ra-f-card" style="--f-color: {f.color}">
                <div class="ra-f-top">
                  <span class="ra-f-icon">{f.icon}</span>
                  <div>
                    <strong>{f.name}</strong>
                    <span class="ra-f-align">{f.alignment}</span>
                  </div>
                </div>
                <p class="ra-f-passive">{f.passive}</p>
                <button
                  class="ra-pledge-btn"
                  disabled={!canChooseFaction}
                  onclick={() => handleChooseFaction(f.id)}
                >
                  Swear Allegiance
                </button>
              </div>
            {/each}
          </div>
        {/if}
      </section>

    {:else if activeTab === 'upgrades'}
      <!-- Run Upgrades -->
      <section class="ra-panel">
        <div class="ra-sec-head">
          <h3>📜 Realm Upgrades</h3>
          <span class="ra-muted">Resets on Abdication</span>
        </div>
        <div class="ra-upg-list">
          {#each RUN_UPGRADES as upg (upg.id)}
            {@const owned = realm.runUpgrades.includes(upg.id)}
            {@const affordable = !owned && realm.coins >= upg.cost}
            <div class="ra-upg-row" class:owned>
              <span class="ra-upg-icon">{upg.icon}</span>
              <div class="ra-upg-copy">
                <strong>{upg.name}</strong>
                <small>{upg.desc}</small>
              </div>
              {#if owned}
                <span class="ra-owned-tag">OWNED</span>
              {:else}
                <button
                  class="ra-buy-btn small"
                  class:affordable
                  disabled={!affordable}
                  onclick={() => handleBuyRunUpgrade(upg.id)}
                >
                  🪙 {formatBigNum(upg.cost)}
                </button>
              {/if}
            </div>
          {/each}
        </div>
      </section>

      <!-- Permanent Ascension Research -->
      <section class="ra-panel">
        <div class="ra-sec-head">
          <h3>🔬 Ascension Research</h3>
          <span class="ra-ap-badge">🌟 {realm.ascensionPoints} AP Available</span>
        </div>
        <p class="ra-hint">Permanent perks unlocked with Ascension Points earned from Reincarnation.</p>

        <div class="ra-upg-list">
          {#each RESEARCH_PERKS as perk (perk.id)}
            {@const rank = realm.research[perk.id] ?? 0}
            {@const maxed = rank >= perk.maxRank}
            {@const cost = getResearchCost(perk, rank)}
            {@const affordable = !maxed && realm.ascensionPoints >= cost}
            <div class="ra-upg-row" class:owned={maxed}>
              <span class="ra-upg-icon">{perk.icon}</span>
              <div class="ra-upg-copy">
                <div class="ra-res-head">
                  <strong>{perk.name}</strong>
                  <span class="ra-rank-pill">{rank} / {perk.maxRank}</span>
                </div>
                <small>{perk.desc}</small>
              </div>
              {#if maxed}
                <span class="ra-owned-tag">MAX</span>
              {:else}
                <button
                  class="ra-buy-btn small ap"
                  class:affordable
                  disabled={!affordable}
                  onclick={() => handleBuyResearch(perk.id)}
                >
                  {cost} AP
                </button>
              {/if}
            </div>
          {/each}
        </div>
      </section>

    {:else if activeTab === 'prestige'}
      <!-- Layer 1: Abdicate -->
      <section class="ra-panel ra-prestige-card gem-card">
        <div class="ra-sec-head">
          <h3>💎 Abdicate (Layer 1)</h3>
          <span class="ra-muted">Abdications: {realm.abdications}</span>
        </div>
        <p class="ra-hint">
          Reset buildings, coins & faction to claim <strong>Gems</strong>. Each Gem grants
          <strong>+{2 + (realm.research.res_gemcraft ?? 0)}%</strong> base production.
        </p>

        <div class="ra-prestige-stats">
          <div>
            <span>Run Coins</span>
            <strong>{formatBigNum(realm.runCoins)}</strong>
          </div>
          <div>
            <span>Pending Gems</span>
            <strong class="gold">+{formatBigNum(stats.pendingGems)} 💎</strong>
          </div>
          <div>
            <span>Current Gem Mult</span>
            <strong>×{formatBigNum(stats.gemMult)}</strong>
          </div>
        </div>

        {#if confirmPrestige === 'abdicate'}
          <div class="ra-confirm-row">
            <button class="ra-action-btn danger" onclick={handleAbdicate}>
              Confirm Abdicate (+{formatBigNum(stats.pendingGems)} 💎)
            </button>
            <button class="ra-cancel-btn" onclick={() => (confirmPrestige = null)}>Cancel</button>
          </div>
        {:else}
          <button
            class="ra-action-btn"
            disabled={stats.pendingGems <= 0}
            onclick={() => (confirmPrestige = 'abdicate')}
          >
            {stats.pendingGems > 0
              ? `Abdicate for +${formatBigNum(stats.pendingGems)} Gems`
              : 'Need 100K Run Coins for 1st Gem'}
          </button>
        {/if}
      </section>

      <!-- Layer 2: Reincarnate -->
      <section class="ra-panel ra-prestige-card asc-card">
        <div class="ra-sec-head">
          <h3>🔥 Reincarnate (Layer 2)</h3>
          <span class="ra-rank-pill">R{realm.reincarnation} → R{realm.reincarnation + 1}</span>
        </div>
        <p class="ra-hint">
          Reset Gems & current run for a permanent <strong>×{(1 + 2.5 * (realm.reincarnation + 1)).toFixed(1)}</strong>
          Ascension multiplier and <strong>+{3 + realm.reincarnation * 2} Ascension Points</strong>!
        </p>

        <div class="ra-reinc-bar">
          <div class="ra-reinc-fill" style="width: {reincarnationPct}%"></div>
          <span>
            {formatBigNum(realm.gems)} / {formatBigNum(stats.reincarnationThreshold)} Gems
          </span>
        </div>

        {#if confirmPrestige === 'reincarnate'}
          <div class="ra-confirm-row">
            <button class="ra-action-btn asc" onclick={handleReincarnate}>
              Confirm Reincarnate (R{realm.reincarnation + 1})
            </button>
            <button class="ra-cancel-btn" onclick={() => (confirmPrestige = null)}>Cancel</button>
          </div>
        {:else}
          <button
            class="ra-action-btn asc"
            disabled={!canReincarnate}
            onclick={() => (confirmPrestige = 'reincarnate')}
          >
            {canReincarnate
              ? `Reincarnate to R${realm.reincarnation + 1} (+${3 + realm.reincarnation * 2} AP)`
              : `Requires ${formatBigNum(stats.reincarnationThreshold)} Gems`}
          </button>
        {/if}
      </section>

      <!-- Layer 3: Trophies -->
      <section class="ra-panel">
        <div class="ra-sec-head">
          <h3>🏆 Trophies ({realm.trophies.length} / {TROPHIES.length})</h3>
          <span class="ra-gold-tag">×{stats.trophyMult.toFixed(2)} Income</span>
        </div>
        <div class="ra-trophy-grid">
          {#each TROPHIES as t (t.id)}
            {@const unlocked = realm.trophies.includes(t.id)}
            <div class="ra-trophy-card" class:unlocked>
              <span class="ra-t-icon">{unlocked ? t.icon : '🔒'}</span>
              <div>
                <strong>{t.name}</strong>
                <small>{t.desc}</small>
              </div>
            </div>
          {/each}
        </div>
      </section>
    {/if}
  </main>

  <!-- Welcome Back Offline Modal -->
  {#if offlineModal}
    <div class="ra-modal-backdrop" role="dialog" aria-modal="true" aria-label="Welcome Back">
      <div class="ra-modal">
        <div class="ra-modal-icon">🌙</div>
        <h2>Welcome Back, Sovereign!</h2>
        <p class="ra-modal-sub">
          You were away for <strong>{formatDuration(offlineModal.elapsedSec)}</strong>
          ({Math.round(offlineModal.offlineEfficiency * 100)}% offline efficiency).
        </p>
        <div class="ra-modal-reward">
          <span>Offline Treasury Earned</span>
          <strong>+{formatBigNum(offlineModal.coinsEarned)} 🪙</strong>
        </div>
        <button class="ra-action-btn" onclick={dismissOffline}>
          Claim & Return to Realm
        </button>
      </div>
    </div>
  {/if}
</div>

<style>
  .ra-shell {
    position: relative;
    display: flex;
    flex-direction: column;
    height: 100%;
    width: 100%;
    background: radial-gradient(circle at 50% 0%, #1e1b4b 0%, #0b0e1c 65%, #070913 100%);
    color: #f1f5f9;
    font-family: system-ui, -apple-system, sans-serif;
    overflow: hidden;
  }

  .ra-hud {
    flex: 0 0 auto;
    padding: 0.6rem 0.75rem 0.5rem;
    background: rgba(15, 23, 42, 0.86);
    border-bottom: 1px solid rgba(148, 163, 184, 0.16);
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .ra-hud-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .ra-stat-main {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .ra-coin-icon {
    font-size: 1.55rem;
    filter: drop-shadow(0 0 8px rgba(250, 204, 21, 0.5));
  }

  .ra-coin-val {
    font-size: 1.25rem;
    font-weight: 800;
    line-height: 1.1;
    color: #fef08a;
  }

  .ra-cps {
    font-size: 0.75rem;
    color: #94a3b8;
    font-weight: 600;
  }

  .ra-badges {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    flex-wrap: wrap;
    justify-content: flex-end;
  }

  .ra-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    padding: 0.22rem 0.5rem;
    border-radius: 999px;
    font-size: 0.76rem;
    background: rgba(30, 41, 59, 0.9);
    border: 1px solid rgba(148, 163, 184, 0.25);
  }

  .gem-pill {
    border-color: rgba(192, 132, 252, 0.45);
    color: #e9d5ff;
  }

  .ra-pending {
    color: #4ade80;
    font-weight: 700;
    font-size: 0.7rem;
  }

  .r-pill {
    border-color: rgba(251, 146, 60, 0.5);
    color: #fed7aa;
  }

  .ra-ap {
    color: #fde047;
    font-weight: 700;
  }

  .ra-mana-wrap {
    display: flex;
    align-items: center;
    gap: 0.45rem;
  }

  .ra-mana-bar {
    position: relative;
    flex: 1;
    height: 1.25rem;
    border-radius: 999px;
    background: rgba(15, 23, 42, 0.95);
    border: 1px solid rgba(56, 189, 248, 0.35);
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .ra-mana-fill {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    background: linear-gradient(90deg, #0284c7, #6366f1);
    transition: width 0.12s linear;
  }

  .ra-mana-label {
    position: relative;
    z-index: 1;
    font-size: 0.7rem;
    font-weight: 700;
    color: #f0f9ff;
    text-shadow: 0 1px 2px rgba(0, 0, 0, 0.8);
  }

  .ra-faction-chip {
    font-size: 0.72rem;
    font-weight: 700;
    padding: 0.18rem 0.5rem;
    border-radius: 999px;
    border: 1px solid;
    background: rgba(15, 23, 42, 0.8);
    white-space: nowrap;
  }

  .ra-tabs {
    flex: 0 0 auto;
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 0.3rem;
    padding: 0.4rem 0.6rem;
    background: rgba(15, 23, 42, 0.65);
    border-bottom: 1px solid rgba(148, 163, 184, 0.14);
  }

  .ra-tabs button {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.3rem;
    padding: 0.45rem 0.25rem;
    border-radius: 0.55rem;
    border: 1px solid transparent;
    background: rgba(30, 41, 59, 0.55);
    color: #cbd5e1;
    font-size: 0.78rem;
    font-weight: 700;
    cursor: pointer;
  }

  .ra-tabs button.active {
    background: linear-gradient(135deg, rgba(99, 102, 241, 0.35), rgba(245, 158, 11, 0.25));
    border-color: rgba(250, 204, 21, 0.55);
    color: #fef08a;
  }

  .ra-dot {
    position: absolute;
    top: 4px;
    right: 6px;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #4ade80;
    box-shadow: 0 0 6px #4ade80;
  }

  .ra-toast {
    position: absolute;
    top: 6.4rem;
    left: 50%;
    transform: translateX(-50%);
    z-index: 30;
    background: rgba(15, 23, 42, 0.96);
    border: 1px solid rgba(250, 204, 21, 0.6);
    color: #fef08a;
    padding: 0.4rem 0.85rem;
    border-radius: 999px;
    font-size: 0.78rem;
    font-weight: 700;
    box-shadow: 0 8px 20px rgba(0, 0, 0, 0.5);
    pointer-events: none;
    white-space: nowrap;
  }

  .ra-body {
    flex: 1;
    overflow-y: auto;
    padding: 0.65rem 0.7rem 1.25rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    -webkit-overflow-scrolling: touch;
  }

  .ra-realm-layout {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  @media (min-width: 780px) {
    .ra-realm-layout {
      display: grid;
      grid-template-columns: 280px 1fr;
      align-items: start;
      gap: 0.85rem;
    }
  }

  .ra-tap-card,
  .ra-panel,
  .ra-buildings-sec {
    background: rgba(15, 23, 42, 0.76);
    border: 1px solid rgba(148, 163, 184, 0.18);
    border-radius: 0.85rem;
    padding: 0.7rem;
  }

  .ra-tap-btn {
    position: relative;
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.75rem;
    padding: 0.85rem 1rem;
    border-radius: 0.75rem;
    border: 1px solid rgba(250, 204, 21, 0.5);
    background: linear-gradient(135deg, rgba(245, 158, 11, 0.22), rgba(99, 102, 241, 0.25));
    color: #fef9c3;
    cursor: pointer;
    overflow: hidden;
    user-select: none;
    -webkit-tap-highlight-color: transparent;
    transition: transform 0.06s ease;
  }

  .ra-tap-btn:active {
    transform: scale(0.97);
  }

  .ra-tap-orb {
    font-size: 2rem;
    filter: drop-shadow(0 0 10px rgba(250, 204, 21, 0.65));
  }

  .ra-tap-copy {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
  }

  .ra-tap-copy strong {
    font-size: 1rem;
  }

  .ra-tap-copy span {
    font-size: 0.8rem;
    color: #fde047;
    font-weight: 700;
  }

  .ra-float-pop {
    position: absolute;
    pointer-events: none;
    font-size: 0.82rem;
    font-weight: 800;
    color: #fef08a;
    text-shadow: 0 2px 4px rgba(0, 0, 0, 0.9);
    animation: raFloatUp 0.75s ease-out forwards;
  }

  .ra-float-pop.crit {
    color: #fb923c;
    font-size: 0.95rem;
  }

  @keyframes raFloatUp {
    0% {
      opacity: 1;
      transform: translate(-50%, 0) scale(0.95);
    }
    100% {
      opacity: 0;
      transform: translate(-50%, -34px) scale(1.15);
    }
  }

  .ra-quick-meta {
    margin-top: 0.55rem;
    display: flex;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.35rem;
    font-size: 0.72rem;
    color: #94a3b8;
  }

  .ra-quick-meta strong {
    color: #e2e8f0;
  }

  .ra-active-spells {
    margin-top: 0.5rem;
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }

  .ra-spell-chip {
    font-size: 0.72rem;
    font-weight: 700;
    padding: 0.16rem 0.45rem;
    border-radius: 999px;
    border: 1px solid;
    background: rgba(15, 23, 42, 0.85);
  }

  .ra-sec-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    margin-bottom: 0.55rem;
  }

  .ra-sec-head h3 {
    margin: 0;
    font-size: 0.92rem;
    color: #f8fafc;
  }

  .ra-muted {
    font-size: 0.74rem;
    color: #94a3b8;
  }

  .ra-hint {
    margin: 0 0 0.6rem;
    font-size: 0.78rem;
    color: #cbd5e1;
    line-height: 1.35;
  }

  .ra-buy-toggle {
    display: inline-flex;
    background: rgba(15, 23, 42, 0.9);
    border: 1px solid rgba(148, 163, 184, 0.22);
    border-radius: 0.45rem;
    overflow: hidden;
  }

  .ra-buy-toggle button {
    padding: 0.25rem 0.48rem;
    border: none;
    background: transparent;
    color: #94a3b8;
    font-size: 0.72rem;
    font-weight: 700;
    cursor: pointer;
  }

  .ra-buy-toggle button.active {
    background: #6366f1;
    color: #ffffff;
  }

  .ra-building-list {
    display: flex;
    flex-direction: column;
    gap: 0.48rem;
  }

  .ra-b-card {
    display: grid;
    grid-template-columns: 2.2rem 1fr auto;
    align-items: center;
    gap: 0.55rem;
    padding: 0.5rem 0.55rem;
    border-radius: 0.65rem;
    background: rgba(30, 41, 59, 0.65);
    border: 1px solid rgba(148, 163, 184, 0.16);
  }

  .ra-b-card.struck {
    border-color: #fb923c;
    box-shadow: 0 0 12px rgba(251, 146, 60, 0.35);
  }

  .ra-b-icon {
    font-size: 1.55rem;
    text-align: center;
  }

  .ra-b-info {
    min-width: 0;
  }

  .ra-b-top {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    flex-wrap: wrap;
    font-size: 0.84rem;
  }

  .ra-b-owned {
    font-weight: 800;
    color: #38bdf8;
  }

  .ra-ms-badge {
    font-size: 0.66rem;
    font-weight: 800;
    padding: 0.08rem 0.34rem;
    border-radius: 999px;
    background: rgba(250, 204, 21, 0.2);
    color: #fde047;
  }

  .ra-strike-badge {
    font-size: 0.64rem;
    font-weight: 800;
    padding: 0.08rem 0.34rem;
    border-radius: 999px;
    background: rgba(251, 146, 60, 0.25);
    color: #fdba74;
  }

  .ra-b-sub {
    display: flex;
    justify-content: space-between;
    font-size: 0.71rem;
    color: #94a3b8;
    margin: 0.15rem 0 0.22rem;
  }

  .ra-ms-bar {
    height: 4px;
    border-radius: 999px;
    background: rgba(15, 23, 42, 0.85);
    overflow: hidden;
  }

  .ra-ms-fill {
    height: 100%;
    background: linear-gradient(90deg, #38bdf8, #facc15);
    transition: width 0.2s ease;
  }

  .ra-buy-btn {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    justify-content: center;
    min-width: 5.1rem;
    padding: 0.38rem 0.55rem;
    border-radius: 0.55rem;
    border: 1px solid rgba(148, 163, 184, 0.22);
    background: rgba(15, 23, 42, 0.7);
    color: #64748b;
    font-weight: 700;
    cursor: not-allowed;
  }

  .ra-buy-btn.small {
    min-width: 4.6rem;
    align-items: center;
    font-size: 0.74rem;
  }

  .ra-buy-btn.affordable {
    background: linear-gradient(135deg, #16a34a, #15803d);
    border-color: #4ade80;
    color: #f0fdf4;
    cursor: pointer;
  }

  .ra-buy-btn.ap.affordable {
    background: linear-gradient(135deg, #7c3aed, #4f46e5);
    border-color: #c4b5fd;
  }

  .ra-buy-qty {
    font-size: 0.7rem;
    opacity: 0.9;
  }

  .ra-buy-cost {
    font-size: 0.76rem;
    white-space: nowrap;
  }

  /* Spells */
  .ra-spell-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 0.55rem;
  }

  .ra-spell-card {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    padding: 0.6rem;
    border-radius: 0.7rem;
    background: rgba(30, 41, 59, 0.68);
    border: 1px solid rgba(148, 163, 184, 0.2);
  }

  .ra-spell-card.active {
    border-color: var(--sp-color);
    box-shadow: 0 0 14px color-mix(in srgb, var(--sp-color) 35%, transparent);
  }

  .ra-spell-top {
    display: flex;
    align-items: flex-start;
    gap: 0.45rem;
  }

  .ra-sp-icon {
    font-size: 1.45rem;
  }

  .ra-sp-title {
    flex: 1;
    display: flex;
    flex-direction: column;
  }

  .ra-sp-title strong {
    font-size: 0.84rem;
  }

  .ra-sp-title small {
    font-size: 0.72rem;
    color: #94a3b8;
    line-height: 1.25;
  }

  .ra-auto-btn {
    padding: 0.2rem 0.42rem;
    border-radius: 0.4rem;
    border: 1px solid rgba(148, 163, 184, 0.3);
    background: rgba(15, 23, 42, 0.7);
    color: #94a3b8;
    font-size: 0.64rem;
    font-weight: 800;
    cursor: pointer;
    white-space: nowrap;
  }

  .ra-auto-btn.on {
    background: rgba(56, 189, 248, 0.22);
    border-color: #38bdf8;
    color: #7dd3fc;
  }

  .ra-sp-timer-bar {
    position: relative;
    height: 1rem;
    border-radius: 999px;
    background: rgba(15, 23, 42, 0.85);
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 0.66rem;
    font-weight: 700;
  }

  .ra-sp-timer-fill {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    background: var(--sp-color);
    opacity: 0.45;
  }

  .ra-sp-timer-bar span {
    position: relative;
    z-index: 1;
  }

  .ra-cast-btn {
    padding: 0.42rem 0.6rem;
    border-radius: 0.5rem;
    border: 1px solid rgba(148, 163, 184, 0.25);
    background: rgba(15, 23, 42, 0.75);
    color: #64748b;
    font-size: 0.78rem;
    font-weight: 700;
    cursor: not-allowed;
  }

  .ra-cast-btn.affordable {
    background: linear-gradient(135deg, #2563eb, #7c3aed);
    border-color: #93c5fd;
    color: #f8fafc;
    cursor: pointer;
  }

  /* Factions */
  .ra-lock-box {
    padding: 0.55rem 0.7rem;
    margin-bottom: 0.6rem;
    border-radius: 0.6rem;
    background: rgba(245, 158, 11, 0.12);
    border: 1px solid rgba(245, 158, 11, 0.35);
    font-size: 0.76rem;
    color: #fde68a;
  }

  .ra-faction-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(185px, 1fr));
    gap: 0.55rem;
  }

  .ra-f-card {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    padding: 0.6rem;
    border-radius: 0.7rem;
    background: rgba(30, 41, 59, 0.7);
    border: 1px solid color-mix(in srgb, var(--f-color) 45%, transparent);
  }

  .ra-f-top {
    display: flex;
    align-items: center;
    gap: 0.45rem;
  }

  .ra-f-icon {
    font-size: 1.45rem;
  }

  .ra-f-align {
    display: block;
    font-size: 0.65rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--f-color);
    font-weight: 800;
  }

  .ra-f-passive {
    margin: 0;
    font-size: 0.74rem;
    color: #cbd5e1;
    flex: 1;
    line-height: 1.3;
  }

  .ra-pledge-btn {
    padding: 0.42rem;
    border-radius: 0.5rem;
    border: 1px solid var(--f-color);
    background: color-mix(in srgb, var(--f-color) 20%, rgba(15, 23, 42, 0.9));
    color: #f8fafc;
    font-size: 0.76rem;
    font-weight: 700;
    cursor: pointer;
  }

  .ra-pledge-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .ra-faction-active {
    border: 1px solid;
    border-radius: 0.75rem;
    padding: 0.65rem;
    background: rgba(30, 41, 59, 0.55);
  }

  .ra-fa-head {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    margin-bottom: 0.65rem;
  }

  .ra-fa-icon {
    font-size: 1.8rem;
  }

  .ra-fa-head p {
    margin: 0.12rem 0 0;
    font-size: 0.76rem;
    color: #cbd5e1;
  }

  /* Upgrades & Research */
  .ra-upg-list {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .ra-upg-row {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    padding: 0.5rem 0.55rem;
    border-radius: 0.6rem;
    background: rgba(30, 41, 59, 0.65);
    border: 1px solid rgba(148, 163, 184, 0.16);
  }

  .ra-upg-row.owned {
    opacity: 0.72;
    border-color: rgba(74, 222, 128, 0.35);
  }

  .ra-upg-icon {
    font-size: 1.35rem;
  }

  .ra-upg-copy {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .ra-upg-copy strong {
    font-size: 0.82rem;
  }

  .ra-upg-copy small {
    font-size: 0.72rem;
    color: #94a3b8;
    line-height: 1.25;
  }

  .ra-res-head {
    display: flex;
    align-items: center;
    gap: 0.4rem;
  }

  .ra-rank-pill,
  .ra-ap-badge,
  .ra-gold-tag {
    font-size: 0.7rem;
    font-weight: 800;
    padding: 0.14rem 0.45rem;
    border-radius: 999px;
    background: rgba(124, 58, 237, 0.25);
    color: #ddd6fe;
  }

  .ra-gold-tag {
    background: rgba(250, 204, 21, 0.2);
    color: #fde047;
  }

  .ra-owned-tag {
    font-size: 0.7rem;
    font-weight: 800;
    color: #4ade80;
    padding: 0.2rem 0.5rem;
  }

  /* Prestige */
  .gem-card {
    border-color: rgba(192, 132, 252, 0.4);
  }

  .asc-card {
    border-color: rgba(251, 146, 60, 0.45);
  }

  .ra-prestige-stats {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.45rem;
    margin-bottom: 0.65rem;
  }

  .ra-prestige-stats div {
    background: rgba(30, 41, 59, 0.75);
    padding: 0.45rem;
    border-radius: 0.55rem;
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
  }

  .ra-prestige-stats span {
    font-size: 0.68rem;
    color: #94a3b8;
  }

  .ra-prestige-stats strong {
    font-size: 0.88rem;
  }

  .ra-prestige-stats strong.gold {
    color: #fde047;
  }

  .ra-reinc-bar {
    position: relative;
    height: 1.35rem;
    border-radius: 999px;
    background: rgba(15, 23, 42, 0.9);
    border: 1px solid rgba(251, 146, 60, 0.4);
    overflow: hidden;
    margin-bottom: 0.65rem;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 0.72rem;
    font-weight: 700;
  }

  .ra-reinc-fill {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    background: linear-gradient(90deg, #ea580c, #facc15);
    opacity: 0.65;
  }

  .ra-reinc-bar span {
    position: relative;
    z-index: 1;
  }

  .ra-action-btn {
    width: 100%;
    padding: 0.62rem 0.9rem;
    border-radius: 0.6rem;
    border: 1px solid #c084fc;
    background: linear-gradient(135deg, #7e22ce, #4f46e5);
    color: #ffffff;
    font-size: 0.84rem;
    font-weight: 800;
    cursor: pointer;
  }

  .ra-action-btn.asc {
    border-color: #fdba74;
    background: linear-gradient(135deg, #ea580c, #d97706);
  }

  .ra-action-btn.danger {
    border-color: #fca5a5;
    background: linear-gradient(135deg, #dc2626, #991b1b);
  }

  .ra-action-btn:disabled {
    opacity: 0.42;
    cursor: not-allowed;
  }

  .ra-confirm-row {
    display: flex;
    gap: 0.5rem;
  }

  .ra-cancel-btn {
    padding: 0.6rem 0.85rem;
    border-radius: 0.6rem;
    border: 1px solid rgba(148, 163, 184, 0.35);
    background: rgba(30, 41, 59, 0.85);
    color: #e2e8f0;
    font-weight: 700;
    cursor: pointer;
  }

  /* Trophies */
  .ra-trophy-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
    gap: 0.45rem;
  }

  .ra-trophy-card {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    padding: 0.45rem 0.55rem;
    border-radius: 0.6rem;
    background: rgba(15, 23, 42, 0.6);
    border: 1px solid rgba(148, 163, 184, 0.14);
    opacity: 0.55;
  }

  .ra-trophy-card.unlocked {
    opacity: 1;
    background: rgba(250, 204, 21, 0.1);
    border-color: rgba(250, 204, 21, 0.45);
  }

  .ra-t-icon {
    font-size: 1.3rem;
  }

  .ra-trophy-card strong {
    display: block;
    font-size: 0.76rem;
  }

  .ra-trophy-card small {
    font-size: 0.68rem;
    color: #94a3b8;
  }

  /* Offline Modal */
  .ra-modal-backdrop {
    position: absolute;
    inset: 0;
    z-index: 40;
    background: rgba(2, 6, 23, 0.82);
    backdrop-filter: blur(4px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1rem;
  }

  .ra-modal {
    width: 100%;
    max-width: 340px;
    background: linear-gradient(180deg, #1e1b4b, #0f172a);
    border: 1px solid rgba(250, 204, 21, 0.45);
    border-radius: 1rem;
    padding: 1.25rem;
    text-align: center;
    box-shadow: 0 20px 45px rgba(0, 0, 0, 0.65);
  }

  .ra-modal-icon {
    font-size: 2.4rem;
    margin-bottom: 0.35rem;
  }

  .ra-modal h2 {
    margin: 0 0 0.4rem;
    font-size: 1.15rem;
    color: #fef08a;
  }

  .ra-modal-sub {
    margin: 0 0 0.85rem;
    font-size: 0.82rem;
    color: #cbd5e1;
  }

  .ra-modal-reward {
    background: rgba(15, 23, 42, 0.75);
    border: 1px solid rgba(250, 204, 21, 0.3);
    border-radius: 0.7rem;
    padding: 0.75rem;
    margin-bottom: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
  }

  .ra-modal-reward span {
    font-size: 0.74rem;
    color: #94a3b8;
  }

  .ra-modal-reward strong {
    font-size: 1.3rem;
    color: #fde047;
  }
</style>
