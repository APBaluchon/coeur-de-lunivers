import { DX, DY, FIXED_DT } from '../data/constants.js?v=121';
import { ITEMS } from '../data/items.js?v=121';
import { BUILDINGS, isBeltType } from '../data/buildings.js?v=121';
import { RECIPES } from '../data/recipes.js?v=121';
import { keyXY } from '../core/math.js?v=121';
import { State } from '../core/state.js?v=121';
import { getHub, getAt, placeGhost, cancelGhost, getSplitterPorts } from './entities.js?v=121';
import { addInv, subInv } from './inventory.js?v=121';
import { recordProd, recordCons } from './prodStats.js?v=121';

export function getBeltLaneInfo(ent) {
  if (!ent) return null;
  if (isBeltType(ent.type)) return { dir: ent.dir, items: ent.items };
  if (ent.underBelt) return { dir: ent.underBelt.dir, items: ent.underBelt.items };
  return null;
}

/**
 * Returns the side direction (0..3) from which a belt bends 90° into `ent`,
 * or -1 when `ent` is a straight belt (solid side rails).
 * Shared by simulation, line selection, and renderer so physics always matches visual rails.
 */
export function getBeltCurveIncomingDir(ent) {
  const lane = getBeltLaneInfo(ent);
  if (!lane) return -1;
  const dir = lane.dir;
  const backDir = (dir + 2) % 4;

  const backNb = getAt(ent.x + DX[backDir], ent.y + DY[backDir]);
  if (backNb) {
    const backLane = getBeltLaneInfo(backNb);
    if (backLane && backLane.dir === dir) return -1;
    if (backNb.type === 'bridge') {
      const bLane = backDir % 2 === 0 ? backNb.lanes.ns : backNb.lanes.ew;
      if (bLane.dir === dir) return -1;
    }
  }

  let incoming = -1;
  for (let d = 0; d < 4; d++) {
    if (d === dir || d === backDir) continue;
    const nb = getAt(ent.x + DX[d], ent.y + DY[d]);
    if (!nb) continue;
    const nbLane = getBeltLaneInfo(nb);
    const feedsHere =
      (nbLane && nbLane.dir === (d + 2) % 4) ||
      (nb.type === 'bridge' && ((d % 2 === 0 ? nb.lanes.ns.dir : nb.lanes.ew.dir) === (d + 2) % 4));
    if (feedsHere) {
      if (incoming !== -1) return -1;
      incoming = d;
    }
  }
  return incoming;
}

/**
 * True iff a belt/bridge moving in `dir` can legally push items into adjacent tile `next`:
 * - Straight continuation (`next.dir === dir`)
 * - Bridge on the matching axis (without colliding head-on with opposite items)
 * - Perpendicular belt ONLY if `next` actually curves 90° to accept this side (never through a solid side rail!)
 * - Never head-on into an opposing belt (`next.dir === (dir + 2) % 4`).
 */
export function canBeltFlowInto(dir, next) {
  if (!next) return false;
  if (next.type === 'bridge') {
    const l = dir % 2 === 0 ? next.lanes.ns : next.lanes.ew;
    return l.items.length === 0 || l.dir === dir;
  }
  if (next.type === 'splitter') {
    const entrySide = (dir + 2) % 4;
    return getSplitterPorts(next)[entrySide] === 'in';
  }
  const nextLane = getBeltLaneInfo(next);
  if (!nextLane) return false;
  if (nextLane.dir === dir) return true;
  if (nextLane.dir === (dir + 2) % 4) return false;
  return getBeltCurveIncomingDir(next) === (dir + 2) % 4;
}

export function collectBeltLineEntities(startEnt) {
  if (!getBeltLaneInfo(startEnt)) return [];
  const visited = new Set([startEnt.id]);
  const list = [];
  const queue = [startEnt];

  while (queue.length && visited.size < 256) {
    const cur = queue.shift();
    const lane = getBeltLaneInfo(cur);
    if (!lane) continue;
    list.push(cur);

    const fwd = getAt(cur.x + DX[lane.dir], cur.y + DY[lane.dir]);
    if (fwd && !visited.has(fwd.id) && getBeltLaneInfo(fwd) && canBeltFlowInto(lane.dir, fwd)) {
      visited.add(fwd.id);
      queue.push(fwd);
    }

    for (let d = 0; d < 4; d++) {
      const nb = getAt(cur.x + DX[d], cur.y + DY[d]);
      if (!nb || visited.has(nb.id)) continue;
      const nbLane = getBeltLaneInfo(nb);
      if (nbLane && nbLane.dir === (d + 2) % 4 && canBeltFlowInto(nbLane.dir, cur)) {
        visited.add(nb.id);
        queue.push(nb);
      }
    }
  }
  return list;
}

function pullFromArray(arr, itemId, maxQty) {
  let taken = 0;
  for (let i = arr.length - 1; i >= 0 && taken < maxQty; i--) {
    if (arr[i].item === itemId) {
      arr.splice(i, 1);
      taken++;
    }
  }
  return taken;
}

function pullFromPoolObj(obj, itemId, maxQty) {
  if (!obj) return 0;
  const avail = obj[itemId] || 0;
  const take = Math.min(avail, maxQty);
  if (take > 0) subInv(obj, itemId, take);
  return take;
}

export function takeToHub(entityId, pool, itemId, qty = 1) {
  const ent = State.entities.get(entityId);
  const hub = getHub();
  if (!ent || !hub || ent.id === hub.id || !itemId || qty <= 0) return 0;

  let moved = 0;
  if (pool === 'inv') {
    moved = pullFromPoolObj(ent.inv, itemId, qty);
  } else if (pool === 'outInv') {
    moved = pullFromPoolObj(ent.outInv, itemId, qty);
  } else if (pool === 'any') {
    moved += pullFromPoolObj(ent.inv, itemId, qty);
    if (moved < qty) moved += pullFromPoolObj(ent.outInv, itemId, qty - moved);
  } else if (pool === 'belt_tile') {
    const lane = getBeltLaneInfo(ent);
    if (lane) moved = pullFromArray(lane.items, itemId, qty);
  } else if (pool === 'belt_line') {
    const line = collectBeltLineEntities(ent);
    for (const seg of line) {
      if (moved >= qty) break;
      const lane = getBeltLaneInfo(seg);
      if (lane) moved += pullFromArray(lane.items, itemId, qty - moved);
    }
  } else if (pool === 'bridge_ns' && ent.lanes?.ns) {
    moved = pullFromArray(ent.lanes.ns.items, itemId, qty);
  } else if (pool === 'bridge_ew' && ent.lanes?.ew) {
    moved = pullFromArray(ent.lanes.ew.items, itemId, qty);
  }

  if (moved > 0) {
    addInv(hub.inv, itemId, moved);
    const col = ITEMS[itemId]?.hi || '#ededf0';
    for (let i = 0; i < Math.min(6, 2 + moved); i++) {
      State.particles.push({
        x: ent.x + ent.size / 2,
        y: ent.y + ent.size / 2,
        vx: (Math.random() - 0.5) * 4,
        vy: (Math.random() - 0.5) * 4,
        life: 0.25,
        col,
        sz: 2
      });
    }
  }
  return moved;
}

export function handMine(tx, ty) {
  const k = keyXY(tx, ty);
  const ore = State.ores.get(k);
  const hub = getHub();
  if (!ore || !hub) return { ok: false };

  addInv(hub.inv, ore.type, 1);
  const p = State.planets.get(State.activePlanetId);
  if (p?.prodStats) recordProd(p.prodStats, ore.type, 1, State.tick * FIXED_DT);

  if (Math.random() < State.depletionProb) {
    ore.amount--;
    if (ore.amount <= 0) {
      State.ores.delete(k);
      if (State.selectedOre && State.selectedOre.tx === tx && State.selectedOre.ty === ty) {
        State.selectedOre = null;
      }
    }
  }

  const col = ITEMS[ore.type]?.hi || '#ededf0';
  for (let i = 0; i < 4; i++) {
    State.particles.push({
      x: tx + 0.5,
      y: ty + 0.5,
      vx: (Math.random() - 0.5) * 4.5,
      vy: (Math.random() - 0.5) * 4.5,
      life: 0.28,
      col,
      sz: 2.5
    });
  }

  return { ok: true, type: ore.type, remaining: State.ores.has(k) ? ore.amount : 0 };
}

export function canHandCraft(recipeId) {
  const rec = RECIPES[recipeId];
  const hub = getHub();
  if (!rec || !rec.unlocked || !rec.handcraft || !hub) return false;
  for (const [k, q] of Object.entries(rec.in)) {
    if ((hub.inv[k] || 0) < q) return false;
  }
  return true;
}

export function handCraft(recipeId) {
  if (!canHandCraft(recipeId)) return false;
  const rec = RECIPES[recipeId];
  const hub = getHub();
  const p = State.planets.get(State.activePlanetId);
  const simSec = State.tick * FIXED_DT;
  for (const [k, q] of Object.entries(rec.in)) {
    subInv(hub.inv, k, q);
    if (p?.prodStats) recordCons(p.prodStats, k, q, simSec);
  }
  for (const [k, q] of Object.entries(rec.out)) {
    addInv(hub.inv, k, q);
    if (p?.prodStats) recordProd(p.prodStats, k, q, simSec);
  }
  return true;
}

export function deconLine(entityIds) {
  let count = 0;
  for (const id of entityIds) {
    const e = State.entities.get(id);
    if (e && e.type !== 'hub' && !e.deconReq) {
      e.deconReq = true;
      count++;
    }
  }
  return count;
}

export function cancelConnectedBeltGhosts(startGhost) {
  if (!startGhost || !isBeltType(startGhost.type)) return 0;
  const visited = new Set([startGhost.id]);
  const queue = [startGhost];
  const toCancel = [];

  while (queue.length && visited.size < 256) {
    const cur = queue.shift();
    toCancel.push(cur);
    for (let d = 0; d < 4; d++) {
      const gid = State.ghostGrid.get(keyXY(cur.x + DX[d], cur.y + DY[d]));
      if (!gid || visited.has(gid)) continue;
      const nb = State.ghosts.get(gid);
      if (nb && isBeltType(nb.type)) {
        visited.add(gid);
        queue.push(nb);
      }
    }
  }
  for (const g of toCancel) cancelGhost(g);
  return toCancel.length;
}

export function reverseBeltLine(entityIds) {
  const idSet = new Set(entityIds);
  const ents = entityIds.map(id => State.entities.get(id)).filter(e => e && getBeltLaneInfo(e));
  if (!ents.length) return 0;

  // Compute true topological new directions (handles 90° corners accurately!)
  const newDirs = new Map();
  for (const cur of ents) {
    const lane = getBeltLaneInfo(cur);
    let feederDir = -1;
    for (let d = 0; d < 4; d++) {
      const nb = getAt(cur.x + DX[d], cur.y + DY[d]);
      if (!nb || !idSet.has(nb.id)) continue;
      const nbLane = getBeltLaneInfo(nb);
      if (nbLane && nbLane.dir === (d + 2) % 4) {
        feederDir = d;
        break;
      }
    }
    newDirs.set(cur.id, feederDir !== -1 ? feederDir : (lane.dir + 2) % 4);
  }

  for (const cur of ents) {
    const nextDir = newDirs.get(cur.id);
    if (isBeltType(cur.type)) {
      cur.dir = nextDir;
      for (const it of cur.items) it.pos = Math.max(0.05, Math.min(0.95, 1 - it.pos));
    } else if (cur.underBelt) {
      cur.underBelt.dir = nextDir;
      for (const it of cur.underBelt.items) it.pos = Math.max(0.05, Math.min(0.95, 1 - it.pos));
    }
  }
  return ents.length;
}

export function upgradeBeltLine(entityIds, targetBeltType) {
  const targetDef = BUILDINGS[targetBeltType];
  if (!targetDef || !targetDef.unlocked || !isBeltType(targetBeltType)) return 0;
  let placed = 0;
  for (const id of entityIds) {
    const e = State.entities.get(id);
    if (!e) continue;
    const lane = getBeltLaneInfo(e);
    if (!lane) continue;
    const curType = isBeltType(e.type) ? e.type : e.underBelt.type;
    if ((BUILDINGS[curType]?.tier || 0) < (targetDef.tier || 0)) {
      if (placeGhost(targetBeltType, e.x, e.y, lane.dir)) placed++;
    }
  }
  return placed;
}

export function emptyBeltLineToHub(entityIds) {
  const hub = getHub();
  if (!hub) return 0;
  let total = 0;
  for (const id of entityIds) {
    const e = State.entities.get(id);
    const lane = getBeltLaneInfo(e);
    if (!lane || !lane.items.length) continue;
    for (const it of lane.items) {
      addInv(hub.inv, it.item, 1);
      total++;
    }
    lane.items.length = 0;
  }
  return total;
}
