export type FactionId = 0 | 1 | 2 | 3 | 4 | 5; // 0 = neutral, 1 = player, 2..5 = AI

export type BuildingKind = 'none' | 'capital' | 'farm' | 'tower' | 'mine';

export interface HexCell {
  key: string;
  q: number;
  r: number;
  owner: FactionId;
  building: BuildingKind;
  unitTier: number; // 0 = none, 1..4 = Peasant/Spearman/Knight/Baron
  unitMoved: boolean;
}

export interface FactionState {
  id: FactionId;
  name: string;
  color: string;
  lightColor: string;
  gold: number;
  alive: boolean;
}

export interface DoctrineDef {
  id: string;
  name: string;
  icon: string;
  color: string;
  desc: string;
  apply: (mods: ImperialMods) => void;
}

export interface ImperialMods {
  moveBonus: number;
  startGoldBonus: number;
  capitalIncomeBonus: number;
  farmDiscount: number;
  farmIncomeBonus: number;
  towerDefBonus: number;
  unitDiscount: number;
  captureGold: number;
  vanguardUnits: number;
}

export interface HexGameState {
  realm: number;
  turn: number;
  cells: Record<string, HexCell>;
  factions: Record<number, FactionState>;
  activeFactionCount: number;
  mods: ImperialMods;
  status: 'playing' | 'won-realm' | 'won-campaign' | 'lost';
}

export const MAX_REALMS = 5;

export const UNIT_NAMES = ['', 'Peasant', 'Spearman', 'Knight', 'Baron'];
export const UNIT_ICONS = ['', '🪓', '🔱', '♞', '👑'];
export const UNIT_BASE_COST = [0, 10, 20, 30, 40];
export const UNIT_UPKEEP = [0, 2, 4, 6, 8];

export const FACTION_PRESETS: Record<number, { name: string; color: string; lightColor: string }> = {
  0: { name: 'Neutral', color: '#334155', lightColor: '#475569' },
  1: { name: 'Azure Crown', color: '#2563eb', lightColor: '#60a5fa' },
  2: { name: 'Crimson Legion', color: '#dc2626', lightColor: '#f87171' },
  3: { name: 'Emerald Pact', color: '#059669', lightColor: '#34d399' },
  4: { name: 'Amber Horde', color: '#d97706', lightColor: '#fbbf24' },
  5: { name: 'Violet Order', color: '#7c3aed', lightColor: '#c084fc' }
};

export const DOCTRINE_CATALOG: DoctrineDef[] = [
  {
    id: 'blitz',
    name: 'Blitzkrieg',
    icon: '⚡',
    color: '#facc15',
    desc: 'All units move & strike +1 hex further (Stacks)',
    apply: (m) => { m.moveBonus += 1; }
  },
  {
    id: 'treasury',
    name: 'Royal Treasury',
    icon: '💰',
    color: '#fbbf24',
    desc: '+$25 starting Gold & +3g/turn Capital income (Stacks)',
    apply: (m) => { m.startGoldBonus += 25; m.capitalIncomeBonus += 3; }
  },
  {
    id: 'agrarian',
    name: 'Agrarian Boom',
    icon: '🌾',
    color: '#22c55e',
    desc: 'Farms cost -$3 & produce +2 extra Gold/turn (Stacks)',
    apply: (m) => { m.farmDiscount += 3; m.farmIncomeBonus += 2; }
  },
  {
    id: 'citadel',
    name: 'Iron Citadels',
    icon: '🏰',
    color: '#94a3b8',
    desc: 'Watchtowers project +1 extra Defense Power (Stacks)',
    apply: (m) => { m.towerDefBonus += 1; }
  },
  {
    id: 'conscription',
    name: 'Conscription',
    icon: '⚔',
    color: '#38bdf8',
    desc: 'All units cost -$2 less to recruit (Stacks)',
    apply: (m) => { m.unitDiscount += 2; }
  },
  {
    id: 'spoils',
    name: 'Spoils of War',
    icon: '🔥',
    color: '#f97316',
    desc: 'Gain +$4 Gold immediately per enemy hex captured (Stacks)',
    apply: (m) => { m.captureGold += 4; }
  },
  {
    id: 'vanguard',
    name: 'Royal Vanguard',
    icon: '♞',
    color: '#a855f7',
    desc: 'Start every Realm with a free Lv.2 Spearman (Stacks)',
    apply: (m) => { m.vanguardUnits += 1; }
  }
];

export function createInitialImperialMods(): ImperialMods {
  return {
    moveBonus: 0,
    startGoldBonus: 0,
    capitalIncomeBonus: 0,
    farmDiscount: 0,
    farmIncomeBonus: 0,
    towerDefBonus: 0,
    unitDiscount: 0,
    captureGold: 0,
    vanguardUnits: 0
  };
}

export function hexKey(q: number, r: number): string {
  return `${q},${r}`;
}

const AXIAL_DIRS: [number, number][] = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1]
];

export function getNeighbors(cells: Record<string, HexCell>, cell: HexCell): HexCell[] {
  const out: HexCell[] = [];
  for (const [dq, dr] of AXIAL_DIRS) {
    const n = cells[hexKey(cell.q + dq, cell.r + dr)];
    if (n) out.push(n);
  }
  return out;
}

export function hexDistance(a: { q: number; r: number }, b: { q: number; r: number }): number {
  return (Math.abs(a.q - b.q) + Math.abs(a.q + a.r - b.q - b.r) + Math.abs(a.r - b.r)) / 2;
}

export function getUnitCost(tier: number, mods: ImperialMods, isPlayer: boolean): number {
  const base = UNIT_BASE_COST[tier] ?? 10;
  return Math.max(5, base - (isPlayer ? mods.unitDiscount : 0));
}

export function getFarmCost(mods: ImperialMods, isPlayer: boolean): number {
  return Math.max(5, 12 - (isPlayer ? mods.farmDiscount : 0));
}

export function getHexDefense(state: HexGameState, cell: HexCell): number {
  if (cell.owner === 0) return 0;
  const towerBonus = cell.owner === 1 ? state.mods.towerDefBonus : 0;
  let def = cell.unitTier;
  if (cell.building === 'capital') def = Math.max(def, 2);
  if (cell.building === 'tower') def = Math.max(def, 2 + towerBonus);

  for (const n of getNeighbors(state.cells, cell)) {
    if (n.owner !== cell.owner) continue;
    def = Math.max(def, n.unitTier);
    if (n.building === 'capital') def = Math.max(def, 2);
    if (n.building === 'tower') def = Math.max(def, 2 + towerBonus);
  }
  return def;
}

export function computeFactionIncome(state: HexGameState, factionId: FactionId): {
  gross: number;
  upkeep: number;
  net: number;
  hexCount: number;
} {
  let gross = 0;
  let upkeep = 0;
  let hexCount = 0;
  const isPlayer = factionId === 1;
  for (const cell of Object.values(state.cells)) {
    if (cell.owner !== factionId) continue;
    hexCount++;
    gross += 1;
    if (cell.building === 'capital') gross += 3 + (isPlayer ? state.mods.capitalIncomeBonus : 0);
    if (cell.building === 'farm') gross += 4 + (isPlayer ? state.mods.farmIncomeBonus : 0);
    if (cell.building === 'mine') gross += 6;
    if (cell.unitTier > 0) upkeep += UNIT_UPKEEP[cell.unitTier];
  }
  return { gross, upkeep, net: gross - upkeep, hexCount };
}

export function createRealmMap(realm: number, mods: ImperialMods): HexGameState {
  const radius = realm >= 4 ? 5 : 4;
  const factionCount = Math.min(5, 3 + Math.floor((realm + 1) / 2)); // 4 on R1-2, 5 on R3-5
  const cells: Record<string, HexCell> = {};

  // Build organic island shape
  for (let q = -radius; q <= radius; q++) {
    for (let r = -radius; r <= radius; r++) {
      const dist = hexDistance({ q: 0, r: 0 }, { q, r });
      if (dist > radius) continue;
      // Carve a few coastal coves on outer ring for visual interest
      if (dist === radius && Math.random() < 0.24) continue;
      const key = hexKey(q, r);
      cells[key] = {
        key,
        q,
        r,
        owner: 0,
        building: 'none',
        unitTier: 0,
        unitMoved: false
      };
    }
  }

  // Ensure connectivity by keeping largest connected component
  const allList = Object.values(cells);
  const visited = new Set<string>();
  let bestComp: HexCell[] = [];
  for (const c of allList) {
    if (visited.has(c.key)) continue;
    const comp: HexCell[] = [];
    const queue = [c];
    visited.add(c.key);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      comp.push(cur);
      for (const n of getNeighbors(cells, cur)) {
        if (!visited.has(n.key)) {
          visited.add(n.key);
          queue.push(n);
        }
      }
    }
    if (comp.length > bestComp.length) bestComp = comp;
  }
  const keepSet = new Set(bestComp.map((c) => c.key));
  for (const k of Object.keys(cells)) {
    if (!keepSet.has(k)) delete cells[k];
  }

  // Pick well-spaced starting capitals along the perimeter
  const land = Object.values(cells);
  const outer = land.filter((c) => hexDistance({ q: 0, r: 0 }, c) >= radius - 1);
  const capitals: HexCell[] = [];
  const firstCap = outer[Math.floor(Math.random() * outer.length)] ?? land[0];
  capitals.push(firstCap);

  for (let f = 2; f <= factionCount; f++) {
    let bestCell = land[0];
    let bestMinDist = -1;
    for (const c of land) {
      const minD = Math.min(...capitals.map((cap) => hexDistance(c, cap)));
      if (minD > bestMinDist) {
        bestMinDist = minD;
        bestCell = c;
      }
    }
    capitals.push(bestCell);
  }

  const factions: Record<number, FactionState> = {};
  for (let f = 1; f <= factionCount; f++) {
    const preset = FACTION_PRESETS[f];
    const startGold = f === 1 ? 26 + mods.startGoldBonus : 22 + realm * 5;
    factions[f] = {
      id: f as FactionId,
      name: preset.name,
      color: preset.color,
      lightColor: preset.lightColor,
      gold: startGold,
      alive: true
    };
    const cap = capitals[f - 1];
    cap.owner = f as FactionId;
    cap.building = 'capital';

    // Give each faction 2 adjacent starting hexes
    const nbrs = getNeighbors(cells, cap).filter((n) => n.owner === 0);
    for (let i = 0; i < Math.min(2, nbrs.length); i++) {
      nbrs[i].owner = f as FactionId;
    }

    // Apply player Vanguard doctrine (free Lv.2 Spearmen!)
    if (f === 1 && mods.vanguardUnits > 0) {
      let placed = 0;
      for (const n of nbrs) {
        if (placed >= mods.vanguardUnits) break;
        if (n.owner === 1 && n.unitTier === 0) {
          n.unitTier = 2;
          placed++;
        }
      }
    }
  }

  // Place 4-6 Gold Mines on neutral interior hexes
  const neutralInterior = land.filter((c) => c.owner === 0 && hexDistance({ q: 0, r: 0 }, c) <= radius - 1);
  for (let i = 0; i < Math.min(5, neutralInterior.length); i++) {
    const idx = Math.floor(Math.random() * neutralInterior.length);
    const chosen = neutralInterior.splice(idx, 1)[0];
    chosen.building = 'mine';
  }

  return {
    realm,
    turn: 1,
    cells,
    factions,
    activeFactionCount: factionCount,
    mods,
    status: 'playing'
  };
}

export function getReachableHexes(state: HexGameState, from: HexCell): Set<string> {
  const result = new Set<string>();
  if (from.owner === 0 || from.unitTier <= 0 || from.unitMoved) return result;
  const maxSteps = 2 + (from.owner === 1 ? state.mods.moveBonus : 0);

  // BFS through friendly territory; can step 1 hex into enemy/neutral if power > defense
  const visited = new Map<string, number>();
  const queue: { cell: HexCell; dist: number }[] = [{ cell: from, dist: 0 }];
  visited.set(from.key, 0);

  while (queue.length > 0) {
    const { cell, dist } = queue.shift()!;
    if (dist >= maxSteps) continue;

    for (const n of getNeighbors(state.cells, cell)) {
      if (n.key === from.key) continue;
      if (n.owner === from.owner) {
        // Friendly hex: can move onto empty/farm/mine/capital or merge if combined tier <= 4
        const canLand =
          n.building !== 'tower' &&
          (n.unitTier === 0 || n.unitTier + from.unitTier <= 4);
        if (canLand) result.add(n.key);
        if (!visited.has(n.key) || visited.get(n.key)! > dist + 1) {
          visited.set(n.key, dist + 1);
          queue.push({ cell: n, dist: dist + 1 });
        }
      } else {
        // Neutral or enemy hex: can attack if unitTier > defense (or Baron Lv4 vs anything <= 3)
        const def = getHexDefense(state, n);
        if (from.unitTier > def || (from.unitTier === 4 && def < 4)) {
          result.add(n.key);
        }
      }
    }
  }
  return result;
}

export function moveUnit(state: HexGameState, fromKey: string, toKey: string): boolean {
  const from = state.cells[fromKey];
  const to = state.cells[toKey];
  if (!from || !to) return false;
  const reachable = getReachableHexes(state, from);
  if (!reachable.has(toKey)) return false;

  const mover = from.owner;
  const tier = from.unitTier;
  from.unitTier = 0;
  from.unitMoved = false;

  if (to.owner === mover) {
    // Move or Merge!
    to.unitTier = Math.min(4, to.unitTier + tier);
    to.unitMoved = true;
  } else {
    // Conquer!
    const wasEnemy = to.owner !== 0;
    to.owner = mover;
    if (to.building === 'tower' || to.building === 'capital') {
      to.building = 'none';
    }
    to.unitTier = tier;
    to.unitMoved = true;
    if (wasEnemy && mover === 1 && state.mods.captureGold > 0) {
      state.factions[1].gold += state.mods.captureGold;
    }
  }

  checkFactionStatus(state);
  return true;
}

export function recruitUnitOnHex(state: HexGameState, factionId: FactionId, targetKey: string, tier: number): boolean {
  const cell = state.cells[targetKey];
  const fac = state.factions[factionId];
  if (!cell || !fac || cell.owner !== factionId) return false;
  if (cell.building === 'tower') return false;
  if (cell.unitTier + tier > 4) return false;

  const cost = getUnitCost(tier, state.mods, factionId === 1);
  if (fac.gold < cost) return false;

  fac.gold -= cost;
  cell.unitTier += tier;
  cell.unitMoved = false;
  return true;
}

export function buildStructureOnHex(
  state: HexGameState,
  factionId: FactionId,
  targetKey: string,
  kind: 'farm' | 'tower'
): boolean {
  const cell = state.cells[targetKey];
  const fac = state.factions[factionId];
  if (!cell || !fac || cell.owner !== factionId) return false;
  if (cell.building !== 'none' || cell.unitTier > 0) return false;

  const cost = kind === 'farm' ? getFarmCost(state.mods, factionId === 1) : 15;
  if (fac.gold < cost) return false;

  fac.gold -= cost;
  cell.building = kind;
  return true;
}

export function checkFactionStatus(state: HexGameState): void {
  const counts: Record<number, number> = {};
  let totalLand = 0;
  for (const cell of Object.values(state.cells)) {
    totalLand++;
    if (cell.owner > 0) counts[cell.owner] = (counts[cell.owner] ?? 0) + 1;
  }

  for (let f = 1; f <= state.activeFactionCount; f++) {
    const cnt = counts[f] ?? 0;
    state.factions[f].alive = cnt > 0;
    // Relocate capital if lost but faction still has land
    if (cnt > 0) {
      const hasCap = Object.values(state.cells).some((c) => c.owner === f && c.building === 'capital');
      if (!hasCap) {
        const fallback = Object.values(state.cells).find((c) => c.owner === f && c.building === 'none');
        if (fallback) fallback.building = 'capital';
      }
    }
  }

  if (!state.factions[1].alive) {
    state.status = 'lost';
    return;
  }

  const playerPct = (counts[1] ?? 0) / Math.max(1, totalLand);
  const anyEnemyAlive = Object.values(state.factions).some((f) => f.id > 1 && f.alive);
  if (!anyEnemyAlive || playerPct >= 0.72) {
    state.status = state.realm >= MAX_REALMS ? 'won-campaign' : 'won-realm';
  }
}

function applyTurnEconomyAndSupply(state: HexGameState, factionId: FactionId): void {
  const fac = state.factions[factionId];
  if (!fac || !fac.alive) return;

  // Starve completely isolated 1-hex units (encirclement mechanic!)
  for (const c of Object.values(state.cells)) {
    if (c.owner === factionId && c.unitTier > 0) {
      const hasFriendlyNeighbor = getNeighbors(state.cells, c).some((n) => n.owner === factionId);
      if (!hasFriendlyNeighbor && c.building !== 'capital') {
        c.unitTier = 0; // Cut off from supply!
      }
    }
  }

  const inc = computeFactionIncome(state, factionId);
  fac.gold += inc.net;
  if (fac.gold < 0) {
    // Bankrupt: disband most expensive units until solvent
    fac.gold = 0;
    const units = Object.values(state.cells)
      .filter((c) => c.owner === factionId && c.unitTier > 0)
      .sort((a, b) => b.unitTier - a.unitTier);
    for (const u of units) {
      u.unitTier = 0;
      if (computeFactionIncome(state, factionId).net >= 0) break;
    }
  }

  // Refresh movement
  for (const c of Object.values(state.cells)) {
    if (c.owner === factionId) c.unitMoved = false;
  }
}

function runAiFactionTurn(state: HexGameState, factionId: FactionId): void {
  const fac = state.factions[factionId];
  if (!fac || !fac.alive) return;
  applyTurnEconomyAndSupply(state, factionId);

  const ownHexes = () => Object.values(state.cells).filter((c) => c.owner === factionId);
  const borderHexes = () =>
    ownHexes().filter((c) => getNeighbors(state.cells, c).some((n) => n.owner !== factionId));

  // 1. Build a Farm on safe interior if rich enough
  const inc = computeFactionIncome(state, factionId);
  if (fac.gold >= 14 && inc.net < 8) {
    const safe = ownHexes().find((c) => c.building === 'none' && c.unitTier === 0);
    if (safe) buildStructureOnHex(state, factionId, safe.key, 'farm');
  }

  // 2. Recruit units on border hexes if affordable and income supports upkeep
  let recruits = 0;
  while (recruits < 2 && fac.gold >= 10) {
    const curInc = computeFactionIncome(state, factionId);
    const tier = fac.gold >= 24 && curInc.net >= 4 ? 2 : 1;
    if (curInc.net < UNIT_UPKEEP[tier] - 1 && fac.gold < 26) break;
    const spot = borderHexes().find((c) => c.building !== 'tower' && c.unitTier + tier <= 3);
    if (!spot) break;
    if (!recruitUnitOnHex(state, factionId, spot.key, tier)) break;
    recruits++;
  }

  // 3. Move & Attack with all units
  const movers = ownHexes().filter((c) => c.unitTier > 0 && !c.unitMoved);
  for (const u of movers) {
    if (u.owner !== factionId || u.unitTier <= 0) continue;
    const reach = [...getReachableHexes(state, u)].map((k) => state.cells[k]);
    if (reach.length === 0) continue;

    // Score targets: mines > enemy capitals > enemy farms > enemy hexes > neutral hexes
    let bestTarget: HexCell | null = null;
    let bestScore = -999;
    for (const t of reach) {
      let sc = 0;
      if (t.owner !== factionId) {
        sc += t.owner === 0 ? 15 : 26;
        if (t.building === 'mine') sc += 30;
        if (t.building === 'capital') sc += 35;
        if (t.building === 'farm') sc += 18;
        if (t.unitTier > 0) sc += t.unitTier * 10;
      } else {
        // Move closer to nearest non-friendly hex
        const onBorder = getNeighbors(state.cells, t).some((n) => n.owner !== factionId);
        sc += onBorder ? 6 : 1;
      }
      sc += Math.random() * 4;
      if (sc > bestScore) {
        bestScore = sc;
        bestTarget = t;
      }
    }
    if (bestTarget && bestScore > 2) {
      moveUnit(state, u.key, bestTarget.key);
      if (state.status !== 'playing') return;
    }
  }
}

export function endPlayerTurn(state: HexGameState): void {
  if (state.status !== 'playing') return;
  for (let f = 2; f <= state.activeFactionCount; f++) {
    runAiFactionTurn(state, f as FactionId);
    if (state.status !== 'playing') return;
  }
  state.turn++;
  applyTurnEconomyAndSupply(state, 1);
  checkFactionStatus(state);
}

export function drawDoctrines(count = 3): DoctrineDef[] {
  const pool = DOCTRINE_CATALOG.slice();
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}
