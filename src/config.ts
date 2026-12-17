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

// ---- Upgrades --------------------------------------------------------------
/** Hard ceiling for any upgrade level; also used to clamp loaded saves. */
export const UPGRADE_ABSOLUTE_MAX_LEVEL = 12;
