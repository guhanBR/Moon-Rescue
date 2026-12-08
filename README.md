# Moon Rescue

A single-screen lunar search-and-rescue game built with HTML Canvas and vanilla
JavaScript. Rescue stranded crews, bring them to any marked outpost, and keep
your lander intact long enough to finish all three waves.

## Run

Open `index.html` in a modern browser. No build step, dependencies, or external
assets are required.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Thrust left / right | `A` / `D` or `←` / `→` | On-screen arrow buttons |
| Thrust upward | `W` or `↑` | On-screen up button |
| Start | `Enter` or `Space` | Tap the canvas |
| Pause / resume | `P` | — |
| Restart | `R` | — |
| Toggle hitboxes and velocity vector | `H` | — |
| Mute / unmute synthesized sound | `M` | — |

Use gentle bursts of thrust to counter lunar gravity. Pick up astronauts by
flying close, then land with low speed on a marked pad to drop them off. Cargo
adds mass and oxygen use. Collect canisters and intercepted supply drops to
replenish oxygen. Avoid micrometeorites and active surface vents.

## Features

- Frame-rate independent movement, DPR-scaled canvas, lunar gravity, and
  three-point terrain landing checks.
- Multiple landing outposts, astronaut pickups, oxygen supplies, and descending
  supply pods.
- Three progressively harder rescue waves, combo scoring, and persistent best
  score / highest wave records in browser storage.
- Hull, oxygen, and carried crew HUD; warning callouts; particles; parallax
  starfield and Earthrise; synthesized sound effects.
- Keyboard and pointer/touch controls, pause/restart states, and a debug overlay.

Progress is stored locally in the browser. Clearing site data resets records.
