import { Tests } from "rive/test";
import { near } from "./helpers";
import { Hud } from "../game/hud";
import { Intro, bezier } from "../game/intro";
import { CHAIN, ENGINE, GameState } from "../game/state";
import { SAVE_FIELDS, readSave, writeSave } from "../game/save";
import { SFX_CRUSH, SFX_LOCK, SFX_NITRO, SFX_UPGRADE } from "../game/sim";
import { Note, Voice, recipe } from "../game/synth";

/// The last moment, in seconds, that `note` makes any sound.
function audibleUntil(note: Note): f64 {
    let voice = new Voice();
    voice.note = note;
    voice.start();
    let last: f64 = 0;
    for (let i = 0; i < 48000; i++) {
        if (voice.next(48000) != 0) { last = <f64>i / 48000; }
    }
    return last;
}

export class ScreenTests extends Tests {
    override run(): void {
        group("studio intro", () => {
            test("holds the title back for the card's full length, then clears", (expect) => {
                let intro = new Intro();
                intro.advance(4.89);
                expect.that(intro.blocking()).is(true);
                intro.advance(0.02);
                expect.that(intro.blocking()).is(false);
                expect.that(intro.visible()).is(true);
                intro.advance(0.7);
                expect.that(intro.visible()).is(false);
            });
            test("a fresh key skips it, a held key does not", (expect) => {
                let intro = new Intro();
                intro.advance(1);
                expect.that(intro.key("repeat")).is(true);
                expect.that(intro.blocking()).is(true);
                expect.that(intro.key("down")).is(true);
                expect.that(intro.blocking()).is(false);
            });
            test("the skip key's repeats never reach the title, a new press does", (expect) => {
                let intro = new Intro();
                intro.key("down");
                expect.that(intro.key("repeat")).is(true);
                expect.that(intro.key("down")).is(false);
            });
            test("fades from wherever it was skipped", (expect) => {
                let intro = new Intro();
                intro.advance(2);
                near(expect, intro.opacity(), 1);
                intro.skip();
                intro.advance(0.3);
                expect.that(intro.opacity()).lessThan(1);
                expect.that(intro.opacity()).greaterThan(0);
            });
            test("easing starts at 0, ends at 1 and can overshoot like the original", (expect) => {
                near(expect, bezier(0, 0.3, 1.6, 0.5, 1), 0);
                near(expect, bezier(1, 0.3, 1.6, 0.5, 1), 1);
                expect.that(bezier(0.5, 0.3, 1.6, 0.5, 1)).greaterThan(1);
                near(expect, bezier(0.5, 0.25, 0.25, 0.75, 0.75), 0.5, 0.001);
            });
        });
        group("saves", () => {
            test("a written save reads back the same", (expect) => {
                let state = new GameState();
                state.cash = 1234;
                state.totalEarned = 5000;
                state.wrecksCrushed = 21;
                state.levels[ENGINE] = 3;
                state.muted = true;
                state.unlockedZones = 3;
                state.zoneProgress = 0.25;
                state.helperDrones = 2;
                state.prestigeLevel = 4;
                state.rocketStage = 1;
                let copy = new GameState();
                readSave(copy, writeSave(state));
                expect.that(copy.cash).is(1234);
                expect.that(copy.totalEarned).is(5000);
                expect.that(copy.wrecksCrushed).is(21);
                expect.that(copy.levels[ENGINE]).is(3);
                expect.that(copy.levels[CHAIN]).is(1);
                expect.that(copy.muted).is(true);
                expect.that(copy.unlockedZones).is(3);
                expect.that(copy.zoneProgress).is(0.25);
                expect.that(copy.helperDrones).is(2);
                expect.that(copy.prestigeLevel).is(4);
                expect.that(copy.rocketStage).is(1);
            });
            test("damaged values fall back to playable ones", (expect) => {
                let state = new GameState();
                let bad: f64[] = [NaN, -5, Infinity, 0, 99, 2.7, NaN, NaN, 9, 7, 50, 1000, 8, NaN, -3];
                expect.that(bad.length).is(SAVE_FIELDS.length);
                readSave(state, bad);
                expect.that(state.cash).is(0);
                expect.that(state.totalEarned).is(0);
                expect.that(state.wrecksCrushed).is(0);
                expect.that(state.levels[0]).is(1);
                expect.that(state.levels[1]).is(12);
                expect.that(state.levels[2]).is(2);
                expect.that(state.levels[3]).is(1);
                expect.that(state.muted).is(false);
                expect.that(state.unlockedZones).is(4);
                expect.that(state.zoneProgress).is(1);
                expect.that(state.helperDrones).is(3);
                expect.that(state.prestigeLevel).is(99);
                expect.that(state.rocketStage).is(3);
            });
        });
        group("mute button", () => {
            test("covers its corner and nothing else", (expect) => {
                let hud = new Hud();
                expect.that(hud.onMute(31, 95)).is(true);
                expect.that(hud.onMute(12, 76)).is(true);
                expect.that(hud.onMute(60, 95)).is(false);
                expect.that(hud.onMute(31, 120)).is(false);
            });
        });
        group("sounds", () => {
            test("each sound lasts as long as in the web game", (expect) => {
                near(expect, audibleUntil(recipe(SFX_LOCK)[0]), 0.085, 0.002);
                near(expect, audibleUntil(recipe(SFX_CRUSH)[0]), 0.21, 0.002);
                near(expect, audibleUntil(recipe(SFX_CRUSH)[1]), 0.23, 0.002);
                near(expect, audibleUntil(recipe(SFX_NITRO)[0]), 0.17, 0.002);
                expect.that(recipe(SFX_UPGRADE).length).is(3);
                near(expect, audibleUntil(recipe(SFX_UPGRADE)[2]), 0.09 + 0.13, 0.002);
            });
            test("no sound is louder than its recipe", (expect) => {
                let voice = new Voice();
                voice.note = recipe(SFX_CRUSH)[0];
                voice.start();
                let peak: f64 = 0;
                for (let i = 0; i < 12000; i++) { peak = Math.max(peak, Math.abs(voice.next(48000))); }
                expect.that(peak).lessThanOrEqual(0.14);
                expect.that(peak).greaterThan(0.12);
            });
        });
    }
}
