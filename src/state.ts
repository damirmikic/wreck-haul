import { portal } from './sdk/portal';
import {
  CHAIN_BASE_CAPACITY,
  CHAIN_MAX_CAPACITY,
  CRUSHER_MULT_PER_LEVEL,
  LEGACY_SAVE_KEYS,
  MAGNET_BASE_RADIUS,
  MAGNET_GROWTH_RATE,
  MAGNET_MAX_BONUS_RADIUS,
  SAVE_KEY,
  SAVE_VERSION,
  TRUCK_ACCEL_GAIN,
  TRUCK_BASE_ACCEL,
  TRUCK_BASE_SPEED,
  TRUCK_SPEED_GAIN,
  UPGRADE_ABSOLUTE_MAX_LEVEL,
  UPGRADE_BASE_COSTS,
  UPGRADE_CAP_BY_ZONE,
  UPGRADE_COST_GROWTH,
} from './config';

export type UpgradeKey = 'engine' | 'magnet' | 'chain' | 'crusher';

export interface UpgradeLevels {
  engine: number;
  magnet: number;
  chain: number;
  crusher: number;
}

export interface DailyChecklistState {
  dateKey: string; // Local calendar date YYYY-MM-DD
  crushedToday: number;
  maxHaulToday: number;
  reachedZone2: boolean;
  claimedIds: string[];
}

export interface TruckTier {
  id: string;
  name: string;
  requiredCrushes: number;
  bodyScale: number;
  hitchOffset: number;
  bonusCapacity: number;
  speedMultiplier: number;
  color: string;
}

export const TRUCK_TIERS: TruckTier[] = [
  {
    id: 'scout',
    name: 'Scout Rig',
    requiredCrushes: 0,
    bodyScale: 1.0,
    hitchOffset: 24,
    bonusCapacity: 0,
    speedMultiplier: 1.0,
    color: '#f59e0b',
  },
  {
    id: 'iron',
    name: 'Iron Hauler',
    requiredCrushes: 20,
    bodyScale: 1.12,
    hitchOffset: 27,
    bonusCapacity: 1,
    speedMultiplier: 1.08,
    color: '#ea580c',
  },
  {
    id: 'monster',
    name: 'Monster Hauler',
    requiredCrushes: 60,
    bodyScale: 1.24,
    hitchOffset: 30,
    bonusCapacity: 2,
    speedMultiplier: 1.16,
    color: '#dc2626',
  },
  {
    id: 'titan',
    name: 'Titan Rig',
    requiredCrushes: 130,
    bodyScale: 1.36,
    hitchOffset: 33,
    bonusCapacity: 3,
    speedMultiplier: 1.24,
    color: '#a855f7',
  },
];

export interface GameState {
  cash: number;
  totalEarned: number;
  wrecksCrushed: number;
  zoneIndex: number; // 0..3 active biome
  unlockedZones: number; // 1..4 (starts at 1 = Scrapyard)
  zoneProgress: number; // 0..1 progress toward next biome gate
  upgrades: UpgradeLevels;
  daily: DailyChecklistState;
}

const UPGRADE_KEYS: UpgradeKey[] = ['engine', 'magnet', 'chain', 'crusher'];

export function getLocalDateKey(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function createDailyState(dateKey = getLocalDateKey()): DailyChecklistState {
  return {
    dateKey,
    crushedToday: 0,
    maxHaulToday: 0,
    reachedZone2: false,
    claimedIds: [],
  };
}

export function createGameState(): GameState {
  return {
    cash: 0,
    totalEarned: 0,
    wrecksCrushed: 0,
    zoneIndex: 0,
    unlockedZones: 1,
    zoneProgress: 0,
    upgrades: {
      engine: 1,
      magnet: 1,
      chain: 1,
      crusher: 1,
    },
    daily: createDailyState(),
  };
}

export function ensureCurrentDaily(state: GameState): boolean {
  const today = getLocalDateKey();
  if (!state.daily || state.daily.dateKey !== today) {
    state.daily = createDailyState(today);
    return true;
  }
  return false;
}

export function recordCrushedCars(state: GameState, count: number): void {
  if (count <= 0) return;
  ensureCurrentDaily(state);
  state.daily.crushedToday += count;
}

export function recordHaulSize(state: GameState, haulSize: number): void {
  ensureCurrentDaily(state);
  if (haulSize > state.daily.maxHaulToday) {
    state.daily.maxHaulToday = haulSize;
    saveGameState(state);
  }
}

export function getUpgradeCap(state: GameState): number {
  const idx = Math.max(0, Math.min(UPGRADE_CAP_BY_ZONE.length - 1, state.unlockedZones - 1));
  return UPGRADE_CAP_BY_ZONE[idx];
}

export function getUpgradeCost(key: UpgradeKey, level: number): number {
  return Math.round(UPGRADE_BASE_COSTS[key] * Math.pow(UPGRADE_COST_GROWTH, level - 1));
}

export function getTruckMaxSpeed(state: GameState): number {
  const lvl = Math.max(0, state.upgrades.engine - 1);
  const tier = getTruckTierInfo(state).current;
  // Diminishing returns + truck tier speed perk
  return (TRUCK_BASE_SPEED + TRUCK_SPEED_GAIN * Math.pow(lvl, 0.82)) * tier.speedMultiplier;
}

export function getTruckAccel(state: GameState): number {
  const lvl = Math.max(0, state.upgrades.engine - 1);
  return TRUCK_BASE_ACCEL + TRUCK_ACCEL_GAIN * Math.pow(lvl, 0.85);
}

export function getMagnetRadius(state: GameState): number {
  const lvl = Math.max(0, state.upgrades.magnet - 1);
  // Diminishing curve capped at MAGNET_BASE_RADIUS + MAGNET_MAX_BONUS_RADIUS (195 px)
  return MAGNET_BASE_RADIUS + MAGNET_MAX_BONUS_RADIUS * (1 - Math.exp(-MAGNET_GROWTH_RATE * lvl));
}

export function getMaxTowCapacity(state: GameState): number {
  const lvl = Math.max(0, state.upgrades.chain - 1);
  const tier = getTruckTierInfo(state).current;
  const bonus = Math.min(
    CHAIN_MAX_CAPACITY - CHAIN_BASE_CAPACITY,
    Math.floor(lvl * 0.55) + (lvl >= 1 ? 1 : 0),
  );
  return Math.min(CHAIN_MAX_CAPACITY, CHAIN_BASE_CAPACITY + bonus) + tier.bonusCapacity;
}

export function getCrusherMultiplier(state: GameState): number {
  return 1 + (state.upgrades.crusher - 1) * CRUSHER_MULT_PER_LEVEL;
}

export function getTruckTierInfo(state: GameState): {
  tierIndex: number;
  current: TruckTier;
  next: TruckTier | null;
  progress: number;
} {
  let tierIndex = 0;
  for (let i = TRUCK_TIERS.length - 1; i >= 0; i--) {
    if (state.wrecksCrushed >= TRUCK_TIERS[i].requiredCrushes) {
      tierIndex = i;
      break;
    }
  }
  const current = TRUCK_TIERS[tierIndex];
  const next = TRUCK_TIERS[tierIndex + 1] ?? null;
  if (!next) {
    return { tierIndex, current, next: null, progress: 1 };
  }
  const span = Math.max(1, next.requiredCrushes - current.requiredCrushes);
  const progress = Math.max(
    0,
    Math.min(1, (state.wrecksCrushed - current.requiredCrushes) / span),
  );
  return { tierIndex, current, next, progress };
}

export function tryPurchaseUpgrade(
  state: GameState,
  key: UpgradeKey,
): { purchased: boolean; newLevel: number; cost: number; capped: boolean } {
  const currentLevel = state.upgrades[key];
  const cap = getUpgradeCap(state);
  const cost = getUpgradeCost(key, currentLevel);
  if (currentLevel >= cap) {
    return { purchased: false, newLevel: currentLevel, cost, capped: true };
  }
  if (state.cash < cost) {
    return { purchased: false, newLevel: currentLevel, cost, capped: false };
  }
  state.cash -= cost;
  state.upgrades[key] = currentLevel + 1;
  saveGameState(state);
  return { purchased: true, newLevel: state.upgrades[key], cost, capped: false };
}

export function saveGameState(state: GameState): void {
  portal.setStorageItem(SAVE_KEY, JSON.stringify({ version: SAVE_VERSION, ...state }));
}

// ---- Load: read -> migrate -> sanitize ------------------------------------

type RawSave = Record<string, unknown>;

const MIGRATIONS: Record<number, (save: RawSave) => RawSave> = {
  1: (save) => {
    if (typeof save.unlockedZones !== 'number' && typeof save.unlockedZoneIndex === 'number') {
      save.unlockedZones = save.unlockedZoneIndex + 1;
    }
    delete save.unlockedZoneIndex;
    return save;
  },
};

function readRawSave(): RawSave | null {
  for (const key of [SAVE_KEY, ...LEGACY_SAVE_KEYS]) {
    const raw = portal.getStorageItem(key);
    if (!raw) continue;
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as RawSave;
    }
  }
  return null;
}

function migrate(save: RawSave): RawSave {
  let version = typeof save.version === 'number' ? Math.floor(save.version) : 1;
  while (version < SAVE_VERSION) {
    const step = MIGRATIONS[version];
    if (step) save = step(save);
    version += 1;
  }
  save.version = SAVE_VERSION;
  return save;
}

function num(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function int(value: unknown, fallback: number, min: number, max: number): number {
  return Math.floor(num(value, fallback, min, max));
}

function sanitize(save: RawSave): GameState {
  const defaults = createGameState();
  const BIG = Number.MAX_SAFE_INTEGER;

  const rawUpgrades =
    save.upgrades && typeof save.upgrades === 'object' ? (save.upgrades as RawSave) : {};
  const upgrades = { ...defaults.upgrades };
  for (const key of UPGRADE_KEYS) {
    upgrades[key] = int(rawUpgrades[key], 1, 1, UPGRADE_ABSOLUTE_MAX_LEVEL);
  }

  const today = getLocalDateKey();
  const rawDaily = save.daily && typeof save.daily === 'object' ? (save.daily as RawSave) : null;
  const rawClaimed = Array.isArray(rawDaily?.claimedIds)
    ? rawDaily.claimedIds.filter((id): id is string => typeof id === 'string')
    : [];
  const daily =
    rawDaily && rawDaily.dateKey === today
      ? {
          dateKey: today,
          crushedToday: int(rawDaily.crushedToday, 0, 0, BIG),
          maxHaulToday: int(rawDaily.maxHaulToday, 0, 0, 999),
          reachedZone2: rawDaily.reachedZone2 === true,
          claimedIds: rawClaimed,
        }
      : createDailyState(today);

  const unlockedZones = int(save.unlockedZones, 1, 1, 4);

  return {
    cash: int(save.cash, 0, 0, BIG),
    totalEarned: int(save.totalEarned, 0, 0, BIG),
    wrecksCrushed: int(save.wrecksCrushed, 0, 0, BIG),
    zoneIndex: int(save.zoneIndex, 0, 0, unlockedZones - 1),
    unlockedZones,
    zoneProgress: num(save.zoneProgress, 0, 0, 1),
    upgrades,
    daily,
  };
}

export function loadGameState(): GameState {
  try {
    const raw = readRawSave();
    if (!raw) return createGameState();
    const state = sanitize(migrate(raw));
    saveGameState(state);
    return state;
  } catch {
    return createGameState();
  }
}
