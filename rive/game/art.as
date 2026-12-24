// Port of the scrapyard's drawings in ../../src/world/art.ts.
import { Gradient, GradientStop, Paint } from "rive/paint";
import { CRATE_SIZE, CRUSHER_H, CRUSHER_W, PAD_COOLDOWN_SEC, PAD_RADIUS, PAD_Y, ROCKET_STAGES, UPGRADE_ABSOLUTE_MAX_LEVEL } from "./config";
import { BUS, CONTAINER, FORKLIFT, HUMVEE, MUSCLE, PICKUP, SEDAN, TANK, Wreck } from "./chain";
import { GOLD_MEDAL, SILVER } from "./balance";
import { Drone } from "./drones";
import { Pen, arc, box, fade, shape, xy } from "./pen";
import { Rival } from "./rivals";
import { Pad, money } from "./sim";
import { CHAIN, ENGINE, GameState, MAGNET, TruckTier } from "./state";
import { Crate, DropOff } from "./world";
import { COIN, DEBRIS, SHOCKWAVE_SEC, SMOKE, Vfx } from "./vfx";

const TAU: f64 = Math.PI * 2;

/// Where something is drawn: between two physics steps, not on one.
export class Pose {
    constructor(public x: f64, public y: f64, public angle: f64) {}
}

export function drawCrusher(pen: Pen, drop: DropOff, slam: f64, hasWrecks: bool, time: f64): void {
    let x = drop.x;
    let y = drop.y;
    let w = CRUSHER_W;
    let h = CRUSHER_H;
    pen.rect(x - 4, y + 4, w + 12, h + 10, fade(0xFF000000, 0.42));

    let housing = pen.path();
    box(housing, x - 8, y - 8, w + 16, h + 16);
    pen.renderer.save();
    pen.clip(housing);
    pen.rect(x - 8, y - 8, w + 16, h + 16, 0xFFF59E0B);
    let stripes = pen.path();
    for (let i = -h; i < w + h + 32; i += 20) {
        let left = x - 8 + i;
        shape(stripes, [left, y - 8, left + 10, y - 8, left - 14, y + h + 16, left - 24, y + h + 16]);
    }
    pen.fill(stripes, 0xFF111827);
    pen.pop();

    pen.rect(x, y, w, h, 0xFF0F172A);
    let jaw = 14 + Math.sin(slam * Math.PI) * h * 0.34;
    pen.rect(x + 2, y + 2, w - 4, jaw, 0xFF475569);
    pen.rect(x + 2, y + h - 2 - jaw, w - 4, jaw, 0xFF475569);
    for (let tooth = x + 6; tooth < x + w - 10; tooth += 14) {
        pen.rect(tooth, y + jaw, 8, 5, 0xFFCBD5E1);
        pen.rect(tooth, y + h - jaw - 5, 8, 5, 0xFFCBD5E1);
    }
    let pulse = 0.5 + 0.5 * Math.sin(time * 6);
    pen.strokeRect(x, y, w, h, hasWrecks ? fade(0xFFFB923C, 0.55 + pulse * 0.45) : 0xFFEB5E28, hasWrecks ? 3.5 : 2);
    pen.text(drop.label, x + w / 2, y + h / 2, 12, 900, 0xFFF8FAFC);

    if (hasWrecks) {
        let cy = y - 18 + Math.sin(time * 7) * 4;
        let half = pen.textWidth("DROP HERE", 11, 800) / 2;
        pen.text("DROP HERE", x + w / 2, cy, 11, 800, 0xFFFFD166);
        for (let side: f64 = -1; side <= 1; side += 2) {
            let cx = x + w / 2 + side * (half + 10);
            pen.poly([cx - 4, cy - 3, cx + 4, cy - 3, cx, cy + 4], 0xFFFFD166);
        }
    }
}

function drawPadIcon(pen: Pen, key: i32, x: f64, y: f64, color: u32): void {
    pen.push(x, y);
    if (key == MAGNET) {
        let shoe = pen.path();
        shoe.moveTo(xy(-6, 7));
        shoe.lineTo(xy(-6, 1));
        arc(shoe, 0, 1, 6, Math.PI, TAU, false);
        shoe.lineTo(xy(6, 7));
        pen.stroke(shoe, color, 2.2, true);
        pen.rect(-7.5, 5, 3, 3, 0xFFF8FAFC);
        pen.rect(4.5, 5, 3, 3, 0xFFF8FAFC);
    } else if (key == CHAIN) {
        for (let side: f64 = -1; side <= 1; side += 2) { drawLink(pen, side * 3.5, 0, 5, 3, -0.4, color, 2.2); }
    } else if (key == ENGINE) {
        pen.poly([2, -7, -4, 1, 0, 1, -2, 7, 4, -1, 0, -1], color);
    } else {
        pen.text("$", 0, 0, 13, 900, color);
    }
    pen.pop();
}

/// An oval ring. Scaling the pen would thin its line, so the oval is built from curves.
function drawLink(pen: Pen, x: f64, y: f64, rx: f64, ry: f64, angle: f64, color: u32, width: f64): void {
    let k: f64 = 0.5523;
    let ring = pen.path();
    ring.moveTo(xy(rx, 0));
    ring.cubicTo(xy(rx, ry * k), xy(rx * k, ry), xy(0, ry));
    ring.cubicTo(xy(-rx * k, ry), xy(-rx, ry * k), xy(-rx, 0));
    ring.cubicTo(xy(-rx, -ry * k), xy(-rx * k, -ry), xy(0, -ry));
    ring.cubicTo(xy(rx * k, -ry), xy(rx, -ry * k), xy(rx, 0));
    ring.close();
    pen.push(x, y, angle);
    pen.stroke(ring, color, width);
    pen.pop();
}

export function drawPad(pen: Pen, pad: Pad, key: i32, state: GameState, time: f64): void {
    let x = pad.x;
    let y = PAD_Y;
    let affordable = state.canAfford(key);
    let capped = state.isCapped(key);
    let maxed = state.levels[key] >= UPGRADE_ABSOLUTE_MAX_LEVEL;

    if (pad.pulse > 0) { pen.strokeCircle(x, y, PAD_RADIUS + (1 - pad.pulse) * 32, fade(pad.color, pad.pulse * 0.9), 4.5); }
    if (affordable) {
        let glow = 0.5 + 0.5 * Math.sin(time * 5.5);
        pen.strokeCircle(x, y, PAD_RADIUS + 5 + glow * 3, fade(pad.color, 0.22 + glow * 0.25), 3);
    }
    let r = PAD_RADIUS * (1 + pad.pulse * 0.1);
    pen.circle(x + 2, y + 4, PAD_RADIUS, fade(0xFF000000, 0.35));
    pen.circle(x, y, r, 0xFF1E293B);
    pen.circle(x, y, r - 4, affordable ? fade(0xFF1E3A34, 0.92) : 0xFF0F172A);
    pen.strokeCircle(x, y, r, affordable ? pad.color : maxed ? 0xFFA855F7 : 0xFF475569, affordable ? 3.5 : 2);
    if (pad.cooldown > 0) {
        pen.strokeArc(x, y, r + 4, -Math.PI / 2, -Math.PI / 2 + pad.cooldown / PAD_COOLDOWN_SEC * TAU, 0xFFFFD166, 3.5);
    }

    drawPadIcon(pen, key, x, y - 20, affordable ? pad.color : 0xFF94A3B8);
    pen.text(pad.label, x, y - 2, 9, 800, 0xFFF8FAFC);
    pen.text("Lv." + state.levels[key].toString() + "/" + state.upgradeCap().toString(), x, y + 10, 9.5, 700, pad.color);
    let price = maxed ? "MAX" : capped ? "Z" + (state.unlockedZones + 1).toString() + " CAP" : "$" + (<i32>state.upgradeCost(key)).toString();
    pen.text(price, x, y + 23, 11, 800, maxed ? 0xFFC084FC : affordable ? 0xFFFFD166 : 0xFF94A3B8);
}

export function drawDronePad(pen: Pen, pad: Pad, state: GameState, time: f64): void {
    let x = pad.x;
    let y = pad.y;
    let maxed = state.helperDrones >= state.balance.droneCosts.length;
    let affordable = state.canAffordDrone();
    if (pad.pulse > 0) { pen.strokeCircle(x, y, pad.radius + (1 - pad.pulse) * 28, fade(pad.color, pad.pulse), 4); }
    if (affordable) {
        let glow = 0.5 + 0.5 * Math.sin(time * 5.5);
        pen.strokeCircle(x, y, pad.radius + 5 + glow * 3, fade(pad.color, 0.24 + glow * 0.28), 3);
    }
    pen.circle(x, y, pad.radius, 0xFF0F172A);
    pen.strokeCircle(x, y, pad.radius, affordable ? pad.color : maxed ? 0xFFA855F7 : 0xFF475569, affordable ? 3.5 : 2);
    pen.rect(x - 8, y - 24, 16, 10, affordable ? pad.color : 0xFF94A3B8);
    pen.circle(x, y - 19, 2.5, 0xFFFDE047);
    pen.text(pad.label, x, y - 3, 9, 800, 0xFFF8FAFC);
    pen.text(state.helperDrones.toString() + "/" + state.balance.droneCosts.length.toString(), x, y + 9, 9.5, 700, pad.color);
    pen.text(maxed ? "MAX" : money(state.balance.droneCosts[state.helperDrones]), x, y + 22, 10.5, 800,
        maxed ? 0xFFC084FC : affordable ? 0xFFFFD166 : 0xFF94A3B8);
}

/// The rocket as far as it is built, standing on `y` = 8.
export function drawRocket(pen: Pen, stage: i32): void {
    if (stage >= 1) { pen.rect(-14, 2, 28, 6, 0xFF64748B); }
    if (stage >= 2) {
        pen.rect(-6, -12, 12, 14, 0xFFE2E8F0);
        pen.poly([-6, -2, -12, 4, -6, 4], 0xFFEF4444);
        pen.poly([6, -2, 12, 4, 6, 4], 0xFFEF4444);
    }
    if (stage >= 3) { pen.poly([0, -22, -6, -12, 6, -12], 0xFFFACC15); }
}

/// The finished rocket taking off from its pad, `time` seconds after the launch.
export function drawLaunch(pen: Pen, pad: Pad, time: f64): void {
    let base = pad.y - 4;
    for (let i = 0; i < 26; i++) {
        let age = time - <f64>i * 0.13;
        if (age <= 0 || age > 2.2) { continue; }
        let born = time - age;
        let spread = age * 46 + 10;
        let y = base + 12 - climb(born) + Math.sin(<f64>i * 1.9) * spread * 0.4;
        pen.circle(pad.x + Math.cos(<f64>i * 2.4) * spread, y, 9 + age * 17, fade(i % 3 == 0 ? 0xFFFDBA74 : 0xFFCBD5E1, 0.5 * (1 - age / 2.2)));
    }
    let size = 1.5 + Math.min(1.2, climb(time) / 260);
    let tremble = time < LIFT_OFF_SEC ? Math.sin(time * 90) * 1.2 : 0;
    pen.push(pad.x + tremble, base - climb(time), 0, size, size);
    let flame = Math.min(1, time / LIFT_OFF_SEC) * (22 + Math.sin(time * 47) * 5);
    pen.poly([-9, 7, 9, 7, 0, 9 + flame], 0xFFF97316);
    pen.poly([-5, 7, 5, 7, 0, 8 + flame * 0.6], 0xFFFDE047);
    drawRocket(pen, ROCKET_STAGES.length);
    pen.pop();
}

const LIFT_OFF_SEC: f64 = 1;

/// How high the rocket is, `time` seconds after the launch.
function climb(time: f64): f64 { return time <= LIFT_OFF_SEC ? 0 : 75 * (time - LIFT_OFF_SEC) * (time - LIFT_OFF_SEC); }

/// A medal on its ribbon, centred on the origin.
export function drawMedal(pen: Pen, medal: i32): void {
    let color: u32 = medal == GOLD_MEDAL ? 0xFFFACC15 : medal == SILVER ? 0xFFCBD5E1 : 0xFFD97745;
    pen.poly([-15, -26, -4, -26, 5, -8, -5, -4], 0xFF38BDF8);
    pen.poly([15, -26, 4, -26, -5, -8, 5, -4], 0xFF0284C7);
    pen.circle(0, 6, 18, 0xFF07090D);
    pen.circle(0, 6, 16.5, color);
    pen.strokeCircle(0, 6, 12.5, fade(0xFF000000, 0.3), 1.5);
    pen.star(0, 6, 8.5, fade(0xFF111827, 0.75));
}

export function drawRocketPad(pen: Pen, pad: Pad, state: GameState, time: f64): void {
    let x = pad.x;
    let y = pad.y;
    let done = state.rocketDone();
    let affordable = state.canAffordRocket();
    if (pad.pulse > 0) { pen.strokeCircle(x, y, pad.radius + (1 - pad.pulse) * 38, fade(pad.color, pad.pulse), 5); }
    if (affordable || done) {
        let glow = 0.5 + 0.5 * Math.sin(time * 5);
        pen.strokeCircle(x, y, pad.radius + 6 + glow * 4, fade(pad.color, 0.28 + glow * 0.35), 3.5);
    }
    pen.circle(x, y, pad.radius, 0xFF0F172A);
    pen.strokeCircle(x, y, pad.radius, affordable || done ? pad.color : 0xFF64748B, 3.5);
    pen.push(x, y - 14);
    if (state.rocketStage == 0) {
        // Nothing stands yet, so the plan of the rocket shows through.
        pen.renderer.save();
        pen.alpha(0.35);
        drawRocket(pen, ROCKET_STAGES.length);
        pen.pop();
    } else if (!done) {
        drawRocket(pen, state.rocketStage);
    }
    pen.pop();
    pen.text(done ? "LAUNCHED!" : pad.label, x, y + 4, 9.5, 900, 0xFFFEF08A);
    pen.text(done ? "DRIVE ON FOR" : "Stage " + state.rocketStage.toString() + "/" + ROCKET_STAGES.length.toString(),
        x, y + 16, done ? 7.5 : 9, 700, 0xFF94A3B8);
    pen.text(done ? "RESULTS" : money(state.rocketCost()), x, y + 29, 11, 900, done ? 0xFF4ADE80 : affordable ? 0xFFFFD166 : 0xFF94A3B8);
}

export function drawDrone(pen: Pen, drone: Drone, pose: Pose, carried: Pose?, time: f64): void {
    if (carried != null) { dashedLine(pen, pose.x, pose.y, carried.x, carried.y, 6, 4, fade(0xFF22D3EE, 0.78), 3); }
    pen.push(pose.x, pose.y, pose.angle);
    pen.rect(-12, -8, 28, 20, fade(0xFF000000, 0.35));
    pen.rect(-11, -11, 8, 4, 0xFF0F172A);
    pen.rect(3, -11, 8, 4, 0xFF0F172A);
    pen.rect(-11, 7, 8, 4, 0xFF0F172A);
    pen.rect(3, 7, 8, 4, 0xFF0F172A);
    pen.rect(-13, -9, 26, 18, 0xFF0891B2);
    pen.rect(-9, -6, 18, 12, 0xFF22D3EE);
    pen.circle(2, 0, 3.5, Math.sin(time * 14 + <f64>drone.id) > 0 ? 0xFFFDE047 : 0xFFF8FAFC);
    pen.strokeRect(-13, -9, 26, 18, 0xFF0F172A, 1.6);
    pen.pop();
}

export function drawChain(pen: Pen, hitchX: f64, hitchY: f64, chained: Pose[]): void {
    let fromX = hitchX;
    let fromY = hitchY;
    for (let c = 0; c < chained.length; c++) {
        let dx = chained[c].x - fromX;
        let dy = chained[c].y - fromY;
        let angle = Math.atan2(dy, dx);
        let count = <i32>Math.max(1, Math.floor(Math.hypot(dx, dy) / 11));
        for (let i = 0; i <= count; i++) {
            let t = <f64>i / <f64>count;
            pen.push(fromX + dx * t, fromY + dy * t, angle);
            pen.ellipse(1, 2, 5.5, 3, 0, fade(0xFF000000, 0.35));
            drawLink(pen, 0, 0, 5.2, 2.7, 0, i % 2 == 0 ? 0xFF94A3B8 : 0xFFE2E8F0, 2.4);
            pen.pop();
        }
        fromX = chained[c].x;
        fromY = chained[c].y;
    }
}

export function drawCrate(pen: Pen, crate: Crate): void {
    let half = CRATE_SIZE / 2;
    pen.push(crate.x, crate.y);
    pen.rect(-half + 2, -half + 3, CRATE_SIZE, CRATE_SIZE, fade(0xFF000000, 0.34));
    pen.rect(-half, -half, CRATE_SIZE, CRATE_SIZE, crate.color);
    let brace = pen.path();
    brace.moveTo(xy(-half + 3, -half + 3));
    brace.lineTo(xy(half - 3, half - 3));
    brace.moveTo(xy(half - 3, -half + 3));
    brace.lineTo(xy(-half + 3, half - 3));
    pen.stroke(brace, fade(0xFFFEF08A, 0.45), 2);
    pen.strokeRect(-half, -half, CRATE_SIZE, CRATE_SIZE, 0xFF451A03, 2);
    pen.pop();
}

export function drawWreck(pen: Pen, wreck: Wreck, pose: Pose, time: f64): void {
    let type = wreck.type();
    let w = type.width;
    let h = type.height;
    let hw = w / 2;
    let hh = h / 2;
    if (wreck.golden) {
        let pulse = 0.5 + 0.5 * Math.sin(time * 8);
        let radius = Math.max(hw, hh) + 12 + pulse * 5;
        pen.circle(pose.x, pose.y, radius, fade(0xFFFACC15, 0.18 + pulse * 0.16));
        pen.strokeCircle(pose.x, pose.y, radius, 0xFFFDE047, 2.5);
        if (!wreck.chained) {
            pen.text("5× (" + (<i32>Math.ceil(wreck.secondsLeft)).toString() + "s)", pose.x, pose.y - radius - 9, 11, 900, 0xFFFEF08A);
        }
    }
    pen.push(pose.x, pose.y, pose.angle);
    pen.rect(-hw + 3, -hh + 5, w, h, fade(0xFF000000, 0.38));
    if (wreck.chained) { pen.strokeRect(-hw - 2, -hh - 2, w + 4, h + 4, fade(0xFFFFD166, 0.85), 4); }

    if (wreck.kind == TANK) {
        pen.rect(-hw - 1, -hh - 3, w + 2, 7, 0xFF18181B);
        pen.rect(-hw - 1, hh - 4, w + 2, 7, 0xFF18181B);
    } else if (wreck.kind != CONTAINER) {
        let wheel = Math.min(11, w * 0.24);
        pen.rect(-hw + 4, -hh - 2.5, wheel, 4, 0xFF111827);
        pen.rect(hw - 4 - wheel, -hh - 2.5, wheel, 4, 0xFF111827);
        pen.rect(-hw + 4, hh - 1.5, wheel, 4, 0xFF111827);
        pen.rect(hw - 4 - wheel, hh - 1.5, wheel, 4, 0xFF111827);
    }

    pen.rect(-hw, -hh, w, h, wreck.color());
    pen.rect(-hw + 1, -hh + 1, w - 2, h * 0.28, fade(0xFFFFFFFF, 0.16));
    pen.rect(-hw + 1, hh - h * 0.25, w - 2, h * 0.24, fade(0xFF000000, 0.2));

    if (wreck.kind == SEDAN || wreck.kind == MUSCLE) {
        pen.rect(hw * 0.18, -hh + 3, hw * 0.36, h - 6, 0xFF1E293B);
        pen.rect(-hw * 0.52, -hh + 3, hw * 0.24, h - 6, 0xFF1E293B);
        pen.rect(-hw * 0.26, -hh + 3, hw * 0.42, h - 6, fade(0xFFFFFFFF, 0.12));
        if (wreck.kind == MUSCLE) {
            pen.rect(-hw + 2, -3.5, w - 4, 2, fade(0xFFFFFFFF, 0.65));
            pen.rect(-hw + 2, 1.5, w - 4, 2, fade(0xFFFFFFFF, 0.65));
        }
    } else if (wreck.kind == PICKUP) {
        pen.rect(-hw + 3, -hh + 3, w * 0.44, h - 6, 0xFF1F2937);
        pen.rect(hw * 0.24, -hh + 3, hw * 0.32, h - 6, 0xFF0F172A);
    } else if (wreck.kind == BUS) {
        pen.rect(-hw + 6, -hh + 2, w - 12, 4, 0xFF1E293B);
        pen.rect(-hw + 6, hh - 6, w - 12, 4, 0xFF1E293B);
        pen.rect(hw - 7, -hh + 4, 5, h - 8, 0xFF1E293B);
        pen.rect(-10, -5, 10, 10, fade(0xFFFFFFFF, 0.35));
        pen.rect(8, -5, 10, 10, fade(0xFFFFFFFF, 0.35));
    } else if (wreck.kind == FORKLIFT) {
        pen.rect(hw, -hh + 4, 13, 3.5, 0xFFCBD5E1);
        pen.rect(hw, hh - 7.5, 13, 3.5, 0xFFCBD5E1);
        pen.strokeRect(-hw * 0.35, -hh + 4, hw * 0.85, h - 8, 0xFF0F172A, 2.5);
    } else if (wreck.kind == CONTAINER) {
        for (let x = -hw + 8; x < hw - 4; x += 9) { pen.rect(x - 1, -hh + 2, 2, h - 4, fade(0xFF000000, 0.28)); }
        pen.rect(-hw + 6, -3, w - 12, 6, fade(0xFFFFFFFF, 0.25));
    } else if (wreck.kind == HUMVEE) {
        pen.rect(hw * 0.2, -hh + 4, hw * 0.28, h - 8, 0xFF1E293B);
        pen.circle(-4, 0, 7, 0xFF365314);
    } else {
        pen.circle(-3, 0, 12, 0xFF2B3022);
        pen.strokeCircle(-3, 0, 12, 0xFF18181B, 2);
        pen.rect(6, -3, 28, 6, 0xFF3F4732);
        pen.rect(30, -4, 5, 8, 0xFF18181B);
    }
    pen.strokeRect(-hw, -hh, w, h, wreck.golden ? 0xFFFEF08A : wreck.chained ? 0xFFFFD166 : fade(0xFF000000, 0.65), wreck.golden ? 2.6 : 1.8);
    pen.pop();
}

const BEAM: Paint = new Paint();

export function drawTruck(pen: Pen, pose: Pose, radius: f64, tier: TruckTier, tierIndex: i32, color: u32, time: f64): void {
    let scale = tier.bodyScale;
    let len = radius * 2.35 * scale;
    let wid = radius * 1.48 * scale;
    let hl = len / 2;
    let hw = wid / 2;
    pen.push(pose.x, pose.y, pose.angle);

    if (BEAM.gradient == null) {
        BEAM.gradient = Gradient.linear(xy(0, 0), xy(95, 0), [GradientStop(0, fade(0xFFFEF08A, 0.22)), GradientStop(1, 0x00FEF08A)]);
    }
    let beam = pen.path();
    shape(beam, [-2, -hw * 0.65, 95, -hw * 1.55, 95, hw * 1.55, -2, hw * 0.65]);
    pen.push(hl, 0, 0, scale, 1);
    pen.fillWith(beam, BEAM);
    pen.pop();

    pen.rect(-hl + 3, -hw + 5, len, wid, fade(0xFF000000, 0.42));

    let tireL = 12 * scale;
    let tireW = 5.5 * scale;
    let axles: f64[] = [hl - tireL - 5, -hl + 5];
    if (tierIndex >= 2) { axles.push(-hl + 19 * scale); }
    for (let i = 0; i < axles.length; i++) {
        pen.rect(axles[i], -hw - tireW + 2, tireL, tireW, 0xFF0F172A);
        pen.rect(axles[i], hw - 2, tireL, tireW, 0xFF0F172A);
    }

    pen.rect(-hl, -hw + 1, len * 0.54, wid - 2, 0xFF334155);
    pen.line(-hl + 4, -hw * 0.48, -2, -hw * 0.25, 0xFF94A3B8, 2.6);
    pen.line(-hl + 4, hw * 0.48, -2, hw * 0.25, 0xFF94A3B8, 2.6);
    pen.circle(-hl + 2, 0, 4.5 * scale, fade(0xFF38BDF8, 0.6 + 0.4 * Math.sin(time * 8)));

    pen.rect(-2, -hw, hl + 2, wid, color);
    pen.rect(-1, -hw + 2, hl, wid * 0.28, fade(0xFFFFFFFF, 0.2));
    pen.rect(hl * 0.28, -hw + 4, hl * 0.42, wid - 8, 0xFF0F172A);
    pen.poly([hl * 0.34, -hw + 5, hl * 0.56, -hw + 5, hl * 0.42, hw - 5, hl * 0.3, hw - 5], fade(0xFFBAE6FD, 0.28));

    let flash = Math.sin(time * 12) > 0;
    pen.rect(hl * 0.04, -hw * 0.55, 5, wid * 0.55, 0xFF1E293B);
    pen.rect(hl * 0.04, -hw * 0.52, 5, wid * 0.24, flash ? 0xFFFDE047 : 0xFF38BDF8);
    pen.rect(hl * 0.04, hw * 0.04, 5, wid * 0.24, flash ? 0xFF38BDF8 : 0xFFFDE047);

    pen.rect(hl - 1, -hw + 1, 4 + <f64>tierIndex * 1.5, wid - 2, tierIndex >= 1 ? 0xFFE2E8F0 : 0xFF94A3B8);
    pen.rect(hl - 2, -hw + 3, 3, 5, 0xFFFEF08A);
    pen.rect(hl - 2, hw - 8, 3, 5, 0xFFFEF08A);
    pen.strokeRect(-hl, -hw, len, wid, fade(0xFF000000, 0.65), 2);
    pen.pop();
}

/// The line a rival or drone tows with, dashed.
function dashedLine(pen: Pen, x1: f64, y1: f64, x2: f64, y2: f64, dash: f64, gap: f64, color: u32, width: f64): void {
    let length = Math.hypot(x2 - x1, y2 - y1);
    if (length < 0.01) { return; }
    let dx = (x2 - x1) / length;
    let dy = (y2 - y1) / length;
    let dashes = pen.path();
    for (let at: f64 = 0; at < length; at += dash + gap) {
        let end = Math.min(length, at + dash);
        dashes.moveTo(xy(x1 + dx * at, y1 + dy * at));
        dashes.lineTo(xy(x1 + dx * end, y1 + dy * end));
    }
    pen.stroke(dashes, color, width);
}

export function drawRival(pen: Pen, rival: Rival, pose: Pose, carried: Pose[], time: f64): void {
    let fromX = pose.x - Math.cos(pose.angle) * 24;
    let fromY = pose.y - Math.sin(pose.angle) * 24;
    for (let i = 0; i < carried.length; i++) {
        dashedLine(pen, fromX, fromY, carried[i].x, carried[i].y, 7, 4, rival.color, 3);
        fromX = carried[i].x;
        fromY = carried[i].y;
    }

    let len = rival.radius * 2.3;
    let wid = rival.radius * 1.45;
    let hl = len / 2;
    let hw = wid / 2;
    pen.push(pose.x, pose.y, pose.angle);
    pen.rect(-hl + 3, -hw + 5, len, wid, fade(0xFF000000, 0.42));
    for (let side = 0; side < 2; side++) {
        let y = side == 0 ? -hw - 3.5 : hw - 1.5;
        pen.rect(hl - 16, y, 11, 5, 0xFF0F172A);
        pen.rect(-hl + 5, y, 11, 5, 0xFF0F172A);
    }
    pen.rect(-hl, -hw + 1, len * 0.52, wid - 2, 0xFF1F2937);
    pen.rect(-2, -hw, hl + 2, wid, rival.color);
    pen.rect(hl * 0.28, -hw + 4, hl * 0.4, wid - 8, 0xFF0F172A);
    pen.rect(hl * 0.02, -hw * 0.45, 5, wid * 0.45, Math.sin(time * 14 + <f64>rival.id * 2) > 0 ? 0xFFEF4444 : 0xFFFEF08A);
    pen.rect(hl - 1, -hw + 1, 4, wid - 2, 0xFFCBD5E1);
    pen.strokeRect(-hl, -hw, len, wid, 0xFF0F172A, 2);
    pen.pop();

    if (rival.stun > 0) {
        pen.text("STUNNED!", pose.x, pose.y - 34, 11, 900, 0xFFFDE047);
        return;
    }
    let label = rival.hunting ? rival.name + " STEALING!" : rival.name + " (" + carried.length.toString() + "/" + rival.capacity.toString() + ")";
    let half = pen.textWidth(label, 10, 800) / 2 + 5;
    pen.rect(pose.x - half, pose.y - 37, half * 2, 15, rival.hunting ? fade(0xFF7F1D1D, 0.9) : fade(0xFF0F172A, 0.8));
    pen.text(label, pose.x, pose.y - 29.5, 10, 800, rival.hunting ? 0xFFFEF08A : rival.color);
}

/// Stars circling the player's truck while it is stunned.
export function drawDizzy(pen: Pen, truck: Pose, time: f64): void {
    for (let i = 0; i < 3; i++) {
        let angle = time * 7 + <f64>i * TAU / 3;
        pen.circle(truck.x + Math.cos(angle) * 22, truck.y - 26 + Math.sin(angle) * 7, 3.5, 0xFFFDE047);
    }
    pen.text("STUNNED!", truck.x, truck.y - 42, 11, 900, 0xFFF87171);
}

export function drawTireMarks(pen: Pen, vfx: Vfx): void {
    for (let i = 0; i < vfx.tireMarks.length; i++) {
        let mark = vfx.tireMarks[i];
        pen.line(mark.x1, mark.y1, mark.x2, mark.y2, fade(0xFF0A0A0C, mark.life / 2.8 * 0.22), 4.5, true);
    }
}

export function drawParticles(pen: Pen, vfx: Vfx): void {
    for (let i = 0; i < vfx.shockwaves.length; i++) {
        let shock = vfx.shockwaves[i];
        let t = shock.life / SHOCKWAVE_SEC;
        pen.strokeCircle(shock.x, shock.y, shock.radius, fade(shock.color, t * 0.9), 2 + t * 5);
    }
    for (let i = 0; i < vfx.particles.length; i++) {
        let p = vfx.particles[i];
        let t = Math.max(0, Math.min(1, p.life / p.maxLife));
        if (p.kind == SMOKE) {
            pen.circle(p.x, p.y, p.size, fade(p.color, t * 0.28));
        } else if (p.kind == COIN) {
            let squash = 0.45 + 0.55 * Math.abs(Math.cos(p.rotation));
            pen.ellipse(p.x, p.y, p.size * squash, p.size, 0, fade(0xFFF59E0B, t));
            pen.ellipse(p.x, p.y, p.size * 0.72 * squash, p.size * 0.72, 0, fade(0xFFFDE047, t));
        } else if (p.kind == DEBRIS) {
            pen.push(p.x, p.y, p.rotation);
            pen.rect(-p.size / 2, -p.size * 0.35, p.size, p.size * 0.7, fade(p.color, t));
            pen.strokeRect(-p.size / 2, -p.size * 0.35, p.size, p.size * 0.7, fade(0xFF000000, 0.45 * t), 1);
            pen.pop();
        } else {
            pen.circle(p.x, p.y, p.size * (0.5 + 0.5 * t), fade(p.color, t));
        }
    }
}

/// The slowly turning dashed ring that shows the magnet's reach.
export function drawMagnetRing(pen: Pen, x: f64, y: f64, radius: f64, time: f64): void {
    let ring = pen.path();
    let step = 22 / radius;
    let count = <i32>Math.round(TAU / step);
    step = TAU / <f64>count;
    for (let i = 0; i < count; i++) { arc(ring, 0, 0, radius, <f64>i * step, <f64>i * step + 12 / radius); }
    pen.push(x, y, time * 0.6);
    pen.stroke(ring, fade(0xFF38BDF8, 0.2), 1.8);
    pen.pop();
}

/// An arrow circling the truck that points at something too far to notice.
export function drawWayfinder(pen: Pen, x: f64, y: f64, targetX: f64, targetY: f64, orbit: f64, color: u32, time: f64): void {
    let dx = targetX - x;
    let dy = targetY - y;
    if (Math.hypot(dx, dy) < orbit + 40) { return; }
    let angle = Math.atan2(dy, dx);
    let r = orbit + Math.sin(time * 6) * 4;
    let arrow = pen.path();
    shape(arrow, [12, 0, -7, -8, -4, 0, -7, 8]);
    pen.push(x + Math.cos(angle) * r, y + Math.sin(angle) * r, angle);
    pen.fill(arrow, color);
    pen.stroke(arrow, fade(0xFF0F172A, 0.85), 2);
    pen.pop();
}
