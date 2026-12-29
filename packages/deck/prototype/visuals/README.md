# Prototype: a brief with more visuals (#136)

Throwaway. This branch is never merged.

Open `visuals-prototype.html` in a browser. The bar at the top flips between one invented brief at
three levels (and level 3 again with each section's text under its visual and a floating "Next" button, added after the Owner
saw level 3), the five new visuals alone, and two deck cards, at phone or desktop width, light or dark.
Beside each level are two questions to answer from that level alone, before saying which one you like.

- `visuals.ts`, `visuals.css`: the five visuals (scale, timeline, flow, line chart, grid of 100), drawn from data.
- `content.ts`: the invented topic, the data of each visual, and the questions.
- `build.ts`, `shots.ts`: `npm run prototype:visuals` and `npm run prototype:visuals:shots` in `packages/deck`.
- `shots/`: every view at 375 and 1024 px, light and dark; `sheet-*.png` sets the four side by side.

Two lines outside this folder are prototype hooks: `BLOCKS` is exported from `src/brief.ts`, and
`src/engine.js` draws a card's `visual`.
