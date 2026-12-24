import { Tests } from "rive/test";
import { near } from "./helpers";
import { ACCEL, CAPACITY, COSTS, CRUSHER_MULT, MAGNET, MAX_SPEED } from "./golden";
import { CHAIN, CRUSHER, ENGINE, GameState, MAGNET as MAGNET_KEY } from "../game/state";

const TIER_CRUSHES: f64[] = [0, 20, 60, 130];

function stateAt(level: i32, crushed: f64 = 0): GameState {
    let state = new GameState();
    for (let key = 0; key < 4; key++) { state.levels[key] = level; }
    state.wrecksCrushed = crushed;
    return state;
}

export class EconomyTests extends Tests {
    override run(): void {
        group("economy matches the web game", () => {
            test("upgrade costs", (expect) => {
                let keys: i32[] = [ENGINE, MAGNET_KEY, CHAIN, CRUSHER];
                for (let k = 0; k < 4; k++) {
                    for (let level = 1; level <= 12; level++) {
                        expect.that(stateAt(level).upgradeCost(keys[k])).is(COSTS[k * 12 + level - 1]);
                    }
                }
            });
            test("speed for every truck and engine level", (expect) => {
                for (let tier = 0; tier < 4; tier++) {
                    for (let level = 1; level <= 12; level++) {
                        near(expect, stateAt(level, TIER_CRUSHES[tier]).maxSpeed(), MAX_SPEED[tier * 12 + level - 1]);
                    }
                }
            });
            test("tow capacity for every truck and chain level", (expect) => {
                for (let tier = 0; tier < 4; tier++) {
                    for (let level = 1; level <= 12; level++) {
                        expect.that(<f64>stateAt(level, TIER_CRUSHES[tier]).towCapacity()).is(CAPACITY[tier * 12 + level - 1]);
                    }
                }
            });
            test("acceleration, magnet reach and crusher multiplier", (expect) => {
                for (let level = 1; level <= 12; level++) {
                    near(expect, stateAt(level).accel(), ACCEL[level - 1]);
                    near(expect, stateAt(level).magnetRadius(), MAGNET[level - 1]);
                    near(expect, stateAt(level).crusherMultiplier(), CRUSHER_MULT[level - 1]);
                }
            });
        });
        group("buying upgrades", () => {
            test("takes the cost and raises the level", (expect) => {
                let state = new GameState();
                state.cash = 100;
                expect.that(state.tryUpgrade(ENGINE)).is(true);
                expect.that(state.cash).is(70);
                expect.that(state.levels[ENGINE]).is(2);
            });
            test("is refused one dollar short", (expect) => {
                let state = new GameState();
                state.cash = 29;
                expect.that(state.tryUpgrade(ENGINE)).is(false);
                expect.that(state.cash).is(29);
                expect.that(state.levels[ENGINE]).is(1);
            });
            test("stops at the first zone's cap", (expect) => {
                let state = stateAt(4);
                state.cash = 100000;
                expect.that(state.tryUpgrade(CHAIN)).is(false);
                expect.that(state.cash).is(100000);
            });
        });
    }
}
