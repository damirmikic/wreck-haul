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

export interface WreckVehicle {
  id: number;
  zoneId: string;
  kind: string;
  x: number;
  y: number;
  angle: number;
  weight: number;
  value: number;
  color: string;
  towed: boolean;
}

export interface WorldZones {
  biomes: BiomeDef[];
  wrecks: WreckVehicle[];
  nextWreckId: number;
}

export const BIOMES: BiomeDef[] = [
  {
    id: 'scrapyard',
    name: 'Rusty Scrapyard',
    groundColor: '#2a2623',
    unlockCost: 0,
    bounds: { x: -600, y: -600, width: 1200, height: 1200 },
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
    bounds: { x: 600, y: -600, width: 1200, height: 1200 },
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
    bounds: { x: 1800, y: -600, width: 1200, height: 1200 },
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
    bounds: { x: 3000, y: -600, width: 1200, height: 1200 },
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
  };

  // Seed initial wrecks in the starting scrapyard
  const starter = BIOMES[0];
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const dist = 220 + (i % 3) * 80;
    const entry = starter.spawnTable[i % starter.spawnTable.length];
    world.wrecks.push({
      id: world.nextWreckId++,
      zoneId: starter.id,
      kind: entry.kind,
      x: Math.cos(angle) * dist,
      y: Math.sin(angle) * dist,
      angle: angle + 0.5,
      weight: entry.weight,
      value: entry.value,
      color: entry.color,
      towed: false,
    });
  }

  return world;
}
