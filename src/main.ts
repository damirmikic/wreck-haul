import { InputController } from './input';
import {
  getMagnetRadius,
  getMaxTowCapacity,
  loadGameState,
  recordHaulSize,
  saveGameState,
} from './state';
import { createTruck, stepTruck } from './physics/truck';
import { collectWrecks, stepChain, type WreckVehicle } from './physics/chain';
import { createWorldZones, ZONE_HEIGHT, ZONE_WIDTH, ZONES } from './world/zones';
import { createPads, updatePads } from './world/pads';
import { createRenderer, renderWorld, triggerShake } from './world/renderer';
import { initDailyChecklist, syncDailyChecklist } from './ui/daily';
import { initMuteButton, sound } from './audio/sfx';
import { portal } from './sdk/portal';

const FIXED_DT = 1 / 60;
const MAX_FRAME_DT = 0.1;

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
  const renderer = createRenderer(canvas, truck.x, truck.y);

  initDailyChecklist(hudRoot);
  initMuteButton(hudRoot);
  syncDailyChecklist(state);

  const unlockAudioOnce = () => {
    sound.unlock();
    window.removeEventListener('pointerdown', unlockAudioOnce);
    window.removeEventListener('keydown', unlockAudioOnce);
  };
  window.addEventListener('pointerdown', unlockAudioOnce, { passive: true });
  window.addEventListener('keydown', unlockAudioOnce, { passive: true });

  portal.init();
  portal.gameplayStart();

  window.addEventListener('pagehide', () => {
    saveGameState(state);
  });

  let chained: WreckVehicle[] = [];
  let lastTime = performance.now();
  let accumulator = 0;

  function step(dt: number): void {
    const bounds = {
      width: state.unlockedZones * ZONE_WIDTH,
      height: ZONE_HEIGHT,
    };

    const towedWeight = chained.reduce((sum, w) => sum + w.weight, 0);

    stepTruck(
      truck,
      input.getMoveVector(),
      dt,
      state.upgrades.engine - 1,
      towedWeight,
      bounds,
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
      getMagnetRadius(state),
      getMaxTowCapacity(state),
    );
    if (chained.length > prevChainedCount) {
      sound.playLock();
    }
    recordHaulSize(state, chained.length);
    stepChain(truck, chained, dt);

    updatePads(
      pads,
      truck,
      chained,
      zones,
      state,
      dt,
      (_payout, _count, unlockedBiome) => {
        triggerShake(renderer, unlockedBiome ? 10 : 6, unlockedBiome ? 0.32 : 0.2);
      },
      () => {
        triggerShake(renderer, 3.5, 0.12);
      },
    );

    syncDailyChecklist(state);
  }

  function frame(now: number): void {
    const frameDt = Math.min((now - lastTime) / 1000, MAX_FRAME_DT);
    lastTime = now;
    accumulator += frameDt;

    while (accumulator >= FIXED_DT) {
      step(FIXED_DT);
      accumulator -= FIXED_DT;
    }

    renderWorld(
      renderer,
      truck,
      chained,
      zones,
      pads,
      state,
      input.getJoystickVisual(),
      frameDt,
    );
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

boot();
