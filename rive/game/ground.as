// Port of the scrapyard tile in ../../src/world/art.ts. The dirt, the concrete apron and the
// wall never change, so they are drawn once into an offscreen canvas.
import { Canvas } from "rive/canvas";
import { Context } from "rive/host";
import { ImageFilter, ImageSampler, ImageWrap } from "rive/image";
import { Mat2D } from "rive/mat2d";
import { BlendMode } from "rive/paint";
import { Path } from "rive/path";
import { ZONE_SIZE } from "./config";
import { Pen, arc, box, fade } from "./pen";

const TILE: f64 = 160;
const DIRT: u32 = 0xFF36302A;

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

export class Ground {
    private canvas: Canvas? = null;
    private sampler: ImageSampler = ImageSampler(ImageWrap.clamp, ImageWrap.clamp, ImageFilter.bilinear);
    private scale: f64 = 0;
    private painter: Pen = new Pen();

    /// Draws the yard at `scale` pixels per point, unless it already is.
    prepare(context: Context, scale: f64): void {
        let wanted = Math.max(1, Math.min(2, scale));
        if (this.scale == wanted) { return; }
        let size = <u32>(ZONE_SIZE * wanted);
        let canvas = context.canvas(size, size);
        if (canvas == null) { return; }
        let r = canvas.beginFrame(DIRT);
        if (r == null) { return; }
        this.painter.begin(r);
        this.painter.push(0, 0, 0, wanted, wanted);
        paintYard(this.painter);
        this.painter.pop();
        canvas.endFrame();
        let old = this.canvas;
        if (old != null) { old.release(); }
        this.canvas = canvas;
        this.scale = wanted;
    }

    draw(pen: Pen): void {
        let canvas = this.canvas;
        if (canvas == null) {
            pen.rect(0, 0, ZONE_SIZE, ZONE_SIZE, DIRT);
            return;
        }
        pen.push(0, 0, 0, 1 / this.scale, 1 / this.scale);
        pen.renderer.drawImage(canvas.image, this.sampler, BlendMode.srcOver, 1);
        pen.pop();
    }
}

function paintYard(pen: Pen): void {
    let random = new Mulberry(101);
    // Warm mottling, dark mottling, light pebbles, dark pebbles and oil, one path for each colour.
    let layers: Path[] = [new Path(), new Path(), new Path(), new Path(), new Path()];
    for (let i = 0; i < 40; i++) {
        let x = random.next() * TILE;
        let y = random.next() * TILE;
        arc(layers[i % 2], x, y, 6 + random.next() * 18, 0, Math.PI * 2);
    }
    for (let i = 0; i < 95; i++) {
        let layer = layers[random.next() > 0.5 ? 2 : 3];
        let x = random.next() * TILE;
        let y = random.next() * TILE;
        let w = 2 + random.next() * 2.5;
        box(layer, x, y, w, 2 + random.next() * 2);
    }
    let circle = new Path();
    arc(circle, 0, 0, 1, 0, Math.PI * 2);
    layers[4].add(circle, Mat2D.withTranslation(42, 110) * Mat2D.withRotation(0.4) * Mat2D.withScale(18, 10));

    let colors: u32[] = [fade(0xFF544434, 0.28), fade(0xFF1C1814, 0.28), fade(0xFF827260, 0.35), fade(0xFF141210, 0.38), fade(0xFF0E1014, 0.25)];
    for (let l = 0; l < layers.length; l++) {
        let all = new Path();
        for (let ty: f64 = 0; ty < ZONE_SIZE; ty += TILE) {
            for (let tx: f64 = 0; tx < ZONE_SIZE; tx += TILE) { all.add(layers[l], Mat2D.withTranslation(<f32>tx, <f32>ty)); }
        }
        pen.fill(all, colors[l]);
    }

    pen.rect(360, 515, 480, 290, fade(0xFF475569, 0.28));
    dashedBox(pen, 360, 515, 480, 290, fade(0xFFF59E0B, 0.25));
    pen.strokeRect(5, 5, ZONE_SIZE - 10, ZONE_SIZE - 10, 0xFF475569, 10);
}

function dashedBox(pen: Pen, x: f64, y: f64, w: f64, h: f64, color: u32): void {
    let dashes = new Path();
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
    pen.fill(dashes, color);
}
