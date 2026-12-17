import type { WreckVehicle } from '../physics/chain';

export interface BiomeDef {
  id: string;
  name: string;
  groundColor: string;
  unlockCost: number;
  bounds: { x: number; y: number; width: number; height: number };
  spawnTable: Array<{
    kind: string;
    weight: number;
    value: number;
    color: string;
    spawnWeight: number;
  }>;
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

export const BIOMES: BiomeDef[] = [
  {
    id: 'scrapyard',
    name: 'Rusty Scrapyard',
    groundColor: '#2a2623',
    unlockCost: 0,
    bounds: { x: 0, y: 0, width: ZONE_WIDTH, height: ZONE_HEIGHT },
    spawnTable: [
      { kind: 'sedan', weight: 1.0, value: 15, color: '#a85a44', spawnWeight: 60 },
      { kind: 'pickup', weight: 1.5, value: 28, color: '#5c7a89', spawnWeight: 40 },
    ],
  },
  {
    id: 'highway',
    name: 'Desert Highway',
    groundColor: '#4c3e2e',
    unlockCost: 250,
    bounds: { x: ZONE_WIDTH, y: 0, width: ZONE_WIDTH, height: ZONE_HEIGHT },
    spawnTable: [
      { kind: 'muscle', weight: 1.8, value: 55, color: '#c44536', spawnWeight: 55 },
      { kind: 'van', weight: 2.4, value: 85, color: '#d8c99b', spawnWeight: 45 },
    ],
  },
  {
    id: 'industrial',
    name: 'Industrial Docks',
    groundColor: '#243038',
    unlockCost: 1200,
    bounds: { x: ZONE_WIDTH * 2, y: 0, width: ZONE_WIDTH, height: ZONE_HEIGHT },
    spawnTable: [
      { kind: 'forklift', weight: 3.0, value: 160, color: '#e09f3e', spawnWeight: 50 },
      { kind: 'dump_truck', weight: 4.2, value: 260, color: '#6b705c', spawnWeight: 50 },
    ],
  },
  {
    id: 'military',
    name: 'Boneyard Proving Grounds',
    groundColor: '#2e3326',
    unlockCost: 5000,
    bounds: { x: ZONE_WIDTH * 3, y: 0, width: ZONE_WIDTH, height: ZONE_HEIGHT },
    spawnTable: [
      { kind: 'humvee', weight: 4.5, value: 450, color: '#586f49', spawnWeight: 60 },
      { kind: 'apc', weight: 6.5, value: 850, color: '#414833', spawnWeight: 40 },
    ],
  },
];

export function createWorldZones(): WorldZones {
  const world: WorldZones = {
    biomes: BIOMES,
    wrecks: [],
    nextWreckId: 1,
    worldWidth: ZONE_WIDTH * BIOMES.length,
    worldHeight: ZONE_HEIGHT,
  };

  // Seed initial wrecks in the starting scrapyard around the central base (600, 600)
  const starter = BIOMES[0];
  const centerX = starter.bounds.x + starter.bounds.width / 2;
  const centerY = starter.bounds.y + starter.bounds.height / 2;

  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2;
    const dist = 240 + (i % 3) * 90;
    const entry = starter.spawnTable[i % starter.spawnTable.length];
    world.wrecks.push({
      id: world.nextWreckId++,
      x: centerX + Math.cos(angle) * dist,
      y: centerY + Math.sin(angle) * dist,
      vx: 0,
      vy: 0,
      angle: angle + 0.5,
      weight: entry.weight,
      value: entry.value,
      color: entry.color,
      chained: false,
    });
  }

  return world;
}
