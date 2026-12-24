import { Expect, Tests } from "rive/test";
import { near } from "./helpers";
import { ROCKET } from "./golden";
import { Hud, KEEP_ROAMING, NO_BUTTON, PRESTIGE } from "../game/hud";
import { GameState, TURBO } from "../game/state";
import { SFX_UNLOCK, Sim } from "../game/sim";

/// Every zone open, rivals parked, and the truck beside the rocket's pad.
function launchSite(cash: f64): Sim {
    let sim = new Sim();
    sim.state.unlockedZones = 4;
    sim.state.cash = cash;
    sim.restore();
    sim.world.wrecks = [];
    sim.world.crates = [];
    for (let i = 0; i < sim.rivals.length; i++) { sim.rivals[i].stun = 1000000; }
    sim.truck.x = 600;
    sim.truck.y = 300;
    return sim;
}

function idle(sim: Sim, steps: i32): void {
    for (let i = 0; i < steps; i++) { sim.step(0, 0, false); }
}

@editTime
function saw(expect: Expect, sim: Sim, text: string): void {
    let found = false;
    for (let i = 0; i < sim.feedbacks.length; i++) { if (sim.feedbacks[i].text == text) { found = true; } }
    expect.that(found).is(true);
}

export class RocketTests extends Tests {
    override run(): void {
        group("scrap rocket", () => {
            test("stage prices and crusher pay for each prestige match the web game", (expect) => {
                for (let prestige = 0; prestige < 4; prestige++) {
                    let state = new GameState();
                    state.levels = [3, 3, 3, 3];
                    state.prestigeLevel = prestige;
                    state.cash = 10000000;
                    for (let stage = 0; stage < 3; stage++) {
                        let before = state.cash;
                        expect.that(state.rocketCost()).is(ROCKET[prestige * 4 + stage]);
                        expect.that(state.tryBuildRocket()).is(true);
                        expect.that(before - state.cash).is(ROCKET[prestige * 4 + stage]);
                    }
                    expect.that(state.tryBuildRocket()).is(false);
                    expect.that(state.rocketDone()).is(true);
                    near(expect, state.crusherMultiplier(), ROCKET[prestige * 4 + 3]);
                }
            });
            test("the pad waits for the fourth zone and for the money", (expect) => {
                let early = launchSite(20000);
                early.state.unlockedZones = 3;
                early.truck.y = 465;
                idle(early, 5);
                expect.that(early.state.rocketStage).is(0);
                let poor = launchSite(14999);
                poor.truck.y = 465;
                idle(poor, 5);
                expect.that(poor.state.rocketStage).is(0);
                expect.that(poor.state.cash).is(14999);
            });
            test("standing on it builds one stage after another, then shows the victory screen", (expect) => {
                let sim = launchSite(200000);
                sim.truck.y = 465;
                sim.step(0, 0, false);
                expect.that(sim.state.rocketStage).is(1);
                expect.that(sim.state.cash).is(185000);
                expect.that(sim.sounds.includes(SFX_UNLOCK)).is(true);
                saw(expect, sim, "BUILT: ROCKET FRAME!");
                idle(sim, 40);
                expect.that(sim.state.rocketStage).is(1);
                idle(sim, 15);
                expect.that(sim.state.rocketStage).is(2);
                expect.that(sim.victory).is(false);
                idle(sim, 55);
                expect.that(sim.state.rocketStage).is(3);
                expect.that(sim.state.cash).is(20000);
                saw(expect, sim, "ROCKET LAUNCHED!");
                idle(sim, 320);
                expect.that(sim.victory).is(true);
            });
            test("after closing it, only driving onto the pad again shows it", (expect) => {
                let sim = launchSite(0);
                sim.state.rocketStage = 3;
                sim.step(0, 0, false);
                expect.that(sim.victory).is(false);
                sim.truck.y = 465;
                sim.step(0, 0, false);
                expect.that(sim.victory).is(true);
                sim.victory = false;
                idle(sim, 120);
                expect.that(sim.victory).is(false);
                sim.truck.y = 300;
                sim.step(0, 0, false);
                sim.truck.y = 465;
                sim.step(0, 0, false);
                expect.that(sim.victory).is(true);
            });
        });
        group("prestige", () => {
            test("starts over with one more star", (expect) => {
                let sim = launchSite(5000);
                let state = sim.state;
                state.rocketStage = 3;
                state.helperDrones = 2;
                state.levels = [5, 6, 7, 8];
                state.addons[TURBO] = 2;
                state.wrecksCrushed = 700;
                state.totalEarned = 900000;
                state.muted = true;
                sim.restore();
                sim.truck.vx = 100;
                sim.victory = true;
                sim.prestige();
                expect.that(state.prestigeLevel).is(1);
                expect.that(state.cash + state.totalEarned + state.wrecksCrushed + state.zoneProgress).is(0);
                expect.that(state.unlockedZones).is(1);
                expect.that(state.rocketStage).is(0);
                expect.that(state.helperDrones).is(0);
                for (let i = 0; i < 4; i++) {
                    expect.that(state.levels[i]).is(1);
                    expect.that(state.addons[i]).is(0);
                }
                expect.that(state.muted).is(true);
                expect.that(sim.victory).is(false);
                expect.that(sim.world.openZones).is(1);
                expect.that(sim.world.wrecks.length).is(10);
                expect.that(sim.rivals.length).is(1);
                expect.that(sim.drones.length).is(0);
                expect.that(sim.chained.length).is(0);
                expect.that(sim.truck.x).is(600);
                expect.that(sim.truck.y).is(600);
                expect.that(sim.truck.vx).is(0);
                saw(expect, sim, "PRESTIGE 1 STARTED!");
                idle(sim, 60);
                expect.that(sim.truck.x).is(600);
            });
            test("each star paints the truck", (expect) => {
                let state = new GameState();
                expect.that(state.truckColor()).is(state.tier().color);
                state.prestigeLevel = 1;
                expect.that(state.truckColor()).is(<u32>0xFFFACC15);
                state.prestigeLevel = 2;
                expect.that(state.truckColor()).is(<u32>0xFF22D3EE);
                state.prestigeLevel = 9;
                expect.that(state.truckColor()).is(<u32>0xFFF472B6);
            });
            test("the victory screen's buttons can be hit on a desktop and a phone", (expect) => {
                let hud = new Hud();
                let sizes: f64[] = [960, 640, 375, 667, 640, 320];
                for (let i = 0; i < sizes.length; i += 2) {
                    let width = sizes[i];
                    let height = sizes[i + 1];
                    let prestige = 0;
                    let keep = 0;
                    for (let y: f64 = 0; y < height; y++) {
                        let hit = hud.victoryButton(width / 2, y, width, height);
                        if (hit == PRESTIGE) { prestige++; }
                        if (hit == KEEP_ROAMING) { keep++; }
                    }
                    expect.that(prestige).greaterThan(24);
                    expect.that(keep).greaterThan(18);
                    expect.that(hud.victoryButton(2, height / 2, width, height)).is(NO_BUTTON);
                }
            });
        });
    }
}
