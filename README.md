# Cantilever — Build & Break Physics Sandbox

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/leopad12121/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/leopad12121/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

An original 2D physics sandbox that plays offline in a desktop browser from
static files. Build with beams, struts, wheels and thrusters on a canvas, then
watch a small custom verlet physics engine simulate gravity, collisions and
breakable joints — or blow it all up with a bomb.

## Play

Serve `game/` with any static server and open `index.html`:

```sh
node serve.ts
# then open http://localhost:8080
```

No build step, no network requests, no libraries — plain JavaScript, canvas
and synthesised WebAudio bleeps.

## Challenges

1. **Span the Gap** — build a bridge across a lava gap and roll the payload
   crate to the flag. Beams glow amber, then red, before they snap.
2. **Topple the Tower** — knock a block tower off its platform with balls,
   bombs or a catapult.
3. **Free Build** — open yard, a starter scaffold, a wheeled cart and a
   catapult. No timer, no score to beat.

## Tools (toolbar, or keyboard)

| Tool | Key | What it does |
| --- | --- | --- |
| Beam | 1 | Drag joint to joint; snaps to grid and existing joints |
| Strut | 2 | Light diagonal, cheaper and more flexible |
| Wheel | 3 | Click to drop a rolling wheel |
| Thruster | 4 | Click a joint to bolt on a rocket |
| Heavy ball | 5 | Click to drop a wrecking ball |
| Bomb | 6 | Click to blast everything nearby |
| Eraser | 7 | Drag to remove parts |
| Grab | G | Drag parts around directly |

Space / P pauses, R restarts, V toggles gravity, W cycles wind, M mutes.

## How it works

`game/src/` is split by job: `physics.js` (verlet points, beams, collisions,
breaking), `levels.js` (the three challenges and their starter structures),
`render.js` (canvas drawing, stress colouring, particles), `game.js` (tools,
input, goals, score), `audio.js` (synthesised sounds), `shots.js` (staged
deterministic scenes for screenshots) and `rng.js` (seeded randomness).
Physics runs at a fixed 60 Hz step with a fixed seed, so a scene replays
exactly.

## Screenshots

`shots.json` lists the four staged scenes; each is a real render of the
game's own code at `?shot=<name>&seed=1`: the cover shows the truss bridge
mid-crossing, then a half-built crane, the tower mid-collapse, and the
payload delivered with the win banner.

## Entry

`main.ts` (Node 22, stdlib only) copies `game/` and `screenshots/` to
`MAKEFUN_OUTPUT_DIR` (default `/output`) and writes `dossier.json` with
`buildDossier` from `vendor/makefun-game.ts` (the kit's copy, unchanged).

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see [LICENSE](LICENSE).
