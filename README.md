# SOLARIS FIVE — Floodlight Arena Football

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/goldzeniths100/solaris-five-soccer/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/goldzeniths100/solaris-five-soccer/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Submitted to the [make.fun Best Soccer Game bounty](https://make.fun/bounty/best-soccer-game-20261207-1600).

A fast-paced 5v5 floodlight arena soccer game built with HTML5 Canvas, modular ES2022 JavaScript, and procedural Web Audio API sound design. Zero external network requests or third-party runtime dependencies.

## Features
- **True 3D Ball Physics**: Elevation (`z`, `vz`), turf bounces, Magnus curl on curled shots, metallic goalpost/crossbar deflections, and dynamic goal-net ripple physics.
- **5v5 Tactical AI**: Distinct formations for Solaris FC and Cobalt Athletic, off-ball support runs, stamina-aware pressing, and reactive diving goalkeepers.
- **Unified Controls**:
  - `WASD` / `Arrow Keys`: Move
  - `Shift`: Sprint
  - `X` / `Left-Click`: Crisp ground pass
  - `C` / `Right-Click`: Leading through-ball
  - `Space` (hold) / `Left-Click` (hold): Charge rising curled shot
  - `E`: Switch player / Call press / Tackle
  - `P` / `Esc`: Pause, `M`: Mute SFX, `T`: Toggle AI Demo
- **Broadcast 2.5D Presentation**: Tiered concrete stands with aisles, perimeter LED boards, 4 corner floodlight towers, animated scarf-waving crowd with goal confetti, unobstructed pitch & corner flags, sleek single-row bottom HUD strip, live commentary ticker, and full-time match statistics.

## Module Architecture (`game/js/`)
- `game/index.html` & `game/styles.css` — Broadcast stage layout, TV scoreboard, single-row bottom HUD strip, and Title / Goal / Full-Time overlays (zero external fonts or URLs).
- `game/js/config.js` — Pitch geometry, 3D goal dimensions, Solaris FC vs Cobalt Athletic rosters/kits, and physics/stamina tuning.
- `game/js/physics.js` — True 3D ball physics (`x/y/z`, spin/Magnus curl, bounce, post/crossbar deflections, spring-damped net ripples) and tackles.
- `game/js/ai.js` — 5v5 formations, off-ball support runs, stamina-aware pressing, carrier pass/shoot decisions, and diving goalkeeper AI.
- `game/js/input.js` — Unified Keyboard (`WASD`/`Arrows`, `X`, `C`, `Space`, `Shift`, `E`) and Mouse (aim reticle, click-pass, hold-shoot, right-click through-ball) controller.
- `game/js/audio.js` — Procedural Web Audio SFX (whistle, kick, power-shot, post clang, net swish, reactive crowd bed, and synth goal fanfare).
- `game/js/renderer.js` — 2.5D Canvas renderer: tiered concrete bleachers with aisles, corner floodlight towers, perimeter LED boards, 4-sided animated crowd with scarves & confetti, mowed turf stripes with realistic wear, 3D perspective goals with rippling nets, directional rotating players, 3D ball with tapered glowing ribbon & turf particles.
- `game/js/hud.js` — Broadcast scoreboard, 90:00 match clock, stamina & power meters, commentary banner, and Full-Time match stats overlay.
- `game/js/main.js` — Fixed-timestep 60Hz match state machine (`title` -> `kickoff` -> `playing` -> `goal` -> `halftime` -> `fulltime`), stats tracking, AI demo mode, and `window.__SOLARIS__` verification hook.

## Running Locally & Verification
1. Serve `game/` over any static HTTP server (e.g., `npx serve game` or `python -m http.server 8080 -d game`) and open `http://localhost:8080` in desktop Chrome.
2. Place 3–4 real browser screenshots (`<= 256 KiB` each, short side `>= 480px`, long side `<= 1280px`) in `screenshots/` (first by name is the cover).
3. Build and verify the hand-in dossier:
```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
