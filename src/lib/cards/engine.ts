import { SeededRng, RNG_VERSION } from '../core/rng';
import type { GameRulesMap, SolitaireGameId } from '../core/types';
import { SOLITAIRE_DEFINITIONS } from './games';
import type {
  Card,
  SolitaireDefinition,
  SolitaireHint,
  SolitaireMove,
  SolitaireState
} from './types';

export function getSolitaireDefinition<K extends SolitaireGameId>(
  gameId: K
): SolitaireDefinition<GameRulesMap[K]> {
  return SOLITAIRE_DEFINITIONS[gameId] as SolitaireDefinition<GameRulesMap[K]>;
}

export function createInitialSolitaireState<K extends SolitaireGameId>(
  gameId: K,
  seed: number,
  rules: GameRulesMap[K],
  rngVersion = RNG_VERSION
): SolitaireState {
  const def = getSolitaireDefinition(gameId);
  const rng = new SeededRng(seed, rngVersion);
  const state = def.deal(rng, rules);
  state.won = def.isWon(state);
  return state;
}

export function cloneState(state: SolitaireState): SolitaireState {
  return structuredClone(state);
}

export function applySolitaireMove<K extends SolitaireGameId>(
  state: SolitaireState,
  move: SolitaireMove,
  rules: GameRulesMap[K]
): boolean {
  const def = getSolitaireDefinition(state.gameId as K);

  if (move.type === 'stock') {
    if (!def.applyStockTap) return false;
    const ok = def.applyStockTap(state, rules);
    if (!ok) return false;
    def.afterMove?.(state, rules);
    state.won = def.isWon(state);
    return true;
  }

  const fromPile = state.piles[move.from];
  const toPile = state.piles[move.to];
  if (!fromPile || !toPile || move.from === move.to) return false;
  if (move.cardIndex < 0 || move.cardIndex >= fromPile.cards.length) return false;

  if (!def.canPickUp(state, move.from, move.cardIndex, rules)) return false;
  if (!def.canDrop(state, move.from, move.cardIndex, move.to, rules)) return false;

  const moving = fromPile.cards.splice(move.cardIndex);
  toPile.cards.push(...moving);

  // Auto-flip newly exposed top tableau card
  if (fromPile.type === 'tableau' && fromPile.cards.length > 0) {
    const newTop = fromPile.cards[fromPile.cards.length - 1];
    if (!newTop.faceUp) {
      newTop.faceUp = true;
    }
  }

  def.afterMove?.(state, rules);
  state.won = def.isWon(state);
  return true;
}

export function replaySolitaire<K extends SolitaireGameId>(
  gameId: K,
  seed: number,
  rules: GameRulesMap[K],
  moves: SolitaireMove[],
  moveIndex: number,
  rngVersion = RNG_VERSION
): SolitaireState {
  const state = createInitialSolitaireState(gameId, seed, rules, rngVersion);
  const limit = Math.max(0, Math.min(moveIndex, moves.length));
  for (let i = 0; i < limit; i++) {
    applySolitaireMove(state, moves[i], rules);
  }
  return state;
}

/**
 * Computes ranked legal destinations for a specific card/stack.
 * Priority per GDD:
 * 1. Foundations
 * 2. Move that continues a suit on tableau
 * 3. Non-empty tableau move
 * 4. Empty tableau / FreeCell
 */
export function getLegalDestinations<K extends SolitaireGameId>(
  state: SolitaireState,
  fromPileId: string,
  cardIndex: number,
  rules: GameRulesMap[K]
): { pileId: string; priority: number }[] {
  const def = getSolitaireDefinition(state.gameId as K);
  const fromPile = state.piles[fromPileId];
  if (!fromPile || !def.canPickUp(state, fromPileId, cardIndex, rules)) return [];

  const movingCard: Card = fromPile.cards[cardIndex];
  const results: { pileId: string; priority: number }[] = [];

  for (const toPileId of Object.keys(state.piles)) {
    if (toPileId === fromPileId) continue;
    const toPile = state.piles[toPileId];
    if (toPile.type === 'stock' || toPile.type === 'waste' || toPile.type === 'reserve' || toPile.type === 'completed') {
      continue;
    }
    if (!def.canDrop(state, fromPileId, cardIndex, toPileId, rules)) continue;

    let priority = 10;
    if (toPile.type === 'foundation') {
      priority = 100;
    } else if (toPile.type === 'tableau') {
      if (toPile.cards.length > 0) {
        const targetTop = toPile.cards[toPile.cards.length - 1];
        if (targetTop.suit === movingCard.suit) {
          priority = 70; // continues a suit
        } else {
          priority = 50; // other non-empty tableau
        }
      } else {
        // Avoid pointless base-card move from empty-bottom tableau to another empty tableau
        if (fromPile.type === 'tableau' && cardIndex === 0) {
          priority = 5;
        } else {
          priority = 30;
        }
      }
    } else if (toPile.type === 'freecell') {
      priority = 15;
    }

    results.push({ pileId: toPileId, priority });
  }

  results.sort((a, b) => b.priority - a.priority);
  return results;
}

/**
 * Returns all legal non-trivial moves on the board for the Hint button (no look-ahead).
 */
export function getAllHints<K extends SolitaireGameId>(
  state: SolitaireState,
  rules: GameRulesMap[K]
): SolitaireHint[] {
  const def = getSolitaireDefinition(state.gameId as K);
  const hints: SolitaireHint[] = [];

  for (const pileId of Object.keys(state.piles)) {
    const pile = state.piles[pileId];
    if (pile.type === 'foundation' || pile.type === 'stock' || pile.type === 'reserve' || pile.type === 'completed') {
      continue;
    }
    for (let i = 0; i < pile.cards.length; i++) {
      if (!pile.cards[i].faceUp) continue;
      if (!def.canPickUp(state, pileId, i, rules)) continue;
      const dests = getLegalDestinations(state, pileId, i, rules);
      for (const dest of dests) {
        // Skip clearly redundant moves in hints (like moving base card to another empty column)
        if (dest.priority <= 5) continue;
        // Skip splitting an already-valid same-suit run just to put it on another non-foundation pile
        if (
          pile.type === 'tableau' &&
          i > 0 &&
          pile.cards[i - 1].faceUp &&
          state.piles[dest.pileId].type === 'tableau'
        ) {
          const prev = pile.cards[i - 1];
          const curr = pile.cards[i];
          const targetPile = state.piles[dest.pileId];
          if (
            targetPile.cards.length > 0 &&
            prev.rank === curr.rank + 1 &&
            prev.suit === curr.suit &&
            targetPile.cards[targetPile.cards.length - 1].suit !== curr.suit
          ) {
            continue;
          }
        }
        hints.push({
          move: { type: 'move', from: pileId, cardIndex: i, to: dest.pileId },
          priority: dest.priority
        });
      }
    }
  }

  if (def.canTapStock && def.canTapStock(state, rules)) {
    hints.push({ move: { type: 'stock' }, priority: 1 });
  }

  hints.sort((a, b) => b.priority - a.priority);
  return hints;
}

export function canAutoFinishSolitaire<K extends SolitaireGameId>(
  state: SolitaireState,
  rules: GameRulesMap[K]
): boolean {
  if (state.won) return false;
  const def = getSolitaireDefinition(state.gameId as K);
  return def.canAutoFinish ? def.canAutoFinish(state, rules) : false;
}

export function getNextAutoFinishMove<K extends SolitaireGameId>(
  state: SolitaireState,
  rules: GameRulesMap[K]
): SolitaireMove | null {
  if (state.won) return null;
  const def = getSolitaireDefinition(state.gameId as K);
  return def.getAutoFinishMove ? def.getAutoFinishMove(state, rules) : null;
}

export function getSafeAutoFoundationMove<K extends SolitaireGameId>(
  state: SolitaireState,
  rules: GameRulesMap[K]
): SolitaireMove | null {
  if (state.won) return null;
  const def = getSolitaireDefinition(state.gameId as K);
  return def.getSafeAutoFoundationMove ? def.getSafeAutoFoundationMove(state, rules) : null;
}
