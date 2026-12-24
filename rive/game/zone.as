// Port of the wreck spawning in ../../src/world/zones.ts for the Rusty Scrapyard.
import {
    CRUSHER_H, CRUSHER_W, CRUSHER_X, CRUSHER_Y, RESPAWN_DELAY_MAX_SEC, RESPAWN_DELAY_MIN_SEC,
    RESPAWN_SAFE_BUFFER, WRECKS_PER_ZONE, ZONE_SIZE
} from "./config";
import { PICKUP, SEDAN, WRECK_TYPES, Wreck } from "./chain";

const SPAWN_MARGIN: f64 = 90;
const SPAWN_TRIES: i32 = 18;

export class Zone {
    wrecks: Wreck[] = [];
    /// Seconds until each crushed wreck is replaced.
    pending: f64[] = [];
    nextId: i32 = 1;

    constructor() {
        // The truck is not a concern for the first wrecks: they already keep clear of the start.
        for (let i = 0; i < WRECKS_PER_ZONE; i++) { this.spawn(0, 0, 0); }
    }

    /// Takes a wreck out of the yard and orders its replacement.
    crush(wreck: Wreck): void {
        this.wrecks.splice(this.wrecks.indexOf(wreck), 1);
        this.queueRespawn();
    }

    queueRespawn(): void {
        this.pending.push(RESPAWN_DELAY_MIN_SEC + Math.random() * (RESPAWN_DELAY_MAX_SEC - RESPAWN_DELAY_MIN_SEC));
    }

    update(truckX: f64, truckY: f64, magnetReach: f64, dt: f64): void {
        for (let i = this.pending.length - 1; i >= 0; i--) {
            this.pending[i] = this.pending[i] - dt;
            if (this.pending[i] > 0) { continue; }
            this.pending.splice(i, 1);
            this.spawn(truckX, truckY, magnetReach + RESPAWN_SAFE_BUFFER);
        }
    }

    private spawn(truckX: f64, truckY: f64, truckClearance: f64): void {
        let total = WRECK_TYPES[SEDAN].spawnWeight + WRECK_TYPES[PICKUP].spawnWeight;
        let kind = Math.random() * total <= WRECK_TYPES[SEDAN].spawnWeight ? SEDAN : PICKUP;
        let crusherClearance = Math.max(260, truckClearance);
        let x: f64 = SPAWN_MARGIN;
        let y: f64 = SPAWN_MARGIN;
        for (let i = 0; i < SPAWN_TRIES; i++) {
            x = SPAWN_MARGIN + Math.random() * (ZONE_SIZE - SPAWN_MARGIN * 2);
            y = SPAWN_MARGIN + Math.random() * (ZONE_SIZE - SPAWN_MARGIN * 2);
            if (Math.hypot(x - 600, y - 660) >= 250
                && Math.hypot(x - CRUSHER_X - CRUSHER_W / 2, y - CRUSHER_Y - CRUSHER_H / 2) >= crusherClearance
                && Math.hypot(x - truckX, y - truckY) >= truckClearance) { break; }
        }
        this.wrecks.push(new Wreck(this.nextId++, kind, x, y, Math.random() * Math.PI * 2));
    }
}
