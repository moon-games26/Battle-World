import { getHero } from './heroes';
import { getBotDifficultyForRp } from './ranks';
import type { Fighter, GameState, PlayerInput } from './types';

function dist(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x2 - x1, y2 - y1);
}

function wrapAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a <= -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Smart AI controller with distinct personality roles (zoner, bruiser, flanker, tactical)
 * plus objective awareness (Energy Core, Pickups, Boss Raid waves), beam dodging,
 * and human-like aiming (finite turn speed, reaction delay, aim drift, burst pacing).
 */
export function computeBotInput(state: GameState, bot: Fighter, dt: number): PlayerInput {
  const hero = getHero(bot.heroId);
  const diff = getBotDifficultyForRp(bot.rankRp ?? state.lobbyRankRp ?? 1400);
  bot.aiStateTimer -= dt;
  bot.aiAttackCooldown = Math.max(0, bot.aiAttackCooldown - dt);

  const input: PlayerInput = {
    moveX: 0,
    moveY: 0,
    jumpHeld: false,
    jumpPressed: false,
    flyHeld: false,
    aimX: bot.x + bot.facing * 200,
    aimY: bot.y,
    primaryHeld: false,
    primaryPressed: false,
    signatureHeld: false,
    signaturePressed: false,
    ultPressed: false,
    dashPressed: false,
  };

  if (!bot.alive) return input;

  // Find closest hostile fighter
  let target: Fighter | undefined;
  let targetDist = Infinity;
  for (const other of state.fighters) {
    if (!other.alive || other.id === bot.id) continue;
    if (other.cloneOwnerId === bot.id || bot.cloneOwnerId === other.id) continue;
    if (bot.team > 0 && other.team === bot.team) continue;
    // Slight stealth evasion against Batman's smoke bomb
    if (other.stealthTimer > 0 && dist(bot.x, bot.y, other.x, other.y) > 220) continue;

    const d = dist(bot.x, bot.y, other.x, other.y);
    if (d < targetDist) {
      targetDist = d;
      target = other;
    }
  }

  // Decide tactical goal (periodically switch strafe / objective)
  if (bot.aiStateTimer <= 0) {
    bot.aiStateTimer = 0.45 + Math.random() * 0.55;
    if (Math.random() < 0.35) bot.aiStrafeDir = (bot.aiStrafeDir * -1) as 1 | -1;

    // 1. Seek medkit if injured
    const lowHp = bot.hp < bot.maxHp * 0.45 && !bot.isClone;
    const desiredPickup = state.pickups.find((pk) =>
      lowHp ? pk.kind === 'medkit' : pk.kind === 'energy_orb' && bot.ultCharge < 85
    );

    if (desiredPickup && dist(bot.x, bot.y, desiredPickup.x, desiredPickup.y) < diff.pickupSeekRange) {
      bot.aiGoalX = desiredPickup.x;
      bot.aiGoalY = desiredPickup.y;
    } else if (state.core.active && !bot.isClone && (targetDist > 420 || Math.random() < 0.65)) {
      // 2. Capture the Energy Core objective
      bot.aiGoalX = state.core.x + Math.cos(state.time * 1.4 + bot.aiRoleOffset) * 56;
      bot.aiGoalY = state.core.y - 12;
    } else if (target) {
      // 3. Role-specific spacing against enemy
      const desiredRange =
        hero.aiRole === 'zoner'
          ? 420
          : hero.aiRole === 'tactical'
            ? 360
            : hero.aiRole === 'flanker'
              ? 200
              : 170;
      const dx = bot.x - target.x;
      const dir = dx >= 0 ? 1 : -1;
      bot.aiGoalX = target.x + dir * desiredRange + bot.aiStrafeDir * 70;
      bot.aiGoalY =
        hero.aiRole === 'bruiser'
          ? target.y - 24
          : hero.aiRole === 'zoner'
            ? target.y - 95
            : target.y - 40 + Math.sin(state.time * 2 + bot.aiRoleOffset) * 65;
    } else {
      bot.aiGoalX = state.arena.width * 0.5 + Math.cos(state.time + bot.aiRoleOffset) * 400;
      bot.aiGoalY = 480;
    }

    bot.aiGoalX = Math.max(90, Math.min(state.arena.width - 90, bot.aiGoalX));
    bot.aiGoalY = Math.max(90, Math.min(state.arena.height - 160, bot.aiGoalY));
  }

  // Movement steering toward goal
  const gx = bot.aiGoalX - bot.x;
  const gy = bot.aiGoalY - bot.y;

  if (Math.abs(gx) > 22) {
    input.moveX = Math.max(-1, Math.min(1, gx / 120));
  }

  // Vertical flying / jumping
  if (gy < -38 && bot.stamina > 12) {
    input.flyHeld = true;
    input.moveY = -0.9;
    if (bot.grounded && Math.random() < 0.25) {
      input.jumpPressed = true;
      input.jumpHeld = true;
    }
  } else if (bot.y > state.arena.height - 210 && bot.stamina > 8) {
    // Stay safely out of pits
    input.flyHeld = true;
    input.moveY = -1;
  }

  // Dodge incoming telegraph zones
  for (const tg of state.telegraphs) {
    if (bot.team > 0 && tg.team === bot.team) continue;
    if (dist(bot.x, bot.y, tg.x, tg.y) < tg.radius + 32) {
      input.moveX = bot.x >= tg.x ? 1 : -1;
      if (bot.dashCd <= 0 && Math.random() < diff.telegraphDodgeChance * 0.45) {
        input.dashPressed = true;
      }
      break;
    }
  }

  // Aim & Combat decisions (human-like tracking, inaccuracy drift, reaction & burst pacing)
  if (target) {
    if (bot.aiTargetId !== target.id) {
      bot.aiTargetId = target.id;
      const bossMult = bot.isBoss ? 0.72 : bot.isMinion ? 1.25 : 1;
      bot.aiReactionTimer = (diff.reactionMin + Math.random() * diff.reactionRange) * bossMult;
      bot.aiErrorTimer = 0;
      bot.aiBurstTimer = 0;
      bot.aiRestTimer = 0.08 + Math.random() * 0.2;
      if (bot.aiAimAngle === undefined) {
        bot.aiAimAngle = bot.facing >= 0 ? 0 : Math.PI;
      }
    }

    if (bot.aiAimAngle === undefined) {
      bot.aiAimAngle = bot.facing >= 0 ? 0 : Math.PI;
    }

    bot.aiReactionTimer = Math.max(0, (bot.aiReactionTimer ?? 0) - dt);
    bot.aiErrorTimer = (bot.aiErrorTimer ?? 0) - dt;

    // Refresh drifting angular inaccuracy periodically; scaled smoothly by lobby rank
    if (bot.aiErrorTimer <= 0) {
      const baseSpread = bot.isMinion
        ? Math.min(0.46, diff.baseAimError * 1.35)
        : bot.isBoss
          ? Math.max(0.09, diff.baseAimError * 0.65)
          : diff.baseAimError;
      const speedSpread = Math.min(0.14, Math.hypot(target.vx, target.vy) / 2600);
      bot.aiAimError = (Math.random() * 2 - 1) * (baseSpread + speedSpread);
      bot.aiErrorTimer = 0.34 + Math.random() * 0.36;
    }

    // Rank-scaled velocity lead prediction (fair human-like tracking even at Mythic)
    const leadTime = Math.min(0.24, targetDist / 1100);
    const leadX = bot.isMinion ? diff.leadX * 0.45 : bot.isBoss ? Math.min(0.46, diff.leadX * 1.28) : diff.leadX;
    const leadY = bot.isMinion ? diff.leadY * 0.45 : bot.isBoss ? Math.min(0.36, diff.leadY * 1.25) : diff.leadY;
    const px = target.x + target.vx * leadTime * leadX;
    const py = target.y + target.vy * leadTime * leadY;

    const rawAngle = Math.atan2(target.y - bot.y, target.x - bot.x);
    const desiredAngle = Math.atan2(py - bot.y, px - bot.x) + (bot.aiAimError ?? 0);

    // Slew aim smoothly with a rank-scaled finite turn speed instead of instant-snapping
    const turnRate = bot.isMinion ? diff.turnRate * 0.78 : bot.isBoss ? diff.turnRate * 1.24 : diff.turnRate;
    const angleDiff = wrapAngle(desiredAngle - bot.aiAimAngle);
    const maxStep = turnRate * dt;
    bot.aiAimAngle = wrapAngle(bot.aiAimAngle + Math.max(-maxStep, Math.min(maxStep, angleDiff)));

    const aimDist = Math.max(120, targetDist);
    input.aimX = bot.x + Math.cos(bot.aiAimAngle) * aimDist;
    input.aimY = bot.y + Math.sin(bot.aiAimAngle) * aimDist;

    const maxFireRange = hero.stats.primaryRange * (bot.isBoss ? 1.35 : 1.0);
    const aimOffset = Math.abs(wrapAngle(rawAngle - bot.aiAimAngle));
    const fireCone = bot.isMinion ? diff.fireCone + 0.08 : bot.isBoss ? Math.max(0.24, diff.fireCone - 0.06) : diff.fireCone;
    const reactionReady = bot.aiReactionTimer <= 0;
    const aligned = aimOffset <= fireCone;

    // Burst / rest pacing scaled by lobby rank
    if ((bot.aiRestTimer ?? 0) > 0) {
      bot.aiRestTimer = Math.max(0, (bot.aiRestTimer ?? 0) - dt);
    } else if ((bot.aiBurstTimer ?? 0) > 0) {
      bot.aiBurstTimer = Math.max(0, (bot.aiBurstTimer ?? 0) - dt);
      if (bot.aiBurstTimer <= 0) {
        bot.aiRestTimer =
          (bot.isMinion ? diff.restMin * 1.3 : bot.isBoss ? diff.restMin * 0.7 : diff.restMin) +
          Math.random() * diff.restRange;
      }
    } else if (reactionReady && targetDist <= maxFireRange && aligned) {
      bot.aiBurstTimer =
        (bot.isMinion ? diff.burstMin * 0.78 : bot.isBoss ? diff.burstMin * 1.4 : diff.burstMin) +
        Math.random() * diff.burstRange;
    }

    if (reactionReady && targetDist <= maxFireRange && aligned && (bot.aiBurstTimer ?? 0) > 0) {
      input.primaryHeld = true;
    }

    // Use Signature ability tactically
    if (
      reactionReady &&
      !bot.isClone &&
      bot.signatureCd <= 0 &&
      bot.empTimer <= 0 &&
      Math.random() < dt * (bot.isBoss ? Math.max(0.85, diff.sigChancePerSec * 1.4) : diff.sigChancePerSec)
    ) {
      if (bot.heroId === 'drdoom' && (bot.hp < bot.maxHp * 0.75 || targetDist < 380)) {
        input.signaturePressed = true;
      } else if (targetDist < 620 && aimOffset <= 0.48) {
        input.signaturePressed = true;
      }
    }

    // Use Ultimate when charged and enemy is in range
    if (
      reactionReady &&
      !bot.isClone &&
      !bot.isMinion &&
      bot.ultCharge >= 100 &&
      bot.empTimer <= 0 &&
      targetDist < (bot.heroId === 'batman' ? 320 : 680) &&
      aimOffset <= 0.5 &&
      Math.random() < dt * (bot.isBoss ? Math.max(0.7, diff.ultChancePerSec * 1.25) : diff.ultChancePerSec)
    ) {
      input.ultPressed = true;
    }

    // Evade dashes when taking heat
    if (bot.hurtTimer > 0 && bot.dashCd <= 0 && Math.random() < diff.dashOnHurtChance) {
      input.dashPressed = true;
    }
  } else {
    bot.aiTargetId = undefined;
    bot.aiReactionTimer = 0;
    bot.aiBurstTimer = 0;
    bot.aiRestTimer = 0;
  }

  return input;
}
