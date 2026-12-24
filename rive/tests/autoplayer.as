// Plays the real game with nothing but a direction and the nitro button, to time a whole run.
// tools/playthrough.mjs runs it many times; the tests use it for the first gate.
import { FIXED_DT, MAGNET_BASE_RADIUS } from "../game/config";
import { Wreck } from "../game/chain";
import { Sim, Pad } from "../game/sim";
import { nearestDropOff } from "../game/world";

export class Pace {
    constructor(
        public name: string,
        /// Seconds between two corrections of the steering.
        public reaction: f64,
        /// How far off the steering can be, in radians.
        public aimError: f64,
        /// Seconds lost after each delivery, looking around.
        public pause: f64,
        /// Share of the chain to fill before turning back.
        public fill: f64,
        /// Whether nitro is used on every long straight.
        public nitro: bool,
        /// Things that must be affordable before a trip to the pads is worth it.
        public shopping: i32
    ) {}
}

export const SKILLED: Pace = new Pace("skilled", 0.12, 0.06, 0.2, 1, true, 1);
export const SLOWER: Pace = new Pace("slower", 0.4, 0.3, 1.6, 0.7, false, 2);

export class AutoPlayer {
    private moveX: f64 = 0;
    private moveY: f64 = 0;
    private boost: bool = false;
    private thinkIn: f64 = 0;
    private pausing: f64 = 0;
    private towed: i32 = 0;
    private shoppingNow: bool = false;

    constructor(public sim: Sim, public pace: Pace) {}

    step(): void {
        this.thinkIn -= FIXED_DT;
        this.pausing -= FIXED_DT;
        if (this.sim.chained.length == 0 && this.towed > 0) { this.pausing = this.pace.pause * (0.5 + Math.random()); }
        this.towed = this.sim.chained.length;
        if (this.thinkIn <= 0) {
            this.thinkIn = this.pace.reaction;
            this.think();
        }
        if (this.pausing > 0) { this.sim.step(0, 0, false); } else { this.sim.step(this.moveX, this.moveY, this.boost); }
    }

    private think(): void {
        let sim = this.sim;
        let truck = sim.truck;
        let room = sim.state.towCapacity();
        let wanted = max(1, <i32>Math.ceil(<f64>room * this.pace.fill));
        // A trip to the pads starts with an empty chain, and wrecks caught on the way do not end it.
        if ((sim.chained.length == 0 || this.shoppingNow) && !sim.state.rocketDone()) {
            let pad = this.padToVisit();
            if (pad != null) {
                this.steer(pad.x, pad.y);
                return;
            }
        }
        let wreck = sim.chained.length < wanted ? this.bestWreck() : null;
        if (wreck != null) {
            this.steer(wreck.x, wreck.y);
            return;
        }
        let drop = nearestDropOff(truck.x, truck.y, sim.state.unlockedZones);
        // Standing in the crusher already, the truck has to leave before it can deliver again.
        if (drop.contains(truck.x, truck.y)) { this.steer(drop.centerX + 200, drop.centerY - 120); } else { this.steer(drop.centerX, drop.centerY); }
    }

    /// The pad to drive to next, dearest goal first, or null to go on hauling.
    private padToVisit(): Pad? {
        let sim = this.sim;
        let state = sim.state;
        let best: Pad? = null;
        let affordable = 0;
        let cheapest: f64 = Infinity;
        for (let key = 0; key < sim.pads.length; key++) {
            if (!state.canAfford(key)) { continue; }
            // Close to the end nobody spends the rocket's money on another magnet level.
            if (state.unlockedZones == 4 && state.upgradeCost(key) > state.rocketCost() * 0.25) { continue; }
            affordable++;
            if (state.upgradeCost(key) < cheapest) {
                cheapest = state.upgradeCost(key);
                best = sim.pads[key];
            }
        }
        if (state.unlockedZones >= 2 && state.canAffordDrone()) {
            affordable += 3;
            best = sim.dronePad;
        }
        if (state.unlockedZones == 4 && state.canAffordRocket()) {
            affordable += 3;
            best = sim.rocketPad;
        }
        let far = Math.hypot(sim.truck.x - 600, sim.truck.y - 700) > 900;
        if (affordable == 0) { this.shoppingNow = false; }
        if (affordable >= this.pace.shopping + (far ? 1 : 0)) { this.shoppingNow = true; }
        // Once there, a player empties the wallet.
        return this.shoppingNow ? best : null;
    }

    /// The wreck that pays most for the way to it and on to a drop-off.
    private bestWreck(): Wreck? {
        let sim = this.sim;
        let truck = sim.truck;
        let best: Wreck? = null;
        let bestScore: f64 = 0;
        for (let i = 0; i < sim.world.wrecks.length; i++) {
            let wreck = sim.world.wrecks[i];
            if (!wreck.isFree()) { continue; }
            let there = Math.hypot(wreck.x - truck.x, wreck.y - truck.y);
            let drop = nearestDropOff(wreck.x, wreck.y, sim.state.unlockedZones);
            let score = wreck.value() / (there + drop.distance(wreck.x, wreck.y) / <f64>sim.state.towCapacity() + MAGNET_BASE_RADIUS);
            if (score > bestScore) {
                bestScore = score;
                best = wreck;
            }
        }
        return best;
    }

    private steer(x: f64, y: f64): void {
        let truck = this.sim.truck;
        let distance = Math.hypot(x - truck.x, y - truck.y);
        let angle = Math.atan2(y - truck.y, x - truck.x) + (Math.random() - 0.5) * 2 * this.pace.aimError;
        // Ease off close to the goal, or the truck circles it.
        let push = Math.min(1, 0.25 + distance / 160);
        this.moveX = Math.cos(angle) * push;
        this.moveY = Math.sin(angle) * push;
        this.boost = this.pace.nitro && distance > 260 && this.sim.nitro > (this.boost ? 0.05 : 0.45);
    }
}
