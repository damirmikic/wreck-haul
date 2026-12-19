import { ZONE_HEIGHT, ZONE_WIDTH } from '../config';
import type { TruckState } from '../physics/truck';
import type { WreckVehicle } from '../physics/chain';
import type { GameState } from '../state';
import { getRamPowerMultiplier, getRivalStunDuration } from '../state';
import type { WorldPads } from './pads';
import type { WorldZones } from './zones';
import { queueZoneRespawn } from './zones';

export interface RivalBot {
  id: number;
  name: string;
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  maxCapacity: number;
  chainedIds: number[];
  stunSec: number;
  stealCooldownSec: number;
  huntingPlayer: boolean;
  score: number;
}

const RIVAL_PROFILES = [
  { name: 'RUSTY RICK', color: '#ef4444' },
  { name: 'IRON VEX', color: '#84cc16' },
  { name: 'SCRAP KING', color: '#c084fc' },
] as const;

export function getTargetBotCount(unlockedZones: number): number {
  if (unlockedZones >= 3) return 3;
  if (unlockedZones >= 2) return 2;
  return 1;
}

export function createRivalBots(unlockedZones: number): RivalBot[] {
  const bots: RivalBot[] = [];
  syncRivalBotCount(bots, unlockedZones);
  return bots;
}

export function syncRivalBotCount(bots: RivalBot[], unlockedZones: number): void {
  const target = getTargetBotCount(unlockedZones);
  while (bots.length < target) {
    const idx = bots.length;
    const profile = RIVAL_PROFILES[idx % RIVAL_PROFILES.length];
    const spawnZone = Math.min(unlockedZones - 1, idx);
    bots.push({
      id: idx + 1,
      name: profile.name,
      color: profile.color,
      x: spawnZone * ZONE_WIDTH + 920,
      y: 260 + idx * 240,
      vx: 0,
      vy: 0,
      angle: Math.PI,
      radius: 21,
      maxCapacity: 3 + idx,
      chainedIds: [],
      stunSec: 0,
      stealCooldownSec: 0,
      huntingPlayer: false,
      score: 0,
    });
  }
  if (bots.length > target) {
    bots.length = target;
  }
}

export function getBotClaimedWreckIds(bots: RivalBot[]): Set<number> {
  const set = new Set<number>();
  for (const bot of bots) {
    for (const id of bot.chainedIds) set.add(id);
  }
  return set;
}

function getNearestDrop(
  x: number,
  y: number,
  pads: WorldPads,
  unlockedZones: number,
): { x: number; y: number } {
  const main = {
    x: pads.crusher.x + pads.crusher.width / 2,
    y: pads.crusher.y + pads.crusher.height / 2,
  };
  if (unlockedZones < 3) return main;
  const chute = {
    x: pads.forwardChute.x + pads.forwardChute.width / 2,
    y: pads.forwardChute.y + pads.forwardChute.height / 2,
  };
  return Math.hypot(chute.x - x, chute.y - y) < Math.hypot(main.x - x, main.y - y) ? chute : main;
}

export function updateRivalBots(
  bots: RivalBot[],
  truck: TruckState,
  playerChained: WreckVehicle[],
  zones: WorldZones,
  pads: WorldPads,
  state: GameState,
  droneClaimedIds: Set<number>,
  playerBoosting: boolean,
  playerInvulnSec: number,
  dt: number,
  onBotCrush: (bot: RivalBot, x: number, y: number, count: number, colors: string[]) => void,
  onBotStunned: (bot: RivalBot, droppedCount: number, hitX: number, hitY: number) => void,
  onPlayerStunned: (bot: RivalBot, hitX: number, hitY: number) => void,
  onBumperBump?: (hitX: number, hitY: number) => void,
  onLoadStolen?: (bot: RivalBot, wreck: WreckVehicle) => void,
): void {
  syncRivalBotCount(bots, state.unlockedZones);
  const worldW = state.unlockedZones * ZONE_WIDTH;
  const allBotClaimed = getBotClaimedWreckIds(bots);
  const playerHasGolden = playerChained.some((w) => w.golden);

  for (const bot of bots) {
    bot.huntingPlayer = false;
    if (bot.stealCooldownSec > 0) {
      bot.stealCooldownSec = Math.max(0, bot.stealCooldownSec - dt);
    }

    // Prune any wrecks that no longer exist or were grabbed by the player
    bot.chainedIds = bot.chainedIds.filter((id) => {
      const w = zones.wrecks.find((wr) => wr.id === id);
      return w !== undefined && !w.chained;
    });

    if (bot.stunSec > 0) {
      bot.stunSec = Math.max(0, bot.stunSec - dt);
      bot.vx *= Math.exp(-6 * dt);
      bot.vy *= Math.exp(-6 * dt);
      bot.x += bot.vx * dt;
      bot.y += bot.vy * dt;
      continue;
    }

    // Check if bot snatches the player's tail wreck right off their chain!
    if (
      bot.stealCooldownSec <= 0 &&
      playerInvulnSec <= 0 &&
      state.addons.winch < 3 &&
      playerChained.length > 0 &&
      bot.chainedIds.length < bot.maxCapacity
    ) {
      const tail = playerChained[playerChained.length - 1];
      const tailDist = Math.hypot(tail.x - bot.x, tail.y - bot.y);
      if (tailDist <= bot.radius + Math.max(tail.width, tail.height) * 0.55 + 10) {
        playerChained.pop();
        tail.chained = false;
        bot.chainedIds.push(tail.id);
        allBotClaimed.add(tail.id);
        bot.stealCooldownSec = 2.4;
        onLoadStolen?.(bot, tail);
      }
    }

    // Two-way Ram Collision: faster / Nitro + Spiked Bullbar truck wins and stuns the other!
    const distToPlayer = Math.hypot(truck.x - bot.x, truck.y - bot.y);
    const minDist = truck.radius + bot.radius + 4;
    if (distToPlayer < minDist) {
      const hitX = (truck.x + bot.x) * 0.5;
      const hitY = (truck.y + bot.y) * 0.5;
      const playerSpeed = Math.hypot(truck.vx, truck.vy);
      const botSpeed = Math.hypot(bot.vx, bot.vy);
      const playerPower = playerSpeed * getRamPowerMultiplier(state, playerBoosting);

      if (playerPower >= botSpeed && playerSpeed > 95) {
        const dropped = bot.chainedIds.length;
        // Scatter dropped wrecks slightly so player can magnet-steal them immediately
        for (const id of bot.chainedIds) {
          const w = zones.wrecks.find((wr) => wr.id === id);
          if (w) {
            allBotClaimed.delete(id);
            w.vx = (Math.random() - 0.5) * 90;
            w.vy = (Math.random() - 0.5) * 90;
          }
        }
        bot.chainedIds = [];
        bot.stunSec = getRivalStunDuration(state);
        const pushAngle = Math.atan2(bot.y - truck.y, bot.x - truck.x);
        bot.vx = Math.cos(pushAngle) * 260;
        bot.vy = Math.sin(pushAngle) * 260;
        onBotStunned(bot, dropped, hitX, hitY);
        continue;
      } else if (playerInvulnSec <= 0 && botSpeed > 85) {
        // Rival bot rams and stuns the player!
        const knockAngle = Math.atan2(truck.y - bot.y, truck.x - bot.x);
        truck.vx = Math.cos(knockAngle) * 250;
        truck.vy = Math.sin(knockAngle) * 250;
        bot.vx = -Math.cos(knockAngle) * 95;
        bot.vy = -Math.sin(knockAngle) * 95;
        onPlayerStunned(bot, hitX, hitY);
        continue;
      } else {
        // Low-speed fender-bender: elastic separation + bumper sparks so trucks never ghost through each other
        const sepAngle = Math.atan2(bot.y - truck.y, bot.x - truck.x);
        const overlap = minDist - distToPlayer;
        bot.x += Math.cos(sepAngle) * overlap * 0.6;
        bot.y += Math.sin(sepAngle) * overlap * 0.6;
        truck.x -= Math.cos(sepAngle) * overlap * 0.4;
        truck.y -= Math.sin(sepAngle) * overlap * 0.4;
        bot.vx += Math.cos(sepAngle) * 85;
        bot.vy += Math.sin(sepAngle) * 85;
        truck.vx -= Math.cos(sepAngle) * 65;
        truck.vy -= Math.sin(sepAngle) * 65;
        onBumperBump?.(hitX, hitY);
      }
    }

    // Decide AI target: deliver when full (or carrying a golden wreck), else seek nearest wreck
    const carriedWrecks = bot.chainedIds
      .map((id) => zones.wrecks.find((w) => w.id === id))
      .filter((w): w is WreckVehicle => w !== undefined);
    const hasGolden = carriedWrecks.some((w) => w.golden);
    const shouldDeliver = carriedWrecks.length >= bot.maxCapacity || hasGolden;

    let targetX = bot.x;
    let targetY = bot.y;
    let hasTarget = false;

    if (shouldDeliver) {
      const drop = getNearestDrop(bot.x, bot.y, pads, state.unlockedZones);
      targetX = drop.x;
      targetY = drop.y;
      hasTarget = true;

      if (Math.hypot(drop.x - bot.x, drop.y - bot.y) <= 44) {
        // Rival bot delivers & crushes its haul!
        const colors = carriedWrecks.map((w) => w.color);
        const crushedIds = new Set(bot.chainedIds);
        for (const w of carriedWrecks) {
          bot.score += w.value;
          if (!w.golden) {
            queueZoneRespawn(zones, w.zoneIndex);
          }
        }
        zones.wrecks = zones.wrecks.filter((w) => !crushedIds.has(w.id));
        const count = carriedWrecks.length;
        bot.chainedIds = [];
        onBotCrush(bot, drop.x, drop.y, count, colors);
        continue;
      }
    } else {
      // Ambush & steal check: if player is hauling a juicy load nearby, chase their tail!
      const playerDist = Math.hypot(truck.x - bot.x, truck.y - bot.y);
      const ambushRange = playerHasGolden ? 680 : 480;
      const canHuntPlayer =
        bot.stealCooldownSec <= 0 &&
        playerInvulnSec <= 0 &&
        (playerChained.length >= 2 || playerHasGolden) &&
        playerDist <= ambushRange;

      if (canHuntPlayer && playerChained.length > 0) {
        const tail = playerChained[playerChained.length - 1];
        bot.huntingPlayer = true;
        targetX = tail.x;
        targetY = tail.y;
        hasTarget = true;
      } else {
        // Seek nearest available wreck (prioritize Golden Wrecks!)
        let best: WreckVehicle | null = null;
        let bestScore = Infinity;
        for (const w of zones.wrecks) {
          if (w.chained || allBotClaimed.has(w.id) || droneClaimedIds.has(w.id)) continue;
          const d = Math.hypot(w.x - bot.x, w.y - bot.y);
          const weightedDist = w.golden ? d * 0.35 : d;
          if (weightedDist < bestScore) {
            bestScore = weightedDist;
            best = w;
          }
        }

        if (best) {
          targetX = best.x;
          targetY = best.y;
          hasTarget = true;

          // Grab wreck when within rival magnet radius
          if (Math.hypot(best.x - bot.x, best.y - bot.y) <= 58) {
            bot.chainedIds.push(best.id);
            allBotClaimed.add(best.id);
          }
        }
      }
    }

    if (hasTarget) {
      const dx = targetX - bot.x;
      const dy = targetY - bot.y;
      const dist = Math.hypot(dx, dy) || 1;
      const huntBoost = bot.huntingPlayer ? 1.12 : 1.0;
      const baseSpeed = (205 + state.unlockedZones * 12) * huntBoost;
      const drag = Math.max(0.62, 1 - carriedWrecks.length * 0.06);
      const desiredVx = (dx / dist) * baseSpeed * drag;
      const desiredVy = (dy / dist) * baseSpeed * drag;

      bot.vx += (desiredVx - bot.vx) * Math.min(1, 5.5 * dt);
      bot.vy += (desiredVy - bot.vy) * Math.min(1, 5.5 * dt);
    }

    bot.x = Math.max(44, Math.min(worldW - 44, bot.x + bot.vx * dt));
    bot.y = Math.max(44, Math.min(ZONE_HEIGHT - 44, bot.y + bot.vy * dt));

    const speed = Math.hypot(bot.vx, bot.vy);
    if (speed > 15) {
      const targetAngle = Math.atan2(bot.vy, bot.vx);
      let diff = targetAngle - bot.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      bot.angle += diff * Math.min(1, 9 * dt);
    }

    // Pull rival's chained wrecks behind its rear hitch
    let leadX = bot.x - Math.cos(bot.angle) * 24;
    let leadY = bot.y - Math.sin(bot.angle) * 24;
    for (const w of carriedWrecks) {
      w.prevX = w.x;
      w.prevY = w.y;
      w.prevAngle = w.angle;
      const dx = w.x - leadX;
      const dy = w.y - leadY;
      const d = Math.hypot(dx, dy) || 0.001;
      const spacing = 36;
      if (d > spacing) {
        w.x = leadX + (dx / d) * spacing;
        w.y = leadY + (dy / d) * spacing;
      }
      w.angle = Math.atan2(leadY - w.y, leadX - w.x);
      leadX = w.x;
      leadY = w.y;
    }
  }
}
