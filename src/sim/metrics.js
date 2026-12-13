import { BUILDINGS, isBeltType, isSorterType, isExtractorType, isCrafterType } from '../data/buildings.js?v=60';
import { RECIPES } from '../data/recipes.js?v=60';
import { State } from '../core/state.js?v=60';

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
