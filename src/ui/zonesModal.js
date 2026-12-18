import { State } from '../core/state.js?v=119';
import {
  ZONE_PALETTE, ensureZones, getZoneById,
  createZone, deleteZone, renameZone, recolorZone, getZoneCentroid
} from '../sim/zones.js?v=119';
import { SFX } from '../audio/sfx.js?v=119';
import { morphInnerHtml } from './domMorph.js?v=119';

let callbacks = {
  onJump: null,
  onSyncButtons: null,
  onToast: null
};

export function isZonesPanelOpen() {
  return Boolean(document.getElementById('zones-panel')?.classList.contains('open'));
}

export function openZonesPanel() {
  const el = document.getElementById('zones-panel');
  if (!el) return;
  State.zonesOverlay = true;
  el.classList.add('open');
  renderZonesPanel();
  if (callbacks.onSyncButtons) callbacks.onSyncButtons();
}

export function closeZonesPanel() {
  const el = document.getElementById('zones-panel');
  if (el) el.classList.remove('open');
  State.zonePaintMode = null;
  State.zoneRectStart = null;
  if (callbacks.onSyncButtons) callbacks.onSyncButtons();
}

export function toggleZonesPanel() {
  if (isZonesPanelOpen()) closeZonesPanel();
  else openZonesPanel();
}

function escapeAttr(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

export function renderZonesPanel() {
  const body = document.getElementById('zones-body');
  if (!body) return;
  const zones = ensureZones();
  if (State.activeZoneId && !getZoneById(State.activeZoneId)) {
    State.activeZoneId = zones[0]?.id ?? null;
  }
  const activeZone = getZoneById(State.activeZoneId);
  const mode = State.zonePaintMode;

  const visBtn = document.getElementById('zones-vis-toggle');
  if (visBtn) {
    visBtn.classList.toggle('active', Boolean(State.zonesOverlay));
    visBtn.textContent = State.zonesOverlay ? 'Calque : ON [O]' : 'Calque : OFF [O]';
  }

  let html = `<div class="zones-toolbar">
    <button type="button" class="btn ok" style="flex:1;justify-content:center;font-size:11.5px;" data-zact="create">+ Nouvelle zone</button>
    ${mode ? `<button type="button" class="btn warn" style="font-size:11.5px;" data-zact="stop">Arrêter dessin</button>` : ''}
  </div>`;

  if (activeZone) {
    html += `<div class="zones-tools-card">
      <div class="zones-tools-head">
        <span style="display:inline-flex;align-items:center;gap:6px;">
          <span class="zone-dot" style="background:${activeZone.color}"></span>
          <b>${escapeAttr(activeZone.name || 'Sans nom')}</b>
        </span>
        <span style="font-size:10.5px;color:${mode ? 'var(--ok)' : 'var(--text-2)'};font-weight:${mode ? '700' : '400'};">${mode ? 'Dessin actif · glisse' : 'Choisis un outil'}</span>
      </div>
      <div class="zones-mode-row">
        <button type="button" class="btn ${mode === 'rect' ? 'active' : ''}" data-zact="mode" data-mode="rect" title="Cliquer-glisser un rectangle sur le sol">Rectangle</button>
        <button type="button" class="btn ${mode === 'brush' ? 'active' : ''}" data-zact="mode" data-mode="brush" title="Peindre case par case en glissant">Pinceau</button>
        <button type="button" class="btn ${mode === 'erase' ? 'active' : ''}" data-zact="mode" data-mode="erase" title="Effacer des cases de cette zone">Gomme</button>
      </div>
    </div>`;
  }

  if (!zones.length) {
    html += `<div class="zones-empty">
      Aucune zone sur cette planète.<br/>
      Clique sur <b>+ Nouvelle zone</b> puis glisse sur le sol pour délimiter une section de ta base (ex. Fonderie, Pétrole, Énergie).
    </div>`;
  } else {
    html += `<div class="zones-list">${zones.map(z => {
      const isAct = z.id === State.activeZoneId;
      const swatches = ZONE_PALETTE.map(c =>
        `<button type="button" class="zone-swatch ${z.color === c ? 'active' : ''}" style="background:${c}" data-zact="color" data-zid="${z.id}" data-color="${c}" title="Couleur"></button>`
      ).join('');
      return `<div class="zone-card ${isAct ? 'active' : ''}" style="border-left-color:${z.color}">
        <div class="zone-card-top">
          <input type="text" class="zone-name-input" value="${escapeAttr(z.name)}" placeholder="Nom de la zone..." maxlength="36" data-zname-id="${z.id}" />
          <span class="zone-tiles-cnt">${z.tiles.size} c.</span>
        </div>
        <div class="zone-swatches">${swatches}</div>
        <div class="zone-card-actions">
          <button type="button" class="btn ${isAct && mode ? 'active' : ''}" style="flex:1;justify-content:center;font-size:11px;padding:3px 6px;" data-zact="draw" data-zid="${z.id}">Dessiner</button>
          <button type="button" class="btn" style="font-size:11px;padding:3px 7px;" ${z.tiles.size === 0 ? 'disabled' : ''} data-zact="focus" data-zid="${z.id}" title="Centrer la caméra sur cette zone">Centrer</button>
          <button type="button" class="btn crit" style="font-size:11px;padding:3px 7px;" data-zact="delete" data-zid="${z.id}" title="Supprimer cette zone">✕</button>
        </div>
      </div>`;
    }).join('')}</div>`;
  }

  morphInnerHtml(body, html);
}

export function initZonesPanel({ onJump, onSyncButtons, onToast } = {}) {
  callbacks = { onJump, onSyncButtons, onToast };

  const closeBtn = document.getElementById('zones-close');
  if (closeBtn) closeBtn.onclick = () => closeZonesPanel();

  const visBtn = document.getElementById('zones-vis-toggle');
  if (visBtn) {
    visBtn.onclick = () => {
      State.zonesOverlay = !State.zonesOverlay;
      if (!State.zonesOverlay) {
        State.zonePaintMode = null;
        State.zoneRectStart = null;
      }
      SFX.play('click');
      renderZonesPanel();
      if (callbacks.onSyncButtons) callbacks.onSyncButtons();
    };
  }

  const body = document.getElementById('zones-body');
  if (!body) return;

  body.addEventListener('click', e => {
    const btn = e.target.closest('[data-zact]');
    if (!btn || btn.disabled) return;
    const act = btn.dataset.zact;
    const zid = Number(btn.dataset.zid);

    if (act === 'create') {
      const z = createZone();
      State.zonePaintMode = 'rect';
      State.zoneRectStart = null;
      SFX.play('click');
      renderZonesPanel();
      if (callbacks.onSyncButtons) callbacks.onSyncButtons();
      if (callbacks.onToast) callbacks.onToast(`${z.name} créée — glisse sur le sol pour la dessiner (clic droit pour quitter).`);
      return;
    }
    if (act === 'stop') {
      State.zonePaintMode = null;
      State.zoneRectStart = null;
      SFX.play('click');
      renderZonesPanel();
      if (callbacks.onSyncButtons) callbacks.onSyncButtons();
      return;
    }
    if (act === 'mode') {
      const m = btn.dataset.mode;
      State.zonesOverlay = true;
      State.zonePaintMode = m;
      State.zoneRectStart = null;
      SFX.play('click');
      renderZonesPanel();
      if (callbacks.onSyncButtons) callbacks.onSyncButtons();
      return;
    }
    if (act === 'draw') {
      State.activeZoneId = zid;
      State.zonesOverlay = true;
      State.zonePaintMode = State.zonePaintMode || 'rect';
      State.zoneRectStart = null;
      SFX.play('click');
      renderZonesPanel();
      if (callbacks.onSyncButtons) callbacks.onSyncButtons();
      return;
    }
    if (act === 'color') {
      recolorZone(zid, btn.dataset.color);
      SFX.play('click');
      renderZonesPanel();
      return;
    }
    if (act === 'focus') {
      const z = getZoneById(zid);
      const c = getZoneCentroid(z);
      if (c && callbacks.onJump) callbacks.onJump({ x: c.x, y: c.y });
      return;
    }
    if (act === 'delete') {
      deleteZone(zid);
      SFX.play('cancel');
      renderZonesPanel();
      if (callbacks.onSyncButtons) callbacks.onSyncButtons();
      return;
    }
  });

  body.addEventListener('input', e => {
    const inp = e.target.closest('[data-zname-id]');
    if (!inp) return;
    renameZone(Number(inp.dataset.znameId), inp.value);
  });
}
