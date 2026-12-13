/* Procedural Ambient Space / Industrial Soundtrack (Web Audio API, zero external assets) */

const MUSIC_STORAGE_KEY = 'coeur_univers_music_v1';

// Warm cosmic progression in D Dorian / D minor (frequencies in Hz)
const CHORDS = [
  { root: 73.42,  pad: [146.83, 220.00, 349.23, 659.25], scale: [293.66, 329.63, 349.23, 440.00, 523.25, 587.33, 659.25] }, // Dm9
  { root: 58.27,  pad: [116.54, 174.61, 293.66, 440.00], scale: [293.66, 349.23, 440.00, 523.25, 587.33, 698.46] },         // Bbmaj7
  { root: 65.41,  pad: [130.81, 196.00, 329.63, 587.33], scale: [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33] }, // Cadd9
  { root: 55.00,  pad: [110.00, 164.81, 261.63, 392.00], scale: [220.00, 261.63, 293.66, 329.63, 392.00, 440.00, 523.25] }, // Am7
  { root: 49.00,  pad: [98.00,  146.83, 233.08, 440.00], scale: [293.66, 349.23, 392.00, 440.00, 587.33, 659.25] },         // Gm9
  { root: 55.00,  pad: [110.00, 164.81, 293.66, 329.63], scale: [220.00, 293.66, 329.63, 440.00, 523.25, 659.25] }          // Asus4
];

let ctx = null;
let masterGain = null;
let delayNode = null;
let muted = false;
let running = false;
let chordIdx = 0;
let chordTimer = null;
let arpTimer = null;
let gestureBound = false;

function loadPref() {
  try {
    if (typeof localStorage === 'undefined') return;
    const raw = localStorage.getItem(MUSIC_STORAGE_KEY);
    if (raw === '1') muted = true;
    else if (raw === '0') muted = false;
  } catch { /* ignore */ }
}

function savePref() {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(MUSIC_STORAGE_KEY, muted ? '1' : '0');
  } catch { /* ignore */ }
}

loadPref();

function ensureGraph() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!ctx) {
    try {
      ctx = new Ctx();
      masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      masterGain.connect(ctx.destination);

      // Soft ambient echo bus for starlight plucks
      delayNode = ctx.createDelay(1.0);
      delayNode.delayTime.value = 0.44;
      const fb = ctx.createGain();
      fb.gain.value = 0.34;
      const delayFilter = ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 1350;

      delayNode.connect(delayFilter);
      delayFilter.connect(fb);
      fb.connect(delayNode);
      delayFilter.connect(masterGain);
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

function playPadChord(chord, durSec) {
  if (!ctx || !masterGain || muted) return;
  const now = ctx.currentTime;

  // Warm low-pass filter sweeping gently across the chord duration
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 0.7;
  filter.frequency.setValueAtTime(420, now);
  filter.frequency.linearRampToValueAtTime(860, now + durSec * 0.45);
  filter.frequency.linearRampToValueAtTime(480, now + durSec);
  filter.connect(masterGain);

  // Soft pad voices (detuned sine + triangle pair for analog warmth)
  chord.pad.forEach((freq, i) => {
    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    const g = ctx.createGain();
    oscA.type = 'sine';
    oscB.type = 'triangle';
    oscA.frequency.setValueAtTime(freq, now);
    oscB.frequency.setValueAtTime(freq * 1.0025, now); // +4 cents chorus warmth

    const peak = i === 0 ? 0.075 : (i === 3 ? 0.032 : 0.052);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peak, now + 2.8);
    g.gain.setValueAtTime(peak * 0.88, now + durSec - 3.2);
    g.gain.exponentialRampToValueAtTime(0.0001, now + durSec);

    oscA.connect(g);
    oscB.connect(g);
    g.connect(filter);
    oscA.start(now);
    oscB.start(now);
    oscA.stop(now + durSec + 0.15);
    oscB.stop(now + durSec + 0.15);
  });

  // Deep breathing sub-bass root
  const sub = ctx.createOscillator();
  const subG = ctx.createGain();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(chord.root, now);
  subG.gain.setValueAtTime(0.0001, now);
  subG.gain.linearRampToValueAtTime(0.11, now + 2.2);
  subG.gain.setValueAtTime(0.09, now + durSec - 2.6);
  subG.gain.exponentialRampToValueAtTime(0.0001, now + durSec);
  sub.connect(subG);
  subG.connect(masterGain);
  sub.start(now);
  sub.stop(now + durSec + 0.15);
}

function playStarPluck(chord) {
  if (!ctx || !masterGain || !delayNode || muted) return;
  const now = ctx.currentTime;
  const notes = chord.scale;
  const freq = notes[Math.floor(Math.random() * notes.length)];
  const dur = 1.6 + Math.random() * 1.2;

  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = Math.random() < 0.7 ? 'sine' : 'triangle';
  osc.frequency.setValueAtTime(freq, now);

  const peak = 0.032 + Math.random() * 0.018;
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(peak, now + 0.04);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

  osc.connect(g);
  g.connect(masterGain);
  g.connect(delayNode);
  osc.start(now);
  osc.stop(now + dur + 0.08);
}

function scheduleNextChord() {
  if (!running || muted) return;
  const chord = CHORDS[chordIdx % CHORDS.length];
  const durSec = 9.5;
  playPadChord(chord, durSec + 1.8); // gentle overlap into next chord
  chordIdx = (chordIdx + 1) % CHORDS.length;
  chordTimer = setTimeout(scheduleNextChord, durSec * 1000);
}

function scheduleNextPluck() {
  if (!running || muted) return;
  const curChord = CHORDS[(chordIdx - 1 + CHORDS.length) % CHORDS.length];
  if (Math.random() < 0.78) {
    playStarPluck(curChord);
  }
  const waitMs = 1100 + Math.random() * 1700;
  arpTimer = setTimeout(scheduleNextPluck, waitMs);
}

function clearTimers() {
  if (chordTimer) { clearTimeout(chordTimer); chordTimer = null; }
  if (arpTimer) { clearTimeout(arpTimer); arpTimer = null; }
}

export const Music = {
  isMuted() {
    return muted;
  },

  init() {
    if (gestureBound || typeof window === 'undefined') return;
    gestureBound = true;
    const unlock = () => {
      if (!muted && !running) this.start();
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
  },

  start() {
    if (muted) return;
    const c = ensureGraph();
    if (!c) return;
    if (running) return;
    running = true;
    const now = c.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
    masterGain.gain.linearRampToValueAtTime(0.30, now + 1.8);
    scheduleNextChord();
    arpTimer = setTimeout(scheduleNextPluck, 1600);
  },

  stop() {
    running = false;
    clearTimers();
    if (ctx && masterGain) {
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
      masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.5);
    }
  },

  toggleMute() {
    muted = !muted;
    savePref();
    if (muted) this.stop();
    else this.start();
    return muted;
  }
};
