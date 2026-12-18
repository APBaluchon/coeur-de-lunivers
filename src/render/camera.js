import { TILE } from '../data/constants.js?v=120';

export const canvas = document.getElementById('game-canvas');
export const ctx = canvas.getContext('2d');
export const miniCanvas = document.getElementById('minimap');
export const miniCtx = miniCanvas.getContext('2d');

export const Cam = {
  x: 0,
  y: 0,
  zoom: 1.35,
  minZ: 0.18,
  maxZ: 2.8,

  s2w(sx, sy) {
    const wx = (sx - canvas.width / 2) / (TILE * this.zoom) + this.x;
    const wy = (sy - canvas.height / 2) / (TILE * this.zoom) + this.y;
    return { x: wx, y: wy, tx: Math.floor(wx), ty: Math.floor(wy) };
  },

  w2s(wx, wy) {
    return {
      x: (wx - this.x) * TILE * this.zoom + canvas.width / 2,
      y: (wy - this.y) * TILE * this.zoom + canvas.height / 2
    };
  }
};

export function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  ctx.imageSmoothingEnabled = false;
}

export function initViewport() {
  window.addEventListener('resize', resize);
  resize();
}
