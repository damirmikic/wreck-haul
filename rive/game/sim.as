// The fixed-step game: port of step() in ../../src/main.ts and of ../../src/world/pads.ts.
// It draws nothing and plays nothing, so the tests can run it. Sounds to play wait in `sounds`.
import {
    FIXED_DT, FULL_LOAD_BONUS, MEGA_HAUL_BONUS_PER_CAR, NITRO_CRUSH_REFILL,
    NITRO_DRAG_REDUCTION, NITRO_SPEED_MULT, PAD_COOLDOWN_SEC,
    PAD_PULSE_SEC, PAD_RADIUS, PAD_Y, SPEED_STRIP_MULT, ZONE_SIZE
} from "./config";
import { Wreck, collectWrecks, stepChain } from "./chain";
import { Rival, RivalEvents, syncRivals, updateRivals } from "./rivals";
import { ENGINE, GameState, WINCH } from "./state";
import { Truck, stepTruck } from "./truck";
import { Vfx } from "./vfx";
import { DropOff, World, ZONES, dropOffs, onSpeedStrip } from "./world";

export const SFX_LOCK: i32 = 0;
export const SFX_CRUSH: i32 = 1;
export const SFX_UPGRADE: i32 = 2;
export const SFX_NITRO: i32 = 3;
export const SFX_RAM_WON: i32 = 4;
export const SFX_RAM_LOST: i32 = 5;
export const SFX_BUMP: i32 = 6;
export const SFX_CRASH: i32 = 7;
export const SFX_UNLOCK: i32 = 8;

const HIT_STOP_SEC: f64 = 0.045;
const BUMP_SOUND_GAP_SEC: f64 = 0.22;
const EXTRA_INVULNERABLE_SEC: f64 = 1.1;

/// An upgrade pad. Its place in `Sim.pads` is the upgrade it sells.
export class Pad {
    cooldown: f64 = 0;
    pulse: f64 = 0;
    constructor(public label: string, public color: u32, public x: f64) {}
}

/// Text that floats up from where something happened.
export class Feedback {
    life: f64;
    constructor(public x: f64, public y: f64, public text: string, public color: u32, public maxLife: f64) {
        this.life = maxLife;
    }
}

export class Sim extends RivalEvents {
    state: GameState = new GameState();
    truck: Truck = new Truck(600, 600);
    world: World = new World();
    vfx: Vfx = new Vfx();
    chained: Wreck[] = [];
    rivals: Rival[] = [];
    pads: Pad[] = [
        new Pad("MAGNET", 0xFF38BDF8, 420), new Pad("CHAIN", 0xFFF59E0B, 540),
        new Pad("ENGINE", 0xFF2ECC71, 660), new Pad("CRUSHER", 0xFFFB7185, 780)
    ];
    feedbacks: Feedback[] = [];
    /// Sounds started since the owner last emptied this.
    sounds: i32[] = [];
    /// Nitro left, 0 to 1.
    nitro: f64 = 1;
    boosting: bool = false;
    /// Seconds the player cannot steer after losing a ram.
    stun: f64 = 0;
    /// Seconds during which rivals can neither ram nor rob the player.
    invulnerable: f64 = 0;
    shakeTime: f64 = 0;
    shakeSize: f64 = 0;
    private time: f64 = 0;
    private flameTimer: f64 = 0;
    private insideDrop: DropOff? = null;
    private hitStop: f64 = 0;
    private bumpSoundGap: f64 = 0;

    constructor() {
        super();
        syncRivals(this.rivals, this.state.unlockedZones);
    }

    /// Brings the world in line with a state that was just loaded.
    restore(): void {
        let zones = this.state.unlockedZones;
        if (zones < this.world.openZones) {
            this.world = new World(zones);
            this.chained.length = 0;
            this.rivals.length = 0;
        }
        this.world.openUpTo(zones);
        syncRivals(this.rivals, zones);
    }

    step(moveX: f64, moveY: f64, wantsBoost: bool): void {
        let dt = FIXED_DT;
        if (this.hitStop > 0) {
            this.hitStop = Math.max(0, this.hitStop - dt);
            return;
        }
        this.bumpSoundGap = Math.max(0, this.bumpSoundGap - dt);
        this.time += dt;
        this.stun = Math.max(0, this.stun - dt);
        if (this.stun > 0) {
            moveX = 0;
            moveY = 0;
        }
        let truck = this.truck;
        let state = this.state;
        let scale = state.tier().bodyScale;
        truck.hitchOffset = state.tier().hitchOffset;

        this.stepNitro(wantsBoost && Math.hypot(moveX, moveY) > 0.1 && this.nitro > 0.02, scale, dt);

        let weight: f64 = 0;
        for (let i = 0; i < this.chained.length; i++) { weight += this.chained[i].type().weight; }
        stepTruck(truck, moveX, moveY, dt, state.maxSpeed(), state.accel(), state.levels[ENGINE] - 1, weight,
            (this.boosting ? NITRO_SPEED_MULT : 1) * (onSpeedStrip(truck.x, truck.y, state.unlockedZones) ? SPEED_STRIP_MULT : 1),
            (this.boosting ? NITRO_DRAG_REDUCTION : 1) * state.winchDrag(), <f64>state.unlockedZones * ZONE_SIZE);

        let magnet = state.magnetRadius();
        this.world.update(truck.x, truck.y, magnet + truck.radius, dt);

        let before = this.chained.length;
        collectWrecks(truck, this.world.wrecks, magnet, state.towCapacity(), this.chained);
        if (this.chained.length > before) { this.sounds.push(SFX_LOCK); }
        for (let i = before; i < this.chained.length; i++) { this.vfx.lockSparks(this.chained[i].x, this.chained[i].y); }
        stepChain(truck, this.chained, dt, this.time);
        this.invulnerable = Math.max(0, this.invulnerable - dt);

        this.vfx.update(truck.x, truck.y, truck.speed(), truck.angle, scale, dt);
        updateRivals(this.rivals, truck, this.chained, this.world, state, this.boosting, this.invulnerable, dt, this);
        this.stepFeedbacks(dt);
        this.stepDropOffs();
        this.stepPads(dt);
    }

    private stepNitro(boost: bool, scale: f64, dt: f64): void {
        if (boost) {
            this.nitro = Math.max(0, this.nitro - this.state.nitroDrain() * dt);
            if (!this.boosting) { this.sounds.push(SFX_NITRO); }
            this.flameTimer -= dt;
            if (this.flameTimer <= 0) {
                this.flameTimer = 0.04;
                this.vfx.nitroFlame(this.truck.x, this.truck.y, this.truck.angle, scale);
            }
        } else {
            this.nitro = Math.min(1, this.nitro + this.state.nitroRefill() * dt);
        }
        this.boosting = boost;
    }

    private stepFeedbacks(dt: f64): void {
        for (let i = this.feedbacks.length - 1; i >= 0; i--) {
            let feedback = this.feedbacks[i];
            feedback.y -= 42 * dt;
            feedback.life -= dt;
            if (feedback.life <= 0) { this.feedbacks.splice(i, 1); }
        }
    }

    /// Pays for the chain when the truck drives in, not while it stands there.
    private stepDropOffs(): void {
        let inside: DropOff? = null;
        let drops = dropOffs(this.state.unlockedZones);
        for (let i = 0; i < drops.length; i++) { if (drops[i].contains(this.truck.x, this.truck.y)) { inside = drops[i]; } }
        let entered = inside != this.insideDrop;
        this.insideDrop = inside;
        if (inside != null && entered && this.chained.length > 0) { this.crushChain(inside); }
    }

    private crushChain(drop: DropOff): void {
        let count = this.chained.length;
        let state = this.state;
        let fullLoad = count >= state.towCapacity();
        let combo = 1 + <f64>(count - 1) * MEGA_HAUL_BONUS_PER_CAR + (fullLoad ? FULL_LOAD_BONUS : 0);
        let value: f64 = 0;
        let colors: u32[] = [];
        for (let i = 0; i < count; i++) {
            let wreck = this.chained[i];
            value += wreck.type().value;
            colors.push(wreck.type().color);
            this.world.crush(wreck);
        }
        this.chained.length = 0;

        let payout = Math.round(value * state.crusherMultiplier() * combo);
        let tierBefore = state.tierIndex();
        state.cash += payout;
        state.totalEarned += payout;
        state.wrecksCrushed += <f64>count;
        this.nitro = Math.min(1, this.nitro + <f64>count * NITRO_CRUSH_REFILL);
        this.sounds.push(SFX_CRUSH);

        let dropX = drop.centerX;
        this.vfx.crushBurst(dropX, drop.centerY, colors);
        this.shake(Math.min(9, 5 + <f64>count), 0.22);
        this.feedbacks.push(new Feedback(dropX, drop.y, "+" + money(payout), 0xFFFFD166, 1));
        if (count >= 2) {
            this.feedbacks.push(new Feedback(dropX, drop.y - 22,
                (fullLoad ? "FULL LOAD ×" : "MEGA HAUL ×") + twoDecimals(combo) + "!", fullLoad ? 0xFF38BDF8 : 0xFFFB923C, 1.15));
        }
        this.advanceGate(count, dropX, drop.y - 46);
        if (state.tierIndex() > tierBefore) {
            let tier = state.tier();
            this.vfx.upgradeBurst(this.truck.x, this.truck.y, tier.color);
            this.feedbacks.push(new Feedback(this.truck.x, this.truck.y - 44, "NEW TRUCK: " + tier.name + "!", tier.color, 1.8));
        }
    }

    /// Counts crushed wrecks towards the next gate and celebrates when it opens.
    private advanceGate(crushed: i32, x: f64, y: f64): void {
        if (!this.state.advanceGate(crushed)) { return; }
        this.world.openUpTo(this.state.unlockedZones);
        let zone = ZONES[this.state.unlockedZones - 1];
        this.sounds.push(SFX_UNLOCK);
        this.shake(10, 0.32);
        this.feedbacks.push(new Feedback(x, y, "GATE OPEN: " + zone.name + "!", zone.accent, 1.6));
    }

    private stepPads(dt: f64): void {
        for (let key = 0; key < this.pads.length; key++) {
            let pad = this.pads[key];
            pad.cooldown = Math.max(0, pad.cooldown - dt);
            pad.pulse = Math.max(0, pad.pulse - dt / PAD_PULSE_SEC);
            if (pad.cooldown > 0 || Math.hypot(this.truck.x - pad.x, this.truck.y - PAD_Y) > PAD_RADIUS + this.truck.radius * 0.4) { continue; }
            if (!this.state.tryUpgrade(key)) { continue; }
            pad.cooldown = PAD_COOLDOWN_SEC;
            pad.pulse = 1;
            this.sounds.push(SFX_UPGRADE);
            this.vfx.upgradeBurst(pad.x, PAD_Y, pad.color);
            this.shake(3.5, 0.12);
            this.feedbacks.push(new Feedback(pad.x, PAD_Y - PAD_RADIUS, pad.label + " LV." + this.state.levels[key].toString() + "!", pad.color, 0.95));
        }
    }

    // ---- What the rivals do ----

    override rivalCrushed(rival: Rival, x: f64, y: f64, colors: u32[]): void {
        this.vfx.crushBurst(x, y, colors);
        this.feedbacks.push(new Feedback(x, y - 32, rival.name + " CRUSHED " + colors.length.toString() + "!", rival.color, 1));
    }

    override rivalStunned(rival: Rival, dropped: i32, x: f64, y: f64): void {
        this.hitStop = HIT_STOP_SEC;
        this.sounds.push(SFX_RAM_WON);
        this.vfx.ram(x, y, true, rival.color);
        this.shake(9, 0.28);
        let loot = dropped > 0 ? " STOLE " + dropped.toString() + "!" : "";
        this.feedbacks.push(new Feedback(x, y - 26, "SMASHED " + rival.name + "!" + loot, 0xFFFDE047, 1.35));
    }

    override playerStunned(rival: Rival, x: f64, y: f64): void {
        this.hitStop = HIT_STOP_SEC;
        this.stun = this.state.playerStunSeconds();
        this.invulnerable = this.stun + EXTRA_INVULNERABLE_SEC;
        let winch = this.state.addons[WINCH];
        let dropped = min(this.chained.length, winch >= 3 ? 0 : winch >= 1 ? 1 : 2);
        for (let i = 0; i < dropped; i++) {
            let tail = this.chained.pop();
            tail.chained = false;
            tail.x += (Math.random() - 0.5) * 44;
            tail.y += (Math.random() - 0.5) * 44;
            tail.prevX = tail.x;
            tail.prevY = tail.y;
        }
        this.sounds.push(SFX_RAM_LOST);
        this.vfx.ram(x, y, false, rival.color);
        this.shake(10, 0.32);
        let loss = dropped > 0 ? " LOST " + dropped.toString() + "!" : "";
        this.feedbacks.push(new Feedback(x, y - 26, "STUNNED BY " + rival.name + "!" + loss, 0xFFF87171, 1.45));
    }

    override bumped(x: f64, y: f64): void {
        if (this.bumpSoundGap > 0) { return; }
        this.bumpSoundGap = BUMP_SOUND_GAP_SEC;
        this.vfx.scrape(x, y);
        this.sounds.push(SFX_BUMP);
        this.shake(3, 0.09);
    }

    override loadStolen(rival: Rival, wreck: Wreck): void {
        this.sounds.push(SFX_CRASH);
        this.vfx.scrape(wreck.x, wreck.y);
        this.shake(5, 0.16);
        this.feedbacks.push(new Feedback(wreck.x, wreck.y - 22, rival.name + " SNATCHED YOUR TAIL!", 0xFFF87171, 1.4));
    }

    private shake(size: f64, seconds: f64): void {
        this.shakeSize = Math.max(this.shakeTime > 0 ? this.shakeSize : 0, size);
        this.shakeTime = Math.max(this.shakeTime, seconds);
    }
}

/// "$12,345"
export function money(value: f64): string {
    let digits = (<i64>value).toString();
    let out = "";
    for (let i = 0; i < digits.length; i++) {
        if (i > 0 && (digits.length - i) % 3 == 0) { out += ","; }
        out += digits.charAt(i);
    }
    return "$" + out;
}

function twoDecimals(value: f64): string {
    let cents = <i32>Math.round(value * 100);
    let rest = cents % 100;
    return (cents / 100).toString() + "." + (rest < 10 ? "0" : "") + rest.toString();
}
