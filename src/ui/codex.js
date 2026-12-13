import { ITEMS, isLiquidResource } from '../data/items.js?v=64';
import { BUILDINGS, isFurnaceType, isAssemblerType, isChemPlantType, isMinerType, isPumpType } from '../data/buildings.js?v=64';
import { RECIPES } from '../data/recipes.js?v=64';
import { State } from '../core/state.js?v=64';
import { Sim } from '../sim/simulation.js?v=64';
import { getCrafterRates, getMinerRate, formatRate, formatNum } from '../sim/metrics.js?v=64';
import { renderItemIcon, renderItemBadge } from './itemIcon.js?v=64';

const CodexState = {
  filter: 'all', // 'all' | 'craft' | 'raw' | 'furnace' | 'assembler' | 'hand'
  query: '',
  selectedItemId: 'fe_p',
  history: []
};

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
      const prods = getRecipesProducing(id);
      const srcTags = [];
      if (it.raw) srcTags.push('Gisement');
      if (prods.some(r => r.machine === 'furnace')) srcTags.push('Fonderie');
      if (prods.some(r => r.machine === 'assembler')) srcTags.push('Assembleur');
      if (prods.some(r => r.machine === 'chemplant')) srcTags.push('Usine Chimique');
      const selected = id === CodexState.selectedItemId;
      return `<button type="button" class="codex-card ${selected ? 'selected' : ''}" data-codex-item="${id}" data-item-tip="${id}">
        <div class="codex-card-top">
          ${renderItemBadge(id, { size: 16 })}
          <span class="codex-card-stock">Hub : ${stock}</span>
        </div>
        <div class="codex-card-name">${escapeHtml(it.name)}</div>
        <div class="codex-card-src">${srcTags.join(' · ') || 'Ressource'}</div>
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

  let html = `
    <div class="codex-detail-head">
      <div style="display:flex;align-items:center;gap:10px;" data-item-tip="${selId}">
        ${renderItemIcon(selId, 30, 'codex-big-ico')}
        <div>
          <h3 style="margin:0;font-size:17px;color:var(--text-0);">${escapeHtml(it.name)}</h3>
          <div style="font-size:12.5px;color:var(--text-1);margin-top:3px;">
            ${it.raw ? (isLiq ? 'Ressource liquide (pompage)' : 'Ressource brute (gisement)') : 'Composant fabriqué'} · Stock Hub : <b style="color:var(--ok)">${stock}</b>
          </div>
        </div>
      </div>
      ${CodexState.history.length ? `<button type="button" class="btn" data-codex-back="true">← Retour</button>` : ''}
    </div>
  `;

  // Section 1: How to obtain / craft
  html += `<div class="codex-section">
    <div class="section-lbl">Comment obtenir / fabriquer (${it.sym})</div>`;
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
        ? `Placez une <b>Pompe</b> (cat. 2) sur un bassin de <b>${escapeHtml(it.name)}</b> (ou cliquez directement sur la nappe pour récolter à la main).`
        : `Placez une <b>Foreuse</b> sur un gisement de <b>${escapeHtml(it.name)}</b> (ou cliquez directement sur le gisement pour récolter à la main).`}</div>
      <div class="codex-speeds">${minerRows}</div>
    </div>`;
  }
  if (prodRecs.length) {
    html += prodRecs.map(r => renderRecipeCard(r, selId)).join('');
  } else if (!it.raw) {
    html += `<div class="codex-empty">Aucune recette débloquée pour cet élément.</div>`;
  }
  html += `</div>`;

  // Special fuel note for Coal & Coke
  if ((selId === 'c' || selId === 'coke') && BUILDINGS.coalgen?.unlocked) {
    const burn = selId === 'coke' ? 16.5 : 6.5;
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

  // Section 2: Used in recipes
  html += `<div class="codex-section">
    <div class="section-lbl">Utilisé pour fabriquer (${usedInRecs.length} recette${usedInRecs.length > 1 ? 's' : ''} débloquée${usedInRecs.length > 1 ? 's' : ''})</div>`;
  if (usedInRecs.length) {
    html += usedInRecs.map(r => renderRecipeCard(r, selId)).join('');
  } else {
    html += `<div class="codex-empty">Aucune recette débloquée n'utilise encore ${escapeHtml(it.name)} comme ingrédient.</div>`;
  }
  html += `</div>`;

  // Section 3: Used to construct unlocked buildings
  if (usedInBlds.length) {
    html += `<div class="codex-section">
      <div class="section-lbl">Utilisé pour construire (${usedInBlds.length} bâtiment${usedInBlds.length > 1 ? 's' : ''})</div>
      <div class="codex-bld-grid">
        ${usedInBlds.map(b => `<div class="detail-row">
          <span>${escapeHtml(b.name)}</span>
          <b style="color:var(--text-0)">${b.cost[selId]} ${escapeHtml(it.sym)}</b>
        </div>`).join('')}
      </div>
    </div>`;
  }

  detailEl.innerHTML = html;
}
