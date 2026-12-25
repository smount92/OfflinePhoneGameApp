export type DieFaceKind = 'damage' | 'cleave' | 'poison' | 'shield' | 'heal' | 'mana' | 'blank';

export interface DieFace {
  kind: DieFaceKind;
  value: number;
}

export interface DiceHero {
  id: string;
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
  targetHeroIdx: number; // -1 for AoE all heroes
  boss?: boolean;
}

export interface DiceReward {
  id: string;
  title: string;
  desc: string;
  icon: string;
  color: string;
  apply: (heroes: DiceHero[]) => void;
}

export function createStartingParty(): DiceHero[] {
  return [
    {
      id: 'h-knight',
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
        { kind: 'shield', value: 2 },
        { kind: 'blank', value: 0 }
      ],
      rolledIdx: 0,
      locked: false,
      used: false
    },
    {
      id: 'h-rogue',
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
        { kind: 'heal', value: 2 },
        { kind: 'blank', value: 0 }
      ],
      rolledIdx: 0,
      locked: false,
      used: false
    }
  ];
}

export function spawnEnemyWave(wave: number, heroes: DiceHero[]): DiceEnemy[] {
  const living = heroes.map((h, i) => (h.hp > 0 ? i : -1)).filter((i) => i !== -1);
  const pickTarget = () => living[Math.floor(Math.random() * living.length)] ?? 0;

  if (wave === 6) {
    return [
      { id: `e-boss-${wave}`, name: 'Bone Warden', icon: '💀', color: '#c084fc', hp: 22, maxHp: 22, poison: 0, intentDmg: 4, targetHeroIdx: pickTarget(), boss: true },
      { id: `e-add-${wave}`, name: 'Imp', icon: '👹', color: '#fb923c', hp: 6, maxHp: 6, poison: 0, intentDmg: 2, targetHeroIdx: pickTarget() }
    ];
  }
  if (wave === 12) {
    return [
      { id: `e-boss-12`, name: 'Crimson Dragon', icon: '🐉', color: '#ef4444', hp: 42, maxHp: 42, poison: 0, intentDmg: 3, targetHeroIdx: -1, boss: true }
    ];
  }

  const count = Math.min(4, 2 + Math.floor(wave / 3));
  const pool = [
    { name: 'Slime', icon: '🟢', color: '#22c55e', baseHp: 4, baseDmg: 2 },
    { name: 'Goblin', icon: '👺', color: '#f97316', baseHp: 5, baseDmg: 3 },
    { name: 'Skeleton', icon: '☠', color: '#cbd5e1', baseHp: 6, baseDmg: 3 },
    { name: 'Orc', icon: '👹', color: '#ef4444', baseHp: 9, baseDmg: 4 }
  ];

  const out: DiceEnemy[] = [];
  for (let i = 0; i < count; i++) {
    const t = pool[Math.min(pool.length - 1, Math.floor(Math.random() * (1 + Math.ceil(wave / 3))))];
    const hp = t.baseHp + Math.floor(wave * 1.1);
    out.push({
      id: `e-${wave}-${i}`,
      name: t.name,
      icon: t.icon,
      color: t.color,
      hp,
      maxHp: hp,
      poison: 0,
      intentDmg: t.baseDmg + Math.floor(wave / 4),
      targetHeroIdx: pickTarget()
    });
  }
  return out;
}

export function generateDiceRewards(heroes: DiceHero[]): DiceReward[] {
  const rewards: DiceReward[] = [
    {
      id: 'up-paladin',
      title: 'Promote Knight → Paladin',
      desc: '+4 Max HP & upgrade Knight shield/strike faces',
      icon: '⚜',
      color: '#facc15',
      apply: (hs) => {
        const h = hs[0];
        h.name = 'Paladin';
        h.tier++;
        h.maxHp += 4;
        h.hp = h.maxHp;
        h.faces[0] = { kind: 'damage', value: 4 };
        h.faces[2] = { kind: 'shield', value: 5 };
        h.faces[5] = { kind: 'heal', value: 3 };
      }
    },
    {
      id: 'up-assassin',
      title: 'Promote Rogue → Assassin',
      desc: 'Replace blanks with 4 DMG & 3 Poison faces',
      icon: '🗡',
      color: '#f43f5e',
      apply: (hs) => {
        const h = hs[1];
        h.name = 'Assassin';
        h.tier++;
        h.maxHp += 2;
        h.hp = h.maxHp;
        h.faces[0] = { kind: 'damage', value: 5 };
        h.faces[4] = { kind: 'damage', value: 4 };
        h.faces[5] = { kind: 'poison', value: 3 };
      }
    },
    {
      id: 'up-archmage',
      title: 'Promote Mage → Archmage',
      desc: 'Upgrade Mana faces to 4 & 3 Mana',
      icon: '🔮',
      color: '#38bdf8',
      apply: (hs) => {
        const h = hs[3];
        h.name = 'Archmage';
        h.tier++;
        h.maxHp += 2;
        h.hp = h.maxHp;
        h.faces[0] = { kind: 'mana', value: 4 };
        h.faces[1] = { kind: 'mana', value: 3 };
        h.faces[5] = { kind: 'cleave', value: 2 };
      }
    },
    {
      id: 'item-whetstone',
      title: 'Ruby Whetstone',
      desc: '+1 value to ALL Damage & Cleave faces party-wide',
      icon: '♦',
      color: '#ef4444',
      apply: (hs) => {
        for (const h of hs) {
          for (const f of h.faces) {
            if (f.kind === 'damage' || f.kind === 'cleave') f.value += 1;
          }
        }
      }
    },
    {
      id: 'item-aegis',
      title: 'Aegis Charm',
      desc: '+1 to ALL Shield & Heal faces + full party heal',
      icon: '🛡',
      color: '#22c55e',
      apply: (hs) => {
        for (const h of hs) {
          h.hp = h.maxHp;
          for (const f of h.faces) {
            if (f.kind === 'shield' || f.kind === 'heal') f.value += 1;
          }
        }
      }
    }
  ];

  // Shuffle & pick 3
  for (let i = rewards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rewards[i], rewards[j]] = [rewards[j], rewards[i]];
  }
  return rewards.slice(0, 3);
}

export function faceIcon(kind: DieFaceKind): string {
  switch (kind) {
    case 'damage': return '⚔';
    case 'cleave': return '☄';
    case 'poison': return '☠';
    case 'shield': return '🛡';
    case 'heal': return '✚';
    case 'mana': return '✦';
    case 'blank': return '·';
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
    case 'blank': return '#475569';
  }
}
