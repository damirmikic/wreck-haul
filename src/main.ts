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
  getMaxHazardLives,
  getMaxTowCapacity,
  getPlayerStunDuration,
  getTruckAccel,
  getTruckMaxSpeed,
  getTruckTierInfo,
  getWinchDragMultiplier,
  loadGameState,
  performPrestige,
  recordHaulSize,
  saveGameState,
} from './state';
import { createTruck, stepTruck } from './physics/truck';
import {
  checkSelfChainCollision,
  collectWrecks,
  scatterChainedWrecks,
  stepChain,
  type WreckVehicle,
} from './physics/chain';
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
import { createRivalBots, getBotClaimedWreckIds, updateRivalBots } from './world/bots';
import { createRenderer, renderWorld, triggerShake } from './world/renderer';
import {
  createVfxState,
  spawnBumperScrape,
  spawnCrateSmash,
  spawnCrushBurst,
  spawnLockSparks,
  spawnNitroFlame,
  spawnRamCollision,
  spawnUpgradeBurst,
  updateVfx,
} from './world/vfx';
import { initDailyChecklist, syncDailyChecklist } from './ui/daily';
import { initAddonsShop } from './ui/addons';
import { initHazardUi } from './ui/hazard';
import { initTitleOverlay } from './ui/title';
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
  let bots = createRivalBots(state.unlockedZones);
  const vfx = createVfxState();
  const renderer = createRenderer(canvas, truck.x, truck.y);

  let hasStartedGameplay = false;
  let paused = document.hidden;

  let victoryModal!: ReturnType<typeof initVictoryModal>;
  let hazardUi!: ReturnType<typeof initHazardUi>;
  let addonsShop!: ReturnType<typeof initAddonsShop>;
  let titleOverlay!: ReturnType<typeof initTitleOverlay>;

  const isAnyModalOpen = () =>
    (titleOverlay?.isOpen() ?? false) ||
    (victoryModal?.isOpen() ?? false) ||
    (hazardUi?.isModalOpen() ?? false) ||
    (addonsShop?.isOpen() ?? false);

  const syncPortalGameplay = () => {
    if (!hasStartedGameplay || paused || isAnyModalOpen()) {
      portal.gameplayStop();
    } else {
      portal.gameplayStart();
    }
  };

  victoryModal = initVictoryModal(
    hudRoot,
    () => {
      performPrestige(state);
      zones = createWorldZones(state.unlockedZones);
      syncDroneCount(drones, 0);
      bots = createRivalBots(state.unlockedZones);
      chained = [];
      truck.x = 600;
      truck.y = 600;
      truck.prevX = 600;
      truck.prevY = 600;
      truck.vx = 0;
      truck.vy = 0;
      lastTierIndex = 0;
      hazardLives = getMaxHazardLives(state);
      hazardUi.update(state.chainHazardMode, hazardLives, getMaxHazardLives(state));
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
    },
    (open) => {
      if (open) input.reset();
      syncPortalGameplay();
    },
  );

  initDailyChecklist(hudRoot);
  initMuteButton(hudRoot);
  let hazardLives = getMaxHazardLives(state);
  let crashInvulnSec = 0;
  let playerStunSec = 0;

  hazardUi = initHazardUi(
    hudRoot,
    state,
    (enabled) => {
      const maxL = getMaxHazardLives(state);
      hazardLives = maxL;
      crashInvulnSec = 0.8;
      hazardUi.update(enabled, hazardLives, maxL);
      pads.feedbacks.push({
        x: truck.x,
        y: truck.y - 42,
        text: enabled ? '💀 CHAIN CRASH ON (+25% CASH)' : '🛡 CHAIN SAFE MODE',
        color: enabled ? '#f87171' : '#94a3b8',
        life: 1.4,
        maxLife: 1.4,
      });
    },
    () => {
      const maxL = getMaxHazardLives(state);
      hazardLives = maxL;
      crashInvulnSec = 1.6;
      truck.x = 600;
      truck.y = 600;
      truck.prevX = 600;
      truck.prevY = 600;
      truck.vx = 0;
      truck.vy = 0;
      hazardUi.update(state.chainHazardMode, hazardLives, maxL);
    },
    (open) => {
      if (open) input.reset();
      syncPortalGameplay();
    },
  );
  hazardUi.update(state.chainHazardMode, hazardLives, getMaxHazardLives(state));

  addonsShop = initAddonsShop(
    hudRoot,
    state,
    (key, newLevel) => {
      if (key === 'armor') {
        hazardLives = Math.min(getMaxHazardLives(state), hazardLives + 1);
        hazardUi.update(state.chainHazardMode, hazardLives, getMaxHazardLives(state));
      }
      spawnUpgradeBurst(vfx, truck.x, truck.y, '#fde047');
      triggerShake(renderer, 4.5, 0.16);
      pads.feedbacks.push({
        x: truck.x,
        y: truck.y - 44,
        text: `INSTALLED ${key.toUpperCase()} LV.${newLevel}!`,
        color: '#fde047',
        life: 1.35,
        maxLife: 1.35,
      });
    },
    (open) => {
      if (open) input.reset();
      syncPortalGameplay();
    },
  );
  addonsShop.updateButton(state);

  const nitroBtn = initNitroButton(hudRoot, (active) => {
    input.setTouchBoost(active);
  });
  syncDailyChecklist(state);

  titleOverlay = initTitleOverlay(hudRoot, state, () => {
    sound.unlock();
    hasStartedGameplay = true;
    lastTime = performance.now();
    accumulator = 0;
    syncPortalGameplay();
  });

  window.addEventListener('resize', () => {
    hazardUi.update(state.chainHazardMode, hazardLives, getMaxHazardLives(state));
  });

  // Keyboard shortcuts: G toggles Garage Addons, Escape closes it
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.code === 'KeyG') {
      if (titleOverlay.isOpen() || victoryModal.isOpen() || hazardUi.isModalOpen()) return;
      e.preventDefault();
      addonsShop.toggle();
    } else if (e.code === 'Escape' && addonsShop.isOpen()) {
      e.preventDefault();
      addonsShop.close();
    }
  });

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
      syncPortalGameplay();
    } else {
      paused = false;
      lastTime = performance.now();
      accumulator = 0;
      sound.resumeFromBackground();
      syncPortalGameplay();
    }
  });

  let chained: WreckVehicle[] = [];
  let lastTime = performance.now();
  let accumulator = 0;
  let simTime = 0;
  let nitroCharge = 1;
  let wasBoosting = false;
  let nitroFlameTimer = 0;
  let hitStopSec = 0;
  let bumpSfxCooldown = 0;
  let lastTierIndex = getTruckTierInfo(state).tierIndex;

  function step(dt: number): void {
    if (hitStopSec > 0) {
      hitStopSec = Math.max(0, hitStopSec - dt);
      return;
    }
    if (bumpSfxCooldown > 0) {
      bumpSfxCooldown = Math.max(0, bumpSfxCooldown - dt);
    }
    simTime += dt;
    const tierInfo = getTruckTierInfo(state);
    truck.hitchOffset = tierInfo.current.hitchOffset;

    const bounds = {
      width: state.unlockedZones * ZONE_WIDTH,
      height: ZONE_HEIGHT,
    };

    if (playerStunSec > 0) {
      playerStunSec = Math.max(0, playerStunSec - dt);
    }

    const rawMove = input.getMoveVector();
    const move = playerStunSec > 0 ? { x: 0, y: 0 } : rawMove;
    const isMoving = Math.hypot(move.x, move.y) > 0.1;
    const wantsBoost = playerStunSec <= 0 && input.isBoostPressed() && isMoving && nitroCharge > 0.02;

    const turboLvl = state.addons.turbo;
    const nitroDrain = NITRO_DRAIN_PER_SEC * Math.max(0.45, 1 - turboLvl * 0.15);
    const nitroRefill = NITRO_PASSIVE_REFILL_PER_SEC * (1 + turboLvl * 0.35);

    if (wantsBoost) {
      nitroCharge = Math.max(0, nitroCharge - nitroDrain * dt);
      if (!wasBoosting) {
        sound.playNitroPulse();
      }
      nitroFlameTimer -= dt;
      if (nitroFlameTimer <= 0) {
        nitroFlameTimer = 0.04;
        spawnNitroFlame(vfx, truck.x, truck.y, truck.angle, tierInfo.current.bodyScale);
      }
    } else {
      nitroCharge = Math.min(1, nitroCharge + nitroRefill * dt);
    }
    wasBoosting = wantsBoost;
    nitroBtn.update(nitroCharge, wantsBoost);

    const onHighway = isOnHighwayBoost(truck.x, truck.y, state.unlockedZones);
    const speedBoostMult = (wantsBoost ? NITRO_SPEED_MULT : 1) * (onHighway ? HIGHWAY_SPEED_MULT : 1);
    const dragReduction = (wantsBoost ? NITRO_DRAG_REDUCTION : 1) * getWinchDragMultiplier(state);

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

    const botClaimedIds = getBotClaimedWreckIds(bots);
    const prevChainedCount = chained.length;
    chained = collectWrecks(
      truck,
      zones.wrecks,
      magnetRadius,
      getMaxTowCapacity(state),
      botClaimedIds,
    );
    if (chained.length > prevChainedCount) {
      sound.playLock();
      for (let i = prevChainedCount; i < chained.length; i++) {
        spawnLockSparks(vfx, chained[i].x, chained[i].y);
      }
    }
    recordHaulSize(state, chained.length);
    stepChain(truck, chained, dt, simTime);

    // Optional Chain Crash / Self-Collision Hazard Mode
    if (crashInvulnSec > 0) {
      crashInvulnSec = Math.max(0, crashInvulnSec - dt);
    }
    if (
      state.chainHazardMode &&
      crashInvulnSec <= 0 &&
      !hazardUi.isModalOpen() &&
      checkSelfChainCollision(truck, chained)
    ) {
      hazardLives = Math.max(0, hazardLives - 1);
      crashInvulnSec = 1.6;
      const wreckColors = chained.map((w) => w.color);
      scatterChainedWrecks(truck, chained);
      truck.vx *= -0.35;
      truck.vy *= -0.35;
      sound.playCrash();
      spawnCrushBurst(vfx, truck.x, truck.y, wreckColors, 2);
      triggerShake(renderer, 9, 0.3);
      hazardUi.update(state.chainHazardMode, hazardLives, getMaxHazardLives(state));

      if (hazardLives <= 0) {
        const repairFee = Math.round(state.cash * 0.15);
        state.cash = Math.max(0, state.cash - repairFee);
        saveGameState(state);
        input.reset();
        hazardUi.showWreckedModal(repairFee, getMaxHazardLives(state));
      } else {
        pads.feedbacks.push({
          x: truck.x,
          y: truck.y - 36,
          text: `CHAIN CRASH! -1 ❤️ (${hazardLives} LEFT)`,
          color: '#f87171',
          life: 1.35,
          maxLife: 1.35,
        });
      }
    }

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

    const droneClaimedIds = new Set<number>();
    for (const d of drones) {
      if (d.carryingWreckId !== null) droneClaimedIds.add(d.carryingWreckId);
    }

    updateDrones(
      drones,
      zones,
      pads,
      state,
      dt,
      (dx, dy, payout, wreckColor) => {
        spawnCrushBurst(vfx, dx, dy, [wreckColor], 1);
        pads.feedbacks.push({
          x: dx,
          y: dy - 28,
          text: `+$${payout} (DRONE)`,
          color: '#22d3ee',
          life: 0.8,
          maxLife: 0.8,
        });
      },
      botClaimedIds,
    );

    updateRivalBots(
      bots,
      truck,
      chained,
      zones,
      pads,
      state,
      droneClaimedIds,
      wantsBoost,
      crashInvulnSec,
      dt,
      (bot, cx, cy, count, colors) => {
        spawnCrushBurst(vfx, cx, cy, colors, count);
        pads.feedbacks.push({
          x: cx,
          y: cy - 32,
          text: `${bot.name} CRUSHED ${count}!`,
          color: bot.color,
          life: 1.0,
          maxLife: 1.0,
        });
      },
      (bot, droppedCount, hitX, hitY) => {
        hitStopSec = 0.045;
        sound.playRamImpact(true);
        spawnRamCollision(vfx, hitX, hitY, true, bot.color);
        triggerShake(renderer, 9, 0.28);
        pads.feedbacks.push({
          x: hitX,
          y: hitY - 26,
          text:
            droppedCount > 0
              ? `💥 SMASHED ${bot.name}! STOLE ${droppedCount}!`
              : `💥 SMASHED ${bot.name}!`,
          color: '#fde047',
          life: 1.35,
          maxLife: 1.35,
        });
      },
      (bot, hitX, hitY) => {
        hitStopSec = 0.045;
        playerStunSec = getPlayerStunDuration(state);
        crashInvulnSec = playerStunSec + 1.1;
        // Heavy-Duty Winch protects towed chain when stunned (Lv0: drop 2, Lv1-2: drop 1, Lv3: drop 0!)
        const maxDrop = state.addons.winch >= 3 ? 0 : state.addons.winch >= 1 ? 1 : 2;
        let dropped = 0;
        while (chained.length > 0 && dropped < maxDrop) {
          const tail = chained.pop()!;
          tail.chained = false;
          tail.x += (Math.random() - 0.5) * 44;
          tail.y += (Math.random() - 0.5) * 44;
          tail.prevX = tail.x;
          tail.prevY = tail.y;
          dropped += 1;
        }
        sound.playRamImpact(false);
        spawnRamCollision(vfx, hitX, hitY, false, bot.color);
        triggerShake(renderer, 10, 0.32);
        pads.feedbacks.push({
          x: hitX,
          y: hitY - 26,
          text:
            dropped > 0
              ? `💥 STUNNED BY ${bot.name}! LOST ${dropped}!`
              : `💥 STUNNED BY ${bot.name}!`,
          color: '#f87171',
          life: 1.45,
          maxLife: 1.45,
        });
      },
      (hitX, hitY) => {
        if (bumpSfxCooldown <= 0) {
          bumpSfxCooldown = 0.22;
          spawnBumperScrape(vfx, hitX, hitY);
          sound.playCrateSmash();
          triggerShake(renderer, 3, 0.09);
        }
      },
      (bot, stolenWreck) => {
        sound.playCrash();
        spawnBumperScrape(vfx, stolenWreck.x, stolenWreck.y);
        triggerShake(renderer, 5, 0.16);
        pads.feedbacks.push({
          x: stolenWreck.x,
          y: stolenWreck.y - 22,
          text: stolenWreck.golden
            ? `⚠ ${bot.name} STOLE GOLDEN WRECK!`
            : `⚠ ${bot.name} SNATCHED YOUR TAIL!`,
          color: '#f87171',
          life: 1.4,
          maxLife: 1.4,
        });
      },
    );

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
    addonsShop.updateButton(state);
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

    try {
      if (!isAnyModalOpen()) {
        accumulator += frameDt;
        let steps = 0;
        while (accumulator >= FIXED_DT && steps < MAX_STEPS_PER_FRAME) {
          step(FIXED_DT);
          accumulator -= FIXED_DT;
          steps += 1;
        }
        if (steps >= MAX_STEPS_PER_FRAME) accumulator = 0; // drop backlog instead of spiralling
      }

      renderWorld(
        renderer,
        truck,
        chained,
        zones,
        pads,
        drones,
        bots,
        vfx,
        state,
        input.getJoystickVisual(),
        frameDt,
        isAnyModalOpen() ? 1 : accumulator / FIXED_DT,
        crashInvulnSec,
        playerStunSec,
      );
    } catch (err) {
      reportFrameError(err);
    }
  }

  requestAnimationFrame(frame);
}

boot();
