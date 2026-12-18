import { WORLD_R } from '../data/constants.js?v=121';
import { ITEMS } from '../data/items.js?v=121';
import { BUILDINGS, isBeltType } from '../data/buildings.js?v=121';
import { State } from '../core/state.js?v=121';
import { getActivePlanet } from '../core/planets.js?v=121';
import { getHub, getAt, removeEntity, placeGhost } from './entities.js?v=121';
import { addInv, subInv } from './inventory.js?v=121';
import { captureEntityBpMeta } from './history.js?v=121';

export const FLANK_NAMES = ['Nord', 'Est', 'Sud', 'Ouest'];

export const RAID_TACTICS = {
  frontal:  { id: 'frontal',  name: 'Assaut Frontal',     desc: 'Vague équilibrée en formation sur un flanc.' },
  pincer:   { id: 'pincer',   name: 'Attaque en Pince',   desc: 'Assaut coordonné sur 2 flancs simultanément !' },
  commando: { id: 'commando', name: 'Commando Rapide',    desc: 'Escouade légère et rapide visant tes points faibles.' },
  siege:    { id: 'siege',    name: 'Siège Lourd',        desc: 'Unités blindées et Croiseurs en formation lourde.' }
};
const TACTIC_IDS = Object.keys(RAID_TACTICS);

export const MIL_UPGRADE_DEFS = {
  dmg:   { id: 'dmg',   name: 'Puissance de Feu',  desc: '+20% dégâts des Tourelles & Chasseurs', baseCost: 2, stepCost: 2, multPerLvl: 0.20 },
  range: { id: 'range', name: 'Optique Balistique', desc: '+12% portée des Tourelles',            baseCost: 2, stepCost: 2, multPerLvl: 0.12 },
  hp:    { id: 'hp',    name: 'Blindage Renforcé',  desc: '+25% PV des Murs, Boucliers & Bâtiments', baseCost: 2, stepCost: 2, multPerLvl: 0.25 }
};

const ENEMY_ARCHETYPES = {
  scout:       { name: 'Éclaireur',       hp: 85,  speed: 3.4, dmg: 10, range: 1.4, cd: 0.9,  col: '#ff5c6c', r: 0.34 },
  breaker:     { name: 'Briseur',         hp: 260, speed: 2.0, dmg: 26, range: 1.7, cd: 1.2,  col: '#ff8e47', r: 0.48 },
  cruiser:     { name: 'Croiseur',        hp: 680, speed: 1.4, dmg: 38, range: 5.5, cd: 1.35, col: '#d95cff', r: 0.65 },
  // Biome-exclusive enemies
  sapper:      { name: 'Drone Sapeur',    hp: 95,  speed: 3.1, dmg: 82, range: 1.4, cd: 0.5,  col: '#9be858', r: 0.38, suicide: true },
  sand_raider: { name: 'Raid des Sables', hp: 120, speed: 4.8, dmg: 15, range: 1.6, cd: 0.8,  col: '#e8b858', r: 0.38, huntExtractors: true },
  magma_golem: { name: 'Titan de Magma',  hp: 460, speed: 1.5, dmg: 34, range: 1.9, cd: 1.35, col: '#ff6038', r: 0.58, laserResist: 0.65, cryoVuln: 1.5 },
  frost_wraith:{ name: 'Spectre Glacial', hp: 210, speed: 2.5, dmg: 24, range: 4.0, cd: 1.2,  col: '#7ce8ff', r: 0.46, cryoImmune: true, shieldRatio: 0.52 },
  void_reaper: { name: 'Faucheur du Vide',hp: 380, speed: 2.4, dmg: 36, range: 3.6, cd: 1.2,  col: '#b86bff', r: 0.54, blinkCd: 4.5, bonusCores: 2 }
};

export const BIOME_ENEMY_INFO = {
  temperate: { kind: 'sapper',       name: 'Drone Sapeur',     color: '#9be858', trait: 'Fonce sur les murs et explose au contact — intercepter vite (Tourelles Balistiques).' },
  arid:      { kind: 'sand_raider',  name: 'Raid des Sables',  color: '#e8b858', trait: 'Ultra-rapide, cible les Foreuses & Pompes isolées — contrer avec Hangar Chasseurs.' },
  volcanic:  { kind: 'magma_golem',  name: 'Titan de Magma',   color: '#ff6038', trait: 'Résiste aux Lasers (-35%), vulnérable au Cryo (+50% dégâts gelé) & Munitions Perf/Uran.' },
  cryo:      { kind: 'frost_wraith', name: 'Spectre Glacial',  color: '#7ce8ff', trait: 'Immunisé au Cryo + bouclier énergétique — vulnérable aux Lasers & Canons Plasma.' },
  threshold: { kind: 'void_reaper',  name: 'Faucheur du Vide', color: '#b86bff', trait: 'Se téléporte par-dessus les murs (5 cases) — contrer avec Boucliers & Chasseurs (+2 Noy.H).' }
};

export function getPlanetBiomeEnemyKind(planet = getActivePlanet()) {
  if (!planet) return 'sapper';
  if (planet.galaxyId && planet.galaxyId !== 'gal_0') return 'void_reaper';
  return BIOME_ENEMY_INFO[planet.biome]?.kind || 'sapper';
}

let raidEventCallback = null;
export function setOnRaidEvent(fn) {
  raidEventCallback = fn;
}

export function getMilitaryMults() {
  const u = State.milUpgrades || { dmg: 0, range: 0, hp: 0 };
  return {
    dmgMult: 1 + (u.dmg || 0) * MIL_UPGRADE_DEFS.dmg.multPerLvl,
    rangeMult: 1 + (u.range || 0) * MIL_UPGRADE_DEFS.range.multPerLvl,
    hpMult: 1 + (u.hp || 0) * MIL_UPGRADE_DEFS.hp.multPerLvl
  };
}

export function getHostileCoreStock() {
  let total = 0;
  for (const e of State.entities.values()) {
    if (e.type === 'hub' || e.type === 'silo' || e.type === 'orbital_hub') {
      total += Math.floor(e.inv?.hostile_core || 0);
    }
  }
  return total;
}

export function getMilUpgradeCost(id) {
  const def = MIL_UPGRADE_DEFS[id];
  const lvl = State.milUpgrades?.[id] || 0;
  return def ? def.baseCost + lvl * def.stepCost : 999;
}

export function buyMilitaryUpgrade(id) {
  if (!MIL_UPGRADE_DEFS[id]) return { ok: false, error: 'Amélioration inconnue.' };
  if (!State.milUpgrades) State.milUpgrades = { dmg: 0, range: 0, hp: 0 };
  const cost = getMilUpgradeCost(id);
  if (getHostileCoreStock() < cost) {
    return { ok: false, error: `Manque de Noyaux Hostiles (${getHostileCoreStock()}/${cost}).` };
  }
  let rem = cost;
  for (const e of State.entities.values()) {
    if (rem <= 0) break;
    if (e.type !== 'hub' && e.type !== 'silo' && e.type !== 'orbital_hub') continue;
    const take = Math.min(rem, Math.floor(e.inv?.hostile_core || 0));
    if (take > 0) {
      subInv(e.inv, 'hostile_core', take);
      rem -= take;
    }
  }
  State.milUpgrades[id] = (State.milUpgrades[id] || 0) + 1;
  return { ok: true, def: MIL_UPGRADE_DEFS[id], lvl: State.milUpgrades[id] };
}

export function isRaidsEnabled() {
  if (State.raidsEnabledOverride !== null && State.raidsEnabledOverride !== undefined) {
    return Boolean(State.raidsEnabledOverride);
  }
  return State.difficulty !== 'relaxed' && Boolean(BUILDINGS.turret_gun?.unlocked);
}

export function toggleRaidsEnabled() {
  const next = !isRaidsEnabled();
  State.raidsEnabledOverride = next;
  return next;
}

export function getEntityMaxHp(e) {
  if (!e) return 100;
  const { hpMult } = getMilitaryMults();
  const def = BUILDINGS[e.type];
  const base = def?.maxHp || (e.type === 'hub' ? 1200 : (e.size || 1) >= 3 ? 260 : (e.size || 1) === 2 ? 180 : 90);
  return Math.round(base * hpMult);
}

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

function generatePlanetOutposts(planet) {
  const pid = planet?.id || 'terra';
  const rng = mulberry32(hashStr(`${State.seed}_${pid}_outposts_v1`));
  const count = pid === 'terra' ? 2 : 3;
  const outposts = [];
  for (let i = 0; i < count; i++) {
    const flank = i % 4;
    const baseAngle = flank === 0 ? -Math.PI / 2 : flank === 1 ? 0 : flank === 2 ? Math.PI / 2 : Math.PI;
    const angle = baseAngle + (rng() - 0.5) * 0.55;
    const dist = 50 + Math.floor(rng() * 30);
    const x = Math.round(Math.cos(angle) * dist);
    const y = Math.round(Math.sin(angle) * dist);
    const maxHp = pid === 'terra' ? 850 : 1250;
    outposts.push({
      id: `outpost_${pid}_${i}`,
      x,
      y,
      size: 3,
      flank,
      hp: maxHp,
      maxHp,
      destroyed: false
    });
  }
  return outposts;
}

export function ensurePlanetRaidState(planet = getActivePlanet()) {
  if (!planet) return null;
  if (!planet.raid || typeof planet.raid !== 'object') {
    planet.raid = {
      timer: 420,
      wavesCleared: 0,
      flank: Math.floor(Math.random() * 4),
      tactic: 'frontal',
      warningFired: false,
      enemies: [],
      fighters: [],
      projectiles: [],
      explosions: [],
      destroyedQueue: [],
      outposts: generatePlanetOutposts(planet),
      breachPoint: null,
      aiMemory: { flankDeaths: [0, 0, 0, 0], dmgBySource: { gun: 0, laser: 0, plasma: 0 }, wallHits: 0 }
    };
  }
  if (!planet.raid.tactic || !RAID_TACTICS[planet.raid.tactic]) planet.raid.tactic = 'frontal';
  if (!planet.raid.aiMemory) {
    planet.raid.aiMemory = { flankDeaths: [0, 0, 0, 0], dmgBySource: { gun: 0, laser: 0, plasma: 0 }, wallHits: 0 };
  }
  if (!Array.isArray(planet.raid.enemies)) planet.raid.enemies = [];
  if (!Array.isArray(planet.raid.fighters)) planet.raid.fighters = [];
  if (!Array.isArray(planet.raid.projectiles)) planet.raid.projectiles = [];
  if (!Array.isArray(planet.raid.explosions)) planet.raid.explosions = [];
  if (!Array.isArray(planet.raid.destroyedQueue)) planet.raid.destroyedQueue = [];
  if (!Array.isArray(planet.raid.outposts) || planet.raid.outposts.length === 0) {
    planet.raid.outposts = generatePlanetOutposts(planet);
  }
  return planet.raid;
}

export function computePlanetThreatLevel(planet = getActivePlanet()) {
  const raidsEnabled = isRaidsEnabled();
  const gates = ['j1', 'j2', 'j3', 'j4', 'j5a', 'j5b', 'j6a', 'j6b', 'j7', 'j8'];
  let gateCount = 0;
  for (const g of gates) if (State.unlockedTech?.[g]) gateCount++;
  const totalTechs = Object.keys(State.unlockedTech || {}).length;
  const techScore = gateCount * 0.9 + totalTechs * 0.06;

  const ents = planet && planet.id !== State.activePlanetId ? planet.entities : State.entities;
  let nonBelts = 0;
  if (ents) {
    for (const e of ents.values()) {
      if (!isBeltType(e.type) && e.type !== 'bridge' && e.type !== 'pylon') nonBelts++;
    }
  }
  const mw = planet ? (planet.powerDemand || State.powerDemand || 0) : (State.powerDemand || 0);
  const indScore = Math.min(6.0, mw / 22) + Math.min(3.5, nonBelts / 35);
  const raid = planet?.raid;
  const wavesCleared = raid?.wavesCleared || 0;
  const aliveOutposts = (raid?.outposts || []).filter(o => !o.destroyed).length;
  const outpostMult = (raid?.outposts?.length > 0 && aliveOutposts === 0) ? 0.6 : 1.0;
  const diffMult = State.difficulty === 'hard' ? 1.45 : 1.0;

  const level = Math.max(1.0, Number(((1 + techScore * 0.50 + indScore * 0.40 + wavesCleared * 0.30) * diffMult * outpostMult).toFixed(2)));
  const label = level >= 6 ? 'Critique' : level >= 3.5 ? 'Élevée' : level >= 2 ? 'Modérée' : 'Faible';
  return { level, label, raidsEnabled, techScore, indScore, aliveOutposts };
}

function getFlankSpawnPos(raid, flank, spread) {
  // Spawn from a living Pirate Outpost on this flank (or any living outpost) if available!
  const alive = (raid.outposts || []).filter(o => !o.destroyed);
  const matching = alive.find(o => o.flank === flank) || alive[0];
  if (matching) {
    return {
      x: matching.x + matching.size / 2 + (Math.random() - 0.5) * 4,
      y: matching.y + matching.size / 2 + (Math.random() - 0.5) * 4
    };
  }
  let maxR = 14;
  for (const e of State.entities.values()) {
    const r = Math.max(Math.abs(e.x), Math.abs(e.y));
    if (r > maxR) maxR = r;
  }
  const dist = Math.min(WORLD_R - 6, maxR + 22);
  if (flank === 0) return { x: spread, y: -dist };
  if (flank === 1) return { x: dist, y: spread };
  if (flank === 2) return { x: spread, y: dist };
  return { x: -dist, y: spread };
}

function spawnEnemy(raid, kind, flank, threatLevel, idx) {
  const arch = ENEMY_ARCHETYPES[kind] || ENEMY_ARCHETYPES.scout;
  const hpMult = 1 + (threatLevel - 1) * 0.24;
  const dmgMult = 1 + (threatLevel - 1) * 0.15;
  const spread = (idx - 3) * 2.2 + (Math.random() - 0.5) * 2.5;
  const pos = getFlankSpawnPos(raid, flank, spread);
  const maxHp = Math.round(arch.hp * hpMult);
  const maxShield = arch.shieldRatio ? Math.round(maxHp * arch.shieldRatio) : 0;
  raid.enemies.push({
    id: State.nextId++,
    kind,
    flank,
    x: pos.x,
    y: pos.y,
    hp: maxHp,
    maxHp,
    shield: maxShield,
    maxShield,
    speed: arch.speed,
    dmg: Math.round(arch.dmg * dmgMult),
    range: arch.range,
    cdMax: arch.cd,
    cd: Math.random() * 0.4,
    blinkTimer: arch.blinkCd ? (2.5 + Math.random() * 2) : 0,
    rallyTimer: 2.8,
    retreatTimer: 0,
    col: arch.col,
    r: arch.r,
    slowTimer: 0
  });
}

function pickAdaptiveFlank(raid) {
  const fd = raid?.aiMemory?.flankDeaths || [0, 0, 0, 0];
  // 75% chance to pick the flank with the FEWEST enemy deaths (probes player's weakest side!)
  if (Math.random() < 0.75) {
    let bestFlank = 0;
    let minD = Infinity;
    for (let f = 0; f < 4; f++) {
      const score = (fd[f] || 0) + Math.random() * 1.5;
      if (score < minD) { minD = score; bestFlank = f; }
    }
    return bestFlank;
  }
  return Math.floor(Math.random() * 4);
}

function pickNextTactic(threatLevel) {
  if (threatLevel < 1.8) return 'frontal';
  if (threatLevel < 3.0) return Math.random() < 0.5 ? 'frontal' : (Math.random() < 0.5 ? 'commando' : 'pincer');
  return TACTIC_IDS[Math.floor(Math.random() * TACTIC_IDS.length)];
}

function spawnRaidWave(planet, raid, threat) {
  const lvl = threat.level;
  const tactic = RAID_TACTICS[raid.tactic] ? raid.tactic : 'frontal';
  const biomeKind = getPlanetBiomeEnemyKind(planet);
  const flanks = tactic === 'pincer' ? [raid.flank, (raid.flank + 2) % 4] : [raid.flank];

  let scouts = Math.min(14, Math.max(2, Math.round(2 + lvl * 1.15)));
  let breakers = lvl >= 2.0 ? Math.min(8, Math.floor((lvl - 1.4) * 0.95)) : 0;
  let cruisers = lvl >= 3.8 ? Math.min(4, Math.floor((lvl - 3.2) * 0.55)) : 0;
  let biomeCount = Math.min(7, Math.max(1, Math.round(1 + lvl * 0.65)));

  if (tactic === 'commando') {
    scouts = Math.min(16, Math.round(scouts * 1.45));
    biomeCount = Math.min(8, Math.round(biomeCount * 1.35));
    breakers = Math.floor(breakers * 0.4);
    cruisers = 0;
  } else if (tactic === 'siege') {
    scouts = Math.max(2, Math.floor(scouts * 0.6));
    breakers = Math.min(10, Math.max(2, Math.round(breakers * 1.5 + 1)));
    cruisers = Math.min(5, Math.max(1, cruisers + 1));
  }

  // Adaptive AI counter-composition based on previous battle telemetry
  const mem = raid.aiMemory || { flankDeaths: [0, 0, 0, 0], dmgBySource: { gun: 0, laser: 0, plasma: 0 }, wallHits: 0 };
  const totDmg = (mem.dmgBySource.gun || 0) + (mem.dmgBySource.laser || 0) + (mem.dmgBySource.plasma || 0);
  const extraSappers = mem.wallHits >= 12 ? Math.min(4, Math.floor(mem.wallHits / 10)) : 0;
  const extraLaserCounters = (totDmg > 200 && (mem.dmgBySource.laser || 0) / totDmg > 0.45 && lvl >= 2.0) ? 2 : 0;

  let idx = 0;
  const pickF = () => flanks[idx % flanks.length];
  for (let i = 0; i < breakers; i++) { spawnEnemy(raid, 'breaker', pickF(), lvl, idx++); }
  for (let i = 0; i < biomeCount; i++) { spawnEnemy(raid, biomeKind, pickF(), lvl, idx++); }
  for (let i = 0; i < extraSappers; i++) { spawnEnemy(raid, 'sapper', pickF(), lvl, idx++); }
  for (let i = 0; i < extraLaserCounters; i++) { spawnEnemy(raid, 'magma_golem', pickF(), lvl, idx++); }
  for (let i = 0; i < scouts; i++) { spawnEnemy(raid, 'scout', pickF(), lvl, idx++); }
  for (let i = 0; i < cruisers; i++) { spawnEnemy(raid, 'cruiser', pickF(), lvl, idx++); }

  // Gently decay AI memory so player counter-adaptation works both ways
  for (let f = 0; f < 4; f++) mem.flankDeaths[f] = Math.round((mem.flankDeaths[f] || 0) * 0.72);
  mem.wallHits = Math.round((mem.wallHits || 0) * 0.6);
  mem.dmgBySource.gun = Math.round((mem.dmgBySource.gun || 0) * 0.6);
  mem.dmgBySource.laser = Math.round((mem.dmgBySource.laser || 0) * 0.6);
  mem.dmgBySource.plasma = Math.round((mem.dmgBySource.plasma || 0) * 0.6);

  raid.activeWaveThreat = lvl;
  raid.activeTactic = tactic;
  raid.warningFired = false;
  if (raidEventCallback && planet.id === State.activePlanetId) {
    raidEventCallback({
      kind: 'start',
      planetName: planet.name,
      flankName: tactic === 'pincer'
        ? `${FLANK_NAMES[flanks[0]]} + ${FLANK_NAMES[flanks[1]]}`
        : (FLANK_NAMES[raid.flank] || 'Nord'),
      tacticName: RAID_TACTICS[tactic].name,
      count: raid.enemies.length,
      threatLevel: lvl
    });
  }
}

export function triggerRaidNow(planet = getActivePlanet()) {
  if (!planet) return { ok: false, error: 'Aucune planète active.' };
  const raid = ensurePlanetRaidState(planet);
  if (raid.enemies.length > 0) {
    return { ok: false, error: `Un raid est déjà en cours (${raid.enemies.length} ennemis) !` };
  }
  const threat = computePlanetThreatLevel(planet);
  spawnRaidWave(planet, raid, threat);
  raid.timer = Math.max(300, Math.round(520 - threat.level * 18));
  raid.flank = pickAdaptiveFlank(raid);
  raid.tactic = pickNextTactic(threat.level);
  return { ok: true, count: raid.enemies.length, threatLevel: threat.level };
}

function pickEnemyTarget(en, isCommandoWave = false) {
  const arch = ENEMY_ARCHETYPES[en.kind] || {};
  let best = null;
  let bestScore = Infinity;
  const isSaboteur = isCommandoWave || en.kind === 'scout' || en.kind === 'sand_raider';
  for (const e of State.entities.values()) {
    if (isBeltType(e.type) || e.type === 'bridge') continue;
    const cx = e.x + e.size / 2;
    const cy = e.y + e.size / 2;
    const d = Math.hypot(cx - en.x, cy - en.y);
    let score = d;
    if (arch.huntExtractors && (e.type.startsWith('miner') || e.type.startsWith('pump'))) {
      score *= 0.48;
    } else if (isSaboteur && (e.type === 'pylon' || e.type === 'coalgen' || e.type === 'solar' || e.type === 'accumulator') && d < 18) {
      // Sabotage power grid (pylons & generators) to disable laser turrets & shields!
      score *= 0.56;
    } else if ((e.type === 'wall' || e.type === 'wall2' || e.type.startsWith('turret_')) && d < 8) {
      score *= arch.suicide ? 0.45 : 0.62;
    }
    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

function applyDamageToEnemy(en, dmg, sourceType = 'gun', raid = null) {
  const arch = ENEMY_ARCHETYPES[en.kind] || {};
  let mult = 1.0;
  if (arch.laserResist && sourceType === 'laser') mult *= arch.laserResist;
  if (arch.cryoVuln && en.slowTimer > 0) mult *= arch.cryoVuln;
  const finalDmg = dmg * mult;
  if (raid?.aiMemory?.dmgBySource && sourceType in raid.aiMemory.dmgBySource) {
    raid.aiMemory.dmgBySource[sourceType] += finalDmg;
  }
  if (en.maxShield > 0 && en.shield > 0) {
    const shMult = (sourceType === 'laser' || sourceType === 'plasma') ? 1.35 : 0.75;
    const effDmg = finalDmg * shMult;
    const abs = Math.min(en.shield, effDmg);
    en.shield -= abs;
    if (en.shield <= 1) en.retreatTimer = 3.5; // Shield broken -> brief tactical retreat to recharge!
    const rem = Math.max(0, effDmg - abs);
    en.hp -= rem;
    return;
  }
  en.hp -= finalDmg;
}

function absorbByPlanetaryShield(tx, ty, dmg) {
  for (const e of State.entities.values()) {
    if (e.type !== 'shield_gen' || !e.powered || e.paused) continue;
    if ((e.shieldHp || 0) <= 0) continue;
    const def = BUILDINGS.shield_gen;
    const cx = e.x + e.size / 2;
    const cy = e.y + e.size / 2;
    if (Math.hypot(tx - cx, ty - cy) <= (def.shieldR || 11.0)) {
      const absorbed = Math.min(e.shieldHp, dmg);
      e.shieldHp -= absorbed;
      e.shieldHitFlash = 0.25;
      return dmg - absorbed;
    }
  }
  return dmg;
}

function grantWaveLoot(planet, threatLevel) {
  const score = Math.round(140 * threatLevel);
  State.contractScore = (State.contractScore || 0) + score;
  const hub = getHub();
  const loot = {};
  if (hub) {
    const cores = Math.max(1, Math.round(threatLevel * 0.85));
    const steelQty = Math.round(15 + threatLevel * 8);
    const circQty = Math.round(8 + threatLevel * 5);
    addInv(hub.inv, 'hostile_core', cores);
    addInv(hub.inv, 'steel', steelQty);
    addInv(hub.inv, 'circuit', circQty);
    loot.hostile_core = cores;
    loot.steel = steelQty;
    loot.circuit = circQty;
    if (threatLevel >= 3.2 && ITEMS.mod_speed) {
      const mId = Math.random() < 0.5 ? 'mod_speed' : 'mod_prod';
      addInv(hub.inv, mId, 1);
      loot[mId] = 1;
    }
  }
  if (raidEventCallback && planet.id === State.activePlanetId) {
    raidEventCallback({ kind: 'victory', score, loot, wave: planet.raid.wavesCleared });
  }
}

function pickGunAmmo(e) {
  if ((e._ammoShots || 0) > 0) return { dmg: e._ammoDmg || 16, col: e._ammoCol || '#ffd875' };
  if ((e.inv?.ammo_u || 0) >= 1) {
    subInv(e.inv, 'ammo_u', 1);
    e._ammoShots = 4; e._ammoDmg = 42; e._ammoCol = '#78f065';
    return { dmg: 42, col: '#78f065' };
  }
  if ((e.inv?.ammo_ap || 0) >= 1) {
    subInv(e.inv, 'ammo_ap', 1);
    e._ammoShots = 4; e._ammoDmg = 26; e._ammoCol = '#ff9c47';
    return { dmg: 26, col: '#ff9c47' };
  }
  if ((e.inv?.ammo || 0) >= 1) {
    subInv(e.inv, 'ammo', 1);
    e._ammoShots = 4; e._ammoDmg = 16; e._ammoCol = '#ffd875';
    return { dmg: 16, col: '#ffd875' };
  }
  return null;
}

function isWallTile(tx, ty) {
  const e = getAt(Math.floor(tx), Math.floor(ty));
  return Boolean(e && (e.type === 'wall' || e.type === 'wall2'));
}

/**
 * Checks if a wall blocks the next step; if a breach exists within 4 tiles laterally,
 * returns a steering direction toward the breach (enabling killbox funnels!).
 * Otherwise returns the blocking wall entity so the enemy attacks it.
 */
function resolveWallObstacle(en, dirX, dirY, stepDist) {
  const nx = en.x + dirX * (stepDist + en.r * 0.65);
  const ny = en.y + dirY * (stepDist + en.r * 0.65);
  const blocker = getAt(Math.floor(nx), Math.floor(ny));
  if (!blocker || (blocker.type !== 'wall' && blocker.type !== 'wall2')) {
    return { blocked: false, steerX: dirX, steerY: dirY, blocker: null };
  }
  // Scan perpendicular tangent up to 4 tiles for an open breach
  const perpX = -dirY;
  const perpY = dirX;
  for (let off = 1; off <= 4; off++) {
    for (const sign of [1, -1]) {
      const cx = nx + perpX * off * sign;
      const cy = ny + perpY * off * sign;
      if (!isWallTile(cx, cy)) {
        const sx = cx - en.x;
        const sy = cy - en.y;
        const sl = Math.hypot(sx, sy) || 1;
        return { blocked: false, steerX: sx / sl, steerY: sy / sl, blocker: null };
      }
    }
  }
  return { blocked: true, steerX: 0, steerY: 0, blocker };
}

function selectTurretTarget(turret, enemies, cx, cy, rangeSq, splashR) {
  const prio = turret.targetPriority || 'auto';
  let best = null;
  let bestScore = -Infinity;

  for (const en of enemies) {
    if (en.hp <= 0) continue;
    const d2 = (en.x - cx) ** 2 + (en.y - cy) ** 2;
    if (d2 > rangeSq) continue;

    let score = 0;
    if (prio === 'closest') {
      score = -d2;
    } else if (prio === 'strong') {
      score = (en.hp + (en.shield || 0)) * 10 - Math.sqrt(d2);
    } else if (prio === 'weak') {
      score = -(en.hp + (en.shield || 0)) * 10 - Math.sqrt(d2);
    } else {
      // 'auto' — intelligent targeting by turret specialty!
      if (turret.type === 'turret_plasma') {
        // Aim at the densest enemy cluster to maximize AoE splash!
        const sSq = (splashR || 2.8) ** 2;
        let cluster = 0;
        for (const other of enemies) {
          if (other.hp > 0 && ((other.x - en.x) ** 2 + (other.y - en.y) ** 2) <= sSq) cluster++;
        }
        score = cluster * 500 + (en.hp + (en.shield || 0)) * 0.5 - Math.sqrt(d2);
      } else if (turret.type === 'turret_laser') {
        // Focus high-HP armored / shielded targets (Cruisers, Frost Wraiths, Titans)
        score = (en.hp + (en.shield || 0) * 1.6) * 4 - Math.sqrt(d2) * 3;
      } else {
        // Ballistic turret: prioritize Sappers (wall bombers!) first, then closest
        const sapperBonus = en.kind === 'sapper' ? 5000 : 0;
        score = sapperBonus - d2;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = en;
    }
  }
  return best;
}

export function updatePlanetRaids(planet, dt) {
  if (!planet) return;
  const raid = ensurePlanetRaidState(planet);
  const threat = computePlanetThreatLevel(planet);
  const mil = getMilitaryMults();

  // Fade visual projectiles & AoE explosions
  for (let i = raid.projectiles.length - 1; i >= 0; i--) {
    raid.projectiles[i].life -= dt;
    if (raid.projectiles[i].life <= 0) raid.projectiles.splice(i, 1);
  }
  for (let i = raid.explosions.length - 1; i >= 0; i--) {
    raid.explosions[i].life -= dt;
    if (raid.explosions[i].life <= 0) raid.explosions.splice(i, 1);
  }
  if (raid.breachPoint) {
    raid.breachPoint.timer -= dt;
    if (raid.breachPoint.timer <= 0) raid.breachPoint = null;
  }

  // 1. Wave timer countdown when no enemies are active
  if (raid.enemies.length === 0) {
    if (threat.raidsEnabled) {
      raid.timer -= dt;
      if (raid.timer <= 45 && !raid.warningFired) {
        raid.warningFired = true;
        const tac = RAID_TACTICS[raid.tactic] || RAID_TACTICS.frontal;
        if (raidEventCallback && planet.id === State.activePlanetId) {
          raidEventCallback({
            kind: 'warning',
            planetName: planet.name,
            flankName: raid.tactic === 'pincer'
              ? `${FLANK_NAMES[raid.flank]} + ${FLANK_NAMES[(raid.flank + 2) % 4]}`
              : (FLANK_NAMES[raid.flank] || 'Nord'),
            tacticName: tac.name,
            sec: Math.ceil(raid.timer),
            threatLevel: threat.level
          });
        }
      }
      if (raid.timer <= 0) {
        spawnRaidWave(planet, raid, threat);
        raid.timer = Math.max(300, Math.round(520 - threat.level * 18));
        raid.flank = pickAdaptiveFlank(raid);
        raid.tactic = pickNextTactic(threat.level);
      }
    }
  }

  // 2. Enemy AI: Boids separation, squad formation, turret-danger flanking, real wall collision & breach funneling
  if (raid.enemies.length > 0) {
    // Collect active turrets once for flanker danger avoidance
    const activeTurrets = [];
    for (const e of State.entities.values()) {
      if ((e.type === 'turret_gun' || e.type === 'turret_laser' || e.type === 'turret_plasma') && !e.paused) {
        activeTurrets.push({ x: e.x + 1, y: e.y + 1, r: (BUILDINGS[e.type]?.range || 9.5) + 1.5 });
      }
    }

    for (let ei = 0; ei < raid.enemies.length; ei++) {
      const en = raid.enemies[ei];
      const arch = ENEMY_ARCHETYPES[en.kind] || {};
      if (en.slowTimer > 0) en.slowTimer = Math.max(0, en.slowTimer - dt);
      if (en.maxShield > 0 && en.shield < en.maxShield) {
        en.shield = Math.min(en.maxShield, en.shield + 6 * dt);
      }
      let tgt = pickEnemyTarget(en, raid.activeTactic === 'commando');
      if (!tgt) continue;
      let tx = tgt.x + tgt.size / 2;
      let ty = tgt.y + tgt.size / 2;
      let dx = tx - en.x;
      let dy = ty - en.y;
      let dist = Math.hypot(dx, dy) || 0.001;
      const edgeDist = Math.max(0, dist - tgt.size * 0.45);
      const effSpeed = (en.slowTimer > 0 && !arch.cryoImmune) ? en.speed * 0.5 : en.speed;

      // Squad Rally Formation (brief staging at spawn so wave charges synchronized!)
      if ((en.rallyTimer || 0) > 0) {
        en.rallyTimer -= dt;
        // Spread gently via Boids separation only during staging
        for (let oi = 0; oi < raid.enemies.length; oi++) {
          if (oi === ei) continue;
          const o = raid.enemies[oi];
          const sdx = en.x - o.x;
          const sdy = en.y - o.y;
          const minSep = (en.r + o.r) * 1.8;
          const sd2 = sdx * sdx + sdy * sdy;
          if (sd2 > 0.0001 && sd2 < minSep * minSep) {
            const sd = Math.sqrt(sd2);
            en.x += (sdx / sd) * 1.6 * dt;
            en.y += (sdy / sd) * 1.6 * dt;
          }
        }
        en.angle = Math.atan2(dy, dx);
        continue;
      }

      // Shield-break Tactical Retreat (Frost Wraith falls back briefly to recharge shield!)
      if ((en.retreatTimer || 0) > 0) {
        en.retreatTimer -= dt;
        en.x -= (dx / dist) * effSpeed * 0.75 * dt;
        en.y -= (dy / dist) * effSpeed * 0.75 * dt;
        en.angle = Math.atan2(-dy, -dx);
        continue;
      }

      // Coordinated Breach Exploitation: nearby enemies rush through a newly opened wall breach!
      let breachX = 0;
      let breachY = 0;
      if (raid.breachPoint && edgeDist > en.range + 1) {
        const bdx = raid.breachPoint.x - en.x;
        const bdy = raid.breachPoint.y - en.y;
        const bd = Math.hypot(bdx, bdy);
        if (bd > 1.2 && bd < 14) {
          breachX = (bdx / bd) * 1.25;
          breachY = (bdy / bd) * 1.25;
        }
      }

      // Void Reaper blink-teleport forward over walls!
      if (arch.blinkCd) {
        en.blinkTimer = (en.blinkTimer || 0) - dt;
        if (en.blinkTimer <= 0 && edgeDist > en.range + 1.5) {
          en.blinkTimer = arch.blinkCd;
          const jump = Math.min(5.0, edgeDist - en.range * 0.5);
          raid.explosions.push({ x: en.x, y: en.y, r: 1.4, col: '#b86bff', life: 0.25, maxLife: 0.25 });
          en.x += (dx / dist) * jump;
          en.y += (dy / dist) * jump;
          raid.explosions.push({ x: en.x, y: en.y, r: 1.6, col: '#e5b8ff', life: 0.25, maxLife: 0.25 });
        }
      }

      // Boids separation vector from nearby allies so enemies form realistic squads instead of stacking
      let sepX = 0;
      let sepY = 0;
      for (let oi = 0; oi < raid.enemies.length; oi++) {
        if (oi === ei) continue;
        const o = raid.enemies[oi];
        const sdx = en.x - o.x;
        const sdy = en.y - o.y;
        const minSep = (en.r + o.r) * 1.45;
        const sd2 = sdx * sdx + sdy * sdy;
        if (sd2 > 0.0001 && sd2 < minSep * minSep) {
          const sd = Math.sqrt(sd2);
          const push = (minSep - sd) / minSep;
          sepX += (sdx / sd) * push * 1.6;
          sepY += (sdy / sd) * push * 1.6;
        }
      }

      // Flanker danger avoidance: fast raiders skirt around dense turret fields to hit weak points
      let avoidX = 0;
      let avoidY = 0;
      if ((en.kind === 'scout' || en.kind === 'sand_raider') && edgeDist > 4) {
        for (const tur of activeTurrets) {
          const tdx = en.x - tur.x;
          const tdy = en.y - tur.y;
          const td = Math.hypot(tdx, tdy);
          if (td > 0.5 && td < tur.r) {
            const w = (1 - td / tur.r) * 0.85;
            avoidX += (tdx / td) * w;
            avoidY += (tdy / td) * w;
          }
        }
      }

      // Ranged kiting (Cruisers & Frost Wraiths hold at optimal range)
      const isRanged = en.range >= 3.5;
      if (isRanged && edgeDist < en.range * 0.55) {
        en.x -= (dx / dist) * effSpeed * 0.45 * dt;
        en.y -= (dy / dist) * effSpeed * 0.45 * dt;
      }

      let blockedWall = null;
      if (edgeDist > en.range) {
        let vx = (dx / dist) + sepX + avoidX + breachX;
        let vy = (dy / dist) + sepY + avoidY + breachY;
        const vl = Math.hypot(vx, vy) || 1;
        vx /= vl; vy /= vl;
        const step = effSpeed * dt;
        const wallCheck = resolveWallObstacle(en, vx, vy, step);
        if (wallCheck.blocked && wallCheck.blocker) {
          blockedWall = wallCheck.blocker;
          tgt = blockedWall;
          tx = tgt.x + tgt.size / 2;
          ty = tgt.y + tgt.size / 2;
        } else {
          en.x += wallCheck.steerX * step;
          en.y += wallCheck.steerY * step;
          en.angle = Math.atan2(wallCheck.steerY, wallCheck.steerX);
        }

        // Air-to-air dogfight: enemies fire back at engaging Combat Fighters (range 7.5 >= fighter 6.5!)
        if (!arch.suicide && raid.fighters && raid.fighters.length > 0) {
          en.cd -= dt;
          if (en.cd <= 0) {
            let nearF = null;
            let bestFd = Math.max(7.5, en.range + 2.5);
            for (const f of raid.fighters) {
              if (f.state === 'repair' || (f.hp ?? 1) <= 0) continue;
              const fd = Math.hypot(f.x - en.x, f.y - en.y);
              if (fd < bestFd) { bestFd = fd; nearF = f; }
            }
            if (nearF) {
              en.cd = en.cdMax;
              nearF.hp = (nearF.hp ?? 100) - en.dmg * 0.85;
              raid.projectiles.push({
                x1: en.x, y1: en.y, x2: nearF.x, y2: nearF.y,
                col: en.col, life: 0.18, maxLife: 0.18, width: 2.4, muzzle: true
              });
            }
          }
        }
      }

      if (edgeDist <= en.range || blockedWall) {
        en.angle = Math.atan2(ty - en.y, tx - en.x);
        en.cd -= dt;
        if (en.cd <= 0) {
          en.cd = en.cdMax;
          // Chance for enemies to return fire at nearby Combat Fighters!
          let hitFighter = null;
          if (!arch.suicide && raid.fighters && raid.fighters.length > 0 && Math.random() < 0.55) {
            for (const f of raid.fighters) {
              if (f.state !== 'repair' && (f.hp ?? 1) > 0 && Math.hypot(f.x - en.x, f.y - en.y) <= Math.max(7.5, en.range + 2.0)) {
                hitFighter = f; break;
              }
            }
          }
          if (hitFighter) {
            hitFighter.hp = (hitFighter.hp ?? 100) - en.dmg * 0.85;
            raid.projectiles.push({
              x1: en.x, y1: en.y, x2: hitFighter.x, y2: hitFighter.y,
              col: en.col, life: 0.18, maxLife: 0.18, width: 2.4, muzzle: true
            });
            continue;
          }

          const hitDmg = arch.suicide ? en.dmg * 1.9 : en.dmg;
          const remDmg = absorbByPlanetaryShield(tx, ty, hitDmg);
          if (arch.suicide) {
            raid.explosions.push({ x: en.x, y: en.y, r: 2.2, col: '#9be858', life: 0.32, maxLife: 0.32 });
            en.hp = 0;
          } else {
            raid.projectiles.push({
              x1: en.x + Math.cos(en.angle) * en.r * 0.85,
              y1: en.y + Math.sin(en.angle) * en.r * 0.85,
              x2: tx, y2: ty,
              col: remDmg < hitDmg ? '#5ec9f2' : en.col,
              life: 0.14, maxLife: 0.14, width: en.kind === 'cruiser' ? 2.6 : 1.6
            });
          }
          if (tgt.type === 'wall' || tgt.type === 'wall2') {
            raid.aiMemory.wallHits = (raid.aiMemory.wallHits || 0) + 1;
          }
          if (tgt.type === 'wall2' && en.range <= 2.0) {
            en.hp -= (BUILDINGS.wall2.thornsDmg || 12);
          }
          if (remDmg > 0) {
            const maxHp = getEntityMaxHp(tgt);
            if (tgt.hp === undefined) tgt.hp = maxHp;
            tgt.hp -= remDmg;
            if (tgt.hp <= 0) {
              if (tgt.type === 'hub') {
                tgt.hp = Math.round(maxHp * 0.15);
              } else {
                const bpMeta = captureEntityBpMeta(tgt);
                const old = { type: tgt.type, x: tgt.x, y: tgt.y, dir: tgt.dir || 0, bpMeta };
                if (tgt.type === 'wall' || tgt.type === 'wall2' || tgt.type.startsWith('turret_')) {
                  // Broadcast breach point so the enemy pack floods through the opening!
                  raid.breachPoint = { x: tgt.x + tgt.size / 2, y: tgt.y + tgt.size / 2, timer: 10.0 };
                }
                removeEntity(tgt);
                raid.destroyedQueue.push(old);
              }
            }
          }
        }
      }
    }
  }

  // 3. Defenses (Shield recharge, Cryo slow, Turrets, Combat Hangars) + post-combat repair
  const inCombat = raid.enemies.length > 0;
  const aliveOutposts = (raid.outposts || []).filter(o => !o.destroyed);
  let totalHangarCap = 0;
  let primaryHangar = null;

  for (const e of State.entities.values()) {
    if (e.firingTimer > 0) e.firingTimer = Math.max(0, e.firingTimer - dt);
    if (e.shieldHitFlash > 0) e.shieldHitFlash = Math.max(0, e.shieldHitFlash - dt);

    // Shield Dome init & recharge
    if (e.type === 'shield_gen') {
      const maxS = Math.round((BUILDINGS.shield_gen.maxShield || 1200) * mil.hpMult);
      if (e.shieldHp === undefined) e.shieldHp = maxS;
      if (e.powered && !e.paused && e.shieldHp < maxS) {
        e.shieldHp = Math.min(maxS, e.shieldHp + (inCombat ? 10 : 50) * dt);
      }
    }

    // Combat Hangar fighter cap
    if (e.type === 'combat_hangar' && e.powered && !e.paused) {
      totalHangarCap += BUILDINGS.combat_hangar.maxFighters || 4;
      if (!primaryHangar) primaryHangar = e;
    }

    // Post-combat passive auto-repair ONLY when no raid is active
    if (!inCombat && e.hp !== undefined) {
      const maxHp = getEntityMaxHp(e);
      if (e.hp < maxHp) e.hp = Math.min(maxHp, e.hp + 16 * dt);
    }

    if (e.paused) continue;

    // Cryo Tower AoE slow field
    if (e.type === 'turret_cryo' && e.powered && State.powerSat >= 0.2 && inCombat) {
      const r = (BUILDINGS.turret_cryo.range || 9.5) * mil.rangeMult;
      const rSq = r * r;
      const cx = e.x + e.size / 2;
      const cy = e.y + e.size / 2;
      for (const en of raid.enemies) {
        const d2 = (en.x - cx) ** 2 + (en.y - cy) ** 2;
        if (d2 <= rSq) en.slowTimer = 0.65;
      }
      continue;
    }

    if (e.type !== 'turret_gun' && e.type !== 'turret_laser' && e.type !== 'turret_plasma') continue;
    if (!inCombat && aliveOutposts.length === 0) continue;
    const def = BUILDINGS[e.type];
    if (!def) continue;

    e.fireCd = Math.max(0, (e.fireCd || 0) - dt);
    if (e.fireCd > 0) continue;
    if ((e.type === 'turret_laser' || e.type === 'turret_plasma') && (!e.powered || State.powerSat < 0.2)) continue;

    const cx = e.x + e.size / 2;
    const cy = e.y + e.size / 2;
    const effRange = def.range * mil.rangeMult;
    const rangeSq = effRange * effRange;

    let target = selectTurretTarget(e, raid.enemies, cx, cy, rangeSq, def.splashR);
    let isOutpostTarget = false;
    if (!target) {
      let bestD2 = rangeSq;
      for (const op of aliveOutposts) {
        const ox = op.x + op.size / 2;
        const oy = op.y + op.size / 2;
        const d2 = (ox - cx) ** 2 + (oy - cy) ** 2;
        if (d2 <= bestD2) { bestD2 = d2; target = op; isOutpostTarget = true; }
      }
    }
    if (!target) continue;

    let shotDmg = def.dmg * mil.dmgMult;
    let shotCol = e.type === 'turret_laser' ? '#66e6ff' : e.type === 'turret_plasma' ? '#ff6b9d' : '#ffd875';
    if (e.type === 'turret_gun') {
      const ammo = pickGunAmmo(e);
      if (!ammo) continue;
      shotDmg = ammo.dmg * mil.dmgMult;
      shotCol = ammo.col;
      e._ammoShots = Math.max(0, (e._ammoShots || 1) - 1);
    } else if (e.type === 'turret_plasma') {
      if ((e.inv?.plasma_cell || 0) >= 1) {
        subInv(e.inv, 'plasma_cell', 1);
        shotDmg *= 1.6;
      } else if ((e.inv?.fuel || 0) >= 1) {
        subInv(e.inv, 'fuel', 1);
        shotDmg *= 1.3;
      }
      e.firingTimer = 0.75;
    } else {
      e.firingTimer = 0.65;
    }

    const tx = isOutpostTarget ? target.x + target.size / 2 : target.x;
    const ty = isOutpostTarget ? target.y + target.size / 2 : target.y;
    const liftTiles = e.type === 'turret_laser' ? 0.36 : e.type === 'turret_plasma' ? 0.36 : 0.32;
    const roofY = cy - liftTiles;
    const ang = Math.atan2(ty - roofY, tx - cx);
    e.turretAngle = ang;
    e.fireCd = 1 / (def.fireRate || 2.0);
    let muzzleX = cx + Math.cos(ang) * 0.66;
    let muzzleY = roofY + Math.sin(ang) * 0.66;
    if (e.type === 'turret_gun') {
      const side = (e._barrelToggle = !e._barrelToggle) ? 0.12 : -0.12;
      muzzleX += -Math.sin(ang) * side;
      muzzleY += Math.cos(ang) * side;
    }

    const srcKind = e.type === 'turret_laser' ? 'laser' : e.type === 'turret_plasma' ? 'plasma' : 'gun';
    if (e.type === 'turret_plasma' && !isOutpostTarget) {
      const sR = def.splashR || 2.8;
      for (const en of raid.enemies) {
        if (Math.hypot(en.x - tx, en.y - ty) <= sR) applyDamageToEnemy(en, shotDmg, 'plasma', raid);
      }
      raid.explosions.push({ x: tx, y: ty, r: sR, col: '#ff6b9d', life: 0.32, maxLife: 0.32 });
    } else if (isOutpostTarget) {
      target.hp -= shotDmg;
    } else {
      applyDamageToEnemy(target, shotDmg, srcKind, raid);
    }

    raid.projectiles.push({
      x1: muzzleX, y1: muzzleY, x2: tx, y2: ty,
      col: shotCol,
      life: e.type === 'turret_laser' ? 0.18 : e.type === 'turret_plasma' ? 0.22 : 0.10,
      maxLife: e.type === 'turret_laser' ? 0.18 : e.type === 'turret_plasma' ? 0.22 : 0.10,
      width: e.type === 'turret_plasma' ? 3.8 : e.type === 'turret_laser' ? 2.8 : 1.7,
      muzzle: true
    });
  }

  // 3b. Autonomous Combat Fighters (balanced mobile interceptors: 3 per hangar, 90 HP, 15.4 DPS each)
  const fighterMaxHp = Math.round(90 * mil.hpMult);
  // Remove destroyed fighters with cyan explosion burst
  for (let fi = raid.fighters.length - 1; fi >= 0; fi--) {
    if ((raid.fighters[fi].hp ?? fighterMaxHp) <= 0) {
      const deadF = raid.fighters[fi];
      raid.explosions.push({ x: deadF.x, y: deadF.y, r: 1.5, col: '#5ec9f2', life: 0.3, maxLife: 0.3 });
      raid.fighters.splice(fi, 1);
      if (primaryHangar) primaryHangar.fighterRebuildCd = Math.max(primaryHangar.fighterRebuildCd || 0, 7.0);
    }
  }
  if (primaryHangar) {
    primaryHangar.fighterRebuildCd = Math.max(0, (primaryHangar.fighterRebuildCd || 0) - dt);
    if (raid.fighters.length < totalHangarCap && primaryHangar.fighterRebuildCd <= 0) {
      raid.fighters.push({
        id: State.nextId++,
        x: primaryHangar.x + 1.5,
        y: primaryHangar.y + 1.5,
        hp: fighterMaxHp,
        maxHp: fighterMaxHp,
        state: 'patrol',
        angle: 0,
        cd: 0
      });
      primaryHangar.fighterRebuildCd = inCombat ? 6.0 : 1.0;
    }
  }
  while (raid.fighters.length > totalHangarCap) raid.fighters.pop();

  for (const f of raid.fighters) {
    f.cd = Math.max(0, (f.cd || 0) - dt);
    if (f.maxHp !== fighterMaxHp) {
      f.maxHp = fighterMaxHp;
      if (f.hp === undefined) f.hp = fighterMaxHp;
    }
    if (f.hp <= fighterMaxHp * 0.32) f.state = 'repair';
    if (f.state === 'repair' && primaryHangar) {
      const hx = primaryHangar.x + 1.5;
      const hy = primaryHangar.y + 1.5;
      const dx = hx - f.x;
      const dy = hy - f.y;
      const d = Math.hypot(dx, dy);
      if (d > 1.2) {
        f.angle = Math.atan2(dy, dx);
        f.x += (dx / d) * 8.5 * dt;
        f.y += (dy / d) * 8.5 * dt;
      } else {
        f.hp = Math.min(fighterMaxHp, f.hp + 38 * dt);
        if (f.hp >= fighterMaxHp * 0.92) f.state = 'patrol';
      }
      continue;
    }
    // Gentle repair while patrolling out of combat
    if (!inCombat && f.hp < fighterMaxHp) f.hp = Math.min(fighterMaxHp, f.hp + 20 * dt);

    let tgt = null;
    let isOp = false;
    let bestScore = -Infinity;
    for (const en of raid.enemies) {
      if (en.hp <= 0) continue;
      const d = Math.hypot(en.x - f.x, en.y - f.y);
      // Prioritize Cruisers, Void Reapers & distant flankers
      const prioBonus = (en.kind === 'cruiser' || en.kind === 'void_reaper') ? 18 : en.kind === 'sand_raider' ? 10 : 0;
      const score = prioBonus - d;
      if (score > bestScore) { bestScore = score; tgt = en; }
    }
    if (!tgt && primaryHangar) {
      for (const op of aliveOutposts) {
        const ox = op.x + op.size / 2;
        const oy = op.y + op.size / 2;
        if (Math.hypot(ox - (primaryHangar.x + 1.5), oy - (primaryHangar.y + 1.5)) <= 32) {
          tgt = op; isOp = true; break;
        }
      }
    }
    if (tgt) {
      f.state = 'engage';
      const tx = isOp ? tgt.x + tgt.size / 2 : tgt.x;
      const ty = isOp ? tgt.y + tgt.size / 2 : tgt.y;
      const dx = tx - f.x;
      const dy = ty - f.y;
      const dist = Math.hypot(dx, dy) || 0.001;
      f.angle = Math.atan2(dy, dx);
      if (dist > 4.2) {
        f.x += (dx / dist) * 7.8 * dt;
        f.y += (dy / dist) * 7.8 * dt;
      } else {
        f.x += (-dy / dist) * 4.5 * dt;
        f.y += (dx / dist) * 4.5 * dt;
      }
      if (dist <= 6.5 && f.cd <= 0) {
        f.cd = 0.65;
        if (isOp) tgt.hp -= 10 * mil.dmgMult;
        else applyDamageToEnemy(tgt, 10 * mil.dmgMult, 'laser');
        raid.projectiles.push({
          x1: f.x + Math.cos(f.angle) * 0.4,
          y1: f.y + Math.sin(f.angle) * 0.4,
          x2: tx, y2: ty,
          col: '#5ec9f2', life: 0.12, maxLife: 0.12, width: 1.8
        });
      }
    } else if (primaryHangar) {
      f.state = 'patrol';
      const hx = primaryHangar.x + 1.5 + Math.cos(State.tick * 0.03 + f.id) * 3.5;
      const hy = primaryHangar.y + 1.5 + Math.sin(State.tick * 0.03 + f.id) * 3.5;
      const dx = hx - f.x;
      const dy = hy - f.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.2) {
        f.angle = Math.atan2(dy, dx);
        f.x += (dx / d) * Math.min(d, 5.5 * dt);
        f.y += (dy / d) * Math.min(d, 5.5 * dt);
      }
    }
  }

  // 3c. Check Pirate Outpost Emergency Garrison (< 70% HP) & destruction
  for (const op of aliveOutposts) {
    if (!op.garrisonTriggered && op.hp > 0 && op.hp < op.maxHp * 0.70) {
      op.garrisonTriggered = true;
      raid.explosions.push({ x: op.x + 1.5, y: op.y + 1.5, r: 3.5, col: '#ff385c', life: 0.45, maxLife: 0.45 });
      for (let g = 0; g < 3; g++) {
        const gKind = g === 0 ? 'breaker' : 'scout';
        spawnEnemy(raid, gKind, op.flank, threat.level, g);
        const last = raid.enemies[raid.enemies.length - 1];
        if (last) {
          last.x = op.x + 1.5 + (Math.random() - 0.5) * 3;
          last.y = op.y + 1.5 + (Math.random() - 0.5) * 3;
          last.rallyTimer = 0; // Immediate counter-attack!
        }
      }
      if (raidEventCallback && planet.id === State.activePlanetId) {
        raidEventCallback({ kind: 'outpost_garrison', flankName: FLANK_NAMES[op.flank] || 'Nord' });
      }
    }
    if (op.hp <= 0) {
      op.destroyed = true;
      raid.explosions.push({ x: op.x + 1.5, y: op.y + 1.5, r: 4.5, col: '#ff5c6c', life: 0.55, maxLife: 0.55 });
      const hub = getHub();
      if (hub) addInv(hub.inv, 'hostile_core', 5);
      State.contractScore = (State.contractScore || 0) + 600;
      if (raidEventCallback && planet.id === State.activePlanetId) {
        raidEventCallback({ kind: 'outpost_destroyed', score: 600, cores: 5 });
      }
    }
  }

  // 4. Clean up defeated enemies, spawn queued reconstruction ghosts & award victory loot
  if (raid.enemies.length > 0) {
    let killed = 0;
    for (let i = raid.enemies.length - 1; i >= 0; i--) {
      if (raid.enemies[i].hp <= 0) {
        const dead = raid.enemies[i];
        if (dead.flank >= 0 && dead.flank < 4 && raid.aiMemory?.flankDeaths) {
          raid.aiMemory.flankDeaths[dead.flank] = (raid.aiMemory.flankDeaths[dead.flank] || 0) + 1;
        }
        const arch = ENEMY_ARCHETYPES[dead.kind];
        if (arch?.bonusCores) {
          const hub = getHub();
          if (hub) addInv(hub.inv, 'hostile_core', arch.bonusCores);
        }
        if (State.particles.length < 90) {
          for (let p = 0; p < 5; p++) {
            State.particles.push({
              x: dead.x, y: dead.y,
              vx: (Math.random() - 0.5) * 3.5, vy: (Math.random() - 0.5) * 3.5,
              life: 0.45, col: dead.col, sz: 3
            });
          }
        }
        raid.enemies.splice(i, 1);
        killed++;
      }
    }
    if (killed > 0 && raid.enemies.length === 0) {
      raid.wavesCleared = (raid.wavesCleared || 0) + 1;
      if (raid.destroyedQueue && raid.destroyedQueue.length > 0) {
        for (const old of raid.destroyedQueue) {
          placeGhost(old.type, old.x, old.y, old.dir, old.bpMeta);
        }
        raid.destroyedQueue.length = 0;
      }
      grantWaveLoot(planet, raid.activeWaveThreat || threat.level);
    }
  }
}
