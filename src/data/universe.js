/* Biome Definitions & Orbital Megastructure Constants (Universe itself is 100% procedural in universeGen.js) */

export const BIOMES = {
  temperate: {
    id: 'temperate',
    label: 'Tempérée',
    ambientTemp: 20,
    solarMult: 1.0,
    clearColor: '#1b1e25',
    schemColor: '#252931',
    mapColor: '#528775',
    groundPalettes: [
      ['#242830', '#2a2f39', '#1e2128', '#313743'],
      ['#252931', '#2c313b', '#1f232a', '#323845'],
      ['#23272f', '#292e37', '#1d2027', '#303642'],
      ['#262a32', '#2d323c', '#20242b', '#333946']
    ]
  },
  arid: {
    id: 'arid',
    label: 'Aride / Pétrolifère',
    ambientTemp: 38,
    solarMult: 1.35,
    clearColor: '#241b16',
    schemColor: '#36271f',
    mapColor: '#c2814c',
    groundPalettes: [
      ['#33251d', '#3b2b22', '#2b1f18', '#453328'],
      ['#35261e', '#3e2d23', '#2c2019', '#48352a'],
      ['#31231b', '#392920', '#291d17', '#423026'],
      ['#362820', '#3f2f25', '#2e211a', '#4a372c']
    ]
  },
  volcanic: {
    id: 'volcanic',
    label: 'Volcanique',
    ambientTemp: 65,
    solarMult: 1.5,
    clearColor: '#1c1416',
    schemColor: '#2b1e20',
    mapColor: '#cf5842',
    groundPalettes: [
      ['#241a1c', '#2e2022', '#1b1315', '#422521'],
      ['#261b1d', '#302224', '#1d1416', '#4a2822'],
      ['#22181a', '#2c1e20', '#191113', '#3d221e'],
      ['#271c1e', '#322326', '#1e1517', '#522c24']
    ]
  },
  cryo: {
    id: 'cryo',
    label: 'Cryogénique',
    ambientTemp: -40,
    solarMult: 0.6,
    clearColor: '#15202b',
    schemColor: '#203040',
    mapColor: '#6cb8db',
    groundPalettes: [
      ['#1e2c3a', '#263747', '#182430', '#32485c'],
      ['#202f3d', '#283a4b', '#1a2733', '#354c61'],
      ['#1c2a37', '#243544', '#16222d', '#2f4558'],
      ['#21303f', '#293b4d', '#1b2835', '#374f66']
    ]
  },
  threshold: {
    id: 'threshold',
    label: 'Monde du Seuil',
    ambientTemp: 0,
    solarMult: 1.2,
    clearColor: '#171421',
    schemColor: '#231e33',
    mapColor: '#9c68d9',
    groundPalettes: [
      ['#1f1b2b', '#272236', '#181521', '#352d4a'],
      ['#211d2e', '#292439', '#1a1624', '#38304f'],
      ['#1d1928', '#252033', '#16131f', '#322a46'],
      ['#221e30', '#2b253c', '#1b1726', '#3b3354']
    ]
  }
};

export const DYSON_NODE_COST = { frame: 15, circuit: 25, si_ing: 25 };
