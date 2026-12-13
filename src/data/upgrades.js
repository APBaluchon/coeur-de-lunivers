/* 5 Horizontal Passive & Additive Upgrade Rails */
export const UPGRADE_RAILS = [
  {
    id: 'log', name: 'Logistique', desc: 'Augmente la vitesse de tous les tapis et sorters.',
    steps: [
      { lvl: 1, label: 'Convoyeurs +15%', cost: { fe_p: 25, gear: 10 },       apply: ({ State }) => { State.beltSpeedMult += 0.15; } },
      { lvl: 2, label: 'Convoyeurs +15%', cost: { steel: 30, gear: 25 },      apply: ({ State }) => { State.beltSpeedMult += 0.15; } },
      { lvl: 3, label: 'Convoyeurs +20%', cost: { poly: 35, circuit: 30 },    apply: ({ State }) => { State.beltSpeedMult += 0.20; } },
      { lvl: 4, label: 'Convoyeurs +25%', cost: { alloy: 35, frame: 25 },     apply: ({ State }) => { State.beltSpeedMult += 0.25; } },
      { lvl: 5, label: 'Convoyeurs +25%', cost: { magcon: 20, supra: 30 },    apply: ({ State }) => { State.beltSpeedMult += 0.25; } }
    ]
  },
  {
    id: 'chem', name: 'Chimie & Rendement', desc: 'Conservation Géologique (épuisement 70% → 10%) et vitesse de forage.',
    steps: [
      { lvl: 1, label: 'Conservation 70%', cost: { fe_p: 35, cu_p: 25 },      apply: ({ State }) => { State.depletionProb = Math.min(State.depletionProb, 0.70); State.minerSpeedMult += 0.1; } },
      { lvl: 2, label: 'Conservation 50%', cost: { steel: 35, circuit: 20 },  apply: ({ State }) => { State.depletionProb = Math.min(State.depletionProb, 0.50); State.minerSpeedMult += 0.15; } },
      { lvl: 3, label: 'Conservation 35%', cost: { h2cell: 30, poly: 35 },    apply: ({ State }) => { State.depletionProb = Math.min(State.depletionProb, 0.35); State.minerSpeedMult += 0.15; } },
      { lvl: 4, label: 'Conservation 20%', cost: { cryo: 35, alloy: 35 },     apply: ({ State }) => { State.depletionProb = Math.min(State.depletionProb, 0.20); State.minerSpeedMult += 0.2; } },
      { lvl: 5, label: 'Conservation 10%', cost: { isotope: 20, magcon: 15 }, apply: ({ State }) => { State.depletionProb = Math.min(State.depletionProb, 0.10); State.minerSpeedMult += 0.25; } }
    ]
  },
  {
    id: 'pow', name: 'Énergie & Réseau', desc: 'Augmente la portée des pylônes et le rendement des générateurs.',
    steps: [
      { lvl: 1, label: 'Pylônes +1 portée', cost: { fe_p: 25, cu_p: 25 },     apply: ({ State }) => { State.pylonRangeBonus += 1; } },
      { lvl: 2, label: 'Générateurs +15%',  cost: { steel: 30, si_ing: 25 },  apply: ({ State }) => { State.powerGenMult += 0.15; } },
      { lvl: 3, label: 'Pylônes +1 portée', cost: { h2cell: 25, circuit: 30 },apply: ({ State }) => { State.pylonRangeBonus += 1; } },
      { lvl: 4, label: 'Générateurs +20%',  cost: { fuel: 30, cryo: 30 },     apply: ({ State }) => { State.powerGenMult += 0.20; } },
      { lvl: 5, label: 'Pylônes +2 portée', cost: { supra: 25, magcon: 15 },  apply: ({ State }) => { State.pylonRangeBonus += 2; } }
    ]
  },
  {
    id: 'therm', name: 'Thermodynamique', desc: 'Augmente la puissance des radiateurs et le seuil de surchauffe.',
    steps: [
      { lvl: 1, label: 'Seuil +10°C',      cost: { fe_p: 30, cu_p: 20 },      apply: ({ State }) => { State.heatThreshBonus += 10; } },
      { lvl: 2, label: 'Radiateurs +25%',  cost: { steel: 30, cu_p: 35 },     apply: ({ State }) => { State.coolMult += 0.25; } },
      { lvl: 3, label: 'Seuil +15°C',      cost: { h2cell: 30, poly: 30 },    apply: ({ State }) => { State.heatThreshBonus += 15; } },
      { lvl: 4, label: 'Radiateurs +35%',  cost: { shield: 25, cryo: 30 },    apply: ({ State }) => { State.coolMult += 0.35; } },
      { lvl: 5, label: 'Seuil +20°C',      cost: { shield: 35, magcon: 15 },  apply: ({ State }) => { State.heatThreshBonus += 20; } }
    ]
  },
  {
    id: 'build', name: 'Chantier & Silos', desc: 'Drones de chantier, capacité des Silos et synchronisation Silos ↔ Jalons.',
    steps: [
      { lvl: 1, label: '+2 Drones',                  cost: { fe_p: 30, cu_p: 15 },                  apply: ({ State, Sim }) => { State.maxDrones += 2; Sim.spawnDrones(); } },
      { lvl: 2, label: 'Silos +250 cap.',            cost: { steel: 35, gear: 25 },                 apply: ({ State }) => { State.siloCapBonus += 250; } },
      { lvl: 3, label: 'Synchro Silos & Drones +25%',desc: 'Les Silos comptent dans les jalons et recherches.', cost: { circuit: 30, steel: 35, h2cell: 20 }, apply: ({ State }) => { State.siloSync = true; State.droneSpeedMult += 0.25; } },
      { lvl: 4, label: '+4 Drones',                  cost: { frame: 30, alloy: 30 },                apply: ({ State, Sim }) => { State.maxDrones += 4; Sim.spawnDrones(); } },
      { lvl: 5, label: 'Silos +500 cap.',            cost: { magcon: 15, frame: 40 },               apply: ({ State }) => { State.siloCapBonus += 500; } }
    ]
  }
];

/* Post-J8 Repeatable Infinite Antimatter Researches */
export const INFINITE_UPGRADES = [
  {
    id: 'inf_speed',
    name: 'Surcadence Quantique',
    desc: '+15 % vitesse Foreuses, Fonderies et Assembleurs par niveau.',
    baseCost: { antimatter: 12, supra: 20 },
    apply: ({ State }) => {
      State.minerSpeedMult = +(State.minerSpeedMult + 0.15).toFixed(2);
      State.crafterSpeedMult = +(State.crafterSpeedMult + 0.15).toFixed(2);
    }
  },
  {
    id: 'inf_power',
    name: 'Résonance Énergétique',
    desc: '+20 % puissance de tous les générateurs et Essaims de Dyson par niveau.',
    baseCost: { antimatter: 10, magcon: 15 },
    apply: ({ State }) => {
      State.powerGenMult = +(State.powerGenMult + 0.20).toFixed(2);
      State.dysonPowerMult = +(State.dysonPowerMult + 0.20).toFixed(2);
    }
  },
  {
    id: 'inf_logistics',
    name: 'Essaim Hyper-Logistique',
    desc: '+2 Drones, +15 % vitesse drones et +15 % vitesse tapis/sorters par niveau.',
    baseCost: { antimatter: 10, frame: 25 },
    apply: ({ State, Sim }) => {
      State.maxDrones += 2;
      State.droneSpeedMult = +(State.droneSpeedMult + 0.15).toFixed(2);
      State.beltSpeedMult = +(State.beltSpeedMult + 0.15).toFixed(2);
      State.sorterSpeedMult = +(State.sorterSpeedMult + 0.15).toFixed(2);
      Sim.spawnDrones();
    }
  }
];

export function getInfiniteUpgradeCost(def, nextLvl) {
  const scale = Math.pow(1.45, Math.max(0, nextLvl - 1));
  const out = {};
  for (const [k, q] of Object.entries(def.baseCost)) {
    out[k] = Math.round(q * scale);
  }
  return out;
}
