import { getHitchPoint, TruckState } from "./truck";

export interface WreckVehicle {
  id: number;
  kind: string;
  zoneIndex: number;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  angle: number;
  prevAngle: number;
  width: number;
  height: number;
  weight: number;
  value: number;
  color: string;
  chained: boolean;
  golden?: boolean;
  despawnSec?: number;
}

export function collectWrecks(
  truck: TruckState,
  wrecks: WreckVehicle[],
  magnetRadius: number,
  maxChain: number,
  blockedIds?: Set<number>
): WreckVehicle[] {
  const chained = wrecks.filter((w) => w.chained);
  for (const wreck of wrecks) {
    if (wreck.chained || blockedIds?.has(wreck.id)) continue;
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
  dt: number,
  simTime: number
) {
  let leader = getHitchPoint(truck);
  const linkSpacing = 34;

  for (let i = 0; i < chained.length; i++) {
    const node = chained[i];
    node.prevX = node.x;
    node.prevY = node.y;
    node.prevAngle = node.angle;

    const dx = leader.x - node.x;
    const dy = leader.y - node.y;
    const dist = Math.max(0.001, Math.hypot(dx, dy));

    // Spring-damper pull toward target spacing + lateral whip momentum
    const pull = Math.max(0, dist - linkSpacing) * 14;
    const nx = dx / dist;
    const ny = dy / dist;

    // Perpendicular sway component driven by deterministic simulation time
    const perpX = -ny;
    const perpY = nx;
    const sway = Math.sin(simTime * 8 + i * 1.1) * Math.min(45, Math.hypot(truck.vx, truck.vy) * 0.14);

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

function pointToSegmentDist(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq < 0.0001) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
  return Math.hypot(px - (ax + abx * t), py - (ay + aby * t));
}

/**
 * Checks whether the hauler's cab/nose collides with its own trailing chain
 * (starting at link index >= 2 so normal tight turns never cause unfair hits).
 */
export function checkSelfChainCollision(
  truck: TruckState,
  chained: WreckVehicle[],
): boolean {
  if (chained.length < 3) return false;
  // Probe slightly forward of truck center (the bumper/cab)
  const probeX = truck.x + Math.cos(truck.angle) * (truck.radius * 0.45);
  const probeY = truck.y + Math.sin(truck.angle) * (truck.radius * 0.45);
  const hitRadius = truck.radius * 0.78;

  for (let i = 2; i < chained.length; i++) {
    const curr = chained[i];
    const prev = chained[i - 1];
    // Check collision against the towed wreck body
    const wreckR = Math.min(curr.width, curr.height) * 0.5;
    if (Math.hypot(probeX - curr.x, probeY - curr.y) < hitRadius + wreckR) {
      return true;
    }
    // Check collision against the chain segment connecting prev -> curr
    if (pointToSegmentDist(probeX, probeY, prev.x, prev.y, curr.x, curr.y) < hitRadius) {
      return true;
    }
  }
  return false;
}

/**
 * Detaches all currently chained wrecks and nudges them outward on a self-crash
 * so the player is never trapped inside their own chain.
 */
export function scatterChainedWrecks(truck: TruckState, chained: WreckVehicle[]): void {
  for (const w of chained) {
    w.chained = false;
    const dx = w.x - truck.x;
    const dy = w.y - truck.y;
    const d = Math.hypot(dx, dy) || 1;
    w.x += (dx / d) * 32;
    w.y += (dy / d) * 32;
    w.prevX = w.x;
    w.prevY = w.y;
    w.vx = 0;
    w.vy = 0;
  }
  chained.length = 0;
}