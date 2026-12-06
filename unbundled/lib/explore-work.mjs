// One Explore question or change-advice request answered (lib/explore-worker.mjs runs it in a worker, lib/explore-run.mjs on the page's
// thread when there is no worker). A module of its own because the build replaces a worker entry with a stub that has no exports
// (app/bundle.mjs): the page must not import from lib/explore-worker.mjs itself.
// Messages: { id, kind: 'explore', rows, opts } | { id, kind: 'advice', prim, plan, opts } | { id, kind: 'gaps', show, prim, other, opts } → the answer.
import { explore } from './change-explore.mjs';
import { changeAdviceSteps } from './change-advice.mjs';
import { gapAnswer } from './change-gaps.mjs';

// the row sets handed with a `rowsKey` (lib/explore-run.mjs sends a set once): the last KEEP, the newest last
export const KEEP = 6;
const sets = new Map();
function rowsOf(msg) {
  if (!msg.rowsKey) return msg.rows;
  if (msg.rows) { sets.delete(msg.rowsKey); sets.set(msg.rowsKey, msg.rows); while (sets.size > KEEP) sets.delete(sets.keys().next().value); return msg.rows; }
  const rows = sets.get(msg.rowsKey);
  if (!rows) throw new Error('explore worker: the rows of this question were not handed over');
  return rows;
}

/** One message's answer, as the page's thread would make it (the same code, so the same numbers). */
export function exploreWork(msg) {
  if (msg?.kind === 'explore') return explore(rowsOf(msg), msg.opts || {});
  if (msg?.kind === 'advice') {
    const steps = changeAdviceSteps(msg.prim, msg.plan, msg.opts || {});
    for (;;) { const step = steps.next(); if (step.done) return step.value; }
  }
  if (msg?.kind === 'gaps') return gapAnswer(msg.show, msg.prim, msg.other || {}, msg.opts || {});
  throw new Error(`explore worker: no such kind ${msg?.kind}`);
}
