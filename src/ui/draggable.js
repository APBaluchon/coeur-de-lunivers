/**
 * Makes a floating panel or modal window draggable by its header handle.
 * Works cleanly with fixed panels (top/right/bottom) and flex-centered modals,
 * preserves dynamic innerHTML (via event delegation), ignores buttons/inputs,
 * and clamps windows inside the viewport so none can be lost off-screen.
 */
const trackedPanels = new Set();

function clampPanelIntoViewport(panel) {
  if (!panel || !panel.dataset.dragged) return;
  const r = panel.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const minVisibleX = Math.min(80, r.width);
  const clampedLeft = Math.max(-r.width + minVisibleX, Math.min(vw - minVisibleX, r.left));
  const clampedTop = Math.max(4, Math.min(vh - 44, r.top));
  panel.style.left = `${Math.round(clampedLeft)}px`;
  panel.style.top = `${Math.round(clampedTop)}px`;
}

let resizeBound = false;
function ensureResizeListener() {
  if (resizeBound || typeof window === 'undefined') return;
  resizeBound = true;
  window.addEventListener('resize', () => {
    for (const p of trackedPanels) clampPanelIntoViewport(p);
  });
}

export function makeDraggable(panelEl, handleSelector) {
  if (!panelEl) return;
  ensureResizeListener();
  panelEl.classList.add('draggable-window');
  trackedPanels.add(panelEl);

  let dragging = false;
  let startX = 0;
  let startY = 0;
  let origLeft = 0;
  let origTop = 0;

  panelEl.addEventListener('mousedown', e => {
    if (e.button !== 0) return;
    if (e.target.closest('button, input, textarea, select, a')) return;
    const handle = handleSelector ? e.target.closest(handleSelector) : panelEl;
    if (!handle || !panelEl.contains(handle)) return;

    const r = panelEl.getBoundingClientRect();
    origLeft = r.left;
    origTop = r.top;
    startX = e.clientX;
    startY = e.clientY;
    dragging = true;

    panelEl.style.position = 'fixed';
    panelEl.style.left = `${Math.round(origLeft)}px`;
    panelEl.style.top = `${Math.round(origTop)}px`;
    panelEl.style.right = 'auto';
    panelEl.style.bottom = 'auto';
    panelEl.style.margin = '0';
    panelEl.style.transform = 'none';
    panelEl.dataset.dragged = '1';
    panelEl.classList.add('dragging');

    e.preventDefault();
    e.stopPropagation();
  });

  window.addEventListener('mousemove', e => {
    if (!dragging) return;
    const r = panelEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const minVisibleX = Math.min(80, r.width || 120);
    const nextLeft = Math.max(-r.width + minVisibleX, Math.min(vw - minVisibleX, origLeft + (e.clientX - startX)));
    const nextTop = Math.max(4, Math.min(vh - 44, origTop + (e.clientY - startY)));
    panelEl.style.left = `${Math.round(nextLeft)}px`;
    panelEl.style.top = `${Math.round(nextTop)}px`;
  });

  window.addEventListener('mouseup', () => {
    if (!dragging) return;
    dragging = false;
    panelEl.classList.remove('dragging');
  });
}

export function initDraggableWindows() {
  makeDraggable(document.getElementById('inspector'), '.panel-head');
  makeDraggable(document.getElementById('zones-panel'), '.panel-head');
  makeDraggable(document.getElementById('stock-panel'), '.panel-head');
  makeDraggable(document.getElementById('pinned-tech'), '.pin-head');
  makeDraggable(document.getElementById('pinned-res'), '.pin-head');
  makeDraggable(document.getElementById('tutorial-popup'), '.tut-pop-head');
  makeDraggable(document.querySelector('#modal-tech .tech-modal'), '.modal-header');
  makeDraggable(document.querySelector('#modal-space .space-modal'), '.modal-header');
  makeDraggable(document.querySelector('#modal-stats .stats-modal'), '.modal-header');
  makeDraggable(document.querySelector('#modal-save .save-modal'), '.panel-head');
}
