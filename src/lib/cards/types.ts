import type { SeededRng } from '../core/rng';
import type { SolitaireGameId } from '../core/types';

export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';
export type CardColor = 'red' | 'black';

export interface Card {
  id: string; // stable unique ID across the game for smooth GPU transforms
  suit: Suit;
  rank: number; // 1 (Ace) .. 13 (King)
  faceUp: boolean;
  deck: number; // 0 or 1
}

export type PileType = 'tableau' | 'foundation' | 'stock' | 'waste' | 'freecell' | 'reserve' | 'completed';

export interface Pile {
  id: string;
  type: PileType;
  index: number;
  cards: Card[];
}

export type SolitaireMove =
  | { type: 'move'; from: string; cardIndex: number; to: string }
  | { type: 'stock' };

export interface SolitaireState {
  gameId: SolitaireGameId;
  piles: Record<string, Pile>;
  pileOrder: {
    stock?: string;
    waste?: string;
    reserve?: string;
    freecells: string[];
    foundations: string[];
    completed: string[];
    tableau: string[];
  };
  stockPasses: number;
  won: boolean;
}

export interface SolitaireHint {
  move: SolitaireMove;
  priority: number; // higher is better
}

export interface SolitaireDefinition<TRules = unknown> {
  id: SolitaireGameId;
  tableauCount: number;
  deal(rng: SeededRng, rules: TRules): SolitaireState;
  canPickUp(state: SolitaireState, pileId: string, cardIndex: number, rules: TRules): boolean;
  canDrop(state: SolitaireState, fromPileId: string, cardIndex: number, toPileId: string, rules: TRules): boolean;
  canTapStock?(state: SolitaireState, rules: TRules): boolean;
  applyStockTap?(state: SolitaireState, rules: TRules): boolean;
  afterMove?(state: SolitaireState, rules: TRules): void;
  isWon(state: SolitaireState): boolean;
  canAutoFinish?(state: SolitaireState, rules: TRules): boolean;
  getAutoFinishMove?(state: SolitaireState, rules: TRules): SolitaireMove | null;
  getSafeAutoFoundationMove?(state: SolitaireState, rules: TRules): SolitaireMove | null;
}

export const SUITS: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];

export function getCardColor(suit: Suit): CardColor {
  return suit === 'hearts' || suit === 'diamonds' ? 'red' : 'black';
}

export function rankLabel(rank: number): string {
  switch (rank) {
    case 1:
      return 'A';
    case 11:
      return 'J';
    case 12:
      return 'Q';
    case 13:
      return 'K';
    default:
      return String(rank);
  }
}

export function suitSymbol(suit: Suit): string {
  switch (suit) {
    case 'spades':
      return '♠';
    case 'hearts':
      return '♥';
    case 'diamonds':
      return '♦';
    case 'clubs':
      return '♣';
  }
}

export function createDeck(deckIndex = 0, suits: Suit[] = SUITS): Card[] {
  const cards: Card[] = [];
  for (let sIdx = 0; sIdx < suits.length; sIdx++) {
    const suit = suits[sIdx];
    for (let rank = 1; rank <= 13; rank++) {
      cards.push({
        id: `d${deckIndex}-s${sIdx}-${suit}-${rank}`,
        suit,
        rank,
        faceUp: false,
        deck: deckIndex
      });
    }
  }
  return cards;
}
