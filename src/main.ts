import { createInputState, initInput } from './input';
import { createGameState, loadGameState, saveGameState } from './state';
import { createTruck, updateTruck } from './physics/truck';
import { createTowChain, updateTowChain } from './physics/chain';
import { createWorldZones } from './world/zones';
import { createPads, updatePads } from './world/pads';
import { createRenderer, renderWorld } from './world/renderer';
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
  const input = createInputState();
  const truck = createTruck();
  const chain = createTowChain();
  const zones = createWorldZones();
  const pads = createPads();
  const renderer = createRenderer(canvas);
  const daily = initDailyTasks(hudRoot);

  initInput(canvas, input);
  initHud(hudRoot);
  initAudio();
  portal.init();
  portal.gameplayStart();

  let lastTime = performance.now();
  let accumulator = 0;
  let saveTimer = 0;

  function step(dt: number): void {
    updateTruck(truck, input, state, chain, dt);
    updateTowChain(chain, truck, zones, state, dt);
    updatePads(pads, truck, chain, state, daily, dt);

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

    renderWorld(renderer, truck, chain, zones, pads, state, frameDt);
    updateHud(state, zones);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

boot();
