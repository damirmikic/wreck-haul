import { MAX_HELPER_DRONES, MEGA_PROJECT_STAGES } from '../config';
import type { TruckState } from '../physics/truck';
import { getHitchPoint } from '../physics/truck';
import type { WreckVehicle } from '../physics/chain';
import type { AddonLevels, TruckTier, UpgradeKey } from '../state';
import type { CrusherZone, SpecialPad, UpgradePad } from './pads';
import { PAD_COOLDOWN_SEC } from './pads';
import type { HelperDrone } from './drones';
import type { RivalBot } from './bots';
import type { ScrapCrate } from './zones';

// ---- Deterministic PRNG for procedural ground tiles -------------------------
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeOffscreenTile(
  size: number,
  draw: (g: CanvasRenderingContext2D, size: number) => void,
): HTMLCanvasElement {
  const tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const g = tile.getContext('2d');
  if (g) draw(g, size);
  return tile;
}

export interface BiomePatterns {
  scrapyard: CanvasPattern | null;
  highway: CanvasPattern | null;
  industrial: CanvasPattern | null;
  military: CanvasPattern | null;
}

export function createBiomePatterns(ctx: CanvasRenderingContext2D): BiomePatterns {
  // 1. Rusty Scrapyard: packed dirt, gravel pebbles, subtle oil stains
  const scrapTile = makeOffscreenTile(160, (g, s) => {
    const rnd = mulberry32(101);
    g.fillStyle = '#36302a';
    g.fillRect(0, 0, s, s);
    // Warm dirt mottling
    for (let i = 0; i < 40; i++) {
      g.fillStyle = i % 2 === 0 ? 'rgba(84, 68, 52, 0.28)' : 'rgba(28, 24, 20, 0.28)';
      g.beginPath();
      g.arc(rnd() * s, rnd() * s, 6 + rnd() * 18, 0, Math.PI * 2);
      g.fill();
    }
    // Gravel pebbles
    for (let i = 0; i < 95; i++) {
      g.fillStyle = rnd() > 0.5 ? 'rgba(130, 114, 96, 0.35)' : 'rgba(20, 18, 16, 0.38)';
      g.fillRect(rnd() * s, rnd() * s, 2 + rnd() * 2.5, 2 + rnd() * 2);
    }
    // Occasional oil patch
    g.fillStyle = 'rgba(14, 16, 20, 0.25)';
    g.beginPath();
    g.ellipse(42, 110, 18, 10, 0.4, 0, Math.PI * 2);
    g.fill();
  });

  // 2. Desert Highway: sun-baked ochre sand with ripples and stones
  const highwayTile = makeOffscreenTile(160, (g, s) => {
    const rnd = mulberry32(202);
    g.fillStyle = '#7c5f3f';
    g.fillRect(0, 0, s, s);
    // Wind-blown sand ripples
    g.strokeStyle = 'rgba(168, 132, 88, 0.22)';
    g.lineWidth = 2;
    for (let y = 14; y < s; y += 26) {
      g.beginPath();
      g.moveTo(0, y);
      g.quadraticCurveTo(s * 0.5, y + 6, s, y);
      g.stroke();
    }
    // Sand grit & desert rocks
    for (let i = 0; i < 70; i++) {
      g.fillStyle = rnd() > 0.4 ? 'rgba(196, 160, 108, 0.3)' : 'rgba(64, 46, 28, 0.32)';
      g.fillRect(rnd() * s, rnd() * s, 2 + rnd() * 3, 2 + rnd() * 2);
    }
    // Small scrub tuft
    g.fillStyle = 'rgba(92, 108, 62, 0.55)';
    g.beginPath();
    g.arc(124, 38, 6, 0, Math.PI * 2);
    g.arc(130, 42, 4, 0, Math.PI * 2);
    g.fill();
  });

  // 3. Industrial Docks: concrete slab grid with expansion joints & rivets
  const docksTile = makeOffscreenTile(128, (g, s) => {
    const rnd = mulberry32(303);
    g.fillStyle = '#33414d';
    g.fillRect(0, 0, s, s);
    // Subtle concrete aggregate noise
    for (let i = 0; i < 75; i++) {
      g.fillStyle = rnd() > 0.5 ? 'rgba(203, 213, 225, 0.08)' : 'rgba(15, 23, 30, 0.14)';
      g.fillRect(rnd() * s, rnd() * s, 2, 2);
    }
    // Expansion seams
    g.strokeStyle = 'rgba(15, 23, 30, 0.45)';
    g.lineWidth = 2;
    g.strokeRect(1, 1, s - 2, s - 2);
    g.beginPath();
    g.moveTo(s / 2, 0);
    g.lineTo(s / 2, s);
    g.moveTo(0, s / 2);
    g.lineTo(s, s / 2);
    g.stroke();
    // Slab corner bolts
    g.fillStyle = 'rgba(148, 163, 184, 0.25)';
    g.fillRect(6, 6, 3, 3);
    g.fillRect(s - 9, 6, 3, 3);
    g.fillRect(6, s - 9, 3, 3);
    g.fillRect(s - 9, s - 9, 3, 3);
  });

  // 4. Boneyard Proving Grounds: olive-slate tarmac + tactical gravel
  const militaryTile = makeOffscreenTile(160, (g, s) => {
    const rnd = mulberry32(404);
    g.fillStyle = '#383e2f';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 90; i++) {
      g.fillStyle = rnd() > 0.5 ? 'rgba(132, 148, 102, 0.16)' : 'rgba(18, 22, 16, 0.26)';
      g.fillRect(rnd() * s, rnd() * s, 2 + rnd() * 2.5, 2 + rnd() * 2.5);
    }
    // Subtle tarmac crack
    g.strokeStyle = 'rgba(16, 20, 14, 0.35)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(24, 30);
    g.lineTo(48, 52);
    g.lineTo(66, 48);
    g.stroke();
  });

  return {
    scrapyard: ctx.createPattern(scrapTile, 'repeat'),
    highway: ctx.createPattern(highwayTile, 'repeat'),
    industrial: ctx.createPattern(docksTile, 'repeat'),
    military: ctx.createPattern(militaryTile, 'repeat'),
  };
}

// ---- Biome Landmark Decals (road, yard markings, concrete pads) ------------
export function drawBiomeLandmarks(
  ctx: CanvasRenderingContext2D,
  biomeId: string,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): void {
  ctx.save();
  if (biomeId === 'scrapyard') {
    // Concrete work apron around the crusher & upgrade pads
    ctx.fillStyle = 'rgba(71, 85, 105, 0.28)';
    ctx.fillRect(bx + 360, by + 515, 480, 290);
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.25)';
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 8]);
    ctx.strokeRect(bx + 360, by + 515, 480, 290);
    ctx.setLineDash([]);
  } else if (biomeId === 'highway') {
    // Asphalt desert highway running horizontally across Zone 2
    const roadY = by + bh * 0.42;
    const roadH = 190;
    ctx.fillStyle = '#2d3138';
    ctx.fillRect(bx, roadY, bw, roadH);
    // Shoulder lines
    ctx.fillStyle = 'rgba(248, 250, 252, 0.45)';
    ctx.fillRect(bx, roadY + 10, bw, 4);
    ctx.fillRect(bx, roadY + roadH - 14, bw, 4);
    // Yellow dashed centerline
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 5;
    ctx.setLineDash([34, 24]);
    ctx.beginPath();
    ctx.moveTo(bx, roadY + roadH / 2);
    ctx.lineTo(bx + bw, roadY + roadH / 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // Turbo highway boost chevrons painted on both lanes
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.32)';
    ctx.lineWidth = 3.5;
    for (let cx = bx + 80; cx < bx + bw - 60; cx += 140) {
      for (const laneY of [roadY + 46, roadY + roadH - 46]) {
        ctx.beginPath();
        ctx.moveTo(cx - 10, laneY - 12);
        ctx.lineTo(cx + 4, laneY);
        ctx.lineTo(cx - 10, laneY + 12);
        ctx.stroke();
      }
    }
  } else if (biomeId === 'industrial') {
    // Painted cargo bay lanes
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.28)';
    ctx.lineWidth = 4;
    ctx.strokeRect(bx + 120, by + 160, 380, 320);
    ctx.strokeRect(bx + 680, by + 680, 380, 340);
  } else if (biomeId === 'military') {
    // Proving ground target ring & stenciled chevrons
    ctx.strokeStyle = 'rgba(163, 230, 53, 0.16)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(bx + bw / 2, by + bh / 2, 220, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(bx + bw / 2, by + bh / 2, 110, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

// ---- Animated Hydraulic Crusher Zone ---------------------------------------
export function drawCrusherArt(
  ctx: CanvasRenderingContext2D,
  c: CrusherZone,
  slam: number,
  hasChainedWrecks: boolean,
  timeSec: number,
): void {
  ctx.save();

  // Outer grounded drop shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.fillRect(c.x - 4, c.y + 4, c.width + 12, c.height + 10);

  // Heavy steel housing
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(c.x - 8, c.y - 8, c.width + 16, c.height + 16);

  // Hazard stripe border (clipped)
  ctx.save();
  ctx.beginPath();
  ctx.rect(c.x - 8, c.y - 8, c.width + 16, c.height + 16);
  ctx.clip();
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(c.x - 8, c.y - 8, c.width + 16, c.height + 16);
  ctx.fillStyle = '#111827';
  for (let i = -c.height; i < c.width + c.height + 32; i += 20) {
    ctx.beginPath();
    ctx.moveTo(c.x - 8 + i, c.y - 8);
    ctx.lineTo(c.x - 8 + i + 10, c.y - 8);
    ctx.lineTo(c.x - 8 + i - 14, c.y + c.height + 16);
    ctx.lineTo(c.x - 8 + i - 24, c.y + c.height + 16);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Recessed crusher pit
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(c.x, c.y, c.width, c.height);

  // Twin hydraulic crusher jaws (slam inward when crushing)
  const jawTravel = Math.sin(slam * Math.PI) * (c.height * 0.34);
  const jawH = 14 + jawTravel;
  ctx.fillStyle = '#475569';
  ctx.fillRect(c.x + 2, c.y + 2, c.width - 4, jawH);
  ctx.fillRect(c.x + 2, c.y + c.height - 2 - jawH, c.width - 4, jawH);

  // Metallic crusher teeth along both jaws
  ctx.fillStyle = '#cbd5e1';
  for (let tx = c.x + 6; tx < c.x + c.width - 10; tx += 14) {
    ctx.fillRect(tx, c.y + jawH, 8, 5);
    ctx.fillRect(tx, c.y + c.height - jawH - 5, 8, 5);
  }

  // Hot glowing core when active or player is carrying wrecks
  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 6);
  ctx.strokeStyle = hasChainedWrecks
    ? `rgba(251, 146, 60, ${(0.55 + pulse * 0.45).toFixed(2)})`
    : '#eb5e28';
  ctx.lineWidth = hasChainedWrecks ? 3.5 : 2;
  ctx.strokeRect(c.x, c.y, c.width, c.height);

  // Label
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 12px system-ui';
  ctx.fillText(c.label ?? 'CRUSHER', c.x + c.width / 2, c.y + c.height / 2);

  // Pulsing DELIVER prompt above crusher when player has towed wrecks
  if (hasChainedWrecks) {
    const bob = Math.sin(timeSec * 7) * 4;
    ctx.fillStyle = '#ffd166';
    ctx.font = '800 11px system-ui';
    ctx.fillText('▼ DROP HERE ▼', c.x + c.width / 2, c.y - 18 + bob);
  }

  ctx.restore();
}

// ---- Tactile Industrial Upgrade Pads ---------------------------------------
function drawPadIcon(
  ctx: CanvasRenderingContext2D,
  key: UpgradeKey,
  x: number,
  y: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (key === 'magnet') {
    // Horseshoe magnet icon
    ctx.beginPath();
    ctx.arc(0, 1, 6, Math.PI, 0, false);
    ctx.lineTo(6, 7);
    ctx.moveTo(-6, 1);
    ctx.lineTo(-6, 7);
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-7.5, 5, 3, 3);
    ctx.fillRect(4.5, 5, 3, 3);
  } else if (key === 'chain') {
    // Two interlocking oval chain links
    ctx.beginPath();
    ctx.ellipse(-3.5, 0, 5, 3, -0.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(3.5, 0, 5, 3, -0.4, 0, Math.PI * 2);
    ctx.stroke();
  } else if (key === 'engine') {
    // Lightning / torque bolt
    ctx.beginPath();
    ctx.moveTo(2, -7);
    ctx.lineTo(-4, 1);
    ctx.lineTo(0, 1);
    ctx.lineTo(-2, 7);
    ctx.lineTo(4, -1);
    ctx.lineTo(0, -1);
    ctx.closePath();
    ctx.fill();
  } else {
    // Crusher cash icon ($)
    ctx.font = '900 13px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('$', 0, 1);
  }
  ctx.restore();
}

export function drawUpgradePadArt(
  ctx: CanvasRenderingContext2D,
  pad: UpgradePad,
  level: number,
  cap: number,
  cost: number,
  isMaxed: boolean,
  isZoneCapped: boolean,
  canAfford: boolean,
  unlockedZones: number,
  timeSec: number,
): void {
  ctx.save();

  // Expanding confirmation pulse ring
  if (pad.pulse > 0) {
    const t = 1 - pad.pulse;
    ctx.beginPath();
    ctx.arc(pad.x, pad.y, pad.radius + t * 32, 0, Math.PI * 2);
    ctx.strokeStyle = pad.accentColor;
    ctx.globalAlpha = pad.pulse * 0.9;
    ctx.lineWidth = 4.5;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Affordable outer beacon glow
  if (canAfford) {
    const glow = 0.5 + 0.5 * Math.sin(timeSec * 5.5);
    ctx.beginPath();
    ctx.arc(pad.x, pad.y, pad.radius + 5 + glow * 3, 0, Math.PI * 2);
    ctx.strokeStyle = pad.accentColor;
    ctx.globalAlpha = 0.22 + glow * 0.25;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Ground shadow
  ctx.beginPath();
  ctx.arc(pad.x + 2, pad.y + 4, pad.radius, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fill();

  const scaleBoost = pad.pulse > 0 ? 1 + pad.pulse * 0.1 : 1;
  const r = pad.radius * scaleBoost;

  // Metallic outer housing
  ctx.beginPath();
  ctx.arc(pad.x, pad.y, r, 0, Math.PI * 2);
  ctx.fillStyle = '#1e293b';
  ctx.fill();

  // Recessed inner plate
  ctx.beginPath();
  ctx.arc(pad.x, pad.y, r - 4, 0, Math.PI * 2);
  ctx.fillStyle = canAfford ? 'rgba(30, 58, 52, 0.92)' : '#0f172a';
  ctx.fill();

  // Colored accent border
  ctx.beginPath();
  ctx.arc(pad.x, pad.y, r, 0, Math.PI * 2);
  ctx.lineWidth = canAfford ? 3.5 : 2;
  ctx.strokeStyle = canAfford ? pad.accentColor : isMaxed ? '#a855f7' : '#475569';
  ctx.stroke();

  // Cooldown sweep arc
  if (pad.cooldown > 0) {
    const frac = pad.cooldown / PAD_COOLDOWN_SEC;
    ctx.beginPath();
    ctx.arc(pad.x, pad.y, r + 4, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#ffd166';
    ctx.stroke();
  }

  // Vector icon
  drawPadIcon(ctx, pad.key, pad.x, pad.y - 20, canAfford ? pad.accentColor : '#94a3b8');

  // Text
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 9px system-ui';
  ctx.fillText(pad.shortLabel, pad.x, pad.y - 2);

  ctx.fillStyle = pad.accentColor;
  ctx.font = '700 9.5px system-ui';
  ctx.fillText(`Lv.${level}/${cap}`, pad.x, pad.y + 10);

  ctx.fillStyle = isMaxed ? '#c084fc' : canAfford ? '#ffd166' : '#94a3b8';
  ctx.font = '800 11px system-ui';
  const costLabel = isMaxed ? 'MAX' : isZoneCapped ? `Z${unlockedZones + 1} CAP` : `$${cost}`;
  ctx.fillText(costLabel, pad.x, pad.y + 23);

  ctx.restore();
}

// ---- Metallic Interlocking Tow Chain Links ---------------------------------
export function drawTowChainArt(
  ctx: CanvasRenderingContext2D,
  truck: TruckState,
  chained: WreckVehicle[],
  hazardMode = false,
): void {
  if (chained.length === 0) return;

  ctx.save();
  let prev = getHitchPoint(truck);
  for (let idx = 0; idx < chained.length; idx++) {
    const wreck = chained[idx];
    const dangerousSegment = hazardMode && idx >= 2;
    const dx = wreck.x - prev.x;
    const dy = wreck.y - prev.y;
    const dist = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const step = 11;
    const count = Math.max(1, Math.floor(dist / step));

    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const lx = prev.x + dx * t;
      const ly = prev.y + dy * t;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(angle);
      // Link shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.beginPath();
      ctx.ellipse(1, 2, 5.5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      // Steel link ring (tinted crimson on live hazard tail segments)
      ctx.strokeStyle = dangerousSegment
        ? i % 2 === 0
          ? '#ef4444'
          : '#fca5a5'
        : i % 2 === 0
          ? '#94a3b8'
          : '#e2e8f0';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.2, 2.7, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    prev = { x: wreck.x, y: wreck.y };
  }
  ctx.restore();
}

// ---- Destructible Scrap Crates ---------------------------------------------
export function drawCrateArt(ctx: CanvasRenderingContext2D, crate: ScrapCrate): void {
  const hs = crate.size / 2;
  ctx.save();
  ctx.translate(crate.x, crate.y);

  // Drop shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.fillRect(-hs + 2, -hs + 3, crate.size, crate.size);

  // Crate body
  ctx.fillStyle = crate.color;
  ctx.fillRect(-hs, -hs, crate.size, crate.size);

  // Diagonal wood/steel brace
  ctx.strokeStyle = 'rgba(254, 240, 138, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-hs + 3, -hs + 3);
  ctx.lineTo(hs - 3, hs - 3);
  ctx.moveTo(hs - 3, -hs + 3);
  ctx.lineTo(-hs + 3, hs - 3);
  ctx.stroke();

  // Outer frame
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 2;
  ctx.strokeRect(-hs, -hs, crate.size, crate.size);

  ctx.restore();
}

// ---- Detailed Multi-Part Wreck Vehicles ------------------------------------
export function drawWreckArt(
  ctx: CanvasRenderingContext2D,
  wreck: WreckVehicle,
  timeSec = 0,
): void {
  const hw = wreck.width / 2;
  const hh = wreck.height / 2;

  ctx.save();
  ctx.translate(wreck.x, wreck.y);

  // Pulsing golden halo for rare 5x Golden Wrecks
  if (wreck.golden) {
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 8);
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(hw, hh) + 12 + pulse * 5, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(250, 204, 21, ${(0.18 + pulse * 0.16).toFixed(2)})`;
    ctx.fill();
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  ctx.rotate(wreck.angle);

  // Soft grounded drop shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
  ctx.fillRect(-hw + 3, -hh + 5, wreck.width, wreck.height);

  // Magnetic golden highlight glow when locked onto chain
  if (wreck.chained) {
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.85)';
    ctx.lineWidth = 4;
    ctx.strokeRect(-hw - 2, -hh - 2, wreck.width + 4, wreck.height + 4);
  }

  // Wheels (for wheeled vehicles) or armored tracks (for tank)
  if (wreck.kind === 'tank') {
    ctx.fillStyle = '#18181b';
    ctx.fillRect(-hw - 1, -hh - 3, wreck.width + 2, 7);
    ctx.fillRect(-hw - 1, hh - 4, wreck.width + 2, 7);
  } else if (wreck.kind !== 'container') {
    ctx.fillStyle = '#111827';
    const wLen = Math.min(11, wreck.width * 0.24);
    ctx.fillRect(-hw + 4, -hh - 2.5, wLen, 4);
    ctx.fillRect(hw - 4 - wLen, -hh - 2.5, wLen, 4);
    ctx.fillRect(-hw + 4, hh - 1.5, wLen, 4);
    ctx.fillRect(hw - 4 - wLen, hh - 1.5, wLen, 4);
  }

  // Main chassis body
  ctx.fillStyle = wreck.color;
  ctx.fillRect(-hw, -hh, wreck.width, wreck.height);

  // Top bevel highlight + bottom shade for 3D volume
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(-hw + 1, -hh + 1, wreck.width - 2, wreck.height * 0.28);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
  ctx.fillRect(-hw + 1, hh - wreck.height * 0.25, wreck.width - 2, wreck.height * 0.24);

  // Archetype-specific details
  if (wreck.kind === 'sedan' || wreck.kind === 'muscle') {
    // Windshield & rear glass
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(hw * 0.18, -hh + 3, hw * 0.36, wreck.height - 6);
    ctx.fillRect(-hw * 0.52, -hh + 3, hw * 0.24, wreck.height - 6);
    // Roof panel
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(-hw * 0.26, -hh + 3, hw * 0.42, wreck.height - 6);
    // Muscle racing stripes
    if (wreck.kind === 'muscle') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.fillRect(-hw + 2, -3.5, wreck.width - 4, 2);
      ctx.fillRect(-hw + 2, 1.5, wreck.width - 4, 2);
    }
  } else if (wreck.kind === 'pickup') {
    // Open rear cargo bed
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(-hw + 3, -hh + 3, wreck.width * 0.44, wreck.height - 6);
    // Windshield
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(hw * 0.24, -hh + 3, hw * 0.32, wreck.height - 6);
  } else if (wreck.kind === 'bus') {
    // Dark window bands & roof hatches
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-hw + 6, -hh + 2, wreck.width - 12, 4);
    ctx.fillRect(-hw + 6, hh - 6, wreck.width - 12, 4);
    ctx.fillRect(hw - 7, -hh + 4, 5, wreck.height - 8);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(-10, -5, 10, 10);
    ctx.fillRect(8, -5, 10, 10);
  } else if (wreck.kind === 'forklift') {
    // Twin steel front forks
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(hw, -hh + 4, 13, 3.5);
    ctx.fillRect(hw, hh - 7.5, 13, 3.5);
    // Black roll cage
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(-hw * 0.35, -hh + 4, hw * 0.85, wreck.height - 8);
  } else if (wreck.kind === 'container') {
    // Corrugated steel ribs + corner castings
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.lineWidth = 2;
    for (let rx = -hw + 8; rx < hw - 4; rx += 9) {
      ctx.beginPath();
      ctx.moveTo(rx, -hh + 2);
      ctx.lineTo(rx, hh - 2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.fillRect(-hw + 6, -3, wreck.width - 12, 6);
  } else if (wreck.kind === 'humvee') {
    // Sloped hood louvers + roof hatch
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(hw * 0.2, -hh + 4, hw * 0.28, wreck.height - 8);
    ctx.fillStyle = '#365314';
    ctx.beginPath();
    ctx.arc(-4, 0, 7, 0, Math.PI * 2);
    ctx.fill();
  } else if (wreck.kind === 'tank') {
    // Heavy turret + cannon barrel
    ctx.fillStyle = '#2b3022';
    ctx.beginPath();
    ctx.arc(-3, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Cannon barrel
    ctx.fillStyle = '#3f4732';
    ctx.fillRect(6, -3, 28, 6);
    ctx.fillStyle = '#18181b';
    ctx.fillRect(30, -4, 5, 8);
  }

  // Crisp outer outline
  ctx.strokeStyle = wreck.golden ? '#fef08a' : wreck.chained ? '#ffd166' : 'rgba(0, 0, 0, 0.65)';
  ctx.lineWidth = wreck.golden ? 2.6 : 1.8;
  ctx.strokeRect(-hw, -hh, wreck.width, wreck.height);

  ctx.restore();

  // Floating 5x badge above untowed Golden Wrecks
  if (wreck.golden && !wreck.chained) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '900 11px system-ui';
    ctx.fillStyle = '#fef08a';
    const secLeft = typeof wreck.despawnSec === 'number' ? Math.ceil(wreck.despawnSec) : 0;
    ctx.fillText(`★ 5× (${secLeft}s)`, wreck.x, wreck.y - hh - 16);
    ctx.restore();
  }
}

// ---- Detailed Multi-Part Player Tow Truck (Evolves with Tier) --------------
export function drawTruckArt(
  ctx: CanvasRenderingContext2D,
  truck: TruckState,
  tier: TruckTier,
  tierIndex: number,
  timeSec: number,
  invulnSec = 0,
  stunSec = 0,
  addons?: AddonLevels,
): void {
  const scale = tier.bodyScale;
  const len = truck.radius * 2.35 * scale;
  const wid = truck.radius * 1.48 * scale;
  const hl = len / 2;
  const hw = wid / 2;

  ctx.save();
  if (invulnSec > 0 && Math.floor(timeSec * 16) % 2 === 0) {
    ctx.globalAlpha = 0.55;
  }
  ctx.translate(truck.x, truck.y);
  ctx.rotate(truck.angle);

  // Subtle warm headlight cones
  const beamGrad = ctx.createLinearGradient(hl, 0, hl + 95 * scale, 0);
  beamGrad.addColorStop(0, 'rgba(254, 240, 138, 0.22)');
  beamGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(hl - 2, -hw * 0.65);
  ctx.lineTo(hl + 95 * scale, -hw * 1.55);
  ctx.lineTo(hl + 95 * scale, hw * 1.55);
  ctx.lineTo(hl - 2, hw * 0.65);
  ctx.closePath();
  ctx.fill();

  // Soft grounded drop shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.fillRect(-hl + 3, -hw + 5, len, wid);

  // Rubber tires (front & rear; dual rear axles at Monster/Titan tiers)
  ctx.fillStyle = '#0f172a';
  const tireL = 12 * scale;
  const tireW = 5.5 * scale;
  ctx.fillRect(hl - tireL - 5, -hw - tireW + 2, tireL, tireW);
  ctx.fillRect(hl - tireL - 5, hw - 2, tireL, tireW);
  ctx.fillRect(-hl + 5, -hw - tireW + 2, tireL, tireW);
  ctx.fillRect(-hl + 5, hw - 2, tireL, tireW);
  if (tierIndex >= 2) {
    ctx.fillRect(-hl + 19 * scale, -hw - tireW + 2, tireL, tireW);
    ctx.fillRect(-hl + 19 * scale, hw - 2, tireL, tireW);
  }

  // Rear flatbed deck
  ctx.fillStyle = '#334155';
  ctx.fillRect(-hl, -hw + 1, len * 0.54, wid - 2);

  // Tow winch boom rails on flatbed
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-hl + 4, -hw * 0.48);
  ctx.lineTo(-2, -hw * 0.25);
  ctx.moveTo(-hl + 4, hw * 0.48);
  ctx.lineTo(-2, hw * 0.25);
  ctx.stroke();

  // Glowing magnetic hitch emitter at rear
  const magPulse = 0.6 + 0.4 * Math.sin(timeSec * 8);
  ctx.fillStyle = `rgba(56, 189, 248, ${magPulse.toFixed(2)})`;
  ctx.beginPath();
  ctx.arc(-hl + 2, 0, 4.5 * scale, 0, Math.PI * 2);
  ctx.fill();

  // Forward cab body (tier-colored)
  ctx.fillStyle = tier.color;
  ctx.fillRect(-2, -hw, hl + 2, wid);

  // Cab top specular highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.fillRect(-1, -hw + 2, hl, wid * 0.28);

  // Tinted windshield + diagonal glass reflection
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(hl * 0.28, -hw + 4, hl * 0.42, wid - 8);
  ctx.fillStyle = 'rgba(186, 230, 253, 0.28)';
  ctx.beginPath();
  ctx.moveTo(hl * 0.34, -hw + 5);
  ctx.lineTo(hl * 0.56, -hw + 5);
  ctx.lineTo(hl * 0.42, hw - 5);
  ctx.lineTo(hl * 0.3, hw - 5);
  ctx.closePath();
  ctx.fill();

  // Flashing amber/cyan roof lightbar
  const flash = Math.sin(timeSec * 12) > 0;
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(hl * 0.04, -hw * 0.55, 5, wid * 0.55);
  ctx.fillStyle = flash ? '#fde047' : '#38bdf8';
  ctx.fillRect(hl * 0.04, -hw * 0.52, 5, wid * 0.24);
  ctx.fillStyle = flash ? '#38bdf8' : '#fde047';
  ctx.fillRect(hl * 0.04, hw * 0.04, 5, wid * 0.24);

  // Heavy front chrome bullbar / ram plow (upgraded to spiked V-plow with Bullbar addon)
  const bullbarLvl = addons?.bullbar ?? 0;
  if (bullbarLvl > 0) {
    ctx.fillStyle = bullbarLvl >= 3 ? '#facc15' : '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(hl - 1, -hw - 3);
    ctx.lineTo(hl + 8 + bullbarLvl * 3.5, 0);
    ctx.lineTo(hl - 1, hw + 3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  } else {
    ctx.fillStyle = tierIndex >= 1 ? '#e2e8f0' : '#94a3b8';
    ctx.fillRect(hl - 1, -hw + 1, 4 + tierIndex * 1.5, wid - 2);
  }

  // Bolt-on Steel Armor side skirts (Armor addon)
  const armorLvl = addons?.armor ?? 0;
  if (armorLvl > 0) {
    ctx.fillStyle = armorLvl >= 3 ? '#38bdf8' : '#94a3b8';
    ctx.fillRect(-hl + 3, -hw - 2.5, len - 6, 3.2);
    ctx.fillRect(-hl + 3, hw - 0.7, len - 6, 3.2);
  }

  // Bolt-on Heavy-Duty Winch reinforcement on flatbed (Winch addon)
  if ((addons?.winch ?? 0) > 0) {
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(-hl + 6, -hw * 0.42, 8, wid * 0.42);
  }

  // Bolt-on Supercharger Nitro canisters on flatbed (Turbo addon)
  if ((addons?.turbo ?? 0) > 0) {
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(-hl + 14, -hw + 3, 10, 4.5);
    ctx.fillRect(-hl + 14, hw - 7.5, 10, 4.5);
  }

  // Headlight bulbs
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(hl - 2, -hw + 3, 3, 5);
  ctx.fillRect(hl - 2, hw - 8, 3, 5);

  // Crisp chassis outline
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-hl, -hw, len, wid);

  ctx.restore();

  // Spinning dizzy stars + label when player hauler is stunned by a rival
  if (stunSec > 0) {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const a = timeSec * 7 + (i * Math.PI * 2) / 3;
      const sx = truck.x + Math.cos(a) * 22;
      const sy = truck.y - 26 + Math.sin(a) * 7;
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f87171';
    ctx.font = '900 11px system-ui';
    ctx.fillText('★ STUNNED! ★', truck.x, truck.y - 38);
    ctx.restore();
  }
}

// ---- Mega-Project (Scrap Rocket / Prestige Pad) ----------------------------
export function drawMegaProjectPadArt(
  ctx: CanvasRenderingContext2D,
  pad: SpecialPad,
  stage: number,
  nextCost: number | null,
  cash: number,
  timeSec: number,
): void {
  const completed = stage >= MEGA_PROJECT_STAGES.length;
  const canAfford = !completed && nextCost !== null && cash >= nextCost;
  ctx.save();

  // Pulse ring on stage build
  if (pad.pulse > 0) {
    const t = 1 - pad.pulse;
    ctx.beginPath();
    ctx.arc(pad.x, pad.y, pad.radius + t * 38, 0, Math.PI * 2);
    ctx.strokeStyle = '#facc15';
    ctx.globalAlpha = pad.pulse;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Golden beacon ring when affordable or ready to prestige
  if (canAfford || completed) {
    const glow = 0.5 + 0.5 * Math.sin(timeSec * 5);
    ctx.beginPath();
    ctx.arc(pad.x, pad.y, pad.radius + 6 + glow * 4, 0, Math.PI * 2);
    ctx.strokeStyle = '#facc15';
    ctx.globalAlpha = 0.28 + glow * 0.35;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Launchpad disc
  ctx.beginPath();
  ctx.arc(pad.x, pad.y, pad.radius, 0, Math.PI * 2);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = completed || canAfford ? '#facc15' : '#64748b';
  ctx.stroke();

  // Visual Scrap Rocket construction progress
  ctx.save();
  ctx.translate(pad.x, pad.y - 14);
  if (stage >= 1) {
    // Stage 1: Launch gantry base
    ctx.fillStyle = '#64748b';
    ctx.fillRect(-14, 2, 28, 6);
  }
  if (stage >= 2) {
    // Stage 2: Rocket hull & fins
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(-6, -12, 12, 14);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(-6, -2);
    ctx.lineTo(-12, 4);
    ctx.lineTo(-6, 4);
    ctx.moveTo(6, -2);
    ctx.lineTo(12, 4);
    ctx.lineTo(6, 4);
    ctx.fill();
  }
  if (stage >= 3) {
    // Stage 3: Golden nosecone + thruster glow
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(0, -22);
    ctx.lineTo(-6, -12);
    ctx.lineTo(6, -12);
    ctx.closePath();
    ctx.fill();
  } else if (stage === 0) {
    ctx.font = '800 16px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🚀', 0, -4);
  }
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fef08a';
  ctx.font = '900 9.5px system-ui';
  ctx.fillText(completed ? '★ PRESTIGE' : 'SCRAP ROCKET', pad.x, pad.y + 4);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 9px system-ui';
  ctx.fillText(
    completed ? 'DRIVE ON TO LAUNCH' : `Stage ${stage}/${MEGA_PROJECT_STAGES.length}`,
    pad.x,
    pad.y + 16,
  );

  ctx.fillStyle = completed ? '#4ade80' : canAfford ? '#ffd166' : '#94a3b8';
  ctx.font = '900 11px system-ui';
  ctx.fillText(
    completed ? 'READY!' : nextCost !== null ? `$${nextCost.toLocaleString()}` : 'MAX',
    pad.x,
    pad.y + 29,
  );

  ctx.restore();
}

// ---- Mini-Hauler Drone Pad & Autonomous Drone Art --------------------------
export function drawDronePadArt(
  ctx: CanvasRenderingContext2D,
  pad: SpecialPad,
  count: number,
  nextCost: number | null,
  cash: number,
  timeSec: number,
): void {
  const isMaxed = count >= MAX_HELPER_DRONES || nextCost === null;
  const canAfford = !isMaxed && cash >= nextCost;
  ctx.save();

  if (pad.pulse > 0) {
    const t = 1 - pad.pulse;
    ctx.beginPath();
    ctx.arc(pad.x, pad.y, pad.radius + t * 28, 0, Math.PI * 2);
    ctx.strokeStyle = '#22d3ee';
    ctx.globalAlpha = pad.pulse;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  if (canAfford) {
    const glow = 0.5 + 0.5 * Math.sin(timeSec * 5.5);
    ctx.beginPath();
    ctx.arc(pad.x, pad.y, pad.radius + 5 + glow * 3, 0, Math.PI * 2);
    ctx.strokeStyle = '#22d3ee';
    ctx.globalAlpha = 0.24 + glow * 0.28;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  ctx.beginPath();
  ctx.arc(pad.x, pad.y, pad.radius, 0, Math.PI * 2);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.lineWidth = canAfford ? 3.5 : 2;
  ctx.strokeStyle = canAfford ? '#22d3ee' : isMaxed ? '#a855f7' : '#475569';
  ctx.stroke();

  // Mini drone icon
  ctx.fillStyle = canAfford ? '#22d3ee' : '#94a3b8';
  ctx.fillRect(pad.x - 8, pad.y - 24, 16, 10);
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(pad.x, pad.y - 19, 2.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 9px system-ui';
  ctx.fillText('AI DRONE', pad.x, pad.y - 3);
  ctx.fillStyle = '#22d3ee';
  ctx.font = '700 9.5px system-ui';
  ctx.fillText(`${count}/${MAX_HELPER_DRONES}`, pad.x, pad.y + 9);
  ctx.fillStyle = isMaxed ? '#c084fc' : canAfford ? '#ffd166' : '#94a3b8';
  ctx.font = '800 10.5px system-ui';
  ctx.fillText(isMaxed ? 'MAX' : `$${nextCost.toLocaleString()}`, pad.x, pad.y + 22);

  ctx.restore();
}

export function drawDroneArt(
  ctx: CanvasRenderingContext2D,
  drone: HelperDrone,
  carriedWreck: WreckVehicle | undefined,
  timeSec: number,
): void {
  // Cyan tractor beam to carried wreck
  if (carriedWreck) {
    ctx.save();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.78)';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(drone.x, drone.y);
    ctx.lineTo(carriedWreck.x, carriedWreck.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  ctx.save();
  ctx.translate(drone.x, drone.y);
  ctx.rotate(drone.angle);

  // Drop shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillRect(-12, -8, 28, 20);

  // 4 mini wheels
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-11, -11, 8, 4);
  ctx.fillRect(3, -11, 8, 4);
  ctx.fillRect(-11, 7, 8, 4);
  ctx.fillRect(3, 7, 8, 4);

  // Compact cyan autonomous buggy hull
  ctx.fillStyle = '#0891b2';
  ctx.fillRect(-13, -9, 26, 18);
  ctx.fillStyle = '#22d3ee';
  ctx.fillRect(-9, -6, 18, 12);

  // Spinning/pulsing beacon
  const flash = Math.sin(timeSec * 14 + drone.id) > 0;
  ctx.fillStyle = flash ? '#fde047' : '#f8fafc';
  ctx.beginPath();
  ctx.arc(2, 0, 3.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(-13, -9, 26, 18);
  ctx.restore();
}

// ---- Rival AI Hauler Bot Art -----------------------------------------------
export function drawRivalBotArt(
  ctx: CanvasRenderingContext2D,
  bot: RivalBot,
  carriedWrecks: WreckVehicle[],
  timeSec: number,
): void {
  // Draw rival's tow chain connecting hitch -> carried wrecks
  if (carriedWrecks.length > 0) {
    ctx.save();
    let px = bot.x - Math.cos(bot.angle) * 24;
    let py = bot.y - Math.sin(bot.angle) * 24;
    ctx.strokeStyle = bot.color;
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 4]);
    ctx.beginPath();
    ctx.moveTo(px, py);
    for (const w of carriedWrecks) {
      ctx.lineTo(w.x, w.y);
      px = w.x;
      py = w.y;
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  const len = bot.radius * 2.3;
  const wid = bot.radius * 1.45;
  const hl = len / 2;
  const hw = wid / 2;

  ctx.save();
  ctx.translate(bot.x, bot.y);
  ctx.rotate(bot.angle);

  // Drop shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.fillRect(-hl + 3, -hw + 5, len, wid);

  // Tires
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(hl - 16, -hw - 3.5, 11, 5);
  ctx.fillRect(hl - 16, hw - 1.5, 11, 5);
  ctx.fillRect(-hl + 5, -hw - 3.5, 11, 5);
  ctx.fillRect(-hl + 5, hw - 1.5, 11, 5);

  // Matte dark flatbed + rival-colored cab
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(-hl, -hw + 1, len * 0.52, wid - 2);
  ctx.fillStyle = bot.color;
  ctx.fillRect(-2, -hw, hl + 2, wid);

  // Windshield
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(hl * 0.28, -hw + 4, hl * 0.4, wid - 8);

  // Flashing red rival beacon
  const flash = Math.sin(timeSec * 14 + bot.id * 2) > 0;
  ctx.fillStyle = flash ? '#ef4444' : '#fef08a';
  ctx.fillRect(hl * 0.02, -hw * 0.45, 5, wid * 0.45);

  // Front steel bumper
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(hl - 1, -hw + 1, 4, wid - 2);

  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.strokeRect(-hl, -hw, len, wid);
  ctx.restore();

  // Floating name badge, hunting warning & stunned indicator
  ctx.save();
  ctx.textAlign = 'center';
  if (bot.stunSec > 0) {
    ctx.fillStyle = '#fde047';
    ctx.font = '900 11px system-ui';
    ctx.fillText('★ STUNNED! ★', bot.x, bot.y - 30);
  } else if (bot.huntingPlayer) {
    const label = `⚠ ${bot.name} STEALING!`;
    ctx.font = '900 10.5px system-ui';
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(127, 29, 29, 0.9)';
    ctx.fillRect(bot.x - tw / 2 - 5, bot.y - 38, tw + 10, 16);
    ctx.fillStyle = '#fef08a';
    ctx.fillText(label, bot.x, bot.y - 26);
  } else {
    const label = `${bot.name} (${carriedWrecks.length}/${bot.maxCapacity})`;
    ctx.font = '800 10px system-ui';
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
    ctx.fillRect(bot.x - tw / 2 - 5, bot.y - 36, tw + 10, 15);
    ctx.fillStyle = bot.color;
    ctx.fillText(label, bot.x, bot.y - 25);
  }
  ctx.restore();
}
