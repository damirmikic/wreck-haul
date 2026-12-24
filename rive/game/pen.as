// Canvas-style drawing helpers over Rive's renderer.
import { Mat2D } from "rive/mat2d";
import { Gradient, GradientStop, Paint, PaintStyle, StrokeCap, StrokeJoin } from "rive/paint";
import { Path } from "rive/path";
import { Renderer } from "rive/renderer";
import { Font, Text, TextRunStyle } from "rive/text";
import { Vector } from "rive/vector";

export const LEFT: i32 = 0;
export const CENTER: i32 = 1;
export const RIGHT: i32 = 2;

const MAX_CACHED_TEXTS: i32 = 300;

export function xy(x: f64, y: f64): Vector { return Vector.xy(<f32>x, <f32>y); }

/// `color` with its opacity multiplied by `alpha`.
export function fade(color: u32, alpha: f64): u32 {
    let a = <u32>Math.round(<f64>(color >>> 24) * Math.max(0, Math.min(1, alpha)));
    return (color & 0x00FFFFFF) | (a << 24);
}

/// Appends an arc from angle `from` to angle `to`, joined to the path unless `move` is set.
export function arc(path: Path, cx: f64, cy: f64, radius: f64, from: f64, to: f64, move: bool = true): void {
    let pieces = <i32>Math.max(1, Math.ceil(Math.abs(to - from) / (Math.PI / 2) - 0.0001));
    let turn = (to - from) / <f64>pieces;
    let k = 4.0 / 3.0 * Math.tan(turn / 4) * radius;
    if (move) { path.moveTo(xy(cx + Math.cos(from) * radius, cy + Math.sin(from) * radius)); }
    for (let i = 0; i < pieces; i++) {
        let a = from + turn * <f64>i;
        let b = a + turn;
        path.cubicTo(
            xy(cx + Math.cos(a) * radius - Math.sin(a) * k, cy + Math.sin(a) * radius + Math.cos(a) * k),
            xy(cx + Math.cos(b) * radius + Math.sin(b) * k, cy + Math.sin(b) * radius - Math.cos(b) * k),
            xy(cx + Math.cos(b) * radius, cy + Math.sin(b) * radius));
    }
}

export function box(path: Path, x: f64, y: f64, w: f64, h: f64): void {
    path.moveTo(xy(x, y));
    path.lineTo(xy(x + w, y));
    path.lineTo(xy(x + w, y + h));
    path.lineTo(xy(x, y + h));
    path.close();
}

/// Appends a closed shape through x, y pairs, turned clockwise so that it fills.
export function shape(path: Path, points: f64[]): void {
    let count = points.length / 2;
    let area: f64 = 0;
    for (let i = 0; i < count; i++) {
        let j = (i + 1) % count;
        area += points[i * 2] * points[j * 2 + 1] - points[j * 2] * points[i * 2 + 1];
    }
    for (let i = 0; i < count; i++) {
        let at = (area >= 0 ? i : count - 1 - i) * 2;
        if (i == 0) { path.moveTo(xy(points[at], points[at + 1])); } else { path.lineTo(xy(points[at], points[at + 1])); }
    }
    path.close();
}

export function verticalGradient(height: f64, top: u32, bottom: u32): Gradient {
    return Gradient.linear(xy(0, 0), xy(0, height), [GradientStop(0, top), GradientStop(1, bottom)]);
}

export class Pen {
    private target: Renderer? = null;
    private fillPaint: Paint = new Paint();
    private linePaint: Paint = new Paint()..style = PaintStyle.stroke;
    private unitBox: Path = new Path();
    private unitCircle: Path = new Path();
    /// A path drawn this frame may not change until the next, so each shape takes its own.
    private paths: Path[] = [];
    private used: i32 = 0;
    private font: Font? = null;
    private weights: Map<i32, Font> = new Map<i32, Font>();
    private texts: Map<string, Text> = new Map<string, Text>();

    constructor() {
        box(this.unitBox, 0, 0, 1, 1);
        arc(this.unitCircle, 0, 0, 1, 0, Math.PI * 2);
        this.unitCircle.close();
    }

    setFont(font: Font?): void { this.font = font; }

    /// Points the pen at a renderer. Call once a frame, before drawing.
    begin(renderer: Renderer): void {
        this.target = renderer;
        this.used = 0;
        if (this.texts.size > MAX_CACHED_TEXTS) { this.texts.clear(); }
    }

    get renderer(): Renderer { return this.target!; }

    path(): Path {
        if (this.used == this.paths.length) { this.paths.push(new Path()); }
        let path = this.paths[this.used++];
        path.reset();
        return path;
    }

    push(x: f64, y: f64, angle: f64 = 0, scaleX: f64 = 1, scaleY: f64 = 1): void {
        let r = this.renderer;
        r.save();
        r.transform(Mat2D.withTranslation(<f32>x, <f32>y));
        if (angle != 0) { r.transform(Mat2D.withRotation(<f32>angle)); }
        if (scaleX != 1 || scaleY != 1) { r.transform(Mat2D.withScale(<f32>scaleX, <f32>scaleY)); }
    }

    /// Like `push`, leaning everything drawn until `pop` over sideways.
    slant(x: f64, y: f64, lean: f64): void {
        this.push(x, y);
        this.renderer.transform(Mat2D(1, 0, <f32>lean, 1, 0, 0));
    }

    pop(): void { this.renderer.restore(); }

    alpha(opacity: f64): void { this.renderer.modulateOpacity(Math.max(0, Math.min(1, opacity))); }

    clip(path: Path): void { this.renderer.clipPath(path); }

    fill(path: Path, color: u32): void {
        this.fillPaint.color = color;
        this.renderer.drawPath(path, this.fillPaint);
    }

    fillWith(path: Path, paint: Paint): void { this.renderer.drawPath(path, paint); }

    stroke(path: Path, color: u32, width: f64, round: bool = false): void {
        this.linePaint.color = color;
        this.linePaint.thickness = <f32>width;
        this.linePaint.cap = round ? StrokeCap.round : StrokeCap.butt;
        this.linePaint.join = round ? StrokeJoin.round : StrokeJoin.miter;
        this.renderer.drawPath(path, this.linePaint);
    }

    rect(x: f64, y: f64, w: f64, h: f64, color: u32): void {
        if (w <= 0 || h <= 0) { return; }
        this.push(x, y, 0, w, h);
        this.fill(this.unitBox, color);
        this.pop();
    }

    strokeRect(x: f64, y: f64, w: f64, h: f64, color: u32, width: f64): void {
        let path = this.path();
        box(path, x, y, w, h);
        this.stroke(path, color, width);
    }

    circle(x: f64, y: f64, radius: f64, color: u32): void { this.ellipse(x, y, radius, radius, 0, color); }

    ellipse(x: f64, y: f64, rx: f64, ry: f64, angle: f64, color: u32): void {
        this.push(x, y, angle, rx, ry);
        this.fill(this.unitCircle, color);
        this.pop();
    }

    strokeCircle(x: f64, y: f64, radius: f64, color: u32, width: f64): void {
        this.strokeArc(x, y, radius, 0, Math.PI * 2, color, width);
    }

    strokeArc(x: f64, y: f64, radius: f64, from: f64, to: f64, color: u32, width: f64): void {
        let path = this.path();
        arc(path, x, y, radius, from, to);
        this.stroke(path, color, width);
    }

    line(x1: f64, y1: f64, x2: f64, y2: f64, color: u32, width: f64, round: bool = false): void {
        let path = this.path();
        path.moveTo(xy(x1, y1));
        path.lineTo(xy(x2, y2));
        this.stroke(path, color, width, round);
    }

    poly(points: f64[], color: u32): void {
        let path = this.path();
        shape(path, points);
        this.fill(path, color);
    }

    textWidth(value: string, size: f64, weight: i32, spacing: f64 = 0): f64 {
        let text = this.layout(value, size, weight, spacing);
        if (text == null) { return 0; }
        let bounds = text.bounds();
        return <f64>(bounds.v1.x - bounds.v0.x) - spacing;
    }

    star(x: f64, y: f64, radius: f64, color: u32): void {
        let points: f64[] = [];
        for (let i = 0; i < 10; i++) {
            let angle = <f64>i * Math.PI / 5 - Math.PI / 2;
            let reach = i % 2 == 0 ? radius : radius * 0.42;
            points.push(x + Math.cos(angle) * reach);
            points.push(y + Math.sin(angle) * reach);
        }
        this.poly(points, color);
    }

    /// Draws one line of text, centred vertically on `y`.
    text(value: string, x: f64, y: f64, size: f64, weight: i32, color: u32, align: i32 = CENTER, spacing: f64 = 0): void {
        let text = this.layout(value, size, weight, spacing);
        if (text == null) { return; }
        let left = align == LEFT ? x : x - this.textWidth(value, size, weight, spacing) * (align == CENTER ? 0.5 : 1);
        let bounds = text.bounds();
        this.push(left - <f64>bounds.v0.x, y - <f64>(bounds.v0.y + bounds.v1.y) / 2);
        this.fillPaint.color = color;
        text.draw(this.renderer, this.fillPaint);
        this.pop();
    }

    private layout(value: string, size: f64, weight: i32, spacing: f64): Text? {
        let font = this.font;
        if (font == null) { return null; }
        let key = value + "|" + size.toString() + "|" + weight.toString() + "|" + spacing.toString();
        if (this.texts.has(key)) { return this.texts.get(key); }
        if (!this.weights.has(weight)) {
            let axes = new Map<string, f32>();
            axes.set("wght", <f32>weight);
            this.weights.set(weight, font.withOptions(axes));
        }
        let style = new TextRunStyle(this.weights.get(weight));
        style.size = <f32>size;
        style.letterSpacing = <f32>spacing;
        let text = new Text();
        text.append(value, style);
        this.texts.set(key, text);
        return text;
    }
}
