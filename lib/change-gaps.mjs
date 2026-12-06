// The post hoc analyses that fill the gaps of a change synthesis (Sham, "Post hoc gap analyses of 28 Nov 2026", H1 to H7), answered from
// the rows of the current run so a slide that shows one moves with the run (the owner, 28 Nov 2026: every table and figure of a deck is
// made by the app from the record). The methods are the run's: the primary model (outcomes in trials, REML, CR2 by trial;
// lib/change-synthesis.mjs robustPool), lib/change-moderators.mjs metaRegression and permutationTest, lib/change-bias.mjs. The numbers of
// 28 Nov 2026 were refitted in R (metafor 5.2.1, clubSandwich 0.7.0): 1,587 fields, largest relative difference 1.8e-05.
// Influence (H1) and cumulative pooling (H2) are Explore kinds (lib/change-explore.mjs 'loo', 'cumulative'); this module answers:
// - 'sensitivity': the pool without the outlying or influential trials (H1), the small-study methods (H3: PET, PEESE, trim-and-fill, a
//   selection model, each with the SE with and without the effect-size term) and the responder pool's sensitivity (H6);
// - 'moderators': univariable meta-regressions on terms the question names (H4), with their CR2 HTZ test and, when asked, a permutation p;
// - 'sham-active': each trial's sham response against its active response (H5): correlation, active on sham, Oldham's slope;
// - 'certainty': the registered GRADE rule (lib/change-synthesis.mjs gradeRule) applied to every subgroup level with `minTrials` trials (H7).
import { robustPool, slopeTest, respondersPool, gradeRule } from './change-synthesis.mjs';
import { metaRegression, permutationTest, aggregateByTrial } from './change-moderators.mjs';
import { trialInfluence, trimFill, selectionModel } from './change-bias.mjs';
import { fitMultilevel } from './meta-multilevel.mjs';
import { cr2Table } from './meta-cr2.mjs';
import { fitRma } from './meta-pool.mjs';
import { pt } from './dist.mjs';
import { levelLabel } from './change-explore.mjs';

export const GAP_SHOWS = ['sensitivity', 'moderators', 'sham-active', 'certainty'];
const uniq = a => [...new Set(a)];
const trials = rows => uniq(rows.map(r => r.trial));
// the SE without the effect-size term, sqrt(2(1 − r)/n), as the registered Egger test reads it
const seiMod = r => (Number.isFinite(r.sei_mod) ? r.sei_mod : Math.sqrt(2 * (1 - r.r_prim) / r.n));
const pool = (rows, minTrials) => robustPool(rows, { minTrials });

/** The trials H1 flags on these rows: outlying (Bonferroni p of the studentized residual below 0.05) and influential (Cook's distance above 4/J). */
export function flaggedTrials(prim) {
  const inf = trialInfluence(prim), J = trials(prim).length;
  if (!inf) return { outliers: [], influential: [] };
  const ok = inf.trials.filter(t => t.est != null);
  return { outliers: ok.filter(t => Math.min(1, t.p * J) < 0.05).map(t => t.trial), influential: ok.filter(t => t.cook > 4 / J).map(t => t.trial) };
}

const smcr = (code, analysis, model, p, more = {}) => ({ code, analysis, model, scale: 'smcr', k_trials: p.k_trials, k_outcomes: p.k_outcomes ?? null, participants: p.participants ?? null,
  est: p.est ?? null, lo: p.ci_lo ?? p.lo ?? null, hi: p.ci_hi ?? p.hi ?? null, pi_lo: p.pi_lo ?? null, pi_hi: p.pi_hi ?? null, p: p.p ?? null, note: '', ...more });

/** H1 pools, H3 and H6, one row each: { code, analysis, model, scale, k_trials, k_outcomes, participants, est, lo, hi, pi_lo, pi_hi, p, note }. */
export function sensitivityRows(prim, resp = [], { minTrials = 3, flagged = null } = {}) {
  const out = [], all = pool(prim, minTrials), f = flagged || flaggedTrials(prim);
  out.push(smcr('P', 'Primary analysis', 'Outcomes in trials, CR2', all));
  const without = (code, label, list) => { if (list.length) out.push(smcr(code, `${label}: ${list.join(', ')}`, 'Outcomes in trials, CR2', pool(prim.filter(r => !list.includes(r.trial)), minTrials))); };
  without('H1-OUT', 'Without outlying trials', f.outliers);
  without('H1-INF', `Without influential trials (Cook's distance above 4/${trials(prim).length})`, f.influential);
  const both = uniq([...f.outliers, ...f.influential]);
  if (f.outliers.length && f.influential.length) out.push(smcr('H1-BOTH', 'Without outlying or influential trials', 'Outcomes in trials, CR2', pool(prim.filter(r => !both.includes(r.trial)), minTrials)));
  // H3: PET and PEESE, the intercept of the multilevel regression on the SE (or the variance) without the effect-size term, CR2 by trial
  const regOn = x => {
    const fit = fitMultilevel({ yi: prim.map(r => r.yi), vi: prim.map(r => r.vi), levels: [prim.map(r => r.trial), prim.map((_, i) => i)], X: prim.map(r => [1, x(r)]) });
    return fit ? cr2Table(fit, prim.map(r => r.trial)) : null;
  };
  const f2 = x => (x == null ? '' : x.toFixed(2)), fp = p => (p == null ? '' : p < 0.001 ? '< 0.001' : p.toFixed(3));
  const K = { k_trials: all.k_trials, k_outcomes: all.k_outcomes };
  for (const [code, label, x] of [['H3-PET', 'PET: intercept of the regression on the SE without the effect-size term', seiMod], ['H3-PEESE', 'PEESE: intercept of the regression on the variance without the effect-size term', r => seiMod(r) ** 2]]) {
    const c = trials(prim).length >= 3 ? regOn(x) : null;
    if (c) out.push(smcr(code, label, 'Outcomes in trials, CR2', { ...K, est: c[0].est, lo: c[0].lo, hi: c[0].hi, p: c[0].p }, { note: `slope ${f2(c[1].est)}, p ${fp(c[1].p)}` }));
  }
  // trim-and-fill and the selection model need one effect per trial (rho 0.5), with the SMCR's own variance and with the variance
  // without the effect-size term (the SMCR's own variance grows with yi², which makes a funnel asymmetric without any missing trial)
  for (const [sfx, lab, rows] of [['', 'SE = sqrt(vi)', prim], ['-M', 'SE without the effect-size term', prim.map(r => ({ ...r, vi: seiMod(r) ** 2 }))]]) {
    const agg = aggregateByTrial(rows, 0.5);
    if (agg.length < 3) continue;
    const a = fitRma(agg.map(x => x.yi), agg.map(x => x.vi), { method: 'REML' });
    out.push(smcr(`H3-AGG${sfx}`, `One effect per trial (rho 0.5), ${lab}`, 'rma.uni REML', { k_trials: agg.length, est: a.beta[0], lo: a.ci_lb[0], hi: a.ci_ub[0] }));
    const tf = trimFill(agg);
    if (tf) out.push(smcr(`H3-TF${sfx}`, `Trim-and-fill (L0), ${lab}: ${tf.k0} ${tf.k0 === 1 ? 'trial' : 'trials'} filled on the ${tf.side}`, 'rma.uni REML', { k_trials: agg.length + tf.k0, est: tf.est, lo: tf.ci_lo, hi: tf.ci_hi, p: tf.p }));
    const sm = selectionModel(agg);
    if (sm) out.push(smcr(`H3-SEL${sfx}`, `Selection model, one cut at one-sided p 0.025, ${lab}`, 'ML', { k_trials: sm.k, est: sm.est, lo: sm.ci_lo, hi: sm.ci_hi, p: sm.p },
      { note: `relative weight of a trial with one-sided p ≥ 0.025: ${f2(sm.w)} (${sm.k_above} trials; above 1 means such trials are over-represented, not missing); likelihood-ratio test of no selection p ${fp(sm.LRT_p)}` }));
  }
  // H6: the responder pool (randomized withdrawal apart), without high risk-of-bias trials, and leaving one trial out
  const robOf = new Map(prim.map(r => [r.trial, r.rob_overall]));
  const arms = resp.filter(a => a.design !== 'randomized-withdrawal' && a.responders_n > 0), rob = a => a.rob_overall ?? robOf.get(a.trial) ?? null;
  const rp = (code, analysis, x) => { const p = respondersPool(x); if (p.est != null) out.push({ code, analysis, model: 'GLMM logit, percent', scale: 'percent', k_trials: p.k_trials, k_outcomes: p.k_arms, participants: p.participants, est: p.est, lo: p.ci_lo, hi: p.ci_hi, pi_lo: p.pi_lo, pi_hi: p.pi_hi, p: null, note: '' }); return p; };
  if (arms.length >= 2) {
    rp('H6-ALL', 'Sham responders, randomized withdrawal excluded (registered pool)', arms);
    if (arms.some(a => rob(a) === 'High')) rp('H6-ROB', 'Sham responders without high risk-of-bias trials', arms.filter(a => rob(a) !== 'High'));
    const loo = trials(arms).map(t => ({ without: t, p: respondersPool(arms.filter(a => a.trial !== t)) })).filter(x => x.p.est != null);
    if (loo.length) {
      const lo = loo.reduce((a, b) => (b.p.est < a.p.est ? b : a)), hi = loo.reduce((a, b) => (b.p.est > a.p.est ? b : a));
      out.push({ code: 'H6-LOO', analysis: 'Sham responders, leave one trial out', model: 'GLMM logit, percent', scale: 'percent', k_trials: trials(arms).length - 1, k_outcomes: null, participants: null,
        est: null, lo: lo.p.est, hi: hi.p.est, range: { lo: lo.without, hi: hi.without }, pi_lo: null, pi_hi: null, p: null, note: '' });
    }
  }
  return out;
}

/**
 * H4: each term a univariable meta-regression on the primary model, its coefficients (CR2 95% CI), its CR2 HTZ test and, with `perm`, the
 * permutation p of that test (lib/change-moderators.mjs permutationTest: 999 draws of R's generator seeded by the test's name, so the p is
 * the same on every run). A term is { code, var, title, per?, ref?, level: 'trial' } over a field of the rows.
 * → [{ code, title, term, k_trials, k_outcomes, est, lo, hi, p, F, df1, df2, p_test, perm_p, perm_n_ge, perm_n }]
 */
export function moderatorRows(prim, terms, { perm = false, levelLabel = l => l } = {}) {
  const out = [];
  for (const t of terms) {
    let m = null; try { m = metaRegression(prim, [t]); } catch { m = null; }
    if (!m) continue;
    const test = m.tests?.[0] || {}, pr = perm ? permutationTest(prim, [t], { name: `H4 ${t.code}` }) : null;
    for (const c of m.coefficients.filter(x => x.term !== 'intrcpt')) {
      const level = String(c.term).slice(t.code.length);
      out.push({ code: t.code, title: t.title, term: level ? `${levelLabel(level)} against ${String(levelLabel(t.ref ?? 'the reference')).toLowerCase()}` : t.unit || (t.per ? `Per ${t.per}` : 'Per unit'),
        k_trials: m.k_trials, k_outcomes: m.k_outcomes, est: c.est, lo: c.lo, hi: c.hi, p: c.p,
        F: test.F_cr2 ?? null, df1: test.df1_cr2 ?? null, df2: test.df2_cr2 ?? null, p_test: test.p_cr2 ?? null, perm_p: pr?.p ?? null, perm_n_ge: pr?.n_ge ?? null, perm_n: pr?.permutations ?? null });
    }
  }
  return out;
}

/**
 * H5: the trials with both arms, over the outcome pairs the run's sham/active ratio reads (an active row of the same trial and slot), each
 * arm one effect per trial (rho 0.5): the unweighted Pearson correlation, the slope of active on sham (rma.uni REML; it ignores the sham
 * aggregate's sampling error) and Oldham's slope of active minus sham on their mean (positive whenever active responses vary more).
 * `subsets` [{ label, keep(trial) }] ask the same of fewer trials. → [{ subset, analysis, k, est, lo, hi, p, r? }]
 */
export function shamActiveRows(prim, act, { subsets = [{ label: 'All trials with both arms', keep: () => true }] } = {}) {
  const key = r => `${r.trial}|${r.outcome_slot}`, ak = new Set(act.map(key)), shamP = prim.filter(r => ak.has(key(r))), pk = new Set(shamP.map(key));
  const as = aggregateByTrial(shamP, 0.5), aa = new Map(aggregateByTrial(act.filter(r => pk.has(key(r))), 0.5).map(a => [a.trial, a]));
  const pairs = as.filter(x => aa.has(x.trial)).map(x => ({ trial: x.trial, s: x.yi, vs: x.vi, a: aa.get(x.trial).yi, va: aa.get(x.trial).vi }));
  const out = [];
  for (const sub of subsets) {
    const ps = pairs.filter(q => sub.keep(q.trial)), n = ps.length;
    if (n < 4) continue;
    const x = ps.map(q => q.s), y = ps.map(q => q.a), mx = x.reduce((u, v) => u + v) / n, my = y.reduce((u, v) => u + v) / n;
    let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
    const r = sxy / Math.sqrt(sxx * syy), t = r * Math.sqrt((n - 2) / (1 - r * r));
    const on = fitRma(y, ps.map(q => q.va), { method: 'REML', X: ps.map(q => [1, q.s]) });
    const old = fitRma(ps.map(q => q.a - q.s), ps.map(q => q.va + q.vs), { method: 'REML', X: ps.map(q => [1, (q.a + q.s) / 2]) });
    out.push({ subset: sub.label, analysis: 'Correlation of sham and active SMCR (Pearson, unweighted)', k: n, r, est: null, lo: null, hi: null, p: 2 * (1 - pt(Math.abs(t), n - 2)) },
      { subset: sub.label, analysis: 'Active SMCR on sham SMCR, slope (rma.uni REML)', k: n, est: on.beta[1], lo: on.ci_lb[1], hi: on.ci_ub[1], p: on.pval[1] },
      { subset: sub.label, analysis: 'Oldham: active minus sham on the mean of both, slope', k: n, est: old.beta[1], lo: old.ci_lb[1], hi: old.ci_ub[1], p: old.pval[1] });
  }
  return out;
}

/**
 * H7: the registered GRADE rule on every level of each `fields` [[title, field]] with `minTrials` trials, and on the `extra` row sets
 * [[label, rows]]: the share of participants in high risk-of-bias trials (each arm's largest n), the multilevel Egger p from 10 trials.
 * → [{ label, k_trials, k_outcomes, participants, est, lo, hi, pi_lo, pi_hi, share_high, egger_p, ...gradeRule }]
 */
export function certaintyRows(prim, fields, { minTrials = 3, extra = [], levelLabel = (f, l) => l } = {}) {
  const grade = (x, label) => {
    const p = robustPool(x, { minTrials }); if (p.k_trials < minTrials || p.est == null) return null;
    const m = new Map(); for (const r of x) { const k = `${r.trial}\u0001${r.arm}`; m.set(k, { n: Math.max(m.get(k)?.n ?? -Infinity, r.n), rob: r.rob_overall }); }
    const tot = [...m.values()].reduce((a, b) => a + b.n, 0), high = [...m.values()].filter(a => a.rob === 'High').reduce((a, b) => a + b.n, 0);
    const egger = trials(x).length >= 10 ? slopeTest(x, seiMod)?.p ?? null : null;
    return { label, k_trials: p.k_trials, k_outcomes: p.k_outcomes, participants: p.participants, est: p.est, lo: p.ci_lo, hi: p.ci_hi, pi_lo: p.pi_lo, pi_hi: p.pi_hi, df: p.df,
      share_high: tot ? high / tot : 0, egger_p: egger, ...gradeRule(p, { shareHigh: tot ? high / tot : 0, eggerP: egger }) };
  };
  const out = fields.flatMap(([title, f]) => uniq(prim.map(r => r[f])).filter(l => l != null && l !== 'NA').sort().map(l => grade(prim.filter(r => r[f] === l), `${title}: ${levelLabel(f, l)}`)));
  for (const [label, rows] of extra) out.push(grade(rows, label));
  return out.filter(Boolean);
}

/**
 * One gap question answered from plain rows (so a worker can answer it): `show` is one of GAP_SHOWS; `other` holds the responder arms
 * (resp) and the active rows (act); `opts` the question's own parts with the functions made plain:
 * - sensitivity: { minTrials };
 * - moderators: { terms, perm } (`plan` names a level as the plan prints it);
 * - sham-active: { subsets: [{ label, only?: { field: [levels] }, flagged?: false }] } (flagged: false leaves out the trials H1 flags);
 * - certainty: { fields: [[title, field]], flagged: true adds the pools without the outlying and without the influential trials }.
 */
export function gapAnswer(show, prim, { resp = [], act = [] } = {}, opts = {}) {
  const minTrials = opts.minTrials ?? 3, label = l => (opts.plan ? levelLabel(opts.plan, l) : l);
  if (show === 'sensitivity') return { rows: sensitivityRows(prim, resp, { minTrials }) };
  if (show === 'moderators') return { rows: moderatorRows(prim, opts.terms || [], { perm: !!opts.perm, levelLabel: label }) };
  const needFlags = show === 'sham-active' ? (opts.subsets || []).some(x => x.flagged === false) : !!opts.flagged;
  const fl = needFlags ? flaggedTrials(prim) : { outliers: [], influential: [] }, flagged = new Set([...fl.outliers, ...fl.influential]);
  if (show === 'sham-active') {
    const fieldOf = new Map(prim.map(r => [r.trial, r]));
    const subsets = (opts.subsets?.length ? opts.subsets : [{ label: 'All trials with both arms' }]).map(x => ({ label: x.label,
      keep: t => (x.flagged === false ? !flagged.has(t) : true) && Object.entries(x.only || {}).every(([f, ls]) => ls.includes(fieldOf.get(t)?.[f])) }));
    return { rows: shamActiveRows(prim, act, { subsets }), flagged: fl };
  }
  if (show === 'certainty') {
    const extra = opts.flagged ? [[`Without the outlying trials (${fl.outliers.join(', ')})`, prim.filter(r => !fl.outliers.includes(r.trial))], [`Without the influential trials (${fl.influential.join(', ')})`, prim.filter(r => !fl.influential.includes(r.trial))]].filter(([, x]) => x.length < prim.length) : [];
    return { rows: certaintyRows(prim, opts.fields || [], { minTrials, extra, levelLabel: (f, l) => label(l) }), flagged: fl };
  }
  throw new Error(`No such gap question: ${show}`);
}
