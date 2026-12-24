// Port of ../../src/ui/hud.ts and title.ts, plus the nitro and mute buttons. The plate with the tow count
// beside the mute button is new.
import { Gradient, GradientStop, Paint } from "rive/paint";
import { Path } from "rive/path";
import { drawTruck, Pose } from "./art";
import { Input, STICK_RADIUS } from "./input";
import { CENTER, LEFT, Pen, RIGHT, arc, box, fade, shape, verticalGradient, xy } from "./pen";
import { money } from "./sim";
import { GameState, TRUCK_TIERS } from "./state";
import { ZONES } from "./world";

const PLATE_HEIGHT: f64 = 56;
const NITRO_W: f64 = 84;
const NITRO_H: f64 = 56;
const MUTE_X: f64 = 12;
const MUTE_Y: f64 = 76;
const MUTE_SIZE: f64 = 38;
const CARD_W: f64 = 360;
const CARD_H: f64 = 318;

/// A plate with the given corners cut off: 1 top left, 2 top right, 4 bottom right, 8 bottom left.
function plate(path: Path, x: f64, y: f64, w: f64, h: f64, cut: f64, corners: i32): void {
    let tl = corners & 1 ? cut : 0;
    let tr = corners & 2 ? cut : 0;
    let br = corners & 4 ? cut : 0;
    let bl = corners & 8 ? cut : 0;
    shape(path, [x + tl, y, x + w - tr, y, x + w, y + tr, x + w, y + h - br, x + w - br, y + h, x + bl, y + h, x, y + h - bl, x, y + tl]);
}

export class Hud {
    private metal: Paint = new Paint();
    private nitroFill: Paint = new Paint();
    private nitroBody: Paint = new Paint();
    private steel: Paint = new Paint();
    private cardMetal: Paint = new Paint();
    private button: Paint = new Paint();
    private shade: Paint = new Paint();

    constructor() {
        this.metal.gradient = Gradient.linear(xy(0, 0), xy(0, PLATE_HEIGHT),
            [GradientStop(0, 0xFF2A323E), GradientStop(0.5, 0xFF1B2029), GradientStop(1, 0xFF12161D)]);
        this.nitroFill.gradient = verticalGradient(NITRO_H, fade(0xFF38BDF8, 0.65), fade(0xFF0284C7, 0.65));
        this.nitroBody.gradient = verticalGradient(NITRO_H, 0xFF0C1322, 0xFF0C1322);
        this.steel.gradient = verticalGradient(MUTE_SIZE, 0xFF334155, 0xFF1E293B);
        this.cardMetal.gradient = verticalGradient(CARD_H, 0xFF272E38, 0xFF151921);
        this.button.gradient = verticalGradient(48, 0xFFFBBF24, 0xFFD97706);
        this.shade.gradient = Gradient.radial(xy(0, 0), 1, [GradientStop(0, fade(0xFF0F172A, 0.62)), GradientStop(1, fade(0xFF020617, 0.88))]);
    }

    drawBar(pen: Pen, state: GameState, zone: i32, width: f64): void {
        let w = Math.min(width - 20, 780);
        let h = PLATE_HEIGHT;
        let compact = w < 460;
        pen.push((width - w) / 2, 10);

        let shadow = pen.path();
        plate(shadow, 0, 4, w, h, 10, 15);
        pen.fill(shadow, 0xFF07090D);
        let body = pen.path();
        plate(body, 0, 0, w, h, 10, 15);
        pen.fillWith(body, this.metal);
        pen.renderer.save();
        pen.clip(body);
        pen.rect(0, 0, w, 3, fade(0xFFFFFFFF, 0.1));
        pen.rect(0, 0, 5, h, 0xFFF59E0B);
        pen.rect(w - 5, 0, 5, h, 0xFF38BDF8);
        pen.pop();
        pen.stroke(body, 0xFF526072, 2);
        for (let i = 0; i < 4; i++) {
            let x: f64 = i % 2 == 0 ? 12 : w - 12;
            let y: f64 = i < 2 ? 9 : h - 9;
            pen.circle(x, y, 2.3, 0xFF090B0F);
            pen.circle(x - 0.5, y - 0.5, 1.4, 0xFF94A3B8);
        }

        pen.circle(27, h / 2 + 1, 10.5, 0xFF78350F);
        pen.circle(27, h / 2, 9.5, 0xFFF59E0B);
        pen.circle(27, h / 2, 7, 0xFFFDE047);
        pen.text("$", 27, h / 2, 11, 900, 0xFF78350F);
        let cash = shortMoney(state.cash, compact);
        let cashSize: f64 = compact ? 15 : 20;
        pen.text(cash, 44.5, h / 2 + 2, cashSize, 900, 0xFF07090D, LEFT);
        pen.text(cash, 43, h / 2, cashSize, 900, 0xFFFDE047, LEFT);

        this.drawGateGauge(pen, state, zone, w * (compact ? 0.51 : 0.47), compact);
        this.drawNextTruck(pen, state, w - 18, compact);
        pen.pop();
    }

    private drawGateGauge(pen: Pen, state: GameState, zone: i32, center: f64, compact: bool): void {
        let name = ZONES[zone].name;
        let place = "Z" + (zone + 1).toString() + "/" + ZONES.length.toString();
        let label = compact ? place + " " + name.split(" ")[0] : place + " · " + name;
        let size: f64 = compact ? 10.5 : 12.5;
        pen.text(label, center + 1, 17, size, 900, 0xFF07090D);
        pen.text(label, center, 15.5, size, 900, 0xFFF8FAFC);

        let last = state.unlockedZones >= ZONES.length;
        let gauge: f64 = compact ? 98 : 204;
        let x = center - gauge / 2;
        pen.rect(x, 25, gauge, 10, 0xFF090C11);
        pen.strokeRect(x, 25, gauge, 10, 0xFF334155, 1.5);
        let fill = state.zoneProgress * (gauge - 2);
        pen.rect(x + 1, 26, fill, 8, last ? 0xFF22C55E : ZONES[state.unlockedZones].accent);
        pen.rect(x + 1, 26, fill, 3, fade(0xFFFFFFFF, 0.28));
        let ticks = compact ? 5 : 8;
        for (let i = 1; i < ticks; i++) { pen.rect(x + gauge / <f64>ticks * <f64>i, 26, 1.5, 8, fade(0xFF090C11, 0.55)); }
        let text = last ? "ALL ZONES UNLOCKED"
            : "GATE " + (<i32>Math.round(state.zoneProgress * 100)).toString() + "% · " + money(ZONES[state.unlockedZones].unlockCost);
        pen.text(text, center, 45, compact ? 8 : 9, 800, 0xFF94A3B8);
    }

    private drawNextTruck(pen: Pen, state: GameState, right: f64, compact: bool): void {
        let index = state.tierIndex();
        let last = index + 1 >= TRUCK_TIERS.length;
        let next = TRUCK_TIERS[last ? index : index + 1];
        let w: f64 = compact ? 34 : 44;
        let h: f64 = 22;
        let x = right - w - (compact ? 36 : 52);
        pen.rect(x - 4, 6, w + 8, h + 5, 0xFF0A0E14);
        pen.strokeRect(x - 4, 6, w + 8, h + 5, 0xFF334155, 1);

        let truck = pen.path();
        box(truck, x, 8 + h * 0.34, w * 0.56, h * 0.34);
        box(truck, x + w * 0.56, 8 + h * 0.14, w * 0.34, h * 0.54);
        box(truck, x + w * 0.88, 8 + h * 0.36, w * 0.12, h * 0.32);
        pen.renderer.save();
        let mask = pen.path();
        box(mask, x, 8, w, h);
        pen.clip(mask);
        this.silhouette(pen, truck, x, w, h, fade(0xFF94A3B8, 0.24));
        pen.pop();
        pen.renderer.save();
        let done = pen.path();
        box(done, x, 8, w * state.tierProgress(), h);
        pen.clip(done);
        this.silhouette(pen, truck, x, w, h, next.color);
        pen.pop();

        let percent = last ? "MAX" : (<i32>Math.round(state.tierProgress() * 100)).toString() + "%";
        pen.text(percent, right + 1, 21, 13, 900, 0xFF07090D, RIGHT);
        pen.text(percent, right, 19.5, 13, 900, last ? 0xFFC084FC : 0xFFF8FAFC, RIGHT);
        pen.text(last ? next.name : compact ? next.name : "NEXT: " + next.name, right, 42, compact ? 8 : 9, 800, 0xFF94A3B8, RIGHT);
    }

    private silhouette(pen: Pen, body: Path, x: f64, w: f64, h: f64, color: u32): void {
        pen.fill(body, color);
        pen.circle(x + w * 0.2, 8 + h * 0.78, h * 0.19, color);
        pen.circle(x + w * 0.78, 8 + h * 0.78, h * 0.19, color);
    }

    onNitro(x: f64, y: f64, width: f64, height: f64): bool {
        return x >= width - 16 - NITRO_W && x <= width - 16 && y >= height - 20 - NITRO_H && y <= height - 20;
    }

    drawNitro(pen: Pen, charge: f64, active: bool, width: f64, height: f64): void {
        pen.push(width - 16 - NITRO_W, height - 20 - NITRO_H);
        let body = pen.path();
        plate(body, 0, 0, NITRO_W, NITRO_H, 7, 5);
        pen.fillWith(body, this.nitroBody);
        pen.renderer.save();
        pen.clip(body);
        let level = pen.path();
        box(level, 0, 0, Math.max(0.01, NITRO_W * charge), NITRO_H);
        pen.fillWith(level, this.nitroFill);
        pen.pop();
        pen.stroke(body, active ? 0xFFFDE047 : 0xFF38BDF8, 2);
        pen.text("NITRO", NITRO_W / 2 + 6, 24, 13, 900, 0xFF090B0F);
        pen.text("NITRO", NITRO_W / 2 + 6, 22, 13, 900, 0xFFF8FAFC);
        pen.push(15, 22);
        pen.poly([2, -7, -4, 1, 0, 1, -2, 7, 4, -1, 0, -1], 0xFFFDE047);
        pen.pop();
        pen.text("SPACE", NITRO_W / 2, 40, 9, 800, 0xFFE0F2FE, CENTER, 0.8);
        pen.pop();
    }

    onMute(x: f64, y: f64): bool {
        return x >= MUTE_X && x <= MUTE_X + MUTE_SIZE && y >= MUTE_Y && y <= MUTE_Y + MUTE_SIZE;
    }

    drawMute(pen: Pen, muted: bool): void {
        pen.push(MUTE_X, MUTE_Y);
        let edge = pen.path();
        plate(edge, 0, 3, MUTE_SIZE, MUTE_SIZE, 7, 5);
        pen.fill(edge, 0xFF090B0F);
        let body = pen.path();
        plate(body, 0, 0, MUTE_SIZE, MUTE_SIZE, 7, 5);
        pen.fillWith(body, this.steel);
        pen.stroke(body, 0xFF64748B, 2);

        let color: u32 = muted ? 0xFF94A3B8 : 0xFFE2E8F0;
        pen.poly([9, 16, 13, 16, 19, 11, 19, 27, 13, 22, 9, 22], color);
        if (muted) {
            pen.line(23, 15.5, 30, 22.5, 0xFFF87171, 2.4, true);
            pen.line(30, 15.5, 23, 22.5, 0xFFF87171, 2.4, true);
        } else {
            for (let radius: f64 = 5; radius <= 10; radius += 5) {
                let wave = pen.path();
                arc(wave, 19, 19, radius, -0.8, 0.8);
                pen.stroke(wave, color, 2, true);
            }
        }
        pen.pop();
    }

    /// How many wrecks are in tow, on a plate beside the mute button.
    drawTow(pen: Pen, towed: i32, capacity: i32): void {
        let full = towed >= capacity;
        let label = "TOW " + towed.toString() + "/" + capacity.toString();
        let w = pen.textWidth(label, 13, 900) + 24;
        pen.push(MUTE_X + MUTE_SIZE + 8, MUTE_Y);
        let edge = pen.path();
        plate(edge, 0, 3, w, MUTE_SIZE, 7, 5);
        pen.fill(edge, 0xFF090B0F);
        let body = pen.path();
        plate(body, 0, 0, w, MUTE_SIZE, 7, 5);
        pen.fillWith(body, this.steel);
        pen.stroke(body, full ? 0xFFFFD166 : 0xFF64748B, 2);
        pen.text(label, w / 2, MUTE_SIZE / 2, 13, 900, full ? 0xFFFFD166 : 0xFFE2E8F0);
        pen.pop();
    }

    drawStick(pen: Pen, input: Input): void {
        if (!input.stickActive()) { return; }
        let dx = input.currentX - input.originX;
        let dy = input.currentY - input.originY;
        let dist = Math.hypot(dx, dy);
        let reach = dist > STICK_RADIUS ? STICK_RADIUS / dist : 1;
        pen.circle(input.originX, input.originY, STICK_RADIUS, fade(0xFF0F172A, 0.35));
        pen.strokeCircle(input.originX, input.originY, STICK_RADIUS, fade(0xFFFFFFFF, 0.32), 2);
        pen.circle(input.originX + dx * reach, input.originY + dy * reach, 22, fade(0xFFFFD166, 0.85));
        pen.strokeCircle(input.originX + dx * reach, input.originY + dy * reach, 22, 0xFFF59E0B, 2);
    }

    drawHint(pen: Pen, text: string, color: u32, width: f64, height: f64): void {
        let w = pen.textWidth(text, 12, 800) + 28;
        // On a narrow screen the pill moves up so that it does not cover the nitro button.
        let y = height - 50 - (width / 2 + w / 2 > width - 24 - NITRO_W ? NITRO_H + 12 : 0);
        let fit = Math.min(1, (width - 24) / w);
        pen.push(width / 2, y + 16, 0, fit, fit);
        pen.rect(-w / 2, -16, w, 32, fade(0xFF0F172A, 0.86));
        pen.strokeRect(-w / 2, -16, w, 32, color, 2);
        pen.text(text, 0, 0, 12, 800, 0xFFF8FAFC);
        pen.pop();
    }

    drawTitle(pen: Pen, state: GameState, width: f64, height: f64, time: f64): void {
        let backdrop = pen.path();
        let reach = Math.hypot(width, height) / 2;
        box(backdrop, -width / 2 / reach, -height / 2 / reach, width / reach, height / reach);
        pen.push(width / 2, height / 2, 0, reach, reach);
        pen.fillWith(backdrop, this.shade);
        pen.pop();

        let fit = Math.min(1, Math.min((width - 32) / CARD_W, (height - 32) / CARD_H));
        pen.push(width / 2, height / 2, 0, fit, fit);
        pen.push(-CARD_W / 2, -CARD_H / 2);
        let card = pen.path();
        plate(card, 0, 0, CARD_W, CARD_H, 10, 5);
        pen.fillWith(card, this.cardMetal);
        pen.renderer.save();
        pen.clip(card);
        this.hazardStrip(pen, 0);
        this.hazardStrip(pen, CARD_H - 8);
        pen.pop();
        pen.stroke(card, 0xFFF59E0B, 2);

        let middle = CARD_W / 2;
        drawTruck(pen, new Pose(middle, 50, 0), 22, state.tier(), state.tierIndex(), time);
        pen.text("SCRAP HAULER", middle, 101, 34, 900, 0xFF78350F);
        pen.text("SCRAP HAULER", middle, 97, 34, 900, 0xFFFDE047);
        pen.text("MAGNET · TOW · CRUSH", middle, 128, 11, 800, 0xFF38BDF8, CENTER, 1.6);

        pen.rect(22, 146, CARD_W - 44, 74, 0xFF0C1017);
        pen.strokeRect(22, 146, CARD_W - 44, 74, 0xFF334155, 1);
        this.hintRow(pen, middle, 168, ["WASD", "ARROWS", "DRAG"], "Steer");
        this.hintRow(pen, middle, 197, ["SPACE", "SHIFT"], "Nitro boost");

        pen.push(22, 238);
        let edge = pen.path();
        plate(edge, 0, 4, CARD_W - 44, 48, 7, 5);
        pen.fill(edge, 0xFF78350F);
        let button = pen.path();
        plate(button, 0, 0, CARD_W - 44, 48, 7, 5);
        pen.fillWith(button, this.button);
        pen.stroke(button, 0xFF090B0F, 2);
        let label = state.wrecksCrushed > 0 || state.cash > 0 ? "CONTINUE HAULING" : "START ENGINE";
        let half = pen.textWidth(label, 17, 900) / 2;
        let x = (CARD_W - 44) / 2 + 10;
        pen.text(label, x, 24, 17, 900, 0xFF111827);
        pen.poly([x - half - 22, 17, x - half - 9, 24, x - half - 22, 31], 0xFF111827);
        pen.pop();
        pen.pop();
        pen.pop();
    }

    private hazardStrip(pen: Pen, y: f64): void {
        pen.rect(0, y, CARD_W, 8, 0xFFF59E0B);
        let stripes = pen.path();
        for (let x: f64 = -8; x < CARD_W + 8; x += 28.28) { shape(stripes, [x + 8, y, x + 22.14, y, x + 14.14, y + 8, x, y + 8]); }
        pen.fill(stripes, 0xFF111827);
    }

    private hintRow(pen: Pen, center: f64, y: f64, keys: string[], action: string): void {
        let total = pen.textWidth(action, 11.5, 700) + 6;
        for (let i = 0; i < keys.length; i++) { total += pen.textWidth(keys[i], 10, 900) + 12 + (i > 0 ? 14 : 0); }
        let x = center - total / 2;
        for (let i = 0; i < keys.length; i++) {
            if (i > 0) {
                pen.text("/", x + 7, y, 11.5, 700, 0xFFCBD5E1);
                x += 14;
            }
            let w = pen.textWidth(keys[i], 10, 900) + 12;
            pen.rect(x, y - 9, w, 20, 0xFF090B0F);
            pen.rect(x, y - 9, w, 17, 0xFF64748B);
            pen.rect(x + 1, y - 8, w - 2, 15, 0xFF1E293B);
            pen.text(keys[i], x + w / 2, y - 0.5, 10, 900, 0xFFFDE047);
            x += w;
        }
        pen.text(action, x + 6, y, 11.5, 700, 0xFFCBD5E1, LEFT);
    }
}

function shortMoney(value: f64, compact: bool): string {
    if (!compact || value < 100000) { return money(value); }
    if (value >= 1000000) { return money(Math.floor(value / 1000000)) + "." + (<i32>(value % 1000000 / 100000)).toString() + "M"; }
    return money(Math.floor(value / 1000)) + "." + (<i32>(value % 1000 / 100)).toString() + "k";
}
