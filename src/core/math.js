import { WORLD_R } from '../data/constants.js?v=121';

export function mulberry32(a) {
  return function () {
    let t = a += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

export const keyXY = (x, y) => `${x},${y}`;

export function heatIdx(tx, ty) {
  const x = tx + WORLD_R;
  const y = ty + WORLD_R;
  if (x < 0 || y < 0 || x >= WORLD_R * 2 || y >= WORLD_R * 2) return -1;
  return y * (WORLD_R * 2) + x;
}

export function isTileInPlanet(tx, ty, margin = 0) {
  const r = WORLD_R - margin;
  const cx = tx + 0.5;
  const cy = ty + 0.5;
  return (cx * cx + cy * cy) <= r * r;
}
