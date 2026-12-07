// ai.js — the brains: teammates finding space, opponents pressing and
// intercepting, goalkeepers guarding the line. No random wandering anywhere.
function teamAttackDir(team) { return team === 'home' ? 1 : -1; }

// Where a player should stand when their team does not have the ball.
function defensiveSpot(world, p) {
  const ball = world.ball;
  const dir = teamAttackDir(p.team);
  // Shift the whole formation toward the ball, like a real team shape.
  const shiftX = (ball.x - pitchCenterX()) * 0.28 * dir;
  const shiftY = (ball.y - pitchCenterY()) * 0.18;
  if (p.role === 'GK') return goalkeeperSpot(world, p);
  return {
    x: p.homeX + shiftX * (p.role === 'FW' ? 0.5 : 1),
    y: p.homeY + shiftY,
  };
}

function goalkeeperSpot(world, gk) {
  const ball = world.ball;
  const goalX = gk.team === 'home' ? CONFIG.PITCH_X + 14 : CONFIG.PITCH_X + CONFIG.PITCH_W - 14;
  // Stand on the line between the ball and the centre of the goal, a step out.
  const t = 0.16;
  const lx = goalX + (ball.x - goalX) * t;
  // Track the ball's height only partly: the keeper guards the middle and
  // must react to a shot at the corner, not teleport onto its line.
  const ly = pitchCenterY() + (ball.y - pitchCenterY()) * 0.28;
  return { x: lx, y: ly };
}

// Steer a player toward a point; returns the movement vector.
function steerToward(p, tx, ty, speedScale) {
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) return { x: 0, y: 0 };
  const s = speedScale === undefined ? 1 : speedScale;
  return { x: (dx / d) * s, y: (dy / d) * s };
}

function aiDecideCarrier(world, p, dt) {
  // The AI ball carrier: shoot when close, pass when pressed, dribble otherwise.
  const press = CONFIG.AI_PRESS[world.difficulty];
  const shootSkill = CONFIG.AI_SHOOT[world.difficulty];
  const goalX = p.team === 'home' ? CONFIG.PITCH_X + CONFIG.PITCH_W : CONFIG.PITCH_X;
  const distGoal = Math.hypot(goalX - p.x, pitchCenterY() - p.y);
  const nearestOpp = Math.min(...world.players
    .filter((q) => q.team !== p.team)
    .map((q) => Math.hypot(q.x - p.x, q.y - p.y)));
  if (distGoal < 260 && world.rng() < shootSkill * dt * 2.2) {
    shootBall(world, p);
    return { x: 0, y: 0 };
  }
  if (nearestOpp < 46 * press + 18 && world.rng() < dt * 1.6) {
    const target = bestPassTarget(world, p);
    if (target) { passBall(world, p, target.x, target.y); return { x: 0, y: 0 }; }
  }
  // Dribble toward the goal, veering away from the nearest opponent.
  const opp = world.players
    .filter((q) => q.team !== p.team)
    .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
  let mx = teamAttackDir(p.team), my = 0;
  if (opp && Math.hypot(opp.x - p.x, opp.y - p.y) < 70) {
    my = (p.y < opp.y ? -1 : 1) * 0.8;
  }
  // Stay inside the pitch while dribbling.
  if (p.y < CONFIG.PITCH_Y + 40) my = 0.6;
  if (p.y > CONFIG.PITCH_Y + CONFIG.PITCH_H - 40) my = -0.6;
  return { x: mx, y: my };
}

function aiMovePlayer(world, p, dt) {
  const ball = world.ball;
  const owner = ballOwner(world);
  const isControlled = (p.team === 'home' && world.players.indexOf(p) === world.controlled)
    || (world.twoPlayer && p.team === 'away' && world.players.indexOf(p) === 5 + world.controlledAway);
  if (isControlled) return; // the human(s) drive these
  if (p.role === 'GK') {
    // Goalkeeper: hold the line, rush out only for a slow ball nearby.
    const spot = goalkeeperSpot(world, p);
    const ballNear = Math.hypot(ball.x - p.x, ball.y - p.y) < 130 && Math.hypot(ball.vx, ball.vy) < 420;
    const target = ballNear && !owner ? { x: ball.x, y: ball.y } : spot;
    const mv = steerToward(p, target.x, target.y, ballNear ? 1.05 : 0.8);
    movePlayer(world, p, mv.x, mv.y, dt, false);
    if (!owner) tryTrapBall(world, p);
    return;
  }
  if (owner === p) {
    const mv = aiDecideCarrier(world, p, dt);
    movePlayer(world, p, mv.x, mv.y, dt, false);
    return;
  }
  if (owner && owner.team === p.team) {
    // Teammate of the carrier: move into space ahead of the ball.
    const dir = teamAttackDir(p.team);
    const aheadX = ball.x + dir * (90 + (p.index % 3) * 55);
    const laneY = p.homeY + (ball.y - pitchCenterY()) * 0.25;
    const mv = steerToward(p, aheadX, laneY, 0.85);
    movePlayer(world, p, mv.x, mv.y, dt, false);
    return;
  }
  if (owner && owner.team !== p.team) {
    // Defending: the closest outfielder presses the carrier, the rest mark space.
    const press = CONFIG.AI_PRESS[world.difficulty];
    const presser = world.players
      .filter((q) => q.team === p.team && q.role !== 'GK')
      .sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y))[0];
    if (p === presser) {
      // Cut off the carrier: aim slightly ahead of them, toward our own goal.
      const goalX = p.team === 'home' ? CONFIG.PITCH_X : CONFIG.PITCH_X + CONFIG.PITCH_W;
      const tx = owner.x * 0.75 + goalX * 0.25;
      const ty = owner.y;
      const mv = steerToward(p, tx, ty, 0.95 * press + 0.25);
      movePlayer(world, p, mv.x, mv.y, dt, true);
      tryTrapBall(world, p);
      return;
    }
    // Second defender: step between the ball and the goal, ready to intercept.
    const goalX = p.team === 'home' ? CONFIG.PITCH_X : CONFIG.PITCH_X + CONFIG.PITCH_W;
    const tx = (ball.x + goalX) / 2 + teamAttackDir(p.team) * -20;
    const ty = (ball.y + pitchCenterY()) / 2 + (p.homeY - pitchCenterY()) * 0.4;
    const mv = steerToward(p, tx, ty, 0.8);
    movePlayer(world, p, mv.x, mv.y, dt, false);
    tryTrapBall(world, p);
    return;
  }
  // Loose ball: the nearest outfielder of each team chases it, others hold shape.
  const chaser = world.players
    .filter((q) => q.team === p.team && q.role !== 'GK')
    .sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y))[0];
  if (p === chaser) {
    const mv = steerToward(p, ball.x + ball.vx * 0.12, ball.y + ball.vy * 0.12, 1.0);
    movePlayer(world, p, mv.x, mv.y, dt, true);
    tryTrapBall(world, p);
    return;
  }
  const spot = defensiveSpot(world, p);
  const mv = steerToward(p, spot.x, spot.y, 0.7);
  movePlayer(world, p, mv.x, mv.y, dt, false);
}

// The human's controlled player switches to whoever is closest to the ball
// when the other team has it; while attacking, control stays with the carrier.
function updateControlledPlayer(world) {
  const owner = ballOwner(world);
  if (owner && owner.team === 'home') {
    world.controlled = world.players.indexOf(owner);
    return;
  }
  if (!owner || owner.team === 'away') {
    const near = nearestToBall(world, 'home');
    if (near && near.role !== 'GK') world.controlled = world.players.indexOf(near);
  }
}

function stepAI(world, dt) {
  for (const p of world.players) aiMovePlayer(world, p, dt);
  if (!world.twoPlayer) updateControlledPlayer(world);
  else if (ballOwner(world)?.team === 'home') world.controlled = world.players.indexOf(ballOwner(world));
}

// Autopilot: drives the home team for scripted screenshots — same AI, no input.
function autopilotStep(world, dt) {
  stepAI(world, dt);
  stepBall(world, dt);
  stepParticles(world, dt);
}
