import { Tests } from "rive/test";
import { BRONZE, GOLD_MEDAL, NO_MEDAL, PLAYED, REALM, SILVER, WEB } from "../game/balance";
import { near } from "./helpers";
import { GameState } from "../game/state";
import { readSave, writeSave } from "../game/save";
import { SFX_LAUNCH, Sim, clock } from "../game/sim";
import { ROCKET_PAD_X, ROCKET_PAD_Y } from "../game/config";

function site(cash: f64): Sim {
    let sim = new Sim(REALM);
    sim.state.unlockedZones = 4;
    sim.state.cash = cash;
    sim.restore();
    sim.world.wrecks = [];
    sim.world.crates = [];
    for (let i = 0; i < sim.rivals.length; i++) { sim.rivals[i].stun = 1000000; }
    sim.truck.x = ROCKET_PAD_X;
    sim.truck.y = ROCKET_PAD_Y;
    return sim;
}

function idle(sim: Sim, steps: i32): void {
    for (let i = 0; i < steps; i++) { sim.step(0, 0, false); }
}

export class RealmTests extends Tests {
    override run(): void {
        group("realm balance", () => {
            test("the game plays the Realm numbers, a plain state the web's", (expect) => {
                expect.that(PLAYED == REALM).is(true);
                expect.that(new GameState().balance == WEB).is(true);
                expect.that(new Sim(REALM).state.balance == REALM).is(true);
            });
            test("gates, drones and rocket take their prices from the chosen set", (expect) => {
                let state = new GameState(REALM);
                state.totalEarned = REALM.gateEarnings[1];
                expect.that(state.advanceGate(<i32>REALM.gateCrushes[1] - 1)).is(false);
                expect.that(state.advanceGate(1)).is(true);
                state.cash = REALM.droneCosts[0];
                expect.that(state.tryBuyDrone()).is(true);
                expect.that(state.cash).is(0);
                expect.that(state.rocketCost()).is(REALM.rocketCosts[0]);
            });
            test("each upgrade level costs more by the set's own growth", (expect) => {
                let state = new GameState(REALM);
                state.levels[0] = 3;
                expect.that(state.upgradeCost(0)).is(Math.round(35 * REALM.upgradeGrowth * REALM.upgradeGrowth));
                expect.that(REALM.upgradeGrowth).greaterThan(WEB.upgradeGrowth);
            });
            test("each zone sells upgrades up to the set's own limit", (expect) => {
                let state = new GameState(REALM);
                expect.that(state.upgradeCap()).is(REALM.upgradeCaps[0]);
                state.unlockedZones = 4;
                expect.that(state.upgradeCap()).is(12);
                expect.that(REALM.upgradeCaps[0]).greaterThan(WEB.upgradeCaps[0]);
            });
            test("a new run keeps the balance", (expect) => {
                let sim = site(0);
                sim.prestige();
                expect.that(sim.state.balance == REALM).is(true);
            });
        });
        group("run record", () => {
            test("counts seconds until the rocket is paid for", (expect) => {
                let sim = site(0);
                idle(sim, 120);
                near(expect, sim.state.runSeconds, 2);
                sim.state.rocketStage = 3;
                idle(sim, 60);
                near(expect, sim.state.runSeconds, 2);
            });
            test("remembers the best single delivery", (expect) => {
                let state = new GameState(REALM);
                state.noteHaul(500);
                state.noteHaul(120);
                expect.that(state.biggestHaul).is(500);
            });
            test("starts over with a new run", (expect) => {
                let state = new GameState(REALM);
                state.runSeconds = 700;
                state.noteHaul(500);
                state.prestige();
                expect.that(state.runSeconds).is(0);
                expect.that(state.biggestHaul).is(0);
            });
            test("is part of the save", (expect) => {
                let state = new GameState(REALM);
                state.runSeconds = 700.4;
                state.noteHaul(500);
                let copy = new GameState(REALM);
                readSave(copy, writeSave(state));
                expect.that(copy.runSeconds).is(700);
                expect.that(copy.biggestHaul).is(500);
            });
            test("reads as minutes and seconds", (expect) => {
                expect.that(clock(0)).is("0:00");
                expect.that(clock(65.9)).is("1:05");
                expect.that(clock(754)).is("12:34");
            });
            test("earns a medal by run time, and none where there are no medals", (expect) => {
                expect.that(REALM.medal(REALM.medalSeconds[0])).is(GOLD_MEDAL);
                expect.that(REALM.medal(REALM.medalSeconds[0] + 1)).is(SILVER);
                expect.that(REALM.medal(REALM.medalSeconds[1] + 1)).is(BRONZE);
                expect.that(WEB.medal(10)).is(NO_MEDAL);
            });
        });
        group("launch", () => {
            test("plays before the results, which stay as they were at the launch", (expect) => {
                let sim = site(REALM.rocketCosts[2]);
                sim.state.rocketStage = 2;
                sim.state.wrecksCrushed = 400;
                sim.state.noteHaul(9000);
                idle(sim, 1);
                expect.that(sim.launching()).is(true);
                expect.that(sim.sounds.includes(SFX_LAUNCH)).is(true);
                expect.that(sim.victory).is(false);
                idle(sim, 330);
                expect.that(sim.launching()).is(false);
                expect.that(sim.victory).is(true);
                sim.state.wrecksCrushed = 450;
                let result = sim.result();
                expect.that(result.wrecks).is(400);
                expect.that(result.haul).is(9000);
            });
            test("the truck holds still while it plays", (expect) => {
                let sim = site(REALM.rocketCosts[2]);
                sim.state.rocketStage = 2;
                sim.step(0, 0, false);
                for (let i = 0; i < 100; i++) { sim.step(1, 0, true); }
                near(expect, sim.truck.x, ROCKET_PAD_X);
            });
            test("a press skips it once it has been seen for a moment", (expect) => {
                let sim = site(REALM.rocketCosts[2]);
                sim.state.rocketStage = 2;
                sim.step(0, 0, false);
                sim.skipLaunch();
                expect.that(sim.victory).is(false);
                idle(sim, 120);
                sim.skipLaunch();
                expect.that(sim.victory).is(true);
                expect.that(sim.launching()).is(false);
            });
            test("results of a loaded, finished run come from the save", (expect) => {
                let sim = site(0);
                sim.state.rocketStage = 3;
                sim.state.runSeconds = 800;
                expect.that(sim.result().seconds).is(800);
            });
            test("a new run forgets the last results", (expect) => {
                let sim = site(REALM.rocketCosts[2]);
                sim.state.rocketStage = 2;
                idle(sim, 330);
                sim.prestige();
                expect.that(sim.result().earned).is(0);
                expect.that(sim.victory).is(false);
            });
        });
        group("goal", () => {
            test("six steps lead from the first gate to the launch", (expect) => {
                let state = new GameState(REALM);
                expect.that(state.goalSteps()).is(0);
                state.unlockedZones = 4;
                expect.that(state.goalSteps()).is(3);
                state.rocketStage = 3;
                expect.that(state.goalSteps()).is(6);
            });
        });
    }
}
