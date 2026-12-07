// render.js — everything the eye sees: striped pitch, marked areas, goals,
// jumping crowd, numbered kits, ball with shadow and trail, scoreboard, banners.
function makeCrowd(world) {
  // Fixed crowd dots around the stands, seeded so every render is stable.
  const rng = makeRng(world.seed * 7 + 13);
  const dots = [];
  const bands = [
    { x0: 0, y0: 0, x1: CONFIG.VIEW_W, y1: CONFIG.PITCH_Y - 4 },
    { x0: 0, y0: CONFIG.PITCH_Y + CONFIG.PITCH_H + 4, x1: CONFIG.VIEW_W, y1: CONFIG.VIEW_H - CONFIG.FOOT_H },
    { x0: 0, y0: CONFIG.PITCH_Y, x1: CONFIG.PITCH_X - 6, y1: CONFIG.PITCH_Y + CONFIG.PITCH_H },
    { x0: CONFIG.PITCH_X + CONFIG.PITCH_W + 6, y0: CONFIG.PITCH_Y, x1: CONFIG.VIEW_W, y1: CONFIG.PITCH_Y + CONFIG.PITCH_H },
  ];
  const palette = ['#f87171', '#fbbf24', '#f8fafc', '#38bdf8', '#a78bfa', '#4ade80', '#f472b6'];
  for (const b of bands) {
    for (let x = b.x0 + 6; x < b.x1 - 4; x += 11) {
      for (let y = b.y0 + 6; y < b.y1 - 4; y += 11) {
        if (rng() < 0.82) dots.push({ x: x + rng() * 4, y: y + rng() * 4, c: palette[Math.floor(rng() * palette.length)], ph: rng() * Math.PI * 2 });
      }
    }
  }
  return dots;
}

function drawPitch(ctx, world) {
  const P = CONFIG;
  // Stands background.
  ctx.fillStyle = P.STAND;
  ctx.fillRect(0, P.HUD_H, P.VIEW_W, P.VIEW_H - P.HUD_H - P.FOOT_H);
  // Crowd dots; they jump when the crowd is excited after a goal.
  const t = world.crowdTime || 0;
  for (const d of world.crowd) {
    const jump = world.crowdExcite > 0 ? Math.abs(Math.sin(t * 9 + d.ph)) * 7 * world.crowdExcite : 0;
    ctx.fillStyle = d.c;
    ctx.fillRect(d.x, d.y - jump, 4, 4);
  }
  // Striped grass.
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? P.GRASS_A : P.GRASS_B;
    ctx.fillRect(P.PITCH_X + (i * P.PITCH_W) / stripes, P.PITCH_Y, P.PITCH_W / stripes + 1, P.PITCH_H);
  }
  // Goals (nets + posts) outside the touchlines.
  drawGoal(ctx, P.PITCH_X - P.GOAL_DEPTH, 'left');
  drawGoal(ctx, P.PITCH_X + P.PITCH_W, 'right');
  // Markings.
  ctx.strokeStyle = P.LINE;
  ctx.fillStyle = P.LINE;
  ctx.lineWidth = 3;
  ctx.strokeRect(P.PITCH_X, P.PITCH_Y, P.PITCH_W, P.PITCH_H);
  ctx.beginPath();
  ctx.moveTo(pitchCenterX(), P.PITCH_Y);
  ctx.lineTo(pitchCenterX(), P.PITCH_Y + P.PITCH_H);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(pitchCenterX(), pitchCenterY(), 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(pitchCenterX(), pitchCenterY(), 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, six-yard boxes, spots and arcs, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? P.PITCH_X : P.PITCH_X + P.PITCH_W;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(x0, x0 + dir * 150), pitchCenterY() - 92, 150, 184);
    ctx.strokeRect(Math.min(x0, x0 + dir * 62), pitchCenterY() - 52, 62, 104);
    ctx.beginPath();
    ctx.arc(x0 + dir * 108, pitchCenterY(), 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x0 + dir * 150, pitchCenterY(), 46, side === 0 ? -Math.PI / 3 : Math.PI * 2 / 3, side === 0 ? Math.PI / 3 : Math.PI * 4 / 3);
    ctx.stroke();
  }
  // Corner arcs.
  for (const [cx, cy, a0, a1] of [
    [P.PITCH_X, P.PITCH_Y, 0, Math.PI / 2],
    [P.PITCH_X + P.PITCH_W, P.PITCH_Y, Math.PI / 2, Math.PI],
    [P.PITCH_X + P.PITCH_W, P.PITCH_Y + P.PITCH_H, Math.PI, Math.PI * 1.5],
    [P.PITCH_X, P.PITCH_Y + P.PITCH_H, Math.PI * 1.5, Math.PI * 2],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, a0, a1);
    ctx.stroke();
  }
}

function drawGoal(ctx, x, side) {
  const top = goalTopY(), bottom = goalBottomY();
  const depth = CONFIG.GOAL_DEPTH;
  const x0 = side === 'left' ? x : x;
  // Net.
  ctx.fillStyle = 'rgba(248,250,252,0.16)';
  ctx.fillRect(side === 'left' ? x0 : x0, top, depth, bottom - top);
  ctx.strokeStyle = 'rgba(248,250,252,0.55)';
  ctx.lineWidth = 1;
  for (let gy = top; gy <= bottom; gy += 10) {
    ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(x0 + depth, gy); ctx.stroke();
  }
  for (let gx = 0; gx <= depth; gx += 10) {
    ctx.beginPath(); ctx.moveTo(x0 + gx, top); ctx.lineTo(x0 + gx, bottom); ctx.stroke();
  }
  // Posts (thick white).
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x0 + (side === 'left' ? depth - 4 : 0), top - 3, 4, 8);
  ctx.fillRect(x0 + (side === 'left' ? depth - 4 : 0), bottom - 5, 4, 8);
}

function drawPlayer(ctx, world, p) {
  const team = p.team === 'home' ? CONFIG.HOME : CONFIG.AWAY;
  const isControlled = world.players.indexOf(p) === world.controlled && p.team === 'home';
  const isControlled2 = world.twoPlayer && p.team === 'away' && world.players.indexOf(p) === 5 + world.controlledAway;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(p.x + 2, p.y + 4, CONFIG.PLAYER_R, CONFIG.PLAYER_R * 0.45, 0, 0, Math.PI * 2); ctx.fill();
  // Kit circle.
  ctx.beginPath();
  ctx.arc(p.x, p.y, CONFIG.PLAYER_R, 0, Math.PI * 2);
  ctx.fillStyle = team.shirt;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = team.trim;
  ctx.stroke();
  // Direction tick.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x + p.dirX * (CONFIG.PLAYER_R + 5), p.y + p.dirY * (CONFIG.PLAYER_R + 5));
  ctx.stroke();
  // Number.
  ctx.fillStyle = team.num;
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), p.x, p.y + 0.5);
  // Controlled ring + stamina bar.
  if (isControlled || isControlled2) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, CONFIG.PLAYER_R + 5, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = isControlled ? '#facc15' : '#f472b6';
    ctx.stroke();
    // Stamina bar above the player.
    const w = 34;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(p.x - w / 2, p.y - CONFIG.PLAYER_R - 13, w, 6);
    ctx.fillStyle = p.stamina > 30 ? '#4ade80' : '#f87171';
    ctx.fillRect(p.x - w / 2 + 1, p.y - CONFIG.PLAYER_R - 12, (w - 2) * (p.stamina / 100), 4);
  }
}

function drawBall(ctx, world) {
  const ball = world.ball;
  // Trail of the travelling ball.
  if (ball.trail.length > 2) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    const n = ball.trail.length;
    ctx.moveTo(ball.trail[n - 1].x, ball.trail[n - 1].y - ball.z);
    for (let i = n - 2; i >= Math.max(0, n - 12); i--) ctx.lineTo(ball.trail[i].x, ball.trail[i].y);
    ctx.stroke();
  }
  // Shadow shrinks as the ball rises.
  const h = ball.z;
  const shadowR = CONFIG.BALL_R * (1 - Math.min(0.45, h / 220));
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(ball.x, ball.y + 3, shadowR, shadowR * 0.5, 0, 0, Math.PI * 2); ctx.fill();
  // Ball, lifted by its height.
  const by = ball.y - h;
  ctx.beginPath();
  ctx.arc(ball.x, by, CONFIG.BALL_R, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#1e293b';
  ctx.stroke();
  ctx.fillStyle = '#1e293b';
  ctx.beginPath(); ctx.arc(ball.x, by, 2.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ball.x - 4, by - 3, 1.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ball.x + 4, by + 3, 1.4, 0, Math.PI * 2); ctx.fill();
}

function drawParticles(ctx, world) {
  for (const pt of world.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
  }
  ctx.globalAlpha = 1;
}

function drawHUD(ctx, world) {
  const P = CONFIG;
  // Top bar.
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, P.VIEW_W, P.HUD_H);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, P.HUD_H - 3, P.VIEW_W, 3);
  ctx.textBaseline = 'middle';
  // Home (left).
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillText(CONFIG.HOME.name, 18, P.HUD_H / 2 - 1);
  ctx.fillStyle = CONFIG.HOME.shirt;
  ctx.fillRect(150, 12, 14, 14);
  // Away (right).
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(CONFIG.AWAY.name, P.VIEW_W - 18, P.HUD_H / 2 - 1);
  ctx.fillStyle = CONFIG.AWAY.shirt;
  ctx.fillRect(P.VIEW_W - 168, 12, 14, 14);
  // Scoreboard centre: score + clock in a bright pill.
  const cx = P.VIEW_W / 2;
  ctx.fillStyle = '#f8fafc';
  roundRect(ctx, cx - 118, 5, 236, 36, 8);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${world.scoreHome}  -  ${world.scoreAway}`, cx - 52, P.HUD_H / 2 + 1);
  ctx.fillStyle = world.timeLeft <= 15 && world.phase === 'play' ? '#dc2626' : '#0f172a';
  ctx.font = 'bold 24px "Courier New", monospace';
  ctx.fillText(formatClock(world.timeLeft), cx + 62, P.HUD_H / 2 + 1);
  // Bottom bar: controls + status buttons.
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, P.VIEW_H - P.FOOT_H, P.VIEW_W, P.FOOT_H);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '15px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('WASD / Arrows move  •  SPACE pass  •  ENTER shoot  •  SHIFT sprint  •  Click pass / Right-click shoot  •  M mute', 16, P.VIEW_H - P.FOOT_H / 2 + 1);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#e2e8f0';
  const diff = CONFIG.DIFFICULTY_NAMES[world.difficulty];
  ctx.fillText(`[${world.twoPlayer ? '2 PLAYERS' : diff}]  ${world.muted ? '🔇 MUTED' : '♪ SOUND ON'}`, P.VIEW_W - 16, P.VIEW_H - P.FOOT_H / 2 + 1);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawGoalBanner(ctx, world) {
  const cx = CONFIG.VIEW_W / 2, cy = CONFIG.VIEW_H / 2 - 20;
  ctx.save();
  ctx.globalAlpha = Math.min(1, world.phaseMs / 150);
  const pop = 1 + Math.max(0, 0.25 - world.phaseMs / 1000) * 0.6;
  ctx.translate(cx, cy);
  ctx.scale(pop, pop);
  ctx.fillStyle = 'rgba(15,23,42,0.88)';
  roundRect(ctx, -230, -52, 460, 104, 16);
  ctx.fill();
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 54px Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('GOAL!', 0, -8);
  const team = world.goalTeam === 'home' ? CONFIG.HOME.name : CONFIG.AWAY.name;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillText(team + (world.goalScorer ? `  •  #${world.goalScorer.number}` : ''), 0, 30);
  ctx.restore();
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(2,20,8,0.72)';
  ctx.fillRect(0, CONFIG.HUD_H, CONFIG.VIEW_W, CONFIG.VIEW_H - CONFIG.HUD_H - CONFIG.FOOT_H);
  const cx = CONFIG.VIEW_W / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 46px Arial, sans-serif';
  ctx.fillText('HARBOR FC  vs  EMBER ROVERS', cx, 128);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillText('A complete 2-minute soccer match — pass, press, shoot, celebrate.', cx, 168);
  ctx.font = '17px Arial, sans-serif';
  ctx.fillStyle = '#dbeafe';
  ctx.fillText('Move: WASD / Arrows  •  Pass: SPACE or left click  •  Shoot: ENTER or right click  •  Sprint: SHIFT', cx, 208);
  ctx.fillText('Defending? Control switches to the player nearest the ball.  1/2/3 difficulty  •  T two players  •  M mute', cx, 234);
  ctx.fillStyle = '#4ade80';
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillText('Press ENTER or click to kick off', cx, 282);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '15px Arial, sans-serif';
  ctx.fillText('Harbor FC attacks right  •  Ember Rovers attacks left  •  First to lead when the whistle blows wins', cx, 318);
}

function drawFulltime(ctx, world) {
  ctx.fillStyle = 'rgba(2,20,8,0.78)';
  ctx.fillRect(0, CONFIG.HUD_H, CONFIG.VIEW_W, CONFIG.VIEW_H - CONFIG.HUD_H - CONFIG.FOOT_H);
  const cx = CONFIG.VIEW_W / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px Arial, sans-serif';
  ctx.fillText('FULL TIME', cx, 112);
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.fillStyle = '#facc15';
  ctx.fillText(`${CONFIG.HOME.name}  ${world.scoreHome} - ${world.scoreAway}  ${CONFIG.AWAY.name}`, cx, 162);
  const winner = world.scoreHome > world.scoreAway ? CONFIG.HOME.name
    : world.scoreAway > world.scoreHome ? CONFIG.AWAY.name : null;
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(winner ? `${winner} win the match!` : 'A hard-fought draw.', cx, 198);
  ctx.font = '17px Arial, sans-serif';
  ctx.fillStyle = '#dbeafe';
  if (world.scorers.length === 0) {
    ctx.fillText('No goals — defences on top today.', cx, 232);
  } else {
    ctx.fillText('Goals:', cx, 232);
    world.scorers.forEach((s, i) => {
      ctx.fillText(`${s.minute}'  ${s.name}`, cx, 258 + i * 24);
    });
  }
  ctx.fillStyle = '#4ade80';
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillText('Press R or click for a rematch', cx, 330);
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(2,20,8,0.6)';
  ctx.fillRect(0, CONFIG.HUD_H, CONFIG.VIEW_W, CONFIG.VIEW_H - CONFIG.HUD_H - CONFIG.FOOT_H);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED — press P to resume', CONFIG.VIEW_W / 2, CONFIG.VIEW_H / 2);
}

function renderGame(ctx, world) {
  drawPitch(ctx, world);
  // Players sorted so lower ones draw over upper ones.
  const sorted = [...world.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(ctx, world, p);
  drawBall(ctx, world);
  drawParticles(ctx, world);
  drawHUD(ctx, world);
  if (world.phase === 'goal') drawGoalBanner(ctx, world);
  if (world.phase === 'title') drawTitle(ctx, world);
  if (world.phase === 'fulltime') drawFulltime(ctx, world);
  if (world.paused) drawPaused(ctx);
}
