import { ITEMS } from '../data/items.js?v=121';
import { State } from '../core/state.js?v=121';
import { getActivePlanet } from '../core/planets.js?v=121';
import {
  collectStockSummary, getUnlockedItemIds, getItemStockCategory, togglePinnedItem
} from '../sim/stockSummary.js?v=121';
import { SFX } from '../audio/sfx.js?v=121';
import { morphInnerHtml } from './domMorph.js?v=121';
import { renderItemIcon, renderItemBadge } from './itemIcon.js?v=121';

const StockUI = {
  scope: 'planet', // 'planet' | 'global'
  cat: 'all',      // 'all' | 'raw' | 'metal' | 'comp' | 'adv'
  search: '',
  showZero: false,
  selectedItemId: null
};

let callbacks = {
  onJumpLocation: null,
  onOpenCodex: null,
  onRefreshHud: null,
  onToast: null
};

function fmtQty(n) {
  if (n >= 100000) return `${(n / 1000).toFixed(0)}k`;
  if (n >= 10000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

function fmtNet(net) {
  if (!net) return '';
  const sign = net > 0 ? '+' : '';
  const cls = net > 0 ? 'pos' : 'neg';
  return `<span class="stock-net ${cls}">${sign}${net}/m</span>`;
}

export function isStockPanelOpen() {
  const el = document.getElementById('stock-panel');
  return Boolean(el && el.classList.contains('open'));
}

export function openStockPanel(focusItemId = null) {
  const el = document.getElementById('stock-panel');
  if (!el) return;
  if (focusItemId && ITEMS[focusItemId]) StockUI.selectedItemId = focusItemId;
  el.classList.add('open');
  renderStockPanel();
}

export function closeStockPanel() {
  const el = document.getElementById('stock-panel');
  if (!el) return;
  el.classList.remove('open');
}

export function toggleStockPanel(focusItemId = null) {
  if (isStockPanelOpen() && !focusItemId) {
    closeStockPanel();
    return false;
  }
  openStockPanel(focusItemId);
  return true;
}

export function renderStockPanel() {
  const panel = document.getElementById('stock-panel');
  if (!panel || !panel.classList.contains('open')) return;

  const activePlanet = getActivePlanet();
  const multiPlanet = State.planets.size > 1;
  if (!multiPlanet && StockUI.scope === 'global') StockUI.scope = 'planet';

  const btnPlanet = document.getElementById('stock-scope-planet');
  const btnGlobal = document.getElementById('stock-scope-global');
  if (btnPlanet) {
    btnPlanet.textContent = activePlanet ? activePlanet.name : 'Planète';
    btnPlanet.classList.toggle('active', StockUI.scope === 'planet');
  }
  if (btnGlobal) {
    btnGlobal.style.display = multiPlanet ? '' : 'none';
    btnGlobal.classList.toggle('active', StockUI.scope === 'global');
  }

  const summary = collectStockSummary(StockUI.scope);
  const pinnedSet = new Set(State.pinnedItems || []);

  // Build display list (optionally include unlocked items at 0)
  let rows = [...summary.rows];
  if (StockUI.showZero) {
    const unlocked = getUnlockedItemIds();
    for (const id of unlocked) {
      if (!summary.byId.has(id) && ITEMS[id]) {
        rows.push({
          id,
          item: ITEMS[id],
          cat: getItemStockCategory(id),
          total: 0,
          hubQty: 0,
          siloQty: 0,
          orbitalQty: 0,
          siloCount: 0,
          prodPerMin: 0,
          consPerMin: 0,
          netPerMin: 0,
          locations: []
        });
      }
    }
  }

  if (StockUI.cat !== 'all') {
    rows = rows.filter(r => r.cat === StockUI.cat);
  }
  const q = StockUI.search.trim().toLowerCase();
  if (q) {
    rows = rows.filter(r =>
      r.item.name.toLowerCase().includes(q) || r.item.sym.toLowerCase().includes(q)
    );
  }

  const metaEl = document.getElementById('stock-meta');
  if (metaEl) {
    morphInnerHtml(metaEl, `
      <span>Total : <b>${fmtQty(summary.totalUnits)}</b></span>
      <span>Hub : <b>${fmtQty(summary.totalHubUnits)}</b></span>
      <span>Silos (${summary.siloTotalCount}) : <b>${fmtQty(summary.totalSiloUnits)}</b></span>
      <span style="color:${State.siloSync ? 'var(--ok)' : 'var(--text-2)'};" title="${State.siloSync ? 'Amélioration Synchro Silos active : tes Silos comptent pour les jalons et recherches.' : 'Par défaut, seuls les Hubs comptent pour les jalons. Débloque Synchro Silos dans Améliorations [T] (Chantier & Silos Niv. 3).'}">Jalons : <b>${State.siloSync ? 'Hub + Silos ✓' : 'Hub seul'}</b></span>
    `);
  }

  const gridEl = document.getElementById('stock-grid');
  if (gridEl) {
    if (!rows.length) {
      morphInnerHtml(gridEl, `<div class="stock-empty">Aucune ressource trouvée${q ? ` pour « ${StockUI.search} »` : ' dans tes Hubs et Silos'}. Récolte du minerai ou active « Stocks à 0 ».</div>`);
    } else {
      morphInnerHtml(gridEl, rows.map(r => {
        const isPin = pinnedSet.has(r.id);
        const isSel = StockUI.selectedItemId === r.id;
        const splitHint = r.siloQty > 0
          ? `Hub ${r.hubQty} · Silos ${r.siloQty}`
          : (r.hubQty > 0 ? `Hub ${r.hubQty}` : (r.orbitalQty > 0 ? `Relais ${r.orbitalQty}` : 'Vide'));
        return `<div class="stock-cell ${isSel ? 'selected' : ''} ${isPin ? 'pinned' : ''} ${r.total === 0 ? 'zero' : ''}" data-stock-item="${r.id}" data-item-tip="${r.id}">
          <div class="stock-cell-top">
            ${renderItemBadge(r.id, { size: 16 })}
            <button type="button" class="stock-pin-btn ${isPin ? 'active' : ''}" data-pin-item="${r.id}" title="${isPin ? 'Désépingler du HUD' : 'Épingler dans le HUD (haut gauche)'}">${isPin ? '★' : '☆'}</button>
          </div>
          <div class="stock-cell-name">${r.item.name}</div>
          <div class="stock-cell-foot">
            <span class="stock-cell-qty">${fmtQty(r.total)}</span>
            ${fmtNet(r.netPerMin)}
          </div>
          <div class="stock-cell-sub">${splitHint}</div>
        </div>`;
      }).join(''));
    }
  }

  // Detail bar for selected item
  const detailEl = document.getElementById('stock-detail');
  if (detailEl) {
    const sel = StockUI.selectedItemId
      ? (summary.byId.get(StockUI.selectedItemId) || (ITEMS[StockUI.selectedItemId] ? {
          id: StockUI.selectedItemId,
          item: ITEMS[StockUI.selectedItemId],
          total: 0, hubQty: 0, siloQty: 0, orbitalQty: 0, siloCount: 0,
          prodPerMin: 0, consPerMin: 0, netPerMin: 0, locations: []
        } : null))
      : null;

    if (!sel) {
      morphInnerHtml(detailEl, `<div class="stock-detail-hint">Clique sur une ressource pour voir sa répartition exacte (Hub & Silos) et centrer la caméra dessus. Clique sur <b>☆</b> pour l'épingler en permanence en haut à gauche.</div>`);
    } else {
      const isPin = pinnedSet.has(sel.id);
      const locBtns = sel.locations.slice(0, 5).map(loc => `
        <button type="button" class="btn stock-loc-btn"
          data-loc-planet="${loc.planetId}" data-loc-x="${loc.x}" data-loc-y="${loc.y}" data-loc-ent="${loc.entityId}"
          title="Centrer la caméra sur ${loc.label} (${loc.planetName})">
          ${multiPlanet && StockUI.scope === 'global' ? `${loc.planetName} · ` : ''}${loc.label} : <b>${loc.qty}</b> →
        </button>
      `).join('');

      morphInnerHtml(detailEl, `
        <div class="stock-detail-head">
          <div class="stock-detail-title" data-item-tip="${sel.id}">
            ${renderItemIcon(sel.id, 22)}
            <b>${sel.item.name}</b>
            <span class="stock-detail-tot">Total : ${sel.total}</span>
            ${sel.prodPerMin || sel.consPerMin ? `<span class="stock-detail-flow">+${sel.prodPerMin}/m · -${sel.consPerMin}/m</span>` : ''}
          </div>
          <div class="stock-detail-acts">
            <button type="button" class="btn ${isPin ? 'active' : ''}" data-pin-item="${sel.id}">${isPin ? '★ Épinglée' : '☆ Épingler'}</button>
            <button type="button" class="btn" data-codex-item="${sel.id}">Codex [G]</button>
          </div>
        </div>
        <div class="stock-detail-locs">
          ${locBtns || '<span style="color:var(--text-2);font-size:11.5px;">Aucun stock actuellement dans tes Hubs ou Silos.</span>'}
        </div>
      `);
    }
  }
}

export function initStockPanel(opts = {}) {
  callbacks = { ...callbacks, ...opts };

  const panel = document.getElementById('stock-panel');
  if (!panel) return;

  document.getElementById('stock-close')?.addEventListener('click', () => {
    closeStockPanel();
    if (callbacks.onRefreshHud) callbacks.onRefreshHud();
  });

  document.getElementById('stock-scope-planet')?.addEventListener('click', () => {
    StockUI.scope = 'planet';
    renderStockPanel();
  });
  document.getElementById('stock-scope-global')?.addEventListener('click', () => {
    StockUI.scope = 'global';
    renderStockPanel();
  });

  document.getElementById('stock-cats')?.addEventListener('click', ev => {
    const btn = ev.target.closest('[data-stock-cat]');
    if (!btn) return;
    StockUI.cat = btn.dataset.stockCat;
    document.querySelectorAll('#stock-cats [data-stock-cat]').forEach(b =>
      b.classList.toggle('active', b.dataset.stockCat === StockUI.cat)
    );
    renderStockPanel();
  });

  document.getElementById('stock-search')?.addEventListener('input', ev => {
    StockUI.search = ev.target.value || '';
    renderStockPanel();
  });

  const zeroBtn = document.getElementById('stock-show-zero');
  if (zeroBtn) {
    zeroBtn.addEventListener('click', () => {
      StockUI.showZero = !StockUI.showZero;
      zeroBtn.classList.toggle('active', StockUI.showZero);
      renderStockPanel();
    });
  }

  panel.addEventListener('click', ev => {
    const pinBtn = ev.target.closest('[data-pin-item]');
    if (pinBtn) {
      ev.stopPropagation();
      const id = pinBtn.dataset.pinItem;
      const pinned = togglePinnedItem(id);
      SFX.play('click');
      renderStockPanel();
      if (callbacks.onRefreshHud) callbacks.onRefreshHud();
      if (callbacks.onToast && ITEMS[id]) {
        callbacks.onToast(pinned ? `${ITEMS[id].name} épinglée en haut à gauche.` : `${ITEMS[id].name} désépinglée.`);
      }
      return;
    }

    const codexBtn = ev.target.closest('[data-codex-item]');
    if (codexBtn) {
      ev.stopPropagation();
      if (callbacks.onOpenCodex) callbacks.onOpenCodex(codexBtn.dataset.codexItem);
      return;
    }

    const locBtn = ev.target.closest('[data-loc-planet]');
    if (locBtn) {
      ev.stopPropagation();
      if (callbacks.onJumpLocation) {
        callbacks.onJumpLocation({
          planetId: locBtn.dataset.locPlanet,
          x: Number(locBtn.dataset.locX),
          y: Number(locBtn.dataset.locY),
          entityId: locBtn.dataset.locEnt ? Number(locBtn.dataset.locEnt) : null
        });
      }
      return;
    }

    const cell = ev.target.closest('[data-stock-item]');
    if (cell) {
      StockUI.selectedItemId = cell.dataset.stockItem;
      renderStockPanel();
    }
  });
}
