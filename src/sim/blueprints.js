import { BUILDINGS } from '../data/buildings.js?v=111';
import { State } from '../core/state.js?v=111';
import { placeGhost, canPlace } from './entities.js?v=111';
import { placeSorterGhost } from './sorters.js?v=111';
import { beginUndoBatch, endUndoBatch } from './history.js?v=111';
import { SFX } from '../audio/sfx.js?v=111';

/**
 * Captures a set of entities & point-to-point sorters into a normalized Blueprint.
 */
export function copySelectionToBlueprint(entityIds = [], sorterIds = []) {
  const ents = [];
  const entIdSet = new Set();
  for (const id of entityIds) {
    const e = State.entities.get(id);
    if (!e || e.type === 'hub' || !BUILDINGS[e.type]?.buildable) continue;
    ents.push(e);
    entIdSet.add(e.id);
  }

  // Gather explicitly selected sorters + any sorter fully inside the selected bounding box
  const sorterMap = new Map();
  for (const sid of sorterIds) {
    const s = State.sorters.get(sid);
    if (s) sorterMap.set(s.id, s);
  }

  if (ents.length === 0 && sorterMap.size === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const e of ents) {
    minX = Math.min(minX, e.x);
    minY = Math.min(minY, e.y);
    maxX = Math.max(maxX, e.x + e.size - 1);
    maxY = Math.max(maxY, e.y + e.size - 1);
  }
  for (const s of sorterMap.values()) {
    minX = Math.min(minX, s.fromX, s.toX);
    minY = Math.min(minY, s.fromY, s.toY);
    maxX = Math.max(maxX, s.fromX, s.toX);
    maxY = Math.max(maxY, s.fromY, s.toY);
  }

  // Also auto-include any sorters whose BOTH endpoints lie inside the selected entities' bbox
  if (ents.length > 0) {
    for (const s of State.sorters.values()) {
      if (sorterMap.has(s.id)) continue;
      const inBox = (x, y) => x >= minX && x <= maxX && y >= minY && y <= maxY;
      if (inBox(s.fromX, s.fromY) && inBox(s.toX, s.toY)) {
        sorterMap.set(s.id, s);
      }
    }
  }

  const cx = Math.floor((minX + maxX) / 2);
  const cy = Math.floor((minY + maxY) / 2);

  const bp = {
    entities: ents.map(e => ({
      type: e.type,
      dx: e.x - cx,
      dy: e.y - cy,
      size: e.size,
      dir: e.dir || 0,
      bpMeta: {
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
      }
    })),
    sorters: Array.from(sorterMap.values()).map(s => ({
      type: s.type,
      fromDx: s.fromX - cx,
      fromDy: s.fromY - cy,
      toDx: s.toX - cx,
      toDy: s.toY - cy,
      filter: s.filter || null
    }))
  };

  State.blueprint = bp;
  State.blueprintRot = 0;
  SFX.play('copy');
  return bp;
}

/**
 * Returns a rotated copy of the blueprint (90° CW per step, rotSteps in 0..3).
 */
export function getRotatedBlueprint(bp, rotSteps = 0) {
  if (!bp) return null;
  const r = ((rotSteps % 4) + 4) % 4;
  if (r === 0) return bp;

  const rotRect = (dx, dy, size, dir) => {
    let x = dx;
    let y = dy;
    let d = dir;
    for (let i = 0; i < r; i++) {
      const nx = -(y + size - 1);
      const ny = x;
      x = nx;
      y = ny;
      d = (d + 1) % 4;
    }
    return { dx: x, dy: y, dir: d };
  };

  const rotTile = (dx, dy) => {
    let x = dx;
    let y = dy;
    for (let i = 0; i < r; i++) {
      const nx = -y;
      const ny = x;
      x = nx;
      y = ny;
    }
    return { dx: x, dy: y };
  };

  return {
    entities: bp.entities.map(e => {
      const rr = rotRect(e.dx, e.dy, e.size, e.dir);
      let bpMeta = e.bpMeta;
      if (bpMeta && Array.isArray(bpMeta.splitPorts)) {
        let sp = [...bpMeta.splitPorts];
        let fd = bpMeta.splitFilterDir;
        for (let i = 0; i < r; i++) {
          sp = [sp[3], sp[0], sp[1], sp[2]];
          if (fd !== null && fd !== undefined) fd = (fd + 1) % 4;
        }
        bpMeta = { ...bpMeta, splitPorts: sp, splitFilterDir: fd };
      }
      return { ...e, dx: rr.dx, dy: rr.dy, dir: rr.dir, bpMeta };
    }),
    sorters: bp.sorters.map(s => {
      const f = rotTile(s.fromDx, s.fromDy);
      const t = rotTile(s.toDx, s.toDy);
      return { ...s, fromDx: f.dx, fromDy: f.dy, toDx: t.dx, toDy: t.dy };
    })
  };
}

/**
 * Checks validity of each blueprint entity at world origin (tx, ty).
 */
export function previewBlueprintAt(tx, ty) {
  const rotBp = getRotatedBlueprint(State.blueprint, State.blueprintRot);
  if (!rotBp) return null;
  return {
    entities: rotBp.entities.map(e => {
      const x = tx + e.dx;
      const y = ty + e.dy;
      const unlocked = Boolean(BUILDINGS[e.type]?.unlocked);
      return { ...e, x, y, ok: unlocked && canPlace(e.type, x, y, e.dir) };
    }),
    sorters: rotBp.sorters.map(s => ({
      ...s,
      fromX: tx + s.fromDx,
      fromY: ty + s.fromDy,
      toX: tx + s.toDx,
      toY: ty + s.toDy,
      ok: Boolean(BUILDINGS[s.type]?.unlocked)
    }))
  };
}

/**
 * Pastes the active Blueprint as construction ghosts at world anchor (tx, ty).
 */
export function pasteBlueprintAt(tx, ty) {
  const rotBp = getRotatedBlueprint(State.blueprint, State.blueprintRot);
  if (!rotBp) return { placedEntities: 0, placedSorters: 0, skipped: 0 };

  let placedEntities = 0;
  let placedSorters = 0;
  let skipped = 0;

  beginUndoBatch('Collage de plan');
  for (const e of rotBp.entities) {
    if (!BUILDINGS[e.type]?.unlocked) { skipped++; continue; }
    if (placeGhost(e.type, tx + e.dx, ty + e.dy, e.dir, e.bpMeta)) {
      placedEntities++;
    } else {
      skipped++;
    }
  }

  for (const s of rotBp.sorters) {
    if (!BUILDINGS[s.type]?.unlocked) { skipped++; continue; }
    if (placeSorterGhost(s.type, tx + s.fromDx, ty + s.fromDy, tx + s.toDx, ty + s.toDy, s.filter, true)) {
      placedSorters++;
    } else {
      skipped++;
    }
  }
  endUndoBatch();

  if (placedEntities + placedSorters > 0) {
    State.blueprintPastedCount = (State.blueprintPastedCount || 0) + 1;
    SFX.play('place');
  }
  return { placedEntities, placedSorters, skipped };
}

const BP_STORAGE_KEY = 'coeur_univers_blueprints_v1';
const BP_PREFIX = 'DYSONBP1:';

function toBase64Utf8(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function fromBase64Utf8(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function encodeBlueprintCode(name, bp) {
  if (!bp) return '';
  const payload = {
    v: 1,
    name: String(name || 'Plan sans nom').slice(0, 48),
    entities: Array.isArray(bp.entities) ? bp.entities : [],
    sorters: Array.isArray(bp.sorters) ? bp.sorters : []
  };
  return BP_PREFIX + toBase64Utf8(JSON.stringify(payload));
}

export function decodeBlueprintCode(raw) {
  const txt = String(raw || '').trim();
  if (!txt) return { ok: false, error: 'Code vide.' };
  try {
    let jsonStr = txt;
    if (txt.startsWith(BP_PREFIX)) {
      jsonStr = fromBase64Utf8(txt.slice(BP_PREFIX.length));
    }
    const data = JSON.parse(jsonStr);
    if (!data || !Array.isArray(data.entities) || !Array.isArray(data.sorters)) {
      return { ok: false, error: 'Format de plan invalide.' };
    }
    const entities = data.entities.filter(e =>
      e && typeof e.type === 'string' && BUILDINGS[e.type]?.buildable &&
      Number.isFinite(e.dx) && Number.isFinite(e.dy)
    ).map(e => ({
      type: e.type,
      dx: Math.round(e.dx),
      dy: Math.round(e.dy),
      size: BUILDINGS[e.type].size,
      dir: ((Math.round(e.dir || 0) % 4) + 4) % 4,
      bpMeta: e.bpMeta && typeof e.bpMeta === 'object' ? e.bpMeta : null
    }));
    const sorters = data.sorters.filter(s =>
      s && typeof s.type === 'string' && BUILDINGS[s.type] &&
      Number.isFinite(s.fromDx) && Number.isFinite(s.fromDy) &&
      Number.isFinite(s.toDx) && Number.isFinite(s.toDy)
    ).map(s => ({
      type: s.type,
      fromDx: Math.round(s.fromDx),
      fromDy: Math.round(s.fromDy),
      toDx: Math.round(s.toDx),
      toDy: Math.round(s.toDy),
      filter: s.filter || null
    }));
    if (entities.length === 0 && sorters.length === 0) {
      return { ok: false, error: 'Ce plan ne contient aucun bâtiment valide.' };
    }
    return {
      ok: true,
      name: String(data.name || 'Plan importé').slice(0, 48),
      bp: { entities, sorters }
    };
  } catch (err) {
    return { ok: false, error: 'Code corrompu ou illisible.' };
  }
}

export function loadSavedBlueprints() {
  try {
    const raw = localStorage.getItem(BP_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        State.savedBlueprints = parsed.filter(item => item && item.id && item.bp);
        return State.savedBlueprints;
      }
    }
  } catch (e) { /* ignore */ }
  if (!Array.isArray(State.savedBlueprints)) State.savedBlueprints = [];
  return State.savedBlueprints;
}

export function persistSavedBlueprints() {
  try {
    localStorage.setItem(BP_STORAGE_KEY, JSON.stringify(State.savedBlueprints || []));
  } catch (e) { /* ignore quota */ }
}

export function saveBlueprintToLibrary(name, bp = State.blueprint) {
  if (!bp || ((!bp.entities || bp.entities.length === 0) && (!bp.sorters || bp.sorters.length === 0))) {
    return null;
  }
  loadSavedBlueprints();
  const cleanName = String(name || '').trim().slice(0, 48) || `Plan #${State.savedBlueprints.length + 1}`;
  const entry = {
    id: `bp_${Date.now()}_${Math.floor(Math.random() * 9999)}`,
    name: cleanName,
    createdAt: Date.now(),
    bp: JSON.parse(JSON.stringify(bp))
  };
  State.savedBlueprints.unshift(entry);
  persistSavedBlueprints();
  return entry;
}

export function deleteSavedBlueprint(id) {
  loadSavedBlueprints();
  State.savedBlueprints = State.savedBlueprints.filter(x => x.id !== id);
  persistSavedBlueprints();
}

export function equipSavedBlueprint(id) {
  loadSavedBlueprints();
  const found = State.savedBlueprints.find(x => x.id === id);
  if (!found) return null;
  State.blueprint = JSON.parse(JSON.stringify(found.bp));
  State.blueprintRot = 0;
  return found;
}
