import { WORLD_R, FIXED_DT } from '../data/constants.js?v=120';
import { BIOMES, DYSON_NODE_COST } from '../data/universe.js?v=120';
import { mulberry32, keyXY } from './math.js?v=120';
import { State } from './state.js?v=120';
import { getGalaxy, getSystem, getBody, expandUniverseWithNewGalaxy } from './universeGen.js?v=120';
import { createInitialWeather, getWeatherDef } from './weather.js?v=120';
import { createProdStats } from '../sim/prodStats.js?v=120';
import { createEntity } from '../sim/entities.js?v=120';
import { spawnDrones } from '../sim/drones.js?v=120';
import { subInv } from '../sim/inventory.js?v=120';

export function getActivePlanet() {
  return State.planets.get(State.activePlanetId) || null;
}

export function getActiveBiome() {
  const p = getActivePlanet();
  return BIOMES[p?.biome || 'temperate'] || BIOMES.temperate;
}

export function syncStateBackToPlanet(planet) {
  if (!planet) return;
  planet.ores = State.ores;
  planet.entities = State.entities;
  planet.grid = State.grid;
  planet.sorters = State.sorters;
  planet.ghosts = State.ghosts;
  planet.ghostGrid = State.ghostGrid;
  planet.heatGrid = State.heatGrid;
  planet.drones = State.drones;
  planet.particles = State.particles;
  planet.zones = State.zones;
  planet.hubId = State.hubId;
  planet.pylonLinks = State.pylonLinks;
  planet.powerGen = State.powerGen;
  planet.powerDemand = State.powerDemand;
  planet.powerSat = State.powerSat;
  planet.accChargeMW = State.accChargeMW;
  planet.accStoredMJ = State.accStoredMJ;
  planet.accCapMJ = State.accCapMJ;
}

export function bindPlanetToState(planet) {
  if (!planet) return;
  State.ores = planet.ores;
  State.entities = planet.entities;
  State.grid = planet.grid;
  State.sorters = planet.sorters;
  State.ghosts = planet.ghosts;
  State.ghostGrid = planet.ghostGrid;
  State.heatGrid = planet.heatGrid;
  State.drones = planet.drones;
  State.particles = planet.particles;
  State.zones = Array.isArray(planet.zones) ? planet.zones : (planet.zones = []);
  State.activeZoneId = State.zones[0]?.id ?? null;
  State.zonePaintMode = null;
  State.zoneRectStart = null;
  State.hubId = planet.hubId;
  State.pylonLinks = planet.pylonLinks;
  State.powerGen = planet.powerGen;
  State.powerDemand = planet.powerDemand;
  State.powerSat = planet.powerSat;
  State.accChargeMW = planet.accChargeMW || 0;
  State.accStoredMJ = planet.accStoredMJ || 0;
  State.accCapMJ = planet.accCapMJ || 0;
}

/**
 * Generates a fresh planet surface procedurally using its universe body definition.
 */
export function createPlanetState(bodyId, baseSeed) {
  const body = getBody(bodyId);
  if (!body || body.kind !== 'planet') return null;
  const biome = BIOMES[body.biome] || BIOMES.temperate;
  const ambientTemp = body.ambientTemp ?? biome.ambientTemp;
  const solarMult = body.solarMult ?? biome.solarMult;
  const orbitR = body.orbitR ?? 0.42;
  const sunDistAU = body.sunDistAU ?? +(0.35 + orbitR * 2.4).toFixed(2);
  const rotationSpeed = body.rotationSpeed ?? 1.0;
  const dayLengthSec = body.dayLengthSec ?? 360;
  const dayPhaseOffset = body.dayPhaseOffset ?? 0.30;
  const windMult = body.windMult ?? 1.0;
  const windPhase = body.windPhase ?? 0;
  const richness = body.richness ?? 1.0;

  const heatGrid = new Float32Array((WORLD_R * 2) * (WORLD_R * 2));
  heatGrid.fill(ambientTemp);

  const planet = {
    id: body.id,
    galaxyId: body.galaxyId,
    systemId: body.systemId,
    name: body.name,
    biome: biome.id,
    ambientTemp,
    solarMult,
    orbitR,
    sunDistAU,
    rotationSpeed,
    dayLengthSec,
    dayPhaseOffset,
    windMult,
    windPhase,
    richness,
    ores: new Map(),
    entities: new Map(),
    grid: new Map(),
    sorters: new Map(),
    ghosts: new Map(),
    ghostGrid: new Map(),
    heatGrid,
    drones: [],
    particles: [],
    zones: [],
    hubId: null,
    pylonLinks: [],
    powerGen: 2.0,
    powerDemand: 0.0,
    powerSat: 1.0,
    accChargeMW: 0.0,
    accStoredMJ: 0.0,
    accCapMJ: 0.0,
    weather: createInitialWeather(),
    prodStats: createProdStats(),
    camX: 0,
    camY: 0,
    camZoom: 1.35
  };

  let hash = baseSeed || 73319;
  for (let i = 0; i < bodyId.length; i++) hash = ((hash * 31) + bodyId.charCodeAt(i)) >>> 0;
  const rng = mulberry32(hash);

  const placePatch = (cx, cy, type, rad, base) => {
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        if (Math.hypot(dx, dy) <= rad + (rng() - 0.45) * 1.1) {
          const tx = cx + dx;
          const ty = cy + dy;
          if (Math.abs(tx) < 5 && Math.abs(ty) < 5) continue;
          if (Math.abs(tx) >= WORLD_R - 1 || Math.abs(ty) >= WORLD_R - 1) continue;
          const dist = Math.hypot(tx, ty);
          const amt = Math.floor(base * richness * (State.diffRichnessMult || 1) * (1 + dist / 30) * (0.8 + rng() * 0.45));
          planet.ores.set(keyXY(tx, ty), { type, amount: amt, max: amt });
        }
      }
    }
  };

  const resList = body.resources;
  const starterOffsets = [
    [-10, -7], [10, -6], [-9, 9], [10, 9], [0, -12], [0, 12]
  ];
  resList.forEach((resType, idx) => {
    const [ox, oy] = starterOffsets[idx % starterOffsets.length];
    const baseAmt = idx === 0 ? 1300 : 1050;
    placePatch(ox, oy, resType, 3, baseAmt);
  });

  for (let i = 0; i < 120; i++) {
    const a = rng() * Math.PI * 2;
    const d = 18 + rng() * (WORLD_R - 26);
    const resType = (i % 3 === 0) ? resList[0] : resList[i % resList.length];
    placePatch(
      Math.round(Math.cos(a) * d),
      Math.round(Math.sin(a) * d),
      resType,
      2 + Math.floor(rng() * 3),
      1150
    );
  }

  const prevPlanet = getActivePlanet();
  if (prevPlanet) syncStateBackToPlanet(prevPlanet);

  State.planets.set(planet.id, planet);
  bindPlanetToState(planet);

  const hub = createEntity('hub', -2, -2, 0);
  hub.inv = body.startColonized
    ? {}
    : { fe_p: 120, cu_p: 80, steel: 60, circuit: 35, gear: 40 };
  State.hubId = hub.id;
  planet.hubId = hub.id;
  spawnDrones();
  syncStateBackToPlanet(planet);

  if (prevPlanet && prevPlanet.id !== planet.id) {
    bindPlanetToState(prevPlanet);
  }

  return planet;
}

export function expandPlanetOuterOres(planet, baseSeed = State.seed) {
  if (!planet || !planet.ores || WORLD_R <= 64) return;
  const body = getBody(planet.id);
  const resList = body?.resources;
  if (!resList || !resList.length) return;

  // Check if planet already has deposits in the expanded outer ring (|x| >= 65 or |y| >= 65)
  let hasOuterRing = false;
  const existingTypes = new Set();
  for (const [k, o] of planet.ores.entries()) {
    if (o?.type) existingTypes.add(o.type);
    const [ox, oy] = k.split(',').map(Number);
    if (Math.abs(ox) >= 65 || Math.abs(oy) >= 65) hasOuterRing = true;
  }

  let hash = (baseSeed || 73319) ^ 0x5f3759df;
  for (let i = 0; i < planet.id.length; i++) hash = ((hash * 31) + planet.id.charCodeAt(i)) >>> 0;
  const rng = mulberry32(hash);
  const richness = planet.richness ?? body?.richness ?? 1.0;

  // Ensure new exotic/bio ores appear on existing planets if missing
  const missingExotics = resList.filter(r =>
    (r === 'bio' || r === 'plasma_ore' || r === 'ether_ore' || r === 'neutronium_ore') && !existingTypes.has(r)
  );
  for (const exType of missingExotics) {
    for (let p = 0; p < 5; p++) {
      const a = rng() * Math.PI * 2;
      const d = 34 + rng() * (WORLD_R - 46);
      const cx = Math.round(Math.cos(a) * d);
      const cy = Math.round(Math.sin(a) * d);
      const rad = 2 + Math.floor(rng() * 2);
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          if (Math.hypot(dx, dy) <= rad + 0.35) {
            const tx = cx + dx;
            const ty = cy + dy;
            if (Math.abs(tx) >= WORLD_R - 1 || Math.abs(ty) >= WORLD_R - 1) continue;
            const k = keyXY(tx, ty);
            if (!planet.ores.has(k)) {
              const amt = Math.floor(1400 * richness * (0.85 + rng() * 0.4));
              planet.ores.set(k, { type: exType, amount: amt, max: amt });
            }
          }
        }
      }
    }
  }

  if (hasOuterRing) return;

  for (let i = 0; i < 76; i++) {
    const a = rng() * Math.PI * 2;
    const d = 68 + rng() * (WORLD_R - 76);
    const cx = Math.round(Math.cos(a) * d);
    const cy = Math.round(Math.sin(a) * d);
    const rad = 2 + Math.floor(rng() * 3);
    const resType = (i % 3 === 0) ? resList[0] : resList[i % resList.length];
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        if (Math.hypot(dx, dy) <= rad + (rng() - 0.45) * 1.1) {
          const tx = cx + dx;
          const ty = cy + dy;
          // Never touch the legacy [-64, 64] interior where existing buildings might live
          if (Math.abs(tx) < 65 && Math.abs(ty) < 65) continue;
          if (Math.abs(tx) >= WORLD_R - 1 || Math.abs(ty) >= WORLD_R - 1) continue;
          const dist = Math.hypot(tx, ty);
          const amt = Math.floor(1150 * richness * (1 + dist / 30) * (0.8 + rng() * 0.45));
          planet.ores.set(keyXY(tx, ty), { type: resType, amount: amt, max: amt });
        }
      }
    }
  }
}

export function switchPlanet(planetId, Cam = null) {
  const target = State.planets.get(planetId);
  if (!target) return false;
  const cur = getActivePlanet();
  if (cur) {
    syncStateBackToPlanet(cur);
    if (Cam) {
      cur.camX = Cam.x;
      cur.camY = Cam.y;
      cur.camZoom = Cam.zoom;
    }
  }
  State.activePlanetId = target.id;
  State.activeSystemId = target.systemId;
  State.activeGalaxyId = target.galaxyId || getSystem(target.systemId)?.galaxyId || 'gal_0';
  bindPlanetToState(target);
  if (Cam) {
    Cam.x = target.camX ?? 0;
    Cam.y = target.camY ?? 0;
    Cam.zoom = target.camZoom ?? 1.35;
  }
  State.selectedId = null;
  State.selectedSorterId = null;
  State.selectedGhostId = null;
  State.selectedOre = null;
  State.selectedLineIds = null;
  State.multiSelIds = [];
  State.multiSelSorterIds = [];
  State.boxSelect = null;
  State.sorterStart = null;
  State.beltAnchor = null;
  State.movingEntityId = null;
  State.movingSorterId = null;
  State.craftOpen = false;
  return true;
}

export function getAllHubs() {
  const hubs = [];
  const active = getActivePlanet();
  if (active) {
    const h = active.entities.get(active.hubId);
    if (h) hubs.push(h);
  }
  for (const p of State.planets.values()) {
    if (active && p.id === active.id) continue;
    const h = p.entities.get(p.hubId);
    if (h) hubs.push(h);
  }
  return hubs;
}

export function getHomePlanet() {
  return State.planets.get('terra') || State.planets.values().next().value || null;
}

export function getMilestoneScopeLabel() {
  if (State.interconnectedHubs) {
    return State.siloSync ? 'Hubs + Silos Interconnectés' : 'Hubs Interconnectés';
  }
  const home = getHomePlanet();
  const hName = home?.name || 'Planète mère';
  return State.siloSync ? `Hub + Silos · ${hName}` : `Hub · ${hName}`;
}

export function getAllGlobalStorages() {
  const pushPlanetSilos = (p, out) => {
    if (!p) return;
    const ents = p.id === State.activePlanetId ? State.entities : p.entities;
    if (!ents) return;
    for (const e of ents.values()) {
      if (e.type === 'silo') out.push(e);
    }
  };

  // Before 'Hubs Interconnectés' (s7_3), resources must be repatriated to the Home Planet (terra)!
  if (!State.interconnectedHubs) {
    const home = getHomePlanet();
    if (!home) return [];
    const ents = home.id === State.activePlanetId ? State.entities : home.entities;
    const hub = ents?.get(home.hubId);
    const out = hub ? [hub] : [];
    if (State.siloSync) pushPlanetSilos(home, out);
    return out;
  }

  const hubs = getAllHubs();
  if (!State.siloSync) return hubs;
  const silos = [];
  const active = getActivePlanet();
  if (active) pushPlanetSilos(active, silos);
  for (const p of State.planets.values()) {
    if (active && p.id === active.id) continue;
    pushPlanetSilos(p, silos);
  }
  return [...hubs, ...silos];
}

export function getGlobalHubCount(itemId) {
  let total = 0;
  for (const st of getAllGlobalStorages()) total += (st.inv?.[itemId] || 0);
  return total;
}

export function canAffordGlobal(cost) {
  if (!cost) return true;
  for (const [k, q] of Object.entries(cost)) {
    if (getGlobalHubCount(k) < q) return false;
  }
  return true;
}

export function spendGlobal(cost) {
  if (!canAffordGlobal(cost)) return false;
  const storages = getAllGlobalStorages();
  for (const [k, q] of Object.entries(cost)) {
    let rem = q;
    for (const st of storages) {
      if (rem <= 0) break;
      const avail = st.inv?.[k] || 0;
      if (avail > 0) {
        const take = Math.min(avail, rem);
        subInv(st.inv, k, take);
        rem -= take;
      }
    }
  }
  return true;
}

export function formatDayLength(sec) {
  const s = Math.max(1, Math.round(sec || 360));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r > 0 ? `${m}m ${String(r).padStart(2, '0')}s` : `${m}m`;
}

export function getPlanetDayState(planet = getActivePlanet(), simTime = State.tick * FIXED_DT) {
  const p = planet || {};
  const orbitR = p.orbitR ?? 0.42;
  const sunDistAU = p.sunDistAU ?? +(0.35 + orbitR * 2.4).toFixed(2);
  const rotationSpeed = p.rotationSpeed ?? 1.0;
  const dayLengthSec = Math.max(240, p.dayLengthSec ?? 360);
  const dayPhaseOffset = p.dayPhaseOffset ?? 0.30;
  const solarMult = p.solarMult ?? 1.0;
  const windMult = p.windMult ?? 1.0;
  const windPhase = p.windPhase ?? 0;
  const weather = getWeatherDef(p.weather?.id || 'clear');

  const phase = (((simTime / dayLengthSec) + dayPhaseOffset) % 1 + 1) % 1;
  // 0.0 = minuit, 0.25 = aube, 0.50 = midi, 0.75 = crépuscule
  const rawElev = -Math.cos(phase * Math.PI * 2);
  // Distance to star shifts daylight plateau (closer = slightly longer/brighter days; farther = dimmer/shorter)
  const distBias = (0.50 - orbitR) * 0.18;
  const effElev = Math.max(-1, Math.min(1, rawElev + distBias));

  // Solar output curve: 0 during night, smooth ramp across dawn/dusk, 1.0 at noon (scaled by weather!)
  let solarFactor = 0;
  if (effElev > -0.06) {
    const t = Math.min(1, (effElev + 0.06) / 0.42);
    solarFactor = Math.sin(t * Math.PI * 0.5) * weather.solarMult;
  }
  const daylight = Math.max(0, Math.min(1, (effElev + 0.18) / 0.52));
  const nightDarkness = 1 - daylight;
  const twilightFactor = Math.max(0, 1 - Math.abs(effElev) / 0.28);

  const windGust = 1 + 0.14 * Math.sin(simTime * 0.17 + windPhase);
  const windNow = +(windMult * windGust * weather.windMult).toFixed(2);

  const totalMins = Math.floor(phase * 1440);
  const hh = String(Math.floor(totalMins / 60) % 24).padStart(2, '0');
  const mm = String(totalMins % 60).padStart(2, '0');
  const clockStr = `${hh}:${mm}`;

  let periodLabel = 'Jour';
  let icon = '☀';
  if (solarFactor <= 0.02) {
    periodLabel = 'Nuit';
    icon = '☾';
  } else if (solarFactor < 0.72) {
    periodLabel = phase < 0.5 ? 'Aube' : 'Crépuscule';
    icon = '◐';
  }

  return {
    phase,
    sunElevation: effElev,
    daylight,
    solarFactor,
    nightDarkness,
    twilightFactor,
    isNight: solarFactor <= 0.02,
    periodLabel,
    icon,
    clockStr,
    dayLengthSec,
    dayLengthStr: formatDayLength(dayLengthSec),
    rotationSpeed,
    sunDistAU,
    solarMult,
    windMult,
    windNow,
    weather,
    weatherTempDelta: weather.tempDelta || 0,
    weatherCoolMult: weather.coolMult || 1.0,
    weatherTimer: Math.max(0, Math.ceil(p.weather?.timer || 0))
  };
}

export function getSpaceVisionLevel() {
  if (State.unlockedTech.j7) return 3; // Univers (plusieurs galaxies + scan infini)
  if (State.unlockedTech.j4) return 2; // Galaxie (autres systèmes stellaires)
  if (State.unlockedTech.j2) return 1; // Système Solaire (autres planètes du système natal)
  return 0; // Surface uniquement (aucune carte spatiale)
}

export function hasSpaceMapUnlocked() {
  return getSpaceVisionLevel() >= 1;
}

export function hasGalaxyMapUnlocked() {
  return getSpaceVisionLevel() >= 2;
}

export function hasUniverseMapUnlocked() {
  return getSpaceVisionLevel() >= 3;
}

export function isGalaxyUnlocked(galaxyId) {
  const gal = getGalaxy(galaxyId);
  if (!gal) return false;
  return !gal.reqTech || Boolean(State.unlockedTech[gal.reqTech]);
}

export function isSystemUnlocked(systemId) {
  const sys = getSystem(systemId);
  if (!sys) return false;
  if (!isGalaxyUnlocked(sys.galaxyId)) return false;
  return !sys.reqTech || Boolean(State.unlockedTech[sys.reqTech]);
}

export function isBodyUnlocked(bodyId) {
  const body = getBody(bodyId);
  if (!body) return false;
  if (!isSystemUnlocked(body.systemId)) return false;
  return !body.reqTech || Boolean(State.unlockedTech[body.reqTech]);
}

export function colonizePlanet(bodyId) {
  const body = getBody(bodyId);
  if (!body || body.kind !== 'planet') return { ok: false, reason: 'Planète inconnue' };
  if (State.planets.has(bodyId)) return { ok: false, reason: 'Déjà colonisée' };
  if (!isBodyUnlocked(bodyId)) return { ok: false, reason: 'Technologie requise non débloquée' };
  if (!canAffordGlobal(body.colonizeCost)) return { ok: false, reason: 'Ressources insuffisantes dans tes Hubs' };

  spendGlobal(body.colonizeCost);
  const planet = createPlanetState(bodyId, State.seed);
  return { ok: true, planet };
}

export function deployGasCollector(bodyId) {
  const body = getBody(bodyId);
  if (!body || body.kind !== 'gas_giant') return { ok: false, reason: 'Corps invalide' };
  if (!isBodyUnlocked(bodyId)) return { ok: false, reason: 'Débloque Collecteurs Orbitaux (GAZ-1)' };
  const cur = State.gasCollectors[bodyId] || 0;
  if (cur >= body.maxCollectors) return { ok: false, reason: `Maximum atteint (${body.maxCollectors})` };
  if (!canAffordGlobal(body.collectorCost)) return { ok: false, reason: 'Ressources insuffisantes dans tes Hubs' };

  spendGlobal(body.collectorCost);
  State.gasCollectors[bodyId] = cur + 1;
  return { ok: true, count: State.gasCollectors[bodyId] };
}

export function canBuildDysonOn(systemId) {
  const sys = getSystem(systemId);
  if (!sys || !isSystemUnlocked(systemId)) return false;
  if (systemId === 'sys_home') return Boolean(State.unlockedTech.s_dyson_1);
  return Boolean(State.unlockedTech.s_dyson_2);
}

export function getSystemDysonMW(systemId) {
  const sys = getSystem(systemId);
  if (!sys) return 0;
  return (State.dysonSwarms[systemId] || 0) * sys.dysonMWPerNode * (State.dysonPowerMult || 1);
}

export function launchDysonNode(systemId) {
  const sys = getSystem(systemId);
  if (!sys) return { ok: false, reason: 'Système inconnu' };
  if (!canBuildDysonOn(systemId)) {
    return {
      ok: false,
      reason: systemId === 'sys_home'
        ? 'Débloque Voiles Solaires & Essaim de Dyson (DYS-1)'
        : 'Débloque Couronne de Dyson Galactique (DYS-2)'
    };
  }
  const cur = State.dysonSwarms[systemId] || 0;
  if (cur >= sys.dysonMaxNodes) return { ok: false, reason: `Essaim complet (${sys.dysonMaxNodes}/${sys.dysonMaxNodes})` };
  if (!canAffordGlobal(DYSON_NODE_COST)) return { ok: false, reason: 'Ressources insuffisantes dans tes Hubs' };

  spendGlobal(DYSON_NODE_COST);
  State.dysonSwarms[systemId] = cur + 1;
  return { ok: true, count: State.dysonSwarms[systemId] };
}

export function discoverNewGalaxy() {
  if (!State.unlockedTech.j7) {
    return { ok: false, reason: 'Débloque la Porte 7 (Planète du Seuil) pour scanner de nouvelles galaxies.' };
  }
  const scanCost = { probe: 5, fuel: 25, circuit: 30 };
  const cost = State.unlockedTech.opt_sci_1 ? scanCost : { frame: 20, fuel: 30, circuit: 35 };
  if (!canAffordGlobal(cost)) return { ok: false, reason: 'Ressources insuffisantes pour le scan intergalactique.' };
  spendGlobal(cost);
  State.universeGalaxyCount = (State.universeGalaxyCount || 3) + 1;
  const gal = expandUniverseWithNewGalaxy();
  return { ok: true, galaxy: gal };
}
