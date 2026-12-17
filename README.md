# Prism Rush

A one-button neon runner in the browser, inspired by Geometry Dash. No build step and no libraries: plain HTML, CSS and JavaScript.

Play: open `index.html`, or visit https://prism-rush-eta.vercel.app

## Controls

| Action | Keys / input |
| --- | --- |
| Jump (hold to jump again on landing) | Space, W, Up, click or tap |
| Pause / resume | P or Esc |
| Restart the run | R |
| Pick a map | 1–5 or click a map card |
| Toggle sound and music | M or the speaker button |
| Fullscreen | F or the fullscreen button |
| Practice mode | Pause button or the Practice switch |

Gold pads launch the cube on contact. Hold jump while touching a gold orb to boost from it.

## Features

- Five maps with spikes, blocks, jump pads, jump orbs and a finish line: Neon Grid, Prism Drive, Stairway Sky, Violet Vault, Final Circuit.
- Practice mode with checkpoints (practice runs never set records).
- Best run per map (fewest attempts, then fastest time) and best progress percentage, saved in `localStorage`.
- Six cube skins. Five of them unlock when you clear a map in normal mode.
- Synth music and sound effects made with the Web Audio API (no audio files), with an on/off switch that is remembered.
- Keyboard, mouse and touch input; layouts for desktop, tablet and phone.

## Files

- `index.html` — page markup
- `css/style.css` — styles
- `js/levels.js` — map data
- `js/audio.js` — sound effects and music
- `js/game.js` — game loop, physics, input and UI
- `js/render.js` — drawing: particles, scenery, hazards, the cube and overlays
- `favicon.svg` — icon

## Run locally

Serve the folder with any static server, for example:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000`.
