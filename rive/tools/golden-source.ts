// Runs the web game's own code and prints the numbers the Rive port is tested against.
import * as S from '../../src/state';
import { createTruck, stepTruck } from '../../src/physics/truck';
import { stepChain, type WreckVehicle } from '../../src/physics/chain';
import { createPads, updatePads } from '../../src/world/pads';
import { ZONES, advanceZoneProgress, checkCrateSmashes, createWorldZones, isOnHighwayBoost } from '../../src/world/zones';
import { createDrones, updateDrones } from '../../src/world/drones';
import { DRONE_COSTS } from '../../src/config';
import { createRivalBots, getTargetBotCount, updateRivalBots, type RivalBot } from '../../src/world/bots';
import type { GameState } from '../../src/state';

const keys = ['engine', 'magnet', 'chain', 'crusher'] as const;
const out: string[] = [];
const emit = (name: string, values: number[]) =>
  out.push(`export const ${name}: f64[] = [\n${values.map((v) => `    ${Number.isInteger(v) ? v + '.0' : v},`).join('\n')}\n];`);

const at = (level: number, crushed = 0) => {
  const s = S.createGameState();
  for (const k of keys) s.upgrades[k] = level;
  s.wrecksCrushed = crushed;
  return s;
};
const levels = Array.from({ length: 12 }, (_, i) => i + 1);
const crushed = [0, 20, 60, 130];

emit('COSTS', keys.flatMap((k) => levels.map((l) => S.getUpgradeCost(k, l))));
emit('MAX_SPEED', crushed.flatMap((c) => levels.map((l) => S.getTruckMaxSpeed(at(l, c)))));
emit('ACCEL', levels.map((l) => S.getTruckAccel(at(l))));
emit('MAGNET', levels.map((l) => S.getMagnetRadius(at(l))));
emit('CAPACITY', crushed.flatMap((c) => levels.map((l) => S.getMaxTowCapacity(at(l, c)))));
emit('CRUSHER_MULT', levels.map((l) => S.getCrusherMultiplier(at(l))));

const wreck = (id: number, x: number, y: number, weight: number, value: number): WreckVehicle => ({
  id, kind: 'sedan', zoneIndex: 0, x, y, prevX: x, prevY: y, vx: 0, vy: 0, angle: 0, prevAngle: 0,
  width: 34, height: 20, weight, value, color: '#fff', chained: true,
});

// 4 s of driving with three wrecks in tow: straight, boosted diagonal, coast, hard reverse into a wall.
{
  const t = createTruck(600, 600);
  const chain = [wreck(1, 560, 620, 1, 15), wreck(2, 530, 640, 1.6, 28), wreck(3, 500, 600, 1, 15)];
  const track: number[] = [];
  for (let i = 0; i < 240; i++) {
    const input = i < 60 ? { x: 1, y: 0 } : i < 120 ? { x: 0.6, y: -0.8 } : i < 150 ? { x: 0, y: 0 } : { x: -1, y: 0 };
    const boost = i >= 60 && i < 120;
    const s = at(2);
    stepTruck(t, input, 1 / 60, S.getTruckMaxSpeed(s), S.getTruckAccel(s), 1, 3.6,
      { width: 1200, height: 1200 }, boost ? 1.45 : 1, boost ? 0.5 : 1);
    stepChain(t, chain, 1 / 60, (i + 1) / 60);
    if (i % 20 === 19) {
      track.push(t.x, t.y, t.vx, t.vy, t.angle);
      for (const w of chain) track.push(w.x, w.y, w.angle);
    }
  }
  emit('TRACK', track);
}

// Payouts from the real pad code: sedans and pickups alternating, by haul size and crusher level.
{
  const pays: number[] = [];
  for (const [lvl, count] of [[1, 1], [1, 2], [2, 1], [2, 3], [4, 2], [4, 4]]) {
    const s = at(lvl);
    const zones = createWorldZones(1);
    const t = createTruck(485, 600);
    const chain = Array.from({ length: count }, (_, i) => wreck(900 + i, 480, 600, 1, i % 2 ? 28 : 15));
    updatePads(createPads(), t, chain, zones, s, 1 / 60);
    pays.push(lvl, count, s.cash);
  }
  emit('PAYOUTS', pays);
}

// Rivals. Wrecks sit at fixed places and nothing respawns, so a run is the same every time.
const spread = (n: number, chained: boolean, spots: number[][]) => spots.slice(0, n).map(([x, y], i) => {
  const w = wreck(i + 1, x, y, 1, 15);
  w.chained = chained;
  return w;
});
interface Rig { bots: RivalBot[]; truck: ReturnType<typeof createTruck>; chain: WreckVehicle[]; zones: ReturnType<typeof createWorldZones>; state: GameState; events: number[] }
const rig = (unlocked: number, tx: number, ty: number, loose: WreckVehicle[], chain: WreckVehicle[]): Rig => {
  const state = at(1);
  state.unlockedZones = unlocked;
  const zones = createWorldZones(1);
  zones.wrecks = [...chain, ...loose];
  return { bots: createRivalBots(unlocked), truck: createTruck(tx, ty), chain, zones, state, events: [] };
};
const CRUSHED = 1, STUNNED = 2, HIT_PLAYER = 3, BUMP = 4, STOLE = 5;
const stepRivals = (r: Rig, boost = false, invuln = 0) =>
  updateRivalBots(r.bots, r.truck, r.chain, r.zones, createPads(), r.state, new Set(), boost, invuln, 1 / 60,
    () => r.events.push(CRUSHED), () => r.events.push(STUNNED), () => r.events.push(HIT_PLAYER),
    () => r.events.push(BUMP), () => r.events.push(STOLE));

emit('RIVAL_SPAWNS', [1, 2, 3, 4].flatMap((z) => createRivalBots(z).flatMap((b) => [z, getTargetBotCount(z), b.x, b.y, b.maxCapacity])));
emit('ADDON_EFFECTS', [0, 1, 2, 3].flatMap((l) => {
  const s = at(1);
  s.addons = { armor: l, bullbar: l, winch: l, turbo: l };
  return [S.getPlayerStunDuration(s), S.getRivalStunDuration(s), S.getRamPowerMultiplier(s, false), S.getRamPowerMultiplier(s, true), S.getWinchDragMultiplier(s)];
}));
{
  // One rival clears a yard: catches three, hauls them to the crusher, goes back for the rest.
  const r = rig(1, 60, 1140, spread(5, false, [[300, 300], [820, 200], [1050, 700], [700, 1000], [250, 900]]), []);
  const track: number[] = [];
  for (let i = 0; i < 1200; i++) {
    stepRivals(r);
    if (i % 60 === 59) track.push(r.bots[0].x, r.bots[0].y, r.bots[0].angle, r.bots[0].chainedIds.length, r.zones.wrecks.length, r.zones.wrecks[0].x, r.zones.wrecks[0].y);
  }
  emit('RIVAL_HARVEST', track);
}
{
  // The player stands still with two wrecks in tow: the rival comes for the last one.
  const r = rig(1, 600, 300, [], spread(2, true, [[640, 300], [674, 300]]));
  const track: number[] = [];
  for (let i = 0; i < 90; i++) {
    stepRivals(r);
    if (i % 10 === 9) track.push(r.bots[0].x, r.bots[0].y, r.bots[0].huntingPlayer ? 1 : 0, r.chain.length, r.bots[0].chainedIds.length);
  }
  emit('RIVAL_STEAL', track);
}
{
  // Player speed x, rival speed x, boosting, invulnerable; then what happened and how both move after.
  const rows: number[] = [];
  for (const [pv, bv, boost, invuln] of [[200, -150, 0, 0], [100, -150, 0, 0], [100, -150, 1, 0], [90, -80, 0, 0], [100, -150, 0, 1], [0, -86, 0, 0], [0, -84, 0, 0], [96, -96, 0, 0], [95, -50, 0, 0]]) {
    const r = rig(1, 600, 300, spread(2, false, [[60, 60], [60, 90]]), []);
    r.truck.vx = pv;
    Object.assign(r.bots[0], { x: 640, y: 310, vx: bv, chainedIds: [1, 2] });
    stepRivals(r, boost === 1, invuln);
    const b = r.bots[0];
    rows.push(pv, bv, boost, invuln, r.events[0] ?? 0, r.truck.x, r.truck.y, r.truck.vx, r.truck.vy, b.x, b.y, b.vx, b.vy, b.stunSec, b.chainedIds.length);
  }
  emit('RIVAL_RAMS', rows);
}

{
  // A golden wreck is worth a detour and an immediate trip to the crusher; the player's draws a rival from further away.
  const w = spread(3, false, [[820, 260], [500, 260], [1000, 900]]);
  w[1].golden = true;
  const r = rig(1, 60, 1140, w, []);
  const track: number[] = [];
  for (let i = 0; i < 480; i++) {
    stepRivals(r);
    if (i % 60 === 59) track.push(r.bots[0].x, r.bots[0].y, r.bots[0].chainedIds.length, r.zones.wrecks.length);
  }
  const lure = rig(1, 300, 300, [], spread(1, true, [[340, 300]]));
  lure.zones.wrecks[0].golden = true;
  stepRivals(lure);
  track.push(lure.bots[0].huntingPlayer ? 1 : 0, lure.bots[0].vx, lure.bots[0].vy, 0);
  emit('RIVAL_GOLD', track);
}
{
  // With three zones open a full rival takes its load to whichever drop-off is nearer.
  const r = rig(3, 60, 1140, spread(3, false, [[60, 60], [90, 60], [120, 60]]), []);
  r.bots.length = 1;
  Object.assign(r.bots[0], { x: 2000, y: 300, chainedIds: [1, 2, 3] });
  const track: number[] = [];
  for (let i = 0; i < 60; i++) stepRivals(r);
  track.push(r.bots[0].x, r.bots[0].y);
  emit('RIVAL_CHUTE', track);
}

emit('ZONE_RULES', ZONES.flatMap((z) => [z.unlockCost, z.crushesToUnlock, ...z.spawnTable.flatMap((t) => [t.weight, t.value, t.width, t.height, t.spawnWeight])]));
emit('ZONE_CAPS', [1, 2, 3, 4].map((z) => { const s = at(1); s.unlockedZones = z; return S.getUpgradeCap(s); }));
{
  // Open zones, progress, cash earned so far, wrecks crushed now; then open zones and progress after.
  const rows: number[] = [];
  for (const [zones, progress, earned, count] of [[1, 0, 0, 1], [1, 0.5, 2999, 45], [1, 0.5, 3000, 45], [1, 0.98, 5000, 1], [1, 0.99, 5000, 1],
    [2, 0.9, 37999, 30], [2, 0.9, 38000, 30], [3, 0, 280000, 360], [3, 0, 279999, 360], [4, 0.2, 999999, 5]]) {
    const s = at(1);
    Object.assign(s, { unlockedZones: zones, zoneProgress: progress, totalEarned: earned });
    advanceZoneProgress(s, createWorldZones(1), count);
    rows.push(zones, progress, earned, count, s.unlockedZones, s.zoneProgress);
  }
  emit('GATES', rows);
}
emit('SPEED_STRIP', [[1300, 600, 1], [1300, 600, 2], [1199, 600, 2], [1200, 504, 2], [1300, 503, 2], [2400, 694, 2], [2401, 600, 3], [1800, 695, 2]]
  .flatMap(([x, y, z]) => [x, y, z, isOnHighwayBoost(x, y, z) ? 1 : 0]));
{
  // Hauls paid at the dock chute, which opens with zone 3.
  const pays: number[] = [];
  for (const zones of [2, 3]) {
    const s = at(3);
    s.unlockedZones = zones;
    const chain = [wreck(1, 0, 0, 1, 175), wreck(2, 0, 0, 1, 320)];
    updatePads(createPads(), createTruck(2545, 600), chain, createWorldZones(1), s, 1 / 60);
    pays.push(zones, s.cash);
  }
  emit('CHUTE_PAYOUTS', pays);
}
{
  // Two drones clear a yard of four wrecks.
  const s = at(2);
  s.unlockedZones = 2;
  const zones = createWorldZones(1);
  zones.wrecks = spread(4, false, [[300, 300], [900, 300], [1500, 900], [700, 1000]]);
  const drones = createDrones(2);
  const track: number[] = [];
  for (let i = 0; i < 1200; i++) {
    updateDrones(drones, zones, createPads(), s, 1 / 60, () => {}, new Set());
    if (i % 60 === 59) track.push(drones[0].x, drones[0].y, drones[1].x, drones[1].y, zones.wrecks.length, s.cash, s.zoneProgress);
  }
  emit('DRONES', track);
}
emit('DRONE_PRICES', [...DRONE_COSTS]);
{
  // Zone, crusher level, distance from the truck; then the cash for smashing a crate, 0 if it holds.
  const rows: number[] = [];
  for (const [zone, lvl, distance] of [[0, 1, 36], [0, 1, 37], [1, 1, 20], [2, 3, 20], [3, 4, 20]]) {
    const s = at(lvl);
    const zones = createWorldZones(1);
    zones.crates = [{ id: 1, zoneIndex: zone, x: 600 + distance, y: 300, size: 22, value: [10, 28, 75, 220][zone], color: '' }];
    checkCrateSmashes(zones, createTruck(600, 300), [], s, () => {});
    rows.push(zone, lvl, distance, s.cash);
  }
  // The same with a towed sedan swinging past at this distance.
  for (const distance of [29, 30]) {
    const s = at(1);
    const zones = createWorldZones(1);
    zones.crates = [{ id: 1, zoneIndex: 0, x: 600 + distance, y: 300, size: 22, value: 10, color: '' }];
    checkCrateSmashes(zones, createTruck(100, 100), [wreck(1, 600, 300, 1, 15)], s, () => {});
    rows.push(0, 1, distance, s.cash);
  }
  emit('CRATES', rows);
}
emit('ROCKET', [0, 1, 2, 3].flatMap((prestige) => {
  const s = at(3);
  s.prestigeLevel = prestige;
  return [...[0, 1, 2].map((stage) => { s.megaProjectStage = stage; return S.getMegaProjectCost(s)!; }), S.getCrusherMultiplier(s)];
}));

console.log('// Generated by tools/golden.mjs from ../src. Do not edit.\n' + out.join('\n\n'));
