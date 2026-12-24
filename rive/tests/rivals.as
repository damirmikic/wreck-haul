import { Expect, Tests } from "rive/test";
import { near } from "./helpers";
import { ADDON_EFFECTS, RIVAL_GOLD, RIVAL_HARVEST, RIVAL_RAMS, RIVAL_SPAWNS, RIVAL_STEAL } from "./golden";
import { Wreck, collectWrecks } from "../game/chain";
import { Rival, RivalEvents, syncRivals, updateRivals } from "../game/rivals";
import { SFX_BUMP, SFX_CRASH, SFX_RAM_LOST, SFX_RAM_WON, Sim } from "../game/sim";
import { GameState } from "../game/state";
import { Truck } from "../game/truck";
import { World } from "../game/world";

const DT: f64 = 1.0 / 60.0;

// Outcomes, numbered as in tools/golden-source.ts.
const CRUSHED: f64 = 1;
const STUNNED: f64 = 2;
const HIT_PLAYER: f64 = 3;
const BUMP: f64 = 4;
const STOLE: f64 = 5;

class Log extends RivalEvents {
    events: f64[] = [];
    override rivalCrushed(rival: Rival, x: f64, y: f64, colors: u32[]): void { this.events.push(CRUSHED); }
    override rivalStunned(rival: Rival, dropped: i32, x: f64, y: f64): void { this.events.push(STUNNED); }
    override playerStunned(rival: Rival, x: f64, y: f64): void { this.events.push(HIT_PLAYER); }
    override bumped(x: f64, y: f64): void { this.events.push(BUMP); }
    override loadStolen(rival: Rival, wreck: Wreck): void { this.events.push(STOLE); }
}

/// The same starting points as `rig` in tools/golden-source.ts.
class Rig {
    state: GameState = new GameState();
    world: World = new World();
    rivals: Rival[] = [];
    chain: Wreck[] = [];
    log: Log = new Log();
    constructor(public truck: Truck) {
        this.world.wrecks = [];
        syncRivals(this.rivals, 1);
    }
    add(x: f64, y: f64, chained: bool): Wreck {
        let wreck = new Wreck(this.world.wrecks.length + 1, 0, x, y, 0);
        wreck.chained = chained;
        this.world.wrecks.push(wreck);
        if (chained) { this.chain.push(wreck); }
        return wreck;
    }
    step(boosting: bool = false, invulnerable: f64 = 0): void {
        updateRivals(this.rivals, this.truck, this.chain, this.world, this.state, boosting, invulnerable, DT, this.log);
    }
}

/// A game whose yard is empty and whose rival waits at a given place.
function meet(x: f64, y: f64): Sim {
    let sim = new Sim();
    sim.world.wrecks = [];
    sim.rivals[0].x = x;
    sim.rivals[0].y = y;
    return sim;
}

@editTime
function hasText(expect: Expect, sim: Sim, text: string): void {
    let found = false;
    for (let i = 0; i < sim.feedbacks.length; i++) { found = found || sim.feedbacks[i].text == text; }
    expect.that(found).is(true);
}

export class RivalTests extends Tests {
    override run(): void {
        group("rivals match the web game", () => {
            test("how many there are and where they start", (expect) => {
                let row = 0;
                for (let zones = 1; zones <= 4; zones++) {
                    let rivals: Rival[] = [];
                    syncRivals(rivals, zones);
                    for (let i = 0; i < rivals.length; i++) {
                        expect.that(<f64>zones).is(RIVAL_SPAWNS[row]);
                        expect.that(<f64>rivals.length).is(RIVAL_SPAWNS[row + 1]);
                        expect.that(rivals[i].x).is(RIVAL_SPAWNS[row + 2]);
                        expect.that(rivals[i].y).is(RIVAL_SPAWNS[row + 3]);
                        expect.that(<f64>rivals[i].capacity).is(RIVAL_SPAWNS[row + 4]);
                        row += 5;
                    }
                }
                expect.that(row).is(RIVAL_SPAWNS.length);
            });
            test("20 seconds of catching wrecks and hauling them to the crusher", (expect) => {
                let rig = new Rig(new Truck(60, 1140));
                rig.add(300, 300, false);
                rig.add(820, 200, false);
                rig.add(1050, 700, false);
                rig.add(700, 1000, false);
                rig.add(250, 900, false);
                let at = 0;
                for (let i = 0; i < 1200; i++) {
                    rig.step();
                    if (i % 60 != 59) { continue; }
                    let rival = rig.rivals[0];
                    near(expect, rival.x, RIVAL_HARVEST[at]);
                    near(expect, rival.y, RIVAL_HARVEST[at + 1]);
                    near(expect, rival.angle, RIVAL_HARVEST[at + 2]);
                    expect.that(<f64>rival.carried.length).is(RIVAL_HARVEST[at + 3]);
                    expect.that(<f64>rig.world.wrecks.length).is(RIVAL_HARVEST[at + 4]);
                    near(expect, rig.world.wrecks[0].x, RIVAL_HARVEST[at + 5]);
                    near(expect, rig.world.wrecks[0].y, RIVAL_HARVEST[at + 6]);
                    at += 7;
                }
                expect.that(rig.log.events.length).is(1);
                expect.that(rig.log.events[0]).is(CRUSHED);
                expect.that(rig.world.pending.length).is(3);
            });
            test("chasing the player's load and taking the last wreck", (expect) => {
                let rig = new Rig(new Truck(600, 300));
                rig.add(640, 300, true);
                rig.add(674, 300, true);
                let at = 0;
                for (let i = 0; i < 90; i++) {
                    rig.step();
                    if (i % 10 != 9) { continue; }
                    let rival = rig.rivals[0];
                    near(expect, rival.x, RIVAL_STEAL[at]);
                    near(expect, rival.y, RIVAL_STEAL[at + 1]);
                    expect.that(rival.hunting ? 1.0 : 0.0).is(RIVAL_STEAL[at + 2]);
                    expect.that(<f64>rig.chain.length).is(RIVAL_STEAL[at + 3]);
                    expect.that(<f64>rival.carried.length).is(RIVAL_STEAL[at + 4]);
                    at += 5;
                }
                expect.that(rig.log.events.includes(STOLE)).is(true);
            });
            test("a golden wreck is worth a detour, and at once a trip to the crusher", (expect) => {
                let rig = new Rig(new Truck(60, 1140));
                rig.add(820, 260, false);
                rig.add(500, 260, false).golden = true;
                rig.add(1000, 900, false);
                let at = 0;
                for (let i = 0; i < 480; i++) {
                    rig.step();
                    if (i % 60 != 59) { continue; }
                    near(expect, rig.rivals[0].x, RIVAL_GOLD[at]);
                    near(expect, rig.rivals[0].y, RIVAL_GOLD[at + 1]);
                    expect.that(<f64>rig.rivals[0].carried.length).is(RIVAL_GOLD[at + 2]);
                    expect.that(<f64>rig.world.wrecks.length).is(RIVAL_GOLD[at + 3]);
                    at += 4;
                }
                let lure = new Rig(new Truck(300, 300));
                lure.add(340, 300, true).golden = true;
                lure.step();
                expect.that(lure.rivals[0].hunting ? 1.0 : 0.0).is(RIVAL_GOLD[at]);
                near(expect, lure.rivals[0].vx, RIVAL_GOLD[at + 1]);
                near(expect, lure.rivals[0].vy, RIVAL_GOLD[at + 2]);
            });
            test("who wins each kind of collision, and how both bounce", (expect) => {
                for (let row = 0; row < RIVAL_RAMS.length; row += 15) {
                    let rig = new Rig(new Truck(600, 300));
                    let rival = rig.rivals[0];
                    for (let i = 0; i < 2; i++) {
                        let wreck = rig.add(60, 60 + 30 * <f64>i, false);
                        wreck.rival = true;
                        rival.carried.push(wreck);
                    }
                    rig.truck.vx = RIVAL_RAMS[row];
                    rival.x = 640;
                    rival.y = 310;
                    rival.vx = RIVAL_RAMS[row + 1];
                    rig.step(RIVAL_RAMS[row + 2] == 1, RIVAL_RAMS[row + 3]);
                    expect.that(rig.log.events[0]).is(RIVAL_RAMS[row + 4]);
                    let got: f64[] = [rig.truck.x, rig.truck.y, rig.truck.vx, rig.truck.vy,
                        rival.x, rival.y, rival.vx, rival.vy, rival.stun, <f64>rival.carried.length];
                    for (let i = 0; i < got.length; i++) { near(expect, got[i], RIVAL_RAMS[row + 5 + i]); }
                }
            });
            test("what each addon level will change", (expect) => {
                for (let level = 0; level <= 3; level++) {
                    let state = new GameState();
                    for (let addon = 0; addon < 4; addon++) { state.addons[addon] = level; }
                    near(expect, state.playerStunSeconds(), ADDON_EFFECTS[level * 5]);
                    near(expect, state.rivalStunSeconds(), ADDON_EFFECTS[level * 5 + 1]);
                    near(expect, state.ramPower(false), ADDON_EFFECTS[level * 5 + 2]);
                    near(expect, state.ramPower(true), ADDON_EFFECTS[level * 5 + 3]);
                    near(expect, state.winchDrag(), ADDON_EFFECTS[level * 5 + 4]);
                }
            });
        });
        group("rivals in the game", () => {
            test("one rival is there from the start", (expect) => {
                expect.that(new Sim().rivals.length).is(1);
            });
            test("the magnet leaves a rival's load alone until it is dropped", (expect) => {
                let wreck = new Wreck(1, 0, 620, 300, 0);
                wreck.rival = true;
                expect.that(collectWrecks(new Truck(600, 300), [wreck], 100, 2).length).is(0);
                wreck.rival = false;
                expect.that(collectWrecks(new Truck(600, 300), [wreck], 100, 2).length).is(1);
            });
            test("ramming a loaded rival frees its load for the player", (expect) => {
                let sim = meet(640, 600);
                let wreck = new Wreck(1, 0, 700, 600, 0);
                wreck.rival = true;
                sim.world.wrecks.push(wreck);
                sim.rivals[0].carried.push(wreck);
                sim.truck.vx = 240;
                sim.step(1, 0, false);
                expect.that(sim.rivals[0].stun).greaterThan(1.9);
                expect.that(sim.sounds.includes(SFX_RAM_WON)).is(true);
                hasText(expect, sim, "SMASHED RUSTY RICK! STOLE 1!");
                for (let i = 0; i < 10; i++) { sim.step(1, 0, false); }
                expect.that(sim.chained.length).is(1);
                expect.that(sim.chained[0]).is(wreck);
            });
            test("being rammed stuns the player, who then cannot be hit again at once", (expect) => {
                let sim = meet(640, 600);
                sim.rivals[0].vx = -200;
                sim.step(0, 0, false);
                near(expect, sim.stun, 1.4);
                near(expect, sim.invulnerable, 2.5);
                expect.that(sim.sounds.includes(SFX_RAM_LOST)).is(true);
                hasText(expect, sim, "STUNNED BY RUSTY RICK!");
                // Steering does nothing until the stun wears off; hit-stop holds the first frames.
                for (let i = 0; i < 60; i++) { sim.step(1, 0, true); }
                expect.that(sim.boosting).is(false);
                expect.that(sim.truck.vx).lessThan(1);
                for (let i = 0; i < 40; i++) { sim.step(1, 0, false); }
                expect.that(sim.truck.vx).greaterThan(50);
            });
            test("a hard hit freezes the game for three steps", (expect) => {
                let sim = meet(640, 600);
                sim.rivals[0].vx = -200;
                sim.step(0, 0, false);
                let x = sim.truck.x;
                for (let i = 0; i < 3; i++) { sim.step(0, 0, false); }
                expect.that(sim.truck.x).is(x);
                sim.step(0, 0, false);
                expect.that(sim.truck.x).lessThan(x);
            });
            test("bumping gently makes one sound, not one every step", (expect) => {
                let sim = meet(640, 600);
                for (let i = 0; i < 5; i++) {
                    sim.rivals[0].x = sim.truck.x + 40;
                    sim.rivals[0].vx = 0;
                    sim.truck.vx = 0;
                    sim.step(0, 0, false);
                }
                let bumps = 0;
                for (let i = 0; i < sim.sounds.length; i++) { if (sim.sounds[i] == SFX_BUMP) { bumps++; } }
                expect.that(bumps).is(1);
            });
            test("a theft leaves the chain one shorter and says who did it", (expect) => {
                let sim = meet(520, 600);
                for (let i = 0; i < 2; i++) {
                    let wreck = new Wreck(i + 1, 0, 566 - 34 * <f64>i, 600, 0);
                    wreck.chained = true;
                    sim.world.wrecks.push(wreck);
                }
                sim.step(0, 0, false);
                expect.that(sim.chained.length).is(1);
                expect.that(sim.rivals[0].carried.length).is(1);
                expect.that(sim.sounds.includes(SFX_CRASH)).is(true);
                hasText(expect, sim, "RUSTY RICK SNATCHED YOUR TAIL!");
            });
            test("five minutes of play never lose or double a wreck", (expect) => {
                let sim = new Sim();
                for (let i = 0; i < 18000; i++) {
                    let turn = <f64>i * 0.004;
                    sim.step(Math.cos(turn), Math.sin(turn * 1.7), i % 200 < 60);
                }
                let regular = sim.world.pending.length;
                for (let i = 0; i < sim.world.wrecks.length; i++) { if (!sim.world.wrecks[i].golden) { regular++; } }
                expect.that(regular).is(10);
                let held = sim.chained.length + sim.rivals[0].carried.length;
                let flagged = 0;
                for (let i = 0; i < sim.world.wrecks.length; i++) {
                    let wreck = sim.world.wrecks[i];
                    expect.that(wreck.chained && wreck.rival).is(false);
                    if (wreck.chained || wreck.rival) { flagged++; }
                }
                expect.that(flagged).is(held);
            });
        });
    }
}
