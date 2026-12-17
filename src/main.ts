import { InputController } from './input';
import {
  getMagnetRadius,
  getMaxTowCapacity,
  getTruckAccel,
  getTruckMaxSpeed,
  getTruckTierInfo,
  loadGameState,
  recordHaulSize,
  saveGameState,
} from './state';
import { createTruck, stepTruck } from './physics/truck';
import { collectWrecks, stepChain, type WreckVehicle } from './physics/chain';
import {
  createWorldZones,
  updateZoneRespawns,
  ZONE_HEIGHT,
  ZONE_WIDTH,
  ZONES,
} from './world/zones';
import { createPads, updatePads } from './world/pads';
import { createRenderer, renderWorld, triggerShake } from './world/renderer';
import {
  createVfxState,
  spawnCrushBurst,
  spawnLockSparks,
  spawnUpgradeBurst,
  updateVfx,
} from './world/vfx';
import { initDailyChecklist, syncDailyChecklist } from './ui/daily';
import { initMuteButton, sound } from './audio/sfx';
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
  const zones = createWorldZones(state.unlockedZones);
  const pads = createPads();
  const vfx = createVfxState();
  const renderer = createRenderer(canvas, truck.x, truck.y);

  initDailyChecklist(hudRoot);
  initMuteButton(hudRoot);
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
  let lastTierIndex = getTruckTierInfo(state).tierIndex;

  function step(dt: number): void {
    simTime += dt;
    const tierInfo = getTruckTierInfo(state);
    truck.hitchOffset = tierInfo.current.hitchOffset;

    const bounds = {
      width: state.unlockedZones * ZONE_WIDTH,
      height: ZONE_HEIGHT,
    };

    const towedWeight = chained.reduce((sum, w) => sum + w.weight, 0);

    stepTruck(
      truck,
      input.getMoveVector(),
      dt,
      getTruckMaxSpeed(state),
      getTruckAccel(state),
      state.upgrades.engine - 1,
      towedWeight,
      bounds,
    );

    const magnetRadius = getMagnetRadius(state);
    updateZoneRespawns(zones, truck.x, truck.y, magnetRadius + truck.radius, dt);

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

    updateVfx(vfx, truck.x, truck.y, truck.vx, truck.vy, truck.angle, tierInfo.current.bodyScale, dt);

    updatePads(
      pads,
      truck,
      chained,
      zones,
      state,
      dt,
      (_payout, count, unlockedBiome, wreckColors) => {
        spawnCrushBurst(
          vfx,
          pads.crusher.x + pads.crusher.width / 2,
          pads.crusher.y + pads.crusher.height / 2,
          wreckColors,
          count,
        );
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
        triggerShake(renderer, unlockedBiome ? 10 : 6, unlockedBiome ? 0.32 : 0.2);
      },
      (pad) => {
        spawnUpgradeBurst(vfx, pad.x, pad.y, pad.accentColor);
        triggerShake(renderer, 3.5, 0.12);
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
