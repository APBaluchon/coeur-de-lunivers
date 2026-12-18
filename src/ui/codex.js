import { ITEMS, isLiquidResource } from '../data/items.js?v=121';
import { BUILDINGS, isFurnaceType, isAssemblerType, isChemPlantType, isMinerType, isPumpType } from '../data/buildings.js?v=121';
import { RECIPES } from '../data/recipes.js?v=121';
import { State } from '../core/state.js?v=121';
import { Sim } from '../sim/simulation.js?v=121';
import { getCrafterRates, getMinerRate, computeTheoreticalRates, formatRate, formatNum } from '../sim/metrics.js?v=121';
import { renderItemIcon, renderItemBadge } from './itemIcon.js?v=121';

const CodexState = {
  filter: 'all', // 'all' | 'craft' | 'raw' | 'furnace' | 'assembler' | 'hand'
  query: '',
  selectedItemId: 'fe_p',
  history: [],
  detailTab: 'info', // 'info' | 'calc'
  calcTarget: 30,
  calcTier: 1
};

function getMachineIdForTier(family, tier) {
  const t = Math.max(1, Math.min(4, tier || 1));
  const id = t === 1 ? family : `${family}${t}`;
  return BUILDINGS[id] ? id : family;
}

function findPrimaryRecipeFor(itemId) {
  const all = Object.values(RECIPES).filter(r => r.out && r.out[itemId] > 0);
  if (!all.length) return null;
  // Prefer standard non-catalyzed unlocked recipe first
  const nonCat = all.filter(r => !r.id.endsWith('_cat') && r.id !== 'r_h2o_atm');
  const pool = nonCat.length ? nonCat : all;
  return pool.find(r => r.unlocked) || pool[0];
}

/**
 * Recursively computes the full production chain needed for `targetPerMin` of `rootItemId`
 * at the requested machine tier (1..3), aggregating every intermediate and raw step.
 */
export function computeProductionChain(rootItemId, targetPerMin, tier = 1) {
  const agg = new Map(); // itemId -> { itemId, perMin, depth, isRaw, machineId, machineCount }
  const walk = (itemId, perMin, depth, path) => {
    if (!ITEMS[itemId] || perMin <= 0.001 || depth > 12 || path.has(itemId)) return;
    const prev = agg.get(itemId);
    if (prev) {
      prev.perMin += perMin;
      prev.depth = Math.max(prev.depth, depth);
    } else {
      agg.set(itemId, { itemId, perMin, depth, isRaw: Boolean(ITEMS[itemId].raw), machineId: null, machineCount: 0 });
    }
    const rec = !ITEMS[itemId].raw ? findPrimaryRecipeFor(itemId) : null;
    if (rec) {
      const outQty = rec.out[itemId] || 1;
      const craftsPerMin = perMin / outQty;
      const nextPath = new Set(path);
      nextPath.add(itemId);
      for (const [inId, inQty] of Object.entries(rec.in || {})) {
        walk(inId, craftsPerMin * inQty, depth + 1, nextPath);
      }
    }
  };
  walk(rootItemId, Math.max(1, Number(targetPerMin) || 30), 0, new Set());

  const rows = [];
  for (const row of agg.values()) {
    if (row.isRaw) {
      const fam = isLiquidResource(row.itemId) ? 'pump' : 'miner';
      const mId = getMachineIdForTier(fam, tier);
      const ratePerMin = getMinerRate(mId, 1.0) * 60;
      row.machineId = mId;
      row.machineCount = ratePerMin > 0 ? row.perMin / ratePerMin : 0;
    } else {
      const rec = findPrimaryRecipeFor(row.itemId);
      if (rec) {
        const mId = getMachineIdForTier(rec.machine, tier);
        const rates = getCrafterRates(mId, rec.id, 1.0);
        const outObj = rates?.outputs?.find(o => o.id === row.itemId);
        const outPerMin = outObj ? outObj.perSec * 60 : 0;
        row.machineId = mId;
        row.machineCount = outPerMin > 0 ? row.perMin / outPerMin : 0;
      }
    }
    rows.push(row);
  }
  rows.sort((a, b) => a.depth - b.depth || b.perMin - a.perMin);
  return rows;
}

const BASE_RAW_IDS = new Set(['fe', 'cu', 'c', 'si']);

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function getUnlockedRecipes() {
  return Object.values(RECIPES).filter(r => r.unlocked);
}

/**
 * Strictly spoiler-free list of discovered/unlocked items:
 * - Starting raw ores (Fe, Cu, C, Si)
 * - Any item produced or consumed by an unlocked recipe
 * - Any item currently held in the Hub inventory
 */
export function getUnlockedItemIds() {
  const hub = Sim.getHub();
  const ids = new Set(BASE_RAW_IDS);
  for (const r of getUnlockedRecipes()) {
    for (const k of Object.keys(r.in)) ids.add(k);
    for (const k of Object.keys(r.out)) ids.add(k);
  }
  if (hub && hub.inv) {
    for (const [k, q] of Object.entries(hub.inv)) {
      if (q > 0 && ITEMS[k]) ids.add(k);
    }
  }
  return Object.keys(ITEMS).filter(id => ids.has(id));
}

function getRecipesProducing(itemId) {
  return getUnlockedRecipes().filter(r => Boolean(r.out[itemId]));
}

function getRecipesUsing(itemId) {
  return getUnlockedRecipes().filter(r => Boolean(r.in[itemId]));
}

function getBuildingsUsing(itemId) {
  return Object.values(BUILDINGS).filter(
    b => b.unlocked && b.buildable && b.cost && b.cost[itemId] > 0
  );
}

function getUnlockedMachinesFor(machineKind) {
  const pred = machineKind === 'furnace'
    ? isFurnaceType
    : machineKind === 'chemplant'
      ? isChemPlantType
      : isAssemblerType;
  return Object.values(BUILDINGS)
    .filter(b => b.unlocked && pred(b.id))
    .sort((a, b) => (a.tier || 0) - (b.tier || 0));
}

function matchesFilter(itemId, filter) {
  const it = ITEMS[itemId];
  const prod = getRecipesProducing(itemId);
  if (filter === 'raw') return Boolean(it.raw);
  if (filter === 'craft') return prod.length > 0;
  if (filter === 'furnace') return prod.some(r => r.machine === 'furnace');
  if (filter === 'assembler') return prod.some(r => r.machine === 'assembler');
  if (filter === 'chemplant') return prod.some(r => r.machine === 'chemplant');
  if (filter === 'hand') return prod.some(r => r.handcraft);
  return true;
}

function matchesQuery(itemId, query) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const it = ITEMS[itemId];
  if (it.name.toLowerCase().includes(q) || it.sym.toLowerCase().includes(q)) return true;
  const prod = getRecipesProducing(itemId);
  return prod.some(r => r.name.toLowerCase().includes(q));
}

function renderItemPill(itemId, qty, clickable = true) {
  const it = ITEMS[itemId] || { sym: itemId, name: itemId, color: '#666' };
  const tag = clickable ? 'button' : 'span';
  const attr = clickable ? `type="button" data-codex-item="${itemId}"` : '';
  return `<${tag} class="codex-pill ${clickable ? 'clickable' : ''}" ${attr} data-item-tip="${itemId}">
    ${renderItemIcon(itemId, 16)}
    <span>${qty !== undefined ? `${qty}× ` : ''}${escapeHtml(it.name)}</span>
  </${tag}>`;
}

function renderRecipeCard(rec, highlightItemId) {
  const hub = Sim.getHub();
  const machineLabel = rec.machine === 'furnace' ? 'Fonderie' : rec.machine === 'chemplant' ? 'Usine Chimique' : 'Assembleur';
  const machines = getUnlockedMachinesFor(rec.machine);

  const inHtml = Object.entries(rec.in).map(([k, q]) => {
    const have = hub?.inv?.[k] || 0;
    const it = ITEMS[k] || { sym: k, name: k, color: '#666' };
    return `<button type="button" class="codex-pill clickable ${k === highlightItemId ? 'current' : ''}" data-codex-item="${k}" data-item-tip="${k}">
      ${renderItemIcon(k, 16)}
      <span><b>${q}×</b> ${escapeHtml(it.name)}</span>
      <span class="codex-pill-stock" style="color:${have >= q ? 'var(--ok)' : 'var(--text-2)'}">(${have})</span>
    </button>`;
  }).join('<span class="codex-op">+</span>');

  const outHtml = Object.entries(rec.out).map(([k, q]) => {
    const it = ITEMS[k] || { sym: k, name: k, color: '#666' };
    return `<button type="button" class="codex-pill clickable ${k === highlightItemId ? 'current' : ''}" data-codex-item="${k}" data-item-tip="${k}">
      ${renderItemIcon(k, 16)}
      <span><b>${q}×</b> ${escapeHtml(it.name)}</span>
    </button>`;
  }).join('<span class="codex-op">+</span>');

  const speedRows = machines.length
    ? machines.map(m => {
        const rates = getCrafterRates(m.id, rec.id, 1.0);
        const outRate = rates.outputs.map(o => `${formatRate(o.perSec)} ${ITEMS[o.id]?.sym || o.id}`).join(' · ');
        return `<div class="codex-speed-row">
          <span>${escapeHtml(m.name)} (×${formatNum(rates.mult)})</span>
          <span style="color:var(--ok)">${outRate}</span>
        </div>`;
      }).join('')
    : `<div class="codex-speed-row">
        <span style="color:var(--warn)">${machineLabel} pas encore débloquée</span>
        <span>${rec.time}s / cycle</span>
      </div>`;

  return `<div class="codex-rec-card">
    <div class="codex-rec-head">
      <span class="codex-rec-title">${escapeHtml(rec.name)}</span>
      <div style="display:flex;gap:4px;flex-wrap:wrap;">
        <span class="codex-machine-tag ${rec.machine}">${machineLabel}</span>
        ${rec.handcraft ? '<span class="codex-machine-tag hand">Craft manuel [F]</span>' : ''}
        <span class="codex-machine-tag time">${rec.time} s</span>
      </div>
    </div>
    <div class="codex-eq">
      <div class="codex-eq-group">${inHtml}</div>
      <span class="codex-arrow">→</span>
      <div class="codex-eq-group">${outHtml}</div>
    </div>
    <div class="codex-speeds">${speedRows}</div>
  </div>`;
}

export function selectCodexItem(itemId, pushHistory = true) {
  if (!ITEMS[itemId]) return;
  if (pushHistory && CodexState.selectedItemId && CodexState.selectedItemId !== itemId) {
    CodexState.history.push(CodexState.selectedItemId);
    if (CodexState.history.length > 24) CodexState.history.shift();
  }
  CodexState.selectedItemId = itemId;
  renderCodex();
}

export function codexBack() {
  const prev = CodexState.history.pop();
  if (prev) selectCodexItem(prev, false);
}

export function renderCodex() {
  const root = document.getElementById('codex-view');
  if (!root) return;

  const hub = Sim.getHub();
  const unlockedIds = getUnlockedItemIds();
  const unlockedRecipes = getUnlockedRecipes();

  if (!unlockedIds.includes(CodexState.selectedItemId)) {
    CodexState.selectedItemId = unlockedIds[0] || 'fe';
  }

  const filteredIds = unlockedIds.filter(
    id => matchesFilter(id, CodexState.filter) && matchesQuery(id, CodexState.query)
  );

  // Build skeleton once so typing in search input never loses focus!
  if (!root.querySelector('.codex-layout')) {
    root.innerHTML = `
      <div class="codex-layout">
        <div class="codex-list-pane">
          <div class="codex-controls">
            <input type="text" id="codex-search" class="codex-search" placeholder="Rechercher un item ou une recette..." autocomplete="off" />
            <div class="codex-filters" id="codex-filters"></div>
          </div>
          <div class="codex-stats-bar" id="codex-stats-bar"></div>
          <div class="codex-grid" id="codex-grid"></div>
        </div>
        <div class="codex-detail-pane" id="codex-detail-pane"></div>
      </div>
    `;

    const searchInput = root.querySelector('#codex-search');
    searchInput.addEventListener('input', e => {
      CodexState.query = e.target.value;
      renderCodexContent(unlockedIds, unlockedRecipes);
    });

    root.addEventListener('click', e => {
      const fBtn = e.target.closest('[data-codex-filter]');
      if (fBtn) {
        CodexState.filter = fBtn.dataset.codexFilter;
        renderCodex();
        return;
      }
      const itemBtn = e.target.closest('[data-codex-item]');
      if (itemBtn) {
        selectCodexItem(itemBtn.dataset.codexItem, true);
        return;
      }
      const backBtn = e.target.closest('[data-codex-back]');
      if (backBtn) {
        codexBack();
        return;
      }
      const calcRateBtn = e.target.closest('[data-calc-rate]');
      if (calcRateBtn) {
        CodexState.calcTarget = Math.max(1, Number(calcRateBtn.dataset.calcRate) || 30);
        renderCodex();
        return;
      }
      const calcTierBtn = e.target.closest('[data-calc-tier]');
      if (calcTierBtn) {
        CodexState.calcTier = Math.max(1, Math.min(3, Number(calcTierBtn.dataset.calcTier) || 1));
        renderCodex();
        return;
      }
      const tabBtn = e.target.closest('[data-codex-tab]');
      if (tabBtn) {
        CodexState.detailTab = tabBtn.dataset.codexTab;
        renderCodex();
      }
    });

    root.addEventListener('change', e => {
      const inp = e.target.closest('#codex-calc-input');
      if (inp) {
        CodexState.calcTarget = Math.max(1, Math.min(9999, Math.round(Number(inp.value) || 30)));
        renderCodex();
      }
    });
  }

  const searchEl = root.querySelector('#codex-search');
  if (searchEl && searchEl.value !== CodexState.query) {
    searchEl.value = CodexState.query;
  }

  renderCodexContent(unlockedIds, unlockedRecipes, filteredIds, hub);
}

function renderCodexContent(unlockedIds, unlockedRecipes, filteredIdsArg, hubArg) {
  const root = document.getElementById('codex-view');
  if (!root) return;
  const hub = hubArg || Sim.getHub();
  const filteredIds = filteredIdsArg || unlockedIds.filter(
    id => matchesFilter(id, CodexState.filter) && matchesQuery(id, CodexState.query)
  );

  const filters = [
    { id: 'all', label: 'Tous' },
    { id: 'craft', label: 'Craftables' },
    { id: 'raw', label: 'Minerais' },
    { id: 'furnace', label: 'Fonderie' },
    { id: 'assembler', label: 'Assembleur' },
    ...(BUILDINGS.chemplant?.unlocked ? [{ id: 'chemplant', label: 'Chimique' }] : []),
    { id: 'hand', label: 'Manuel [F]' }
  ];
  root.querySelector('#codex-filters').innerHTML = filters.map(f =>
    `<button type="button" class="cat-btn ${CodexState.filter === f.id ? 'active' : ''}" data-codex-filter="${f.id}">${f.label}</button>`
  ).join('');

  root.querySelector('#codex-stats-bar').innerHTML =
    `<span>${unlockedIds.length} ressources découvertes · ${unlockedRecipes.length} recettes débloquées</span>
     <span>${filteredIds.length} affichée${filteredIds.length > 1 ? 's' : ''}</span>`;

  const gridEl = root.querySelector('#codex-grid');
  if (!filteredIds.length) {
    gridEl.innerHTML = `<div class="codex-empty">Aucune ressource débloquée ne correspond à ce filtre.</div>`;
  } else {
    gridEl.innerHTML = filteredIds.map(id => {
      const it = ITEMS[id];
      const stock = hub?.inv?.[id] || 0;
      const selected = id === CodexState.selectedItemId;
      return `<button type="button" class="codex-card ${selected ? 'selected' : ''}" data-codex-item="${id}" data-item-tip="${id}">
        <span class="codex-card-left">
          ${renderItemIcon(id, 18)}
          <span class="codex-card-name">${escapeHtml(it.name)}</span>
        </span>
        <span class="codex-card-stock">${stock > 0 ? stock : '—'}</span>
      </button>`;
    }).join('');
  }

  // Detail pane for selected unlocked item
  const selId = CodexState.selectedItemId;
  const it = ITEMS[selId];
  const detailEl = root.querySelector('#codex-detail-pane');
  if (!it) {
    detailEl.innerHTML = '';
    return;
  }

  const stock = hub?.inv?.[selId] || 0;
  const prodRecs = getRecipesProducing(selId);
  const usedInRecs = getRecipesUsing(selId);
  const usedInBlds = getBuildingsUsing(selId);
  const isLiq = isLiquidResource(selId);
  const unlockedMiners = Object.values(BUILDINGS)
    .filter(b => b.unlocked && (isLiq ? isPumpType(b.id) : isMinerType(b.id)))
    .sort((a, b) => (a.tier || 0) - (b.tier || 0));

  const hasCalc = !it.raw && prodRecs.length > 0;
  if (!hasCalc && CodexState.detailTab === 'calc') CodexState.detailTab = 'info';

  let html = `
    <div class="codex-detail-head">
      <div style="display:flex;align-items:center;gap:12px;" data-item-tip="${selId}">
        ${renderItemIcon(selId, 34, 'codex-big-ico')}
        <div>
          <h3 style="margin:0;font-size:18px;color:var(--text-0);">${escapeHtml(it.name)}</h3>
          <div style="font-size:12.5px;color:var(--text-1);margin-top:3px;">
            ${it.raw ? (isLiq ? 'Ressource liquide (pompage)' : 'Ressource brute (gisement)') : 'Composant fabriqué'} · Stock Hub : <b style="color:var(--ok)">${stock}</b>
          </div>
        </div>
      </div>
      ${CodexState.history.length ? `<button type="button" class="btn" data-codex-back="true">← Retour</button>` : ''}
    </div>
    ${hasCalc ? `<div class="codex-subtabs">
      <button type="button" class="codex-subtab ${CodexState.detailTab === 'info' ? 'active' : ''}" data-codex-tab="info">Recette & Usages</button>
      <button type="button" class="codex-subtab ${CodexState.detailTab === 'calc' ? 'active' : ''}" data-codex-tab="calc">Calculateur de chaîne</button>
    </div>` : ''}
  `;

  if (CodexState.detailTab === 'calc' && hasCalc) {
    const chainRows = computeProductionChain(selId, CodexState.calcTarget, CodexState.calcTier);
    const activePlanet = State.planets.get(State.activePlanetId);
    const theo = computeTheoreticalRates(activePlanet ? [activePlanet] : [], false);
    const ratePresets = [15, 30, 60, 120];
    const tableRows = chainRows.map(r => {
      const mName = r.machineId && BUILDINGS[r.machineId] ? BUILDINGS[r.machineId].name : '—';
      const haveMin = theo.prod.get(r.itemId) || 0;
      const needMin = Math.round(r.perMin * 10) / 10;
      const ok = haveMin >= needMin - 0.5;
      const deltaTxt = ok
        ? `<span style="color:var(--ok);font-weight:700;">${haveMin}/m ✓</span>`
        : `<span style="color:${haveMin > 0 ? 'var(--warn)' : 'var(--crit)'};font-weight:700;">${haveMin}/m (-${Math.ceil(needMin - haveMin)})</span>`;
      const indent = Math.min(3, r.depth) * 14;
      return `<tr>
        <td style="padding-left:${8 + indent}px;">
          <button type="button" class="codex-pill clickable" style="padding:3px 7px;" data-codex-item="${r.itemId}" data-item-tip="${r.itemId}">
            ${renderItemIcon(r.itemId, 15)} <span>${escapeHtml(ITEMS[r.itemId].name)}</span>
          </button>
        </td>
        <td style="font-family:var(--font-mono);font-weight:700;color:var(--text-0);">${formatNum(needMin)} /min</td>
        <td style="font-family:var(--font-mono);color:var(--accent);">${r.machineCount.toFixed(1)}× ${escapeHtml(mName)}</td>
        <td style="font-family:var(--font-mono);">${deltaTxt}</td>
      </tr>`;
    }).join('');

    html += `<div class="codex-rec-card">
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding-bottom:8px;border-bottom:1px solid var(--border);">
        <span style="font-size:12px;color:var(--text-1);">Objectif :</span>
        <input id="codex-calc-input" type="number" min="1" max="9999" value="${CodexState.calcTarget}" style="width:66px;padding:4px 7px;background:var(--bg-0);border:1px solid var(--border);border-radius:3px;color:var(--text-0);font-family:var(--font-mono);font-size:12px;">
        <span style="font-size:11.5px;color:var(--text-2);">/min</span>
        ${ratePresets.map(v => `<button type="button" class="btn ${CodexState.calcTarget === v ? 'active' : ''}" style="padding:3px 8px;font-size:11px;" data-calc-rate="${v}">${v}</button>`).join('')}
        <span style="margin-left:auto;display:flex;gap:4px;">
          ${[1, 2, 3].map(t => `<button type="button" class="btn ${CodexState.calcTier === t ? 'active' : ''}" style="padding:3px 8px;font-size:11px;" data-calc-tier="${t}">MK${t}</button>`).join('')}
        </span>
      </div>
      <table class="codex-calc-table">
        <thead><tr><th>Ressource</th><th>Besoin</th><th>Machines</th><th>Base actuelle</th></tr></thead>
        <tbody>${tableRows}</tbody>
      </table>
    </div>`;
    detailEl.innerHTML = html;
    return;
  }

  // Section 1: How to obtain / craft
  html += `<div class="codex-section">
    <div class="section-lbl">Fabrication / Extraction</div>`;
  if (it.raw) {
    const minerRows = unlockedMiners.map(m =>
      `<div class="codex-speed-row">
        <span>${escapeHtml(m.name)}</span>
        <span style="color:var(--ok)">${formatRate(getMinerRate(m.id, 1.0))}</span>
      </div>`
    ).join('');
    html += `<div class="codex-rec-card">
      <div class="codex-rec-head">
        <span class="codex-rec-title">${isLiq ? 'Pompage sur bassin' : 'Extraction sur gisement'}</span>
        <span class="codex-machine-tag raw">${isLiq ? 'Pompe / Clic manuel' : 'Foreuse / Clic manuel'}</span>
      </div>
      <div style="font-size:12.5px;color:var(--text-1);">${isLiq
        ? `Placez une <b>Pompe</b> (cat. 2) sur un bassin de <b>${escapeHtml(it.name)}</b> (ou cliquez directement dessus).`
        : `Placez une <b>Foreuse</b> sur un gisement de <b>${escapeHtml(it.name)}</b> (ou cliquez directement dessus).`}</div>
      <div class="codex-speeds">${minerRows}</div>
    </div>`;
  }
  if (prodRecs.length) {
    html += prodRecs.map(r => renderRecipeCard(r, selId)).join('');
  } else if (!it.raw) {
    html += `<div class="codex-empty">Aucune recette débloquée pour cet élément.</div>`;
  }
  html += `</div>`;

  // Special fuel note for Coal, Coke & Biofuel
  if ((selId === 'c' || selId === 'coke' || selId === 'biofuel') && BUILDINGS.coalgen?.unlocked) {
    const burn = selId === 'coke' ? 16.5 : selId === 'biofuel' ? 12.0 : 6.5;
    html += `<div class="codex-section">
      <div class="section-lbl">Utilisation énergétique</div>
      <div class="codex-rec-card">
        <div class="codex-rec-head">
          <span class="codex-rec-title">Carburant — Centrale à Charbon</span>
          <span class="codex-machine-tag furnace">${(BUILDINGS.coalgen.genMW * State.powerGenMult).toFixed(1)} MW</span>
        </div>
        <div style="font-size:12.5px;color:var(--text-1);">
          1× <b>${escapeHtml(it.name)}</b> alimente une Centrale à Charbon pendant <b>${burn} s</b> (${formatRate(1 / burn)}).
        </div>
      </div>
    </div>`;
  }

  // Section 2: Compact 1-line list of recipes using this item
  html += `<div class="codex-section">
    <div class="section-lbl">Sert à fabriquer (${usedInRecs.length})</div>`;
  if (usedInRecs.length) {
    html += `<div class="codex-use-list">${usedInRecs.map(r => {
      const outId = Object.keys(r.out)[0];
      const outIt = ITEMS[outId] || { name: r.name, sym: outId };
      const inStr = Object.entries(r.in).map(([k, q]) => `${q} ${ITEMS[k]?.sym || k}`).join(' + ');
      const outStr = Object.entries(r.out).map(([k, q]) => `${q} ${ITEMS[k]?.sym || k}`).join(' + ');
      const mLabel = r.machine === 'furnace' ? 'Fonderie' : r.machine === 'chemplant' ? 'Chimique' : 'Assembleur';
      return `<button type="button" class="codex-use-row" data-codex-item="${outId}" data-item-tip="${outId}">
        <span style="display:flex;align-items:center;gap:8px;">
          ${renderItemIcon(outId, 18)}
          <b>${escapeHtml(outIt.name)}</b>
        </span>
        <span class="codex-use-formula">${escapeHtml(inStr)} → ${escapeHtml(outStr)}</span>
        <span class="codex-machine-tag ${r.machine}">${mLabel}</span>
      </button>`;
    }).join('')}</div>`;
  } else {
    html += `<div class="codex-empty">Aucune recette débloquée n'utilise encore ${escapeHtml(it.name)}.</div>`;
  }
  html += `</div>`;

  // Section 3: Compact wrap chips of buildings using this item
  if (usedInBlds.length) {
    html += `<div class="codex-section">
      <div class="section-lbl">Utilisé pour construire (${usedInBlds.length})</div>
      <div class="codex-bld-grid">
        ${usedInBlds.map(b => `<span class="codex-bld-chip">${escapeHtml(b.name)} <b>${b.cost[selId]}</b></span>`).join('')}
      </div>
    </div>`;
  }

  detailEl.innerHTML = html;
}
