// Port of ../../src/physics/truck.ts.
import { TRUCK_MIN_DRAG_FACTOR, TRUCK_TORQUE_MITIGATION, TRUCK_WEIGHT_DRAG_COEFF, ZONE_SIZE } from "./config";

const EDGE_MARGIN: f64 = 36;

export class Truck {
    prevX: f64 = 0;
    prevY: f64 = 0;
    vx: f64 = 0;
    vy: f64 = 0;
    angle: f64 = 0;
    prevAngle: f64 = 0;
    radius: f64 = 22;
    hitchOffset: f64 = 24;

    constructor(public x: f64, public y: f64) {
        this.prevX = x;
        this.prevY = y;
    }

    speed(): f64 { return Math.hypot(this.vx, this.vy); }
}

/// The turn from angle `from` to angle `to`, the short way round.
export function angleDelta(from: f64, to: f64): f64 {
    let diff = to - from;
    while (diff > Math.PI) { diff -= Math.PI * 2; }
    while (diff < -Math.PI) { diff += Math.PI * 2; }
    return diff;
}

function clampInside(value: f64, size: f64): f64 {
    return Math.max(EDGE_MARGIN, Math.min(size - EDGE_MARGIN, value));
}

export function stepTruck(
    truck: Truck, moveX: f64, moveY: f64, dt: f64, maxSpeed: f64, accel: f64,
    torqueLevel: i32, towedWeight: f64, speedBoost: f64, dragReduction: f64, worldWidth: f64 = ZONE_SIZE
): void {
    truck.prevX = truck.x;
    truck.prevY = truck.y;
    truck.prevAngle = truck.angle;

    let effectiveWeight = (towedWeight * dragReduction) / (1 + <f64>torqueLevel * TRUCK_TORQUE_MITIGATION);
    let drag = Math.max(TRUCK_MIN_DRAG_FACTOR, 1 / (1 + effectiveWeight * TRUCK_WEIGHT_DRAG_COEFF));
    let topSpeed = maxSpeed * speedBoost;
    let topAccel = accel * (speedBoost > 1 ? 1.55 : 1);
    let limit = topSpeed * drag;

    let blend = Math.min(1, (topAccel / topSpeed) * dt * 3.5);
    truck.vx += (moveX * limit - truck.vx) * blend;
    truck.vy += (moveY * limit - truck.vy) * blend;

    let speed = truck.speed();
    if (speed > limit) {
        truck.vx *= limit / speed;
        truck.vy *= limit / speed;
    }

    truck.x = clampInside(truck.x + truck.vx * dt, worldWidth);
    truck.y = clampInside(truck.y + truck.vy * dt, ZONE_SIZE);

    if (speed > 18) {
        truck.angle += angleDelta(truck.angle, Math.atan2(truck.vy, truck.vx)) * Math.min(1, 11 * dt);
    }
}
