import { UPGRADE_ABSOLUTE_MAX_LEVEL } from '../config';
import type { GameState } from '../state';
import { getMagnetRadius, getTruckTierInfo, getUpgradeCap, getUpgradeCost } from '../state';
import type { TruckState } from '../physics/truck';
import type { WreckVehicle } from '../physics/chain';
import type { WorldZones } from './zones';
import { ZONE_HEIGHT, ZONE_WIDTH, ZONES } from './zones';
import type { WorldPads } from './pads';
import {
  createBiomePatterns,
  drawBiomeLandmarks,
  drawCrusherArt,
  drawTowChainArt,
  drawTruckArt,
  drawUpgradePadArt,
  drawWreckArt,
  type BiomePatterns,
} from './art';
import { drawParticles, drawTireMarks, type VfxState } from './vfx';
import { drawHud } from '../ui/hud';

export interface JoystickVisual {
  origin: { x: number; y: number };
  current: { x: number; y: number };
  maxRadius: number;
}

export interface Renderer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  patterns: BiomePatterns;
  cameraX: number;
  cameraY: number;
  shakeTime: number;
  shakeIntensity: number;
  timeSec: number;
}

export function createRenderer(canvas: HTMLCanvasElement, startX = 600, startY = 600): Renderer {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D context unavailable');

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  resize();
  window.addEventListener('resize', resize);

  return {
    canvas,
    ctx,
    patterns: createBiomePatterns(ctx),
    cameraX: startX,
    cameraY: startY,
    shakeTime: 0,
    shakeIntensity: 0,
    timeSec: 0,
  };
}

export function triggerShake(renderer: Renderer, intensity: number, duration = 0.18): void {
  renderer.shakeIntensity = Math.max(renderer.shakeIntensity, intensity);
  renderer.shakeTime = Math.max(renderer.shakeTime, duration);
}

export function renderWorld(
  renderer: Renderer,
  truck: TruckState,
  chained: WreckVehicle[],
  zones: WorldZones,
  pads: WorldPads,
  vfx: VfxState,
  state: GameState,
  joystick: JoystickVisual | null,
  dt: number,
): void {
  const { ctx } = renderer;
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.timeSec += dt;

  // Smooth camera follow clamped to the world with slight preview margin for locked gates
  const worldRight = Math.min(zones.worldWidth, state.unlockedZones * ZONE_WIDTH + 140);
  const minCamX = Math.min(w / 2, worldRight / 2);
  const maxCamX = Math.max(minCamX, worldRight - w / 2);
  const minCamY = Math.min(h / 2, ZONE_HEIGHT / 2);
  const maxCamY = Math.max(minCamY, ZONE_HEIGHT - h / 2);

  const targetCamX = Math.max(minCamX, Math.min(maxCamX, truck.x));
  const targetCamY = Math.max(minCamY, Math.min(maxCamY, truck.y));
  const lerp = 1 - Math.exp(-8 * dt);
  renderer.cameraX += (targetCamX - renderer.cameraX) * lerp;
  renderer.cameraY += (targetCamY - renderer.cameraY) * lerp;

  let shakeX = 0;
  let shakeY = 0;
  if (renderer.shakeTime > 0) {
    renderer.shakeTime = Math.max(0, renderer.shakeTime - dt);
    shakeX = (Math.random() - 0.5) * 2 * renderer.shakeIntensity;
    shakeY = (Math.random() - 0.5) * 2 * renderer.shakeIntensity;
  }

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#14171c';
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.translate(w / 2 - renderer.cameraX + shakeX, h / 2 - renderer.cameraY + shakeY);

  // Textured Biomes + Landmarks
  for (let i = 0; i < zones.biomes.length; i++) {
    const biome = zones.biomes[i];
    const locked = i >= state.unlockedZones;
    const { x, y, width, height } = biome.bounds;
    const pattern = renderer.patterns[biome.id as keyof BiomePatterns];

    ctx.fillStyle = pattern ?? biome.groundColor;
    ctx.fillRect(x, y, width, height);

    drawBiomeLandmarks(ctx, biome.id, x, y, width, height);

    if (locked) {
      ctx.fillStyle = 'rgba(10, 14, 20, 0.58)';
      ctx.fillRect(x, y, width, height);
    }

    // Subtle biome seam border
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, width, height);
  }

  // Industrial steel wall border around the outer perimeter
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, zones.worldWidth - 10, ZONE_HEIGHT - 10);

  // Next locked biome gate barrier
  if (state.unlockedZones < ZONES.length) {
    const gateX = state.unlockedZones * ZONE_WIDTH;
    const nextBiome = ZONES[state.unlockedZones];
    ctx.fillStyle = 'rgba(245, 158, 11, 0.18)';
    ctx.fillRect(gateX - 12, 0, 24, ZONE_HEIGHT);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 5;
    ctx.setLineDash([20, 14]);
    ctx.beginPath();
    ctx.moveTo(gateX, 0);
    ctx.lineTo(gateX, ZONE_HEIGHT);
    ctx.stroke();
    ctx.setLineDash([]);

    // Gate signpost
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fillRect(gateX - 108, 548, 216, 66);
    ctx.strokeStyle = nextBiome.accentColor;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(gateX - 108, 548, 216, 66);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 12px system-ui';
    ctx.fillText(`LOCKED: ${nextBiome.name.toUpperCase()}`, gateX, 574);
    ctx.fillStyle = '#ffd166';
    ctx.font = '700 11px system-ui';
    ctx.fillText(
      `Progress ${Math.round(state.zoneProgress * 100)}% · $${nextBiome.unlockCost.toLocaleString()} Earned`,
      gateX,
      596,
    );
  }

  // Tire tracks on ground
  drawTireMarks(ctx, vfx);

  // Animated Hydraulic Crusher Zone
  drawCrusherArt(ctx, pads.crusher, vfx.crusherSlam, chained.length > 0, renderer.timeSec);

  // 4 Live Drive-Over Upgrade Pads
  const cap = getUpgradeCap(state);
  for (const pad of pads.upgradePads) {
    const level = state.upgrades[pad.key];
    const cost = getUpgradeCost(pad.key, level);
    const isMaxed = level >= UPGRADE_ABSOLUTE_MAX_LEVEL;
    const isZoneCapped = !isMaxed && level >= cap;
    const canAfford = !isMaxed && !isZoneCapped && state.cash >= cost;
    drawUpgradePadArt(
      ctx,
      pad,
      level,
      cap,
      cost,
      isMaxed,
      isZoneCapped,
      canAfford,
      state.unlockedZones,
      renderer.timeSec,
    );
  }

  // Rotating magnetic field indicator around truck
  const magR = getMagnetRadius(state) + truck.radius;
  ctx.save();
  ctx.translate(truck.x, truck.y);
  ctx.rotate(renderer.timeSec * 0.6);
  ctx.beginPath();
  ctx.arc(0, 0, magR, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.2)';
  ctx.lineWidth = 1.8;
  ctx.setLineDash([12, 10]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Metallic interlocking tow chain links
  drawTowChainArt(ctx, truck, chained);

  // Detailed multi-part wreck vehicles
  for (const wreck of zones.wrecks) {
    drawWreckArt(ctx, wreck);
  }

  // Detailed multi-part player tow truck (evolves with TRUCK_TIERS)
  const tier = getTruckTierInfo(state);
  drawTruckArt(ctx, truck, tier.current, tier.tierIndex, renderer.timeSec);

  // Particles, scrap debris, sparks, and flying golden coins
  drawParticles(ctx, vfx);

  // Floating upgrade & cash confirmation texts
  for (const fb of pads.feedbacks) {
    const alpha = Math.max(0, Math.min(1, fb.life / fb.maxLife));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '900 15px system-ui';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.fillText(fb.text, fb.x + 1.5, fb.y + 1.5);
    ctx.fillStyle = fb.color;
    ctx.fillText(fb.text, fb.x, fb.y);
    ctx.restore();
  }

  ctx.restore();

  // Floating virtual joystick overlay (screen space)
  if (joystick) {
    const dx = joystick.current.x - joystick.origin.x;
    const dy = joystick.current.y - joystick.origin.y;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(dist, joystick.maxRadius);
    const knobX = joystick.origin.x + (dist > 0 ? (dx / dist) * clampedDist : 0);
    const knobY = joystick.origin.y + (dist > 0 ? (dy / dist) * clampedDist : 0);

    ctx.beginPath();
    ctx.arc(joystick.origin.x, joystick.origin.y, joystick.maxRadius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(knobX, knobY, 22, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 209, 102, 0.85)';
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Top HUD bar
  drawHud(ctx, state, w);
}
