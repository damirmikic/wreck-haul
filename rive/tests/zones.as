import { WEB } from "../game/balance";
import { Expect, Tests } from "rive/test";
import { near } from "./helpers";
import { CHUTE_PAYOUTS, GATES, RIVAL_CHUTE, SPEED_STRIP, ZONE_CAPS, ZONE_RULES } from "./golden";
import { WRECK_TYPES, Wreck } from "../game/chain";
import { WRECKS_PER_ZONE, ZONE_SIZE } from "../game/config";
import { ENGINE, GameState } from "../game/state";
import { SFX_UNLOCK, Sim } from "../game/sim";
import { World, onSpeedStrip } from "../game/world";

/// A game with this many zones open and every rival parked.
function openGame(zones: i32): Sim {
    let sim = new Sim();
    sim.state.unlockedZones = zones;
    sim.restore();
    sim.world.crates = [];
    for (let i = 0; i < sim.rivals.length; i++) { sim.rivals[i].stun = 1000000; }
    return sim;
}

function tow(sim: Sim, kind: i32): Wreck {
    let wreck = new Wreck(9000 + sim.chained.length, kind, sim.truck.x, sim.truck.y, 0);
    wreck.chained = true;
    sim.world.wrecks.push(wreck);
    sim.chained.push(wreck);
    return wreck;
}

function place(sim: Sim, x: f64, y: f64): void {
    sim.truck.x = x;
    sim.truck.y = y;
}

@editTime
function counts(expect: Expect, world: World, zones: i32): void {
    let found: i32[] = [0, 0, 0, 0];
    for (let i = 0; i < world.wrecks.length; i++) {
        let wreck = world.wrecks[i];
        found[wreck.zone()] = found[wreck.zone()] + 1;
        expect.that(<i32>Math.floor(wreck.x / ZONE_SIZE)).is(wreck.zone());
    }
    for (let zone = 0; zone < 4; zone++) { expect.that(found[zone]).is(zone < zones ? WRECKS_PER_ZONE : 0); }
}

export class ZoneTests extends Tests {
    override run(): void {
        group("zones match the web game", () => {
            test("prices, goals and wrecks of all four", (expect) => {
                for (let zone = 0; zone < 4; zone++) {
                    let row = zone * 12;
                    expect.that(WEB.gateEarnings[zone]).is(ZONE_RULES[row]);
                    expect.that(WEB.gateCrushes[zone]).is(ZONE_RULES[row + 1]);
                    for (let i = 0; i < 2; i++) {
                        let type = WRECK_TYPES[zone * 2 + i];
                        let at = row + 2 + i * 5;
                        expect.that(type.weight).is(ZONE_RULES[at]);
                        expect.that(type.value).is(ZONE_RULES[at + 1]);
                        expect.that(type.width).is(ZONE_RULES[at + 2]);
                        expect.that(type.height).is(ZONE_RULES[at + 3]);
                        expect.that(type.spawnWeight).is(ZONE_RULES[at + 4]);
                    }
                }
            });
            test("upgrade limits rise with each zone", (expect) => {
                for (let zones = 1; zones <= 4; zones++) {
                    let state = new GameState();
                    state.unlockedZones = zones;
                    state.cash = 10000000;
                    let bought = 0;
                    while (state.tryUpgrade(ENGINE) && bought < 50) { bought++; }
                    expect.that(<f64>state.levels[ENGINE]).is(ZONE_CAPS[zones - 1]);
                }
            });
            test("when a gate opens and when it waits for cash", (expect) => {
                for (let row = 0; row < GATES.length; row += 6) {
                    let state = new GameState();
                    state.unlockedZones = <i32>GATES[row];
                    state.zoneProgress = GATES[row + 1];
                    state.totalEarned = GATES[row + 2];
                    let opened = state.advanceGate(<i32>GATES[row + 3]);
                    expect.that(opened).is(GATES[row + 4] > GATES[row]);
                    expect.that(<f64>state.unlockedZones).is(GATES[row + 4]);
                    near(expect, state.zoneProgress, GATES[row + 5]);
                }
            });
            test("where the highway speeds trucks up", (expect) => {
                for (let row = 0; row < SPEED_STRIP.length; row += 4) {
                    expect.that(onSpeedStrip(SPEED_STRIP[row], SPEED_STRIP[row + 1], <i32>SPEED_STRIP[row + 2])).is(SPEED_STRIP[row + 3] == 1);
                }
            });
            test("the dock chute pays only once zone 3 is open", (expect) => {
                for (let row = 0; row < CHUTE_PAYOUTS.length; row += 2) {
                    let sim = openGame(<i32>CHUTE_PAYOUTS[row]);
                    for (let key = 0; key < 4; key++) { sim.state.levels[key] = 3; }
                    tow(sim, 4);
                    tow(sim, 5);
                    place(sim, <i32>CHUTE_PAYOUTS[row] == 2 ? 2300 : 2545, 600);
                    sim.world.wrecks = sim.chained.slice();
                    sim.step(0, 0, false);
                    expect.that(sim.state.cash).is(CHUTE_PAYOUTS[row + 1]);
                }
            });
            test("a full rival uses the nearer drop-off", (expect) => {
                let sim = new Sim();
                sim.state.unlockedZones = 3;
                sim.restore();
                sim.world.wrecks = [];
                place(sim, 60, 1140);
                let rival = sim.rivals[0];
                rival.x = 2000;
                rival.y = 300;
                for (let i = 0; i < 3; i++) {
                    let wreck = new Wreck(i + 1, 0, 60 + 30 * <f64>i, 60, 0);
                    wreck.rival = true;
                    rival.carried.push(wreck);
                    sim.world.wrecks.push(wreck);
                }
                for (let i = 0; i < 60; i++) { sim.step(0, 0, false); }
                near(expect, rival.x, RIVAL_CHUTE[0]);
                near(expect, rival.y, RIVAL_CHUTE[1]);
            });
        });
        group("zones in the game", () => {
            test("each open zone has ten of its own wrecks", (expect) => {
                for (let zones = 1; zones <= 4; zones++) { counts(expect, openGame(zones).world, zones); }
            });
            test("the crush that fills the gauge opens the gate, fills the zone and brings a rival", (expect) => {
                let sim = openGame(1);
                sim.state.zoneProgress = 0.995;
                sim.state.totalEarned = 3000;
                tow(sim, 0);
                place(sim, 485, 600);
                sim.step(0, 0, false);
                expect.that(sim.state.unlockedZones).is(2);
                expect.that(sim.state.zoneProgress).is(0);
                expect.that(sim.sounds.includes(SFX_UNLOCK)).is(true);
                sim.step(0, 0, false);
                expect.that(sim.rivals.length).is(2);
                let highway = 0;
                for (let i = 0; i < sim.world.wrecks.length; i++) { if (sim.world.wrecks[i].zone() == 1) { highway++; } }
                expect.that(highway).is(WRECKS_PER_ZONE);
            });
            test("the truck stops at a closed gate and passes an open one", (expect) => {
                let closed = openGame(1);
                let open = openGame(2);
                closed.world.wrecks = [];
                open.world.wrecks = [];
                place(closed, 1100, 300);
                place(open, 1100, 300);
                for (let i = 0; i < 120; i++) { closed.step(1, 0, false); open.step(1, 0, false); }
                expect.that(closed.truck.x).is(1164);
                expect.that(open.truck.x).greaterThan(1300);
            });
            test("a truck is faster on the highway strip", (expect) => {
                let road = openGame(2);
                let sand = openGame(2);
                road.world.wrecks = [];
                sand.world.wrecks = [];
                place(road, 1300, 600);
                place(sand, 1300, 300);
                for (let i = 0; i < 120; i++) { road.step(1, 0, false); sand.step(1, 0, false); }
                near(expect, road.truck.vx / sand.truck.vx, 1.35, 0.01);
            });
        });
    }
}
