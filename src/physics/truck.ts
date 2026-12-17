import { MoveInput } from "../input";

export interface TruckState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  hitchOffset: number;
}

export function createTruck(x: number, y: number): TruckState {
  return { x, y, vx: 0, vy: 0, angle: 0, radius: 22, hitchOffset: 20 };
}

export function stepTruck(
  truck: TruckState,
  input: MoveInput,
  dt: number,
  torqueLevel: number,
  towedWeight: number,
  bounds: { width: number; height: number }
) {
  const maxSpeed = 250 + torqueLevel * 28;
  const accel = 780 + torqueLevel * 95;
  // Heavier vehicles (bus, container, tank) apply noticeably stronger drag, mitigated by Engine Torque
  const effectiveWeight = towedWeight / (1 + torqueLevel * 0.14);
  const dragPenalty = Math.max(0.45, 1 / (1 + effectiveWeight * 0.085));

  const targetVx = input.x * maxSpeed * dragPenalty;
  const targetVy = input.y * maxSpeed * dragPenalty;

  const ax = (targetVx - truck.vx) * Math.min(1, (accel / maxSpeed) * dt * 3.5);
  const ay = (targetVy - truck.vy) * Math.min(1, (accel / maxSpeed) * dt * 3.5);

  truck.vx += ax;
  truck.vy += ay;

  const speed = Math.hypot(truck.vx, truck.vy);
  if (speed > maxSpeed * dragPenalty) {
    const scale = (maxSpeed * dragPenalty) / speed;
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