import { BUILDINGS, isBeltType, isSorterType, isExtractorType, isPumpType, isCrafterType } from '../data/buildings.js?v=111';
import { isLiquidResource } from '../data/items.js?v=111';
import { RECIPES } from '../data/recipes.js?v=111';
import { keyXY } from '../core/math.js?v=111';
import { State } from '../core/state.js?v=111';
import { getGasGiants } from '../core/universeGen.js?v=111';
import { getEntityModuleEffects } from './modules.js?v=111';

export const BELT_ITEM_SPACING = 0.34;

export function formatNum(v) {
  if (v >= 100) return Math.round(v).toString();
  if (v >= 10) return Number(v.toFixed(1)).toString();
  return Number(v.toFixed(2)).toString();
}

export function formatRate(perSec) {
  return `${formatNum(perSec)} /s (${Math.round(perSec * 60)} /min)`;
}

export function getBeltRate(type) {
  const def = BUILDINGS[type];
  if (!def || !def.speed) return 0;
  return (def.speed * State.beltSpeedMult) / BELT_ITEM_SPACING;
}

export function getSorterRate(type, livePower = false) {
  const def = BUILDINGS[type];
  if (!def || !def.rate) return 0;
  const base = (1 / def.rate) * State.beltSpeedMult * (State.sorterSpeedMult || 1);
  return livePower ? base * State.powerSat : base;
}

export function getMinerRate(type, eff = 1.0) {
  const def = BUILDINGS[type];
  if (!def || !def.mineRate) return 0;
  return def.mineRate * State.minerSpeedMult * eff;
}

export function getCrafterRates(type, recipeId, eff = 1.0) {
  const def = BUILDINGS[type];
  const rec = RECIPES[recipeId];
  if (!def || !rec) return null;
  const speedTotal = (def.speedMult || 1.0) * (State.crafterSpeedMult || 1);
  const mult = speedTotal * eff;
  const cycleTime = mult > 0 ? rec.time / mult : Infinity;
  const inputs = Object.entries(rec.in).map(([id, qty]) => ({
    id,
    qty,
    perSec: mult > 0 ? (qty / rec.time) * mult : 0
  }));
  const outputs = Object.entries(rec.out).map(([id, qty]) => ({
    id,
    qty,
    perSec: mult > 0 ? (qty / rec.time) * mult : 0
  }));
  return { mult: speedTotal, eff, cycleTime, inputs, outputs };
}

export function getBuildingSpeedSummary(type) {
  const def = BUILDINGS[type];
  if (!def) return '';
  if (isBeltType(type)) return `${formatNum(getBeltRate(type))} /s`;
  if (type === 'bridge') return `${formatNum(getBeltRate(type))} /s ×2`;
  if (type === 'splitter') return `50/50 · ${formatNum(getBeltRate('belt3'))} /s`;
  if (isSorterType(type)) return `${formatNum(getSorterRate(type, false))} /s`;
  if (isExtractorType(type)) return `${formatNum(getMinerRate(type, 1.0))} /s`;
  if (isCrafterType(type)) return `×${formatNum((def.speedMult || 1) * (State.crafterSpeedMult || 1))} vitesse`;
  if (type === 'coalgen') return `${formatNum(def.genMW * State.powerGenMult)} MW`;
  if (type === 'wind') {
    const pWind = State.planets.get(State.activePlanetId)?.windMult ?? 1.0;
    return `${formatNum(def.genMW * State.powerGenMult * pWind)} MW (×${pWind})`;
  }
  if (type === 'solar') {
    const pSolar = State.planets.get(State.activePlanetId)?.solarMult ?? 1.0;
    return `${formatNum(def.genMW * State.powerGenMult * (State.solarBonusMult || 1) * pSolar)} MW jour`;
  }
  if (type === 'accumulator') return `${def.maxMJ || 120} MJ · ${def.maxDischargeMW || 3.5} MW`;
  if (type === 'geothermal') {
    const tAmb = State.planets.get(State.activePlanetId)?.ambientTemp ?? 20;
    const gMult = Math.max(0.15, (tAmb + 30) / 50);
    return `${formatNum(def.genMW * State.powerGenMult * gMult)} MW (×${formatNum(gMult)})`;
  }
  if (type === 'nuclear') return `${formatNum(def.genMW * State.powerGenMult)} MW (U/Iso)`;
  if (type === 'radiator') return `-${Math.round(def.coolPower * State.coolMult)} °C · R:${def.coolR + (State.radiatorRangeBonus || 0)}`;
  if (type === 'dyson_receiver') return `Capte jusqu'à ${formatNum((def.maxRecvMW || 18) * (State.dysonPowerMult || 1))} MW (Dyson)`;
  if (type === 'silo') return `Cap. ${def.capacity + State.siloCapBonus}`;
  if (type === 'orbital_hub') return `10 cargos · ${def.powerMW || 8} MW`;
  if (type === 'pylon') return `R:${def.supplyR + State.pylonRangeBonus} · L:${def.linkR + State.pylonRangeBonus}`;
  return '';
}

/**
 * Computes theoretical 100%-uptime production & consumption (/min) across all non-paused
 * machines on the given planet(s), revealing starved bottlenecks even when actual flow is 0.
 */
export function computeTheoreticalRates(planets, includeGasGiants = false) {
  const prod = new Map();
  const cons = new Map();
  const addP = (k, v) => prod.set(k, (prod.get(k) || 0) + v);
  const addC = (k, v) => cons.set(k, (cons.get(k) || 0) + v);

  for (const p of planets) {
    if (!p) continue;
    const isAct = p.id === State.activePlanetId;
    const ents = isAct ? State.entities : p.entities;
    const ores = isAct ? State.ores : p.ores;
    if (!ents) continue;

    for (const e of ents.values()) {
      if (e.paused) continue;
      if (isExtractorType(e.type) && ores) {
        const wantLiq = isPumpType(e.type);
        let oreType = null;
        for (let dy = 0; dy < e.size && !oreType; dy++) {
          for (let dx = 0; dx < e.size && !oreType; dx++) {
            const o = ores.get(keyXY(e.x + dx, e.y + dy));
            if (o && o.amount > 0 && isLiquidResource(o.type) === wantLiq) {
              oreType = o.type;
            }
          }
        }
        if (oreType) {
          const mFx = getEntityModuleEffects(e);
          addP(oreType, getMinerRate(e.type, 1.0) * mFx.speedMult * (1 + mFx.prodBonus) * 60);
        }
      } else if (isCrafterType(e.type) && e.recipeId && RECIPES[e.recipeId]) {
        const rates = getCrafterRates(e.type, e.recipeId, 1.0);
        if (rates) {
          const mFx = getEntityModuleEffects(e);
          for (const inp of rates.inputs) addC(inp.id, inp.perSec * mFx.speedMult * 60);
          for (const out of rates.outputs) addP(out.id, out.perSec * mFx.speedMult * (1 + mFx.prodBonus) * 60);
        }
      } else if (e.type === 'coalgen') {
        const def = BUILDINGS.coalgen;
        const usesCoke = (e.inv?.coke || 0) > 0 && (e.inv?.c || 0) === 0;
        const ft = usesCoke ? (def.fuelTime || 6.5) * 1.8 : (def.fuelTime || 6.5);
        addC(usesCoke ? 'coke' : 'c', 60 / ft);
      } else if (e.type === 'nuclear') {
        const def = BUILDINGS.nuclear;
        const usesIso = (e.inv?.isotope || 0) > 0 && (e.inv?.u || 0) === 0;
        const ft = usesIso ? 45.0 : (def.fuelTime || 22.0);
        addC(usesIso ? 'isotope' : 'u', 60 / ft);
      }
    }
  }

  if (includeGasGiants) {
    for (const giant of getGasGiants()) {
      const count = State.gasCollectors?.[giant.id] || 0;
      if (count > 0 && giant.harvestItem) {
        addP(giant.harvestItem, count * giant.harvestRatePerCollector * 60);
      }
    }
  }

  for (const [k, v] of prod) prod.set(k, Math.round(v));
  for (const [k, v] of cons) cons.set(k, Math.round(v));
  return { prod, cons };
}
