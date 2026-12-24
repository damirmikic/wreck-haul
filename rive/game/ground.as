// Port of the ground tiles and landmarks in ../../src/world/art.ts and of the walls and gates in
// renderer.ts. Each zone's tile pattern is drawn once into an offscreen canvas and then repeated.
import { Canvas } from "rive/canvas";
import { Context } from "rive/host";
import { ImageFilter, ImageSampler, ImageWrap } from "rive/image";
import { Mat2D } from "rive/mat2d";
import { BlendMode } from "rive/paint";
import { Path } from "rive/path";
import { SPEED_STRIP_H, SPEED_STRIP_Y, ZONE_SIZE } from "./config";
import { Pen, arc, box, fade, xy } from "./pen";
import { money } from "./sim";
import { GameState } from "./state";
import { ZONES } from "./world";

const BASE: u32[] = [0xFF36302A, 0xFF7C5F3F, 0xFF33414D, 0xFF383E2F];
const TILE: f64[] = [160, 160, 128, 160];
/// Tiles along each side of a canvas.
const REPEAT: f64 = 3;
/// Canvases overlap by this much, so no seam shows between them.
const BLEED: f64 = 2;

/// The web game's seeded generator, so the pebbles land in the same places.
class Mulberry {
    constructor(private seed: u32) {}
    next(): f64 {
        this.seed += 0x6D2B79F5;
        let a = this.seed;
        let t: u32 = (a ^ (a >>> 15)) * (1 | a);
        t = (t + (t ^ (t >>> 7)) * (61 | t)) ^ t;
        return <f64>(t ^ (t >>> 14)) / 4294967296;
    }
}

/// Shapes of one tile, one path for each colour.
class Tile {
    paths: Path[] = [];
    colors: u32[] = [];
    /// Line width of each path; 0 fills it.
    widths: f64[] = [];
    layer(color: u32, width: f64 = 0): Path {
        let path = new Path();
        this.paths.push(path);
        this.colors.push(color);
        this.widths.push(width);
        return path;
    }
}

export class Ground {
    private canvases: Canvas?[] = [null, null, null, null];
    private sampler: ImageSampler = ImageSampler(ImageWrap.clamp, ImageWrap.clamp, ImageFilter.bilinear);
    private scale: f64 = 0;
    private painter: Pen = new Pen();
    private landmarks: Tile[] = [];

    constructor() {
        for (let zone = 0; zone < ZONES.length; zone++) { this.landmarks.push(landmarksOf(zone)); }
    }

    /// Draws the tiles at `scale` pixels per point, unless they already are.
    prepare(context: Context, scale: f64): void {
        let wanted = Math.max(1, Math.min(2, scale));
        if (this.scale != wanted) {
            for (let zone = 0; zone < ZONES.length; zone++) {
                let old = this.canvases[zone];
                if (old != null) { old.release(); }
                this.canvases[zone] = null;
            }
            this.scale = wanted;
        }
        for (let zone = 0; zone < ZONES.length; zone++) {
            if (this.canvases[zone] == null) { this.canvases[zone] = this.paint(context, zone); }
        }
    }

    private paint(context: Context, zone: i32): Canvas? {
        let points = TILE[zone] * REPEAT + BLEED;
        let size = <u32>Math.ceil(points * this.scale);
        let canvas = context.canvas(size, size);
        if (canvas == null) { return null; }
        let r = canvas.beginFrame(BASE[zone]);
        if (r == null) { return null; }
        let pen = this.painter;
        pen.begin(r);
        pen.push(0, 0, 0, this.scale, this.scale);
        let tile = tileOf(zone);
        for (let l = 0; l < tile.paths.length; l++) {
            let all = new Path();
            for (let ty: f64 = -1; ty <= REPEAT; ty++) {
                for (let tx: f64 = -1; tx <= REPEAT; tx++) {
                    all.add(tile.paths[l], Mat2D.withTranslation(<f32>(tx * TILE[zone]), <f32>(ty * TILE[zone])));
                }
            }
            if (tile.widths[l] > 0) { pen.stroke(all, tile.colors[l], tile.widths[l]); } else { pen.fill(all, tile.colors[l]); }
        }
        pen.pop();
        canvas.endFrame();
        return canvas;
    }

    /// Draws what lies between the given world edges.
    draw(pen: Pen, state: GameState, left: f64, top: f64, right: f64, bottom: f64): void {
        for (let zone = 0; zone < ZONES.length; zone++) {
            let x = <f64>zone * ZONE_SIZE;
            if (x > right || x + ZONE_SIZE < left) { continue; }
            this.drawTiles(pen, zone, Math.max(x, left), Math.max(0, top), Math.min(x + ZONE_SIZE, right), Math.min(ZONE_SIZE, bottom));
            let marks = this.landmarks[zone];
            pen.push(x, 0);
            for (let l = 0; l < marks.paths.length; l++) {
                if (marks.widths[l] > 0) { pen.stroke(marks.paths[l], marks.colors[l], marks.widths[l]); } else { pen.fill(marks.paths[l], marks.colors[l]); }
            }
            pen.pop();
            if (zone >= state.unlockedZones) { pen.rect(x, 0, ZONE_SIZE, ZONE_SIZE, fade(0xFF0A0E14, 0.58)); }
            pen.strokeRect(x, 0, ZONE_SIZE, ZONE_SIZE, fade(0xFFFFFFFF, 0.1), 3);
        }
        pen.strokeRect(5, 5, ZONE_SIZE * <f64>ZONES.length - 10, ZONE_SIZE - 10, 0xFF475569, 10);
        if (state.unlockedZones < ZONES.length) { drawGate(pen, state); }
    }

    private drawTiles(pen: Pen, zone: i32, left: f64, top: f64, right: f64, bottom: f64): void {
        if (right <= left || bottom <= top) { return; }
        let canvas = this.canvases[zone];
        if (canvas == null) {
            pen.rect(left, top, right - left, bottom - top, BASE[zone]);
            return;
        }
        let area = pen.path();
        box(area, left, top, right - left, bottom - top);
        pen.renderer.save();
        pen.clip(area);
        let step = TILE[zone] * REPEAT;
        for (let y = Math.floor(top / step) * step; y < bottom; y += step) {
            for (let x = Math.floor(left / step) * step; x < right; x += step) {
                pen.push(x, y, 0, 1 / this.scale, 1 / this.scale);
                pen.renderer.drawImage(canvas.image, this.sampler, BlendMode.srcOver, 1);
                pen.pop();
            }
        }
        pen.pop();
    }
}

function drawGate(pen: Pen, state: GameState): void {
    let next = ZONES[state.unlockedZones];
    let x = <f64>state.unlockedZones * ZONE_SIZE;
    pen.rect(x - 12, 0, 24, ZONE_SIZE, fade(0xFFF59E0B, 0.18));
    let bars = pen.path();
    for (let y: f64 = 0; y < ZONE_SIZE; y += 34) { box(bars, x - 2.5, y, 5, Math.min(20, ZONE_SIZE - y)); }
    pen.fill(bars, 0xFFF59E0B);

    let title = "LOCKED: " + next.name;
    let half = Math.max(108, pen.textWidth(title, 12, 800) / 2 + 12);
    pen.rect(x - half, 548, half * 2, 66, fade(0xFF0F172A, 0.92));
    pen.strokeRect(x - half, 548, half * 2, 66, next.accent, 2.5);
    pen.text(title, x, 570, 12, 800, 0xFFF8FAFC);
    pen.text("Progress " + (<i32>Math.round(state.zoneProgress * 100)).toString() + "% · " + money(state.balance.gateEarnings[state.unlockedZones]) + " Earned", x, 592, 11, 700, 0xFFFFD166);
}

function speckle(random: Mulberry, a: Path, b: Path, count: i32, threshold: f64, size: f64, w: f64, h: f64): void {
    for (let i = 0; i < count; i++) {
        let path = random.next() > threshold ? a : b;
        let x = random.next() * size;
        let y = random.next() * size;
        let width = 2 + (w > 0 ? random.next() * w : 0);
        box(path, x, y, width, 2 + (h > 0 ? random.next() * h : 0));
    }
}

function tileOf(zone: i32): Tile {
    let tile = new Tile();
    let random = new Mulberry(<u32>(101 * (zone + 1)));
    let size = TILE[zone];
    if (zone == 0) {
        let blobs: Path[] = [tile.layer(fade(0xFF544434, 0.28)), tile.layer(fade(0xFF1C1814, 0.28))];
        for (let i = 0; i < 40; i++) {
            let x = random.next() * size;
            let y = random.next() * size;
            arc(blobs[i % 2], x, y, 6 + random.next() * 18, 0, Math.PI * 2);
        }
        speckle(random, tile.layer(fade(0xFF827260, 0.35)), tile.layer(fade(0xFF141210, 0.38)), 95, 0.5, size, 2.5, 2);
        let circle = new Path();
        arc(circle, 0, 0, 1, 0, Math.PI * 2);
        tile.layer(fade(0xFF0E1014, 0.25)).add(circle, Mat2D.withTranslation(42, 110) * Mat2D.withRotation(0.4) * Mat2D.withScale(18, 10));
    } else if (zone == 1) {
        let ripples = tile.layer(fade(0xFFA88458, 0.22), 2);
        for (let y: f64 = 14; y < size; y += 26) {
            ripples.moveTo(xy(0, y));
            ripples.cubicTo(xy(size / 3, y + 4), xy(size * 2 / 3, y + 4), xy(size, y));
        }
        speckle(random, tile.layer(fade(0xFFC4A06C, 0.3)), tile.layer(fade(0xFF402E1C, 0.32)), 70, 0.4, size, 3, 2);
        let scrub = tile.layer(fade(0xFF5C6C3E, 0.55));
        arc(scrub, 124, 38, 6, 0, Math.PI * 2);
        arc(scrub, 130, 42, 4, 0, Math.PI * 2);
    } else if (zone == 2) {
        speckle(random, tile.layer(fade(0xFFCBD5E1, 0.08)), tile.layer(fade(0xFF0F171E, 0.14)), 75, 0.5, size, 0, 0);
        let seams = tile.layer(fade(0xFF0F171E, 0.45));
        box(seams, 0, 0, size, 2);
        box(seams, 0, size - 2, size, 2);
        box(seams, 0, 2, 2, size - 4);
        box(seams, size - 2, 2, 2, size - 4);
        box(seams, size / 2 - 1, 2, 2, size - 4);
        box(seams, 2, size / 2 - 1, size - 4, 2);
        let bolts = tile.layer(fade(0xFF94A3B8, 0.25));
        box(bolts, 6, 6, 3, 3);
        box(bolts, size - 9, 6, 3, 3);
        box(bolts, 6, size - 9, 3, 3);
        box(bolts, size - 9, size - 9, 3, 3);
    } else {
        speckle(random, tile.layer(fade(0xFF849466, 0.16)), tile.layer(fade(0xFF121610, 0.26)), 90, 0.5, size, 2.5, 2.5);
        let crack = tile.layer(fade(0xFF10140E, 0.35), 1.5);
        crack.moveTo(xy(24, 30));
        crack.lineTo(xy(48, 52));
        crack.lineTo(xy(66, 48));
    }
    return tile;
}

/// What is painted on a zone's ground, relative to its left edge.
function landmarksOf(zone: i32): Tile {
    let marks = new Tile();
    if (zone == 0) {
        box(marks.layer(fade(0xFF475569, 0.28)), 360, 515, 480, 290);
        dashedBox(marks.layer(fade(0xFFF59E0B, 0.25)), 360, 515, 480, 290);
    } else if (zone == 1) {
        let top = SPEED_STRIP_Y;
        let height = SPEED_STRIP_H;
        box(marks.layer(0xFF2D3138), 0, top, ZONE_SIZE, height);
        let shoulders = marks.layer(fade(0xFFF8FAFC, 0.45));
        box(shoulders, 0, top + 10, ZONE_SIZE, 4);
        box(shoulders, 0, top + height - 14, ZONE_SIZE, 4);
        let middle = marks.layer(0xFFEAB308);
        for (let x: f64 = 0; x < ZONE_SIZE; x += 58) { box(middle, x, top + height / 2 - 2.5, Math.min(34, ZONE_SIZE - x), 5); }
        let chevrons = marks.layer(fade(0xFF38BDF8, 0.32), 3.5);
        for (let x: f64 = 80; x < ZONE_SIZE - 60; x += 140) {
            for (let lane = 0; lane < 2; lane++) {
                let y = lane == 0 ? top + 46 : top + height - 46;
                chevrons.moveTo(xy(x - 10, y - 12));
                chevrons.lineTo(xy(x + 4, y));
                chevrons.lineTo(xy(x - 10, y + 12));
            }
        }
    } else if (zone == 2) {
        let lanes = marks.layer(fade(0xFFFACC15, 0.28), 4);
        box(lanes, 120, 160, 380, 320);
        box(lanes, 680, 680, 380, 340);
    } else {
        let rings = marks.layer(fade(0xFFA3E635, 0.16), 3);
        arc(rings, 600, 600, 220, 0, Math.PI * 2);
        arc(rings, 600, 600, 110, 0, Math.PI * 2);
    }
    return marks;
}

function dashedBox(dashes: Path, x: f64, y: f64, w: f64, h: f64): void {
    for (let at: f64 = 0; at < w; at += 20) {
        let length = Math.min(12, w - at);
        box(dashes, x + at, y - 1, length, 2);
        box(dashes, x + at, y + h - 1, length, 2);
    }
    for (let at: f64 = 0; at < h; at += 20) {
        let length = Math.min(12, h - at);
        box(dashes, x - 1, y + at, 2, length);
        box(dashes, x + w - 1, y + at, 2, length);
    }
}
