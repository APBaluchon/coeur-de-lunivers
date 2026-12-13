import { SaveSys } from '../core/saveSystem.js?v=57';
import { generateWorld } from '../core/worldGen.js?v=57';
import { Cam } from '../render/camera.js?v=57';
import { closeModals, renderDock, syncButtons, toast } from './hud.js?v=57';
import { closeInspector } from './inspector.js?v=57';
import { resetTutorialRuntime, resetAllTutorials, loadTutorialPrefs, triggerTutorial } from './tutorials.js?v=57';

export function initSaveModal(refreshHud) {
  document.getElementById('btn-do-save').onclick = () => {
    SaveSys.save();
    toast('Sauvegarde locale effectuée.');
  };

  document.getElementById('btn-do-export').onclick = () => {
    document.getElementById('save-json').value = SaveSys.serialize();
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
      closeModals();
      toast('Sauvegarde importée.');
    } else {
      toast('JSON invalide.');
    }
  };

  document.getElementById('btn-do-reset').onclick = () => {
    generateWorld(Math.floor(Math.random() * 999999));
    Cam.x = 0;
    Cam.y = 0;
    Cam.zoom = 1.35;
    resetAllTutorials();
    closeInspector();
    renderDock();
    syncButtons();
    refreshHud();
    closeModals();
    triggerTutorial('tut_welcome', { forcePopup: true });
    SaveSys.save();
    toast('Nouvelle partie lancée (0 ressource · tutoriels réinitialisés).');
  };
}
