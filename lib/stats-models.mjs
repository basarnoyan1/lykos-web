// The SPSS analyses Lykos lacked (27 Nov 2026, the owner: "the app should be powerful as spss"): factorial ANOVA and ANCOVA with Type I, II
// and III sums of squares, the chi-square goodness-of-fit test, Cochran's Q, and principal components with varimax rotation. Pure
// JavaScript; each follows the R function named in its block and is checked against R 4.1 in app/test/stats-models.test.mjs
// (bench/stats-models/oracle.R): anova(lm()) for Type I, the marginal comparisons car::Anova makes for Type II, drop1() under contr.sum for
// Type III, chisq.test(x, p =), Cochran's Q by its formula and as McNemar's test without correction for two conditions, prcomp(scale. = TRUE)
// and varimax().
import { pf } from './stats-tests.mjs';
import { pchisqUpper } from './describe.mjs';
import { eigenSym } from './power.mjs';

const fin = x => typeof x === 'number' && Number.isFinite(x);
const present = v => v != null && String(v).trim() !== '';

// ---- least squares -------------------------------------------------------------------------------------------------------------------
/** Residual sum of squares and rank of y on the columns of X (Householder QR, columns dropped when dependent, tolerance 1e-7 as dqrdc2). */
export function lsFit(X, y) {
  const n = y.length, p = X[0]?.length || 0, A = X.map(r => r.slice()), b = y.slice(), keep = [];
  let rank = 0;
  const norms = Array.from({ length: p }, (_, j) => Math.sqrt(A.reduce((s, r) => s + r[j] * r[j], 0)) || 1);
  for (let j = 0; j < p && rank < n; j++) {
    let s = 0; for (let i = rank; i < n; i++) s += A[i][j] * A[i][j];
    const nr = Math.sqrt(s);
    if (nr <= 1e-7 * norms[j]) continue;
    const alpha = A[rank][j] > 0 ? -nr : nr, v = new Array(n).fill(0);
    for (let i = rank; i < n; i++) v[i] = A[i][j]; v[rank] -= alpha;
    const vv = v.reduce((t, x) => t + x * x, 0);
    if (vv > 0) {
      for (let k = j; k < p; k++) { let d = 0; for (let i = rank; i < n; i++) d += v[i] * A[i][k]; d = 2 * d / vv; for (let i = rank; i < n; i++) A[i][k] -= d * v[i]; }
      let d = 0; for (let i = rank; i < n; i++) d += v[i] * b[i]; d = 2 * d / vv; for (let i = rank; i < n; i++) b[i] -= d * v[i];
    }
    keep.push(j); rank++;
  }
  let rss = 0; for (let i = rank; i < n; i++) rss += b[i] * b[i];
  return { rss, rank, df: n - rank, kept: keep };
}

// ---- factorial ANOVA and ANCOVA ------------------------------------------------------------------------------------------------------
/**
 * The terms of a model: every factor and covariate, and the interactions of the factors up to `order` (2: two-way). A term is a list of
 * variable names; 'a:b' is the interaction.
 */
export function modelTerms(factors, covariates = [], order = 2) {
  const terms = [...factors.map(f => [f]), ...covariates.map(c => [c])];
  const combos = (xs, k) => k === 0 ? [[]] : xs.flatMap((x, i) => combos(xs.slice(i + 1), k - 1).map(c => [x, ...c]));
  for (let k = 2; k <= Math.min(order, factors.length); k++) terms.push(...combos(factors, k));
  return terms;
}
const termName = t => t.join(':');

/** The design columns of one term under treatment or sum-to-zero contrasts. */
function termColumns(term, data, levels, contrast) {
  // contr.treatment codes levels 2..k against level 1; contr.sum codes levels 1..k−1, with level k −1 in every column; a covariate is itself
  const coding = v => {
    const lv = levels[v];
    if (!lv) return [data.map(r => r[v])];
    return contrast === 'sum' ? lv.slice(0, -1).map(l => data.map(r => (r[v] === l ? 1 : r[v] === lv.at(-1) ? -1 : 0)))
      : lv.slice(1).map(l => data.map(r => (r[v] === l ? 1 : 0)));
  };
  return term.map(coding).reduce((acc, cols) => acc.flatMap(a => cols.map(c => a.map((x, i) => x * c[i]))), [data.map(() => 1)]);
}
function design(terms, data, levels, contrast) {
  const cols = [data.map(() => 1)];
  for (const t of terms) cols.push(...termColumns(t, data, levels, contrast));
  return data.map((_, i) => cols.map(c => c[i]));
}
const contains = (big, small) => small.every(v => big.includes(v)) && big.length > small.length;

/**
 * Factorial ANOVA or ANCOVA: rows `[{ [y]: number, [factor]: level, [covariate]: number }]`, the outcome, its factors and covariates.
 * Returns { n, terms: [{ term, df, ss, ms, F, p, partialEta2 }] for each type, residual: { df, ss, ms }, r2, method }. Rows with a value
 * missing are left out (listwise, as SPSS and lm do).
 */
export function factorialAnova(rows, { y, factors = [], covariates = [], order = 2, types = ['I', 'II', 'III'] } = {}) {
  const vars = [y, ...factors, ...covariates];
  const data = rows.filter(r => vars.every(v => present(r[v])) && fin(Number(r[y])) && covariates.every(c => fin(Number(r[c]))))
    .map(r => Object.fromEntries(vars.map(v => [v, factors.includes(v) ? String(r[v]).trim() : Number(r[v])])));
  const n = data.length;
  const levels = Object.fromEntries(factors.map(f => [f, [...new Set(data.map(r => r[f]))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))]));
  for (const f of factors) if (levels[f].length < 2) throw new Error(`${f} needs at least two levels with complete rows`);
  const terms = modelTerms(factors, covariates, order), yv = data.map(r => r[y]);
  const full = lsFit(design(terms, data, levels, 'treatment'), yv), mse = full.rss / full.df;
  const tss = (() => { const m = yv.reduce((a, b) => a + b, 0) / n; return yv.reduce((s, v) => s + (v - m) ** 2, 0); })();
  if (full.df <= 0) throw new Error('As many parameters as rows: no residual degrees of freedom');
  const row = (t, ss, df) => {
    const ms = ss / df, F = ms / mse;
    return { term: termName(t), df, ss, ms, F, p: df > 0 ? 1 - pf(F, df, full.df) : NaN, partialEta2: ss / (ss + full.rss) };
  };
  const out = { n, residual: { df: full.df, ss: full.rss, ms: mse }, r2: 1 - full.rss / tss, levels, method: '' };
  const fit = (ts, contrast = 'treatment') => lsFit(design(ts, data, levels, contrast), yv);
  if (types.includes('I')) {
    out.I = []; let prev = fit([]);
    for (let i = 0; i < terms.length; i++) { const cur = fit(terms.slice(0, i + 1)); out.I.push(row(terms[i], prev.rss - cur.rss, prev.df - cur.df)); prev = cur; }
  }
  if (types.includes('II')) out.II = terms.map(t => {
    // Type II (car::Anova): the term added to every term that does not contain it
    const base = terms.filter(u => u !== t && !contains(u, t)), a = fit(base), b = fit([...base, t]);
    return row(t, a.rss - b.rss, a.df - b.df);
  });
  if (types.includes('III')) {
    // Type III (drop1 under contr.sum, SPSS's default): each term dropped from the full model
    const fs = fit(terms, 'sum');
    out.III = terms.map(t => { const a = fit(terms.filter(u => u !== t), 'sum'); return row(t, a.rss - fs.rss, a.df - fs.df); });
  }
  out.method = `${covariates.length ? 'ANCOVA' : factors.length > 1 ? 'Factorial ANOVA' : 'One-way ANOVA'}: ${y} ~ ${terms.map(termName).join(' + ')}`;
  return out;
}

// ---- chi-square goodness of fit ------------------------------------------------------------------------------------------------------
/** chisq.test(x, p = p): observed counts against expected proportions (equal when not given). */
export function chiSquareGof(counts, p = null) {
  const x = counts.map(Number), N = x.reduce((a, b) => a + b, 0), k = x.length;
  if (k < 2 || !(N > 0)) throw new Error('Needs at least two categories with counts');
  let probs = p ? p.map(Number) : x.map(() => 1 / k);
  const sp = probs.reduce((a, b) => a + b, 0);
  if (Math.abs(sp - 1) > 1e-8) probs = probs.map(q => q / sp);   // rescale.p = TRUE
  const expected = probs.map(q => N * q), stat = x.reduce((s, o, i) => s + (o - expected[i]) ** 2 / expected[i], 0);
  const low = expected.filter(e => e < 5).length;
  return { statistic: stat, df: k - 1, p: pchisqUpper(stat, k - 1), expected, residuals: x.map((o, i) => (o - expected[i]) / Math.sqrt(expected[i])),
    warning: low ? `${low} of ${k} expected counts below 5: the approximation may be poor (an exact multinomial test is better)` : '',
    method: 'Chi-squared test for given probabilities' };
}

// ---- Cochran's Q ---------------------------------------------------------------------------------------------------------------------
/** Cochran's Q for k related binary measurements: rows of 0/1 (subjects × conditions); subjects with a missing value are left out. */
export function cochranQ(rows) {
  const data = rows.filter(r => r.every(v => v === 0 || v === 1 || v === true || v === false)).map(r => r.map(Number));
  const k = data[0]?.length || 0, n = data.length;
  if (k < 2 || n < 2) throw new Error('Needs two or more conditions and two or more complete subjects');
  const col = Array.from({ length: k }, (_, j) => data.reduce((s, r) => s + r[j], 0)), rowS = data.map(r => r.reduce((a, b) => a + b, 0));
  const N = rowS.reduce((a, b) => a + b, 0), den = k * N - rowS.reduce((s, x) => s + x * x, 0);
  if (den === 0) return { statistic: NaN, df: k - 1, p: NaN, n, proportions: col.map(c => c / n), method: "Cochran's Q test", warning: 'Every subject answered alike in every condition' };
  const Q = (k - 1) * (k * col.reduce((s, c) => s + c * c, 0) - N * N) / den;
  return { statistic: Q, df: k - 1, p: pchisqUpper(Q, k - 1), n, proportions: col.map(c => c / n), method: "Cochran's Q test" };
}

// ---- principal components and varimax -----------------------------------------------------------------------------------------------
/** Varimax rotation of a loadings matrix (stats::varimax, normalize = TRUE, eps = 1e-5). */
export function varimax(L, { normalize = true, eps = 1e-5 } = {}) {
  const p = L.length, nc = L[0]?.length || 0;
  if (nc < 2) return { loadings: L.map(r => r.slice()), rotation: [[1]] };
  const sc = normalize ? L.map(r => Math.sqrt(r.reduce((s, x) => s + x * x, 0))) : L.map(() => 1);
  const x = L.map((r, i) => r.map(v => v / sc[i]));
  let T = Array.from({ length: nc }, (_, i) => Array.from({ length: nc }, (_, j) => (i === j ? 1 : 0))), d = 0;
  const mul = (A, B) => A.map(r => B[0].map((_, j) => r.reduce((s, v, k) => s + v * B[k][j], 0)));
  const tr = A => A[0].map((_, j) => A.map(r => r[j]));
  for (let it = 0; it < 1000; it++) {
    const z = mul(x, T), colMean = Array.from({ length: nc }, (_, j) => z.reduce((s, r) => s + r[j] ** 2, 0) / p);
    const B = mul(tr(x), z.map(r => r.map((v, j) => v ** 3 - v * colMean[j])));
    const { u, v, s } = svd(B), dpast = d;
    T = mul(u, tr(v)); d = s.reduce((a, b) => a + b, 0);
    if (d < dpast * (1 + eps)) break;
  }
  return { loadings: mul(x, T).map((r, i) => r.map(v => v * sc[i])), rotation: T };
}
/** A small SVD through the eigenvectors of BᵀB (B square, full rank here). */
function svd(B) {
  const n = B.length, BtB = B[0].map((_, i) => B[0].map((_, j) => B.reduce((s, r) => s + r[i] * r[j], 0)));
  const { values, vectors } = eigenVectors(BtB), s = values.map(x => Math.sqrt(Math.max(0, x)));
  const v = vectors, u = B.map(r => v[0].map((_, j) => r.reduce((t, x, k) => t + x * v[k][j], 0) / (s[j] || 1)));
  return { u: u.slice(0, n), v, s };
}
/** Eigenvalues (descending) and eigenvectors (columns) of a symmetric matrix by cyclic Jacobi. */
export function eigenVectors(A0) {
  const n = A0.length, A = A0.map(r => r.slice()), V = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += A[i][j] ** 2;
    if (off < 1e-30) break;
    for (let p = 0; p < n - 1; p++) for (let q = p + 1; q < n; q++) {
      if (Math.abs(A[p][q]) < 1e-300) continue;
      const th = (A[q][q] - A[p][p]) / (2 * A[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < n; k++) { const akp = A[k][p], akq = A[k][q]; A[k][p] = c * akp - s * akq; A[k][q] = s * akp + c * akq; }
      for (let k = 0; k < n; k++) { const apk = A[p][k], aqk = A[q][k]; A[p][k] = c * apk - s * aqk; A[q][k] = s * apk + c * aqk; }
      for (let k = 0; k < n; k++) { const vkp = V[k][p], vkq = V[k][q]; V[k][p] = c * vkp - s * vkq; V[k][q] = s * vkp + c * vkq; }
    }
  }
  const order = A.map((r, i) => [r[i], i]).sort((a, b) => b[0] - a[0]);
  return { values: order.map(o => o[0]), vectors: V.map(r => order.map(o => r[o[1]])) };
}

/**
 * Principal components of standardized variables (prcomp(x, scale. = TRUE)): eigenvalues, proportions of variance, loadings
 * (eigenvector × √eigenvalue), the number kept by Kaiser's rule (eigenvalue > 1) unless `keep` is given, and the varimax-rotated loadings of
 * those kept. Rows with a missing value are left out; Bartlett's test of sphericity and the KMO measure say whether the correlations are
 * worth reducing at all.
 */
export function principalComponents(rows, vars, { keep = null, rotate = true } = {}) {
  // a blank cell is missing, never zero (Number(null) is 0)
  const data = rows.map(r => vars.map(v => (present(r[v]) ? Number(r[v]) : NaN))).filter(r => r.every(fin)), n = data.length, p = vars.length;
  if (p < 2 || n <= p) throw new Error('Needs at least two variables and more complete rows than variables');
  const mean = vars.map((_, j) => data.reduce((s, r) => s + r[j], 0) / n);
  const sd = vars.map((_, j) => Math.sqrt(data.reduce((s, r) => s + (r[j] - mean[j]) ** 2, 0) / (n - 1)));
  if (sd.some(s => !(s > 0))) throw new Error('A variable has no spread');
  const z = data.map(r => r.map((v, j) => (v - mean[j]) / sd[j]));
  const R = vars.map((_, i) => vars.map((_, j) => z.reduce((s, r) => s + r[i] * r[j], 0) / (n - 1)));
  const { values, vectors } = eigenVectors(R);
  // the sign of an eigenvector is arbitrary: make each column's largest loading positive, so results are stable
  const vec = vectors.map(r => r.slice());
  for (let j = 0; j < p; j++) { let m = 0; for (let i = 0; i < p; i++) if (Math.abs(vec[i][j]) > Math.abs(vec[m][j])) m = i; if (vec[m][j] < 0) for (let i = 0; i < p; i++) vec[i][j] = -vec[i][j]; }
  const total = values.reduce((a, b) => a + b, 0), k = keep ?? Math.max(1, values.filter(v => v > 1).length);
  const loadings = vec.map(r => r.map((v, j) => v * Math.sqrt(Math.max(0, values[j]))));
  const kept = loadings.map(r => r.slice(0, k));
  const det = eigenSym(R).reduce((a, b) => a * b, 1);
  const bartlett = -(n - 1 - (2 * p + 5) / 6) * Math.log(det), bdf = p * (p - 1) / 2;
  const inv = invert(R), partial = R.map((r, i) => r.map((_, j) => -inv[i][j] / Math.sqrt(inv[i][i] * inv[j][j])));
  let r2 = 0, q2 = 0; for (let i = 0; i < p; i++) for (let j = 0; j < p; j++) if (i !== j) { r2 += R[i][j] ** 2; q2 += partial[i][j] ** 2; }
  return { n, vars, eigenvalues: values, proportion: values.map(v => v / total), cumulative: values.map((_, i) => values.slice(0, i + 1).reduce((a, b) => a + b, 0) / total),
    sdev: values.map(v => Math.sqrt(Math.max(0, v))), rotationMatrix: vec, loadings, kept: k, keptLoadings: kept,
    rotated: rotate && k > 1 ? varimax(kept).loadings : null, communalities: kept.map(r => r.reduce((s, x) => s + x * x, 0)),
    bartlett: { statistic: bartlett, df: bdf, p: pchisqUpper(bartlett, bdf) }, kmo: r2 / (r2 + q2),
    method: `Principal components of ${p} standardized variables; ${k} kept (${keep == null ? 'eigenvalue > 1' : 'as chosen'})${rotate && k > 1 ? ', varimax rotation' : ''}` };
}
function invert(M) {
  const n = M.length, A = M.map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let piv = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    [A[c], A[piv]] = [A[piv], A[c]];
    const d = A[c][c]; if (Math.abs(d) < 1e-14) throw new Error('The correlation matrix is singular: a variable is a combination of others');
    for (let j = 0; j < 2 * n; j++) A[c][j] /= d;
    for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c]; for (let j = 0; j < 2 * n; j++) A[r][j] -= f * A[c][j]; }
  }
  return A.map(r => r.slice(n));
}
