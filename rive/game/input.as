// Port of ../../src/input.ts. Rive hands every pointer and key to one script, so this
// also tracks which finger is on the nitro button.

export const KEY_SPACE: i32 = 32;
export const KEY_A: i32 = 65;
export const KEY_D: i32 = 68;
export const KEY_S: i32 = 83;
export const KEY_W: i32 = 87;
export const KEY_ESCAPE: i32 = 256;
export const KEY_ENTER: i32 = 257;
export const KEY_RIGHT: i32 = 262;
export const KEY_LEFT: i32 = 263;
export const KEY_DOWN: i32 = 264;
export const KEY_UP: i32 = 265;
export const KEY_SHIFT_LEFT: i32 = 340;
export const KEY_SHIFT_RIGHT: i32 = 344;

export const STICK_RADIUS: f64 = 64;
const DEAD_ZONE: f64 = 6;
const NO_POINTER: i32 = -1;

export class Input {
    private held: Set<i32> = new Set<i32>();
    private stickPointer: i32 = NO_POINTER;
    private nitroPointer: i32 = NO_POINTER;
    originX: f64 = 0;
    originY: f64 = 0;
    currentX: f64 = 0;
    currentY: f64 = 0;

    key(code: i32, down: bool): void {
        if (down) { this.held.add(code); } else { this.held.delete(code); }
    }

    /// A finger or the mouse button goes down. Only one drives the stick; a second is ignored.
    press(id: i32, x: f64, y: f64, onNitro: bool): void {
        if (onNitro) {
            this.nitroPointer = id;
            return;
        }
        if (this.stickPointer != NO_POINTER) { return; }
        this.stickPointer = id;
        this.originX = x;
        this.originY = y;
        this.currentX = x;
        this.currentY = y;
    }

    move(id: i32, x: f64, y: f64): void {
        if (id != this.stickPointer) { return; }
        this.currentX = x;
        this.currentY = y;
    }

    release(id: i32): void {
        if (id == this.stickPointer) { this.stickPointer = NO_POINTER; }
        if (id == this.nitroPointer) { this.nitroPointer = NO_POINTER; }
    }

    reset(): void {
        this.held.clear();
        this.stickPointer = NO_POINTER;
        this.nitroPointer = NO_POINTER;
    }

    boosting(): bool {
        return this.nitroPointer != NO_POINTER || this.held.has(KEY_SPACE)
            || this.held.has(KEY_SHIFT_LEFT) || this.held.has(KEY_SHIFT_RIGHT);
    }

    stickActive(): bool { return this.stickPointer != NO_POINTER; }

    moveX(): f64 { return this.axis(true); }
    moveY(): f64 { return this.axis(false); }

    private axis(horizontal: bool): f64 {
        let dx = this.currentX - this.originX;
        let dy = this.currentY - this.originY;
        let dist = Math.hypot(dx, dy);
        if (this.stickActive() && dist > DEAD_ZONE) {
            return (horizontal ? dx : dy) / dist * Math.min(dist, STICK_RADIUS) / STICK_RADIUS;
        }
        let x = this.pressed(KEY_D, KEY_RIGHT) - this.pressed(KEY_A, KEY_LEFT);
        let y = this.pressed(KEY_S, KEY_DOWN) - this.pressed(KEY_W, KEY_UP);
        return (horizontal ? x : y) / Math.max(1, Math.hypot(x, y));
    }

    private pressed(a: i32, b: i32): f64 { return this.held.has(a) || this.held.has(b) ? 1 : 0; }
}
