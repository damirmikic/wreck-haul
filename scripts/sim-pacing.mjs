/**
 * Lightweight pacing simulator for Scrap Hauler economy tuning.
 * Run with: node scripts/sim-pacing.mjs
 */

const UPGRADE_CAP_BY_ZONE = [4, 7, 10, 12];
const BASE_COSTS = { engine: 30, magnet: 35, chain: 45, crusher: 40 };
const COST_GROWTH = 1.65;

const ZONES = [
  { name: 'Rusty Scrapyard', unlockCost: 0, crushes: 0, avgVal: 20.2, avgWeight: 1.24, avgRoundTripPx: 920 },
  { name: 'Desert Highway', unlockCost: 3000, crushes: 90, avgVal: 79.8, avgWeight: 2.72, avgRoundTripPx: 2550 },
  { name: 'Industrial Docks', unlockCost: 38000, crushes: 210, avgVal: 254.8, avgWeight: 4.30, avgRoundTripPx: 4950 },
  { name: 'Boneyard Proving Grounds', unlockCost: 280000, crushes: 360, avgVal: 750.0, avgWeight: 6.15, avgRoundTripPx: 7350 },
];

function getCost(key, lvl) {
  return Math.round(BASE_COSTS[key] * Math.pow(COST_GROWTH, lvl - 1));
}
function getMaxSpeed(eng) {
  return 240 + 24 * Math.pow(eng - 1, 0.82);
}
function getCapacity(chn) {
  const lvl = chn - 1;
  return Math.min(8, 2 + Math.min(6, Math.floor(lvl * 0.55) + (lvl >= 1 ? 1 : 0)));
}
function getCrusherMult(crs) {
  return 1 + (crs - 1) * 0.28;
}

const state = {
  cash: 0,
  totalEarned: 0,
  crushed: 0,
  unlockedZones: 1,
  zoneProgress: 0,
  upgrades: { engine: 1, magnet: 1, chain: 1, crusher: 1 },
};

let elapsedSec = 0;
let trips = 0;

console.log('--- Scrap Hauler Pacing Simulation ---');
while (state.unlockedZones < 4 && elapsedSec < 7200) {
  const activeZone = ZONES[state.unlockedZones - 1];
  const cap = getCapacity(state.upgrades.chain);
  const speed = getMaxSpeed(state.upgrades.engine);
  const effectiveWeight = (cap * activeZone.avgWeight) / (1 + (state.upgrades.engine - 1) * 0.14);
  const drag = Math.max(0.45, 1 / (1 + effectiveWeight * 0.085));

  // Outbound at ~92% speed + return at dragged speed + 3.5s magnet sweep overhead
  const outTime = (activeZone.avgRoundTripPx * 0.5) / (speed * 0.92);
  const backTime = (activeZone.avgRoundTripPx * 0.5) / (speed * drag);
  const tripSec = outTime + backTime + 3.5;

  elapsedSec += tripSec;
  trips += 1;

  const payout = Math.round(cap * activeZone.avgVal * getCrusherMult(state.upgrades.crusher));
  state.cash += payout;
  state.totalEarned += payout;
  state.crushed += cap;

  // Buy cheapest affordable upgrade under current zone cap
  const padCap = UPGRADE_CAP_BY_ZONE[state.unlockedZones - 1];
  let bought = true;
  while (bought) {
    bought = false;
    const candidates = Object.keys(state.upgrades)
      .filter((k) => state.upgrades[k] < padCap)
      .map((k) => ({ k, cost: getCost(k, state.upgrades[k]) }))
      .sort((a, b) => a.cost - b.cost);
    if (candidates.length > 0 && state.cash >= candidates[0].cost) {
      state.cash -= candidates[0].cost;
      state.upgrades[candidates[0].k] += 1;
      bought = true;
    }
  }

  // Zone unlock check
  const nextZone = ZONES[state.unlockedZones];
  state.zoneProgress = Math.min(1, state.zoneProgress + cap / nextZone.crushes);
  if (state.zoneProgress >= 1 && state.totalEarned >= nextZone.unlockCost) {
    state.unlockedZones += 1;
    state.zoneProgress = state.unlockedZones >= 4 ? 1 : 0;
    const mins = (elapsedSec / 60).toFixed(1);
    console.log(
      `Unlocked Zone ${state.unlockedZones} (${nextZone.name}) at ${mins} min | trips=${trips}, crushed=${state.crushed}, earned=$${state.totalEarned}, upgrades=${JSON.stringify(state.upgrades)}`,
    );
  }
}
