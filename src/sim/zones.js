import { WORLD_R } from '../data/constants.js?v=121';
import { isTileInPlanet } from '../core/math.js?v=121';
import { keyXY } from '../core/math.js?v=121';
import { State } from '../core/state.js?v=121';

export const ZONE_PALETTE = [
  '#5ec9f2', // Cyan
  '#6be09a', // Vert
  '#f2c15a', // Ambre
  '#f07c65', // Corail
  '#b388eb', // Violet
  '#52d1b8', // Turquoise
  '#e87db5', // Rose
  '#9fb3c8'  // Acier
];

export function ensureZones() {
  if (!Array.isArray(State.zones)) State.zones = [];
  for (const z of State.zones) {
    if (!(z.tiles instanceof Set)) {
      z.tiles = new Set(Array.isArray(z.tiles) ? z.tiles : []);
    }
  }
  return State.zones;
}

export function getZoneById(zoneId) {
  return ensureZones().find(z => z.id === zoneId) || null;
}

export function createZone(name = null, color = null) {
  const zones = ensureZones();
  const id = State.nextId++;
  const idx = zones.length;
  const zone = {
    id,
    name: (name && name.trim()) ? name.trim() : `Zone ${idx + 1}`,
    color: color || ZONE_PALETTE[idx % ZONE_PALETTE.length],
    tiles: new Set()
  };
  zones.push(zone);
  State.activeZoneId = id;
  State.zonesOverlay = true;
  return zone;
}

export function deleteZone(zoneId) {
  const zones = ensureZones();
  const idx = zones.findIndex(z => z.id === zoneId);
  if (idx < 0) return false;
  zones.splice(idx, 1);
  if (State.activeZoneId === zoneId) {
    State.activeZoneId = zones[0]?.id ?? null;
    if (!State.activeZoneId) State.zonePaintMode = null;
  }
  return true;
}

export function renameZone(zoneId, name) {
  const z = getZoneById(zoneId);
  if (!z) return false;
  z.name = String(name ?? '').slice(0, 36);
  return true;
}

export function recolorZone(zoneId, color) {
  const z = getZoneById(zoneId);
  if (!z || !color) return false;
  z.color = color;
  return true;
}

function inBounds(tx, ty) {
  return isTileInPlanet(tx, ty);
}

export function paintZoneTile(zoneId, tx, ty) {
  if (!inBounds(tx, ty)) return false;
  const target = getZoneById(zoneId);
  if (!target) return false;
  const k = keyXY(tx, ty);
  for (const z of ensureZones()) {
    if (z.id !== zoneId) z.tiles.delete(k);
  }
  target.tiles.add(k);
  return true;
}

export function eraseZoneTile(zoneId, tx, ty) {
  if (!inBounds(tx, ty)) return false;
  const k = keyXY(tx, ty);
  let removed = false;
  for (const z of ensureZones()) {
    if (zoneId && z.id !== zoneId) continue;
    if (z.tiles.delete(k)) removed = true;
  }
  return removed;
}

export function paintZoneRect(zoneId, x0, y0, x1, y1, erase = false) {
  const minX = Math.max(-WORLD_R, Math.min(x0, x1));
  const maxX = Math.min(WORLD_R - 1, Math.max(x0, x1));
  const minY = Math.max(-WORLD_R, Math.min(y0, y1));
  const maxY = Math.min(WORLD_R - 1, Math.max(y0, y1));
  let count = 0;
  for (let ty = minY; ty <= maxY; ty++) {
    for (let tx = minX; tx <= maxX; tx++) {
      if (erase) {
        if (eraseZoneTile(zoneId, tx, ty)) count++;
      } else if (paintZoneTile(zoneId, tx, ty)) {
        count++;
      }
    }
  }
  return count;
}

export function getZoneCentroid(zone) {
  if (!zone || !zone.tiles || zone.tiles.size === 0) return null;
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (const k of zone.tiles) {
    const comma = k.indexOf(',');
    const tx = Number(k.slice(0, comma));
    const ty = Number(k.slice(comma + 1));
    sx += tx + 0.5;
    sy += ty + 0.5;
    n++;
  }
  return n > 0 ? { x: sx / n, y: sy / n } : null;
}

export function serializeZones(zones) {
  if (!Array.isArray(zones)) return [];
  return zones.map(z => ({
    id: z.id,
    name: z.name || 'Zone',
    color: z.color || ZONE_PALETTE[0],
    tiles: z.tiles instanceof Set ? [...z.tiles] : (Array.isArray(z.tiles) ? [...z.tiles] : [])
  }));
}

export function deserializeZones(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.map((z, i) => ({
    id: z.id ?? (i + 1),
    name: z.name || `Zone ${i + 1}`,
    color: z.color || ZONE_PALETTE[i % ZONE_PALETTE.length],
    tiles: new Set(Array.isArray(z.tiles) ? z.tiles : [])
  }));
}
