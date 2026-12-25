export type SpireClassId = 'ironclad' | 'silent' | 'defect';
export type SpireCardType = 'attack' | 'skill' | 'power';

export interface SpireHeroClass {
  id: SpireClassId;
  name: string;
  icon: string;
  color: string;
  maxHp: number;
  starterRelicId: string;
  desc: string;
}

export interface SpireCard {
  uid: string;
  id: string;
  name: string;
  type: SpireCardType;
  cost: number;
  desc: string;
  icon: string;
  classTag?: SpireClassId; // undefined = shared/neutral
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
  doubleStr?: boolean;
  dexGain?: number;
  metalGain?: number;
  fumesGain?: number;
  demonForm?: number;
  bodySlam?: boolean;
  strMult?: number;
  channelLightning?: number;
  evokeOrb?: number; // number of times to evoke front orb
  focusGain?: number;
}

export interface SpireRelic {
  id: string;
  name: string;
  desc: string;
  icon: string;
}

export interface SpirePotion {
  uid: string;
  id: 'fire' | 'block' | 'energy' | 'heal';
  name: string;
  icon: string;
  desc: string;
}

export type MapNodeKind = 'combat' | 'elite' | 'event' | 'campfire' | 'shop' | 'midboss' | 'boss';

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

export interface SpireEventOption {
  label: string;
  desc: string;
  effect: 'gold-hp' | 'heal' | 'upgrade-rand' | 'relic-hp' | 'gold-safe' | 'potion' | 'gamble';
}

export interface SpireEvent {
  id: string;
  title: string;
  icon: string;
  body: string;
  options: SpireEventOption[];
}

export const MAX_SPIRE_FLOORS = 12;

export const SPIRE_CLASSES: SpireHeroClass[] = [
  {
    id: 'ironclad',
    name: 'Ironclad',
    icon: '🔥',
    color: '#ef4444',
    maxHp: 80,
    starterRelicId: 'blood',
    desc: '80 HP · Strength, heavy strikes & Burning Blood (+6 HP/fight)'
  },
  {
    id: 'silent',
    name: 'Silent',
    icon: '☠',
    color: '#22c55e',
    maxHp: 70,
    starterRelicId: 'snake',
    desc: '70 HP · Poison, 0-cost Shivs & Ring of the Snake (+2 T1 draw)'
  },
  {
    id: 'defect',
    name: 'Defect',
    icon: '⚡',
    color: '#38bdf8',
    maxHp: 74,
    starterRelicId: 'core',
    desc: '74 HP · Lightning Orbs (auto-zap end of turn) & Evoke bursts'
  }
];

let uidSeq = 1;
export function makeCardInstance(base: Omit<SpireCard, 'uid'>): SpireCard {
  return { ...base, uid: `sc-${uidSeq++}` };
}

export function makePotion(id: SpirePotion['id']): SpirePotion {
  const map: Record<SpirePotion['id'], Omit<SpirePotion, 'uid'>> = {
    fire: { id: 'fire', name: 'Fire Potion', icon: '🔥', desc: 'Deal 18 DMG to target' },
    block: { id: 'block', name: 'Block Potion', icon: '🛡', desc: 'Gain 14 Block' },
    energy: { id: 'energy', name: 'Energy Potion', icon: '⚡', desc: '+2 Energy this turn' },
    heal: { id: 'heal', name: 'Elixir', icon: '🧪', desc: 'Heal 15 HP immediately' }
  };
  return { ...map[id], uid: `pot-${uidSeq++}` };
}

export function randomPotion(): SpirePotion {
  const ids: SpirePotion['id'][] = ['fire', 'block', 'energy', 'heal'];
  return makePotion(ids[Math.floor(Math.random() * ids.length)]);
}

export const CARD_LIBRARY: Omit<SpireCard, 'uid'>[] = [
  // Basic
  { id: 'strike', name: 'Strike', type: 'attack', cost: 1, dmg: 6, icon: '⚔', desc: 'Deal 6 DMG' },
  { id: 'defend', name: 'Defend', type: 'skill', cost: 1, block: 5, icon: '🛡', desc: 'Gain 5 Block' },

  // Ironclad
  { id: 'bash', name: 'Bash', type: 'attack', cost: 2, dmg: 8, vuln: 2, classTag: 'ironclad', icon: '🔨', desc: 'Deal 8 DMG & 2 Vulnerable' },
  { id: 'twin', name: 'Twin Strike', type: 'attack', cost: 1, dmg: 5, hits: 2, classTag: 'ironclad', icon: '⚔', desc: 'Deal 5 DMG twice' },
  { id: 'pommel', name: 'Pommel Strike', type: 'attack', cost: 1, dmg: 9, draw: 1, classTag: 'ironclad', icon: '🗡', desc: 'Deal 9 DMG, Draw 1' },
  { id: 'cleave', name: 'Cleave', type: 'attack', cost: 1, dmg: 8, aoe: true, classTag: 'ironclad', icon: '☄', desc: 'Deal 8 DMG to ALL' },
  { id: 'slam', name: 'Body Slam', type: 'attack', cost: 1, bodySlam: true, classTag: 'ironclad', icon: '🛡', desc: 'Deal DMG equal to Block' },
  { id: 'heavy', name: 'Heavy Blade', type: 'attack', cost: 2, dmg: 14, strMult: 3, classTag: 'ironclad', icon: '🔥', desc: 'Deal 14 DMG (Strength ×3)' },
  { id: 'bludgeon', name: 'Bludgeon', type: 'attack', cost: 3, dmg: 32, classTag: 'ironclad', icon: '🪨', desc: 'Deal 32 massive DMG' },
  { id: 'wave', name: 'Iron Wave', type: 'attack', cost: 1, dmg: 6, block: 6, classTag: 'ironclad', icon: '◈', desc: 'Gain 6 Block & Deal 6 DMG' },
  { id: 'shrug', name: 'Shrug It Off', type: 'skill', cost: 1, block: 8, draw: 1, classTag: 'ironclad', icon: '🛡', desc: 'Gain 8 Block, Draw 1' },
  { id: 'impervious', name: 'Impervious', type: 'skill', cost: 2, block: 28, exhaust: true, classTag: 'ironclad', icon: '🏰', desc: 'Gain 28 Block (Exhaust)' },
  { id: 'limitbreak', name: 'Limit Break', type: 'skill', cost: 1, doubleStr: true, exhaust: true, classTag: 'ironclad', icon: '💥', desc: 'Double your Strength (Exhaust)' },
  { id: 'inflame', name: 'Inflame', type: 'power', cost: 1, strGain: 3, exhaust: true, classTag: 'ironclad', icon: '🔥', desc: 'Gain +3 Strength for combat' },
  { id: 'metal', name: 'Metallicize', type: 'power', cost: 1, metalGain: 4, exhaust: true, classTag: 'ironclad', icon: '⚙', desc: '+4 Block at end of every turn' },
  { id: 'demon', name: 'Demon Form', type: 'power', cost: 2, demonForm: 2, exhaust: true, classTag: 'ironclad', icon: '😈', desc: '+2 Strength at start of every turn' },

  // Silent
  { id: 'shiv', name: 'Shiv Flurry', type: 'attack', cost: 0, dmg: 5, draw: 1, classTag: 'silent', icon: '✦', desc: '0E: Deal 5 DMG, Draw 1' },
  { id: 'bladedance', name: 'Blade Dance', type: 'attack', cost: 1, dmg: 4, hits: 3, classTag: 'silent', icon: '🗡', desc: 'Deal 4 DMG 3 times' },
  { id: 'venom', name: 'Venom Slash', type: 'attack', cost: 1, dmg: 6, poison: 4, classTag: 'silent', icon: '☠', desc: 'Deal 6 DMG & 4 Poison' },
  { id: 'deadly', name: 'Deadly Poison', type: 'skill', cost: 1, poison: 7, classTag: 'silent', icon: '🧪', desc: 'Apply 7 Poison' },
  { id: 'legsweep', name: 'Leg Sweep', type: 'skill', cost: 2, block: 12, weak: 2, classTag: 'silent', icon: '💨', desc: '12 Block & 2 Weak to target' },
  { id: 'catalyst', name: 'Catalyst', type: 'skill', cost: 1, doublePoison: true, exhaust: true, classTag: 'silent', icon: '☣', desc: 'Double enemy Poison (Exhaust)' },
  { id: 'footwork', name: 'Footwork', type: 'power', cost: 1, dexGain: 3, exhaust: true, classTag: 'silent', icon: '👟', desc: '+3 Dexterity (+3 Block per card)' },
  { id: 'fumes', name: 'Noxious Fumes', type: 'power', cost: 1, fumesGain: 3, exhaust: true, classTag: 'silent', icon: '☁', desc: '+3 Poison to ALL every turn' },

  // Defect
  { id: 'zap', name: 'Zap', type: 'skill', cost: 1, channelLightning: 1, classTag: 'defect', icon: '⚡', desc: 'Channel 1 Lightning Orb' },
  { id: 'dualcast', name: 'Dualcast', type: 'skill', cost: 1, evokeOrb: 2, classTag: 'defect', icon: '💠', desc: 'Evoke your front Orb twice' },
  { id: 'ball', name: 'Ball Lightning', type: 'attack', cost: 1, dmg: 7, channelLightning: 1, classTag: 'defect', icon: '🌩', desc: 'Deal 7 DMG & Channel 1 Orb' },
  { id: 'coldsnap', name: 'Cold Snap', type: 'attack', cost: 1, dmg: 6, block: 6, channelLightning: 1, classTag: 'defect', icon: '❄', desc: '6 DMG, 6 Block, Channel 1 Orb' },
  { id: 'tempest', name: 'Thunder Strike', type: 'attack', cost: 2, dmg: 10, aoe: true, channelLightning: 2, classTag: 'defect', icon: '⛈', desc: '10 DMG ALL & Channel 2 Orbs' },
  { id: 'defrag', name: 'Defragment', type: 'power', cost: 1, focusGain: 2, exhaust: true, classTag: 'defect', icon: '🔋', desc: '+2 Focus (+2 Lightning Orb DMG)' },

  // Shared / Neutral
  { id: 'barrier', name: 'Aegis Wall', type: 'skill', cost: 2, block: 16, icon: '🛡', desc: 'Gain 16 Block' },
  { id: 'adrenaline', name: 'Adrenaline', type: 'skill', cost: 0, energy: 2, draw: 2, exhaust: true, icon: '⚡', desc: '+2 Energy, Draw 2 (Exhaust)' },
  { id: 'trance', name: 'Battle Trance', type: 'skill', cost: 0, draw: 3, icon: '👁', desc: '0E: Draw 3 cards' }
];

export const RELIC_LIBRARY: SpireRelic[] = [
  { id: 'blood', name: 'Burning Blood', desc: 'Heal 6 HP after every combat', icon: '🩸' },
  { id: 'snake', name: 'Ring of Snake', desc: 'Draw +2 extra cards on Turn 1', icon: '🐍' },
  { id: 'core', name: 'Cracked Core', desc: 'Start combat with 1 Lightning Orb', icon: '💠' },
  { id: 'vajra', name: 'Vajra', desc: 'Start every combat with +2 Strength', icon: '⚡' },
  { id: 'anchor', name: 'Anchor', desc: 'Start every combat with 10 Block', icon: '⚓' },
  { id: 'lantern', name: 'Lantern', desc: '+1 Energy on Turn 1 of every combat', icon: '🏮' },
  { id: 'bag', name: 'Bag of Prep', desc: 'Draw +2 extra cards on Turn 1', icon: '🎒' },
  { id: 'skull', name: 'Venom Skull', desc: 'Whenever you apply Poison, apply +2 more', icon: '☠' },
  { id: 'orichalcum', name: 'Orichalcum', desc: 'If you end turn with 0 Block, gain 6 Block', icon: '🪨' },
  { id: 'shuriken', name: 'Shuriken', desc: 'Every 3 Attacks played in a combat: +1 Str', icon: '✴' },
  { id: 'horncleat', name: 'Horn Cleat', desc: 'Gain 12 Block at the start of Turn 2', icon: '🛡' },
  { id: 'goldcable', name: 'Gold Cable', desc: 'Lightning Orbs deal +2 extra damage', icon: '🔌' }
];

export const SPIRE_EVENTS: SpireEvent[] = [
  {
    id: 'golden-idol',
    title: 'The Golden Idol',
    icon: '🗿',
    body: 'A gleaming idol sits atop a trapped stone pedestal. You can snatch it—if you can take the hit.',
    options: [
      { label: 'Snatch the Idol', desc: '+75 Gold, lose 10 HP', effect: 'gold-hp' },
      { label: 'Grab a Potion Nearby', desc: 'Gain 1 random Potion safely', effect: 'potion' }
    ]
  },
  {
    id: 'ancient-fountain',
    title: 'Ancient Fountain',
    icon: '⛲',
    body: 'Glowing turquoise water hums with restorative energy inside a quiet chamber.',
    options: [
      { label: 'Drink Deeply', desc: 'Heal 35% of your Max HP', effect: 'heal' },
      { label: 'Temper a Weapon', desc: 'Upgrade a random card in your deck', effect: 'upgrade-rand' }
    ]
  },
  {
    id: 'cursed-forge',
    title: 'The Cursed Anvil',
    icon: '⚒',
    body: 'A spectral smith offers a rare Spire Relic in exchange for a drop of your vitality.',
    options: [
      { label: 'Pay the Blood Price', desc: 'Gain a random Relic, lose 12 HP', effect: 'relic-hp' },
      { label: 'Salvage Scrap Gold', desc: '+35 Gold safely', effect: 'gold-safe' }
    ]
  },
  {
    id: 'gamblers-chest',
    title: "Gambler's Chest",
    icon: '🎁',
    body: 'A velvet-lined chest ticks softly. Fortune favors the bold—or the cautious.',
    options: [
      { label: 'Force It Open (50/50)', desc: '50%: Relic + 40 Gold · 50%: Lose 10 HP', effect: 'gamble' },
      { label: 'Take the Outer Pouch', desc: '+30 Gold safely', effect: 'gold-safe' }
    ]
  }
];

export function createStarterDeck(classId: SpireClassId = 'ironclad'): SpireCard[] {
  const get = (id: string) => CARD_LIBRARY.find((c) => c.id === id)!;
  const base = [
    makeCardInstance(get('strike')),
    makeCardInstance(get('strike')),
    makeCardInstance(get('strike')),
    makeCardInstance(get('strike')),
    makeCardInstance(get('defend')),
    makeCardInstance(get('defend')),
    makeCardInstance(get('defend')),
    makeCardInstance(get('defend'))
  ];
  if (classId === 'silent') {
    return [...base, makeCardInstance(get('venom')), makeCardInstance(get('shiv'))];
  }
  if (classId === 'defect') {
    return [...base, makeCardInstance(get('zap')), makeCardInstance(get('dualcast'))];
  }
  return [...base, makeCardInstance(get('bash'))];
}

export function upgradeSpireCard(card: SpireCard): void {
  if (card.upgraded) return;
  card.upgraded = true;
  card.name = `${card.name}+`;
  if (card.dmg) card.dmg += 3;
  if (card.block) card.block += 3;
  if (card.poison) card.poison += 2;
  if (card.strGain) card.strGain += 1;
  if (card.dexGain) card.dexGain += 1;
  if (card.focusGain) card.focusGain += 1;
  if (card.metalGain) card.metalGain += 2;
  if (card.fumesGain) card.fumesGain += 1;
  if (card.cost > 0 && !card.dmg && !card.block && !card.poison && !card.strGain && !card.metalGain && !card.fumesGain) {
    card.cost = Math.max(0, card.cost - 1);
  }
  card.desc = card.desc.replace(/\d+/, (n) => String(Number(n) + 3));
}

export function generateFloorChoices(floor: number): MapNode[] {
  if (floor === MAX_SPIRE_FLOORS) {
    return [{ id: `f12-boss`, floor: 12, kind: 'boss', label: 'Final Boss: Obsidian Dragon', icon: '🐉' }];
  }
  if (floor === 6) {
    return [{ id: `f6-midboss`, floor: 6, kind: 'midboss', label: 'Act I Boss: Hex Automaton', icon: '👑' }];
  }
  if (floor === 5 || floor === 11) {
    return [
      { id: `f${floor}-camp`, floor, kind: 'campfire', label: 'Campfire', icon: '🔥' },
      { id: `f${floor}-shop`, floor, kind: 'shop', label: 'Merchant', icon: '🛒' }
    ];
  }
  if (floor === 1) {
    return [
      { id: `f1-a`, floor: 1, kind: 'combat', label: 'Combat', icon: '⚔' },
      { id: `f1-b`, floor: 1, kind: 'event', label: 'Mystery Event', icon: '❓' }
    ];
  }
  const pool: { kind: MapNodeKind; label: string; icon: string }[] = [
    { kind: 'combat', label: 'Combat', icon: '⚔' },
    { kind: 'elite', label: 'Elite (Relic)', icon: '💀' },
    { kind: 'event', label: 'Mystery Event', icon: '❓' },
    { kind: 'campfire', label: 'Campfire', icon: '🔥' },
    { kind: 'shop', label: 'Merchant', icon: '🛒' }
  ];
  const picks: MapNode[] = [];
  for (let i = 0; i < 3; i++) {
    const p = pool[(floor * 2 + i) % pool.length];
    picks.push({ id: `f${floor}-${i}`, floor, ...p });
  }
  return picks;
}

export function spawnSpireEncounter(floor: number, kind: MapNodeKind): SpireEnemy[] {
  if (kind === 'boss') {
    return [
      { id: 'boss-12', name: 'Obsidian Dragon', icon: '🐉', hp: 135, maxHp: 135, block: 0, vuln: 0, weak: 0, poison: 0, intentKind: 'attack', intentVal: 17, boss: true }
    ];
  }
  if (kind === 'midboss') {
    return [
      { id: 'boss-6', name: 'Hex Automaton', icon: '🤖', hp: 82, maxHp: 82, block: 0, vuln: 0, weak: 0, poison: 0, intentKind: 'attack', intentVal: 13, boss: true }
    ];
  }
  if (kind === 'elite') {
    return [
      { id: `el-${floor}`, name: floor > 6 ? 'Giant Head' : 'Hex Sentinel', icon: floor > 6 ? '🗿' : '💀', hp: 46 + floor * 7, maxHp: 46 + floor * 7, block: 0, vuln: 0, weak: 0, poison: 0, intentKind: 'attack', intentVal: 10 + floor }
    ];
  }
  const count = floor >= 4 && Math.random() < 0.55 ? 2 : 1;
  const roster = [
    { name: 'Cultist', icon: '🧙' },
    { name: 'Jaw Worm', icon: '🐛' },
    { name: 'Fungi Beast', icon: '🍄' },
    { name: 'Sentry', icon: '🔷' },
    { name: 'Dark Knight', icon: '⚔' }
  ];
  const out: SpireEnemy[] = [];
  for (let i = 0; i < count; i++) {
    const r = roster[(floor + i) % roster.length];
    const hp = (count === 2 ? 19 : 27) + floor * 4;
    out.push({
      id: `en-${floor}-${i}`,
      name: r.name,
      icon: r.icon,
      hp,
      maxHp: hp,
      block: 0,
      vuln: 0,
      weak: 0,
      poison: 0,
      intentKind: i === 1 ? 'block' : 'attack',
      intentVal: i === 1 ? 8 + Math.floor(floor / 2) : 7 + floor
    });
  }
  return out;
}

export function drawRewardCards(count = 3, classId?: SpireClassId): SpireCard[] {
  const pool = CARD_LIBRARY.filter(
    (c) =>
      c.id !== 'strike' &&
      c.id !== 'defend' &&
      (!classId || !c.classTag || c.classTag === classId)
  ).slice();
  const out: SpireCard[] = [];
  while (out.length < count && pool.length > 0) {
    const idx = Math.floor(Math.random() * pool.length);
    out.push(makeCardInstance(pool.splice(idx, 1)[0]));
  }
  return out;
}
