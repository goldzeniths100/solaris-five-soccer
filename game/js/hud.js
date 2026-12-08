// Broadcast HUD controller: scoreboard, clock, commentary, active player card, and match overlays.

import { MATCH_CONFIG, TEAMS } from './config.js';

export function createHud() {
  const el = {
    homeScore: document.getElementById('home-score'),
    awayScore: document.getElementById('away-score'),
    matchHalf: document.getElementById('match-half'),
    matchClock: document.getElementById('match-clock'),
    commentaryBanner: document.getElementById('commentary-banner'),
    commentaryTag: document.getElementById('commentary-tag'),
    commentaryText: document.getElementById('commentary-text'),
    playerNum: document.getElementById('active-player-num'),
    playerName: document.getElementById('active-player-name'),
    playerRole: document.getElementById('active-player-role'),
    modeBadge: document.getElementById('mode-badge'),
    staminaPct: document.getElementById('stamina-pct'),
    staminaFill: document.getElementById('stamina-fill'),
    powerPct: document.getElementById('power-pct'),
    powerFill: document.getElementById('power-fill'),
    btnMute: document.getElementById('btn-mute'),
    btnDemo: document.getElementById('btn-demo'),
    btnPause: document.getElementById('btn-pause'),
    goalOverlay: document.getElementById('goal-overlay'),
    goalCard: document.querySelector('#goal-overlay .goal-card'),
    goalKicker: document.getElementById('goal-kicker'),
    goalScorer: document.getElementById('goal-scorer'),
    titleOverlay: document.getElementById('title-overlay'),
    fulltimeOverlay: document.getElementById('fulltime-overlay'),
    ftBadge: document.getElementById('ft-badge'),
    ftHeadline: document.getElementById('ft-headline'),
    ftHomeScore: document.getElementById('ft-home-score'),
    ftAwayScore: document.getElementById('ft-away-score'),
    statHomePoss: document.getElementById('stat-home-poss'),
    statAwayPoss: document.getElementById('stat-away-poss'),
    statHomeShots: document.getElementById('stat-home-shots'),
    statAwayShots: document.getElementById('stat-away-shots'),
    statHomePasses: document.getElementById('stat-home-passes'),
    statAwayPasses: document.getElementById('stat-away-passes'),
    statHomeTackles: document.getElementById('stat-home-tackles'),
    statAwayTackles: document.getElementById('stat-away-tackles'),
  };

  let commentaryTimer = 0;

  function formatMatchClock(matchSeconds) {
    const totalMatchMins = (matchSeconds / (MATCH_CONFIG.halfDurationSec * 2)) * 90;
    const mins = Math.min(90, Math.floor(totalMatchMins));
    const secs = Math.floor((totalMatchMins - Math.floor(totalMatchMins)) * 60);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function updateScoreboard(state) {
    el.homeScore.textContent = String(state.score.home);
    el.awayScore.textContent = String(state.score.away);
    el.matchClock.textContent = formatMatchClock(state.matchClockSec);

    if (state.phase === 'halftime') {
      el.matchHalf.textContent = 'HT';
    } else if (state.phase === 'fulltime') {
      el.matchHalf.textContent = 'FT';
    } else {
      el.matchHalf.textContent = state.half === 1 ? '1ST' : '2ND';
    }
  }

  function updatePlayerCard(player, shotCharge, demoMode) {
    if (!player) return;
    el.playerNum.textContent = String(player.num);
    el.playerName.textContent = player.name;
    el.playerRole.textContent = player.role;
    el.modeBadge.textContent = demoMode ? 'DEMO' : 'PLAY';

    const stam = Math.round(player.stamina);
    el.staminaPct.textContent = `${stam}%`;
    el.staminaFill.style.width = `${stam}%`;

    const pwr = Math.round((shotCharge || 0) * 100);
    el.powerPct.textContent = `${pwr}%`;
    el.powerFill.style.width = `${pwr}%`;
  }

  function updateControlButtons(muted, demoMode, paused) {
    el.btnMute.textContent = muted ? 'SFX OFF' : 'SFX ON';
    el.btnMute.classList.toggle('active', !muted);
    el.btnDemo.classList.toggle('active', demoMode);
    el.btnPause.textContent = paused ? 'RESUME' : 'PAUSE';
    el.btnPause.classList.toggle('active', paused);
  }

  function showCommentary(tag, text, duration = 2.8) {
    el.commentaryTag.textContent = tag;
    el.commentaryText.textContent = text;
    el.commentaryBanner.classList.remove('hidden');
    commentaryTimer = duration;
  }

  function tickCommentary(dt) {
    if (commentaryTimer > 0) {
      commentaryTimer -= dt;
      if (commentaryTimer <= 0) {
        el.commentaryBanner.classList.add('hidden');
      }
    }
  }

  function showGoalOverlay(teamKey, scorer, matchMinute) {
    const team = TEAMS[teamKey];
    el.goalCard.classList.toggle('away-goal', teamKey === 'away');
    el.goalKicker.textContent = `${team.name} SCORES!`;
    const scorerLabel = scorer ? `#${scorer.num} ${scorer.name}` : team.code;
    el.goalScorer.textContent = `${scorerLabel} • ${Math.max(1, matchMinute)}'`;
    el.goalOverlay.classList.remove('hidden');
  }

  function hideGoalOverlay() {
    el.goalOverlay.classList.add('hidden');
  }

  function showTitleOverlay() {
    el.titleOverlay.classList.remove('hidden');
    el.fulltimeOverlay.classList.add('hidden');
    el.goalOverlay.classList.add('hidden');
  }

  function hideTitleOverlay() {
    el.titleOverlay.classList.add('hidden');
  }

  function showFullTimeOverlay(state) {
    const { score, stats } = state;
    el.ftBadge.textContent = 'FULL TIME • 90:00';
    if (score.home > score.away) {
      el.ftHeadline.textContent = 'SOLARIS FC VICTORY';
    } else if (score.away > score.home) {
      el.ftHeadline.textContent = 'COBALT ATHLETIC VICTORY';
    } else {
      el.ftHeadline.textContent = 'FLOODLIGHT DRAW';
    }

    el.ftHomeScore.textContent = String(score.home);
    el.ftAwayScore.textContent = String(score.away);

    const totalPoss = stats.possession.home + stats.possession.away;
    const homePoss = totalPoss > 0 ? Math.round((stats.possession.home / totalPoss) * 100) : 50;
    const awayPoss = 100 - homePoss;

    el.statHomePoss.textContent = `${homePoss}%`;
    el.statAwayPoss.textContent = `${awayPoss}%`;
    el.statHomeShots.textContent = `${stats.shots.home} (${stats.shotsOnTarget.home})`;
    el.statAwayShots.textContent = `${stats.shots.away} (${stats.shotsOnTarget.away})`;
    el.statHomePasses.textContent = String(stats.passes.home);
    el.statAwayPasses.textContent = String(stats.passes.away);
    el.statHomeTackles.textContent = String(stats.tackles.home);
    el.statAwayTackles.textContent = String(stats.tackles.away);

    el.fulltimeOverlay.classList.remove('hidden');
  }

  function hideFullTimeOverlay() {
    el.fulltimeOverlay.classList.add('hidden');
  }

  return {
    updateScoreboard,
    updatePlayerCard,
    updateControlButtons,
    showCommentary,
    tickCommentary,
    showGoalOverlay,
    hideGoalOverlay,
    showTitleOverlay,
    hideTitleOverlay,
    showFullTimeOverlay,
    hideFullTimeOverlay,
  };
}
