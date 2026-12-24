// The numbers that decide how long a game lasts. Everything else is in config.as and is the same for both sets.

export const NO_MEDAL: i32 = 0;
export const BRONZE: i32 = 1;
export const SILVER: i32 = 2;
export const GOLD_MEDAL: i32 = 3;

export class Balance {
    constructor(
        /// Wrecks to crush, and dollars to have earned in all, before each zone opens. The first is open from the start.
        public gateCrushes: f64[],
        public gateEarnings: f64[],
        /// How many times as much each upgrade level costs as the one before.
        public upgradeGrowth: f64,
        /// Highest upgrade level by number of open zones, starting at one.
        public upgradeCaps: i32[],
        public droneCosts: f64[],
        public rocketCosts: f64[],
        /// About how long one complete run takes. 0 for a game that goes on over many visits.
        public runMinutes: i32,
        /// Longest run, in seconds, for gold and for silver. Any slower one earns bronze. Empty for no medals.
        public medalSeconds: f64[]
    ) {}

    medal(seconds: f64): i32 {
        if (this.medalSeconds.length == 0) { return NO_MEDAL; }
        return seconds <= this.medalSeconds[0] ? GOLD_MEDAL : seconds <= this.medalSeconds[1] ? SILVER : BRONZE;
    }
}

/// The web game's numbers, from ../../src/config.ts and ../../src/world/zones.ts. The tests hold them against the web code.
export const WEB: Balance = new Balance([0, 90, 210, 360], [0, 3000, 38000, 280000], 1.65, [4, 7, 10, 12], [8000, 32000, 95000], [15000, 45000, 120000], 0, []);

/// One visit is a complete game, for Rive Realm, which keeps nothing between visits. Tuned with tools/playthrough.mjs.
export const REALM: Balance = new Balance([0, 60, 120, 160], [0, 2000, 26000, 150000], 2.1, [5, 8, 11, 12], [5000, 35000, 90000], [80000, 130000, 200000], 15, [720, 900]);

/// The set the game plays. This is the one place to change it.
export const PLAYED: Balance = REALM;
