export type SpireCardType = 'attack' | 'skill' | 'power';

export interface SpireCard {
  uid: string;
  id: string;
  name: string;
  type: SpireCardType;
  cost: number;
  desc: string;
  icon: string;
  upgraded?: boolean;
  exhaust?: boolean;
  dmg?: number;
  hits?: number;
  aoe?: boolean;
  block?: number;
  draw?: number;
  energy?: number;
  vuln?: number;
  weak?: number;
  poison?: number;
  doublePoison?: boolean;
  strGain?: number;
  metalGain?: number;
  fumesGain?: number;
  bodySlam?: boolean;
  strMult?: number;
}

export interface SpireRelic {
  id: string;
  name: string;
  desc: string;
  icon: string;
}

export type MapNodeKind = 'combat' | 'elite' | 'campfire' | 'shop' | 'boss';

export interface MapNode {
  id: string;
  floor: number;
  kind: MapNodeKind;
  label: string;
  icon: string;
}

export interface SpireEnemy {
  id: string;
  name: string;
  icon: string;
  hp: number;
  maxHp: number;
  block: number;
  vuln: number;
  weak: number;
  poison: number;
  intentKind: 'attack' | 'block' | 'debuff';
  intentVal: number;
  boss?: boolean;
}

let uidSeq = 1;
export function makeCardInstance(base: Omit<SpireCard, 'uid'>): SpireCard {
  return { ...base, uid: `sc-${uidSeq++}` };
}

export const CARD_LIBRARY: Omit<SpireCard, 'uid'>[] = [
  { id: 'strike', name: 'Strike', type: 'attack', cost: 1, dmg: 6, icon: '⚔', desc: 'Deal 6 DMG' },
  { id: 'defend', name: 'Defend', type: 'skill', cost: 1, block: 5, icon: '🛡', desc: 'Gain 5 Block' },
  { id: 'bash', name: 'Bash', type: 'attack', cost: 2, dmg: 8, vuln: 2, icon: '🔨', desc: 'Deal 8 DMG & 2 Vulnerable' },
  { id: 'twin', name: 'Twin Strike', type: 'attack', cost: 1, dmg: 5, hits: 2, icon: '⚔', desc: 'Deal 5 DMG twice' },
  { id: 'pommel', name: 'Pommel Strike', type: 'attack', cost: 1, dmg: 8, draw: 1, icon: '🗡', desc: 'Deal 8 DMG, Draw 1' },
  { id: 'cleave', name: 'Cleave', type: 'attack', cost: 1, dmg: 8, aoe: true, icon: '☄', desc: 'Deal 8 DMG to ALL' },
  { id: 'slam', name: 'Body Slam', type: 'attack', cost: 1, bodySlam: true, icon: '🛡', desc: 'Deal DMG equal to Block' },
  { id: 'heavy', name: 'Heavy Blade', type: 'attack', cost: 2, dmg: 12, strMult: 3, icon: '🔥', desc: 'Deal 12 DMG (Strength ×3)' },
  { id: 'shiv', name: 'Shiv Flurry', type: 'attack', cost: 0, dmg: 4, draw: 1, icon: '✦', desc: '0E: Deal 4 DMG, Draw 1' },
  { id: 'venom', name: 'Venom Slash', type: 'attack', cost: 1, dmg: 5, poison: 4, icon: '☠', desc: 'Deal 5 DMG & 4 Poison' },
  { id: 'wave', name: 'Iron Wave', type: 'attack', cost: 1, dmg: 5, block: 5, icon: '◈', desc: 'Gain 5 Block & Deal 5 DMG' },
  { id: 'shrug', name: 'Shrug It Off', type: 'skill', cost: 1, block: 8, draw: 1, icon: '🛡', desc: 'Gain 8 Block, Draw 1' },
  { id: 'barrier', name: 'Aegis Wall', type: 'skill', cost: 2, block: 16, icon: '🏰', desc: 'Gain 16 Block' },
  { id: 'catalyst', name: 'Catalyst', type: 'skill', cost: 1, doublePoison: true, exhaust: true, icon: '🧪', desc: 'Double enemy Poison (Exhaust)' },
  { id: 'adrenaline', name: 'Adrenaline', type: 'skill', cost: 0, energy: 2, draw: 2, exhaust: true, icon: '⚡', desc: '+2 Energy, Draw 2 (Exhaust)' },
  { id: 'trance', name: 'Battle Trance', type: 'skill', cost: 0, draw: 3, icon: '👁', desc: '0E: Draw 3 cards' },
  { id: 'inflame', name: 'Inflame', type: 'power', cost: 1, strGain: 3, exhaust: true, icon: '🔥', desc: 'Gain +3 Strength for combat' },
  { id: 'metal', name: 'Metallicize', type: 'power', cost: 1, metalGain: 4, exhaust: true, icon: '⚙', desc: '+4 Block at end of every turn' },
  { id: 'fumes', name: 'Noxious Fumes', type: 'power', cost: 1, fumesGain: 3, exhaust: true, icon: '☁', desc: '+3 Poison to ALL every turn' }
];

export const RELIC_LIBRARY: SpireRelic[] = [
  { id: 'blood', name: 'Burning Blood', desc: 'Heal 6 HP after every combat', icon: '🩸' },
  { id: 'vajra', name: 'Vajra', desc: 'Start every combat with +2 Strength', icon: '⚡' },
  { id: 'anchor', name: 'Anchor', desc: 'Start every combat with 10 Block', icon: '⚓' },
  { id: 'lantern', name: 'Lantern', desc: '+1 Energy on Turn 1 of every combat', icon: '🏮' },
  { id: 'bag', name: 'Bag of Prep', desc: 'Draw +2 extra cards on Turn 1', icon: '🎒' },
  { id: 'skull', name: 'Venom Skull', desc: 'Whenever you apply Poison, apply +2 more', icon: '☠' }
];

export function createStarterDeck(): SpireCard[] {
  const strike = CARD_LIBRARY.find((c) => c.id === 'strike')!;
  const defend = CARD_LIBRARY.find((c) => c.id === 'defend')!;
  const bash = CARD_LIBRARY.find((c) => c.id === 'bash')!;
  return [
    makeCardInstance(strike),
    makeCardInstance(strike),
    makeCardInstance(strike),
    makeCardInstance(strike),
    makeCardInstance(defend),
    makeCardInstance(defend),
    makeCardInstance(defend),
    makeCardInstance(defend),
    makeCardInstance(bash)
  ];
}

export function upgradeSpireCard(card: SpireCard): void {
  if (card.upgraded) return;
  card.upgraded = true;
  card.name = `${card.name}+`;
  if (card.dmg) card.dmg += 3;
  if (card.block) card.block += 3;
  if (card.poison) card.poison += 2;
  if (card.strGain) card.strGain += 1;
  if (card.metalGain) card.metalGain += 2;
  if (card.fumesGain) card.fumesGain += 1;
  card.desc = card.desc.replace(/\d+/, (n) => String(Number(n) + 3));
}

export function generateFloorChoices(floor: number): MapNode[] {
  if (floor === 8) {
    return [{ id: `f8-boss`, floor: 8, kind: 'boss', label: 'Spire Boss', icon: '👑' }];
  }
  if (floor === 7) {
    return [
      { id: `f7-camp`, floor: 7, kind: 'campfire', label: 'Campfire', icon: '🔥' },
      { id: `f7-shop`, floor: 7, kind: 'shop', label: 'Merchant', icon: '🛒' }
    ];
  }
  if (floor === 1) {
    return [
      { id: `f1-a`, floor: 1, kind: 'combat', label: 'Combat', icon: '⚔' },
      { id: `f1-b`, floor: 1, kind: 'combat', label: 'Combat', icon: '⚔' }
    ];
  }
  const pool: { kind: MapNodeKind; label: string; icon: string }[] = [
    { kind: 'combat', label: 'Combat', icon: '⚔' },
    { kind: 'elite', label: 'Elite (Relic)', icon: '💀' },
    { kind: 'campfire', label: 'Campfire', icon: '🔥' },
    { kind: 'shop', label: 'Merchant', icon: '🛒' }
  ];
  const picks: MapNode[] = [];
  for (let i = 0; i < 3; i++) {
    const p = pool[(floor + i) % pool.length];
    picks.push({ id: `f${floor}-${i}`, floor, ...p });
  }
  return picks;
}

export function spawnSpireEncounter(floor: number, kind: MapNodeKind): SpireEnemy[] {
  if (kind === 'boss') {
    return [
      { id: 'boss-1', name: 'Obsidian Guardian', icon: '🐉', hp: 96, maxHp: 96, block: 0, vuln: 0, weak: 0, poison: 0, intentKind: 'attack', intentVal: 14, boss: true }
    ];
  }
  if (kind === 'elite') {
    return [
      { id: `el-${floor}`, name: 'Hex Sentinel', icon: '💀', hp: 46 + floor * 6, maxHp: 46 + floor * 6, block: 0, vuln: 0, weak: 0, poison: 0, intentKind: 'attack', intentVal: 11 + floor }
    ];
  }
  const count = floor >= 4 && Math.random() < 0.55 ? 2 : 1;
  const out: SpireEnemy[] = [];
  for (let i = 0; i < count; i++) {
    const hp = (count === 2 ? 18 : 26) + floor * 4;
    out.push({
      id: `en-${floor}-${i}`,
      name: i === 0 ? 'Cultist' : 'Jaw Worm',
      icon: i === 0 ? '🧙' : '🐛',
      hp,
      maxHp: hp,
      block: 0,
      vuln: 0,
      weak: 0,
      poison: 0,
      intentKind: i === 1 ? 'block' : 'attack',
      intentVal: i === 1 ? 8 : 7 + floor
    });
  }
  return out;
}

export function drawRewardCards(count = 3): SpireCard[] {
  const pool = CARD_LIBRARY.filter((c) => c.id !== 'strike' && c.id !== 'defend').slice();
  const out: SpireCard[] = [];
  while (out.length < count && pool.length > 0) {
    const idx = Math.floor(Math.random() * pool.length);
    out.push(makeCardInstance(pool.splice(idx, 1)[0]));
  }
  return out;
}
