// The Overview's Update in the desktop app (work queue row 78): the project's registered update (.lykos/build.json "update",
// tools/lib/project-update.mjs) offered on the Analyses, Package and Manuscript cards it covers while they are stale. The press goes to
// the native side (src-tauri project_update.rs), which shows the exact commands in a sheet and starts them as a job off the window; this
// module only knows which cards to offer it on, whether one is running, and how the last one ended. Loaded with the Overview.
//
// It also runs by itself (coordinator decision of 29 Nov 2026 under the owner's "if data changed it should update then"): once the person
// has confirmed the commands in the sheet, a covered card that is stale starts it again after the data has been quiet for QUIET_MS (no
// edit in this window, no newer project read), one at a time, at low priority (the native side starts it under nice, only when the plan
// is the one confirmed: project_update_auto). An edit in this window while an automatic run works stops it, and it starts again once
// the data is quiet. A run that fails waits for the next edit before it is tried again, so a stale cited run (the update's own
// check stops) is not run every ten minutes.
import { lib_native$inDesktop as desktop, lib_native$invoke as nativeInvoke } from "../boot.mjs";

// the native side, the clock, the status bar and the store's signals, replaceable in a test (app/test/project-update-auto.test.mjs)
let invoke = nativeInvoke, inDesktop = desktop, later = (fn, ms) => setTimeout(fn, ms), unlater = t => clearTimeout(t);
let jobsMod = () => import('./jobs.mjs'), storeMod = () => import('../store.mjs');
export function testSeams(o) { ({ invoke = invoke, inDesktop = inDesktop, later = later, unlater = unlater, jobsMod = jobsMod, storeMod = storeMod } = o); }

const WATCH_MS = 10_000;   // how often a running update's state is read; its steps take minutes
export const QUIET_MS = 10 * 60_000;
let stale = false, quietTimer = null, autoRun = false, heldAfterFail = false, subscribed = false, stopping = false;
let now = { root: '', covers: null, running: false, last: null }, watching = null, changed = () => {};

/** What the cards read: { covers, running, last: { exit, step, at } } while the open project registers an update, else null. */
export const updateNow = () => (now.covers?.length ? now : null);

const lastOf = s => {
  const end = [...(s?.log || [])].reverse().find(e => e.event === 'end' || e.event === 'refused');
  return end ? { exit: end.exit ?? null, step: end.step || '', at: end.at, stopped: !!end.stopped, refused: end.event === 'refused' } : null;
};

/** Reads the running or last update of `root` and keeps reading while one runs; `onChange` draws the cards again. */
async function readStatus(root) {
  const s = await invoke('project_update_status', { project: root }).catch(() => null);
  if (now.root !== root || !s || s.refused) return;
  const running = s.job?.state === 'running', last = lastOf(s), was = now.running;
  if (running !== now.running || JSON.stringify(last) !== JSON.stringify(now.last)) { now = { ...now, running, last }; changed(); }
  unlater(watching); watching = null;
  if (running) watching = later(() => readStatus(root), WATCH_MS);
  else if (was && stopping) { jobDone(last); stopping = false; autoRun = false; rearm(); }   // stopped for an edit: still stale, again after the quiet
  else if (was) { jobDone(last); autoRun = false; stale = false; if (last?.exit !== 0) heldAfterFail = true; }
}

/** The Overview's word after each draw: whether a covered card offers Update now. A stale one starts the wait for quiet, once. */
export function noteStale(offered) {
  stale = !!offered;
  if (stale && !quietTimer && !now.running && !heldAfterFail) quietTimer = later(quietEnded, QUIET_MS);
}
const rearm = () => { unlater(quietTimer); quietTimer = stale && !heldAfterFail ? later(quietEnded, QUIET_MS) : null; };
async function quietEnded() {
  quietTimer = null;
  const root = now.root;
  if (!root || !stale || now.running || heldAfterFail) return;
  const r = await invoke('project_update_auto', { project: root }).catch(() => null);
  if (!r?.job || now.root !== root) return;   // not confirmed yet (the card keeps its Update), refused, or another project now
  autoRun = true;
  if (!job) await jobStart();
  now = { ...now, running: true }; changed();
  readStatus(root);
}
/** A change of the data: the wait for quiet starts again; an edit here stops an automatic run, which starts again after the quiet. */
function dataChanged(local) {
  if (local) heldAfterFail = false;
  if (local && now.running && autoRun && !stopping) { stopping = true; invoke('project_update_stop', { project: now.root }).catch(() => { stopping = false; }); }
  rearm();
}
async function subscribe() {
  if (subscribed) return; subscribed = true;
  const store = await storeMod();
  store.onSaveState(st => { if (st === 'saving') dataChanged(true); });
  store.onProjectReplaced?.(() => dataChanged(false));
}

let job = null;
async function jobStart() { job = (await jobsMod()).start('update', 'Update', { quiet: true }); }
function jobDone(last) {
  if (!job) return;
  if (last?.exit === 0) job.done('Updated'); else job.fail(last?.stopped ? 'Stopped' : `Update stopped at ${last?.step || 'a step'}${last?.exit != null ? ` (exit ${last.exit})` : ''}`);
  job = null;
}

/**
 * The open project's registration, from its build.json (read once per folder with the risk-of-bias rule, views/overview.mjs): the
 * covers it names. `folder` is the active folder; only a folder on this computer has an update.
 */
export function primeUpdate(folder, conf, onChange) {
  changed = onChange || (() => {});
  const root = inDesktop() && folder?.kind === 'path' ? folder.root : '', u = conf?.update;
  const covers = root && u && typeof u === 'object' ? (Array.isArray(u.covers) ? u.covers : ['analyses', 'package', 'manuscript']) : null;
  if (root === now.root && JSON.stringify(covers) === JSON.stringify(now.covers)) return;
  unlater(watching); watching = null; unlater(quietTimer); quietTimer = null;
  now = { root, covers, running: false, last: null }; stale = false; autoRun = false; heldAfterFail = false;
  if (covers) { readStatus(root); subscribe(); }
}

/** The press on a card's Update: the native sheet shows the commands; a started update is watched until it ends. */
export async function runUpdate() {
  const root = now.root;
  if (!root) return;
  const r = await invoke('project_update_run', { project: root }).catch(err => ({ refused: String(err?.message || err) }));
  if (r?.cancelled) return;
  if (r?.refused) { (await jobsMod()).start('update', 'Update', { quiet: true }).fail(r.refused); return; }
  if (!job) await jobStart();
  now = { ...now, running: true }; changed();
  readStatus(root);
}
