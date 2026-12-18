import { AMBIENT_TEMP, WORLD_R } from '../data/constants.js?v=120';
import { isLiquidResource } from '../data/items.js?v=120';
import {
  BUILDINGS, getFamily,
  isBeltType, isSorterType, isMinerType, isPumpType, isFurnaceType, isAssemblerType, isChemPlantType
} from '../data/buildings.js?v=120';
import { keyXY } from '../core/math.js?v=120';
import { State } from '../core/state.js?v=120';
import { recordHistoryOp } from './history.js?v=120';
import { findAnomalyAt } from './anomalies.js?v=120';

let onEntityRemovedHandler = null;

export function setOnEntityRemoved(fn) {
  onEntityRemovedHandler = fn;
}

export function getHub() {
  return State.entities.get(State.hubId);
}

export function makeDefaultSplitterPorts(dir = 1) {
  const ports = ['out', 'out', 'out', 'out'];
  ports[(dir + 2) % 4] = 'in';
  return ports;
}

export function getSplitterPorts(ent) {
  if (!ent) return ['out', 'out', 'in', 'out'];
  if (!Array.isArray(ent.splitPorts) || ent.splitPorts.length !== 4) {
    ent.splitPorts = makeDefaultSplitterPorts(ent.dir ?? 1);
  }
  return ent.splitPorts;
}

export function createEntity(type, x, y, dir = 0) {
  const def = BUILDINGS[type];
  const id = State.nextId++;
  const ent = {
    id, type, x, y, dir, size: def.size,
    deconReq: false, paused: false, powered: true, temp: AMBIENT_TEMP,
    inv: {}, outInv: {},
    recipeId: isFurnaceType(type) ? 'r_fe' : isAssemblerType(type) ? 'r_gear' : isChemPlantType(type) ? 'r_h2cell' : null,
    recipeAuto: isFurnaceType(type),
    progress: 0, prodProgress: 0, fuel: 0, active: false, eff: 1.0,
    modules: [],
    filter: null, cd: 0, animT: 0, rr: 0, animFromDir: (dir + 2) % 4, animToSelf: false, animItem: null,
    items: isBeltType(type) ? [] : null,
    underBelt: null,
    lanes: type === 'bridge' ? { ns: { dir: 2, items: [] }, ew: { dir: 1, items: [] } } : null,
    bridgeTier: type === 'bridge' ? 1 : 0,
    splitterQueue: type === 'splitter' ? [] : null,
    splitIdx: 0,
    splitPorts: type === 'splitter' ? makeDefaultSplitterPorts(dir) : null,
    splitFilterDir: null,
    chargeMJ: type === 'accumulator' ? 0 : 0,
    chargeRateMW: 0,
    orbitalMode: type === 'orbital_hub' ? 'send' : null,
    orbitalItem: null,
    orbitalSendItems: type === 'orbital_hub' ? [] : null,
    orbitalRecvItems: type === 'orbital_hub' ? [] : null,
    orbitalSendLimits: type === 'orbital_hub' ? {} : null,
    orbitalRecvLimits: type === 'orbital_hub' ? {} : null,
    orbitalCd: 0,
    cargoCount: type === 'orbital_hub' ? 0 : 0,
    fuelInv: type === 'orbital_hub' ? {} : null,
    orbitalBatch: type === 'orbital_hub' ? (def.batchSize || 25) : 0,
    orbitalStatus: type === 'orbital_hub' ? 'Configure des ressources en Envoi / Réception' : '',
    siloMode: type === 'silo' ? 'storage' : null,
    siloItem: null,
    siloOfferItems: type === 'silo' ? [] : null,
    siloRequestItems: type === 'silo' ? [] : null,
    siloReqLimits: type === 'silo' ? {} : null,
    siloMaxCap: null,
    droneMinBatch: null,
    siloTarget: type === 'silo' ? 50 : 0
  };
  State.entities.set(id, ent);
  for (let dy = 0; dy < def.size; dy++) {
    for (let dx = 0; dx < def.size; dx++) {
      State.grid.set(keyXY(x + dx, y + dy), id);
    }
  }
  return ent;
}

export function removeEntity(ent) {
  for (let dy = 0; dy < ent.size; dy++) {
    for (let dx = 0; dx < ent.size; dx++) {
      State.grid.delete(keyXY(ent.x + dx, ent.y + dy));
    }
  }
  State.entities.delete(ent.id);
  if (State.selectedId === ent.id) {
    State.selectedId = null;
    if (onEntityRemovedHandler) onEntityRemovedHandler(ent);
  }
}

export function getAt(tx, ty) {
  const id = State.grid.get(keyXY(tx, ty));
  return id ? State.entities.get(id) : null;
}

export function isInPlaceUpgrade(type, tx, ty) {
  const def = BUILDINGS[type];
  const ex = getAt(tx, ty);
  if (!ex || ex.x !== tx || ex.y !== ty || ex.size !== def.size) return false;
  if (isBeltType(type) && ex.type === 'bridge') {
    return (def.tier || 1) > (ex.bridgeTier || 1);
  }
  if (getFamily(type) !== getFamily(ex.type)) return false;
  return (def.tier || 0) > (BUILDINGS[ex.type].tier || 0);
}

export function canPlace(type, tx, ty, dir = State.toolDir) {
  const def = BUILDINGS[type];
  if (!def || !def.buildable || !def.unlocked || isSorterType(type)) return false;

  const upgradeTarget = isInPlaceUpgrade(type, tx, ty) ? getAt(tx, ty) : null;

  for (let dy = 0; dy < def.size; dy++) {
    for (let dx = 0; dx < def.size; dx++) {
      const x = tx + dx;
      const y = ty + dy;
      if (Math.abs(x) >= WORLD_R || Math.abs(y) >= WORLD_R) return false;
      if (findAnomalyAt(x, y)) return false;
      if (State.ghostGrid.has(keyXY(x, y))) return false;
      const ex = getAt(x, y);
      if (ex) {
        if (upgradeTarget && ex.id === upgradeTarget.id) continue;
        if (isBeltType(type) && isBeltType(ex.type) && (ex.dir % 2 !== dir % 2)) return true;
        return false;
      }
    }
  }
  if (isMinerType(type)) {
    for (let dy = 0; dy < 2; dy++) {
      for (let dx = 0; dx < 2; dx++) {
        const ore = State.ores.get(keyXY(tx + dx, ty + dy));
        if (ore && !isLiquidResource(ore.type)) return true;
      }
    }
    return false;
  }
  if (isPumpType(type)) {
    for (let dy = 0; dy < 2; dy++) {
      for (let dx = 0; dx < 2; dx++) {
        const ore = State.ores.get(keyXY(tx + dx, ty + dy));
        if (ore && isLiquidResource(ore.type)) return true;
      }
    }
    return false;
  }
  return true;
}

export function canMoveEntityTo(ent, tx, ty) {
  if (!ent) return { ok: false, reason: 'Bâtiment introuvable' };
  const def = BUILDINGS[ent.type];
  if (!def) return { ok: false, reason: 'Type invalide' };

  for (let dy = 0; dy < ent.size; dy++) {
    for (let dx = 0; dx < ent.size; dx++) {
      const x = tx + dx;
      const y = ty + dy;
      if (Math.abs(x) >= WORLD_R || Math.abs(y) >= WORLD_R) {
        return { ok: false, reason: 'Hors des limites de la carte' };
      }
      if (State.ghostGrid.has(keyXY(x, y))) {
        return { ok: false, reason: 'Emplacement occupé par un chantier' };
      }
      const ex = getAt(x, y);
      if (ex && ex.id !== ent.id) {
        return { ok: false, reason: `Emplacement occupé (${BUILDINGS[ex.type]?.name || ex.type})` };
      }
    }
  }

  if (isMinerType(ent.type)) {
    let okOre = false;
    for (let dy = 0; dy < 2 && !okOre; dy++) {
      for (let dx = 0; dx < 2 && !okOre; dx++) {
        const ore = State.ores.get(keyXY(tx + dx, ty + dy));
        if (ore && !isLiquidResource(ore.type)) okOre = true;
      }
    }
    if (!okOre) return { ok: false, reason: 'Une Foreuse doit reposer sur un gisement solide' };
  } else if (isPumpType(ent.type)) {
    let okLiq = false;
    for (let dy = 0; dy < 2 && !okLiq; dy++) {
      for (let dx = 0; dx < 2 && !okLiq; dx++) {
        const ore = State.ores.get(keyXY(tx + dx, ty + dy));
        if (ore && isLiquidResource(ore.type)) okLiq = true;
      }
    }
    if (!okLiq) return { ok: false, reason: 'Une Pompe doit reposer sur un gisement liquide (Eau / Pétrole)' };
  }

  return { ok: true, reason: '' };
}

export function moveEntity(ent, tx, ty, newDir = ent?.dir ?? 0) {
  const check = canMoveEntityTo(ent, tx, ty);
  if (!check.ok) return false;

  // Remove old grid tiles
  for (let dy = 0; dy < ent.size; dy++) {
    for (let dx = 0; dx < ent.size; dx++) {
      const k = keyXY(ent.x + dx, ent.y + dy);
      if (State.grid.get(k) === ent.id) State.grid.delete(k);
    }
  }

  const oldDir = ent.dir || 0;
  ent.x = tx;
  ent.y = ty;
  ent.dir = newDir;
  if (ent.type === 'splitter' && Array.isArray(ent.splitPorts) && newDir !== oldDir) {
    const delta = ((newDir - oldDir) % 4 + 4) % 4;
    const nextPorts = ['out', 'out', 'out', 'out'];
    for (let d = 0; d < 4; d++) nextPorts[(d + delta) % 4] = ent.splitPorts[d];
    ent.splitPorts = nextPorts;
    if (ent.splitFilterDir !== null && ent.splitFilterDir !== undefined) {
      ent.splitFilterDir = (ent.splitFilterDir + delta) % 4;
    }
  }

  // Register new grid tiles
  for (let dy = 0; dy < ent.size; dy++) {
    for (let dx = 0; dx < ent.size; dx++) {
      State.grid.set(keyXY(tx + dx, ty + dy), ent.id);
    }
  }
  return true;
}

export function placeGhost(type, tx, ty, dir, bpMeta = null) {
  if (!canPlace(type, tx, ty, dir)) return false;

  let finalType = type;
  const ex = getAt(tx, ty);
  let upgradeFromId = null;
  let upgradeBridgeTier = null;
  let bridgeTier = null;

  if (isInPlaceUpgrade(type, tx, ty)) {
    upgradeFromId = ex.id;
    if (ex.type === 'bridge' && isBeltType(type)) {
      upgradeBridgeTier = BUILDINGS[type].tier || 2;
    }
  } else if (isBeltType(type) && ex && isBeltType(ex.type) && (ex.dir % 2 !== dir % 2)) {
    finalType = 'bridge';
    bridgeTier = Math.max(BUILDINGS[type].tier || 1, BUILDINGS[ex.type].tier || 1);
  }

  const id = State.nextId++;
  const g = {
    id,
    type: finalType,
    x: tx,
    y: ty,
    dir: upgradeFromId ? ex.dir : dir,
    size: BUILDINGS[finalType].size,
    droneId: null,
    replacesId: ex ? ex.id : null,
    extraDir: ex ? ex.dir : null,
    upgradeFromId,
    upgradeBridgeTier,
    bridgeTier,
    bpMeta: bpMeta || null
  };
  State.ghosts.set(id, g);
  for (let dy = 0; dy < g.size; dy++) {
    for (let dx = 0; dx < g.size; dx++) {
      State.ghostGrid.set(keyXY(tx + dx, ty + dy), id);
    }
  }
  if (!upgradeFromId) {
    recordHistoryOp({
      kind: 'place_ghost',
      ghostId: id,
      type: finalType,
      x: tx,
      y: ty,
      dir: g.dir,
      bpMeta: bpMeta || null
    }, `Construction ${BUILDINGS[finalType]?.name || finalType}`);
  }
  return true;
}

export function cancelGhost(g) {
  if (!g.isSorterGhost) {
    for (let dy = 0; dy < g.size; dy++) {
      for (let dx = 0; dx < g.size; dx++) {
        State.ghostGrid.delete(keyXY(g.x + dx, g.y + dy));
      }
    }
  }
  State.ghosts.delete(g.id);
}

/**
 * Ensures a Silo Local has multi-item offer/request arrays, migrating legacy single-item saves.
 */
export function ensureSiloLogistics(e) {
  if (!e || e.type !== 'silo') return { offer: [], request: [], reqLimits: {} };
  if (!Array.isArray(e.siloOfferItems)) {
    e.siloOfferItems = (e.siloMode === 'offer' && e.siloItem) ? [e.siloItem] : [];
  }
  if (!Array.isArray(e.siloRequestItems)) {
    e.siloRequestItems = (e.siloMode === 'request' && e.siloItem) ? [e.siloItem] : [];
  }
  if (!e.siloReqLimits || typeof e.siloReqLimits !== 'object') e.siloReqLimits = {};
  const hasOff = e.siloOfferItems.length > 0;
  const hasReq = e.siloRequestItems.length > 0;
  e.siloMode = hasOff && hasReq ? 'both' : hasOff ? 'offer' : hasReq ? 'request' : 'storage';
  return { offer: e.siloOfferItems, request: e.siloRequestItems, reqLimits: e.siloReqLimits };
}

export function getSiloItemLimit(e, itemId) {
  if (!e) return 50;
  const { reqLimits } = ensureSiloLogistics(e);
  const v = Number(reqLimits[itemId]);
  return Number.isFinite(v) && v >= 1 ? Math.round(v) : (e.siloTarget || 50);
}

export function setSiloItemLimit(e, itemId, qty, maxCap = 750) {
  if (!e || e.type !== 'silo' || !itemId) return;
  const { reqLimits } = ensureSiloLogistics(e);
  const n = Math.max(1, Math.min(maxCap, Math.round(Number(qty) || 1)));
  reqLimits[itemId] = n;
}

export function getEffectiveSiloCap(e, fullCap = 500) {
  if (!e || e.type !== 'silo') return fullCap;
  const v = Number(e.siloMaxCap);
  if (Number.isFinite(v) && v >= 10) return Math.min(fullCap, Math.round(v));
  return fullCap;
}

export function setSiloMaxCap(e, qty, fullCap = 500) {
  if (!e || e.type !== 'silo') return;
  const n = Math.max(10, Math.min(fullCap, Math.round(Number(qty) || fullCap)));
  e.siloMaxCap = n >= fullCap ? null : n;
}

export function getDroneMinBatch(e, defaultBatch = 5) {
  if (!e) return defaultBatch;
  const v = Number(e.droneMinBatch);
  return Number.isFinite(v) && v >= 1 ? Math.round(v) : defaultBatch;
}

export function setDroneMinBatch(e, qty) {
  if (!e) return;
  e.droneMinBatch = Math.max(1, Math.min(100, Math.round(Number(qty) || 1)));
}

export function toggleSiloItem(e, dir, itemId) {
  if (!e || e.type !== 'silo' || !itemId) return;
  const { offer, request } = ensureSiloLogistics(e);
  const target = dir === 'offer' ? offer : request;
  const other = dir === 'offer' ? request : offer;
  const idx = target.indexOf(itemId);
  if (idx >= 0) {
    target.splice(idx, 1);
  } else {
    target.push(itemId);
    const oIdx = other.indexOf(itemId);
    if (oIdx >= 0) other.splice(oIdx, 1);
  }
  ensureSiloLogistics(e);
}

/**
 * Ensures a Hub has multi-item request arrays + per-item target caps for Cargo Drones.
 */
export function ensureHubLogistics(e) {
  if (!e || e.type !== 'hub') return { request: [], reqLimits: {} };
  if (!Array.isArray(e.hubRequestItems)) e.hubRequestItems = [];
  if (!e.hubReqLimits || typeof e.hubReqLimits !== 'object') e.hubReqLimits = {};
  return { request: e.hubRequestItems, reqLimits: e.hubReqLimits };
}

export function getHubItemLimit(e, itemId) {
  if (!e) return 100;
  const { reqLimits } = ensureHubLogistics(e);
  const v = Number(reqLimits[itemId]);
  return Number.isFinite(v) && v >= 1 ? Math.round(v) : 100;
}

export function setHubItemLimit(e, itemId, qty, maxCap = 5000) {
  if (!e || e.type !== 'hub' || !itemId) return;
  const { reqLimits } = ensureHubLogistics(e);
  const n = Math.max(1, Math.min(maxCap, Math.round(Number(qty) || 1)));
  reqLimits[itemId] = n;
}

export function toggleHubRequestItem(e, itemId) {
  if (!e || e.type !== 'hub' || !itemId) return;
  const { request } = ensureHubLogistics(e);
  const idx = request.indexOf(itemId);
  if (idx >= 0) request.splice(idx, 1);
  else request.push(itemId);
}

/**
 * Ensures a Relais Orbital has per-item Local (Planète) & Orbital (Espace) modes,
 * migrating legacy orbitalSendItems / orbitalRecvItems / orbitalItem saves cleanly.
 * Each item in e.orbitalConfig[itemId] has:
 *   { local: 'storage'|'offer'|'demand', orbital: 'storage'|'offer'|'demand', limit: number }
 */
export function ensureOrbitalLogistics(e) {
  if (!e || e.type !== 'orbital_hub') {
    return { config: {}, items: [], send: [], recv: [], localOffer: [], localDemand: [], sendLimits: {}, recvLimits: {} };
  }
  const defLimit = Math.max((e.orbitalBatch || 25) * 2, 50);

  if (!e.orbitalConfig || typeof e.orbitalConfig !== 'object') {
    e.orbitalConfig = {};
    const legacySend = Array.isArray(e.orbitalSendItems)
      ? e.orbitalSendItems
      : (e.orbitalMode !== 'recv' && e.orbitalItem ? [e.orbitalItem] : []);
    const legacyRecv = Array.isArray(e.orbitalRecvItems)
      ? e.orbitalRecvItems
      : (e.orbitalMode === 'recv' && e.orbitalItem ? [e.orbitalItem] : []);
    for (const k of legacySend) {
      if (!k) continue;
      const lim = Number(e.orbitalSendLimits?.[k]);
      e.orbitalConfig[k] = {
        local: 'demand',
        orbital: 'offer',
        limit: Number.isFinite(lim) && lim >= 1 ? Math.round(lim) : defLimit
      };
    }
    for (const k of legacyRecv) {
      if (!k) continue;
      const lim = Number(e.orbitalRecvLimits?.[k]);
      e.orbitalConfig[k] = {
        local: 'offer',
        orbital: 'demand',
        limit: Number.isFinite(lim) && lim >= 1 ? Math.round(lim) : defLimit
      };
    }
  }

  const validMode = m => (m === 'offer' || m === 'demand' ? m : 'storage');
  const send = [];
  const recv = [];
  const localOffer = [];
  const localDemand = [];
  const sendLimits = {};
  const recvLimits = {};
  const items = Object.keys(e.orbitalConfig);

  for (const k of items) {
    const cfg = e.orbitalConfig[k];
    if (!cfg || typeof cfg !== 'object') {
      delete e.orbitalConfig[k];
      continue;
    }
    cfg.local = validMode(cfg.local);
    cfg.orbital = validMode(cfg.orbital);
    cfg.limit = Number.isFinite(Number(cfg.limit)) && Number(cfg.limit) >= 1 ? Math.round(Number(cfg.limit)) : defLimit;
    if (cfg.orbital === 'offer') {
      send.push(k);
      sendLimits[k] = cfg.limit;
    } else if (cfg.orbital === 'demand') {
      recv.push(k);
      recvLimits[k] = cfg.limit;
    }
    if (cfg.local === 'offer') localOffer.push(k);
    else if (cfg.local === 'demand') localDemand.push(k);
  }

  e.orbitalSendItems = send;
  e.orbitalRecvItems = recv;
  e.orbitalSendLimits = sendLimits;
  e.orbitalRecvLimits = recvLimits;
  const hasSend = send.length > 0;
  const hasRecv = recv.length > 0;
  e.orbitalMode = hasSend && hasRecv ? 'both' : hasRecv ? 'recv' : hasSend ? 'send' : 'idle';

  return {
    config: e.orbitalConfig,
    items: Object.keys(e.orbitalConfig),
    send,
    recv,
    localOffer,
    localDemand,
    sendLimits,
    recvLimits
  };
}

export function getOrbitalItemLimit(e, dir, itemId) {
  if (!e) return 50;
  const { config } = ensureOrbitalLogistics(e);
  const cfg = config[itemId];
  if (cfg && Number.isFinite(cfg.limit) && cfg.limit >= 1) return Math.round(cfg.limit);
  return Math.max((e.orbitalBatch || 25) * 2, 50);
}

export function setOrbitalItemLimit(e, dir, itemId, qty, maxCap = 250) {
  if (!e || e.type !== 'orbital_hub' || !itemId) return;
  const { config } = ensureOrbitalLogistics(e);
  const n = Math.max(1, Math.min(maxCap, Math.round(Number(qty) || 1)));
  if (!config[itemId]) {
    config[itemId] = {
      local: dir === 'recv' ? 'offer' : 'demand',
      orbital: dir === 'recv' ? 'demand' : 'offer',
      limit: n
    };
  } else {
    config[itemId].limit = n;
  }
  ensureOrbitalLogistics(e);
}

export function setOrbitalItemMode(e, itemId, scope, mode) {
  if (!e || e.type !== 'orbital_hub' || !itemId) return;
  const { config } = ensureOrbitalLogistics(e);
  const clean = (mode === 'offer' || mode === 'demand') ? mode : 'storage';
  if (!config[itemId]) {
    config[itemId] = {
      local: 'storage',
      orbital: 'storage',
      limit: Math.max((e.orbitalBatch || 25) * 2, 50)
    };
  }
  if (scope === 'local') config[itemId].local = clean;
  else if (scope === 'orbital') config[itemId].orbital = clean;
  ensureOrbitalLogistics(e);
}

export function removeOrbitalItem(e, itemId) {
  if (!e || e.type !== 'orbital_hub' || !itemId) return;
  const { config } = ensureOrbitalLogistics(e);
  delete config[itemId];
  ensureOrbitalLogistics(e);
}

export function toggleOrbitalItem(e, dir, itemId) {
  if (!e || e.type !== 'orbital_hub' || !itemId) return;
  const { config } = ensureOrbitalLogistics(e);
  if (config[itemId]) {
    delete config[itemId];
  } else {
    const defLimit = Math.max((e.orbitalBatch || 25) * 2, 50);
    if (dir === 'recv' || dir === 'import') {
      config[itemId] = { local: 'offer', orbital: 'demand', limit: defLimit };
    } else if (dir === 'local') {
      config[itemId] = { local: 'offer', orbital: 'storage', limit: defLimit };
    } else {
      config[itemId] = { local: 'demand', orbital: 'offer', limit: defLimit };
    }
  }
  ensureOrbitalLogistics(e);
}
