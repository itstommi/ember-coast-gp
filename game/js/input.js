// input.js — keyboard (WASD/arrows, Shift drift, Space/E item) + touch buttons.
// Exposes a live `state` object and one-shot action callbacks.
export function createInput(onAction) {
  const state = { gas: false, brake: false, left: false, right: false, drift: false };
  const keyMap = {
    KeyW: 'gas', ArrowUp: 'gas',
    KeyS: 'brake', ArrowDown: 'brake',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
    ShiftLeft: 'drift', ShiftRight: 'drift',
  };
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (keyMap[e.code]) state[keyMap[e.code]] = true;
    if (e.repeat) return;
    if (e.code === 'Space' || e.code === 'KeyE') onAction('item');
    if (e.code === 'Enter') onAction('confirm');
    if (e.code === 'KeyP' || e.code === 'Escape') onAction('pause');
    if (e.code === 'KeyR') onAction('restart');
    if (e.code === 'KeyM') onAction('mute');
  });
  window.addEventListener('keyup', (e) => {
    if (keyMap[e.code]) state[keyMap[e.code]] = false;
  });
  const bindTouch = (id, prop, action) => {
    const el = document.getElementById(id);
    if (!el) return;
    const on = (e) => { e.preventDefault(); if (prop) state[prop] = true; if (action) onAction(action); };
    const off = (e) => { e.preventDefault(); if (prop) state[prop] = false; };
    el.addEventListener('touchstart', on, { passive: false });
    el.addEventListener('touchend', off, { passive: false });
    el.addEventListener('touchcancel', off, { passive: false });
    el.addEventListener('mousedown', on);
    el.addEventListener('mouseup', off);
    el.addEventListener('mouseleave', off);
  };
  bindTouch('touch-gas-btn', 'gas');
  bindTouch('touch-brake-btn', 'brake');
  bindTouch('touch-left-btn', 'left');
  bindTouch('touch-right-btn', 'right');
  bindTouch('touch-drift-btn', 'drift');
  bindTouch('touch-item-btn', null, 'item');
  return state;
}
