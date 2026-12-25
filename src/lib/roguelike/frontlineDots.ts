export type Faction = 'blue' | 'red' | 'neutral';
export type UnitClass = 'light' | 'heavy';
export type TerrainType = 'plains' | 'forest' | 'mountain' | 'water' | 'bridge';
export type Difficulty = 'normal' | 'hard' | 'brutal';
export type GameStatus = 'playing' | 'victory' | 'defeat';

export interface Vec2 {
  x: number;
  y: number;
}

export interface FrontlineCity {
  id: string;
  name: string;
  x: number;
  y: number;
  owner: Faction;
  producing: UnitClass;
  prodProgress: number; // 0..1
  captureFaction: Faction | null;
  captureProgress: number; // 0..1 (reaches 1 after CAPTURE_TIME seconds)
  contested: boolean;
}

export interface FrontlineUnit {
  id: number;
  faction: 'blue' | 'red';
  unitClass: UnitClass;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  hp: number;
  maxHp: number;
  waypoints: Vec2[];
  supplied: boolean;
  inCombatTimer: number;
  fireCooldown: number;
  targetId: number | null;
}

export interface CombatTracer {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  ttl: number;
  maxTtl: number;
}

export interface TacticalRipple {
  x: number;
  y: number;
  color: string;
  ttl: number;
  maxTtl: number;
  maxRadius: number;
  filled?: boolean;
}

export interface CombatSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  ttl: number;
  maxTtl: number;
  size: number;
}

export interface ScenarioDef {
  id: string;
  index: number;
  name: string;
  subtitle: string;
  briefing: string;
  buildTerrain: (cols: number, rows: number) => TerrainType[];
  cities: Array<{
    id: string;
    name: string;
    col: number;
    row: number;
    owner: Faction;
    producing?: UnitClass;
  }>;
  startingUnits: Array<{
    faction: 'blue' | 'red';
    unitClass: UnitClass;
    col: number;
    row: number;
  }>;
}

export interface FrontlineEvent {
  type: 'capture' | 'unit-destroyed' | 'encircled' | 'airstrike' | 'victory' | 'defeat';
  faction?: Faction;
  x?: number;
  y?: number;
  label?: string;
}

export interface FrontlineSim {
  scenarioId: string;
  scenarioIndex: number;
  scenarioName: string;
  difficulty: Difficulty;
  cols: number;
  rows: number;
  cellSize: number;
  worldW: number;
  worldH: number;
  terrain: TerrainType[];
  cities: FrontlineCity[];
  units: FrontlineUnit[];
  tracers: CombatTracer[];
  ripples: TacticalRipple[];
  sparks: CombatSpark[];
  events: FrontlineEvent[];
  nextUnitId: number;
  elapsed: number;
  supplyTimer: number;
  aiTimer: number;
  airstrikeCharge: number; // 0..1
  status: GameStatus;
  blueSupplyCells: Uint8Array;
  redSupplyCells: Uint8Array;
  stats: {
    blueLost: number;
    redLost: number;
    citiesCaptured: number;
  };
}

export const GRID_COLS = 40;
export const GRID_ROWS = 26;
export const CELL_SIZE = 20;
export const WORLD_W = GRID_COLS * CELL_SIZE; // 800
export const WORLD_H = GRID_ROWS * CELL_SIZE; // 520

export const CITY_SUPPLY_CAP = 5;
export const CITY_CAPTURE_RADIUS = 36;
export const CAPTURE_TIME = 2.2;
export const SUPPLY_INTERVAL = 0.4;
export const ENEMY_ZOC_RADIUS = 34;
export const AIRSTRIKE_CHARGE_TIME = 18;
export const AIRSTRIKE_RADIUS = 58;
export const AIRSTRIKE_DAMAGE = 95;

export const UNIT_STATS: Record<
  UnitClass,
  {
    supplyCost: number;
    maxHp: number;
    speed: number;
    dps: number;
    range: number;
    radius: number;
    prodTime: number;
    forestSpeedMult: number;
    attritionDps: number;
  }
> = {
  light: {
    supplyCost: 1,
    maxHp: 100,
    speed: 62,
    dps: 22,
    range: 48,
    radius: 8.5,
    prodTime: 5.4,
    forestSpeedMult: 0.92,
    attritionDps: 6.5
  },
  heavy: {
    supplyCost: 2,
    maxHp: 235,
    speed: 36,
    dps: 45,
    range: 54,
    radius: 11.5,
    prodTime: 8.8,
    forestSpeedMult: 0.58,
    attritionDps: 11.5
  }
};

export const DIFFICULTY_CONFIG: Record<
  Difficulty,
  {
    label: string;
    aiInterval: number;
    aiProdMult: number;
    aiDamageMult: number;
    aiFlankWeight: number;
  }
> = {
  normal: {
    label: 'Normal',
    aiInterval: 1.25,
    aiProdMult: 0.85,
    aiDamageMult: 0.92,
    aiFlankWeight: 0.7
  },
  hard: {
    label: 'Hard',
    aiInterval: 0.8,
    aiProdMult: 1.05,
    aiDamageMult: 1.0,
    aiFlankWeight: 1.1
  },
  brutal: {
    label: 'Brutal',
    aiInterval: 0.52,
    aiProdMult: 1.24,
    aiDamageMult: 1.08,
    aiFlankWeight: 1.45
  }
};

// Terrain builders
function makeGrid(cols: number, rows: number, fill: TerrainType = 'plains'): TerrainType[] {
  return new Array<TerrainType>(cols * rows).fill(fill);
}

function setCell(grid: TerrainType[], cols: number, rows: number, c: number, r: number, t: TerrainType): void {
  if (c >= 0 && c < cols && r >= 0 && r < rows) {
    grid[r * cols + c] = t;
  }
}

function paintRect(
  grid: TerrainType[],
  cols: number,
  rows: number,
  c0: number,
  r0: number,
  c1: number,
  r1: number,
  t: TerrainType
): void {
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      setCell(grid, cols, rows, c, r, t);
    }
  }
}

function paintEllipse(
  grid: TerrainType[],
  cols: number,
  rows: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  t: TerrainType
): void {
  for (let r = Math.floor(cy - ry); r <= Math.ceil(cy + ry); r++) {
    for (let c = Math.floor(cx - rx); c <= Math.ceil(cx + rx); c++) {
      const dx = (c - cx) / rx;
      const dy = (r - cy) / ry;
      if (dx * dx + dy * dy <= 1) {
        setCell(grid, cols, rows, c, r, t);
      }
    }
  }
}

function paintBridgeH(grid: TerrainType[], cols: number, rows: number, c0: number, c1: number, row: number): void {
  for (let c = c0; c <= c1; c++) {
    setCell(grid, cols, rows, c, row, 'bridge');
    setCell(grid, cols, rows, c, row + 1, 'bridge');
  }
}

function paintBridgeV(grid: TerrainType[], cols: number, rows: number, col: number, r0: number, r1: number): void {
  for (let r = r0; r <= r1; r++) {
    setCell(grid, cols, rows, col, r, 'bridge');
    setCell(grid, cols, rows, col + 1, r, 'bridge');
  }
}

export const SCENARIOS: ScenarioDef[] = [
  {
    id: 'river-crossing',
    index: 0,
    name: 'River Crossing',
    subtitle: 'Seize the bridges & cut enemy supply',
    briefing: 'Cross the central river via North and South bridges. Use forests for cover and encircle Red forces on the far bank.',
    buildTerrain(cols, rows) {
      const g = makeGrid(cols, rows, 'plains');
      // Winding central river
      for (let r = 0; r < rows; r++) {
        const center = Math.round(19.5 + Math.sin(r * 0.28) * 1.4);
        setCell(g, cols, rows, center - 1, r, 'water');
        setCell(g, cols, rows, center, r, 'water');
        setCell(g, cols, rows, center + 1, r, 'water');
      }
      // Two wide bridges
      paintBridgeH(g, cols, rows, 17, 23, 6);
      paintBridgeH(g, cols, rows, 17, 23, 18);
      // Flanking forests
      paintEllipse(g, cols, rows, 11, 7, 3.5, 2.5, 'forest');
      paintEllipse(g, cols, rows, 12, 19, 3.2, 2.8, 'forest');
      paintEllipse(g, cols, rows, 28, 7, 3.5, 2.5, 'forest');
      paintEllipse(g, cols, rows, 28, 19, 3.2, 2.8, 'forest');
      // Small ridge in far center
      paintEllipse(g, cols, rows, 20, 12.5, 1.5, 1.5, 'mountain');
      return g;
    },
    cities: [
      { id: 'c1', name: 'Westford', col: 5, row: 12, owner: 'blue', producing: 'light' },
      { id: 'c2', name: 'Northwatch', col: 14, row: 5, owner: 'neutral', producing: 'light' },
      { id: 'c3', name: 'Southmill', col: 14, row: 20, owner: 'neutral', producing: 'heavy' },
      { id: 'c4', name: 'Bridgehead', col: 25, row: 12, owner: 'neutral', producing: 'light' },
      { id: 'c5', name: 'Eastkeep', col: 34, row: 12, owner: 'red', producing: 'light' }
    ],
    startingUnits: [
      { faction: 'blue', unitClass: 'light', col: 8, row: 10 },
      { faction: 'blue', unitClass: 'light', col: 8, row: 15 },
      { faction: 'blue', unitClass: 'heavy', col: 7, row: 12 },
      { faction: 'red', unitClass: 'light', col: 31, row: 10 },
      { faction: 'red', unitClass: 'light', col: 31, row: 15 },
      { faction: 'red', unitClass: 'heavy', col: 32, row: 12 }
    ]
  },
  {
    id: 'twin-bridges',
    index: 1,
    name: 'Twin Bridges',
    subtitle: 'Break the fortified river crossings',
    briefing: 'Mountains funnel both armies into two twin bridgeheads. Hold one bridge with Heavies while Light divisions flank through the other.',
    buildTerrain(cols, rows) {
      const g = makeGrid(cols, rows, 'plains');
      // Wide central river
      paintRect(g, cols, rows, 18, 0, 21, rows - 1, 'water');
      // Mountain walls blocking top, middle, and bottom
      paintEllipse(g, cols, rows, 19.5, 1, 4.5, 2.4, 'mountain');
      paintEllipse(g, cols, rows, 19.5, 12.5, 4.2, 3.2, 'mountain');
      paintEllipse(g, cols, rows, 19.5, 24, 4.5, 2.4, 'mountain');
      // Twin bridges
      paintBridgeH(g, cols, rows, 17, 22, 6);
      paintBridgeH(g, cols, rows, 17, 22, 18);
      // Forests around bridge approaches
      paintEllipse(g, cols, rows, 13, 12.5, 3.2, 3.5, 'forest');
      paintEllipse(g, cols, rows, 26, 12.5, 3.2, 3.5, 'forest');
      paintEllipse(g, cols, rows, 10, 4, 2.8, 2.2, 'forest');
      paintEllipse(g, cols, rows, 29, 21, 2.8, 2.2, 'forest');
      return g;
    },
    cities: [
      { id: 'c1', name: 'Ironhold', col: 5, row: 6, owner: 'blue', producing: 'heavy' },
      { id: 'c2', name: 'Valemoor', col: 5, row: 19, owner: 'blue', producing: 'light' },
      { id: 'c3', name: 'Northspan', col: 14, row: 6, owner: 'neutral', producing: 'light' },
      { id: 'c4', name: 'Southspan', col: 25, row: 19, owner: 'neutral', producing: 'light' },
      { id: 'c5', name: 'Redspire', col: 34, row: 6, owner: 'red', producing: 'light' },
      { id: 'c6', name: 'Ashgate', col: 34, row: 19, owner: 'red', producing: 'heavy' }
    ],
    startingUnits: [
      { faction: 'blue', unitClass: 'heavy', col: 8, row: 6 },
      { faction: 'blue', unitClass: 'light', col: 9, row: 10 },
      { faction: 'blue', unitClass: 'light', col: 8, row: 19 },
      { faction: 'red', unitClass: 'heavy', col: 31, row: 19 },
      { faction: 'red', unitClass: 'light', col: 30, row: 15 },
      { faction: 'red', unitClass: 'light', col: 31, row: 6 }
    ]
  },
  {
    id: 'mountain-pass',
    index: 2,
    name: 'Mountain Pass',
    subtitle: 'Three narrow corridors through the peaks',
    briefing: 'A jagged mountain range splits the theater. Plug a pass behind enemy divisions to sever their supply lines and crush the pocket.',
    buildTerrain(cols, rows) {
      const g = makeGrid(cols, rows, 'plains');
      // Diagonal mountain backbone with 3 gaps
      for (let r = 0; r < rows; r++) {
        const mc = Math.round(14 + r * 0.48);
        paintRect(g, cols, rows, mc - 1, r, mc + 1, r, 'mountain');
      }
      // Carve 3 passes (North, Center, South)
      paintRect(g, cols, rows, 13, 3, 20, 6, 'plains');
      paintRect(g, cols, rows, 17, 11, 23, 14, 'plains');
      paintRect(g, cols, rows, 21, 19, 28, 22, 'plains');
      // Forests in the passes & valleys
      paintEllipse(g, cols, rows, 16, 4.5, 2.5, 1.8, 'forest');
      paintEllipse(g, cols, rows, 24, 20.5, 2.8, 2.0, 'forest');
      paintEllipse(g, cols, rows, 10, 16, 3.8, 3.0, 'forest');
      paintEllipse(g, cols, rows, 30, 9, 3.8, 3.0, 'forest');
      // Highland lake
      paintEllipse(g, cols, rows, 7, 4, 2.6, 2.0, 'water');
      paintEllipse(g, cols, rows, 33, 21, 2.6, 2.0, 'water');
      return g;
    },
    cities: [
      { id: 'c1', name: 'Highgate', col: 5, row: 11, owner: 'blue', producing: 'light' },
      { id: 'c2', name: 'Pinecrest', col: 7, row: 21, owner: 'blue', producing: 'heavy' },
      { id: 'c3', name: 'Northgap', col: 17, row: 4, owner: 'neutral', producing: 'light' },
      { id: 'c4', name: 'Pass Keep', col: 20, row: 12, owner: 'neutral', producing: 'heavy' },
      { id: 'c5', name: 'Southgap', col: 24, row: 21, owner: 'neutral', producing: 'light' },
      { id: 'c6', name: 'Frostpeak', col: 32, row: 4, owner: 'red', producing: 'heavy' },
      { id: 'c7', name: 'Duskvale', col: 34, row: 14, owner: 'red', producing: 'light' }
    ],
    startingUnits: [
      { faction: 'blue', unitClass: 'light', col: 9, row: 10 },
      { faction: 'blue', unitClass: 'light', col: 10, row: 14 },
      { faction: 'blue', unitClass: 'heavy', col: 9, row: 20 },
      { faction: 'red', unitClass: 'light', col: 30, row: 14 },
      { faction: 'red', unitClass: 'light', col: 29, row: 11 },
      { faction: 'red', unitClass: 'heavy', col: 30, row: 6 }
    ]
  },
  {
    id: 'central-cauldron',
    index: 3,
    name: 'Central Cauldron',
    subtitle: 'Encircle the heartland pocket',
    briefing: 'A rich central basin is ringed by mountains and lakes. Lure Red into the cauldron, then slam the exits shut to starve them out.',
    buildTerrain(cols, rows) {
      const g = makeGrid(cols, rows, 'plains');
      // Ring of mountains & lakes around center (20, 13)
      paintEllipse(g, cols, rows, 15, 6, 3.2, 2.0, 'mountain');
      paintEllipse(g, cols, rows, 25, 6, 3.2, 2.0, 'mountain');
      paintEllipse(g, cols, rows, 15, 19, 3.2, 2.0, 'mountain');
      paintEllipse(g, cols, rows, 25, 19, 3.2, 2.0, 'mountain');
      paintEllipse(g, cols, rows, 20, 3, 2.5, 1.8, 'water');
      paintEllipse(g, cols, rows, 20, 22, 2.5, 1.8, 'water');
      // Forests around outer flanks
      paintEllipse(g, cols, rows, 9, 12.5, 2.5, 4.0, 'forest');
      paintEllipse(g, cols, rows, 30, 12.5, 2.5, 4.0, 'forest');
      paintEllipse(g, cols, rows, 20, 12.5, 2.2, 2.0, 'forest');
      return g;
    },
    cities: [
      { id: 'c1', name: 'West Bastion', col: 4, row: 6, owner: 'blue', producing: 'light' },
      { id: 'c2', name: 'Oakhaven', col: 4, row: 19, owner: 'blue', producing: 'heavy' },
      { id: 'c3', name: 'North Rim', col: 19, row: 7, owner: 'neutral', producing: 'light' },
      { id: 'c4', name: 'Heartland', col: 19, row: 13, owner: 'neutral', producing: 'heavy' },
      { id: 'c5', name: 'South Rim', col: 19, row: 18, owner: 'neutral', producing: 'light' },
      { id: 'c6', name: 'East Citadel', col: 35, row: 6, owner: 'red', producing: 'heavy' },
      { id: 'c7', name: 'Crimson Port', col: 35, row: 19, owner: 'red', producing: 'light' }
    ],
    startingUnits: [
      { faction: 'blue', unitClass: 'light', col: 7, row: 6 },
      { faction: 'blue', unitClass: 'light', col: 7, row: 12 },
      { faction: 'blue', unitClass: 'heavy', col: 7, row: 19 },
      { faction: 'blue', unitClass: 'light', col: 9, row: 18 },
      { faction: 'red', unitClass: 'heavy', col: 32, row: 6 },
      { faction: 'red', unitClass: 'light', col: 32, row: 12 },
      { faction: 'red', unitClass: 'light', col: 32, row: 19 },
      { faction: 'red', unitClass: 'light', col: 30, row: 7 }
    ]
  },
  {
    id: 'archipelago-front',
    index: 4,
    name: 'Archipelago Front',
    subtitle: 'Island-hop across narrow causeways',
    briefing: 'Five fortified islands linked by bridges. Blocking a single causeway cuts off an entire island garrison from supply!',
    buildTerrain(cols, rows) {
      const g = makeGrid(cols, rows, 'water');
      // West island (Blue base)
      paintEllipse(g, cols, rows, 6.5, 12.5, 5.8, 9.5, 'plains');
      paintEllipse(g, cols, rows, 7, 12.5, 2.4, 3.0, 'forest');
      // North-Central island
      paintEllipse(g, cols, rows, 19.5, 6, 5.5, 4.2, 'plains');
      paintEllipse(g, cols, rows, 19.5, 5, 2.2, 1.8, 'forest');
      // South-Central island
      paintEllipse(g, cols, rows, 19.5, 19.5, 5.5, 4.2, 'plains');
      paintEllipse(g, cols, rows, 19.5, 20.5, 2.2, 1.8, 'forest');
      // Tiny Center Atoll
      paintEllipse(g, cols, rows, 19.5, 12.8, 3.2, 2.4, 'plains');
      // East island (Red base)
      paintEllipse(g, cols, rows, 33, 12.5, 5.8, 9.5, 'plains');
      paintEllipse(g, cols, rows, 32, 12.5, 2.4, 3.0, 'forest');

      // Causeway bridges
      paintBridgeH(g, cols, rows, 11, 15, 6);
      paintBridgeH(g, cols, rows, 11, 15, 18);
      paintBridgeH(g, cols, rows, 24, 28, 6);
      paintBridgeH(g, cols, rows, 24, 28, 18);
      paintBridgeV(g, cols, rows, 19, 9, 16);
      return g;
    },
    cities: [
      { id: 'c1', name: 'Blueport', col: 5, row: 7, owner: 'blue', producing: 'light' },
      { id: 'c2', name: 'Harbor South', col: 5, row: 18, owner: 'blue', producing: 'heavy' },
      { id: 'c3', name: 'North Isle', col: 19, row: 6, owner: 'neutral', producing: 'light' },
      { id: 'c4', name: 'Atoll Hub', col: 19, row: 12, owner: 'neutral', producing: 'light' },
      { id: 'c5', name: 'South Isle', col: 19, row: 19, owner: 'neutral', producing: 'heavy' },
      { id: 'c6', name: 'Redport', col: 34, row: 7, owner: 'red', producing: 'heavy' },
      { id: 'c7', name: 'Iron Quay', col: 34, row: 18, owner: 'red', producing: 'light' }
    ],
    startingUnits: [
      { faction: 'blue', unitClass: 'light', col: 8, row: 7 },
      { faction: 'blue', unitClass: 'light', col: 8, row: 18 },
      { faction: 'blue', unitClass: 'heavy', col: 9, row: 12 },
      { faction: 'red', unitClass: 'light', col: 31, row: 7 },
      { faction: 'red', unitClass: 'light', col: 31, row: 18 },
      { faction: 'red', unitClass: 'heavy', col: 30, row: 12 }
    ]
  },
  {
    id: 'grand-continent',
    index: 5,
    name: 'Grand Continent',
    subtitle: 'Full-theater combined-arms campaign',
    briefing: 'Red holds a slight industrial lead across a vast continent of rivers, peaks, and forests. Outmaneuver, encircle, and liberate every sector.',
    buildTerrain(cols, rows) {
      const g = makeGrid(cols, rows, 'plains');
      // Northern river & southern mountain range
      for (let r = 0; r <= 12; r++) {
        const c = Math.round(16 + Math.sin(r * 0.35) * 1.2);
        setCell(g, cols, rows, c, r, 'water');
        setCell(g, cols, rows, c + 1, r, 'water');
      }
      paintBridgeH(g, cols, rows, 15, 19, 4);
      paintBridgeH(g, cols, rows, 14, 18, 10);

      // Eastern river branch
      for (let r = 13; r < rows; r++) {
        const c = Math.round(25 + Math.cos(r * 0.32) * 1.2);
        setCell(g, cols, rows, c, r, 'water');
        setCell(g, cols, rows, c + 1, r, 'water');
      }
      paintBridgeH(g, cols, rows, 23, 28, 16);
      paintBridgeH(g, cols, rows, 23, 28, 22);

      // Central mountain spine
      paintEllipse(g, cols, rows, 19.5, 13.5, 3.2, 2.0, 'mountain');
      paintEllipse(g, cols, rows, 11, 20, 2.6, 2.0, 'mountain');
      paintEllipse(g, cols, rows, 28, 6, 2.6, 2.0, 'mountain');

      // Strategic forests
      paintEllipse(g, cols, rows, 10, 8, 3.0, 2.5, 'forest');
      paintEllipse(g, cols, rows, 22, 7, 2.8, 2.2, 'forest');
      paintEllipse(g, cols, rows, 17, 20, 3.4, 2.4, 'forest');
      paintEllipse(g, cols, rows, 31, 14, 2.8, 3.0, 'forest');
      return g;
    },
    cities: [
      { id: 'c1', name: 'Capital West', col: 4, row: 5, owner: 'blue', producing: 'heavy' },
      { id: 'c2', name: 'Verdant', col: 5, row: 17, owner: 'blue', producing: 'light' },
      { id: 'c3', name: 'Riverbend', col: 12, row: 12, owner: 'neutral', producing: 'light' },
      { id: 'c4', name: 'North Reach', col: 22, row: 4, owner: 'neutral', producing: 'light' },
      { id: 'c5', name: 'Forest Depot', col: 18, row: 21, owner: 'neutral', producing: 'heavy' },
      { id: 'c6', name: 'Crossroads', col: 28, row: 12, owner: 'neutral', producing: 'light' },
      { id: 'c7', name: 'Red Crown', col: 35, row: 5, owner: 'red', producing: 'heavy' },
      { id: 'c8', name: 'Ironworks', col: 35, row: 13, owner: 'red', producing: 'light' },
      { id: 'c9', name: 'South Citadel', col: 34, row: 22, owner: 'red', producing: 'light' }
    ],
    startingUnits: [
      { faction: 'blue', unitClass: 'heavy', col: 7, row: 5 },
      { faction: 'blue', unitClass: 'light', col: 8, row: 9 },
      { faction: 'blue', unitClass: 'light', col: 8, row: 16 },
      { faction: 'blue', unitClass: 'light', col: 7, row: 21 },
      { faction: 'red', unitClass: 'heavy', col: 32, row: 5 },
      { faction: 'red', unitClass: 'light', col: 32, row: 12 },
      { faction: 'red', unitClass: 'heavy', col: 32, row: 16 },
      { faction: 'red', unitClass: 'light', col: 31, row: 22 }
    ]
  }
];

export function cellToWorld(col: number, row: number): Vec2 {
  return {
    x: (col + 0.5) * CELL_SIZE,
    y: (row + 0.5) * CELL_SIZE
  };
}

export function worldToCell(x: number, y: number): { col: number; row: number } {
  return {
    col: Math.max(0, Math.min(GRID_COLS - 1, Math.floor(x / CELL_SIZE))),
    row: Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(y / CELL_SIZE)))
  };
}

export function isPassableTerrain(t: TerrainType): boolean {
  return t !== 'mountain' && t !== 'water';
}

export function getTerrainAt(sim: FrontlineSim, x: number, y: number): TerrainType {
  const { col, row } = worldToCell(x, y);
  return sim.terrain[row * sim.cols + col];
}

export function isPassable(sim: FrontlineSim, x: number, y: number): boolean {
  if (x < 8 || x > sim.worldW - 8 || y < 8 || y > sim.worldH - 8) return false;
  return isPassableTerrain(getTerrainAt(sim, x, y));
}

export function getFactionStats(sim: FrontlineSim, faction: 'blue' | 'red'): {
  cities: number;
  supplyCap: number;
  supplyUsed: number;
  unitCount: number;
  lightCount: number;
  heavyCount: number;
  unsuppliedCount: number;
} {
  let cities = 0;
  for (const c of sim.cities) {
    if (c.owner === faction) cities++;
  }
  let supplyUsed = 0;
  let unitCount = 0;
  let lightCount = 0;
  let heavyCount = 0;
  let unsuppliedCount = 0;
  for (const u of sim.units) {
    if (u.faction !== faction) continue;
    unitCount++;
    supplyUsed += UNIT_STATS[u.unitClass].supplyCost;
    if (u.unitClass === 'light') lightCount++;
    else heavyCount++;
    if (!u.supplied) unsuppliedCount++;
  }
  return {
    cities,
    supplyCap: cities * CITY_SUPPLY_CAP,
    supplyUsed,
    unitCount,
    lightCount,
    heavyCount,
    unsuppliedCount
  };
}

export function createFrontlineScenario(
  scenarioIdOrIndex: string | number = 0,
  difficulty: Difficulty = 'normal'
): FrontlineSim {
  const def =
    typeof scenarioIdOrIndex === 'number'
      ? SCENARIOS[Math.max(0, Math.min(SCENARIOS.length - 1, scenarioIdOrIndex))]
      : SCENARIOS.find((s) => s.id === scenarioIdOrIndex) ?? SCENARIOS[0];

  const terrain = def.buildTerrain(GRID_COLS, GRID_ROWS);
  // Ensure all city cells and immediate 1-cell buffer (if not water/bridge) are passable
  const cities: FrontlineCity[] = def.cities.map((c) => {
    const pos = cellToWorld(c.col, c.row);
    const idx = c.row * GRID_COLS + c.col;
    if (!isPassableTerrain(terrain[idx])) {
      terrain[idx] = 'plains';
    }
    return {
      id: c.id,
      name: c.name,
      x: pos.x,
      y: pos.y,
      owner: c.owner,
      producing: c.producing ?? 'light',
      prodProgress: 0,
      captureFaction: null,
      captureProgress: 0,
      contested: false
    };
  });

  let nextUnitId = 1;
  const units: FrontlineUnit[] = def.startingUnits.map((u) => {
    const pos = cellToWorld(u.col, u.row);
    const st = UNIT_STATS[u.unitClass];
    return {
      id: nextUnitId++,
      faction: u.faction,
      unitClass: u.unitClass,
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      angle: u.faction === 'blue' ? 0 : Math.PI,
      hp: st.maxHp,
      maxHp: st.maxHp,
      waypoints: [],
      supplied: true,
      inCombatTimer: 0,
      fireCooldown: 0,
      targetId: null
    };
  });

  const sim: FrontlineSim = {
    scenarioId: def.id,
    scenarioIndex: def.index,
    scenarioName: def.name,
    difficulty,
    cols: GRID_COLS,
    rows: GRID_ROWS,
    cellSize: CELL_SIZE,
    worldW: WORLD_W,
    worldH: WORLD_H,
    terrain,
    cities,
    units,
    tracers: [],
    ripples: [],
    sparks: [],
    events: [],
    nextUnitId,
    elapsed: 0,
    supplyTimer: 0,
    aiTimer: 0.4,
    airstrikeCharge: 0.25,
    status: 'playing',
    blueSupplyCells: new Uint8Array(GRID_COLS * GRID_ROWS),
    redSupplyCells: new Uint8Array(GRID_COLS * GRID_ROWS),
    stats: {
      blueLost: 0,
      redLost: 0,
      citiesCaptured: 0
    }
  };

  computeSupply(sim);
  return sim;
}

/** Lightweight grid BFS pathfinder for smart navigation through bridges & mountain passes */
export function findGridPath(sim: FrontlineSim, start: Vec2, goal: Vec2): Vec2[] {
  const sc = worldToCell(start.x, start.y);
  const gc = worldToCell(goal.x, goal.y);
  const total = sim.cols * sim.rows;
  const startIdx = sc.row * sim.cols + sc.col;
  let goalIdx = gc.row * sim.cols + gc.col;

  // If goal cell is impassable, snap to nearest passable neighbor within 3 cells
  if (!isPassableTerrain(sim.terrain[goalIdx])) {
    let bestDist = Infinity;
    let bestIdx = -1;
    for (let dr = -3; dr <= 3; dr++) {
      for (let dc = -3; dc <= 3; dc++) {
        const nr = gc.row + dr;
        const nc = gc.col + dc;
        if (nr < 0 || nr >= sim.rows || nc < 0 || nc >= sim.cols) continue;
        const nIdx = nr * sim.cols + nc;
        if (isPassableTerrain(sim.terrain[nIdx])) {
          const d = dr * dr + dc * dc;
          if (d < bestDist) {
            bestDist = d;
            bestIdx = nIdx;
          }
        }
      }
    }
    if (bestIdx === -1) return [];
    goalIdx = bestIdx;
  }

  if (startIdx === goalIdx) {
    return [{ x: goal.x, y: goal.y }];
  }

  const visited = new Uint8Array(total);
  const parent = new Int32Array(total).fill(-1);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  visited[startIdx] = 1;
  queue[tail++] = startIdx;

  // 8-directional movement (diagonals require orthogonal passability to avoid corner cutting)
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1]
  ];

  let found = false;
  while (head < tail) {
    const cur = queue[head++];
    if (cur === goalIdx) {
      found = true;
      break;
    }
    const cr = Math.floor(cur / sim.cols);
    const cc = cur % sim.cols;

    for (let i = 0; i < dirs.length; i++) {
      const dc = dirs[i][0];
      const dr = dirs[i][1];
      const nc = cc + dc;
      const nr = cr + dr;
      if (nc < 0 || nc >= sim.cols || nr < 0 || nr >= sim.rows) continue;
      const nIdx = nr * sim.cols + nc;
      if (visited[nIdx]) continue;
      if (!isPassableTerrain(sim.terrain[nIdx])) continue;
      if (dc !== 0 && dr !== 0) {
        if (
          !isPassableTerrain(sim.terrain[cr * sim.cols + nc]) ||
          !isPassableTerrain(sim.terrain[nr * sim.cols + cc])
        ) {
          continue;
        }
      }
      visited[nIdx] = 1;
      parent[nIdx] = cur;
      queue[tail++] = nIdx;
    }
  }

  if (!found) return [];

  const rev: Vec2[] = [];
  let cur = goalIdx;
  while (cur !== -1 && cur !== startIdx) {
    const r = Math.floor(cur / sim.cols);
    const c = cur % sim.cols;
    rev.push(cellToWorld(c, r));
    cur = parent[cur];
  }
  rev.reverse();

  // Thin waypoints so movement is smooth and responsive
  const smoothed: Vec2[] = [];
  for (let i = 0; i < rev.length; i++) {
    if (i === rev.length - 1 || i % 2 === 1) {
      smoothed.push(rev[i]);
    }
  }
  if (smoothed.length > 0 && isPassable(sim, goal.x, goal.y)) {
    smoothed[smoothed.length - 1] = { x: goal.x, y: goal.y };
  }
  return smoothed;
}

/** Issue a move order (either a single destination with auto-pathing, or a drawn multi-point path) */
export function issueMoveOrder(
  sim: FrontlineSim,
  unitIds: number[],
  waypoints: Vec2[],
  usePathfinding = false
): void {
  if (waypoints.length === 0 || unitIds.length === 0) return;

  const idSet = new Set(unitIds);
  const targets = sim.units.filter((u) => idSet.has(u.id));
  if (targets.length === 0) return;

  const count = targets.length;
  for (let i = 0; i < count; i++) {
    const u = targets[i];
    // Slight formation offset when ordering multiple units to one spot
    const spreadAngle = (i / Math.max(1, count)) * Math.PI * 2;
    const spreadDist = count > 1 ? Math.min(22, 9 + count * 1.4) : 0;
    const offsetX = Math.cos(spreadAngle) * spreadDist;
    const offsetY = Math.sin(spreadAngle) * spreadDist;

    if (usePathfinding && waypoints.length === 1) {
      const dest = {
        x: Math.max(12, Math.min(sim.worldW - 12, waypoints[0].x + offsetX)),
        y: Math.max(12, Math.min(sim.worldH - 12, waypoints[0].y + offsetY))
      };
      const path = findGridPath(sim, { x: u.x, y: u.y }, isPassable(sim, dest.x, dest.y) ? dest : waypoints[0]);
      if (path.length > 0) {
        u.waypoints = path;
      }
    } else {
      const pts: Vec2[] = [];
      for (let w = 0; w < waypoints.length; w++) {
        const pt = waypoints[w];
        const isLast = w === waypoints.length - 1;
        const tx = Math.max(12, Math.min(sim.worldW - 12, pt.x + (isLast ? offsetX : 0)));
        const ty = Math.max(12, Math.min(sim.worldH - 12, pt.y + (isLast ? offsetY : 0)));
        if (isPassable(sim, tx, ty)) {
          pts.push({ x: tx, y: ty });
        } else if (isPassable(sim, pt.x, pt.y)) {
          pts.push({ x: pt.x, y: pt.y });
        }
      }
      if (pts.length > 0) {
        u.waypoints = pts;
      }
    }
  }
}

export function stopUnits(sim: FrontlineSim, unitIds: number[]): void {
  const idSet = new Set(unitIds);
  for (const u of sim.units) {
    if (idSet.has(u.id)) {
      u.waypoints = [];
    }
  }
}

export function toggleCityProduction(sim: FrontlineSim, cityId: string, faction: 'blue' | 'red' = 'blue'): UnitClass | null {
  const city = sim.cities.find((c) => c.id === cityId);
  if (!city || city.owner !== faction) return null;
  city.producing = city.producing === 'light' ? 'heavy' : 'light';
  return city.producing;
}

function spawnSparks(
  sim: FrontlineSim,
  x: number,
  y: number,
  count: number,
  colors: string[],
  speedMin: number,
  speedMax: number,
  ttlMin: number,
  ttlMax: number,
  size = 2.2
): void {
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = speedMin + Math.random() * (speedMax - speedMin);
    const ttl = ttlMin + Math.random() * (ttlMax - ttlMin);
    sim.sparks.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      color: colors[Math.floor(Math.random() * colors.length)],
      ttl,
      maxTtl: ttl,
      size: size * (0.75 + Math.random() * 0.5)
    });
  }
}

/** Deploy rechargeable Tactical Air-Strike / Artillery Barrage at world coordinates (x, y) */
export function deployAirstrike(sim: FrontlineSim, x: number, y: number): boolean {
  if (sim.status !== 'playing' || sim.airstrikeCharge < 1) return false;
  const cx = Math.max(8, Math.min(sim.worldW - 8, x));
  const cy = Math.max(8, Math.min(sim.worldH - 8, y));

  sim.airstrikeCharge = 0;

  let hitCount = 0;
  for (let i = sim.units.length - 1; i >= 0; i--) {
    const u = sim.units[i];
    if (u.faction !== 'red') continue;
    const dist = Math.hypot(u.x - cx, u.y - cy);
    if (dist <= AIRSTRIKE_RADIUS) {
      const falloff = dist <= AIRSTRIKE_RADIUS * 0.55 ? 1 : 1 - 0.45 * ((dist - AIRSTRIKE_RADIUS * 0.55) / (AIRSTRIKE_RADIUS * 0.45));
      u.hp -= AIRSTRIKE_DAMAGE * falloff;
      u.inCombatTimer = 2.6;
      hitCount++;
      if (u.hp <= 0) {
        sim.stats.redLost++;
        sim.ripples.push({
          x: u.x,
          y: u.y,
          color: '#f87171',
          ttl: 0.45,
          maxTtl: 0.45,
          maxRadius: u.unitClass === 'heavy' ? 30 : 22
        });
        spawnSparks(sim, u.x, u.y, 7, ['#fde047', '#fb923c', '#f87171', '#ffffff'], 35, 95, 0.2, 0.36, 2.4);
        sim.events.push({ type: 'unit-destroyed', faction: 'red', x: u.x, y: u.y });
        sim.units.splice(i, 1);
      }
    }
  }

  // Layered glowing blast shockwaves + burst sparks
  sim.ripples.push(
    {
      x: cx,
      y: cy,
      color: '#f97316',
      ttl: 0.65,
      maxTtl: 0.65,
      maxRadius: AIRSTRIKE_RADIUS + 14,
      filled: true
    },
    {
      x: cx,
      y: cy,
      color: '#fde047',
      ttl: 0.42,
      maxTtl: 0.42,
      maxRadius: AIRSTRIKE_RADIUS * 0.72,
      filled: true
    }
  );
  spawnSparks(sim, cx, cy, 18, ['#ffffff', '#fef08a', '#fb923c', '#ef4444'], 45, 145, 0.25, 0.52, 2.8);

  sim.events.push({
    type: 'airstrike',
    faction: 'blue',
    x: cx,
    y: cy,
    label: hitCount > 0 ? `Barrage hit ${hitCount} division${hitCount > 1 ? 's' : ''}!` : 'Artillery Barrage!'
  });

  return true;
}

/** Real HOI4-style supply connectivity BFS avoiding mountains, water, and enemy ZOC */
export function computeSupply(sim: FrontlineSim): void {
  computeFactionSupply(sim, 'blue', sim.blueSupplyCells);
  computeFactionSupply(sim, 'red', sim.redSupplyCells);
}

function computeFactionSupply(sim: FrontlineSim, faction: 'blue' | 'red', outCells: Uint8Array): void {
  const total = sim.cols * sim.rows;
  outCells.fill(0);

  const enemy = faction === 'blue' ? 'red' : 'blue';
  const stats = getFactionStats(sim, faction);
  const overCap = stats.supplyUsed > stats.supplyCap;

  // Build blocked mask for enemy ZOC
  const zocBlocked = new Uint8Array(total);
  const zocSq = ENEMY_ZOC_RADIUS * ENEMY_ZOC_RADIUS;

  for (const eu of sim.units) {
    if (eu.faction !== enemy) continue;
    const ec = worldToCell(eu.x, eu.y);
    const span = Math.ceil(ENEMY_ZOC_RADIUS / CELL_SIZE) + 1;
    for (let dr = -span; dr <= span; dr++) {
      for (let dc = -span; dc <= span; dc++) {
        const nr = ec.row + dr;
        const nc = ec.col + dc;
        if (nr < 0 || nr >= sim.rows || nc < 0 || nc >= sim.cols) continue;
        const center = cellToWorld(nc, nr);
        const dx = center.x - eu.x;
        const dy = center.y - eu.y;
        if (dx * dx + dy * dy <= zocSq) {
          zocBlocked[nr * sim.cols + nc] = 1;
        }
      }
    }
  }

  // BFS from all owned cities
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  for (const city of sim.cities) {
    if (city.owner !== faction) continue;
    const cc = worldToCell(city.x, city.y);
    const idx = cc.row * sim.cols + cc.col;
    if (!outCells[idx]) {
      outCells[idx] = 1;
      queue[tail++] = idx;
    }
  }

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
  ];

  while (head < tail) {
    const cur = queue[head++];
    const cr = Math.floor(cur / sim.cols);
    const cc = cur % sim.cols;

    for (let i = 0; i < 4; i++) {
      const nc = cc + dirs[i][0];
      const nr = cr + dirs[i][1];
      if (nc < 0 || nc >= sim.cols || nr < 0 || nr >= sim.rows) continue;
      const nIdx = nr * sim.cols + nc;
      if (outCells[nIdx]) continue;
      if (!isPassableTerrain(sim.terrain[nIdx])) continue;
      if (zocBlocked[nIdx]) continue;
      outCells[nIdx] = 1;
      queue[tail++] = nIdx;
    }
  }

  // Update each unit's supplied flag
  for (const u of sim.units) {
    if (u.faction !== faction) continue;
    const prev = u.supplied;
    if (overCap || stats.cities === 0) {
      u.supplied = false;
    } else {
      const uc = worldToCell(u.x, u.y);
      const uIdx = uc.row * sim.cols + uc.col;
      // Unit is supplied if its cell OR an immediately adjacent passable cell is supplied (so frontline units engaging enemies don't lose supply merely by standing next to an enemy unless truly cut off behind them)
      let hasSupply = outCells[uIdx] === 1;
      if (!hasSupply) {
        for (let i = 0; i < 4; i++) {
          const nc = uc.col + dirs[i][0];
          const nr = uc.row + dirs[i][1];
          if (nc < 0 || nc >= sim.cols || nr < 0 || nr >= sim.rows) continue;
          if (outCells[nr * sim.cols + nc] === 1) {
            hasSupply = true;
            break;
          }
        }
      }
      u.supplied = hasSupply;
    }
    if (prev && !u.supplied && u.faction === 'red') {
      sim.events.push({ type: 'encircled', faction: 'red', x: u.x, y: u.y });
    }
  }
}

function updateCities(sim: FrontlineSim, dt: number): void {
  const diffCfg = DIFFICULTY_CONFIG[sim.difficulty];

  const blueStats = getFactionStats(sim, 'blue');
  const redStats = getFactionStats(sim, 'red');
  let blueUsed = blueStats.supplyUsed;
  let redUsed = redStats.supplyUsed;

  const capSq = CITY_CAPTURE_RADIUS * CITY_CAPTURE_RADIUS;

  for (const city of sim.cities) {
    // 1. Check capture presence
    let blueNear = 0;
    let redNear = 0;
    for (const u of sim.units) {
      const dx = u.x - city.x;
      const dy = u.y - city.y;
      if (dx * dx + dy * dy <= capSq) {
        if (u.faction === 'blue') blueNear++;
        else redNear++;
      }
    }

    city.contested = blueNear > 0 && redNear > 0;
    if (!city.contested) {
      const occupier: Faction | null = blueNear > 0 ? 'blue' : redNear > 0 ? 'red' : null;
      if (occupier && occupier !== city.owner) {
        if (city.captureFaction === occupier) {
          city.captureProgress += dt / CAPTURE_TIME;
        } else {
          city.captureFaction = occupier;
          city.captureProgress = dt / CAPTURE_TIME;
        }
        if (city.captureProgress >= 1) {
          const prevOwner = city.owner;
          city.owner = occupier;
          city.captureFaction = null;
          city.captureProgress = 0;
          city.prodProgress = 0;
          if (occupier === 'blue') {
            sim.stats.citiesCaptured++;
          }
          sim.ripples.push({
            x: city.x,
            y: city.y,
            color: occupier === 'blue' ? '#38bdf8' : '#f87171',
            ttl: 0.75,
            maxTtl: 0.75,
            maxRadius: 56
          });
          sim.events.push({
            type: 'capture',
            faction: occupier,
            x: city.x,
            y: city.y,
            label: `${city.name} captured${prevOwner === 'neutral' ? '' : '!'}`
          });
          // Recompute supply immediately on city flip
          sim.supplyTimer = SUPPLY_INTERVAL;
        }
      } else {
        // Decay capture progress when uncontested by an enemy
        city.captureProgress = Math.max(0, city.captureProgress - dt * 0.45);
        if (city.captureProgress === 0) city.captureFaction = null;
      }
    }

    // 2. Unit production
    if (city.owner === 'neutral') continue;
    const uStats = UNIT_STATS[city.producing];
    const used = city.owner === 'blue' ? blueUsed : redUsed;
    const cap = city.owner === 'blue' ? blueStats.supplyCap : redStats.supplyCap;

    if (used + uStats.supplyCost <= cap && !city.contested) {
      const rateMult = city.owner === 'red' ? diffCfg.aiProdMult : 1.0;
      city.prodProgress += (dt * rateMult) / uStats.prodTime;
      if (city.prodProgress >= 1) {
        city.prodProgress = 0;
        // Spawn unit near city on a passable spot
        const spawnAngle = (sim.nextUnitId * 2.399) % (Math.PI * 2);
        let sx = city.x + Math.cos(spawnAngle) * 18;
        let sy = city.y + Math.sin(spawnAngle) * 18;
        if (!isPassable(sim, sx, sy)) {
          sx = city.x;
          sy = city.y;
        }
        sim.units.push({
          id: sim.nextUnitId++,
          faction: city.owner,
          unitClass: city.producing,
          x: sx,
          y: sy,
          vx: 0,
          vy: 0,
          angle: city.owner === 'blue' ? 0 : Math.PI,
          hp: uStats.maxHp,
          maxHp: uStats.maxHp,
          waypoints: [],
          supplied: true,
          inCombatTimer: 0,
          fireCooldown: 0,
          targetId: null
        });
        if (city.owner === 'blue') blueUsed += uStats.supplyCost;
        else redUsed += uStats.supplyCost;
      }
    }
  }
}

function updateMovement(sim: FrontlineSim, dt: number): void {
  const n = sim.units.length;
  for (let i = 0; i < n; i++) {
    const u = sim.units[i];
    const st = UNIT_STATS[u.unitClass];
    const terrain = getTerrainAt(sim, u.x, u.y);

    let speed = st.speed;
    if (terrain === 'forest') speed *= st.forestSpeedMult;
    if (!u.supplied) speed *= 0.7; // 30% slower when unsupplied

    let desireX = 0;
    let desireY = 0;

    if (u.waypoints.length > 0) {
      const wp = u.waypoints[0];
      const dx = wp.x - u.x;
      const dy = wp.y - u.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= 9) {
        u.waypoints.shift();
      } else {
        desireX = (dx / dist) * speed;
        desireY = (dy / dist) * speed;
        u.angle = Math.atan2(dy, dx);
      }
    }

    // Soft separation from overlapping units
    let sepX = 0;
    let sepY = 0;
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const o = sim.units[j];
      const dx = u.x - o.x;
      const dy = u.y - o.y;
      const minDist = st.radius + UNIT_STATS[o.unitClass].radius + 3;
      const distSq = dx * dx + dy * dy;
      if (distSq > 0.001 && distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq);
        const push = ((minDist - dist) / minDist) * 48;
        sepX += (dx / dist) * push;
        sepY += (dy / dist) * push;
      }
    }

    const vx = desireX + sepX;
    const vy = desireY + sepY;
    u.vx = vx;
    u.vy = vy;

    const nx = u.x + vx * dt;
    const ny = u.y + vy * dt;

    // Slide smoothly along impassable terrain edges
    if (isPassable(sim, nx, ny)) {
      u.x = nx;
      u.y = ny;
    } else if (isPassable(sim, nx, u.y)) {
      u.x = nx;
    } else if (isPassable(sim, u.x, ny)) {
      u.y = ny;
    } else if (u.waypoints.length > 0) {
      // Blocked directly; drop stuck waypoint if very close
      const wp = u.waypoints[0];
      if (Math.hypot(wp.x - u.x, wp.y - u.y) < 24) {
        u.waypoints.shift();
      }
    }
  }
}

function updateCombatAndAttrition(sim: FrontlineSim, dt: number): void {
  const diffCfg = DIFFICULTY_CONFIG[sim.difficulty];
  const blueCities = sim.cities.filter((c) => c.owner === 'blue').length;
  const redCities = sim.cities.filter((c) => c.owner === 'red').length;

  for (const u of sim.units) {
    u.inCombatTimer = Math.max(0, u.inCombatTimer - dt);
    u.fireCooldown = Math.max(0, u.fireCooldown - dt);
    u.targetId = null;

    const st = UNIT_STATS[u.unitClass];

    // Unsupplied attrition
    if (!u.supplied) {
      const noCityMult = (u.faction === 'blue' ? blueCities : redCities) === 0 ? 2.0 : 1.0;
      u.hp -= st.attritionDps * noCityMult * dt;
    }

    // Find closest enemy within range
    let bestTarget: FrontlineUnit | null = null;
    let bestDistSq = st.range * st.range;
    for (const o of sim.units) {
      if (o.faction === u.faction || o.hp <= 0) continue;
      const dx = o.x - u.x;
      const dy = o.y - u.y;
      const dSq = dx * dx + dy * dy;
      if (dSq <= bestDistSq) {
        bestDistSq = dSq;
        bestTarget = o;
      }
    }

    if (bestTarget) {
      u.targetId = bestTarget.id;
      u.inCombatTimer = 2.6;
      bestTarget.inCombatTimer = 2.6;

      let dps = st.dps;
      if (!u.supplied) dps *= 0.55; // -45% damage when unsupplied!
      if (u.faction === 'red') dps *= diffCfg.aiDamageMult;

      // Target terrain defense
      const targetTerrain = getTerrainAt(sim, bestTarget.x, bestTarget.y);
      if (targetTerrain === 'forest') dps *= 0.65; // +35% defense in forests!
      else if (targetTerrain === 'bridge') dps *= 1.15; // exposed on bridges

      bestTarget.hp -= dps * dt;

      if (u.fireCooldown <= 0) {
        u.fireCooldown = u.unitClass === 'heavy' ? 0.52 : 0.34;
        const hitX = bestTarget.x + (Math.random() - 0.5) * 6;
        const hitY = bestTarget.y + (Math.random() - 0.5) * 6;
        sim.tracers.push({
          x1: u.x,
          y1: u.y,
          x2: hitX,
          y2: hitY,
          color: u.faction === 'blue' ? '#7dd3fc' : '#fca5a5',
          ttl: 0.14,
          maxTtl: 0.14
        });
        // Crisp combat clash sparks on impact
        spawnSparks(
          sim,
          hitX,
          hitY,
          u.unitClass === 'heavy' ? 4 : 3,
          ['#ffffff', '#fde047', '#fb923c'],
          28,
          78,
          0.14,
          0.26,
          u.unitClass === 'heavy' ? 2.4 : 1.9
        );
      }
    } else if (u.supplied && u.inCombatTimer <= 0 && u.hp < u.maxHp) {
      // Supplied divisions slowly reinforce when out of combat
      u.hp = Math.min(u.maxHp, u.hp + 4.5 * dt);
    }
  }

  // Remove destroyed units
  for (let i = sim.units.length - 1; i >= 0; i--) {
    const u = sim.units[i];
    if (u.hp <= 0) {
      if (u.faction === 'blue') sim.stats.blueLost++;
      else sim.stats.redLost++;
      sim.ripples.push({
        x: u.x,
        y: u.y,
        color: u.faction === 'blue' ? '#60a5fa' : '#f87171',
        ttl: 0.45,
        maxTtl: 0.45,
        maxRadius: u.unitClass === 'heavy' ? 30 : 22
      });
      spawnSparks(
        sim,
        u.x,
        u.y,
        u.unitClass === 'heavy' ? 10 : 7,
        u.faction === 'blue' ? ['#ffffff', '#7dd3fc', '#fde047'] : ['#ffffff', '#fca5a5', '#fb923c'],
        35,
        95,
        0.18,
        0.36,
        2.3
      );
      sim.events.push({ type: 'unit-destroyed', faction: u.faction, x: u.x, y: u.y });
      sim.units.splice(i, 1);
    }
  }
}

function updateAI(sim: FrontlineSim): void {
  const diffCfg = DIFFICULTY_CONFIG[sim.difficulty];
  const redUnits = sim.units.filter((u) => u.faction === 'red');
  const blueUnits = sim.units.filter((u) => u.faction === 'blue');
  const redCities = sim.cities.filter((c) => c.owner === 'red');
  const neutralCities = sim.cities.filter((c) => c.owner === 'neutral');
  const blueCities = sim.cities.filter((c) => c.owner === 'blue');

  // 1. Balance Red city production (Light for expansion/flanking, Heavy for frontline punch)
  const redLights = redUnits.filter((u) => u.unitClass === 'light').length;
  const redHeavies = redUnits.filter((u) => u.unitClass === 'heavy').length;
  for (const city of redCities) {
    if (neutralCities.length >= 2 && redLights < 4) {
      city.producing = 'light';
    } else if (redHeavies * 2 < redLights) {
      city.producing = 'heavy';
    } else {
      city.producing = 'light';
    }
  }

  // 2. Identify threatened Red cities
  const threatenedCities = redCities.filter((c) =>
    blueUnits.some((bu) => Math.hypot(bu.x - c.x, bu.y - c.y) < 135)
  );

  // Track how many Red units are already heading to each city
  const assignedCounts = new Map<string, number>();

  for (const u of redUnits) {
    // Let units finish short moves if already close to a target unless a city is under threat
    const isIdle = u.waypoints.length === 0;
    const isLowHp = u.hp < u.maxHp * 0.35;

    // Retreat badly damaged units back toward nearest safe Red city
    if (isLowHp && redCities.length > 0 && u.supplied) {
      let safeCity = redCities[0];
      let bestDist = Infinity;
      for (const rc of redCities) {
        const d = Math.hypot(rc.x - u.x, rc.y - u.y);
        if (d < bestDist) {
          bestDist = d;
          safeCity = rc;
        }
      }
      if (bestDist > 36) {
        issueMoveOrder(sim, [u.id], [{ x: safeCity.x, y: safeCity.y }], true);
      }
      continue;
    }

    // If unsupplied, urgently push toward nearest Red city to break out of encirclement
    if (!u.supplied && redCities.length > 0) {
      let nearest = redCities[0];
      let bestDist = Infinity;
      for (const rc of redCities) {
        const d = Math.hypot(rc.x - u.x, rc.y - u.y);
        if (d < bestDist) {
          bestDist = d;
          nearest = rc;
        }
      }
      issueMoveOrder(sim, [u.id], [{ x: nearest.x, y: nearest.y }], true);
      continue;
    }

    // Only reissue orders to idle units or periodically refresh active maneuvers
    if (!isIdle && u.waypoints.length > 1 && Math.random() > 0.25) continue;

    let bestScore = -Infinity;
    let bestTarget: Vec2 | null = null;
    let bestKey = '';

    // Option A: Defend threatened Red cities
    for (const tc of threatenedCities) {
      const dist = Math.hypot(tc.x - u.x, tc.y - u.y);
      const assigned = assignedCounts.get(tc.id) ?? 0;
      const score = 150 - dist * 0.25 - assigned * 42;
      if (score > bestScore) {
        bestScore = score;
        bestTarget = { x: tc.x, y: tc.y };
        bestKey = tc.id;
      }
    }

    // Option B: Capture neutral cities (high priority for Light units)
    for (const nc of neutralCities) {
      const dist = Math.hypot(nc.x - u.x, nc.y - u.y);
      const assigned = assignedCounts.get(nc.id) ?? 0;
      const lightBonus = u.unitClass === 'light' ? 28 : 0;
      const score = 135 + lightBonus - dist * 0.24 - assigned * 55;
      if (score > bestScore) {
        bestScore = score;
        bestTarget = { x: nc.x, y: nc.y };
        bestKey = nc.id;
      }
    }

    // Option C: Attack or flank weakly defended Blue cities
    for (const bc of blueCities) {
      const dist = Math.hypot(bc.x - u.x, bc.y - u.y);
      const defenders = blueUnits.filter((bu) => Math.hypot(bu.x - bc.x, bu.y - bc.y) < 110).length;
      const assigned = assignedCounts.get(bc.id) ?? 0;
      const flankBonus = defenders === 0 ? 55 * diffCfg.aiFlankWeight : -defenders * 22;
      const heavyBonus = u.unitClass === 'heavy' && defenders > 0 ? 18 : 0;
      const score = 110 + flankBonus + heavyBonus - dist * 0.18 - assigned * 26;
      if (score > bestScore) {
        bestScore = score;
        bestTarget = { x: bc.x, y: bc.y };
        bestKey = bc.id;
      }
    }

    // Option D: Hunt lone/unsupplied Blue units if no cities left
    if (!bestTarget && blueUnits.length > 0) {
      let nearestBlue = blueUnits[0];
      let minD = Infinity;
      for (const bu of blueUnits) {
        const d = Math.hypot(bu.x - u.x, bu.y - u.y);
        if (d < minD) {
          minD = d;
          nearestBlue = bu;
        }
      }
      bestTarget = { x: nearestBlue.x, y: nearestBlue.y };
    }

    if (bestTarget) {
      if (bestKey) assignedCounts.set(bestKey, (assignedCounts.get(bestKey) ?? 0) + 1);
      issueMoveOrder(sim, [u.id], [bestTarget], true);
    }
  }
}

export function stepFrontline(sim: FrontlineSim, dtRaw: number): void {
  if (sim.status !== 'playing') return;
  const dt = Math.min(0.08, Math.max(0, dtRaw));
  if (dt <= 0) return;

  sim.elapsed += dt;
  sim.events = [];

  // Decay visual effects
  for (let i = sim.tracers.length - 1; i >= 0; i--) {
    sim.tracers[i].ttl -= dt;
    if (sim.tracers[i].ttl <= 0) sim.tracers.splice(i, 1);
  }
  for (let i = sim.ripples.length - 1; i >= 0; i--) {
    sim.ripples[i].ttl -= dt;
    if (sim.ripples[i].ttl <= 0) sim.ripples.splice(i, 1);
  }
  for (let i = sim.sparks.length - 1; i >= 0; i--) {
    const sp = sim.sparks[i];
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    sp.vx *= 0.92;
    sp.vy *= 0.92;
    sp.ttl -= dt;
    if (sp.ttl <= 0) sim.sparks.splice(i, 1);
  }

  // Charge Tactical Air-Strike while Blue holds at least one city
  if (sim.airstrikeCharge < 1 && sim.cities.some((c) => c.owner === 'blue')) {
    sim.airstrikeCharge = Math.min(1, sim.airstrikeCharge + dt / AIRSTRIKE_CHARGE_TIME);
  }

  // Update simulation systems
  updateCities(sim, dt);
  updateMovement(sim, dt);
  updateCombatAndAttrition(sim, dt);

  // Supply check every 0.4s
  sim.supplyTimer += dt;
  if (sim.supplyTimer >= SUPPLY_INTERVAL) {
    sim.supplyTimer = 0;
    computeSupply(sim);
  }

  // AI commander tick
  sim.aiTimer -= dt;
  if (sim.aiTimer <= 0) {
    sim.aiTimer = DIFFICULTY_CONFIG[sim.difficulty].aiInterval;
    updateAI(sim);
  }

  // Victory / Defeat checks
  const blueStats = getFactionStats(sim, 'blue');
  const redStats = getFactionStats(sim, 'red');
  if (redStats.cities === 0 && redStats.unitCount === 0) {
    sim.status = 'victory';
    sim.events.push({ type: 'victory' });
  } else if (blueStats.cities === 0 && blueStats.unitCount === 0) {
    sim.status = 'defeat';
    sim.events.push({ type: 'defeat' });
  }
}
