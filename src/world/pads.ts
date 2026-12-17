import {
  CRUSHER_RECT,
  FORWARD_CHUTE_RECT,
  FULL_LOAD_BONUS,
  MEGA_HAUL_BONUS_PER_CAR,
  MEGA_PROJECT_STAGES,
  PAD_COOLDOWN_SEC,
} from '../config';
import type { GameState, UpgradeKey } from '../state';
import {
  getCrusherMultiplier,
  getMaxTowCapacity,
  recordCrushedCars,
  saveGameState,
  tryBuyHelperDrone,
  tryFundMegaProject,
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
  cooldown: number;
  pulse: number;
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
  label?: string;
}

export interface SpecialPad {
  x: number;
  y: number;
  radius: number;
  cooldown: number;
  pulse: number;
  wasInside: boolean;
}

export interface WorldPads {
  upgradePads: UpgradePad[];
  crusher: CrusherZone;
  forwardChute: CrusherZone;
  megaProjectPad: SpecialPad;
  dronePad: SpecialPad;
  wasInCrusher: boolean;
  wasInForwardChute: boolean;
  feedbacks: FloatingFeedback[];
}

const PULSE_DURATION_SEC = 0.45;

export function createPads(): WorldPads {
  return {
    crusher: { ...CRUSHER_RECT, label: 'CRUSHER' },
    forwardChute: { ...FORWARD_CHUTE_RECT, label: 'DOCK CHUTE' },
    megaProjectPad: { x: 600, y: 465, radius: 50, cooldown: 0, pulse: 0, wasInside: false },
    dronePad: { x: 740, y: 590, radius: 44, cooldown: 0, pulse: 0, wasInside: false },
    wasInCrusher: false,
    wasInForwardChute: false,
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

function isInsideRect(x: number, y: number, r: CrusherZone): boolean {
  return x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;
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
    dropX: number,
    dropY: number,
  ) => void,
  onUpgrade?: (pad: UpgradePad, newLevel: number) => void,
  onMegaProjectOpen?: (completedJustNow: boolean) => void,
  onBuyDrone?: (count: number) => void,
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

  // Check Main Crusher (Zone 1) and Forward Drop-Off Chute (Zone 3+) on ENTER only
  const inMain = isInsideRect(truck.x, truck.y, pads.crusher);
  const justEnteredMain = inMain && !pads.wasInCrusher;
  pads.wasInCrusher = inMain;

  const chuteActive = state.unlockedZones >= 3;
  const inChute = chuteActive && isInsideRect(truck.x, truck.y, pads.forwardChute);
  const justEnteredChute = inChute && !pads.wasInForwardChute;
  pads.wasInForwardChute = inChute;

  const activeDropZone: CrusherZone | null = justEnteredMain
    ? pads.crusher
    : justEnteredChute
      ? pads.forwardChute
      : null;

  if (activeDropZone && chained.length > 0) {
    const baseMult = getCrusherMultiplier(state);
    const count = chained.length;
    const maxCap = getMaxTowCapacity(state);
    const isFullLoad = count >= maxCap;
    const comboMult =
      1 + (count - 1) * MEGA_HAUL_BONUS_PER_CAR + (isFullLoad ? FULL_LOAD_BONUS : 0);

    let rawValue = 0;
    let hadGolden = false;
    const crushedIds = new Set<number>();
    const wreckColors: string[] = [];

    for (const wreck of chained) {
      rawValue += wreck.value;
      if (wreck.golden) hadGolden = true;
      crushedIds.add(wreck.id);
      wreckColors.push(wreck.color);
      // Golden wrecks are bonus spawns; only queue normal respawn for regular wrecks
      if (!wreck.golden) {
        queueZoneRespawn(zones, wreck.zoneIndex);
      }
    }

    const payout = Math.round(rawValue * baseMult * comboMult);
    zones.wrecks = zones.wrecks.filter((w) => !crushedIds.has(w.id));

    state.cash += payout;
    state.totalEarned += payout;
    state.wrecksCrushed += count;
    recordCrushedCars(state, count);

    const unlockedBiome = advanceZoneProgress(state, zones, count);
    saveGameState(state);

    sound.playCrush();

    const dropX = activeDropZone.x + activeDropZone.width / 2;
    const dropY = activeDropZone.y + activeDropZone.height / 2;

    pads.feedbacks.push({
      x: dropX,
      y: activeDropZone.y,
      text: `+$${payout.toLocaleString()}`,
      color: '#ffd166',
      life: 1.0,
      maxLife: 1.0,
    });

    if (hadGolden) {
      pads.feedbacks.push({
        x: dropX,
        y: activeDropZone.y - 24,
        text: '★ GOLDEN JACKPOT! ★',
        color: '#facc15',
        life: 1.35,
        maxLife: 1.35,
      });
    } else if (count >= 2) {
      const tag = isFullLoad ? 'FULL LOAD' : 'MEGA HAUL';
      pads.feedbacks.push({
        x: dropX,
        y: activeDropZone.y - 22,
        text: `${tag} ×${comboMult.toFixed(2)}!`,
        color: isFullLoad ? '#38bdf8' : '#fb923c',
        life: 1.15,
        maxLife: 1.15,
      });
    }

    if (unlockedBiome) {
      sound.playZoneUnlock();
      pads.feedbacks.push({
        x: dropX,
        y: activeDropZone.y - 46,
        text: `GATE OPEN: ${unlockedBiome.name.toUpperCase()}!`,
        color: unlockedBiome.accentColor,
        life: 1.6,
        maxLife: 1.6,
      });
    }

    onCrush?.(payout, count, unlockedBiome, wreckColors, dropX, dropY);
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

  // Check Mini-Hauler Drone Pad (unlocked at Zone 2+)
  const dp = pads.dronePad;
  if (dp.cooldown > 0) dp.cooldown = Math.max(0, dp.cooldown - dt);
  if (dp.pulse > 0) dp.pulse = Math.max(0, dp.pulse - dt / PULSE_DURATION_SEC);
  if (state.unlockedZones >= 2) {
    const dist = Math.hypot(truck.x - dp.x, truck.y - dp.y);
    if (dist <= dp.radius + truck.radius * 0.4 && dp.cooldown <= 0) {
      const res = tryBuyHelperDrone(state);
      if (res.purchased) {
        dp.cooldown = 0.8;
        dp.pulse = 1;
        sound.playZoneUnlock();
        pads.feedbacks.push({
          x: dp.x,
          y: dp.y - dp.radius,
          text: `DRONE #${res.count} DEPLOYED!`,
          color: '#22d3ee',
          life: 1.25,
          maxLife: 1.25,
        });
        onBuyDrone?.(res.count);
      }
    }
  }

  // Check Scrap Rocket Mega-Project / Prestige Pad (unlocked at Zone 4)
  const mp = pads.megaProjectPad;
  if (mp.cooldown > 0) mp.cooldown = Math.max(0, mp.cooldown - dt);
  if (mp.pulse > 0) mp.pulse = Math.max(0, mp.pulse - dt / PULSE_DURATION_SEC);
  if (state.unlockedZones >= 4) {
    const inside = Math.hypot(truck.x - mp.x, truck.y - mp.y) <= mp.radius + truck.radius * 0.35;
    const justEntered = inside && !mp.wasInside;
    mp.wasInside = inside;

    if (state.megaProjectStage >= MEGA_PROJECT_STAGES.length) {
      // Re-open Victory/Prestige modal whenever the player drives onto the completed pad
      if (justEntered) {
        onMegaProjectOpen?.(false);
      }
    } else if (inside && mp.cooldown <= 0) {
      const res = tryFundMegaProject(state);
      if (res.funded) {
        mp.cooldown = 0.85;
        mp.pulse = 1;
        sound.playZoneUnlock();
        pads.feedbacks.push({
          x: mp.x,
          y: mp.y - mp.radius - 6,
          text: res.completed ? '🚀 ROCKET LAUNCHED!' : `BUILT: ${res.stageName}!`,
          color: '#facc15',
          life: 1.5,
          maxLife: 1.5,
        });
        if (res.completed) {
          onMegaProjectOpen?.(true);
        }
      }
    }
  }
}
