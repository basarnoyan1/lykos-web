// The resampling of the change syntheses, run chunk by chunk (plan §4.15g; the owner, 22 Nov 2026: "the data should update automatically"):
// each moderator test's permutation p and the trial bootstrap of the sham/active ratio (lib/change-moderators.mjs), the tasks of
// lib/change-synthesis.mjs resamplingOf, each keyed by the fingerprint of the data it reads. A chunk is the plan's unit of draws (R's seeds are
// per chunk), so a run can stop between chunks and resume from the chunks it kept. One code for the app's worker (lib/resampling-worker.mjs,
// started by lib/resampling-job.mjs) and the command line (tools/lykos-change-resampling.mjs). Pure.
import { permutationTest, ratioBootstrap } from './change-moderators.mjs';
import { lib_text$isoDay as isoDay } from "../boot.mjs";

/** The tasks whose stored result (plan.resampling.results) was not made from their data as it is now. */
export const pendingTasks = (tasks, stored = {}) => tasks.filter(t => stored?.[t.name]?.fingerprint !== t.fingerprint);

const STOP = Symbol('chunk');
/**
 * One more chunk of task `t` beside the chunks `done`: { chunk } when one was run (keep it with the others and call again), or { result } when
 * every chunk is done (the result as the plan stores it: the chunks' sizes and counts, never the bootstrap's draws).
 */
export function nextChunk(t, { prim, stacked }, done = [], { today = isoDay() } = {}) {
  let chunk = null;
  const onChunk = ch => { chunk = ch; throw STOP; };
  try {
    const r = t.kind === 'bootstrap'
      ? ratioBootstrap(stacked, { seed: t.seed, chunks: t.chunks, done, onChunk })
      : permutationTest(prim, t.terms, { name: t.name, seed: t.seed ?? null, test: t.test, permute: t.permute, chunks: t.chunks, done, onChunk });
    const { draws, ...keep } = r;
    return { result: { ...keep, fingerprint: t.fingerprint, title: t.title, ...(t.seed != null ? { seed: t.seed } : {}), run: today } };
  } catch (err) { if (err === STOP) return { chunk }; throw err; }
}

/** The log line of a finished task; a test with no F (one level only in its rows) is not estimable, with nothing permuted. */
export const resultLine = (t, r) => `${t.name}: ${t.kind === 'bootstrap' ? `ratio ${r.ratio_median.toFixed(3)} (${r.ratio_lo.toFixed(3)} to ${r.ratio_hi.toFixed(3)}), ${r.resamples} resamples`
  : r.F_observed == null ? 'not estimable (one level only in the rows: no contrast to test)' : `F ${r.F_observed.toFixed(4)}, p ${r.p.toFixed(3)} (${r.n_ge}/${r.permutations})`}`;
