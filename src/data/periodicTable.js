/* 28 Iconic & Bonus Elements Curated Periodic Table */
export const PTABLE_CELLS = [
  { r: 0, c: 0, z: 1,   sym: 'H',  name: 'Hydrogène',   era: 2, fam: 'Gaz',          item: 'h2cell',      req: 's2_4' },
  { r: 0, c: 9, z: 2,   sym: 'He', name: 'Hélium',      era: 4, fam: 'Gaz noble',    item: null,          req: 's5b_1' },
  { r: 1, c: 0, z: 3,   sym: 'Li', name: 'Lithium',     era: 3, fam: 'Alcalin',      item: 'battery',     req: ['s5a_1', 'opt_bot_2'] },
  { r: 1, c: 1, z: 4,   sym: 'Be', name: 'Béryllium',   era: 3, fam: 'Alcalino-t.',  item: null,          req: 'j5a' },
  { r: 1, c: 4, z: 5,   sym: 'B',  name: 'Bore',        era: 2, fam: 'Métalloïde',   item: null,          req: 'j2' },
  { r: 1, c: 5, z: 6,   sym: 'C',  name: 'Carbone',     era: 1, fam: 'Non-métal',    item: 'c',           req: 's1_1' },
  { r: 1, c: 6, z: 7,   sym: 'N',  name: 'Azote',       era: 4, fam: 'Gaz',          item: null,          req: 's5b_1' },
  { r: 1, c: 7, z: 8,   sym: 'O',  name: 'Oxygène',     era: 2, fam: 'Gaz',          item: null,          req: 's2_4' },
  { r: 1, c: 8, z: 9,   sym: 'F',  name: 'Fluor',       era: 4, fam: 'Halogène',     item: null,          req: 's5b_2' },
  { r: 1, c: 9, z: 10,  sym: 'Ne', name: 'Néon',        era: 3, fam: 'Gaz noble',    item: 'laser',       req: ['j5b', 'opt_opt_3'] },
  { r: 2, c: 4, z: 13,  sym: 'Al', name: 'Aluminium',   era: 3, fam: 'Métal',        item: null,          req: 's5a_1' },
  { r: 2, c: 5, z: 14,  sym: 'Si', name: 'Silicium',    era: 1, fam: 'Métalloïde',   item: 'si',          req: 's1_1' },
  { r: 2, c: 7, z: 16,  sym: 'S',  name: 'Soufre',      era: 2, fam: 'Non-métal',    item: 'catalyst',    req: ['s3_1', 'opt_oc_2'] },
  { r: 2, c: 8, z: 17,  sym: 'Cl', name: 'Chlore',      era: 4, fam: 'Halogène',     item: null,          req: 's5b_2' },
  { r: 2, c: 9, z: 36,  sym: 'Kr', name: 'Krypton',     era: 4, fam: 'Gaz noble',    item: null,          req: 'opt_sci_2' },
  { r: 3, c: 1, z: 22,  sym: 'Ti', name: 'Titane',      era: 3, fam: 'Réfractaire',  item: 'ti',          req: 'j4' },
  { r: 3, c: 2, z: 24,  sym: 'Cr', name: 'Chrome',      era: 3, fam: 'Réfractaire',  item: null,          req: 's6a_1' },
  { r: 3, c: 3, z: 26,  sym: 'Fe', name: 'Fer',         era: 1, fam: 'Métal',        item: 'fe',          req: 's1_1' },
  { r: 3, c: 4, z: 29,  sym: 'Cu', name: 'Cuivre',      era: 1, fam: 'Métal',        item: 'cu',          req: 's1_1' },
  { r: 3, c: 5, z: 47,  sym: 'Ag', name: 'Argent',      era: 4, fam: 'Précieux',     item: null,          req: 'opt_sci_2' },
  { r: 3, c: 6, z: 79,  sym: 'Au', name: 'Or',          era: 4, fam: 'Précieux',     item: 'probe',       req: 'opt_sci_2' },
  { r: 3, c: 9, z: 54,  sym: 'Xe', name: 'Xénon',       era: 4, fam: 'Gaz noble',    item: 'telescope',   req: 'opt_sci_2' },
  { r: 4, c: 2, z: 74,  sym: 'W',  name: 'Tungstène',   era: 3, fam: 'Réfractaire',  item: null,          req: 's6a_1' },
  { r: 4, c: 4, z: 78,  sym: 'Pt', name: 'Platine',     era: 5, fam: 'Précieux',     item: 'diamond',     req: ['opt_carb_3', 'opt_sci_3'] },
  { r: 4, c: 6, z: 92,  sym: 'U',  name: 'Uranium',     era: 4, fam: 'Actinide',     item: 'u',           req: 'j4' },
  { r: 4, c: 7, z: 94,  sym: 'Pu', name: 'Plutonium',   era: 5, fam: 'Actinide',     item: 'isotope',     req: 's7_2' },
  { r: 4, c: 8, z: 999, sym: 'p̄',  name: 'Antimatière', era: 5, fam: 'Exotique',     item: 'antimatter',  req: 's8_1' },
  { r: 4, c: 9, z: 999, sym: 'Ω',  name: 'Singularité', era: 5, fam: 'Cosmique',     item: 'singularity', req: 'opt_sci_3' }
];

export function isPtCellUnlocked(cell, unlockedTech) {
  if (!cell || !unlockedTech) return false;
  if (Array.isArray(cell.req)) return cell.req.some(id => Boolean(unlockedTech[id]));
  return Boolean(unlockedTech[cell.req]);
}
