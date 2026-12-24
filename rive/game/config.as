// Balance numbers copied from ../../src/config.ts. Change them there first, then
// here, and run tools/golden.mjs so the tests follow.

export const UPGRADE_ABSOLUTE_MAX_LEVEL: i32 = 12;
/// Highest upgrade level by number of open zones, starting at one.
export const UPGRADE_CAP_BY_ZONE: i32[] = [4, 7, 10, 12];
export const UPGRADE_COST_GROWTH: f64 = 1.65;

export const TRUCK_BASE_SPEED: f64 = 240;
export const TRUCK_SPEED_GAIN: f64 = 24;
export const TRUCK_BASE_ACCEL: f64 = 760;
export const TRUCK_ACCEL_GAIN: f64 = 80;
export const TRUCK_MIN_DRAG_FACTOR: f64 = 0.45;
export const TRUCK_WEIGHT_DRAG_COEFF: f64 = 0.085;
export const TRUCK_TORQUE_MITIGATION: f64 = 0.14;

export const MAGNET_BASE_RADIUS: f64 = 85;
export const MAGNET_MAX_BONUS_RADIUS: f64 = 110;
export const MAGNET_GROWTH_RATE: f64 = 0.22;

export const CHAIN_BASE_CAPACITY: i32 = 2;
export const CHAIN_MAX_CAPACITY: i32 = 8;

export const CRUSHER_MULT_PER_LEVEL: f64 = 0.28;
export const PAD_COOLDOWN_SEC: f64 = 0.6;
export const PAD_PULSE_SEC: f64 = 0.45;
export const PAD_RADIUS: f64 = 44;
export const PAD_Y: f64 = 740;

export const ZONE_SIZE: f64 = 1200;
export const WRECKS_PER_ZONE: i32 = 10;
export const RESPAWN_DELAY_MIN_SEC: f64 = 2.5;
export const RESPAWN_DELAY_MAX_SEC: f64 = 4;
export const RESPAWN_SAFE_BUFFER: f64 = 90;

export const CRUSHER_X: f64 = 430;
export const CRUSHER_Y: f64 = 560;
export const CRUSHER_W: f64 = 110;
export const CRUSHER_H: f64 = 80;
/// The second drop-off, in the Industrial Docks. As large as the crusher.
export const CHUTE_X: f64 = 2490;
export const CHUTE_Y: f64 = 560;

export const SPEED_STRIP_Y: f64 = 504;
export const SPEED_STRIP_H: f64 = 190;
export const SPEED_STRIP_MULT: f64 = 1.35;

export const MEGA_HAUL_BONUS_PER_CAR: f64 = 0.15;
export const FULL_LOAD_BONUS: f64 = 0.25;

export const NITRO_SPEED_MULT: f64 = 1.45;
export const NITRO_DRAG_REDUCTION: f64 = 0.5;
export const NITRO_DRAIN_PER_SEC: f64 = 0.36;
export const NITRO_PASSIVE_REFILL_PER_SEC: f64 = 0.06;
export const NITRO_CRUSH_REFILL: f64 = 0.18;

export const FIXED_DT: f64 = 1.0 / 60.0;
export const MAX_FRAME_DT: f64 = 0.1;
export const MAX_STEPS_PER_FRAME: i32 = 8;

export const DRONE_COSTS: f64[] = [8000, 32000, 95000];
export const DRONE_PAD_X: f64 = 740;
export const DRONE_PAD_Y: f64 = 590;
export const DRONE_PAD_COOLDOWN_SEC: f64 = 0.8;

export const GOLDEN_WRECK_MULTIPLIER: f64 = 5;
export const GOLDEN_LIFETIME_SEC: f64 = 22;
export const GOLDEN_FIRST_SPAWN_SEC: f64 = 18;
export const GOLDEN_RESPAWN_MIN_SEC: f64 = 32;
export const GOLDEN_RESPAWN_MAX_SEC: f64 = 44;

export const CRATES_PER_ZONE: i32 = 6;
export const CRATE_SIZE: f64 = 22;
export const CRATE_RESPAWN_MIN_SEC: f64 = 10;
export const CRATE_RESPAWN_MAX_SEC: f64 = 16;

export const ROCKET_STAGES: string[] = ["ROCKET FRAME", "THRUSTERS", "LAUNCH CORE"];
export const ROCKET_COSTS: f64[] = [15000, 45000, 120000];
/// Each prestige makes the next rocket this many times as expensive.
export const ROCKET_COST_GROWTH: f64 = 1.6;
export const ROCKET_PAD_X: f64 = 600;
export const ROCKET_PAD_Y: f64 = 465;
export const ROCKET_PAD_RADIUS: f64 = 50;
export const ROCKET_COOLDOWN_SEC: f64 = 0.85;
export const PRESTIGE_BONUS: f64 = 0.5;
