/**
 * Lightweight 2D visual effects: particles, flying coins, tire tracks, and
 * crusher jaw slam animation. All pooled/capped so frame time stays flat at 60 FPS.
 */

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  kind: 'spark' | 'debris' | 'smoke' | 'coin';
  rotation: number;
  vRot: number;
}

export interface TireMark {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
  maxLife: number;
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface VfxState {
  particles: Particle[];
  tireMarks: TireMark[];
  shockwaves: Shockwave[];
  screenFlashColor: string;
  screenFlashAlpha: number;
  crusherSlam: number; // 1..0 jaw slam animation timer
  prevWheelL: { x: number; y: number } | null;
  prevWheelR: { x: number; y: number } | null;
  exhaustTimer: number;
}

const MAX_PARTICLES = 260;
const MAX_TIRE_MARKS = 140;

export function createVfxState(): VfxState {
  return {
    particles: [],
    tireMarks: [],
    shockwaves: [],
    screenFlashColor: '#ffffff',
    screenFlashAlpha: 0,
    crusherSlam: 0,
    prevWheelL: null,
    prevWheelR: null,
    exhaustTimer: 0,
  };
}

function pushParticle(vfx: VfxState, p: Particle): void {
  if (vfx.particles.length >= MAX_PARTICLES) {
    vfx.particles.shift();
  }
  vfx.particles.push(p);
}

export function spawnLockSparks(vfx: VfxState, x: number, y: number): void {
  for (let i = 0; i < 10; i++) {
    const a = Math.random() * Math.PI * 2;
    const spd = 70 + Math.random() * 140;
    pushParticle(vfx, {
      x,
      y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      size: 2.5 + Math.random() * 2.5,
      color: i % 2 === 0 ? '#38bdf8' : '#e0f2fe',
      life: 0.28 + Math.random() * 0.16,
      maxLife: 0.44,
      kind: 'spark',
      rotation: a,
      vRot: 0,
    });
  }
}

export function spawnCrushBurst(
  vfx: VfxState,
  x: number,
  y: number,
  wreckColors: string[],
  count: number,
): void {
  vfx.crusherSlam = 1;

  // Metallic scrap debris chunks
  const debrisCount = Math.min(36, 10 + count * 6);
  for (let i = 0; i < debrisCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const spd = 80 + Math.random() * 220;
    const color =
      wreckColors.length > 0 ? wreckColors[i % wreckColors.length] : '#94a3b8';
    pushParticle(vfx, {
      x: x + (Math.random() - 0.5) * 36,
      y: y + (Math.random() - 0.5) * 28,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      size: 4 + Math.random() * 5,
      color,
      life: 0.45 + Math.random() * 0.35,
      maxLife: 0.8,
      kind: 'debris',
      rotation: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 14,
    });
  }

  // Hot orange-yellow grinder sparks
  for (let i = 0; i < 18; i++) {
    const a = Math.random() * Math.PI * 2;
    const spd = 120 + Math.random() * 240;
    pushParticle(vfx, {
      x,
      y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      size: 2.5 + Math.random() * 2,
      color: i % 2 === 0 ? '#fb923c' : '#fef08a',
      life: 0.25 + Math.random() * 0.2,
      maxLife: 0.45,
      kind: 'spark',
      rotation: a,
      vRot: 0,
    });
  }

  // Bouncing golden coins
  const coinCount = Math.min(18, 4 + count * 3);
  for (let i = 0; i < coinCount; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
    const spd = 90 + Math.random() * 140;
    pushParticle(vfx, {
      x: x + (Math.random() - 0.5) * 24,
      y: y + (Math.random() - 0.5) * 16,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd - 40,
      size: 5.5,
      color: '#ffd166',
      life: 0.65 + Math.random() * 0.3,
      maxLife: 0.95,
      kind: 'coin',
      rotation: Math.random() * Math.PI,
      vRot: 10,
    });
  }
}

export function spawnUpgradeBurst(vfx: VfxState, x: number, y: number, color: string): void {
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + Math.random() * 0.2;
    const spd = 90 + Math.random() * 110;
    pushParticle(vfx, {
      x,
      y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      size: 3 + Math.random() * 2.5,
      color: i % 3 === 0 ? '#ffd166' : color,
      life: 0.35 + Math.random() * 0.2,
      maxLife: 0.55,
      kind: 'spark',
      rotation: a,
      vRot: 0,
    });
  }
}

export function spawnCrateSmash(vfx: VfxState, x: number, y: number, color: string): void {
  for (let i = 0; i < 9; i++) {
    const a = Math.random() * Math.PI * 2;
    const spd = 75 + Math.random() * 145;
    pushParticle(vfx, {
      x,
      y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      size: 3.5 + Math.random() * 3.5,
      color: i % 3 === 0 ? '#fef08a' : color,
      life: 0.35 + Math.random() * 0.22,
      maxLife: 0.57,
      kind: 'debris',
      rotation: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 16,
    });
  }
  for (let i = 0; i < 3; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.0;
    const spd = 70 + Math.random() * 90;
    pushParticle(vfx, {
      x,
      y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd - 30,
      size: 4.8,
      color: '#ffd166',
      life: 0.55 + Math.random() * 0.2,
      maxLife: 0.75,
      kind: 'coin',
      rotation: Math.random() * Math.PI,
      vRot: 11,
    });
  }
}

export function spawnNitroFlame(
  vfx: VfxState,
  truckX: number,
  truckY: number,
  truckAngle: number,
  bodyScale: number,
): void {
  const cos = Math.cos(truckAngle);
  const sin = Math.sin(truckAngle);
  for (const side of [-1, 1]) {
    const fx = truckX - cos * (24 * bodyScale) + sin * (8 * side * bodyScale);
    const fy = truckY - sin * (24 * bodyScale) - cos * (8 * side * bodyScale);
    pushParticle(vfx, {
      x: fx,
      y: fy,
      vx: -cos * (150 + Math.random() * 80) + (Math.random() - 0.5) * 35,
      vy: -sin * (150 + Math.random() * 80) + (Math.random() - 0.5) * 35,
      size: 4.5 + Math.random() * 3,
      color: Math.random() > 0.35 ? '#38bdf8' : '#e0f2fe',
      life: 0.16 + Math.random() * 0.08,
      maxLife: 0.24,
      kind: 'spark',
      rotation: truckAngle,
      vRot: 0,
    });
  }
}

/** Heavy hauler-vs-hauler ram collision: shockwave, metallic sparks, paint shards, smoke & flash. */
export function spawnRamCollision(
  vfx: VfxState,
  hitX: number,
  hitY: number,
  playerWon: boolean,
  botColor: string,
): void {
  const ringColor = playerWon ? '#fde047' : '#ef4444';
  vfx.shockwaves.push({
    x: hitX,
    y: hitY,
    radius: 10,
    maxRadius: 74,
    color: ringColor,
    life: 0.28,
    maxLife: 0.28,
  });

  // Brief translucent screen edge flash
  vfx.screenFlashColor = playerWon ? '#fef08a' : '#ef4444';
  vfx.screenFlashAlpha = playerWon ? 0.16 : 0.24;

  // Bright hot metal sparks bursting from impact point
  for (let i = 0; i < 24; i++) {
    const a = Math.random() * Math.PI * 2;
    const spd = 140 + Math.random() * 280;
    pushParticle(vfx, {
      x: hitX,
      y: hitY,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      size: 2.5 + Math.random() * 3,
      color: i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? '#fde047' : '#fb923c',
      life: 0.22 + Math.random() * 0.2,
      maxLife: 0.42,
      kind: 'spark',
      rotation: a,
      vRot: 0,
    });
  }

  // Paint & bumper shards from both haulers
  for (let i = 0; i < 12; i++) {
    const a = Math.random() * Math.PI * 2;
    const spd = 85 + Math.random() * 190;
    pushParticle(vfx, {
      x: hitX + (Math.random() - 0.5) * 14,
      y: hitY + (Math.random() - 0.5) * 14,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      size: 4 + Math.random() * 4.5,
      color: i % 2 === 0 ? botColor : '#e2e8f0',
      life: 0.4 + Math.random() * 0.28,
      maxLife: 0.68,
      kind: 'debris',
      rotation: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 18,
    });
  }

  // Impact dust/smoke cloud
  for (let i = 0; i < 6; i++) {
    const a = Math.random() * Math.PI * 2;
    const spd = 35 + Math.random() * 65;
    pushParticle(vfx, {
      x: hitX,
      y: hitY,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      size: 7 + Math.random() * 5,
      color: '#cbd5e1',
      life: 0.45,
      maxLife: 0.45,
      kind: 'smoke',
      rotation: 0,
      vRot: 0,
    });
  }
}

/** Lighter spark spray on low-speed bumper-to-bumper scrape. */
export function spawnBumperScrape(vfx: VfxState, hitX: number, hitY: number): void {
  for (let i = 0; i < 8; i++) {
    const a = Math.random() * Math.PI * 2;
    const spd = 80 + Math.random() * 140;
    pushParticle(vfx, {
      x: hitX,
      y: hitY,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      size: 2 + Math.random() * 2,
      color: i % 2 === 0 ? '#fde047' : '#ffffff',
      life: 0.18 + Math.random() * 0.1,
      maxLife: 0.28,
      kind: 'spark',
      rotation: a,
      vRot: 0,
    });
  }
}

export function updateVfx(
  vfx: VfxState,
  truckX: number,
  truckY: number,
  truckVx: number,
  truckVy: number,
  truckAngle: number,
  bodyScale: number,
  dt: number,
): void {
  if (vfx.crusherSlam > 0) {
    vfx.crusherSlam = Math.max(0, vfx.crusherSlam - dt * 2.8);
  }
  if (vfx.screenFlashAlpha > 0) {
    vfx.screenFlashAlpha = Math.max(0, vfx.screenFlashAlpha - dt * 1.4);
  }
  for (let i = vfx.shockwaves.length - 1; i >= 0; i--) {
    const sw = vfx.shockwaves[i];
    sw.life -= dt;
    if (sw.life <= 0) {
      vfx.shockwaves.splice(i, 1);
      continue;
    }
    const progress = 1 - sw.life / sw.maxLife;
    sw.radius = 10 + (sw.maxRadius - 10) * (1 - Math.pow(1 - progress, 2));
  }

  // Tire tracks behind rear wheels when moving
  const speed = Math.hypot(truckVx, truckVy);
  const cos = Math.cos(truckAngle);
  const sin = Math.sin(truckAngle);
  const rearDist = 14 * bodyScale;
  const wheelHalfSpan = 13 * bodyScale;

  const wlX = truckX - cos * rearDist - sin * wheelHalfSpan;
  const wlY = truckY - sin * rearDist + cos * wheelHalfSpan;
  const wrX = truckX - cos * rearDist + sin * wheelHalfSpan;
  const wrY = truckY - sin * rearDist - cos * wheelHalfSpan;

  if (speed > 45 && vfx.prevWheelL && vfx.prevWheelR) {
    const stepDist = Math.hypot(wlX - vfx.prevWheelL.x, wlY - vfx.prevWheelL.y);
    if (stepDist > 5 && stepDist < 60) {
      if (vfx.tireMarks.length >= MAX_TIRE_MARKS) {
        vfx.tireMarks.splice(0, 2);
      }
      vfx.tireMarks.push(
        { x1: vfx.prevWheelL.x, y1: vfx.prevWheelL.y, x2: wlX, y2: wlY, life: 2.8, maxLife: 2.8 },
        { x1: vfx.prevWheelR.x, y1: vfx.prevWheelR.y, x2: wrX, y2: wrY, life: 2.8, maxLife: 2.8 },
      );
      vfx.prevWheelL = { x: wlX, y: wlY };
      vfx.prevWheelR = { x: wrX, y: wrY };
    }
  } else if (speed > 45) {
    vfx.prevWheelL = { x: wlX, y: wlY };
    vfx.prevWheelR = { x: wrX, y: wrY };
  } else {
    vfx.prevWheelL = null;
    vfx.prevWheelR = null;
  }

  // Subtle exhaust puffs when driving
  vfx.exhaustTimer -= dt;
  if (speed > 65 && vfx.exhaustTimer <= 0) {
    vfx.exhaustTimer = 0.085;
    const exX = truckX - cos * (20 * bodyScale) + sin * (8 * bodyScale);
    const exY = truckY - sin * (20 * bodyScale) - cos * (8 * bodyScale);
    pushParticle(vfx, {
      x: exX,
      y: exY,
      vx: -cos * 28 + (Math.random() - 0.5) * 16,
      vy: -sin * 28 + (Math.random() - 0.5) * 16,
      size: 4 + Math.random() * 2.5,
      color: '#cbd5e1',
      life: 0.42,
      maxLife: 0.42,
      kind: 'smoke',
      rotation: 0,
      vRot: 0,
    });
  }

  // Tick tire marks
  for (let i = vfx.tireMarks.length - 1; i >= 0; i--) {
    vfx.tireMarks[i].life -= dt;
    if (vfx.tireMarks[i].life <= 0) {
      vfx.tireMarks.splice(i, 1);
    }
  }

  // Tick particles
  for (let i = vfx.particles.length - 1; i >= 0; i--) {
    const p = vfx.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      vfx.particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rotation += p.vRot * dt;

    if (p.kind === 'smoke') {
      p.vx *= Math.exp(-3 * dt);
      p.vy *= Math.exp(-3 * dt);
      p.size += 10 * dt;
    } else if (p.kind === 'coin') {
      p.vx *= Math.exp(-2.2 * dt);
      p.vy += 190 * dt; // light arc gravity
    } else {
      p.vx *= Math.exp(-4.5 * dt);
      p.vy *= Math.exp(-4.5 * dt);
    }
  }
}

export function drawTireMarks(ctx: CanvasRenderingContext2D, vfx: VfxState): void {
  if (vfx.tireMarks.length === 0) return;
  ctx.save();
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  for (const m of vfx.tireMarks) {
    const alpha = Math.max(0, (m.life / m.maxLife) * 0.22);
    ctx.strokeStyle = `rgba(10, 10, 12, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(m.x1, m.y1);
    ctx.lineTo(m.x2, m.y2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawParticles(ctx: CanvasRenderingContext2D, vfx: VfxState): void {
  // Expanding impact shockwave rings
  if (vfx.shockwaves.length > 0) {
    ctx.save();
    for (const sw of vfx.shockwaves) {
      const t = Math.max(0, sw.life / sw.maxLife);
      ctx.globalAlpha = t * 0.9;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 2 + t * 5;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (vfx.particles.length === 0) return;
  ctx.save();
  for (const p of vfx.particles) {
    const t = Math.max(0, Math.min(1, p.life / p.maxLife));
    ctx.globalAlpha = p.kind === 'smoke' ? t * 0.28 : t;

    if (p.kind === 'smoke') {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'coin') {
      ctx.save();
      ctx.translate(p.x, p.y);
      const scaleX = 0.45 + 0.55 * Math.abs(Math.cos(p.rotation));
      ctx.scale(scaleX, 1);
      ctx.beginPath();
      ctx.arc(0, 0, p.size, 0, Math.PI * 2);
      ctx.fillStyle = '#f59e0b';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, p.size * 0.72, 0, Math.PI * 2);
      ctx.fillStyle = '#fde047';
      ctx.fill();
      ctx.restore();
    } else if (p.kind === 'debris') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size * 0.35, p.size, p.size * 0.7);
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(-p.size / 2, -p.size * 0.35, p.size, p.size * 0.7);
      ctx.restore();
    } else {
      // Spark
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * t), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
