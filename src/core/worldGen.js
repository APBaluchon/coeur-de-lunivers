import { resetBuildingUnlocks } from '../data/buildings.js?v=66';
import { resetRecipeUnlocks } from '../data/recipes.js?v=66';
import { State, resetState } from './state.js?v=66';
import { generateUniverse } from './universeGen.js?v=66';
import { createPlanetState, bindPlanetToState } from './planets.js?v=66';

export function generateWorld(seed) {
  resetState(seed);
  resetBuildingUnlocks();
  resetRecipeUnlocks();

  const uni = generateUniverse(seed, 3);
  State.universeGalaxyCount = uni.galaxyCount;
  const terra = createPlanetState(uni.startPlanetId, seed);
  State.activeGalaxyId = uni.startGalaxyId;
  State.activeSystemId = uni.startSystemId;
  State.activePlanetId = uni.startPlanetId;
  bindPlanetToState(terra);
}
