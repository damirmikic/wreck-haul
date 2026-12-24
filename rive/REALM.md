# Publishing on Rive Realm: what it takes

From the docs of Rive CLI 1.16.0 (`publish-realm.md`, `publishing.md`), read on 2026-12-24. Realm's own limits are fetched
when publishing, so the numbers can change. Nothing has been logged in to, checked against Realm or published.

| Topic | Requirement | This game |
| --- | --- | --- |
| Account | `rive login`; an account without a Workspace gets a Free one | to do, by the owner |
| Plan | Free allows 50 pushes and publishes a month together, and adds the Rive splash screen | fine; the splash shows on Free |
| Review | none for a game: it "goes live at once". Only ads are reviewed | be sure before publishing |
| Scripts | AnimaScript only | passes |
| Title, category | title up to 100 characters; category `game` | to write in `rive.yaml` |
| Description | optional, up to 500 characters | to write |
| Cover | **required**: PNG, JPEG or WebP, 240 to 4096 px a side, up to 5,242,880 bytes | **missing** |
| Controls | any of keyboard, gamepad, touch | keyboard and touch; no gamepad support |
| Screen | "Fixed shape" or "Fills any screen", asked on Realm's submit form | fills any screen; seen at 390x844, 844x390 and 960x640 |
| Sound | starts after the first press; needs wasm threads, else the game must go on without | starts from the title's press; silent without threads |
| Saves | "Each visit loads the file and starts from its authored state" | one visit is one run |
| Phones | drawn at full pixel density; try the published page on a phone first | **not tested** on a phone or in a browser |
| Remixing | on by default on Free; turning it off needs a file in a paid Workspace | **decide**: on Free others can remix the game |

When the account exists, `rive rive --publish=realm --check` runs every check and submits nothing.
