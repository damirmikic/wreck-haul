import type { GameState } from '../state';
import { getPrestigeMultiplier, getTruckTierInfo } from '../state';
import { ZONES } from '../world/zones';

const hasNativeRoundRect =
  typeof CanvasRenderingContext2D !== 'undefined' &&
  typeof CanvasRenderingContext2D.prototype.roundRect === 'function';

/** roundRect with an arcTo fallback for Safari < 16 / Firefox < 112 / older Chromebooks. */
function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  if (hasNativeRoundRect) {
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawTruckSilhouette(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  progress: number,
  accentColor: string,
): void {
  const drawShape = () => {
    // Truck cab + flatbed tow rig silhouette
    ctx.beginPath();
    // Bed
    ctx.rect(x, y + height * 0.32, width * 0.56, height * 0.36);
    // Cab
    ctx.rect(x + width * 0.56, y + height * 0.14, width * 0.34, height * 0.54);
    // Hood
    ctx.rect(x + width * 0.88, y + height * 0.34, width * 0.12, height * 0.34);
    // Rear & front wheels
    ctx.moveTo(x + width * 0.24, y + height * 0.78);
    ctx.arc(x + width * 0.2, y + height * 0.78, height * 0.19, 0, Math.PI * 2);
    ctx.moveTo(x + width * 0.82, y + height * 0.78);
    ctx.arc(x + width * 0.78, y + height * 0.78, height * 0.19, 0, Math.PI * 2);
  };

  // Dark locked silhouette base
  ctx.save();
  drawShape();
  ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.fill();

  // Filled progress clip from left to right
  ctx.clip();
  ctx.fillStyle = accentColor;
  ctx.fillRect(x, y, width * Math.max(0, Math.min(1, progress)), height);
  ctx.restore();
}

let cachedCashValue = -1;
let cachedCashText = '$0';

function formatCash(value: number, compact = false): string {
  if (compact && value >= 1_000_000) {
    return `$${(value / 1_000_000).toFixed(2)}M`;
  }
  if (compact && value >= 100_000) {
    return `$${(value / 1_000).toFixed(1)}k`;
  }
  if (value !== cachedCashValue) {
    cachedCashValue = value;
    cachedCashText = `$${value.toLocaleString()}`;
  }
  return cachedCashText;
}

let cachedSafeTop = 0;

function readSafeAreaTop(): number {
  if (typeof document === 'undefined') return 0;
  const root = document.getElementById('hud-root');
  if (!root) return 0;
  const parsed = parseFloat(getComputedStyle(root).paddingTop);
  return Number.isFinite(parsed) ? Math.max(0, parsed - 12) : 0;
}

if (typeof window !== 'undefined') {
  window.addEventListener('resize', () => {
    cachedSafeTop = readSafeAreaTop();
  });
}

/**
 * Draws the compact top HUD bar (cash, active biome, zone gate progress,
 * and next-truck silhouette + %) pinned to the top edge with safe-area padding
 * so it never overlaps notches or mobile virtual joystick controls.
 */
export function drawHud(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  viewportWidth: number,
): void {
  const pad = 10;
  const barHeight = 54;
  const barWidth = Math.min(viewportWidth - pad * 2, 760);
  const barX = (viewportWidth - barWidth) / 2;
  const barY = pad + cachedSafeTop;
  const compact = barWidth < 460;

  ctx.save();

  // Soft HUD shadow
  drawRoundedRect(ctx, barX, barY + 3, barWidth, barHeight, 13);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fill();

  // Top bar container
  drawRoundedRect(ctx, barX, barY, barWidth, barHeight, 13);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // 1) Golden Coin Icon + Cash (left)
  const coinX = barX + 20;
  const coinY = barY + barHeight / 2;
  ctx.beginPath();
  ctx.arc(coinX, coinY, 9, 0, Math.PI * 2);
  ctx.fillStyle = '#f59e0b';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(coinX, coinY, 6.5, 0, Math.PI * 2);
  ctx.fillStyle = '#fde047';
  ctx.fill();
  ctx.fillStyle = '#92400e';
  ctx.font = '900 10px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('$', coinX, coinY + 0.5);

  const cashX = barX + 35;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd166';
  ctx.font = compact ? '900 14px system-ui' : '900 19px system-ui';
  const cashY = state.prestigeLevel > 0 ? barY + 21 : barY + barHeight / 2;
  ctx.fillText(formatCash(state.cash, compact), cashX, cashY);

  if (state.prestigeLevel > 0) {
    ctx.fillStyle = '#facc15';
    ctx.font = '800 10px system-ui';
    ctx.fillText(
      `★${state.prestigeLevel} (×${getPrestigeMultiplier(state).toFixed(1)})`,
      cashX,
      barY + 39,
    );
  }

  // 2) Active Biome + Zone Gate Progress (center)
  const activeZone = ZONES[state.zoneIndex] ?? ZONES[0];
  const nextZone = ZONES[state.unlockedZones] ?? null;
  const centerX = barX + barWidth * (compact ? 0.51 : 0.46);
  const progressBarW = compact ? 96 : 190;
  const progressBarH = 7;

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f8fafc';
  ctx.font = compact ? 'bold 10px system-ui' : 'bold 12px system-ui';
  const zoneLabel = compact
    ? `Z${state.zoneIndex + 1}/${ZONES.length} ${activeZone.name.split(' ')[0]}`
    : `Z${state.zoneIndex + 1}/${ZONES.length} ${activeZone.name}`;
  ctx.fillText(zoneLabel, centerX, barY + 17);

  // Zone progress track
  const pX = centerX - progressBarW / 2;
  const pY = barY + 28;
  drawRoundedRect(ctx, pX, pY, progressBarW, progressBarH, 4);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fill();

  const fillW = Math.max(0, Math.min(1, state.zoneProgress)) * progressBarW;
  if (fillW > 0) {
    drawRoundedRect(ctx, pX, pY, Math.max(6, fillW), progressBarH, 4);
    ctx.fillStyle = nextZone ? nextZone.accentColor : '#2ecc71';
    ctx.fill();
  }

  ctx.font = '600 9px system-ui';
  ctx.fillStyle = '#94a3b8';
  const gateText = nextZone
    ? `Gate ${Math.round(state.zoneProgress * 100)}% · $${nextZone.unlockCost}`
    : 'All Zones Unlocked';
  ctx.fillText(gateText, centerX, barY + 44);

  // 3) Next-Truck Silhouette + Percentage (right)
  const tier = getTruckTierInfo(state);
  const rightEdge = barX + barWidth - 12;
  const pct = Math.round(tier.progress * 100);
  const silW = compact ? 36 : 44;
  const silH = 22;
  const silX = rightEdge - silW - (compact ? 40 : 54);
  const silY = barY + 9;

  drawTruckSilhouette(
    ctx,
    silX,
    silY,
    silW,
    silH,
    tier.progress,
    tier.next ? tier.next.color : tier.current.color,
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 12px system-ui';
  ctx.fillText(tier.next ? `${pct}%` : 'MAX', rightEdge, barY + 20);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 9px system-ui';
  const tierLabel = tier.next ? `Next: ${tier.next.name}` : tier.current.name;
  ctx.fillText(tierLabel, rightEdge, barY + 40);

  ctx.restore();
}
