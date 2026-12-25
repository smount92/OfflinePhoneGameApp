import type { Suit } from '../cards/types';

export type CardEnhancement = 'none' | 'bonus' | 'mult' | 'glass' | 'steel' | 'gold';

export interface PokerCard {
  id: string;
  suit: Suit;
  rank: number; // 2..14 (14 = Ace)
  enhancement: CardEnhancement;
}

export type HandType =
  | 'five-kind'
  | 'straight-flush'
  | 'four-kind'
  | 'full-house'
  | 'flush'
  | 'straight'
  | 'three-kind'
  | 'two-pair'
  | 'pair'
  | 'high-card';

export interface HandLevelInfo {
  name: string;
  level: number;
  chips: number;
  mult: number;
  chipsPerLv: number;
  multPerLv: number;
  playedCount: number;
}

export interface JokerDef {
  id: string;
  name: string;
  desc: string;
  icon: string;
  color: string;
  rarity: 'common' | 'uncommon' | 'rare';
  cost: number;
}

export interface PlanetDef {
  id: string;
  name: string;
  hand: HandType;
  icon: string;
  cost: number;
}

export interface TarotDef {
  id: string;
  name: string;
  desc: string;
  icon: string;
  cost: number;
}

export interface VoucherDef {
  id: string;
  name: string;
  desc: string;
  icon: string;
  cost: number;
}

export interface StartingDeckDef {
  id: 'red' | 'blue' | 'yellow' | 'checkered';
  name: string;
  icon: string;
  color: string;
  desc: string;
}

export const STARTING_DECKS: StartingDeckDef[] = [
  { id: 'red', name: 'Red Deck', icon: '♦', color: '#ef4444', desc: '+1 Discard every round (4 Discards)' },
  { id: 'blue', name: 'Blue Deck', icon: '♠', color: '#3b82f6', desc: '+1 Hand every round (5 Hands)' },
  { id: 'yellow', name: 'Yellow Deck', icon: '$', color: '#eab308', desc: 'Start with $14 for early shop & interest' },
  { id: 'checkered', name: 'Checkered Deck', icon: '♥', color: '#ec4899', desc: '26 Spades & 26 Hearts — Flush machine!' }
];

export const VOUCHER_CATALOG: VoucherDef[] = [
  { id: 'grabber', name: 'Grabber', desc: 'Permanently +1 Hand per round', icon: '✋', cost: 10 },
  { id: 'wasteful', name: 'Wasteful', desc: 'Permanently +1 Discard per round', icon: '🗑', cost: 10 },
  { id: 'overstock', name: 'Overstock', desc: '+1 extra Joker slot in the Shop', icon: '🏪', cost: 9 },
  { id: 'crystal', name: 'Crystal Ball', desc: '+1 max Joker slot (6 Jokers!)', icon: '🔮', cost: 12 }
];

export interface BossBlindDef {
  id: string;
  name: string;
  desc: string;
  debuffSuit?: Suit;
  mustPlay5?: boolean;
  zeroDiscards?: boolean;
  extraMult?: number;
}

export interface ScoreStep {
  label: string;
  color: string;
  chips: number;
  mult: number;
  cardId?: string;
  jokerId?: string;
}

export interface RunScalers {
  greenMult: number;
  vampireMult: number;
  constellationMult: number;
  hologramMult: number;
}

export interface EvalResult {
  handType: HandType;
  handName: string;
  scoringCardIds: Set<string>;
  baseChips: number;
  baseMult: number;
  finalChips: number;
  finalMult: number;
  totalScore: number;
  steps: ScoreStep[];
  shatteredIds: string[];
  goldEarned: number;
  clonedCard?: PokerCard;
}

export const INITIAL_HAND_LEVELS: Record<HandType, HandLevelInfo> = {
  'five-kind': { name: 'Five of a Kind', level: 1, chips: 120, mult: 12, chipsPerLv: 35, multPerLv: 3, playedCount: 0 },
  'straight-flush': { name: 'Straight Flush', level: 1, chips: 100, mult: 8, chipsPerLv: 40, multPerLv: 4, playedCount: 0 },
  'four-kind': { name: 'Four of a Kind', level: 1, chips: 60, mult: 7, chipsPerLv: 30, multPerLv: 3, playedCount: 0 },
  'full-house': { name: 'Full House', level: 1, chips: 40, mult: 4, chipsPerLv: 25, multPerLv: 2, playedCount: 0 },
  flush: { name: 'Flush', level: 1, chips: 35, mult: 4, chipsPerLv: 15, multPerLv: 2, playedCount: 0 },
  straight: { name: 'Straight', level: 1, chips: 30, mult: 4, chipsPerLv: 30, multPerLv: 3, playedCount: 0 },
  'three-kind': { name: 'Three of a Kind', level: 1, chips: 30, mult: 3, chipsPerLv: 20, multPerLv: 2, playedCount: 0 },
  'two-pair': { name: 'Two Pair', level: 1, chips: 20, mult: 2, chipsPerLv: 20, multPerLv: 1, playedCount: 0 },
  pair: { name: 'Pair', level: 1, chips: 10, mult: 2, chipsPerLv: 15, multPerLv: 1, playedCount: 0 },
  'high-card': { name: 'High Card', level: 1, chips: 5, mult: 1, chipsPerLv: 10, multPerLv: 1, playedCount: 0 }
};

export const JOKER_CATALOG: JokerDef[] = [
  { id: 'jolly', name: 'Jolly Joker', desc: '+8 Mult if hand contains a Pair', icon: '☺', color: '#f43f5e', rarity: 'common', cost: 4 },
  { id: 'zany', name: 'Zany Joker', desc: '+12 Mult if hand contains 3 of a Kind', icon: '✦', color: '#a855f7', rarity: 'common', cost: 4 },
  { id: 'droll', name: 'Droll Joker', desc: '+10 Mult if hand contains a Flush', icon: '💧', color: '#38bdf8', rarity: 'common', cost: 4 },
  { id: 'crazy', name: 'Crazy Joker', desc: '+12 Mult if hand contains a Straight', icon: '⚡', color: '#f97316', rarity: 'common', cost: 4 },
  { id: 'sly', name: 'Sly Joker', desc: '+50 Chips if hand contains a Pair', icon: '◈', color: '#22d3ee', rarity: 'common', cost: 4 },
  { id: 'clever', name: 'Clever Joker', desc: '+80 Chips if hand contains Two Pair', icon: '❖', color: '#38bdf8', rarity: 'common', cost: 4 },
  { id: 'greedy', name: 'Greedy Diamond', desc: 'Scored ♦ Diamonds give +4 Mult', icon: '♦', color: '#3b82f6', rarity: 'common', cost: 5 },
  { id: 'lusty', name: 'Lusty Heart', desc: 'Scored ♥ Hearts give +4 Mult', icon: '♥', color: '#ef4444', rarity: 'common', cost: 5 },
  { id: 'wrathful', name: 'Wrathful Spade', desc: 'Scored ♠ Spades give +4 Mult', icon: '♠', color: '#94a3b8', rarity: 'common', cost: 5 },
  { id: 'glut', name: 'Gluttonous Club', desc: 'Scored ♣ Clubs give +4 Mult', icon: '♣', color: '#22c55e', rarity: 'common', cost: 5 },
  { id: 'scary', name: 'Scary Face', desc: 'Scored Face cards (J/Q/K) give +30 Chips', icon: '🎭', color: '#818cf8', rarity: 'common', cost: 4 },
  { id: 'smiley', name: 'Smiley Face', desc: 'Scored Face cards give +5 Mult', icon: '☀', color: '#facc15', rarity: 'common', cost: 5 },
  { id: 'even', name: 'Even Steven', desc: 'Scored even cards (2,4,6,8,10) give +4 Mult', icon: '②', color: '#34d399', rarity: 'common', cost: 4 },
  { id: 'odd', name: 'Odd Todd', desc: 'Scored odd cards (A,3,5,7,9) give +31 Chips', icon: '③', color: '#60a5fa', rarity: 'common', cost: 4 },
  { id: 'half', name: 'Half Joker', desc: '+20 Mult if played hand has 3 or fewer cards', icon: '◐', color: '#fb923c', rarity: 'common', cost: 5 },
  { id: 'summit', name: 'Mystic Summit', desc: '+15 Mult when 0 discards remain', icon: '▲', color: '#c084fc', rarity: 'common', cost: 5 },
  { id: 'banner', name: 'Royal Banner', desc: '+30 Chips for each remaining discard', icon: '⚑', color: '#38bdf8', rarity: 'common', cost: 5 },
  { id: 'splash', name: 'Splash', desc: 'Every played card counts in scoring!', icon: '🌊', color: '#06b6d4', rarity: 'common', cost: 4 },
  { id: 'green', name: 'Green Joker', desc: 'Gains +2 Mult per hand played (-1 per discard)', icon: '🍀', color: '#22c55e', rarity: 'common', cost: 5 },
  { id: 'supernova', name: 'Supernova', desc: '+Mult equal to times this hand was played', icon: '💥', color: '#f59e0b', rarity: 'common', cost: 5 },
  { id: 'fib', name: 'Fibonacci', desc: 'Scored A, 2, 3, 5, 8 give +8 Mult', icon: '🌀', color: '#ec4899', rarity: 'uncommon', cost: 7 },
  { id: 'four-fingers', name: 'Four Fingers', desc: 'Flushes & Straights only require 4 cards!', icon: '✋', color: '#f59e0b', rarity: 'uncommon', cost: 7 },
  { id: 'shortcut', name: 'Shortcut', desc: 'Allows 1-rank gaps in Straights (e.g. 2-4-5-7-8)', icon: '⤳', color: '#10b981', rarity: 'uncommon', cost: 7 },
  { id: 'dusk', name: 'Dusk', desc: 'Retriggers all scored cards on your final hand', icon: '☾', color: '#6366f1', rarity: 'uncommon', cost: 6 },
  { id: 'mime', name: 'Mime', desc: 'Retriggers all held-in-hand card abilities!', icon: '🃏', color: '#e2e8f0', rarity: 'uncommon', cost: 6 },
  { id: 'photo', name: 'Photograph', desc: 'First scored Face card gives ×2 Mult', icon: '📷', color: '#f472b6', rarity: 'uncommon', cost: 6 },
  { id: 'blackboard', name: 'Blackboard', desc: '×3 Mult if all held cards are ♠ or ♣', icon: '⬛', color: '#64748b', rarity: 'uncommon', cost: 7 },
  { id: 'bull', name: 'Golden Bull', desc: '+2 Chips for every $1 you currently hold', icon: '🐂', color: '#eab308', rarity: 'uncommon', cost: 6 },
  { id: 'bootstraps', name: 'Bootstraps', desc: '+2 Mult for every $5 you currently hold', icon: '🥾', color: '#fb923c', rarity: 'uncommon', cost: 6 },
  { id: 'constellation', name: 'Constellation', desc: 'Gains ×0.2 Mult every time you buy a Planet', icon: '✨', color: '#38bdf8', rarity: 'uncommon', cost: 7 },
  { id: 'hologram', name: 'Hologram', desc: 'Gains ×0.25 Mult whenever a card is added', icon: '🌈', color: '#a855f7', rarity: 'uncommon', cost: 7 },
  { id: 'vampire', name: 'Vampire', desc: 'Drains card enhancements for +0.25× Mult!', icon: '🧛', color: '#dc2626', rarity: 'uncommon', cost: 7 },
  { id: 'cavendish', name: 'Golden Cavendish', desc: '×3 Mult on every played hand!', icon: '🍌', color: '#facc15', rarity: 'rare', cost: 8 },
  { id: 'baron', name: 'Steel Baron', desc: 'Each King held in hand gives ×1.5 Mult', icon: '♛', color: '#e2e8f0', rarity: 'rare', cost: 8 },
  { id: 'dna', name: 'DNA Helix', desc: 'First hand of round with 1 card clones it!', icon: '🧬', color: '#22d3ee', rarity: 'rare', cost: 8 },
  { id: 'baseball', name: 'Baseball Card', desc: 'Every Uncommon Joker gives ×1.5 Mult!', icon: '⚾', color: '#f43f5e', rarity: 'rare', cost: 8 }
];

export const PLANET_CATALOG: PlanetDef[] = [
  { id: 'pluto', name: 'Pluto', hand: 'high-card', icon: '●', cost: 3 },
  { id: 'mercury', name: 'Mercury', hand: 'pair', icon: '☿', cost: 3 },
  { id: 'uranus', name: 'Uranus', hand: 'two-pair', icon: '⛢', cost: 3 },
  { id: 'venus', name: 'Venus', hand: 'three-kind', icon: '♀', cost: 3 },
  { id: 'saturn', name: 'Saturn', hand: 'straight', icon: '♄', cost: 3 },
  { id: 'jupiter', name: 'Jupiter', hand: 'flush', icon: '♃', cost: 3 },
  { id: 'earth', name: 'Earth', hand: 'full-house', icon: '♁', cost: 3 },
  { id: 'mars', name: 'Mars', hand: 'four-kind', icon: '♂', cost: 3 },
  { id: 'neptune', name: 'Neptune', hand: 'straight-flush', icon: '♆', cost: 4 }
];

export const TAROT_CATALOG: TarotDef[] = [
  { id: 'empress', name: 'The Empress', desc: 'Enhance 2 random deck cards to +4 Mult', icon: '👑', cost: 4 },
  { id: 'hierophant', name: 'Hierophant', desc: 'Enhance 2 random deck cards to +30 Chips', icon: '✦', cost: 4 },
  { id: 'justice', name: 'Justice', desc: 'Enhance 1 random high card to ×2 Glass', icon: '⚖', cost: 5 },
  { id: 'chariot', name: 'The Chariot', desc: 'Enhance 1 random card to ×1.5 Steel', icon: '🛡', cost: 5 },
  { id: 'devil', name: 'The Devil', desc: 'Enhance 1 random card to +$3 Gold', icon: '💰', cost: 4 },
  { id: 'hanged', name: 'Hanged Man', desc: 'Destroy 2 lowest-rank cards from deck', icon: '✂', cost: 4 },
  { id: 'death', name: 'Mirror Clone', desc: 'Duplicate your highest-rank card into deck', icon: '♊', cost: 5 },
  { id: 'sun', name: 'The Sun', desc: 'Convert 3 non-Heart cards into ♥ Hearts', icon: '♥', cost: 4 },
  { id: 'world', name: 'The World', desc: 'Convert 3 non-Spade cards into ♠ Spades', icon: '♠', cost: 4 }
];

export const BOSS_BLINDS: BossBlindDef[] = [
  { id: 'club', name: 'The Club', desc: 'All ♣ Club cards are debuffed', debuffSuit: 'clubs' },
  { id: 'head', name: 'The Head', desc: 'All ♥ Heart cards are debuffed', debuffSuit: 'hearts' },
  { id: 'psychic', name: 'The Psychic', desc: 'Must play exactly 5 cards', mustPlay5: true },
  { id: 'water', name: 'The Water', desc: 'Start round with 0 discards', zeroDiscards: true },
  { id: 'wall', name: 'The Wall', desc: 'Extra-large blind target (1.6×)', extraMult: 1.6 },
  { id: 'goad', name: 'The Goad', desc: 'All ♠ Spade cards are debuffed', debuffSuit: 'spades' },
  { id: 'window', name: 'The Window', desc: 'All ♦ Diamond cards are debuffed', debuffSuit: 'diamonds' }
];

export function createStandardPokerDeck(deckId: StartingDeckDef['id'] = 'red'): PokerCard[] {
  const suits: Suit[] =
    deckId === 'checkered'
      ? ['spades', 'spades', 'hearts', 'hearts']
      : ['spades', 'hearts', 'diamonds', 'clubs'];
  const deck: PokerCard[] = [];
  let id = 1;
  for (const suit of suits) {
    for (let rank = 2; rank <= 14; rank++) {
      deck.push({ id: `pc-${id++}`, suit, rank, enhancement: 'none' });
    }
  }
  return deck;
}

export function cardChipValue(rank: number): number {
  if (rank === 14) return 11;
  if (rank >= 11) return 10;
  return rank;
}

export function pokerRankLabel(rank: number): string {
  if (rank === 14) return 'A';
  if (rank === 13) return 'K';
  if (rank === 12) return 'Q';
  if (rank === 11) return 'J';
  return String(rank);
}

export function getBlindTarget(ante: number, blindIdx: 0 | 1 | 2, boss?: BossBlindDef): number {
  const baseByAnte = [300, 800, 2000, 5000, 11000, 20000, 35000, 55000];
  const base = baseByAnte[Math.min(baseByAnte.length - 1, ante - 1)] ?? 55000 * Math.pow(1.6, ante - 8);
  const mult = blindIdx === 0 ? 1 : blindIdx === 1 ? 1.5 : 2 * (boss?.extraMult ?? 1);
  return Math.round(base * mult);
}

function checkStraight(cards: PokerCard[], need: number, allowGap: boolean): PokerCard[] | null {
  if (cards.length < need) return null;
  const byRank = new Map<number, PokerCard>();
  for (const c of cards) if (!byRank.has(c.rank)) byRank.set(c.rank, c);
  const ranks = [...byRank.keys()].sort((a, b) => a - b);
  const maxStep = allowGap ? 2 : 1;

  for (let i = ranks.length - 1; i >= need - 1; i--) {
    let ok = true;
    for (let k = 0; k < need - 1; k++) {
      const diff = ranks[i - k] - ranks[i - k - 1];
      if (diff < 1 || diff > maxStep) { ok = false; break; }
    }
    if (ok) {
      const out: PokerCard[] = [];
      for (let k = 0; k < need; k++) out.push(byRank.get(ranks[i - k])!);
      return out;
    }
  }
  if (byRank.has(14)) {
    const lowRanks = [1, ...ranks.filter((r) => r <= 6)];
    if (lowRanks.length >= need) {
      let ok = true;
      for (let k = 0; k < need - 1; k++) {
        const diff = lowRanks[k + 1] - lowRanks[k];
        if (diff < 1 || diff > maxStep) { ok = false; break; }
      }
      if (ok) {
        return lowRanks.slice(0, need).map((r) => byRank.get(r === 1 ? 14 : r)!);
      }
    }
  }
  return null;
}

export function detectPokerHand(
  played: PokerCard[],
  jokers: JokerDef[]
): { handType: HandType; scoringCards: PokerCard[] } {
  const fourFingers = jokers.some((j) => j.id === 'four-fingers');
  const shortcut = jokers.some((j) => j.id === 'shortcut');
  const splash = jokers.some((j) => j.id === 'splash');
  const need = fourFingers ? 4 : 5;

  const rankGroups = new Map<number, PokerCard[]>();
  const suitGroups = new Map<Suit, PokerCard[]>();
  for (const c of played) {
    const rg = rankGroups.get(c.rank) ?? [];
    rg.push(c);
    rankGroups.set(c.rank, rg);
    const sg = suitGroups.get(c.suit) ?? [];
    sg.push(c);
    suitGroups.set(c.suit, sg);
  }

  const groups = [...rankGroups.values()].sort((a, b) => b.length - a.length || b[0].rank - a[0].rank);
  const flushCards = [...suitGroups.values()].find((g) => g.length >= need) ?? null;
  const straightCards = checkStraight(played, need, shortcut);

  let handType: HandType = 'high-card';
  let scoringCards: PokerCard[] = [];

  if (groups[0]?.length >= 5) { handType = 'five-kind'; scoringCards = groups[0]; }
  else if (flushCards && straightCards) { handType = 'straight-flush'; scoringCards = played; }
  else if (groups[0]?.length === 4) { handType = 'four-kind'; scoringCards = groups[0]; }
  else if (groups[0]?.length === 3 && groups[1]?.length >= 2) { handType = 'full-house'; scoringCards = [...groups[0], ...groups[1]]; }
  else if (flushCards) { handType = 'flush'; scoringCards = flushCards; }
  else if (straightCards) { handType = 'straight'; scoringCards = straightCards; }
  else if (groups[0]?.length === 3) { handType = 'three-kind'; scoringCards = groups[0]; }
  else if (groups[0]?.length === 2 && groups[1]?.length === 2) { handType = 'two-pair'; scoringCards = [...groups[0], ...groups[1]]; }
  else if (groups[0]?.length === 2) { handType = 'pair'; scoringCards = groups[0]; }
  else {
    const highest = played.slice().sort((a, b) => b.rank - a.rank)[0];
    scoringCards = highest ? [highest] : [];
  }

  if (splash) scoringCards = played.slice();
  return { handType, scoringCards };
}

export function evaluatePlayedHand(params: {
  played: PokerCard[];
  held: PokerCard[];
  jokers: JokerDef[];
  handLevels: Record<HandType, HandLevelInfo>;
  handsLeftAfter: number;
  isFirstHandOfRound?: boolean;
  discardsLeft: number;
  money?: number;
  scalers?: RunScalers;
  boss?: BossBlindDef;
}): EvalResult {
  const {
    played,
    held,
    jokers,
    handLevels,
    handsLeftAfter,
    isFirstHandOfRound = false,
    discardsLeft,
    money = 0,
    scalers = { greenMult: 0, vampireMult: 1, constellationMult: 1, hologramMult: 1 },
    boss
  } = params;

  const { handType, scoringCards } = detectPokerHand(played, jokers);
  const info = handLevels[handType];

  let chips = info.chips;
  let mult = info.mult;
  const steps: ScoreStep[] = [];
  const shatteredIds: string[] = [];
  const scoringCardIds = new Set(scoringCards.map((c) => c.id));
  let clonedCard: PokerCard | undefined;

  if (isFirstHandOfRound && played.length === 1 && jokers.some((j) => j.id === 'dna')) {
    clonedCard = { ...played[0], id: `pc-dna-${Date.now()}-${Math.random()}` };
    steps.push({ label: 'DNA Clone!', color: '#22d3ee', chips, mult, jokerId: 'dna' });
  }

  const hasDusk = jokers.some((j) => j.id === 'dusk') && handsLeftAfter === 0;
  const hasVampire = jokers.some((j) => j.id === 'vampire');
  const triggers = hasDusk ? 2 : 1;
  let photoUsed = false;

  for (let pass = 0; pass < triggers; pass++) {
    for (const card of scoringCards) {
      if (boss?.debuffSuit && card.suit === boss.debuffSuit) {
        steps.push({ label: 'Debuffed', color: '#64748b', chips, mult, cardId: card.id });
        continue;
      }

      const cv = cardChipValue(card.rank);
      chips += cv;
      steps.push({ label: `+${cv}`, color: '#38bdf8', chips, mult, cardId: card.id });

      if (hasVampire && pass === 0 && card.enhancement !== 'none') {
        card.enhancement = 'none';
        scalers.vampireMult = Math.round((scalers.vampireMult + 0.25) * 100) / 100;
        steps.push({ label: `Vamp ×${scalers.vampireMult}`, color: '#dc2626', chips, mult, jokerId: 'vampire' });
      } else if (card.enhancement === 'bonus') {
        chips += 30;
        steps.push({ label: '+30 Bonus', color: '#38bdf8', chips, mult, cardId: card.id });
      } else if (card.enhancement === 'mult') {
        mult += 4;
        steps.push({ label: '+4 Mult', color: '#f43f5e', chips, mult, cardId: card.id });
      } else if (card.enhancement === 'glass') {
        mult *= 2;
        steps.push({ label: '×2 Glass', color: '#c084fc', chips, mult, cardId: card.id });
        if (pass === 0 && Math.random() < 0.25) shatteredIds.push(card.id);
      }

      const isFace = card.rank >= 11 && card.rank <= 13;
      for (const j of jokers) {
        if (j.id === 'greedy' && card.suit === 'diamonds') { mult += 4; steps.push({ label: '+4', color: j.color, chips, mult, jokerId: j.id }); }
        if (j.id === 'lusty' && card.suit === 'hearts') { mult += 4; steps.push({ label: '+4', color: j.color, chips, mult, jokerId: j.id }); }
        if (j.id === 'wrathful' && card.suit === 'spades') { mult += 4; steps.push({ label: '+4', color: j.color, chips, mult, jokerId: j.id }); }
        if (j.id === 'glut' && card.suit === 'clubs') { mult += 4; steps.push({ label: '+4', color: j.color, chips, mult, jokerId: j.id }); }
        if (j.id === 'scary' && isFace) { chips += 30; steps.push({ label: '+30', color: '#38bdf8', chips, mult, jokerId: j.id }); }
        if (j.id === 'smiley' && isFace) { mult += 5; steps.push({ label: '+5', color: '#f43f5e', chips, mult, jokerId: j.id }); }
        if (j.id === 'fib' && [14, 2, 3, 5, 8].includes(card.rank)) { mult += 8; steps.push({ label: '+8 Fib', color: '#ec4899', chips, mult, jokerId: j.id }); }
        if (j.id === 'even' && card.rank <= 10 && card.rank % 2 === 0) { mult += 4; steps.push({ label: '+4', color: '#34d399', chips, mult, jokerId: j.id }); }
        if (j.id === 'odd' && (card.rank === 14 || (card.rank <= 9 && card.rank % 2 === 1))) { chips += 31; steps.push({ label: '+31', color: '#60a5fa', chips, mult, jokerId: j.id }); }
        if (j.id === 'photo' && isFace && !photoUsed) {
          photoUsed = true;
          mult *= 2;
          steps.push({ label: '×2 Photo', color: '#f472b6', chips, mult, jokerId: j.id });
        }
      }
    }
  }

  // Held-in-hand triggers (Mime retriggers twice!)
  const heldPasses = jokers.some((j) => j.id === 'mime') ? 2 : 1;
  let goldEarned = 0;
  for (let hp = 0; hp < heldPasses; hp++) {
    for (const h of held) {
      if (h.enhancement === 'steel') {
        mult = Math.round(mult * 1.5 * 10) / 10;
        steps.push({ label: '×1.5 Steel', color: '#cbd5e1', chips, mult, cardId: h.id });
      }
      if (h.enhancement === 'gold') goldEarned += 3;
      if (h.rank === 13 && jokers.some((j) => j.id === 'baron')) {
        mult = Math.round(mult * 1.5 * 10) / 10;
        steps.push({ label: '×1.5 Baron', color: '#e2e8f0', chips, mult, jokerId: 'baron' });
      }
    }
  }

  // Hand-level & Scaling Joker triggers
  const containsPair = ['pair', 'two-pair', 'three-kind', 'full-house', 'four-kind', 'five-kind'].includes(handType);
  const containsTwoPair = handType === 'two-pair' || handType === 'full-house';
  const containsThree = ['three-kind', 'full-house', 'four-kind', 'five-kind'].includes(handType);
  const containsFlush = ['flush', 'straight-flush'].includes(handType);
  const containsStraight = ['straight', 'straight-flush'].includes(handType);

  for (const j of jokers) {
    if (j.id === 'jolly' && containsPair) { mult += 8; steps.push({ label: '+8 Mult', color: j.color, chips, mult, jokerId: j.id }); }
    if (j.id === 'zany' && containsThree) { mult += 12; steps.push({ label: '+12 Mult', color: j.color, chips, mult, jokerId: j.id }); }
    if (j.id === 'droll' && containsFlush) { mult += 10; steps.push({ label: '+10 Mult', color: j.color, chips, mult, jokerId: j.id }); }
    if (j.id === 'crazy' && containsStraight) { mult += 12; steps.push({ label: '+12 Mult', color: j.color, chips, mult, jokerId: j.id }); }
    if (j.id === 'sly' && containsPair) { chips += 50; steps.push({ label: '+50 Chips', color: '#38bdf8', chips, mult, jokerId: j.id }); }
    if (j.id === 'clever' && containsTwoPair) { chips += 80; steps.push({ label: '+80 Chips', color: '#38bdf8', chips, mult, jokerId: j.id }); }
    if (j.id === 'half' && played.length <= 3) { mult += 20; steps.push({ label: '+20 Mult', color: j.color, chips, mult, jokerId: j.id }); }
    if (j.id === 'summit' && discardsLeft === 0) { mult += 15; steps.push({ label: '+15 Mult', color: j.color, chips, mult, jokerId: j.id }); }
    if (j.id === 'banner' && discardsLeft > 0) { const b = discardsLeft * 30; chips += b; steps.push({ label: `+${b}`, color: '#38bdf8', chips, mult, jokerId: j.id }); }
    if (j.id === 'green' && scalers.greenMult > 0) { mult += scalers.greenMult; steps.push({ label: `+${scalers.greenMult} Green`, color: '#22c55e', chips, mult, jokerId: j.id }); }
    if (j.id === 'supernova' && info.playedCount > 0) { mult += info.playedCount; steps.push({ label: `+${info.playedCount} Nova`, color: '#f59e0b', chips, mult, jokerId: j.id }); }
    if (j.id === 'bull' && money > 0) { const b = money * 2; chips += b; steps.push({ label: `+${b} Bull`, color: '#eab308', chips, mult, jokerId: j.id }); }
    if (j.id === 'bootstraps' && money >= 5) { const b = Math.floor(money / 5) * 2; mult += b; steps.push({ label: `+${b} Boots`, color: '#fb923c', chips, mult, jokerId: j.id }); }
    if (j.id === 'vampire' && scalers.vampireMult > 1) { mult = Math.round(mult * scalers.vampireMult * 10) / 10; steps.push({ label: `×${scalers.vampireMult}`, color: '#dc2626', chips, mult, jokerId: j.id }); }
    if (j.id === 'constellation' && scalers.constellationMult > 1) { mult = Math.round(mult * scalers.constellationMult * 10) / 10; steps.push({ label: `×${scalers.constellationMult}`, color: '#38bdf8', chips, mult, jokerId: j.id }); }
    if (j.id === 'hologram' && scalers.hologramMult > 1) { mult = Math.round(mult * scalers.hologramMult * 10) / 10; steps.push({ label: `×${scalers.hologramMult}`, color: '#a855f7', chips, mult, jokerId: j.id }); }
    if (j.id === 'blackboard' && held.length > 0 && held.every((c) => c.suit === 'spades' || c.suit === 'clubs')) { mult *= 3; steps.push({ label: '×3 Black!', color: '#facc15', chips, mult, jokerId: j.id }); }
    if (j.id === 'cavendish') { mult *= 3; steps.push({ label: '×3 Mult!', color: '#facc15', chips, mult, jokerId: j.id }); }
    if (j.id === 'baseball') {
      const uncCount = jokers.filter((x) => x.rarity === 'uncommon').length;
      for (let u = 0; u < uncCount; u++) {
        mult = Math.round(mult * 1.5 * 10) / 10;
        steps.push({ label: '×1.5 Unc', color: '#f43f5e', chips, mult, jokerId: j.id });
      }
    }
  }

  const finalMult = Math.round(mult);
  return {
    handType,
    handName: info.name,
    scoringCardIds,
    baseChips: info.chips,
    baseMult: info.mult,
    finalChips: Math.round(chips),
    finalMult,
    totalScore: Math.round(chips) * finalMult,
    steps,
    shatteredIds,
    goldEarned,
    clonedCard
  };
}

export function applyTarotToDeck(deck: PokerCard[], tarotId: string): { msg: string; addedCard: boolean } {
  if (deck.length === 0) return { msg: 'No cards', addedCard: false };
  const pickRandom = (pool: PokerCard[], count: number) => {
    const copy = pool.slice();
    const out: PokerCard[] = [];
    while (out.length < count && copy.length > 0) {
      out.push(copy.splice(Math.floor(Math.random() * copy.length), 1)[0]);
    }
    return out;
  };

  if (tarotId === 'empress') { for (const c of pickRandom(deck, 2)) c.enhancement = 'mult'; return { msg: '2 cards enhanced to +4 Mult!', addedCard: false }; }
  if (tarotId === 'hierophant') { for (const c of pickRandom(deck, 2)) c.enhancement = 'bonus'; return { msg: '2 cards enhanced to +30 Chips!', addedCard: false }; }
  if (tarotId === 'justice') {
    const high = deck.filter((c) => c.rank >= 10);
    for (const c of pickRandom(high.length ? high : deck, 1)) c.enhancement = 'glass';
    return { msg: '1 high card turned into ×2 Glass!', addedCard: false };
  }
  if (tarotId === 'chariot') { for (const c of pickRandom(deck, 1)) c.enhancement = 'steel'; return { msg: '1 card turned into ×1.5 Steel!', addedCard: false }; }
  if (tarotId === 'devil') { for (const c of pickRandom(deck, 1)) c.enhancement = 'gold'; return { msg: '1 card turned into +$3 Gold!', addedCard: false }; }
  if (tarotId === 'hanged') {
    const sorted = deck.slice().sort((a, b) => a.rank - b.rank).slice(0, 2);
    for (const s of sorted) {
      const idx = deck.findIndex((c) => c.id === s.id);
      if (idx !== -1) deck.splice(idx, 1);
    }
    return { msg: 'Destroyed 2 lowest cards!', addedCard: false };
  }
  if (tarotId === 'death') {
    const top = deck.slice().sort((a, b) => b.rank - a.rank)[0];
    if (top) deck.push({ ...top, id: `pc-clone-${Date.now()}-${Math.random()}` });
    return { msg: `Duplicated ${pokerRankLabel(top.rank)} into deck!`, addedCard: true };
  }
  if (tarotId === 'sun') { for (const c of pickRandom(deck.filter((x) => x.suit !== 'hearts'), 3)) c.suit = 'hearts'; return { msg: '3 cards converted to ♥ Hearts!', addedCard: false }; }
  if (tarotId === 'world') { for (const c of pickRandom(deck.filter((x) => x.suit !== 'spades'), 3)) c.suit = 'spades'; return { msg: '3 cards converted to ♠ Spades!', addedCard: false }; }
  return { msg: 'Applied!', addedCard: false };
}
