// The save: numbers kept in the SaveState view model. Rive scripts have no storage of
// their own, so a page that hosts the game can store these and set them again on the next visit.
import { UPGRADE_ABSOLUTE_MAX_LEVEL } from "./config";
import { GameState } from "./state";
import { ZONES } from "./world";

/// Property names in the view model, in the order `readSave` and `writeSave` use.
export const SAVE_FIELDS: string[] = [
    "cash", "totalEarned", "wrecksCrushed", "magnetLevel", "chainLevel", "engineLevel", "crusherLevel", "muted",
    "unlockedZones", "zoneProgress", "helperDrones", "prestigeLevel", "megaProjectStage",
    "runSeconds", "biggestHaul"
];

function count(value: f64): f64 { return isFinite(value) ? Math.max(0, Math.floor(value)) : 0; }

export function readSave(state: GameState, values: f64[]): void {
    state.cash = count(values[0]);
    state.totalEarned = count(values[1]);
    state.wrecksCrushed = count(values[2]);
    for (let key = 0; key < 4; key++) {
        state.levels[key] = <i32>Math.max(1, Math.min(<f64>UPGRADE_ABSOLUTE_MAX_LEVEL, count(values[3 + key])));
    }
    state.muted = values[7] == 1;
    state.unlockedZones = <i32>Math.max(1, Math.min(<f64>ZONES.length, count(values[8])));
    state.zoneProgress = isFinite(values[9]) ? Math.max(0, Math.min(1, values[9])) : 0;
    state.helperDrones = <i32>Math.min(<f64>state.balance.droneCosts.length, count(values[10]));
    state.prestigeLevel = <i32>Math.min(99, count(values[11]));
    state.rocketStage = <i32>Math.min(<f64>state.balance.rocketCosts.length, count(values[12]));
    state.runSeconds = count(values[13]);
    state.biggestHaul = count(values[14]);
}

export function writeSave(state: GameState): f64[] {
    let values: f64[] = [state.cash, state.totalEarned, state.wrecksCrushed];
    for (let key = 0; key < 4; key++) { values.push(<f64>state.levels[key]); }
    values.push(state.muted ? 1 : 0);
    values.push(<f64>state.unlockedZones);
    values.push(state.zoneProgress);
    values.push(<f64>state.helperDrones);
    values.push(<f64>state.prestigeLevel);
    values.push(<f64>state.rocketStage);
    values.push(Math.floor(state.runSeconds));
    values.push(state.biggestHaul);
    return values;
}
