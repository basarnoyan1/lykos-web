// What the automatic re-run (lib/auto-rerun.mjs) takes on by itself, for the Overview, progress and the pages, without loading it: whether it
// runs in this window, and which results it could not run on their present data (those wait for a press of Run, as before).
let on = () => false;   // set by lib/auto-rerun.mjs startAutoRerun: its scheduler on, and the project not view-only
const failed = new Map();   // key → the reason the last attempt gave
export const autoRerunOn = () => !!on();
export const setAutoRerunOn = f => { on = typeof f === 'function' ? f : () => !!f; };
export const noteFailed = (key, reason) => failed.set(key, String(reason || 'Not run'));
export const noteDone = key => failed.delete(key);
export const clearFailed = () => failed.clear();
export const failedReason = key => failed.get(key) || '';
// the results the pass runs (lib/rerun-kinds.mjs names the others); a chat Kaplan–Meier waits for Run
const RUNS = /^(?:survival$|dta$|nma$|dataset:|analysis:|advanced:|propensity:|sensitivity:)/;
/** Whether a changed result `key` will be updated by itself (stale results only: an untracked one keeps no settings to trust). */
export const updatesItself = (key, status) => status === 'stale' && RUNS.test(String(key)) && !failed.has(key) && autoRerunOn();
