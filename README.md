# best-physics-sandbox-game-20261129-0300

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/yangyunkun318/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/yangyunkun318/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

**Topple Yard** — a physics sandbox game. Build with blocks, planks, balls, wheels and bombs, then knock the starred crate tower off its platform with the cannon. A complete 2D rigid-body engine (circles and oriented boxes, SAT collision, impulse solver with friction and restitution, sleeping bodies) written from scratch, no libraries, no network requests.

## How it plays

- **Challenge:** knock every starred crate off the platform with 5 cannon balls. Each crate down is 100 points; leftover balls are worth 50 each.
- **Sandbox (M):** build anything, cannon balls are free.
- **Build toolbar (1–6):** Block, Plank, Ball, Wheel, Bomb, Erase. Click empty ground to place; drag to lay a plank at any angle and length; drag a placed part to move it; right-click or Erase to remove it.
- **Cannon:** aim with the mouse, fire with **F** or **Space** (or the FIRE button). The dotted arc shows where the ball will go.
- **Bombs** explode on a hard knock or after a short fuse, and throw everything nearby.
- **P** pauses, **C** clears your parts, **R** rebuilds the tower.

## Run it

Serve `game/` with any static server — `node serve.ts`, then open http://localhost:8080 — and play in a desktop browser. `main.ts` (Node 22) copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.
