import { AMBIENT_TEMP, DX, DY } from '../data/constants.js?v=120';
import { ITEMS, isLiquidResource } from '../data/items.js?v=120';
import { BUILDINGS, getFamily, isBeltType, isSorterType, isPumpType, isExtractorType, isCrafterType } from '../data/buildings.js?v=120';
import { RECIPES } from '../data/recipes.js?v=120';
import { keyXY } from '../core/math.js?v=120';
import { State } from '../core/state.js?v=120';
import { getAt, ensureOrbitalLogistics } from './entities.js?v=120';
import { canInsert, insert, extract, listExtractableItems } from './inventory.js?v=120';
import { collectBeltLineEntities } from './manual.js?v=120';
import { recordHistoryOp } from './history.js?v=120';

export const MAX_SORTER_LEN = 3;

const CONNECTABLE_FAMILIES = new Set([
  'belt', 'bridge', 'splitter', 'hub', 'silo', 'orbital_hub', 'miner', 'pump', 'furnace', 'assembler', 'chemplant', 'coalgen', 'nuclear', 'turret_gun', 'turret_plasma'
]);

export function isSorterEndpoint(ent) {
  return Boolean(ent && CONNECTABLE_FAMILIES.has(getFamily(ent.type)));
}

export function getSorterDir(fromX, fromY, toX, toY) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  if (dx === 0 && dy < 0) return 0; // North
  if (dx > 0 && dy === 0) return 1; // East
  if (dx === 0 && dy > 0) return 2; // South
  if (dx < 0 && dy === 0) return 3; // West
  return -1;
}

export function findExistingSorter(fromX, fromY, toX, toY) {
  for (const s of State.sorters.values()) {
    if (s.fromX === fromX && s.fromY === fromY && s.toX === toX && s.toY === toY) return s;
  }
  return null;
}

export function findExistingSorterGhost(fromX, fromY, toX, toY) {
  for (const g of State.ghosts.values()) {
    if (g.isSorterGhost && g.fromX === fromX && g.fromY === fromY && g.toX === toX && g.toY === toY) return g;
  }
  return null;
}

export function getSorterEndpointAt(x, y, allowGhosts = false) {
  const e = getAt(x, y);
  if (e) return e;
  if (!allowGhosts) return null;
  const gid = State.ghostGrid.get(keyXY(x, y));
  return gid ? State.ghosts.get(gid) : null;
}

/**
 * Always snaps multi-tile building endpoints to their facing outer perimeter tile
 * so sorters NEVER extend inside a building's interior (only connect cleanly to its contour!).
 */
export function snapSorterEndpoints(fromX, fromY, toX, toY, allowGhosts = false) {
  const dir = getSorterDir(fromX, fromY, toX, toY);
  if (dir === -1) return { fromX, fromY, toX, toY };

  const src = getSorterEndpointAt(fromX, fromY, allowGhosts);
  const dst = getSorterEndpointAt(toX, toY, allowGhosts);
  if (!isSorterEndpoint(src) || !isSorterEndpoint(dst) || src.id === dst.id) {
    return { fromX, fromY, toX, toY };
  }

  let sx = fromX, sy = fromY, ex = toX, ey = toY;
  if (dir === 1) {
    if (src.size > 1) sx = src.x + src.size - 1;
    if (dst.size > 1) ex = dst.x;
  } else if (dir === 3) {
    if (src.size > 1) sx = src.x;
    if (dst.size > 1) ex = dst.x + dst.size - 1;
  } else if (dir === 2) {
    if (src.size > 1) sy = src.y + src.size - 1;
    if (dst.size > 1) ey = dst.y;
  } else if (dir === 0) {
    if (src.size > 1) sy = src.y;
    if (dst.size > 1) ey = dst.y + dst.size - 1;
  }

  const snappedLen = Math.abs(ex - sx) + Math.abs(ey - sy);
  if (getSorterDir(sx, sy, ex, ey) === dir && snappedLen >= 1) {
    return { fromX: sx, fromY: sy, toX: ex, toY: ey };
  }
  return { fromX, fromY, toX, toY };
}

export function validateSorterSpan(type, fromX, fromY, toX, toY, allowGhosts = false, ignoreSorterId = null) {
  const def = BUILDINGS[type];
  if (!def || !isSorterType(type) || !def.unlocked) {
    return { ok: false, reason: 'Sorter verrouillé' };
  }
  const dir = getSorterDir(fromX, fromY, toX, toY);
  if (dir === -1) {
    return { ok: false, reason: 'Ligne droite uniquement (horizontal ou vertical)' };
  }
  const len = Math.abs(toX - fromX) + Math.abs(toY - fromY);
  if (len < 1 || len > MAX_SORTER_LEN) {
    return { ok: false, reason: `Distance max : ${MAX_SORTER_LEN} cases (${len})` };
  }

  const getEndpoint = (x, y) => {
    const e = getAt(x, y);
    if (e) return e;
    if (!allowGhosts) return null;
    const gid = State.ghostGrid.get(keyXY(x, y));
    return gid ? State.ghosts.get(gid) : null;
  };
  const src = getEndpoint(fromX, fromY);
  const dst = getEndpoint(toX, toY);
  if (!isSorterEndpoint(src)) return { ok: false, reason: 'Départ sur un bâtiment ou un tapis requis' };
  if (!isSorterEndpoint(dst)) return { ok: false, reason: 'Arrivée sur un bâtiment ou un tapis requise' };
  if (src.id === dst.id) return { ok: false, reason: 'Départ et arrivée doivent être distincts' };

  // Intermediate tiles (if len 2 or 3) may cross empty ground, belts, or bridges, NEVER inside any building (including src/dst)
  for (let step = 1; step < len; step++) {
    const mx = fromX + DX[dir] * step;
    const my = fromY + DY[dir] * step;
    const mid = getAt(mx, my);
    if (mid && !isBeltType(mid.type) && mid.type !== 'bridge') {
      return { ok: false, reason: 'Trajet bloqué par un bâtiment (branchez sur le contour)' };
    }
  }

  if (findExistingSorterGhost(fromX, fromY, toX, toY)) {
    return { ok: false, reason: 'Chantier déjà prévu ici' };
  }

  const existing = findExistingSorter(fromX, fromY, toX, toY);
  if (existing && existing.id !== ignoreSorterId) {
    if ((def.tier || 0) > (BUILDINGS[existing.type]?.tier || 0)) {
      return { ok: true, dir, len, upgradeFrom: existing };
    }
    return { ok: false, reason: 'Un sorter existe déjà sur ce trajet' };
  }

  return { ok: true, dir, len, upgradeFrom: null };
}

export function moveSorter(s, fromX, fromY, toX, toY) {
  if (!s) return { ok: false, reason: 'Sorter introuvable' };
  const ep = snapSorterEndpoints(fromX, fromY, toX, toY, false);
  const check = validateSorterSpan(s.type, ep.fromX, ep.fromY, ep.toX, ep.toY, false, s.id);
  if (!check.ok) return check;
  s.fromX = ep.fromX;
  s.fromY = ep.fromY;
  s.toX = ep.toX;
  s.toY = ep.toY;
  s.dir = check.dir;
  s.len = check.len;
  return { ok: true, dir: check.dir, len: check.len };
}

export function createSorter(type, fromX, fromY, toX, toY) {
  const dir = getSorterDir(fromX, fromY, toX, toY);
  const len = Math.abs(toX - fromX) + Math.abs(toY - fromY);
  const id = State.nextId++;
  const s = {
    id,
    type,
    fromX,
    fromY,
    toX,
    toY,
    dir,
    len,
    filter: null,
    powered: true,
    paused: false,
    active: false,
    temp: AMBIENT_TEMP,
    deconReq: false,
    _drone: null,
    cd: 0,
    animT: 0,
    animItem: null
  };
  State.sorters.set(id, s);
  return s;
}

export function removeSorter(s) {
  State.sorters.delete(s.id);
  if (State.selectedSorterId === s.id) {
    State.selectedSorterId = null;
  }
}

export function getSourceCandidateItems(fromX, fromY, toX, toY) {
  const src = getAt(fromX, fromY);
  const dst = getAt(toX, toY);
  const srcName = src ? (BUILDINGS[src.type]?.name || src.type) : 'Source';
  const dstName = dst ? (BUILDINGS[dst.type]?.name || dst.type) : 'Cible';

  const qtyMap = new Map();
  const addCand = (id, qty = 0) => {
    if (!id || !ITEMS[id]) return;
    qtyMap.set(id, Math.max(qtyMap.get(id) || 0, qty));
  };

  if (src) {
    if (src.type === 'hub' || src.type === 'silo') {
      for (const [k, q] of Object.entries(src.inv || {})) {
        if (q > 0) addCand(k, q);
      }
    } else if (isExtractorType(src.type)) {
      const wantLiq = isPumpType(src.type);
      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          const o = State.ores.get(keyXY(src.x + dx, src.y + dy));
          if (o && isLiquidResource(o.type) === wantLiq) addCand(o.type, o.amount);
        }
      }
      for (const [k, q] of Object.entries(src.outInv || {})) {
        if (q > 0) addCand(k, q);
      }
    } else if (isCrafterType(src.type)) {
      const rec = RECIPES[src.recipeId];
      if (rec && rec.unlocked) {
        for (const k of Object.keys(rec.out)) addCand(k, src.outInv?.[k] || 0);
      }
      for (const [k, q] of Object.entries(src.outInv || {})) {
        if (q > 0) addCand(k, q);
      }
    } else if (src.type === 'orbital_hub') {
      const { recv, localDemand } = ensureOrbitalLogistics(src);
      for (const k of recv) addCand(k, src.outInv?.[k] || 0);
      for (const k of localDemand) addCand(k, src.outInv?.[k] || 0);
      for (const [k, q] of Object.entries(src.outInv || {})) {
        if (q > 0) addCand(k, q);
      }
    } else if (isBeltType(src.type) || src.type === 'bridge' || src.type === 'splitter') {
      if (src.type === 'splitter') {
        if (src.filter) addCand(src.filter, 0);
        for (const it of (src.splitterQueue || [])) addCand(it.item, 1);
      } else if (src.type === 'bridge') {
        for (const it of [...src.lanes.ns.items, ...src.lanes.ew.items]) addCand(it.item, 1);
      } else {
        const line = collectBeltLineEntities(src);
        for (const ent of line) {
          const arr = ent.items || ent.underBelt?.items || [];
          for (const it of arr) addCand(it.item, (qtyMap.get(it.item) || 0) + 1);
        }
      }
    } else if (src.type === 'coalgen') {
      for (const [k, q] of Object.entries(src.inv || {})) {
        if (q > 0) addCand(k, q);
      }
    }
  }

  // Determine which items the destination explicitly wants (for helpful highlighting)
  const wanted = new Set();
  if (dst) {
    if (isCrafterType(dst.type)) {
      const rec = RECIPES[dst.recipeId];
      if (rec && rec.unlocked) {
        for (const k of Object.keys(rec.in)) wanted.add(k);
      }
    } else if (dst.type === 'coalgen') {
      wanted.add('c');
      if (RECIPES.r_coke?.unlocked) wanted.add('coke');
    } else if (dst.type === 'orbital_hub') {
      const { send, localOffer } = ensureOrbitalLogistics(dst);
      for (const k of send) wanted.add(k);
      for (const k of localOffer) wanted.add(k);
      wanted.add('h2cell');
      wanted.add('fuel');
      wanted.add('isotope');
    }
  }

  const candidates = Array.from(qtyMap.entries()).map(([id, qty]) => ({
    id,
    qty,
    recommended: wanted.has(id)
  }));
  candidates.sort((a, b) => {
    if (a.recommended !== b.recommended) return a.recommended ? -1 : 1;
    return b.qty - a.qty;
  });

  // Fallback discovered items (in case source is currently empty)
  const discovered = new Set();
  for (const it of Object.values(ITEMS)) {
    if (it.raw) discovered.add(it.id);
  }
  for (const r of Object.values(RECIPES)) {
    if (!r.unlocked) continue;
    for (const k of Object.keys(r.in)) discovered.add(k);
    for (const k of Object.keys(r.out)) discovered.add(k);
  }
  const fallbackItems = Array.from(discovered)
    .filter(id => ITEMS[id] && !qtyMap.has(id))
    .map(id => ({ id, recommended: wanted.has(id) }))
    .sort((a, b) => (a.recommended === b.recommended ? 0 : a.recommended ? -1 : 1));

  return { srcName, dstName, candidates, fallbackItems };
}

export function placeSorterGhost(type, fromX, fromY, toX, toY, bpFilter = null, allowGhosts = false) {
  const check = validateSorterSpan(type, fromX, fromY, toX, toY, allowGhosts);
  if (!check.ok) return false;

  const id = State.nextId++;
  const g = {
    id,
    isSorterGhost: true,
    type,
    fromX,
    fromY,
    toX,
    toY,
    x: (fromX + toX) / 2,
    y: (fromY + toY) / 2,
    size: 1,
    dir: check.dir,
    len: check.len,
    droneId: null,
    upgradeSorterId: check.upgradeFrom ? check.upgradeFrom.id : null,
    bpFilter: bpFilter || null
  };
  State.ghosts.set(id, g);
  if (!g.upgradeSorterId) {
    recordHistoryOp({
      kind: 'place_sorter_ghost',
      ghostId: id,
      type,
      fromX,
      fromY,
      toX,
      toY,
      filter: bpFilter || null
    }, `Construction ${BUILDINGS[type]?.name || 'Sorter'}`);
  }
  return true;
}

function pointToSegmentDist(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const lenSq = vx * vx + vy * vy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * vx + (py - y1) * vy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
}

export function findSorterAtWorldPos(wx, wy, maxDist = 0.28) {
  let best = null;
  let bestD = maxDist;
  for (const s of State.sorters.values()) {
    const x1 = s.fromX + 0.5;
    const y1 = s.fromY + 0.5;
    const x2 = s.toX + 0.5;
    const y2 = s.toY + 0.5;
    // Slight inset at endpoints so clicking the building edge away from the bar selects the building
    const dx = x2 - x1;
    const dy = y2 - y1;
    const L = Math.hypot(dx, dy) || 1;
    const inset = Math.min(0.18, L * 0.18);
    const d = pointToSegmentDist(
      wx, wy,
      x1 + (dx / L) * inset, y1 + (dy / L) * inset,
      x2 - (dx / L) * inset, y2 - (dy / L) * inset
    );
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

export function findSorterGhostAtWorldPos(wx, wy, maxDist = 0.3) {
  let best = null;
  let bestD = maxDist;
  for (const g of State.ghosts.values()) {
    if (!g.isSorterGhost) continue;
    const d = pointToSegmentDist(wx, wy, g.fromX + 0.5, g.fromY + 0.5, g.toX + 0.5, g.toY + 0.5);
    if (d < bestD) {
      bestD = d;
      best = g;
    }
  }
  return best;
}

export function reverseSorter(s) {
  const ox = s.fromX;
  const oy = s.fromY;
  s.fromX = s.toX;
  s.fromY = s.toY;
  s.toX = ox;
  s.toY = oy;
  s.dir = (s.dir + 2) % 4;
}

export function removeSortersAttachedToEntity(ent, refundInv) {
  const toRemove = [];
  for (const s of State.sorters.values()) {
    const fromOnEnt = s.fromX >= ent.x && s.fromX < ent.x + ent.size && s.fromY >= ent.y && s.fromY < ent.y + ent.size;
    const toOnEnt = s.toX >= ent.x && s.toX < ent.x + ent.size && s.toY >= ent.y && s.toY < ent.y + ent.size;
    if (fromOnEnt || toOnEnt) toRemove.push(s);
  }
  for (const s of toRemove) {
    if (refundInv) {
      const cost = BUILDINGS[s.type]?.cost || {};
      for (const [k, q] of Object.entries(cost)) {
        refundInv[k] = (refundInv[k] || 0) + q;
      }
    }
    removeSorter(s);
  }
}

export function updateSorters(dt) {
  for (const s of State.sorters.values()) {
    const def = BUILDINGS[s.type];
    if (s.paused || !s.powered) {
      s.active = false;
      continue;
    }
    const effSpd = State.powerSat * State.beltSpeedMult * (State.sorterSpeedMult || 1);
    s.cd -= dt * effSpd;
    if (s.animT > 0) {
      const animRate = Math.max(2.2, effSpd / Math.max(0.08, def.rate));
      s.animT = Math.max(0, s.animT - dt * animRate);
    }
    if (s.cd > 0) continue;

    const src = getAt(s.fromX, s.fromY);
    const dst = getAt(s.toX, s.toY);
    let moved = false;

    if (src && dst && src.id !== dst.id) {
      const available = listExtractableItems(src, (s.dir + 2) % 4);
      let cand = null;
      for (const item of available) {
        if (s.filter && item !== s.filter) continue;
        if (canInsert(dst, item, s.dir)) {
          cand = item;
          break;
        }
      }
      if (cand) {
        const pulled = extract(src, cand, s.dir);
        if (pulled) {
          insert(dst, pulled, s.dir);
          s.cd = def.rate;
          s.active = true;
          s.animT = 1.0;
          s.animItem = pulled;
          moved = true;
        }
      }
    }

    if (!moved) s.active = false;
  }
}
