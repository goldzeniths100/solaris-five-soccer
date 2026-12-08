// Main 60Hz match loop, state machine (Title -> Kickoff -> 1st Half -> Halftime -> 2nd Half -> Full-Time), and HUD/Audio wiring.

import { movePlayerToward, updateTeamAI } from './ai.js';
import { createAudioEngine } from './audio.js';
import { createTeamPlayers, MATCH_CONFIG, PITCH, PLAYER_TUNING, TEAMS } from './config.js';
import { createHud } from './hud.js';
import { createInputController } from './input.js';
import {
  attemptTackle,
  createBall,
  createGoalNets,
  executePass,
  executeShot,
  resetBall,
  updateBallPhysics,
} from './physics.js';
import { createRenderer } from './renderer.js';

const canvas = document.getElementById('pitch-canvas');
const renderer = createRenderer(canvas);
const hud = createHud();
const audio = createAudioEngine();
const input = createInputController(canvas);

function createInitialState() {
  return {
    phase: 'title', // 'title' | 'kickoff' | 'playing' | 'goal' | 'halftime' | 'fulltime'
    phaseTimer: 0,
    half: 1,
    matchClockSec: 0,
    elapsedReal: 0,
    score: { home: 0, away: 0 },
    stats: {
      possession: { home: 0, away: 0 },
      shots: { home: 0, away: 0 },
      shotsOnTarget: { home: 0, away: 0 },
      passes: { home: 0, away: 0 },
      tackles: { home: 0, away: 0 },
    },
    players: [...createTeamPlayers('home'), ...createTeamPlayers('away')],
    ball: createBall(),
    nets: createGoalNets(),
    controlledPlayerId: 'home-4',
    demoMode: false,
    paused: false,
    callPressActive: false,
    excitement: 0.2,
  };
}

let state = createInitialState();

function resetPositions(kickoffTeam = 'home') {
  const freshHome = createTeamPlayers('home');
  const freshAway = createTeamPlayers('away');
  const fresh = [...freshHome, ...freshAway];

  for (let i = 0; i < state.players.length; i++) {
    const p = state.players[i];
    const f = fresh[i];
    p.x = f.x;
    p.y = f.y;
    p.vx = 0;
    p.vy = 0;
    p.facing = f.facing;
    p.diveTimer = 0;
    p.tackleCooldown = 0;
    p.stealImmunity = 0;
    p.kickAnim = 0;

    // Position kickoff striker at center spot; opposing striker outside center circle
    if (p.role === 'STRIKER') {
      if (p.team === kickoffTeam) {
        p.x = PITCH.centerX + (p.team === 'home' ? -18 : 18);
        p.y = PITCH.centerY;
      } else {
        p.x = PITCH.centerX + (p.team === 'home' ? -92 : 92);
        p.y = PITCH.centerY;
      }
    }
  }

  resetBall(state.ball, PITCH.centerX, PITCH.centerY);
  state.controlledPlayerId = 'home-4';
}

function getMatchMinute() {
  const mins = Math.floor((state.matchClockSec / (MATCH_CONFIG.halfDurationSec * 2)) * 90);
  return Math.max(1, Math.min(90, mins));
}

const simCallbacks = {
  onKick(power, x, y, dirX, dirY, isShot) {
    if (power > 0.75) audio.playPowerShot(power);
    else audio.playKick(power);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      renderer.spawnKickBurst(x, y, dirX || 0, dirY || 0, power, Boolean(isShot));
    }
  },
  onBounce(intensity, x, y) {
    audio.playBounce(intensity);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      renderer.spawnKickBurst(x, y, 0, 0, intensity * 0.5, false);
    }
  },
  onPostHit() {
    audio.playPostClang();
    state.excitement = Math.min(1, state.excitement + 0.35);
    hud.showCommentary('WOODWORK!', 'Off the frame of the goal! So close!', 2.2);
  },
  onShot(shooter, power, onTarget) {
    state.stats.shots[shooter.team] += 1;
    if (onTarget) state.stats.shotsOnTarget[shooter.team] += 1;
    state.excitement = Math.min(1, state.excitement + 0.3);
  },
  onSave(gk) {
    state.excitement = Math.min(1, state.excitement + 0.25);
    hud.showCommentary('SAVE!', `Strong hands from #${gk.num} ${gk.name}!`, 2.0);
  },
  onPassComplete(team) {
    state.stats.passes[team] += 1;
  },
  onTackle(tackler) {
    state.stats.tackles[tackler.team] += 1;
    audio.playKick(0.32);
  },
  onGoal(scoringTeam, scorer) {
    if (state.phase !== 'playing') return;
    state.score[scoringTeam] += 1;
    state.phase = 'goal';
    state.phaseTimer = MATCH_CONFIG.goalCelebrationSec;
    state.excitement = 1.0;

    audio.playNetSwish();
    audio.playWhistle('goal');
    audio.playGoalFanfare();
    renderer.triggerGoalCelebration(scoringTeam);

    const minute = getMatchMinute();
    const scorerPlayer = scorer && scorer.team === scoringTeam ? scorer : null;
    hud.showGoalOverlay(scoringTeam, scorerPlayer, minute);
    hud.showCommentary(
      'GOAL!',
      `${TEAMS[scoringTeam].name} find the net! ${scorerPlayer ? `#${scorerPlayer.num} ${scorerPlayer.name}` : ''} (${minute}')`,
      3.0
    );
  },
};

function startNewMatch(demo = false) {
  audio.unlock();
  const prevMuted = audio.isMuted();
  state = createInitialState();
  state.demoMode = demo;
  state.phase = 'kickoff';
  state.phaseTimer = MATCH_CONFIG.kickoffFreezeSec;
  resetPositions('home');
  hud.hideTitleOverlay();
  hud.hideFullTimeOverlay();
  hud.hideGoalOverlay();
  hud.showCommentary('KICKOFF', demo ? 'AI Exhibition Demo under the Solaris floodlights!' : 'Match underway under the Solaris floodlights!', 2.6);
  audio.setMuted(prevMuted);
}

function resolvePlayerCollisions(players) {
  const minDist = PLAYER_TUNING.radius * 1.85;
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.001 && d < minDist) {
        const push = (minDist - d) * 0.5;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

function switchClosestHomePlayer() {
  let best = null;
  let bestDist = Infinity;
  for (const p of state.players) {
    if (p.team !== 'home' || p.isGK || p.id === state.controlledPlayerId) continue;
    const d = Math.hypot(p.x - state.ball.x, p.y - state.ball.y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  if (best) state.controlledPlayerId = best.id;
}

function handleHumanControl(inputFrame, dt) {
  if (state.demoMode) return;

  // Auto-switch to home teammate who just received the ball
  if (state.ball.owner && state.ball.owner.team === 'home' && !state.ball.owner.isGK) {
    state.controlledPlayerId = state.ball.owner.id;
  } else if (inputFrame.pressSwitchPressed) {
    switchClosestHomePlayer();
  }

  const p = state.players.find((pl) => pl.id === state.controlledPlayerId);
  if (!p) return;

  if (Math.hypot(inputFrame.moveX, inputFrame.moveY) > 0.05) {
    movePlayerToward(p, p.x + inputFrame.moveX * 80, p.y + inputFrame.moveY * 80, inputFrame.sprint, dt);
  } else {
    movePlayerToward(p, p.x, p.y, false, dt);
  }

  // Compute aim direction (mouse reticle or movement/facing)
  let aimX = Math.cos(p.facing);
  let aimY = Math.sin(p.facing);
  if (inputFrame.mouseActive) {
    const dx = inputFrame.mouseX - p.x;
    const dy = inputFrame.mouseY - p.y;
    const len = Math.hypot(dx, dy);
    if (len > 4) {
      aimX = dx / len;
      aimY = dy / len;
    }
  } else if (Math.hypot(inputFrame.moveX, inputFrame.moveY) > 0.1) {
    aimX = inputFrame.moveX;
    aimY = inputFrame.moveY;
  }

  const homeMates = state.players.filter((pl) => pl.team === 'home');
  const hasBall = state.ball.owner && state.ball.owner.id === p.id;

  if (hasBall) {
    if (inputFrame.shotReleasedPower > 0) {
      executeShot(state.ball, p, aimX, aimY, inputFrame.shotReleasedPower, simCallbacks);
    } else if (inputFrame.throughPressed) {
      executePass(state.ball, p, homeMates, aimX, aimY, true, simCallbacks);
    } else if (inputFrame.passPressed) {
      executePass(state.ball, p, homeMates, aimX, aimY, false, simCallbacks);
    }
  } else if (inputFrame.passPressed || inputFrame.pressSwitchPressed) {
    attemptTackle(p, state.ball, simCallbacks);
  }
}

function stepSimulation(inputFrame, dt) {
  state.elapsedReal += dt;
  hud.tickCommentary(dt);

  if (inputFrame.mutePressed) {
    audio.unlock();
    audio.setMuted(!audio.isMuted());
  }
  if (inputFrame.demoPressed && state.phase !== 'title' && state.phase !== 'fulltime') {
    state.demoMode = !state.demoMode;
    hud.showCommentary('MODE', state.demoMode ? 'AI Demo Mode enabled' : 'Manual Control restored', 1.8);
  }
  if (inputFrame.pausePressed && (state.phase === 'playing' || state.phase === 'kickoff')) {
    state.paused = !state.paused;
  }

  if (state.paused) return;

  // Decay player cooldowns every simulation tick
  for (const p of state.players) {
    if (p.tackleCooldown > 0) p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
    if (p.stealImmunity > 0) p.stealImmunity = Math.max(0, p.stealImmunity - dt);
    if (p.kickAnim > 0) p.kickAnim = Math.max(0, p.kickAnim - dt);
  }

  // Dynamic crowd excitement decay & audio update
  const ballNearBox = state.ball.x < PITCH.left + 210 || state.ball.x > PITCH.right - 210;
  const targetExcite = state.phase === 'goal' ? 1.0 : ballNearBox ? 0.52 : 0.22;
  state.excitement += (targetExcite - state.excitement) * Math.min(1, dt * 1.4);
  audio.updateCrowd(state.excitement);

  if (state.phase === 'title') {
    // Gentle background idle motion on title screen
    return;
  }

  if (state.phase === 'kickoff') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      state.phase = 'playing';
      audio.playWhistle('kickoff');
    }
    return;
  }

  if (state.phase === 'goal') {
    updateBallPhysics(state.ball, state.players, state.nets, dt, simCallbacks, false);
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      hud.hideGoalOverlay();
      const concededTeam = state.ball.x < PITCH.centerX ? 'home' : 'away';
      resetPositions(concededTeam);
      state.phase = 'kickoff';
      state.phaseTimer = MATCH_CONFIG.kickoffFreezeSec;
    }
    return;
  }

  if (state.phase === 'halftime') {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      state.half = 2;
      resetPositions('away');
      state.phase = 'kickoff';
      state.phaseTimer = MATCH_CONFIG.kickoffFreezeSec;
      hud.showCommentary('2ND HALF', 'Second half kickoff! 45 minutes to decide it.', 2.4);
    }
    return;
  }

  if (state.phase === 'fulltime') {
    return;
  }

  // Active 'playing' phase
  state.matchClockSec += dt;

  // Track possession
  const possTeam = state.ball.owner ? state.ball.owner.team : state.ball.lastTouchTeam;
  if (possTeam === 'home' || possTeam === 'away') {
    state.stats.possession[possTeam] += dt;
  }

  state.callPressActive = inputFrame.callPress;
  if (state.demoMode) {
    // Keep HUD player card synced with active home carrier or closest home outfield player
    if (state.ball.owner && state.ball.owner.team === 'home' && !state.ball.owner.isGK) {
      state.controlledPlayerId = state.ball.owner.id;
    } else {
      let closest = null;
      let bestD = Infinity;
      for (const p of state.players) {
        if (p.team !== 'home' || p.isGK) continue;
        const d = Math.hypot(p.x - state.ball.x, p.y - state.ball.y);
        if (d < bestD) {
          bestD = d;
          closest = p;
        }
      }
      if (closest) state.controlledPlayerId = closest.id;
    }
  }
  handleHumanControl(inputFrame, dt);
  updateTeamAI(state, dt, simCallbacks);
  resolvePlayerCollisions(state.players);
  updateBallPhysics(state.ball, state.players, state.nets, dt, simCallbacks, true);

  // Check Half-Time / Full-Time transitions
  if (state.half === 1 && state.matchClockSec >= MATCH_CONFIG.halfDurationSec) {
    state.matchClockSec = MATCH_CONFIG.halfDurationSec;
    state.phase = 'halftime';
    state.phaseTimer = MATCH_CONFIG.halftimePauseSec;
    audio.playWhistle('halftime');
    hud.showCommentary('HALF TIME', 'Half-time whistle under the floodlights!', 2.6);
  } else if (state.half === 2 && state.matchClockSec >= MATCH_CONFIG.halfDurationSec * 2) {
    state.matchClockSec = MATCH_CONFIG.halfDurationSec * 2;
    state.phase = 'fulltime';
    audio.playWhistle('fulltime');
    hud.showFullTimeOverlay(state);
  }
}

// Wire HUD & Modal Buttons
document.getElementById('btn-kickoff').addEventListener('click', () => startNewMatch(false));
document.getElementById('btn-watch-demo').addEventListener('click', () => startNewMatch(true));
document.getElementById('btn-rematch').addEventListener('click', () => startNewMatch(state.demoMode));
document.getElementById('btn-title').addEventListener('click', () => {
  state = createInitialState();
  hud.showTitleOverlay();
});

document.getElementById('btn-mute').addEventListener('click', () => {
  audio.unlock();
  audio.setMuted(!audio.isMuted());
});
document.getElementById('btn-demo').addEventListener('click', () => {
  audio.unlock();
  if (state.phase === 'title') {
    startNewMatch(true);
  } else {
    state.demoMode = !state.demoMode;
    hud.showCommentary('MODE', state.demoMode ? 'AI Demo Mode enabled' : 'Manual Control restored', 1.8);
  }
});
document.getElementById('btn-pause').addEventListener('click', () => {
  if (state.phase === 'playing' || state.phase === 'kickoff') {
    state.paused = !state.paused;
  }
});

// Read-only inspector & match-control test hook
window.__SOLARIS__ = {
  getState: () => ({
    phase: state.phase,
    half: state.half,
    matchClockSec: state.matchClockSec,
    score: { ...state.score },
    controlledPlayerId: state.controlledPlayerId,
    demoMode: state.demoMode,
    paused: state.paused,
    ball: {
      x: state.ball.x,
      y: state.ball.y,
      z: state.ball.z,
      vx: state.ball.vx,
      vy: state.ball.vy,
      vz: state.ball.vz,
      isShot: state.ball.isShot,
      ownerId: state.ball.owner?.id ?? null,
    },
    stats: structuredClone(state.stats),
  }),
  startMatch: (demo = false) => startNewMatch(demo),
  toggleDemo: (forceVal) => {
    if (state.phase === 'title') {
      startNewMatch(typeof forceVal === 'boolean' ? forceVal : true);
    } else {
      state.demoMode = typeof forceVal === 'boolean' ? forceVal : !state.demoMode;
      hud.showCommentary('MODE', state.demoMode ? 'AI Demo Mode enabled' : 'Manual Control restored', 1.8);
    }
    return state.demoMode;
  },
  fastForwardToFulltime: () => {
    state.half = 2;
    state.matchClockSec = MATCH_CONFIG.halfDurationSec * 2;
    state.phase = 'fulltime';
    state.paused = false;
    hud.hideTitleOverlay();
    hud.hideGoalOverlay();
    hud.showFullTimeOverlay(state);
  },
};

// Fixed-timestep 60Hz simulation loop
let lastTime = performance.now();
let accumulator = 0;
let lastInputFrame = null;

function frameLoop(now) {
  const frameDt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  accumulator += frameDt;

  while (accumulator >= MATCH_CONFIG.fixedDt) {
    lastInputFrame = input.sample(MATCH_CONFIG.fixedDt);
    stepSimulation(lastInputFrame, MATCH_CONFIG.fixedDt);
    accumulator -= MATCH_CONFIG.fixedDt;
  }

  renderer.render(state, lastInputFrame, frameDt);
  hud.updateScoreboard(state);
  const activePlayer = state.players.find((p) => p.id === state.controlledPlayerId) || state.players[4];
  hud.updatePlayerCard(activePlayer, lastInputFrame?.shotCharge || 0, state.demoMode);
  hud.updateControlButtons(audio.isMuted(), state.demoMode, state.paused);

  requestAnimationFrame(frameLoop);
}

requestAnimationFrame(frameLoop);
