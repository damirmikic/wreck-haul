// The Kocka Studio card, recreated from ../reference/kockaStudio.ts with the same timing,
// colours and cube. That file stays the source: change the card there first.
import { Gradient, GradientStop, Paint } from "rive/paint";
import { Path } from "rive/path";
import { CENTER, Pen, box, fade, shape, xy } from "./pen";

const HOLD: f64 = 4.3;
const FADE: f64 = 0.6;

const GOLD: u32 = 0xFFF2CF73;
const CLAY: u32 = 0xFFC4612F;
const OXBLOOD: u32 = 0xFF8A3424;
const INK: u32 = 0xFF0D0B09;
const CREAM: u32 = 0xFFF3EAD6;

/// Half the cube's width; it is 100 units tall.
const S: f64 = 43.3;
const NAME: string = "KOCKA";
const NAME_SIZE: f64 = 46;
const GLINT_LENGTH: f64 = 160;

/// CSS cubic-bezier(x1, y1, x2, y2) at time `t`, 0 to 1.
export function bezier(t: f64, x1: f64, y1: f64, x2: f64, y2: f64): f64 {
    if (t <= 0) { return 0; }
    if (t >= 1) { return 1; }
    let low: f64 = 0;
    let high: f64 = 1;
    let s: f64 = 0.5;
    for (let i = 0; i < 24; i++) {
        s = (low + high) / 2;
        if (3 * s * (1 - s) * (1 - s) * x1 + 3 * s * s * (1 - s) * x2 + s * s * s < t) { low = s; } else { high = s; }
    }
    return 3 * s * (1 - s) * (1 - s) * y1 + 3 * s * s * (1 - s) * y2 + s * s * s;
}

function snap(t: f64): f64 { return bezier(t, 0.2, 0.9, 0.3, 1); }
function pop(t: f64): f64 { return bezier(t, 0.3, 1.8, 0.5, 1); }
function ease(t: f64): f64 { return bezier(t, 0.25, 0.1, 0.25, 1); }

export class Intro {
    private time: f64 = 0;
    /// When the overlay began to leave, or -1 while the card still plays.
    private leftAt: f64 = -1;
    private background: Paint = new Paint();
    private backgroundWidth: f64 = 0;
    private backgroundHeight: f64 = 0;
    private rule: Paint = new Paint();
    private glintPaths: Path[] = [new Path(), new Path()];

    constructor() {
        let clear = fade(GOLD, 0);
        this.rule.gradient = Gradient.linear(xy(-115, 0), xy(115, 0), [GradientStop(0, clear), GradientStop(0.5, GOLD), GradientStop(1, clear)]);
        this.glintPaths[0].moveTo(xy(-S, -25));
        this.glintPaths[0].lineTo(xy(0, 0));
        this.glintPaths[0].lineTo(xy(S, -25));
        this.glintPaths[1].moveTo(xy(0, 0));
        this.glintPaths[1].lineTo(xy(0, 50));
    }

    advance(seconds: f64): void {
        this.time += seconds;
        if (this.leftAt < 0 && this.time >= HOLD + FADE) { this.leftAt = HOLD + FADE; }
    }

    /// Whether the card still holds the title back.
    blocking(): bool { return this.leftAt < 0; }

    visible(): bool { return this.leftAt < 0 || this.time < this.leftAt + FADE + 0.1; }

    skip(): void { if (this.leftAt < 0) { this.leftAt = this.time; } }

    /// Takes a key press. True means the card used it, so nothing underneath may.
    key(phase: string): bool {
        if (!this.visible()) { return false; }
        if (phase == "repeat") { return true; }
        if (!this.blocking() || phase != "down") { return false; }
        this.skip();
        return true;
    }

    /// Opacity of the whole overlay.
    opacity(): f64 { return this.leftAt < 0 ? 1 : 1 - ease((this.time - this.leftAt) / FADE); }

    /// Progress of an animation that starts at `delay` and lasts `length` seconds.
    private at(delay: f64, length: f64): f64 { return Math.max(0, Math.min(1, (this.time - delay) / length)); }

    draw(pen: Pen, width: f64, height: f64): void {
        pen.renderer.save();
        pen.alpha(this.opacity());
        pen.rect(0, 0, width, height, 0xFF000000);
        pen.alpha(1 - ease(this.at(HOLD, FADE)));
        this.drawBackground(pen, width, height);

        // The column: cube, wordmark and "presents", 22 apart, centred on the screen.
        let columnHeight: f64 = 145 + 22 + 79 + 22 + 18;
        let fit = Math.min(1, Math.min((width - 24) / 300, (height - 24) / columnHeight));
        pen.push(width / 2, height / 2, 0, fit, fit);
        let top = -columnHeight / 2;
        pen.push(0, top + 72.5, 0, 1.1, 1.1);
        this.drawCube(pen);
        pen.pop();
        this.drawWords(pen, top + 145 + 22);
        pen.pop();
        pen.pop();
    }

    private drawBackground(pen: Pen, width: f64, height: f64): void {
        if (width != this.backgroundWidth || height != this.backgroundHeight) {
            this.backgroundWidth = width;
            this.backgroundHeight = height;
            // CSS sizes "ellipse at 50% 42%" to reach the farthest corner: the side distances times the square root of 2.
            this.background.gradient = Gradient.radial(xy(0, 0), 1, [GradientStop(0, 0xFF1D1A16), GradientStop(0.68, 0xFF000000)]);
        }
        let rx = width / 2 * Math.SQRT2;
        let ry = height * 0.58 * Math.SQRT2;
        let path = pen.path();
        box(path, -width / 2 / rx, -height * 0.42 / ry, width / rx, height / ry);
        pen.push(width / 2, height * 0.42, 0, rx, ry);
        pen.fillWith(path, this.background);
        pen.pop();
    }

    private drawCube(pen: Pen): void {
        // The settle keyframes ease separately: up to 1.08 at 40%, then back.
        let t = this.at(0.85, 0.5);
        let settle = t < 0.4 ? 1 + 0.08 * bezier(t / 0.4, 0.3, 1.6, 0.5, 1) : 1.08 - 0.08 * bezier((t - 0.4) / 0.6, 0.3, 1.6, 0.5, 1);
        pen.push(0, 0, 0, settle, settle);
        this.drawFace(pen, 0.1, 0, -70, GOLD, [0, -50, S, -25, 0, 0, -S, -25]);
        this.drawFace(pen, 0.25, -70, 40, CLAY, [-S, -25, 0, 0, 0, 50, -S, 25]);
        this.drawFace(pen, 0.4, 70, 40, OXBLOOD, [0, 0, S, -25, S, 25, 0, 50]);

        this.drawPips(pen, 1.15, 0xFF1A120C, [0, -25]);
        this.drawPips(pen, 1.3, 0xFFF6E7C4, [-S * 0.7, -2.5, -S * 0.3, 27.5]);
        this.drawPips(pen, 1.45, 0xFFF6E7C4, [S * 0.25, 6.25, S * 0.5, 12.5, S * 0.75, 18.75]);
        this.drawGlint(pen);
        pen.pop();
    }

    private drawFace(pen: Pen, delay: f64, fromX: f64, fromY: f64, color: u32, corners: f64[]): void {
        let t = snap(this.at(delay, 0.7));
        if (t <= 0) { return; }
        let path = pen.path();
        shape(path, corners);
        pen.push(fromX * (1 - t), fromY * (1 - t));
        pen.alpha(t);
        pen.fill(path, color);
        pen.stroke(path, INK, 1.4, true);
        pen.pop();
    }

    /// Pips scale up around the middle of their group.
    private drawPips(pen: Pen, delay: f64, color: u32, points: f64[]): void {
        let progress = this.at(delay, 0.35);
        if (progress <= 0) { return; }
        let t = pop(progress);
        let last = points.length - 2;
        let cx = (points[0] + points[last]) / 2;
        let cy = (points[1] + points[last + 1]) / 2;
        let scale = 0.2 + 0.8 * t;
        pen.push(cx, cy, 0, scale, scale);
        for (let i = 0; i < points.length; i += 2) { pen.circle(points[i] - cx, points[i + 1] - cy, 4.6, fade(color, t)); }
        pen.pop();
    }

    /// A light that runs along the cube's three front edges and goes out.
    private drawGlint(pen: Pen): void {
        let progress = this.at(1.6, 0.9);
        if (progress <= 0 || progress >= 1) { return; }
        // Eased per keyframe pair, so the dash offset runs 160 to 0 over the whole time.
        let reach = GLINT_LENGTH * bezier(progress, 0, 0, 0.58, 1);
        let light = progress < 0.7 ? 1 : 1 - bezier((progress - 0.7) / 0.3, 0, 0, 0.58, 1);
        for (let i = 0; i < 2; i++) {
            let measure = this.glintPaths[i].measure();
            let lit = pen.path();
            measure.extract(0, <f32>Math.min(measure.length, reach), lit);
            pen.stroke(lit, fade(0xF2FFF8E1, light), 1.6, true);
        }
    }

    private drawWords(pen: Pen, top: f64): void {
        let spacing = NAME_SIZE * 0.32;
        let full: f64 = 0;
        for (let i = 0; i < NAME.length; i++) { full += pen.textWidth(NAME.charAt(i), NAME_SIZE, 700) + (i > 0 ? spacing : 0); }
        let x = -full / 2;
        for (let i = 0; i < NAME.length; i++) {
            let letter = NAME.charAt(i);
            let letterWidth = pen.textWidth(letter, NAME_SIZE, 700);
            let t = snap(this.at(0.95 + <f64>i * 0.07, 0.55));
            if (t > 0) { pen.text(letter, x + letterWidth / 2, top + 23 + 14 * (1 - t), NAME_SIZE, 700, fade(CREAM, t)); }
            x += letterWidth + spacing;
        }

        let ruleWidth = 230 * ease(this.at(1.4, 0.8));
        if (ruleWidth > 0) {
            let path = pen.path();
            box(path, -115, 0, 230, 2);
            pen.push(0, top + 54, 0, ruleWidth / 230, 1);
            pen.fillWith(path, this.rule);
            pen.pop();
        }
        pen.text("STUDIO", 0, top + 72, 15, 400, fade(CLAY, ease(this.at(1.65, 0.7))), CENTER, 13.5);

        // The original is a serif italic; the one bundled font is slanted instead.
        let presents = ease(this.at(2.5, 0.9));
        if (presents > 0) {
            pen.slant(0, top + 79 + 22 + 9, -0.2);
            pen.text("presents", 0, 0, 15, 400, fade(0xFFF0E6D2, 0.6 * presents), CENTER, 3);
            pen.pop();
        }
    }
}
