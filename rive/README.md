# Scrap Hauler on Rive

The first zone of the web game in `../src`, ported to a Rive project. Scope and limits are in `PORTING.md`.

- Play: `rive rive` from the repo root opens a live window.
- Check: `rive rive --verify` compiles, `rive rive --test` runs the tests.
- `main.as` connects Rive to the game, `game/` holds the game, `scene.rml` the artboard and the save's view model.
- `tests/golden.as` holds numbers produced by the web game itself. After changing balance in
  `../src/config.ts`, copy the change to `game/config.as` and run `node rive/tools/golden.mjs` (needs `npm install`).

## Answers to the open questions

- **Saves:** scripts have no storage. The save is the `SaveState` view model; a page that hosts the `.riv`
  can store its values and set them again. On Rive's own pages and in the preview every visit starts from zero.
- **Sound:** generated live by an audio processor (`game/synth.as`). In a browser it needs wasm threads;
  without them the game plays silently.
- **Input:** key releases and several simultaneous touches reach scripts.

## Different from the web game

- The HUD gauge shows the tow count instead of gate progress, and the title leaves out rivals and the garage.
- A newly caught wreck always joins the end of the chain. The web game reorders the chain by spawn order.
- Switching to another window while holding a key can leave that key held until it is pressed again. The web
  game lets go on window blur, but Rive sends scripts no event for it (CLI 1.16.0; a `blur` listener only fires
  when focus moves inside the scene).

The font is Montserrat, under the SIL Open Font License 1.1.
