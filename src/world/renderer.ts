import { UPGRADE_ABSOLUTE_MAX_LEVEL } from '../config';
import type { GameState } from '../state';
import {
  getMagnetRadius,
  getMaxTowCapacity,
  getMegaProjectCost,
  getNextDroneCost,
  getPrestigeSkinColor,
  getTruckTierInfo,
  getUpgradeCap,
  getUpgradeCost,
} from '../state';
import type { TruckState } from '../physics/truck';
import type { WreckVehicle } from '../physics/chain';
import type { WorldZones } from './zones';
import { ZONE_HEIGHT, ZONE_WIDTH, ZONES } from './zones';
import type { WorldPads } from './pads';
import type { HelperDrone } from './drones';
import type { RivalBot } from './bots';
import {
  createBiomePatterns,
  drawBiomeLandmarks,
  drawCrateArt,
  drawCrusherArt,
  drawDroneArt,
  drawDronePadArt,
  drawMegaProjectPadArt,
  drawRivalBotArt,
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

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function drawWayfinderArrow(
  ctx: CanvasRenderingContext2D,
  originX: number,
  originY: number,
  targetX: number,
  targetY: number,
  orbitRadius: number,
  color: string,
  timeSec: number,
): void {
  const dx = targetX - originX;
  const dy = targetY - originY;
  const dist = Math.hypot(dx, dy);
  if (dist < orbitRadius + 40) return;

  const angle = Math.atan2(dy, dx);
  const pulse = Math.sin(timeSec * 6) * 4;
  const r = orbitRadius + pulse;
  const ax = originX + Math.cos(angle) * r;
  const ay = originY + Math.sin(angle) * r;

  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(12, 0);
  ctx.lineTo(-7, -8);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-7, 8);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawHintPill(
  ctx: CanvasRenderingContext2D,
  text: string,
  accentColor: string,
  viewportWidth: number,
  viewportHeight: number,
): void {
  ctx.save();
  ctx.font = '800 12px system-ui';
  const tw = ctx.measureText(text).width;
  const pw = Math.min(viewportWidth - 24, tw + 28);
  const ph = 32;
  const px = (viewportWidth - pw) / 2;
  const py = viewportHeight - ph - 18;

  ctx.beginPath();
  ctx.rect(px, py, pw, ph);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
  ctx.fill();
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, viewportWidth / 2, py + ph / 2);
  ctx.restore();
}

export function renderWorld(
  renderer: Renderer,
  truck: TruckState,
  chained: WreckVehicle[],
  zones: WorldZones,
  pads: WorldPads,
  drones: HelperDrone[],
  bots: RivalBot[],
  vfx: VfxState,
  state: GameState,
  joystick: JoystickVisual | null,
  dt: number,
  alpha = 1,
  invulnSec = 0,
  playerStunSec = 0,
): void {
  const { ctx } = renderer;
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.timeSec += dt;

  // Interpolate truck pose between 60 Hz physics ticks for 120/144 Hz displays
  const renderTruck: TruckState = {
    ...truck,
    x: lerp(truck.prevX, truck.x, alpha),
    y: lerp(truck.prevY, truck.y, alpha),
    angle: lerpAngle(truck.prevAngle, truck.angle, alpha),
  };

  // Smooth camera follow clamped to the world with slight preview margin for locked gates
  const worldRight = Math.min(zones.worldWidth, state.unlockedZones * ZONE_WIDTH + 140);
  const minCamX = Math.min(w / 2, worldRight / 2);
  const maxCamX = Math.max(minCamX, worldRight - w / 2);
  const minCamY = Math.min(h / 2, ZONE_HEIGHT / 2);
  const maxCamY = Math.max(minCamY, ZONE_HEIGHT - h / 2);

  const targetCamX = Math.max(minCamX, Math.min(maxCamX, renderTruck.x));
  const targetCamY = Math.max(minCamY, Math.min(maxCamY, renderTruck.y));
  const camFollow = 1 - Math.exp(-8 * dt);
  renderer.cameraX += (targetCamX - renderer.cameraX) * camFollow;
  renderer.cameraY += (targetCamY - renderer.cameraY) * camFollow;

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

  // Animated Hydraulic Crusher Zone + Zone 3 Forward Drop-Off Chute
  drawCrusherArt(ctx, pads.crusher, vfx.crusherSlam, chained.length > 0, renderer.timeSec);
  if (state.unlockedZones >= 3) {
    drawCrusherArt(
      ctx,
      pads.forwardChute,
      vfx.crusherSlam,
      chained.length > 0,
      renderer.timeSec,
    );
  }

  // Destructible scrap crates
  for (const crate of zones.crates) {
    drawCrateArt(ctx, crate);
  }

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

  // Mini-Hauler Drone Bay Pad (Zone 2+) & Scrap Rocket Mega-Project Pad (Zone 4)
  if (state.unlockedZones >= 2) {
    drawDronePadArt(
      ctx,
      pads.dronePad,
      state.helperDrones,
      getNextDroneCost(state),
      state.cash,
      renderer.timeSec,
    );
  }
  if (state.unlockedZones >= 4) {
    drawMegaProjectPadArt(
      ctx,
      pads.megaProjectPad,
      state.megaProjectStage,
      getMegaProjectCost(state),
      state.cash,
      renderer.timeSec,
    );
  }

  // Rotating magnetic field indicator around truck
  const magR = getMagnetRadius(state) + renderTruck.radius;
  ctx.save();
  ctx.translate(renderTruck.x, renderTruck.y);
  ctx.rotate(renderer.timeSec * 0.6);
  ctx.beginPath();
  ctx.arc(0, 0, magR, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.2)';
  ctx.lineWidth = 1.8;
  ctx.setLineDash([12, 10]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Interpolated wrecks for smooth 120/144 Hz rendering
  const renderWrecks = zones.wrecks.map((wr) =>
    wr.chained
      ? {
          ...wr,
          x: lerp(wr.prevX, wr.x, alpha),
          y: lerp(wr.prevY, wr.y, alpha),
          angle: lerpAngle(wr.prevAngle, wr.angle, alpha),
        }
      : wr,
  );
  const renderChained = renderWrecks.filter((wr) => wr.chained);

  // Metallic interlocking tow chain links (crimson danger tint on tail when Hazard mode is ON)
  drawTowChainArt(ctx, renderTruck, renderChained, state.chainHazardMode);

  // Detailed multi-part wreck vehicles
  for (const wreck of renderWrecks) {
    drawWreckArt(ctx, wreck, renderer.timeSec);
  }

  // Autonomous Mini-Hauler Drones
  for (const drone of drones) {
    const carried =
      drone.carryingWreckId !== null
        ? renderWrecks.find((w) => w.id === drone.carryingWreckId)
        : undefined;
    drawDroneArt(ctx, drone, carried, renderer.timeSec);
  }

  // Competing Rival AI Hauler Bots
  for (const bot of bots) {
    const botCarried = bot.chainedIds
      .map((id) => renderWrecks.find((w) => w.id === id))
      .filter((w): w is WreckVehicle => w !== undefined);
    drawRivalBotArt(ctx, bot, botCarried, renderer.timeSec);
  }

  // Detailed multi-part player tow truck (evolves with TRUCK_TIERS + Prestige skin)
  const tier = getTruckTierInfo(state);
  const skinnedTier = {
    ...tier.current,
    color: getPrestigeSkinColor(state.prestigeLevel, tier.current.color),
  };
  drawTruckArt(
    ctx,
    renderTruck,
    skinnedTier,
    tier.tierIndex,
    renderer.timeSec,
    invulnSec,
    playerStunSec,
    state.addons,
  );

  // Dedicated golden wayfinder arrow for any active untowed Golden Wreck
  const goldenTarget = zones.wrecks.find((wr) => wr.golden && !wr.chained);
  if (goldenTarget) {
    drawWayfinderArrow(
      ctx,
      renderTruck.x,
      renderTruck.y,
      goldenTarget.x,
      goldenTarget.y,
      66 * tier.current.bodyScale,
      '#facc15',
      renderer.timeSec,
    );
  }

  // Contextual onboarding & wayfinder arrow around truck (points to nearest active drop-off chute)
  const maxCap = getMaxTowCapacity(state);
  const mainCx = pads.crusher.x + pads.crusher.width / 2;
  const mainCy = pads.crusher.y + pads.crusher.height / 2;
  const chuteCx = pads.forwardChute.x + pads.forwardChute.width / 2;
  const chuteCy = pads.forwardChute.y + pads.forwardChute.height / 2;
  const useForwardChute =
    state.unlockedZones >= 3 &&
    Math.hypot(chuteCx - renderTruck.x, chuteCy - renderTruck.y) <
      Math.hypot(mainCx - renderTruck.x, mainCy - renderTruck.y);
  const crusherCx = useForwardChute ? chuteCx : mainCx;
  const crusherCy = useForwardChute ? chuteCy : mainCy;
  const crusherOffScreen =
    Math.abs(crusherCx - renderer.cameraX) > w * 0.45 ||
    Math.abs(crusherCy - renderer.cameraY) > h * 0.45;
  const isChainFull = chained.length >= maxCap;
  let hintText: string | null = null;
  let hintColor = '#ffd166';

  if (isChainFull || (chained.length > 0 && crusherOffScreen)) {
    drawWayfinderArrow(
      ctx,
      renderTruck.x,
      renderTruck.y,
      crusherCx,
      crusherCy,
      58 * tier.current.bodyScale,
      '#ffd166',
      renderer.timeSec,
    );
    if (isChainFull) {
      hintText = 'CHAIN FULL — HAUL TO CRUSHER!';
      hintColor = '#ffd166';
    }
  } else if (chained.length === 0) {
    let nearest: WreckVehicle | null = null;
    let nearestDist = Infinity;
    for (const wr of zones.wrecks) {
      if (wr.chained) continue;
      const d = Math.hypot(wr.x - renderTruck.x, wr.y - renderTruck.y);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = wr;
      }
    }
    if (nearest && (state.wrecksCrushed < 6 || nearestDist > Math.min(w, h) * 0.48)) {
      drawWayfinderArrow(
        ctx,
        renderTruck.x,
        renderTruck.y,
        nearest.x,
        nearest.y,
        54 * tier.current.bodyScale,
        '#38bdf8',
        renderer.timeSec,
      );
    }
    if (state.wrecksCrushed === 0) {
      hintText = 'DRIVE OVER WRECKS TO MAGNET-LOCK!';
      hintColor = '#38bdf8';
    }
  }

  const allUpgradesLv1 =
    state.upgrades.engine === 1 &&
    state.upgrades.magnet === 1 &&
    state.upgrades.chain === 1 &&
    state.upgrades.crusher === 1;
  if (!hintText && allUpgradesLv1 && state.cash >= 30) {
    hintText = 'DRIVE OVER A GLOWING PAD TO UPGRADE!';
    hintColor = '#2ecc71';
  }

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

  // Screen-space impact flash on heavy hauler collisions
  if (vfx.screenFlashAlpha > 0.005) {
    ctx.save();
    ctx.globalAlpha = vfx.screenFlashAlpha;
    ctx.fillStyle = vfx.screenFlashColor;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // Top HUD bar + contextual onboarding pill
  drawHud(ctx, state, w);
  if (hintText) {
    drawHintPill(ctx, hintText, hintColor, w, h);
  }
}
