import { ITEMS } from '../data/items.js?v=121';

export const FLUID_ITEMS = new Set(['h2o', 'oil', 'h2cell', 'fuel', 'cryo', 'lube']);
export const GEAR_ITEMS = new Set(['gear', 'motor']);
export const CIRCUIT_ITEMS = new Set(['circuit', 'aicore', 'overclock', 'condenser']);
export const GEM_ITEMS = new Set(['quartz', 'lens', 'laser', 'diamond']);
export const CORE_ITEMS = new Set(['supra', 'magcon', 'isotope', 'antimatter', 'probe', 'telescope', 'singularity']);
export const SHIP_ITEMS = new Set(['cargo_ship']);

const iconCache = new Map();

function buildItemSvg(itemId) {
  const it = ITEMS[itemId];
  if (!it) return '';
  const c = it.color || '#9aa5b1';
  const hi = it.hi || '#eef2f5';
  let body = '';

  if (SHIP_ITEMS.has(itemId)) {
    // Sleek orbital cargo shuttle silhouette
    body =
      `<rect x="6" y="2" width="4" height="12" fill="${c}"/>` +
      `<rect x="7" y="1" width="2" height="2" fill="${hi}"/>` +
      `<rect x="3" y="7" width="10" height="4" fill="${c}"/>` +
      `<rect x="2" y="9" width="2" height="3" fill="${hi}"/>` +
      `<rect x="12" y="9" width="2" height="3" fill="${hi}"/>` +
      `<rect x="7" y="4" width="2" height="3" fill="#18202c"/>` +
      `<rect x="6" y="13" width="1" height="2" fill="#f7bc8d"/>` +
      `<rect x="9" y="13" width="1" height="2" fill="#f7bc8d"/>`;
  } else if (FLUID_ITEMS.has(itemId)) {
    // Cylindrical fluid canister with metallic cap & highlight stripe
    body =
      `<rect x="5" y="1" width="6" height="2" fill="#b4bfcc"/>` +
      `<rect x="4" y="3" width="8" height="11" fill="${c}" stroke="#12161e" stroke-width="1"/>` +
      `<rect x="5" y="5" width="2" height="6" fill="${hi}"/>` +
      `<rect x="5" y="12" width="6" height="1" fill="rgba(0,0,0,0.35)"/>`;
  } else if (it.raw) {
    // Rugged raw ore cluster (3 irregular chunks — visually distinct from plates)
    body =
      `<rect x="5" y="2" width="6" height="6" fill="${c}" stroke="#12161e" stroke-width="0.8"/>` +
      `<rect x="2" y="6" width="7" height="7" fill="${c}" stroke="#12161e" stroke-width="0.8"/>` +
      `<rect x="7" y="5" width="7" height="8" fill="${c}" stroke="#12161e" stroke-width="0.8"/>` +
      `<rect x="6" y="3" width="3" height="2" fill="${hi}"/>` +
      `<rect x="3" y="7" width="3" height="2" fill="${hi}"/>` +
      `<rect x="9" y="6" width="3" height="2" fill="${hi}"/>`;
  } else if (GEAR_ITEMS.has(itemId)) {
    // Cogwheel / motor gear silhouette
    body =
      `<rect x="6" y="1" width="4" height="14" fill="${hi}"/>` +
      `<rect x="1" y="6" width="14" height="4" fill="${hi}"/>` +
      `<rect x="3" y="3" width="10" height="10" fill="${c}" stroke="#12161e" stroke-width="0.9"/>` +
      `<rect x="6" y="6" width="4" height="4" fill="#161a22"/>` +
      `<rect x="4" y="4" width="2" height="2" fill="${hi}"/>`;
  } else if (CIRCUIT_ITEMS.has(itemId)) {
    // Electronic PCB board with dark IC chip & gold contact pads
    body =
      `<rect x="2" y="2" width="12" height="12" fill="${c}" stroke="#12161e" stroke-width="1"/>` +
      `<rect x="5" y="5" width="6" height="6" fill="#171b23"/>` +
      `<rect x="3" y="3" width="3" height="2" fill="#f2cf8d"/>` +
      `<rect x="10" y="11" width="3" height="2" fill="#f2cf8d"/>` +
      `<rect x="11" y="3" width="2" height="2" fill="${hi}"/>` +
      `<rect x="3" y="11" width="2" height="2" fill="${hi}"/>`;
  } else if (GEM_ITEMS.has(itemId)) {
    // Faceted crystal / diamond
    body =
      `<polygon points="8,1 15,8 8,15 1,8" fill="${c}" stroke="#12161e" stroke-width="1"/>` +
      `<polygon points="8,3 11,6 8,9 5,6" fill="${hi}"/>`;
  } else if (CORE_ITEMS.has(itemId)) {
    // Luminous high-tech energy core
    body =
      `<circle cx="8" cy="8" r="6.2" fill="${c}" stroke="#12161e" stroke-width="1"/>` +
      `<circle cx="8" cy="8" r="3.4" fill="${hi}"/>` +
      `<circle cx="6.5" cy="6.5" r="1.2" fill="#ffffff"/>`;
  } else {
    // Beveled metallic plate / ingot
    body =
      `<rect x="2" y="3" width="12" height="10" fill="${c}" stroke="#12161e" stroke-width="1"/>` +
      `<rect x="3" y="4" width="10" height="2" fill="${hi}"/>` +
      `<rect x="3" y="4" width="2" height="8" fill="${hi}" opacity="0.7"/>` +
      `<rect x="3" y="11" width="10" height="1" fill="rgba(0,0,0,0.35)"/>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">${body}</svg>`;
}

export function getItemIconUri(itemId) {
  if (!itemId || !ITEMS[itemId]) return '';
  let uri = iconCache.get(itemId);
  if (!uri) {
    uri = `data:image/svg+xml;utf8,${encodeURIComponent(buildItemSvg(itemId))}`;
    iconCache.set(itemId, uri);
  }
  return uri;
}

export function renderItemIcon(itemId, size = 18, extraClass = '') {
  const it = ITEMS[itemId];
  if (!it) return '';
  const uri = getItemIconUri(itemId);
  const cls = extraClass ? `item-ico ${extraClass}` : 'item-ico';
  return `<img class="${cls}" src="${uri}" width="${size}" height="${size}" alt="${it.sym}" data-item-tip="${itemId}" draggable="false" />`;
}

export function renderItemBadge(itemId, { size = 16, showSym = true, extraClass = '' } = {}) {
  const it = ITEMS[itemId];
  if (!it) return '';
  const cls = extraClass ? `item-badge ${extraClass}` : 'item-badge';
  const ico = renderItemIcon(itemId, size);
  if (!showSym) {
    return `<span class="${cls}" data-item-tip="${itemId}">${ico}</span>`;
  }
  return `<span class="${cls}" data-item-tip="${itemId}" style="border-color:${it.color}66">${ico}<span class="item-badge-sym">${it.sym}</span></span>`;
}
