import { BUILDINGS } from '../data/buildings.js?v=85';
import { State } from '../core/state.js?v=85';
import { placeGhost, canPlace } from './entities.js?v=85';
import { placeSorterGhost } from './sorters.js?v=85';
import { SFX } from '../audio/sfx.js?v=85';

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

  if (placedEntities + placedSorters > 0) {
    State.blueprintPastedCount = (State.blueprintPastedCount || 0) + 1;
    SFX.play('place');
  }
  return { placedEntities, placedSorters, skipped };
}
