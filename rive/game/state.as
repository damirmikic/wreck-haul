// Port of ../../src/state.ts.
import {
    CHAIN_BASE_CAPACITY, CHAIN_MAX_CAPACITY, CRUSHER_MULT_PER_LEVEL, MAGNET_BASE_RADIUS, MAGNET_GROWTH_RATE,
    MAGNET_MAX_BONUS_RADIUS, NITRO_DRAIN_PER_SEC, NITRO_PASSIVE_REFILL_PER_SEC, PRESTIGE_BONUS, ROCKET_COST_GROWTH, TRUCK_ACCEL_GAIN, TRUCK_BASE_ACCEL, TRUCK_BASE_SPEED, TRUCK_SPEED_GAIN
} from "./config";
import { Balance, WEB } from "./balance";
import { ZONES } from "./world";

// Upgrades, in the order their pads stand from left to right.
export const MAGNET: i32 = 0;
export const CHAIN: i32 = 1;
export const ENGINE: i32 = 2;
export const CRUSHER: i32 = 3;

// Addons, bought in a shop that is not ported yet, so all stay at level 0.
export const ARMOR: i32 = 0;
export const BULLBAR: i32 = 1;
export const WINCH: i32 = 2;
export const TURBO: i32 = 3;

const BASE_COSTS: f64[] = [35, 45, 30, 40];

export class TruckTier {
    constructor(
        public name: string,
        public requiredCrushes: f64,
        public bodyScale: f64,
        public hitchOffset: f64,
        public bonusCapacity: i32,
        public speedMultiplier: f64,
        public color: u32
    ) {}
}

export const TRUCK_TIERS: TruckTier[] = [
    new TruckTier("SCOUT RIG", 0, 1, 24, 0, 1, 0xFFF59E0B),
    new TruckTier("IRON HAULER", 20, 1.12, 27, 1, 1.08, 0xFFEA580C),
    new TruckTier("MONSTER HAULER", 60, 1.24, 30, 2, 1.16, 0xFFDC2626),
    new TruckTier("TITAN RIG", 130, 1.36, 33, 3, 1.24, 0xFFA855F7)
];

/// Truck colours for one, two, and three or more stars.
const PRESTIGE_COLORS: u32[] = [0xFFFACC15, 0xFF22D3EE, 0xFFF472B6];
export const PRESTIGE_SKINS: string[] = ["Gold Chrome", "Cyber Neon", "Plasma Magenta"];

export class GameState {
    cash: f64 = 0;
    totalEarned: f64 = 0;
    wrecksCrushed: f64 = 0;
    /// Level of each upgrade, indexed by MAGNET, CHAIN, ENGINE and CRUSHER.
    levels: i32[] = [1, 1, 1, 1];
    /// Level of each addon, indexed by ARMOR, BULLBAR, WINCH and TURBO.
    addons: i32[] = [0, 0, 0, 0];
    unlockedZones: i32 = 1;
    /// Progress towards the next gate, 0 to 1.
    zoneProgress: f64 = 0;
    helperDrones: i32 = 0;
    /// Stars earned by launching the rocket and starting over.
    prestigeLevel: i32 = 0;
    /// Stages of the rocket that are built.
    rocketStage: i32 = 0;
    muted: bool = false;
    /// Seconds played until the rocket was launched.
    runSeconds: f64 = 0;
    /// Most cash one delivery has paid.
    biggestHaul: f64 = 0;

    constructor(public balance: Balance = WEB) {}

    tierIndex(): i32 {
        for (let i = TRUCK_TIERS.length - 1; i > 0; i--) {
            if (this.wrecksCrushed >= TRUCK_TIERS[i].requiredCrushes) { return i; }
        }
        return 0;
    }

    tier(): TruckTier { return TRUCK_TIERS[this.tierIndex()]; }

    /// How far along the player is to the next truck, 0 to 1.
    tierProgress(): f64 {
        let index = this.tierIndex();
        if (index + 1 >= TRUCK_TIERS.length) { return 1; }
        let from = TRUCK_TIERS[index].requiredCrushes;
        return (this.wrecksCrushed - from) / (TRUCK_TIERS[index + 1].requiredCrushes - from);
    }

    maxSpeed(): f64 {
        return (TRUCK_BASE_SPEED + TRUCK_SPEED_GAIN * Math.pow(<f64>(this.levels[ENGINE] - 1), 0.82)) * this.tier().speedMultiplier;
    }

    accel(): f64 {
        return TRUCK_BASE_ACCEL + TRUCK_ACCEL_GAIN * Math.pow(<f64>(this.levels[ENGINE] - 1), 0.85);
    }

    magnetRadius(): f64 {
        return MAGNET_BASE_RADIUS + MAGNET_MAX_BONUS_RADIUS * (1 - Math.exp(-MAGNET_GROWTH_RATE * <f64>(this.levels[MAGNET] - 1)));
    }

    towCapacity(): i32 {
        let level = this.levels[CHAIN] - 1;
        let bonus = <i32>Math.floor(<f64>level * 0.55) + (level >= 1 ? 1 : 0);
        return <i32>Math.min(<f64>CHAIN_MAX_CAPACITY, <f64>(CHAIN_BASE_CAPACITY + bonus)) + this.tier().bonusCapacity;
    }

    crusherMultiplier(): f64 { return (1 + <f64>(this.levels[CRUSHER] - 1) * CRUSHER_MULT_PER_LEVEL) * this.prestigeMultiplier(); }

    prestigeMultiplier(): f64 { return 1 + <f64>this.prestigeLevel * PRESTIGE_BONUS; }

    truckColor(): u32 {
        if (this.prestigeLevel == 0) { return this.tier().color; }
        return PRESTIGE_COLORS[min(this.prestigeLevel, PRESTIGE_COLORS.length) - 1];
    }

    rocketDone(): bool { return this.rocketStage >= this.balance.rocketCosts.length; }

    /// How many of the run's six steps are done: three gates, then three stages of the rocket.
    goalSteps(): i32 { return this.unlockedZones - 1 + this.rocketStage; }

    noteHaul(payout: f64): void { this.biggestHaul = Math.max(this.biggestHaul, payout); }

    /// Price of the next stage. Ask only while the rocket is unfinished.
    rocketCost(): f64 { return Math.round(this.balance.rocketCosts[this.rocketStage] * Math.pow(ROCKET_COST_GROWTH, <f64>this.prestigeLevel)); }

    canAffordRocket(): bool { return !this.rocketDone() && this.cash >= this.rocketCost(); }

    tryBuildRocket(): bool {
        if (!this.canAffordRocket()) { return false; }
        this.cash -= this.rocketCost();
        this.rocketStage++;
        return true;
    }

    /// Starts over with one more star. Only the stars and the sound setting stay.
    prestige(): void {
        this.prestigeLevel++;
        this.cash = 0;
        this.totalEarned = 0;
        this.wrecksCrushed = 0;
        this.unlockedZones = 1;
        this.zoneProgress = 0;
        this.helperDrones = 0;
        this.rocketStage = 0;
        this.runSeconds = 0;
        this.biggestHaul = 0;
        this.levels = [1, 1, 1, 1];
        this.addons = [0, 0, 0, 0];
    }

    /// How much a ram counts for, against the rival's speed.
    ramPower(boosting: bool): f64 { return (1 + <f64>this.addons[BULLBAR] * 0.3) * (boosting ? 1.55 : 1); }

    winchDrag(): f64 { return Math.max(0.4, 1 - <f64>this.addons[WINCH] * 0.18); }

    playerStunSeconds(): f64 { return Math.max(0.45, 1.4 * (1 - <f64>this.addons[ARMOR] * 0.22)); }

    rivalStunSeconds(): f64 { return 2 + <f64>this.addons[BULLBAR] * 0.6; }

    nitroDrain(): f64 { return NITRO_DRAIN_PER_SEC * Math.max(0.45, 1 - <f64>this.addons[TURBO] * 0.15); }

    nitroRefill(): f64 { return NITRO_PASSIVE_REFILL_PER_SEC * (1 + <f64>this.addons[TURBO] * 0.35); }

    upgradeCost(key: i32): f64 {
        return Math.round(BASE_COSTS[key] * Math.pow(this.balance.upgradeGrowth, <f64>(this.levels[key] - 1)));
    }

    isCapped(key: i32): bool { return this.levels[key] >= this.upgradeCap(); }

    upgradeCap(): i32 { return this.balance.upgradeCaps[this.unlockedZones - 1]; }

    /// Counts crushed wrecks towards the next gate. True if that opened it; a gate also needs its cash earned.
    advanceGate(crushed: i32): bool {
        if (this.unlockedZones >= ZONES.length) {
            this.zoneProgress = 1;
            return false;
        }
        this.zoneProgress = Math.min(1, this.zoneProgress + <f64>crushed * (1 / this.balance.gateCrushes[this.unlockedZones]));
        if (this.zoneProgress < 1 || this.totalEarned < this.balance.gateEarnings[this.unlockedZones]) { return false; }
        this.unlockedZones++;
        this.zoneProgress = this.unlockedZones >= ZONES.length ? 1 : 0;
        return true;
    }

    canAffordDrone(): bool {
        let costs = this.balance.droneCosts;
        return this.helperDrones < costs.length && this.cash >= costs[this.helperDrones];
    }

    tryBuyDrone(): bool {
        if (!this.canAffordDrone()) { return false; }
        this.cash -= this.balance.droneCosts[this.helperDrones++];
        return true;
    }

    canAfford(key: i32): bool { return !this.isCapped(key) && this.cash >= this.upgradeCost(key); }

    /// Buys one level if the player can afford it and the zone allows it.
    tryUpgrade(key: i32): bool {
        if (!this.canAfford(key)) { return false; }
        this.cash -= this.upgradeCost(key);
        this.levels[key] = this.levels[key] + 1;
        return true;
    }
}
