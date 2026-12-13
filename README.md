# bannerfall-tactics-20261213

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/MBOLANG30/bannerfall-tactics-20261213/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/MBOLANG30/bannerfall-tactics-20261213/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Bannerfall Tactics** — a complete turn-based tactics game in the browser. Lead six heroes
(knight, cavalier, archer, pyromancer, cleric, pikeman) across three chapters — a river ford,
an ash hollow and a keep courtyard — against raiders who hunt your wounded and hold the high ground.

- Grid battles on 14×10 maps with forest, hills, rivers, bridges, villages, keeps, crags and walls
- Move-range (blue) and weapon-range (red) overlays, path preview, and a battle forecast showing
  damage, hit chance, crit chance and the counterattack before you commit
- A distinct ability per hero: shieldwall, thunder charge, piercing shot, fireball, heal, braced pike
- Enemy AI that scores kills, cover and counter-risk, advances on your line and hunts fragile heroes
- Turn-order strip, unit cards, battle log, phase banners, damage numbers and procedural WebAudio sound
- Keyboard (WASD/arrows, Enter, Tab, Esc, E) and mouse; no build step, no network, no assets

## Run it

```sh
python3 -m http.server 8080 --directory game
# then open http://localhost:8080 in desktop Chrome
```

Hand the entry in (copies `game/` and `screenshots/` out and writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Source layout: `game/src/data.js` (terrain, classes, chapters), `engine.js` (movement, combat, AI),
`render.js` (canvas sprites and overlays), `ui.js` (panels, forecast, log), `audio.js` (procedural
sound), `main.js` (input and turn flow). `vendor/makefun-game.ts` is the kit's dossier library, unchanged.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
