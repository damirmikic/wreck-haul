import {
  HIGHWAY_SPEED_MULT,
  NITRO_CRUSH_REFILL,
  NITRO_DRAG_REDUCTION,
  NITRO_DRAIN_PER_SEC,
  NITRO_PASSIVE_REFILL_PER_SEC,
  NITRO_SPEED_MULT,
} from './config';
import { InputController } from './input';
import {
  getMagnetRadius,
  getMaxTowCapacity,
  getTruckAccel,
  getTruckMaxSpeed,
  getTruckTierInfo,
  loadGameState,
  performPrestige,
  recordHaulSize,
  saveGameState,
} from './state';
import { createTruck, stepTruck } from './physics/truck';
import { collectWrecks, stepChain, type WreckVehicle } from './physics/chain';
import {
  checkCrateSmashes,
  createWorldZones,
  isOnHighwayBoost,
  updateZoneRespawns,
  ZONE_HEIGHT,
  ZONE_WIDTH,
  ZONES,
} from './world/zones';
import { createPads, updatePads } from './world/pads';
import { createDrones, syncDroneCount, updateDrones } from './world/drones';
import { createRenderer, renderWorld, triggerShake } from './world/renderer';
import {
  createVfxState,
  spawnCrateSmash,
  spawnCrushBurst,
  spawnLockSparks,
  spawnNitroFlame,
  spawnUpgradeBurst,
  updateVfx,
} from './world/vfx';
import { initDailyChecklist, syncDailyChecklist } from './ui/daily';
import { initVictoryModal } from './ui/victory';
import { initMuteButton, initNitroButton, sound } from './audio/sfx';
import { portal } from './sdk/portal';

const FIXED_DT = 1 / 60;
const MAX_FRAME_DT = 0.1;
const MAX_STEPS_PER_FRAME = 8;

let frameErrorCount = 0;
function reportFrameError(err: unknown): void {
  frameErrorCount += 1;
  // Log the first error in full, then only every 600th to avoid flooding the console
  if (frameErrorCount === 1 || frameErrorCount % 600 === 0) {
    console.error(`[frame] error #${frameErrorCount}`, err);
  }
}

function boot(): void {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  const hudRoot = document.getElementById('hud-root');
  if (!canvas || !hudRoot) {
    throw new Error('Missing #game-canvas or #hud-root in index.html');
  }

  const state = loadGameState();
  const input = new InputController(canvas);
  const truck = createTruck(600, 600);
  let zones = createWorldZones(state.unlockedZones);
  const pads = createPads();
  const drones = createDrones(state.helperDrones);
  const vfx = createVfxState();
  const renderer = createRenderer(canvas, truck.x, truck.y);

  const victoryModal = initVictoryModal(hudRoot, () => {
    performPrestige(state);
    zones = createWorldZones(state.unlockedZones);
    syncDroneCount(drones, 0);
    chained = [];
    truck.x = 600;
    truck.y = 600;
    truck.prevX = 600;
    truck.prevY = 600;
    truck.vx = 0;
    truck.vy = 0;
    lastTierIndex = 0;
    nitroCharge = 1;
    sound.playZoneUnlock();
    portal.happytime();
    spawnUpgradeBurst(vfx, truck.x, truck.y, '#facc15');
    pads.feedbacks.push({
      x: truck.x,
      y: truck.y - 44,
      text: `★ PRESTIGE ${state.prestigeLevel} STARTED!`,
      color: '#facc15',
      life: 2.0,
      maxLife: 2.0,
    });
    syncDailyChecklist(state);
  });

  initDailyChecklist(hudRoot);
  initMuteButton(hudRoot);
  const nitroBtn = initNitroButton(hudRoot, (active) => {
    input.setTouchBoost(active);
  });
  syncDailyChecklist(state);

  let hasStartedGameplay = false;
  let paused = document.hidden;

  const onFirstUserGesture = () => {
    sound.unlock();
    if (!hasStartedGameplay) {
      hasStartedGameplay = true;
      if (!paused) portal.gameplayStart();
    }
    window.removeEventListener('pointerdown', onFirstUserGesture);
    window.removeEventListener('keydown', onFirstUserGesture);
  };
  window.addEventListener('pointerdown', onFirstUserGesture, { passive: true });
  window.addEventListener('keydown', onFirstUserGesture, { passive: true });

  void portal.init();

  window.addEventListener('pagehide', () => {
    saveGameState(state);
    portal.gameplayStop();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      paused = true;
      accumulator = 0;
      input.reset();
      saveGameState(state);
      sound.suspendForBackground();
      portal.gameplayStop();
    } else {
      paused = false;
      lastTime = performance.now();
      accumulator = 0;
      sound.resumeFromBackground();
      if (hasStartedGameplay) {
        portal.gameplayStart();
      }
    }
  });

  let chained: WreckVehicle[] = [];
  let lastTime = performance.now();
  let accumulator = 0;
  let simTime = 0;
  let nitroCharge = 1;
  let wasBoosting = false;
  let nitroFlameTimer = 0;
  let lastTierIndex = getTruckTierInfo(state).tierIndex;

  function step(dt: number): void {
    simTime += dt;
    const tierInfo = getTruckTierInfo(state);
    truck.hitchOffset = tierInfo.current.hitchOffset;

    const bounds = {
      width: state.unlockedZones * ZONE_WIDTH,
      height: ZONE_HEIGHT,
    };

    const move = input.getMoveVector();
    const isMoving = Math.hypot(move.x, move.y) > 0.1;
    const wantsBoost = input.isBoostPressed() && isMoving && nitroCharge > 0.02;

    if (wantsBoost) {
      nitroCharge = Math.max(0, nitroCharge - NITRO_DRAIN_PER_SEC * dt);
      if (!wasBoosting) {
        sound.playNitroPulse();
      }
      nitroFlameTimer -= dt;
      if (nitroFlameTimer <= 0) {
        nitroFlameTimer = 0.04;
        spawnNitroFlame(vfx, truck.x, truck.y, truck.angle, tierInfo.current.bodyScale);
      }
    } else {
      nitroCharge = Math.min(1, nitroCharge + NITRO_PASSIVE_REFILL_PER_SEC * dt);
    }
    wasBoosting = wantsBoost;
    nitroBtn.update(nitroCharge, wantsBoost);

    const onHighway = isOnHighwayBoost(truck.x, truck.y, state.unlockedZones);
    const speedBoostMult = (wantsBoost ? NITRO_SPEED_MULT : 1) * (onHighway ? HIGHWAY_SPEED_MULT : 1);
    const dragReduction = wantsBoost ? NITRO_DRAG_REDUCTION : 1;

    const towedWeight = chained.reduce((sum, w) => sum + w.weight, 0);

    stepTruck(
      truck,
      move,
      dt,
      getTruckMaxSpeed(state),
      getTruckAccel(state),
      state.upgrades.engine - 1,
      towedWeight,
      bounds,
      speedBoostMult,
      dragReduction,
    );

    const magnetRadius = getMagnetRadius(state);
    updateZoneRespawns(
      zones,
      state,
      truck.x,
      truck.y,
      magnetRadius + truck.radius,
      dt,
      (goldenWreck) => {
        sound.playZoneUnlock();
        pads.feedbacks.push({
          x: truck.x,
          y: truck.y - 46,
          text: '★ GOLDEN WRECK SPOTTED! (5×)',
          color: '#facc15',
          life: 2.0,
          maxLife: 2.0,
        });
        spawnLockSparks(vfx, goldenWreck.x, goldenWreck.y);
      },
    );

    // Track active biome based on truck's horizontal position
    state.zoneIndex = Math.max(
      0,
      Math.min(Math.min(state.unlockedZones, ZONES.length) - 1, Math.floor(truck.x / ZONE_WIDTH)),
    );

    const prevChainedCount = chained.length;
    chained = collectWrecks(
      truck,
      zones.wrecks,
      magnetRadius,
      getMaxTowCapacity(state),
    );
    if (chained.length > prevChainedCount) {
      sound.playLock();
      for (let i = prevChainedCount; i < chained.length; i++) {
        spawnLockSparks(vfx, chained[i].x, chained[i].y);
      }
    }
    recordHaulSize(state, chained.length);
    stepChain(truck, chained, dt, simTime);

    checkCrateSmashes(zones, truck, chained, state, (crate, payout) => {
      spawnCrateSmash(vfx, crate.x, crate.y, crate.color);
      sound.playCrateSmash();
      triggerShake(renderer, 2.5, 0.08);
      pads.feedbacks.push({
        x: crate.x,
        y: crate.y - 12,
        text: `+$${payout}`,
        color: '#fde047',
        life: 0.75,
        maxLife: 0.75,
      });
    });

    updateVfx(vfx, truck.x, truck.y, truck.vx, truck.vy, truck.angle, tierInfo.current.bodyScale, dt);

    updateDrones(drones, zones, pads, state, dt, (dx, dy, payout, wreckColor) => {
      spawnCrushBurst(vfx, dx, dy, [wreckColor], 1);
      pads.feedbacks.push({
        x: dx,
        y: dy - 28,
        text: `+$${payout} (DRONE)`,
        color: '#22d3ee',
        life: 0.8,
        maxLife: 0.8,
      });
    });

    updatePads(
      pads,
      truck,
      chained,
      zones,
      state,
      dt,
      (_payout, count, unlockedBiome, wreckColors, dropX, dropY) => {
        nitroCharge = Math.min(1, nitroCharge + count * NITRO_CRUSH_REFILL);
        spawnCrushBurst(vfx, dropX, dropY, wreckColors, count);
        const updatedTier = getTruckTierInfo(state);
        if (updatedTier.tierIndex > lastTierIndex) {
          lastTierIndex = updatedTier.tierIndex;
          spawnUpgradeBurst(vfx, truck.x, truck.y, updatedTier.current.color);
          pads.feedbacks.push({
            x: truck.x,
            y: truck.y - 44,
            text: `NEW TRUCK: ${updatedTier.current.name.toUpperCase()}!`,
            color: updatedTier.current.color,
            life: 1.8,
            maxLife: 1.8,
          });
          portal.happytime();
        } else if (unlockedBiome) {
          portal.happytime();
        }
        triggerShake(renderer, unlockedBiome ? 10 : Math.min(9, 5 + count), unlockedBiome ? 0.32 : 0.22);
      },
      (pad) => {
        spawnUpgradeBurst(vfx, pad.x, pad.y, pad.accentColor);
        triggerShake(renderer, 3.5, 0.12);
      },
      (completedJustNow) => {
        if (completedJustNow) {
          spawnUpgradeBurst(vfx, pads.megaProjectPad.x, pads.megaProjectPad.y, '#facc15');
          triggerShake(renderer, 11, 0.4);
          portal.happytime();
        }
        input.reset();
        victoryModal.show(state);
      },
      (newCount) => {
        syncDroneCount(drones, newCount);
        spawnUpgradeBurst(vfx, pads.dronePad.x, pads.dronePad.y, '#22d3ee');
        triggerShake(renderer, 4, 0.14);
      },
    );

    syncDailyChecklist(state);
  }

  function frame(now: number): void {
    // Schedule the next frame first so a single exception can never stop the loop.
    requestAnimationFrame(frame);

    if (paused) {
      lastTime = now;
      return;
    }

    const frameDt = Math.min(Math.max(0, (now - lastTime) / 1000), MAX_FRAME_DT);
    lastTime = now;
    accumulator += frameDt;

    try {
      let steps = 0;
      while (accumulator >= FIXED_DT && steps < MAX_STEPS_PER_FRAME) {
        step(FIXED_DT);
        accumulator -= FIXED_DT;
        steps += 1;
      }
      if (steps >= MAX_STEPS_PER_FRAME) accumulator = 0; // drop backlog instead of spiralling

      renderWorld(
        renderer,
        truck,
        chained,
        zones,
        pads,
        drones,
        vfx,
        state,
        input.getJoystickVisual(),
        frameDt,
        accumulator / FIXED_DT,
      );
    } catch (err) {
      reportFrameError(err);
    }
  }

  requestAnimationFrame(frame);
}

boot();
