// 5v5 tactical AI: formations, off-ball support runs, stamina-aware pressing, and diving goalkeeper AI.

import { GOAL, PITCH, PLAYER_TUNING, TEAMS } from './config.js';
import { attemptTackle, executePass, executeShot } from './physics.js';

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function movePlayerToward(player, targetX, targetY, sprint, dt) {
  const dx = targetX - player.x;
  const dy = targetY - player.y;
  const dist = Math.hypot(dx, dy);

  const canSprint = sprint && player.stamina > PLAYER_TUNING.minSprintStamina && dist > 12;
  const maxSpeed = player.isGK
    ? PLAYER_TUNING.gkSpeed
    : canSprint
      ? PLAYER_TUNING.sprintSpeed
      : PLAYER_TUNING.baseSpeed * (0.76 + 0.24 * (player.stamina / 100));

  let desiredVx = 0;
  let desiredVy = 0;

  if (dist > 4) {
    const scale = Math.min(1, dist / 26);
    desiredVx = (dx / dist) * maxSpeed * scale;
    desiredVy = (dy / dist) * maxSpeed * scale;
    player.facing = Math.atan2(dy, dx);
  }

  const blend = Math.min(1, PLAYER_TUNING.accel * dt);
  player.vx += (desiredVx - player.vx) * blend;
  player.vy += (desiredVy - player.vy) * blend;

  player.x += player.vx * dt;
  player.y += player.vy * dt;

  // Keep inside pitch bounds
  const pad = PLAYER_TUNING.radius + 4;
  player.x = clamp(player.x, PITCH.left + pad, PITCH.right - pad);
  player.y = clamp(player.y, PITCH.top + pad, PITCH.bottom - pad);

  // Stamina update
  const moveSpeed = Math.hypot(player.vx, player.vy);
  if (canSprint && moveSpeed > 110) {
    player.stamina = Math.max(0, player.stamina - PLAYER_TUNING.staminaDrainPerSec * dt);
  } else if (moveSpeed < 25) {
    player.stamina = Math.min(100, player.stamina + PLAYER_TUNING.staminaRecoverIdle * dt);
  } else {
    player.stamina = Math.min(100, player.stamina + PLAYER_TUNING.staminaRecoverWalk * dt);
  }

  player.stridePhase += moveSpeed * dt * 0.058;
}

function computeFormationSpot(player, ball, hasPossession) {
  const team = TEAMS[player.team];
  const dir = team.attackDir;
  const ballNormX = (ball.x - PITCH.left) / PITCH.width;
  const ballNormY = (ball.y - PITCH.top) / PITCH.height;

  // Shift team shape smoothly toward the ball
  let shiftX = (ballNormX - 0.5) * 0.44 + (hasPossession ? dir * 0.12 : -dir * 0.08);
  let shiftY = (ballNormY - 0.5) * 0.34;

  // Wingers and striker make attacking channel runs when their team has the ball
  if (hasPossession && player.role === 'STRIKER') {
    shiftX += dir * 0.14;
    shiftY += (ballNormY > 0.5 ? -0.14 : 0.14);
  } else if (hasPossession && (player.role === 'L-WING' || player.role === 'R-WING')) {
    shiftX += dir * 0.11;
  }

  const targetX = PITCH.left + clamp(player.anchorX + shiftX, 0.12, 0.88) * PITCH.width;
  const targetY = PITCH.top + clamp(player.anchorY + shiftY, 0.12, 0.88) * PITCH.height;
  return { x: targetX, y: targetY };
}

function updateGoalkeeperAI(gk, ball, dt, teammates, callbacks) {
  const defendX = gk.team === 'home' ? PITCH.left + 28 : PITCH.right - 28;
  const dir = TEAMS[gk.team].attackDir;

  // Handle active dive
  if (gk.diveTimer > 0) {
    gk.diveTimer = Math.max(0, gk.diveTimer - dt);
    gk.vy = gk.diveDirY * PLAYER_TUNING.gkDiveSpeed;
    gk.vx *= 0.85;
    gk.y = clamp(gk.y + gk.vy * dt, GOAL.top - 10, GOAL.bottom + 10);
    gk.x = clamp(gk.x + gk.vx * dt, PITCH.left + 16, PITCH.right - 16);
    return;
  }

  // If GK holds the ball, distribute quickly to an open outfield teammate
  if (ball.owner && ball.owner.id === gk.id) {
    gk.aiDecisionTimer -= dt;
    gk.facing = dir > 0 ? 0 : Math.PI;
    if (gk.aiDecisionTimer <= 0) {
      gk.aiDecisionTimer = 0.55;
      executePass(ball, gk, teammates, dir, (Math.random() - 0.5) * 0.65, false, callbacks);
    }
    return;
  }

  // Predict incoming shot intersection with goal line
  const movingTowardGoal = gk.team === 'home' ? ball.vx < -140 : ball.vx > 140;
  let targetY = clamp(ball.y, GOAL.top + 12, GOAL.bottom - 12);

  if (movingTowardGoal) {
    const timeToLine = (defendX - ball.x) / ball.vx;
    if (timeToLine > 0 && timeToLine < 0.85) {
      const predictedY = ball.y + ball.vy * timeToLine;
      targetY = clamp(predictedY, GOAL.top + 8, GOAL.bottom - 8);
      if (Math.abs(targetY - gk.y) > 22 && timeToLine < 0.44 && Math.hypot(ball.vx, ball.vy) > 340) {
        gk.diveTimer = 0.36;
        gk.diveDirY = Math.sign(targetY - gk.y);
        return;
      }
    }
  }

  // Step slightly off the line to narrow angle when attacker approaches
  const distToBall = Math.hypot(ball.x - defendX, ball.y - PITCH.centerY);
  const stepOut = distToBall < 240 ? (gk.team === 'home' ? 20 : -20) : 0;
  movePlayerToward(gk, defendX + stepOut, targetY, true, dt);
  gk.facing = Math.atan2(ball.y - gk.y, ball.x - gk.x);
}

function updateCarrierAI(player, ball, teammates, opponents, dt, callbacks) {
  const team = TEAMS[player.team];
  const goalX = player.team === 'home' ? PITCH.right : PITCH.left;
  const distToGoal = Math.hypot(goalX - player.x, PITCH.centerY - player.y);

  // Measure nearest opponent pressure
  let nearestOppDist = Infinity;
  let nearestOpp = null;
  for (const opp of opponents) {
    const d = Math.hypot(opp.x - player.x, opp.y - player.y);
    if (d < nearestOppDist) {
      nearestOppDist = d;
      nearestOpp = opp;
    }
  }

  player.aiDecisionTimer -= dt;

  // Shoot decisively toward top or bottom corners when in striking range
  if (distToGoal < 340 && player.aiDecisionTimer <= 0) {
    const cornerSign = player.y < PITCH.centerY ? 1 : -1;
    const chosenCorner = Math.random() < 0.7 ? cornerSign : -cornerSign;
    const aimOffsetY = chosenCorner * GOAL.width * (0.26 + Math.random() * 0.17);
    const power = clamp(0.62 + (distToGoal / 460) * 0.30, 0.60, 0.92);
    executeShot(ball, player, goalX - player.x, PITCH.centerY + aimOffsetY - player.y, power, callbacks);
    player.aiDecisionTimer = 0.40;
    return;
  }

  // Pass or thread a through-ball if pressured or a teammate is further forward in space
  if (player.aiDecisionTimer <= 0) {
    const bestForwardMate = teammates.find((m) => {
      if (m.id === player.id || m.isGK) return false;
      const forwardGain = (m.x - player.x) * team.attackDir;
      return forwardGain > 55;
    });

    if (nearestOppDist < 72 || (bestForwardMate && Math.random() < 0.66)) {
      const target = bestForwardMate || teammates.find((m) => m.id !== player.id && !m.isGK);
      if (target) {
        const isThrough = Boolean(bestForwardMate && distToGoal < 580 && Math.random() < 0.52);
        executePass(ball, player, teammates, target.x - player.x, target.y - player.y, isThrough, callbacks);
        player.aiDecisionTimer = 0.38;
        return;
      }
    }
    player.aiDecisionTimer = 0.24;
  }

  // Otherwise dribble dynamically toward goal while evading nearest defender
  let targetX = goalX - team.attackDir * 90;
  let targetY = PITCH.centerY + Math.sin(player.stridePhase * 0.15) * 42;
  if (nearestOpp && nearestOppDist < 95) {
    const evadeY = player.y < nearestOpp.y ? -70 : 70;
    targetY = clamp(player.y + evadeY, PITCH.top + 55, PITCH.bottom - 55);
  }
  const sprint = player.stamina > 35 && distToGoal > 160;
  movePlayerToward(player, targetX, targetY, sprint, dt);
}

export function updateTeamAI(state, dt, callbacks) {
  const { players, ball, controlledPlayerId, demoMode, callPressActive } = state;

  for (const teamKey of ['home', 'away']) {
    const teammates = players.filter((p) => p.team === teamKey);
    const opponents = players.filter((p) => p.team !== teamKey);
    const hasPossession = ball.owner ? ball.owner.team === teamKey : ball.lastTouchTeam === teamKey;

    // Pick closest outfield player to press the ball
    let primaryPresser = null;
    let bestDist = Infinity;
    for (const p of teammates) {
      if (p.isGK) continue;
      if (!demoMode && p.id === controlledPlayerId) continue;
      const d = Math.hypot(p.x - ball.x, p.y - ball.y);
      if (d < bestDist) {
        bestDist = d;
        primaryPresser = p;
      }
    }

    for (const p of teammates) {
      if (!demoMode && p.id === controlledPlayerId) continue;

      if (p.isGK) {
        updateGoalkeeperAI(p, ball, dt, teammates, callbacks);
        continue;
      }

      if (ball.owner && ball.owner.id === p.id) {
        updateCarrierAI(p, ball, teammates, opponents, dt, callbacks);
        continue;
      }

      // If this player is the pass target, sprint to meet the ball
      if (!ball.owner && ball.passTargetId === p.id) {
        movePlayerToward(p, ball.x + ball.vx * 0.18, ball.y + ball.vy * 0.18, true, dt);
        continue;
      }

      const shouldPress =
        !hasPossession &&
        p.id === primaryPresser?.id &&
        (teamKey === 'away' || demoMode || callPressActive || bestDist < 190);

      if (shouldPress) {
        const chaseX = ball.x + ball.vx * 0.1;
        const chaseY = ball.y + ball.vy * 0.1;
        movePlayerToward(p, chaseX, chaseY, p.stamina > 24, dt);
        if (Math.hypot(p.x - ball.x, p.y - ball.y) < PLAYER_TUNING.tackleRange + 6) {
          attemptTackle(p, ball, callbacks);
        }
      } else {
        const spot = computeFormationSpot(p, ball, hasPossession);
        const distToSpot = Math.hypot(spot.x - p.x, spot.y - p.y);
        movePlayerToward(p, spot.x, spot.y, distToSpot > 140 && p.stamina > 55, dt);
        if (distToSpot < 22) {
          p.facing = Math.atan2(ball.y - p.y, ball.x - p.x);
        }
      }
    }
  }
}
