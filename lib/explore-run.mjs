// Explore's questions and the change advice answered off the page's thread (lib/explore-worker.mjs). The page asks and draws the answer
// when it comes; without a worker (Node, a failed start, a value it cannot be handed) the same code runs here, after a turn, so a caller
// is asynchronous either way. Answers are not kept between sessions: each takes under a second, and kept here they would only push the
// change syntheses' fits out of their store (lib/change-run.mjs).
import { exploreWork, KEEP } from './explore-work.mjs';
import { store$onProjectClose as onProjectClose } from "../boot.mjs";
import { idleRetire } from './idle-worker.mjs';

let worker = null, failed = false, seq = 0;
const waiting = new Map();   // id → { resolve, reject, msg }
// the row sets this worker holds (lib/explore-work.mjs): a set is cloned across once, then each question names it (Sham's every-outcome
// set is 2.4 MB of rows; cloned with every press it was copied again for each question)
// it keeps the last KEEP sets it was handed (the same rule as lib/explore-work.mjs), so this list says what it still has
let held = new Set();
const hold = key => { held.delete(key); held.add(key); while (held.size > KEEP) held.delete(held.values().next().value); };

// ended after a while with no question (lib/idle-worker.mjs): the row sets it holds go with it, and the next question hands them over again
const retire = idleRetire(() => { if (worker) { worker.terminate?.(); worker = null; } held = new Set(); }, () => waiting.size === 0);

const here = msg => new Promise((resolve, reject) => setTimeout(() => { try { resolve(exploreWork({ ...msg, rowsKey: null })); } catch (err) { reject(err); } }, 0));
function settleAllHere() { const all = [...waiting.values()]; waiting.clear(); for (const w of all) here(w.msg).then(w.resolve, w.reject); }

onProjectClose(() => { retire.cancel(); if (worker) { worker.terminate?.(); worker = null; } failed = false; held = new Set(); for (const w of waiting.values()) w.reject(new Error('The project was closed')); waiting.clear(); });

/** No worker from now on (the Summary page's policy refuses one). */
export const answerOnThisThread = () => { failed = true; };
function getWorker() {
  if (worker || failed || typeof Worker === 'undefined') return worker;
  try {
    worker = new Worker(new URL('./explore-worker.mjs', import.meta.url), { type: 'module' });
    held = new Set();
    const started = worker;
    worker.onmessage = e => {
      const { id, value, error } = e.data || {}, w = waiting.get(id);
      if (!w) return;
      waiting.delete(id);
      if (!waiting.size) retire.idle();
      if (error) w.reject(new Error(error)); else w.resolve(value);
    };
    // a worker that does not start or dies: what it was asked is answered here, and so is everything after
    worker.onerror = () => { if (started !== worker) return; failed = true; worker = null; settleAllHere(); };
  } catch { failed = true; worker = null; }
  return worker;
}

function ask(msg) {
  const w = getWorker();
  if (!w) return here(msg);
  return new Promise((resolve, reject) => {
    const id = ++seq;
    retire.busy();
    waiting.set(id, { resolve, reject, msg });
    // a named row set the worker holds goes by its name; the first question of a set carries its rows
    const send = msg.rowsKey && held.has(msg.rowsKey) ? { ...msg, rows: undefined } : msg;
    try { w.postMessage({ ...send, id }); if (send.rows && msg.rowsKey) hold(msg.rowsKey); } catch { waiting.delete(id); if (!waiting.size) retire.idle(); here(msg).then(resolve, reject); }   // a value that cannot be cloned
  });
}

/** lib/change-explore.mjs explore(rows, opts), answered off the page's thread. `rowsKey` names the rows (the same key, the same rows): the
 *  worker keeps the last few sets it was handed, so a later question of the same set does not clone them again. */
export const exploreSoon = (rows, opts = {}, rowsKey = null) => ask({ kind: 'explore', rows, opts, rowsKey });
/** lib/change-gaps.mjs gapAnswer(show, prim, other, opts), off the page's thread (a permutation test takes seconds). */
export const gapsSoon = (show, prim, other = {}, opts = {}) => ask({ kind: 'gaps', show, prim, other, opts });
/** lib/change-advice.mjs changeAdviceSteps(prim, plan, opts) run to its end, off the page's thread. */
export const changeAdviceSoon = (prim, plan, opts = {}) => ask({ kind: 'advice', prim, plan, opts });
