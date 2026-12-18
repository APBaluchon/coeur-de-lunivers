import { WORLD_R } from '../data/constants.js?v=121';
import { ITEMS } from '../data/items.js?v=121';
import { BIOMES } from '../data/universe.js?v=121';
import { isTileInPlanet } from '../core/math.js?v=121';
import { State } from '../core/state.js?v=121';
import { ensurePlanetAnomalies, ANOMALY_DEFS } from '../sim/anomalies.js?v=121';
import { ensurePlanetRaidState } from '../sim/raids.js?v=121';
import { canvas, miniCanvas, miniCtx, Cam } from './camera.js?v=121';

const MINI_ATMO = {
  temperate: '92, 182, 255',
  arid:      '242, 174, 92',
  volcanic:  '255, 108, 56',
  cryo:      '126, 224, 255',
  seuil:     '186, 122, 255'
};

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
  const activePlanet = State.planets.get(State.activePlanetId);
  const biome = BIOMES[activePlanet?.biome || 'temperate'] || BIOMES.temperate;
  const atmo = MINI_ATMO[biome.id] || MINI_ATMO.temperate;
  const cx = W / 2;
  const cy = H / 2;
  const r = Math.min(W, H) / 2 - 3;

  octx.fillStyle = '#080a10';
  octx.fillRect(0, 0, W, H);

  // Atmospheric halo on minimap
  const halo = octx.createRadialGradient(cx, cy, r * 0.85, cx, cy, r + 3);
  halo.addColorStop(0, `rgba(${atmo}, 0)`);
  halo.addColorStop(0.75, `rgba(${atmo}, 0.28)`);
  halo.addColorStop(1, `rgba(${atmo}, 0)`);
  octx.fillStyle = halo;
  octx.beginPath();
  octx.arc(cx, cy, r + 3, 0, Math.PI * 2);
  octx.fill();

  octx.save();
  octx.beginPath();
  octx.arc(cx, cy, r, 0, Math.PI * 2);
  octx.clip();
  octx.fillStyle = biome.schemColor || '#1c1c1f';
  octx.fillRect(0, 0, W, H);
  for (const [k, o] of State.ores.entries()) {
    const it = ITEMS[o.type];
    if (!it) continue;
    const sep = k.indexOf(',');
    const x = Number(k.slice(0, sep));
    const y = Number(k.slice(sep + 1));
    if (!isTileInPlanet(x, y)) continue;
    octx.fillStyle = it.color;
    octx.fillRect(cx + x * scale, cy + y * scale, 1.5, 1.5);
  }
  octx.restore();
  oreCachePlanet = State.activePlanetId;
  oreCacheSize = State.ores.size;
  oreCacheTime = now;
  return oreCacheCanvas;
}

export function drawMinimap() {
  const W = miniCanvas.width;
  const H = miniCanvas.height;
  const cx = W / 2;
  const cy = H / 2;
  const r = Math.min(W, H) / 2 - 3;
  const scale = r / WORLD_R;

  miniCtx.drawImage(ensureOreCache(W, H, scale), 0, 0);

  miniCtx.save();
  miniCtx.beginPath();
  miniCtx.arc(cx, cy, r, 0, Math.PI * 2);
  miniCtx.clip();

  for (const e of State.entities.values()) {
    miniCtx.fillStyle = e.type === 'hub'
      ? '#ffffff'
      : (e.type.startsWith('belt') ? '#7d8088' : '#d4d4dc');
    miniCtx.fillRect(
      cx + e.x * scale,
      cy + e.y * scale,
      Math.max(1.5, e.size * scale),
      Math.max(1.5, e.size * scale)
    );
  }

  // Planetary Anomalies (pulsing diamond markers on minimap)
  const anomalies = ensurePlanetAnomalies();
  const pulse = 0.72 + 0.28 * Math.sin(performance.now() * 0.005);
  for (const a of anomalies) {
    const def = ANOMALY_DEFS[a.kind];
    const ax = cx + (a.x + a.size / 2) * scale;
    const ay = cy + (a.y + a.size / 2) * scale;
    const ar = a.activated ? 2.6 : 3.4 * pulse;
    miniCtx.save();
    miniCtx.fillStyle = a.activated ? '#f5c96b' : (def?.color || '#c47cff');
    miniCtx.beginPath();
    miniCtx.moveTo(ax, ay - ar);
    miniCtx.lineTo(ax + ar, ay);
    miniCtx.lineTo(ax, ay + ar);
    miniCtx.lineTo(ax - ar, ay);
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
      const ox = cx + (op.x + op.size / 2) * scale;
      const oy = cy + (op.y + op.size / 2) * scale;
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
        const fx = cx + f.x * scale;
        const fy = cy + f.y * scale;
        miniCtx.fillRect(fx - 1, fy - 1, 2.2, 2.2);
      }
    }
    if (raid.enemies.length > 0) {
      miniCtx.fillStyle = '#ff4757';
      for (const en of raid.enemies) {
        const ex = cx + en.x * scale;
        const ey = cy + en.y * scale;
        miniCtx.fillRect(ex - 1.5, ey - 1.5, 3, 3);
      }
    } else if (raid.warningFired && raid.timer <= 45) {
      const fx = raid.flank === 1 ? cx + r - 5 : raid.flank === 3 ? cx - r + 5 : cx;
      const fy = raid.flank === 0 ? cy - r + 5 : raid.flank === 2 ? cy + r - 5 : cy;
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
    cx + tl.x * scale,
    cy + tl.y * scale,
    (br.x - tl.x) * scale,
    (br.y - tl.y) * scale
  );
  miniCtx.restore();

  // Crisp atmospheric rim around the circular minimap planet
  const activePlanet = State.planets.get(State.activePlanetId);
  const atmo = MINI_ATMO[activePlanet?.biome || 'temperate'] || MINI_ATMO.temperate;
  miniCtx.save();
  miniCtx.strokeStyle = `rgba(${atmo}, 0.72)`;
  miniCtx.lineWidth = 1.4;
  miniCtx.beginPath();
  miniCtx.arc(cx, cy, r, 0, Math.PI * 2);
  miniCtx.stroke();
  miniCtx.restore();
}
