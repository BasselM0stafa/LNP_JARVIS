# Jarvis: LNP Dash

A fast-paced, Geometry Dash-style side-scrolling browser game built with React, Vite, HTML5 Canvas, and Web Audio API. Dodge muscle-cell spikes, bounce off fluid bubbles, grab shields to plow through hazards, and glide into the glowing blue lymph vessel at the finish!

## Run Locally


```bash
npm install
npm run dev
```

## Build for Production

```bash
npm run build
npm run preview
```

## Controls

- **Jump / Hop / Fly Up (Stage 4):** `Space`, `↑`, `W`, Mouse Click, or Touch (hold to continuously hop or fly up)
- **Instant Retry:** `R` (or tap/click after crashing)
- **Mute Audio:** `M` or top-right speaker icon

## Art & Assets

All 2D cartoon vector sprites under `public/assets/` are original custom-illustrated SVGs pre-rasterized into offscreen canvases by `src/game/assetLoader.js` for smooth 60 FPS rendering. See `public/assets/CREDITS.md` for details.
