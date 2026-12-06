// The summary page kept up to date (plan §4.15j, "Keeping it updated"). The owner, 17 November 2026: an output folder for the summary page,
// and "when we change things in the app and if it relates to the data in the html it also automatically updates". A change to what the page
// shows marks it stale; once nothing has changed for two minutes it is built once, in the background, and written into the folder the person
// picked by the page's own rule (lib/results-page.mjs writeResultsPage: dated names, the page before it in Old versions, unchanged data
// writes nothing).
//
// The setting is this computer's, not the project's (the folder exists only here): { folder, stem, sync, at, error }. In the desktop app the
// shell keeps it (src-tauri summary_sync.rs, summary-sync.json beside the app's data, keyed by the project's folder as the model credentials
// are; `lykos-export … results-html --sync` reads the same file), and only its picker sets the folder: the page names the project and a
// page's name, never a path. In a browser that grants folders (Chromium) the folder is a directory handle kept in IndexedDB; elsewhere there
// is no such folder and the part is not offered.
import { lib_native$inDesktop as inDesktop, lib_native$invoke as invoke, lib_native$invokeBytes as invokeBytes } from "../boot.mjs";

/**
 * A file name's stem as the version rule finds it again (lib/results-page.mjs reads "<…> summary <date>.html"): "Sham" is "Sham summary";
 * no folder or file-system marks in it. A stem the rule could not find would leave a new page beside the old one on every write.
 */
export function summaryStem(text, project = '') {
  const clean = v => String(v || '').replace(/[\\/:*?"<>|\0]+/g, ' ').replace(/^[.\s]+/, '').replace(/\s+/g, ' ').trim();
  const s = clean(text) || clean(project) || 'Project';
  const suffix = s.match(/ summary$/i)?.[0] || ' summary';
  const encoder = new TextEncoder();
  let base = '', bytes = 0;
  for (const ch of s.replace(/ summary$/i, '')) {
    bytes += encoder.encode(ch).length;
    if (bytes > 190) break; // leave room for the date, extension and temporary file suffix
    base += ch;
  }
  return base.trimEnd() + suffix;
}

export { IDLE_MS, MIN_GAP_MS, QUIET_SECTIONS } from './summary-sync-inputs.mjs';
import { IDLE_MS, MIN_GAP_MS, QUIET_SECTIONS } from './summary-sync-inputs.mjs';

/**
 * Hears the store and calls `onStale` when a change may alter the page. `store` is { getIndexVersion, sectionsTouchedAfter, tickNow }:
 * a change the store counts as a research input (its index version moves; an app-wide setting's repaint and the job log's writes do not)
 * that touched a section outside QUIET_SECTIONS, or touched the project as a whole (another window's save, a program's write).
 */
export function staleWatch(store, onStale) {
  let iv = store.getIndexVersion(), t = store.tickNow();
  return () => {
    // the mark moves on every change, counted or not: an app-wide repaint touches "everything" and must not count against the next change
    const v = store.getIndexVersion(), touched = store.sectionsTouchedAfter(t);
    t = store.tickNow();
    if (v === iv) return;
    iv = v;
    if (touched && touched.every(k => QUIET_SECTIONS.has(k))) return;
    onStale();
  };
}

/**
 * When to build. `changed()` restarts the idle wait (and stops a build under way, which `build` hears through `cancelled()`); after `idleMs`
 * with no change the page is built once, and never sooner than `minGapMs` after the last build began. Never two builds at once: a wait that ends while one runs builds when it has finished. `now()` is
 * Sync now: it builds at once (after a build under way). `close()` ends it all (the project closing): nothing runs after it.
 */
export function syncScheduler({ build, idleMs = IDLE_MS, minGapMs = MIN_GAP_MS, nowMs = Date.now, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let timer = null, running = null, token = 0, closed = false, again = false, last = -Infinity;
  const stopTimer = () => { if (timer !== null) clearTimer(timer); timer = null; };
  function fire() {
    timer = null;
    if (closed) return Promise.resolve();
    if (running) { again = true; return running; }
    const my = ++token;
    last = nowMs();
    running = Promise.resolve().then(() => build({ cancelled: () => closed || my !== token })).catch(() => {}).finally(() => {
      running = null;
      if (again && !closed) { again = false; fire(); }
    });
    return running;
  }
  return {
    changed() {
      if (closed) return;
      if (running) token++;   // the build under way is of data already changed: it stops at its next step
      again = false;
      stopTimer();
      timer = setTimer(fire, Math.max(idleMs, last + minGapMs - nowMs()));
      timer?.unref?.();
    },
    now() {
      if (closed) return Promise.resolve();
      stopTimer();
      if (!running) return fire();
      again = true;
      const wait = running;
      return wait.then(() => running || undefined);
    },
    cancel() { token++; again = false; stopTimer(); },
    close() { closed = true; token++; stopTimer(); },
    state: () => ({ waiting: timer !== null, running: !!running, closed }),
  };
}

// ---- where the setting and the folder are ---------------------------------------------------------------------------------------------

const IDB = 'lykos-summary-sync', STORE = 'records';
const idb = (mode, fn) => new Promise((resolve, reject) => {
  const req = indexedDB.open(IDB, 1);
  req.onupgradeneeded = () => req.result.createObjectStore(STORE);
  req.onerror = () => reject(req.error);
  req.onsuccess = () => {
    const t = req.result.transaction(STORE, mode), r = fn(t.objectStore(STORE));
    t.oncomplete = () => { req.result.close(); resolve(r?.result); };
    t.onerror = () => { req.result.close(); reject(t.error); };
  };
});

/** What can keep a folder here: 'desktop', 'browser' (a directory handle) or '' (Safari, Firefox, Node: the part is not offered). */
export function syncWhere() {
  if (inDesktop()) return 'desktop';
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window && typeof indexedDB !== 'undefined' ? 'browser' : '';
}

/**
 * The open project's key, or '' when it has none the setting can be kept by: in the desktop app the project's folder (the shell checks it is
 * one the person chose), in a browser the project's id. `P` is lib/projects.mjs.
 */
const keyIn = P => inDesktop() ? (P.activeFolder()?.kind === 'path' ? P.activeFolder().root : '') : (P.isNone?.() ? '' : P.currentId?.() || '');
const projectKey = async () => keyIn(await import('./projects.mjs'));
export const canSetOutput = async () => !!(syncWhere() && await projectKey());

/** The record shown by Settings. A browser gives a directory name and an opaque handle, while the desktop can display the full path. */
const shown = r => !r ? null : { folder: r.folder || r.handle?.name || '', stem: r.stem || '', sync: !!r.sync, at: r.at || '', error: r.error || '',
  ...(r.destinationId ? { destinationId: r.destinationId } : {}) };

async function settingFor(key) {
  if (!syncWhere() || !key) return null;
  if (inDesktop()) return shown(await invoke('summary_sync_record', { project: key }));
  return shown(await idb('readonly', s => s.get(key)));
}
export async function readSetting() { return settingFor(await projectKey()); }

// Read and write in one transaction so a slow build result cannot replace a later picker choice.
async function browserChange(key, change) {
  let result, failure;
  await idb('readwrite', store => {
    const read = store.get(key);
    read.onsuccess = () => {
      try { result = change(read.result || {}); if (result) store.put(result, key); else store.delete(key); }
      catch (err) { failure = err; }
    };
  });
  if (failure) throw failure;
  return shown(result);
}

async function showSetting(key, r, { updatePage = false } = {}) {
  if (key === await projectKey()) {
    if (updatePage && r?.sync && !current) await startSummarySync();
    if (updatePage && current?.key === key) current.scheduler.cancel();
    emit(r);
    if (updatePage && r?.sync && r.folder && current?.key === key) void current.scheduler.now();
  }
  return r;
}

/** Set the name or enable a previously paused destination. Clear removes the saved path, leaving the exported pages on disk. */
export async function setSetting(patch) {
  const key = await projectKey();
  if (!syncWhere() || !key) throw new Error('Open the project from its folder to keep its summary page updated');
  const clear = patch.folder === null;
  const clean = clear ? { folder: null } : Object.fromEntries(Object.entries(patch).filter(([k]) => ['stem', 'sync', 'at', 'error'].includes(k)));
  const r = inDesktop() ? shown(await invoke('summary_sync_set', { project: key, patch: clean }))
    : await browserChange(key, was => clear ? null : { ...was, ...clean });
  return showSetting(key, r, { updatePage: clear || 'stem' in clean || 'sync' in clean });
}

/** A folder chosen with the system picker starts syncing immediately. A dismissed picker preserves the existing destination. */
export async function pickFolder() {
  const where = syncWhere(), key = await projectKey();
  if (!where || !key) throw new Error('Open the project from its folder to choose an HTML output folder');
  const { get } = await import('../store.mjs'), stem = summaryStem('', get().project?.name);
  let r;
  if (where === 'desktop') {
    r = shown(await invoke('pick_summary_folder', { project: key, stem }));
    if (!r) return null;
  } else {
    let handle;
    try { handle = await window.showDirectoryPicker({ id: 'lykos-summary', mode: 'readwrite' }); }
    catch (err) { if (err.name === 'AbortError') return null; throw err; }
    r = await browserChange(key, was => ({ ...was, stem: was.stem || stem, folder: '', handle, destinationId: crypto.randomUUID(), sync: true, at: '', error: '' }));
  }
  return showSetting(key, r, { updatePage: true });
}

/**
 * The folder writeResultsPage writes into: in the desktop app the shell's summary commands, which reach the folder this project's record
 * names and nothing else; in a browser the handle (asked for again only on a press: `ask`).
 */
export async function targetFolder({ ask = false, project, setting } = {}) {
  const where = syncWhere(), key = project || await projectKey();
  if (!where || !key) throw new Error('Open the project from its folder to keep its summary page updated');
  if (where === 'desktop') return desktopFolder(key, invoke, invokeBytes, setting?.folder);
  const r = await idb('readonly', s => s.get(key)).catch(() => null);
  if (!r?.handle) throw new Error('No folder chosen');
  if (setting && r.destinationId !== setting.destinationId) throw abort();
  const { folderFromHandle, permitted } = await import('./fsys.mjs');
  if (!await permitted(r.handle, { ask })) throw new Error(`Lykos may not write to ${r.handle.name}: press Sync now to allow it`);
  return folderFromHandle(r.handle);
}

/** The project's summary folder through the shell (src-tauri summary_sync.rs): every call names the project and a page, never a path. */
export function desktopFolder(project, call = invoke, callBytes = invokeBytes, expected = '') {
  const bound = expected ? { expectedFolder: expected } : {};
  const op = (op, name = '', to = null) => call('summary_folder', { project, op, name, to, ...bound });
  const write = (rel, bytes) => callBytes('summary_folder_write', bytes, { Project: project, Name: rel, ...(expected ? { Destination: expected } : {}) });
  return {
    async list(rel = '') { return (await op('list', rel)).map(([name, dir, size, mtime]) => ({ name, dir, size, mtime, rel: rel ? `${rel}/${name}` : name })); },
    async stat(rel) { const [exists, dir, size, mtime] = await op('stat', rel); return { exists, dir, size, mtime }; },
    read: async rel => new Uint8Array(await call('summary_folder_read', { project, name: rel, ...bound })),
    mkdir: rel => op('mkdir', rel),
    rename: (from, to) => op('rename', from, to),
    writeBytes: write,
    replaceBytes: write,
  };
}

// ---- the open project's sync ----------------------------------------------------------------------------------------------------------

const listeners = new Set();
let last = null;
function emit(r) { last = r || null; for (const l of listeners) { try { l(last); } catch { /* a part that went away */ } } }
/** Hears the setting change (a write, its error, a new folder): the part redraws its line. */
export const syncSetting = () => last;
export const onSetting = fn => { listeners.add(fn); return () => listeners.delete(fn); };

let current = null;   // { key, scheduler, stops }
export const syncWriting = () => !!current?.building;
const abort = () => Object.assign(new Error('a later change replaced this build'), { name: 'AbortError' });

/** Builds the page and writes it into the folder; records when, or why not. Answers what writeResultsPage answered, or null. */
async function buildAndWrite({ cancelled = () => false, ask = false, project } = {}) {
  const key = project || await projectKey();
  const r0 = await settingFor(key);
  if (!r0?.folder || cancelled()) return null;
  const outcome = async patch => {
    if (cancelled()) return;
    const r = inDesktop() ? shown(await invoke('summary_sync_set', { project: key, patch, expectedFolder: r0.folder }))
      : await browserChange(key, was => {
        if (!was.handle || was.destinationId !== r0.destinationId) throw abort();
        return { ...was, ...patch };
      });
    await showSetting(key, r);
  };
  const [store, jobs, RP, P] = await Promise.all([import('../store.mjs'), import('./jobs.mjs'), import('./results-page.mjs'), import('./projects.mjs')]);
  // a job of its own in the status bar while it runs; it says nothing when it ends (the part shows the last write)
  const owner = current?.key === key ? current : null;
  if (owner) { owner.building = true; emit(last); }
  const job = jobs.start('export', 'Summary page', { quiet: true });
  try {
    // built and written by the command-line export in a process of its own (src-tauri summary_sync.rs summary_sync_run) where this
    // computer has the tools and the project is saved: nothing of the build in the window (29 Nov 2026: 5.6 s with tasks of up to 430 ms
    // and a peak of 1.55 GB there). Its own unchanged check, page rule and record are the app's (tools/lykos-export.mjs syncedPage).
    if (inDesktop() && !ask) {
      // the export reads the folder: the edits made so far are written first (a save fails or is refused: the page is built here)
      await store.whenReady(); await Promise.race([store.whenSaved(), new Promise(r => setTimeout(r, SAVE_WAIT_MS))]);
      const ran = store.saveState() === 'saved' && !cancelled() && !job.stopped()
        ? await invoke('summary_sync_run', { project: key }).catch(err => ({ refused: String(err?.message || err) })) : null;
      if (ran?.code === 0) {
        await showSetting(key, shown(await invoke('summary_sync_record', { project: key })));
        const said = String(ran.out || '').trim().split('\n').pop().replace(/^results-html: /, '');
        job.done(said || 'Written');
        return { apart: said, written: [], archived: [] };
      }
      if (ran && !ran.refused) console.warn('[summary] the export did not write the page; building it here', ran.out);
    }
    const folder = await targetFolder({ ask, project: key, setting: r0 });
    // Restore every input this snapshot may use before reading the open project's store.
    if (owner) owner.loading = true;
    try { await store.whenReady(); await store.need(store.unloadedSections().filter(k => !QUIET_SECTIONS.has(k))); }
    finally { if (owner) owner.loading = false; }
    if (cancelled() || key !== keyIn(P) || job.stopped()) throw abort();
    const source = P.activeFolder();
    // nothing the page shows has changed since this computer last wrote it (the saved head, this build of the app, the manuscript's Word
    // files, the name and folder: summary-sync-inputs.mjs pageInputsKey): no build (27 Nov 2026, "summary page runs take too much time and
    // compute"; opening a project with Sync on rendered every output again to write nothing)
    const inputs = source && store.saveState() === 'saved' ? await appPageInputs(source, store.get(), RP, r0).catch(() => null) : null;
    const stem = r0.stem || summaryStem('', store.get().project?.name);
    // and the page is still there (someone may have deleted or moved it): one listing of the folder, no render
    if (inputs && r0.at && !r0.error && memo(key) === inputs && await hasPage(folder, stem)) { job.done('Unchanged'); return { unchanged: 'nothing it shows changed', written: [], archived: [] }; }
    const page = await RP.resultsPageFile(store.get(), { read: rel => source ? source.read(rel) : Promise.resolve(null), progress: (i, n, what) => { if (cancelled() || job.stopped()) throw abort(); job.count(i, n); job.progress(what ? `Rendering ${what}` : 'Writing the summary page'); } });
    if (cancelled() || job.stopped()) throw abort();
    const w = await RP.writeResultsPage(folder, page, { stem });
    await outcome({ ...(!r0.at || !w.unchanged ? { at: new Date().toISOString() } : {}), error: '' });
    if (inputs) memo(key, inputs);
    job.done(w.unchanged ? 'Unchanged' : w.written.join(', '));
    return w;
  } catch (err) {
    if (err?.name === 'AbortError') { job.cancel(); return null; }
    job.fail(err);
    // the folder missing or a Drive offline: said in the part; the page stays stale until the next change or Sync now
    await outcome({ error: String(err?.message || err).slice(0, 300) }).catch(() => {});
    return null;
  } finally {
    if (owner && owner === current) { owner.building = false; emit(last); }
  }
}

/** How long the export waits for the edits so far to be written (a save that fails or is refused never settles: the window builds it). */
const SAVE_WAIT_MS = 30_000;

/** The key of what the page is made from, in the app: the saved head as the folder holds it, the app's build, the Word files' stamps. */
async function appPageInputs(folder, s, RP, setting) {
  const [SI, RS, P] = await Promise.all([import('./summary-sync-inputs.mjs'), import('./review-state.mjs'), import('./projects.mjs')]);
  const headText = await P.savedHeadText();
  if (!headText) return null;
  const build = await fetch(new URL('../app-info.json', import.meta.url)).then(r => (r.ok ? r.text() : ''), () => '');
  const docs = [];
  for (const rel of RP.manuscriptDocs(RS.externalOutputs(s).manuscript || null)) { const st = await folder.stat(rel).catch(() => null); docs.push([rel, st?.exists ? `${st.mtime}:${st.size}` : '']); }
  return SI.pageInputsKey({ headText, build, docs, stem: setting.stem || '', folder: setting.destinationId || setting.folder || '' });
}
/** Whether the folder still holds a page of this name ("<stem> <date>.html" or "<stem> vN.html"). */
export async function hasPage(folder, stem) {
  const names = await folder.list('').catch(() => []);
  return names.some(e => !e.dir && e.name.startsWith(`${stem} `) && /\.html$/i.test(e.name));
}
/** The inputs key of the page this computer last wrote for a project (localStorage: a convenience; without it the page is built). */
function memo(key, value) {
  const k = `lykos.summary.inputs:${key}`;
  try { if (value === undefined) return localStorage.getItem(k); localStorage.setItem(k, value); } catch { /* no storage: built each time */ }
  return null;
}

/** Sync now: builds and writes at once, whatever the switch says (it needs a folder). In a browser the press may grant the folder again. */
export async function syncNow() {
  if (syncWhere() === 'browser') await targetFolder({ ask: true }).catch(() => {});
  if (current) await current.scheduler.now(); else await buildAndWrite();
  return readSetting();
}

/**
 * Follows the open project: a change to what its page shows (the store, or the manuscript's Word files on disk) starts the two-minute wait
 * while its setting is on. A project that closes stops it; another that opens starts its own. Called once, when the shell is idle.
 */
let following = null;
export function startSummarySync() {
  return following ||= followOpenProject().then(stop => () => { stop(); following = null; });
}
async function followOpenProject() {
  if (!syncWhere()) return () => {};
  const store = await import('../store.mjs');
  // what every project needs; the page's own modules (lib/results-page.mjs and its graph) load only once a project's Sync is on
  const [FP, RS, P] = await Promise.all([import('./folder-poll.mjs'), import('./review-state.mjs'), import('./projects.mjs')]);
  const stopAll = () => { if (!current) return; current.scheduler.close(); for (const s of current.stops) s(); current = null; };
  function follow() {
    const key = keyIn(P);
    if (current?.key === key) return;
    stopAll();
    if (!key) { emit(null); return; }
    const mine = { key, stops: [], scheduler: syncScheduler({ build: ctl => buildAndWrite({ ...ctl, project: key }) }) };
    current = mine;
    emit(null);
    // the setting as last read or written here (the part's own writes keep it current)
    const changed = () => { if (current === mine && !mine.loading && last?.sync && last.folder) mine.scheduler.changed(); };
    // a project opened with Sync on is looked at once, after the same two idle minutes: a new build of the app changes no data, but its
    // viewer (a Scales tab, a fix) is a new page, which writeResultsPage writes; the same data and viewer write nothing (plan §4.15j)
    settingFor(key).then(r => { if (current === mine && !last) { emit(r); changed(); } }, () => {});
    mine.stops.push(store.subscribe(staleWatch(store, changed)));
    // the manuscript's Word files are read from the folder: one edited in Word is a change too
    const stamps = new Map();
    mine.stops.push(FP.pollFolder(async paths => {
      if (FP.agentBookkeeping(paths)) return;
      if (!(last?.sync && last.folder)) { stamps.clear(); return; }
      const RP = await import('./results-page.mjs');
      const f = P.activeFolder(), docs = RP.manuscriptDocs(RS.externalOutputs(store.get()).manuscript || null);
      for (const rel of docs) {
        const st = await f?.stat(rel).catch(() => null), stamp = st?.exists ? `${st.mtime}:${st.size}` : '';
        if (stamps.has(rel) && stamps.get(rel) !== stamp) changed();
        stamps.set(rel, stamp);
      }
    }, 10_000));
  }
  const offClose = store.onProjectClose(stopAll);
  const offEmit = store.subscribe(follow);
  follow();
  return () => { offClose(); offEmit(); stopAll(); };
}
