# PERIHELION — turn-based gravity tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/shinobu00013/perihelion-tactics-20261213/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/shinobu00013/perihelion-tactics-20261213/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

![License: MIT](https://img.shields.io/badge/license-MIT-e8b34b)
![Genre: turn-based tactics](https://img.shields.io/badge/genre-turn--based%20tactics-9a6bff)
![Runs offline](https://img.shields.io/badge/runs-offline%20in%20browser-37d6c2)
![No build step](https://img.shields.io/badge/build-none%20required-57a8ff)

**Two gravity wells bend the battlefield.** At the end of every round, the pull
drags every unanchored unit one tile toward its nearest well — hero and monster
alike. Command five heroes against the Hollow Choir across three missions,
read the violet pull arrows, anchor when you must hold ground, and let gravity
break the enemy line for you.

Built for the make.fun bounty
[Make the best turn-based tactics game](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).

## The differentiator: the pull

Most tactics games ask *where can I move?* PERIHELION also asks
*where will I be dragged?*

- **Gravity wells** — two per map, impassable, always visible, always hungry.
- **The pull** — when the turn queue empties, every unanchored unit slides one
  tile toward its nearest well (diagonals included). A blocked slide deals 2
  collision damage.
- **Pull preview** — a violet arrow on every unit shows exactly where it will
  slide; a warning mark means it will collide instead.
- **Anchor ⚓** — spend a turn to hold position: +2 defence and immunity to the
  next pull. Hold a bridge. Refuse the tide.
- The enemy AI is gravity-aware too: it prefers tiles whose slide lands
  somewhere safe, and Bulwarks anchor themselves rather than be dragged.

## The company

| Hero | Role | Ability |
| --- | --- | --- |
| Bram, Vanguard | front-line wall | **Shield Slam** — shove a foe back and stun it |
| Sella, Lancer | mobile striker, range 1–2 | **Piercing Line** — hits the target and the foe behind it |
| Odric, Arbalist | long-range, range 2–4 | **Deadeye** — +6 damage, guaranteed critical |
| Wren, Mender | healer | **Mend** — restore 13 HP and clear stun |
| Cato, Pyre | area damage, range 2–3 | **Cinder Nova** — detonate a tile and everything beside it |

Against them: Husks, fast Stingers, anchoring Bulwarks, ranged Spitters, and
in the final mission **the Warden**, whose tidal slam shakes every adjacent
hero every third round.

## Systems

- Initiative turn order (fastest first), shown live in the queue panel
- Terrain that matters: groves (+2 defence), highland (+1 range, +2 ranged
  damage), starforges (heal 3 per round), void rifts, gravity wells
- Damage forecasts on hover, critical hits, stuns, cooldowns, collision damage
- 3 missions × 3 difficulties, win/lose screens with battle statistics
- Enemy AI that scores damage, kills, cover, healing tiles and pull safety
- Animated movement, lunges, projectiles, particles, floating damage numbers,
  screen shake, and synthesized sound (no audio assets)
- Mouse and full keyboard play: WASD/arrows + Enter, Tab, 1–5, Space, Esc

## Play

Open `game/index.html` in a desktop browser — it is plain static files and
makes no network requests. Or serve it:

```sh
python3 -m http.server --directory game
# then open http://localhost:8000
```

## Repository layout

- `game/` — the playable game (`index.html`, `style.css`, `game.js`)
- `screenshots/` — real renders of the game (cover first)
- `main.ts` — Node 22 entrypoint: copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` via the kit's `vendor/makefun-game.ts`
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see [LICENSE](LICENSE). Original code, art, names and sound.
