export const ITEMS = {
  // Raw extractable resources
  fe:         { id: 'fe',         sym: 'Fer',     name: 'Minerai de Fer',         color: '#9aa5b1', hi: '#d4dce3', raw: true },
  cu:         { id: 'cu',         sym: 'Cuivre',  name: 'Minerai de Cuivre',      color: '#b87a5e', hi: '#deb099', raw: true },
  c:          { id: 'c',          sym: 'Charb.',  name: 'Charbon',                color: '#4c4e54', hi: '#7c808a', raw: true },
  si:         { id: 'si',         sym: 'Silic.',  name: 'Minerai de Silicium',    color: '#cdc7b8', hi: '#f0ece1', raw: true },
  h2o:        { id: 'h2o',        sym: 'Eau',     name: 'Eau',                    color: '#4ea1c9', hi: '#a8e2ff', raw: true, liquid: true },
  oil:        { id: 'oil',        sym: 'Pétr.',   name: 'Pétrole Brut',           color: '#3a383c', hi: '#66636b', raw: true, liquid: true },
  ti:             { id: 'ti',             sym: 'Titane',  name: 'Minerai de Titane',      color: '#a8b8c9', hi: '#e3f0ff', raw: true },
  u:              { id: 'u',              sym: 'Uran.',   name: 'Minerai d\'Uranium',     color: '#6ec462', hi: '#c2f7b2', raw: true },
  bio:            { id: 'bio',            sym: 'Bio',     name: 'Bio-Masse',              color: '#52b768', hi: '#9ef2ae', raw: true },
  plasma_ore:     { id: 'plasma_ore',     sym: 'Plasma',  name: 'Cristal de Plasma',      color: '#f05a7e', hi: '#ffb0c6', raw: true },
  ether_ore:      { id: 'ether_ore',      sym: 'Éther',   name: 'Cristal d\'Éther',       color: '#6ee7ff', hi: '#d6f8ff', raw: true },
  neutronium_ore: { id: 'neutronium_ore', sym: 'Neutr.',  name: 'Minerai de Neutronium',  color: '#e8b84b', hi: '#fff2b3', raw: true },

  // Era 1 — Métallurgie
  fe_p:       { id: 'fe_p',       sym: 'Pl.Fer',  name: 'Plaque de Fer',          color: '#bcc4cc', hi: '#eef2f5' },
  cu_p:       { id: 'cu_p',       sym: 'Pl.Cu',   name: 'Plaque de Cuivre',       color: '#c98a6b', hi: '#ebbfa9' },
  gear:       { id: 'gear',       sym: 'Engr.',   name: 'Engrenage',              color: '#9da1a8', hi: '#d9dce0' },
  ammo:         { id: 'ammo',         sym: 'Mun.',    name: 'Munitions',              color: '#e0a34a', hi: '#ffe0a3' },
  ammo_ap:      { id: 'ammo_ap',      sym: 'Mun.P',   name: 'Munitions Perforantes',  color: '#ff8a3d', hi: '#ffd4b0' },
  ammo_u:       { id: 'ammo_u',       sym: 'Mun.U',   name: 'Munitions Uranium',      color: '#78f065', hi: '#d4ffc7' },
  hostile_core: { id: 'hostile_core', sym: 'Noy.H',   name: 'Noyau Hostile',          color: '#ff4769', hi: '#ffb3c2' },
  steel:      { id: 'steel',      sym: 'Acier',   name: 'Acier (Fe+C)',           color: '#737982', hi: '#adb4bd' },

  // Era 2 — Silicium & Hydro
  si_ing:     { id: 'si_ing',     sym: 'Ling.Si', name: 'Lingot de Silicium',     color: '#d9d4c7', hi: '#faf7f0' },
  circuit:    { id: 'circuit',    sym: 'Circuit', name: 'Circuit Silicium',       color: '#6ca37b', hi: '#a9d6b5' },
  h2cell:     { id: 'h2cell',     sym: 'H₂',      name: 'Cellule Hydrogène',      color: '#7ab3cc', hi: '#bae0f2' },
  cargo_ship: { id: 'cargo_ship', sym: 'Cargo',   name: 'Cargo Orbital',          color: '#7ea8cc', hi: '#c9e4ff' },
  mod_speed:  { id: 'mod_speed',  sym: 'M.Vit',   name: 'Module Vitesse',         color: '#5ec9f2', hi: '#b8ecff' },
  mod_prod:   { id: 'mod_prod',   sym: 'M.Prod',  name: 'Module Productivité',    color: '#e6b355', hi: '#ffe3a8' },
  mod_eco:    { id: 'mod_eco',    sym: 'M.Éco',   name: 'Module Éco-Thermique',   color: '#6be09a', hi: '#c2fad7' },
  mod_speed2: { id: 'mod_speed2', sym: 'M.Vit2',  name: 'Module Vitesse MK2',     color: '#38d9ff', hi: '#c7f4ff' },
  mod_prod2:  { id: 'mod_prod2',  sym: 'M.Prd2',  name: 'Module Prod. MK2',       color: '#ffbf47', hi: '#ffebb8' },
  mod_eco2:   { id: 'mod_eco2',   sym: 'M.Éco2',  name: 'Module Éco MK2',         color: '#47f08e', hi: '#c9ffe0' },

  // Era 3 — Pétrochimie & Spatial
  poly:       { id: 'poly',       sym: 'Polym.',  name: 'Polymère',               color: '#b8b2c4', hi: '#e3deed' },
  fuel:       { id: 'fuel',       sym: 'Carbur.', name: 'Carburant Chimique',     color: '#d98a4e', hi: '#f7bc8d' },
  frame:      { id: 'frame',      sym: 'Châssis', name: 'Châssis Orbital',        color: '#8c96a6', hi: '#c5cfde' },

  // Era 4A — Branche Volcanique
  alloy:      { id: 'alloy',      sym: 'Alliage', name: 'Alliage Réfractaire',    color: '#c96f53', hi: '#f0a68e' },
  shield:     { id: 'shield',     sym: 'Blind.',  name: 'Blindage Thermique',     color: '#b55645', hi: '#e89080' },

  // Era 4B — Branche Cryogénique
  cryo:       { id: 'cryo',       sym: 'Cryo',    name: 'Fluide Cryogénique',     color: '#64a8c9', hi: '#a8dcf5' },
  supra:      { id: 'supra',      sym: 'Supra',   name: 'Bobine Supraconductrice',color: '#5c8fd6', hi: '#9ec4fa' },

  // Era 5 — Convergence & Cœur de l'Univers
  magcon:     { id: 'magcon',     sym: 'Magn.',   name: 'Conteneur Magnétique',   color: '#d4a24c', hi: '#f2cf8d' },
  isotope:    { id: 'isotope',    sym: 'Isotope', name: 'Isotope Lourd',          color: '#88b865', hi: '#c2e8a7' },
  antimatter: { id: 'antimatter', sym: 'Antim.',  name: 'Cellule d\'Antimatière', color: '#c46ec9', hi: '#f0aef5' },

  // Branches Optionnelles — 1. Optique & Lasers
  quartz:     { id: 'quartz',     sym: 'Quartz',  name: 'Verre de Quartz',        color: '#9ec4d6', hi: '#def4ff' },
  lens:       { id: 'lens',       sym: 'Lent.',   name: 'Lentille Optique',       color: '#6bb8e0', hi: '#bfe9ff' },
  laser:      { id: 'laser',      sym: 'Laser',   name: 'Prisme Laser',           color: '#de5b96', hi: '#ffadd2' },

  // Branches Optionnelles — 2. Carbo-Synthèse & Diamant
  coke:       { id: 'coke',       sym: 'Coke',    name: 'Coke Raffiné',           color: '#635750', hi: '#9e8f86' },
  graphene:   { id: 'graphene',   sym: 'Graph.',  name: 'Feuille de Graphène',    color: '#4f687a', hi: '#90b3cc' },
  diamond:    { id: 'diamond',    sym: 'Diamant', name: 'Diamant Industriel',     color: '#7cdbf0', hi: '#d6f9ff' },

  // Branches Optionnelles — 3. Robotique & Hyper-Drones
  motor:      { id: 'motor',      sym: 'Moteur',  name: 'Moteur Électrique',      color: '#c98e4b', hi: '#f5c78e' },
  battery:    { id: 'battery',    sym: 'Batt.',   name: 'Batterie Lithium',       color: '#66bf85', hi: '#b0f0c6' },
  aicore:     { id: 'aicore',     sym: 'Cœur IA', name: 'Cœur IA',                color: '#5ec9b0', hi: '#b3f5e5' },

  // Branches Optionnelles — 4. Chimie Exotique & Surcharge
  lube:       { id: 'lube',       sym: 'Lubr.',   name: 'Lubrifiant Synthétique', color: '#86a847', hi: '#c2e384' },
  catalyst:   { id: 'catalyst',   sym: 'Catal.',  name: 'Catalyseur Acide',       color: '#c4c74a', hi: '#f2f59a' },
  overclock:  { id: 'overclock',  sym: 'Overcl.', name: 'Module Overclock',       color: '#de6647', hi: '#ffaf99' },

  // Branches Optionnelles — 5. Recyclage & Écologie
  filter:     { id: 'filter',     sym: 'Filtre',  name: 'Filtre à Carbone',       color: '#678c7e', hi: '#a3c9bb' },
  exchanger:  { id: 'exchanger',  sym: 'Éch.Th.', name: 'Échangeur Thermique',    color: '#58a69c', hi: '#9be0d7' },
  condenser:  { id: 'condenser',  sym: 'Cond.',   name: 'Condensateur Atmosph.',  color: '#72b5d1', hi: '#bae4f5' },

  // Branches Optionnelles — 6. Curiosités Scientifiques & Cosmos
  probe:      { id: 'probe',      sym: 'Sonde',   name: 'Sonde Spatiale',         color: '#d4b157', hi: '#fae19b' },
  telescope:  { id: 'telescope',  sym: 'Télés.',  name: 'Télescope Orbital',      color: '#8a7ad6', hi: '#c9c0fa' },
  singularity:{ id: 'singularity',sym: 'Singul.', name: 'Singularité de Poche',   color: '#9c59e0', hi: '#dfb5ff' },

  // Bio-Synthèse (Planètes tempérées / océaniques)
  biopoly:        { id: 'biopoly',        sym: 'BioPol',  name: 'Bio-Polymère',           color: '#74cc82', hi: '#c2f7cb' },
  biofuel:        { id: 'biofuel',        sym: 'BioCrb',  name: 'Bio-Carburant',          color: '#a3d959', hi: '#dcfaaf' },
  biocryo:        { id: 'biocryo',        sym: 'GelCry',  name: 'Gel Cryo-Organique',     color: '#58d6b8', hi: '#b8f7e8' },

  // Chaînes Exotiques (Biomes lointains & Galaxies 2+)
  plasma_cell:    { id: 'plasma_cell',    sym: 'C.Plas',  name: 'Cellule Plasma',         color: '#ff6b8b', hi: '#ffc2d0' },
  fusion_core:    { id: 'fusion_core',    sym: 'Fusion',  name: 'Noyau de Fusion',        color: '#ff9c47', hi: '#ffd4ab' },
  photonic_fiber: { id: 'photonic_fiber', sym: 'F.Phot',  name: 'Fibre Photonique',       color: '#66d9ff', hi: '#ccf2ff' },
  quantum_proc:   { id: 'quantum_proc',   sym: 'P.Quan',  name: 'Processeur Quantique',   color: '#9f7cff', hi: '#dccfff' },
  neutronium_ing: { id: 'neutronium_ing', sym: 'L.Neut',  name: 'Lingot de Neutronium',   color: '#f2c95c', hi: '#fff0bd' },
  stellar_matrix: { id: 'stellar_matrix', sym: 'Matr.S',  name: 'Matrice Stellaire',      color: '#ffe07d', hi: '#fff6d6' }
};

export const isLiquidResource = id => Boolean(ITEMS[id]?.liquid);
