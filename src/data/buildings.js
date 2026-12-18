export const BUILDINGS = {
  hub: {
    id: 'hub', family: 'hub', name: 'Hub Planétaire', size: 5, buildable: false,
    cost: {}, powerMW: 0, genMW: 1.5, supplyR: 7, linkR: 12, heat: 0
  },

  // --- LOGISTIQUE (MK1 / MK2 / MK3) ---
  belt1: {
    id: 'belt1', family: 'belt', tier: 1, name: 'Tapis MK1', cat: 1, key: '1', size: 1, buildable: true, unlocked: true,
    cost: { fe_p: 1 }, speed: 1.7, powerMW: 0, heat: 0
  },
  belt2: {
    id: 'belt2', family: 'belt', tier: 2, name: 'Tapis MK2', cat: 1, key: '2', size: 1, buildable: true, unlocked: false, reqTech: 's2_2',
    cost: { steel: 1, gear: 1 }, speed: 3.4, powerMW: 0, heat: 0
  },
  belt3: {
    id: 'belt3', family: 'belt', tier: 3, name: 'Tapis MK3', cat: 1, key: '3', size: 1, buildable: true, unlocked: false, reqTech: 'j5a',
    cost: { steel: 2, circuit: 1 }, speed: 5.44, powerMW: 0, heat: 0
  },
  bridge: {
    id: 'bridge', family: 'bridge', tier: 2, name: 'Pont 1×1', cat: 1, size: 1, buildable: false, unlocked: true,
    cost: { fe_p: 2 }, speed: 3.4, powerMW: 0, heat: 0
  },
  sorter1: {
    id: 'sorter1', family: 'sorter', tier: 1, name: 'Sorter MK1', cat: 1, key: '4', size: 1, buildable: true, unlocked: true,
    cost: { fe_p: 2, cu_p: 1 }, rate: 0.5, powerMW: 0.02, heat: 1
  },
  sorter2: {
    id: 'sorter2', family: 'sorter', tier: 2, name: 'Sorter MK2', cat: 1, key: '5', size: 1, buildable: true, unlocked: false, reqTech: 's2_2',
    cost: { steel: 2, circuit: 1 }, rate: 0.25, powerMW: 0.04, heat: 2
  },
  sorter3: {
    id: 'sorter3', family: 'sorter', tier: 3, name: 'Sorter MK3', cat: 1, key: '6', size: 1, buildable: true, unlocked: false, reqTech: 'j5a',
    cost: { steel: 3, circuit: 2, poly: 1 }, rate: 0.125, powerMW: 0.08, heat: 3
  },
  splitter: {
    id: 'splitter', family: 'splitter', tier: 1, name: 'Répartiteur', cat: 1, key: '3', size: 1, buildable: true, unlocked: false, reqTech: 's1_3',
    cost: { fe_p: 4, cu_p: 2, gear: 2 }, speed: 5.4, powerMW: 0, heat: 0
  },

  // --- PRODUCTION (MK1 / MK2 / MK3) ---
  miner: {
    id: 'miner', family: 'miner', tier: 1, name: 'Foreuse MK1', cat: 2, key: '1', size: 2, buildable: true, unlocked: true,
    cost: { fe_p: 6, cu_p: 3 }, mineRate: 1.7, speedMult: 1.0, powerMW: 0.75, heat: 12
  },
  miner2: {
    id: 'miner2', family: 'miner', tier: 2, name: 'Foreuse MK2', cat: 2, key: '2', size: 2, buildable: true, unlocked: false, reqTech: 'j1',
    cost: { steel: 6, gear: 4, cu_p: 4 }, mineRate: 3.4, speedMult: 2.0, powerMW: 1.5, heat: 18
  },
  miner3: {
    id: 'miner3', family: 'miner', tier: 3, name: 'Foreuse MK3', cat: 2, key: '3', size: 2, buildable: true, unlocked: false, reqTech: 'j6a',
    cost: { alloy: 8, frame: 4, circuit: 8 }, mineRate: 6.0, speedMult: 3.5, powerMW: 2.8, heat: 26
  },
  miner4: {
    id: 'miner4', family: 'miner', tier: 4, name: 'Foreuse MK4', cat: 2, key: '1', size: 2, buildable: true, unlocked: false, reqTech: 's_mk4',
    cost: { neutronium_ing: 4, quantum_proc: 2, diamond: 4 }, mineRate: 10.5, speedMult: 6.0, powerMW: 5.2, heat: 36
  },
  pump: {
    id: 'pump', family: 'pump', tier: 1, name: 'Pompe MK1', cat: 2, key: '2', size: 2, buildable: true, unlocked: true,
    cost: { fe_p: 6, cu_p: 4 }, mineRate: 1.8, speedMult: 1.0, powerMW: 0.65, heat: 6
  },
  pump2: {
    id: 'pump2', family: 'pump', tier: 2, name: 'Pompe MK2', cat: 2, key: '2', size: 2, buildable: true, unlocked: false, reqTech: 'j1',
    cost: { steel: 6, gear: 4, cu_p: 4 }, mineRate: 3.6, speedMult: 2.0, powerMW: 1.3, heat: 10
  },
  pump3: {
    id: 'pump3', family: 'pump', tier: 3, name: 'Pompe MK3', cat: 2, key: '2', size: 2, buildable: true, unlocked: false, reqTech: 'j6a',
    cost: { alloy: 8, frame: 4, circuit: 8 }, mineRate: 6.4, speedMult: 3.5, powerMW: 2.4, heat: 15
  },
  pump4: {
    id: 'pump4', family: 'pump', tier: 4, name: 'Pompe MK4', cat: 2, key: '2', size: 2, buildable: true, unlocked: false, reqTech: 's_mk4',
    cost: { neutronium_ing: 4, quantum_proc: 2, biocryo: 4 }, mineRate: 11.2, speedMult: 6.0, powerMW: 4.5, heat: 22
  },
  furnace: {
    id: 'furnace', family: 'furnace', tier: 1, name: 'Fonderie MK1', cat: 2, key: '4', size: 2, buildable: true, unlocked: true,
    cost: { fe_p: 8, cu_p: 4 }, speedMult: 1.0, powerMW: 0.8, heat: 28
  },
  furnace2: {
    id: 'furnace2', family: 'furnace', tier: 2, name: 'Fonderie MK2', cat: 2, key: '5', size: 2, buildable: true, unlocked: false, reqTech: 'j1',
    cost: { steel: 8, gear: 6, cu_p: 6 }, speedMult: 2.0, powerMW: 1.6, heat: 38
  },
  furnace3: {
    id: 'furnace3', family: 'furnace', tier: 3, name: 'Fonderie MK3', cat: 2, key: '6', size: 2, buildable: true, unlocked: false, reqTech: 'j6a',
    cost: { alloy: 10, shield: 4, circuit: 8 }, speedMult: 3.5, powerMW: 3.0, heat: 50
  },
  furnace4: {
    id: 'furnace4', family: 'furnace', tier: 4, name: 'Fonderie MK4', cat: 2, key: '3', size: 2, buildable: true, unlocked: false, reqTech: 's_mk4',
    cost: { neutronium_ing: 4, plasma_cell: 4, quantum_proc: 2 }, speedMult: 5.5, powerMW: 5.4, heat: 64
  },
  assembler: {
    id: 'assembler', family: 'assembler', tier: 1, name: 'Assembleur MK1', cat: 2, key: '7', size: 3, buildable: true, unlocked: false, reqTech: 's1_3',
    cost: { fe_p: 10, cu_p: 6, gear: 4 }, speedMult: 1.0, powerMW: 1.0, heat: 18
  },
  assembler2: {
    id: 'assembler2', family: 'assembler', tier: 2, name: 'Assembleur MK2', cat: 2, key: '8', size: 3, buildable: true, unlocked: false, reqTech: 'j2',
    cost: { steel: 10, circuit: 6, gear: 6 }, speedMult: 2.0, powerMW: 2.0, heat: 26
  },
  assembler3: {
    id: 'assembler3', family: 'assembler', tier: 3, name: 'Assembleur MK3', cat: 2, key: '9', size: 3, buildable: true, unlocked: false, reqTech: 'j6b',
    cost: { alloy: 10, supra: 4, frame: 6, circuit: 10 }, speedMult: 3.5, powerMW: 3.6, heat: 36
  },
  assembler4: {
    id: 'assembler4', family: 'assembler', tier: 4, name: 'Assembleur MK4', cat: 2, key: '4', size: 3, buildable: true, unlocked: false, reqTech: 's_mk4',
    cost: { neutronium_ing: 4, quantum_proc: 4, aicore: 4 }, speedMult: 5.5, powerMW: 6.2, heat: 48
  },
  chemplant: {
    id: 'chemplant', family: 'chemplant', tier: 1, name: 'Usine Chimique MK1', cat: 2, key: '5', size: 3, buildable: true, unlocked: false, reqTech: 's2_4',
    cost: { steel: 10, cu_p: 8, circuit: 4 }, speedMult: 1.0, powerMW: 1.2, heat: 22
  },
  chemplant2: {
    id: 'chemplant2', family: 'chemplant', tier: 2, name: 'Usine Chimique MK2', cat: 2, key: '5', size: 3, buildable: true, unlocked: false, reqTech: 'j3',
    cost: { steel: 12, poly: 8, circuit: 8 }, speedMult: 2.0, powerMW: 2.3, heat: 30
  },
  chemplant3: {
    id: 'chemplant3', family: 'chemplant', tier: 3, name: 'Usine Chimique MK3', cat: 2, key: '5', size: 3, buildable: true, unlocked: false, reqTech: 'j6b',
    cost: { alloy: 10, cryo: 10, supra: 6, circuit: 10 }, speedMult: 3.5, powerMW: 4.2, heat: 42
  },
  chemplant4: {
    id: 'chemplant4', family: 'chemplant', tier: 4, name: 'Usine Chimique MK4', cat: 2, key: '5', size: 3, buildable: true, unlocked: false, reqTech: 's_mk4',
    cost: { neutronium_ing: 4, quantum_proc: 3, biocryo: 6 }, speedMult: 5.5, powerMW: 6.8, heat: 54
  },

  // --- ÉNERGIE & THERMIQUE ---
  pylon: {
    id: 'pylon', family: 'pylon', name: 'Pylône', cat: 3, key: '1', size: 1, buildable: true, unlocked: true,
    cost: { fe_p: 2, cu_p: 2 }, powerMW: 0, supplyR: 5, linkR: 10, heat: 0
  },
  wind: {
    id: 'wind', family: 'wind', name: 'Éolienne', cat: 3, key: '2', size: 2, buildable: true, unlocked: false, reqTech: 's1_2',
    cost: { fe_p: 10, cu_p: 6 }, powerMW: 0, genMW: 0.8, supplyR: 3, linkR: 10, heat: 0
  },
  coalgen: {
    id: 'coalgen', family: 'coalgen', name: 'Centrale Charbon', cat: 3, key: '3', size: 3, buildable: true, unlocked: false, reqTech: 's1_2',
    cost: { fe_p: 12, cu_p: 6 }, powerMW: 0, genMW: 3.2, fuelTime: 5.0, supplyR: 3, linkR: 10, heat: 32
  },
  solar: {
    id: 'solar', family: 'solar', name: 'Panneau Solaire', cat: 3, key: '4', size: 2, buildable: true, unlocked: false, reqTech: 's2_5',
    cost: { steel: 4, si_ing: 4, cu_p: 4 }, powerMW: 0, genMW: 2.0, supplyR: 3, linkR: 10, heat: 0
  },
  accumulator: {
    id: 'accumulator', family: 'accumulator', name: 'Accumulateur', cat: 3, key: '5', size: 2, buildable: true, unlocked: false, reqTech: 's2_5',
    cost: { steel: 6, cu_p: 6, circuit: 4 }, powerMW: 0, maxMJ: 180, maxChargeMW: 4.0, maxDischargeMW: 5.0, supplyR: 3, linkR: 10, heat: 0
  },
  geothermal: {
    id: 'geothermal', family: 'geothermal', name: 'Centrale Géothermique', cat: 3, key: '6', size: 3, buildable: true, unlocked: false, reqTech: 's5a_2',
    cost: { alloy: 8, steel: 14, circuit: 8 }, powerMW: 0, genMW: 8.0, supplyR: 4, linkR: 12, heat: 22
  },
  nuclear: {
    id: 'nuclear', family: 'nuclear', name: 'Réacteur Nucléaire', cat: 3, key: '7', size: 3, buildable: true, unlocked: false, reqTech: 's6b_1',
    cost: { alloy: 14, supra: 8, circuit: 18, frame: 10 }, powerMW: 0, genMW: 26.0, fuelTime: 18.0, supplyR: 5, linkR: 14, heat: 68
  },
  radiator: {
    id: 'radiator', family: 'radiator', name: 'Radiateur Passif', cat: 3, key: '8', size: 2, buildable: true, unlocked: false, reqTech: 's2_3',
    cost: { fe_p: 8, cu_p: 6 }, powerMW: 0, coolR: 3, coolPower: 26, heat: 0
  },
  dyson_receiver: {
    id: 'dyson_receiver', family: 'dyson_receiver', name: 'Récepteur Dyson', cat: 3, key: '9', size: 3, buildable: true, unlocked: false, reqTech: 's_dyson_1',
    cost: { frame: 8, circuit: 14, si_ing: 12, steel: 16 }, powerMW: 0, maxRecvMW: 14.0, supplyR: 5, linkR: 14, heat: 26
  },

  // --- STOCKAGE & LOGISTIQUE ORBITALE ---
  beacon: {
    id: 'beacon', family: 'beacon', tier: 0, name: 'Balise Surcad.', cat: 2, key: '6', size: 2, buildable: true, unlocked: false, reqTech: 'j2',
    cost: { steel: 14, circuit: 12, cu_p: 10 }, powerMW: 4.5, heat: 14, beaconR: 5.5
  },
  silo: {
    id: 'silo', family: 'silo', tier: 0, name: 'Silo Local', cat: 4, key: '1', size: 2, buildable: true, unlocked: false, reqTech: 's2_2',
    cost: { fe_p: 10, steel: 4 }, capacity: 500, powerMW: 0, heat: 0
  },
  orbital_hub: {
    id: 'orbital_hub', family: 'orbital_hub', tier: 0, name: 'Relais Orbital', cat: 4, key: '2', size: 3, buildable: true, unlocked: false, reqTech: 'j2',
    cost: { steel: 18, circuit: 12, gear: 10 }, capacity: 250, maxCargos: 10, batchSize: 25, fuelCap: 60, powerMW: 7.5, heat: 24
  },

  // --- DÉFENSE PLANÉTAIRE (RAIDS) ---
  wall: {
    id: 'wall', family: 'wall', tier: 1, name: 'Mur Blindé MK1', cat: 5, key: '1', size: 1, buildable: true, unlocked: false, reqTech: 's1_3',
    cost: { fe_p: 5 }, maxHp: 340, powerMW: 0, heat: 0
  },
  wall2: {
    id: 'wall2', family: 'wall', tier: 2, name: 'Mur Blindé MK2', cat: 5, key: '1', size: 1, buildable: true, unlocked: false, reqTech: 'j4',
    cost: { steel: 4, alloy: 1 }, maxHp: 980, thornsDmg: 12, powerMW: 0, heat: 0
  },
  turret_gun: {
    id: 'turret_gun', family: 'turret_gun', tier: 0, name: 'Tourelle Balist.', cat: 5, key: '2', size: 2, buildable: true, unlocked: false, reqTech: 's1_3',
    cost: { fe_p: 10, cu_p: 6, gear: 4 }, maxHp: 220, range: 9.5, fireRate: 2.4, dmg: 18, powerMW: 0.2, heat: 4
  },
  turret_laser: {
    id: 'turret_laser', family: 'turret_laser', tier: 0, name: 'Tourelle Laser', cat: 5, key: '3', size: 2, buildable: true, unlocked: false, reqTech: 'j2',
    cost: { steel: 12, circuit: 8, si_ing: 6 }, maxHp: 260, range: 12.0, fireRate: 1.9, dmg: 34, powerMW: 0.6, firePowerMW: 3.4, heat: 12
  },
  turret_cryo: {
    id: 'turret_cryo', family: 'turret_cryo', tier: 0, name: 'Tour Cryo', cat: 5, key: '4', size: 2, buildable: true, unlocked: false, reqTech: 'j3',
    cost: { steel: 10, circuit: 8, h2cell: 6 }, maxHp: 240, range: 9.5, slowFactor: 0.5, powerMW: 1.2, heat: 0
  },
  turret_plasma: {
    id: 'turret_plasma', family: 'turret_plasma', tier: 0, name: 'Canon Plasma', cat: 5, key: '5', size: 2, buildable: true, unlocked: false, reqTech: 'j4',
    cost: { alloy: 10, frame: 6, circuit: 10 }, maxHp: 280, range: 13.5, fireRate: 0.85, dmg: 54, splashR: 2.8, powerMW: 2.2, firePowerMW: 4.5, heat: 18
  },
  shield_gen: {
    id: 'shield_gen', family: 'shield_gen', tier: 0, name: 'Dôme Bouclier', cat: 5, key: '6', size: 3, buildable: true, unlocked: false, reqTech: 'j4',
    cost: { shield: 6, supra: 4, frame: 6 }, maxHp: 360, shieldR: 11.0, maxShield: 1200, powerMW: 4.0, heat: 14
  },
  combat_hangar: {
    id: 'combat_hangar', family: 'combat_hangar', tier: 0, name: 'Hangar Chasseurs', cat: 5, key: '7', size: 3, buildable: true, unlocked: false, reqTech: 'j3',
    cost: { steel: 16, circuit: 12, frame: 6 }, maxHp: 300, maxFighters: 4, powerMW: 2.5, heat: 10
  }
};

export function getFamily(type) {
  return BUILDINGS[type]?.family || type;
}

export const isBeltType      = type => BUILDINGS[type]?.family === 'belt';
export const isWallType      = type => BUILDINGS[type]?.family === 'wall';
export const isSorterType    = type => BUILDINGS[type]?.family === 'sorter';
export const isMinerType     = type => BUILDINGS[type]?.family === 'miner';
export const isPumpType      = type => BUILDINGS[type]?.family === 'pump';
export const isExtractorType = type => isMinerType(type) || isPumpType(type);
export const isFurnaceType   = type => BUILDINGS[type]?.family === 'furnace';
export const isAssemblerType = type => BUILDINGS[type]?.family === 'assembler';
export const isChemPlantType = type => BUILDINGS[type]?.family === 'chemplant';
export const isCrafterType   = type => isFurnaceType(type) || isAssemblerType(type) || isChemPlantType(type);

export function resetBuildingUnlocks() {
  Object.values(BUILDINGS).forEach(b => {
    if (b.reqTech) b.unlocked = false;
  });
}
