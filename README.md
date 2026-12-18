# Lantern Tide

Slide and turn paper lanterns to light every lotus before the tide rises.

A short puzzle game for the web: 30 levels, no download, works on phone and desktop.

## How to play
- **Tap** a lantern to pick it, tap it again to **turn** it clockwise.
- **Swipe** a lantern (or tap a cell in line with it) to **slide** it until a rock, flower, mirror, lantern, the edge or the water stops it.
- Light passes through flowers, bends on silver mirrors, and stops at rocks and lanterns.
- On tide levels the water rises one row every few moves. Lanterns under water go dark and can't move. If the tide reaches a flower, the level is lost.
- Light every flower at the same time to win. Three stars for matching the best possible move count.

Keyboard: arrows or WASD slide, Space or Enter turns, Tab or 1-3 picks a lantern, Z undoes, R restarts.

## Run it
Open `index.html` in any modern browser. No build step and no server needed.

## How it was made
- `src/engine.js` holds the rules and a breadth-first solver.
- `tools/gen.mjs` generated thousands of random boards; the solver kept boards that need both turning and sliding, every lantern, and few shortest solutions. Tide boards were kept only when the tide changes the answer.
- `tools/build-levels.mjs` picks the final 30, re-solves each one and stores its par (shortest solution).
- `tools/smoke.cjs` plays every level through the real page (keyboard input) and checks that it ends in a win.
- All art is drawn in code on a canvas; all sound is synthesized with Web Audio.
- Code, level design and solver were built with Claude (Anthropic) as the AI tool.

```
npm install        # only needed for the tools
npm test           # play all 30 levels through the page
npm run video      # render a gameplay video (needs ffmpeg)
```

## License
MIT
