import { WORLD_R } from '../data/constants.js?v=105';
import { ITEMS } from '../data/items.js?v=105';
import { State } from '../core/state.js?v=105';
import { ensurePlanetAnomalies, ANOMALY_DEFS } from '../sim/anomalies.js?v=105';
import { ensurePlanetRaidState } from '../sim/raids.js?v=105';
import { canvas, miniCanvas, miniCtx, Cam } from './camera.js?v=105';

let oreCacheCanvas = null;
let oreCachePlanet = null;
let oreCacheTime = 0;
let oreCacheSize = 0;

function ensureOreCache(W, H, scale) {
  const now = performance.now();
  const dirty = !oreCacheCanvas ||
    oreCacheCanvas.width !== W ||
    oreCacheCanvas.height !== H ||
    oreCachePlanet !== State.activePlanetId ||
    oreCacheSize !== State.ores.size ||
    (now - oreCacheTime) > 2000;
  if (!dirty) return oreCacheCanvas;

  if (!oreCacheCanvas) oreCacheCanvas = document.createElement('canvas');
  oreCacheCanvas.width = W;
  oreCacheCanvas.height = H;
  const octx = oreCacheCanvas.getContext('2d');
  octx.fillStyle = '#1c1c1f';
  octx.fillRect(0, 0, W, H);
  for (const [k, o] of State.ores.entries()) {
    const it = ITEMS[o.type];
    if (!it) continue;
    const sep = k.indexOf(',');
    const x = Number(k.slice(0, sep));
    const y = Number(k.slice(sep + 1));
    octx.fillStyle = it.color;
    octx.fillRect((x + WORLD_R) * scale, (y + WORLD_R) * scale, 1.5, 1.5);
  }
  oreCachePlanet = State.activePlanetId;
  oreCacheSize = State.ores.size;
  oreCacheTime = now;
  return oreCacheCanvas;
}

export function drawMinimap() {
  const W = miniCanvas.width;
  const H = miniCanvas.height;
  const scale = W / (WORLD_R * 2);

  miniCtx.drawImage(ensureOreCache(W, H, scale), 0, 0);

  for (const e of State.entities.values()) {
    miniCtx.fillStyle = e.type === 'hub'
      ? '#ffffff'
      : (e.type.startsWith('belt') ? '#7d8088' : '#d4d4dc');
    miniCtx.fillRect(
      (e.x + WORLD_R) * scale,
      (e.y + WORLD_R) * scale,
      Math.max(1.5, e.size * scale),
      Math.max(1.5, e.size * scale)
    );
  }

  // Planetary Anomalies (pulsing diamond markers on minimap)
  const anomalies = ensurePlanetAnomalies();
  const pulse = 0.72 + 0.28 * Math.sin(performance.now() * 0.005);
  for (const a of anomalies) {
    const def = ANOMALY_DEFS[a.kind];
    const ax = (a.x + a.size / 2 + WORLD_R) * scale;
    const ay = (a.y + a.size / 2 + WORLD_R) * scale;
    const r = a.activated ? 2.6 : 3.4 * pulse;
    miniCtx.save();
    miniCtx.fillStyle = a.activated ? '#f5c96b' : (def?.color || '#c47cff');
    miniCtx.beginPath();
    miniCtx.moveTo(ax, ay - r);
    miniCtx.lineTo(ax + r, ay);
    miniCtx.lineTo(ax, ay + r);
    miniCtx.lineTo(ax - r, ay);
    miniCtx.closePath();
    miniCtx.fill();
    miniCtx.restore();
  }

  // Active Raid Enemies, Pirate Outposts, Fighters & Incoming Flank Warning on Minimap
  const raid = ensurePlanetRaidState();
  if (raid) {
    // Living Pirate Outposts (crimson bordered squares)
    for (const op of (raid.outposts || [])) {
      if (op.destroyed) continue;
      const ox = (op.x + op.size / 2 + WORLD_R) * scale;
      const oy = (op.y + op.size / 2 + WORLD_R) * scale;
      miniCtx.fillStyle = '#ff385c';
      miniCtx.fillRect(ox - 2.5, oy - 2.5, 5, 5);
      miniCtx.strokeStyle = '#ffffff';
      miniCtx.lineWidth = 0.8;
      miniCtx.strokeRect(ox - 2.5, oy - 2.5, 5, 5);
    }
    // Autonomous Combat Fighters (cyan dots)
    if (raid.fighters && raid.fighters.length > 0) {
      miniCtx.fillStyle = '#5ec9f2';
      for (const f of raid.fighters) {
        const fx = (f.x + WORLD_R) * scale;
        const fy = (f.y + WORLD_R) * scale;
        miniCtx.fillRect(fx - 1, fy - 1, 2.2, 2.2);
      }
    }
    if (raid.enemies.length > 0) {
      miniCtx.fillStyle = '#ff4757';
      for (const en of raid.enemies) {
        const ex = (en.x + WORLD_R) * scale;
        const ey = (en.y + WORLD_R) * scale;
        miniCtx.fillRect(ex - 1.5, ey - 1.5, 3, 3);
      }
    } else if (raid.warningFired && raid.timer <= 45) {
      const fx = raid.flank === 1 ? W - 6 : raid.flank === 3 ? 6 : W / 2;
      const fy = raid.flank === 0 ? 6 : raid.flank === 2 ? H - 6 : H / 2;
      miniCtx.save();
      miniCtx.fillStyle = `rgba(255, 71, 87, ${(0.45 + 0.55 * pulse).toFixed(2)})`;
      miniCtx.beginPath();
      miniCtx.arc(fx, fy, 4.5, 0, Math.PI * 2);
      miniCtx.fill();
      miniCtx.restore();
    }
  }

  const tl = Cam.s2w(0, 0);
  const br = Cam.s2w(canvas.width, canvas.height);
  miniCtx.strokeStyle = '#ffffff';
  miniCtx.lineWidth = 1;
  miniCtx.strokeRect(
    (tl.x + WORLD_R) * scale,
    (tl.y + WORLD_R) * scale,
    (br.x - tl.x) * scale,
    (br.y - tl.y) * scale
  );
}
