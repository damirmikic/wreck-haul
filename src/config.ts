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
/** Forward Drop-Off Chute in Zone 3 (Industrial Docks) so players avoid 3000px return trips. */
export const FORWARD_CHUTE_RECT = { x: 2490, y: 560, width: 110, height: 80 } as const;

// ---- Gameplay Spice (Combo, Golden Wrecks, Nitro, Crates, Highway) ---------
export const MEGA_HAUL_BONUS_PER_CAR = 0.15;
export const FULL_LOAD_BONUS = 0.25;

export const GOLDEN_WRECK_MULTIPLIER = 5;
export const GOLDEN_WRECK_LIFETIME_SEC = 22;
export const GOLDEN_FIRST_SPAWN_SEC = 18;
export const GOLDEN_RESPAWN_MIN_SEC = 32;
export const GOLDEN_RESPAWN_MAX_SEC = 44;

export const NITRO_SPEED_MULT = 1.45;
export const NITRO_DRAG_REDUCTION = 0.5;
export const NITRO_DRAIN_PER_SEC = 0.36;
export const NITRO_PASSIVE_REFILL_PER_SEC = 0.06;
export const NITRO_CRUSH_REFILL = 0.18;

export const CRATES_PER_ZONE = 6;
export const CRATE_RESPAWN_MIN_SEC = 10;
export const CRATE_RESPAWN_MAX_SEC = 16;

export const HIGHWAY_BOOST_RECT = { x: 1200, y: 504, width: 1200, height: 190 } as const;
export const HIGHWAY_SPEED_MULT = 1.35;

// ---- Endgame: Mega-Project, Prestige & Helper Drones -----------------------
export const MEGA_PROJECT_STAGES = [
  { name: 'ROCKET FRAME', baseCost: 15_000 },
  { name: 'THRUSTERS', baseCost: 45_000 },
  { name: 'LAUNCH CORE', baseCost: 120_000 },
] as const;

export const PRESTIGE_CASH_BONUS_PER_STAR = 0.5; // +50% permanent cash per prestige star

export const MAX_HELPER_DRONES = 3;
export const DRONE_COSTS = [8_000, 32_000, 95_000] as const;

// ---- Hauler Addons (Durability & Strength) ---------------------------------
export const MAX_ADDON_LEVEL = 3;

export const ADDON_DEFS = {
  armor: {
    name: 'Steel Armor Plating',
    category: 'DURABILITY',
    icon: '🛡',
    desc: '+1 Max Life & -22% stun time per level',
    costs: [2_500, 9_000, 28_000],
  },
  bullbar: {
    name: 'Spiked Ram Plow',
    category: 'STRENGTH',
    icon: '🐂',
    desc: '+30% ram power & +0.6s rival stun per level',
    costs: [3_000, 11_000, 32_000],
  },
  winch: {
    name: 'Heavy-Duty Winch',
    category: 'STRENGTH',
    icon: '⚙️',
    desc: '-18% tow drag & protects chain when stunned',
    costs: [3_500, 13_000, 38_000],
  },
  turbo: {
    name: 'Supercharger Tank',
    category: 'STRENGTH',
    icon: '🔋',
    desc: '-15% Nitro drain & +35% Nitro refill per level',
    costs: [4_000, 15_000, 45_000],
  },
} as const;
