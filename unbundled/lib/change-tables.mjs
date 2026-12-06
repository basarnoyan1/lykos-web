// The change syntheses' printed numbers and the rows their figures draw, from a model of lib/change-synthesis.mjs. Pure: lib/change-records.mjs
// serves them to the query layer and the Syntheses page, and the worker (lib/change-worker.mjs) makes them off the page's thread.
// The `effects` source is built in sections, one per figure or analysis, so a figure's rows (and the list's counts) are made without the
// analyses no figure on the list draws (leave one out and the serious adverse events cost more than the rest of the list together).
import { clopperPearson } from './beta-exact.mjs';
import { qt, pnorm } from './dist.mjs';
import { aggregateByTrial, regressionLine } from './change-moderators.mjs';
import { readsOf, withReads } from './run-reads.mjs';
import { levelLabel } from './change-synthesis.mjs';

// ---- the printed numbers, as the review's report writes them ---------------------------------------------------------------------
export const f2 = x => (x == null || !Number.isFinite(x) ? 'NA' : (Math.abs(x) < 0.005 && x < 0 ? '-0.00' : x.toFixed(2)));
// a printed cell starts with a capital letter, as every label of a table does (2 Nov 2026)
const cap1 = t => String(t).charAt(0).toUpperCase() + String(t).slice(1);

// ---- the rows a figure draws -------------------------------------------------------------------------------------------------------
export const EFFECT_COLUMNS = [['synthesis', 'Synthesis', 'text'], ['group', 'Group', 'text'], ['order', 'Order', 'number'], ['label', 'Study', 'text'], ['trial', 'Trial', 'text'],
  ['outcome', 'Outcome', 'text'], ['estimate', 'Estimate', 'number'], ['lo', 'Lower 95% CI', 'number'], ['hi', 'Upper 95% CI', 'number'], ['se', 'SE', 'number'],
  ['weight', 'Weight', 'number'], ['n', 'n', 'number'], ['events', 'Events', 'number'], ['basis', 'Basis', 'text'], ['pooled', 'Pooled', 'text'], ['interval', 'Interval', 'text'], ['paper_id', 'Record ID', 'text'],
  ['x', 'Moderator', 'number']];
const Z = 1.959963984540054;
// The pool (or rows) a drawn row stands for, under a symbol: a copy by spread keeps it, while the effects hash (lib/proof/hash.mjs reads
// Object.keys), JSON and the worker's message never see it. effectFactsOf turns it into the studies the row rests on (`members`).
const FROM = Symbol('from');
// The worded parts of a row are descriptors, printed on the page's thread by lib/change-table-words.mjs (work queue row 75): a wording edit
// there keeps every kept fit. A descriptor is an array: ['pool', 'subtotal' | 'overall' | 'pooled' | 'all', k trials, k outcomes],
// ['poolK', 'subtotal' | 'overall' | 'rate', k trials], ['pi'], ['all'], ['trials'], ['outcomes', k], ['sens', title, k trials, k outcomes],
// ['sensGroup', title], ['without', trial], ['fitted']. Any other value is the row's own text (a trial, a level, a title).
const PI = ['pi'], ALL = ['all'], TRIALS = ['trials'];
const from = (row, x) => { if (x) row[FROM] = x; return row; };
const pidByTrial = new WeakMap();
/** The record ids `x` rests on: a pool's registered reads (lib/run-reads.mjs) or rows; a selector without its paper_id by its trial. Null for none. */
function membersOf(m, x) {
  const rows = Array.isArray(x) ? x : readsOf(x);
  if (!rows?.length) return null;
  let by = pidByTrial.get(m);
  if (!by) { by = new Map(); for (const r of [m.rows, m.sets?.all, m.extracted].flatMap(x => (Array.isArray(x) ? x : []))) if (r?.trial && r.paper_id && !by.has(r.trial)) by.set(r.trial, r.paper_id); pidByTrial.set(m, by); }
  const ids = [...new Set(rows.map(r => r?.paper_id || by.get(r?.trial)).filter(Boolean))];
  return ids.length ? ids : null;
}
// a row's units: each selector it rests on as one string (trial, outcome slot, arm(s), arm level), so the facts kept between sessions stay
// small; lib/change-records.mjs unitKeys turns them into the cells the row read (row 84 (b): a pooled row's own cells)
const unitOf = r => [r?.trial ?? '', r?.outcome_slot ?? '', r?.arm ?? '', r?.armLevel ? 1 : ''].join('\u0001');
/** The units `x` rests on (its registered reads, or rows), or null for none. */
function unitsOf(x) {
  const rows = Array.isArray(x) ? x : readsOf(x);
  return rows?.length ? [...new Set(rows.filter(r => r?.trial != null).map(unitOf))] : null;
}
const effect = (synthesis, group, r, w, label) => from({ synthesis, group, label: label || `${r.trial}, ${r.outcome_slot || ''}`.replace(/, $/, ''), trial: r.trial, outcome: r.outcome || '', paper_id: r.paper_id || null,
  estimate: r.yi, lo: r.yi - Z * Math.sqrt(r.vi), hi: r.yi + Z * Math.sqrt(r.vi), se: Math.sqrt(r.vi), weight: w ?? null, n: r.n ?? null, pooled: '', interval: '' }, [r]);
const pooledRows = (synthesis, group, p, label) => (p?.est == null ? [] : [
  from({ synthesis, group, label: ['pool', label, p.k_trials, p.k_outcomes], estimate: p.est, lo: p.ci_lo, hi: p.ci_hi, pooled: 'yes', interval: '' }, p),
  ...(p.pi_lo == null ? [] : [from({ synthesis, group, label: PI, estimate: p.est, lo: p.pi_lo, hi: p.pi_hi, pooled: '', interval: 'yes' }, p)])]);

/** A forest's rows: the effects by group, each group's pool and PI, then the overall pool and PI ("All trials"). */
function forestRows(code, rows, by, levels, all, { label = 'pooled', weights = null } = {}) {
  const out = [], w = new Map((weights || []).map((x, i) => [rows[i], x]));
  // a trial with two sham arms on one outcome (two sham-active pairs) names the arm
  const n = new Map(); for (const r of rows) { const k = `${r.trial}|${r.outcome_slot}`; n.set(k, (n.get(k) || 0) + 1); }
  const name = r => `${r.trial}, ${r.outcome_slot}${n.get(`${r.trial}|${r.outcome_slot}`) > 1 ? `, ${r.arm}` : ''}`;
  for (const l of levels) {
    const mine = rows.filter(r => r[by] === l.level);
    // the group's heading names it: the subtotal's label stays short enough for two lines in a screen forest (a longer one becomes a numbered key)
    out.push(...mine.map(r => effect(code, l.level, r, w.get(r), name(r))), ...pooledRows(code, l.level, l.pool, 'subtotal'));
  }
  out.push(...pooledRows(code, ALL, all, label));
  return out;
}
/** The change figures' shared axis [lo, hi] over { est, lo, hi }: the null, estimates and CIs in whole halves; a CI over WIDE_CI medians counts as one median wide. */
export const WIDE_CI = 4;
export function sharedAxis(points) {
  const ps = points.filter(p => p && [p.est, p.lo, p.hi].every(Number.isFinite));
  const widths = ps.map(p => p.hi - p.lo).sort((a, b) => a - b), median = widths.length ? (widths[(widths.length - 1) >> 1] + widths[widths.length >> 1]) / 2 : 0;
  const xs = ps.flatMap(p => (p.hi - p.lo <= WIDE_CI * median ? [p.lo, p.hi] : [p.est - median / 2, p.est + median / 2]));
  const lo = Math.floor(2 * Math.min(0, ...xs)) / 2, hi = Math.ceil(2 * Math.max(0, ...xs)) / 2;
  return hi > lo ? [lo, hi] : [-1, 1];
}
const actRowsOf = m => m.active.rows.filter(r => r.yi != null);
const levelsOf = (m, x) => [...new Set(x.map(r => r[m.by]))].sort().map(level => ({ level, pool: m.poolOf(x.filter(r => r[m.by] === level)) }));
/** One row per trial (its outcomes aggregated, rho 0.5, as the two-level model reads them), by class, with each class's pool and PI and the overall. */
function perTrial(m, code, x, levels, all, fit) {
  const by = m.by, w = new Map(); if (fit?.weights) x.forEach((r, i) => w.set(r.trial, (w.get(r.trial) || 0) + (fit.weights[i] || 0)));
  const ag = new Map(aggregateByTrial(x).map(a => [a.trial, a])), out = [];
  for (const l of levels) {
    const ts = [...new Set(x.filter(r => r[by] === l.level).map(r => r.trial))].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base', numeric: true }));
    for (const t of ts) { const a = ag.get(t), r0 = x.find(r => r.trial === t);
      // the trial's row aggregates all its outcomes: it rests on each of them
      out.push(from({ ...effect(code, l.level, { ...r0, yi: a.yi, vi: a.vi, n: null }, w.has(t) ? w.get(t) : null, t), outcome: ['outcomes', a.k] }, x.filter(r => r.trial === t))); }
    out.push(...pooledRows(code, l.level, l.pool, 'subtotal').map(r => (r.pooled ? { ...r, label: ['poolK', 'subtotal', l.pool.k_trials] } : r)));
  }
  out.push(...pooledRows(code, ALL, all, 'overall'));
  return out;
}
/** The sections of the `effects` source in drawing order: [code, rows of model]; every row of a section has that code as its synthesis. */
const SECTIONS = [
  ['SMCR', m => forestRows('SMCR', m.sets.prim, m.by, m.byLevel, m.primary.trial, { label: 'overall', weights: m.primary.trial.weights })],
  ['ACT', m => { const x = actRowsOf(m); return forestRows('ACT', x, m.by, levelsOf(m, x), m.active.trial, { label: 'overall' }); }],
  ['RW', m => forestRows('RW', m.sets.rw, '_all', [{ level: undefined, pool: null }], m.withdrawal, { label: 'overall', weights: m.withdrawal.weights }).map(r => ({ ...r, group: r.group ?? TRIALS }))],
  ['SMD', m => forestRows('SMD', m.smd.rows, m.by, levelsOf(m, m.smd.rows), m.smd.trial, { label: 'overall', weights: m.smd.trial.weights })],
  // responders: each sham arm's proportion with its exact CI (percent), each class's GLMM where it has three trials, the overall GLMM
  ['RESP', m => {
    const rp = m.responders, rows = [];
    for (const l of rp.byLevel) {
      for (const a of rp.rows.filter(r => r[m.by] === l.level)) { const [lo, hi] = clopperPearson(a.responders_k, a.responders_n);
        rows.push(from({ synthesis: 'RESP', group: l.level, label: a.trial, trial: a.trial, outcome: a.outcome, paper_id: a.paper_id, estimate: 100 * a.responders_k / a.responders_n, lo: 100 * lo, hi: 100 * hi, n: a.responders_n, pooled: '', interval: '' }, [a])); }
      if (l.pool.est != null) rows.push(from({ synthesis: 'RESP', group: l.level, label: ['poolK', 'subtotal', l.pool.k_trials], estimate: l.pool.est, lo: l.pool.ci_lo, hi: l.pool.ci_hi, pooled: 'yes', interval: '' }, l.pool),
        from({ synthesis: 'RESP', group: l.level, label: PI, estimate: l.pool.est, lo: l.pool.pi_lo, hi: l.pool.pi_hi, pooled: '', interval: 'yes' }, l.pool));
    }
    if (rp.pool.est != null) rows.push(from({ synthesis: 'RESP', group: ALL, label: ['poolK', 'overall', rp.pool.k_trials], estimate: rp.pool.est, lo: rp.pool.ci_lo, hi: rp.pool.ci_hi, pooled: 'yes', interval: '' }, rp.pool),
      from({ synthesis: 'RESP', group: ALL, label: PI, estimate: rp.pool.est, lo: rp.pool.pi_lo, hi: rp.pool.pi_hi, pooled: '', interval: 'yes' }, rp.pool));
    return rows;
  }],
  // the sensitivity forest: each set's pooled estimate (outcomes in trials), the primary first
  // a set in another unit than SDs (the log ratio of means) is not drawn on the SD axis
  ['SENS', m => m.sensitivity.filter(x => x.trial.est != null && x.measure !== 'log-ratio').map(x => from({ synthesis: 'SENS', group: ['sensGroup', x.title], label: ['sens', x.title, x.trial.k_trials, x.trial.k_outcomes], estimate: x.trial.est, lo: x.trial.ci_lo, hi: x.trial.ci_hi, pooled: x.code === 'P' ? 'yes' : '', interval: '' }, x.trial))],
  // the subgroup forest: every level of every subgroup with three trials or more
  ['SUBGROUPS', m => m.subgroups.flatMap(g => g.levels.filter(l => l.pool.est != null).map(l => from({ synthesis: 'SUBGROUPS', group: g.title, label: `${l.label ?? l.level} (${l.pool.k_trials}/${l.pool.k_outcomes})`, estimate: l.pool.est, lo: l.pool.ci_lo, hi: l.pool.ci_hi, pooled: '', interval: '' }, l.pool)))],
  ['SMCR-TRIAL', m => perTrial(m, 'SMCR-TRIAL', m.sets.prim, m.byLevel, m.primary.trial, m.primary.trial)],
  ['ACT-TRIAL', m => { const x = actRowsOf(m); return perTrial(m, 'ACT-TRIAL', x, levelsOf(m, x), m.active.trial, m.active.trial); }],
  // leave one trial out: the pool without each trial, then the pool of all
  ['LOO', m => !m.leaveOneOut ? [] : [...m.leaveOneOut.filter(x => x.trialPool.est != null).map(x => from({ synthesis: 'LOO', group: '', label: ['without', x.trial], trial: x.trial, estimate: x.trialPool.est, lo: x.trialPool.ci_lo, hi: x.trialPool.ci_hi, pooled: '', interval: '' }, x.trialPool)),
    { ...pooledRows('LOO', '', m.primary.trial, 'all')[0] }]],
  // serious adverse events: each coded sham arm (events over participants, the coding's basis), then the GLMM rate
  // a coded arm's events are its own field (an arm-level read), not its outcomes' cells
  ['SAE', m => { const sae = m.sae; if (!sae) return []; const armOf = c => ({ trial: c.trial, arm: c.arm, armLevel: true });
    return [...sae.rows.map(c => from({ synthesis: 'SAE', group: '', label: c.trial, trial: c.trial, estimate: c.events / c.n, n: c.n, events: c.events, basis: c.basis ? cap1(c.basis) : c.basis, pooled: '', interval: '' }, [armOf(c)])),
      ...(sae.rate != null ? [from({ synthesis: 'SAE', group: '', label: ['poolK', 'rate', sae.k_trials], estimate: sae.rate, lo: sae.ci_lo, hi: sae.ci_hi, n: sae.participants, events: sae.events, pooled: 'yes', interval: '' }, sae.rows.map(armOf))] : [])]; }],
  // bubble plots of the numeric moderators (synthesis "MR-<code>"): each outcome at its moderator value, weighted by its inverse variance (percent
  // of the model's total), then the fitted line with its CR2 95% CI across the moderator's range (Interval "fit")
  ['MR', m => (m.moderators?.univariable || []).flatMap(u => {
    const g = u.term && u.reg ? regressionLine(u.reg, u.term) : null; if (!g) return [];
    const code = `MR-${u.code}`, W = g.points.reduce((a, p) => a + 1 / p.vi, 0);
    return [...g.points.map(p => from({ synthesis: code, group: u.title, label: `${p.trial}, ${p.row.outcome_slot || ''}`.replace(/, $/, ''), trial: p.trial, outcome: p.row.outcome || '', paper_id: p.row.paper_id || null,
      x: p.x, estimate: p.yi, lo: p.yi - Z * Math.sqrt(p.vi), hi: p.yi + Z * Math.sqrt(p.vi), se: Math.sqrt(p.vi), weight: 100 / p.vi / W, n: p.row.n ?? null, pooled: '', interval: '' }, [p.row])),
      ...g.line.map(l => from({ synthesis: code, group: u.title, label: ['fitted'], x: l.x, estimate: l.est, lo: l.lo, hi: l.hi, pooled: '', interval: 'fit' }, g.points.map(p => p.row)))];
  })],
  // the funnel: the primary set's effects with their SE, the pooled line as its pooled row
  ['FUNNEL', m => [...m.sets.prim.map(r => effect('FUNNEL', '', r)), ...pooledRows('FUNNEL', '', m.primary.trial, 'pooled').slice(0, 1)]],
];
const sections = new WeakMap();
/** The rows of one section of the `effects` source (its code: SMCR, RESP, LOO, ...), made once per model; [] for an unknown code. */
export function effectSection(m, code) {
  let got = sections.get(m); if (!got) sections.set(m, (got = new Map()));
  if (!got.has(code)) { const sec = SECTIONS.find(([c]) => c === code); got.set(code, sec ? sec[1](m) : []); }
  return got.get(code);
}
/** The studies each row of one section rests on, in its order: a study row null (its paper_id), a pool's row its pool's trials. */
export const sectionMembers = (m, code) => effectSection(m, code).map(r => (r.paper_id ? null : membersOf(m, r[FROM])));
/** The `effects` source of a model as descriptors: { columns, rows, members } in drawing order, each row with its order (printed by
 * lib/change-table-words.mjs effectWords; effectRowsOf there is both). */
export function effectFactsOf(m) {
  const rows = SECTIONS.flatMap(([code]) => effectSection(m, code));
  // `members`: beside the rows, not in them (the run's effectsHash reads the rows): the studies a row with no paper_id rests on (a pool, a
  // prediction interval, a sensitivity set, a leave-one-out pool, a fitted line), or null
  // `units`: what each row rests on (unitsOf), a study's row too, so a press lists only the cells the row read
  return { columns: EFFECT_COLUMNS, rows: rows.map(({ [FROM]: _, ...r }, i) => ({ ...r, order: i })), members: rows.map(r => (r.paper_id ? null : membersOf(m, r[FROM]))),
    units: rows.map(r => unitsOf(r[FROM])) };
}

// ---- the syntheses source: one row per pooled result ------------------------------------------------------------------------------
// As the effects, the worker answers the rows as facts, and wherever a row is worded it holds a descriptor: an array whose first element is "@"
// and a kind, and whose others are the numbers and texts the words are made from (W). lib/change-table-words.mjs tableWords prints them on the
// page's thread, with the columns, so a wording edit keeps every kept fit (that module is outside app/fit-code.mjs fitClosure). A text the
// record or the plan gives (a title, a level, a trial) is itself, as are the codes rows are found by (synthesis, kind, section, set, measure).
const W = (kind, ...a) => [`@${kind}`, ...a];
const ciOf = p => W('ci', p?.est, p?.ci_lo, p?.ci_hi, p?.note);
const range2 = (a, b) => W('to2', a, b), ci2 = (e, a, b) => W('ci2', e, a, b), ci1 = (e, a, b) => W('ci1', e, a, b);
// a test's statistics at full precision (as a subgroup test's are), so a rule over them (p below 0.05 on 4 df or more) does not read the
// printed text's rounding, and a p printed "<0.001" still has its number (23 Nov 2026, Sham #38); none where the model has no contrast
const testStats = (t, perm) => (t.df1_model === 0 ? {} : { f_m: t.F_model ?? null, d1_m: t.df1_model ?? null, d2_m: t.df2_model ?? null, p_m: t.p_model ?? null,
  f_c: t.F_cr2 ?? null, d1_c: t.df1_cr2 ?? null, d2_c: t.df2_cr2 ?? null, p_c: t.p_cr2 ?? null, p_p: perm && !perm.stale && perm.p != null ? perm.p : null });
const mrRow = (code, title, level, t, perm, k, order) => ({ ...poolRow(code, title, level, null, order), ci_text: '', trials: k.k_trials, outcomes: k.k_outcomes, counts: W('k2', k.k_trials, k.k_outcomes),
  ...testStats(t, perm), f_model: W('F', t.F_model, t.df1_model, t.df2_model), p_model: W('p', t.p_model), f_cr2: t.F_cr2 == null ? W('notEstimableLc') : W('F', t.F_cr2, t.df1_cr2, t.df2_cr2), p_cr2: W('p', t.p_cr2),
  p_perm: perm && !perm.stale ? (perm.p == null ? W('notEstimableLc') : W('p', perm.p)) : perm?.stale ? W('notRunCurrent') : W('notRunLc'), permutations: perm && !perm.stale ? perm.permutations : null,
  note: t.constraints_used != null && t.constraints_used < t.constraints ? W('cr2On', t.constraints_used, t.constraints) : '',
  // a factor with one level in the rows (every trial blinded, say) has no contrast to test, alone or beside other terms (Sham #38): no 0/0 F
  ...(t.df1_model === 0 ? { ci_text: W('notEstimable'), f_model: W('notEstimable'), p_model: '', f_cr2: W('notEstimable'), p_cr2: '', p_perm: '', permutations: null, note: W('oneLevelRows') } : {}) });
// a set by another measure (lib/change-synthesis.mjs MEASURES): its unit, the outcomes whose baseline changed and what it left out, beside the pool's note
// a set whose unit is a log ratio (R2: log of baseline over end mean) also carries the fall in severity as a percent, 100 (1 - exp(-x)), of the
// estimate and of the CI and PI limits (fall, fall_lo, fall_hi, fall_pi_lo, fall_pi_hi); none for another unit or a limit the pool lacks
const fallOf = (x, p) => {
  if (!/^log ratio/i.test(x?.unit || '') || p?.est == null) return {};
  const f = v => (v == null || !Number.isFinite(v) ? null : 100 * (1 - Math.exp(-v))), out = { fall: f(p.est), fall_lo: f(p.ci_lo), fall_hi: f(p.ci_hi), fall_pi_lo: f(p.pi_lo), fall_pi_hi: f(p.pi_hi) };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v != null));
};
const measureNote = x => W('measureNote', x.trial?.note, x.unit, x.changed, x.left);
// the composite's trials in display order when the plan names a subgroup field (Sham #9, figure 2): by level of `by` as byLevel orders them,
// within a level its subgroups with more trials first, then by name, and the trials of a subgroup by name; without one, as the rows give them
const byName = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), 'en', { sensitivity: 'base', numeric: true });
export function trialsShown(tc, byLevel = []) {
  if (!tc?.def?.subgroup) return tc?.trials || [];
  const rank = new Map(byLevel.map((l, i) => [l.level, i])), size = new Map();
  for (const t of tc.trials) { const k = `${t.level}\u0000${t.subgroup}`; size.set(k, (size.get(k) || 0) + 1); }
  const sz = t => size.get(`${t.level}\u0000${t.subgroup}`);
  return [...tc.trials].sort((a, b) => (rank.get(a.level) ?? Infinity) - (rank.get(b.level) ?? Infinity) || byName(a.level, b.level) || sz(b) - sz(a) || byName(a.subgroup, b.subgroup) || byName(a.trial, b.trial));
}
const poolRow = (synthesis, title, level, p, order, extra = {}) => ({ synthesis, title, level, structure: p?.structure || '', order, trials: p?.k_trials ?? null, outcomes: p?.k_outcomes ?? null,
  participants: p?.participants ?? null, counts: p ? W('k3', p.k_trials, p.k_outcomes, p.participants) : '', estimate: p?.est ?? null, lo: p?.ci_lo ?? null, hi: p?.ci_hi ?? null, pi_lo: p?.pi_lo ?? null, pi_hi: p?.pi_hi ?? null,
  df: p?.df ?? null, p: p?.p ?? null, ci_text: ciOf(p), pi_text: p?.pi_lo == null ? '' : range2(p.pi_lo, p.pi_hi), note: p?.note || '', ...extra });

/**
 * The rows of the pools with a scale converted into its target's same-scale pool (G3b; made only with a convert decision): a sensitivity
 * analysis each. [{ row, from }]: `from` is the pool with what its numbers rest on, the arms it pools and each converted arm's own cells,
 * the covariate it was converted with among them (`pid:col@arm`). `order()` numbers the rows.
 */
export function convertedRowsOf(m, title, order) {
  return (m.converted || []).filter(x => x.pool).map(x => ({
    row: poolRow(`CONV:${x.from}>${x.to}`, W('converted', title, x.to, x.from, x.label || x.crosswalk), 'All', x.pool, order(),
      { note: W('convNote', x.converted, x.from, x.own, x.to, x.out) }),
    from: withReads(x.pool, [...x.rows, ...x.rows.filter(r => r.converted_from).map(r => ({ trial: r.trial, arm: r.arm, armLevel: true }))]) }));
}

/** What is wrong with a plan's simulate ({ draws, seed, tol }), or '' when nothing: whole draws from 1 to 10,000,000, a whole seed, a tolerance in (0, 1). */
export function simulateProblem(sim) {
  if (!sim || typeof sim !== 'object' || Array.isArray(sim)) return 'simulate is not an object of { draws, seed, tol }';
  const { draws = 1000000, seed = 1, tol = 0.002 } = sim;
  if (!Number.isInteger(draws) || draws < 1 || draws > 10000000) return 'draws must be a whole number from 1 to 10,000,000';
  if (!Number.isInteger(seed)) return 'seed must be a whole number';
  if (typeof tol !== 'number' || !(tol > 0 && tol < 1)) return 'tol must be a number between 0 and 1';
  return '';
}
/**
 * A planning example's expected power checked by simulation (Sham's script 19, ported unchanged; a plan's simulate: { draws, seed, tol }):
 * draws of the t variate on the predictive distribution's df (a standard normal over the root of a gamma variate), generator mulberry32
 * from the seed, so the same plan gives the same numbers. { e, half, neg, draws, seed, tol, agrees } (agrees: within tol of the integration).
 */
export function simulateExpected(def, pe, x) {
  const bad = simulateProblem(def.simulate); if (bad) throw new Error(`simulate: ${bad}`);
  const draws = def.simulate.draws ?? 1000000, seed = def.simulate.seed ?? 1, tol = def.simulate.tol ?? 0.002, za = def.z?.alpha ?? 1.96, SD = pe.sd, df = x.df, n0 = x.n, d0 = def.differences[0].value;
  const power = (D, n) => 1 - pnorm(za - D * Math.sqrt(n / 2) / SD), D = t => d0 - x.scale * t, Dhalf = x.d_half;
  let a = seed >>> 0; const rnd = () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const rnorm = () => { let u = 0; while (u === 0) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); };
  const rgamma = k => { if (k < 1) return rgamma(k + 1) * Math.pow(rnd() || 1e-300, 1 / k); const dd = k - 1 / 3, c = 1 / Math.sqrt(9 * dd); for (;;) { let z, v; do { z = rnorm(); v = 1 + c * z; } while (v <= 0); v = v * v * v; const u = rnd(); if (u < 1 - 0.0331 * z ** 4 || Math.log(u) < 0.5 * z * z + dd * (1 - v + Math.log(v))) return dd * v; } };
  let sE = 0, sH = 0, sN = 0; for (let i = 0; i < draws; i++) { const t = rnorm() / Math.sqrt(2 * rgamma(df / 2) / df), Dt = D(t); sE += power(Dt, n0); if (Dt < Dhalf) sH++; if (Dt <= 0) sN++; }
  const e = sE / draws, half = sH / draws, neg = sN / draws;
  return { e, half, neg, draws, seed, tol, agrees: Math.abs(e - x.power) <= tol && Math.abs(half - x.p_half) <= tol && Math.abs(neg - x.p_neg) <= tol };
}

/**
 * Each trial's standing in the primary sham SMCR analysis, from its analysis rows (moved from Sham's build, script 12 ruleReason, 24 Nov 2026):
 * `primary` (in the primary set), `withdrawal` (a randomized withdrawal with a usable sham SMCR, analyzed apart), else the first rule that stops
 * its sham SMCR: no_sham_arm, overlap_only (reports sharing patients with a primary report), medians_only (medians or quartiles, no mean),
 * no_continuous, few_participants (sham data for 2 or fewer), no_change (no change from baseline derivable), end_sd_only, no_baseline_sd, or
 * unidentified; no_rows for an included trial the plan notes that has no analysis rows (a key that names no included trial, m.studyNames, makes no
 * row: lib/change-synthesis.mjs standingNoteProblems says it). [{ trial, standing, note, registry }] in the order the trials first appear; note:
 * the plan's standingNotes[trial] (a plain object of texts; anything else is not read); registry: 'only' (registry-only values), 'supplemented'
 * (a report's values supplemented from its registry) or 'none', from the rows (lib/change-rows.mjs), none for a trial without rows.
 */
export function standingsOf(m) {
  const all = m?.sets?.all || [], prim = new Set((m?.sets?.prim || []).map(r => r.trial)), rw = new Set((m?.sets?.rw || []).map(r => r.trial));
  const medians = new Set((m?.rows?.medians || []).map(x => x.trial)), sn = m?.plan?.standingNotes, notes = sn && typeof sn === 'object' && !Array.isArray(sn) ? sn : {}, num = x => x != null && x !== '';
  const by = new Map(); for (const r of all) { if (!by.has(r.trial)) by.set(r.trial, []); by.get(r.trial).push(r); }
  const rule = rows => { const sh = rows.filter(r => r.arm_role === 'sham');
    if (!sh.length) return 'no_sham_arm';
    if (sh.every(r => r.overlap_secondary)) return 'overlap_only';
    if (!sh.some(r => num(r.baseline_mean) || num(r.end_mean) || num(r.change_mean))) return medians.has(sh[0].trial) ? 'medians_only' : 'no_continuous';
    if (Math.max(...sh.map(r => Number(r.n) || 0)) <= 2) return 'few_participants';
    if (!sh.some(r => num(r.change_used))) return 'no_change';
    if (!sh.some(r => num(r.baseline_sd))) return sh.some(r => num(r.end_sd)) ? 'end_sd_only' : 'no_baseline_sd';
    return 'unidentified'; };
  const registry = rows => (rows.some(r => r.registry_only) ? 'only' : rows.some(r => r.registry_supplemented) ? 'supplemented' : 'none');
  const out = [...by].map(([trial, rows]) => ({ trial, standing: prim.has(trial) ? 'primary' : rw.has(trial) ? 'withdrawal' : rule(rows), note: typeof notes[trial] === 'string' ? notes[trial] : '', registry: registry(rows) }));
  // an included trial the plan notes that has no analysis rows at all (no_rows), after the others; a key that names no included trial makes none
  const known = m?.studyNames instanceof Set ? m.studyNames : null;
  for (const [trial, note] of Object.entries(notes)) if (!by.has(trial) && typeof note === 'string' && (!known || known.has(trial))) out.push({ trial, standing: 'no_rows', note });
  return out;
}

// the rule's thresholds (lib/change-synthesis.mjs gradeOf): a share above 50%; a prediction interval past -0.20 and 0.20; an interval holding 0 and
// 0.20 (or -0.20 and 0); Egger p below 0.10 with 10 or more trials. `distance`: how far the row is from changing the domain's judgement
const GRADE_TERMS = ['risk_of_bias', 'inconsistency', 'imprecision', 'small_study', 'indirectness'];   // their names: lib/change-table-words.mjs
const judgedText = t => cap1(String(t || ''));
// the margins the review states for each threshold of the rule (Sham's script 16, MARGIN: 0.05 SD, 5 percentage points of a share, 0.02 in p,
// 0.5 df); a plan's certainty.margin overrides any of them. A domain within its margin is judged on the substance, not by the cut
export const GRADE_MARGIN = Object.freeze({ sd: 0.05, share: 5, p: 0.02, df: 0.5 });
/**
 * What a reasoned judgement of a level rests on, as printed: its pool's estimate, CI, PI, trials and outcomes. The plan keeps it with the
 * judgement (certainty.judgments.<level>.basis); a pool that prints otherwise now marks the judgement stale on the row.
 */
export const poolFingerprint = p => (p?.est == null ? 'Not pooled' : `${f2(p.est)} (${f2(p.ci_lo)} to ${f2(p.ci_hi)}); PI ${f2(p.pi_lo)} to ${f2(p.pi_hi)}; ${p.k_trials} trials, ${p.k_outcomes} outcomes`);
/** One certainty row of a level (its rating, text the rule's certainty) and one per domain (term the domain, text the rule's judgement). */
export function gradeRowsOf(g, order) {
  const p = g.pool || {}, title = W('gradeTitle'), base = (term, extra) => ({ ...poolRow('GRADE', title, g.level, null, order()), term, kind: 'judgment', section: 'certainty', set: 'primary', ...extra });
  const lo = p.ci_lo, hi = p.ci_hi, incH = p.pi_lo < -0.2 && p.pi_hi > 0.2, aH = lo <= 0 && hi >= 0 && (hi >= 0.2 || lo <= -0.2);
  const M = { ...GRADE_MARGIN, ...(g.margin || {}) }, minDf = g.min_df ?? 4, bit = b => (b ? 1 : 0);
  const dist = {
    risk_of_bias: { share: 100 * g.share_high, distance: Math.abs(100 * g.share_high - 50), ...(g.high_trials != null ? { high_trials: g.high_trials, high_participants: g.high_participants, trials_all: g.trials_all, participants_all: g.participants_all } : {}) },
    inconsistency: { pi_lo: p.pi_lo ?? null, pi_hi: p.pi_hi ?? null, distance: p.pi_lo == null ? null : incH ? Math.min(-0.2 - p.pi_lo, p.pi_hi - 0.2) : Math.max(p.pi_lo >= -0.2 ? p.pi_lo + 0.2 : 0, p.pi_hi <= 0.2 ? 0.2 - p.pi_hi : 0) },
    imprecision: { lo: lo ?? null, hi: hi ?? null, df: p.df ?? null, distance: lo == null ? null : aH ? Math.min(Math.abs(lo), Math.abs(hi), Math.max(hi >= 0.2 ? hi - 0.2 : 0, lo <= -0.2 ? -0.2 - lo : 0)) : lo > 0 ? Math.max(lo, hi >= 0.2 ? 0 : 0.2 - hi) : hi < 0 ? Math.max(-hi, lo <= -0.2 ? 0 : lo + 0.2) : Math.min(0.2 - hi, lo + 0.2) },
    small_study: { trials: p.k_trials ?? null, p: g.egger_p ?? null, distance: g.egger_p == null ? null : Math.abs(g.egger_p - 0.10) },
    indirectness: {},
  };
  // within the margin (within 0/1), by the review's rule: a share within M.share points of 50%; a prediction limit within M.sd of its threshold;
  // imprecision by its two criteria (the interval within M.sd, the df within M.df of the minimum): each that holds must be within its margin,
  // and when neither holds either within its margin will do; Egger p within M.p of 0.10 (none with fewer than 10 trials)
  const dfD = p.df == null ? null : Math.abs(p.df - minDf), bH = p.df != null && p.df < minDf, aW = dist.imprecision.distance != null && dist.imprecision.distance <= M.sd, bW = dfD != null && dfD <= M.df;
  dist.risk_of_bias.within = bit(Math.abs(100 * g.share_high - 50) <= M.share);
  if (dist.inconsistency.distance != null) dist.inconsistency.within = bit(dist.inconsistency.distance <= M.sd);
  if (dist.imprecision.distance != null) dist.imprecision.within = bit(aH || bH ? (!aH || aW) && (!bH || bW) : aW || bW);
  dist.small_study.within = bit(g.egger_p != null && Math.abs(g.egger_p - 0.10) <= M.p);
  // the review's criterion of indirectness, when the plan names the diagnosis field (lib/change-synthesis.mjs diagnosesOf): the largest diagnosis's
  // share of the trials and of the participants, each one's distance from two thirds (distance, distance2, in percentage points), the other
  // diagnoses that can be shown, the list; within when fewer than two others can be shown and the larger share is within M.share of two thirds
  if (g.dx && g.trials_all && g.participants_all) {
    const x = g.dx, sT = 100 * x.top_trials / g.trials_all, sN = 100 * x.top_participants / g.participants_all;
    dist.indirectness = { share: sT, share2: sN, distance: Math.abs(sT - 200 / 3), distance2: Math.abs(sN - 200 / 3), top_trials: x.top_trials, top_participants: x.top_participants,
      trials_all: g.trials_all, participants_all: g.participants_all, dx_top: x.top, dx_shown: x.shown.length ? W('comma', x.shown) : W('noneLc'), dx_list: x.list,
      within: bit(x.shown.length < 2 && Math.abs(Math.max(sT, sN) - 200 / 3) <= M.share) };
  }
  // the plan's reasoned judgement of the level and of each domain beside the rule's (texts judged and reason; outcome: the GRADE outcome the level
  // reports). A judgement kept with what it rested on (basis, poolFingerprint) is stale once the pool prints otherwise: judgement_stale 1 and a note
  const jd = g.judgments || {}, now = poolFingerprint(p), stale = typeof jd.basis === 'string' && jd.basis !== now;
  const said = x => (x && typeof x === 'object' && (x.judged || x.reason) ? { ...(x.judged ? { judged: String(x.judged) } : {}), ...(x.reason ? { reason: String(x.reason) } : {}),
    ...(typeof jd.basis === 'string' ? { judgement_stale: bit(stale), ...(stale ? { judgement_note: W('judgedOn', jd.basis, now) } : {}) } : {}) } : {});
  return [{ ...poolRow('GRADE', title, g.level, p, order()), kind: 'judgment', section: 'certainty', set: 'primary', ci_text: g.certainty, pi_text: '', downgrades: g.downgrades, note: '',
    ...(jd.outcome ? { outcome: String(jd.outcome) } : {}), ...said(jd.certainty) },
    ...GRADE_TERMS.map(k => base(W('gradeTerm', k), { ci_text: judgedText(g[k]), ...dist[k], ...said(jd[k]) }))];
}

// the counts a pool's row carries beside its own (lib/change-synthesis.mjs): outcomes with a trial-derived r, and those a measure changed
const counted = x => Object.fromEntries(['r_trial', 'changed', 'changed_trials'].filter(k => typeof x?.[k] === 'number').map(k => [k, x[k]]));
// a sensitivity row's distance from its reference, the primary pool of `ref` (a level; of all when null; none when false; Sham #20 and #23):
// the label `reference` names that row, move_ci is the largest |difference| of the estimate and the CI limits and move_pi of the prediction
// limits, on unrounded values. None for a set in another unit (R1's reference SDs, a log ratio): its numbers are not on the same scale
const movedFrom = (m, x, p, level) => {
  if (x.unit || !p || p.est == null || level === false) return {};
  const ref = level == null ? m.primary.trial : m.byLevel.find(l => l.level === level)?.pool;
  if (!ref || ref.est == null) return {};
  const d = pairs => { const v = pairs.filter(([a, b]) => typeof a === 'number' && typeof b === 'number').map(([a, b]) => Math.abs(a - b)); return v.length === pairs.length ? Math.max(...v) : null; };
  const ci = d([[p.est, ref.est], [p.ci_lo, ref.ci_lo], [p.ci_hi, ref.ci_hi]]), pi = d([[p.pi_lo, ref.pi_lo], [p.pi_hi, ref.pi_hi]]);
  return { labels: { reference: `SMCR|${level == null ? 'All' : level}` }, ...(ci != null ? { move_ci: ci } : {}), ...(pi != null ? { move_pi: pi } : {}) };
};

/**
 * The trials a synthesis needs to detect a difference `d` with `power` at two-sided `alpha` (R10; Sham power option 4): k_needed such that
 * (t(1 − alpha/2, df′) + t(power, df′)) · SE · √(k / k_needed) = d, with the CR2 df scaled as the trials, df′ = df · k_needed / k (fixed point).
 * { k (whole trials), already (the MDD now is at or below d) } or null without an SE, df or k.
 */
export function trialsNeeded({ se, df, k, d, alpha = 0.05, power = 0.8 }) {
  if (!(se > 0) || !(df > 0) || !(k > 0) || !(d > 0)) return null;
  const tq = x => qt(1 - alpha / 2, x) + qt(power, x);
  if (tq(df) * se <= d) return { k, already: true };
  let kn = k * (tq(df) * se / d) ** 2;
  for (let i = 0; i < 100; i++) { const next = k * (tq(df * kn / k) * se / d) ** 2; if (Math.abs(next - kn) < 1e-9) { kn = next; break; } kn = next; }
  return { k: Math.ceil(kn - 1e-9), already: false };
}
/** The `syntheses` source of a model as facts: { rows, members }, one row per pooled result with descriptors where it is worded (printed by
 * lib/change-table-words.mjs tableWords, with the columns; synthesisRowsOf there is both), the benchmark by class as wide rows. */
export function synthesisFactsOf(m, { reads = false } = {}) {
  // `reads`: each row also names the rows it was computed from (lib/run-reads.mjs), for the run's record (lib/analysis-run.mjs)
  // a plan's minDf: a pool (a row of no other kind) whose interval rests on fewer df is marked low_df (1), so a figure leaves its diamond out and a
  // table says why (Sham #9, #10); a coefficient, a contrast or a judgment keeps its df unmarked
  const minDf = Number.isFinite(m?.plan?.minDf) ? m.plan.minDf : null;
  const rows = [], froms = [], put = (row, from) => { if (minDf != null && (row.kind == null || row.kind === 'pool') && Number.isFinite(row.df) && row.df < minDf) row.low_df = 1; rows.push(row); froms.push(from); };
  if (!m) return { rows, members: [], units: [] };
  // the default titles are words (lib/change-table-words.mjs); a plan's own are its text
  const pt = m.plan.titles || {}, T = { ...Object.fromEntries(['primary', 'active', 'smd', 'withdrawal', 'responders'].map(k => [k, W('T', k)])), ...pt };
  let o = 0;
  // a primary pool is the reference of its level's sensitivity rows (movedFrom), so it names itself: a table groups a set's rows with it
  put(poolRow('SMCR', T.primary, 'All', m.primary.trial, o++, { class_text: ciOf(m.primary.class), ...counted(m.primary), labels: { reference: 'SMCR|All' } }), m.primary.trial);
  // a level's pool names its level as its scope, as the trials of that level do (trialComposite), so a figure puts each pool after its trials
  for (const l of m.byLevel) put(poolRow('SMCR', T.primary, l.level, l.pool, o++, { ...counted(l), labels: { reference: `SMCR|${l.level}`, scope: levelLabel(m.plan, l.level) } }), l.pool);
  put(poolRow('SMCR-class', W('inClasses', T.primary), 'All', m.primary.class, o++), m.primary.class);
  const a = m.primary.aggregated;
  if (a) put(poolRow('AGG', W('aggregated', T.primary), 'All', { ...a, structure: W('twoLevel'), k_outcomes: m.sets.prim.length, participants: m.primary.trial.participants }, o++, { note: W('i2', a.i2) }), a);
  for (const x of m.sensitivity) { put(poolRow(x.code, x.title, 'All', x.trial, o++, { section: 'sensitivity', set: x.code, class_text: x.class.est == null ? W('classNotFitted') : ciOf(x.class),
    ...(x.measure || x.rowsOf ? { note: measureNote(x) } : {}), ...counted(x), ...movedFrom(m, x, x.trial, x.ref), ...fallOf(x, x.trial) }), x.trial);
    // a set declared with `levels` is pooled within each level too (lib/change-synthesis.mjs): rows <code>|<level>
    for (const l of x.levels || []) put(poolRow(x.code, x.title, l.level, l.pool, o++, { section: 'sensitivity', set: x.code, ...counted(l), ...movedFrom(m, x, l.pool, l.level), ...fallOf(x, l.pool) }), l.pool); }
  put(poolRow('RW', T.withdrawal, 'All', m.withdrawal, o++), m.withdrawal);
  for (const g of m.subgroups) for (const l of g.levels) put(poolRow(`G:${g.key || g.by}`, g.title, l.label ?? l.level, l.pool, o++), l.pool);
  for (const c of convertedRowsOf(m, T.primary, () => o++)) put(c.row, c.from);
  put(poolRow('ACT', T.active, 'All', m.active.trial, o++, { class_text: ciOf(m.active.class) }), m.active.trial);
  const r = m.active.ratio;
  put({ ...poolRow('RATIO', W('ratioTitle'), 'All', null, o++), trials: r.k_trials, outcomes: r.k_pairs ?? null, estimate: r.ratio, lo: r.fieller_lo, hi: r.fieller_hi, df: r.df ?? null,
    ci_text: W('ratio', r.ratio, r.fieller_lo, r.fieller_hi), note: r.ratio == null ? '' : W('ratioNote', r.pooled_sham, r.pooled_active, r.active_minus_sham, r.active_minus_sham_lo, r.active_minus_sham_hi) }, r);
  put(poolRow('SMD', T.smd, 'All', m.smd.trial, o++, { class_text: ciOf(m.smd.class) }), m.smd.trial);
  m.egger.forEach((e, i) => put({ ...poolRow(`EGGER${i + 1}`, e.test, 'All', null, o++), trials: e.k_trials, outcomes: e.k_outcomes, estimate: e.est, lo: e.lo, hi: e.hi, df: e.df, p: e.p,
    ci_text: e.est == null ? W('notEstimatedK', e.k_trials) : ci2(e.est, e.lo, e.hi),
    note: e.p_model == null ? '' : W('pModelNote', e.p_model) }, e));
  const resp = m.responders, rr = (code, title, level, p) => ({ ...poolRow(code, title, level, null, o++), trials: p.k_trials, outcomes: p.k_arms, participants: p.participants, counts: W('k3', p.k_trials, p.k_arms, p.participants),
    estimate: p.est, lo: p.ci_lo ?? null, hi: p.ci_hi ?? null, pi_lo: p.pi_lo ?? null, pi_hi: p.pi_hi ?? null, ci_text: p.est == null ? W('notPooledOf', p.events, p.participants) : ci1(p.est, p.ci_lo, p.ci_hi), pi_text: p.est == null ? '' : W('to1', p.pi_lo, p.pi_hi) });
  put(rr('RESP', T.responders, 'All', resp.pool), resp.pool);
  for (const l of resp.byLevel) put(rr('RESP', T.responders, l.level, l.pool), l.pool);
  for (const x of resp.sensitivity) put(rr(`RESP:${x.code}`, x.title, 'All', x.pool), x.pool);
  // moderators: each univariable model, then the multivariable model's omnibus and term tests
  const md = m.moderators;
  if (md) {
    // a numeric moderator's slope (one coefficient) with its CR2 CI, per unit of the moderator
    for (const u of md.univariable) if (u.reg) { const c = u.reg.names.length === 2 && u.reg.names[1] === u.code ? u.reg.coefficients[1] : null, cmp = u.compared;
      put({ ...mrRow('MR', u.title, 'All', u.test, u.permutation, u.reg, o++), ...(c ? { estimate: c.est, lo: c.lo, hi: c.hi, ci_text: W('slope', c.est, c.lo, c.hi) } : {}),
        // the set's trials with no value of the moderator (Sham #38's "57 trials; 3 not reported"); a factor of two levels: its contrast in
        // words and its coefficient with the CR2 CI, as a text of its own (the row's estimate stays a numeric moderator's slope)
        ...(u.k_novalue != null ? { k_novalue: u.k_novalue } : {}), ...(cmp ? { labels: { compared: cmp } } : {}),
        ...(cmp && !c && u.reg.coefficients[1] ? (k => ({ contrast_text: k.est == null || k.lo == null ? W('notEstimableOne')
          : W('slope', k.est, k.lo, k.hi) }))(u.reg.coefficients[1]) : {}),
        // a factor with one level in the rows (every trial blinded, say): no contrast to test (Sham #38)
        ...(u.test?.df1_model === 0 ? { ci_text: W('notEstimable'), note: W('oneLevelIn', u.reg.k_trials) } : {}) }, u); }
    for (const x of md.multivariable) if (x.reg) for (const t of x.tests) put(mrRow('MR-MULTI', x.title, t.title, t, t.permutation, x.reg, o++), t);
    const b = md.bootstrap;
    if (b && !b.stale) put({ ...poolRow('BOOT', W('bootTitle'), 'All', null, o++), trials: r.k_trials, estimate: b.ratio_median, lo: b.ratio_lo, hi: b.ratio_hi,
      ci_text: ci2(b.ratio_median, b.ratio_lo, b.ratio_hi), permutations: b.resamples, note: W('bootNote', b.resamples, b.share_active_le_0) }, b);
  }
  for (const t of m.trialLevel) put({ ...poolRow(t.code, t.analysis, 'All', null, o++), trials: t.k_trials, estimate: t.estimate, lo: t.ci_lo, hi: t.ci_hi, p: t.p,
    ci_text: t.estimate == null ? W('notEstimated') : ci2(t.estimate, t.ci_lo, t.ci_hi), p_model: W('p', t.p), note: t.events != null ? W('trialsFailed', t.scale, t.events) : t.scale }, t);
  const sae = m.sae;
  if (sae) put({ ...poolRow('SAE', W('saeTitle'), 'All', null, o++), trials: sae.k_trials, participants: sae.participants, counts: W('k2', sae.k_trials, sae.participants),
    estimate: sae.rate, lo: sae.ci_lo, hi: sae.ci_hi, pi_lo: sae.pi_lo, pi_hi: sae.pi_hi, events: sae.events, ci_text: sae.rate == null ? W('notPooled') : ci2(sae.rate, sae.ci_lo, sae.ci_hi), pi_text: sae.pi_lo == null ? '' : range2(sae.pi_lo, sae.pi_hi),
    note: W('saeNote', sae.events, sae.arms_with_zero, sae.crude_rate, sae.trials_not_usable, sae.changed.length, sae.missing.length) }, sae);
  for (const g of m.percent.groups) put({ ...poolRow('PCT', W('pctTitle'), g.group, null, o++), trials: g.k_trials, outcomes: g.k_arms, counts: W('k2', g.k_trials, g.k_arms),
    estimate: g.median, lo: g.q1, hi: g.q3, ci_text: ci1(g.median, g.q1, g.q3), note: W('range', g.min, g.max),
    // the smallest and largest trial value as numbers, as a subgroup level's are (a table prints the range from them, not from the note)
    ...(g.min != null && g.max != null ? { trial_min: g.min, trial_max: g.max } : {}) }, g);
  for (const b of m.benchmark) put({ ...poolRow('BENCH', W('benchTitle'), b.level, b.smcr, o++), trials_extracted: b.trials_extracted, smcr_counts: W('k2', b.smcr.k_trials, b.smcr.participants),
    resp_counts: W('k2', b.resp_trials, b.resp_participants), resp_text: b.resp ? (b.resp.est == null ? '' : ci1(b.resp.est, b.resp.ci_lo, b.resp.ci_hi)) : b.resp_trials ? W('notPooledOf', b.resp_events, b.resp_participants) : W('none'),
    resp_trials: b.resp_trials, resp_participants: b.resp_participants, resp: b.resp?.est != null ? b.resp.est / 100 : null, resp_lo: b.resp?.est != null ? b.resp.ci_lo / 100 : null,
    resp_hi: b.resp?.est != null ? b.resp.ci_hi / 100 : null, ratio: b.ratio, ratio_lo: b.ratio_lo, ratio_hi: b.ratio_hi,
    ratio_trials: b.ratio_trials, ratio_text: W('ratioLo', b.ratio, b.ratio_lo, b.ratio_hi) }, b);
  // rows the engine computed and the table did not hold before 22 Nov 2026 (work queue row 67): emitted after every earlier row, under codes
  // of their own, so no earlier row's id moves (a v2 id counts rows per code and level; a set's level rows above move later rows' order only)
  for (const g of m.sameInstrument || []) put(poolRow(`SI:${g.instrument}`, W('oneInstrument', T.primary, g.instrument), 'All', g.pool, o++, { section: 'sensitivity', set: `SI:${g.instrument}`, labels: { instrument: g.instrument } }), g.pool);
  for (const g of m.grade || []) for (const row of gradeRowsOf(g, () => o++)) put(row, g.pool);
  // the minimum detectable difference of each coefficient (Sham #26; a plan's moderators.detectable: { alpha, power }): (t(1 − alpha/2, df) +
  // t(power, df)) × CR2 SE, on the coefficient's Satterthwaite df; none where the CR2 SE is not estimable. A factor's row also says the
  // trials/outcomes at its level and at the reference (k_level).
  const det = m.plan?.moderators?.detectable, mddOf = (se, df) => (det && se != null && Number.isFinite(se) && df > 0 ? (qt(1 - (det.alpha ?? 0.05) / 2, df) + qt(det.power ?? 0.8, df)) * se : null);
  const coefRow = (u, c, name, mult = 1, label = '') => {
    const t = u.term, factor = name !== u.code, lv = factor ? [...new Set(u.reg.rows.map(r => String(r[t.var])))] : [], ref = lv.find(l => !u.reg.names.includes(`${u.code}${l}`));
    const kOf = l => { const x = u.reg.rows.filter(r => String(r[t.var]) === l); return W('k2', new Set(x.map(r => r.trial)).size, x.length); }, sc = x => (x == null ? null : x * mult), mdd = mddOf(c.se, c.df);
    const term = !factor ? (label ? W('comma2', u.title, label) : u.title) : W('colon', u.title, name.startsWith(u.code) ? name.slice(u.code.length) : name);
    // the label `compared`: what the coefficient compares (change-synthesis.mjs coefWords), or the display multiple's words ("per 12 weeks")
    const cmp = label || u.coefWords?.[name];
    return { ...poolRow('MR-COEF', u.title, 'All', null, o++), term, kind: 'coefficient', section: 'moderator', set: 'primary', trials: u.reg.k_trials, outcomes: u.reg.k_outcomes, counts: W('k2', u.reg.k_trials, u.reg.k_outcomes), ...(cmp ? { labels: { compared: cmp } } : {}),
      estimate: sc(c.est ?? null), se: sc(c.se ?? null), lo: sc(c.lo ?? null), hi: sc(c.hi ?? null), df: c.df ?? null, p: c.p ?? null, ...(det ? { mdd: sc(mdd) } : {}), ...(factor && ref != null ? { k_level: W('against', kOf(name.slice(u.code.length)), kOf(ref)) } : {}),
      ci_text: c.est == null || c.lo == null ? W('notEstimableOne') : ci2(sc(c.est), sc(c.lo), sc(c.hi)) };
  };
  if (md) for (const u of md.univariable) if (u.reg) u.reg.coefficients.forEach((c, j) => { if (j > 0) put(coefRow(u, c, u.reg.names[j]), u); });
  // the plan's pairwise contrasts (contrasts): one row per pair, term "a − b", its CR2 CI and p and the Holm-adjusted p; the label `compared`
  // names the pair in words with each level's trials ("Epilepsy (5) vs Dementia and cognition (6)"), as a table prints it
  for (const { def, pairs, rows: cmpRows } of m.contrasts || []) for (const x of pairs) put({ ...poolRow(def.code, def.title || W('pairwiseBy', def.by), 'All', null, o++), term: W('minus', x.a, x.b), kind: 'contrast', section: 'subgroup', set: 'primary',
    estimate: x.est, lo: x.lo, hi: x.hi, df: x.df, p: x.p, ...(x.p_adj != null ? { p_adj: x.p_adj } : {}), ...(x.p_model != null ? { p_m: x.p_model } : {}), ...(x.p_model_adj != null ? { p_m_adj: x.p_model_adj } : {}),
    counts: W('k2', x.k_a, x.k_b), labels: { compared: W('vs', x.a, x.k_a, x.b, x.k_b) }, ci_text: x.est == null ? W('notEstimable') : ci2(x.est, x.lo, x.hi), note: x.df != null && x.df < 4 ? W('lowDf') : '' }, cmpRows ? cmpRows.filter(r => String(r[def.by]) === x.a || String(r[def.by]) === x.b) : null);   // its members: the trials of both levels
  // the plan's subgroups within a scope and their test of differences (subgroupTests): a pooled row per level, labelled "<scope>: <level>",
  // then one test row per scope (Q-between with its Knapp–Hartung F, and the multilevel model's F, model-based and CR2)
  for (const { def, scopes } of m.subgroupTests || []) for (const sc of scopes) {
    const title = def.title || W('subgroupsBy', def.by), t = sc.test, mt = t.test, named = x => (x.length ? W('named', x.map(l => [l.level, l.k])) : '');
    for (const l of sc.levels) put(poolRow(def.code, title, W('colon', sc.label, l.label), l.pool, o++, { section: 'subgroup', set: 'primary', labels: { scope: sc.label, subgroup: l.label },
      ...(l.trial_min != null ? { trial_min: l.trial_min, trial_max: l.trial_max } : {}) }), l.pool);
    // the levels it compares and those it leaves out, each with its trials, as labels (Sham #31 prints them in columns of their own), and how many it compares
    put({ ...poolRow(def.code, title, sc.label, null, o++), term: W('sgTest'), kind: 'test', section: 'subgroup', set: 'primary', ci_text: '', levels_compared: t.levels.length,
      labels: { scope: sc.label, compared: named(t.levels) || W('noneLc'), ...(t.left.length ? { left: named(t.left) } : {}) },
      ...(mt ? { trials: t.k_trials, outcomes: t.k_outcomes, counts: W('k2', t.k_trials, t.k_outcomes), statistic: t.QM, d1: t.QMdf, p: t.QMp, f_kh: t.F_kh, d1_kh: t.df1_kh, d2_kh: t.df2_kh, p_kh: t.p_kh,
        f_m: mt.F_model, d1_m: mt.df1_model, d2_m: mt.df2_model, p_m: mt.p_model, f_c: mt.F_cr2, d1_c: mt.df1_cr2, d2_c: mt.df2_cr2, p_c: mt.p_cr2 } : {}),
      note: W('sgNote', named(t.levels), t.left.length ? named(t.left) : '', m.plan.minTrials ?? 3, !!mt, mt ? mt.constraints_used : null, mt ? mt.constraints : null, mt ? mt.df2_cr2 : null) }, t);
  }
  // the per-trial composite (trialComposite): one row per trial, its class in `group`; its level of `by` is its scope and, with the plan's
  // `subgroup`, that field its subgroup, and the trials come level by level (the order of byLevel), subgroups with more trials first, then by name
  const tc = m.trialComposite;
  if (tc) for (const t of trialsShown(tc, m.byLevel)) put({ ...poolRow(tc.def.code, tc.def.title || W('compositeTitle'), t.trial, null, o++), section: 'primary', set: 'primary', kind: 'effect', measure: 'SMCR', group: t.level,
    trials: 1, outcomes: t.k, ...(t.participants != null ? { participants: t.participants } : {}), estimate: t.est, se: Math.sqrt(t.v), lo: t.ci_lo, hi: t.ci_hi, smallest: t.smallest, largest: t.largest, weight: t.weight, ...(t.flagged != null ? { flagged: t.flagged } : {}),
    ci_text: ci2(t.est, t.ci_lo, t.ci_hi), note: t.flagged ? W('flagged', t.flagged, t.k, tc.def.flagNotIn) : '',
    labels: { scope: t.level == null ? '' : levelLabel(m.plan, t.level), ...(t.subgroup != null && t.subgroup !== '' ? { subgroup: levelLabel(m.plan, t.subgroup) } : {}) } }, t);
  // what the adverse-event pool rests on (saeItems): one row per item, code SAE-ITEM
  const si = m.saeItems, sp = m.sae;
  if (si && sp) {
    // each item names its measure: a rate per participant, a count of groups or events, the exposure field's unit, a rate per unit of exposure
    const item = (level, measure, extra) => put({ ...poolRow('SAE-ITEM', W('saeItemTitle'), level, null, o++), section: 'safety', set: 'primary', kind: 'item', measure, ci_text: '', ...extra }, sp);
    const PP = 'rate', CT = 'count';   // 'rate': events per participant, the measure of SAE itself
    item(W('meanRate'), PP, { estimate: si.mean_rate, ci_text: W('f2', si.mean_rate), note: W('meanRateNote') });
    item(W('halfGroups'), CT, { k: si.half_groups, ci_text: W('halfOf', si.half_groups, si.half_events, sp.events), note: W('semi', si.half_trials) });
    if (si.largest) item(W('largestGroup'), CT, { k: si.largest.events, ci_text: W('inParticipants', si.largest.events, si.largest.n), note: si.largest.trial });
    item(W('countingParticipants'), CT, { k: si.lower_bound, ci_text: W('of', si.lower_bound, sp.k_trials), note: W('lowerBound') });
    item(W('overN'), CT, { k: si.over_n.length, ci_text: String(si.over_n.length), note: W('overNNote', si.over_n.map(c => [c.trial, c.events, c.n])) });
    const x = si.exposure;
    if (x) {
      const ratePer = W('ratePer', x.per, x.unit);
      item(W('exposureField', x.field), x.fieldUnit || x.field, { trials: x.groups, median: x.median, lo: x.min, hi: x.max, ci_text: x.median == null ? W('noneLc') : ci1(x.median, x.min, x.max),
        note: W('groupsHave', x.groups, sp.k_trials, x.groups_without, x.events_without) });
      item(W('eventsPer', x.per, x.unit, 'model'), ratePer, { trials: x.groups, participants: x.participants, estimate: x.rate, lo: x.lo, hi: x.hi, pi_lo: x.pi_lo, pi_hi: x.pi_hi,
        ci_text: x.rate == null ? W('notPooled') : ci1(x.rate, x.lo, x.hi), pi_text: x.pi_lo == null ? '' : W('to1', x.pi_lo, x.pi_hi), note: W('exposureModelNote', x.events, x.time, x.unit, x.tau2) });
      item(W('eventsPer', x.per, x.unit, 'crude'), ratePer, { estimate: x.crude, ci_text: W('f1', x.crude), note: W('eventsOver', x.events, x.time, x.unit) });
      if (x.per_participant) item(W('perParticipantModel'), PP, { trials: x.groups, estimate: x.per_participant.rate, lo: x.per_participant.lo, hi: x.per_participant.hi,
        ci_text: ci2(x.per_participant.rate, x.per_participant.lo, x.per_participant.hi) });
    }
  }
  // a numeric moderator's slope again per its display multiple (a term's display: { per: 12, label: 'per 12 weeks' }), after every other row
  if (md) for (const u of md.univariable) if (u.reg && u.term?.display?.per && u.reg.names.length === 2 && u.reg.names[1] === u.code) put(coefRow(u, u.reg.coefficients[1], u.code, u.term.display.per, u.term.display.label || W('per', u.term.display.per)), u);
  // the plan's planning examples (planning): one item row per quantity, in the instrument's points, participants per group or a probability
  for (const pe of m.planning || []) {
    const d = pe.def, x = pe.expected, U = d.instrument, item = (level, measure, extra) => put({ ...poolRow(d.code, d.title || W('planTitle', U), level, null, o++), section: 'descriptive', set: 'primary', kind: 'item', measure, ci_text: '', ...extra }, pe.pool || null);
    // rows made after every earlier row of the example (so no earlier row moves): the SD of the change a correlation of `correlation` (0.5) implies, and
    // beside the sham change its prediction interval and the predictive distribution's df, each as an item of its own. The inputs a row's calculation
    // used are stats beside it (sd_used, diff_used, ...: not printed numbers, lib/analysis-run.mjs BESIDE), so a table words how it was obtained
    const rd = v => (d.round == null || v == null ? v : Number(v.toFixed(d.round))), Kz = ((d.z?.alpha ?? 1.96) + (d.z?.power ?? 0.84)) ** 2, rCor = d.correlation ?? 0.5;
    const sdR = pe.refSD * Math.sqrt(2 * (1 - rCor)), sdAtR = () => item(W('sdAtR', rCor), 'points', { estimate: sdR, ci_text: W('f1', sdR), note: W('sdAtRNote', rCor) });
    if (pe.refSD == null) { item(W('refSD'), 'points', { ci_text: W('noRefSD', U) }); continue; }
    item(W('refSD'), 'points', { estimate: pe.refSD, trials: pe.ref.trials, participants: pe.ref.participants, ci_text: W('f2', pe.refSD), note: W('groups', pe.ref.groups) });
    item(W('sdChange'), 'points', { estimate: pe.change.sd, trials: pe.change.trials, participants: pe.change.participants, lo: pe.change.min, hi: pe.change.max, ci_text: pe.change.sd == null ? W('sdNotUsed') : W('f1', pe.change.sd), note: W('groups', pe.change.groups) });
    item(W('sdUsed'), 'points', { estimate: pe.sd, ci_text: W('f1', pe.sd) });
    const p = pe.pool;
    if (p?.est == null) { item(W('shamChange'), 'points', { trials: p?.k_trials ?? 0, ci_text: W('notPooled') }); sdAtR(); continue; }
    item(W('shamChange'), 'points', { trials: p.k_trials, outcomes: p.k_outcomes, estimate: p.est * pe.refSD, lo: p.ci_lo * pe.refSD, hi: p.ci_hi * pe.refSD, pi_lo: p.pi_lo * pe.refSD, pi_hi: p.pi_hi * pe.refSD, df: p.df,
      ci_text: ci1(p.est * pe.refSD, p.ci_lo * pe.refSD, p.ci_hi * pe.refSD), pi_text: W('to1', p.pi_lo * pe.refSD, p.pi_hi * pe.refSD) });
    for (const n of pe.n) { item(W('differenceOf', n.label), 'points', { estimate: n.value, ci_text: W('f1', n.value) }); item(W('perGroupOf', n.label), 'participants per group', { k: n.n, ci_text: String(n.n), n_exact: 2 * Kz * pe.sd ** 2 / n.value ** 2, sd_used: pe.sd, diff_used: n.value }); }
    const n0 = pe.n[0]?.n;
    item(W('activeCounts'), 'points', { estimate: pe.active, ci_text: W('f1', pe.active), diff_used: d.differences[0].value, sham_used: p.est * pe.refSD });
    item(W('dLo'), 'points', { estimate: pe.d_lo, ci_text: W('f1', pe.d_lo), active_used: pe.active, pi_used: rd(p.pi_lo * pe.refSD) });
    item(W('powerLo'), 'probability', { estimate: pe.power_lo, ci_text: W('pct', pe.power_lo), ...(n0 != null ? { n_used: n0 } : {}) });
    item(W('dHi'), 'points', { estimate: pe.d_hi, ci_text: W('f1', pe.d_hi), active_used: pe.active, pi_used: rd(p.pi_hi * pe.refSD) });
    item(W('powerHi'), 'probability', { estimate: pe.power_hi, ci_text: W('pct', pe.power_hi), ...(n0 != null ? { n_used: n0 } : {}) });
    item(W('powerDesign'), 'probability', { estimate: pe.power_design, ci_text: W('pct', pe.power_design), note: W('powerDesignNote') });
    if (x) {
      item(W('predictive'), 'points', { estimate: x.mean, se: x.scale, df: x.df, pi_lo: x.pi_lo, pi_hi: x.pi_hi, ci_text: W('predictiveText', x.mean, x.scale, x.df),
        // what the scale is made of: the reference SD x sqrt(CR2 SE^2 + the sum of the variance components), the SE and variance in reference SDs
        tau2: x.tau2, se_pool: p.se, ref_sd: pe.refSD });
      item(W('expectedPower'), 'probability', { estimate: x.power, k: x.n, ci_text: W('pct', x.power) });
      item(W('pHalf'), 'probability', { estimate: x.p_half, ci_text: W('pct', x.p_half), note: W('belowPoints', x.d_half), d_half: x.d_half });
      item(W('pNeg'), 'probability', { estimate: x.p_neg, ci_text: W('pct', x.p_neg) });
      item(W('ceiling'), 'probability', { estimate: x.ceiling, ci_text: W('pct', x.ceiling) });
      item(W('power2n'), 'probability', { estimate: x.power_2n, k: 2 * x.n, ci_text: W('pct', x.power_2n) });
      item(W('power4n'), 'probability', { estimate: x.power_4n, k: 4 * x.n, ci_text: W('pct', x.power_4n) });
      item(W('n80'), 'participants per group', { k: x.n80, estimate: x.power_n80, ci_text: x.n80 == null ? W('noSampleSize') : String(x.n80), ...(x.n80 != null && x.n ? { times_design: x.n80 / x.n } : {}) });
    }
    // after every earlier row of the example
    item(W('shamChangePI'), 'points', { trials: p.k_trials, outcomes: p.k_outcomes, pi_lo: p.pi_lo * pe.refSD, pi_hi: p.pi_hi * pe.refSD, pi_text: W('to1', p.pi_lo * pe.refSD, p.pi_hi * pe.refSD) });
    sdAtR();
    if (x) item(W('predictiveDf'), 'df', { df: x.df, ci_text: W('f1', x.df), note: W('predictiveDfNote') });
    // the integration checked by a simulation with a fixed seed, only when the plan asks for it (simulate: { draws, seed }): after every earlier row
    // the generator and seed are said beside the note (sim_method) and the note is kept out of the run's printed numbers (untraced), so a seed or
    // a count of draws is not a number the run prints; a plan whose simulate is not valid gets a row saying why, not a check
    const simBad = d.simulate && x && x.n != null ? simulateProblem(d.simulate) : '', sv = d.simulate && x && x.n != null && !simBad ? simulateExpected(d, pe, x) : null;
    if (simBad) item(W('simCheck'), 'probability', { ci_text: W('notRunBecause', simBad) });
    if (sv) item(W('simCheck'), 'probability', { estimate: sv.e, sim_half: sv.half, sim_neg: sv.neg, draws: sv.draws, seed: sv.seed, sim_agrees: sv.agrees ? 1 : 0,
      ci_text: W('simText', sv.e, sv.half, sv.neg), sim_method: W('simMethod', sv.seed), untraced: ['note'],
      note: W('simNote', sv.draws, sv.seed, sv.agrees, sv.tol) });
  }
  // more of what the adverse-event pool rests on, after every earlier row (so no id or order of an earlier row moves): the between-trial variance of
  // the log rate, the crude ratio, the groups without an event (k of N), the trials that hold half of the events with their events and participants,
  // the exposure model's prediction interval and the exposure field's median and range with the groups left out, as a report prints them
  if (si && sp) {
    const SI = (level, measure, extra) => put({ ...poolRow('SAE-ITEM', W('saeItemTitle'), level, null, o++), section: 'safety', set: 'primary', kind: 'item', measure, ci_text: '', ...extra }, sp);
    const byTrial = new Map((sp.rows || []).map(c => [c.trial, c]));
    if (sp.tau2 != null) SI(W('tau2Rate'), 'rate', { estimate: sp.tau2, ci_text: W('f2', sp.tau2), note: W('logScale') });
    if (sp.crude_rate != null) SI(W('crudeRatio'), 'rate', { estimate: sp.crude_rate, trials: sp.k_trials, participants: sp.participants, events: sp.events, ci_text: W('f2', sp.crude_rate), note: W('eventsOverP', sp.events, sp.participants) });
    SI(W('noEvent'), 'count', { k: sp.arms_with_zero, trials: sp.k_trials, ci_text: W('of', sp.arms_with_zero, sp.k_trials) });
    SI(W('halfGroupsWith'), 'count', { k: si.half_groups, events: si.half_events, ci_text: W('halfOf', si.half_groups, si.half_events, sp.events),
      note: W('semiWords', si.half_trials.map(t => (byTrial.has(t) ? W('eventsIn', t, byTrial.get(t).events, byTrial.get(t).n) : t))) });
    const x = si.exposure;
    if (x) {
      if (x.pi_lo != null) SI(W('eventsPerPI', x.per, x.unit), W('ratePer', x.per, x.unit), { trials: x.groups, pi_lo: x.pi_lo, pi_hi: x.pi_hi, pi_text: W('to1', x.pi_lo, x.pi_hi) });
      // the median and range printed whole when whole (13 (1 to 104)), the groups the field is not recorded for named, with their events
      if (x.median != null) SI(W('exposureFieldLeft', x.field), x.fieldUnit || x.field, { trials: x.groups, k: x.groups_without.length, k_all: sp.k_trials, events: x.events_without, median: x.median, lo: x.min, hi: x.max,
        ci_text: W('whole', x.median, x.min, x.max), note: W('comma', x.groups_without) });
    }
  }
  // batch 10 B (24 Nov 2026), after every earlier row so no id or order moves. A moderator model's contrasts against its reference (MR-CONTRAST,
  // one row per model with a factor or a coefficient, its level the model's code so no id moves when a model is added): the coefficients joined as a report prints them, the reference level of each factor in
  // words, and the coefficient budget (coefficients against one per 10 trials); the plan's tag of the model (moderators.tags: { <code>: 'M1' }) as
  // the label `model`
  if (md) {
    const tags = m.plan?.moderators?.tags || {}, termDefs = m.plan?.moderators?.terms || [];
    const contrastRow = (code, title, terms, reg, of = reg) => {
      const parts = [], refs = [];
      for (const t of terms) {
        if (!t) continue;
        const own = reg.names.map((n, j) => [n, j]).filter(([n, j]) => j > 0 && n.startsWith(t.code) && (n === t.code || !termDefs.some(u => u.code !== t.code && u.code.startsWith(t.code) && n.startsWith(u.code))));
        if (own.length === 1 && own[0][0] === t.code) { const c = reg.coefficients[own[0][1]]; parts.push(W('part', t.title, c.est == null ? null : [c.est, c.lo, c.hi])); continue; }
        const lv = [...new Set(reg.rows.map(r => String(r[t.var])))], ref = t.ref != null ? String(t.ref) : lv.find(l => !reg.names.includes(`${t.code}${l}`));
        // the factor named without its qualifier in brackets ("Modality (levels with 3 or more trials)" is Modality)
        if (ref != null) refs.push(W('refIs', t.title, levelLabel(m.plan, ref)));
        for (const [n, j] of own) { const c = reg.coefficients[j]; parts.push(W('part', levelLabel(m.plan, n.slice(t.code.length)), c.est == null || c.lo == null ? null : [c.est, c.lo, c.hi])); }
      }
      const k = reg.names.length - 1, per10 = reg.k_trials / 10;
      put({ ...poolRow('MR-CONTRAST', title, code, null, o++), term: W('contrastsTerm'), kind: 'contrast', section: 'moderator', set: 'primary', trials: reg.k_trials, outcomes: reg.k_outcomes,
        counts: W('k2', reg.k_trials, reg.k_outcomes), coefficients: k, per10, contrasts: W('semi', parts), ci_text: parts.length ? W('semi', parts) : W('noCoefficient'), reference_text: refs.length ? W('reference', refs) : '',
        budget: W('budget', k, reg.k_trials, per10), ...(tags[code] ? { labels: { model: String(tags[code]) } } : {}) }, of);   // its members: the trials the model reads, as its tests'
    };
    for (const u of md.univariable) if (u.reg) contrastRow(u.code, u.title, [u.term], u.reg, u);
    for (const x of md.multivariable) if (x.reg) contrastRow(x.code, x.title, (x.terms || (m.plan?.moderators?.multivariable || []).find(d => d.code === x.code)?.terms || []).map(c => termDefs.find(t => t.code === (typeof c === 'string' ? c : c?.code))), x.reg, x.tests?.[0] || x);
  }
  // each included trial's standing in the primary sham SMCR analysis (STANDING, one row per trial with analysis rows, in the order of the rows):
  // in the primary set, a randomized withdrawal analyzed apart, or the first rule that stops its sham SMCR, as a code (a report words it; a judgment
  // by rule, so its printed text is empty); the
  // plan's note on a trial (standingNotes: { <trial>: text }) beside it, for a reason the rules do not hold
  const trialRows = new Map(); for (const r of m?.sets?.all || []) { if (!trialRows.has(r.trial)) trialRows.set(r.trial, []); trialRows.get(r.trial).push(r); }
  for (const st of standingsOf(m)) put({ ...poolRow('STANDING', W('standingTitle'), st.trial, null, o++), kind: 'judgment', section: 'descriptive', set: 'primary',
    ci_text: '', standing: st.standing, ...(st.note ? { standing_note: st.note } : {}), ...(st.registry ? { labels: { registry: st.registry } } : {}) }, trialRows.get(st.trial) || null);   // its member: the trial
  // the detectable-difference extension (R10; Sham power option 4, 27 Nov 2026), after every earlier row so no id or order moves; only with
  // moderators.detectable. MDD-POOL: each indication-class pool and each subgroup pool against 0, (t(1 − alpha/2, df) + t(power, df)) × CR2 SE
  // on its Satterthwaite df. MDD-TRIALS: for each pairwise class contrast and each target SMCR difference (detectable.targets, default 0.2 and
  // 0.3), the trials a synthesis would need for that power, the CR2 SE scaled by √(k_now / k_needed) and the df by k_needed / k_now (solved
  // by iteration); "already" when the contrast's own MDD is at or below the target.
  if (det) {
    const targets = det.targets || [0.2, 0.3];
    const mddRow = (title, level, p, extra) => {
      const mdd = mddOf(p?.se, p?.df);
      put({ ...poolRow('MDD-POOL', title, level, p, o++, { kind: 'detectable', ...extra }), se: p?.se ?? null, mdd, ci_text: mdd == null ? W('notEstimable') : W('mddText', mdd, p.se, p.df),
        note: p?.df != null && p.df < 4 ? W('lowDf') : '' }, p);
    };
    for (const b of m.byLevel || []) mddRow(W('mddByClass'), b.level, b.pool, { section: 'subgroup', set: 'primary', labels: { subgroup: levelLabel(m.plan, b.level) } });
    for (const { def, scopes } of m.subgroupTests || []) for (const sc of scopes) for (const l of sc.levels)
      mddRow(W('mddOf', def.title || W('subgroupsByLc', def.by)), W('colon', sc.label, l.label), l.pool, { section: 'subgroup', set: 'primary', labels: { scope: sc.label, subgroup: l.label } });
    const needed = (se, df, k, d) => trialsNeeded({ se, df, k, d, alpha: det.alpha ?? 0.05, power: det.power ?? 0.8 });
    for (const { def, pairs } of m.contrasts || []) for (const x of pairs) for (const d of targets) {
      const k = (x.k_a || 0) + (x.k_b || 0), se = x.se ?? (x.hi != null && x.lo != null && x.df > 0 ? (x.hi - x.lo) / (2 * qt(0.975, x.df)) : null), n = needed(se, x.df, k, d);
      put({ ...poolRow('MDD-TRIALS', W('trialsNeededTitle', det.power ?? 0.8), W('colon', W('minus', x.a, x.b), d), null, o++), kind: 'detectable', section: 'subgroup', set: 'primary',
        term: W('minus', x.a, x.b), target: d, trials: k, se, df: x.df, mdd: mddOf(se, x.df), trials_needed: n?.k ?? null, labels: { compared: W('vs', x.a, x.k_a, x.b, x.k_b), target: String(d) },
        ci_text: n == null ? W('notEstimable') : n.already ? W('detectableNow', k) : W('trialsNow', n.k, k), note: W('seScaled', def.code) });
    }
  }
  // the Bayesian partial-pooling extension (R15; Sham retrospective item 15, 27 Nov 2026), after every earlier row so no id or order moves;
  // only for a sensitivity set with `bayes`. BAYES:<code>: the mean (All) and each class's partially pooled effect, the posterior mean with
  // its 95% credible interval, the predictive interval of a new trial in a new class, P(effect > 0) and the τ posterior medians
  for (const x of m.sensitivity) if (x.bayes) {
    const b = x.bayes, tau = ['class', 'trial', 'outcome'].filter(k => b.tau?.[k]).map(k => [k, b.tau[k].median, b.tau[k].lo, b.tau[k].hi]);
    const extra = p => ({ kind: 'bayes', section: 'sensitivity', set: x.code, p: null, df: null, p_gt0: p.p_gt0 ?? null, sd: p.sd ?? null });
    const crText = p => (p.est == null ? ciOf(p) : W('crI', p.est, p.ci_lo, p.ci_hi)), title = W('bayesTitle', x.title);
    put({ ...poolRow(`BAYES:${x.code}`, title, 'All', b, o++, extra(b)), ci_text: crText(b),
      note: b.est == null ? b.note : W('bayesNote', b.p_gt0, tau, b.note) }, b);
    for (const c of b.classes || []) put({ ...poolRow(`BAYES:${x.code}`, title, c.level, { ...c, structure: b.structure }, o++, { ...extra(c), labels: { scope: levelLabel(m.plan, c.level) } }),
      ci_text: crText(c), pi_lo: null, pi_hi: null, pi_text: '', note: W('partialNote', c.p_gt0) }, b);
  }
  // a note starts with a capital letter once printed (lib/change-table-words.mjs tableWords)
  if (reads) rows.forEach((r, i) => { r.reads = readsOf(froms[i]); });
  // `members`: beside the rows, the studies each pooled result rests on (its registered reads), or null
  return { rows, members: froms.map(x => membersOf(m, x)), units: froms.map(unitsOf) };
}


/** The protocol's association rule over a change synthesis's moderators (CR2 and permutation p < 0.05, CR2 denominator df >= 4); null without moderators. */
export function associationOf(model) {
  const md = model?.moderators;
  if (!md) return null;
  const met = md.univariable.filter(u => u.test && u.test.p_cr2 < 0.05 && u.test.df2_cr2 >= 4 && u.permutation && !u.permutation.stale && u.permutation.p < 0.05).map(u => u.title);
  return { met, rule: 'the association rule (CR2 and permutation p < 0.05, CR2 df at least 4)' };
}

// ---- the figures, as Syntheses lists and draws them ---------------------------------------------------------------------------------
const FOREST = (where, extra = {}) => ({ query: { from: 'effects', where: `Synthesis = ${where}`, select: ['Group', 'Study', 'Estimate', 'Lower 95% CI', 'Upper 95% CI', 'Weight', 'Pooled', 'Interval'], limit: 500 },
  groupRowsBy: 'Group', chart: { type: 'forest', x: 'Study', y: 'Estimate', lo: 'Lower 95% CI', hi: 'Upper 95% CI', weight: 'Weight', pooled: 'Pooled', interval: 'Interval', groupOrder: 'rows', ref: 0, xLabel: 'SMCR (improvement positive)', ...extra } });
/** The change figures: { code, title, kind, spec } (a spec over the effects source, as an output of the project would be). */
export const CHANGE_FIGURES = [
  { code: 'SMCR', title: 'Sham SMCR by indication class', kind: 'forest', spec: FOREST('SMCR') },
  { code: 'ACT', title: 'Active-arm SMCR by indication class', kind: 'forest', spec: FOREST('ACT') },
  { code: 'RESP', title: 'Sham responders by indication class', kind: 'forest', spec: FOREST('RESP', { ref: undefined, xLabel: 'Sham responders (%)' }) },
  { code: 'SMD', title: 'Between-arm SMD at the end of the blinded phase', kind: 'forest', spec: FOREST('SMD', { xLabel: 'SMD (positive favours active)' }) },
  { code: 'RW', title: 'Randomized-withdrawal sham phases', kind: 'forest', spec: FOREST('RW') },
  { code: 'SENS', title: 'Sensitivity analyses of the sham SMCR', kind: 'forest', spec: FOREST('SENS', { weight: undefined, interval: undefined, yLabel: 'Sensitivity analysis', measure: 'SMCR' }) },
  { code: 'SUBGROUPS', title: 'Sham SMCR by subgroup', kind: 'forest', spec: FOREST('SUBGROUPS') },
  { code: 'FUNNEL', title: 'Funnel plot of the sham SMCR', kind: 'funnel', spec: { query: { from: 'effects', where: 'Synthesis = FUNNEL', select: ['Study', 'Estimate', 'SE', 'Pooled'], limit: 500 },
    chart: { type: 'funnel', x: 'Estimate', y: 'SE', pooled: 'Pooled', xLabel: 'SMCR (improvement positive)' } } },
];
/** The change figures a model can draw, each with how many rows it has: [{ code, title, kind, k }]. */
export const figureListOf = m => CHANGE_FIGURES.map(f => ({ code: f.code, title: f.title, kind: f.kind, k: effectSection(m, f.code).filter(r => !r.pooled && !r.interval).length })).filter(f => f.k > 0);
