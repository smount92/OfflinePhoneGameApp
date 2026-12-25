// Beltline Micro — Pure TypeScript Factory Automation Engine (no Svelte imports)

export const GRID_COLS = 14;
export const GRID_ROWS = 10;
export const STORAGE_KEY = 'pocket-beltline-v1';

export type Dir = 'N' | 'E' | 'S' | 'W';

export type OreType = 'iron_ore' | 'copper_ore' | 'coal' | 'silicon_ore';

export type ItemId =
  | 'iron_ore'
  | 'copper_ore'
  | 'coal'
  | 'silicon_ore'
  | 'iron_plate'
  | 'copper_plate'
  | 'silicon_wafer'
  | 'iron_gear'
  | 'copper_wire'
  | 'green_circuit'
  | 'microchip'
  | 'rocket_core';

export type MachineType = 'miner' | 'belt' | 'splitter' | 'smelter' | 'assembler';
export type ToolType = MachineType | 'bulldoze';

export type RecipeId =
  | 'iron_gear'
  | 'copper_wire'
  | 'green_circuit'
  | 'microchip'
  | 'rocket_core';

export type TechId =
  | 'expressBelts'
  | 'turboDrills'
  | 'electricFurnaces'
  | 'roboticArms'
  | 'marketLogistics'
  | 'offlineDrones';

export interface ItemDef {
  id: ItemId;
  name: string;
  short: string;
  color: string;
  accent: string;
  value: number;
  shape: 'ore' | 'plate' | 'gear' | 'wire' | 'circuit' | 'chip' | 'rocket';
}

export interface RecipeDef {
  id: RecipeId;
  name: string;
  inputs: Partial<Record<ItemId, number>>;
  output: ItemId;
  outputCount: number;
  craftTime: number;
  summary: string;
}

export interface TechUpgradeDef {
  id: TechId;
  name: string;
  icon: string;
  description: string;
  baseCost: number;
  costScale: number;
  maxLevel: number;
  bonusPerLevel: number; // e.g., 0.35 for +35%
}

export interface MilestoneDef {
  id: string;
  index: number;
  title: string;
  itemId: ItemId;
  target: number;
  reward: number;
  isFinal?: boolean;
}

export interface MovingItem {
  id: ItemId;
  progress: number; // 0..1 across the tile
  fromDir: Dir; // edge it entered from
  outDir?: Dir; // chosen exit direction (for splitters)
}

export interface Machine {
  type: MachineType;
  dir: Dir;
  // Belt & Splitter moving item
  item?: MovingItem | null;
  // Splitter toggle: false -> try left first, true -> try right first
  splitToggle?: boolean;
  // Miner / Smelter / Assembler work timer (0..1 normalized progress)
  workProgress: number;
  // Smelter active ore & input count
  smeltOre?: OreType | null;
  smeltInputCount?: number;
  fuelTimer?: number; // Coal boost remaining seconds
  // Assembler recipe & per-ingredient input buffer
  recipeId?: RecipeId;
  inputs?: Partial<Record<ItemId, number>>;
  // Output queue for miner, smelter, assembler
  outputQueue: ItemId[];
  // Visual active pulse
  active: boolean;
}

export interface GridCell {
  x: number;
  y: number;
  ore: OreType | null;
  isHub: boolean;
  machine: Machine | null;
}

export interface DeliveryEvent {
  time: number;
  itemId: ItemId;
  credits: number;
}

export interface FactoryState {
  cols: number;
  rows: number;
  grid: GridCell[][];
  credits: number;
  totalCreditsEarned: number;
  delivered: Record<ItemId, number>;
  totalDelivered: number;
  completedMilestones: string[];
  rocketLaunched: boolean;
  tech: Record<TechId, number>;
  simTime: number;
  tickCount: number;
  recentDeliveries: DeliveryEvent[];
  lastSavedAt: number;
  lastCreditsPerMin: number;
  lastItemsPerMin: number;
}

export interface StepEvents {
  deliveredCount: number;
  creditsGained: number;
  milestonesCompleted: MilestoneDef[];
  rocketLaunchedNow: boolean;
}

export interface OfflineReport {
  elapsedSec: number;
  creditsEarned: number;
  estimatedItems: number;
}

export interface ActionResult {
  ok: boolean;
  reason?: string;
  refund?: number;
  cost?: number;
}

export const DIR_ORDER: Dir[] = ['N', 'E', 'S', 'W'];

export const DIR_VEC: Record<Dir, { dx: number; dy: number }> = {
  N: { dx: 0, dy: -1 },
  E: { dx: 1, dy: 0 },
  S: { dx: 0, dy: 1 },
  W: { dx: -1, dy: 0 }
};

export function rotateDir(dir: Dir, cw = true): Dir {
  const idx = DIR_ORDER.indexOf(dir);
  return DIR_ORDER[(idx + (cw ? 1 : 3)) % 4];
}

export function oppositeDir(dir: Dir): Dir {
  const idx = DIR_ORDER.indexOf(dir);
  return DIR_ORDER[(idx + 2) % 4];
}

export function leftDir(dir: Dir): Dir {
  return rotateDir(dir, false);
}

export function rightDir(dir: Dir): Dir {
  return rotateDir(dir, true);
}

export const MACHINE_COSTS: Record<MachineType, number> = {
  belt: 5,
  miner: 25,
  splitter: 30,
  smelter: 40,
  assembler: 65
};

export const MACHINE_META: Record<
  MachineType,
  { name: string; short: string; icon: string; color: string; hint: string }
> = {
  miner: {
    name: 'Miner',
    short: 'Miner',
    icon: '⛏',
    color: '#38bdf8',
    hint: 'Place on ore patch (Fe/Cu/C/Si)'
  },
  belt: {
    name: 'Belt',
    short: 'Belt',
    icon: '➔',
    color: '#f59e0b',
    hint: 'Tap or drag to auto-route belts'
  },
  splitter: {
    name: 'Splitter',
    short: 'Split',
    icon: '🔀',
    color: '#a855f7',
    hint: 'Splits input alternating Left & Right'
  },
  smelter: {
    name: 'Smelter',
    short: 'Smelt',
    icon: '🔥',
    color: '#f97316',
    hint: 'Smelts Fe, Cu & Si (+Coal boosts speed)'
  },
  assembler: {
    name: 'Assembler',
    short: 'Asm',
    icon: '⚙',
    color: '#06b6d4',
    hint: 'Tap placed Assembler to pick recipe'
  }
};

export const ITEMS: Record<ItemId, ItemDef> = {
  iron_ore: {
    id: 'iron_ore',
    name: 'Iron Ore',
    short: 'Fe',
    color: '#94a3b8',
    accent: '#cbd5e1',
    value: 2,
    shape: 'ore'
  },
  copper_ore: {
    id: 'copper_ore',
    name: 'Copper Ore',
    short: 'Cu',
    color: '#ea580c',
    accent: '#fdba74',
    value: 2,
    shape: 'ore'
  },
  coal: {
    id: 'coal',
    name: 'Coal',
    short: 'C',
    color: '#475569',
    accent: '#fb923c',
    value: 4,
    shape: 'ore'
  },
  silicon_ore: {
    id: 'silicon_ore',
    name: 'Silicon',
    short: 'Si',
    color: '#8b5cf6',
    accent: '#ddd6fe',
    value: 4,
    shape: 'ore'
  },
  iron_plate: {
    id: 'iron_plate',
    name: 'Iron Plate',
    short: 'FeP',
    color: '#e2e8f0',
    accent: '#f8fafc',
    value: 6,
    shape: 'plate'
  },
  copper_plate: {
    id: 'copper_plate',
    name: 'Copper Plate',
    short: 'CuP',
    color: '#fb923c',
    accent: '#fed7aa',
    value: 6,
    shape: 'plate'
  },
  silicon_wafer: {
    id: 'silicon_wafer',
    name: 'Silicon Wafer',
    short: 'SiW',
    color: '#6366f1',
    accent: '#c7d2fe',
    value: 14,
    shape: 'plate'
  },
  iron_gear: {
    id: 'iron_gear',
    name: 'Iron Gear',
    short: 'Gear',
    color: '#fbbf24',
    accent: '#fef08a',
    value: 12,
    shape: 'gear'
  },
  copper_wire: {
    id: 'copper_wire',
    name: 'Copper Wire',
    short: 'Wire',
    color: '#f97316',
    accent: '#fde047',
    value: 6,
    shape: 'wire'
  },
  green_circuit: {
    id: 'green_circuit',
    name: 'Green Circuit',
    short: 'Circ',
    color: '#22c55e',
    accent: '#bbf7d0',
    value: 32,
    shape: 'circuit'
  },
  microchip: {
    id: 'microchip',
    name: 'Microchip',
    short: 'Chip',
    color: '#06b6d4',
    accent: '#cffafe',
    value: 85,
    shape: 'chip'
  },
  rocket_core: {
    id: 'rocket_core',
    name: 'Rocket Core',
    short: 'Core',
    color: '#f43f5e',
    accent: '#fde047',
    value: 260,
    shape: 'rocket'
  }
};

export const SMELT_MAP: Record<Exclude<OreType, 'coal'>, { output: ItemId; time: number }> = {
  iron_ore: { output: 'iron_plate', time: 1.5 },
  copper_ore: { output: 'copper_plate', time: 1.5 },
  silicon_ore: { output: 'silicon_wafer', time: 1.9 }
};

export const RECIPE_ORDER: RecipeId[] = [
  'iron_gear',
  'copper_wire',
  'green_circuit',
  'microchip',
  'rocket_core'
];

export const RECIPES: Record<RecipeId, RecipeDef> = {
  iron_gear: {
    id: 'iron_gear',
    name: 'Iron Gear',
    inputs: { iron_plate: 2 },
    output: 'iron_gear',
    outputCount: 1,
    craftTime: 1.7,
    summary: '2 Fe Plate → 1 Gear ($12)'
  },
  copper_wire: {
    id: 'copper_wire',
    name: 'Copper Wire',
    inputs: { copper_plate: 1 },
    output: 'copper_wire',
    outputCount: 2,
    craftTime: 1.3,
    summary: '1 Cu Plate → 2 Wire ($6 ea)'
  },
  green_circuit: {
    id: 'green_circuit',
    name: 'Green Circuit',
    inputs: { iron_plate: 1, copper_wire: 1 },
    output: 'green_circuit',
    outputCount: 1,
    craftTime: 2.0,
    summary: '1 Fe Plate + 1 Wire → 1 Circuit ($32)'
  },
  microchip: {
    id: 'microchip',
    name: 'Microchip',
    inputs: { green_circuit: 1, silicon_wafer: 1 },
    output: 'microchip',
    outputCount: 1,
    craftTime: 2.6,
    summary: '1 Circuit + 1 Si Wafer → 1 Chip ($85)'
  },
  rocket_core: {
    id: 'rocket_core',
    name: 'Rocket Core',
    inputs: { iron_gear: 1, microchip: 1 },
    output: 'rocket_core',
    outputCount: 1,
    craftTime: 3.2,
    summary: '1 Gear + 1 Chip → 1 Rocket Core ($260)'
  }
};

export const TECH_UPGRADES: TechUpgradeDef[] = [
  {
    id: 'expressBelts',
    name: 'Express Belts',
    icon: '⚡',
    description: '+35% conveyor & splitter speed per level',
    baseCost: 80,
    costScale: 1.75,
    maxLevel: 8,
    bonusPerLevel: 0.35
  },
  {
    id: 'turboDrills',
    name: 'Turbo Drills',
    icon: '⛏',
    description: '+35% miner extraction speed per level',
    baseCost: 90,
    costScale: 1.75,
    maxLevel: 8,
    bonusPerLevel: 0.35
  },
  {
    id: 'electricFurnaces',
    name: 'Electric Furnaces',
    icon: '🔥',
    description: '+35% smelter processing speed per level',
    baseCost: 110,
    costScale: 1.8,
    maxLevel: 8,
    bonusPerLevel: 0.35
  },
  {
    id: 'roboticArms',
    name: 'Robotic Arms',
    icon: '🦾',
    description: '+35% assembler crafting speed per level',
    baseCost: 140,
    costScale: 1.85,
    maxLevel: 8,
    bonusPerLevel: 0.35
  },
  {
    id: 'marketLogistics',
    name: 'Market Logistics',
    icon: '💰',
    description: '+25% item sell value at Launch Hub',
    baseCost: 160,
    costScale: 1.9,
    maxLevel: 8,
    bonusPerLevel: 0.25
  },
  {
    id: 'offlineDrones',
    name: 'Offline Drones',
    icon: '🛸',
    description: '+25% offline production efficiency per level',
    baseCost: 120,
    costScale: 1.8,
    maxLevel: 6,
    bonusPerLevel: 0.25
  }
];

export const MILESTONES: MilestoneDef[] = [
  {
    id: 'm1_iron_plates',
    index: 1,
    title: 'First Smelt',
    itemId: 'iron_plate',
    target: 20,
    reward: 120
  },
  {
    id: 'm2_copper_wire',
    index: 2,
    title: 'Copper Conduit',
    itemId: 'copper_wire',
    target: 25,
    reward: 180
  },
  {
    id: 'm3_iron_gears',
    index: 3,
    title: 'Gearworks',
    itemId: 'iron_gear',
    target: 25,
    reward: 260
  },
  {
    id: 'm4_green_circuits',
    index: 4,
    title: 'Logic Gates',
    itemId: 'green_circuit',
    target: 30,
    reward: 450
  },
  {
    id: 'm5_silicon_wafers',
    index: 5,
    title: 'Silicon Valley',
    itemId: 'silicon_wafer',
    target: 25,
    reward: 600
  },
  {
    id: 'm6_microchips',
    index: 6,
    title: 'Micro-Architecture',
    itemId: 'microchip',
    target: 25,
    reward: 1200
  },
  {
    id: 'm7_rocket_stage',
    index: 7,
    title: 'Ignition Sequence',
    itemId: 'rocket_core',
    target: 10,
    reward: 2200
  },
  {
    id: 'm8_orbital_launch',
    index: 8,
    title: 'Orbital Rocket Launch!',
    itemId: 'rocket_core',
    target: 20,
    reward: 5000,
    isFinal: true
  }
];

// Deterministic ore map on 14x10 grid around central 2x2 Launch Hub at (6..7, 4..5)
const ORE_PATCHES: Array<{ x: number; y: number; ore: OreType }> = [
  // Iron Ore — NW primary + SW secondary
  { x: 1, y: 1, ore: 'iron_ore' },
  { x: 2, y: 1, ore: 'iron_ore' },
  { x: 1, y: 2, ore: 'iron_ore' },
  { x: 2, y: 2, ore: 'iron_ore' },
  { x: 2, y: 3, ore: 'iron_ore' },
  { x: 3, y: 7, ore: 'iron_ore' },
  { x: 4, y: 7, ore: 'iron_ore' },
  { x: 4, y: 8, ore: 'iron_ore' },

  // Copper Ore — NE primary + SE secondary
  { x: 11, y: 1, ore: 'copper_ore' },
  { x: 12, y: 1, ore: 'copper_ore' },
  { x: 11, y: 2, ore: 'copper_ore' },
  { x: 12, y: 2, ore: 'copper_ore' },
  { x: 11, y: 3, ore: 'copper_ore' },
  { x: 9, y: 7, ore: 'copper_ore' },
  { x: 10, y: 7, ore: 'copper_ore' },

  // Coal — West & North-center
  { x: 0, y: 4, ore: 'coal' },
  { x: 0, y: 5, ore: 'coal' },
  { x: 1, y: 5, ore: 'coal' },
  { x: 6, y: 0, ore: 'coal' },
  { x: 7, y: 0, ore: 'coal' },

  // Silicon — SE & SW corners
  { x: 11, y: 8, ore: 'silicon_ore' },
  { x: 12, y: 8, ore: 'silicon_ore' },
  { x: 12, y: 7, ore: 'silicon_ore' },
  { x: 1, y: 8, ore: 'silicon_ore' },
  { x: 2, y: 8, ore: 'silicon_ore' }
];

const HUB_COORDS = new Set(['6,4', '7,4', '6,5', '7,5']);

function emptyDelivered(): Record<ItemId, number> {
  return {
    iron_ore: 0,
    copper_ore: 0,
    coal: 0,
    silicon_ore: 0,
    iron_plate: 0,
    copper_plate: 0,
    silicon_wafer: 0,
    iron_gear: 0,
    copper_wire: 0,
    green_circuit: 0,
    microchip: 0,
    rocket_core: 0
  };
}

function emptyTech(): Record<TechId, number> {
  return {
    expressBelts: 0,
    turboDrills: 0,
    electricFurnaces: 0,
    roboticArms: 0,
    marketLogistics: 0,
    offlineDrones: 0
  };
}

export function createInitialFactory(): FactoryState {
  const oreMap = new Map<string, OreType>();
  for (const p of ORE_PATCHES) {
    oreMap.set(`${p.x},${p.y}`, p.ore);
  }

  const grid: GridCell[][] = [];
  for (let y = 0; y < GRID_ROWS; y++) {
    const row: GridCell[] = [];
    for (let x = 0; x < GRID_COLS; x++) {
      const key = `${x},${y}`;
      row.push({
        x,
        y,
        ore: oreMap.get(key) ?? null,
        isHub: HUB_COORDS.has(key),
        machine: null
      });
    }
    grid.push(row);
  }

  return {
    cols: GRID_COLS,
    rows: GRID_ROWS,
    grid,
    credits: 200,
    totalCreditsEarned: 0,
    delivered: emptyDelivered(),
    totalDelivered: 0,
    completedMilestones: [],
    rocketLaunched: false,
    tech: emptyTech(),
    simTime: 0,
    tickCount: 0,
    recentDeliveries: [],
    lastSavedAt: Date.now(),
    lastCreditsPerMin: 0,
    lastItemsPerMin: 0
  };
}

export function inBounds(factory: FactoryState, x: number, y: number): boolean {
  return x >= 0 && x < factory.cols && y >= 0 && y < factory.rows;
}

export function getTechCost(factory: FactoryState, techId: TechId): number {
  const def = TECH_UPGRADES.find((t) => t.id === techId);
  if (!def) return Infinity;
  const lvl = factory.tech[techId] ?? 0;
  return Math.round(def.baseCost * Math.pow(def.costScale, lvl));
}

export function getItemSellValue(factory: FactoryState, itemId: ItemId): number {
  const base = ITEMS[itemId].value;
  const mult = 1 + (factory.tech.marketLogistics ?? 0) * 0.25;
  return Math.round(base * mult);
}

export function placeMachine(
  factory: FactoryState,
  x: number,
  y: number,
  type: MachineType,
  dir: Dir,
  recipeId: RecipeId = 'iron_gear'
): ActionResult {
  if (!inBounds(factory, x, y)) {
    return { ok: false, reason: 'Out of bounds' };
  }
  const cell = factory.grid[y][x];
  if (cell.isHub) {
    return { ok: false, reason: 'Cannot build on Launch Hub' };
  }
  if (type === 'miner' && !cell.ore) {
    return { ok: false, reason: 'Miner must be placed on an ore deposit' };
  }

  const existing = cell.machine;
  // If placing the same belt/machine with a new direction, re-orient for free!
  if (existing && existing.type === type) {
    if (existing.dir !== dir) {
      existing.dir = dir;
      return { ok: true, cost: 0 };
    }
    return { ok: false, reason: 'Already placed' };
  }

  const refund = existing ? MACHINE_COSTS[existing.type] : 0;
  const cost = MACHINE_COSTS[type];
  const netCost = cost - refund;
  if (factory.credits < netCost) {
    return { ok: false, reason: `Need $${cost} credits` };
  }

  factory.credits -= netCost;
  cell.machine = {
    type,
    dir,
    item: null,
    splitToggle: false,
    workProgress: 0,
    smeltOre: null,
    smeltInputCount: 0,
    fuelTimer: 0,
    recipeId: type === 'assembler' ? recipeId : undefined,
    inputs: type === 'assembler' ? {} : undefined,
    outputQueue: [],
    active: false
  };

  return { ok: true, cost: netCost, refund };
}

export function removeMachine(factory: FactoryState, x: number, y: number): ActionResult {
  if (!inBounds(factory, x, y)) {
    return { ok: false, reason: 'Out of bounds' };
  }
  const cell = factory.grid[y][x];
  if (cell.isHub) {
    return { ok: false, reason: 'Cannot demolish Launch Hub' };
  }
  if (!cell.machine) {
    return { ok: false, reason: 'Empty tile' };
  }
  const refund = MACHINE_COSTS[cell.machine.type];
  factory.credits += refund;
  cell.machine = null;
  return { ok: true, refund };
}

export function rotateMachine(factory: FactoryState, x: number, y: number, cw = true): ActionResult {
  if (!inBounds(factory, x, y)) return { ok: false, reason: 'Out of bounds' };
  const cell = factory.grid[y][x];
  if (!cell.machine) return { ok: false, reason: 'No machine' };
  cell.machine.dir = rotateDir(cell.machine.dir, cw);
  return { ok: true };
}

export function setAssemblerRecipe(
  factory: FactoryState,
  x: number,
  y: number,
  recipeId: RecipeId
): RecipeDef | null {
  if (!inBounds(factory, x, y)) return null;
  const m = factory.grid[y][x].machine;
  if (!m || m.type !== 'assembler') return null;
  const nextRecipe = RECIPES[recipeId];
  if (!nextRecipe) return null;
  if (m.recipeId !== recipeId) {
    m.recipeId = recipeId;
    m.workProgress = 0;
    // Keep only inputs still needed by the new recipe
    const kept: Partial<Record<ItemId, number>> = {};
    if (m.inputs) {
      for (const k of Object.keys(nextRecipe.inputs) as ItemId[]) {
        if (m.inputs[k]) kept[k] = m.inputs[k];
      }
    }
    m.inputs = kept;
  }
  return nextRecipe;
}

export function cycleAssemblerRecipe(factory: FactoryState, x: number, y: number): RecipeDef | null {
  if (!inBounds(factory, x, y)) return null;
  const m = factory.grid[y][x].machine;
  if (!m || m.type !== 'assembler') return null;
  const current = m.recipeId ?? 'iron_gear';
  const nextIdx = (RECIPE_ORDER.indexOf(current) + 1) % RECIPE_ORDER.length;
  const nextId = RECIPE_ORDER[nextIdx];
  return setAssemblerRecipe(factory, x, y, nextId);
}

export function buyTechUpgrade(factory: FactoryState, techId: TechId): ActionResult {
  const def = TECH_UPGRADES.find((t) => t.id === techId);
  if (!def) return { ok: false, reason: 'Unknown tech' };
  const lvl = factory.tech[techId] ?? 0;
  if (lvl >= def.maxLevel) return { ok: false, reason: 'Max level reached' };
  const cost = getTechCost(factory, techId);
  if (factory.credits < cost) return { ok: false, reason: `Need $${cost}` };
  factory.credits -= cost;
  factory.tech[techId] = lvl + 1;
  return { ok: true, cost };
}

/**
 * Attempt to insert an item into cell (tx, ty) arriving from direction `fromDir` (the side of the target tile it enters).
 */
function canAcceptItem(cell: GridCell, itemId: ItemId, fromDir: Dir): boolean {
  if (cell.isHub) return true;
  const m = cell.machine;
  if (!m) return false;

  switch (m.type) {
    case 'belt':
      return !m.item;
    case 'splitter':
      // Don't accept items entering from its left/right output edges to prevent loops
      if (fromDir === leftDir(m.dir) || fromDir === rightDir(m.dir)) return false;
      return !m.item;
    case 'miner':
      return false;
    case 'smelter': {
      if (itemId === 'coal') {
        return (m.fuelTimer ?? 0) < 30;
      }
      if (itemId !== 'iron_ore' && itemId !== 'copper_ore' && itemId !== 'silicon_ore') {
        return false;
      }
      const count = m.smeltInputCount ?? 0;
      if (count >= 4) return false;
      if (m.smeltOre && m.smeltOre !== itemId && count > 0) return false;
      return true;
    }
    case 'assembler': {
      const recipe = RECIPES[m.recipeId ?? 'iron_gear'];
      const needed = recipe.inputs[itemId];
      if (!needed) return false;
      const current = m.inputs?.[itemId] ?? 0;
      return current < Math.max(4, needed * 2);
    }
  }
}

function deliverToHub(factory: FactoryState, itemId: ItemId, events: StepEvents): void {
  const value = getItemSellValue(factory, itemId);
  factory.credits += value;
  factory.totalCreditsEarned += value;
  factory.delivered[itemId] = (factory.delivered[itemId] ?? 0) + 1;
  factory.totalDelivered += 1;
  factory.recentDeliveries.push({
    time: factory.simTime,
    itemId,
    credits: value
  });
  events.deliveredCount += 1;
  events.creditsGained += value;

  // Check milestones
  for (const ms of MILESTONES) {
    if (factory.completedMilestones.includes(ms.id)) continue;
    if ((factory.delivered[ms.itemId] ?? 0) >= ms.target) {
      factory.completedMilestones.push(ms.id);
      factory.credits += ms.reward;
      factory.totalCreditsEarned += ms.reward;
      events.creditsGained += ms.reward;
      events.milestonesCompleted.push(ms);
      if (ms.isFinal && !factory.rocketLaunched) {
        factory.rocketLaunched = true;
        events.rocketLaunchedNow = true;
      }
    }
  }
}

function insertItem(
  factory: FactoryState,
  cell: GridCell,
  itemId: ItemId,
  fromDir: Dir,
  events: StepEvents
): boolean {
  if (!canAcceptItem(cell, itemId, fromDir)) return false;

  if (cell.isHub) {
    deliverToHub(factory, itemId, events);
    return true;
  }

  const m = cell.machine!;
  switch (m.type) {
    case 'belt':
      m.item = { id: itemId, progress: 0, fromDir };
      m.active = true;
      return true;
    case 'splitter':
      m.item = { id: itemId, progress: 0, fromDir };
      m.active = true;
      return true;
    case 'smelter':
      if (itemId === 'coal') {
        m.fuelTimer = Math.min(36, (m.fuelTimer ?? 0) + 12);
        return true;
      }
      m.smeltOre = itemId as OreType;
      m.smeltInputCount = (m.smeltInputCount ?? 0) + 1;
      return true;
    case 'assembler':
      if (!m.inputs) m.inputs = {};
      m.inputs[itemId] = (m.inputs[itemId] ?? 0) + 1;
      return true;
    default:
      return false;
  }
}

function tryPushToDir(
  factory: FactoryState,
  x: number,
  y: number,
  outDir: Dir,
  itemId: ItemId,
  events: StepEvents
): boolean {
  const vec = DIR_VEC[outDir];
  const nx = x + vec.dx;
  const ny = y + vec.dy;
  if (!inBounds(factory, nx, ny)) return false;
  const target = factory.grid[ny][nx];
  return insertItem(factory, target, itemId, oppositeDir(outDir), events);
}

/**
 * Advance factory simulation by `dt` seconds (clamped for stability).
 */
export function stepFactory(factory: FactoryState, rawDt: number): StepEvents {
  const dt = Math.min(Math.max(rawDt, 0), 0.25);
  const events: StepEvents = {
    deliveredCount: 0,
    creditsGained: 0,
    milestonesCompleted: [],
    rocketLaunchedNow: false
  };
  if (dt <= 0) return events;

  factory.simTime += dt;
  factory.tickCount += 1;

  const beltSpeed = 1.45 * (1 + (factory.tech.expressBelts ?? 0) * 0.35);
  const minerSpeed = (1 / 1.35) * (1 + (factory.tech.turboDrills ?? 0) * 0.35);
  const smelterMult = 1 + (factory.tech.electricFurnaces ?? 0) * 0.35;
  const assemblerMult = 1 + (factory.tech.roboticArms ?? 0) * 0.35;

  // Track tiles that received an item this step so items never teleport across 2 tiles in 1 frame
  const receivedThisStep = new Set<string>();

  // Phase 1: Advance internal timers & movement progress
  for (let y = 0; y < factory.rows; y++) {
    for (let x = 0; x < factory.cols; x++) {
      const cell = factory.grid[y][x];
      const m = cell.machine;
      if (!m) continue;

      if (m.type === 'belt' || m.type === 'splitter') {
        if (m.item) {
          m.item.progress = Math.min(1, m.item.progress + beltSpeed * dt);
          m.active = m.item.progress < 1;
        } else {
          m.active = false;
        }
      } else if (m.type === 'miner') {
        if (cell.ore && m.outputQueue.length < 2) {
          m.active = true;
          m.workProgress += minerSpeed * dt;
          if (m.workProgress >= 1) {
            m.workProgress -= 1;
            m.outputQueue.push(cell.ore);
          }
        } else {
          m.active = false;
        }
      } else if (m.type === 'smelter') {
        if ((m.fuelTimer ?? 0) > 0) {
          m.fuelTimer = Math.max(0, (m.fuelTimer ?? 0) - dt);
        }
        const ore = m.smeltOre;
        const count = m.smeltInputCount ?? 0;
        if (ore && ore !== 'coal' && count > 0 && m.outputQueue.length < 2) {
          const spec = SMELT_MAP[ore];
          const coalBoost = (m.fuelTimer ?? 0) > 0 ? 1.5 : 1.0;
          m.active = true;
          m.workProgress += (dt / spec.time) * smelterMult * coalBoost;
          if (m.workProgress >= 1) {
            m.workProgress -= 1;
            m.smeltInputCount = count - 1;
            m.outputQueue.push(spec.output);
            if (m.smeltInputCount <= 0) {
              m.smeltOre = null;
            }
          }
        } else {
          m.active = false;
          if (!count) m.workProgress = 0;
        }
      } else if (m.type === 'assembler') {
        const recipe = RECIPES[m.recipeId ?? 'iron_gear'];
        const hasInputs = (Object.entries(recipe.inputs) as Array<[ItemId, number]>).every(
          ([itemId, req]) => (m.inputs?.[itemId] ?? 0) >= req
        );
        if (hasInputs && m.outputQueue.length + recipe.outputCount <= 4) {
          m.active = true;
          m.workProgress += (dt / recipe.craftTime) * assemblerMult;
          if (m.workProgress >= 1) {
            m.workProgress -= 1;
            for (const [itemId, req] of Object.entries(recipe.inputs) as Array<[ItemId, number]>) {
              if (m.inputs) {
                m.inputs[itemId] = Math.max(0, (m.inputs[itemId] ?? 0) - req);
              }
            }
            for (let k = 0; k < recipe.outputCount; k++) {
              m.outputQueue.push(recipe.output);
            }
          }
        } else {
          m.active = false;
          if (!hasInputs) m.workProgress = 0;
        }
      }
    }
  }

  // Phase 2: Push ready items downstream (2 quick passes for tight belt flow, guarding against double-moves)
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < factory.rows; y++) {
      for (let x = 0; x < factory.cols; x++) {
        const key = `${x},${y}`;
        if (receivedThisStep.has(key)) continue;
        const m = factory.grid[y][x].machine;
        if (!m) continue;

        if (m.type === 'belt') {
          if (m.item && m.item.progress >= 1) {
            const vec = DIR_VEC[m.dir];
            const nx = x + vec.dx;
            const ny = y + vec.dy;
            if (tryPushToDir(factory, x, y, m.dir, m.item.id, events)) {
              m.item = null;
              receivedThisStep.add(`${nx},${ny}`);
            }
          }
        } else if (m.type === 'splitter') {
          if (m.item && m.item.progress >= 1) {
            const firstDir = m.splitToggle ? rightDir(m.dir) : leftDir(m.dir);
            const secondDir = m.splitToggle ? leftDir(m.dir) : rightDir(m.dir);
            let pushedDir: Dir | null = null;

            if (tryPushToDir(factory, x, y, firstDir, m.item.id, events)) {
              pushedDir = firstDir;
              m.splitToggle = !m.splitToggle;
            } else if (tryPushToDir(factory, x, y, secondDir, m.item.id, events)) {
              pushedDir = secondDir;
              m.splitToggle = !m.splitToggle;
            }

            if (pushedDir) {
              const vec = DIR_VEC[pushedDir];
              receivedThisStep.add(`${x + vec.dx},${y + vec.dy}`);
              m.item = null;
            }
          }
        } else if (m.outputQueue.length > 0) {
          const nextItem = m.outputQueue[0];
          const vec = DIR_VEC[m.dir];
          if (tryPushToDir(factory, x, y, m.dir, nextItem, events)) {
            m.outputQueue.shift();
            receivedThisStep.add(`${x + vec.dx},${y + vec.dy}`);
          }
        }
      }
    }
  }

  // Prune delivery history older than 15s for responsive live Items/min HUD
  const cutoff = factory.simTime - 15;
  while (factory.recentDeliveries.length > 0 && factory.recentDeliveries[0].time < cutoff) {
    factory.recentDeliveries.shift();
  }

  // Update cached rates every ~10 ticks
  if (factory.tickCount % 10 === 0) {
    const stats = getThroughputStats(factory);
    factory.lastItemsPerMin = stats.itemsPerMin;
    factory.lastCreditsPerMin = stats.creditsPerMin;
  }

  return events;
}

export function getThroughputStats(factory: FactoryState): {
  itemsPerMin: number;
  creditsPerMin: number;
} {
  const windowSec = Math.min(15, Math.max(3, factory.simTime));
  let items = 0;
  let credits = 0;
  for (const d of factory.recentDeliveries) {
    items += 1;
    credits += d.credits;
  }
  const scale = 60 / windowSec;
  return {
    itemsPerMin: Math.round(items * scale),
    creditsPerMin: Math.round(credits * scale)
  };
}

export function getActiveMilestone(factory: FactoryState): MilestoneDef | null {
  for (const ms of MILESTONES) {
    if (!factory.completedMilestones.includes(ms.id)) {
      return ms;
    }
  }
  return null;
}

export function serializeFactory(factory: FactoryState): string {
  factory.lastSavedAt = Date.now();
  return JSON.stringify(factory);
}

export function deserializeFactory(raw: string | null): FactoryState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<FactoryState>;
    if (
      !parsed ||
      parsed.cols !== GRID_COLS ||
      parsed.rows !== GRID_ROWS ||
      !Array.isArray(parsed.grid) ||
      parsed.grid.length !== GRID_ROWS
    ) {
      return null;
    }
    const base = createInitialFactory();
    return {
      ...base,
      ...parsed,
      delivered: { ...base.delivered, ...(parsed.delivered ?? {}) },
      tech: { ...base.tech, ...(parsed.tech ?? {}) },
      completedMilestones: Array.isArray(parsed.completedMilestones)
        ? parsed.completedMilestones
        : [],
      recentDeliveries: Array.isArray(parsed.recentDeliveries) ? parsed.recentDeliveries : []
    };
  } catch {
    return null;
  }
}

export function applyOfflineProgress(
  factory: FactoryState,
  elapsedSecRaw: number
): OfflineReport | null {
  const elapsedSec = Math.min(Math.max(0, Math.floor(elapsedSecRaw)), 8 * 3600);
  if (elapsedSec < 15) return null;

  let creditsPerMin = factory.lastCreditsPerMin;
  let itemsPerMin = factory.lastItemsPerMin;

  // If cached rates are zero, run a brief deterministic sample on a clone to see if the factory is producing
  if (creditsPerMin <= 0) {
    const clone = deserializeFactory(JSON.stringify(factory));
    if (clone) {
      let gained = 0;
      let count = 0;
      for (let i = 0; i < 80; i++) {
        const ev = stepFactory(clone, 0.15);
        gained += ev.creditsGained;
        count += ev.deliveredCount;
      }
      creditsPerMin = (gained / 12) * 60;
      itemsPerMin = (count / 12) * 60;
    }
  }

  if (creditsPerMin <= 0) return null;

  // Base offline efficiency 35%, +25% per Offline Drones level
  const efficiency = 0.35 + (factory.tech.offlineDrones ?? 0) * 0.25;
  const creditsEarned = Math.round((creditsPerMin / 60) * elapsedSec * efficiency);
  const estimatedItems = Math.round((itemsPerMin / 60) * elapsedSec * efficiency);

  if (creditsEarned <= 0) return null;

  factory.credits += creditsEarned;
  factory.totalCreditsEarned += creditsEarned;
  factory.lastSavedAt = Date.now();

  return {
    elapsedSec,
    creditsEarned,
    estimatedItems
  };
}
