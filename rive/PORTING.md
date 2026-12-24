# Scrap Hauler: Rive port

Goal: rebuild this game as a Rive project, probably for Rive Realm. The web version in `../src` stays untouched.

## Approach
- Rive CLI project in this folder, `scripting: wasm` in `rive.yaml`, scripts in AnimaScript (`.as`, TypeScript syntax compiled to WebAssembly).
- Port from `../src`, file by file. `../src/config.ts` is the source for every balance number: copy values, do not retune.
- Learn the API from the installed CLI, not from memory: `rive docs`, `rive samples`, `rive schema`, and the `AGENTS.md` that `rive create` writes.
- Check work with `rive <dir> --verify`, `--test` and `--screenshot`.

## First playable version (milestone 1)
1. Kocka Studio intro before the title. Recreate the timing, colours and cube of `reference/kockaStudio.ts`; any key or tap skips it.
2. Title screen, start on key or tap.
3. Rusty Scrapyard only (1200 x 1200): 60 Hz fixed step, truck, camera, magnet pickup, towed chain, wreck respawns.
4. Crusher payout with haul bonuses, and the four upgrade pads.
5. WASD/arrows, drag joystick, Space/Shift nitro.
6. HUD: cash, tow count, nitro. Lock, crush and upgrade sounds.

Later: crates, golden wrecks, zones 2-4, rivals, drones, addons, daily goals, chain crash mode, Scrap Rocket, prestige.

## Answer these first
- **Saves.** Rive's docs show no storage API, and scripts cannot read or write files. Can a script persist data in the CLI preview, on a `--publish=web` page, or on Realm? If only through data the host page binds, keep the save state in one view model so a host can store it.
- **Sound.** Can scripts synthesise the tones in `../src/audio/sfx.ts`, or must they be rendered to audio files?
- **Input.** Do key-up events and two simultaneous touches (joystick plus nitro) reach scripts?

## Limits
- Free plan: 50 publishes and pushes a month combined, and exports show a Rive splash. Local preview and builds are not counted.
- Do not run `rive login`, `--publish`, `--publish=web` or `rive push` without Damir's go-ahead.
