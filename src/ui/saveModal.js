import { State, DIFFICULTY_PRESETS } from '../core/state.js?v=105';
import { SaveSys } from '../core/saveSystem.js?v=105';
import { generateWorld } from '../core/worldGen.js?v=105';
import { Cam } from '../render/camera.js?v=105';
import { closeModals, renderDock, syncButtons, toast } from './hud.js?v=105';
import { closeInspector } from './inspector.js?v=105';
import { resetTutorialRuntime, resetAllTutorials, loadTutorialPrefs, triggerTutorial } from './tutorials.js?v=105';

export function syncSaveModalMeta() {
  const seedLbl = document.getElementById('cur-seed-lbl');
  const diffLbl = document.getElementById('cur-diff-lbl');
  const seedInp = document.getElementById('newgame-seed');
  const diffSel = document.getElementById('newgame-diff');
  const descEl = document.getElementById('newgame-diff-desc');
  const curPreset = DIFFICULTY_PRESETS[State.difficulty] || DIFFICULTY_PRESETS.standard;
  if (seedLbl) seedLbl.textContent = `#${State.seed}`;
  if (diffLbl) diffLbl.textContent = curPreset.label;
  if (seedInp && !seedInp.value) seedInp.value = String(Math.floor(100000 + Math.random() * 899999));
  if (diffSel && descEl) {
    const selP = DIFFICULTY_PRESETS[diffSel.value] || DIFFICULTY_PRESETS.standard;
    descEl.textContent = selP.desc;
  }
}

export function initSaveModal(refreshHud) {
  syncSaveModalMeta();

  const diffSel = document.getElementById('newgame-diff');
  if (diffSel) {
    diffSel.addEventListener('change', () => {
      const p = DIFFICULTY_PRESETS[diffSel.value] || DIFFICULTY_PRESETS.standard;
      const descEl = document.getElementById('newgame-diff-desc');
      if (descEl) descEl.textContent = p.desc;
    });
  }

  const randBtn = document.getElementById('btn-rand-seed');
  if (randBtn) {
    randBtn.onclick = () => {
      const inp = document.getElementById('newgame-seed');
      if (inp) inp.value = String(Math.floor(100000 + Math.random() * 899999));
    };
  }

  const copySeedBtn = document.getElementById('btn-copy-seed');
  if (copySeedBtn) {
    copySeedBtn.onclick = () => {
      const txt = String(State.seed);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).catch(() => {});
      }
      toast(`Graine #${txt} copiée — partage-la pour jouer dans la même galaxie !`);
    };
  }

  document.getElementById('btn-do-save').onclick = () => {
    SaveSys.save();
    syncSaveModalMeta();
    toast('Sauvegarde locale effectuée.');
  };

  document.getElementById('btn-do-export').onclick = () => {
    document.getElementById('save-json').value = SaveSys.serialize();
    syncSaveModalMeta();
    toast('JSON exporté.');
  };

  document.getElementById('btn-do-copy').onclick = () => {
    const ta = document.getElementById('save-json');
    if (!ta.value) ta.value = SaveSys.serialize();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(ta.value).catch(() => {
        ta.select();
        document.execCommand('copy');
      });
    } else {
      ta.select();
      document.execCommand('copy');
    }
    toast('JSON copié.');
  };

  document.getElementById('btn-do-import').onclick = () => {
    const raw = document.getElementById('save-json').value.trim();
    if (SaveSys.deserialize(raw)) {
      loadTutorialPrefs();
      resetTutorialRuntime();
      closeInspector();
      renderDock();
      syncButtons();
      refreshHud();
      syncSaveModalMeta();
      closeModals();
      toast('Sauvegarde importée.');
    } else {
      toast('JSON invalide.');
    }
  };

  document.getElementById('btn-do-reset').onclick = () => {
    const seedVal = Number(document.getElementById('newgame-seed')?.value);
    const seed = (Number.isFinite(seedVal) && seedVal > 0)
      ? Math.floor(seedVal)
      : Math.floor(100000 + Math.random() * 899999);
    const diff = document.getElementById('newgame-diff')?.value || 'standard';
    const preset = DIFFICULTY_PRESETS[diff] || DIFFICULTY_PRESETS.standard;
    generateWorld(seed, preset.id);
    Cam.x = 0;
    Cam.y = 0;
    Cam.zoom = 1.35;
    resetAllTutorials();
    closeInspector();
    renderDock();
    syncButtons();
    refreshHud();
    syncSaveModalMeta();
    closeModals();
    triggerTutorial('tut_welcome', { forcePopup: true });
    SaveSys.save();
    toast(`Nouvelle partie lancée — ${preset.label} · Graine #${seed}`);
  };
}
