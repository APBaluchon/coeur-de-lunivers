/* 10 Grandes Portes (gate: true) + Sous-étapes + Branches Optionnelles structurées par Route */

export const TECH_ROUTES = [
  {
    id: 'main',
    name: 'Tronc Principal',
    short: 'Principal',
    kind: 'main',
    color: '#e2e8f0',
    summary: 'Progression centrale de l\'usine : Métallurgie (J1) → Silicium & Orbite (J2) → Pétrochimie & Défense (J3) → Galaxie (J4) → Seuil (J7) → Cœur de l\'Univers (J8).'
  },
  {
    id: 'volcanic',
    name: 'Route A · Volcanique (5A–6A)',
    short: 'Volcanique',
    kind: 'split',
    color: '#f97316',
    summary: 'Spécialisation chaleur & métallurgie lourde : Titane, Géothermie (8 MW), Tapis/Sorters MK3, Munitions Uranium, Blindages Thermiques, Foreuses & Fonderies MK3.'
  },
  {
    id: 'cryo',
    name: 'Route B · Cryogénique (5B–6B)',
    short: 'Cryogénique',
    kind: 'split',
    color: '#38bdf8',
    summary: 'Spécialisation froid & haute énergie : Fluide Cryo, Réacteur Nucléaire (26 MW), Supraconducteurs, Assembleurs & Usines Chimiques MK3.'
  },
  {
    id: 'optique',
    name: 'Optique & Solaire',
    short: 'Optique',
    kind: 'optional',
    color: '#facc15',
    summary: 'Énergie propre & portée électrique : Panneaux Solaires +50 %, Pylônes +4 cases, Réseau Néon et Sorters +15 %.'
  },
  {
    id: 'carbo',
    name: 'Carbo & Rendement',
    short: 'Carbo',
    kind: 'optional',
    color: '#fb923c',
    summary: 'Combustibles & efficacité matière : Coke (×2.5 charbon), Graphène (-15 % chaleur), Forets Diamant (+35 % foreuses) et recettes haute efficacité.'
  },
  {
    id: 'surcharge',
    name: 'Surcharge & Catalyse',
    short: 'Surcharge',
    kind: 'optional',
    color: '#f43f5e',
    summary: 'Vitesse brute (risque/récompense) : Tapis/Sorters +10 %, Fonte Catalysée (+50 % plaques par minerai) et Overclock (+30 % vitesse, +25 % chaleur).'
  },
  {
    id: 'ecologie',
    name: 'Écologie & Bio-Synthèse',
    short: 'Écologie',
    kind: 'optional',
    color: '#4ade80',
    summary: 'Durabilité & circuits verts : Épuisement gisements -10 %, Radiateurs +50 % (+1 rayon), Eau Atmosphérique, Bio-Polymère et Bio-Carburant.'
  },
  {
    id: 'robotique',
    name: 'Robotique & Essaim',
    short: 'Robotique',
    kind: 'optional',
    color: '#2dd4bf',
    summary: 'Logistique autonome par drones : +8 Drones de chantier, Vitesse Drones +40 % (Turbo) et Tapis +15 %.'
  },
  {
    id: 'spatial',
    name: 'Spatial & Dyson',
    short: 'Spatial',
    kind: 'optional',
    color: '#a78bfa',
    summary: 'Mégastructures & réseau interplanétaire : Collecteurs sur Géantes Gazeuses, Essaim de Dyson (énergie stellaire massive) et Hubs Interconnectés.'
  },
  {
    id: 'cosmos',
    name: 'Cosmos & Quantique',
    short: 'Quantique',
    kind: 'optional',
    color: '#e879f9',
    summary: 'Fin de jeu & prestige : Sondes/Télescopes, Minerais Exotiques & Modules MK2, Machines MK4 (4 modules) et Singularités (+25 % global).'
  }
];

export const TECH_ERAS = [
  { id: 'era1', title: 'ÈRE 1 · MÉTALLURGIE', sub: 'Bases, Acier & Défense (J1)', colStart: 0, colEnd: 3 },
  { id: 'era2', title: 'ÈRE 2 · SILICIUM & ORBITE', sub: 'Circuits, Chimie, Solaire & Système (J2)', colStart: 4, colEnd: 6 },
  { id: 'era3', title: 'ÈRE 3 · PÉTROCHIMIE', sub: 'Polymères, Défense Mobile (J3)', colStart: 7, colEnd: 8 },
  { id: 'era4', title: 'ÈRE 4 · GALAXIE', sub: 'Carburant, Châssis & Boucliers (J4)', colStart: 9, colEnd: 10 },
  { id: 'era56', title: 'ÈRES 5–6 · BIFURCATION A / B', sub: 'Choisis ton ordre : Volcanique (Haut) & Cryogénique (Bas)', colStart: 11, colEnd: 14 },
  { id: 'era78', title: 'ÈRES 7–8 · SEUIL & CŒUR', sub: 'Univers Infini, Antimatière & Victoire (J7–J8)', colStart: 15, colEnd: 19 }
];

export const TECH_ROUTE_MAP = Object.fromEntries(TECH_ROUTES.map(r => [r.id, r]));

export const TECH_TREE = [
  // --- TRONC COMMUN J1 (MÉTALLURGIE) ---
  { id: 's1_1', col: 0, row: 2, sym: '1.1', title: 'Extraction & Fonte', desc: 'Socle initial : Foreuse MK1, Fonderie MK1, Tapis MK1, Sorter MK1 et Pylônes.', prereqs: [], cost: {}, unlockedByDefault: true, unlocks: ['Foreuse MK1', 'Fonderie MK1', 'Tapis/Sorter MK1', 'Pylône'] },
  { id: 's1_2', col: 1, row: 1, sym: '1.2', title: 'Énergie Thermique & Éolienne', desc: 'Débloque la Centrale à Charbon (3.2 MW) et l\'Éolienne (0.8 MW propre 24h/24 dont le rendement varie selon le vent de chaque planète).', prereqs: ['s1_1'], cost: { fe_p: 20, c: 15 }, unlocks: ['Centrale Charbon (3.2 MW)', 'Éolienne (0.8 MW · vent)'], unlockBuildings: ['coalgen', 'wind'] },
  { id: 's1_3', col: 1, row: 3, sym: '1.3', title: 'Assemblage & Défense', desc: 'Débloque l\'Assembleur MK1 (3×3), les Engrenages, le Répartiteur, les Munitions, le Mur Blindé et la Tourelle Balistique.', prereqs: ['s1_1'], cost: { fe_p: 20, cu_p: 15 }, unlocks: ['Assembleur MK1 & Répartiteur', 'Engrenage & Munitions', 'Mur Blindé & Tourelle Balist.'], unlockBuildings: ['assembler', 'splitter', 'wall', 'turret_gun'], unlockRecipes: ['r_gear', 'r_ammo'] },
  { id: 's1_4', col: 2, row: 2, sym: '1.4', title: 'Sidérurgie de l\'Acier', desc: 'Alliage Fer + Charbon en Fonderie pour produire l\'Acier.', prereqs: ['s1_2', 's1_3'], cost: { gear: 12, c: 20, fe_p: 20 }, unlocks: ['Recette Acier (Fe+C)'], unlockRecipes: ['r_steel'] },
  { id: 'j1',   col: 3, row: 2, gate: true, sym: 'J1', title: 'PORTE 1 : Métallurgie', desc: 'Valide la maîtrise métallurgique, débloque les Foreuses, Pompes & Fonderies MK2 (×2), les Munitions Perforantes et ouvre l\'Ère du Silicium.', prereqs: ['s1_4'], cost: { steel: 15, gear: 15, cu_p: 25 }, unlocks: ['Foreuse & Pompe MK2 (×2)', 'Fonderie MK2 (×2)', 'Munitions Perforantes · Ère 2'], unlockBuildings: ['miner2', 'pump2', 'furnace2'], unlockRecipes: ['r_ammo_ap'] },

  // --- TRONC COMMUN J2 (SILICIUM & HYDRO) ---
  { id: 's2_1', col: 4, row: 1, sym: '2.1', title: 'Raffinage Silicium', desc: 'Purification du Silicium et fabrication des Circuits Silicium.', prereqs: ['j1'], cost: { si: 25, steel: 20 }, unlocks: ['Lingot Si', 'Circuit Silicium'], unlockRecipes: ['r_si', 'r_circuit'] },
  { id: 's2_2', col: 4, row: 2, sym: '2.2', title: 'Logistique MK2 & Silos', desc: 'Double le débit des convoyeurs et sorters (MK2) et débloque les Silos de proximité.', prereqs: ['j1'], cost: { steel: 25, gear: 25 }, unlocks: ['Tapis MK2 (10/s)', 'Sorter MK2 (4/s)', 'Silo Local'], unlockBuildings: ['belt2', 'sorter2', 'silo'] },
  { id: 's2_3', col: 4, row: 3, sym: '2.3', title: 'Dissipation Thermique I', desc: 'Débloque le Radiateur Passif (rayon 3) contre la surchauffe.', prereqs: ['j1'], cost: { steel: 20, cu_p: 30 }, unlocks: ['Radiateur Passif'], unlockBuildings: ['radiator'] },
  { id: 's2_4', col: 5, row: 1, sym: '2.4', title: 'Hydraulique & Électrolyse', desc: 'Débloque l\'Usine Chimique MK1 (3×3) pour transformer les liquides (Eau, Pétrole) et produire les Cellules Hydrogène (H₂).', prereqs: ['s2_1'], cost: { h2o: 25, circuit: 15, steel: 20 }, unlocks: ['Usine Chimique MK1', 'Cellule Hydrogène (H₂)'], unlockBuildings: ['chemplant'], unlockRecipes: ['r_h2cell'] },
  { id: 's2_5', col: 5, row: 3, sym: '2.5', title: 'Énergie Solaire & Stockage', desc: 'Débloque le Panneau Solaire (2.0 MW de jour sans chaleur) et l\'Accumulateur (stocke 180 MJ le jour et alimente ton usine la nuit !).', prereqs: ['s2_1', 's2_3'], cost: { si_ing: 25, circuit: 15, cu_p: 20 }, unlocks: ['Panneau Solaire (2.0 MW)', 'Accumulateur (180 MJ)'], unlockBuildings: ['solar', 'accumulator'] },
  { id: 'j2',   col: 6, row: 2, gate: true, sym: 'J2', title: 'PORTE 2 : Silicium & Orbite', desc: 'Débloque la Carte du Système Solaire [M], l\'Assembleur MK2 (×2), les Modules + Balise de Surcadencement, la Tourelle Laser, le Relais Orbital (7.5 MW) et les Cargos Orbitaux.', prereqs: ['s2_2', 's2_4', 's2_5'], cost: { circuit: 30, h2cell: 20, si_ing: 25 }, unlocks: ['Carte du Système Solaire [M]', 'Assembleur MK2 & Tourelle Laser', 'Modules + Balise Surcad.', 'Relais Orbital & Cargo Orbital'], unlockBuildings: ['assembler2', 'orbital_hub', 'beacon', 'turret_laser'], unlockRecipes: ['r_cargo_ship', 'r_mod_speed', 'r_mod_prod', 'r_mod_eco'] },

  // --- TRONC COMMUN J3 (PÉTROCHIMIE & RAIL) ---
  { id: 's3_1', col: 7, row: 1, sym: '3.1', title: 'Polymères & Pétrochimie', desc: 'Raffinage du Pétrole Brut (HC) et du Charbon en Polymères industriels.', prereqs: ['j2'], cost: { oil: 30, h2cell: 15, circuit: 20 }, unlocks: ['Recette Polymère'], unlockRecipes: ['r_poly'] },
  { id: 's3_2', col: 7, row: 2, sym: '3.2', title: 'Réseau Ferroviaire', desc: 'Architecture longue distance pour relier les gisements éloignés.', prereqs: ['j2'], cost: { steel: 40, gear: 35, circuit: 20 }, unlocks: ['Infrastructure Rail'] },
  { id: 's3_3', col: 7, row: 3, sym: '3.3', title: 'Fluides Caloporteurs', desc: 'Utilise l\'eau et l\'hydrogène pour augmenter la tolérance thermique de +10°C.', prereqs: ['j2'], cost: { h2o: 35, h2cell: 20, cu_p: 30 }, unlocks: ['Seuil Surchauffe +10°C'], apply: ({ State }) => { State.heatThreshBonus += 10; } },
  { id: 'j3',   col: 8, row: 2, gate: true, sym: 'J3', title: 'PORTE 3 : Pétrochimie & Défense Mobile', desc: 'Débloque l\'Usine Chimique MK2 (×2), la Tour Cryogénique et le Hangar de Chasseurs avant l\'essor spatial.', prereqs: ['s3_1', 's3_2', 's3_3'], cost: { poly: 30, h2cell: 25, steel: 45 }, unlocks: ['Usine Chimique MK2 (×2)', 'Tour Cryo & Hangar Chasseurs'], unlockBuildings: ['chemplant2', 'turret_cryo', 'combat_hangar'] },

  // --- TRONC COMMUN J4 (CARREFOUR SPATIAL) ---
  { id: 's4_1', col: 9, row: 1, sym: '4.1', title: 'Carburant Chimique', desc: 'Synthèse de Carburant Chimique (HC + H₂) pour la propulsion orbitale.', prereqs: ['j3'], cost: { poly: 30, oil: 40, h2cell: 25 }, unlocks: ['Recette Carburant (Carb)'], unlockRecipes: ['r_fuel'] },
  { id: 's4_2', col: 9, row: 2, sym: '4.2', title: 'Silos & Châssis Spatiaux', desc: 'Structures légères en Acier + Polymères pour les plateformes orbitales.', prereqs: ['j3'], cost: { poly: 35, circuit: 35, steel: 50 }, unlocks: ['Recette Châssis Orbital'], unlockRecipes: ['r_frame'] },
  { id: 's4_3', col: 9, row: 3, sym: '4.3', title: 'Kits Thermiques Extrêmes', desc: 'Prépare vos usines aux ambiances Volcanique et Cryogénique.', prereqs: ['j3'], cost: { poly: 35, circuit: 30, si_ing: 30 }, unlocks: ['Survie Thermique'] },
  { id: 'j4',   col: 10, row: 2, gate: true, sym: 'J4', title: 'PORTE 4 : Carrefour Galactique', desc: 'Débloque la Carte de la Galaxie [M], le Mur MK2, le Canon Plasma (AoE), le Dôme Bouclier et les voyages interstellaires !', prereqs: ['s4_1', 's4_2', 's4_3'], cost: { fuel: 30, frame: 25, circuit: 45 }, unlocks: ['Carte de la Galaxie [M]', 'Mur MK2 · Canon Plasma · Bouclier', 'Transferts Interstellaires'], unlockBuildings: ['wall2', 'turret_plasma', 'shield_gen'] },

  // --- BRANCHE A : VOLCANIQUE (HAUT) ---
  { id: 's5a_1', col: 11, row: 0, route: 'volcanic', sym: '5A.1', title: 'Alliages Réfractaires', desc: 'Fusion haute température Titane (planète Volcanique) + Acier en Alliages Réfractaires.', prereqs: ['j4'], cost: { ti: 35, frame: 30, steel: 60 }, unlocks: ['Recette Alliage Réfractaire', 'Éléments Al, Ti, Li'], unlockRecipes: ['r_alloy'] },
  { id: 's5a_2', col: 11, row: 1, route: 'volcanic', sym: '5A.2', title: 'Géothermie & Refroidissement', desc: 'Débloque la Centrale Géothermique (8 MW de base, très puissante sur les planètes chaudes / Volcaniques, 0 carburant) et +25 % refroidissement.', prereqs: ['j4'], cost: { fuel: 35, h2cell: 40, circuit: 50 }, unlocks: ['Centrale Géothermique (8 MW)', 'Refroidissement +25%'], unlockBuildings: ['geothermal'], apply: ({ State }) => { State.coolMult += 0.25; } },
  { id: 'j5a',   col: 12, row: 0.5, route: 'volcanic', gate: true, sym: 'J5A', title: 'PORTE 5A : Volcanique I', desc: 'Débloque la Logistique MK3 très haut débit (Tapis 16/s, Sorter 8/s) et les Munitions à l\'Uranium.', prereqs: ['s5a_1', 's5a_2'], cost: { alloy: 45, frame: 40, fuel: 35 }, unlocks: ['Tapis MK3 (16/s)', 'Sorter MK3 (8/s)', 'Munitions Uranium · Branche 6A'], unlockBuildings: ['belt3', 'sorter3'], unlockRecipes: ['r_ammo_u'] },
  { id: 's6a_1', col: 13, row: 0, route: 'volcanic', sym: '6A.1', title: 'Blindage Thermique', desc: 'Composite réfractaire W/Cr pour résister aux températures extrêmes.', prereqs: ['j5a'], cost: { alloy: 55, poly: 55, c: 70 }, unlocks: ['Recette Blindage Thermique', 'Éléments W, Cr'], unlockRecipes: ['r_shield'] },
  { id: 's6a_2', col: 13, row: 1, route: 'volcanic', sym: '6A.2', title: 'Essaims Logistiques', desc: '+4 Drones de chantier et vitesse +25%.', prereqs: ['j5a'], cost: { alloy: 45, fuel: 50, circuit: 65 }, unlocks: ['+4 Drones', 'Vitesse Drones +25%'], apply: ({ State, Sim }) => { State.maxDrones += 4; State.droneSpeedMult += 0.25; Sim.spawnDrones(); } },
  { id: 'j6a',   col: 14, row: 0.5, route: 'volcanic', gate: true, sym: 'J6A', title: 'PORTE 6A : Volcanique II', desc: 'Maîtrise des Blindages Thermiques, Foreuses & Pompes MK3 et Fonderies MK3 (×3.5).', prereqs: ['s6a_1', 's6a_2'], cost: { shield: 45, alloy: 65, fuel: 50 }, unlocks: ['Foreuse & Pompe MK3', 'Fonderie MK3 (×3.5)', 'Clé Volcanique'], unlockBuildings: ['miner3', 'pump3', 'furnace3'] },

  // --- BRANCHE B : CRYOGÉNIQUE (BAS) ---
  { id: 's5b_1', col: 11, row: 3, route: 'cryo', sym: '5B.1', title: 'Liquéfaction Cryogénique', desc: 'Liquéfaction de H₂ et H₂O en Fluide Cryogénique ultra-froid.', prereqs: ['j4'], cost: { h2cell: 50, poly: 45, circuit: 55 }, unlocks: ['Recette Fluide Cryo', 'Éléments N, He'], unlockRecipes: ['r_cryo'] },
  { id: 's5b_2', col: 11, row: 4, route: 'cryo', sym: '5B.2', title: 'Halogènes F / Cl', desc: 'Chimie halogénée pour l\'enrichissement nucléaire.', prereqs: ['j4'], cost: { frame: 35, oil: 60, circuit: 55 }, unlocks: ['Éléments F, Cl'] },
  { id: 'j5b',   col: 12, row: 3.5, route: 'cryo', gate: true, sym: 'J5B', title: 'PORTE 5B : Cryogénique I', desc: 'Maîtrise de la cryochimie et du refroidissement profond.', prereqs: ['s5b_1', 's5b_2'], cost: { cryo: 45, frame: 40, circuit: 60 }, unlocks: ['Cryochimie Avancée', 'Branche 6B'] },
  { id: 's6b_1', col: 13, row: 3, route: 'cryo', sym: '6B.1', title: 'Réacteur Nucléaire & Uranium', desc: 'Débloque le Réacteur Nucléaire (26 MW à l\'Uranium ou Isotopes Lourds — forte chaleur, idéal sur mondes Cryo !) et +25 % puissance centrales.', prereqs: ['j5b'], cost: { u: 35, cryo: 50, frame: 40 }, unlocks: ['Réacteur Nucléaire (26 MW)', 'Puissance Gen +25%'], unlockBuildings: ['nuclear'], apply: ({ State }) => { State.powerGenMult += 0.25; } },
  { id: 's6b_2', col: 13, row: 4, route: 'cryo', sym: '6B.2', title: 'Supraconducteurs', desc: 'Bobines supraconductrices refroidies au Fluide Cryo.', prereqs: ['j5b'], cost: { cryo: 55, circuit: 70, cu_p: 85 }, unlocks: ['Recette Bobine Supra'], unlockRecipes: ['r_supra'] },
  { id: 'j6b',   col: 14, row: 3.5, route: 'cryo', gate: true, sym: 'J6B', title: 'PORTE 6B : Cryogénique II', desc: 'Maîtrise des Bobines Supraconductrices, Assembleurs MK3 et Usines Chimiques MK3 (×3.5).', prereqs: ['s6b_1', 's6b_2'], cost: { supra: 50, cryo: 65, circuit: 75 }, unlocks: ['Assembleur & Chimique MK3 (×3.5)', 'Clé Cryogénique'], unlockBuildings: ['assembler3', 'chemplant3'] },

  // --- CONVERGENCE J7 & J8 ---
  { id: 's7_1', col: 15, row: 1.5, sym: '7.1', title: 'Conteneur Magnétique', desc: 'Combine Blindage Volcanique (6A) et Bobines Cryogéniques (6B) en Assembleur.', prereqs: ['j6a', 'j6b'], cost: { shield: 60, supra: 60, frame: 55 }, unlocks: ['Recette Conteneur Magnétique'], unlockRecipes: ['r_magcon'] },
  { id: 's7_2', col: 15, row: 2.5, sym: '7.2', title: 'Accélérateurs d\'Isotopes', desc: 'Synthèse des Isotopes Lourds en combinant Uranium (planète Cryogénique), Alliages et Fluide Cryo.', prereqs: ['j6a', 'j6b'], cost: { u: 50, supra: 60, alloy: 70 }, unlocks: ['Recette Isotope Lourd', 'Élément Pu'], unlockRecipes: ['r_isotope'] },
  { id: 'j7',   col: 16, row: 2, gate: true, sym: 'J7', title: 'PORTE 7 : Seuil & Univers', desc: 'Débloque la Carte de l\'Univers [M], les systèmes du Seuil, les galaxies voisines et le scan procédural infini de nouvelles galaxies !', prereqs: ['s7_1', 's7_2'], cost: { magcon: 50, isotope: 50, shield: 60 }, unlocks: ['Carte de l\'Univers [M]', 'Galaxies Voisines & Scan Infini', 'Systèmes du Seuil'] },
  {
    id: 's7_3', col: 17, row: -1, optional: true, route: 'spatial', branch: 'Spatial', sym: '7.3',
    title: 'Hubs Interconnectés',
    desc: 'Synchronisation quantique de tous les Hubs planétaires : les ressources stockées sur n\'importe quelle planète comptent directement pour tes jalons, améliorations et colonisations sans rapatriement vers la planète mère !',
    prereqs: ['j7'], cost: { magcon: 40, supra: 45, isotope: 35, cargo_ship: 20 },
    unlocks: ['Stock Global Inter-Planètes (Hubs)'],
    apply: ({ State, UI }) => {
      State.interconnectedHubs = true;
      if (UI?.toast) UI.toast('Hubs Interconnectés actifs : tous tes Hubs planétaires partagent désormais leur stock pour les jalons !');
    }
  },
  { id: 's8_1', col: 17, row: 2, sym: '8.1', title: 'Confinement d\'Antimatière', desc: 'Stabilisation d\'Isotopes en Cellules d\'Antimatière dans des Conteneurs Magnétiques.', prereqs: ['j7'], cost: { magcon: 80, isotope: 70, supra: 80 }, unlocks: ['Recette Antimatière (p̄)'], unlockRecipes: ['r_antimatter'] },
  {
    id: 'j8', col: 18, row: 2, gate: true, sym: 'J8', title: 'PORTE 8 : Cœur de l\'Univers',
    desc: 'Extraction Quantique Zéro-Perte (0%) et activation du Portail vers le Cœur de l\'Univers.',
    prereqs: ['s8_1'], cost: { antimatter: 100, magcon: 120, shield: 100, supra: 100 },
    unlocks: ['Conservation Quantique 0%', 'Victoire : Cœur de l\'Univers'],
    apply: ({ State, UI }) => {
      State.depletionProb = 0;
      UI.toast('FÉLICITATIONS ! Portail vers le Cœur de l\'Univers activé (Conservation 0%).');
    }
  },

  // =========================================================================
  // BRANCHES SECONDAIRES OPTIONNELLES (100 % FACULTATIVES — POUR LE FUN !)
  // =========================================================================

  // --- OPTIONNEL 1 : OPTIQUE & LASERS (row: -2, col: 5..7) ---
  {
    id: 'opt_opt_1', col: 5, row: -2, optional: true, route: 'optique', branch: 'Optique', sym: 'OPT-1',
    title: 'Verre de Quartz',
    desc: 'Branche optionnelle : fusionne le Silicium en Verre de Quartz ultra-pur pour l\'optique industrielle.',
    prereqs: ['s2_1'], cost: { si: 30, cu_p: 20 },
    unlocks: ['Recette Verre de Quartz (Qz)'], unlockRecipes: ['r_quartz']
  },
  {
    id: 'opt_opt_2', col: 6, row: -2, optional: true, route: 'optique', branch: 'Optique', sym: 'OPT-2',
    title: 'Lentilles & Solaire Focalisé',
    desc: 'Assemble des Lentilles Optiques et concentre la lumière sur tes Panneaux Solaires (+50 % puissance solaire).',
    prereqs: ['opt_opt_1'], cost: { quartz: 25, cu_p: 25 },
    unlocks: ['Recette Lentille Optique (Len)', 'Panneaux Solaires +50 %'],
    unlockRecipes: ['r_lens'],
    apply: ({ State }) => { State.solarBonusMult = +(State.solarBonusMult + 0.5).toFixed(2); }
  },
  {
    id: 'opt_opt_3', col: 7, row: -2, optional: true, route: 'optique', branch: 'Optique', sym: 'OPT-3',
    title: 'Prismes Laser & Réseau Néon',
    desc: 'Câblage optique lumineux : +4 portée aux Pylônes, câbles néon cyan, +15 % vitesse Sorters et élément Néon.',
    prereqs: ['opt_opt_2', 's2_4'], cost: { lens: 20, h2cell: 15, circuit: 20 },
    unlocks: ['Prisme Laser (Las)', 'Pylônes +4 · Réseau Néon', 'Sorters +15 % · Élément Ne'],
    unlockRecipes: ['r_laser'],
    apply: ({ State }) => {
      State.pylonRangeBonus += 4;
      State.sorterSpeedMult = +(State.sorterSpeedMult + 0.15).toFixed(2);
      State.neonGrid = true;
    }
  },

  // --- OPTIONNEL 2 : CARBO-SYNTHÈSE & RENDEMENT (row: -1, col: 4, 7, 8, 9) ---
  {
    id: 'opt_carb_1', col: 4, row: -1, optional: true, route: 'carbo', branch: 'Carbo', sym: 'CRB-1',
    title: 'Cokéfaction Industrielle',
    desc: 'Compresse le Charbon en Coke Raffiné. Les Centrales à Charbon acceptent le Coke (brûle 2,5× plus longtemps !).',
    prereqs: ['s1_4'], cost: { c: 40, steel: 15 },
    unlocks: ['Recette Coke Raffiné (Cok)', 'Coke utilisable en Centrale (×2.5)'],
    unlockRecipes: ['r_coke']
  },
  {
    id: 'opt_carb_2', col: 7, row: -1, optional: true, route: 'carbo', branch: 'Carbo', sym: 'CRB-2',
    title: 'Feuilles de Graphène',
    desc: 'Synthèse de Graphène ultra-conducteur : réduit de 15 % la chaleur générée par toutes les machines.',
    prereqs: ['opt_carb_1', 's3_1'], cost: { coke: 30, poly: 20 },
    unlocks: ['Recette Graphène (Grph)', 'Chaleur machines -15 %'],
    unlockRecipes: ['r_graphene'],
    apply: ({ State }) => { State.heatGenMult = +(State.heatGenMult * 0.85).toFixed(3); }
  },
  {
    id: 'opt_carb_3', col: 8, row: -1, optional: true, route: 'carbo', branch: 'Carbo', sym: 'CRB-3',
    title: 'Diamants & Forets Diamantés',
    desc: 'Presse le Coke en Diamants Industriels : +35 % vitesse des Foreuses, cœur diamant et prestige dans le Hub !',
    prereqs: ['opt_carb_2'], cost: { graphene: 20, coke: 40, h2cell: 20 },
    unlocks: ['Diamant Industriel (Dia)', 'Foreuses +35 % · Élément Pt'],
    unlockRecipes: ['r_diamond'],
    apply: ({ State }) => {
      State.minerSpeedMult = +(State.minerSpeedMult + 0.35).toFixed(2);
      State.diamondDrills = true;
    }
  },

  // --- OPTIONNEL 3 : ROBOTIQUE & HYPER-DRONES (row: 6, col: 5, 6, 8) ---
  {
    id: 'opt_bot_1', col: 5, row: 6, optional: true, route: 'robotique', branch: 'Robotique', sym: 'BOT-1',
    title: 'Moteurs & Mini-Essaim',
    desc: 'Fabrique des Moteurs Électriques et déploie +4 Drones de chantier supplémentaires.',
    prereqs: ['s2_2'], cost: { gear: 30, cu_p: 25, steel: 20 },
    unlocks: ['Recette Moteur Électrique (Mot)', '+4 Drones de chantier'],
    unlockRecipes: ['r_motor'],
    apply: ({ State, Sim }) => {
      State.maxDrones += 4;
      Sim.spawnDrones();
    }
  },
  {
    id: 'opt_bot_2', col: 6, row: 6, optional: true, route: 'robotique', branch: 'Robotique', sym: 'BOT-2',
    title: 'Batteries Lithium & Turbo',
    desc: 'Cellules haute densité pour drones : +40 % vitesse de vol, traînée lumineuse cyan et élément Lithium (Li).',
    prereqs: ['opt_bot_1', 's2_4'], cost: { motor: 20, h2cell: 20, circuit: 20 },
    unlocks: ['Batterie Lithium (Bat)', 'Drones +40 % + Turbo · Élément Li'],
    unlockRecipes: ['r_battery'],
    apply: ({ State }) => {
      State.droneSpeedMult = +(State.droneSpeedMult + 0.4).toFixed(2);
      State.turboDrones = true;
    }
  },
  {
    id: 'opt_bot_3', col: 8, row: 6, optional: true, route: 'robotique', branch: 'Robotique', sym: 'BOT-3',
    title: 'Cœurs IA & Essaim Autonome',
    desc: 'Coordination neuronale de toute la logistique : +4 Drones supplémentaires et +15 % vitesse globale des Tapis.',
    prereqs: ['opt_bot_2', 's3_1'], cost: { battery: 25, poly: 25, circuit: 30 },
    unlocks: ['Recette Cœur IA (IA)', '+4 Drones · Tapis +15 %'],
    unlockRecipes: ['r_aicore'],
    apply: ({ State, Sim }) => {
      State.maxDrones += 4;
      State.beltSpeedMult = +(State.beltSpeedMult + 0.15).toFixed(2);
      Sim.spawnDrones();
    }
  },

  // --- OPTIONNEL 4 : CHIMIE EXOTIQUE & SURCHARGE (row: -2, col: 9..11) ---
  {
    id: 'opt_oc_1', col: 9, row: -2, optional: true, route: 'surcharge', branch: 'Surcharge', sym: 'OVC-1',
    title: 'Lubrifiants Synthétiques',
    desc: 'Huiles raffinées réduisant les frottements mécaniques : +10 % vitesse sur les Tapis et Sorters.',
    prereqs: ['s3_1'], cost: { oil: 35, h2o: 30, poly: 15 },
    unlocks: ['Recette Lubrifiant (Lub)', 'Tapis & Sorters +10 %'],
    unlockRecipes: ['r_lube'],
    apply: ({ State }) => {
      State.beltSpeedMult = +(State.beltSpeedMult + 0.10).toFixed(2);
      State.sorterSpeedMult = +(State.sorterSpeedMult + 0.10).toFixed(2);
    }
  },
  {
    id: 'opt_oc_2', col: 10, row: -2, optional: true, route: 'surcharge', branch: 'Surcharge', sym: 'OVC-2',
    title: 'Catalyseurs & Fonte +50 %',
    desc: 'Chimie acide à haut rendement : débloque la Fonte Catalysée (2 minerais → 3 plaques !) et l\'élément Soufre.',
    prereqs: ['opt_oc_1'], cost: { lube: 25, c: 30, si_ing: 25 },
    unlocks: ['Catalyseur Acide (Cat)', 'Fonte Catalysée Fe/Cu (+50 %)'],
    unlockRecipes: ['r_catalyst', 'r_fe_cat', 'r_cu_cat']
  },
  {
    id: 'opt_oc_3', col: 11, row: -2, optional: true, route: 'surcharge', branch: 'Surcharge', sym: 'OVC-3',
    title: 'Modules Overclock (Surrégime)',
    desc: 'Pousse Fonderies et Assembleurs en surrégime : +30 % vitesse de production, mais +25 % de chaleur émise !',
    prereqs: ['opt_oc_2'], cost: { catalyst: 25, lube: 25, circuit: 35 },
    unlocks: ['Module Overclock (OC)', 'Fonderies/Assembleurs +30 % (+25 % chaleur)'],
    unlockRecipes: ['r_overclock'],
    apply: ({ State }) => {
      State.crafterSpeedMult = +(State.crafterSpeedMult + 0.30).toFixed(2);
      State.heatGenMult = +(State.heatGenMult * 1.25).toFixed(3);
    }
  },

  // --- OPTIONNEL 5 : RECYCLAGE, ÉCOLOGIE & BIO (row: 5, col: 5..8) ---
  {
    id: 'opt_eco_1', col: 5, row: 5, optional: true, route: 'ecologie', branch: 'Écologie', sym: 'ECO-1',
    title: 'Filtration & Conservation',
    desc: 'Filtres à carbone réduisant le gaspillage minier : baisse le risque d\'épuisement des gisements de -10 %.',
    prereqs: ['s2_3'], cost: { c: 30, fe_p: 30, h2o: 25 },
    unlocks: ['Recette Filtre Carbone (Fil)', 'Épuisement gisements -10 %'],
    unlockRecipes: ['r_filter'],
    apply: ({ State }) => {
      if (State.depletionProb > 0) {
        State.depletionProb = Math.max(0.05, +(State.depletionProb - 0.10).toFixed(2));
      }
    }
  },
  {
    id: 'opt_eco_2', col: 6, row: 5, optional: true, route: 'ecologie', branch: 'Écologie', sym: 'ECO-2',
    title: 'Échangeurs Thermiques',
    desc: 'Dissipation thermique haute efficacité : +50 % puissance et +1 case de rayon pour tous les Radiateurs.',
    prereqs: ['opt_eco_1'], cost: { filter: 20, cu_p: 35, steel: 25 },
    unlocks: ['Échangeur Thermique (Ech)', 'Radiateurs +50 % · Rayon +1'],
    unlockRecipes: ['r_exchanger'],
    apply: ({ State }) => {
      State.coolMult = +(State.coolMult + 0.5).toFixed(2);
      State.radiatorRangeBonus += 1;
    }
  },
  {
    id: 'opt_eco_3', col: 7, row: 5, optional: true, route: 'ecologie', branch: 'Écologie', sym: 'ECO-3',
    title: 'Condensateurs Atmosphériques',
    desc: 'Capture l\'humidité ambiante : débloque la Synthèse d\'Eau Atmosphérique (1 Filtre → 4 H₂O n\'importe où !).',
    prereqs: ['opt_eco_2', 'j2'], cost: { exchanger: 20, filter: 25, circuit: 25 },
    unlocks: ['Condensateur Atmosph. (Atm)', 'Recette Eau Atmosphérique (4 H₂O)'],
    unlockRecipes: ['r_condenser', 'r_h2o_atm']
  },

  // --- OPTIONNEL 6 : SPATIAL, DYSON & COSMOS ---
  {
    id: 's_gas_1', col: 7, row: 0, optional: true, route: 'spatial', branch: 'Spatial', sym: 'GAZ-1',
    title: 'Collecteurs Orbitaux (Gazeuses)',
    desc: 'Déploie des Collecteurs Orbitaux autour de n\'importe quelle Géante Gazeuse (H₂ ou Cryo) depuis la Carte Spatiale [M] !',
    prereqs: ['j2'], cost: { steel: 35, circuit: 25, h2cell: 20 },
    unlocks: ['Collecteurs sur Géantes Gazeuses', 'Récolte H₂ / Cryo en orbite']
  },
  {
    id: 's_dyson_1', col: 11, row: -1, optional: true, route: 'spatial', branch: 'Spatial', sym: 'DYS-1',
    title: 'Voiles Solaires & Essaim de Dyson',
    desc: 'Lance des anneaux de voiles solaires autour de ton étoile natale depuis la Carte Spatiale [M], puis pose des Récepteurs Dyson (cat. 3) sur tes planètes pour capter cette énergie !',
    prereqs: ['s4_2'], cost: { frame: 20, circuit: 35, si_ing: 35 },
    unlocks: ['Essaim de Dyson (+6 MW / anneau)', 'Récepteur Dyson (jusqu\'à 14 MW)'],
    unlockBuildings: ['dyson_receiver']
  },
  {
    id: 's_dyson_2', col: 15, row: -1, optional: true, route: 'spatial', branch: 'Spatial', sym: 'DYS-2',
    title: 'Couronne de Dyson Galactique',
    desc: 'Double le rendement de tous les Essaims de Dyson (×2 MW) et étend la construction stellaire à toutes les étoiles de l\'Univers !',
    prereqs: ['s_dyson_1', 'j6a'], cost: { shield: 25, frame: 30, alloy: 35 },
    unlocks: ['Puissance Dyson ×2', 'Essaims sur toutes les étoiles'],
    apply: ({ State }) => { State.dysonPowerMult = +(State.dysonPowerMult * 2).toFixed(2); }
  },
  {
    id: 'opt_sci_1', col: 13, row: -2, optional: true, route: 'cosmos', branch: 'Cosmos', sym: 'COS-1',
    title: 'Sondes Spatiales',
    desc: 'Assemble des Sondes d\'exploration pour le plaisir de la collection et active le compteur Prestige dans le Hub.',
    prereqs: ['j4'], cost: { frame: 20, fuel: 20, circuit: 30 },
    unlocks: ['Recette Sonde Spatiale (Snd)', 'Compteur Prestige dans le Hub'],
    unlockRecipes: ['r_probe']
  },
  {
    id: 'opt_sci_2', col: 15, row: -2, optional: true, route: 'cosmos', branch: 'Cosmos', sym: 'COS-2',
    title: 'Télescopes Orbitaux',
    desc: 'Cartographie les spectres stellaires lointains et révèle 4 éléments rares du Tableau Périodique (Ag, Au, Kr, Xe).',
    prereqs: ['opt_sci_1'], cost: { probe: 20, frame: 25, si_ing: 35 },
    unlocks: ['Recette Télescope Orbital (Tel)', 'Éléments rares Ag, Au, Kr, Xe'],
    unlockRecipes: ['r_telescope']
  },
  {
    id: 'opt_sci_3', col: 19, row: 2, optional: true, route: 'cosmos', branch: 'Cosmos', sym: 'COS-∞',
    title: 'Singularités de Poche',
    desc: 'Défi ultime post-Antimatière : synthétise des Singularités de Poche, révèle Ω et Pt, et booste toutes les machines (+25 %) !',
    prereqs: ['j8', 'opt_sci_2'], cost: { antimatter: 15, telescope: 15, magcon: 20 },
    unlocks: ['Singularité de Poche (Ω)', 'Élément Ω · Toutes machines +25 %'],
    unlockRecipes: ['r_singularity'],
    apply: ({ State, UI }) => {
      State.crafterSpeedMult = +(State.crafterSpeedMult + 0.25).toFixed(2);
      State.minerSpeedMult = +(State.minerSpeedMult + 0.25).toFixed(2);
      State.beltSpeedMult = +(State.beltSpeedMult + 0.25).toFixed(2);
      UI.toast('SINGULARITÉ MAÎTRISÉE ! Bonus cosmique +25 % sur toute l\'usine.');
    }
  },

  // --- OPTIONNEL 7 : BIO-SYNTHÈSE, EFFICACITÉ & INDUSTRIE QUANTIQUE MK4 ---
  {
    id: 's_bio', col: 8, row: 5, optional: true, route: 'ecologie', branch: 'Écologie', sym: 'BIO',
    title: 'Bio-Synthèse & Carburant Vert',
    desc: 'Transforme la Bio-Masse des planètes tempérées en Bio-Polymère (alternatif au pétrole), Bio-Carburant (Centrales & Cargos) et Gel Cryo-Organique.',
    prereqs: ['s2_4'], cost: { bio: 30, h2o: 25, circuit: 15 },
    unlocks: ['Bio-Polymère & Polymère Bio', 'Bio-Carburant (12s)', 'Gel Cryo-Organique'],
    unlockRecipes: ['r_biopoly', 'r_poly_bio', 'r_biofuel', 'r_biocryo']
  },
  {
    id: 's_alt_eff', col: 9, row: -1, optional: true, route: 'carbo', branch: 'Carbo', sym: 'EFF+',
    title: 'Recettes Haute Efficacité',
    desc: 'Procédés industriels avancés : Acier au Coke (×2), Circuit au Graphène (sans Silicium), Châssis en Alliage (×2) et Craquage Hydrogène (×3).',
    prereqs: ['j3'], cost: { steel: 40, poly: 30, circuit: 30 },
    unlocks: ['Acier au Coke (×2)', 'Circuit au Graphène (×2)', 'Châssis Alliage (×2) · Craquage H₂ (×3)'],
    unlockRecipes: ['r_steel_coke', 'r_circuit_graph', 'r_frame_ti', 'r_h2_crack']
  },
  {
    id: 's_exotic', col: 15, row: 5, optional: true, route: 'cosmos', branch: 'Quantique', sym: 'EXO',
    title: 'Minerais Exotiques & Modules MK2',
    desc: 'Exploite les Cristaux de Plasma, d\'Éther et le Neutronium pour fabriquer Noyaux de Fusion, Processeurs Quantiques, Matrices Stellaires et Modules MK2 (+75% Vit / +35% Prod / -50% Éco).',
    prereqs: ['j6a', 'j6b'], cost: { alloy: 40, supra: 30, frame: 30 },
    unlocks: ['Cellule Plasma & Noyau de Fusion', 'Fibre Photonique & Proc. Quantique', 'Neutronium & Modules MK2'],
    unlockRecipes: ['r_plasma_cell', 'r_fusion_core', 'r_photonic_fiber', 'r_quantum_proc', 'r_neutronium_ing', 'r_stellar_matrix', 'r_mod_speed2', 'r_mod_prod2', 'r_mod_eco2']
  },
  {
    id: 's_mk4', col: 17, row: 5, optional: true, route: 'cosmos', branch: 'Quantique', sym: 'MK4',
    title: 'Industrie Quantique MK4',
    desc: 'Débloque les machines ultimes MK4 (vitesse ×5.5–×6.0 et 4 emplacements de Modules !) : Foreuse, Pompe, Fonderie, Assembleur et Usine Chimique MK4.',
    prereqs: ['s_exotic'], cost: { quantum_proc: 15, neutronium_ing: 20, fusion_core: 10 },
    unlocks: ['Foreuse & Pompe MK4 (4 Modules)', 'Fonderie, Assembleur & Chimique MK4'],
    unlockBuildings: ['miner4', 'pump4', 'furnace4', 'assembler4', 'chemplant4']
  }
];

export function applyTechNode(tech, ctx) {
  const { BUILDINGS, RECIPES } = ctx;
  if (tech.unlockBuildings) {
    for (const id of tech.unlockBuildings) {
      if (BUILDINGS[id]) BUILDINGS[id].unlocked = true;
    }
  }
  if (tech.unlockRecipes) {
    for (const id of tech.unlockRecipes) {
      if (RECIPES[id]) RECIPES[id].unlocked = true;
    }
  }
  if (tech.apply) tech.apply(ctx);
}

export function syncUnlocksFromTech(unlockedTech, BUILDINGS, RECIPES) {
  for (const tech of TECH_TREE) {
    if (!unlockedTech[tech.id]) continue;
    if (tech.unlockBuildings) {
      for (const id of tech.unlockBuildings) {
        if (BUILDINGS[id]) BUILDINGS[id].unlocked = true;
      }
    }
    if (tech.unlockRecipes) {
      for (const id of tech.unlockRecipes) {
        if (RECIPES[id]) RECIPES[id].unlocked = true;
      }
    }
  }
}
