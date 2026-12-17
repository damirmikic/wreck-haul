import type { WreckVehicle } from '../physics/chain';
import type { GameState } from '../state';

export interface WreckArchetype {
  kind: string;
  weight: number;
  value: number;
  width: number;
  height: number;
  color: string;
  spawnWeight: number;
}

export interface BiomeDef {
  id: string;
  name: string;
  groundColor: string;
  accentColor: string;
  unlockCost: number;
  crushesToUnlock: number;
  bounds: { x: number; y: number; width: number; height: number };
  spawnTable: WreckArchetype[];
}

export interface WorldZones {
  biomes: BiomeDef[];
  wrecks: WreckVehicle[];
  nextWreckId: number;
  worldWidth: number;
  worldHeight: number;
}

export const ZONE_WIDTH = 1200;
export const ZONE_HEIGHT = 1200;
export const WRECKS_PER_ZONE = 10;

export const ZONES: BiomeDef[] = [
  {
    id: 'scrapyard',
    name: 'Rusty Scrapyard',
    groundColor: '#2a2623',
    accentColor: '#d97706',
    unlockCost: 0,
    crushesToUnlock: 0,
    bounds: { x: 0, y: 0, width: ZONE_WIDTH, height: ZONE_HEIGHT },
    spawnTable: [
      { kind: 'sedan', weight: 1.0, value: 15, width: 34, height: 20, color: '#a85a44', spawnWeight: 60 },
      { kind: 'pickup', weight: 1.6, value: 28, width: 40, height: 22, color: '#5c7a89', spawnWeight: 40 },
    ],
  },
  {
    id: 'highway',
    name: 'Desert Highway',
    groundColor: '#4c3e2e',
    accentColor: '#f59e0b',
    unlockCost: 180,
    crushesToUnlock: 8,
    bounds: { x: ZONE_WIDTH, y: 0, width: ZONE_WIDTH, height: ZONE_HEIGHT },
    spawnTable: [
      { kind: 'muscle', weight: 2.0, value: 55, width: 38, height: 22, color: '#c44536', spawnWeight: 55 },
      { kind: 'bus', weight: 3.6, value: 110, width: 58, height: 26, color: '#e9c46a', spawnWeight: 45 },
    ],
  },
  {
    id: 'industrial',
    name: 'Industrial Docks',
    groundColor: '#243038',
    accentColor: '#38bdf8',
    unlockCost: 900,
    crushesToUnlock: 14,
    bounds: { x: ZONE_WIDTH * 2, y: 0, width: ZONE_WIDTH, height: ZONE_HEIGHT },
    spawnTable: [
      { kind: 'forklift', weight: 3.2, value: 175, width: 38, height: 26, color: '#e09f3e', spawnWeight: 45 },
      { kind: 'container', weight: 5.2, value: 320, width: 64, height: 28, color: '#2a9d8f', spawnWeight: 55 },
    ],
  },
  {
    id: 'military',
    name: 'Boneyard Proving Grounds',
    groundColor: '#2e3326',
    accentColor: '#84cc16',
    unlockCost: 3500,
    crushesToUnlock: 20,
    bounds: { x: ZONE_WIDTH * 3, y: 0, width: ZONE_WIDTH, height: ZONE_HEIGHT },
    spawnTable: [
      { kind: 'humvee', weight: 4.8, value: 520, width: 46, height: 26, color: '#586f49', spawnWeight: 50 },
      { kind: 'tank', weight: 7.5, value: 980, width: 66, height: 36, color: '#414833', spawnWeight: 50 },
    ],
  },
];

// Alias for existing imports
export const BIOMES = ZONES;

function pickArchetype(table: WreckArchetype[]): WreckArchetype {
  const total = table.reduce((sum, item) => sum + item.spawnWeight, 0);
  let roll = Math.random() * total;
  for (const item of table) {
    roll -= item.spawnWeight;
    if (roll <= 0) return item;
  }
  return table[0];
}

export function spawnZoneWreck(world: WorldZones, zoneIndex: number): WreckVehicle {
  const clampedZone = Math.max(0, Math.min(ZONES.length - 1, zoneIndex));
  const biome = ZONES[clampedZone];
  const arch = pickArchetype(biome.spawnTable);

  const margin = 90;
  let x = biome.bounds.x + margin + Math.random() * (biome.bounds.width - margin * 2);
  let y = biome.bounds.y + margin + Math.random() * (biome.bounds.height - margin * 2);

  // Keep zone 0 spawns outside the central crusher/upgrade-pad base area
  if (clampedZone === 0) {
    const dx = x - 600;
    const dy = y - 640;
    if (Math.hypot(dx, dy) < 220) {
      const angle = Math.atan2(dy, dx) || Math.random() * Math.PI * 2;
      x = Math.max(margin, Math.min(ZONE_WIDTH - margin, 600 + Math.cos(angle) * 260));
      y = Math.max(margin, Math.min(ZONE_HEIGHT - margin, 640 + Math.sin(angle) * 260));
    }
  }

  const wreck: WreckVehicle = {
    id: world.nextWreckId++,
    kind: arch.kind,
    zoneIndex: clampedZone,
    x,
    y,
    vx: 0,
    vy: 0,
    angle: Math.random() * Math.PI * 2,
    width: arch.width,
    height: arch.height,
    weight: arch.weight,
    value: arch.value,
    color: arch.color,
    chained: false,
  };

  world.wrecks.push(wreck);
  return wreck;
}

export function populateZoneWrecks(world: WorldZones, zoneIndex: number): void {
  const existing = world.wrecks.filter((w) => w.zoneIndex === zoneIndex).length;
  for (let i = existing; i < WRECKS_PER_ZONE; i++) {
    spawnZoneWreck(world, zoneIndex);
  }
}

export function createWorldZones(unlockedZones = 1): WorldZones {
  const world: WorldZones = {
    biomes: ZONES,
    wrecks: [],
    nextWreckId: 1,
    worldWidth: ZONE_WIDTH * ZONES.length,
    worldHeight: ZONE_HEIGHT,
  };

  const count = Math.max(1, Math.min(ZONES.length, unlockedZones));
  for (let z = 0; z < count; z++) {
    populateZoneWrecks(world, z);
  }

  return world;
}

/**
 * Advances zoneProgress on crush and opens the next biome gate once both
 * zoneProgress >= 1 and totalEarned >= nextZone.unlockCost are met.
 */
export function advanceZoneProgress(
  state: GameState,
  world: WorldZones,
  crushedCount: number,
): BiomeDef | null {
  if (state.unlockedZones >= ZONES.length) {
    state.zoneProgress = 1;
    return null;
  }

  const nextZone = ZONES[state.unlockedZones];
  const stepPerCrush = 1 / Math.max(1, nextZone.crushesToUnlock);
  state.zoneProgress = Math.min(1, state.zoneProgress + crushedCount * stepPerCrush);

  if (state.zoneProgress >= 1 && state.totalEarned >= nextZone.unlockCost) {
    state.unlockedZones += 1;
    state.zoneProgress = state.unlockedZones >= ZONES.length ? 1 : 0;
    populateZoneWrecks(world, state.unlockedZones - 1);
    return nextZone;
  }

  return null;
}
