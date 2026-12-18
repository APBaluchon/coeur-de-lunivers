import { BUILDINGS } from '../data/buildings.js?v=119';
import { State } from '../core/state.js?v=119';
import { placeGhost, cancelGhost, getAt } from './entities.js?v=119';
import { placeSorterGhost } from './sorters.js?v=119';

const MAX_HISTORY = 40;
const undoByPlanet = new Map();
const redoByPlanet = new Map();

let activeBatch = null;
let replaying = false;

function getStacks(planetId = State.activePlanetId) {
  if (!undoByPlanet.has(planetId)) undoByPlanet.set(planetId, []);
  if (!redoByPlanet.has(planetId)) redoByPlanet.set(planetId, []);
  return { undo: undoByPlanet.get(planetId), redo: redoByPlanet.get(planetId) };
}

export function clearAllHistory() {
  undoByPlanet.clear();
  redoByPlanet.clear();
  activeBatch = null;
  replaying = false;
}

export function captureEntityBpMeta(e) {
  if (!e) return null;
  return {
    recipeId: e.recipeId || null,
    filter: e.filter || null,
    splitPorts: Array.isArray(e.splitPorts) ? [...e.splitPorts] : null,
    splitFilterDir: e.splitFilterDir ?? null,
    orbitalMode: e.orbitalMode || null,
    orbitalItem: e.orbitalItem || null,
    orbitalSendItems: Array.isArray(e.orbitalSendItems) ? [...e.orbitalSendItems] : null,
    orbitalRecvItems: Array.isArray(e.orbitalRecvItems) ? [...e.orbitalRecvItems] : null,
    orbitalSendLimits: e.orbitalSendLimits ? { ...e.orbitalSendLimits } : null,
    orbitalRecvLimits: e.orbitalRecvLimits ? { ...e.orbitalRecvLimits } : null,
    siloMode: e.siloMode || null,
    siloItem: e.siloItem || null,
    siloOfferItems: Array.isArray(e.siloOfferItems) ? [...e.siloOfferItems] : null,
    siloRequestItems: Array.isArray(e.siloRequestItems) ? [...e.siloRequestItems] : null,
    siloReqLimits: e.siloReqLimits ? { ...e.siloReqLimits } : null,
    siloMaxCap: e.siloMaxCap ?? null,
    droneMinBatch: e.droneMinBatch ?? null,
    siloTarget: e.siloTarget || null
  };
}

export function beginUndoBatch(label = 'Action') {
  if (replaying) return;
  if (activeBatch) {
    // Nested batch: keep outer batch active
    activeBatch.depth++;
    return;
  }
  activeBatch = { label, ops: [], depth: 1, planetId: State.activePlanetId };
}

export function endUndoBatch() {
  if (replaying || !activeBatch) return;
  activeBatch.depth--;
  if (activeBatch.depth > 0) return;
  const batch = activeBatch;
  activeBatch = null;
  if (batch.ops.length === 0) return;
  const { undo, redo } = getStacks(batch.planetId);
  undo.push({ label: batch.label, ops: batch.ops });
  if (undo.length > MAX_HISTORY) undo.shift();
  redo.length = 0;
}

export function recordHistoryOp(op, fallbackLabel = 'Action') {
  if (replaying) return;
  if (activeBatch) {
    activeBatch.ops.push(op);
    return;
  }
  const { undo, redo } = getStacks(State.activePlanetId);
  undo.push({ label: fallbackLabel, ops: [op] });
  if (undo.length > MAX_HISTORY) undo.shift();
  redo.length = 0;
}

function findGhostAt(x, y, type) {
  for (const g of State.ghosts.values()) {
    if (!g.isSorterGhost && g.x === x && g.y === y && (!type || g.type === type)) return g;
  }
  return null;
}

function findSorterGhost(fromX, fromY, toX, toY) {
  for (const g of State.ghosts.values()) {
    if (g.isSorterGhost && g.fromX === fromX && g.fromY === fromY && g.toX === toX && g.toY === toY) return g;
  }
  return null;
}

function findSorterBySpan(fromX, fromY, toX, toY) {
  for (const s of State.sorters.values()) {
    if (s.fromX === fromX && s.fromY === fromY && s.toX === toX && s.toY === toY) return s;
  }
  return null;
}

function applyOpUndo(op) {
  if (op.kind === 'place_ghost') {
    const g = State.ghosts.get(op.ghostId) || findGhostAt(op.x, op.y, op.type);
    if (g) {
      cancelGhost(g);
      return true;
    }
    const e = getAt(op.x, op.y);
    if (e && e.x === op.x && e.y === op.y && e.type !== 'hub' && !e.deconReq) {
      e.deconReq = true;
      return true;
    }
    return false;
  }

  if (op.kind === 'place_sorter_ghost') {
    const g = State.ghosts.get(op.ghostId) || findSorterGhost(op.fromX, op.fromY, op.toX, op.toY);
    if (g) {
      cancelGhost(g);
      return true;
    }
    const s = findSorterBySpan(op.fromX, op.fromY, op.toX, op.toY);
    if (s && !s.deconReq) {
      s.deconReq = true;
      return true;
    }
    return false;
  }

  if (op.kind === 'decon_entity') {
    const e = State.entities.get(op.entityId) || getAt(op.x, op.y);
    if (e && e.x === op.x && e.y === op.y && e.type === op.type && e.deconReq) {
      e.deconReq = false;
      return true;
    }
    if (!e && BUILDINGS[op.type]?.unlocked) {
      return placeGhost(op.type, op.x, op.y, op.dir, op.bpMeta);
    }
    return false;
  }

  if (op.kind === 'decon_sorter') {
    const s = State.sorters.get(op.sorterId) || findSorterBySpan(op.fromX, op.fromY, op.toX, op.toY);
    if (s && s.deconReq) {
      s.deconReq = false;
      return true;
    }
    if (!s && BUILDINGS[op.type]?.unlocked) {
      return placeSorterGhost(op.type, op.fromX, op.fromY, op.toX, op.toY, op.filter, true);
    }
    return false;
  }

  if (op.kind === 'cancel_ghost') {
    if (op.isSorterGhost) {
      return placeSorterGhost(op.type, op.fromX, op.fromY, op.toX, op.toY, op.filter, true);
    }
    return placeGhost(op.type, op.x, op.y, op.dir, op.bpMeta);
  }

  return false;
}

function applyOpRedo(op) {
  if (op.kind === 'place_ghost') {
    const e = getAt(op.x, op.y);
    if (e && e.x === op.x && e.y === op.y && e.type === op.type && e.deconReq) {
      e.deconReq = false;
      return true;
    }
    return placeGhost(op.type, op.x, op.y, op.dir, op.bpMeta);
  }

  if (op.kind === 'place_sorter_ghost') {
    const s = findSorterBySpan(op.fromX, op.fromY, op.toX, op.toY);
    if (s && s.deconReq) {
      s.deconReq = false;
      return true;
    }
    return placeSorterGhost(op.type, op.fromX, op.fromY, op.toX, op.toY, op.filter, true);
  }

  if (op.kind === 'decon_entity') {
    const e = State.entities.get(op.entityId) || getAt(op.x, op.y);
    if (e && e.type !== 'hub' && !e.deconReq) {
      e.deconReq = true;
      return true;
    }
    const g = findGhostAt(op.x, op.y, op.type);
    if (g) {
      cancelGhost(g);
      return true;
    }
    return false;
  }

  if (op.kind === 'decon_sorter') {
    const s = State.sorters.get(op.sorterId) || findSorterBySpan(op.fromX, op.fromY, op.toX, op.toY);
    if (s && !s.deconReq) {
      s.deconReq = true;
      return true;
    }
    const g = findSorterGhost(op.fromX, op.fromY, op.toX, op.toY);
    if (g) {
      cancelGhost(g);
      return true;
    }
    return false;
  }

  if (op.kind === 'cancel_ghost') {
    const g = op.isSorterGhost
      ? findSorterGhost(op.fromX, op.fromY, op.toX, op.toY)
      : findGhostAt(op.x, op.y, op.type);
    if (g) {
      cancelGhost(g);
      return true;
    }
    return false;
  }

  return false;
}

export function undoAction() {
  const { undo, redo } = getStacks(State.activePlanetId);
  if (undo.length === 0) return { ok: false, label: null };
  const batch = undo.pop();
  replaying = true;
  let changed = 0;
  try {
    for (let i = batch.ops.length - 1; i >= 0; i--) {
      if (applyOpUndo(batch.ops[i])) changed++;
    }
  } finally {
    replaying = false;
  }
  redo.push(batch);
  return { ok: changed > 0, label: batch.label, count: changed };
}

export function redoAction() {
  const { undo, redo } = getStacks(State.activePlanetId);
  if (redo.length === 0) return { ok: false, label: null };
  const batch = redo.pop();
  replaying = true;
  let changed = 0;
  try {
    for (let i = 0; i < batch.ops.length; i++) {
      if (applyOpRedo(batch.ops[i])) changed++;
    }
  } finally {
    replaying = false;
  }
  undo.push(batch);
  return { ok: changed > 0, label: batch.label, count: changed };
}
