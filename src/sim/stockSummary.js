import { FIXED_DT } from '../data/constants.js?v=112';
import { ITEMS } from '../data/items.js?v=112';
import { RECIPES } from '../data/recipes.js?v=112';
import { State } from '../core/state.js?v=112';
import { getActivePlanet } from '../core/planets.js?v=112';
import { summarizeProdStats } from './prodStats.js?v=112';

const METAL_IDS = new Set([
  'fe_p', 'cu_p', 'steel', 'si_ing', 'alloy', 'coke', 'graphene', 'quartz', 'diamond'
]);

const COMP_IDS = new Set([
  'gear', 'circuit', 'h2cell', 'cargo_ship', 'poly', 'fuel', 'frame', 'shield', 'cryo', 'supra',
  'lens', 'laser', 'motor', 'battery', 'lube', 'catalyst', 'filter', 'exchanger', 'condenser'
]);

export function getItemStockCategory(itemId) {
  const it = ITEMS[itemId];
  if (!it) return 'adv';
  if (it.raw) return 'raw';
  if (METAL_IDS.has(itemId)) return 'metal';
  if (COMP_IDS.has(itemId)) return 'comp';
  return 'adv';
}

export function getUnlockedItemIds() {
  const unlocked = new Set();
  for (const r of Object.values(RECIPES)) {
    if (!r.unlocked) continue;
    for (const k of Object.keys(r.in || {})) unlocked.add(k);
    for (const k of Object.keys(r.out || {})) unlocked.add(k);
  }
  for (const p of State.planets.values()) {
    const ores = p.id === State.activePlanetId ? State.ores : p.ores;
    if (ores) {
      for (const o of ores.values()) unlocked.add(o.type);
    }
  }
  return unlocked;
}

/**
 * Aggregates Hub + Silo + Orbital Hub stocks across either the active planet
 * or the entire colonized empire, combined with live 60-second production/consumption telemetry.
 */
export function collectStockSummary(scope = 'planet') {
  const activePlanet = getActivePlanet();
  const planets = scope === 'global'
    ? Array.from(State.planets.values())
    : (activePlanet ? [activePlanet] : []);

  const byId = new Map();
  const ensure = itemId => {
    if (!ITEMS[itemId]) return null;
    let rec = byId.get(itemId);
    if (!rec) {
      rec = {
        id: itemId,
        item: ITEMS[itemId],
        cat: getItemStockCategory(itemId),
        total: 0,
        hubQty: 0,
        siloQty: 0,
        orbitalQty: 0,
        siloCount: 0,
        prodPerMin: 0,
        consPerMin: 0,
        netPerMin: 0,
        locations: []
      };
      byId.set(itemId, rec);
    }
    return rec;
  };

  let totalUnits = 0;
  let totalHubUnits = 0;
  let totalSiloUnits = 0;
  let siloTotalCount = 0;

  for (const planet of planets) {
    const isAct = planet.id === State.activePlanetId;
    const entities = isAct ? State.entities : planet.entities;
    if (!entities) continue;

    for (const e of entities.values()) {
      if (e.type !== 'hub' && e.type !== 'silo' && e.type !== 'orbital_hub') continue;
      if (e.type === 'silo') siloTotalCount++;
      const inv = e.inv || {};
      for (const [itemId, qty] of Object.entries(inv)) {
        if (!qty || qty <= 0) continue;
        const rec = ensure(itemId);
        if (!rec) continue;
        rec.total += qty;
        totalUnits += qty;
        if (e.type === 'hub') {
          rec.hubQty += qty;
          totalHubUnits += qty;
        } else if (e.type === 'silo') {
          rec.siloQty += qty;
          rec.siloCount++;
          totalSiloUnits += qty;
        } else if (e.type === 'orbital_hub') {
          rec.orbitalQty += qty;
        }
        rec.locations.push({
          planetId: planet.id,
          planetName: planet.name,
          entityId: e.id,
          type: e.type,
          label: e.type === 'hub' ? 'Hub' : e.type === 'silo' ? `Silo #${e.id}` : `Relais #${e.id}`,
          x: e.x + e.size / 2,
          y: e.y + e.size / 2,
          qty
        });
      }
    }
  }

  // Merge live prodStats rates
  const statsList = planets.map(p => p.prodStats).filter(Boolean);
  const prodRows = summarizeProdStats(statsList, State.tick * FIXED_DT);
  for (const r of prodRows) {
    const rec = ensure(r.itemId);
    if (!rec) continue;
    rec.prodPerMin = r.prodPerMin;
    rec.consPerMin = r.consPerMin;
    rec.netPerMin = r.netPerMin;
  }

  // Ensure pinned items always appear even when at 0
  const pinnedList = Array.isArray(State.pinnedItems) ? State.pinnedItems : [];
  for (const id of pinnedList) {
    ensure(id);
  }

  // Sort locations by highest stock first (Silos/Hubs)
  for (const rec of byId.values()) {
    rec.locations.sort((a, b) => b.qty - a.qty);
  }

  const rows = Array.from(byId.values());
  const pinnedSet = new Set(pinnedList);
  rows.sort((a, b) => {
    const ap = pinnedSet.has(a.id) ? 1 : 0;
    const bp = pinnedSet.has(b.id) ? 1 : 0;
    if (ap !== bp) return bp - ap;
    if (b.total !== a.total) return b.total - a.total;
    return (b.prodPerMin + b.consPerMin) - (a.prodPerMin + a.consPerMin);
  });

  return {
    scope,
    rows,
    byId,
    distinctStocked: rows.filter(r => r.total > 0).length,
    totalUnits,
    totalHubUnits,
    totalSiloUnits,
    siloTotalCount
  };
}

export function togglePinnedItem(itemId) {
  if (!ITEMS[itemId]) return false;
  if (!Array.isArray(State.pinnedItems)) State.pinnedItems = [];
  const idx = State.pinnedItems.indexOf(itemId);
  if (idx >= 0) {
    State.pinnedItems.splice(idx, 1);
    return false;
  }
  if (State.pinnedItems.length >= 8) {
    State.pinnedItems.shift();
  }
  State.pinnedItems.push(itemId);
  return true;
}
