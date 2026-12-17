import type { GameState } from '../state';
import { getUpgradeCost } from '../state';
import type { Truck } from '../physics/truck';
import type { TowChain } from '../physics/chain';
import type { WorldZones } from './zones';
import type { WorldPads } from './pads';

export interface Renderer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  cameraX: number;
  cameraY: number;
  shakeTime: number;
  shakeIntensity: number;
}

export function createRenderer(canvas: HTMLCanvasElement): Renderer {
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
    cameraX: 0,
    cameraY: 0,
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
  truck: Truck,
  chain: TowChain,
  zones: WorldZones,
  pads: WorldPads,
  state: GameState,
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
  for (const biome of zones.biomes) {
    ctx.fillStyle = biome.groundColor;
    ctx.fillRect(biome.bounds.x, biome.bounds.y, biome.bounds.width, biome.bounds.height);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 2;
    ctx.strokeRect(biome.bounds.x, biome.bounds.y, biome.bounds.width, biome.bounds.height);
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
  for (const pad of pads.upgradePads) {
    const cost = getUpgradeCost(pad.key, state.upgrades[pad.key]);
    const canAfford = state.cash >= cost;

    ctx.beginPath();
    ctx.arc(pad.x, pad.y, pad.radius, 0, Math.PI * 2);
    ctx.fillStyle = canAfford ? 'rgba(46, 204, 113, 0.22)' : 'rgba(255, 255, 255, 0.08)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = canAfford ? '#2ecc71' : '#6c757d';
    ctx.stroke();

    if (pad.charge > 0) {
      ctx.beginPath();
      ctx.arc(pad.x, pad.y, pad.radius, -Math.PI / 2, -Math.PI / 2 + pad.charge * Math.PI * 2);
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#ffd166';
      ctx.stroke();
    }

    ctx.fillStyle = '#f4f6f8';
    ctx.font = 'bold 10px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(pad.label, pad.x, pad.y - 2);
    ctx.fillStyle = canAfford ? '#ffd166' : '#adb5bd';
    ctx.fillText(`$${cost}`, pad.x, pad.y + 12);
  }

  // Wrecks
  for (const wreck of zones.wrecks) {
    ctx.save();
    ctx.translate(wreck.x, wreck.y);
    ctx.rotate(wreck.angle);
    ctx.fillStyle = wreck.color;
    ctx.fillRect(-18, -11, 36, 22);
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-18, -11, 36, 22);
    ctx.restore();
  }

  // Tow chain
  if (chain.nodes.length > 1) {
    ctx.beginPath();
    ctx.moveTo(chain.nodes[0].x, chain.nodes[0].y);
    for (let i = 1; i < chain.nodes.length; i++) {
      ctx.lineTo(chain.nodes[i].x, chain.nodes[i].y);
    }
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Player tow truck
  ctx.save();
  ctx.translate(truck.x, truck.y);
  ctx.rotate(truck.angle);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(-truck.height / 2, -truck.width / 2, truck.height, truck.width);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(4, -truck.width / 2 + 4, 14, truck.width - 8);
  ctx.restore();

  ctx.restore();
}
