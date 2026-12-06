// Kept results run again by themselves when what they read changes (plan §2, "Versions"; the owner, 19 Nov 2026: "i want all the stats in the
// app always uptodate automatically"). Slice 1: a kept dataset analysis (s.datasetAnalyses, stale by lib/dataset-analysis-core.mjs isStale)
// and a pooled effect the JavaScript engines give (stale by lib/analysis-inputs.mjs pooledInputStatus; lib/pooled-plan.mjs rerunPooled).
// A result that had what only R gives gets the Run's own R step behind its JavaScript update once the person is idle (R_IDLE_MS); a model only R gives stays stale.
//
// The trigger is what each result reads (its input snapshot), not the store's version: any change arms a wait of DELAY_MS, and the pass then
// runs only the results whose snapshot differs from the one they were run on. One pass at a time, one result at a time; each result is computed
// outside an update, the pass yields, and the result is written only if its inputs are still those it read (lib/analysis-run-guard.mjs). The
// write goes through the save path a Run uses (lib/i2-q.mjs saveAnalysis, lib/result-versions.mjs keepDatasetEntry), so a changed result adds a
// version and a linked manuscript number reads as changed. It is never a step of Undo: it waits while a gesture is recent or a step is open
// (store/undo.mjs). Not indexNeutral: the live figures and the display checks read the results. A result that could not be run is not tried
// again until what it reads changes. Loaded when the shell is idle (app.mjs), and a pass runs then, for what a CLI or MCP write changed.
import { store$get as get, store$update as update, store$subscribe as subscribe, store$projectGeneration as projectGeneration, store$inUpdate as inUpdate, store$viewOnly as viewOnly, store$getIndexVersion as getIndexVersion } from "../boot.mjs";
import { store_undo$gestureAt as gestureAt, store_undo$GESTURE_MS as GESTURE_MS, store_undo$historyOf as historyOf } from "../boot.mjs";
import { analysisRunGuard } from './analysis-run-guard.mjs';
import { pooledInputs, pooledInputStatus } from './analysis-inputs.mjs';
import { lib_outcomes$PRIMARY as PRIMARY, lib_outcomes$analysisOf as analysisOf } from "../boot.mjs";
import { saveAnalysis } from './i2-q.mjs';
import { keepDatasetEntry, withResultData } from './result-versions.mjs';
import { changedSnapshots, applySnapshots, readyFigureReader } from './snapshot-datasets.mjs';
import { changedDerived, applyDerived } from './derived-columns.mjs';
import { setAutoRerunOn, noteFailed, noteDone, clearFailed } from './auto-rerun-state.mjs';
import { lib_shell_note$setNote as setNote, lib_shell_note$noteOf as noteOf } from "../boot.mjs";
import { sourceById, usedColumns, columnHash, schemaHash, identityHash, isStale, olderForm } from './dataset-analysis-core.mjs';
// the statistics (lib/dataset-analysis.mjs, the meta engines by lib/pooled-plan.mjs) load only when a result is stale
let heavy = null;
const loadHeavy = () => (heavy ||= Promise.all([import('./dataset-analysis.mjs'), import('./pooled-plan.mjs')]).then(([da, pp]) => ({ ...da, ...pp })));

export const DELAY_MS = 2000;
export const AUTHOR = 'Lykos';   // the versions an automatic run adds name it, not the person

const datasetSnapshot = (s, a) => { const d = sourceById(a.datasetId, s); if (!d) return 'gone'; const ids = usedColumns(a.inputs, a.kind); return [columnHash(d, ids), schemaHash(d, ids), identityHash(d), ids.filter(id => !d.columns.some(c => c.id === id)).join()].join('|'); };
const pooledSnapshot = (s, slot, a) => pooledInputs(s, a.moderator || '', a.measure, slot).snapshot;
/** What the result `key` reads now, as text ('' when it is gone). */
export function snapshotOf(s, key) {
  if (key.startsWith('dataset:')) { const a = (s.datasetAnalyses || []).find(x => x.id === key.slice(8)); return a ? datasetSnapshot(s, a) : ''; }
  const slot = key.slice(9), a = analysisOf(s, slot);
  return a ? pooledSnapshot(s, slot, a) : '';
}

/** The kept results whose inputs changed since they ran, or made before their kind gave more (olderForm): [{ key, snapshot }]. (A Run's R step on inputs that changed is discarded by its guard.) */
export function staleResults(s) {
  const out = [];
  for (const a of s.datasetAnalyses || []) if (isStale(a, s) || olderForm(a)) out.push({ key: `dataset:${a.id}`, snapshot: datasetSnapshot(s, a) });
  for (const slot of [PRIMARY, ...Object.keys(s.analyses || {}).filter(k => k !== PRIMARY)]) {
    const a = analysisOf(s, slot);
    if (a && a.inputSnapshot && pooledInputStatus(s, a, slot) === 'stale') out.push({ key: `analysis:${slot}`, snapshot: pooledSnapshot(s, slot, a) });
  }
  return out;
}

/** Whether the result `key` is still stale in `s`. */
const staleNow = (s, key) => (key.startsWith('dataset:') ? (s.datasetAnalyses || []).some(a => a.id === key.slice(8) && (isStale(a, s) || olderForm(a))) : (a => !!a && pooledInputStatus(s, a, key.slice(9)) === 'stale')(analysisOf(s, key.slice(9))));
/**
 * A run of automatic updates is one version: `write` saves, and when the version it adds follows an automatic version that was the latest
 * and is under MERGE_MS old, that one is taken out (a pause in typing must not push the kept versions out). Numbers are never reused: the
 * new version keeps its own. An older automatic version (one the manuscript may have taken its numbers from) stays.
 */
export const MERGE_MS = 10 * 60_000;
function merged(key, write) {
  return st => {
    const prev = st.resultVersions?.[key]?.at(-1);
    const out = write(st);
    const list = st.resultVersions?.[key];
    if (prev && prev.author === AUTHOR && Date.now() - Date.parse(prev.at || 0) < MERGE_MS && list?.at(-1) !== prev && list.includes(prev)) st.resultVersions = { ...st.resultVersions, [key]: list.filter(v => v !== prev) };
    return out ?? st;
  };
}

/**
 * `write` with what the update did in its version, against the version kept before it (an automatic version `merged` took out is not
 * the one compared with): `summarize(before, now)` gives the summary (a survival analysis: the patients whose data changed), and each test
 * that starts or stops being significant is its `message` (lib/key-results.mjs). `kr` is lib/key-results.mjs once loaded.
 */
let kr = null;
const loadKr = async () => (kr ||= await import('./key-results.mjs'));
/** The key results loaded, so a version written outside the window (lib/review-rerun.mjs) names the tests that changed significance too. */
export const loadNotes = loadKr;
export function noted(key, write, { summarize = null } = {}) {
  return st => {
    const out = write(st) ?? st, list = out.resultVersions?.[key], v = list?.at(-1), prev = list?.at(-2);
    if (!v || v.author !== AUTHOR || v.noted || !prev) return out;
    let shifts = [], summary = '';
    try { shifts = kr ? kr.significanceShifts(kr.keyResults(withResultData(out, key, prev.data)), kr.keyResults(out)) : []; } catch { shifts = []; }
    try { summary = summarize?.(prev.data, v.data) || ''; } catch { summary = ''; }
    const message = kr ? shifts.map(kr.shiftText).join('; ').slice(0, 160) : '';
    out.resultVersions = { ...out.resultVersions, [key]: [...list.slice(0, -1), { ...v, noted: true, ...(summary ? { summary } : {}), ...(message ? { message } : {}), ...(shifts.length ? { shifts } : {}) }] };
    return out;
  };
}

/** The result `key` computed again from `s` with the statistics `m` (loadHeavy): { write(st) } or { reason }. Pure: nothing is written. */
export function recompute(s, key, { runAnalysis, analysisEntry, rerunPooled }) {
  if (key.startsWith('analysis:')) {
    const slot = key.slice(9), r = rerunPooled(s, slot);
    if (!r.result) return { reason: r.reason };
    // a result that had what only R gives is kept as its Run keeps the JavaScript result while R runs behind it (checking), and R is asked for
    // `auto` marks it as this update's, so R is queued from the state itself (after a restart too) and R's answer lands only on it
    if (hadR(analysisOf(s, slot))) return { r: true, write: st => saveAnalysis(st, slot, { ...r.result, checking: true, auto: `ar${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` }, { author: AUTHOR }) };
    return { write: noted(key, merged(key, st => saveAnalysis(st, slot, r.result, { author: AUTHOR }))) };
  }
  const a = (s.datasetAnalyses || []).find(x => x.id === key.slice(8)), d = a && sourceById(a.datasetId, s);
  if (!d) return { reason: 'The table is no longer in the project' };
  const engine = a.implementation?.engineFingerprint ? { fingerprint: a.implementation.engineFingerprint } : null;
  const result = runAnalysis(structuredClone(d), a.kind, a.inputs || {}, a.options || {});
  const entry = { ...analysisEntry(d, a.kind, a.inputs || {}, a.options || {}, result, new Date().toISOString(), engine), ...(a.made ? { made: a.made } : {}) };
  return { write: merged(key, st => { keepDatasetEntry(st, entry, { author: AUTHOR }); return st; }) };
}

// ---- the scheduler ------------------------------------------------------------------------------------------------------------------------
const tried = new Map();   // key → the snapshot an attempt could not run on (this project only)
const rTried = new Map();   // R behind an automatic update: key → the `auto` mark of the result R failed on
let triedGeneration = -1, rTimer = null, rRunning = false, rEnabled = true, runROverride = null, timer = null, running = false, again = false, writing = false, started = false, enabled = true, lastUpdated = 0, statusT = null;
/** Neither a gesture nor an open step of Undo: a write now is no step. */
const quiet = () => !inUpdate() && Date.now() - gestureAt >= GESTURE_MS && !historyOf().grouping;
const macrotask = () => new Promise(r => setTimeout(r, 0));
/** Whether a kept pooled result holds what only R gives, or waited for R (an R step was due when it was kept: checking, or an automatic one). */
const R_PARTS = ['svg', 'funnel', 'egger_p', 'loo_est', 'tau2_lo', 'i2_lo'];
export const hadR = a => !!a && (a.engine === 'r' || !!a.checking || !!a.auto || R_PARTS.some(k => a[k] != null));

/**
 * One pass: every stale result not already tried on its inputs, one at a time. `yieldTo` runs between a result's computing and its write.
 * Answers { updated, discarded, failed, deferred } (counts; deferred when a gesture held the pass).
 */
export async function runPass({ yieldTo = macrotask } = {}) {
  const out = { updated: 0, discarded: 0, failed: 0, deferred: false };
  if (!enabled || viewOnly()) return out;
  newProject();
  // a kept analysis of an output's or a figure's rows: those rows read again from their recipe first, so a change marks it stale below
  try {
    await readyFigureReader(get());
    // and a dataset column derived from the cited run (lib/derived-columns.mjs) recomputed from the run's record
    const changed = changedSnapshots(get()), derived = changedDerived(get());
    if ((changed.length || derived.length) && quiet()) { writing = true; try { update(st => applyDerived(applySnapshots(st, changed), derived)); } finally { writing = false; } out.refreshed = changed.length + derived.length; }
  } catch { /* a section still on disk: the next change tries again */ }
  let todo;
  try { todo = staleResults(get()).filter(j => tried.get(j.key) !== j.snapshot); } catch { return out; }   // a section still on disk: the next change tries again
  await pooledAndDataset(todo, out, yieldTo);
  if (out.deferred) return out;
  // and the kept results of other kinds JavaScript runs (propensity designs); R's wait for the R pass, which this pass arms
  let jobs = [];
  try { jobs = await pendingKinds(get(), false); } catch { jobs = []; }
  for (const job of jobs) {
    const r = await kindStep(job, {});
    if (r === 'deferred') { out.deferred = true; break; }
    out[r === 'ran' ? 'updated' : r]++;
  }
  return out;
}
async function pooledAndDataset(todo, out, yieldTo) {
  if (!todo.length) return;
  const m = await loadHeavy();
  await loadKr();
  for (const job of todo) {
    const guard = analysisRunGuard(get, st => snapshotOf(st, job.key), projectGeneration);
    if (guard.inputs !== job.snapshot) continue;   // changed since the list was made: the next pass has it
    let r;
    try { r = recompute(get(), job.key, m); } catch (err) { r = { reason: String(err?.message || err) }; }
    await yieldTo(job);
    if (guard.reason()) { out.discarded++; continue; }   // what it read changed while it ran: not kept, and run again on the next pass
    if (!r.write) { tried.set(job.key, job.snapshot); noteFailed(job.key, r.reason); out.failed++; continue; }
    if (!quiet()) { out.deferred = true; break; }
    writing = true;
    try { update(r.write); } catch { r = null; } finally { writing = false; }
    // settled only if the write made it current (two kept entries alike would otherwise be written on every pass)
    if (r && !staleNow(get(), job.key)) { out.updated++; noteDone(job.key); if (r.r) scheduleR(); } else { tried.set(job.key, snapshotOf(get(), job.key)); noteFailed(job.key, 'Still reads as changed after its run'); out.failed++; }
  }
  return out;
}

const newProject = () => { if (triedGeneration !== projectGeneration()) { tried.clear(); rTried.clear(); clearFailed(); triedGeneration = projectGeneration(); } };

// ---- R behind an automatic update ---------------------------------------------------------------------------------------------------------
// The same R step a Run runs behind its JavaScript result (lib/pooled-plan.mjs pairwiseR / comparisonR and their FromR), only once the person has
// left the window alone for R_IDLE_MS (no key, press, input, drop or paste: store/undo.mjs gestureAt), one at a time, once per input snapshot.
export const R_IDLE_MS = 20_000;
/**
 * What waits for R, read from the state (so a restart, an Undo or a rename loses nothing): each pooled result an automatic update kept as
 * checking, whose inputs are still those it was run on by pooledInputStatus (names are not inputs). [{ key, slot, kept }].
 */
export function pendingR(s) {
  const out = [];
  for (const slot of [PRIMARY, ...Object.keys(s.analyses || {}).filter(k => k !== PRIMARY)]) {
    const a = analysisOf(s, slot), key = `analysis:${slot}`;
    if (a?.checking && a.auto && rTried.get(key) !== a.auto && pooledInputStatus(s, a, slot) === 'current') out.push({ key, slot, kept: a });
  }
  return out;
}
/**
 * The other kept results that run again by themselves (lib/rerun-kinds.mjs: the saved survival analysis and its sensitivity analyses,
 * diagnostic accuracy, the network, advanced R analyses, propensity designs), not already tried on what they read now. `r`: R's jobs
 * (runRPass, once the person has left the window alone) or JavaScript's (runPass). Their code loads only when the project keeps one.
 */
let kindsMod = null;
const loadKinds = async () => (kindsMod ||= await import('./rerun-kinds.mjs'));
const keepsKinds = s => !!(s.survival || s.dta || s.nma?.result || s.survivalSensitivity?.length || s.advancedAnalyses?.length || s.propensityAnalyses?.length);
export async function pendingKinds(s, r) {
  if (!keepsKinds(s)) return [];
  const m = await loadKinds();
  return (await m.staleKinds(s)).filter(j => j.r === r && (r ? rTried : tried).get(j.key) !== j.snapshot);
}
/**
 * One such job run and kept: 'ran', 'discarded', 'failed' or 'deferred'. Guarded on the inputs it was listed with and on the very result
 * listed (a Run on its page since writes its own: this one is then not kept); with the settings it was run with; a run that cannot be made
 * is tried once per change and waits for Run with its reason; written as a version through noted() and merged().
 */
async function kindStep(job, { idleMs, runR }) {
  if (job.r && Date.now() - gestureAt < idleMs) return 'deferred';
  const memo = job.r ? rTried : tried;
  const guard = analysisRunGuard(get, st => (job.live(st) === job.token ? job.inputs(st) : 'replaced'), projectGeneration);
  if (guard.inputs !== job.snapshot) return 'discarded';
  const fail = reason => { memo.set(job.key, job.snapshot); noteFailed(job.key, reason); return 'failed'; };
  const r = await kindsMod.runJob(job, get(), job.r ? (runR || await loadR()) : null);
  if (job.r) while (!guard.reason() && !quiet()) await sleep(300);   // never a step of Undo
  else if (!guard.reason() && !quiet()) return 'deferred';
  if (guard.reason()) return 'discarded';
  if (!r.result) return fail(r.reason);
  await loadKr();
  writing = true;
  try { update(noted(job.key, merged(job.key, st => job.write(st, r.result, { author: AUTHOR })), { summarize: job.summarize })); } finally { writing = false; }
  // settled only if the write made it current (else it would be written on every pass)
  if (job.stale(get())) { memo.set(job.key, job.inputs(get())); noteFailed(job.key, 'Still reads as changed after its run'); return 'failed'; }
  noteDone(job.key);
  return 'ran';
}

/** The live result is the one this update kept (its mark), with the settings it ran on: a Run since (say REML to DL) is not overwritten. */
const sameRun = (a, b) => !!a && !!b && a.auto === b.auto && ['measure', 'method', 'moderator'].every(k => (a[k] || '') === (b[k] || ''))
  && (a.settings?.ci ?? a.test) === (b.settings?.ci ?? b.test) && a.settings?.pi === b.settings?.pi;
const loadR = () => import('./r.mjs').then(m => m.runR);
const sleep = ms => new Promise(r => { const t = setTimeout(r, ms); t.unref?.(); });
/**
 * One R pass over what waits. `idleMs`: how long the person must have left the window alone; `runR` replaces the engine (a test's stub).
 * Answers { ran, discarded, failed, deferred }.
 */
export async function runRPass({ idleMs = R_IDLE_MS, runR = runROverride } = {}) {
  const out = { ran: 0, discarded: 0, failed: 0, deferred: false };
  if (!enabled || !rEnabled || viewOnly()) return out;
  newProject();
  // a kept analysis of an output's or a figure's rows: those rows read again from their recipe first, so a change marks it stale below
  try {
    await readyFigureReader(get());
    // and a dataset column derived from the cited run (lib/derived-columns.mjs) recomputed from the run's record
    const changed = changedSnapshots(get()), derived = changedDerived(get());
    if ((changed.length || derived.length) && quiet()) { writing = true; try { update(st => applyDerived(applySnapshots(st, changed), derived)); } finally { writing = false; } out.refreshed = changed.length + derived.length; }
  } catch { /* a section still on disk: the next change tries again */ }
  let todo;
  try { todo = pendingR(get()); } catch { return out; }
  for (const { key, slot, kept } of todo) {
    if (Date.now() - gestureAt < idleMs) { out.deferred = true; break; }
    // the inputs as pooledInputStatus reads them (names left out), and the very result this update kept, with the settings it ran on
    const guard = analysisRunGuard(get, st => (sameRun(analysisOf(st, slot), kept) && pooledInputStatus(st, kept, slot) === 'current' ? 'same' : 'changed'), projectGeneration);
    if (guard.inputs !== 'same') continue;
    const m = await loadHeavy(), p = m.rerunPooled(get(), slot);
    if (!p.plan) { rTried.set(key, kept.auto); out.failed++; continue; }
    let res = null;
    try { res = await (await import('./review-rerun.mjs')).pooledViaR(m, p, runR || await loadR()); }
    catch { rTried.set(key, kept.auto); out.failed++; }
    while (!guard.reason() && !quiet()) await sleep(300);   // never a step of Undo
    // the inputs changed, or the result is no longer this update's (a Run since) or its settings differ: not kept
    if (guard.reason()) { out.discarded++; continue; }
    // R's result in its place; or, as a Run does when R fails behind its JavaScript result, the JavaScript result no longer checking
    const a = res || { ...kept, checking: false };
    writing = true;
    try { update(noted(key, merged(key, st => saveAnalysis(st, slot, a, { author: AUTHOR })))); if (res) out.ran++; } finally { writing = false; }
  }
  if (out.deferred) return out;
  let jobs = [];
  try { jobs = await pendingKinds(get(), true); } catch { jobs = []; }
  for (const job of jobs) {
    const r = await kindStep(job, { idleMs, runR });
    if (r === 'deferred') { out.deferred = true; break; }
    out[r]++;
  }
  return out;
}
async function scheduleR() {
  if (!enabled || !rEnabled || rTimer) return;
  try { if (!pendingR(get()).length && !(await pendingKinds(get(), true)).length) return; } catch { return; }
  if (rTimer) return;
  rTimer = setTimeout(async () => {
    rTimer = null;
    if (rRunning) return;
    rRunning = true;
    let r = null;
    try { r = await runRPass(); if (r.ran) report(r.ran); if (r.discarded) await sleep(DELAY_MS); } catch (err) { console.warn('[auto-rerun R]', err); } finally { rRunning = false; }
    scheduleR();
  }, Math.max(500, gestureAt + R_IDLE_MS - Date.now() + 50));
  rTimer.unref?.();
}
/** The R step off or on (a test proves what it does by turning it off), and the engine it calls (a test's stub). */
export function setRStep(on, runR = runROverride) { rEnabled = !!on; runROverride = runR; }

/** The title bar's work slot says what was updated, for a while, when it names nothing else (lib/shell-note.mjs; plan v1: no status bar). */
function report(n) {
  lastUpdated = n;
  if (!n || noteOf('updated')) return;
  const text = `Updated ${n} ${n === 1 ? 'analysis' : 'analyses'}`;
  setNote('updated', text);
  clearTimeout(statusT);
  statusT = setTimeout(() => { if (noteOf('updated') === text) setNote('updated', ''); }, 8000);
}
export const updatedLast = () => lastUpdated;

async function pass() {
  timer = null;
  if (running) { again = true; return; }
  running = true;
  let r = null;
  try { r = await runPass(); report(r.updated); scheduleR(); } catch (err) { console.warn('[auto-rerun]', err); }
  finally { running = false; }
  if (again || r?.deferred || r?.discarded) { again = false; schedule(); }
}
/** Arms the wait: a pass DELAY_MS after the last change. */
export function schedule(ms = DELAY_MS) {
  if (!enabled) return;
  clearTimeout(timer);
  timer = setTimeout(pass, ms);
  timer.unref?.();
}
/** Starts hearing the store (once), and runs a pass for what changed while the app was closed. */
export function startAutoRerun() {
  if (started) return;
  started = true;
  setAutoRerunOn(() => enabled && !viewOnly());
  let seen = getIndexVersion();   // a research change moves the index version; a job's progress, a chat or a notice does not
  subscribe(() => { if (writing || getIndexVersion() === seen) return; seen = getIndexVersion(); schedule(); });
  schedule();
}
/** Turns the scheduler off or on (a test proves what it does by turning it off). */
export function setAutoRerun(on) { enabled = !!on;  if (!enabled) { clearTimeout(timer); timer = null; } }
