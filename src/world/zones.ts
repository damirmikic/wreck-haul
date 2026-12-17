import {
  CRUSHER_RECT,
  RESPAWN_DELAY_MAX_SEC,
  RESPAWN_DELAY_MIN_SEC,
  RESPAWN_SAFE_BUFFER,
  WRECKS_PER_ZONE,
  ZONE_HEIGHT,
  ZONE_WIDTH,
} from '../config';
import type { WreckVehicle } from '../physics/chain';
import type { GameState } from '../state';

export { ZONE_HEIGHT, ZONE_WIDTH, WRECKS_PER_ZONE };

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

export interface PendingRespawn {
  zoneIndex: number;
  remainingSec: number;
}

export interface WorldZones {
  biomes: BiomeDef[];
  wrecks: WreckVehicle[];
  pendingRespawns: PendingRespawn[];
  nextWreckId: number;
  worldWidth: number;
  worldHeight: number;
}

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
    unlockCost: 3000,
    crushesToUnlock: 90,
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
    unlockCost: 38000,
    crushesToUnlock: 210,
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
    unlockCost: 280000,
    crushesToUnlock: 360,
    bounds: { x: ZONE_WIDTH * 3, y: 0, width: ZONE_WIDTH, height: ZONE_HEIGHT },
    spawnTable: [
      { kind: 'humvee', weight: 4.8, value: 520, width: 46, height: 26, color: '#586f49', spawnWeight: 50 },
      { kind: 'tank', weight: 7.5, value: 980, width: 66, height: 36, color: '#414833', spawnWeight: 50 },
    ],
  },
];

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

export interface SafeSpawnContext {
  truckX: number;
  truckY: number;
  minDistFromTruck: number;
}

export function spawnZoneWreck(
  world: WorldZones,
  zoneIndex: number,
  safe?: SafeSpawnContext,
): WreckVehicle {
  const clampedZone = Math.max(0, Math.min(ZONES.length - 1, zoneIndex));
  const biome = ZONES[clampedZone];
  const arch = pickArchetype(biome.spawnTable);

  const margin = 90;
  const crusherCenterX = CRUSHER_RECT.x + CRUSHER_RECT.width / 2;
  const crusherCenterY = CRUSHER_RECT.y + CRUSHER_RECT.height / 2;
  const minDistFromCrusher = Math.max(260, (safe?.minDistFromTruck ?? 0));

  let x = biome.bounds.x + margin;
  let y = biome.bounds.y + margin;

  // Try up to 18 random positions to stay outside both truck magnet range and base/crusher
  for (let attempt = 0; attempt < 18; attempt++) {
    const cx = biome.bounds.x + margin + Math.random() * (biome.bounds.width - margin * 2);
    const cy = biome.bounds.y + margin + Math.random() * (biome.bounds.height - margin * 2);
    x = cx;
    y = cy;

    const tooCloseToBase =
      clampedZone === 0 &&
      (Math.hypot(cx - 600, cy - 660) < 250 ||
        Math.hypot(cx - crusherCenterX, cy - crusherCenterY) < minDistFromCrusher);

    const tooCloseToTruck =
      safe !== undefined && Math.hypot(cx - safe.truckX, cy - safe.truckY) < safe.minDistFromTruck;

    if (!tooCloseToBase && !tooCloseToTruck) break;
  }

  const spawnAngle = Math.random() * Math.PI * 2;
  const wreck: WreckVehicle = {
    id: world.nextWreckId++,
    kind: arch.kind,
    zoneIndex: clampedZone,
    x,
    y,
    prevX: x,
    prevY: y,
    vx: 0,
    vy: 0,
    angle: spawnAngle,
    prevAngle: spawnAngle,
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

export function queueZoneRespawn(world: WorldZones, zoneIndex: number): void {
  const delay =
    RESPAWN_DELAY_MIN_SEC + Math.random() * (RESPAWN_DELAY_MAX_SEC - RESPAWN_DELAY_MIN_SEC);
  world.pendingRespawns.push({ zoneIndex, remainingSec: delay });
}

export function updateZoneRespawns(
  world: WorldZones,
  truckX: number,
  truckY: number,
  magnetReach: number,
  dt: number,
): void {
  const minDistFromTruck = magnetReach + RESPAWN_SAFE_BUFFER;
  for (let i = world.pendingRespawns.length - 1; i >= 0; i--) {
    const entry = world.pendingRespawns[i];
    entry.remainingSec -= dt;
    if (entry.remainingSec <= 0) {
      world.pendingRespawns.splice(i, 1);
      spawnZoneWreck(world, entry.zoneIndex, {
        truckX,
        truckY,
        minDistFromTruck,
      });
    }
  }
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
    pendingRespawns: [],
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
