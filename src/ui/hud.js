import { ITEMS } from '../data/items.js?v=119';
import { BUILDINGS, getFamily } from '../data/buildings.js?v=119';
import { TECH_TREE } from '../data/techTree.js?v=119';
import { State } from '../core/state.js?v=119';
import {
  getActivePlanet, getGlobalHubCount, getSystemDysonMW, getSpaceVisionLevel, getPlanetDayState
} from '../core/planets.js?v=119';
import { Sim } from '../sim/simulation.js?v=119';
import { getBuildingSpeedSummary } from '../sim/metrics.js?v=119';
import { getSystemDysonReceiverStats } from '../sim/powerGrid.js?v=119';
import { collectEmpireAlerts } from '../sim/alerts.js?v=119';
import { collectStockSummary, togglePinnedItem } from '../sim/stockSummary.js?v=119';
import { checkAchievements } from '../sim/achievements.js?v=119';
import { hasReadyContract } from '../sim/contracts.js?v=119';
import { hasFundableMegaProject } from '../sim/megaprojects.js?v=119';
import { Atlas } from '../render/atlas.js?v=119';
import { canvas } from '../render/camera.js?v=119';
import { SFX } from '../audio/sfx.js?v=119';
import { Music } from '../audio/music.js?v=119';
import { triggerTutorial, checkPassiveTutorials } from './tutorials.js?v=119';
import { renderStockPanel, isStockPanelOpen } from './stockModal.js?v=119';
import { morphInnerHtml } from './domMorph.js?v=119';
import { renderItemIcon, renderItemBadge } from './itemIcon.js?v=119';

export function toast(msg) {
  const box = document.getElementById('toast-box');
  const d = document.createElement('div');
  d.className = 'toast';
  d.textContent = msg;
  box.appendChild(d);
  setTimeout(() => d.remove(), 3000);
}

export function closeModals() {
  document.querySelectorAll('.modal-backdrop').forEach(m => m.classList.remove('open'));
  document.querySelectorAll('.hud-dropdown-wrap.open').forEach(w => w.classList.remove('open'));
}

export function syncButtons() {
  document.getElementById('btn-craft').classList.toggle('active', State.craftOpen);
  document.getElementById('btn-elec').classList.toggle('active', State.elecOverlay);
  document.getElementById('btn-heat').classList.toggle('active', State.heatOverlay);
  document.getElementById('btn-bottleneck')?.classList.toggle('active', Boolean(State.bottleneckOverlay));
  document.getElementById('btn-defense')?.classList.toggle('active', Boolean(State.defenseOverlay));
  const layersBtn = document.getElementById('btn-layers');
  if (layersBtn) {
    const activeCount = [State.elecOverlay, State.heatOverlay, State.bottleneckOverlay, State.defenseOverlay, State.zonesOverlay].filter(Boolean).length;
    layersBtn.classList.toggle('active', activeCount > 0);
    layersBtn.textContent = activeCount > 0 ? `Calques (${activeCount}) ▾` : 'Calques ▾';
  }
  const ctDot = document.getElementById('contracts-dot');
  if (ctDot) ctDot.style.display = (hasReadyContract() || hasFundableMegaProject()) ? 'inline-block' : 'none';
  const zBtn = document.getElementById('btn-zones');
  if (zBtn) {
    const zOpen = Boolean(document.getElementById('zones-panel')?.classList.contains('open'));
    zBtn.classList.toggle('active', Boolean(State.zonesOverlay) || zOpen);
  }
  if (canvas && canvas.style) {
    canvas.style.cursor = State.zonePaintMode ? 'crosshair' : '';
  }
  document.getElementById('btn-alt').classList.toggle('active', State.altMode);
  const spd = State.simSpeed ?? 1;
  document.getElementById('btn-speed-0')?.classList.toggle('active', spd === 0);
  document.getElementById('btn-speed-1')?.classList.toggle('active', spd === 1);
  document.getElementById('btn-speed-2')?.classList.toggle('active', spd === 2);
  const musicBtn = document.getElementById('btn-music');
  if (musicBtn) {
    const mMuted = Music.isMuted();
    musicBtn.textContent = mMuted ? 'Musique : OFF' : 'Musique';
    musicBtn.classList.toggle('active', !mMuted);
  }
  const sfxBtn = document.getElementById('btn-sfx');
  if (sfxBtn) {
    const muted = SFX.isMuted();
    sfxBtn.textContent = muted ? 'Muet' : 'Son';
    sfxBtn.classList.toggle('active', !muted);
  }
  const stockChip = document.getElementById('chip-stock');
  if (stockChip) stockChip.classList.toggle('active', isStockPanelOpen());
}

export function getCatItems(cat) {
  if (cat === 1) {
    return [
      { group: 'belt',   label: 'Tapis',  key: '1', tiers: [BUILDINGS.belt1, BUILDINGS.belt2, BUILDINGS.belt3] },
      { group: 'sorter', label: 'Sorter', key: '2', tiers: [BUILDINGS.sorter1, BUILDINGS.sorter2, BUILDINGS.sorter3] },
      { ...BUILDINGS.splitter, key: '3' }
    ];
  }
  if (cat === 2) {
    return [
      { group: 'miner',     label: 'Foreuse',    key: '1', tiers: [BUILDINGS.miner, BUILDINGS.miner2, BUILDINGS.miner3, BUILDINGS.miner4] },
      { group: 'pump',      label: 'Pompe',      key: '2', tiers: [BUILDINGS.pump, BUILDINGS.pump2, BUILDINGS.pump3, BUILDINGS.pump4] },
      { group: 'furnace',   label: 'Fonderie',   key: '3', tiers: [BUILDINGS.furnace, BUILDINGS.furnace2, BUILDINGS.furnace3, BUILDINGS.furnace4] },
      { group: 'assembler', label: 'Assembleur', key: '4', tiers: [BUILDINGS.assembler, BUILDINGS.assembler2, BUILDINGS.assembler3, BUILDINGS.assembler4] },
      { group: 'chemplant', label: 'Chimique',   key: '5', tiers: [BUILDINGS.chemplant, BUILDINGS.chemplant2, BUILDINGS.chemplant3, BUILDINGS.chemplant4] },
      { ...BUILDINGS.beacon, key: '6' }
    ];
  }
  if (cat === 3) {
    return [
      { ...BUILDINGS.pylon,       key: '1' },
      { ...BUILDINGS.wind,        key: '2' },
      { ...BUILDINGS.coalgen,     key: '3' },
      { ...BUILDINGS.solar,       key: '4' },
      { ...BUILDINGS.accumulator, key: '5' },
      { ...BUILDINGS.geothermal,  key: '6' },
      { ...BUILDINGS.nuclear,     key: '7' },
      { ...BUILDINGS.radiator,    key: '8' },
      { ...BUILDINGS.dyson_receiver, key: '9' }
    ];
  }
  if (cat === 5) {
    return [
      { group: 'wall', label: 'Mur Blindé', key: '1', tiers: [BUILDINGS.wall, BUILDINGS.wall2] },
      { ...BUILDINGS.turret_gun, key: '2' },
      { ...BUILDINGS.turret_laser, key: '3' },
      { ...BUILDINGS.turret_cryo, key: '4' },
      { ...BUILDINGS.turret_plasma, key: '5' },
      { ...BUILDINGS.shield_gen, key: '6' },
      { ...BUILDINGS.combat_hangar, key: '7' }
    ];
  }
  return [
    { ...BUILDINGS.silo, key: '1' },
    { ...BUILDINGS.orbital_hub, key: '2' },
    { id: 'blueprints', name: 'Plans', key: 'L', unlocked: true },
    { id: 'inspect', name: 'Inspecter', key: 'Échap', unlocked: true },
    { id: 'decon',   name: 'Démolir',   key: 'X',     unlocked: true }
  ];
}

function getActiveVariant(entry) {
  if (!entry.tiers) return entry;
  const preferredId = State.tierChoice[entry.group];
  const preferred = entry.tiers.find(t => t.id === preferredId && t.unlocked);
  if (preferred) return preferred;
  const firstUnlocked = entry.tiers.find(t => t.unlocked);
  return firstUnlocked || entry.tiers[0];
}

export function setCat(c) {
  State.dockCat = c;
  State.openTierFamily = null;
  State.sorterStart = null;
  State.beltAnchor = null;
  State.movingEntityId = null;
  State.movingSorterId = null;
  triggerTutorial('tut_dock');
  renderDock();
}

export function setTool(t, keepPopover = false) {
  State.tool = t;
  State.sorterStart = null;
  State.beltAnchor = null;
  if (t !== 'move') {
    State.movingEntityId = null;
    State.movingSorterId = null;
  }
  const fam = getFamily(t);
  if (State.tierChoice && fam in State.tierChoice) {
    State.tierChoice[fam] = t;
  }
  if (!keepPopover) State.openTierFamily = null;
  canvas.style.cursor = t === 'inspect' ? 'default' : 'crosshair';
  if (t !== 'inspect') {
    triggerTutorial('tut_dock');
    if (fam === 'belt' || fam === 'bridge') triggerTutorial('tut_belt');
    else if (fam === 'splitter') triggerTutorial('tut_splitter');
    else if (fam === 'sorter') triggerTutorial('tut_sorter');
    else if (fam === 'miner' || fam === 'pump') triggerTutorial('tut_miner');
    else if (fam === 'furnace') triggerTutorial('tut_furnace');
    else if (fam === 'assembler' || fam === 'chemplant') triggerTutorial('tut_assembler');
    else if (fam === 'pylon' || fam === 'wind' || fam === 'coalgen' || fam === 'solar' || fam === 'accumulator' || fam === 'geothermal' || fam === 'nuclear') triggerTutorial('tut_power');
    else if (fam === 'radiator') triggerTutorial('tut_heat');
    else if (fam === 'silo') triggerTutorial('tut_silo');
    else if (fam === 'orbital_hub') triggerTutorial('tut_orbital_hub');
    else if (t === 'decon') triggerTutorial('tut_drones');
  }
  renderDock();
}

export function closeTierPopover() {
  if (!State.openTierFamily) return;
  State.openTierFamily = null;
  renderDock();
}

export function selectDockIndex(idx) {
  const visible = getCatItems(State.dockCat).filter(entry =>
    entry.tiers ? entry.tiers.some(t => t.unlocked) : Boolean(entry.unlocked)
  );
  const entry = visible[idx];
  if (!entry) return;
  if (!entry.tiers) {
    if (entry.unlocked) setTool(entry.id);
    return;
  }
  const unlockedTiers = entry.tiers.filter(t => t.unlocked);
  if (!unlockedTiers.length) return;
  const curIdx = unlockedTiers.findIndex(t => t.id === State.tool);
  if (curIdx >= 0 && unlockedTiers.length > 1) {
    // Pressing the same hotkey cycles through unlocked MK tiers
    const next = unlockedTiers[(curIdx + 1) % unlockedTiers.length];
    setTool(next.id, false);
  } else {
    const active = getActiveVariant(entry);
    setTool(active.id, false);
  }
}

function drawIconOnCanvas(cv, texKey) {
  const c = cv.getContext('2d');
  c.imageSmoothingEnabled = false;
  const spr = Atlas.tex[texKey];
  if (spr) c.drawImage(spr, 0, 0);
}

export function renderDock() {
  const cats = [
    { id: 1, name: '1. Logistique' },
    { id: 2, name: '2. Production' },
    { id: 3, name: '3. Énergie & Thermique' },
    { id: 4, name: '4. Stockage & Outils' },
    { id: 5, name: '5. Défense' }
  ];

  const catWrap = document.getElementById('dock-cats');
  catWrap.innerHTML = '';
  for (const c of cats) {
    const btn = document.createElement('button');
    btn.className = `cat-btn${State.dockCat === c.id ? ' active' : ''}`;
    btn.textContent = c.name;
    btn.onclick = () => setCat(c.id);
    catWrap.appendChild(btn);
  }

  const wrap = document.getElementById('dock-items');
  wrap.innerHTML = '';

  const visibleEntries = getCatItems(State.dockCat).filter(entry => {
    if (entry.tiers) return entry.tiers.some(t => t.unlocked);
    return Boolean(entry.unlocked);
  });

  visibleEntries.forEach((entry, visIdx) => {
    const slotWrap = document.createElement('div');
    slotWrap.className = 'dock-slot-wrap';

    const it = getActiveVariant(entry);
    const isGroup = Boolean(entry.tiers);
    const unlockedTiers = isGroup ? entry.tiers.filter(t => t.unlocked) : null;
    const hasMultipleTiers = isGroup && unlockedTiers.length > 1;
    const isSelected = isGroup
      ? entry.tiers.some(t => t.id === State.tool)
      : State.tool === it.id;

    const b = document.createElement('button');
    b.className = 'dock-slot' + (isSelected ? ' active' : '');
    const spdTxt = BUILDINGS[it.id] ? getBuildingSpeedSummary(it.id) : '';
    const costTxt = it.cost && Object.keys(it.cost).length
      ? ' — Coût : ' + Object.entries(it.cost).map(([k, q]) => `${q} ${ITEMS[k]?.sym || k}`).join(', ')
      : '';
    const rateTxt = spdTxt ? ` (${spdTxt})` : '';
    const keyLabel = (it.id === 'inspect' || it.id === 'decon' || it.id === 'blueprints') ? entry.key : String(visIdx + 1);
    b.title = `${it.name}${rateTxt}${costTxt}${hasMultipleTiers ? ' — Cliquer pour choisir le niveau MK' : ''}`;

    const arrowHtml = hasMultipleTiers ? '<span class="slot-tier-arrow">▲</span>' : '';
    b.innerHTML = `<span class="slot-key">${keyLabel}</span>${arrowHtml}<canvas class="slot-canvas" width="32" height="32"></canvas><span class="slot-name">${it.name}</span>${spdTxt ? `<span class="slot-rate">${spdTxt}</span>` : ''}`;
    if (it.id === 'blueprints') {
      const c = b.querySelector('canvas').getContext('2d');
      c.strokeStyle = '#7cd2f5';
      c.fillStyle = 'rgba(124, 210, 245, 0.16)';
      c.lineWidth = 2;
      c.fillRect(5, 5, 22, 22);
      c.strokeRect(5, 5, 22, 22);
      c.lineWidth = 1.5;
      c.strokeRect(9, 9, 6, 6);
      c.strokeRect(17, 17, 6, 6);
      c.beginPath(); c.moveTo(15, 12); c.lineTo(20, 12); c.lineTo(20, 17); c.stroke();
    } else {
      drawIconOnCanvas(b.querySelector('canvas'), 'icon_' + it.id);
    }

    b.onclick = ev => {
      ev.stopPropagation();
      if (it.id === 'blueprints') {
        window.dispatchEvent(new CustomEvent('open-blueprints-modal'));
        return;
      }
      if (hasMultipleTiers) {
        const opening = State.openTierFamily !== entry.group;
        State.openTierFamily = opening ? entry.group : null;
        setTool(it.id, opening);
      } else {
        setTool(it.id, false);
      }
    };
    slotWrap.appendChild(b);

    // Render vertical MK tier popover right above this slot (ONLY unlocked tiers!)
    if (hasMultipleTiers && State.openTierFamily === entry.group) {
      const pop = document.createElement('div');
      pop.className = 'tier-popover';
      pop.onclick = ev => ev.stopPropagation();

      for (const tier of unlockedTiers) {
        const opt = document.createElement('button');
        opt.className = 'tier-opt' + (State.tool === tier.id ? ' active' : '');
        const tSpd = getBuildingSpeedSummary(tier.id);
        const tCost = Object.entries(tier.cost || {}).map(([k, q]) => `${q} ${ITEMS[k]?.sym || k}`).join(' · ');
        opt.title = `${tier.name} (${tSpd}) — Coût : ${tCost}`;

        opt.innerHTML = `<canvas class="tier-opt-canvas" width="32" height="32"></canvas>
          <div class="tier-opt-meta">
            <span class="tier-opt-name">${tier.name}</span>
            <span class="tier-opt-rate">${tSpd}</span>
          </div>`;
        drawIconOnCanvas(opt.querySelector('canvas'), 'icon_' + tier.id);

        opt.onclick = () => {
          State.tierChoice[entry.group] = tier.id;
          setTool(tier.id, false);
        };
        pop.appendChild(opt);
      }
      slotWrap.appendChild(pop);
    }

    wrap.appendChild(slotWrap);
  });
}

export function techStatus(t) {
  if (State.unlockedTech[t.id]) return 'unlocked';
  if (!t.prereqs.every(p => State.unlockedTech[p])) return 'locked';
  for (const [k, q] of Object.entries(t.cost)) {
    if (getGlobalHubCount(k) < q) return 'avail';
  }
  return 'ready';
}

function setHtmlIfChanged(id, html) {
  const el = document.getElementById(id);
  if (!el) return;
  morphInnerHtml(el, html);
}

export function initChipPopovers(onOpenUpgrades, onJumpAlert = null, onToggleStock = null) {
  const wraps = Array.from(document.querySelectorAll('.chip-wrap'));
  for (const wrap of wraps) {
    const chip = wrap.querySelector('.chip');
    if (!chip) continue;
    if (wrap.id === 'wrap-stock') {
      chip.onclick = ev => {
        ev.stopPropagation();
        wraps.forEach(w => w.classList.remove('pinned'));
        if (onToggleStock) onToggleStock(null);
      };
      continue;
    }
    chip.onclick = ev => {
      ev.stopPropagation();
      const willPin = !wrap.classList.contains('pinned');
      wraps.forEach(w => w.classList.remove('pinned'));
      if (willPin) wrap.classList.add('pinned');
    };
  }
  document.getElementById('btn-pop-stock-open')?.addEventListener('click', ev => {
    ev.stopPropagation();
    wraps.forEach(w => w.classList.remove('pinned'));
    if (onToggleStock) onToggleStock(null, true);
  });
  document.getElementById('pop-stock-body')?.addEventListener('click', ev => {
    const row = ev.target.closest('[data-pop-stock-item]');
    if (!row) return;
    ev.stopPropagation();
    wraps.forEach(w => w.classList.remove('pinned'));
    if (onToggleStock) onToggleStock(row.dataset.popStockItem, true);
  });
  document.getElementById('btn-pin-res-open')?.addEventListener('click', ev => {
    ev.stopPropagation();
    if (onToggleStock) onToggleStock(null, true);
  });
  document.getElementById('pin-res-list')?.addEventListener('click', ev => {
    const unpinBtn = ev.target.closest('[data-unpin-res]');
    if (unpinBtn) {
      ev.stopPropagation();
      togglePinnedItem(unpinBtn.dataset.unpinRes);
      SFX.play('click');
      renderStockPanel();
      updateHUD();
      return;
    }
    const row = ev.target.closest('[data-pin-res-item]');
    if (row && onToggleStock) {
      ev.stopPropagation();
      onToggleStock(row.dataset.pinResItem, true);
    }
  });
  document.querySelectorAll('[data-open-upgrades]').forEach(btn => {
    btn.onclick = ev => {
      ev.stopPropagation();
      wraps.forEach(w => w.classList.remove('pinned'));
      if (onOpenUpgrades) onOpenUpgrades();
    };
  });
  const popAlerts = document.getElementById('pop-alerts-body');
  if (popAlerts) {
    popAlerts.addEventListener('click', ev => {
      const btn = ev.target.closest('[data-alert-planet]');
      if (!btn) return;
      ev.stopPropagation();
      wraps.forEach(w => w.classList.remove('pinned'));
      if (onJumpAlert) {
        onJumpAlert({
          planetId: btn.dataset.alertPlanet,
          x: Number(btn.dataset.alertX),
          y: Number(btn.dataset.alertY),
          entityId: btn.dataset.alertEnt ? Number(btn.dataset.alertEnt) : null
        });
      }
    });
  }
  window.addEventListener('click', ev => {
    if (!ev.target.closest('.chip-wrap')) {
      wraps.forEach(w => w.classList.remove('pinned'));
    }
  });
}

export function updateHUD(renderInspector) {
  const hub = Sim.getHub();
  if (!hub) return;

  const activePlanet = getActivePlanet();
  const dayState = getPlanetDayState(activePlanet);
  const spaceLvl = getSpaceVisionLevel();
  const pTag = document.getElementById('planet-tag');
  if (pTag && activePlanet) {
    const label = `${activePlanet.name} · ${activePlanet.ambientTemp}°C`;
    if (pTag.textContent !== label) pTag.textContent = label;
    pTag.classList.toggle('space-locked', spaceLvl < 1);
    pTag.title = spaceLvl >= 3
      ? 'Ouvrir la Carte de l\'Univers [M]'
      : spaceLvl === 2
        ? 'Ouvrir la Carte Galactique [M]'
        : spaceLvl === 1
          ? 'Ouvrir le Système Solaire [M]'
          : 'Planète actuelle';
  }
  const cycleChip = document.getElementById('chip-cycle');
  if (cycleChip) {
    const wActive = dayState.weather && dayState.weather.id !== 'clear';
    const shortWeather = {
      meteor_rich: 'Météorite',
      eclipse: 'Éclipse',
      solar_flare: 'Éruption',
      wind_gust: 'Rafales',
      storm: 'Tempête'
    };
    const wShort = wActive ? (shortWeather[dayState.weather.id] || dayState.weather.label.split(' ')[0]) : '';
    const cLabel = wActive ? `${dayState.icon} ${dayState.clockStr} · ${wShort}` : `${dayState.icon} ${dayState.clockStr}`;
    if (cycleChip.textContent !== cLabel) cycleChip.textContent = cLabel;
    cycleChip.classList.toggle('warn', Boolean(wActive && (dayState.weather.solarMult < 0.7 || dayState.weather.tempDelta > 8)));
    const sunPct = Math.round(dayState.solarFactor * 100);
    const windCol = dayState.windNow >= 1.25 ? 'var(--ok)' : dayState.windNow < 0.65 ? 'var(--warn)' : 'var(--text-0)';
    setHtmlIfChanged('pop-cycle-body', `
      <div>Le cycle jour/nuit dépend de la <b>distance à l'étoile</b> (${dayState.sunDistAU} UA) et de la <b>vitesse de rotation</b> de la planète (×${dayState.rotationSpeed}).</div>
      <div class="chip-pop-stats">
        <div class="chip-pop-stat"><span>Phase locale</span><b>${dayState.periodLabel} (${dayState.clockStr})</b></div>
        <div class="chip-pop-stat"><span>Durée d'un jour</span><b>${dayState.dayLengthStr}</b></div>
        <div class="chip-pop-stat"><span>Météo actuelle</span><b style="color:${wActive ? '#7cd2f5' : 'var(--text-0)'}">${dayState.weather.label}${wActive ? ` (${dayState.weatherTimer}s)` : ''}</b></div>
        <div class="chip-pop-stat"><span>Ensoleillement</span><b style="color:${sunPct === 0 ? 'var(--warn)' : 'var(--ok)'}">${sunPct}% (pic ×${dayState.solarMult})</b></div>
        <div class="chip-pop-stat"><span>Efficacité Éolienne</span><b style="color:${windCol}">×${dayState.windNow} (base ×${dayState.windMult})</b></div>
      </div>
      <div class="chip-pop-hint">${wActive ? dayState.weather.desc : 'Les Panneaux Solaires s\'arrêtent la nuit ; couple-les avec des Accumulateurs ou des Éoliennes !'}</div>
    `);
    if (dayState.solarFactor < 0.45 && State.tick > 180) {
      triggerTutorial('tut_day_night');
    }
  }
  const btnSpace = document.getElementById('btn-space');
  if (btnSpace) {
    if (spaceLvl < 1) {
      btnSpace.style.display = 'none';
      const spaceModal = document.getElementById('modal-space');
      if (spaceModal && spaceModal.classList.contains('open')) spaceModal.classList.remove('open');
    } else {
      btnSpace.style.display = '';
      const nextLabel = spaceLvl >= 3 ? 'Univers [M]' : spaceLvl === 2 ? 'Galaxie [M]' : 'Système [M]';
      if (btnSpace.textContent !== nextLabel) btnSpace.textContent = nextLabel;
      btnSpace.title = spaceLvl >= 3
        ? 'Carte Spatiale : Système Solaire, Galaxie & Univers [M]'
        : spaceLvl === 2
          ? 'Carte Spatiale : Système Solaire & Galaxie [M]'
          : 'Carte du Système Solaire : planètes & colonisation [M]';
    }
  }

  const sat = Math.round(State.powerSat * 100);
  document.getElementById('power-txt').textContent = `⚡ ${State.powerGen.toFixed(1)}/${State.powerDemand.toFixed(1)} MW`;
  const pbar = document.getElementById('power-bar');
  pbar.style.width = `${sat}%`;
  pbar.style.background = sat < 50 ? 'var(--crit)' : sat < 95 ? 'var(--warn)' : 'var(--ok)';
  document.getElementById('chip-power').className = 'chip chip-interactive' + (sat < 50 ? ' crit' : sat < 95 ? ' warn' : '');

  const depPct = Math.round(State.depletionProb * 100);
  const savePct = 100 - depPct;
  const yieldMult = (1 / Math.max(0.05, State.depletionProb)).toFixed(2).replace(/\.00$/, '');
  const minerBonusPct = Math.round((State.minerSpeedMult - 1) * 100);
  document.getElementById('chip-cons').textContent = `⛏ ${depPct}%`;

  const busy = State.drones.filter(d => d.state !== 'IDLE').length;
  document.getElementById('chip-drones').textContent = `Drones ${busy}/${State.drones.length}`;

  // Stock Chip, Hover Popover & Pinned Resources Tracker (Hub + Silos)
  const stockSummary = collectStockSummary('planet');
  const stockChip = document.getElementById('chip-stock');
  if (stockChip) {
    const lbl = stockSummary.distinctStocked > 0 ? `Stock (${stockSummary.distinctStocked}) [I]` : 'Stock [I]';
    if (stockChip.textContent !== lbl) stockChip.textContent = lbl;
    stockChip.classList.toggle('active', isStockPanelOpen());
  }
  const pinnedList = Array.isArray(State.pinnedItems) ? State.pinnedItems : [];
  const pinnedSet = new Set(pinnedList);
  const topPopRows = stockSummary.rows.filter(r => r.total > 0 || pinnedSet.has(r.id)).slice(0, 10);
  if (!topPopRows.length) {
    setHtmlIfChanged('pop-stock-body', `<div style="color:var(--text-2);font-size:12px;">Aucun stock dans ton Hub ou tes Silos pour l'instant.</div>`);
  } else {
    const popStockHtml = `<div class="pop-stock-grid">${topPopRows.map(r => {
      const isPin = pinnedSet.has(r.id);
      const netTxt = r.netPerMin > 0 ? `<span class="stock-net pos">+${r.netPerMin}/m</span>` : r.netPerMin < 0 ? `<span class="stock-net neg">${r.netPerMin}/m</span>` : '';
      return `<button type="button" class="pop-stock-row ${isPin ? 'pinned' : ''}" data-pop-stock-item="${r.id}" data-item-tip="${r.id}">
        <span class="pop-stock-left">${renderItemBadge(r.id, { size: 15 })}${isPin ? '<span style="color:#f2cf8d;">★</span>' : ''}</span>
        <span style="display:flex;align-items:center;gap:4px;">${netTxt}<span class="pop-stock-qty">${r.total}</span></span>
      </button>`;
    }).join('')}</div>
    <div class="chip-pop-hint">Planète : <b>${stockSummary.totalHubUnits}</b> Hub · <b>${stockSummary.totalSiloUnits}</b> Silos (${stockSummary.siloTotalCount})</div>`;
    setHtmlIfChanged('pop-stock-body', popStockHtml);
  }

  const pinResBox = document.getElementById('pinned-res');
  if (pinResBox) {
    if (!pinnedList.length) {
      pinResBox.classList.remove('visible');
      pinResBox.style.display = 'none';
    } else {
      pinResBox.classList.add('visible');
      pinResBox.style.display = 'flex';
      const scopeLbl = document.getElementById('pin-res-scope');
      if (scopeLbl && activePlanet) scopeLbl.textContent = activePlanet.name;
      const pinRowsHtml = pinnedList.map(id => {
        const rec = stockSummary.byId.get(id);
        const it = ITEMS[id];
        if (!it) return '';
        const tot = rec ? rec.total : 0;
        const hubQ = rec ? rec.hubQty : 0;
        const siloQ = rec ? rec.siloQty : 0;
        const net = rec ? rec.netPerMin : 0;
        const netHtml = net > 0 ? `<span class="stock-net pos">▲+${net}</span>` : net < 0 ? `<span class="stock-net neg">▼${net}</span>` : '';
        return `<div class="pin-res-row ${tot === 0 ? 'empty' : ''}" data-pin-res-item="${id}" data-item-tip="${id}">
          <div class="pin-res-left">
            ${renderItemIcon(id, 16)}
            <span class="pin-res-name">${it.name}</span>
          </div>
          <div class="pin-res-right">
            ${netHtml}
            <span class="pin-res-qty">${tot}</span>
            <button type="button" class="pin-res-unpin" data-unpin-res="${id}" title="Désépingler">✕</button>
          </div>
        </div>`;
      }).join('');
      setHtmlIfChanged('pin-res-list', pinRowsHtml);
    }
  }
  if (isStockPanelOpen()) renderStockPanel();

  // Multi-Planet Alert Center (always visible with fixed width so the top bar never resizes!)
  const alertsWrap = document.getElementById('wrap-alerts');
  const alertsChip = document.getElementById('chip-alerts');
  if (alertsWrap && alertsChip) {
    const alerts = collectEmpireAlerts();
    if (!alerts.length) {
      alertsChip.textContent = '0';
      alertsChip.className = 'chip chip-interactive alert-ok';
      setHtmlIfChanged('pop-alerts-body', `<div style="color:var(--ok);font-size:11.5px;">Aucune alerte active sur tes planètes.</div>`);
    } else {
      const hasCrit = alerts.some(a => a.severity === 'crit');
      alertsChip.textContent = `⚠ ${alerts.length}`;
      alertsChip.className = 'chip chip-interactive ' + (hasCrit ? 'crit' : 'warn');
      const alertHtml = `<div class="alert-list">${alerts.map(a => `
        <button type="button" class="alert-row ${a.severity}"
          data-alert-planet="${a.planetId}" data-alert-x="${a.x}" data-alert-y="${a.y}" data-alert-ent="${a.entityId || ''}">
          <div class="alert-row-top">
            <span>${a.title}</span>
            <span class="alert-planet">${a.planetName}</span>
          </div>
          <div class="alert-detail">${a.detail} · Cliquer pour centrer →</div>
        </button>`).join('')}</div>`;
      setHtmlIfChanged('pop-alerts-body', alertHtml);
    }
  }

  setHtmlIfChanged('pop-cons-body', `
    <div>Indique la <b>probabilité qu'un gisement perde 1 unité</b> à chaque minerai extrait (foreuse ou récolte manuelle). Plus ce pourcentage est <b>bas</b>, plus tes gisements durent longtemps !</div>
    <div class="chip-pop-stats">
      <div class="chip-pop-stat"><span>Risque d'épuisement</span><b>${depPct}%</b></div>
      <div class="chip-pop-stat"><span>Extraction gratuite</span><b style="color:var(--ok)">${savePct}%</b></div>
      <div class="chip-pop-stat"><span>Durée de vie gisements</span><b style="color:var(--ok)">×${yieldMult}</b></div>
      ${minerBonusPct > 0 ? `<div class="chip-pop-stat"><span>Bonus vitesse foreuses</span><b style="color:var(--ok)">+${minerBonusPct}%</b></div>` : ''}
    </div>
    <div class="chip-pop-hint">Améliore la Conservation Géologique dans l'onglet Améliorations pour descendre jusqu'à 10% (×10 durée de vie).</div>
  `);

  const satCol = sat < 50 ? 'var(--crit)' : sat < 95 ? 'var(--warn)' : 'var(--ok)';
  const dStats = activePlanet
    ? getSystemDysonReceiverStats(activePlanet.systemId, State.entities, activePlanet.id)
    : { dysonMW: 0, localCount: 0, localCapturedMW: 0 };
  setHtmlIfChanged('pop-power-body', `
    <div>Équilibre entre ta production et ta consommation électrique sur cette planète. Sous 100%, toutes les machines ralentissent proportionnellement.</div>
    <div class="chip-pop-stats">
      <div class="chip-pop-stat"><span>Production</span><b>${State.powerGen.toFixed(2)} MW</b></div>
      ${dStats.dysonMW > 0 ? `<div class="chip-pop-stat"><span>Essaim Dyson (système)</span><b style="color:#f5c96b">${dStats.dysonMW.toFixed(1)} MW</b></div>` : ''}
      ${dStats.dysonMW > 0 ? `<div class="chip-pop-stat"><span>Capté ici (${dStats.localCount} récept.)</span><b style="color:${dStats.localCapturedMW > 0 ? 'var(--ok)' : 'var(--warn)'}">+${dStats.localCapturedMW.toFixed(1)} MW</b></div>` : ''}
      ${State.accCapMJ > 0 ? `<div class="chip-pop-stat"><span>Accumulateurs</span><b style="color:${State.accChargeMW < -0.02 ? 'var(--warn)' : 'var(--ok)'}">${Math.round(State.accStoredMJ)}/${Math.round(State.accCapMJ)} MJ (${State.accChargeMW >= 0 ? '+' : ''}${State.accChargeMW.toFixed(1)} MW)</b></div>` : ''}
      <div class="chip-pop-stat"><span>Demande</span><b>${State.powerDemand.toFixed(2)} MW</b></div>
      <div class="chip-pop-stat"><span>Satisfaction</span><b style="color:${satCol}">${sat}%</b></div>
    </div>
    ${dStats.dysonMW > 0 && dStats.localCount === 0
      ? `<div class="chip-pop-hint" style="color:var(--warn);">Pose un <b>Récepteur Dyson</b> (cat. 3) relié au réseau pour capter l'énergie de l'Essaim de Dyson !</div>`
      : `<div class="chip-pop-hint">Appuie sur <b>[E]</b> pour afficher la couverture et les câbles du réseau électrique.</div>`}
  `);

  const droneSpd = (8.6 * (State.droneSpeedMult || 1)).toFixed(1);
  setHtmlIfChanged('pop-drones-body', `
    <div>Les drones construisent automatiquement tes fantômes et démolissent les bâtiments marqués en <b>[X]</b> depuis le Hub ou les Silos.</div>
    <div class="chip-pop-stats">
      <div class="chip-pop-stat"><span>Actifs / Total</span><b>${busy} / ${State.drones.length}</b></div>
      <div class="chip-pop-stat"><span>Vitesse drones</span><b>${droneSpd} cases/s</b></div>
    </div>
  `);

  const anyReady = TECH_TREE.some(t => techStatus(t) === 'ready');
  document.getElementById('tech-dot').style.display = anyReady ? 'inline-block' : 'none';

  const pin = TECH_TREE.find(t => t.id === State.pinnedTechId);
  const pinBox = document.getElementById('pinned-tech');
  const pinSym = document.getElementById('pin-sym');
  const pinPct = document.getElementById('pin-pct');
  const pinBar = document.getElementById('pin-bar');
  const pinUnlocks = document.getElementById('pin-unlocks');
  const btnVal = document.getElementById('btn-pin-validate');

  if (pin && !State.unlockedTech[pin.id]) {
    if (pinBox) {
      pinBox.classList.add('visible');
      pinBox.style.display = 'flex';
    }
    const st = techStatus(pin);
    let reqSum = 0;
    let haveSum = 0;
    const reqRows = Object.entries(pin.cost).map(([k, q]) => {
      const have = getGlobalHubCount(k);
      reqSum += q;
      haveSum += Math.min(q, have);
      const it = ITEMS[k] || { sym: k, name: k, color: '#666' };
      const done = have >= q;
      return `<div class="pin-req-row ${done ? 'done' : ''}" data-item-tip="${k}">
        <span class="pin-req-left">
          ${renderItemIcon(k, 16)}
          <span class="pin-req-name">${it.name}</span>
        </span>
        <span style="color:${done ? 'var(--ok)' : 'var(--warn)'};font-weight:700;">${have} / ${q}</span>
      </div>`;
    }).join('');
    const pct = reqSum > 0 ? Math.round((haveSum / reqSum) * 100) : 100;

    if (pinBox) pinBox.classList.toggle('ready', st === 'ready');
    if (pinSym) pinSym.textContent = pin.sym;
    document.getElementById('pin-title').textContent = pin.title;
    if (pinPct) {
      pinPct.textContent = st === 'ready' ? 'PRÊT' : `${pct}%`;
      pinPct.style.color = st === 'ready' ? 'var(--ok)' : 'var(--text-1)';
    }
    if (pinBar) {
      pinBar.style.width = `${pct}%`;
      pinBar.style.background = st === 'ready' ? 'var(--ok)' : 'var(--warn)';
    }
    setHtmlIfChanged('pin-reqs', reqRows);
    if (pinUnlocks) {
      pinUnlocks.textContent = pin.unlocks?.length ? `Débloque : ${pin.unlocks.join(' · ')}` : '';
    }
    btnVal.style.display = st === 'ready' ? 'inline-flex' : 'none';
  } else {
    if (pinBox) {
      pinBox.classList.remove('visible', 'ready');
      pinBox.style.display = 'none';
    }
    btnVal.style.display = 'none';
  }

  if ((State.selectedId || State.selectedSorterId || State.selectedGhostId || State.selectedOre || State.selectedLineIds?.length || State.multiSelIds?.length || State.multiSelSorterIds?.length || State.craftOpen) && renderInspector) {
    renderInspector();
  }
  const newAchs = checkAchievements();
  for (const ach of newAchs) {
    SFX.play('tech');
    toast(`Succès débloqué : ${ach.title} !`);
  }
  checkPassiveTutorials();
}
