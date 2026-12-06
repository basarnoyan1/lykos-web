// The resampling of the change syntheses catches up by itself (the owner, 22 Nov 2026: "the data should update automatically"): the
// permutation p of each moderator test and the trial bootstrap of the sham/active ratio, which only tools/lykos-change-resampling.mjs ran,
// so after any data change they read "not run on the current data" until someone ran it.
//
// When the record has settled (SETTLE_MS after the last research change), the change synthesis' inputs are read (lib/change-records.mjs
// changeInputs, as the Syntheses page reads them; handing them over clones 10 MB of rows on Sham, 13 to 16 ms in Node) and handed to a worker of its own (lib/resampling-worker.mjs): the page's thread only
// reads the inputs and writes the results. The worker runs the tasks whose stored result is not of their data now (each task keyed by the
// fingerprint of the data it reads, lib/change-synthesis.mjs resamplingTasks), a chunk at a time, keeping each chunk in IndexedDB, so a new
// change that moves the inputs stops it (the worker is ended) and the next one resumes from the chunks kept. A change that leaves the inputs as
// they were does not stop it. The results are written in one update when every task is done, and only while the inputs are those the worker
// read: each write is a new set of inputs, which the Syntheses page fits again. Never a step of Undo: the write waits while a gesture is
// recent or a step is open (store/undo.mjs), as lib/auto-rerun.mjs's does. Its progress is a job (lib/jobs.mjs). Loaded when the shell is
// idle (app.mjs) for a project whose plan has moderators.
import { store$get as get, store$update as update, store$subscribe as subscribe, store$projectGeneration as projectGeneration, store$inUpdate as inUpdate, store$viewOnly as viewOnly, store$getIndexVersion as getIndexVersion, store$sectionsVersion as sectionsVersion } from "../boot.mjs";
import { store_undo$gestureAt as gestureAt, store_undo$GESTURE_MS as GESTURE_MS, store_undo$historyOf as historyOf } from "../boot.mjs";
import { changeInputs, changeInputsKnown, changeInputSteps, rememberChangeInputs } from './change-records.mjs';
import { lib_jobs$$ns as jobs } from "../boot.mjs";
import { lib_idle$sinceInput as sinceInput, lib_idle$QUIET as QUIET } from "../boot.mjs";

export const SETTLE_MS = 10_000;
// Reading the inputs costs the page's thread about 200 ms on the Sham review (2,377 arms, 10 MB of rows; Node, 23 Nov 2026), so it waits until
// the window has been left alone for IDLE_MS (no key, press, input, drop or paste) and happens only when a section they are made of moved.
export const IDLE_MS = 20_000;
/** The project's sections lib/change-records.mjs changeInputs reads (app/test/resampling-job.test.mjs checks the list). */
// dataLayout and cellProofs: a converted project's value proofs (lib/cells.mjs valuesApart), read with the values
export const INPUT_SECTIONS = ['assessments', 'fulltext', 'instruments', 'papers', 'synthesis', 'templates', 'values', 'dataLayout', 'cellProofs'];
const quiet = () => !inUpdate() && Date.now() - gestureAt >= GESTURE_MS && !historyOf().grouping;
const wanted = s => !!s?.synthesis?.change?.moderators?.terms?.length;
const defaultWorker = () => new Worker(new URL('./resampling-worker.mjs', import.meta.url), { type: 'module' });
let makeWorker = typeof Worker !== 'undefined' ? defaultWorker : null;

let started = false, enabled = true, timer = null, writing = false, seen = -1, generation = -1, settleMs = SETTLE_MS, idleMs = IDLE_MS;
let openedAt = 0;        // A newly opened project has not yet had an idle period, even before the first gesture.
let job = null;          // { worker, key, version, generation, names, results, finished, handle }
let failedKey = null;    // the inputs a run failed or was stopped on: not tried again until they change
let currentKey = null;   // the inputs whose every result is stored: nothing to run until they change
const listeners = new Set();
const say = e => { for (const fn of listeners) try { fn(e); } catch { /* a listener's fault */ } };

/** Ends the running worker, if any. */
function end(reason) {
  if (!job) return;
  try { job.worker.terminate?.(); } catch { /* gone */ }
  if (job.handle && !job.closed) { job.closed = true; reason === 'failed' ? job.handle.fail('The resampling could not be run') : job.handle.cancel(); }
  say({ type: 'ended', reason, key: job.key });
  job = null;
}

/** Reads the inputs once the record has settled, and starts, keeps or ends the worker. Answers what it did ('none', 'kept', 'started', 'waiting'). */
export function check() {
  timer = null;
  if (!enabled || viewOnly()) return 'none';
  if (generation !== projectGeneration()) { end('project'); generation = projectGeneration(); openedAt = Date.now(); seen = -1; failedKey = currentKey = null; }
  const s = get();
  if (!wanted(s)) { end('no plan'); seen = getIndexVersion(); return 'none'; }
  if (!quiet()) { schedule(); return 'waiting'; }
  const v = sectionsVersion(...INPUT_SECTIONS);
  if (v === seen) return 'none';
  const idle = Date.now() - Math.max(openedAt, gestureAt);
  if (idle < idleMs) { schedule(idleMs - idle + 50); return 'waiting'; }
  // reading the inputs held the page's thread 315 to 543 ms on Sham in the desktop window (29 Nov 2026) and a pointer is no gesture: they
  // are read a slice at a time (SLICE ms, then the next task), and only while the pointer and keys have been still QUIET ms (the sidebar's
  // hover, which WebKit applies on this thread)
  const moved = sinceInput();
  if (moved < QUIET) { schedule(QUIET - moved + 50); return 'waiting'; }
  const known = changeInputsKnown(s);
  if (!known) { readInParts(s, v); return 'reading'; }
  return begin(known, v);
}

const SLICE = 12;
let reading = null;   // { s, v, done }: the inputs being read in parts, for the sections' version v
/** Reads the inputs of `s` across tasks, then begins with them; a moved input section or another project drops the read and schedules a check. */
function readInParts(s, v) {
  if (reading?.s === s && reading.v === v) return;
  let finish;
  const r = reading = { s, v, done: new Promise(res => { finish = res; }) }, gen = projectGeneration(), steps = changeInputSteps(s);
  const stop = what => { if (reading === r) reading = null; finish(what); };
  const slice = () => {
    if (reading !== r) return finish('none');
    if (!enabled || projectGeneration() !== gen || get() !== s || sectionsVersion(...INPUT_SECTIONS) !== v) { stop('none'); schedule(); return; }
    const moved = sinceInput();
    if (moved < QUIET) { setTimeout(slice, QUIET - moved + 20); return; }
    const t = performance.now();
    try {
      do {
        const step = steps.next();
        if (step.done) { if (reading === r) reading = null; finish(begin(rememberChangeInputs(s, step.value), v)); return; }
      } while (performance.now() - t < SLICE);
    } catch { stop('none'); return; }   // a section still on disk: the next change looks again
    setTimeout(slice, 0);
  };
  setTimeout(slice, 0);
}
/** For a test: what the inputs being read in parts came to ('started', 'kept', 'none'), or null when none are being read. */
export const inputsRead = () => reading?.done ?? null;

/** Starts, keeps or ends the worker for the inputs read at the sections' version `v`. */
function begin(inputs, v) {
  seen = v;
  if (!inputs) { end('no plan'); return 'none'; }
  if (job && job.key === inputs.key) { job.version = v; return 'kept'; }
  end('changed');
  if (inputs.key === failedKey || inputs.key === currentKey || !makeWorker) return 'none';
  let worker;
  try { worker = makeWorker(); } catch { makeWorker = null; return 'none'; }
  const j = job = { worker, key: inputs.key, version: v, generation: projectGeneration(), names: [], results: {}, handle: null, closed: false };
  worker.onmessage = e => receive(j, e.data || {});
  worker.onerror = () => { if (job === j) { failedKey = j.key; end('failed'); } };
  try { worker.postMessage({ rows: inputs.rows, plan: inputs.plan }); } catch { failedKey = j.key; end('failed'); return 'none'; }
  say({ type: 'started', key: j.key });
  return 'started';
}

function receive(j, m) {
  if (job !== j) return;
  if (j.handle?.stopped?.()) { failedKey = j.key; end('stopped'); return; }   // stopped from the job list: not run again on these inputs
  if (m.type === 'plan') {
    j.names = m.names || [];
    if (!j.names.length) { currentKey = j.key; end('current'); return; }
    j.handle = jobs.start('resampling', 'Resampling of the change syntheses', { total: j.names.length });
    j.handle.count(0, j.names.length); j.handle.progress(`0 of ${j.names.length} tests`);
  } else if (m.type === 'chunk') {
    const n = Object.keys(j.results).length;
    j.handle?.progress(`${n} of ${j.names.length} tests; ${m.name}, chunk ${m.done} of ${m.of}`);
  } else if (m.type === 'result') {
    j.results[m.name] = m.result;
    const n = Object.keys(j.results).length;
    j.handle?.count(n, j.names.length); j.handle?.progress(`${n} of ${j.names.length} tests`);
    say({ type: 'result', name: m.name });
  } else if (m.type === 'done') { try { j.worker.terminate?.(); } catch { /* gone */ } write(j); }
  else if (m.type === 'error') { console.warn('[resampling]', m.error); failedKey = j.key; end('failed'); }
}

/** The finished results, written once the window is quiet, and only while the record holds the inputs the worker read. */
function write(j) {
  if (job !== j) return;
  if (!quiet()) { setTimeout(() => write(j), 300); return; }
  if (j.generation !== projectGeneration()) { end('project'); return; }
  if (sectionsVersion(...INPUT_SECTIONS) !== j.version) {
    // a section moved while it ran: its inputs are read again (once the window is idle) to know whether these results still belong to them
    const idle = Date.now() - Math.max(openedAt, gestureAt);
    if (idle < idleMs) { setTimeout(() => write(j), idleMs - idle + 50); return; }
    let key = null;
    try { key = changeInputs(get())?.key ?? null; } catch { /* a section on disk: read again by the next check */ }
    if (key !== j.key) { end('changed'); seen = -1; schedule(0); return; }
    j.version = sectionsVersion(...INPUT_SECTIONS);
  }
  const n = Object.keys(j.results).length;
  writing = true;
  try {
    update(st => {
      const c = st.synthesis?.change; if (!c) return st;
      c.resampling = { ...(c.resampling || {}), results: { ...(c.resampling?.results || {}), ...j.results } };
      return st;
    });
  } catch (err) { console.warn('[resampling]', err); failedKey = j.key; end('failed'); return; } finally { writing = false; }
  seen = sectionsVersion(...INPUT_SECTIONS);   // its own write is no change to look at
  if (j.handle && !j.closed) { j.closed = true; j.handle.done(`${n} ${n === 1 ? 'test' : 'tests'} run on the current data`); }
  job = null;
  say({ type: 'written', count: n });
}

/** Arms the wait: a check `ms` after the last change. */
export function schedule(ms = settleMs) {
  if (!enabled) return;
  clearTimeout(timer);
  timer = setTimeout(check, ms);
  timer.unref?.();
}
/** Starts hearing the store (once), and checks what the open project needs. */
export function startResampling() {
  if (started) return;
  started = true;
  let v = getIndexVersion();   // a research change moves the index version; a job's progress or a notice does not
  subscribe(() => { if (writing || getIndexVersion() === v) return; v = getIndexVersion(); schedule(); });
  schedule(0);
}
/** For a test: the scheduler off or on, the worker it starts (a function that returns { postMessage, terminate, onmessage }), the waits. */
export function setResampling({ on = enabled, worker = makeWorker, settle = settleMs, idle = idleMs } = {}) { enabled = !!on; makeWorker = worker; settleMs = settle; idleMs = idle; if (!enabled) { clearTimeout(timer); timer = null; end('off'); } }
export const onResampling = fn => { listeners.add(fn); return () => listeners.delete(fn); };
export const running = () => (job ? { key: job.key, names: [...job.names], done: Object.keys(job.results).length } : null);
