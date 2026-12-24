// Port of ../../src/world/zones.ts: the four zones, their wrecks and crates, and the places that take wrecks.
import {
    CRATES_PER_ZONE, CRATE_RESPAWN_MAX_SEC, CRATE_RESPAWN_MIN_SEC, CRATE_SIZE, GOLDEN_FIRST_SPAWN_SEC, GOLDEN_RESPAWN_MAX_SEC,
    GOLDEN_RESPAWN_MIN_SEC,
    CRUSHER_H, CRUSHER_W, CRUSHER_X, CRUSHER_Y, CHUTE_X, CHUTE_Y, RESPAWN_DELAY_MAX_SEC, RESPAWN_DELAY_MIN_SEC,
    RESPAWN_SAFE_BUFFER, SPEED_STRIP_H, SPEED_STRIP_Y, WRECKS_PER_ZONE, ZONE_SIZE
} from "./config";
import { WRECK_TYPES, Wreck } from "./chain";
import { Truck } from "./truck";

const SPAWN_MARGIN: f64 = 90;
const SPAWN_TRIES: i32 = 18;

export class ZoneDef {
    constructor(public name: string, public accent: u32, public unlockCost: f64, public crushesToUnlock: f64) {}
}

export const ZONES: ZoneDef[] = [
    new ZoneDef("RUSTY SCRAPYARD", 0xFFD97706, 0, 0),
    new ZoneDef("DESERT HIGHWAY", 0xFFF59E0B, 3000, 90),
    new ZoneDef("INDUSTRIAL DOCKS", 0xFF38BDF8, 38000, 210),
    new ZoneDef("BONEYARD PROVING GROUNDS", 0xFF84CC16, 280000, 360)
];

/// A place that crushes wrecks for cash.
export class DropOff {
    constructor(public label: string, public x: f64, public y: f64) {}
    get centerX(): f64 { return this.x + CRUSHER_W / 2; }
    get centerY(): f64 { return this.y + CRUSHER_H / 2; }
    contains(x: f64, y: f64): bool {
        return x >= this.x && x <= this.x + CRUSHER_W && y >= this.y && y <= this.y + CRUSHER_H;
    }
    distance(x: f64, y: f64): f64 { return Math.hypot(this.centerX - x, this.centerY - y); }
}

export const MAIN_CRUSHER: DropOff = new DropOff("CRUSHER", CRUSHER_X, CRUSHER_Y);
export const DOCK_CHUTE: DropOff = new DropOff("DOCK CHUTE", CHUTE_X, CHUTE_Y);

/// The drop-offs in use: the dock chute opens with the third zone.
export function dropOffs(unlockedZones: i32): DropOff[] {
    return unlockedZones >= 3 ? [MAIN_CRUSHER, DOCK_CHUTE] : [MAIN_CRUSHER];
}

export function nearestDropOff(x: f64, y: f64, unlockedZones: i32): DropOff {
    return unlockedZones >= 3 && DOCK_CHUTE.distance(x, y) < MAIN_CRUSHER.distance(x, y) ? DOCK_CHUTE : MAIN_CRUSHER;
}

export function onSpeedStrip(x: f64, y: f64, unlockedZones: i32): bool {
    return unlockedZones >= 2 && x >= ZONE_SIZE && x <= ZONE_SIZE * 2 && y >= SPEED_STRIP_Y && y <= SPEED_STRIP_Y + SPEED_STRIP_H;
}

const CRATE_VALUES: f64[] = [10, 28, 75, 220];
/// A new crate keeps this far from the truck.
const CRATE_CLEARANCE: f64 = 160;
const GOLDEN_CLEARANCE: f64 = 240;

export class Crate {
    constructor(public zone: i32, public x: f64, public y: f64) {}
    get value(): f64 { return CRATE_VALUES[this.zone]; }
    get color(): u32 { return this.zone % 2 == 0 ? 0xFFB45309 : 0xFFD97706; }
}

/// Something that comes back in a zone after some seconds.
class Respawn {
    constructor(public zone: i32, public seconds: f64) {}
}

export class World {
    wrecks: Wreck[] = [];
    pending: Respawn[] = [];
    crates: Crate[] = [];
    private pendingCrates: Respawn[] = [];
    /// Seconds until the next golden wreck. It waits while there is one.
    private goldenTimer: f64 = GOLDEN_FIRST_SPAWN_SEC;
    private nextId: i32 = 1;

    constructor(public openZones: i32 = 1) {
        for (let zone = 0; zone < openZones; zone++) { this.populate(zone); }
    }

    /// Fills the zones that have opened since the last call.
    openUpTo(zones: i32): void {
        while (this.openZones < zones) { this.populate(this.openZones++); }
    }

    private populate(zone: i32): void {
        // The truck is not a concern here: the first zone's wrecks already keep clear of its start.
        for (let i = 0; i < WRECKS_PER_ZONE; i++) { this.spawn(zone, 0, 0, 0); }
        for (let i = 0; i < CRATES_PER_ZONE; i++) { this.spawnCrate(zone, 0, 0, 0); }
    }

    /// Takes a wreck out of the world and orders its replacement. A golden one was extra and gets none.
    crush(wreck: Wreck): void {
        this.wrecks.splice(this.wrecks.indexOf(wreck), 1);
        wreck.gone = true;
        if (!wreck.golden) { this.queueRespawn(wreck.zone()); }
    }

    queueRespawn(zone: i32 = 0): void {
        this.pending.push(new Respawn(zone, RESPAWN_DELAY_MIN_SEC + Math.random() * (RESPAWN_DELAY_MAX_SEC - RESPAWN_DELAY_MIN_SEC)));
    }

    /// Brings back what is due. Returns the golden wreck if one has just appeared in the truck's zone.
    update(truckX: f64, truckY: f64, magnetReach: f64, truckZone: i32, dt: f64): Wreck? {
        for (let i = this.pending.length - 1; i >= 0; i--) {
            let respawn = this.pending[i];
            respawn.seconds -= dt;
            if (respawn.seconds > 0) { continue; }
            this.pending.splice(i, 1);
            this.spawn(respawn.zone, truckX, truckY, magnetReach + RESPAWN_SAFE_BUFFER);
        }
        for (let i = this.pendingCrates.length - 1; i >= 0; i--) {
            let respawn = this.pendingCrates[i];
            respawn.seconds -= dt;
            if (respawn.seconds > 0) { continue; }
            this.pendingCrates.splice(i, 1);
            this.spawnCrate(respawn.zone, truckX, truckY, CRATE_CLEARANCE);
        }
        if (this.ageGolden(dt)) { return null; }
        this.goldenTimer -= dt;
        if (this.goldenTimer > 0) { return null; }
        this.goldenTimer = GOLDEN_RESPAWN_MIN_SEC + Math.random() * (GOLDEN_RESPAWN_MAX_SEC - GOLDEN_RESPAWN_MIN_SEC);
        let golden = this.spawn(truckZone, truckX, truckY, Math.max(GOLDEN_CLEARANCE, magnetReach + RESPAWN_SAFE_BUFFER));
        golden.golden = true;
        return golden;
    }

    /// Lets golden wrecks run out of time. True if one is still there.
    private ageGolden(dt: f64): bool {
        let found = false;
        for (let i = this.wrecks.length - 1; i >= 0; i--) {
            let wreck = this.wrecks[i];
            if (!wreck.golden) { continue; }
            if (!wreck.chained) { wreck.secondsLeft -= dt; }
            if (wreck.secondsLeft > 0) {
                found = true;
            } else {
                this.crush(wreck);
            }
        }
        return found;
    }

    /// Breaks the crates that the truck or a towed wreck hits, and returns them.
    smashCrates(truck: Truck, chained: Wreck[]): Crate[] {
        let smashed: Crate[] = [];
        for (let i = this.crates.length - 1; i >= 0; i--) {
            let crate = this.crates[i];
            if (!hits(crate, truck, chained)) { continue; }
            this.crates.splice(i, 1);
            this.pendingCrates.push(new Respawn(crate.zone, CRATE_RESPAWN_MIN_SEC + Math.random() * (CRATE_RESPAWN_MAX_SEC - CRATE_RESPAWN_MIN_SEC)));
            smashed.push(crate);
        }
        return smashed;
    }

    private spawnCrate(zone: i32, truckX: f64, truckY: f64, truckClearance: f64): void {
        let spot = findSpot(zone, truckX, truckY, truckClearance);
        this.crates.push(new Crate(zone, spot.x, spot.y));
    }

    private spawn(zone: i32, truckX: f64, truckY: f64, truckClearance: f64): Wreck {
        let first = zone * 2;
        let total = WRECK_TYPES[first].spawnWeight + WRECK_TYPES[first + 1].spawnWeight;
        let kind = Math.random() * total <= WRECK_TYPES[first].spawnWeight ? first : first + 1;
        let spot = findSpot(zone, truckX, truckY, truckClearance);
        let wreck = new Wreck(this.nextId++, kind, spot.x, spot.y, Math.random() * Math.PI * 2);
        this.wrecks.push(wreck);
        return wreck;
    }
}

class Spot {
    constructor(public x: f64, public y: f64) {}
}

/// A random place in a zone, clear of the truck and the buildings if a few tries find one.
function findSpot(zone: i32, truckX: f64, truckY: f64, truckClearance: f64): Spot {
    let spot = new Spot(0, 0);
    for (let i = 0; i < SPAWN_TRIES; i++) {
        spot.x = <f64>zone * ZONE_SIZE + SPAWN_MARGIN + Math.random() * (ZONE_SIZE - SPAWN_MARGIN * 2);
        spot.y = SPAWN_MARGIN + Math.random() * (ZONE_SIZE - SPAWN_MARGIN * 2);
        if (isClear(zone, spot.x, spot.y, truckX, truckY, truckClearance)) { break; }
    }
    return spot;
}

function hits(crate: Crate, truck: Truck, chained: Wreck[]): bool {
    if (Math.hypot(crate.x - truck.x, crate.y - truck.y) <= CRATE_SIZE * 0.65 + truck.radius) { return true; }
    for (let i = 0; i < chained.length; i++) {
        let type = chained[i].type();
        if (Math.hypot(crate.x - chained[i].x, crate.y - chained[i].y) <= Math.max(type.width, type.height) * 0.52 + CRATE_SIZE * 0.55) { return true; }
    }
    return false;
}

/// Whether a spot is far enough from the truck, the pads and the drop-offs for something to appear.
function isClear(zone: i32, x: f64, y: f64, truckX: f64, truckY: f64, truckClearance: f64): bool {
    let dropClearance = Math.max(260, truckClearance);
    if (zone == 0 && (Math.hypot(x - 600, y - 660) < 250 || MAIN_CRUSHER.distance(x, y) < dropClearance)) { return false; }
    if (zone == 2 && DOCK_CHUTE.distance(x, y) < dropClearance) { return false; }
    return Math.hypot(x - truckX, y - truckY) >= truckClearance;
}
