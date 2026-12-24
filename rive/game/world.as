// Port of ../../src/world/zones.ts: the four zones, their wrecks and the places that take them.
import {
    CRUSHER_H, CRUSHER_W, CRUSHER_X, CRUSHER_Y, CHUTE_X, CHUTE_Y, RESPAWN_DELAY_MAX_SEC, RESPAWN_DELAY_MIN_SEC,
    RESPAWN_SAFE_BUFFER, SPEED_STRIP_H, SPEED_STRIP_Y, WRECKS_PER_ZONE, ZONE_SIZE
} from "./config";
import { WRECK_TYPES, Wreck } from "./chain";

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

/// Something that comes back in a zone after some seconds.
class Respawn {
    constructor(public zone: i32, public seconds: f64) {}
}

export class World {
    wrecks: Wreck[] = [];
    pending: Respawn[] = [];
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
    }

    /// Takes a wreck out of the world and orders its replacement.
    crush(wreck: Wreck): void {
        this.wrecks.splice(this.wrecks.indexOf(wreck), 1);
        wreck.gone = true;
        this.queueRespawn(wreck.zone());
    }

    queueRespawn(zone: i32 = 0): void {
        this.pending.push(new Respawn(zone, RESPAWN_DELAY_MIN_SEC + Math.random() * (RESPAWN_DELAY_MAX_SEC - RESPAWN_DELAY_MIN_SEC)));
    }

    update(truckX: f64, truckY: f64, magnetReach: f64, dt: f64): void {
        for (let i = this.pending.length - 1; i >= 0; i--) {
            let respawn = this.pending[i];
            respawn.seconds -= dt;
            if (respawn.seconds > 0) { continue; }
            this.pending.splice(i, 1);
            this.spawn(respawn.zone, truckX, truckY, magnetReach + RESPAWN_SAFE_BUFFER);
        }
    }

    private spawn(zone: i32, truckX: f64, truckY: f64, truckClearance: f64): Wreck {
        let first = zone * 2;
        let total = WRECK_TYPES[first].spawnWeight + WRECK_TYPES[first + 1].spawnWeight;
        let kind = Math.random() * total <= WRECK_TYPES[first].spawnWeight ? first : first + 1;
        let wreck = new Wreck(this.nextId++, kind, 0, 0, Math.random() * Math.PI * 2);
        for (let i = 0; i < SPAWN_TRIES; i++) {
            wreck.x = <f64>zone * ZONE_SIZE + SPAWN_MARGIN + Math.random() * (ZONE_SIZE - SPAWN_MARGIN * 2);
            wreck.y = SPAWN_MARGIN + Math.random() * (ZONE_SIZE - SPAWN_MARGIN * 2);
            if (isClear(zone, wreck.x, wreck.y, truckX, truckY, truckClearance)) { break; }
        }
        wreck.prevX = wreck.x;
        wreck.prevY = wreck.y;
        this.wrecks.push(wreck);
        return wreck;
    }
}

/// Whether a spot is far enough from the truck, the pads and the drop-offs for something to appear.
function isClear(zone: i32, x: f64, y: f64, truckX: f64, truckY: f64, truckClearance: f64): bool {
    let dropClearance = Math.max(260, truckClearance);
    if (zone == 0 && (Math.hypot(x - 600, y - 660) < 250 || MAIN_CRUSHER.distance(x, y) < dropClearance)) { return false; }
    if (zone == 2 && DOCK_CHUTE.distance(x, y) < dropClearance) { return false; }
    return Math.hypot(x - truckX, y - truckY) >= truckClearance;
}
