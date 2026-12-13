/* Lightweight Procedural Web Audio Synthesizer (Zero external assets, safe in headless/SSR) */

const SFX_STORAGE_KEY = 'coeur_univers_sfx_v1';

let audioCtx = null;
let muted = false;
let lastSoundAt = {};

function loadMutePref() {
  try {
    if (typeof localStorage === 'undefined') return;
    const raw = localStorage.getItem(SFX_STORAGE_KEY);
    if (raw === '1') muted = true;
    else if (raw === '0') muted = false;
  } catch { /* ignore storage errors */ }
}

function saveMutePref() {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(SFX_STORAGE_KEY, muted ? '1' : '0');
  } catch { /* ignore storage errors */ }
}

loadMutePref();

function ensureCtx() {
  if (muted) return null;
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function tone(ctx, { freq = 440, endFreq = null, type = 'sine', dur = 0.08, gain = 0.06, delay = 0 }) {
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq && endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + dur);
  }
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(gain, now + Math.min(0.012, dur * 0.25));
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + dur + 0.01);
}

export const SFX = {
  isMuted() {
    return muted;
  },

  toggleMute() {
    muted = !muted;
    saveMutePref();
    if (!muted) this.play('click');
    return muted;
  },

  setMuted(val) {
    muted = Boolean(val);
    saveMutePref();
  },

  play(kind) {
    if (muted) return;
    const nowMs = Date.now();
    const minGap = kind === 'place' || kind === 'build' ? 45 : 30;
    if (nowMs - (lastSoundAt[kind] || 0) < minGap) return;
    lastSoundAt[kind] = nowMs;

    const ctx = ensureCtx();
    if (!ctx) return;

    try {
      switch (kind) {
        case 'place':
          tone(ctx, { freq: 310, endFreq: 420, type: 'triangle', dur: 0.055, gain: 0.045 });
          break;
        case 'build':
          tone(ctx, { freq: 520, endFreq: 680, type: 'sine', dur: 0.07, gain: 0.032 });
          break;
        case 'cancel':
          tone(ctx, { freq: 300, endFreq: 190, type: 'triangle', dur: 0.08, gain: 0.045 });
          break;
        case 'mine':
          tone(ctx, { freq: 210, endFreq: 135, type: 'square', dur: 0.05, gain: 0.03 });
          break;
        case 'craft':
          tone(ctx, { freq: 440, endFreq: 560, type: 'triangle', dur: 0.06, gain: 0.04 });
          tone(ctx, { freq: 660, endFreq: 740, type: 'sine', dur: 0.08, gain: 0.035, delay: 0.05 });
          break;
        case 'tech':
          tone(ctx, { freq: 440, type: 'sine', dur: 0.14, gain: 0.055, delay: 0 });
          tone(ctx, { freq: 554.37, type: 'sine', dur: 0.16, gain: 0.055, delay: 0.09 });
          tone(ctx, { freq: 659.25, type: 'sine', dur: 0.24, gain: 0.06, delay: 0.18 });
          break;
        case 'space':
          tone(ctx, { freq: 240, endFreq: 480, type: 'sine', dur: 0.22, gain: 0.04 });
          tone(ctx, { freq: 360, endFreq: 720, type: 'triangle', dur: 0.22, gain: 0.022, delay: 0.04 });
          break;
        case 'weather':
          tone(ctx, { freq: 280, endFreq: 340, type: 'sine', dur: 0.25, gain: 0.035 });
          break;
        case 'copy':
          tone(ctx, { freq: 580, endFreq: 720, type: 'sine', dur: 0.06, gain: 0.04 });
          break;
        case 'error':
          tone(ctx, { freq: 185, endFreq: 130, type: 'sawtooth', dur: 0.10, gain: 0.035 });
          break;
        case 'click':
        default:
          tone(ctx, { freq: 480, endFreq: 520, type: 'sine', dur: 0.035, gain: 0.03 });
          break;
      }
    } catch { /* ignore Web Audio hiccups */ }
  }
};
