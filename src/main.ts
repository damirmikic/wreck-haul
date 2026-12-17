import { InputController } from './input';
import {
  createGameState,
  getMagnetRadius,
  getMaxTowCapacity,
  loadGameState,
  saveGameState,
} from './state';
import { createTruck, stepTruck } from './physics/truck';
import { collectWrecks, stepChain, type WreckVehicle } from './physics/chain';
import { createWorldZones, ZONE_HEIGHT, ZONE_WIDTH } from './world/zones';
import { createPads, updatePads } from './world/pads';
import { createRenderer, renderWorld, triggerShake } from './world/renderer';
import { initHud, updateHud } from './ui/hud';
import { initDailyTasks } from './ui/daily';
import { initAudio } from './audio/sfx';
import { portal } from './sdk/portal';

const FIXED_DT = 1 / 60;
const MAX_FRAME_DT = 0.1;

function boot(): void {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  const hudRoot = document.getElementById('hud-root');
  if (!canvas || !hudRoot) {
    throw new Error('Missing #game-canvas or #hud-root in index.html');
  }

  const state = loadGameState() ?? createGameState();
  const input = new InputController(canvas);
  const truck = createTruck(600, 600);
  const zones = createWorldZones();
  const pads = createPads();
  const renderer = createRenderer(canvas, truck.x, truck.y);
  const daily = initDailyTasks(hudRoot);

  initHud(hudRoot);
  initAudio();
  portal.init();
  portal.gameplayStart();

  let chained: WreckVehicle[] = [];
  let lastTime = performance.now();
  let accumulator = 0;
  let saveTimer = 0;

  function step(dt: number): void {
    const bounds = {
      width: (state.unlockedZoneIndex + 1) * ZONE_WIDTH,
      height: ZONE_HEIGHT,
    };

    stepTruck(
      truck,
      input.getMoveVector(),
      dt,
      state.upgrades.engine - 1,
      chained.length,
      bounds,
    );

    chained = collectWrecks(
      truck,
      zones.wrecks,
      getMagnetRadius(state),
      getMaxTowCapacity(state),
    );
    stepChain(truck, chained, dt);

    updatePads(pads, truck, chained, state, daily, dt, () => {
      triggerShake(renderer, 6, 0.2);
    });

    saveTimer += dt;
    if (saveTimer >= 2) {
      saveTimer = 0;
      saveGameState(state);
    }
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
    updateHud(state, zones);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

boot();
