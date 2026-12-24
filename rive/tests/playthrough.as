import { Tests } from "rive/test";
import { AutoPlayer, SKILLED } from "./autoplayer";
import { REALM } from "../game/balance";
import { Sim } from "../game/sim";

export class PlaythroughTests extends Tests {
    override run(): void {
        group("a run from $0", () => {
            // Whole runs take too long for a test: tools/playthrough.mjs plays those.
            test("steering alone earns upgrades and opens the second zone within three minutes", (expect) => {
                let player = new AutoPlayer(new Sim(REALM), SKILLED);
                let state = player.sim.state;
                while (state.unlockedZones == 1 && state.runSeconds < 180) { player.step(); }
                expect.that(state.unlockedZones).is(2);
                expect.that(state.levels[0] + state.levels[1] + state.levels[2] + state.levels[3]).greaterThan(12);
                expect.that(state.runSeconds).greaterThan(60);
            });
        });
    }
}
