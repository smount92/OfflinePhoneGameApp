export type DieFaceKind =
  | 'damage'
  | 'cleave'
  | 'poison'
  | 'shield'
  | 'heal'
  | 'mana'
  | 'weaken'
  | 'revive'
  | 'blank';

export interface DieFace {
  kind: DieFaceKind;
  value: number;
}

export interface DiceHero {
  id: string;
  baseRole: 'knight' | 'rogue' | 'archer' | 'mage' | 'cleric';
  name: string;
  tier: number;
  icon: string;
  color: string;
  hp: number;
  maxHp: number;
  shield: number;
  poison: number;
  faces: DieFace[]; // 6 faces
  rolledIdx: number;
  locked: boolean;
  used: boolean;
}

export interface DiceEnemy {
  id: string;
  name: string;
  icon: string;
  color: string;
  hp: number;
  maxHp: number;
  poison: number;
  intentDmg: number;
  intentPoison?: number;
  targetHeroIdx: number; // -1 for AoE all heroes
  boss?: boolean;
}

export type DiceDifficulty = 'normal' | 'hard' | 'nightmare';

export interface DiceItem {
  id: string;
  name: string;
  icon: string;
  desc: string;
  color: string;
  count: number;
}

export interface DiceRunMods {
  bonusRerolls: number;
  startMana: number;
  vampiric: boolean;
  venomBoost: boolean;
  mirrorShield: boolean;
  executioner: boolean;
  spellPower: number;
  phoenix: boolean;
}

export interface DiceReward {
  id: string;
  title: string;
  desc: string;
  icon: string;
  color: string;
  kind: 'promote' | 'item';
  item?: DiceItem;
  apply: (heroes: DiceHero[], mods: DiceRunMods) => void;
}

export const MAX_DICE_WAVES = 16;

export function createInitialRunMods(): DiceRunMods {
  return {
    bonusRerolls: 0,
    startMana: 0,
    vampiric: false,
    venomBoost: false,
    mirrorShield: false,
    executioner: false,
    spellPower: 0,
    phoenix: false
  };
}

export function createStartingParty(): DiceHero[] {
  return [
    {
      id: 'h-knight',
      baseRole: 'knight',
      name: 'Knight',
      tier: 1,
      icon: '🛡',
      color: '#94a3b8',
      hp: 8,
      maxHp: 8,
      shield: 0,
      poison: 0,
      faces: [
        { kind: 'damage', value: 2 },
        { kind: 'damage', value: 2 },
        { kind: 'shield', value: 3 },
        { kind: 'shield', value: 2 },
        { kind: 'weaken', value: 2 },
        { kind: 'blank', value: 0 }
      ],
      rolledIdx: 0,
      locked: false,
      used: false
    },
    {
      id: 'h-rogue',
      baseRole: 'rogue',
      name: 'Rogue',
      tier: 1,
      icon: '🗡',
      color: '#facc15',
      hp: 6,
      maxHp: 6,
      shield: 0,
      poison: 0,
      faces: [
        { kind: 'damage', value: 3 },
        { kind: 'damage', value: 2 },
        { kind: 'poison', value: 2 },
        { kind: 'damage', value: 2 },
        { kind: 'blank', value: 0 },
        { kind: 'blank', value: 0 }
      ],
      rolledIdx: 0,
      locked: false,
      used: false
    },
    {
      id: 'h-archer',
      baseRole: 'archer',
      name: 'Archer',
      tier: 1,
      icon: '🏹',
      color: '#fb923c',
      hp: 6,
      maxHp: 6,
      shield: 0,
      poison: 0,
      faces: [
        { kind: 'cleave', value: 2 },
        { kind: 'damage', value: 2 },
        { kind: 'damage', value: 2 },
        { kind: 'cleave', value: 1 },
        { kind: 'shield', value: 1 },
        { kind: 'blank', value: 0 }
      ],
      rolledIdx: 0,
      locked: false,
      used: false
    },
    {
      id: 'h-mage',
      baseRole: 'mage',
      name: 'Mage',
      tier: 1,
      icon: '🔮',
      color: '#38bdf8',
      hp: 5,
      maxHp: 5,
      shield: 0,
      poison: 0,
      faces: [
        { kind: 'mana', value: 3 },
        { kind: 'mana', value: 2 },
        { kind: 'mana', value: 2 },
        { kind: 'mana', value: 1 },
        { kind: 'damage', value: 1 },
        { kind: 'blank', value: 0 }
      ],
      rolledIdx: 0,
      locked: false,
      used: false
    },
    {
      id: 'h-cleric',
      baseRole: 'cleric',
      name: 'Cleric',
      tier: 1,
      icon: '✚',
      color: '#ef4444',
      hp: 6,
      maxHp: 6,
      shield: 0,
      poison: 0,
      faces: [
        { kind: 'heal', value: 3 },
        { kind: 'heal', value: 2 },
        { kind: 'shield', value: 2 },
        { kind: 'mana', value: 2 },
        { kind: 'revive', value: 3 },
        { kind: 'blank', value: 0 }
      ],
      rolledIdx: 0,
      locked: false,
      used: false
    }
  ];
}

export function spawnEnemyWave(
  wave: number,
  heroes: DiceHero[],
  difficulty: DiceDifficulty = 'normal'
): DiceEnemy[] {
  const living = heroes.map((h, i) => (h.hp > 0 ? i : -1)).filter((i) => i !== -1);
  const pickTarget = () => living[Math.floor(Math.random() * living.length)] ?? 0;
  const hpMult = difficulty === 'nightmare' ? 1.55 : difficulty === 'hard' ? 1.28 : 1.1;
  const dmgBonus = difficulty === 'nightmare' ? 2 : difficulty === 'hard' ? 1 : 0;

  if (wave === 6) {
    const bossHp = Math.round(30 * hpMult);
    return [
      { id: `e-boss-${wave}`, name: 'Bone Warden', icon: '💀', color: '#c084fc', hp: bossHp, maxHp: bossHp, poison: 0, intentDmg: 5 + dmgBonus, targetHeroIdx: pickTarget(), boss: true },
      { id: `e-add-${wave}a`, name: 'Imp', icon: '👹', color: '#fb923c', hp: Math.round(9 * hpMult), maxHp: Math.round(9 * hpMult), poison: 0, intentDmg: 3 + dmgBonus, targetHeroIdx: pickTarget() },
      { id: `e-add-${wave}b`, name: 'Spider', icon: '🕷', color: '#84cc16', hp: Math.round(8 * hpMult), maxHp: Math.round(8 * hpMult), poison: 0, intentDmg: 2 + dmgBonus, intentPoison: 1, targetHeroIdx: pickTarget() }
    ];
  }
  if (wave === 11) {
    const bossHp = Math.round(48 * hpMult);
    return [
      { id: `e-boss-11`, name: 'Lich King', icon: '👑', color: '#a855f7', hp: bossHp, maxHp: bossHp, poison: 0, intentDmg: 4 + dmgBonus, intentPoison: 1, targetHeroIdx: -1, boss: true },
      { id: `e-add-11a`, name: 'Skeleton', icon: '☠', color: '#cbd5e1', hp: Math.round(13 * hpMult), maxHp: Math.round(13 * hpMult), poison: 0, intentDmg: 4 + dmgBonus, targetHeroIdx: pickTarget() },
      { id: `e-add-11b`, name: 'Skeleton', icon: '☠', color: '#cbd5e1', hp: Math.round(13 * hpMult), maxHp: Math.round(13 * hpMult), poison: 0, intentDmg: 4 + dmgBonus, targetHeroIdx: pickTarget() }
    ];
  }
  if (wave === 16) {
    const bossHp = Math.round(72 * hpMult);
    return [
      { id: `e-boss-16`, name: 'Crimson Dragon', icon: '🐉', color: '#ef4444', hp: bossHp, maxHp: bossHp, poison: 0, intentDmg: 5 + dmgBonus, targetHeroIdx: -1, boss: true },
      { id: `e-add-16`, name: 'Wyrmling', icon: '🦎', color: '#f97316', hp: Math.round(18 * hpMult), maxHp: Math.round(18 * hpMult), poison: 0, intentDmg: 4 + dmgBonus, targetHeroIdx: pickTarget() }
    ];
  }

  const count = Math.min(4, 2 + Math.floor((wave + 1) / 3));
  const pool = [
    { name: 'Slime', icon: '🟢', color: '#22c55e', baseHp: 5, baseDmg: 2, poison: 0, aoe: false },
    { name: 'Goblin', icon: '👺', color: '#f97316', baseHp: 6, baseDmg: 3, poison: 0, aoe: false },
    { name: 'Venom Spider', icon: '🕷', color: '#84cc16', baseHp: 7, baseDmg: 2, poison: 1, aoe: false },
    { name: 'Skeleton', icon: '☠', color: '#cbd5e1', baseHp: 8, baseDmg: 3, poison: 0, aoe: false },
    { name: 'Gargoyle', icon: '🗿', color: '#94a3b8', baseHp: 12, baseDmg: 4, poison: 0, aoe: false },
    { name: 'Orc Brute', icon: '👹', color: '#ef4444', baseHp: 13, baseDmg: 5, poison: 0, aoe: false },
    { name: 'Necromancer', icon: '🧙', color: '#c084fc', baseHp: 14, baseDmg: 3, poison: 0, aoe: true },
    { name: 'Frost Giant', icon: '❄', color: '#38bdf8', baseHp: 19, baseDmg: 6, poison: 0, aoe: false }
  ];

  const maxIdx = Math.min(pool.length, 2 + Math.floor(wave / 2));
  const out: DiceEnemy[] = [];
  for (let i = 0; i < count; i++) {
    const t = pool[Math.floor(Math.random() * maxIdx)];
    const hp = Math.round((t.baseHp + Math.floor(wave * 1.45)) * hpMult);
    out.push({
      id: `e-${wave}-${i}`,
      name: t.name,
      icon: t.icon,
      color: t.color,
      hp,
      maxHp: hp,
      poison: 0,
      intentDmg: t.baseDmg + Math.floor(wave / 3) + dmgBonus,
      intentPoison: t.poison || undefined,
      targetHeroIdx: t.aoe ? -1 : pickTarget()
    });
  }
  return out;
}

export function generateDiceRewards(heroes: DiceHero[], ownedItemIds: string[], wave = 1): DiceReward[] {
  const promotions: DiceReward[] = [];

  // Knight promotions
  const knight = heroes[0];
  if (knight.tier === 1) {
    promotions.push(
      {
        id: 'up-paladin',
        kind: 'promote',
        title: 'Knight → Paladin (T2)',
        desc: '+4 HP · 4 DMG, 5 Shield, 3 Heal',
        icon: '⚜',
        color: '#facc15',
        apply: (hs) => {
          const h = hs[0];
          h.name = 'Paladin'; h.icon = '⚜'; h.tier = 2; h.maxHp += 4; h.hp = h.maxHp;
          h.faces = [
            { kind: 'damage', value: 4 }, { kind: 'damage', value: 3 },
            { kind: 'shield', value: 5 }, { kind: 'shield', value: 3 },
            { kind: 'heal', value: 3 }, { kind: 'weaken', value: 3 }
          ];
        }
      },
      {
        id: 'up-warden',
        kind: 'promote',
        title: 'Knight → Warden (T2)',
        desc: '+5 HP · 6 Shield, 4 Weaken, 3 Cleave',
        icon: '🏰',
        color: '#94a3b8',
        apply: (hs) => {
          const h = hs[0];
          h.name = 'Warden'; h.icon = '🏰'; h.tier = 2; h.maxHp += 5; h.hp = h.maxHp;
          h.faces = [
            { kind: 'shield', value: 6 }, { kind: 'shield', value: 4 },
            { kind: 'weaken', value: 4 }, { kind: 'weaken', value: 3 },
            { kind: 'cleave', value: 2 }, { kind: 'damage', value: 3 }
          ];
        }
      }
    );
  } else if (knight.tier === 2 && wave >= 6) {
    promotions.push({
      id: 'up-valkyrie',
      kind: 'promote',
      title: `${knight.name} → Valkyrie (T3)`,
      desc: '+5 HP · 7 Shield, 4 Cleave, Revive 5',
      icon: '🪽',
      color: '#fde047',
      apply: (hs) => {
        const h = hs[0];
        h.name = 'Valkyrie'; h.icon = '🪽'; h.tier = 3; h.maxHp += 5; h.hp = h.maxHp;
        h.faces = [
          { kind: 'shield', value: 7 }, { kind: 'shield', value: 5 },
          { kind: 'cleave', value: 4 }, { kind: 'damage', value: 6 },
          { kind: 'revive', value: 5 }, { kind: 'weaken', value: 4 }
        ];
      }
    });
  }

  // Rogue promotions
  const rogue = heroes[1];
  if (rogue.tier === 1) {
    promotions.push(
      {
        id: 'up-assassin',
        kind: 'promote',
        title: 'Rogue → Assassin (T2)',
        desc: '+2 HP · 5 DMG, 4 DMG, 3 Poison',
        icon: '🗡',
        color: '#f43f5e',
        apply: (hs) => {
          const h = hs[1];
          h.name = 'Assassin'; h.icon = '🗡'; h.tier = 2; h.maxHp += 2; h.hp = h.maxHp;
          h.faces = [
            { kind: 'damage', value: 5 }, { kind: 'damage', value: 4 },
            { kind: 'damage', value: 3 }, { kind: 'poison', value: 3 },
            { kind: 'poison', value: 2 }, { kind: 'blank', value: 0 }
          ];
        }
      },
      {
        id: 'up-venomancer',
        kind: 'promote',
        title: 'Rogue → Venomancer (T2)',
        desc: '+2 HP · Heavy Poison (4/3/3) + Cleave',
        icon: '☠',
        color: '#22c55e',
        apply: (hs) => {
          const h = hs[1];
          h.name = 'Venomancer'; h.icon = '☠'; h.tier = 2; h.maxHp += 2; h.hp = h.maxHp;
          h.faces = [
            { kind: 'poison', value: 4 }, { kind: 'poison', value: 3 },
            { kind: 'poison', value: 3 }, { kind: 'cleave', value: 2 },
            { kind: 'weaken', value: 3 }, { kind: 'damage', value: 3 }
          ];
        }
      }
    );
  } else if (rogue.tier === 2 && wave >= 6) {
    promotions.push({
      id: 'up-shadowblade',
      kind: 'promote',
      title: `${rogue.name} → Shadowblade (T3)`,
      desc: '+3 HP · 7 DMG, 5 DMG, 4 Poison, 3 Cleave',
      icon: '🌑',
      color: '#e11d48',
      apply: (hs) => {
        const h = hs[1];
        h.name = 'Shadowblade'; h.icon = '🌑'; h.tier = 3; h.maxHp += 3; h.hp = h.maxHp;
        h.faces = [
          { kind: 'damage', value: 7 }, { kind: 'damage', value: 5 },
          { kind: 'damage', value: 5 }, { kind: 'poison', value: 4 },
          { kind: 'cleave', value: 3 }, { kind: 'weaken', value: 4 }
        ];
      }
    });
  }

  // Archer promotions
  const archer = heroes[2];
  if (archer.tier === 1) {
    promotions.push(
      {
        id: 'up-sniper',
        kind: 'promote',
        title: 'Archer → Sniper (T2)',
        desc: '+2 HP · 5 DMG, 3 Cleave, no blanks',
        icon: '🎯',
        color: '#fb923c',
        apply: (hs) => {
          const h = hs[2];
          h.name = 'Sniper'; h.icon = '🎯'; h.tier = 2; h.maxHp += 2; h.hp = h.maxHp;
          h.faces = [
            { kind: 'damage', value: 5 }, { kind: 'damage', value: 4 },
            { kind: 'cleave', value: 3 }, { kind: 'cleave', value: 2 },
            { kind: 'weaken', value: 2 }, { kind: 'shield', value: 2 }
          ];
        }
      },
      {
        id: 'up-bombardier',
        kind: 'promote',
        title: 'Archer → Bombardier (T2)',
        desc: '+3 HP · 3× Cleave faces + Weaken',
        icon: '💣',
        color: '#f97316',
        apply: (hs) => {
          const h = hs[2];
          h.name = 'Bombardier'; h.icon = '💣'; h.tier = 2; h.maxHp += 3; h.hp = h.maxHp;
          h.faces = [
            { kind: 'cleave', value: 3 }, { kind: 'cleave', value: 3 },
            { kind: 'cleave', value: 2 }, { kind: 'weaken', value: 3 },
            { kind: 'damage', value: 3 }, { kind: 'shield', value: 2 }
          ];
        }
      }
    );
  } else if (archer.tier === 2 && wave >= 6) {
    promotions.push({
      id: 'up-starbow',
      kind: 'promote',
      title: `${archer.name} → Starbow (T3)`,
      desc: '+3 HP · 6 DMG, 4 Cleave, 3 Mana',
      icon: '🌟',
      color: '#fbbf24',
      apply: (hs) => {
        const h = hs[2];
        h.name = 'Starbow'; h.icon = '🌟'; h.tier = 3; h.maxHp += 3; h.hp = h.maxHp;
        h.faces = [
          { kind: 'cleave', value: 4 }, { kind: 'cleave', value: 3 },
          { kind: 'damage', value: 6 }, { kind: 'damage', value: 5 },
          { kind: 'mana', value: 3 }, { kind: 'weaken', value: 3 }
        ];
      }
    });
  }

  // Mage promotions
  const mage = heroes[3];
  if (mage.tier === 1) {
    promotions.push(
      {
        id: 'up-archmage',
        kind: 'promote',
        title: 'Mage → Archmage (T2)',
        desc: '+2 HP · 4 Mana, 3 Mana, 2 Cleave',
        icon: '🔮',
        color: '#38bdf8',
        apply: (hs) => {
          const h = hs[3];
          h.name = 'Archmage'; h.icon = '🔮'; h.tier = 2; h.maxHp += 2; h.hp = h.maxHp;
          h.faces = [
            { kind: 'mana', value: 4 }, { kind: 'mana', value: 3 },
            { kind: 'mana', value: 3 }, { kind: 'mana', value: 2 },
            { kind: 'cleave', value: 2 }, { kind: 'shield', value: 3 }
          ];
        }
      },
      {
        id: 'up-pyro',
        kind: 'promote',
        title: 'Mage → Pyromancer (T2)',
        desc: '+2 HP · 3 Cleave, 3 Mana, 4 DMG',
        icon: '🔥',
        color: '#f97316',
        apply: (hs) => {
          const h = hs[3];
          h.name = 'Pyromancer'; h.icon = '🔥'; h.tier = 2; h.maxHp += 2; h.hp = h.maxHp;
          h.faces = [
            { kind: 'cleave', value: 3 }, { kind: 'cleave', value: 2 },
            { kind: 'damage', value: 4 }, { kind: 'mana', value: 3 },
            { kind: 'mana', value: 2 }, { kind: 'mana', value: 2 }
          ];
        }
      }
    );
  } else if (mage.tier === 2 && wave >= 6) {
    promotions.push({
      id: 'up-chrono',
      kind: 'promote',
      title: `${mage.name} → Chronomancer (T3)`,
      desc: '+3 HP · 5 Mana, 4 Mana, 3 Cleave, 4 Shield',
      icon: '⏳',
      color: '#60a5fa',
      apply: (hs) => {
        const h = hs[3];
        h.name = 'Chronomancer'; h.icon = '⏳'; h.tier = 3; h.maxHp += 3; h.hp = h.maxHp;
        h.faces = [
          { kind: 'mana', value: 5 }, { kind: 'mana', value: 4 },
          { kind: 'mana', value: 3 }, { kind: 'cleave', value: 3 },
          { kind: 'shield', value: 4 }, { kind: 'weaken', value: 4 }
        ];
      }
    });
  }

  // Cleric promotions
  const cleric = heroes[4];
  if (cleric.tier === 1) {
    promotions.push(
      {
        id: 'up-oracle',
        kind: 'promote',
        title: 'Cleric → Oracle (T2)',
        desc: '+3 HP · 4 Heal, 3 Mana, Revive 4',
        icon: '✨',
        color: '#c084fc',
        apply: (hs) => {
          const h = hs[4];
          h.name = 'Oracle'; h.icon = '✨'; h.tier = 2; h.maxHp += 3; h.hp = h.maxHp;
          h.faces = [
            { kind: 'heal', value: 4 }, { kind: 'heal', value: 3 },
            { kind: 'revive', value: 4 }, { kind: 'mana', value: 3 },
            { kind: 'shield', value: 3 }, { kind: 'mana', value: 2 }
          ];
        }
      },
      {
        id: 'up-vamp',
        kind: 'promote',
        title: 'Cleric → Blood Priest (T2)',
        desc: '+3 HP · 4 DMG, 4 Heal, 3 Shield',
        icon: '🩸',
        color: '#ef4444',
        apply: (hs) => {
          const h = hs[4];
          h.name = 'Blood Priest'; h.icon = '🩸'; h.tier = 2; h.maxHp += 3; h.hp = h.maxHp;
          h.faces = [
            { kind: 'damage', value: 4 }, { kind: 'heal', value: 4 },
            { kind: 'heal', value: 3 }, { kind: 'shield', value: 3 },
            { kind: 'revive', value: 4 }, { kind: 'poison', value: 2 }
          ];
        }
      }
    );
  } else if (cleric.tier === 2 && wave >= 6) {
    promotions.push({
      id: 'up-seraph',
      kind: 'promote',
      title: `${cleric.name} → Seraph (T3)`,
      desc: '+4 HP · 6 Heal, 5 Shield, Revive 6, 4 Mana',
      icon: '😇',
      color: '#f472b6',
      apply: (hs) => {
        const h = hs[4];
        h.name = 'Seraph'; h.icon = '😇'; h.tier = 3; h.maxHp += 4; h.hp = h.maxHp;
        h.faces = [
          { kind: 'heal', value: 6 }, { kind: 'heal', value: 4 },
          { kind: 'shield', value: 5 }, { kind: 'revive', value: 6 },
          { kind: 'mana', value: 4 }, { kind: 'cleave', value: 3 }
        ];
      }
    });
  }

  // Items / Relics
  const allItems: DiceReward[] = [
    {
      id: 'item-whetstone',
      kind: 'item',
      title: 'Ruby Whetstone (Stacks)',
      desc: '+1 value to ALL Damage & Cleave faces party-wide',
      icon: '♦',
      color: '#ef4444',
      item: { id: 'item-whetstone', name: 'Whetstone', icon: '♦', desc: '+1 DMG/Cleave', color: '#ef4444', count: 1 },
      apply: (hs) => {
        for (const h of hs) for (const f of h.faces) if (f.kind === 'damage' || f.kind === 'cleave') f.value += 1;
      }
    },
    {
      id: 'item-aegis',
      kind: 'item',
      title: 'Aegis Charm (Stacks)',
      desc: '+1 to ALL Shield & Heal faces + full party heal',
      icon: '🛡',
      color: '#22c55e',
      item: { id: 'item-aegis', name: 'Aegis Charm', icon: '🛡', desc: '+1 Shield/Heal', color: '#22c55e', count: 1 },
      apply: (hs) => {
        for (const h of hs) {
          h.hp = h.maxHp;
          for (const f of h.faces) if (f.kind === 'shield' || f.kind === 'heal') f.value += 1;
        }
      }
    },
    {
      id: 'item-clover',
      kind: 'item',
      title: 'Lucky Clover (Stacks)',
      desc: '+1 extra Reroll every single turn',
      icon: '🍀',
      color: '#4ade80',
      item: { id: 'item-clover', name: 'Lucky Clover', icon: '🍀', desc: '+1 Reroll/turn', color: '#4ade80', count: 1 },
      apply: (_hs, mods) => { mods.bonusRerolls += 1; }
    },
    {
      id: 'item-crystal',
      kind: 'item',
      title: 'Mana Crystal (Stacks)',
      desc: 'Start every turn with +1 free Mana',
      icon: '💎',
      color: '#38bdf8',
      item: { id: 'item-crystal', name: 'Mana Crystal', icon: '💎', desc: '+1 Mana/turn', color: '#38bdf8', count: 1 },
      apply: (_hs, mods) => { mods.startMana += 1; }
    },
    {
      id: 'item-fang',
      kind: 'item',
      title: 'Vampiric Fang',
      desc: 'Damage & Cleave dice heal the hero for +1 HP',
      icon: '🦇',
      color: '#f43f5e',
      item: { id: 'item-fang', name: 'Vamp Fang', icon: '🦇', desc: 'Lifesteal +1 HP', color: '#f43f5e', count: 1 },
      apply: (_hs, mods) => { mods.vampiric = true; }
    },
    {
      id: 'item-mirror',
      kind: 'item',
      title: 'Mirror Shield',
      desc: 'Using any Shield die also grants +1 Mana',
      icon: '🪞',
      color: '#60a5fa',
      item: { id: 'item-mirror', name: 'Mirror Shield', icon: '🪞', desc: 'Shield → +1✦', color: '#60a5fa', count: 1 },
      apply: (_hs, mods) => { mods.mirrorShield = true; }
    },
    {
      id: 'item-axe',
      kind: 'item',
      title: "Executioner's Axe",
      desc: '+2 bonus DMG against enemies at or below 50% HP',
      icon: '🪓',
      color: '#fb923c',
      item: { id: 'item-axe', name: 'Exec Axe', icon: '🪓', desc: '+2 DMG <50% HP', color: '#fb923c', count: 1 },
      apply: (_hs, mods) => { mods.executioner = true; }
    },
    {
      id: 'item-tome',
      kind: 'item',
      title: 'Tome of Spells (Stacks)',
      desc: '+1 Power to Zap, Ward, and Fireball spells',
      icon: '📖',
      color: '#a855f7',
      item: { id: 'item-tome', name: 'Spell Tome', icon: '📖', desc: '+1 Spell Power', color: '#a855f7', count: 1 },
      apply: (_hs, mods) => { mods.spellPower += 1; }
    },
    {
      id: 'item-phoenix',
      kind: 'item',
      title: 'Phoenix Feather',
      desc: '+2 Max HP party-wide & revive allies at 100% HP',
      icon: '🪶',
      color: '#facc15',
      item: { id: 'item-phoenix', name: 'Phoenix', icon: '🪶', desc: 'Full Revive', color: '#facc15', count: 1 },
      apply: (hs, mods) => {
        mods.phoenix = true;
        for (const h of hs) { h.maxHp += 2; h.hp = h.maxHp; }
      }
    }
  ];
  const stackableIds = new Set(['item-whetstone', 'item-aegis', 'item-clover', 'item-crystal', 'item-tome']);
  const itemPool = allItems.filter(
    (it) => !ownedItemIds.includes(it.id) || stackableIds.has(it.id)
  );

  // Always try to offer at least 1 promotion and 1 item for interesting build choices
  const shuffle = <T>(arr: T[]) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  const pShuf = shuffle(promotions);
  const iShuf = shuffle(itemPool);
  const picks: DiceReward[] = [];
  if (pShuf.length > 0) picks.push(pShuf[0]);
  if (pShuf.length > 1) picks.push(pShuf[1]);
  while (picks.length < 3 && iShuf.length > 0) {
    picks.push(iShuf.shift()!);
  }
  while (picks.length < 3 && pShuf.length > picks.length) {
    picks.push(pShuf[picks.length]);
  }
  return picks.slice(0, 3);
}

export function faceIcon(kind: DieFaceKind): string {
  switch (kind) {
    case 'damage': return '⚔';
    case 'cleave': return '☄';
    case 'poison': return '☠';
    case 'shield': return '🛡';
    case 'heal': return '✚';
    case 'mana': return '✦';
    case 'weaken': return '⬇';
    case 'revive': return '🪽';
    case 'blank': return '·';
  }
}

export function faceLabel(kind: DieFaceKind): string {
  switch (kind) {
    case 'damage': return 'Damage';
    case 'cleave': return 'Cleave All';
    case 'poison': return 'Poison';
    case 'shield': return 'Shield';
    case 'heal': return 'Heal';
    case 'mana': return 'Mana';
    case 'weaken': return 'Weaken';
    case 'revive': return 'Revive/Heal';
    case 'blank': return 'Blank';
  }
}

export function faceColor(kind: DieFaceKind): string {
  switch (kind) {
    case 'damage': return '#fb923c';
    case 'cleave': return '#f43f5e';
    case 'poison': return '#22c55e';
    case 'shield': return '#94a3b8';
    case 'heal': return '#ef4444';
    case 'mana': return '#38bdf8';
    case 'weaken': return '#c084fc';
    case 'revive': return '#fde047';
    case 'blank': return '#475569';
  }
}
