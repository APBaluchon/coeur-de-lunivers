export const RECIPES = {
  // Era 1 — Métallurgie
  r_fe:         { id: 'r_fe',         machine: 'furnace',   name: 'Plaque de Fer',           in: { fe: 1 },                            out: { fe_p: 1 },       time: 1.8, unlocked: true,  handcraft: true },
  r_cu:         { id: 'r_cu',         machine: 'furnace',   name: 'Plaque de Cuivre',        in: { cu: 1 },                            out: { cu_p: 1 },       time: 1.8, unlocked: true,  handcraft: true },
  r_gear:       { id: 'r_gear',       machine: 'assembler', name: 'Engrenage',               in: { fe_p: 2 },                          out: { gear: 1 },       time: 1.5, unlocked: false, handcraft: true },
  r_ammo:       { id: 'r_ammo',       machine: 'assembler', name: 'Munitions',               in: { fe_p: 2, cu_p: 1 },                 out: { ammo: 2 },       time: 1.6, unlocked: false, handcraft: true },
  r_ammo_ap:    { id: 'r_ammo_ap',    machine: 'assembler', name: 'Munitions Perforantes',   in: { ammo: 2, steel: 1 },                out: { ammo_ap: 2 },    time: 2.0, unlocked: false, handcraft: false },
  r_ammo_u:     { id: 'r_ammo_u',     machine: 'assembler', name: 'Munitions Uranium',       in: { ammo_ap: 2, u: 1 },                 out: { ammo_u: 2 },     time: 2.4, unlocked: false, handcraft: false },
  r_steel:      { id: 'r_steel',      machine: 'furnace',   name: 'Acier (Fe + C)',          in: { fe: 2, c: 1 },                      out: { steel: 1 },      time: 2.0, unlocked: false, handcraft: true },

  // Era 2 — Silicium & Hydro
  r_si:         { id: 'r_si',         machine: 'furnace',   name: 'Lingot de Silicium',      in: { si: 2 },                            out: { si_ing: 1 },     time: 2.4, unlocked: false, handcraft: true },
  r_circuit:    { id: 'r_circuit',    machine: 'assembler', name: 'Circuit Silicium',        in: { si_ing: 1, cu_p: 2 },               out: { circuit: 1 },    time: 2.2, unlocked: false, handcraft: false },
  r_h2cell:     { id: 'r_h2cell',     machine: 'chemplant', name: 'Cellule Hydrogène',       in: { h2o: 2, steel: 1 },                 out: { h2cell: 1 },     time: 2.4, unlocked: false, handcraft: false },
  r_cargo_ship: { id: 'r_cargo_ship', machine: 'assembler', name: 'Cargo Orbital',           in: { steel: 3, circuit: 2, gear: 2 },    out: { cargo_ship: 1 }, time: 3.2, unlocked: false, handcraft: false },
  r_mod_speed:  { id: 'r_mod_speed',  machine: 'assembler', name: 'Module Vitesse',          in: { circuit: 2, gear: 2, steel: 1 },    out: { mod_speed: 1 },  time: 2.6, unlocked: false, handcraft: true },
  r_mod_prod:   { id: 'r_mod_prod',   machine: 'assembler', name: 'Module Productivité',     in: { circuit: 2, si_ing: 2, steel: 1 },  out: { mod_prod: 1 },   time: 2.8, unlocked: false, handcraft: true },
  r_mod_eco:    { id: 'r_mod_eco',    machine: 'assembler', name: 'Module Éco-Thermique',    in: { circuit: 2, cu_p: 2, steel: 1 },    out: { mod_eco: 1 },    time: 2.4, unlocked: false, handcraft: true },

  // Era 3 — Pétrochimie & Spatial
  r_poly:       { id: 'r_poly',       machine: 'chemplant', name: 'Polymère',                in: { oil: 2, c: 1 },                     out: { poly: 1 },       time: 2.4, unlocked: false, handcraft: false },
  r_fuel:       { id: 'r_fuel',       machine: 'chemplant', name: 'Carburant Chimique',      in: { oil: 2, h2cell: 1 },                out: { fuel: 1 },       time: 2.6, unlocked: false, handcraft: false },
  r_frame:      { id: 'r_frame',      machine: 'assembler', name: 'Châssis Orbital',         in: { steel: 2, poly: 1, gear: 2 },       out: { frame: 1 },      time: 3.0, unlocked: false, handcraft: false },

  // Era 4A — Branche Volcanique (Titane de Vulcanis)
  r_alloy:      { id: 'r_alloy',      machine: 'furnace',   name: 'Alliage Réfractaire',     in: { ti: 2, steel: 2 },                      out: { alloy: 1 },       time: 3.0, unlocked: false, handcraft: false },
  r_shield:     { id: 'r_shield',     machine: 'assembler', name: 'Blindage Thermique',      in: { alloy: 2, frame: 1, poly: 1 },          out: { shield: 1 },      time: 3.4, unlocked: false, handcraft: false },

  // Era 4B — Branche Cryogénique
  r_cryo:       { id: 'r_cryo',       machine: 'chemplant', name: 'Fluide Cryogénique',      in: { h2cell: 2, h2o: 2 },                    out: { cryo: 1 },        time: 2.8, unlocked: false, handcraft: false },
  r_supra:      { id: 'r_supra',      machine: 'assembler', name: 'Bobine Supraconductrice', in: { cryo: 2, circuit: 2, cu_p: 2 },         out: { supra: 1 },       time: 3.4, unlocked: false, handcraft: false },

  // Era 5 — Convergence & Cœur de l'Univers (Uranium de Glacies)
  r_magcon:     { id: 'r_magcon',     machine: 'assembler', name: 'Conteneur Magnétique',    in: { shield: 1, supra: 1, frame: 1 },        out: { magcon: 1 },      time: 3.8, unlocked: false, handcraft: false },
  r_isotope:    { id: 'r_isotope',    machine: 'chemplant', name: 'Isotope Lourd',           in: { u: 2, cryo: 2, alloy: 1 },              out: { isotope: 1 },     time: 3.8, unlocked: false, handcraft: false },
  r_antimatter: { id: 'r_antimatter', machine: 'assembler', name: 'Cellule d\'Antimatière',  in: { magcon: 1, isotope: 2, supra: 1 },      out: { antimatter: 1 },  time: 4.5, unlocked: false, handcraft: false },

  // Optionnel 1 — Optique & Lasers
  r_quartz:     { id: 'r_quartz',     machine: 'furnace',   name: 'Verre de Quartz',         in: { si: 2 },                                out: { quartz: 1 },      time: 2.2, unlocked: false, handcraft: false },
  r_lens:       { id: 'r_lens',       machine: 'assembler', name: 'Lentille Optique',        in: { quartz: 2, cu_p: 1 },                   out: { lens: 1 },        time: 2.4, unlocked: false, handcraft: false },
  r_laser:      { id: 'r_laser',      machine: 'assembler', name: 'Prisme Laser',            in: { lens: 1, circuit: 1, h2cell: 1 },       out: { laser: 1 },       time: 3.0, unlocked: false, handcraft: false },

  // Optionnel 2 — Carbo-Synthèse & Diamant
  r_coke:       { id: 'r_coke',       machine: 'furnace',   name: 'Coke Raffiné',            in: { c: 3 },                                 out: { coke: 1 },        time: 2.4, unlocked: false, handcraft: false },
  r_graphene:   { id: 'r_graphene',   machine: 'chemplant', name: 'Feuille de Graphène',     in: { coke: 2, poly: 1 },                     out: { graphene: 1 },    time: 2.8, unlocked: false, handcraft: false },
  r_diamond:    { id: 'r_diamond',    machine: 'furnace',   name: 'Diamant Industriel',      in: { coke: 6, h2cell: 1 },                   out: { diamond: 1 },     time: 3.8, unlocked: false, handcraft: false },

  // Optionnel 3 — Robotique & Hyper-Drones
  r_motor:      { id: 'r_motor',      machine: 'assembler', name: 'Moteur Électrique',       in: { gear: 2, cu_p: 2, steel: 1 },           out: { motor: 1 },       time: 2.4, unlocked: false, handcraft: false },
  r_battery:    { id: 'r_battery',    machine: 'assembler', name: 'Batterie Lithium',        in: { h2cell: 1, circuit: 1, cu_p: 1 },       out: { battery: 1 },     time: 2.6, unlocked: false, handcraft: false },
  r_aicore:     { id: 'r_aicore',     machine: 'assembler', name: 'Cœur IA',                 in: { circuit: 2, battery: 1, poly: 1 },      out: { aicore: 1 },      time: 3.2, unlocked: false, handcraft: false },

  // Optionnel 4 — Chimie Exotique & Surcharge
  r_lube:       { id: 'r_lube',       machine: 'chemplant', name: 'Lubrifiant Synthétique',  in: { oil: 2, h2o: 1 },                       out: { lube: 1 },        time: 2.2, unlocked: false, handcraft: false },
  r_catalyst:   { id: 'r_catalyst',   machine: 'chemplant', name: 'Catalyseur Acide',        in: { oil: 2, c: 1, si_ing: 1 },              out: { catalyst: 1 },    time: 2.6, unlocked: false, handcraft: false },
  r_fe_cat:     { id: 'r_fe_cat',     machine: 'furnace',   name: 'Fonte Catalysée Fer (+50%)',    in: { fe: 2, catalyst: 1 },             out: { fe_p: 3 },        time: 2.0, unlocked: false, handcraft: false },
  r_cu_cat:     { id: 'r_cu_cat',     machine: 'furnace',   name: 'Fonte Catalysée Cuivre (+50%)', in: { cu: 2, catalyst: 1 },             out: { cu_p: 3 },        time: 2.0, unlocked: false, handcraft: false },
  r_overclock:  { id: 'r_overclock',  machine: 'assembler', name: 'Module Overclock',        in: { lube: 1, catalyst: 1, circuit: 2 },     out: { overclock: 1 },   time: 3.2, unlocked: false, handcraft: false },

  // Optionnel 5 — Recyclage & Écologie
  r_filter:     { id: 'r_filter',     machine: 'assembler', name: 'Filtre à Carbone',        in: { c: 2, fe_p: 1, h2o: 1 },                out: { filter: 1 },      time: 2.2, unlocked: false, handcraft: false },
  r_exchanger:  { id: 'r_exchanger',  machine: 'assembler', name: 'Échangeur Thermique',     in: { cu_p: 3, steel: 2, h2o: 1 },            out: { exchanger: 1 },   time: 2.6, unlocked: false, handcraft: false },
  r_condenser:  { id: 'r_condenser',  machine: 'assembler', name: 'Condensateur Atmosph.',   in: { exchanger: 1, filter: 1, circuit: 1 },  out: { condenser: 1 },   time: 3.0, unlocked: false, handcraft: false },
  r_h2o_atm:    { id: 'r_h2o_atm',    machine: 'chemplant', name: 'Synthèse Eau Atmosph.',   in: { filter: 1 },                            out: { h2o: 4 },         time: 2.0, unlocked: false, handcraft: false },

  // Optionnel 6 — Curiosités Scientifiques & Cosmos
  r_probe:      { id: 'r_probe',      machine: 'assembler', name: 'Sonde Spatiale',          in: { frame: 1, fuel: 1, circuit: 2 },        out: { probe: 1 },       time: 3.4, unlocked: false, handcraft: false },
  r_telescope:  { id: 'r_telescope',  machine: 'assembler', name: 'Télescope Orbital',       in: { probe: 2, frame: 2, si_ing: 4 },        out: { telescope: 1 },   time: 4.0, unlocked: false, handcraft: false },
  r_singularity:   { id: 'r_singularity',   machine: 'assembler', name: 'Singularité de Poche',       in: { antimatter: 2, telescope: 2, magcon: 2 }, out: { singularity: 1 },    time: 5.0, unlocked: false, handcraft: false },

  // Bio-Synthèse (Renouvelable)
  r_biopoly:       { id: 'r_biopoly',       machine: 'chemplant', name: 'Bio-Polymère',               in: { bio: 2, h2o: 1 },                         out: { biopoly: 1 },        time: 2.2, unlocked: false, handcraft: false },
  r_poly_bio:      { id: 'r_poly_bio',      machine: 'chemplant', name: 'Polymère Bio (×2)',          in: { biopoly: 1 },                             out: { poly: 2 },           time: 2.0, unlocked: false, handcraft: false },
  r_biofuel:       { id: 'r_biofuel',       machine: 'chemplant', name: 'Bio-Carburant',              in: { biopoly: 1, h2cell: 1 },                  out: { biofuel: 2 },        time: 2.2, unlocked: false, handcraft: false },
  r_biocryo:       { id: 'r_biocryo',       machine: 'chemplant', name: 'Gel Cryo-Organique',         in: { bio: 2, cryo: 1 },                        out: { biocryo: 2 },        time: 2.6, unlocked: false, handcraft: false },

  // Recettes Alternatives Haute Efficacité
  r_steel_coke:    { id: 'r_steel_coke',    machine: 'furnace',   name: 'Acier au Coke (×2)',         in: { fe: 2, coke: 1 },                         out: { steel: 2 },          time: 2.2, unlocked: false, handcraft: false },
  r_circuit_graph: { id: 'r_circuit_graph', machine: 'assembler', name: 'Circuit au Graphène (×2)',   in: { graphene: 1, cu_p: 2 },                   out: { circuit: 2 },        time: 2.2, unlocked: false, handcraft: false },
  r_frame_ti:      { id: 'r_frame_ti',      machine: 'assembler', name: 'Châssis en Alliage (×2)',    in: { alloy: 1, poly: 1 },                      out: { frame: 2 },          time: 2.4, unlocked: false, handcraft: false },
  r_h2_crack:      { id: 'r_h2_crack',      machine: 'chemplant', name: 'Craquage Hydrogène (×3)',    in: { oil: 1, h2o: 2 },                         out: { h2cell: 3 },         time: 2.4, unlocked: false, handcraft: false },

  // Chaînes Exotiques (Biomes lointains & Galaxies 2+)
  r_plasma_cell:   { id: 'r_plasma_cell',   machine: 'chemplant', name: 'Cellule Plasma',             in: { plasma_ore: 2, steel: 1 },                out: { plasma_cell: 1 },    time: 2.8, unlocked: false, handcraft: false },
  r_fusion_core:   { id: 'r_fusion_core',   machine: 'assembler', name: 'Noyau de Fusion',            in: { plasma_cell: 2, magcon: 1, h2cell: 2 },   out: { fusion_core: 1 },    time: 3.8, unlocked: false, handcraft: false },
  r_photonic_fiber:{ id: 'r_photonic_fiber',machine: 'furnace',   name: 'Fibre Photonique',           in: { ether_ore: 2, quartz: 1 },                out: { photonic_fiber: 2 }, time: 2.8, unlocked: false, handcraft: false },
  r_quantum_proc:  { id: 'r_quantum_proc',  machine: 'assembler', name: 'Processeur Quantique',       in: { photonic_fiber: 2, aicore: 1, circuit: 2 }, out: { quantum_proc: 1 }, time: 3.6, unlocked: false, handcraft: false },
  r_neutronium_ing:{ id: 'r_neutronium_ing',machine: 'furnace',   name: 'Lingot de Neutronium',       in: { neutronium_ore: 2, alloy: 1 },            out: { neutronium_ing: 1 }, time: 3.4, unlocked: false, handcraft: false },
  r_stellar_matrix:{ id: 'r_stellar_matrix',machine: 'assembler', name: 'Matrice Stellaire',          in: { neutronium_ing: 2, quantum_proc: 1, fusion_core: 1 }, out: { stellar_matrix: 1 }, time: 4.6, unlocked: false, handcraft: false },

  // Modules MK2
  r_mod_speed2:    { id: 'r_mod_speed2',    machine: 'assembler', name: 'Module Vitesse MK2',         in: { mod_speed: 2, graphene: 2, quantum_proc: 1 }, out: { mod_speed2: 1 }, time: 3.4, unlocked: false, handcraft: true },
  r_mod_prod2:     { id: 'r_mod_prod2',     machine: 'assembler', name: 'Module Prod. MK2',           in: { mod_prod: 2, diamond: 2, quantum_proc: 1 },   out: { mod_prod2: 1 },  time: 3.6, unlocked: false, handcraft: true },
  r_mod_eco2:      { id: 'r_mod_eco2',      machine: 'assembler', name: 'Module Éco MK2',             in: { mod_eco: 2, biocryo: 2, aicore: 1 },          out: { mod_eco2: 1 },   time: 3.2, unlocked: false, handcraft: true }
};

export function resetRecipeUnlocks() {
  Object.values(RECIPES).forEach(r => {
    r.unlocked = (r.id === 'r_fe' || r.id === 'r_cu');
  });
}
