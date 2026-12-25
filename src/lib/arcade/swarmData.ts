export type SynergyTag = 'pyro' | 'frost' | 'volt' | 'blade' | 'void' | 'crit';
export type CardRarity = 'common' | 'rare' | 'epic' | 'legendary';

export type WeaponId =
  | 'bolts'
  | 'blades'
  | 'lightning'
  | 'frost'
  | 'meteor'
  | 'void'
  | 'scythe'
  | 'missiles';

export interface SynergyMeta {
  tag: SynergyTag;
  name: string;
  icon: string;
  color: string;
  tier2Desc: string;
  tier4Desc: string;
}

export const SYNERGIES: Record<SynergyTag, SynergyMeta> = {
  pyro: {
    tag: 'pyro',
    name: 'Pyro',
    icon: '🔥',
    color: '#fb923c',
    tier2Desc: 'Burn DPS +60%',
    tier4Desc: 'Burning foes explode on death'
  },
  frost: {
    tag: 'frost',
    name: 'Frost',
    icon: '❄',
    color: '#38bdf8',
    tier2Desc: 'Chill slow 45%',
    tier4Desc: 'Chilled foes shatter into ice shards'
  },
  volt: {
    tag: 'volt',
    name: 'Volt',
    icon: '⚡',
    color: '#facc15',
    tier2Desc: '+2 Chain bounces',
    tier4Desc: 'Lightning triggers shockwaves'
  },
  blade: {
    tag: 'blade',
    name: 'Blade',
    icon: '⚔',
    color: '#22d3ee',
    tier2Desc: '+35% Spin & Slash speed',
    tier4Desc: 'Blades deal +60% Crit DMG'
  },
  void: {
    tag: 'void',
    name: 'Void',
    icon: '🌀',
    color: '#a855f7',
    tier2Desc: '+35% Area & Pull force',
    tier4Desc: 'Void wells execute weak foes'
  },
  crit: {
    tag: 'crit',
    name: 'Crit',
    icon: '🎯',
    color: '#f43f5e',
    tier2Desc: '+15% Crit Chance',
    tier4Desc: 'Crits heal 2 HP & fire bonus bolts'
  }
};

export interface SwarmBuild {
  // Core stats
  maxHp: number;
  hp: number;
  shield: number;
  speed: number;
  magnetR: number;
  xpMult: number;
  dmgMult: number;
  cooldownMult: number;
  areaMult: number;
  critChance: number;
  critMult: number;
  armor: number; // 0..0.6
  bonusProjectiles: number;
  ricochetBounces: number;
  rerolls: number;

  // Relic flags
  vampiric: number; // heals on kill/crit
  executeThreshold: number; // 0..0.28
  frostfire: boolean;
  staticStride: boolean;
  berserker: boolean;
  thornsNova: boolean;

  // Weapons (0 = locked, 1..5 = level; 5 = EVOLVED!)
  weapons: Record<WeaponId, number>;

  // Deck history & synergy counts
  cards: { id: string; title: string; icon: string; rarity: CardRarity; tags: SynergyTag[]; count: number }[];
  tags: Record<SynergyTag, number>;
}

export interface StartingClass {
  id: string;
  name: string;
  icon: string;
  color: string;
  tagline: string;
  apply: (b: SwarmBuild) => void;
}

export const STARTING_CLASSES: StartingClass[] = [
  {
    id: 'volt-striker',
    name: 'Volt Striker',
    icon: '⚡',
    color: '#facc15',
    tagline: 'Plasma Bolts + Chain Lightning · Fast & chaining',
    apply: (b) => {
      b.weapons.bolts = 1;
      b.weapons.lightning = 1;
      b.speed += 18;
      b.tags.volt += 1;
      b.tags.crit += 1;
    }
  },
  {
    id: 'pyro-bomber',
    name: 'Pyro Bomber',
    icon: '🔥',
    color: '#fb923c',
    tagline: 'Meteor Barrage + Homing Missiles · Explosive AoE',
    apply: (b) => {
      b.weapons.meteor = 1;
      b.weapons.missiles = 1;
      b.areaMult += 0.15;
      b.tags.pyro += 2;
    }
  },
  {
    id: 'cryo-weaver',
    name: 'Cryo Weaver',
    icon: '❄',
    color: '#38bdf8',
    tagline: 'Cryo Shards + Void Singularity · Freeze & crush',
    apply: (b) => {
      b.weapons.frost = 1;
      b.weapons.void = 1;
      b.cooldownMult *= 0.92;
      b.tags.frost += 1;
      b.tags.void += 1;
    }
  },
  {
    id: 'blade-dancer',
    name: 'Blade Dancer',
    icon: '⚔',
    color: '#22d3ee',
    tagline: 'Orbit Sawblades + Boomerang Scythes · Melee crits',
    apply: (b) => {
      b.weapons.blades = 1;
      b.weapons.scythe = 1;
      b.critChance += 0.12;
      b.tags.blade += 1;
      b.tags.crit += 1;
    }
  }
];

export function createInitialSwarmBuild(classId: string): SwarmBuild {
  const build: SwarmBuild = {
    maxHp: 110,
    hp: 110,
    shield: 0,
    speed: 182,
    magnetR: 105,
    xpMult: 1,
    dmgMult: 1,
    cooldownMult: 1,
    areaMult: 1,
    critChance: 0.1,
    critMult: 1.85,
    armor: 0,
    bonusProjectiles: 0,
    ricochetBounces: 0,
    rerolls: 2,
    vampiric: 0,
    executeThreshold: 0,
    frostfire: false,
    staticStride: false,
    berserker: false,
    thornsNova: false,
    weapons: {
      bolts: 0,
      blades: 0,
      lightning: 0,
      frost: 0,
      meteor: 0,
      void: 0,
      scythe: 0,
      missiles: 0
    },
    cards: [],
    tags: { pyro: 0, frost: 0, volt: 0, blade: 0, void: 0, crit: 0 }
  };

  const cls =
    STARTING_CLASSES.find((c) => c.id === classId) ??
    STARTING_CLASSES[Math.floor(Math.random() * STARTING_CLASSES.length)];
  cls.apply(build);
  return build;
}

export interface UpgradeCard {
  id: string;
  title: string;
  subtitle: string;
  desc: string;
  icon: string;
  rarity: CardRarity;
  tags: SynergyTag[];
  apply: (b: SwarmBuild) => void;
}

const WEAPON_INFO: Record<
  WeaponId,
  { name: string; evolvedName: string; icon: string; tags: SynergyTag[]; desc: string; evoDesc: string }
> = {
  bolts: {
    name: 'Plasma Bolts',
    evolvedName: 'RAILGUN BARRAGE',
    icon: '☄',
    tags: ['volt', 'crit'],
    desc: 'Rapid auto-aim plasma bolts',
    evoDesc: 'EVOLVED: Piercing hyper-velocity rail beams!'
  },
  blades: {
    name: 'Orbit Sawblades',
    evolvedName: 'PHANTOM CHAKRAMS',
    icon: '✦',
    tags: ['blade'],
    desc: 'Spinning energy blades circle you',
    evoDesc: 'EVOLVED: Dual counter-spinning crimson saw rings!'
  },
  lightning: {
    name: 'Chain Lightning',
    evolvedName: 'THUNDERSTORM',
    icon: '⚡',
    tags: ['volt'],
    desc: 'Forked arcs leap across packs',
    evoDesc: 'EVOLVED: Continuous sky-strikes & shockwaves!'
  },
  frost: {
    name: 'Cryo Shards',
    evolvedName: 'BLIZZARD NOVA',
    icon: '❄',
    tags: ['frost'],
    desc: 'Piercing ice lances chill enemies',
    evoDesc: 'EVOLVED: Freezing 12-shard radial volleys!'
  },
  meteor: {
    name: 'Meteor Barrage',
    evolvedName: 'INFERNO CATACLYSM',
    icon: '🔥',
    tags: ['pyro'],
    desc: 'Explosive meteors leave burning lava',
    evoDesc: 'EVOLVED: Giant twin meteors & scorching magma!'
  },
  void: {
    name: 'Void Singularity',
    evolvedName: 'EVENT HORIZON',
    icon: '🌀',
    tags: ['void'],
    desc: 'Black holes pull & crush swarms',
    evoDesc: 'EVOLVED: Massive crushing gravity wells!'
  },
  scythe: {
    name: 'Boomerang Scythe',
    evolvedName: 'REAPER VORTEX',
    icon: '☽',
    tags: ['blade', 'crit'],
    desc: 'Piercing scythes curve out & return',
    evoDesc: 'EVOLVED: Giant crit-shredding spectral scythes!'
  },
  missiles: {
    name: 'Homing Missiles',
    evolvedName: 'SWARM SALVO',
    icon: '🚀',
    tags: ['pyro', 'crit'],
    desc: 'Lock-on rockets blast dense packs',
    evoDesc: 'EVOLVED: Rapid 6-missile cluster barrages!'
  }
};

export function recordCardPick(build: SwarmBuild, card: UpgradeCard): void {
  card.apply(build);
  for (const tag of card.tags) {
    build.tags[tag] += 1;
  }
  const existing = build.cards.find((c) => c.id === card.id);
  if (existing) existing.count += 1;
  else {
    build.cards.push({
      id: card.id,
      title: card.title,
      icon: card.icon,
      rarity: card.rarity,
      tags: card.tags,
      count: 1
    });
  }
}

export function drawUpgradeCards(build: SwarmBuild, guaranteeHighRarity = false): UpgradeCard[] {
  const candidates: UpgradeCard[] = [];
  const activeWeaponCount = (Object.values(build.weapons) as number[]).filter((lv) => lv > 0).length;

  // 1. Weapon cards (unlock up to 5 active weapons, upgrade up to Lv.5 Evolution!)
  for (const wid of Object.keys(WEAPON_INFO) as WeaponId[]) {
    const lv = build.weapons[wid];
    if (lv >= 5) continue;
    if (lv === 0 && activeWeaponCount >= 5) continue;
    const info = WEAPON_INFO[wid];
    const nextLv = lv + 1;
    const isEvo = nextLv === 5;
    candidates.push({
      id: `weapon-${wid}`,
      title: isEvo ? info.evolvedName : lv === 0 ? `Unlock ${info.name}` : `${info.name} Lv.${nextLv}`,
      subtitle: isEvo ? 'WEAPON EVOLUTION' : lv === 0 ? 'NEW WEAPON' : 'WEAPON UPGRADE',
      desc: isEvo ? info.evoDesc : info.desc,
      icon: info.icon,
      rarity: isEvo ? 'legendary' : lv === 0 ? 'rare' : 'common',
      tags: info.tags,
      apply: (b) => {
        b.weapons[wid] = Math.min(5, b.weapons[wid] + 1);
      }
    });
  }

  // 2. Build-defining Roguelike Relic Cards
  const relics: (UpgradeCard & { allow?: (b: SwarmBuild) => boolean })[] = [
    {
      id: 'twin-echo',
      title: 'Twin Echo',
      subtitle: 'LEGENDARY RELIC',
      desc: '+1 Projectile to ALL projectile weapons',
      icon: '♊',
      rarity: 'legendary',
      tags: ['crit', 'volt'],
      apply: (b) => { b.bonusProjectiles += 1; }
    },
    {
      id: 'frostfire-reactor',
      title: 'Frostfire Reactor',
      subtitle: 'LEGENDARY RELIC',
      desc: 'Burning foes take +65% Frost DMG & shatter explosively',
      icon: '⚛',
      rarity: 'legendary',
      tags: ['pyro', 'frost'],
      allow: (b) => !b.frostfire,
      apply: (b) => { b.frostfire = true; b.dmgMult += 0.2; }
    },
    {
      id: 'glass-cannon',
      title: 'Glass Cannon',
      subtitle: 'EPIC RELIC',
      desc: '+75% All Damage, but -25% Max HP',
      icon: '💎',
      rarity: 'epic',
      tags: ['crit', 'void'],
      apply: (b) => {
        b.dmgMult += 0.75;
        b.maxHp = Math.max(50, Math.floor(b.maxHp * 0.75));
        b.hp = Math.min(b.hp, b.maxHp);
      }
    },
    {
      id: 'overclock-core',
      title: 'Overclock Core',
      subtitle: 'EPIC RELIC',
      desc: '-22% All Cooldowns & +18% Move Speed',
      icon: '⚙',
      rarity: 'epic',
      tags: ['volt', 'blade'],
      apply: (b) => {
        b.cooldownMult *= 0.78;
        b.speed *= 1.18;
      }
    },
    {
      id: 'ricochet-prism',
      title: 'Ricochet Prism',
      subtitle: 'EPIC RELIC',
      desc: 'Bolts & Cryo Shards bounce to +2 extra enemies',
      icon: '◈',
      rarity: 'epic',
      tags: ['volt', 'frost'],
      apply: (b) => { b.ricochetBounces += 2; }
    },
    {
      id: 'static-stride',
      title: 'Static Stride',
      subtitle: 'EPIC RELIC',
      desc: 'Moving builds charge & fires free Chain Lightning bursts',
      icon: '⚡',
      rarity: 'epic',
      tags: ['volt'],
      allow: (b) => !b.staticStride,
      apply: (b) => { b.staticStride = true; b.speed += 15; }
    },
    {
      id: 'vampiric-siphon',
      title: 'Vampiric Siphon',
      subtitle: 'RARE RELIC',
      desc: 'Kills & crits siphon HP; overheal builds Overshield',
      icon: '🩸',
      rarity: 'rare',
      tags: ['void', 'crit'],
      apply: (b) => { b.vampiric += 1; }
    },
    {
      id: 'executioner-mark',
      title: "Executioner's Mark",
      subtitle: 'RARE RELIC',
      desc: 'Instantly execute non-bosses below 22% HP',
      icon: '☠',
      rarity: 'rare',
      tags: ['blade', 'void'],
      allow: (b) => b.executeThreshold < 0.25,
      apply: (b) => { b.executeThreshold = Math.min(0.28, b.executeThreshold + 0.22); }
    },
    {
      id: 'berserker-blood',
      title: 'Berserker Blood',
      subtitle: 'RARE RELIC',
      desc: 'Up to +100% Fire Rate as your HP drops lower',
      icon: '💢',
      rarity: 'rare',
      tags: ['pyro', 'blade'],
      allow: (b) => !b.berserker,
      apply: (b) => { b.berserker = true; b.maxHp += 20; b.hp += 20; }
    },
    {
      id: 'crit-catalyst',
      title: 'Crit Catalyst',
      subtitle: 'RARE RELIC',
      desc: '+16% Crit Chance & +45% Crit Damage',
      icon: '🎯',
      rarity: 'rare',
      tags: ['crit'],
      apply: (b) => { b.critChance += 0.16; b.critMult += 0.45; }
    },
    {
      id: 'titanium-plating',
      title: 'Titanium Plating',
      subtitle: 'RARE RELIC',
      desc: '+45 Max HP, +20% Armor & shockwave when hit',
      icon: '🛡',
      rarity: 'rare',
      tags: ['void'],
      apply: (b) => {
        b.maxHp += 45;
        b.hp = Math.min(b.maxHp, b.hp + 45);
        b.armor = Math.min(0.6, b.armor + 0.2);
        b.thornsNova = true;
      }
    },
    {
      id: 'area-amplifier',
      title: 'Area Amplifier',
      subtitle: 'RARE RELIC',
      desc: '+32% Blast Radius, Blade Size & Void Pull Area',
      icon: '◎',
      rarity: 'rare',
      tags: ['pyro', 'void'],
      apply: (b) => { b.areaMult += 0.32; }
    },
    {
      id: 'golden-greed',
      title: 'Golden Greed',
      subtitle: 'COMMON RELIC',
      desc: '+30% XP Gain & +2 Card Rerolls',
      icon: '★',
      rarity: 'common',
      tags: ['crit'],
      apply: (b) => { b.xpMult += 0.3; b.rerolls += 2; }
    },
    {
      id: 'gravity-magnet',
      title: 'Gravity Magnet',
      subtitle: 'COMMON RELIC',
      desc: '+65% XP Pickup Range & +15% Move Speed',
      icon: '🧲',
      rarity: 'common',
      tags: ['void'],
      apply: (b) => { b.magnetR += 68; b.speed *= 1.15; }
    },
    {
      id: 'pyro-core',
      title: 'Inferno Core',
      subtitle: 'COMMON RELIC',
      desc: '+25% All Damage & Pyro synergy stack',
      icon: '🔥',
      rarity: 'common',
      tags: ['pyro'],
      apply: (b) => { b.dmgMult += 0.25; }
    },
    {
      id: 'cryo-core',
      title: 'Permafrost Core',
      subtitle: 'COMMON RELIC',
      desc: '-12% Cooldowns & Frost synergy stack',
      icon: '❄',
      rarity: 'common',
      tags: ['frost'],
      apply: (b) => { b.cooldownMult *= 0.88; }
    },
    {
      id: 'medkit',
      title: 'Nano Medkit',
      subtitle: 'COMMON RELIC',
      desc: '+25 Max HP & Restore 65% Health immediately',
      icon: '♥',
      rarity: 'common',
      tags: ['blade'],
      apply: (b) => {
        b.maxHp += 25;
        b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.65);
      }
    }
  ];

  for (const r of relics) {
    if (!r.allow || r.allow(build)) candidates.push(r);
  }

  // Weighted random draft of 3 unique cards
  const rarityWeight: Record<CardRarity, number> = guaranteeHighRarity
    ? { common: 1, rare: 4, epic: 8, legendary: 7 }
    : { common: 10, rare: 6, epic: 3.5, legendary: 1.6 };

  const picked: UpgradeCard[] = [];
  const pool = candidates.slice();

  while (picked.length < 3 && pool.length > 0) {
    let totalW = 0;
    for (const c of pool) totalW += rarityWeight[c.rarity];
    let roll = Math.random() * totalW;
    let idx = 0;
    for (let i = 0; i < pool.length; i++) {
      roll -= rarityWeight[pool[i].rarity];
      if (roll <= 0) {
        idx = i;
        break;
      }
    }
    picked.push(pool.splice(idx, 1)[0]);
  }

  return picked;
}
