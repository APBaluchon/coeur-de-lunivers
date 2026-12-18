import { ITEMS, isLiquidResource } from '../data/items.js?v=119';
import { BUILDINGS, isPumpType, isExtractorType, isCrafterType } from '../data/buildings.js?v=119';
import { RECIPES } from '../data/recipes.js?v=119';
import { keyXY } from '../core/math.js?v=119';
import { State } from '../core/state.js?v=119';
import { getPlanetDayState } from '../core/planets.js?v=119';
import { getNodeSupplyRadius, getGeothermalMult } from './powerGrid.js?v=119';
import { countInv, getMissingCost, findNearestStorageWith } from './inventory.js?v=119';
import { getPlanetAnomalyBonuses } from './anomalies.js?v=119';

/**
 * Checks whether a footprint (tx, ty, size) is covered by any currently powered power node.
 */
export function isFootprintCoveredByPower(tx, ty, size) {
  for (const n of State.entities.values()) {
    const def = BUILDINGS[n.type];
    if (!def || !def.supplyR || !n.powered) continue;
    const sr = getNodeSupplyRadius(n.type);
    const nx = n.x + n.size / 2;
    const ny = n.y + n.size / 2;
    const cx = Math.max(tx, Math.min(nx, tx + size));
    const cy = Math.max(ty, Math.min(ny, ty + size));
    if (Math.hypot(nx - cx, ny - cy) <= sr) return true;
  }
  return false;
}

/**
 * Returns an ordered array of actionable diagnostics for any building entity:
 * { severity: 'crit' | 'warn' | 'info', title, detail, short, actions: [{ label, action, arg }] }
 */
export function getEntityDiagnostics(e) {
  if (!e) return [];
  const def = BUILDINGS[e.type];
  if (!def) return [];
  const out = [];
  if (e.paused) {
    out.push({
      severity: 'info',
      title: '⏸ Machine en pause (arrêtée)',
      detail: 'Cette machine a été arrêtée manuellement : elle ne consomme plus d\'électricité, n\'émet plus de chaleur et ne produit plus rien.',
      short: '⏸ En pause — clique pour redémarrer',
      actions: []
    });
    return out;
  }
  const anomB = getPlanetAnomalyBonuses();
  const thresh = 85 + State.heatThreshBonus + (anomB.heatThreshBonus || 0);

  // 1. Pylon isolated
  if (e.type === 'pylon' && !e.powered) {
    out.push({
      severity: 'warn',
      title: '⚡ Pylône isolé du réseau',
      detail: 'Ce pylône n\'est relié à aucune source d\'énergie active. Pose un autre <b>Pylône</b> intermédiaire vers le <b>Hub</b> ou une <b>Centrale</b>.',
      short: '⚡ Pylône isolé — relie-le au Hub ou à une Centrale ([E])',
      actions: [
        { label: 'Voir réseau [E]', action: 'diag-elec' },
        { label: 'Poser Pylône', action: 'diag-tool', arg: 'pylon' }
      ]
    });
    return out;
  }

  // 2. Coal generator without fuel
  if (e.type === 'coalgen' && e.fuel <= 0 && (e.inv.c || 0) <= 0 && (e.inv.coke || 0) <= 0 && (e.inv.biofuel || 0) <= 0) {
    const fuelHint = RECIPES.r_coke?.unlocked ? '<b>Charbon (C)</b>, <b>Coke</b> ou <b>Bio-Carburant</b>' : '<b>Charbon (C)</b>';
    out.push({
      severity: 'warn',
      title: 'Centrale sans carburant',
      detail: `Alimente cette centrale avec du ${fuelHint} via un <b>Sorter</b> relié à un tapis pour produire <b>${(def.genMW * State.powerGenMult).toFixed(1)} MW</b>.`,
      short: 'Sans carburant — alimente en Charbon (C) via un Sorter',
      actions: [
        { label: 'Poser Sorter', action: 'diag-tool', arg: 'sorter' }
      ]
    });
  }

  // 2b. Nuclear reactor without fuel
  if (e.type === 'nuclear' && e.fuel <= 0 && (e.inv.u || 0) <= 0 && (e.inv.isotope || 0) <= 0 && (e.inv.fusion_core || 0) <= 0 && (e.inv.antimatter || 0) <= 0) {
    out.push({
      severity: 'warn',
      title: 'Réacteur sans combustible',
      detail: `Alimente ce réacteur en <b>Uranium</b>, <b>Isotope</b>, <b>Noyau de Fusion</b> ou <b>Antimatière</b> via un <b>Sorter</b> pour produire <b>${(def.genMW * State.powerGenMult).toFixed(1)} MW</b>.`,
      short: 'Sans combustible — alimente en Uranium (U) ou Isotope',
      actions: [
        { label: 'Poser Sorter', action: 'diag-tool', arg: 'sorter' }
      ]
    });
  }

  // 2c. Geothermal on cold planet
  if (e.type === 'geothermal') {
    const ambTemp = State.planets.get(State.activePlanetId)?.ambientTemp ?? 20;
    const gMult = getGeothermalMult(ambTemp);
    if (gMult < 0.6) {
      out.push({
        severity: 'info',
        title: `Sous-sol froid (rendement ×${gMult.toFixed(2)})`,
        detail: `La température ambiante de <b>${ambTemp}°C</b> limite la géothermie. Elle atteint un rendement maximal sur les planètes <b>Volcaniques</b> ou chaudes.`,
        short: `Géothermie réduite (${ambTemp}°C · ×${gMult.toFixed(2)})`,
        actions: []
      });
    }
  }

  // 3. Building outside electric coverage
  if (def.powerMW > 0 && !e.powered) {
    out.push({
      severity: 'crit',
      title: '⚡ Pas d\'électricité (Hors réseau)',
      detail: 'Ce bâtiment est en dehors de la zone jaune du réseau électrique. Pose un <b>Pylône</b> (cat. 3 Énergie) relié au <b>Hub</b> ou à une <b>Centrale</b> pour l\'alimenter.',
      short: '⚡ Hors réseau — pose un Pylône relié au Hub ([E] pour voir la zone)',
      actions: [
        { label: 'Voir réseau [E]', action: 'diag-elec' },
        { label: 'Poser Pylône', action: 'diag-tool', arg: 'pylon' }
      ]
    });
  } else if (def.powerMW > 0 && e.powered && State.powerSat < 0.95) {
    const pct = Math.round(State.powerSat * 100);
    const acts = [];
    if (BUILDINGS.coalgen?.unlocked) acts.push({ label: 'Poser Centrale', action: 'diag-tool', arg: 'coalgen' });
    if (BUILDINGS.solar?.unlocked) acts.push({ label: 'Poser Solaire', action: 'diag-tool', arg: 'solar' });
    out.push({
      severity: pct < 50 ? 'crit' : 'warn',
      title: `⚡ Sous-tension réseau (${pct} %)`,
      detail: `Ta demande (<b>${State.powerDemand.toFixed(1)} MW</b>) dépasse ta production (<b>${State.powerGen.toFixed(1)} MW</b>). Toutes les machines tournent au ralenti — ajoute un générateur !`,
      short: `⚡ Sous-tension (${pct}%) — ajoute une Centrale ou un Solaire`,
      actions: acts
    });
  }

  // 3b. Solar Panel at night / Wind Turbine on thin atmosphere
  if (e.type === 'solar') {
    const ds = getPlanetDayState();
    if (ds.isNight) {
      const acts = [];
      if (BUILDINGS.wind?.unlocked) acts.push({ label: 'Poser Éolienne', action: 'diag-tool', arg: 'wind' });
      if (BUILDINGS.coalgen?.unlocked) acts.push({ label: 'Poser Centrale Charbon', action: 'diag-tool', arg: 'coalgen' });
      out.push({
        severity: 'info',
        title: `Nuit en cours (${ds.clockStr}) — 0.0 MW`,
        detail: 'Les Panneaux Solaires ne produisent pas la nuit. Complète ton réseau avec des <b>Éoliennes</b> (24h/24), des <b>Centrales à Charbon</b> ou un <b>Essaim de Dyson</b>.',
        short: `Nuit (${ds.clockStr}) — solaire en pause`,
        actions: acts
      });
    }
  } else if (e.type === 'wind') {
    const ds = getPlanetDayState();
    if (ds.windMult < 0.65) {
      out.push({
        severity: 'warn',
        title: `Atmosphère ténue (vent ×${ds.windMult})`,
        detail: 'Les vents sont très faibles sur cette planète. Privilégie ici le <b>Solaire</b>, le <b>Charbon</b> ou un <b>Essaim de Dyson</b>.',
        short: `Vent faible sur cette planète (×${ds.windMult})`,
        actions: []
      });
    }
  }

  // 4. Overheating
  if (e.temp > thresh) {
    const acts = [{ label: 'Voir chaleur [H]', action: 'diag-heat' }];
    if (BUILDINGS.radiator?.unlocked) acts.push({ label: 'Poser Radiateur', action: 'diag-tool', arg: 'radiator' });
    out.push({
      severity: 'crit',
      title: `Surchauffe (${Math.round(e.temp)}°C / max ${thresh}°C)`,
      detail: 'La chaleur réduit fortement la vitesse de ce bâtiment. Place un <b>Radiateur Passif</b> (cat. 3) à proximité ou espace tes machines.',
      short: `Surchauffe (${Math.round(e.temp)}°C) — pose un Radiateur ([H])`,
      actions: acts
    });
  }

  // 5. Miner / Pump specific diagnostics
  if (isExtractorType(e.type)) {
    const isPump = isPumpType(e.type);
    let hasOre = false;
    for (let dy = 0; dy < 2 && !hasOre; dy++) {
      for (let dx = 0; dx < 2 && !hasOre; dx++) {
        const o = State.ores.get(keyXY(e.x + dx, e.y + dy));
        if (o && isLiquidResource(o.type) === isPump) hasOre = true;
      }
    }
    if (!hasOre) {
      out.push({
        severity: 'warn',
        title: isPump ? 'Nappe liquide épuisée' : 'Gisement épuisé',
        detail: isPump
          ? 'Il ne reste plus d\'eau ou de pétrole sous cette pompe. Démolis-la avec <b>[X]</b> (remboursée à 100 %) pour la déplacer sur un autre bassin.'
          : 'Il ne reste plus de minerai sous cette foreuse. Démolis-la avec <b>[X]</b> (remboursée à 100 %) pour la déplacer sur un autre filon.',
        short: isPump ? 'Nappe épuisée — démolis avec [X]' : 'Gisement épuisé — démolis avec [X]',
        actions: []
      });
    } else if (countInv(e.outInv) >= 10) {
      out.push({
        severity: 'warn',
        title: 'Sortie pleine (10 / 10)',
        detail: `L'extraction est arrêtée car le tampon de sortie est plein. Pose un <b>Sorter</b> vers un <b>Tapis</b> ou un bâtiment (ou clique sur la ressource ci-dessous pour la récupérer au Hub).`,
        short: 'Sortie pleine — branche un Sorter vers un tapis',
        actions: [
          { label: 'Poser Sorter', action: 'diag-tool', arg: 'sorter' }
        ]
      });
    }
  }

  // 6. Crafter (Furnace / Assembler) diagnostics
  if (isCrafterType(e.type)) {
    const rec = RECIPES[e.recipeId];
    if (!rec || !rec.unlocked) {
      out.push({
        severity: 'warn',
        title: 'Aucune recette sélectionnée',
        detail: 'Choisis une recette dans la liste ci-dessous pour démarrer la production.',
        short: 'Choisis une recette en cliquant sur ce bâtiment',
        actions: []
      });
    } else if (countInv(e.outInv) >= 12) {
      out.push({
        severity: 'warn',
        title: 'Sortie pleine (12 / 12)',
        detail: 'La production est en pause car le stock de sortie est plein. Pose un <b>Sorter</b> pour évacuer vers un tapis ou le Hub.',
        short: 'Sortie pleine — branche un Sorter en sortie',
        actions: [
          { label: 'Poser Sorter', action: 'diag-tool', arg: 'sorter' }
        ]
      });
    } else if (e.powered && !e.active) {
      const missing = [];
      for (const [k, q] of Object.entries(rec.in)) {
        const have = e.inv[k] || 0;
        if (have < q) missing.push(`${q - have}× ${ITEMS[k]?.name || k} (${ITEMS[k]?.sym || k})`);
      }
      if (missing.length) {
        const outItem = Object.keys(rec.out)[0];
        out.push({
          severity: 'info',
          title: 'En attente d\'ingrédients',
          detail: `Manque pour lancer le cycle : <b>${missing.join(', ')}</b>. Amène-les avec un <b>Tapis</b> et un <b>Sorter</b> entrant.`,
          short: `Manque : ${missing.join(', ')}`,
          actions: [
            { label: 'Poser Sorter', action: 'diag-tool', arg: 'sorter' },
            ...(outItem ? [{ label: 'Voir recette', action: 'diag-codex', arg: outItem }] : [])
          ]
        });
      }
    }
  }

  // 7. Orbital Hub (Cargos & Fuel) diagnostics
  if (e.type === 'orbital_hub' && e.powered) {
    const cargos = e.cargoCount || 0;
    const fuelHave = countInv(e.fuelInv || {});
    if (cargos > 0 && fuelHave < 1) {
      out.push({
        severity: 'warn',
        title: 'Relais sans carburant de vol',
        detail: 'Tes <b>Cargos Orbitaux</b> ont besoin de carburant pour décoller : <b>2 H₂</b> ou <b>1 Carb</b> (système), <b>3 Carb</b> ou <b>1 Iso</b> (galaxie), <b>5 Carb</b> ou <b>2 Iso</b> (univers). Alimente ce Relais par Sorter ou via le bouton Ravitailler.',
        short: 'Manque de carburant (H₂ / Carb / Iso) pour décoller',
        actions: []
      });
    } else if (cargos === 0 && e.orbitalMode === 'send' && !e.active) {
      out.push({
        severity: 'info',
        title: 'Aucun Cargo Orbital ici (0/10)',
        detail: 'Tu peux charger des <b>Cargos Orbitaux (Cgo)</b> ici, ou laisser un Relais en <b>Réception</b> muni de cargos + carburant venir chercher les lots automatiquement.',
        short: '0/10 Cargos ici (collecte possible depuis le Relais réception)',
        actions: []
      });
    }
  }

  return out;
}

/**
 * Actionable diagnostics for a construction ghost (hover tooltip).
 */
export function getGhostDiagnostics(g) {
  if (!g) return null;
  const def = BUILDINGS[g.type];
  if (!def) return null;
  const gx = g.isSorterGhost ? (g.fromX + g.toX + 1) / 2 : g.x + g.size / 2;
  const gy = g.isSorterGhost ? (g.fromY + g.toY + 1) / 2 : g.y + g.size / 2;
  if (g.droneId) {
    return {
      stalled: false,
      lines: [
        'Un drone est en route pour construire ce bâtiment.',
        'Annuler : mode Démolir [X]'
      ]
    };
  }
  const src = findNearestStorageWith(gx, gy, def.cost);
  if (src) {
    return {
      stalled: false,
      lines: [
        'En attente d\'un drone libre (matériaux prêts).',
        'Annuler : mode Démolir [X]'
      ]
    };
  }
  const missing = getMissingCost(def.cost);
  const missTxt = missing.length
    ? missing.map(m => `${m.need - m.have}× ${ITEMS[m.id]?.sym || m.id} (${m.have}/${m.need})`).join(', ')
    : 'Matériaux répartis entre plusieurs stocks';
  return {
    stalled: true,
    lines: [
      `<span style="color:var(--warn)">⚠ Chantier bloqué — manque : ${missTxt}</span>`,
      'Récolte ou fabrique dans Craft [F] (ou annule avec [X])'
    ]
  };
}

/**
 * Fast bottleneck classifier for the Flux/Bottleneck map overlay.
 * Returns { status: 'ok' | 'starved' | 'blocked' | 'paused', label: string } or null for passive tiles.
 */
export function getEntityBottleneckStatus(e) {
  if (!e) return null;
  const def = BUILDINGS[e.type];
  if (!def) return null;
  if (e.paused) return { status: 'paused', label: 'PAUSE' };
  const anomB = getPlanetAnomalyBonuses();
  const thresh = 85 + State.heatThreshBonus + (anomB.heatThreshBonus || 0);

  if (isExtractorType(e.type)) {
    if (def.powerMW > 0 && !e.powered) return { status: 'blocked', label: 'ÉLEC' };
    if (e.temp > thresh) return { status: 'blocked', label: 'CHAUD' };
    const isPump = isPumpType(e.type);
    let hasOre = false;
    for (let dy = 0; dy < 2 && !hasOre; dy++) {
      for (let dx = 0; dx < 2 && !hasOre; dx++) {
        const o = State.ores.get(keyXY(e.x + dx, e.y + dy));
        if (o && isLiquidResource(o.type) === isPump) hasOre = true;
      }
    }
    if (!hasOre) return { status: 'blocked', label: 'VIDE' };
    if (countInv(e.outInv) >= 10) return { status: 'blocked', label: 'PLEIN' };
    if (State.powerSat < 0.9) return { status: 'starved', label: `${Math.round(State.powerSat * 100)}%` };
    return { status: 'ok', label: 'OK' };
  }

  if (isCrafterType(e.type)) {
    if (def.powerMW > 0 && !e.powered) return { status: 'blocked', label: 'ÉLEC' };
    if (e.temp > thresh) return { status: 'blocked', label: 'CHAUD' };
    const rec = RECIPES[e.recipeId];
    if (!rec || !rec.unlocked) return { status: 'starved', label: 'RECETTE' };
    if (countInv(e.outInv) >= 12) return { status: 'blocked', label: 'PLEIN' };
    if (!e.active) return { status: 'starved', label: 'ENTRÉE' };
    if (State.powerSat < 0.9) return { status: 'starved', label: `${Math.round(State.powerSat * 100)}%` };
    return { status: 'ok', label: 'OK' };
  }

  if (e.type === 'coalgen') {
    if (e.fuel <= 0 && (e.inv.c || 0) <= 0 && (e.inv.coke || 0) <= 0 && (e.inv.biofuel || 0) <= 0) {
      return { status: 'starved', label: 'CARB.' };
    }
    return { status: 'ok', label: 'OK' };
  }
  if (e.type === 'nuclear') {
    if (e.fuel <= 0 && (e.inv.u || 0) <= 0 && (e.inv.isotope || 0) <= 0 && (e.inv.fusion_core || 0) <= 0 && (e.inv.antimatter || 0) <= 0) {
      return { status: 'starved', label: 'COMB.' };
    }
    if (e.temp > thresh) return { status: 'blocked', label: 'CHAUD' };
    return { status: 'ok', label: 'OK' };
  }
  if (e.type === 'solar') {
    const ds = getPlanetDayState();
    if (ds.isNight) return { status: 'starved', label: 'NUIT' };
    return { status: 'ok', label: 'OK' };
  }
  if (e.type === 'dyson_receiver') {
    if (!e.active) return { status: 'starved', label: 'DYSON' };
    return { status: 'ok', label: 'OK' };
  }
  if (e.type === 'orbital_hub') {
    if (!e.powered) return { status: 'blocked', label: 'ÉLEC' };
    if ((e.cargoCount || 0) <= 0) return { status: 'starved', label: 'CARGO' };
    if (countInv(e.fuelInv) <= 0) return { status: 'starved', label: 'CARB.' };
    return { status: 'ok', label: 'OK' };
  }
  if (e.type === 'pylon' && !e.powered) {
    return { status: 'blocked', label: 'ISOLÉ' };
  }
  return null;
}
