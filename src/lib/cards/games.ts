import type { SeededRng } from '../core/rng';
import type {
  EmptyColumnRule,
  FortyThievesRules,
  FreeCellRules,
  KlondikeRules,
  SolitaireGameId,
  SpiderRules
} from '../core/types';
import {
  createDeck,
  getCardColor,
  type Card,
  type Pile,
  type SolitaireDefinition,
  type SolitaireMove,
  type SolitaireState,
  type Suit
} from './types';

function makePile(id: string, type: Pile['type'], index: number, cards: Card[] = []): Pile {
  return { id, type, index, cards };
}

function canDropOnStandardFoundation(card: Card, foundation: Pile): boolean {
  if (foundation.cards.length === 0) return card.rank === 1;
  const top = foundation.cards[foundation.cards.length - 1];
  return top.suit === card.suit && card.rank === top.rank + 1;
}

function allFoundationsFull(state: SolitaireState): boolean {
  return state.pileOrder.foundations.every((id) => state.piles[id].cards.length === 13);
}

function standardAutoFinishMove(state: SolitaireState): SolitaireMove | null {
  const candidates = [
    ...state.pileOrder.freecells,
    ...(state.pileOrder.waste ? [state.pileOrder.waste] : []),
    ...state.pileOrder.tableau
  ];
  for (const fromId of candidates) {
    const pile = state.piles[fromId];
    if (!pile || pile.cards.length === 0) continue;
    const topIdx = pile.cards.length - 1;
    const card = pile.cards[topIdx];
    if (!card.faceUp) continue;
    for (const fId of state.pileOrder.foundations) {
      if (canDropOnStandardFoundation(card, state.piles[fId])) {
        return { type: 'move', from: fromId, cardIndex: topIdx, to: fId };
      }
    }
  }
  return null;
}

/**
 * Safe auto-foundation for alternating-color games (Klondike, Yukon, FreeCell):
 * Aces & 2s are always safe; rank R is safe if both opposite-color foundations have >= R - 1.
 */
function safeAlternatingAutoFoundation(state: SolitaireState): SolitaireMove | null {
  let minRed = 13;
  let minBlack = 13;
  let redFoundations = 0;
  let blackFoundations = 0;
  for (const fId of state.pileOrder.foundations) {
    const cards = state.piles[fId].cards;
    if (cards.length === 0) continue;
    const top = cards[cards.length - 1];
    if (getCardColor(top.suit) === 'red') {
      redFoundations++;
      minRed = Math.min(minRed, top.rank);
    } else {
      blackFoundations++;
      minBlack = Math.min(minBlack, top.rank);
    }
  }
  if (redFoundations < 2) minRed = 0;
  if (blackFoundations < 2) minBlack = 0;

  const sources = [
    ...state.pileOrder.freecells,
    ...(state.pileOrder.waste ? [state.pileOrder.waste] : []),
    ...state.pileOrder.tableau
  ];

  for (const fromId of sources) {
    const pile = state.piles[fromId];
    if (!pile || pile.cards.length === 0) continue;
    const idx = pile.cards.length - 1;
    const card = pile.cards[idx];
    if (!card.faceUp) continue;

    const oppMin = getCardColor(card.suit) === 'red' ? minBlack : minRed;
    const isSafe = card.rank <= 2 || card.rank <= oppMin + 1;
    if (!isSafe) continue;

    for (const fId of state.pileOrder.foundations) {
      if (canDropOnStandardFoundation(card, state.piles[fId])) {
        return { type: 'move', from: fromId, cardIndex: idx, to: fId };
      }
    }
  }
  return null;
}

/**
 * Safe auto-foundation for same-suit games (Russian, Alaska, Forty Thieves):
 * Any Ace or card whose foundation immediately accepts it is safe if no lower card of same suit is buried,
 * or simply Aces and 2s.
 */
function safeSameSuitAutoFoundation(state: SolitaireState): SolitaireMove | null {
  const sources = [
    ...(state.pileOrder.waste ? [state.pileOrder.waste] : []),
    ...state.pileOrder.tableau
  ];
  for (const fromId of sources) {
    const pile = state.piles[fromId];
    if (!pile || pile.cards.length === 0) continue;
    const idx = pile.cards.length - 1;
    const card = pile.cards[idx];
    if (!card.faceUp) continue;
    if (card.rank > 2) continue;
    for (const fId of state.pileOrder.foundations) {
      if (canDropOnStandardFoundation(card, state.piles[fId])) {
        return { type: 'move', from: fromId, cardIndex: idx, to: fId };
      }
    }
  }
  return null;
}

function allTableauFaceUp(state: SolitaireState): boolean {
  return state.pileOrder.tableau.every((id) => state.piles[id].cards.every((c) => c.faceUp));
}

// ============================================================================
// 1. KLONDIKE
// ============================================================================
const klondike: SolitaireDefinition<KlondikeRules> = {
  id: 'klondike',
  tableauCount: 7,
  deal(rng: SeededRng): SolitaireState {
    const deck = rng.shuffle(createDeck(0));
    const piles: Record<string, Pile> = {};
    const tableau: string[] = [];
    const foundations: string[] = [];

    for (let f = 0; f < 4; f++) {
      const id = `foundation-${f}`;
      foundations.push(id);
      piles[id] = makePile(id, 'foundation', f);
    }

    let cursor = 0;
    for (let col = 0; col < 7; col++) {
      const id = `tableau-${col}`;
      tableau.push(id);
      const cards: Card[] = [];
      for (let r = 0; r <= col; r++) {
        const card = deck[cursor++];
        card.faceUp = r === col;
        cards.push(card);
      }
      piles[id] = makePile(id, 'tableau', col, cards);
    }

    const stockCards = deck.slice(cursor);
    piles['stock'] = makePile('stock', 'stock', 0, stockCards);
    piles['waste'] = makePile('waste', 'waste', 0, []);

    return {
      gameId: 'klondike',
      piles,
      pileOrder: {
        stock: 'stock',
        waste: 'waste',
        freecells: [],
        foundations,
        completed: [],
        tableau
      },
      stockPasses: 0,
      won: false
    };
  },
  canPickUp(state, pileId, cardIndex) {
    const pile = state.piles[pileId];
    if (!pile || cardIndex < 0 || cardIndex >= pile.cards.length) return false;
    if (pile.type === 'waste' || pile.type === 'foundation') {
      return cardIndex === pile.cards.length - 1;
    }
    if (pile.type === 'tableau') {
      if (!pile.cards[cardIndex].faceUp) return false;
      for (let i = cardIndex; i < pile.cards.length - 1; i++) {
        const a = pile.cards[i];
        const b = pile.cards[i + 1];
        if (!b.faceUp) return false;
        if (a.rank !== b.rank + 1 || getCardColor(a.suit) === getCardColor(b.suit)) return false;
      }
      return true;
    }
    return false;
  },
  canDrop(state, fromPileId, cardIndex, toPileId) {
    const from = state.piles[fromPileId];
    const to = state.piles[toPileId];
    if (!from || !to) return false;
    const moving = from.cards.slice(cardIndex);
    if (moving.length === 0) return false;
    const head = moving[0];

    if (to.type === 'foundation') {
      return moving.length === 1 && canDropOnStandardFoundation(head, to);
    }
    if (to.type === 'tableau') {
      if (to.cards.length === 0) return head.rank === 13;
      const top = to.cards[to.cards.length - 1];
      return top.faceUp && top.rank === head.rank + 1 && getCardColor(top.suit) !== getCardColor(head.suit);
    }
    return false;
  },
  canTapStock(state, rules) {
    const stock = state.piles['stock'];
    const waste = state.piles['waste'];
    if (stock.cards.length > 0) return true;
    if (waste.cards.length === 0) return false;
    if (rules.passLimit !== 'unlimited' && state.stockPasses + 1 >= rules.passLimit) {
      return false;
    }
    return true;
  },
  applyStockTap(state, rules) {
    const stock = state.piles['stock'];
    const waste = state.piles['waste'];
    if (stock.cards.length > 0) {
      const count = Math.min(rules.drawCount, stock.cards.length);
      for (let i = 0; i < count; i++) {
        const c = stock.cards.pop()!;
        c.faceUp = true;
        waste.cards.push(c);
      }
      return true;
    }
    if (waste.cards.length > 0) {
      if (rules.passLimit !== 'unlimited' && state.stockPasses + 1 >= rules.passLimit) {
        return false;
      }
      while (waste.cards.length > 0) {
        const c = waste.cards.pop()!;
        c.faceUp = false;
        stock.cards.push(c);
      }
      state.stockPasses += 1;
      return true;
    }
    return false;
  },
  isWon: allFoundationsFull,
  canAutoFinish(state) {
    return (
      state.piles['stock'].cards.length === 0 &&
      state.piles['waste'].cards.length <= 1 &&
      allTableauFaceUp(state) &&
      standardAutoFinishMove(state) !== null
    );
  },
  getAutoFinishMove: standardAutoFinishMove,
  getSafeAutoFoundationMove: safeAlternatingAutoFoundation
};

// ============================================================================
// SHARED YUKON / RUSSIAN / ALASKA DEALER
// ============================================================================
function dealYukonFamily(gameId: 'yukon' | 'russian' | 'alaska', rng: SeededRng): SolitaireState {
  const deck = rng.shuffle(createDeck(0));
  const piles: Record<string, Pile> = {};
  const tableau: string[] = [];
  const foundations: string[] = [];

  for (let f = 0; f < 4; f++) {
    const id = `foundation-${f}`;
    foundations.push(id);
    piles[id] = makePile(id, 'foundation', f);
  }

  let cursor = 0;
  for (let col = 0; col < 7; col++) {
    const id = `tableau-${col}`;
    tableau.push(id);
    const cards: Card[] = [];
    if (col === 0) {
      const c = deck[cursor++];
      c.faceUp = true;
      cards.push(c);
    } else {
      // col face-down + 5 face-up
      for (let d = 0; d < col; d++) {
        const c = deck[cursor++];
        c.faceUp = false;
        cards.push(c);
      }
      for (let u = 0; u < 5; u++) {
        const c = deck[cursor++];
        c.faceUp = true;
        cards.push(c);
      }
    }
    piles[id] = makePile(id, 'tableau', col, cards);
  }

  return {
    gameId,
    piles,
    pileOrder: {
      freecells: [],
      foundations,
      completed: [],
      tableau
    },
    stockPasses: 0,
    won: false
  };
}

function yukonPickUp(state: SolitaireState, pileId: string, cardIndex: number): boolean {
  const pile = state.piles[pileId];
  if (!pile || cardIndex < 0 || cardIndex >= pile.cards.length) return false;
  if (pile.type === 'foundation') return cardIndex === pile.cards.length - 1;
  if (pile.type === 'tableau') return pile.cards[cardIndex].faceUp;
  return false;
}

// ============================================================================
// 2. YUKON
// ============================================================================
const yukon: SolitaireDefinition<EmptyColumnRule> = {
  id: 'yukon',
  tableauCount: 7,
  deal: (rng) => dealYukonFamily('yukon', rng),
  canPickUp: yukonPickUp,
  canDrop(state, fromPileId, cardIndex, toPileId, rules) {
    const from = state.piles[fromPileId];
    const to = state.piles[toPileId];
    const moving = from.cards.slice(cardIndex);
    const head = moving[0];
    if (to.type === 'foundation') {
      return moving.length === 1 && canDropOnStandardFoundation(head, to);
    }
    if (to.type === 'tableau') {
      if (to.cards.length === 0) {
        return rules.emptyColumn === 'any' || head.rank === 13;
      }
      const top = to.cards[to.cards.length - 1];
      return top.faceUp && top.rank === head.rank + 1 && getCardColor(top.suit) !== getCardColor(head.suit);
    }
    return false;
  },
  isWon: allFoundationsFull,
  canAutoFinish(state) {
    return allTableauFaceUp(state) && standardAutoFinishMove(state) !== null;
  },
  getAutoFinishMove: standardAutoFinishMove,
  getSafeAutoFoundationMove: safeAlternatingAutoFoundation
};

// ============================================================================
// 3. RUSSIAN
// ============================================================================
const russian: SolitaireDefinition<EmptyColumnRule> = {
  id: 'russian',
  tableauCount: 7,
  deal: (rng) => dealYukonFamily('russian', rng),
  canPickUp: yukonPickUp,
  canDrop(state, fromPileId, cardIndex, toPileId, rules) {
    const from = state.piles[fromPileId];
    const to = state.piles[toPileId];
    const moving = from.cards.slice(cardIndex);
    const head = moving[0];
    if (to.type === 'foundation') {
      return moving.length === 1 && canDropOnStandardFoundation(head, to);
    }
    if (to.type === 'tableau') {
      if (to.cards.length === 0) {
        return rules.emptyColumn === 'any' || head.rank === 13;
      }
      const top = to.cards[to.cards.length - 1];
      return top.faceUp && top.suit === head.suit && top.rank === head.rank + 1;
    }
    return false;
  },
  isWon: allFoundationsFull,
  canAutoFinish(state) {
    return allTableauFaceUp(state) && standardAutoFinishMove(state) !== null;
  },
  getAutoFinishMove: standardAutoFinishMove,
  getSafeAutoFoundationMove: safeSameSuitAutoFoundation
};

// ============================================================================
// 4. ALASKA
// ============================================================================
const alaska: SolitaireDefinition<EmptyColumnRule> = {
  id: 'alaska',
  tableauCount: 7,
  deal: (rng) => dealYukonFamily('alaska', rng),
  canPickUp: yukonPickUp,
  canDrop(state, fromPileId, cardIndex, toPileId, rules) {
    const from = state.piles[fromPileId];
    const to = state.piles[toPileId];
    const moving = from.cards.slice(cardIndex);
    const head = moving[0];
    if (to.type === 'foundation') {
      return moving.length === 1 && canDropOnStandardFoundation(head, to);
    }
    if (to.type === 'tableau') {
      if (to.cards.length === 0) {
        return rules.emptyColumn === 'any' || head.rank === 13;
      }
      const top = to.cards[to.cards.length - 1];
      return top.faceUp && top.suit === head.suit && Math.abs(top.rank - head.rank) === 1;
    }
    return false;
  },
  isWon: allFoundationsFull,
  canAutoFinish(state) {
    return allTableauFaceUp(state) && standardAutoFinishMove(state) !== null;
  },
  getAutoFinishMove: standardAutoFinishMove,
  getSafeAutoFoundationMove: safeSameSuitAutoFoundation
};

// ============================================================================
// 5. SCORPION
// ============================================================================
function isCompleteSuitRun(cards: Card[]): boolean {
  if (cards.length !== 13) return false;
  const suit = cards[0].suit;
  for (let i = 0; i < 13; i++) {
    if (!cards[i].faceUp || cards[i].suit !== suit || cards[i].rank !== 13 - i) {
      return false;
    }
  }
  return true;
}

const scorpion: SolitaireDefinition<EmptyColumnRule> = {
  id: 'scorpion',
  tableauCount: 7,
  deal(rng: SeededRng): SolitaireState {
    const deck = rng.shuffle(createDeck(0));
    const piles: Record<string, Pile> = {};
    const tableau: string[] = [];

    let cursor = 0;
    for (let col = 0; col < 7; col++) {
      const id = `tableau-${col}`;
      tableau.push(id);
      const cards: Card[] = [];
      for (let r = 0; r < 7; r++) {
        const c = deck[cursor++];
        // First 3 cards of first 4 columns face down
        c.faceUp = !(col < 4 && r < 3);
        cards.push(c);
      }
      piles[id] = makePile(id, 'tableau', col, cards);
    }

    const reserve = deck.slice(cursor); // 3 cards
    for (const c of reserve) c.faceUp = false;
    piles['reserve'] = makePile('reserve', 'reserve', 0, reserve);

    return {
      gameId: 'scorpion',
      piles,
      pileOrder: {
        reserve: 'reserve',
        freecells: [],
        foundations: [],
        completed: [],
        tableau
      },
      stockPasses: 0,
      won: false
    };
  },
  canPickUp(state, pileId, cardIndex) {
    const pile = state.piles[pileId];
    if (!pile || pile.type !== 'tableau') return false;
    return cardIndex >= 0 && cardIndex < pile.cards.length && pile.cards[cardIndex].faceUp;
  },
  canDrop(state, fromPileId, cardIndex, toPileId, rules) {
    const from = state.piles[fromPileId];
    const to = state.piles[toPileId];
    if (to.type !== 'tableau') return false;
    const head = from.cards[cardIndex];
    if (to.cards.length === 0) {
      return rules.emptyColumn === 'any' || head.rank === 13;
    }
    const top = to.cards[to.cards.length - 1];
    return top.faceUp && top.suit === head.suit && top.rank === head.rank + 1;
  },
  canTapStock(state) {
    return state.piles['reserve'].cards.length > 0;
  },
  applyStockTap(state) {
    const reserve = state.piles['reserve'];
    if (reserve.cards.length === 0) return false;
    for (let col = 0; col < 3 && reserve.cards.length > 0; col++) {
      const c = reserve.cards.pop()!;
      c.faceUp = true;
      state.piles[`tableau-${col}`].cards.push(c);
    }
    return true;
  },
  isWon(state) {
    if (state.piles['reserve'].cards.length > 0) return false;
    let completed = 0;
    for (const id of state.pileOrder.tableau) {
      const cards = state.piles[id].cards;
      if (cards.length === 0) continue;
      if (isCompleteSuitRun(cards)) {
        completed++;
      } else {
        return false;
      }
    }
    return completed === 4;
  }
};

// ============================================================================
// 6. FREECELL
// ============================================================================
function getMaxFreeCellMove(state: SolitaireState, targetPileId: string): number {
  const emptyFree = state.pileOrder.freecells.filter(
    (id) => state.piles[id].cards.length === 0
  ).length;
  const emptyTab = state.pileOrder.tableau.filter(
    (id) => id !== targetPileId && state.piles[id].cards.length === 0
  ).length;
  return (1 + emptyFree) * Math.pow(2, emptyTab);
}

const freecell: SolitaireDefinition<FreeCellRules> = {
  id: 'freecell',
  tableauCount: 8,
  deal(rng: SeededRng, rules: FreeCellRules): SolitaireState {
    const deck = rng.shuffle(createDeck(0));
    const piles: Record<string, Pile> = {};
    const freecells: string[] = [];
    const foundations: string[] = [];
    const tableau: string[] = [];

    for (let i = 0; i < rules.freeCells; i++) {
      const id = `freecell-${i}`;
      freecells.push(id);
      piles[id] = makePile(id, 'freecell', i);
    }
    for (let f = 0; f < 4; f++) {
      const id = `foundation-${f}`;
      foundations.push(id);
      piles[id] = makePile(id, 'foundation', f);
    }
    for (let col = 0; col < 8; col++) {
      const id = `tableau-${col}`;
      tableau.push(id);
      piles[id] = makePile(id, 'tableau', col);
    }
    for (let i = 0; i < deck.length; i++) {
      const c = deck[i];
      c.faceUp = true;
      piles[`tableau-${i % 8}`].cards.push(c);
    }

    return {
      gameId: 'freecell',
      piles,
      pileOrder: {
        freecells,
        foundations,
        completed: [],
        tableau
      },
      stockPasses: 0,
      won: false
    };
  },
  canPickUp(state, pileId, cardIndex) {
    const pile = state.piles[pileId];
    if (!pile || cardIndex < 0 || cardIndex >= pile.cards.length) return false;
    if (pile.type === 'freecell') return cardIndex === pile.cards.length - 1;
    if (pile.type === 'tableau') {
      // Must be a descending alternating-color run
      for (let i = cardIndex; i < pile.cards.length - 1; i++) {
        const a = pile.cards[i];
        const b = pile.cards[i + 1];
        if (a.rank !== b.rank + 1 || getCardColor(a.suit) === getCardColor(b.suit)) {
          return false;
        }
      }
      return true;
    }
    return false;
  },
  canDrop(state, fromPileId, cardIndex, toPileId) {
    const from = state.piles[fromPileId];
    const to = state.piles[toPileId];
    const moving = from.cards.slice(cardIndex);
    const head = moving[0];

    if (to.type === 'freecell') {
      return moving.length === 1 && to.cards.length === 0;
    }
    if (to.type === 'foundation') {
      return moving.length === 1 && canDropOnStandardFoundation(head, to);
    }
    if (to.type === 'tableau') {
      const maxMove = getMaxFreeCellMove(state, toPileId);
      if (moving.length > maxMove) return false;
      if (to.cards.length === 0) return true;
      const top = to.cards[to.cards.length - 1];
      return top.rank === head.rank + 1 && getCardColor(top.suit) !== getCardColor(head.suit);
    }
    return false;
  },
  isWon: allFoundationsFull,
  canAutoFinish(state) {
    // Forced when every tableau column is in descending order (no lower rank buried under higher rank)
    for (const id of state.pileOrder.tableau) {
      const cards = state.piles[id].cards;
      for (let i = 0; i < cards.length - 1; i++) {
        if (cards[i].rank < cards[i + 1].rank) return false;
      }
    }
    return standardAutoFinishMove(state) !== null;
  },
  getAutoFinishMove: standardAutoFinishMove,
  getSafeAutoFoundationMove: safeAlternatingAutoFoundation
};

// ============================================================================
// 7. SPIDER
// ============================================================================
function createSpiderDeck(suitsCount: 1 | 2 | 4): Card[] {
  const suits: Suit[] =
    suitsCount === 1
      ? ['spades', 'spades', 'spades', 'spades']
      : suitsCount === 2
        ? ['spades', 'hearts', 'spades', 'hearts']
        : ['spades', 'hearts', 'diamonds', 'clubs'];
  return [...createDeck(0, suits), ...createDeck(1, suits)];
}

const spider: SolitaireDefinition<SpiderRules> = {
  id: 'spider',
  tableauCount: 10,
  deal(rng: SeededRng, rules: SpiderRules): SolitaireState {
    const deck = rng.shuffle(createSpiderDeck(rules.suits));
    const piles: Record<string, Pile> = {};
    const tableau: string[] = [];
    const completed: string[] = [];

    for (let i = 0; i < 8; i++) {
      const id = `completed-${i}`;
      completed.push(id);
      piles[id] = makePile(id, 'completed', i);
    }

    let cursor = 0;
    for (let col = 0; col < 10; col++) {
      const id = `tableau-${col}`;
      tableau.push(id);
      const count = col < 4 ? 6 : 5;
      const cards: Card[] = [];
      for (let r = 0; r < count; r++) {
        const c = deck[cursor++];
        c.faceUp = r === count - 1;
        cards.push(c);
      }
      piles[id] = makePile(id, 'tableau', col, cards);
    }

    const stockCards = deck.slice(cursor); // 50 cards (5 deals of 10)
    piles['stock'] = makePile('stock', 'stock', 0, stockCards);

    return {
      gameId: 'spider',
      piles,
      pileOrder: {
        stock: 'stock',
        freecells: [],
        foundations: [],
        completed,
        tableau
      },
      stockPasses: 0,
      won: false
    };
  },
  canPickUp(state, pileId, cardIndex) {
    const pile = state.piles[pileId];
    if (!pile || pile.type !== 'tableau') return false;
    if (cardIndex < 0 || cardIndex >= pile.cards.length) return false;
    if (!pile.cards[cardIndex].faceUp) return false;
    // Only single-suit descending runs can be moved
    for (let i = cardIndex; i < pile.cards.length - 1; i++) {
      const a = pile.cards[i];
      const b = pile.cards[i + 1];
      if (!b.faceUp || a.suit !== b.suit || a.rank !== b.rank + 1) return false;
    }
    return true;
  },
  canDrop(state, fromPileId, cardIndex, toPileId) {
    const from = state.piles[fromPileId];
    const to = state.piles[toPileId];
    if (to.type !== 'tableau') return false;
    if (to.cards.length === 0) return true;
    const head = from.cards[cardIndex];
    const top = to.cards[to.cards.length - 1];
    return top.faceUp && top.rank === head.rank + 1;
  },
  canTapStock(state, rules) {
    const stock = state.piles['stock'];
    if (stock.cards.length === 0) return false;
    if (!rules.allowDealWithEmptyColumn) {
      const hasEmpty = state.pileOrder.tableau.some((id) => state.piles[id].cards.length === 0);
      if (hasEmpty) return false;
    }
    return true;
  },
  applyStockTap(state, rules) {
    if (!spider.canTapStock!(state, rules)) return false;
    const stock = state.piles['stock'];
    for (const colId of state.pileOrder.tableau) {
      if (stock.cards.length === 0) break;
      const c = stock.cards.pop()!;
      c.faceUp = true;
      state.piles[colId].cards.push(c);
    }
    return true;
  },
  afterMove(state) {
    // Remove any completed K-to-A same-suit runs from tableau
    for (const colId of state.pileOrder.tableau) {
      const pile = state.piles[colId];
      while (pile.cards.length >= 13) {
        const tail = pile.cards.slice(pile.cards.length - 13);
        if (!isCompleteSuitRun(tail)) break;
        const targetId = state.pileOrder.completed.find((id) => state.piles[id].cards.length === 0);
        if (!targetId) break;
        const removed = pile.cards.splice(pile.cards.length - 13);
        state.piles[targetId].cards.push(...removed);
        if (pile.cards.length > 0 && !pile.cards[pile.cards.length - 1].faceUp) {
          pile.cards[pile.cards.length - 1].faceUp = true;
        }
      }
    }
  },
  isWon(state) {
    return state.pileOrder.completed.every((id) => state.piles[id].cards.length === 13);
  }
};

// ============================================================================
// 8. FORTY THIEVES
// ============================================================================
const fortyThieves: SolitaireDefinition<FortyThievesRules> = {
  id: 'forty-thieves',
  tableauCount: 10,
  deal(rng: SeededRng): SolitaireState {
    const deck = rng.shuffle([...createDeck(0), ...createDeck(1)]);
    const piles: Record<string, Pile> = {};
    const foundations: string[] = [];
    const tableau: string[] = [];

    for (let f = 0; f < 8; f++) {
      const id = `foundation-${f}`;
      foundations.push(id);
      piles[id] = makePile(id, 'foundation', f);
    }

    let cursor = 0;
    for (let col = 0; col < 10; col++) {
      const id = `tableau-${col}`;
      tableau.push(id);
      const cards: Card[] = [];
      for (let r = 0; r < 4; r++) {
        const c = deck[cursor++];
        c.faceUp = true;
        cards.push(c);
      }
      piles[id] = makePile(id, 'tableau', col, cards);
    }

    const stockCards = deck.slice(cursor); // 64 cards
    piles['stock'] = makePile('stock', 'stock', 0, stockCards);
    piles['waste'] = makePile('waste', 'waste', 0, []);

    return {
      gameId: 'forty-thieves',
      piles,
      pileOrder: {
        stock: 'stock',
        waste: 'waste',
        freecells: [],
        foundations,
        completed: [],
        tableau
      },
      stockPasses: 0,
      won: false
    };
  },
  canPickUp(state, pileId, cardIndex, rules) {
    const pile = state.piles[pileId];
    if (!pile || cardIndex < 0 || cardIndex >= pile.cards.length) return false;
    if (pile.type === 'waste' || pile.type === 'foundation') {
      return cardIndex === pile.cards.length - 1;
    }
    if (pile.type === 'tableau') {
      if (cardIndex === pile.cards.length - 1) return true;
      if (!rules.moveRuns) return false;
      for (let i = cardIndex; i < pile.cards.length - 1; i++) {
        const a = pile.cards[i];
        const b = pile.cards[i + 1];
        if (a.suit !== b.suit || a.rank !== b.rank + 1) return false;
      }
      return true;
    }
    return false;
  },
  canDrop(state, fromPileId, cardIndex, toPileId) {
    const from = state.piles[fromPileId];
    const to = state.piles[toPileId];
    const moving = from.cards.slice(cardIndex);
    const head = moving[0];

    if (to.type === 'foundation') {
      return moving.length === 1 && canDropOnStandardFoundation(head, to);
    }
    if (to.type === 'tableau') {
      if (to.cards.length === 0) return true;
      const top = to.cards[to.cards.length - 1];
      return top.suit === head.suit && top.rank === head.rank + 1;
    }
    return false;
  },
  canTapStock(state) {
    return state.piles['stock'].cards.length > 0;
  },
  applyStockTap(state) {
    const stock = state.piles['stock'];
    const waste = state.piles['waste'];
    if (stock.cards.length === 0) return false;
    const c = stock.cards.pop()!;
    c.faceUp = true;
    waste.cards.push(c);
    return true;
  },
  isWon: allFoundationsFull,
  canAutoFinish(state) {
    if (state.piles['stock'].cards.length > 0 || state.piles['waste'].cards.length > 0) {
      return false;
    }
    for (const id of state.pileOrder.tableau) {
      const cards = state.piles[id].cards;
      for (let i = 0; i < cards.length - 1; i++) {
        if (cards[i].rank < cards[i + 1].rank) return false;
      }
    }
    return standardAutoFinishMove(state) !== null;
  },
  getAutoFinishMove: standardAutoFinishMove,
  getSafeAutoFoundationMove: safeSameSuitAutoFoundation
};

export const SOLITAIRE_DEFINITIONS: Record<SolitaireGameId, SolitaireDefinition<unknown>> = {
  klondike: klondike as SolitaireDefinition<unknown>,
  yukon: yukon as SolitaireDefinition<unknown>,
  russian: russian as SolitaireDefinition<unknown>,
  alaska: alaska as SolitaireDefinition<unknown>,
  scorpion: scorpion as SolitaireDefinition<unknown>,
  freecell: freecell as SolitaireDefinition<unknown>,
  spider: spider as SolitaireDefinition<unknown>,
  'forty-thieves': fortyThieves as SolitaireDefinition<unknown>
};
