import { State } from '../core/state.js?v=111';
import { SaveSys } from '../core/saveSystem.js?v=111';
import { hasSpaceMapUnlocked, switchPlanet } from '../core/planets.js?v=111';
import { Cam } from '../render/camera.js?v=111';
import {
  toast, closeModals, syncButtons, getCatItems,
  renderDock, setCat, setTool, closeTierPopover, selectDockIndex,
  techStatus, initChipPopovers, updateHUD as updateHudView
} from './hud.js?v=111';
import {
  closeInspector, renderInspector, renderInvRows,
  setFilter, revSorter, setRecipe, rotEnt, decEnt, initInspector
} from './inspector.js?v=111';
import {
  switchTechTab, applyTechTransform, renderTechTree, selectTech,
  renderTechDetail, pinTech, unpinTech, validateTech, renderUpgrades, buyUpgrade,
  renderPeriodicTable, showPtSummary, initProgressionModal
} from './progressionModal.js?v=111';
import { initSaveModal, syncSaveModalMeta } from './saveModal.js?v=111';
import { renderCodex, selectCodexItem } from './codex.js?v=111';
import {
  initTutorials, triggerTutorial, renderTutorialsView,
  selectTutorialInArchive, resetTutorialRuntime, resetAllTutorials
} from './tutorials.js?v=111';
import { initDraggableWindows } from './draggable.js?v=111';
import { initSpaceMap, openSpaceMap, drawSpaceCanvas } from './starMap.js?v=111';
import { initStatsModal, renderStatsModal, openStatsRoutesTab } from './statsModal.js?v=111';
import { initStockPanel, toggleStockPanel, openStockPanel, closeStockPanel } from './stockModal.js?v=111';
import { initSorterPicker, openSorterPicker, closeSorterPicker } from './sorterPicker.js?v=111';
import { initZonesPanel, toggleZonesPanel, closeZonesPanel, renderZonesPanel } from './zonesModal.js?v=111';
import { openBlueprintsModal } from './blueprintsModal.js?v=111';
import { initQuickSearchModal, openQuickSearchModal } from './quickSearchModal.js?v=111';
import { openContractsModal, renderContractsModal } from './contractsModal.js?v=111';
import { setOnRaidEvent, triggerRaidNow } from '../sim/raids.js?v=111';
import { initItemTooltip } from './itemTooltip.js?v=111';
import { SFX } from '../audio/sfx.js?v=111';
import { Music } from '../audio/music.js?v=111';

export const UI = {
  init({ freshGame = false } = {}) {
    document.getElementById('btn-tech').onclick = () => this.openProgression();
    document.getElementById('btn-space').onclick = () => this.openSpace();
    document.getElementById('btn-stats').onclick = () => this.openStats();
    const pTag = document.getElementById('planet-tag');
    if (pTag) pTag.onclick = () => this.openSpace();
    document.getElementById('btn-speed-0').onclick = () => this.setSimSpeed(0);
    document.getElementById('btn-speed-1').onclick = () => this.setSimSpeed(1);
    document.getElementById('btn-speed-2').onclick = () => this.setSimSpeed(2);
    const btnMusic = document.getElementById('btn-music');
    if (btnMusic) {
      btnMusic.onclick = () => {
        const m = Music.toggleMute();
        syncButtons();
        toast(m ? 'Musique d\'ambiance coupée.' : 'Musique d\'ambiance activée.');
      };
    }
    Music.init();
    document.getElementById('btn-sfx').onclick = () => {
      const m = SFX.toggleMute();
      syncButtons();
      toast(m ? 'Effets sonores coupés.' : 'Effets sonores activés.');
    };
    const closeDropdowns = () => {
      document.querySelectorAll('.hud-dropdown-wrap.open').forEach(w => w.classList.remove('open'));
    };
    const wireDropdown = (btnId, wrapId) => {
      const btn = document.getElementById(btnId);
      const wrap = document.getElementById(wrapId);
      if (!btn || !wrap) return;
      btn.onclick = ev => {
        ev.stopPropagation();
        const wasOpen = wrap.classList.contains('open');
        closeDropdowns();
        if (!wasOpen) wrap.classList.add('open');
      };
    };
    wireDropdown('btn-layers', 'wrap-layers');
    wireDropdown('btn-sysmenu', 'wrap-sysmenu');
    document.addEventListener('click', ev => {
      if (!ev.target.closest('.hud-dropdown-wrap')) closeDropdowns();
    });
    window.addEventListener('open-blueprints-modal', () => this.openBlueprints());

    document.getElementById('btn-codex').onclick = () => { closeDropdowns(); this.openCodex(); };
    document.getElementById('btn-tuto').onclick = () => { closeDropdowns(); this.openTutorials(); };
    document.getElementById('btn-craft').onclick = () => this.toggleCraft();
    const btnContracts = document.getElementById('btn-contracts');
    if (btnContracts) btnContracts.onclick = () => this.openContracts();
    const btnSearch = document.getElementById('btn-search');
    if (btnSearch) btnSearch.onclick = () => this.openQuickSearch();
    const btnBottleneck = document.getElementById('btn-bottleneck');
    if (btnBottleneck) {
      btnBottleneck.onclick = () => {
        State.bottleneckOverlay = !State.bottleneckOverlay;
        syncButtons();
        toast(State.bottleneckOverlay ? 'Calque Flux / Goulots activé (Vert=OK · Orange=Entrée · Rouge=Bloqué).' : 'Calque Flux désactivé.');
      };
    }
    const btnDefense = document.getElementById('btn-defense');
    if (btnDefense) {
      btnDefense.onclick = () => {
        State.defenseOverlay = !State.defenseOverlay;
        syncButtons();
        toast(State.defenseOverlay ? 'Calque Couverture Défensive activé (portées, boucliers & axes pirates).' : 'Calque Défense désactivé.');
      };
    }
    initQuickSearchModal();
    setOnRaidEvent(ev => {
      if (ev.kind === 'warning') {
        SFX.play('error');
        toast(`ALERTE RAID (${ev.tacticName || 'Assaut'}) : flanc ${ev.flankName} dans ${ev.sec} s (Menace ${ev.threatLevel}) !`);
      } else if (ev.kind === 'start') {
        SFX.play('error');
        toast(`RAID : ${ev.tacticName || 'Assaut'} (${ev.count} ennemis · ${ev.flankName}) !`);
      } else if (ev.kind === 'victory') {
        SFX.play('unlock');
        toast(`Raid #${ev.wave} repoussé ! +${ev.score} pts Galactiques et butin déposé dans le Hub !`);
      } else if (ev.kind === 'outpost_destroyed') {
        SFX.play('unlock');
        toast(`Avant-Poste Pirate détruit ! +${ev.cores} Noyaux Hostiles & +${ev.score} pts !`);
      } else if (ev.kind === 'outpost_garrison') {
        SFX.play('error');
        toast(`Alarme Avant-Poste (${ev.flankName}) : garnison pirate déployée en urgence !`);
      }
    });
    document.getElementById('btn-elec').onclick = () => {
      State.elecOverlay = !State.elecOverlay;
      if (State.elecOverlay) triggerTutorial('tut_power');
      syncButtons();
    };
    document.getElementById('btn-heat').onclick = () => {
      State.heatOverlay = !State.heatOverlay;
      if (State.heatOverlay) triggerTutorial('tut_heat');
      syncButtons();
    };
    const btnZones = document.getElementById('btn-zones');
    if (btnZones) btnZones.onclick = () => toggleZonesPanel();
    document.getElementById('btn-alt').onclick = () => { State.altMode = !State.altMode; syncButtons(); };
    document.getElementById('btn-trigger-raid')?.addEventListener('click', () => {
      closeDropdowns();
      const res = triggerRaidNow();
      if (!res.ok) {
        SFX.play('error');
        toast(res.error);
      }
    });
    document.getElementById('btn-save').onclick = () => {
      closeDropdowns();
      syncSaveModalMeta();
      this.toggleModal('modal-save');
    };
    document.getElementById('btn-pin-validate').onclick = () => {
      if (State.pinnedTechId) validateTech(State.pinnedTechId);
    };
    const btnPinOpen = document.getElementById('btn-pin-open');
    if (btnPinOpen) {
      btnPinOpen.onclick = () => {
        if (State.pinnedTechId) State.selectedTechId = State.pinnedTechId;
        const el = document.getElementById('modal-tech');
        closeModals();
        el.classList.add('open');
        switchTechTab('tree');
      };
    }
    const btnPinToggle = document.getElementById('btn-pin-toggle');
    if (btnPinToggle) {
      btnPinToggle.onclick = () => {
        const box = document.getElementById('pinned-tech');
        if (!box) return;
        const collapsed = box.classList.toggle('collapsed');
        btnPinToggle.textContent = collapsed ? '+' : '−';
      };
    }
    const btnPinUnpin = document.getElementById('btn-pin-unpin');
    if (btnPinUnpin) {
      btnPinUnpin.onclick = () => unpinTech();
    }

    document.querySelectorAll('[data-close-modal]').forEach(btn => {
      btn.onclick = () => closeModals();
    });

    const refreshHud = () => this.updateHUD();
    const jumpToWorld = ({ planetId, x, y, entityId }) => {
      if (planetId && planetId !== State.activePlanetId) {
        switchPlanet(planetId, Cam);
        SaveSys.save();
      }
      Cam.x = x;
      Cam.y = y;
      Cam.zoom = Math.max(Cam.zoom, 1.35);
      if (entityId && State.entities.has(entityId)) {
        State.selectedId = entityId;
        State.selectedSorterId = null;
        State.selectedGhostId = null;
        State.selectedOre = null;
        State.selectedLineIds = null;
        State.multiSelIds = [];
        State.multiSelSorterIds = [];
        State.craftOpen = false;
        renderInspector();
      }
      renderDock();
      syncButtons();
      this.updateHUD();
      SFX.play('click');
    };

    initItemTooltip();
    initZonesPanel({
      onJump: ({ x, y }) => {
        Cam.x = x;
        Cam.y = y;
        SFX.play('click');
      },
      onSyncButtons: () => syncButtons(),
      onToast: msg => toast(msg)
    });
    initChipPopovers(
      () => {
        const el = document.getElementById('modal-tech');
        closeModals();
        el.classList.add('open');
        renderTechTree();
        renderUpgrades();
        renderPeriodicTable();
        switchTechTab('upgrades');
      },
      jumpToWorld,
      (itemId, forceOpen = false) => {
        if (forceOpen) openStockPanel(itemId);
        else toggleStockPanel(itemId);
        syncButtons();
        SFX.play('click');
      }
    );
    initInspector(
      refreshHud,
      itemId => this.openCodex(itemId),
      () => this.openSpace(),
      () => {
        const el = document.getElementById('modal-stats');
        if (!el) return;
        closeModals();
        el.classList.add('open');
        openStatsRoutesTab();
      }
    );
    initProgressionModal(refreshHud);
    initSaveModal(refreshHud);
    initStatsModal();
    initStockPanel({
      onJumpLocation: jumpToWorld,
      onOpenCodex: itemId => this.openCodex(itemId),
      onRefreshHud: refreshHud,
      onToast: msg => toast(msg)
    });
    initSorterPicker({ onToast: msg => toast(msg), onTutorial: id => triggerTutorial(id) });
    initTutorials(id => this.openTutorials(id));
    if (freshGame) resetAllTutorials();
    initSpaceMap({
      onRefreshAll: () => {
        closeInspector();
        renderDock();
        syncButtons();
        this.updateHUD();
      },
      onToast: msg => toast(msg),
      onClose: () => closeModals(),
      onViewChanged: mode => {
        if (mode === 'galaxy') triggerTutorial('tut_galaxy_map');
        else if (mode === 'universe') triggerTutorial('tut_universe_map');
      }
    });
    initDraggableWindows();

    renderDock();
    syncButtons();
    triggerTutorial('tut_welcome');
  },

  toggleCraft() {
    State.craftOpen = !State.craftOpen;
    if (State.craftOpen) {
      State.selectedId = null;
      State.selectedSorterId = null;
      State.selectedGhostId = null;
      State.selectedOre = null;
      State.selectedLineIds = null;
      State.multiSelIds = [];
      State.multiSelSorterIds = [];
      renderInspector();
      triggerTutorial('tut_handcraft');
    } else {
      closeInspector();
    }
    syncButtons();
  },

  openSpace() {
    if (!hasSpaceMapUnlocked()) return;
    const el = document.getElementById('modal-space');
    if (!el) return;
    const isOpen = el.classList.contains('open');
    closeModals();
    if (!isOpen) {
      el.classList.add('open');
      openSpaceMap();
      SFX.play('space');
      triggerTutorial('tut_space_map');
    }
  },

  openSorterPicker(pending) {
    openSorterPicker(pending);
  },

  closeSorterPicker() {
    closeSorterPicker();
  },

  toggleStock(itemId = null) {
    toggleStockPanel(itemId);
    syncButtons();
    SFX.play('click');
  },

  closeStock() {
    closeStockPanel();
    syncButtons();
  },

  openStats() {
    const el = document.getElementById('modal-stats');
    if (!el) return;
    const isOpen = el.classList.contains('open');
    closeModals();
    if (!isOpen) {
      el.classList.add('open');
      renderStatsModal();
      SFX.play('click');
    }
  },

  renderStatsIfOpen() {
    const el = document.getElementById('modal-stats');
    if (el && el.classList.contains('open')) renderStatsModal();
  },

  setSimSpeed(spd) {
    State.simSpeed = spd;
    syncButtons();
    SFX.play('click');
  },

  togglePause() {
    State.simSpeed = State.simSpeed === 0 ? 1 : 0;
    syncButtons();
    SFX.play('click');
    toast(State.simSpeed === 0 ? 'Simulation en pause [Espace].' : 'Simulation reprise (×1).');
  },

  drawSpaceMapIfOpen() {
    const el = document.getElementById('modal-space');
    if (el && el.classList.contains('open')) drawSpaceCanvas();
  },

  openProgression() {
    const el = document.getElementById('modal-tech');
    if (!el) return;
    const onProgressionTab =
      document.getElementById('tab-tree')?.classList.contains('active') ||
      document.getElementById('tab-upgrades')?.classList.contains('active') ||
      document.getElementById('tab-ptable')?.classList.contains('active');
    if (el.classList.contains('open') && onProgressionTab) {
      closeModals();
      return;
    }
    closeModals();
    el.classList.add('open');
    switchTechTab('tree');
  },

  openTutorials(tutId = null) {
    const el = document.getElementById('modal-tech');
    if (!el) return;
    const isTutActive = el.classList.contains('open') &&
      document.getElementById('tab-tutorials')?.classList.contains('active');
    if (isTutActive && !tutId) {
      closeModals();
      return;
    }
    closeModals();
    el.classList.add('open');
    switchTechTab('tutorials');
    if (tutId) selectTutorialInArchive(tutId);
  },

  openCodex(itemId = null) {
    const el = document.getElementById('modal-tech');
    if (!el) return;
    const isCodexActive = el.classList.contains('open') &&
      document.getElementById('tab-codex')?.classList.contains('active');
    if (isCodexActive && !itemId) {
      closeModals();
      return;
    }
    closeModals();
    el.classList.add('open');
    switchTechTab('codex');
    if (itemId) selectCodexItem(itemId, false);
  },

  toggleModal(id) {
    const el = document.getElementById(id);
    const open = el.classList.contains('open');
    closeModals();
    if (!open) {
      el.classList.add('open');
      if (id === 'modal-tech') {
        renderTechTree();
        renderUpgrades();
        renderPeriodicTable();
        renderCodex();
        renderTutorialsView();
        if (document.getElementById('tab-tree')?.classList.contains('active')) {
          triggerTutorial('tut_menu_tech');
        }
      }
    }
  },

  openBlueprints() {
    openBlueprintsModal();
  },

  openQuickSearch() {
    openQuickSearchModal();
  },

  openContracts() {
    openContractsModal();
  },

  updateHUD() {
    updateHudView(renderInspector);
    if (document.getElementById('modal-contracts')?.classList.contains('open')) {
      renderContractsModal();
    }
  },

  toast,
  closeModals,
  syncButtons,
  getCatItems,
  renderDock,
  setCat,
  setTool,
  closeTierPopover,
  selectDockIndex,
  techStatus,
  closeInspector,
  renderInspector,
  renderInvRows,
  setFilter,
  revSorter,
  setRecipe,
  rotEnt,
  decEnt,
  switchTechTab,
  applyTechTransform,
  renderTechTree,
  selectTech,
  renderTechDetail,
  pinTech,
  unpinTech,
  validateTech,
  renderUpgrades,
  buyUpgrade,
  renderPeriodicTable,
  showPtSummary,
  renderCodex,
  selectCodexItem,
  triggerTutorial,
  renderTutorialsView,
  resetTutorialRuntime,
  toggleZonesPanel,
  closeZonesPanel,
  renderZonesPanel
};
