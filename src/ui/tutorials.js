import { TUTORIAL_CATEGORIES, TUTORIALS, TUTORIAL_BY_ID } from '../data/tutorials.js?v=120';
import { State } from '../core/state.js?v=120';
import { Sim } from '../sim/simulation.js?v=120';

const TUT_STORAGE_KEY = 'coeur_univers_tutorials_v1';

const TutRuntime = {
  activeId: null,
  queue: [],
  selectedId: 'tut_welcome',
  catFilter: 'all',
  onOpenArchive: null
};

export function saveTutorialPrefs() {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(TUT_STORAGE_KEY, JSON.stringify({
      seen: State.seenTutorials || {},
      enabled: State.tutorialsEnabled !== false
    }));
  } catch { /* ignore quota / private mode errors */ }
}

export function loadTutorialPrefs() {
  try {
    if (typeof localStorage === 'undefined') return;
    const raw = localStorage.getItem(TUT_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      if (parsed.seen && typeof parsed.seen === 'object') {
        State.seenTutorials = { ...(State.seenTutorials || {}), ...parsed.seen };
      }
      if (typeof parsed.enabled === 'boolean') {
        State.tutorialsEnabled = parsed.enabled;
      }
    }
  } catch { /* ignore malformed storage */ }
}

function getCatLabel(catId) {
  return TUTORIAL_CATEGORIES.find(c => c.id === catId)?.label || catId;
}

export function resetTutorialRuntime() {
  TutRuntime.activeId = null;
  TutRuntime.queue = [];
  renderTutorialPopup();
}

export function resetAllTutorials() {
  State.seenTutorials = {};
  State.tutorialsEnabled = true;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(TUT_STORAGE_KEY);
    }
  } catch { /* ignore storage errors */ }
  TutRuntime.activeId = null;
  TutRuntime.queue = [];
  TutRuntime.selectedId = 'tut_welcome';
  TutRuntime.catFilter = 'all';
  renderTutorialPopup();
  const view = document.getElementById('tutorials-view');
  if (view && view.style.display !== 'none') {
    renderTutorialsView();
  }
}

export function triggerTutorial(id, opts = {}) {
  const tut = TUTORIAL_BY_ID[id];
  if (!tut) return false;
  if (!State.seenTutorials) State.seenTutorials = {};
  if (State.tutorialsEnabled === undefined) State.tutorialsEnabled = true;
  const forcePopup = Boolean(opts.forcePopup);
  const urgent = Boolean(opts.urgent);
  const alreadySeen = Boolean(State.seenTutorials[id]);
  if (alreadySeen && !forcePopup) return false;

  State.seenTutorials[id] = true;
  saveTutorialPrefs();
  if (!TutRuntime.selectedId || !State.seenTutorials[TutRuntime.selectedId]) {
    TutRuntime.selectedId = id;
  }

  if (State.tutorialsEnabled || forcePopup) {
    if (urgent && TutRuntime.activeId && TutRuntime.activeId !== id) {
      // Bring urgent gameplay problem tutorial straight to the front!
      const prev = TutRuntime.activeId;
      TutRuntime.queue = TutRuntime.queue.filter(qId => qId !== id);
      if (!TutRuntime.queue.includes(prev)) TutRuntime.queue.unshift(prev);
      TutRuntime.activeId = id;
    } else if (TutRuntime.activeId !== id && !TutRuntime.queue.includes(id)) {
      if (!TutRuntime.activeId) {
        TutRuntime.activeId = id;
      } else {
        TutRuntime.queue.push(id);
      }
    }
    renderTutorialPopup();
  }

  // Refresh archive if currently open
  const view = document.getElementById('tutorials-view');
  if (view && view.style.display !== 'none') {
    renderTutorialsView();
  }
  return true;
}

export function dismissTutorialPopup() {
  if (TutRuntime.queue.length) {
    TutRuntime.activeId = TutRuntime.queue.shift();
  } else {
    TutRuntime.activeId = null;
  }
  renderTutorialPopup();
}

export function clearTutorialQueue() {
  TutRuntime.activeId = null;
  TutRuntime.queue = [];
  renderTutorialPopup();
}

export function selectTutorialInArchive(id) {
  if (!TUTORIAL_BY_ID[id] || !State.seenTutorials[id]) return;
  TutRuntime.selectedId = id;
  renderTutorialsView();
}

export function renderTutorialPopup() {
  const el = document.getElementById('tutorial-popup');
  if (!el) return;

  const tut = TutRuntime.activeId ? TUTORIAL_BY_ID[TutRuntime.activeId] : null;
  if (!tut) {
    el.classList.remove('open');
    el.innerHTML = '';
    return;
  }

  const pending = TutRuntime.queue.length;
  const keysHtml = (tut.keys || []).map(k => `<span class="tut-key">${k}</span>`).join('');

  el.innerHTML = `
    <div class="tut-pop-head">
      <div class="tut-pop-meta">
        <span class="tut-pop-badge">TUTO</span>
        <span class="tut-pop-cat">${getCatLabel(tut.cat)}</span>
        ${pending > 0 ? `<span class="tut-pop-queue">+${pending} en attente</span>` : ''}
      </div>
      <button type="button" class="btn tut-pop-x" data-tut-dismiss="true" title="Fermer">✕</button>
    </div>
    <div class="tut-pop-title">${tut.title}</div>
    <div class="tut-pop-summary">${tut.summary}</div>
    <ul class="tut-pop-tips">
      ${tut.tips.map(t => `<li>${t}</li>`).join('')}
    </ul>
    <div class="tut-pop-foot">
      <div class="tut-keys">${keysHtml}</div>
      <div class="tut-pop-actions">
        <button type="button" class="btn" data-tut-open-archive="${tut.id}">Voir Tutoriels</button>
        ${pending > 0 ? `<button type="button" class="btn" data-tut-clear-all="true">Tout fermer</button>` : ''}
        <button type="button" class="btn ok" data-tut-dismiss="true">${pending > 0 ? 'Suivant →' : 'Compris ✓'}</button>
      </div>
    </div>
  `;
  el.classList.add('open');
}

export function renderTutorialsView() {
  const root = document.getElementById('tutorials-view');
  if (!root) return;
  if (!State.seenTutorials) State.seenTutorials = {};
  if (State.tutorialsEnabled === undefined) State.tutorialsEnabled = true;

  const seenCount = TUTORIALS.filter(t => State.seenTutorials[t.id]).length;
  const pct = Math.round((seenCount / TUTORIALS.length) * 100);

  if (!State.seenTutorials[TutRuntime.selectedId]) {
    const firstSeen = TUTORIALS.find(t => State.seenTutorials[t.id]);
    TutRuntime.selectedId = firstSeen ? firstSeen.id : null;
  }

  const filtered = TUTORIALS.filter(t => TutRuntime.catFilter === 'all' || t.cat === TutRuntime.catFilter);

  const catsHtml = [
    `<button type="button" class="cat-btn ${TutRuntime.catFilter === 'all' ? 'active' : ''}" data-tut-cat="all">Tous</button>`,
    ...TUTORIAL_CATEGORIES.map(c =>
      `<button type="button" class="cat-btn ${TutRuntime.catFilter === c.id ? 'active' : ''}" data-tut-cat="${c.id}">${c.label}</button>`
    )
  ].join('');

  const listHtml = filtered.map(t => {
    const seen = Boolean(State.seenTutorials[t.id]);
    const selected = seen && TutRuntime.selectedId === t.id;
    if (!seen) {
      return `<div class="tut-list-item locked">
        <div class="tut-list-top">
          <span class="tut-list-title">Tutoriel à découvrir</span>
          <span class="tut-list-cat">${getCatLabel(t.cat)}</span>
        </div>
        <div class="tut-list-sub">Se débloque automatiquement en rencontrant cet élément en jeu.</div>
      </div>`;
    }
    return `<button type="button" class="tut-list-item ${selected ? 'selected' : ''}" data-tut-select="${t.id}">
      <div class="tut-list-top">
        <span class="tut-list-title">${t.title}</span>
        <span class="tut-list-seen">✓ Vu</span>
      </div>
      <div class="tut-list-sub">${getCatLabel(t.cat)}</div>
    </button>`;
  }).join('');

  const cur = TutRuntime.selectedId ? TUTORIAL_BY_ID[TutRuntime.selectedId] : null;
  const detailHtml = (cur && State.seenTutorials[cur.id])
    ? `
      <div class="tut-detail-head">
        <div>
          <div style="display:flex;align-items:center;gap:6px;margin-bottom:5px;">
            <span class="tut-pop-badge">${getCatLabel(cur.cat)}</span>
            ${(cur.keys || []).map(k => `<span class="tut-key">${k}</span>`).join('')}
          </div>
          <h3 style="margin:0;font-size:18px;color:var(--text-0);">${cur.title}</h3>
        </div>
        <button type="button" class="btn" data-tut-replay="${cur.id}">Afficher en pop-up</button>
      </div>
      <div class="tut-detail-summary">${cur.summary}</div>
      <div class="tut-detail-tips">
        <div class="section-lbl">Points clés</div>
        ${cur.tips.map(tip => `<div class="tut-tip-card">${tip}</div>`).join('')}
      </div>
    `
    : `<div class="codex-empty">Explore le jeu, clique sur les ressources, les bâtiments ou les menus pour débloquer et consulter tes tutoriels ici !</div>`;

  root.innerHTML = `
    <div class="tut-layout">
      <div class="tut-list-pane">
        <div class="tut-archive-head">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <span style="font-weight:700;font-size:13px;color:var(--text-0);">Guides découverts : ${seenCount} / ${TUTORIALS.length}</span>
            <button type="button" class="btn ${State.tutorialsEnabled ? 'ok' : ''}" data-tut-toggle-auto="true" title="Activer ou couper les pop-ups automatiques lors des découvertes">
              Pop-ups : ${State.tutorialsEnabled ? 'ON' : 'OFF'}
            </button>
          </div>
          <div class="bar-bg"><div class="bar-fill" style="width:${pct}%;background:var(--ok)"></div></div>
          <div class="codex-filters">${catsHtml}</div>
        </div>
        <div class="tut-list">${listHtml}</div>
      </div>
      <div class="tut-detail-pane">${detailHtml}</div>
    </div>
  `;
}

/**
 * Cheap passive checks run from updateHUD (4x/sec) for organic first-encounter tutorials.
 */
export function checkPassiveTutorials() {
  const hub = Sim.getHub();
  if (hub) {
    if ((hub.inv.si || 0) > 0 || State.unlockedTech.s2_1) triggerTutorial('tut_res_si');
    if ((hub.inv.h2o || 0) > 0 || State.unlockedTech.s2_4) triggerTutorial('tut_res_h2o');
    if ((hub.inv.oil || 0) > 0 || State.unlockedTech.s3_1) triggerTutorial('tut_res_oil');
  }

  if (State.tick > 30) {
    let foundUnpowered = false;
    let foundHot = false;
    for (const e of State.entities.values()) {
      if (!e.powered && e.type !== 'coalgen') foundUnpowered = true;
      if ((e.temp || 20) >= 75) foundHot = true;
      if (foundUnpowered && foundHot) break;
    }
    if (!foundUnpowered) {
      for (const s of State.sorters.values()) {
        if (!s.powered) { foundUnpowered = true; break; }
      }
    }
    if (foundUnpowered) triggerTutorial('tut_power', { urgent: true });
    if (foundHot) triggerTutorial('tut_heat', { urgent: true });
  }
}

export function initTutorials(onOpenArchive) {
  TutRuntime.onOpenArchive = onOpenArchive;
  loadTutorialPrefs();

  const popup = document.getElementById('tutorial-popup');
  if (popup) {
    popup.addEventListener('click', e => {
      e.stopPropagation();
      if (e.target.closest('[data-tut-dismiss]')) {
        dismissTutorialPopup();
        return;
      }
      if (e.target.closest('[data-tut-clear-all]')) {
        clearTutorialQueue();
        return;
      }
      const openBtn = e.target.closest('[data-tut-open-archive]');
      if (openBtn) {
        const id = openBtn.dataset.tutOpenArchive;
        dismissTutorialPopup();
        if (TutRuntime.onOpenArchive) TutRuntime.onOpenArchive(id);
      }
    });
  }

  const view = document.getElementById('tutorials-view');
  if (view) {
    view.addEventListener('click', e => {
      const catBtn = e.target.closest('[data-tut-cat]');
      if (catBtn) {
        TutRuntime.catFilter = catBtn.dataset.tutCat;
        renderTutorialsView();
        return;
      }
      const selBtn = e.target.closest('[data-tut-select]');
      if (selBtn) {
        selectTutorialInArchive(selBtn.dataset.tutSelect);
        return;
      }
      if (e.target.closest('[data-tut-toggle-auto]')) {
        State.tutorialsEnabled = !State.tutorialsEnabled;
        saveTutorialPrefs();
        if (!State.tutorialsEnabled) clearTutorialQueue();
        renderTutorialsView();
        return;
      }
      const repBtn = e.target.closest('[data-tut-replay]');
      if (repBtn) {
        triggerTutorial(repBtn.dataset.tutReplay, { forcePopup: true });
      }
    });
  }
}
