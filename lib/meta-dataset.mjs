// Meta-analyses whose data are a plain table, one row per estimate (docs/Research_Coverage_2026-11.md §10, work queue row 81, items 3 and 4):
// the dataset kinds meta-iv and dose-response of lib/dataset-analysis.mjs. Pure.
//
// meta-iv: a generic inverse-variance meta-analysis of an effect and its standard error or 95% interval per row, as metafor's
// rma(yi, sei = ...) fits it (lib/meta-general.mjs model: REML, DL or a common effect; z or Hartung–Knapp), with a subgroup test or a numeric
// moderator. A table of adjusted hazard ratios pools without an extraction template.
//
// dose-response: the two-stage dose-response meta-analysis of dosresmeta 2.2.0 (Orsini, Bellocco and Greenland 2006, the Greenland and
// Longnecker 1992 covariance; Orsini, Li, Wolk et al. 2012 for the spline): per study the covariance of the log relative risks to its
// referent (dosresmeta's grl and covar.logrr), a generalized least squares fit of the log relative risks on the dose's transforms centred
// on the referent, then a multivariate random-effects meta-analysis of the per-study coefficients (mixmeta, unstructured Ψ, REML or ML, or
// a common effect). Or the one-stage model (dosresmeta proc "1stage", Crippa et al. 2019): every study's log relative risks at once in a
// linear mixed model with study-level random coefficients, so a study with a single non-referent dose still informs a spline. Checked
// against native dosresmeta and mixmeta (bench/measures/meta-dataset-oracle.R, app/test/meta-dataset.test.mjs).
import { model, qt975 } from './meta-general.mjs';
import { pchisqUpper, quantile } from './describe.mjs';

const Z975 = 1.959963984540054;

// ---- small dense matrices --------------------------------------------------------------------------------------------------------------
const zeros = (r, c) => Array.from({ length: r }, () => new Array(c).fill(0));
const T = A => A[0].map((_, j) => A.map(r => r[j]));
const mul = (A, B) => A.map(r => B[0].map((_, j) => r.reduce((s, a, k) => s + a * B[k][j], 0)));
const mv = (A, x) => A.map(r => r.reduce((s, a, k) => s + a * x[k], 0));
const add = (A, B) => A.map((r, i) => r.map((a, j) => a + B[i][j]));
/** The inverse and log determinant of a symmetric positive-definite matrix by Cholesky; null when it is not positive definite. */
export function cholInv(A) {
  const n = A.length, L = zeros(n, n);
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let s = A[i][j]; for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
    if (i === j) { if (!(s > 0)) return null; L[i][i] = Math.sqrt(s); } else L[i][j] = s / L[j][j];
  }
  const Li = zeros(n, n);
  for (let i = 0; i < n; i++) { Li[i][i] = 1 / L[i][i]; for (let j = 0; j < i; j++) { let s = 0; for (let k = j; k < i; k++) s -= L[i][k] * Li[k][j]; Li[i][j] = s / L[i][i]; } }
  const inv = zeros(n, n);
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let s = 0; for (let k = i; k < n; k++) s += Li[k][i] * Li[k][j]; inv[i][j] = inv[j][i] = s; }
  return { inv, logdet: 2 * L.reduce((s, r, i) => s + Math.log(r[i]), 0) };
}

// ---- generic inverse variance ------------------------------------------------------------------------------------------------------------
/**
 * Each row's yi and vi from an estimate and its standard error or 95% interval. `scale` 'ratio' (a ratio, pooled on the log scale; its SE is
 * the log's), 'log' (already a log ratio) or 'difference'. A row with a standard error uses it; otherwise its interval. Rows that give no
 * usable pair come back in `left` with the reason.
 */
export function ivInputs(rows, { scale = 'ratio' } = {}) {
  const ratio = scale === 'ratio', used = [], left = [];
  rows.forEach((r, i) => {
    const e = r.effect, se = r.se, lo = r.lo, hi = r.hi, fin = Number.isFinite;
    if (!fin(e)) { if (fin(se) || fin(lo) || fin(hi)) left.push({ i, reason: 'No estimate' }); return; }
    if (ratio && !(e > 0)) { left.push({ i, reason: 'A ratio must be above 0' }); return; }
    const yi = ratio ? Math.log(e) : e;
    let sei = null;
    if (fin(se)) { if (!(se > 0)) { left.push({ i, reason: 'The standard error must be above 0' }); return; } sei = se; }
    else if (fin(lo) && fin(hi)) {
      if (ratio && !(lo > 0 && hi > 0)) { left.push({ i, reason: 'A ratio interval must be above 0' }); return; }
      const a = ratio ? Math.log(lo) : lo, b = ratio ? Math.log(hi) : hi;
      if (!(b > a)) { left.push({ i, reason: 'The upper limit must be above the lower' }); return; }
      if (!(yi >= a && yi <= b)) { left.push({ i, reason: 'The estimate lies outside its interval' }); return; }
      sei = (b - a) / (2 * Z975);
    } else { left.push({ i, reason: 'No standard error or interval' }); return; }
    used.push({ i, yi, vi: sei * sei, sei, ...(r.label != null ? { label: r.label } : {}), ...(r.group != null ? { group: r.group } : {}), ...(r.mod != null ? { mod: r.mod } : {}) });
  });
  return { used, left };
}

/** The Q-based I² (lib/i2-q.mjs), in percent. */
const qI2 = (q, df) => (df > 0 ? (q > 0 ? Math.max(0, (q - df) / q) * 100 : 0) : null);

/**
 * The pooled estimate of ivInputs' `used` rows (on the analysis scale: log ratios or differences) as rma(yi, sei, method, test) gives it,
 * with the prediction interval of predict(), the Q-based I², percent weights; `by` 'group' adds each level's own model and the test of
 * subgroup differences (QM of mods = ~ group), 'mod' the moderator's slope (centred, as the slope does not move). Null when a fit fails.
 */
export function poolIv(used, { method = 'REML', test = 'z', by = null } = {}) {
  const yi = used.map(u => u.yi), vi = used.map(u => u.vi), k = yi.length;
  if (!k) return null;
  const r = model(yi, vi, { method, test });
  if (!r) return null;
  const mu = r.beta[0], se = r.se[0], ee = method === 'EE';
  const piCrit = test === 'knha' ? (k > 1 ? qt975(k - 1) : null) : Z975, piSe = Math.sqrt(se * se + r.tau2);
  const out = { k, mu, se, lo: r.ci_lb[0], hi: r.ci_ub[0], z: r.zval[0], p: r.pval[0], tau2: r.tau2, q: r.QE, qp: r.QEp, df: k - 1,
    i2: qI2(r.QE, k - 1), piLo: ee || k < 2 || piCrit == null ? null : mu - piCrit * piSe, piHi: ee || k < 2 || piCrit == null ? null : mu + piCrit * piSe,
    weights: r.weights, tdf: r.df };
  if (by === 'group') {
    const lv = [...new Set(used.map(u => u.group).filter(g => g != null))].sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }));
    if (lv.length < 2) return { ...out, groupNote: 'Fewer than two subgroups' };
    const idx = used.map((u, i) => i).filter(i => used[i].group != null);
    const rg = model(idx.map(i => yi[i]), idx.map(i => vi[i]), { method, test, X: idx.map(i => [1, ...lv.slice(1).map(l => (used[i].group === l ? 1 : 0))]) });
    const groups = lv.map(l => {
      const s = idx.filter(i => used[i].group === l), m = model(s.map(i => yi[i]), s.map(i => vi[i]), { method, test });
      return { level: l, k: s.length, mu: m?.beta[0], lo: m?.ci_lb[0], hi: m?.ci_ub[0], tau2: m?.tau2, i2: m ? qI2(m.QE, s.length - 1) : null };
    });
    return { ...out, groups, qm: rg?.QM, qmp: rg?.QMp, qmDf: rg?.QMdf, qmDf2: test === 'knha' ? rg?.df : null };
  }
  if (by === 'mod') {
    const idx = used.map((u, i) => i).filter(i => Number.isFinite(used[i].mod));
    if (idx.length < 3) return { ...out, modNote: 'Fewer than three rows have the moderator' };
    const x = idx.map(i => used[i].mod), xbar = x.reduce((a, b) => a + b, 0) / x.length;
    const rg = model(idx.map(i => yi[i]), idx.map(i => vi[i]), { method, test, X: x.map(v => [1, v - xbar]) });
    if (!rg) return { ...out, modNote: 'The meta-regression did not converge' };
    return { ...out, slope: rg.beta[1], slopeLo: rg.ci_lb[1], slopeHi: rg.ci_ub[1], slopeP: rg.pval[1], modK: idx.length, tau2Mod: rg.tau2 };
  }
  return out;
}

// ---- dose-response ------------------------------------------------------------------------------------------------------------------
/** dosresmeta's design types: case-control (odds ratios), incidence rate (rate ratios, n is person-time), cumulative incidence (risk ratios). */
export const DR_TYPES = { cc: 'Case-control', ir: 'Incidence rate', ci: 'Cumulative incidence' };
/** A type from a cell: cc, ir, ci, or words that name them. Null when it names none. */
export function drType(v) {
  const s = String(v ?? '').trim().toLowerCase();
  if (!s) return null;
  if (s === 'cc' || /case|odds/.test(s)) return 'cc';
  if (s === 'ir' || /rate|person|incidence rate|hazard/.test(s)) return 'ir';
  if (s === 'ci' || /cumulative|risk|cohort/.test(s)) return 'ci';
  return null;
}

/**
 * The fitted cell counts of Greenland and Longnecker, as dosresmeta's grl: cases A_x such that the fitted relative risks equal the reported
 * ones and the cases add up to the reported total, solved by Newton's method. dosresmeta stops when the squared change falls below 1e-5;
 * this runs to the fixed point (tol 1e-20), so the covariance is the method's and not the stopping rule's. Note that grl uses the odds
 * equation for a cumulative-incidence study too (log(n − A) − log A); the oracle is followed. `y` the log relative risks with 0 at the referent
 * (`ref` its index), `cases`, `n`, `type`. Null when it does not converge or a fitted cell is not positive.
 */
export function glCells(y, ref, cases, n, type, tol = 1e-20) {
  const K = y.length, nr = [...Array(K).keys()].filter(i => i !== ref), total = cases.reduce((a, b) => a + b, 0);
  let Ax = cases.slice();
  for (let it = 0; it < 500; it++) {
    const A0 = total - nr.reduce((s, i) => s + Ax[i], 0);
    if (!(A0 > 0) || nr.some(i => !(Ax[i] > 0)) || (type !== 'ir' && (!(n[ref] - A0 > 0) || nr.some(i => !(n[i] - Ax[i] > 0))))) return null;
    const cx = i => (type !== 'ir' ? 1 / Ax[i] + 1 / (n[i] - Ax[i]) : 1 / Ax[i]);
    const c0 = type !== 'ir' ? 1 / A0 + 1 / (n[ref] - A0) : 1 / A0;
    const e = nr.map(i => (type !== 'ir' ? y[i] + Math.log(A0) + Math.log(n[i] - Ax[i]) - Math.log(Ax[i]) - Math.log(n[ref] - A0)
      : y[i] + Math.log(A0) + Math.log(n[i]) - Math.log(Ax[i]) - Math.log(n[ref])));
    const H = nr.map((i, a) => nr.map((_, b) => (a === b ? cx(i) + c0 : c0)));
    const Hi = cholInv(H);
    if (!Hi) return null;
    const step = mv(Hi.inv, e), next = Ax.slice();
    next[ref] = A0; nr.forEach((i, a) => { next[i] = Ax[i] + step[a]; });
    const delta = nr.reduce((s, i) => s + (next[i] - Ax[i]) ** 2, 0);
    Ax = next;
    if (delta < tol) return Ax;
  }
  return null;
}

/** The covariance of a study's non-referent log relative risks (dosresmeta covar.logrr with covariance "gl"): the reported variances on the diagonal, the fitted cells' correlations off it. */
export function glCovariance(y, v, ref, cases, n, type) {
  const A = glCells(y, ref, cases, n, type);
  if (!A) return null;
  const nr = [...Array(y.length).keys()].filter(i => i !== ref);
  const s = i => (type === 'cc' ? 1 / A[i] + 1 / (n[i] - A[i]) : type === 'ir' ? 1 / A[i] : 1 / A[i] - 1 / n[i]);
  const s0 = s(ref), si = nr.map(i => s0 + s(i));
  return { S: nr.map((i, a) => nr.map((j, b) => (a === b ? v[i] : Math.sqrt(v[i] * v[j]) * s0 / Math.sqrt(si[a] * si[b])))), A };
}

/** Knots of a restricted cubic spline at Harrell's default percentiles of the doses (R's quantile type 7), as rms::rcs places them. */
export const KNOT_PERCENTILES = { 3: [0.1, 0.5, 0.9], 4: [0.05, 0.35, 0.65, 0.95], 5: [0.05, 0.275, 0.5, 0.725, 0.95] };
export const knotsOf = (doses, K) => { const s = doses.slice().sort((a, b) => a - b); return KNOT_PERCENTILES[K].map(p => quantile(s, p)); };
/** The design row of a dose: [x] for the linear trend, [x, s1, …] for a restricted cubic spline (Harrell's basis, rms's normalization by the squared outer span). */
export function doseBasis(x, knots = null) {
  if (!knots) return [x];
  const K = knots.length, kK = knots[K - 1], kK1 = knots[K - 2], span2 = (kK - knots[0]) ** 2, p3 = t => (t > 0 ? t * t * t : 0);
  const out = [x];
  for (let j = 0; j < K - 2; j++) out.push((p3(x - knots[j]) - p3(x - kK1) * (kK - knots[j]) / (kK - kK1) + p3(x - kK) * (kK1 - knots[j]) / (kK - kK1)) / span2);
  return out;
}

/** A study's generalized least squares fit (dosresmeta.fixed): its coefficients and their covariance from the centred design X and the covariance S. */
export function glsFit(X, y, S) {
  const Si = cholInv(S);
  if (!Si) return null;
  const XtSi = mul(T(X), Si.inv), I = cholInv(mul(XtSi, X));
  if (!I) return null;
  return { b: mv(I.inv, mv(XtSi, y)), V: I.inv };
}

/**
 * The multivariate meta-analysis of per-study coefficients b_i with covariances V_i (mixmeta.fit with an intercept only, bscov "unstr"):
 * Ψ = LL′ found by maximizing the restricted (REML) or full (ML) likelihood, or Ψ = 0 ('fixed'). Returns β, its covariance, Ψ, the
 * log-likelihood as mixmeta's logLik gives it, and Cochran's multivariate Q of the common-effect fit (mixmeta's qtest).
 */
export function mvMeta(bs, Vs, { method = 'reml' } = {}) {
  const m = bs.length, p = bs[0].length;
  const fitAt = Psi => {
    let sumW = zeros(p, p), sumWb = new Array(p).fill(0), logdet = 0;
    const Ws = [];
    for (let i = 0; i < m; i++) {
      const c = cholInv(add(Vs[i], Psi));
      if (!c) return null;
      Ws.push(c.inv); logdet += c.logdet; sumW = add(sumW, c.inv);
      const wb = mv(c.inv, bs[i]); sumWb = sumWb.map((s, j) => s + wb[j]);
    }
    const ci = cholInv(sumW);
    if (!ci) return null;
    const beta = mv(ci.inv, sumWb);
    let rss = 0;
    for (let i = 0; i < m; i++) { const r = bs[i].map((b, j) => b - beta[j]); rss += r.reduce((s, ri, j) => s + ri * mv(Ws[i], r)[j], 0); }
    const reml = method === 'reml', nobs = m * p - (reml ? p : 0);
    // mixmeta's restricted likelihood keeps the + ½ log|X′X| term (X the intercepts: X′X = m·I)
    const ll = -0.5 * (nobs * Math.log(2 * Math.PI) + logdet + rss + (reml ? ci.logdet - p * Math.log(m) : 0));
    return { beta, vcov: ci.inv, ll, Psi };
  };
  const nPar = p * (p + 1) / 2, psiOf = th => psiFrom(th, p);
  const fixed = fitAt(zeros(p, p));
  if (!fixed) return null;
  // Q of the common-effect fit: Σ (b_i − β)' V_i⁻¹ (b_i − β), on m·p − p df
  const Q = bs.reduce((s, b, i) => { const r = b.map((x, j) => x - fixed.beta[j]), W = cholInv(Vs[i]).inv; return s + r.reduce((a, ri, j) => a + ri * mv(W, r)[j], 0); }, 0);
  const Qdf = m * p - p, qtest = { Q, df: Qdf, p: pchisqUpper(Q, Qdf) };
  if (method === 'fixed') return { ...fixed, ll: -0.5 * (m * p * Math.log(2 * Math.PI) + bs.reduce((s, b, i) => s + cholInv(Vs[i]).logdet, 0) + Q), method, qtest, converged: true };
  const f = th => { const r = fitAt(psiOf(th)); return r ? -r.ll : Infinity; };
  // a start from the spread of the coefficients
  const start = [];
  for (let i = 0; i < p; i++) for (let j = 0; j <= i; j++) { if (i !== j) { start.push(0); continue; } const xs = bs.map(b => b[i]), mu = xs.reduce((a, b) => a + b, 0) / m; start.push(Math.sqrt(Math.max(1e-8, xs.reduce((s, x) => s + (x - mu) ** 2, 0) / Math.max(1, m - 1) / 2))); }
  const { th, converged } = maximize(f, start, nPar), best = fitAt(psiOf(th));
  return { ...best, method, qtest, converged: converged && !!best };
}

/** Ψ = LL′ from the lower triangle of L by rows (dosresmeta's par2Psi takes it by columns: the same matrix, another order of parameters). */
const psiFrom = (th, p) => { const L = zeros(p, p); let t = 0; for (let i = 0; i < p; i++) for (let j = 0; j <= i; j++) L[i][j] = th[t++]; return mul(L, T(L)); };

/**
 * The minimum of `f` from `start`: Nelder–Mead, then Newton on numerical derivatives to the last digits; while that is not a minimum (the
 * simplex collapses early on Ψ's ridges), Nelder–Mead again from the best point. A minimum here: no step along a parameter lowers `f` (the
 * Hessian may be singular at a boundary, where Ψ loses rank).
 */
function maximize(f, start, nPar) {
  const atMax = x => { const f0 = f(x); return Number.isFinite(f0) && x.every((v, i) => { const d = 1e-3 * Math.max(1e-2, Math.abs(v)); return [d, -d].every(e => f(x.map((y, k) => (k === i ? y + e : y))) >= f0 - 1e-9); }); };
  let th = newtonPolish(f, nelderMead(f, start, 400)), converged = atMax(th);
  for (let r = 0, prev = f(th); r < 8 && !converged; r++) {
    th = newtonPolish(f, nelderMead(f, th, 400 * nPar)); converged = atMax(th);
    const now = f(th); if (!(prev - now > 1e-12 * (1 + Math.abs(now)))) break; prev = now;
  }
  return { th, converged };
}

/** Whether the rows X (each of length q) span q dimensions: Cholesky of X′X with each pivot above 10⁻¹⁰ of its diagonal. */
function fullRank(X, q) {
  const G = zeros(q, q); for (const r of X) for (let i = 0; i < q; i++) for (let j = 0; j < q; j++) G[i][j] += r[i] * r[j];
  const L = zeros(q, q);
  for (let j = 0; j < q; j++) {
    let d = G[j][j]; for (let k = 0; k < j; k++) d -= L[j][k] ** 2;
    if (!(d > 1e-10 * G[j][j])) return false;
    L[j][j] = Math.sqrt(d);
    for (let i = j + 1; i < q; i++) { let s = G[i][j]; for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k]; L[i][j] = s / L[j][j]; }
  }
  return true;
}

/**
 * The one-stage dose-response model (dosresmeta proc "1stage"; Crippa, Discacciati, Bottai et al. 2019): every study's log relative risks
 * y_i ~ N(X_i β, X_i Ψ X_i′ + S_i), fitted at once by REML or ML over Ψ = LL′ (unstructured), or with Ψ = 0 ('fixed'). A study with fewer
 * non-referent doses than the curve has coefficients still informs it. `parts` [{ X, y, S }]; the log-likelihood is dosresmeta's (its
 * restricted one without mixmeta's ½ log|X′X|). Returns { beta, vcov, Psi, ll, method, converged }.
 */
export function oneStageFit(parts, q, { method = 'reml' } = {}) {
  if (!fullRank(parts.flatMap(x => x.X), q)) return null;
  const nall = parts.reduce((s, x) => s + x.y.length, 0), reml = method === 'reml';
  const fitAt = Psi => {
    let XWX = zeros(q, q), XWy = new Array(q).fill(0), logdet = 0;
    const Ws = [];
    for (const { X, y, S } of parts) {
      const c = cholInv(Psi ? add(S, mul(mul(X, Psi), T(X))) : S);
      if (!c) return null;
      const XtW = mul(T(X), c.inv);
      Ws.push(c.inv); logdet += c.logdet; XWX = add(XWX, mul(XtW, X));
      const wy = mv(XtW, y); XWy = XWy.map((s, j) => s + wy[j]);
    }
    const ci = cholInv(XWX);
    if (!ci) return null;
    const beta = mv(ci.inv, XWy);
    let rss = 0;
    parts.forEach(({ X, y }, i) => { const r = y.map((yi, a) => yi - X[a].reduce((s, x, j) => s + x * beta[j], 0)), Wr = mv(Ws[i], r); rss += r.reduce((s, ri, a) => s + ri * Wr[a], 0); });
    const ll = -0.5 * ((nall - (reml ? q : 0)) * Math.log(2 * Math.PI) + logdet + rss + (reml ? ci.logdet : 0));
    return { beta, vcov: ci.inv, ll, Psi };
  };
  if (method === 'fixed' || parts.length === 1) { const r = fitAt(null); return r && { ...r, Psi: null, method: 'fixed', converged: true }; }
  const nPar = q * (q + 1) / 2, f = th => { const r = fitAt(psiFrom(th, q)); return r ? -r.ll : Infinity; };
  // dosresmeta starts from Ψ = 10⁻⁴ I (then IGLS steps); the search below goes on from there to the maximum
  const start = []; for (let i = 0; i < q; i++) for (let j = 0; j <= i; j++) start.push(i === j ? 1e-2 : 0);
  const { th, converged } = maximize(f, start, nPar), best = fitAt(psiFrom(th, q));
  return best ? { ...best, method, converged } : null;
}

function nelderMead(f, x0, maxIt) {
  const n = x0.length;
  let S = [x0, ...x0.map((_, i) => x0.map((v, j) => (i === j ? v + (Math.abs(v) > 1e-6 ? 0.5 * v : 0.01) : v)))].map(x => ({ x, f: f(x) }));
  for (let it = 0; it < maxIt; it++) {
    S.sort((a, b) => a.f - b.f);
    if (Math.abs(S[n].f - S[0].f) < 1e-15 * (1 + Math.abs(S[0].f)) && it > 20) break;
    const c = new Array(n).fill(0); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) c[j] += S[i].x[j] / n;
    const at = t => { const x = c.map((cj, j) => cj + t * (S[n].x[j] - cj)); return { x, f: f(x) }; };
    const r = at(-1);
    if (r.f < S[0].f) { const e = at(-2); S[n] = e.f < r.f ? e : r; }
    else if (r.f < S[n - 1].f) S[n] = r;
    else { const k = at(r.f < S[n].f ? -0.5 : 0.5); if (k.f < Math.min(r.f, S[n].f)) S[n] = k; else S = S.map((s, i) => (i === 0 ? s : { x: s.x.map((v, j) => S[0].x[j] + 0.5 * (v - S[0].x[j])), f: f(s.x.map((v, j) => S[0].x[j] + 0.5 * (v - S[0].x[j]))) })); }
  }
  S.sort((a, b) => a.f - b.f);
  return S[0].x;
}

function newtonPolish(f, x) {
  const n = x.length;
  for (let it = 0; it < 50; it++) {
    const h = x.map(v => 1e-4 * Math.max(1e-3, Math.abs(v))), f0 = f(x);
    const g = new Array(n), H = zeros(n, n), sh = (i, d) => x.map((v, k) => (k === i ? v + d : v));
    for (let i = 0; i < n; i++) { const fp = f(sh(i, h[i])), fm = f(sh(i, -h[i])); g[i] = (fp - fm) / (2 * h[i]); H[i][i] = (fp - 2 * f0 + fm) / (h[i] * h[i]); }
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) {
      const at = (a, b) => f(x.map((v, k) => (k === i ? v + a : k === j ? v + b : v)));
      H[i][j] = H[j][i] = (at(h[i], h[j]) - at(h[i], -h[j]) - at(-h[i], h[j]) + at(-h[i], -h[j])) / (4 * h[i] * h[j]);
    }
    const Hi = cholInv(H);
    if (!Hi) return x;
    const step = mv(Hi.inv, g);
    let t = 1, next = x.map((v, i) => v - step[i]);
    while (f(next) > f0 && t > 1e-6) { t /= 2; next = x.map((v, i) => v - t * step[i]); }
    if (!(f(next) <= f0)) return x;
    const moved = Math.max(...next.map((v, i) => Math.abs(v - x[i])));
    x = next;
    if (moved < 1e-12) break;
  }
  return x;
}

/**
 * The two-stage dose-response meta-analysis. `studies` [{ id, rows: [{ dose, logrr, v, cases, n }], type }]: the referent is the row with
 * no variance (v 0). `knots` null for the linear trend. Studies that cannot be fitted come back in `left` with the reason. `method` 'reml',
 * 'ml' or 'fixed'. A study without cases and sizes gets independent log relative risks (dosresmeta's covariance "indep") and is named in
 * `independent`.
 */
export function doseResponseFit(studies, { knots = null, method = 'reml', proc = '2stage' } = {}) {
  const q = knots ? knots.length - 1 : 1, fits = [], left = [], independent = [], one = proc === '1stage';
  for (const s of studies) {
    const refs = s.rows.map((r, i) => i).filter(i => !(s.rows[i].v > 0));
    if (refs.length !== 1) { left.push({ id: s.id, reason: refs.length ? 'More than one referent (a row without an interval)' : 'No referent (a row with relative risk 1 and no interval)' }); continue; }
    const ref = refs[0], rows = s.rows, nr = rows.map((_, i) => i).filter(i => i !== ref);
    if (nr.length < (one ? 1 : q)) { left.push({ id: s.id, reason: one ? 'No non-referent dose' : `Fewer than ${q} non-referent doses` }); continue; }
    if (Math.abs(rows[ref].logrr) > 1e-12) { left.push({ id: s.id, reason: 'The referent\'s relative risk is not 1' }); continue; }
    const y = rows.map(r => r.logrr), v = rows.map(r => r.v);
    let S = null;
    if (s.type && rows.every(r => r.cases > 0 && r.n > 0)) { const g = glCovariance(y, v, ref, rows.map(r => r.cases), rows.map(r => r.n), s.type); S = g?.S || null; if (!g) { left.push({ id: s.id, reason: 'The Greenland–Longnecker cells could not be fitted (check cases and sizes)' }); continue; } }
    else { S = nr.map((i, a) => nr.map((_, b) => (a === b ? v[i] : 0))); independent.push(s.id); }
    const b0 = doseBasis(rows[ref].dose, knots), X = nr.map(i => doseBasis(rows[i].dose, knots).map((x, j) => x - b0[j]));
    if (one) { fits.push({ id: s.id, X, y: nr.map(i => y[i]), S, refDose: rows[ref].dose, k: nr.length }); continue; }
    const g = glsFit(X, nr.map(i => y[i]), S);
    if (!g) { left.push({ id: s.id, reason: 'Its doses cannot estimate the curve (too few distinct doses)' }); continue; }
    fits.push({ id: s.id, b: g.b, V: g.V, S, refDose: rows[ref].dose, k: nr.length });
  }
  if (!fits.length) return { fits, left, independent, pooled: null };
  if (one) {
    // the doses of all studies together must estimate the curve: the one-stage fit is singular otherwise
    const pooled = oneStageFit(fits, q, { method });
    return { fits, left, independent, pooled: pooled && { ...pooled, qtest: null, ...(fits.length === 1 ? { single: true } : {}) }, knots, q, proc };
  }
  const pooled = fits.length === 1 ? { beta: fits[0].b, vcov: fits[0].V, Psi: null, method: 'fixed', qtest: null, single: true } : mvMeta(fits.map(f => f.b), fits.map(f => f.V), { method });
  return { fits, left, independent, pooled, knots, q, proc };
}

/** The pooled relative risk at each dose against `ref`, with its 95% interval: exp((x(d) − x(ref))′β), the variance from β's covariance. */
export function predictDose(fit, doses, ref) {
  const { beta, vcov } = fit.pooled, b0 = doseBasis(ref, fit.knots);
  return doses.map(d => {
    const x = doseBasis(d, fit.knots).map((v, j) => v - b0[j]), e = x.reduce((s, xi, j) => s + xi * beta[j], 0);
    const se = Math.sqrt(Math.max(0, x.reduce((s, xi, i) => s + xi * x.reduce((t, xj, j) => t + vcov[i][j] * xj, 0), 0)));
    return { dose: d, rr: Math.exp(e), lo: Math.exp(e - Z975 * se), hi: Math.exp(e + Z975 * se) };
  });
}

/** The Wald test that the spline terms are zero (the curve is a straight line on the log scale): χ² on knots − 2 df. Null for the linear trend. */
export function nonlinearityTest(fit) {
  if (!fit.knots || !fit.pooled) return null;
  const idx = fit.pooled.beta.map((_, i) => i).slice(1), b = idx.map(i => fit.pooled.beta[i]);
  const W = cholInv(idx.map(i => idx.map(j => fit.pooled.vcov[i][j])));
  if (!W) return null;
  const chisq = b.reduce((s, bi, i) => s + bi * mv(W.inv, b)[i], 0);
  return { chisq, df: idx.length, p: pchisqUpper(chisq, idx.length) };
}
