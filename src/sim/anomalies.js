import { ITEMS } from '../data/items.js?v=105';
import { State } from '../core/state.js?v=105';
import { getActivePlanet } from '../core/planets.js?v=105';
import { isFootprintCoveredByPower } from './diagnostics.js?v=105';
import { subInv } from './inventory.js?v=105';
import { spawnDrones } from './drones.js?v=105';

export const ANOMALY_DEFS = {
  void_gen: {
    id: 'void_gen',
    name: 'Générateur du Vide',
    color: '#c47cff',
    lore: 'Un condensateur d\'énergie du point zéro enfoui sous la croûte planétaire.',
    bonusText: '+40 MW d\'énergie propre permanente sur cette planète',
    terraCost: { steel: 35, circuit: 30, cu_p: 50 },
    colonyCost: { steel: 50, circuit: 45, h2cell: 20 }
  },
  resonator: {
    id: 'resonator',
    name: 'Résonateur Quantique',
    color: '#5ec9f2',
    lore: 'Une flèche cristalline antique qui synchronise les cycles de fabrication.',
    bonusText: '+30% vitesse de production & d\'extraction sur cette planète',
    terraCost: { gear: 45, circuit: 35, steel: 30 },
    colonyCost: { steel: 50, circuit: 50, poly: 25 }
  },
  cryo_core: {
    id: 'cryo_core',
    name: 'Stabilisateur Cryo-Thermique',
    color: '#6be09a',
    lore: 'Un puits thermique enfoui capable d\'absorber la chaleur industrielle excessive.',
    bonusText: '+25°C seuil de surchauffe & refroidissement ×1.4 sur cette planète',
    terraCost: { fe_p: 60, cu_p: 50, circuit: 25 },
    colonyCost: { steel: 45, circuit: 40, h2cell: 15 }
  },
  drone_nexus: {
    id: 'drone_nexus',
    name: 'Noyau Logistique Antique',
    color: '#f5c96b',
    lore: 'Un essaim de coordination logistique en sommeil depuis des millénaires.',
    bonusText: '+6 Drones & +25% vitesse des drones (bonus permanent Empire)',
    terraCost: { steel: 40, circuit: 40, gear: 40 },
    colonyCost: { steel: 60, circuit: 55, poly: 30 }
  }
};

const ANOMALY_KINDS = Object.keys(ANOMALY_DEFS);

function hashStr(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

function mulberry32(a) {
  return function () {
    let t = (a += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generatePlanetAnomalies(planet, seed = State.seed) {
  const pid = planet?.id || 'terra';
  const rng = mulberry32(hashStr(`${seed}_${pid}_anom_v1`));
  const isTerra = pid === 'terra';
  const count = 2;
  const list = [];
  const usedKinds = new Set();

  for (let i = 0; i < count; i++) {
    let kind = ANOMALY_KINDS[Math.floor(rng() * ANOMALY_KINDS.length)];
    let guard = 0;
    while (usedKinds.has(kind) && guard++ < 10) {
      kind = ANOMALY_KINDS[(ANOMALY_KINDS.indexOf(kind) + 1) % ANOMALY_KINDS.length];
    }
    usedKinds.add(kind);
    const def = ANOMALY_DEFS[kind];
    const angle = (i * Math.PI) + rng() * Math.PI * 0.85;
    const dist = 28 + Math.floor(rng() * 34); // 28..62 tiles from Hub
    const x = Math.round(Math.cos(angle) * dist);
    const y = Math.round(Math.sin(angle) * dist);

    list.push({
      id: `anom_${pid}_${i}`,
      kind,
      x,
      y,
      size: 3,
      activated: false,
      cost: { ...(isTerra ? def.terraCost : def.colonyCost) }
    });
  }
  return list;
}

export function ensurePlanetAnomalies(planet = getActivePlanet()) {
  if (!planet) return [];
  if (!Array.isArray(planet.anomalies) || planet.anomalies.length === 0) {
    planet.anomalies = generatePlanetAnomalies(planet, State.seed);
  }
  return planet.anomalies;
}

export function findAnomalyAt(tx, ty, planet = getActivePlanet()) {
  const list = ensurePlanetAnomalies(planet);
  for (const a of list) {
    if (tx >= a.x && tx < a.x + a.size && ty >= a.y && ty < a.y + a.size) {
      return a;
    }
  }
  return null;
}

let cachedAnomTick = -1;
let cachedAnomPlanetId = null;
let cachedAnomBonus = { bonusMW: 0, speedMult: 1.0, heatThreshBonus: 0, coolMult: 1.0 };

export function getPlanetAnomalyBonuses(planet = getActivePlanet()) {
  const pid = planet?.id || null;
  if (pid && pid === cachedAnomPlanetId && cachedAnomTick === State.tick) {
    return cachedAnomBonus;
  }
  const list = ensurePlanetAnomalies(planet);
  let bonusMW = 0;
  let speedMult = 1.0;
  let heatThreshBonus = 0;
  let coolMult = 1.0;
  for (const a of list) {
    if (!a.activated) continue;
    if (a.kind === 'void_gen') bonusMW += 40;
    else if (a.kind === 'resonator') speedMult += 0.30;
    else if (a.kind === 'cryo_core') {
      heatThreshBonus += 25;
      coolMult *= 1.4;
    }
  }
  const res = { bonusMW, speedMult, heatThreshBonus, coolMult };
  if (pid) {
    cachedAnomPlanetId = pid;
    cachedAnomTick = State.tick;
    cachedAnomBonus = res;
  }
  return res;
}

function getStockMap() {
  const map = {};
  for (const e of State.entities.values()) {
    if (e.type === 'hub' || e.type === 'silo' || e.type === 'orbital_hub') {
      for (const [k, q] of Object.entries(e.inv || {})) {
        map[k] = (map[k] || 0) + Math.floor(q);
      }
    }
  }
  return map;
}

export function getAnomalyActivationState(anom) {
  if (!anom) return { powered: false, canAfford: false, missing: [], stock: {} };
  const powered = isFootprintCoveredByPower(anom.x, anom.y, anom.size);
  const stock = getStockMap();
  const missing = [];
  for (const [k, q] of Object.entries(anom.cost || {})) {
    const have = stock[k] || 0;
    if (have < q) missing.push({ id: k, need: q, have });
  }
  return { powered, canAfford: missing.length === 0, missing, stock };
}

export function activateAnomaly(anomId) {
  const planet = getActivePlanet();
  const list = ensurePlanetAnomalies(planet);
  const anom = list.find(a => a.id === anomId);
  if (!anom) return { ok: false, error: 'Anomalie introuvable.' };
  if (anom.activated) return { ok: false, error: 'Déjà activée.' };

  const st = getAnomalyActivationState(anom);
  if (!st.powered) return { ok: false, error: 'Relie d\'abord l\'Anomalie au réseau électrique (Pylône).' };
  if (!st.canAfford) return { ok: false, error: 'Ressources insuffisantes dans le Hub / Silos.' };

  // Consume cost from Hub / Silos
  const sources = Array.from(State.entities.values())
    .filter(e => e.type === 'hub' || e.type === 'silo' || e.type === 'orbital_hub')
    .sort((a, b) => (a.type === 'hub' ? -1 : b.type === 'hub' ? 1 : 0));

  for (const [k, need] of Object.entries(anom.cost || {})) {
    let rem = need;
    for (const src of sources) {
      if (rem <= 0) break;
      const take = Math.min(rem, Math.floor(src.inv?.[k] || 0));
      if (take > 0) {
        subInv(src.inv, k, take);
        rem -= take;
      }
    }
  }

  anom.activated = true;
  if (anom.kind === 'drone_nexus') {
    State.maxDrones = (State.maxDrones || 8) + 6;
    State.droneSpeedMult = Number(((State.droneSpeedMult || 1) * 1.25).toFixed(3));
    spawnDrones();
  }
  const def = ANOMALY_DEFS[anom.kind];
  return { ok: true, def };
}
