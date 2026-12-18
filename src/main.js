import { FIXED_DT } from './data/constants.js?v=121';
import { ITEMS } from './data/items.js?v=121';
import { State } from './core/state.js?v=121';
import { generateWorld } from './core/worldGen.js?v=121';
import { SaveSys } from './core/saveSystem.js?v=121';
import { Sim } from './sim/simulation.js?v=121';
import { SFX } from './audio/sfx.js?v=121';
import { Atlas } from './render/atlas.js?v=121';
import { initViewport, Cam } from './render/camera.js?v=121';
import { Render } from './render/renderer.js?v=121';
import { drawMinimap } from './render/minimap.js?v=121';
import { Input } from './input/inputHandler.js?v=121';
import { UI } from './ui/index.js?v=121';
import { initStartMenu } from './ui/startMenu.js?v=121';

// Expose UI for debugging / console inspection
window.UI = UI;

initViewport();
Atlas.init();
Sim.setOnEntityRemoved(() => UI.closeInspector());
Sim.setOnWeatherChange((planet, w) => {
  if (w.id === 'clear') {
    UI.toast(`${planet.name} : retour au calme météorologique.`);
  } else if (w._meteorInfo) {
    SFX.play('weather');
    const mi = w._meteorInfo;
    const iName = ITEMS[mi.type]?.name || mi.type;
    UI.toast(`Météorite riche (${planet.name}) : filon de ${iName} tombé en (${mi.tx}, ${mi.ty}) !`);
  } else {
    SFX.play('weather');
    UI.toast(`Événement (${planet.name}) — ${w.label} : ${w.desc}`);
  }
});

SaveSys.bindCamera(Cam);
const hasExistingSave = SaveSys.load();
const isFreshGame = !hasExistingSave;
if (isFreshGame) {
  generateWorld(73319);
}

Input.init(UI);
UI.init({ freshGame: isFreshGame });
UI.updateHUD();

initStartMenu({
  hasSave: hasExistingSave,
  onResume: () => {
    UI.renderDock();
    UI.syncButtons();
    UI.updateHUD();
  },
  onNewGame: () => {
    UI.closeInspector();
    UI.renderDock();
    UI.syncButtons();
    UI.updateHUD();
  }
});

// Persist immediately on reload / tab close / background switch so active planet & latest edits are never lost
window.addEventListener('beforeunload', () => SaveSys.save());
window.addEventListener('pagehide', () => SaveSys.save());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') SaveSys.save();
});

let last = performance.now();
let acc = 0;
let ups = 0;
let fps = 0;
let pT = 0;
let hT = 0;
let sT = 0;

function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  Input.updateCam(dt);

  const speed = State.simSpeed ?? 1;
  if (speed > 0 && !State.startMenuOpen) {
    acc += dt * speed;
    let steps = 0;
    while (acc >= FIXED_DT && steps < 8) {
      Sim.step(FIXED_DT);
      acc -= FIXED_DT;
      ups++;
      steps++;
    }
    if (steps >= 8) acc = 0;
  }

  Render.draw(Input.mouseWorld);
  UI.drawSpaceMapIfOpen();
  if (fps % 4 === 0) drawMinimap();
  fps++;

  pT += dt;
  if (pT >= 1.0) {
    const spdTag = speed === 0 ? 'PAUSE' : speed > 1 ? `×${speed}` : '';
    document.getElementById('perf-text').textContent = spdTag ? `${spdTag} | ${fps} FPS` : `${ups} UPS | ${fps} FPS`;
    ups = 0;
    fps = 0;
    pT = 0;
  }

  hT += dt;
  if (hT >= 0.25) {
    UI.updateHUD();
    UI.renderStatsIfOpen();
    hT = 0;
  }

  sT += dt;
  if (sT >= 30) {
    SaveSys.save();
    sT = 0;
  }

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
