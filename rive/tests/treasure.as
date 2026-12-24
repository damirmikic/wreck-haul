import { Expect, Tests } from "rive/test";
import { CRATES } from "./golden";
import { Wreck } from "../game/chain";
import { CRATES_PER_ZONE, FIXED_DT } from "../game/config";
import { SFX_BUMP, SFX_UNLOCK, Sim } from "../game/sim";
import { Crate, World } from "../game/world";

function quietGame(zones: i32): Sim {
    let sim = new Sim();
    sim.state.unlockedZones = zones;
    sim.restore();
    sim.world.wrecks = [];
    sim.world.crates = [];
    for (let i = 0; i < sim.rivals.length; i++) { sim.rivals[i].stun = 1000000; }
    return sim;
}

function lay(sim: Sim, x: f64, y: f64, golden: bool): Wreck {
    let wreck = new Wreck(9000 + sim.world.wrecks.length, 0, x, y, 0);
    wreck.golden = golden;
    sim.world.wrecks.push(wreck);
    return wreck;
}

function findGolden(world: World): Wreck? {
    for (let i = 0; i < world.wrecks.length; i++) { if (world.wrecks[i].golden) { return world.wrecks[i]; } }
    return null;
}

@editTime
function saw(expect: Expect, sim: Sim, text: string): void {
    let found = false;
    for (let i = 0; i < sim.feedbacks.length; i++) { if (sim.feedbacks[i].text == text) { found = true; } }
    expect.that(found).is(true);
}

export class TreasureTests extends Tests {
    override run(): void {
        group("crates", () => {
            test("reach and pay match the web game", (expect) => {
                for (let row = 0; row < CRATES.length; row += 4) {
                    let sim = quietGame(4);
                    let towing = CRATES[row + 2] == 29 || CRATES[row + 2] == 30;
                    for (let key = 0; key < 4; key++) { sim.state.levels[key] = <i32>CRATES[row + 1]; }
                    sim.truck.x = towing ? 560 : 600;
                    sim.truck.y = 300;
                    if (towing) {
                        let wreck = lay(sim, 526, 300, false);
                        wreck.chained = true;
                        sim.chained.push(wreck);
                        sim.step(0, 0, false);
                        sim.world.crates.push(new Crate(0, wreck.x - CRATES[row + 2], wreck.y));
                    } else {
                        sim.world.crates.push(new Crate(<i32>CRATES[row], 600 + CRATES[row + 2], 300));
                    }
                    sim.step(0, 0, false);
                    expect.that(sim.state.cash).is(CRATES[row + 3]);
                    expect.that(sim.state.totalEarned).is(CRATES[row + 3]);
                    expect.that(sim.state.wrecksCrushed).is(0);
                    expect.that(sim.world.crates.length).is(CRATES[row + 3] > 0 ? 0 : 1);
                }
            });
            test("a smashed crate makes a sound and comes back in its zone", (expect) => {
                let sim = quietGame(2);
                sim.world.crates.push(new Crate(1, 1500, 300));
                sim.truck.x = 1500;
                sim.truck.y = 300;
                sim.step(0, 0, false);
                expect.that(sim.sounds.includes(SFX_BUMP)).is(true);
                saw(expect, sim, "+$28");
                for (let i = 0; i < 60 * 9; i++) { sim.world.update(1500, 300, 107, 1, FIXED_DT); }
                expect.that(sim.world.crates.length).is(0);
                for (let i = 0; i < 60 * 8; i++) { sim.world.update(1500, 300, 107, 1, FIXED_DT); }
                expect.that(sim.world.crates.length).is(1);
                expect.that(Math.floor(sim.world.crates[0].x / 1200)).is(1);
            });
            test("every open zone has six", (expect) => {
                expect.that(new World(3).crates.length).is(3 * CRATES_PER_ZONE);
            });
        });
        group("golden wrecks", () => {
            test("one appears after 18 seconds and leaves after 22", (expect) => {
                let sim = quietGame(1);
                sim.truck.x = 60;
                sim.truck.y = 60;
                for (let i = 0; i < 60 * 17; i++) { sim.step(0, 0, false); }
                expect.that(findGolden(sim.world) == null).is(true);
                for (let i = 0; i < 90; i++) { sim.step(0, 0, false); }
                let golden = findGolden(sim.world)!;
                expect.that(golden.value()).is(golden.type().value * 5);
                expect.that(sim.sounds.includes(SFX_UNLOCK)).is(true);
                saw(expect, sim, "GOLDEN WRECK SPOTTED! (5×)");
                for (let i = 0; i < 60 * 21; i++) { sim.step(0, 0, false); }
                expect.that(golden.gone).is(false);
                for (let i = 0; i < 60; i++) { sim.step(0, 0, false); }
                expect.that(golden.gone).is(true);
                expect.that(findGolden(sim.world) == null).is(true);
                expect.that(sim.world.pending.length).is(0);
            });
            test("it pays five times as much, stays while towed and brings no replacement", (expect) => {
                let sim = quietGame(1);
                let wreck = lay(sim, 300, 300, true);
                wreck.chained = true;
                sim.chained.push(wreck);
                sim.truck.x = 340;
                sim.truck.y = 300;
                for (let i = 0; i < 60 * 23; i++) { sim.step(0, 0, false); }
                expect.that(wreck.gone).is(false);
                sim.truck.x = 485;
                sim.truck.y = 600;
                sim.step(0, 0, false);
                expect.that(sim.state.cash).is(75);
                expect.that(sim.world.pending.length).is(0);
                saw(expect, sim, "GOLDEN JACKPOT!");
            });
            test("a rival or drone that holds one when it vanishes carries on without it", (expect) => {
                let sim = quietGame(2);
                sim.truck.x = 60;
                sim.truck.y = 1140;
                let wreck = lay(sim, 920, 300, true);
                wreck.secondsLeft = 0.5;
                sim.rivals[0].stun = 0;
                for (let i = 0; i < 10; i++) { sim.step(0, 0, false); }
                expect.that(sim.rivals[0].carried.length).is(1);
                for (let i = 0; i < 30; i++) { sim.step(0, 0, false); }
                expect.that(wreck.gone).is(true);
                expect.that(sim.rivals[0].carried.length).is(0);

                let drones = quietGame(2);
                drones.truck.x = 60;
                drones.truck.y = 1140;
                drones.state.helperDrones = 1;
                drones.restore();
                let prize = lay(drones, 790, 590, true);
                prize.secondsLeft = 0.5;
                for (let i = 0; i < 10; i++) { drones.step(0, 0, false); }
                expect.that(prize.drone).is(true);
                for (let i = 0; i < 30; i++) { drones.step(0, 0, false); }
                expect.that(drones.drones[0].carried == null).is(true);
                expect.that(drones.state.cash).is(0);
            });
        });
    }
}
