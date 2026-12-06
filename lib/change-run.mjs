// The change syntheses made off the page's thread (lib/change-worker.mjs): the Syntheses page asks for the list, or for the effects a figure
// draws, and has them at once when they were made for the project's inputs (its rows and plan; lib/change-records.mjs keeps them by
// inputs, so an edit elsewhere in the project does not fit them again). Otherwise the answers an earlier session kept for the same inputs
// and the same fitting code are read (IndexedDB lykos-change-syntheses: the last few, by a hash of the inputs; the fit is a pure function of
// its inputs and of the code the worker runs, whose hash the build writes as lykos-change-fit, app/fit-code.mjs: an install that leaves that
// code as it was keeps the fit, work queue row 26), and failing that the worker fits them and the page draws them when they arrive. Without a worker (Node, a
// failed start) they are made on the page's thread, as before.
import { changeInputSteps, rememberChangeInputs, changeInputsKnown, changeInputs, changeModel, madeOf, keepMade } from './change-records.mjs';
import { changeList } from './change-list.mjs';
import { effectFactsOf, synthesisFactsOf, associationOf } from './change-tables.mjs';
import { changeListFacts } from './change-list-facts.mjs';
import { listWords } from './change-list-items.mjs';
import { store$get as get, store$getVersion as getVersion, store$projectGeneration as projectGeneration, store$inUpdate as inUpdate, store$onProjectClose as onProjectClose } from "../boot.mjs";
import { idleRetire } from './idle-worker.mjs';

let worker = null, failed = false, seq = 0;
const FIT = typeof document !== 'undefined' ? document.querySelector('meta[name="lykos-change-fit"]')?.content || '' : '';
/** The worker's parts, in the order it answers them: the Syntheses list, the effects source, the syntheses source, the moderators' rule. */
export const PARTS = ['list', 'effects', 'table', 'association'];
const LAST = PARTS[PARTS.length - 1];
const runs = new Map();          // inputs key -> { id, settle: { part: resolve }, made: { part: value }, ready: { part: Promise } }
const byId = new Map();          // worker job id -> key
const threw = new Set();         // inputs the worker could not take or fit: the page's thread makes them (and says what failed)
// ended once it has fitted everything asked of it and nothing new came (lib/idle-worker.mjs): its heap holds the last model's garbage
const retire = idleRetire(() => { if (worker) { worker.terminate?.(); worker = null; } }, () => runs.size === 0);

onProjectClose(() => {
  retire.cancel();
  if (worker) { worker.terminate?.(); worker = null; }
  for (const run of runs.values()) for (const part of PARTS) run.settle[part](false);
  runs.clear(); byId.clear(); threw.clear(); failed = false;
});

// whether a worker can be had: it is started only when something has to be fitted (an answer kept from an earlier session needs none)
const canWork = () => !failed && typeof Worker !== 'undefined';
/** Whether these inputs are fitted on the page's thread: no worker can be had, or the worker could not take or fit them. */
export const fitsHere = key => !canWork() || threw.has(key);
function getWorker() {
  if (worker || !canWork()) return worker;
  try {
    worker = new Worker(new URL('./change-worker.mjs', import.meta.url), { type: 'module' });
    const started = worker;
    worker.onmessage = e => {
      const { id, part, value, error } = e.data || {}, key = byId.get(id), run = runs.get(key);
      if (!run) return;
      if (error) { byId.delete(id); runs.delete(key); threw.add(key); for (const p of PARTS) run.settle[p](false); if (!runs.size) retire.idle(); return; }
      keepMade(key, part, value); run.settle[part]?.(true);
      run.made[part] = value;
      if (part === LAST) { byId.delete(id); runs.delete(key); keep(key, run.made); if (!runs.size) retire.idle(); }
    };
    worker.onerror = () => { if (started !== worker) return; failed = true; worker = null; for (const r of runs.values()) for (const p of PARTS) r.settle[p](false); runs.clear(); byId.clear(); };
  } catch { failed = true; worker = null; }
  return worker;
}

/**
 * The project's change list when it is made for its inputs, else null: the inputs are read and the worker started after the page has
 * drawn (reading the rows from the extraction takes tens of milliseconds on a large review). Without a worker it is made now.
 */
export function changeListNow(s) {
  if (!s?.synthesis?.change) return [];
  if (!canWork()) return changeList(s);
  const known = changeInputsKnown(s), e = known && madeOf(known);
  if (e?.list) return listWords(e.list);
  if (known && threw.has(known.key)) return changeList(s);
  return null;
}

const preparing = new WeakMap();
/** Makes identical inputs across page tasks. A project switch or an edit while yielding discards the unfinished rows. */
export function changeInputsInParts(s, { turn = afterFrame, slice = 16 } = {}) {
  const known = changeInputsKnown(s);
  if (known) return Promise.resolve(known);
  if (!s?.synthesis?.change) return Promise.resolve(null);
  const generation = projectGeneration(), live = s === get(), version = live ? getVersion() : null;
  const active = preparing.get(s);
  if (active?.generation === generation && active.version === version) return active.promise;
  const current = () => projectGeneration() === generation && (!live || (s === get() && getVersion() === version && !inUpdate()));
  const prepare = async () => {
    const steps = changeInputSteps(s);
    for (;;) {
      await turn();
      if (!current()) return null;
      const ready = changeInputsKnown(s);  // a synchronous reader may already have finished the same work
      if (ready) return ready;
      const start = performance.now();
      do {
        const step = steps.next();
        if (step.done) return rememberChangeInputs(s, step.value);
      } while (performance.now() - start < slice);
    }
  };
  const promise = prepare().finally(() => { if (preparing.get(s)?.promise === promise) preparing.delete(s); });
  preparing.set(s, { generation, version, promise });
  return promise;
}

/**
 * Resolves when `part` (one of PARTS: 'list', 'effects', 'table' or 'association') is made for the project's inputs (true), or when the worker
 * could not make it or the project changed (false). The inputs are prepared across frames before the worker starts.
 */
export async function changeReady(s, part = 'list', { workerOnly = false } = {}) {
  if (!s?.synthesis?.change) return true;
  if (!canWork()) return globalThis.__lykosFitStore ? fromStore(s, part, globalThis.__lykosFitStore) : !workerOnly;
  const generation = projectGeneration(), live = s === get(), version = live ? getVersion() : null;
  const current = () => generation === projectGeneration() && (!live || (s === get() && getVersion() === version));
  const inputs = changeInputsKnown(s) || await changeInputsInParts(s, { turn: afterFrame });
  if (!current()) return false;
  if (!inputs || madeOf(inputs)[part]) return true;
  if (!canWork() || threw.has(inputs.key)) return !workerOnly;
  if (!runs.has(inputs.key)) {
    const got = await kept(inputs.key);
    if (!current()) return false;
    if (got && PARTS.every(p => got[p])) { for (const p of PARTS) keepMade(inputs.key, p, got[p]); return true; }
    if (madeOf(inputs)[part]) return true;
    await afterFrame();
    if (!current()) return false;
  }
  return (await start(inputs)[part]) && current();
}
const afterFrame = () => new Promise(r => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => setTimeout(r, 0)) : setTimeout(r, 0)));

function start(inputs) {
  let run = runs.get(inputs.key);
  if (run) return run.ready;
  const settle = {}, ready = {};
  for (const p of PARTS) ready[p] = new Promise(r => { settle[p] = r; });
  run = { id: ++seq, settle, made: {}, ready };
  runs.set(inputs.key, run); byId.set(run.id, inputs.key); retire.busy();
  // no worker, or a value it cannot be handed (a clone error), leaves the run to the page's thread
  try { getWorker().postMessage({ id: run.id, rows: inputs.rows, allRows: inputs.allRows, studyNames: inputs.studyNames, plan: inputs.plan }); } catch { runs.delete(inputs.key); byId.delete(run.id); threw.add(inputs.key); for (const p of PARTS) settle[p](false); }
  return run.ready;
}

// ---- the answers kept between sessions ----------------------------------------------------------------------------------------------
const DB = 'lykos-change-syntheses', STORE = 'made', KEEP = 6;
let dbP = null;
function db() {
  if (!dbP) dbP = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE); };
    req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
  });
  return dbP;
}
const hashes = new Map();   // inputs key -> its stored name
async function nameOf(key) {
  if (!hashes.has(key)) {
    const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)));
    hashes.clear(); hashes.set(key, `fit-${FIT}:${[...d].map(b => b.toString(16).padStart(2, '0')).join('')}`);
  }
  return hashes.get(key);
}
const usable = () => !!FIT && typeof indexedDB !== 'undefined' && !!globalThis.crypto?.subtle;
/** The answers an earlier session kept for these inputs and this fitting code: { list, effects, table, association }, or null. */
async function kept(key) {
  if (!usable()) return null;
  try {
    const name = await nameOf(key), d = await db();
    return await new Promise(resolve => { const r = d.transaction(STORE).objectStore(STORE).get(name); r.onsuccess = () => resolve(r.result || null); r.onerror = () => resolve(null); });
  } catch { return null; }
}
/** Keeps the worker's answers for the next session; only the last KEEP sets of inputs stay. */
async function keep(key, value) {
  if (!usable() || !PARTS.every(p => value[p])) return;
  try {
    const name = await nameOf(key), d = await db(), tx = d.transaction(STORE, 'readwrite'), st = tx.objectStore(STORE);
    st.put({ ...value, at: Date.now() }, name);
    const all = st.openCursor(), seen = [];
    all.onsuccess = () => { const c = all.result; if (c) { seen.push([c.value?.at || 0, c.key]); c.continue(); return; }
      seen.sort((x, y) => y[0] - x[0]).slice(KEEP).forEach(([, k]) => st.delete(k)); };
  } catch { /* nothing kept: the next session fits them again */ }
}

// ---- the answers kept between processes, in Node (27 Nov 2026) -----------------------------------------------------------------------
// Node has no worker and no IndexedDB, so every command-line export, MCP render, completeness check and summary-page worker fitted the
// syntheses again (about 27 s on the sham review, each time: "summary page runs take too much time and compute", the owner). A tool that
// sets globalThis.__lykosFitStore (tools/lib/fit-store.mjs: files under the cache, by the inputs' key and the fit code's hash) has the four
// parts read from it, or fitted once here, as the worker would, and kept for the next process.
async function fromStore(s, part, store) {
  const inputs = changeInputs(s);
  if (!inputs) return true;
  const e = madeOf(inputs);
  if (e[part]) return true;
  let got = null;
  try { got = await store.get(inputs.key); } catch { got = null; }
  if (got) for (const p of PARTS) if (got[p] && !e[p]) e[p] = got[p];
  if (e[part]) return true;
  // only the part asked for is made here (the model is fitted once for all of them), and added to what is kept
  const m = changeModel(s);
  e[part] = part === 'list' ? changeListFacts(m) : part === 'effects' ? effectFactsOf(m) : part === 'table' ? synthesisFactsOf(m) : (associationOf(m) || { none: true });
  try { await store.put(inputs.key, { [part]: e[part] }); } catch { /* kept nowhere: the next process fits them again */ }
  return true;
}
