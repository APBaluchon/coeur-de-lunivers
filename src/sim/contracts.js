import { FIXED_DT } from '../data/constants.js?v=117';
import { ITEMS } from '../data/items.js?v=117';
import { RECIPES } from '../data/recipes.js?v=117';
import { State } from '../core/state.js?v=117';
import { getActivePlanet } from '../core/planets.js?v=117';
import { getHub } from './entities.js?v=117';
import { addInv, subInv } from './inventory.js?v=117';
import { summarizeProdStats } from './prodStats.js?v=117';

const CONTRACT_POOLS = [
  // Tier 1 (Early game)
  { tier: 1, item: 'fe_p',        deliverQty: 180, ratePerMin: 40, score: 100, reward: { cu_p: 80, gear: 40 } },
  { tier: 1, item: 'cu_p',        deliverQty: 160, ratePerMin: 35, score: 100, reward: { fe_p: 100, gear: 40 } },
  { tier: 1, item: 'gear',        deliverQty: 120, ratePerMin: 25, score: 120, reward: { steel: 40, circuit: 30 } },
  { tier: 1, item: 'steel',       deliverQty: 140, ratePerMin: 25, score: 140, reward: { fe_p: 90, circuit: 35 } },
  { tier: 1, item: 'circuit',     deliverQty: 90,  ratePerMin: 20, score: 160, reward: { steel: 45, si_ing: 40 } },
  // Tier 2 (Mid game)
  { tier: 2, item: 'si_ing',      deliverQty: 150, ratePerMin: 30, score: 210, reward: { mod_eco: 2, steel: 50 } },
  { tier: 2, item: 'poly',        deliverQty: 140, ratePerMin: 25, score: 230, reward: { mod_speed: 2, h2cell: 20 } },
  { tier: 2, item: 'h2cell',      deliverQty: 80,  ratePerMin: 15, score: 250, reward: { mod_eco: 2, frame: 20 } },
  { tier: 2, item: 'frame',       deliverQty: 70,  ratePerMin: 14, score: 270, reward: { mod_prod: 2, circuit: 60 } },
  { tier: 2, item: 'motor',       deliverQty: 80,  ratePerMin: 15, score: 260, reward: { mod_speed: 2, battery: 25 } },
  // Tier 3 (Advanced / Space)
  { tier: 3, item: 'alloy',       deliverQty: 100, ratePerMin: 18, score: 350, reward: { mod_prod: 3, shield: 20 } },
  { tier: 3, item: 'supra',       deliverQty: 80,  ratePerMin: 14, score: 420, reward: { mod_speed: 3, magcon: 15 } },
  { tier: 3, item: 'aicore',      deliverQty: 60,  ratePerMin: 10, score: 480, reward: { mod_prod: 4, overclock: 15 } },
  { tier: 3, item: 'magcon',      deliverQty: 45,  ratePerMin: 8,  score: 560, reward: { mod_speed: 4, mod_prod: 2 } },
  { tier: 3, item: 'antimatter',  deliverQty: 25,  ratePerMin: 5,  score: 780, reward: { mod_prod: 5, mod_speed: 5 } }
];

function isItemCraftableOrUnlocked(itemId) {
  if (itemId === 'fe_p' || itemId === 'cu_p' || itemId === 'gear' || itemId === 'wire') return true;
  for (const r of Object.values(RECIPES)) {
    if (r.unlocked && r.out && r.out[itemId]) return true;
  }
  return false;
}

function getEligibleTemplates(excludeItems = new Set()) {
  const eligible = CONTRACT_POOLS.filter(c =>
    ITEMS[c.item] && isItemCraftableOrUnlocked(c.item) && !excludeItems.has(c.item)
  );
  return eligible.length ? eligible : CONTRACT_POOLS.slice(0, 4);
}

function generateContract(excludeItems = new Set()) {
  const pool = getEligibleTemplates(excludeItems);
  // Bias slightly toward higher unlocked tiers for engaging progression
  const maxTier = Math.max(...pool.map(p => p.tier));
  const weighted = pool.filter(p => p.tier >= maxTier - 1);
  const pickPool = weighted.length ? weighted : pool;
  const tpl = pickPool[Math.floor(Math.random() * pickPool.length)];
  const kind = Math.random() < 0.58 ? 'deliver' : 'rate';
  const scale = 1 + Math.min(2.5, Math.floor((State.contracts?.completed || 0) / 4) * 0.25);

  return {
    id: `ct_${Date.now()}_${Math.floor(Math.random() * 99999)}`,
    kind,
    item: tpl.item,
    target: kind === 'deliver'
      ? Math.round((tpl.deliverQty * scale) / 10) * 10
      : Math.max(5, Math.round(tpl.ratePerMin * (0.85 + scale * 0.25))),
    score: Math.round(tpl.score * scale),
    reward: { ...tpl.reward },
    tier: tpl.tier,
    sustainSec: 0,
    sustainReqSec: 12
  };
}

export function ensureContractsState() {
  if (!State.contracts || !Array.isArray(State.contracts.active)) {
    State.contracts = {
      active: [],
      completed: 0
    };
  }
  const used = new Set(State.contracts.active.map(c => c.item));
  while (State.contracts.active.length < 3) {
    const c = generateContract(used);
    used.add(c.item);
    State.contracts.active.push(c);
  }
  State.contractBonusMult = Math.min(1.5, 1 + Math.floor((State.contracts.completed || 0) / 3) * 0.02);
  return State.contracts;
}

export function getPlanetDeliverableStock(itemId) {
  let total = 0;
  for (const e of State.entities.values()) {
    if (e.type === 'hub' || e.type === 'silo' || e.type === 'orbital_hub') {
      total += e.inv?.[itemId] || 0;
    }
  }
  return Math.floor(total);
}

function consumePlanetDeliverableStock(itemId, qty) {
  let rem = qty;
  // Prefer Hub first, then Silos, then Orbital Hubs
  const sources = Array.from(State.entities.values())
    .filter(e => (e.type === 'hub' || e.type === 'silo' || e.type === 'orbital_hub') && (e.inv?.[itemId] || 0) > 0)
    .sort((a, b) => (a.type === 'hub' ? -1 : b.type === 'hub' ? 1 : 0));
  for (const e of sources) {
    if (rem <= 0) break;
    const take = Math.min(rem, Math.floor(e.inv[itemId] || 0));
    if (take > 0) {
      subInv(e.inv, itemId, take);
      rem -= take;
    }
  }
  return rem === 0;
}

function getLiveProdPerMinMap() {
  const planet = getActivePlanet();
  if (!planet?.prodStats) return {};
  const rows = summarizeProdStats([planet.prodStats], State.tick * FIXED_DT);
  const map = {};
  for (const r of rows) {
    map[r.itemId] = r.prodPerMin || 0;
  }
  return map;
}

export function getContractProgress(c) {
  if (!c) return { current: 0, target: 1, pct: 0, ready: false };
  if (c.kind === 'deliver') {
    const stock = getPlanetDeliverableStock(c.item);
    const pct = Math.min(100, Math.round((stock / Math.max(1, c.target)) * 100));
    return { current: stock, target: c.target, pct, ready: stock >= c.target };
  }
  const prodMap = getLiveProdPerMinMap();
  const livePerMin = prodMap[c.item] || 0;
  const sustainReady = (c.sustainSec || 0) >= (c.sustainReqSec || 12);
  const pct = sustainReady
    ? 100
    : Math.min(99, Math.round((livePerMin / Math.max(1, c.target)) * 100));
  return {
    current: Math.round(livePerMin * 10) / 10,
    target: c.target,
    pct,
    sustainSec: Math.min(c.sustainReqSec || 12, Math.floor(c.sustainSec || 0)),
    sustainReqSec: c.sustainReqSec || 12,
    ready: sustainReady
  };
}

/**
 * Called from simulation loop (~1 Hz) to update sustained rate contracts.
 */
export function updateContracts(dt) {
  const cs = ensureContractsState();
  const prodMap = getLiveProdPerMinMap();
  for (const c of cs.active) {
    if (c.kind !== 'rate') continue;
    const livePerMin = prodMap[c.item] || 0;
    if (livePerMin >= c.target) {
      c.sustainSec = Math.min(c.sustainReqSec || 12, (c.sustainSec || 0) + dt);
    } else if ((c.sustainSec || 0) < (c.sustainReqSec || 12)) {
      c.sustainSec = Math.max(0, (c.sustainSec || 0) - dt * 0.5);
    }
  }
}

export function hasReadyContract() {
  const cs = ensureContractsState();
  return cs.active.some(c => getContractProgress(c).ready);
}

export function claimContract(contractId) {
  const cs = ensureContractsState();
  const idx = cs.active.findIndex(c => c.id === contractId);
  if (idx < 0) return { ok: false, error: 'Contrat introuvable.' };
  const c = cs.active[idx];
  const prog = getContractProgress(c);
  if (!prog.ready) return { ok: false, error: 'Objectif non atteint.' };

  if (c.kind === 'deliver') {
    if (!consumePlanetDeliverableStock(c.item, c.target)) {
      return { ok: false, error: 'Stock insuffisant.' };
    }
  }

  // Grant rewards to Hub
  const hub = getHub();
  if (hub && c.reward) {
    for (const [k, q] of Object.entries(c.reward)) {
      if (ITEMS[k]) addInv(hub.inv, k, q);
    }
  }

  cs.completed = (cs.completed || 0) + 1;
  State.contractScore = (State.contractScore || 0) + c.score;
  State.contractBonusMult = Math.min(1.5, 1 + Math.floor(cs.completed / 3) * 0.02);

  // Replace with a fresh contract
  const used = new Set(cs.active.filter((_, i) => i !== idx).map(x => x.item));
  used.add(c.item);
  cs.active.splice(idx, 1, generateContract(used));
  return { ok: true, score: c.score, reward: c.reward, bonusPct: Math.round((State.contractBonusMult - 1) * 100) };
}

export function rerollContract(contractId) {
  const cs = ensureContractsState();
  const idx = cs.active.findIndex(c => c.id === contractId);
  if (idx < 0) return false;
  const used = new Set(cs.active.map(x => x.item));
  cs.active.splice(idx, 1, generateContract(used));
  return true;
}
