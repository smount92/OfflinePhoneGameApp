<script lang="ts">
  import {
    addNode,
    BUILDABLE_NODE_KINDS,
    calculateContractStars,
    connectNodes,
    CONTRACTS,
    createContractSim,
    findNodeAt,
    getNodeById,
    getNodeSpec,
    getNodeUpkeep,
    getSellRefund,
    getUpgradeCost,
    GRID_COLS,
    GRID_ROWS,
    loadSysArchProgress,
    NODE_CATALOG,
    removeNode,
    SANDBOX_CONTRACT,
    saveSysArchProgress,
    stepSysArch,
    upgradeNode,
    type SlaHistoryPoint,
    type SysArchProgress,
    type SysArchSim,
    type SysNode,
    type SysNodeKind
  } from '../roguelike/systemArchitect';
  import { haptics } from '../core/haptics';
  import { sound } from '../core/sound';

  interface Props {
    onScoreRecord?: (score: number, won: boolean) => void;
  }

  let { onScoreRecord }: Props = $props();

  type ToolMode = 'inspect' | 'wire' | SysNodeKind;

  let canvasEl: HTMLCanvasElement | undefined = $state();
  let progress = $state<SysArchProgress>(loadSysArchProgress());
  let activeContractId = $state<string>(CONTRACTS[0].id);

  // Live non-reactive simulation instance for zero-overhead 60fps canvas loop
  let sim: SysArchSim = createContractSim(0);

  // Reactive HUD snapshots synced periodically & on user actions
  let hudCash = $state(sim.cash);
  let hudNetCash = $state(0);
  let hudUptime = $state(100);
  let hudLatency = $state(0);
  let hudRps = $state(sim.currentRps);
  let hudServedRps = $state(0);
  let hudSlaHold = $state(0);
  let hudSlaTotal = $state(sim.contract.holdSeconds);
  let hudSpike = $state(false);
  let hudDdos = $state(false);
  let hudStatus = $state<SysArchSim['status']>('playing');
  let hudTotalServed = $state(0);
  let hudTotalBlocked = $state(0);
  let hudPeakRps = $state(0);
  let hudNodeCount = $state(1);
  let hudHistory = $state<SlaHistoryPoint[]>([{ uptimePct: 100, latencyMs: 0 }]);
  let hudEarnedStars = $state<1 | 2 | 3>(1);

  // Controls & Interaction
  let tool = $state<ToolMode>('inspect');
  let selectedNodeId = $state<string | null>(null);
  let wireSourceId = $state<string | null>(null);
  let gameSpeed = $state<1 | 2>(1);
  let paused = $state(false);
  let showContracts = $state(false);
  let showHint = $state(false);
  let toast = $state('');
  let victoryHandled = false;
  let hudTick = $state(0);

  // Sandbox live sliders
  let sandboxRps = $state(60);
  let sandboxPostPct = $state(25);
  let sandboxDdosPct = $state(10);

  // Canvas layout metrics for crisp hit-testing
  let gridRect = { x: 16, y: 16, w: 320, h: 220, cellW: 45, cellH: 44 };

  let currentContract = $derived(
    activeContractId === 'sandbox'
      ? SANDBOX_CONTRACT
      : (CONTRACTS.find((c) => c.id === activeContractId) ?? CONTRACTS[0])
  );

  let unlockedCount = $derived(Math.min(CONTRACTS.length, progress.clearedIds.length + 1));

  let selectedNode = $derived.by(() => {
    void hudTick;
    if (!selectedNodeId) return null;
    return getNodeById(sim, selectedNodeId) ?? null;
  });

  let selectedUpgradeCost = $derived(selectedNode ? getUpgradeCost(selectedNode) : null);
  let selectedRefund = $derived(selectedNode ? getSellRefund(selectedNode) : 0);
  let selectedSpec = $derived(selectedNode ? getNodeSpec(selectedNode) : null);
  let selectedUpkeep = $derived(selectedNode ? getNodeUpkeep(selectedNode) : 0);

  let slaPct = $derived(Math.min(100, Math.round((hudSlaHold / Math.max(1, hudSlaTotal)) * 100)));
  let uptimeOk = $derived(hudUptime >= currentContract.slaUptime);
  let latencyOk = $derived(hudLatency === 0 || hudLatency <= currentContract.slaLatencyMs);

  let nextContractDef = $derived.by(() => {
    if (currentContract.isSandbox) return null;
    return CONTRACTS[currentContract.index + 1] ?? null;
  });

  let totalEarnedStars = $derived.by(() => {
    const map = progress.bestStars ?? {};
    let sum = 0;
    for (const c of CONTRACTS) {
      sum += map[c.id] ?? (progress.clearedIds.includes(c.id) ? 1 : 0);
    }
    return sum;
  });

  // Live 20s Mini-Sparkline SVG paths (72x20 viewBox)
  let sparkPaths = $derived.by(() => {
    const pts = hudHistory;
    const w = 72;
    const h = 20;
    const padY = 2;
    const usableH = h - padY * 2;
    const count = Math.max(2, pts.length);
    const maxLat = Math.max(currentContract.slaLatencyMs * 1.6, 100);

    const upCoords: string[] = [];
    const latCoords: string[] = [];

    for (let i = 0; i < pts.length; i++) {
      const x = pts.length === 1 ? w : (i / (count - 1)) * w;
      // Uptime focused on 50%..100% range so SLA dips are immediately visible
      const upNorm = Math.max(0, Math.min(1, (pts[i].uptimePct - 50) / 50));
      const uy = padY + (1 - upNorm) * usableH;
      upCoords.push(`${x.toFixed(1)},${uy.toFixed(1)}`);

      // Latency: 0ms at bottom, high latency spikes upward
      const latNorm = Math.max(0, Math.min(1, pts[i].latencyMs / maxLat));
      const ly = padY + (1 - latNorm) * usableH;
      latCoords.push(`${x.toFixed(1)},${ly.toFixed(1)}`);
    }

    if (pts.length === 1) {
      upCoords.unshift(`0,${upCoords[0].split(',')[1]}`);
      latCoords.unshift(`0,${latCoords[0].split(',')[1]}`);
    }

    const slaUpNorm = Math.max(0, Math.min(1, (currentContract.slaUptime - 50) / 50));
    const slaLineY = padY + (1 - slaUpNorm) * usableH;

    return {
      uptime: upCoords.join(' '),
      latency: latCoords.join(' '),
      slaLineY: Number(slaLineY.toFixed(1))
    };
  });

  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  function showToast(msg: string) {
    toast = msg;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (toast === msg) toast = '';
    }, 1800);
  }

  function syncHud() {
    hudCash = Math.floor(sim.cash);
    hudNetCash = sim.netCashPerSec;
    hudUptime = sim.uptimePct;
    hudLatency = Math.round(sim.avgLatencyMs);
    hudRps = Math.round(sim.currentRps);
    hudServedRps = Math.round(sim.servedRps);
    hudSlaHold = sim.slaHoldSec;
    hudSlaTotal = sim.contract.holdSeconds;
    hudSpike = sim.spikeActive;
    hudDdos = sim.ddosActive;
    hudStatus = sim.status;
    hudTotalServed = Math.floor(sim.totalServed);
    hudTotalBlocked = Math.floor(sim.totalDdosBlocked);
    hudPeakRps = Math.round(sim.peakRps);
    hudNodeCount = sim.nodes.length;
    hudHistory = sim.slaHistory.slice();
    hudTick += 1;

    if (sim.status === 'won' && !victoryHandled) {
      victoryHandled = true;
      sound.win();
      haptics.win();
      const score = Math.round(
        (currentContract.index + 1) * 1000 +
          Math.max(0, sim.cash) +
          sim.uptimePct * 10 -
          sim.avgLatencyMs * 2
      );
      const earnedStars = calculateContractStars(sim);
      hudEarnedStars = earnedStars;
      const nextCleared = progress.clearedIds.includes(currentContract.id)
        ? progress.clearedIds
        : [...progress.clearedIds, currentContract.id];
      const prevBest = progress.bestScores[currentContract.id] ?? 0;
      const prevStars = progress.bestStars?.[currentContract.id] ?? 0;
      const bestStarsForContract = Math.max(prevStars, earnedStars) as 1 | 2 | 3;
      progress = {
        clearedIds: nextCleared,
        bestScores: {
          ...progress.bestScores,
          [currentContract.id]: Math.max(prevBest, score)
        },
        bestStars: {
          ...(progress.bestStars ?? {}),
          [currentContract.id]: bestStarsForContract
        }
      };
      saveSysArchProgress(progress);
      onScoreRecord?.(score, true);
    } else if (sim.status === 'bankrupt' && !victoryHandled) {
      victoryHandled = true;
      sound.illegal();
      haptics.illegal();
      onScoreRecord?.(Math.floor(sim.totalServed), false);
    }
  }

  function startContract(contractId: string) {
    activeContractId = contractId;
    sim = createContractSim(contractId);
    if (contractId === 'sandbox') {
      sim.sandboxRps = sandboxRps;
      sim.sandboxPostPct = sandboxPostPct;
      sim.sandboxDdosPct = sandboxDdosPct;
    }
    selectedNodeId = null;
    wireSourceId = null;
    tool = 'inspect';
    paused = false;
    showContracts = false;
    showHint = false;
    victoryHandled = false;
    syncHud();
    sound.tap();
    haptics.tap();
  }

  function keepBuildingAfterWin() {
    sim.status = 'playing';
    sim.contract = { ...sim.contract, isSandbox: true };
    hudStatus = 'playing';
    syncHud();
    sound.tap();
  }

  function selectTool(nextTool: ToolMode) {
    if (tool === nextTool && nextTool !== 'inspect') {
      tool = 'inspect';
    } else {
      tool = nextTool;
    }
    wireSourceId = null;
    if (tool !== 'inspect') {
      selectedNodeId = null;
    }
    sound.tap();
    haptics.tap();
  }

  function handleUpgradeSelected() {
    if (!selectedNodeId) return;
    const res = upgradeNode(sim, selectedNodeId);
    if (res.ok && res.node) {
      sound.chime();
      haptics.drop();
      showToast(`${NODE_CATALOG[res.node.kind].shortLabel} upgraded to Lv.${res.node.level}!`);
      syncHud();
    } else {
      sound.illegal();
      haptics.illegal();
      showToast(res.reason ?? 'Cannot upgrade.');
    }
  }

  function handleDeleteSelected() {
    if (!selectedNodeId) return;
    const res = removeNode(sim, selectedNodeId);
    if (res.ok) {
      selectedNodeId = null;
      sound.move();
      haptics.tap();
      showToast(`Sold node (+$${res.refund ?? 0})`);
      syncHud();
    } else {
      sound.illegal();
      haptics.illegal();
      showToast(res.reason ?? 'Cannot remove.');
    }
  }

  function handleWireFromSelected() {
    if (!selectedNodeId) return;
    tool = 'wire';
    wireSourceId = selectedNodeId;
    selectedNodeId = null;
    sound.tap();
    haptics.tap();
    showToast('Tap target node to connect or disconnect');
  }

  function applySandboxParams() {
    sim.sandboxRps = sandboxRps;
    sim.sandboxPostPct = sandboxPostPct;
    sim.sandboxDdosPct = sandboxDdosPct;
  }

  // Convert grid (col, row) to canvas pixel center
  function cellCenter(col: number, row: number): { x: number; y: number } {
    return {
      x: gridRect.x + (col + 0.5) * gridRect.cellW,
      y: gridRect.y + (row + 0.5) * gridRect.cellH
    };
  }

  // Cubic Bezier helper for wires and packet interpolation
  function bezierPoints(from: SysNode, to: SysNode) {
    const p0 = cellCenter(from.col, from.row);
    const p3 = cellCenter(to.col, to.row);
    const dx = p3.x - p0.x;
    const dy = p3.y - p0.y;
    const bend = Math.max(Math.abs(dx) * 0.48, 36);
    const c1x = p0.x + (dx >= 0 ? bend : -bend * 0.5);
    const c1y = p0.y + dy * 0.08;
    const c2x = p3.x - (dx >= 0 ? bend : -bend * 0.5);
    const c2y = p3.y - dy * 0.08;
    return { x0: p0.x, y0: p0.y, c1x, c1y, c2x, c2y, x3: p3.x, y3: p3.y };
  }

  function sampleBezier(
    b: ReturnType<typeof bezierPoints>,
    t: number
  ): { x: number; y: number; tx: number; ty: number } {
    const u = 1 - t;
    const tt = t * t;
    const uu = u * u;
    const uuu = uu * u;
    const ttt = tt * t;
    const x = uuu * b.x0 + 3 * uu * t * b.c1x + 3 * u * tt * b.c2x + ttt * b.x3;
    const y = uuu * b.y0 + 3 * uu * t * b.c1y + 3 * u * tt * b.c2y + ttt * b.y3;
    const tx =
      3 * uu * (b.c1x - b.x0) + 6 * u * t * (b.c2x - b.c1x) + 3 * tt * (b.x3 - b.c2x);
    const ty =
      3 * uu * (b.c1y - b.y0) + 6 * u * t * (b.c2y - b.c1y) + 3 * tt * (b.y3 - b.c2y);
    return { x, y, tx, ty };
  }

  function handleCanvasPointerDown(ev: PointerEvent) {
    if (!canvasEl || sim.status !== 'playing') return;
    const rect = canvasEl.getBoundingClientRect();
    const px = ev.clientX - rect.left;
    const py = ev.clientY - rect.top;

    const col = Math.floor((px - gridRect.x) / gridRect.cellW);
    const row = Math.floor((py - gridRect.y) / gridRect.cellH);
    if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS) {
      selectedNodeId = null;
      wireSourceId = null;
      return;
    }

    const hitNode = findNodeAt(sim, col, row);

    if (tool === 'inspect') {
      if (hitNode) {
        selectedNodeId = selectedNodeId === hitNode.id ? null : hitNode.id;
        sound.tap();
        haptics.tap();
      } else {
        selectedNodeId = null;
      }
      return;
    }

    if (tool === 'wire') {
      if (!hitNode) {
        wireSourceId = null;
        return;
      }
      if (!wireSourceId) {
        wireSourceId = hitNode.id;
        sound.tap();
        haptics.pickup();
        return;
      }
      if (wireSourceId === hitNode.id) {
        wireSourceId = null;
        sound.tap();
        return;
      }
      const res = connectNodes(sim, wireSourceId, hitNode.id);
      if (res.ok) {
        sound.move();
        haptics.drop();
        showToast(res.action === 'disconnected' ? 'Wire disconnected' : 'Wire connected!');
        wireSourceId = null;
        syncHud();
      } else {
        sound.illegal();
        haptics.illegal();
        showToast(res.reason ?? 'Invalid wire');
        wireSourceId = null;
      }
      return;
    }

    // Build mode: place selected node kind on empty cell, or inspect if tapping existing node
    if (hitNode) {
      selectedNodeId = hitNode.id;
      tool = 'inspect';
      sound.tap();
      haptics.tap();
      return;
    }

    const res = addNode(sim, tool, col, row);
    if (res.ok && res.node) {
      sound.move();
      haptics.drop();
      syncHud();
    } else {
      sound.illegal();
      haptics.illegal();
      showToast(res.reason ?? 'Cannot deploy here.');
    }
  }

  function loadColor(ratio: number): string {
    if (ratio >= 0.9) return '#f43f5e';
    if (ratio >= 0.65) return '#f59e0b';
    return '#10b981';
  }

  function packetColor(kind: 'get' | 'post' | 'ddos'): string {
    if (kind === 'get') return '#22d3ee';
    if (kind === 'post') return '#fbbf24';
    return '#f43f5e';
  }

  function drawScene(ctx: CanvasRenderingContext2D, w: number, h: number, nowSec: number) {
    // Compute centered blueprint grid rect
    const padX = Math.max(10, Math.min(20, w * 0.03));
    const padY = Math.max(10, Math.min(18, h * 0.04));
    const availW = Math.max(140, w - padX * 2);
    const availH = Math.max(110, h - padY * 2);
    const cellW = availW / GRID_COLS;
    const cellH = availH / GRID_ROWS;
    gridRect = { x: padX, y: padY, w: availW, h: availH, cellW, cellH };

    // 1. Cyber-blueprint background
    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, '#060c17');
    bgGrad.addColorStop(0.5, '#0a1527');
    bgGrad.addColorStop(1, '#07101f');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle blueprint gridlines
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.09)';
    ctx.lineWidth = 1;
    for (let c = 0; c <= GRID_COLS; c++) {
      const gx = Math.round(gridRect.x + c * cellW) + 0.5;
      ctx.beginPath();
      ctx.moveTo(gx, gridRect.y);
      ctx.lineTo(gx, gridRect.y + gridRect.h);
      ctx.stroke();
    }
    for (let r = 0; r <= GRID_ROWS; r++) {
      const gy = Math.round(gridRect.y + r * cellH) + 0.5;
      ctx.beginPath();
      ctx.moveTo(gridRect.x, gy);
      ctx.lineTo(gridRect.x + gridRect.w, gy);
      ctx.stroke();
    }

    // Blueprint intersection crosshairs
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
    for (let c = 0; c <= GRID_COLS; c++) {
      for (let r = 0; r <= GRID_ROWS; r++) {
        const gx = gridRect.x + c * cellW;
        const gy = gridRect.y + r * cellH;
        ctx.beginPath();
        ctx.moveTo(gx - 3, gy);
        ctx.lineTo(gx + 3, gy);
        ctx.moveTo(gx, gy - 3);
        ctx.lineTo(gx, gy + 3);
        ctx.stroke();
      }
    }

    // Highlight empty buildable cells when in Build Mode
    if (tool !== 'inspect' && tool !== 'wire') {
      const entry = NODE_CATALOG[tool];
      const pulse = 0.14 + 0.08 * Math.sin(nowSec * 5);
      for (let c = 0; c < GRID_COLS; c++) {
        for (let r = 0; r < GRID_ROWS; r++) {
          if (findNodeAt(sim, c, r)) continue;
          const cx = gridRect.x + c * cellW + 5;
          const cy = gridRect.y + r * cellH + 5;
          ctx.fillStyle = `rgba(56, 189, 248, ${pulse * 0.5})`;
          ctx.strokeStyle = entry.color + '55';
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.roundRect(cx, cy, cellW - 10, cellH - 10, 8);
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.setLineDash([]);
    }
    ctx.restore();

    const nodeMap = new Map<string, SysNode>();
    for (const n of sim.nodes) nodeMap.set(n.id, n);

    const nodeRadius = Math.max(18, Math.min(31, Math.min(cellW, cellH) * 0.37));

    // 2. Curved Bezier Wires
    for (const edge of sim.edges) {
      const from = nodeMap.get(edge.from);
      const to = nodeMap.get(edge.to);
      if (!from || !to) continue;
      const b = bezierPoints(from, to);
      const heat = Math.min(1, edge.recentTraffic / 25);

      ctx.save();
      // Base glow under-stroke
      ctx.strokeStyle =
        heat > 0.15
          ? `rgba(56, 189, 248, ${0.22 + heat * 0.45})`
          : 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 3 + heat * 2.5;
      ctx.beginPath();
      ctx.moveTo(b.x0, b.y0);
      ctx.bezierCurveTo(b.c1x, b.c1y, b.c2x, b.c2y, b.x3, b.y3);
      ctx.stroke();

      // Animated dashed blueprint flow line
      ctx.strokeStyle =
        heat > 0.15
          ? `rgba(125, 211, 252, ${0.55 + heat * 0.4})`
          : 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 7]);
      ctx.lineDashOffset = -nowSec * (28 + heat * 45);
      ctx.beginPath();
      ctx.moveTo(b.x0, b.y0);
      ctx.bezierCurveTo(b.c1x, b.c1y, b.c2x, b.c2y, b.x3, b.y3);
      ctx.stroke();
      ctx.setLineDash([]);

      // Directional arrowhead at midpoint
      const mid = sampleBezier(b, 0.54);
      const angle = Math.atan2(mid.ty, mid.tx);
      ctx.translate(mid.x, mid.y);
      ctx.rotate(angle);
      ctx.fillStyle = heat > 0.15 ? '#7dd3fc' : 'rgba(148, 163, 184, 0.65)';
      ctx.beginPath();
      ctx.moveTo(6, 0);
      ctx.lineTo(-4, -4);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-4, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 3. Live Glowing Packets along Wires
    ctx.save();
    for (const pkt of sim.packets) {
      const from = nodeMap.get(pkt.from);
      const to = nodeMap.get(pkt.to);
      if (!from || !to) continue;
      const b = bezierPoints(from, to);
      const pos = sampleBezier(b, Math.min(1, Math.max(0, pkt.progress)));
      const tailPos = sampleBezier(b, Math.max(0, pkt.progress - 0.08));
      const col = packetColor(pkt.kind);

      // Soft motion trail
      ctx.strokeStyle = col + '88';
      ctx.lineWidth = pkt.kind === 'ddos' ? 3.2 : 2.6;
      ctx.beginPath();
      ctx.moveTo(tailPos.x, tailPos.y);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();

      // Glowing orb
      const r = pkt.kind === 'ddos' ? 4.2 : 3.6;
      ctx.fillStyle = col + '40';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r * 2.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 4. Nodes with Load Rings & Level Badges
    for (const node of sim.nodes) {
      const entry = NODE_CATALOG[node.kind];
      const spec = getNodeSpec(node);
      const { x, y } = cellCenter(node.col, node.row);
      const isSelected = selectedNodeId === node.id;
      const isWireSrc = wireSourceId === node.id;
      const ringColor = loadColor(node.loadRatio);
      const overloaded = node.loadRatio >= 0.9 || node.overloadFlash > 0.2;

      ctx.save();

      // Selection or Wire Source pulsing halo
      if (isSelected || isWireSrc) {
        const pulseR = nodeRadius + 8 + Math.sin(nowSec * 7) * 2.5;
        ctx.strokeStyle = isWireSrc ? '#22d3ee' : '#fbbf24';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(x, y, pulseR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Overload crimson aura
      if (overloaded) {
        const pulse = 0.28 + 0.22 * Math.sin(nowSec * 14);
        ctx.fillStyle = `rgba(244, 63, 94, ${pulse})`;
        ctx.beginPath();
        ctx.arc(x, y, nodeRadius + 9, 0, Math.PI * 2);
        ctx.fill();
      }

      // Node dark core plate
      ctx.fillStyle = '#0d1a2e';
      ctx.beginPath();
      ctx.arc(x, y, nodeRadius, 0, Math.PI * 2);
      ctx.fill();

      // Subtle inner tint
      ctx.fillStyle = entry.color + '20';
      ctx.beginPath();
      ctx.arc(x, y, nodeRadius - 2, 0, Math.PI * 2);
      ctx.fill();

      // Base track ring
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(x, y, nodeRadius, 0, Math.PI * 2);
      ctx.stroke();

      // Live Load Ring Arc
      const fillFrac = Math.min(1, Math.max(0.06, node.loadRatio));
      ctx.strokeStyle = node.kind === 'ingress' ? '#38bdf8' : ringColor;
      ctx.lineWidth = 3.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(x, y, nodeRadius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * fillFrac);
      ctx.stroke();

      // Icon
      const iconSize = Math.max(13, Math.round(nodeRadius * 0.72));
      ctx.font = `${iconSize}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(entry.icon, x, y - nodeRadius * 0.14);

      // Short label
      const labelSize = Math.max(8, Math.round(nodeRadius * 0.34));
      ctx.font = `700 ${labelSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(entry.shortLabel, x, y + nodeRadius * 0.48);

      // Level Badge (Lv.1 - Lv.3) for buildable nodes
      if (!node.fixed) {
        const bx = x + nodeRadius * 0.72;
        const by = y - nodeRadius * 0.72;
        const bw = 22;
        const bh = 13;
        ctx.fillStyle =
          node.level === 3 ? '#f59e0b' : node.level === 2 ? '#06b6d4' : '#334155';
        ctx.strokeStyle = '#070d18';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(bx - bw / 2, by - bh / 2, bw, bh, 6);
        ctx.fill();
        ctx.stroke();

        ctx.font = '800 8px ui-monospace, monospace';
        ctx.fillStyle = node.level >= 2 ? '#04111f' : '#e2e8f0';
        ctx.fillText(`L${node.level}`, bx, by + 0.5);
      }

      // Queue buffer mini-bar for Message Queue & SQL DB
      if (node.kind === 'queue' || node.kind === 'db') {
        const qFrac = Math.min(1, node.queueLoad / Math.max(1, spec.maxQueue));
        const barW = nodeRadius * 1.4;
        const barH = 4;
        const barX = x - barW / 2;
        const barY = y + nodeRadius + 5;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.beginPath();
        ctx.roundRect(barX, barY, barW, barH, 2);
        ctx.fill();
        ctx.fillStyle = qFrac > 0.8 ? '#f43f5e' : node.kind === 'queue' ? '#fbbf24' : '#60a5fa';
        ctx.beginPath();
        ctx.roundRect(barX, barY, barW * qFrac, barH, 2);
        ctx.fill();
      }

      ctx.restore();
    }

    // 5. Particle Sparks (serve / block / drop / upgrade)
    ctx.save();
    for (const sp of sim.sparks) {
      const { x, y } = cellCenter(sp.col, sp.row);
      const t = sp.age / sp.ttl;
      const alpha = Math.max(0, 1 - t);
      const r = nodeRadius * (0.8 + t * (sp.kind === 'upgrade' ? 1.1 : 0.7));
      ctx.strokeStyle = sp.color;
      ctx.globalAlpha = alpha * 0.85;
      ctx.lineWidth = sp.kind === 'upgrade' ? 3 : 2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Empty-topology helper callout on first contract if no wires yet
    if (sim.edges.length === 0 && sim.nodes.length === 1) {
      const ing = cellCenter(0, Math.floor(GRID_ROWS / 2));
      ctx.save();
      ctx.font = '600 12px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = 'rgba(125, 211, 252, 0.82)';
      ctx.textAlign = 'left';
      ctx.fillText('← Deploy nodes & connect wires from Ingress!', ing.x + nodeRadius + 14, ing.y + 4);
      ctx.restore();
    }
  }

  // Main 60fps requestAnimationFrame loop + visibilitychange auto-pause
  $effect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let hudAccum = 0;

    const handleVisibility = () => {
      if (document.hidden && !paused && sim.status === 'playing') {
        paused = true;
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    const frame = (now: number) => {
      const rawDt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      if (!paused && sim.status === 'playing') {
        const subSteps = gameSpeed === 2 ? 2 : 1;
        for (let i = 0; i < subSteps; i++) {
          stepSysArch(sim, rawDt);
        }
        hudAccum += rawDt;
        if (hudAccum >= 0.14) {
          hudAccum = 0;
          syncHud();
        }
      }

      if (canvasEl) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const rect = canvasEl.getBoundingClientRect();
        const cw = Math.max(100, Math.floor(rect.width));
        const ch = Math.max(100, Math.floor(rect.height));
        if (canvasEl.width !== Math.floor(cw * dpr) || canvasEl.height !== Math.floor(ch * dpr)) {
          canvasEl.width = Math.floor(cw * dpr);
          canvasEl.height = Math.floor(ch * dpr);
        }
        const ctx = canvasEl.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          drawScene(ctx, cw, ch, now / 1000);
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  });
</script>

<div class="sysarch-shell">
  <!-- TOP HUD BAR -->
  <header class="hud-bar">
    <div class="hud-row hud-top">
      <button class="contract-pill" onclick={() => (showContracts = true)}>
        <span class="contract-badge">
          {currentContract.isSandbox ? 'LAB' : `C${currentContract.index + 1}`}
        </span>
        <span class="contract-name">{currentContract.name}</span>
        <span class="caret">▾</span>
      </button>

      <div class="cash-pill" class:low={hudCash < 50}>
        <span class="cash-val">${hudCash}</span>
        <span class="cash-rate" class:neg={hudNetCash < 0}>
          {hudNetCash >= 0 ? '+' : ''}{hudNetCash.toFixed(1)}/s
        </span>
      </div>

      <div class="ctrl-group">
        <button
          class="icon-btn"
          class:active={gameSpeed === 2}
          onclick={() => {
            gameSpeed = gameSpeed === 1 ? 2 : 1;
            sound.tap();
            haptics.tap();
          }}
          title="Simulation Speed"
        >
          {gameSpeed}×
        </button>
        <button
          class="icon-btn"
          class:active={paused}
          onclick={() => {
            paused = !paused;
            sound.tap();
            haptics.tap();
          }}
          title="Pause / Resume"
        >
          {paused ? '▶' : '⏸'}
        </button>
        <button
          class="icon-btn"
          class:active={showHint}
          onclick={() => {
            showHint = !showHint;
            sound.tap();
          }}
          title="Contract Brief & Legend"
        >
          ?
        </button>
      </div>
    </div>

    <div class="hud-row hud-metrics">
      <div class="metric-chip" class:good={uptimeOk} class:bad={!uptimeOk}>
        <span class="m-lbl">UP</span>
        <span class="m-val">{hudUptime.toFixed(1)}%</span>
        <span class="m-tgt">/{currentContract.slaUptime}%</span>
      </div>

      <div class="metric-chip" class:good={latencyOk} class:bad={!latencyOk}>
        <span class="m-lbl">LAT</span>
        <span class="m-val">{hudLatency}ms</span>
        <span class="m-tgt">≤{currentContract.slaLatencyMs}</span>
      </div>

      <div class="metric-chip rps-chip">
        <span class="m-lbl">RPS</span>
        <span class="m-val">{hudServedRps}/{hudRps}</span>
      </div>

      <div
        class="sparkline-chip"
        title="Last 20s SLA Health — Green: Uptime %, Amber: Latency ms"
      >
        <svg class="sla-sparkline" viewBox="0 0 72 20" preserveAspectRatio="none" aria-label="20s SLA health">
          <line
            x1="0"
            y1={sparkPaths.slaLineY}
            x2="72"
            y2={sparkPaths.slaLineY}
            stroke="rgba(56, 189, 248, 0.35)"
            stroke-width="0.8"
            stroke-dasharray="2,2"
          />
          <polyline
            fill="none"
            stroke="#fbbf24"
            stroke-width="1.25"
            stroke-linecap="round"
            stroke-linejoin="round"
            opacity="0.82"
            points={sparkPaths.latency}
          />
          <polyline
            fill="none"
            stroke={uptimeOk ? '#34d399' : '#fb7185'}
            stroke-width="1.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            points={sparkPaths.uptime}
          />
        </svg>
        <span class="spark-lbl">20s</span>
      </div>

      <div class="traffic-legend" title="Live Packet Colors">
        <span class="leg-item"><i class="dot get"></i>GET</span>
        <span class="leg-item"><i class="dot post"></i>POST</span>
        <span class="leg-item"><i class="dot ddos"></i>DDoS</span>
      </div>

      {#if !currentContract.isSandbox}
        <div class="sla-bar-wrap" title="Hold SLA metrics for 35s to complete contract">
          <div class="sla-track">
            <div class="sla-fill" style="width: {slaPct}%"></div>
          </div>
          <span class="sla-txt">SLA {Math.floor(hudSlaHold)}/{hudSlaTotal}s</span>
        </div>
      {:else}
        <div class="sandbox-tag">SANDBOX · {hudNodeCount} NODES</div>
      {/if}

      {#if hudSpike}
        <span class="alert-pill spike">⚡ SPIKE</span>
      {/if}
      {#if hudDdos}
        <span class="alert-pill ddos">🛡 DDoS</span>
      {/if}
    </div>
  </header>

  <!-- MAIN WORKSPACE (Canvas + Adaptive Side/Bottom Dock) -->
  <div class="workspace">
    <div class="canvas-stage">
      <canvas
        bind:this={canvasEl}
        class="arch-canvas"
        onpointerdown={handleCanvasPointerDown}
      ></canvas>

      {#if toast}
        <div class="toast-banner">{toast}</div>
      {/if}

      {#if tool === 'wire'}
        <div class="mode-banner wire">
          🔗 {wireSourceId
            ? 'Tap TARGET node to connect / disconnect'
            : 'Tap SOURCE node to start wire'}
        </div>
      {:else if tool !== 'inspect'}
        <div class="mode-banner build">
          {NODE_CATALOG[tool].icon} Tap any empty blueprint cell to deploy {NODE_CATALOG[tool].name} (${NODE_CATALOG[tool].cost})
        </div>
      {/if}

      {#if showHint}
        <div class="hint-popover">
          <div class="hint-head">
            <strong>{currentContract.name}</strong> ({currentContract.client})
            <button class="mini-close" onclick={() => (showHint = false)}>✕</button>
          </div>
          <p class="hint-desc">{currentContract.description}</p>
          <p class="hint-tip">💡 {currentContract.hint}</p>
          <div class="legend-row">
            <span><i class="dot get"></i> GET</span>
            <span><i class="dot post"></i> POST</span>
            <span><i class="dot ddos"></i> DDoS</span>
            <span><i class="ring ok"></i> &lt;65%</span>
            <span><i class="ring warn"></i> 65–90%</span>
            <span><i class="ring crit"></i> &gt;90%</span>
          </div>
        </div>
      {/if}

      {#if paused && hudStatus === 'playing'}
        <div class="pause-pill">PAUSED — Edit & Wire Freely</div>
      {/if}
    </div>

    <!-- ADAPTIVE DOCK (Right Sidebar in Landscape, Bottom Dock in Portrait) -->
    <aside class="dock">
      {#if currentContract.isSandbox}
        <div class="sandbox-panel">
          <label class="sb-slider">
            <span>RPS: <b>{sandboxRps}</b></span>
            <input
              type="range"
              min="10"
              max="240"
              step="5"
              bind:value={sandboxRps}
              oninput={applySandboxParams}
            />
          </label>
          <label class="sb-slider">
            <span>POST: <b>{sandboxPostPct}%</b></span>
            <input
              type="range"
              min="0"
              max="90"
              step="5"
              bind:value={sandboxPostPct}
              oninput={applySandboxParams}
            />
          </label>
          <label class="sb-slider">
            <span>DDoS: <b>{sandboxDdosPct}%</b></span>
            <input
              type="range"
              min="0"
              max="45"
              step="5"
              bind:value={sandboxDdosPct}
              oninput={applySandboxParams}
            />
          </label>
        </div>
      {/if}

      <!-- SELECTED NODE INSPECTOR -->
      {#if selectedNode && selectedSpec}
        {@const cat = NODE_CATALOG[selectedNode.kind]}
        <div class="inspector-card">
          <div class="insp-top">
            <div class="insp-title">
              <span class="insp-icon">{cat.icon}</span>
              <div>
                <div class="insp-name">
                  {cat.name}
                  {#if !selectedNode.fixed}
                    <span class="lvl-tag">Lv.{selectedNode.level}</span>
                  {/if}
                </div>
                <div class="insp-sub">
                  Load {Math.round(selectedNode.loadRatio * 100)}% · Cap {selectedSpec.capacityRps} RPS
                  {#if selectedSpec.hitRate}
                    · Hit {Math.round(selectedSpec.hitRate * 100)}%
                  {/if}
                  {#if !selectedNode.fixed}
                    · ${selectedUpkeep.toFixed(1)}/s
                  {/if}
                </div>
              </div>
            </div>
            <button class="mini-close" onclick={() => (selectedNodeId = null)}>✕</button>
          </div>

          <div class="insp-actions">
            <button class="act-btn wire-act" onclick={handleWireFromSelected}>
              🔗 Wire
            </button>
            {#if !selectedNode.fixed}
              {#if selectedUpgradeCost !== null}
                <button
                  class="act-btn upg-act"
                  disabled={hudCash < selectedUpgradeCost}
                  onclick={handleUpgradeSelected}
                >
                  ⬆ Lv.{selectedNode.level + 1} (${selectedUpgradeCost})
                </button>
              {:else}
                <span class="max-badge">★ MAX LV.3</span>
              {/if}
              <button class="act-btn sell-act" onclick={handleDeleteSelected}>
                🗑 +${selectedRefund}
              </button>
            {/if}
          </div>
        </div>
      {/if}

      <!-- MODE & NODE PALETTE -->
      <div class="palette-section">
        <div class="mode-row">
          <button
            class="mode-btn"
            class:selected={tool === 'inspect'}
            onclick={() => selectTool('inspect')}
          >
            👆 Inspect / Upgrade
          </button>
          <button
            class="mode-btn wire-btn"
            class:selected={tool === 'wire'}
            onclick={() => selectTool('wire')}
          >
            🔗 Wire Mode
          </button>
        </div>

        <div class="node-palette">
          {#each BUILDABLE_NODE_KINDS as kind}
            {@const entry = NODE_CATALOG[kind]}
            <button
              class="node-btn"
              class:selected={tool === kind}
              class:cant-afford={hudCash < entry.cost}
              style="--node-accent: {entry.color}"
              onclick={() => selectTool(kind)}
              title={`${entry.name}: ${entry.tip}`}
            >
              <span class="nb-icon">{entry.icon}</span>
              <span class="nb-label">{entry.shortLabel}</span>
              <span class="nb-cost">${entry.cost}</span>
            </button>
          {/each}
        </div>
      </div>
    </aside>
  </div>

  <!-- CONTRACT SELECTOR MODAL -->
  {#if showContracts}
    <div
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      onclick={(e) => {
        if (e.target === e.currentTarget) showContracts = false;
      }}
      onkeydown={(e) => {
        if (e.key === 'Escape') showContracts = false;
      }}
      tabindex="-1"
    >
      <div class="modal-card contracts-modal">
        <div class="modal-header">
          <div class="modal-title-group">
            <h2>Client Contracts</h2>
            <span class="total-stars-pill" title="Total Contract Stars">
              ★ {totalEarnedStars}/{CONTRACTS.length * 3}
            </span>
          </div>
          <button class="mini-close" onclick={() => (showContracts = false)}>✕</button>
        </div>

        <div class="contracts-list">
          {#each CONTRACTS as c}
            {@const cleared = progress.clearedIds.includes(c.id)}
            {@const unlocked = c.index < unlockedCount || cleared}
            {@const stars = progress.bestStars?.[c.id] ?? (cleared ? 1 : 0)}
            <button
              class="contract-item"
              class:active={activeContractId === c.id}
              class:cleared
              disabled={!unlocked}
              onclick={() => startContract(c.id)}
            >
              <div class="ci-left">
                <span class="ci-num">{cleared ? '✓' : unlocked ? c.index + 1 : '🔒'}</span>
                <div>
                  <div class="ci-title">{c.name} <span class="ci-client">· {c.client}</span></div>
                  <div class="ci-meta">
                    {c.baseRps} RPS · {Math.round(c.getRatio * 100)}% GET
                    {#if c.postRatio > 0} · {Math.round(c.postRatio * 100)}% POST{/if}
                    {#if c.ddosRatio > 0} · {Math.round(c.ddosRatio * 100)}% DDoS{/if}
                  </div>
                </div>
              </div>
              <div class="ci-right">
                <div class="ci-stars" aria-label="{stars} of 3 stars">
                  {#each [1, 2, 3] as s}
                    <span class="star-glyph" class:lit={stars >= s}>★</span>
                  {/each}
                </div>
                <div class="ci-sla">
                  <span>{c.slaUptime}% UP</span>
                  <span>≤{c.slaLatencyMs}ms</span>
                </div>
              </div>
            </button>
          {/each}

          <button
            class="contract-item sandbox-item"
            class:active={activeContractId === 'sandbox'}
            onclick={() => startContract('sandbox')}
          >
            <div class="ci-left">
              <span class="ci-num">🧪</span>
              <div>
                <div class="ci-title">Sandbox Lab</div>
                <div class="ci-meta">Unlimited budget · Live RPS, POST & DDoS controls</div>
              </div>
            </div>
            <div class="ci-sla"><span>OPEN</span></div>
          </button>
        </div>
      </div>
    </div>
  {/if}

  <!-- CONTRACT VICTORY / BANKRUPTCY OVERLAY -->
  {#if hudStatus === 'won' || hudStatus === 'bankrupt'}
    <div class="modal-backdrop">
      <div class="modal-card result-modal" class:won={hudStatus === 'won'}>
        <div class="res-badge">{hudStatus === 'won' ? 'SLA CERTIFIED' : 'INSOLVENT'}</div>
        {#if hudStatus === 'won'}
          <div class="res-stars" aria-label="{hudEarnedStars} of 3 stars">
            {#each [1, 2, 3] as s}
              <span class="res-star" class:lit={hudEarnedStars >= s}>★</span>
            {/each}
          </div>
        {/if}
        <h2>
          {hudStatus === 'won'
            ? `${currentContract.name} Cleared!`
            : 'Budget Depleted'}
        </h2>
        <p class="res-sub">
          {hudStatus === 'won'
            ? `${currentContract.client} signed off on your architecture!`
            : 'Upkeep exceeded revenue. Optimize with CDN/Cache or leaner nodes.'}
        </p>

        <div class="res-stats">
          <div><span>Uptime</span><b>{hudUptime.toFixed(1)}%</b></div>
          <div><span>Latency</span><b>{hudLatency}ms</b></div>
          <div><span>Served</span><b>{hudTotalServed}</b></div>
          <div><span>Peak RPS</span><b>{hudPeakRps}</b></div>
          {#if hudTotalBlocked > 0}
            <div><span>DDoS Blocked</span><b>{hudTotalBlocked}</b></div>
          {/if}
          <div><span>Cash</span><b>${hudCash}</b></div>
        </div>

        <div class="res-actions">
          {#if hudStatus === 'won' && nextContractDef}
            <button class="primary-btn" onclick={() => startContract(nextContractDef.id)}>
              Next: {nextContractDef.name} →
            </button>
          {/if}
          {#if hudStatus === 'won'}
            <button class="secondary-btn" onclick={keepBuildingAfterWin}>
              Keep Building
            </button>
          {:else}
            <button class="primary-btn" onclick={() => startContract(currentContract.id)}>
              Retry Contract
            </button>
          {/if}
          <button class="secondary-btn" onclick={() => (showContracts = true)}>
            Contracts
          </button>
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
  .sysarch-shell {
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    min-height: 0;
    background: #060c17;
    color: #e2e8f0;
    font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    user-select: none;
    -webkit-user-select: none;
    overflow: hidden;
  }

  /* HUD BAR */
  .hud-bar {
    flex: 0 0 auto;
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 6px 10px;
    background: linear-gradient(180deg, #0d182d 0%, #091222 100%);
    border-bottom: 1px solid rgba(56, 189, 248, 0.22);
    z-index: 10;
  }

  .hud-row {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: nowrap;
  }

  .hud-top {
    justify-content: space-between;
  }

  .contract-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px 4px 6px;
    border-radius: 999px;
    border: 1px solid rgba(56, 189, 248, 0.35);
    background: rgba(14, 30, 56, 0.9);
    color: #f1f5f9;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
    min-width: 0;
  }

  .contract-badge {
    background: #0284c7;
    color: #fff;
    padding: 1px 6px;
    border-radius: 999px;
    font-size: 10px;
    font-weight: 800;
  }

  .contract-name {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 120px;
  }

  .caret {
    opacity: 0.7;
    font-size: 10px;
  }

  .cash-pill {
    display: inline-flex;
    align-items: baseline;
    gap: 5px;
    padding: 4px 9px;
    border-radius: 8px;
    background: rgba(16, 185, 129, 0.14);
    border: 1px solid rgba(16, 185, 129, 0.35);
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }

  .cash-pill.low {
    background: rgba(244, 63, 94, 0.16);
    border-color: rgba(244, 63, 94, 0.45);
  }

  .cash-val {
    font-size: 13px;
    font-weight: 800;
    color: #34d399;
  }

  .cash-pill.low .cash-val {
    color: #fb7185;
  }

  .cash-rate {
    font-size: 10px;
    color: #6ee7b7;
  }

  .cash-rate.neg {
    color: #fda4af;
  }

  .ctrl-group {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .icon-btn {
    min-width: 32px;
    height: 28px;
    padding: 0 7px;
    border-radius: 7px;
    border: 1px solid rgba(148, 163, 184, 0.28);
    background: rgba(15, 23, 42, 0.85);
    color: #e2e8f0;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
  }

  .icon-btn.active {
    background: #0284c7;
    border-color: #38bdf8;
    color: #fff;
  }

  /* METRICS ROW */
  .hud-metrics {
    flex-wrap: wrap;
    row-gap: 4px;
    column-gap: 5px;
    overflow-x: visible;
  }

  .metric-chip {
    display: inline-flex;
    align-items: baseline;
    gap: 3px;
    padding: 3px 7px;
    border-radius: 6px;
    background: rgba(15, 23, 42, 0.78);
    border: 1px solid rgba(148, 163, 184, 0.22);
    font-family: ui-monospace, monospace;
    font-size: 11px;
    white-space: nowrap;
  }

  .metric-chip.good {
    border-color: rgba(16, 185, 129, 0.42);
  }

  .metric-chip.bad {
    border-color: rgba(244, 63, 94, 0.55);
    background: rgba(244, 63, 94, 0.14);
  }

  .m-lbl {
    font-size: 9px;
    color: #94a3b8;
    font-weight: 700;
  }

  .m-val {
    font-weight: 800;
    color: #f8fafc;
  }

  .metric-chip.good .m-val {
    color: #34d399;
  }

  .metric-chip.bad .m-val {
    color: #fb7185;
  }

  .m-tgt {
    font-size: 9px;
    color: #64748b;
  }

  .sparkline-chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 6px;
    border-radius: 6px;
    background: rgba(15, 23, 42, 0.82);
    border: 1px solid rgba(56, 189, 248, 0.28);
    flex: 0 0 auto;
  }

  .sla-sparkline {
    width: 64px;
    height: 18px;
    display: block;
  }

  .spark-lbl {
    font-size: 8px;
    font-weight: 700;
    color: #64748b;
    font-family: ui-monospace, monospace;
  }

  .traffic-legend {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 3px 7px;
    border-radius: 6px;
    background: rgba(15, 23, 42, 0.78);
    border: 1px solid rgba(148, 163, 184, 0.22);
    font-family: ui-monospace, monospace;
    font-size: 9px;
    font-weight: 700;
    color: #cbd5e1;
    flex: 0 0 auto;
    white-space: nowrap;
  }

  .leg-item {
    display: inline-flex;
    align-items: center;
    gap: 2px;
  }

  .sla-bar-wrap {
    flex: 1 1 85px;
    min-width: 82px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .sla-track {
    height: 7px;
    border-radius: 999px;
    background: rgba(30, 41, 59, 0.9);
    border: 1px solid rgba(56, 189, 248, 0.25);
    overflow: hidden;
  }

  .sla-fill {
    height: 100%;
    background: linear-gradient(90deg, #06b6d4, #10b981);
    transition: width 0.15s linear;
  }

  .sla-txt {
    font-size: 9px;
    font-weight: 700;
    color: #7dd3fc;
    font-family: ui-monospace, monospace;
  }

  .sandbox-tag {
    font-size: 10px;
    font-weight: 700;
    color: #c084fc;
    margin-left: auto;
    white-space: nowrap;
  }

  .alert-pill {
    font-size: 10px;
    font-weight: 800;
    padding: 2px 6px;
    border-radius: 999px;
    white-space: nowrap;
  }

  .alert-pill.spike {
    background: rgba(245, 158, 11, 0.22);
    color: #fbbf24;
    border: 1px solid rgba(245, 158, 11, 0.5);
  }

  .alert-pill.ddos {
    background: rgba(244, 63, 94, 0.22);
    color: #fb7185;
    border: 1px solid rgba(244, 63, 94, 0.5);
  }

  /* WORKSPACE */
  .workspace {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  .canvas-stage {
    position: relative;
    flex: 1 1 auto;
    min-height: 0;
    width: 100%;
    overflow: hidden;
  }

  .arch-canvas {
    display: block;
    width: 100%;
    height: 100%;
    touch-action: none;
    cursor: crosshair;
  }

  .toast-banner {
    position: absolute;
    top: 10px;
    left: 50%;
    transform: translateX(-50%);
    padding: 6px 14px;
    border-radius: 999px;
    background: rgba(15, 23, 42, 0.94);
    border: 1px solid rgba(56, 189, 248, 0.48);
    color: #e0f2fe;
    font-size: 12px;
    font-weight: 700;
    pointer-events: none;
    z-index: 6;
    white-space: nowrap;
  }

  .mode-banner {
    position: absolute;
    bottom: 8px;
    left: 50%;
    transform: translateX(-50%);
    padding: 5px 12px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 700;
    pointer-events: none;
    z-index: 5;
    white-space: nowrap;
    max-width: 94%;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .mode-banner.wire {
    background: rgba(8, 47, 73, 0.92);
    border: 1px solid #22d3ee;
    color: #a5f3fc;
  }

  .mode-banner.build {
    background: rgba(15, 23, 42, 0.92);
    border: 1px solid rgba(56, 189, 248, 0.5);
    color: #e2e8f0;
  }

  .pause-pill {
    position: absolute;
    top: 10px;
    right: 10px;
    padding: 4px 10px;
    border-radius: 999px;
    background: rgba(245, 158, 11, 0.2);
    border: 1px solid #f59e0b;
    color: #fde68a;
    font-size: 10px;
    font-weight: 800;
    pointer-events: none;
  }

  .hint-popover {
    position: absolute;
    top: 10px;
    left: 10px;
    right: 10px;
    max-width: 360px;
    padding: 10px 12px;
    border-radius: 12px;
    background: rgba(9, 17, 32, 0.96);
    border: 1px solid rgba(56, 189, 248, 0.45);
    box-shadow: 0 12px 30px rgba(0, 0, 0, 0.5);
    z-index: 8;
    font-size: 12px;
  }

  .hint-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 4px;
    color: #7dd3fc;
  }

  .hint-desc {
    margin: 0 0 6px;
    color: #cbd5e1;
  }

  .hint-tip {
    margin: 0 0 8px;
    color: #fde68a;
    font-weight: 600;
  }

  .legend-row {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    font-size: 10px;
    color: #94a3b8;
    border-top: 1px solid rgba(148, 163, 184, 0.2);
    padding-top: 6px;
  }

  .dot,
  .ring {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    vertical-align: middle;
    margin-right: 3px;
  }

  .dot.get { background: #22d3ee; }
  .dot.post { background: #fbbf24; }
  .dot.ddos { background: #f43f5e; }
  .ring { border: 2px solid; background: transparent; }
  .ring.ok { border-color: #10b981; }
  .ring.warn { border-color: #f59e0b; }
  .ring.crit { border-color: #f43f5e; }

  /* DOCK (Portrait Bottom) */
  .dock {
    flex: 0 0 auto;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 8px calc(8px + env(safe-area-inset-bottom, 0px));
    background: #091222;
    border-top: 1px solid rgba(56, 189, 248, 0.22);
  }

  .inspector-card {
    padding: 8px 10px;
    border-radius: 10px;
    background: rgba(15, 29, 52, 0.95);
    border: 1px solid rgba(251, 191, 36, 0.42);
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .insp-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }

  .insp-title {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .insp-icon {
    font-size: 20px;
  }

  .insp-name {
    font-size: 13px;
    font-weight: 800;
    color: #f8fafc;
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .lvl-tag {
    font-size: 10px;
    padding: 1px 6px;
    border-radius: 999px;
    background: #0284c7;
    color: #fff;
  }

  .insp-sub {
    font-size: 11px;
    color: #94a3b8;
    font-family: ui-monospace, monospace;
  }

  .insp-actions {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }

  .act-btn {
    flex: 1 1 auto;
    padding: 7px 10px;
    border-radius: 8px;
    border: 1px solid rgba(148, 163, 184, 0.3);
    background: #14243e;
    color: #f8fafc;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
  }

  .act-btn.wire-act {
    border-color: rgba(34, 211, 238, 0.5);
    color: #67e8f9;
  }

  .act-btn.upg-act {
    background: linear-gradient(135deg, #0284c7, #0891b2);
    border-color: #38bdf8;
    color: #fff;
  }

  .act-btn.upg-act:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .act-btn.sell-act {
    border-color: rgba(244, 63, 94, 0.45);
    color: #fda4af;
    flex: 0 0 auto;
  }

  .max-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0 10px;
    font-size: 11px;
    font-weight: 800;
    color: #fbbf24;
  }

  .palette-section {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .mode-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
  }

  .mode-btn {
    padding: 7px 8px;
    border-radius: 8px;
    border: 1px solid rgba(148, 163, 184, 0.25);
    background: rgba(15, 23, 42, 0.85);
    color: #cbd5e1;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;
  }

  .mode-btn.selected {
    background: rgba(2, 132, 199, 0.32);
    border-color: #38bdf8;
    color: #fff;
  }

  .mode-btn.wire-btn.selected {
    background: rgba(6, 182, 212, 0.3);
    border-color: #22d3ee;
    color: #a5f3fc;
  }

  .node-palette {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 4px;
  }

  .node-btn {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 1px;
    padding: 6px 2px;
    border-radius: 8px;
    border: 1px solid rgba(148, 163, 184, 0.24);
    background: rgba(15, 26, 46, 0.9);
    color: #f1f5f9;
    cursor: pointer;
    transition: transform 0.1s ease, border-color 0.12s ease;
  }

  .node-btn:active {
    transform: scale(0.95);
  }

  .node-btn.selected {
    border-color: var(--node-accent, #38bdf8);
    background: rgba(14, 42, 74, 0.95);
    box-shadow: 0 0 0 1px var(--node-accent, #38bdf8);
  }

  .node-btn.cant-afford {
    opacity: 0.5;
  }

  .nb-icon {
    font-size: 16px;
    line-height: 1.1;
  }

  .nb-label {
    font-size: 9px;
    font-weight: 800;
    letter-spacing: 0.02em;
  }

  .nb-cost {
    font-size: 9px;
    color: #6ee7b7;
    font-family: ui-monospace, monospace;
    font-weight: 700;
  }

  .sandbox-panel {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;
    padding: 6px 8px;
    border-radius: 8px;
    background: rgba(88, 28, 135, 0.22);
    border: 1px solid rgba(192, 132, 252, 0.35);
  }

  .sb-slider {
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-size: 10px;
    color: #e9d5ff;
  }

  .sb-slider input {
    width: 100%;
    accent-color: #c084fc;
  }

  /* LANDSCAPE ADAPTIVE LAYOUT */
  @media (orientation: landscape) and (min-width: 640px) {
    .hud-bar {
      flex-direction: row;
      align-items: center;
      justify-content: space-between;
      padding: 5px 12px;
      gap: 10px;
    }

    .hud-top {
      flex: 0 0 auto;
      gap: 8px;
    }

    .hud-metrics {
      flex: 1 1 auto;
      justify-content: flex-end;
    }

    .sla-bar-wrap {
      flex: 0 1 140px;
    }

    .workspace {
      flex-direction: row;
    }

    .dock {
      width: 236px;
      border-top: none;
      border-left: 1px solid rgba(56, 189, 248, 0.22);
      padding: 8px;
      overflow-y: auto;
      justify-content: space-between;
    }

    .node-palette {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 6px;
    }

    .node-btn {
      flex-direction: row;
      justify-content: flex-start;
      padding: 7px 8px;
      gap: 6px;
    }

    .nb-cost {
      margin-left: auto;
      font-size: 10px;
    }

    .nb-label {
      font-size: 11px;
    }

    .sandbox-panel {
      grid-template-columns: 1fr;
    }
  }

  /* MODALS */
  .modal-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(2, 6, 18, 0.78);
    backdrop-filter: blur(4px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 14px;
    z-index: 40;
  }

  .modal-card {
    width: 100%;
    max-width: 440px;
    max-height: 86vh;
    overflow-y: auto;
    border-radius: 14px;
    background: #0c172b;
    border: 1px solid rgba(56, 189, 248, 0.4);
    padding: 14px;
    box-shadow: 0 20px 50px rgba(0, 0, 0, 0.6);
  }

  .modal-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 10px;
  }

  .modal-header h2 {
    margin: 0;
    font-size: 16px;
    color: #f8fafc;
  }

  .modal-title-group {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .total-stars-pill {
    padding: 2px 8px;
    border-radius: 999px;
    background: rgba(251, 191, 36, 0.16);
    border: 1px solid rgba(251, 191, 36, 0.45);
    color: #fbbf24;
    font-size: 11px;
    font-weight: 800;
    font-family: ui-monospace, monospace;
  }

  .mini-close {
    width: 26px;
    height: 26px;
    border-radius: 6px;
    border: 1px solid rgba(148, 163, 184, 0.3);
    background: rgba(15, 23, 42, 0.8);
    color: #cbd5e1;
    cursor: pointer;
    font-size: 12px;
  }

  .contracts-list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .contract-item {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    padding: 9px 10px;
    border-radius: 10px;
    border: 1px solid rgba(148, 163, 184, 0.22);
    background: rgba(15, 26, 46, 0.85);
    color: #f1f5f9;
    text-align: left;
    cursor: pointer;
  }

  .contract-item.active {
    border-color: #38bdf8;
    background: rgba(2, 132, 199, 0.22);
  }

  .contract-item.cleared .ci-num {
    background: #10b981;
    color: #04111f;
  }

  .contract-item:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .sandbox-item {
    border-color: rgba(192, 132, 252, 0.4);
    background: rgba(88, 28, 135, 0.22);
  }

  .ci-left {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .ci-num {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: #1e293b;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 11px;
    font-weight: 800;
    flex: 0 0 auto;
  }

  .ci-title {
    font-size: 13px;
    font-weight: 700;
  }

  .ci-client {
    font-weight: 500;
    color: #94a3b8;
    font-size: 11px;
  }

  .ci-meta {
    font-size: 10px;
    color: #94a3b8;
    font-family: ui-monospace, monospace;
  }

  .ci-right {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 2px;
    flex-shrink: 0;
  }

  .ci-stars {
    display: inline-flex;
    gap: 1px;
    font-size: 12px;
    line-height: 1;
  }

  .star-glyph {
    color: #334155;
  }

  .star-glyph.lit {
    color: #fbbf24;
    text-shadow: 0 0 6px rgba(251, 191, 36, 0.45);
  }

  .ci-sla {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    font-size: 10px;
    font-weight: 700;
    color: #7dd3fc;
    font-family: ui-monospace, monospace;
    white-space: nowrap;
  }

  /* RESULT MODAL */
  .result-modal {
    text-align: center;
  }

  .res-stars {
    display: flex;
    justify-content: center;
    gap: 6px;
    margin: 4px 0 6px;
    font-size: 26px;
    line-height: 1;
  }

  .res-star {
    color: #334155;
  }

  .res-star.lit {
    color: #fbbf24;
    text-shadow: 0 0 12px rgba(251, 191, 36, 0.55);
  }

  .res-badge {
    display: inline-block;
    padding: 3px 10px;
    border-radius: 999px;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.08em;
    background: rgba(244, 63, 94, 0.2);
    color: #fda4af;
    border: 1px solid rgba(244, 63, 94, 0.5);
    margin-bottom: 6px;
  }

  .result-modal.won .res-badge {
    background: rgba(16, 185, 129, 0.2);
    color: #6ee7b7;
    border-color: rgba(16, 185, 129, 0.5);
  }

  .result-modal h2 {
    margin: 4px 0;
    font-size: 20px;
  }

  .res-sub {
    margin: 0 0 12px;
    font-size: 12px;
    color: #94a3b8;
  }

  .res-stats {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
    margin-bottom: 14px;
  }

  .res-stats div {
    padding: 8px 6px;
    border-radius: 8px;
    background: rgba(15, 26, 46, 0.9);
    border: 1px solid rgba(148, 163, 184, 0.2);
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .res-stats span {
    font-size: 10px;
    color: #94a3b8;
  }

  .res-stats b {
    font-size: 14px;
    color: #f8fafc;
    font-family: ui-monospace, monospace;
  }

  .res-actions {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .primary-btn {
    padding: 10px 14px;
    border-radius: 10px;
    border: none;
    background: linear-gradient(135deg, #06b6d4, #10b981);
    color: #04111f;
    font-size: 14px;
    font-weight: 800;
    cursor: pointer;
  }

  .secondary-btn {
    padding: 9px 14px;
    border-radius: 10px;
    border: 1px solid rgba(148, 163, 184, 0.35);
    background: rgba(15, 23, 42, 0.85);
    color: #e2e8f0;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
  }
</style>
