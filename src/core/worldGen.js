import { resetBuildingUnlocks } from '../data/buildings.js?v=116';
import { resetRecipeUnlocks } from '../data/recipes.js?v=116';
import { State, resetState, applyDifficultyPreset } from './state.js?v=116';
import { generateUniverse } from './universeGen.js?v=116';
import { createPlanetState, bindPlanetToState } from './planets.js?v=116';

export function generateWorld(seed, difficulty = 'standard') {
  resetState(seed);
  applyDifficultyPreset(difficulty);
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
