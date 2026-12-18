import { ITEMS } from '../data/items.js?v=119';
import { BUILDINGS } from '../data/buildings.js?v=119';
import { State } from '../core/state.js?v=119';
import { Sim } from '../sim/simulation.js?v=119';
import { getSourceCandidateItems } from '../sim/sorters.js?v=119';
import { Cam } from '../render/camera.js?v=119';
import { SFX } from '../audio/sfx.js?v=119';
import { renderItemIcon } from './itemIcon.js?v=119';

let onPickerToast = null;
let onPickerTutorial = null;
let showAllOthers = false;

export function closeSorterPicker() {
  State.pendingSorter = null;
  showAllOthers = false;
  const el = document.getElementById('sorter-picker');
  if (el) el.classList.remove('open');
}

function commitPendingSorter(filterItemId) {
  const p = State.pendingSorter;
  if (!p) return;
  const placed = Sim.placeSorterGhost(p.type, p.fromX, p.fromY, p.toX, p.toY, filterItemId || null);
  closeSorterPicker();
  if (!placed) {
    SFX.play('error');
    if (onPickerToast) onPickerToast('Impossible de poser le Sorter ici.');
    return;
  }

  SFX.play('place');
  if (onPickerTutorial) onPickerTutorial('tut_drones');
  const def = BUILDINGS[p.type];
  const gx = (p.fromX + p.toX + 1) / 2;
  const gy = (p.fromY + p.toY + 1) / 2;
  if (def && !Sim.findNearestStorageWith(gx, gy, def.cost)) {
    const missing = Sim.getMissingCost(def.cost);
    if (missing.length && onPickerToast) {
      const msg = missing.map(m => `${ITEMS[m.id].sym} (${m.have}/${m.need})`).join(', ');
      onPickerToast(`Chantier en attente — manque en stock : ${msg}`);
      return;
    }
  }
  if (onPickerToast) {
    if (filterItemId && ITEMS[filterItemId]) {
      onPickerToast(`${def.name} posé — sortie : ${ITEMS[filterItemId].name} (${ITEMS[filterItemId].sym}).`);
    } else {
      onPickerToast(`${def.name} posé (toutes ressources).`);
    }
  }
}

export function renderSorterPicker() {
  const el = document.getElementById('sorter-picker');
  const p = State.pendingSorter;
  if (!el || !p) {
    if (el) el.classList.remove('open');
    return;
  }

  const { srcName, dstName, candidates, fallbackItems } = getSourceCandidateItems(p.fromX, p.fromY, p.toX, p.toY);
  const mid = Cam.w2s((p.fromX + p.toX + 1) / 2, (p.fromY + p.toY + 1) / 2);
  const popW = 285;
  const popH = 260;
  const left = Math.max(12, Math.min((window.innerWidth || 1200) - popW - 12, mid.x + 18));
  const top = Math.max(60, Math.min((window.innerHeight || 800) - popH - 12, mid.y - 40));
  el.style.left = `${Math.round(left)}px`;
  el.style.top = `${Math.round(top)}px`;

  const candHtml = candidates.length
    ? candidates.map(c => {
        const it = ITEMS[c.id];
        const qtyTxt = c.qty > 0 ? `<span class="sp-qty">${c.qty}</span>` : '';
        return `<button type="button" class="sp-item ${c.recommended ? 'rec' : ''}" data-sp-item="${c.id}" data-item-tip="${c.id}">
          ${renderItemIcon(c.id, 18)}
          <span class="sp-name">${it.name}</span>
          ${qtyTxt}
        </button>`;
      }).join('')
    : `<div class="sp-empty">Aucune ressource détectée dans <b>${srcName}</b> pour l'instant.</div>`;

  const showFallback = candidates.length === 0 || showAllOthers;
  const fallbackHtml = showFallback && fallbackItems.length
    ? `<div class="sp-sub-lbl">${candidates.length ? 'Autres ressources débloquées' : 'Choisir une ressource à filtrer'}</div>
       <div class="filter-grid">${fallbackItems.map(f => {
         const it = ITEMS[f.id];
         return `<button type="button" class="filter-chip ${f.recommended ? 'sp-rec-chip' : ''}" data-sp-item="${f.id}" data-item-tip="${f.id}">
           ${renderItemIcon(f.id, 16)}
           <span class="filter-chip-name">${it.name}</span>
         </button>`;
       }).join('')}</div>`
    : '';

  el.innerHTML = `
    <div class="sp-head">
      <div>
        <div class="sp-title">Ressource à sortir</div>
        <div class="sp-route">${srcName} → ${dstName}</div>
      </div>
      <button type="button" class="btn" data-sp-cancel style="padding:2px 7px;">✕</button>
    </div>
    <div class="sp-body">
      <div class="sp-sub-lbl">Disponible dans ${srcName}</div>
      <div class="sp-list">${candHtml}</div>
      ${fallbackHtml}
    </div>
    <div class="sp-foot">
      <button type="button" class="btn" data-sp-item="" style="flex:1;justify-content:center;">Tout (sans filtre)</button>
      ${candidates.length > 0 && fallbackItems.length > 0
        ? `<button type="button" class="btn" data-sp-more>${showAllOthers ? 'Masquer' : '+ Autres'}</button>`
        : ''}
    </div>
  `;
  el.classList.add('open');
}

export function openSorterPicker(pending) {
  State.pendingSorter = pending;
  showAllOthers = false;
  SFX.play('click');
  renderSorterPicker();
}

export function initSorterPicker({ onToast, onTutorial }) {
  onPickerToast = onToast;
  onPickerTutorial = onTutorial;
  const el = document.getElementById('sorter-picker');
  if (!el) return;
  el.addEventListener('click', e => {
    e.stopPropagation();
    if (e.target.closest('[data-sp-cancel]')) {
      closeSorterPicker();
      SFX.play('cancel');
      return;
    }
    if (e.target.closest('[data-sp-more]')) {
      showAllOthers = !showAllOthers;
      renderSorterPicker();
      return;
    }
    const itemBtn = e.target.closest('[data-sp-item]');
    if (itemBtn) {
      commitPendingSorter(itemBtn.dataset.spItem || null);
    }
  });
}
