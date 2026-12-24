import { Tests } from "rive/test";
import { near } from "./helpers";
import { TRACK } from "./golden";
import { GameState } from "../game/state";
import { Truck, stepTruck } from "../game/truck";
import { Wreck, collectWrecks, stepChain } from "../game/chain";

function towed(id: i32, x: f64, y: f64): Wreck {
    let wreck = new Wreck(id, 0, x, y, 0);
    wreck.chained = true;
    return wreck;
}

export class PhysicsTests extends Tests {
    override run(): void {
        group("physics", () => {
            test("follows the web game's truck and chain for four seconds", (expect) => {
                let state = new GameState();
                for (let key = 0; key < 4; key++) { state.levels[key] = 2; }
                let truck = new Truck(600, 600);
                let chain: Wreck[] = [towed(1, 560, 620), towed(2, 530, 640), towed(3, 500, 600)];
                let dt: f64 = 1.0 / 60.0;
                let at = 0;
                for (let i = 0; i < 240; i++) {
                    let x: f64 = i < 60 ? 1 : i < 120 ? 0.6 : i < 150 ? 0 : -1;
                    let y: f64 = i >= 60 && i < 120 ? -0.8 : 0;
                    let boost = i >= 60 && i < 120;
                    stepTruck(truck, x, y, dt, state.maxSpeed(), state.accel(), 1, 3.6, boost ? 1.45 : 1, boost ? 0.5 : 1);
                    stepChain(truck, chain, dt, <f64>(i + 1) / 60.0);
                    if (i % 20 != 19) { continue; }
                    let now: f64[] = [truck.x, truck.y, truck.vx, truck.vy, truck.angle];
                    for (let w = 0; w < 3; w++) { now.push(chain[w].x); now.push(chain[w].y); now.push(chain[w].angle); }
                    for (let n = 0; n < now.length; n++) { near(expect, now[n], TRACK[at++]); }
                }
                expect.that(at).is(TRACK.length);
            });
            test("magnet locks wrecks in reach and stops at capacity", (expect) => {
                let truck = new Truck(600, 600);
                let wrecks: Wreck[] = [new Wreck(1, 0, 710, 600, 0), new Wreck(2, 0, 706, 600, 0), new Wreck(3, 1, 600, 550, 0), new Wreck(4, 0, 600, 650, 0)];
                let chained = collectWrecks(truck, wrecks, 85, 2);
                expect.that(chained.length).is(2);
                expect.that(wrecks[0].chained).is(false);
                expect.that(wrecks[1].chained).is(true);
                expect.that(wrecks[2].chained).is(true);
                expect.that(wrecks[3].chained).is(false);
            });
        });
    }
}
