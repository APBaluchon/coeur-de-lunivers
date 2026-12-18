/* Dynamic Biome-Linked Planetary Weather Engine */

export const WEATHER_DEFS = {
  clear: {
    id: 'clear',
    label: 'Ciel calme',
    desc: 'Conditions atmosphériques stables.',
    solarMult: 1.0,
    windMult: 1.0,
    tempDelta: 0,
    coolMult: 1.0,
    particle: null
  },
  wind_gust: {
    id: 'wind_gust',
    label: 'Vents forts',
    desc: 'Rafales soutenues : rendement éolien fortement augmenté !',
    solarMult: 0.95,
    windMult: 1.60,
    tempDelta: -3,
    coolMult: 1.15,
    particle: 'wind'
  },
  rain: {
    id: 'rain',
    label: 'Averse',
    desc: 'Couverture nuageuse et pluie : solaire réduit, refroidissement amélioré.',
    solarMult: 0.62,
    windMult: 1.15,
    tempDelta: -5,
    coolMult: 1.25,
    particle: 'rain'
  },
  sandstorm: {
    id: 'sandstorm',
    label: 'Tempête de sable',
    desc: 'Poussières denses : solaire fortement diminué, vents soutenus.',
    solarMult: 0.45,
    windMult: 1.48,
    tempDelta: 4,
    coolMult: 0.9,
    particle: 'sand'
  },
  heatwave: {
    id: 'heatwave',
    label: 'Canicule solaire',
    desc: 'Rayonnement intense : panneaux solaires boostés mais chaleur ambiante +12 °C !',
    solarMult: 1.45,
    windMult: 0.85,
    tempDelta: 12,
    coolMult: 0.85,
    particle: 'heat'
  },
  solar_flare: {
    id: 'solar_flare',
    label: 'Éruption solaire',
    desc: 'Pic radiatif intense : solaire ×1.90 mais +18 °C à la surface — surveille tes radiateurs !',
    solarMult: 1.90,
    windMult: 1.1,
    tempDelta: 18,
    coolMult: 0.80,
    particle: 'heat',
    isMajorEvent: true
  },
  eclipse: {
    id: 'eclipse',
    label: 'Éclipse orbitale',
    desc: 'L\'étoile est masquée : solaire réduit à 12 % — tes Accumulateurs et centrales prennent le relais !',
    solarMult: 0.12,
    windMult: 0.90,
    tempDelta: -8,
    coolMult: 1.15,
    particle: null,
    isMajorEvent: true
  },
  meteor_rich: {
    id: 'meteor_rich',
    label: 'Chute de météorite riche',
    desc: 'Un filon météoritique ultra-concentré (×3 richesse) vient de tomber près de ta base !',
    solarMult: 0.92,
    windMult: 1.15,
    tempDelta: 3,
    coolMult: 1.0,
    particle: 'heat',
    isMajorEvent: true,
    spawnsMeteor: true
  },
  thermal_updraft: {
    id: 'thermal_updraft',
    label: 'Courants thermiques',
    desc: 'Colonnes d\'air chaud ascendantes : éoliennes boostées ×1.75 !',
    solarMult: 1.0,
    windMult: 1.75,
    tempDelta: 6,
    coolMult: 0.95,
    particle: 'wind'
  },
  blizzard: {
    id: 'blizzard',
    label: 'Blizzard cryo',
    desc: 'Tempête glaciale : éoliennes ×1.85 et refroidissement +35 %, solaire réduit.',
    solarMult: 0.52,
    windMult: 1.85,
    tempDelta: -15,
    coolMult: 1.35,
    particle: 'snow'
  },
  aurora: {
    id: 'aurora',
    label: 'Aurore magnétique',
    desc: 'Flux lumineux polaire : solaire +25 % et vent soutenu.',
    solarMult: 1.25,
    windMult: 1.20,
    tempDelta: -4,
    coolMult: 1.1,
    particle: 'aurora'
  },
  quantum_flux: {
    id: 'quantum_flux',
    label: 'Flux quantique',
    desc: 'Perturbation énergétique : solaire ×1.50 et éoliennes ×2.0 !',
    solarMult: 1.50,
    windMult: 2.0,
    tempDelta: 0,
    coolMult: 1.1,
    particle: 'aurora'
  }
};

const BIOME_EVENTS = {
  temperate: ['wind_gust', 'rain', 'eclipse', 'solar_flare', 'meteor_rich'],
  arid:      ['sandstorm', 'heatwave', 'eclipse', 'solar_flare', 'meteor_rich'],
  volcanic:  ['solar_flare', 'thermal_updraft', 'meteor_rich'],
  cryo:      ['blizzard', 'aurora', 'eclipse', 'meteor_rich'],
  threshold: ['quantum_flux', 'solar_flare', 'meteor_rich']
};

export function createInitialWeather() {
  return { id: 'clear', timer: 95, duration: 95 };
}

export function getWeatherDef(weatherId) {
  return WEATHER_DEFS[weatherId] || WEATHER_DEFS.clear;
}

/**
 * Advances a planet's weather state. Returns the new weatherDef if an event just started/changed.
 */
export function stepPlanetWeather(planet, dt) {
  if (!planet) return null;
  if (!planet.weather) planet.weather = createInitialWeather();
  planet.weather.timer -= dt;
  if (planet.weather.timer > 0) return null;

  const pool = BIOME_EVENTS[planet.biome] || BIOME_EVENTS.temperate;
  if (planet.weather.id === 'clear') {
    const nextId = pool[Math.floor(Math.random() * pool.length)];
    const dur = 50 + Math.floor(Math.random() * 45);
    planet.weather = { id: nextId, timer: dur, duration: dur };
    return WEATHER_DEFS[nextId];
  }
  const calmDur = 85 + Math.floor(Math.random() * 75);
  planet.weather = { id: 'clear', timer: calmDur, duration: calmDur };
  return WEATHER_DEFS.clear;
}
