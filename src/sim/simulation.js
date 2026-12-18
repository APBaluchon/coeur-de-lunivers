import { AMBIENT_TEMP, DX, DY, FIXED_DT } from '../data/constants.js?v=111';
import { isLiquidResource } from '../data/items.js?v=111';
import {
  BUILDINGS, isBeltType, isSorterType, isPumpType, isExtractorType, isCrafterType
} from '../data/buildings.js?v=111';
import { RECIPES } from '../data/recipes.js?v=111';
import { keyXY, heatIdx } from '../core/math.js?v=111';
import { State } from '../core/state.js?v=111';
import {
  getHub, createEntity, removeEntity, getAt,
  canPlace, canMoveEntityTo, moveEntity, placeGhost, cancelGhost, setOnEntityRemoved, getSplitterPorts
} from './entities.js?v=111';
import {
  countInv, addInv, subInv, getSiloCap, getMissingCost,
  planBuildPickups, findNearestStorageWith, findNearestDeposit,
  canInsert, insert, extract, listExtractableItems
} from './inventory.js?v=111';
import { updatePowerGrid } from './powerGrid.js?v=111';
import { getThermalEff, applyRadiatorCooling, emitHeat, diffuseHeatGrid } from './thermal.js?v=111';
import { spawnDrones, updateDrones, abortDrone } from './drones.js?v=111';
import {
  handMine, canHandCraft, handCraft,
  takeToHub, getBeltLaneInfo, getBeltCurveIncomingDir, canBeltFlowInto, collectBeltLineEntities,
  deconLine, cancelConnectedBeltGhosts, reverseBeltLine, upgradeBeltLine, emptyBeltLineToHub
} from './manual.js?v=111';
import {
  isSorterEndpoint, validateSorterSpan, snapSorterEndpoints, getSorterEndpointAt,
  createSorter, removeSorter, moveSorter,
  placeSorterGhost, findSorterAtWorldPos, findSorterGhostAtWorldPos,
  reverseSorter, updateSorters
} from './sorters.js?v=111';
import { updateSpaceLogistics } from './spaceLogistics.js?v=111';
import { updateContracts } from './contracts.js?v=111';
import { getPlanetAnomalyBonuses } from './anomalies.js?v=111';
import { getMegaProjectBonuses } from './megaprojects.js?v=111';
import { updatePlanetRaids } from './raids.js?v=111';
import {
  getActivePlanet, bindPlanetToState, syncStateBackToPlanet, getPlanetDayState
} from '../core/planets.js?v=111';
import { stepPlanetWeather } from '../core/weather.js?v=111';
import { stepProdStats, recordProd, recordCons } from './prodStats.js?v=111';
import { getEntityModuleEffects } from './modules.js?v=111';

let onWeatherChangeHandler = null;
export function setOnWeatherChange(fn) {
  onWeatherChangeHandler = fn;
}

/**
 * Spawns a rich concentrated meteorite deposit on an unoccupied patch near the base (radius 14..42).
 */
function spawnMeteoriteDeposit(planetMeta) {
  const biome = planetMeta?.biome || 'temperate';
  const pool = biome === 'volcanic' ? ['ti', 'si', 'fe']
    : biome === 'cryo' ? ['u', 'si', 'fe']
    : biome === 'threshold' ? ['ti', 'u', 'si']
    : biome === 'arid' ? ['si', 'cu', 'fe']
    : ['si', 'fe', 'cu'];
  const oreType = pool[Math.floor(Math.random() * pool.length)];

  for (let attempt = 0; attempt < 24; attempt++) {
    const a = Math.random() * Math.PI * 2;
    const d = 14 + Math.random() * 28;
    const cx = Math.round(Math.cos(a) * d);
    const cy = Math.round(Math.sin(a) * d);
    // Ensure area is clear of buildings and ghosts
    let clear = true;
    for (let dy = -2; dy <= 2 && clear; dy++) {
      for (let dx = -2; dx <= 2 && clear; dx++) {
        const k = keyXY(cx + dx, cy + dy);
        if (State.grid.has(k) || State.ghostGrid.has(k)) clear = false;
      }
    }
    if (!clear) continue;
    const rich = (planetMeta?.richness || 1) * (State.diffRichnessMult || 1);
    const baseAmt = Math.round(3400 * rich);
    let placed = 0;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (Math.hypot(dx, dy) <= 2.15) {
          const k = keyXY(cx + dx, cy + dy);
          State.ores.set(k, { type: oreType, amount: baseAmt, max: baseAmt, meteorite: true });
          placed++;
        }
      }
    }
    if (placed > 0) return { tx: cx, ty: cy, type: oreType, tiles: placed };
  }
  return null;
}

function updateLane(arr, x, y, dir, speed, dt) {
  arr.sort((a, b) => b.pos - a.pos);
  for (let i = 0; i < arr.length; i++) {
    const it = arr[i];
    const maxP = i === 0 ? 1.0 : Math.max(0, arr[i - 1].pos - 0.34);
    it.pos = Math.min(maxP, it.pos + speed * State.beltSpeedMult * dt);
    if (it.pos >= 0.98) {
      const next = getAt(x + DX[dir], y + DY[dir]);
      if (canBeltFlowInto(dir, next)) {
        if (insert(next, it.item, dir)) {
          arr.splice(i, 1);
          i--;
        }
      }
    }
  }
}

function updateSorter(e, def, dt) {
  if (!e.powered) { e.active = false; return; }
  e.cd -= dt * State.powerSat * State.beltSpeedMult;
  if (e.animT > 0) e.animT = Math.max(0, e.animT - dt * 3.8);
  if (e.cd > 0) return;

  const frontDst = getAt(e.x + DX[e.dir], e.y + DY[e.dir]);
  const dropOntoSelfBelt = !frontDst && Boolean(e.underBelt);
  const dst = dropOntoSelfBelt ? e : frontDst;
  let moved = false;

  if (dst) {
    // 1. If mounted on a belt and pushing into a different front target, pull directly from the belt underneath first
    const frontIsSameDirBelt = Boolean(
      e.underBelt && frontDst && e.dir === e.underBelt.dir &&
      (frontDst.type.startsWith('belt') || frontDst.type === 'bridge' || frontDst.underBelt)
    );
    if (e.underBelt && !dropOntoSelfBelt && !frontIsSameDirBelt) {
      for (let i = 0; i < e.underBelt.items.length; i++) {
        const item = e.underBelt.items[i].item;
        if (e.filter && item !== e.filter) continue;
        if (canInsert(dst, item, e.dir)) {
          e.underBelt.items.splice(i, 1);
          insert(dst, item, e.dir);
          e.cd = def.rate;
          e.active = true;
          e.animT = 1.0;
          e.animFromDir = -1;
          e.animToSelf = false;
          e.animItem = item;
          moved = true;
          break;
        }
      }
    }

    // 2. Otherwise pull from the 3 adjacent intake sides
    if (!moved) {
      const intakes = [(e.dir + 2) % 4, (e.dir + 3) % 4, (e.dir + 1) % 4];
      for (let k = 0; k < 3; k++) {
        const idx = (e.rr + k) % 3;
        const sideDir = intakes[idx];
        const src = getAt(e.x + DX[sideDir], e.y + DY[sideDir]);
        if (!src) continue;

        // Avoid pulling directly from the belt already feeding straight into our underBelt
        if (dropOntoSelfBelt && (src.type.startsWith('belt') || src.underBelt)) {
          const srcDir = src.underBelt ? src.underBelt.dir : src.dir;
          if (srcDir === (sideDir + 2) % 4) continue;
        }

        const available = listExtractableItems(src, sideDir);
        let cand = null;
        for (const item of available) {
          if (e.filter && item !== e.filter) continue;
          if (canInsert(dst, item, e.dir)) {
            cand = item;
            break;
          }
        }

        if (cand) {
          const pulled = extract(src, cand, (sideDir + 2) % 4);
          if (pulled) {
            insert(dst, pulled, e.dir);
            e.cd = def.rate;
            e.active = true;
            e.animT = 1.0;
            e.animFromDir = sideDir;
            e.animToSelf = dropOntoSelfBelt;
            e.animItem = pulled;
            e.rr = (idx + 1) % 3;
            moved = true;
            break;
          }
        }
      }
    }
  }
  if (!moved) e.active = false;
}

function updateSplitter(e, def, dt) {
  if (!e.splitterQueue) e.splitterQueue = [];
  if (!e.splitterQueue.length) { e.active = false; return; }

  const ports = getSplitterPorts(e);
  const outDirs = [];
  for (let d = 0; d < 4; d++) {
    if (ports[d] === 'out') outDirs.push(d);
  }
  if (!outDirs.length) { e.active = false; return; }

  const hasValidFilterDir = Boolean(
    e.filter && e.splitFilterDir !== null && e.splitFilterDir !== undefined && ports[e.splitFilterDir] === 'out'
  );

  e.cd = (e.cd || 0) - dt * (def.speed || 5.4) * (State.beltSpeedMult || 1);
  let moved = false;

  while (e.cd <= 0 && e.splitterQueue.length > 0) {
    const head = e.splitterQueue[0];
    let pushed = false;

    if (hasValidFilterDir && head.item === e.filter) {
      const fd = e.splitFilterDir;
      const dst = getAt(e.x + DX[fd], e.y + DY[fd]);
      if (canBeltFlowInto(fd, dst) && insert(dst, head.item, fd)) {
        e.splitterQueue.shift();
        pushed = true;
      }
    } else {
      const pool = hasValidFilterDir ? outDirs.filter(d => d !== e.splitFilterDir) : outDirs;
      for (let k = 0; k < pool.length; k++) {
        const idx = ((e.splitIdx || 0) + k) % pool.length;
        const d = pool[idx];
        const dst = getAt(e.x + DX[d], e.y + DY[d]);
        if (canBeltFlowInto(d, dst) && insert(dst, head.item, d)) {
          e.splitterQueue.shift();
          e.splitIdx = (idx + 1) % pool.length;
          pushed = true;
          break;
        }
      }
    }

    if (pushed) {
      moved = true;
      e.cd += 0.34;
    } else {
      e.cd = 0;
      break;
    }
  }

  e.active = moved || e.splitterQueue.length > 0;
}

function updateMiner(e, def, tEff, dt, prodStats) {
  if (!e.powered) { e.active = false; e.eff = 0; return; }
  const eff = State.powerSat * tEff;
  e.eff = eff;
  const wantLiquid = isPumpType(e.type);
  if (countInv(e.outInv) < 10) {
    let ok = null;
    let ore = null;
    for (let dy = 0; dy < 2 && !ore; dy++) {
      for (let dx = 0; dx < 2 && !ore; dx++) {
        const k = keyXY(e.x + dx, e.y + dy);
        const cand = State.ores.get(k);
        if (cand && isLiquidResource(cand.type) === wantLiquid) {
          ok = k;
          ore = cand;
        }
      }
    }
    if (ore) {
      e.active = true;
      const mFx = getEntityModuleEffects(e);
      const anomB = getPlanetAnomalyBonuses();
      const mpB = getMegaProjectBonuses();
      e.progress += dt * (def.mineRate || 0.75) * State.minerSpeedMult * anomB.speedMult * mpB.minerMult * mFx.speedMult * eff;
      if (e.progress >= 1) {
        e.progress -= 1;
        addInv(e.outInv, ore.type, 1);
        if (prodStats) recordProd(prodStats, ore.type, 1, State.tick * FIXED_DT);
        if (mFx.prodBonus > 0) {
          e.prodProgress = (e.prodProgress || 0) + mFx.prodBonus;
          if (e.prodProgress >= 1) {
            e.prodProgress -= 1;
            addInv(e.outInv, ore.type, 1);
            if (prodStats) recordProd(prodStats, ore.type, 1, State.tick * FIXED_DT);
          }
        }
        if (Math.random() < State.depletionProb) {
          ore.amount--;
          if (ore.amount <= 0) State.ores.delete(ok);
        }
      }
    } else {
      e.active = false;
    }
  } else {
    e.active = false;
  }
}

function updateCrafter(e, def, tEff, dt, prodStats) {
  if (!e.powered) { e.active = false; e.eff = 0; return; }
  const rec = RECIPES[e.recipeId];
  if (!rec || !rec.unlocked) return;

  let hasIn = true;
  for (const [k, q] of Object.entries(rec.in)) {
    if ((e.inv[k] || 0) < q) { hasIn = false; break; }
  }
  if (hasIn && countInv(e.outInv) < 12) {
    const eff = State.powerSat * tEff;
    const mFx = getEntityModuleEffects(e);
    const anomB = getPlanetAnomalyBonuses();
    const mpB = getMegaProjectBonuses();
    e.eff = eff;
    e.active = true;
    e.progress += (dt / rec.time) * (def.speedMult || 1.0) * (State.crafterSpeedMult || 1) * (State.contractBonusMult || 1) * anomB.speedMult * mpB.speedMult * mFx.speedMult * eff;
    if (e.progress >= 1) {
      e.progress -= 1;
      const simSec = State.tick * FIXED_DT;
      for (const [k, q] of Object.entries(rec.in)) {
        subInv(e.inv, k, q);
        if (prodStats) recordCons(prodStats, k, q, simSec);
      }
      for (const [k, q] of Object.entries(rec.out)) {
        addInv(e.outInv, k, q);
        if (prodStats) recordProd(prodStats, k, q, simSec);
      }
      const totalProdBonus = (mFx.prodBonus || 0) + (mpB.prodBonus || 0);
      if (totalProdBonus > 0) {
        e.prodProgress = (e.prodProgress || 0) + totalProdBonus;
        if (e.prodProgress >= 1) {
          e.prodProgress -= 1;
          for (const [k, q] of Object.entries(rec.out)) {
            addInv(e.outInv, k, q);
            if (prodStats) recordProd(prodStats, k, q, simSec);
          }
        }
      }
    }
  } else {
    e.active = false;
    e.eff = 0;
  }
}

function updateParticles(dt) {
  for (let i = State.particles.length - 1; i >= 0; i--) {
    const p = State.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) State.particles.splice(i, 1);
  }
}

export const Sim = {
  getHub,
  createEntity,
  removeEntity,
  getAt,
  canPlace,
  canMoveEntityTo,
  moveEntity,
  placeGhost,
  cancelGhost,
  setOnEntityRemoved,
  setOnWeatherChange,
  countInv,
  addInv,
  subInv,
  getSiloCap,
  getMissingCost,
  planBuildPickups,
  findNearestStorageWith,
  findNearestDeposit,
  canInsert,
  insert,
  extract,
  getThermalEff,
  spawnDrones,
  abortDrone,
  handMine,
  canHandCraft,
  handCraft,
  takeToHub,
  getBeltLaneInfo,
  getBeltCurveIncomingDir,
  canBeltFlowInto,
  collectBeltLineEntities,
  deconLine,
  cancelConnectedBeltGhosts,
  reverseBeltLine,
  upgradeBeltLine,
  emptyBeltLineToHub,
  isSorterEndpoint,
  validateSorterSpan,
  snapSorterEndpoints,
  getSorterEndpointAt,
  createSorter,
  removeSorter,
  moveSorter,
  placeSorterGhost,
  findSorterAtWorldPos,
  findSorterGhostAtWorldPos,
  reverseSorter,

  stepPlanet(dt, planetMeta = null) {
    if (planetMeta) {
      const changedW = stepPlanetWeather(planetMeta, dt);
      if (changedW) {
        if (changedW.spawnsMeteor) {
          const met = spawnMeteoriteDeposit(planetMeta);
          if (met) {
            planetMeta.lastMeteor = met;
            changedW._meteorInfo = met;
          }
        }
        if (planetMeta.id === State.activePlanetId && onWeatherChangeHandler) {
          onWeatherChangeHandler(planetMeta, changedW);
        }
      }
      if (planetMeta.prodStats) stepProdStats(planetMeta.prodStats, State.tick * FIXED_DT);
    }
    const dayState = getPlanetDayState(planetMeta);
    const ambTemp = (planetMeta?.ambientTemp ?? AMBIENT_TEMP) + (dayState.weatherTempDelta || 0);
    const prodStats = planetMeta?.prodStats || null;

    updatePowerGrid(dt, planetMeta);
    updateSorters(dt);

    for (const e of State.entities.values()) {
      const def = BUILDINGS[e.type];
      const hIdx = heatIdx(e.x, e.y);
      e.temp = hIdx >= 0 ? State.heatGrid[hIdx] : ambTemp;
      const tEff = getThermalEff(e.temp);

      if (e.paused) {
        e.active = false;
        e.eff = 0;
        continue;
      }

      if (isBeltType(e.type)) {
        updateLane(e.items, e.x, e.y, e.dir, def.speed, dt);
      } else if (e.type === 'bridge') {
        const bSpd = BUILDINGS['belt' + (e.bridgeTier || 1)]?.speed || def.speed;
        updateLane(e.lanes.ns.items, e.x, e.y, e.lanes.ns.dir, bSpd, dt);
        updateLane(e.lanes.ew.items, e.x, e.y, e.lanes.ew.dir, bSpd, dt);
      } else if (e.type === 'splitter') {
        updateSplitter(e, def, dt);
      } else if (isSorterType(e.type)) {
        updateSorter(e, def, dt);
        if (e.underBelt) {
          updateLane(e.underBelt.items, e.x, e.y, e.underBelt.dir, BUILDINGS[e.underBelt.type].speed, dt);
        }
      } else if (isExtractorType(e.type)) {
        updateMiner(e, def, tEff, dt, prodStats);
      } else if (isCrafterType(e.type)) {
        updateCrafter(e, def, tEff, dt, prodStats);
      } else if (e.type === 'radiator') {
        e.active = true;
        applyRadiatorCooling(e, def, ambTemp);
      } else if (e.type === 'beacon') {
        e.active = Boolean(e.powered && Array.isArray(e.modules) && e.modules.length > 0);
        e.eff = e.active ? State.powerSat : 0;
      }

      emitHeat(e, def);
    }

    diffuseHeatGrid(ambTemp);
    updateDrones(dt);
    updateParticles(dt);
    if (planetMeta) updatePlanetRaids(planetMeta, dt);
  },

  step(dt) {
    State.tick++;
    if (State.planets.size > 0) {
      const active = getActivePlanet();
      if (active) syncStateBackToPlanet(active);

      for (const planet of State.planets.values()) {
        bindPlanetToState(planet);
        this.stepPlanet(dt, planet);
        syncStateBackToPlanet(planet);
      }

      if (active) bindPlanetToState(active);
      updateSpaceLogistics(dt);
      if (State.tick % 20 === 0) updateContracts(dt * 20);
    } else {
      this.stepPlanet(dt, null);
      if (State.tick % 20 === 0) updateContracts(dt * 20);
    }
  }
};
