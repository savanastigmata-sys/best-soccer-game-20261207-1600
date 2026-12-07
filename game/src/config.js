// config.js — every tunable number of Harbor FC vs Ember Rovers in one place.
// The canvas is a fixed 1280x480 stage so screenshots always frame the whole game.
const CONFIG = {
  // Stage
  VIEW_W: 1280,
  VIEW_H: 480,
  HUD_H: 46,
  FOOT_H: 44,
  // Pitch (inside the stands band)
  PITCH_X: 48,
  PITCH_Y: 58,
  PITCH_W: 1184,
  PITCH_H: 364,
  GOAL_MOUTH: 116,
  GOAL_DEPTH: 20,
  // Match
  MATCH_SECONDS: 120,
  GOAL_BANNER_MS: 2600,
  // Ball
  BALL_R: 8,
  BALL_FRICTION: 0.4, // per-second velocity retention factor, applied as pow()
  BALL_MAX_SPEED: 900,
  PASS_SPEED: 520,
  SHOT_SPEED: 880,
  SHOT_HEIGHT: 64,
  // Players
  PLAYER_R: 15,
  WALK_SPEED: 205,
  SPRINT_SPEED: 300,
  SPRINT_DRAIN: 34, // stamina per second while sprinting
  STAMINA_REGEN: 16, // stamina per second while not sprinting
  KICK_RANGE: 30,
  // Teams — original fictional clubs, no real club names, colours or kits.
  HOME: { name: 'Harbor FC', short: 'HAR', shirt: '#2563eb', trim: '#dbeafe', num: '#ffffff' },
  AWAY: { name: 'Ember Rovers', short: 'EMB', shirt: '#ea580c', trim: '#ffedd5', num: '#ffffff' },
  // Grass
  GRASS_A: '#2f9e44',
  GRASS_B: '#2b8f3e',
  LINE: '#f8fafc',
  STAND: '#14532d',
  // Difficulty: how sharp the away AI is (0 easy, 1 normal, 2 hard).
  DIFFICULTY_NAMES: ['Amateur', 'Pro', 'Legend'],
  AI_PRESS: [0.55, 0.8, 1.0],
  AI_REACT: [0.5, 0.75, 1.0],
  AI_SHOOT: [0.45, 0.7, 0.95],
};
