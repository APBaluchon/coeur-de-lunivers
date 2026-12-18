import { ITEMS, isLiquidResource } from '../data/items.js?v=116';
import { RECIPES } from '../data/recipes.js?v=116';
import { BUILDINGS, getFamily } from '../data/buildings.js?v=116';
import { State } from '../core/state.js?v=116';
import { renderItemIcon } from './itemIcon.js?v=116';

const MACHINE_NAMES = {
  furnace: 'Fonderie',
  assembler: 'Assembleur',
  chemplant: 'Usine Chimique'
};

function getActivePlanetItemStock(itemId) {
  let hub = 0;
  let silos = 0;
  for (const e of State.entities.values()) {
    const fam = getFamily(e.type);
    if (fam === 'hub') {
      hub += e.inv?.[itemId] || 0;
    } else if (fam === 'silo' || fam === 'orbital_hub') {
      silos += e.inv?.[itemId] || 0;
      if (e.fuelInv) silos += e.fuelInv[itemId] || 0;
    }
  }
  return { hub, silos, total: hub + silos };
}

function getUnlockedBuildingUses(itemId) {
  const seen = new Set();
  const names = [];
  for (const b of Object.values(BUILDINGS)) {
    if (!b.unlocked || !b.cost || !b.cost[itemId]) continue;
    const fam = getFamily(b.id);
    if (seen.has(fam)) continue;
    seen.add(fam);
    names.push(b.name.replace(/ MK\d+$/, ''));
  }
  return names;
}

export function buildItemTooltipHtml(itemId) {
  const it = ITEMS[itemId];
  if (!it) return '';

  const { hub, silos, total } = getActivePlanetItemStock(itemId);

  const catLabel = it.raw
    ? (isLiquidResource(itemId) ? 'Liquide brut' : 'Minerai brut')
    : 'Composant transformé';

  // Provenance
  let sourceHtml = '';
  if (it.raw) {
    const extractor = isLiquidResource(itemId) ? 'Pompe sur gisement' : 'Foreuse sur gisement';
    sourceHtml = `<div class="itip-row"><span class="itip-lbl">Source</span><span class="itip-val">${extractor}</span></div>`;
  } else {
    const prodRecipes = Object.values(RECIPES).filter(r => r.unlocked && r.out && r.out[itemId]);
    if (prodRecipes.length > 0) {
      const lines = prodRecipes.slice(0, 2).map(r => {
        const mName = MACHINE_NAMES[r.machine] || r.machine;
        const ins = Object.entries(r.in).map(([k, v]) => `${v} ${ITEMS[k]?.sym || k}`).join(' + ');
        const outs = Object.entries(r.out).map(([k, v]) => `${v} ${ITEMS[k]?.sym || k}`).join(' + ');
        return `<div class="itip-recipe"><span class="itip-mach">${mName}</span> · ${ins} → <b>${outs}</b></div>`;
      }).join('');
      sourceHtml = `<div class="itip-block"><div class="itip-lbl">Fabrication</div>${lines}</div>`;
    }
  }

  // Unlocked uses (spoiler-free)
  const usedInRecipes = Object.values(RECIPES)
    .filter(r => r.unlocked && r.in && r.in[itemId])
    .map(r => {
      const outK = Object.keys(r.out)[0];
      return ITEMS[outK]?.name || r.name;
    });
  const uniqueRecipeUses = [...new Set(usedInRecipes)];
  const bldgUses = getUnlockedBuildingUses(itemId);

  let usesHtml = '';
  if (uniqueRecipeUses.length > 0) {
    const shown = uniqueRecipeUses.slice(0, 4).join(', ');
    const more = uniqueRecipeUses.length > 4 ? ` (+${uniqueRecipeUses.length - 4})` : '';
    usesHtml += `<div class="itip-block"><div class="itip-lbl">Sert à fabriquer</div><div class="itip-val">${shown}${more}</div></div>`;
  }
  if (bldgUses.length > 0) {
    const shown = bldgUses.slice(0, 4).join(', ');
    const more = bldgUses.length > 4 ? ` (+${bldgUses.length - 4})` : '';
    usesHtml += `<div class="itip-block"><div class="itip-lbl">Constructions</div><div class="itip-val muted">${shown}${more}</div></div>`;
  }

  const stockBreakdown = silos > 0
    ? `Hub ${hub} · Silos ${silos}`
    : `Hub ${hub}`;

  return `
    <div class="itip-head">
      ${renderItemIcon(itemId, 26)}
      <div class="itip-title-wrap">
        <div class="itip-name">${it.name}</div>
        <div class="itip-sub">${catLabel} · <span class="itip-code">${it.sym}</span></div>
      </div>
    </div>
    <div class="itip-stock">
      <span>Stock planète</span>
      <b>${total}</b>
      <span class="itip-sub-stock">(${stockBreakdown})</span>
    </div>
    ${sourceHtml}
    ${usesHtml}
  `;
}

let activeTipId = null;

export function initItemTooltip() {
  const tip = document.getElementById('item-tooltip');
  if (!tip) return;

  function positionTip(clientX, clientY) {
    const pad = 14;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const rect = tip.getBoundingClientRect();
    const w = rect.width || 245;
    const h = rect.height || 130;

    let left = clientX + pad;
    let top = clientY + pad;
    if (left + w > vw - 8) left = Math.max(8, clientX - w - pad);
    if (top + h > vh - 8) top = Math.max(8, clientY - h - pad);

    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
  }

  function hideTip() {
    activeTipId = null;
    tip.style.display = 'none';
  }

  document.addEventListener('mouseover', e => {
    const el = e.target && e.target.closest ? e.target.closest('[data-item-tip]') : null;
    if (!el) return;
    const itemId = el.getAttribute('data-item-tip');
    if (!itemId || !ITEMS[itemId]) return;
    if (activeTipId !== itemId || tip.style.display === 'none') {
      activeTipId = itemId;
      tip.innerHTML = buildItemTooltipHtml(itemId);
      tip.style.display = 'block';
    }
    positionTip(e.clientX, e.clientY);
  });

  document.addEventListener('mousemove', e => {
    if (!activeTipId || tip.style.display === 'none') return;
    const el = e.target && e.target.closest ? e.target.closest('[data-item-tip]') : null;
    if (!el || el.getAttribute('data-item-tip') !== activeTipId) {
      hideTip();
      return;
    }
    positionTip(e.clientX, e.clientY);
  });

  document.addEventListener('mouseout', e => {
    if (!activeTipId) return;
    const to = e.relatedTarget && e.relatedTarget.closest ? e.relatedTarget.closest('[data-item-tip]') : null;
    if (!to || to.getAttribute('data-item-tip') !== activeTipId) {
      hideTip();
    }
  });

  document.addEventListener('mousedown', hideTip);
  window.addEventListener('blur', hideTip);
}
