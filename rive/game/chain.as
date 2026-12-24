// Port of ../../src/physics/chain.ts, without the crash mode, plus the wreck types from zones.ts.
import { GOLDEN_LIFETIME_SEC, GOLDEN_WRECK_MULTIPLIER } from "./config";
import { Truck } from "./truck";

const LINK_SPACING: f64 = 34;
const LINK_MAX: f64 = LINK_SPACING * 1.35;

export const SEDAN: i32 = 0;
export const PICKUP: i32 = 1;
export const MUSCLE: i32 = 2;
export const BUS: i32 = 3;
export const FORKLIFT: i32 = 4;
export const CONTAINER: i32 = 5;
export const HUMVEE: i32 = 6;
export const TANK: i32 = 7;

export class WreckType {
    constructor(
        public weight: f64, public value: f64, public width: f64, public height: f64, public color: u32, public spawnWeight: f64
    ) {}
}

/// Indexed by the kinds above, two for each zone.
export const WRECK_TYPES: WreckType[] = [
    new WreckType(1, 15, 34, 20, 0xFFA85A44, 60),
    new WreckType(1.6, 28, 40, 22, 0xFF5C7A89, 40),
    new WreckType(2, 55, 38, 22, 0xFFC44536, 55),
    new WreckType(3.6, 110, 58, 26, 0xFFE9C46A, 45),
    new WreckType(3.2, 175, 38, 26, 0xFFE09F3E, 45),
    new WreckType(5.2, 320, 64, 28, 0xFF2A9D8F, 55),
    new WreckType(4.8, 520, 46, 26, 0xFF586F49, 50),
    new WreckType(7.5, 980, 66, 36, 0xFF414833, 50)
];

export class Wreck {
    prevX: f64 = 0;
    prevY: f64 = 0;
    prevAngle: f64 = 0;
    vx: f64 = 0;
    vy: f64 = 0;
    chained: bool = false;
    /// Whether a rival has it in tow.
    rival: bool = false;

    constructor(public id: i32, public kind: i32, public x: f64, public y: f64, public angle: f64) {
        this.prevX = x;
        this.prevY = y;
        this.prevAngle = angle;
    }

    /// Held by a helper drone.
    drone: bool = false;
    /// Worth more, and only there for a while.
    golden: bool = false;
    /// How long a golden wreck stays. The clock stops while the player tows it.
    secondsLeft: f64 = GOLDEN_LIFETIME_SEC;
    /// Taken out of the world, so whoever still holds it lets go.
    gone: bool = false;

    value(): f64 { return this.type().value * (this.golden ? GOLDEN_WRECK_MULTIPLIER : 1); }

    color(): u32 { return this.golden ? 0xFFFACC15 : this.type().color; }

    isFree(): bool { return !this.chained && !this.rival && !this.drone; }

    /// The zone it belongs to, counted from 0.
    zone(): i32 { return this.kind / 2; }

    type(): WreckType { return WRECK_TYPES[this.kind]; }
}

/// Locks every wreck in reach until the chain is full. Returns the whole chain, nearest link first.
export function collectWrecks(truck: Truck, wrecks: Wreck[], magnetRadius: f64, capacity: i32, chained: Wreck[] = []): Wreck[] {
    for (let i = 0; i < wrecks.length; i++) {
        let wreck = wrecks[i];
        if (wreck.chained && !chained.includes(wreck)) { chained.push(wreck); }
    }
    for (let i = 0; i < wrecks.length && chained.length < capacity; i++) {
        let wreck = wrecks[i];
        if (wreck.chained || wreck.rival || Math.hypot(wreck.x - truck.x, wreck.y - truck.y) > magnetRadius + truck.radius) { continue; }
        wreck.chained = true;
        chained.push(wreck);
    }
    return chained;
}

export function stepChain(truck: Truck, chained: Wreck[], dt: f64, simTime: f64): void {
    let leaderX = truck.x - Math.cos(truck.angle) * truck.hitchOffset;
    let leaderY = truck.y - Math.sin(truck.angle) * truck.hitchOffset;
    let damping = Math.pow(0.04, dt);
    let swing = Math.min(45, truck.speed() * 0.14);

    for (let i = 0; i < chained.length; i++) {
        let node = chained[i];
        node.prevX = node.x;
        node.prevY = node.y;
        node.prevAngle = node.angle;

        let dx = leaderX - node.x;
        let dy = leaderY - node.y;
        let dist = Math.max(0.001, Math.hypot(dx, dy));
        let nx = dx / dist;
        let ny = dy / dist;
        let pull = Math.max(0, dist - LINK_SPACING) * 14;
        let sway = Math.sin(simTime * 8 + <f64>i * 1.1) * swing;

        node.vx = node.vx * damping + (nx * pull - ny * sway) * dt;
        node.vy = node.vy * damping + (ny * pull + nx * sway) * dt;
        node.x += node.vx * dt;
        node.y += node.vy * dt;

        dx = leaderX - node.x;
        dy = leaderY - node.y;
        dist = Math.max(0.001, Math.hypot(dx, dy));
        if (dist > LINK_MAX) {
            node.x = leaderX - (dx / dist) * LINK_MAX;
            node.y = leaderY - (dy / dist) * LINK_MAX;
        }

        node.angle = Math.atan2(leaderY - node.y, leaderX - node.x);
        leaderX = node.x;
        leaderY = node.y;
    }
}
