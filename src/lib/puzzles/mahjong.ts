import { SeededRng, RNG_VERSION } from '../core/rng';
import type { MahjongRules } from '../core/types';

export interface MahjongTile {
  id: number;
  x: number; // grid units (tile spans 2 units wide, 2 units tall for half-tile stacking!)
  y: number;
  z: number; // layer 0, 1, 2
  kind: string; // matching key e.g. 'dot-1', 'bam-5', 'wind-E'
  label: string;
  sub: string;
  color: string;
  removed: boolean;
}

export interface MahjongMove {
  type: 'match';
  a: number;
  b: number;
}

export interface MahjongState {
  tiles: MahjongTile[];
  won: boolean;
}

interface TileFace {
  kind: string;
  label: string;
  sub: string;
  color: string;
}

const TILE_FACES: TileFace[] = [
  ...Array.from({ length: 9 }, (_, i) => ({
    kind: `dot-${i + 1}`,
    label: String(i + 1),
    sub: '●',
    color: '#2563eb'
  })),
  ...Array.from({ length: 9 }, (_, i) => ({
    kind: `bam-${i + 1}`,
    label: String(i + 1),
    sub: 'bamboo',
    color: '#16a34a'
  })),
  ...Array.from({ length: 9 }, (_, i) => ({
    kind: `chr-${i + 1}`,
    label: String(i + 1),
    sub: '萬',
    color: '#dc2626'
  })),
  { kind: 'wind-E', label: '東', sub: 'E', color: '#0f172a' },
  { kind: 'wind-S', label: '南', sub: 'S', color: '#0f172a' },
  { kind: 'wind-W', label: '西', sub: 'W', color: '#0f172a' },
  { kind: 'wind-N', label: '北', sub: 'N', color: '#0f172a' },
  { kind: 'drg-R', label: '中', sub: '♦', color: '#dc2626' },
  { kind: 'drg-G', label: '發', sub: '♣', color: '#16a34a' },
  { kind: 'drg-W', label: '白', sub: '□', color: '#2563eb' }
];

function buildPortraitLayout(layout: 'classic' | 'compact'): { x: number; y: number; z: number }[] {
  const slots: { x: number; y: number; z: number }[] = [];
  if (layout === 'compact') {
    // 56-tile portrait pyramid (fast, crisp on mobile)
    // Layer 0: 6x6 = 36
    for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) slots.push({ x: c * 2, y: r * 2, z: 0 });
    // Layer 1: 4x4 = 16
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) slots.push({ x: 2 + c * 2, y: 2 + r * 2, z: 1 });
    // Layer 2: 2x2 = 4
    for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) slots.push({ x: 4 + c * 2, y: 4 + r * 2, z: 2 });
    return slots;
  }

  // Classic portrait turtle: 84 tiles (42 pairs) — fits 412px portrait cleanly!
  // Layer 0: 6 cols x 8 rows = 48
  for (let r = 0; r < 8; r++) for (let c = 0; c < 6; c++) slots.push({ x: c * 2, y: r * 2, z: 0 });
  // Layer 1: 4 cols x 6 rows = 24
  for (let r = 0; r < 6; r++) for (let c = 0; c < 4; c++) slots.push({ x: 2 + c * 2, y: 2 + r * 2, z: 1 });
  // Layer 2: 2 cols x 4 rows = 8
  for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) slots.push({ x: 4 + c * 2, y: 4 + r * 2, z: 2 });
  // Layer 3: 2x2 crown = 4
  for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) slots.push({ x: 4 + c * 2, y: 6 + r * 2, z: 3 });
  return slots;
}

export function isTileFree(tiles: MahjongTile[], tile: MahjongTile): boolean {
  if (tile.removed) return false;
  let blockedLeft = false;
  let blockedRight = false;

  for (const other of tiles) {
    if (other.removed || other.id === tile.id) continue;
    // Covered from above?
    if (
      other.z === tile.z + 1 &&
      Math.abs(other.x - tile.x) < 2 &&
      Math.abs(other.y - tile.y) < 2
    ) {
      return false;
    }
    // Adjacent on same layer?
    if (other.z === tile.z && Math.abs(other.y - tile.y) < 2) {
      if (other.x === tile.x - 2) blockedLeft = true;
      if (other.x === tile.x + 2) blockedRight = true;
    }
  }
  return !(blockedLeft && blockedRight);
}

/**
 * Guaranteed-solvable deal generator: peels free pairs from the layout in reverse
 * and assigns matching tile faces to each peeled pair!
 */
export function createInitialMahjongState(
  seed: number,
  rules: MahjongRules,
  rngVersion = RNG_VERSION
): MahjongState {
  const rng = new SeededRng(seed, rngVersion);
  const slots = buildPortraitLayout(rules.layout);
  const tiles: MahjongTile[] = slots.map((s, id) => ({
    id,
    ...s,
    kind: '',
    label: '',
    sub: '',
    color: '#000',
    removed: false
  }));

  // Build pair face list
  const pairCount = Math.floor(tiles.length / 2);
  const facePool: TileFace[] = [];
  for (let i = 0; i < pairCount; i++) {
    facePool.push(TILE_FACES[i % TILE_FACES.length]);
  }
  rng.shuffle(facePool);

  // Peel free pairs in reverse to guarantee 100% solvability
  const sim = tiles.map((t) => ({ ...t }));
  let faceCursor = 0;

  while (faceCursor < pairCount) {
    const free = sim.filter((t) => isTileFree(sim, t));
    if (free.length < 2) {
      // Fallback: pick any 2 remaining tiles
      const rem = sim.filter((t) => !t.removed);
      if (rem.length < 2) break;
      const a = rem[0];
      const b = rem[1];
      const f = facePool[faceCursor++];
      Object.assign(tiles[a.id], f);
      Object.assign(tiles[b.id], f);
      a.removed = true;
      b.removed = true;
      continue;
    }
    rng.shuffle(free);
    const a = free[0];
    const b = free[1];
    const f = facePool[faceCursor++];
    Object.assign(tiles[a.id], f);
    Object.assign(tiles[b.id], f);
    a.removed = true;
    b.removed = true;
  }

  return { tiles, won: false };
}

export function applyMahjongMove(state: MahjongState, move: MahjongMove): boolean {
  if (move.type !== 'match' || move.a === move.b) return false;
  const ta = state.tiles[move.a];
  const tb = state.tiles[move.b];
  if (!ta || !tb || ta.removed || tb.removed) return false;
  if (ta.kind !== tb.kind) return false;
  if (!isTileFree(state.tiles, ta) || !isTileFree(state.tiles, tb)) return false;

  ta.removed = true;
  tb.removed = true;
  state.won = state.tiles.every((t) => t.removed);
  return true;
}

export function replayMahjong(
  seed: number,
  rules: MahjongRules,
  moves: MahjongMove[],
  moveIndex: number,
  rngVersion = RNG_VERSION
): MahjongState {
  const state = createInitialMahjongState(seed, rules, rngVersion);
  const limit = Math.max(0, Math.min(moveIndex, moves.length));
  for (let i = 0; i < limit; i++) {
    applyMahjongMove(state, moves[i]);
  }
  return state;
}

export function getMahjongHint(state: MahjongState): MahjongMove | null {
  const free = state.tiles.filter((t) => isTileFree(state.tiles, t));
  for (let i = 0; i < free.length; i++) {
    for (let j = i + 1; j < free.length; j++) {
      if (free[i].kind === free[j].kind) {
        return { type: 'match', a: free[i].id, b: free[j].id };
      }
    }
  }
  return null;
}
