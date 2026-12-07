// sound.js — every sound is synthesized with WebAudio: no audio files,
// no network, nothing to 404. All sounds are no-ops until the first user
// gesture creates the AudioContext (browsers block audio before that).
let audioCtx = null;
let noiseBuffer = null;

function ensureAudio() {
  if (audioCtx) return audioCtx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
    const len = audioCtx.sampleRate * 1.2;
    noiseBuffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  } catch (err) { audioCtx = null; }
  return audioCtx;
}

function tone(world, freq0, freq1, dur, type, gain) {
  if (world.muted) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  try {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, freq1), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  } catch (err) { /* audio is decoration; never break the game */ }
}

function playKickSound(world, power) {
  tone(world, 150 + 60 * power, 55, 0.12, 'sine', 0.5 * power);
  tone(world, 900, 300, 0.05, 'triangle', 0.15 * power);
}

function playWhistleSound(world, blasts) {
  if (world.muted) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  try {
    for (let b = 0; b < blasts; b++) {
      const t0 = ctx.currentTime + b * 0.28;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(2350, t0);
      osc.frequency.setValueAtTime(2150, t0 + 0.1);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.12, t0 + 0.02);
      g.gain.setValueAtTime(0.12, t0 + 0.2);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);
      osc.connect(g).connect(ctx.destination);
      osc.start(t0); osc.stop(t0 + 0.26);
    }
  } catch (err) { /* ignore */ }
}

function playCheerSound(world) {
  if (world.muted) return;
  const ctx = ensureAudio();
  if (!ctx || !noiseBuffer) return;
  try {
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.35, t + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
    src.connect(bp).connect(g).connect(ctx.destination);
    src.start(t); src.stop(t + 1.9);
    tone(world, 523, 784, 0.5, 'triangle', 0.08);
  } catch (err) { /* ignore */ }
}

function playClickSound(world) {
  tone(world, 660, 660, 0.06, 'triangle', 0.12);
}
