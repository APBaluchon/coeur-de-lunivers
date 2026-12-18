import { BUILDINGS, isCrafterType, isExtractorType } from '../data/buildings.js?v=119';
import { State } from '../core/state.js?v=119';

export const MODULE_DEFS = {
  mod_speed: {
    id: 'mod_speed',
    name: 'Module Vitesse',
    short: 'Vit.',
    color: '#5ec9f2',
    speed: 0.40,
    power: 0.35,
    heat: 0.25,
    prod: 0,
    summary: '+40% vitesse · +35% énergie · +25% chaleur'
  },
  mod_prod: {
    id: 'mod_prod',
    name: 'Module Productivité',
    short: 'Prod.',
    color: '#e6b355',
    speed: -0.15,
    power: 0.30,
    heat: 0.15,
    prod: 0.20,
    summary: '+20% sortie bonus · -15% vitesse · +30% énergie'
  },
  mod_eco: {
    id: 'mod_eco',
    name: 'Module Éco-Thermique',
    short: 'Éco',
    color: '#6be09a',
    speed: 0,
    power: -0.30,
    heat: -0.35,
    prod: 0,
    summary: '-30% énergie · -35% chaleur'
  },
  mod_speed2: {
    id: 'mod_speed2',
    name: 'Module Vitesse MK2',
    short: 'Vit2',
    color: '#38d9ff',
    speed: 0.75,
    power: 0.55,
    heat: 0.35,
    prod: 0,
    summary: '+75% vitesse · +55% énergie · +35% chaleur'
  },
  mod_prod2: {
    id: 'mod_prod2',
    name: 'Module Prod. MK2',
    short: 'Prd2',
    color: '#ffbf47',
    speed: -0.20,
    power: 0.45,
    heat: 0.25,
    prod: 0.35,
    summary: '+35% sortie bonus · -20% vitesse · +45% énergie'
  },
  mod_eco2: {
    id: 'mod_eco2',
    name: 'Module Éco MK2',
    short: 'Éco2',
    color: '#47f08e',
    speed: 0,
    power: -0.50,
    heat: -0.55,
    prod: 0,
    summary: '-50% énergie · -55% chaleur'
  }
};

export const MODULE_IDS = Object.keys(MODULE_DEFS);

export function getModuleSlots(type) {
  const def = BUILDINGS[type];
  if (!def) return 0;
  if (type === 'beacon') return 2;
  if (!isCrafterType(type) && !isExtractorType(type)) return 0;
  return Math.max(1, Math.min(4, def.tier || 1));
}

export function countBeaconTargets(beacon) {
  if (!beacon || beacon.type !== 'beacon') return 0;
  const r = BUILDINGS.beacon?.beaconR || 5.5;
  const bx = beacon.x + beacon.size / 2;
  const by = beacon.y + beacon.size / 2;
  let n = 0;
  for (const e of State.entities.values()) {
    if (e.id === beacon.id) continue;
    if (!isCrafterType(e.type) && !isExtractorType(e.type)) continue;
    const ex = e.x + e.size / 2;
    const ey = e.y + e.size / 2;
    if (Math.hypot(bx - ex, by - ey) <= r) n++;
  }
  return n;
}

let cachedBeaconTick = -1;
let cachedBeaconPlanet = null;
let cachedBeacons = [];

function getActiveBeaconsCached() {
  if (cachedBeaconTick === State.tick && cachedBeaconPlanet === State.activePlanetId) {
    return cachedBeacons;
  }
  cachedBeaconTick = State.tick;
  cachedBeaconPlanet = State.activePlanetId;
  cachedBeacons = [];
  for (const b of State.entities.values()) {
    if (b.type === 'beacon' && b.powered && !b.paused && Array.isArray(b.modules) && b.modules.length > 0) {
      cachedBeacons.push(b);
    }
  }
  return cachedBeacons;
}

export function getEntityModuleEffects(ent) {
  const mods = Array.isArray(ent?.modules) ? ent.modules : [];
  let speedAdd = 0;
  let powerAdd = 0;
  let heatAdd = 0;
  let prodBonus = 0;
  let count = 0;
  for (const id of mods) {
    const m = MODULE_DEFS[id];
    if (!m) continue;
    speedAdd += m.speed;
    powerAdd += m.power;
    heatAdd += m.heat;
    prodBonus += m.prod;
    count++;
  }

  // Factor in nearby powered Beacons (50% module transmission per beacon, O(B) via per-tick cache)
  let beaconCount = 0;
  if (ent && ent.type !== 'beacon' && (isCrafterType(ent.type) || isExtractorType(ent.type))) {
    const beacons = getActiveBeaconsCached();
    if (beacons.length > 0) {
      const r = BUILDINGS.beacon?.beaconR || 5.5;
      const rSq = r * r;
      const ex = ent.x + (ent.size || 2) / 2;
      const ey = ent.y + (ent.size || 2) / 2;
      for (let i = 0; i < beacons.length; i++) {
        const b = beacons[i];
        const dx = (b.x + b.size / 2) - ex;
        const dy = (b.y + b.size / 2) - ey;
        if (dx * dx + dy * dy <= rSq) {
          beaconCount++;
          for (const id of b.modules) {
            const m = MODULE_DEFS[id];
            if (!m) continue;
            speedAdd += m.speed * 0.5;
            powerAdd += m.power * 0.4;
            heatAdd += m.heat * 0.4;
            prodBonus += m.prod * 0.5;
          }
        }
      }
    }
  }

  if (count === 0 && beaconCount === 0) {
    return { speedMult: 1, powerMult: 1, heatMult: 1, prodBonus: 0, count: 0, beaconCount: 0 };
  }
  return {
    speedMult: Math.max(0.25, Math.min(5.0, 1 + speedAdd)),
    powerMult: Math.max(0.20, Math.min(4.5, 1 + powerAdd)),
    heatMult: Math.max(0.15, Math.min(4.0, 1 + heatAdd)),
    prodBonus: Math.max(0, Math.min(1.5, prodBonus)),
    count,
    beaconCount
  };
}
