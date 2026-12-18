import { BUILDINGS, isBeltType, isFurnaceType, isCrafterType } from '../data/buildings.js?v=121';
import { RECIPES } from '../data/recipes.js?v=121';
import { State } from '../core/state.js?v=121';
import { ensureOrbitalLogistics, getEffectiveSiloCap } from './entities.js?v=121';

export function countInv(inv) {
  let s = 0;
  for (const v of Object.values(inv)) s += v;
  return s;
}

export function addInv(inv, k, q = 1) {
  inv[k] = (inv[k] || 0) + q;
}

export function subInv(inv, k, q = 1) {
  if ((inv[k] || 0) < q) return false;
  inv[k] -= q;
  if (inv[k] <= 0) delete inv[k];
  return true;
}

export function getSiloCap() {
  return BUILDINGS.silo.capacity + State.siloCapBonus;
}

export function getMissingCost(cost) {
  const totals = {};
  for (const e of State.entities.values()) {
    if (e.type !== 'hub' && e.type !== 'silo') continue;
    for (const [k, q] of Object.entries(e.inv)) {
      totals[k] = (totals[k] || 0) + q;
    }
  }
  const missing = [];
  for (const [k, q] of Object.entries(cost)) {
    const have = totals[k] || 0;
    if (have < q) missing.push({ id: k, have, need: q });
  }
  return missing;
}

export function planBuildPickups(tx, ty, cost) {
  const entries = Object.entries(cost || {}).filter(([, q]) => q > 0);
  if (entries.length === 0) {
    const hub = State.entities.get(State.hubId);
    return hub ? [{ srcId: hub.id, take: {} }] : [];
  }

  // Collect all local storages (Hub + Silos) sorted by distance to build site
  const storages = [];
  for (const e of State.entities.values()) {
    if (e.type !== 'hub' && e.type !== 'silo') continue;
    const dist = Math.hypot(e.x + e.size / 2 - tx, e.y + e.size / 2 - ty);
    storages.push({ e, dist });
  }
  storages.sort((a, b) => a.dist - b.dist);

  // Fast path: single nearest storage holds the full cost
  for (const { e } of storages) {
    let ok = true;
    for (const [k, q] of entries) {
      if ((e.inv[k] || 0) < q) { ok = false; break; }
    }
    if (ok) return [{ srcId: e.id, take: { ...cost } }];
  }

  // Multi-stop path: gather materials across Hub + Silos (closest first)
  const stopsById = new Map();
  for (const [k, q] of entries) {
    let rem = q;
    for (const { e } of storages) {
      if (rem <= 0) break;
      const avail = e.inv[k] || 0;
      if (avail <= 0) continue;
      const grab = Math.min(rem, avail);
      let stop = stopsById.get(e.id);
      if (!stop) {
        stop = { srcId: e.id, take: {} };
        stopsById.set(e.id, stop);
      }
      stop.take[k] = (stop.take[k] || 0) + grab;
      rem -= grab;
    }
    if (rem > 0) return null; // Truly insufficient total stock on this planet
  }
  return Array.from(stopsById.values());
}

export function findNearestStorageWith(tx, ty, cost) {
  const stops = planBuildPickups(tx, ty, cost);
  if (!stops || stops.length === 0) return null;
  return State.entities.get(stops[0].srcId) || null;
}

export function findNearestDeposit(tx, ty) {
  let best = State.entities.get(State.hubId);
  let bestD = Infinity;
  const cap = getSiloCap();
  for (const e of State.entities.values()) {
    if (e.type !== 'hub' && e.type !== 'silo') continue;
    if (e.type === 'silo' && countInv(e.inv) >= cap) continue;
    const d = Math.hypot(e.x + e.size / 2 - tx, e.y + e.size / 2 - ty);
    if (d < bestD) { bestD = d; best = e; }
  }
  return best;
}

export function findAutoFurnaceRecipe(item) {
  for (const r of Object.values(RECIPES)) {
    if (r.machine !== 'furnace' || !r.unlocked) continue;
    const keys = Object.keys(r.in);
    if (keys.length === 1 && keys[0] === item) return r;
  }
  return null;
}

function canAutoSwitchFurnace(ent, item) {
  if (!isFurnaceType(ent.type)) return null;
  if (ent.recipeAuto === false) return null;
  if (countInv(ent.inv) > 0 || countInv(ent.outInv) > 0 || ent.progress > 0) return null;
  return findAutoFurnaceRecipe(item);
}

export function canInsert(ent, item, fromDir) {
  if (!ent) return false;
  if (isBeltType(ent.type)) {
    if (ent.items.length >= 3) return false;
    for (const it of ent.items) if (it.pos < 0.34) return false;
    return true;
  }
  if (ent.underBelt) {
    if (ent.underBelt.items.length >= 3) return false;
    for (const it of ent.underBelt.items) if (it.pos < 0.34) return false;
    return true;
  }
  if (ent.type === 'bridge') {
    const l = (fromDir % 2 === 0) ? ent.lanes.ns : ent.lanes.ew;
    if (l.items.length >= 3) return false;
    for (const it of l.items) if (it.pos < 0.34) return false;
    return true;
  }
  if (ent.type === 'splitter') {
    if (!ent.splitterQueue) ent.splitterQueue = [];
    return ent.splitterQueue.length < 4;
  }
  if (ent.type === 'hub') return true;
  if (ent.type === 'silo') return countInv(ent.inv) < getEffectiveSiloCap(ent, getSiloCap());
  if (ent.type === 'orbital_hub') {
    const def = BUILDINGS.orbital_hub;
    const maxCargos = def?.maxCargos || 10;
    const fuelCap = def?.fuelCap || 60;
    const cap = def?.capacity || 250;
    const { send, localOffer } = ensureOrbitalLogistics(ent);
    const exportsItem = send.includes(item) || localOffer.includes(item);
    if (item === 'cargo_ship') {
      if ((ent.cargoCount || 0) < maxCargos) return true;
      return exportsItem && countInv(ent.inv) < cap;
    }
    const isFuel = item === 'h2cell' || item === 'fuel' || item === 'biofuel' || item === 'isotope' || item === 'fusion_core' || item === 'antimatter';
    if (isFuel) {
      if (!ent.fuelInv) ent.fuelInv = {};
      const fuelHave = countInv(ent.fuelInv);
      if (!exportsItem) return fuelHave < fuelCap;
      return fuelHave < fuelCap || countInv(ent.inv) < cap;
    }
    if (!exportsItem) return false;
    return countInv(ent.inv) < cap;
  }
  if (ent.type === 'turret_gun') {
    const cur = (ent.inv.ammo || 0) + (ent.inv.ammo_ap || 0) + (ent.inv.ammo_u || 0);
    return (item === 'ammo' || item === 'ammo_ap' || item === 'ammo_u') && cur < 40;
  }
  if (ent.type === 'turret_plasma') {
    const cur = (ent.inv.plasma_cell || 0) + (ent.inv.fuel || 0);
    return (item === 'plasma_cell' || item === 'fuel') && cur < 30;
  }
  if (ent.type === 'coalgen') {
    return (item === 'c' || item === 'coke' || item === 'biofuel') && ((ent.inv.c || 0) + (ent.inv.coke || 0) + (ent.inv.biofuel || 0)) < 12;
  }
  if (ent.type === 'nuclear') {
    return (item === 'u' || item === 'isotope' || item === 'fusion_core' || item === 'antimatter') && ((ent.inv.u || 0) + (ent.inv.isotope || 0) + (ent.inv.fusion_core || 0) + (ent.inv.antimatter || 0)) < 12;
  }
  if (isCrafterType(ent.type)) {
    const rec = RECIPES[ent.recipeId];
    if (rec && rec.unlocked && rec.in[item] && (ent.inv[item] || 0) < rec.in[item] * 4) {
      return true;
    }
    return Boolean(canAutoSwitchFurnace(ent, item));
  }
  return false;
}

export function insert(ent, item, fromDir) {
  if (!canInsert(ent, item, fromDir)) return false;
  if (isBeltType(ent.type)) {
    ent.items.push({ item, pos: 0.05 });
    return true;
  }
  if (ent.underBelt) {
    ent.underBelt.items.push({ item, pos: 0.05 });
    return true;
  }
  if (ent.type === 'bridge') {
    const l = (fromDir % 2 === 0) ? ent.lanes.ns : ent.lanes.ew;
    l.dir = fromDir;
    l.items.push({ item, pos: 0.05 });
    return true;
  }
  if (ent.type === 'splitter') {
    if (!ent.splitterQueue) ent.splitterQueue = [];
    ent.splitterQueue.push({ item, fromDir });
    return true;
  }
  if (ent.type === 'orbital_hub') {
    const def = BUILDINGS.orbital_hub;
    const maxCargos = def?.maxCargos || 10;
    const fuelCap = def?.fuelCap || 60;
    if (item === 'cargo_ship' && (ent.cargoCount || 0) < maxCargos) {
      ent.cargoCount = (ent.cargoCount || 0) + 1;
      return true;
    }
    const isFuel = item === 'h2cell' || item === 'fuel' || item === 'biofuel' || item === 'isotope' || item === 'fusion_core' || item === 'antimatter';
    if (isFuel) {
      if (!ent.fuelInv) ent.fuelInv = {};
      const fuelHave = countInv(ent.fuelInv);
      const { send, localOffer } = ensureOrbitalLogistics(ent);
      const exportsItem = send.includes(item) || localOffer.includes(item);
      if (!exportsItem || fuelHave < 12) {
        if (fuelHave < fuelCap) {
          addInv(ent.fuelInv, item, 1);
          return true;
        }
      }
    }
  }
  if (isFurnaceType(ent.type)) {
    const rec = RECIPES[ent.recipeId];
    if (!rec || !rec.in[item]) {
      const autoRec = canAutoSwitchFurnace(ent, item);
      if (autoRec) ent.recipeId = autoRec.id;
    }
  }
  addInv(ent.inv, item, 1);
  return true;
}

export function listExtractableItems(ent, fromSideDir) {
  if (!ent) return [];
  if (ent.type.startsWith('belt')) {
    return ent.items.map(it => it.item);
  }
  if (ent.underBelt) {
    return ent.underBelt.items.map(it => it.item);
  }
  if (ent.type === 'bridge') {
    const primary = (fromSideDir % 2 === 0) ? ent.lanes.ns : ent.lanes.ew;
    const secondary = (fromSideDir % 2 === 0) ? ent.lanes.ew : ent.lanes.ns;
    return [
      ...primary.items.map(it => it.item),
      ...secondary.items.map(it => it.item)
    ];
  }
  if (ent.type === 'splitter') {
    return (ent.splitterQueue || []).map(it => it.item);
  }
  if (ent.type === 'splitter') {
    const q = ent.splitterQueue || [];
    for (let i = 0; i < q.length; i++) {
      if (!filter || q[i].item === filter) {
        return q.splice(i, 1)[0].item;
      }
    }
    return null;
  }
  const pool = (ent.type === 'hub' || ent.type === 'silo') ? ent.inv : ent.outInv;
  if (!pool) return [];
  return Object.keys(pool).filter(k => pool[k] > 0);
}

export function extract(ent, filter, toDir) {
  if (!ent) return null;
  if (ent.type.startsWith('belt')) {
    for (let i = 0; i < ent.items.length; i++) {
      if (!filter || ent.items[i].item === filter) {
        return ent.items.splice(i, 1)[0].item;
      }
    }
    return null;
  }
  if (ent.underBelt) {
    for (let i = 0; i < ent.underBelt.items.length; i++) {
      if (!filter || ent.underBelt.items[i].item === filter) {
        return ent.underBelt.items.splice(i, 1)[0].item;
      }
    }
    return null;
  }
  if (ent.type === 'bridge') {
    const primary = (toDir % 2 === 0) ? ent.lanes.ns : ent.lanes.ew;
    const secondary = (toDir % 2 === 0) ? ent.lanes.ew : ent.lanes.ns;
    for (const lane of [primary, secondary]) {
      for (let i = 0; i < lane.items.length; i++) {
        if (!filter || lane.items[i].item === filter) {
          return lane.items.splice(i, 1)[0].item;
        }
      }
    }
    return null;
  }
  if (ent.type === 'splitter') {
    const q = ent.splitterQueue || [];
    for (let i = 0; i < q.length; i++) {
      if (!filter || q[i].item === filter) {
        return q.splice(i, 1)[0].item;
      }
    }
    return null;
  }
  const pool = (ent.type === 'hub' || ent.type === 'silo') ? ent.inv : ent.outInv;
  if (!pool) return null;
  if (filter) return subInv(pool, filter, 1) ? filter : null;
  const k = Object.keys(pool)[0];
  if (k && subInv(pool, k, 1)) return k;
  return null;
}
