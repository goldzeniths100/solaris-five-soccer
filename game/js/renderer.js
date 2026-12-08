// Broadcast 2.5D stadium renderer: tiered bleachers with aisles, corner floodlight towers, LED boards,
// 4-sided animated crowd with scarves & confetti, 3D goals with net ripple, directional players,
// rising 3D ball with tapered motion ribbon, and turf kick particles.

import { CANVAS_HEIGHT, CANVAS_WIDTH, GOAL, PHYSICS, PITCH, PLAYER_TUNING, TEAMS } from './config.js';

function createSpectators() {
  const spectators = [];
  const paletteHome = ['#f59e0b', '#fbbf24', '#fde68a', '#1e293b', '#f8fafc'];
  const paletteAway = ['#0284c7', '#38bdf8', '#fb7185', '#f8fafc', '#0f172a'];
  const skinTones = ['#f1cfa8', '#e2b98e', '#c99768', '#9e6b43', '#f5d7b8'];

  const addHorizontalStand = (x0, y0, cols, rows, dx, dy, teamBias, aisleEvery) => {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        // Leave clean concrete stairway aisles
        if (aisleEvery && c > 2 && c < cols - 3 && c % aisleEvery === 0) continue;
        const seed = (r * 37 + c * 17 + Math.round(x0 + y0)) % 97;
        const isHome = teamBias === 'home' ? seed % 5 !== 0 : teamBias === 'away' ? seed % 5 === 0 : c < cols * 0.5;
        const colors = isHome ? paletteHome : paletteAway;
        spectators.push({
          x: x0 + c * dx + ((r % 2) * dx * 0.32),
          y: y0 + r * dy,
          color: colors[seed % colors.length],
          skin: skinTones[seed % skinTones.length],
          scarfColor: isHome ? '#f59e0b' : '#38bdf8',
          phase: (seed * 0.31) % (Math.PI * 2),
          hasScarf: seed % 3 === 0,
          flashOffset: seed % 19,
          team: isHome ? 'home' : 'away',
        });
      }
    }
  };

  const addVerticalStand = (x0, y0, cols, rows, dx, dy, teamBias, aisleEvery) => {
    for (let r = 0; r < rows; r++) {
      if (aisleEvery && r > 2 && r < rows - 3 && r % aisleEvery === 0) continue;
      for (let c = 0; c < cols; c++) {
        const seed = (r * 41 + c * 19 + Math.round(x0 + y0)) % 97;
        const isHome = teamBias === 'home' ? seed % 6 !== 0 : seed % 6 === 0;
        const colors = isHome ? paletteHome : paletteAway;
        spectators.push({
          x: x0 + c * dx,
          y: y0 + r * dy + ((c % 2) * dy * 0.32),
          color: colors[seed % colors.length],
          skin: skinTones[seed % skinTones.length],
          scarfColor: isHome ? '#f59e0b' : '#38bdf8',
          phase: (seed * 0.29) % (Math.PI * 2),
          hasScarf: seed % 3 === 0,
          flashOffset: seed % 17,
          team: isHome ? 'home' : 'away',
        });
      }
    }
  };

  // Top stand (y = 14..52, 3 compact tiers)
  addHorizontalStand(126, 15, 62, 3, 16.6, 16, 'mix', 12);
  // Bottom stand (y = 594..638, 3 tiers cleanly above bottom HUD bar)
  addHorizontalStand(126, 598, 62, 3, 16.6, 17, 'mix', 12);
  // Left (Home end) stand (x = 16..68, cleanly behind left goal net at x=100)
  addVerticalStand(18, 94, 3, 22, 20, 21, 'home', 7);
  // Right (Away end) stand (x = 1212..1264, cleanly behind right goal net at x=1180)
  addVerticalStand(1214, 94, 3, 22, 20, 21, 'away', 7);

  return spectators;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const spectators = createSpectators();
  const confetti = [];
  const turfParticles = [];
  let flashAlpha = 0;
  let cameraZoom = 1;

  function spawnKickBurst(x, y, dirX, dirY, power = 0.5, isShot = false) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const count = isShot ? 14 : 7;
    const baseAngle = Math.atan2(dirY || 0, dirX || 1);
    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - 0.5) * (isShot ? 1.5 : 2.4);
      const a = baseAngle + Math.PI + spread;
      const spd = (35 + Math.random() * 95) * (0.6 + power * 0.7);
      const isSpark = isShot && i % 3 === 0;
      turfParticles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - (12 + Math.random() * 24),
        size: isSpark ? 3.2 : 2.2 + Math.random() * 2.2,
        color: isSpark ? '#fde047' : i % 2 === 0 ? '#4ade80' : '#dcfce7',
        life: 0.28 + Math.random() * 0.24,
        maxLife: 0.52,
      });
    }
  }

  function triggerGoalCelebration(teamKey) {
    flashAlpha = 0.46;
    cameraZoom = 1.032;
    const colors = teamKey === 'home'
      ? ['#f59e0b', '#fde047', '#ffffff', '#fb923c', '#fef08a']
      : ['#0284c7', '#38bdf8', '#fb7185', '#ffffff', '#7dd3fc'];

    const goalX = teamKey === 'home' ? PITCH.right : PITCH.left;
    const launchDir = teamKey === 'home' ? -1 : 1;

    // Explosive confetti cannons from goal mouth & both corners
    for (let i = 0; i < 170; i++) {
      const originY = i < 110
        ? PITCH.centerY + (Math.random() - 0.5) * 260
        : i < 140
          ? PITCH.top + 10
          : PITCH.bottom - 10;
      confetti.push({
        x: goalX + (Math.random() - 0.5) * 80,
        y: originY,
        vx: launchDir * (60 + Math.random() * 210) + (Math.random() - 0.5) * 140,
        vy: -130 - Math.random() * 240,
        size: 4.5 + Math.random() * 4.5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 12,
        color: colors[i % colors.length],
        life: 2.3 + Math.random() * 1.2,
      });
    }
  }

  function updateEffects(dt) {
    if (flashAlpha > 0) flashAlpha = Math.max(0, flashAlpha - dt * 1.25);
    cameraZoom += (1 - cameraZoom) * Math.min(1, dt * 3.4);

    for (let i = confetti.length - 1; i >= 0; i--) {
      const p = confetti[i];
      p.vy += 260 * dt;
      p.vx *= 0.988;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      p.life -= dt;
      if (p.life <= 0) confetti.splice(i, 1);
    }

    for (let i = turfParticles.length - 1; i >= 0; i--) {
      const p = turfParticles[i];
      p.vy += 120 * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) turfParticles.splice(i, 1);
    }
  }

  function drawCornerTower(x, y, aimX, aimY) {
    ctx.save();
    ctx.translate(x, y);

    // Corner concrete deck
    ctx.fillStyle = '#182638';
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Steel truss mast base
    const angle = Math.atan2(aimY - y, aimX - x);
    ctx.rotate(angle);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-16, -15, 22, 30);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2;
    ctx.strokeRect(-16, -15, 22, 30);

    // Cross-bracing truss lines
    ctx.beginPath();
    ctx.moveTo(-16, -15);
    ctx.lineTo(6, 15);
    ctx.moveTo(-16, 15);
    ctx.lineTo(6, -15);
    ctx.stroke();

    // Floodlight bank housing
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(4, -17, 9, 34);

    // 6 glowing LED floodlight bulbs
    for (let r = -1; r <= 1; r++) {
      ctx.fillStyle = '#fffbeb';
      ctx.beginPath();
      ctx.arc(10, r * 10, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawLedBoards(time, isGoalPhase) {
    const label = isGoalPhase
      ? 'GOAL!   •   SOLARIS ARENA   •   GOAL!   •   FLOODLIGHT CUP   •   '
      : 'SOLARIS ARENA   •   FLOODLIGHT CUP   •   FAIR PLAY   •   ';

    const topY = PITCH.top - 18;
    const botY = PITCH.bottom + 7;
    const boardH = 11;

    for (const by of [topY, botY]) {
      ctx.fillStyle = '#09111f';
      ctx.fillRect(PITCH.left - 8, by, PITCH.width + 16, boardH);

      ctx.fillStyle = isGoalPhase ? '#fde047' : 'rgba(245, 158, 11, 0.72)';
      ctx.fillRect(PITCH.left - 8, by, PITCH.width + 16, 1.5);
      ctx.fillStyle = isGoalPhase ? '#38bdf8' : 'rgba(56, 189, 248, 0.55)';
      ctx.fillRect(PITCH.left - 8, by + boardH - 1.5, PITCH.width + 16, 1.5);

      const innerX = PITCH.left - 6;
      const innerY = by + 1.5;
      const innerW = PITCH.width + 12;
      const innerH = boardH - 3;

      ctx.save();
      ctx.beginPath();
      ctx.rect(innerX, innerY, innerW, innerH);
      ctx.clip();

      ctx.font = '800 8px "Segoe UI", sans-serif';
      ctx.fillStyle = isGoalPhase ? '#fef08a' : '#e2e8f0';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      const scroll = (time * (isGoalPhase ? 90 : 34)) % 270;
      for (let x = PITCH.left - 270; x < PITCH.right + 270; x += 270) {
        ctx.fillText(label, x - scroll, by + boardH * 0.54);
      }
      ctx.restore();
    }

    // Side LED accent boards above & below each goal
    const leftBoardX = PITCH.left - GOAL.depth - 14;
    const rightBoardX = PITCH.right + GOAL.depth + 6;
    const segTopH = GOAL.top - PITCH.top - 10;
    const segBotY = GOAL.bottom + 10;
    const segBotH = PITCH.bottom - segBotY;

    for (const bx of [leftBoardX, rightBoardX]) {
      for (const [sy, sh] of [[PITCH.top, segTopH], [segBotY, segBotH]]) {
        if (sh <= 4) continue;
        ctx.fillStyle = '#09111f';
        ctx.fillRect(bx, sy, 8, sh);
        ctx.fillStyle = bx < PITCH.centerX ? 'rgba(245, 158, 11, 0.78)' : 'rgba(56, 189, 248, 0.78)';
        ctx.fillRect(bx + (bx < PITCH.centerX ? 6 : 0), sy, 2, sh);
      }
    }
  }

  function drawStadiumAndCrowd(time, excitement, isGoalPhase) {
    // Deep stadium outer shell
    ctx.fillStyle = '#070e17';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Concrete tiered stand bowls (stopping cleanly above bottom HUD bar at y=654)
    ctx.fillStyle = '#121e2e';
    ctx.fillRect(8, 6, CANVAS_WIDTH - 16, 646);

    // Horizontal bleacher tier lines (Top & Bottom stands)
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1.5;
    for (const y of [22, 38, 54, 592, 610, 628, 646]) {
      ctx.beginPath();
      ctx.moveTo(96, y);
      ctx.lineTo(CANVAS_WIDTH - 96, y);
      ctx.stroke();
    }

    // Vertical bleacher tier lines (Left & Right stands)
    for (const x of [28, 48, 68, 1212, 1232, 1252]) {
      ctx.beginPath();
      ctx.moveTo(x, 76);
      ctx.lineTo(x, 570);
      ctx.stroke();
    }

    // Concrete stair aisles in Top & Bottom stands
    ctx.fillStyle = '#1b2b3f';
    for (let c = 12; c < 60; c += 12) {
      const ax = 126 + c * 16.6 - 5;
      ctx.fillRect(ax, 8, 12, 52);
      ctx.fillRect(ax, 588, 12, 62);
    }
    // Concrete stair aisles in Left & Right stands
    for (let r = 7; r < 21; r += 7) {
      const ay = 94 + r * 21 - 5;
      ctx.fillRect(10, ay, 72, 12);
      ctx.fillRect(CANVAS_WIDTH - 82, ay, 72, 12);
    }

    // Dark turf perimeter apron (generous clearance for 3D goals & corner flags)
    ctx.fillStyle = '#0d261d';
    ctx.fillRect(PITCH.left - 58, PITCH.top - 22, PITCH.width + 116, PITCH.height + 44);

    // Subtle stadium perimeter retaining wall border
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(PITCH.left - 58, PITCH.top - 22, PITCH.width + 116, PITCH.height + 44);

    // Sleek bottom broadcast HUD fascia bar (y = 654..720)
    ctx.fillStyle = '#060c14';
    ctx.fillRect(0, 654, CANVAS_WIDTH, CANVAS_HEIGHT - 654);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.28)';
    ctx.fillRect(0, 654, CANVAS_WIDTH, 1.5);

    // Perimeter LED advertising boards
    drawLedBoards(time, isGoalPhase);

    // Corner floodlight towers filling all 4 corners
    drawCornerTower(44, 42, PITCH.centerX, PITCH.centerY);
    drawCornerTower(CANVAS_WIDTH - 44, 42, PITCH.centerX, PITCH.centerY);
    drawCornerTower(44, 616, PITCH.centerX, PITCH.centerY);
    drawCornerTower(CANVAS_WIDTH - 44, 616, PITCH.centerX, PITCH.centerY);

    // Animated spectators
    const bounceAmp = isGoalPhase ? 5.6 : 0.7 + excitement * 2.2;
    const bounceSpeed = isGoalPhase ? 13.5 : 3.2 + excitement * 4.5;

    for (const s of spectators) {
      const bounce = Math.abs(Math.sin(time * bounceSpeed + s.phase)) * bounceAmp;
      const sy = s.y - bounce;

      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.beginPath();
      ctx.arc(s.x, s.y + 3, 4.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, sy, 4.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = s.skin;
      ctx.beginPath();
      ctx.arc(s.x, sy - 4, 2.4, 0, Math.PI * 2);
      ctx.fill();

      // Waving team scarves during excitement or GOAL!
      if (s.hasScarf && (excitement > 0.42 || isGoalPhase)) {
        const wave = Math.sin(time * (isGoalPhase ? 14 : 9) + s.phase) * (isGoalPhase ? 5.5 : 3.8);
        ctx.strokeStyle = s.scarfColor;
        ctx.lineWidth = isGoalPhase ? 2.4 : 1.9;
        ctx.beginPath();
        ctx.moveTo(s.x - 4.5, sy - 6);
        ctx.lineTo(s.x + 4.5 + wave, sy - (isGoalPhase ? 11.5 : 9.5));
        ctx.stroke();
      }

      // Camera strobe flashes in the stands
      if ((isGoalPhase || excitement > 0.55) && Math.sin(time * 9.5 + s.flashOffset * 3.7) > (isGoalPhase ? 0.96 : 0.985)) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.beginPath();
        ctx.arc(s.x, sy - 3, 5.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawPitch(time) {
    // Mowed grass stripes
    const stripeW = PITCH.width / PITCH.stripeCount;
    for (let i = 0; i < PITCH.stripeCount; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#157347' : '#198754';
      ctx.fillRect(PITCH.left + i * stripeW, PITCH.top, stripeW + 0.5, PITCH.height);
    }

    // Subtle realistic turf wear around goalmouths, penalty spots & center spot
    const wearSpots = [
      { x: PITCH.left + 22, y: PITCH.centerY, rx: 30, ry: 52, alpha: 0.14 },
      { x: PITCH.right - 22, y: PITCH.centerY, rx: 30, ry: 52, alpha: 0.14 },
      { x: PITCH.left + PITCH.penaltySpotOffset, y: PITCH.centerY, rx: 14, ry: 14, alpha: 0.11 },
      { x: PITCH.right - PITCH.penaltySpotOffset, y: PITCH.centerY, rx: 14, ry: 14, alpha: 0.11 },
      { x: PITCH.centerX, y: PITCH.centerY, rx: 18, ry: 18, alpha: 0.09 },
    ];
    for (const w of wearSpots) {
      const wg = ctx.createRadialGradient(w.x, w.y, 2, w.x, w.y, Math.max(w.rx, w.ry));
      wg.addColorStop(0, `rgba(120, 102, 54, ${w.alpha})`);
      wg.addColorStop(1, 'rgba(120, 102, 54, 0)');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.ellipse(w.x, w.y, w.rx, w.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle turf radial highlight
    const turfGrad = ctx.createRadialGradient(
      PITCH.centerX, PITCH.centerY, 40,
      PITCH.centerX, PITCH.centerY, PITCH.width * 0.62
    );
    turfGrad.addColorStop(0, 'rgba(255, 255, 255, 0.06)');
    turfGrad.addColorStop(1, 'rgba(0, 0, 0, 0.16)');
    ctx.fillStyle = turfGrad;
    ctx.fillRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);

    // Crisp white pitch markings
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.88)';
    ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
    ctx.lineWidth = 2.5;

    // Outer boundary
    ctx.strokeRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);

    // Halfway line & center circle
    ctx.beginPath();
    ctx.moveTo(PITCH.centerX, PITCH.top);
    ctx.lineTo(PITCH.centerX, PITCH.bottom);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(PITCH.centerX, PITCH.centerY, PITCH.centerCircleRadius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(PITCH.centerX, PITCH.centerY, 4, 0, Math.PI * 2);
    ctx.fill();

    // Penalty & 6-yard boxes (Left & Right)
    const penTop = PITCH.centerY - PITCH.penaltyAreaHeight * 0.5;
    const goalBoxTop = PITCH.centerY - PITCH.goalAreaHeight * 0.5;

    ctx.strokeRect(PITCH.left, penTop, PITCH.penaltyAreaWidth, PITCH.penaltyAreaHeight);
    ctx.strokeRect(PITCH.left, goalBoxTop, PITCH.goalAreaWidth, PITCH.goalAreaHeight);

    ctx.strokeRect(PITCH.right - PITCH.penaltyAreaWidth, penTop, PITCH.penaltyAreaWidth, PITCH.penaltyAreaHeight);
    ctx.strokeRect(PITCH.right - PITCH.goalAreaWidth, goalBoxTop, PITCH.goalAreaWidth, PITCH.goalAreaHeight);

    // Penalty spots & arcs
    const leftSpotX = PITCH.left + PITCH.penaltySpotOffset;
    const rightSpotX = PITCH.right - PITCH.penaltySpotOffset;
    ctx.beginPath();
    ctx.arc(leftSpotX, PITCH.centerY, 3.5, 0, Math.PI * 2);
    ctx.arc(rightSpotX, PITCH.centerY, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(leftSpotX, PITCH.centerY, 64, -0.68, 0.68);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(rightSpotX, PITCH.centerY, 64, Math.PI - 0.68, Math.PI + 0.68);
    ctx.stroke();

    // Corner arcs & animated waving corner flags
    const corners = [
      { x: PITCH.left, y: PITCH.top, a0: 0, a1: Math.PI * 0.5, color: '#f59e0b' },
      { x: PITCH.right, y: PITCH.top, a0: Math.PI * 0.5, a1: Math.PI, color: '#38bdf8' },
      { x: PITCH.right, y: PITCH.bottom, a0: Math.PI, a1: Math.PI * 1.5, color: '#38bdf8' },
      { x: PITCH.left, y: PITCH.bottom, a0: Math.PI * 1.5, a1: Math.PI * 2, color: '#f59e0b' },
    ];
    for (const c of corners) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, PITCH.cornerRadius, c.a0, c.a1);
      ctx.stroke();

      // Flag pole & waving pennant
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x, c.y - 16);
      ctx.stroke();

      const flutter = Math.sin(time * 6 + c.x) * 3;
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y - 16);
      ctx.lineTo(c.x + 11, c.y - 13 + flutter * 0.5);
      ctx.lineTo(c.x, c.y - 9);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.88)';
      ctx.lineWidth = 2.5;
    }
  }

  function drawGoal(side, netState) {
    const isLeft = side === 'left';
    const lineX = isLeft ? PITCH.left : PITCH.right;
    const backX = isLeft ? PITCH.left - GOAL.depth : PITCH.right + GOAL.depth;
    const topY = GOAL.top;
    const botY = GOAL.bottom;
    const barOffsetZ = GOAL.crossbarHeight * 0.52;

    // Net ripple displacement
    const ripple = netState.energy;
    const phase = netState.phase;

    // Turf shadow inside goal
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.fillRect(Math.min(lineX, backX), topY, GOAL.depth, GOAL.width);

    // Rippling mesh net lines (brightens on goal impact)
    ctx.strokeStyle = ripple > 0.15
      ? `rgba(255, 255, 255, ${Math.min(0.85, 0.48 + ripple * 0.32)})`
      : 'rgba(226, 232, 240, 0.44)';
    ctx.lineWidth = ripple > 0.15 ? 1.4 : 1.1;

    const rows = 9;
    for (let r = 0; r <= rows; r++) {
      const t = r / rows;
      const y = topY + t * GOAL.width;
      const distFactor = Math.max(0, 1 - Math.abs(y - netState.impactY) / 72);
      const bulge = ripple * distFactor * Math.sin(phase + t * 5) * 12 * (isLeft ? -1 : 1);

      ctx.beginPath();
      ctx.moveTo(lineX, y - barOffsetZ * 0.42);
      ctx.quadraticCurveTo((lineX + backX) * 0.5 + bulge, y - barOffsetZ * 0.25, backX + bulge * 0.7, y);
      ctx.stroke();
    }

    const cols = 5;
    for (let c = 1; c <= cols; c++) {
      const t = c / cols;
      const xBase = lineX + (backX - lineX) * t;
      ctx.beginPath();
      for (let r = 0; r <= rows; r++) {
        const y = topY + (r / rows) * GOAL.width;
        const distFactor = Math.max(0, 1 - Math.abs(y - netState.impactY) / 72);
        const bulge = ripple * distFactor * t * Math.sin(phase + r) * 11 * (isLeft ? -1 : 1);
        if (r === 0) ctx.moveTo(xBase + bulge, y - barOffsetZ * (1 - t) * 0.52);
        else ctx.lineTo(xBase + bulge, y - barOffsetZ * (1 - t) * 0.52);
      }
      ctx.stroke();
    }

    // Back frame
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.72)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(backX, topY);
    ctx.lineTo(backX, botY);
    ctx.moveTo(lineX, topY);
    ctx.lineTo(backX, topY);
    ctx.moveTo(lineX, botY);
    ctx.lineTo(backX, botY);
    ctx.stroke();

    // 3D elevated crossbar & goalposts
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(lineX, topY);
    ctx.lineTo(lineX, topY - barOffsetZ);
    ctx.lineTo(lineX, botY - barOffsetZ);
    ctx.lineTo(lineX, botY);
    ctx.stroke();

    // Post caps
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(lineX, topY, GOAL.postRadius, 0, Math.PI * 2);
    ctx.arc(lineX, botY, GOAL.postRadius, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlayer(p, isActive, isManualControl, isPassTarget, shotCharge, aimDir) {
    const kit = TEAMS[p.team].kit;
    const jersey = p.isGK ? kit.gkJersey : kit.jersey;
    const accent = p.isGK ? (kit.gkAccent || kit.jerseyAccent) : kit.jerseyAccent;
    const shorts = p.isGK ? kit.gkShorts : kit.shorts;
    const numColor = p.isGK ? kit.gkNumber : kit.number;
    const speed = Math.hypot(p.vx, p.vy);
    const stride = speed > 14 ? Math.sin(p.stridePhase) * 6.5 : 0;
    const kickOffset = p.kickAnim > 0 ? Math.sin((p.kickAnim / 0.24) * Math.PI) * 7.5 : 0;
    const facing = Number.isFinite(p.facing) ? p.facing : 0;

    ctx.save();
    ctx.translate(p.x, p.y);

    // Active player bright gold/white selection ring + diegetic stamina/power arcs + aim chevron
    if (isActive) {
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.35)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 1, PLAYER_TUNING.radius + 6.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 1, PLAYER_TUNING.radius + 5.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 1, PLAYER_TUNING.radius + 3.5, 0, Math.PI * 2);
      ctx.stroke();

      // Diegetic stamina arc underneath
      const stamFrac = Math.max(0, Math.min(1, p.stamina / 100));
      ctx.strokeStyle = stamFrac > 0.35 ? '#22c55e' : '#ef4444';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(0, 1, PLAYER_TUNING.radius + 10.5, Math.PI * 0.22, Math.PI * 0.22 + Math.PI * 0.56 * stamFrac);
      ctx.stroke();

      // Shot power charge arc above
      if (shotCharge > 0.02) {
        ctx.strokeStyle = shotCharge > 0.72 ? '#ef4444' : '#facc15';
        ctx.lineWidth = 3.8;
        ctx.beginPath();
        ctx.arc(0, 1, PLAYER_TUNING.radius + 10.5, -Math.PI * 0.78, -Math.PI * 0.78 + Math.PI * 0.56 * shotCharge);
        ctx.stroke();
      }

      // Crisp directional aim chevron
      if (isManualControl) {
        const ax = aimDir ? aimDir.x : Math.cos(facing);
        const ay = aimDir ? aimDir.y : Math.sin(facing);
        const arrowDist = PLAYER_TUNING.radius + 14;
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(ax * (arrowDist + 8.5), ay * (arrowDist + 8.5));
        ctx.lineTo(ax * arrowDist - ay * 5.2, ay * arrowDist + ax * 5.2);
        ctx.lineTo(ax * (arrowDist + 2.2), ay * (arrowDist + 2.2));
        ctx.lineTo(ax * arrowDist + ay * 5.2, ay * arrowDist - ax * 5.2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else if (isPassTarget) {
      // Warm gold dashed pass target ring (never opponent cyan)
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.72)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(0, 1, PLAYER_TUNING.radius + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Ground drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.beginPath();
    ctx.ellipse(1.5, 6.5, 13, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rotate athletic player silhouette toward p.facing
    ctx.save();
    ctx.rotate(facing);

    if (p.isGK && p.diveTimer > 0) {
      ctx.scale(1.22, 0.92);
    }

    // Animated stepping boots/cleats + socks (local +X is forward)
    const leftBootX = stride + kickOffset;
    const rightBootX = -stride;

    ctx.fillStyle = kit.socks || jersey;
    ctx.beginPath();
    ctx.ellipse(leftBootX * 0.7, -5.2, 4.5, 2.6, 0, 0, Math.PI * 2);
    ctx.ellipse(rightBootX * 0.7, 5.2, 4.5, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(leftBootX + 2, -5.2, 4.2, 2.3, 0, 0, Math.PI * 2);
    ctx.ellipse(rightBootX + 2, 5.2, 4.2, 2.3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Shorts / hips
    ctx.fillStyle = shorts;
    ctx.beginPath();
    ctx.ellipse(-2.5, 0, 7.5, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Swinging arms / sleeves
    const armSwing = -stride * 0.55;
    ctx.fillStyle = jersey;
    ctx.beginPath();
    ctx.ellipse(armSwing, -11.5, 4.8, 3.2, 0.2, 0, Math.PI * 2);
    ctx.ellipse(-armSwing, 11.5, 4.8, 3.2, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // Hands (or bright GK gloves)
    ctx.fillStyle = p.isGK ? '#fde047' : '#ecc8a6';
    ctx.beginPath();
    ctx.arc(armSwing + 3.5, -12, p.isGK ? 3.2 : 2.3, 0, Math.PI * 2);
    ctx.arc(-armSwing + 3.5, 12, p.isGK ? 3.2 : 2.3, 0, Math.PI * 2);
    ctx.fill();

    // Athletic broad shoulders & torso jersey
    ctx.fillStyle = jersey;
    ctx.beginPath();
    ctx.ellipse(-1.2, 0, 8.8, 12.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.75)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Directional shoulder trim / sleeve stripe
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.ellipse(0, -9.8, 4.2, 2.3, 0, 0, Math.PI * 2);
    ctx.ellipse(0, 9.8, 4.2, 2.3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Directional head shifted forward (+X)
    ctx.fillStyle = '#ecc8a6';
    ctx.beginPath();
    ctx.arc(6.2, 0, 5.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Hair / trim on back of head
    ctx.fillStyle = p.num % 3 === 0 ? '#1e293b' : p.num % 3 === 1 ? '#451a03' : '#334155';
    ctx.beginPath();
    ctx.arc(5.1, 0, 4.9, Math.PI * 0.58, Math.PI * 1.42);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    // Upright jersey number centered cleanly on back/torso (never collides with forward head)
    const numX = -Math.cos(facing) * 3.2;
    const numY = -Math.sin(facing) * 3.2;
    ctx.font = p.num >= 10 ? 'bold 9.5px "Segoe UI", sans-serif' : '900 10px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = numColor;
    ctx.fillText(String(p.num), numX, numY);

    ctx.restore();
  }

  function drawTurfParticles() {
    for (const p of turfParticles) {
      const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.fillStyle = p.color;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawBall(ball) {
    // Guard finite coordinates & non-negative z so createRadialGradient NEVER throws
    const bx = Number.isFinite(ball.x) ? ball.x : PITCH.centerX;
    const by = Number.isFinite(ball.y) ? ball.y : PITCH.centerY;
    const z = Number.isFinite(ball.z) ? Math.max(0, ball.z) : 0;

    const drawX = bx;
    const drawY = by - z * 0.88;
    const r = Math.max(2, PHYSICS.ballRadius * (1 + Math.min(0.55, z * 0.012)));

    // Altitude-scaled ground shadow rendered BEFORE fiery motion ribbon so rising height reads unmistakably in 3D
    const shadowScale = Math.max(0.38, 1 - z / 115);
    const shadowX = bx + 3 + z * 0.18;
    const shadowY = by + 5 + z * 0.18;
    ctx.fillStyle = `rgba(0, 0, 0, ${0.46 * shadowScale})`;
    ctx.beginPath();
    ctx.ellipse(
      shadowX,
      shadowY,
      PHYSICS.ballRadius * 1.05 * shadowScale,
      PHYSICS.ballRadius * 0.58 * shadowScale,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Smooth tapered glowing motion ribbon on fast shots & passes
    if (ball.trail && ball.trail.length > 1) {
      const pts = [];
      for (let i = 0; i < ball.trail.length; i++) {
        const t = ball.trail[i];
        if (!Number.isFinite(t.x) || !Number.isFinite(t.y)) continue;
        const tz = Number.isFinite(t.z) ? Math.max(0, t.z) : 0;
        pts.push({ x: t.x, y: t.y - tz * 0.88 });
      }
      pts.push({ x: drawX, y: drawY });

      if (pts.length >= 2) {
        for (let i = 1; i < pts.length; i++) {
          const frac = i / (pts.length - 1);
          const p0 = pts[i - 1];
          const p1 = pts[i];

          ctx.strokeStyle = ball.isShot
            ? `rgba(249, 115, 22, ${frac * 0.45})`
            : `rgba(186, 230, 253, ${frac * 0.30})`;
          ctx.lineWidth = r * (0.45 + frac * 1.15);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();

          ctx.strokeStyle = ball.isShot
            ? `rgba(253, 224, 71, ${frac * 0.68})`
            : `rgba(255, 255, 255, ${frac * 0.45})`;
          ctx.lineWidth = r * (0.18 + frac * 0.55);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
      }
    }

    ctx.save();
    ctx.translate(drawX, drawY);

    // Subtle fiery aura on rising power shots
    if (ball.isShot && z > 8) {
      const auraGrad = ctx.createRadialGradient(0, 0, r * 0.6, 0, 0, r * 1.75);
      auraGrad.addColorStop(0, 'rgba(253, 224, 71, 0.35)');
      auraGrad.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.75, 0, Math.PI * 2);
      ctx.fill();
    }

    // Classic high-contrast soccer ball sphere
    const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.14, 0, 0, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.72, '#e2e8f0');
    grad.addColorStop(1, '#94a3b8');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Rotating pentagon spin pattern
    ctx.rotate(Number.isFinite(ball.rollAngle) ? ball.rollAngle : 0);
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72, r * 0.21, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawFloodlights() {
    const corners = [
      { x: 44, y: 42 },
      { x: CANVAS_WIDTH - 44, y: 42 },
      { x: 44, y: 616 },
      { x: CANVAS_WIDTH - 44, y: 616 },
    ];
    for (const c of corners) {
      const grad = ctx.createRadialGradient(c.x, c.y, 6, c.x, c.y, 280);
      grad.addColorStop(0, 'rgba(255, 250, 220, 0.22)');
      grad.addColorStop(0.35, 'rgba(255, 250, 220, 0.06)');
      grad.addColorStop(1, 'rgba(255, 250, 220, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(c.x, c.y, 280, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawAimReticle(inputFrame) {
    if (!inputFrame || !inputFrame.mouseActive) return;
    ctx.save();
    ctx.translate(inputFrame.mouseX, inputFrame.mouseY);
    ctx.strokeStyle = 'rgba(253, 230, 138, 0.75)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.moveTo(-13, 0);
    ctx.lineTo(-5, 0);
    ctx.moveTo(5, 0);
    ctx.lineTo(13, 0);
    ctx.moveTo(0, -13);
    ctx.lineTo(0, -5);
    ctx.moveTo(0, 5);
    ctx.lineTo(0, 13);
    ctx.stroke();
    ctx.restore();
  }

  function drawConfetti() {
    for (const p of confetti) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size * 0.5, -p.size * 0.3, p.size, p.size * 0.6);
      ctx.restore();
    }
  }

  function drawStatusBanner(title, subtitle) {
    ctx.save();
    ctx.fillStyle = 'rgba(7, 13, 22, 0.72)';
    ctx.fillRect(CANVAS_WIDTH * 0.5 - 190, CANVAS_HEIGHT * 0.5 - 48, 380, 96);
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.75)';
    ctx.lineWidth = 2;
    ctx.strokeRect(CANVAS_WIDTH * 0.5 - 190, CANVAS_HEIGHT * 0.5 - 48, 380, 96);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 28px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, CANVAS_WIDTH * 0.5, CANVAS_HEIGHT * 0.5 - 4);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 13px "Segoe UI", sans-serif';
    ctx.fillText(subtitle, CANVAS_WIDTH * 0.5, CANVAS_HEIGHT * 0.5 + 24);
    ctx.restore();
  }

  function render(state, inputFrame, dt) {
    updateEffects(dt);

    ctx.save();
    if (cameraZoom !== 1) {
      ctx.translate(PITCH.centerX, PITCH.centerY);
      ctx.scale(cameraZoom, cameraZoom);
      ctx.translate(-PITCH.centerX, -PITCH.centerY);
    }

    const isGoalPhase = state.phase === 'goal';
    drawStadiumAndCrowd(state.elapsedReal, state.excitement, isGoalPhase);
    drawPitch(state.elapsedReal);
    drawGoal('left', state.nets.left);
    drawGoal('right', state.nets.right);
    drawTurfParticles();

    // Depth-sort players by y-coordinate for clean 2.5D overlap
    const sortedPlayers = [...state.players].sort((a, b) => a.y - b.y);
    for (const p of sortedPlayers) {
      const isActive = p.id === state.controlledPlayerId;
      const isManualControl = !state.demoMode && isActive;
      const isPassTarget = state.ball.passTargetId === p.id;
      let aimDir = null;
      if (isManualControl && inputFrame) {
        if (inputFrame.mouseActive) {
          const dx = inputFrame.mouseX - p.x;
          const dy = inputFrame.mouseY - p.y;
          const len = Math.hypot(dx, dy);
          if (len > 4) aimDir = { x: dx / len, y: dy / len };
        } else if (Math.hypot(inputFrame.moveX, inputFrame.moveY) > 0.1) {
          aimDir = { x: inputFrame.moveX, y: inputFrame.moveY };
        }
      }
      drawPlayer(p, isActive, isManualControl, isPassTarget, isManualControl ? inputFrame?.shotCharge || 0 : 0, aimDir);
    }

    drawBall(state.ball);
    drawFloodlights();
    drawConfetti();

    if (!state.demoMode && state.phase === 'playing') {
      drawAimReticle(inputFrame);
    }

    if (flashAlpha > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${flashAlpha})`;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    }

    ctx.restore();

    if (state.phase === 'halftime') {
      drawStatusBanner('HALF TIME', 'Switching ends for the second half...');
    } else if (state.paused) {
      drawStatusBanner('MATCH PAUSED', 'Press P or click PAUSE to resume');
    }
  }

  return { render, triggerGoalCelebration, spawnKickBurst };
}
