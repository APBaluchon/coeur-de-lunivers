/**
 * Lightweight in-place DOM morphing for live-updating UI panels.
 * Keeps existing DOM elements (buttons, scroll containers, canvases) alive across
 * 250ms HUD refreshes so :hover never flickers, clicks never drop mid-press,
 * and scroll positions never reset.
 */

function syncAttributes(oldEl, newEl) {
  const isCanvas = oldEl.tagName === 'CANVAS';
  const isInput = oldEl.tagName === 'INPUT' || oldEl.tagName === 'TEXTAREA' || oldEl.tagName === 'SELECT';
  const isFocused = isInput && typeof document !== 'undefined' && document.activeElement === oldEl;
  // Remove stale attributes
  const oldAttrs = Array.from(oldEl.attributes);
  for (let i = 0; i < oldAttrs.length; i++) {
    const name = oldAttrs[i].name;
    if (isFocused && name === 'value') continue;
    if (!newEl.hasAttribute(name)) {
      oldEl.removeAttribute(name);
    }
  }
  // Add or update changed attributes
  const newAttrs = newEl.attributes;
  for (let i = 0; i < newAttrs.length; i++) {
    const attr = newAttrs[i];
    if (isFocused && attr.name === 'value') continue;
    if (isCanvas && (attr.name === 'width' || attr.name === 'height') && oldEl.getAttribute(attr.name) === attr.value) {
      continue;
    }
    if (oldEl.getAttribute(attr.name) !== attr.value) {
      oldEl.setAttribute(attr.name, attr.value);
    }
  }
  // Sync boolean/form properties cleanly without interrupting typing
  if (isInput && !isFocused) {
    const nextVal = newEl.getAttribute('value') ?? '';
    if (oldEl.value !== nextVal) oldEl.value = nextVal;
  }
  if ('disabled' in oldEl) {
    const nextDis = newEl.hasAttribute('disabled');
    if (oldEl.disabled !== nextDis) oldEl.disabled = nextDis;
  }
}

function morphChildren(oldParent, newParent) {
  const oldNodes = oldParent.childNodes;
  const newNodes = newParent.childNodes;
  let i = 0;

  while (i < newNodes.length) {
    const newNode = newNodes[i];
    const oldNode = oldNodes[i];

    if (!oldNode) {
      oldParent.appendChild(newNode.cloneNode(true));
      i++;
      continue;
    }

    if (oldNode.nodeType === 3 && newNode.nodeType === 3) {
      if (oldNode.nodeValue !== newNode.nodeValue) {
        oldNode.nodeValue = newNode.nodeValue;
      }
      i++;
      continue;
    }

    if (oldNode.nodeType === 1 && newNode.nodeType === 1 && oldNode.tagName === newNode.tagName) {
      syncAttributes(oldNode, newNode);
      if (oldNode.tagName !== 'CANVAS') {
        morphChildren(oldNode, newNode);
      }
      i++;
      continue;
    }

    oldParent.replaceChild(newNode.cloneNode(true), oldNode);
    i++;
  }

  while (oldParent.childNodes.length > newNodes.length) {
    oldParent.removeChild(oldParent.lastChild);
  }
}

export function morphInnerHtml(el, html) {
  if (!el) return false;
  if (el.dataset && el.dataset.lastHtml === html) return false;
  if (el.dataset) el.dataset.lastHtml = html;

  // Browser environment with native <template> DOM support
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    const tpl = document.createElement('template');
    if (tpl && tpl.content && Array.isArray(el.childNodes ? Array.from(el.childNodes) : null)) {
      tpl.innerHTML = html;
      morphChildren(el, tpl.content);
      return true;
    }
  }

  // Headless / mock DOM fallback
  el.innerHTML = html;
  return true;
}
