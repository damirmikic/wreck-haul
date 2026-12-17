/**
 * Single source of truth for naming, storage keys and gameplay tuning.
 * Change numbers here; gameplay code should not hard-code balance values.
 */

export const GAME_NAME = 'Scrap Hauler';

// ---- Storage ---------------------------------------------------------------
export const SAVE_KEY = 'scrap_hauler_save';
export const SAVE_VERSION = 2;
/** Older keys we still read once so existing saves migrate instead of resetting. */
export const LEGACY_SAVE_KEYS = ['wreck_haul_save_v1'];
export const MUTE_KEY = 'scrap_hauler_muted';
export const LEGACY_MUTE_KEYS = ['wreck_haul_muted_v1'];

// ---- Upgrades & Caps -------------------------------------------------------
/** Hard ceiling for any upgrade level; also used to clamp loaded saves. */
export const UPGRADE_ABSOLUTE_MAX_LEVEL = 12;

/** Max upgrade level allowed per unlocked zone count (index = unlockedZones - 1). */
export const UPGRADE_CAP_BY_ZONE = [4, 7, 10, UPGRADE_ABSOLUTE_MAX_LEVEL] as const;

export const UPGRADE_BASE_COSTS = {
  engine: 30,
  magnet: 35,
  chain: 45,
  crusher: 40,
} as const;

export const UPGRADE_COST_GROWTH = 1.65;

// ---- Truck Kinematics ------------------------------------------------------
export const TRUCK_BASE_SPEED = 240;
export const TRUCK_SPEED_GAIN = 24;
export const TRUCK_BASE_ACCEL = 760;
export const TRUCK_ACCEL_GAIN = 80;
export const TRUCK_MIN_DRAG_FACTOR = 0.45;
export const TRUCK_WEIGHT_DRAG_COEFF = 0.085;
export const TRUCK_TORQUE_MITIGATION = 0.14;

// ---- Magnet, Chain & Crusher -----------------------------------------------
export const MAGNET_BASE_RADIUS = 85;
export const MAGNET_MAX_BONUS_RADIUS = 110; // Caps magnet radius at 195px
export const MAGNET_GROWTH_RATE = 0.22;

export const CHAIN_BASE_CAPACITY = 2;
export const CHAIN_MAX_CAPACITY = 8;

export const CRUSHER_MULT_PER_LEVEL = 0.28;
export const PAD_COOLDOWN_SEC = 0.6;

// ---- World & Respawn Anti-Farming ------------------------------------------
export const ZONE_WIDTH = 1200;
export const ZONE_HEIGHT = 1200;
export const WRECKS_PER_ZONE = 10;

export const RESPAWN_DELAY_MIN_SEC = 2.5;
export const RESPAWN_DELAY_MAX_SEC = 4.0;
export const RESPAWN_SAFE_BUFFER = 90;

export const CRUSHER_RECT = { x: 430, y: 560, width: 110, height: 80 } as const;
