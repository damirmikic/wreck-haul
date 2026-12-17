import { getHitchPoint, TruckState } from "./truck";

export interface WreckVehicle {
  id: number;
  kind: string;
  zoneIndex: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  width: number;
  height: number;
  weight: number;
  value: number;
  color: string;
  chained: boolean;
}

export function collectWrecks(
  truck: TruckState,
  wrecks: WreckVehicle[],
  magnetRadius: number,
  maxChain: number
): WreckVehicle[] {
  const chained = wrecks.filter((w) => w.chained);
  for (const wreck of wrecks) {
    if (wreck.chained) continue;
    if (chained.length >= maxChain) break;
    const dist = Math.hypot(wreck.x - truck.x, wreck.y - truck.y);
    if (dist <= magnetRadius + truck.radius) {
      wreck.chained = true;
      chained.push(wreck);
    }
  }
  return chained;
}

export function stepChain(
  truck: TruckState,
  chained: WreckVehicle[],
  dt: number
) {
  let leader = getHitchPoint(truck);
  const linkSpacing = 34;

  for (let i = 0; i < chained.length; i++) {
    const node = chained[i];
    const dx = leader.x - node.x;
    const dy = leader.y - node.y;
    const dist = Math.max(0.001, Math.hypot(dx, dy));

    // Spring-damper pull toward target spacing + lateral whip momentum
    const pull = Math.max(0, dist - linkSpacing) * 14;
    const nx = dx / dist;
    const ny = dy / dist;

    // Perpendicular sway component from truck lateral velocity
    const perpX = -ny;
    const perpY = nx;
    const sway = Math.sin(performance.now() * 0.008 + i * 1.1) * Math.min(45, Math.hypot(truck.vx, truck.vy) * 0.14);

    node.vx = node.vx * Math.pow(0.04, dt) + (nx * pull + perpX * sway) * dt;
    node.vy = node.vy * Math.pow(0.04, dt) + (ny * pull + perpY * sway) * dt;

    node.x += node.vx * dt;
    node.y += node.vy * dt;

    // Hard distance constraint keeps chain coherent during sharp turns
    const updatedDx = leader.x - node.x;
    const updatedDy = leader.y - node.y;
    const updatedDist = Math.max(0.001, Math.hypot(updatedDx, updatedDy));
    if (updatedDist > linkSpacing * 1.35) {
      node.x = leader.x - (updatedDx / updatedDist) * (linkSpacing * 1.35);
      node.y = leader.y - (updatedDy / updatedDist) * (linkSpacing * 1.35);
    }

    node.angle = Math.atan2(leader.y - node.y, leader.x - node.x);
    leader = { x: node.x, y: node.y };
  }
}