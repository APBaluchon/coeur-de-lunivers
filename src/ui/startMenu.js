import { State, DIFFICULTY_PRESETS } from '../core/state.js?v=121';
import { generateWorld } from '../core/worldGen.js?v=121';
import { SaveSys } from '../core/saveSystem.js?v=121';
import { getActivePlanet } from '../core/planets.js?v=121';
import { Cam } from '../render/camera.js?v=121';
import { SFX } from '../audio/sfx.js?v=121';
import { toast } from './hud.js?v=121';

export function initStartMenu({ hasSave = false, onResume = null, onNewGame = null } = {}) {
  const screen = document.getElementById('start-screen');
  if (!screen) return;

  State.startMenuOpen = true;
  screen.classList.add('open');

  // Continue existing save section
  const contWrap = document.getElementById('start-continue-wrap');
  const contMeta = document.getElementById('start-continue-meta');
  const contBtn = document.getElementById('btn-start-continue');
  if (contWrap && contBtn) {
    if (hasSave) {
      contWrap.style.display = '';
      const planet = getActivePlanet();
      const diffLbl = DIFFICULTY_PRESETS[State.difficulty]?.label || 'Standard';
      const techCount = Object.keys(State.unlockedTech || {}).length;
      const raidsLbl = State.raidsEnabledOverride === false || (State.raidsEnabledOverride === null && State.difficulty === 'relaxed')
        ? 'Raids OFF' : 'Raids ON';
      if (contMeta) {
        contMeta.textContent = `${planet?.name || 'Terra'} · Graine #${State.seed} · ${diffLbl} · ${raidsLbl} · ${techCount} techs`;
      }
      contBtn.onclick = () => {
        screen.classList.remove('open');
        State.startMenuOpen = false;
        SFX.play('click');
        if (onResume) onResume();
      };
    } else {
      contWrap.style.display = 'none';
    }
  }

  // New Game configuration controls
  let chosenDiff = 'standard';
  let chosenRaids = true;

  const seedInput = document.getElementById('start-seed');
  const randBtn = document.getElementById('btn-start-rand-seed');
  const diffBtns = screen.querySelectorAll('[data-start-diff]');
  const diffDesc = document.getElementById('start-diff-desc');
  const raidsOnBtn = document.getElementById('btn-start-raids-on');
  const raidsOffBtn = document.getElementById('btn-start-raids-off');
  const launchBtn = document.getElementById('btn-start-new');

  const randSeed = () => Math.floor(10000 + Math.random() * 989999);
  if (seedInput) seedInput.value = String(randSeed());

  const syncNewGameUI = () => {
    diffBtns.forEach(b => b.classList.toggle('active', b.dataset.startDiff === chosenDiff));
    if (diffDesc) diffDesc.textContent = DIFFICULTY_PRESETS[chosenDiff]?.desc || '';
    raidsOnBtn?.classList.toggle('active', chosenRaids);
    raidsOffBtn?.classList.toggle('active', !chosenRaids);
  };

  diffBtns.forEach(btn => {
    btn.onclick = () => {
      chosenDiff = btn.dataset.startDiff || 'standard';
      // Smart default: Détente -> Raids OFF, Standard/Extrême -> Raids ON (still overridable!)
      chosenRaids = chosenDiff !== 'relaxed';
      SFX.play('click');
      syncNewGameUI();
    };
  });

  if (raidsOnBtn) raidsOnBtn.onclick = () => { chosenRaids = true; SFX.play('click'); syncNewGameUI(); };
  if (raidsOffBtn) raidsOffBtn.onclick = () => { chosenRaids = false; SFX.play('click'); syncNewGameUI(); };
  if (randBtn && seedInput) {
    randBtn.onclick = () => {
      seedInput.value = String(randSeed());
      SFX.play('click');
    };
  }

  syncNewGameUI();

  if (launchBtn) {
    launchBtn.onclick = () => {
      const parsedSeed = parseInt(seedInput?.value || '', 10);
      const finalSeed = Number.isFinite(parsedSeed) && parsedSeed > 0 ? parsedSeed : randSeed();
      generateWorld(finalSeed, chosenDiff);
      State.raidsEnabledOverride = chosenRaids;
      Cam.x = 0;
      Cam.y = 0;
      Cam.zoom = 1.35;
      SaveSys.save();
      screen.classList.remove('open');
      State.startMenuOpen = false;
      SFX.play('unlock');
      const diffLbl = DIFFICULTY_PRESETS[chosenDiff]?.label || 'Standard';
      toast(`Nouvelle partie lancée — #${finalSeed} · ${diffLbl} · Raids ${chosenRaids ? 'ON' : 'OFF'}`);
      if (onNewGame) onNewGame();
    };
  }
}
