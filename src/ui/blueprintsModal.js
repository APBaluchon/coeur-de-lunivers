import { BUILDINGS } from '../data/buildings.js?v=111';
import { State } from '../core/state.js?v=111';
import {
  loadSavedBlueprints, saveBlueprintToLibrary, deleteSavedBlueprint,
  equipSavedBlueprint, encodeBlueprintCode, decodeBlueprintCode
} from '../sim/blueprints.js?v=111';
import { toast, closeModals, setTool } from './hud.js?v=111';
import { SFX } from '../audio/sfx.js?v=111';

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function summarizeBp(bp) {
  const counts = {};
  for (const e of (bp?.entities || [])) {
    counts[e.type] = (counts[e.type] || 0) + 1;
  }
  const top = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([t, n]) => `${n}× ${BUILDINGS[t]?.name || t}`);
  const sCount = bp?.sorters?.length || 0;
  if (sCount > 0) top.push(`${sCount}× Sorter`);
  return top.join(' · ') || 'Vide';
}

async function copyText(text, okMsg) {
  try {
    await navigator.clipboard.writeText(text);
    toast(okMsg);
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    toast(okMsg);
  }
}

export function renderBlueprintsModal() {
  const body = document.getElementById('blueprints-body');
  if (!body) return;
  const list = loadSavedBlueprints();
  const activeBp = State.blueprint;

  const activeHtml = activeBp
    ? `
      <div class="bp-card bp-active-card">
        <div class="bp-card-head">
          <div>
            <div class="bp-card-title">Plan actif en mémoire</div>
            <div class="bp-card-meta">${activeBp.entities.length} bât., ${activeBp.sorters.length} sorters — ${escapeHtml(summarizeBp(activeBp))}</div>
          </div>
          <div class="bp-card-actions">
            <button type="button" class="btn ok" id="bp-equip-active">Poser [Ctrl+V]</button>
            <button type="button" class="btn" id="bp-copy-active">Copier code</button>
          </div>
        </div>
        <div class="bp-save-row">
          <input type="text" id="bp-save-name" class="stats-search" placeholder="Nom du plan (ex : Bloc 6 Fonderies)" maxlength="48" />
          <button type="button" class="btn active" id="bp-save-btn">Enregistrer</button>
        </div>
      </div>`
    : `
      <div class="bp-empty-hint">
        Sélectionne des bâtiments avec <b>Shift + Glisser</b> puis <b>Ctrl + C</b> pour copier un plan et l'enregistrer ici.
      </div>`;

  const listHtml = list.length
    ? list.map(item => `
        <div class="bp-row">
          <div class="bp-row-main">
            <div class="bp-row-name">${escapeHtml(item.name)}</div>
            <div class="bp-row-meta">${item.bp.entities.length} bât., ${item.bp.sorters.length} sorters · ${escapeHtml(summarizeBp(item.bp))}</div>
          </div>
          <div class="bp-row-actions">
            <button type="button" class="btn ok" data-bp-use="${item.id}">Poser</button>
            <button type="button" class="btn" data-bp-code="${item.id}" title="Copier le code partageable">Code</button>
            <button type="button" class="btn bad" data-bp-del="${item.id}" title="Supprimer">✕</button>
          </div>
        </div>`).join('')
    : '<div class="bp-empty-hint">Aucun plan enregistré dans ta bibliothèque pour le moment.</div>';

  body.innerHTML = `
    ${activeHtml}
    <div class="bp-section-title">Importer un plan partagé (code DYSONBP1:...)</div>
    <div class="bp-import-row">
      <input type="text" id="bp-import-input" class="stats-search" placeholder="Colle ici un code DYSONBP1:..." />
      <button type="button" class="btn active" id="bp-import-btn">Importer</button>
    </div>
    <div class="bp-section-title">Bibliothèque enregistrée (${list.length}) — conservée entre tes parties</div>
    <div class="bp-list">${listHtml}</div>
  `;

  body.querySelector('#bp-equip-active')?.addEventListener('click', () => {
    closeModals();
    setTool('blueprint');
    SFX.play('click');
    toast('Mode Blueprint actif — Clic gauche : coller · [R] : pivoter.');
  });

  body.querySelector('#bp-copy-active')?.addEventListener('click', () => {
    const name = body.querySelector('#bp-save-name')?.value?.trim() || 'Plan actif';
    copyText(encodeBlueprintCode(name, State.blueprint), 'Code du plan copié dans le presse-papiers !');
  });

  body.querySelector('#bp-save-btn')?.addEventListener('click', () => {
    const name = body.querySelector('#bp-save-name')?.value?.trim();
    const entry = saveBlueprintToLibrary(name, State.blueprint);
    if (entry) {
      SFX.play('click');
      toast(`Plan « ${entry.name} » enregistré !`);
      renderBlueprintsModal();
    }
  });

  body.querySelector('#bp-import-btn')?.addEventListener('click', () => {
    const raw = body.querySelector('#bp-import-input')?.value;
    const res = decodeBlueprintCode(raw);
    if (!res.ok) {
      SFX.play('error');
      toast(`Import impossible : ${res.error}`);
      return;
    }
    const entry = saveBlueprintToLibrary(res.name, res.bp);
    equipSavedBlueprint(entry.id);
    SFX.play('place');
    toast(`Plan « ${entry.name} » importé et équipé !`);
    renderBlueprintsModal();
  });

  body.querySelectorAll('[data-bp-use]').forEach(btn => {
    btn.onclick = () => {
      const entry = equipSavedBlueprint(btn.dataset.bpUse);
      if (!entry) return;
      closeModals();
      setTool('blueprint');
      SFX.play('click');
      toast(`Plan « ${entry.name} » équipé — Clic gauche : coller · [R] : pivoter.`);
    };
  });

  body.querySelectorAll('[data-bp-code]').forEach(btn => {
    btn.onclick = () => {
      const found = loadSavedBlueprints().find(x => x.id === btn.dataset.bpCode);
      if (!found) return;
      copyText(encodeBlueprintCode(found.name, found.bp), `Code de « ${found.name} » copié !`);
    };
  });

  body.querySelectorAll('[data-bp-del]').forEach(btn => {
    btn.onclick = () => {
      deleteSavedBlueprint(btn.dataset.bpDel);
      SFX.play('click');
      renderBlueprintsModal();
    };
  });
}

export function openBlueprintsModal() {
  const el = document.getElementById('modal-blueprints');
  if (!el) return;
  const open = el.classList.contains('open');
  closeModals();
  if (!open) {
    el.classList.add('open');
    renderBlueprintsModal();
  }
}
