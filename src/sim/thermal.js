import { AMBIENT_TEMP, WORLD_R } from '../data/constants.js?v=120';
import { heatIdx } from '../core/math.js?v=120';
import { State } from '../core/state.js?v=120';
import { getEntityModuleEffects } from './modules.js?v=120';
import { getPlanetAnomalyBonuses } from './anomalies.js?v=120';

export function getThermalEff(temp) {
  const anom = getPlanetAnomalyBonuses();
  const thresh = 85 + State.heatThreshBonus + (anom.heatThreshBonus || 0);
  if (temp <= thresh) return 1.0;
  return Math.max(0.1, 1.0 - (temp - thresh) / 45);
}

export function applyRadiatorCooling(e, def, ambientTemp = AMBIENT_TEMP) {
  if (State.tick % 10 !== 0) return;
  const anom = getPlanetAnomalyBonuses();
  const r = def.coolR + (State.radiatorRangeBonus || 0);
  for (let dy = -r; dy <= r + 1; dy++) {
    for (let dx = -r; dx <= r + 1; dx++) {
      const idx = heatIdx(e.x + dx, e.y + dy);
      if (idx >= 0 && State.heatGrid[idx] > ambientTemp) {
        State.heatGrid[idx] = Math.max(
          ambientTemp,
          State.heatGrid[idx] - def.coolPower * State.coolMult * (anom.coolMult || 1) * 0.1
        );
      }
    }
  }
}

export function emitHeat(e, def) {
  if (def.heat <= 0 || !e.active || State.tick % 10 !== 0) return;
  const mFx = getEntityModuleEffects(e);
  const heatAmt = def.heat * (State.heatGenMult || 1) * mFx.heatMult * (State.diffHeatMult || 1) * 0.08;
  for (let dy = 0; dy < e.size; dy++) {
    for (let dx = 0; dx < e.size; dx++) {
      const idx = heatIdx(e.x + dx, e.y + dy);
      if (idx >= 0) {
        State.heatGrid[idx] = Math.min(140, State.heatGrid[idx] + heatAmt);
      }
    }
  }
}

export function diffuseHeatGrid(ambientTemp = AMBIENT_TEMP) {
  if (State.tick % 15 !== 0) return;
  const g = State.heatGrid;
  const W = WORLD_R * 2;
  for (let y = 1; y < W - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      const v = g[i];
      if (Math.abs(v - ambientTemp) > 0.2) {
        const avg = (g[i - 1] + g[i + 1] + g[i - W] + g[i + W]) * 0.25;
        g[i] = v + (avg - v) * 0.14 + (ambientTemp - v) * 0.035;
      }
    }
  }
}
