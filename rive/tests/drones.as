import { Expect, Tests } from "rive/test";
import { near } from "./helpers";
import { DRONES, DRONE_PRICES } from "./golden";
import { Wreck } from "../game/chain";
import { createDrones } from "../game/drones";
import { GameState } from "../game/state";
import { SFX_UNLOCK, Sim } from "../game/sim";

/// Two open zones without wrecks, rivals parked and the truck out of the way.
function quietGame(drones: i32): Sim {
    let sim = new Sim();
    sim.state.unlockedZones = 2;
    sim.state.helperDrones = drones;
    sim.restore();
    sim.world.wrecks = [];
    for (let i = 0; i < sim.rivals.length; i++) { sim.rivals[i].stun = 1000000; }
    sim.truck.x = 60;
    sim.truck.y = 1140;
    return sim;
}

function lay(sim: Sim, x: f64, y: f64): Wreck {
    let wreck = new Wreck(9000 + sim.world.wrecks.length, 0, x, y, 0);
    sim.world.wrecks.push(wreck);
    return wreck;
}

/// Lets the wrecks that were crushed stay away.
function stepWithoutRespawns(sim: Sim): void {
    sim.step(0, 0, false);
    sim.world.pending.length = 0;
}

@editTime
function saw(expect: Expect, sim: Sim, text: string): void {
    let found = false;
    for (let i = 0; i < sim.feedbacks.length; i++) { if (sim.feedbacks[i].text == text) { found = true; } }
    expect.that(found).is(true);
}

export class DroneTests extends Tests {
    override run(): void {
        group("helper drones", () => {
            test("two drones clear a yard as in the web game", (expect) => {
                let sim = quietGame(2);
                for (let i = 0; i < 4; i++) { sim.state.levels[i] = 2; }
                lay(sim, 300, 300);
                lay(sim, 900, 300);
                lay(sim, 1500, 900);
                lay(sim, 700, 1000);
                for (let i = 0; i < 1080; i++) {
                    stepWithoutRespawns(sim);
                    if (i % 60 != 59) { continue; }
                    let at = i / 60 * 7;
                    near(expect, sim.drones[0].x, DRONES[at]);
                    near(expect, sim.drones[0].y, DRONES[at + 1]);
                    near(expect, sim.drones[1].x, DRONES[at + 2]);
                    near(expect, sim.drones[1].y, DRONES[at + 3]);
                    expect.that(<f64>sim.world.wrecks.length).is(DRONES[at + 4]);
                    expect.that(sim.state.cash).is(DRONES[at + 5]);
                    near(expect, sim.state.zoneProgress, DRONES[at + 6]);
                }
                expect.that(sim.state.wrecksCrushed).is(4);
                expect.that(sim.state.totalEarned).is(76);
            });
            test("three can be bought, at the web game's prices", (expect) => {
                let state = new GameState();
                state.cash = 1000000;
                for (let i = 0; i < 3; i++) {
                    let before = state.cash;
                    expect.that(state.tryBuyDrone()).is(true);
                    expect.that(before - state.cash).is(DRONE_PRICES[i]);
                }
                expect.that(state.tryBuyDrone()).is(false);
                expect.that(state.helperDrones).is(3);
                let poor = new GameState();
                poor.cash = 7999;
                expect.that(poor.tryBuyDrone()).is(false);
                expect.that(poor.cash).is(7999);
            });
            test("the pad sells one per visit, once zone 2 is open", (expect) => {
                let sim = quietGame(0);
                sim.state.cash = 9000;
                sim.truck.x = 740;
                sim.truck.y = 590;
                sim.state.unlockedZones = 1;
                sim.step(0, 0, false);
                expect.that(sim.drones.length).is(0);
                sim.state.unlockedZones = 2;
                sim.step(0, 0, false);
                expect.that(sim.drones.length).is(1);
                expect.that(sim.state.cash).is(1000);
                expect.that(sim.sounds.includes(SFX_UNLOCK)).is(true);
                saw(expect, sim, "DRONE #1 DEPLOYED!");
            });
            test("the player's magnet takes a wreck from a drone", (expect) => {
                let sim = quietGame(1);
                let wreck = lay(sim, 800, 590);
                for (let i = 0; i < 10; i++) { sim.step(0, 0, false); }
                expect.that(sim.drones[0].carried == wreck).is(true);
                sim.truck.x = wreck.x + 40;
                sim.truck.y = wreck.y;
                sim.step(0, 0, false);
                expect.that(wreck.chained).is(true);
                expect.that(wreck.drone).is(false);
                expect.that(sim.drones[0].carried == null).is(true);
            });
            test("rivals leave a drone's wreck alone", (expect) => {
                let sim = quietGame(1);
                let wreck = lay(sim, 800, 590);
                for (let i = 0; i < 10; i++) { sim.step(0, 0, false); }
                sim.rivals[0].stun = 0;
                sim.rivals[0].x = wreck.x;
                sim.rivals[0].y = wreck.y + 30;
                sim.step(0, 0, false);
                expect.that(wreck.rival).is(false);
                expect.that(wreck.drone).is(true);
            });
            test("a wreck a drone brings in can open the gate", (expect) => {
                let sim = quietGame(1);
                sim.state.zoneProgress = 0.999;
                sim.state.totalEarned = 38000;
                lay(sim, 700, 590);
                for (let i = 0; i < 140; i++) { sim.step(0, 0, false); }
                expect.that(sim.state.unlockedZones).is(3);
                saw(expect, sim, "GATE OPEN: INDUSTRIAL DOCKS!");
            });
            test("two minutes with drones and rivals never lose or double a wreck", (expect) => {
                let sim = new Sim();
                sim.state.unlockedZones = 4;
                sim.state.helperDrones = 3;
                sim.restore();
                for (let i = 0; i < 7200; i++) {
                    let turn = <f64>i * 0.004;
                    sim.step(Math.cos(turn * 0.3), Math.sin(turn * 1.7), i % 200 < 60);
                }
                let regular = sim.world.pending.length;
                let flagged = 0;
                for (let i = 0; i < sim.world.wrecks.length; i++) {
                    let wreck = sim.world.wrecks[i];
                    if (!wreck.golden) { regular++; }
                    let holders = (wreck.chained ? 1 : 0) + (wreck.rival ? 1 : 0) + (wreck.drone ? 1 : 0);
                    expect.that(holders).lessThanOrEqual(1);
                    flagged += holders;
                }
                expect.that(regular).is(40);
                let held = sim.chained.length;
                for (let i = 0; i < sim.rivals.length; i++) { held += sim.rivals[i].carried.length; }
                for (let i = 0; i < sim.drones.length; i++) { if (sim.drones[i].carried != null) { held++; } }
                expect.that(flagged).is(held);
            });
            test("loaded drones start in a ring around their pad", (expect) => {
                let drones = createDrones(3);
                expect.that(drones.length).is(3);
                for (let i = 0; i < 3; i++) { near(expect, Math.hypot(drones[i].x - 740, drones[i].y - 590), 40); }
            });
        });
    }
}
