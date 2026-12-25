export interface TbRelicDef {
  id: string;
  name: string;
  icon: string;
  color: string;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  desc: string;
  apply: (m: TbRunMods) => void;
}

export interface TbRunMods {
  attackPowerMult: number;
  defenseMult: number;
  growthMult: number;
  popCapMult: number;
  goldMult: number;
  waveSpeedMult: number;
  missilePowerMult: number;
  missileCdMult: number;
  buildingDiscount: number;
  plunderRate: number;
  empStunSec: number;
  startBonusTroops: number;
}

export type TbBuildingKind = 'city' | 'factory' | 'bunker';
export type TbMapStyle = 'continent' | 'archipelago' | 'twin-realms' | 'ring-world';

export const TB_MAP_STYLES: { id: TbMapStyle; label: string; icon: string; desc: string }[] = [
  { id: 'continent', label: 'Continent', icon: '🌍', desc: 'Classic connected supercontinent' },
  { id: 'archipelago', label: 'Archipelago', icon: '🏝', desc: 'Island chains & naval warfare' },
  { id: 'twin-realms', label: 'Twin Realms', icon: '⚔', desc: 'Two continents across a sea strait' },
  { id: 'ring-world', label: 'Ring World', icon: '⭕', desc: 'Giant atoll around an inland sea' }
];

export interface TbBuilding {
  id: number;
  x: number;
  y: number;
  owner: number; // nation id
  kind: TbBuildingKind;
}

export interface TbNation {
  id: number; // 1 = Player, 2..N = AI
  name: string;
  color: string;
  borderColor: string;
  troops: number;
  maxTroops: number;
  gold: number;
  tileCount: number;
  alive: boolean;
  isPlayer: boolean;
  centroidX: number;
  centroidY: number;
  stunTimer: number;
  aiThinkCd: number;
  aiMissileCd: number;
}

export interface TbAttackWave {
  id: number;
  attackerId: number;
  targetId: number; // 0 = neutral land, >0 = rival nation
  troopsLeft: number;
  speedAccum: number;
  frontier: number[]; // flat indices of attacker's border cells pushing into target
}

export interface TbMissile {
  id: number;
  ownerId: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  progress: number; // 0..1
  power: number;
  radius: number;
}

export interface TbNavalBoat {
  id: number;
  attackerId: number;
  targetId: number; // 0 = neutral, >0 = rival nation
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  progress: number; // 0..1
  troops: number;
  speed: number; // progress per second
}

export interface TbExplosion {
  x: number;
  y: number;
  r: number;
  maxR: number;
  life: number;
  color: string;
}

export interface TbBattleState {
  act: number;
  mapStyle: TbMapStyle;
  width: number;
  height: number;
  // -1 = water, 0 = neutral land, 1..N = nation id
  grid: Int8Array;
  landTotal: number;
  nations: TbNation[];
  buildings: TbBuilding[];
  waves: TbAttackWave[];
  missiles: TbMissile[];
  boats: TbNavalBoat[];
  explosions: TbExplosion[];
  mods: TbRunMods;
  elapsed: number;
  missileCd: number;
  nextId: number;
  status: 'playing' | 'won-act' | 'won-run' | 'lost';
}

export const MAX_TB_ACTS = 8;

export const TB_RELICS: TbRelicDef[] = [
  {
    id: 'blitz',
    name: 'Blitzkrieg Front',
    icon: '⚡',
    color: '#facc15',
    rarity: 'rare',
    desc: '+35% Attack Wave Speed & +20% Combat Power (Stacks)',
    apply: (m) => { m.waveSpeedMult *= 1.35; m.attackPowerMult *= 1.2; }
  },
  {
    id: 'industrial',
    name: 'Industrial Boom',
    icon: '🏭',
    color: '#fbbf24',
    rarity: 'common',
    desc: '+45% Gold income from all Territory & Factories (Stacks)',
    apply: (m) => { m.goldMult *= 1.45; }
  },
  {
    id: 'conscript',
    name: 'Mass Conscription',
    icon: '🪖',
    color: '#38bdf8',
    rarity: 'common',
    desc: '+30% Troop Growth Rate & +25% Max Army Cap (Stacks)',
    apply: (m) => { m.growthMult *= 1.3; m.popCapMult *= 1.25; }
  },
  {
    id: 'iron-curtain',
    name: 'Iron Curtain',
    icon: '🛡',
    color: '#94a3b8',
    rarity: 'rare',
    desc: '+45% Border Defense against enemy invasions (Stacks)',
    apply: (m) => { m.defenseMult *= 1.45; }
  },
  {
    id: 'warheads',
    name: 'Thermobaric Warheads',
    icon: '🚀',
    color: '#ef4444',
    rarity: 'epic',
    desc: 'Missiles burn +45% more troops & -25% Cooldown (Stacks)',
    apply: (m) => { m.missilePowerMult *= 1.45; m.missileCdMult *= 0.75; }
  },
  {
    id: 'plunder',
    name: 'War Profiteering',
    icon: '💰',
    color: '#22c55e',
    rarity: 'common',
    desc: 'Gain +2 Gold for every enemy tile captured (Stacks)',
    apply: (m) => { m.plunderRate += 2; }
  },
  {
    id: 'emp',
    name: 'EMP Payloads',
    icon: '🌩',
    color: '#a855f7',
    rarity: 'epic',
    desc: 'Missiles stun target nation troop growth for +5s (Stacks)',
    apply: (m) => { m.empStunSec += 5; }
  },
  {
    id: 'prefab',
    name: 'Prefab Logistics',
    icon: '🏗',
    color: '#2dd4bf',
    rarity: 'common',
    desc: '-20% Cost for Cities, Factories & Bunkers (Stacks)',
    apply: (m) => { m.buildingDiscount = Math.min(0.65, m.buildingDiscount + 0.2); }
  },
  {
    id: 'vanguard',
    name: 'Vanguard Reserve',
    icon: '👑',
    color: '#f43f5e',
    rarity: 'legendary',
    desc: 'Start every Act with +450 extra troops & +20% Attack Power (Stacks)',
    apply: (m) => { m.startBonusTroops += 450; m.attackPowerMult *= 1.2; }
  }
];

export function createInitialTbMods(): TbRunMods {
  return {
    attackPowerMult: 1,
    defenseMult: 1,
    growthMult: 1,
    popCapMult: 1,
    goldMult: 1,
    waveSpeedMult: 1,
    missilePowerMult: 1,
    missileCdMult: 1,
    buildingDiscount: 0,
    plunderRate: 0,
    empStunSec: 0,
    startBonusTroops: 0
  };
}

const NATION_PALETTE = [
  { name: 'You (Azure)', color: '#2563eb', border: '#93c5fd' },
  { name: 'Crimson', color: '#dc2626', border: '#fca5a5' },
  { name: 'Emerald', color: '#059669', border: '#6ee7b7' },
  { name: 'Amber', color: '#d97706', border: '#fde047' },
  { name: 'Violet', color: '#7c3aed', border: '#d8b4fe' },
  { name: 'Rose', color: '#e11d48', border: '#fda4af' },
  { name: 'Teal', color: '#0d9488', border: '#5eead4' },
  { name: 'Orange', color: '#ea580c', border: '#fdba74' },
  { name: 'Indigo', color: '#4f46e5', border: '#a5b4fc' }
];

export function getBuildingCost(kind: TbBuildingKind, mods: TbRunMods, isPlayer: boolean): number {
  const base = kind === 'city' ? 60 : kind === 'factory' ? 75 : 55;
  return isPlayer ? Math.max(20, Math.round(base * (1 - mods.buildingDiscount))) : base;
}

export function getMissileCost(mods: TbRunMods, isPlayer: boolean): number {
  return isPlayer ? Math.max(40, Math.round(90 * (1 - mods.buildingDiscount * 0.5))) : 110;
}

function generateTerrainGrid(
  width: number,
  height: number,
  act: number,
  mapStyle: TbMapStyle
): { grid: Int8Array; validLand: number[] } {
  const grid = new Int8Array(width * height);
  grid.fill(-1);

  if (mapStyle === 'archipelago') {
    // 7 distinct medium islands arranged across the ocean
    const centers = [
      { x: width * 0.2, y: height * 0.28, rx: 10.5, ry: 8.5 },
      { x: width * 0.5, y: height * 0.22, rx: 11.5, ry: 7.5 },
      { x: width * 0.8, y: height * 0.28, rx: 10.5, ry: 8.5 },
      { x: width * 0.18, y: height * 0.72, rx: 11, ry: 8.5 },
      { x: width * 0.5, y: height * 0.78, rx: 11.5, ry: 8 },
      { x: width * 0.82, y: height * 0.72, rx: 10.5, ry: 8.5 },
      { x: width * 0.5, y: height * 0.5, rx: 9.5, ry: 7.5 }
    ];
    for (const c of centers) {
      c.x += (Math.random() - 0.5) * 5;
      c.y += (Math.random() - 0.5) * 4;
      c.rx += (Math.random() - 0.5) * 2.2;
      c.ry += (Math.random() - 0.5) * 1.8;
    }
    for (let y = 2; y < height - 2; y++) {
      for (let x = 2; x < width - 2; x++) {
        let best = 0;
        for (const c of centers) {
          const dx = (x - c.x) / c.rx;
          const dy = (y - c.y) / c.ry;
          const val = 1 - (dx * dx + dy * dy);
          if (val > best) best = val;
        }
        const wave = Math.sin(x * 0.34 + act) * Math.cos(y * 0.36 - act) * 0.16;
        if (best + wave > 0.08) {
          grid[y * width + x] = 0;
        }
      }
    }
  } else if (mapStyle === 'twin-realms') {
    // Two large continents separated by a navigable central sea strait
    const blobs = [
      // West Realm
      { x: width * 0.23, y: height * 0.3, rx: 14, ry: 12 },
      { x: width * 0.21, y: height * 0.68, rx: 14.5, ry: 12 },
      { x: width * 0.28, y: height * 0.5, rx: 11.5, ry: 14 },
      // East Realm
      { x: width * 0.77, y: height * 0.3, rx: 14, ry: 12 },
      { x: width * 0.79, y: height * 0.68, rx: 14.5, ry: 12 },
      { x: width * 0.72, y: height * 0.5, rx: 11.5, ry: 14 }
    ];
    for (let y = 2; y < height - 2; y++) {
      const straitCenter = width / 2 + Math.sin(y * 0.14 + act) * 2.8;
      for (let x = 2; x < width - 2; x++) {
        if (Math.abs(x - straitCenter) < 4.8) continue; // Keep ocean channel open
        let field = 0;
        for (const b of blobs) {
          const dx = (x - b.x) / b.rx;
          const dy = (y - b.y) / b.ry;
          const d2 = dx * dx + dy * dy;
          if (d2 < 1.35) field += 1 / (0.35 + d2);
        }
        const wave = Math.sin(x * 0.29 + act) * Math.cos(y * 0.31 - act) * 0.15;
        if (field + wave >= 1.28) {
          grid[y * width + x] = 0;
        }
      }
    }
  } else if (mapStyle === 'ring-world') {
    // Giant elliptical ring continent surrounding an inland sea + small central citadel island
    const cx = width / 2;
    const cy = height / 2;
    for (let y = 2; y < height - 2; y++) {
      for (let x = 2; x < width - 2; x++) {
        const nx = (x - cx) / (width * 0.41);
        const ny = (y - cy) / (height * 0.41);
        const r = Math.hypot(nx, ny);
        const ang = Math.atan2(ny, nx);
        const wobble = Math.sin(ang * 5 + act) * 0.055 + Math.cos(ang * 3 - act) * 0.045;
        const onRing = r >= 0.48 + wobble && r <= 0.96 + wobble;
        const onCenterIsle = r <= 0.24 + wobble * 0.5;
        if (onRing || onCenterIsle) {
          grid[y * width + x] = 0;
        }
      }
    }
  } else {
    // Default 'continent': smooth organic connected continent using multi-octave metaballs
    const blobs: { x: number; y: number; rx: number; ry: number }[] = [];
    const blobCount = 7;
    for (let i = 0; i < blobCount; i++) {
      const ang = (Math.PI * 2 * i) / blobCount + Math.random() * 0.5;
      const dist = i === 0 ? 0 : 12 + Math.random() * 14;
      blobs.push({
        x: width / 2 + Math.cos(ang) * dist * 1.2,
        y: height / 2 + Math.sin(ang) * dist * 0.85,
        rx: 15 + Math.random() * 11,
        ry: 12 + Math.random() * 9
      });
    }

    for (let y = 2; y < height - 2; y++) {
      for (let x = 2; x < width - 2; x++) {
        let field = 0;
        for (const b of blobs) {
          const dx = (x - b.x) / b.rx;
          const dy = (y - b.y) / b.ry;
          const d2 = dx * dx + dy * dy;
          if (d2 < 1.35) field += 1 / (0.35 + d2);
        }
        const wave = Math.sin(x * 0.27 + act) * Math.cos(y * 0.31 - act) * 0.16;
        if (field + wave >= 1.38) {
          grid[y * width + x] = 0;
        }
      }
    }
  }

  // Connected-component filtering:
  // For 'continent', keep only the single largest landmass.
  // For multi-island / split maps, keep all substantial landmasses (>= 35 tiles).
  const visited = new Uint8Array(width * height);
  const comps: number[][] = [];
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] !== 0 || visited[i]) continue;
    const comp: number[] = [];
    const q: number[] = [i];
    visited[i] = 1;
    while (q.length > 0) {
      const cur = q.pop()!;
      comp.push(cur);
      const cx = cur % width;
      const cy = Math.floor(cur / width);
      for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const ni = ny * width + nx;
        if (grid[ni] === 0 && !visited[ni]) {
          visited[ni] = 1;
          q.push(ni);
        }
      }
    }
    comps.push(comp);
  }
  comps.sort((a, b) => b.length - a.length);

  grid.fill(-1);
  const validLand: number[] = [];
  if (mapStyle === 'continent') {
    const best = comps[0] ?? [];
    for (const idx of best) {
      grid[idx] = 0;
      validLand.push(idx);
    }
  } else {
    const kept = comps.filter((c) => c.length >= 35);
    const use = kept.length > 0 ? kept : comps.slice(0, 1);
    for (const c of use) {
      for (const idx of c) {
        grid[idx] = 0;
        validLand.push(idx);
      }
    }
  }

  return { grid, validLand };
}

// Smooth organic map generator supporting 4 archetypes (defaults to 'continent')
export function createTerritoryBattle(
  act: number,
  mods: TbRunMods,
  mapStyle: TbMapStyle = 'continent'
): TbBattleState {
  const width = 84;
  const height = 56;
  const { grid, validLand } = generateTerrainGrid(width, height, act, mapStyle);
  const landTotal = validLand.length;

  // Spawn 4..9 nations well-spaced across the landmass(es)
  const nationCount = Math.min(NATION_PALETTE.length, 3 + act); // Act 1: 4 nations -> Act 6-8: 9 nations
  const spawns: { x: number; y: number }[] = [];
  const firstIdx = validLand[Math.floor(Math.random() * validLand.length)];
  spawns.push({ x: firstIdx % width, y: Math.floor(firstIdx / width) });

  for (let n = 1; n < nationCount; n++) {
    let bestPt = { x: width / 2, y: height / 2 };
    let bestMinD = -1;
    // Sample 160 candidate land cells
    for (let s = 0; s < 160; s++) {
      const idx = validLand[Math.floor(Math.random() * validLand.length)];
      const x = idx % width;
      const y = Math.floor(idx / width);
      let minD = Infinity;
      for (const sp of spawns) {
        const d = Math.hypot(x - sp.x, y - sp.y);
        if (d < minD) minD = d;
      }
      if (minD > bestMinD) {
        bestMinD = minD;
        bestPt = { x, y };
      }
    }
    spawns.push(bestPt);
  }

  const nations: TbNation[] = [];
  const buildings: TbBuilding[] = [];
  let nextId = 1;

  for (let i = 0; i < nationCount; i++) {
    const id = i + 1;
    const isPlayer = id === 1;
    const pal = NATION_PALETTE[i];
    const sp = spawns[i];

    // Claim a 3-cell radius starting blob
    let tileCount = 0;
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        if (dx * dx + dy * dy > 10) continue;
        const nx = sp.x + dx;
        const ny = sp.y + dy;
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const ni = ny * width + nx;
        if (grid[ni] === 0) {
          grid[ni] = id;
          tileCount++;
        }
      }
    }

    // Starting capital city
    buildings.push({ id: nextId++, x: sp.x, y: sp.y, owner: id, kind: 'city' });

    const aiBonus = isPlayer ? 0 : (act - 1) * 95;
    const startTroops = (isPlayer ? 420 + mods.startBonusTroops : 380 + aiBonus);
    nations.push({
      id,
      name: pal.name,
      color: pal.color,
      borderColor: pal.border,
      troops: startTroops,
      maxTroops: 1200,
      gold: isPlayer ? 80 : 50 + act * 15,
      tileCount,
      alive: true,
      isPlayer,
      centroidX: sp.x,
      centroidY: sp.y,
      stunTimer: 0,
      aiThinkCd: 0.8 + Math.random() * 1.2,
      aiMissileCd: 16 + Math.random() * 12
    });
  }

  const battle: TbBattleState = {
    act,
    mapStyle,
    width,
    height,
    grid,
    landTotal,
    nations,
    buildings,
    waves: [],
    missiles: [],
    boats: [],
    explosions: [],
    mods,
    elapsed: 0,
    missileCd: 0,
    nextId,
    status: 'playing'
  };

  recomputeNationStats(battle);
  return battle;
}

export function recomputeNationStats(b: TbBattleState): void {
  const counts = new Int32Array(b.nations.length + 1);
  const sumX = new Float64Array(b.nations.length + 1);
  const sumY = new Float64Array(b.nations.length + 1);
  const cities = new Int32Array(b.nations.length + 1);

  for (let y = 0; y < b.height; y++) {
    for (let x = 0; x < b.width; x++) {
      const owner = b.grid[y * b.width + x];
      if (owner > 0) {
        counts[owner]++;
        sumX[owner] += x;
        sumY[owner] += y;
      }
    }
  }

  // Update building ownership to match tile beneath it
  for (const bld of b.buildings) {
    const owner = b.grid[bld.y * b.width + bld.x];
    if (owner > 0) bld.owner = owner;
    if (bld.kind === 'city' && bld.owner > 0) cities[bld.owner]++;
  }

  for (const n of b.nations) {
    n.tileCount = counts[n.id];
    n.alive = n.tileCount > 0;
    if (n.alive) {
      n.centroidX = sumX[n.id] / n.tileCount;
      n.centroidY = sumY[n.id] / n.tileCount;
      const capMult = n.isPlayer ? b.mods.popCapMult : 1 + (b.act - 1) * 0.12;
      n.maxTroops = Math.round((n.tileCount * 14 + cities[n.id] * 450 + 250) * capMult);
      if (n.troops > n.maxTroops) n.troops = n.maxTroops;
    } else {
      n.troops = 0;
    }
  }

  if (b.status === 'playing') {
    const player = b.nations[0];
    if (!player.alive) {
      b.status = 'lost';
      return;
    }
    const pct = player.tileCount / Math.max(1, b.landTotal);
    const anyEnemyAlive = b.nations.some((n) => !n.isPlayer && n.alive);
    if (!anyEnemyAlive || pct >= 0.72) {
      b.status = b.act >= MAX_TB_ACTS ? 'won-run' : 'won-act';
    }
  }
}

function getBorderFrontier(b: TbBattleState, attackerId: number, targetId: number): number[] {
  const out: number[] = [];
  const { width, height, grid } = b;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (grid[idx] !== attackerId) continue;
      if (
        (x > 0 && grid[idx - 1] === targetId) ||
        (x + 1 < width && grid[idx + 1] === targetId) ||
        (y > 0 && grid[idx - width] === targetId) ||
        (y + 1 < height && grid[idx + width] === targetId)
      ) {
        out.push(idx);
      }
    }
  }
  return out;
}

export function launchAttack(
  b: TbBattleState,
  attackerId: number,
  targetId: number,
  fraction: number
): boolean {
  if (b.status !== 'playing' || attackerId === targetId) return false;
  const atk = b.nations[attackerId - 1];
  if (!atk || !atk.alive || atk.troops < 15) return false;

  const frontier = getBorderFrontier(b, attackerId, targetId);
  if (frontier.length === 0) return false;

  const send = Math.floor(atk.troops * Math.min(0.95, Math.max(0.1, fraction)));
  if (send < 10) return false;
  atk.troops -= send;

  // Merge into an existing wave against the same target if one is active
  const existing = b.waves.find((w) => w.attackerId === attackerId && w.targetId === targetId);
  if (existing) {
    existing.troopsLeft += send;
    existing.frontier = frontier;
    return true;
  }

  b.waves.push({
    id: b.nextId++,
    attackerId,
    targetId,
    troopsLeft: send,
    speedAccum: 0,
    frontier
  });
  return true;
}

function isCoastalTile(b: TbBattleState, x: number, y: number): boolean {
  const { width, height, grid } = b;
  const idx = y * width + x;
  return (
    (x > 0 && grid[idx - 1] === -1) ||
    (x + 1 < width && grid[idx + 1] === -1) ||
    (y > 0 && grid[idx - width] === -1) ||
    (y + 1 < height && grid[idx + width] === -1)
  );
}

/** Launch a Naval / Sea Invasion across water when no land border is shared */
export function launchNavalInvasion(
  b: TbBattleState,
  attackerId: number,
  toX: number,
  toY: number,
  fraction: number
): boolean {
  if (b.status !== 'playing') return false;
  if (toX < 0 || toX >= b.width || toY < 0 || toY >= b.height) return false;

  const targetId = b.grid[toY * b.width + toX];
  if (targetId < 0 || targetId === attackerId) return false;

  const atk = b.nations[attackerId - 1];
  if (!atk || !atk.alive || atk.troops < 40) return false;

  // Find attacker's coastal tile closest to target
  let bestFromX = -1;
  let bestFromY = -1;
  let bestFromD = Infinity;
  const { width, height, grid } = b;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (grid[y * width + x] !== attackerId) continue;
      if (!isCoastalTile(b, x, y)) continue;
      const d = Math.hypot(x - toX, y - toY);
      if (d < bestFromD) {
        bestFromD = d;
        bestFromX = x;
        bestFromY = y;
      }
    }
  }
  if (bestFromX === -1) return false;

  // Snap landing point to nearest coastal tile of targetId within radius 12 of tapped point (or tapped tile itself)
  let landX = toX;
  let landY = toY;
  if (!isCoastalTile(b, toX, toY)) {
    let bestLandD = Infinity;
    for (let dy = -12; dy <= 12; dy++) {
      for (let dx = -12; dx <= 12; dx++) {
        const nx = toX + dx;
        const ny = toY + dy;
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        if (grid[ny * width + nx] !== targetId) continue;
        if (!isCoastalTile(b, nx, ny)) continue;
        const d = Math.hypot(nx - bestFromX, ny - bestFromY) + Math.hypot(dx, dy) * 0.45;
        if (d < bestLandD) {
          bestLandD = d;
          landX = nx;
          landY = ny;
        }
      }
    }
  }

  const send = Math.floor(atk.troops * Math.min(0.95, Math.max(0.15, fraction)));
  if (send < 30) return false;
  atk.troops -= send;

  const dist = Math.max(6, Math.hypot(landX - bestFromX, landY - bestFromY));
  b.boats.push({
    id: b.nextId++,
    attackerId,
    targetId,
    fromX: bestFromX,
    fromY: bestFromY,
    toX: landX,
    toY: landY,
    progress: 0,
    troops: send,
    speed: 13 / dist
  });
  return true;
}

export function buildOnTile(
  b: TbBattleState,
  ownerId: number,
  x: number,
  y: number,
  kind: TbBuildingKind
): boolean {
  if (x < 0 || x >= b.width || y < 0 || y >= b.height) return false;
  if (b.grid[y * b.width + x] !== ownerId) return false;
  // Don't stack buildings too close
  if (b.buildings.some((bl) => Math.hypot(bl.x - x, bl.y - y) < 4)) return false;

  const nat = b.nations[ownerId - 1];
  const cost = getBuildingCost(kind, b.mods, nat.isPlayer);
  if (nat.gold < cost) return false;

  nat.gold -= cost;
  b.buildings.push({ id: b.nextId++, x, y, owner: ownerId, kind });
  recomputeNationStats(b);
  return true;
}

export function launchMissile(b: TbBattleState, ownerId: number, toX: number, toY: number): boolean {
  if (b.status !== 'playing') return false;
  const nat = b.nations[ownerId - 1];
  if (!nat || !nat.alive) return false;
  if (nat.isPlayer && b.missileCd > 0) return false;

  const cost = getMissileCost(b.mods, nat.isPlayer);
  if (nat.gold < cost) return false;

  nat.gold -= cost;
  if (nat.isPlayer) b.missileCd = Math.max(3, 9 * b.mods.missileCdMult);

  b.missiles.push({
    id: b.nextId++,
    ownerId,
    fromX: nat.centroidX,
    fromY: nat.centroidY,
    toX,
    toY,
    progress: 0,
    power: nat.isPlayer ? 320 * b.mods.missilePowerMult : 220 + b.act * 25,
    radius: nat.isPlayer ? 4.5 + (b.mods.missilePowerMult - 1) * 2.5 : 4
  });
  return true;
}

function tileDefenseCost(b: TbBattleState, x: number, y: number, defenderId: number): number {
  if (defenderId === 0) return 5.5; // Neutral land is quick to grab
  const defNat = b.nations[defenderId - 1];
  const density = defNat && defNat.tileCount > 0 ? defNat.troops / defNat.tileCount : 0;
  let cost = 7 + density * 1.15;

  // Nearby defender bunkers boost defense!
  for (const bl of b.buildings) {
    if (bl.owner === defenderId && bl.kind === 'bunker' && Math.hypot(bl.x - x, bl.y - y) <= 7) {
      cost *= 1.55;
      break;
    }
  }
  if (defNat?.isPlayer) cost *= b.mods.defenseMult;
  return cost;
}

export function stepTerritoryBattle(b: TbBattleState, dt: number): {
  missileImpact: boolean;
  tilesChanged: boolean;
} {
  if (b.status !== 'playing') return { missileImpact: false, tilesChanged: false };
  b.elapsed += dt;
  if (b.missileCd > 0) b.missileCd = Math.max(0, b.missileCd - dt);

  let tilesChanged = false;
  let missileImpact = false;

  // 1. Real-time Troop Growth & Gold Income
  for (const n of b.nations) {
    if (!n.alive) continue;
    if (n.stunTimer > 0) n.stunTimer = Math.max(0, n.stunTimer - dt);

    const factories = b.buildings.filter((bl) => bl.owner === n.id && bl.kind === 'factory').length;
    const goldMult = n.isPlayer ? b.mods.goldMult : 1 + (b.act - 1) * 0.14;
    n.gold += (2.2 + n.tileCount * 0.045 + factories * 5.2) * goldMult * dt;

    if (n.stunTimer <= 0 && n.troops < n.maxTroops) {
      // Interest-style growth: sweet spot around 30%-70% cap (like Territorial.io!)
      const ratio = n.troops / Math.max(1, n.maxTroops);
      const interest = 1 + Math.sin(ratio * Math.PI) * 1.35;
      const gMult = n.isPlayer ? b.mods.growthMult : 0.92 + (b.act - 1) * 0.11;
      const rate = (16 + n.tileCount * 0.36) * interest * gMult;
      n.troops = Math.min(n.maxTroops, n.troops + rate * dt);
    }
  }

  // 2. Advance Live Front-Line Attack Waves
  const { width, height, grid } = b;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  for (let wi = b.waves.length - 1; wi >= 0; wi--) {
    const w = b.waves[wi];
    const atk = b.nations[w.attackerId - 1];
    if (!atk || !atk.alive || w.troopsLeft <= 1) {
      b.waves.splice(wi, 1);
      continue;
    }

    const speedMult = atk.isPlayer ? b.mods.waveSpeedMult : 1 + (b.act - 1) * 0.08;
    const tilesPerSec = (14 + Math.min(55, w.frontier.length * 0.85)) * speedMult;
    w.speedAccum += tilesPerSec * dt;

    let budget = Math.floor(w.speedAccum);
    w.speedAccum -= budget;

    if (budget > 0) {
      const nextFrontier: number[] = [];
      let capturedAny = false;

      // Shuffle frontier slightly for organic frontline feel
      while (budget > 0 && w.frontier.length > 0 && w.troopsLeft > 1) {
        const pickIdx = Math.floor(Math.random() * w.frontier.length);
        const src = w.frontier[pickIdx];
        const sx = src % width;
        const sy = Math.floor(src / width);

        // Find an adjacent target tile
        let targetTile = -1;
        const startD = Math.floor(Math.random() * 4);
        for (let k = 0; k < 4; k++) {
          const [dx, dy] = dirs[(startD + k) % 4];
          const nx = sx + dx;
          const ny = sy + dy;
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
          const ni = ny * width + nx;
          if (grid[ni] === w.targetId) {
            targetTile = ni;
            break;
          }
        }

        if (targetTile === -1) {
          // No longer on the target border
          w.frontier.splice(pickIdx, 1);
          continue;
        }

        const tx = targetTile % width;
        const ty = Math.floor(targetTile / width);
        const rawCost = tileDefenseCost(b, tx, ty, w.targetId);
        const effCost = rawCost / (atk.isPlayer ? b.mods.attackPowerMult : 1 + (b.act - 1) * 0.06);

        if (w.troopsLeft >= effCost) {
          w.troopsLeft -= effCost;
          grid[targetTile] = w.attackerId;
          nextFrontier.push(targetTile);
          capturedAny = true;
          tilesChanged = true;
          budget--;

          if (w.targetId > 0) {
            const def = b.nations[w.targetId - 1];
            if (def) def.troops = Math.max(0, def.troops - rawCost * 0.65);
            if (atk.isPlayer && b.mods.plunderRate > 0) atk.gold += b.mods.plunderRate;
          }
        } else {
          // Wave exhausted against defense
          if (w.targetId > 0) {
            const def = b.nations[w.targetId - 1];
            if (def) def.troops = Math.max(0, def.troops - w.troopsLeft * 0.6);
          }
          w.troopsLeft = 0;
          break;
        }
      }

      if (nextFrontier.length > 0) {
        w.frontier.push(...nextFrontier);
      }

      if (!capturedAny && w.frontier.length === 0) {
        // Return surviving troops to attacker!
        atk.troops = Math.min(atk.maxTroops, atk.troops + w.troopsLeft);
        b.waves.splice(wi, 1);
      }
    }
  }

  // 3. Advance Flying Missiles
  for (let i = b.missiles.length - 1; i >= 0; i--) {
    const m = b.missiles[i];
    m.progress += dt * 1.15;
    if (m.progress >= 1) {
      b.missiles.splice(i, 1);
      missileImpact = true;
      tilesChanged = true;
      const r2 = m.radius * m.radius;
      const hitNations = new Set<number>();

      for (let dy = -Math.ceil(m.radius); dy <= Math.ceil(m.radius); dy++) {
        for (let dx = -Math.ceil(m.radius); dx <= Math.ceil(m.radius); dx++) {
          if (dx * dx + dy * dy > r2) continue;
          const nx = Math.round(m.toX) + dx;
          const ny = Math.round(m.toY) + dy;
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
          const ni = ny * width + nx;
          const owner = grid[ni];
          if (owner > 0 && owner !== m.ownerId) {
            hitNations.add(owner);
            grid[ni] = 0; // Scorch to neutral!
          }
        }
      }

      // Destroy buildings in blast radius
      b.buildings = b.buildings.filter((bl) => bl.owner === m.ownerId || Math.hypot(bl.x - m.toX, bl.y - m.toY) > m.radius);

      for (const nid of hitNations) {
        const victim = b.nations[nid - 1];
        if (victim) {
          victim.troops = Math.max(0, victim.troops - m.power);
          if (m.ownerId === 1 && b.mods.empStunSec > 0) {
            victim.stunTimer = Math.max(victim.stunTimer, b.mods.empStunSec);
          }
        }
      }

      b.explosions.push({
        x: m.toX,
        y: m.toY,
        r: 1,
        maxR: m.radius * 1.35,
        life: 1,
        color: '#f97316'
      });
    }
  }

  // 3.5 Advance Naval Invasion Boats
  for (let i = b.boats.length - 1; i >= 0; i--) {
    const boat = b.boats[i];
    const atk = b.nations[boat.attackerId - 1];
    if (!atk || !atk.alive) {
      b.boats.splice(i, 1);
      continue;
    }
    const speedMult = atk.isPlayer ? b.mods.waveSpeedMult : 1 + (b.act - 1) * 0.06;
    boat.progress += boat.speed * speedMult * dt;
    if (boat.progress >= 1) {
      b.boats.splice(i, 1);
      const beachhead: number[] = [];
      let troopsLeft = boat.troops;
      const atkMult = atk.isPlayer ? b.mods.attackPowerMult : 1 + (b.act - 1) * 0.06;
      // Establish beachhead in a small coastal radius
      for (let r = 0; r <= 2 && troopsLeft > 1; r++) {
        for (let dy = -r; dy <= r && troopsLeft > 1; dy++) {
          for (let dx = -r; dx <= r && troopsLeft > 1; dx++) {
            if (dx * dx + dy * dy > r * r + 1) continue;
            const nx = boat.toX + dx;
            const ny = boat.toY + dy;
            if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
            const ni = ny * width + nx;
            const curOwner = grid[ni];
            if (curOwner < 0 || curOwner === boat.attackerId) continue;
            if (curOwner !== boat.targetId && curOwner !== 0) continue;

            const rawCost = tileDefenseCost(b, nx, ny, curOwner);
            const effCost = rawCost / atkMult;
            if (troopsLeft >= effCost) {
              troopsLeft -= effCost;
              grid[ni] = boat.attackerId;
              beachhead.push(ni);
              tilesChanged = true;
              if (curOwner > 0) {
                const def = b.nations[curOwner - 1];
                if (def) def.troops = Math.max(0, def.troops - rawCost * 0.65);
                if (atk.isPlayer && b.mods.plunderRate > 0) atk.gold += b.mods.plunderRate;
              }
            }
          }
        }
      }

      b.explosions.push({
        x: boat.toX,
        y: boat.toY,
        r: 0.8,
        maxR: 3.4,
        life: 1,
        color: '#38bdf8'
      });

      if (beachhead.length > 0 && troopsLeft > 5) {
        const existing = b.waves.find((w) => w.attackerId === boat.attackerId && w.targetId === boat.targetId);
        if (existing) {
          existing.troopsLeft += troopsLeft;
          existing.frontier.push(...beachhead);
        } else {
          b.waves.push({
            id: b.nextId++,
            attackerId: boat.attackerId,
            targetId: boat.targetId,
            troopsLeft,
            speedAccum: 0,
            frontier: beachhead
          });
        }
      } else if (troopsLeft > 0) {
        atk.troops = Math.min(atk.maxTroops, atk.troops + troopsLeft);
      }
    }
  }

  // 4. Explosions decay
  for (let i = b.explosions.length - 1; i >= 0; i--) {
    const ex = b.explosions[i];
    ex.r += (ex.maxR - ex.r) * 0.22;
    ex.life -= dt * 2.1;
    if (ex.life <= 0) b.explosions.splice(i, 1);
  }

  if (tilesChanged) recomputeNationStats(b);

  // 5. Real-time AI Decision Loop
  for (const n of b.nations) {
    if (n.isPlayer || !n.alive) continue;
    n.aiThinkCd -= dt;
    if (n.aiThinkCd <= 0) {
      n.aiThinkCd = Math.max(0.75, 2.2 - b.act * 0.14) + Math.random() * 0.9;

      // Build Cities/Factories when rich
      if (n.gold >= 80 && Math.random() < 0.45) {
        const cx = Math.round(n.centroidX);
        const cy = Math.round(n.centroidY);
        buildOnTile(b, n.id, cx, cy, Math.random() < 0.55 ? 'city' : 'factory');
      }

      // Prefer grabbing adjacent neutral land first!
      const neutralBorder = getBorderFrontier(b, n.id, 0);
      if (neutralBorder.length > 0 && n.troops > n.maxTroops * 0.25) {
        launchAttack(b, n.id, 0, 0.35);
      } else if (n.troops > n.maxTroops * 0.42) {
        // Find weakest adjacent rival nation
        let bestTarget = -1;
        let bestScore = -Infinity;
        for (const other of b.nations) {
          if (other.id === n.id || !other.alive) continue;
          const fr = getBorderFrontier(b, n.id, other.id);
          if (fr.length === 0) continue;
          const sc = (n.troops - other.troops * 0.85) + fr.length * 4;
          if (sc > bestScore) {
            bestScore = sc;
            bestTarget = other.id;
          }
        }
        if (bestTarget !== -1 && bestScore > -120) {
          launchAttack(b, n.id, bestTarget, 0.42);
        } else if (b.mapStyle !== 'continent' && n.troops > n.maxTroops * 0.55 && b.boats.filter((bt) => bt.attackerId === n.id).length === 0) {
          // On multi-island maps, AI can launch a naval invasion across water!
          let bestSeaTarget: { x: number; y: number } | null = null;
          let bestDist = Infinity;
          for (let s = 0; s < 28; s++) {
            const rx = Math.floor(Math.random() * width);
            const ry = Math.floor(Math.random() * height);
            const o = grid[ry * width + rx];
            if (o >= 0 && o !== n.id) {
              const d = Math.hypot(rx - n.centroidX, ry - n.centroidY);
              if (d < bestDist) {
                bestDist = d;
                bestSeaTarget = { x: rx, y: ry };
              }
            }
          }
          if (bestSeaTarget) {
            launchNavalInvasion(b, n.id, bestSeaTarget.x, bestSeaTarget.y, 0.38);
          }
        }
      }
    }

    // Later acts (Act 4+): AI can launch tactical missiles!
    if (b.act >= 4) {
      n.aiMissileCd -= dt;
      if (n.aiMissileCd <= 0 && n.gold >= 110) {
        n.aiMissileCd = 18 + Math.random() * 14;
        const player = b.nations[0];
        if (player.alive && player.tileCount > n.tileCount * 0.9) {
          launchMissile(b, n.id, player.centroidX, player.centroidY);
        }
      }
    }
  }

  return { missileImpact, tilesChanged };
}

export function drawTbRelics(count = 3): TbRelicDef[] {
  const pool = TB_RELICS.slice();
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}
