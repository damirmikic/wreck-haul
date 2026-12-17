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
}

export interface TruckTier {
  id: string;
  name: string;
  requiredCrushes: number;
  bodyScale: number;
  color: string;
}

export const TRUCK_TIERS: TruckTier[] = [
  { id: 'scout', name: 'Scout Rig', requiredCrushes: 0, bodyScale: 1.0, color: '#f59e0b' },
  { id: 'iron', name: 'Iron Hauler', requiredCrushes: 10, bodyScale: 1.12, color: '#ea580c' },
  { id: 'monster', name: 'Monster Hauler', requiredCrushes: 30, bodyScale: 1.24, color: '#dc2626' },
  { id: 'titan', name: 'Titan Rig', requiredCrushes: 65, bodyScale: 1.36, color: '#a855f7' },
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

const STORAGE_KEY = 'wreck_haul_save_v1';

const BASE_COSTS: Record<UpgradeKey, number> = {
  engine: 25,
  magnet: 30,
  chain: 40,
  crusher: 35,
};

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

export function getUpgradeCost(key: UpgradeKey, level: number): number {
  return Math.round(BASE_COSTS[key] * Math.pow(1.45, level - 1));
}

export function getTruckMaxSpeed(state: GameState): number {
  return 240 + (state.upgrades.engine - 1) * 28;
}

export function getTruckTorque(state: GameState): number {
  return 520 + (state.upgrades.engine - 1) * 85;
}

export function getMagnetRadius(state: GameState): number {
  return 90 + (state.upgrades.magnet - 1) * 18;
}

export function getMaxTowCapacity(state: GameState): number {
  return 1 + state.upgrades.chain;
}

export function getCrusherMultiplier(state: GameState): number {
  return 1 + (state.upgrades.crusher - 1) * 0.25;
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
): { purchased: boolean; newLevel: number; cost: number } {
  const currentLevel = state.upgrades[key];
  const cost = getUpgradeCost(key, currentLevel);
  if (state.cash < cost) {
    return { purchased: false, newLevel: currentLevel, cost };
  }
  state.cash -= cost;
  state.upgrades[key] = currentLevel + 1;
  saveGameState(state);
  return { purchased: true, newLevel: state.upgrades[key], cost };
}

export function saveGameState(state: GameState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Safe fallback for sandboxed/private iframes on portals
  }
}

export function loadGameState(): GameState {
  const defaults = createGameState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<GameState> & { unlockedZoneIndex?: number };
    const migratedUnlocked =
      typeof parsed.unlockedZones === 'number'
        ? parsed.unlockedZones
        : typeof parsed.unlockedZoneIndex === 'number'
          ? parsed.unlockedZoneIndex + 1
          : defaults.unlockedZones;

    const today = getLocalDateKey();
    const savedDaily = parsed.daily;
    const daily =
      savedDaily && savedDaily.dateKey === today
        ? {
            dateKey: today,
            crushedToday: Number(savedDaily.crushedToday) || 0,
            maxHaulToday: Number(savedDaily.maxHaulToday) || 0,
            reachedZone2: Boolean(savedDaily.reachedZone2),
          }
        : createDailyState(today);

    return {
      ...defaults,
      ...parsed,
      zoneIndex: Math.max(0, Math.min(3, parsed.zoneIndex ?? defaults.zoneIndex)),
      unlockedZones: Math.max(1, Math.min(4, migratedUnlocked)),
      zoneProgress: Math.max(0, Math.min(1, parsed.zoneProgress ?? defaults.zoneProgress)),
      upgrades: {
        ...defaults.upgrades,
        ...(parsed.upgrades ?? {}),
      },
      daily,
    };
  } catch {
    return defaults;
  }
}
