// One copy of each repeated string in the open project's largest sections (28 Nov 2026, "the app should not feel like running a heavy
// app"). JSON.parse makes a new string for every occurrence, so the Sham review's 72,867 extracted values held 1,123,483 strings of which
// 49,676 differ (the same paper ids, field ids, sources, quotes and notes again and again): 71.9 MB of heap in Node, 29.8 MB with each
// string held once; valueChecks 34.5 to 10.5 MB, papers 3.4 to 0.6 MB (docs/footprint-2026-11.md, "Repeated strings").
// The pass replaces a string by an equal one, so nothing a reader, a save or a memo sees changes: no version moves and the saved text is
// the same. It runs in slices when the page is idle, never inside an update, and starts again from the top when the project changes
// under it (the objects it walks may no longer be the project's).
import { lib_timings$timing as timing } from "../boot.mjs";
import { store$get as get, store$inUpdate as inUpdate, store$projectGeneration as projectGeneration, store$unloadedSections as unloadedSections, store$sectionsVersion as sectionsVersion, store$subscribe as subscribe, store$onProjectClose as onProjectClose } from "../boot.mjs";

/** The sections worth a pass: each large and full of repeated strings on a review (analysisRuns when it has been read). */
export const SECTIONS = ['values', 'valueChecks', 'analysisRuns', 'papers', 'merged', 'templates'];
const SLICE_MS = 8;
// after a change to one of them (an edit, a folder sync), a new pass waits this long, so a session of edits makes one pass, not many
export const AGAIN_MS = 300_000;

/** Interns the strings of `value` in place through `pool` (a Map from a string to its kept copy), at most `budget` values a call:
 *  returns how many it replaced, and leaves on `stack` what it has not reached (empty when done). */
export function internInto(stack, pool, budget = Infinity) {
  let n = 0, seen = 0;
  while (stack.length && seen < budget) {
    const o = stack.pop();
    const keys = Array.isArray(o) ? null : Object.keys(o), len = keys ? keys.length : o.length;
    seen += len;
    for (let i = 0; i < len; i++) {
      const key = keys ? keys[i] : i, x = o[key];
      if (typeof x === 'string') { const k = pool.get(x); if (k === undefined) pool.set(x, x); else { o[key] = k; n++; } }   // an equal string: the kept copy, so this one can go
      else if (x !== null && typeof x === 'object') stack.push(x);
    }
  }
  return n;
}

/** Values visited between two steps: about 2 ms of work on the Sham review in Node. */
export const STEP = 20_000;

/**
 * The pass over the project's SECTIONS as steps of about STEP values each, so a caller can stop between steps. The pool is one for all
 * sections (a paper id is the same string in values and papers) and is let go when the pass ends. Returns how many strings it replaced.
 */
export function* internSteps(s, sections = SECTIONS, unloadedNow = unloadedSections()) {
  const pool = new Map(), unloaded = new Set(unloadedNow);
  let replaced = 0;
  for (const name of sections) {
    if (unloaded.has(name)) continue;   // a section left on disk: reading it here would load it
    const v = s?.[name];
    if (!v || typeof v !== 'object') continue;
    const stack = [v];
    // a frozen object (none is known) would refuse the write: the pass stops there for this section and goes on with the next
    while (stack.length) { try { replaced += internInto(stack, pool, STEP); } catch { break; } yield; }
  }
  return replaced;
}

let running = null, again = null, seen = -1, started = false, lastReplaced = 0;
/** How many strings the last finished pass replaced (a test, the measurement tour). */
export const internedLast = () => lastReplaced;
const version = () => sectionsVersion(...SECTIONS);
const idle = fn => (globalThis.requestIdleCallback ? requestIdleCallback(fn, { timeout: 5000 }) : setTimeout(fn, 50));

/** Starts the pass on the open project, now or when the page is next idle, unless one is running or nothing moved since the last. */
export function internSoon() {
  if (running || version() === seen) return;
  const generation = projectGeneration(), s = get(), at = version(), steps = internSteps(s), t0 = performance.now();
  let spent = 0;
  running = { generation };
  const slice = () => {
    if (!running || running.generation !== generation) return;
    // another project: its own pass follows the close. An edit meanwhile is harmless (a replaced object is only walked for nothing) and
    // moves the version, so a later pass takes the new objects
    if (projectGeneration() !== generation) { running = null; return; }
    if (inUpdate()) { idle(slice); return; }
    const t = performance.now();
    for (;;) {
      const r = steps.next();
      if (r.done) { running = null; seen = at; spent += performance.now() - t; timing('intern strings', t0, t0 + spent); lastReplaced = r.value; if (version() !== at) internLater(); return; }
      if (performance.now() - t >= SLICE_MS) break;
    }
    spent += performance.now() - t;
    idle(slice);
  };
  idle(slice);
}
function internLater(ms = AGAIN_MS) { clearTimeout(again); again = setTimeout(() => { again = null; internSoon(); }, ms); }

/** Loaded when the shell is idle after the first view (app.mjs): one pass now, another a while after the sections change. */
export function startInterning() {
  if (started) return;
  started = true;
  internSoon();
  subscribe(() => { if (!running && !again && version() !== seen) internLater(); });
  onProjectClose(() => { running = null; seen = -1; clearTimeout(again); again = null; internLater(5000); });
}
