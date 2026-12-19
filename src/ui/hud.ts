import type { GameState } from '../state';
import { getPrestigeMultiplier, getTruckTierInfo } from '../state';
import { ZONES } from '../world/zones';

/** Draws a chamfered / beveled industrial metal plate path (works on all browsers). */
function drawChamferedPlate(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  cut: number,
): void {
  const c = Math.max(0, Math.min(cut, w / 3, h / 3));
  ctx.beginPath();
  ctx.moveTo(x + c, y);
  ctx.lineTo(x + w - c, y);
  ctx.lineTo(x + w, y + c);
  ctx.lineTo(x + w, y + h - c);
  ctx.lineTo(x + w - c, y + h);
  ctx.lineTo(x + c, y + h);
  ctx.lineTo(x, y + h - c);
  ctx.lineTo(x, y + c);
  ctx.closePath();
}

function drawRivet(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.beginPath();
  ctx.arc(x, y, 2.3, 0, Math.PI * 2);
  ctx.fillStyle = '#090b0f';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x - 0.5, y - 0.5, 1.4, 0, Math.PI * 2);
  ctx.fillStyle = '#94a3b8';
  ctx.fill();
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
    ctx.beginPath();
    ctx.rect(x, y + height * 0.34, width * 0.56, height * 0.34);
    ctx.rect(x + width * 0.56, y + height * 0.14, width * 0.34, height * 0.54);
    ctx.rect(x + width * 0.88, y + height * 0.36, width * 0.12, height * 0.32);
    ctx.moveTo(x + width * 0.24, y + height * 0.78);
    ctx.arc(x + width * 0.2, y + height * 0.78, height * 0.19, 0, Math.PI * 2);
    ctx.moveTo(x + width * 0.82, y + height * 0.78);
    ctx.arc(x + width * 0.78, y + height * 0.78, height * 0.19, 0, Math.PI * 2);
  };

  ctx.save();
  drawShape();
  ctx.fillStyle = 'rgba(148, 163, 184, 0.24)';
  ctx.fill();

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
 * Draws the industrial chamfered gunmetal dashboard HUD bar (cash, prestige,
 * active biome, segmented zone gate gauge, and next-truck blueprint bay).
 */
export function drawHud(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  viewportWidth: number,
): void {
  const pad = 10;
  const barHeight = 56;
  const barWidth = Math.min(viewportWidth - pad * 2, 780);
  const barX = (viewportWidth - barWidth) / 2;
  const barY = pad + cachedSafeTop;
  const compact = barWidth < 460;

  ctx.save();

  // Hard 3D drop extrusion
  drawChamferedPlate(ctx, barX, barY + 4, barWidth, barHeight, 10);
  ctx.fillStyle = '#07090d';
  ctx.fill();

  // Brushed gunmetal plate body
  const metalGrad = ctx.createLinearGradient(0, barY, 0, barY + barHeight);
  metalGrad.addColorStop(0, '#2a323e');
  metalGrad.addColorStop(0.5, '#1b2029');
  metalGrad.addColorStop(1, '#12161d');
  drawChamferedPlate(ctx, barX, barY, barWidth, barHeight, 10);
  ctx.fillStyle = metalGrad;
  ctx.fill();

  // Top brushed steel specular rim
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.fillRect(barX, barY, barWidth, 3);
  // Subtle left amber hazard accent bar
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(barX, barY, 5, barHeight);
  // Subtle right accent bar
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(barX + barWidth - 5, barY, 5, barHeight);
  ctx.restore();

  // Heavy outer steel border
  drawChamferedPlate(ctx, barX, barY, barWidth, barHeight, 10);
  ctx.strokeStyle = '#526072';
  ctx.lineWidth = 2;
  ctx.stroke();

  // 4 corner rivets
  drawRivet(ctx, barX + 12, barY + 9);
  drawRivet(ctx, barX + barWidth - 12, barY + 9);
  drawRivet(ctx, barX + 12, barY + barHeight - 9);
  drawRivet(ctx, barX + barWidth - 12, barY + barHeight - 9);

  // 1) Embossed Gold Coin + Cash Readout (left)
  const coinX = barX + 27;
  const coinY = barY + barHeight / 2;
  ctx.beginPath();
  ctx.arc(coinX, coinY + 1, 10.5, 0, Math.PI * 2);
  ctx.fillStyle = '#78350f';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(coinX, coinY, 9.5, 0, Math.PI * 2);
  ctx.fillStyle = '#f59e0b';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(coinX, coinY, 7, 0, Math.PI * 2);
  ctx.fillStyle = '#fde047';
  ctx.fill();
  ctx.fillStyle = '#78350f';
  ctx.font = '900 11px Impact, "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('$', coinX, coinY + 0.5);

  const cashX = barX + 43;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = compact
    ? '900 15px Impact, "Arial Black", sans-serif'
    : '900 20px Impact, "Arial Black", sans-serif';
  const cashY = state.prestigeLevel > 0 ? barY + 21 : barY + barHeight / 2 + 1;
  const cashStr = formatCash(state.cash, compact);
  // Hard arcade text shadow
  ctx.fillStyle = '#07090d';
  ctx.fillText(cashStr, cashX + 1.5, cashY + 2);
  ctx.fillStyle = '#fde047';
  ctx.fillText(cashStr, cashX, cashY);

  if (state.prestigeLevel > 0) {
    ctx.fillStyle = '#fbbf24';
    ctx.font = '800 10px "Trebuchet MS", sans-serif';
    ctx.fillText(
      `★${state.prestigeLevel} · ×${getPrestigeMultiplier(state).toFixed(1)}`,
      cashX,
      barY + 41,
    );
  }

  // 2) Active Biome + Segmented Industrial Zone Gauge (center)
  const activeZone = ZONES[state.zoneIndex] ?? ZONES[0];
  const nextZone = ZONES[state.unlockedZones] ?? null;
  const centerX = barX + barWidth * (compact ? 0.51 : 0.47);
  const progressBarW = compact ? 98 : 204;
  const progressBarH = 10;

  ctx.textAlign = 'center';
  ctx.font = compact
    ? '900 10.5px Impact, "Arial Black", sans-serif'
    : '900 12.5px Impact, "Arial Black", sans-serif';
  const zoneLabel = compact
    ? `Z${state.zoneIndex + 1}/${ZONES.length} ${activeZone.name.split(' ')[0].toUpperCase()}`
    : `Z${state.zoneIndex + 1}/${ZONES.length} · ${activeZone.name.toUpperCase()}`;
  ctx.fillStyle = '#07090d';
  ctx.fillText(zoneLabel, centerX + 1, barY + 17);
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(zoneLabel, centerX, barY + 15.5);

  // Recessed dark gauge slot
  const pX = centerX - progressBarW / 2;
  const pY = barY + 25;
  ctx.fillStyle = '#090c11';
  ctx.fillRect(pX, pY, progressBarW, progressBarH);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(pX, pY, progressBarW, progressBarH);

  // Glowing bar fill
  const fillW = Math.max(0, Math.min(1, state.zoneProgress)) * (progressBarW - 2);
  if (fillW > 0) {
    ctx.fillStyle = nextZone ? nextZone.accentColor : '#22c55e';
    ctx.fillRect(pX + 1, pY + 1, fillW, progressBarH - 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.fillRect(pX + 1, pY + 1, fillW, 3);
  }

  // Segmented gauge tick dividers
  ctx.fillStyle = 'rgba(9, 12, 17, 0.55)';
  const ticks = compact ? 5 : 8;
  for (let i = 1; i < ticks; i++) {
    ctx.fillRect(pX + (progressBarW / ticks) * i, pY + 1, 1.5, progressBarH - 2);
  }

  ctx.font = '800 9px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#94a3b8';
  const gateText = nextZone
    ? `GATE ${Math.round(state.zoneProgress * 100)}% · $${nextZone.unlockCost.toLocaleString()}`
    : 'ALL ZONES UNLOCKED';
  ctx.fillText(gateText, centerX, barY + 45);

  // 3) Next-Truck Blueprint Bay + Percentage (right)
  const tier = getTruckTierInfo(state);
  const rightEdge = barX + barWidth - 18;
  const pct = Math.round(tier.progress * 100);
  const silW = compact ? 34 : 44;
  const silH = 22;
  const silX = rightEdge - silW - (compact ? 36 : 52);
  const silY = barY + 8;

  // Recessed blueprint bay behind silhouette
  ctx.fillStyle = '#0a0e14';
  ctx.fillRect(silX - 4, silY - 2, silW + 8, silH + 5);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1;
  ctx.strokeRect(silX - 4, silY - 2, silW + 8, silH + 5);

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
  ctx.font = '900 13px Impact, "Arial Black", sans-serif';
  const pctStr = tier.next ? `${pct}%` : 'MAX';
  ctx.fillStyle = '#07090d';
  ctx.fillText(pctStr, rightEdge + 1, barY + 21);
  ctx.fillStyle = tier.next ? '#f8fafc' : '#c084fc';
  ctx.fillText(pctStr, rightEdge, barY + 19.5);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '800 9px "Trebuchet MS", sans-serif';
  const tierLabel = tier.next
    ? `NEXT: ${tier.next.name.toUpperCase()}`
    : tier.current.name.toUpperCase();
  ctx.fillText(tierLabel, rightEdge, barY + 42);

  ctx.restore();
}
