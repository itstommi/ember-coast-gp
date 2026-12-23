# ember-coast-gp

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/itstommi/ember-coast-gp/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/itstommi/ember-coast-gp/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

Ember Coast GP — 8 Racers, 3 Laps, Item Chaos. A complete original 3D kart racer in static files: race 7 AI rivals for 3 laps around a sunset volcano coast circuit, grab item crates, drift for boost, and cross the finish first.

## Run it

```sh
cd game && python3 -m http.server 8000  # then open http://localhost:8000
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=s4wpkd0k&utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>

A complete, original 3D kart racer that runs offline in a desktop browser
from static files. Race 7 AI rivals for 3 laps around a sunset volcano
coast circuit: grab item crates, drift for boost, dodge coconut husks,
and cross the finish first.

## How to run

No build step, no network requests. Serve the `game/` folder with any
static file server and open it in Chrome:

```bash
cd game
python3 -m http.server 8000
# open http://localhost:8000
```

(Opening `game/index.html` directly also works in most browsers, but a
local server is the reliable route for ES modules.)

## Controls

| Input | Action |
|---|---|
| W / ↑ | Accelerate |
| S / ↓ | Brake |
| A D / ← → | Steer |
| SHIFT (while steering) | Drift — release to fire the charged boost |
| SPACE / E | Use item |
| P / ESC | Pause |
| R | Restart race |
| M | Mute |
| Touch buttons | Shown automatically on touch devices |

## Features

- **8-kart starting grid** (you + 7 AI rivals: Kai, Mira, Juno, Sable,
  Roko, Tess, Orin) with a 3-2-1-GO countdown under the Ember Coast gantry.
- **3-lap race** on a hand-shaped closed circuit around a lava volcano:
  sunset sky, sea, palms, tiki torches, festival flags, boost pads.
- **Item crates** in rows around the track giving four original items:
  🌶️ Turbo Pepper (boost), 🫧 Bubble Shield (blocks one hit),
  🥥 Coconut Husk (dropped hazard), 🔥 Seeker Chili (homing projectile).
  AI rivals pick up and use items too.
- **Drift boost** with charge meter, boost flames, FOV kick and smoke.
- **Full HUD**: race position (1st–8th), lap counter, race timer, best
  lap, speedometer, item slot, live minimap with all 8 racers.
- **Finish + results screen** with full standings, gaps and race again.
- **Synthesised sound** (WebAudio, zero audio files): engine hum that
  tracks speed, countdown beeps, pickups, boosts, spin-outs, fanfare.
- Rubber-banded AI with racing lines, curve braking and hazard dodging;
  kart-to-kart bumps; off-road slowdown with dust.

## Project layout

```
game/
  index.html            page shell, HUD + overlays
  css/style.css         HUD / overlay / touch-control styling
  js/main.js            race simulation, AI, camera, particles
  js/track.js           circuit spline, road, volcano island, scenery
  js/kartFactory.js     procedural kart + driver models
  js/items.js           item definitions, crates, hazards, projectiles
  js/hud.js             HUD updates + minimap
  js/input.js           keyboard + touch input
  js/audio.js           WebAudio synth sound engine
  vendor/three.module.min.js + three.core.min.js  Three.js (vendored, MIT) — no CDN, fully offline
screenshots/            real renders of the game
```

## Tech notes

- Three.js is vendored locally so the game makes **zero network requests**.
- Arcade physics runs on track coordinates (distance along the circuit +
  lateral offset), so lap counting, positions and the finish are exact.
- Screenshot staging hooks: `index.html?shot=cover|grid|action|finish`
  freezes a composed race moment; `?auto=1` runs an autopilot test race.
