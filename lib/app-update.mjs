// Updates of the desktop app (src-tauri/src/updater.rs; published by tools/publish-desktop.mjs). A while after launch and every six
// hours, the published build is compared with this one (app-info.json's build, the count of commits it was made from); a newer one is
// downloaded and checked in the background and takes this one's place when Lykos quits. Settings > About shows where it stands and
// offers Restart and update; the card (lib/update-card.mjs) floats at the corner once a build is ready. Outside the desktop app, and in a development build, nothing happens.
import { lib_native$inDesktop as inDesktop } from "../boot.mjs";
import { store$get as get, store$update as update } from "../boot.mjs";
import { lib_notifications$notify as notify } from "../boot.mjs";

const invoke = (cmd, args) => window.__TAURI_INTERNALS__.invoke(cmd, args);
// idle | checking | current | downloading | ready | restarting | manual | failed | updated | unavailable; a download's progress is got of
// total bytes (step 'check' once it is in and being checked); retry marks a failed download (the card offers Try again)
let state = { phase: 'idle', version: '', error: '', build: 0, size: 0, notes: [], got: 0, total: 0, step: '', retry: false, note: '' };
const listeners = new Set();
export const onUpdateState = fn => { listeners.add(fn); return () => listeners.delete(fn); };
export const updateState = () => state;
const set = patch => { state = { ...state, ...patch }; for (const fn of listeners) fn(state); drawFloat(); };

const NOTES = 'lykos-update-notes', LAST = 'lykos-last-build', LATER = 'lykos-update-later';
const keep = (k, v) => { try { localStorage.setItem(k, v); } catch { /* not kept: nothing said after the update */ } };
const read = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const notesOf = n => [].concat(n || []).filter(x => typeof x === 'string' && x.trim()).slice(0, 20);
const RESTART_WAIT_MS = 20_000;
const DOWNLOAD_PAGE = 'https://github.com/basarnoyan1/lykos-web/releases/tag/desktop';

let build = null;
const currentBuild = async () => {
  if (build == null) { try { build = Number((await (await fetch('./app-info.json')).json()).build) || 0; } catch { build = 0; } }
  return build;
};

/** What Settings > About says about updates. */
export function updateText(s = state) {
  return ({ checking: 'Checking…', current: 'Up to date', downloading: `Downloading ${s.version}…`, ready: `${s.version} installs when Lykos quits`,
    restarting: `Restarting to ${s.version}…`, manual: `${s.version} available`, updated: `Updated to ${s.version}`, failed: `Not updated: ${s.error}`, unavailable: 'Development build'})[s.phase] || '';
}

// the download's progress from the shell (updater.rs emits update-progress per megabyte written, then { step: 'check' })
let listening = false;
function listenProgress() {
  const t = window.__TAURI_INTERNALS__;
  if (listening || !t?.transformCallback) return;
  listening = true;
  const handler = t.transformCallback(ev => {
    const p = ev?.payload || {};
    if (state.phase !== 'downloading') return;
    if (p.step === 'check') set({ step: 'check' });
    else set({ step: 'download', got: Number(p.got) || 0, total: Number(p.total) || state.total });
  });
  t.invoke('plugin:event|listen', { event: 'update-progress', target: { kind: 'Any' }, handler }).catch(() => { listening = false; });
}

/** Checks for a newer build and, when there is one, downloads it. Answers the state. */
export async function checkForUpdate() {
  if (!inDesktop() || ['checking', 'downloading', 'restarting'].includes(state.phase)) return state;
  const current = await currentBuild();
  if (!current) { set({ phase: 'unavailable' }); return state; }
  // the card that says an update went in stays while the check finds nothing newer
  const quiet = state.phase === 'updated';
  if (!quiet) set({ phase: 'checking', error: '', retry: false, note: '' });
  let downloading = false;
  try {
    const r = await invoke('update_check', { currentBuild: current });
    const about = { version: r.version, build: Number(r.build) || 0, size: Number(r.size) || 0, notes: notesOf(r.notes) };
    if (r.staged) set({ phase: 'ready', ...about, ...(r.staged.build === about.build ? {} : { version: r.staged.version, build: r.staged.build, notes: [] }) });
    else if (!r.available) { if (!quiet) set({ phase: 'current', version: r.version }); }
    else if (!r.installable) set({ phase: 'manual', ...about });
    else {
      listenProgress();
      downloading = true;
      set({ phase: 'downloading', ...about, got: 0, total: about.size, step: 'download' });
      const s = await invoke('update_download', { currentBuild: current });
      keep(NOTES, JSON.stringify({ from: current, build: s.build, version: s.version, notes: about.notes }));
      set({ phase: 'ready', version: s.version, build: s.build, step: '' });
      if (get().project) update(st => { notify(st, { id: `app-update-${s.build}`, title: `Lykos ${s.version} ready`, view: 'settings' }); return st; });
    }
  } catch (e) { if (!quiet || downloading) set({ phase: 'failed', error: String(e?.message || e), retry: downloading }); }   // offline after an update: the card stays
  return state;
}

/** Quits (saving as Quit does) and opens the new build. */
export const restartToUpdate = () => invoke('update_restart');

// ---- the card (lib/update-card.mjs): the published build's state, else a build from this checkout waiting (lib/source-update.mjs) ----
let source = null;          // { phase: 'waiting' | 'restarting', version, commit, notes, blockers, source: true, run }
let floatOpen = false, closedUpdated = false, card = null, drawn = '', cardMod = null;
// Later on a published build puts that build off. Later on a build from this checkout puts off every build from it for four hours: with
// several sessions committing, a new build waits every few minutes, and a card per commit nagged (owner, 4 Dec 2026). The build still
// waits in Settings › About, and the next launch runs it.
const SOURCE_QUIET_MS = 4 * 3600_000;
const laterKey = s => s.source ? `s:${Date.now()}` : `b:${s.build || s.version}`;
const later = s => { const v = read(LATER) || ''; return s.source ? /^s:\d+$/.test(v) && Date.now() - Number(v.slice(2)) < SOURCE_QUIET_MS : v === laterKey(s); };

/** The state the card shows: the published update when it has a card, else a waiting build from the checkout, else null. */
export function cardState(m = cardMod) {
  if (m?.hasCard(state)) return state;
  return source && m?.hasCard(source) ? source : null;
}

/** Whether the card floats at the corner now: when an update is ready (or a build waits) and was not put off. */
export function floats(s, open = floatOpen) {
  if (!s) return false;
  if (s.phase === 'updated') return !closedUpdated;
  if (['ready', 'waiting', 'manual'].includes(s.phase)) return !later(s);
  return open;   // downloading, restarting, failed: only while it is already shown (Try again or Restart pressed in it)
}

/** A press in the card: later, restart, download or retry. */
export function runUpdateAct(act, s = cardState()) {
  if (!s) return;
  if (act === 'later') {
    if (s.phase === 'updated') closedUpdated = true; else keep(LATER, laterKey(s));
    floatOpen = false; drawFloat(); return;
  }
  if (act === 'download') { import('./native.mjs').then(n => n.openUrlNative(DOWNLOAD_PAGE)).catch(() => {}); return; }
  if (act === 'retry') { checkForUpdate(); return; }
  if (act !== 'restart') return;
  if (s.source) { s.run?.(); return; }
  set({ phase: 'restarting', note: '' });
  restartToUpdate().catch(err => set({ phase: 'ready', note: `Not restarted: ${err?.message || err}` }));
  // the quit can keep the window (an edit that could not be written, a Cancel in its question): then the card offers Restart again
  setTimeout(() => { if (state.phase === 'restarting') set({ phase: 'ready', note: 'Not restarted: Lykos stayed open' }); }, RESTART_WAIT_MS);
}

/** The state the corner card shows: the published update, or a waiting checkout build when the published one is put off. */
export const floatState = (m = cardMod) => [state, source].find(s => s && m?.hasCard(s) && floats(s)) || null;

// the shell's notices stand above the card rather than under it (they share the corner): their host is lifted by the card's height
const lift = h => { try { document.documentElement.style.setProperty('--update-card-lift', h ? `${h}px` : '0px'); } catch { /* no document */ } };

// Settings > About draws the card in place; the corner one stands aside while that one is on screen, and comes back once it is gone
let inline = null, inlineTimer = 0;
/** Settings > About's card host (or null): while it holds a card, the corner card is not drawn. */
export function holdFloat(host) {
  inline = host || null;
  clearInterval(inlineTimer);
  if (inline) inlineTimer = setInterval(() => { if (!inline?.isConnected) { inline = null; clearInterval(inlineTimer); drawFloat(); } }, 1000);
  drawFloat();
}

function drawFloat() {
  if (typeof document === 'undefined' || !cardMod) return;
  const s = inline?.isConnected && inline.firstElementChild ? null : floatState();
  if (!(inline?.isConnected && inline.firstElementChild)) floatOpen = !!s;
  if (!s) { card?.remove(); card = null; drawn = ''; lift(0); return; }
  const key = `${s.source ? 'c' : 'b'}|${s.phase}|${s.version}|${s.build}|${s.commit || ''}|${s.note || ''}|${(s.blockers || []).join()}|${s.retry}`;
  if (card?.isConnected && key === drawn) { cardMod.updateCardProgress(card, s); return; }
  const wrap = document.createElement('div');
  wrap.innerHTML = cardMod.updateCardHtml(s, { float: true, id: 'update-card' });
  const next = wrap.firstElementChild;
  next.addEventListener('click', e => { const b = e.target.closest('[data-update-act]'); if (b && !b.disabled) runUpdateAct(b.dataset.updateAct); });
  if (card?.isConnected) card.replaceWith(next); else document.body.append(next);
  card = next; drawn = key;
  lift(next.offsetHeight ? next.offsetHeight + 8 : 0);
}

/** The notice lib/source-update.mjs shows for a waiting build, drawn as the card. */
const sourceNotice = {
  show: spec => {
    const o = spec.offer;
    if (!o) return;
    const restart = (spec.actions || [])[0];
    source = { phase: spec.wanted ? 'restarting' : 'waiting', version: o.version, commit: o.commit, notes: notesOf(o.notes), blockers: spec.blockers || [], source: true, reload: !!o.reload,
      run: restart?.run || source?.run };
    if (spec.wanted) floatOpen = true;
    for (const fn of listeners) fn(state);
    drawFloat();
  },
  hide: () => { source = null; for (const fn of listeners) fn(state); drawFloat(); },
};

/**
 * After an update: the first launch of a newer build says so once, with what changed (the notes the manifest carried when it was
 * downloaded). The data needs nothing here: a project is brought up to date as it loads, a copy kept first (lib/backup-rule.mjs).
 * Answers { version, notes } for the build that is new to this computer, else null.
 */
export async function justUpdated() {
  const current = await currentBuild(), last = Number(read(LAST)) || 0;
  if (!current) return null;
  keep(LAST, String(current));
  if (!last || current <= last) return null;
  let kept = null; try { kept = JSON.parse(read(NOTES) || 'null'); } catch { /* none */ }
  try { localStorage.removeItem(NOTES); } catch { /* ignore */ }
  // a build installed some other way (from the source, by hand) is not announced
  return kept && kept.build === current ? { version: kept.version, build: kept.build, notes: kept.notes || [] } : null;
}

let started = false;
export function startUpdates() {
  if (started || !inDesktop()) return;
  started = true;
  import('./update-card.mjs').then(m => { cardMod = m; drawFloat(); }).catch(() => {});
  justUpdated().then(u => {
    if (!u) return;
    set({ phase: 'updated', version: u.version, build: u.build || 0, notes: notesOf(u.notes) });
    if (get().project) update(st => { notify(st, { id: `app-updated-${u.version}-${Date.now()}`, title: `Updated to Lykos ${u.version}`, detail: u.notes.slice(0, 3).join('; '), view: 'settings' }); return st; });
  }).catch(() => {});
  // these pages started: a web update they came from is kept (web_update.rs goes back to the previous pages when this does not arrive)
  invoke('web_update_confirm').catch(() => {});
  setTimeout(checkForUpdate, 30_000);
  setInterval(checkForUpdate, 6 * 3600_000);
  // a build of a newer commit from this checkout, waiting for Lykos to close (lib/source-update.mjs): offered as Restart, which waits for
  // saves, jobs and an editing agent to end; loaded here, with the updates, not with the shell
  setTimeout(() => Promise.all([import('./source-update.mjs'), import('./jobs.mjs'), import('./agent-state.mjs'), import('../store.mjs')])
    .then(([m, jobs, agents, store]) => m.startSourceUpdates({
      invoke, running: () => fetch('./app-info.json').then(r => r.json()).catch(() => ({})),
      notice: sourceNotice,
      state: () => ({ save: store.saveState(), jobs: jobs.running(), agent: agents.agentEditing() }) })).catch(() => {}), 4000);
}
