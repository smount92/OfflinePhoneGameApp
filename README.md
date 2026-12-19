# Pocket Arcade — 28 Offline Mobile Games PWA

A personal, zero-network, zero-ad, installable Progressive Web App (PWA) built with TypeScript, Svelte 5, and Vite for one-handed play on Android (Pixel 9 Pro XL) and desktop.

## Games Included (28 Total)

- **Offline Arcade (11):** Slither Arena (Snake.io), Cell Arena (Agar.io), Swarm Survival (Vampire Survivors), Black Hole (Hole.io), Ballz Neon, Drop Merge (Suika), Tetro Neon (Tetris), Flappy Neon, Neon Invaders, 2048 Neon, Block Drop (Block Blast).
- **Solitaire (8):** Klondike, Spider (1/2/4 suits), FreeCell (2–4 cells), Yukon, Russian, Alaska, Scorpion, Forty Thieves.
- **Grid & Brain Puzzles (7):** Sudoku (4 technique-graded difficulties), Nonograms (5×5 to 25×25 line-solvable), Minesweeper (safe first tap + No-Guess mode), Mahjong Solitaire, Neon Sort (Water Sort), Neon Pipes (Flow Free), Word Guess (Wordle).
- **Board Games vs AI & 2P (2):** Connect 4, Reversi (Othello).

## 1-Click Deploy to Your Phone (GitHub Pages)

1. Create a new GitHub repo and push this folder:
   ```bash
   git init
   git add .
   git commit -m "Initial Pocket Arcade PWA"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```
2. In your GitHub repo, go to **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
3. The included `.github/workflows/deploy.yml` runs automatically on every push to `main`, tests, builds `dist/`, and publishes your HTTPS URL (`https://<your-username>.github.io/<your-repo>/`).
4. Open that URL in **Chrome on your Pixel 9 Pro XL**, tap the menu (`⋮`) → **Add to Home screen → Install**. After the first load, the service worker caches every file and the entire 28-game app works 100% in Airplane Mode.

*(Alternative: run `npm run build` and drag-and-drop the `dist/` folder into Cloudflare Pages Direct Upload for an instant HTTPS URL.)*

## Local Development

```bash
npm install
npm run dev      # Start dev server
npm test         # Run unit tests
npm run check    # Run Svelte/TypeScript typecheck
npm run build    # Build offline PWA to dist/
```
