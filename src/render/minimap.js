import { WORLD_R } from '../data/constants.js?v=64';
import { ITEMS } from '../data/items.js?v=64';
import { State } from '../core/state.js?v=64';
import { canvas, miniCanvas, miniCtx, Cam } from './camera.js?v=64';

export function drawMinimap() {
  const W = miniCanvas.width;
  const H = miniCanvas.height;
  const scale = W / (WORLD_R * 2);

  miniCtx.fillStyle = '#1c1c1f';
  miniCtx.fillRect(0, 0, W, H);

  for (const [k, o] of State.ores.entries()) {
    const [x, y] = k.split(',').map(Number);
    miniCtx.fillStyle = ITEMS[o.type].color;
    miniCtx.fillRect((x + WORLD_R) * scale, (y + WORLD_R) * scale, 1.5, 1.5);
  }

  for (const e of State.entities.values()) {
    miniCtx.fillStyle = e.type === 'hub'
      ? '#ffffff'
      : (e.type.startsWith('belt') ? '#7d8088' : '#d4d4dc');
    miniCtx.fillRect(
      (e.x + WORLD_R) * scale,
      (e.y + WORLD_R) * scale,
      Math.max(1.5, e.size * scale),
      Math.max(1.5, e.size * scale)
    );
  }

  const tl = Cam.s2w(0, 0);
  const br = Cam.s2w(canvas.width, canvas.height);
  miniCtx.strokeStyle = '#ffffff';
  miniCtx.lineWidth = 1;
  miniCtx.strokeRect(
    (tl.x + WORLD_R) * scale,
    (tl.y + WORLD_R) * scale,
    (br.x - tl.x) * scale,
    (br.y - tl.y) * scale
  );
}
