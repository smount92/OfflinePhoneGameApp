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
  width: number;
  height: number;
  // -1 = water, 0 = neutral land, 1..N = nation id
  grid: Int8Array;
  landTotal: number;
  nations: TbNation[];
  buildings: TbBuilding[];
  waves: TbAttackWave[];
  missiles: TbMissile[];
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

// Smooth organic continent generator using multi-octave metaballs
export function createTerritoryBattle(act: number, mods: TbRunMods): TbBattleState {
  const width = 84;
  const height = 56;
  const grid = new Int8Array(width * height);
  grid.fill(-1);

  // Place 6-8 overlapping continent blobs so we always get a rich connected landmass with bays/peninsulas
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

  let landTotal = 0;
  for (let y = 2; y < height - 2; y++) {
    for (let x = 2; x < width - 2; x++) {
      let field = 0;
      for (const b of blobs) {
        const dx = (x - b.x) / b.rx;
        const dy = (y - b.y) / b.ry;
        const d2 = dx * dx + dy * dy;
        if (d2 < 1.35) field += 1 / (0.35 + d2);
      }
      // Subtle coastal noise
      const wave = Math.sin(x * 0.27 + act) * Math.cos(y * 0.31 - act) * 0.16;
      if (field + wave >= 1.38) {
        grid[y * width + x] = 0;
        landTotal++;
      }
    }
  }

  // Keep largest connected land component
  const visited = new Uint8Array(width * height);
  let bestComp: number[] = [];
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
      const dirs = [
        [1, 0], [-1, 0], [0, 1], [0, -1]
      ];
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
    if (comp.length > bestComp.length) bestComp = comp;
  }
  grid.fill(-1);
  for (const idx of bestComp) grid[idx] = 0;
  landTotal = bestComp.length;

  // Spawn 4..9 nations well-spaced across the landmass
  const nationCount = Math.min(NATION_PALETTE.length, 3 + act); // Act 1: 4 nations -> Act 6-8: 9 nations
  const spawns: { x: number; y: number }[] = [];
  const firstIdx = bestComp[Math.floor(Math.random() * bestComp.length)];
  spawns.push({ x: firstIdx % width, y: Math.floor(firstIdx / width) });

  for (let n = 1; n < nationCount; n++) {
    let bestPt = { x: width / 2, y: height / 2 };
    let bestMinD = -1;
    // Sample 160 candidate land cells
    for (let s = 0; s < 160; s++) {
      const idx = bestComp[Math.floor(Math.random() * bestComp.length)];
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
    width,
    height,
    grid,
    landTotal,
    nations,
    buildings,
    waves: [],
    missiles: [],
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
