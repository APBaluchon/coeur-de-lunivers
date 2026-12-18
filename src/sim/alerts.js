import { isLiquidResource } from '../data/items.js?v=120';
import { BUILDINGS, isPumpType, isExtractorType } from '../data/buildings.js?v=120';
import { keyXY } from '../core/math.js?v=120';
import { State } from '../core/state.js?v=120';
import { FLANK_NAMES } from './raids.js?v=120';

/**
 * Scans ALL colonized planets for actionable industrial alerts.
 * Clicking an alert switches planet if needed and teleports camera directly to (x, y).
 */
export function collectEmpireAlerts() {
  const alerts = [];
  const thresh = 85 + (State.heatThreshBonus || 0);

  for (const planet of State.planets.values()) {
    const isAct = planet.id === State.activePlanetId;
    const entities = isAct ? State.entities : planet.entities;
    const ores = isAct ? State.ores : planet.ores;
    const pSat = isAct ? State.powerSat : (planet.powerSat ?? 1);
    const pGen = isAct ? State.powerGen : (planet.powerGen ?? 2);
    const pDem = isAct ? State.powerDemand : (planet.powerDemand ?? 0);
    const hub = entities.get(planet.hubId);

    // 0. Active Raid or Imminent Raid Warning
    if (planet.raid) {
      if (planet.raid.enemies && planet.raid.enemies.length > 0) {
        const e0 = planet.raid.enemies[0];
        alerts.push({
          severity: 'crit',
          planetId: planet.id,
          planetName: planet.name,
          entityId: null,
          x: e0.x,
          y: e0.y,
          title: `RAID EN COURS (${planet.raid.enemies.length} ennemis)`,
          detail: 'Clique pour centrer sur l\'attaque'
        });
      } else if (planet.raid.warningFired && planet.raid.timer <= 45) {
        alerts.push({
          severity: 'warn',
          planetId: planet.id,
          planetName: planet.name,
          entityId: hub ? hub.id : null,
          x: hub ? hub.x + 2.5 : 0,
          y: hub ? hub.y + 2.5 : 0,
          title: `Raid imminent (${Math.ceil(planet.raid.timer)} s)`,
          detail: `Approche par le flanc ${FLANK_NAMES[planet.raid.flank] || 'Nord'}`
        });
      }
    }

    // 1. Power overload on this planet
    if (pDem > 0.05 && pSat < 0.90) {
      alerts.push({
        severity: pSat < 0.55 ? 'crit' : 'warn',
        planetId: planet.id,
        planetName: planet.name,
        entityId: hub ? hub.id : null,
        x: hub ? hub.x + 2.5 : 0,
        y: hub ? hub.y + 2.5 : 0,
        title: `Surcharge électrique (${Math.round(pSat * 100)}%)`,
        detail: `${pGen.toFixed(1)} / ${pDem.toFixed(1)} MW`
      });
    }

    let unpoweredCount = 0;
    let firstUnpowered = null;
    let overheatCount = 0;
    let firstOverheat = null;

    for (const e of entities.values()) {
      const def = BUILDINGS[e.type];
      if (!def) continue;

      // 2. Fuel-starved Coal or Nuclear generators
      if (e.type === 'coalgen' && (e.fuel || 0) <= 0 && (e.inv?.c || 0) <= 0 && (e.inv?.coke || 0) <= 0) {
        alerts.push({
          severity: 'warn',
          planetId: planet.id,
          planetName: planet.name,
          entityId: e.id,
          x: e.x + e.size / 2,
          y: e.y + e.size / 2,
          title: 'Centrale Charbon à sec',
          detail: 'Aucun Charbon (C) ni Coke'
        });
      } else if (e.type === 'nuclear' && (e.fuel || 0) <= 0 && (e.inv?.u || 0) <= 0 && (e.inv?.isotope || 0) <= 0) {
        alerts.push({
          severity: 'crit',
          planetId: planet.id,
          planetName: planet.name,
          entityId: e.id,
          x: e.x + e.size / 2,
          y: e.y + e.size / 2,
          title: 'Réacteur Nucléaire sans combustible',
          detail: 'Aucun Uranium (U) ni Isotope'
        });
      }

      // 3. Depleted miner / pump
      if (isExtractorType(e.type)) {
        const wantLiq = isPumpType(e.type);
        let hasOre = false;
        for (let dy = 0; dy < 2 && !hasOre; dy++) {
          for (let dx = 0; dx < 2 && !hasOre; dx++) {
            const o = ores.get(keyXY(e.x + dx, e.y + dy));
            if (o && isLiquidResource(o.type) === wantLiq) hasOre = true;
          }
        }
        if (!hasOre) {
          alerts.push({
            severity: 'warn',
            planetId: planet.id,
            planetName: planet.name,
            entityId: e.id,
            x: e.x + 1,
            y: e.y + 1,
            title: `${def.name} — ${wantLiq ? 'nappe épuisée' : 'gisement épuisé'}`,
            detail: `Case (${e.x}, ${e.y})`
          });
        }
      }

      // 4. Overheating
      if ((e.temp || 20) > thresh) {
        overheatCount++;
        if (!firstOverheat) firstOverheat = e;
      }

      // 5. Unpowered consumer
      if (def.powerMW > 0 && !e.powered) {
        unpoweredCount++;
        if (!firstUnpowered) firstUnpowered = e;
      }
    }

    if (overheatCount > 0 && firstOverheat) {
      alerts.push({
        severity: 'crit',
        planetId: planet.id,
        planetName: planet.name,
        entityId: firstOverheat.id,
        x: firstOverheat.x + firstOverheat.size / 2,
        y: firstOverheat.y + firstOverheat.size / 2,
        title: overheatCount > 1 ? `${overheatCount} machines en surchauffe` : `Surchauffe (${Math.round(firstOverheat.temp)}°C)`,
        detail: `Max ${thresh}°C — pose un Radiateur [H]`
      });
    }

    if (unpoweredCount > 0 && firstUnpowered) {
      alerts.push({
        severity: 'warn',
        planetId: planet.id,
        planetName: planet.name,
        entityId: firstUnpowered.id,
        x: firstUnpowered.x + firstUnpowered.size / 2,
        y: firstUnpowered.y + firstUnpowered.size / 2,
        title: unpoweredCount > 1 ? `${unpoweredCount} machines hors réseau ⚡` : `${BUILDINGS[firstUnpowered.type].name} hors réseau ⚡`,
        detail: 'Relie un Pylône au réseau [E]'
      });
    }
  }

  alerts.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'crit' ? -1 : 1));
  return alerts.slice(0, 18);
}
