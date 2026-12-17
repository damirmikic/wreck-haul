import type { GameState } from '../state';
import { getMagnetRadius, getMaxTowCapacity } from '../state';
import type { Truck } from './truck';
import type { WorldZones, WreckVehicle } from '../world/zones';

export interface ChainNode {
  x: number;
  y: number;
  oldX: number;
  oldY: number;
}

export interface TowChain {
  nodes: ChainNode[];
  towedWrecks: WreckVehicle[];
  totalTowedWeight: number;
  segmentLength: number;
}

const CHAIN_SEGMENTS = 6;
const SEGMENT_LENGTH = 16;

export function createTowChain(): TowChain {
  const nodes: ChainNode[] = Array.from({ length: CHAIN_SEGMENTS }, (_, i) => ({
    x: 0,
    y: i * SEGMENT_LENGTH,
    oldX: 0,
    oldY: i * SEGMENT_LENGTH,
  }));

  return {
    nodes,
    towedWrecks: [],
    totalTowedWeight: 0,
    segmentLength: SEGMENT_LENGTH,
  };
}

export function updateTowChain(
  chain: TowChain,
  truck: Truck,
  zones: WorldZones,
  state: GameState,
  _dt: number,
): void {
  // Anchor first node to rear hitch of the truck
  const hitchOffset = truck.height * 0.5;
  const anchorX = truck.x - Math.cos(truck.angle) * hitchOffset;
  const anchorY = truck.y - Math.sin(truck.angle) * hitchOffset;

  chain.nodes[0].x = anchorX;
  chain.nodes[0].y = anchorY;
  chain.nodes[0].oldX = anchorX;
  chain.nodes[0].oldY = anchorY;

  // Verlet integration for swaying chain links
  for (let i = 1; i < chain.nodes.length; i++) {
    const n = chain.nodes[i];
    const vx = (n.x - n.oldX) * 0.92;
    const vy = (n.y - n.oldY) * 0.92;
    n.oldX = n.x;
    n.oldY = n.y;
    n.x += vx;
    n.y += vy;
  }

  // Distance constraints
  for (let iter = 0; iter < 4; iter++) {
    for (let i = 1; i < chain.nodes.length; i++) {
      const prev = chain.nodes[i - 1];
      const curr = chain.nodes[i];
      const dx = curr.x - prev.x;
      const dy = curr.y - prev.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const diff = (dist - chain.segmentLength) / dist;
      curr.x -= dx * diff;
      curr.y -= dy * diff;
    }
  }

  // Magnet lock-on for nearby untowed wrecks
  const magnetRadius = getMagnetRadius(state);
  const maxCapacity = getMaxTowCapacity(state);

  if (chain.towedWrecks.length < maxCapacity) {
    for (const wreck of zones.wrecks) {
      if (wreck.towed) continue;
      const dist = Math.hypot(wreck.x - truck.x, wreck.y - truck.y);
      if (dist <= magnetRadius) {
        wreck.towed = true;
        chain.towedWrecks.push(wreck);
        if (chain.towedWrecks.length >= maxCapacity) break;
      }
    }
  }

  // Pull towed wrecks along the tail of the chain
  const tail = chain.nodes[chain.nodes.length - 1];
  let leadX = tail.x;
  let leadY = tail.y;
  let totalWeight = 0;

  for (const wreck of chain.towedWrecks) {
    const dx = wreck.x - leadX;
    const dy = wreck.y - leadY;
    const dist = Math.hypot(dx, dy) || 0.0001;
    const spacing = 44;
    if (dist > spacing) {
      wreck.x = leadX + (dx / dist) * spacing;
      wreck.y = leadY + (dy / dist) * spacing;
    }
    wreck.angle = Math.atan2(leadY - wreck.y, leadX - wreck.x);
    leadX = wreck.x;
    leadY = wreck.y;
    totalWeight += wreck.weight;
  }

  chain.totalTowedWeight = totalWeight;
}
