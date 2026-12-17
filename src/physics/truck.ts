import {
  TRUCK_MIN_DRAG_FACTOR,
  TRUCK_TORQUE_MITIGATION,
  TRUCK_WEIGHT_DRAG_COEFF,
} from '../config';
import type { MoveInput } from '../input';

export interface TruckState {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  angle: number;
  prevAngle: number;
  radius: number;
  hitchOffset: number;
}

export function createTruck(x: number, y: number): TruckState {
  return {
    x,
    y,
    prevX: x,
    prevY: y,
    vx: 0,
    vy: 0,
    angle: 0,
    prevAngle: 0,
    radius: 22,
    hitchOffset: 24,
  };
}

export function stepTruck(
  truck: TruckState,
  input: MoveInput,
  dt: number,
  maxSpeed: number,
  accel: number,
  torqueLevel: number,
  towedWeight: number,
  bounds: { width: number; height: number },
  speedBoostMult = 1,
  dragReduction = 1,
): void {
  // Snapshot previous pose for 120/144 Hz render interpolation
  truck.prevX = truck.x;
  truck.prevY = truck.y;
  truck.prevAngle = truck.angle;

  // Heavier vehicles (bus, container, tank) apply stronger drag, mitigated by Engine Torque & Nitro
  const effectiveWeight =
    (towedWeight * dragReduction) / (1 + torqueLevel * TRUCK_TORQUE_MITIGATION);
  const dragPenalty = Math.max(
    TRUCK_MIN_DRAG_FACTOR,
    1 / (1 + effectiveWeight * TRUCK_WEIGHT_DRAG_COEFF),
  );

  const boostedMaxSpeed = maxSpeed * speedBoostMult;
  const boostedAccel = accel * (speedBoostMult > 1 ? 1.55 : 1);

  const targetVx = input.x * boostedMaxSpeed * dragPenalty;
  const targetVy = input.y * boostedMaxSpeed * dragPenalty;

  const ax = (targetVx - truck.vx) * Math.min(1, (boostedAccel / boostedMaxSpeed) * dt * 3.5);
  const ay = (targetVy - truck.vy) * Math.min(1, (boostedAccel / boostedMaxSpeed) * dt * 3.5);

  truck.vx += ax;
  truck.vy += ay;

  const speed = Math.hypot(truck.vx, truck.vy);
  if (speed > boostedMaxSpeed * dragPenalty) {
    const scale = (boostedMaxSpeed * dragPenalty) / speed;
    truck.vx *= scale;
    truck.vy *= scale;
  }

  truck.x += truck.vx * dt;
  truck.y += truck.vy * dt;

  const margin = 36;
  truck.x = Math.max(margin, Math.min(bounds.width - margin, truck.x));
  truck.y = Math.max(margin, Math.min(bounds.height - margin, truck.y));

  if (speed > 18) {
    const desiredAngle = Math.atan2(truck.vy, truck.vx);
    let diff = desiredAngle - truck.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    truck.angle += diff * Math.min(1, 11 * dt);
  }
}

export function getHitchPoint(truck: TruckState) {
  return {
    x: truck.x - Math.cos(truck.angle) * truck.hitchOffset,
    y: truck.y - Math.sin(truck.angle) * truck.hitchOffset,
  };
}
