import { BIOMES } from '../data/universe.js?v=119';
import { mulberry32 } from './math.js?v=119';
import { State } from './state.js?v=119';

const STAR_CLASSES = {
  yellow: {
    kind: 'yellow',
    label: 'Étoile Jaune',
    color: '#f5c85b',
    glow: 'rgba(245, 200, 91, 0.36)',
    dysonMWPerNode: 6,
    dysonMaxNodes: 12,
    solarBonus: 1.0
  },
  red: {
    kind: 'red',
    label: 'Géante Rouge',
    color: '#e86848',
    glow: 'rgba(232, 104, 72, 0.38)',
    dysonMWPerNode: 9,
    dysonMaxNodes: 12,
    solarBonus: 1.15
  },
  blue: {
    kind: 'blue',
    label: 'Naine Bleue',
    color: '#6ec4f5',
    glow: 'rgba(110, 196, 245, 0.38)',
    dysonMWPerNode: 7.5,
    dysonMaxNodes: 12,
    solarBonus: 0.9
  },
  white: {
    kind: 'white',
    label: 'Étoile Blanche',
    color: '#e6f0ff',
    glow: 'rgba(220, 236, 255, 0.36)',
    dysonMWPerNode: 8,
    dysonMaxNodes: 12,
    solarBonus: 1.2
  },
  exotic: {
    kind: 'exotic',
    label: 'Singularité Stellaire',
    color: '#c475f5',
    glow: 'rgba(196, 117, 245, 0.44)',
    dysonMWPerNode: 15,
    dysonMaxNodes: 12,
    solarBonus: 1.25
  }
};

const GALAXY_PREFIX = ['Spirale', 'Nébuleuse', 'Bras', 'Anneau', 'Couronne', 'Amas', 'Secteur', 'Vortex'];
const NAME_SYL_A = ['Sol', 'Aur', 'Kae', 'Ves', 'Ign', 'Cry', 'Aet', 'Nyx', 'Tha', 'Zeph', 'Pyr', 'Ly', 'Ori', 'Vel', 'Drak', 'Hel', 'Cor', 'Mir', 'Tal', 'Xen', 'Vor', 'Sel', 'Arc', 'Lum'];
const NAME_SYL_B = ['is', 'on', 'a', 'os', 'ia', 'ar', 'en', 'or', 'um', 'an', 'ea', 'ix', 'ul', 'in', 'er', 'al', 'ir', 'es'];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const GALAXY_COLORS = [
  { core: 'rgba(120, 165, 240, 0.42)', arm: '#6ec4f5', tint: '#8cc9ff' },
  { core: 'rgba(235, 130, 95, 0.40)',  arm: '#e88b5a', tint: '#f7b992' },
  { core: 'rgba(175, 115, 245, 0.42)', arm: '#b87cf5', tint: '#dfb8ff' },
  { core: 'rgba(95, 210, 175, 0.38)',  arm: '#64d4b0', tint: '#a8f2da' },
  { core: 'rgba(240, 195, 95, 0.40)',  arm: '#e8c05a', tint: '#fae09b' }
];

const BIOME_COLORS = {
  temperate: ['#5ca388', '#8cd6e8'],
  arid:      ['#c98650', '#f0be88'],
  volcanic:  ['#cf5a44', '#f7a568'],
  cryo:      ['#6ebae0', '#d6f4ff'],
  threshold: ['#9c68d9', '#e0b8ff']
};

const BIOME_WIND_RANGE = {
  temperate: [0.85, 1.25],
  arid:      [0.70, 1.20],
  volcanic:  [1.20, 1.75],
  cryo:      [1.35, 2.10],
  threshold: [0.35, 0.65]
};

const GAS_PALETTES = [
  ['#6999c4', '#b5d9f5'],
  ['#c48e60', '#f2cca8'],
  ['#5278b8', '#9ec4fa'],
  ['#866eb8', '#d2c2fa'],
  ['#5ea89b', '#a8ebe0']
];

function makeName(rng, usedSet, suffix = '') {
  for (let tries = 0; tries < 24; tries++) {
    const a = NAME_SYL_A[Math.floor(rng() * NAME_SYL_A.length)];
    const b = NAME_SYL_B[Math.floor(rng() * NAME_SYL_B.length)];
    const c = rng() < 0.32 ? NAME_SYL_B[Math.floor(rng() * NAME_SYL_B.length)] : '';
    const candidate = `${a}${b}${c}${suffix}`;
    if (!usedSet.has(candidate)) {
      usedSet.add(candidate);
      return candidate;
    }
  }
  const fallback = `Sys-${Math.floor(rng() * 9999)}${suffix}`;
  usedSet.add(fallback);
  return fallback;
}

function buildSystemLanes(systems) {
  if (systems.length <= 1) return [];
  const connected = new Set([0]);
  const lanes = [];
  const hasEdge = (a, b) => lanes.some(([x, y]) => (x === a && y === b) || (x === b && y === a));

  // Prim's MST so every star system in the galaxy is guaranteed reachable
  while (connected.size < systems.length) {
    let bestA = -1;
    let bestB = -1;
    let bestD = Infinity;
    for (const i of connected) {
      for (let j = 0; j < systems.length; j++) {
        if (connected.has(j)) continue;
        const d = Math.hypot(systems[i].gx - systems[j].gx, systems[i].gy - systems[j].gy);
        if (d < bestD) { bestD = d; bestA = i; bestB = j; }
      }
    }
    if (bestA === -1 || bestB === -1) break;
    connected.add(bestB);
    lanes.push([systems[bestA].id, systems[bestB].id]);
  }

  // Add 1-2 scenic cross-links between close neighbors
  for (let i = 0; i < systems.length; i++) {
    let nearest = -1;
    let bestD = Infinity;
    for (let j = 0; j < systems.length; j++) {
      if (i === j || hasEdge(systems[i].id, systems[j].id)) continue;
      const d = Math.hypot(systems[i].gx - systems[j].gx, systems[i].gy - systems[j].gy);
      if (d < bestD && d < 0.36) { bestD = d; nearest = j; }
    }
    if (nearest !== -1 && lanes.length < systems.length + 2) {
      lanes.push([systems[i].id, systems[nearest].id]);
    }
  }
  return lanes;
}

function pickRandomResources(rng, biomeId, isStartGalaxy, systemRole) {
  if (biomeId === 'temperate') {
    const base = ['fe', 'cu', 'c', 'si', 'h2o', 'bio'];
    if (!isStartGalaxy && rng() < 0.5) base.push(rng() < 0.5 ? 'oil' : 'ti');
    if (!isStartGalaxy) base.push('neutronium_ore');
    return [...new Set(base)];
  }
  if (biomeId === 'arid') {
    const res = ['oil', 'fe', 'cu', 'c'];
    if (rng() < 0.55) res.push('si');
    if (rng() < 0.55) res.push('plasma_ore');
    if (systemRole === 'volcanic' || (!isStartGalaxy && rng() < 0.45)) res.push('ti');
    if (!isStartGalaxy) res.push('neutronium_ore');
    return [...new Set(res)];
  }
  if (biomeId === 'volcanic') {
    const res = ['ti', 'fe', 'cu', 'si', 'c', 'plasma_ore'];
    if (!isStartGalaxy) res.push('neutronium_ore');
    return [...new Set(res)];
  }
  if (biomeId === 'cryo') {
    const res = ['u', 'h2o', 'fe', 'cu', 'si', 'ether_ore'];
    if (!isStartGalaxy) res.push('neutronium_ore');
    return [...new Set(res)];
  }
  // threshold
  return ['ti', 'u', 'fe', 'cu', 'si', 'oil', 'h2o', 'plasma_ore', 'ether_ore', 'neutronium_ore'];
}

function makeColonizeCost(biomeId, reqTech, isExtraGalaxy) {
  if (!reqTech) return {};
  if (reqTech === 'j2') return { steel: 25, circuit: 15, h2cell: 10 };
  if (reqTech === 'j7' || biomeId === 'threshold') return { magcon: 10, shield: 15, supra: 15 };
  if (isExtraGalaxy) return { frame: 20, fuel: 20, alloy: 15 };
  if (biomeId === 'cryo') return { frame: 15, fuel: 15, h2cell: 25 };
  return { frame: 15, fuel: 15, circuit: 25 };
}

function createProceduralGalaxy(galaxyIdx, seed, usedNames, universesOut) {
  const rng = mulberry32((seed ^ ((galaxyIdx + 1) * 0x9e3779b1)) >>> 0);
  const isHomeGalaxy = galaxyIdx === 0;
  const gColor = GALAXY_COLORS[galaxyIdx % GALAXY_COLORS.length];
  const gPrefix = GALAXY_PREFIX[Math.floor(rng() * GALAXY_PREFIX.length)];
  const gCoreName = makeName(rng, usedNames);
  const gId = `gal_${galaxyIdx}`;
  const reqTech = galaxyIdx === 0 ? null : 'j7';

  // Position in Universe Map: unbounded phyllotaxis spiral in world pixels (min spacing ~220px -> ZERO overlap!)
  let ux = 0;
  let uy = 0;
  if (galaxyIdx > 0) {
    const ang = galaxyIdx * 2.3999632; // Golden angle
    const rad = 225 * Math.sqrt(galaxyIdx);
    ux = Math.cos(ang) * rad;
    uy = Math.sin(ang) * rad * 0.86;
  }

  const galaxy = {
    id: gId,
    index: galaxyIdx,
    name: `${gPrefix} de ${gCoreName}`,
    reqTech,
    ux,
    uy,
    color: gColor,
    spiralTwist: (rng() < 0.5 ? 1 : -1) * (2.2 + rng() * 1.4),
    armCount: 2 + Math.floor(rng() * 2),
    systemIds: [],
    lanes: []
  };

  // Number of star systems in this galaxy: 6 in home galaxy, 5-6 in outer galaxies
  const sysCount = isHomeGalaxy ? 6 : (5 + Math.floor(rng() * 2));
  const systemRoles = isHomeGalaxy
    ? ['home', 'volcanic', 'cryo', 'bonus', 'bonus', 'threshold']
    : ['volcanic', 'cryo', 'bonus', 'bonus', 'threshold', 'bonus'].slice(0, sysCount);

  const createdSystems = [];

  for (let sIdx = 0; sIdx < sysCount; sIdx++) {
    const role = systemRoles[sIdx];
    const sysId = isHomeGalaxy && sIdx === 0 ? 'sys_home' : `${gId}_sys_${sIdx}`;
    const starName = makeName(rng, usedNames);

    const starClassKey =
      role === 'home' ? 'yellow'
        : role === 'volcanic' ? 'red'
          : role === 'cryo' ? 'blue'
            : role === 'threshold' ? 'exotic'
              : (['yellow', 'white', 'red', 'blue'][Math.floor(rng() * 4)]);
    const sc = STAR_CLASSES[starClassKey];

    // Spiral galaxy coordinates (well spaced!)
    let gx;
    let gy;
    if (sIdx === 0 && isHomeGalaxy) {
      gx = 0.20;
      gy = 0.54;
    } else if (role === 'threshold') {
      gx = 0.80 + (rng() - 0.5) * 0.08;
      gy = 0.50 + (rng() - 0.5) * 0.16;
    } else {
      const arm = sIdx % galaxy.armCount;
      const frac = (sIdx + 0.6) / sysCount;
      const theta = (arm / galaxy.armCount) * Math.PI * 2 + frac * galaxy.spiralTwist + (rng() - 0.5) * 0.45;
      const rad = 0.16 + frac * 0.24;
      gx = Math.max(0.14, Math.min(0.86, 0.5 + Math.cos(theta) * rad));
      gy = Math.max(0.16, Math.min(0.84, 0.5 + Math.sin(theta) * rad));
    }

    // Push apart if too close to any existing system in this galaxy
    for (let rep = 0; rep < 12; rep++) {
      for (const other of createdSystems) {
        const dx = gx - other.gx;
        const dy = gy - other.gy;
        const dist = Math.hypot(dx, dy);
        if (dist < 0.19) {
          const ang = dist > 0.001 ? Math.atan2(dy, dx) : rng() * Math.PI * 2;
          gx = Math.max(0.14, Math.min(0.86, gx + Math.cos(ang) * 0.07));
          gy = Math.max(0.16, Math.min(0.84, gy + Math.sin(ang) * 0.07));
        }
      }
    }

    const sysReqTech = isHomeGalaxy
      ? (role === 'home' ? null : role === 'threshold' ? 'j7' : 'j4')
      : reqTech;

    const system = {
      id: sysId,
      galaxyId: gId,
      role,
      name: `Système ${starName}`,
      starName: `${starName} (${sc.label})`,
      starClass: sc.kind,
      starColor: sc.color,
      starGlow: sc.glow,
      dysonMWPerNode: sc.dysonMWPerNode,
      dysonMaxNodes: sc.dysonMaxNodes,
      gx,
      gy,
      reqTech: sysReqTech,
      bodyIds: [],
      desc: role === 'home'
        ? 'Ton système solaire de départ généré procéduralement : abrite ton monde natal, une planète pétrolifère et une géante gazeuse.'
        : role === 'volcanic'
          ? `Système ${sc.label.toLowerCase()} riche en mondes volcaniques et en gisements exclusifs de Titane (Ti).`
          : role === 'cryo'
            ? `Système glacé abritant des mondes cryogéniques riches en Uranium (U) et des géantes de Fluide Cryogénique.`
            : role === 'threshold'
              ? 'Système exotique proche du cœur galactique : mondes du Seuil riches pour le confinement d\'Antimatière.'
              : `Système stellaire procédural (${sc.label}) contenant des mondes aux ressources et climats variés.`
    };

    // Generate 3 to 5 procedural celestial bodies (planets + gas giants) in this solar system!
    const bodySpecs = [];
    if (isHomeGalaxy && role === 'home') {
      bodySpecs.push({ kind: 'planet', biome: 'temperate', startColonized: true, reqTech: null });
      bodySpecs.push({ kind: 'planet', biome: 'arid', startColonized: false, reqTech: 'j2', guaranteedOil: true });
      if (rng() < 0.65) {
        bodySpecs.push({ kind: 'planet', biome: rng() < 0.5 ? 'arid' : 'temperate', startColonized: false, reqTech: 'j2' });
      }
      bodySpecs.push({ kind: 'gas_giant', harvestItem: 'h2cell', reqTech: 's_gas_1' });
    } else if (role === 'volcanic') {
      bodySpecs.push({ kind: 'planet', biome: 'volcanic', reqTech: sysReqTech, guaranteedTi: true });
      bodySpecs.push({ kind: 'planet', biome: rng() < 0.6 ? 'arid' : 'volcanic', reqTech: sysReqTech });
      if (rng() < 0.7) bodySpecs.push({ kind: 'gas_giant', harvestItem: 'h2cell', reqTech: 's_gas_1' });
    } else if (role === 'cryo') {
      bodySpecs.push({ kind: 'planet', biome: 'cryo', reqTech: sysReqTech, guaranteedU: true });
      if (rng() < 0.6) bodySpecs.push({ kind: 'planet', biome: 'cryo', reqTech: sysReqTech });
      bodySpecs.push({ kind: 'gas_giant', harvestItem: 'cryo', reqTech: 's_gas_1' });
    } else if (role === 'threshold') {
      bodySpecs.push({ kind: 'planet', biome: 'threshold', reqTech: sysReqTech });
      bodySpecs.push({ kind: 'planet', biome: rng() < 0.5 ? 'volcanic' : 'cryo', reqTech: sysReqTech });
      bodySpecs.push({ kind: 'gas_giant', harvestItem: 'cryo', reqTech: 's_gas_1' });
    } else {
      const count = 3 + Math.floor(rng() * 2);
      const biomePool = ['temperate', 'arid', 'volcanic', 'cryo'];
      for (let b = 0; b < count; b++) {
        if (b === count - 1 && rng() < 0.75) {
          bodySpecs.push({ kind: 'gas_giant', harvestItem: rng() < 0.5 ? 'h2cell' : 'cryo', reqTech: 's_gas_1' });
        } else {
          const bio = biomePool[Math.floor(rng() * biomePool.length)];
          bodySpecs.push({ kind: 'planet', biome: bio, reqTech: sysReqTech });
        }
      }
    }

    const totalBodies = bodySpecs.length;
    bodySpecs.forEach((spec, bIdx) => {
      const orbitR = totalBodies === 1 ? 0.5 : (0.28 + (bIdx / Math.max(1, totalBodies - 1)) * 0.58);
      const orbitSpeed = +(0.15 - bIdx * 0.022 + (rng() - 0.5) * 0.01).toFixed(3);
      const orbitPhase = +(rng() * Math.PI * 2).toFixed(2);
      const bodyId = spec.startColonized ? 'terra' : `${sysId}_b${bIdx}`;
      const bName = spec.startColonized
        ? `${starName}-I`
        : `${starName}-${ROMAN[bIdx] || (bIdx + 1)}`;

      if (spec.kind === 'gas_giant') {
        const gp = GAS_PALETTES[Math.floor(rng() * GAS_PALETTES.length)];
        const rate = +(1.1 + rng() * 0.8).toFixed(1);
        const body = {
          id: bodyId,
          galaxyId: gId,
          systemId: sysId,
          kind: 'gas_giant',
          name: bName,
          biome: 'cryo',
          orbitR,
          orbitSpeed: Math.max(0.035, orbitSpeed),
          orbitPhase,
          radius: 19 + Math.floor(rng() * 5),
          color: gp[0],
          accent: gp[1],
          hasRings: rng() < 0.75,
          harvestItem: spec.harvestItem,
          harvestRatePerCollector: rate,
          maxCollectors: 8,
          reqTech: spec.reqTech,
          collectorCost: spec.harvestItem === 'cryo'
            ? { frame: 15, circuit: 25, h2cell: 25 }
            : { steel: 30, circuit: 20, poly: 15 },
          desc: spec.harvestItem === 'cryo'
            ? `Géante glacée procédurale. Déploie des Collecteurs Orbitaux pour récolter du Fluide Cryogénique (${rate} /s chacun).`
            : `Géante gazeuse procédurale. Déploie des Collecteurs Orbitaux pour récolter des Cellules Hydrogène (${rate} /s chacun).`
        };
        system.bodyIds.push(body.id);
        universesOut.bodies.set(body.id, body);
      } else {
        const bioDef = BIOMES[spec.biome] || BIOMES.temperate;
        const bc = BIOME_COLORS[spec.biome] || BIOME_COLORS.temperate;
        const tempJitter = spec.startColonized ? 0 : Math.round((rng() - 0.5) * 14);
        const ambientTemp = bioDef.ambientTemp + tempJitter;
        const sunDistAU = +(0.35 + orbitR * 2.4).toFixed(2);
        const distIrradiance = Math.max(0.45, Math.min(2.2, 1.15 / Math.pow(Math.max(0.45, sunDistAU), 0.72)));
        const solarMult = +(Math.max(0.42, Math.min(2.4, bioDef.solarMult * sc.solarBonus * (0.55 + distIrradiance * 0.45)))).toFixed(2);
        const tidalSlow = 0.55 + orbitR * 0.85;
        const rawRot = spec.startColonized
          ? (0.85 + rng() * 0.35)
          : tidalSlow * (0.72 + rng() * 0.78);
        const rotationSpeed = +(Math.max(0.42, Math.min(2.2, rawRot))).toFixed(2);
        const dayRatio = Math.max(0, Math.min(1, (((0.72 + (1 - orbitR) * 0.52) / rotationSpeed) - 0.40) / 1.40));
        const dayLengthSec = Math.round(240 + dayRatio * 240);
        const dayMin = Math.floor(dayLengthSec / 60);
        const dayRem = dayLengthSec % 60;
        const dayLbl = dayRem > 0 ? `${dayMin}m ${String(dayRem).padStart(2, '0')}s` : `${dayMin}m`;
        const dayPhaseOffset = spec.startColonized ? 0.30 : +(rng()).toFixed(3);
        const [wMin, wMax] = BIOME_WIND_RANGE[spec.biome] || [0.85, 1.25];
        const windMult = +(wMin + rng() * (wMax - wMin)).toFixed(2);
        const windPhase = +(rng() * Math.PI * 2).toFixed(3);
        const richness = spec.startColonized ? 1.0 : +(0.9 + rng() * 0.85 + galaxyIdx * 0.2).toFixed(2);

        let resources;
        if (spec.startColonized) {
          resources = ['fe', 'cu', 'c', 'si', 'h2o'];
        } else {
          resources = pickRandomResources(rng, spec.biome, isHomeGalaxy, role);
          if (spec.guaranteedOil && !resources.includes('oil')) resources.unshift('oil');
          if (spec.guaranteedTi && !resources.includes('ti')) resources.unshift('ti');
          if (spec.guaranteedU && !resources.includes('u')) resources.unshift('u');
        }

        const body = {
          id: bodyId,
          galaxyId: gId,
          systemId: sysId,
          kind: 'planet',
          name: bName,
          biome: spec.biome,
          ambientTemp,
          solarMult,
          sunDistAU,
          rotationSpeed,
          dayLengthSec,
          dayPhaseOffset,
          windMult,
          windPhase,
          richness,
          orbitR,
          orbitSpeed: Math.max(0.04, orbitSpeed),
          orbitPhase,
          radius: 12 + Math.floor(rng() * 4),
          color: bc[0],
          accent: bc[1],
          resources,
          startColonized: Boolean(spec.startColonized),
          reqTech: spec.reqTech,
          colonizeCost: makeColonizeCost(spec.biome, spec.reqTech, !isHomeGalaxy),
          desc: spec.startColonized
            ? `Planète natale tempérée (${ambientTemp} °C · jour ${dayLbl} · vent ×${windMult}). Riche en Fer, Cuivre, Charbon, Silicium et Eau.`
            : `Monde ${bioDef.label.toLowerCase()} (${ambientTemp} °C · solaire ×${solarMult} · vent ×${windMult} · jour ${dayLbl}).`
        };
        system.bodyIds.push(body.id);
        universesOut.bodies.set(body.id, body);
      }
    });

    galaxy.systemIds.push(system.id);
    universesOut.systems.set(system.id, system);
    createdSystems.push(system);
  }

  galaxy.lanes = buildSystemLanes(createdSystems);
  universesOut.galaxies.set(galaxy.id, galaxy);
  return galaxy;
}

/**
 * Deterministically builds a complete procedural Universe (Galaxies -> Star Systems -> Planets & Gas Giants).
 */
export function generateUniverse(seed, galaxyCount = 3) {
  const usedNames = new Set();
  const universe = {
    seed,
    galaxyCount,
    galaxies: new Map(),
    systems: new Map(),
    bodies: new Map(),
    intergalacticLanes: [],
    startGalaxyId: 'gal_0',
    startSystemId: 'sys_home',
    startPlanetId: 'terra'
  };

  const count = Math.max(3, galaxyCount);
  for (let g = 0; g < count; g++) {
    createProceduralGalaxy(g, seed, usedNames, universe);
  }

  // Connect galaxies with a clean nearest-neighbor MST + short local warp links (no spaghetti crossings!)
  const gArr = Array.from(universe.galaxies.values());
  if (gArr.length > 1) {
    const connected = new Set([0]);
    const hasEdge = (a, b) => universe.intergalacticLanes.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
    while (connected.size < gArr.length) {
      let bestA = -1, bestB = -1, bestD = Infinity;
      for (const i of connected) {
        for (let j = 0; j < gArr.length; j++) {
          if (connected.has(j)) continue;
          const d = Math.hypot(gArr[i].ux - gArr[j].ux, gArr[i].uy - gArr[j].uy);
          if (d < bestD) { bestD = d; bestA = i; bestB = j; }
        }
      }
      if (bestA === -1 || bestB === -1) break;
      connected.add(bestB);
      universe.intergalacticLanes.push([gArr[bestA].id, gArr[bestB].id]);
    }
    // Add short scenic cross-links between close neighboring galaxies
    for (let i = 0; i < gArr.length; i++) {
      let nearest = -1, bestD = Infinity;
      for (let j = 0; j < gArr.length; j++) {
        if (i === j || hasEdge(gArr[i].id, gArr[j].id)) continue;
        const d = Math.hypot(gArr[i].ux - gArr[j].ux, gArr[i].uy - gArr[j].uy);
        if (d < bestD && d < 320) { bestD = d; nearest = j; }
      }
      if (nearest !== -1) universe.intergalacticLanes.push([gArr[i].id, gArr[nearest].id]);
    }
  }

  State.universe = universe;
  return universe;
}

export function expandUniverseWithNewGalaxy() {
  if (!State.universe) return null;
  const nextCount = (State.universe.galaxyCount || 3) + 1;
  const prevGals = new Set(State.universe.galaxies.keys());
  generateUniverse(State.seed, nextCount);
  for (const g of State.universe.galaxies.values()) {
    if (!prevGals.has(g.id)) return g;
  }
  return null;
}

export function getUniverse() {
  if (!State.universe) generateUniverse(State.seed || 73319, State.universeGalaxyCount || 3);
  return State.universe;
}

export function getGalaxy(id) {
  return getUniverse().galaxies.get(id) || null;
}

export function getSystem(id) {
  return getUniverse().systems.get(id) || null;
}

export function getBody(id) {
  return getUniverse().bodies.get(id) || null;
}

export function getAllGalaxies() {
  return Array.from(getUniverse().galaxies.values());
}

export function getAllSystems() {
  return Array.from(getUniverse().systems.values());
}

export function getAllBodies() {
  return Array.from(getUniverse().bodies.values());
}

export function getSystemBodies(systemId) {
  const sys = getSystem(systemId);
  if (!sys) return [];
  return sys.bodyIds.map(id => getBody(id)).filter(Boolean);
}

export function getGalaxySystems(galaxyId) {
  const gal = getGalaxy(galaxyId);
  if (!gal) return [];
  return gal.systemIds.map(id => getSystem(id)).filter(Boolean);
}

export function getGasGiants() {
  return getAllBodies().filter(b => b.kind === 'gas_giant');
}
