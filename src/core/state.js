import { WORLD_R, AMBIENT_TEMP } from '../data/constants.js?v=116';

export const DIFFICULTY_PRESETS = {
  relaxed: {
    id: 'relaxed',
    label: 'Détente (Riche)',
    desc: 'Gisements ×2 · Énergie -25% · Chaleur -25%',
    richnessMult: 2.0,
    powerMult: 0.75,
    heatMult: 0.75
  },
  standard: {
    id: 'standard',
    label: 'Standard',
    desc: 'Équilibrage normal (×1.0)',
    richnessMult: 1.0,
    powerMult: 1.0,
    heatMult: 1.0
  },
  hard: {
    id: 'hard',
    label: 'Industriel Extrême',
    desc: 'Gisements ×0.65 · Énergie +30% · Chaleur +30%',
    richnessMult: 0.65,
    powerMult: 1.30,
    heatMult: 1.30
  }
};

export function applyDifficultyPreset(diffId = 'standard') {
  const p = DIFFICULTY_PRESETS[diffId] || DIFFICULTY_PRESETS.standard;
  State.difficulty = p.id;
  State.diffRichnessMult = p.richnessMult;
  State.diffPowerMult = p.powerMult;
  State.diffHeatMult = p.heatMult;
  return p;
}

export const State = {
  seed: 73319,
  difficulty: 'standard',
  diffRichnessMult: 1.0,
  diffPowerMult: 1.0,
  diffHeatMult: 1.0,
  tick: 0,
  nextId: 1,
  ores: new Map(),
  entities: new Map(),
  grid: new Map(),
  sorters: new Map(),
  ghosts: new Map(),
  ghostGrid: new Map(),
  heatGrid: new Float32Array((WORLD_R * 2) * (WORLD_R * 2)),
  drones: [],
  particles: [],
  zones: [],
  hubId: null,
  maxDrones: 8,
  droneSpeedMult: 1.0,
  minerSpeedMult: 1.0,
  beltSpeedMult: 1.0,
  sorterSpeedMult: 1.0,
  crafterSpeedMult: 1.0,
  powerGenMult: 1.0,
  solarBonusMult: 1.0,
  pylonRangeBonus: 0,
  heatThreshBonus: 0,
  heatGenMult: 1.0,
  coolMult: 1.0,
  radiatorRangeBonus: 0,
  siloCapBonus: 0,
  siloSync: false,
  interconnectedHubs: false,
  depletionProb: 1.0,
  neonGrid: false,
  turboDrones: false,
  diamondDrills: false,
  unlockedTech: { s1_1: true },
  upgrades: { log: 0, chem: 0, pow: 0, therm: 0, build: 0 },
  seenTutorials: {},
  tutorialsEnabled: true,
  achievements: {},
  infiniteUpgrades: {},
  cargoDeliveries: 0,
  blueprintPastedCount: 0,
  pinnedTechId: 's1_2',
  pinnedItems: [],
  selectedTechId: 's1_2',
  powerGen: 2.0,
  powerDemand: 0.0,
  powerSat: 1.0,
  accChargeMW: 0.0,
  accStoredMJ: 0.0,
  accCapMJ: 0.0,
  pylonLinks: [],
  simSpeed: 1,
  // Multi-planet & Procedural Universe state
  universe: null,
  universeGalaxyCount: 3,
  activeGalaxyId: 'gal_0',
  activeSystemId: 'sys_home',
  activePlanetId: 'terra',
  planets: new Map(),
  dysonSwarms: {},
  dysonPowerMult: 1.0,
  gasCollectors: {},
  gasAccum: {},
  orbitalBuffer: {},
  spaceRoutes: [],
  spaceFlights: [],
  spaceRouteStats: {},
  altMode: true,
  elecOverlay: false,
  heatOverlay: false,
  zonesOverlay: true,
  bottleneckOverlay: false,
  defenseOverlay: false,
  searchPing: null,
  savedBlueprints: [],
  contracts: null,
  contractScore: 0,
  contractBonusMult: 1.0,
  megaProjects: { orbital_ring: 0, stargate: 0, stellar_engine: 0 },
  milUpgrades: { dmg: 0, range: 0, hp: 0 },
  raidsEnabledOverride: null,
  activeZoneId: null,
  zonePaintMode: null, // null | 'rect' | 'brush' | 'erase'
  zoneRectStart: null,
  dockCat: 1,
  openTierFamily: null,
  tierChoice: { belt: 'belt1', sorter: 'sorter1', miner: 'miner', pump: 'pump', furnace: 'furnace', assembler: 'assembler', chemplant: 'chemplant', wall: 'wall' },
  tool: 'inspect',
  toolDir: 1,
  selectedId: null,
  selectedSorterId: null,
  selectedGhostId: null,
  selectedOre: null,
  selectedAnomalyId: null,
  selectedLineIds: null,
  multiSelIds: [],
  multiSelSorterIds: [],
  blueprint: null,
  blueprintRot: 0,
  boxSelect: null,
  sorterStart: null,
  beltAnchor: null,
  beltPathAxis: 'x',
  movingEntityId: null,
  movingSorterId: null,
  pendingSorter: null,
  craftOpen: false
};

export function resetState(seed) {
  State.seed = seed;
  State.tick = 0;
  State.nextId = 1;
  State.ores.clear();
  State.entities.clear();
  State.grid.clear();
  State.sorters.clear();
  State.ghosts.clear();
  State.ghostGrid.clear();
  State.heatGrid.fill(AMBIENT_TEMP);
  State.drones = [];
  State.particles = [];
  State.maxDrones = 8;
  State.droneSpeedMult = 1.0;
  State.minerSpeedMult = 1.0;
  State.beltSpeedMult = 1.0;
  State.sorterSpeedMult = 1.0;
  State.crafterSpeedMult = 1.0;
  State.powerGenMult = 1.0;
  State.solarBonusMult = 1.0;
  State.pylonRangeBonus = 0;
  State.heatThreshBonus = 0;
  State.heatGenMult = 1.0;
  State.coolMult = 1.0;
  State.radiatorRangeBonus = 0;
  State.siloCapBonus = 0;
  State.siloSync = false;
  State.interconnectedHubs = false;
  State.depletionProb = 1.0;
  State.neonGrid = false;
  State.turboDrones = false;
  State.diamondDrills = false;
  State.unlockedTech = { s1_1: true };
  State.upgrades = { log: 0, chem: 0, pow: 0, therm: 0, build: 0 };
  State.seenTutorials = {};
  State.tutorialsEnabled = true;
  State.achievements = {};
  State.infiniteUpgrades = {};
  State.cargoDeliveries = 0;
  State.blueprintPastedCount = 0;
  State.pinnedTechId = 's1_2';
  State.pinnedItems = [];
  State.selectedTechId = 's1_2';
  State.powerGen = 2.0;
  State.powerDemand = 0.0;
  State.powerSat = 1.0;
  State.pylonLinks = [];
  State.universe = null;
  State.universeGalaxyCount = 3;
  State.activeGalaxyId = 'gal_0';
  State.activeSystemId = 'sys_home';
  State.activePlanetId = 'terra';
  State.planets = new Map();
  State.dysonSwarms = {};
  State.dysonPowerMult = 1.0;
  State.gasCollectors = {};
  State.gasAccum = {};
  State.orbitalBuffer = {};
  State.spaceRoutes = [];
  State.spaceFlights = [];
  State.spaceRouteStats = {};
  State.selectedId = null;
  State.selectedSorterId = null;
  State.selectedGhostId = null;
  State.selectedOre = null;
  State.selectedAnomalyId = null;
  State.selectedLineIds = null;
  State.multiSelIds = [];
  State.multiSelSorterIds = [];
  State.boxSelect = null;
  State.sorterStart = null;
  State.beltAnchor = null;
  State.beltPathAxis = 'x';
  State.movingEntityId = null;
  State.movingSorterId = null;
  State.pendingSorter = null;
  State.simSpeed = 1;
  State.accChargeMW = 0;
  State.accStoredMJ = 0;
  State.accCapMJ = 0;
  State.sorterStart = null;
  State.craftOpen = false;
  State.openTierFamily = null;
  State.bottleneckOverlay = false;
  State.defenseOverlay = false;
  State.searchPing = null;
  State.contracts = null;
  State.contractScore = 0;
  State.contractBonusMult = 1.0;
  State.megaProjects = { orbital_ring: 0, stargate: 0, stellar_engine: 0 };
  State.milUpgrades = { dmg: 0, range: 0, hp: 0 };
  State.raidsEnabledOverride = null;
  State.tierChoice = { belt: 'belt1', sorter: 'sorter1', miner: 'miner', pump: 'pump', furnace: 'furnace', assembler: 'assembler', chemplant: 'chemplant', wall: 'wall' };
  applyDifficultyPreset('standard');
}
