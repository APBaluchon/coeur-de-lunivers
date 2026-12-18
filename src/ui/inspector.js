import { DIR_NAME, DX, DY } from '../data/constants.js?v=121';
import { ITEMS, isLiquidResource } from '../data/items.js?v=121';
import {
  BUILDINGS, getFamily, isBeltType, isSorterType, isPumpType, isExtractorType, isCrafterType
} from '../data/buildings.js?v=121';
import { RECIPES } from '../data/recipes.js?v=121';
import { keyXY } from '../core/math.js?v=121';
import { State } from '../core/state.js?v=121';
import { getPlanetDayState, getHomePlanet } from '../core/planets.js?v=121';
import { getBody } from '../core/universeGen.js?v=121';
import {
  CARGO_FUEL_ITEMS, BATCH_CHOICES, countBusyCargos
} from '../sim/spaceLogistics.js?v=121';
import { Sim } from '../sim/simulation.js?v=121';
import {
  getSplitterPorts, ensureSiloLogistics, toggleSiloItem, getSiloItemLimit, setSiloItemLimit,
  ensureHubLogistics, toggleHubRequestItem, getHubItemLimit, setHubItemLimit,
  getEffectiveSiloCap, setSiloMaxCap, getDroneMinBatch, setDroneMinBatch,
  ensureOrbitalLogistics, toggleOrbitalItem, setOrbitalItemMode, removeOrbitalItem, getOrbitalItemLimit, setOrbitalItemLimit
} from '../sim/entities.js?v=121';
import { listExtractableItems } from '../sim/inventory.js?v=121';
import { getNodeLinkRadius, getNodeSupplyRadius, getGeothermalMult, getSystemDysonReceiverStats } from '../sim/powerGrid.js?v=121';
import {
  getBeltRate, getSorterRate, getMinerRate, getCrafterRates, formatRate, formatNum
} from '../sim/metrics.js?v=121';
import { getEntityDiagnostics } from '../sim/diagnostics.js?v=121';
import { MODULE_DEFS, MODULE_IDS, getModuleSlots, getEntityModuleEffects, countBeaconTargets } from '../sim/modules.js?v=121';
import {
  ANOMALY_DEFS, ensurePlanetAnomalies, getAnomalyActivationState, activateAnomaly
} from '../sim/anomalies.js?v=121';
import { getEntityMaxHp } from '../sim/raids.js?v=121';
import { copySelectionToBlueprint } from '../sim/blueprints.js?v=121';
import { SFX } from '../audio/sfx.js?v=121';
import { Atlas } from '../render/atlas.js?v=121';
import { toast, syncButtons, setCat, setTool } from './hud.js?v=121';
import { renderItemIcon, renderItemBadge } from './itemIcon.js?v=121';
import { triggerTutorial } from './tutorials.js?v=121';
import { morphInnerHtml } from './domMorph.js?v=121';

let onHudRefresh = null;
let onOpenCodex = null;
let onOpenSpace = null;
let onOpenRoutes = null;
let recipePickerOpenForId = null;
const logisticsTabByEnt = new Map();
let logisticsPickerOpenForId = null;

function renderLogisticsSummary(entityId, {
  sendLabel, recvLabel, sendItems, recvItems, sendDir, recvDir, toggleAction,
  getSendLimit = null, getRecvLimit = null, maxCap = 250, limitKind = '', showSend = true
}) {
  const renderList = (list, dir, cls, getLimit) => {
    if (!list.length) return `<span class="logi-empty">Aucune</span>`;
    if (getLimit) {
      return `<div class="logi-limit-list">${list.map(k => {
        const it = ITEMS[k];
        if (!it) return '';
        const lim = getLimit(k);
        return `<div class="logi-limit-row ${cls}" data-item-tip="${k}">
          <span class="logi-limit-left">${renderItemIcon(k, 16)}<span class="logi-limit-name">${it.name}</span></span>
          <div class="logi-qty-ctrl">
            <button type="button" class="logi-step-btn" data-action="logi-limit-step" data-kind="${limitKind}" data-id="${entityId}" data-dir="${dir}" data-item="${k}" data-delta="-10" title="-10">−</button>
            <input type="number" class="logi-qty-input" min="1" max="${maxCap}" step="10" value="${lim}" data-limit-kind="${limitKind}" data-id="${entityId}" data-dir="${dir}" data-item="${k}" title="Quantité cible (1 à ${maxCap})" />
            <button type="button" class="logi-step-btn" data-action="logi-limit-step" data-kind="${limitKind}" data-id="${entityId}" data-dir="${dir}" data-item="${k}" data-delta="10" title="+10">+</button>
            <button type="button" class="logi-rm-btn" data-action="${toggleAction}" data-id="${entityId}" data-dir="${dir}" data-item="${k}" title="Retirer ${it.name}">×</button>
          </div>
        </div>`;
      }).join('')}</div>`;
    }
    return `<div class="logi-pills">${list.map(k => {
      const it = ITEMS[k];
      if (!it) return '';
      return `<button type="button" class="logi-pill ${cls}" data-action="${toggleAction}" data-id="${entityId}" data-dir="${dir}" data-item="${k}" data-item-tip="${k}" title="Cliquer pour retirer ${it.name}">
        ${renderItemIcon(k, 15)}
        <span>${it.sym}</span>
        <span class="logi-pill-x">×</span>
      </button>`;
    }).join('')}</div>`;
  };
  return `<div class="logi-summary">
    ${showSend ? `<div class="logi-sum-row">
      <div class="logi-sum-lbl send">${sendLabel} <span>(${sendItems.length})</span></div>
      ${renderList(sendItems, sendDir, 'send', getSendLimit)}
    </div>` : ''}
    <div class="logi-sum-row">
      <div class="logi-sum-lbl recv">${recvLabel} <span>(${recvItems.length})</span></div>
      ${renderList(recvItems, recvDir, 'recv', getRecvLimit)}
    </div>
  </div>`;
}

function renderMultiItemFilterGrid(items, { action, id, dir, activeList, otherList }) {
  const activeSet = new Set(activeList);
  const otherSet = new Set(otherList);
  const isRecv = dir === 'recv' || dir === 'request';
  const dirCls = isRecv ? 'dir-recv' : 'dir-send';
  const chips = items.map(it => {
    const isOn = activeSet.has(it.id);
    const isOther = otherSet.has(it.id);
    const badge = isOn ? `<span class="filter-chip-mark">✓</span>` : (isOther ? `<span class="filter-chip-other" title="Actif dans l'autre sens (clic pour basculer)">⇄</span>` : '');
    return `<button type="button" class="filter-chip ${isOn ? `active ${dirCls}` : ''} ${isOther ? 'other-dir' : ''}" data-action="${action}" data-id="${id}" data-dir="${dir}" data-item="${it.id}" data-item-tip="${it.id}">
      ${renderItemIcon(it.id, 17)}
      <span class="filter-chip-name">${it.name}</span>
      ${badge}
    </button>`;
  }).join('');
  return `<div class="filter-grid">${chips}</div>`;
}

function renderItemFilterGrid(items, { action, id, selected = null, attrName = 'filter', allLabel = null, extraAttr = '' }) {
  const allBtn = allLabel
    ? `<button type="button" class="filter-chip filter-chip-all ${!selected ? 'active' : ''}" data-action="${action}" data-id="${id}" data-${attrName}="">${allLabel}</button>`
    : '';
  const chips = items.map(it =>
    `<button type="button" class="filter-chip ${selected === it.id ? 'active' : ''}" data-action="${action}" data-id="${id}" data-${attrName}="${it.id}"${extraAttr} data-item-tip="${it.id}">
      ${renderItemIcon(it.id, 17)}
      <span class="filter-chip-name">${it.name}</span>
    </button>`
  ).join('');
  return `<div class="filter-grid">${allBtn}${chips}</div>`;
}

function renderDiagnosticsHtml(diags) {
  if (!diags || !diags.length) return '';
  return `<div class="diag-list">${diags.map(d => {
    const btns = (d.actions || []).map(a =>
      `<button type="button" class="btn" data-action="${a.action}" ${a.arg ? `data-arg="${a.arg}"` : ''}>${a.label}</button>`
    ).join('');
    return `<div class="diag-box ${d.severity}">
      <div class="diag-title">${d.title}</div>
      <div class="diag-detail">${d.detail}</div>
      ${btns ? `<div class="diag-actions">${btns}</div>` : ''}
    </div>`;
  }).join('')}</div>`;
}

export function closeInspector() {
  const el = document.getElementById('inspector');
  el.classList.remove('open');
  const body = document.getElementById('insp-body');
  if (body) body.dataset.lastHtml = '';
}

export function renderInvRows(inv, takeOpts = null) {
  const entries = Object.entries(inv).filter(([, q]) => q > 0);
  if (!entries.length) {
    return `<div style="font-size:12px;color:var(--text-2);padding:4px 0;">Vide</div>`;
  }
  return `<div class="inv-list">${entries.map(([k, q]) => {
    const it = ITEMS[k];
    if (!it) return '';
    const takeAttr = takeOpts
      ? ` data-action="take" data-id="${takeOpts.entityId}" data-pool="${takeOpts.pool}" data-item="${k}" title="Clic : +1 au Hub · Shift+Clic : +10 au Hub"`
      : '';
    const cls = takeOpts ? 'inv-row takeable' : 'inv-row';
    return `<div class="${cls}"${takeAttr} data-item-tip="${k}">
      <div class="inv-left">${renderItemIcon(k, 18)}<span>${it.name}</span></div>
      <span class="inv-qty">${q}</span>
    </div>`;
  }).join('')}</div>`;
}

function renderHubStockGrid(inv) {
  const orderedIds = Object.keys(ITEMS).filter(k => (inv[k] || 0) > 0);
  if (!orderedIds.length) {
    return `<div style="font-size:12px;color:var(--text-2);padding:4px 0;">Vide</div>`;
  }
  return `<div class="hub-inv-grid">${orderedIds.map(k => {
    const it = ITEMS[k];
    const q = inv[k] || 0;
    return `<button type="button" class="hub-inv-cell" style="border-top-color:${it.color}" data-action="diag-codex" data-arg="${k}" data-item-tip="${k}">
      <span class="hub-inv-top">${renderItemIcon(k, 18)}<span class="hub-inv-qty">${q}</span></span>
      <span class="hub-inv-name">${it.name}</span>
    </button>`;
  }).join('')}</div>`;
}

function getDiscoveredItems(includeId = null) {
  const allowed = new Set();
  for (const it of Object.values(ITEMS)) {
    if (it.raw) allowed.add(it.id);
  }
  for (const r of Object.values(RECIPES)) {
    if (!r.unlocked) continue;
    for (const k of Object.keys(r.in)) allowed.add(k);
    for (const k of Object.keys(r.out)) allowed.add(k);
  }
  const hub = Sim.getHub();
  if (hub) {
    for (const [k, q] of Object.entries(hub.inv)) {
      if (q > 0 && ITEMS[k]) allowed.add(k);
    }
  }
  if (Array.isArray(includeId)) {
    for (const k of includeId) { if (k && ITEMS[k]) allowed.add(k); }
  } else if (includeId && ITEMS[includeId]) {
    allowed.add(includeId);
  }
  return Object.values(ITEMS).filter(it => allowed.has(it.id));
}

function scanBeltLine(startEnt) {
  const startLane = Sim.getBeltLaneInfo(startEnt);
  const tileItems = {};
  const lineItems = {};
  let tileTotal = 0;
  let lineTotal = 0;
  if (!startLane) return { tileItems, tileTotal, lineItems, lineTotal, tiles: 0 };

  for (const it of startLane.items) {
    tileItems[it.item] = (tileItems[it.item] || 0) + 1;
    tileTotal++;
  }

  const line = Sim.collectBeltLineEntities(startEnt);
  for (const seg of line) {
    const lane = Sim.getBeltLaneInfo(seg);
    if (!lane) continue;
    for (const it of lane.items) {
      lineItems[it.item] = (lineItems[it.item] || 0) + 1;
      lineTotal++;
    }
  }

  return { tileItems, tileTotal, lineItems, lineTotal, tiles: line.length };
}

function renderResourceRow(itemId, count, cap, hubQty, highlightOk = null, takeOpts = null, rateStr = null) {
  const it = ITEMS[itemId];
  if (!it) return '';
  const qtyCol = highlightOk === null
    ? 'var(--text-0)'
    : highlightOk ? 'var(--ok)' : 'var(--warn)';
  const capTxt = cap !== null ? `/${cap}` : '';
  const rateHtml = rateStr ? `<span class="prod-rate-tag">${rateStr}</span>` : '';
  const hubTxt = hubQty !== null ? `<span style="color:var(--text-2);font-size:10px;margin-left:5px;">(${hubQty})</span>` : '';
  const canTake = Boolean(takeOpts && count > 0);
  const takeAttr = canTake
    ? ` data-action="take" data-id="${takeOpts.entityId}" data-pool="${takeOpts.pool}" data-item="${itemId}" title="Clic : +1 au Hub · Shift+Clic : +10 au Hub · (${hubQty ?? 0} au Hub)"`
    : '';
  return `<div class="${canTake ? 'inv-row takeable' : 'inv-row'}"${takeAttr} data-item-tip="${itemId}">
    <div class="inv-left" style="min-width:0;">
      ${renderItemIcon(itemId, 18)}
      <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${it.name}</span>
    </div>
    ${rateHtml}
    <span class="inv-qty" style="color:${qtyCol};flex-shrink:0;">${count}${capTxt}${hubTxt}</span>
  </div>`;
}

function renderHandCraftRows(filterInputId = null) {
  const hub = Sim.getHub();
  if (!hub) return '';

  const list = Object.values(RECIPES).filter(r => {
    if (!r.unlocked || !r.handcraft) return false;
    if (filterInputId && !r.in[filterInputId]) return false;
    return true;
  });

  if (!list.length) {
    return `<div style="font-size:11px;color:var(--text-2);">Aucune recette manuelle disponible.</div>`;
  }

  return `<div class="recipe-list">${list.map(r => {
    const can = Sim.canHandCraft(r.id);
    const outKey = Object.keys(r.out)[0];
    const outItem = ITEMS[outKey];
    const outHave = hub.inv[outKey] || 0;
    const inParts = Object.entries(r.in).map(([k, q]) => {
      const have = hub.inv[k] || 0;
      const col = have >= q ? 'var(--ok)' : 'var(--warn)';
      return `<span style="color:${col}">${ITEMS[k].sym} ${have}/${q}</span>`;
    }).join(' + ');

    return `<div class="inv-row" style="gap:8px;padding:6px 7px;">
      <div style="display:flex;flex-direction:column;gap:2px;min-width:0;flex:1;">
        <div style="display:flex;align-items:center;gap:6px;" data-item-tip="${outKey}">
          ${renderItemIcon(outKey, 18)}
          <span style="font-weight:700;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${r.name}</span>
          <span style="font-family:var(--font-mono);font-size:10px;color:var(--text-2);margin-left:auto;">Hub: ${outHave}</span>
        </div>
        <div style="font-family:var(--font-mono);font-size:10px;color:var(--text-1);">${inParts}</div>
      </div>
      <button class="btn ${can ? 'ok' : ''}" ${!can ? 'disabled' : ''} data-action="handcraft" data-recipe="${r.id}" style="padding:4px 8px;flex-shrink:0;">+1</button>
    </div>`;
  }).join('')}</div>`;
}

let lastPrevCanvas = null;

function setBodyIfChanged(html, previewTexKey) {
  const body = document.getElementById('insp-body');
  if (!body) return;
  morphInnerHtml(body, html);
  if (previewTexKey) {
    const pcEl = document.getElementById('insp-prev-c');
    if (pcEl && (pcEl !== lastPrevCanvas || body.dataset.texKey !== previewTexKey)) {
      const pc = pcEl.getContext('2d');
      if (pc && Atlas.tex[previewTexKey]) {
        pc.imageSmoothingEnabled = false;
        pc.clearRect(0, 0, pcEl.width, pcEl.height);
        pc.drawImage(Atlas.tex[previewTexKey], 0, 0);
        body.dataset.texKey = previewTexKey;
        lastPrevCanvas = pcEl;
      }
    }
  }
}

export function setFilter(id, f) {
  const e = State.entities.get(id);
  if (e) { e.filter = f; renderInspector(); }
}

export function revSorter(id) {
  const e = State.entities.get(id);
  if (e) { e.dir = (e.dir + 2) % 4; renderInspector(); }
}

export function setRecipe(id, r) {
  const e = State.entities.get(id);
  if (e) { e.recipeId = r; e.recipeAuto = false; e.progress = 0; renderInspector(); }
}

export function rotEnt(id) {
  const e = State.entities.get(id);
  if (e) {
    e.dir = (e.dir + 1) % 4;
    if (e.type === 'splitter') {
      const p = getSplitterPorts(e);
      e.splitPorts = [p[3], p[0], p[1], p[2]];
      if (e.splitFilterDir !== null && e.splitFilterDir !== undefined) {
        e.splitFilterDir = (e.splitFilterDir + 1) % 4;
      }
    }
    renderInspector();
  }
}

export function decEnt(id) {
  const e = State.entities.get(id);
  if (e) { e.deconReq = true; toast('Démolition marquée.'); }
}

export function doHandMine(tx, ty) {
  const res = Sim.handMine(tx, ty);
  if (!res.ok) {
    State.selectedOre = null;
    closeInspector();
    return;
  }
  SFX.play('mine');
  if (res.remaining <= 0) {
    toast(`Gisement épuisé (${ITEMS[res.type].name}).`);
  }
  renderInspector();
  if (onHudRefresh) onHudRefresh();
}

export function doHandCraft(recipeId) {
  if (!Sim.handCraft(recipeId)) return;
  SFX.play('craft');
  renderInspector();
  if (onHudRefresh) onHudRefresh();
}

function renderCraftPanel() {
  document.getElementById('inspector').classList.add('open');
  document.getElementById('insp-title').textContent = 'Fabrication Manuelle';
  const html = `
    <div style="font-size:11px;color:var(--text-1);line-height:1.4;">
      Fabriquez des composants simples <b>1 par 1</b> depuis le stock du Hub. Pour récolter du minerai à la main, cliquez directement sur un gisement.
    </div>
    <div>
      <div class="section-lbl">Recettes Simples (Stock du Hub)</div>
      ${renderHandCraftRows()}
    </div>
  `;
  setBodyIfChanged(html, null);
}

function renderOreInspector() {
  const { tx, ty } = State.selectedOre;
  const ore = State.ores.get(keyXY(tx, ty));
  if (!ore) {
    State.selectedOre = null;
    closeInspector();
    return;
  }

  document.getElementById('inspector').classList.add('open');
  const it = ITEMS[ore.type];
  const hub = Sim.getHub();
  const inHub = hub ? (hub.inv[ore.type] || 0) : 0;
  const pct = Math.max(0, Math.min(100, Math.round((ore.amount / ore.max) * 100)));

  document.getElementById('insp-title').textContent = `Analyse · ${it.name}`;

  const matchingRecipes = Object.values(RECIPES).filter(r => r.unlocked && r.handcraft && r.in[ore.type]);
  let html = `<div class="insp-top">
    <canvas id="insp-prev-c" class="insp-icon" width="32" height="32"></canvas>
    <div style="flex:1;">
      <div style="display:flex;align-items:center;gap:6px;" data-item-tip="${ore.type}">
        ${renderItemIcon(ore.type, 20)}
        <span style="font-weight:700;font-size:12px;">${it.name}</span>
      </div>
      <div style="font-size:10px;font-family:var(--font-mono);color:var(--text-1);margin-top:3px;">
        Case (${tx}, ${ty}) · Hub : ${inHub} ${it.sym}
      </div>
    </div>
  </div>
  <div>
    <div class="section-lbl">Réserve du gisement (${ore.amount} / ${ore.max})</div>
    <div class="bar-bg"><div class="bar-fill" style="width:${pct}%;background:${it.color}"></div></div>
  </div>
  <div style="display:flex;gap:6px;">
    <button class="btn ok" style="flex:1;justify-content:center;padding:8px 10px;" data-action="handmine" data-tx="${tx}" data-ty="${ty}">
      Récolter (+1 ${it.sym})
    </button>
  </div>`;

  if (matchingRecipes.length) {
    html += `<div>
      <div class="section-lbl">Craft Rapide (${it.sym} → Hub)</div>
      ${renderHandCraftRows(ore.type)}
    </div>`;
  }

  setBodyIfChanged(html, 'ore_' + ore.type);
}

function renderLineInspector() {
  const ents = (State.selectedLineIds || [])
    .map(id => State.entities.get(id))
    .filter(e => e && Sim.getBeltLaneInfo(e));

  if (!ents.length) {
    State.selectedLineIds = null;
    closeInspector();
    return;
  }
  State.selectedLineIds = ents.map(e => e.id);

  document.getElementById('inspector').classList.add('open');
  const sorterCount = ents.filter(e => isSorterType(e.type)).length;
  const subLabel = sorterCount > 0 ? ` · dont ${sorterCount} sorter${sorterCount > 1 ? 's' : ''}` : '';
  document.getElementById('insp-title').textContent = `Ligne de Tapis (${ents.length} cases)`;

  const lineItems = {};
  let totalItems = 0;
  let minRate = Infinity;
  let minTier = 3;
  const tierCounts = { 1: 0, 2: 0, 3: 0 };

  for (const e of ents) {
    const lane = Sim.getBeltLaneInfo(e);
    const bType = isBeltType(e.type) ? e.type : e.underBelt.type;
    const tier = BUILDINGS[bType]?.tier || 1;
    tierCounts[tier] = (tierCounts[tier] || 0) + 1;
    if (tier < minTier) minTier = tier;
    const r = getBeltRate(bType);
    if (r < minRate) minRate = r;
    for (const it of lane.items) {
      lineItems[it.item] = (lineItems[it.item] || 0) + 1;
      totalItems++;
    }
  }

  const tierSummary = [1, 2, 3]
    .filter(t => tierCounts[t] > 0)
    .map(t => `${tierCounts[t]}× MK${t}`)
    .join(' · ');

  const upgradeButtons = ['belt2', 'belt3']
    .filter(bId => BUILDINGS[bId].unlocked && BUILDINGS[bId].tier > minTier)
    .map(bId => `<button class="btn ok" data-action="line-upgrade" data-belt="${bId}">⬆ Améliorer en ${BUILDINGS[bId].name}</button>`)
    .join('');

  const repId = ents[0].id;
  const html = `
    <div style="font-size:11px;color:var(--text-1);">
      <b>${ents.length} cases sélectionnées</b>${subLabel}<br/>
      <span style="font-family:var(--font-mono);font-size:10px;">${tierSummary}</span>
    </div>
    <div>
      <div class="section-lbl">Débit de la ligne</div>
      <div class="detail-row"><span>Goulot (min.)</span><span style="color:var(--ok)">${formatRate(minRate)}</span></div>
    </div>
    <div>
      <div class="section-lbl">Ressources sur la ligne (${totalItems}) · Clic → Hub (Shift ×10)</div>
      ${renderInvRows(lineItems, { entityId: repId, pool: 'belt_line' })}
      ${totalItems > 0 ? `<button class="btn" style="margin-top:6px;width:100%;justify-content:center;" data-action="line-empty">Tout vider → Hub (${totalItems})</button>` : ''}
    </div>
    <div>
      <div class="section-lbl">Actions sur toute la ligne</div>
      <div style="display:flex;flex-direction:column;gap:6px;">
        <button class="btn ok" data-action="copy-bp">Copier en Plan (Ctrl+C)</button>
        <button class="btn" data-action="line-reverse">⇄ Inverser le sens de toute la ligne</button>
        ${upgradeButtons}
        <button class="btn crit" data-action="line-decon">✕ Démolir toute la ligne (${ents.length} cases)</button>
      </div>
    </div>
  `;
  setBodyIfChanged(html, null);
}

function getUpgradeCandidates(curType) {
  const curDef = BUILDINGS[curType];
  if (!curDef || !curDef.family || !curDef.tier) return [];
  return Object.values(BUILDINGS)
    .filter(b =>
      b.buildable &&
      b.unlocked &&
      b.family === curDef.family &&
      (b.tier || 0) > (curDef.tier || 0) &&
      b.size === curDef.size
    )
    .sort((a, b) => (a.tier || 0) - (b.tier || 0));
}

function renderUpgradeCardHtml(candidates, actionName, id, pendingGhost) {
  if (pendingGhost) {
    const pDef = BUILDINGS[pendingGhost.type];
    return `<div class="insp-card" style="border-color:rgba(95,168,118,0.45);">
      <div class="section-lbl"><span>Amélioration en cours</span><span style="color:var(--ok);font-family:var(--font-mono);">Drone en route</span></div>
      <div style="font-size:11.5px;color:var(--text-1);">Passage vers <b>${pDef ? pDef.name : pendingGhost.type}</b> planifié.</div>
    </div>`;
  }
  if (!candidates.length) return '';
  const btns = candidates.map(b => {
    const costStr = Object.entries(b.cost || {})
      .map(([k, q]) => `${q} ${ITEMS[k]?.sym || k}`)
      .join(', ');
    const label = candidates.length === 1 ? `⬆ Améliorer en ${b.name}` : `⬆ MK${b.tier}`;
    return `<button type="button" class="btn ok" style="flex:1;justify-content:center;font-size:11px;" data-action="${actionName}" data-id="${id}" data-target="${b.id}" title="${b.name} — Coût : ${costStr || 'Gratuit'}">${label}</button>`;
  }).join('');
  const nextCost = Object.entries(candidates[0].cost || {})
    .map(([k, q]) => `${q} ${ITEMS[k]?.sym || k}`)
    .join(' · ');
  return `<div class="insp-card">
    <div class="section-lbl"><span>Amélioration sur place</span><span class="section-hint">${nextCost ? `MK${candidates[0].tier} : ${nextCost}` : ''}</span></div>
    <div style="display:flex;gap:5px;flex-wrap:wrap;">${btns}</div>
  </div>`;
}

function renderSorterInspector() {
  const s = State.sorters.get(State.selectedSorterId);
  if (!s) {
    State.selectedSorterId = null;
    closeInspector();
    return;
  }

  document.getElementById('inspector').classList.add('open');
  const def = BUILDINGS[s.type];
  document.getElementById('insp-title').textContent = `${def.name} #${s.id}`;

  const src = Sim.getAt(s.fromX, s.fromY);
  const dst = Sim.getAt(s.toX, s.toY);
  const srcName = src ? BUILDINGS[src.type].name : 'Vide';
  const dstName = dst ? BUILDINGS[dst.type].name : 'Vide';

  let diag = '';
  let diagCol = 'var(--text-1)';
  if (!s.powered) {
    diag = 'Hors réseau ⚡ — Reliez un pylône à portée.';
    diagCol = 'var(--warn)';
  } else if (!src || !dst) {
    diag = 'Extrémité déconnectée (bâtiment ou tapis manquant).';
    diagCol = 'var(--warn)';
  } else {
    const avail = [...new Set(listExtractableItems(src, (s.dir + 2) % 4))];
    const dstRec = isCrafterType(dst.type) ? RECIPES[dst.recipeId] : null;
    const reqStr = dstRec ? Object.keys(dstRec.in).map(k => `${ITEMS[k].name} (${ITEMS[k].sym})`).join(' + ') : '';

    if (dstRec && s.filter && !dstRec.in[s.filter]) {
      diag = `Filtre incompatible : filtre sur ${ITEMS[s.filter].name} (${ITEMS[s.filter].sym}), mais ${dstName} attend ${reqStr}.`;
      diagCol = 'var(--warn)';
    } else if (avail.length > 0 && !avail.some(it => (!s.filter || it === s.filter) && Sim.canInsert(dst, it, s.dir))) {
      if (dstRec && avail.every(it => !dstRec.in[it])) {
        const gotStr = avail.map(k => `${ITEMS[k].name} (${ITEMS[k].sym})`).join(', ');
        diag = `Item refusé : ${srcName} contient ${gotStr}, mais ${dstName} attend ${reqStr}.`;
      } else if (s.filter && !avail.includes(s.filter)) {
        diag = `En attente de ${ITEMS[s.filter].name} (${ITEMS[s.filter].sym}) (filtre actif).`;
      } else {
        diag = `Sortie pleine (${dstName}).`;
      }
      diagCol = 'var(--warn)';
    } else if (dstRec) {
      const reqs = Object.keys(dstRec.in).map(k => ITEMS[k].sym).join(' + ');
      diag = `${srcName} → ${dstName} (attend : ${reqs})`;
      diagCol = 'var(--ok)';
    } else {
      diag = `${srcName} → ${dstName}`;
      diagCol = 'var(--ok)';
    }
  }

  const sorterMax = getSorterRate(s.type, false);
  const sorterLive = getSorterRate(s.type, s.powered);
  const filterItems = getDiscoveredItems(s.filter);

  const sorterDiags = [];
  if (!s.paused && !s.powered) {
    sorterDiags.push({
      severity: 'crit',
      title: '⚡ Sorter hors réseau électrique',
      detail: 'Pose un <b>Pylône</b> relié au Hub ou à une Centrale (touche <b>[E]</b>).',
      actions: [
        { label: 'Voir réseau [E]', action: 'diag-elec' },
        { label: 'Poser Pylône', action: 'diag-tool', arg: 'pylon' }
      ]
    });
  }

  const sStatusBadge = s.paused
    ? '<span class="insp-badge warn">⏸ En pause</span>'
    : !s.powered
      ? '<span class="insp-badge crit">⚡ Hors réseau</span>'
      : s.active
        ? '<span class="insp-badge ok">● Actif</span>'
        : '<span class="insp-badge">En attente</span>';

  const sorterPendingUpgrade = Array.from(State.ghosts.values()).find(g => g.upgradeSorterId === s.id);
  const sorterUpgradeHtml = renderUpgradeCardHtml(
    getUpgradeCandidates(s.type),
    'upgrade-sorter',
    s.id,
    sorterPendingUpgrade
  );

  const html = `
    <div class="insp-top">
      <canvas id="insp-prev-c" class="insp-icon" width="32" height="32"></canvas>
      <div class="insp-top-info">
        <div class="insp-status-row">
          ${sStatusBadge}
          <span style="font-family:var(--font-mono);font-size:11px;color:var(--ok);">${s.paused ? '0 /s' : formatRate(s.powered ? sorterLive : sorterMax)}</span>
        </div>
        <div class="insp-meta-strip">
          <span class="insp-meta-pill">${s.len} case${s.len > 1 ? 's' : ''} · ${DIR_NAME[s.dir]}</span>
          <span class="insp-meta-pill">${s.paused ? '0 MW' : `${def.powerMW.toFixed(2)} MW`}</span>
        </div>
      </div>
    </div>
    <div class="insp-actions">
      <button type="button" class="btn" data-action="sorter-move" data-id="${s.id}">Déplacer</button>
      <button type="button" class="btn ${s.paused ? 'ok' : ''}" data-action="sorter-pause" data-id="${s.id}">${s.paused ? '▶ Redémarrer' : '⏸ Stopper'}</button>
      <button type="button" class="btn" data-action="sorter-rev" data-id="${s.id}">⇄ Inverser</button>
      <button type="button" class="btn crit" data-action="sorter-decon" data-id="${s.id}">Démolir</button>
    </div>
    ${sorterUpgradeHtml}
    ${s.paused ? '<div class="insp-pause-strip"><span>⏸ Sorter arrêté</span><span>0 MW</span></div>' : ''}
    ${renderDiagnosticsHtml(sorterDiags)}
    <div class="insp-card">
      <div class="section-lbl"><span>Liaison</span><span class="section-hint">${srcName} → ${dstName}</span></div>
      <div style="font-size:11px;color:${diagCol};">${diag}</div>
    </div>
    <div class="insp-card">
      <div class="section-lbl">Filtre</div>
      ${renderItemFilterGrid(filterItems, { action: 'sorter-filter', id: s.id, selected: s.filter, attrName: 'filter', allLabel: 'Tout (sans filtre)' })}
    </div>
  `;
  setBodyIfChanged(html, 'icon_' + s.type);
}

function countConnectedBeltGhosts(startGhost) {
  if (!startGhost || !isBeltType(startGhost.type)) return 0;
  const visited = new Set([startGhost.id]);
  const queue = [startGhost];
  while (queue.length && visited.size < 256) {
    const cur = queue.shift();
    for (let d = 0; d < 4; d++) {
      const gid = State.ghostGrid.get(keyXY(cur.x + DX[d], cur.y + DY[d]));
      if (!gid || visited.has(gid)) continue;
      const nb = State.ghosts.get(gid);
      if (nb && isBeltType(nb.type)) {
        visited.add(nb.id);
        queue.push(nb);
      }
    }
  }
  return visited.size;
}

function renderGhostInspector() {
  const g = State.ghosts.get(State.selectedGhostId);
  if (!g) {
    State.selectedGhostId = null;
    closeInspector();
    return;
  }

  document.getElementById('inspector').classList.add('open');
  const def = BUILDINGS[g.type];
  const hub = Sim.getHub();
  const cost = def?.cost || {};
  const gx = g.isSorterGhost ? (g.fromX + g.toX + 1) / 2 : g.x + g.size / 2;
  const gy = g.isSorterGhost ? (g.fromY + g.toY + 1) / 2 : g.y + g.size / 2;
  const hasSrc = Boolean(Sim.findNearestStorageWith(gx, gy, cost));
  const missing = Sim.getMissingCost(cost);
  const isUpgrade = Boolean(g.upgradeFromId || g.upgradeSorterId);

  document.getElementById('insp-title').textContent = `Chantier · ${def.name}`;

  const statusHtml = g.droneId
    ? `<span style="color:var(--ok);font-weight:700;">Drone en route pour construire...</span>`
    : hasSrc
      ? `<span style="color:var(--text-0);">En attente d'un drone libre...</span>`
      : missing.length
        ? `<span style="color:var(--warn);font-weight:700;">En attente de matériaux</span>`
        : `<span style="color:var(--warn);">Matériaux répartis entre plusieurs stockages</span>`;

  const specs = [];
  if (g.isSorterGhost) {
    const src = Sim.getAt(g.fromX, g.fromY);
    const dst = Sim.getAt(g.toX, g.toY);
    const len = Math.max(Math.abs(g.toX - g.fromX), Math.abs(g.toY - g.fromY));
    specs.push(['Trajet', `${src ? BUILDINGS[src.type].name : 'Vide'} → ${dst ? BUILDINGS[dst.type].name : 'Vide'}`]);
    specs.push(['Portée', `${len} case${len > 1 ? 's' : ''}`]);
    specs.push(['Transfert', formatRate(getSorterRate(g.type, true))]);
    if (g.bpFilter && ITEMS[g.bpFilter]) {
      specs.push(['Filtre choisi', `${ITEMS[g.bpFilter].name} (${ITEMS[g.bpFilter].sym})`]);
    }
  } else {
    specs.push(['Empreinte', `${def.size}×${def.size} · Case (${g.x}, ${g.y})`]);
    if (isBeltType(g.type)) specs.push(['Transfert', formatRate(getBeltRate(g.type))]);
    else if (isExtractorType(g.type)) specs.push([isPumpType(g.type) ? 'Pompage' : 'Extraction', formatRate(getMinerRate(g.type, 1))]);
    else if (isCrafterType(g.type)) specs.push(['Vitesse', `×${def.speedMult || 1}`]);
    else if (g.type === 'wind') {
      const ds = getPlanetDayState();
      specs.push(['Production (24h/24)', `${(def.genMW * State.powerGenMult * ds.windMult).toFixed(2)} MW (vent ×${ds.windMult})`]);
    }
    else if (g.type === 'coalgen') specs.push(['Production', `${(def.genMW * State.powerGenMult).toFixed(1)} MW`]);
    else if (g.type === 'solar') {
      const ds = getPlanetDayState();
      specs.push(['Production (midi)', `${(def.genMW * State.powerGenMult * (State.solarBonusMult || 1) * ds.solarMult).toFixed(2)} MW (0 MW nuit)`]);
    }
    else if (g.type === 'splitter') specs.push(['Mode', 'Répartiteur 50/50 + filtre']);
    else if (g.type === 'accumulator') specs.push(['Stockage', `${def.maxMJ || 120} MJ · Décharge ${def.maxDischargeMW || 3.5} MW`]);
    else if (g.type === 'geothermal') {
      const ds = getPlanetDayState();
      const gm = getGeothermalMult((State.planets.get(State.activePlanetId)?.ambientTemp ?? 20) + (ds.weatherTempDelta || 0));
      specs.push(['Production (24h/24)', `${(def.genMW * State.powerGenMult * gm).toFixed(1)} MW (×${gm})`]);
    }
    else if (g.type === 'nuclear') specs.push(['Production', `${(def.genMW * State.powerGenMult).toFixed(1)} MW (Uranium / Isotope)`]);
    else if (g.type === 'radiator') specs.push(['Refroidissement', `-${Math.round(def.coolPower * State.coolMult)} °C`]);
    else if (g.type === 'silo') specs.push(['Capacité', `${Sim.getSiloCap()} unités`]);
    else if (g.type === 'orbital_hub') specs.push(['Flotte & Lot', `0–${def.maxCargos || 10} cargos · lot ${def.batchSize || 25}`]);
  }
  if (def.powerMW > 0) specs.push(['Consommation', `${def.powerMW} MW`]);

  const planetTotals = {};
  for (const ent of State.entities.values()) {
    if (ent.type !== 'hub' && ent.type !== 'silo') continue;
    for (const [k, q] of Object.entries(ent.inv || {})) {
      planetTotals[k] = (planetTotals[k] || 0) + q;
    }
  }
  const costRows = Object.entries(cost).map(([k, q]) => {
    const it = ITEMS[k] || { name: k, sym: k, color: '#666' };
    const have = planetTotals[k] || 0;
    const ok = have >= q;
    return `<div class="inv-row" data-item-tip="${k}">
      <div class="inv-left">${renderItemIcon(k, 17)}<span>${it.name}</span></div>
      <span class="inv-qty" style="color:${ok ? 'var(--ok)' : 'var(--warn)'}">${have} / ${q}</span>
    </div>`;
  }).join('');

  const beltLineCount = (!g.isSorterGhost && isBeltType(g.type)) ? countConnectedBeltGhosts(g) : 0;

  let html = `<div class="insp-top">
    <canvas id="insp-prev-c" class="insp-icon" width="32" height="32"></canvas>
    <div>
      <div style="font-weight:700;font-size:13.5px;">${def.name}${isUpgrade ? ' (Amélioration)' : ''}</div>
      <div style="font-size:11.5px;color:var(--text-1);margin-top:2px;">${statusHtml}</div>
    </div>
  </div>
  <div style="display:flex;flex-direction:column;gap:4px;">
    <div class="section-lbl">Détails du Chantier</div>
    ${specs.map(([lbl, val]) => `<div class="detail-row"><span>${lbl}</span><span>${val}</span></div>`).join('')}
  </div>
  <div>
    <div class="section-lbl">Matériaux Requis (Hub + Silos)</div>
    <div class="inv-list">${costRows || '<div style="font-size:12px;color:var(--ok);">Gratuit</div>'}</div>
  </div>`;

  if (missing.length) {
    html += `<div style="display:flex;gap:6px;">
      <button type="button" class="btn" style="flex:1;justify-content:center;" data-action="open-craft">Ouvrir Craft Manuel [F]</button>
    </div>`;
  }

  html += `<div style="display:flex;flex-direction:column;gap:6px;margin-top:4px;">
    <button type="button" class="btn crit" style="justify-content:center;padding:8px 10px;" data-action="cancel-ghost" data-id="${g.id}">
      Annuler ce chantier
    </button>
    ${beltLineCount > 1 ? `<button type="button" class="btn crit" style="justify-content:center;" data-action="cancel-ghost-line" data-id="${g.id}">
      Annuler toute la ligne (${beltLineCount} tapis)
    </button>` : ''}
  </div>`;

  setBodyIfChanged(html, 'icon_' + g.type);
}

function renderMultiSelInspector() {
  const ents = (State.multiSelIds || []).map(id => State.entities.get(id)).filter(Boolean);
  const sorters = (State.multiSelSorterIds || []).map(id => State.sorters.get(id)).filter(Boolean);
  if (!ents.length && !sorters.length) {
    State.multiSelIds = [];
    State.multiSelSorterIds = [];
    closeInspector();
    return;
  }

  document.getElementById('inspector').classList.add('open');
  const totalCount = ents.length + sorters.length;
  document.getElementById('insp-title').textContent = `Sélection Multiple (${totalCount})`;

  const typeCounts = {};
  const totalCost = {};
  for (const e of ents) {
    typeCounts[e.type] = (typeCounts[e.type] || 0) + 1;
    for (const [k, q] of Object.entries(BUILDINGS[e.type]?.cost || {})) {
      totalCost[k] = (totalCost[k] || 0) + q;
    }
  }
  for (const s of sorters) {
    typeCounts[s.type] = (typeCounts[s.type] || 0) + 1;
    for (const [k, q] of Object.entries(BUILDINGS[s.type]?.cost || {})) {
      totalCost[k] = (totalCost[k] || 0) + q;
    }
  }

  const listRows = Object.entries(typeCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([t, q]) => `<div class="detail-row"><span>${BUILDINGS[t]?.name || t}</span><span>×${q}</span></div>`)
    .join('');

  const costRows = Object.entries(totalCost).map(([k, q]) => {
    const it = ITEMS[k] || { name: k, sym: k, color: '#666' };
    return `<div class="inv-row" data-item-tip="${k}">
      <div class="inv-left">${renderItemIcon(k, 17)}<span>${it.name}</span></div>
      <span class="inv-qty">${q}</span>
    </div>`;
  }).join('');

  const html = `
    <div style="font-size:12px;color:var(--text-1);line-height:1.45;">
      Ajoute ou retire des bâtiments avec <b>Shift + Clic</b>, ou trace un rectangle avec <b>Shift + Glisser</b>.
    </div>
    <div style="display:flex;flex-direction:column;gap:4px;">
      <div class="section-lbl">Éléments sélectionnés (${totalCount})</div>
      ${listRows}
    </div>
    <div>
      <div class="section-lbl">Coût total du module</div>
      <div class="inv-list">${costRows || '<div style="font-size:12px;color:var(--text-2);">Aucun coût</div>'}</div>
    </div>
    <div style="display:flex;flex-direction:column;gap:6px;margin-top:4px;">
      <button type="button" class="btn ok" style="justify-content:center;padding:8px 10px;" data-action="copy-bp">Copier en Plan / Blueprint (Ctrl+C)</button>
      <button type="button" class="btn crit" style="justify-content:center;" data-action="multi-decon">Démolir toute la sélection (${totalCount})</button>
      <button type="button" class="btn" style="justify-content:center;" data-action="multi-clear">Désélectionner</button>
    </div>
  `;
  setBodyIfChanged(html, null);
}

export function renderInspector() {
  if (State.craftOpen) {
    renderCraftPanel();
    return;
  }
  if ((State.multiSelIds && State.multiSelIds.length) || (State.multiSelSorterIds && State.multiSelSorterIds.length)) {
    renderMultiSelInspector();
    return;
  }
  if (State.selectedGhostId) {
    renderGhostInspector();
    return;
  }
  if (State.selectedSorterId) {
    renderSorterInspector();
    return;
  }
  if (State.selectedLineIds && State.selectedLineIds.length) {
    renderLineInspector();
    return;
  }
  if (State.selectedAnomalyId) {
    const anom = ensurePlanetAnomalies().find(a => a.id === State.selectedAnomalyId);
    if (!anom) {
      State.selectedAnomalyId = null;
      closeInspector();
      return;
    }
    const def = ANOMALY_DEFS[anom.kind];
    const st = getAnomalyActivationState(anom);
    document.getElementById('inspector').classList.add('open');
    document.getElementById('insp-title').textContent = `Anomalie : ${def?.name || anom.kind}`;
    const costHtml = Object.entries(anom.cost || {}).map(([k, q]) => {
      const it = ITEMS[k];
      const have = st.stock[k] || 0;
      const ok = have >= q;
      return `<div class="insp-row">
        <span style="display:inline-flex;align-items:center;gap:5px;">${renderItemIcon(k, 16)} ${it?.name || k}</span>
        <span style="font-family:var(--font-mono);color:${ok ? 'var(--ok)' : 'var(--warn)'};">${have} / ${q}</span>
      </div>`;
    }).join('');
    const html = `
      <div class="insp-card" style="border-color:${anom.activated ? '#f5c96b' : (def?.color || '#c47cff')};">
        <div style="font-size:12px;color:var(--text-1);line-height:1.45;margin-bottom:8px;">${def?.lore || ''}</div>
        <div style="padding:7px 9px;background:var(--bg-0);border:1px solid var(--border);border-radius:4px;font-size:12px;">
          <div style="font-size:10px;text-transform:uppercase;color:var(--text-2);font-weight:700;">Bonus permanent</div>
          <div style="color:${anom.activated ? 'var(--ok)' : (def?.color || 'var(--accent)')};font-weight:700;margin-top:2px;">${def?.bonusText || ''}</div>
        </div>
      </div>
      ${anom.activated
        ? `<div class="insp-card" style="border-color:var(--ok);background:rgba(95,168,118,0.08);text-align:center;font-weight:700;color:var(--ok);">Anomalie activée et harmonisée !</div>`
        : `<div class="insp-card">
            <div class="section-lbl"><span>Conditions d'activation</span></div>
            <div class="insp-row">
              <span>Réseau électrique</span>
              <span style="color:${st.powered ? 'var(--ok)' : 'var(--crit)'};font-weight:700;">${st.powered ? 'Connectée (OK)' : 'Non alimentée — pose un Pylône'}</span>
            </div>
            ${costHtml}
            <button type="button" class="btn ${st.powered && st.canAfford ? 'ok' : ''}" style="width:100%;justify-content:center;margin-top:8px;" data-action="activate-anomaly" data-anom="${anom.id}" ${st.powered && st.canAfford ? '' : 'disabled'}>
              Activer l'Anomalie
            </button>
          </div>`}
    `;
    morphInnerHtml(document.getElementById('insp-body'), html);
    return;
  }
  if (State.selectedOre) {
    renderOreInspector();
    return;
  }

  const e = State.entities.get(State.selectedId);
  if (!e) { closeInspector(); return; }

  document.getElementById('inspector').classList.add('open');
  const def = BUILDINGS[e.type];
  const hub = Sim.getHub();
  document.getElementById('insp-title').textContent = `${def.name} #${e.id}`;

  const thresh = 85 + State.heatThreshBonus;
  const tCol = e.temp > thresh ? 'var(--crit)' : e.temp > thresh - 15 ? 'var(--warn)' : 'var(--ok)';
  const statusBadge = e.paused
    ? '<span class="insp-badge warn">⏸ En pause</span>'
    : !e.powered && def.powerMW > 0
      ? '<span class="insp-badge crit">⚡ Hors réseau</span>'
      : e.active
        ? '<span class="insp-badge ok">● Actif</span>'
        : '<span class="insp-badge">En attente</span>';
  const powerPill = def.powerMW > 0
    ? `<span class="insp-meta-pill">${e.paused ? '0 MW' : `${def.powerMW} MW`}</span>`
    : def.genMW
      ? `<span class="insp-meta-pill" style="color:var(--ok)">+${e.paused ? '0' : def.genMW} MW</span>`
      : '';
  const effPill = (isCrafterType(e.type) || isExtractorType(e.type)) && !e.paused && e.powered
    ? `<span class="insp-meta-pill">${Math.round(State.powerSat * Sim.getThermalEff(e.temp) * 100)}%</span>`
    : '';
  const canPause = e.type !== 'hub' && !isBeltType(e.type) && e.type !== 'bridge' && e.type !== 'pylon';
  const diags = e.paused ? [] : getEntityDiagnostics(e);
  const entPendingUpgrade = Array.from(State.ghosts.values()).find(g => g.upgradeFromId === e.id);
  const entUpgradeHtml = renderUpgradeCardHtml(
    getUpgradeCandidates(e.type),
    'upgrade-entity',
    e.id,
    entPendingUpgrade
  );

  let html = `<div class="insp-top">
    <canvas id="insp-prev-c" class="insp-icon" width="32" height="32"></canvas>
    <div class="insp-top-info">
      <div class="insp-status-row">
        ${statusBadge}
        <span style="font-family:var(--font-mono);font-size:11px;color:${tCol};">${Math.round(e.temp)}°C${e.temp > thresh ? ' ⚠' : ''}</span>
      </div>
      <div class="insp-meta-strip">
        <span class="insp-meta-pill">${def.size}×${def.size}</span>
        ${powerPill}
        ${effPill}
      </div>
    </div>
  </div>
  <div class="insp-actions">
    <button type="button" class="btn" data-action="move-ent" data-id="${e.id}">Déplacer</button>
    ${canPause ? `<button type="button" class="btn ${e.paused ? 'ok' : ''}" data-action="toggle-pause" data-id="${e.id}">${e.paused ? '▶ Redémarrer' : '⏸ Stopper'}</button>` : ''}
    ${(isBeltType(e.type) || isSorterType(e.type) || e.type === 'splitter') ? `<button type="button" class="btn" data-action="rot" data-id="${e.id}">Pivoter</button>` : ''}
    ${e.type !== 'hub' ? `<button type="button" class="btn crit" data-action="decon" data-id="${e.id}">Démolir</button>` : ''}
  </div>
  ${entUpgradeHtml}
  ${e.paused ? '<div class="insp-pause-strip"><span>⏸ Arrêtée manuellement</span><span>0 MW · 0 chaleur</span></div>' : ''}
  ${renderDiagnosticsHtml(diags)}`;

  const fam = getFamily(e.type);

  if (fam === 'hub') {
    const hubKinds = Object.keys(ITEMS).filter(k => (e.inv[k] || 0) > 0).length;
    const isHome = State.activePlanetId === (getHomePlanet()?.id || 'terra');
    if (!isHome && !State.interconnectedHubs) {
      const home = getHomePlanet();
      const homeName = home?.name || 'Ta planète mère';
      const hasRelay = Array.from(State.entities.values()).some(x => x.type === 'orbital_hub')
        || Array.from(State.ghosts.values()).some(g => g.type === 'orbital_hub');
      const relayCost = BUILDINGS.orbital_hub?.cost || {};
      const missingRelay = BUILDINGS.orbital_hub?.unlocked && !hasRelay ? Sim.getMissingCost(relayCost) : [];
      const rescueBtn = missingRelay.length
        ? `<div style="margin-top:6px;">
            <button type="button" class="btn ok" style="width:100%;justify-content:center;font-size:11px;" data-action="colony-relay-kit">
              Larguer un kit Relais Orbital depuis ${homeName} (${Object.entries(relayCost).map(([k, q]) => `${q} ${ITEMS[k]?.sym || k}`).join(', ')})
            </button>
          </div>`
        : '';
      html += `<div class="diag-box info">
        <div class="diag-title">Hub local — Rapatriement requis</div>
        <div class="diag-detail">Les ressources stockées ici servent à cette colonie, mais doivent être rapatriées sur <b>${homeName}</b> via un <b>Relais Orbital</b> pour valider tes jalons (jusqu'à la techno <b>7.3 Hubs Interconnectés</b>).</div>
        ${rescueBtn}
      </div>`;
    }
    html += `<div>
      <div class="section-lbl">Réseau Électrique</div>
      <div style="font-size:12px;font-family:var(--font-mono);color:var(--text-1);">
        Production Hub : ${def.genMW.toFixed(1)} MW · Liaison : ${getNodeLinkRadius('hub')} cases · Couverture : ${getNodeSupplyRadius('hub')} cases
      </div>
    </div>`;
    {
      const offerOn = e.hubOffer !== false;
      const { request: hubReqItems } = ensureHubLogistics(e);
      const filterItems = getDiscoveredItems(hubReqItems);
      const defaultBatch = State.turboDrones ? 10 : 5;
      const minBatch = getDroneMinBatch(e, defaultBatch);
      const pickerOpen = logisticsPickerOpenForId === e.id;
      html += `<div class="insp-card">
        <div class="section-lbl">
          <span>Logistique Drones Cargo</span>
          <span class="section-hint">${hubReqItems.length > 0 ? `${hubReqItems.length} demande${hubReqItems.length > 1 ? 's' : ''}` : (offerOn ? 'Offre active' : 'Inactif')}</span>
        </div>
        <div class="detail-row" style="margin-bottom:5px;">
          <span>Offre vers Silos &amp; Relais</span>
          <button type="button" class="btn ${offerOn ? 'ok' : ''}" style="padding:2px 8px;font-size:11px;" data-action="hub-offer" data-id="${e.id}">${offerOn ? 'Actif (Offre)' : 'Désactivé'}</button>
        </div>
        <div style="font-size:10.5px;color:var(--text-2);line-height:1.35;margin-bottom:6px;">
          Les ressources demandées ci-dessous sont livrées au Hub depuis tes <b>Silos Offre</b> et <b>Relais en Réception</b> (et automatiquement exclues de l'Offre du Hub).
        </div>
        ${renderLogisticsSummary(e.id, {
          showSend: false,
          sendLabel: '',
          recvLabel: 'Demande au Hub (Qté cible)',
          sendItems: [],
          recvItems: hubReqItems,
          sendDir: 'offer',
          recvDir: 'request',
          toggleAction: 'hub-toggle-item',
          getRecvLimit: k => getHubItemLimit(e, k),
          maxCap: 5000,
          limitKind: 'hub'
        })}
        ${hubReqItems.length > 0 ? `<div class="logi-limit-row" style="margin-top:4px;">
          <span class="logi-limit-name" title="Les drones attendent qu'au moins ce nombre d'objets manque avant de livrer au Hub">Seuil déclenchement drone</span>
          <div class="logi-qty-ctrl">
            <button type="button" class="logi-step-btn" data-action="drone-batch-step" data-id="${e.id}" data-delta="-5" title="-5">−</button>
            <input type="number" class="logi-qty-input" min="1" max="100" step="5" value="${minBatch}" data-limit-kind="drone-batch" data-id="${e.id}" title="Lot minimum avant d'envoyer un drone (1 à 100)" />
            <button type="button" class="logi-step-btn" data-action="drone-batch-step" data-id="${e.id}" data-delta="5" title="+5">+</button>
          </div>
        </div>` : ''}
        <button type="button" class="btn" style="width:100%;justify-content:space-between;font-size:11px;padding:5px 8px;margin-top:4px;" data-action="toggle-logi-picker" data-id="${e.id}">
          <span>Demander des ressources (multi-sélection)</span>
          <span style="color:#7cd2f5;">${pickerOpen ? 'Fermer ▴' : 'Ouvrir ▾'}</span>
        </button>
        ${pickerOpen ? `
          <div style="margin-top:4px;">
            ${renderMultiItemFilterGrid(filterItems, {
              action: 'hub-toggle-item',
              id: e.id,
              dir: 'request',
              activeList: hubReqItems,
              otherList: []
            })}
          </div>
        ` : ''}
      </div>`;
    }
    html += `<div>
      <div class="section-lbl">Stock du Hub (${hubKinds} types · Clic = Encyclopédie)</div>
      ${renderHubStockGrid(e.inv)}
    </div>`;
    const prestigeIds = ['diamond', 'probe', 'telescope', 'singularity'];
    const showPrestige = Boolean(State.unlockedTech.opt_sci_1 || State.unlockedTech.opt_carb_3) ||
      prestigeIds.some(k => (e.inv[k] || 0) > 0);
    if (showPrestige) {
      const pRows = prestigeIds
        .filter(k => (e.inv[k] || 0) > 0 ||
          (k === 'diamond' && State.unlockedTech.opt_carb_3) ||
          (k === 'probe' && State.unlockedTech.opt_sci_1) ||
          (k === 'telescope' && State.unlockedTech.opt_sci_2) ||
          (k === 'singularity' && State.unlockedTech.opt_sci_3))
        .map(k => {
          const it = ITEMS[k];
          return `<div class="detail-row" data-item-tip="${k}"><span class="item-inline">${renderItemIcon(k, 16)}<span>${it.name}</span></span><b style="color:var(--ok)">${e.inv[k] || 0}</b></div>`;
        }).join('');
      if (pRows) {
        html += `<div>
          <div class="section-lbl">Collection & Prestige</div>
          <div style="display:flex;flex-direction:column;gap:4px;">${pRows}</div>
        </div>`;
      }
    }
    html += `<div>
      <div class="section-lbl">Fabrication Manuelle (1×)</div>
      ${renderHandCraftRows()}
    </div>`;
  } else if (fam === 'belt') {
    const rate = getBeltRate(e.type);
    const scan = scanBeltLine(e);
    html += `<div>
      <div class="section-lbl">Sur cette case (${scan.tileTotal} / 3) · Clic → Hub (Shift ×10)</div>
      ${renderInvRows(scan.tileItems, { entityId: e.id, pool: 'belt_tile' })}
    </div>`;
    if (scan.tiles > 1) {
      html += `<div>
        <div class="section-lbl">Sur la ligne (${scan.lineTotal} · ${scan.tiles} cases)</div>
        ${renderInvRows(scan.lineItems, { entityId: e.id, pool: 'belt_line' })}
      </div>`;
    }
    html += `<div>
      <div class="section-lbl">Débit & Transfert (MK${def.tier || 1})</div>
      <div class="detail-row"><span>Vitesse de transfert</span><span style="color:var(--ok)">${formatRate(rate)}</span></div>
      <div class="detail-row" style="margin-top:4px;"><span>Direction</span><span>${DIR_NAME[e.dir]}</span></div>
    </div>`;
  } else if (fam === 'bridge') {
    const bTier = e.bridgeTier || 1;
    const rate = getBeltRate('belt' + bTier);
    const nsMap = {};
    const ewMap = {};
    for (const it of e.lanes.ns.items) nsMap[it.item] = (nsMap[it.item] || 0) + 1;
    for (const it of e.lanes.ew.items) ewMap[it.item] = (ewMap[it.item] || 0) + 1;
    const upgBtns = [2, 3]
      .filter(t => t > bTier && BUILDINGS['belt' + t]?.unlocked)
      .map(t => `<button type="button" class="btn ok" style="flex:1;justify-content:center;font-size:11px;" data-action="upgrade-bridge" data-id="${e.id}" data-belt="belt${t}">Améliorer MK${t}</button>`)
      .join('');
    html += `<div class="insp-card">
      <div class="section-lbl"><span>Pont 1×1 MK${bTier} (2 Voies)</span></div>
      <div class="detail-row"><span>Débit par voie</span><span style="color:var(--ok)">${formatRate(rate)}</span></div>
      ${upgBtns ? `<div style="display:flex;gap:5px;margin-top:4px;">${upgBtns}</div>` : ''}
    </div>`;
    html += `<div>
      <div class="section-lbl">Voie Nord/Sud (${e.lanes.ns.items.length} / 3) · Clic → Hub (Shift ×10)</div>
      ${renderInvRows(nsMap, { entityId: e.id, pool: 'bridge_ns' })}
    </div>`;
    html += `<div>
      <div class="section-lbl">Voie Est/Ouest (${e.lanes.ew.items.length} / 3)</div>
      ${renderInvRows(ewMap, { entityId: e.id, pool: 'bridge_ew' })}
    </div>`;
  } else if (fam === 'pylon') {
    html += `<div>
      <div class="section-lbl">Relais Électrique</div>
      <div style="font-size:11px;color:${e.powered ? 'var(--ok)' : 'var(--warn)'};margin-bottom:4px;">
        ${e.powered ? 'Connecté au réseau actif ⚡' : 'Hors réseau ⚡ — Rapprochez du Hub ou d\'un pylône actif'}
      </div>
      <div style="font-size:10px;font-family:var(--font-mono);color:var(--text-1);">
        Liaison câble : ${getNodeLinkRadius('pylon')} cases · Couverture : ${getNodeSupplyRadius('pylon')} cases
      </div>
    </div>`;
  } else if (fam === 'silo') {
    const used = Sim.countInv(e.inv);
    const fullCap = Sim.getSiloCap();
    const effCap = getEffectiveSiloCap(e, fullCap);
    const defaultBatch = State.turboDrones ? 10 : 5;
    const minBatch = getDroneMinBatch(e, defaultBatch);
    const { offer: offerItems, request: reqItems } = ensureSiloLogistics(e);
    const filterItems = getDiscoveredItems([...offerItems, ...reqItems]);
    const activeTab = logisticsTabByEnt.get(e.id) || (reqItems.length > 0 && offerItems.length === 0 ? 'request' : 'offer');
    const pickerOpen = logisticsPickerOpenForId === e.id || (offerItems.length === 0 && reqItems.length === 0);

    html += `<div class="insp-card">
      <div class="section-lbl"><span>Contenu (${used} / ${effCap})</span><span class="section-hint">Clic → Hub (Shift ×10)</span></div>
      <div class="bar-bg"><div class="bar-fill" style="width:${Math.min(100, (used / Math.max(1, effCap)) * 100)}%;background:var(--text-0)"></div></div>
      <div class="logi-limit-row" style="margin-top:2px;">
        <span class="logi-limit-name" title="Limite max acceptée par les sorters et drones (max ${fullCap})">Limite stockage</span>
        <div class="logi-qty-ctrl">
          <button type="button" class="logi-step-btn" data-action="silo-cap-step" data-id="${e.id}" data-delta="-50" title="-50">−</button>
          <input type="number" class="logi-qty-input" min="10" max="${fullCap}" step="50" value="${effCap}" data-limit-kind="silo-cap" data-id="${e.id}" title="Capacité max du silo (10 à ${fullCap})" />
          <button type="button" class="logi-step-btn" data-action="silo-cap-step" data-id="${e.id}" data-delta="50" title="+50">+</button>
        </div>
      </div>
      <div style="font-size:10.5px;color:${State.siloSync ? 'var(--ok)' : 'var(--text-2)'};">
        ${State.siloSync ? '✓ Synchronisé aux jalons' : 'Stock local (Synchro Silos : Améliorations [T] Niv. 3)'}
      </div>
      ${renderInvRows(e.inv, { entityId: e.id, pool: 'inv' })}
    </div>`;

    {
      html += `<div class="insp-card">
        <div class="section-lbl">
          <span>Logistique Drones (Offre / Demande)</span>
          <span class="section-hint">${offerItems.length + reqItems.length > 0 ? 'Envoi & Réception simultanés' : 'Stockage passif'}</span>
        </div>
        ${renderLogisticsSummary(e.id, {
          sendLabel: 'Offre (Envoi)',
          recvLabel: 'Demande (Réception · Qté cible)',
          sendItems: offerItems,
          recvItems: reqItems,
          sendDir: 'offer',
          recvDir: 'request',
          toggleAction: 'silo-toggle-item',
          getRecvLimit: k => getSiloItemLimit(e, k),
          maxCap: effCap,
          limitKind: 'silo'
        })}
        ${reqItems.length > 0 ? `<div class="logi-limit-row" style="margin-top:2px;">
          <span class="logi-limit-name" title="Les drones attendent qu'au moins ce nombre d'objets manque avant de faire un aller-retour">Seuil déclenchement drone</span>
          <div class="logi-qty-ctrl">
            <button type="button" class="logi-step-btn" data-action="drone-batch-step" data-id="${e.id}" data-delta="-5" title="-5">−</button>
            <input type="number" class="logi-qty-input" min="1" max="100" step="5" value="${minBatch}" data-limit-kind="drone-batch" data-id="${e.id}" title="Lot minimum avant d'envoyer un drone (1 à 100)" />
            <button type="button" class="logi-step-btn" data-action="drone-batch-step" data-id="${e.id}" data-delta="5" title="+5">+</button>
          </div>
        </div>` : ''}
        <button type="button" class="btn" style="width:100%;justify-content:space-between;font-size:11px;padding:5px 8px;margin-top:2px;" data-action="toggle-logi-picker" data-id="${e.id}">
          <span>Configurer les ressources (multi-sélection)</span>
          <span style="color:#7cd2f5;">${pickerOpen ? 'Fermer ▴' : 'Ouvrir ▾'}</span>
        </button>
        ${pickerOpen ? `
          <div style="display:flex;gap:5px;margin-top:4px;">
            <button type="button" class="btn ${activeTab === 'offer' ? 'active' : ''}" style="flex:1;justify-content:center;font-size:11px;" data-action="logi-tab" data-id="${e.id}" data-tab="offer">Envoi / Offre (${offerItems.length})</button>
            <button type="button" class="btn ${activeTab === 'request' ? 'active' : ''}" style="flex:1;justify-content:center;font-size:11px;" data-action="logi-tab" data-id="${e.id}" data-tab="request">Réception / Demande (${reqItems.length})</button>
          </div>
          ${renderMultiItemFilterGrid(filterItems, {
            action: 'silo-toggle-item',
            id: e.id,
            dir: activeTab,
            activeList: activeTab === 'offer' ? offerItems : reqItems,
            otherList: activeTab === 'offer' ? reqItems : offerItems
          })}
        ` : ''}
      </div>`;
    }
  } else if (fam === 'orbital_hub') {
    const { config: orbCfg, items: orbItems, send: sendItems, recv: recvItems } = ensureOrbitalLogistics(e);
    const cap = def.capacity || 250;
    const maxCargos = def.maxCargos || 10;
    const fuelCap = def.fuelCap || 60;
    const usedSend = Sim.countInv(e.inv);
    const usedRecv = Sim.countInv(e.outInv);
    const cargos = e.cargoCount || 0;
    const busy = countBusyCargos(e.id);
    const fuelInv = e.fuelInv || {};
    const fuelTotal = Sim.countInv(fuelInv);
    const curBatch = e.orbitalBatch || def.batchSize || 25;
    const hub = Sim.getHub();
    const hubCargos = hub?.inv?.cargo_ship || 0;
    const hubFuels = CARGO_FUEL_ITEMS.reduce((acc, k) => acc + (hub?.inv?.[k] || 0), 0);
    const filterItems = getDiscoveredItems(orbItems);
    const activeTab = logisticsTabByEnt.get(e.id) || (recvItems.length >= sendItems.length ? 'recv' : 'send');
    const pickerOpen = logisticsPickerOpenForId === e.id || orbItems.length === 0;
    const scopeTxt = State.unlockedTech.j7
      ? 'Univers (Intergalactique)'
      : State.unlockedTech.j4
        ? 'Galaxie (Interstellaire)'
        : 'Système Solaire (Galaxie à J4)';
    const myFlights = (State.spaceFlights || []).filter(f => f.homeEntId === e.id || f.dstEntId === e.id || f.srcEntId === e.id);

    const orbItemsHtml = orbItems.length
      ? `<div class="logi-limit-list">${orbItems.map(k => {
          const it = ITEMS[k];
          const cfg = orbCfg[k];
          if (!it || !cfg) return '';
          return `<div class="orb-item-cfg">
            <div class="logi-limit-row" data-item-tip="${k}">
              <span class="logi-limit-left">${renderItemIcon(k, 16)}<span class="logi-limit-name">${it.name}</span></span>
              <div class="logi-qty-ctrl">
                <button type="button" class="logi-step-btn" data-action="logi-limit-step" data-kind="orbital" data-id="${e.id}" data-dir="send" data-item="${k}" data-delta="-10" title="-10">−</button>
                <input type="number" class="logi-qty-input" min="1" max="${cap}" step="10" value="${cfg.limit}" data-limit-kind="orbital" data-id="${e.id}" data-dir="send" data-item="${k}" title="Stock cible (1 à ${cap})" />
                <button type="button" class="logi-step-btn" data-action="logi-limit-step" data-kind="orbital" data-id="${e.id}" data-dir="send" data-item="${k}" data-delta="10" title="+10">+</button>
                <button type="button" class="logi-rm-btn" data-action="orbital-remove-item" data-id="${e.id}" data-item="${k}" title="Retirer ${it.name}">×</button>
              </div>
            </div>
            <div class="orb-mode-row">
              <span class="orb-scope-lbl" title="Mode avec tes Drones locaux sur cette planète">Planète</span>
              <div class="orb-mode-grp">
                <button type="button" class="orb-mbtn ${cfg.local === 'storage' ? 'act-st' : ''}" data-action="orbital-set-mode" data-id="${e.id}" data-item="${k}" data-scope="local" data-mode="storage" title="Stockage passif (drones locaux inactifs)">Stock</button>
                <button type="button" class="orb-mbtn ${cfg.local === 'demand' ? 'act-dem' : ''}" data-action="orbital-set-mode" data-id="${e.id}" data-item="${k}" data-scope="local" data-mode="demand" title="Les drones locaux amènent cette ressource ici">Demande</button>
                <button type="button" class="orb-mbtn ${cfg.local === 'offer' ? 'act-off' : ''}" data-action="orbital-set-mode" data-id="${e.id}" data-item="${k}" data-scope="local" data-mode="offer" title="Les drones locaux distribuent cette ressource vers tes Silos & Hub">Offre</button>
              </div>
            </div>
            <div class="orb-mode-row">
              <span class="orb-scope-lbl" title="Mode avec les Cargos spatiaux vers les autres planètes">Espace</span>
              <div class="orb-mode-grp">
                <button type="button" class="orb-mbtn ${cfg.orbital === 'storage' ? 'act-st' : ''}" data-action="orbital-set-mode" data-id="${e.id}" data-item="${k}" data-scope="orbital" data-mode="storage" title="Pas d'échange spatial pour cette ressource">Stock</button>
                <button type="button" class="orb-mbtn ${cfg.orbital === 'demand' ? 'act-dem' : ''}" data-action="orbital-set-mode" data-id="${e.id}" data-item="${k}" data-scope="orbital" data-mode="demand" title="Importer depuis une autre planète ou géante gazeuse">Demande</button>
                <button type="button" class="orb-mbtn ${cfg.orbital === 'offer' ? 'act-off' : ''}" data-action="orbital-set-mode" data-id="${e.id}" data-item="${k}" data-scope="orbital" data-mode="offer" title="Exporter vers les autres planètes">Offre</button>
              </div>
            </div>
          </div>`;
        }).join('')}</div>`
      : `<div style="font-size:11px;color:var(--text-2);line-height:1.35;">Aucune ressource configurée. Ajoute une ressource ci-dessous puis règle indépendamment son mode <b>Planète</b> (drones) et <b>Espace</b> (cargos).</div>`;

    html += `<div class="insp-card">
      <div class="section-lbl"><span>Flux Planète &amp; Espace</span><span class="section-hint" style="color:${e.active ? 'var(--ok)' : 'var(--warn)'}">${e.orbitalStatus || 'Prêt'}</span></div>
      ${orbItemsHtml}
      <div style="display:flex;align-items:center;gap:5px;margin-top:4px;">
        <span style="font-size:11px;color:var(--text-2);white-space:nowrap;">Lot / cargo :</span>
        ${BATCH_CHOICES.map(b =>
          `<button type="button" class="btn ${curBatch === b ? 'active' : ''}" style="flex:1;justify-content:center;font-size:11px;padding:3px 5px;" data-action="orbital-batch" data-id="${e.id}" data-batch="${b}">${b}</button>`
        ).join('')}
      </div>
      <div class="logi-limit-row" style="margin-top:2px;">
        <span class="logi-limit-name" title="Les drones locaux attendent qu'au moins ce nombre d'objets manque avant de ravitailler ce Relais">Seuil déclenchement drone</span>
        <div class="logi-qty-ctrl">
          <button type="button" class="logi-step-btn" data-action="drone-batch-step" data-id="${e.id}" data-delta="-5" title="-5">−</button>
          <input type="number" class="logi-qty-input" min="1" max="100" step="5" value="${getDroneMinBatch(e, State.turboDrones ? 10 : 5)}" data-limit-kind="drone-batch" data-id="${e.id}" title="Lot minimum avant d'envoyer un drone local (1 à 100)" />
          <button type="button" class="logi-step-btn" data-action="drone-batch-step" data-id="${e.id}" data-delta="5" title="+5">+</button>
        </div>
      </div>
      <button type="button" class="btn" style="width:100%;justify-content:space-between;font-size:11px;padding:5px 8px;margin-top:4px;" data-action="toggle-logi-picker" data-id="${e.id}">
        <span>Ajouter des ressources (${orbItems.length})</span>
        <span style="color:#7cd2f5;">${pickerOpen ? 'Fermer ▴' : 'Ouvrir ▾'}</span>
      </button>
      ${pickerOpen ? `
        <div style="display:flex;gap:5px;margin-top:4px;">
          <button type="button" class="btn ${activeTab === 'recv' ? 'active' : ''}" style="flex:1;justify-content:center;font-size:10.5px;" data-action="logi-tab" data-id="${e.id}" data-tab="recv" title="Pré-réglage : Espace Demande + Planète Offre">Import Espace → Planète</button>
          <button type="button" class="btn ${activeTab === 'send' ? 'active' : ''}" style="flex:1;justify-content:center;font-size:10.5px;" data-action="logi-tab" data-id="${e.id}" data-tab="send" title="Pré-réglage : Planète Demande + Espace Offre">Export Planète → Espace</button>
        </div>
        ${renderMultiItemFilterGrid(filterItems, {
          action: 'orbital-toggle-item',
          id: e.id,
          dir: activeTab,
          activeList: orbItems,
          otherList: []
        })}
      ` : ''}
    </div>`;

    const fuelParts = CARGO_FUEL_ITEMS
      .filter(k => (fuelInv[k] || 0) > 0)
      .map(k => `<span class="item-inline" data-item-tip="${k}">${renderItemBadge(k, { size: 15 })} <b>${fuelInv[k]}</b></span>`)
      .join(' &nbsp; ');
    html += `<div class="insp-card">
      <div class="section-lbl"><span>Cargos (${cargos}/${maxCargos})</span><span class="section-hint">${busy} en vol · Sorter OK</span></div>
      <div class="bar-bg"><div class="bar-fill" style="width:${Math.min(100, (cargos / maxCargos) * 100)}%;background:#7cd2f5"></div></div>
      <div style="display:flex;gap:5px;">
        <button type="button" class="btn ${hubCargos > 0 && cargos < maxCargos ? 'ok' : ''}" style="flex:1;justify-content:center;font-size:11px;padding:4px 6px;" ${hubCargos <= 0 || cargos >= maxCargos ? 'disabled' : ''} data-action="orbital-load-cargo" data-id="${e.id}" data-qty="1">+1 Cargo (Hub : ${hubCargos})</button>
        <button type="button" class="btn" style="font-size:11px;padding:4px 8px;" ${hubCargos <= 0 || cargos >= maxCargos ? 'disabled' : ''} data-action="orbital-load-cargo" data-id="${e.id}" data-qty="10">Max</button>
      </div>
      <div class="section-lbl" style="margin-top:4px;"><span>Carburant (${fuelTotal}/${fuelCap})</span><span class="section-hint">2 H₂ · 1/3/5 Carb · 1/2 Iso</span></div>
      <div class="bar-bg"><div class="bar-fill" style="width:${Math.min(100, (fuelTotal / fuelCap) * 100)}%;background:var(--warn)"></div></div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
        <div style="font-size:11.5px;">${fuelParts || '<span style="color:var(--warn)">Vide</span>'}</div>
        <button type="button" class="btn ${hubFuels > 0 && fuelTotal < fuelCap ? 'ok' : ''}" style="font-size:11px;padding:3px 8px;" ${hubFuels <= 0 || fuelTotal >= fuelCap ? 'disabled' : ''} data-action="orbital-load-fuel" data-id="${e.id}">+10 (Hub : ${hubFuels})</button>
      </div>
    </div>`;

    if (sendItems.length > 0 || usedSend > 0) {
      html += `<div class="insp-card">
        <div class="section-lbl"><span>Tampon à expédier (${usedSend}/${cap})</span><span class="section-hint">Drones silos + Sorters</span></div>
        <div class="bar-bg"><div class="bar-fill" style="width:${Math.min(100, (usedSend / cap) * 100)}%;background:#7cd2f5"></div></div>
        ${renderInvRows(e.inv, { entityId: e.id, pool: 'inv' })}
      </div>`;
    }
    if (recvItems.length > 0 || usedRecv > 0) {
      html += `<div class="insp-card">
        <div class="section-lbl"><span>Tampon reçu (${usedRecv}/${cap})</span><span class="section-hint">Cargos + Silos locaux</span></div>
        <div class="bar-bg"><div class="bar-fill" style="width:${Math.min(100, (usedRecv / cap) * 100)}%;background:var(--ok)"></div></div>
        ${renderInvRows(e.outInv, { entityId: e.id, pool: 'outInv' })}
      </div>`;
    }

    if (myFlights.length) {
      html += `<div>
        <div class="section-lbl">Vols en cours (${myFlights.length})</div>
        <div style="display:flex;flex-direction:column;gap:4px;">
          ${myFlights.slice(0, 5).map(f => {
            const it = ITEMS[f.item] || { sym: f.item, color: '#666' };
            const fromN = getBody(f.fromBodyId)?.name || f.fromBodyId;
            const toN = getBody(f.toBodyId)?.name || f.toBodyId;
            const rem = Math.max(1, Math.ceil((1 - (f.progress || 0)) * (f.durationSec || 10)));
            const isFetch = f.kind === 'planet_fetch' || f.kind === 'gas_fetch';
            const dirTxt = isFetch
              ? (f.phase === 'outbound' ? `Collecte ${toN} → ${fromN}` : `Livraison ${fromN} → ${toN}`)
              : (f.phase === 'outbound' ? `Envoi ${fromN} → ${toN}` : `Retour ${toN} → ${fromN}`);
            return `<div class="detail-row" style="font-size:11px;" data-item-tip="${f.item}">
              <span class="item-inline">${renderItemBadge(f.item, { size: 14 })}<span>${f.carrying || f.qty} · ${dirTxt}</span></span>
              <span style="color:#7cd2f5">${rem}s</span>
            </div>`;
          }).join('')}
        </div>
      </div>`;
    }

    html += `<div>
      <div class="section-lbl">Portée & Outils</div>
      <div style="display:flex;flex-direction:column;gap:4px;">
        <div class="detail-row"><span>Portée</span><span>${scopeTxt}</span></div>
        <div class="detail-row"><span>Consommation</span><span style="color:var(--warn)">${def.powerMW.toFixed(1)} MW</span></div>
        <div style="display:flex;gap:5px;margin-top:2px;">
          <button type="button" class="btn" style="flex:1;justify-content:center;font-size:11px;" data-action="open-space">Carte Spatiale [M]</button>
          <button type="button" class="btn" style="flex:1;justify-content:center;font-size:11px;" data-action="open-routes">Stats Routes [P]</button>
        </div>
      </div>
    </div>`;
  } else if (isSorterType(e.type)) {
    const frontDst = Sim.getAt(e.x + DX[e.dir], e.y + DY[e.dir]);
    const dropOntoSelfBelt = !frontDst && Boolean(e.underBelt);
    const dst = dropOntoSelfBelt ? e : frontDst;
    const intakes = [(e.dir + 2) % 4, (e.dir + 3) % 4, (e.dir + 1) % 4];
    const srcs = intakes
      .map(sd => Sim.getAt(e.x + DX[sd], e.y + DY[sd]))
      .filter(Boolean);
    const uniqueSrcNames = [...new Set(srcs.map(s => BUILDINGS[s.type].name))];
    if (e.underBelt && !dropOntoSelfBelt) {
      uniqueSrcNames.unshift(`${BUILDINGS[e.underBelt.type].name} (dessous)`);
    }

    let diag = '';
    let diagCol = 'var(--text-1)';
    if (!e.powered) {
      diag = 'Hors réseau ⚡ — Reliez un pylône à portée.';
      diagCol = 'var(--warn)';
    } else if (!dst) {
      diag = `Aucune cible devant la flèche (${DIR_NAME[e.dir]}) — Pivotez [R].`;
      diagCol = 'var(--warn)';
    } else if (!uniqueSrcNames.length) {
      diag = 'Aucune source adjacente sur les 3 côtés d\'entrée.';
      diagCol = 'var(--warn)';
    } else {
      const dstName = dropOntoSelfBelt ? `${BUILDINGS[e.underBelt.type].name} (dessous)` : BUILDINGS[dst.type].name;
      const allSrcItems = [];
      if (e.underBelt && !dropOntoSelfBelt) {
        allSrcItems.push(...e.underBelt.items.map(it => it.item));
      }
      for (const sd of intakes) {
        const s = Sim.getAt(e.x + DX[sd], e.y + DY[sd]);
        if (s) allSrcItems.push(...listExtractableItems(s, sd));
      }
      const uniqueItems = [...new Set(allSrcItems)];
      const dstRec = (!dropOntoSelfBelt && isCrafterType(dst.type)) ? RECIPES[dst.recipeId] : null;
      const reqStr = dstRec ? Object.keys(dstRec.in).map(k => `${ITEMS[k].name} (${ITEMS[k].sym})`).join(' + ') : '';

      if (dstRec && e.filter && !dstRec.in[e.filter]) {
        diag = `Filtre incompatible : filtre sur ${ITEMS[e.filter].name} (${ITEMS[e.filter].sym}), mais ${dstName} attend ${reqStr}.`;
        diagCol = 'var(--warn)';
      } else if (uniqueItems.length > 0 && !uniqueItems.some(it => (!e.filter || it === e.filter) && Sim.canInsert(dst, it, e.dir))) {
        if (dstRec && uniqueItems.every(it => !dstRec.in[it])) {
          const gotStr = uniqueItems.map(k => `${ITEMS[k].name} (${ITEMS[k].sym})`).join(', ');
          diag = `Item refusé : la source contient ${gotStr}, mais ${dstName} attend ${reqStr}.`;
        } else if (e.filter && !uniqueItems.includes(e.filter)) {
          diag = `En attente de ${ITEMS[e.filter].name} (${ITEMS[e.filter].sym}) (filtre actif).`;
        } else {
          diag = `Sortie pleine (${dstName}).`;
        }
        diagCol = 'var(--warn)';
      } else if (dstRec) {
        const reqs = Object.keys(dstRec.in).map(k => ITEMS[k].sym).join(' + ');
        diag = `${uniqueSrcNames.join(', ')} → ${dstName} (attend : ${reqs})`;
        diagCol = 'var(--ok)';
      } else {
        diag = `${uniqueSrcNames.join(', ')} → ${dstName}`;
        diagCol = 'var(--ok)';
      }
    }

    const sorterMax = getSorterRate(e.type, false);
    const sorterLive = getSorterRate(e.type, e.powered);
    const beltBanner = e.underBelt
      ? `<div class="detail-row" style="margin-top:4px;"><span>${BUILDINGS[e.underBelt.type].name} (${DIR_NAME[e.underBelt.dir]})</span><span style="color:var(--text-0)">${formatRate(getBeltRate(e.underBelt.type))}</span></div>`
      : '';

    html += `<div>
      <div class="section-lbl">Vitesse de Transfert (MK${def.tier || 1})</div>
      <div class="detail-row"><span>Cadence Sorter</span><span style="color:${e.powered ? 'var(--ok)' : 'var(--warn)'}">${formatRate(e.powered ? sorterLive : sorterMax)}</span></div>
      <div class="detail-row" style="margin-top:4px;"><span>Énergie</span><span>${def.powerMW.toFixed(2)} MW</span></div>
      ${beltBanner}
    </div>`;

    if (e.underBelt) {
      const scan = scanBeltLine(e);
      html += `<div>
        <div class="section-lbl">Ressources sur le tapis dessous (${scan.lineTotal} · ${scan.tiles} cases) · Clic → Hub (Shift ×10)</div>
        ${renderInvRows(scan.lineItems, { entityId: e.id, pool: 'belt_line' })}
      </div>`;
    }

    const filterItems = getDiscoveredItems(e.filter);
    html += `<div>
      <div class="section-lbl">Entrées : ${e.underBelt ? 'Tapis dessous + 3 côtés' : '3 côtés'} → Sortie : Flèche (${DIR_NAME[e.dir]})</div>
      <div style="font-size:10px;color:${diagCol};margin-bottom:6px;">${diag}</div>
      <div style="margin-bottom:6px;display:flex;gap:6px;">
        <button class="btn" data-action="rot" data-id="${e.id}">↻ Pivoter</button>
        <button class="btn" data-action="rev" data-id="${e.id}">⇄ Inverser</button>
      </div>
      ${renderItemFilterGrid(filterItems, { action: 'filter', id: e.id, selected: e.filter, attrName: 'filter', allLabel: 'Tout (sans filtre)' })}
    </div>`;
  } else if (isCrafterType(e.type)) {
    const rec = RECIPES[e.recipeId];
    const liveEff = e.powered && !e.paused ? State.powerSat * Sim.getThermalEff(e.temp) : 0;
    const rates = getCrafterRates(e.type, e.recipeId, liveEff > 0 ? liveEff : 1.0);
    const inRateMap = {};
    const outRateMap = {};
    if (rates) {
      for (const i of rates.inputs) inRateMap[i.id] = `${formatNum(i.perSec)}/s`;
      for (const o of rates.outputs) outRateMap[o.id] = `${formatNum(o.perSec)}/s`;
    }

    // 1. Unified Production Card (Output + Progress + Inputs with inline speeds — zero duplicate table!)
    if (rec) {
      const mainOut = rates?.outputs?.[0];
      const rateBadge = mainOut ? `${formatRate(mainOut.perSec)}` : '';
      const outRows = Object.entries(rec.out).map(([k]) => {
        const have = e.outInv[k] || 0;
        const hubQty = hub ? (hub.inv[k] || 0) : 0;
        return renderResourceRow(k, have, 12, hubQty, have > 0 ? true : null, { entityId: e.id, pool: 'outInv' }, outRateMap[k]);
      }).join('');
      const inRows = Object.entries(rec.in).map(([k, q]) => {
        const have = e.inv[k] || 0;
        const cap = q * 4;
        const hubQty = hub ? (hub.inv[k] || 0) : 0;
        return renderResourceRow(k, have, cap, hubQty, have >= q, { entityId: e.id, pool: 'inv' }, inRateMap[k]);
      }).join('');

      const extraIn = Object.entries(e.inv).filter(([k, q]) => q > 0 && !rec.in[k]);
      const extraOut = Object.entries(e.outInv).filter(([k, q]) => q > 0 && !rec.out[k]);

      html += `<div class="insp-card">
        <div class="section-lbl">
          <span>Production · ${Math.round(e.progress * 100)}%</span>
          <span class="section-hint" style="color:var(--ok);font-family:var(--font-mono);">${rateBadge}</span>
        </div>
        <div class="bar-bg"><div class="bar-fill" style="width:${Math.round(e.progress * 100)}%;background:var(--ok)"></div></div>
        <div class="inv-list">${outRows}</div>
        <div class="section-lbl" style="margin-top:4px;"><span>Entrées</span><span class="section-hint">Clic → Hub (Shift ×10)</span></div>
        <div class="inv-list">${inRows}</div>
      </div>`;

      if (extraIn.length || extraOut.length) {
        const leftovers = {};
        for (const [k, q] of [...extraIn, ...extraOut]) leftovers[k] = (leftovers[k] || 0) + q;
        html += `<div class="insp-card"><div class="section-lbl">Autres ressources restantes</div>${renderInvRows(leftovers, { entityId: e.id, pool: 'any' })}</div>`;
      }
    }

    // 2. Clean Collapsible Recipe Picker with colored symbol badges (zero spoilers!)
    const unlockedRecs = Object.values(RECIPES).filter(r => r.machine === fam && r.unlocked);
    const pickerOpen = !rec || recipePickerOpenForId === e.id;
    const curOutId = rec ? Object.keys(rec.out)[0] : null;
    const curOutIt = curOutId ? ITEMS[curOutId] : null;
    html += `<div class="insp-card">
      <div class="section-lbl"><span>Recette (MK${def.tier || 1})</span><span class="section-hint">${unlockedRecs.length} dispo</span></div>
      ${rec ? `<button type="button" class="recipe-active-bar" data-action="toggle-recipe-picker" data-id="${e.id}" ${curOutId ? `data-item-tip="${curOutId}"` : ''}>
        <span style="display:flex;align-items:center;gap:7px;min-width:0;">
          ${curOutId ? renderItemIcon(curOutId, 20) : ''}
          <b style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${rec.name}</b>
        </span>
        <span style="font-size:11px;color:#7cd2f5;flex-shrink:0;">${pickerOpen ? 'Fermer ▴' : 'Changer ▾'}</span>
      </button>` : ''}
      ${pickerOpen ? `<div class="recipe-list">${unlockedRecs.map(r => {
        const rInfo = getCrafterRates(e.type, r.id, 1.0);
        const outRate = rInfo ? `${formatNum(rInfo.outputs[0].perSec)}/s` : '';
        const oId = Object.keys(r.out)[0];
        const oIt = ITEMS[oId];
        const inT = Object.entries(r.in).map(([k, q]) => `${q} ${ITEMS[k].sym}`).join(' + ');
        const outT = Object.entries(r.out).map(([k, q]) => `${q} ${ITEMS[k].sym}`).join(' + ');
        return `<button type="button" class="recipe-btn ${e.recipeId === r.id ? 'active' : ''}" data-action="recipe" data-id="${e.id}" data-recipe="${r.id}">
          <div class="recipe-btn-top" ${oId ? `data-item-tip="${oId}"` : ''}>
            <span class="recipe-btn-left">
              ${oId ? renderItemIcon(oId, 18) : ''}
              <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${r.name}</span>
            </span>
            <span class="recipe-btn-rate">${outRate}</span>
          </div>
          <div class="recipe-btn-eq">${inT} → ${outT}</div>
        </button>`;
      }).join('')}</div>` : ''}
    </div>`;
  } else if (isExtractorType(e.type)) {
    const isPump = isPumpType(e.type);
    const liveEff = e.powered ? State.powerSat * Sim.getThermalEff(e.temp) : 0;
    const rate = getMinerRate(e.type, e.powered ? liveEff : 1.0);

    // Detect matching deposit(s) under the 2x2 footprint
    const oreTotals = {};
    for (let dy = 0; dy < 2; dy++) {
      for (let dx = 0; dx < 2; dx++) {
        const o = State.ores.get(keyXY(e.x + dx, e.y + dy));
        if (o && isLiquidResource(o.type) === isPump) {
          oreTotals[o.type] = (oreTotals[o.type] || 0) + o.amount;
        }
      }
    }
    const minedTypes = Object.keys(oreTotals);
    const resRows = minedTypes.length
      ? minedTypes.map(k => {
          const have = e.outInv[k] || 0;
          const hubQty = hub ? (hub.inv[k] || 0) : 0;
          return renderResourceRow(k, have, 10, hubQty, have > 0 ? true : null, { entityId: e.id, pool: 'outInv' }) +
            `<div style="font-size:10px;font-family:var(--font-mono);color:var(--text-2);padding:2px 4px;">Réserve sous la ${isPump ? 'pompe' : 'foreuse'} : ${oreTotals[k]} ${ITEMS[k].sym}</div>`;
        }).join('')
      : `<div style="font-size:11px;color:var(--warn);">${isPump ? 'Nappe liquide épuisée sous la pompe' : 'Gisement épuisé sous la foreuse'}</div>`;

    html += `<div class="insp-card">
      <div class="section-lbl"><span>${isPump ? 'Pompage' : 'Extraction'} · ${Math.round(e.progress * 100)}%</span><span class="section-hint" style="color:var(--ok);font-family:var(--font-mono);">${formatRate(rate * getEntityModuleEffects(e).speedMult * (1 + getEntityModuleEffects(e).prodBonus))}</span></div>
      <div class="bar-bg"><div class="bar-fill" style="width:${Math.round(e.progress * 100)}%;background:var(--ok)"></div></div>
      <div class="inv-list">${resRows}</div>
    </div>`;
  } else if (fam === 'coalgen') {
    const genMW = def.genMW * State.powerGenMult;
    const fuelRate = 1 / (def.fuelTime || 6.5);
    const haveC = e.inv.c || 0;
    const haveCoke = e.inv.coke || 0;
    const hubC = hub ? (hub.inv.c || 0) : 0;
    const hubCoke = hub ? (hub.inv.coke || 0) : 0;
    const showCoke = Boolean(RECIPES.r_coke?.unlocked) || haveCoke > 0;
    let fuelRows = renderResourceRow('c', haveC, 12, hubC, haveC > 0 || e.fuel > 0, { entityId: e.id, pool: 'inv' });
    if (showCoke) {
      fuelRows += renderResourceRow('coke', haveCoke, 12, hubCoke, haveCoke > 0, { entityId: e.id, pool: 'inv' });
    }
    html += `<div>
      <div class="section-lbl">Carburant dans la Centrale · Clic → Hub (Shift ×10)</div>
      <div class="inv-list">${fuelRows}</div>
    </div>`;
    html += `<div>
      <div class="section-lbl">Production Électrique</div>
      <div style="display:flex;flex-direction:column;gap:4px;">
        <div class="detail-row"><span>Puissance</span><span style="color:var(--ok)">${genMW.toFixed(2)} MW</span></div>
        <div class="detail-row"><span>Conso. Charbon (C)</span><span>${formatRate(fuelRate)}</span></div>
        ${showCoke ? `<div class="detail-row"><span>Conso. Coke Raffiné (×2.5)</span><span style="color:var(--ok)">${formatRate(1 / 16.5)}</span></div>` : ''}
      </div>
    </div>`;
  } else if (fam === 'wind') {
    const ds = getPlanetDayState();
    const liveMW = def.genMW * State.powerGenMult * ds.windNow;
    const avgMW = def.genMW * State.powerGenMult * ds.windMult;
    const windCol = ds.windMult >= 1.25 ? 'var(--ok)' : ds.windMult < 0.65 ? 'var(--warn)' : 'var(--text-0)';
    html += `<div>
      <div class="section-lbl">Production Éolienne (24h/24 · 0 chaleur)</div>
      <div style="display:flex;flex-direction:column;gap:4px;">
        <div class="detail-row"><span>Puissance actuelle</span><span style="color:var(--ok)">${liveMW.toFixed(2)} MW</span></div>
        <div class="detail-row"><span>Puissance moyenne</span><span>${avgMW.toFixed(2)} MW</span></div>
        <div class="detail-row"><span>Vent de la planète</span><span style="color:${windCol}">×${ds.windMult} (actuel ×${ds.windNow})</span></div>
      </div>
    </div>`;
  } else if (fam === 'solar') {
    const ds = getPlanetDayState();
    const peakMW = def.genMW * State.powerGenMult * (State.solarBonusMult || 1) * ds.solarMult;
    const liveMW = peakMW * ds.solarFactor;
    const sunPct = Math.round(ds.solarFactor * 100);
    html += `<div>
      <div class="section-lbl">Production Solaire (${ds.periodLabel} · ${ds.clockStr})</div>
      <div style="display:flex;flex-direction:column;gap:4px;">
        <div class="detail-row"><span>Puissance actuelle</span><span style="color:${liveMW > 0.05 ? 'var(--ok)' : 'var(--warn)'}">${liveMW.toFixed(2)} MW (${sunPct}%)</span></div>
        <div class="detail-row"><span>Puissance à midi</span><span>${peakMW.toFixed(2)} MW (×${ds.solarMult})</span></div>
        <div class="detail-row"><span>Distance étoile</span><span>${ds.sunDistAU} UA · jour ${ds.dayLengthStr}</span></div>
      </div>
    </div>`;
  } else if (fam === 'splitter') {
    const ports = getSplitterPorts(e);
    const inCount = ports.filter(m => m === 'in').length;
    const outDirs = [0, 1, 2, 3].filter(d => ports[d] === 'out');
    const filterItems = getDiscoveredItems(e.filter);
    const arrowOut = ['↑', '→', '↓', '←'];
    const arrowIn  = ['↓', '←', '↑', '→'];
    const mkPortBtn = (d, cls) => {
      const m = ports[d];
      const ico = m === 'in' ? arrowIn[d] : m === 'out' ? arrowOut[d] : '✕';
      const lbl = m === 'in' ? 'ENTRÉE' : m === 'out' ? 'SORTIE' : 'FERMÉ';
      const filtDot = (m === 'out' && e.filter && e.splitFilterDir === d && ITEMS[e.filter])
        ? `<span class="split-port-filt" style="background:${ITEMS[e.filter].color}">${ITEMS[e.filter].sym}</span>`
        : '';
      return `<button type="button" class="split-port-btn ${cls} mode-${m}" data-action="split-port" data-id="${e.id}" data-dir="${d}" title="Cliquer pour changer ${DIR_NAME[d]} (Entrée → Sortie → Fermé)">
        <span class="split-port-dir">${DIR_NAME[d]}</span>
        <span class="split-port-ico">${ico}</span>
        <span class="split-port-lbl">${lbl}</span>
        ${filtDot}
      </button>`;
    };
    const warnTxt = inCount === 0
      ? '<div style="font-size:11.5px;color:var(--warn);">Aucune entrée active — clique sur une direction pour la passer en ENTRÉE.</div>'
      : outDirs.length === 0
        ? '<div style="font-size:11.5px;color:var(--warn);">Aucune sortie active — clique sur une direction pour la passer en SORTIE.</div>'
        : '';

    html += `<div>
      <div class="section-lbl">Schéma Entrées / Sorties (clic pour basculer)</div>
      <div class="split-cross">
        ${mkPortBtn(0, 'pos-n')}
        ${mkPortBtn(3, 'pos-w')}
        <div class="split-core">
          <span class="split-core-title">RÉPART.</span>
          <span class="split-core-stat">${inCount} E · ${outDirs.length} S</span>
        </div>
        ${mkPortBtn(1, 'pos-e')}
        ${mkPortBtn(2, 'pos-s')}
      </div>
      ${warnTxt}
    </div>`;

    if (outDirs.length > 0) {
      const curFiltDir = (e.splitFilterDir !== null && e.splitFilterDir !== undefined && ports[e.splitFilterDir] === 'out')
        ? e.splitFilterDir
        : outDirs[0];
      html += `<div>
        <div class="section-lbl">Filtre Optionnel sur une Sortie</div>
        <div style="display:flex;gap:5px;margin-bottom:6px;flex-wrap:wrap;">
          ${outDirs.map(d => `<button type="button" class="btn ${curFiltDir === d ? 'active' : ''}" style="flex:1;justify-content:center;font-size:11px;" data-action="split-fdir" data-id="${e.id}" data-dir="${d}">${arrowOut[d]} ${DIR_NAME[d]}</button>`).join('')}
        </div>
        ${renderItemFilterGrid(filterItems, {
          action: 'split-filter',
          id: e.id,
          selected: e.filter,
          attrName: 'filter',
          allLabel: 'Équilibré (sans filtre)',
          extraAttr: ` data-dir="${curFiltDir}"`
        })}
      </div>`;
    }
  } else if (fam === 'accumulator') {
    const maxMJ = def.maxMJ || 120;
    const stored = e.chargeMJ || 0;
    const pct = Math.round((stored / maxMJ) * 100);
    const rate = e.chargeRateMW || 0;
    const stCol = rate < -0.02 ? 'var(--warn)' : rate > 0.02 ? 'var(--ok)' : 'var(--text-0)';
    const stTxt = rate > 0.02 ? `En charge (+${rate.toFixed(2)} MW)` : rate < -0.02 ? `Décharge (-${Math.abs(rate).toFixed(2)} MW)` : (pct >= 99 ? 'Plein (Veille)' : 'Vide (En attente de surplus)');
    html += `<div>
      <div class="section-lbl">Stockage Électrique (${Math.round(stored)} / ${maxMJ} MJ · ${pct}%)</div>
      <div class="bar-bg" style="margin-bottom:6px;"><div class="bar-fill" style="width:${pct}%;background:${stCol}"></div></div>
      <div style="display:flex;flex-direction:column;gap:4px;">
        <div class="detail-row"><span>État actuel</span><span style="color:${stCol}">${stTxt}</span></div>
        <div class="detail-row"><span>Charge / Décharge max</span><span>+${def.maxChargeMW} / -${def.maxDischargeMW} MW</span></div>
      </div>
    </div>`;
  } else if (fam === 'geothermal') {
    const ds = getPlanetDayState();
    const amb = (State.planets.get(State.activePlanetId)?.ambientTemp ?? 20) + (ds.weatherTempDelta || 0);
    const gm = getGeothermalMult(amb);
    const mw = def.genMW * State.powerGenMult * gm;
    const gCol = gm >= 1.3 ? 'var(--ok)' : gm < 0.5 ? 'var(--warn)' : 'var(--text-0)';
    html += `<div>
      <div class="section-lbl">Centrale Géothermique (24h/24 · 0 carburant)</div>
      <div style="display:flex;flex-direction:column;gap:4px;">
        <div class="detail-row"><span>Puissance actuelle</span><span style="color:var(--ok)">${mw.toFixed(2)} MW</span></div>
        <div class="detail-row"><span>Multiplicateur thermique</span><span style="color:${gCol}">×${gm} (${Math.round(amb)}°C)</span></div>
        <div class="detail-row"><span>Idéal sur</span><span>Planètes Volcaniques & Arides</span></div>
      </div>
    </div>`;
  } else if (fam === 'nuclear') {
    const genMW = def.genMW * State.powerGenMult;
    const haveU = e.inv.u || 0;
    const haveIso = e.inv.isotope || 0;
    const hubU = hub ? (hub.inv.u || 0) : 0;
    const hubIso = hub ? (hub.inv.isotope || 0) : 0;
    let fuelRows = renderResourceRow('u', haveU, 12, hubU, haveU > 0 || e.fuel > 0, { entityId: e.id, pool: 'inv' });
    if (RECIPES.r_isotope?.unlocked || haveIso > 0) {
      fuelRows += renderResourceRow('isotope', haveIso, 12, hubIso, haveIso > 0, { entityId: e.id, pool: 'inv' });
    }
    html += `<div>
      <div class="section-lbl">Combustible Nucléaire · Clic → Hub (Shift ×10)</div>
      <div class="inv-list">${fuelRows}</div>
    </div>`;
    html += `<div>
      <div class="section-lbl">Production Nucléaire (Chaleur élevée : +68)</div>
      <div style="display:flex;flex-direction:column;gap:4px;">
        <div class="detail-row"><span>Puissance</span><span style="color:var(--ok)">${genMW.toFixed(1)} MW</span></div>
        <div class="detail-row"><span>Autonomie (U / Iso / Fus / Anti)</span><span>22 s / 45 s / 120 s / 180 s</span></div>
      </div>
    </div>`;
  } else if (fam === 'radiator') {
    html += `<div>
      <div class="section-lbl">Refroidissement Passif</div>
      <div style="display:flex;flex-direction:column;gap:4px;">
        <div class="detail-row"><span>Puissance</span><span style="color:var(--ok)">-${Math.round(def.coolPower * State.coolMult)} °C</span></div>
        <div class="detail-row"><span>Rayon</span><span>${def.coolR + (State.radiatorRangeBonus || 0)} cases</span></div>
      </div>
    </div>`;
  } else if (fam === 'dyson_receiver') {
    const activeP = State.planets.get(State.activePlanetId);
    const dStats = getSystemDysonReceiverStats(activeP?.systemId || State.activeSystemId, State.entities, State.activePlanetId);
    const recvMW = e.paused ? 0 : (e.dysonRecvMW || 0);
    const capMW = dStats.perRecvCapMW;
    const pct = capMW > 0 ? Math.min(100, Math.round((recvMW / capMW) * 100)) : 0;
    html += `<div class="insp-card">
      <div class="section-lbl"><span>Réception Dyson</span><span class="section-hint" style="color:${recvMW > 0 ? 'var(--ok)' : 'var(--warn)'}">${pct}% capacité</span></div>
      <div class="bar-bg"><div class="bar-fill" style="width:${pct}%;background:#f5c96b"></div></div>
      <div style="display:flex;flex-direction:column;gap:4px;">
        <div class="detail-row"><span>Puissance captée</span><b style="color:${recvMW > 0 ? 'var(--ok)' : 'var(--warn)'}">+${recvMW.toFixed(1)} / ${capMW.toFixed(0)} MW</b></div>
        <div class="detail-row"><span>Essaim système</span><span style="color:#f5c96b">${dStats.dysonMW.toFixed(1)} MW</span></div>
        <div class="detail-row"><span>Récepteurs actifs (syst.)</span><span>${dStats.activeCount} (${dStats.totalCapturedMW.toFixed(1)} MW captés)</span></div>
        <div class="detail-row"><span>Chaleur émise</span><span style="color:var(--warn)">+${def.heat} °C</span></div>
      </div>
      ${dStats.dysonMW <= 0
        ? `<div style="font-size:11px;color:var(--warn);line-height:1.4;margin-top:4px;">Aucun anneau de Dyson autour de cette étoile. Ouvre la <b>Carte Spatiale [M]</b> et clique sur l'étoile pour lancer des anneaux !</div>`
        : ''}
      <button type="button" class="btn" style="width:100%;justify-content:center;font-size:11px;margin-top:4px;" data-action="open-space">Ouvrir Carte Spatiale [M]</button>
    </div>`;
  }

  if (['wall', 'wall2', 'turret_gun', 'turret_laser', 'turret_cryo', 'turret_plasma', 'shield_gen', 'combat_hangar'].includes(e.type)) {
    const maxHp = getEntityMaxHp(e);
    const hp = Math.round(e.hp ?? maxHp);
    const pct = Math.round((hp / maxHp) * 100);
    const ammoTotal = (e.inv?.ammo || 0) + (e.inv?.ammo_ap || 0) + (e.inv?.ammo_u || 0);
    html += `<div class="insp-card" style="border-color:${e.type === 'turret_laser' || e.type === 'shield_gen' ? '#66e6ff' : e.type === 'turret_plasma' ? '#ff6b9d' : '#e0a34a'};">
      <div class="section-lbl"><span>Défense Planétaire</span><span style="font-family:var(--font-mono);color:var(--ok);">${hp} / ${maxHp} PV</span></div>
      <div class="bar-bg" style="margin-bottom:6px;"><div class="bar-fill" style="width:${pct}%;background:${pct > 50 ? 'var(--ok)' : 'var(--warn)'};"></div></div>
      ${e.type === 'turret_gun' ? `
        <div class="detail-row"><span>Portée / Cadence</span><span>${def.range} cases · ${def.fireRate}/s</span></div>
        <div class="detail-row"><span>Munitions (Std / Perf / Uran)</span><b style="color:${ammoTotal > 0 ? 'var(--ok)' : 'var(--warn)'};">${e.inv?.ammo || 0} / ${e.inv?.ammo_ap || 0} / ${e.inv?.ammo_u || 0}</b></div>
        <div style="font-size:11px;color:var(--text-2);margin-top:4px;">Accepte Munitions (16), Perforantes (26) et Uranium (42).</div>
      ` : e.type === 'turret_laser' ? `
        <div class="detail-row"><span>Portée / Dégâts</span><span>${def.range} cases · ${def.dmg} × ${def.fireRate}/s</span></div>
        <div class="detail-row"><span>Conso veille / tir</span><span>${def.powerMW} MW / ${(def.powerMW + def.firePowerMW).toFixed(1)} MW</span></div>
      ` : e.type === 'turret_cryo' ? `
        <div class="detail-row"><span>Rayon Cryo</span><span>${def.range} cases (-50% vitesse ennemis)</span></div>
        <div style="font-size:11px;color:var(--text-2);margin-top:4px;">Ralentit automatiquement tous les ennemis dans son champ glacial.</div>
      ` : e.type === 'turret_plasma' ? `
        <div class="detail-row"><span>Portée / Zone AoE</span><span>${def.range} cases · rayon ${def.splashR}</span></div>
        <div class="detail-row"><span>Dégâts de zone</span><span>${def.dmg} (×1.85 avec Cellule Plasma)</span></div>
      ` : e.type === 'shield_gen' ? `
        <div class="detail-row"><span>Bouclier actif</span><b style="color:#5ec9f2;">${Math.round(e.shieldHp || 0)} / ${def.maxShield}</b></div>
        <div class="detail-row"><span>Rayon du dôme</span><span>${def.shieldR} cases</span></div>
      ` : e.type === 'combat_hangar' ? `
        <div class="detail-row"><span>Escadrille déployée</span><b style="color:var(--ok);">${def.maxFighters} Chasseurs autonomes</b></div>
        <div style="font-size:11px;color:var(--text-2);margin-top:4px;">Intercepte automatiquement les raids partout sur la planète !</div>
      ` : `<div style="font-size:11.5px;color:var(--text-2);">${e.type === 'wall2' ? 'Mur MK2 renforcé : renvoie 12 dégâts au corps-à-corps !' : 'Bloque et ralentit les unités ennemies pendant les raids.'}</div>`}
      ${(e.type === 'turret_gun' || e.type === 'turret_laser' || e.type === 'turret_plasma') ? (() => {
        const curP = e.targetPriority || 'auto';
        const opts = [['auto', 'Auto'], ['closest', 'Proche'], ['strong', 'Fort'], ['weak', 'Faible']];
        return `<div style="margin-top:8px;">
          <div style="font-size:10px;text-transform:uppercase;color:var(--text-2);font-weight:700;margin-bottom:4px;">Priorité de ciblage</div>
          <div style="display:flex;gap:4px;">${opts.map(([v, lbl]) =>
            `<button type="button" class="btn ${curP === v ? 'active' : ''}" style="flex:1;justify-content:center;padding:3px 4px;font-size:10.5px;" data-action="set-turret-prio" data-id="${e.id}" data-prio="${v}">${lbl}</button>`
          ).join('')}</div>
        </div>`;
      })() : ''}
    </div>`;
  }

  if (e.type === 'beacon') {
    const affected = countBeaconTargets(e);
    html += `<div class="insp-card" style="border-color:rgba(124,210,245,0.45);">
      <div class="section-lbl"><span>Amplification (Rayon ${BUILDINGS.beacon?.beaconR || 5.5} cases)</span><span style="color:var(--accent);font-family:var(--font-mono);">${affected} machine${affected > 1 ? 's' : ''}</span></div>
      <div style="font-size:11.5px;color:var(--text-2);line-height:1.4;">Transmet <b>50%</b> des effets de ses Modules à toutes les usines et foreuses à portée.</div>
    </div>`;
  }

  const modSlots = getModuleSlots(e.type);
  const modsUnlocked = Boolean(RECIPES.r_mod_speed?.unlocked || (Array.isArray(e.modules) && e.modules.length > 0));
  if (modSlots > 0 && modsUnlocked) {
    if (!Array.isArray(e.modules)) e.modules = [];
    const mFx = getEntityModuleEffects(e);
    const slotBtns = [];
    for (let si = 0; si < modSlots; si++) {
      const mid = e.modules[si] || null;
      const md = mid ? MODULE_DEFS[mid] : null;
      if (md) {
        slotBtns.push(`<button type="button" class="btn" style="flex:1;justify-content:center;font-size:11px;border-color:${md.color};color:${md.color};" data-action="remove-module" data-id="${e.id}" data-slot="${si}" title="Cliquer pour retirer → Hub">${md.short} ×</button>`);
      } else {
        slotBtns.push(`<div style="flex:1;text-align:center;font-size:10px;padding:4px 2px;border:1px dashed var(--border);border-radius:3px;color:var(--text-2);">Vide</div>`);
      }
    }
    const canAdd = e.modules.length < modSlots;
    const visibleModIds = MODULE_IDS.filter(mid =>
      !mid.endsWith('2') || RECIPES['r_' + mid]?.unlocked || (hub && (hub.inv?.[mid] || 0) > 0)
    );
    const addBtns = canAdd
      ? visibleModIds.map(mid => {
        const md = MODULE_DEFS[mid];
        const have = hub ? (hub.inv?.[mid] || 0) : 0;
        return `<button type="button" class="btn" style="flex:1 1 30%;justify-content:center;font-size:10.5px;padding:3px 4px;${have > 0 ? `border-color:${md.color};` : 'opacity:0.45;'}" data-action="add-module" data-id="${e.id}" data-mod="${mid}" title="${md.name} : ${md.summary}">+${md.short} (${have})</button>`;
      }).join('')
      : '';
    const fxParts = [];
    if (mFx.count > 0 || mFx.beaconCount > 0) {
      fxParts.push(`Vit ×${mFx.speedMult.toFixed(2)}`);
      fxParts.push(`Élec ×${mFx.powerMult.toFixed(2)}`);
      if (mFx.prodBonus > 0) fxParts.push(`Prod +${Math.round(mFx.prodBonus * 100)}%`);
      if (mFx.beaconCount > 0) fxParts.push(`Balise ×${mFx.beaconCount}`);
    }
    html += `<div class="insp-card">
      <div class="section-lbl"><span>Modules (${e.modules.length} / ${modSlots})</span><span class="section-hint">${(mFx.count || mFx.beaconCount) ? fxParts.join(' · ') : 'Vitesse / Prod / Éco'}</span></div>
      <div style="display:flex;gap:5px;margin-bottom:${addBtns ? '6px' : '0'};">${slotBtns.join('')}</div>
      ${addBtns ? `<div style="display:flex;gap:4px;flex-wrap:wrap;">${addBtns}</div>` : ''}
    </div>`;
  }

  setBodyIfChanged(html, 'icon_' + e.type);
}

export function initInspector(refreshHud, openCodexFn = null, openSpaceFn = null, openRoutesFn = null) {
  onHudRefresh = refreshHud;
  onOpenCodex = openCodexFn;
  onOpenSpace = openSpaceFn;
  onOpenRoutes = openRoutesFn;

  document.getElementById('insp-close').onclick = () => {
    State.selectedId = null;
    State.selectedSorterId = null;
    State.selectedGhostId = null;
    State.selectedOre = null;
    State.selectedLineIds = null;
    State.multiSelIds = [];
    State.multiSelSorterIds = [];
    State.craftOpen = false;
    syncButtons();
    closeInspector();
  };

  document.getElementById('insp-body').addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (!btn || btn.disabled) return;
    const action = btn.dataset.action;
    if (action === 'diag-elec') {
      State.elecOverlay = true;
      syncButtons();
      triggerTutorial('tut_power');
      toast('Calque électrique activé [E] — zone jaune = couverture active.');
      return;
    }
    if (action === 'diag-heat') {
      State.heatOverlay = true;
      syncButtons();
      triggerTutorial('tut_heat');
      toast('Calque thermique activé [H].');
      return;
    }
    if (action === 'diag-tool') {
      const arg = btn.dataset.arg;
      const toolId = arg === 'sorter' ? (State.tierChoice?.sorter || 'sorter1') : arg;
      const bDef = BUILDINGS[toolId];
      if (bDef && bDef.unlocked) {
        if (bDef.cat) setCat(bDef.cat);
        setTool(toolId);
        toast(`Outil sélectionné : ${bDef.name}`);
      }
      return;
    }
    if (action === 'diag-codex') {
      if (onOpenCodex) onOpenCodex(btn.dataset.arg || null);
      return;
    }
    if (action === 'copy-bp') {
      const entIds = State.multiSelIds.length
        ? State.multiSelIds
        : (State.selectedLineIds?.length ? State.selectedLineIds : (State.selectedId ? [State.selectedId] : []));
      const sIds = State.multiSelSorterIds.length
        ? State.multiSelSorterIds
        : (State.selectedSorterId ? [State.selectedSorterId] : []);
      const bp = copySelectionToBlueprint(entIds, sIds);
      if (bp) {
        setTool('blueprint');
        triggerTutorial('tut_blueprint');
        toast(`Plan prêt (${bp.entities.length} bât., ${bp.sorters.length} sorters) — Clic gauche : coller · [R] : pivoter.`);
      }
      return;
    }
    if (action === 'multi-decon') {
      let n = 0;
      for (const id of State.multiSelIds) {
        const ent = State.entities.get(id);
        if (ent && ent.type !== 'hub') { ent.deconReq = true; n++; }
      }
      for (const sid of State.multiSelSorterIds) {
        const s = State.sorters.get(sid);
        if (s) { s.deconReq = true; n++; }
      }
      State.multiSelIds = [];
      State.multiSelSorterIds = [];
      closeInspector();
      SFX.play('cancel');
      toast(`Démolition marquée sur ${n} élément${n > 1 ? 's' : ''}.`);
      return;
    }
    if (action === 'multi-clear') {
      State.multiSelIds = [];
      State.multiSelSorterIds = [];
      closeInspector();
      return;
    }
    if (action === 'split-port') {
      const ent = State.entities.get(Number(btn.dataset.id));
      const d = Number(btn.dataset.dir);
      if (ent && ent.type === 'splitter' && d >= 0 && d <= 3) {
        const ports = getSplitterPorts(ent);
        const order = ['in', 'out', 'off'];
        ports[d] = order[(order.indexOf(ports[d]) + 1) % order.length];
        if (ent.splitFilterDir === d && ports[d] !== 'out') {
          const nextOut = [0, 1, 2, 3].find(k => ports[k] === 'out');
          ent.splitFilterDir = nextOut !== undefined ? nextOut : null;
          if (ent.splitFilterDir === null) ent.filter = null;
        }
        SFX.play('click');
        renderInspector();
      }
      return;
    }
    if (action === 'split-fdir') {
      const ent = State.entities.get(Number(btn.dataset.id));
      const d = Number(btn.dataset.dir);
      if (ent && ent.type === 'splitter' && getSplitterPorts(ent)[d] === 'out') {
        ent.splitFilterDir = d;
        SFX.play('click');
        renderInspector();
      }
      return;
    }
    if (action === 'split-filter') {
      const ent = State.entities.get(Number(btn.dataset.id));
      if (ent && ent.type === 'splitter') {
        const item = btn.dataset.filter || null;
        ent.filter = item;
        if (item) {
          const ports = getSplitterPorts(ent);
          const prefDir = btn.dataset.dir !== undefined ? Number(btn.dataset.dir) : null;
          if (prefDir !== null && ports[prefDir] === 'out') {
            ent.splitFilterDir = prefDir;
          } else {
            const firstOut = [0, 1, 2, 3].find(k => ports[k] === 'out');
            ent.splitFilterDir = firstOut !== undefined ? firstOut : null;
          }
        } else {
          ent.splitFilterDir = null;
        }
        SFX.play('click');
        renderInspector();
      }
      return;
    }
    if (action === 'cancel-ghost') {
      const g = State.ghosts.get(Number(btn.dataset.id));
      if (g) {
        const name = BUILDINGS[g.type]?.name || 'Chantier';
        Sim.cancelGhost(g);
        State.selectedGhostId = null;
        closeInspector();
        SFX.play('cancel');
        toast(`Chantier annulé : ${name}.`);
      }
      return;
    }
    if (action === 'cancel-ghost-line') {
      const g = State.ghosts.get(Number(btn.dataset.id));
      if (g) {
        const n = Sim.cancelConnectedBeltGhosts(g);
        State.selectedGhostId = null;
        closeInspector();
        SFX.play('cancel');
        toast(`${n} chantier${n > 1 ? 's' : ''} de tapis annulé${n > 1 ? 's' : ''}.`);
      }
      return;
    }
    if (action === 'open-craft') {
      State.selectedGhostId = null;
      State.selectedId = null;
      State.selectedSorterId = null;
      State.selectedOre = null;
      State.selectedLineIds = null;
      State.craftOpen = true;
      syncButtons();
      renderInspector();
      triggerTutorial('tut_handcraft');
      return;
    }
    if (action === 'open-space') {
      if (onOpenSpace) onOpenSpace();
      return;
    }
    if (action === 'hub-offer') {
      const ent = State.entities.get(Number(btn.dataset.id));
      if (ent && ent.type === 'hub') {
        ent.hubOffer = ent.hubOffer === false ? true : false;
        SFX.play('click');
        renderInspector();
      }
      return;
    }
    if (action === 'toggle-logi-picker') {
      const id = Number(btn.dataset.id);
      logisticsPickerOpenForId = logisticsPickerOpenForId === id ? null : id;
      SFX.play('click');
      renderInspector();
      return;
    }
    if (action === 'logi-tab') {
      const id = Number(btn.dataset.id);
      logisticsTabByEnt.set(id, btn.dataset.tab || 'send');
      logisticsPickerOpenForId = id;
      SFX.play('click');
      renderInspector();
      return;
    }
    if (action === 'silo-toggle-item') {
      const ent = State.entities.get(Number(btn.dataset.id));
      if (ent && ent.type === 'silo') {
        toggleSiloItem(ent, btn.dataset.dir === 'request' ? 'request' : 'offer', btn.dataset.item);
        SFX.play('click');
        renderInspector();
      }
      return;
    }
    if (action === 'hub-toggle-item') {
      const ent = State.entities.get(Number(btn.dataset.id));
      if (ent && ent.type === 'hub') {
        toggleHubRequestItem(ent, btn.dataset.item);
        SFX.play('click');
        renderInspector();
      }
      return;
    }
    if (action === 'orbital-toggle-item') {
      const ent = State.entities.get(Number(btn.dataset.id));
      if (ent && ent.type === 'orbital_hub') {
        toggleOrbitalItem(ent, btn.dataset.dir === 'recv' ? 'recv' : 'send', btn.dataset.item);
        SFX.play('click');
        renderInspector();
      }
      return;
    }
    if (action === 'orbital-set-mode') {
      const ent = State.entities.get(Number(btn.dataset.id));
      if (ent && ent.type === 'orbital_hub') {
        setOrbitalItemMode(ent, btn.dataset.item, btn.dataset.scope, btn.dataset.mode);
        SFX.play('click');
        renderInspector();
      }
      return;
    }
    if (action === 'orbital-remove-item') {
      const ent = State.entities.get(Number(btn.dataset.id));
      if (ent && ent.type === 'orbital_hub') {
        removeOrbitalItem(ent, btn.dataset.item);
        SFX.play('click');
        renderInspector();
      }
      return;
    }
    if (action === 'set-turret-prio') {
      const ent = State.entities.get(Number(btn.dataset.id));
      if (ent) {
        ent.targetPriority = btn.dataset.prio || 'auto';
        SFX.play('click');
        renderInspector();
      }
      return;
    }
    if (action === 'activate-anomaly') {
      const res = activateAnomaly(btn.dataset.anom);
      if (res.ok) {
        SFX.play('unlock');
        toast(`Anomalie activée : ${res.def?.name} (${res.def?.bonusText}) !`);
        renderInspector();
      } else {
        SFX.play('error');
        toast(res.error || 'Impossible d\'activer cette anomalie.');
      }
      return;
    }
    if (action === 'add-module') {
      const ent = State.entities.get(Number(btn.dataset.id));
      const mid = btn.dataset.mod;
      const hub = Sim.getHub();
      if (!ent || !MODULE_DEFS[mid] || !hub) return;
      if (!Array.isArray(ent.modules)) ent.modules = [];
      const slots = getModuleSlots(ent.type);
      if (ent.modules.length >= slots) return;
      if ((hub.inv?.[mid] || 0) < 1) {
        SFX.play('error');
        toast(`Aucun ${MODULE_DEFS[mid].name} dans le Hub (à fabriquer en Assembleur ou [F]).`);
        return;
      }
      Sim.subInv(hub.inv, mid, 1);
      ent.modules.push(mid);
      SFX.play('place');
      renderInspector();
      return;
    }
    if (action === 'remove-module') {
      const ent = State.entities.get(Number(btn.dataset.id));
      const slot = Number(btn.dataset.slot);
      const hub = Sim.getHub();
      if (!ent || !Array.isArray(ent.modules) || slot < 0 || slot >= ent.modules.length) return;
      const [removed] = ent.modules.splice(slot, 1);
      if (hub && removed) Sim.addInv(hub.inv, removed, 1);
      SFX.play('click');
      renderInspector();
      return;
    }
    if (action === 'colony-relay-kit') {
      const home = getHomePlanet();
      const curHub = Sim.getHub();
      const homeHub = home?.entities?.get(home.hubId);
      const relayCost = BUILDINGS.orbital_hub?.cost || {};
      if (!home || !homeHub || !curHub || home.id === State.activePlanetId) return;
      const missingHome = Object.entries(relayCost).filter(([k, q]) => (homeHub.inv?.[k] || 0) < q);
      if (missingHome.length) {
        SFX.play('error');
        toast(`Stock insuffisant sur ${home.name} : manque ${missingHome.map(([k, q]) => `${q - (homeHub.inv?.[k] || 0)} ${ITEMS[k]?.sym || k}`).join(', ')}.`);
        return;
      }
      for (const [k, q] of Object.entries(relayCost)) {
        Sim.subInv(homeHub.inv, k, q);
        Sim.addInv(curHub.inv, k, q);
      }
      SFX.play('unlock');
      toast(`Kit Relais Orbital largué depuis ${home.name} dans ce Hub !`);
      renderInspector();
      return;
    }
    if (action === 'upgrade-bridge') {
      const ent = State.entities.get(Number(btn.dataset.id));
      const bId = btn.dataset.belt;
      if (ent && ent.type === 'bridge' && bId && BUILDINGS[bId]?.unlocked) {
        if (Sim.placeGhost(bId, ent.x, ent.y, ent.dir)) {
          SFX.play('place');
          toast(`Amélioration Pont en MK${BUILDINGS[bId].tier} planifiée.`);
          renderInspector();
        }
      }
      return;
    }
    if (action === 'upgrade-entity') {
      const ent = State.entities.get(Number(btn.dataset.id));
      const target = btn.dataset.target;
      if (ent && target && BUILDINGS[target]?.unlocked) {
        if (Sim.placeGhost(target, ent.x, ent.y, ent.dir)) {
          SFX.play('place');
          toast(`Amélioration en ${BUILDINGS[target].name} planifiée.`);
          renderInspector();
        } else {
          toast('Amélioration impossible (chantier déjà prévu ou obstacle).');
        }
      }
      return;
    }
    if (action === 'upgrade-sorter') {
      const s = State.sorters.get(Number(btn.dataset.id));
      const target = btn.dataset.target;
      if (s && target && BUILDINGS[target]?.unlocked) {
        if (Sim.placeSorterGhost(target, s.fromX, s.fromY, s.toX, s.toY, s.filter || null)) {
          SFX.play('place');
          toast(`Amélioration en ${BUILDINGS[target].name} planifiée.`);
          renderInspector();
        } else {
          toast('Amélioration impossible (chantier déjà prévu ou extrémité manquante).');
        }
      }
      return;
    }
    if (action === 'silo-cap-step') {
      const ent = State.entities.get(Number(btn.dataset.id));
      const delta = Number(btn.dataset.delta) || 0;
      if (ent && ent.type === 'silo') {
        const fullCap = Sim.getSiloCap();
        const cur = getEffectiveSiloCap(ent, fullCap);
        setSiloMaxCap(ent, cur + delta, fullCap);
        SFX.play('click');
        renderInspector();
      }
      return;
    }
    if (action === 'drone-batch-step') {
      const ent = State.entities.get(Number(btn.dataset.id));
      const delta = Number(btn.dataset.delta) || 0;
      if (ent && (ent.type === 'silo' || ent.type === 'orbital_hub' || ent.type === 'hub')) {
        const cur = getDroneMinBatch(ent, State.turboDrones ? 10 : 5);
        setDroneMinBatch(ent, cur + delta);
        SFX.play('click');
        renderInspector();
      }
      return;
    }
    if (action === 'logi-limit-step') {
      const ent = State.entities.get(Number(btn.dataset.id));
      const kind = btn.dataset.kind;
      const dir = btn.dataset.dir;
      const item = btn.dataset.item;
      const delta = Number(btn.dataset.delta) || 0;
      if (ent && kind === 'silo' && ent.type === 'silo') {
        const cur = getSiloItemLimit(ent, item);
        setSiloItemLimit(ent, item, cur + delta, Sim.getSiloCap());
        SFX.play('click');
        renderInspector();
      } else if (ent && kind === 'hub' && ent.type === 'hub') {
        const cur = getHubItemLimit(ent, item);
        setHubItemLimit(ent, item, cur + delta, 5000);
        SFX.play('click');
        renderInspector();
      } else if (ent && kind === 'orbital' && ent.type === 'orbital_hub') {
        const cur = getOrbitalItemLimit(ent, dir, item);
        setOrbitalItemLimit(ent, dir, item, cur + delta, BUILDINGS.orbital_hub?.capacity || 250);
        SFX.play('click');
        renderInspector();
      }
      return;
    }
    if (action === 'silo-target') {
      const ent = State.entities.get(Number(btn.dataset.id));
      if (ent && ent.type === 'silo') {
        ent.siloTarget = Number(btn.dataset.target) || 50;
        SFX.play('click');
        renderInspector();
      }
      return;
    }
    if (action === 'orbital-mode') {
      const ent = State.entities.get(Number(btn.dataset.id));
      if (ent && ent.type === 'orbital_hub') {
        ent.orbitalMode = btn.dataset.mode === 'recv' ? 'recv' : 'send';
        renderInspector();
      }
      return;
    }
    if (action === 'orbital-item') {
      const ent = State.entities.get(Number(btn.dataset.id));
      if (ent && ent.type === 'orbital_hub') {
        ent.orbitalItem = btn.dataset.item || null;
        renderInspector();
      }
      return;
    }
    if (action === 'orbital-batch') {
      const ent = State.entities.get(Number(btn.dataset.id));
      if (ent && ent.type === 'orbital_hub') {
        ent.orbitalBatch = Number(btn.dataset.batch) || 25;
        SFX.play('click');
        renderInspector();
      }
      return;
    }
    if (action === 'orbital-load-cargo') {
      const ent = State.entities.get(Number(btn.dataset.id));
      const hub = Sim.getHub();
      if (ent && ent.type === 'orbital_hub' && hub) {
        const maxC = BUILDINGS.orbital_hub?.maxCargos || 10;
        const room = Math.max(0, maxC - (ent.cargoCount || 0));
        const want = Math.min(Number(btn.dataset.qty) || 1, room, hub.inv.cargo_ship || 0);
        if (want > 0) {
          Sim.subInv(hub.inv, 'cargo_ship', want);
          ent.cargoCount = (ent.cargoCount || 0) + want;
          SFX.play('place');
          toast(`${want} Cargo${want > 1 ? 's' : ''} chargé${want > 1 ? 's' : ''} (${ent.cargoCount}/${maxC}).`);
          renderInspector();
          if (onHudRefresh) onHudRefresh();
        }
      }
      return;
    }
    if (action === 'orbital-load-fuel') {
      const ent = State.entities.get(Number(btn.dataset.id));
      const hub = Sim.getHub();
      if (ent && ent.type === 'orbital_hub' && hub) {
        if (!ent.fuelInv) ent.fuelInv = {};
        const cap = BUILDINGS.orbital_hub?.fuelCap || 60;
        let rem = Math.min(10, cap - Sim.countInv(ent.fuelInv));
        let loaded = 0;
        // Prefer denser fuels first if available
        for (const k of ['fuel', 'h2cell', 'isotope']) {
          if (rem <= 0) break;
          const avail = hub.inv[k] || 0;
          if (avail > 0) {
            const take = Math.min(avail, rem);
            Sim.subInv(hub.inv, k, take);
            Sim.addInv(ent.fuelInv, k, take);
            rem -= take;
            loaded += take;
          }
        }
        if (loaded > 0) {
          SFX.play('place');
          toast(`+${loaded} carburant chargé dans le Relais Orbital.`);
          renderInspector();
          if (onHudRefresh) onHudRefresh();
        }
      }
      return;
    }
    if (action === 'open-routes') {
      if (onOpenRoutes) onOpenRoutes();
      return;
    }
    if (action === 'toggle-recipe-picker') {
      const idNum = Number(btn.dataset.id);
      recipePickerOpenForId = recipePickerOpenForId === idNum ? null : idNum;
      SFX.play('click');
      renderInspector();
      return;
    }
    if (action === 'move-ent') {
      const ent = State.entities.get(Number(btn.dataset.id));
      if (ent) {
        State.movingEntityId = ent.id;
        State.movingSorterId = null;
        State.toolDir = ent.dir || 0;
        State.selectedId = null;
        setTool('move');
        closeInspector();
        SFX.play('click');
        toast(`Déplacement : ${BUILDINGS[ent.type]?.name || 'Bâtiment'} — Clic gauche : poser · [R] pivoter · Clic droit : annuler.`);
      }
      return;
    }
    if (action === 'toggle-pause') {
      const ent = State.entities.get(Number(btn.dataset.id));
      if (ent && ent.type !== 'hub') {
        ent.paused = !ent.paused;
        if (ent.paused) ent.active = false;
        SFX.play('click');
        renderInspector();
        if (onHudRefresh) onHudRefresh();
        toast(`${BUILDINGS[ent.type]?.name || 'Machine'} ${ent.paused ? 'arrêté (en pause)' : 'redémarré'}.`);
      }
      return;
    }
    if (action === 'sorter-move') {
      const s = State.sorters.get(Number(btn.dataset.id));
      if (s) {
        State.movingSorterId = s.id;
        State.movingEntityId = null;
        State.selectedSorterId = null;
        setTool('move');
        closeInspector();
        SFX.play('click');
        toast(`Déplacement : ${BUILDINGS[s.type]?.name || 'Sorter'} — Clique le nouveau départ puis l'arrivée (Clic droit : annuler).`);
      }
      return;
    }
    if (action === 'sorter-pause') {
      const s = State.sorters.get(Number(btn.dataset.id));
      if (s) {
        s.paused = !s.paused;
        if (s.paused) s.active = false;
        SFX.play('click');
        renderInspector();
        if (onHudRefresh) onHudRefresh();
        toast(`${BUILDINGS[s.type]?.name || 'Sorter'} ${s.paused ? 'arrêté (en pause)' : 'redémarré'}.`);
      }
      return;
    }
    if (action === 'sorter-rev') {
      const s = State.sorters.get(Number(btn.dataset.id));
      if (s) { Sim.reverseSorter(s); renderInspector(); }
      return;
    }
    if (action === 'sorter-filter') {
      const s = State.sorters.get(Number(btn.dataset.id));
      if (s) { s.filter = btn.dataset.filter || null; renderInspector(); }
      return;
    }
    if (action === 'sorter-decon') {
      const s = State.sorters.get(Number(btn.dataset.id));
      if (s) { s.deconReq = true; toast('Démolition du sorter marquée.'); }
      return;
    }
    if (action === 'handmine') {
      doHandMine(Number(btn.dataset.tx), Number(btn.dataset.ty));
      return;
    }
    if (action === 'handcraft') {
      doHandCraft(btn.dataset.recipe);
      return;
    }
    if (action === 'take') {
      const qty = e.shiftKey ? 10 : 1;
      const moved = Sim.takeToHub(Number(btn.dataset.id), btn.dataset.pool, btn.dataset.item, qty);
      if (moved > 0) {
        renderInspector();
        if (onHudRefresh) onHudRefresh();
      }
      return;
    }
    if (action === 'line-reverse' && State.selectedLineIds) {
      const n = Sim.reverseBeltLine(State.selectedLineIds);
      if (n > 0) toast(`Sens inversé sur ${n} cases.`);
      renderInspector();
      return;
    }
    if (action === 'line-empty' && State.selectedLineIds) {
      const n = Sim.emptyBeltLineToHub(State.selectedLineIds);
      if (n > 0) toast(`${n} ressources envoyées au Hub.`);
      renderInspector();
      if (onHudRefresh) onHudRefresh();
      return;
    }
    if (action === 'line-upgrade' && State.selectedLineIds) {
      const bId = btn.dataset.belt;
      const n = Sim.upgradeBeltLine(State.selectedLineIds, bId);
      if (n > 0) toast(`${n} tapis marqués pour amélioration (${BUILDINGS[bId].name}).`);
      renderInspector();
      return;
    }
    if (action === 'line-decon' && State.selectedLineIds) {
      const n = Sim.deconLine(State.selectedLineIds);
      if (n > 0) toast(`Démolition marquée sur toute la ligne (${n} cases).`);
      State.selectedLineIds = null;
      closeInspector();
      return;
    }
    const id = Number(btn.dataset.id);
    if (action === 'rot') rotEnt(id);
    else if (action === 'rev') revSorter(id);
    else if (action === 'filter') setFilter(id, btn.dataset.filter || null);
    else if (action === 'recipe') { recipePickerOpenForId = null; setRecipe(id, btn.dataset.recipe); }
    else if (action === 'decon') decEnt(id);
  });

  // Per-resource target quantity inputs (Silos & Relais Orbitaux)
  const bodyEl = document.getElementById('insp-body');
  const applyLimitInput = e => {
    const inp = e.target?.closest ? e.target.closest('.logi-qty-input') : null;
    if (!inp) return;
    const val = Number(inp.value);
    if (!Number.isFinite(val) || val < 1) return;
    const ent = State.entities.get(Number(inp.dataset.id));
    if (!ent) return;
    const kind = inp.dataset.limitKind;
    const dir = inp.dataset.dir;
    const item = inp.dataset.item;
    if (kind === 'silo' && ent.type === 'silo') {
      setSiloItemLimit(ent, item, val, getEffectiveSiloCap(ent, Sim.getSiloCap()));
    } else if (kind === 'hub' && ent.type === 'hub') {
      setHubItemLimit(ent, item, val, 5000);
    } else if (kind === 'silo-cap' && ent.type === 'silo') {
      setSiloMaxCap(ent, val, Sim.getSiloCap());
    } else if (kind === 'drone-batch' && (ent.type === 'silo' || ent.type === 'orbital_hub' || ent.type === 'hub')) {
      setDroneMinBatch(ent, val);
    } else if (kind === 'orbital' && ent.type === 'orbital_hub') {
      setOrbitalItemLimit(ent, dir, item, val, BUILDINGS.orbital_hub?.capacity || 250);
    }
  };
  bodyEl.addEventListener('input', applyLimitInput);
  bodyEl.addEventListener('change', e => {
    applyLimitInput(e);
    const inp = e.target?.closest ? e.target.closest('.logi-qty-input') : null;
    if (inp) renderInspector();
  });
}
