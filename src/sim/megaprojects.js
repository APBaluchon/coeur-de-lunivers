import { ITEMS } from '../data/items.js?v=116';
import { State } from '../core/state.js?v=116';
import { subInv } from './inventory.js?v=116';
import { spawnDrones } from './drones.js?v=116';

export const MEGAPROJECT_DEFS = [
  {
    id: 'orbital_ring',
    name: 'Anneau Orbital',
    color: '#5ec9f2',
    desc: 'Un anneau logistique et solaire ceinturant ton empire planétaire.',
    phases: [
      { title: 'Ancrages Orbitaux', cost: { fe_p: 250, steel: 120 }, bonus: '+15% vitesse de production globale', fx: { speedAdd: 0.15 } },
      { title: 'Rails Mag-Lev', cost: { circuit: 150, gear: 180, steel: 160 }, bonus: '+20% vitesse tapis & sorters', fx: { beltAdd: 0.20 } },
      { title: 'Collecteurs de Haute Orbite', cost: { si_ing: 160, poly: 140, h2cell: 80 }, bonus: '+30 MW gratuits sur chaque planète', fx: { bonusMW: 30 } },
      { title: 'Entrepôts en Apesanteur', cost: { frame: 100, alloy: 100, circuit: 180 }, bonus: '+250 capacité Silos', fx: { siloCap: 250 } },
      { title: 'Anneau Complet', cost: { shield: 70, supra: 80, magcon: 50 }, bonus: '×2 rendement Solaire & Éolien partout', fx: { solarWindMult: 2.0, score: 2500 } }
    ]
  },
  {
    id: 'stargate',
    name: 'Portail Intergalactique',
    color: '#c47cff',
    desc: 'Un réseau de saut sub-spatial reliant tes colonies à la vitesse de la lumière.',
    phases: [
      { title: 'Balises de Saut', cost: { steel: 160, circuit: 120, h2cell: 60 }, bonus: '+4 Drones de construction', fx: { addDrones: 4 } },
      { title: 'Injecteurs de Distorsion', cost: { poly: 150, fuel: 100, frame: 80 }, bonus: '+40% vitesse des Drones', fx: { droneMult: 1.4 } },
      { title: 'Extracteurs Sub-Spatiaux', cost: { alloy: 120, cryo: 100, frame: 90 }, bonus: '+25% vitesse d\'extraction globale', fx: { minerAdd: 0.25 } },
      { title: 'Bouclier de Phase', cost: { supra: 90, shield: 80, h2cell: 140 }, bonus: '+6 Drones & -25% chaleur usines', fx: { addDrones: 6, heatMult: 0.75 } },
      { title: 'Portail Actif', cost: { magcon: 60, antimatter: 40, alloy: 160 }, bonus: '+35% vitesse globale + Sync Empire', fx: { speedAdd: 0.35, syncHubs: true, score: 3500 } }
    ]
  },
  {
    id: 'stellar_engine',
    name: 'Moteur Stellaire',
    color: '#f5c96b',
    desc: 'La merveille ultime exploitant l\'énergie du Cœur de l\'Univers.',
    phases: [
      { title: 'Dissipateurs Stellaires', cost: { steel: 200, si_ing: 160, circuit: 140 }, bonus: '+20°C tolérance surchauffe globale', fx: { heatThresh: 20 } },
      { title: 'Compresseur de Matière', cost: { frame: 120, alloy: 120, h2cell: 100 }, bonus: '-25% épuisement des gisements', fx: { deplMult: 0.75 } },
      { title: 'Focaliseur de Dyson', cost: { supra: 100, shield: 90, isotope: 70 }, bonus: '×1.5 puissance des Sphères de Dyson', fx: { dysonMult: 1.5 } },
      { title: 'Synthétiseur Quantique', cost: { magcon: 80, antimatter: 50, supra: 110 }, bonus: '+15% sortie bonus gratuite sur toutes les usines', fx: { prodBonus: 0.15 } },
      { title: 'Singularité Maîtrisée', cost: { antimatter: 90, magcon: 110, isotope: 120 }, bonus: '+50% vitesse globale & +5000 pts Galactiques', fx: { speedAdd: 0.50, score: 5000 } }
    ]
  }
];

export function ensureMegaProjectsState() {
  if (!State.megaProjects || typeof State.megaProjects !== 'object') {
    State.megaProjects = { orbital_ring: 0, stargate: 0, stellar_engine: 0 };
  }
  return State.megaProjects;
}

let cachedMpKey = '';
let cachedMpBonus = { speedMult: 1, minerMult: 1, bonusMW: 0, prodBonus: 0, solarWindMult: 1 };

export function getMegaProjectBonuses() {
  const mp = ensureMegaProjectsState();
  const key = `${mp.orbital_ring || 0}_${mp.stargate || 0}_${mp.stellar_engine || 0}`;
  if (key === cachedMpKey) return cachedMpBonus;
  let speedAdd = 0;
  let minerAdd = 0;
  let bonusMW = 0;
  let prodBonus = 0;
  let solarWindMult = 1.0;

  for (const def of MEGAPROJECT_DEFS) {
    const done = Math.min(def.phases.length, mp[def.id] || 0);
    for (let i = 0; i < done; i++) {
      const fx = def.phases[i].fx || {};
      if (fx.speedAdd) speedAdd += fx.speedAdd;
      if (fx.minerAdd) minerAdd += fx.minerAdd;
      if (fx.bonusMW) bonusMW += fx.bonusMW;
      if (fx.prodBonus) prodBonus += fx.prodBonus;
      if (fx.solarWindMult) solarWindMult *= fx.solarWindMult;
    }
  }
  cachedMpKey = key;
  cachedMpBonus = {
    speedMult: 1 + speedAdd,
    minerMult: 1 + minerAdd,
    bonusMW,
    prodBonus,
    solarWindMult
  };
  return cachedMpBonus;
}

function getEmpireStockMap() {
  const map = {};
  const addFromEntities = ents => {
    for (const e of ents.values()) {
      if (e.type === 'hub' || e.type === 'silo' || e.type === 'orbital_hub') {
        for (const [k, q] of Object.entries(e.inv || {})) {
          map[k] = (map[k] || 0) + Math.floor(q);
        }
      }
    }
  };
  if (State.planets && State.planets.size > 0) {
    for (const p of State.planets.values()) {
      const ents = p.id === State.activePlanetId ? State.entities : p.entities;
      if (ents) addFromEntities(ents);
    }
  } else {
    addFromEntities(State.entities);
  }
  return map;
}

function consumeFromEmpireStock(cost) {
  const buckets = [];
  if (State.planets && State.planets.size > 0) {
    for (const p of State.planets.values()) {
      const ents = p.id === State.activePlanetId ? State.entities : p.entities;
      if (!ents) continue;
      for (const e of ents.values()) {
        if (e.type === 'hub' || e.type === 'silo' || e.type === 'orbital_hub') buckets.push(e);
      }
    }
  } else {
    for (const e of State.entities.values()) {
      if (e.type === 'hub' || e.type === 'silo' || e.type === 'orbital_hub') buckets.push(e);
    }
  }
  for (const [k, need] of Object.entries(cost)) {
    let rem = need;
    for (const e of buckets) {
      if (rem <= 0) break;
      const take = Math.min(rem, Math.floor(e.inv?.[k] || 0));
      if (take > 0) {
        subInv(e.inv, k, take);
        rem -= take;
      }
    }
  }
}

export function getMegaProjectPhaseStatus(mpId) {
  const mp = ensureMegaProjectsState();
  const def = MEGAPROJECT_DEFS.find(x => x.id === mpId);
  if (!def) return null;
  const done = Math.min(def.phases.length, mp[mpId] || 0);
  const completed = done >= def.phases.length;
  const nextPhase = completed ? null : def.phases[done];
  const stock = getEmpireStockMap();
  let canAfford = false;
  if (nextPhase) {
    canAfford = Object.entries(nextPhase.cost).every(([k, q]) => !ITEMS[k] || (stock[k] || 0) >= q);
  }
  return { def, done, total: def.phases.length, completed, nextPhase, canAfford, stock };
}

export function hasFundableMegaProject() {
  for (const def of MEGAPROJECT_DEFS) {
    const st = getMegaProjectPhaseStatus(def.id);
    if (st && st.canAfford) return true;
  }
  return false;
}

export function fundNextMegaProjectPhase(mpId) {
  const st = getMegaProjectPhaseStatus(mpId);
  if (!st || st.completed) return { ok: false, error: 'Méga-Projet déjà achevé.' };
  if (!st.canAfford) return { ok: false, error: 'Ressources insuffisantes dans l\'Empire.' };

  const phase = st.nextPhase;
  consumeFromEmpireStock(phase.cost);

  const mp = ensureMegaProjectsState();
  mp[mpId] = st.done + 1;

  // Apply immediate stateful effects
  const fx = phase.fx || {};
  if (fx.beltAdd) {
    State.beltSpeedMult = Number(((State.beltSpeedMult || 1) + fx.beltAdd).toFixed(3));
    State.sorterSpeedMult = Number(((State.sorterSpeedMult || 1) + fx.beltAdd).toFixed(3));
  }
  if (fx.siloCap) State.siloCapBonus = (State.siloCapBonus || 0) + fx.siloCap;
  if (fx.addDrones) {
    State.maxDrones = (State.maxDrones || 8) + fx.addDrones;
    spawnDrones();
  }
  if (fx.droneMult) State.droneSpeedMult = Number(((State.droneSpeedMult || 1) * fx.droneMult).toFixed(3));
  if (fx.heatMult) State.heatGenMult = Number(((State.heatGenMult || 1) * fx.heatMult).toFixed(3));
  if (fx.heatThresh) State.heatThreshBonus = (State.heatThreshBonus || 0) + fx.heatThresh;
  if (fx.deplMult) State.depletionProb = Number(((State.depletionProb || 1) * fx.deplMult).toFixed(3));
  if (fx.dysonMult) State.dysonPowerMult = Number(((State.dysonPowerMult || 1) * fx.dysonMult).toFixed(3));
  if (fx.syncHubs) State.interconnectedHubs = true;
  if (fx.score) State.contractScore = (State.contractScore || 0) + fx.score;
  else State.contractScore = (State.contractScore || 0) + 500;

  return { ok: true, def: st.def, phase, phaseNum: mp[mpId] };
}
