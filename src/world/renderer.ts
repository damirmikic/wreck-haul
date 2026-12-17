import { UPGRADE_ABSOLUTE_MAX_LEVEL } from '../config';
import type { GameState } from '../state';
import { getMagnetRadius, getTruckTierInfo, getUpgradeCap, getUpgradeCost } from '../state';
import type { TruckState } from '../physics/truck';
import { getHitchPoint } from '../physics/truck';
import type { WreckVehicle } from '../physics/chain';
import type { WorldZones } from './zones';
import { ZONE_HEIGHT, ZONE_WIDTH, ZONES } from './zones';
import type { WorldPads } from './pads';
import { PAD_COOLDOWN_SEC } from './pads';
import { drawHud } from '../ui/hud';

export interface JoystickVisual {
  origin: { x: number; y: number };
  current: { x: number; y: number };
  maxRadius: number;
}

export interface Renderer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  cameraX: number;
  cameraY: number;
  shakeTime: number;
  shakeIntensity: number;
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
    cameraX: startX,
    cameraY: startY,
    shakeTime: 0,
    shakeIntensity: 0,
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
  state: GameState,
  joystick: JoystickVisual | null,
  dt: number,
): void {
  const { ctx } = renderer;
  const w = window.innerWidth;
  const h = window.innerHeight;

  // Smooth camera follow
  const lerp = 1 - Math.exp(-8 * dt);
  renderer.cameraX += (truck.x - renderer.cameraX) * lerp;
  renderer.cameraY += (truck.y - renderer.cameraY) * lerp;

  let shakeX = 0;
  let shakeY = 0;
  if (renderer.shakeTime > 0) {
    renderer.shakeTime = Math.max(0, renderer.shakeTime - dt);
    shakeX = (Math.random() - 0.5) * 2 * renderer.shakeIntensity;
    shakeY = (Math.random() - 0.5) * 2 * renderer.shakeIntensity;
  }

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#181a1d';
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.translate(w / 2 - renderer.cameraX + shakeX, h / 2 - renderer.cameraY + shakeY);

  // Biomes
  for (let i = 0; i < zones.biomes.length; i++) {
    const biome = zones.biomes[i];
    const locked = i >= state.unlockedZones;
    ctx.fillStyle = biome.groundColor;
    ctx.fillRect(biome.bounds.x, biome.bounds.y, biome.bounds.width, biome.bounds.height);
    if (locked) {
      ctx.fillStyle = 'rgba(10, 12, 16, 0.55)';
      ctx.fillRect(biome.bounds.x, biome.bounds.y, biome.bounds.width, biome.bounds.height);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 2;
    ctx.strokeRect(biome.bounds.x, biome.bounds.y, biome.bounds.width, biome.bounds.height);
  }

  // Next locked biome gate barrier
  if (state.unlockedZones < ZONES.length) {
    const gateX = state.unlockedZones * ZONE_WIDTH;
    const nextBiome = ZONES[state.unlockedZones];
    ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
    ctx.fillRect(gateX - 10, 0, 20, ZONE_HEIGHT);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 4;
    ctx.setLineDash([18, 12]);
    ctx.beginPath();
    ctx.moveTo(gateX, 0);
    ctx.lineTo(gateX, ZONE_HEIGHT);
    ctx.stroke();
    ctx.setLineDash([]);

    // Gate signpost near middle
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.fillRect(gateX - 96, 550, 192, 62);
    ctx.strokeStyle = nextBiome.accentColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(gateX - 96, 550, 192, 62);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 12px system-ui';
    ctx.fillText(`LOCKED: ${nextBiome.name}`, gateX, 574);
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 11px system-ui';
    ctx.fillText(
      `Progress ${Math.round(state.zoneProgress * 100)}% · $${nextBiome.unlockCost} Earned`,
      gateX,
      596,
    );
  }

  // Crusher zone
  const c = pads.crusher;
  ctx.fillStyle = 'rgba(235, 94, 40, 0.25)';
  ctx.fillRect(c.x, c.y, c.width, c.height);
  ctx.strokeStyle = '#eb5e28';
  ctx.lineWidth = 3;
  ctx.strokeRect(c.x, c.y, c.width, c.height);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('CRUSHER', c.x + c.width / 2, c.y + c.height / 2 + 4);

  // Upgrade pads
  const cap = getUpgradeCap(state);
  for (const pad of pads.upgradePads) {
    const level = state.upgrades[pad.key];
    const cost = getUpgradeCost(pad.key, level);
    const isMaxed = level >= UPGRADE_ABSOLUTE_MAX_LEVEL;
    const isZoneCapped = !isMaxed && level >= cap;
    const canAfford = !isMaxed && !isZoneCapped && state.cash >= cost;

    if (pad.pulse > 0) {
      const t = 1 - pad.pulse;
      ctx.beginPath();
      ctx.arc(pad.x, pad.y, pad.radius + t * 28, 0, Math.PI * 2);
      ctx.strokeStyle = pad.accentColor;
      ctx.globalAlpha = pad.pulse * 0.85;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    const scaleBoost = pad.pulse > 0 ? 1 + pad.pulse * 0.1 : 1;
    ctx.beginPath();
    ctx.arc(pad.x, pad.y, pad.radius * scaleBoost, 0, Math.PI * 2);
    ctx.fillStyle = canAfford ? 'rgba(46, 204, 113, 0.22)' : 'rgba(255, 255, 255, 0.06)';
    ctx.fill();
    ctx.lineWidth = canAfford ? 3 : 2;
    ctx.strokeStyle = canAfford ? pad.accentColor : isMaxed ? '#a855f7' : '#64748b';
    ctx.stroke();

    if (pad.cooldown > 0) {
      const frac = pad.cooldown / PAD_COOLDOWN_SEC;
      ctx.beginPath();
      ctx.arc(pad.x, pad.y, pad.radius + 4, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ffd166';
      ctx.stroke();
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 9px system-ui';
    ctx.fillText(pad.label, pad.x, pad.y - 10);
    ctx.fillStyle = pad.accentColor;
    ctx.font = 'bold 10px system-ui';
    ctx.fillText(`Lv.${level}/${cap}`, pad.x, pad.y + 4);
    ctx.fillStyle = isMaxed ? '#c084fc' : canAfford ? '#ffd166' : '#94a3b8';
    ctx.font = 'bold 11px system-ui';
    const costLabel = isMaxed ? 'MAX' : isZoneCapped ? `Z${state.unlockedZones + 1} CAP` : `$${cost}`;
    ctx.fillText(costLabel, pad.x, pad.y + 18);
  }

  // Subtle magnet radius indicator around truck
  ctx.beginPath();
  ctx.arc(truck.x, truck.y, getMagnetRadius(state) + truck.radius, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Tow chain connecting hitch -> chained wrecks
  if (chained.length > 0) {
    const hitch = getHitchPoint(truck);
    ctx.beginPath();
    ctx.moveTo(hitch.x, hitch.y);
    for (const wreck of chained) {
      ctx.lineTo(wreck.x, wreck.y);
    }
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Wrecks (sized & styled by archetype: sedan, bus, container, tank, etc.)
  for (const wreck of zones.wrecks) {
    ctx.save();
    ctx.translate(wreck.x, wreck.y);
    ctx.rotate(wreck.angle);
    const hw = wreck.width / 2;
    const hh = wreck.height / 2;
    ctx.fillStyle = wreck.color;
    ctx.fillRect(-hw, -hh, wreck.width, wreck.height);
    ctx.strokeStyle = wreck.chained ? '#ffd166' : 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-hw, -hh, wreck.width, wreck.height);

    // Distinct silhouette details for heavy vehicles
    if (wreck.kind === 'bus') {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
      ctx.fillRect(-hw + 6, -hh + 3, wreck.width - 12, 4);
      ctx.fillRect(-hw + 6, hh - 7, wreck.width - 12, 4);
    } else if (wreck.kind === 'container') {
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.lineWidth = 1.5;
      for (let rx = -hw + 8; rx < hw - 4; rx += 10) {
        ctx.beginPath();
        ctx.moveTo(rx, -hh + 2);
        ctx.lineTo(rx, hh - 2);
        ctx.stroke();
      }
    } else if (wreck.kind === 'tank') {
      ctx.fillStyle = '#2b3022';
      ctx.beginPath();
      ctx.arc(-2, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(4, -2.5, 22, 5);
    }

    ctx.restore();
  }

  // Player tow truck (evolves with TRUCK_TIERS)
  const tier = getTruckTierInfo(state);
  ctx.save();
  ctx.translate(truck.x, truck.y);
  ctx.rotate(truck.angle);
  const truckLen = truck.radius * 2.2 * tier.current.bodyScale;
  const truckWid = truck.radius * 1.45 * tier.current.bodyScale;
  ctx.fillStyle = tier.current.color;
  ctx.fillRect(-truckLen / 2, -truckWid / 2, truckLen, truckWid);
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-truckLen / 2, -truckWid / 2, truckLen, truckWid);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(truckLen * 0.08, -truckWid / 2 + 4, truckLen * 0.28, truckWid - 8);
  ctx.restore();

  // Floating upgrade & cash confirmation texts
  for (const fb of pads.feedbacks) {
    const alpha = Math.max(0, Math.min(1, fb.life / fb.maxLife));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = 'bold 14px system-ui';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.fillText(fb.text, fb.x + 1, fb.y + 1);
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
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(knobX, knobY, 22, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 209, 102, 0.75)';
    ctx.fill();
  }

  // Top HUD bar (cash, active biome, zone gate progress, next-truck silhouette %)
  drawHud(ctx, state, w);
}
