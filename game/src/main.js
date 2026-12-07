// main.js — game loop and state machine: title -> play -> goal -> play ->
// fulltime. Fixed 60Hz steps, a single canvas, no network, no libraries.
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const urlParams = new URLSearchParams(window.location.search);
const shotName = urlParams.get('shot');
const seedParam = parseInt(urlParams.get('seed') || '1', 10);
const SHOT_MODE = shotName !== null && SHOT_NAMES.includes(shotName);

const world = createWorld(Number.isFinite(seedParam) ? seedParam : 1);
world.crowd = makeCrowd(world);
world.crowdTime = 0;
world.paused = false;

const input = createInput();
bindInput(input, canvas, {
  onKey: handleKey,
  onPress: handlePress,
});

function startMatch() {
  if (world.phase === 'title' || world.phase === 'fulltime') {
    world.scoreHome = 0; world.scoreAway = 0;
    world.scorers = [];
    world.timeLeft = CONFIG.MATCH_SECONDS;
    world.phase = 'play';
    world.phaseMs = 0;
    world.crowdExcite = 0;
    resetKickoff(world, 'home');
    playWhistleSound(world, 1);
    playClickSound(world);
  }
}

function handleKey(k) {
  ensureAudio();
  if (k === 'enter') {
    if (world.phase === 'title' || world.phase === 'fulltime') { startMatch(); return; }
  }
  if (k === 'r' && world.phase === 'fulltime') { startMatch(); return; }
  if (k === 'p' && world.phase === 'play') { world.paused = !world.paused; return; }
  if (k === 'm') { world.muted = !world.muted; return; }
  if (k === 't' && (world.phase === 'title' || world.phase === 'fulltime')) {
    world.twoPlayer = !world.twoPlayer;
    playClickSound(world);
    return;
  }
  if (k === '1' || k === '2' || k === '3') {
    world.difficulty = parseInt(k, 10) - 1;
    playClickSound(world);
    return;
  }
  if (world.phase !== 'play' || world.paused) return;
  const owner = ballOwner(world);
  if (k === ' ' && owner && owner.team === 'home' && world.players.indexOf(owner) === world.controlled) {
    const target = bestPassTarget(world, owner);
    if (target) passBall(world, owner, target.x, target.y);
  }
  if ((k === 'enter' || k === 'x') && owner && owner.team === 'home' && world.players.indexOf(owner) === world.controlled) {
    shootBall(world, owner);
  }
  if (world.twoPlayer) {
    const owner2 = ballOwner(world);
    if (k === ',' && owner2 && owner2.team === 'away' && world.players.indexOf(owner2) === 5 + world.controlledAway) {
      const target = bestPassTarget(world, owner2);
      if (target) passBall(world, owner2, target.x, target.y);
    }
    if (k === '.' && owner2 && owner2.team === 'away' && world.players.indexOf(owner2) === 5 + world.controlledAway) {
      shootBall(world, owner2);
    }
  }
}

function handlePress(p, button) {
  ensureAudio();
  if (world.phase === 'title' || world.phase === 'fulltime') { startMatch(); return; }
  if (world.phase !== 'play' || world.paused) return;
  const owner = ballOwner(world);
  if (!owner || owner.team !== 'home') return;
  if (world.players.indexOf(owner) !== world.controlled) return;
  if (button === 0) {
    // Left click: pass toward the clicked point (or the best teammate near it).
    passBall(world, owner, p.x, p.y);
  } else if (button === 2) {
    shootBall(world, owner);
  }
}

function stepHuman(world, dt) {
  // Player 1 drives the controlled Harbor FC player.
  const p1 = world.players[world.controlled];
  if (p1) {
    const mv = playerOneMove(input, p1.x, p1.y);
    movePlayer(world, p1, mv.x, mv.y, dt, isSprinting(input, world.twoPlayer));
    if (input.clickPass && ballOwner(world) === p1) {
      passBall(world, p1, input.clickPass.x, input.clickPass.y);
    }
    if (input.clickShoot && ballOwner(world) === p1) shootBall(world, p1);
  }
  // Player 2 drives the controlled Ember Rovers player in 2P mode.
  if (world.twoPlayer) {
    const p2 = world.players[5 + world.controlledAway];
    if (p2) {
      const mv = playerTwoMove(input);
      movePlayer(world, p2, mv.x, mv.y, dt, !!input.keys.u);
      if (input.keys[',']) {
        const owner2 = ballOwner(world);
        if (owner2 === p2) {
          const target = bestPassTarget(world, p2);
          if (target) passBall(world, p2, target.x, target.y);
        }
      }
      if (input.keys['.']) {
        const owner2 = ballOwner(world);
        if (owner2 === p2) shootBall(world, p2);
      }
    }
    const owner2 = ballOwner(world);
    if (owner2 && owner2.team === 'away') world.controlledAway = world.players.indexOf(owner2) - 5;
  }
  input.clickPass = null;
  input.clickShoot = false;
}

function stepGame(dt) {
  world.crowdTime += dt;
  if (world.phase === 'goal') {
    world.phaseMs += dt * 1000;
    stepBall(world, dt);
    stepParticles(world, dt);
    if (world.phaseMs >= CONFIG.GOAL_BANNER_MS) {
      const conceding = world.goalTeam === 'home' ? 'away' : 'home';
      resetKickoff(world, conceding);
      world.phase = 'play';
      world.phaseMs = 0;
      playWhistleSound(world, 1);
    }
    return;
  }
  if (world.phase !== 'play' || world.paused) {
    stepParticles(world, dt);
    return;
  }
  stepHuman(world, dt);
  stepAI(world, dt);
  stepBall(world, dt);
  // Trapping: any player the loose ball rolls into takes it.
  if (!ballOwner(world)) {
    for (const p of world.players) {
      if (tryTrapBall(world, p)) break;
    }
  }
  stepParticles(world, dt);
  stepClock(world, dt);
}

let lastTs = 0;
let acc = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  if (!lastTs) lastTs = ts;
  let dt = (ts - lastTs) / 1000;
  lastTs = ts;
  if (dt > 0.25) dt = 0.25; // tab was hidden; don't simulate a huge jump
  acc += dt;
  const step = 1 / 60;
  let guard = 0;
  while (acc >= step && guard < 8) {
    stepGame(step);
    acc -= step;
    guard++;
  }
  renderGame(ctx, world);
}

// Shot mode: one deterministic frame, no loop, no audio, no page furniture.
if (SHOT_MODE) {
  const note = document.getElementById('note');
  if (note) note.style.display = 'none';
  document.body.style.alignItems = 'flex-start';
  setupShot(world, shotName);
  world.crowdTime = world.crowdTime || 0;
  renderGame(ctx, world);
  document.title = `Harbor FC vs Ember Rovers — ${shotName}`;
} else {
  requestAnimationFrame(frame);
}
