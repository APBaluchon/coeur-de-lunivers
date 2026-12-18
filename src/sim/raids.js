import { WORLD_R } from '../data/constants.js?v=105';
import { ITEMS } from '../data/items.js?v=105';
import { BUILDINGS, isBeltType } from '../data/buildings.js?v=105';
import { State } from '../core/state.js?v=105';
import { getActivePlanet } from '../core/planets.js?v=105';
import { getHub, removeEntity, placeGhost } from './entities.js?v=105';
import { addInv, subInv } from './inventory.js?v=105';
import { captureEntityBpMeta } from './history.js?v=105';

export const FLANK_NAMES = ['Nord', 'Est', 'Sud', 'Ouest'];

export const MIL_UPGRADE_DEFS = {
  dmg:   { id: 'dmg',   name: 'Puissance de Feu',  desc: '+20% dégâts des Tourelles & Chasseurs', baseCost: 2, stepCost: 2, multPerLvl: 0.20 },
  range: { id: 'range', name: 'Optique Balistique', desc: '+12% portée des Tourelles',            baseCost: 2, stepCost: 2, multPerLvl: 0.12 },
  hp:    { id: 'hp',    name: 'Blindage Renforcé',  desc: '+25% PV des Murs, Boucliers & Bâtiments', baseCost: 2, stepCost: 2, multPerLvl: 0.25 }
};

const ENEMY_ARCHETYPES = {
  scout:       { name: 'Éclaireur',       hp: 55,  speed: 3.4, dmg: 9,  range: 1.4, cd: 0.9,  col: '#ff5c6c', r: 0.34 },
  breaker:     { name: 'Briseur',         hp: 155, speed: 2.0, dmg: 22, range: 1.7, cd: 1.35, col: '#ff8e47', r: 0.48 },
  cruiser:     { name: 'Croiseur',        hp: 340, speed: 1.4, dmg: 28, range: 5.5, cd: 1.6,  col: '#d95cff', r: 0.65 },
  // Biome-exclusive enemies
  sapper:      { name: 'Drone Sapeur',    hp: 65,  speed: 3.1, dmg: 65, range: 1.4, cd: 0.5,  col: '#9be858', r: 0.38, suicide: true },
  sand_raider: { name: 'Raid des Sables', hp: 80,  speed: 4.9, dmg: 14, range: 1.6, cd: 0.75, col: '#e8b858', r: 0.38, huntExtractors: true },
  magma_golem: { name: 'Titan de Magma',  hp: 290, speed: 1.5, dmg: 30, range: 1.9, cd: 1.5,  col: '#ff6038', r: 0.58, laserResist: 0.65, cryoVuln: 1.5 },
  frost_wraith:{ name: 'Spectre Glacial', hp: 145, speed: 2.6, dmg: 20, range: 4.0, cd: 1.25, col: '#7ce8ff', r: 0.46, cryoImmune: true, shieldRatio: 0.45 },
  void_reaper: { name: 'Faucheur du Vide',hp: 260, speed: 2.4, dmg: 32, range: 3.6, cd: 1.2,  col: '#b86bff', r: 0.54, blinkCd: 4.5, bonusCores: 2 }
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
      warningFired: false,
      enemies: [],
      fighters: [],
      projectiles: [],
      explosions: [],
      destroyedQueue: [],
      outposts: generatePlanetOutposts(planet)
    };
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
  const gates = ['j1', 'j2', 'j3', 'j4', 'j5', 'j6a', 'j6b', 'j7', 'j8'];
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
    col: arch.col,
    r: arch.r,
    slowTimer: 0
  });
}

function spawnRaidWave(planet, raid, threat) {
  const lvl = threat.level;
  const scouts = Math.min(14, Math.max(2, Math.round(2 + lvl * 1.2)));
  const breakers = lvl >= 2.1 ? Math.min(8, Math.floor((lvl - 1.5) * 0.95)) : 0;
  const cruisers = lvl >= 4.0 ? Math.min(4, Math.floor((lvl - 3.3) * 0.55)) : 0;
  const biomeKind = getPlanetBiomeEnemyKind(planet);
  const biomeCount = Math.min(7, Math.max(1, Math.round(1 + lvl * 0.65)));

  let idx = 0;
  for (let i = 0; i < scouts; i++) spawnEnemy(raid, 'scout', raid.flank, lvl, idx++);
  for (let i = 0; i < biomeCount; i++) spawnEnemy(raid, biomeKind, raid.flank, lvl, idx++);
  for (let i = 0; i < breakers; i++) spawnEnemy(raid, 'breaker', raid.flank, lvl, idx++);
  for (let i = 0; i < cruisers; i++) spawnEnemy(raid, 'cruiser', raid.flank, lvl, idx++);

  raid.activeWaveThreat = lvl;
  raid.warningFired = false;
  if (raidEventCallback && planet.id === State.activePlanetId) {
    raidEventCallback({
      kind: 'start',
      planetName: planet.name,
      flankName: FLANK_NAMES[raid.flank] || 'Nord',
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
  raid.flank = Math.floor(Math.random() * 4);
  return { ok: true, count: raid.enemies.length, threatLevel: threat.level };
}

function pickEnemyTarget(en) {
  const arch = ENEMY_ARCHETYPES[en.kind] || {};
  let best = null;
  let bestScore = Infinity;
  for (const e of State.entities.values()) {
    if (isBeltType(e.type) || e.type === 'bridge') continue;
    const cx = e.x + e.size / 2;
    const cy = e.y + e.size / 2;
    const d = Math.hypot(cx - en.x, cy - en.y);
    let score = d;
    if (arch.huntExtractors && (e.type.startsWith('miner') || e.type.startsWith('pump'))) {
      score *= 0.48;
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

function applyDamageToEnemy(en, dmg, sourceType = 'gun') {
  const arch = ENEMY_ARCHETYPES[en.kind] || {};
  let mult = 1.0;
  if (arch.laserResist && sourceType === 'laser') mult *= arch.laserResist;
  if (arch.cryoVuln && en.slowTimer > 0) mult *= arch.cryoVuln;
  if (en.maxShield > 0 && en.shield > 0) {
    const shMult = (sourceType === 'laser' || sourceType === 'plasma') ? 1.35 : 0.75;
    const effDmg = dmg * mult * shMult;
    const abs = Math.min(en.shield, effDmg);
    en.shield -= abs;
    const rem = Math.max(0, effDmg - abs);
    en.hp -= rem;
    return;
  }
  en.hp -= dmg * mult;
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
  if ((e._ammoShots || 0) > 0) return { dmg: e._ammoDmg || 18, col: e._ammoCol || '#ffd875' };
  if ((e.inv?.ammo_u || 0) >= 1) {
    subInv(e.inv, 'ammo_u', 1);
    e._ammoShots = 4; e._ammoDmg = 68; e._ammoCol = '#78f065';
    return { dmg: 68, col: '#78f065' };
  }
  if ((e.inv?.ammo_ap || 0) >= 1) {
    subInv(e.inv, 'ammo_ap', 1);
    e._ammoShots = 4; e._ammoDmg = 36; e._ammoCol = '#ff9c47';
    return { dmg: 36, col: '#ff9c47' };
  }
  if ((e.inv?.ammo || 0) >= 1) {
    subInv(e.inv, 'ammo', 1);
    e._ammoShots = 4; e._ammoDmg = 18; e._ammoCol = '#ffd875';
    return { dmg: 18, col: '#ffd875' };
  }
  return null;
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

  // 1. Wave timer countdown when no enemies are active
  if (raid.enemies.length === 0) {
    if (threat.raidsEnabled) {
      raid.timer -= dt;
      if (raid.timer <= 45 && !raid.warningFired) {
        raid.warningFired = true;
        if (raidEventCallback && planet.id === State.activePlanetId) {
          raidEventCallback({
            kind: 'warning',
            planetName: planet.name,
            flankName: FLANK_NAMES[raid.flank] || 'Nord',
            sec: Math.ceil(raid.timer),
            threatLevel: threat.level
          });
        }
      }
      if (raid.timer <= 0) {
        spawnRaidWave(planet, raid, threat);
        raid.timer = Math.max(300, Math.round(520 - threat.level * 18));
        raid.flank = Math.floor(Math.random() * 4);
      }
    }
  }

  // 2. Enemy movement & attacks
  if (raid.enemies.length > 0) {
    for (const en of raid.enemies) {
      const arch = ENEMY_ARCHETYPES[en.kind] || {};
      if (en.slowTimer > 0) en.slowTimer = Math.max(0, en.slowTimer - dt);
      // Frost Wraith regenerating shield
      if (en.maxShield > 0 && en.shield < en.maxShield) {
        en.shield = Math.min(en.maxShield, en.shield + 6 * dt);
      }
      const tgt = pickEnemyTarget(en);
      if (!tgt) continue;
      const tx = tgt.x + tgt.size / 2;
      const ty = tgt.y + tgt.size / 2;
      const dx = tx - en.x;
      const dy = ty - en.y;
      const dist = Math.hypot(dx, dy) || 0.001;
      en.angle = Math.atan2(dy, dx);
      const edgeDist = Math.max(0, dist - tgt.size * 0.45);
      const effSpeed = (en.slowTimer > 0 && !arch.cryoImmune) ? en.speed * 0.5 : en.speed;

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

      if (edgeDist > en.range) {
        en.x += (dx / dist) * effSpeed * dt;
        en.y += (dy / dist) * effSpeed * dt;
      } else {
        en.cd -= dt;
        if (en.cd <= 0) {
          en.cd = en.cdMax;
          const hitDmg = arch.suicide ? en.dmg * 1.9 : en.dmg;
          const remDmg = absorbByPlanetaryShield(tx, ty, hitDmg);
          if (arch.suicide) {
            raid.explosions.push({ x: en.x, y: en.y, r: 2.2, col: '#9be858', life: 0.32, maxLife: 0.32 });
            en.hp = 0; // Sapper self-destructs!
          } else {
            raid.projectiles.push({
              x1: en.x + Math.cos(en.angle) * en.r * 0.85,
              y1: en.y + Math.sin(en.angle) * en.r * 0.85,
              x2: tx, y2: ty,
              col: remDmg < hitDmg ? '#5ec9f2' : en.col,
              life: 0.14, maxLife: 0.14, width: en.kind === 'cruiser' ? 2.6 : 1.6
            });
          }
          // Wall MK2 thorns counter-damage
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

    let target = null;
    let isOutpostTarget = false;
    let bestD2 = rangeSq;
    for (const en of raid.enemies) {
      if (en.hp <= 0) continue;
      const d2 = (en.x - cx) ** 2 + (en.y - cy) ** 2;
      if (d2 <= bestD2) { bestD2 = d2; target = en; }
    }
    if (!target) {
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
        shotDmg *= 1.85;
      } else if ((e.inv?.fuel || 0) >= 1) {
        subInv(e.inv, 'fuel', 1);
        shotDmg *= 1.4;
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
        if (Math.hypot(en.x - tx, en.y - ty) <= sR) applyDamageToEnemy(en, shotDmg, 'plasma');
      }
      raid.explosions.push({ x: tx, y: ty, r: sR, col: '#ff6b9d', life: 0.32, maxLife: 0.32 });
    } else if (isOutpostTarget) {
      target.hp -= shotDmg;
    } else {
      applyDamageToEnemy(target, shotDmg, srcKind);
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

  // 3b. Autonomous Combat Fighters from Combat Hangars
  if (primaryHangar && raid.fighters.length < totalHangarCap) {
    raid.fighters.push({
      id: State.nextId++,
      x: primaryHangar.x + 1.5,
      y: primaryHangar.y + 1.5,
      angle: 0,
      cd: 0
    });
  }
  while (raid.fighters.length > totalHangarCap) raid.fighters.pop();

  for (const f of raid.fighters) {
    f.cd = Math.max(0, (f.cd || 0) - dt);
    let tgt = null;
    let isOp = false;
    let bestD = Infinity;
    for (const en of raid.enemies) {
      if (en.hp <= 0) continue;
      const d = Math.hypot(en.x - f.x, en.y - f.y);
      if (d < bestD) { bestD = d; tgt = en; }
    }
    // If no active raid, patrol around Hangar (don't suicide into distant outposts unless player builds near them)
    if (!tgt && primaryHangar) {
      for (const op of aliveOutposts) {
        const ox = op.x + op.size / 2;
        const oy = op.y + op.size / 2;
        const dH = Math.hypot(ox - (primaryHangar.x + 1.5), oy - (primaryHangar.y + 1.5));
        if (dH <= 32) {
          tgt = op; isOp = true; bestD = Math.hypot(ox - f.x, oy - f.y); break;
        }
      }
    }
    if (tgt) {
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
        // Orbit strafe
        f.x += (-dy / dist) * 4.5 * dt;
        f.y += (dx / dist) * 4.5 * dt;
      }
      if (dist <= 6.5 && f.cd <= 0) {
        f.cd = 0.45;
        tgt.hp -= 16 * mil.dmgMult;
        raid.projectiles.push({
          x1: f.x + Math.cos(f.angle) * 0.4,
          y1: f.y + Math.sin(f.angle) * 0.4,
          x2: tx, y2: ty,
          col: '#5ec9f2', life: 0.12, maxLife: 0.12, width: 1.8
        });
      }
    } else if (primaryHangar) {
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

  // 3c. Check destroyed Pirate Outposts
  for (const op of aliveOutposts) {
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
