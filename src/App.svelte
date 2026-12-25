<script lang="ts">
  import { onMount } from 'svelte';
  import { GAME_BY_ID } from './lib/core/games';
  import { haptics, setHapticsEnabled } from './lib/core/haptics';
  import { getDailySeed, getLocalDateString, randomSeed, RNG_VERSION } from './lib/core/rng';
  import { setSoundEnabled, sound } from './lib/core/sound';
  import { storage, toPlain } from './lib/core/storage';
  import {
    DEFAULT_GAME_RULES,
    DEFAULT_GLOBAL_SETTINGS,
    type BackupPayload,
    type GameId,
    type GameRulesMap,
    type GameSave,
    type GameStatsEntry,
    type GlobalSettings,
    type SolitaireGameId
  } from './lib/core/types';
  import {
    getAllHints,
    getNextAutoFinishMove,
    getSafeAutoFoundationMove,
    replaySolitaire
  } from './lib/cards/engine';
  import type { SolitaireHint, SolitaireMove, SolitaireState } from './lib/cards/types';
  import { getSudokuHintCell, replaySudoku, type SudokuMove, type SudokuState } from './lib/puzzles/sudoku';
  import {
    getNonogramHintLine,
    replayNonogram,
    type NonogramMove,
    type NonogramState
  } from './lib/puzzles/nonogram';
  import {
    getMinesweeperHintCell,
    replayMinesweeper,
    type MinesweeperMove,
    type MinesweeperState
  } from './lib/puzzles/minesweeper';
  import {
    getWaterSortHint,
    replayWaterSort,
    type WaterSortMove,
    type WaterSortState
  } from './lib/puzzles/waterSort';
  import { replayPipes, type PipesMove, type PipesState } from './lib/puzzles/pipes';
  import { replayWordGuess, type WordGuessMove, type WordGuessState } from './lib/puzzles/wordGuess';
  import {
    getMahjongHint,
    replayMahjong,
    type MahjongMove,
    type MahjongState
  } from './lib/puzzles/mahjong';

  import HomeScreen from './lib/components/HomeScreen.svelte';
  import GameBar from './lib/components/GameBar.svelte';
  import SolitaireBoard from './lib/components/SolitaireBoard.svelte';
  import SudokuBoard from './lib/components/SudokuBoard.svelte';
  import NonogramBoard from './lib/components/NonogramBoard.svelte';
  import MinesweeperBoard from './lib/components/MinesweeperBoard.svelte';
  import WaterSortBoard from './lib/components/WaterSortBoard.svelte';
  import PipesBoard from './lib/components/PipesBoard.svelte';
  import WordGuessBoard from './lib/components/WordGuessBoard.svelte';
  import MahjongBoard from './lib/components/MahjongBoard.svelte';
  import Connect4Board from './lib/components/Connect4Board.svelte';
  import ReversiBoard from './lib/components/ReversiBoard.svelte';
  import SlitherArena from './lib/components/SlitherArena.svelte';
  import AgarArena from './lib/components/AgarArena.svelte';
  import Game2048Board from './lib/components/Game2048Board.svelte';
  import BlockDropBoard from './lib/components/BlockDropBoard.svelte';
  import SwarmSurvival from './lib/components/SwarmSurvival.svelte';
  import BlackHoleArena from './lib/components/BlackHoleArena.svelte';
  import BallzBoard from './lib/components/BallzBoard.svelte';
  import DropMergeBoard from './lib/components/DropMergeBoard.svelte';
  import TetroBoard from './lib/components/TetroBoard.svelte';
  import FlappyNeon from './lib/components/FlappyNeon.svelte';
  import NeonInvaders from './lib/components/NeonInvaders.svelte';
  import JokerPokerBoard from './lib/components/JokerPokerBoard.svelte';
  import DiceTacticsBoard from './lib/components/DiceTacticsBoard.svelte';
  import SpireAscentBoard from './lib/components/SpireAscentBoard.svelte';
  import HexDominionBoard from './lib/components/HexDominionBoard.svelte';
  import TerritoryBattleBoard from './lib/components/TerritoryBattleBoard.svelte';
  import FrontlineDotsBoard from './lib/components/FrontlineDotsBoard.svelte';
  import RealmAscensionBoard from './lib/components/RealmAscensionBoard.svelte';
  import SystemArchitectBoard from './lib/components/SystemArchitectBoard.svelte';
  import BeltlineMicroBoard from './lib/components/BeltlineMicroBoard.svelte';
  import SettingsModal from './lib/components/SettingsModal.svelte';
  import StatsScreen from './lib/components/StatsScreen.svelte';
  import NewGameModal from './lib/components/NewGameModal.svelte';
  import CelebrationCanvas from './lib/components/CelebrationCanvas.svelte';

  let ready = $state(false);
  let globalSettings = $state<GlobalSettings>({ ...DEFAULT_GLOBAL_SETTINGS });
  let gameRules = $state<GameRulesMap>(toPlain(DEFAULT_GAME_RULES));
  let saves = $state<Partial<Record<GameId, GameSave>>>({});
  let stats = $state<Record<string, GameStatsEntry>>({});

  let activeGameId = $state<GameId | null>(null);
  let currentSave = $state<GameSave | null>(null);

  // Derived game states
  let solitaireState = $state<SolitaireState | null>(null);
  let sudokuState = $state<SudokuState | null>(null);
  let nonogramState = $state<NonogramState | null>(null);
  let minesweeperState = $state<MinesweeperState | null>(null);
  let waterSortState = $state<WaterSortState | null>(null);
  let pipesState = $state<PipesState | null>(null);
  let wordGuessState = $state<WordGuessState | null>(null);
  let mahjongState = $state<MahjongState | null>(null);

  // Hints
  let solitaireHints = $state<SolitaireHint[]>([]);
  let solitaireHintIdx = $state(0);
  let activeSolitaireHint = $state<SolitaireHint | null>(null);
  let sudokuHintCell = $state<number | null>(null);
  let nonogramHintLine = $state<{ axis: 'row' | 'col'; index: number } | null>(null);
  let minesweeperHintCell = $state<number | null>(null);
  let waterSortHint = $state<WaterSortMove | null>(null);
  let mahjongHint = $state<MahjongMove | null>(null);

  // Modals & UI
  let showSettings = $state(false);
  let showStats = $state(false);
  let showNewGame = $state(false);
  let showRestartConfirm = $state(false);
  let toast = $state<string | null>(null);

  let autoFinishTimer: ReturnType<typeof setInterval> | null = null;
  let toastTimer: ReturnType<typeof setTimeout> | null = null;

  function showToast(msg: string) {
    toast = msg;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast = null;
    }, 2200);
  }

  function clearHints() {
    solitaireHints = [];
    solitaireHintIdx = 0;
    activeSolitaireHint = null;
    sudokuHintCell = null;
    nonogramHintLine = null;
    minesweeperHintCell = null;
    waterSortHint = null;
    mahjongHint = null;
  }

  function stopAutoFinish() {
    if (autoFinishTimer) {
      clearInterval(autoFinishTimer);
      autoFinishTimer = null;
    }
  }

  function applyThemeAndAudio(settings: GlobalSettings) {
    document.documentElement.dataset.theme = settings.theme;
    document.documentElement.dataset.felt = settings.feltTheme ?? 'emerald';
    document.documentElement.dataset.accent = settings.accentTheme ?? 'blue';
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', settings.theme === 'dark' ? '#05070c' : '#eef2f7');
    }
    setHapticsEnabled(settings.haptics);
    setSoundEnabled(settings.sound);
  }

  function rebuildBoardFromSave(save: GameSave) {
    solitaireState = null;
    sudokuState = null;
    nonogramState = null;
    minesweeperState = null;
    waterSortState = null;
    pipesState = null;
    wordGuessState = null;
    mahjongState = null;

    if (
      GAME_BY_ID[save.gameId]?.family === 'arcade' ||
      GAME_BY_ID[save.gameId]?.family === 'board' ||
      GAME_BY_ID[save.gameId]?.family === 'roguelike'
    ) {
      return;
    }

    if (save.gameId === 'sudoku') {
      sudokuState = replaySudoku(
        save.seed,
        save.rules as GameRulesMap['sudoku'],
        save.moves as SudokuMove[],
        save.moveIndex,
        save.rngVersion
      );
    } else if (save.gameId === 'nonogram') {
      nonogramState = replayNonogram(
        save.seed,
        save.rules as GameRulesMap['nonogram'],
        save.moves as NonogramMove[],
        save.moveIndex,
        save.rngVersion
      );
    } else if (save.gameId === 'minesweeper') {
      minesweeperState = replayMinesweeper(
        save.seed,
        save.rules as GameRulesMap['minesweeper'],
        save.moves as MinesweeperMove[],
        save.moveIndex,
        save.rngVersion
      );
    } else if (save.gameId === 'sort') {
      waterSortState = replayWaterSort(
        save.seed,
        save.rules as GameRulesMap['sort'],
        save.moves as WaterSortMove[],
        save.moveIndex,
        save.rngVersion
      );
    } else if (save.gameId === 'pipes') {
      pipesState = replayPipes(
        save.seed,
        save.rules as GameRulesMap['pipes'],
        save.moves as PipesMove[],
        save.moveIndex,
        save.rngVersion
      );
    } else if (save.gameId === 'wordguess') {
      wordGuessState = replayWordGuess(
        save.seed,
        save.rules as GameRulesMap['wordguess'],
        save.moves as WordGuessMove[],
        save.moveIndex,
        save.rngVersion
      );
    } else if (save.gameId === 'mahjong') {
      mahjongState = replayMahjong(
        save.seed,
        save.rules as GameRulesMap['mahjong'],
        save.moves as MahjongMove[],
        save.moveIndex,
        save.rngVersion
      );
    } else {
      solitaireState = replaySolitaire(
        save.gameId as SolitaireGameId,
        save.seed,
        save.rules as never,
        save.moves as SolitaireMove[],
        save.moveIndex,
        save.rngVersion
      );
    }
  }

  async function persistCurrentSave() {
    if (!currentSave) return;
    currentSave.updatedAt = Date.now();
    saves = { ...saves, [currentSave.gameId]: toPlain(currentSave) };
    await storage.putSave(currentSave);
  }

  async function startFreshGame(
    gameId: GameId,
    seed: number,
    isDaily = false,
    dailyDate?: string
  ) {
    stopAutoFinish();
    clearHints();

    // If abandoning an in-progress game of the same type, record abandoned stat
    if (
      currentSave &&
      currentSave.gameId === gameId &&
      currentSave.status === 'playing' &&
      currentSave.moveIndex > 0 &&
      !currentSave.statsRecorded
    ) {
      await storage.recordGameResult(
        gameId,
        currentSave.rules as never,
        'abandoned',
        currentSave.elapsedMs,
        currentSave.moveIndex
      );
      stats = await storage.getAllStats();
    }

    const save: GameSave = {
      gameId,
      rngVersion: RNG_VERSION,
      seed,
      isDaily,
      dailyDate,
      rules: toPlain(gameRules[gameId]),
      moves: [],
      moveIndex: 0,
      elapsedMs: 0,
      status: 'playing',
      statsRecorded: false,
      updatedAt: Date.now()
    };

    activeGameId = gameId;
    currentSave = save;
    rebuildBoardFromSave(save);
    await persistCurrentSave();

    if (globalSettings.lastGameId !== gameId) {
      globalSettings = { ...globalSettings, lastGameId: gameId };
      await storage.saveGlobalSettings(globalSettings);
    }
  }

  async function openGame(gameId: GameId) {
    stopAutoFinish();
    clearHints();
    activeGameId = gameId;

    const existing = saves[gameId] ?? (await storage.getSave(gameId));
    if (existing) {
      currentSave = toPlain(existing);
      rebuildBoardFromSave(currentSave);
    } else {
      await startFreshGame(gameId, randomSeed(), false);
      return;
    }

    if (globalSettings.lastGameId !== gameId) {
      globalSettings = { ...globalSettings, lastGameId: gameId };
      await storage.saveGlobalSettings(globalSettings);
    }
  }

  async function playDaily(gameId: GameId) {
    const today = getLocalDateString();
    const seed = getDailySeed(gameId, today);
    const existing = saves[gameId];
    if (existing && existing.isDaily && existing.dailyDate === today && existing.seed === seed) {
      await openGame(gameId);
      return;
    }
    await startFreshGame(gameId, seed, true, today);
  }

  async function goHome() {
    stopAutoFinish();
    clearHints();
    await persistCurrentSave();
    activeGameId = null;
    currentSave = null;
    globalSettings = { ...globalSettings, lastGameId: null };
    await storage.saveGlobalSettings(globalSettings);
  }

  async function checkOutcomeAndRecord() {
    if (!currentSave) return;
    let nextStatus: 'playing' | 'won' | 'lost' = 'playing';
    if (
      solitaireState?.won ||
      sudokuState?.won ||
      nonogramState?.won ||
      waterSortState?.won ||
      pipesState?.won ||
      mahjongState?.won ||
      minesweeperState?.status === 'won' ||
      wordGuessState?.status === 'won'
    ) {
      nextStatus = 'won';
    } else if (minesweeperState?.status === 'lost' || wordGuessState?.status === 'lost') {
      nextStatus = 'lost';
    }

    const prevStatus = currentSave.status;
    currentSave.status = nextStatus;

    if (nextStatus === 'won' && prevStatus !== 'won') {
      stopAutoFinish();
      haptics.win();
      sound.win();
      if (!currentSave.statsRecorded) {
        currentSave.statsRecorded = true;
        await storage.recordGameResult(
          currentSave.gameId,
          currentSave.rules as never,
          'won',
          currentSave.elapsedMs,
          currentSave.moveIndex
        );
        stats = await storage.getAllStats();
      }
    } else if (nextStatus === 'lost' && prevStatus !== 'lost') {
      haptics.illegal();
      sound.illegal();
      if (!currentSave.statsRecorded) {
        currentSave.statsRecorded = true;
        await storage.recordGameResult(
          currentSave.gameId,
          currentSave.rules as never,
          'lost',
          currentSave.elapsedMs,
          currentSave.moveIndex
        );
        stats = await storage.getAllStats();
      }
    }
  }

  async function pushMove(move: unknown, replaceLast = false) {
    if (!currentSave) return;
    clearHints();

    const baseMoves = currentSave.moves.slice(
      0,
      replaceLast ? Math.max(0, currentSave.moveIndex - 1) : currentSave.moveIndex
    );
    baseMoves.push(move);
    currentSave.moves = baseMoves;
    currentSave.moveIndex = baseMoves.length;

    rebuildBoardFromSave(currentSave);
    sound.move();

    // Optional safe auto-move to foundation for solitaire games
    if (
      globalSettings.autoFoundation &&
      solitaireState &&
      !solitaireState.won &&
      !replaceLast
    ) {
      let guard = 0;
      while (guard < 52 && solitaireState && !solitaireState.won) {
        const autoMove = getSafeAutoFoundationMove(
          solitaireState,
          currentSave.rules as never
        );
        if (!autoMove) break;
        currentSave.moves.push(autoMove);
        currentSave.moveIndex = currentSave.moves.length;
        rebuildBoardFromSave(currentSave);
        guard++;
      }
    }

    await checkOutcomeAndRecord();
    await persistCurrentSave();
  }

  async function handleUndo() {
    if (!currentSave || currentSave.moveIndex <= 0) return;
    stopAutoFinish();
    clearHints();
    currentSave.moveIndex -= 1;
    currentSave.status = 'playing';
    rebuildBoardFromSave(currentSave);
    haptics.tap();
    await persistCurrentSave();
  }

  async function handleRedo() {
    if (!currentSave || currentSave.moveIndex >= currentSave.moves.length) return;
    stopAutoFinish();
    clearHints();
    currentSave.moveIndex += 1;
    rebuildBoardFromSave(currentSave);
    await checkOutcomeAndRecord();
    haptics.tap();
    await persistCurrentSave();
  }

  function handleHint() {
    if (!currentSave) return;
    haptics.tap();

    if (solitaireState) {
      if (solitaireHints.length === 0) {
        solitaireHints = getAllHints(solitaireState, currentSave.rules as never);
        solitaireHintIdx = 0;
      } else {
        solitaireHintIdx = (solitaireHintIdx + 1) % solitaireHints.length;
      }
      if (solitaireHints.length > 0) {
        activeSolitaireHint = solitaireHints[solitaireHintIdx];
      } else {
        activeSolitaireHint = null;
        showToast('No legal moves available');
      }
      return;
    }

    if (sudokuState) {
      const cell = getSudokuHintCell(sudokuState);
      sudokuHintCell = cell;
      if (cell === null) showToast('No empty cells left');
      return;
    }

    if (nonogramState) {
      const line = getNonogramHintLine(nonogramState);
      nonogramHintLine = line;
      if (!line) showToast('No immediate line deduction found');
      return;
    }

    if (minesweeperState) {
      const cell = getMinesweeperHintCell(minesweeperState);
      minesweeperHintCell = cell;
      if (cell === null) showToast('No obvious single-cell move found');
      return;
    }

    if (waterSortState) {
      const move = getWaterSortHint(waterSortState);
      waterSortHint = move;
      if (!move) showToast('No legal pours left — try Undo or Restart');
      return;
    }

    if (mahjongState) {
      const move = getMahjongHint(mahjongState);
      mahjongHint = move;
      if (!move) showToast('No matching free pairs left — try Undo');
    }
  }

  function handleAutoFinish() {
    if (!currentSave || !solitaireState || autoFinishTimer) return;
    autoFinishTimer = setInterval(async () => {
      if (!currentSave || !solitaireState || solitaireState.won) {
        stopAutoFinish();
        return;
      }
      const next = getNextAutoFinishMove(solitaireState, currentSave.rules as never);
      if (!next) {
        stopAutoFinish();
        return;
      }
      await pushMove(next);
    }, 85);
  }

  function handleRestartClick() {
    if (!currentSave) return;
    if (currentSave.status === 'playing' && currentSave.moveIndex > 0) {
      showRestartConfirm = true;
    } else {
      doRestart();
    }
  }

  async function doRestart() {
    if (!currentSave) return;
    stopAutoFinish();
    clearHints();
    showRestartConfirm = false;
    currentSave.moves = [];
    currentSave.moveIndex = 0;
    currentSave.elapsedMs = 0;
    currentSave.status = 'playing';
    rebuildBoardFromSave(currentSave);
    await persistCurrentSave();
  }

  async function handleUpdateGlobal(next: GlobalSettings) {
    globalSettings = next;
    applyThemeAndAudio(next);
    await storage.saveGlobalSettings(next);
  }

  async function handleUpdateRules<K extends GameId>(gameId: K, next: GameRulesMap[K]) {
    gameRules = { ...gameRules, [gameId]: next };
    await storage.saveGameRules(gameRules);

    // Apply live play-only options immediately to current save
    if (currentSave && currentSave.gameId === gameId) {
      if (gameId === 'sudoku') {
        const cur = currentSave.rules as GameRulesMap['sudoku'];
        const upd = next as GameRulesMap['sudoku'];
        cur.autoCandidates = upd.autoCandidates;
        cur.mistakeCheck = upd.mistakeCheck;
        rebuildBoardFromSave(currentSave);
        await persistCurrentSave();
      } else if (gameId === 'nonogram') {
        const cur = currentSave.rules as GameRulesMap['nonogram'];
        const upd = next as GameRulesMap['nonogram'];
        cur.autoCrossLine = upd.autoCrossLine;
        cur.mistakeCheck = upd.mistakeCheck;
        await persistCurrentSave();
      } else if (gameId === 'minesweeper') {
        const cur = currentSave.rules as GameRulesMap['minesweeper'];
        const upd = next as GameRulesMap['minesweeper'];
        cur.swapTapFlag = upd.swapTapFlag;
        cur.allowUndoOnLoss = upd.allowUndoOnLoss;
        await persistCurrentSave();
      } else if (
        gameId === 'yukon' ||
        gameId === 'russian' ||
        gameId === 'alaska' ||
        gameId === 'scorpion' ||
        gameId === 'forty-thieves'
      ) {
        currentSave.rules = toPlain(next);
        await persistCurrentSave();
      }
    }
  }

  async function handleExportBackup() {
    const payload = await storage.exportBackup();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pocket-classics-backup-${getLocalDateString()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup exported');
  }

  async function handleImportBackup(file: File) {
    try {
      const text = await file.text();
      const payload = JSON.parse(text) as BackupPayload;
      await storage.importBackup(payload);
      globalSettings = await storage.getGlobalSettings();
      gameRules = await storage.getGameRules();
      saves = await storage.getAllSaves();
      stats = await storage.getAllStats();
      applyThemeAndAudio(globalSettings);
      if (activeGameId && saves[activeGameId]) {
        currentSave = toPlain(saves[activeGameId]!);
        rebuildBoardFromSave(currentSave);
      }
      showToast('Backup imported');
    } catch {
      showToast('Invalid backup file');
    }
  }

  async function handleToggleFavorite(gameId: GameId) {
    const cur = globalSettings.favoriteGames ?? [];
    const nextFavs = cur.includes(gameId) ? cur.filter((id) => id !== gameId) : [...cur, gameId];
    await handleUpdateGlobal({ ...globalSettings, favoriteGames: nextFavs });
    haptics.tap();
  }

  async function handleArcadeScore(score: number, won: boolean) {
    if (!activeGameId || !currentSave) return;
    await storage.recordGameResult(
      activeGameId,
      currentSave.rules as never,
      won ? 'won' : 'lost',
      currentSave.elapsedMs,
      score
    );
    stats = await storage.getAllStats();
  }

  function formatTimer(ms: number): string {
    const sec = Math.floor(ms / 1000);
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  // Active game timer (ticks every 1s when playing and visible)
  $effect(() => {
    if (!activeGameId || !currentSave || currentSave.status !== 'playing') return;
    const id = setInterval(() => {
      if (document.visibilityState === 'visible' && currentSave && currentSave.status === 'playing') {
        currentSave.elapsedMs += 1000;
      }
    }, 1000);
    return () => clearInterval(id);
  });

  onMount(async () => {
    await storage.init();
    const [gs, gr, allSaves, allStats] = await Promise.all([
      storage.getGlobalSettings(),
      storage.getGameRules(),
      storage.getAllSaves(),
      storage.getAllStats()
    ]);
    globalSettings = gs;
    gameRules = gr;
    saves = allSaves;
    stats = allStats;
    applyThemeAndAudio(gs);

    // Cold-start straight back into the last game
    if (gs.lastGameId && GAME_BY_ID[gs.lastGameId]) {
      await openGame(gs.lastGameId);
    }
    ready = true;
  });
</script>

{#if ready}
  <div class="app-shell">
    {#if activeGameId && currentSave}
      <header class="game-header top-bar">
        <button class="back-btn" onclick={goHome} aria-label="Home">←</button>
        <div class="title-block">
          <span class="g-title">{GAME_BY_ID[activeGameId].name}</span>
          <span class="g-meta">
            {#if GAME_BY_ID[activeGameId].family === 'roguelike'}
              Roguelike
            {:else if GAME_BY_ID[activeGameId].family === 'arcade'}
              Offline Arcade
            {:else if GAME_BY_ID[activeGameId].family === 'board'}
              Board Game
            {:else}
              {#if currentSave.isDaily}Daily · {/if}#{currentSave.seed}
              · {currentSave.moveIndex} {currentSave.moveIndex === 1 ? 'move' : 'moves'}
              {#if globalSettings.showTimer}· {formatTimer(currentSave.elapsedMs)}{/if}
            {/if}
          </span>
        </div>
        <button class="hdr-mini" onclick={() => (showStats = true)} aria-label="Stats">📊</button>
      </header>

      <main class="game-stage">
        {#if solitaireState}
          <SolitaireBoard
            gameId={activeGameId as SolitaireGameId}
            board={solitaireState}
            rules={currentSave.rules as never}
            fourColor={globalSettings.fourColorDeck}
            activeHint={activeSolitaireHint}
            onMove={(m) => pushMove(m, false)}
            onCycleTap={(m) => pushMove(m, true)}
            onAutoFinish={handleAutoFinish}
          />
        {:else if sudokuState}
          <SudokuBoard
            board={sudokuState}
            rules={currentSave.rules as GameRulesMap['sudoku']}
            hintCell={sudokuHintCell}
            onMove={(m) => pushMove(m, false)}
          />
        {:else if nonogramState}
          <NonogramBoard
            board={nonogramState}
            rules={currentSave.rules as GameRulesMap['nonogram']}
            hintLine={nonogramHintLine}
            onMove={(m) => pushMove(m, false)}
          />
        {:else if minesweeperState}
          <MinesweeperBoard
            board={minesweeperState}
            rules={currentSave.rules as GameRulesMap['minesweeper']}
            hintCell={minesweeperHintCell}
            onMove={(m) => pushMove(m, false)}
            onUndoLastTap={handleUndo}
          />
        {:else if waterSortState}
          <WaterSortBoard
            board={waterSortState}
            hintMove={waterSortHint}
            onMove={(m) => pushMove(m, false)}
          />
        {:else if pipesState}
          <PipesBoard
            board={pipesState}
            onMove={(m) => pushMove(m, false)}
          />
        {:else if wordGuessState}
          <WordGuessBoard
            board={wordGuessState}
            onMove={(m) => pushMove(m, false)}
          />
        {:else if mahjongState}
          <MahjongBoard
            board={mahjongState}
            hintMove={mahjongHint}
            onMove={(m) => pushMove(m, false)}
          />
        {:else if activeGameId === 'connect4'}
          <Connect4Board
            rules={gameRules.connect4}
            onUpdateRules={(r) => handleUpdateRules('connect4', r)}
            onGameEnd={(won) => handleArcadeScore(1, won)}
          />
        {:else if activeGameId === 'reversi'}
          <ReversiBoard
            rules={gameRules.reversi}
            onUpdateRules={(r) => handleUpdateRules('reversi', r)}
            onGameEnd={(won) => handleArcadeScore(1, won)}
          />
        {:else if activeGameId === 'slither'}
          <SlitherArena onScoreRecord={handleArcadeScore} />
        {:else if activeGameId === 'agar'}
          <AgarArena onScoreRecord={handleArcadeScore} />
        {:else if activeGameId === '2048'}
          <Game2048Board onScoreRecord={handleArcadeScore} />
        {:else if activeGameId === 'blocks'}
          <BlockDropBoard onScoreRecord={handleArcadeScore} />
        {:else if activeGameId === 'swarm'}
          <SwarmSurvival onScoreRecord={handleArcadeScore} />
        {:else if activeGameId === 'hole'}
          <BlackHoleArena onScoreRecord={handleArcadeScore} />
        {:else if activeGameId === 'ballz'}
          <BallzBoard onScoreRecord={handleArcadeScore} />
        {:else if activeGameId === 'suika'}
          <DropMergeBoard onScoreRecord={handleArcadeScore} />
        {:else if activeGameId === 'tetro'}
          <TetroBoard onScoreRecord={handleArcadeScore} />
        {:else if activeGameId === 'flappy'}
          <FlappyNeon onScoreRecord={handleArcadeScore} />
        {:else if activeGameId === 'invaders'}
          <NeonInvaders onScoreRecord={handleArcadeScore} />
        {:else if activeGameId === 'jokerpoker'}
          <JokerPokerBoard onScoreRecord={handleArcadeScore} />
        {:else if activeGameId === 'dicetactics'}
          <DiceTacticsBoard onScoreRecord={handleArcadeScore} />
        {:else if activeGameId === 'spire'}
          <SpireAscentBoard onScoreRecord={handleArcadeScore} />
        {:else if activeGameId === 'hexdominion'}
          <HexDominionBoard onScoreRecord={handleArcadeScore} />
        {:else if activeGameId === 'territorybattle'}
          <TerritoryBattleBoard onScoreRecord={handleArcadeScore} />
        {:else if activeGameId === 'frontlinedots'}
          <FrontlineDotsBoard onScoreRecord={handleArcadeScore} />
        {:else if activeGameId === 'realmascension'}
          <RealmAscensionBoard onScoreRecord={handleArcadeScore} />
        {:else if activeGameId === 'systemarchitect'}
          <SystemArchitectBoard onScoreRecord={handleArcadeScore} />
        {:else if activeGameId === 'beltlinemicro'}
          <BeltlineMicroBoard onScoreRecord={handleArcadeScore} />
        {/if}

        {#if currentSave.status === 'won'}
          <CelebrationCanvas active={true} />
          <div class="win-overlay">
            <div class="win-card">
              <div class="win-icon">★</div>
              <h2>Solved!</h2>
              <p class="win-stats">
                {currentSave.moveIndex} moves · {formatTimer(currentSave.elapsedMs)} · Seed #{currentSave.seed}
              </p>
              <div class="win-actions">
                <button class="pill-btn" onclick={goHome}>Home</button>
                <button
                  class="pill-btn primary"
                  onclick={() => startFreshGame(activeGameId!, randomSeed(), false)}
                >
                  New Game
                </button>
              </div>
            </div>
          </div>
        {/if}
      </main>

      {#if GAME_BY_ID[activeGameId].family !== 'arcade' && GAME_BY_ID[activeGameId].family !== 'board' && GAME_BY_ID[activeGameId].family !== 'roguelike'}
        <GameBar
          canUndo={currentSave.moveIndex > 0}
          canRedo={currentSave.moveIndex < currentSave.moves.length}
          leftHanded={globalSettings.leftHanded}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onHint={handleHint}
          onRestart={handleRestartClick}
          onNewGame={() => (showNewGame = true)}
          onSettings={() => (showSettings = true)}
        />
      {/if}
    {:else}
      <HomeScreen
        {saves}
        favorites={globalSettings.favoriteGames ?? []}
        onSelectGame={openGame}
        onPlayDaily={playDaily}
        onToggleFavorite={handleToggleFavorite}
        onOpenStats={() => (showStats = true)}
        onOpenSettings={() => (showSettings = true)}
      />
    {/if}

    {#if showSettings}
      <SettingsModal
        {globalSettings}
        {gameRules}
        {activeGameId}
        onUpdateGlobal={handleUpdateGlobal}
        onUpdateRules={handleUpdateRules}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        onClose={() => (showSettings = false)}
      />
    {/if}

    {#if showStats}
      <StatsScreen {stats} onClose={() => (showStats = false)} />
    {/if}

    {#if showNewGame && activeGameId && currentSave}
      <NewGameModal
        currentSeed={currentSave.seed}
        hasProgress={currentSave.status === 'playing' && currentSave.moveIndex > 0}
        onNewRandom={() => startFreshGame(activeGameId!, randomSeed(), false)}
        onPlayDaily={() => playDaily(activeGameId!)}
        onPlaySeed={(seed) => startFreshGame(activeGameId!, seed, false)}
        onRestart={doRestart}
        onClose={() => (showNewGame = false)}
      />
    {/if}

    {#if showRestartConfirm && currentSave}
      <div class="modal-backdrop" onclick={() => (showRestartConfirm = false)} role="presentation">
        <div class="modal-sheet" onclick={(e) => e.stopPropagation()} role="dialog" aria-label="Restart">
          <div class="modal-header">
            <h2>Restart Deal?</h2>
            <button class="icon-close" onclick={() => (showRestartConfirm = false)}>✕</button>
          </div>
          <p style="margin:0;color:var(--text-muted);font-size:14px;">
            Reset seed #{currentSave.seed} back to the starting board?
          </p>
          <div style="display:flex;gap:10px;">
            <button class="pill-btn" style="flex:1" onclick={() => (showRestartConfirm = false)}>Cancel</button>
            <button class="pill-btn danger" style="flex:1" onclick={doRestart}>Restart</button>
          </div>
        </div>
      </div>
    {/if}

    {#if toast}
      <div class="toast" role="status">{toast}</div>
    {/if}
  </div>
{/if}

<style>
  .app-shell {
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    background: var(--bg);
    position: relative;
  }

  .game-header {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: calc(8px + var(--safe-top)) calc(10px + var(--safe-right)) 8px calc(10px + var(--safe-left));
    background: var(--glass-bg);
    backdrop-filter: blur(14px);
    -webkit-backdrop-filter: blur(14px);
    border-bottom: 1px solid var(--border);
    box-shadow: inset 0 -1px 0 rgba(255, 255, 255, 0.03);
    flex-shrink: 0;
  }

  .back-btn,
  .hdr-mini {
    width: 38px;
    height: 38px;
    border-radius: 10px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    box-shadow: inset 0 1px 0 var(--glass-highlight);
    font-size: 18px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    transition: transform 100ms ease, border-color 120ms ease;
  }

  .back-btn:active,
  .hdr-mini:active {
    transform: scale(0.92);
  }

  .title-block {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }

  .g-title {
    font-size: 16px;
    font-weight: 700;
    line-height: 1.15;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .g-meta {
    font-size: 12px;
    color: var(--text-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  @media (orientation: landscape) and (max-height: 500px) {
    .game-header,
    .top-bar {
      height: calc(34px + var(--safe-top));
      min-height: 34px;
      padding: var(--safe-top) calc(8px + var(--safe-right)) 0 calc(8px + var(--safe-left));
      gap: 8px;
    }

    .back-btn,
    .hdr-mini {
      width: 26px;
      height: 26px;
      border-radius: 7px;
      font-size: 14px;
    }

    .title-block {
      flex-direction: row;
      align-items: baseline;
      gap: 8px;
    }

    .g-title {
      font-size: 13px;
      flex-shrink: 0;
    }

    .g-meta {
      font-size: 11px;
    }
  }

  .game-stage {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    position: relative;
    overflow: hidden;
  }

  .win-overlay {
    position: absolute;
    inset: 0;
    background: rgba(3, 6, 14, 0.72);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 80;
    padding: 16px;
  }

  .win-card {
    background: var(--glass-bg);
    backdrop-filter: blur(20px) saturate(1.25);
    -webkit-backdrop-filter: blur(20px) saturate(1.25);
    border: 1px solid var(--glass-border);
    border-radius: 22px;
    padding: 24px 20px;
    width: 100%;
    max-width: 340px;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    box-shadow:
      inset 0 1px 0 var(--glass-highlight),
      0 20px 50px rgba(0, 0, 0, 0.52);
  }

  .win-icon {
    font-size: 38px;
    color: var(--success);
    line-height: 1;
  }

  .win-card h2 {
    margin: 0;
    font-size: 24px;
  }

  .win-stats {
    margin: 0;
    color: var(--text-muted);
    font-size: 14px;
  }

  .win-actions {
    display: flex;
    gap: 10px;
    width: 100%;
    margin-top: 8px;
  }

  .win-actions .pill-btn {
    flex: 1;
  }

  .toast {
    position: fixed;
    bottom: calc(80px + var(--safe-bottom));
    left: 50%;
    transform: translateX(-50%);
    background: var(--surface-3);
    border: 1px solid var(--border);
    color: var(--text);
    padding: 9px 16px;
    border-radius: 999px;
    font-size: 13px;
    font-weight: 600;
    z-index: 120;
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.5);
    pointer-events: none;
  }
</style>
