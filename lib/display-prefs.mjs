// Text size and density (plan "Lykos v1 interface plan", step 9; owner, 5 Dec 2026: "texts might be small"). Per machine, like the theme:
// kept in localStorage and set on the root before first paint (theme-boot.js); tokens.css reads the attributes. Standard and Comfortable
// are the defaults and set no attribute, so a window that never chose looks as it did.
const KEYS = { textSize: 'lykos.textSize', density: 'lykos.density' };
const ATTRS = { textSize: 'data-text-size', density: 'data-density' };
const DEFAULTS = { textSize: 'standard', density: 'comfortable' };
export const CHOICES = { textSize: [['standard', 'Standard'], ['large', 'Large']], density: [['comfortable', 'Comfortable'], ['compact', 'Compact']] };

/** The choice kept for `which` ('textSize' or 'density'), or its default. */
export function displayPref(which) {
  let v = null;
  try { v = localStorage.getItem(KEYS[which]); } catch { /* storage refused */ }
  return CHOICES[which].some(([id]) => id === v) ? v : DEFAULTS[which];
}

/** Keeps a choice and applies it to the open window at once. */
export function setDisplayPref(which, value) {
  const v = CHOICES[which].some(([id]) => id === value) ? value : DEFAULTS[which];
  try { if (v === DEFAULTS[which]) localStorage.removeItem(KEYS[which]); else localStorage.setItem(KEYS[which], v); } catch { /* storage refused: this window only */ }
  const root = globalThis.document?.documentElement;
  if (root) { if (v === DEFAULTS[which]) root.removeAttribute(ATTRS[which]); else root.setAttribute(ATTRS[which], v); }
  return v;
}
