# Scrap Hauler on Rive

The web game in `../src`, ported to a Rive project: all four zones with their gates, rival haulers, helper drones,
crates, golden wrecks, the Scrap Rocket and prestige. Not ported yet: garage addons, daily goals and chain crash mode.
The addon levels already count in the rules, but nothing sells them, so they stay at 0.

- Play: `rive rive` from the repo root opens a live window.
- Check: `rive rive --verify` compiles, `rive rive --test` runs the tests.
- `main.as` connects Rive to the game, `game/` holds the game, `scene.rml` the artboard and the save's view model.
- `tests/golden.as` holds numbers produced by the web game itself. After changing balance in
  `../src/config.ts`, copy the change to `game/config.as` or `WEB` in `game/balance.as` and run `node rive/tools/golden.mjs` (needs `npm install`).

## Two balances

`game/balance.as` holds the web game's numbers (`WEB`) and a set for Rive Realm (`REALM`), where nothing is kept between
visits, so one visit is a complete game of about 15 minutes. `PLAYED` at the end of the file picks the one the game uses.
Realm has its own gates, drone and rocket prices, and steeper upgrade prices with one more level per zone, so that there is
something to buy along the way. What Realm asks for is in `REALM.md`.

`node rive/tools/playthrough.mjs 8` lets an automatic player steer 32 whole runs from $0 to the launch and prints the times.
On 2026-12-24 all 32 launched: 10:34 to 12:54 at the skilled pace (median 11:20), 14:20 to 16:36 at the slower one (15:26).
The longest wait between two purchases was about 1:30 and 2:00 (medians), mostly while saving for the rocket.

## Answers to the open questions

- **Saves:** scripts have no storage. The save is the `SaveState` view model; a page that hosts the `.riv`
  can store its values and set them again. On Rive's own pages and in the preview every visit starts from zero.
- **Sound:** generated live by an audio processor (`game/synth.as`). In a browser it needs wasm threads;
  without them the game plays silently.
- **Input:** key releases and several simultaneous touches reach scripts.

## Speed

`rive rive --bench=600` times the title screen, since it presses no keys. A copy that drove by itself with all
four zones open, three drones and three rivals took 0.2 to 0.3 ms a frame for the game and 2.7 to 4.3 ms for
drawing on average (960x640, interpreted scripts, on the Mac it was built on).

## Different from the web game

- The tow count has its own plate beside the mute button, and the title leaves out the garage.
- The launch is the finish: the rocket takes off, then a card shows the run's time, wrecks, earnings, biggest haul and a
  medal. A clock and six steps to the launch stand under the bar. Enter plays again, Escape keeps driving.
- Texts have no emoji or ★, which the font lacks; stars are drawn.
- A gate that opens through a drone's delivery is announced. The web game opens it silently.
- A newly caught wreck always joins the end of the chain. The web game reorders the chain by spawn order.
- Switching to another window while holding a key can leave that key held until it is pressed again. The web
  game lets go on window blur, but Rive sends scripts no event for it (CLI 1.16.0; a `blur` listener only fires
  when focus moves inside the scene).

The font is Montserrat, under the SIL Open Font License 1.1.
