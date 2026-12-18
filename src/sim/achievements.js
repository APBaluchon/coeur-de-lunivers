import { FIXED_DT } from '../data/constants.js?v=111';
import { isMinerType, isFurnaceType } from '../data/buildings.js?v=111';
import { ACHIEVEMENTS } from '../data/achievements.js?v=111';
import { State } from '../core/state.js?v=111';
import { getActivePlanet, getGlobalHubCount, getPlanetDayState } from '../core/planets.js?v=111';
import { summarizeProdStats } from './prodStats.js?v=111';

function isConditionMet(id) {
  switch (id) {
    case 'ach_first_plate':
      return getGlobalHubCount('fe_p') >= 1;
    case 'ach_first_auto': {
      let hasMiner = false;
      let hasFurnace = false;
      for (const p of State.planets.values()) {
        for (const e of p.entities.values()) {
          if (isMinerType(e.type)) hasMiner = true;
          if (isFurnaceType(e.type)) hasFurnace = true;
        }
      }
      return hasMiner && hasFurnace;
    }
    case 'ach_clean_wind':
      for (const p of State.planets.values()) {
        for (const e of p.entities.values()) if (e.type === 'wind') return true;
      }
      return false;
    case 'ach_flow_master':
      for (const p of State.planets.values()) {
        for (const e of p.entities.values()) if (e.type === 'splitter') return true;
        for (const s of p.sorters.values()) if (s.filter) return true;
      }
      return false;
    case 'ach_night_autonomy': {
      const ds = getPlanetDayState(getActivePlanet());
      return ds.isNight && State.powerSat >= 0.99 && State.accChargeMW < -0.05;
    }
    case 'ach_prod_100':
    case 'ach_prod_500': {
      const statsList = Array.from(State.planets.values()).map(p => p.prodStats).filter(Boolean);
      const rows = summarizeProdStats(statsList, State.tick * FIXED_DT);
      const total = rows.reduce((a, r) => a + r.prodPerMin, 0);
      return id === 'ach_prod_500' ? total >= 500 : total >= 100;
    }
    case 'ach_architect':
      return (State.blueprintPastedCount || 0) >= 1;
    case 'ach_cargo_fleet':
      return (State.cargoDeliveries || 0) >= 1;
    case 'ach_colony':
      return State.planets.size >= 2;
    case 'ach_orbital_trade':
      return (State.spaceRoutes?.length || 0) >= 1;
    case 'ach_gas_harvest':
      return Object.values(State.gasCollectors || {}).some(v => v > 0);
    case 'ach_geo_or_nuke':
      for (const p of State.planets.values()) {
        for (const e of p.entities.values()) if (e.type === 'geothermal' || e.type === 'nuclear') return true;
      }
      return false;
    case 'ach_dyson':
      return Object.values(State.dysonSwarms || {}).some(v => v > 0);
    case 'ach_intergalactic':
      return (State.universeGalaxyCount || 3) >= 4;
    case 'ach_core':
      return Boolean(State.unlockedTech.j8);
    default:
      return false;
  }
}

/**
 * Checks all locked achievements and returns newly unlocked ones.
 */
export function checkAchievements() {
  if (!State.achievements) State.achievements = {};
  const newlyUnlocked = [];
  for (const ach of ACHIEVEMENTS) {
    if (State.achievements[ach.id]) continue;
    if (isConditionMet(ach.id)) {
      State.achievements[ach.id] = Date.now();
      newlyUnlocked.push(ach);
    }
  }
  return newlyUnlocked;
}
