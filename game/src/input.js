// input.js — keyboard + mouse (+ touch tap) for both players.
// Player 1 (Harbor FC): WASD or arrows to move, Space to pass, Enter/X to shoot,
// Shift to sprint. Player 2 (Ember Rovers, 2P mode): arrows are taken by P1, so
// P2 uses I/J/K/L to move, Comma to pass, Period to shoot. Mouse: left click
// passes toward the click, right click shoots at the goal.
function createInput() {
  return {
    keys: {},
    mouseX: 0, mouseY: 0,
    clickPass: null, // {x, y} in canvas coords, consumed by main.js
    clickShoot: false,
    touchMove: null, // {x, y} target from touch drag
    anyKey: false,
  };
}

function keyName(e) {
  // Normalize every key to lowercase: browsers report 'Enter', 'ArrowUp'
  // and 'Shift' with capitals, and every check in this game is lowercase.
  return e.key.toLowerCase();
}

function bindInput(input, canvas, callbacks) {
  window.addEventListener('keydown', (e) => {
    const k = keyName(e);
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (e.repeat) return;
    input.keys[k] = true;
    input.anyKey = true;
    if (callbacks.onKey) callbacks.onKey(k, e);
  });
  window.addEventListener('keyup', (e) => { input.keys[keyName(e)] = false; });
  window.addEventListener('blur', () => { input.keys = {}; });

  function canvasPos(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * (CONFIG.VIEW_W / r.width),
      y: (e.clientY - r.top) * (CONFIG.VIEW_H / r.height),
    };
  }
  canvas.addEventListener('mousedown', (e) => {
    const p = canvasPos(e);
    input.mouseX = p.x; input.mouseY = p.y;
    if (e.button === 0) input.clickPass = p;
    if (e.button === 2) input.clickShoot = true;
    if (callbacks.onPress) callbacks.onPress(p, e.button);
    e.preventDefault();
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('mousemove', (e) => {
    const p = canvasPos(e);
    input.mouseX = p.x; input.mouseY = p.y;
  });
  canvas.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    const p = canvasPos(t);
    input.touchMove = p;
    if (callbacks.onPress) callbacks.onPress(p, 0);
    e.preventDefault();
  }, { passive: false });
  canvas.addEventListener('touchmove', (e) => {
    const t = e.touches[0];
    input.touchMove = canvasPos(t);
    e.preventDefault();
  }, { passive: false });
  canvas.addEventListener('touchend', () => { input.touchMove = null; });
}

// Movement vector for player 1 from WASD / arrows / touch drag.
function playerOneMove(input, fromX, fromY) {
  let x = 0, y = 0;
  const k = input.keys;
  if (k.a || k.arrowleft) x -= 1;
  if (k.d || k.arrowright) x += 1;
  if (k.w || k.arrowup) y -= 1;
  if (k.s || k.arrowdown) y += 1;
  if (x === 0 && y === 0 && input.touchMove) {
    const dx = input.touchMove.x - fromX, dy = input.touchMove.y - fromY;
    if (Math.hypot(dx, dy) > 12) { x = dx; y = dy; }
  }
  const len = Math.hypot(x, y);
  return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
}

// Movement vector for player 2 (IJKL) in 2-player mode.
function playerTwoMove(input) {
  let x = 0, y = 0;
  const k = input.keys;
  if (k.j) x -= 1;
  if (k.l) x += 1;
  if (k.i) y -= 1;
  if (k.k) y += 1;
  const len = Math.hypot(x, y);
  return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
}

function isSprinting(input, twoPlayer) {
  // Shift sprints for player 1; in 2P mode player 2 sprints with U.
  return !!input.keys.shift || (twoPlayer && !!input.keys.u);
}
