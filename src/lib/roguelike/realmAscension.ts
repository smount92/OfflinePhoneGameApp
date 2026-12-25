export const REALM_STORAGE_KEY = 'pocket-realm-ascension-v1';
export const FACTION_UNLOCK_COINS = 500;
export const MAX_OFFLINE_SECONDS = 86400 * 7; // 7 days
export const BUILDING_MILESTONES = [25, 50, 100, 150, 200] as const;

export type BuildingId =
  | 'farm'
  | 'tavern'
  | 'forge'
  | 'mine'
  | 'citadel'
  | 'spire'
  | 'roost'
  | 'conduit';

export type Alignment = 'good' | 'evil' | 'neutral';

export type FactionId =
  | 'angels'
  | 'elves'
  | 'goblins'
  | 'undead'
  | 'titans'
  | 'faceless';

export type SpellId =
  | 'tax_collection'
  | 'call_to_arms'
  | 'gem_grinder'
  | 'blood_frenzy'
  | 'lightning_strike';

export type ResearchId =
  | 'res_chrono'
  | 'res_gemcraft'
  | 'res_architecture'
  | 'res_arcanum'
  | 'res_assistants'
  | 'res_fortune'
  | 'res_treaty'
  | 'res_ascendant';

export type BuyMode = '1' | '10' | '100' | 'max';

export interface BuildingDef {
  id: BuildingId;
  name: string;
  icon: string;
  baseCost: number;
  baseProd: number;
  growth: number;
  flavor: string;
}

export interface FactionUpgradeDef {
  id: string;
  factionId: FactionId;
  name: string;
  cost: number;
  desc: string;
}

export interface FactionDef {
  id: FactionId;
  name: string;
  icon: string;
  alignment: Alignment;
  color: string;
  passive: string;
  upgrades: FactionUpgradeDef[];
}

export interface RunUpgradeDef {
  id: string;
  name: string;
  icon: string;
  cost: number;
  desc: string;
}

export interface SpellDef {
  id: SpellId;
  name: string;
  icon: string;
  manaCost: number;
  durationSec: number; // 0 = instant
  desc: string;
  color: string;
}

export interface ResearchDef {
  id: ResearchId;
  name: string;
  icon: string;
  baseCostAp: number;
  maxRank: number;
  desc: string;
}

export interface TrophyDef {
  id: string;
  name: string;
  icon: string;
  desc: string;
  check: (save: RealmSave) => boolean;
}

export interface ActiveSpellState {
  remainingSec: number;
  durationSec: number;
  targets?: BuildingId[]; // used by Lightning Strike
}

export interface RealmSave {
  version: number;
  coins: number;
  runCoins: number;
  totalCoins: number;
  gems: number;
  totalGemsEarned: number;
  reincarnation: number;
  ascensionPoints: number;
  totalApEarned: number;
  buildings: Record<BuildingId, number>;
  faction: FactionId | null;
  factionUpgrades: string[];
  runUpgrades: string[];
  research: Record<ResearchId, number>;
  trophies: string[];
  mana: number;
  activeSpells: Partial<Record<SpellId, ActiveSpellState>>;
  autoCast: Record<SpellId, boolean>;
  taxAutoCooldown: number;
  totalClicks: number;
  totalSpellsCast: number;
  abdications: number;
  runTimeSec: number;
  totalPlayTimeSec: number;
  lastSavedAt: number;
}

export interface OfflineReport {
  elapsedSec: number;
  coinsEarned: number;
  offlineEfficiency: number;
}

export interface RealmStats {
  cps: number;
  tapValue: number;
  critChance: number;
  critMult: number;
  maxMana: number;
  manaRegen: number;
  assistants: number;
  assistantBonusMult: number;
  gemMult: number;
  reincarnationMult: number;
  trophyMult: number;
  globalMult: number;
  spellPowerMult: number;
  offlineEfficiency: number;
  costReductionMult: number;
  totalBuildings: number;
  buildingCps: Record<BuildingId, number>;
  pendingGems: number;
  reincarnationThreshold: number;
}

export const BUILDINGS: BuildingDef[] = [
  {
    id: 'farm',
    name: 'Farm',
    icon: '🌾',
    baseCost: 15,
    baseProd: 1,
    growth: 1.15,
    flavor: 'Golden fields that feed the realm.'
  },
  {
    id: 'tavern',
    name: 'Tavern',
    icon: '🍺',
    baseCost: 120,
    baseProd: 8,
    growth: 1.15,
    flavor: 'Coin flows freely where adventurers gather.'
  },
  {
    id: 'forge',
    name: 'Forge',
    icon: '⚒️',
    baseCost: 1100,
    baseProd: 48,
    growth: 1.15,
    flavor: 'Masterwork steel traded across kingdoms.'
  },
  {
    id: 'mine',
    name: 'Deep Mine',
    icon: '⛏️',
    baseCost: 12000,
    baseProd: 280,
    growth: 1.15,
    flavor: 'Rich mithril veins beneath the mountains.'
  },
  {
    id: 'citadel',
    name: 'Citadel',
    icon: '🏰',
    baseCost: 130000,
    baseProd: 1650,
    growth: 1.15,
    flavor: 'Fortified seat of tribute and taxation.'
  },
  {
    id: 'spire',
    name: 'Arcane Spire',
    icon: '🔮',
    baseCost: 1500000,
    baseProd: 9800,
    growth: 1.15,
    flavor: 'Distills raw leyline energy into gold.'
  },
  {
    id: 'roost',
    name: 'Dragon Roost',
    icon: '🐉',
    baseCost: 20000000,
    baseProd: 62000,
    growth: 1.15,
    flavor: 'Ancient wyrms guard mountains of treasure.'
  },
  {
    id: 'conduit',
    name: 'Astral Conduit',
    icon: '✨',
    baseCost: 330000000,
    baseProd: 420000,
    growth: 1.15,
    flavor: 'Harvests starlight from beyond the veil.'
  }
];

export const FACTIONS: FactionDef[] = [
  {
    id: 'angels',
    name: 'Angels',
    icon: '☀️',
    alignment: 'good',
    color: '#38bdf8',
    passive: '+60% Mana Regen & +25% Spell Power.',
    upgrades: [
      {
        id: 'angel_1',
        factionId: 'angels',
        name: 'Halo of Dawn',
        cost: 2500,
        desc: '+100% Mana Regen & +60 Max Mana.'
      },
      {
        id: 'angel_2',
        factionId: 'angels',
        name: 'Seraphic Choir',
        cost: 35000,
        desc: 'Each active spell grants ×1.45 global production.'
      },
      {
        id: 'angel_3',
        factionId: 'angels',
        name: 'Celestial Conduit',
        cost: 650000,
        desc: 'Arcane Spires & Astral Conduits produce ×3.'
      },
      {
        id: 'angel_4',
        factionId: 'angels',
        name: "Archangel's Grace",
        cost: 12000000,
        desc: 'Spell durations +40% & +2 Mana/s per 100 buildings.'
      }
    ]
  },
  {
    id: 'elves',
    name: 'Elves',
    icon: '🏹',
    alignment: 'good',
    color: '#4ade80',
    passive: 'Tap power +150% & +4% of CPS added to every Tap.',
    upgrades: [
      {
        id: 'elf_1',
        factionId: 'elves',
        name: 'Sylvan Reflex',
        cost: 2500,
        desc: 'Taps gain +8% of CPS & +3 Assistants.'
      },
      {
        id: 'elf_2',
        factionId: 'elves',
        name: 'Moonblade Volley',
        cost: 35000,
        desc: '25% chance on Tap for a 5× Critical Treasure Strike.'
      },
      {
        id: 'elf_3',
        factionId: 'elves',
        name: 'Ancient Groves',
        cost: 650000,
        desc: 'Farms, Taverns & Forges produce ×3.5.'
      },
      {
        id: 'elf_4',
        factionId: 'elves',
        name: 'Starlight Kinship',
        cost: 12000000,
        desc: 'Each Assistant boosts Tap power by +15% & CPS by +4%.'
      }
    ]
  },
  {
    id: 'goblins',
    name: 'Goblins',
    icon: '💰',
    alignment: 'evil',
    color: '#facc15',
    passive: '-12% Building Costs & Tax Collection +35% stronger.',
    upgrades: [
      {
        id: 'goblin_1',
        factionId: 'goblins',
        name: 'Black Market',
        cost: 2500,
        desc: 'Additional -10% Building Cost reduction.'
      },
      {
        id: 'goblin_2',
        factionId: 'goblins',
        name: 'Greedy Excise',
        cost: 35000,
        desc: 'Tax Collection grants +25 extra seconds of income.'
      },
      {
        id: 'goblin_3',
        factionId: 'goblins',
        name: 'Gold Fever',
        cost: 650000,
        desc: 'Forges & Deep Mines produce ×3.5.'
      },
      {
        id: 'goblin_4',
        factionId: 'goblins',
        name: 'Vault Tycoon',
        cost: 12000000,
        desc: '+15% global production per building tier with ≥25 owned.'
      }
    ]
  },
  {
    id: 'undead',
    name: 'Undead',
    icon: '💀',
    alignment: 'evil',
    color: '#a855f7',
    passive: '+50% Offline Production & +2% CPS per minute played this run.',
    upgrades: [
      {
        id: 'undead_1',
        factionId: 'undead',
        name: 'Eternal Servitude',
        cost: 2500,
        desc: '+50% Offline efficiency & +5 Assistants.'
      },
      {
        id: 'undead_2',
        factionId: 'undead',
        name: 'Crypt Expansion',
        cost: 35000,
        desc: 'Deep Mines & Citadels produce ×3.5.'
      },
      {
        id: 'undead_3',
        factionId: 'undead',
        name: 'Necrotic Surge',
        cost: 650000,
        desc: '+4% CPS per minute of total lifetime play (up to +600%).'
      },
      {
        id: 'undead_4',
        factionId: 'undead',
        name: "Lich's Phylactery",
        cost: 12000000,
        desc: 'Blood Frenzy lasts +6s & grants ×4 production.'
      }
    ]
  },
  {
    id: 'titans',
    name: 'Titans',
    icon: '⚡',
    alignment: 'neutral',
    color: '#f97316',
    passive: 'Lightning Strike boosts ×15 (up from ×10) & Top 3 tiers +40%.',
    upgrades: [
      {
        id: 'titan_1',
        factionId: 'titans',
        name: 'Stormcaller',
        cost: 2500,
        desc: 'Lightning Strike hits 2 random owned buildings at once.'
      },
      {
        id: 'titan_2',
        factionId: 'titans',
        name: 'Colossus Forge',
        cost: 35000,
        desc: 'Citadels, Dragon Roosts & Astral Conduits produce ×3.'
      },
      {
        id: 'titan_3',
        factionId: 'titans',
        name: 'Sky Sovereign',
        cost: 650000,
        desc: '+30% Mana Regen & Lightning Strike costs 25% less Mana.'
      },
      {
        id: 'titan_4',
        factionId: 'titans',
        name: 'Olympian Might',
        cost: 12000000,
        desc: '+20% global production per building tier with ≥50 owned.'
      }
    ]
  },
  {
    id: 'faceless',
    name: 'Faceless',
    icon: '🌀',
    alignment: 'neutral',
    color: '#2dd4bf',
    passive: '+5 Assistants & Hive-Mind compounding (+3% CPS per Assistant).',
    upgrades: [
      {
        id: 'faceless_1',
        factionId: 'faceless',
        name: 'Brood Hatchery',
        cost: 2500,
        desc: '+10 Assistants & +1 Assistant per 50 total buildings.'
      },
      {
        id: 'faceless_2',
        factionId: 'faceless',
        name: 'Hive Mind',
        cost: 35000,
        desc: 'Assistants compound for +5% extra CPS each.'
      },
      {
        id: 'faceless_3',
        factionId: 'faceless',
        name: 'Eldritch Spire',
        cost: 650000,
        desc: 'Arcane Spires & Dragon Roosts produce ×3.5.'
      },
      {
        id: 'faceless_4',
        factionId: 'faceless',
        name: 'Deep Memory',
        cost: 12000000,
        desc: '+35% global production per Abdication completed (max ×5).'
      }
    ]
  }
];

export const RUN_UPGRADES: RunUpgradeDef[] = [
  {
    id: 'up_charter',
    name: 'Royal Charter',
    icon: '📜',
    cost: 400,
    desc: 'All buildings produce ×1.5 & Tap value ×2.'
  },
  {
    id: 'up_manawell',
    name: 'Arcane Mana Well',
    icon: '💧',
    cost: 3000,
    desc: '+80 Max Mana & +1.5 Mana/s regeneration.'
  },
  {
    id: 'up_guild',
    name: 'Assistant Guild',
    icon: '👥',
    cost: 22000,
    desc: '+4 Assistants & Assistants also click 1×/sec.'
  },
  {
    id: 'up_resonance',
    name: 'Gem Resonance',
    icon: '💎',
    cost: 180000,
    desc: 'All buildings produce ×2.0.'
  },
  {
    id: 'up_leyline',
    name: 'Leyline Confluence',
    icon: '⚡',
    cost: 2500000,
    desc: '+40% Spell Power & +2.5 Mana/s.'
  },
  {
    id: 'up_decree',
    name: 'Imperial Decree',
    icon: '👑',
    cost: 45000000,
    desc: 'All buildings produce ×3.0.'
  }
];

export const SPELLS: SpellDef[] = [
  {
    id: 'tax_collection',
    name: 'Tax Collection',
    icon: '💰',
    manaCost: 45,
    durationSec: 0,
    desc: 'Instantly collect 35s of current income.',
    color: '#facc15'
  },
  {
    id: 'call_to_arms',
    name: 'Call to Arms',
    icon: '⚔️',
    manaCost: 80,
    durationSec: 20,
    desc: 'Boosts income by +1.5% per owned building for 20s.',
    color: '#38bdf8'
  },
  {
    id: 'gem_grinder',
    name: 'Gem Grinder',
    icon: '💎',
    manaCost: 110,
    durationSec: 20,
    desc: 'Multiplies income based on your Gems for 20s.',
    color: '#c084fc'
  },
  {
    id: 'blood_frenzy',
    name: 'Blood Frenzy',
    icon: '🔥',
    manaCost: 140,
    durationSec: 12,
    desc: '3× all production for 12s.',
    color: '#fb7185'
  },
  {
    id: 'lightning_strike',
    name: 'Lightning Strike',
    icon: '⚡',
    manaCost: 120,
    durationSec: 20,
    desc: '10× production on a random owned building for 20s.',
    color: '#fb923c'
  }
];

export const RESEARCH_PERKS: ResearchDef[] = [
  {
    id: 'res_chrono',
    name: 'Chrono Mastery',
    icon: '⏳',
    baseCostAp: 1,
    maxRank: 5,
    desc: '+30% Offline income & +15% Mana Regen per rank.'
  },
  {
    id: 'res_gemcraft',
    name: 'Gemcraft Alchemy',
    icon: '💎',
    baseCostAp: 1,
    maxRank: 5,
    desc: '+1% extra production per Gem & +20% Gems earned on Abdicate per rank.'
  },
  {
    id: 'res_architecture',
    name: 'Master Architecture',
    icon: '🏛️',
    baseCostAp: 1,
    maxRank: 5,
    desc: '-5% Building Cost & +25% Milestone bonus per rank.'
  },
  {
    id: 'res_arcanum',
    name: 'High Arcanum',
    icon: '🔮',
    baseCostAp: 2,
    maxRank: 4,
    desc: '+50 Max Mana & +30% Spell Power per rank.'
  },
  {
    id: 'res_assistants',
    name: 'Royal Retinue',
    icon: '👥',
    baseCostAp: 2,
    maxRank: 4,
    desc: 'Start every run with +5 permanent Assistants per rank.'
  },
  {
    id: 'res_fortune',
    name: 'Sovereign Touch',
    icon: '✨',
    baseCostAp: 2,
    maxRank: 4,
    desc: '+100% Tap Value & +5% CPS added to Taps per rank.'
  },
  {
    id: 'res_treaty',
    name: 'Eternal Treaty',
    icon: '📜',
    baseCostAp: 3,
    maxRank: 3,
    desc: 'Faction upgrades cost -25% & +40% global income while aligned per rank.'
  },
  {
    id: 'res_ascendant',
    name: 'Ascendant Singularity',
    icon: '🌌',
    baseCostAp: 4,
    maxRank: 3,
    desc: '×2.0 permanent global production multiplier per rank.'
  }
];

export const TROPHIES: TrophyDef[] = [
  {
    id: 'first_coins',
    name: 'Apprentice Lord',
    icon: '🪙',
    desc: 'Earn 1,000 lifetime coins.',
    check: (s) => s.totalCoins >= 1_000
  },
  {
    id: 'millionaire',
    name: 'Baron of Gold',
    icon: '💰',
    desc: 'Earn 1M lifetime coins.',
    check: (s) => s.totalCoins >= 1_000_000
  },
  {
    id: 'billionaire',
    name: 'Sovereign Tycoon',
    icon: '👑',
    desc: 'Earn 1B lifetime coins.',
    check: (s) => s.totalCoins >= 1_000_000_000
  },
  {
    id: 'trillionaire',
    name: 'Astral Emperor',
    icon: '🌌',
    desc: 'Earn 1T lifetime coins.',
    check: (s) => s.totalCoins >= 1_000_000_000_000
  },
  {
    id: 'builder_25',
    name: 'Town Founder',
    icon: '🏘️',
    desc: 'Own 25 total buildings at once.',
    check: (s) => getTotalBuildings(s) >= 25
  },
  {
    id: 'builder_100',
    name: 'Grand Architect',
    icon: '🏰',
    desc: 'Own 100 total buildings at once.',
    check: (s) => getTotalBuildings(s) >= 100
  },
  {
    id: 'builder_300',
    name: 'World Shaper',
    icon: '🌍',
    desc: 'Own 300 total buildings at once.',
    check: (s) => getTotalBuildings(s) >= 300
  },
  {
    id: 'conduit_1',
    name: 'Star Touched',
    icon: '✨',
    desc: 'Construct an Astral Conduit.',
    check: (s) => (s.buildings.conduit ?? 0) >= 1
  },
  {
    id: 'clicker_50',
    name: 'Diligent Hand',
    icon: '👆',
    desc: 'Tap the Treasury 50 times.',
    check: (s) => s.totalClicks >= 50
  },
  {
    id: 'clicker_500',
    name: 'Relentless Sovereign',
    icon: '⚡',
    desc: 'Tap the Treasury 500 times.',
    check: (s) => s.totalClicks >= 500
  },
  {
    id: 'mage_10',
    name: 'Hedge Mage',
    icon: '🔮',
    desc: 'Cast 10 spells.',
    check: (s) => s.totalSpellsCast >= 10
  },
  {
    id: 'mage_100',
    name: 'Archmage',
    icon: '🧙',
    desc: 'Cast 100 spells.',
    check: (s) => s.totalSpellsCast >= 100
  },
  {
    id: 'faction_join',
    name: 'Sworn Banner',
    icon: '🚩',
    desc: 'Swear allegiance to any Faction.',
    check: (s) => s.faction !== null
  },
  {
    id: 'abdicate_1',
    name: 'First Abdication',
    icon: '💎',
    desc: 'Abdicate for Gems once.',
    check: (s) => s.abdications >= 1
  },
  {
    id: 'abdicate_5',
    name: 'Cycle Master',
    icon: '♻️',
    desc: 'Abdicate 5 times.',
    check: (s) => s.abdications >= 5
  },
  {
    id: 'reincarnate_1',
    name: 'Reborn Ascendant',
    icon: '🔥',
    desc: 'Reach Reincarnation R1.',
    check: (s) => s.reincarnation >= 1
  }
];

const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

export function formatBigNum(n: number): string {
  if (!Number.isFinite(n)) return '∞';
  if (n === 0) return '0';
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  if (abs < 1000) {
    if (abs >= 100 || Number.isInteger(abs)) return `${sign}${Math.floor(abs)}`;
    return `${sign}${abs.toFixed(1).replace(/\.0$/, '')}`;
  }
  const tier = Math.floor(Math.log10(abs) / 3);
  if (tier >= SUFFIXES.length) {
    return `${sign}${abs.toExponential(2).replace('+', '')}`;
  }
  const scaled = abs / Math.pow(10, tier * 3);
  const formatted = scaled >= 100 ? scaled.toFixed(1) : scaled.toFixed(2);
  return `${sign}${formatted}${SUFFIXES[tier]}`;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m ${rem}s`;
  if (m > 0) return `${m}m ${rem}s`;
  return `${rem}s`;
}

export function createInitialRealmSave(nowMs: number = Date.now()): RealmSave {
  return {
    version: 1,
    coins: 0,
    runCoins: 0,
    totalCoins: 0,
    gems: 0,
    totalGemsEarned: 0,
    reincarnation: 0,
    ascensionPoints: 0,
    totalApEarned: 0,
    buildings: {
      farm: 0,
      tavern: 0,
      forge: 0,
      mine: 0,
      citadel: 0,
      spire: 0,
      roost: 0,
      conduit: 0
    },
    faction: null,
    factionUpgrades: [],
    runUpgrades: [],
    research: {
      res_chrono: 0,
      res_gemcraft: 0,
      res_architecture: 0,
      res_arcanum: 0,
      res_assistants: 0,
      res_fortune: 0,
      res_treaty: 0,
      res_ascendant: 0
    },
    trophies: [],
    mana: 200,
    activeSpells: {},
    autoCast: {
      tax_collection: false,
      call_to_arms: false,
      gem_grinder: false,
      blood_frenzy: false,
      lightning_strike: false
    },
    taxAutoCooldown: 0,
    totalClicks: 0,
    totalSpellsCast: 0,
    abdications: 0,
    runTimeSec: 0,
    totalPlayTimeSec: 0,
    lastSavedAt: nowMs
  };
}

export function getTotalBuildings(save: RealmSave): number {
  let sum = 0;
  for (const b of BUILDINGS) {
    sum += save.buildings[b.id] ?? 0;
  }
  return sum;
}

export function hasFactionUpgrade(save: RealmSave, id: string): boolean {
  return save.factionUpgrades.includes(id);
}

export function hasRunUpgrade(save: RealmSave, id: string): boolean {
  return save.runUpgrades.includes(id);
}

export function getCostReductionMult(save: RealmSave): number {
  let mult = 1;
  if (save.faction === 'goblins') mult *= 0.88;
  if (hasFactionUpgrade(save, 'goblin_1')) mult *= 0.90;
  const archRank = save.research.res_architecture ?? 0;
  if (archRank > 0) mult *= Math.pow(0.95, archRank);
  return Math.max(0.25, mult);
}

export function getBuildingMilestoneInfo(
  owned: number,
  architectureRank = 0
): {
  mult: number;
  tier: number;
  prevTarget: number;
  nextTarget: number;
  progressPct: number;
} {
  let tier = 0;
  let prevTarget = 0;
  let nextTarget = 25;

  for (const m of BUILDING_MILESTONES) {
    if (owned >= m) {
      tier++;
      prevTarget = m;
    } else {
      nextTarget = m;
      break;
    }
  }

  if (owned >= 200) {
    const extra = Math.floor((owned - 200) / 100);
    tier += extra;
    prevTarget = 200 + extra * 100;
    nextTarget = prevTarget + 100;
  }

  const perMilestoneMult = 2 + architectureRank * 0.25;
  const mult = Math.pow(perMilestoneMult, tier);
  const span = Math.max(1, nextTarget - prevTarget);
  const progressPct = Math.min(100, Math.max(0, ((owned - prevTarget) / span) * 100));

  return { mult, tier, prevTarget, nextTarget, progressPct };
}

export function getBuildingCost(save: RealmSave, id: BuildingId): number {
  const def = BUILDINGS.find((b) => b.id === id);
  if (!def) return Infinity;
  const owned = save.buildings[id] ?? 0;
  const red = getCostReductionMult(save);
  return Math.floor(def.baseCost * Math.pow(def.growth, owned) * red);
}

export function getBuildingBulkCost(
  save: RealmSave,
  id: BuildingId,
  mode: BuyMode
): { count: number; cost: number } {
  const def = BUILDINGS.find((b) => b.id === id);
  if (!def) return { count: 0, cost: Infinity };
  const owned = save.buildings[id] ?? 0;
  const r = def.growth;
  const firstCost = def.baseCost * Math.pow(r, owned) * getCostReductionMult(save);

  if (mode === 'max') {
    if (save.coins < Math.floor(firstCost)) {
      return { count: 1, cost: Math.floor(firstCost) };
    }
    const maxN = Math.floor(Math.log((save.coins * (r - 1)) / firstCost + 1) / Math.log(r));
    const count = Math.max(1, Math.min(1000, maxN));
    const cost = Math.floor(firstCost * ((Math.pow(r, count) - 1) / (r - 1)));
    // Guard against floating point rounding exceeding coins
    if (cost > save.coins && count > 1) {
      const c2 = count - 1;
      return { count: c2, cost: Math.floor(firstCost * ((Math.pow(r, c2) - 1) / (r - 1))) };
    }
    return { count, cost };
  }

  const count = mode === '1' ? 1 : mode === '10' ? 10 : 100;
  const cost = Math.floor(firstCost * ((Math.pow(r, count) - 1) / (r - 1)));
  return { count, cost };
}

export function getFactionUpgradeCost(save: RealmSave, baseCost: number): number {
  const treatyRank = save.research.res_treaty ?? 0;
  return Math.floor(baseCost * Math.pow(0.75, treatyRank));
}

export function getSpellManaCost(save: RealmSave, id: SpellId): number {
  const def = SPELLS.find((s) => s.id === id);
  if (!def) return 9999;
  let cost = def.manaCost;
  if (id === 'lightning_strike' && hasFactionUpgrade(save, 'titan_3')) {
    cost = Math.floor(cost * 0.75);
  }
  return cost;
}

export function calcPendingGems(runCoins: number, gemBonusMult = 1): number {
  if (runCoins < 1e5) return 0;
  return Math.floor(Math.sqrt(runCoins / 1e5) * gemBonusMult);
}

export function getReincarnationGemThreshold(reincarnation: number): number {
  return Math.floor(1000 * Math.pow(10, Math.max(0, reincarnation)));
}

export function getResearchCost(perk: ResearchDef, currentRank: number): number {
  return perk.baseCostAp + currentRank;
}

export function computeRealmStats(save: RealmSave): RealmStats {
  const totalBuildings = getTotalBuildings(save);
  const archRank = save.research.res_architecture ?? 0;
  const chronoRank = save.research.res_chrono ?? 0;
  const gemcraftRank = save.research.res_gemcraft ?? 0;
  const arcanumRank = save.research.res_arcanum ?? 0;
  const assistRank = save.research.res_assistants ?? 0;
  const fortuneRank = save.research.res_fortune ?? 0;
  const treatyRank = save.research.res_treaty ?? 0;
  const ascendantRank = save.research.res_ascendant ?? 0;

  // Assistants
  let assistants = assistRank * 5;
  if (hasRunUpgrade(save, 'up_guild')) assistants += 4;
  if (save.faction === 'faceless') assistants += 5;
  if (hasFactionUpgrade(save, 'elf_1')) assistants += 3;
  if (hasFactionUpgrade(save, 'undead_1')) assistants += 5;
  if (hasFactionUpgrade(save, 'faceless_1')) {
    assistants += 10 + Math.floor(totalBuildings / 50);
  }

  let perAssistantCpsBonus = 0.02; // base +2% per assistant
  if (save.faction === 'faceless') perAssistantCpsBonus += 0.03;
  if (hasFactionUpgrade(save, 'faceless_2')) perAssistantCpsBonus += 0.05;
  if (hasFactionUpgrade(save, 'elf_4')) perAssistantCpsBonus += 0.04;
  const assistantBonusMult = 1 + assistants * perAssistantCpsBonus;

  // Mana & Spell Power
  let maxMana = 200 + arcanumRank * 50;
  if (hasRunUpgrade(save, 'up_manawell')) maxMana += 80;
  if (hasFactionUpgrade(save, 'angel_1')) maxMana += 60;

  let baseRegen = 3.5 + (save.buildings.spire ?? 0) * 0.06;
  if (hasRunUpgrade(save, 'up_manawell')) baseRegen += 1.5;
  if (hasRunUpgrade(save, 'up_leyline')) baseRegen += 2.5;
  if (hasFactionUpgrade(save, 'angel_4')) baseRegen += Math.floor(totalBuildings / 100) * 2;

  let regenMult = 1 + chronoRank * 0.15;
  if (save.faction === 'angels') regenMult *= 1.6;
  if (hasFactionUpgrade(save, 'angel_1')) regenMult *= 2.0;
  if (hasFactionUpgrade(save, 'titan_3')) regenMult *= 1.3;
  const manaRegen = baseRegen * regenMult;

  let spellPowerMult = 1 + arcanumRank * 0.3;
  if (save.faction === 'angels') spellPowerMult *= 1.25;
  if (hasRunUpgrade(save, 'up_leyline')) spellPowerMult *= 1.4;

  // Core Prestige Multipliers
  const perGemBonus = 0.02 + gemcraftRank * 0.01;
  const gemMult = 1 + save.gems * perGemBonus;
  const reincarnationMult = 1 + 2.5 * save.reincarnation;
  const trophyMult = Math.pow(1.05, save.trophies.length);

  // Global Multiplier
  let globalMult = gemMult * reincarnationMult * trophyMult * assistantBonusMult;
  if (ascendantRank > 0) globalMult *= Math.pow(2, ascendantRank);
  if (save.faction !== null && treatyRank > 0) {
    globalMult *= 1 + treatyRank * 0.4;
  }
  if (hasRunUpgrade(save, 'up_charter')) globalMult *= 1.5;
  if (hasRunUpgrade(save, 'up_resonance')) globalMult *= 2.0;
  if (hasRunUpgrade(save, 'up_decree')) globalMult *= 3.0;

  // Faction Global Scaling
  if (save.faction === 'undead') {
    globalMult *= 1 + (save.runTimeSec / 60) * 0.02;
  }
  if (hasFactionUpgrade(save, 'undead_3')) {
    const lifetimeBonus = Math.min(6, (save.totalPlayTimeSec / 60) * 0.04);
    globalMult *= 1 + lifetimeBonus;
  }
  if (hasFactionUpgrade(save, 'goblin_4')) {
    let tiers25 = 0;
    for (const b of BUILDINGS) {
      if ((save.buildings[b.id] ?? 0) >= 25) tiers25++;
    }
    globalMult *= 1 + tiers25 * 0.15;
  }
  if (hasFactionUpgrade(save, 'titan_4')) {
    let tiers50 = 0;
    for (const b of BUILDINGS) {
      if ((save.buildings[b.id] ?? 0) >= 50) tiers50++;
    }
    globalMult *= 1 + tiers50 * 0.2;
  }
  if (hasFactionUpgrade(save, 'faceless_4')) {
    globalMult *= Math.min(5, 1 + save.abdications * 0.35);
  }

  // Active Spell Global Multipliers
  let activeSpellCount = 0;
  if (save.activeSpells.call_to_arms && save.activeSpells.call_to_arms.remainingSec > 0) {
    activeSpellCount++;
    const bonus = Math.max(0.3, totalBuildings * 0.015) * spellPowerMult;
    globalMult *= 1 + bonus;
  }
  if (save.activeSpells.gem_grinder && save.activeSpells.gem_grinder.remainingSec > 0) {
    activeSpellCount++;
    const gemFactor = 0.35 * Math.log10(save.gems + 10) * spellPowerMult;
    globalMult *= 1 + gemFactor;
  }
  if (save.activeSpells.blood_frenzy && save.activeSpells.blood_frenzy.remainingSec > 0) {
    activeSpellCount++;
    const baseFrenzy = hasFactionUpgrade(save, 'undead_4') ? 4 : 3;
    globalMult *= 1 + (baseFrenzy - 1) * spellPowerMult;
  }
  if (save.activeSpells.lightning_strike && save.activeSpells.lightning_strike.remainingSec > 0) {
    activeSpellCount++;
  }
  if (activeSpellCount > 0 && hasFactionUpgrade(save, 'angel_2')) {
    globalMult *= Math.pow(1.45, activeSpellCount);
  }

  // Per-Building Production
  const lightningTargets =
    save.activeSpells.lightning_strike && save.activeSpells.lightning_strike.remainingSec > 0
      ? save.activeSpells.lightning_strike.targets ?? []
      : [];
  const lightningMult = (save.faction === 'titans' ? 15 : 10) * Math.max(1, spellPowerMult * 0.75 + 0.25);

  const buildingCps = {} as Record<BuildingId, number>;
  let totalCps = 0;

  for (const b of BUILDINGS) {
    const count = save.buildings[b.id] ?? 0;
    if (count <= 0) {
      buildingCps[b.id] = 0;
      continue;
    }
    const ms = getBuildingMilestoneInfo(count, archRank);
    let bMult = ms.mult;

    // Faction-specific building boosts
    if (save.faction === 'titans' && (b.id === 'spire' || b.id === 'roost' || b.id === 'conduit')) {
      bMult *= 1.4;
    }
    if (hasFactionUpgrade(save, 'angel_3') && (b.id === 'spire' || b.id === 'conduit')) bMult *= 3;
    if (hasFactionUpgrade(save, 'elf_3') && (b.id === 'farm' || b.id === 'tavern' || b.id === 'forge')) {
      bMult *= 3.5;
    }
    if (hasFactionUpgrade(save, 'goblin_3') && (b.id === 'forge' || b.id === 'mine')) bMult *= 3.5;
    if (hasFactionUpgrade(save, 'undead_2') && (b.id === 'mine' || b.id === 'citadel')) bMult *= 3.5;
    if (hasFactionUpgrade(save, 'titan_2') && (b.id === 'citadel' || b.id === 'roost' || b.id === 'conduit')) {
      bMult *= 3;
    }
    if (hasFactionUpgrade(save, 'faceless_3') && (b.id === 'spire' || b.id === 'roost')) bMult *= 3.5;

    if (lightningTargets.includes(b.id)) {
      bMult *= lightningMult;
    }

    const prod = count * b.baseProd * bMult * globalMult;
    buildingCps[b.id] = prod;
    totalCps += prod;
  }

  // Tap Value
  let baseTap = 1 * globalMult;
  if (hasRunUpgrade(save, 'up_charter')) baseTap *= 2;
  if (save.faction === 'elves') baseTap *= 2.5;
  if (fortuneRank > 0) baseTap *= 1 + fortuneRank;
  if (hasFactionUpgrade(save, 'elf_4')) baseTap *= 1 + assistants * 0.15;

  let cpsToTapRatio = 0.02 + fortuneRank * 0.05;
  if (save.faction === 'elves') cpsToTapRatio += 0.04;
  if (hasFactionUpgrade(save, 'elf_1')) cpsToTapRatio += 0.08;

  const tapValue = Math.max(1, baseTap + totalCps * cpsToTapRatio);
  const critChance = hasFactionUpgrade(save, 'elf_2') ? 0.25 : 0.05;
  const critMult = hasFactionUpgrade(save, 'elf_2') ? 5 : 2;

  // Offline Efficiency
  let offlineEfficiency = 0.5 + chronoRank * 0.3;
  if (save.faction === 'undead') offlineEfficiency += 0.5;
  if (hasFactionUpgrade(save, 'undead_1')) offlineEfficiency += 0.5;

  const gemBonusMult = 1 + gemcraftRank * 0.2;

  return {
    cps: totalCps,
    tapValue,
    critChance,
    critMult,
    maxMana,
    manaRegen,
    assistants,
    assistantBonusMult,
    gemMult,
    reincarnationMult,
    trophyMult,
    globalMult,
    spellPowerMult,
    offlineEfficiency,
    costReductionMult: getCostReductionMult(save),
    totalBuildings,
    buildingCps,
    pendingGems: calcPendingGems(save.runCoins, gemBonusMult),
    reincarnationThreshold: getReincarnationGemThreshold(save.reincarnation)
  };
}

export function checkTrophies(save: RealmSave): string[] {
  const newlyUnlocked: string[] = [];
  for (const t of TROPHIES) {
    if (!save.trophies.includes(t.id) && t.check(save)) {
      save.trophies.push(t.id);
      newlyUnlocked.push(t.id);
    }
  }
  return newlyUnlocked;
}

export function tapTreasury(
  save: RealmSave,
  rng: () => number = Math.random
): { earned: number; crit: boolean; newTrophies: string[] } {
  const stats = computeRealmStats(save);
  const crit = rng() < stats.critChance;
  const earned = stats.tapValue * (crit ? stats.critMult : 1);
  save.coins += earned;
  save.runCoins += earned;
  save.totalCoins += earned;
  save.totalClicks += 1;
  const newTrophies = checkTrophies(save);
  return { earned, crit, newTrophies };
}

export function buyBuilding(
  save: RealmSave,
  id: BuildingId,
  mode: BuyMode = '1'
): { bought: number; cost: number; newTrophies: string[] } {
  const { count, cost } = getBuildingBulkCost(save, id, mode);
  if (count <= 0 || save.coins < cost) {
    return { bought: 0, cost, newTrophies: [] };
  }
  save.coins -= cost;
  save.buildings[id] = (save.buildings[id] ?? 0) + count;
  const newTrophies = checkTrophies(save);
  return { bought: count, cost, newTrophies };
}

export function chooseFaction(save: RealmSave, factionId: FactionId): boolean {
  if (save.faction !== null) return false;
  if (save.runCoins < FACTION_UNLOCK_COINS && save.coins < FACTION_UNLOCK_COINS) return false;
  save.faction = factionId;
  checkTrophies(save);
  return true;
}

export function buyFactionUpgrade(save: RealmSave, upgradeId: string): boolean {
  if (!save.faction || save.factionUpgrades.includes(upgradeId)) return false;
  const faction = FACTIONS.find((f) => f.id === save.faction);
  const upg = faction?.upgrades.find((u) => u.id === upgradeId);
  if (!upg) return false;
  const cost = getFactionUpgradeCost(save, upg.cost);
  if (save.coins < cost) return false;
  save.coins -= cost;
  save.factionUpgrades.push(upgradeId);
  checkTrophies(save);
  return true;
}

export function buyRunUpgrade(save: RealmSave, upgradeId: string): boolean {
  if (save.runUpgrades.includes(upgradeId)) return false;
  const upg = RUN_UPGRADES.find((u) => u.id === upgradeId);
  if (!upg) return false;
  if (save.coins < upg.cost) return false;
  save.coins -= upg.cost;
  save.runUpgrades.push(upgradeId);
  checkTrophies(save);
  return true;
}

export function castSpell(
  save: RealmSave,
  id: SpellId,
  rng: () => number = Math.random
): { cast: boolean; instantCoins: number; targets?: BuildingId[]; newTrophies: string[] } {
  const def = SPELLS.find((s) => s.id === id);
  if (!def) return { cast: false, instantCoins: 0, newTrophies: [] };

  const cost = getSpellManaCost(save, id);
  if (save.mana < cost) {
    return { cast: false, instantCoins: 0, newTrophies: [] };
  }

  // If lightning strike and no buildings owned, do not waste mana
  const ownedIds = BUILDINGS.map((b) => b.id).filter((bid) => (save.buildings[bid] ?? 0) > 0);
  if (id === 'lightning_strike' && ownedIds.length === 0) {
    return { cast: false, instantCoins: 0, newTrophies: [] };
  }

  save.mana -= cost;
  save.totalSpellsCast += 1;

  const stats = computeRealmStats(save);
  let instantCoins = 0;
  let targets: BuildingId[] | undefined;

  if (id === 'tax_collection') {
    let seconds = 35;
    if (hasFactionUpgrade(save, 'goblin_2')) seconds += 25;
    let taxMult = stats.spellPowerMult;
    if (save.faction === 'goblins') taxMult *= 1.35;
    instantCoins = Math.max(stats.tapValue * 10, stats.cps * seconds * taxMult);
    save.coins += instantCoins;
    save.runCoins += instantCoins;
    save.totalCoins += instantCoins;
  } else {
    let dur = def.durationSec;
    if (id === 'blood_frenzy' && hasFactionUpgrade(save, 'undead_4')) dur += 6;
    if (hasFactionUpgrade(save, 'angel_4')) dur = Math.round(dur * 1.4);

    if (id === 'lightning_strike') {
      const targetCount = hasFactionUpgrade(save, 'titan_1') ? Math.min(2, ownedIds.length) : 1;
      const pool = [...ownedIds];
      targets = [];
      for (let i = 0; i < targetCount; i++) {
        const idx = Math.floor(rng() * pool.length);
        targets.push(pool.splice(idx, 1)[0]);
      }
    }

    save.activeSpells[id] = {
      remainingSec: dur,
      durationSec: dur,
      targets
    };
  }

  const newTrophies = checkTrophies(save);
  return { cast: true, instantCoins, targets, newTrophies };
}

export function toggleSpellAutoCast(save: RealmSave, id: SpellId): boolean {
  save.autoCast[id] = !save.autoCast[id];
  return save.autoCast[id];
}

export function tickRealm(
  save: RealmSave,
  dtSec: number,
  rng: () => number = Math.random
): { earned: number; newTrophies: string[] } {
  const dt = Math.max(0, Math.min(60, dtSec));
  if (dt <= 0) return { earned: 0, newTrophies: [] };

  // Decrement active spell timers
  for (const s of SPELLS) {
    const active = save.activeSpells[s.id];
    if (active) {
      active.remainingSec -= dt;
      if (active.remainingSec <= 0) {
        delete save.activeSpells[s.id];
      }
    }
  }
  if (save.taxAutoCooldown > 0) {
    save.taxAutoCooldown = Math.max(0, save.taxAutoCooldown - dt);
  }

  const stats = computeRealmStats(save);

  // Passive income + Assistant auto-clicks (with Guild upgrade)
  let earned = stats.cps * dt;
  if (hasRunUpgrade(save, 'up_guild') && stats.assistants > 0) {
    earned += stats.tapValue * stats.assistants * 0.25 * dt;
  }

  save.coins += earned;
  save.runCoins += earned;
  save.totalCoins += earned;
  save.runTimeSec += dt;
  save.totalPlayTimeSec += dt;

  // Mana regeneration
  save.mana = Math.min(stats.maxMana, save.mana + stats.manaRegen * dt);

  // Auto-cast spells
  for (const s of SPELLS) {
    if (!save.autoCast[s.id]) continue;
    const cost = getSpellManaCost(save, s.id);
    if (save.mana < cost) continue;
    if (s.id === 'tax_collection') {
      if (save.taxAutoCooldown <= 0 && save.mana >= Math.min(stats.maxMana * 0.85, Math.max(cost, stats.maxMana * 0.5))) {
        const res = castSpell(save, 'tax_collection', rng);
        if (res.cast) {
          earned += res.instantCoins;
          save.taxAutoCooldown = 1.5;
        }
      }
    } else if (!save.activeSpells[s.id]) {
      castSpell(save, s.id, rng);
    }
  }

  const newTrophies = checkTrophies(save);
  return { earned, newTrophies };
}

export function abdicateRealm(save: RealmSave): { gemsGained: number; newTrophies: string[] } {
  const stats = computeRealmStats(save);
  const gemsGained = stats.pendingGems;
  if (gemsGained <= 0) return { gemsGained: 0, newTrophies: [] };

  save.gems += gemsGained;
  save.totalGemsEarned += gemsGained;
  save.abdications += 1;

  save.coins = 0;
  save.runCoins = 0;
  for (const b of BUILDINGS) {
    save.buildings[b.id] = 0;
  }
  save.faction = null;
  save.factionUpgrades = [];
  save.runUpgrades = [];
  save.activeSpells = {};
  save.runTimeSec = 0;
  save.taxAutoCooldown = 0;

  const postStats = computeRealmStats(save);
  save.mana = postStats.maxMana;

  const newTrophies = checkTrophies(save);
  return { gemsGained, newTrophies };
}

export function reincarnateRealm(save: RealmSave): {
  reincarnated: boolean;
  newReincarnation: number;
  apGained: number;
  newTrophies: string[];
} {
  const threshold = getReincarnationGemThreshold(save.reincarnation);
  if (save.gems < threshold) {
    return {
      reincarnated: false,
      newReincarnation: save.reincarnation,
      apGained: 0,
      newTrophies: []
    };
  }

  const apGained = 3 + save.reincarnation * 2;
  save.reincarnation += 1;
  save.ascensionPoints += apGained;
  save.totalApEarned += apGained;

  // Reset run & gems
  save.gems = 0;
  save.coins = 0;
  save.runCoins = 0;
  for (const b of BUILDINGS) {
    save.buildings[b.id] = 0;
  }
  save.faction = null;
  save.factionUpgrades = [];
  save.runUpgrades = [];
  save.activeSpells = {};
  save.runTimeSec = 0;
  save.taxAutoCooldown = 0;

  const postStats = computeRealmStats(save);
  save.mana = postStats.maxMana;

  const newTrophies = checkTrophies(save);
  return {
    reincarnated: true,
    newReincarnation: save.reincarnation,
    apGained,
    newTrophies
  };
}

export function buyResearchPerk(save: RealmSave, id: ResearchId): boolean {
  const perk = RESEARCH_PERKS.find((p) => p.id === id);
  if (!perk) return false;
  const current = save.research[id] ?? 0;
  if (current >= perk.maxRank) return false;
  const cost = getResearchCost(perk, current);
  if (save.ascensionPoints < cost) return false;
  save.ascensionPoints -= cost;
  save.research[id] = current + 1;
  return true;
}

export function applyOfflineProgress(
  save: RealmSave,
  nowMs: number = Date.now()
): OfflineReport | null {
  const rawElapsed = Math.max(0, (nowMs - (save.lastSavedAt || nowMs)) / 1000);
  const elapsedSec = Math.min(MAX_OFFLINE_SECONDS, rawElapsed);
  save.lastSavedAt = nowMs;

  if (elapsedSec < 10) return null;

  const stats = computeRealmStats(save);
  const coinsEarned = stats.cps * elapsedSec * stats.offlineEfficiency;

  if (coinsEarned > 0) {
    save.coins += coinsEarned;
    save.runCoins += coinsEarned;
    save.totalCoins += coinsEarned;
  }
  save.runTimeSec += elapsedSec;
  save.totalPlayTimeSec += elapsedSec;
  save.mana = Math.min(stats.maxMana, save.mana + stats.manaRegen * elapsedSec);
  checkTrophies(save);

  return {
    elapsedSec,
    coinsEarned,
    offlineEfficiency: stats.offlineEfficiency
  };
}

export function saveRealmToStorage(save: RealmSave, nowMs: number = Date.now()): void {
  if (typeof localStorage === 'undefined') return;
  try {
    save.lastSavedAt = nowMs;
    localStorage.setItem(REALM_STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function loadRealmFromStorage(nowMs: number = Date.now()): {
  save: RealmSave;
  offline: OfflineReport | null;
} {
  const fresh = createInitialRealmSave(nowMs);
  if (typeof localStorage === 'undefined') {
    return { save: fresh, offline: null };
  }
  try {
    const raw = localStorage.getItem(REALM_STORAGE_KEY);
    if (!raw) return { save: fresh, offline: null };
    const parsed = JSON.parse(raw) as Partial<RealmSave>;
    const merged: RealmSave = {
      ...fresh,
      ...parsed,
      buildings: { ...fresh.buildings, ...(parsed.buildings ?? {}) },
      research: { ...fresh.research, ...(parsed.research ?? {}) },
      autoCast: { ...fresh.autoCast, ...(parsed.autoCast ?? {}) },
      activeSpells: parsed.activeSpells ?? {},
      factionUpgrades: Array.isArray(parsed.factionUpgrades) ? parsed.factionUpgrades : [],
      runUpgrades: Array.isArray(parsed.runUpgrades) ? parsed.runUpgrades : [],
      trophies: Array.isArray(parsed.trophies) ? parsed.trophies : []
    };
    const offline = applyOfflineProgress(merged, nowMs);
    return { save: merged, offline };
  } catch {
    return { save: fresh, offline: null };
  }
}
