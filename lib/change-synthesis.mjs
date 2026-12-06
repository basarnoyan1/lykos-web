// The "Change" family of Syntheses (plan §4.15g): within-arm standardized mean changes (SMCR, baseline SD, Hedges-corrected, improvement
// positive) of a review's arms, pooled with outcomes nested in trials (lib/meta-multilevel.mjs) and inferred with CR2 cluster-robust
// standard errors on Satterthwaite df (lib/meta-cr2.mjs); prediction intervals from the CR2 SE, the summed variance components and the same
// df. A port of the sham-response review's 04-analysis.R (1 Nov 2026) so its syntheses are Lykos's own: the primary pool and its protocol
// structure (outcomes in trials in classes, clustered by class), subgroups, sensitivity sets (data selections and correlation choices),
// randomized-withdrawal phases, the active arms and the sham/active ratio (joint model, Fieller), the between-arm SMD, responders (GLMM,
// lib/meta-glmm.mjs), the multilevel Egger tests, the benchmark by class and GRADE for a single-group estimate. The rows come from
// lib/change-rows.mjs; the plan (what is pooled, the sensitivity sets, the subgroups) is `s.synthesis.change` (CHANGE_PLAN_KEYS).
// Resampling (permutation tests, the trial bootstrap) is not run here: tools/lykos-change-resampling.mjs runs it and the plan keeps its results. Pure; app/test/change-synthesis.test.mjs checks it with fixed numbers.
import { escalcRow } from './meta-escalc.mjs';
import { fitMultilevel, predictMean, lrt, invSPD, cheCovariance } from './meta-multilevel.mjs';
import { cr2Parts, cr2Table, cr2Coef } from './meta-cr2.mjs';
import { bayesPool } from './meta-bayes.mjs';
import { model as rmaModel, qt975 } from './meta-general.mjs';
import { poolGlmm } from './meta-glmm.mjs';
import { changeRows, changeRowsConfig, rowsForChangePlan, unmatchedExclusions, changeArmKey } from './change-rows.mjs';
import { recoverArm } from './sd-recovery.mjs';
import { metaRegression, valueOf as termValue, trialAssociations, saeRate, percentImprovement, fingerprint, pairwiseContrasts, subgroupTest, saeItems, trialComposite, planningExample } from './change-moderators.mjs';
import { withReads, pairReads } from './run-reads.mjs';
import { conversionPlan, convertedPools } from './instrument-crosswalks.mjs';
import { vocabFor, termOf, pathOf, isLeaf } from './vocabularies.mjs';
import { registry } from './instruments.mjs';
import { lib_cells$valueOf as valueOf, lib_cells$cellsOf as cellsOf } from "../boot.mjs";

/** The plan's keys: { rows, assumedR, minTrials, minDf (rows whose interval rests on fewer df are marked low_df), roles: { sham, active }, by, withdrawal, sensitivity: [{ code, title, where?, effect?, add?, measure?, rowsOf?, levels?, che?, bayes? }] (measure: MEASURES; levels: also one pool per level of `by`; che: the CHE working ρ; bayes: also the Bayesian partial-pooling pool, bayesPoolOf; add 'maximal-data' takes method?, order?, allOutcomes?: maximalDataRows), subgroups: [{ by, title }], codes } */
// moderators: { terms: [{ code, var, title, level, ref?, levels? }], univariable: [code], multivariable: [{ code, title, terms: [code] }] } (lib/change-moderators.mjs);
// resampling: { permutations: { chunks: [B per chunk], <test>: [B per chunk] }, seeds: { <test>: seed name }, bootstrap: { seed, chunks }, results: { <test>: {...}, bootstrap: {...} } }, the stored
// results of tools/lykos-change-resampling.mjs, each used while the fingerprint of its data is the current one; sae: { rule, coding: [{ trial, arm, events, n, basis, cell }] }
export const CHANGE_PLAN_KEYS = ['rows', 'rowExclusions', 'assumedR', 'minTrials', 'by', 'sensitivity', 'subgroups', 'titles', 'responderSensitivity', 'moderators', 'resampling', 'sae', 'labels', 'minDf', 'certainty', 'standingNotes'];
/**
 * How a level is printed in every table and figure (2 Nov 2026, the owner: "dont use lower case words"): the plan's own label map
 * (`labels`: { "clinician-rated": "Clinician-rated", … }), else the value with its first letter capitalized (sentence case; an acronym such as
 * DBS stays as it is). The value itself stays the key the rows are selected by.
 */
export const levelLabel = (plan, v) => { const s = String(v ?? ''); const own = plan?.labels?.[s]; return own != null && own !== '' ? String(own) : s.charAt(0).toLocaleUpperCase('en-US') + s.slice(1); };

// ---- rows and effects ------------------------------------------------------------------------------------------------------------
const smcr = (change, sd, n, r, dir) => { const e = escalcRow('SMCR', [n, 0, change, sd, r]); return e && Number.isFinite(e.yi) ? { yi: e.yi * dir, vi: e.vi } : null; };
/** Every arm row with its SMCR and the variants the sensitivity sets use (r_prim, yi, vi, yi_r03 …, yi_rms, yi_fb, sei_mod). */
export function withEffects(arms, { assumedR = 0.5 } = {}) {
  return arms.map((a, ix) => {
    const out = { ...a, ix, r_prim: a.r_trial ?? assumedR, r_source: a.r_trial == null ? `imputed ${assumedR}` : 'trial' };
    if (a.smcr_ok) {
      const at = r => smcr(a.change_used, a.baseline_sd, a.n, r, a.dir);
      const set = (k, e) => { out[`yi${k}`] = e?.yi ?? null; out[`vi${k}`] = e?.vi ?? null; };
      set('', at(out.r_prim)); set('_r03', at(a.r_trial ?? 0.3)); set('_r07', at(a.r_trial ?? 0.7)); set('_r05', at(0.5));
      set('_rms', smcr(a.change_used, a.end_sd == null ? a.baseline_sd : Math.sqrt((a.baseline_sd ** 2 + a.end_sd ** 2) / 2), a.n, out.r_prim, a.dir));
      set('_fb', { yi: out.yi, vi: out.vi });
      out.sei_mod = Math.sqrt(2 * (1 - out.r_prim) / a.n);
    } else if (a.dir != null && a.change_used != null && a.baseline_sd == null && a.end_sd > 0 && a.n > 2) {
      const e = smcr(a.change_used, a.end_sd, a.n, 0.5, a.dir); out.yi_fb = e?.yi ?? null; out.vi_fb = e?.vi ?? null;
    }
    return out;
  });
}
/** A row filter: { field: [values] } (all must hold), { not }, { all: [] }, { any: [] }; a boolean value tests truth, others the text. */
export function matchRow(row, spec) {
  if (!spec) return true;
  for (const [k, v] of Object.entries(spec)) {
    if (k === 'not') { if (matchRow(row, v)) return false; continue; }
    if (k === 'all') { if (!v.every(x => matchRow(row, x))) return false; continue; }
    if (k === 'any') { if (!v.some(x => matchRow(row, x))) return false; continue; }
    const vals = Array.isArray(v) ? v : [v], x = row[k];
    if (!vals.some(w => (typeof w === 'boolean' ? Boolean(x) === w : w === null ? x == null : String(x) === String(w)))) return false;
  }
  return true;
}
/** Participants of a set: over the arms, the largest n each arm reports. */
export function participants(rows) {
  const m = new Map(); for (const r of rows) { const k = `${r.trial}\u0001${r.arm}`; m.set(k, Math.max(m.get(k) ?? -Infinity, r.n)); }
  return [...m.values()].reduce((s, x) => s + x, 0);
}
const uniq = a => [...new Set(a)];
/** `obj[key]` computed by `fn` the first time it is read (a class-level fit costs a hundred times a trial-level one). */
const lazy = (obj, key, fn) => { let v, done = false; Object.defineProperty(obj, key, { enumerable: true, configurable: true, get: () => (done ? v : (done = true, v = fn())) }); return obj; };
const trialsOf = rows => uniq(rows.map(r => r.trial));

// ---- one pooled estimate ----------------------------------------------------------------------------------------------------------
/**
 * The pool of `rows` (each with trial, arm, n, indication_class and the effect columns `y`, `v`): struct 'trial' (outcomes in trials,
 * CR2 by trial) or 'class' (outcomes in trials in classes, CR2 by class). { k_trials, k_outcomes, participants, structure, est, se, df,
 * ci_lo, ci_hi, p, pi_lo, pi_hi, ci/pi model, sigma2_class, sigma2_trial, sigma2_outcome, Q, Q_p, note, fit }; not pooled below minTrials.
 * `che`: a working correlation ρ of the sampling errors of one trial's outcomes, which makes the model the correlated and hierarchical effects
 * (CHE) working model of Pustejovsky & Tipton 2022 (V = ρ√(vᵢvⱼ) within a trial, metafor rma.mv(yi, V, …) with CR2 as clubSandwich gives it).
 */
export function robustPool(rows0, { y = 'yi', v = 'vi', struct = 'trial', minTrials = 3, keepFit = false, che = null } = {}) {
  const rows = rows0.filter(r => r[y] != null && Number.isFinite(r[y]) && r[v] > 0), J = trialsOf(rows).length;
  const base = { k_trials: J, k_outcomes: rows.length, participants: rows.length ? participants(rows) : 0, structure: struct, est: null, note: '', ...(che != null ? { che } : {}) };
  if (J < minTrials) return { ...base, note: `fewer than ${minTrials} trials: not pooled` };
  let st = struct;
  if (st === 'class' && uniq(rows.map(r => r.indication_class)).length < 3) st = 'trial (class level not fitted: fewer than 3 classes)';
  const yi = rows.map(r => r[y]), vi = rows.map(r => r[v]), tr = rows.map(r => r.trial), es = rows.map((_, i) => i), cls = rows.map(r => r.indication_class);
  const isClass = st === 'class';
  const V = che != null ? cheCovariance(vi, tr, che) : null;
  let fit = fitMultilevel({ yi, vi, V, levels: isClass ? [cls, tr, es] : [tr, es] });
  if (!fit && !isClass) { fit = fitMultilevel({ yi, vi, V, levels: [tr] }); st = 'trial (outcome level dropped)'; }
  if (!fit) return { ...base, structure: st, note: 'fit failed' };
  const cl = isClass ? cls : tr, pr = predictMean(fit);
  let c;
  try { c = cr2Table(fit, cl)[0]; } catch { c = null; }
  if (!c || c.se == null || !Number.isFinite(c.se)) return { ...base, structure: st, est: fit.beta[0], ci_lo_model: pr.ci_lb, ci_hi_model: pr.ci_ub, note: 'CR2 not computable (singular)' };
  const s2 = fit.sigma2, tot = s2.reduce((a, b) => a + b, 0), q = qt975(c.df), piSe = Math.sqrt(c.se ** 2 + tot);
  return { ...base, structure: st, est: c.est, se: c.se, df: c.df, ci_lo: c.lo, ci_hi: c.hi, p: c.p, pi_lo: c.est - q * piSe, pi_hi: c.est + q * piSe,
    ci_lo_model: pr.ci_lb, ci_hi_model: pr.ci_ub, pi_lo_model: pr.pi_lb, pi_hi_model: pr.pi_ub,
    sigma2_class: isClass ? s2[0] : null, sigma2_trial: isClass ? s2[1] : s2[0], sigma2_outcome: isClass ? s2[2] : s2.length > 1 ? s2[1] : null,
    Q: fit.QE, Q_p: fit.QEp, note: `${isClass ? 'CR2 clustered by indication class' : 'CR2 clustered by trial'}${che != null ? `; CHE working model, within-trial ρ = ${che}` : ''}`,
    ...(keepFit ? { fit, weights: rowWeights(fit) } : {}) };
}
/**
 * The Bayesian partial-pooling pool of a set's rows (R15; Sham retrospective item 15, 27 Nov 2026; lib/meta-bayes.mjs): the primary model,
 * outcomes in trials in classes of `by` (trials only below 3 classes, as robustPool), a flat prior on the mean and half-normal priors on the
 * τs. `bayes`: true, or { class, trial, outcome } prior scales (default 0.5 each, on the SMCR scale), n grid points per level (default 24) and above: thresholds x for
 * P(μ > x) (p_above).
 * `che`: the CHE working ρ of the sampling errors. Not pooled below minTrials; null without rows.
 */
export function bayesPoolOf(rows0, { by = 'indication_class', bayes = true, che = null, minTrials = 3, y = 'yi', v = 'vi' } = {}) {
  const rows = rows0.filter(r => r[y] != null && Number.isFinite(r[y]) && r[v] > 0), J = trialsOf(rows).length;
  const o = bayes === true ? {} : bayes || {};
  const prior = { class: o.class ?? 0.5, trial: o.trial ?? 0.5, outcome: o.outcome ?? 0.5 };
  const base = { k_trials: J, k_outcomes: rows.length, participants: rows.length ? participants(rows) : 0, prior, est: null, note: '' };
  if (J < minTrials) return { ...base, note: `fewer than ${minTrials} trials: not pooled` };
  const yi = rows.map(r => r[y]), vi = rows.map(r => r[v]), tr = rows.map(r => r.trial), cls = rows.map(r => r[by]);
  const withClass = uniq(cls).length >= 3;
  let b;
  try { b = bayesPool({ yi, vi, V: che != null ? cheCovariance(vi, tr, che) : null, trial: tr, cls: withClass ? cls : null, prior, n: o.n ?? 24, above: o.above ?? [] }); }
  catch (e) { return { ...base, note: `not pooled: ${e.message}` }; }
  const pool = x => ({ est: x.mean, sd: x.sd, ci_lo: x.lo, ci_hi: x.hi, median: x.median, p_gt0: x.pGt0, p_above: x.pAbove });
  return { ...base, structure: withClass ? 'Bayesian: classes / trials / outcomes' : 'Bayesian: trials / outcomes (class level not fitted: fewer than 3 classes)',
    ...pool(b.mu), pi_lo: b.predict.lo, pi_hi: b.predict.hi, tau: b.tau, grid: b.grid, ...(che != null ? { che } : {}),
    classes: b.classes.map(c => ({ level: c.level, k_trials: c.k_trials, k_outcomes: c.k_outcomes, participants: participants(rows.filter(r => String(r[by]) === String(c.level))), ...pool(c) })),
    note: `${b.note}${che != null ? `; CHE working model, within-trial ρ = ${che}` : ''}` };
}
/** Each row's weight in percent as metafor's weights() gives it for rma.mv: the diagonal of M⁻¹ over its sum. */
function rowWeights(fit) {
  const W = invSPD(fit.M)?.inv; if (!W) return fit.yi.map(() => null);
  const w = W.map((r, i) => r[i]), t = w.reduce((s, x) => s + x, 0);
  return w.map(x => (100 * x) / t);
}

/** One effect per trial (metafor aggregate, compound symmetry with `rho`, inverse-variance), then REML with Knapp–Hartung: { est, ci, pi, i2, tau2, k }. */
export function aggregatedPool(rows, { rho = 0.5 } = {}) {
  const ag = trialsOf(rows).map(t => {
    const g = rows.filter(r => r.trial === t), S = g.map((a, i) => g.map((b, j) => (i === j ? a.vi : rho * Math.sqrt(a.vi * b.vi)))), Si = invSPD(S).inv;
    const w = Si.map(r => r.reduce((s, x) => s + x, 0)), sw = w.reduce((s, x) => s + x, 0);
    return { trial: t, yi: w.reduce((s, x, i) => s + x * g[i].yi, 0) / sw, vi: 1 / sw };
  });
  const r = rmaModel(ag.map(a => a.yi), ag.map(a => a.vi), { method: 'REML', test: 'knha' });
  if (!r) return null;
  const est = r.beta[0], se = r.se[0], piSe = Math.sqrt(se * se + r.tau2);
  return { k_trials: ag.length, est, se, df: r.df, ci_lo: r.ci_lb[0], ci_hi: r.ci_ub[0], p: r.pval[0], pi_lo: est - r.crit * piSe, pi_hi: est + r.crit * piSe, tau2: r.tau2, i2: r.I2, Q: r.QE, Q_p: r.QEp, trials: ag };
}
/** A meta-regression on one numeric moderator (outcomes in trials, CR2 by trial): the slope's CR2 test and its model-based p. */
export function slopeTest(rows, x) {
  const yi = rows.map(r => r.yi), vi = rows.map(r => r.vi), tr = rows.map(r => r.trial);
  const fit = fitMultilevel({ yi, vi, levels: [tr, rows.map((_, i) => i)], X: rows.map(r => [1, x(r)]) });
  if (!fit) return null;
  // a slope whose regressor is (nearly) constant, an Egger test where every outcome has the same SE, leaves XᵀWX singular at the fit's σ²:
  // no CR2 slope then (28 Nov 2026: the REML fit's second start reached such a σ² in change-bayes.test.mjs's fixture)
  let c; try { c = cr2Table(fit, tr)[1]; } catch { return null; }
  if (!c) return null;
  return { ...c, p_model: fit.pval[1], k_trials: trialsOf(rows).length, k_outcomes: rows.length };
}
/** Sham and active SMCR in the same trials from one model (mods = ~ 0 + type, outcomes in trials, CR2 by trial): pooled each, the ratio with its Fieller CI, active minus sham. */
export function jointRatio(sham, active, { minTrials = 3 } = {}) {
  const st = [...sham.map(r => ({ ...r, type: 0 })), ...active.map(r => ({ ...r, type: 1 }))], k = trialsOf(st).length;
  if (k < minTrials) return { k_trials: k, ratio: null };
  const fit = fitMultilevel({ yi: st.map(r => r.yi), vi: st.map(r => r.vi), levels: [st.map(r => r.trial), st.map((_, i) => i)], X: st.map(r => (r.type ? [0, 1] : [1, 0])) });
  if (!fit) return { k_trials: k, ratio: null };
  const P = cr2Parts(fit, st.map(r => r.trial)), [bS, bA] = P.b, V = P.V;
  const df = Math.min(cr2Coef(P, [1, 0]).df, cr2Coef(P, [0, 1]).df), tq = qt975(df);
  const qa = bA ** 2 - tq ** 2 * V[1][1], qb = -2 * (bS * bA - tq ** 2 * V[0][1]), qc = bS ** 2 - tq ** 2 * V[0][0], disc = qb ** 2 - 4 * qa * qc;
  const fl = qa > 0 && disc > 0 ? [(-qb - Math.sqrt(disc)) / (2 * qa), (-qb + Math.sqrt(disc)) / (2 * qa)].sort((a, b) => a - b) : [null, null];
  const dif = cr2Coef(P, [-1, 1]);
  return { k_trials: k, k_pairs: sham.length, pooled_sham: bS, pooled_active: bA, ratio: bS / bA, fieller_lo: fl[0], fieller_hi: fl[1], df,
    active_minus_sham: dif.est, active_minus_sham_lo: dif.lo, active_minus_sham_hi: dif.hi, active_minus_sham_p: dif.p };
}
/** R's quantile type 7. */
export function quantile7(xs, p) { const a = [...xs].sort((x, y) => x - y), h = (a.length - 1) * p, lo = Math.floor(h); return a[lo] + (h - lo) * ((a[Math.ceil(h)] ?? a[lo]) - a[lo]); }
/** The responders' GLMM (logit) of arms { responders_k, responders_n }: { k_trials, k_arms, participants, est, ci_lo, ci_hi, pi_lo, pi_hi, tau2 } (percent). */
export function respondersPool(arms) {
  const base = { k_trials: trialsOf(arms).length, k_arms: arms.length, participants: arms.reduce((s, a) => s + a.responders_n, 0), events: arms.reduce((s, a) => s + a.responders_k, 0) };
  const g = arms.length >= 2 ? poolGlmm(arms.map(a => [a.responders_k, a.responders_n])) : null;
  return g ? { ...base, est: 100 * g.estimate, ci_lo: 100 * g.lo, ci_hi: 100 * g.hi, pi_lo: 100 * g.pi_lo, pi_hi: 100 * g.pi_hi, tau2: g.tau2 } : { ...base, est: null };
}

// ---- the plan --------------------------------------------------------------------------------------------------------------------
const WITHDRAWAL = 'randomized-withdrawal';
const sortC = a => [...a].sort((x, y) => (x < y ? -1 : x > y ? 1 : 0));   // R's sort in the C locale (WebR)
const firstPer = (rows, key) => { const seen = new Set(); return rows.filter(r => { const k = key(r); if (seen.has(k)) return false; seen.add(k); return true; }); };
const byTrialArmSlot = (a, b) => (a.trial < b.trial ? -1 : a.trial > b.trial ? 1 : a.arm < b.arm ? -1 : a.arm > b.arm ? 1 : a.outcome_slot < b.outcome_slot ? -1 : a.outcome_slot > b.outcome_slot ? 1 : 0);

/** The code of the sensitivity set the scale decisions add (the primary set with the arms of scales kept for sensitivity analyses). */
export const SCALES_SET = 'scales-sensitivity';
// a trial's value for display: the unweighted mean of its outcomes' yi (those of `x`, so of one level when `by` is a trial's field, as the
// plan's subgroups are), one per trial in order of first appearance
const trialMeans = x => uniq(x.map(r => r.trial)).map(t => { const g = x.filter(r => r.trial === t && Number.isFinite(r.yi)); return g.length ? g.reduce((a, r) => a + r.yi, 0) / g.length : null; }).filter(v => v != null);
// ---- the review's decisions about its scales (plan G3a; lib/scales.mjs) -------------------------------------------------------------
/**
 * The plan with the project's scale decisions beside it (s.synthesis.scales: { [code]: { use, to? } }): what changeSynthesis reads, here,
 * in the worker and in the verification lists. A project without decisions gets its plan as stored, so nothing it made goes stale.
 */
export const changePlan = s => {
  const plan0 = s?.synthesis?.change; if (!plan0) return null;
  // a subgroup by a coded field carries each study's level (W3: a class-only code counts under its class); without one the plan is as stored
  const codes = codedSubgroups(s, plan0), plan1 = codes ? { ...plan0, codes } : plan0;
  // a set by another standardizer or baseline (MEASURES) reads the instruments' ranges, so the worker, which has the rows and the plan only, reads them too
  const plan = (plan0.sensitivity || []).some(d => d?.measure || d?.rowsOf) ? { ...plan1, ranges: instrumentRanges(s) } : plan1;
  const scales = s.synthesis.scales;
  if (!scales || !Object.keys(scales).length) return plan;
  // a scale to convert brings its crosswalk and each arm's covariate mix (W3), so the worker, which has the rows and the plan only, converts too
  const conversions = conversionPlan(s, scales);
  return { ...plan, scales, ...(conversions ? { conversions } : {}) };
};
/**
 * The levels of the subgroups that name a coded field, a category column with a vocabulary, by its id or short id ({ by: 'indication_code',
 * level?: 'class' | 'term' }): each study's class, the top of its term's path, so a value coded at the class alone counts under the class (W3,
 * as the instrument map and the Data summary count it); with level 'term' each study's own term, a value coded at a class with terms under it
 * named "<class>, class only". A subgroup by a row's own attribute (indication_class) is left as it is. { [by]: { of: { paper_id: code },
 * labels: { code: label } } }, or null when no subgroup names a coded field.
 */
export function codedSubgroups(s, plan) {
  const t = (s?.templates || []).find(x => x.id === plan?.rows?.table) || (s?.templates || [])[0];
  if (!t || !(plan?.subgroups || []).length) return null;
  const out = {};
  for (const g of plan.subgroups) {
    const col = (t.columns || []).find(c => c.vocabulary && (c.id === g.by || c.id === `${t.id}.${g.by}`)), vocab = col && vocabFor(s, col);
    if (!vocab) continue;
    const of = {}, labels = {};
    // the column's own cells and its arms' cells, not an outcome entry's
    // in a fixed order, the study's own cell first, then its arms by number: the store's order is not (a project kept by level lists a
    // study's cells by bucket; Sham's arm_role read the other arm in 49 of 117 studies after the conversion, 5 Dec 2026)
    const armNo = r => (r.arm == null || r.arm === '' ? -1 : Number(String(r.arm).replace(/\D+/g, '')) || 0);
    for (const r of [...cellsOf(s, { column: col.id })].sort((a, b) => armNo(a) - armNo(b))) {
      const v = valueOf(s, r);
      if (r.outcome != null || v?.availability === 'not_found') continue;
      const pid = r.study, term = typeof v?.value === 'string' ? termOf(vocab, v.value) : null;
      if (!term || of[pid]) continue;   // a study's first coded cell (its own, else its first arm's)
      const top = termOf(vocab, pathOf(vocab, term.code)[0]) || term, level = g.level === 'term' ? term : top;
      of[pid] = level.code;
      labels[level.code] = g.level === 'term' && !isLeaf(vocab, term.code) ? `${term.label}, class only` : level.label;
    }
    out[subgroupKey(g)] = { of, labels };
  }
  return Object.keys(out).length ? out : null;
}
/** A subgroup's key in plan.codes and in the run's rows: its field, and ':term' for a coded field read by term. */
export const subgroupKey = g => (g?.level === 'term' ? `${g.by}:term` : g?.by);
/** A row's level in a subgroup: a coded field's from the plan (codedSubgroups), else the row's own attribute. */
const subgroupLevel = (plan, g) => { const c = plan?.codes?.[subgroupKey(g)]; return c ? r => c.of[r.paper_id] ?? 'NA' : g?.posthoc ? r => keptLevel(r[g.by]) : r => r[g.by]; };
// a post hoc subgroup kept from Explore (lib/change-explore.mjs levelOf) has Explore's levels: a yes/no field reads Yes and No, and a row with
// no value is in no level, so the run pools and tests what Explore pooled and tested
const keptLevel = v => (v == null || v === '' || v === 'NA' ? null : typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v));
/** What the review decided for a scale code: 'own' (pooled on its own, the default), 'convert', 'sensitivity' or 'exclude'. */
export const scaleUse = (scales, code) => (code && scales?.[code]?.use) || 'own';
/**
 * The rows as the scale decisions leave them. An excluded scale's arms leave every analysis, with the pairs and medians of their outcome;
 * a scale kept for sensitivity analyses keeps its arms, marked `scale_use: 'sensitivity'`, and loses its pairs and medians, so it enters
 * only the same-scale pools and the set that adds it back. Without such a decision the rows are returned as they are.
 */
export function withScaleDecisions(rows, scales) {
  if (!rows?.arms || !Object.values(scales || {}).some(d => d?.use === 'exclude' || d?.use === 'sensitivity')) return rows;
  const out = [], gone = new Set();
  for (const a of rows.arms) {
    const use = scaleUse(scales, a.instrument);
    if (use === 'exclude' || use === 'sensitivity') gone.add(`${a.trial}|${a.outcome_slot}`);
    if (use === 'exclude') continue;
    out.push(use === 'sensitivity' ? { ...a, scale_use: 'sensitivity' } : a);
  }
  const kept = x => !gone.has(`${x.trial}|${x.outcome_slot}`);
  return { ...rows, arms: out, pairs: (rows.pairs || []).filter(kept), medians: (rows.medians || []).filter(kept) };
}

/** The sets a plan pools: { all, sham, prim, sec, rw, sens }, every arm with its effects; `sens` holds the arms of scales kept for sensitivity analyses. */
export function changeSets(rows, { assumedR = 0.5 } = {}) {
  const all = withEffects(rows.arms, { assumedR }), shamAll = all.filter(a => a.arm_role === 'sham');
  const sham = shamAll.filter(a => !a.overlap_secondary && a.scale_use !== 'sensitivity');
  return { all, shamAll, sham, secondaryTrials: uniq(all.filter(a => a.overlap_secondary).map(a => a.trial)),
    sec: shamAll.filter(a => a.overlap_secondary && a.scale_use !== 'sensitivity' && a.yi != null && a.design !== WITHDRAWAL), prim: sham.filter(a => a.yi != null && a.design !== WITHDRAWAL),
    rw: sham.filter(a => a.yi != null && a.design === WITHDRAWAL),
    sens: shamAll.filter(a => !a.overlap_secondary && a.scale_use === 'sensitivity' && a.yi != null && a.design !== WITHDRAWAL) };
}
// ---- sets by another standardizer or baseline (the Sham review's R1, R2 and S13; 10 and 13 Nov 2026) -------------------------------
/** Each instrument's range as the registry (lib/instruments.mjs) gives it: { code: { min, max } }. */
export const instrumentRanges = s => Object.fromEntries(registry(s).map(x => [x.code, { min: x.min, max: x.max }]));
/**
 * The reference SD of each instrument: sqrt(Σ (n − 1) SD² / Σ (n − 1)) over the baseline SDs of every sham and active group on a rating
 * scale (an instrument with both ends of its range recorded), secondary reports of an overlap group left out, a group of one trial, outcome,
 * SD and n counted once (a crossover's one set of participants); kept when two or more trials give one. Map code → { code, sd, trials,
 * groups, participants, min, max } (min and max the smallest and largest baseline SD pooled).
 */
export function referenceSds(all, ranges, { anyInstrument = false } = {}) {
  const groups = new Map();
  for (const r of all) {
    const g = r.instrument ? (anyInstrument ? { min: 0, max: 0 } : ranges?.[r.instrument]) : null;
    if (!g || g.min == null || g.max == null || r.overlap_secondary || (r.arm_role !== 'sham' && r.arm_role !== 'active')) continue;
    const n = Number(r.baseline_n ?? r.n), sd = Number(r.baseline_sd);
    if (!(sd > 0) || !(n > 1)) continue;
    if (!groups.has(r.instrument)) groups.set(r.instrument, new Map());
    groups.get(r.instrument).set(`${r.trial}|${r.outcome_slot}|${sd}|${n}`, { trial: r.trial, sd, n });
  }
  const out = new Map();
  for (const [code, g] of groups) {
    const xs = [...g.values()], trials = new Set(xs.map(x => x.trial)).size; if (trials < 2) continue;
    const num = xs.reduce((a, x) => a + (x.n - 1) * x.sd ** 2, 0), den = xs.reduce((a, x) => a + (x.n - 1), 0);
    out.set(code, { code, sd: Math.sqrt(num / den), trials, groups: xs.length, participants: xs.reduce((a, x) => a + x.n, 0), min: Math.min(...xs.map(x => x.sd)), max: Math.max(...xs.map(x => x.sd)) });
  }
  return out;
}
const refMemo = new WeakMap();
const refOf = (sets, ranges) => { let e = refMemo.get(sets); if (!e || e.ranges !== ranges) refMemo.set(sets, (e = { ranges, map: referenceSds(sets.all, ranges) })); return e.map; };
/** Where a measure's scale has a zero: the registry's range, a range printed in the outcome's name, or a count. */
const zeroOf = (r, ranges) => (ranges?.[r.instrument]?.min === 0 ? 'instrument registry' : /(^|[^\d.])0\s*(–|-|to)\s*\d/.test(String(r.outcome)) ? 'range printed in the outcome name' : r.is_seizure_count ? 'count' : null);
const tally = (o, k) => { o[k] = (o[k] || 0) + 1; };
/**
 * The measures a sensitivity set can name (`measure`), each a function of the set's rows: { rows, y, v, unit, left: { why: count } }.
 *  reference-sd       (R1) improvement in points over the instrument's reference SD (referenceSds); variance 2(1 − r)/n, no small-sample correction.
 *  log-ratio          (R2) ln(baseline mean / end mean) for lower-is-better outcomes on a measure with a zero, both means above 0 and the
 *                     baseline mean at least one baseline SD above 0; the delta-method variance of two correlated means.
 *  pre-randomization  (S13) the SMCR of each outcome whose sham group has a pre-randomization baseline (lib/change-rows.mjs prerandBaseline)
 *                     from that baseline; n the row's end n, else the line's, else the row's; the line's change unless its sign is opposite to
 *                     end − that baseline, else end − that baseline; r from the three SDs of that baseline when −1 < r < 1, else the plan's.
 *                     Every other outcome as it is; one whose second baseline gives no effect leaves the set.
 * `rowsOf: <measure>` instead pools the plan's own SMCR on the rows that measure keeps (R1reg: the standardizer apart from the set).
 */
export const MEASURES = {
  'reference-sd': (base, sets, plan) => {
    const ref = refOf(sets, plan.ranges), left = {}, rows = [];
    for (const r of base) {
      const x = ref.get(r.instrument);
      if (!x) { tally(left, r.instrument && plan.ranges?.[r.instrument]?.max != null ? 'reference SD from fewer than two trials' : 'not a rating scale with a recorded range'); continue; }
      if (r.change_used == null || !(r.n > 0)) { tally(left, 'no change or n'); continue; }
      rows.push({ ...r, ref_sd: x.sd, yi_ref: (r.dir * r.change_used) / x.sd, vi_ref: (2 * (1 - r.r_prim)) / r.n });
    }
    return { rows, y: 'yi_ref', v: 'vi_ref', unit: 'reference SDs', left };
  },
  'log-ratio': (base, sets, plan) => {
    const left = {}, rows = [];
    for (const r of base) {
      const mb = Number(r.baseline_mean), me = r.end_mean != null ? Number(r.end_mean) : mb + Number(r.change_used), sb = Number(r.baseline_sd), se = r.end_sd != null ? Number(r.end_sd) : sb;
      const out = r.dir !== -1 ? 'higher is better' : !zeroOf(r, plan.ranges) ? 'no recorded zero' : !(mb > 0 && me > 0) ? 'a mean at or below 0' : mb < sb ? 'baseline mean less than one SD above 0' : null;
      if (out) { tally(left, out); continue; }
      const v = sb ** 2 / (r.n * mb ** 2) + se ** 2 / (r.n * me ** 2) - (2 * r.r_prim * sb * se) / (r.n * mb * me);
      if (!(v > 0)) { tally(left, 'variance not above 0'); continue; }
      rows.push({ ...r, yi_lr: Math.log(mb / me), vi_lr: v });
    }
    return { rows, y: 'yi_lr', v: 'vi_lr', unit: 'log ratio of baseline to end mean', left };
  },
  'pre-randomization': (base, sets, plan) => {
    const left = {}, rows = [], assumedR = plan.assumedR ?? 0.5;
    let changed = 0;
    for (const r of base) {
      if (r.prerand_mean == null) { rows.push(r); continue; }
      const n = r.end_n != null ? Number(r.end_n) : r.prerand_n != null ? r.prerand_n : r.n;
      const em = r.end_mean != null ? Number(r.end_mean) : null, d = em != null ? em - r.prerand_mean : null;
      const opposite = r.prerand_change != null && d != null && Math.abs(d) > 0.05 && Math.sign(r.prerand_change) !== Math.sign(d);
      const change = r.prerand_change != null && !opposite ? r.prerand_change : d != null ? Math.round(d * 1e6) / 1e6 : null;
      const why = !(r.prerand_sd > 0) ? 'pre-randomization SD of zero' : !(n > 2) ? 'group of two or fewer' : change == null ? 'no end mean and no change from the second baseline' : r.dir == null ? 'direction not recorded' : null;
      if (why) { tally(left, why); continue; }
      let rt = null; const esd = Number(r.end_sd), csd = r.prerand_change_sd;
      if (esd > 0 && csd > 0) { const x = (r.prerand_sd ** 2 + esd ** 2 - csd ** 2) / (2 * r.prerand_sd * esd); if (x > -1 && x < 1) rt = Math.round(x * 1e4) / 1e4; }
      const [e] = withEffects([{ ...r, baseline_mean: r.prerand_mean, baseline_sd: r.prerand_sd, change_used: change, r_trial: rt, n, smcr_ok: true }], { assumedR });
      if (e.yi == null || !(e.vi > 0)) { tally(left, 'no effect computable'); continue; }
      // ix null: a pool of these rows is not the stored fit of the same rows' registered effects
      // the change's source in the words of the primary rows' change_source (lib/change-rows.mjs): the change the report prints from the
      // second baseline, else the end mean minus that baseline
      rows.push({ ...e, ix: null, prerand_used: true, prerand_change_source: r.prerand_change != null && !opposite ? 'printed change' : 'end minus pre-randomization baseline' }); changed++;
    }
    return { rows, y: 'yi', v: 'vi', unit: '', left, changed };
  },
};
/**
 * The sets of every extracted outcome of each trial, for a sensitivity set with `add: 'all-entries'` (the sham review's post hoc sets of
 * 24 Nov 2026): the plan's rows read again with `allEntries` on, so the outcome entries beyond its slots (rows.allEntries false keeps the
 * analysis on o1 to o3) are pooled too, with the plan's row exclusions and scale decisions. Made on the first set that asks, once; a plan
 * that asks for none reads nothing more. `allEntries: true` on what it answers. `given`: those rows read already (lib/change-records.mjs
 * changeInputs reads them with the plan's rows, so they are in the inputs' key and the worker, which has no project, is handed them).
 */
/**
 * The identities an included study goes by: its label, extraction's study name, and any NCT registration.
 * Ambiguous names still identify an included trial for the standings rule, but cannot open any one record.
 */
export function includedStudyIdsByName(s, plan) {
  const cfg = changeRowsConfig(plan?.rows || {}), t = (s?.templates || []).find(x => x.id === cfg.table) || (s?.templates || [])[0], ids = new Map();
  const v = (id, f) => (t ? String(valueOf(s, { study: id, column: `${t.id}.${f}` })?.reported ?? '').trim() : '');
  for (const p of s?.papers || []) {
    if (p.reportOf || s.fulltext?.[p.id]?.decision !== 'include') continue;
    for (const x of [p.label, v(p.id, cfg.fields.study), ...(`${p.id} ${p.label} ${v(p.id, cfg.fields.registration)}`.match(/NCT\d{8}/g) || [])]) {
      if (!x) continue;
      const name = String(x), before = ids.get(name);
      ids.set(name, before === undefined || before === p.id ? p.id : null);
    }
  }
  return ids;
}

/** The worker's inputs carry the names used by the standings rule. */
export const includedStudyNames = (s, plan) => new Set(includedStudyIdsByName(s, plan).keys());
export const wantsAllEntries = plan => (plan?.sensitivity || []).some(d => d?.add === 'all-entries');
/** The rows configuration a plan reads: plan.rows, with the cells for recovering SDs when a sensitivity set is maximal-data. */
export const rowsConfigOf = plan => ((plan?.sensitivity || []).some(d => d?.add === 'maximal-data') ? { ...(plan.rows || {}), recoveryCells: true } : plan?.rows || {});
export function allEntrySets(s, plan, given = null) {
  let made = null;
  return () => {
    if (made) return made;
    given ||= changeRows(s, { ...rowsConfigOf(plan), allEntries: true });
    return (made = { ...changeSets(withScaleDecisions(rowsForChangePlan(given, plan), plan.scales), { assumedR: plan.assumedR ?? 0.5 }), allEntries: true });
  };
}
/** The rows of one sensitivity set: { rows, y, v, unit?, left?, changed? } (`plan` gives the ranges and the assumed r a measure reads). */
export function sensitivityRows(def, sets, rows, plan = {}) {
  if (def.measure || def.rowsOf) {
    const fn = MEASURES[def.measure || def.rowsOf];
    if (!fn) throw new Error(`Unknown measure "${def.measure || def.rowsOf}" in sensitivity set ${def.code}: ${Object.keys(MEASURES).join(', ')}`);
    let base = sets.prim.filter(r => matchRow(r, def.where));
    if (def.excludeTrialsWhere) { const drop = new Set(sets.sham.filter(r => matchRow(r, def.excludeTrialsWhere)).map(r => r.trial)); base = base.filter(r => !drop.has(r.trial)); }
    // without the ranges every row would leave a reference-SD or log-ratio set as if no scale had a range: the plan comes from changePlan
    if ((def.measure || def.rowsOf) !== 'pre-randomization' && !plan.ranges) throw new Error(`Sensitivity set ${def.code} needs the instruments' ranges: make the plan with changePlan`);
    const m = fn(base, sets, plan);
    return def.measure ? m : { rows: m.rows, y: 'yi', v: 'vi', unit: '', left: m.left };
  }
  const eff = def.effect || '', y = `yi${eff}`, v = `vi${eff}`;
  let base = sets.prim;
  // every extracted outcome of each trial, the slots beyond the plan's included (`sets` is then allEntrySets'): read without the memo's
  // row positions, which number the plan's own rows
  if (def.add === 'all-entries') base = sets.allEntries ? sets.prim.map(r => ({ ...r, ix: null })) : [];
  if (def.add === 'secondary') base = [...sets.prim, ...sets.sec];
  if (def.add === 'end-sd') base = sets.sham.filter(a => a.yi_fb != null && a.design !== WITHDRAWAL);
  let recovered = null;
  if (def.add === 'maximal-data') ({ rows: base, recovered } = maximalDataRows(def, sets, rows, plan));
  if (def.add === 'medians') {
    const inPrim = new Set(sets.prim.map(a => a.trial));
    const med = (rows.medians || []).filter(m => !inPrim.has(m.trial)).map(m => ({ ...m, ...(smcr(m.c_mean, m.b_sd, m.n, 0.5, m.dir) || {}) })).filter(m => m.yi != null);
    base = [...sets.prim, ...med];
  }
  let out = base.filter(r => matchRow(r, def.where));
  if (def.excludeTrialsWhere) { const drop = new Set(sets.sham.filter(r => matchRow(r, def.excludeTrialsWhere)).map(r => r.trial)); out = out.filter(r => !drop.has(r.trial)); }
  return { rows: out, y: eff === '_fb' ? 'yi_fb' : y, v: eff === '_fb' ? 'vi_fb' : v, ...(recovered ? { recovered } : {}) };
}
/**
 * The maximal-data set (R12; Sham power option 1, 27 Nov 2026): the primary rows, and every sham outcome without an SMCR whose missing baseline
 * SD or mean change lib/sd-recovery.mjs recovers (its own CI; its change SD, SE, CI, t or p at the assumed r; its end SD; the pooled baseline
 * SD of its instrument over the included trials' sham and active groups; a median with quartiles and/or range converted, `def.method`
 * 'luo-shi' by default or 'wan'). Only trials outside the primary set are added unless `def.allOutcomes`; `def.order` reorders the mean
 * rules. { rows, recovered: { added, trials, byRule, notRecovered: [{ trial, arm, outcome_slot, reason }] } }; each added row carries
 * sd_rule, sd_basis and sd_derivation.
 */
export function maximalDataRows(def, sets, rows, plan = {}) {
  const r = plan.assumedR ?? 0.5, cells = rows.recoveryCells || {}, inPrim = new Set(sets.prim.map(a => a.trial));
  const pooled = referenceSds(sets.all, null, { anyInstrument: true });
  const cand = sets.sham.filter(a => !a.smcr_ok && a.design !== WITHDRAWAL && a.dir != null && (def.allOutcomes || !inPrim.has(a.trial)));
  const added = [], notRecovered = [];
  for (const a of cand) {
    const rec = recoverArm({ ...a, cells: cells[changeArmKey(a.paper_id, a.outcome_slot, a.arm)] || {} }, { r, pooled, method: def.method || 'luo-shi', ...(def.order ? { order: def.order } : {}) });
    const e = rec.reason ? null : smcr(rec.change, rec.b_sd, rec.n, r, a.dir);
    if (!e) { notRecovered.push({ trial: a.trial, arm: a.arm, outcome_slot: a.outcome_slot, reason: rec.reason || 'SMCR not computable' }); continue; }
    added.push({ ...a, ix: null, yi: e.yi, vi: e.vi, r_prim: r, r_source: `imputed ${r}`, change_recovered: rec.change, baseline_sd_recovered: rec.b_sd, sd_rule: rec.rule, sd_basis: rec.basis, sd_derivation: rec.derivation });
  }
  const byRule = {}; for (const x of added) byRule[x.sd_rule] = (byRule[x.sd_rule] || 0) + 1;
  const trials = new Set(added.map(x => x.trial));
  return { rows: [...sets.prim, ...added], recovered: { added: added.length, trials: trials.size, newTrials: [...trials].filter(t => !inPrim.has(t)).length, byRule, notRecovered } };
}

/**
 * The same-instrument sensitivity analysis (plan G3a): the primary rows grouped by their instrument code (lib/change-rows.mjs carries
 * `instrument` on a row whose outcome column is coded), one pool per instrument that at least `minTrials` trials share. Rows with no
 * code are left out; with none coded the list is empty and nothing is fitted. `pool(rows)` is the caller's fit.
 */
export function sameInstrumentPools(prim, pool, { minTrials = 3 } = {}) {
  const by = new Map();
  // the rows a pool fits (robustPool's filter): a trial counts only with a finite effect
  for (const r of prim) if (r.instrument && r.yi != null && Number.isFinite(r.yi) && r.vi > 0) { if (!by.has(r.instrument)) by.set(r.instrument, []); by.get(r.instrument).push(r); }
  return [...by.entries()].map(([instrument, rows]) => ({ instrument, rows, trials: new Set(rows.map(r => r.trial)).size }))
    .filter(x => x.trials >= minTrials).sort((a, b) => b.trials - a.trials || (a.instrument < b.instrument ? -1 : 1))
    .map(x => ({ instrument: x.instrument, trials: x.trials, rows: x.rows.length, pool: pool(x.rows) }));
}

/**
 * The certainty rule for a single-group estimate (GRADE; the rule of the Sham protocol's decision 11.3 as the paper's certainty table
 * applies it, Manuscript/Submission/build/16-second-review-datasets.mjs; its df clause is the engine's since 22 Nov 2026, work queue row
 * 67): risk of bias serious when more than half the participants are in trials at high risk; inconsistency when the prediction interval
 * runs below -0.20 and above 0.20; imprecision when the CI holds both 0 and 0.20 (or -0.20 and 0), or rests on fewer than GRADE_MIN_DF CR2 df;
 * small-study effects when the multilevel Egger p is below 0.10 (assessed from 10 trials); indirectness not serious (the rule has no
 * threshold). One level down for each serious domain from High.
 */
export const GRADE_MIN_DF = 4;
export function gradeRule(p, { shareHigh, eggerP = null } = {}) {
  const dRob = shareHigh > 0.5, dInc = p.pi_lo < -0.2 && p.pi_hi > 0.2, dPub = eggerP != null && eggerP < 0.10;
  const dImp = (p.ci_lo <= 0 && p.ci_hi >= 0.2) || (p.ci_lo <= -0.2 && p.ci_hi >= 0) || !(p.df >= GRADE_MIN_DF);
  const down = [dRob, dInc, dImp, dPub].filter(Boolean).length, w = b => (b ? 'serious' : 'not serious');
  return { risk_of_bias: w(dRob), inconsistency: w(dInc), imprecision: w(dImp), indirectness: 'not serious',
    small_study: eggerP == null ? 'not assessed (fewer than 10 trials)' : w(dPub), downgrades: down, certainty: ['High', 'Moderate', 'Low', 'Very low'][Math.min(down, 3)] };
}

/**
 * The rows each pool of the plan reads, without fitting anything: { pa (sham/active pairs with both effects), act, matched, sm, am, stacked
 * (the joint model's sham and active rows), rr (raw ratios), smdRows (between-arm SMD), rs (responders, one outcome per sham arm), rsp, rsw
 * (randomized withdrawal) }. changeSynthesis pools these; the verification lists (lib/verification-lists.mjs) read them for the values
 * that enter a synthesis.
 */
export function changeDatasets(rows, plan = {}, sets = changeSets(rows, { assumedR: plan.assumedR ?? 0.5 })) {
  const { all, sham } = sets;
  // active arms and the ratio (the pairs of trials that are not overlap-group secondaries and not randomized withdrawal)
  const key = (t, sl, a) => `${t}|${sl}|${a}`, effOf = new Map(all.map(a => [key(a.trial, a.outcome_slot, a.arm), a]));
  const secT = new Set(sets.secondaryTrials);
  const pa = rows.pairs.filter(p => !secT.has(p.trial) && p.design !== WITHDRAWAL && p.active_change != null && p.active_bsd != null && p.dir != null && p.active_n > 2).map(p => {
    const sh = effOf.get(key(p.trial, p.outcome_slot, p.sham_arm)), e = smcr(p.active_change, p.active_bsd, p.active_n, p.active_r_trial ?? (plan.assumedR ?? 0.5), p.dir);
    return { ...p, sham_yi: sh?.yi ?? null, sham_vi: sh?.vi ?? null, act_yi: e?.yi ?? null, act_vi: e?.vi ?? null };
  });
  const act = pa.map(p => ({ trial: p.trial, paper_id: p.paper_id, arm: p.active_arms, n: p.active_n, indication_class: p.indication_class, yi: p.act_yi, vi: p.act_vi, outcome_slot: p.outcome_slot }));
  const matched = pa.filter(p => p.sham_yi != null);
  const sm = matched.map(p => ({ trial: p.trial, arm: p.sham_arm, n: p.sham_n, indication_class: p.indication_class, yi: p.sham_yi, vi: p.sham_vi }));
  const am = matched.map(p => ({ trial: p.trial, arm: p.active_arms, n: p.active_n, indication_class: p.indication_class, yi: p.act_yi, vi: p.act_vi }));
  const rr = firstPer(matched.filter(p => p.sham_change != null && p.active_change != null).map(p => ({ trial: p.trial, outcome_slot: p.outcome_slot, imp_s: p.dir * p.sham_change, imp_a: p.dir * p.active_change }))
    .filter(r => r.imp_a > 0).sort((a, b) => (a.trial < b.trial ? -1 : a.trial > b.trial ? 1 : a.outcome_slot < b.outcome_slot ? -1 : 1)), r => r.trial).map(r => ({ ...r, ratio: r.imp_s / r.imp_a }));
  const stacked = [...sm.map(r => ({ ...r, type: 'sham' })), ...am.map(r => ({ ...r, type: 'active' }))];
  // between-arm SMD at the end of the blinded phase, parallel and delayed-activation designs (positive favours active)
  const ps = rows.pairs.filter(p => !secT.has(p.trial) && p.design === 'parallel' && [p.sham_end_mean, p.sham_end_sd, p.active_end_mean, p.active_end_sd, p.dir].every(x => x != null) && p.sham_n > 1 && p.active_end_n > 1);
  const smdRows = ps.map(p => { const e = escalcRow('SMD', [p.active_end_mean, p.active_end_sd, p.active_end_n, p.sham_end_mean, p.sham_end_sd, p.sham_n]);
    return { trial: p.trial, outcome_slot: p.outcome_slot, arm: p.sham_arm, n: p.sham_n + p.active_end_n, indication_class: p.indication_class, yi: e.yi * p.dir, vi: e.vi }; });
  // responders: one outcome per sham arm (the first slot with k/n), randomized withdrawal apart
  const rs = firstPer(sham.filter(a => a.responders_k != null && a.responders_n > 0).sort(byTrialArmSlot), r => `${r.trial}|${r.arm}`);
  const rsp = rs.filter(a => a.design !== WITHDRAWAL), rsw = rs.filter(a => a.design === WITHDRAWAL);
  return { pa, act, matched, sm, am, rr, stacked, smdRows, rs, rsp, rsw };
}

/** The review's whole synthesis from its rows and plan (s.synthesis.change): every pooled estimate, ready for records, tables and the report. */
export function changeSynthesis(s, plan = changePlan(s) || {}, { rows: given = changeRows(s, rowsConfigOf(plan)), allRows = null, studyNames = null, loo = false, onPool = null } = {}) {
  const eligible = rowsForChangePlan(given, plan), rows = withScaleDecisions(eligible, plan.scales);
  const minTrials = plan.minTrials ?? 3, by = plan.by || 'indication_class', sets = changeSets(rows, { assumedR: plan.assumedR ?? 0.5 });
  const allSets = allEntrySets(s, plan, allRows), setsFor = def => (def?.add === 'all-entries' ? allSets() : sets);
  const { prim, rw, sham, all } = sets, memo = new Map(), ds = changeDatasets(rows, plan, sets);
  // one fit per set of rows and options: the benchmark, GRADE and the subgroups ask for the same pools
  const pool = (x, o = {}) => {
    const k = x.every(r => r.ix != null) ? `${o.y || 'yi'}|${o.v || 'vi'}|${o.struct || 'trial'}|${o.keepFit ? 1 : 0}|${o.che ?? ''}|${x.map(r => r.ix).join(',')}` : null;
    if (k && memo.has(k)) return memo.get(k);
    // each pool keeps the rows it read (lib/run-reads.mjs): the run's record names them per output
    const r = withReads(robustPool(x, { minTrials, ...o }), x); if (k) memo.set(k, r);
    // `onPool`: every model fitted, with its rows and options (lib/change-r-package.mjs writes them for R)
    onPool?.({ rows: x, o: { minTrials, ...o }, result: r });
    return r;
  };
  const respPool = x => { const k = `resp|${x.map(r => r.ix).join(',')}`; if (!memo.has(k)) memo.set(k, withReads(respondersPool(x), x)); return memo.get(k); };
  // the primary pool, its protocol structure (a class level) and the test between them
  // a plan whose patterns pool nothing has no model to fit (its pools then say so: fewer than minTrials)
  const fT = prim.length && fitMultilevel({ yi: prim.map(r => r.yi), vi: prim.map(r => r.vi), levels: [prim.map(r => r.trial), prim.map((_, i) => i)] });
  const fC = prim.length && fitMultilevel({ yi: prim.map(r => r.yi), vi: prim.map(r => r.vi), levels: [prim.map(r => r[by]), prim.map(r => r.trial), prim.map((_, i) => i)] });
  const perClass = new Map(); for (const r of prim) { const m = perClass.get(r[by]) || new Set(); m.add(r.trial); perClass.set(r[by], m); }
  const structure = fT && fC ? { classes: perClass.size, classes_with_2plus_trials: [...perClass.values()].filter(x => x.size >= 2).length, sigma2_class: fC.sigma2[0], ...lrt(fC, fT) } : null;
  // r_trial: the outcomes whose pre-post correlation the trial gives (Sham #20, "47 of 130"), on every SMCR pool's row
  const rTrial = x => x.filter(r => r.r_trial != null).length;
  const primary = lazy({ r_trial: rTrial(prim), trial: pool(prim, { keepFit: true }), aggregated: prim.length ? withReads(aggregatedPool(prim), prim) : null, structure }, 'class', () => pool(prim, { struct: 'class' }));
  const levels = sortC(uniq(prim.map(r => r[by])));
  const byLevel = levels.map(level => { const x = prim.filter(r => r[by] === level); return { level, pool: pool(x), r_trial: rTrial(x) }; });
  const sensitivity = (plan.sensitivity || []).map(def => {
    const { rows: x, y, v, unit, left, changed, recovered } = sensitivityRows(def, setsFor(def), rows, plan);
    // a set by another measure states its unit and what it left out (MEASURES)
    const extra = def.measure || def.rowsOf ? { measure: def.measure || null, rowsOf: def.rowsOf || null, unit: unit || '', left: left || {}, ...(changed != null ? { changed } : {}) } : {};
    // `levels`: the set also pooled within each level of `by` (R1 by indication class), as the primary analysis is (byLevel)
    // each level also counts the outcomes (and their trials) a measure changed, as the set's note counts them for all (Sham #23)
    const changedOf = xs => (changed != null ? { changed: xs.filter(r => r.prerand_used).length, changed_trials: new Set(xs.filter(r => r.prerand_used).map(r => r.trial)).size } : {});
    // `che`: the set fitted with the CHE working model at that within-trial ρ (R4; Sham power option 2, 27 Nov 2026)
    const o = { y, v, ...(def.che != null ? { che: def.che } : {}) };
    const lv = def.levels ? { levels: sortC(uniq(x.map(r => r[by]))).map(level => { const xl = x.filter(r => r[by] === level); return { level, pool: pool(xl, o), r_trial: rTrial(xl), ...changedOf(xl) }; }) } : {};
    // the reference: the primary pool of the same level when the set keeps one level of `by` only (S1-MOV: Movement disorder; a plain value
    // as matchRow reads it), none (false) when the primary has no such level, else the pool of all (null)
    const w = def.where?.[by] == null ? [] : [def.where[by]].flat(), ref = w.length === 1 ? (levels.find(l => String(l) === String(w[0])) ?? false) : null;
    return lazy({ code: def.code, title: def.title, trial: pool(x, o), rows: x.length, r_trial: rTrial(x), ref, ...extra, ...(changed != null ? { changed_trials: changedOf(x).changed_trials } : {}), ...(def.che != null ? { che: def.che } : {}), ...(recovered ? { recovered } : {}), ...lv,
      // `bayes`: the set's Bayesian partial-pooling pool beside its REML one (R15)
      ...(def.bayes ? { bayes: withReads(bayesPoolOf(x, { by, bayes: def.bayes, che: def.che ?? null, minTrials, y, v }), x) } : {}) }, 'class', () => pool(x, { ...o, struct: 'class' }));
  });
  // the scales the review keeps for sensitivity analyses (lib/scales.mjs): the primary set with their arms added back
  if (sets.sens.length) { const x = [...prim, ...sets.sens]; sensitivity.push(lazy({ code: SCALES_SET, title: 'With the scales kept for sensitivity analyses', trial: pool(x), rows: x.length }, 'class', () => pool(x, { struct: 'class' }))); }
  // each level with its printed label (levelLabel), in the order of the labels
  const subgroupsOf = () => (plan.subgroups || []).map(g => { const at = subgroupLevel(plan, g), own = plan.codes?.[subgroupKey(g)]?.labels;
    return { by: g.by, key: subgroupKey(g), title: g.title, levels: uniq(prim.map(at)).filter(l => !g.posthoc || l != null).map(level => ({ level, label: own?.[level] ?? levelLabel(plan, level) }))
      .sort((a, b) => (a.label < b.label ? -1 : a.label > b.label ? 1 : 0)).map(({ level, label }) => ({ level, label, pool: pool(prim.filter(r => at(r) === level)) })) }; });
  const egger = prim.length ? [
    { test: 'Multilevel Egger, SE without the effect-size term: sqrt(2(1 - r)/n)', ...slopeTest(prim, r => r.sei_mod) },
    { test: 'Multilevel Egger, SE = sqrt(vi)', ...slopeTest(prim, r => Math.sqrt(r.vi)) }].map(e => withReads(e, prim)) : [];
  const { pa, act, matched, sm, am, rr } = ds;
  const ratio = withReads({ ...jointRatio(sm, am, { minTrials }), participants_sham: participants(sm), participants_active: participants(am), raw_trials: rr.length,
    raw_median: rr.length ? quantile7(rr.map(r => r.ratio), 0.5) : null, raw_q1: rr.length ? quantile7(rr.map(r => r.ratio), 0.25) : null, raw_q3: rr.length ? quantile7(rr.map(r => r.ratio), 0.75) : null }, pairReads(matched));
  const { stacked } = ds;
  const active = lazy({ trial: pool(act, { keepFit: true }), shamBoth: pool(sm), activeBoth: pool(am), ratio, rows: act, pairs: pa, stacked }, 'class', () => pool(act, { struct: 'class' }));
  const { smdRows } = ds;
  const smd = lazy({ trial: pool(smdRows, { keepFit: true }), rows: smdRows }, 'class', () => pool(smdRows, { struct: 'class' }));
  // the between-arm SMD reads every arm of its outcome at the end of the blinded phase, not only the sham arm its row names
  withReads(smd.trial, smdRows.map(r => ({ trial: r.trial, outcome_slot: r.outcome_slot })));
  const { rsp, rsw } = ds;
  const respClasses = sortC(uniq(rsp.map(r => r[by])));
  // the responder sensitivity sets (a GLMM each, most of the responders' cost) are fitted when read: the Syntheses list does not show them
  const respondersOf = () => lazy({ pool: respPool(rsp), rows: rsp, withdrawalArms: rsw,
    byLevel: respClasses.map(level => { const x = rsp.filter(r => r[by] === level); return { level, pool: trialsOf(x).length >= minTrials ? respPool(x) : withReads({ ...respondersPool([]), k_trials: trialsOf(x).length, k_arms: x.length, participants: x.reduce((s, a) => s + a.responders_n, 0), events: x.reduce((s, a) => s + a.responders_k, 0), est: null }, x) }; }) },
    'sensitivity', () => (plan.responderSensitivity || []).map(d => ({ code: d.code, title: d.title, pool: respPool(rsp.filter(r => matchRow(r, d.where))) })));
  // the benchmark by class and GRADE for the single-group estimate
  const extracted = eligible === given ? all : withScaleDecisions(given, plan.scales).arms;
  const classesAll = sortC(uniq(extracted.map(r => r[by])));
  const benchmarkOf = () => ['All', ...classesAll].map(g => {
    const x = g === 'All' ? prim : prim.filter(r => r[by] === g), p = pool(x, g === 'All' ? { keepFit: true } : {});
    const r = g === 'All' ? rsp : rsp.filter(a => a[by] === g), rp = trialsOf(r).length >= minTrials ? respPool(r) : null;
    const ra = g === 'All' ? ratio : jointRatio(sm.filter(a => a[by] === g), am.filter(a => a[by] === g), { minTrials });
    return withReads({ level: g, trials_extracted: trialsOf(g === 'All' ? extracted : extracted.filter(a => a[by] === g)).length, smcr: p,
      resp_trials: trialsOf(r).length, resp_participants: r.reduce((s, a) => s + a.responders_n, 0), resp_events: r.reduce((s, a) => s + a.responders_k, 0), resp: rp,
      ratio_trials: ra.k_trials, ratio: ra.ratio ?? null, ratio_lo: ra.fieller_lo ?? null, ratio_hi: ra.fieller_hi ?? null },
    [...x, ...r, ...pairReads(g === 'All' ? matched : matched.filter(p => p[by] === g))]);
  });
  const robOf = new Map(all.map(a => [a.trial, a.rob_overall]));
  // the review's criterion of indirectness, when the plan names the field that records each trial's diagnosis (certainty.diagnosis: { field,
  // names }; batch 10, Sham #18): the trials of a level by diagnosis (a trial's first row decides; `names` words a recorded value as running text
  // does, "depression", and a name opening a sentence or a list of its own gets a capital), largest first and then by name; the largest with its
  // trials and participants; the other diagnoses whose own pool can be shown (minTrials trials or more, an estimate, GRADE_MIN_DF df or more);
  // and the list as a report prints it (a diagnosis of one trial counted, not named, when there are more than four)
  const dxSet = plan.certainty?.diagnosis, dxField = dxSet && typeof dxSet.field === 'string' && dxSet.field ? dxSet.field : null;
  const diagnosesOf = x => {
    const names = dxSet.names && typeof dxSet.names === 'object' && !Array.isArray(dxSet.names) ? dxSet.names : {}, cap = t => t.charAt(0).toUpperCase() + t.slice(1);
    const nameOf = v => (v == null || v === '' ? 'not recorded' : typeof names[v] === 'string' ? names[v] : String(v)), first = new Map();
    for (const r of x) if (!first.has(r.trial)) first.set(r.trial, nameOf(r[dxField]));
    const count = new Map(); for (const d of first.values()) count.set(d, (count.get(d) || 0) + 1);
    const tally = [...count].sort((a, b) => b[1] - a[1] || (cap(a[0]) < cap(b[0]) ? -1 : cap(a[0]) > cap(b[0]) ? 1 : 0)), rowsOf = d => x.filter(r => first.get(r.trial) === d);
    if (!tally.length) return null;
    const top = rowsOf(tally[0][0]), ones = tally.filter(([, k]) => k === 1).length;
    const shown = tally.slice(1).filter(([d, k]) => { if (k < minTrials) return false; const q = pool(rowsOf(d)); return q.est != null && q.df >= GRADE_MIN_DF; }).map(([d]) => cap(d));
    return { top: cap(tally[0][0]), top_trials: trialsOf(top).length, top_participants: participants(top), shown,
      list: tally.filter(([, k]) => k > 1 || tally.length <= 4).map(([d, k]) => `${d} ${k}`).join(', ') + (tally.length > 4 && ones ? `, and ${ones} with one trial each` : '') };
  };
  const gradeOf = () => ['All', ...classesAll].map(g => {
    const x = g === 'All' ? prim : prim.filter(r => r[by] === g);
    if (trialsOf(x).length < minTrials) return null;
    const p = pool(x, g === 'All' ? { keepFit: true } : {}), m = new Map();
    for (const r of x) { const k = `${r.trial}\u0001${r.arm}`; m.set(k, { n: Math.max(m.get(k)?.n ?? -Infinity, r.n), trial: r.trial }); }
    const tot = [...m.values()].reduce((s, a) => s + a.n, 0), high = [...m.values()].filter(a => robOf.get(a.trial) === 'High').reduce((s, a) => s + a.n, 0);
    const pe = trialsOf(x).length >= 10 ? slopeTest(x, r => r.sei_mod)?.p ?? null : null;
    // the counts behind the share (participants and trials at high risk, of all), and the plan's reasoned judgements of the level, if any
    // (certainty: { judgments: { <level>: { outcome, certainty: { judged, reason }, <domain>: { judged, reason } } } }, domains as GRADE_TERMS)
    const hiTrials = new Set([...m.values()].filter(a => robOf.get(a.trial) === 'High').map(a => a.trial)).size, jd = plan.certainty?.judgments?.[g];
    const margin = plan.certainty?.margin && typeof plan.certainty.margin === 'object' ? plan.certainty.margin : null;
    return { level: g, pool: p, share_high: high / tot, egger_p: pe, high_participants: high, participants_all: tot, high_trials: hiTrials, trials_all: trialsOf(x).length, min_df: GRADE_MIN_DF,
      ...(jd && typeof jd === 'object' ? { judgments: jd } : {}), ...(margin ? { margin } : {}), ...(dxField ? { dx: diagnosesOf(x) } : {}), ...gradeRule(p, { shareHigh: high / tot, eggerP: pe }) };
  }).filter(Boolean);
  // a scale to be converted has no pool of its own and joins its target's once a crosswalk converts it (W3); one kept for sensitivity has its own
  const sameInstrument = sameInstrumentPools([...prim, ...sets.sens].filter(r => scaleUse(plan.scales, r.instrument) !== 'convert'), x => pool(x), { minTrials });
  // beside them, each converted scale's target pool with the arms its crosswalk converts (lib/instrument-crosswalks.mjs): a sensitivity analysis only
  const converted = convertedPools(plan.conversions, [...prim, ...sets.sens], { effects: x => withEffects(x, { assumedR: plan.assumedR ?? 0.5 }), pool: x => pool(x), minTrials });
  // an exclusion the extraction no longer has an arm for excludes nothing: the report says so, Methods leaves it out
  const unmatched = unmatchedExclusions(plan.rowExclusions, given.arms);
  const out = { rows, sets, ...(eligible === given ? {} : { extracted }), ...(unmatched.length ? { unmatchedExclusions: unmatched } : {}), primary, byLevel, sensitivity, sameInstrument, converted, withdrawal: pool(rw, { keepFit: true }), egger, active, smd, by, plan, poolOf: (x, o) => pool(x, o) };
  // the plan's pairwise contrasts of a factor (contrasts: [{ code, by, title, adjust }]; lib/change-moderators.mjs pairwiseContrasts)
  lazy(out, 'contrasts', () => (Array.isArray(plan.contrasts) ? plan.contrasts : []).filter(d => d?.code && d?.by).map(def => Object.defineProperty({ def, pairs: pairwiseContrasts(prim, def) }, 'rows', { value: prim })));   // `rows` (hidden): the rows compared, whose trials each pair rests on
  // the plan's subgroups with their test of differences, within each level of a scope field (subgroupTests: [{ code, by, title, within?,
  // minLevels? }]; Sham #30, #31): every level pooled (fewer than minTrials trials not pooled), and the levels with minTrials trials compared
  // (lib/change-moderators.mjs subgroupTest); a scope where `by` has fewer than minLevels levels is left out
  // one row per trial of the primary set: the unweighted mean of its outcomes' SMCRs, a composite of correlated outcomes (Borenstein 2009:
  // variance (1/m²)(Σ vᵢ + Σ_{i≠j} ρ √(vᵢ vⱼ))), its 95% CI, the smallest and largest outcome, the trial's share of the primary model's weight
  // and how many of its outcomes a set leaves out (trialComposite: { code, title, rho, flagNotIn, subgroup? }; Sham #9, for display: nothing is
  // pooled from it). `subgroup` names a row field (the coded indication) each trial is shown under within its level of `by`
  lazy(out, 'trialComposite', () => {
    const def = plan.trialComposite; if (!def?.code) return null;
    const kept = def.flagNotIn ? (plan.sensitivity || []).find(x => x.code === def.flagNotIn) : null, inSet = kept ? new Set(sensitivityRows(kept, setsFor(kept), rows, plan).rows.map(r => `${r.trial}|${r.arm}|${r.outcome_slot}`)) : null;
    return { def, trials: trialComposite(prim, { weights: primary.trial.weights || [], rho: def.rho ?? 0.5, inSet, by, subgroup: def.subgroup || null }).map(({ rows: g, ...t }) => withReads(t, g)) };
  });
  lazy(out, 'subgroupTests', () => (Array.isArray(plan.subgroupTests) ? plan.subgroupTests : []).filter(d => d?.code && d?.by).map(def => {
    const has = v => v != null && v !== '', levelsIn = x => sortC(uniq(x.map(r => r[def.by]).filter(has)));
    // a kept post hoc test reads Explore's levels (keptLevel)
    const base = def.posthoc ? prim.map(r => ({ ...r, [def.by]: keptLevel(r[def.by]) })) : prim;
    const scopes = def.within ? sortC(uniq(base.map(r => r[def.within]).filter(has))).map(scope => ({ scope, rows: base.filter(r => r[def.within] === scope) })) : [{ scope: 'All', rows: base }];
    return { def, scopes: scopes.filter(sc => levelsIn(sc.rows).length >= (def.minLevels ?? 1)).map(sc => {
      const t = subgroupTest(sc.rows, def.by, { minTrials, rho: def.rho ?? 0.5 });
      // each level also gives the smallest and largest of its trials' values (the unweighted mean of a trial's outcome SMCRs; Sham #30's column)
      return { scope: sc.scope, label: def.within ? levelLabel(plan, sc.scope) : 'All', levels: levelsIn(sc.rows).map(level => { const x = sc.rows.filter(r => r[def.by] === level), tv = trialMeans(x);
        return { level, label: levelLabel(plan, level), pool: pool(x), ...(tv.length ? { trial_min: Math.min(...tv), trial_max: Math.max(...tv) } : {}) }; }),
        test: withReads(t, t.rows || sc.rows.filter(r => has(r[def.by]))) };
    }) };
  }));
  lazy(out, 'subgroups', subgroupsOf); lazy(out, 'responders', respondersOf); lazy(out, 'benchmark', benchmarkOf); lazy(out, 'grade', gradeOf);
  // the names an included study goes by (its record's label, its study column, an NCT number of its id, label or registration), so a plan's note on
  // a trial without analysis rows (standingNotes; lib/change-tables.mjs standingsOf) is told from a key that names no trial (batch 10, 24 Nov 2026)
  lazy(out, 'studyNames', () => (studyNames ? new Set(studyNames) : includedStudyNames(s, plan)));
  // what is wrong with the plan's standing notes, said rather than made into rows: not a plain object of texts, or a key that names no trial
  lazy(out, 'standingNoteProblems', () => {
    const n = plan.standingNotes;
    if (n == null) return [];
    if (typeof n !== 'object' || Array.isArray(n)) return ['standingNotes is not an object of { trial: note }'];
    const inRows = new Set(all.map(r => r.trial));
    return Object.entries(n).flatMap(([k, v]) => [...(typeof v !== 'string' ? [`standingNotes: the note on "${k}" is not a text`] : []),
      ...(!inRows.has(k) && !out.studyNames.has(k) ? [`standingNotes: "${k}" names no included trial`] : [])]);
  });
  // meta-regression with each test's stored permutation p, the bootstrap of the ratio, trial-level associations, serious adverse events, percent improvement
  lazy(out, 'moderators', () => { const md = moderatorsOf(plan, prim, stacked); if (md?.bootstrap) withReads(md.bootstrap, pairReads(matched)); return md; });
  const pem = new Map(); for (const a of all) { const v = pem.get(a.trial) || new Set(); v.add(a.primary_endpoint_met ?? null); pem.set(a.trial, v); }
  lazy(out, 'trialLevel', () => trialAssociations(prim, smdRows, t => [...(pem.get(t) || [])]).map(t => withReads(t, [...prim, ...smdRows.map(r => ({ trial: r.trial, outcome_slot: r.outcome_slot }))])));
  // serious adverse events are counted per arm (an arm's own field, no outcome)
  lazy(out, 'sae', () => {
    if (!plan.sae?.coding?.length) return null;
    const shamArms = eligible === given ? sets.shamAll : extracted.filter(a => a.arm_role === 'sham');
    const r = { rule: plan.sae.rule || '', ...saeRate(plan.sae.coding, shamArms) };
    return withReads(r, r.rows.map(c => ({ trial: c.trial, arm: c.arm, armLevel: true })));
  });
  lazy(out, 'percent', () => percentImprovement(sham, by));
  // what the adverse-event pool rests on: concentration, the counts of participants, events per unit of exposure (plan.sae.exposure)
  lazy(out, 'saeItems', () => (out.sae ? saeItems(out.sae, out.sae.arms, plan.sae?.exposure) : null));
  // the reference SD of each instrument a reference-SD set divides by, with the primary-set outcomes standardized by it
  lazy(out, 'referenceSd', () => (plan.ranges ? [...refOf(sets, plan.ranges).values()].sort((a, b) => b.trials - a.trials || (a.code < b.code ? -1 : 1))
    .map(x => { const mine = prim.filter(r => r.instrument === x.code && r.change_used != null && r.n > 0); return { ...x, outcomes: mine.length, outcome_trials: trialsOf(mine).length }; }) : []));
  // the plan's worked planning examples on one instrument (planning: [{ code, instrument, differences, z, round }]; lib/change-moderators.mjs)
  lazy(out, 'planning', () => (Array.isArray(plan.planning) ? plan.planning : []).filter(d => d?.code && d?.instrument && d.differences?.length).map(def => planningExample(def, { all, prim, pool })));
  lazy(out, 'leaveOneOut', () => sortC(trialsOf(prim)).map(t => ({ trial: t, trialPool: pool(prim.filter(r => r.trial !== t)) })));   // `loo` kept for callers that ask
  return out;
}

// ---- moderators and resampling --------------------------------------------------------------------------------------------------------
/** The data each resampling task reads: its rows, terms and fingerprint (the stored result is used only while it is the same). */
export function resamplingTasks(plan, prim, stacked) {
  const mod = plan.moderators, T = new Map((mod?.terms || []).map(t => [t.code, t])), R = plan.resampling || {}, chunks = name => R.permutations?.[name] || R.permutations?.chunks || [333, 333, 333];
  // what a term's declaration changes in the model besides its data (the levels kept, the reference, the levels left out for too few trials):
  // in the fingerprint, so an edit to the plan marks the stored p of the old model stale
  const spec = terms => terms.map(t => [t.minTrials ?? null, t.levels ?? null, t.ref ?? null, t.reference ?? null]), cols = terms => ['trial', 'yi', 'vi', ...terms.map(t => t.var)];
  // (a model whose terms declare none of them keeps the fingerprint of its data alone, as before)
  const modelFp = (rows, c, terms) => { const sp = spec(terms); return sp.flat().every(x => x == null) ? fingerprint(rows, c) : fingerprint([...rows, { spec: JSON.stringify(sp) }], [...c, 'spec']); };
  // a test's seed name (`seeds`, 23 Nov 2026): the draws are seeded by it in place of the test's name, so a plan can keep the draws a script
  // made under its own names. In the fingerprint only when declared, so a stored p of an undeclared test stays current
  const seedOf = name => (typeof R.seeds?.[name] === 'string' && R.seeds[name] ? R.seeds[name] : null);
  const perm = (name, rest, fp) => { const seed = seedOf(name);
    return { name, kind: 'permutation', ...rest, chunks: chunks(name), ...(seed ? { seed } : {}), fingerprint: seed ? fingerprint([{ fp, seed }], ['fp', 'seed']) : fp }; };
  const tasks = [];
  for (const code of mod?.univariable || []) { const t = T.get(code); if (t) tasks.push(perm(code, { title: t.title, terms: [t], test: 'all', permute: [code] }, modelFp(prim, cols([t]), [t]))); }
  for (const m of mod?.multivariable || []) {
    const terms = m.terms.map(c => T.get(c)).filter(Boolean), fp = modelFp(prim, cols(terms), terms);
    tasks.push(perm(`${m.code}_all`, { title: m.title, terms, test: 'all', permute: m.terms }, fp));
    for (const c of m.terms) tasks.push(perm(`${m.code}_${c}`, { title: `${m.title}: ${T.get(c)?.title || c}`, terms, test: c, permute: [c] }, fp));
  }
  if (R.bootstrap && stacked.length) tasks.push({ name: 'ratio_boot', kind: 'bootstrap', title: 'Trial bootstrap of the sham/active ratio', seed: R.bootstrap.seed ?? 20261031, chunks: R.bootstrap.chunks || [333, 333, 333],
    fingerprint: fingerprint(stacked, ['trial', 'yi', 'vi', 'type']) });
  return tasks;
}
/**
 * The resampling the plan asks for, with nothing fitted: { tasks, prim, stacked }, made from the same rows and sets as changeSynthesis (the
 * permutation tests read prim, the bootstrap stacked). lib/resampling-job.mjs's worker and tools/lykos-change-resampling.mjs run them.
 */
export function resamplingOf(plan, given) {
  if (!plan?.moderators?.terms?.length) return { tasks: [], prim: [], stacked: [] };
  const rows = withScaleDecisions(rowsForChangePlan(given, plan), plan.scales), sets = changeSets(rows, { assumedR: plan.assumedR ?? 0.5 });
  const { stacked } = changeDatasets(rows, plan, sets);
  return { tasks: resamplingTasks(plan, sets.prim, stacked), prim: sets.prim, stacked };
}
function moderatorsOf(plan, prim, stacked) {
  const mod = plan.moderators;
  if (!mod?.terms?.length) return null;
  const T = new Map(mod.terms.map(t => [t.code, t])), stored = plan.resampling?.results || {}, tasks = new Map(resamplingTasks(plan, prim, stacked).map(t => [t.name, t]));
  // a stored result counts while its data are those of the record now
  const perm = name => { const r = stored[name], t = tasks.get(name); return r && t && r.fingerprint === t.fingerprint ? r : r ? { ...r, stale: true } : null; };
  // the set's trials with no value of a moderator in any of their rows (blank, NA or a level the term does not keep): the model reads the others
  const noValue = t => { const has = new Map(); for (const r of prim) has.set(r.trial, has.get(r.trial) || termValue(r, t) != null); return [...has.values()].filter(x => !x).length; };
  // a factor of two levels in the rows (one coefficient): the contrast in words, the level against the reference as the plan prints
  // levels ("Progressive against Not progressive"; Sham #38)
  const contrastOf = (t, m) => { const n = m?.names || []; if (!t || n.length !== 2 || n[1] === t.code || !n[1].startsWith(t.code)) return null;
    const level = n[1].slice(t.code.length), ref = [...new Set(m.rows.map(r => String(r[t.var])))].find(l => l !== level);
    return ref == null ? null : `${levelLabel(plan, level)} against ${levelLabel(plan, ref)}`; };
  // what each coefficient compares, in words (Sham #26, etable-mdd): a factor's level against the reference ("Objective against
  // Clinician-rated"); a numeric term's slope in the words its plan gives (display.compared: "per week"; "industry or mixed funding against
  // non-industry"), none when it gives none
  const coefWords = (t, m) => { if (!t || !m) return null; const n = m.names || [], out = {};
    const lv = [...new Set(m.rows.map(r => String(r[t.var])))], ref = lv.find(l => !n.includes(`${t.code}${l}`));
    for (const name of n.slice(1)) if (name === t.code) { if (t.display?.compared) out[name] = String(t.display.compared); }
      else if (name.startsWith(t.code) && ref != null) out[name] = `${levelLabel(plan, name.slice(t.code.length))} against ${levelLabel(plan, ref)}`;
    return Object.keys(out).length ? out : null; };
  const univariable = (mod.univariable || []).map(code => { const t = T.get(code), m = t ? metaRegression(prim, [t]) : null, cmp = contrastOf(t, m), words = coefWords(t, m);
    return withReads({ code, title: t?.title || code, level: t?.level, term: t || null, reg: m, test: m?.tests[0] || null, permutation: perm(code), ...(t ? { k_novalue: noValue(t) } : {}), ...(cmp ? { compared: cmp } : {}), ...(words ? { coefWords: words } : {}) }, m?.rows || prim); });   // the rows the regression used: a trial with no value of the moderator is left out
  const multivariable = (mod.multivariable || []).map(x => { const terms = x.terms.map(c => T.get(c)).filter(Boolean), m = metaRegression(prim, terms);
    return { code: x.code, title: x.title, reg: m, tests: (m?.tests || []).map(t => withReads({ ...t, title: t.term === 'all' ? 'All terms' : T.get(t.term)?.title || t.term, permutation: perm(`${x.code}_${t.term}`) }, m?.rows || prim)) }; });
  const boot = perm('ratio_boot');
  return { univariable, multivariable, bootstrap: boot, tasks: [...tasks.values()] };
}
