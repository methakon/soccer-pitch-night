# soccer-pitch-night · Vesper Park — Night Derby

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/methakon/soccer-pitch-night/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/methakon/soccer-pitch-night/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

A complete, original soccer game. One floodlit night ground with tiered stands and a crowd that
swells when the ball hits the net, two goals with nets you can see through, two eight-a-side sides
built from simple shapes, a ball with real travel and loft, and a match that runs a 90-minute clock
to a final whistle and a held result panel.

Vesper FC against Ember Athletic. You take the Vesper centre-mid and play the match: pass, sprint,
shape a move, and shoot for the corners. Plays offline in desktop Chrome with keyboard and mouse,
loading nothing but its own files — no fonts, no CDN, every sound synthesised in the browser.

## Controls

| Input | Action |
| --- | --- |
| `WASD` / arrow keys | move |
| `Shift` | sprint (burns stamina) |
| hold left mouse / `Space` | charge a shot, release to strike |
| `E` / right mouse | pass to the best-placed teammate |
| `Space` (without the ball) | tackle the carrier |
| `R` | restart after the whistle |
| `M` | mute |

## What is in it

- **Pitch and stadium** — mown stripes, full markings with penalty arcs and corner flags, goals with
  netting and posts, tiered stands with aisles, advertising hoardings, a scrolling ribbon and four
  floodlight pylons.
- **A real match** — two halves on a compressed 90-minute clock, kickoff, goals, throw-ins, corners,
  goal kicks, half time, and a FULL TIME panel that holds until you restart.
- **Shape and depth** — each side holds a formation, shifts toward the ball, presses the carrier and
  marks runners; the front line breaks for the box when its team wins the ball.
- **Keepers** — they narrow the angle, come off the line, and dive at shots.
- **Feel** — instant acceleration, a visible aiming reticle and shot-power arc, a ball trail, and a
  crowd that reacts to a goal.

## Run it

```sh
node serve.ts --port 8080                              # then open http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts    # hand it in: game/, screenshots/, dossier.json
```

`main.ts` copies `game/` and `screenshots/` to `$MAKEFUN_OUTPUT_DIR` (default `/output`) and writes
`dossier.json` with `buildDossier` from `vendor/makefun-game.ts`, after checking the vendored file is
the kit's copy byte for byte.

## Source map

| Path | Job |
| --- | --- |
| `game/index.html` | the page: canvas, title, splash |
| `game/src/main.js` | boot, canvas layout, fixed-step loop, capture modes |
| `game/src/config.js` | pitch geometry, kits, physics and match timing |
| `game/src/match.js` | match state: possession, restarts, clock, goals, whistle |
| `game/src/teams.js` | team shape, pressing, marking, keeper positioning |
| `game/src/player.js` | movement, stamina, dribbling, shooting, passing, tackling |
| `game/src/ball.js` | ball physics, loft, bounce, goal-mouth detection |
| `game/src/pitch.js` | the pitch and goals, painted once |
| `game/src/stadium.js` | stands, crowd, hoardings, floodlights |
| `game/src/render.js` | players, ball, aim reticle, power arc |
| `game/src/hud.js` | scoreboard, clock, control bar, goal and result panels |
| `game/src/input.js` | keyboard and mouse |
| `game/src/audio.js` | synthesised whistle, kick, net and crowd |
| `game/src/vec.js` | small 2D vector helpers |
| `tools/` | local simulation, capture and screenshot checks (not part of the entry) |
