// Port of ../../src/world/bots.ts: AI haulers that compete for wrecks, steal from the player's
// chain and ram.
import { ZONE_SIZE } from "./config";
import { Wreck } from "./chain";
import { GameState, WINCH } from "./state";
import { Truck, angleDelta } from "./truck";
import { DropOff, World, nearestDropOff } from "./world";

const NAMES: string[] = ["RUSTY RICK", "IRON VEX", "SCRAP KING"];
const COLORS: u32[] = [0xFFEF4444, 0xFF84CC16, 0xFFC084FC];

const EDGE_MARGIN: f64 = 44;
const LINK_SPACING: f64 = 36;
const MAGNET_REACH: f64 = 58;
const DROP_REACH: f64 = 44;
const AMBUSH_RANGE: f64 = 480;
const GOLDEN_AMBUSH_RANGE: f64 = 680;
/// How much nearer a golden wreck seems to a rival.
const GOLDEN_PULL: f64 = 0.35;
const STEAL_COOLDOWN_SEC: f64 = 2.4;

export class Rival {
    prevX: f64;
    prevY: f64;
    vx: f64 = 0;
    vy: f64 = 0;
    angle: f64 = Math.PI;
    prevAngle: f64 = Math.PI;
    radius: f64 = 21;
    /// Wrecks in tow, nearest first.
    carried: Wreck[] = [];
    /// Seconds until a rammed rival drives again.
    stun: f64 = 0;
    stealCooldown: f64 = 0;
    hunting: bool = false;

    constructor(public id: i32, public name: string, public color: u32, public x: f64, public y: f64, public capacity: i32) {
        this.prevX = x;
        this.prevY = y;
    }
}

/// What `updateRivals` reports. The game answers with sounds, texts and stuns.
export abstract class RivalEvents {
    abstract rivalCrushed(rival: Rival, x: f64, y: f64, colors: u32[]): void;
    abstract rivalStunned(rival: Rival, dropped: i32, x: f64, y: f64): void;
    abstract playerStunned(rival: Rival, x: f64, y: f64): void;
    abstract bumped(x: f64, y: f64): void;
    abstract loadStolen(rival: Rival, wreck: Wreck): void;
}

/// Keeps the rivals that belong to this many open zones: one, two, then three.
export function syncRivals(rivals: Rival[], unlockedZones: i32): void {
    let target = min(3, max(1, unlockedZones));
    while (rivals.length < target) {
        let i = rivals.length;
        rivals.push(new Rival(i + 1, NAMES[i], COLORS[i], <f64>min(unlockedZones - 1, i) * ZONE_SIZE + 920, 260 + <f64>i * 240, 3 + i));
    }
    rivals.length = target;
}

export function updateRivals(
    rivals: Rival[], truck: Truck, playerChain: Wreck[], world: World, state: GameState,
    playerBoosting: bool, playerInvulnerable: f64, dt: f64, events: RivalEvents
): void {
    syncRivals(rivals, state.unlockedZones);
    let playerHasGolden = hasGolden(playerChain);
    for (let i = 0; i < rivals.length; i++) {
        let rival = rivals[i];
        rememberPose(rival);
        rival.hunting = false;
        rival.carried = rival.carried.filter((wreck) => !wreck.gone);
        rival.stealCooldown = Math.max(0, rival.stealCooldown - dt);
        if (rival.stun > 0) {
            rival.stun = Math.max(0, rival.stun - dt);
            rival.vx *= Math.exp(-6 * dt);
            rival.vy *= Math.exp(-6 * dt);
            rival.x += rival.vx * dt;
            rival.y += rival.vy * dt;
            continue;
        }
        if (playerInvulnerable <= 0) { stealTail(rival, playerChain, state, events); }
        if (collide(rival, truck, state, playerBoosting, playerInvulnerable, events)) { continue; }

        // A wreck caught in this step is only towed from the next one.
        let towed = rival.carried.length;
        if (towed >= rival.capacity || hasGolden(rival.carried)) {
            let drop = nearestDropOff(rival.x, rival.y, state.unlockedZones);
            if (deliver(rival, drop, world, events)) { continue; }
            steer(rival, drop.centerX, drop.centerY, towed, state, dt);
        } else if (wantsPlayersLoad(rival, truck, playerChain, playerHasGolden, playerInvulnerable)) {
            let tail = playerChain[playerChain.length - 1];
            rival.hunting = true;
            steer(rival, tail.x, tail.y, towed, state, dt);
        } else {
            let wreck = nearestFree(rival, world);
            if (wreck != null) {
                if (Math.hypot(wreck.x - rival.x, wreck.y - rival.y) <= MAGNET_REACH) { take(rival, wreck); }
                steer(rival, wreck.x, wreck.y, towed, state, dt);
            }
        }
        drive(rival, towed, <f64>state.unlockedZones * ZONE_SIZE, dt);
    }
}

function rememberPose(rival: Rival): void {
    rival.prevX = rival.x;
    rival.prevY = rival.y;
    rival.prevAngle = rival.angle;
    for (let i = 0; i < rival.carried.length; i++) {
        let wreck = rival.carried[i];
        wreck.prevX = wreck.x;
        wreck.prevY = wreck.y;
        wreck.prevAngle = wreck.angle;
    }
}

function take(rival: Rival, wreck: Wreck): void {
    wreck.rival = true;
    rival.carried.push(wreck);
}

/// Snatches the last wreck off the player's chain when the rival touches it.
function stealTail(rival: Rival, playerChain: Wreck[], state: GameState, events: RivalEvents): void {
    if (rival.stealCooldown > 0 || state.addons[WINCH] >= 3 || playerChain.length == 0 || rival.carried.length >= rival.capacity) { return; }
    let tail = playerChain[playerChain.length - 1];
    let reach = rival.radius + Math.max(tail.type().width, tail.type().height) * 0.55 + 10;
    if (Math.hypot(tail.x - rival.x, tail.y - rival.y) > reach) { return; }
    playerChain.pop();
    tail.chained = false;
    take(rival, tail);
    rival.stealCooldown = STEAL_COOLDOWN_SEC;
    events.loadStolen(rival, tail);
}

/// Settles a collision with the player: the harder hit stuns the other. True if somebody was stunned.
function collide(rival: Rival, truck: Truck, state: GameState, boosting: bool, invulnerable: f64, events: RivalEvents): bool {
    let distance = Math.hypot(truck.x - rival.x, truck.y - rival.y);
    let touching = truck.radius + rival.radius + 4;
    if (distance >= touching) { return false; }
    let hitX = (truck.x + rival.x) * 0.5;
    let hitY = (truck.y + rival.y) * 0.5;
    let away = Math.atan2(rival.y - truck.y, rival.x - truck.x);
    let cos = Math.cos(away);
    let sin = Math.sin(away);
    let playerSpeed = truck.speed();
    let rivalSpeed = Math.hypot(rival.vx, rival.vy);

    if (playerSpeed * state.ramPower(boosting) >= rivalSpeed && playerSpeed > 95) {
        let dropped = rival.carried.length;
        for (let i = 0; i < dropped; i++) {
            let wreck = rival.carried[i];
            wreck.rival = false;
            wreck.vx = (Math.random() - 0.5) * 90;
            wreck.vy = (Math.random() - 0.5) * 90;
        }
        rival.carried.length = 0;
        rival.stun = state.rivalStunSeconds();
        rival.vx = cos * 260;
        rival.vy = sin * 260;
        events.rivalStunned(rival, dropped, hitX, hitY);
        return true;
    }
    if (invulnerable <= 0 && rivalSpeed > 85) {
        truck.vx = -cos * 250;
        truck.vy = -sin * 250;
        rival.vx = cos * 95;
        rival.vy = sin * 95;
        events.playerStunned(rival, hitX, hitY);
        return true;
    }
    let overlap = touching - distance;
    rival.x += cos * overlap * 0.6;
    rival.y += sin * overlap * 0.6;
    truck.x -= cos * overlap * 0.4;
    truck.y -= sin * overlap * 0.4;
    rival.vx += cos * 85;
    rival.vy += sin * 85;
    truck.vx -= cos * 65;
    truck.vy -= sin * 65;
    events.bumped(hitX, hitY);
    return false;
}

/// Crushes the whole load once the rival is at the drop-off.
function deliver(rival: Rival, drop: DropOff, world: World, events: RivalEvents): bool {
    if (drop.distance(rival.x, rival.y) > DROP_REACH) { return false; }
    let colors: u32[] = [];
    for (let i = 0; i < rival.carried.length; i++) {
        colors.push(rival.carried[i].color());
        world.crush(rival.carried[i]);
    }
    rival.carried.length = 0;
    events.rivalCrushed(rival, drop.centerX, drop.centerY, colors);
    return true;
}

function hasGolden(wrecks: Wreck[]): bool { return wrecks.some((wreck) => wreck.golden); }

function wantsPlayersLoad(rival: Rival, truck: Truck, playerChain: Wreck[], golden: bool, invulnerable: f64): bool {
    return rival.stealCooldown <= 0 && invulnerable <= 0 && playerChain.length >= (golden ? 1 : 2)
        && Math.hypot(truck.x - rival.x, truck.y - rival.y) <= (golden ? GOLDEN_AMBUSH_RANGE : AMBUSH_RANGE);
}

function nearestFree(rival: Rival, world: World): Wreck? {
    let best: Wreck? = null;
    let bestDistance: f64 = Infinity;
    for (let i = 0; i < world.wrecks.length; i++) {
        let wreck = world.wrecks[i];
        if (!wreck.isFree()) { continue; }
        let distance = Math.hypot(wreck.x - rival.x, wreck.y - rival.y) * (wreck.golden ? GOLDEN_PULL : 1);
        if (distance < bestDistance) {
            bestDistance = distance;
            best = wreck;
        }
    }
    return best;
}

function steer(rival: Rival, x: f64, y: f64, towed: i32, state: GameState, dt: f64): void {
    let dx = x - rival.x;
    let dy = y - rival.y;
    let distance = Math.hypot(dx, dy);
    if (distance == 0) { distance = 1; }
    let speed = (205 + <f64>state.unlockedZones * 12) * (rival.hunting ? 1.12 : 1) * Math.max(0.62, 1 - <f64>towed * 0.06);
    let blend = Math.min(1, 5.5 * dt);
    rival.vx += (dx / distance * speed - rival.vx) * blend;
    rival.vy += (dy / distance * speed - rival.vy) * blend;
}

function drive(rival: Rival, towed: i32, worldWidth: f64, dt: f64): void {
    rival.x = Math.max(EDGE_MARGIN, Math.min(worldWidth - EDGE_MARGIN, rival.x + rival.vx * dt));
    rival.y = Math.max(EDGE_MARGIN, Math.min(ZONE_SIZE - EDGE_MARGIN, rival.y + rival.vy * dt));
    if (Math.hypot(rival.vx, rival.vy) > 15) {
        rival.angle += angleDelta(rival.angle, Math.atan2(rival.vy, rival.vx)) * Math.min(1, 9 * dt);
    }
    let leaderX = rival.x - Math.cos(rival.angle) * 24;
    let leaderY = rival.y - Math.sin(rival.angle) * 24;
    for (let i = 0; i < towed; i++) {
        let wreck = rival.carried[i];
        let dx = wreck.x - leaderX;
        let dy = wreck.y - leaderY;
        let distance = Math.hypot(dx, dy);
        if (distance > LINK_SPACING) {
            wreck.x = leaderX + dx / distance * LINK_SPACING;
            wreck.y = leaderY + dy / distance * LINK_SPACING;
        }
        wreck.angle = Math.atan2(leaderY - wreck.y, leaderX - wreck.x);
        leaderX = wreck.x;
        leaderY = wreck.y;
    }
}
