import { WORLD_R } from '../data/constants.js?v=120';
import { isLiquidResource } from '../data/items.js?v=120';
import { BUILDINGS, isSorterType, isMinerType, isAssemblerType } from '../data/buildings.js?v=120';
import { RECIPES } from '../data/recipes.js?v=120';
import { syncUnlocksFromTech } from '../data/techTree.js?v=120';
import { BIOMES } from '../data/universe.js?v=120';
import { keyXY } from './math.js?v=120';
import { State, resetState, applyDifficultyPreset } from './state.js?v=120';
import { generateUniverse, getBody, getSystem } from './universeGen.js?v=120';
import {
  getActivePlanet, bindPlanetToState, syncStateBackToPlanet, expandPlanetOuterOres
} from './planets.js?v=120';
import { spawnDrones } from '../sim/drones.js?v=120';
import { addInv } from '../sim/inventory.js?v=120';
import { createInitialWeather } from './weather.js?v=120';
import { createProdStats } from '../sim/prodStats.js?v=120';
import { serializeZones, deserializeZones } from '../sim/zones.js?v=120';
import { clearAllHistory } from '../sim/history.js?v=120';
import { ensurePlanetAnomalies } from '../sim/anomalies.js?v=120';

function serializePlanet(p) {
  return {
    id: p.id,
    galaxyId: p.galaxyId,
    systemId: p.systemId,
    name: p.name,
    biome: p.biome,
    ambientTemp: p.ambientTemp,
    solarMult: p.solarMult,
    orbitR: p.orbitR,
    sunDistAU: p.sunDistAU,
    rotationSpeed: p.rotationSpeed,
    dayLengthSec: p.dayLengthSec,
    dayPhaseOffset: p.dayPhaseOffset,
    windMult: p.windMult,
    windPhase: p.windPhase,
    weather: p.weather || createInitialWeather(),
    richness: p.richness ?? 1.0,
    hubId: p.hubId,
    camX: p.camX ?? 0,
    camY: p.camY ?? 0,
    camZoom: p.camZoom ?? 1.35,
    ores: Array.from(p.ores.entries()),
    entities: Array.from(p.entities.values()),
    sorters: Array.from(p.sorters.values()),
    ghosts: Array.from(p.ghosts.values()),
    zones: serializeZones(p.zones),
    anomalies: Array.isArray(p.anomalies) ? p.anomalies : [],
    raid: p.raid ? {
      timer: p.raid.timer ?? 420,
      wavesCleared: p.raid.wavesCleared || 0,
      flank: p.raid.flank || 0,
      warningFired: Boolean(p.raid.warningFired),
      outposts: Array.isArray(p.raid.outposts) ? p.raid.outposts : []
    } : null
  };
}

function restorePlanetData(pd) {
  const body = getBody(pd.id) || getBody('terra');
  const biome = BIOMES[pd.biome || body?.biome || 'temperate'] || BIOMES.temperate;
  const ambientTemp = pd.ambientTemp ?? body?.ambientTemp ?? biome.ambientTemp;
  const heatGrid = new Float32Array((WORLD_R * 2) * (WORLD_R * 2));
  heatGrid.fill(ambientTemp);

  const planetId = body ? body.id : pd.id;
  const sysId = (body && body.systemId) || (getSystem(pd.systemId) ? pd.systemId : 'sys_home');
  const galId = (body && body.galaxyId) || getSystem(sysId)?.galaxyId || 'gal_0';

  const planet = {
    id: planetId,
    galaxyId: galId,
    systemId: sysId,
    name: pd.name || body?.name || planetId,
    biome: biome.id,
    ambientTemp,
    solarMult: pd.solarMult ?? body?.solarMult ?? biome.solarMult,
    orbitR: pd.orbitR ?? body?.orbitR ?? 0.42,
    sunDistAU: pd.sunDistAU ?? body?.sunDistAU ?? 1.36,
    rotationSpeed: pd.rotationSpeed ?? body?.rotationSpeed ?? 1.0,
    dayLengthSec: (pd.dayLengthSec && pd.dayLengthSec >= 240) ? pd.dayLengthSec : (body?.dayLengthSec ?? 360),
    dayPhaseOffset: pd.dayPhaseOffset ?? body?.dayPhaseOffset ?? 0.30,
    windMult: pd.windMult ?? body?.windMult ?? 1.0,
    windPhase: pd.windPhase ?? body?.windPhase ?? 0,
    richness: pd.richness ?? body?.richness ?? 1.0,
    ores: new Map(pd.ores || []),
    entities: new Map(),
    grid: new Map(),
    sorters: new Map(),
    ghosts: new Map(),
    ghostGrid: new Map(),
    heatGrid,
    drones: [],
    particles: [],
    zones: deserializeZones(pd.zones),
    anomalies: Array.isArray(pd.anomalies) ? pd.anomalies.map(a => ({ ...a, cost: { ...(a.cost || {}) } })) : [],
    raid: pd.raid ? {
      timer: pd.raid.timer ?? 420,
      wavesCleared: pd.raid.wavesCleared || 0,
      flank: pd.raid.flank || 0,
      warningFired: Boolean(pd.raid.warningFired),
      outposts: Array.isArray(pd.raid.outposts) ? pd.raid.outposts.map(o => ({ ...o })) : [],
      enemies: [],
      fighters: [],
      projectiles: [],
      explosions: [],
      destroyedQueue: []
    } : null,
    hubId: pd.hubId,
    pylonLinks: [],
    powerGen: 2.0,
    powerDemand: 0.0,
    powerSat: 1.0,
    accChargeMW: 0.0,
    accStoredMJ: 0.0,
    accCapMJ: 0.0,
    weather: pd.weather && pd.weather.id ? { ...pd.weather } : createInitialWeather(),
    prodStats: createProdStats(),
    camX: pd.camX ?? 0,
    camY: pd.camY ?? 0,
    camZoom: pd.camZoom ?? 1.35
  };

  expandPlanetOuterOres(planet, State.seed);
  ensurePlanetAnomalies(planet);

  const legacyRefunds = [];
  for (const e of (pd.entities || [])) {
    e._drone = null;
    // Migrate legacy miners placed on liquid deposits into hydraulic Pumps
    if (isMinerType(e.type)) {
      let hasSolid = false;
      let hasLiquid = false;
      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          const o = planet.ores.get(keyXY(e.x + dx, e.y + dy));
          if (o) {
            if (isLiquidResource(o.type)) hasLiquid = true;
            else hasSolid = true;
          }
        }
      }
      if (hasLiquid && !hasSolid) {
        e.type = e.type === 'miner3' ? 'pump3' : e.type === 'miner2' ? 'pump2' : 'pump';
      }
    }
    // Migrate legacy assemblers set to chemical recipes into Chemical Plants
    if (isAssemblerType(e.type) && e.recipeId && RECIPES[e.recipeId]?.machine === 'chemplant') {
      e.type = e.type === 'assembler3' ? 'chemplant3' : e.type === 'assembler2' ? 'chemplant2' : 'chemplant';
    }
    if (e.type === 'silo') {
      if (!Array.isArray(e.siloOfferItems)) {
        e.siloOfferItems = (e.siloMode === 'offer' && e.siloItem) ? [e.siloItem] : [];
      }
      if (!Array.isArray(e.siloRequestItems)) {
        e.siloRequestItems = (e.siloMode === 'request' && e.siloItem) ? [e.siloItem] : [];
      }
      if (!e.siloReqLimits || typeof e.siloReqLimits !== 'object') e.siloReqLimits = {};
    }
    if (e.type === 'hub') {
      if (!Array.isArray(e.hubRequestItems)) e.hubRequestItems = [];
      if (!e.hubReqLimits || typeof e.hubReqLimits !== 'object') e.hubReqLimits = {};
    }
    if (e.type === 'orbital_hub') {
      if (!e.orbitalMode) e.orbitalMode = 'send';
      if (!Array.isArray(e.orbitalSendItems)) {
        e.orbitalSendItems = (e.orbitalMode !== 'recv' && e.orbitalItem) ? [e.orbitalItem] : [];
      }
      if (!Array.isArray(e.orbitalRecvItems)) {
        e.orbitalRecvItems = (e.orbitalMode === 'recv' && e.orbitalItem) ? [e.orbitalItem] : [];
      }
      if (!e.orbitalSendLimits || typeof e.orbitalSendLimits !== 'object') e.orbitalSendLimits = {};
      if (!e.orbitalRecvLimits || typeof e.orbitalRecvLimits !== 'object') e.orbitalRecvLimits = {};
      e.orbitalCd = 0; // Reset dispatch cooldown (prevents legacy unbounded accumulator freeze)
      if (e.cargoCount === undefined) e.cargoCount = 1; // legacy orbital hub migration: 1 starter cargo
      if (!e.fuelInv || typeof e.fuelInv !== 'object') e.fuelInv = { h2cell: 10 };
      if (!e.orbitalBatch) e.orbitalBatch = BUILDINGS.orbital_hub?.batchSize || 25;
      if (!e.orbitalStatus) e.orbitalStatus = 'Prêt';
    }
    if (isSorterType(e.type)) {
      legacyRefunds.push(BUILDINGS[e.type]?.cost || {});
      if (e.underBelt) {
        const migrated = {
          id: e.id,
          type: e.underBelt.type,
          x: e.x,
          y: e.y,
          dir: e.underBelt.dir,
          size: 1,
          deconReq: false,
          powered: true,
          temp: e.temp ?? planet.ambientTemp,
          inv: {},
          outInv: {},
          recipeId: null,
          progress: 0,
          fuel: 0,
          active: false,
          eff: 1.0,
          items: e.underBelt.items || [],
          lanes: null
        };
        planet.entities.set(migrated.id, migrated);
        planet.grid.set(keyXY(migrated.x, migrated.y), migrated.id);
      }
      continue;
    }
    planet.entities.set(e.id, e);
    for (let dy = 0; dy < e.size; dy++) {
      for (let dx = 0; dx < e.size; dx++) {
        planet.grid.set(keyXY(e.x + dx, e.y + dy), e.id);
      }
    }
  }

  const hub = planet.entities.get(planet.hubId);
  if (hub && legacyRefunds.length) {
    for (const cost of legacyRefunds) {
      for (const [k, q] of Object.entries(cost)) addInv(hub.inv, k, q);
    }
  }

  for (const s of (pd.sorters || [])) {
    s._drone = null;
    planet.sorters.set(s.id, s);
  }

  for (const g of (pd.ghosts || [])) {
    g.droneId = null;
    planet.ghosts.set(g.id, g);
    if (!g.isSorterGhost) {
      for (let dy = 0; dy < g.size; dy++) {
        for (let dx = 0; dx < g.size; dx++) {
          planet.ghostGrid.set(keyXY(g.x + dx, g.y + dy), g.id);
        }
      }
    }
  }

  return planet;
}

let boundCam = null;

export const SaveSys = {
  KEY: 'coeur_univers_neutral_v4',

  bindCamera(cam) {
    boundCam = cam;
  },

  serialize() {
    const active = getActivePlanet();
    if (active) {
      syncStateBackToPlanet(active);
      if (boundCam) {
        active.camX = boundCam.x;
        active.camY = boundCam.y;
        active.camZoom = boundCam.zoom;
      }
    }

    return JSON.stringify({
      version: 6,
      seed: State.seed,
      difficulty: State.difficulty || 'standard',
      universeGalaxyCount: State.universeGalaxyCount || 3,
      tick: State.tick,
      nextId: State.nextId,
      activeGalaxyId: State.activeGalaxyId,
      activeSystemId: State.activeSystemId,
      activePlanetId: State.activePlanetId,
      maxDrones: State.maxDrones,
      droneSpeedMult: State.droneSpeedMult,
      minerSpeedMult: State.minerSpeedMult,
      beltSpeedMult: State.beltSpeedMult,
      sorterSpeedMult: State.sorterSpeedMult,
      crafterSpeedMult: State.crafterSpeedMult,
      powerGenMult: State.powerGenMult,
      solarBonusMult: State.solarBonusMult,
      pylonRangeBonus: State.pylonRangeBonus,
      heatThreshBonus: State.heatThreshBonus,
      heatGenMult: State.heatGenMult,
      coolMult: State.coolMult,
      radiatorRangeBonus: State.radiatorRangeBonus,
      siloCapBonus: State.siloCapBonus,
      siloSync: Boolean(State.siloSync),
      interconnectedHubs: Boolean(State.interconnectedHubs),
      depletionProb: State.depletionProb,
      neonGrid: State.neonGrid,
      turboDrones: State.turboDrones,
      diamondDrills: State.diamondDrills,
      dysonSwarms: State.dysonSwarms,
      dysonPowerMult: State.dysonPowerMult,
      gasCollectors: State.gasCollectors,
      gasAccum: State.gasAccum,
      orbitalBuffer: State.orbitalBuffer,
      spaceFlights: Array.isArray(State.spaceFlights) ? State.spaceFlights : [],
      spaceRouteStats: State.spaceRouteStats && typeof State.spaceRouteStats === 'object' ? State.spaceRouteStats : {},
      unlockedTech: State.unlockedTech,
      upgrades: State.upgrades,
      achievements: State.achievements || {},
      infiniteUpgrades: State.infiniteUpgrades || {},
      cargoDeliveries: State.cargoDeliveries || 0,
      blueprintPastedCount: State.blueprintPastedCount || 0,
      contracts: State.contracts || null,
      contractScore: State.contractScore || 0,
      contractBonusMult: State.contractBonusMult || 1.0,
      megaProjects: State.megaProjects || { orbital_ring: 0, stargate: 0, stellar_engine: 0 },
      milUpgrades: State.milUpgrades || { dmg: 0, range: 0, hp: 0 },
      raidsEnabledOverride: State.raidsEnabledOverride ?? null,
      seenTutorials: State.seenTutorials,
      tutorialsEnabled: State.tutorialsEnabled,
      pinnedTechId: State.pinnedTechId,
      pinnedItems: Array.isArray(State.pinnedItems) ? State.pinnedItems : [],
      planets: Array.from(State.planets.values()).map(serializePlanet)
    });
  },

  deserialize(raw) {
    try {
      const d = JSON.parse(raw);
      if (!d || (!Array.isArray(d.planets) && !Array.isArray(d.entities))) return false;

      const seed = d.seed || 73319;
      const galCount = Math.max(3, d.universeGalaxyCount || 3);
      resetState(seed);
      clearAllHistory();
      applyDifficultyPreset(d.difficulty || 'standard');
      generateUniverse(seed, galCount);
      State.universeGalaxyCount = galCount;

      State.tick = d.tick || 0;
      State.nextId = d.nextId || 100;
      State.maxDrones = d.maxDrones || 8;
      State.droneSpeedMult = d.droneSpeedMult || 1;
      State.minerSpeedMult = d.minerSpeedMult || 1;
      State.beltSpeedMult = d.beltSpeedMult || 1;
      State.sorterSpeedMult = d.sorterSpeedMult || 1;
      State.crafterSpeedMult = d.crafterSpeedMult || 1;
      State.powerGenMult = d.powerGenMult || 1;
      State.solarBonusMult = d.solarBonusMult || 1;
      State.pylonRangeBonus = d.pylonRangeBonus || 0;
      State.heatThreshBonus = d.heatThreshBonus || 0;
      State.heatGenMult = d.heatGenMult || 1;
      State.coolMult = d.coolMult || 1;
      State.radiatorRangeBonus = d.radiatorRangeBonus || 0;
      State.siloCapBonus = d.siloCapBonus || 0;
      State.siloSync = d.siloSync !== undefined ? Boolean(d.siloSync) : ((d.upgrades?.build || 0) >= 3);
      State.interconnectedHubs = d.interconnectedHubs !== undefined
        ? Boolean(d.interconnectedHubs)
        : Boolean(d.unlockedTech?.s7_3);
      State.depletionProb = d.depletionProb ?? 1;
      State.neonGrid = Boolean(d.neonGrid);
      State.turboDrones = Boolean(d.turboDrones);
      State.diamondDrills = Boolean(d.diamondDrills);
      State.dysonSwarms = d.dysonSwarms && typeof d.dysonSwarms === 'object' ? { ...d.dysonSwarms } : {};
      State.dysonPowerMult = d.dysonPowerMult || 1;
      State.gasCollectors = d.gasCollectors && typeof d.gasCollectors === 'object' ? { ...d.gasCollectors } : {};
      State.gasAccum = d.gasAccum && typeof d.gasAccum === 'object' ? { ...d.gasAccum } : {};
      State.orbitalBuffer = d.orbitalBuffer && typeof d.orbitalBuffer === 'object' ? { ...d.orbitalBuffer } : {};
      State.spaceFlights = Array.isArray(d.spaceFlights) ? d.spaceFlights.map(f => ({ ...f })) : [];
      State.spaceRouteStats = (d.spaceRouteStats && typeof d.spaceRouteStats === 'object') ? { ...d.spaceRouteStats } : {};
      State.unlockedTech = d.unlockedTech || { s1_1: true };
      State.upgrades = d.upgrades || { log: 0, chem: 0, pow: 0, therm: 0, build: 0 };
      State.achievements = (d.achievements && typeof d.achievements === 'object') ? { ...d.achievements } : {};
      State.infiniteUpgrades = (d.infiniteUpgrades && typeof d.infiniteUpgrades === 'object') ? { ...d.infiniteUpgrades } : {};
      State.cargoDeliveries = d.cargoDeliveries || 0;
      State.blueprintPastedCount = d.blueprintPastedCount || 0;
      State.contracts = (d.contracts && typeof d.contracts === 'object') ? JSON.parse(JSON.stringify(d.contracts)) : null;
      State.contractScore = d.contractScore || 0;
      State.contractBonusMult = d.contractBonusMult || 1.0;
      State.megaProjects = (d.megaProjects && typeof d.megaProjects === 'object')
        ? { orbital_ring: 0, stargate: 0, stellar_engine: 0, ...d.megaProjects }
        : { orbital_ring: 0, stargate: 0, stellar_engine: 0 };
      State.milUpgrades = (d.milUpgrades && typeof d.milUpgrades === 'object')
        ? { dmg: 0, range: 0, hp: 0, ...d.milUpgrades }
        : { dmg: 0, range: 0, hp: 0 };
      State.raidsEnabledOverride = d.raidsEnabledOverride !== undefined ? d.raidsEnabledOverride : null;
      State.seenTutorials = (d.seenTutorials && typeof d.seenTutorials === 'object') ? { ...d.seenTutorials } : {};
      State.tutorialsEnabled = d.tutorialsEnabled !== undefined ? Boolean(d.tutorialsEnabled) : true;
      State.pinnedTechId = d.pinnedTechId !== undefined ? d.pinnedTechId : 's1_2';
      State.pinnedItems = Array.isArray(d.pinnedItems) ? d.pinnedItems.slice(0, 8) : [];

      syncUnlocksFromTech(State.unlockedTech, BUILDINGS, RECIPES);

      State.planets.clear();
      if (Array.isArray(d.planets) && d.planets.length) {
        for (const pd of d.planets) {
          const planet = restorePlanetData(pd);
          State.planets.set(planet.id, planet);
        }
      } else {
        const homeBody = getBody('terra');
        const terra = restorePlanetData({
          id: 'terra',
          galaxyId: 'gal_0',
          systemId: 'sys_home',
          name: homeBody?.name || 'Terra',
          biome: 'temperate',
          ambientTemp: 20,
          solarMult: 1.0,
          hubId: d.hubId,
          ores: d.ores,
          entities: d.entities,
          sorters: d.sorters,
          ghosts: d.ghosts
        });
        State.planets.set('terra', terra);
      }

      for (const planet of State.planets.values()) {
        bindPlanetToState(planet);
        State.drones = [];
        spawnDrones();
        syncStateBackToPlanet(planet);
      }

      const targetId = (d.activePlanetId && State.planets.has(d.activePlanetId))
        ? d.activePlanetId
        : State.planets.keys().next().value;
      const activePlanet = State.planets.get(targetId);
      State.activePlanetId = activePlanet.id;
      State.activeSystemId = activePlanet.systemId;
      State.activeGalaxyId = activePlanet.galaxyId || 'gal_0';
      bindPlanetToState(activePlanet);
      if (boundCam) {
        boundCam.x = activePlanet.camX ?? 0;
        boundCam.y = activePlanet.camY ?? 0;
        boundCam.zoom = activePlanet.camZoom ?? 1.35;
      }

      return true;
    } catch {
      return false;
    }
  },

  save() {
    try {
      localStorage.setItem(this.KEY, this.serialize());
    } catch {
      // Ignore quota / private browsing errors
    }
  },

  load() {
    const raw = localStorage.getItem(this.KEY);
    return raw ? this.deserialize(raw) : false;
  }
};
