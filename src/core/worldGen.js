import { resetBuildingUnlocks } from '../data/buildings.js?v=82';
import { resetRecipeUnlocks } from '../data/recipes.js?v=82';
import { State, resetState } from './state.js?v=82';
import { generateUniverse } from './universeGen.js?v=82';
import { createPlanetState, bindPlanetToState } from './planets.js?v=82';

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
