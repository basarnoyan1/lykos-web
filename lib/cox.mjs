// The Cox proportional hazards model in JavaScript (30 Nov 2026, docs/Research_Coverage_2026-11.md section 10): partial likelihood with
// Efron's or Breslow's handling of tied times, optional strata, fitted by Newton–Raphson from zero with step halving, as survival::coxph
// fits it (its default ties = "efron", eps 1e-9, iter.max 20). Conditional logistic regression for matched sets is the same model with every
// row at one time and the matched set as the stratum (survival::clogit); with one case per set Efron, Breslow and the exact conditional
// likelihood coincide. Checked against R's survival 3.x (app/test/cox.test.mjs, bench/measures/cox-oracle.R).
import { designMatrix } from './stats-regression.mjs';
import { qnorm, pnorm, pchisq } from './dist.mjs';

/** The inverse of a symmetric positive-definite matrix by Gauss–Jordan with partial pivoting; null when singular. */
export function invert(M) {
  const n = M.length, A = M.map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (!(Math.abs(A[p][c]) > 1e-12)) return null;
    [A[c], A[p]] = [A[p], A[c]];
    const v = A[c][c]; for (let j = 0; j < 2 * n; j++) A[c][j] /= v;
    for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c]; if (f) for (let j = 0; j < 2 * n; j++) A[r][j] -= f * A[c][j]; }
  }
  return A.map(r => r.slice(n));
}

/**
 * Log partial likelihood, score and information at beta. `groups` is the data split by stratum, each sorted by time descending:
 * [{ t, e, x }]. Efron: the d deaths at a time share the risk set in d steps; Breslow: one step.
 */
function partial(groups, beta, ties) {
  const p = beta.length, U = new Array(p).fill(0), I = Array.from({ length: p }, () => new Array(p).fill(0));
  let ll = 0;
  for (const g of groups) {
    let S0 = 0; const S1 = new Array(p).fill(0), S2 = Array.from({ length: p }, () => new Array(p).fill(0));
    for (let i = 0; i < g.length;) {
      let j = i; const t = g[i].t;
      while (j < g.length && g[j].t === t) j++;
      let d = 0, D0 = 0; const D1 = new Array(p).fill(0), D2 = Array.from({ length: p }, () => new Array(p).fill(0));
      for (let k = i; k < j; k++) {
        const { x, e } = g[k], eta = x.reduce((s, v, a) => s + v * beta[a], 0), w = Math.exp(eta);
        S0 += w; for (let a = 0; a < p; a++) { S1[a] += w * x[a]; for (let b = 0; b < p; b++) S2[a][b] += w * x[a] * x[b]; }
        if (e) { d++; ll += eta; D0 += w; for (let a = 0; a < p; a++) { U[a] += x[a]; D1[a] += w * x[a]; for (let b = 0; b < p; b++) D2[a][b] += w * x[a] * x[b]; } }
      }
      for (let l = 0; l < d; l++) {
        const f = ties === 'efron' ? l / d : 0, A0 = S0 - f * D0, A1 = S1.map((v, a) => v - f * D1[a]);
        ll -= Math.log(A0);
        for (let a = 0; a < p; a++) { U[a] -= A1[a] / A0; for (let b = 0; b < p; b++) I[a][b] += (S2[a][b] - f * D2[a][b]) / A0 - A1[a] * A1[b] / (A0 * A0); }
      }
      i = j;
    }
  }
  return { ll, U, I };
}

/**
 * Harrell's C within strata, as coxph reports it: over pairs where the shorter time is an event (a censored time tied with an event counts
 * as the longer), the share whose risk score orders them the right way, a tied score counting one half; pairs of tied event times are left out.
 */
export function concordance(groups, beta) {
  let agree = 0, tied = 0, all = 0;
  for (const g of groups) {
    // g is sorted by time descending; a Fenwick tree over the ranks of the risk scores holds the rows with a longer time: O(n log n)
    const eta = g.map(r => r.x.reduce((s, v, a) => s + v * beta[a], 0)), ranks = [...new Set(eta)].sort((a, b) => a - b), rank = new Map(ranks.map((v, k) => [v, k + 1]));
    const tree = new Float64Array(ranks.length + 1), add = k => { for (; k <= ranks.length; k += k & -k) tree[k]++; }, upto = k => { let s = 0; for (; k > 0; k -= k & -k) s += tree[k]; return s; };
    let held = 0;
    for (let i = 0; i < g.length;) {
      let j = i; while (j < g.length && g[j].t === g[i].t) j++;
      const censored = []; for (let k = i; k < j; k++) if (!g[k].e) censored.push(eta[k]);
      censored.sort((a, b) => a - b);
      const below = v => { let lo = 0, hi = censored.length; while (lo < hi) { const m = (lo + hi) >> 1; if (censored[m] < v) lo = m + 1; else hi = m; } return lo; };
      const notAbove = v => { let lo = 0, hi = censored.length; while (lo < hi) { const m = (lo + hi) >> 1; if (censored[m] <= v) lo = m + 1; else hi = m; } return lo; };
      for (let k = i; k < j; k++) {
        if (!g[k].e) continue;
        const r = rank.get(eta[k]), lt = upto(r - 1), eq = upto(r) - lt, cl = below(eta[k]), ce = notAbove(eta[k]) - cl;
        agree += lt + cl; tied += eq + ce; all += held + censored.length;
      }
      for (let k = i; k < j; k++) add(rank.get(eta[k]));
      held += j - i; i = j;
    }
  }
  return all ? (agree + tied / 2) / all : null;
}

/**
 * The test of proportional hazards as survival 3.x's cox.zph gives it (transform "km", terms = TRUE, global = TRUE): the score test, at the
 * fitted β, for adding each covariate times g(t) to the model, g the Kaplan–Meier transform of time (1 − S(t−) over all rows, strata
 * ignored as cox.zph does) centred on its mean over the events; the information is the full 2p × 2p matrix of zph1.c. `terms` [[name,
 * column indices]] group a factor's columns into one test of as many df. Returns { terms: [{ name, chisq, df, p }], global }.
 */
export function zphTest(groups, beta, terms, ties) {
  const p = beta.length, rows = groups.flat();
  // the Kaplan–Meier transform: S just before each time, over every row whatever its stratum
  const byT = rows.slice().sort((x, y) => x.t - y.t), at = new Map();
  let S = 1, atRisk = rows.length;
  for (let i = 0; i < byT.length;) { let j = i, d = 0; while (j < byT.length && byT[j].t === byT[i].t) d += byT[j++].e; at.set(byT[i].t, S); if (d) S *= 1 - d / atRisk; atRisk -= j - i; i = j; }
  const ev = rows.filter(r => r.e), gbar = ev.reduce((s, r) => s + (1 - at.get(r.t)), 0) / ev.length;
  const g = r => 1 - at.get(r.t) - gbar;
  // covariates centred on their overall mean (zph1.c does so for stability; the test does not move)
  const mean = beta.map((_, a) => rows.reduce((s, r) => s + r.x[a], 0) / rows.length);
  const u = new Array(2 * p).fill(0), I = Array.from({ length: 2 * p }, () => new Array(2 * p).fill(0));
  for (const grp of groups) {   // each sorted by time descending: backwards in time, as zph1.c walks
    let denom = 0; const a = new Array(p).fill(0), cmat = Array.from({ length: p }, () => new Array(p).fill(0));
    for (let i = 0; i < grp.length;) {
      let j = i; while (j < grp.length && grp[j].t === grp[i].t) j++;
      const tw = g(grp[i]);
      let nd = 0, denom2 = 0; const a2 = new Array(p).fill(0), c2 = Array.from({ length: p }, () => new Array(p).fill(0));
      for (let k = i; k < j; k++) {
        const x = grp[k].x.map((v, q) => v - mean[q]), risk = Math.exp(grp[k].x.reduce((s, v, q) => s + v * beta[q], 0));
        if (!grp[k].e) { denom += risk; for (let q = 0; q < p; q++) { a[q] += risk * x[q]; for (let r = 0; r <= q; r++) cmat[q][r] += risk * x[q] * x[r]; } }
        else { nd++; denom2 += risk; for (let q = 0; q < p; q++) { u[q] += x[q]; u[q + p] += tw * x[q]; a2[q] += risk * x[q]; for (let r = 0; r <= q; r++) c2[q][r] += risk * x[q] * x[r]; } }
      }
      if (nd) {
        const steps = ties === 'efron' ? nd : 1, wt = ties === 'efron' ? 1 : nd;   // Breslow adds the deaths at once with weight nd; Efron in nd steps of weight 1
        for (let k = 0; k < steps; k++) {
          denom += denom2 / steps;
          for (let q = 0; q < p; q++) {
            a[q] += a2[q] / steps;
            const m = a[q] / denom;
            u[q] -= wt * m; u[q + p] -= tw * wt * m;
            for (let r = 0; r <= q; r++) {
              cmat[q][r] += c2[q][r] / steps;
              const v = wt * (cmat[q][r] - m * a[r]) / denom;
              I[r][q] += v; I[r][q + p] += v * tw; I[r + p][q + p] += v * tw * tw;
            }
          }
        }
      }
      i = j;
    }
  }
  for (let q = 0; q < p; q++) for (let r = 0; r < q; r++) { I[q][r] = I[r][q]; I[q][r + p] = I[r][q + p]; I[q + p][r + p] = I[r + p][q + p]; }
  for (let q = 0; q < p; q++) for (let r = 0; r < p; r++) I[q + p][r] = I[r][q + p];
  const stat = cols => {
    const kk = [...Array(p).keys(), ...cols.map(c => c + p)], M = invert(kk.map(x => kk.map(y => I[x][y])));
    if (!M) return NaN;
    const uu = [...new Array(p).fill(0), ...cols.map(c => u[c + p])];
    return uu.reduce((s, ui, x) => s + ui * M[x].reduce((t, m, y) => t + m * uu[y], 0), 0);
  };
  const out = terms.map(([name, cols]) => { const chisq = stat(cols); return { name, chisq, df: cols.length, p: 1 - pchisq(chisq, cols.length) }; });
  const gs = stat([...Array(p).keys()]);
  return { terms: out, global: { chisq: gs, df: p, p: 1 - pchisq(gs, p) } };
}

/**
 * Fits the model. rows: objects; `time` and `event` (a function row → 0/1, or null to drop the row) name or code the outcome; predictors as
 * designMatrix takes them; `strata` a column whose levels each have their own baseline hazard. Returns the coefficients with hazard ratios,
 * Wald intervals and p values, the likelihood ratio, Wald and score tests, n and events, as summary(coxph) prints them.
 */
export function coxRegression(rows, time, event, predictors, { strata = null, ties = 'efron', level = 0.95, maxIter = 20, eps = 1e-9, proportional = false } = {}) {
  const kept = (rows || []).map((r, i) => ({ r, i, e: event(r), t: Number(String(r?.[time] ?? '').trim() === '' ? NaN : r[time]), s: strata ? String(r?.[strata] ?? '').trim() : '' }))
    .filter(k => (k.e === 0 || k.e === 1) && Number.isFinite(k.t) && (!strata || k.s));
  const dm = designMatrix(kept.map(k => ({ ...k.r, __t: k.t })), '__t', predictors);
  const used = dm.rowIndex.map(j => kept[j]), all = dm.columns.slice(1);
  // a column that never varies within a stratum has no partial likelihood: not estimable, as coxph and clogit give NA
  const varies = all.map((_, a) => { const first = new Map(); return used.some((k, j) => { const v = dm.X[j][a + 1]; if (!first.has(k.s)) { first.set(k.s, v); return false; } return first.get(k.s) !== v; }); });
  const keep = all.map((_, a) => a).filter(a => varies[a]), cols = keep.map(a => all[a]), p = cols.length;
  if (!p) throw new Error(strata ? 'No predictor varies within a stratum: none can be estimated' : 'Choose at least one predictor with two observed levels or a number');
  const byS = new Map();
  used.forEach((k, j) => { const x = keep.map(a => dm.X[j][a + 1]); if (!byS.has(k.s)) byS.set(k.s, []); byS.get(k.s).push({ t: k.t, e: k.e, x }); });
  const groups = [...byS.values()].map(g => g.sort((a, b) => b.t - a.t));
  const events = used.reduce((s, k) => s + k.e, 0);
  if (!events) throw new Error('No events among the complete cases');
  let beta = new Array(p).fill(0), cur = partial(groups, beta, ties);
  const ll0 = cur.ll, score0 = cur;
  let iter = 0, converged = false;
  const warnings = [];
  for (; iter < maxIter; iter++) {
    const V = invert(cur.I);
    if (!V) throw new Error('The predictors are collinear: drop one that another determines');
    const step = V.map(r => r.reduce((s, v, b) => s + v * cur.U[b], 0));
    let next = beta.map((b, a) => b + step[a]), nx = partial(groups, next, ties), half = 0;
    while (!(nx.ll >= cur.ll - 1e-12) && half++ < 20) { next = beta.map((b, a) => (b + next[a]) / 2); nx = partial(groups, next, ties); }
    const done = Math.abs(1 - cur.ll / nx.ll) <= eps;
    beta = next; cur = nx;
    if (done) { converged = true; iter++; break; }
  }
  const V = invert(cur.I) || Array.from({ length: p }, () => new Array(p).fill(NaN));
  // coxph's test for a coefficient running off to infinity: the step still left at convergence is large against the coefficient
  const left = V.map(r => Math.abs(r.reduce((s, v, b) => s + v * cur.U[b], 0))), infinite = cols.filter((_, a) => left[a] > eps && left[a] > Math.sqrt(eps) * Math.abs(beta[a]));
  if (infinite.length) warnings.push(`The likelihood converged before ${infinite.map(c => c.name).join(', ')}: the ratio may be infinite (a predictor separates the events)`);
  else if (!converged) warnings.push(`The fit did not converge in ${maxIter} iterations`);
  const notEstimable = all.filter((_, a) => !varies[a]).map(c => ({ term: c.term, level: c.level, name: c.name }));
  if (notEstimable.length) warnings.push(`Not estimable, constant within ${strata ? 'every stratum' : 'the data'}: ${notEstimable.map(c => c.name).join(', ')}`);
  const z = qnorm(1 - (1 - level) / 2);
  const coefficients = cols.map((c, a) => {
    const se = Math.sqrt(V[a][a]), b = beta[a];
    return { term: c.term, level: c.level, name: c.name, estimate: b, se, hr: Math.exp(b), ci: [Math.exp(b - z * se), Math.exp(b + z * se)], z: b / se, p: 2 * pnorm(-Math.abs(b / se)) };
  });
  const lr = 2 * (cur.ll - ll0);
  const V0 = invert(score0.I), sc = V0 ? score0.U.reduce((s, u, a) => s + u * V0[a].reduce((t, v, b) => t + v * score0.U[b], 0), 0) : NaN;
  const waldStat = beta.reduce((s, b, a) => s + b * cur.I[a].reduce((t, v, k) => t + v * beta[k], 0), 0);
  const zphTerms = [...new Set(cols.map(c => c.term))].map(t => [t, cols.map((c, a) => (c.term === t ? a : -1)).filter(a => a >= 0)]);
  const zph = proportional ? zphTest(groups, beta, zphTerms, ties) : null;
  return { coefficients, notEstimable, concordance: concordance(groups, beta), zph, n: used.length, nDropped: (rows || []).length - used.length, events, strata: strata ? byS.size : 0, levels: dm.levels, specs: dm.specs,
    loglik: [ll0, cur.ll], iterations: iter, converged, ties, warnings,
    tests: { lr: { chisq: lr, df: p, p: 1 - pchisq(lr, p) }, wald: { chisq: waldStat, df: p, p: 1 - pchisq(waldStat, p) }, score: { chisq: sc, df: p, p: 1 - pchisq(sc, p) } } };
}
