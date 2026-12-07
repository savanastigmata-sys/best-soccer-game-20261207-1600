// world.js — the match simulation: players, ball physics, goals, stamina.
// No rendering here; render.js draws whatever this file's state describes.
const ROLES = ['GK', 'DF', 'MF', 'MF', 'FW'];

// Formation spots as fractions of the pitch (x across, y down). Home attacks right.
const HOME_SPOTS = [
  { x: 0.06, y: 0.5 }, // GK
  { x: 0.24, y: 0.28 }, // DF
  { x: 0.4, y: 0.62 }, // MF
  { x: 0.42, y: 0.32 }, // MF
  { x: 0.58, y: 0.5 }, // FW
];
const AWAY_SPOTS = [
  { x: 0.94, y: 0.5 },
  { x: 0.76, y: 0.72 },
  { x: 0.6, y: 0.38 },
  { x: 0.58, y: 0.68 },
  { x: 0.42, y: 0.5 },
];

function makePlayer(team, index, spot) {
  const p = CONFIG.PITCH_X + spot.x * CONFIG.PITCH_W;
  const q = CONFIG.PITCH_Y + spot.y * CONFIG.PITCH_H;
  return {
    team, index, role: ROLES[index], number: index + 1,
    x: p, y: q, homeX: p, homeY: q,
    vx: 0, vy: 0, dirX: team === 'home' ? 1 : -1, dirY: 0,
    stamina: 100, sprinting: false, hasBall: false, kickCooldown: 0,
  };
}

function createWorld(seed) {
  const rng = makeRng(seed);
  const world = {
    seed, rng,
    timeLeft: CONFIG.MATCH_SECONDS,
    scoreHome: 0, scoreAway: 0,
    scorers: [], // {team, name, minute}
    players: [],
    ball: { x: 0, y: 0, vx: 0, vy: 0, z: 0, vz: 0, lastTouch: null, trail: [] },
    phase: 'title', // title | play | goal | fulltime
    phaseMs: 0,
    goalScorer: null,
    goalTeam: null,
    crowdExcite: 0, // 0..1, decays after a goal
    particles: [],
    controlled: 4, // home player index under the user's control
    controlledAway: 4, // away player index under player 2's control (2P mode)
    twoPlayer: false,
    difficulty: 1,
    muted: false,
    kickoffCount: 0,
  };
  for (let i = 0; i < 5; i++) world.players.push(makePlayer('home', i, HOME_SPOTS[i]));
  for (let i = 0; i < 5; i++) world.players.push(makePlayer('away', i, AWAY_SPOTS[i]));
  resetKickoff(world, 'home');
  return world;
}

function pitchCenterX() { return CONFIG.PITCH_X + CONFIG.PITCH_W / 2; }
function pitchCenterY() { return CONFIG.PITCH_Y + CONFIG.PITCH_H / 2; }
function goalTopY() { return pitchCenterY() - CONFIG.GOAL_MOUTH / 2; }
function goalBottomY() { return pitchCenterY() + CONFIG.GOAL_MOUTH / 2; }

function resetKickoff(world, concedingTeam) {
  // Everybody back to formation; the team that conceded kicks off.
  for (const p of world.players) {
    p.x = p.homeX; p.y = p.homeY; p.vx = 0; p.vy = 0; p.hasBall = false;
    p.dirX = p.team === 'home' ? 1 : -1; p.dirY = 0;
  }
  const ball = world.ball;
  ball.x = pitchCenterX(); ball.y = pitchCenterY();
  ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0; ball.trail = [];
  const kicker = world.players.find((p) => p.team === concedingTeam && p.role === 'FW');
  if (kicker) {
    kicker.x = pitchCenterX() - (concedingTeam === 'home' ? 26 : -26);
    kicker.y = pitchCenterY();
    kicker.hasBall = true;
    ball.lastTouch = kicker;
  }
  world.kickoffCount++;
}

// The player of a team closest to the ball.
function nearestToBall(world, team) {
  let best = null; let bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== team) continue;
    const d = (p.x - world.ball.x) ** 2 + (p.y - world.ball.y) ** 2;
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

function ballOwner(world) {
  return world.players.find((p) => p.hasBall) || null;
}

function clampToPitch(world, p) {
  const m = CONFIG.PLAYER_R;
  p.x = Math.max(CONFIG.PITCH_X + m, Math.min(CONFIG.PITCH_X + CONFIG.PITCH_W - m, p.x));
  p.y = Math.max(CONFIG.PITCH_Y + m, Math.min(CONFIG.PITCH_Y + CONFIG.PITCH_H - m, p.y));
}

function movePlayer(world, p, dx, dy, dt, sprint) {
  const wantSprint = sprint && p.stamina > 1 && (dx !== 0 || dy !== 0);
  const speed = wantSprint ? CONFIG.SPRINT_SPEED : CONFIG.WALK_SPEED;
  const len = Math.hypot(dx, dy);
  if (len > 0.001) {
    const nx = dx / len, ny = dy / len;
    p.x += nx * speed * dt;
    p.y += ny * speed * dt;
    p.dirX = nx; p.dirY = ny;
  }
  p.sprinting = wantSprint;
  p.stamina = Math.max(0, Math.min(100, p.stamina + (wantSprint ? -CONFIG.SPRINT_DRAIN : CONFIG.STAMINA_REGEN) * dt));
  clampToPitch(world, p);
  if (p.kickCooldown > 0) p.kickCooldown -= dt;
}

// A player traps a loose ball that rolls into them.
function tryTrapBall(world, p) {
  const ball = world.ball;
  // The keeper can reach a rising ball up to the crossbar's height (40);
  // above that the ball sails over everyone.
  if (ball.z > 40 || p.hasBall || p.kickCooldown > 0) return false;
  const d = Math.hypot(p.x - ball.x, p.y - ball.y);
  if (d < CONFIG.PLAYER_R + CONFIG.BALL_R + 4) {
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed < 620 || p.team === ball.lastTouch?.team) {
      for (const q of world.players) q.hasBall = false;
      p.hasBall = true;
      ball.vx = 0; ball.vy = 0; ball.z = 0; ball.vz = 0;
      ball.lastTouch = p;
      return true;
    }
    // A hard ball deflects off a defender instead of being trapped.
    ball.vx = -ball.vx * 0.35; ball.vy = -ball.vy * 0.35;
    ball.vx += (ball.x - p.x) * 2; ball.vy += (ball.y - p.y) * 2;
    p.kickCooldown = 0.25;
    return false;
  }
  return false;
}

function passBall(world, passer, tx, ty) {
  const ball = world.ball;
  const dx = tx - passer.x, dy = ty - passer.y;
  const len = Math.hypot(dx, dy) || 1;
  const speed = Math.min(CONFIG.PASS_SPEED, 300 + len * 0.55);
  passer.hasBall = false;
  ball.vx = (dx / len) * speed;
  ball.vy = (dy / len) * speed;
  ball.z = 0; ball.vz = 0;
  ball.lastTouch = passer;
  passer.kickCooldown = 0.3;
  playKickSound(world, 0.6);
}

// The best passing target: a teammate ahead of the passer, in space.
function bestPassTarget(world, passer) {
  const attackDir = passer.team === 'home' ? 1 : -1;
  let best = null; let bestScore = -Infinity;
  for (const mate of world.players) {
    if (mate.team !== passer.team || mate === passer) continue;
    const dx = mate.x - passer.x, dy = mate.y - passer.y;
    const ahead = dx * attackDir;
    const dist = Math.hypot(dx, dy);
    if (dist < 30) continue;
    // Prefer forward, open teammates: space = distance to nearest opponent.
    let nearestOpp = Infinity;
    for (const opp of world.players) {
      if (opp.team === passer.team) continue;
      nearestOpp = Math.min(nearestOpp, Math.hypot(opp.x - mate.x, opp.y - mate.y));
    }
    const score = ahead * 0.9 + Math.min(nearestOpp, 160) * 0.7 - dist * 0.25;
    if (score > bestScore) { bestScore = score; best = mate; }
  }
  return best;
}

function shootBall(world, shooter) {
  const ball = world.ball;
  const goalX = shooter.team === 'home'
    ? CONFIG.PITCH_X + CONFIG.PITCH_W + 6
    : CONFIG.PITCH_X - 6;
  const gy = goalTopY() + 10 + world.rng() * (CONFIG.GOAL_MOUTH - 20);
  const dx = goalX - shooter.x, dy = gy - shooter.y;
  const len = Math.hypot(dx, dy) || 1;
  shooter.hasBall = false;
  ball.vx = (dx / len) * CONFIG.SHOT_SPEED;
  ball.vy = (dy / len) * CONFIG.SHOT_SPEED;
  // A rising shot: high enough to see the ball lift off its shadow, low
  // enough that the keeper can still reach it in the goalmouth.
  ball.z = 2; ball.vz = 180;
  ball.lastTouch = shooter;
  shooter.kickCooldown = 0.35;
  playKickSound(world, 1);
  spawnShotTrail(world);
}

function spawnShotTrail(world) {
  const ball = world.ball;
  for (let i = 0; i < 6; i++) {
    world.particles.push({
      kind: 'trail', x: ball.x, y: ball.y, vx: -ball.vx * 0.02, vy: -ball.vy * 0.02,
      life: 0.35, maxLife: 0.35, size: 5, color: '#ffffff',
    });
  }
}

function spawnGoalBurst(world, x, y) {
  for (let i = 0; i < 90; i++) {
    const a = world.rng() * Math.PI * 2;
    const sp = 60 + world.rng() * 260;
    world.particles.push({
      kind: 'confetti', x, y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120,
      life: 0.9 + world.rng() * 0.7, maxLife: 1.6,
      size: 3 + world.rng() * 4,
      color: ['#facc15', '#ffffff', '#38bdf8', '#fb923c', '#4ade80'][i % 5],
    });
  }
}

function scoreGoal(world, team) {
  const scorer = world.ball.lastTouch;
  // Freeze the ball in the net for the celebration.
  world.ball.vx = 0; world.ball.vy = 0; world.ball.vz = 0;
  if (team === 'home') world.scoreHome++; else world.scoreAway++;
  const elapsed = CONFIG.MATCH_SECONDS - world.timeLeft;
  const minute = Math.max(1, Math.ceil(elapsed / 60));
  world.scorers.push({
    team, name: scorer ? `#${scorer.number} ${scorer.team === 'home' ? 'Harbor FC' : 'Ember Rovers'}` : '—',
    minute,
  });
  world.goalTeam = team;
  world.goalScorer = scorer;
  world.phase = 'goal';
  world.phaseMs = 0;
  world.crowdExcite = 1;
  const gx = team === 'home' ? CONFIG.PITCH_X + CONFIG.PITCH_W : CONFIG.PITCH_X;
  spawnGoalBurst(world, gx, pitchCenterY());
  playCheerSound(world);
  playWhistleSound(world, 1);
}

// One fixed step of ball physics: friction, walls, goal mouths, height arc.
function stepBall(world, dt) {
  const ball = world.ball;
  const owner = ballOwner(world);
  if (owner) {
    // The ball rides at the carrier's feet, slightly ahead of them.
    ball.x = owner.x + owner.dirX * (CONFIG.PLAYER_R + 4);
    ball.y = owner.y + owner.dirY * (CONFIG.PLAYER_R + 4);
    ball.z = 0;
    ball.trail.push({ x: ball.x, y: ball.y });
    if (ball.trail.length > 26) ball.trail.shift();
    return;
  }
  const retain = Math.pow(CONFIG.BALL_FRICTION, dt);
  ball.vx *= retain; ball.vy *= retain;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  // Height arc for shots: gravity pulls z back down.
  if (ball.z > 0 || ball.vz > 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 900 * dt;
    if (ball.z <= 0) { ball.z = 0; ball.vz = 0; }
  }
  ball.trail.push({ x: ball.x, y: ball.y });
  if (ball.trail.length > 26) ball.trail.shift();
  if (Math.hypot(ball.vx, ball.vy) < 8) { ball.vx = 0; ball.vy = 0; }

  const top = CONFIG.PITCH_Y, bottom = CONFIG.PITCH_Y + CONFIG.PITCH_H;
  const left = CONFIG.PITCH_X, right = CONFIG.PITCH_X + CONFIG.PITCH_W;
  const inMouth = ball.y > goalTopY() && ball.y < goalBottomY();
  // Side walls always bounce; end walls bounce except inside the goal mouth.
  if (ball.y < top + CONFIG.BALL_R) { ball.y = top + CONFIG.BALL_R; ball.vy = Math.abs(ball.vy) * 0.55; }
  if (ball.y > bottom - CONFIG.BALL_R) { ball.y = bottom - CONFIG.BALL_R; ball.vy = -Math.abs(ball.vy) * 0.55; }
  if (ball.x < left + CONFIG.BALL_R && !inMouth) { ball.x = left + CONFIG.BALL_R; ball.vx = Math.abs(ball.vx) * 0.55; }
  if (ball.x > right - CONFIG.BALL_R && !inMouth) { ball.x = right - CONFIG.BALL_R; ball.vx = -Math.abs(ball.vx) * 0.55; }
  // Crossed a goal line inside the mouth, low enough to count: GOAL.
  // Only while the ball is in play: during the GOAL! banner the ball rests
  // past the line and must not count again.
  if (world.phase === 'play' && ball.z < 40) {
    if (ball.x < left - 4 && inMouth) scoreGoal(world, 'away');
    else if (ball.x > right + 4 && inMouth) scoreGoal(world, 'home');
  }
  // A ball that flew past the line outside the mouth is dead: throw-in spot.
  if (ball.x < left - 30 || ball.x > right + 30) {
    ball.x = Math.max(left + 30, Math.min(right - 30, ball.x));
    ball.vx = 0; ball.vy = 0;
  }
}

function stepParticles(world, dt) {
  for (const pt of world.particles) {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    if (pt.kind === 'confetti') pt.vy += 320 * dt;
  }
  world.particles = world.particles.filter((pt) => pt.life > 0);
  world.crowdExcite = Math.max(0, world.crowdExcite - dt * 0.35);
}

// The match clock only runs while the ball is in play.
function stepClock(world, dt) {
  if (world.phase !== 'play') return;
  world.timeLeft -= dt;
  if (world.timeLeft <= 0) {
    world.timeLeft = 0;
    world.phase = 'fulltime';
    world.phaseMs = 0;
    playWhistleSound(world, 3);
  }
}

function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
