import type { InputState } from '../input';
import type { GameState } from '../state';
import { getTruckMaxSpeed, getTruckTorque } from '../state';
import type { TowChain } from './chain';

export interface Truck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  width: number;
  height: number;
}

const FRICTION = 5.5;
const TURN_RATE = 7.5;

export function createTruck(): Truck {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    width: 34,
    height: 54,
  };
}

export function updateTruck(
  truck: Truck,
  input: InputState,
  state: GameState,
  chain: TowChain,
  dt: number,
): void {
  const inputMag = Math.hypot(input.moveX, input.moveY);
  const towWeightDrag = 1 / (1 + chain.totalTowedWeight * 0.08);
  const maxSpeed = getTruckMaxSpeed(state) * towWeightDrag;
  const torque = getTruckTorque(state) * towWeightDrag;

  if (inputMag > 0.05) {
    const targetAngle = Math.atan2(input.moveY, input.moveX);
    let delta = targetAngle - truck.angle;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    truck.angle += Math.sign(delta) * Math.min(Math.abs(delta), TURN_RATE * dt);

    truck.vx += Math.cos(truck.angle) * torque * inputMag * dt;
    truck.vy += Math.sin(truck.angle) * torque * inputMag * dt;
  }

  // Apply damping
  const damp = Math.exp(-FRICTION * dt);
  truck.vx *= damp;
  truck.vy *= damp;

  // Clamp max speed
  const speed = Math.hypot(truck.vx, truck.vy);
  if (speed > maxSpeed) {
    const scale = maxSpeed / speed;
    truck.vx *= scale;
    truck.vy *= scale;
  }

  truck.x += truck.vx * dt;
  truck.y += truck.vy * dt;
}
