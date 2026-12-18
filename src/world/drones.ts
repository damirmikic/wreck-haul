import type { WreckVehicle } from '../physics/chain';
import type { GameState } from '../state';
import { getCrusherMultiplier, recordCrushedCars, saveGameState } from '../state';
import type { WorldPads } from './pads';
import type { WorldZones } from './zones';
import { advanceZoneProgress, queueZoneRespawn } from './zones';

export interface HelperDrone {
  id: number;
  x: number;
  y: number;
  angle: number;
  carryingWreckId: number | null;
}

const DRONE_SPEED = 245;

export function createDrones(count: number): HelperDrone[] {
  const drones: HelperDrone[] = [];
  for (let i = 0; i < count; i++) {
    const a = (i / Math.max(1, count)) * Math.PI * 2;
    drones.push({
      id: i + 1,
      x: 740 + Math.cos(a) * 40,
      y: 590 + Math.sin(a) * 40,
      angle: a,
      carryingWreckId: null,
    });
  }
  return drones;
}

export function syncDroneCount(drones: HelperDrone[], targetCount: number): void {
  while (drones.length < targetCount) {
    const idx = drones.length;
    drones.push({
      id: idx + 1,
      x: 740 + (idx - 1) * 28,
      y: 590,
      angle: -Math.PI / 2,
      carryingWreckId: null,
    });
  }
  if (drones.length > targetCount) {
    drones.length = targetCount;
  }
}

function getNearestDropCenter(
  x: number,
  y: number,
  pads: WorldPads,
  unlockedZones: number,
): { x: number; y: number } {
  const main = {
    x: pads.crusher.x + pads.crusher.width / 2,
    y: pads.crusher.y + pads.crusher.height / 2,
  };
  if (unlockedZones < 3) return main;
  const chute = {
    x: pads.forwardChute.x + pads.forwardChute.width / 2,
    y: pads.forwardChute.y + pads.forwardChute.height / 2,
  };
  return Math.hypot(chute.x - x, chute.y - y) < Math.hypot(main.x - x, main.y - y) ? chute : main;
}

export function updateDrones(
  drones: HelperDrone[],
  zones: WorldZones,
  pads: WorldPads,
  state: GameState,
  dt: number,
  onDroneDeliver: (x: number, y: number, payout: number, color: string) => void,
  blockedIds?: Set<number>,
): void {
  if (drones.length === 0) return;

  const claimedByDrone = new Set<number>();
  for (const d of drones) {
    if (d.carryingWreckId !== null) claimedByDrone.add(d.carryingWreckId);
  }

  for (const drone of drones) {
    let carried: WreckVehicle | undefined;
    if (drone.carryingWreckId !== null) {
      carried = zones.wrecks.find((w) => w.id === drone.carryingWreckId);
      if (!carried || carried.chained) {
        drone.carryingWreckId = null;
        carried = undefined;
      }
    }

    if (carried) {
      // Haul carried wreck toward nearest drop-off chute
      const drop = getNearestDropCenter(drone.x, drone.y, pads, state.unlockedZones);
      const dx = drop.x - drone.x;
      const dy = drop.y - drone.y;
      const dist = Math.hypot(dx, dy);

      if (dist <= 32) {
        // Deliver & crush wreck for real cash
        const mult = getCrusherMultiplier(state);
        const payout = Math.round(carried.value * mult);
        const wreckColor = carried.color;
        if (!carried.golden) {
          queueZoneRespawn(zones, carried.zoneIndex);
        }
        zones.wrecks = zones.wrecks.filter((w) => w.id !== carried!.id);
        drone.carryingWreckId = null;

        state.cash += payout;
        state.totalEarned += payout;
        state.wrecksCrushed += 1;
        recordCrushedCars(state, 1);
        advanceZoneProgress(state, zones, 1);
        saveGameState(state);

        onDroneDeliver(drop.x, drop.y, payout, wreckColor);
        continue;
      }

      const vx = (dx / dist) * (DRONE_SPEED * 0.88);
      const vy = (dy / dist) * (DRONE_SPEED * 0.88);
      drone.x += vx * dt;
      drone.y += vy * dt;
      drone.angle = Math.atan2(vy, vx);

      // Tow wreck cleanly behind drone
      carried.prevX = carried.x;
      carried.prevY = carried.y;
      carried.prevAngle = carried.angle;
      carried.x = drone.x - Math.cos(drone.angle) * 30;
      carried.y = drone.y - Math.sin(drone.angle) * 30;
      carried.angle = drone.angle;
    } else {
      // Seek nearest untowed, unclaimed wreck
      let best: WreckVehicle | null = null;
      let bestDist = Infinity;
      for (const w of zones.wrecks) {
        if (w.chained || claimedByDrone.has(w.id) || blockedIds?.has(w.id)) continue;
        const d = Math.hypot(w.x - drone.x, w.y - drone.y);
        if (d < bestDist) {
          bestDist = d;
          best = w;
        }
      }

      if (!best) continue;
      if (bestDist <= 28) {
        drone.carryingWreckId = best.id;
        claimedByDrone.add(best.id);
      } else {
        const vx = ((best.x - drone.x) / bestDist) * DRONE_SPEED;
        const vy = ((best.y - drone.y) / bestDist) * DRONE_SPEED;
        drone.x += vx * dt;
        drone.y += vy * dt;
        drone.angle = Math.atan2(vy, vx);
      }
    }
  }
}
