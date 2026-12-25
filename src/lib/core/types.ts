export type GameFamily = 'roguelike' | 'arcade' | 'solitaire' | 'puzzle' | 'board';

export type SolitaireGameId =
  | 'klondike'
  | 'yukon'
  | 'russian'
  | 'alaska'
  | 'scorpion'
  | 'freecell'
  | 'spider'
  | 'forty-thieves';

export type PuzzleGameId =
  | 'sudoku'
  | 'nonogram'
  | 'minesweeper'
  | 'sort'
  | 'pipes'
  | 'wordguess'
  | 'mahjong';

export type BoardGameId = 'connect4' | 'reversi';

export type RoguelikeGameId =
  | 'territorybattle'
  | 'frontlinedots'
  | 'realmascension'
  | 'systemarchitect'
  | 'beltlinemicro'
  | 'jokerpoker'
  | 'dicetactics'
  | 'spire'
  | 'swarm'
  | 'hexdominion';

export type ArcadeGameId =
  | 'slither'
  | 'agar'
  | '2048'
  | 'blocks'
  | 'ballz'
  | 'suika'
  | 'hole'
  | 'tetro'
  | 'flappy'
  | 'invaders';

export type GameId = SolitaireGameId | PuzzleGameId | BoardGameId | RoguelikeGameId | ArcadeGameId;

export type FeltTheme = 'emerald' | 'midnight' | 'crimson' | 'oled';
export type AccentTheme = 'blue' | 'pink' | 'emerald' | 'amber' | 'violet';

export interface GlobalSettings {
  theme: 'dark' | 'light';
  feltTheme: FeltTheme;
  accentTheme: AccentTheme;
  fourColorDeck: boolean;
  haptics: boolean;
  sound: boolean;
  leftHanded: boolean;
  showTimer: boolean;
  autoFoundation: boolean;
  lastGameId: GameId | null;
  favoriteGames: GameId[];
}

export const DEFAULT_GLOBAL_SETTINGS: GlobalSettings = {
  theme: 'dark',
  feltTheme: 'emerald',
  accentTheme: 'blue',
  fourColorDeck: false,
  haptics: true,
  sound: false,
  leftHanded: false,
  showTimer: false,
  autoFoundation: false,
  lastGameId: null,
  favoriteGames: []
};

export interface KlondikeRules {
  drawCount: 1 | 3;
  passLimit: 'unlimited' | 3;
}

export interface SpiderRules {
  suits: 1 | 2 | 4;
  allowDealWithEmptyColumn: boolean;
}

export interface EmptyColumnRule {
  emptyColumn: 'king' | 'any';
}

export interface FreeCellRules {
  freeCells: 2 | 3 | 4;
}

export interface FortyThievesRules {
  moveRuns: boolean;
}

export type SudokuDifficulty = 'easy' | 'medium' | 'hard' | 'expert';
export type MistakeCheckMode = 'off' | 'on-request' | 'immediate';

export interface SudokuRules {
  difficulty: SudokuDifficulty;
  autoCandidates: boolean;
  mistakeCheck: MistakeCheckMode;
}

export type NonogramSize = 5 | 10 | 15 | 20 | 25;

export interface NonogramRules {
  size: NonogramSize;
  autoCrossLine: boolean;
  mistakeCheck: MistakeCheckMode;
}

export type MinesweeperPreset = 'beginner' | 'intermediate' | 'expert' | 'custom';

export interface MinesweeperRules {
  preset: MinesweeperPreset;
  customRows: number;
  customCols: number;
  customMines: number;
  noGuess: boolean;
  swapTapFlag: boolean;
  allowUndoOnLoss: boolean;
}

export interface WaterSortRules {
  colors: 6 | 8 | 10;
}

export interface PipesRules {
  size: 5 | 6 | 7 | 8;
}

export interface WordGuessRules {
  hardMode: boolean;
}

export interface MahjongRules {
  layout: 'classic' | 'compact';
}

export interface BoardGameRules {
  mode: 'ai' | '2p';
  aiLevel: 'easy' | 'medium' | 'hard';
}

export interface ArcadeRules {
  difficulty: 'chill' | 'normal' | 'intense';
}

export interface GameRulesMap {
  klondike: KlondikeRules;
  yukon: EmptyColumnRule;
  russian: EmptyColumnRule;
  alaska: EmptyColumnRule;
  scorpion: EmptyColumnRule;
  freecell: FreeCellRules;
  spider: SpiderRules;
  'forty-thieves': FortyThievesRules;
  sudoku: SudokuRules;
  nonogram: NonogramRules;
  minesweeper: MinesweeperRules;
  sort: WaterSortRules;
  pipes: PipesRules;
  wordguess: WordGuessRules;
  mahjong: MahjongRules;
  connect4: BoardGameRules;
  reversi: BoardGameRules;
  territorybattle: ArcadeRules;
  frontlinedots: ArcadeRules;
  realmascension: ArcadeRules;
  systemarchitect: ArcadeRules;
  beltlinemicro: ArcadeRules;
  jokerpoker: ArcadeRules;
  dicetactics: ArcadeRules;
  spire: ArcadeRules;
  hexdominion: ArcadeRules;
  slither: ArcadeRules;
  agar: ArcadeRules;
  '2048': ArcadeRules;
  blocks: ArcadeRules;
  swarm: ArcadeRules;
  ballz: ArcadeRules;
  suika: ArcadeRules;
  hole: ArcadeRules;
  tetro: ArcadeRules;
  flappy: ArcadeRules;
  invaders: ArcadeRules;
}

export const DEFAULT_GAME_RULES: GameRulesMap = {
  klondike: { drawCount: 1, passLimit: 'unlimited' },
  yukon: { emptyColumn: 'king' },
  russian: { emptyColumn: 'king' },
  alaska: { emptyColumn: 'king' },
  scorpion: { emptyColumn: 'king' },
  freecell: { freeCells: 4 },
  spider: { suits: 2, allowDealWithEmptyColumn: false },
  'forty-thieves': { moveRuns: false },
  sudoku: { difficulty: 'medium', autoCandidates: false, mistakeCheck: 'off' },
  nonogram: { size: 10, autoCrossLine: false, mistakeCheck: 'off' },
  minesweeper: {
    preset: 'intermediate',
    customRows: 12,
    customCols: 12,
    customMines: 24,
    noGuess: false,
    swapTapFlag: false,
    allowUndoOnLoss: true
  },
  sort: { colors: 6 },
  pipes: { size: 6 },
  wordguess: { hardMode: false },
  mahjong: { layout: 'classic' },
  connect4: { mode: 'ai', aiLevel: 'medium' },
  reversi: { mode: 'ai', aiLevel: 'medium' },
  territorybattle: { difficulty: 'normal' },
  frontlinedots: { difficulty: 'normal' },
  realmascension: { difficulty: 'normal' },
  systemarchitect: { difficulty: 'normal' },
  beltlinemicro: { difficulty: 'normal' },
  jokerpoker: { difficulty: 'normal' },
  dicetactics: { difficulty: 'normal' },
  spire: { difficulty: 'normal' },
  hexdominion: { difficulty: 'normal' },
  slither: { difficulty: 'normal' },
  agar: { difficulty: 'normal' },
  '2048': { difficulty: 'normal' },
  blocks: { difficulty: 'normal' },
  swarm: { difficulty: 'normal' },
  ballz: { difficulty: 'normal' },
  suika: { difficulty: 'normal' },
  hole: { difficulty: 'normal' },
  tetro: { difficulty: 'normal' },
  flappy: { difficulty: 'normal' },
  invaders: { difficulty: 'normal' }
};

export interface GameSave<TRules = unknown, TMove = unknown> {
  gameId: GameId;
  rngVersion: number;
  seed: number;
  isDaily: boolean;
  dailyDate?: string;
  rules: TRules;
  moves: TMove[];
  moveIndex: number; // points to current position in moves (0..moves.length) for unlimited undo/redo
  elapsedMs: number;
  status: 'playing' | 'won' | 'lost';
  statsRecorded?: boolean;
  updatedAt: number;
}

export interface GameStatsEntry {
  key: string; // `${gameId}:${ruleKey}`
  gameId: GameId;
  ruleKey: string;
  ruleLabel: string;
  played: number;
  won: number;
  bestTimeMs: number | null;
  fewestMoves: number | null;
  currentStreak: number;
  bestStreak: number;
}

export interface BackupPayload {
  schemaVersion: 1;
  exportedAt: string;
  globalSettings: GlobalSettings;
  gameRules: GameRulesMap;
  saves: Partial<Record<GameId, GameSave>>;
  stats: Record<string, GameStatsEntry>;
}

export interface GameMeta {
  id: GameId;
  name: string;
  shortName: string;
  family: GameFamily;
  tagline: string;
  icon: string;
  banner?: string;
}
