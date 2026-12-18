import { TILE, WORLD_R, DX, DY } from '../data/constants.js?v=121';
import { ITEMS, isLiquidResource } from '../data/items.js?v=121';
import {
  BUILDINGS, isBeltType, isWallType, isSorterType, isMinerType, isPumpType, isExtractorType, isCrafterType
} from '../data/buildings.js?v=121';
import { keyXY } from '../core/math.js?v=121';
import { State } from '../core/state.js?v=121';
import { getPlanetDayState } from '../core/planets.js?v=121';
import { Sim } from '../sim/simulation.js?v=121';
import { getSplitterPorts, isInPlaceUpgrade } from '../sim/entities.js?v=121';
import { getGeothermalMult } from '../sim/powerGrid.js?v=121';
import {
  getBeltRate, getSorterRate, getMinerRate, getCrafterRates, formatRate
} from '../sim/metrics.js?v=121';
import {
  getEntityDiagnostics, isFootprintCoveredByPower
} from '../sim/diagnostics.js?v=121';
import { copySelectionToBlueprint, pasteBlueprintAt } from '../sim/blueprints.js?v=121';
import { computeBeltPath } from '../sim/beltPath.js?v=121';
import {
  undoAction, redoAction, recordHistoryOp, captureEntityBpMeta, beginUndoBatch, endUndoBatch
} from '../sim/history.js?v=121';
import { findAnomalyAt } from '../sim/anomalies.js?v=121';
import { paintZoneTile, eraseZoneTile, paintZoneRect } from '../sim/zones.js?v=121';
import { getSourceCandidateItems } from '../sim/sorters.js?v=121';
import { SFX } from '../audio/sfx.js?v=121';
import { canvas, miniCanvas, Cam } from '../render/camera.js?v=121';

export const Input = {
  keys: new Set(),
  mouseWorld: null,
  rightDown: false,
  middleDown: false,
  rightMoved: 0,
  startRX: 0,
  startRY: 0,
  lastPX: 0,
  lastPY: 0,
  building: false,
  lastTile: null,
  dragPlacedKeys: new Set(),
  sorterJustStarted: false,
  miniDrag: false,

  init(UI) {
    window.addEventListener('keydown', e => {
      if (document.activeElement && (document.activeElement.tagName === 'TEXTAREA' || document.activeElement.tagName === 'INPUT')) {
        if (e.key === 'Escape') document.activeElement.blur();
        return;
      }
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'z') {
        e.preventDefault();
        const res = e.shiftKey ? redoAction() : undoAction();
        if (res.ok) {
          SFX.play('click');
          UI.toast(`${e.shiftKey ? 'Rétabli' : 'Annulé'} : ${res.label || 'Action'}`);
          UI.renderInspector();
        } else {
          UI.toast(e.shiftKey ? 'Rien à rétablir.' : 'Rien à annuler.');
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && k === 'y') {
        e.preventDefault();
        const res = redoAction();
        if (res.ok) {
          SFX.play('click');
          UI.toast(`Rétabli : ${res.label || 'Action'}`);
          UI.renderInspector();
        } else {
          UI.toast('Rien à rétablir.');
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && k === 'f') {
        e.preventDefault();
        if (typeof UI.openQuickSearch === 'function') UI.openQuickSearch();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && k === 'c') {
        e.preventDefault();
        const entIds = State.multiSelIds.length
          ? State.multiSelIds
          : (State.selectedLineIds?.length ? State.selectedLineIds : (State.selectedId ? [State.selectedId] : []));
        const sIds = State.multiSelSorterIds.length
          ? State.multiSelSorterIds
          : (State.selectedSorterId ? [State.selectedSorterId] : []);
        const bp = copySelectionToBlueprint(entIds, sIds);
        if (bp) {
          UI.toast(`Plan copié (${bp.entities.length} bât., ${bp.sorters.length} sorters) — Ctrl+V pour coller, [R] pivoter.`);
        } else {
          UI.toast('Sélectionne au moins un bâtiment ou une zone (Shift+Clic / Shift+Glisser) avant Ctrl+C.');
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && k === 'v') {
        e.preventDefault();
        if (State.blueprint) {
          UI.setTool('blueprint');
          UI.toast('Mode Blueprint actif — Clic gauche : coller · [R] : pivoter · Clic droit : quitter.');
        } else {
          UI.toast('Aucun plan copié (sélectionne des bâtiments puis Ctrl+C).');
        }
        return;
      }
      this.keys.add(k);
      if (k === 'escape') {
        if (State.zonePaintMode) {
          State.zonePaintMode = null;
          State.zoneRectStart = null;
          UI.renderZonesPanel();
          UI.syncButtons();
          return;
        }
        if (State.pendingSorter) { UI.closeSorterPicker(); return; }
        if (State.sorterStart) { State.sorterStart = null; return; }
        State.beltAnchor = null;
        State.movingEntityId = null;
        State.movingSorterId = null;
        State.boxSelect = null;
        UI.closeModals();
        UI.closeStock();
        UI.closeTierPopover();
        UI.setTool('inspect');
      }
      else if (k === ' ') {
        e.preventDefault();
        UI.togglePause();
      }
      else if (k === 'tab') {
        if (State.sorterStart && isSorterType(State.tool)) {
          e.preventDefault();
          const mw = this.mouseWorld;
          const ep = mw
            ? Sim.snapSorterEndpoints(State.sorterStart.tx, State.sorterStart.ty, mw.tx, mw.ty, true)
            : { fromX: State.sorterStart.tx, fromY: State.sorterStart.ty, toX: null, toY: null };
          const candInfo = getSourceCandidateItems(ep.fromX, ep.fromY, ep.toX, ep.toY);
          const cands = (Array.isArray(candInfo) ? candInfo : (candInfo?.candidates || [])).map(c => c.id);
          if (cands.length === 0) {
            State.sorterStart.filter = null;
            SFX.play('error');
            UI.toast('Aucune ressource détectée au point de départ.');
          } else {
            const cycle = [null, ...cands];
            const idx = cycle.indexOf(State.sorterStart.filter ?? null);
            State.sorterStart.filter = cycle[(idx + 1) % cycle.length];
            SFX.play('click');
          }
        }
      }
      else if (k === 'r') {
        if (State.tool === 'blueprint') State.blueprintRot = (State.blueprintRot + 1) % 4;
        else if ((isBeltType(State.tool) || isWallType(State.tool)) && State.beltAnchor) State.beltPathAxis = State.beltPathAxis === 'x' ? 'y' : 'x';
        else State.toolDir = (State.toolDir + 1) % 4;
        SFX.play('click');
      }
      else if (k === 'c') { Cam.x = 0; Cam.y = 0; Cam.zoom = 1.35; }
      else if (k === 't') UI.openProgression();
      else if (k === 'p') UI.openStats();
      else if (k === 'i') UI.toggleStock();
      else if (k === 'm') UI.openSpace();
      else if (k === 'g') UI.openCodex();
      else if (k === 'f') UI.toggleCraft();
      else if (k === 'e') { State.elecOverlay = !State.elecOverlay; if (State.elecOverlay) UI.triggerTutorial('tut_power'); UI.syncButtons(); }
      else if (k === 'h') { State.heatOverlay = !State.heatOverlay; if (State.heatOverlay) UI.triggerTutorial('tut_heat'); UI.syncButtons(); }
      else if (k === 'b') {
        State.bottleneckOverlay = !State.bottleneckOverlay;
        UI.syncButtons();
        UI.toast(State.bottleneckOverlay ? 'Calque Flux / Goulots activé (Vert=OK · Orange=Entrée · Rouge=Bloqué).' : 'Calque Flux désactivé.');
      }
      else if (k === 'v') {
        State.defenseOverlay = !State.defenseOverlay;
        UI.syncButtons();
        UI.toast(State.defenseOverlay ? 'Calque Couverture Défensive activé (portées, boucliers & axes pirates).' : 'Calque Défense désactivé.');
      }
      else if (k === 'l') { if (typeof UI.openBlueprints === 'function') UI.openBlueprints(); }
      else if (k === 'k') { if (typeof UI.openContracts === 'function') UI.openContracts(); }
      else if (k === 'o') {
        if (e.shiftKey) {
          UI.toggleZonesPanel();
        } else {
          State.zonesOverlay = !State.zonesOverlay;
          if (!State.zonesOverlay) { State.zonePaintMode = null; State.zoneRectStart = null; }
          UI.renderZonesPanel();
          UI.syncButtons();
        }
      }
      else if (k === 'alt') { e.preventDefault(); State.altMode = !State.altMode; UI.syncButtons(); }
      else if (k === 'x') { State.dockCat = 4; UI.renderDock(); UI.setTool('decon'); }
      else if (k >= '1' && k <= '9') {
        UI.selectDockIndex(Number(k) - 1);
      }
    });

    window.addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()));
    canvas.addEventListener('contextmenu', e => e.preventDefault());

    canvas.addEventListener('mousedown', e => {
      UI.closeTierPopover();
      if (State.pendingSorter) UI.closeSorterPicker();
      const w = Cam.s2w(e.clientX, e.clientY);
      this.mouseWorld = w;
      if (e.button === 1) {
        this.middleDown = true;
        this.lastPX = e.clientX;
        this.lastPY = e.clientY;
      } else if (e.button === 2) {
        this.rightDown = true;
        this.rightMoved = 0;
        this.startRX = this.lastPX = e.clientX;
        this.startRY = this.lastPY = e.clientY;
      } else if (e.button === 0) {
        if (State.zonePaintMode) {
          if (!State.activeZoneId && Array.isArray(State.zones) && State.zones.length > 0) {
            State.activeZoneId = State.zones[0].id;
          }
          if (State.activeZoneId) {
            e.preventDefault();
            if (State.zonePaintMode === 'rect') {
              State.zoneRectStart = { tx: w.tx, ty: w.ty };
            } else {
              this.zonePainting = true;
              this.lastZoneTile = { tx: w.tx, ty: w.ty };
              if (State.zonePaintMode === 'erase') eraseZoneTile(State.activeZoneId, w.tx, w.ty);
              else paintZoneTile(State.activeZoneId, w.tx, w.ty);
              UI.renderZonesPanel();
            }
            return;
          }
        }
        if (State.tool === 'move') {
          this.handleMoveMouseDown(w.tx, w.ty, UI);
          return;
        }
        if (State.tool === 'blueprint') {
          const res = pasteBlueprintAt(w.tx, w.ty);
          if (res.placedEntities + res.placedSorters > 0) {
            UI.toast(`Plan collé : ${res.placedEntities} bât., ${res.placedSorters} sorters${res.skipped ? ` (${res.skipped} ignorés)` : ''}.`);
            UI.triggerTutorial('tut_drones');
          } else {
            SFX.play('error');
            UI.toast('Emplacement invalide pour ce plan.');
          }
          return;
        }
        if (State.tool === 'inspect' && e.shiftKey) {
          State.boxSelect = { x0: w.x, y0: w.y, x1: w.x, y1: w.y, tx0: w.tx, ty0: w.ty, moved: false };
          return;
        }
        if (isSorterType(State.tool)) {
          this.handleSorterMouseDown(w.tx, w.ty, UI, e.shiftKey);
        } else if (isBeltType(State.tool) || isWallType(State.tool)) {
          this.beltDragged = false;
          this.handleBeltMouseDown(w.tx, w.ty, UI);
        } else {
          this.building = true;
          this.lastTile = { tx: w.tx, ty: w.ty };
          this.dragPlacedKeys.clear();
          this.primaryClick(w.tx, w.ty, false, UI, e.shiftKey, w.x, w.y);
        }
      }
    });

    window.addEventListener('mousemove', e => {
      const w = Cam.s2w(e.clientX, e.clientY);
      this.mouseWorld = w;
      document.getElementById('coords-text').textContent = `${w.tx}, ${w.ty}`;

      const tip = document.getElementById('world-tooltip');
      const overCanvas = e.target === canvas;
      const sorterGhost = overCanvas ? Sim.findSorterGhostAtWorldPos(w.x, w.y) : null;
      const gid = overCanvas ? State.ghostGrid.get(keyXY(w.tx, w.ty)) : null;
      const ghost = sorterGhost || (gid ? State.ghosts.get(gid) : null);
      const hoveredSorter = (overCanvas && !this.middleDown && !this.rightDown && !isSorterType(State.tool))
        ? Sim.findSorterAtWorldPos(w.x, w.y)
        : null;
      const ent = overCanvas ? Sim.getAt(w.tx, w.ty) : null;
      const ore = overCanvas ? State.ores.get(keyXY(w.tx, w.ty)) : null;
      if (!overCanvas || State.zonePaintMode || State.sorterStart) {
        tip.style.display = 'none';
      } else if (!this.middleDown && !this.rightDown && ghost) {
        const def = BUILDINGS[ghost.type];
        const cost = def.cost || {};
        const gx = ghost.isSorterGhost ? (ghost.fromX + ghost.toX + 1) / 2 : ghost.x + ghost.size / 2;
        const gy = ghost.isSorterGhost ? (ghost.fromY + ghost.toY + 1) / 2 : ghost.y + ghost.size / 2;
        const hasSrc = Boolean(Sim.findNearestStorageWith(gx, gy, cost));
        const missing = Sim.getMissingCost(cost);
        const statusLine = ghost.droneId
          ? `<span style="color:var(--ok)">Drone en route...</span>`
          : hasSrc
            ? `<span style="color:var(--text-1)">En attente d'un drone libre...</span>`
            : missing.length
              ? `<span style="color:var(--warn)">Matériaux insuffisants :</span><br/>${missing.map(m => `<span style="color:var(--warn)">${ITEMS[m.id].name} (${ITEMS[m.id].sym}) : ${m.have} / ${m.need}</span>`).join('<br/>')}`
              : `<span style="color:var(--warn)">Matériaux répartis entre plusieurs stockages</span>`;
        tip.style.display = 'block';
        tip.style.left = (e.clientX + 14) + 'px';
        tip.style.top = (e.clientY + 14) + 'px';
        tip.innerHTML = `<b>Chantier : ${def.name}</b><br/>${statusLine}<br/><span style="color:var(--text-2);font-size:10px;">Clic : inspecter ou annuler le chantier</span>`;
      } else if (hoveredSorter) {
        const def = BUILDINGS[hoveredSorter.type];
        const src = Sim.getAt(hoveredSorter.fromX, hoveredSorter.fromY);
        const dst = Sim.getAt(hoveredSorter.toX, hoveredSorter.toY);
        const sName = src ? BUILDINGS[src.type].name : 'Vide';
        const dName = dst ? BUILDINGS[dst.type].name : 'Vide';
        const lines = [
          `Transfert : ${formatRate(getSorterRate(hoveredSorter.type, hoveredSorter.powered))}`,
          `${sName} → ${dName} (${hoveredSorter.len} case${hoveredSorter.len > 1 ? 's' : ''})`
        ];
        if (hoveredSorter.filter && ITEMS[hoveredSorter.filter]) {
          lines.push(`Filtre : ${ITEMS[hoveredSorter.filter].name} (${ITEMS[hoveredSorter.filter].sym})`);
        }
        if (hoveredSorter.paused) {
          lines.push(`<span style="color:var(--warn)">⏸ En pause (arrêté manuellement)</span>`);
        } else if (!hoveredSorter.powered) {
          lines.push(`<span style="color:var(--warn)">⚡ Hors réseau — pose un Pylône relié au Hub ([E])</span>`);
        }
        tip.style.display = 'block';
        tip.style.left = (e.clientX + 14) + 'px';
        tip.style.top = (e.clientY + 14) + 'px';
        tip.innerHTML = `<b>${def.name}</b><br/><span style="color:var(--text-1)">${lines.join('<br/>')}</span>`;
      } else if (!this.middleDown && !this.rightDown && ent) {
        const def = BUILDINGS[ent.type];
        const lines = [];
        if (isBeltType(ent.type)) {
          lines.push(`Transfert : ${formatRate(getBeltRate(ent.type))}`);
          if (ent.items.length > 0) {
            const counts = {};
            for (const it of ent.items) counts[it.item] = (counts[it.item] || 0) + 1;
            lines.push(Object.entries(counts).map(([k, q]) => `${q}× ${ITEMS[k].name} (${ITEMS[k].sym})`).join(', '));
          }
          lines.push(`<span style="color:var(--text-2);font-size:10px;">Shift+Clic : sélectionner toute la ligne</span>`);
        } else if (ent.type === 'bridge') {
          const bTier = ent.bridgeTier || 1;
          lines.push(`Pont MK${bTier} · Transfert : ${formatRate(getBeltRate('belt' + bTier))} / voie`);
        } else if (ent.type === 'splitter') {
          const ports = getSplitterPorts(ent);
          const inC = ports.filter(m => m === 'in').length;
          const outC = ports.filter(m => m === 'out').length;
          const fTxt = ent.filter && ITEMS[ent.filter] ? ` · Filtre ${ITEMS[ent.filter].sym}` : '';
          lines.push(`${inC} entrée${inC > 1 ? 's' : ''} → ${outC} sortie${outC > 1 ? 's' : ''}${fTxt}`);
          lines.push(`<span style="color:var(--text-2);font-size:10px;">Clic : configurer les 4 directions</span>`);
        } else if (ent.type === 'accumulator') {
          const pct = Math.round(((ent.chargeMJ || 0) / (def.maxMJ || 120)) * 100);
          const rate = ent.chargeRateMW || 0;
          const stTxt = rate > 0.02 ? `Charge +${rate.toFixed(2)} MW` : rate < -0.02 ? `Décharge ${Math.abs(rate).toFixed(2)} MW` : 'Veille';
          lines.push(`Stockage : ${Math.round(ent.chargeMJ || 0)} / ${def.maxMJ || 120} MJ (${pct}%) · ${stTxt}`);
        } else if (isSorterType(ent.type)) {
          lines.push(`Transfert : ${formatRate(getSorterRate(ent.type, ent.powered))}`);
          if (ent.underBelt) {
            lines.push(`${BUILDINGS[ent.underBelt.type].name} : ${formatRate(getBeltRate(ent.underBelt.type))}`);
            if (ent.underBelt.items.length > 0) {
              const counts = {};
              for (const it of ent.underBelt.items) counts[it.item] = (counts[it.item] || 0) + 1;
              lines.push(Object.entries(counts).map(([k, q]) => `${q}× ${ITEMS[k].sym}`).join(', '));
            }
          }
        } else if (isExtractorType(ent.type)) {
          const eff = ent.powered ? State.powerSat * Sim.getThermalEff(ent.temp) : 0;
          lines.push(`${isPumpType(ent.type) ? 'Pompage' : 'Extraction'} : ${formatRate(getMinerRate(ent.type, eff || 1))}`);
        } else if (isCrafterType(ent.type)) {
          const eff = ent.powered ? State.powerSat * Sim.getThermalEff(ent.temp) : 0;
          const r = getCrafterRates(ent.type, ent.recipeId, eff || 1);
          if (r) {
            const out = r.outputs[0];
            lines.push(`Prod. ${ITEMS[out.id].sym} : ${formatRate(out.perSec)} (×${r.mult})`);
            lines.push(`Entrée : ${r.inputs.map(i => `${ITEMS[i.id].sym} ${formatRate(i.perSec)}`).join(' · ')}`);
          }
        } else if (ent.type === 'wind') {
          const ds = getPlanetDayState();
          const mw = def.genMW * State.powerGenMult * ds.windNow;
          lines.push(`Production : ${mw.toFixed(2)} MW (vent ×${ds.windNow} · 24h/24)`);
        } else if (ent.type === 'geothermal') {
          const ds = getPlanetDayState();
          const gm = getGeothermalMult((State.planets.get(State.activePlanetId)?.ambientTemp ?? 20) + (ds.weatherTempDelta || 0));
          lines.push(`Production : ${(def.genMW * State.powerGenMult * gm).toFixed(1)} MW (géothermie ×${gm})`);
        } else if (ent.type === 'nuclear') {
          lines.push(`Production : ${(def.genMW * State.powerGenMult).toFixed(1)} MW · ${ent.active ? 'Réaction active' : 'Sans combustible (U / Iso)'}`);
        } else if (ent.type === 'coalgen') {
          lines.push(`Production : ${(def.genMW * State.powerGenMult).toFixed(1)} MW · Conso C : ${(1 / def.fuelTime).toFixed(2)} /s`);
        } else if (ent.type === 'solar') {
          const ds = getPlanetDayState();
          const peak = def.genMW * State.powerGenMult * (State.solarBonusMult || 1) * ds.solarMult;
          const live = peak * ds.solarFactor;
          lines.push(`Production : ${live.toFixed(2)} / ${peak.toFixed(2)} MW (${ds.periodLabel} ${Math.round(ds.solarFactor * 100)}%)`);
        } else if (ent.type === 'hub') {
          lines.push(`Production : ${def.genMW.toFixed(1)} MW · Clic pour stock & craft`);
        } else if (ent.type === 'pylon') {
          lines.push(ent.powered ? 'Relais électrique actif ⚡' : 'Relais électrique inactif');
        } else if (ent.type === 'radiator') {
          lines.push(`Refroidissement : -${Math.round(def.coolPower * State.coolMult)} °C (rayon ${def.coolR + (State.radiatorRangeBonus || 0)})`);
        } else if (ent.type === 'silo') {
          const mTxt = ent.siloMode === 'offer' ? ' · Offre Drone' : ent.siloMode === 'request' ? ` · Demande ${ITEMS[ent.siloItem]?.sym || '?'}` : '';
          lines.push(`Stock : ${Sim.countInv(ent.inv)} / ${Sim.getSiloCap()}${mTxt}`);
        } else if (ent.type === 'orbital_hub') {
          const isRecv = ent.orbitalMode === 'recv';
          const filt = ent.orbitalItem && ITEMS[ent.orbitalItem] ? ITEMS[ent.orbitalItem].sym : 'Tout';
          const cargos = ent.cargoCount || 0;
          const fuelN = Sim.countInv(ent.fuelInv || {});
          lines.push(`Mode : ${isRecv ? 'Réception (Import)' : 'Envoi (Export)'} · Filtre : ${filt}`);
          lines.push(`Cargos : ${cargos} / ${def.maxCargos || 10} · Carburant : ${fuelN} / ${def.fuelCap || 60}`);
          lines.push(`Tampon : ${Sim.countInv(isRecv ? ent.outInv : ent.inv)} / ${def.capacity || 250} · ${ent.orbitalStatus || 'Prêt'}`);
        }

        const diags = getEntityDiagnostics(ent);
        if (diags.length) {
          const d0 = diags[0];
          const col = d0.severity === 'crit' ? 'var(--crit)' : d0.severity === 'warn' ? 'var(--warn)' : '#8bc7e6';
          lines.push(`<span style="color:${col}">${d0.short}</span>`);
          lines.push(`<span style="color:var(--text-2);font-size:10px;">Clic pour détails & aide rapide</span>`);
        }

        if (lines.length) {
          tip.style.display = 'block';
          tip.style.left = (e.clientX + 14) + 'px';
          tip.style.top = (e.clientY + 14) + 'px';
          tip.innerHTML = `<b>${def.name}</b><br/><span style="color:var(--text-1)">${lines.join('<br/>')}</span>`;
        } else {
          tip.style.display = 'none';
        }
      } else if (ore && !this.middleDown && !this.rightDown) {
        tip.style.display = 'block';
        tip.style.left = (e.clientX + 14) + 'px';
        tip.style.top = (e.clientY + 14) + 'px';
        tip.innerHTML = `<b>${ITEMS[ore.type].name} (${ITEMS[ore.type].sym})</b><br/><span style="color:var(--text-1)">Restant : ${ore.amount} / ${ore.max}</span><br/><span style="color:var(--text-2);font-size:10px;">Clic pour analyser / récolter</span>`;
      } else {
        tip.style.display = 'none';
      }

      if (this.zonePainting && State.zonePaintMode && State.activeZoneId) {
        if (!this.lastZoneTile || w.tx !== this.lastZoneTile.tx || w.ty !== this.lastZoneTile.ty) {
          this.lastZoneTile = { tx: w.tx, ty: w.ty };
          if (State.zonePaintMode === 'erase') eraseZoneTile(State.activeZoneId, w.tx, w.ty);
          else paintZoneTile(State.activeZoneId, w.tx, w.ty);
          UI.renderZonesPanel();
        }
      } else if (State.boxSelect) {
        State.boxSelect.x1 = w.x;
        State.boxSelect.y1 = w.y;
        if (Math.hypot(w.x - State.boxSelect.x0, w.y - State.boxSelect.y0) > 0.4) {
          State.boxSelect.moved = true;
        }
      } else if (this.middleDown) {
        Cam.x -= (e.clientX - this.lastPX) / (TILE * Cam.zoom);
        Cam.y -= (e.clientY - this.lastPY) / (TILE * Cam.zoom);
        this.lastPX = e.clientX;
        this.lastPY = e.clientY;
      } else if (this.rightDown) {
        this.rightMoved = Math.hypot(e.clientX - this.startRX, e.clientY - this.startRY);
        if (this.rightMoved >= 6) {
          Cam.x -= (e.clientX - this.lastPX) / (TILE * Cam.zoom);
          Cam.y -= (e.clientY - this.lastPY) / (TILE * Cam.zoom);
        }
        this.lastPX = e.clientX;
        this.lastPY = e.clientY;
      } else if (this.building && this.lastTile) {
        if (w.tx !== this.lastTile.tx || w.ty !== this.lastTile.ty) {
          if (isBeltType(State.tool) || isWallType(State.tool)) {
            this.beltDragged = true;
            this.dragBeltTo(w.tx, w.ty, UI);
          } else {
            this.lastTile = { tx: w.tx, ty: w.ty };
            this.primaryClick(w.tx, w.ty, true, UI, false, w.x, w.y);
          }
        }
      }
    });

    window.addEventListener('mouseup', e => {
      if (e.button === 2 && this.rightDown) {
        if (this.rightMoved < 6) {
          if (State.zonePaintMode) {
            State.zonePaintMode = null;
            State.zoneRectStart = null;
            this.zonePainting = false;
            UI.renderZonesPanel();
            UI.syncButtons();
          } else if (State.pendingSorter) {
            UI.closeSorterPicker();
          } else if (State.sorterStart) {
            State.sorterStart = null;
          } else if (State.tool !== 'inspect') {
            State.beltAnchor = null;
            State.movingEntityId = null;
            State.movingSorterId = null;
            UI.setTool('inspect');
          } else {
            const w = Cam.s2w(e.clientX, e.clientY);
            if (!Sim.findSorterGhostAtWorldPos(w.x, w.y) && !State.ghostGrid.has(keyXY(w.tx, w.ty)) && !Sim.findSorterAtWorldPos(w.x, w.y) && !Sim.getAt(w.tx, w.ty) && !State.ores.has(keyXY(w.tx, w.ty))) {
              State.selectedId = null;
              State.selectedSorterId = null;
              State.selectedGhostId = null;
              State.selectedOre = null;
              State.selectedLineIds = null;
              State.multiSelIds = [];
              State.multiSelSorterIds = [];
              State.craftOpen = false;
              UI.closeInspector();
              UI.syncButtons();
            }
          }
        }
        this.rightDown = false;
      }
      if (e.button === 1) this.middleDown = false;
      if (e.button === 0) {
        if (State.zoneRectStart && State.zonePaintMode === 'rect' && State.activeZoneId) {
          const w = Cam.s2w(e.clientX, e.clientY);
          const n = paintZoneRect(State.activeZoneId, State.zoneRectStart.tx, State.zoneRectStart.ty, w.tx, w.ty, false);
          State.zoneRectStart = null;
          if (n > 0) SFX.play('click');
          UI.renderZonesPanel();
          return;
        }
        if (this.zonePainting) {
          this.zonePainting = false;
          this.lastZoneTile = null;
          return;
        }
        if (State.boxSelect) {
          const box = State.boxSelect;
          State.boxSelect = null;
          if (box.moved) {
            const xMin = Math.min(box.x0, box.x1);
            const xMax = Math.max(box.x0, box.x1);
            const yMin = Math.min(box.y0, box.y1);
            const yMax = Math.max(box.y0, box.y1);
            const eIds = [];
            for (const ent of State.entities.values()) {
              if (ent.type === 'hub') continue;
              if (ent.x + ent.size >= xMin && ent.x <= xMax && ent.y + ent.size >= yMin && ent.y <= yMax) {
                eIds.push(ent.id);
              }
            }
            const sIds = [];
            for (const s of State.sorters.values()) {
              const mx = (s.fromX + s.toX + 1) / 2;
              const my = (s.fromY + s.toY + 1) / 2;
              if (mx >= xMin && mx <= xMax && my >= yMin && my <= yMax) sIds.push(s.id);
            }
            if (eIds.length || sIds.length) {
              State.multiSelIds = eIds;
              State.multiSelSorterIds = sIds;
              State.selectedId = null;
              State.selectedSorterId = null;
              State.selectedGhostId = null;
              State.selectedOre = null;
              State.selectedLineIds = null;
              State.craftOpen = false;
              SFX.play('click');
              UI.syncButtons();
              UI.renderInspector();
            }
          } else {
            this.primaryClick(box.tx0, box.ty0, false, UI, true, box.x0, box.y0);
          }
          return;
        }
        if (this.sorterJustStarted && State.sorterStart && isSorterType(State.tool)) {
          const w = Cam.s2w(e.clientX, e.clientY);
          if (w.tx !== State.sorterStart.tx || w.ty !== State.sorterStart.ty) {
            const ep = Sim.snapSorterEndpoints(State.sorterStart.tx, State.sorterStart.ty, w.tx, w.ty, true);
            const check = Sim.validateSorterSpan(State.tool, ep.fromX, ep.fromY, ep.toX, ep.toY, true);
            if (check.ok) {
              this.finishSorterPlacement(w.tx, w.ty, UI, e.shiftKey);
            }
          }
        }
        // If user dragged a belt line (hold + drag + release), or did a 1-click in-place upgrade, finish cleanly so the next click/drag starts fresh!
        if ((this.beltDragged || State.beltAnchor?.fromUpgrade) && (isBeltType(State.tool) || isWallType(State.tool))) {
          State.beltAnchor = null;
        }
        this.beltDragged = false;
        this.sorterJustStarted = false;
        this.building = false;
        this.lastTile = null;
        this.dragPlacedKeys.clear();
      }
      this.miniDrag = false;
    });

    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      const b = Cam.s2w(e.clientX, e.clientY);
      Cam.zoom = Math.max(Cam.minZ, Math.min(Cam.maxZ, Cam.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
      const a = Cam.s2w(e.clientX, e.clientY);
      Cam.x += b.x - a.x;
      Cam.y += b.y - a.y;
    }, { passive: false });

    const jumpMini = e => {
      const rect = miniCanvas.getBoundingClientRect();
      let nx = ((e.clientX - rect.left) / rect.width * 2 - 1) * WORLD_R;
      let ny = ((e.clientY - rect.top) / rect.height * 2 - 1) * WORLD_R;
      const d = Math.hypot(nx, ny);
      if (d > WORLD_R - 2) {
        const k = (WORLD_R - 2) / d;
        nx *= k;
        ny *= k;
      }
      Cam.x = nx;
      Cam.y = ny;
    };
    miniCanvas.addEventListener('mousedown', e => { this.miniDrag = true; jumpMini(e); });
    miniCanvas.addEventListener('mousemove', e => { if (this.miniDrag) jumpMini(e); });
  },

  handleMoveMouseDown(tx, ty, UI) {
    if (State.movingEntityId) {
      const ent = State.entities.get(State.movingEntityId);
      if (!ent) {
        State.movingEntityId = null;
        UI.setTool('inspect');
        return;
      }
      const check = Sim.canMoveEntityTo(ent, tx, ty);
      if (!check.ok) {
        SFX.play('error');
        UI.toast(check.reason);
        return;
      }
      Sim.moveEntity(ent, tx, ty, State.toolDir);
      SFX.play('place');
      State.movingEntityId = null;
      UI.setTool('inspect');
      State.selectedId = ent.id;
      State.selectedSorterId = null;
      UI.renderInspector();
      UI.toast(`${BUILDINGS[ent.type]?.name || 'Bâtiment'} déplacé.`);
      return;
    }

    if (State.movingSorterId) {
      const s = State.sorters.get(State.movingSorterId);
      if (!s) {
        State.movingSorterId = null;
        UI.setTool('inspect');
        return;
      }
      if (!State.sorterStart) {
        const src = Sim.getAt(tx, ty);
        if (Sim.isSorterEndpoint(src)) {
          State.sorterStart = { tx, ty };
          SFX.play('click');
        } else {
          SFX.play('error');
          UI.toast('Clique d\'abord sur le nouveau départ (bâtiment ou tapis).');
        }
        return;
      }
      if (State.sorterStart.tx === tx && State.sorterStart.ty === ty) {
        State.sorterStart = null;
        return;
      }
      const res = Sim.moveSorter(s, State.sorterStart.tx, State.sorterStart.ty, tx, ty);
      if (!res.ok) {
        SFX.play('error');
        UI.toast(res.reason);
        return;
      }
      State.sorterStart = null;
      State.movingSorterId = null;
      UI.setTool('inspect');
      State.selectedSorterId = s.id;
      State.selectedId = null;
      SFX.play('place');
      UI.renderInspector();
      UI.toast(`${BUILDINGS[s.type]?.name || 'Sorter'} déplacé.`);
      return;
    }

    UI.setTool('inspect');
  },

  canReorientAnchorBelt(ent) {
    if (!ent || !isBeltType(ent.type)) return false;
    const k = keyXY(ent.x, ent.y);
    if (this.dragPlacedKeys.has(k)) return true;
    const fx = ent.x + DX[ent.dir];
    const fy = ent.y + DY[ent.dir];
    const ahead = Sim.getAt(fx, fy);
    if (ahead && (isBeltType(ahead.type) || ahead.type === 'bridge' || ahead.type === 'splitter')) return false;
    const agid = State.ghostGrid.get(keyXY(fx, fy));
    const ag = agid ? State.ghosts.get(agid) : null;
    if (ag && (isBeltType(ag.type) || ag.type === 'bridge' || ag.type === 'splitter')) return false;
    return true;
  },

  handleBeltMouseDown(tx, ty, UI) {
    // 1st click: set start anchor WITHOUT placing a ghost yet (drones wait until 2 points are validated!)
    // Exception: clicking an existing lower-tier belt or bridge upgrades it immediately (works for both 1-click and drag!)
    if (!State.beltAnchor) {
      const ex = Sim.getAt(tx, ty);
      const gid = State.ghostGrid.get(keyXY(tx, ty));
      const exG = gid ? State.ghosts.get(gid) : null;
      const isUpgradeStart = !exG && isInPlaceUpgrade(State.tool, tx, ty);
      if (isUpgradeStart) {
        const ok = Sim.placeGhost(State.tool, tx, ty, State.toolDir);
        if (ok) {
          this.building = true;
          this.lastTile = { tx, ty };
          this.dragPlacedKeys.clear();
          this.dragPlacedKeys.add(keyXY(tx, ty));
          State.beltAnchor = { tx, ty, pending: false, fromUpgrade: true };
          SFX.play('place');
          UI.triggerTutorial('tut_drones');
        } else {
          SFX.play('error');
        }
        return;
      }
      const existingBelt = (ex && isBeltType(ex.type)) || (exG && isBeltType(exG.type));
      const canStart = existingBelt || Sim.canPlace(State.tool, tx, ty, State.toolDir);
      if (canStart) {
        this.building = true;
        this.lastTile = { tx, ty };
        this.dragPlacedKeys.clear();
        State.beltAnchor = { tx, ty, pending: !existingBelt };
        SFX.play('click');
      } else {
        SFX.play('error');
      }
      return;
    }

    // Subsequent click: validate 2nd point, place full L-path from beltAnchor -> (tx, ty), and chain!
    const start = State.beltAnchor;
    if (start.tx === tx && start.ty === ty) {
      // Clicking the same pending tile a 2nd time places a single 1-tile belt
      if (start.pending) {
        const ok = Sim.placeGhost(State.tool, tx, ty, State.toolDir);
        if (ok) {
          this.dragPlacedKeys.add(keyXY(tx, ty));
          start.pending = false;
          SFX.play('place');
          UI.triggerTutorial('tut_drones');
        }
      }
      return;
    }

    const path = computeBeltPath(start.tx, start.ty, tx, ty, State.beltPathAxis, State.toolDir);
    let placedCount = 0;
    let lastValid = start;

    beginUndoBatch(isWallType(State.tool) ? 'Ligne de murs' : 'Ligne de tapis');
    try {
      for (let i = 0; i < path.length; i++) {
        const step = path[i];
        if (i === 0) {
          const k0 = keyXY(step.tx, step.ty);
          const gid0 = State.ghostGrid.get(k0);
          const g0 = gid0 ? State.ghosts.get(gid0) : null;
          const e0 = Sim.getAt(step.tx, step.ty);
          if (g0 && isBeltType(g0.type)) {
            if (!g0.attachBeltToSorter && !g0.upgradeUnderBelt) g0.dir = step.dir;
          } else if (e0 && isBeltType(e0.type)) {
            if (this.canReorientAnchorBelt(e0)) e0.dir = step.dir;
          } else {
            // Anchor was pending (no ghost placed on 1st click): place it NOW with the exact validated direction!
            const ok0 = Sim.placeGhost(State.tool, step.tx, step.ty, step.dir);
            if (ok0) {
              placedCount++;
              this.dragPlacedKeys.add(k0);
              lastValid = { tx: step.tx, ty: step.ty };
            }
          }
          continue;
        }

        State.toolDir = step.dir;
        const ok = Sim.placeGhost(State.tool, step.tx, step.ty, step.dir);
        if (ok) {
          placedCount++;
          this.dragPlacedKeys.add(keyXY(step.tx, step.ty));
          lastValid = { tx: step.tx, ty: step.ty };
        } else {
          // If tile already has a belt/ghost belt, allow chaining through/onto it
          const ex = Sim.getAt(step.tx, step.ty);
          const gid = State.ghostGrid.get(keyXY(step.tx, step.ty));
          const exG = gid ? State.ghosts.get(gid) : null;
          if ((ex && isBeltType(ex.type)) || (exG && isBeltType(exG.type))) {
            lastValid = { tx: step.tx, ty: step.ty };
          }
        }
      }
    } finally {
      endUndoBatch();
    }

    // Advance anchor to the clicked end tile so player can keep clicking indefinitely!
    State.beltAnchor = { tx: lastValid.tx, ty: lastValid.ty, pending: false };
    this.lastTile = { tx: lastValid.tx, ty: lastValid.ty };

    if (placedCount > 0) {
      SFX.play('place');
      UI.triggerTutorial('tut_drones');
      const def = BUILDINGS[State.tool];
      if (def && !Sim.findNearestStorageWith(lastValid.tx + 0.5, lastValid.ty + 0.5, def.cost)) {
        const missing = Sim.getMissingCost(def.cost);
        if (missing.length) {
          const msg = missing.map(m => `${ITEMS[m.id].sym} (${m.have}/${m.need})`).join(', ');
          UI.toast(`Chantier en attente — manque en stock : ${msg}`);
        }
      }
    } else {
      SFX.play('error');
    }
  },

  reorientDraggedBelt(tx, ty, newDir) {
    const k = keyXY(tx, ty);
    const gid = State.ghostGrid.get(k);
    if (gid) {
      const g = State.ghosts.get(gid);
      if (g && isBeltType(g.type) && !g.attachBeltToSorter && !g.upgradeUnderBelt) {
        g.dir = newDir;
      }
      return;
    }
    const ent = Sim.getAt(tx, ty);
    if (ent && isBeltType(ent.type) && this.canReorientAnchorBelt(ent)) {
      ent.dir = newDir;
    }
  },

  dragBeltTo(targetX, targetY, UI) {
    let cx = this.lastTile.tx;
    let cy = this.lastTile.ty;
    let guard = 0;

    while ((cx !== targetX || cy !== targetY) && guard++ < 64) {
      const dx = targetX - cx;
      const dy = targetY - cy;
      let stepX = 0;
      let stepY = 0;
      let stepDir = State.toolDir;

      if (Math.abs(dx) >= Math.abs(dy)) {
        stepX = Math.sign(dx);
        stepDir = stepX > 0 ? 1 : 3;
      } else {
        stepY = Math.sign(dy);
        stepDir = stepY > 0 ? 2 : 0;
      }

      // If start anchor was still pending (1st click without ghost), place it now with exact stepDir!
      if (State.beltAnchor?.pending && cx === State.beltAnchor.tx && cy === State.beltAnchor.ty) {
        const ok0 = Sim.placeGhost(State.tool, cx, cy, stepDir);
        if (ok0) {
          this.dragPlacedKeys.add(keyXY(cx, cy));
          SFX.play('place');
          UI.triggerTutorial('tut_drones');
        }
        State.beltAnchor.pending = false;
      } else {
        // Turn the previous belt tile (corner or start tile) toward the new step direction
        this.reorientDraggedBelt(cx, cy, stepDir);
      }

      cx += stepX;
      cy += stepY;
      State.toolDir = stepDir;
      this.lastTile = { tx: cx, ty: cy };
      if (State.beltAnchor) State.beltAnchor = { tx: cx, ty: cy, pending: false };
      this.primaryClick(cx, cy, true, UI);
    }
  },

  handleSorterMouseDown(tx, ty, UI, shiftKey = false) {
    if (!State.sorterStart) {
      const src = Sim.getSorterEndpointAt(tx, ty, true);
      if (Sim.isSorterEndpoint(src)) {
        State.sorterStart = { tx, ty, filter: null };
        this.sorterJustStarted = true;
      } else {
        UI.toast('Cliquez d\'abord sur un bâtiment ou un tapis (départ).');
      }
      return;
    }

    if (State.sorterStart.tx === tx && State.sorterStart.ty === ty) {
      State.sorterStart = null;
      return;
    }

    this.finishSorterPlacement(tx, ty, UI, shiftKey);
  },

  finishSorterPlacement(tx, ty, UI, openPicker = false) {
    const start = State.sorterStart;
    if (!start) return;
    const ep = Sim.snapSorterEndpoints(start.tx, start.ty, tx, ty, true);
    const check = Sim.validateSorterSpan(State.tool, ep.fromX, ep.fromY, ep.toX, ep.toY, true);
    if (!check.ok) {
      UI.toast(check.reason);
      return;
    }
    State.sorterStart = null;
    // In-place MK upgrade keeps existing filter without prompting again
    if (check.upgradeFrom) {
      const placed = Sim.placeSorterGhost(State.tool, ep.fromX, ep.fromY, ep.toX, ep.toY, check.upgradeFrom.filter || null);
      if (placed) {
        SFX.play('place');
        UI.toast(`Amélioration ${BUILDINGS[State.tool].name} planifiée.`);
      }
      return;
    }
    // Hold Shift to open the explicit resource filter picker; otherwise place immediately (zero double validation!)
    if (openPicker) {
      UI.openSorterPicker({
        type: State.tool,
        fromX: ep.fromX,
        fromY: ep.fromY,
        toX: ep.toX,
        toY: ep.toY,
        dir: check.dir
      });
      return;
    }
    // Default: NO filter unless the player cycled one with [Tab] (or opened Shift picker)
    const chosenFilter = start.filter || null;
    const placed = Sim.placeSorterGhost(State.tool, ep.fromX, ep.fromY, ep.toX, ep.toY, chosenFilter);
    if (placed) {
      SFX.play('place');
      UI.triggerTutorial('tut_drones');
    }
  },

  primaryClick(tx, ty, drag, UI, shiftKey = false, wx = tx + 0.5, wy = ty + 0.5) {
    if (State.tool === 'inspect') {
      if (drag) return;
      const sg = Sim.findSorterGhostAtWorldPos(wx, wy);
      if (sg) {
        State.selectedGhostId = sg.id;
        State.selectedId = null;
        State.selectedSorterId = null;
        State.selectedOre = null;
        State.selectedLineIds = null;
        State.craftOpen = false;
        UI.syncButtons();
        UI.renderInspector();
        UI.triggerTutorial('tut_drones');
        return;
      }
      const gid = State.ghostGrid.get(keyXY(tx, ty));
      if (gid && State.ghosts.has(gid)) {
        State.selectedGhostId = gid;
        State.selectedId = null;
        State.selectedSorterId = null;
        State.selectedOre = null;
        State.selectedLineIds = null;
        State.craftOpen = false;
        UI.syncButtons();
        UI.renderInspector();
        UI.triggerTutorial('tut_drones');
        return;
      }
      const hitSorter = Sim.findSorterAtWorldPos(wx, wy);
      if (hitSorter && shiftKey) {
        // Promote any single selection into multi-selection, then toggle this sorter
        if (State.selectedId) {
          const prevE = State.entities.get(State.selectedId);
          if (prevE && prevE.type !== 'hub' && !State.multiSelIds.includes(prevE.id)) State.multiSelIds.push(prevE.id);
          State.selectedId = null;
        }
        if (State.selectedSorterId && !State.multiSelSorterIds.includes(State.selectedSorterId)) {
          State.multiSelSorterIds.push(State.selectedSorterId);
          State.selectedSorterId = null;
        }
        const idx = State.multiSelSorterIds.indexOf(hitSorter.id);
        if (idx >= 0) State.multiSelSorterIds.splice(idx, 1);
        else State.multiSelSorterIds.push(hitSorter.id);
        State.selectedGhostId = null;
        State.selectedOre = null;
        State.selectedLineIds = null;
        State.craftOpen = false;
        SFX.play('click');
        UI.syncButtons();
        UI.renderInspector();
        return;
      }
      if (hitSorter && !shiftKey) {
        State.selectedSorterId = hitSorter.id;
        State.selectedId = null;
        State.selectedGhostId = null;
        State.selectedOre = null;
        State.selectedLineIds = null;
        State.multiSelIds = [];
        State.multiSelSorterIds = [];
        State.craftOpen = false;
        UI.syncButtons();
        UI.renderInspector();
        UI.triggerTutorial('tut_sorter');
        return;
      }
      const e = Sim.getAt(tx, ty);
      if (e && shiftKey) {
        // Shift+Click on a belt when no multi-selection exists yet -> select whole belt line!
        if (Sim.getBeltLaneInfo(e) && !State.multiSelIds.length && !State.selectedId) {
          const line = Sim.collectBeltLineEntities(e);
          State.selectedLineIds = line.map(x => x.id);
          State.selectedId = null;
          State.selectedSorterId = null;
          State.selectedGhostId = null;
          State.selectedOre = null;
          State.multiSelIds = [];
          State.multiSelSorterIds = [];
          State.craftOpen = false;
          SFX.play('click');
          UI.syncButtons();
          UI.renderInspector();
          UI.triggerTutorial('tut_belt_line');
          return;
        }
        if (e.type !== 'hub') {
          // Promote existing single/line selection into multi-selection, then toggle `e`
          if (State.selectedLineIds?.length) {
            for (const lid of State.selectedLineIds) {
              if (!State.multiSelIds.includes(lid)) State.multiSelIds.push(lid);
            }
            State.selectedLineIds = null;
          }
          if (State.selectedId) {
            const prevE = State.entities.get(State.selectedId);
            if (prevE && prevE.type !== 'hub' && !State.multiSelIds.includes(prevE.id)) State.multiSelIds.push(prevE.id);
            State.selectedId = null;
          }
          if (State.selectedSorterId) {
            if (!State.multiSelSorterIds.includes(State.selectedSorterId)) State.multiSelSorterIds.push(State.selectedSorterId);
            State.selectedSorterId = null;
          }
          const idx = State.multiSelIds.indexOf(e.id);
          if (idx >= 0) State.multiSelIds.splice(idx, 1);
          else State.multiSelIds.push(e.id);
          State.selectedGhostId = null;
          State.selectedOre = null;
          State.craftOpen = false;
          SFX.play('click');
          UI.syncButtons();
          UI.renderInspector();
          return;
        }
      }
      if (e) {
        State.selectedId = e.id;
        State.selectedSorterId = null;
        State.selectedGhostId = null;
        State.selectedOre = null;
        State.selectedAnomalyId = null;
        State.selectedLineIds = null;
        State.multiSelIds = [];
        State.multiSelSorterIds = [];
        State.craftOpen = false;
        UI.syncButtons();
        UI.renderInspector();
        if (e.type === 'hub') UI.triggerTutorial('tut_handcraft');
        else if (isBeltType(e.type) || e.type === 'bridge' || e.type === 'splitter') UI.triggerTutorial('tut_belt_line');
        else if (isExtractorType(e.type)) UI.triggerTutorial('tut_miner');
        else if (BUILDINGS[e.type]?.family === 'furnace') UI.triggerTutorial('tut_furnace');
        else if (BUILDINGS[e.type]?.family === 'assembler' || BUILDINGS[e.type]?.family === 'chemplant') UI.triggerTutorial('tut_assembler');
        else if (e.type === 'silo') UI.triggerTutorial('tut_silo');
        else if (e.type === 'orbital_hub') UI.triggerTutorial('tut_orbital_hub');
        else if (e.type === 'radiator') UI.triggerTutorial('tut_heat');
        else if (e.type === 'pylon' || e.type === 'wind' || e.type === 'coalgen' || e.type === 'solar' || e.type === 'accumulator' || e.type === 'geothermal' || e.type === 'nuclear') UI.triggerTutorial('tut_power');
      } else if (State.ores.has(keyXY(tx, ty))) {
        State.selectedId = null;
        State.selectedSorterId = null;
        State.selectedGhostId = null;
        State.selectedOre = { tx, ty };
        State.selectedLineIds = null;
        State.multiSelIds = [];
        State.multiSelSorterIds = [];
        State.craftOpen = false;
        UI.syncButtons();
        UI.renderInspector();
        UI.triggerTutorial('tut_ore_mine');
        const ore = State.ores.get(keyXY(tx, ty));
        if (ore?.type === 'si') UI.triggerTutorial('tut_res_si');
        else if (ore?.type === 'h2o') UI.triggerTutorial('tut_res_h2o');
        else if (ore?.type === 'oil') UI.triggerTutorial('tut_res_oil');
      } else if (findAnomalyAt(tx, ty)) {
        const anom = findAnomalyAt(tx, ty);
        State.selectedId = null;
        State.selectedSorterId = null;
        State.selectedGhostId = null;
        State.selectedOre = null;
        State.selectedAnomalyId = anom.id;
        State.selectedLineIds = null;
        State.multiSelIds = [];
        State.multiSelSorterIds = [];
        State.craftOpen = false;
        SFX.play('click');
        UI.syncButtons();
        UI.renderInspector();
      } else {
        State.selectedId = null;
        State.selectedSorterId = null;
        State.selectedGhostId = null;
        State.selectedOre = null;
        State.selectedAnomalyId = null;
        State.selectedLineIds = null;
        State.multiSelIds = [];
        State.multiSelSorterIds = [];
        State.craftOpen = false;
        UI.syncButtons();
        UI.closeInspector();
      }
    } else if (State.tool === 'decon') {
      const sg = Sim.findSorterGhostAtWorldPos(wx, wy);
      if (sg) {
        recordHistoryOp({
          kind: 'cancel_ghost', isSorterGhost: true, type: sg.type,
          fromX: sg.fromX, fromY: sg.fromY, toX: sg.toX, toY: sg.toY, filter: sg.bpFilter || null
        }, 'Annulation chantier Sorter');
        Sim.cancelGhost(sg);
        return;
      }
      const hitSorter = Sim.findSorterAtWorldPos(wx, wy);
      if (hitSorter) {
        if (!hitSorter.deconReq) {
          hitSorter.deconReq = true;
          recordHistoryOp({
            kind: 'decon_sorter', sorterId: hitSorter.id, type: hitSorter.type,
            fromX: hitSorter.fromX, fromY: hitSorter.fromY, toX: hitSorter.toX, toY: hitSorter.toY,
            filter: hitSorter.filter || null
          }, 'Démolition Sorter');
        }
        return;
      }
      const gid = State.ghostGrid.get(keyXY(tx, ty));
      if (gid) {
        const g = State.ghosts.get(gid);
        if (shiftKey && g && isBeltType(g.type)) {
          const n = Sim.cancelConnectedBeltGhosts(g);
          if (n > 1) UI.toast(`${n} chantiers de tapis annulés.`);
        } else if (g) {
          recordHistoryOp({
            kind: 'cancel_ghost', isSorterGhost: false, type: g.type,
            x: g.x, y: g.y, dir: g.dir, bpMeta: g.bpMeta || null
          }, `Annulation chantier ${BUILDINGS[g.type]?.name || g.type}`);
          Sim.cancelGhost(g);
        }
        return;
      }
      const e = Sim.getAt(tx, ty);
      if (e && e.type !== 'hub') {
        if (shiftKey && Sim.getBeltLaneInfo(e)) {
          const line = Sim.collectBeltLineEntities(e);
          beginUndoBatch('Démolition ligne de tapis');
          for (const item of line) {
            if (!item.deconReq && item.type !== 'hub') {
              recordHistoryOp({
                kind: 'decon_entity', entityId: item.id, type: item.type,
                x: item.x, y: item.y, dir: item.dir || 0, bpMeta: captureEntityBpMeta(item)
              });
            }
          }
          const n = Sim.deconLine(line.map(x => x.id));
          endUndoBatch();
          if (n > 0) UI.toast(`Démolition marquée sur toute la ligne (${n} cases).`);
        } else if (!e.deconReq) {
          e.deconReq = true;
          recordHistoryOp({
            kind: 'decon_entity', entityId: e.id, type: e.type,
            x: e.x, y: e.y, dir: e.dir || 0, bpMeta: captureEntityBpMeta(e)
          }, `Démolition ${BUILDINGS[e.type]?.name || e.type}`);
        }
      }
    } else {
      const placed = Sim.placeGhost(State.tool, tx, ty, State.toolDir);
      if (placed) {
        SFX.play('place');
        UI.triggerTutorial('tut_drones');
        if (isBeltType(State.tool)) this.dragPlacedKeys.add(keyXY(tx, ty));
        if (!drag) {
          const def = BUILDINGS[State.tool];
          if (def && !Sim.findNearestStorageWith(tx + def.size / 2, ty + def.size / 2, def.cost)) {
            const missing = Sim.getMissingCost(def.cost);
            if (missing.length) {
              const msg = missing.map(m => `${ITEMS[m.id].sym} (${m.have}/${m.need})`).join(', ');
              UI.toast(`Chantier en attente — manque en stock : ${msg}`);
            }
          } else if (def && def.powerMW > 0 && !isFootprintCoveredByPower(tx, ty, def.size)) {
            UI.toast(`⚡ ${def.name} hors réseau électrique — pose un Pylône relié au Hub ([E]) !`);
            UI.triggerTutorial('tut_power', { urgent: true });
          }
        }
      } else if (!drag && isExtractorType(State.tool)) {
        let foundSolid = false;
        let foundLiquid = false;
        for (let dy = 0; dy < 2; dy++) {
          for (let dx = 0; dx < 2; dx++) {
            const o = State.ores.get(keyXY(tx + dx, ty + dy));
            if (o) {
              if (isLiquidResource(o.type)) foundLiquid = true;
              else foundSolid = true;
            }
          }
        }
        if (isMinerType(State.tool) && foundLiquid && !foundSolid) {
          SFX.play('error');
          UI.toast('Utilise une Pompe (cat. 2) pour extraire les liquides (Eau / Pétrole) !');
        } else if (isPumpType(State.tool) && foundSolid && !foundLiquid) {
          SFX.play('error');
          UI.toast('La Pompe ne s\'installe que sur un liquide (Eau ou Pétrole) — utilise une Foreuse pour ce minerai.');
        }
      }
    }
  },

  updateCam(dt) {
    const s = (18 / Cam.zoom) * dt;
    if (this.keys.has('z') || this.keys.has('w') || this.keys.has('arrowup')) Cam.y -= s;
    if (this.keys.has('s') || this.keys.has('arrowdown')) Cam.y += s;
    if (this.keys.has('q') || this.keys.has('a') || this.keys.has('arrowleft')) Cam.x -= s;
    if (this.keys.has('d') || this.keys.has('arrowright')) Cam.x += s;
    const camDist = Math.hypot(Cam.x, Cam.y);
    const maxCamR = WORLD_R + 14;
    if (camDist > maxCamR) {
      const k = maxCamR / camDist;
      Cam.x *= k;
      Cam.y *= k;
    }
  }
};
