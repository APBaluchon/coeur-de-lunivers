import { DX, DY } from '../data/constants.js?v=119';

export const MAX_BELT_PATH_LEN = 96;

function dirFromDelta(dx, dy, fallback = 1) {
  if (dx > 0) return 1;
  if (dx < 0) return 3;
  if (dy > 0) return 2;
  if (dy < 0) return 0;
  return fallback;
}

/**
 * Computes an L-shaped orthogonal tile path from (startTx, startTy) to (endTx, endTy),
 * returning [{ tx, ty, dir }, ...] where every tile points toward the next tile
 * and the final tile keeps the incoming step direction.
 */
export function computeBeltPath(startTx, startTy, endTx, endTy, axisFirst = 'x', fallbackDir = 1) {
  const coords = [{ tx: startTx, ty: startTy }];
  let cx = startTx;
  let cy = startTy;

  const stepAxisX = () => {
    const sx = Math.sign(endTx - cx);
    while (cx !== endTx && coords.length < MAX_BELT_PATH_LEN) {
      cx += sx;
      coords.push({ tx: cx, ty: cy });
    }
  };
  const stepAxisY = () => {
    const sy = Math.sign(endTy - cy);
    while (cy !== endTy && coords.length < MAX_BELT_PATH_LEN) {
      cy += sy;
      coords.push({ tx: cx, ty: cy });
    }
  };

  if (axisFirst === 'y') {
    stepAxisY();
    stepAxisX();
  } else {
    stepAxisX();
    stepAxisY();
  }

  const out = [];
  for (let i = 0; i < coords.length; i++) {
    let dir = fallbackDir;
    if (i < coords.length - 1) {
      dir = dirFromDelta(coords[i + 1].tx - coords[i].tx, coords[i + 1].ty - coords[i].ty, fallbackDir);
    } else if (i > 0) {
      dir = dirFromDelta(coords[i].tx - coords[i - 1].tx, coords[i].ty - coords[i - 1].ty, fallbackDir);
    }
    out.push({ tx: coords[i].tx, ty: coords[i].ty, dir });
  }
  return out;
}

export function isStepValidDir(prev, next) {
  return Math.abs(next.tx - prev.tx) + Math.abs(next.ty - prev.ty) === 1 &&
    prev.tx + DX[prev.dir] === next.tx &&
    prev.ty + DY[prev.dir] === next.ty;
}
