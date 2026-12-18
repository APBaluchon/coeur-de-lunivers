import { ITEMS } from '../data/items.js?v=121';
import { BUILDINGS, isCrafterType, isBeltType } from '../data/buildings.js?v=121';
import { RECIPES } from '../data/recipes.js?v=121';
import { State } from '../core/state.js?v=121';
import { ensureZones, getZoneCentroid } from '../sim/zones.js?v=121';
import { ensurePlanetAnomalies, ANOMALY_DEFS } from '../sim/anomalies.js?v=121';
import { getEntityBottleneckStatus } from '../sim/diagnostics.js?v=121';
import { Cam } from '../render/camera.js?v=121';
import { closeModals, toast } from './hud.js?v=121';
import { renderInspector } from './inspector.js?v=121';
import { SFX } from '../audio/sfx.js?v=121';

function norm(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function collectOreClusters(query) {
  const visited = new Set();
  const clusters = [];
  for (const [k, o] of State.ores.entries()) {
    if (!o || o.amount <= 0) continue;
    const it = ITEMS[o.type];
    const hay = norm(`${it?.name || ''} ${it?.sym || ''} ${o.type} gisement minerai`);
    if (query && !hay.includes(query)) continue;
    if (visited.has(k)) continue;
    const [sx, sy] = k.split(',').map(Number);
    // Group nearby tiles within 10 tiles into one deposit cluster
    let sumX = 0;
    let sumY = 0;
    let total = 0;
    let count = 0;
    for (const [k2, o2] of State.ores.entries()) {
      if (visited.has(k2) || !o2 || o2.type !== o.type || o2.amount <= 0) continue;
      const [x2, y2] = k2.split(',').map(Number);
      if (Math.abs(x2 - sx) <= 10 && Math.abs(y2 - sy) <= 10) {
        visited.add(k2);
        sumX += x2;
        sumY += y2;
        total += o2.amount;
        count++;
      }
    }
    if (count > 0) {
      const cx = sumX / count + 0.5;
      const cy = sumY / count + 0.5;
      clusters.push({
        kind: 'ore',
        badge: 'GISEMENT',
        title: `${it?.name || o.type} (${it?.sym || o.type})`,
        meta: `${Math.round(total).toLocaleString('fr-FR')} unités · (${Math.round(cx)}, ${Math.round(cy)})`,
        x: cx,
        y: cy,
        dist: Math.hypot(cx - Cam.x, cy - Cam.y),
        entityId: null
      });
    }
  }
  clusters.sort((a, b) => a.dist - b.dist);
  return clusters.slice(0, 12);
}

function buildSearchResults(rawQuery) {
  const q = norm(rawQuery.trim());
  const results = [];

  // 0. Planetary Anomalies
  for (const a of ensurePlanetAnomalies()) {
    const def = ANOMALY_DEFS[a.kind];
    if (q && !norm(`anomalie ruine ${def?.name || ''} ${a.kind}`).includes(q)) continue;
    results.push({
      kind: 'zone',
      badge: a.activated ? 'ANOMALIE ✓' : 'ANOMALIE',
      badgeColor: a.activated ? '#f5c96b' : (def?.color || '#c47cff'),
      title: def?.name || a.kind,
      meta: `${a.activated ? 'Activée' : 'À explorer'} · (${a.x}, ${a.y})`,
      x: a.x + a.size / 2,
      y: a.y + a.size / 2,
      entityId: null
    });
  }

  // 1. Zones de base
  for (const z of ensureZones()) {
    if (!z.tiles || z.tiles.size === 0) continue;
    if (q && !norm(`${z.name} zone`).includes(q)) continue;
    const c = getZoneCentroid(z);
    if (!c) continue;
    results.push({
      kind: 'zone',
      badge: 'ZONE',
      badgeColor: z.color,
      title: z.name || 'Zone sans nom',
      meta: `${z.tiles.size} cases · (${Math.round(c.x)}, ${Math.round(c.y)})`,
      x: c.x,
      y: c.y,
      entityId: null
    });
  }

  // 2. Active recipes & buildings
  const entMatches = [];
  for (const e of State.entities.values()) {
    if (isBeltType(e.type) || e.type === 'bridge' || e.type === 'pylon') continue;
    const def = BUILDINGS[e.type];
    if (!def) continue;
    const rec = isCrafterType(e.type) && e.recipeId ? RECIPES[e.recipeId] : null;
    const outId = rec ? Object.keys(rec.out)[0] : null;
    const outItem = outId ? ITEMS[outId] : null;
    const hay = norm(`${def.name} ${e.type} ${rec?.name || ''} ${outItem?.name || ''} ${outItem?.sym || ''}`);
    if (q && !hay.includes(q)) continue;
    const st = getEntityBottleneckStatus(e);
    const cx = e.x + e.size / 2;
    const cy = e.y + e.size / 2;
    entMatches.push({
      kind: rec ? 'recipe' : 'building',
      badge: rec ? 'PRODUCTION' : 'BÂTIMENT',
      status: st?.status || null,
      statusLabel: st?.label || '',
      title: rec ? `${outItem?.name || rec.name} — ${def.name}` : def.name,
      meta: `(${e.x}, ${e.y})${st ? ` · ${st.label}` : ''}`,
      x: cx,
      y: cy,
      dist: Math.hypot(cx - Cam.x, cy - Cam.y),
      entityId: e.id
    });
  }
  entMatches.sort((a, b) => a.dist - b.dist);
  results.push(...entMatches.slice(0, 22));

  // 3. Ore deposits (when query is non-empty, or show nearest few if empty)
  if (q.length >= 1) {
    results.push(...collectOreClusters(q));
  }

  return results.slice(0, 32);
}

function jumpToResult(item) {
  if (!item) return;
  Cam.x = item.x;
  Cam.y = item.y;
  Cam.zoom = Math.max(Cam.zoom, 1.35);
  State.searchPing = {
    x: item.x,
    y: item.y,
    label: item.title,
    t0: performance.now()
  };
  if (item.entityId && State.entities.has(item.entityId)) {
    State.selectedId = item.entityId;
    State.selectedSorterId = null;
    State.selectedGhostId = null;
    State.selectedOre = null;
    renderInspector();
  }
  closeModals();
  SFX.play('click');
  toast(`Centré sur : ${item.title}`);
}

let lastResults = [];

export function renderQuickSearchResults() {
  const input = document.getElementById('quick-search-input');
  const listEl = document.getElementById('quick-search-list');
  if (!input || !listEl) return;
  lastResults = buildSearchResults(input.value || '');
  if (lastResults.length === 0) {
    listEl.innerHTML = '<div class="qs-empty">Aucun bâtiment, recette, zone ou gisement trouvé sur cette planète.</div>';
    return;
  }
  listEl.innerHTML = lastResults.map((r, idx) => `
    <button type="button" class="qs-row" data-qs-idx="${idx}">
      <span class="qs-badge qs-badge-${r.kind}" ${r.badgeColor ? `style="border-color:${r.badgeColor};color:${r.badgeColor}"` : ''}>${r.badge}</span>
      <span class="qs-title">${escapeHtml(r.title)}</span>
      <span class="qs-meta">${escapeHtml(r.meta)}</span>
    </button>
  `).join('');

  listEl.querySelectorAll('[data-qs-idx]').forEach(btn => {
    btn.onclick = () => jumpToResult(lastResults[Number(btn.dataset.qsIdx)]);
  });
}

export function initQuickSearchModal() {
  const input = document.getElementById('quick-search-input');
  if (!input) return;
  input.addEventListener('input', () => renderQuickSearchResults());
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && lastResults.length > 0) {
      e.preventDefault();
      jumpToResult(lastResults[0]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeModals();
    }
  });
}

export function openQuickSearchModal() {
  const el = document.getElementById('modal-search');
  if (!el) return;
  closeModals();
  el.classList.add('open');
  const input = document.getElementById('quick-search-input');
  if (input) {
    input.value = '';
    setTimeout(() => input.focus(), 10);
  }
  renderQuickSearchResults();
}
