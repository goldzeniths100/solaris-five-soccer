// True 3D ball physics (x/y/z, spin/curl, loft, bounce), goal post/crossbar/net ripple, and player tackles.

import { GOAL, PHYSICS, PITCH, PLAYER_TUNING } from './config.js';

export function createBall() {
  return {
    x: PITCH.centerX,
    y: PITCH.centerY,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    spinZ: 0,
    rollAngle: 0,
    owner: null,
    lastTouchTeam: null,
    lastTouchPlayer: null,
    passTargetId: null,
    isShot: false,
    trail: [],
  };
}

export function createGoalNets() {
  return {
    left: { energy: 0, phase: 0, impactY: PITCH.centerY, impactZ: 18 },
    right: { energy: 0, phase: 0, impactY: PITCH.centerY, impactZ: 18 },
  };
}

export function resetBall(ball, x = PITCH.centerX, y = PITCH.centerY) {
  ball.x = x;
  ball.y = y;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.spinZ = 0;
  ball.owner = null;
  ball.passTargetId = null;
  ball.isShot = false;
  ball.trail.length = 0;
}

export function triggerNetRipple(net, impactY, impactZ, intensity = 1) {
  net.energy = Math.min(1.6, Math.max(net.energy, intensity));
  net.impactY = impactY;
  net.impactZ = impactZ;
}

export function kickBall(ball, dirX, dirY, speed, loftVz, spinZ, kicker, isShot = false) {
  const len = Math.hypot(dirX, dirY) || 1;
  const nx = dirX / len;
  const ny = dirY / len;
  const clamped = Math.min(PHYSICS.maxBallSpeed, speed);

  ball.owner = null;
  ball.vx = nx * clamped;
  ball.vy = ny * clamped;
  ball.vz = loftVz;
  ball.spinZ = spinZ;
  ball.isShot = isShot;

  if (kicker) {
    ball.lastTouchTeam = kicker.team;
    ball.lastTouchPlayer = kicker;
    kicker.kickAnim = 0.24;
    kicker.stealImmunity = 0.2;
    ball.x = kicker.x + nx * (PLAYER_TUNING.radius + PHYSICS.ballRadius + 2);
    ball.y = kicker.y + ny * (PLAYER_TUNING.radius + PHYSICS.ballRadius + 2);
  }
}

export function findBestPassTarget(passer, teammates, aimX, aimY) {
  const aimLen = Math.hypot(aimX, aimY);
  const nx = aimLen > 0.05 ? aimX / aimLen : Math.cos(passer.facing);
  const ny = aimLen > 0.05 ? aimY / aimLen : Math.sin(passer.facing);

  let best = null;
  let bestScore = -Infinity;

  for (const mate of teammates) {
    if (mate.id === passer.id) continue;
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 28 || dist > 620) continue;

    const dot = (dx * nx + dy * ny) / dist;
    if (dot < 0.22) continue;

    const distPenalty = Math.abs(dist - 210) * 0.0018;
    const gkPenalty = mate.isGK ? 0.28 : 0;
    const score = dot * 1.65 - distPenalty - gkPenalty;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

export function executePass(ball, passer, teammates, aimX, aimY, isThroughBall, callbacks) {
  const target = findBestPassTarget(passer, teammates, aimX, aimY);
  let dirX = aimX;
  let dirY = aimY;
  let speed = isThroughBall ? PHYSICS.throughBallSpeed : PHYSICS.passSpeedMin + 70;
  let loft = isThroughBall ? 78 : 26;

  if (target) {
    const leadTime = isThroughBall ? 0.42 : 0.16;
    const leadX = target.x + target.vx * leadTime + (isThroughBall ? (passer.team === 'home' ? 54 : -54) : 0);
    const leadY = target.y + target.vy * leadTime;
    const dx = leadX - passer.x;
    const dy = leadY - passer.y;
    const dist = Math.hypot(dx, dy) || 1;
    dirX = dx / dist;
    dirY = dy / dist;
    speed = Math.min(
      PHYSICS.passSpeedMax + (isThroughBall ? 60 : 0),
      Math.max(PHYSICS.passSpeedMin, dist * (isThroughBall ? 1.65 : 1.45) + 125)
    );
    ball.passTargetId = target.id;
  } else {
    const len = Math.hypot(dirX, dirY);
    if (len < 0.05) {
      dirX = Math.cos(passer.facing);
      dirY = Math.sin(passer.facing);
    }
    ball.passTargetId = null;
  }

  kickBall(ball, dirX, dirY, speed, loft, 0, passer, false);
  if (callbacks?.onKick) callbacks.onKick(isThroughBall ? 0.72 : 0.48, ball.x, ball.y, dirX, dirY, false);
  return target;
}

export function executeShot(ball, shooter, aimX, aimY, powerRatio, callbacks) {
  const clampedPower = Math.max(0.22, Math.min(1, powerRatio));
  const targetGoalX = shooter.team === 'home' ? PITCH.right : PITCH.left;
  let dirX = aimX;
  let dirY = aimY;

  if (Math.hypot(dirX, dirY) < 0.08) {
    dirX = targetGoalX - shooter.x;
    dirY = PITCH.centerY - shooter.y;
  }

  const len = Math.hypot(dirX, dirY) || 1;
  dirX /= len;
  dirY /= len;

  // Subtle corner curl based on lateral angle to goal
  const toGoalY = PITCH.centerY - shooter.y;
  const spinZ = Math.max(-2.8, Math.min(2.8, (toGoalY / 180) * clampedPower * 2.2));

  const speed = PHYSICS.shotSpeedMin + (PHYSICS.shotSpeedMax - PHYSICS.shotSpeedMin) * clampedPower;
  const loftVz = PHYSICS.shotLoftMin + (PHYSICS.shotLoftMax - PHYSICS.shotLoftMin) * Math.pow(clampedPower, 1.35);

  // Project shot vector onto target goal line to record shotsOnTarget accurately
  let onTarget = false;
  if ((targetGoalX - shooter.x) * dirX > 0 && Math.abs(dirX) > 0.001) {
    const t = (targetGoalX - shooter.x) / dirX;
    const projY = shooter.y + dirY * t;
    onTarget = projY > GOAL.top + PHYSICS.ballRadius * 0.5 && projY < GOAL.bottom - PHYSICS.ballRadius * 0.5;
  }

  ball.passTargetId = null;
  kickBall(ball, dirX, dirY, speed, loftVz, spinZ, shooter, true);

  if (callbacks?.onShot) callbacks.onShot(shooter, clampedPower, onTarget);
  if (callbacks?.onKick) callbacks.onKick(0.8 + clampedPower * 0.45, ball.x, ball.y, dirX, dirY, true);
}

export function attemptTackle(tackler, ball, callbacks) {
  if (tackler.tackleCooldown > 0) return false;
  tackler.tackleCooldown = PLAYER_TUNING.tackleCooldown;
  tackler.kickAnim = 0.22;

  const dist = Math.hypot(ball.x - tackler.x, ball.y - tackler.y);
  if (dist > PLAYER_TUNING.tackleRange + PHYSICS.ballRadius + 6 || ball.z > 28) {
    return false;
  }

  if (ball.owner && ball.owner.team !== tackler.team && ball.owner.stealImmunity <= 0) {
    const prevOwner = ball.owner;
    prevOwner.stealImmunity = PLAYER_TUNING.stealCooldown;
    ball.owner = tackler;
    ball.lastTouchTeam = tackler.team;
    ball.lastTouchPlayer = tackler;
    ball.isShot = false;
    tackler.stealImmunity = 0.35;
    if (callbacks?.onTackle) callbacks.onTackle(tackler, prevOwner);
    return true;
  }

  if (!ball.owner) {
    ball.owner = tackler;
    ball.lastTouchTeam = tackler.team;
    ball.lastTouchPlayer = tackler;
    ball.isShot = false;
    tackler.stealImmunity = 0.25;
    return true;
  }

  return false;
}

function resolvePostCollision(ball, postX, postY, callbacks) {
  if (ball.z > GOAL.crossbarHeight + PHYSICS.ballRadius) return false;
  const dx = ball.x - postX;
  const dy = ball.y - postY;
  const minDist = GOAL.postRadius + PHYSICS.ballRadius;
  const dist = Math.hypot(dx, dy);
  if (dist > 0.001 && dist < minDist) {
    const nx = dx / dist;
    const ny = dy / dist;
    ball.x = postX + nx * minDist;
    ball.y = postY + ny * minDist;
    const vn = ball.vx * nx + ball.vy * ny;
    if (vn < 0) {
      ball.vx -= (1 + PHYSICS.postRestitution) * vn * nx;
      ball.vy -= (1 + PHYSICS.postRestitution) * vn * ny;
      ball.spinZ *= 0.4;
      if (callbacks?.onPostHit) callbacks.onPostHit();
    }
    return true;
  }
  return false;
}

function trapBallInNet(ball, side, nets, dt = 1 / 60) {
  const r = PHYSICS.ballRadius;
  const minX = side === 'left' ? PITCH.left - GOAL.depth + r : PITCH.right + r;
  const maxX = side === 'left' ? PITCH.left - r : PITCH.right + GOAL.depth - r;
  const minY = GOAL.top + r;
  const maxY = GOAL.bottom - r;
  const maxZ = GOAL.crossbarHeight - r;
  const net = nets[side];

  if (ball.x <= minX) {
    ball.x = minX;
    if (ball.vx < 0) {
      const impact = Math.min(1.5, 0.7 + Math.abs(ball.vx) * 0.003);
      ball.vx = side === 'left' ? Math.abs(ball.vx) * PHYSICS.netDamping * 0.5 : Math.abs(ball.vx) * 0.15;
      ball.vy *= 0.55;
      if (side === 'left') triggerNetRipple(net, ball.y, ball.z, impact);
    }
  } else if (ball.x >= maxX) {
    ball.x = maxX;
    if (ball.vx > 0) {
      const impact = Math.min(1.5, 0.7 + Math.abs(ball.vx) * 0.003);
      ball.vx = side === 'right' ? -Math.abs(ball.vx) * PHYSICS.netDamping * 0.5 : -Math.abs(ball.vx) * 0.15;
      ball.vy *= 0.55;
      if (side === 'right') triggerNetRipple(net, ball.y, ball.z, impact);
    }
  }

  if (ball.y <= minY) {
    ball.y = minY;
    if (ball.vy < 0) {
      ball.vy = Math.abs(ball.vy) * 0.2;
      ball.vx *= 0.65;
      triggerNetRipple(net, ball.y, ball.z, 0.85);
    }
  } else if (ball.y >= maxY) {
    ball.y = maxY;
    if (ball.vy > 0) {
      ball.vy = -Math.abs(ball.vy) * 0.2;
      ball.vx *= 0.65;
      triggerNetRipple(net, ball.y, ball.z, 0.85);
    }
  }

  if (ball.z >= maxZ) {
    ball.z = maxZ;
    if (ball.vz > 0) {
      ball.vz = -ball.vz * 0.2;
      ball.vx *= 0.7;
      ball.vy *= 0.7;
      triggerNetRipple(net, ball.y, ball.z, 0.85);
    }
  } else if (ball.z < 0) {
    ball.z = 0;
  }

  // Strong net damping so the ball settles cleanly inside the net pocket
  const netDrag = Math.pow(0.08, dt);
  ball.vx *= netDrag;
  ball.vy *= netDrag;
  ball.spinZ *= netDrag;
}

function updateGoalAndBoundaryPhysics(ball, nets, callbacks, dt) {
  const inGoalMouthY = ball.y > GOAL.top + PHYSICS.ballRadius * 0.5 && ball.y < GOAL.bottom - PHYSICS.ballRadius * 0.5;
  const underCrossbar = ball.z <= GOAL.crossbarHeight - PHYSICS.ballRadius * 0.35;

  // Goal posts (4 vertical posts)
  resolvePostCollision(ball, PITCH.left, GOAL.top, callbacks);
  resolvePostCollision(ball, PITCH.left, GOAL.bottom, callbacks);
  resolvePostCollision(ball, PITCH.right, GOAL.top, callbacks);
  resolvePostCollision(ball, PITCH.right, GOAL.bottom, callbacks);

  // Crossbar deflection
  const nearLeftLine = Math.abs(ball.x - PITCH.left) < PHYSICS.ballRadius + 4;
  const nearRightLine = Math.abs(ball.x - PITCH.right) < PHYSICS.ballRadius + 4;
  if (inGoalMouthY && (nearLeftLine || nearRightLine)) {
    const dz = Math.abs(ball.z - GOAL.crossbarHeight);
    if (dz < PHYSICS.ballRadius + 4.5) {
      ball.vx = -ball.vx * PHYSICS.postRestitution;
      ball.vz = Math.abs(ball.vz) * 0.45 + 95;
      if (callbacks?.onPostHit) callbacks.onPostHit();
    }
  }

  // Left goal scoring (Away scores in left goal)
  if (ball.x < PITCH.left - PHYSICS.ballRadius * 0.55) {
    if (inGoalMouthY && underCrossbar) {
      trapBallInNet(ball, 'left', nets, dt);
      triggerNetRipple(nets.left, ball.y, ball.z, 1.35);
      if (callbacks?.onGoal) callbacks.onGoal('away', ball.lastTouchPlayer);
      return;
    }
    // Rebound off endline outside goal
    ball.x = PITCH.left + PHYSICS.ballRadius;
    ball.vx = Math.abs(ball.vx) * 0.64;
    ball.isShot = false;
  }

  // Right goal scoring (Home team scores in right goal)
  if (ball.x > PITCH.right + PHYSICS.ballRadius * 0.55) {
    if (inGoalMouthY && underCrossbar) {
      trapBallInNet(ball, 'right', nets, dt);
      triggerNetRipple(nets.right, ball.y, ball.z, 1.35);
      if (callbacks?.onGoal) callbacks.onGoal('home', ball.lastTouchPlayer);
      return;
    }
    ball.x = PITCH.right - PHYSICS.ballRadius;
    ball.vx = -Math.abs(ball.vx) * 0.64;
    ball.isShot = false;
  }

  // Top & bottom touchlines (crisp arena wall bounce keeps pace fast)
  if (ball.y < PITCH.top + PHYSICS.ballRadius) {
    ball.y = PITCH.top + PHYSICS.ballRadius;
    ball.vy = Math.abs(ball.vy) * 0.72;
  } else if (ball.y > PITCH.bottom - PHYSICS.ballRadius) {
    ball.y = PITCH.bottom - PHYSICS.ballRadius;
    ball.vy = -Math.abs(ball.vy) * 0.72;
  }
}

export function updateBallPhysics(ball, players, nets, dt, callbacks, allowGoalCheck = true) {
  // Decay net ripples smoothly
  for (const side of ['left', 'right']) {
    const net = nets[side];
    if (net.energy > 0.005) {
      net.phase += dt * 22;
      net.energy *= Math.pow(0.24, dt);
    } else {
      net.energy = 0;
    }
  }

  if (ball.owner) {
    const p = ball.owner;
    const dribbleX = p.x + Math.cos(p.facing) * PHYSICS.dribbleDistance;
    const dribbleY = p.y + Math.sin(p.facing) * PHYSICS.dribbleDistance;
    ball.x += (dribbleX - ball.x) * Math.min(1, dt * 24);
    ball.y += (dribbleY - ball.y) * Math.min(1, dt * 24);
    ball.z = Math.max(0, ball.z - dt * 120);
    ball.vx = p.vx;
    ball.vy = p.vy;
    ball.vz = 0;
    ball.spinZ = 0;
    ball.rollAngle += Math.hypot(p.vx, p.vy) * dt * 0.08;
    ball.trail.length = 0;

    // Contested steal check from opponents
    for (const opp of players) {
      if (opp.team === p.team || opp.stealImmunity > 0 || p.stealImmunity > 0) continue;
      const d = Math.hypot(opp.x - ball.x, opp.y - ball.y);
      const stealDist = opp.isGK ? PLAYER_TUNING.radius + PHYSICS.ballRadius + 8 : PLAYER_TUNING.radius + PHYSICS.ballRadius + 1;
      if (d < stealDist) {
        p.stealImmunity = PLAYER_TUNING.stealCooldown;
        opp.stealImmunity = 0.35;
        ball.owner = opp;
        ball.lastTouchTeam = opp.team;
        ball.lastTouchPlayer = opp;
        if (callbacks?.onTackle) callbacks.onTackle(opp, p);
        break;
      }
    }
    return;
  }

  // Free-flight 3D ball physics with Magnus curl
  if (Math.abs(ball.spinZ) > 0.01) {
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 20) {
      const perpX = -ball.vy / speed;
      const perpY = ball.vx / speed;
      const curveAccel = ball.spinZ * speed * PHYSICS.magnusFactor;
      ball.vx += perpX * curveAccel * dt;
      ball.vy += perpY * curveAccel * dt;
    }
    ball.spinZ *= Math.pow(0.65, dt);
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;

  if (ball.z > 0 || ball.vz > 0) {
    ball.vz -= PHYSICS.gravity * dt;
    const airFactor = Math.pow(PHYSICS.airDrag, dt * 60);
    ball.vx *= airFactor;
    ball.vy *= airFactor;
    if (ball.z <= 0) {
      ball.z = 0;
      if (Math.abs(ball.vz) > 55) {
        ball.vz = -ball.vz * PHYSICS.bounceRestitution;
        ball.vx *= 0.93;
        ball.vy *= 0.93;
        if (callbacks?.onBounce) callbacks.onBounce(Math.min(1, Math.abs(ball.vz) / 260), ball.x, ball.y);
      } else {
        ball.vz = 0;
      }
    }
  } else {
    ball.z = 0;
    const groundFactor = Math.pow(PHYSICS.groundFriction, dt * 60);
    ball.vx *= groundFactor;
    ball.vy *= groundFactor;
    if (Math.hypot(ball.vx, ball.vy) < 4) {
      ball.vx = 0;
      ball.vy = 0;
      ball.isShot = false;
    }
  }

  const speed = Math.hypot(ball.vx, ball.vy);
  ball.rollAngle += speed * dt * 0.065;

  // Record speed trail for shots and fast passes
  if (speed > 300 || ball.z > 10) {
    ball.trail.push({ x: ball.x, y: ball.y, z: Math.max(0, ball.z), speed });
    if (ball.trail.length > 16) ball.trail.shift();
  } else if (ball.trail.length > 0) {
    ball.trail.shift();
  }

  if (allowGoalCheck) {
    updateGoalAndBoundaryPhysics(ball, nets, callbacks, dt);
  } else {
    // During goal celebration keep ball physically trapped & settling inside the net box
    const side = ball.x < PITCH.centerX ? 'left' : 'right';
    trapBallInNet(ball, side, nets, dt);
  }

  // Player ball reception / goalkeeper save
  if (allowGoalCheck) {
    for (const p of players) {
      if (p.stealImmunity > 0) continue;
      const dist = Math.hypot(p.x - ball.x, p.y - ball.y);
      const reach = p.isGK ? PLAYER_TUNING.radius + PHYSICS.ballRadius + (p.diveTimer > 0 ? 9 : 4) : PLAYER_TUNING.radius + PHYSICS.ballRadius + 3;
      const maxCatchZ = p.isGK ? (p.diveTimer > 0 ? 39 : 30) : 25;

      if (dist < reach && ball.z <= maxCatchZ) {
        // High-speed shot save deflection by GK
        if (p.isGK && ball.isShot && speed > 440 && ball.lastTouchTeam !== p.team) {
          const deflectX = p.team === 'home' ? 1 : -1;
          const deflectY = (ball.y < PITCH.centerY ? -0.7 : 0.7) + (Math.random() - 0.5) * 0.4;
          kickBall(ball, deflectX, deflectY, 270, 95, 0, p, false);
          p.stealImmunity = 0.35;
          if (callbacks?.onSave) callbacks.onSave(p);
          return;
        }

        // Track completed pass when teammate receives
        if (ball.lastTouchTeam === p.team && ball.lastTouchPlayer && ball.lastTouchPlayer.id !== p.id && !ball.isShot) {
          if (callbacks?.onPassComplete) callbacks.onPassComplete(p.team);
        }

        ball.owner = p;
        ball.lastTouchTeam = p.team;
        ball.lastTouchPlayer = p;
        ball.passTargetId = null;
        ball.isShot = false;
        p.stealImmunity = 0.22;
        if (callbacks?.onReceive) callbacks.onReceive(p);
        return;
      }
    }
  }
}
