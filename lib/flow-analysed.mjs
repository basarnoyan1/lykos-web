// The analysed-studies boxes of the study-selection flow, from the review's own results (owner, 29 Nov 2026: "prisma flow should also include
// the articles used in analysis part"). A review whose results source holds each included study's STANDING in its primary analysis
// (lib/change-tables.mjs standingsOf) gets, under "Studies included in review", a box for the studies in the primary meta-analysis (with its
// outcomes), one for the randomized-withdrawal studies analysed apart, and one for the included studies the primary analysis could not use:
// the boxes Sham's manuscript build (04-prisma.mjs, 25 Nov 2026) drew in its own script, now drawn by every flow the app makes (the review
// view, the summary page and its files, the bundle, the display checks). Nothing is typed: the counts are read from the results by the query
// tool, and the boxes are drawn only when they hold together (the primary pool's trials are the primary standings, and the standings add up
// to the included studies); otherwise, or with no standings, none, and the flow is as before. A review's own `prismaArms.analysed` (a list,
// the text "Label, 60; …", or [] for none) always wins.
import { runQuery } from './project-query.mjs';
import './results-source.mjs';
import { lib_screen$studies as studies } from "../boot.mjs";
import { changeInputs, changeInputsKnown, madeOf } from './change-records.mjs';
import { store$get as liveState } from "../boot.mjs";

// The boxes read the fitted synthesis table (the results source, run current). Where a worker makes it (lib/change-run.mjs) the flow does not
// fit it on the page's thread: drawn first without the boxes, it asks the worker and the page draws it again with them when the table comes
// (event lykos:flow-boxes, app.mjs), and a file or a check awaits `flowReady` before it draws. Fitted on the page, every flow the app drew
// refitted the whole change synthesis: 4.3 GB allocated on Sham's Tables and figures alone (the display checks' flow, 29 Nov 2026), which
// WebKit's heap kept as its high-water mark. Without a worker (Node: the command line and the summary page, with their fit store) or when the
// worker could not make the table, it is fitted here, as before.
const here = new Set();     // inputs whose table the worker could not make
const asked = new Map();    // inputs key -> the worker's answer, awaited
let drewWithout = false;    // a flow was drawn without its boxes while the worker worked
// The inputs whose table is awaited, true when the open project's inputs are not read yet (they are read across frames, as the worker's run
// reads them: on Sham about 270 ms in one task), or null when the flow draws its boxes now. Another state (a copy) has its inputs read here.
function tableWaits(s) {
  if (!s?.synthesis?.change || typeof Worker === 'undefined' || (s.prismaArms || {}).analysed != null) return null;
  let inputs = changeInputsKnown(s);
  if (!inputs && s === liveState()) return true;
  try { inputs ||= changeInputs(s); } catch { return null; }
  return inputs && !madeOf(inputs).table && !here.has(inputs.key) ? inputs : null;
}
const reading = new WeakMap();   // state -> its inputs being read across frames
function ask(s, inputs) {
  if (inputs === true) {
    let p = reading.get(s);
    if (!p) {
      p = import('./change-run.mjs').then(run => run.changeInputsInParts(s)).catch(() => null)
        .then(got => { reading.delete(s); const w = got && tableWaits(s); return w && w !== true ? ask(s, w) : settle(!!got); });
      reading.set(s, p);
    }
    return p;
  }
  let p = asked.get(inputs.key);
  if (!p) {
    p = import('./change-run.mjs').then(async run => {
      await run.changeReady(s, 'table');
      const made = !!madeOf(inputs).table, failed = !made && run.fitsHere(inputs.key);
      if (failed) here.add(inputs.key);
      return made || failed;
    }).catch(() => { here.add(inputs.key); return true; }).then(settled => { asked.delete(inputs.key); settle(settled); });
    asked.set(inputs.key, p);
  }
  return p;
}
function settle(settled) {
  if (settled && drewWithout) { drewWithout = false; globalThis.document?.dispatchEvent?.(new Event('lykos:flow-boxes')); }
}
/** Whether a flow drawn now would lack its analysed boxes, the worker still making the synthesis table. */
export const flowWaits = s => tableWaits(s) != null;
/** Resolves when a flow drawn now has its analysed boxes (the worker made the synthesis table, or the page may fit it). */
export async function flowReady(s) {
  const inputs = tableWaits(s);
  if (inputs) await ask(s, inputs);
}

const lowerFirst = t => (t && !/^[A-Z]{2}/.test(t) ? t[0].toLowerCase() + t.slice(1) : t);

/**
 * { boxes, why }: the boxes ([{ label, count, more }], lib/prisma-flow.mjs analysedEntries) or null, with `why` when they were left out.
 * `query` is runQuery (a test passes its own); `results` the state whose results are read (the project a review's scoped copy came from).
 */
export function analysedFromResults(s, { query = runQuery, results = s } = {}) {
  let by, pools;
  try {
    const st = query(results, { from: 'results', where: 'Analysis = STANDING', groupBy: ['Standing'], aggregate: ['count'] }, { all: true });
    by = Object.fromEntries((st.rows || []).map(r => [String(r[0]), Number(r[1])]));
    if (!Object.keys(by).length) return { boxes: null, why: 'no standings in the results' };
    pools = query(results, { from: 'results', where: 'Kind = pool; Set = primary; Group = All; Section = primary', select: ['Analysis', 'Title', 'Trials', 'Outcomes'] }, { all: true }).rows || [];
  } catch (err) { return { boxes: null, why: String(err?.message || err) }; }
  const prim = by.primary || 0, wd = by.withdrawal || 0, total = Object.values(by).reduce((a, b) => a + b, 0), other = total - prim - wd;
  // the primary analysis: the first primary pool over all studies whose trials are the primary standings (Sham: SMCR, "Sham SMCR")
  const pool = pools.find(r => Number(r[2]) === prim);
  if (!prim || !pool) return { boxes: null, why: `no primary pool of ${prim} trials` };
  const included = studies(s).length;
  if (total !== included) return { boxes: null, why: `${total} studies have a standing, ${included} are included` };
  const what = lowerFirst(String(pool[1] || pool[0] || 'the primary analysis').trim()), outcomes = Number(pool[3]);
  return { boxes: [
    { label: `studies in the primary meta-analysis of the ${what}`, count: prim, more: Number.isFinite(outcomes) && outcomes > 0 ? [{ label: 'outcomes', count: outcomes }] : [] },
    ...(wd ? [{ label: 'randomised-withdrawal studies analysed separately', count: wd }] : []),
    ...(other ? [{ label: `included studies without a usable ${what}`, count: other }] : [])], why: '' };
}

/**
 * The flow's options as every caller draws it: the review's arms, and the analysed boxes from the results unless the review sets its own.
 * Without the boxes while the worker makes the table (see above): a caller that writes a file awaits flowReady(s) first. `results`: the
 * state whose results the boxes read, when `s` is a review's scoped copy of it (lib/reviews.mjs scoped: the same syntheses).
 */
export function flowOptions(s, { results = s, ...extra } = {}) {
  const arms = s.prismaArms || {};
  const waits = arms.analysed == null && tableWaits(results);
  if (waits) { drewWithout = true; ask(results, waits); }
  const analysed = arms.analysed != null || waits ? {} : (b => (b ? { analysed: b } : {}))(analysedFromResults(s, { results }).boxes);
  return { previous: false, other: false, ...arms, ...analysed, ...extra };
}
