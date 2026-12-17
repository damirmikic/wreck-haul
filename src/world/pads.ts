import type { GameState, UpgradeKey } from '../state';
import { getCrusherMultiplier, getUpgradeCost } from '../state';
import type { Truck } from '../physics/truck';
import type { TowChain } from '../physics/chain';
import type { DailyState } from '../ui/daily';
import { recordDailyProgress } from '../ui/daily';
import { playCrushSfx, playUpgradeSfx } from '../audio/sfx';

export interface UpgradePad {
  key: UpgradeKey;
  label: string;
  x: number;
  y: number;
  radius: number;
  charge: number; // 0..1 while truck sits on pad
}

export interface CrusherZone {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WorldPads {
  upgradePads: UpgradePad[];
  crusher: CrusherZone;
}

export function createPads(): WorldPads {
  return {
    crusher: { x: -160, y: -40, width: 110, height: 80 },
    upgradePads: [
      { key: 'engine', label: 'ENGINE', x: -120, y: 120, radius: 36, charge: 0 },
      { key: 'magnet', label: 'MAGNET', x: -20, y: 120, radius: 36, charge: 0 },
      { key: 'chain', label: 'CHAIN', x: 80, y: 120, radius: 36, charge: 0 },
      { key: 'crusher', label: 'CRUSHER', x: 180, y: 120, radius: 36, charge: 0 },
    ],
  };
}

export function updatePads(
  pads: WorldPads,
  truck: Truck,
  chain: TowChain,
  state: GameState,
  daily: DailyState,
  dt: number,
): void {
  // Check Crusher Zone delivery
  const c = pads.crusher;
  const inCrusher =
    truck.x >= c.x &&
    truck.x <= c.x + c.width &&
    truck.y >= c.y &&
    truck.y <= c.y + c.height;

  if (inCrusher && chain.towedWrecks.length > 0) {
    const mult = getCrusherMultiplier(state);
    let payout = 0;
    for (const wreck of chain.towedWrecks) {
      payout += Math.round(wreck.value * mult);
      wreck.towed = false;
      // Respawn wreck further out for now
      const angle = Math.random() * Math.PI * 2;
      const dist = 260 + Math.random() * 240;
      wreck.x = Math.cos(angle) * dist;
      wreck.y = Math.sin(angle) * dist;
    }
    const count = chain.towedWrecks.length;
    chain.towedWrecks.length = 0;
    chain.totalTowedWeight = 0;
    state.cash += payout;
    state.totalEarned += payout;
    state.wrecksCrushed += count;
    recordDailyProgress(daily, 'crush', count);
    recordDailyProgress(daily, 'earn', payout);
    playCrushSfx();
  }

  // Check 4 drive-over upgrade pads
  for (const pad of pads.upgradePads) {
    const dist = Math.hypot(truck.x - pad.x, truck.y - pad.y);
    const level = state.upgrades[pad.key];
    const cost = getUpgradeCost(pad.key, level);

    if (dist <= pad.radius && state.cash >= cost) {
      pad.charge = Math.min(1, pad.charge + dt * 1.6);
      if (pad.charge >= 1) {
        state.cash -= cost;
        state.upgrades[pad.key] += 1;
        pad.charge = 0;
        recordDailyProgress(daily, 'upgrade', 1);
        playUpgradeSfx();
      }
    } else {
      pad.charge = Math.max(0, pad.charge - dt * 2.5);
    }
  }
}
