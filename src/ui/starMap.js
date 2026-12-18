import { ITEMS } from '../data/items.js?v=120';
import { renderItemIcon, renderItemBadge } from './itemIcon.js?v=120';
import { BIOMES, DYSON_NODE_COST } from '../data/universe.js?v=120';
import { TECH_TREE } from '../data/techTree.js?v=120';
import { State } from '../core/state.js?v=120';
import {
  getUniverse, getGalaxy, getSystem, getBody,
  getAllGalaxies, getGalaxySystems, getSystemBodies
} from '../core/universeGen.js?v=120';
import { SaveSys } from '../core/saveSystem.js?v=120';
import {
  switchPlanet, colonizePlanet, deployGasCollector, launchDysonNode, discoverNewGalaxy,
  isGalaxyUnlocked, isSystemUnlocked, isBodyUnlocked, canBuildDysonOn, getSystemDysonMW,
  getGlobalHubCount, canAffordGlobal, formatDayLength, getMilestoneScopeLabel,
  hasSpaceMapUnlocked, hasGalaxyMapUnlocked, hasUniverseMapUnlocked
} from '../core/planets.js?v=120';
import { getSpaceRouteSummaries } from '../sim/spaceLogistics.js?v=120';
import { getSystemDysonReceiverStats } from '../sim/powerGrid.js?v=120';
import { Cam } from '../render/camera.js?v=120';

const SpaceMapState = {
  mode: 'system', // 'system' | 'galaxy' | 'universe'
  viewGalaxyId: 'gal_0',
  viewSystemId: 'sys_home',
  selectedKind: 'planet', // 'planet' | 'gas_giant' | 'star' | 'system' | 'galaxy'
  selectedId: 'terra',
  hitTargets: [],
  uniCam: { x: 0, y: 0, zoom: 1.0, dragging: false, moved: false, lastX: 0, lastY: 0 },
  onRefreshAll: null,
  onToast: null,
  onClose: null
};

function fitUniverseCamera() {
  const gals = getAllGalaxies();
  const cv = document.getElementById('space-canvas');
  const W = cv?.width || 820;
  const H = cv?.height || 540;
  if (!gals.length) {
    SpaceMapState.uniCam.x = 0;
    SpaceMapState.uniCam.y = 0;
    SpaceMapState.uniCam.zoom = 1.0;
    return;
  }
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const g of gals) {
    if (g.ux < minX) minX = g.ux;
    if (g.ux > maxX) maxX = g.ux;
    if (g.uy < minY) minY = g.uy;
    if (g.uy > maxY) maxY = g.uy;
  }
  SpaceMapState.uniCam.x = (minX + maxX) / 2;
  SpaceMapState.uniCam.y = (minY + maxY) / 2;
  const spanX = Math.max(360, (maxX - minX) + 220);
  const spanY = Math.max(300, (maxY - minY) + 220);
  SpaceMapState.uniCam.zoom = Math.max(0.22, Math.min(1.15, Math.min(W / spanX, H / spanY)));
}

const STARS_BG = Array.from({ length: 110 }, (_, i) => ({
  x: ((i * 73 + 17) % 1000) / 1000,
  y: ((i * 197 + 41) % 1000) / 1000,
  r: 0.65 + (i % 3) * 0.55,
  a: 0.22 + (i % 5) * 0.14
}));

function techTitle(techId) {
  return TECH_TREE.find(t => t.id === techId)?.title || techId;
}

function renderCostList(cost) {
  const entries = Object.entries(cost || {});
  if (!entries.length) return '<div style="font-size:12px;color:var(--ok);">Gratuit</div>';
  return entries.map(([k, q]) => {
    const it = ITEMS[k] || { name: k, sym: k, color: '#666' };
    const have = getGlobalHubCount(k);
    return `<div class="detail-row" data-item-tip="${k}">
      <span class="item-inline">${renderItemIcon(k, 16)}<span>${it.name}</span></span>
      <span style="color:${have >= q ? 'var(--ok)' : 'var(--warn)'}">${have} / ${q}</span>
    </div>`;
  }).join('');
}

export function setSpaceMapMode(mode, targetId = null) {
  let effectiveMode = mode;
  if (effectiveMode === 'universe' && !hasUniverseMapUnlocked()) {
    effectiveMode = hasGalaxyMapUnlocked() ? 'galaxy' : 'system';
  }
  if (effectiveMode === 'galaxy' && !hasGalaxyMapUnlocked()) {
    effectiveMode = 'system';
  }
  SpaceMapState.mode = effectiveMode;
  if (effectiveMode === 'galaxy') {
    if (targetId && getGalaxy(targetId)) SpaceMapState.viewGalaxyId = targetId;
    const systems = getGalaxySystems(SpaceMapState.viewGalaxyId);
    const hasCurrent = systems.some(s => s.id === SpaceMapState.viewSystemId);
    if (!hasCurrent && systems.length) SpaceMapState.viewSystemId = systems[0].id;
    SpaceMapState.selectedKind = 'system';
    SpaceMapState.selectedId = SpaceMapState.viewSystemId;
    if (SpaceMapState.onViewChanged) SpaceMapState.onViewChanged('galaxy');
  } else if (effectiveMode === 'system') {
    if (targetId && getSystem(targetId)) {
      SpaceMapState.viewSystemId = targetId;
      SpaceMapState.viewGalaxyId = getSystem(targetId).galaxyId;
    }
    const bodies = getSystemBodies(SpaceMapState.viewSystemId);
    const hasCurrent = bodies.some(b => b.id === SpaceMapState.selectedId) ||
      (SpaceMapState.selectedKind === 'star' && SpaceMapState.selectedId === SpaceMapState.viewSystemId);
    if (!hasCurrent && bodies.length) {
      SpaceMapState.selectedKind = bodies[0].kind;
      SpaceMapState.selectedId = bodies[0].id;
    }
    if (SpaceMapState.onViewChanged) SpaceMapState.onViewChanged('system');
  } else {
    SpaceMapState.selectedKind = 'galaxy';
    SpaceMapState.selectedId = targetId || SpaceMapState.viewGalaxyId;
    fitUniverseCamera();
    if (SpaceMapState.onViewChanged) SpaceMapState.onViewChanged('universe');
  }
  renderSpaceMapUI();
}

export function renderSpaceMapUI() {
  const canGal = hasGalaxyMapUnlocked();
  const canUni = hasUniverseMapUnlocked();
  if (SpaceMapState.mode === 'universe' && !canUni) {
    SpaceMapState.mode = canGal ? 'galaxy' : 'system';
  }
  if (SpaceMapState.mode === 'galaxy' && !canGal) {
    SpaceMapState.mode = 'system';
  }

  const tabSys = document.getElementById('tab-space-system');
  const tabGal = document.getElementById('tab-space-galaxy');
  const tabUni = document.getElementById('tab-space-universe');
  if (tabSys) tabSys.classList.toggle('active', SpaceMapState.mode === 'system');
  if (tabGal) {
    tabGal.style.display = canGal ? '' : 'none';
    tabGal.classList.toggle('active', SpaceMapState.mode === 'galaxy');
  }
  if (tabUni) {
    tabUni.style.display = canUni ? '' : 'none';
    tabUni.classList.toggle('active', SpaceMapState.mode === 'universe');
  }

  const jumpBar = document.getElementById('space-planet-jumps');
  if (jumpBar) {
    jumpBar.innerHTML = Array.from(State.planets.values()).map(p => {
      const active = p.id === State.activePlanetId;
      return `<button type="button" class="btn ${active ? 'active' : ''}" data-space-land="${p.id}">
        ${p.name} (${p.ambientTemp}°C)
      </button>`;
    }).join('');
  }

  renderSpaceDetail();
  drawSpaceCanvas();
}

export function renderSpaceDetail() {
  const detail = document.getElementById('space-detail');
  if (!detail) return;

  // --- 1. UNIVERSE / GALAXY SELECTION ---
  if (SpaceMapState.mode === 'universe' || SpaceMapState.selectedKind === 'galaxy') {
    const gal = getGalaxy(SpaceMapState.selectedId) || getGalaxy(SpaceMapState.viewGalaxyId);
    if (!gal) return;
    const unlocked = isGalaxyUnlocked(gal.id);
    const systems = getGalaxySystems(gal.id);
    const colPlanets = systems.reduce((acc, s) =>
      acc + getSystemBodies(s.id).filter(b => State.planets.has(b.id)).length, 0);
    const totalDyson = systems.reduce((acc, s) => acc + getSystemDysonMW(s.id), 0);

    const sysRows = systems.map(s => {
      const bCount = getSystemBodies(s.id).length;
      return `<div class="detail-row">
        <span><b>${s.name}</b></span>
        <span style="color:var(--text-1)">${bCount} corps</span>
      </div>`;
    }).join('');

    const scanCost = State.unlockedTech.opt_sci_1
      ? { probe: 5, fuel: 25, circuit: 30 }
      : { frame: 20, fuel: 30, circuit: 35 };
    const canScan = Boolean(State.unlockedTech.j7) && canAffordGlobal(scanCost);

    detail.innerHTML = `
      <div>
        <span class="tn-sym">${unlocked ? 'GALAXIE ACCESSIBLE' : 'GALAXIE VERROUILLÉE'}</span>
        <h3 style="margin:6px 0 4px;font-size:17px;">${gal.name}</h3>
        <div style="font-size:12.5px;color:var(--text-1);line-height:1.45;">
          Galaxie spirale procédurale (#${gal.index + 1}) contenant <b>${systems.length} systèmes stellaires</b>. Les mondes des galaxies lointaines sont encore plus riches en minerais !
        </div>
      </div>
      <div style="display:flex;flex-direction:column;gap:5px;">
        <div class="section-lbl">Télémétrie Galactique</div>
        <div class="detail-row"><span>Systèmes stellaires</span><span>${systems.length}</span></div>
        <div class="detail-row"><span>Colonies actives</span><span style="color:var(--ok)">${colPlanets}</span></div>
        <div class="detail-row"><span>Puissance Dyson totale</span><span style="color:var(--ok)">+${totalDyson.toFixed(1)} MW</span></div>
      </div>
      <div style="display:flex;flex-direction:column;gap:5px;">
        <div class="section-lbl">Systèmes de cette Galaxie</div>
        ${sysRows}
      </div>
      <div style="margin-top:auto;display:flex;flex-direction:column;gap:7px;">
        ${unlocked
          ? `<button type="button" class="btn ok" style="justify-content:center;" data-space-enter-gal="${gal.id}">Explorer cette Galaxie →</button>`
          : `<div class="detail-row" style="border-color:var(--warn);color:var(--warn);">Requis : ${techTitle(gal.reqTech)}</div>`}
        ${State.unlockedTech.j7 ? `
          <div class="section-lbl" style="margin-top:4px;">Exploration Infinie (Scan Intergalactique)</div>
          ${renderCostList(scanCost)}
          <button type="button" class="btn ${canScan ? 'ok' : ''}" ${!canScan ? 'disabled' : ''} style="justify-content:center;" data-space-scan-gal="true">Scanner une nouvelle Galaxie</button>
        ` : ''}
      </div>
    `;
    return;
  }

  // --- 2. SYSTEM SELECTION (IN GALAXY VIEW) ---
  if (SpaceMapState.mode === 'galaxy' || SpaceMapState.selectedKind === 'system') {
    const sys = getSystem(SpaceMapState.selectedId) || getSystem(SpaceMapState.viewSystemId);
    if (!sys) return;
    const unlocked = isSystemUnlocked(sys.id);
    const bodies = getSystemBodies(sys.id);
    const dysonMW = getSystemDysonMW(sys.id);
    const colCount = bodies.filter(b => State.planets.has(b.id)).length;

    const bodyRows = bodies.map(b => {
      const resStr = b.kind === 'gas_giant'
        ? `Gaz : ${ITEMS[b.harvestItem]?.sym || b.harvestItem}`
        : b.resources.map(r => ITEMS[r]?.sym || r).join(', ');
      const tag = b.kind === 'gas_giant'
        ? `${State.gasCollectors[b.id] || 0}/${b.maxCollectors} coll.`
        : State.planets.has(b.id) ? 'Colonisée' : 'À coloniser';
      return `<div class="detail-row">
        <span><b>${b.name}</b> · ${resStr}</span>
        <span style="color:${State.planets.has(b.id) ? 'var(--ok)' : 'var(--text-2)'}">${tag}</span>
      </div>`;
    }).join('');

    detail.innerHTML = `
      <div>
        <span class="tn-sym">${unlocked ? 'SYSTÈME ACCESSIBLE' : 'VERROUILLÉ'}</span>
        <h3 style="margin:6px 0 4px;font-size:17px;">${sys.name}</h3>
        <div style="font-size:12.5px;color:var(--text-1);line-height:1.45;">${sys.desc}</div>
      </div>
      <div style="display:flex;flex-direction:column;gap:5px;">
        <div class="section-lbl">Télémétrie Stellaire</div>
        <div class="detail-row"><span>Étoile</span><span>${sys.starName}</span></div>
        <div class="detail-row"><span>Planètes colonisées</span><span style="color:var(--ok)">${colCount}</span></div>
        <div class="detail-row"><span>Énergie Essaim de Dyson</span><span style="color:var(--ok)">+${dysonMW.toFixed(1)} MW</span></div>
      </div>
      <div style="display:flex;flex-direction:column;gap:5px;">
        <div class="section-lbl">Corps du Système (${bodies.length})</div>
        ${bodyRows}
      </div>
      <div style="margin-top:auto;display:flex;flex-direction:column;gap:6px;">
        ${unlocked
          ? `<button type="button" class="btn ok" style="justify-content:center;" data-space-enter-sys="${sys.id}">Ouvrir le Système Solaire →</button>`
          : `<div class="detail-row" style="border-color:var(--warn);color:var(--warn);">Requis : ${techTitle(sys.reqTech)}</div>`}
      </div>
    `;
    return;
  }

  // --- 3. STAR / DYSON SWARM DETAIL ---
  if (SpaceMapState.selectedKind === 'star') {
    const sys = getSystem(SpaceMapState.selectedId) || getSystem(SpaceMapState.viewSystemId);
    if (!sys) return;
    const nodes = State.dysonSwarms[sys.id] || 0;
    const maxN = sys.dysonMaxNodes;
    const pct = Math.round((nodes / maxN) * 100);
    const curMW = getSystemDysonMW(sys.id);
    const perNodeMW = sys.dysonMWPerNode * (State.dysonPowerMult || 1);
    const unlocked = canBuildDysonOn(sys.id);
    const afford = canAffordGlobal(DYSON_NODE_COST);
    const reqLabel = sys.id === 'sys_home'
      ? 'Voiles Solaires & Essaim de Dyson (DYS-1)'
      : 'Couronne de Dyson Galactique (DYS-2)';

    const dStats = getSystemDysonReceiverStats(sys.id, State.entities, State.activePlanetId);
    detail.innerHTML = `
      <div>
        <span class="tn-sym">ÉTOILE · ESSAIM DE DYSON</span>
        <h3 style="margin:6px 0 4px;font-size:17px;">${sys.starName}</h3>
        <div style="font-size:12.5px;color:var(--text-1);line-height:1.45;">
          Chaque anneau de voiles solaires rayonne <b>+${perNodeMW.toFixed(1)} MW</b> dans ${sys.name}. Installe des <b>Récepteurs Dyson</b> (cat. 3) sur tes planètes pour capter cette énergie !
        </div>
      </div>
      <div style="display:flex;flex-direction:column;gap:6px;">
        <div class="section-lbl">Avancement Sphère de Dyson (${nodes} / ${maxN} · ${pct} %)</div>
        <div class="bar-bg"><div class="bar-fill" style="width:${pct}%;background:${sys.starColor}"></div></div>
        <div class="detail-row"><span>Puissance rayonnée</span><span style="color:#f5c96b">+${curMW.toFixed(1)} MW</span></div>
        <div class="detail-row"><span>Captée par Récepteurs (${dStats.activeCount})</span><span style="color:${dStats.totalCapturedMW > 0 ? 'var(--ok)' : 'var(--warn)'}">${dStats.totalCapturedMW.toFixed(1)} / ${curMW.toFixed(1)} MW</span></div>
        <div class="detail-row"><span>Gain par anneau</span><span>+${perNodeMW.toFixed(1)} MW</span></div>
      </div>
      <div style="display:flex;flex-direction:column;gap:5px;">
        <div class="section-lbl">Coût d'un Anneau (Hubs cumulés)</div>
        ${renderCostList(DYSON_NODE_COST)}
      </div>
      <div style="margin-top:auto;display:flex;flex-direction:column;gap:6px;">
        ${!unlocked
          ? `<div class="detail-row" style="border-color:var(--warn);color:var(--warn);">Requis : ${reqLabel}</div>`
          : nodes >= maxN
            ? `<button type="button" class="btn ok" disabled style="justify-content:center;">Sphère de Dyson Complète</button>`
            : `<button type="button" class="btn ${afford ? 'ok' : ''}" ${!afford ? 'disabled' : ''} style="justify-content:center;" data-space-dyson="${sys.id}">Lancer un Anneau de Dyson (+${perNodeMW.toFixed(1)} MW)</button>`}
      </div>
    `;
    return;
  }

  // --- 4. GAS GIANT OR PLANET DETAIL ---
  const body = getBody(SpaceMapState.selectedId);
  if (!body) return;

  if (body.kind === 'gas_giant') {
    const unlocked = isBodyUnlocked(body.id);
    const count = State.gasCollectors[body.id] || 0;
    const item = ITEMS[body.harvestItem];
    const rate = count * body.harvestRatePerCollector;
    const buf = State.orbitalBuffer[body.id] || 0;
    const afford = canAffordGlobal(body.collectorCost);

    detail.innerHTML = `
      <div>
        <span class="tn-sym">GÉANTE GAZEUSE · EXTRACTION ORBITALE</span>
        <h3 style="margin:6px 0 4px;font-size:17px;">${body.name}</h3>
        <div style="font-size:12.5px;color:var(--text-1);line-height:1.45;">${body.desc}</div>
      </div>
      <div style="display:flex;flex-direction:column;gap:5px;">
        <div class="section-lbl">Collecteurs Orbitaux (${count} / ${body.maxCollectors})</div>
        <div class="detail-row" data-item-tip="${body.gasItem}"><span>Gaz récolté</span><span class="item-inline">${renderItemIcon(body.gasItem, 16)}<span>${item.name}</span></span></div>
        <div class="detail-row"><span>Débit orbital</span><span style="color:var(--ok)">${rate.toFixed(1)} /s (${Math.round(rate * 60)} /min)</span></div>
        <div class="detail-row"><span>Tampon en orbite</span><span>${buf} / 200 ${item.sym}</span></div>
        <div style="font-size:11.5px;color:var(--text-2);line-height:1.4;">
          Pose un <b>Relais Orbital</b> en mode <b>Réception</b> (filtre ${item.sym}) sur une planète pour récupérer ce gaz automatiquement.
        </div>
      </div>
      <div style="display:flex;flex-direction:column;gap:5px;">
        <div class="section-lbl">Coût d'un Collecteur (Hubs cumulés)</div>
        ${renderCostList(body.collectorCost)}
      </div>
      <div style="margin-top:auto;display:flex;flex-direction:column;gap:6px;">
        ${!unlocked
          ? `<div class="detail-row" style="border-color:var(--warn);color:var(--warn);">Requis : ${techTitle(body.reqTech)}</div>`
          : count >= body.maxCollectors
            ? `<button type="button" class="btn ok" disabled style="justify-content:center;">Orbite saturée (${body.maxCollectors}/${body.maxCollectors})</button>`
            : `<button type="button" class="btn ${afford ? 'ok' : ''}" ${!afford ? 'disabled' : ''} style="justify-content:center;" data-space-collector="${body.id}">Déployer Collecteur (+${body.harvestRatePerCollector} ${item.sym}/s)</button>`}
      </div>
    `;
    return;
  }

  const biome = BIOMES[body.biome] || BIOMES.temperate;
  const colonized = State.planets.has(body.id);
  const planet = State.planets.get(body.id);
  const isCurrent = State.activePlanetId === body.id;
  const unlocked = isBodyUnlocked(body.id);
  const afford = canAffordGlobal(body.colonizeCost);
  const resPills = body.resources.map(r => {
    const it = ITEMS[r];
    return `<span class="codex-pill" data-item-tip="${r}">${renderItemIcon(r, 15)}<span>${it.name}</span></span>`;
  }).join('');
  const planetRoutes = getSpaceRouteSummaries().filter(r => r.fromBodyId === body.id || r.toBodyId === body.id);
  const routesListHtml = planetRoutes.length
    ? planetRoutes.slice(0, 4).map(r => {
        const it = ITEMS[r.item] || { sym: r.item, color: '#666' };
        const arrow = r.fromBodyId === body.id ? `→ ${r.toName}` : `← ${r.fromName}`;
        return `<div class="detail-row" style="font-size:11px;" data-item-tip="${r.itemId}">
          <span class="item-inline">${renderItemBadge(r.itemId, { size: 14 })}<span>${arrow}</span></span>
          <span style="color:${r.activeFlights > 0 ? '#7cd2f5' : 'var(--ok)'}">${r.avgPerMin}/min · ${r.oneWaySec}s</span>
        </div>`;
      }).join('')
    : '';

  detail.innerHTML = `
    <div>
      <span class="tn-sym">${colonized ? (isCurrent ? 'PLANÈTE ACTIVE' : 'COLONISÉE') : unlocked ? 'COLONISABLE' : 'VERROUILLÉE'}</span>
      <h3 style="margin:6px 0 4px;font-size:17px;">${body.name}</h3>
      <div style="font-size:12.5px;color:var(--text-1);line-height:1.45;">${body.desc}</div>
    </div>
    <div style="display:flex;flex-direction:column;gap:5px;">
      <div class="section-lbl">Conditions Planétaires</div>
      <div class="detail-row"><span>Biome</span><span>${biome.label}</span></div>
      <div class="detail-row"><span>Température ambiante</span><span style="color:${body.ambientTemp > 50 ? 'var(--crit)' : body.ambientTemp < 0 ? '#7ecbf2' : 'var(--ok)'}">${body.ambientTemp} °C</span></div>
      <div class="detail-row"><span>Distance étoile · Cycle jour</span><span>${(body.sunDistAU || 1.0).toFixed(2)} UA · ${formatDayLength(body.dayLengthSec || 360)} (rot. ×${(body.rotationSpeed || 1).toFixed(2)})</span></div>
      <div class="detail-row"><span>Rendement solaire (midi)</span><span>×${body.solarMult.toFixed(2)}</span></div>
      <div class="detail-row"><span>Efficacité éolienne</span><span style="color:${(body.windMult || 1) >= 1.25 ? 'var(--ok)' : (body.windMult || 1) < 0.65 ? 'var(--warn)' : 'var(--text-0)'}">×${(body.windMult || 1).toFixed(2)}</span></div>
      <div class="detail-row"><span>Richesse gisements</span><span style="color:${body.richness >= 1.3 ? 'var(--ok)' : 'var(--text-0)'}">×${(body.richness || 1).toFixed(2)}</span></div>
    </div>
    <div style="display:flex;flex-direction:column;gap:6px;">
      <div class="section-lbl">Ressources disponibles au sol</div>
      <div style="display:flex;flex-wrap:wrap;gap:5px;">${resPills}</div>
    </div>
    ${colonized && planet ? `
      <div style="display:flex;flex-direction:column;gap:5px;">
        <div class="section-lbl">État de la Colonie</div>
        <div class="detail-row"><span>Bâtiments construits</span><span>${planet.entities.size}</span></div>
        <div class="detail-row"><span>Réseau électrique</span><span style="color:${planet.powerSat < 0.95 ? 'var(--warn)' : 'var(--ok)'}">${planet.powerGen.toFixed(1)} / ${planet.powerDemand.toFixed(1)} MW</span></div>
        <div class="detail-row"><span>Routes orbitales</span><span>${planetRoutes.length}</span></div>
        ${routesListHtml}
      </div>
    ` : `
      <div style="display:flex;flex-direction:column;gap:5px;">
        <div class="section-lbl">Coût de Colonisation (${getMilestoneScopeLabel()})</div>
        ${renderCostList(body.colonizeCost)}
      </div>
    `}
    <div style="margin-top:auto;display:flex;flex-direction:column;gap:6px;">
      ${colonized
        ? (isCurrent
          ? `<button type="button" class="btn" disabled style="justify-content:center;">Tu es déjà sur ${body.name}</button>`
          : `<button type="button" class="btn ok" style="justify-content:center;" data-space-land="${body.id}">Atterrir sur ${body.name} →</button>`)
        : !unlocked
          ? `<div class="detail-row" style="border-color:var(--warn);color:var(--warn);">Requis : ${techTitle(body.reqTech)}</div>`
          : `<button type="button" class="btn ${afford ? 'ok' : ''}" ${!afford ? 'disabled' : ''} style="justify-content:center;" data-space-colonize="${body.id}">Coloniser ${body.name}</button>`}
    </div>
  `;
}

export function drawSpaceCanvas() {
  const cv = document.getElementById('space-canvas');
  if (!cv) return;
  const parent = cv.parentElement;
  if (parent && parent.clientWidth > 0 && parent.clientHeight > 0) {
    if (cv.width !== parent.clientWidth || cv.height !== parent.clientHeight) {
      cv.width = parent.clientWidth;
      cv.height = parent.clientHeight;
    }
  }
  const c = cv.getContext('2d');
  const W = cv.width;
  const H = cv.height;
  const t = State.tick / 60;

  c.fillStyle = '#090c13';
  c.fillRect(0, 0, W, H);
  for (const s of STARS_BG) {
    const tw = 0.7 + 0.3 * Math.sin(t * 1.4 + s.x * 20);
    c.fillStyle = `rgba(215, 228, 250, ${s.a * tw})`;
    c.beginPath();
    c.arc(s.x * W, s.y * H, s.r, 0, Math.PI * 2);
    c.fill();
  }

  SpaceMapState.hitTargets = [];
  if (SpaceMapState.mode === 'universe') {
    drawUniverseView(c, W, H, t);
  } else if (SpaceMapState.mode === 'galaxy') {
    drawGalaxyView(c, W, H, t);
  } else {
    drawSystemView(c, W, H, t);
  }
}

function drawCargoVessel(c, sx, sy, tx, ty, u, color, loaded = true) {
  const px = sx + (tx - sx) * u;
  const py = sy + (ty - sy) * u;
  const ang = Math.atan2(ty - sy, tx - sx);

  // Subtle thruster trail behind ship
  const trailU = Math.max(0, u - 0.08);
  const bx = sx + (tx - sx) * trailU;
  const by = sy + (ty - sy) * trailU;
  c.save();
  c.strokeStyle = loaded ? color : 'rgba(180, 198, 220, 0.5)';
  c.globalAlpha = loaded ? 0.65 : 0.35;
  c.lineWidth = loaded ? 2.2 : 1.3;
  c.beginPath();
  c.moveTo(bx, by);
  c.lineTo(px, py);
  c.stroke();

  // Sharp triangular cargo shuttle oriented along flight vector
  c.translate(px, py);
  c.rotate(ang);
  c.globalAlpha = loaded ? 1.0 : 0.65;
  c.fillStyle = loaded ? color : '#b4c6dc';
  c.beginPath();
  c.moveTo(6.5, 0);
  c.lineTo(-4.5, -3.8);
  c.lineTo(-2.5, 0);
  c.lineTo(-4.5, 3.8);
  c.closePath();
  c.fill();
  c.restore();
}

function drawUniverseView(c, W, H, t) {
  const uni = getUniverse();
  const galaxies = getAllGalaxies();
  const uc = SpaceMapState.uniCam;
  const z = uc.zoom || 1.0;
  const toScreen = (wx, wy) => ({
    x: (wx - uc.x) * z + W / 2,
    y: (wy - uc.y) * z + H / 2
  });

  // Intergalactic warp lanes (clean MST, zero spaghetti)
  for (const [aId, bId] of uni.intergalacticLanes) {
    const a = getGalaxy(aId);
    const b = getGalaxy(bId);
    if (!a || !b) continue;
    const pa = toScreen(a.ux, a.uy);
    const pb = toScreen(b.ux, b.uy);
    const unlocked = isGalaxyUnlocked(aId) && isGalaxyUnlocked(bId);
    c.save();
    c.strokeStyle = unlocked ? 'rgba(180, 140, 245, 0.36)' : 'rgba(110, 120, 140, 0.18)';
    c.lineWidth = Math.max(1, (unlocked ? 1.8 : 1.1) * Math.min(1.2, z));
    c.setLineDash([6 * Math.max(0.6, z), 5 * Math.max(0.6, z)]);
    c.beginPath();
    c.moveTo(pa.x, pa.y);
    c.lineTo(pb.x, pb.y);
    c.stroke();
    c.restore();
  }

  // Intergalactic live physical Cargo Flights
  for (const f of (State.spaceFlights || [])) {
    if (!f.fromGalaxyId || !f.toGalaxyId || f.fromGalaxyId === f.toGalaxyId) continue;
    const a = getGalaxy(f.fromGalaxyId);
    const b = getGalaxy(f.toGalaxyId);
    if (!a || !b) continue;
    const pa = toScreen(a.ux, a.uy);
    const pb = toScreen(b.ux, b.uy);
    const isOut = f.phase === 'outbound';
    const isLoaded = (f.kind === 'planet_send' && isOut) || ((f.kind === 'planet_fetch' || f.kind === 'gas_fetch') && !isOut);
    const goesAtoB = f.kind === 'planet_send' ? isOut : !isOut;
    const u = Math.max(0, Math.min(1, f.progress || 0));
    const sx = goesAtoB ? pa.x : pb.x;
    const sy = goesAtoB ? pa.y : pb.y;
    const tx = goesAtoB ? pb.x : pa.x;
    const ty = goesAtoB ? pb.y : pa.y;
    drawCargoVessel(c, sx, sy, tx, ty, u, ITEMS[f.item]?.hi || '#7cd2f5', isLoaded);
  }

  const gScale = Math.max(0.45, Math.min(1.35, z));
  for (const gal of galaxies) {
    const p = toScreen(gal.ux, gal.uy);
    const gx = p.x;
    const gy = p.y;
    if (gx < -90 || gx > W + 90 || gy < -90 || gy > H + 90) continue;
    const unlocked = isGalaxyUnlocked(gal.id);
    const selected = SpaceMapState.selectedId === gal.id;
    const isCurrent = State.activeGalaxyId === gal.id;

    // Soft galaxy glow
    const glowR = 52 * gScale;
    const grad = c.createRadialGradient(gx, gy, 3 * gScale, gx, gy, glowR);
    grad.addColorStop(0, unlocked ? gal.color.core : 'rgba(90, 96, 110, 0.22)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = grad;
    c.beginPath(); c.arc(gx, gy, glowR, 0, Math.PI * 2); c.fill();

    // Animated procedural spiral arms
    c.save();
    c.translate(gx, gy);
    c.rotate(t * 0.12 * (gal.spiralTwist > 0 ? 1 : -1));
    for (let arm = 0; arm < gal.armCount; arm++) {
      const baseA = (arm / gal.armCount) * Math.PI * 2;
      c.strokeStyle = unlocked ? gal.color.arm : '#4e5463';
      c.lineWidth = Math.max(1.2, 1.9 * gScale);
      c.beginPath();
      for (let s = 0; s <= 18; s++) {
        const f = s / 18;
        const a = baseA + f * gal.spiralTwist * 0.8;
        const r = (4 + f * 32) * gScale;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r * 0.65;
        if (s === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.stroke();
    }
    c.fillStyle = unlocked ? '#ffffff' : '#6c7382';
    c.beginPath(); c.arc(0, 0, Math.max(3, 5.5 * gScale), 0, Math.PI * 2); c.fill();
    c.restore();

    const ringR = Math.max(18, 40 * gScale);
    if (selected || isCurrent) {
      c.strokeStyle = selected ? '#ffffff' : '#6be09a';
      c.lineWidth = selected ? 2.2 : 1.5;
      c.beginPath(); c.arc(gx, gy, ringR, 0, Math.PI * 2); c.stroke();
    }

    if (z >= 0.42 || selected || isCurrent) {
      const lblSz = Math.max(10, Math.min(13, Math.round(12.5 * Math.sqrt(gScale))));
      c.fillStyle = unlocked ? '#edf1f7' : '#7b8394';
      c.font = `bold ${lblSz}px sans-serif`;
      c.textAlign = 'center';
      c.fillText(gal.name, gx, gy + ringR + lblSz + 2);
      if (z >= 0.58 || selected) {
        c.fillStyle = unlocked ? '#8da0ba' : '#656c7d';
        c.font = `${Math.max(9.5, lblSz - 2)}px monospace`;
        c.fillText(unlocked ? `${gal.systemIds.length} systèmes` : `Requis : ${gal.reqTech.toUpperCase()}`, gx, gy + ringR + lblSz * 2 + 4);
      }
    }

    SpaceMapState.hitTargets.push({ kind: 'galaxy', id: gal.id, x: gx, y: gy, r: Math.max(20, ringR) });
  }

  // Header & zoom controls hint (drawn on top of galaxies)
  c.fillStyle = '#edf1f7';
  c.font = 'bold 15px sans-serif';
  c.textAlign = 'left';
  c.fillText(`Univers Procédural (Graine #${uni.seed}) — ${galaxies.length} Galaxies`, 16, 26);
  c.fillStyle = '#8da0ba';
  c.font = '11px monospace';
  c.fillText(`Zoom ${Math.round(z * 100)}%  ·  Molette : zoomer/dézoomer  ·  Glisser : déplacer`, 16, 44);
}

function drawGalaxyView(c, W, H, t) {
  const gal = getGalaxy(SpaceMapState.viewGalaxyId) || getAllGalaxies()[0];
  if (!gal) return;
  const systems = getGalaxySystems(gal.id);

  const neb = c.createRadialGradient(W * 0.5, H * 0.5, 20, W * 0.5, H * 0.5, Math.min(W, H) * 0.52);
  neb.addColorStop(0, gal.color.core);
  neb.addColorStop(0.55, 'rgba(55, 85, 135, 0.08)');
  neb.addColorStop(1, 'rgba(9, 12, 19, 0)');
  c.fillStyle = neb;
  c.fillRect(0, 0, W, H);

  c.fillStyle = '#edf1f7';
  c.font = 'bold 15px sans-serif';
  c.textAlign = 'left';
  c.fillText(`${gal.name} — ${systems.length} Systèmes Stellaires`, 16, 26);

  for (const [aId, bId] of gal.lanes) {
    const a = getSystem(aId);
    const b = getSystem(bId);
    if (!a || !b) continue;
    const unlocked = isSystemUnlocked(aId) && isSystemUnlocked(bId);
    c.save();
    c.strokeStyle = unlocked ? 'rgba(124, 210, 245, 0.45)' : 'rgba(110, 120, 140, 0.22)';
    c.lineWidth = unlocked ? 2 : 1.2;
    if (!unlocked) c.setLineDash([6, 6]);
    c.beginPath();
    c.moveTo(a.gx * W, a.gy * H);
    c.lineTo(b.gx * W, b.gy * H);
    c.stroke();
    c.restore();
  }

  // Interstellar live physical Cargo Flights within this galaxy
  for (const f of (State.spaceFlights || [])) {
    if (f.fromSystemId === f.toSystemId) continue;
    const a = getSystem(f.fromSystemId);
    const b = getSystem(f.toSystemId);
    if (!a || !b || a.galaxyId !== gal.id || b.galaxyId !== gal.id) continue;
    const isOut = f.phase === 'outbound';
    const isLoaded = (f.kind === 'planet_send' && isOut) || ((f.kind === 'planet_fetch' || f.kind === 'gas_fetch') && !isOut);
    const goesAtoB = f.kind === 'planet_send' ? isOut : !isOut;
    const u = Math.max(0, Math.min(1, f.progress || 0));
    const sx = (goesAtoB ? a.gx : b.gx) * W;
    const sy = (goesAtoB ? a.gy : b.gy) * H;
    const tx = (goesAtoB ? b.gx : a.gx) * W;
    const ty = (goesAtoB ? b.gy : a.gy) * H;
    drawCargoVessel(c, sx, sy, tx, ty, u, ITEMS[f.item]?.hi || '#7cd2f5', isLoaded);
  }

  for (const sys of systems) {
    const sx = sys.gx * W;
    const sy = sys.gy * H;
    const unlocked = isSystemUnlocked(sys.id);
    const selected = SpaceMapState.selectedId === sys.id;
    const isCurrent = State.activeSystemId === sys.id;
    const dysonCount = State.dysonSwarms[sys.id] || 0;

    const grad = c.createRadialGradient(sx, sy, 4, sx, sy, 40);
    grad.addColorStop(0, unlocked ? sys.starGlow : 'rgba(90, 96, 110, 0.2)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = grad;
    c.beginPath(); c.arc(sx, sy, 40, 0, Math.PI * 2); c.fill();

    if (dysonCount > 0) {
      c.save();
      c.translate(sx, sy);
      c.rotate(t * 0.5);
      c.strokeStyle = sys.starColor;
      c.lineWidth = 2;
      c.setLineDash([7, 4]);
      c.beginPath(); c.arc(0, 0, 24, 0, Math.PI * 2); c.stroke();
      c.restore();
    }

    c.fillStyle = unlocked ? sys.starColor : '#4f5563';
    c.beginPath(); c.arc(sx, sy, 14, 0, Math.PI * 2); c.fill();

    if (selected || isCurrent) {
      c.strokeStyle = selected ? '#ffffff' : '#6be09a';
      c.lineWidth = selected ? 2.2 : 1.5;
      c.beginPath(); c.arc(sx, sy, 28, 0, Math.PI * 2); c.stroke();
    }

    c.fillStyle = unlocked ? '#edf1f7' : '#7b8394';
    c.font = 'bold 12.5px sans-serif';
    c.textAlign = 'center';
    c.fillText(sys.name, sx, sy + 44);
    const bodies = getSystemBodies(sys.id);
    const colC = bodies.filter(b => State.planets.has(b.id)).length;
    const sub = unlocked
      ? `${bodies.length} corps · ${colC} col.`
      : `Requis : ${sys.reqTech.toUpperCase()}`;
    c.fillStyle = unlocked ? '#8da0ba' : '#656c7d';
    c.font = '10.5px monospace';
    c.fillText(sub, sx, sy + 59);

    SpaceMapState.hitTargets.push({ kind: 'system', id: sys.id, x: sx, y: sy, r: 30 });
  }
}

function drawSystemView(c, W, H, t) {
  const sys = getSystem(SpaceMapState.viewSystemId) || getSystem('sys_home');
  if (!sys) return;
  const gal = getGalaxy(sys.galaxyId);
  const cx = W * 0.5;
  const cy = H * 0.5;
  const maxR = Math.min(W, H) * 0.44;
  const bodies = getSystemBodies(sys.id);

  c.fillStyle = '#edf1f7';
  c.font = 'bold 15px sans-serif';
  c.textAlign = 'left';
  const showGalPrefix = hasGalaxyMapUnlocked() && gal;
  c.fillText(`${showGalPrefix ? gal.name + ' › ' : ''}${sys.name} — ${sys.starName}`, 16, 26);

  for (const b of bodies) {
    c.strokeStyle = 'rgba(135, 155, 185, 0.22)';
    c.lineWidth = 1.2;
    c.beginPath();
    c.arc(cx, cy, b.orbitR * maxR, 0, Math.PI * 2);
    c.stroke();
  }

  const starR = 26;
  const grad = c.createRadialGradient(cx, cy, 4, cx, cy, starR * 2.6);
  grad.addColorStop(0, '#fff9e0');
  grad.addColorStop(0.35, sys.starColor);
  grad.addColorStop(0.65, sys.starGlow);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = grad;
  c.beginPath(); c.arc(cx, cy, starR * 2.6, 0, Math.PI * 2); c.fill();

  c.fillStyle = sys.starColor;
  c.beginPath(); c.arc(cx, cy, starR, 0, Math.PI * 2); c.fill();

  const dysonNodes = State.dysonSwarms[sys.id] || 0;
  if (dysonNodes > 0) {
    const ringCount = Math.min(3, Math.ceil(dysonNodes / 4));
    for (let r = 0; r < ringCount; r++) {
      c.save();
      c.translate(cx, cy);
      c.rotate(t * (0.45 - r * 0.12) * (r % 2 === 0 ? 1 : -1));
      c.strokeStyle = 'rgba(155, 228, 255, 0.78)';
      c.lineWidth = 2;
      c.setLineDash([8, 5]);
      c.beginPath();
      c.ellipse(0, 0, starR + 12 + r * 8, starR + 7 + r * 5, r * 0.5, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }
    for (let i = 0; i < dysonNodes; i++) {
      const ang = t * 0.7 + (i / dysonNodes) * Math.PI * 2;
      const sx = cx + Math.cos(ang) * (starR + 16);
      const sy = cy + Math.sin(ang) * (starR + 16);
      c.fillStyle = '#dcf7ff';
      c.fillRect(sx - 2, sy - 2, 4, 4);
    }
  }
  if (SpaceMapState.selectedKind === 'star' && SpaceMapState.selectedId === sys.id) {
    c.strokeStyle = '#ffffff';
    c.lineWidth = 2;
    c.beginPath(); c.arc(cx, cy, starR + 10, 0, Math.PI * 2); c.stroke();
  }
  SpaceMapState.hitTargets.push({ kind: 'star', id: sys.id, x: cx, y: cy, r: starR + 10 });

  const posMap = new Map();
  for (const b of bodies) {
    const ang = b.orbitPhase + t * b.orbitSpeed;
    posMap.set(b.id, {
      x: cx + Math.cos(ang) * (b.orbitR * maxR),
      y: cy + Math.sin(ang) * (b.orbitR * maxR)
    });
  }

  for (let i = 0; i < State.spaceRoutes.length; i++) {
    const r = State.spaceRoutes[i];
    const pA = posMap.get(r.fromBodyId);
    const pB = posMap.get(r.toBodyId);
    if (!pA || !pB) continue;
    c.save();
    c.strokeStyle = 'rgba(124, 210, 245, 0.35)';
    c.lineWidth = 1.6;
    c.setLineDash([4, 4]);
    c.beginPath(); c.moveTo(pA.x, pA.y); c.lineTo(pB.x, pB.y); c.stroke();
    c.restore();
  }

  // Real physical in-flight Cargo Ships in this Solar System!
  for (const f of (State.spaceFlights || [])) {
    const pA = posMap.get(f.fromBodyId);
    const pB = posMap.get(f.toBodyId);
    if (!pA || !pB) continue;
    const isOut = f.phase === 'outbound';
    const isLoaded = (f.kind === 'planet_send' && isOut) || ((f.kind === 'planet_fetch' || f.kind === 'gas_fetch') && !isOut);
    // Direction of travel: planet_send outbound goes A->B, returning goes B->A; fetch outbound goes B->A, returning goes A->B!
    const goesAtoB = f.kind === 'planet_send' ? isOut : !isOut;
    const sx = goesAtoB ? pA.x : pB.x;
    const sy = goesAtoB ? pA.y : pB.y;
    const tx = goesAtoB ? pB.x : pA.x;
    const ty = goesAtoB ? pB.y : pA.y;
    const u = Math.max(0, Math.min(1, f.progress || 0));
    drawCargoVessel(c, sx, sy, tx, ty, u, ITEMS[f.item]?.hi || '#7cd2f5', isLoaded);
  }

  for (const b of bodies) {
    const { x: bx, y: by } = posMap.get(b.id);
    const colonized = State.planets.has(b.id);
    const isCurrent = State.activePlanetId === b.id;
    const selected = SpaceMapState.selectedId === b.id && SpaceMapState.selectedKind === b.kind;

    if (b.hasRings) {
      c.save();
      c.translate(bx, by);
      c.rotate(-0.32);
      c.strokeStyle = 'rgba(181, 217, 245, 0.55)';
      c.lineWidth = 3.5;
      c.beginPath();
      c.ellipse(0, 0, b.radius * 1.75, b.radius * 0.52, 0, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }

    const pGrad = c.createRadialGradient(bx - b.radius * 0.35, by - b.radius * 0.35, 2, bx, by, b.radius);
    pGrad.addColorStop(0, b.accent);
    pGrad.addColorStop(0.55, b.color);
    pGrad.addColorStop(1, '#12151f');
    c.fillStyle = pGrad;
    c.beginPath(); c.arc(bx, by, b.radius, 0, Math.PI * 2); c.fill();

    if (b.kind === 'gas_giant') {
      const cnt = State.gasCollectors[b.id] || 0;
      for (let i = 0; i < cnt; i++) {
        const a = t * 1.4 + (i / Math.max(1, cnt)) * Math.PI * 2;
        c.fillStyle = '#a8e8ff';
        c.fillRect(bx + Math.cos(a) * (b.radius + 9) - 2, by + Math.sin(a) * (b.radius + 9) - 2, 4, 4);
      }
    }

    if (selected || isCurrent || colonized) {
      c.strokeStyle = selected ? '#ffffff' : isCurrent ? '#6be09a' : 'rgba(107, 224, 154, 0.55)';
      c.lineWidth = selected ? 2.2 : 1.5;
      c.beginPath(); c.arc(bx, by, b.radius + 6, 0, Math.PI * 2); c.stroke();
    }

    c.fillStyle = '#edf1f7';
    c.font = 'bold 12px sans-serif';
    c.textAlign = 'center';
    c.fillText(b.name, bx, by + b.radius + 20);
    const sub = b.kind === 'gas_giant'
      ? `Gaz ${ITEMS[b.harvestItem]?.sym || ''}`
      : b.resources.slice(0, 3).map(r => ITEMS[r]?.sym || r).join(' · ');
    c.fillStyle = '#8da0ba';
    c.font = '10.5px monospace';
    c.fillText(sub, bx, by + b.radius + 34);

    SpaceMapState.hitTargets.push({ kind: b.kind, id: b.id, x: bx, y: by, r: b.radius + 10 });
  }
}

export function initSpaceMap({ onRefreshAll, onToast, onClose, onViewChanged }) {
  SpaceMapState.onRefreshAll = onRefreshAll;
  SpaceMapState.onToast = onToast;
  SpaceMapState.onClose = onClose;
  SpaceMapState.onViewChanged = onViewChanged || null;

  document.getElementById('tab-space-system').onclick = () => setSpaceMapMode('system');
  document.getElementById('tab-space-galaxy').onclick = () => setSpaceMapMode('galaxy');
  const tabUni = document.getElementById('tab-space-universe');
  if (tabUni) tabUni.onclick = () => setSpaceMapMode('universe');

  const cv = document.getElementById('space-canvas');
  if (cv) {
    cv.addEventListener('wheel', e => {
      if (SpaceMapState.mode !== 'universe') return;
      e.preventDefault();
      const uc = SpaceMapState.uniCam;
      const rect = cv.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const wxBefore = (mx - cv.width / 2) / uc.zoom + uc.x;
      const wyBefore = (my - cv.height / 2) / uc.zoom + uc.y;
      const factor = e.deltaY < 0 ? 1.16 : 1 / 1.16;
      uc.zoom = Math.max(0.20, Math.min(2.2, uc.zoom * factor));
      uc.x = wxBefore - (mx - cv.width / 2) / uc.zoom;
      uc.y = wyBefore - (my - cv.height / 2) / uc.zoom;
      drawSpaceCanvas();
    }, { passive: false });

    cv.addEventListener('mousedown', e => {
      if (SpaceMapState.mode !== 'universe') return;
      const uc = SpaceMapState.uniCam;
      uc.dragging = true;
      uc.moved = false;
      uc.lastX = e.clientX;
      uc.lastY = e.clientY;
    });

    window.addEventListener('mousemove', e => {
      const uc = SpaceMapState.uniCam;
      if (!uc.dragging || SpaceMapState.mode !== 'universe') return;
      const dx = e.clientX - uc.lastX;
      const dy = e.clientY - uc.lastY;
      if (Math.hypot(dx, dy) > 3) uc.moved = true;
      uc.x -= dx / uc.zoom;
      uc.y -= dy / uc.zoom;
      uc.lastX = e.clientX;
      uc.lastY = e.clientY;
      drawSpaceCanvas();
    });

    window.addEventListener('mouseup', () => {
      SpaceMapState.uniCam.dragging = false;
    });

    cv.addEventListener('click', e => {
      if (SpaceMapState.mode === 'universe' && SpaceMapState.uniCam.moved) {
        SpaceMapState.uniCam.moved = false;
        return;
      }
      const rect = cv.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      for (const hit of SpaceMapState.hitTargets) {
        if (Math.hypot(mx - hit.x, my - hit.y) <= hit.r) {
          SpaceMapState.selectedKind = hit.kind;
          SpaceMapState.selectedId = hit.id;
          renderSpaceDetail();
          drawSpaceCanvas();
          return;
        }
      }
    });
    cv.addEventListener('dblclick', e => {
      const rect = cv.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      for (const hit of SpaceMapState.hitTargets) {
        if (Math.hypot(mx - hit.x, my - hit.y) <= hit.r) {
          if (hit.kind === 'galaxy' && isGalaxyUnlocked(hit.id)) {
            setSpaceMapMode('galaxy', hit.id);
          } else if (hit.kind === 'system' && isSystemUnlocked(hit.id)) {
            setSpaceMapMode('system', hit.id);
          } else if (hit.kind === 'planet' && State.planets.has(hit.id)) {
            if (switchPlanet(hit.id, Cam)) {
              SaveSys.save();
              if (SpaceMapState.onRefreshAll) SpaceMapState.onRefreshAll();
              if (SpaceMapState.onClose) SpaceMapState.onClose();
            }
          }
          return;
        }
      }
    });
  }

  const modal = document.getElementById('modal-space');
  if (modal) {
    modal.addEventListener('click', e => {
      const enterGal = e.target.closest('[data-space-enter-gal]');
      if (enterGal) { setSpaceMapMode('galaxy', enterGal.dataset.spaceEnterGal); return; }
      const enterSys = e.target.closest('[data-space-enter-sys]');
      if (enterSys) { setSpaceMapMode('system', enterSys.dataset.spaceEnterSys); return; }
      if (e.target.closest('[data-space-scan-gal]')) {
        const res = discoverNewGalaxy();
        if (res.ok && res.galaxy) {
          SpaceMapState.selectedKind = 'galaxy';
          SpaceMapState.selectedId = res.galaxy.id;
          if (SpaceMapState.onRefreshAll) SpaceMapState.onRefreshAll();
          renderSpaceMapUI();
          if (SpaceMapState.onToast) SpaceMapState.onToast(`Nouvelle galaxie découverte : ${res.galaxy.name} !`);
        } else if (SpaceMapState.onToast) {
          SpaceMapState.onToast(res.reason);
        }
        return;
      }
      const landBtn = e.target.closest('[data-space-land]');
      if (landBtn) {
        const pid = landBtn.dataset.spaceLand;
        if (switchPlanet(pid, Cam)) {
          SaveSys.save();
          SpaceMapState.viewGalaxyId = State.activeGalaxyId;
          SpaceMapState.viewSystemId = State.activeSystemId;
          if (SpaceMapState.onRefreshAll) SpaceMapState.onRefreshAll();
          if (SpaceMapState.onToast) SpaceMapState.onToast(`Atterrissage sur ${getBody(pid)?.name || pid}.`);
          if (SpaceMapState.onClose) SpaceMapState.onClose();
        }
        return;
      }
      const colBtn = e.target.closest('[data-space-colonize]');
      if (colBtn && !colBtn.disabled) {
        const pid = colBtn.dataset.spaceColonize;
        const res = colonizePlanet(pid);
        if (res.ok) {
          switchPlanet(pid, Cam);
          SaveSys.save();
          if (SpaceMapState.onRefreshAll) SpaceMapState.onRefreshAll();
          if (SpaceMapState.onToast) SpaceMapState.onToast(`Colonie établie sur ${getBody(pid)?.name || pid} !`);
          if (SpaceMapState.onClose) SpaceMapState.onClose();
        } else if (SpaceMapState.onToast) {
          SpaceMapState.onToast(res.reason);
        }
        return;
      }
      const gasBtn = e.target.closest('[data-space-collector]');
      if (gasBtn && !gasBtn.disabled) {
        const gid = gasBtn.dataset.spaceCollector;
        const res = deployGasCollector(gid);
        if (res.ok) {
          if (SpaceMapState.onRefreshAll) SpaceMapState.onRefreshAll();
          renderSpaceMapUI();
          if (SpaceMapState.onToast) SpaceMapState.onToast(`Collecteur Orbital déployé sur ${getBody(gid)?.name} (${res.count}) !`);
        } else if (SpaceMapState.onToast) {
          SpaceMapState.onToast(res.reason);
        }
        return;
      }
      const dysBtn = e.target.closest('[data-space-dyson]');
      if (dysBtn && !dysBtn.disabled) {
        const sid = dysBtn.dataset.spaceDyson;
        const res = launchDysonNode(sid);
        if (res.ok) {
          if (SpaceMapState.onRefreshAll) SpaceMapState.onRefreshAll();
          renderSpaceMapUI();
          if (SpaceMapState.onToast) SpaceMapState.onToast(`Anneau de Dyson lancé autour de ${getSystem(sid)?.starName} (${res.count}) !`);
        } else if (SpaceMapState.onToast) {
          SpaceMapState.onToast(res.reason);
        }
      }
    });
  }
}

export function openSpaceMap(preferredMode = null) {
  if (!hasSpaceMapUnlocked()) return false;
  SpaceMapState.viewGalaxyId = State.activeGalaxyId || 'gal_0';
  SpaceMapState.viewSystemId = State.activeSystemId || 'sys_home';
  SpaceMapState.selectedKind = 'planet';
  SpaceMapState.selectedId = State.activePlanetId || 'terra';
  let nextMode = preferredMode || 'system';
  if (nextMode === 'universe' && !hasUniverseMapUnlocked()) {
    nextMode = hasGalaxyMapUnlocked() ? 'galaxy' : 'system';
  }
  if (nextMode === 'galaxy' && !hasGalaxyMapUnlocked()) {
    nextMode = 'system';
  }
  SpaceMapState.mode = nextMode;
  renderSpaceMapUI();
  return true;
}
