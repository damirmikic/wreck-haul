// Port of ../../src/world/vfx.ts: particles, tire tracks and the crusher's slam.

export const SPARK: i32 = 0;
export const DEBRIS: i32 = 1;
export const SMOKE: i32 = 2;
export const COIN: i32 = 3;

export const SHOCKWAVE_SEC: f64 = 0.28;
const MAX_PARTICLES: i32 = 260;
const MAX_TIRE_MARKS: i32 = 140;

export class Particle {
    rotation: f64 = 0;
    spin: f64 = 0;
    constructor(
        public kind: i32, public x: f64, public y: f64, public vx: f64, public vy: f64,
        public size: f64, public color: u32, public life: f64, public maxLife: f64
    ) {}
}

export class Shockwave {
    radius: f64 = 10;
    life: f64 = SHOCKWAVE_SEC;
    constructor(public x: f64, public y: f64, public color: u32) {}
}

export class TireMark {
    life: f64 = 2.8;
    constructor(public x1: f64, public y1: f64, public x2: f64, public y2: f64) {}
}

function spread(amount: f64): f64 { return (Math.random() - 0.5) * amount; }

export class Vfx {
    particles: Particle[] = [];
    tireMarks: TireMark[] = [];
    shockwaves: Shockwave[] = [];
    /// A brief tint over the whole screen after a hard hit.
    flashColor: u32 = 0xFFFFFFFF;
    flashAlpha: f64 = 0;
    /// 1 down to 0 while the crusher's jaws slam.
    slam: f64 = 0;
    private rolling: bool = false;
    private leftX: f64 = 0;
    private leftY: f64 = 0;
    private rightX: f64 = 0;
    private rightY: f64 = 0;
    private exhaustTimer: f64 = 0;

    private add(particle: Particle): Particle {
        if (this.particles.length >= MAX_PARTICLES) { this.particles.shift(); }
        this.particles.push(particle);
        return particle;
    }

    private burst(kind: i32, x: f64, y: f64, angle: f64, speed: f64, size: f64, color: u32, life: f64, maxLife: f64): Particle {
        return this.add(new Particle(kind, x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, size, color, life, maxLife));
    }

    lockSparks(x: f64, y: f64): void {
        for (let i = 0; i < 10; i++) {
            this.burst(SPARK, x, y, Math.random() * Math.PI * 2, 70 + Math.random() * 140, 2.5 + Math.random() * 2.5,
                i % 2 == 0 ? 0xFF38BDF8 : 0xFFE0F2FE, 0.28 + Math.random() * 0.16, 0.44);
        }
    }

    crushBurst(x: f64, y: f64, colors: u32[]): void {
        this.slam = 1;
        let count = colors.length;
        for (let i = 0; i < min(36, 10 + count * 6); i++) {
            let chunk = this.burst(DEBRIS, x + spread(36), y + spread(28), Math.random() * Math.PI * 2, 80 + Math.random() * 220,
                4 + Math.random() * 5, colors[i % count], 0.45 + Math.random() * 0.35, 0.8);
            chunk.rotation = Math.random() * Math.PI * 2;
            chunk.spin = spread(14);
        }
        for (let i = 0; i < 18; i++) {
            this.burst(SPARK, x, y, Math.random() * Math.PI * 2, 120 + Math.random() * 240, 2.5 + Math.random() * 2,
                i % 2 == 0 ? 0xFFFB923C : 0xFFFEF08A, 0.25 + Math.random() * 0.2, 0.45);
        }
        for (let i = 0; i < min(18, 4 + count * 3); i++) {
            let coin = this.burst(COIN, x + spread(24), y + spread(16), -Math.PI / 2 + spread(2.2), 90 + Math.random() * 140,
                5.5, 0xFFFFD166, 0.65 + Math.random() * 0.3, 0.95);
            coin.vy -= 40;
            coin.rotation = Math.random() * Math.PI;
            coin.spin = 10;
        }
    }

    upgradeBurst(x: f64, y: f64, color: u32): void {
        for (let i = 0; i < 16; i++) {
            this.burst(SPARK, x, y, <f64>i / 16 * Math.PI * 2 + Math.random() * 0.2, 90 + Math.random() * 110, 3 + Math.random() * 2.5,
                i % 3 == 0 ? 0xFFFFD166 : color, 0.35 + Math.random() * 0.2, 0.55);
        }
    }

    crateSmash(x: f64, y: f64, color: u32): void {
        for (let i = 0; i < 9; i++) {
            let chunk = this.burst(DEBRIS, x, y, Math.random() * Math.PI * 2, 75 + Math.random() * 145,
                3.5 + Math.random() * 3.5, i % 3 == 0 ? 0xFFFEF08A : color, 0.35 + Math.random() * 0.22, 0.57);
            chunk.rotation = Math.random() * Math.PI * 2;
            chunk.spin = spread(16);
        }
        for (let i = 0; i < 3; i++) {
            let coin = this.burst(COIN, x, y, -Math.PI / 2 + spread(2), 70 + Math.random() * 90, 4.8, 0xFFFFD166, 0.55 + Math.random() * 0.2, 0.75);
            coin.vy -= 30;
            coin.rotation = Math.random() * Math.PI;
            coin.spin = 11;
        }
    }

    nitroFlame(x: f64, y: f64, angle: f64, scale: f64): void {
        let cos = Math.cos(angle);
        let sin = Math.sin(angle);
        for (let side: f64 = -1; side <= 1; side += 2) {
            this.add(new Particle(SPARK,
                x - cos * 24 * scale + sin * 8 * side * scale, y - sin * 24 * scale - cos * 8 * side * scale,
                -cos * (150 + Math.random() * 80) + spread(35), -sin * (150 + Math.random() * 80) + spread(35),
                4.5 + Math.random() * 3, Math.random() > 0.35 ? 0xFF38BDF8 : 0xFFE0F2FE, 0.16 + Math.random() * 0.08, 0.24));
        }
    }

    ram(x: f64, y: f64, playerWon: bool, rivalColor: u32): void {
        this.shockwaves.push(new Shockwave(x, y, playerWon ? 0xFFFDE047 : 0xFFEF4444));
        this.flashColor = playerWon ? 0xFFFEF08A : 0xFFEF4444;
        this.flashAlpha = playerWon ? 0.16 : 0.24;
        for (let i = 0; i < 24; i++) {
            this.burst(SPARK, x, y, Math.random() * Math.PI * 2, 140 + Math.random() * 280, 2.5 + Math.random() * 3,
                i % 3 == 0 ? 0xFFFFFFFF : i % 2 == 0 ? 0xFFFDE047 : 0xFFFB923C, 0.22 + Math.random() * 0.2, 0.42);
        }
        for (let i = 0; i < 12; i++) {
            let shard = this.burst(DEBRIS, x + spread(14), y + spread(14), Math.random() * Math.PI * 2, 85 + Math.random() * 190,
                4 + Math.random() * 4.5, i % 2 == 0 ? rivalColor : 0xFFE2E8F0, 0.4 + Math.random() * 0.28, 0.68);
            shard.rotation = Math.random() * Math.PI * 2;
            shard.spin = spread(18);
        }
        for (let i = 0; i < 6; i++) {
            this.burst(SMOKE, x, y, Math.random() * Math.PI * 2, 35 + Math.random() * 65, 7 + Math.random() * 5, 0xFFCBD5E1, 0.45, 0.45);
        }
    }

    scrape(x: f64, y: f64): void {
        for (let i = 0; i < 8; i++) {
            this.burst(SPARK, x, y, Math.random() * Math.PI * 2, 80 + Math.random() * 140, 2 + Math.random() * 2,
                i % 2 == 0 ? 0xFFFDE047 : 0xFFFFFFFF, 0.18 + Math.random() * 0.1, 0.28);
        }
    }

    update(x: f64, y: f64, speed: f64, angle: f64, scale: f64, dt: f64): void {
        this.slam = Math.max(0, this.slam - dt * 2.8);
        this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.4);
        for (let i = this.shockwaves.length - 1; i >= 0; i--) {
            let shock = this.shockwaves[i];
            shock.life -= dt;
            if (shock.life <= 0) {
                this.shockwaves.splice(i, 1);
                continue;
            }
            shock.radius = 10 + 64 * (1 - Math.pow(shock.life / SHOCKWAVE_SEC, 2));
        }
        this.track(x, y, speed, angle, scale);

        this.exhaustTimer -= dt;
        if (speed > 65 && this.exhaustTimer <= 0) {
            this.exhaustTimer = 0.085;
            let cos = Math.cos(angle);
            let sin = Math.sin(angle);
            this.add(new Particle(SMOKE, x - cos * 20 * scale + sin * 8 * scale, y - sin * 20 * scale - cos * 8 * scale,
                -cos * 28 + spread(16), -sin * 28 + spread(16), 4 + Math.random() * 2.5, 0xFFCBD5E1, 0.42, 0.42));
        }

        for (let i = this.tireMarks.length - 1; i >= 0; i--) {
            let mark = this.tireMarks[i];
            mark.life -= dt;
            if (mark.life <= 0) { this.tireMarks.splice(i, 1); }
        }
        for (let i = this.particles.length - 1; i >= 0; i--) {
            let p = this.particles[i];
            p.life -= dt;
            if (p.life <= 0) {
                this.particles.splice(i, 1);
                continue;
            }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.rotation += p.spin * dt;
            if (p.kind == COIN) {
                p.vx *= Math.exp(-2.2 * dt);
                p.vy += 190 * dt;
            } else {
                let slow = Math.exp((p.kind == SMOKE ? -3.0 : -4.5) * dt);
                p.vx *= slow;
                p.vy *= slow;
                if (p.kind == SMOKE) { p.size += 10 * dt; }
            }
        }
    }

    /// Lays tire marks behind the rear wheels while the truck is moving.
    private track(x: f64, y: f64, speed: f64, angle: f64, scale: f64): void {
        let backX = x - Math.cos(angle) * 14 * scale;
        let backY = y - Math.sin(angle) * 14 * scale;
        let sideX = Math.sin(angle) * 13 * scale;
        let sideY = Math.cos(angle) * 13 * scale;
        let lx = backX - sideX;
        let ly = backY + sideY;
        let rx = backX + sideX;
        let ry = backY - sideY;
        let wasRolling = this.rolling;
        this.rolling = speed > 45;
        if (!this.rolling) { return; }
        if (wasRolling) {
            let dist = Math.hypot(lx - this.leftX, ly - this.leftY);
            if (dist <= 5 || dist >= 60) { return; }
            if (this.tireMarks.length >= MAX_TIRE_MARKS) { this.tireMarks.splice(0, 2); }
            this.tireMarks.push(new TireMark(this.leftX, this.leftY, lx, ly));
            this.tireMarks.push(new TireMark(this.rightX, this.rightY, rx, ry));
        }
        this.leftX = lx;
        this.leftY = ly;
        this.rightX = rx;
        this.rightY = ry;
    }
}
