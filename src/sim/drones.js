import { BUILDINGS } from '../data/buildings.js?v=121';
import { State } from '../core/state.js?v=121';
import {
  getHub, createEntity, removeEntity, cancelGhost,
  ensureSiloLogistics, getSiloItemLimit, getEffectiveSiloCap, getDroneMinBatch,
  ensureHubLogistics, getHubItemLimit,
  ensureOrbitalLogistics, getOrbitalItemLimit
} from './entities.js?v=121';
import {
  addInv, subInv, countInv, getSiloCap,
  planBuildPickups, findNearestDeposit
} from './inventory.js?v=121';
import { createSorter, removeSorter, removeSortersAttachedToEntity } from './sorters.js?v=121';
import { SFX } from '../audio/sfx.js?v=121';

export function spawnDrones() {
  const hub = getHub();
  if (!hub) return;
  while (State.drones.length < State.maxDrones) {
    State.drones.push({
      id: State.nextId++,
      x: hub.x + 2.5,
      y: hub.y + 2.5,
      state: 'IDLE',
      task: null,
      cargo: null,
      timer: 0
    });
  }
}

export function abortDrone(d) {
  if (d.task) {
    if (d.task.gid) {
      const g = State.ghosts.get(d.task.gid);
      if (g && g.droneId === d.id) g.droneId = null;
    }
    if (d.task.id) {
      const e = d.task.isSorterDecon ? State.sorters.get(d.task.id) : State.entities.get(d.task.id);
      if (e && e._drone === d.id) e._drone = null;
    }
  }
  if (d.cargo && Object.keys(d.cargo).length > 0) {
    const drop = findNearestDeposit(d.x, d.y);
    if (drop) {
      d.task = { kind: 'return', id: drop.id };
      d.state = 'RETURN';
      return;
    }
  }
  d.task = null;
  d.cargo = null;
  d.state = 'IDLE';
}

function reconcileClaims() {
  const claimedGhosts = new Set();
  const claimedDecon = new Set();
  const claimedSorterDecon = new Set();
  for (const d of State.drones) {
    if (!d.task) continue;
    if (d.task.kind === 'build' && d.task.gid) claimedGhosts.add(d.task.gid);
    if (d.task.kind === 'decon' && d.task.id) {
      if (d.task.isSorterDecon) claimedSorterDecon.add(d.task.id);
      else claimedDecon.add(d.task.id);
    }
  }
  for (const g of State.ghosts.values()) {
    if (g.droneId && !claimedGhosts.has(g.id)) g.droneId = null;
  }
  for (const e of State.entities.values()) {
    if (e._drone && !claimedDecon.has(e.id)) e._drone = null;
  }
  for (const s of State.sorters.values()) {
    if (s._drone && !claimedSorterDecon.has(s.id)) s._drone = null;
  }
}

export function updateDrones(dt) {
  const spd = 8.6 * State.droneSpeedMult;
  const hub = getHub();
  reconcileClaims();

  for (const d of State.drones) {
    if (d.state === 'IDLE') {
      let task = null;
      for (const e of State.entities.values()) {
        if (e.deconReq && !e._drone) {
          e._drone = d.id;
          task = { kind: 'decon', isSorterDecon: false, id: e.id, tx: e.x + e.size / 2, ty: e.y + e.size / 2 };
          break;
        }
      }
      if (!task) {
        for (const s of State.sorters.values()) {
          if (s.deconReq && !s._drone) {
            s._drone = d.id;
            task = {
              kind: 'decon',
              isSorterDecon: true,
              id: s.id,
              tx: (s.fromX + s.toX + 1) / 2,
              ty: (s.fromY + s.toY + 1) / 2
            };
            break;
          }
        }
      }
      if (!task) {
        for (const g of State.ghosts.values()) {
          if (g.droneId) continue;
          const cost = BUILDINGS[g.type].cost;
          const gx = g.isSorterGhost ? (g.fromX + g.toX + 1) / 2 : g.x + g.size / 2;
          const gy = g.isSorterGhost ? (g.fromY + g.toY + 1) / 2 : g.y + g.size / 2;
          const stops = planBuildPickups(gx, gy, cost);
          if (stops && stops.length > 0) {
            g.droneId = d.id;
            task = {
              kind: 'build',
              gid: g.id,
              srcId: stops[0].srcId,
              stops,
              stopIdx: 0,
              cost,
              tx: gx,
              ty: gy
            };
            break;
          }
        }
      }
      if (!task) {
        const siloCap = getSiloCap();
        const relayCap = BUILDINGS.orbital_hub?.capacity || 250;
        const carryMax = State.turboDrones ? 10 : 5;
        // Track in-flight cargo per (dstId, pool, item) and total per (dstId, pool)
        const inFlightItem = new Map();
        const inFlightPool = new Map();
        for (const od of State.drones) {
          if (od.task && od.task.kind === 'cargo') {
            const p = od.task.dstPool || 'inv';
            const ik = `${od.task.dstId}:${p}:${od.task.item}`;
            const pk = `${od.task.dstId}:${p}`;
            inFlightItem.set(ik, (inFlightItem.get(ik) || 0) + (od.task.qty || 0));
            inFlightPool.set(pk, (inFlightPool.get(pk) || 0) + (od.task.qty || 0));
          }
        }

        // Build list of local demand entries (Silo requests + Relais Orbital send/recv needs)
        const demands = [];
        for (const ent of State.entities.values()) {
          if (ent.paused) continue;
          if (ent.type === 'silo') {
            const { request } = ensureSiloLogistics(ent);
            const effCap = getEffectiveSiloCap(ent, siloCap);
            for (const item of request) {
              const target = Math.min(effCap, getSiloItemLimit(ent, item));
              demands.push({ dst: ent, dstPool: 'inv', item, target, cap: effCap, kind: 'silo_req' });
            }
          } else if (ent.type === 'orbital_hub') {
            const { config, localDemand } = ensureOrbitalLogistics(ent);
            for (const item of localDemand) {
              const cfg = config[item];
              const target = getOrbitalItemLimit(ent, 'send', item);
              const dstPool = cfg?.orbital === 'offer' ? 'inv' : 'outInv';
              demands.push({ dst: ent, dstPool, item, target, cap: relayCap, kind: 'relay_local_req' });
            }
          } else if (ent.type === 'hub') {
            const { request } = ensureHubLogistics(ent);
            for (const item of request) {
              const target = getHubItemLimit(ent, item);
              demands.push({ dst: ent, dstPool: 'inv', item, target, cap: Infinity, kind: 'hub_req' });
            }
          }
        }

        for (const dem of demands) {
          const { dst, dstPool, item, target, cap, kind } = dem;
          const poolObj = dst[dstPool] || {};
          const ik = `${dst.id}:${dstPool}:${item}`;
          const pk = `${dst.id}:${dstPool}`;
          const have = (poolObj[item] || 0) + (inFlightItem.get(ik) || 0);
          const room = cap - countInv(poolObj) - (inFlightPool.get(pk) || 0);
          const need = Math.min(target - have, room);
          const minBatch = Math.min(target, getDroneMinBatch(dst, carryMax));
          if (need < minBatch) continue;
          const minPickup = Math.min(carryMax, minBatch);

          let bestOffer = null;
          let bestPool = 'inv';
          let bestScore = Infinity;

          for (const off of State.entities.values()) {
            if (off.id === dst.id || off.paused) continue;
            let srcPool = null;
            let prioBonus = 0;

            if (off.type === 'silo') {
              const { offer, request } = ensureSiloLogistics(off);
              // Never pull an item from a Silo that is actively requesting that same item
              if (request.includes(item)) continue;
              if (offer.includes(item)) {
                srcPool = 'inv';
                prioBonus = -12; // Prefer explicit Offer silos
              } else if (kind === 'relay_local_req') {
                // Any non-requesting Silo with stock supplies a locally demanding Relais Orbital
                srcPool = 'inv';
              }
            } else if (off.type === 'orbital_hub') {
              // Relais Orbital with local === 'offer' supplies requesting Silos, Hub, or other local-demand Relays
              const { localOffer, localDemand } = ensureOrbitalLogistics(off);
              if (localDemand.includes(item)) continue;
              if (localOffer.includes(item)) {
                if ((off.outInv?.[item] || 0) >= minPickup) srcPool = 'outInv';
                else if ((off.inv?.[item] || 0) >= minPickup) srcPool = 'inv';
                prioBonus = -8;
              }
            } else if (off.type === 'hub' && off.hubOffer !== false && kind !== 'hub_req') {
              // Anti ping-pong: never pull an item from Hub if Hub is actively requesting that same item
              const { request: hubReqs } = ensureHubLogistics(off);
              if (!hubReqs.includes(item)) {
                srcPool = 'inv';
                prioBonus = 4; // Prefer local silos over Hub when equidistant
              }
            }

            if (!srcPool) continue;
            const avail = (off[srcPool]?.[item] || 0);
            if (avail < minPickup) continue;

            const dist = Math.hypot(
              (off.x + off.size / 2) - (dst.x + dst.size / 2),
              (off.y + off.size / 2) - (dst.y + dst.size / 2)
            ) + prioBonus;
            if (dist < bestScore) {
              bestScore = dist;
              bestOffer = off;
              bestPool = srcPool;
            }
          }

          if (bestOffer) {
            const qty = Math.min(carryMax, need, bestOffer[bestPool][item]);
            if (qty > 0) {
              task = {
                kind: 'cargo',
                srcId: bestOffer.id,
                srcPool: bestPool,
                dstId: dst.id,
                dstPool,
                item,
                qty,
                cost: { [item]: qty },
                tx: dst.x + dst.size / 2,
                ty: dst.y + dst.size / 2
              };
              break;
            }
          }
        }
      }

      // Auto-resupply Ballistic Turrets (ammo_u > ammo_ap > ammo) & Plasma Cannons (plasma_cell > fuel)
      if (!task) {
        const carryMax = State.turboDrones ? 24 : 12;
        const incomingByTurret = new Set();
        for (const od of State.drones) {
          if (od.task && od.task.kind === 'cargo' && od.task.dstId) incomingByTurret.add(od.task.dstId);
        }
        for (const tur of State.entities.values()) {
          if (tur.deconReq || tur.paused || incomingByTurret.has(tur.id)) continue;
          if (tur.type !== 'turret_gun' && tur.type !== 'turret_plasma') continue;
          const isGun = tur.type === 'turret_gun';
          const curStock = isGun
            ? ((tur.inv?.ammo || 0) + (tur.inv?.ammo_ap || 0) + (tur.inv?.ammo_u || 0))
            : ((tur.inv?.plasma_cell || 0) + (tur.inv?.fuel || 0));
          const lowThresh = isGun ? 12 : 6;
          const targetFill = isGun ? 24 : 12;
          if (curStock >= lowThresh) continue;

          const prefs = isGun ? ['ammo_u', 'ammo_ap', 'ammo'] : ['plasma_cell', 'fuel'];
          let bestSrc = null;
          let bestItem = null;
          let bestDist = Infinity;
          for (const prefItem of prefs) {
            for (const src of State.entities.values()) {
              if (src.deconReq || (src.type !== 'hub' && src.type !== 'silo')) continue;
              const avail = Math.floor(src.inv?.[prefItem] || 0);
              if (avail < 1) continue;
              const dist = Math.hypot((src.x + src.size / 2) - (tur.x + 1), (src.y + src.size / 2) - (tur.y + 1));
              if (dist < bestDist) {
                bestDist = dist;
                bestSrc = src;
                bestItem = prefItem;
              }
            }
            if (bestSrc) break; // Always prefer higher-tier ammo if available!
          }
          if (bestSrc && bestItem) {
            const need = Math.max(1, targetFill - curStock);
            const qty = Math.min(carryMax, need, Math.floor(bestSrc.inv[bestItem] || 0));
            if (qty > 0) {
              task = {
                kind: 'cargo',
                srcId: bestSrc.id,
                srcPool: 'inv',
                dstId: tur.id,
                dstPool: 'inv',
                item: bestItem,
                qty,
                cost: { [bestItem]: qty },
                tx: tur.x + tur.size / 2,
                ty: tur.y + tur.size / 2
              };
              break;
            }
          }
        }
      }

      if (task) {
        d.task = task;
        d.state = task.kind === 'decon' ? 'WORK' : 'FETCH';
        if (task.kind === 'decon') d.timer = 0.24;
      } else if (hub) {
        const hx = hub.x + 2.5;
        const hy = hub.y + 2.5;
        const dist = Math.hypot(hx - d.x, hy - d.y);
        if (dist > 1.8) {
          d.x += ((hx - d.x) / dist) * spd * 0.45 * dt;
          d.y += ((hy - d.y) / dist) * spd * 0.45 * dt;
        }
      }
    } else if (d.state === 'FETCH') {
      if (d.task.kind === 'build' && !State.ghosts.has(d.task.gid)) { abortDrone(d); continue; }
      if (d.task.kind === 'cargo' && !State.entities.has(d.task.dstId)) { abortDrone(d); continue; }
      const curStop = (d.task.kind === 'build' && Array.isArray(d.task.stops))
        ? d.task.stops[d.task.stopIdx || 0]
        : null;
      const srcId = curStop ? curStop.srcId : d.task.srcId;
      const src = State.entities.get(srcId);
      if (!src) { abortDrone(d); continue; }
      const sx = src.x + src.size / 2;
      const sy = src.y + src.size / 2;
      const dist = Math.hypot(sx - d.x, sy - d.y);
      if (dist <= Math.max(0.28, spd * dt)) {
        d.x = sx;
        d.y = sy;
        if (d.task.kind === 'cargo') {
          const srcPool = d.task.srcPool || 'inv';
          const srcInv = src[srcPool] || src.inv;
          const avail = srcInv[d.task.item] || 0;
          const take = Math.min(d.task.qty, avail);
          if (take <= 0) { abortDrone(d); continue; }
          subInv(srcInv, d.task.item, take);
          d.cargo = { [d.task.item]: take };
          d.task.qty = take;
          d.state = 'WORK';
          d.timer = 0.14;
        } else {
          const takeMap = curStop ? curStop.take : d.task.cost;
          let ok = true;
          for (const [k, q] of Object.entries(takeMap)) {
            if ((src.inv[k] || 0) < q) ok = false;
          }
          if (!ok) { abortDrone(d); continue; }
          if (!d.cargo) d.cargo = {};
          for (const [k, q] of Object.entries(takeMap)) {
            subInv(src.inv, k, q);
            addInv(d.cargo, k, q);
          }
          if (curStop && (d.task.stopIdx + 1) < d.task.stops.length) {
            d.task.stopIdx += 1;
            d.task.srcId = d.task.stops[d.task.stopIdx].srcId;
          } else {
            d.state = 'WORK';
            d.timer = 0.24;
          }
        }
      } else {
        d.x += ((sx - d.x) / dist) * spd * dt;
        d.y += ((sy - d.y) / dist) * spd * dt;
        if (State.turboDrones && State.tick % 3 === 0) {
          State.particles.push({ x: d.x, y: d.y, vx: 0, vy: 0, life: 0.16, col: '#7cdbf0', sz: 2.2 });
        }
      }
    } else if (d.state === 'WORK') {
      if (d.task.kind === 'build' && !State.ghosts.has(d.task.gid)) {
        abortDrone(d);
        continue;
      }
      const dist = Math.hypot(d.task.tx - d.x, d.task.ty - d.y);
      if (dist > Math.max(0.28, spd * dt)) {
        d.x += ((d.task.tx - d.x) / dist) * spd * dt;
        d.y += ((d.task.ty - d.y) / dist) * spd * dt;
        if (State.turboDrones && State.tick % 3 === 0) {
          State.particles.push({ x: d.x, y: d.y, vx: 0, vy: 0, life: 0.16, col: '#7cdbf0', sz: 2.2 });
        }
      } else {
        d.x = d.task.tx;
        d.y = d.task.ty;
        if (Math.random() < 0.5) {
          State.particles.push({
            x: d.x, y: d.y,
            vx: (Math.random() - 0.5) * 4,
            vy: (Math.random() - 0.5) * 4,
            life: 0.2, col: '#f2e4c4', sz: 2
          });
        }
        d.timer -= dt;
        if (d.timer <= 0) {
          if (d.task.kind === 'build') {
            const g = State.ghosts.get(d.task.gid);
            if (g) {
              if (g.isSorterGhost) {
                if (g.upgradeSorterId) {
                  const oldS = State.sorters.get(g.upgradeSorterId);
                  if (oldS) {
                    const oldCost = BUILDINGS[oldS.type]?.cost || {};
                    if (hub) {
                      for (const [k, q] of Object.entries(oldCost)) addInv(hub.inv, k, q);
                    }
                    oldS.type = g.type;
                  } else {
                    const ns = createSorter(g.type, g.fromX, g.fromY, g.toX, g.toY);
                    if (ns && g.bpFilter) ns.filter = g.bpFilter;
                  }
                } else {
                  const ns = createSorter(g.type, g.fromX, g.fromY, g.toX, g.toY);
                  if (ns && g.bpFilter) ns.filter = g.bpFilter;
                }
              } else if (g.upgradeFromId) {
                const old = State.entities.get(g.upgradeFromId);
                if (old && old.type === 'bridge' && g.upgradeBridgeTier) {
                  old.bridgeTier = g.upgradeBridgeTier;
                } else if (old) {
                  const oldCost = BUILDINGS[old.type]?.cost || {};
                  const saved = {
                    dir: old.dir,
                    inv: { ...old.inv },
                    outInv: { ...old.outInv },
                    recipeId: old.recipeId,
                    recipeAuto: old.recipeAuto,
                    progress: old.progress,
                    prodProgress: old.prodProgress || 0,
                    modules: Array.isArray(old.modules) ? [...old.modules] : [],
                    filter: old.filter,
                    items: old.items ? old.items.map(it => ({ ...it })) : null
                  };
                  const wasSelected = State.selectedId === old.id;
                  removeEntity(old);
                  const b = createEntity(g.type, g.x, g.y, saved.dir);
                  b.inv = saved.inv;
                  b.outInv = saved.outInv;
                  b.recipeId = saved.recipeId;
                  b.recipeAuto = saved.recipeAuto;
                  b.progress = saved.progress;
                  b.prodProgress = saved.prodProgress;
                  b.modules = saved.modules;
                  b.filter = saved.filter;
                  if (b.items && saved.items) b.items = saved.items;
                  if (wasSelected) State.selectedId = b.id;
                  if (hub) {
                    for (const [k, q] of Object.entries(oldCost)) addInv(hub.inv, k, q);
                  }
                } else {
                  createEntity(g.type, g.x, g.y, g.dir);
                }
              } else {
                if (g.replacesId) {
                  const old = State.entities.get(g.replacesId);
                  if (old) removeEntity(old);
                }
                const b = createEntity(g.type, g.x, g.y, g.dir);
                if (g.bpMeta) {
                  if (g.bpMeta.recipeId) { b.recipeId = g.bpMeta.recipeId; b.recipeAuto = false; }
                  if (g.bpMeta.filter !== undefined) b.filter = g.bpMeta.filter;
                  if (Array.isArray(g.bpMeta.splitPorts)) b.splitPorts = [...g.bpMeta.splitPorts];
                  if (g.bpMeta.splitFilterDir !== undefined) b.splitFilterDir = g.bpMeta.splitFilterDir;
                  if (g.bpMeta.orbitalMode) b.orbitalMode = g.bpMeta.orbitalMode;
                  if (g.bpMeta.orbitalItem !== undefined) b.orbitalItem = g.bpMeta.orbitalItem;
                  if (Array.isArray(g.bpMeta.orbitalSendItems)) b.orbitalSendItems = [...g.bpMeta.orbitalSendItems];
                  if (Array.isArray(g.bpMeta.orbitalRecvItems)) b.orbitalRecvItems = [...g.bpMeta.orbitalRecvItems];
                  if (g.bpMeta.orbitalSendLimits) b.orbitalSendLimits = { ...g.bpMeta.orbitalSendLimits };
                  if (g.bpMeta.orbitalRecvLimits) b.orbitalRecvLimits = { ...g.bpMeta.orbitalRecvLimits };
                  if (g.bpMeta.siloMode) b.siloMode = g.bpMeta.siloMode;
                  if (g.bpMeta.siloItem !== undefined) b.siloItem = g.bpMeta.siloItem;
                  if (Array.isArray(g.bpMeta.siloOfferItems)) b.siloOfferItems = [...g.bpMeta.siloOfferItems];
                  if (Array.isArray(g.bpMeta.siloRequestItems)) b.siloRequestItems = [...g.bpMeta.siloRequestItems];
                  if (g.bpMeta.siloReqLimits) b.siloReqLimits = { ...g.bpMeta.siloReqLimits };
                  if (g.bpMeta.siloMaxCap != null) b.siloMaxCap = g.bpMeta.siloMaxCap;
                  if (g.bpMeta.droneMinBatch != null) b.droneMinBatch = g.bpMeta.droneMinBatch;
                  if (g.bpMeta.siloTarget) b.siloTarget = g.bpMeta.siloTarget;
                }
                if (b.type === 'bridge') {
                  b.bridgeTier = g.bridgeTier || 1;
                  if (g.extraDir !== null) {
                    if (g.extraDir % 2 === 0) b.lanes.ns.dir = g.extraDir; else b.lanes.ew.dir = g.extraDir;
                    if (g.dir % 2 === 0) b.lanes.ns.dir = g.dir; else b.lanes.ew.dir = g.dir;
                  }
                }
              }
              cancelGhost(g);
              SFX.play('build');
              d.cargo = null;
              d.task = null;
              d.state = 'IDLE';
            } else {
              abortDrone(d);
            }
          } else if (d.task.kind === 'cargo') {
            const dst = State.entities.get(d.task.dstId);
            if (dst && d.cargo) {
              const dstPool = d.task.dstPool || 'inv';
              const targetInv = dst[dstPool] || dst.inv;
              const fuelCap = BUILDINGS.orbital_hub?.fuelCap || 60;
              for (const [k, q] of Object.entries(d.cargo)) {
                let rem = q;
                // Auto-refuel Relais Orbital first when a fuel item is delivered to Reception
                if (dst.type === 'orbital_hub' && dstPool === 'outInv' && (k === 'h2cell' || k === 'fuel' || k === 'isotope')) {
                  if (!dst.fuelInv) dst.fuelInv = {};
                  const fuelRoom = Math.max(0, fuelCap - countInv(dst.fuelInv));
                  const toFuel = Math.min(rem, fuelRoom);
                  if (toFuel > 0) {
                    addInv(dst.fuelInv, k, toFuel);
                    rem -= toFuel;
                  }
                }
                if (rem > 0) addInv(targetInv, k, rem);
              }
              State.cargoDeliveries = (State.cargoDeliveries || 0) + 1;
              State.particles.push({ x: d.x, y: d.y, vx: 0, vy: -1.5, life: 0.3, col: '#6be09a', sz: 3 });
              d.cargo = null;
              d.task = null;
              d.state = 'IDLE';
            } else {
              abortDrone(d);
            }
          } else if (d.task.kind === 'decon') {
            if (d.task.isSorterDecon) {
              const s = State.sorters.get(d.task.id);
              if (s) {
                const ref = { ...BUILDINGS[s.type].cost };
                removeSorter(s);
                d.cargo = ref;
                const drop = findNearestDeposit(d.x, d.y);
                d.task = { kind: 'return', id: drop.id };
                d.state = 'RETURN';
              } else {
                d.task = null;
                d.state = 'IDLE';
              }
            } else {
              const e = State.entities.get(d.task.id);
              if (e) {
                const ref = { ...BUILDINGS[e.type].cost };
                if (e.items) {
                  for (const it of e.items) ref[it.item] = (ref[it.item] || 0) + 1;
                }
                for (const [k, q] of Object.entries(e.inv || {})) ref[k] = (ref[k] || 0) + q;
                for (const [k, q] of Object.entries(e.outInv || {})) ref[k] = (ref[k] || 0) + q;
                if (Array.isArray(e.modules)) {
                  for (const mid of e.modules) ref[mid] = (ref[mid] || 0) + 1;
                }
                removeSortersAttachedToEntity(e, ref);
                removeEntity(e);
                d.cargo = ref;
                const drop = findNearestDeposit(d.x, d.y);
                d.task = { kind: 'return', id: drop.id };
                d.state = 'RETURN';
              } else {
                d.task = null;
                d.state = 'IDLE';
              }
            }
          }
        }
      }
    } else if (d.state === 'RETURN') {
      const dst = State.entities.get(d.task.id) || hub;
      const dx = dst.x + dst.size / 2;
      const dy = dst.y + dst.size / 2;
      const dist = Math.hypot(dx - d.x, dy - d.y);
      if (dist <= Math.max(0.3, spd * dt)) {
        d.x = dx;
        d.y = dy;
        if (d.cargo) {
          for (const [k, q] of Object.entries(d.cargo)) addInv(dst.inv, k, q);
        }
        d.cargo = null;
        d.task = null;
        d.state = 'IDLE';
      } else {
        d.x += ((dx - d.x) / dist) * spd * dt;
        d.y += ((dy - d.y) / dist) * spd * dt;
      }
    }
  }
}
