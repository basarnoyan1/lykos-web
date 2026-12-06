// The change syntheses of a project (lib/change-synthesis.mjs) as the rest of Lykos reads them: one evaluation per set of inputs (the rows
// lib/change-rows.mjs reads from the extraction and the plan; looked up once per store version, as lib/synth-project.mjs does), the query
// sources `syntheses` (one row per pooled result, with its printed text, and the benchmark by class as wide rows) and `effects` (the rows a
// forest or funnel draws: each effect with its CI, SE and weight, the pooled rows and prediction intervals marked; lib/change-tables.mjs), `changes`
// (one row per study, outcome and arm with its SMCR and standing, as the Scales page words it: lib/scale-guide.mjs armStanding),
// and the records Syntheses lists (family "Change"). Nothing is stored: a changed cell changes them. A worker's answers for the same inputs
// (lib/change-run.mjs) are kept here too, so the page and the query layer read them instead of fitting again on the page's thread.
import { changeSynthesis, changePlan, MEASURES, wantsAllEntries, rowsConfigOf, includedStudyNames, includedStudyIdsByName } from './change-synthesis.mjs';
import { instrumentOf, registry as instrumentRegistry } from './instruments.mjs';
import { guideSets, armStanding, armKey } from './scale-guide.mjs';
import { scaleTitle } from './scale-names.mjs';
import { changeRowSteps } from './change-rows.mjs';
import { effectWords, tableWords, SYNTHESIS_COLUMNS, f1, ciText, piText, pText } from './change-table-words.mjs';
import { effectFactsOf, synthesisFactsOf, figureListOf, sharedAxis, CHANGE_FIGURES, EFFECT_COLUMNS, f2 } from './change-tables.mjs';
import { store$get as liveState, store$getVersion as getVersion, store$inUpdate as inUpdate, store$onProjectClose as onProjectClose } from "../boot.mjs";
import { setRunInputs } from './run-inputs.mjs';
import { hash } from './proof/hash.mjs';

export { f2, f1, ciText, piText, pText, CHANGE_FIGURES };

// the inputs of the open project, once per store version; a state that is not the live one (a test's, the MCP's) once per object
let looked = null;
const weakInputs = new WeakMap();
// each set of inputs (by its key, a digest of the inputs as text) with what was made of it: { m, list, effects, table, association }; the last few, so an undo finds its own
const made = new Map();
const KEEP = 3;
onProjectClose(() => { looked = null; made.clear(); });
// JSON with the values JSON would fold together (NaN, the infinities, undefined) kept apart, so two inputs that differ never share a key
const keyText = (k, v) => (typeof v === 'number' && !Number.isFinite(v) ? `\u0000${v}` : v === undefined ? '\u0000u' : v);
// The key is a digest of that text (3.7 MB on Sham, a copy in each memo and run: docs/footprint-2026-11.md): its length, two cyrb53 hashes
// `text` may be given as its parts in order (29 Nov 2026: the joined key text of Sham's change rows is about 24 MB, and joining it to read
// its characters made a flat copy for each digest, 48 MB of garbage on Submission); the digest is the one of the joined text
// its characters made a flat copy for each digest, 48 MB of garbage on Submission); the digest is the one of the joined text. Both hashes are
// read in one pass, which gives way every CHUNK characters (the two keys of Sham's inputs are 25 M characters: 100 to 170 ms in one step).
const CHUNK = 1 << 20;
function* digestSteps(text) {
  const parts = typeof text === 'string' ? [text] : text;
  let length = 0, done = 0;
  for (const t of parts) length += t.length;
  const S2 = 0x9e3779b9;
  let a1 = 0xdeadbeef ^ 1, b1 = 0x41c6ce57 ^ 1, a2 = 0xdeadbeef ^ S2, b2 = 0x41c6ce57 ^ S2;
  for (const t of parts) {
    for (let from = 0; from < t.length; from += CHUNK) {
      const to = Math.min(t.length, from + CHUNK);
      for (let i = from; i < to; i++) {
        const c = t.charCodeAt(i);
        a1 = Math.imul(a1 ^ c, 2654435761); b1 = Math.imul(b1 ^ c, 1597334677);
        a2 = Math.imul(a2 ^ c, 2654435761); b2 = Math.imul(b2 ^ c, 1597334677);
      }
      if ((done += to - from) < length) yield;
    }
  }
  const end = (a, b) => {
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (2097152 * (b & 2097151) + (a >>> 0)).toString(36);
  };
  return `${length.toString(36)}.${end(a1, b1)}.${end(a2, b2)}`;
}
export function* changeInputSteps(s, plan = changePlan(s)) {
  if (!plan) return null;
  // A sensitivity set may need outcomes beyond the configured slots. Standing notes carry the included study names into the worker.
  const cells = {};   // the table's cells, read once for both (change-rows.mjs changeRowSteps)
  const rows = yield* changeRowSteps(s, rowsConfigOf(plan), cells);
  const allRows = wantsAllEntries(plan) ? yield* changeRowSteps(s, { ...rowsConfigOf(plan), allEntries: true }, cells) : null;
  const studyNames = plan.standingNotes != null ? [...includedStudyNames(s, plan)].sort() : null;
  const more = allRows || studyNames ? [{ allRows, studyNames }] : [];
  yield;
  // the key covers the plan's stored resampling results too (they decide what the fit prints); `dataKey` leaves them out, so a run made
  // before the resampling was applied and one made after it are the same data by hash (work queue row 64 (a)). The texts are joined from
  // the parts' JSON, which is what JSON.stringify of the array gives (keyText reads values, never the array's indices).
  const R = JSON.stringify(rows, keyText), M = more.length ? ',' + JSON.stringify(more[0], keyText) : '';
  const { results, ...resampling } = plan.resampling || {};
  const dataPlan = results === undefined ? null : JSON.stringify({ ...plan, resampling }, keyText);
  const P = JSON.stringify(plan, keyText), key = yield* digestSteps(['[', R, ',', P, M, ']']);
  yield;
  return { rows, allRows, studyNames, plan, key, dataKey: dataPlan == null ? key : yield* digestSteps(['[', R, ',', dataPlan, M, ']']) };
}

export function rememberChangeInputs(s, inputs) {
  if (!inputs) return null;
  if (s === liveState() && !inUpdate()) looked = { s, v: getVersion(), inputs };
  else weakInputs.set(s, inputs);
  return inputs;
}

/** The inputs of a project's change synthesis: { rows, plan, key }, or null when it has no plan (s.synthesis.change). */
export function changeInputs(s) {
  const plan = changePlan(s);
  if (!plan) return null;
  const known = changeInputsKnown(s);
  if (known) return known;
  const steps = changeInputSteps(s, plan);
  for (;;) { const step = steps.next(); if (step.done) return rememberChangeInputs(s, step.value); }
}

/** The open project's inputs when they were already looked up for its current version, else null (nothing is read). */
export function changeInputsKnown(s) {
  const live = s === liveState() && !inUpdate();
  if (live) return looked?.s === s && looked.v === getVersion() ? looked.inputs : null;
  return weakInputs.get(s) || null;
}
// the cited run is current by content when the inputs are known for this version (lib/review-state.mjs externalOutputs; row 63 (a))
setRunInputs(s => { const k = changeInputsKnown(s); return k ? { inputHash: hash(String(k.key)), dataHash: hash(String(k.dataKey ?? k.key)) } : null; });
/** What has been made of these inputs (an entry kept for the last few). */
export function madeOf(inputs) {
  if (!inputs) return null;
  let e = made.get(inputs.key);
  if (e) { made.delete(inputs.key); made.set(inputs.key, e); return e; }
  made.set(inputs.key, (e = {}));
  while (made.size > KEEP) made.delete(made.keys().next().value);
  return e;
}
/** The worker's answers for a set of inputs: `list` (its numbers, lib/change-list-facts.mjs), `effects` and `table` (the sources) and `association` (the moderators' rule). */
export function keepMade(key, part, value) { const e = made.get(key); if (e) e[part] = value; }

/** The project's change synthesis, or null when it has no plan (s.synthesis.change). */
export function changeModel(s) {
  const inputs = changeInputs(s);
  if (!inputs) return null;
  const e = madeOf(inputs);
  return (e.m ||= changeSynthesis(s, inputs.plan, { rows: inputs.rows, allRows: inputs.allRows, studyNames: inputs.studyNames }));
}

// ---- the printed numbers, as the review's report writes them ---------------------------------------------------------------------
/** The `syntheses` source: { columns, rows }, made once per set of inputs (a worker's answer, lib/change-run.mjs, is read before the model is fitted here). */
export function synthesisTable(s) {
  const inputs = changeInputs(s);
  if (!inputs) return { columns: SYNTHESIS_COLUMNS, rows: [] };
  const e = madeOf(inputs);
  return tableWords(e.table ||= synthesisFactsOf(changeModel(s)));
}

/**
 * Study links for the rows of a live synthesis. A standings note can name an included study that supplied no outcome rows.
 * Resolve that study from the project at read time so it has a link without changing the fit or its cache key.
 */
export function synthesisMembersAt(s, table) {
  let studies;
  return index => {
    const members = table.members?.[index];
    if (members?.length) return members;
    const row = table.rows[index];
    if (row?.synthesis !== 'STANDING' || row.standing !== 'no_rows') return null;
    studies ||= includedStudyIdsByName(s, changeInputs(s)?.plan);
    const id = studies.get(row.level);
    return id ? [id] : null;
  };
}

// ---- the per-outcome rows ------------------------------------------------------------------------------------------------------------
const lowerHigher = { lower_better: 'Lower is better', higher_better: 'Higher is better' };
/** The `changes` source's columns: [id, label, type, alias?, get?] (get reads the row when the column is not a field of it). */
export const OUTCOME_ROW_COLUMNS = [['trial', 'Study', 'text', ['label', 'trial']], ['paper_id', 'Record ID', 'text'], ['arm', 'Arm', 'text'], ['arm_label', 'Arm label', 'text'],
  ['arm_role', 'Role', 'text'], ['indication_class', 'Indication class', 'text'], ['design', 'Design', 'text'], ['outcome_slot', 'Outcome slot', 'text'], ['outcome', 'Outcome', 'text'], ['outcome_type', 'Outcome type', 'text'],
  ['instrument', 'Instrument', 'text'], ['direction', 'Direction', 'text', null, r => lowerHigher[r.direction] || 'Not recorded'],
  ['baseline_mean', 'Baseline mean', 'number'], ['baseline_sd', 'Baseline SD', 'number'], ['baseline_n', 'Baseline n', 'number'],
  ['end_mean', 'End mean', 'number'], ['end_sd', 'End SD', 'number'], ['end_n', 'End n', 'number'], ['change_used', 'Change', 'number'], ['change_source', 'Change source', 'text'],
  ['change_sd', 'Change SD', 'number'], ['n', 'n', 'number'], ['r_prim', 'Pre-post r', 'number'], ['r_source', 'Pre-post r source', 'text'], ['yi', 'SMCR', 'number'], ['vi', 'Variance', 'number'],
  ['standing', 'Standing', 'text'], ['prerand_mean', 'Pre-randomization baseline mean', 'number'], ['prerand_sd', 'Pre-randomization baseline SD', 'number'], ['flags', 'Flags', 'text'],
  // step 5 of docs/Datasets_as_queries_2026-11.md: what the tables of the record read beside each row (Sham #11, #14, #24, #33, #37)
  ['group_n', 'Group n', 'number'], ['overlap_secondary', 'Same patients as another study', 'text', null, r => (r.overlap_secondary ? 'yes' : 'no')], ['instrument_name', 'Instrument name', 'text'], ['instrument_min', 'Scale minimum', 'number'], ['instrument_max', 'Scale maximum', 'number'],
  ['pct_baseline', 'Change, % of baseline', 'number'], ['pct_range', 'Change, % of the scale range', 'number'],
  ['prerand_change', 'Change from the pre-randomization baseline', 'number'], ['prerand_yi', 'SMCR from the pre-randomization baseline', 'number'], ['prerand_vi', 'Variance from the pre-randomization baseline', 'number'],
  // the S13 effect's own n, pre-post r and sources (Sham #24, etable-s13-rows): the second baseline's effect as the measure computes it
  ['prerand_change_source', 'Change source, pre-randomization baseline', 'text'], ['prerand_effect_n', 'n, pre-randomization baseline', 'number'],
  ['prerand_r', 'Pre-post r, pre-randomization baseline', 'number'], ['prerand_r_source', 'Pre-post r source, pre-randomization baseline', 'text'],
  // the instrument as the registry words it, and where the row stands in the primary set (Sham #11 and #37): appended, so a name the
  // columns above answer keeps its column
  ['instrument_label', 'Instrument label', 'text'], ['instrument_coded', 'Instrument coded', 'text', null, r => (r.instrument ? 'yes' : 'no')],
  ['instrument_full_name', 'Instrument full name', 'text'], ['instrument_higher', 'Higher score', 'text'], ['instrument_title', 'Instrument, range and direction', 'text'],
  ['study_arm', 'Study and arm', 'text'], ['in_primary', 'In the primary set', 'text', null, r => (r.in_primary ? 'yes' : 'no')], ['primary_study', 'Study in the primary set', 'text', null, r => (r.in_primary ? r.trial ?? null : null)],
  ['improvement', 'Change, improvement positive', 'number', null, r => (Number.isFinite(r.dir) && Number.isFinite(r.change_used) ? r.dir * r.change_used : null)],
  // the improvement as a percent of the baseline mean (a baseline above 0 only) and of the instrument's range, unrounded (Sham #33); the
  // columns above, "Change, % of baseline" and "of the scale range", keep the change's own sign at 2 decimals
  ['improvement_pct_baseline', 'Improvement, % of baseline', 'number', null, r => { const i = improvementOf(r), b = Number(r.baseline_mean); return i != null && r.baseline_mean != null && b > 0 ? (100 * i) / b : null; }],
  ['improvement_pct_range', 'Improvement, % of the scale range', 'number', null, r => { const i = improvementOf(r), lo = r.instrument_min, hi = r.instrument_max; return i != null && lo != null && hi != null && hi > lo ? (100 * i) / (hi - lo) : null; }]];
function improvementOf(r) { return Number.isFinite(r.dir) && Number.isFinite(r.change_used) ? r.dir * r.change_used : null; }
const squashed = x => String(x ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');
/**
 * The plan's own row fields as `changes` columns, after the fixed ones: each `rows.facts` field (labelled as the extraction column it copies)
 * and each `rows.derive` field (its `label`, else its name), raw as the rows carry them. A field whose name or label a fixed column already
 * answers is left out, so a saved query keeps reading the column it read.
 */
export function planRowColumns(s, plan) {
  const cfg = plan?.rows || {}, table = (s?.templates || []).find(t => t.id === cfg.table), taken = new Set(OUTCOME_ROW_COLUMNS.flatMap(([id, l, , alias]) => [id, l, ...(alias || [])].map(squashed)));
  const labelOf = col => table?.columns?.find(c => c.id === `${cfg.table}.${col}` || c.id === col)?.label || '';
  const named = [...Object.entries(cfg.facts || {}).map(([field, col]) => [field, labelOf(col)]), ...(Array.isArray(cfg.derive) ? cfg.derive : []).map(d => [d?.field, d?.label || ''])];
  const out = [];
  for (const [field, label0] of named) {
    const label = String(label0 || field || '').trim();
    if (!field || taken.has(squashed(field)) || taken.has(squashed(label))) continue;
    taken.add(squashed(field)); taken.add(squashed(label));
    out.push([field, label, 'text', label === field ? undefined : [field]]);
  }
  return out;
}
// a row's instrument, its change as a share of the baseline and of the scale's range, and its effect from the second baseline (S13: the
// sensitivity measure pre-randomization of lib/change-synthesis.mjs, one row at a time)
function rowFacts(s, a, plan) {
  const ins = instrumentOf(s, a.instrument), ch = Number(a.change_used), b = Number(a.baseline_mean);
  const span = ins && ins.min != null && ins.max != null && ins.max > ins.min ? ins.max - ins.min : null;
  const gn = Number(a.baseline_n ?? a.n);   // a group's n: its baseline n, else the row's n (as referenceSds reads it)
  const out = { group_n: a.baseline_n == null && a.n == null ? null : Number.isFinite(gn) ? gn : null, instrument_name: ins?.name || ins?.label || '', instrument_min: ins?.min ?? null, instrument_max: ins?.max ?? null,
    instrument_label: ins ? ins.label || ins.code || '' : a.instrument ? String(a.instrument) : '', instrument_full_name: ins?.name && ins.name !== ins.label ? ins.name : '', instrument_higher: ins?.higher === 'worse' || ins?.higher === 'better' ? ins.higher : '',
    instrument_title: (ins && scaleTitle(ins)) || (a.instrument ? String(a.instrument) : ''),
    pct_baseline: Number.isFinite(ch) && Number.isFinite(b) && b !== 0 && a.change_used != null && a.baseline_mean != null ? Math.round((1e4 * ch) / b) / 100 : null,
    pct_range: span && Number.isFinite(ch) && a.change_used != null ? Math.round((1e4 * ch) / span) / 100 : null, prerand_change: null, prerand_yi: null, prerand_vi: null,
    prerand_change_source: '', prerand_effect_n: null, prerand_r: null, prerand_r_source: '' };
  if (a.prerand_mean != null) {
    try { const e = MEASURES['pre-randomization']([a], null, { assumedR: plan?.assumedR }).rows[0]; if (e?.prerand_used) Object.assign(out, { prerand_change: e.change_used ?? null, prerand_yi: e.yi ?? null, prerand_vi: e.vi ?? null,
      prerand_change_source: e.prerand_change_source || '', prerand_effect_n: e.n ?? null, prerand_r: e.r_prim ?? null, prerand_r_source: e.r_source || '' }); } catch { /* left as not computable */ }
  }
  return out;
}
/** The `changes` source: one row per study, outcome and arm the change synthesis reads, with its SMCR and standing (task 8694 of the Sham review); made once per set of inputs. */
export function outcomeRowTable(s) {
  const inputs = changeInputs(s);
  if (!inputs) return { columns: OUTCOME_ROW_COLUMNS, rows: [] };
  const e = madeOf(inputs), columns = [...OUTCOME_ROW_COLUMNS, ...planRowColumns(s, inputs.plan)];
  // every arm as recorded (an excluded scale's too) with its SMCR, and where it stands after the scale decisions: the Scales page's words
  const g = guideSets(inputs);
  // the instruments' names and ranges are not inputs of the synthesis: the rows are made again when the instrument list changes
  const reg = instrumentRegistry(s);
  if (!e.outcomeRows || e.outcomeRowsReg !== reg) {
    e.outcomeRowsReg = reg;
    // a study with several arms of one role names the arm ("Wang 2025 arm3"), one with a single arm of that role only the study
    const arms = new Map(); for (const a of g?.all || []) { const k = `${a.paper_id}|${a.arm_role}`; (arms.get(k) || arms.set(k, new Set()).get(k)).add(a.arm); }
    e.outcomeRows = (g?.all || []).map(a => ({ ...a, ...rowFacts(s, a, inputs.plan), standing: armStanding(a, g).words, in_primary: !!g?.prim.has(armKey(a)),
      study_arm: arms.get(`${a.paper_id}|${a.arm_role}`)?.size > 1 ? `${a.trial} ${a.arm}` : a.trial ?? '' }));
  }
  // the columns each time: a plan field's label is the extraction column's, which is not an input
  return { columns, rows: e.outcomeRows };
}

// ---- the rows a figure draws -------------------------------------------------------------------------------------------------------
/** The `effects` source: { columns, rows } in drawing order (lib/change-tables.mjs), made once per set of inputs. */
export function effectTable(s) {
  const inputs = changeInputs(s);
  if (!inputs) return { columns: EFFECT_COLUMNS, rows: [] };
  const e = madeOf(inputs);
  return effectWords(e.effects ||= effectFactsOf(changeModel(s)));
}

// ---- the figures, as Syntheses lists and draws them ---------------------------------------------------------------------------------
/** The change figures a project can draw, each with how many rows it has: [{ code, title, kind, k }]. */
export function changeFigureList(s) {
  const m = changeModel(s);
  return m ? figureListOf(m) : [];
}
/** A forest with a CI over WIDE_CI medians wide takes the Change table's axis (sharedAxis); the wide ones end in arrows. */
function clipWide(out) {
  const col = l => out.result.columns.findIndex(c => c.label === l), [ei, li, ui, ii] = ['Estimate', 'Lower 95% CI', 'Upper 95% CI', 'Interval'].map(col);
  const num = v => (v === '' || v == null ? NaN : Number(v));
  const pts = out.result.rows.filter(r => ii < 0 || !/^(yes|true|1)$/i.test(String(r[ii] ?? ''))).map(r => ({ est: num(r[ei]), lo: num(r[li]), hi: num(r[ui]) }))
    .filter(p => [p.est, p.lo, p.hi].every(Number.isFinite));
  if (pts.length < 2) return;
  const [lo, hi] = sharedAxis(pts);
  if (pts.every(p => p.lo >= lo && p.hi <= hi)) return;
  out.spec = { ...out.spec, chart: { ...out.spec.chart, xMin: lo, xMax: hi } };
}
/**
 * One change figure as SVG ({ svg, title, rows } or { error }), drawn by the output chart renderer in the given figure style (export unless
 * given). `group` draws one group of a forest (a class, or one subgroup of SUBGROUPS) with its subtotal; `width` is the screen width.
 * `rows` are the query rows in the order the marks' data-row count them: [{ label, paperId }] (paperId null on a pooled row).
 */
export async function changeFigure(s, code, { style = null, group = '', width } = {}) {
  const f = CHANGE_FIGURES.find(x => x.code === code);
  // the inputs, not the model: the rows come from the effects source, which the worker may already have made (lib/change-run.mjs)
  if (!f || !changeInputs(s)) return { error: `No change synthesis "${code}"` };
  // loaded here: output-render reads the query layer, which reads this module
  const [spec, render, style0] = await Promise.all([import('./output-spec.mjs'), import('./output-render.mjs'), import('./figure-style.mjs')]);
  const query = { ...f.spec.query, select: [...f.spec.query.select, 'Record ID'], ...(group ? { where: `${f.spec.query.where}; Group = ${group}` } : {}) };
  const v = spec.validateSpec({ id: `synth-${code.toLowerCase()}`, kind: 'chart', title: group ? `${f.title}: ${group}` : f.title, ...f.spec, query, chart: Object.fromEntries(Object.entries(f.spec.chart).filter(([, x]) => x !== undefined)) });
  if (!v.ok) return { error: v.errors.join(' ') };
  const out = render.renderOutput(s, v.spec);
  if (!out.result.rows.length) return { error: group ? `${f.title} has no rows in ${group}` : `${f.title} has no rows to draw` };
  if (f.kind === 'forest') clipWide(out);
  const li = out.result.columns.findIndex(c => c.label === 'Study'), ri = out.result.columns.findIndex(c => c.label === 'Record ID');
  return { svg: render.chartSvg(out, { style: style || style0.figureTokens(null, { medium: 'export' }), ...(width ? { width } : {}) }), title: v.spec.title,
    rows: out.result.rows.map(r => ({ label: String(r[li] ?? ''), paperId: r[ri] || null })) };
}
