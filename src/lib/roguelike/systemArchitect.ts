// System Architect — Real-time network architecture & traffic simulation engine
// Pure TypeScript module (zero Svelte imports)

export type SysNodeKind =
  | 'ingress'
  | 'waf'
  | 'lb'
  | 'cdn'
  | 'app'
  | 'cache'
  | 'queue'
  | 'db';

export type PacketKind = 'get' | 'post' | 'ddos';

export interface NodeLevelSpec {
  capacityRps: number;
  latencyMs: number;
  maxQueue: number;
  hitRate?: number; // 0..1 for CDN & Cache GET hits
}

export interface NodeCatalogEntry {
  kind: SysNodeKind;
  name: string;
  shortLabel: string;
  icon: string;
  color: string;
  accent: string;
  buildable: boolean;
  cost: number;
  upkeepPerSec: number;
  upgradeCosts: [number, number]; // [Lv1->Lv2, Lv2->Lv3]
  levels: [NodeLevelSpec, NodeLevelSpec, NodeLevelSpec];
  role: string;
  tip: string;
}

export interface ContractDef {
  id: string;
  index: number;
  name: string;
  client: string;
  description: string;
  hint: string;
  baseRps: number;
  getRatio: number; // 0..1
  postRatio: number; // 0..1
  ddosRatio: number; // 0..1
  spikeMultiplier: number; // 1 = no spike
  spikeIntervalSec: number;
  spikeDurationSec: number;
  slaUptime: number; // percentage, e.g. 95
  slaLatencyMs: number; // max avg latency in ms
  holdSeconds: number; // 35s
  startingCash: number;
  revenuePerReq: number;
  isSandbox?: boolean;
}

export interface SysNode {
  id: string;
  kind: SysNodeKind;
  col: number;
  row: number;
  level: 1 | 2 | 3;
  fixed: boolean;
  investedCost: number;
  // Runtime metrics
  queueLoad: number; // current queued load units
  loadRatio: number; // smoothed 0..1.5+ load indicator
  recentLoad: number; // decaying RPS estimate
  rrCursor: number; // round-robin cursor for outgoing edges
  servedCount: number;
  blockedCount: number;
  droppedCount: number;
  overloadFlash: number; // 0..1 visual flash timer
  // Buffer for Message Queue node
  bufferedPost: { weight: number; latencyMs: number; optimized: boolean; hops: number }[];
  drainAccum: number;
}

export interface SysEdge {
  id: string;
  from: string;
  to: string;
  recentTraffic: number; // smoothed packets/sec for wire glow
}

export interface TrafficPacket {
  id: number;
  kind: PacketKind;
  from: string;
  to: string;
  progress: number; // 0..1 along edge
  speed: number; // progress units per second
  latencyMs: number;
  weight: number; // logical requests represented
  optimized: boolean; // true once processed by App Server
  hops: number;
}

export interface VisualSpark {
  id: number;
  col: number;
  row: number;
  color: string;
  kind: 'serve' | 'block' | 'drop' | 'upgrade';
  age: number;
  ttl: number;
}

export interface MetricBucket {
  served: number;
  dropped: number;
  ddosBlocked: number;
  latencySum: number;
  latencyWeight: number;
  incoming: number;
}

export interface SlaHistoryPoint {
  uptimePct: number;
  latencyMs: number;
}

export interface SysArchSim {
  contract: ContractDef;
  gridCols: number;
  gridRows: number;
  nodes: SysNode[];
  edges: SysEdge[];
  packets: TrafficPacket[];
  sparks: VisualSpark[];
  cash: number;
  elapsedSec: number;
  slaHoldSec: number;
  status: 'playing' | 'won' | 'bankrupt';
  // Live computed metrics
  uptimePct: number;
  avgLatencyMs: number;
  currentRps: number;
  servedRps: number;
  netCashPerSec: number;
  upkeepPerSec: number;
  revenuePerSec: number;
  spikeActive: boolean;
  ddosActive: boolean;
  // Totals
  totalServed: number;
  totalDropped: number;
  totalDdosBlocked: number;
  peakRps: number;
  // Internal accumulators
  spawnAccum: number;
  nextNodeSeq: number;
  nextPacketSeq: number;
  nextSparkSeq: number;
  bucketTimer: number;
  buckets: MetricBucket[];
  historyTimer: number;
  slaHistory: SlaHistoryPoint[];
  rngState: number;
  // Sandbox overrides
  sandboxRps: number;
  sandboxPostPct: number;
  sandboxDdosPct: number;
}

export interface ActionResult {
  ok: boolean;
  reason?: string;
  node?: SysNode;
  edge?: SysEdge;
  action?: 'connected' | 'disconnected';
  refund?: number;
}

export const GRID_COLS = 7;
export const GRID_ROWS = 5;
export const SLA_HOLD_SECONDS = 35;
export const STORAGE_KEY = 'pocket-sysarch-v1';

const BUCKET_COUNT = 20;
const BUCKET_DURATION = 0.25; // 5s rolling window

export const NODE_CATALOG: Record<SysNodeKind, NodeCatalogEntry> = {
  ingress: {
    kind: 'ingress',
    name: 'Internet Ingress',
    shortLabel: 'NET',
    icon: '🌐',
    color: '#38bdf8',
    accent: '#0284c7',
    buildable: false,
    cost: 0,
    upkeepPerSec: 0,
    upgradeCosts: [0, 0],
    levels: [
      { capacityRps: 999, latencyMs: 2, maxQueue: 999 },
      { capacityRps: 999, latencyMs: 2, maxQueue: 999 },
      { capacityRps: 999, latencyMs: 2, maxQueue: 999 }
    ],
    role: 'Traffic Source',
    tip: 'Emits live GET (Cyan), POST (Amber), and DDoS (Red) packets.'
  },
  waf: {
    kind: 'waf',
    name: 'Firewall (WAF)',
    shortLabel: 'WAF',
    icon: '🛡',
    color: '#f43f5e',
    accent: '#be123c',
    buildable: true,
    cost: 90,
    upkeepPerSec: 1.5,
    upgradeCosts: [110, 175],
    levels: [
      { capacityRps: 80, latencyMs: 7, maxQueue: 20 },
      { capacityRps: 155, latencyMs: 5, maxQueue: 34 },
      { capacityRps: 270, latencyMs: 4, maxQueue: 56 }
    ],
    role: 'DDoS Mitigation',
    tip: 'Scrubs Red DDoS packets cleanly and forwards clean GET/POST traffic.'
  },
  lb: {
    kind: 'lb',
    name: 'Load Balancer',
    shortLabel: 'LB',
    icon: '⚖',
    color: '#818cf8',
    accent: '#4f46e5',
    buildable: true,
    cost: 110,
    upkeepPerSec: 1.8,
    upgradeCosts: [130, 200],
    levels: [
      { capacityRps: 120, latencyMs: 5, maxQueue: 26 },
      { capacityRps: 220, latencyMs: 4, maxQueue: 44 },
      { capacityRps: 380, latencyMs: 3, maxQueue: 72 }
    ],
    role: 'Traffic Distribution',
    tip: 'Balances incoming packets across outgoing wires (least-loaded).'
  },
  cdn: {
    kind: 'cdn',
    name: 'CDN Edge',
    shortLabel: 'CDN',
    icon: '🌍',
    color: '#22d3ee',
    accent: '#0891b2',
    buildable: true,
    cost: 130,
    upkeepPerSec: 2.2,
    upgradeCosts: [155, 240],
    levels: [
      { capacityRps: 75, latencyMs: 8, maxQueue: 18, hitRate: 0.55 },
      { capacityRps: 145, latencyMs: 6, maxQueue: 32, hitRate: 0.65 },
      { capacityRps: 250, latencyMs: 4, maxQueue: 52, hitRate: 0.75 }
    ],
    role: 'Edge GET Cache',
    tip: 'Serves 55%–75% of GET reads instantly at ultra-low latency.'
  },
  app: {
    kind: 'app',
    name: 'App Server',
    shortLabel: 'APP',
    icon: '🖥',
    color: '#34d399',
    accent: '#059669',
    buildable: true,
    cost: 115,
    upkeepPerSec: 2.0,
    upgradeCosts: [140, 215],
    levels: [
      { capacityRps: 42, latencyMs: 20, maxQueue: 16 },
      { capacityRps: 80, latencyMs: 14, maxQueue: 28 },
      { capacityRps: 140, latencyMs: 10, maxQueue: 46 }
    ],
    role: 'Compute & Routing',
    tip: 'Routes GET to Cache/DB, POST to Queue/DB, and halves DB query load.'
  },
  cache: {
    kind: 'cache',
    name: 'Redis Cache',
    shortLabel: 'REDIS',
    icon: '⚡',
    color: '#c084fc',
    accent: '#9333ea',
    buildable: true,
    cost: 145,
    upkeepPerSec: 2.6,
    upgradeCosts: [175, 270],
    levels: [
      { capacityRps: 70, latencyMs: 5, maxQueue: 20, hitRate: 0.7 },
      { capacityRps: 135, latencyMs: 4, maxQueue: 34, hitRate: 0.78 },
      { capacityRps: 230, latencyMs: 3, maxQueue: 54, hitRate: 0.85 }
    ],
    role: 'In-Memory Read Cache',
    tip: 'Instantly serves 70%–85% of GET reads; forwards misses to SQL DB.'
  },
  queue: {
    kind: 'queue',
    name: 'Message Queue',
    shortLabel: 'QUEUE',
    icon: '📨',
    color: '#fbbf24',
    accent: '#d97706',
    buildable: true,
    cost: 135,
    upkeepPerSec: 2.2,
    upgradeCosts: [160, 250],
    levels: [
      { capacityRps: 55, latencyMs: 12, maxQueue: 75 },
      { capacityRps: 105, latencyMs: 9, maxQueue: 135 },
      { capacityRps: 185, latencyMs: 7, maxQueue: 230 }
    ],
    role: 'Write Burst Buffer',
    tip: 'Buffers bursty POST writes so downstream SQL DB never overflows.'
  },
  db: {
    kind: 'db',
    name: 'SQL Database',
    shortLabel: 'SQL',
    icon: '🗄',
    color: '#60a5fa',
    accent: '#2563eb',
    buildable: true,
    cost: 175,
    upkeepPerSec: 3.5,
    upgradeCosts: [210, 320],
    levels: [
      { capacityRps: 26, latencyMs: 32, maxQueue: 18 },
      { capacityRps: 50, latencyMs: 22, maxQueue: 32 },
      { capacityRps: 90, latencyMs: 16, maxQueue: 52 }
    ],
    role: 'Authoritative Sink',
    tip: 'Final sink for POST writes & cache-miss GET reads. Protect from spikes!'
  }
};

export const BUILDABLE_NODE_KINDS: SysNodeKind[] = [
  'waf',
  'lb',
  'cdn',
  'app',
  'cache',
  'queue',
  'db'
];

export const CONTRACTS: ContractDef[] = [
  {
    id: 'indie-blog',
    index: 0,
    name: 'Indie Blog',
    client: 'MarkdownPress',
    description: 'Steady 12 RPS blog traffic. Keep uptime above 95%.',
    hint: 'Wire Ingress → App Server → SQL DB (or add CDN for instant GET hits).',
    baseRps: 12,
    getRatio: 0.9,
    postRatio: 0.1,
    ddosRatio: 0,
    spikeMultiplier: 1,
    spikeIntervalSec: 0,
    spikeDurationSec: 0,
    slaUptime: 95,
    slaLatencyMs: 95,
    holdSeconds: SLA_HOLD_SECONDS,
    startingCash: 450,
    revenuePerReq: 0.85
  },
  {
    id: 'flash-sale',
    index: 1,
    name: 'Flash Sale Store',
    client: 'DropCart',
    description: '28 RPS mixed GET/POST with sudden checkout spikes.',
    hint: 'Use a Load Balancer + App Servers, and buffer POST bursts with a Message Queue.',
    baseRps: 28,
    getRatio: 0.55,
    postRatio: 0.45,
    ddosRatio: 0,
    spikeMultiplier: 1.65,
    spikeIntervalSec: 14,
    spikeDurationSec: 4,
    slaUptime: 96,
    slaLatencyMs: 90,
    holdSeconds: SLA_HOLD_SECONDS,
    startingCash: 700,
    revenuePerReq: 0.6
  },
  {
    id: 'viral-social',
    index: 2,
    name: 'Viral Social Feed',
    client: 'ChirpWave',
    description: '55 RPS read-heavy (85% GET) social feed with viral surges.',
    hint: 'Stack CDN Edge + Redis Cache to absorb 85% GET reads at ultra-low latency.',
    baseRps: 55,
    getRatio: 0.85,
    postRatio: 0.15,
    ddosRatio: 0,
    spikeMultiplier: 1.35,
    spikeIntervalSec: 15,
    spikeDurationSec: 4,
    slaUptime: 96,
    slaLatencyMs: 65,
    holdSeconds: SLA_HOLD_SECONDS,
    startingCash: 860,
    revenuePerReq: 0.45
  },
  {
    id: 'fintech-ledger',
    index: 3,
    name: 'FinTech Ledger',
    client: 'VaultPay',
    description: '40 RPS write-heavy (75% POST) settlement traffic.',
    hint: 'Buffer 75% POST writes via Message Queue into parallel/upgraded SQL DBs.',
    baseRps: 40,
    getRatio: 0.25,
    postRatio: 0.75,
    ddosRatio: 0,
    spikeMultiplier: 1.55,
    spikeIntervalSec: 12,
    spikeDurationSec: 3.5,
    slaUptime: 98,
    slaLatencyMs: 95,
    holdSeconds: SLA_HOLD_SECONDS,
    startingCash: 920,
    revenuePerReq: 0.65
  },
  {
    id: 'ddos-siege',
    index: 4,
    name: 'DDoS Siege',
    client: 'CivicCloud',
    description: '50 RPS under active siege — 35% hostile Red DDoS packets!',
    hint: 'Place a Firewall (WAF) directly after Ingress to scrub Red DDoS before it hits Apps.',
    baseRps: 50,
    getRatio: 0.45,
    postRatio: 0.2,
    ddosRatio: 0.35,
    spikeMultiplier: 1.4,
    spikeIntervalSec: 14,
    spikeDurationSec: 4,
    slaUptime: 96,
    slaLatencyMs: 85,
    holdSeconds: SLA_HOLD_SECONDS,
    startingCash: 940,
    revenuePerReq: 0.65
  },
  {
    id: 'live-stream',
    index: 5,
    name: 'Live Stream Launch',
    client: 'PulseTV',
    description: '95 RPS premiere bursts + 15% DDoS interference.',
    hint: 'WAF → CDN/LB → upgraded Apps + Redis Cache + Message Queue for chat writes.',
    baseRps: 95,
    getRatio: 0.7,
    postRatio: 0.15,
    ddosRatio: 0.15,
    spikeMultiplier: 1.6,
    spikeIntervalSec: 14,
    spikeDurationSec: 4,
    slaUptime: 97,
    slaLatencyMs: 70,
    holdSeconds: SLA_HOLD_SECONDS,
    startingCash: 1350,
    revenuePerReq: 0.42
  },
  {
    id: 'ad-exchange',
    index: 6,
    name: 'Global Ad Exchange',
    client: 'BidPulse RTB',
    description: '135 RPS real-time bidding with strict 45ms latency SLA!',
    hint: 'Upgrade CDN, LB, and Redis Cache to Lv.3 to keep average latency under 45ms.',
    baseRps: 135,
    getRatio: 0.75,
    postRatio: 0.2,
    ddosRatio: 0.05,
    spikeMultiplier: 1.35,
    spikeIntervalSec: 13,
    spikeDurationSec: 3.5,
    slaUptime: 98,
    slaLatencyMs: 45,
    holdSeconds: SLA_HOLD_SECONDS,
    startingCash: 1750,
    revenuePerReq: 0.36
  },
  {
    id: 'hyperscale-cloud',
    index: 7,
    name: 'Hyperscale Cloud',
    client: 'AetherCore',
    description: '190 RPS heavy mixed traffic, relentless DDoS waves & spikes!',
    hint: 'Full hyperscale mesh: Lv.3 WAF → CDN + LB → parallel Apps → Redis + Queue → sharded SQL.',
    baseRps: 190,
    getRatio: 0.55,
    postRatio: 0.25,
    ddosRatio: 0.2,
    spikeMultiplier: 1.55,
    spikeIntervalSec: 12,
    spikeDurationSec: 4,
    slaUptime: 98,
    slaLatencyMs: 55,
    holdSeconds: SLA_HOLD_SECONDS,
    startingCash: 2400,
    revenuePerReq: 0.34
  }
];

export const SANDBOX_CONTRACT: ContractDef = {
  id: 'sandbox',
  index: -1,
  name: 'Sandbox Lab',
  client: 'Open Architecture',
  description: 'Unlimited experimentation. Tune live RPS, POST ratio, and DDoS waves freely.',
  hint: 'Test any topology with generous funding and live traffic sliders.',
  baseRps: 60,
  getRatio: 0.65,
  postRatio: 0.25,
  ddosRatio: 0.1,
  spikeMultiplier: 1.3,
  spikeIntervalSec: 18,
  spikeDurationSec: 4,
  slaUptime: 95,
  slaLatencyMs: 80,
  holdSeconds: SLA_HOLD_SECONDS,
  startingCash: 9999,
  revenuePerReq: 0.5,
  isSandbox: true
};

// Deterministic fast PRNG (Mulberry32 step)
function nextRand(sim: SysArchSim): number {
  let t = (sim.rngState += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function emptyBucket(): MetricBucket {
  return {
    served: 0,
    dropped: 0,
    ddosBlocked: 0,
    latencySum: 0,
    latencyWeight: 0,
    incoming: 0
  };
}

export function getNodeSpec(node: SysNode): NodeLevelSpec {
  return NODE_CATALOG[node.kind].levels[node.level - 1];
}

export function getUpgradeCost(node: SysNode): number | null {
  if (node.fixed || node.level >= 3) return null;
  return NODE_CATALOG[node.kind].upgradeCosts[node.level - 1];
}

export function getSellRefund(node: SysNode): number {
  if (node.fixed) return 0;
  return Math.floor(node.investedCost * 0.7);
}

export function getNodeUpkeep(node: SysNode): number {
  const base = NODE_CATALOG[node.kind].upkeepPerSec;
  if (base === 0) return 0;
  // Level 2 = 1.45x upkeep, Level 3 = 2.0x upkeep (still much more cost-efficient per RPS!)
  const mult = node.level === 1 ? 1 : node.level === 2 ? 1.45 : 2.0;
  return base * mult;
}

export function getContractByIdOrIndex(target: number | string): ContractDef {
  if (target === 'sandbox') return SANDBOX_CONTRACT;
  if (typeof target === 'number') {
    const idx = Math.max(0, Math.min(CONTRACTS.length - 1, Math.floor(target)));
    return CONTRACTS[idx];
  }
  return CONTRACTS.find((c) => c.id === target) ?? CONTRACTS[0];
}

export function createContractSim(target: number | string = 0): SysArchSim {
  const contract = getContractByIdOrIndex(target);
  const ingress: SysNode = {
    id: 'ingress',
    kind: 'ingress',
    col: 0,
    row: Math.floor(GRID_ROWS / 2),
    level: 1,
    fixed: true,
    investedCost: 0,
    queueLoad: 0,
    loadRatio: 0,
    recentLoad: 0,
    rrCursor: 0,
    servedCount: 0,
    blockedCount: 0,
    droppedCount: 0,
    overloadFlash: 0,
    bufferedPost: [],
    drainAccum: 0
  };

  return {
    contract,
    gridCols: GRID_COLS,
    gridRows: GRID_ROWS,
    nodes: [ingress],
    edges: [],
    packets: [],
    sparks: [],
    cash: contract.startingCash,
    elapsedSec: 0,
    slaHoldSec: 0,
    status: 'playing',
    uptimePct: 100,
    avgLatencyMs: 0,
    currentRps: contract.baseRps,
    servedRps: 0,
    netCashPerSec: 0,
    upkeepPerSec: 0,
    revenuePerSec: 0,
    spikeActive: false,
    ddosActive: contract.ddosRatio > 0,
    totalServed: 0,
    totalDropped: 0,
    totalDdosBlocked: 0,
    peakRps: 0,
    spawnAccum: 0,
    nextNodeSeq: 1,
    nextPacketSeq: 1,
    nextSparkSeq: 1,
    bucketTimer: 0,
    buckets: Array.from({ length: BUCKET_COUNT }, emptyBucket),
    historyTimer: 0,
    slaHistory: [{ uptimePct: 100, latencyMs: 0 }],
    rngState: (contract.index + 7) * 2654435761,
    sandboxRps: SANDBOX_CONTRACT.baseRps,
    sandboxPostPct: 25,
    sandboxDdosPct: 10
  };
}

export function findNodeAt(sim: SysArchSim, col: number, row: number): SysNode | undefined {
  return sim.nodes.find((n) => n.col === col && n.row === row);
}

export function getNodeById(sim: SysArchSim, id: string): SysNode | undefined {
  return sim.nodes.find((n) => n.id === id);
}

export function addNode(
  sim: SysArchSim,
  kind: SysNodeKind,
  col: number,
  row: number
): ActionResult {
  const entry = NODE_CATALOG[kind];
  if (!entry || !entry.buildable) {
    return { ok: false, reason: 'Cannot build this node type.' };
  }
  if (col < 0 || col >= sim.gridCols || row < 0 || row >= sim.gridRows) {
    return { ok: false, reason: 'Out of blueprint bounds.' };
  }
  if (findNodeAt(sim, col, row)) {
    return { ok: false, reason: 'Cell is already occupied.' };
  }
  if (sim.cash < entry.cost) {
    return { ok: false, reason: `Need $${entry.cost} to deploy ${entry.name}.` };
  }

  sim.cash -= entry.cost;
  const node: SysNode = {
    id: `${kind}-${sim.nextNodeSeq++}`,
    kind,
    col,
    row,
    level: 1,
    fixed: false,
    investedCost: entry.cost,
    queueLoad: 0,
    loadRatio: 0,
    recentLoad: 0,
    rrCursor: 0,
    servedCount: 0,
    blockedCount: 0,
    droppedCount: 0,
    overloadFlash: 0,
    bufferedPost: [],
    drainAccum: 0
  };
  sim.nodes.push(node);
  pushSpark(sim, col, row, entry.color, 'upgrade');
  return { ok: true, node };
}

export function removeNode(sim: SysArchSim, nodeId: string): ActionResult {
  const idx = sim.nodes.findIndex((n) => n.id === nodeId);
  if (idx === -1) return { ok: false, reason: 'Node not found.' };
  const node = sim.nodes[idx];
  if (node.fixed) return { ok: false, reason: 'Cannot remove fixed Ingress.' };

  const refund = getSellRefund(node);
  sim.cash += refund;
  sim.nodes.splice(idx, 1);
  sim.edges = sim.edges.filter((e) => e.from !== nodeId && e.to !== nodeId);
  sim.packets = sim.packets.filter((p) => p.from !== nodeId && p.to !== nodeId);
  return { ok: true, refund };
}

export function upgradeNode(sim: SysArchSim, nodeId: string): ActionResult {
  const node = getNodeById(sim, nodeId);
  if (!node) return { ok: false, reason: 'Node not found.' };
  if (node.fixed) return { ok: false, reason: 'Ingress cannot be upgraded.' };
  if (node.level >= 3) return { ok: false, reason: 'Already at max Lv.3.' };

  const cost = getUpgradeCost(node);
  if (cost === null) return { ok: false, reason: 'Cannot upgrade further.' };
  if (sim.cash < cost) {
    return { ok: false, reason: `Need $${cost} to upgrade to Lv.${node.level + 1}.` };
  }

  sim.cash -= cost;
  node.level = (node.level + 1) as 2 | 3;
  node.investedCost += cost;
  pushSpark(sim, node.col, node.row, '#fbbf24', 'upgrade');
  return { ok: true, node };
}

export function connectNodes(
  sim: SysArchSim,
  fromId: string,
  toId: string
): ActionResult {
  if (fromId === toId) {
    return { ok: false, reason: 'Cannot connect a node to itself.' };
  }
  const fromNode = getNodeById(sim, fromId);
  const toNode = getNodeById(sim, toId);
  if (!fromNode || !toNode) {
    return { ok: false, reason: 'Node not found.' };
  }
  if (toNode.kind === 'ingress') {
    return { ok: false, reason: 'Cannot wire traffic back into Ingress.' };
  }

  // Toggle disconnect if already connected
  const existingIdx = sim.edges.findIndex((e) => e.from === fromId && e.to === toId);
  if (existingIdx !== -1) {
    sim.edges.splice(existingIdx, 1);
    sim.packets = sim.packets.filter((p) => !(p.from === fromId && p.to === toId));
    return { ok: true, action: 'disconnected' };
  }

  // Prevent direct 2-node feedback loop
  const reverseExists = sim.edges.some((e) => e.from === toId && e.to === fromId);
  if (reverseExists) {
    return { ok: false, reason: 'Reverse wire already exists (avoid loops).' };
  }

  const edge: SysEdge = {
    id: `${fromId}->${toId}`,
    from: fromId,
    to: toId,
    recentTraffic: 0
  };
  sim.edges.push(edge);
  return { ok: true, edge, action: 'connected' };
}

function pushSpark(
  sim: SysArchSim,
  col: number,
  row: number,
  color: string,
  kind: VisualSpark['kind']
) {
  if (sim.sparks.length > 90) sim.sparks.shift();
  sim.sparks.push({
    id: sim.nextSparkSeq++,
    col,
    row,
    color,
    kind,
    age: 0,
    ttl: kind === 'upgrade' ? 0.55 : 0.35
  });
}

function pickOutgoingTarget(
  sim: SysArchSim,
  fromNode: SysNode,
  packetKind: PacketKind,
  nodeMap: Map<string, SysNode>
): SysEdge | null {
  const outgoing = sim.edges.filter((e) => e.from === fromNode.id);
  if (outgoing.length === 0) return null;

  // Smart routing preferences for App Server and Cache
  let candidates = outgoing;
  if (fromNode.kind === 'app') {
    if (packetKind === 'get') {
      const preferred = outgoing.filter((e) => nodeMap.get(e.to)?.kind === 'cache');
      const fallbackDb = outgoing.filter((e) => nodeMap.get(e.to)?.kind === 'db');
      const fallbackLb = outgoing.filter((e) => nodeMap.get(e.to)?.kind === 'lb');
      if (preferred.length > 0) candidates = preferred;
      else if (fallbackDb.length > 0) candidates = fallbackDb;
      else if (fallbackLb.length > 0) candidates = fallbackLb;
    } else if (packetKind === 'post') {
      const preferred = outgoing.filter((e) => nodeMap.get(e.to)?.kind === 'queue');
      const fallbackDb = outgoing.filter((e) => nodeMap.get(e.to)?.kind === 'db');
      const fallbackLb = outgoing.filter((e) => nodeMap.get(e.to)?.kind === 'lb');
      if (preferred.length > 0) candidates = preferred;
      else if (fallbackDb.length > 0) candidates = fallbackDb;
      else if (fallbackLb.length > 0) candidates = fallbackLb;
    }
  } else if (fromNode.kind === 'cache' || fromNode.kind === 'queue') {
    const preferred = outgoing.filter((e) => nodeMap.get(e.to)?.kind === 'db');
    if (preferred.length > 0) candidates = preferred;
  }

  if (candidates.length === 1) return candidates[0];

  // Load Balancer & Ingress & multi-target nodes: least-loaded with round-robin tie-break
  let bestEdge = candidates[0];
  let bestScore = Infinity;
  const start = fromNode.rrCursor % candidates.length;
  for (let i = 0; i < candidates.length; i++) {
    const edge = candidates[(start + i) % candidates.length];
    const target = nodeMap.get(edge.to);
    if (!target) continue;
    const spec = getNodeSpec(target);
    const qRatio = target.queueLoad / Math.max(1, spec.maxQueue);
    const score = target.loadRatio * 0.7 + qRatio * 0.3;
    if (score < bestScore - 0.04) {
      bestScore = score;
      bestEdge = edge;
    }
  }
  fromNode.rrCursor = (fromNode.rrCursor + 1) % candidates.length;
  return bestEdge;
}

function forwardPacket(
  sim: SysArchSim,
  fromNode: SysNode,
  kind: PacketKind,
  latencyMs: number,
  weight: number,
  optimized: boolean,
  hops: number,
  nodeMap: Map<string, SysNode>,
  bucket: MetricBucket
) {
  if (hops >= 10) {
    // Cycle guard
    if (kind !== 'ddos') {
      bucket.dropped += weight;
      sim.totalDropped += weight;
      fromNode.droppedCount += weight;
    }
    pushSpark(sim, fromNode.col, fromNode.row, '#f43f5e', 'drop');
    return;
  }

  const edge = pickOutgoingTarget(sim, fromNode, kind, nodeMap);
  if (!edge) {
    if (kind !== 'ddos') {
      bucket.dropped += weight;
      sim.totalDropped += weight;
      fromNode.droppedCount += weight;
    }
    pushSpark(sim, fromNode.col, fromNode.row, '#f43f5e', 'drop');
    return;
  }

  edge.recentTraffic += weight;
  // Cap visual packets array gracefully while preserving throughput
  if (sim.packets.length > 260) {
    // Fast-track directly into target node if visually saturated
    const target = nodeMap.get(edge.to);
    if (target) {
      deliverToNode(sim, target, kind, latencyMs + 4, weight, optimized, hops + 1, nodeMap, bucket);
    }
    return;
  }

  sim.packets.push({
    id: sim.nextPacketSeq++,
    kind,
    from: fromNode.id,
    to: edge.to,
    progress: 0,
    speed: 1.75 + nextRand(sim) * 0.55,
    latencyMs,
    weight,
    optimized,
    hops: hops + 1
  });
}

function recordServed(
  sim: SysArchSim,
  node: SysNode,
  latencyMs: number,
  weight: number,
  bucket: MetricBucket,
  sparkColor: string
) {
  bucket.served += weight;
  bucket.latencySum += latencyMs * weight;
  bucket.latencyWeight += weight;
  sim.totalServed += weight;
  node.servedCount += weight;
  sim.cash += sim.contract.revenuePerReq * weight;
  pushSpark(sim, node.col, node.row, sparkColor, 'serve');
}

function deliverToNode(
  sim: SysArchSim,
  node: SysNode,
  kind: PacketKind,
  latencyMs: number,
  weight: number,
  optimized: boolean,
  hops: number,
  nodeMap: Map<string, SysNode>,
  bucket: MetricBucket
) {
  const spec = getNodeSpec(node);

  // Calculate load cost at this node
  let loadUnits = weight;
  if (node.kind === 'db' && optimized) {
    // App-optimized queries put 50% less pressure on SQL DB!
    loadUnits = weight * 0.55;
  }
  if (kind === 'ddos' && node.kind !== 'waf') {
    // Unmitigated DDoS hits non-WAF nodes much harder
    loadUnits = weight * 2.0;
  }

  // Queue overflow check
  if (node.queueLoad + loadUnits > spec.maxQueue) {
    node.overloadFlash = 1;
    if (kind !== 'ddos') {
      bucket.dropped += weight;
      sim.totalDropped += weight;
      node.droppedCount += weight;
    }
    pushSpark(sim, node.col, node.row, '#f43f5e', 'drop');
    return;
  }

  node.queueLoad += loadUnits;
  node.recentLoad += loadUnits;

  // Dynamic latency rises when node load exceeds 65%
  const loadPenalty =
    node.loadRatio > 0.65 ? 1 + (node.loadRatio - 0.65) * 1.9 : 1;
  const hopLatency = spec.latencyMs * loadPenalty;
  const totalLatency = latencyMs + hopLatency;

  switch (node.kind) {
    case 'waf': {
      if (kind === 'ddos') {
        bucket.ddosBlocked += weight;
        sim.totalDdosBlocked += weight;
        node.blockedCount += weight;
        pushSpark(sim, node.col, node.row, '#38bdf8', 'block');
        return;
      }
      forwardPacket(sim, node, kind, totalLatency, weight, optimized, hops, nodeMap, bucket);
      return;
    }

    case 'lb': {
      forwardPacket(sim, node, kind, totalLatency, weight, optimized, hops, nodeMap, bucket);
      return;
    }

    case 'cdn': {
      if (kind === 'get' && nextRand(sim) < (spec.hitRate ?? 0.55)) {
        recordServed(sim, node, totalLatency, weight, bucket, '#22d3ee');
        return;
      }
      forwardPacket(sim, node, kind, totalLatency, weight, optimized, hops, nodeMap, bucket);
      return;
    }

    case 'app': {
      if (kind === 'ddos') {
        node.overloadFlash = 1;
        node.droppedCount += weight;
        pushSpark(sim, node.col, node.row, '#f43f5e', 'drop');
        return;
      }
      forwardPacket(sim, node, kind, totalLatency, weight, true, hops, nodeMap, bucket);
      return;
    }

    case 'cache': {
      if (kind === 'get' && nextRand(sim) < (spec.hitRate ?? 0.7)) {
        recordServed(sim, node, totalLatency, weight, bucket, '#c084fc');
        return;
      }
      forwardPacket(sim, node, kind, totalLatency, weight, optimized, hops, nodeMap, bucket);
      return;
    }

    case 'queue': {
      if (kind === 'post') {
        // Buffer POST writes so downstream SQL DB receives smooth flow
        node.bufferedPost.push({
          weight,
          latencyMs: totalLatency,
          optimized,
          hops
        });
        return;
      }
      forwardPacket(sim, node, kind, totalLatency, weight, optimized, hops, nodeMap, bucket);
      return;
    }

    case 'db': {
      if (kind === 'ddos') {
        node.overloadFlash = 1;
        node.droppedCount += weight;
        pushSpark(sim, node.col, node.row, '#f43f5e', 'drop');
        return;
      }
      recordServed(sim, node, totalLatency, weight, bucket, '#34d399');
      return;
    }

    default:
      return;
  }
}

export function stepSysArch(sim: SysArchSim, rawDt: number): void {
  if (sim.status !== 'playing') return;
  const dt = Math.max(0, Math.min(0.1, rawDt));
  if (dt <= 0) return;

  sim.elapsedSec += dt;

  // Advance rolling metrics bucket
  sim.bucketTimer += dt;
  if (sim.bucketTimer >= BUCKET_DURATION) {
    sim.bucketTimer -= BUCKET_DURATION;
    sim.buckets.shift();
    sim.buckets.push(emptyBucket());
  }
  const activeBucket = sim.buckets[sim.buckets.length - 1];

  const nodeMap = new Map<string, SysNode>();
  for (const n of sim.nodes) nodeMap.set(n.id, n);

  // 1. Compute live RPS (with spike waves) & traffic ratios
  const c = sim.contract;
  const baseRps = c.isSandbox ? sim.sandboxRps : c.baseRps;
  let spikeActive = false;
  let rps = baseRps;

  if (c.spikeMultiplier > 1 && c.spikeIntervalSec > 0 && sim.elapsedSec > 6) {
    const cyclePos = (sim.elapsedSec - 6) % c.spikeIntervalSec;
    if (cyclePos < c.spikeDurationSec) {
      spikeActive = true;
      rps = baseRps * c.spikeMultiplier;
    }
  }
  sim.spikeActive = spikeActive;
  sim.currentRps = rps;
  if (rps > sim.peakRps) sim.peakRps = rps;

  const ddosRatio = c.isSandbox ? sim.sandboxDdosPct / 100 : c.ddosRatio;
  const postRatio = c.isSandbox
    ? ((100 - sim.sandboxDdosPct) / 100) * (sim.sandboxPostPct / 100)
    : c.postRatio;
  sim.ddosActive = ddosRatio > 0;

  // 2. Spawn packets from Ingress
  const ingress = nodeMap.get('ingress');
  if (ingress) {
    // Scale packet weight slightly at high RPS so visual density stays crisp & 60fps
    const packetWeight = rps > 65 ? Math.max(1, rps / 55) : 1;
    const spawnRate = rps / packetWeight;
    sim.spawnAccum += spawnRate * dt;

    while (sim.spawnAccum >= 1) {
      sim.spawnAccum -= 1;
      const roll = nextRand(sim);
      let kind: PacketKind = 'get';
      if (roll < ddosRatio) kind = 'ddos';
      else if (roll < ddosRatio + postRatio) kind = 'post';

      activeBucket.incoming += packetWeight;
      forwardPacket(sim, ingress, kind, 2, packetWeight, false, 0, nodeMap, activeBucket);
    }
  }

  // 3. Advance packets along bezier wires
  const remainingPackets: TrafficPacket[] = [];
  for (const pkt of sim.packets) {
    pkt.progress += pkt.speed * dt;
    if (pkt.progress >= 1) {
      const target = nodeMap.get(pkt.to);
      if (target) {
        deliverToNode(
          sim,
          target,
          pkt.kind,
          pkt.latencyMs,
          pkt.weight,
          pkt.optimized,
          pkt.hops,
          nodeMap,
          activeBucket
        );
      }
    } else {
      remainingPackets.push(pkt);
    }
  }
  sim.packets = remainingPackets;

  // 4. Drain node queues, drain Message Queue buffers, and update load rings
  let totalUpkeep = 0;
  for (const node of sim.nodes) {
    const spec = getNodeSpec(node);
    totalUpkeep += getNodeUpkeep(node);

    // Drain Message Queue buffered POST packets smoothly with backpressure awareness
    if (node.kind === 'queue' && node.bufferedPost.length > 0) {
      const outgoing = sim.edges.filter((e) => e.from === node.id);
      // Estimate safe downstream capacity so SQL DB doesn't overflow
      let downstreamHeadroom = spec.capacityRps;
      if (outgoing.length > 0) {
        let capSum = 0;
        for (const e of outgoing) {
          const tgt = nodeMap.get(e.to);
          if (tgt) {
            const tSpec = getNodeSpec(tgt);
            const freeFactor = Math.max(0.15, 1 - tgt.queueLoad / Math.max(1, tSpec.maxQueue));
            capSum += tSpec.capacityRps * freeFactor * 1.15;
          }
        }
        downstreamHeadroom = Math.min(spec.capacityRps, Math.max(8, capSum));
      }

      node.drainAccum += downstreamHeadroom * dt;
      while (node.bufferedPost.length > 0 && node.drainAccum >= node.bufferedPost[0].weight) {
        const item = node.bufferedPost.shift()!;
        node.drainAccum -= item.weight;
        forwardPacket(
          sim,
          node,
          'post',
          item.latencyMs + 6,
          item.weight,
          item.optimized,
          item.hops,
          nodeMap,
          activeBucket
        );
      }
      if (node.bufferedPost.length === 0) {
        node.drainAccum = Math.min(node.drainAccum, 2);
      }
      // Keep queueLoad synced with buffered weight
      let bufferedWeight = 0;
      for (const b of node.bufferedPost) bufferedWeight += b.weight;
      node.queueLoad = Math.max(bufferedWeight, node.queueLoad - spec.capacityRps * dt);
    } else {
      node.queueLoad = Math.max(0, node.queueLoad - spec.capacityRps * dt);
    }

    // Exponentially decay recentLoad (~1s time constant)
    const decay = Math.exp(-dt * 1.6);
    node.recentLoad *= decay;
    const instantaneousRps = node.recentLoad * 1.6;
    const targetRatio =
      node.kind === 'ingress'
        ? Math.min(1, rps / 200)
        : Math.max(
            instantaneousRps / Math.max(1, spec.capacityRps),
            (node.queueLoad / Math.max(1, spec.maxQueue)) * 0.95
          );
    node.loadRatio = node.loadRatio * 0.85 + targetRatio * 0.15;
    if (node.overloadFlash > 0) {
      node.overloadFlash = Math.max(0, node.overloadFlash - dt * 2.5);
    }
  }

  // Decay edge glow
  const edgeDecay = Math.exp(-dt * 2.2);
  for (const edge of sim.edges) {
    edge.recentTraffic *= edgeDecay;
  }

  // Age visual sparks
  sim.sparks = sim.sparks.filter((s) => {
    s.age += dt;
    return s.age < s.ttl;
  });

  // 5. Upkeep & budget
  sim.upkeepPerSec = totalUpkeep;
  sim.cash -= totalUpkeep * dt;
  if (c.isSandbox && sim.cash < 500) {
    sim.cash = 9999;
  }

  // 6. Compute rolling 5s window metrics
  let winServed = 0;
  let winDropped = 0;
  let winLatSum = 0;
  let winLatWeight = 0;
  for (const b of sim.buckets) {
    winServed += b.served;
    winDropped += b.dropped;
    winLatSum += b.latencySum;
    winLatWeight += b.latencyWeight;
  }
  const windowSec = Math.max(0.5, Math.min(BUCKET_COUNT * BUCKET_DURATION, sim.elapsedSec));
  sim.servedRps = winServed / windowSec;
  sim.revenuePerSec = sim.servedRps * c.revenuePerReq;
  sim.netCashPerSec = sim.revenuePerSec - sim.upkeepPerSec;

  const totalLegit = winServed + winDropped;
  sim.uptimePct = totalLegit > 0.01 ? (winServed / totalLegit) * 100 : 100;
  sim.avgLatencyMs = winLatWeight > 0.01 ? winLatSum / winLatWeight : 0;

  // Record 20-second SLA telemetry sparkline (40 samples @ 0.5s)
  sim.historyTimer += dt;
  if (sim.historyTimer >= 0.5) {
    sim.historyTimer -= 0.5;
    sim.slaHistory.push({
      uptimePct: sim.uptimePct,
      latencyMs: sim.avgLatencyMs
    });
    if (sim.slaHistory.length > 40) {
      sim.slaHistory.shift();
    }
  }

  // 7. SLA Hold Progress & Victory / Bankruptcy check
  if (!c.isSandbox) {
    const meetingSla =
      winServed > 0.5 &&
      sim.uptimePct >= c.slaUptime &&
      sim.avgLatencyMs > 0 &&
      sim.avgLatencyMs <= c.slaLatencyMs;

    if (meetingSla) {
      sim.slaHoldSec = Math.min(c.holdSeconds, sim.slaHoldSec + dt);
      if (sim.slaHoldSec >= c.holdSeconds) {
        sim.status = 'won';
      }
    } else if (sim.slaHoldSec > 0) {
      sim.slaHoldSec = Math.max(0, sim.slaHoldSec - dt * 0.65);
    }

    if (sim.cash <= -150 && sim.elapsedSec > 8) {
      sim.status = 'bankrupt';
    }
  }
}

export function calculateContractStars(sim: SysArchSim): 1 | 2 | 3 {
  const c = sim.contract;
  if (c.isSandbox) return 3;

  const uptimeElite = sim.uptimePct >= Math.min(99.5, c.slaUptime + 2.5);
  const latencyElite = sim.avgLatencyMs > 0 && sim.avgLatencyMs <= c.slaLatencyMs * 0.85;
  const budgetEfficient = sim.cash >= c.startingCash * 0.45 && sim.netCashPerSec >= 0;

  if (uptimeElite && budgetEfficient) return 3;
  if (uptimeElite && latencyElite && sim.cash >= c.startingCash * 0.2) return 3;
  if (uptimeElite || budgetEfficient || latencyElite) return 2;
  return 1;
}

export interface SysArchProgress {
  clearedIds: string[];
  bestScores: Record<string, number>;
  bestStars?: Record<string, 1 | 2 | 3>;
}

export function loadSysArchProgress(): SysArchProgress {
  if (typeof localStorage === 'undefined') {
    return { clearedIds: [], bestScores: {}, bestStars: {} };
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { clearedIds: [], bestScores: {}, bestStars: {} };
    const parsed = JSON.parse(raw) as Partial<SysArchProgress>;
    const rawStars =
      parsed.bestStars && typeof parsed.bestStars === 'object' ? parsed.bestStars : {};
    const bestStars: Record<string, 1 | 2 | 3> = {};
    for (const [k, v] of Object.entries(rawStars)) {
      if (v === 1 || v === 2 || v === 3) {
        bestStars[k] = v;
      }
    }
    return {
      clearedIds: Array.isArray(parsed.clearedIds) ? parsed.clearedIds : [],
      bestScores: parsed.bestScores && typeof parsed.bestScores === 'object' ? parsed.bestScores : {},
      bestStars
    };
  } catch {
    return { clearedIds: [], bestScores: {}, bestStars: {} };
  }
}

export function saveSysArchProgress(progress: SysArchProgress): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}
