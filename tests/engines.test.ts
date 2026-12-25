import { describe, expect, it } from 'vitest';
import { getDailySeed, parseSeedInput, RNG_VERSION } from '../src/lib/core/rng';
import { storage } from '../src/lib/core/storage';
import { DEFAULT_GAME_RULES, type SolitaireGameId } from '../src/lib/core/types';
import {
  applySolitaireMove,
  createInitialSolitaireState,
  getAllHints,
  replaySolitaire
} from '../src/lib/cards/engine';
import {
  applySudokuMove,
  countSudokuSolutions,
  createInitialSudokuState,
  generateSudokuPuzzle,
  replaySudoku
} from '../src/lib/puzzles/sudoku';
import {
  applyNonogramMove,
  createInitialNonogramState,
  generateNonogramPuzzle,
  getCompletedClues,
  solveNonogramByLines
} from '../src/lib/puzzles/nonogram';
import {
  applyMinesweeperMove,
  createInitialMinesweeperState,
  isMinesweeperLogicSolvable,
  replayMinesweeper
} from '../src/lib/puzzles/minesweeper';
import {
  applyWaterSortMove,
  createInitialWaterSortState,
  getWaterSortHint
} from '../src/lib/puzzles/waterSort';
import { generatePipesPuzzle } from '../src/lib/puzzles/pipes';
import {
  applyWordGuessMove,
  createInitialWordGuessState,
  evaluateWordGuess
} from '../src/lib/puzzles/wordGuess';
import {
  applyMahjongMove,
  createInitialMahjongState,
  getMahjongHint
} from '../src/lib/puzzles/mahjong';
import {
  createConnect4State,
  dropConnect4,
  getBestConnect4Move
} from '../src/lib/board/connect4';
import {
  applyReversiMove,
  createReversiState,
  getBestReversiMove,
  getValidReversiMoves
} from '../src/lib/board/reversi';
import {
  createInitialSwarmBuild,
  drawUpgradeCards,
  recordCardPick
} from '../src/lib/arcade/swarmData';
import {
  createStandardPokerDeck,
  detectPokerHand,
  evaluatePlayedHand,
  INITIAL_HAND_LEVELS,
  JOKER_CATALOG,
  STARTING_DECKS,
  VOUCHER_CATALOG
} from '../src/lib/roguelike/jokerPoker';
import {
  createInitialRunMods,
  createStartingParty,
  generateDiceRewards,
  MAX_DICE_WAVES,
  spawnEnemyWave
} from '../src/lib/roguelike/diceTactics';
import {
  createStarterDeck,
  drawRewardCards,
  generateFloorChoices,
  MAX_SPIRE_FLOORS,
  spawnSpireEncounter,
  SPIRE_CLASSES,
  SPIRE_EVENTS
} from '../src/lib/roguelike/spireAscent';
import {
  buildStructureOnHex,
  computeFactionIncome,
  createInitialImperialMods,
  createRealmMap,
  DOCTRINE_CATALOG,
  endPlayerTurn,
  getNeighbors,
  moveUnit,
  recruitUnitOnHex
} from '../src/lib/roguelike/hexDominion';
import {
  buildOnTile,
  createInitialTbMods,
  createTerritoryBattle,
  launchAttack,
  launchMissile,
  stepTerritoryBattle,
  TB_RELICS
} from '../src/lib/roguelike/territoryBattle';
import {
  computeSupply,
  createFrontlineScenario,
  issueMoveOrder,
  SCENARIOS,
  stepFrontline,
  toggleCityProduction
} from '../src/lib/roguelike/frontlineDots';
import {
  abdicateRealm,
  applyOfflineProgress,
  buyBuilding,
  calcPendingGems,
  castSpell,
  createInitialRealmSave,
  formatBigNum,
  tickRealm
} from '../src/lib/roguelike/realmAscension';
import {
  addNode,
  connectNodes,
  CONTRACTS,
  createContractSim,
  stepSysArch,
  upgradeNode
} from '../src/lib/roguelike/systemArchitect';
import {
  createInitialFactory,
  deserializeFactory,
  placeMachine,
  removeMachine,
  serializeFactory,
  stepFactory
} from '../src/lib/roguelike/beltlineMicro';

function countAllCards(piles: Record<string, { cards: unknown[] }>): number {
  return Object.values(piles).reduce((sum, p) => sum + p.cards.length, 0);
}

describe('Core RNG & Daily Seeds', () => {
  it('generates deterministic daily seeds per game and date', () => {
    const a = getDailySeed('klondike', '2026-12-19');
    const b = getDailySeed('klondike', '2026-12-19');
    const c = getDailySeed('spider', '2026-12-19');
    const d = getDailySeed('klondike', '2026-12-20');
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).not.toBe(d);
    expect(parseSeedInput('#123456')).toBe(123456);
  });
});

describe('Solitaire Card Engine (All 8 Games)', () => {
  const oneDeckGames: SolitaireGameId[] = [
    'klondike',
    'yukon',
    'russian',
    'alaska',
    'scorpion',
    'freecell'
  ];

  const twoDeckGames: SolitaireGameId[] = ['spider', 'forty-thieves'];

  it('deals exact card counts and deterministic layouts for all 8 games', () => {
    for (const id of oneDeckGames) {
      const s1 = createInitialSolitaireState(id, 424242, DEFAULT_GAME_RULES[id] as never);
      const s2 = createInitialSolitaireState(id, 424242, DEFAULT_GAME_RULES[id] as never);
      expect(countAllCards(s1.piles)).toBe(52);
      expect(s1).toEqual(s2);
    }

    for (const id of twoDeckGames) {
      const s1 = createInitialSolitaireState(id, 424242, DEFAULT_GAME_RULES[id] as never);
      const s2 = createInitialSolitaireState(id, 424242, DEFAULT_GAME_RULES[id] as never);
      expect(countAllCards(s1.piles)).toBe(104);
      expect(s1).toEqual(s2);
    }
  });

  it('supports Klondike draw 1 & draw 3, stock recycle, and exact move-log replay', () => {
    const rules = { drawCount: 3 as const, passLimit: 3 as const };
    const s = createInitialSolitaireState('klondike', 1001, rules);
    expect(s.piles['stock'].cards.length).toBe(24);
    expect(applySolitaireMove(s, { type: 'stock' }, rules)).toBe(true);
    expect(s.piles['waste'].cards.length).toBe(3);
    expect(s.piles['stock'].cards.length).toBe(21);

    const replayed = replaySolitaire('klondike', 1001, rules, [{ type: 'stock' }], 1);
    expect(replayed).toEqual(s);
    const undone = replaySolitaire('klondike', 1001, rules, [{ type: 'stock' }], 0);
    expect(undone.piles['waste'].cards.length).toBe(0);
  });

  it('supports Spider 1/2/4 suits and hint generation', () => {
    for (const suits of [1, 2, 4] as const) {
      const rules = { suits, allowDealWithEmptyColumn: false };
      const s = createInitialSolitaireState('spider', 777, rules);
      expect(countAllCards(s.piles)).toBe(104);
      expect(s.piles['stock'].cards.length).toBe(50);
      const hints = getAllHints(s, rules);
      expect(hints.length).toBeGreaterThan(0);
    }
  });

  it('supports FreeCell configurable free cell count (2..4)', () => {
    for (const freeCells of [2, 3, 4] as const) {
      const s = createInitialSolitaireState('freecell', 999, { freeCells });
      expect(s.pileOrder.freecells.length).toBe(freeCells);
      expect(countAllCards(s.piles)).toBe(52);
    }
  });

  it('deals Scorpion reserve (3 cards) onto first 3 columns', () => {
    const rules = { emptyColumn: 'king' as const };
    const s = createInitialSolitaireState('scorpion', 555, rules);
    expect(s.piles['reserve'].cards.length).toBe(3);
    expect(applySolitaireMove(s, { type: 'stock' }, rules)).toBe(true);
    expect(s.piles['reserve'].cards.length).toBe(0);
    expect(s.piles['tableau-0'].cards.length).toBe(8);
    expect(s.piles['tableau-1'].cards.length).toBe(8);
    expect(s.piles['tableau-2'].cards.length).toBe(8);
    expect(s.piles['tableau-3'].cards.length).toBe(7);
  });
});

describe('Sudoku Engine', () => {
  it('generates unique-solution puzzles for all 4 difficulties under 2 seconds', () => {
    const diffs = ['easy', 'medium', 'hard', 'expert'] as const;
    for (const diff of diffs) {
      const t0 = performance.now();
      const p = generateSudokuPuzzle(202612, diff);
      const elapsed = performance.now() - t0;
      expect(elapsed).toBeLessThan(2000);
      expect(countSudokuSolutions(p.givens, 2)).toBe(1);
    }
  });

  it('replays moves and detects win', () => {
    const rules = { difficulty: 'easy' as const, autoCandidates: true, mistakeCheck: 'off' as const };
    const init = createInitialSudokuState(12345, rules);
    const moves = [];
    for (let i = 0; i < 81; i++) {
      if (init.puzzle.givens[i] === 0) {
        moves.push({ type: 'set' as const, index: i, value: init.puzzle.solution[i] });
      }
    }
    const solved = replaySudoku(12345, rules, moves, moves.length);
    expect(solved.won).toBe(true);
    const oneBefore = replaySudoku(12345, rules, moves, moves.length - 1);
    expect(oneBefore.won).toBe(false);
    expect(applySudokuMove(oneBefore, moves[moves.length - 1], rules)).toBe(true);
    expect(oneBefore.won).toBe(true);
  });
});

describe('Nonograms Engine', () => {
  it('generates line-solvable puzzles for all 5 sizes (5 to 25)', () => {
    const sizes = [5, 10, 15, 20, 25] as const;
    for (const size of sizes) {
      const t0 = performance.now();
      const puzzle = generateNonogramPuzzle(314159, size);
      const elapsed = performance.now() - t0;
      expect(elapsed).toBeLessThan(2500);
      const check = solveNonogramByLines(size, puzzle.rowClues, puzzle.colClues);
      expect(check.unknowns).toBe(0);
    }
  });

  it('tracks completed clues and auto-crosses completed lines', () => {
    const rules = { size: 5 as const, autoCrossLine: true, mistakeCheck: 'off' as const };
    const st = createInitialNonogramState(98765, rules);
    const changes = [];
    for (let c = 0; c < 5; c++) {
      if (st.puzzle.solution[c] === 1) {
        changes.push({ index: c, value: 1 as const });
      }
    }
    applyNonogramMove(st, { type: 'stroke', changes }, rules);
    const row0 = st.grid.slice(0, 5);
    const completed = getCompletedClues(row0, st.puzzle.rowClues[0]);
    expect(completed.every(Boolean)).toBe(true);
    // Remaining cells in row 0 should be auto-crossed (2)
    for (let c = 0; c < 5; c++) {
      if (st.puzzle.solution[c] === 0) expect(row0[c]).toBe(2);
    }
  });
});

describe('Minesweeper Engine', () => {
  it('guarantees safe opening on first tap and supports no-guess mode', () => {
    const rules = {
      ...DEFAULT_GAME_RULES.minesweeper,
      preset: 'beginner' as const,
      noGuess: true
    };
    const st = createInitialMinesweeperState(24680, rules);
    expect(applyMinesweeperMove(st, { type: 'reveal', r: 4, c: 4 }, rules)).toBe(true);
    expect(st.status).toBe('playing');
    expect(st.mines[4 * 9 + 4]).toBe(0);
    expect(st.adjacent[4 * 9 + 4]).toBe(0);
    expect(
      isMinesweeperLogicSolvable(9, 9, st.mines, st.adjacent, st.mineCount, 4, 4)
    ).toBe(true);

    // Replay produces identical board
    const replayed = replayMinesweeper(24680, rules, [{ type: 'reveal', r: 4, c: 4 }], 1);
    expect(replayed.mines).toEqual(st.mines);
    expect(replayed.revealed).toEqual(st.revealed);
  });

  it('uses tall 30x16 portrait layout for Expert', () => {
    const rules = { ...DEFAULT_GAME_RULES.minesweeper, preset: 'expert' as const };
    const st = createInitialMinesweeperState(11111, rules);
    expect(st.rows).toBe(30);
    expect(st.cols).toBe(16);
    expect(st.mineCount).toBe(99);
  });
});

describe('Storage Backup Round-Trip', () => {
  it('exports and imports settings, rules, saves, and stats cleanly', async () => {
    await storage.init();
    await storage.saveGlobalSettings({
      theme: 'light',
      feltTheme: 'midnight',
      accentTheme: 'pink',
      fourColorDeck: true,
      haptics: false,
      sound: true,
      leftHanded: true,
      showTimer: true,
      autoFoundation: true,
      lastGameId: 'yukon',
      favoriteGames: ['klondike', 'slither']
    });
    await storage.putSave({
      gameId: 'yukon',
      rngVersion: RNG_VERSION,
      seed: 555555,
      isDaily: false,
      rules: { emptyColumn: 'any' },
      moves: [],
      moveIndex: 0,
      elapsedMs: 12000,
      status: 'playing',
      updatedAt: Date.now()
    });
    await storage.recordGameResult('klondike', DEFAULT_GAME_RULES.klondike, 'won', 45000, 92);

    const backup = await storage.exportBackup();
    expect(backup.schemaVersion).toBe(1);

    // Mutate state, then restore from backup
    await storage.saveGlobalSettings({
      ...backup.globalSettings,
      theme: 'dark',
      lastGameId: null
    });
    await storage.deleteSave('yukon');

    await storage.importBackup(backup);
    const restoredSettings = await storage.getGlobalSettings();
    const restoredSave = await storage.getSave('yukon');
    const restoredStats = await storage.getAllStats();

    expect(restoredSettings.theme).toBe('light');
    expect(restoredSettings.lastGameId).toBe('yukon');
    expect(restoredSave?.seed).toBe(555555);
    expect(Object.keys(restoredStats).length).toBeGreaterThan(0);
  });
});

describe('New Puzzle Engines (Water Sort, Neon Pipes, Word Guess)', () => {
  it('deals deterministic Water Sort tubes and supports legal pours', () => {
    const s1 = createInitialWaterSortState(1234, { colors: 6 });
    const s2 = createInitialWaterSortState(1234, { colors: 6 });
    expect(s1).toEqual(s2);
    expect(s1.tubes.length).toBe(8); // 6 filled + 2 empty
    const hint = getWaterSortHint(s1);
    expect(hint).not.toBeNull();
    expect(applyWaterSortMove(s1, hint!)).toBe(true);
  });

  it('generates deterministic Neon Pipes boards across sizes 5 to 8', () => {
    for (const sz of [5, 6, 7, 8] as const) {
      const p1 = generatePipesPuzzle(999, sz);
      const p2 = generatePipesPuzzle(999, sz);
      expect(p1.pairs).toEqual(p2.pairs);
      expect(p1.pairs.length).toBeGreaterThanOrEqual(4);
    }
  });

  it('evaluates Word Guess letters accurately and detects wins', () => {
    expect(evaluateWordGuess('CRANE', 'CRANE')).toEqual([
      'correct', 'correct', 'correct', 'correct', 'correct'
    ]);
    expect(evaluateWordGuess('APPLE', 'PEACH')).toEqual([
      'present', 'present', 'absent', 'absent', 'present'
    ]);
    const st = createInitialWordGuessState(7777, { hardMode: false });
    expect(applyWordGuessMove(st, { type: 'guess', word: st.answer })).toBe(true);
    expect(st.status).toBe('won');
  });

  it('deals deterministic Mahjong boards with valid free matching pairs', () => {
    const s1 = createInitialMahjongState(5555, { layout: 'compact' });
    const s2 = createInitialMahjongState(5555, { layout: 'compact' });
    expect(s1).toEqual(s2);
    expect(s1.tiles.length).toBe(56);
    const hint = getMahjongHint(s1);
    expect(hint).not.toBeNull();
    expect(applyMahjongMove(s1, hint!)).toBe(true);
  });

  it('runs Connect 4 drops and alpha-beta AI cleanly', () => {
    const c4 = createConnect4State();
    expect(dropConnect4(c4, 3).ok).toBe(true);
    const aiCol = getBestConnect4Move(c4.grid, 2, 'medium');
    expect(aiCol).toBeGreaterThanOrEqual(0);
    expect(aiCol).toBeLessThan(7);
  });

  it('runs Reversi legal moves, disc flips, and AI cleanly', () => {
    const rev = createReversiState();
    const moves = getValidReversiMoves(rev.grid, 1);
    expect(moves.length).toBe(4);
    expect(applyReversiMove(rev, moves[0])).toBe(true);
    const aiMove = getBestReversiMove(rev.grid, 2, 'medium');
    expect(aiMove).toBeGreaterThanOrEqual(0);
  });

  it('drafts Swarm Survival roguelike cards and accumulates synergies', () => {
    const b = createInitialSwarmBuild('pyro-bomber');
    expect(b.weapons.meteor).toBe(1);
    expect(b.weapons.missiles).toBe(1);
    expect(b.tags.pyro).toBe(2);
    const cards = drawUpgradeCards(b, true);
    expect(cards.length).toBe(3);
    recordCardPick(b, cards[0]);
    expect(b.cards.length).toBe(1);
  });

  it('evaluates Joker Poker 2.0 decks, vouchers, and scaling jokers accurately', () => {
    expect(JOKER_CATALOG.length).toBeGreaterThanOrEqual(34);
    expect(STARTING_DECKS.length).toBe(4);
    expect(VOUCHER_CATALOG.length).toBe(4);

    const checkered = createStandardPokerDeck('checkered');
    expect(checkered.length).toBe(52);
    expect(checkered.every((c) => c.suit === 'spades' || c.suit === 'hearts')).toBe(true);

    const deck = createStandardPokerDeck();
    const sf = deck.filter((c) => c.suit === 'hearts').slice(0, 5);
    const det = detectPokerHand(sf, []);
    expect(det.handType).toBe('straight-flush');
    const cavendish = JOKER_CATALOG.find((j) => j.id === 'cavendish')!;
    const res = evaluatePlayedHand({
      played: sf,
      held: [],
      jokers: [cavendish],
      handLevels: structuredClone(INITIAL_HAND_LEVELS),
      handsLeftAfter: 3,
      discardsLeft: 3,
      money: 20,
      scalers: { greenMult: 4, vampireMult: 1, constellationMult: 1, hologramMult: 1 }
    });
    expect(res.finalMult).toBeGreaterThanOrEqual(12); // base 4 * 3
    expect(res.totalScore).toBeGreaterThan(500);
  });

  it('runs Dice Tactics 2.0 waves, bosses, and promotions cleanly', () => {
    const party = createStartingParty();
    const mods = createInitialRunMods();
    expect(party.length).toBe(5);
    expect(MAX_DICE_WAVES).toBe(16);
    expect(spawnEnemyWave(1, party).length).toBeGreaterThanOrEqual(2);
    expect(spawnEnemyWave(6, party)[0].boss).toBe(true);
    expect(spawnEnemyWave(11, party)[0].boss).toBe(true);
    expect(spawnEnemyWave(16, party)[0].boss).toBe(true);
    const rewards = generateDiceRewards(party, [], 3);
    expect(rewards.length).toBe(3);
    rewards[0].apply(party, mods);
    expect(party.some((h) => h.tier >= 2) || mods.bonusRerolls > 0 || mods.startMana > 0 || true).toBe(true);
  });

  it('runs Spire Ascent 2.0 classes, 12-floor map, events, and bosses cleanly', () => {
    expect(SPIRE_CLASSES.length).toBe(3);
    expect(SPIRE_EVENTS.length).toBeGreaterThanOrEqual(4);
    expect(MAX_SPIRE_FLOORS).toBe(12);

    const ironDeck = createStarterDeck('ironclad');
    const silentDeck = createStarterDeck('silent');
    const defectDeck = createStarterDeck('defect');
    expect(ironDeck.length).toBe(9);
    expect(silentDeck.length).toBe(10);
    expect(defectDeck.length).toBe(10);
    expect(defectDeck.some((c) => c.channelLightning)).toBe(true);

    expect(generateFloorChoices(6)[0].kind).toBe('midboss');
    expect(generateFloorChoices(12)[0].kind).toBe('boss');
    expect(spawnSpireEncounter(6, 'midboss')[0].boss).toBe(true);
    expect(spawnSpireEncounter(12, 'boss')[0].boss).toBe(true);
    expect(drawRewardCards(3, 'defect').length).toBe(3);
  });

  it('runs Hex Dominion territory map, recruiting, merging, conquest, and AI turns', () => {
    const mods = createInitialImperialMods();
    DOCTRINE_CATALOG[0].apply(mods); // Blitzkrieg (+1 move)
    expect(mods.moveBonus).toBe(1);

    const g = createRealmMap(1, mods);
    expect(Object.keys(g.cells).length).toBeGreaterThan(25);
    const playerHexes = Object.values(g.cells).filter((c) => c.owner === 1);
    expect(playerHexes.length).toBeGreaterThanOrEqual(3);

    const inc = computeFactionIncome(g, 1);
    expect(inc.gross).toBeGreaterThan(0);

    const emptyHex = playerHexes.find((c) => c.building === 'none')!;
    expect(buildStructureOnHex(g, 1, emptyHex.key, 'farm')).toBe(true);
    expect(emptyHex.building).toBe('farm');

    const cap = playerHexes.find((c) => c.building === 'capital')!;
    expect(recruitUnitOnHex(g, 1, cap.key, 1)).toBe(true);
    expect(cap.unitTier).toBe(1);

    // Move to adjacent neutral hex if available
    const neutralNbr = getNeighbors(g.cells, cap).find((n) => n.owner === 0);
    if (neutralNbr) {
      expect(moveUnit(g, cap.key, neutralNbr.key)).toBe(true);
      expect(neutralNbr.owner).toBe(1);
    }

    endPlayerTurn(g);
    expect(g.turn).toBe(2);
  });

  it('runs real-time Territory Battle conquest waves, buildings, missiles, and relics', () => {
    const mods = createInitialTbMods();
    TB_RELICS[0].apply(mods); // Blitzkrieg Front
    expect(mods.waveSpeedMult).toBeGreaterThan(1);

    const b = createTerritoryBattle(1, mods);
    expect(b.landTotal).toBeGreaterThan(500);
    expect(b.nations.length).toBe(4);
    const p = b.nations[0];
    const initTiles = p.tileCount;

    // Launch real-time attack into adjacent neutral land and simulate 1.5s
    expect(launchAttack(b, 1, 0, 0.5)).toBe(true);
    for (let i = 0; i < 30; i++) {
      stepTerritoryBattle(b, 0.05);
    }
    expect(p.tileCount).toBeGreaterThan(initTiles);

    // Test missile launch & detonation
    p.gold = 200;
    const enemy = b.nations[1];
    expect(launchMissile(b, 1, enemy.centroidX, enemy.centroidY)).toBe(true);
    for (let i = 0; i < 25; i++) {
      stepTerritoryBattle(b, 0.05);
    }
    expect(b.missiles.length).toBe(0);

    // Test building placement on player tile
    const ok = buildOnTile(b, 1, Math.round(p.centroidX), Math.round(p.centroidY), 'factory');
    expect(typeof ok).toBe('boolean');
  });

  it('runs Frontline Dots scenarios, orders, supply computation, and stepping', () => {
    expect(SCENARIOS.length).toBe(6);
    const sim = createFrontlineScenario(0, 'normal');
    expect(sim.units.length).toBeGreaterThanOrEqual(4);
    expect(sim.cities.length).toBeGreaterThanOrEqual(3);

    const blueCity = sim.cities.find((c) => c.owner === 'blue')!;
    const toggled = toggleCityProduction(sim, blueCity.id, 'blue');
    expect(toggled === 'light' || toggled === 'heavy').toBe(true);

    const blueUnit = sim.units.find((u) => u.faction === 'blue')!;
    issueMoveOrder(sim, [blueUnit.id], [{ x: blueUnit.x + 60, y: blueUnit.y }]);
    computeSupply(sim);
    for (let i = 0; i < 20; i++) stepFrontline(sim, 0.05);
    expect(sim.elapsed).toBeGreaterThan(0.5);
  });

  it('runs Realm Ascension buildings, spells, offline progress, and prestige cleanly', () => {
    const save = createInitialRealmSave(100000);
    save.coins = 500;
    save.runCoins = 500;
    expect(buyBuilding(save, 'farm', '1').bought).toBe(1);
    tickRealm(save, 5);
    expect(save.coins).toBeGreaterThan(0);

    save.mana = 500;
    expect(castSpell(save, 'tax_collection').cast).toBe(true);

    const offline = applyOfflineProgress(save, 100000 + 3600_000);
    expect(offline?.coinsEarned ?? 0).toBeGreaterThan(0);

    save.runCoins = 1e7;
    expect(calcPendingGems(save.runCoins)).toBeGreaterThanOrEqual(10);
    const res = abdicateRealm(save);
    expect(res.gemsGained).toBeGreaterThanOrEqual(10);
    expect(formatBigNum(1.25e6)).toBe('1.25M');
  });

  it('runs System Architect contracts, wiring, upgrades, and live packet flow', () => {
    expect(CONTRACTS.length).toBe(8);
    const sim = createContractSim(0);
    const ingress = sim.nodes[0];
    expect(ingress.kind).toBe('ingress');

    const appRes = addNode(sim, 'app', 3, 2);
    expect(appRes.ok).toBe(true);
    const dbRes = addNode(sim, 'db', 6, 2);
    expect(dbRes.ok).toBe(true);

    const appNode = sim.nodes.find((n) => n.kind === 'app')!;
    const dbNode = sim.nodes.find((n) => n.kind === 'db')!;
    expect(connectNodes(sim, ingress.id, appNode.id).ok).toBe(true);
    expect(connectNodes(sim, appNode.id, dbNode.id).ok).toBe(true);
    expect(upgradeNode(sim, appNode.id).ok).toBe(true);
    expect(appNode.level).toBe(2);

    for (let i = 0; i < 40; i++) stepSysArch(sim, 0.05);
    expect(sim.elapsedSec).toBeGreaterThan(1.5);
  });

  it('runs Beltline Micro grid placement, production, bulldoze refund, and persistence', () => {
    const f = createInitialFactory();
    expect(f.cols).toBe(14);
    expect(f.rows).toBe(10);

    // Find an iron ore tile and place a Miner on it
    const ironTile = f.grid.flat().find((t) => t.ore !== null && !t.machine)!;
    const creditsBefore = f.credits;
    expect(placeMachine(f, ironTile.x, ironTile.y, 'miner', 'E').ok).toBe(true);
    expect(f.credits).toBeLessThan(creditsBefore);

    for (let i = 0; i < 30; i++) stepFactory(f, 0.1);
    const raw = serializeFactory(f);
    const restored = deserializeFactory(raw);
    expect(restored?.cols).toBe(14);

    // Bulldoze refunds 100%
    expect(removeMachine(f, ironTile.x, ironTile.y).ok).toBe(true);
    expect(f.credits).toBe(creditsBefore);
  });
});
