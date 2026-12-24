// Runs the web game's own code and prints the numbers the Rive port is tested against.
import * as S from '../../src/state';
import { createTruck, stepTruck } from '../../src/physics/truck';
import { stepChain, type WreckVehicle } from '../../src/physics/chain';
import { createPads, updatePads } from '../../src/world/pads';
import { createWorldZones } from '../../src/world/zones';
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
const levels = [1, 2, 3, 4];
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

console.log('// Generated by tools/golden.mjs from ../src. Do not edit.\n' + out.join('\n\n'));
