# Publishing on Rive Realm: what it takes

From the docs of Rive CLI 1.16.0 (`publish-realm.md`, `publishing.md`), read on 2026-12-24. Realm's own limits are fetched
when publishing, so the numbers can change. Nothing has been published.

| Topic | Requirement | This game |
| --- | --- | --- |
| Account | `rive login`; an account without a Workspace gets a Free one | done |
| Plan | Free allows 50 pushes and publishes a month together, and adds the Rive splash screen | fine; the splash shows on Free |
| Review | none for a game: it "goes live at once". Only ads are reviewed | be sure before publishing |
| Scripts | AnimaScript only | passes |
| Title, category | title up to 100 characters; category `game` | "Scrap Hauler", `game`, in `rive.yaml` |
| Description | optional, up to 500 characters | in `rive.yaml`, 186 characters |
| Cover | **required**: PNG, JPEG or WebP, 240 to 4096 px a side, up to 5,242,880 bytes | `store-assets/cover-1920x1080.jpg`, 1920x1080, 559,247 bytes |
| Controls | any of keyboard, gamepad, touch | keyboard and touch, in `rive.yaml`; no gamepad support |
| Screen | "Fixed shape" or "Fills any screen", asked on Realm's submit form | fills any screen; seen at 390x844, 844x390 and 960x640 |
| Sound | starts after the first press; needs wasm threads, else the game must go on without | starts from the title's press; silent without threads |
| Saves | "Each visit loads the file and starts from its authored state" | one visit is one run |
| Phones | drawn at full pixel density; try the published page on a phone first | **not tested** on a phone or in a browser |
| Remixing | on by default on Free; turning it off needs a file in a paid Workspace | **undecided**, so `remixable` is left out: on Free others can remix the game |

`rive rive --publish=realm --check` runs every check and submits nothing. It passed on 2026-12-24: "Rive Realm would take
Scrap Hauler as a new title", with a file of 635,306 bytes.

A browser test needs a signed file, because web runtimes refuse unsigned scripts. `rive rive --publish=local` writes one:
it puts nothing online, but sends the scripts to Rive for signing and counts as one of the month's publishes.
