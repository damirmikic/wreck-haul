# Publishing on Rive Realm: what it takes

From the docs of Rive CLI 1.16.0 (`publish-realm.md`, `publishing.md`), read on 2026-12-24. Realm's own limits are fetched
when publishing, so the numbers can change.

**Live since 2026-12-24:** https://rive.app/realm/posts/scrap-hauler-060fbp

- Update it: `rive rive --publish=realm --whats-new="what changed"`. It goes live at once at the same link. `realm.titleId` in
  `rive.yaml` names the title; without it, the command makes a second one.
- See its status: `rive --list-published=realm`.
- Take it down: the CLI has no command for it (`--unpublish` is for web pages only).
- Checked signed out in Chrome, at desktop and phone size: it loads, plays, takes keys and touch, and has sound.

| Topic | Requirement | This game |
| --- | --- | --- |
| Account | `rive login`; an account without a Workspace gets a Free one | done |
| Plan | Free allows 50 pushes and publishes a month together, and adds the Rive splash screen | fine; the splash shows on Free |
| Review | none for a game: it "goes live at once". Only ads are reviewed | went live at once |
| Scripts | AnimaScript only | passes |
| Title, category | title up to 100 characters; category `game` | "Scrap Hauler", `game`, in `rive.yaml` |
| Description | optional, up to 500 characters | in `rive.yaml`, 186 characters |
| Cover | **required**: PNG, JPEG or WebP, 240 to 4096 px a side, up to 5,242,880 bytes | `store-assets/cover-1920x1080.jpg`, 1920x1080, 559,247 bytes |
| Controls | any of keyboard, gamepad, touch | keyboard and touch, in `rive.yaml`; no gamepad support |
| Screen | "Fixed shape" or "Fills any screen", asked on Realm's submit form | fills any screen; seen at 390x844, 844x390 and 960x640 |
| Sound | starts after the first press; needs wasm threads, else the game must go on without | starts from the title's press; silent without threads |
| Saves | "Each visit loads the file and starts from its authored state" | one visit is one run |
| Phones | drawn at full pixel density; try the published page on a phone first | works in a phone-sized browser page with touch; **not tested** on a real phone |
| Remixing | on by default on Free; turning it off needs a file in a paid Workspace | Damir chose Free with remixing allowed, so `remixable` is left out |

`rive rive --publish=realm --check` runs every check and submits nothing. It passed on 2026-12-24: "Rive Realm would take
Scrap Hauler as a new title", with a file of 635,306 bytes.

## Browser test

Run on 2026-12-24 with `rive rive --publish=local` and `@rive-app/webgl2-threads` 2.61.0, in Chrome and in Playwright's
WebKit (Safari's engine). That command puts nothing online but counts as one of the month's publishes. Leave out
`--output-dir`: with it, Rive also compiles what `tools/playthrough.mjs` leaves in `build/` and the build fails.

- Rive's splash, the Kocka Studio intro, title, driving, towing, crushing, mute, resize, launch, results and a new run
  all work. No errors from the game.
- Chrome holds 60 fps, also late in the game on a phone-sized page with the processor slowed 4 times.
- Sound starts within about half a second of the first click or tap. It needs cross-origin isolation; without it the game
  plays silently. Rive's docs say Realm uses the threaded player where the browser can.
- Keys work once the page gives the canvas focus, or after a click or tap on the game.
