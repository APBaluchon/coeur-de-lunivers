import { TILE, WORLD_R, AMBIENT_TEMP, DX, DY } from '../data/constants.js?v=121';
import { ITEMS, isLiquidResource } from '../data/items.js?v=121';
import {
  BUILDINGS, getFamily, isBeltType, isWallType, isSorterType, isMinerType
} from '../data/buildings.js?v=121';
import { RECIPES } from '../data/recipes.js?v=121';
import { BIOMES } from '../data/universe.js?v=121';
import { keyXY, heatIdx, isTileInPlanet } from '../core/math.js?v=121';
import { State } from '../core/state.js?v=121';
import { getPlanetDayState, getActivePlanet } from '../core/planets.js?v=121';
import { Sim } from '../sim/simulation.js?v=121';
import { getSplitterPorts } from '../sim/entities.js?v=121';
import { getNodeLinkRadius, getNodeSupplyRadius } from '../sim/powerGrid.js?v=121';
import { getBuildingSpeedSummary } from '../sim/metrics.js?v=121';
import { isFootprintCoveredByPower, getEntityBottleneckStatus } from '../sim/diagnostics.js?v=121';
import { previewBlueprintAt } from '../sim/blueprints.js?v=121';
import { computeBeltPath } from '../sim/beltPath.js?v=121';
import { getSourceCandidateItems } from '../sim/sorters.js?v=121';
import { ensureZones, getZoneById, getZoneCentroid } from '../sim/zones.js?v=121';
import { ensurePlanetAnomalies, ANOMALY_DEFS } from '../sim/anomalies.js?v=121';
import { ensurePlanetRaidState, getEntityMaxHp, getMilitaryMults } from '../sim/raids.js?v=121';
import { Atlas } from './atlas.js?v=121';
import { canvas, ctx, Cam } from './camera.js?v=121';

const BUILDING_PALETTE = {
  hub:       ['#363d4a', '#7cd2f5', '#1d222b'],
  miner:     ['#3c4350', '#181b21', '#222730'],
  pump:      ['#2d4152', '#131d26', '#182936'],
  furnace:   ['#453c3c', '#18161a', '#231c1e'],
  assembler: ['#38434a', '#181c21', '#1f262c'],
  chemplant: ['#28403e', '#121f1e', '#162827'],
  pylon:     ['#343a46', '#181b21', '#20242c'],
  wind:      ['#364654', '#18212b', '#22303d'],
  coalgen:     ['#3e3b3f', '#18171c', '#222026'],
  solar:       ['#28374a', '#151c26', '#193252'],
  accumulator: ['#263838', '#151f20', '#1a2c2b'],
  geothermal:  ['#4a2c26', '#1c1212', '#2b1917'],
  nuclear:     ['#223d35', '#101c19', '#162b26'],
  splitter:    ['#2b3340', '#151920', '#1d242e'],
  radiator:       ['#3c444f', '#181c22', '#232933'],
  dyson_receiver: ['#3d3221', '#f5c96b', '#241c13'],
  beacon:         ['#26344a', '#7cd2f5', '#151f2e'],
  wall:           ['#424a57', '#8e99ab', '#262b33'],
  turret_gun:     ['#3d342a', '#e0a34a', '#241e17'],
  turret_laser:   ['#243045', '#66e6ff', '#141c2b'],
  turret_cryo:    ['#1e3645', '#7ce8ff', '#11222e'],
  turret_plasma:  ['#3d2133', '#ff6b9d', '#24121e'],
  shield_gen:     ['#1c2e45', '#5ec9f2', '#101d2e'],
  combat_hangar:  ['#222e38', '#6be09a', '#131c24'],
  silo:           ['#3e444f', '#181b21', '#242933'],
  orbital_hub: ['#2d3448', '#8c7ae6', '#191f2e']
};

// 2.5D oblique architectural height (in tiles) & front facade styling per building family
const BUILDING_25D = {
  hub:            { h: 0.48, wall: '#232934', trim: '#151922', style: 'hub' },
  miner:          { h: 0.26, wall: '#282d37', trim: '#171a20', style: 'vent' },
  pump:           { h: 0.25, wall: '#1d2d3b', trim: '#111c26', style: 'pump' },
  furnace:        { h: 0.32, wall: '#2e2526', trim: '#1b1416', style: 'furnace' },
  assembler:      { h: 0.34, wall: '#252e34', trim: '#151b20', style: 'assembler' },
  chemplant:      { h: 0.36, wall: '#1a2c2b', trim: '#0f1b1a', style: 'chem' },
  pylon:          { h: 0.32, wall: '#222731', trim: '#14171d', style: 'pylon' },
  wind:           { h: 0.30, wall: '#24323f', trim: '#141d26', style: 'vent' },
  coalgen:        { h: 0.38, wall: '#2a272b', trim: '#17151a', style: 'coal' },
  solar:          { h: 0.11, wall: '#1b2636', trim: '#101722', style: 'flat' },
  accumulator:    { h: 0.26, wall: '#1a2828', trim: '#0f1818', style: 'accumulator' },
  geothermal:     { h: 0.38, wall: '#331d19', trim: '#1d100e', style: 'geo' },
  nuclear:        { h: 0.44, wall: '#162924', trim: '#0c1815', style: 'nuclear' },
  splitter:       { h: 0.14, wall: '#1e242e', trim: '#12161d', style: 'flat' },
  radiator:       { h: 0.22, wall: '#282e37', trim: '#171b21', style: 'vent' },
  dyson_receiver: { h: 0.42, wall: '#292115', trim: '#17120a', style: 'dyson' },
  beacon:         { h: 0.40, wall: '#1d293d', trim: '#101824', style: 'assembler' },
  wall:           { h: 0.28, wall: '#2e343e', trim: '#1a1e24', style: 'flat' },
  turret_gun:     { h: 0.32, wall: '#2e271f', trim: '#1a1510', style: 'vent' },
  turret_laser:   { h: 0.36, wall: '#1b2436', trim: '#0f1522', style: 'assembler' },
  turret_cryo:    { h: 0.34, wall: '#162936', trim: '#0d1a24', style: 'pump' },
  turret_plasma:  { h: 0.36, wall: '#2e1826', trim: '#1a0d16', style: 'furnace' },
  shield_gen:     { h: 0.42, wall: '#162438', trim: '#0c1524', style: 'hub' },
  combat_hangar:  { h: 0.36, wall: '#19242e', trim: '#0e161d', style: 'orbital' },
  silo:           { h: 0.34, wall: '#282d36', trim: '#171a20', style: 'silo' },
  orbital_hub:    { h: 0.44, wall: '#1e2436', trim: '#111522', style: 'orbital' }
};

const FLUID_ITEMS = new Set(['h2o', 'oil', 'h2cell', 'fuel', 'cryo', 'lube']);
const GEAR_ITEMS = new Set(['gear', 'motor']);
const CIRCUIT_ITEMS = new Set(['circuit', 'aicore', 'overclock', 'condenser']);
const GEM_ITEMS = new Set(['quartz', 'lens', 'laser', 'diamond']);
const CORE_ITEMS = new Set(['supra', 'magcon', 'isotope', 'antimatter', 'probe', 'telescope', 'singularity']);

function traceRoundedRect(x, y, w, h, rTL, rTR, rBR, rBL) {
  ctx.beginPath();
  ctx.moveTo(x + rTL, y);
  ctx.lineTo(x + w - rTR, y);
  if (rTR > 0) ctx.quadraticCurveTo(x + w, y, x + w, y + rTR);
  ctx.lineTo(x + w, y + h - rBR);
  if (rBR > 0) ctx.quadraticCurveTo(x + w, y + h, x + w - rBR, y + h);
  ctx.lineTo(x + rBL, y + h);
  if (rBL > 0) ctx.quadraticCurveTo(x, y + h, x, y + h - rBL);
  ctx.lineTo(x, y + rTL);
  if (rTL > 0) ctx.quadraticCurveTo(x, y, x + rTL, y);
  ctx.closePath();
}

function traceLiquidPerimeter(sx, sy, szX, szY, n, e, s, w, nw, ne, se, sw, pad, rad) {
  const x0 = w ? sx : sx + pad;
  const y0 = n ? sy : sy + pad;
  const x1 = e ? sx + szX : sx + szX - pad;
  const y1 = s ? sy + szY : sy + szY - pad;

  const cvxTL = !n && !w;
  const cvxTR = !n && !e;
  const cvxBR = !s && !e;
  const cvxBL = !s && !w;
  const cncTL = n && w && !nw;
  const cncTR = n && e && !ne;
  const cncBR = s && e && !se;
  const cncBL = s && w && !sw;

  ctx.beginPath();
  // Start after TL corner on top edge
  if (cvxTL) ctx.moveTo(x0 + rad, y0);
  else if (cncTL) ctx.moveTo(sx + pad, sy);
  else ctx.moveTo(x0, y0);

  // Top edge -> TR corner
  if (cvxTR) {
    ctx.lineTo(x1 - rad, y0);
    ctx.quadraticCurveTo(x1, y0, x1, y0 + rad);
  } else if (cncTR) {
    ctx.lineTo(sx + szX - pad, sy);
    ctx.arc(sx + szX, sy, pad, Math.PI, Math.PI * 0.5, true);
  } else {
    ctx.lineTo(x1, y0);
  }

  // Right edge -> BR corner
  if (cvxBR) {
    ctx.lineTo(x1, y1 - rad);
    ctx.quadraticCurveTo(x1, y1, x1 - rad, y1);
  } else if (cncBR) {
    ctx.lineTo(sx + szX, sy + szY - pad);
    ctx.arc(sx + szX, sy + szY, pad, Math.PI * 1.5, Math.PI, true);
  } else {
    ctx.lineTo(x1, y1);
  }

  // Bottom edge -> BL corner
  if (cvxBL) {
    ctx.lineTo(x0 + rad, y1);
    ctx.quadraticCurveTo(x0, y1, x0, y1 - rad);
  } else if (cncBL) {
    ctx.lineTo(sx + pad, sy + szY);
    ctx.arc(sx, sy + szY, pad, 0, Math.PI * 1.5, true);
  } else {
    ctx.lineTo(x0, y1);
  }

  // Left edge -> TL corner
  if (cvxTL) {
    ctx.lineTo(x0, y0 + rad);
    ctx.quadraticCurveTo(x0, y0, x0 + rad, y0);
  } else if (cncTL) {
    ctx.lineTo(sx, sy + pad);
    ctx.arc(sx, sy, pad, Math.PI * 0.5, 0, true);
  } else {
    ctx.lineTo(x0, y0);
  }

  ctx.closePath();
}

function traceExposedLiquidEdges(sx, sy, szX, szY, n, e, s, w, nw, ne, se, sw, pad, rad) {
  const x0 = w ? sx : sx + pad;
  const y0 = n ? sy : sy + pad;
  const x1 = e ? sx + szX : sx + szX - pad;
  const y1 = s ? sy + szY : sy + szY - pad;
  const rTL = (!n && !w) ? rad : 0;
  const rTR = (!n && !e) ? rad : 0;
  const rBR = (!s && !e) ? rad : 0;
  const rBL = (!s && !w) ? rad : 0;

  ctx.beginPath();
  // Exposed straight edges & outer convex corners
  if (!n) {
    ctx.moveTo(x0 + rTL, y0);
    ctx.lineTo(x1 - rTR, y0);
    if (!e && rTR > 0) ctx.quadraticCurveTo(x1, y0, x1, y0 + rTR);
  }
  if (!e) {
    ctx.moveTo(x1, y0 + rTR);
    ctx.lineTo(x1, y1 - rBR);
    if (!s && rBR > 0) ctx.quadraticCurveTo(x1, y1, x1 - rBR, y1);
  }
  if (!s) {
    ctx.moveTo(x1 - rBR, y1);
    ctx.lineTo(x0 + rBL, y1);
    if (!w && rBL > 0) ctx.quadraticCurveTo(x0, y1, x0, y1 - rBL);
  }
  if (!w) {
    ctx.moveTo(x0, y1 - rBL);
    ctx.lineTo(x0, y0 + rTL);
    if (!n && rTL > 0) ctx.quadraticCurveTo(x0, y0, x0 + rTL, y0);
  }
  // Exposed inner concave corner arcs (exact tangent join with straight neighbor banks!)
  if (n && w && !nw) {
    ctx.moveTo(sx, sy + pad);
    ctx.arc(sx, sy, pad, Math.PI * 0.5, 0, true);
  }
  if (n && e && !ne) {
    ctx.moveTo(sx + szX - pad, sy);
    ctx.arc(sx + szX, sy, pad, Math.PI, Math.PI * 0.5, true);
  }
  if (s && e && !se) {
    ctx.moveTo(sx + szX, sy + szY - pad);
    ctx.arc(sx + szX, sy + szY, pad, Math.PI * 1.5, Math.PI, true);
  }
  if (s && w && !sw) {
    ctx.moveTo(sx + pad, sy + szY);
    ctx.arc(sx, sy + szY, pad, 0, Math.PI * 1.5, true);
  }
}

function drawLiquidBank(tx, ty, sx, sy, szX, szY, type) {
  const same = (x, y) => State.ores.get(keyXY(x, y))?.type === type;
  const n = same(tx, ty - 1);
  const e = same(tx + 1, ty);
  const s = same(tx, ty + 1);
  const w = same(tx - 1, ty);
  const nw = same(tx - 1, ty - 1);
  const ne = same(tx + 1, ty - 1);
  const se = same(tx + 1, ty + 1);
  const sw = same(tx - 1, ty + 1);
  if (n && e && s && w && nw && ne && se && sw) return;

  const sz = Math.min(szX, szY);
  const pad = Math.max(2, Math.round(sz * 0.09));
  const bank = Math.max(2, Math.round(sz * 0.09));
  const rad = sz * 0.36;
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = type === 'h2o' ? '#0d1f2d' : '#0d0b12';
  ctx.lineWidth = bank * 2;
  traceExposedLiquidEdges(sx, sy, szX, szY, n, e, s, w, nw, ne, se, sw, pad, rad);
  ctx.stroke();
  ctx.restore();
}

function drawLiquidTile(tx, ty, sx, sy, szX, szY, type, t) {
  const same = (x, y) => State.ores.get(keyXY(x, y))?.type === type;
  const n = same(tx, ty - 1);
  const e = same(tx + 1, ty);
  const s = same(tx, ty + 1);
  const w = same(tx - 1, ty);
  const nw = same(tx - 1, ty - 1);
  const ne = same(tx + 1, ty - 1);
  const se = same(tx + 1, ty + 1);
  const sw = same(tx - 1, ty + 1);
  const allOrtho = n && e && s && w;
  const allDiag = nw && ne && se && sw;

  const sz = Math.min(szX, szY);
  const pad = Math.max(2, Math.round(sz * 0.09));
  const rad = sz * 0.36;
  const isWater = type === 'h2o';

  // 1. Unified continuous liquid body (with exact concave notches at inner corners!)
  ctx.fillStyle = isWater ? '#195b7e' : '#14131b';
  traceLiquidPerimeter(sx, sy, szX, szY, n, e, s, w, nw, ne, se, sw, pad, rad);
  ctx.fill();

  // 2. Soft feathered deep-basin shading in interior tiles (no blocky grid steps)
  if (allOrtho && allDiag) {
    const grad = ctx.createRadialGradient(
      sx + szX * 0.5, sy + szY * 0.5, sz * 0.05,
      sx + szX * 0.5, sy + szY * 0.5, sz * 0.85
    );
    if (isWater) {
      grad.addColorStop(0, 'rgba(9, 41, 62, 0.42)');
      grad.addColorStop(1, 'rgba(9, 41, 62, 0)');
    } else {
      grad.addColorStop(0, 'rgba(5, 4, 9, 0.48)');
      grad.addColorStop(1, 'rgba(5, 4, 9, 0)');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(sx, sy, szX, szY);
  }

  // 3. Opaque coastal shelf & shoreline foam stroked ONLY on exposed edges + concave arcs (zero alpha-doubling!)
  if (!allOrtho || !allDiag) {
    ctx.save();
    traceLiquidPerimeter(sx, sy, szX, szY, n, e, s, w, nw, ne, se, sw, pad, rad);
    ctx.clip();

    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
    traceExposedLiquidEdges(sx, sy, szX, szY, n, e, s, w, nw, ne, se, sw, pad, rad);
    ctx.strokeStyle = isWater ? '#297ba1' : '#231f2e';
    ctx.lineWidth = Math.max(3, sz * 0.24);
    ctx.stroke();

    traceExposedLiquidEdges(sx, sy, szX, szY, n, e, s, w, nw, ne, se, sw, pad, rad);
    ctx.strokeStyle = isWater ? '#69bee0' : '#3a334c';
    ctx.lineWidth = Math.max(1.4, sz * 0.07);
    ctx.stroke();
    ctx.restore();
  }

  // 4. Organic, grid-breaking animated surface caustics / oil iridescence
  if (sz >= 13) {
    const h1 = Math.abs(Math.sin(tx * 12.9898 + ty * 78.233) * 43758.5453) % 1;
    const h2 = Math.abs(Math.sin(tx * 39.346 + ty * 11.135) * 24634.6345) % 1;
    ctx.save();
    traceLiquidPerimeter(sx, sy, szX, szY, n, e, s, w, nw, ne, se, sw, pad, rad);
    ctx.clip();

    if (isWater) {
      const drift = Math.sin(t * 1.35 + tx * 0.65 + ty * 0.9 + h1 * 6.28) * sz * 0.14;
      const alpha = 0.16 + 0.14 * Math.sin(t * 2.0 + h2 * 6.28);
      if (h1 > 0.28) {
        const wy = sy + szY * (0.22 + h2 * 0.56);
        const wLen = szX * (0.28 + h1 * 0.32);
        const wx = sx + szX * (0.14 + (1 - h1) * 0.35) + drift;
        ctx.strokeStyle = `rgba(175, 234, 255, ${alpha.toFixed(2)})`;
        ctx.lineWidth = Math.max(1, sz * 0.042);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.quadraticCurveTo(wx + wLen * 0.5, wy - sz * 0.045, wx + wLen, wy);
        ctx.stroke();
      }
      if (h2 > 0.68) {
        const spark = Math.max(0, Math.sin(t * 2.6 + h1 * 12.0));
        if (spark > 0.45) {
          ctx.fillStyle = `rgba(225, 248, 255, ${((spark - 0.45) * 0.75).toFixed(2)})`;
          ctx.fillRect(sx + szX * (0.25 + h1 * 0.5) + drift * 0.4, sy + szY * (0.25 + (1 - h2) * 0.5), Math.max(2, sz * 0.09), Math.max(1.2, sz * 0.045));
        }
      }
    } else {
      const drift = Math.sin(t * 0.65 + tx * 0.8 + ty * 0.6 + h1 * 6.28) * sz * 0.12;
      if (h1 > 0.25) {
        ctx.strokeStyle = h2 > 0.5 ? 'rgba(136, 98, 190, 0.34)' : 'rgba(72, 156, 170, 0.30)';
        ctx.lineWidth = Math.max(1.4, sz * 0.065);
        ctx.lineCap = 'round';
        const wy = sy + szY * (0.24 + h2 * 0.52);
        const wx = sx + szX * 0.14 + drift;
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.quadraticCurveTo(wx + szX * 0.32, wy + (h1 - 0.5) * szY * 0.22, wx + szX * 0.64, wy - (h1 - 0.5) * szY * 0.14);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

function getTurnAngles(turnFrom, exitDir) {
  const a0 = Math.atan2(-DY[exitDir], -DX[exitDir]);
  const a1 = Math.atan2(-DY[turnFrom], -DX[turnFrom]);
  let da = a1 - a0;
  while (da > Math.PI) da -= Math.PI * 2;
  while (da < -Math.PI) da += Math.PI * 2;
  return { a0, da };
}

const BIOME_ATMO_RGB = {
  temperate: '92, 182, 255',
  arid:      '242, 174, 92',
  volcanic:  '255, 108, 56',
  cryo:      '126, 224, 255',
  seuil:     '186, 122, 255'
};

const SPACE_STARS = Array.from({ length: 120 }, (_, i) => {
  const s1 = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  const s2 = Math.sin(i * 269.5 + 183.3) * 43758.5453;
  const s3 = Math.sin(i * 419.2 + 71.9) * 43758.5453;
  const fx = s1 - Math.floor(s1);
  const fy = s2 - Math.floor(s2);
  const fb = s3 - Math.floor(s3);
  return {
    fx,
    fy,
    r: 0.7 + fb * 1.4,
    a: 0.25 + fb * 0.65,
    tint: i % 9 === 0 ? '#b8dcff' : (i % 13 === 0 ? '#ffe4b8' : '#ffffff')
  };
});

export const Render = {
  draw(mouseWorld) {
    const activePlanet = State.planets.get(State.activePlanetId);
    const biome = BIOMES[activePlanet?.biome || 'temperate'] || BIOMES.temperate;
    const atmoRgb = BIOME_ATMO_RGB[biome.id] || BIOME_ATMO_RGB.temperate;

    ctx.imageSmoothingEnabled = false;
    // Deep space void outside the circular planet
    ctx.fillStyle = '#07090f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const tl = Cam.s2w(0, 0);
    const br = Cam.s2w(canvas.width, canvas.height);
    const minX = Math.max(-WORLD_R, Math.floor(tl.x) - 1);
    const maxX = Math.min(WORLD_R - 1, Math.ceil(br.x) + 1);
    const minY = Math.max(-WORLD_R, Math.floor(tl.y) - 1);
    const maxY = Math.min(WORLD_R - 1, Math.ceil(br.y) + 1);
    const ts = TILE * Cam.zoom;
    const schem = Cam.zoom < 0.48;
    const t = State.tick / 60;
    const dtSim = this._lastSimT === undefined ? 0 : Math.max(0, Math.min(0.25, t - this._lastSimT));
    this._lastSimT = t;
    const dsFrame = getPlanetDayState(activePlanet);
    this._windPhase = (this._windPhase || 0) + dtSim * (2.6 * Math.max(0.35, dsFrame.windNow));

    // Planet disk geometry in screen space
    const pc = Cam.w2s(0, 0);
    const pr = WORLD_R * ts;
    const cornerDist = Math.max(
      Math.hypot(0 - pc.x, 0 - pc.y),
      Math.hypot(canvas.width - pc.x, 0 - pc.y),
      Math.hypot(0 - pc.x, canvas.height - pc.y),
      Math.hypot(canvas.width - pc.x, canvas.height - pc.y)
    );
    const edgeVisible = cornerDist > pr - 4;

    if (edgeVisible) {
      // Subtle parallax starfield in space around the planet
      ctx.save();
      const pxOff = -(Cam.x * 2.4);
      const pyOff = -(Cam.y * 2.4);
      for (let i = 0; i < SPACE_STARS.length; i++) {
        const st = SPACE_STARS[i];
        let sx = (st.fx * canvas.width + pxOff) % canvas.width;
        let sy = (st.fy * canvas.height + pyOff) % canvas.height;
        if (sx < 0) sx += canvas.width;
        if (sy < 0) sy += canvas.height;
        if (Math.hypot(sx - pc.x, sy - pc.y) < pr + 4) continue;
        const tw = 0.72 + 0.28 * Math.sin(t * 1.8 + i * 1.7);
        ctx.globalAlpha = st.a * tw;
        ctx.fillStyle = st.tint;
        ctx.fillRect(sx, sy, st.r, st.r);
      }
      ctx.restore();

      // Atmospheric glow halo around the planet disk
      const haloOut = pr + Math.max(40, Math.min(180, ts * 5.2));
      const haloIn = Math.max(0, pr * 0.92);
      const grad = ctx.createRadialGradient(pc.x, pc.y, haloIn, pc.x, pc.y, haloOut);
      grad.addColorStop(0, `rgba(${atmoRgb}, 0.0)`);
      grad.addColorStop(0.58, `rgba(${atmoRgb}, 0.26)`);
      grad.addColorStop(0.76, `rgba(${atmoRgb}, 0.14)`);
      grad.addColorStop(1, `rgba(${atmoRgb}, 0.0)`);
      ctx.save();
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(pc.x, pc.y, haloOut, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Clip terrain & surface details to the circular planet disk
    ctx.save();
    ctx.beginPath();
    ctx.arc(pc.x, pc.y, pr, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = biome.clearColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 1. Neutral Terrain, Ores & Thermal Overlay
    const liquidTiles = [];
    for (let ty = minY; ty <= maxY; ty++) {
      for (let tx = minX; tx <= maxX; tx++) {
        if (!isTileInPlanet(tx, ty)) continue;
        const p = Cam.w2s(tx, ty);
        const pNext = Cam.w2s(tx + 1, ty + 1);
        const sx = Math.floor(p.x);
        const sy = Math.floor(p.y);
        const szX = Math.floor(pNext.x) - sx;
        const szY = Math.floor(pNext.y) - sy;
        if (schem) {
          ctx.fillStyle = biome.schemColor;
          ctx.fillRect(sx, sy, szX, szY);
        } else {
          const gKey = `ground_${biome.id}_${Math.abs((tx * 19 + ty * 37) % 8)}`;
          ctx.drawImage(Atlas.tex[gKey] || Atlas.tex.ground_0, sx, sy, szX, szY);
        }

        const ore = State.ores.get(keyXY(tx, ty));
        if (ore) {
          if (schem) {
            ctx.fillStyle = ITEMS[ore.type].color;
            ctx.fillRect(sx, sy, szX, szY);
          } else if (isLiquidResource(ore.type)) {
            liquidTiles.push({ tx, ty, sx, sy, szX, szY, type: ore.type });
          } else {
            ctx.drawImage(Atlas.tex['ore_' + ore.type], sx, sy, szX, szY);
          }
        }
      }
    }

    // 1b. Two-pass seamless liquid basins (outer damp banks first, then continuous surface)
    if (liquidTiles.length) {
      for (const lt of liquidTiles) drawLiquidBank(lt.tx, lt.ty, lt.sx, lt.sy, lt.szX, lt.szY, lt.type);
      for (const lt of liquidTiles) drawLiquidTile(lt.tx, lt.ty, lt.sx, lt.sy, lt.szX, lt.szY, lt.type, t);
    }

    // Subtle planetary limb shading + luminous inner horizon rim
    if (edgeVisible) {
      const limbIn = Math.max(0, pr - Math.max(36, ts * 4.2));
      const limbGrad = ctx.createRadialGradient(pc.x, pc.y, limbIn, pc.x, pc.y, pr);
      limbGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      limbGrad.addColorStop(0.72, 'rgba(4, 8, 16, 0.22)');
      limbGrad.addColorStop(0.94, `rgba(${atmoRgb}, 0.22)`);
      limbGrad.addColorStop(1, `rgba(${atmoRgb}, 0.58)`);
      ctx.fillStyle = limbGrad;
      ctx.beginPath();
      ctx.arc(pc.x, pc.y, pr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    if (edgeVisible) {
      ctx.save();
      ctx.strokeStyle = `rgba(${atmoRgb}, 0.62)`;
      ctx.lineWidth = Math.max(1.5, Math.min(3.2, ts * 0.08));
      ctx.beginPath();
      ctx.arc(pc.x, pc.y, pr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 1b. Base Zones Floor Overlay (translucent fill + crisp outer perimeter under buildings)
    if (State.zonesOverlay || State.zonePaintMode) {
      const zones = ensureZones();
      for (const z of zones) {
        if (!z.tiles || z.tiles.size === 0) continue;
        const isEditingThis = Boolean(State.zonePaintMode) && State.activeZoneId === z.id;
        ctx.save();
        // Translucent floor fill
        ctx.fillStyle = z.color;
        ctx.globalAlpha = isEditingThis ? 0.30 : 0.20;
        for (const k of z.tiles) {
          const comma = k.indexOf(',');
          const tx = Number(k.slice(0, comma));
          const ty = Number(k.slice(comma + 1));
          if (tx < minX || tx > maxX || ty < minY || ty > maxY) continue;
          const p = Cam.w2s(tx, ty);
          ctx.fillRect(p.x, p.y, ts + 0.5, ts + 0.5);
        }
        // Clean outer perimeter outline (only edges bordering outside of the zone)
        ctx.strokeStyle = z.color;
        ctx.globalAlpha = isEditingThis ? 0.92 : 0.7;
        ctx.lineWidth = isEditingThis ? 2.4 : 1.6;
        ctx.beginPath();
        for (const k of z.tiles) {
          const comma = k.indexOf(',');
          const tx = Number(k.slice(0, comma));
          const ty = Number(k.slice(comma + 1));
          if (tx < minX - 1 || tx > maxX + 1 || ty < minY - 1 || ty > maxY + 1) continue;
          const p = Cam.w2s(tx, ty);
          if (!z.tiles.has(keyXY(tx, ty - 1))) { ctx.moveTo(p.x, p.y + 0.5); ctx.lineTo(p.x + ts, p.y + 0.5); }
          if (!z.tiles.has(keyXY(tx, ty + 1))) { ctx.moveTo(p.x, p.y + ts - 0.5); ctx.lineTo(p.x + ts, p.y + ts - 0.5); }
          if (!z.tiles.has(keyXY(tx - 1, ty))) { ctx.moveTo(p.x + 0.5, p.y); ctx.lineTo(p.x + 0.5, p.y + ts); }
          if (!z.tiles.has(keyXY(tx + 1, ty))) { ctx.moveTo(p.x + ts - 0.5, p.y); ctx.lineTo(p.x + ts - 0.5, p.y + ts); }
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    // 1c. Thermal Overlay (drawn cleanly over ground & liquids)
    if (State.heatOverlay) {
      for (let ty = minY; ty <= maxY; ty++) {
        for (let tx = minX; tx <= maxX; tx++) {
          const idx = heatIdx(tx, ty);
          const temp = idx >= 0 ? State.heatGrid[idx] : AMBIENT_TEMP;
          if (temp > AMBIENT_TEMP + 3) {
            const p = Cam.w2s(tx, ty);
            const alpha = Math.min(0.58, (temp - AMBIENT_TEMP) / 75);
            ctx.fillStyle = temp > 85 + State.heatThreshBonus
              ? `rgba(201, 84, 84, ${alpha})`
              : `rgba(212, 162, 76, ${alpha})`;
            ctx.fillRect(Math.floor(p.x), Math.floor(p.y), Math.ceil(ts), Math.ceil(ts));
          }
        }
      }
    }

    // 2. Electric Coverage Overlay (E or when placing Pylon/Generator/Powered Machine)
    const toolNeedsPower = Boolean(BUILDINGS[State.tool]?.powerMW > 0);
    if (State.elecOverlay || ['pylon', 'coalgen', 'solar'].includes(State.tool) || toolNeedsPower) {
      for (const e of State.entities.values()) {
        const def = BUILDINGS[e.type];
        if (!def.supplyR) continue;
        const r = getNodeSupplyRadius(e.type) * ts;
        const p = Cam.w2s(e.x + e.size / 2, e.y + e.size / 2);
        const isLive = e.powered;
        ctx.save();
        ctx.fillStyle = isLive ? 'rgba(212, 162, 76, 0.09)' : 'rgba(140, 144, 156, 0.05)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isLive ? 'rgba(212, 162, 76, 0.38)' : 'rgba(140, 144, 156, 0.28)';
        if (!isLive) ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }
    }

    // 3. Entities (2-pass belts so adjacent belt tracks NEVER clip items across tile seams!)
    const visibleBelts = [];
    const visibleBuildings = [];
    for (const e of State.entities.values()) {
      if (e.x + e.size < minX || e.x > maxX || e.y + e.size < minY || e.y > maxY) continue;
      if (isBeltType(e.type)) visibleBelts.push(e);
      else visibleBuildings.push(e);
    }
    // 3a. All belt tracks first
    for (const e of visibleBelts) {
      const p = Cam.w2s(e.x, e.y);
      const w = e.size * ts;
      const h = e.size * ts;
      this.drawBelt(e, p, w, h, p.x + w / 2, p.y + h / 2, ts, schem, t, false);
    }
    // 3b. All belt items cleanly on top of all belt tracks (+ red demolition mark on marked belts)
    if (!schem) {
      for (const e of visibleBelts) {
        if (e.items && e.items.length > 0) {
          const turnFrom = this.getIncomingBeltDir(e);
          for (const it of e.items) {
            this.drawItemOnBelt(e.x, e.y, e.dir, it.pos, it.item, ts, turnFrom);
          }
        }
        if (e.deconReq) {
          const p = Cam.w2s(e.x, e.y);
          this.drawDeconOverlay(p.x, p.y, ts, ts, t, e.id);
        }
      }
    } else {
      for (const e of visibleBelts) {
        if (!e.deconReq) continue;
        const p = Cam.w2s(e.x, e.y);
        ctx.fillStyle = 'rgba(224, 72, 72, 0.55)';
        ctx.fillRect(p.x, p.y, ts, ts);
      }
    }
    // 3b4.5. Planetary Ancient Anomalies (3x3 glowing monolith ruins)
    const anomalies = ensurePlanetAnomalies();
    for (const a of anomalies) {
      if (a.x + a.size < minX - 2 || a.x > maxX + 2 || a.y + a.size < minY - 2 || a.y > maxY + 2) continue;
      const def = ANOMALY_DEFS[a.kind];
      const ap = Cam.w2s(a.x, a.y);
      const aw = a.size * ts;
      const ah = a.size * ts;
      const acx = ap.x + aw / 2;
      const acy = ap.y + ah / 2;
      const col = a.activated ? '#f5c96b' : (def?.color || '#c47cff');
      const pulse = 0.72 + 0.28 * Math.sin(t * 2.8 + a.x);

      ctx.save();
      // Ancient stone plinth + glowing aura
      const grad = ctx.createRadialGradient(acx, acy, ts * 0.15, acx, acy, ts * 1.9);
      grad.addColorStop(0, a.activated ? 'rgba(245, 201, 107, 0.45)' : 'rgba(196, 124, 255, 0.36)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(acx, acy, ts * 1.9, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = '#1b1d28';
      ctx.fillRect(ap.x + 2, ap.y + 2, aw - 4, ah - 4);
      ctx.strokeStyle = col;
      ctx.lineWidth = State.selectedAnomalyId === a.id ? 2.6 : 1.5;
      ctx.strokeRect(ap.x + 2, ap.y + 2, aw - 4, ah - 4);

      // Rotating arcane ring
      ctx.save();
      ctx.translate(acx, acy);
      ctx.rotate(t * (a.activated ? 0.9 : 0.35));
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([ts * 0.35, ts * 0.18]);
      ctx.beginPath(); ctx.arc(0, 0, ts * 0.95, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();

      // Central crystal obelisk
      ctx.fillStyle = col;
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.moveTo(acx, acy - ts * 0.58);
      ctx.lineTo(acx + ts * 0.42, acy);
      ctx.lineTo(acx, acy + ts * 0.58);
      ctx.lineTo(acx - ts * 0.42, acy);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;

      if (ts >= 18) {
        const lbl = a.activated ? `${def?.name || 'Anomalie'} (ACTIF)` : `Anomalie : ${def?.name || '?'}`;
        ctx.font = '700 10.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        const tw = ctx.measureText(lbl).width + 12;
        ctx.fillStyle = 'rgba(13, 15, 22, 0.88)';
        ctx.fillRect(acx - tw / 2, ap.y - 18, tw, 16);
        ctx.fillStyle = col;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(lbl, acx, ap.y - 10);
      }
      ctx.restore();
    }

    // 3b5. Sort buildings back-to-front by bottom Y edge for crisp 2.5D oblique overlap
    visibleBuildings.sort((a, b) => (a.y + a.size) - (b.y + b.size) || (a.x - b.x));

    // 3b6. Dynamic sun-angle 2.5D ground shadows (drawn below roofs, above ground/belts)
    if (!schem) {
      const sunAngle = (dsFrame.phase - 0.5) * Math.PI; // -pi/2 sunrise -> 0 noon -> +pi/2 sunset
      const dayLit = Math.max(0, 1 - dsFrame.nightDarkness);
      const sxMul = Math.sin(sunAngle) * 1.15 * dayLit + 0.32 * (1 - dayLit);
      const syMul = (0.48 + 0.22 * (1 - Math.abs(Math.sin(sunAngle)))) * dayLit + 0.38 * (1 - dayLit);
      const shAlpha = 0.22 + 0.16 * dayLit;
      const sunVec = { sxMul, syMul, alpha: shAlpha };
      for (const e of visibleBuildings) {
        if (e.type === 'bridge' || isSorterType(e.type)) continue;
        this.drawBuildingShadow25D(e, ts, sunVec);
      }
    }

    // 3c. All other buildings & structures (Y-sorted in 2.5D)
    for (const e of visibleBuildings) {
      this.drawEntity(e, ts, schem, t, dsFrame.nightDarkness);
    }

    // 3d. Ambient rising smoke & steam plumes on active industrial facilities
    if (!schem) {
      for (const e of visibleBuildings) {
        this.drawAmbientPlumes25D(e, ts, t);
      }
    }

    // 3b. Point-to-Point Sorters (drawn cleanly on top of buildings & belts)
    for (const s of State.sorters.values()) {
      const sMinX = Math.min(s.fromX, s.toX);
      const sMaxX = Math.max(s.fromX, s.toX) + 1;
      const sMinY = Math.min(s.fromY, s.toY);
      const sMaxY = Math.max(s.fromY, s.toY) + 1;
      if (sMaxX < minX || sMinX > maxX || sMaxY < minY || sMinY > maxY) continue;
      this.drawPointSorter(s, ts, schem, t);
    }

    // 4. Elevated 2.5D Pylon Cables (catenary sag between mast tips + pulse along Bézier curve!)
    const getCableLift = (wx, wy) => {
      if (schem) return 0;
      const ent = Sim.getAt(Math.floor(wx), Math.floor(wy));
      if (!ent) return ts * 0.35;
      const fam = getFamily(ent.type);
      if (fam === 'pylon') return ts * 0.94;
      if (fam === 'hub') return ts * 0.80;
      const sp = BUILDING_25D[fam];
      return ts * ((sp ? sp.h : 0.28) + 0.12);
    };
    for (let li = 0; li < State.pylonLinks.length; li++) {
      const link = State.pylonLinks[li];
      const p1 = Cam.w2s(link.ax, link.ay);
      const p2 = Cam.w2s(link.bx, link.by);
      p1.y -= getCableLift(link.ax, link.ay);
      p2.y -= getCableLift(link.bx, link.by);
      const span = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const sag = schem ? 0 : Math.min(ts * 0.65, span * 0.09);
      const ctrlX = (p1.x + p2.x) * 0.5;
      const ctrlY = (p1.y + p2.y) * 0.5 + sag;

      ctx.save();
      if (link.powered) {
        // Soft luminous outer aura
        ctx.strokeStyle = State.neonGrid
          ? 'rgba(107, 198, 232, 0.22)'
          : 'rgba(224, 171, 79, 0.20)';
        ctx.lineWidth = State.elecOverlay ? 5.5 : 4;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.quadraticCurveTo(ctrlX, ctrlY, p2.x, p2.y);
        ctx.stroke();

        // Crisp inner power wire
        ctx.strokeStyle = State.neonGrid
          ? (State.elecOverlay ? 'rgba(155, 232, 255, 0.96)' : 'rgba(121, 212, 245, 0.78)')
          : (State.elecOverlay ? 'rgba(245, 198, 102, 0.95)' : 'rgba(224, 171, 79, 0.72)');
        ctx.lineWidth = State.elecOverlay ? 2 : (State.neonGrid ? 1.6 : 1.35);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.quadraticCurveTo(ctrlX, ctrlY, p2.x, p2.y);
        ctx.stroke();

        // Animated energy pulse gliding along live catenary Bézier wire
        if (!schem) {
          const u = (t * 0.55 + li * 0.31) % 1;
          const inv = 1 - u;
          const px = inv * inv * p1.x + 2 * inv * u * ctrlX + u * u * p2.x;
          const py = inv * inv * p1.y + 2 * inv * u * ctrlY + u * u * p2.y;
          ctx.fillStyle = State.neonGrid ? '#dcf7ff' : '#fff0b8';
          ctx.beginPath();
          ctx.arc(px, py, Math.max(1.5, ts * 0.055), 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.strokeStyle = 'rgba(150, 154, 164, 0.38)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.quadraticCurveTo(ctrlX, ctrlY, p2.x, p2.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 5. Ghosts
    for (const g of State.ghosts.values()) {
      const cost = BUILDINGS[g.type].cost;
      if (g.isSorterGhost) {
        const p1 = Cam.w2s(g.fromX + 0.5, g.fromY + 0.5);
        const p2 = Cam.w2s(g.toX + 0.5, g.toY + 0.5);
        const gx = (g.fromX + g.toX + 1) / 2;
        const gy = (g.fromY + g.toY + 1) / 2;
        const stalled = !g.droneId && !Sim.findNearestStorageWith(gx, gy, cost);
        const isSelGhost = State.selectedGhostId === g.id;
        ctx.save();
        ctx.strokeStyle = isSelGhost ? '#ffffff' : stalled ? 'rgba(212, 162, 76, 0.9)' : 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = Math.max(4, ts * (isSelGhost ? 0.36 : 0.28));
        ctx.lineCap = 'round';
        if (!isSelGhost) ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
        ctx.restore();
        const mx = (p1.x + p2.x) / 2;
        const my = (p1.y + p2.y) / 2;
        this.drawBoldArrow(mx, my, g.dir, ts * 0.28, stalled ? '#f5d08a' : '#ffffff');
        if (g.bpFilter && ITEMS[g.bpFilter]) {
          const bSz = Math.max(7, ts * 0.28);
          ctx.fillStyle = ITEMS[g.bpFilter].color;
          ctx.fillRect(mx - bSz / 2, my - bSz / 2, bSz, bSz);
          ctx.strokeStyle = '#111318';
          ctx.lineWidth = 1;
          ctx.strokeRect(mx - bSz / 2, my - bSz / 2, bSz, bSz);
        }
        continue;
      }

      if (g.x + g.size < minX || g.x > maxX || g.y + g.size < minY || g.y > maxY) continue;
      const p = Cam.w2s(g.x, g.y);
      const w = g.size * ts;
      const h = g.size * ts;
      const stalled = !g.droneId && !Sim.findNearestStorageWith(g.x + g.size / 2, g.y + g.size / 2, cost);

      const isSelGhost = State.selectedGhostId === g.id;
      ctx.save();
      ctx.fillStyle = isSelGhost ? 'rgba(255, 255, 255, 0.26)' : stalled ? 'rgba(212, 162, 76, 0.16)' : 'rgba(240, 240, 245, 0.18)';
      ctx.fillRect(p.x, p.y, w, h);
      ctx.strokeStyle = isSelGhost ? '#ffffff' : stalled ? 'rgba(212, 162, 76, 0.9)' : 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = isSelGhost ? 2.5 : 1.5;
      if (stalled && !isSelGhost) ctx.setLineDash([4, 3]);
      ctx.strokeRect(p.x + 1, p.y + 1, w - 2, h - 2);
      ctx.restore();

      if (isBeltType(g.type) || isSorterType(g.type)) {
        this.drawBoldArrow(p.x + w / 2, p.y + h / 2, g.dir, ts * 0.34, stalled ? 'rgba(245, 210, 140, 0.9)' : 'rgba(255,255,255,0.85)');
      }

      if (stalled && !schem) {
        const missing = Sim.getMissingCost(cost);
        const lbl = missing.length
          ? `⚠ ${missing.map(m => ITEMS[m.id].sym).join(',')}`
          : '⚠ Stock séparé';
        ctx.font = `bold ${Math.max(9, Math.floor(ts * 0.28))}px monospace`;
        const tw = ctx.measureText(lbl).width + 8;
        const bh = Math.max(13, Math.floor(ts * 0.42));
        const bx = p.x + w / 2 - tw / 2;
        const by = p.y + h - bh - 2;
        ctx.fillStyle = 'rgba(20, 20, 22, 0.9)';
        ctx.fillRect(bx, by, tw, bh);
        ctx.fillStyle = '#d4a24c';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(lbl, p.x + w / 2, by + bh / 2);
      }
    }

    // 6. Drones & Sparks (sleek quad-rotor silhouette with glowing thruster trails & altitude shadow)
    for (const d of State.drones) {
      // Update short visual motion trail
      if (!d._trail) d._trail = [];
      const lastPt = d._trail[d._trail.length - 1];
      if (!lastPt || Math.hypot(d.x - lastPt.x, d.y - lastPt.y) > 0.14) {
        d._trail.push({ x: d.x, y: d.y });
        if (d._trail.length > 8) d._trail.shift();
      } else if (d.state === 'IDLE' && d._trail.length > 1) {
        d._trail.shift();
      }

      const p = Cam.w2s(d.x, d.y);
      const r = Math.max(3.5, 4.8 * Cam.zoom);

      // Glowing thruster trail for moving drones
      if (d._trail.length >= 2 && d.state !== 'IDLE') {
        const trailRgb = State.turboDrones ? '124, 219, 240' : (d.cargo ? '230, 179, 85' : '107, 224, 154');
        ctx.save();
        ctx.lineCap = 'round';
        for (let i = 1; i < d._trail.length; i++) {
          const a = d._trail[i - 1];
          const b = d._trail[i];
          const spA = Cam.w2s(a.x, a.y);
          const spB = Cam.w2s(b.x, b.y);
          const frac = i / d._trail.length;
          ctx.strokeStyle = `rgba(${trailRgb}, ${(frac * 0.42).toFixed(3)})`;
          ctx.lineWidth = Math.max(1, r * 0.52 * frac);
          ctx.beginPath();
          ctx.moveTo(spA.x, spA.y);
          ctx.lineTo(spB.x, spB.y);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Offset ground shadow for floating depth
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.beginPath();
      ctx.ellipse(p.x + r * 0.55, p.y + r * 1.15, r * 0.95, r * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();

      // Cargo pod suspended below chassis
      if (d.cargo) {
        ctx.fillStyle = '#e0ab4f';
        ctx.fillRect(p.x - r * 0.55, p.y + r * 0.35, r * 1.1, r * 0.7);
        ctx.strokeStyle = '#14161c';
        ctx.lineWidth = 1;
        ctx.strokeRect(p.x - r * 0.55, p.y + r * 0.35, r * 1.1, r * 0.7);
      }

      // Quad-rotor struts & rotor disks
      ctx.strokeStyle = '#7c8594';
      ctx.lineWidth = Math.max(1, r * 0.28);
      ctx.beginPath();
      ctx.moveTo(p.x - r, p.y - r * 0.7); ctx.lineTo(p.x + r, p.y + r * 0.7);
      ctx.moveTo(p.x + r, p.y - r * 0.7); ctx.lineTo(p.x - r, p.y + r * 0.7);
      ctx.stroke();

      // Metallic core body
      ctx.fillStyle = '#e6ebf2';
      ctx.strokeStyle = '#181b21';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Glowing thruster/sensor core
      ctx.fillStyle = State.turboDrones ? '#7cdbf0' : (d.state === 'IDLE' ? '#9aa4b2' : '#6be09a');
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.2, r * 0.32), 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle ambient craft sparks on active visible machines (visual juice)
    if (State.simSpeed > 0 && State.particles.length < 75 && Math.random() < 0.35) {
      let spawned = 0;
      for (const e of State.entities.values()) {
        if (!e.active || e.paused) continue;
        if (e.x + e.size < minX || e.x > maxX || e.y + e.size < minY || e.y > maxY) continue;
        const fam = getFamily(e.type);
        let col = null;
        if (fam === 'furnace' || fam === 'coalgen') col = Math.random() < 0.5 ? '#ffaa44' : '#ff6b35';
        else if (fam === 'assembler') col = '#7cd2f5';
        else if (fam === 'chemplant') col = '#5ee0c4';
        else if (fam === 'miner') col = '#d8c29d';
        if (!col || Math.random() > 0.045) continue;
        State.particles.push({
          x: e.x + 0.3 + Math.random() * (e.size - 0.6),
          y: e.y + 0.3 + Math.random() * (e.size - 0.6),
          vx: (Math.random() - 0.5) * 1.1,
          vy: -0.6 - Math.random() * 1.1,
          life: 0.45 + Math.random() * 0.35,
          col,
          sz: 2.2 + Math.random() * 1.6
        });
        if (++spawned >= 2) break;
      }
    }

    for (const pt of State.particles) {
      const p = Cam.w2s(pt.x, pt.y);
      ctx.fillStyle = pt.col;
      ctx.fillRect(p.x - pt.sz / 2, p.y - pt.sz / 2, pt.sz, pt.sz);
    }

    // 6.05. Raid Enemies, Outposts, Fighters, Explosions & Projectiles
    const raid = ensurePlanetRaidState();
    if (raid) {
      ctx.save();
      // Living Pirate Outposts (3x3 crimson fortresses on perimeter)
      for (const op of (raid.outposts || [])) {
        if (op.destroyed) continue;
        if (op.x + op.size < minX - 2 || op.x > maxX + 2 || op.y + op.size < minY - 2 || op.y > maxY + 2) continue;
        const p = Cam.w2s(op.x, op.y);
        const w = op.size * ts;
        const h = op.size * ts;
        const ocx = p.x + w / 2;
        const ocy = p.y + h / 2;
        const pulse = 0.72 + 0.28 * Math.sin(t * 3.5 + op.x);
        ctx.fillStyle = '#24141c';
        ctx.fillRect(p.x + 2, p.y + 2, w - 4, h - 4);
        ctx.strokeStyle = '#ff385c';
        ctx.lineWidth = 2;
        ctx.strokeRect(p.x + 2, p.y + 2, w - 4, h - 4);
        // Rotating crimson radar ring
        ctx.save();
        ctx.translate(ocx, ocy);
        ctx.rotate(-t * 1.4);
        ctx.strokeStyle = `rgba(255, 71, 105, ${(0.8 * pulse).toFixed(2)})`;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([ts * 0.4, ts * 0.2]);
        ctx.beginPath(); ctx.arc(0, 0, ts * 0.88, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
        ctx.fillStyle = '#ff4769';
        ctx.beginPath(); ctx.arc(ocx, ocy, ts * 0.32 * pulse, 0, Math.PI * 2); ctx.fill();
        // Outpost HP bar
        const opPct = Math.max(0, Math.min(1, op.hp / op.maxHp));
        ctx.fillStyle = 'rgba(12, 14, 18, 0.9)';
        ctx.fillRect(p.x + 2, p.y - 9, w - 4, 5);
        ctx.fillStyle = '#ff385c';
        ctx.fillRect(p.x + 2, p.y - 9, (w - 4) * opPct, 5);
      }

      // AoE Plasma / Outpost explosions
      for (const ex of (raid.explosions || [])) {
        const ep = Cam.w2s(ex.x, ex.y);
        const prog = 1 - ex.life / (ex.maxLife || 0.35);
        const rad = ex.r * ts * (0.35 + prog * 0.75);
        ctx.globalAlpha = Math.max(0, (1 - prog) * 0.65);
        ctx.fillStyle = ex.col;
        ctx.beginPath(); ctx.arc(ep.x, ep.y, rad, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Autonomous Combat Fighters (cyan delta interceptors)
      for (const f of (raid.fighters || [])) {
        if (f.x < minX - 2 || f.x > maxX + 2 || f.y < minY - 2 || f.y > maxY + 2) continue;
        const fp = Cam.w2s(f.x, f.y);
        const fr = Math.max(4.5, 0.36 * ts);
        ctx.save();
        ctx.translate(fp.x, fp.y);
        ctx.rotate(f.angle || 0);
        ctx.fillStyle = 'rgba(94, 201, 242, 0.7)';
        ctx.beginPath(); ctx.moveTo(-fr * 0.6, -fr * 0.25); ctx.lineTo(-fr * 1.4, 0); ctx.lineTo(-fr * 0.6, fr * 0.25); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#1b2c3d';
        ctx.strokeStyle = '#66e6ff';
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(fr * 1.15, 0); ctx.lineTo(-fr * 0.7, -fr * 0.75); ctx.lineTo(-fr * 0.4, 0); ctx.lineTo(-fr * 0.7, fr * 0.75); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = f.state === 'repair' ? '#6be09a' : '#d6f8ff';
        ctx.beginPath(); ctx.arc(fr * 0.2, 0, fr * 0.2, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        if (f.maxHp && f.hp < f.maxHp - 1) {
          const fpct = Math.max(0, Math.min(1, f.hp / f.maxHp));
          ctx.fillStyle = 'rgba(12, 14, 18, 0.85)';
          ctx.fillRect(fp.x - 10, fp.y - fr - 6, 20, 3);
          ctx.fillStyle = f.state === 'repair' ? '#6be09a' : '#5ec9f2';
          ctx.fillRect(fp.x - 10, fp.y - fr - 6, 20 * fpct, 3);
        }
      }
      ctx.restore();
    }
    if (raid && (raid.enemies.length > 0 || raid.projectiles.length > 0)) {
      ctx.save();
      // Tracer bullets, laser beams & muzzle flashes
      for (const pr of raid.projectiles) {
        const a = Cam.w2s(pr.x1, pr.y1);
        const b = Cam.w2s(pr.x2, pr.y2);
        const alpha = Math.max(0.1, pr.life / (pr.maxLife || 0.14));
        const lw = Math.max(1.2, (pr.width || 2) * Math.min(1.5, Cam.zoom));
        // Outer glow
        ctx.strokeStyle = pr.col;
        ctx.globalAlpha = alpha * 0.35;
        ctx.lineWidth = lw * 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        // Crisp inner core beam
        ctx.strokeStyle = '#ffffff';
        ctx.globalAlpha = alpha * 0.92;
        ctx.lineWidth = Math.max(1, lw * 0.65);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        if (pr.muzzle && alpha > 0.45) {
          ctx.fillStyle = pr.col;
          ctx.globalAlpha = alpha * 0.85;
          ctx.beginPath(); ctx.arc(a.x, a.y, lw * 1.9, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      // Detailed oriented hostile sci-fi combat craft
      for (const en of raid.enemies) {
        if (en.x < minX - 2 || en.x > maxX + 2 || en.y < minY - 2 || en.y > maxY + 2) continue;
        const p = Cam.w2s(en.x, en.y);
        const rad = Math.max(5, en.r * ts);
        const ang = en.angle || 0;
        const flick = 0.75 + 0.25 * Math.sin(t * 22 + en.id);

        // Ground altitude shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
        ctx.beginPath();
        ctx.ellipse(p.x + rad * 0.35, p.y + rad * 0.95, rad * 1.05, rad * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);

        if (en.kind === 'scout') {
          // Swept-wing Dart Interceptor + twin glowing crimson thrusters
          ctx.fillStyle = `rgba(255, 82, 102, ${(0.75 * flick).toFixed(2)})`;
          ctx.beginPath();
          ctx.moveTo(-rad * 0.7, -rad * 0.32);
          ctx.lineTo(-rad * (1.45 + 0.35 * flick), 0);
          ctx.lineTo(-rad * 0.7, rad * 0.32);
          ctx.closePath();
          ctx.fill();

          // Dark metallic swept wings
          ctx.fillStyle = '#252130';
          ctx.strokeStyle = '#ff5c6c';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(rad * 1.15, 0);
          ctx.lineTo(-rad * 0.55, -rad * 0.92);
          ctx.lineTo(-rad * 0.85, -rad * 0.45);
          ctx.lineTo(-rad * 0.55, 0);
          ctx.lineTo(-rad * 0.85, rad * 0.45);
          ctx.lineTo(-rad * 0.55, rad * 0.92);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Center ridge & glowing crimson sensor visor
          ctx.fillStyle = '#3b344a';
          ctx.beginPath();
          ctx.moveTo(rad * 0.95, 0);
          ctx.lineTo(-rad * 0.45, -rad * 0.28);
          ctx.lineTo(-rad * 0.45, rad * 0.28);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#ff8a98';
          ctx.beginPath(); ctx.ellipse(rad * 0.32, 0, rad * 0.28, rad * 0.14, 0, 0, Math.PI * 2); ctx.fill();
        } else if (en.kind === 'breaker') {
          // Heavy Armored Assault Drone with twin mandibles & glowing amber reactor
          ctx.fillStyle = `rgba(255, 146, 62, ${(0.75 * flick).toFixed(2)})`;
          ctx.fillRect(-rad * (1.25 + 0.25 * flick), -rad * 0.45, rad * 0.6, rad * 0.28);
          ctx.fillRect(-rad * (1.25 + 0.25 * flick), rad * 0.17, rad * 0.6, rad * 0.28);

          // Hexagonal armored hull + forward ramming prongs
          ctx.fillStyle = '#2b2421';
          ctx.strokeStyle = '#ff8e47';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(rad * 1.05, -rad * 0.42);
          ctx.lineTo(rad * 0.45, -rad * 0.88);
          ctx.lineTo(-rad * 0.72, -rad * 0.76);
          ctx.lineTo(-rad * 0.92, 0);
          ctx.lineTo(-rad * 0.72, rad * 0.76);
          ctx.lineTo(rad * 0.45, rad * 0.88);
          ctx.lineTo(rad * 1.05, rad * 0.42);
          ctx.lineTo(rad * 0.52, rad * 0.26);
          ctx.lineTo(rad * 0.52, -rad * 0.26);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Armored side plates
          ctx.fillStyle = '#473a34';
          ctx.fillRect(-rad * 0.48, -rad * 0.62, rad * 0.78, rad * 0.24);
          ctx.fillRect(-rad * 0.48, rad * 0.38, rad * 0.78, rad * 0.24);

          // Central molten reactor core
          ctx.fillStyle = '#ffaa44';
          ctx.beginPath(); ctx.arc(-rad * 0.05, 0, rad * 0.30, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#fff0b8';
          ctx.beginPath(); ctx.arc(-rad * 0.05, 0, rad * 0.14, 0, Math.PI * 2); ctx.fill();
        } else if (en.kind === 'sapper') {
          // Acid Sapper Bomber: bulbous glowing acid pod + 4 spider fins
          ctx.fillStyle = '#202b1b';
          ctx.strokeStyle = '#9be858';
          ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(0, 0, rad * 0.85, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = `rgba(155, 232, 88, ${(0.65 + 0.35 * flick).toFixed(2)})`;
          ctx.beginPath(); ctx.arc(rad * 0.15, 0, rad * 0.48, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#e8ffbd';
          ctx.beginPath(); ctx.arc(rad * 0.2, 0, rad * 0.2, 0, Math.PI * 2); ctx.fill();
        } else if (en.kind === 'sand_raider') {
          // Desert Skimmer: sleek twin-prong sand speeder
          ctx.fillStyle = `rgba(232, 184, 88, ${(0.8 * flick).toFixed(2)})`;
          ctx.fillRect(-rad * 1.45, -rad * 0.18, rad * 0.75, rad * 0.36);
          ctx.fillStyle = '#33291b';
          ctx.strokeStyle = '#e8b858';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(rad * 1.3, -rad * 0.22); ctx.lineTo(rad * 0.3, -rad * 0.72);
          ctx.lineTo(-rad * 0.9, -rad * 0.45); ctx.lineTo(-rad * 0.6, 0);
          ctx.lineTo(-rad * 0.9, rad * 0.45); ctx.lineTo(rad * 0.3, rad * 0.72);
          ctx.lineTo(rad * 1.3, rad * 0.22); ctx.lineTo(rad * 0.65, 0);
          ctx.closePath(); ctx.fill(); ctx.stroke();
        } else if (en.kind === 'magma_golem') {
          // Volcanic Magma Titan: heavy obsidian juggernaut with glowing lava fissures
          ctx.fillStyle = '#261412';
          ctx.strokeStyle = '#ff6038';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (k * Math.PI) / 3;
            const rr = k % 2 === 0 ? rad * 1.05 : rad * 0.86;
            if (k === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
            else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
          }
          ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#ff7b38';
          ctx.beginPath(); ctx.arc(0, 0, rad * 0.46, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#fff0b0';
          ctx.beginPath(); ctx.arc(0, 0, rad * 0.22, 0, Math.PI * 2); ctx.fill();
        } else if (en.kind === 'frost_wraith') {
          // Cryo Frost Wraith: crystalline cyan crescent + translucent energy shield
          ctx.fillStyle = '#142936';
          ctx.strokeStyle = '#7ce8ff';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(rad * 1.15, 0); ctx.lineTo(-rad * 0.3, -rad * 0.95);
          ctx.lineTo(-rad * 0.85, -rad * 0.35); ctx.lineTo(-rad * 0.2, 0);
          ctx.lineTo(-rad * 0.85, rad * 0.35); ctx.lineTo(-rad * 0.3, rad * 0.95);
          ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#d6faff';
          ctx.beginPath(); ctx.arc(rad * 0.15, 0, rad * 0.24, 0, Math.PI * 2); ctx.fill();
          if (en.shield > 0) {
            ctx.strokeStyle = 'rgba(124, 232, 255, 0.72)';
            ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.arc(0, 0, rad * 1.18, 0, Math.PI * 2); ctx.stroke();
          }
        } else if (en.kind === 'void_reaper') {
          // Void Reaper: dark-violet twin-scythe phantom
          ctx.fillStyle = '#180d26';
          ctx.strokeStyle = '#c87cff';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(rad * 1.25, -rad * 0.35); ctx.lineTo(rad * 0.1, -rad * 1.05);
          ctx.lineTo(-rad * 0.85, -rad * 0.55); ctx.lineTo(-rad * 0.45, 0);
          ctx.lineTo(-rad * 0.85, rad * 0.55); ctx.lineTo(rad * 0.1, rad * 1.05);
          ctx.lineTo(rad * 1.25, rad * 0.35); ctx.lineTo(rad * 0.4, 0);
          ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#e5a8ff';
          ctx.beginPath(); ctx.arc(0, 0, rad * 0.32 * flick, 0, Math.PI * 2); ctx.fill();
        } else {
          // Cruiser Dreadnought: rotating violet energy ring + forward plasma prow + twin engines
          ctx.fillStyle = `rgba(217, 92, 255, ${(0.8 * flick).toFixed(2)})`;
          ctx.fillRect(-rad * (1.3 + 0.28 * flick), -rad * 0.48, rad * 0.65, rad * 0.26);
          ctx.fillRect(-rad * (1.3 + 0.28 * flick), rad * 0.22, rad * 0.65, rad * 0.26);

          // Main dreadnought fuselage
          ctx.fillStyle = '#221a30';
          ctx.strokeStyle = '#d95cff';
          ctx.lineWidth = 1.9;
          ctx.beginPath();
          ctx.moveTo(rad * 1.25, 0);
          ctx.lineTo(rad * 0.45, -rad * 0.75);
          ctx.lineTo(-rad * 0.65, -rad * 0.92);
          ctx.lineTo(-rad * 0.95, -rad * 0.35);
          ctx.lineTo(-rad * 0.95, rad * 0.35);
          ctx.lineTo(-rad * 0.65, rad * 0.92);
          ctx.lineTo(rad * 0.45, rad * 0.75);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Rotating energy shield ring
          ctx.save();
          ctx.rotate(t * 2.2);
          ctx.strokeStyle = 'rgba(229, 148, 255, 0.85)';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([rad * 0.45, rad * 0.25]);
          ctx.beginPath(); ctx.arc(0, 0, rad * 0.56, 0, Math.PI * 2); ctx.stroke();
          ctx.restore();

          // Glowing plasma core & cannon tip
          ctx.fillStyle = '#e594ff';
          ctx.beginPath(); ctx.arc(0, 0, rad * 0.28, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(rad * 0.95, 0, rad * 0.14, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();

        // Crisp HP bar above enemy
        const pct = Math.max(0, Math.min(1, en.hp / en.maxHp));
        const bw = Math.max(20, rad * 2.3);
        ctx.fillStyle = 'rgba(12, 14, 18, 0.88)';
        ctx.fillRect(p.x - bw / 2, p.y - rad - 9, bw, 3.8);
        ctx.fillStyle = pct > 0.45 ? en.col : '#ffaa44';
        ctx.fillRect(p.x - bw / 2, p.y - rad - 9, bw * pct, 3.8);
      }
      ctx.restore();
    }

    // Damaged building HP bars
    for (const e of State.entities.values()) {
      if (e.hp === undefined) continue;
      const maxHp = getEntityMaxHp(e);
      if (e.hp >= maxHp - 0.5) continue;
      if (e.x + e.size < minX || e.x > maxX || e.y + e.size < minY || e.y > maxY) continue;
      const ep = Cam.w2s(e.x, e.y);
      const ew = e.size * ts;
      const pct = Math.max(0, Math.min(1, e.hp / maxHp));
      ctx.fillStyle = 'rgba(12, 14, 18, 0.88)';
      ctx.fillRect(ep.x + 2, ep.y - 6, ew - 4, 4);
      ctx.fillStyle = pct > 0.5 ? '#6be09a' : pct > 0.25 ? '#f0a943' : '#e85656';
      ctx.fillRect(ep.x + 2, ep.y - 6, (ew - 4) * pct, 4);
    }

    // 6.1. Bottleneck / Flux Overlay [B]
    if (State.bottleneckOverlay) {
      const palette = {
        ok:      { fill: 'rgba(63, 214, 126, 0.22)', stroke: '#3fd67e', text: '#8ff5b7' },
        starved: { fill: 'rgba(240, 169, 67, 0.28)', stroke: '#f0a943', text: '#ffd48a' },
        blocked: { fill: 'rgba(232, 86, 86, 0.34)',  stroke: '#e85656', text: '#ffaaaa' },
        paused:  { fill: 'rgba(126, 137, 153, 0.24)', stroke: '#8c99ad', text: '#cbd4e0' }
      };
      ctx.save();
      const fontSz = Math.max(9, Math.min(12, Math.round(ts * 0.28)));
      ctx.font = `700 ${fontSz}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const e of State.entities.values()) {
        if (e.x + e.size < minX || e.x > maxX || e.y + e.size < minY || e.y > maxY) continue;
        const st = getEntityBottleneckStatus(e);
        if (!st) continue;
        const pal = palette[st.status] || palette.ok;
        const ep = Cam.w2s(e.x, e.y);
        const ew = e.size * ts;
        const eh = e.size * ts;
        ctx.fillStyle = pal.fill;
        ctx.fillRect(ep.x + 1, ep.y + 1, ew - 2, eh - 2);
        ctx.strokeStyle = pal.stroke;
        ctx.lineWidth = st.status === 'ok' ? 1.5 : 2.3;
        ctx.strokeRect(ep.x + 1.5, ep.y + 1.5, ew - 3, eh - 3);
        if (ts >= 20) {
          const bw = Math.min(ew - 4, ctx.measureText(st.label).width + 8);
          const bh = fontSz + 5;
          const bx = ep.x + ew / 2 - bw / 2;
          const by = ep.y + 3;
          ctx.fillStyle = 'rgba(13, 16, 22, 0.88)';
          ctx.fillRect(bx, by, bw, bh);
          ctx.fillStyle = pal.text;
          ctx.fillText(st.label, ep.x + ew / 2, by + bh / 2 + 0.5);
        }
      }
      ctx.restore();
    }

    // 6.15. Defense Coverage Overlay [V] (all turret ranges, shields & pirate approach vectors)
    if (State.defenseOverlay) {
      const mil = getMilitaryMults();
      ctx.save();
      // 1. Pirate Outpost approach vectors toward Hub
      const hub = State.entities.get(State.hubId);
      const hx = hub ? hub.x + hub.size / 2 : 0;
      const hy = hub ? hub.y + hub.size / 2 : 0;
      const hsp = Cam.w2s(hx, hy);
      if (raid && raid.outposts) {
        ctx.strokeStyle = 'rgba(255, 71, 105, 0.42)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        for (const op of raid.outposts) {
          if (op.destroyed) continue;
          const osp = Cam.w2s(op.x + op.size / 2, op.y + op.size / 2);
          ctx.beginPath(); ctx.moveTo(osp.x, osp.y); ctx.lineTo(hsp.x, hsp.y); ctx.stroke();
        }
        ctx.setLineDash([]);
      }
      // 2. All Turret & Shield Coverage Circles
      const covStyle = {
        turret_gun:    { fill: 'rgba(224, 163, 74, 0.10)',  stroke: 'rgba(224, 163, 74, 0.65)' },
        turret_laser:  { fill: 'rgba(102, 230, 255, 0.10)', stroke: 'rgba(102, 230, 255, 0.65)' },
        turret_cryo:   { fill: 'rgba(124, 232, 255, 0.12)', stroke: 'rgba(124, 232, 255, 0.70)' },
        turret_plasma: { fill: 'rgba(255, 107, 157, 0.10)', stroke: 'rgba(255, 107, 157, 0.68)' },
        shield_gen:    { fill: 'rgba(94, 201, 242, 0.12)',  stroke: 'rgba(94, 201, 242, 0.78)' }
      };
      for (const e of State.entities.values()) {
        const st = covStyle[e.type];
        if (!st || e.paused) continue;
        const defD = BUILDINGS[e.type];
        const radTiles = e.type === 'shield_gen' ? (defD.shieldR || 11) : ((defD.range || 9.5) * mil.rangeMult);
        const ep = Cam.w2s(e.x + e.size / 2, e.y + e.size / 2);
        const radPx = radTiles * ts;
        if (ep.x + radPx < 0 || ep.x - radPx > canvas.width || ep.y + radPx < 0 || ep.y - radPx > canvas.height) continue;
        ctx.fillStyle = st.fill;
        ctx.strokeStyle = st.stroke;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(ep.x, ep.y, radPx, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }

    // 6.2. Quick Search Radar Ping [Ctrl+F]
    if (State.searchPing) {
      const age = (performance.now() - State.searchPing.t0) / 1000;
      if (age > 3.6) {
        State.searchPing = null;
      } else {
        const sp = Cam.w2s(State.searchPing.x, State.searchPing.y);
        const fade = Math.max(0, 1 - age / 3.6);
        ctx.save();
        for (let k = 0; k < 2; k++) {
          const phase = ((age * 1.15 + k * 0.5) % 1);
          const rad = (0.6 + phase * 3.2) * ts;
          ctx.strokeStyle = `rgba(124, 210, 245, ${((1 - phase) * fade * 0.95).toFixed(3)})`;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, rad, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (State.searchPing.label) {
          ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
          const tw = ctx.measureText(State.searchPing.label).width + 16;
          const bx = sp.x - tw / 2;
          const by = sp.y - ts * 1.2 - 14;
          ctx.fillStyle = `rgba(14, 20, 30, ${(0.92 * fade).toFixed(3)})`;
          ctx.fillRect(bx, by, tw, 22);
          ctx.strokeStyle = `rgba(124, 210, 245, ${fade.toFixed(3)})`;
          ctx.lineWidth = 1.4;
          ctx.strokeRect(bx, by, tw, 22);
          ctx.fillStyle = `rgba(235, 245, 255, ${fade.toFixed(3)})`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(State.searchPing.label, sp.x, by + 11);
        }
        ctx.restore();
      }
    }

    // Selected ore deposit highlight
    if (State.selectedOre) {
      const { tx, ty } = State.selectedOre;
      if (State.ores.has(keyXY(tx, ty))) {
        const op = Cam.w2s(tx, ty);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.strokeRect(op.x + 1, op.y + 1, ts - 2, ts - 2);
      }
    }

    // Selected belt line highlight (Shift + Click)
    if (State.selectedLineIds && State.selectedLineIds.length) {
      for (const id of State.selectedLineIds) {
        const ent = State.entities.get(id);
        if (!ent) continue;
        if (ent.x + ent.size < minX || ent.x > maxX || ent.y + ent.size < minY || ent.y > maxY) continue;
        const ep = Cam.w2s(ent.x, ent.y);
        const ew = ent.size * ts;
        const eh = ent.size * ts;
        ctx.fillStyle = 'rgba(142, 202, 230, 0.22)';
        ctx.fillRect(ep.x, ep.y, ew, eh);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.strokeRect(ep.x + 1, ep.y + 1, ew - 2, eh - 2);
      }
    }

    // 6.4. Multi-Selection & Shift+Drag Box Select Highlight
    if (State.multiSelIds && State.multiSelIds.length) {
      for (const id of State.multiSelIds) {
        const ent = State.entities.get(id);
        if (!ent) continue;
        const ep = Cam.w2s(ent.x, ent.y);
        const ew = ent.size * ts;
        const eh = ent.size * ts;
        ctx.fillStyle = 'rgba(110, 212, 245, 0.22)';
        ctx.fillRect(ep.x, ep.y, ew, eh);
        ctx.strokeStyle = '#7cd2f5';
        ctx.lineWidth = 2;
        ctx.strokeRect(ep.x + 1, ep.y + 1, ew - 2, eh - 2);
      }
    }
    if (State.multiSelSorterIds && State.multiSelSorterIds.length) {
      for (const sid of State.multiSelSorterIds) {
        const s = State.sorters.get(sid);
        if (!s) continue;
        const p1 = Cam.w2s(s.fromX + 0.5, s.fromY + 0.5);
        const p2 = Cam.w2s(s.toX + 0.5, s.toY + 0.5);
        ctx.save();
        ctx.strokeStyle = '#7cd2f5';
        ctx.lineWidth = Math.max(4, ts * 0.34);
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
        ctx.restore();
      }
    }
    if (State.boxSelect && State.boxSelect.moved) {
      const p0 = Cam.w2s(State.boxSelect.x0, State.boxSelect.y0);
      const p1 = Cam.w2s(State.boxSelect.x1, State.boxSelect.y1);
      const bx = Math.min(p0.x, p1.x);
      const by = Math.min(p0.y, p1.y);
      const bw = Math.abs(p1.x - p0.x);
      const bh = Math.abs(p1.y - p0.y);
      ctx.save();
      ctx.fillStyle = 'rgba(110, 212, 245, 0.14)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = '#7cd2f5';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(bx, by, bw, bh);
      ctx.restore();
    }

    // 6.42. Base Zones Floating Name Labels & Live Paint Preview
    if (State.zonesOverlay || State.zonePaintMode) {
      const zones = ensureZones();
      const fontSz = Math.max(10, Math.min(13, Math.round(10 + Cam.zoom * 1.4)));
      ctx.save();
      ctx.font = `700 ${fontSz}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const z of zones) {
        if (!z.tiles || z.tiles.size === 0 || !z.name) continue;
        const c = getZoneCentroid(z);
        if (!c) continue;
        const p = Cam.w2s(c.x, c.y);
        if (p.x < -120 || p.x > canvas.width + 120 || p.y < -40 || p.y > canvas.height + 40) continue;
        const tw = ctx.measureText(z.name).width;
        const bw = tw + 18;
        const bh = fontSz + 9;
        const rx = p.x - bw / 2;
        const ry = p.y - bh / 2;
        ctx.fillStyle = 'rgba(14, 17, 23, 0.86)';
        traceRoundedRect(rx, ry, bw, bh, 4, 4, 4, 4);
        ctx.fill();
        ctx.strokeStyle = z.color;
        ctx.lineWidth = 1.25;
        ctx.stroke();
        // Colored dot on the left
        ctx.fillStyle = z.color;
        ctx.fillRect(rx + 4, ry + 4, 3, bh - 8);
        ctx.fillStyle = '#edf2f7';
        ctx.fillText(z.name, p.x + 2, p.y + 0.5);
      }
      ctx.restore();

      // Live zone paint cursor / rectangle drag preview
      if (State.zonePaintMode && mouseWorld) {
        const az = getZoneById(State.activeZoneId);
        const col = State.zonePaintMode === 'erase' ? '#e06666' : (az?.color || '#5ec9f2');
        ctx.save();
        if (State.zonePaintMode === 'rect' && State.zoneRectStart) {
          const x0 = Math.min(State.zoneRectStart.tx, mouseWorld.tx);
          const y0 = Math.min(State.zoneRectStart.ty, mouseWorld.ty);
          const x1 = Math.max(State.zoneRectStart.tx, mouseWorld.tx);
          const y1 = Math.max(State.zoneRectStart.ty, mouseWorld.ty);
          const p0 = Cam.w2s(x0, y0);
          const w = (x1 - x0 + 1) * ts;
          const h = (y1 - y0 + 1) * ts;
          ctx.fillStyle = col;
          ctx.globalAlpha = 0.22;
          ctx.fillRect(p0.x, p0.y, w, h);
          ctx.globalAlpha = 0.95;
          ctx.strokeStyle = col;
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          ctx.strokeRect(p0.x + 1, p0.y + 1, w - 2, h - 2);
          ctx.setLineDash([]);
          const dimTxt = `${x1 - x0 + 1} × ${y1 - y0 + 1}`;
          ctx.font = 'bold 11px monospace';
          const dw = ctx.measureText(dimTxt).width + 10;
          ctx.fillStyle = 'rgba(14, 17, 23, 0.92)';
          ctx.fillRect(p0.x + w / 2 - dw / 2, p0.y + h / 2 - 9, dw, 18);
          ctx.fillStyle = '#fff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(dimTxt, p0.x + w / 2, p0.y + h / 2);
        } else {
          const p = Cam.w2s(mouseWorld.tx, mouseWorld.ty);
          ctx.fillStyle = col;
          ctx.globalAlpha = 0.28;
          ctx.fillRect(p.x, p.y, ts, ts);
          ctx.globalAlpha = 0.95;
          ctx.strokeStyle = col;
          ctx.lineWidth = 2;
          ctx.setLineDash(State.zonePaintMode === 'erase' ? [4, 3] : []);
          ctx.strokeRect(p.x + 1, p.y + 1, ts - 2, ts - 2);
        }
        ctx.restore();
      }
      // Active zone paint mode banner on canvas so user always sees drawing is active
      if (State.zonePaintMode) {
        const az = getZoneById(State.activeZoneId);
        const modeLbl = State.zonePaintMode === 'rect' ? 'Rectangle' : (State.zonePaintMode === 'brush' ? 'Pinceau' : 'Gomme');
        const msg = `Dessin zone : ${az?.name || 'Zone'} (${modeLbl}) — Cliquer-glisser sur le sol · Clic droit : quitter`;
        ctx.save();
        ctx.font = '600 12px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        const mw = ctx.measureText(msg).width + 24;
        const bx = canvas.width / 2 - mw / 2;
        const by = 88;
        ctx.fillStyle = 'rgba(14, 17, 23, 0.92)';
        traceRoundedRect(bx, by, mw, 26, 5, 5, 5, 5);
        ctx.fill();
        ctx.strokeStyle = State.zonePaintMode === 'erase' ? '#e06666' : (az?.color || '#5ec9f2');
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#edf2f7';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(msg, canvas.width / 2, by + 13);
        ctx.restore();
      }
    }

    // 6.45. Pending Sorter highlight (while user picks output resource)
    if (State.pendingSorter) {
      const ps = State.pendingSorter;
      const p1 = Cam.w2s(ps.fromX + 0.5, ps.fromY + 0.5);
      const p2 = Cam.w2s(ps.toX + 0.5, ps.toY + 0.5);
      ctx.save();
      ctx.strokeStyle = '#7cd2f5';
      ctx.lineWidth = Math.max(5, ts * 0.34);
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
      ctx.restore();
      this.drawBoldArrow((p1.x + p2.x) / 2, (p1.y + p2.y) / 2, ps.dir, ts * 0.3, '#ffffff');
    }

    // 6.5. Weather & Day/Night Atmospheric Lighting + Factory Night Lights
    if (!schem) {
      this.drawWeatherPass(t);
      this.drawDayNightPass(minX, maxX, minY, maxY, ts, t);
    }

    // 7. Placement Preview (including Blueprint & Move Preview!)
    if (mouseWorld && State.tool === 'move') {
      this.drawMovePreview(mouseWorld, ts);
    } else if (mouseWorld && State.tool === 'blueprint' && State.blueprint) {
      this.drawBlueprintPreview(mouseWorld, ts);
    } else if (mouseWorld && BUILDINGS[State.tool]) {
      this.drawPlacementPreview(mouseWorld, ts);
    }
  },

  drawWeatherPass(t) {
    const ds = getPlanetDayState();
    const kind = ds.weather?.particle;
    if (!kind) return;
    const W = canvas.width;
    const H = canvas.height;
    ctx.save();
    if (kind === 'wind' || kind === 'sand') {
      if (kind === 'sand') {
        ctx.fillStyle = 'rgba(196, 134, 72, 0.14)';
        ctx.fillRect(0, 0, W, H);
      }
      ctx.strokeStyle = kind === 'sand' ? 'rgba(235, 185, 120, 0.34)' : 'rgba(200, 232, 255, 0.24)';
      ctx.lineWidth = kind === 'sand' ? 1.8 : 1.3;
      const count = 28;
      for (let i = 0; i < count; i++) {
        const sx = ((i * 173 + t * (kind === 'sand' ? 520 : 620)) % (W + 160)) - 80;
        const sy = ((i * 97 + t * 85) % (H + 80)) - 40;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + 48 + (i % 4) * 14, sy + 9);
        ctx.stroke();
      }
    } else if (kind === 'rain') {
      ctx.fillStyle = 'rgba(40, 72, 118, 0.12)';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(155, 205, 245, 0.34)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 42; i++) {
        const sx = ((i * 131 + t * 180) % (W + 60)) - 30;
        const sy = ((i * 89 + t * 680) % (H + 60)) - 30;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + 6, sy + 20);
        ctx.stroke();
      }
    } else if (kind === 'snow') {
      ctx.fillStyle = 'rgba(180, 224, 255, 0.08)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(230, 245, 255, 0.62)';
      for (let i = 0; i < 46; i++) {
        const sx = ((i * 157 + t * 145 + Math.sin(t * 2 + i) * 18) % (W + 40)) - 20;
        const sy = ((i * 103 + t * 170) % (H + 40)) - 20;
        const r = 1.5 + (i % 3) * 0.8;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (kind === 'heat') {
      const pulse = 0.08 + 0.04 * Math.sin(t * 2.2);
      ctx.fillStyle = `rgba(245, 130, 56, ${pulse.toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    } else if (kind === 'aurora') {
      const grad = ctx.createLinearGradient(0, 0, W, H * 0.45);
      grad.addColorStop(0, 'rgba(90, 230, 175, 0.11)');
      grad.addColorStop(0.5, 'rgba(130, 175, 255, 0.08)');
      grad.addColorStop(1, 'rgba(180, 115, 245, 0.10)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H * 0.55);
    }
    ctx.restore();
  },

  drawBlueprintPreview(mouseWorld, ts) {
    const prev = previewBlueprintAt(mouseWorld.tx, mouseWorld.ty);
    if (!prev) return;
    ctx.save();
    for (const e of prev.entities) {
      const p = Cam.w2s(e.x, e.y);
      const w = e.size * ts;
      const h = e.size * ts;
      ctx.fillStyle = e.ok ? 'rgba(110, 212, 245, 0.24)' : 'rgba(201, 84, 84, 0.34)';
      ctx.fillRect(p.x, p.y, w, h);
      ctx.strokeStyle = e.ok ? '#7cd2f5' : '#e06060';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(p.x + 1, p.y + 1, w - 2, h - 2);
      if (isBeltType(e.type) || e.type === 'splitter') {
        this.drawBoldArrow(p.x + w / 2, p.y + h / 2, e.dir, ts * 0.34, e.ok ? '#ffffff' : '#ffaaaa');
      }
    }
    for (const s of prev.sorters) {
      const p1 = Cam.w2s(s.fromX + 0.5, s.fromY + 0.5);
      const p2 = Cam.w2s(s.toX + 0.5, s.toY + 0.5);
      ctx.strokeStyle = s.ok ? 'rgba(124, 210, 245, 0.9)' : 'rgba(224, 96, 96, 0.8)';
      ctx.lineWidth = Math.max(3, ts * 0.24);
      ctx.lineCap = 'round';
      ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
    }
    ctx.restore();
  },

  drawDayNightPass(minX, maxX, minY, maxY, ts, t) {
    const ds = getPlanetDayState();
    const wId = getActivePlanet()?.weather?.id || 'clear';
    const isEclipse = wId === 'eclipse';
    const isFlare = wId === 'solar_flare';
    const dark = isEclipse ? Math.max(ds.nightDarkness, 0.74) : ds.nightDarkness;
    const twi = ds.twilightFactor;
    if (dark < 0.02 && twi < 0.04 && !isFlare) return;

    ctx.save();
    // 0. Solar flare subtle warm golden shimmer
    if (isFlare && dark < 0.4) {
      const pulse = 0.06 + 0.025 * Math.sin(t * 2.2);
      ctx.fillStyle = `rgba(255, 196, 88, ${pulse.toFixed(3)})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    // 1. Warm golden/amber twilight tint at sunrise & sunset
    if (twi > 0.04 && !isEclipse) {
      const a = (twi * 0.16).toFixed(3);
      ctx.fillStyle = ds.phase < 0.5
        ? `rgba(235, 148, 86, ${a})`
        : `rgba(218, 96, 76, ${a})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    // 2. Deep atmospheric night / eclipse veil (keeps terrain & belts cleanly readable!)
    if (dark > 0.02) {
      const nightAlpha = Math.min(0.58, dark * 0.52);
      ctx.fillStyle = isEclipse
        ? `rgba(18, 10, 36, ${nightAlpha.toFixed(3)})`
        : `rgba(7, 13, 30, ${nightAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    // 3. Soft glowing night lights around active buildings, pylons, furnaces & drones
    if (dark > 0.10) {
      ctx.globalCompositeOperation = 'lighter';
      const glowMult = Math.min(1, (dark - 0.10) / 0.65);

      const drawPool = (wx, wy, radTiles, rgb, alpha) => {
        const sp = Cam.w2s(wx, wy);
        const r = radTiles * ts;
        if (sp.x + r < 0 || sp.x - r > canvas.width || sp.y + r < 0 || sp.y - r > canvas.height) return;
        const grad = ctx.createRadialGradient(sp.x, sp.y, r * 0.06, sp.x, sp.y, r);
        grad.addColorStop(0, `rgba(${rgb}, ${(alpha * glowMult).toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(${rgb}, ${(alpha * 0.36 * glowMult).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
        ctx.fill();
      };

      for (const e of State.entities.values()) {
        if (e.x + e.size < minX - 4 || e.x > maxX + 4 || e.y + e.size < minY - 4 || e.y > maxY + 4) continue;
        const fam = getFamily(e.type);
        const ex = e.x + e.size / 2;
        const ey = e.y + e.size / 2;
        if (fam === 'hub') {
          drawPool(ex, ey, 5.2, '124, 210, 245', 0.34);
        } else if (fam === 'pylon' && e.powered) {
          drawPool(ex, ey, 3.0, State.neonGrid ? '92, 224, 255' : '240, 186, 88', 0.28);
        } else if (fam === 'furnace' && e.active) {
          const flick = 0.92 + 0.08 * Math.sin(t * 10 + e.id);
          drawPool(ex, ey, 2.7 * flick, '255, 146, 62', 0.34);
        } else if (fam === 'coalgen' && e.active) {
          drawPool(ex, ey, 3.4, '255, 174, 72', 0.30);
        } else if (fam === 'assembler' && e.active) {
          drawPool(ex, ey, 2.8, '120, 212, 242', 0.22);
        } else if (fam === 'chemplant' && e.active) {
          drawPool(ex, ey, 3.0, '94, 224, 196', 0.26);
        } else if (fam === 'miner' && e.active) {
          drawPool(ex, ey, 2.1, '195, 220, 255', 0.18);
        } else if (fam === 'pump' && e.active) {
          drawPool(ex, ey, 2.3, '88, 198, 240', 0.22);
        } else if (fam === 'wind') {
          drawPool(ex, ey, 1.9, '124, 210, 245', 0.22);
        } else if (fam === 'geothermal') {
          drawPool(ex, ey, 3.8, '245, 128, 62', 0.34);
        } else if (fam === 'nuclear' && e.active) {
          drawPool(ex, ey, 4.6, '88, 240, 165', 0.38);
        } else if (fam === 'accumulator' && (e.chargeMJ || 0) > 1) {
          drawPool(ex, ey, 2.4, (e.chargeRateMW || 0) < -0.02 ? '230, 179, 85' : '107, 224, 154', 0.26);
        } else if (fam === 'orbital_hub' && e.powered) {
          drawPool(ex, ey, 4.0, e.orbitalMode === 'recv' ? '107, 224, 154' : '156, 130, 245', 0.32);
        } else if (fam === 'dyson_receiver' && e.active) {
          drawPool(ex, ey, 4.6, '245, 201, 107', 0.42);
        } else if (fam === 'beacon' && e.powered) {
          drawPool(ex, ey, 3.8, '124, 210, 245', 0.34);
        }
      }

      for (const a of ensurePlanetAnomalies()) {
        if (a.x + a.size < minX - 4 || a.x > maxX + 4 || a.y + a.size < minY - 4 || a.y > maxY + 4) continue;
        drawPool(a.x + a.size / 2, a.y + a.size / 2, a.activated ? 5.2 : 3.6, a.activated ? '245, 201, 107' : '196, 124, 255', a.activated ? 0.42 : 0.30);
      }

      for (const d of State.drones) {
        if (d.x < minX - 2 || d.x > maxX + 2 || d.y < minY - 2 || d.y > maxY + 2) continue;
        drawPool(d.x, d.y, 1.2, State.turboDrones ? '124, 220, 245' : '240, 232, 200', 0.24);
      }
    }
    ctx.restore();
  },

  drawMovePreview(mouseWorld, ts) {
    const { tx, ty } = mouseWorld;
    if (State.movingEntityId) {
      const ent = State.entities.get(State.movingEntityId);
      if (!ent) return;
      const def = BUILDINGS[ent.type];
      if (!def) return;

      // Original position highlight (cyan dashed)
      const origP = Cam.w2s(ent.x, ent.y);
      const w = ent.size * ts;
      const h = ent.size * ts;
      const ocx = origP.x + w / 2;
      const ocy = origP.y + h / 2;
      ctx.save();
      ctx.fillStyle = 'rgba(124, 210, 245, 0.16)';
      ctx.fillRect(origP.x, origP.y, w, h);
      ctx.strokeStyle = '#7cd2f5';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(origP.x + 1, origP.y + 1, w - 2, h - 2);
      ctx.restore();

      const check = Sim.canMoveEntityTo(ent, tx, ty);
      const p = Cam.w2s(tx, ty);
      const cx = p.x + w / 2;
      const cy = p.y + h / 2;

      // Subtle tether from original -> destination
      ctx.save();
      ctx.strokeStyle = check.ok ? 'rgba(124, 210, 245, 0.65)' : 'rgba(201, 84, 84, 0.65)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(ocx, ocy);
      ctx.lineTo(cx, cy);
      ctx.stroke();
      ctx.restore();

      // Power link / supply preview if moving a power node
      if (def.linkR) {
        const wx = tx + ent.size / 2;
        const wy = ty + ent.size / 2;
        const myLinkR = getNodeLinkRadius(ent.type);
        let bestOther = null;
        let bestDist = Infinity;
        for (const other of State.entities.values()) {
          if (other.id === ent.id) continue;
          const rOther = getNodeLinkRadius(other.type);
          if (!rOther) continue;
          const ex = other.x + other.size / 2;
          const ey = other.y + other.size / 2;
          const d = Math.hypot(wx - ex, wy - ey);
          if (d <= Math.max(myLinkR, rOther) && d < bestDist) {
            bestDist = d;
            bestOther = { ent: other, ex, ey };
          }
        }
        if (bestOther) {
          ctx.save();
          ctx.setLineDash([5, 4]);
          const ep = Cam.w2s(bestOther.ex, bestOther.ey);
          ctx.strokeStyle = bestOther.ent.powered ? 'rgba(95, 168, 118, 0.9)' : 'rgba(180, 184, 194, 0.5)';
          ctx.lineWidth = bestOther.ent.powered ? 2 : 1.2;
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ep.x, ep.y); ctx.stroke();
          ctx.restore();
        }
        if (def.supplyR) {
          const sr = getNodeSupplyRadius(ent.type) * ts;
          ctx.fillStyle = 'rgba(212, 162, 76, 0.12)';
          ctx.beginPath(); ctx.arc(cx, cy, sr, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(212, 162, 76, 0.45)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      if (def.coolR) {
        const cr = (def.coolR + (State.radiatorRangeBonus || 0)) * ts;
        ctx.fillStyle = 'rgba(100, 185, 225, 0.12)';
        ctx.beginPath(); ctx.arc(cx, cy, cr, 0, Math.PI * 2); ctx.fill();
      }

      ctx.fillStyle = check.ok ? 'rgba(95, 168, 118, 0.28)' : 'rgba(201, 84, 84, 0.34)';
      ctx.fillRect(p.x, p.y, w, h);
      ctx.strokeStyle = check.ok ? '#8de0a8' : '#e06666';
      ctx.lineWidth = 2;
      ctx.strokeRect(p.x + 1, p.y + 1, w - 2, h - 2);

      if (isBeltType(ent.type) || ent.type === 'splitter') {
        this.drawBoldArrow(cx, cy, State.toolDir, ts * 0.38, '#ffffff');
      }

      const lbl = check.ok
        ? `Déplacer ${def.name}  ·  Clic gauche : poser  ·  [R] pivoter  ·  Clic droit : annuler`
        : `${check.reason}  ·  Clic droit : annuler`;
      this.drawPreviewPill(cx, p.y + h + 5, lbl, check.ok);
      return;
    }

    if (State.movingSorterId) {
      const s = State.sorters.get(State.movingSorterId);
      if (!s) return;
      const op1 = Cam.w2s(s.fromX + 0.5, s.fromY + 0.5);
      const op2 = Cam.w2s(s.toX + 0.5, s.toY + 0.5);
      ctx.save();
      ctx.strokeStyle = '#7cd2f5';
      ctx.lineWidth = Math.max(4, ts * 0.28);
      ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.moveTo(op1.x, op1.y); ctx.lineTo(op2.x, op2.y); ctx.stroke();
      ctx.restore();

      const p = Cam.w2s(tx, ty);
      if (!State.sorterStart) {
        const validStart = Sim.isSorterEndpoint(Sim.getAt(tx, ty));
        ctx.fillStyle = validStart ? 'rgba(95, 168, 118, 0.25)' : 'rgba(201, 84, 84, 0.28)';
        ctx.fillRect(p.x, p.y, ts, ts);
        ctx.strokeStyle = validStart ? '#5fa876' : '#c95454';
        ctx.lineWidth = 2;
        ctx.strokeRect(p.x + 1, p.y + 1, ts - 2, ts - 2);
        this.drawPreviewPill(p.x + ts / 2, p.y + ts + 5, validStart ? '1. Clic nouveau départ  ·  Clic droit : annuler' : 'Clique sur un bâtiment ou tapis (départ)', validStart);
        return;
      }

      const start = State.sorterStart;
      const ps = Cam.w2s(start.tx, start.ty);
      ctx.fillStyle = 'rgba(124, 210, 245, 0.28)';
      ctx.fillRect(ps.x, ps.y, ts, ts);
      ctx.strokeStyle = '#7cd2f5';
      ctx.lineWidth = 2;
      ctx.strokeRect(ps.x + 1, ps.y + 1, ts - 2, ts - 2);

      const check = Sim.validateSorterSpan(s.type, start.tx, start.ty, tx, ty, false, s.id);
      const x1 = ps.x + ts / 2;
      const y1 = ps.y + ts / 2;
      const x2 = p.x + ts / 2;
      const y2 = p.y + ts / 2;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = check.ok ? 'rgba(95, 168, 118, 0.85)' : 'rgba(201, 84, 84, 0.85)';
      ctx.lineWidth = check.ok ? Math.max(6, ts * 0.34) : 2.5;
      if (!check.ok) ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      if (check.ok) this.drawBoldArrow((x1 + x2) / 2, (y1 + y2) / 2, check.dir, ts * 0.3, '#ffffff');
      ctx.restore();
      this.drawPreviewPill(p.x + ts / 2, p.y + ts + 5, check.ok ? '2. Clic nouvelle arrivée  ·  Clic droit : annuler' : check.reason, check.ok);
    }
  },

  drawPlacementPreview(mouseWorld, ts) {
    if (isSorterType(State.tool)) {
      this.drawSorterPlacementPreview(mouseWorld, ts);
      return;
    }
    if ((isBeltType(State.tool) || isWallType(State.tool)) && State.beltAnchor) {
      this.drawBeltPathPreview(mouseWorld, ts);
      return;
    }
    const def = BUILDINGS[State.tool];
    const { tx, ty } = mouseWorld;
    const ok = Sim.canPlace(State.tool, tx, ty, State.toolDir);
    const p = Cam.w2s(tx, ty);
    const w = def.size * ts;
    const h = def.size * ts;
    const cx = p.x + w / 2;
    const cy = p.y + h / 2;

    if (def.linkR) {
      const wx = tx + def.size / 2;
      const wy = ty + def.size / 2;
      const myLinkR = getNodeLinkRadius(State.tool);
      let linksToLive = false;

      // Preview single cable link to the closest reachable power node
      let bestNode = null;
      let bestDist = Infinity;
      for (const e of State.entities.values()) {
        const rOther = getNodeLinkRadius(e.type);
        if (!rOther) continue;
        const ex = e.x + e.size / 2;
        const ey = e.y + e.size / 2;
        const d = Math.hypot(wx - ex, wy - ey);
        if (d <= Math.max(myLinkR, rOther)) {
          if (e.powered) linksToLive = true;
          if (d < bestDist) {
            bestDist = d;
            bestNode = { ent: e, ex, ey };
          }
        }
      }
      if (bestNode) {
        ctx.save();
        ctx.setLineDash([5, 4]);
        const ep = Cam.w2s(bestNode.ex, bestNode.ey);
        const live = bestNode.ent.powered;
        ctx.strokeStyle = live ? 'rgba(95, 168, 118, 0.95)' : 'rgba(180, 184, 194, 0.55)';
        ctx.lineWidth = live ? 2 : 1.2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(ep.x, ep.y);
        ctx.stroke();
        ctx.restore();
      }

      if (def.supplyR) {
        const sr = getNodeSupplyRadius(State.tool) * ts;
        const poweredPreview = linksToLive || Boolean(def.genMW);
        ctx.fillStyle = poweredPreview ? 'rgba(212, 162, 76, 0.14)' : 'rgba(160, 164, 174, 0.08)';
        ctx.beginPath();
        ctx.arc(cx, cy, sr, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = poweredPreview ? 'rgba(212, 162, 76, 0.65)' : 'rgba(201, 84, 84, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }

    if (def.coolR) {
      ctx.fillStyle = 'rgba(237, 237, 240, 0.1)';
      ctx.beginPath();
      ctx.arc(cx, cy, (def.coolR + (State.radiatorRangeBonus || 0)) * ts, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = ok ? 'rgba(244, 244, 246, 0.24)' : 'rgba(201, 84, 84, 0.32)';
    ctx.fillRect(p.x, p.y, w, h);
    ctx.strokeStyle = ok ? '#ffffff' : '#c95454';
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x + 1, p.y + 1, w - 2, h - 2);

    if (isBeltType(State.tool) || isSorterType(State.tool)) {
      this.drawBoldArrow(cx, cy, State.toolDir, ts * 0.38, '#ffffff');
    }
    if (isSorterType(State.tool)) {
      const intakes = [(State.toolDir + 2) % 4, (State.toolDir + 3) % 4, (State.toolDir + 1) % 4];
      for (const sd of intakes) {
        this.drawChevron(cx + DX[sd] * ts * 0.36, cy + DY[sd] * ts * 0.36, (sd + 2) % 4, ts * 0.16, '#d4a24c');
      }
      // Highlight front output tile so destination direction is unmistakable
      const outTx = tx + DX[State.toolDir];
      const outTy = ty + DY[State.toolDir];
      const outEnt = Sim.getAt(outTx, outTy);
      const op = Cam.w2s(outTx, outTy);
      ctx.save();
      ctx.strokeStyle = outEnt ? 'rgba(95, 168, 118, 0.9)' : 'rgba(212, 162, 76, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(op.x + 2, op.y + 2, ts - 4, ts - 4);
      ctx.restore();
    }

    // Speed + Cost + Power Coverage pill under placement preview
    const costEntries = Object.entries(def.cost || {});
    if (costEntries.length) {
      const hasStock = Boolean(Sim.findNearestStorageWith(tx + def.size / 2, ty + def.size / 2, def.cost));
      const needsPower = def.powerMW > 0;
      const inPower = !needsPower || isFootprintCoveredByPower(tx, ty, def.size);
      const spdTxt = getBuildingSpeedSummary(State.tool);
      const costText = costEntries.map(([k, q]) => `${q} ${ITEMS[k].sym}`).join(' · ');
      const powerWarn = !inPower ? '  |  ⚡ Hors réseau (Pylône requis)' : '';
      const pillText = (spdTxt ? `${spdTxt}  |  ${costText}` : costText) + powerWarn;
      this.drawPreviewPill(cx, p.y + h + 5, pillText, hasStock && inPower);
    }
  },

  drawPreviewPill(cx, topY, text, okStyle = true) {
    ctx.font = 'bold 10px monospace';
    const tw = ctx.measureText(text).width + 10;
    const bx = cx - tw / 2;
    ctx.fillStyle = 'rgba(20, 20, 22, 0.94)';
    ctx.fillRect(bx, topY, tw, 16);
    ctx.strokeStyle = okStyle ? 'rgba(95, 168, 118, 0.85)' : 'rgba(201, 84, 84, 0.9)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, topY + 0.5, tw - 1, 15);
    ctx.fillStyle = okStyle ? '#d8f2df' : '#f5c0c0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, topY + 8);
  },

  drawBeltPathPreview(mouseWorld, ts) {
    const def = BUILDINGS[State.tool];
    const start = State.beltAnchor;
    if (!def || !start) return;

    const path = computeBeltPath(start.tx, start.ty, mouseWorld.tx, mouseWorld.ty, State.beltPathAxis, State.toolDir);
    let placeableCount = 0;
    let blockedCount = 0;

    for (let i = 0; i < path.length; i++) {
      const step = path[i];
      const p = Cam.w2s(step.tx, step.ty);
      const cx = p.x + ts / 2;
      const cy = p.y + ts / 2;
      const isAnchor = i === 0;
      const can = isAnchor
        ? (start.pending ? Sim.canPlace(State.tool, step.tx, step.ty, step.dir) : true)
        : Sim.canPlace(State.tool, step.tx, step.ty, step.dir);
      if (!isAnchor || start.pending) {
        if (can) placeableCount++;
        else blockedCount++;
      }

      ctx.fillStyle = isAnchor
        ? 'rgba(124, 210, 245, 0.28)'
        : can
          ? 'rgba(95, 168, 118, 0.28)'
          : 'rgba(201, 84, 84, 0.34)';
      ctx.fillRect(p.x, p.y, ts, ts);

      ctx.strokeStyle = isAnchor ? '#7cd2f5' : can ? '#8de0a8' : '#e06666';
      ctx.lineWidth = isAnchor ? 2 : 1.5;
      ctx.strokeRect(p.x + 1, p.y + 1, ts - 2, ts - 2);

      this.drawBoldArrow(cx, cy, step.dir, ts * 0.34, can || isAnchor ? '#ffffff' : '#ffb8b8');
    }

    const end = path[path.length - 1];
    const ep = Cam.w2s(end.tx, end.ty);
    const totalCostStr = Object.entries(def.cost || {})
      .map(([k, q]) => `${q * Math.max(1, placeableCount)} ${ITEMS[k].sym}`)
      .join(' · ');
    const pill = path.length > 1 && placeableCount > 0
      ? `${placeableCount} tapis  ·  ${totalCostStr}  |  [R] coude  ·  Clic droit : fin`
      : start.pending
        ? 'Point de départ posé  ·  Clic gauche ailleurs pour tracer  ·  Clic droit : annuler'
        : 'Déplace la souris puis Clic gauche pour continuer  ·  Clic droit : fin';
    this.drawPreviewPill(ep.x + ts / 2, ep.y + ts + 5, pill, blockedCount === 0);
  },

  drawSorterPlacementPreview(mouseWorld, ts) {
    const def = BUILDINGS[State.tool];
    const { tx, ty } = mouseWorld;
    const p = Cam.w2s(tx, ty);
    const spdTxt = getBuildingSpeedSummary(State.tool);
    const costText = Object.entries(def.cost || {}).map(([k, q]) => `${q} ${ITEMS[k].sym}`).join(' · ');

    if (!State.sorterStart) {
      const ent = Sim.getAt(tx, ty);
      const validStart = Sim.isSorterEndpoint(ent);
      ctx.fillStyle = validStart ? 'rgba(95, 168, 118, 0.25)' : 'rgba(201, 84, 84, 0.28)';
      ctx.fillRect(p.x, p.y, ts, ts);
      ctx.strokeStyle = validStart ? '#5fa876' : '#c95454';
      ctx.lineWidth = 2;
      ctx.strokeRect(p.x + 1, p.y + 1, ts - 2, ts - 2);
      const lbl = validStart
        ? `1. Clic départ  ·  ${spdTxt}  |  ${costText}`
        : 'Cliquez sur un bâtiment ou un tapis (départ)';
      this.drawPreviewPill(p.x + ts / 2, p.y + ts + 5, lbl, validStart);
      return;
    }

    const start = State.sorterStart;
    const ps = Cam.w2s(start.tx, start.ty);
    const x1 = ps.x + ts / 2;
    const y1 = ps.y + ts / 2;
    const x2 = p.x + ts / 2;
    const y2 = p.y + ts / 2;

    // Highlight start anchor
    ctx.fillStyle = 'rgba(95, 168, 118, 0.26)';
    ctx.fillRect(ps.x, ps.y, ts, ts);
    ctx.strokeStyle = '#5fa876';
    ctx.lineWidth = 2;
    ctx.strokeRect(ps.x + 1, ps.y + 1, ts - 2, ts - 2);

    const ep = Sim.snapSorterEndpoints(start.tx, start.ty, tx, ty, true);
    const check = Sim.validateSorterSpan(State.tool, ep.fromX, ep.fromY, ep.toX, ep.toY, true);
    ctx.fillStyle = check.ok ? 'rgba(244, 244, 246, 0.22)' : 'rgba(201, 84, 84, 0.26)';
    ctx.fillRect(p.x, p.y, ts, ts);
    ctx.strokeStyle = check.ok ? '#ffffff' : '#c95454';
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x + 1, p.y + 1, ts - 2, ts - 2);

    // Draw arm preview from start -> cursor tile
    ctx.save();
    ctx.lineCap = 'round';
    if (check.ok) {
      ctx.strokeStyle = 'rgba(95, 168, 118, 0.85)';
      ctx.lineWidth = Math.max(6, ts * 0.34);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      this.drawBoldArrow((x1 + x2) / 2, (y1 + y2) / 2, check.dir, ts * 0.3, '#ffffff');
      if (start.filter && ITEMS[start.filter]) {
        const bSz = Math.max(11, ts * 0.36);
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        ctx.fillStyle = 'rgba(14, 17, 23, 0.92)';
        ctx.fillRect(mx - bSz * 0.68, my - bSz * 0.68, bSz * 1.36, bSz * 1.36);
        ctx.strokeStyle = ITEMS[start.filter].hi;
        ctx.lineWidth = 1.4;
        ctx.strokeRect(mx - bSz * 0.68, my - bSz * 0.68, bSz * 1.36, bSz * 1.36);
        this.drawItemShape(mx, my, bSz * 0.9, start.filter);
      }
    } else {
      ctx.strokeStyle = 'rgba(201, 84, 84, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    ctx.restore();

    const lbl = check.ok
      ? `2. Clic arrivée (${check.len} case${check.len > 1 ? 's' : ''})  ·  ${spdTxt}  |  ${costText}`
      : check.reason;
    const pillY = p.y + ts + 6;
    this.drawPreviewPill(p.x + ts / 2, pillY, lbl, check.ok);

    // Visual [Tab] Filter Strip showing ALL candidate resources from the starting point
    const candInfo = getSourceCandidateItems(ep.fromX, ep.fromY, ep.toX, ep.toY);
    const cands = (Array.isArray(candInfo) ? candInfo : (candInfo?.candidates || [])).map(c => c.id);
    if (cands.length > 0) {
      const options = [null, ...cands];
      const maxPerRow = 6;
      const chipH = 22;
      const gap = 4;
      const padX = 7;
      ctx.save();
      ctx.font = 'bold 11px monospace';

      // Measure each chip width
      const measured = options.map(id => {
        const txt = id && ITEMS[id] ? ITEMS[id].sym : 'Tout';
        const hasIcon = Boolean(id && ITEMS[id]);
        const tw = ctx.measureText(txt).width;
        return { id, txt, hasIcon, w: Math.ceil(tw + padX * 2 + (hasIcon ? 16 : 0)) };
      });

      // Split into rows
      const rows = [];
      for (let i = 0; i < measured.length; i += maxPerRow) {
        rows.push(measured.slice(i, i + maxPerRow));
      }
      const rowWidths = rows.map(r => r.reduce((s, c) => s + c.w, 0) + gap * (r.length - 1));
      const boxW = Math.max(150, ...rowWidths) + 16;
      const headerH = 16;
      const boxH = headerH + rows.length * chipH + (rows.length - 1) * gap + 12;
      let bx = p.x + ts / 2 - boxW / 2;
      let by = pillY + 24;
      if (bx < 8) bx = 8;
      if (bx + boxW > canvas.width - 8) bx = canvas.width - boxW - 8;
      if (by + boxH > canvas.height - 96) by = p.y - boxH - 10;

      // Panel backdrop
      ctx.fillStyle = 'rgba(13, 16, 22, 0.94)';
      ctx.fillRect(bx, by, boxW, boxH);
      ctx.strokeStyle = 'rgba(142, 202, 230, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(bx + 0.5, by + 0.5, boxW - 1, boxH - 1);

      // Header label
      ctx.fillStyle = '#9aa6b8';
      ctx.font = 'bold 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('FILTRE [Tab] · Shift+Clic : tout voir', bx + 8, by + 10);

      // Draw each option chip with real item icon!
      ctx.font = 'bold 11px monospace';
      for (let ri = 0; ri < rows.length; ri++) {
        const row = rows[ri];
        let cxChip = bx + 8;
        const cyChip = by + headerH + 4 + ri * (chipH + gap);
        for (const ch of row) {
          const isSel = (start.filter ?? null) === ch.id;
          const it = ch.id ? ITEMS[ch.id] : null;
          ctx.fillStyle = isSel
            ? (it ? 'rgba(126, 203, 242, 0.24)' : 'rgba(107, 224, 154, 0.22)')
            : 'rgba(28, 33, 43, 0.92)';
          ctx.fillRect(cxChip, cyChip, ch.w, chipH);
          ctx.strokeStyle = isSel
            ? (it ? it.hi : '#6be09a')
            : 'rgba(92, 104, 122, 0.55)';
          ctx.lineWidth = isSel ? 1.8 : 1;
          ctx.strokeRect(cxChip + 0.5, cyChip + 0.5, ch.w - 1, chipH - 1);

          let textX = cxChip + padX;
          if (ch.hasIcon) {
            this.drawItemShape(cxChip + padX + 5, cyChip + chipH / 2, 11, ch.id);
            textX += 15;
          }
          ctx.fillStyle = isSel ? '#ffffff' : '#c6d0de';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(ch.txt, textX, cyChip + chipH / 2 + 0.5);
          cxChip += ch.w + gap;
        }
      }
      ctx.restore();
    }
  },

  drawPointSorter(s, ts, schem, t) {
    const p1Raw = Cam.w2s(s.fromX + 0.5, s.fromY + 0.5);
    const p2Raw = Cam.w2s(s.toX + 0.5, s.toY + 0.5);
    const tier = BUILDINGS[s.type]?.tier || 1;
    const selected = State.selectedSorterId === s.id;
    const tierCol = tier === 3 ? '#e6b355' : tier === 2 ? '#7ecbf2' : '#9aa3b2';
    const isHoriz = s.fromY === s.toY;

    // Anchor endpoints flush to the OUTER WALL of buildings (never protruding onto the roof!)
    const srcEnt = Sim.getAt(s.fromX, s.fromY);
    const dstEnt = Sim.getAt(s.toX, s.toY);
    const isMachine = ent => Boolean(ent && !isBeltType(ent.type) && ent.type !== 'bridge' && ent.type !== 'splitter');
    const srcIsBld = isMachine(srcEnt);
    const dstIsBld = isMachine(dstEnt);

    const rawDist = Math.hypot(p2Raw.x - p1Raw.x, p2Raw.y - p1Raw.y) || 1;
    const ux = (p2Raw.x - p1Raw.x) / rawDist;
    const uy = (p2Raw.y - p1Raw.y) / rawDist;
    // Anchor endpoints flush to the building's true outer contour (even for legacy interior-placed sorters!)
    const getBldElev = ent => {
      if (schem || !ent) return 0;
      const sp = BUILDING_25D[getFamily(ent.type)];
      return sp ? Math.max(0, Math.round(sp.h * ts)) : 0;
    };
    const p1 = { x: p1Raw.x, y: p1Raw.y };
    const p2 = { x: p2Raw.x, y: p2Raw.y };
    if (srcIsBld) {
      if (ux > 0.5) p1.x = Cam.w2s(srcEnt.x + srcEnt.size, 0).x;
      else if (ux < -0.5) p1.x = Cam.w2s(srcEnt.x, 0).x;
      else if (uy > 0.5) p1.y = Cam.w2s(0, srcEnt.y + srcEnt.size).y;
      else if (uy < -0.5) p1.y = Cam.w2s(0, srcEnt.y).y - getBldElev(srcEnt);
    }
    if (dstIsBld) {
      if (ux > 0.5) p2.x = Cam.w2s(dstEnt.x, 0).x;
      else if (ux < -0.5) p2.x = Cam.w2s(dstEnt.x + dstEnt.size, 0).x;
      else if (uy > 0.5) p2.y = Cam.w2s(0, dstEnt.y).y - getBldElev(dstEnt);
      else if (uy < -0.5) p2.y = Cam.w2s(0, dstEnt.y + dstEnt.size).y;
    }
    if (!isHoriz && !schem) {
      if (srcIsBld && uy < 0) p1.y = Math.max(p2.y + 2, p1.y);
      if (dstIsBld && uy > 0) p2.y = Math.max(p1.y + 2, p2.y);
    }

    const mx = (p1.x + p2.x) / 2;
    const my = (p1.y + p2.y) / 2;
    const left = Math.min(p1.x, p2.x);
    const top = Math.min(p1.y, p2.y);
    const spanLen = Math.max(4, Math.hypot(p2.x - p1.x, p2.y - p1.y));
    const chuteW = Math.max(5, ts * 0.30);

    ctx.save();

    if (schem) {
      ctx.strokeStyle = selected ? '#ffffff' : tierCol;
      ctx.lineWidth = Math.max(2, ts * 0.14);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
      this.drawChevron(mx, my, s.dir, Math.max(4, ts * 0.22), tierCol);
      ctx.restore();
      return;
    }

    // 1. Subtle ground contact shadow beneath the side chute
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    if (isHoriz) {
      ctx.fillRect(left, top - chuteW / 2 + 2, spanLen, chuteW);
    } else {
      ctx.fillRect(left - chuteW / 2 + 1.5, top, chuteW, spanLen);
    }

    // 2. Slim industrial transfer chute / side-conduit body
    ctx.fillStyle = '#1b1f27';
    if (isHoriz) {
      ctx.fillRect(left, top - chuteW / 2, spanLen, chuteW);
      // Thin metallic side rails along top & bottom edges
      const railH = Math.max(1.5, chuteW * 0.18);
      ctx.fillStyle = selected ? '#ffffff' : tierCol;
      ctx.fillRect(left, top - chuteW / 2, spanLen, railH);
      ctx.fillRect(left, top + chuteW / 2 - railH, spanLen, railH);
      // Subtle 2.5D underside thickness lip
      ctx.fillStyle = '#101319';
      ctx.fillRect(left, top + chuteW / 2, spanLen, Math.max(1.5, ts * 0.055));
    } else {
      ctx.fillRect(left - chuteW / 2, top, chuteW, spanLen);
      // Thin metallic side rails along left & right edges
      const railW = Math.max(1.5, chuteW * 0.18);
      ctx.fillStyle = selected ? '#ffffff' : tierCol;
      ctx.fillRect(left - chuteW / 2, top, railW, spanLen);
      ctx.fillRect(left + chuteW / 2 - railW, top, railW, spanLen);
    }

    // 3. Wall-mounted docking port collars flush against building sides
    const drawWallPort = (pt, isOutput) => {
      const collarL = Math.max(3, ts * 0.11);
      const collarW = chuteW + Math.max(3, ts * 0.12);
      ctx.fillStyle = '#38404f';
      ctx.strokeStyle = selected ? '#ffffff' : '#14171f';
      ctx.lineWidth = 1;
      if (isHoriz) {
        ctx.fillRect(pt.x - collarL / 2, pt.y - collarW / 2, collarL, collarW);
        ctx.strokeRect(pt.x - collarL / 2 + 0.5, pt.y - collarW / 2 + 0.5, collarL - 1, collarW - 1);
        // Clear industrial port LED: Green = Input (Entrée), Bright Orange = Output (Sortie)
        ctx.fillStyle = isOutput ? '#f59e42' : '#6be09a';
        ctx.fillRect(pt.x - collarL * 0.25, pt.y - collarW * 0.34, collarL * 0.5, collarW * 0.68);
      } else {
        ctx.fillRect(pt.x - collarW / 2, pt.y - collarL / 2, collarW, collarL);
        ctx.strokeRect(pt.x - collarW / 2 + 0.5, pt.y - collarL / 2 + 0.5, collarW - 1, collarL - 1);
        ctx.fillStyle = isOutput ? '#f59e42' : '#6be09a';
        ctx.fillRect(pt.x - collarW * 0.34, pt.y - collarL * 0.25, collarW * 0.68, collarL * 0.5);
      }
    };
    if (srcIsBld) drawWallPort(p1, true);
    if (dstIsBld) drawWallPort(p2, false);

    // Belt-side compact nozzle cap if endpoint is a belt/splitter
    const drawBeltCap = (pt, col) => {
      const capR = Math.max(2.2, chuteW * 0.24);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, capR, 0, Math.PI * 2);
      ctx.fill();
    };
    if (!srcIsBld) drawBeltCap(p1, '#687182');
    if (!dstIsBld) drawBeltCap(p2, tierCol);

    // 4. Animated directional chevrons gliding inside the chute
    const chevCount = Math.max(1, Math.round(spanLen / (ts * 0.72)));
    const phase = s.active ? ((t * (1.6 + tier * 0.7)) % 1) : 0.5;
    const chevCol = s.filter && ITEMS[s.filter] ? ITEMS[s.filter].hi : (tier === 3 ? '#f5d796' : tier === 2 ? '#c5ecff' : '#e6ebf2');
    for (let k = 0; k < chevCount; k++) {
      const u = ((k + phase) / chevCount) * 0.72 + 0.14;
      const cx = p1.x + (p2.x - p1.x) * u;
      const cy = p1.y + (p2.y - p1.y) * u;
      this.drawChevron(cx, cy, s.dir, Math.max(3.5, chuteW * 0.40), chevCol);
    }

    // 5. Smoothly gliding transferred item along the side chute (p1 -> p2)
    if (s.animT > 0 && s.animItem && ITEMS[s.animItem]) {
      const prog = 1 - s.animT;
      const ix = p1.x + (p2.x - p1.x) * prog;
      const iy = p1.y + (p2.y - p1.y) * prog;
      const sz = Math.max(5, ts * 0.28);
      this.drawItemShape(ix, iy, sz, s.animItem);
    }

    // Filter badge in Alt mode
    if (State.altMode && s.filter && ITEMS[s.filter]) {
      const bSz = Math.max(6.5, ts * 0.24);
      ctx.fillStyle = ITEMS[s.filter].color;
      ctx.fillRect(mx - bSz / 2, my - bSz / 2, bSz, bSz);
      ctx.strokeStyle = '#141416';
      ctx.lineWidth = 1;
      ctx.strokeRect(mx - bSz / 2, my - bSz / 2, bSz, bSz);
    }

    // Paused badge or blinking ⚡ if unpowered
    if (s.paused) {
      ctx.fillStyle = 'rgba(18, 20, 24, 0.88)';
      ctx.beginPath(); ctx.arc(mx, my, Math.max(7, ts * 0.26), 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#d4a24c';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#f5d796';
      ctx.font = `bold ${Math.max(9, Math.floor(ts * 0.30))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⏸', mx, my);
    } else if (!s.powered && Math.floor(t * 3) % 2 === 0) {
      ctx.fillStyle = '#d4a24c';
      ctx.font = `bold ${Math.max(11, Math.floor(ts * 0.44))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⚡', mx, my);
    }

    if (s.deconReq) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 7 + s.id);
      const rx = isHoriz ? left : left - chuteW / 2;
      const ry = isHoriz ? top - chuteW / 2 : top;
      const rw = isHoriz ? spanLen : chuteW;
      const rh = isHoriz ? chuteW : spanLen;
      ctx.save();
      ctx.fillStyle = `rgba(224, 72, 72, ${0.38 + 0.2 * pulse})`;
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = '#ff6b6b';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);
      const xr = Math.max(4, Math.min(7, ts * 0.18));
      ctx.strokeStyle = '#ffd6d6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(mx - xr, my - xr); ctx.lineTo(mx + xr, my + xr);
      ctx.moveTo(mx + xr, my - xr); ctx.lineTo(mx - xr, my + xr);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  },

  getIncomingBeltDir(e) {
    return Sim.getBeltCurveIncomingDir(e);
  },

  drawChevronAtAngle(cx, cy, angle, size, col) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(1.5, size * 0.28);
    ctx.lineCap = 'square';
    ctx.beginPath();
    ctx.moveTo(-size * 0.45, -size * 0.55);
    ctx.lineTo(size * 0.35, 0);
    ctx.lineTo(-size * 0.45, size * 0.55);
    ctx.stroke();
    ctx.restore();
  },

  drawChevron(cx, cy, dir, size, col) {
    this.drawChevronAtAngle(cx, cy, (dir - 1) * Math.PI / 2, size, col);
  },

  drawBoldArrow(cx, cy, dir, len, col) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((dir - 1) * Math.PI / 2);
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = Math.max(2, len * 0.24);
    ctx.beginPath();
    ctx.moveTo(-len * 0.65, 0);
    ctx.lineTo(len * 0.35, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(len * 0.85, 0);
    ctx.lineTo(len * 0.15, -len * 0.52);
    ctx.lineTo(len * 0.15, len * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  },

  drawBelt(e, p, w, h, cx, cy, ts, schem, t, drawItems = true) {
    const tier = BUILDINGS[e.type].tier;
    if (schem) {
      ctx.fillStyle = '#1b1c1f';
      ctx.fillRect(p.x, p.y, w, h);
      return;
    }

    const rail = Math.max(2, ts * 0.11);
    const railCol = tier === 3 ? '#d4a24c' : tier === 2 ? '#8ecae6' : '#63666e';
    const chevCol = tier === 3 ? '#f5d796' : tier === 2 ? '#d8f1fc' : '#d8dce0';
    const phase = (t * (1.3 * tier)) % 1;
    const turnFrom = this.getIncomingBeltDir(e);

    if (turnFrom === -1) {
      // Subtle 2.5D ground thickness edge under horizontal belts
      if (e.dir % 2 === 1 && ts >= 14) {
        const lipH = Math.max(2, Math.round(ts * 0.08));
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.fillRect(p.x, p.y + h - 0.5, w, lipH + 1);
        ctx.fillStyle = '#2b2e36';
        ctx.fillRect(p.x, p.y + h - 1, w, lipH);
      }
      // Straight belt (clipped to tile so end chevrons never overhang)
      ctx.save();
      ctx.beginPath();
      ctx.rect(p.x, p.y, w, h);
      ctx.clip();

      ctx.fillStyle = '#1b1c1f';
      ctx.fillRect(p.x, p.y, w, h);

      // Subtle animated tread slats
      ctx.fillStyle = '#27292f';
      const slat = Math.max(1, ts * 0.06);
      for (let k = 0; k < 4; k++) {
        const frac = (phase + k * 0.25) % 1;
        if (e.dir % 2 === 0) {
          const sy = p.y + (e.dir === 2 ? frac : 1 - frac) * h;
          ctx.fillRect(p.x + rail, sy - slat / 2, w - rail * 2, slat);
        } else {
          const sx = p.x + (e.dir === 1 ? frac : 1 - frac) * w;
          ctx.fillRect(sx - slat / 2, p.y + rail, slat, h - rail * 2);
        }
      }

      // Metallic side rails + inner lip
      ctx.fillStyle = railCol;
      if (e.dir % 2 === 0) {
        ctx.fillRect(p.x, p.y, rail, h);
        ctx.fillRect(p.x + w - rail, p.y, rail, h);
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(p.x + rail, p.y, 1, h);
        ctx.fillRect(p.x + w - rail - 1, p.y, 1, h);
      } else {
        ctx.fillRect(p.x, p.y, w, rail);
        ctx.fillRect(p.x, p.y + h - rail, w, rail);
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(p.x, p.y + rail, w, 1);
        ctx.fillRect(p.x, p.y + h - rail - 1, w, 1);
      }

      // Animated chevrons
      for (let k = 0; k < 2; k++) {
        const frac = (phase + k * 0.5) % 1;
        const ox = e.dir === 1 ? frac : e.dir === 3 ? 1 - frac : 0.5;
        const oy = e.dir === 2 ? frac : e.dir === 0 ? 1 - frac : 0.5;
        this.drawChevron(p.x + ox * ts, p.y + oy * ts, e.dir, ts * 0.24, chevCol);
      }
      ctx.restore();
    } else {
      // Smooth 90° curved industrial belt aligned pixel-for-pixel with straight rails
      const pivotX = cx + (DX[turnFrom] + DX[e.dir]) * (ts / 2);
      const pivotY = cy + (DY[turnFrom] + DY[e.dir]) * (ts / 2);
      const { a0, da } = getTurnAngles(turnFrom, e.dir);
      const ccw = da < 0;
      const trackR = ts * 0.5;
      const trackW = Math.max(2, ts - rail * 2);

      // Matching 2.5D curved underside thickness lip (only when outer curve faces south over ground!)
      if (ts >= 14 && pivotY < cy) {
        const lipH = Math.max(2, Math.round(ts * 0.08));
        ctx.save();
        ctx.beginPath();
        ctx.rect(p.x, p.y, w, h + lipH + 1);
        ctx.clip();
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.lineWidth = rail + 1;
        ctx.beginPath();
        ctx.arc(pivotX, pivotY + lipH + 0.5, ts - rail / 2, a0, a0 + da, ccw);
        ctx.stroke();
        ctx.strokeStyle = '#2b2e36';
        ctx.lineWidth = rail;
        ctx.beginPath();
        ctx.arc(pivotX, pivotY + lipH - 0.5, ts - rail / 2, a0, a0 + da, ccw);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.beginPath();
      ctx.rect(p.x, p.y, w, h);
      ctx.clip();

      // Subtle outer drop shadow on ground corner
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.lineWidth = Math.max(2, ts * 0.08);
      ctx.beginPath();
      ctx.arc(pivotX, pivotY, ts + 1, a0, a0 + da, ccw);
      ctx.stroke();

      // Dark rubber curved track
      ctx.strokeStyle = '#1b1c1f';
      ctx.lineWidth = trackW;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.arc(pivotX, pivotY, trackR, a0, a0 + da, ccw);
      ctx.stroke();

      // Animated radial tread slats along the curve
      ctx.strokeStyle = '#27292f';
      ctx.lineWidth = Math.max(1, ts * 0.06);
      for (let k = 0; k < 4; k++) {
        const u = (phase + k * 0.25) % 1;
        const ang = a0 + da * u;
        const cos = Math.cos(ang);
        const sin = Math.sin(ang);
        ctx.beginPath();
        ctx.moveTo(pivotX + cos * (rail + 0.5), pivotY + sin * (rail + 0.5));
        ctx.lineTo(pivotX + cos * (ts - rail - 0.5), pivotY + sin * (ts - rail - 0.5));
        ctx.stroke();
      }

      // Animated chevrons rotating along the curve tangent
      for (let k = 0; k < 2; k++) {
        const u = (phase + k * 0.5) % 1;
        const ang = a0 + da * u;
        const bx = pivotX + Math.cos(ang) * trackR;
        const by = pivotY + Math.sin(ang) * trackR;
        const tangent = ang + (da > 0 ? Math.PI / 2 : -Math.PI / 2);
        this.drawChevronAtAngle(bx, by, tangent, ts * 0.23, chevCol);
      }

      // Outer curved metallic rail + inner shadow lip
      ctx.strokeStyle = railCol;
      ctx.lineWidth = rail;
      ctx.beginPath();
      ctx.arc(pivotX, pivotY, ts - rail / 2, a0, a0 + da, ccw);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(pivotX, pivotY, ts - rail, a0, a0 + da, ccw);
      ctx.stroke();

      // Inner corner metallic rail cap + shadow lip
      ctx.fillStyle = railCol;
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY);
      ctx.arc(pivotX, pivotY, rail, a0, a0 + da, ccw);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(pivotX, pivotY, rail, a0, a0 + da, ccw);
      ctx.stroke();

      ctx.restore();
    }

    if (drawItems) {
      for (const it of e.items) {
        this.drawItemOnBelt(e.x, e.y, e.dir, it.pos, it.item, ts, turnFrom);
      }
    }
  },

  drawEntity(e, ts, schem, t, nightDarkness = 0) {
    const p = Cam.w2s(e.x, e.y);
    const w = e.size * ts;
    const h = e.size * ts;
    const cx = p.x + w / 2;
    const cy = p.y + h / 2;

    if (isBeltType(e.type)) {
      this.drawBelt(e, p, w, h, cx, cy, ts, schem, t);
    } else if (e.type === 'bridge') {
      const bTier = e.bridgeTier || 1;
      const railCol = bTier === 3 ? '#d4a24c' : bTier === 2 ? '#8ecae6' : '#63666e';
      const chevCol = bTier === 3 ? '#f5d796' : bTier === 2 ? '#d8f1fc' : '#d8dce0';
      const rail = Math.max(2, ts * 0.11);
      const portalW = Math.max(3, Math.round(ts * 0.16));

      ctx.save();
      ctx.beginPath();
      ctx.rect(p.x, p.y, w, h);
      ctx.clip();

      // 1. Lower East-West lane: dark tunnel visible only through the side portals
      ctx.fillStyle = '#121316';
      ctx.fillRect(p.x, p.y + rail, w, h - rail * 2);
      if (!schem) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(p.x, p.y, portalW, h);
        ctx.rect(p.x + w - portalW, p.y, portalW, h);
        ctx.clip();
        for (const it of e.lanes.ew.items) this.drawItemOnBelt(e.x, e.y, e.lanes.ew.dir, it.pos, it.item, ts);
        ctx.restore();
      }

      // 2. Upper North-South deck: identical width & rails as a vertical belt (seamless with neighbours)
      const deckX = p.x + portalW;
      const deckW = w - portalW * 2;
      ctx.fillStyle = '#1b1c1f';
      ctx.fillRect(deckX, p.y, deckW, h);
      ctx.fillStyle = railCol;
      ctx.fillRect(deckX, p.y, rail, h);
      ctx.fillRect(deckX + deckW - rail, p.y, rail, h);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(deckX + rail, p.y, 1, h);
      ctx.fillRect(deckX + deckW - rail - 1, p.y, 1, h);

      // Soft shadow cast by the deck edges into the tunnel portals
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.fillRect(deckX - Math.max(1.5, ts * 0.05), p.y + rail, Math.max(1.5, ts * 0.05), h - rail * 2);
      ctx.fillRect(deckX + deckW, p.y + rail, Math.max(1.5, ts * 0.05), h - rail * 2);

      // Portal frames (top & bottom lips of the EW tunnel)
      ctx.fillStyle = railCol;
      ctx.fillRect(p.x, p.y + rail * 0.2, portalW, Math.max(1.5, rail * 0.6));
      ctx.fillRect(p.x + w - portalW, p.y + rail * 0.2, portalW, Math.max(1.5, rail * 0.6));
      ctx.fillRect(p.x, p.y + h - rail * 0.8, portalW, Math.max(1.5, rail * 0.6));
      ctx.fillRect(p.x + w - portalW, p.y + h - rail * 0.8, portalW, Math.max(1.5, rail * 0.6));

      // 3. Direction chevrons: NS on the deck, small EW markers in the portals
      this.drawChevron(cx, p.y + ts * 0.28, e.lanes.ns.dir, ts * 0.2, chevCol);
      this.drawChevron(cx, p.y + ts * 0.72, e.lanes.ns.dir, ts * 0.2, chevCol);
      this.drawChevron(p.x + portalW / 2, cy, e.lanes.ew.dir, Math.max(2.5, portalW * 0.42), railCol);
      this.drawChevron(p.x + w - portalW / 2, cy, e.lanes.ew.dir, Math.max(2.5, portalW * 0.42), railCol);

      // 4. NS items ride on top of the deck
      if (!schem) {
        for (const it of e.lanes.ns.items) this.drawItemOnBelt(e.x, e.y, e.lanes.ns.dir, it.pos, it.item, ts);
      }
      ctx.restore();
    } else if (isSorterType(e.type)) {
      const tier = BUILDINGS[e.type].tier || 1;
      const tierBorder = tier === 3 ? '#d4a24c' : tier === 2 ? '#8ecae6' : '#6e727a';
      if (e.underBelt) {
        // Draw the live underlying belt & items first
        this.drawBelt(
          { x: e.x, y: e.y, type: e.underBelt.type, dir: e.underBelt.dir, items: e.underBelt.items },
          p, w, h, cx, cy, ts, schem, t
        );
        // Sleek overhead gantry frame so belt and items stay clearly visible
        ctx.fillStyle = 'rgba(24, 25, 30, 0.56)';
        ctx.fillRect(cx - ts * 0.28, cy - ts * 0.28, ts * 0.56, ts * 0.56);
        ctx.strokeStyle = State.selectedId === e.id ? '#ffffff' : (tier === 1 ? '#9aa0aa' : tierBorder);
        ctx.lineWidth = State.selectedId === e.id ? 2 : 1.5;
        ctx.strokeRect(p.x + 1.5, p.y + 1.5, w - 3, h - 3);
      } else {
        ctx.fillStyle = '#24252a';
        ctx.fillRect(p.x + 1, p.y + 1, w - 2, h - 2);
        ctx.strokeStyle = State.selectedId === e.id ? '#ffffff' : tierBorder;
        ctx.lineWidth = State.selectedId === e.id ? 2 : 1.5;
        ctx.strokeRect(p.x + 1.5, p.y + 1.5, w - 3, h - 3);

        const intakes = [(e.dir + 2) % 4, (e.dir + 3) % 4, (e.dir + 1) % 4];
        for (const sd of intakes) {
          this.drawChevron(cx + DX[sd] * ts * 0.36, cy + DY[sd] * ts * 0.36, (sd + 2) % 4, ts * 0.15, '#9da1a8');
        }
      }

      const arrowCol = e.filter ? ITEMS[e.filter].hi : (tier === 3 ? '#f5d796' : tier === 2 ? '#c5ecff' : '#ffffff');
      this.drawBoldArrow(cx + DX[e.dir] * ts * 0.08, cy + DY[e.dir] * ts * 0.08, e.dir, ts * 0.28, arrowCol);

      if (e.animT > 0 && e.animItem && ITEMS[e.animItem] && !schem) {
        const prog = 1 - e.animT;
        let gx = cx;
        let gy = cy;
        if (e.animFromDir === -1) {
          // Pulled from underlying belt toward output direction
          gx = cx + DX[e.dir] * ts * 0.46 * prog;
          gy = cy + DY[e.dir] * ts * 0.46 * prog;
        } else if (e.animToSelf) {
          // Pulled from adjacent building onto underlying belt
          const sd = e.animFromDir;
          gx = cx + DX[sd] * ts * 0.46 * (1 - prog);
          gy = cy + DY[sd] * ts * 0.46 * (1 - prog);
        } else {
          const sd = e.animFromDir !== undefined ? e.animFromDir : (e.dir + 2) % 4;
          gx = prog < 0.5
            ? cx + DX[sd] * ts * 0.42 * (1 - prog * 2)
            : cx + DX[e.dir] * ts * 0.42 * ((prog - 0.5) * 2);
          gy = prog < 0.5
            ? cy + DY[sd] * ts * 0.42 * (1 - prog * 2)
            : cy + DY[e.dir] * ts * 0.42 * ((prog - 0.5) * 2);
        }
        const it = ITEMS[e.animItem];
        const sz = Math.max(4, ts * 0.3);
        ctx.fillStyle = it.color;
        ctx.fillRect(gx - sz / 2, gy - sz / 2, sz, sz);
        ctx.fillStyle = it.hi;
        ctx.fillRect(gx - sz / 2 + 1, gy - sz / 2 + 1, sz * 0.45, sz * 0.45);
      }
      if (State.altMode && e.filter && !schem) {
        ctx.fillStyle = ITEMS[e.filter].color;
        ctx.fillRect(p.x + w - ts * 0.34, p.y + 2, ts * 0.3, ts * 0.3);
        ctx.strokeStyle = '#141416';
        ctx.lineWidth = 1;
        ctx.strokeRect(p.x + w - ts * 0.34, p.y + 2, ts * 0.3, ts * 0.3);
      }
    } else {
      const fam = getFamily(e.type);
      const tier = BUILDINGS[e.type].tier || 0;
      const [body, outl, inner] = BUILDING_PALETTE[fam] || ['#3a404c', '#181b21', '#222730'];
      const spec25 = BUILDING_25D[fam] || { h: 0.26, wall: '#252a33', trim: '#15181f', style: 'vent' };
      const elevPx = !schem ? Math.max(0, Math.round(spec25.h * ts)) : 0;

      // 2.5D Grounded front facade & plinth anchored to footprint bottom edge (p.y + h)
      if (!schem && elevPx >= 2) {
        this.drawBuildingFacade25D(e, fam, p.x, p.y, w, h, elevPx, ts, t, nightDarkness, spec25, tier);
      } else {
        // Fallback soft drop shadow in schematic / extreme zoom-out
        ctx.fillStyle = 'rgba(0, 0, 0, 0.46)';
        ctx.fillRect(p.x + 3.5, p.y + 4.5, w - 1, h - 1);
      }

      // Elevate roof & all top-down machinery cleanly by -elevPx in 2.5D
      if (elevPx >= 2) {
        ctx.save();
        ctx.translate(0, -elevPx);
      }

      // Metallic roof chassis base + subtle top bevel & bottom overhang lip
      ctx.fillStyle = body;
      ctx.fillRect(p.x + 1, p.y + 1, w - 2, h - 2);
      if (!schem) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.fillRect(p.x + 2, p.y + 2, w - 4, Math.max(2, ts * 0.1));
        ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
        ctx.fillRect(p.x + 2, p.y + h - Math.max(2, ts * 0.1) - 1, w - 4, Math.max(2, ts * 0.1));
      }

      const tierOutl = tier === 3 ? '#e0ab4f' : tier === 2 ? '#6cc0e8' : outl;
      ctx.strokeStyle = State.selectedId === e.id ? '#ffffff' : tierOutl;
      ctx.lineWidth = State.selectedId === e.id ? 2.5 : (tier >= 2 ? 2 : 1.5);
      ctx.strokeRect(p.x + 1.5, p.y + 1.5, w - 3, h - 3);

      if (!schem) {
        const pad = Math.max(3, ts * 0.17);
        // Recessed interior machinery bay
        ctx.fillStyle = inner;
        ctx.fillRect(p.x + pad, p.y + pad, w - pad * 2, h - pad * 2);
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.lineWidth = 1;
        ctx.strokeRect(p.x + pad + 0.5, p.y + pad + 0.5, w - pad * 2 - 1, h - pad * 2 - 1);

        // Corner industrial bolts on multi-tile machines
        if (e.size >= 2 && fam !== 'solar') {
          const bOff = Math.max(3, ts * 0.11);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
          ctx.fillRect(p.x + bOff, p.y + bOff, 2, 2);
          ctx.fillRect(p.x + w - bOff - 2, p.y + bOff, 2, 2);
          ctx.fillRect(p.x + bOff, p.y + h - bOff - 2, 2, 2);
          ctx.fillRect(p.x + w - bOff - 2, p.y + h - bOff - 2, 2, 2);
        }

        if (fam === 'hub') {
          // 4 Corner Drone Landing Pads
          const padSz = ts * 0.85;
          const padOffsets = [
            [p.x + ts * 0.35, p.y + ts * 0.35],
            [p.x + w - ts * 0.35 - padSz, p.y + ts * 0.35],
            [p.x + ts * 0.35, p.y + h - ts * 0.35 - padSz],
            [p.x + w - ts * 0.35 - padSz, p.y + h - ts * 0.35 - padSz]
          ];
          for (const [px, py] of padOffsets) {
            ctx.fillStyle = '#252b36';
            ctx.fillRect(px, py, padSz, padSz);
            ctx.strokeStyle = 'rgba(124, 210, 245, 0.35)';
            ctx.lineWidth = 1;
            ctx.strokeRect(px + 1, py + 1, padSz - 2, padSz - 2);
          }

          // Pulsing Central Energy Reactor Core
          const pulse = 0.78 + 0.22 * Math.sin(t * 2.8);
          const grad = ctx.createRadialGradient(cx, cy, ts * 0.15, cx, cy, ts * 1.45);
          grad.addColorStop(0, `rgba(185, 240, 255, ${0.42 * pulse})`);
          grad.addColorStop(0.55, `rgba(92, 185, 230, ${0.18 * pulse})`);
          grad.addColorStop(1, 'rgba(92, 185, 230, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(cx, cy, ts * 1.45, 0, Math.PI * 2);
          ctx.fill();

          // Rotating inner reactor ring
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(t * 0.6);
          ctx.strokeStyle = '#7cd2f5';
          ctx.lineWidth = 2;
          ctx.setLineDash([ts * 0.35, ts * 0.18]);
          ctx.beginPath();
          ctx.arc(0, 0, ts * 1.05, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();

          // Armored inner plaque + raised 2.5D command spire beacon
          ctx.fillStyle = 'rgba(20, 24, 32, 0.92)';
          ctx.fillRect(cx - ts * 0.78, cy - ts * 0.42, ts * 1.56, ts * 0.84);
          ctx.strokeStyle = '#9be0ff';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(cx - ts * 0.78, cy - ts * 0.42, ts * 1.56, ts * 0.84);
          // Elevated command spire rising north of plaque
          const spireH = ts * 0.36;
          ctx.fillStyle = '#4c5769';
          ctx.fillRect(cx - ts * 0.14, cy - ts * 0.42 - spireH, ts * 0.28, spireH);
          ctx.fillStyle = '#8ecae6';
          ctx.fillRect(cx - ts * 0.05, cy - ts * 0.42 - spireH - ts * 0.22, ts * 0.1, ts * 0.22);
          ctx.fillStyle = `rgba(175, 240, 255, ${(0.65 + 0.35 * pulse).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(cx, cy - ts * 0.42 - spireH - ts * 0.24, Math.max(2, ts * 0.09), 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#edf6ff';
          ctx.font = `bold ${Math.max(11, Math.floor(ts * 0.48))}px monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('HUB', cx, cy);
        } else if (fam === 'miner') {
          // Recessed circular bore pit
          ctx.fillStyle = '#12151b';
          ctx.beginPath();
          ctx.arc(cx, cy, w * 0.32, 0, Math.PI * 2);
          ctx.fill();

          // Outer toothed drill ring
          const drillCol = State.diamondDrills ? '#85e0f2' : (tier === 3 ? '#e6b355' : tier === 2 ? '#7ecbf2' : '#cfd6e2');
          ctx.save();
          ctx.translate(cx, cy);
          if (e.active) ctx.rotate(t * (3.6 + tier * 1.8));
          ctx.strokeStyle = drillCol;
          ctx.lineWidth = State.diamondDrills ? 2.5 : 2;
          ctx.strokeRect(-ts * 0.34, -ts * 0.34, ts * 0.68, ts * 0.68);
          ctx.rotate(Math.PI / 4);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
          ctx.lineWidth = 1.4;
          ctx.strokeRect(-ts * 0.28, -ts * 0.28, ts * 0.56, ts * 0.56);
          ctx.restore();

          // Counter-rotating central auger core
          ctx.save();
          ctx.translate(cx, cy);
          if (e.active) ctx.rotate(-t * (6 + tier * 2));
          ctx.fillStyle = e.active ? drillCol : '#6c7482';
          ctx.beginPath();
          ctx.arc(0, 0, ts * 0.16, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#14171d';
          ctx.fillRect(-ts * 0.12, -1, ts * 0.24, 2);
          ctx.restore();
        } else if (fam === 'pump') {
          // Detect liquid type underneath for fluid color accents
          let isOil = false;
          for (let dy = 0; dy < 2 && !isOil; dy++) {
            for (let dx = 0; dx < 2 && !isOil; dx++) {
              if (State.ores.get(keyXY(e.x + dx, e.y + dy))?.type === 'oil') isOil = true;
            }
          }
          const fluidCol = isOil ? '#a47ad6' : '#58bce8';
          const fluidHi = isOil ? '#d7b8ff' : '#c2efff';

          // Horizontal twin pressure pipes across chassis
          ctx.fillStyle = '#5d6c7a';
          ctx.fillRect(p.x + pad, cy - ts * 0.16, w - pad * 2, ts * 0.32);
          ctx.fillStyle = '#8fa4b8';
          ctx.fillRect(p.x + pad, cy - ts * 0.12, w - pad * 2, Math.max(2, ts * 0.08));
          // Vertical intake manifold
          ctx.fillStyle = '#5d6c7a';
          ctx.fillRect(cx - ts * 0.14, p.y + pad, ts * 0.28, h - pad * 2);

          // Central cylindrical turbine sump
          ctx.fillStyle = '#0f1c26';
          ctx.beginPath();
          ctx.arc(cx, cy, w * 0.31, 0, Math.PI * 2);
          ctx.fill();

          // Fluid glow pulse when pumping
          if (e.active) {
            const pWave = 0.55 + 0.45 * Math.sin(t * 4.5 + e.id);
            ctx.fillStyle = isOil
              ? `rgba(164, 122, 214, ${(0.24 * pWave).toFixed(2)})`
              : `rgba(88, 188, 232, ${(0.28 * pWave).toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(cx, cy, w * 0.28, 0, Math.PI * 2);
            ctx.fill();
          }

          // Rotating 4-blade hydraulic impeller
          ctx.save();
          ctx.translate(cx, cy);
          if (e.active) ctx.rotate(t * (4.2 + tier * 1.6));
          ctx.strokeStyle = e.active ? fluidHi : '#6f8191';
          ctx.lineWidth = Math.max(1.8, ts * 0.09);
          for (let i = 0; i < 4; i++) {
            const a = (i * Math.PI) / 2;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(a) * ts * 0.42, Math.sin(a) * ts * 0.42);
            ctx.stroke();
          }
          ctx.restore();

          // Outer pressurized housing ring + fluid core cap
          ctx.strokeStyle = e.active ? fluidCol : '#4a5a68';
          ctx.lineWidth = Math.max(1.5, ts * 0.07);
          ctx.beginPath();
          ctx.arc(cx, cy, w * 0.31, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = e.active ? fluidCol : '#5a6a78';
          ctx.beginPath();
          ctx.arc(cx, cy, ts * 0.14, 0, Math.PI * 2);
          ctx.fill();
        } else if (fam === 'furnace') {
          // Side heavy chimney vents
          ctx.fillStyle = '#2d292d';
          ctx.fillRect(p.x + pad + 2, cy - ts * 0.32, ts * 0.18, ts * 0.64);
          ctx.fillRect(p.x + w - pad - ts * 0.18 - 2, cy - ts * 0.32, ts * 0.18, ts * 0.64);

          // Crucible bowl
          ctx.fillStyle = '#171417';
          ctx.beginPath();
          ctx.arc(cx, cy, w * 0.28, 0, Math.PI * 2);
          ctx.fill();

          if (e.active) {
            const glow = 0.84 + 0.16 * Math.sin(t * 7 + e.id);
            const grad = ctx.createRadialGradient(cx, cy, w * 0.04, cx, cy, w * 0.34);
            grad.addColorStop(0, '#fff5cc');
            grad.addColorStop(0.45, tier === 3 ? '#ffb84d' : tier === 2 ? '#f59f42' : '#e88238');
            grad.addColorStop(1, 'rgba(201, 70, 32, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(cx, cy, w * 0.34 * glow, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = '#48434a';
            ctx.beginPath();
            ctx.arc(cx, cy, w * 0.18, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (fam === 'assembler') {
          // Precision worktable grid
          ctx.strokeStyle = 'rgba(130, 175, 205, 0.16)';
          ctx.lineWidth = 1;
          for (let g = 1; g <= 2; g++) {
            const gx = p.x + pad + ((w - pad * 2) * g) / 3;
            const gy = p.y + pad + ((h - pad * 2) * g) / 3;
            ctx.beginPath();
            ctx.moveTo(gx, p.y + pad); ctx.lineTo(gx, p.y + h - pad);
            ctx.moveTo(p.x + pad, gy); ctx.lineTo(p.x + w - pad, gy);
            ctx.stroke();
          }

          // Animated dual mechanical gantry arms
          const swing = e.active ? Math.sin(t * (4.5 + tier * 1.6) + e.id) * ts * 0.32 : 0;
          const armCol = tier === 3 ? '#e6b355' : tier === 2 ? '#7ecbf2' : '#aeb8c6';
          ctx.fillStyle = '#2d3540';
          ctx.fillRect(p.x + pad, cy + swing - ts * 0.1, w - pad * 2, ts * 0.2);
          ctx.fillStyle = armCol;
          ctx.fillRect(cx - swing * 0.85 - ts * 0.16, cy + swing - ts * 0.16, ts * 0.32, ts * 0.32);

          // Glowing fabrication spark at center when active
          if (e.active) {
            const sp = 0.6 + 0.4 * Math.sin(t * 14 + e.id);
            ctx.fillStyle = `rgba(145, 232, 255, ${sp})`;
            ctx.beginPath();
            ctx.arc(cx - swing * 0.85, cy + swing, ts * 0.14, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (fam === 'chemplant') {
          // Determine reagent liquid color from active recipe output
          const rec = RECIPES[e.recipeId];
          const outKey = rec ? Object.keys(rec.out)[0] : null;
          const outIt = outKey ? ITEMS[outKey] : null;
          const liqCol = outIt ? outIt.color : '#58c9b5';
          const liqHi = outIt ? outIt.hi : '#b8fff2';

          // Overhead brushed-steel manifold pipes connecting twin glass vats
          ctx.fillStyle = '#6c8088';
          ctx.fillRect(p.x + pad + ts * 0.3, cy - ts * 0.09, w - pad * 2 - ts * 0.6, ts * 0.18);
          ctx.fillStyle = '#a2bcc7';
          ctx.fillRect(p.x + pad + ts * 0.3, cy - ts * 0.06, w - pad * 2 - ts * 0.6, Math.max(1.5, ts * 0.05));

          // Twin cylindrical glass reaction vats (left & right)
          const vatR = ts * 0.46;
          const vats = [cx - ts * 0.62, cx + ts * 0.62];
          for (let vi = 0; vi < 2; vi++) {
            const vx = vats[vi];
            ctx.fillStyle = '#0e191a';
            ctx.beginPath(); ctx.arc(vx, cy, vatR, 0, Math.PI * 2); ctx.fill();

            // Liquid reagent fill + swirling agitation ring when active
            const swirl = e.active ? (0.82 + 0.16 * Math.sin(t * (3.6 + tier) + vi * 2.4 + e.id)) : 0.48;
            ctx.fillStyle = liqCol;
            ctx.globalAlpha = e.active ? 0.88 : 0.42;
            ctx.beginPath(); ctx.arc(vx, cy, vatR * 0.78 * swirl, 0, Math.PI * 2); ctx.fill();
            ctx.globalAlpha = 1;

            if (e.active) {
              ctx.save();
              ctx.translate(vx, cy);
              ctx.rotate(t * (vi === 0 ? 2.6 : -2.6) + e.id);
              ctx.strokeStyle = liqHi;
              ctx.lineWidth = Math.max(1.4, ts * 0.06);
              ctx.beginPath();
              ctx.arc(0, 0, vatR * 0.48, 0, Math.PI * 1.15);
              ctx.stroke();
              ctx.restore();
            }

            // Glass vessel rim & specular highlight
            ctx.strokeStyle = '#9bb8c2';
            ctx.lineWidth = Math.max(1.4, ts * 0.06);
            ctx.beginPath(); ctx.arc(vx, cy, vatR, 0, Math.PI * 2); ctx.stroke();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
            ctx.lineWidth = Math.max(1, ts * 0.045);
            ctx.beginPath(); ctx.arc(vx, cy, vatR * 0.82, Math.PI * 1.1, Math.PI * 1.55); ctx.stroke();
          }

          // Central reaction pressure indicator core
          ctx.fillStyle = '#182426';
          ctx.beginPath(); ctx.arc(cx, cy, ts * 0.22, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = e.active ? liqHi : '#55686b';
          ctx.beginPath(); ctx.arc(cx, cy, ts * 0.11, 0, Math.PI * 2); ctx.fill();
        } else if (fam === 'pylon') {
          // Diagonal steel lattice base
          ctx.strokeStyle = '#6c7485';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(p.x + pad, p.y + pad); ctx.lineTo(p.x + w - pad, p.y + h - pad);
          ctx.moveTo(p.x + w - pad, p.y + pad); ctx.lineTo(p.x + pad, p.y + h - pad);
          ctx.stroke();

          // Tall 2.5D vertical lattice steel mast rising above roof
          const mastH = ts * 0.62;
          const tipY = cy - mastH;
          ctx.fillStyle = '#3c4352';
          ctx.beginPath();
          ctx.moveTo(cx - ts * 0.16, cy + ts * 0.08);
          ctx.lineTo(cx - ts * 0.06, tipY);
          ctx.lineTo(cx + ts * 0.06, tipY);
          ctx.lineTo(cx + ts * 0.16, cy + ts * 0.08);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#8b97a8';
          ctx.lineWidth = 1.1;
          ctx.stroke();
          // Cross-arm insulator bar near tip
          ctx.fillStyle = '#a4b0c2';
          ctx.fillRect(cx - ts * 0.22, tipY + ts * 0.1, ts * 0.44, Math.max(1.5, ts * 0.06));

          if (e.powered) {
            const pCol = State.neonGrid ? '121, 212, 245' : '232, 180, 78';
            const grad = ctx.createRadialGradient(cx, tipY, 1, cx, tipY, ts * 0.34);
            grad.addColorStop(0, State.neonGrid ? '#eefcff' : '#fff5c4');
            grad.addColorStop(0.5, `rgba(${pCol}, 0.88)`);
            grad.addColorStop(1, `rgba(${pCol}, 0)`);
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(cx, tipY, ts * 0.34, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = '#5a606e';
            ctx.beginPath();
            ctx.arc(cx, tipY, ts * 0.12, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (fam === 'coalgen') {
          // Glowing combustion firebox strip at bottom
          ctx.fillStyle = e.active ? '#e88238' : '#3a373f';
          ctx.fillRect(p.x + pad + 4, p.y + h - pad - ts * 0.28, w - pad * 2 - 8, ts * 0.18);

          // Recessed turbine housing
          ctx.fillStyle = '#15151a';
          ctx.beginPath();
          ctx.arc(cx, cy - ts * 0.08, ts * 0.72, 0, Math.PI * 2);
          ctx.fill();

          // 4-blade brass turbine rotor
          ctx.save();
          ctx.translate(cx, cy - ts * 0.08);
          if (e.active) ctx.rotate(t * 5.2);
          ctx.strokeStyle = e.active ? '#e6b355' : '#6c707d';
          ctx.lineWidth = Math.max(2.5, ts * 0.14);
          ctx.beginPath();
          ctx.moveTo(-ts * 0.56, 0); ctx.lineTo(ts * 0.56, 0);
          ctx.moveTo(0, -ts * 0.56); ctx.lineTo(0, ts * 0.56);
          ctx.stroke();
          ctx.fillStyle = e.active ? '#fff0b8' : '#8a8e99';
          ctx.beginPath();
          ctx.arc(0, 0, ts * 0.18, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (fam === 'wind') {
          const dayState = getPlanetDayState();
          // Concrete octagonal pad
          ctx.fillStyle = '#252c36';
          ctx.beginPath();
          ctx.arc(cx, cy, ts * 0.68, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#536478';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          // Subtle rotating ground shadow of blades (monotonically integrated phase — never jumps or reverses!)
          const rotAng = (this._windPhase || 0) + e.id * 1.1;
          ctx.save();
          ctx.translate(cx + ts * 0.18, cy + ts * 0.18);
          ctx.rotate(rotAng);
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
          ctx.lineWidth = Math.max(2.2, ts * 0.10);
          ctx.lineCap = 'round';
          for (let i = 0; i < 3; i++) {
            const a = (i * Math.PI * 2) / 3;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(a) * ts * 0.78, Math.sin(a) * ts * 0.78);
            ctx.stroke();
          }
          ctx.restore();

          // Tall 2.5D tapered white-steel turbine tower mast rising high above pedestal!
          const mastH = ts * 0.88;
          const hubY = cy - mastH;
          ctx.fillStyle = '#9aaec2';
          ctx.beginPath();
          ctx.moveTo(cx - ts * 0.20, cy + ts * 0.06);
          ctx.lineTo(cx - ts * 0.08, hubY);
          ctx.lineTo(cx + ts * 0.08, hubY);
          ctx.lineTo(cx + ts * 0.20, cy + ts * 0.06);
          ctx.closePath();
          ctx.fill();
          // Bright sunlit left edge of mast
          ctx.fillStyle = '#dce8f5';
          ctx.beginPath();
          ctx.moveTo(cx - ts * 0.19, cy + ts * 0.05);
          ctx.lineTo(cx - ts * 0.08, hubY);
          ctx.lineTo(cx - ts * 0.01, hubY);
          ctx.lineTo(cx - ts * 0.06, cy + ts * 0.05);
          ctx.closePath();
          ctx.fill();

          // 3 crisp aerodynamic spinning blades mounted high at hubY!
          ctx.save();
          ctx.translate(cx, hubY);
          ctx.rotate(rotAng);
          for (let i = 0; i < 3; i++) {
            ctx.save();
            ctx.rotate((i * Math.PI * 2) / 3);
            ctx.fillStyle = '#e4effa';
            ctx.beginPath();
            ctx.moveTo(0, -ts * 0.05);
            ctx.lineTo(ts * 0.88, -ts * 0.02);
            ctx.lineTo(ts * 0.84, ts * 0.06);
            ctx.lineTo(0, ts * 0.08);
            ctx.closePath();
            ctx.fill();
            // Cyan blade tip accent
            ctx.fillStyle = '#6ecff5';
            ctx.fillRect(ts * 0.70, -ts * 0.02, ts * 0.14, ts * 0.06);
            ctx.restore();
          }
          // Glowing nacelle hub
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(0, 0, ts * 0.14, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = dayState.windMult >= 1.2 ? '#6be09a' : dayState.windMult < 0.65 ? '#e0ab4f' : '#7cd2f5';
          ctx.beginPath();
          ctx.arc(0, 0, ts * 0.07, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (fam === 'solar') {
          const dayState = getPlanetDayState();
          const sunLit = dayState.solarFactor;
          // Deep sapphire photovoltaic cells (dimmed at night, gleaming at noon)
          ctx.fillStyle = sunLit <= 0.05
            ? '#132033'
            : (State.solarBonusMult || 1) > 1 ? '#1e4a78' : '#1b3b61';
          ctx.fillRect(p.x + pad, p.y + pad, w - pad * 2, h - pad * 2);

          // Crisp silver cell grid
          ctx.strokeStyle = sunLit <= 0.05
            ? '#324863'
            : (State.solarBonusMult || 1) > 1 ? '#9fe0ff' : '#6ca3cf';
          ctx.lineWidth = 1;
          const cells = 3;
          for (let i = 1; i < cells; i++) {
            const gx = p.x + pad + ((w - pad * 2) * i) / cells;
            const gy = p.y + pad + ((h - pad * 2) * i) / cells;
            ctx.beginPath();
            ctx.moveTo(gx, p.y + pad); ctx.lineTo(gx, p.y + h - pad);
            ctx.moveTo(p.x + pad, gy); ctx.lineTo(p.x + w - pad, gy);
            ctx.stroke();
          }

          // Diagonal specular glass glint scaled by sunlight
          if (sunLit > 0.05) {
            ctx.fillStyle = `rgba(255, 255, 255, ${(0.04 + sunLit * 0.16).toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(p.x + pad, p.y + pad);
            ctx.lineTo(p.x + pad + (w - pad * 2) * 0.55, p.y + pad);
            ctx.lineTo(p.x + pad, p.y + pad + (h - pad * 2) * 0.55);
            ctx.closePath();
            ctx.fill();
          }
        } else if (fam === 'splitter') {
          // 1x1 Configurable 4-port Splitter: green inward arrows (IN), cyan outward arrows (OUT), dark caps (OFF)
          const ports = getSplitterPorts(e);
          ctx.fillStyle = '#151922';
          ctx.fillRect(p.x + pad, p.y + pad, w - pad * 2, h - pad * 2);
          for (let d = 0; d < 4; d++) {
            const mode = ports[d];
            const px = cx + DX[d] * ts * 0.29;
            const py = cy + DY[d] * ts * 0.29;
            if (mode === 'in') {
              this.drawChevron(px, py, (d + 2) % 4, ts * 0.22, '#6be09a');
            } else if (mode === 'out') {
              const isFilt = Boolean(e.filter && e.splitFilterDir === d);
              const col = isFilt ? (ITEMS[e.filter]?.hi || '#f5d08a') : '#7ecbf2';
              this.drawChevron(px, py, d, ts * 0.22, col);
            } else {
              // Closed port cap
              ctx.fillStyle = '#2d3340';
              ctx.fillRect(px - ts * 0.08, py - ts * 0.08, ts * 0.16, ts * 0.16);
            }
          }
          // Center hub dot
          ctx.fillStyle = e.active ? '#6be09a' : '#8da0ba';
          ctx.beginPath(); ctx.arc(cx, cy, ts * 0.12, 0, Math.PI * 2); ctx.fill();

          if (State.altMode && e.filter && ITEMS[e.filter]) {
            const it = ITEMS[e.filter];
            const bSz = Math.max(7, ts * 0.28);
            ctx.fillStyle = it.color;
            ctx.fillRect(cx - bSz / 2, cy - bSz / 2, bSz, bSz);
            ctx.strokeStyle = '#111318';
            ctx.lineWidth = 1;
            ctx.strokeRect(cx - bSz / 2, cy - bSz / 2, bSz, bSz);
          }
        } else if (fam === 'accumulator') {
          // Industrial Battery Bank with live glowing segmented charge gauge
          const maxMJ = BUILDINGS.accumulator?.maxMJ || 120;
          const pct = Math.max(0, Math.min(1, (e.chargeMJ || 0) / maxMJ));
          const rate = e.chargeRateMW || 0;
          const cellCol = rate < -0.02 ? '#e6b355' : rate > 0.02 ? '#6be09a' : '#6ecff5';

          ctx.fillStyle = '#13191d';
          ctx.fillRect(p.x + pad + 2, p.y + pad + 2, w - pad * 2 - 4, h - pad * 2 - 4);
          // 4 glowing charge bars stacked vertically
          const bars = 4;
          const innerW = w - pad * 2 - 12;
          const innerH = h - pad * 2 - 12;
          const barH = (innerH - (bars - 1) * 3) / bars;
          for (let i = 0; i < bars; i++) {
            const threshold = (i + 0.15) / bars;
            const by = p.y + h - pad - 6 - (i + 1) * barH - i * 3;
            ctx.fillStyle = '#1f2830';
            ctx.fillRect(p.x + pad + 6, by, innerW, barH);
            if (pct >= threshold) {
              const segFill = Math.min(1, (pct - i / bars) * bars);
              ctx.fillStyle = cellCol;
              ctx.fillRect(p.x + pad + 6, by, innerW * segFill, barH);
            }
          }
          // Charge % label when zoomed in
          if (ts >= 28) {
            ctx.fillStyle = '#eef4fa';
            ctx.font = `bold ${Math.max(9, Math.floor(ts * 0.28))}px monospace`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`${Math.round(pct * 100)}%`, cx, cy);
          }
        } else if (fam === 'geothermal') {
          // Magma-heated steam exchanger core + rising heat rings
          const pulse = 0.78 + 0.22 * Math.sin(t * 3.6 + e.id);
          const grad = ctx.createRadialGradient(cx, cy, ts * 0.1, cx, cy, ts * 0.95);
          grad.addColorStop(0, `rgba(255, 232, 160, ${0.85 * pulse})`);
          grad.addColorStop(0.45, `rgba(240, 118, 52, ${0.65 * pulse})`);
          grad.addColorStop(1, 'rgba(180, 46, 26, 0.08)');
          ctx.fillStyle = grad;
          ctx.beginPath(); ctx.arc(cx, cy, ts * 0.95, 0, Math.PI * 2); ctx.fill();

          ctx.strokeStyle = '#9aa0ad';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(cx, cy, ts * 0.62, 0, Math.PI * 2); ctx.stroke();

          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(t * 2.2);
          ctx.strokeStyle = '#f5b878';
          ctx.lineWidth = Math.max(2, ts * 0.1);
          for (let i = 0; i < 3; i++) {
            const a = (i * Math.PI * 2) / 3;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * ts * 0.18, Math.sin(a) * ts * 0.18);
            ctx.lineTo(Math.cos(a) * ts * 0.56, Math.sin(a) * ts * 0.56);
            ctx.stroke();
          }
          ctx.restore();
        } else if (fam === 'nuclear') {
          // Cherenkov emerald-cyan fission reactor core + dual counter-rotating containment rings
          const active = e.active;
          const pulse = active ? (0.80 + 0.20 * Math.sin(t * 5.0 + e.id)) : 0.22;
          const grad = ctx.createRadialGradient(cx, cy, ts * 0.08, cx, cy, ts * 1.05);
          grad.addColorStop(0, `rgba(225, 255, 244, ${0.9 * pulse})`);
          grad.addColorStop(0.4, `rgba(88, 240, 165, ${0.68 * pulse})`);
          grad.addColorStop(1, 'rgba(30, 160, 130, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath(); ctx.arc(cx, cy, ts * 1.05, 0, Math.PI * 2); ctx.fill();

          for (const [rad, dirMul, col] of [[0.78, 1.3, '#64f2a8'], [0.52, -2.0, '#7cd2f5']]) {
            ctx.save();
            ctx.translate(cx, cy);
            if (active) ctx.rotate(t * dirMul);
            ctx.strokeStyle = active ? col : '#4d5c58';
            ctx.lineWidth = 2;
            ctx.setLineDash([ts * 0.24, ts * 0.16]);
            ctx.beginPath(); ctx.arc(0, 0, ts * rad, 0, Math.PI * 2); ctx.stroke();
            ctx.restore();
          }

          ctx.fillStyle = active ? '#e6fff4' : '#586662';
          ctx.beginPath(); ctx.arc(cx, cy, ts * 0.22, 0, Math.PI * 2); ctx.fill();
        } else if (fam === 'radiator') {
          // 5 brushed aluminum cooling fins + central copper heatpipe
          const finCount = 5;
          const innerW = w - pad * 2 - 4;
          const step = innerW / finCount;
          for (let i = 0; i < finCount; i++) {
            const fx = p.x + pad + 2 + i * step + step * 0.15;
            ctx.fillStyle = '#9aaec2';
            ctx.fillRect(fx, p.y + pad + 2, Math.max(2, step * 0.55), h - pad * 2 - 4);
            ctx.fillStyle = '#d4e4f2';
            ctx.fillRect(fx, p.y + pad + 2, Math.max(1, step * 0.2), h - pad * 2 - 4);
          }
          ctx.fillStyle = '#cc7d52';
          ctx.fillRect(p.x + pad, cy - ts * 0.08, w - pad * 2, ts * 0.16);
        } else if (fam === 'dyson_receiver') {
          // Parabolic Dyson ray-receiver dish + pulsing golden photon beam core
          const active = e.active && (e.dysonRecvMW || 0) > 0.01;
          const pulse = active ? (0.78 + 0.22 * Math.sin(t * 4.5 + e.id)) : 0.2;
          const grad = ctx.createRadialGradient(cx, cy, ts * 0.08, cx, cy, ts * 1.08);
          grad.addColorStop(0, `rgba(255, 246, 205, ${0.92 * pulse})`);
          grad.addColorStop(0.42, `rgba(245, 201, 107, ${0.65 * pulse})`);
          grad.addColorStop(1, 'rgba(217, 148, 46, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath(); ctx.arc(cx, cy, ts * 1.08, 0, Math.PI * 2); ctx.fill();

          // Concentric collector rings
          ctx.strokeStyle = active ? '#f5c96b' : '#73654d';
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(cx, cy, ts * 0.88, 0, Math.PI * 2); ctx.stroke();

          ctx.save();
          ctx.translate(cx, cy);
          if (active) ctx.rotate(t * 0.75);
          ctx.strokeStyle = active ? '#fae19b' : '#574d3d';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([ts * 0.28, ts * 0.14]);
          ctx.beginPath(); ctx.arc(0, 0, ts * 0.58, 0, Math.PI * 2); ctx.stroke();
          ctx.restore();

          // Central photon spire
          ctx.fillStyle = active ? '#fff8d6' : '#3a3328';
          ctx.beginPath(); ctx.arc(cx, cy, ts * 0.24, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = active ? '#f5c96b' : '#635846';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        } else if (fam === 'beacon') {
          // Overclock Beacon tower: glowing amplification emitter + pulsing energy rings
          const active = Boolean(e.powered && !e.paused && Array.isArray(e.modules) && e.modules.length > 0);
          const pulse = active ? (0.75 + 0.25 * Math.sin(t * 5 + e.id)) : 0.25;
          if (State.selectedId === e.id || State.tool === 'beacon') {
            const radPx = (BUILDINGS.beacon?.beaconR || 5.5) * ts;
            ctx.save();
            ctx.fillStyle = 'rgba(124, 210, 245, 0.08)';
            ctx.strokeStyle = 'rgba(124, 210, 245, 0.65)';
            ctx.lineWidth = 1.6;
            ctx.setLineDash([6, 4]);
            ctx.beginPath(); ctx.arc(cx, cy, radPx, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.restore();
          }
          ctx.strokeStyle = active ? '#7cd2f5' : '#4a5a6e';
          ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.arc(cx, cy, ts * 0.62, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = active ? `rgba(124, 210, 245, ${0.85 * pulse})` : '#2c394a';
          ctx.beginPath(); ctx.arc(cx, cy, ts * 0.30, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = active ? '#e6f8ff' : '#58697d';
          ctx.beginPath(); ctx.arc(cx, cy, ts * 0.13, 0, Math.PI * 2); ctx.fill();
        } else if (fam === 'wall') {
          // Armored defensive wall top plating (MK1 steel / MK2 golden-alloy reinforced)
          const isMk2 = e.type === 'wall2';
          ctx.fillStyle = isMk2 ? '#594a3d' : '#4e5868';
          ctx.fillRect(p.x + 3, p.y + 3, w - 6, h - 6);
          ctx.strokeStyle = isMk2 ? '#f0a943' : '#9aa7bc';
          ctx.lineWidth = isMk2 ? 1.6 : 1.2;
          ctx.strokeRect(p.x + 3.5, p.y + 3.5, w - 7, h - 7);
        } else if (fam === 'turret_cryo') {
          const defT = BUILDINGS.turret_cryo;
          if (State.selectedId === e.id || State.tool === 'turret_cryo') {
            ctx.save();
            ctx.fillStyle = 'rgba(124, 232, 255, 0.07)';
            ctx.strokeStyle = 'rgba(124, 232, 255, 0.55)';
            ctx.lineWidth = 1.4;
            ctx.setLineDash([6, 4]);
            ctx.beginPath(); ctx.arc(cx, cy, (defT?.range || 9.5) * ts, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.restore();
          }
          ctx.strokeStyle = '#7ce8ff';
          ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.arc(cx, cy, ts * 0.58, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = e.powered ? '#a8f2ff' : '#3a5566';
          ctx.beginPath(); ctx.arc(cx, cy, ts * 0.28, 0, Math.PI * 2); ctx.fill();
        } else if (fam === 'shield_gen') {
          const defS = BUILDINGS.shield_gen;
          const active = e.powered && !e.paused && (e.shieldHp || 0) > 10;
          if (active || State.selectedId === e.id || State.tool === 'shield_gen') {
            const radPx = (defS?.shieldR || 11) * ts;
            ctx.save();
            ctx.fillStyle = e.shieldHitFlash > 0 ? 'rgba(124, 232, 255, 0.16)' : 'rgba(94, 201, 242, 0.05)';
            ctx.strokeStyle = active ? 'rgba(94, 201, 242, 0.45)' : 'rgba(94, 201, 242, 0.25)';
            ctx.lineWidth = e.shieldHitFlash > 0 ? 2.5 : 1.4;
            ctx.beginPath(); ctx.arc(cx, cy, radPx, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.restore();
          }
          ctx.fillStyle = active ? '#7cd2f5' : '#314459';
          ctx.beginPath(); ctx.arc(cx, cy, ts * 0.45, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#e6f9ff';
          ctx.beginPath(); ctx.arc(cx, cy, ts * 0.18, 0, Math.PI * 2); ctx.fill();
        } else if (fam === 'combat_hangar') {
          ctx.fillStyle = '#121922';
          ctx.fillRect(p.x + 5, p.y + 6, w - 10, h - 12);
          ctx.strokeStyle = e.powered ? '#6be09a' : '#4a5a68';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(p.x + 5.5, p.y + 6.5, w - 11, h - 13);
          ctx.fillStyle = '#7cd2f5';
          ctx.beginPath(); ctx.moveTo(cx, cy - ts * 0.42); ctx.lineTo(cx + ts * 0.36, cy + ts * 0.34); ctx.lineTo(cx, cy + ts * 0.15); ctx.lineTo(cx - ts * 0.36, cy + ts * 0.34); ctx.closePath(); ctx.fill();
        } else if (fam === 'turret_gun' || fam === 'turret_laser' || fam === 'turret_plasma') {
          const isLaser = fam === 'turret_laser';
          const isPlasma = fam === 'turret_plasma';
          const col = isPlasma ? '#ff6b9d' : isLaser ? '#66e6ff' : '#e0a34a';
          const defT = BUILDINGS[e.type];
          if (State.selectedId === e.id || State.tool === e.type) {
            const radPx = (defT?.range || 9) * ts;
            ctx.save();
            ctx.fillStyle = isPlasma ? 'rgba(255, 107, 157, 0.06)' : isLaser ? 'rgba(102, 230, 255, 0.06)' : 'rgba(224, 163, 74, 0.06)';
            ctx.strokeStyle = col;
            ctx.lineWidth = 1.4;
            ctx.setLineDash([6, 4]);
            ctx.beginPath(); ctx.arc(cx, cy, radPx, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.restore();
          }
          ctx.fillStyle = '#1b1f29';
          ctx.beginPath(); ctx.arc(cx, cy, ts * 0.56, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.6;
          ctx.stroke();
          // Rotating barrel / emitter
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(e.turretAngle || -Math.PI / 2);
          if (isPlasma) {
            ctx.fillStyle = '#ff9c47';
            ctx.fillRect(0, -ts * 0.17, ts * 0.68, ts * 0.34);
            ctx.fillStyle = '#ffe6b8';
            ctx.beginPath(); ctx.arc(ts * 0.64, 0, ts * 0.14, 0, Math.PI * 2); ctx.fill();
          } else if (isLaser) {
            ctx.fillStyle = e.firingTimer > 0 ? '#ff66c4' : '#66e6ff';
            ctx.fillRect(0, -ts * 0.12, ts * 0.68, ts * 0.24);
          } else {
            ctx.fillStyle = '#d4dce6';
            ctx.fillRect(0, -ts * 0.18, ts * 0.64, ts * 0.11);
            ctx.fillRect(0, ts * 0.07, ts * 0.64, ts * 0.11);
          }
          ctx.restore();
          ctx.fillStyle = col;
          ctx.beginPath(); ctx.arc(cx, cy, ts * 0.22, 0, Math.PI * 2); ctx.fill();
        } else if (fam === 'silo') {
          // Armored tank dome + segmented glowing fill gauge
          ctx.strokeStyle = '#6c7687';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(p.x + pad + 3, p.y + pad + 3, w - pad * 2 - 6, h - pad * 2 - 12);

          const fill = Math.min(1, Sim.countInv(e.inv) / Sim.getSiloCap());
          ctx.fillStyle = '#14171d';
          ctx.fillRect(p.x + pad + 3, p.y + h - pad - 8, w - pad * 2 - 6, 6);
          ctx.fillStyle = fill > 0.85 ? '#e0ab4f' : '#7ecbf2';
          ctx.fillRect(p.x + pad + 4, p.y + h - pad - 7, (w - pad * 2 - 8) * fill, 4);

          // Cargo Drone Offer / Request badge (supports dual Offer + Request & multi-item)
          const sOff = Array.isArray(e.siloOfferItems) ? e.siloOfferItems : (e.siloMode === 'offer' && e.siloItem ? [e.siloItem] : []);
          const sReq = Array.isArray(e.siloRequestItems) ? e.siloRequestItems : (e.siloMode === 'request' && e.siloItem ? [e.siloItem] : []);
          if (sOff.length > 0 || sReq.length > 0) {
            const isBoth = sOff.length > 0 && sReq.length > 0;
            const isReq = sReq.length > 0 && !isBoth;
            const badgeCol = isBoth ? '#f2cf8d' : (isReq ? '#6be09a' : '#7cd2f5');
            const lbl = isBoth
              ? `⇄ ${sOff.length}/${sReq.length}`
              : (isReq
                ? (sReq.length === 1 && ITEMS[sReq[0]] ? `DEM ${ITEMS[sReq[0]].sym}` : `DEM ×${sReq.length}`)
                : (sOff.length === 1 && ITEMS[sOff[0]] ? `OFF ${ITEMS[sOff[0]].sym}` : `OFF ×${sOff.length}`));
            ctx.font = `bold ${Math.max(8, Math.floor(ts * 0.22))}px monospace`;
            const bw = Math.max(ts * 1.04, ctx.measureText(lbl).width + 8);
            const bh = Math.max(11, ts * 0.34);
            ctx.fillStyle = 'rgba(14, 16, 22, 0.9)';
            ctx.fillRect(cx - bw / 2, p.y + pad + 4, bw, bh);
            ctx.strokeStyle = badgeCol;
            ctx.lineWidth = 1;
            ctx.strokeRect(cx - bw / 2 + 0.5, p.y + pad + 4.5, bw - 1, bh - 1);
            ctx.fillStyle = badgeCol;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(lbl, cx, p.y + pad + 4 + bh / 2);
          }
        } else if (fam === 'orbital_hub') {
          // Interplanetary Orbital Relay dish + pulsing transmit/receive rings (supports dual Send + Recv!)
          const oSend = Array.isArray(e.orbitalSendItems) ? e.orbitalSendItems : (e.orbitalMode !== 'recv' && e.orbitalItem ? [e.orbitalItem] : []);
          const oRecv = Array.isArray(e.orbitalRecvItems) ? e.orbitalRecvItems : (e.orbitalMode === 'recv' && e.orbitalItem ? [e.orbitalItem] : []);
          const isBoth = oSend.length > 0 && oRecv.length > 0;
          const isRecv = oRecv.length > 0 && !isBoth;
          const ringCol = isBoth ? '#f2cf8d' : (isRecv ? '#6be09a' : '#7cd2f5');
          const glowCol = isBoth ? '242, 207, 141' : (isRecv ? '107, 224, 154' : '124, 210, 245');
          const pulse = e.powered ? (0.65 + 0.35 * Math.sin(t * 4 + e.id)) : 0.25;

          const grad = ctx.createRadialGradient(cx, cy, ts * 0.1, cx, cy, ts * 0.95);
          grad.addColorStop(0, `rgba(${glowCol}, ${0.42 * pulse})`);
          grad.addColorStop(1, `rgba(${glowCol}, 0)`);
          ctx.fillStyle = grad;
          ctx.beginPath(); ctx.arc(cx, cy, ts * 0.95, 0, Math.PI * 2); ctx.fill();

          ctx.save();
          ctx.translate(cx, cy);
          if (e.powered) ctx.rotate((isRecv ? -1 : 1) * t * 1.1);
          ctx.strokeStyle = ringCol;
          ctx.lineWidth = 2;
          ctx.setLineDash([ts * 0.26, ts * 0.16]);
          ctx.beginPath(); ctx.arc(0, 0, ts * 0.72, 0, Math.PI * 2); ctx.stroke();
          ctx.restore();

          // Center beacon core + mode label
          ctx.fillStyle = '#141824';
          ctx.beginPath(); ctx.arc(cx, cy, ts * 0.36, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = ringCol;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.fillStyle = ringCol;
          ctx.font = `bold ${Math.max(8, Math.floor(ts * 0.28))}px monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(isBoth ? '⇄' : (isRecv ? 'IN' : 'OUT'), cx, cy);

          // Filtered items summary badge in Alt mode
          const allActive = [...oSend, ...oRecv];
          if (State.altMode && allActive.length > 0 && ITEMS[allActive[0]]) {
            const it = ITEMS[allActive[0]];
            const lbl = allActive.length === 1 ? it.sym : `${it.sym} +${allActive.length - 1}`;
            ctx.font = `bold ${Math.max(8, Math.floor(ts * 0.25))}px monospace`;
            const bw = Math.max(ts * 0.9, ctx.measureText(lbl).width + 8);
            const bh = Math.max(ts * 0.38, 12);
            ctx.fillStyle = 'rgba(14, 16, 22, 0.92)';
            ctx.fillRect(cx - bw / 2, p.y + h - pad - bh - 2, bw, bh);
            ctx.strokeStyle = ringCol;
            ctx.lineWidth = 1;
            ctx.strokeRect(cx - bw / 2 + 0.5, p.y + h - pad - bh - 1.5, bw - 1, bh - 1);
            ctx.fillStyle = it.hi;
            ctx.fillText(lbl, cx, p.y + h - pad - bh / 2 - 2);
          }
        }

        // Status LED (top-left) with soft glow
        if (e.active) {
          ctx.fillStyle = 'rgba(95, 209, 138, 0.35)';
          ctx.beginPath();
          ctx.arc(p.x + 6.5, p.y + 6.5, 4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = !e.powered && BUILDINGS[e.type].powerMW > 0 ? '#d96666' : (e.active ? '#6be09a' : '#787e8c');
        ctx.fillRect(p.x + 4.5, p.y + 4.5, 4, 4);

        // MK tier pips (top-right) for MK2 / MK3 production buildings
        if (tier >= 2) {
          const pipCol = tier === 3 ? '#e6b355' : '#7ecbf2';
          for (let i = 0; i < tier; i++) {
            ctx.fillStyle = '#111318';
            ctx.fillRect(p.x + w - 6.5 - i * 5, p.y + 3.5, 4, 5.5);
            ctx.fillStyle = pipCol;
            ctx.fillRect(p.x + w - 5.5 - i * 5, p.y + 4.5, 2, 3.5);
          }
        }

        if (State.altMode && e.recipeId && RECIPES[e.recipeId]) {
          const outK = Object.keys(RECIPES[e.recipeId].out)[0];
          const it = ITEMS[outK];
          ctx.font = `bold ${Math.max(9, Math.floor(ts * 0.28))}px monospace`;
          const pillW = Math.max(ts * 1.16, ctx.measureText(it.sym).width + 10);
          const pillH = Math.max(ts * 0.46, 13);
          ctx.fillStyle = 'rgba(14, 16, 22, 0.88)';
          ctx.fillRect(cx - pillW / 2, cy - pillH / 2, pillW, pillH);
          ctx.strokeStyle = it.color;
          ctx.lineWidth = 1;
          ctx.strokeRect(cx - pillW / 2 + 0.5, cy - pillH / 2 + 0.5, pillW - 1, pillH - 1);
          ctx.fillStyle = it.hi;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(it.sym, cx, cy);
        }
      }
      if (elevPx >= 2) {
        ctx.restore();
      }
    }

    // Paused overlay badge OR blinking ⚡ if unpowered consumer / disconnected pylon (aligned to 2.5D roof!)
    const famOv = getFamily(e.type);
    const spOv = (!schem && !isBeltType(e.type) && e.type !== 'bridge' && !isSorterType(e.type)) ? BUILDING_25D[famOv] : null;
    const ovLift = spOv ? Math.max(0, Math.round(spOv.h * ts)) : 0;
    const ovCy = cy - ovLift;

    if (e.paused) {
      ctx.fillStyle = 'rgba(16, 18, 22, 0.42)';
      ctx.fillRect(p.x + 1, p.y - ovLift + 1, w - 2, h + ovLift - 2);
      const badgeR = Math.max(8, Math.min(16, ts * 0.38));
      ctx.fillStyle = 'rgba(20, 22, 26, 0.92)';
      ctx.beginPath(); ctx.arc(cx, ovCy, badgeR, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#d4a24c';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#f5d796';
      ctx.font = `bold ${Math.max(10, Math.floor(badgeR * 1.15))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⏸', cx, ovCy + 0.5);
    } else if (!e.powered && (BUILDINGS[e.type].powerMW > 0 || e.type === 'pylon') && Math.floor(t * 3) % 2 === 0) {
      ctx.fillStyle = '#d4a24c';
      ctx.font = `bold ${Math.max(12, Math.floor(ts * 0.55))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('⚡', cx, ovCy);
    }
    if (e.deconReq) {
      this.drawDeconOverlay(p.x, p.y - ovLift, w, h + ovLift, t, e.id);
    }
  },

  drawDeconOverlay(x, y, w, h, t, seed = 0) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 7 + seed);
    ctx.save();
    ctx.fillStyle = `rgba(224, 72, 72, ${0.28 + 0.16 * pulse})`;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = `rgba(255, 102, 102, ${0.75 + 0.25 * pulse})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 3]);
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
    ctx.setLineDash([]);
    const cx = x + w / 2;
    const cy = y + h / 2;
    const xr = Math.max(4.5, Math.min(w, h) * 0.26);
    ctx.strokeStyle = '#ffd0d0';
    ctx.lineWidth = Math.max(1.8, Math.min(3, Math.min(w, h) * 0.08));
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - xr, cy - xr); ctx.lineTo(cx + xr, cy + xr);
    ctx.moveTo(cx + xr, cy - xr); ctx.lineTo(cx - xr, cy + xr);
    ctx.stroke();
    ctx.restore();
  },

  drawBuildingShadow25D(e, ts, sunVec) {
    const fam = getFamily(e.type);
    const spec = BUILDING_25D[fam];
    if (!spec || spec.h <= 0.08) return;
    const p = Cam.w2s(e.x, e.y);
    const w = e.size * ts;
    const h = e.size * ts;
    const hPx = spec.h * ts;
    // Wind turbines and pylons cast taller slender shadows
    const shadowMul = (fam === 'wind' || fam === 'pylon') ? 1.55 : 1.05;
    const dx = hPx * sunVec.sxMul * shadowMul;
    const dy = hPx * sunVec.syMul * shadowMul;

    ctx.save();
    ctx.fillStyle = `rgba(4, 7, 14, ${sunVec.alpha.toFixed(3)})`;
    // Soft directional parallelogram shadow anchored to footprint base
    const bx0 = p.x + 1;
    const bx1 = p.x + w - 1;
    const by0 = p.y + 2;
    const by1 = p.y + h - 1;
    ctx.beginPath();
    if (dx >= 0) {
      ctx.moveTo(bx0, by1);
      ctx.lineTo(bx1, by1);
      ctx.lineTo(bx1, by0);
      ctx.lineTo(bx1 + dx, by0 + dy);
      ctx.lineTo(bx1 + dx, by1 + dy);
      ctx.lineTo(bx0 + dx, by1 + dy);
    } else {
      ctx.moveTo(bx1, by1);
      ctx.lineTo(bx0, by1);
      ctx.lineTo(bx0, by0);
      ctx.lineTo(bx0 + dx, by0 + dy);
      ctx.lineTo(bx0 + dx, by1 + dy);
      ctx.lineTo(bx1 + dx, by1 + dy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  },

  drawBuildingFacade25D(e, fam, px, py, w, h, elevPx, ts, t, nightAmt, spec, tier) {
    const wallTop = py + h - elevPx - 1;
    const wallH = elevPx + 1;
    const wallX = px + 1;
    const wallW = w - 2;

    // 1. Ground contact ambient occlusion strip
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.fillRect(px, py + h - 1, w, Math.max(2, ts * 0.08));

    // 2. Extruded front wall body
    ctx.fillStyle = spec.wall;
    ctx.fillRect(wallX, wallTop, wallW, wallH);

    // 3. Darker bottom foundation plinth & shadow gradient under roof overhang
    const plinthH = Math.max(2, Math.round(wallH * 0.24));
    ctx.fillStyle = spec.trim;
    ctx.fillRect(wallX, py + h - plinthH - 1, wallW, plinthH);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.fillRect(wallX, wallTop, wallW, Math.max(1.5, wallH * 0.22));

    // 4. Vertical structural corner pilasters
    const pilW = Math.max(2, Math.round(ts * 0.1));
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.fillRect(wallX + 1, wallTop + 1, pilW, wallH - 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.fillRect(wallX + wallW - pilW - 1, wallTop + 1, pilW, wallH - 2);

    // 5. Building-specific architectural front details (when zoomed enough to read cleanly)
    if (elevPx >= 5 && wallW >= 18) {
      const midY = wallTop + Math.round(wallH * 0.34);
      const detH = Math.max(2, Math.round(wallH * 0.34));
      const litBoost = 0.55 + 0.45 * nightAmt;

      if (spec.style === 'hub') {
        // Command citadel illuminated panoramic bridge strip + side armored bays
        const stripW = wallW * 0.46;
        const sx = wallX + (wallW - stripW) / 2;
        ctx.fillStyle = '#0e1622';
        ctx.fillRect(sx - 1, midY - 1, stripW + 2, detH + 2);
        ctx.fillStyle = `rgba(124, 214, 248, ${(0.72 * litBoost + 0.25).toFixed(2)})`;
        ctx.fillRect(sx, midY, stripW, detH);
        // Side bay doors
        const bayW = Math.max(4, wallW * 0.12);
        ctx.fillStyle = '#121620';
        ctx.fillRect(wallX + wallW * 0.10, midY, bayW, detH + plinthH * 0.5);
        ctx.fillRect(wallX + wallW * 0.90 - bayW, midY, bayW, detH + plinthH * 0.5);
      } else if (spec.style === 'furnace' || spec.style === 'coal') {
        // Glowing firebox grate on front facade
        const gW = wallW * 0.52;
        const gx = wallX + (wallW - gW) / 2;
        ctx.fillStyle = '#120e10';
        ctx.fillRect(gx, midY, gW, detH + 1);
        if (e.active) {
          const fl = 0.78 + 0.22 * Math.sin(t * 9 + e.id);
          ctx.fillStyle = `rgba(255, 148, 56, ${(0.85 * fl).toFixed(2)})`;
          ctx.fillRect(gx + 1.5, midY + 1, gW - 3, Math.max(1.5, detH - 1));
          // Vertical grate bars
          ctx.fillStyle = '#1b1416';
          for (let i = 1; i <= 3; i++) {
            ctx.fillRect(gx + (gW * i) / 4, midY, 1.2, detH + 1);
          }
        }
      } else if (spec.style === 'assembler') {
        // Illuminated workshop windows along front wall
        const winCount = 4;
        const padX = wallW * 0.14;
        const span = wallW - padX * 2;
        const wStep = span / winCount;
        const wW = Math.max(2.5, wStep * 0.58);
        for (let i = 0; i < winCount; i++) {
          const wx = wallX + padX + i * wStep + (wStep - wW) / 2;
          ctx.fillStyle = e.active
            ? `rgba(148, 222, 248, ${(0.52 + 0.42 * nightAmt).toFixed(2)})`
            : 'rgba(30, 40, 48, 0.9)';
          ctx.fillRect(wx, midY, wW, detH);
        }
      } else if (spec.style === 'chem') {
        // Chemical bay vertical sight-glass gauges
        const gCount = 3;
        const padX = wallW * 0.18;
        const span = wallW - padX * 2;
        const step = span / gCount;
        for (let i = 0; i < gCount; i++) {
          const gx = wallX + padX + i * step + step * 0.25;
          ctx.fillStyle = '#0d1818';
          ctx.fillRect(gx, wallTop + 2, Math.max(3, step * 0.45), wallH - plinthH - 2);
          if (e.active) {
            ctx.fillStyle = `rgba(94, 224, 196, ${(0.58 + 0.35 * nightAmt).toFixed(2)})`;
            ctx.fillRect(gx + 1, midY, Math.max(1.5, step * 0.45 - 2), detH);
          }
        }
      } else if (spec.style === 'nuclear') {
        // Containment emerald Cherenkov viewing slits
        const sW = wallW * 0.58;
        const sx = wallX + (wallW - sW) / 2;
        ctx.fillStyle = '#0a1412';
        ctx.fillRect(sx, midY, sW, detH);
        if (e.active) {
          const pl = 0.78 + 0.22 * Math.sin(t * 5 + e.id);
          ctx.fillStyle = `rgba(88, 240, 165, ${(0.82 * pl).toFixed(2)})`;
          ctx.fillRect(sx + 1.5, midY + 1, sW - 3, Math.max(1.5, detH - 2));
        }
      } else if (spec.style === 'silo') {
        // Reinforced silo bunker with front horizontal fill gauge
        const barW = wallW * 0.68;
        const bx = wallX + (wallW - barW) / 2;
        let total = 0;
        for (const q of Object.values(e.inv || {})) total += q;
        const pct = Math.min(1, total / Math.max(1, Sim.getSiloCap()));
        ctx.fillStyle = '#12151c';
        ctx.fillRect(bx, midY, barW, detH);
        if (pct > 0.01) {
          ctx.fillStyle = pct > 0.85 ? '#e0ab4f' : '#7cc0eb';
          ctx.fillRect(bx + 1, midY + 1, Math.max(1, (barW - 2) * pct), Math.max(1, detH - 2));
        }
      } else if (spec.style === 'accumulator') {
        // Front LED battery charge strip
        const barW = wallW * 0.68;
        const bx = wallX + (wallW - barW) / 2;
        const maxMJ = BUILDINGS.accumulator.maxMJ || 180;
        const pct = Math.max(0, Math.min(1, (e.chargeMJ || 0) / maxMJ));
        ctx.fillStyle = '#0e1717';
        ctx.fillRect(bx, midY, barW, detH);
        if (pct > 0.01) {
          ctx.fillStyle = (e.chargeRateMW || 0) < -0.02 ? '#e0ab4f' : '#6be09a';
          ctx.fillRect(bx + 1, midY + 1, Math.max(1, (barW - 2) * pct), Math.max(1, detH - 2));
        }
      } else if (spec.style === 'orbital') {
        // Orbital launch pad beacon strip + struts
        const bW = wallW * 0.64;
        const bx = wallX + (wallW - bW) / 2;
        ctx.fillStyle = '#121626';
        ctx.fillRect(bx, midY, bW, detH);
        if (e.powered) {
          ctx.fillStyle = e.orbitalMode === 'recv' ? '#6be09a' : '#9c82f5';
          ctx.fillRect(bx + 2, midY + 1, bW - 4, Math.max(1.5, detH - 2));
        }
      } else if (spec.style === 'dyson') {
        // Golden Dyson collector trim
        const bW = wallW * 0.62;
        const bx = wallX + (wallW - bW) / 2;
        ctx.fillStyle = '#18130a';
        ctx.fillRect(bx, midY, bW, detH);
        if (e.active && (e.dysonRecvMW || 0) > 0.01) {
          ctx.fillStyle = '#f5c96b';
          ctx.fillRect(bx + 2, midY + 1, bW - 4, Math.max(1.5, detH - 2));
        }
      } else if (spec.style === 'geo') {
        // Geothermal orange intake vents
        const bW = wallW * 0.56;
        const bx = wallX + (wallW - bW) / 2;
        ctx.fillStyle = '#1a0e0c';
        ctx.fillRect(bx, midY, bW, detH);
        ctx.fillStyle = 'rgba(245, 134, 62, 0.72)';
        ctx.fillRect(bx + 1.5, midY + 1, bW - 3, Math.max(1.5, detH - 2));
      } else if (spec.style === 'vent' || spec.style === 'pump') {
        // Industrial intake slats
        const sW = wallW * 0.52;
        const sx = wallX + (wallW - sW) / 2;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
        ctx.fillRect(sx, midY, sW, Math.max(1.5, detH * 0.45));
        if (detH >= 4) ctx.fillRect(sx, midY + Math.round(detH * 0.65), sW, Math.max(1.5, detH * 0.38));
      }
    }

    // 6. Crisp outer border around the front wall (matching MK tier accent)
    const wallBorder = State.selectedId === e.id
      ? '#ffffff'
      : (tier === 3 ? '#c2903c' : tier === 2 ? '#549ec2' : 'rgba(12, 14, 18, 0.9)');
    ctx.strokeStyle = wallBorder;
    ctx.lineWidth = State.selectedId === e.id ? 2 : 1.2;
    ctx.strokeRect(wallX + 0.5, wallTop + 0.5, wallW - 1, wallH - 1);
  },

  drawAmbientPlumes25D(e, ts, t) {
    if (e.paused || ts < 14) return;
    const fam = getFamily(e.type);
    let col = null;
    let count = 0;
    let speed = 0.55;
    let maxRise = 1.1;
    let baseR = 0.16;

    if (fam === 'coalgen' && e.active) {
      col = '180, 186, 196'; count = 3; speed = 0.48; maxRise = 1.35; baseR = 0.22;
    } else if (fam === 'furnace' && e.active) {
      col = '210, 192, 178'; count = 2; speed = 0.52; maxRise = 0.95; baseR = 0.15;
    } else if (fam === 'geothermal') {
      col = '232, 240, 248'; count = 3; speed = 0.62; maxRise = 1.45; baseR = 0.23;
    } else if (fam === 'chemplant' && e.active) {
      col = '162, 230, 220'; count = 2; speed = 0.45; maxRise = 1.05; baseR = 0.17;
    } else {
      return;
    }

    const spec = BUILDING_25D[fam];
    const elevPx = (spec ? spec.h : 0.3) * ts;
    const baseP = Cam.w2s(e.x + e.size * 0.5, e.y + e.size * 0.35);
    const ox = baseP.x;
    const oy = baseP.y - elevPx;

    ctx.save();
    for (let i = 0; i < count; i++) {
      const phase = (t * speed + e.id * 0.37 + i / count) % 1;
      const px = ox + Math.sin(phase * 5.2 + e.id) * ts * 0.14 + phase * ts * 0.24;
      const py = oy - phase * maxRise * ts;
      const r = ts * (baseR * (0.55 + phase * 1.15));
      const alpha = Math.sin(phase * Math.PI) * 0.24;
      if (alpha <= 0.01) continue;
      ctx.fillStyle = `rgba(${col}, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  },

  drawItemOnBelt(tx, ty, dir, pos, itemId, ts, turnFrom = -1) {
    const it = ITEMS[itemId];
    if (!it) return;

    let wx;
    let wy;
    if (turnFrom !== -1) {
      const wpX = tx + 0.5 + (DX[turnFrom] + DX[dir]) * 0.5;
      const wpY = ty + 0.5 + (DY[turnFrom] + DY[dir]) * 0.5;
      const { a0, da } = getTurnAngles(turnFrom, dir);
      const ang = a0 + da * pos;
      wx = wpX + Math.cos(ang) * 0.5;
      wy = wpY + Math.sin(ang) * 0.5;
    } else {
      let ox = 0.5;
      let oy = 0.5;
      if (dir === 0) oy = 1 - pos;
      else if (dir === 2) oy = pos;
      else if (dir === 1) ox = pos;
      else if (dir === 3) ox = 1 - pos;
      wx = tx + ox;
      wy = ty + oy;
    }

    const p = Cam.w2s(wx, wy);
    const sz = Math.max(5, ts * 0.31);
    this.drawItemShape(p.x, p.y, sz, itemId);
  },

  drawItemShape(cx, cy, sz, itemId) {
    const it = ITEMS[itemId];
    if (!it) return;
    const x = cx - sz / 2;
    const y = cy - sz / 2;

    if (FLUID_ITEMS.has(itemId)) {
      // Cylindrical fluid canister with bright liquid band
      const cw = sz * 0.78;
      const ch = sz * 0.96;
      const fx = cx - cw / 2;
      const fy = cy - ch / 2;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(fx + 1, fy + 1.5, cw, ch);
      ctx.fillStyle = '#303642';
      ctx.fillRect(fx, fy, cw, ch);
      ctx.fillStyle = it.color;
      ctx.fillRect(fx + 1, fy + ch * 0.22, cw - 2, ch * 0.58);
      ctx.fillStyle = it.hi;
      ctx.fillRect(fx + 1.5, fy + ch * 0.25, Math.max(1.5, cw * 0.3), ch * 0.45);
      ctx.strokeStyle = 'rgba(15, 17, 22, 0.85)';
      ctx.lineWidth = 1;
      ctx.strokeRect(fx + 0.5, fy + 0.5, cw - 1, ch - 1);
    } else if (it.raw) {
      // Rugged raw ore cluster
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(x + 1, y + sz * 0.35 + 1.5, sz * 0.55, sz * 0.55);
      ctx.fillRect(x + sz * 0.42 + 1, y + sz * 0.25 + 1.5, sz * 0.52, sz * 0.6);
      ctx.fillStyle = it.color;
      ctx.fillRect(x, y + sz * 0.32, sz * 0.56, sz * 0.56);
      ctx.fillRect(x + sz * 0.42, y + sz * 0.22, sz * 0.54, sz * 0.62);
      ctx.fillRect(x + sz * 0.22, y + sz * 0.05, sz * 0.48, sz * 0.48);
      ctx.fillStyle = it.hi;
      ctx.fillRect(x + sz * 0.26, y + sz * 0.1, sz * 0.26, sz * 0.2);
      ctx.fillRect(x + sz * 0.08, y + sz * 0.38, sz * 0.22, sz * 0.18);
    } else if (GEAR_ITEMS.has(itemId)) {
      // Cogwheel / Motor silhouette
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath(); ctx.arc(cx + 1, cy + 1.5, sz * 0.48, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = it.color;
      ctx.beginPath(); ctx.arc(cx, cy, sz * 0.46, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = it.hi;
      ctx.lineWidth = Math.max(1.2, sz * 0.16);
      ctx.beginPath();
      ctx.moveTo(cx - sz * 0.48, cy); ctx.lineTo(cx + sz * 0.48, cy);
      ctx.moveTo(cx, cy - sz * 0.48); ctx.lineTo(cx, cy + sz * 0.48);
      ctx.stroke();
      ctx.fillStyle = '#181b21';
      ctx.beginPath(); ctx.arc(cx, cy, sz * 0.18, 0, Math.PI * 2); ctx.fill();
    } else if (CIRCUIT_ITEMS.has(itemId)) {
      // Electronic PCB board with gold chip
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(x + 1, y + 1.5, sz, sz);
      ctx.fillStyle = it.color;
      ctx.fillRect(x, y, sz, sz);
      ctx.fillStyle = '#181b21';
      ctx.fillRect(cx - sz * 0.24, cy - sz * 0.24, sz * 0.48, sz * 0.48);
      ctx.fillStyle = '#f2cf8d';
      ctx.fillRect(x + 1, y + 1, sz * 0.24, sz * 0.16);
      ctx.fillRect(x + sz - sz * 0.26 - 1, y + sz - sz * 0.18 - 1, sz * 0.26, sz * 0.18);
      ctx.strokeStyle = 'rgba(15, 17, 22, 0.8)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, sz - 1, sz - 1);
    } else if (GEM_ITEMS.has(itemId)) {
      // Faceted crystal / lens / diamond
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4);
      const d = sz * 0.72;
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(-d / 2 + 1, -d / 2 + 1.5, d, d);
      ctx.fillStyle = it.color;
      ctx.fillRect(-d / 2, -d / 2, d, d);
      ctx.fillStyle = it.hi;
      ctx.fillRect(-d / 2 + 1, -d / 2 + 1, d * 0.48, d * 0.48);
      ctx.restore();
    } else if (CORE_ITEMS.has(itemId)) {
      // Luminous high-tech energy core
      ctx.fillStyle = it.color;
      ctx.beginPath(); ctx.arc(cx, cy, sz * 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = it.hi;
      ctx.beginPath(); ctx.arc(cx, cy, sz * 0.28, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#14171d';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, sz * 0.5, 0, Math.PI * 2); ctx.stroke();
    } else {
      // Beveled metallic plate / bar
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(x + 1, y + 1.5, sz, sz);
      ctx.fillStyle = it.color;
      ctx.fillRect(x, y, sz, sz);
      ctx.fillStyle = it.hi;
      ctx.fillRect(x + 1, y + 1, sz - 2, Math.max(1.5, sz * 0.26));
      ctx.strokeStyle = 'rgba(18, 20, 26, 0.8)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, sz - 1, sz - 1);
    }
  }
};
