// The project's Undo and Redo kit, the person's gestures and the Undo state's listeners. Moved out of store.mjs (structure audit step 8),
// which stays the entry, re-exports what it exported and reads `undoKit`, `gestureAt` and `GESTURE_MS` here as live bindings; update()
// and travel(), which write the store's state, stay there. Every variable of this part is assigned only here.
// The kit (store.mjs update()): loaded as the store starts, out of the shell's first modules; until it is here no change is a step.
export let undoKit = null;
export const undoReady = Promise.all([import('../lib/change-recorder.mjs'), import('../lib/undo-history.mjs')])
  .then(([c, h]) => { undoKit = { recordChanges: c.recordChanges, undoChanges: c.undoChanges, targetOf: c.targetOf, history: h.undoHistory() }; }, err => console.warn('[undo]', err?.message || err));
const nothing = () => null;
const noHistory = { canUndo: false, canRedo: false, undoLabel: '', redoLabel: '', undo: nothing, redo: nothing, clear: nothing, close: nothing, push: nothing };
export const historyOf = () => undoKit?.history || noHistory;
const undoListeners = new Set();

export const GESTURE_MS = 1500;
export let gestureAt = -Infinity;
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  for (const type of ['pointerdown', 'keydown', 'input', 'change', 'drop', 'paste']) window.addEventListener(type, () => { gestureAt = Date.now(); }, { capture: true, passive: true });
}
/** Marks the next change as the person's own (a test, or a command run from the palette by keyboard already counts). */
export const markGesture = () => { gestureAt = Date.now(); };

export const onUndoState = fn => { undoListeners.add(fn); return () => undoListeners.delete(fn); };
export const undoState = () => { const h = historyOf(); return { canUndo: h.canUndo, canRedo: h.canRedo, undoLabel: h.undoLabel, redoLabel: h.redoLabel }; };
export const undoChanged = () => { for (const l of undoListeners) { try { l(undoState()); } catch {} } };
/** The next change starts a step of its own (the shell calls it on a page change). */
export const closeUndoStep = () => historyOf().close();
// a removal's own step (lib/undo-removal.mjs): every change from beginStep() to endStep() is one step, a gesture's or not
export const beginStep = () => historyOf().begin?.();
export const endStep = label => historyOf().end?.(label) || null;
export const lastStep = () => historyOf().last || null;
export function forgetUndo() { const h = historyOf(); if (!h.canUndo && !h.canRedo) return; h.clear(); undoChanged(); }
