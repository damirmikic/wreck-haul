export type UpgradeKey = 'engine' | 'magnet' | 'chain' | 'crusher';

export interface UpgradeLevels {
  engine: number;
  magnet: number;
  chain: number;
  crusher: number;
}

export interface GameState {
  cash: number;
  totalEarned: number;
  wrecksCrushed: number;
  unlockedZoneIndex: number;
  upgrades: UpgradeLevels;
}

const STORAGE_KEY = 'wreck_haul_save_v1';

const BASE_COSTS: Record<UpgradeKey, number> = {
  engine: 25,
  magnet: 30,
  chain: 40,
  crusher: 35,
};

export function createGameState(): GameState {
  return {
    cash: 0,
    totalEarned: 0,
    wrecksCrushed: 0,
    unlockedZoneIndex: 0,
    upgrades: {
      engine: 1,
      magnet: 1,
      chain: 1,
      crusher: 1,
    },
  };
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
  return 1 + Math.floor((state.upgrades.chain - 1) / 2);
}

export function getCrusherMultiplier(state: GameState): number {
  return 1 + (state.upgrades.crusher - 1) * 0.25;
}

export function saveGameState(state: GameState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function loadGameState(): GameState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GameState>;
    const defaults = createGameState();
    return {
      ...defaults,
      ...parsed,
      upgrades: {
        ...defaults.upgrades,
        ...(parsed.upgrades ?? {}),
      },
    };
  } catch {
    return null;
  }
}
