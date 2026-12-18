import { FIXED_DT } from '../data/constants.js?v=120';
import { BUILDINGS } from '../data/buildings.js?v=120';
import { getSystem } from '../core/universeGen.js?v=120';
import { getPlanetDayState } from '../core/planets.js?v=120';
import { State } from '../core/state.js?v=120';
import { subInv } from './inventory.js?v=120';
import { recordCons } from './prodStats.js?v=120';
import { getEntityModuleEffects } from './modules.js?v=120';
import { getPlanetAnomalyBonuses } from './anomalies.js?v=120';
import { getMegaProjectBonuses } from './megaprojects.js?v=120';

export function getGeothermalMult(ambientTemp = 20) {
  return +Math.max(0.15, (ambientTemp + 30) / 50).toFixed(2);
}

export function getNodeLinkRadius(type) {
  const def = BUILDINGS[type];
  if (!def || !def.linkR) return 0;
  return def.linkR + (type === 'pylon' ? State.pylonRangeBonus : 0);
}

export function getNodeSupplyRadius(type) {
  const def = BUILDINGS[type];
  if (!def || !def.supplyR) return 0;
  return def.supplyR + (type === 'pylon' ? State.pylonRangeBonus : 0);
}

function distPointToEntity(px, py, ent) {
  const cx = Math.max(ent.x, Math.min(px, ent.x + ent.size));
  const cy = Math.max(ent.y, Math.min(py, ent.y + ent.size));
  return Math.hypot(px - cx, py - cy);
}

export function getSystemDysonReceiverStats(sysId, currentEntities = State.entities, currentPlanetId = State.activePlanetId) {
  const sysDef = getSystem(sysId);
  const dysonMW = sysDef ? (State.dysonSwarms[sysId] || 0) * sysDef.dysonMWPerNode * (State.dysonPowerMult || 1) : 0;
  const perRecvCapMW = (BUILDINGS.dyson_receiver?.maxRecvMW || 18.0) * (State.dysonPowerMult || 1);
  let activeCount = 0;
  let localCount = 0;

  for (const p of State.planets.values()) {
    if (p.systemId !== sysId) continue;
    const ents = (currentEntities && p.id === currentPlanetId) ? currentEntities : p.entities;
    if (!ents) continue;
    for (const e of ents.values()) {
      if (e.type === 'dyson_receiver' && !e.paused) {
        activeCount++;
        if (p.id === currentPlanetId) localCount++;
      }
    }
  }
  if (activeCount === 0 && currentEntities) {
    for (const e of currentEntities.values()) {
      if (e.type === 'dyson_receiver' && !e.paused) {
        activeCount++;
        localCount++;
      }
    }
  }

  const totalCapMW = activeCount * perRecvCapMW;
  const perRecvMW = activeCount > 0 ? Math.min(perRecvCapMW, dysonMW / activeCount) : 0;
  const totalCapturedMW = activeCount * perRecvMW;
  const localCapturedMW = localCount * perRecvMW;
  return { dysonMW, perRecvCapMW, activeCount, localCount, totalCapMW, perRecvMW, totalCapturedMW, localCapturedMW };
}

export function updatePowerGrid(dt, planetMeta = null) {
  const nodes = [];
  for (const e of State.entities.values()) {
    const def = BUILDINGS[e.type];
    if (def.linkR) nodes.push(e);
  }

  const planetObj = planetMeta || State.planets.get(State.activePlanetId);
  const sysId = planetObj?.systemId || State.activeSystemId || 'sys_home';
  const dysonStats = getSystemDysonReceiverStats(sysId, State.entities, planetObj?.id || State.activePlanetId);
  const dayState = getPlanetDayState(planetObj);
  const planetSolarMult = dayState.solarMult;
  const solarFactor = dayState.solarFactor;
  const windNow = dayState.windNow;

  // Compute adjacency & visual cable links
  const rawLinks = [];
  const adj = new Map();
  nodes.forEach(n => adj.set(n.id, []));

  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i];
    const ax = a.x + a.size / 2;
    const ay = a.y + a.size / 2;
    const rA = getNodeLinkRadius(a.type);
    for (let j = i + 1; j < nodes.length; j++) {
      const b = nodes[j];
      const bx = b.x + b.size / 2;
      const by = b.y + b.size / 2;
      const rB = getNodeLinkRadius(b.type);
      const d = Math.hypot(ax - bx, ay - by);
      if (d <= Math.max(rA, rB)) {
        adj.get(a.id).push(b.id);
        adj.get(b.id).push(a.id);
        rawLinks.push({ a, b, ax, ay, bx, by, d });
      }
    }
  }

  // Determine powered nodes (connected via BFS to any active generator or Hub)
  const activeNodes = new Set();
  const q = [];
  let totalGen = 0;
  const accumulators = [];
  const simSec = State.tick * FIXED_DT;

  for (const n of nodes) {
    const def = BUILDINGS[n.type];
    if (n.paused && n.type !== 'hub') {
      n.active = false;
      n.powered = false;
      if (n.type === 'accumulator') n.chargeRateMW = 0;
      if (n.type === 'dyson_receiver') n.dysonRecvMW = 0;
      continue;
    }
    if (n.type === 'hub') {
      const anomBonus = getPlanetAnomalyBonuses(planetObj);
      const mpBonus = getMegaProjectBonuses();
      n.active = true;
      n.powered = true;
      totalGen += def.genMW + anomBonus.bonusMW + mpBonus.bonusMW;
      activeNodes.add(n.id);
      q.push(n.id);
    } else if (n.type === 'dyson_receiver') {
      const mw = dysonStats.perRecvMW;
      n.dysonRecvMW = mw;
      n.dysonCapMW = dysonStats.perRecvCapMW;
      if (mw > 0.01) {
        n.active = true;
        n.powered = true;
        totalGen += mw;
        activeNodes.add(n.id);
        q.push(n.id);
      } else {
        n.active = false;
        n.powered = false;
      }
    } else if (n.type === 'solar') {
      const mpSW = getMegaProjectBonuses().solarWindMult || 1;
      const mw = def.genMW * State.powerGenMult * (State.solarBonusMult || 1) * mpSW * planetSolarMult * solarFactor;
      if (mw > 0.01) {
        n.active = true;
        n.powered = true;
        totalGen += mw;
        activeNodes.add(n.id);
        q.push(n.id);
      } else {
        n.active = false;
        n.powered = false;
      }
    } else if (n.type === 'wind') {
      const mpSW = getMegaProjectBonuses().solarWindMult || 1;
      const mw = def.genMW * State.powerGenMult * mpSW * windNow;
      n.active = mw > 0.01;
      n.powered = n.active;
      totalGen += mw;
      if (n.active) {
        activeNodes.add(n.id);
        q.push(n.id);
      }
    } else if (n.type === 'accumulator') {
      accumulators.push(n);
      n.chargeRateMW = 0;
      if ((n.chargeMJ || 0) > 0.05) {
        n.powered = true;
        activeNodes.add(n.id);
        q.push(n.id);
      }
    } else if (n.type === 'geothermal') {
      const geoMult = getGeothermalMult((planetObj?.ambientTemp ?? 20) + (dayState.weatherTempDelta || 0));
      const mw = def.genMW * State.powerGenMult * geoMult;
      n.active = true;
      n.powered = true;
      totalGen += mw;
      activeNodes.add(n.id);
      q.push(n.id);
    } else if (n.type === 'nuclear') {
      if (n.fuel > 0 || (n.inv.antimatter || 0) > 0 || (n.inv.fusion_core || 0) > 0 || (n.inv.isotope || 0) > 0 || (n.inv.u || 0) > 0) {
        if (n.fuel <= 0) {
          if ((n.inv.antimatter || 0) > 0) {
            subInv(n.inv, 'antimatter', 1);
            if (planetObj?.prodStats) recordCons(planetObj.prodStats, 'antimatter', 1, simSec);
            n.fuel = 180.0;
          } else if ((n.inv.fusion_core || 0) > 0) {
            subInv(n.inv, 'fusion_core', 1);
            if (planetObj?.prodStats) recordCons(planetObj.prodStats, 'fusion_core', 1, simSec);
            n.fuel = 120.0;
          } else if ((n.inv.isotope || 0) > 0) {
            subInv(n.inv, 'isotope', 1);
            if (planetObj?.prodStats) recordCons(planetObj.prodStats, 'isotope', 1, simSec);
            n.fuel = 45.0;
          } else {
            subInv(n.inv, 'u', 1);
            if (planetObj?.prodStats) recordCons(planetObj.prodStats, 'u', 1, simSec);
            n.fuel = 22.0;
          }
        }
        n.fuel -= dt;
        n.active = true;
        n.powered = true;
        totalGen += def.genMW * State.powerGenMult;
        activeNodes.add(n.id);
        q.push(n.id);
      } else {
        n.active = false;
        n.powered = false;
      }
    } else if (n.type === 'coalgen') {
      if (n.fuel > 0 || (n.inv.coke || 0) > 0 || (n.inv.biofuel || 0) > 0 || (n.inv.c || 0) > 0) {
        if (n.fuel <= 0) {
          if ((n.inv.coke || 0) > 0) {
            subInv(n.inv, 'coke', 1);
            if (planetObj?.prodStats) recordCons(planetObj.prodStats, 'coke', 1, simSec);
            n.fuel = 16.5;
          } else if ((n.inv.biofuel || 0) > 0) {
            subInv(n.inv, 'biofuel', 1);
            if (planetObj?.prodStats) recordCons(planetObj.prodStats, 'biofuel', 1, simSec);
            n.fuel = 12.0;
          } else {
            subInv(n.inv, 'c', 1);
            if (planetObj?.prodStats) recordCons(planetObj.prodStats, 'c', 1, simSec);
            n.fuel = 6.5;
          }
        }
        n.fuel -= dt;
        n.active = true;
        n.powered = true;
        totalGen += def.genMW * State.powerGenMult;
        activeNodes.add(n.id);
        q.push(n.id);
      } else {
        n.active = false;
        n.powered = false;
      }
    }
  }

  while (q.length) {
    const cur = q.shift();
    for (const nb of (adj.get(cur) || [])) {
      if (!activeNodes.has(nb)) {
        activeNodes.add(nb);
        q.push(nb);
      }
    }
  }

  // Update pylon connection state & build visual links with powered flag
  for (const n of nodes) {
    if (n.type === 'pylon') {
      n.powered = activeNodes.has(n.id);
      n.active = n.powered;
    } else if (n.type === 'accumulator') {
      n.powered = activeNodes.has(n.id);
    } else if ((n.type === 'coalgen' || n.type === 'nuclear' || n.type === 'solar' || n.type === 'wind') && !n.active) {
      n.powered = activeNodes.has(n.id);
    }
  }

  // Build clean visual cables via Minimum Spanning Forest (each building connects to its closest neighbor, no spiderweb)
  rawLinks.sort((u, v) => {
    const dd = u.d - v.d;
    if (Math.abs(dd) > 1e-4) return dd;
    const uMin = Math.min(u.a.id, u.b.id), vMin = Math.min(v.a.id, v.b.id);
    if (uMin !== vMin) return uMin - vMin;
    return Math.max(u.a.id, u.b.id) - Math.max(v.a.id, v.b.id);
  });
  const parent = new Map();
  for (const n of nodes) parent.set(n.id, n.id);
  const findRoot = id => {
    let r = id;
    while (parent.get(r) !== r) r = parent.get(r);
    let cur = id;
    while (cur !== r) {
      const nxt = parent.get(cur);
      parent.set(cur, r);
      cur = nxt;
    }
    return r;
  };
  const visualLinks = [];
  for (const l of rawLinks) {
    const ra = findRoot(l.a.id);
    const rb = findRoot(l.b.id);
    if (ra !== rb) {
      parent.set(ra, rb);
      visualLinks.push({
        ax: l.ax,
        ay: l.ay,
        bx: l.bx,
        by: l.by,
        powered: activeNodes.has(l.a.id) && activeNodes.has(l.b.id)
      });
    }
  }
  State.pylonLinks = visualLinks;

  // Mark buildings whose footprint touches any active node's supply radius
  let demandMW = 0;
  for (const e of State.entities.values()) {
    const def = BUILDINGS[e.type];
    if (def.linkR) continue;
    if (def.powerMW <= 0) {
      e.powered = true;
      continue;
    }
    let ok = false;
    for (const n of nodes) {
      if (!activeNodes.has(n.id)) continue;
      const sr = getNodeSupplyRadius(n.type);
      const nx = n.x + n.size / 2;
      const ny = n.y + n.size / 2;
      if (distPointToEntity(nx, ny, e) <= sr) {
        ok = true;
        break;
      }
    }
    e.powered = ok;
    if (ok && !e.paused) {
      const mFx = getEntityModuleEffects(e);
      if ((e.type === 'turret_laser' || e.type === 'turret_plasma') && e.firingTimer > 0 && def.firePowerMW) {
        demandMW += (def.powerMW + def.firePowerMW) * (State.diffPowerMult || 1);
      } else {
        demandMW += def.powerMW * mFx.powerMult * (State.diffPowerMult || 1) * (e.active ? 1.0 : 0.05);
      }
    }
  }

  // Mark point-to-point sorters whose start, end, or midpoint is within an active power node's supply radius
  for (const s of State.sorters.values()) {
    const def = BUILDINGS[s.type];
    const pts = [
      [s.fromX + 0.5, s.fromY + 0.5],
      [s.toX + 0.5, s.toY + 0.5],
      [(s.fromX + s.toX + 1) / 2, (s.fromY + s.toY + 1) / 2]
    ];
    let ok = false;
    for (const n of nodes) {
      if (!activeNodes.has(n.id)) continue;
      const sr = getNodeSupplyRadius(n.type);
      const nx = n.x + n.size / 2;
      const ny = n.y + n.size / 2;
      if (pts.some(([px, py]) => Math.hypot(px - nx, py - ny) <= sr)) {
        ok = true;
        break;
      }
    }
    s.powered = ok;
    if (ok && !s.paused && def.powerMW > 0) demandMW += def.powerMW * (s.active ? 1.0 : 0.05);
  }

  // Accumulator charge (on surplus) / discharge (on deficit — e.g. nighttime!)
  const activeAccs = accumulators.filter(a => activeNodes.has(a.id));
  let netAccMW = 0; // >0 charging, <0 discharging
  let totalStoredMJ = 0;
  let totalCapMJ = 0;

  if (activeAccs.length > 0 && dt > 0) {
    const accDef = BUILDINGS.accumulator;
    const maxMJ = accDef.maxMJ || 120;
    const maxChg = accDef.maxChargeMW || 2.5;
    const maxDis = accDef.maxDischargeMW || 3.5;

    if (totalGen > demandMW + 0.001) {
      let surplus = totalGen - demandMW;
      const needers = activeAccs.filter(a => (a.chargeMJ || 0) < maxMJ - 0.001);
      if (needers.length > 0) {
        const perAcc = Math.min(maxChg, surplus / needers.length);
        for (const a of needers) {
          const roomMJ = maxMJ - (a.chargeMJ || 0);
          const actualMW = Math.min(perAcc, roomMJ / dt);
          a.chargeMJ = Math.min(maxMJ, (a.chargeMJ || 0) + actualMW * dt);
          a.chargeRateMW = actualMW;
          a.active = actualMW > 0.01;
          netAccMW += actualMW;
        }
      }
    } else if (demandMW > totalGen + 0.001) {
      let deficit = demandMW - totalGen;
      const givers = activeAccs.filter(a => (a.chargeMJ || 0) > 0.001);
      if (givers.length > 0) {
        const perAcc = Math.min(maxDis, deficit / givers.length);
        for (const a of givers) {
          const actualMW = Math.min(perAcc, (a.chargeMJ || 0) / dt);
          a.chargeMJ = Math.max(0, (a.chargeMJ || 0) - actualMW * dt);
          a.chargeRateMW = -actualMW;
          a.active = actualMW > 0.01;
          totalGen += actualMW;
          netAccMW -= actualMW;
        }
      }
    }
    for (const a of activeAccs) {
      if (Math.abs(a.chargeRateMW || 0) <= 0.01) a.active = false;
      totalStoredMJ += (a.chargeMJ || 0);
      totalCapMJ += maxMJ;
    }
  }

  State.powerGen = totalGen;
  State.powerDemand = demandMW;
  State.powerSat = demandMW > 0 ? Math.min(1.0, totalGen / demandMW) : 1.0;
  State.accChargeMW = netAccMW;
  State.accStoredMJ = totalStoredMJ;
  State.accCapMJ = totalCapMJ;
}
