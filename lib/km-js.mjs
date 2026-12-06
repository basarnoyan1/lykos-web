// Kaplan–Meier in JavaScript, for Make's survival preview (views/summary-make.mjs) drawn at once from a dataset's rows: the product-limit
// estimate per group with Greenwood's variance and survfit's log-log interval (conf.type = "log-log", the app's survival run's choice), the
// number at risk, each group's median, and the log-rank test as survdiff gives it (the hypergeometric sums, rho = 0). The app's survival
// run (lib/survival-run.mjs, R's survival) stays the analysis of record; this gives the same numbers for the figure and its p, checked in
// app/test/km-js.test.mjs against survival 3.x (scratch oracle.R). Pure.
import { pchisqUpper } from './describe.mjs';

const Z975 = 1.959963984540054;

/**
 * One group's step function from `rows` [{ time, event }] (event 1 or true at an event, 0 at a censoring): `{ group, n, events, steps:
 * [{ time, surv, lo, hi, nRisk, nEvent, nCensor }], atRisk(t), median: { est } }`, the steps at every distinct time (survfit's summary lists
 * them all; the figure draws the events). The interval is log-log: exp(−exp(log(−log S) ± z · se / log S)) with Greenwood's se of log S.
 */
export function kmGroup(rows, group = 'All') {
  const r = rows.map(x => ({ time: Number(x.time), event: x.event === true || Number(x.event) === 1 })).filter(x => Number.isFinite(x.time) && x.time >= 0).sort((a, b) => a.time - b.time);
  const steps = []; let s = 1, atRisk = r.length, i = 0, g = 0, events = 0;
  while (i < r.length) {
    const t = r[i].time; let ev = 0, all = 0;
    while (i < r.length && r[i].time === t) { if (r[i].event) ev++; all++; i++; }
    const nRisk = atRisk;
    if (ev) { s *= 1 - ev / nRisk; g += ev / (nRisk * (nRisk - ev)); events += ev; }
    let lo = null, hi = null;
    if (s > 0 && s < 1 && Number.isFinite(g)) { const se = Math.sqrt(g), l = Math.log(-Math.log(s)), d = Z975 * se / Math.log(s); lo = Math.exp(-Math.exp(l - d)); hi = Math.exp(-Math.exp(l + d)); }   // log s < 0: the sign of d turns the band round
    steps.push({ time: t, surv: s, lo, hi, nRisk, nEvent: ev, nCensor: all - ev });
    atRisk -= all;
  }
  const times = steps.map(x => x.time);
  return { group, n: r.length, events, steps, median: { est: survfitMedian(steps) }, maxTime: times.length ? Math.max(...times) : 0,
    atRisk: null, survival: steps.filter(x => x.nEvent > 0).map(x => ({ time: x.time, surv: x.surv, lo: x.lo, hi: x.hi, nRisk: x.nRisk })) };
}

/**
 * The median as print(survfit) and summary(fit)$table report it (survival 3.8.3, survmean's minmin), the rule the app's R run reports
 * (lib/survival.mjs): the first time S is at or below 0.5 (within tol = sqrt(machine epsilon)); when S there is 0.5 and falls later, the
 * midpoint with the first time it falls below. A plateau at exactly 0.5 to the end gives the time it starts. Null when S stays above 0.5.
 */
export function survfitMedian(steps) {
  const tol = Math.sqrt(Number.EPSILON), keep = steps.filter(s => s.surv < 0.5 + tol);
  if (!keep.length) return null;
  const first = keep[0], below = keep.find(s => s.surv < first.surv);
  return Math.abs(first.surv - 0.5) < tol && below ? (first.time + below.time) / 2 : first.time;
}

/**
 * survfit's quantile of the steps as quantile(fit, p) gives it (not print(survfit)'s median, which survfitMedian is: the two differ on a
 * plateau at exactly p that runs to the end) (print.survfit's median, quantile.survfit → findq in survival 3.8.3), ported line for line: on the
 * cumulative failure 1 − S from (0, 0) with repeated values dropped, the first time it reaches p within tol = sqrt(machine epsilon) and the
 * first time it passes p by more than tol, averaged; so a plateau at exactly p gives the midpoint between the time it starts and the next
 * drop, and a plateau at p to the end the midpoint with the last time followed (a censoring). Null when 1 − S never reaches p.
 */
export function survfitQuantile(steps, p = 0.5) {
  const tol = Math.sqrt(Number.EPSILON), x0 = [0, ...steps.map(s => s.time)], y0 = [0, ...steps.map(s => 1 - s.surv)];
  if (Math.max(...y0) < p) return null;
  const xmax = x0.at(-1), seen = new Set(), x = [], y = [];
  y0.forEach((v, k) => { if (!seen.has(v)) { seen.add(v); x.push(x0[k]); y.push(v); } });
  const first = shift => { const j = y.findIndex(v => v + shift >= p); return j < 0 ? null : j; };   // approx(y + shift, 1:n, p, "constant", f = 1)
  const i1 = first(tol), i2 = first(-tol);
  if (Math.abs(p - y.at(-1)) < tol && i1 != null) return (x[i1] + xmax) / 2;
  return i1 == null || i2 == null ? null : (x[i1] + x[i2]) / 2;
}

/** Number at risk at time t: patients whose follow-up is at least t. */
export const riskAt = (rows, t) => rows.filter(x => Number(x.time) >= t).length;

/**
 * The estimate for a figure (lib/survival-fig.mjs kmFigure reads `km.by`): one group per level of `group` in the rows (every row in 'All'
 * without one), in `levels` order when given, with `atRisk` at `times`.
 */
export function kmEstimate(rows, { levels = null, times = null } = {}) {
  const names = levels || [...new Set(rows.map(x => x.group ?? 'All'))];
  const by = names.map(name => { const mine = rows.filter(x => (x.group ?? 'All') === name); const g = kmGroup(mine, name);
    g.atRisk = (times || []).map(t => ({ time: t, n: riskAt(mine, t) })); return g; }).filter(g => g.n);
  return { by, overall: kmGroup(rows, 'All') };
}

/**
 * The log-rank test over the groups of `rows` as survdiff computes it (rho = 0): at each event time the observed and expected events per
 * group from the hypergeometric distribution, the statistic (O − E)ᵀ V⁻¹ (O − E) over all groups but the last, on groups − 1 df.
 */
export function logRank(rows) {
  const names = [...new Set(rows.map(x => x.group ?? 'All'))], G = names.length;
  if (G < 2) return { chisq: null, df: 0, p: null, observed: [], expected: [] };
  const r = rows.map(x => ({ time: Number(x.time), event: x.event === true || Number(x.event) === 1, g: names.indexOf(x.group ?? 'All') })).sort((a, b) => a.time - b.time);
  const O = Array(G).fill(0), E = Array(G).fill(0), V = Array.from({ length: G }, () => Array(G).fill(0));
  // one walk down the sorted times: the per-group counts at risk start at the group sizes and lose each time's rows after it
  const atRisk = Array(G).fill(0); for (const x of r) atRisk[x.g]++;
  let i = 0;
  while (i < r.length) {
    const t = r[i].time, n = atRisk.reduce((a, b) => a + b, 0); let d = 0; const dg = Array(G).fill(0), leaving = Array(G).fill(0);
    while (i < r.length && r[i].time === t) { if (r[i].event) { d++; dg[r[i].g]++; } leaving[r[i].g]++; i++; }
    if (d) for (let a = 0; a < G; a++) {
      O[a] += dg[a]; E[a] += d * atRisk[a] / n;
      for (let b = 0; b < G; b++) V[a][b] += n > 1 ? d * (atRisk[a] / n) * ((a === b ? 1 : 0) - atRisk[b] / n) * (n - d) / (n - 1) : 0;
    }
    for (let a = 0; a < G; a++) atRisk[a] -= leaving[a];
  }
  // the statistic on the first G − 1 groups (the last is determined by them)
  const m = G - 1, u = O.slice(0, m).map((o, a) => o - E[a]), Vm = V.slice(0, m).map(row => row.slice(0, m));
  const inv = inverse(Vm);
  if (!inv) return { chisq: null, df: m, p: null, observed: O, expected: E };
  const chisq = u.reduce((s, ua, a) => s + ua * inv[a].reduce((t2, x, b) => t2 + x * u[b], 0), 0);
  return { chisq, df: m, p: pchisqUpper(chisq, m), observed: O, expected: E, groups: names };
}

function inverse(M) {
  const n = M.length, A = M.map((row, i) => [...row, ...row.map((_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-300) return null;
    [A[c], A[p]] = [A[p], A[c]];
    const d = A[c][c]; for (let j = 0; j < 2 * n; j++) A[c][j] /= d;
    for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c]; if (f) for (let j = 0; j < 2 * n; j++) A[r][j] -= f * A[c][j]; }
  }
  return A.map(r => r.slice(n));
}

/**
 * The restricted mean survival time up to `tau` from one group's steps (kmGroup), as survival's print(fit, rmean = tau) and survRM2 give it:
 * the area under S from 0 to tau; its variance Σ A_j² d_j / (n_j (n_j − d_j)) over the event times t_j ≤ tau, A_j the area from t_j to tau;
 * a normal 95% interval cut to [0, tau]. `est` is null when tau is past the group's last time (the curve is not known there).
 */
export function rmstOf(steps, tau, maxTime = steps.length ? steps.at(-1).time : 0) {
  if (!(tau > 0) || tau > maxTime) return { tau, est: null, se: null, lo: null, hi: null };
  const knots = [];   // the curve's pieces up to tau: [from, to, S]
  let prev = 0, s = 1;
  for (const st of steps) { if (st.time > tau) break; if (st.time > prev) knots.push([prev, st.time, s]); prev = st.time; s = st.surv; }
  if (tau > prev) knots.push([prev, tau, s]);
  const est = knots.reduce((a, [x, y, v]) => a + v * (y - x), 0);
  const areaFrom = t => knots.reduce((a, [x, y, v]) => a + v * Math.max(0, y - Math.max(x, t)), 0);
  let v = 0;
  for (const st of steps) {
    if (st.time > tau) break;
    if (!st.nEvent || st.nRisk === st.nEvent) continue;   // S falls to 0 there: nothing is left to vary after it
    const A = areaFrom(st.time); v += A * A * st.nEvent / (st.nRisk * (st.nRisk - st.nEvent));
  }
  const se = Math.sqrt(v);
  return { tau, est, se, lo: Math.max(0, est - Z975 * se), hi: Math.min(tau, est + Z975 * se) };
}

/** The step at time t as summary(survfit, times = t) reads it: S, its interval, the number at risk and the events up to t; null past the last time. */
export function survivalAt(g, t) {
  if (t > g.maxTime) return null;
  const upTo = g.steps.filter(x => x.time <= t), last = upTo.at(-1), after = g.steps.find(x => x.time >= t);
  return { time: t, surv: last ? last.surv : 1, lo: last ? last.lo : null, hi: last ? last.hi : null,
    nRisk: after ? after.nRisk : 0, events: upTo.reduce((a, x) => a + x.nEvent, 0) };
}

/**
 * Median follow-up by the reverse Kaplan–Meier method (Schemper and Smith 1996): the event and the censoring swapped, so a death or event
 * censors the time it ends and every other patient's last follow-up is an "event". The median and quartiles as quantile(survfit) gives them.
 */
export function reverseKm(rows) {
  const g = kmGroup(rows.map(x => ({ time: x.time, event: x.event === true || Number(x.event) === 1 ? 0 : 1 })));
  return { median: survfitMedian(g.steps), q1: survfitQuantile(g.steps, 0.25), q3: survfitQuantile(g.steps, 0.75), n: g.n };
}
