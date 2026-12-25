import type { GameId, GameMeta, GameRulesMap } from './types';

export const GAMES: GameMeta[] = [
  {
    id: 'klondike',
    name: 'Klondike',
    shortName: 'Klondike',
    family: 'solitaire',
    tagline: 'Classic 7-column solitaire',
    icon: '♠'
  },
  {
    id: 'spider',
    name: 'Spider',
    shortName: 'Spider',
    family: 'solitaire',
    tagline: '10 columns, 2 decks',
    icon: '✳'
  },
  {
    id: 'freecell',
    name: 'FreeCell',
    shortName: 'FreeCell',
    family: 'solitaire',
    tagline: 'All cards open, 4 free cells',
    icon: '♦'
  },
  {
    id: 'yukon',
    name: 'Yukon',
    shortName: 'Yukon',
    family: 'solitaire',
    tagline: 'Move any face-up stack',
    icon: '♥'
  },
  {
    id: 'russian',
    name: 'Russian',
    shortName: 'Russian',
    family: 'solitaire',
    tagline: 'Yukon built down by suit',
    icon: '♣'
  },
  {
    id: 'alaska',
    name: 'Alaska',
    shortName: 'Alaska',
    family: 'solitaire',
    tagline: 'Up or down by suit',
    icon: '⇅'
  },
  {
    id: 'scorpion',
    name: 'Scorpion',
    shortName: 'Scorpion',
    family: 'solitaire',
    tagline: '4 suit runs on tableau',
    icon: '◈'
  },
  {
    id: 'forty-thieves',
    name: 'Forty Thieves',
    shortName: '40 Thieves',
    family: 'solitaire',
    tagline: '2 decks, 10 columns, 1 pass',
    icon: '❖'
  },
  {
    id: 'sudoku',
    name: 'Sudoku',
    shortName: 'Sudoku',
    family: 'puzzle',
    tagline: '9×9 logic, 4 difficulties',
    icon: '9'
  },
  {
    id: 'nonogram',
    name: 'Nonograms',
    shortName: 'Nonograms',
    family: 'puzzle',
    tagline: '5×5 to 25×25 line logic',
    icon: '▦'
  },
  {
    id: 'minesweeper',
    name: 'Minesweeper',
    shortName: 'Mines',
    family: 'puzzle',
    tagline: 'Safe first tap & no-guess',
    icon: '✹'
  },
  {
    id: 'sort',
    name: 'Neon Sort',
    shortName: 'Sort',
    family: 'puzzle',
    tagline: 'Pour & sort glowing liquid tubes',
    icon: '⏣'
  },
  {
    id: 'pipes',
    name: 'Neon Pipes',
    shortName: 'Pipes',
    family: 'puzzle',
    tagline: 'Connect matching flows, fill grid',
    icon: '☍'
  },
  {
    id: 'wordguess',
    name: 'Word Guess',
    shortName: 'Word',
    family: 'puzzle',
    tagline: 'Daily & unlimited 5-letter words',
    icon: 'W'
  },
  {
    id: 'mahjong',
    name: 'Mahjong',
    shortName: 'Mahjong',
    family: 'puzzle',
    tagline: 'Layered tile-matching solitaire',
    icon: '🀄'
  },
  {
    id: 'connect4',
    name: 'Connect 4',
    shortName: 'Connect 4',
    family: 'board',
    tagline: 'vs Offline AI or 2P Pass & Play',
    icon: '●'
  },
  {
    id: 'reversi',
    name: 'Reversi',
    shortName: 'Reversi',
    family: 'board',
    tagline: 'Othello vs AI or 2P Pass & Play',
    icon: '◑'
  },
  {
    id: 'territorybattle',
    name: 'Territory Battle',
    shortName: 'Territory',
    family: 'roguelike',
    tagline: 'Real-time conquest, missiles & relics',
    icon: '🗺',
    banner: './art/banner-territory-battle.svg'
  },
  {
    id: 'frontlinedots',
    name: 'Frontline Dots',
    shortName: 'Frontline',
    family: 'roguelike',
    tagline: 'Real-time tactics, supply & encirclements',
    icon: '⚔',
    banner: './art/banner-frontline-dots.svg'
  },
  {
    id: 'realmascension',
    name: 'Realm Ascension',
    shortName: 'Realm',
    family: 'roguelike',
    tagline: '6 factions, mana spells & offline idle',
    icon: '💎',
    banner: './art/banner-realm-ascension.svg'
  },
  {
    id: 'systemarchitect',
    name: 'System Architect',
    shortName: 'SysArch',
    family: 'roguelike',
    tagline: 'Live traffic, caches, queues & SLA sim',
    icon: '🌐',
    banner: './art/banner-system-architect.svg'
  },
  {
    id: 'beltlinemicro',
    name: 'Beltline Micro',
    shortName: 'Beltline',
    family: 'roguelike',
    tagline: 'Belts, smelters, circuits & rocket hub',
    icon: '⚙',
    banner: './art/banner-beltline-micro.svg'
  },
  {
    id: 'hexdominion',
    name: 'Hex Dominion',
    shortName: 'Dominion',
    family: 'roguelike',
    tagline: 'Hex territory conquest & doctrines',
    icon: '⬡',
    banner: './art/banner-hex-dominion.jpg'
  },
  {
    id: 'jokerpoker',
    name: 'Joker Poker',
    shortName: 'Joker',
    family: 'roguelike',
    tagline: 'Balatro-style poker deckbuilder',
    icon: '🃏',
    banner: './art/banner-joker-poker.jpg'
  },
  {
    id: 'dicetactics',
    name: 'Dice Tactics',
    shortName: 'Dice',
    family: 'roguelike',
    tagline: '5-hero tactical dice battler',
    icon: '⚅',
    banner: './art/banner-dice-tactics.jpg'
  },
  {
    id: 'spire',
    name: 'Spire Ascent',
    shortName: 'Spire',
    family: 'roguelike',
    tagline: '3-class 12-floor card roguelike',
    icon: '▲',
    banner: './art/banner-spire-ascent.jpg'
  },
  {
    id: 'swarm',
    name: 'Swarm Survival',
    shortName: 'Swarm',
    family: 'roguelike',
    tagline: 'Deckbuild bullet-heaven survivor',
    icon: '✦',
    banner: './art/banner-swarm.jpg'
  },
  {
    id: 'slither',
    name: 'Slither Arena',
    shortName: 'Slither',
    family: 'arcade',
    tagline: 'Snake.io vs 14 offline bots',
    icon: '〰'
  },
  {
    id: 'agar',
    name: 'Cell Arena',
    shortName: 'Cells',
    family: 'arcade',
    tagline: 'Agar.io split, eat & grow',
    icon: '◎'
  },
  {
    id: 'hole',
    name: 'Black Hole',
    shortName: 'Hole',
    family: 'arcade',
    tagline: 'Swallow the neon city in 90s',
    icon: '◉'
  },
  {
    id: 'ballz',
    name: 'Ballz Neon',
    shortName: 'Ballz',
    family: 'arcade',
    tagline: 'Aim, ricochet & shatter bricks',
    icon: '☄'
  },
  {
    id: 'suika',
    name: 'Drop Merge',
    shortName: 'Merge',
    family: 'arcade',
    tagline: 'Physics orb-drop chain merges',
    icon: '◐'
  },
  {
    id: 'tetro',
    name: 'Tetro Neon',
    shortName: 'Tetro',
    family: 'arcade',
    tagline: 'Classic falling-block lines',
    icon: '▦'
  },
  {
    id: 'flappy',
    name: 'Flappy Neon',
    shortName: 'Flappy',
    family: 'arcade',
    tagline: '1-tap neon skyline runner',
    icon: '➤'
  },
  {
    id: 'invaders',
    name: 'Neon Invaders',
    shortName: 'Invaders',
    family: 'arcade',
    tagline: 'Auto-fire retro space waves',
    icon: '⇪'
  },
  {
    id: '2048',
    name: '2048 Neon',
    shortName: '2048',
    family: 'arcade',
    tagline: 'Slide & merge glowing tiles',
    icon: '⊞'
  },
  {
    id: 'blocks',
    name: 'Block Drop',
    shortName: 'Blocks',
    family: 'arcade',
    tagline: '8×8 combo line-clear puzzle',
    icon: '❖'
  }
];

export const GAME_BY_ID: Record<GameId, GameMeta> = Object.fromEntries(
  GAMES.map((g) => [g.id, g])
) as Record<GameId, GameMeta>;

export function getRuleKeyAndLabel<K extends GameId>(
  gameId: K,
  rules: GameRulesMap[K]
): { key: string; label: string } {
  switch (gameId) {
    case 'klondike': {
      const r = rules as GameRulesMap['klondike'];
      const pass = r.passLimit === 'unlimited' ? 'unlim' : `${r.passLimit}p`;
      const passLabel = r.passLimit === 'unlimited' ? 'Unlimited' : `${r.passLimit} passes`;
      return {
        key: `d${r.drawCount}-${pass}`,
        label: `Draw ${r.drawCount}, ${passLabel}`
      };
    }
    case 'spider': {
      const r = rules as GameRulesMap['spider'];
      return {
        key: `s${r.suits}-${r.allowDealWithEmptyColumn ? 'empty' : 'noempty'}`,
        label: `${r.suits} ${r.suits === 1 ? 'suit' : 'suits'}${r.allowDealWithEmptyColumn ? ', empty deal' : ''}`
      };
    }
    case 'freecell': {
      const r = rules as GameRulesMap['freecell'];
      return {
        key: `fc${r.freeCells}`,
        label: `${r.freeCells} free cells`
      };
    }
    case 'forty-thieves': {
      const r = rules as GameRulesMap['forty-thieves'];
      return {
        key: r.moveRuns ? 'runs' : 'single',
        label: r.moveRuns ? 'Move runs' : 'Single card'
      };
    }
    case 'yukon':
    case 'russian':
    case 'alaska':
    case 'scorpion': {
      const r = rules as GameRulesMap['yukon'];
      return {
        key: r.emptyColumn,
        label: r.emptyColumn === 'king' ? 'Empty: King only' : 'Empty: Any card'
      };
    }
    case 'sudoku': {
      const r = rules as GameRulesMap['sudoku'];
      return {
        key: r.difficulty,
        label: r.difficulty.charAt(0).toUpperCase() + r.difficulty.slice(1)
      };
    }
    case 'nonogram': {
      const r = rules as GameRulesMap['nonogram'];
      return {
        key: `${r.size}x${r.size}`,
        label: `${r.size}×${r.size}`
      };
    }
    case 'minesweeper': {
      const r = rules as GameRulesMap['minesweeper'];
      const ng = r.noGuess ? ' (No-guess)' : '';
      if (r.preset === 'custom') {
        return {
          key: `custom-${r.customRows}x${r.customCols}-${r.customMines}-${r.noGuess ? 'ng' : 'std'}`,
          label: `${r.customRows}×${r.customCols} (${r.customMines})${ng}`
        };
      }
      const label = r.preset.charAt(0).toUpperCase() + r.preset.slice(1);
      return {
        key: `${r.preset}-${r.noGuess ? 'ng' : 'std'}`,
        label: `${label}${ng}`
      };
    }
    case 'sort': {
      const r = rules as GameRulesMap['sort'];
      return { key: `c${r.colors}`, label: `${r.colors} colors` };
    }
    case 'pipes': {
      const r = rules as GameRulesMap['pipes'];
      return { key: `${r.size}x${r.size}`, label: `${r.size}×${r.size}` };
    }
    case 'wordguess': {
      const r = rules as GameRulesMap['wordguess'];
      return { key: r.hardMode ? 'hard' : 'std', label: r.hardMode ? 'Hard' : 'Standard' };
    }
    case 'mahjong': {
      const r = rules as GameRulesMap['mahjong'];
      return { key: r.layout, label: r.layout === 'classic' ? 'Classic' : 'Compact' };
    }
    case 'connect4':
    case 'reversi': {
      const r = rules as GameRulesMap['connect4'];
      return {
        key: r.mode === '2p' ? '2p' : `ai-${r.aiLevel}`,
        label: r.mode === '2p' ? '2P Pass & Play' : `AI (${r.aiLevel})`
      };
    }
    case 'territorybattle':
    case 'frontlinedots':
    case 'realmascension':
    case 'systemarchitect':
    case 'beltlinemicro':
    case 'hexdominion':
    case 'jokerpoker':
    case 'dicetactics':
    case 'spire':
    case 'slither':
    case 'agar':
    case '2048':
    case 'blocks':
    case 'swarm':
    case 'ballz':
    case 'suika':
    case 'hole':
    case 'tetro':
    case 'flappy':
    case 'invaders': {
      const r = rules as GameRulesMap['slither'];
      return {
        key: r.difficulty,
        label: r.difficulty.charAt(0).toUpperCase() + r.difficulty.slice(1)
      };
    }
  }
}
