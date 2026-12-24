// Port of ../../src/world/drones.ts: helpers that fetch wrecks one at a time and crush them for the player.
import { DRONE_PAD_X, DRONE_PAD_Y } from "./config";
import { Wreck } from "./chain";
import { DropOff, World, nearestDropOff } from "./world";

const SPEED: f64 = 245;
const HAUL_SPEED: f64 = SPEED * 0.88;
const GRAB_REACH: f64 = 28;
const DROP_REACH: f64 = 32;
const TOW_DISTANCE: f64 = 30;

export class Drone {
    prevX: f64;
    prevY: f64;
    prevAngle: f64;
    carried: Wreck? = null;
    constructor(public id: i32, public x: f64, public y: f64, public angle: f64) {
        this.prevX = x;
        this.prevY = y;
        this.prevAngle = angle;
    }
}

/// A wreck a drone has brought to a drop-off. The caller crushes it and pays.
export class Delivery {
    constructor(public wreck: Wreck, public drop: DropOff) {}
}

/// Drones of a loaded game, in a ring around their pad.
export function createDrones(count: i32): Drone[] {
    let drones: Drone[] = [];
    for (let i = 0; i < count; i++) {
        let angle = <f64>i / <f64>count * Math.PI * 2;
        drones.push(new Drone(i + 1, DRONE_PAD_X + Math.cos(angle) * 40, DRONE_PAD_Y + Math.sin(angle) * 40, angle));
    }
    return drones;
}

/// A drone that was just bought.
export function newDrone(index: i32): Drone {
    return new Drone(index + 1, DRONE_PAD_X + <f64>(index - 1) * 28, DRONE_PAD_Y, -Math.PI / 2);
}

export function updateDrones(drones: Drone[], world: World, unlockedZones: i32, dt: f64): Delivery[] {
    let deliveries: Delivery[] = [];
    for (let i = 0; i < drones.length; i++) {
        let drone = drones[i];
        drone.prevX = drone.x;
        drone.prevY = drone.y;
        drone.prevAngle = drone.angle;
        let carried = drone.carried;
        if (carried != null && (carried.chained || carried.gone)) {
            carried.drone = false;
            drone.carried = null;
            carried = null;
        }
        if (carried == null) {
            seek(drone, world, dt);
            continue;
        }
        let drop = nearestDropOff(drone.x, drone.y, unlockedZones);
        if (drop.distance(drone.x, drone.y) <= DROP_REACH) {
            // It stays marked as held, so that no other drone turns to it before the caller crushes it.
            drone.carried = null;
            deliveries.push(new Delivery(carried, drop));
            continue;
        }
        fly(drone, drop.centerX, drop.centerY, HAUL_SPEED, dt);
        carried.prevX = carried.x;
        carried.prevY = carried.y;
        carried.prevAngle = carried.angle;
        carried.x = drone.x - Math.cos(drone.angle) * TOW_DISTANCE;
        carried.y = drone.y - Math.sin(drone.angle) * TOW_DISTANCE;
        carried.angle = drone.angle;
    }
    return deliveries;
}

/// Heads for the nearest free wreck, or takes it if it is in reach.
function seek(drone: Drone, world: World, dt: f64): void {
    let best: Wreck? = null;
    let bestDistance: f64 = Infinity;
    for (let i = 0; i < world.wrecks.length; i++) {
        let wreck = world.wrecks[i];
        if (!wreck.isFree()) { continue; }
        let distance = Math.hypot(wreck.x - drone.x, wreck.y - drone.y);
        if (distance < bestDistance) {
            bestDistance = distance;
            best = wreck;
        }
    }
    if (best == null) { return; }
    if (bestDistance > GRAB_REACH) {
        fly(drone, best.x, best.y, SPEED, dt);
        return;
    }
    best.drone = true;
    best.prevX = best.x;
    best.prevY = best.y;
    best.prevAngle = best.angle;
    drone.carried = best;
}

function fly(drone: Drone, x: f64, y: f64, speed: f64, dt: f64): void {
    let distance = Math.hypot(x - drone.x, y - drone.y);
    let vx = (x - drone.x) / distance * speed;
    let vy = (y - drone.y) / distance * speed;
    drone.x += vx * dt;
    drone.y += vy * dt;
    drone.angle = Math.atan2(vy, vx);
}
