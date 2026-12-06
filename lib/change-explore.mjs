// Explore (Syntheses › Change; docs/Explore_And_Help.md): a question asked of the change syntheses in a meeting, answered from the rows the
// primary analysis pools, with the same model (outcomes in trials, CR2 by trial; lib/change-synthesis.mjs robustPool). One shape covers the
// requests a co-author makes: narrow the rows (a level of a field, a trial left out), split them by a field, and read each level's pool, the
// test of the difference, the pairwise differences with Holm's adjustment, and the difference each comparison could have detected. Nothing
// here reads or writes the plan: every answer is post hoc and exploratory, and says so (`posthoc`), unless the split is one the plan names.
// Pure; app/test/change-explore.test.mjs checks it against metafor and clubSandwich (bench/change-explore/oracle.R).
import { robustPool, matchRow, slopeTest, changeSets, changeDatasets, allEntrySets, respondersPool, withScaleDecisions, levelLabel as runLevelLabel } from './change-synthesis.mjs';
import { rowsForChangePlan } from './change-rows.mjs';
import { metaRegression, regressionLine } from './change-moderators.mjs';
import { cr2Coef } from './meta-cr2.mjs';
import { fitMultilevel } from './meta-multilevel.mjs';
import { pt2 } from './meta-general.mjs';
import { clopperPearson } from './beta-exact.mjs';
import { qt } from './dist.mjs';
import { trialInfluence } from './change-bias.mjs';

/** Columns that describe how a row was computed, not what the study is: never offered as a question. */
const TECHNICAL = /^(yi|vi)(_|$)|^(ix|dir|n|arm|arm_label|arm_role|study_id|paper_id|trial|outcome|outcome_slot|instrument|location|time_text|flags|sae_cell|n_source|r_prim|r_source|sei_mod|r_trial|direction|percent_change|prerand_change|responders_k|responders_n|ls_mean_change|change_used|change_source|smcr_ok|procedure_text|design_recorded|responder_definition|percent_change_basis|overlap_group|industry)$|_(mean|sd|n)$|_(converted|flipped)$/;
const WORDS = { rob: 'Risk of bias', sae: 'SAE', ipd: 'IPD', et: 'ET', pr: 'PR', ls: 'LS' };
const MAX_LEVELS = 8, MIN_DISTINCT = 3;

/**
 * The fields of a change review's rows as a researcher reads them (the owner, 28 Nov 2026: "many of them feel like being written for you not
 * us"): each known field's group, its label where the plan has none, its unit for a number, and the fields never offered. A field the
 * plan titles (a subgroup, a moderator term) keeps the plan's title. An unknown field is offered under Other fields in its own words.
 * `parent`: a finer field nested in a coarser one (an indication within its class); `maxLevels`: more levels than a split usually has.
 */
export const FIELD_GROUPS = [
  ['planned', 'Subgroups of the plan'], ['design', 'Study design'], ['population', 'Population'], ['intervention', 'Intervention'],
  ['outcome', 'Outcome'], ['quality', 'Risk of bias and reporting'], ['checks', 'Data sources'], ['variants', 'Sensitivity variants'], ['other', 'Other fields'],
];
export const FIELD_INFO = {
  design3: { group: 'design', label: 'Design' }, crossover_period: { group: 'design', label: 'Crossover periods analyzed' },
  open_label_before: { group: 'design', label: 'Open-label optimization before randomization' }, assessor_blinding: { group: 'design', label: 'Outcome assessor blinding' },
  sham_type: { group: 'design', label: 'Sham type' }, sham_coded: { group: 'design', label: 'Sham procedure, in detail' },
  subtherapeutic_control: { group: 'design', label: 'Subtherapeutic stimulation as the control' }, invasiveness: { group: 'design', label: 'Sham invasiveness' },
  blinded_weeks: { group: 'design', label: 'Blinded-phase length', unit: 'weeks' }, weeks_surgery_to_sham: { group: 'design', label: 'Time from surgery to the sham phase', unit: 'weeks' },
  timepoint_weeks: { group: 'design', label: 'Time of the outcome after randomization', unit: 'weeks' }, year: { group: 'design', label: 'Publication year', unit: '' },
  indication_class: { group: 'population', label: 'Indication class' }, indication_coded: { group: 'population', label: 'Indication', parent: 'indication_class', maxLevels: 24 },
  progressive: { group: 'population', label: 'Progressive disease' }, baseline_severity: { group: 'population', label: 'Baseline severity', unit: '% of the scale range' },
  n: { group: 'population', label: 'Sham-arm size', unit: 'participants' },
  procedure_class: { group: 'intervention', label: 'Procedure' }, modality: { group: 'intervention', label: 'Modality', maxLevels: 12 },
  outcome_type: { group: 'outcome', label: 'Outcome type' }, is_primary_endpoint: { group: 'outcome', label: 'Outcome is the trial\'s primary endpoint' },
  rob_overall: { group: 'quality', label: 'Risk of bias, overall' },
  funding: { group: 'quality', label: 'Funding' }, primary_endpoint_met: { group: 'quality', label: 'Trial met its primary endpoint' },
  // where a value came from and the range rule are not moderators (the owner, 28 Nov 2026: "'values read from a figure' is for example a very
  // weird category"): they narrow the rows (Keep only, a sensitivity set) and are never a split
  figure_read: { group: 'checks', label: 'Read from a figure', split: false }, computed_from_ipd: { group: 'checks', label: 'Computed from individual patient data', split: false },
  registry_supplemented: { group: 'checks', label: 'Taken in part from the trial registry', split: false },
  restricted_baseline_sd: { group: 'checks', label: 'Range-restricted baseline SD', split: false },
  baseline_timing: { group: 'design', label: 'Baseline before or after surgery' },
};
/** Fields never offered: copies of another field (design, industry, post-operative baseline), registry bookkeeping, every borderline coding
 *  (the owner, 28 Nov 2026: "we dont want any borderline left") and the codings retired with them (seizure counts by recorder, essential
 *  tremor as progressive: the plan's own fields now code both), and the second overall risk of bias (the algorithm's, beside the judgement). */
const HIDDEN = /^(design|industry|post_operative_baseline|is_seizure_count|registry_only|registry_sourced|overlap_secondary|restricted_baseline_sd_flag|outcome_type_seizure_pr|outcome_type_sz|progressive_et|prog_et|rob_overall_algorithm)$|_borderline$|borderline/;
/** A field's group, label, unit and parent (FIELD_INFO), the plan's own titles first. */
export function fieldInfo(key, plan = null) {
  const info = FIELD_INFO[key] || {}, group = plannedSplit(plan, key) ? 'planned' : info.group || 'other';
  return { group, label: columnLabel(key, plan), unit: info.unit ?? null, parent: info.parent || null, maxLevels: info.maxLevels || MAX_LEVELS, split: group === 'planned' || info.split !== false };
}

/** A column's name as a label: the plan's own title for a subgroup by it, else its words in sentence case. */
export function columnLabel(key, plan = null) {
  const own = (plan?.subgroups || []).find(g => g?.by === key && !g.posthoc)?.title; if (own) return String(own);
  if (FIELD_INFO[key]?.label) return FIELD_INFO[key].label;
  // a moderator term's title, without what the term adds to the field (its unit step, the levels it keeps)
  const term = (plan?.moderators?.terms || []).find(t => t?.var === key)?.title;
  if (term) return String(term).replace(/\s*\((per |levels with)[^)]*\)$/, '');
  const words = String(key).split('_').map(w => WORDS[w] || w).join(' ').replace(/\d+$/, '').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
const filled = v => v != null && v !== '' && v !== 'NA';
/** A level as the plan prints it (plan.labels: { 'stimulation off': 'Stimulation off' }), else with its first letter capitalized, as every
 * table and figure of the run prints it (lib/change-synthesis.mjs levelLabel; "industry" was printed lower case on Explore until 28 Nov 2026). */
export const levelLabel = (plan, level) => runLevelLabel(plan, level);
/** Whether the plan names a subgroup by this field (plan.subgroups): the one rule Explore and the advisor use for "not post hoc". A subgroup
 * kept from Explore (`posthoc`, keep_post_hoc in lib/change-file.mjs) is in the plan's run but never counts as planned. */
export const plannedSplit = (plan, key) => !!key && (plan?.subgroups || []).some(g => g?.by === key && !g.posthoc);
/** The post hoc subgroup the plan keeps by this field, or null. */
export const keptSplit = (plan, key) => (key && (plan?.subgroups || []).find(g => g?.by === key && g.posthoc)) || null;
/** The plan's univariable moderator term on a field (plan.moderators: { terms: [{ code, var, … }], univariable: [codes] }), or null. */
export function planTerm(plan, key) {
  const m = plan?.moderators, uni = m?.univariable ? new Set(m.univariable) : null;
  return (m?.terms || []).find(t => t?.var === key && (!uni || uni.has(t.code))) || null;
}
/** The rows the primary analysis pools, from a project's change inputs ({ rows, plan }): what Explore and the advisor both read. */
export function primaryOf(inputs) {
  const plan = inputs.plan, rows = withScaleDecisions(rowsForChangePlan(inputs.rows, plan), plan.scales);
  return { plan, prim: changeSets(rows, { assumedR: plan.assumedR ?? 0.5 }).prim };
}
const trials = rows => new Set(rows.map(r => r.trial)).size;

/**
 * The sets of rows Explore can ask (28 Nov 2026), each read as the cited run reads it (lib/change-synthesis.mjs changeSynthesis):
 * - primary: the sham arms the primary analysis pools (changeSets prim);
 * - active: the active arms of the same trials (changeDatasets act, the run's `active.trial`), each with its sham arm's fields of the study,
 *   so it splits by the same fields;
 * - responders: one outcome per sham arm with responders counted (rsp), pooled by the run's logit GLMM (respondersPool), in percent;
 * - all: every extracted outcome of each trial (allEntrySets, the rows of the plan's `add: 'all-entries'` sets), offered only when the
 *   plan reads them (inputs.allRows).
 * Only the primary set can be kept in the plan (keep_post_hoc selects primary rows).
 */
export const ROW_SETS = [
  { key: 'primary', label: 'Sham arms (primary)', kind: 'smcr' },
  { key: 'active', label: 'Active arms', kind: 'smcr' },
  { key: 'responders', label: 'Responders', kind: 'responders' },
  { key: 'all', label: 'Every extracted outcome', kind: 'smcr' },
];
/** The fields of the study a sham arm's row carries that an active arm's row takes from it (not the arm's own numbers). */
const ARM_OWN = /^(arm|arm_label|arm_role|n|yi|vi|ix)$|^(yi|vi)_/;
/** The rows of one set of a project's change inputs ({ rows, allRows, plan }), or null when the project has none of them. */
export function rowSetOf(inputs, key = 'primary') {
  const plan = inputs.plan, rows = withScaleDecisions(rowsForChangePlan(inputs.rows, plan), plan.scales), sets = changeSets(rows, { assumedR: plan.assumedR ?? 0.5 });
  const def = ROW_SETS.find(x => x.key === key) || ROW_SETS[0];
  if (def.key === 'primary') return { ...def, plan, rows: sets.prim };
  if (def.key === 'all') {
    if (!inputs.allRows) return null;
    return { ...def, plan, rows: allEntrySets(null, plan, inputs.allRows)().prim.map((r, i) => ({ ...r, ix: i })) };
  }
  const ds = changeDatasets(rows, plan, sets);
  if (def.key === 'responders') return { ...def, plan, rows: ds.rsp };
  // an active arm's row: the pair's active effect with its sham arm's description of the study (the pair keeps only the numbers)
  const shamOf = new Map(sets.all.map(a => [`${a.trial}|${a.outcome_slot}|${a.arm}`, a]));
  const act = ds.pa.filter(p => p.act_yi != null).map((p, i) => {
    const sh = shamOf.get(`${p.trial}|${p.outcome_slot}|${p.sham_arm}`) || {};
    const own = Object.fromEntries(Object.entries(sh).filter(([k]) => !ARM_OWN.test(k)));
    return { ...own, trial: p.trial, paper_id: p.paper_id, outcome_slot: p.outcome_slot, indication_class: p.indication_class, arm: p.active_arms, arm_role: 'active', n: p.active_n, yi: p.act_yi, vi: p.act_vi, ix: i };
  });
  return { ...def, plan, rows: act };
}
/** Which sets this project's inputs have rows in: [{ key, label, kind }]. */
export const rowSetsOffered = (inputs, sets = ROW_SETS) => sets.filter(d => d.key === 'primary' || d.key === 'active' || d.key === 'responders' || (d.key === 'all' && !!inputs?.allRows));

/**
 * The fields a set of rows can be asked about: a factor with 2 to 8 levels (text or yes/no), or a number with at least 6 distinct values.
 * [{ key, label, kind: 'factor' | 'number', levels: [{ level, k }] (factor; k trials), planned: the plan names a subgroup by it }], the
 * plan's own subgroups first, then by label. `split: false`: a field that only narrows the rows (Keep only), never a split (splitColumns).
 */
export function exploreColumns(rows, plan = null) {
  const seen = new Map();
  for (const r of rows) for (const [k, v] of Object.entries(r)) {
    if ((TECHNICAL.test(k) && !(k === 'n')) || HIDDEN.test(k) || !filled(v) || typeof v === 'object') continue;
    let c = seen.get(k); if (!c) seen.set(k, c = { values: new Set(), number: true });
    c.values.add(typeof v === 'boolean' ? (v ? 'Yes' : 'No') : v); if (typeof v !== 'number') c.number = false;
  }
  const out = [];
  for (const [key, c] of seen) {
    const info = fieldInfo(key, plan), base = { key, label: info.label, planned: plannedSplit(plan, key), group: info.group, unit: info.unit, parent: info.parent, split: info.split };
    // a number of three values or more is asked as a meta-regression (its slope), never as levels: "56.5" is not a group
    if (c.number && c.values.size >= MIN_DISTINCT) out.push({ ...base, kind: 'number' });
    else if (c.values.size >= 2 && c.values.size <= info.maxLevels) {
      const levels = [...c.values].map(String).sort().map(level => ({ level, k: trials(rows.filter(r => levelOf(r, key) === level)) }));
      out.push({ ...base, kind: 'factor', levels });
    }
  }
  // two fields of one label (a plan's own grouping of a recorded field): the plan's is kept
  const named = new Set();
  const order = new Map(FIELD_GROUPS.map(([g], i) => [g, i]));
  return out.sort((a, b) => (b.planned - a.planned) || (order.get(a.group) - order.get(b.group)) || a.label.localeCompare(b.label)).filter(c => !named.has(c.label) && named.add(c.label));
}
/** The columns a question may split by: not the fields that only narrow the rows (where a value came from). */
export const splitColumns = columns => columns.filter(c => c.split !== false);
/** A row's level of a field as text (yes/no for a boolean), or null when it has none. */
export const levelOf = (row, key) => { const v = row[key]; return !filled(v) ? null : typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v); };
/**
 * A question's own grouping of a field's levels (Sham, a co-author, 30 Nov 2026: neuropathic pain, trigeminal neuralgia and pain shown as one
 * "Pain and headache" row in one table only). `merge` { "New level": [levels] } gives each row whose `by` level is listed the new level, so
 * the merged group is pooled again from its rows (never a relabelled pool), and the test, the pairs and Holm's family are those of the
 * merged levels. Levels not listed stay as they are. A question that merges is post hoc.
 */
export function mergeLevels(rows, by, merge) {
  const map = mergeMap(merge);
  if (!by || !map.size) return rows;
  return rows.map(r => { const l = levelOf(r, by); return l != null && map.has(l) ? { ...r, [by]: map.get(l) } : r; });
}
function mergeMap(merge) {
  const m = new Map();
  if (merge && typeof merge === 'object' && !Array.isArray(merge)) for (const [to, from] of Object.entries(merge)) {
    const name = String(to).trim();
    if (name) for (const f of [].concat(from ?? [])) if (f != null && String(f) !== '') m.set(String(f), name);
  }
  return m;
}

/** The difference a two-sided 5% test of an estimate with this standard error and df would detect with 80% power (Hedges and Pigott 2001, on t). */
export const detectableOf = (se, df) => (se > 0 && df > 0 ? (qt(0.975, df) + qt(0.8, df)) * se : null);

/** The median of the rows' trials' values of a number field (one value per trial: its mean), the cut of a number asked as two groups. */
export function medianCut(rows, key) {
  const by = new Map(); for (const r of rows) if (Number.isFinite(r[key])) (by.get(r.trial) || by.set(r.trial, []).get(r.trial)).push(r[key]);
  const xs = [...by.values()].map(v => v.reduce((a, b) => a + b, 0) / v.length).sort((a, b) => a - b); if (!xs.length) return null;
  const m = xs.length >> 1; return xs.length % 2 ? xs[m] : (xs[m - 1] + xs[m]) / 2;
}
const cutText = x => (Number.isInteger(x) ? String(x) : x.toFixed(Math.abs(x) >= 10 ? 1 : 2));

/**
 * One question. `only`: { field: [levels kept] } narrows the rows; `without`: trials left out; `by`: the field to split by (a number is
 * split at `cut`, default the median of the trials, and its slope is tested too).
 * → { k_trials, k_outcomes, pool, detectable, by, kind, cut, levels: [{ level, k_trials, k_outcomes, pool, detectable }], left: [levels with
 *     fewer than minTrials trials], test: { F, df1, df2, p, p_model, as: 'levels' | 'term' } | null, slope | null, pairs: [{ a, b, est, lo, hi, p, p_adj, detectable }],
 *     posthoc, removed: { trials, outcomes }, mixed: trials whose outcomes fall in more than one level (then no test and no pairs) }
 */
/** The rows a question keeps: `only` levels, `without` trials. */
function narrow(rows0, only, without) {
  const drop = new Set(without);
  const spec = only && Object.keys(only).length ? Object.fromEntries(Object.entries(only).filter(([, v]) => v?.length)) : null;
  const base = rows0.filter(r => !drop.has(r.trial) && (!spec || Object.entries(spec).every(([k, v]) => v.includes(levelOf(r, k)))));
  return { drop, spec: spec && Object.keys(spec).length ? spec : null, base };
}
const G = '__explore_level';
/**
 * The rows of `base` with a level of `by`, and the levels in order. A number is split at `cut`: one value (default the median of the trials)
 * makes two groups, "Up to c" and "Above c"; a list of values makes one group per band, "Up to a", "Above a to b", …, "Above z" (a meeting's
 * "by blinded-phase weeks", 28 Nov 2026), in that order.
 */
function grouped(base, by, cut) {
  const number = base.some(r => filled(r[by])) && base.every(r => !filled(r[by]) || typeof r[by] === 'number');
  let rows, c = null, names;
  if (number && Array.isArray(cut) && cut.length) {
    c = [...new Set(cut.map(Number).filter(Number.isFinite))].sort((a, b) => a - b);
    const band = x => { const i = c.findIndex(t => x <= t); return i === 0 ? `Up to ${cutText(c[0])}` : i < 0 ? `Above ${cutText(c[c.length - 1])}` : `Above ${cutText(c[i - 1])} to ${cutText(c[i])}`; };
    const order = [`Up to ${cutText(c[0])}`, ...c.slice(1).map((t, i) => `Above ${cutText(c[i])} to ${cutText(t)}`), `Above ${cutText(c[c.length - 1])}`];
    rows = base.filter(r => Number.isFinite(r[by])).map(r => ({ ...r, [G]: band(r[by]) }));
    const present = new Set(rows.map(r => r[G])); names = order.filter(n => present.has(n));
    return { number, cut: c, rows, names };
  }
  if (number) { c = cut ?? medianCut(base, by); rows = base.filter(r => Number.isFinite(r[by])).map(r => ({ ...r, [G]: r[by] <= c ? `Up to ${cutText(c)}` : `Above ${cutText(c)}` })); }
  else rows = base.filter(r => levelOf(r, by) != null).map(r => ({ ...r, [G]: levelOf(r, by) }));
  names = [...new Set(rows.map(r => r[G]))].sort((a, b) => (number ? (a.startsWith('Up') ? -1 : 1) : a.localeCompare(b)));
  return { number, cut: c, rows, names };
}

/**
 * The responders' question (set 'responders'): the same narrowing and split, each group pooled by the run's GLMM (percent responding in the
 * sham arms). The groups are pooled, not compared: the run has no test between responder groups and none has been checked against R.
 * `by` equal to the plan's `by` (indication class) is the run's own split (responders.byLevel), so it is not post hoc.
 */
export function exploreResponders(rows0, { by = null, only = null, without = [], cut = null, minTrials = 3, plan = null } = {}) {
  const { drop, spec, base } = narrow(rows0, only, without);
  const pool = respondersPool(base);
  const out = { set: 'responders', k_trials: pool.k_trials, k_outcomes: pool.k_arms, pool, detectable: null, by, kind: null, cut: null, levels: [], left: [], test: null, slope: null, pairs: [], mixed: 0,
    removed: { trials: trials(rows0) - trials(base), outcomes: rows0.length - base.length },
    posthoc: !!(spec || drop.size || (by && by !== (plan?.by || 'indication_class'))) };
  if (!by) return out;
  const g = grouped(base, by, cut); out.kind = g.number ? 'number' : 'factor'; out.cut = g.cut;
  for (const level of g.names) {
    const x = g.rows.filter(r => r[G] === level), k = trials(x);
    const p = k >= minTrials ? respondersPool(x) : { ...respondersPool([]), k_trials: k, k_arms: x.length, participants: x.reduce((s, a) => s + a.responders_n, 0), events: x.reduce((s, a) => s + a.responders_k, 0), est: null };
    (k >= minTrials ? out.levels : out.left).push({ level, k_trials: k, k_outcomes: x.length, pool: p, detectable: null });
  }
  return out;
}

/**
 * The test between the levels of G and every pairwise difference, from one fit (28 Nov 2026). lib/change-moderators.mjs subgroupTest and
 * pairwiseContrasts fit the same trial-level model once for the test and once more per reference level (five fits for five levels: 2.2 s
 * on Sham's every-outcome rows). A change of reference only reparametrizes the model: the REML fit, the CR2 adjustment, the omnibus HTZ test
 * and each contrast's estimate, CR2 SE and Satterthwaite df are the same, so a pair a − b is the contrast e_a − e_b of the one fit
 * (meta-cr2 cr2Coef), its model-based p on the coefficients' containment df. Equal to the refits to rounding (1e-8 relative on Sham)
 * (app/test/change-explore-speed.test.mjs); Holm's step-down adjustment over the pairs as pairwiseContrasts makes it.
 */
function levelsCompared(x) {
  // the reference subgroupTest takes (the level with most trials), so the test is the cited run's to the last digit
  const reg = metaRegression(x, [{ code: 'f', var: G, reference: 'most-trials', level: 'trial' }]);
  if (!reg) return { test: null, pairs: [] };
  const { names, fit, cr2: P } = reg, levels = [...new Set(reg.rows.map(r => r[G]))].sort(), col = new Map(names.map((n, j) => [n.replace(/^f/, ''), j]));
  const kOf = l => new Set(x.filter(r => r[G] === l).map(r => r.trial)).size, pairs = [];
  for (let i = 0; i < levels.length; i++) for (let j = i + 1; j < levels.length; j++) {
    const a = levels[j], b = levels[i], c = names.map(() => 0);
    if (col.has(a)) c[col.get(a)] += 1;
    if (col.has(b)) c[col.get(b)] -= 1;
    const r = cr2Coef(P, c), seM = Math.sqrt(c.reduce((s, ci, u) => s + ci * c.reduce((t, cj, v) => t + cj * fit.vb[u][v], 0), 0));
    // a level in one trial has no CR2 variance (meta-cr2 cr2Identifiable), as its coefficient in a refit would not
    const ok = kOf(a) >= 2 && kOf(b) >= 2;
    pairs.push({ a, b, est: r.est, se: ok ? r.se : null, lo: ok ? r.lo : null, hi: ok ? r.hi : null, df: ok ? r.df : null, p: ok ? r.p : null,
      p_model: pt2(r.est / seM, fit.df[1]), k_a: kOf(a), k_b: kOf(b) });
  }
  const holm = (key, out) => {
    const o = pairs.map((p, i) => [p[key], i]).filter(([p]) => p != null && Number.isFinite(p)).sort((u, v) => u[0] - v[0]), n = o.length;
    let run = 0;
    for (let k = 0; k < n; k++) { run = Math.max(run, Math.min(1, (n - k) * o[k][0])); pairs[o[k][1]][out] = run; }
  };
  holm('p', 'p_adj'); holm('p_model', 'p_model_adj');
  return { test: reg.tests[0] || null, pairs };
}

/** Holm's step-down adjustment of each level's p against no change (pool.p), as `p_holm` on the level: a level is significant after
 *  adjustment only when it survives the number of levels asked. */
function holmOver(levels) {
  const o = levels.map((l, i) => [l.pool?.p, i]).filter(([p]) => p != null && Number.isFinite(p)).sort((u, v) => u[0] - v[0]), n = o.length;
  let run = 0;
  for (let k = 0; k < n; k++) { run = Math.max(run, Math.min(1, (n - k) * o[k][0])); levels[o[k][1]].p_holm = run; }
}
/** A number's group as a researcher reads it: "At or below the median (56.5% of the scale range)", or a band in its unit. */
function numberLevelText(level, unit, median) {
  const u = unit ? (unit.startsWith('%') ? unit : ` ${unit}`) : '';
  const m = /^Up to (\S+)$/.exec(level), a = /^Above (\S+)$/.exec(level), b = /^Above (\S+) to (\S+)$/.exec(level);
  if (median && m) return `At or below the median (${m[1]}${u})`;
  if (median && a) return `Above the median (${a[1]}${u})`;
  if (b) return `Above ${b[1]} to ${b[2]}${u}`;
  if (m) return `Up to ${m[1]}${u}`;
  if (a) return `Above ${a[1]}${u}`;
  return level;
}
/**
 * A number asked as a meta-regression (the owner, 28 Nov 2026: "why dont we have continuous analysis for sham blinded weeks"): the multilevel
 * model of the rows on the field (outcomes in trials, CR2 by trial), the plan's own term when it has one (its level and unit step, so the
 * unnarrowed primary question prints the run's MR row), else the field at the trial level when it is one value per trial and at the
 * outcome level when it is not. → { term, est, lo, hi, se, df, p, p_model, F, df1, df2, k_trials, k_outcomes, k_novalue, r2, tau2_null,
 * tau2_model, unit, step, line: [{ x, est, lo, hi }], points: [{ x, yi, vi, trial, slot, paperId }], detectable, run } or null.
 * R²: the share of the null model's heterogeneity (σ² of trials and outcomes summed) the slope explains, on the same rows, at least 0
 * (the pseudo-R² metafor prints for rma; bench/change-explore/regression.R).
 */
export function numberRegression(rows, key, plan = null, { planned = false } = {}) {
  const own = planTerm(plan, key), perTrial = (() => { const v = new Map(); for (const r of rows) { if (!Number.isFinite(r[key])) continue; if (v.has(r.trial) && v.get(r.trial) !== r[key]) return false; v.set(r.trial, r[key]); } return true; })();
  const term = own && !own.levels && !own.ref ? own : { code: key, var: key, level: perTrial ? 'trial' : 'outcome' };
  let reg = null; try { reg = metaRegression(rows, [term]); } catch { reg = null; }
  if (!reg || reg.names.length !== 2) return null;
  const c = reg.coefficients[1], t = reg.tests[0], used = reg.rows;
  const nul = fitMultilevel({ yi: used.map(r => r.yi), vi: used.map(r => r.vi), levels: [used.map(r => r.trial), used.map((_, i) => i)] });
  const sum = a => (a || []).reduce((x, y) => x + y, 0), t0 = nul ? sum(nul.sigma2) : null, t1 = sum(reg.fit.sigma2);
  const g = regressionLine(reg, term);
  const allTrials = new Set(rows.map(r => r.trial)).size;
  return { term: term.code, own: !!own && term === own, planned, est: c.est, lo: c.lo, hi: c.hi, se: c.se, df: c.df, p: c.p, p_model: c.p_model,
    F: t?.F_cr2 ?? null, df1: t?.df1_cr2 ?? null, df2: t?.df2_cr2 ?? null, p_test: t?.p_cr2 ?? null,
    k_trials: reg.k_trials, k_outcomes: reg.k_outcomes, k_novalue: allTrials - reg.k_trials,
    r2: t0 > 0 ? Math.max(0, (t0 - t1) / t0) : null, tau2_null: t0, tau2_model: t1,
    unit: fieldInfo(key, plan).unit, step: term.per || 1, display: term.display?.per || null, detectable: detectableOf(c.se, c.df),
    line: g ? g.line : [], points: g ? g.points.map(q => ({ x: q.x, yi: q.yi, vi: q.vi, trial: q.trial, slot: q.row.outcome_slot || '', paperId: q.row.paper_id || null })) : [] };
}

export function explore(rows0, { by = null, only = null, without = [], cut = null, minTrials = 3, plan = null, set = 'primary', kind = 'split', merge = null } = {}) {
  if (kind && kind !== 'split' && kind !== 'sets') return exploreKind(rows0, { kind, only, without, minTrials, plan, set });
  const merged = !!by && mergeMap(merge).size > 0;
  if (merged) rows0 = mergeLevels(rows0, by, merge);
  if (set === 'responders') { const r = exploreResponders(rows0, { by, only, without, cut, minTrials, plan }); return merged ? { ...r, posthoc: true, merge } : r; }
  const { drop, spec, base } = narrow(rows0, only, without);
  const pool = robustPool(base, { minTrials });
  const out = { k_trials: pool.k_trials, k_outcomes: pool.k_outcomes, pool, detectable: detectableOf(pool.se, pool.df), by, kind: null, cut: null, levels: [], left: [], test: null, slope: null, pairs: [], mixed: 0,
    removed: { trials: trials(rows0) - trials(base), outcomes: rows0.length - base.length },
    // the plan's subgroups split the primary rows: a split of another set is post hoc, and so is every extracted outcome (the plan's own
    // all-entries set, Sham's S51, is titled post hoc)
    posthoc: !!(spec || drop.size || merged || set === 'all' || (by && (set !== 'primary' || !plannedSplit(plan, by)))),
    set, ...(merged ? { merge } : {}) };
  if (!by) return out;
  const { number, cut: c, rows, names } = grouped(base, by, cut);
  out.kind = number ? 'number' : 'factor'; out.cut = c;
  if (number) {
    out.regression = rows.length ? numberRegression(base, by, plan, { planned: !spec && !drop.size && (set === 'primary' || set === 'active') }) : null;
    const s = rows.length ? slopeTest(rows, r => r[by]) : null;
    // detectable: the slope a two-sided 5% test would detect with 80% power on its CR2 df (the meta-regression's power; never observed power)
    out.slope = s ? { est: s.est, lo: s.lo, hi: s.hi, se: s.se, df: s.df, p: s.p, p_model: s.p_model, k_trials: s.k_trials, k_outcomes: s.k_outcomes, detectable: detectableOf(s.se, s.df) } : null;
  }
  for (const level of names) {
    const x = rows.filter(r => r[G] === level), p = robustPool(x, { minTrials });
    const row = { level, k_trials: p.k_trials, k_outcomes: p.k_outcomes, pool: p, detectable: detectableOf(p.se, p.df) };
    if (number) row.label = numberLevelText(level, fieldInfo(by, plan).unit, !Array.isArray(cut) || !cut?.length);
    (p.k_trials >= minTrials ? out.levels : out.left).push(row);
  }
  holmOver(out.levels);
  // the test and the pairwise differences compare trials (lib/change-moderators.mjs, level 'trial'): a field whose level differs between a
  // trial's own outcomes (an outcome's type) has no trial-level contrast here, so each level is pooled and the levels are not compared
  const per = new Map(); for (const r of rows) (per.get(r.trial) || per.set(r.trial, new Set()).get(r.trial)).add(r[G]);
  out.mixed = [...per.values()].filter(v => v.size > 1).length;
  if (out.levels.length >= 2 && !out.mixed) {
    const keep = new Set(out.levels.map(l => l.level)), x = rows.filter(r => keep.has(r[G]));
    const { test: t, pairs } = levelsCompared(x);
    out.test = t ? { F: t.F_cr2, df1: t.df1_cr2, df2: t.df2_cr2, p: t.p_cr2, p_model: t.p_model, as: 'levels' } : null;
    out.pairs = pairs.map(c => ({ ...c, detectable: detectableOf(c.se, c.df) }));
  }
  // a subgroup of the plan that the plan also fits as a univariable moderator, asked of all the rows: the test is the cited run's
  // (every level in the model, the term's own reference and level, CR2 HTZ by trial; lib/change-synthesis.mjs), so this page, the
  // advisor and the run's table print one F and one p. A narrowed question is a new one and keeps the test between its pooled levels.
  const term = !number && !spec && !drop.size && !merged && set === 'primary' && plannedSplit(plan, by) ? planTerm(plan, by) : null;
  if (term) { let m = null; try { m = metaRegression(base, [term])?.tests?.[0]; } catch { m = null; }
    if (m?.F_cr2 != null) out.test = { F: m.F_cr2, df1: m.df1_cr2, df2: m.df2_cr2, p: m.p_cr2, p_model: m.p_model, as: 'term' }; }
  return out;
}

/**
 * The other kinds of question (the owner, 28 Nov 2026: "we only see the same type of table"), each on the rows a question keeps (`only`,
 * `without`), with the primary model (robustPool: outcomes in trials, CR2 by trial), so an unnarrowed question prints the run's numbers:
 * - 'loo': leave one trial out, the pool without each trial (the run's leaveOneOut), its change from the pool of all, and whether p < 0.05
 *   changes; with each trial's influence (Cook's distance, DFBETAS, studentized residual) and the pools without the flagged trials;
 * - 'egger': small-study effects, the run's two multilevel Egger tests (the slope on sqrt(2(1 − r)/n), the SE without the effect-size term,
 *   and on sqrt(vi)) and the funnel's points; assessed, as the plan's GRADE rule says, from 10 trials;
 * - 'cumulative': the pool as trials are added by publication year (ties by name), from the first point with `minTrials` trials.
 * → { kind, k_trials, k_outcomes, pool, posthoc, removed, set, ...the kind's own fields }.
 */
export const EXPLORE_KINDS = [
  { key: 'split', label: 'Subgroups and meta-regression' }, { key: 'loo', label: 'Leave one trial out' },
  { key: 'egger', label: 'Small-study effects' }, { key: 'cumulative', label: 'Cumulative by year' }, { key: 'sets', label: 'Compare row sets' },
];
export function exploreKind(rows0, { kind, only = null, without = [], minTrials = 3, plan = null, set = 'primary' } = {}) {
  const { drop, spec, base } = narrow(rows0, only, without), pool = robustPool(base, { minTrials });
  const out = { kind, set, k_trials: pool.k_trials, k_outcomes: pool.k_outcomes, pool, levels: [], left: [], pairs: [], by: null,
    removed: { trials: trials(rows0) - trials(base), outcomes: rows0.length - base.length },
    // the run's own leave-one-out and Egger tests are of the primary rows; any other set, or a narrowing, is post hoc; the cumulative pool
    // is not in the plan
    posthoc: !!(spec || drop.size || set !== 'primary' || kind === 'cumulative') };
  const names = [...new Set(base.map(r => r.trial))].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base', numeric: true }));
  const sig = p => p != null && p < 0.05;
  if (kind === 'loo') {
    out.trials = names.map(t => {
      const x = base.filter(r => r.trial !== t), p = robustPool(x, { minTrials }), y = base.find(r => r.trial === t);
      return { trial: t, paperId: y?.paper_id || null, k_outcomes: base.length - x.length, pool: p, delta: p.est != null && pool.est != null ? p.est - pool.est : null,
        changes: p.est != null && pool.est != null && sig(p.p) !== sig(pool.p) };
    });
    const ests = out.trials.map(t => t.pool.est).filter(Number.isFinite);
    out.range = ests.length ? [Math.min(...ests), Math.max(...ests)] : null;
    // each trial's influence on the primary model (lib/change-bias.mjs, metafor's cooks.distance, dfbetas and rstudent with cluster =
    // trial): outlying when its studentized residual's Bonferroni p over the trials is below 0.05, influential when Cook's distance is
    // above 4 / trials; then the pool without the outlying, without the influential, and without either
    const inf = names.length >= minTrials ? trialInfluence(base) : null;
    if (inf) {
      const J = names.length, byName = new Map(inf.trials.map(t => [t.trial, t]));
      for (const t of out.trials) {
        const x = byName.get(t.trial); if (!x || x.est == null) continue;
        const pB = Math.min(1, x.p * J);
        Object.assign(t, { cook: x.cook, dfbetas: x.dfbetas, X2: x.X2, df: x.df, p_bonf: pB, outlier: pB < 0.05, influential: x.cook > 4 / J });
      }
      const outl = out.trials.filter(t => t.outlier).map(t => t.trial), infl = out.trials.filter(t => t.influential).map(t => t.trial);
      const without = list => (list.length ? robustPool(base.filter(r => !list.includes(r.trial)), { minTrials }) : null);
      out.influence = { cut: 4 / J, outliers: outl, influential: infl, pools: { outliers: without(outl), influential: without(infl), either: without([...new Set([...outl, ...infl])]) } };
    }
  }
  if (kind === 'egger') {
    const tests = [['Multilevel Egger, SE without the effect-size term', 'sei_mod', r => r.sei_mod], ['Multilevel Egger, SE = √vi', 'sqrt_vi', r => Math.sqrt(r.vi)]];
    out.tests = tests.filter(([, key]) => key !== 'sei_mod' || base.some(r => Number.isFinite(r.sei_mod))).map(([test, key, f]) => {
      const x = base.filter(r => Number.isFinite(f(r))), st = x.length ? slopeTest(x, f) : null;
      return { test, key, ...(st || { est: null }), k_trials: trials(x), k_outcomes: x.length };
    });
    out.assessed = pool.k_trials >= 10;
    out.points = base.map(r => ({ y: r.yi, se: Math.sqrt(r.vi), trial: r.trial, slot: r.outcome_slot || '', paperId: r.paper_id || null }));
  }
  if (kind === 'cumulative') {
    const yearOf = new Map(); for (const r of base) if (Number.isFinite(r.year) && !yearOf.has(r.trial)) yearOf.set(r.trial, r.year);
    const order = names.filter(t => yearOf.has(t)).sort((a, b) => yearOf.get(a) - yearOf.get(b) || a.localeCompare(b, 'en', { numeric: true }));
    out.no_year = names.filter(t => !yearOf.has(t));
    const seen = new Set(); out.steps = [];
    for (const t of order) {
      seen.add(t);
      if (seen.size < minTrials) continue;
      const x = base.filter(r => seen.has(r.trial)), y = base.find(r => r.trial === t);
      out.steps.push({ trial: t, year: yearOf.get(t), paperId: y?.paper_id || null, k_trials: seen.size, k_outcomes: x.length, pool: robustPool(x, { minTrials }) });
    }
    out.first = order.slice(0, Math.max(0, minTrials - 1));
  }
  return out;
}

/**
 * The forest of an answer (row 71, 28 Nov 2026), as the run draws its own (lib/change-tables.mjs SECTIONS: SMCR and ACT, RESP): each row the
 * question keeps with its 95% CI (an outcome's SMCR ± 1.96 SE, a responder arm's percent with its exact Clopper-Pearson interval), under its
 * level's heading, then the level's pool (the answer's own object, so the diamond is the table's number) and its prediction interval; the pool
 * of all of them is the foot. Squares are one size: a multilevel model's weight is not a row's own. → { rows, foot, xLabel } for
 * lib/output-charts.mjs forestSvg (rows: { label, value, lo, hi, group, pooled?, interval?, paperId }).
 */
export function exploreForest(rows0, a, { only = null, without = [], plan = null } = {}) {
  const { base } = narrow(rows0, only, without), resp = a.set === 'responders', L = level => levelLabel(plan, level);
  const one = r => {
    if (resp) { const [lo, hi] = clopperPearson(r.responders_k, r.responders_n); return { label: r.trial, value: 100 * r.responders_k / r.responders_n, lo: 100 * lo, hi: 100 * hi, paperId: r.paper_id || null }; }
    const se = Math.sqrt(r.vi);
    return { label: `${r.trial}, ${r.outcome_slot || ''}`.replace(/, $/, ''), value: r.yi, lo: r.yi - 1.959964 * se, hi: r.yi + 1.959964 * se, paperId: r.paper_id || null };
  };
  const pooled = (p, label, group) => (p?.est == null ? [] : [{ label, value: p.est, lo: p.ci_lo, hi: p.ci_hi, pooled: true, group },
    ...(p.pi_lo == null ? [] : [{ label: 'Prediction interval', value: p.est, lo: p.pi_lo, hi: p.pi_hi, interval: true, group }])]);
  const count = l => `${l.k_trials} trials${resp ? '' : `, ${l.k_outcomes} outcomes`}`;
  const byTrial = (x, y) => x.trial.localeCompare(y.trial, 'en', { sensitivity: 'base', numeric: true }) || String(x.outcome_slot).localeCompare(String(y.outcome_slot));
  const rows = [];
  if (a.by) {
    const g = grouped(base, a.by, a.cut);
    for (const l of [...a.levels, ...a.left]) {
      const group = l.label || L(l.level);
      rows.push(...g.rows.filter(r => r[G] === l.level).sort(byTrial).map(r => ({ ...one(r), group })), ...pooled(l.pool, `Subtotal (${count(l)})`, group));
    }
  } else rows.push(...[...base].sort(byTrial).map(r => ({ ...one(r), group: null })));
  const [foot] = pooled(a.pool, `${a.by ? 'Overall' : 'Pooled'} (${count(a)})`, null);
  return { rows, foot: foot || null, xLabel: resp ? 'Sham responders (%)' : `${a.set === 'active' ? 'Active-arm' : 'Sham'} SMCR (improvement positive)` };
}

/**
 * What keeping an answer adds to the plan (lib/change-file.mjs keep_post_hoc), or why it cannot be kept: { change } | { why } | null (a split
 * the plan names already). A factor split of all the rows becomes a post hoc subgroup, with its test of differences when the answer has one;
 * a narrowing without a split becomes a post hoc sensitivity set whose `where` selects the same rows (a kept yes/no level is the row's own
 * true or false, as the run's matchRow reads it). A split of narrowed rows and a split at the median have no shape in the plan.
 */
export function keepOf({ by = '', only = {}, without = [] } = {}, rows, plan, answer) {
  const spec = Object.entries(only || {}).filter(([, v]) => v?.length), narrowed = spec.length > 0 || without.length > 0;
  if (by && narrowed) return { why: 'A split of some of the rows has no place in the plan. Keep the split of all the rows, or the narrowed rows alone.' };
  if (by) {
    if (plannedSplit(plan, by)) return null;
    if (keptSplit(plan, by)) return { why: 'Kept in the plan already, as a post hoc subgroup.' };
    // a field the plan tests but does not register as a subgroup (Sham: invasiveness, SG-INV and the term inv) is post hoc (decided 28 Nov
    // 2026): it is kept as a post hoc subgroup, and the plan's own test of all the rows stands for it (keep_post_hoc adds none beside it)
    if (answer?.kind === 'number') return { why: 'A split at the median is not kept: the plan\'s subgroups are levels of a field.' };
    return { change: { op: 'keep_post_hoc', subgroup: { by, title: columnLabel(by, plan), ...(answer?.test ? {} : { test: false }) } } };
  }
  if (!narrowed) return null;
  const where = {}, parts = [];
  for (const [k, levels] of spec) {
    const raw = levels.map(l => { const r = rows.find(x => levelOf(x, k) === l); return r ? r[k] : l; });
    where[k] = raw;
    // a kept No is the row's own false: matchRow reads a blank as false too, and Explore keeps no blank row
    if (raw.includes(false)) (where.all ||= []).push({ not: { [k]: [null] } });
    parts.push(`${columnLabel(k, plan)}: ${levels.map(l => levelLabel(plan, l)).join(', ')} only`);
  }
  if (without.length) { where.not = { trial: [...without].sort((a, b) => a.localeCompare(b)) }; parts.push(`Without ${where.not.trial.join(', ')}`); }
  const same = (plan?.sensitivity || []).find(x => JSON.stringify(x?.where ?? null) === JSON.stringify(where) && !x.effect && !x.add && !x.measure);
  if (same) return { why: `Kept in the plan already, as ${same.code}.` };
  return { change: { op: 'keep_post_hoc', sensitivity: { title: parts.join('; '), where } } };
}

const f2 = x => (x == null || !Number.isFinite(x) ? '' : (Math.abs(x) < 0.005 ? 0 : x).toFixed(2));
const pT = p => (p == null || !Number.isFinite(p) ? '' : p < 0.001 ? '<0.001' : p.toFixed(3));
/** The answer as a table to paste (tab-separated): the pool, each level, then each pair. */
export function exploreTsv(a, { label = '', plan = null } = {}) {
  const L = level => levelLabel(plan, level), resp = a.set === 'responders';
  const f1 = x => (x == null || !Number.isFinite(x) ? '' : x.toFixed(1));
  // responders: a percent of the sham arms, no p and no detectable difference (exploreResponders)
  const row = resp ? (name, k, o, p) => [name, k, o, f1(p?.est), p?.est == null ? '' : `${f1(p.ci_lo)} to ${f1(p.ci_hi)}`].join('\t')
    : (name, k, o, p, d) => [name, k, o, f2(p?.est), p?.est == null ? '' : `${f2(p.ci_lo)} to ${f2(p.ci_hi)}`, pT(p?.p), f2(d)].join('\t');
  const lines = [(resp ? ['Group', 'Trials', 'Arms', 'Responders, %', '95% CI'] : ['Group', 'Trials', 'Outcomes', 'SMCR', '95% CI', 'p', 'Detectable difference']).join('\t'), row('All', a.k_trials, a.k_outcomes, a.pool, a.detectable),
    ...[...a.levels, ...a.left].map(l => row(l.label || L(l.level), l.k_trials, l.k_outcomes, l.pool, l.detectable))];
  if (a.test) lines.push('', `Difference between levels${label ? ` of ${label}` : ''}: F(${a.test.df1}, ${f2(a.test.df2)}) = ${f2(a.test.F)}, p = ${pT(a.test.p)}${a.test.as === 'term' ? " (the plan's meta-regression term)" : ''}`);
  if (a.slope) lines.push(`Slope per unit: ${f2(a.slope.est)} (${f2(a.slope.lo)} to ${f2(a.slope.hi)}), p = ${pT(a.slope.p)}${a.slope.detectable != null ? `; detectable slope at 80% power ${f2(a.slope.detectable)}` : ''}`);
  if (a.pairs.length) lines.push('', ['Difference', 'Estimate', '95% CI', 'p', 'p (Holm)', 'Detectable difference'].join('\t'),
    ...a.pairs.map(c => [`${L(c.a)} − ${L(c.b)}`, f2(c.est), `${f2(c.lo)} to ${f2(c.hi)}`, pT(c.p), pT(c.p_adj), f2(c.detectable)].join('\t')));
  if (a.mixed) lines.push('', `${a.mixed} trials have outcomes in more than one group: ${a.test ? 'no pair of groups is compared' : 'the groups are not compared'}.`);
  if (a.posthoc) lines.push('', 'Post hoc, exploratory: not in the registered plan.');
  return lines.join('\n');
}
