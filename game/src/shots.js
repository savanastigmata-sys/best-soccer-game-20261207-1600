// shots.js — deterministic scenes for the four screenshots, driven by
// ?shot=<name>&seed=1. Each scene builds a fresh world from the seed, then
// plays it forward with the autopilot so the picture shows a real moment of
// the game, not a posed mock-up. Rendering is frozen: crowd time is fixed.
const SHOT_NAMES = ['kickoff', 'play', 'goal', 'fulltime'];

function setupShot(world, name) {
  const ball = world.ball;
  if (name === 'kickoff') {
    world.phase = 'title';
    world.timeLeft = CONFIG.MATCH_SECONDS;
    world.scoreHome = 0; world.scoreAway = 0;
    world.crowdTime = 1.5;
    return;
  }
  if (name === 'play') {
    world.phase = 'play';
    world.timeLeft = 72; // 01:12 on the clock
    world.scoreHome = 1; world.scoreAway = 0;
    world.scorers = [{ team: 'home', name: '#9 Harbor FC', minute: 1 }];
    // A pass travelling up the middle: the carrier plays it forward, then the
    // autopilot runs just long enough for the ball to be mid-flight with a
    // trail while both teams are spread across the pitch.
    resetKickoff(world, 'away');
    const carrier = world.players.find((p) => p.team === 'home' && p.role === 'MF');
    const forward = world.players.find((p) => p.team === 'home' && p.role === 'FW');
    if (carrier && forward) {
      for (const q of world.players) q.hasBall = false;
      carrier.hasBall = true;
      carrier.x = pitchCenterX() - 190; carrier.y = pitchCenterY() + 30;
      forward.x = pitchCenterX() + 130; forward.y = pitchCenterY() - 60;
      world.ball.lastTouch = carrier;
      passBall(world, carrier, forward.x, forward.y);
    }
    for (let i = 0; i < 42; i++) autopilotStep(world, 1 / 60);
    world.phase = 'play';
    world.timeLeft = 72;
    world.crowdTime = 3.0;
    return;
  }
  if (name === 'goal') {
    world.phase = 'goal';
    world.phaseMs = 900; // banner fully popped, crowd mid-jump
    world.timeLeft = 54; // 00:54
    world.scoreHome = 1; world.scoreAway = 0;
    world.goalTeam = 'home';
    const scorer = world.players.find((p) => p.team === 'home' && p.role === 'FW');
    world.goalScorer = scorer;
    world.scorers = [{ team: 'home', name: '#9 Harbor FC', minute: 1 }];
    world.crowdExcite = 1;
    world.crowdTime = 2.2;
    // Ball resting inside the right-hand net, scorer wheeling away.
    ball.x = CONFIG.PITCH_X + CONFIG.PITCH_W - 4;
    ball.y = pitchCenterY() - 20;
    ball.vx = 0; ball.vy = 0; ball.z = 0;
    ball.trail = [];
    for (const p of world.players) p.hasBall = false;
    if (scorer) { scorer.x = CONFIG.PITCH_X + CONFIG.PITCH_W - 120; scorer.y = pitchCenterY() - 90; }
    const gk = world.players.find((p) => p.team === 'away' && p.role === 'GK');
    if (gk) { gk.x = CONFIG.PITCH_X + CONFIG.PITCH_W - 60; gk.y = pitchCenterY() + 70; }
    spawnGoalBurst(world, CONFIG.PITCH_X + CONFIG.PITCH_W, pitchCenterY());
    return;
  }
  if (name === 'fulltime') {
    world.phase = 'fulltime';
    world.timeLeft = 0;
    world.scoreHome = 2; world.scoreAway = 1;
    world.scorers = [
      { team: 'home', name: '#9 Harbor FC', minute: 1 },
      { team: 'away', name: '#10 Ember Rovers', minute: 1 },
      { team: 'home', name: '#7 Harbor FC', minute: 2 },
    ];
    world.crowdTime = 5.0;
    return;
  }
  world.phase = 'title';
}
