// A recorded analysis run (plan W9c 3; spec "Proven links, 2026-11-07 (W9c)"): what an analysis run in Lykos was computed from and what it
// gave, kept beside its report (`run.json` beside results.md), so a number of the manuscript names the run's output it came from and the
// values it rests on, and a later run can be compared with it by hash.
//   { kind: 'lykos-run', v: 2, id, family, at, report, inputHash, dataHash, code: { lykos, engine: [files], hash }, effectsHash,
//     outputs: [{ id, title, level, text, nums, reads }], valueIds, trials }
// v2 (7 Nov 2026, per-output value sets): `trials` lists the studies the run reads (record ids) and each output's `reads` the units it was
// computed from: "3~o1@arm1" (study 3 of `trials`, its outcome o1, arm 1), "3@arm2" (an arm's own field, such as its serious adverse
// events). A value of an arm's outcome marks only the outputs that read that unit; a study's own field (its class, design, blinding,
// funding) decides which pools its rows enter, so it marks every output of the run. A v1 run has no `reads`: each output rests on all of it.
// inputHash is the hash of the inputs as text (the rows lib/change-rows.mjs reads and the plan); effectsHash of the rows a forest or funnel
// draws (lib/change-tables.mjs effectRowsOf), so a figure drawn from the same inputs is drawn from this run; valueIds the record's value ids
// the inputs read (lib/verification-lists.mjs synthesisValueKeys). Pure: the caller gives the model, its inputs and the code's version.
import { hash, hashOf } from './proof/hash.mjs';
import { synthesisRowsOf } from './change-table-words.mjs';
import { effectRowsOf } from './change-table-words.mjs';
import { synthesisValueKeys } from './verification-lists.mjs';
import { numsOf } from './number-check.mjs';
import { keyUnit, pidOfKey, readsOf } from './run-reads.mjs';

export const RUN_KIND = 'lykos-run';
export const RUN_V = 2;
export const RUN_FILE = 'run.json';
/** The files of the change synthesis's code: their text, hashed, is the run's code version (tools/lykos-change-report.mjs reads them). */
export const CHANGE_ENGINE = Object.freeze(['change-rows.mjs', 'change-synthesis.mjs', 'change-tables.mjs', 'change-table-words.mjs', 'change-moderators.mjs', 'instrument-crosswalks.mjs', 'meta-multilevel.mjs', 'meta-cr2.mjs', 'meta-glmm.mjs']);

// what a row says it is (lib/change-tables.mjs: a GRADE domain's term, a coefficient's kind), carried beside the output, never a value
const META = ['term', 'kind', 'section', 'set', 'measure'];
const metaOf = r => Object.fromEntries(META.filter(k => typeof r[k] === 'string' && r[k] !== '').map(k => [k, r[k]]));
// what a row is about, in words its id does not hold (a pool's instrument; a subgroup's scope and level): lib/result-rows.mjs LABELS
const labelsOf = r => { const l = r.labels && typeof r.labels === 'object' && !Array.isArray(r.labels) ? Object.entries(r.labels).filter(([, v]) => typeof v === 'string' && v !== '') : []; return l.length ? { labels: Object.fromEntries(l) } : {}; };
const f2 = x => (x == null || !Number.isFinite(x) ? null : (x < 0 && x > -0.005 ? '-0.00' : x.toFixed(2)));
// what a row carries for a table to print beside it (lib/change-tables.mjs, Sham #20 and #23), not what its own text prints: not among its
// printed numbers, so a run registered before them reproduces
const BESIDE = new Set(['r_trial', 'changed', 'changed_trials', 'move_ci', 'move_pi', 'low_df', 'trial_min', 'trial_max', 'levels_compared', 'fall', 'fall_lo', 'fall_hi', 'fall_pi_lo', 'fall_pi_hi',
  'tau2', 'se_pool', 'ref_sd', 'd_half', 'times_design', 'n_exact', 'n_used', 'sd_used', 'diff_used', 'sham_used', 'active_used', 'pi_used', 'events', 'k_all',
  'sim_half', 'sim_neg', 'draws', 'seed', 'sim_agrees', 'high_trials', 'high_participants', 'coefficients', 'per10', 'trials_all', 'participants_all',
  'judged', 'reason', 'outcome', 'contrasts', 'reference_text', 'budget', 'standing', 'standing_note',
  // batch 10 C (24 Nov 2026): the criterion of indirectness, the margin flag of a GRADE domain, a stale judgement, a simulation's generator
  'share2', 'distance2', 'top_trials', 'top_participants', 'dx_top', 'dx_shown', 'dx_list', 'within', 'judgement_stale', 'judgement_note', 'sim_method']);
// the numbers an output prints: its texts' numbers, its counts, its estimates to two decimals, its df to one, its p to three
function printed(r) {
  // a row may keep some of its own texts out of the trace (untraced: a simulation's note names its draws and seed, settings rather than results)
  const off = new Set(Array.isArray(r.untraced) ? r.untraced : []);
  const parts = Object.entries(r).filter(([k, v]) => k !== 'order' && !META.includes(k) && !BESIDE.has(k) && !off.has(k) && (typeof v === 'string' || (typeof v === 'number' && Number.isInteger(v)))).map(([, v]) => v);
  for (const k of ['estimate', 'lo', 'hi', 'pi_lo', 'pi_hi']) if (typeof r[k] === 'number') parts.push(f2(r[k]));
  if (typeof r.df === 'number' && Number.isFinite(r.df)) parts.push(r.df.toFixed(1));
  if (typeof r.p === 'number' && Number.isFinite(r.p)) parts.push(r.p.toFixed(3));
  return [...numsOf(parts.filter(x => x != null).join(' '))];
}

// the output's values by name at full precision, and its printed texts (14 Nov 2026, the manuscript as data, lib/manuscript-data.mjs): a
// number of the manuscript names the field it reports ("estimate", "pi_lo", "trials"), so a run made again renders it again
// texts kept whether or not they hold a digit (a judgement in words, a standing code, a model's contrasts): batch 10 B, 24 Nov 2026
const WORDS = new Set(['judged', 'reason', 'outcome', 'contrasts', 'reference_text', 'budget', 'standing', 'standing_note', 'dx_top', 'dx_shown', 'dx_list', 'judgement_note', 'sim_method']);
function valuesOf(r) {
  const out = {};
  for (const [k, v] of Object.entries(r)) if (k !== 'order' && k !== 'reads' && !META.includes(k) && ((typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && (/\d/.test(v) || (v !== '' && WORDS.has(k)))))) out[k] = v;
  return out;
}

const byUnit = (a, b) => parseInt(a, 10) - parseInt(b, 10) || (a < b ? -1 : a > b ? 1 : 0);
/** The units the selectors of one output read: each selector names a study (`trial`), and maybe its outcome and arm(s) ("arm2+arm3"). */
function unitsOf(sel, base, at, safetyPapers) {
  const out = new Set();
  for (const r of sel) {
    const rows = base.get(r.trial) || [], arms = r.arm == null ? null : String(r.arm).split('+');
    if (r.armLevel) { const t = at.get(rows[0]?.paper_id ?? safetyPapers?.get(r.trial)); if (t != null && arms) for (const a of arms) out.add(`${t}@${a}`); continue; }
    // a read row names its own cells: an outcome of a set over all extracted outcomes is not among the model's arm rows (row 84 (a))
    for (const k of r.source_keys || []) { const u = keyUnit(k, at); if (u && !u.study) out.add(u.text); }
    for (const b of rows) {
      if (r.outcome_slot != null && b.outcome_slot !== r.outcome_slot) continue;
      if (arms && !arms.includes(b.arm)) continue;
      for (const k of b.source_keys || []) { const u = keyUnit(k, at); if (u && !u.study) out.add(u.text); }
    }
  }
  return [...out].sort(byUnit);
}

/** The selectors a table row was made from: a pool's registered reads (lib/run-reads.mjs), rows, a selector, or a list of any of them. */
const fromRows = x => (Array.isArray(x) ? x.flatMap(fromRows) : !x || typeof x !== 'object' ? [] : readsOf(x) || (x.trial != null ? [x] : []));

/** The record of a change-synthesis run: `m` the model (lib/change-records.mjs changeModel), `inputs` its inputs ({ key }), `code` the code's version. */
export function changeRun(s, { m, inputs, at = new Date().toISOString(), code = {}, report = '', tables = null }) {
  const valueIds = synthesisValueKeys(s).keys, base = new Map();
  for (const a of m?.sets?.all || []) { if (!base.has(a.trial)) base.set(a.trial, []); base.get(a.trial).push(a); }
  const trials = [...new Set([...valueIds.map(pidOfKey), ...[...base.values()].map(x => x[0].paper_id)])].filter(Boolean).sort();
  const tAt = new Map(trials.map((p, i) => [p, i]));
  const rules = m?.plan?.rowExclusions;
  const safetyPapers = rules?.length ? new Map((inputs?.rows?.arms || []).map(a => [a.trial, a.paper_id])) : null;
  const seen = new Map(), outputs = [];
  for (const r of synthesisRowsOf(m, { reads: true }).rows) {
    const id0 = `${r.synthesis}|${r.level}`, k = (seen.get(id0) || 0) + 1;
    seen.set(id0, k);
    outputs.push({ id: k > 1 ? `${id0}#${k}` : id0, title: r.title || '', level: String(r.level ?? ''), text: r.ci_text || '', nums: printed(r), values: valuesOf(r), ...metaOf(r), ...labelsOf(r), ...(r.reads ? { reads: unitsOf(r.reads, base, tAt, safetyPapers) } : {}) });
  }
  const inputHash = hash(String(inputs?.key ?? '')), effects = effectRowsOf(m).rows;
  // the data alone, without the plan's stored resampling results (lib/change-records.mjs dataKey; row 64 (a)): equal to inputHash when there are none
  const dataHash = inputs?.dataKey != null ? hash(String(inputs.dataKey)) : null;
  // the maximal-data sets' arms whose SD or mean change could not be recovered (lib/change-synthesis.mjs maximalDataRows), for the author-request list
  const recovery = (m?.sensitivity || []).filter(x => x?.recovered).map(x => ({ code: x.code, title: x.title || '', ...structuredClone(x.recovered) }));
  // the report's tables, row by row (work queue row 84 (a); tools/lykos-change-report.mjs changeReport `tables`): the units each row was made
  // from, so the results hub opens a row's studies and the cells it read. A table is { section, n (its place in the section), rows }.
  const tableRows = (tables || []).map(t => ({ section: t.section, n: t.n, rows: t.rows.map(f => unitsOf(fromRows(f), base, tAt, safetyPapers)) }));
  return { kind: RUN_KIND, v: RUN_V, id: `change-${inputHash.slice(0, 8)}-${at.slice(0, 19).replace(/[:T]/g, '').replace(/-/g, '')}`, family: 'change', at,
    ...(report ? { report } : {}), ...(rules?.length ? { rowExclusions: structuredClone(rules) } : {}), inputHash, ...(dataHash ? { dataHash } : {}), code, effectsHash: hashOf(effects), outputs, valueIds, trials, ...(recovery.length ? { recovery } : {}), ...(tableRows.length ? { tables: tableRows } : {}) };
}

/**
 * The outputs a run made now would hold, from the syntheses source's rows (lib/change-records.mjs synthesisTable, which the worker makes off
 * the page's thread and keeps by the inputs' hash): the same ids, texts, numbers and values as changeRun gives, without the units each read.
 * The query source `results` reads the analysis now through this (lib/results-source.mjs), so it follows the record by content.
 */
export function outputsOfTable(rows = []) {
  const seen = new Map();
  return rows.map(r => {
    const id0 = `${r.synthesis}|${r.level}`, k = (seen.get(id0) || 0) + 1;
    seen.set(id0, k);
    return { id: k > 1 ? `${id0}#${k}` : id0, title: r.title || '', level: String(r.level ?? ''), text: r.ci_text || '', nums: printed(r), values: valuesOf(r), ...metaOf(r), ...labelsOf(r) };
  });
}

/** A run record read from its file: the run, or null when it is not one; a newer version is kept unread (`newer`). */
export function readRun(x) {
  if (!x || typeof x !== 'object' || x.kind !== RUN_KIND || !(Number(x.v) >= 1)) return null;
  if (Number(x.v) > RUN_V) return { kind: x.kind, v: x.v, id: x.id, newer: true, outputs: [], valueIds: [] };
  return { ...x, outputs: Array.isArray(x.outputs) ? x.outputs : [], valueIds: Array.isArray(x.valueIds) ? x.valueIds : [], ...(Array.isArray(x.trials) ? { trials: x.trials } : {}) };
}

/**
 * A run against the project now: { inputs: 'same' | 'changed' | 'unknown', code: 'same' | 'changed' | 'unknown', changed (value ids it
 * reads written since), text }. `now` { inputHash, code } of a run made now; `changed` the value ids written after the run (changedSince).
 */
export function runAgainst(run, now = {}, changed = new Set()) {
  const inputs = !now.inputHash ? 'unknown' : now.inputHash === run.inputHash ? 'same' : 'changed';
  const code = !now.code?.hash || !run.code?.hash ? 'unknown' : now.code.hash === run.code.hash ? 'same' : 'changed';
  const hit = (run.valueIds || []).filter(k => changed.has(k)).length;
  const text = [inputs === 'changed' ? 'its inputs changed' : '', code === 'changed' ? 'the analysis code changed' : '', hit ? `${hit.toLocaleString('en')} of its values were written since` : ''].filter(Boolean).join('; ');
  return { inputs, code, changed: hit, text };
}
