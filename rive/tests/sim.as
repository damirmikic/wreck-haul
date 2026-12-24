import { Tests } from "rive/test";
import { near } from "./helpers";
import { PAYOUTS } from "./golden";
import { FIXED_DT, WRECKS_PER_ZONE } from "../game/config";
import { ENGINE } from "../game/state";
import { Wreck } from "../game/chain";
import { SFX_CRUSH, SFX_LOCK, SFX_NITRO, SFX_UPGRADE, Sim } from "../game/sim";

/// Keeps the rival out of a test that is not about it.
function parkRival(sim: Sim): void { sim.rivals[0].stun = 1000000; }

/// A yard with no wrecks in it, so only what a test adds can be towed.
function emptyYard(): Sim {
    let sim = new Sim();
    sim.world.wrecks = [];
    sim.world.crates = [];
    parkRival(sim);
    return sim;
}

function idle(sim: Sim, steps: i32): void {
    for (let i = 0; i < steps; i++) { sim.step(0, 0, false); }
}

/// Steers for a point like a player holding a direction; false if it never gets there.
function driveTo(sim: Sim, x: f64, y: f64, within: f64 = 12): bool {
    for (let i = 0; i < 1200; i++) {
        let dx = x - sim.truck.x;
        let dy = y - sim.truck.y;
        let dist = Math.hypot(dx, dy);
        if (dist <= within) { return true; }
        sim.step(dx / dist, dy / dist, false);
    }
    return false;
}

function heard(sim: Sim, sound: i32): bool { return sim.sounds.includes(sound); }

export class SimTests extends Tests {
    override run(): void {
        group("crusher", () => {
            test("pays what the web game pays for each haul", (expect) => {
                for (let row = 0; row < PAYOUTS.length; row += 3) {
                    let sim = emptyYard();
                    sim.state.levels[3] = <i32>PAYOUTS[row];
                    sim.state.levels[1] = <i32>PAYOUTS[row];
                    let count = <i32>PAYOUTS[row + 1];
                    for (let i = 0; i < count; i++) {
                        let wreck = new Wreck(900 + i, i % 2, 485, 600, 0);
                        wreck.chained = true;
                        sim.world.wrecks.push(wreck);
                    }
                    sim.truck.x = 485;
                    sim.truck.y = 600;
                    sim.step(0, 0, false);
                    expect.that(sim.state.cash).is(PAYOUTS[row + 2]);
                }
            });
            test("does not pay for wrecks caught while already parked inside", (expect) => {
                let sim = emptyYard();
                sim.truck.x = 485;
                sim.truck.y = 600;
                sim.step(0, 0, false);
                sim.world.wrecks.push(new Wreck(900, 0, 485, 600, 0));
                idle(sim, 30);
                expect.that(sim.chained.length).is(1);
                expect.that(sim.state.cash).is(0);
            });
        });
        group("full loop", () => {
            test("tow a wreck, crush it, cash goes up and a new wreck arrives", (expect) => {
                let sim = new Sim();
                parkRival(sim);
                // Smashing one on the way would pay.
                sim.world.crates = [];
                expect.that(sim.world.wrecks.length).is(WRECKS_PER_ZONE);
                // Up and to the right, so the way there never crosses the crusher.
                let target = sim.world.wrecks[0];
                target.x = 900;
                target.y = 300;
                expect.that(driveTo(sim, target.x, target.y, 60)).is(true);
                expect.that(sim.chained.length).greaterThan(0);
                expect.that(heard(sim, SFX_LOCK)).is(true);
                expect.that(sim.state.cash).is(0);
                expect.that(driveTo(sim, 485, 600)).is(true);
                expect.that(sim.state.cash).greaterThanOrEqual(15);
                expect.that(sim.state.wrecksCrushed).greaterThan(0);
                expect.that(heard(sim, SFX_CRUSH)).is(true);
                expect.that(sim.world.wrecks.length).lessThan(WRECKS_PER_ZONE);
                idle(sim, 60 * 5);
                expect.that(sim.world.wrecks.length).is(WRECKS_PER_ZONE);
            });
            test("wrecks never appear next to the truck or the crusher", (expect) => {
                let sim = emptyYard();
                sim.truck.x = 200;
                sim.truck.y = 200;
                for (let i = 0; i < 200; i++) { sim.world.queueRespawn(); }
                for (let i = 0; i < 60 * 5; i++) { sim.world.update(200, 200, 107, 0, FIXED_DT); }
                expect.that(sim.world.wrecks.length).is(200);
                for (let i = 0; i < 200; i++) {
                    let wreck = sim.world.wrecks[i];
                    expect.that(Math.hypot(wreck.x - 200, wreck.y - 200)).greaterThanOrEqual(197);
                    expect.that(Math.hypot(wreck.x - 485, wreck.y - 600)).greaterThanOrEqual(260);
                }
            });
        });
        group("upgrade pads", () => {
            test("driving over the engine pad buys one level, then waits", (expect) => {
                let sim = emptyYard();
                sim.state.cash = 500;
                sim.truck.x = 660;
                sim.truck.y = 740;
                sim.step(0, 0, false);
                expect.that(sim.state.levels[ENGINE]).is(2);
                expect.that(sim.state.cash).is(470);
                expect.that(heard(sim, SFX_UPGRADE)).is(true);
                idle(sim, 30);
                expect.that(sim.state.levels[ENGINE]).is(2);
                idle(sim, 10);
                expect.that(sim.state.levels[ENGINE]).is(3);
            });
        });
        group("nitro", () => {
            test("drains while driving and speeds the truck up", (expect) => {
                let plain = emptyYard();
                let boosted = emptyYard();
                for (let i = 0; i < 60; i++) { plain.step(1, 0, false); boosted.step(1, 0, true); }
                expect.that(boosted.truck.x).greaterThan(plain.truck.x);
                near(expect, boosted.nitro, 1 - 0.36);
                expect.that(heard(boosted, SFX_NITRO)).is(true);
            });
            test("is not spent standing still, and refills", (expect) => {
                let sim = emptyYard();
                sim.nitro = 0.5;
                for (let i = 0; i < 60; i++) { sim.step(0, 0, true); }
                near(expect, sim.nitro, 0.56);
            });
        });
    }
}
