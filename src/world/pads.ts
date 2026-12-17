import { CRUSHER_RECT, PAD_COOLDOWN_SEC } from '../config';
import type { GameState, UpgradeKey } from '../state';
import {
  getCrusherMultiplier,
  recordCrushedCars,
  saveGameState,
  tryPurchaseUpgrade,
} from '../state';
import type { TruckState } from '../physics/truck';
import type { WreckVehicle } from '../physics/chain';
import type { BiomeDef, WorldZones } from './zones';
import { advanceZoneProgress, queueZoneRespawn } from './zones';
import { sound } from '../audio/sfx';

export { PAD_COOLDOWN_SEC };

export interface UpgradePad {
  key: UpgradeKey;
  label: string;
  shortLabel: string;
  accentColor: string;
  x: number;
  y: number;
  radius: number;
  cooldown: number; // seconds remaining before next auto-purchase
  pulse: number; // 1..0 visual pulse confirmation on upgrade
}

export interface FloatingFeedback {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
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
  wasInCrusher: boolean;
  feedbacks: FloatingFeedback[];
}

const PULSE_DURATION_SEC = 0.45;

export function createPads(): WorldPads {
  return {
    crusher: { ...CRUSHER_RECT },
    wasInCrusher: false,
    upgradePads: [
      {
        key: 'magnet',
        label: 'MAGNET RANGE',
        shortLabel: 'MAGNET',
        accentColor: '#38bdf8',
        x: 420,
        y: 740,
        radius: 44,
        cooldown: 0,
        pulse: 0,
      },
      {
        key: 'chain',
        label: 'CHAIN CAPACITY',
        shortLabel: 'CHAIN',
        accentColor: '#f59e0b',
        x: 540,
        y: 740,
        radius: 44,
        cooldown: 0,
        pulse: 0,
      },
      {
        key: 'engine',
        label: 'ENGINE TORQUE',
        shortLabel: 'ENGINE',
        accentColor: '#2ecc71',
        x: 660,
        y: 740,
        radius: 44,
        cooldown: 0,
        pulse: 0,
      },
      {
        key: 'crusher',
        label: 'CRUSHER VALUE',
        shortLabel: 'CRUSHER',
        accentColor: '#fb7185',
        x: 780,
        y: 740,
        radius: 44,
        cooldown: 0,
        pulse: 0,
      },
    ],
    feedbacks: [],
  };
}

export function updatePads(
  pads: WorldPads,
  truck: TruckState,
  chained: WreckVehicle[],
  zones: WorldZones,
  state: GameState,
  dt: number,
  onCrush?: (
    payout: number,
    count: number,
    unlockedBiome: BiomeDef | null,
    wreckColors: string[],
  ) => void,
  onUpgrade?: (pad: UpgradePad, newLevel: number) => void,
): void {
  // Update floating confirmation texts
  for (let i = pads.feedbacks.length - 1; i >= 0; i--) {
    const fb = pads.feedbacks[i];
    fb.y -= 42 * dt;
    fb.life -= dt;
    if (fb.life <= 0) {
      pads.feedbacks.splice(i, 1);
    }
  }

  // Check Crusher Zone delivery — triggers only on ENTER to prevent park-in-crusher farming
  const c = pads.crusher;
  const inCrusher =
    truck.x >= c.x &&
    truck.x <= c.x + c.width &&
    truck.y >= c.y &&
    truck.y <= c.y + c.height;

  const justEnteredCrusher = inCrusher && !pads.wasInCrusher;
  pads.wasInCrusher = inCrusher;

  if (justEnteredCrusher && chained.length > 0) {
    const mult = getCrusherMultiplier(state);
    let payout = 0;
    const crushedIds = new Set<number>();
    const wreckColors: string[] = [];

    for (const wreck of chained) {
      payout += Math.round(wreck.value * mult);
      crushedIds.add(wreck.id);
      wreckColors.push(wreck.color);
      queueZoneRespawn(zones, wreck.zoneIndex);
    }

    zones.wrecks = zones.wrecks.filter((w) => !crushedIds.has(w.id));

    const count = chained.length;
    state.cash += payout;
    state.totalEarned += payout;
    state.wrecksCrushed += count;
    recordCrushedCars(state, count);

    const unlockedBiome = advanceZoneProgress(state, zones, count);
    saveGameState(state);

    sound.playCrush();

    pads.feedbacks.push({
      x: c.x + c.width / 2,
      y: c.y,
      text: `+$${payout}`,
      color: '#ffd166',
      life: 0.9,
      maxLife: 0.9,
    });

    if (unlockedBiome) {
      sound.playZoneUnlock();
      pads.feedbacks.push({
        x: c.x + c.width / 2,
        y: c.y - 26,
        text: `GATE OPEN: ${unlockedBiome.name.toUpperCase()}!`,
        color: unlockedBiome.accentColor,
        life: 1.6,
        maxLife: 1.6,
      });
    }

    onCrush?.(payout, count, unlockedBiome, wreckColors);
  }

  // Check 4 live drive-over upgrade pads (auto-purchase + 0.6s cooldown + zone cap)
  for (const pad of pads.upgradePads) {
    if (pad.cooldown > 0) {
      pad.cooldown = Math.max(0, pad.cooldown - dt);
    }
    if (pad.pulse > 0) {
      pad.pulse = Math.max(0, pad.pulse - dt / PULSE_DURATION_SEC);
    }

    const dist = Math.hypot(truck.x - pad.x, truck.y - pad.y);
    if (dist <= pad.radius + truck.radius * 0.4 && pad.cooldown <= 0) {
      const result = tryPurchaseUpgrade(state, pad.key);
      if (result.purchased) {
        pad.cooldown = PAD_COOLDOWN_SEC;
        pad.pulse = 1;
        sound.playUpgrade();
        pads.feedbacks.push({
          x: pad.x,
          y: pad.y - pad.radius,
          text: `${pad.shortLabel} LV.${result.newLevel}!`,
          color: pad.accentColor,
          life: 0.95,
          maxLife: 0.95,
        });
        onUpgrade?.(pad, result.newLevel);
      }
    }
  }
}
