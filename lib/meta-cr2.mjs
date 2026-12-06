// The CR2 cluster-robust variance of a meta-analysis or meta-regression, with Satterthwaite degrees of freedom for one coefficient (or contrast)
// and the HTZ test for several (Pustejovsky & Tipton 2018, J Bus Econ Stat 36:672; Tipton & Pustejovsky 2015, J Educ Behav Stat 40:604).
// What clubSandwich's coef_test and Wald_test give for an rma.mv fit, written out because clubSandwich is not in the vendored R library:
// a line-for-line port of the sham-response review's lib-cr2.R (validated there against hand-computed results and a Monte Carlo of the
// working model; app/test/meta-cr2.test.mjs repeats those checks with fixed numbers). The working model is the fitted marginal covariance
// Φ = M (lib/meta-multilevel.mjs), weights W = Φ⁻¹. Pure.
import { zeros, mul, mulVec, transpose, dot, cholU, invSPD, blockInvSPD, eigenSym } from './meta-multilevel.mjs';
import { pt2, qt975, pfUpper } from './meta-general.mjs';

const sub = (A, rows, cols) => rows.map(i => cols.map(j => A[i][j]));
/** B^-½ = Σₘ vₘ vₘᵀ / √max(λₘ, floor) from an eigen decomposition (vectors as columns), as plain loops: the same products summed in the same
 *  order as the reduce it replaces, so the same to the bit, and each entry made once for both halves (vₐₘ v_cₘ = v_cₘ vₐₘ exactly). */
function powerHalf(values, vectors, n, floor = 0) {
  const r = new Array(n); for (let m = 0; m < n; m++) r[m] = Math.sqrt(floor ? Math.max(values[m], floor) : values[m]);
  const out = zeros(n);
  for (let a = 0; a < n; a++) {
    const va = vectors[a], oa = out[a];
    for (let c = a; c < n; c++) { const vc = vectors[c]; let s = 0; for (let m = 0; m < n; m++) s += va[m] * vc[m] / r[m]; oa[c] = s; out[c][a] = s; }
  }
  return out;
}

/** The parts every CR2 quantity is built from: { b, V (CR2), Vmodel, E (one p × N matrix per cluster), Phi, A, X, y, J, ids, cl, blocks }.
 *  Φ is block diagonal (the fit's outermost groups), so W = Φ⁻¹ is inverted block by block and no N × N product is formed: with W = Φ⁻¹,
 *  (I − H) Φ (I − H)ᵀ = Φ − X Mb Xᵀ, so a cluster's (I − H)ⱼ Φ (I − H)ⱼᵀ is Φⱼ − Xⱼ Mb Xⱼᵀ, and (I − H)ⱼ = Selⱼ − Xⱼ Mb (WX)ᵀ is made for its
 *  rows only. 28 Nov 2026: the dense W, H and (I − H) Φ (about k³ each, k = 556) were most of the Sham review's change syntheses. */
export function cr2Parts(fit, cluster) {
  const X = fit.X, y = fit.yi, N = y.length, Phi = fit.M || fit.vi.map((v, i) => fit.vi.map((_, j) => (i === j ? v + (fit.tau2 || 0) : 0)));
  const Wf = blockInvSPD(Phi); if (!Wf) throw new Error('cr2Parts: the working covariance is not positive definite');
  const W = Wf.inv, p = X[0].length, WX = zeros(N, p);
  for (const rows of Wf.blocks) for (const a of rows) { const w = W[a], o = WX[a]; for (const c of rows) { const wc = w[c]; if (!wc) continue; const x = X[c]; for (let q = 0; q < p; q++) o[q] += wc * x[q]; } }
  const Xt = transpose(X), XtW = transpose(WX), Mb = invSPD(mul(Xt, WX)).inv;
  const b = mulVec(Mb, mulVec(XtW, y)), MbXtW = mul(Mb, XtW);                   // p × N: H = X Mb Xᵀ W
  const cl = cluster.map(String), ids = [...new Set(cl)], rowsOf = ids.map(j => cl.map((c, i) => (c === j ? i : -1)).filter(i => i >= 0));
  const IHof = i => i.map(a => { const x = X[a], r = new Array(N); for (let m = 0; m < N; m++) { let s = 0; for (let q = 0; q < p; q++) s += x[q] * MbXtW[q][m]; r[m] = -s; } r[a] += 1; return r; });
  const A = rowsOf.map(i => {
    const D = cholU(sub(Phi, i, i));                                   // upper: DᵀD = Φⱼ
    const XM = i.map(a => mulVec(Mb, X[a]));
    const S = i.map((a, u) => i.map((c, v) => Phi[a][c] - dot(X[c], XM[u])));   // (I − H)ⱼ Φ (I − H)ⱼᵀ = Φⱼ − Xⱼ Mb Xⱼᵀ
    const B = mul(mul(D, S), transpose(D)), Bs = B.map((r, a) => r.map((x, c) => (x + B[c][a]) / 2));
    const { values, vectors } = eigenSym(Bs), n = i.length;
    const Bmh = powerHalf(values, vectors, n, 1e-12);
    return mul(mul(transpose(D), Bmh), D);
  });
  const E = rowsOf.map((i, j) => mul(Mb, mul(mul(mul(sub(Xt, X[0].map((_, q) => q), i), sub(W, i, i)), A[j]), IHof(i))));
  const V = zeros(p);
  for (const Ej of E) { const u = mulVec(Ej, y); for (let a = 0; a < p; a++) for (let c = 0; c < p; c++) V[a][c] += u[a] * u[c]; }
  return { b, V, Vmodel: Mb, E, Phi, A, X, y, J: ids.length, ids, cl, rowsOf, blocks: Wf.blocks };
}
/** Φ g, block by block where the parts know Φ's blocks. */
function phiVec(P, g) {
  if (!P.blocks) return mulVec(P.Phi, g);
  const out = new Array(g.length).fill(0);
  for (const rows of P.blocks) for (const a of rows) { const r = P.Phi[a]; let s = 0; for (const c of rows) s += r[c] * g[c]; out[a] = s; }
  return out;
}

/** One coefficient or contrast c: { est, se, df (Satterthwaite), t, p, lo, hi }. */
export function cr2Coef(P, c) {
  const G = P.E.map(Ej => mulVec(transpose(Ej), c));                      // gⱼ = Eⱼᵀ c, each of length N
  const PhiG = G.map(g => phiVec(P, g));
  const Om = G.map(g => PhiG.map(h => dot(g, h)));
  const tr = Om.reduce((s, r, i) => s + r[i], 0), ss = Om.reduce((s, r) => s + r.reduce((t, x) => t + x * x, 0), 0);
  const df = tr * tr / ss, est = dot(c, P.b), se = Math.sqrt(dot(c, mulVec(P.V, c))), t = est / se, q = qt975(df);
  return { est, se, df, t, p: pt2(t, df), lo: est - q * se, hi: est + q * se };
}

/** Whether each coefficient's column is non-zero in two or more clusters: one identified by a single cluster has no CR2 variance. */
export const cr2Identifiable = P => P.X[0].map((_, j) => new Set(P.cl.filter((c, i) => Math.abs(P.X[i][j]) > 0)).size >= 2);

/** Every coefficient: [{ index, est, se, df, t, p, lo, hi, identifiable }], the CR2 numbers null where the coefficient is not identifiable. */
export function cr2Table(fit, cluster, P = cr2Parts(fit, cluster)) {
  const idf = cr2Identifiable(P);
  return P.b.map((_, k) => {
    const c = P.b.map((__, j) => (j === k ? 1 : 0)), r = cr2Coef(P, c);
    return idf[k] ? { index: k, ...r, identifiable: true } : { index: k, est: r.est, se: null, df: null, t: null, p: null, lo: null, hi: null, identifiable: false };
  });
}

/** Wald test of C b = 0 with the HTZ approximation: { Q, q, qRequested, eta, F, df1, df2, p }. Rows of C on unidentifiable coefficients are left out. */
export function cr2Wald(fit, cluster, C, P = cr2Parts(fit, cluster)) {
  const idf = cr2Identifiable(P), qAll = C.length;
  const Cm = C.filter(r => r.every((x, j) => x === 0 || idf[j])), q = Cm.length;
  if (!q) return { Q: null, q: 0, qRequested: qAll, eta: null, F: null, df1: null, df2: null, p: null };
  const Cb = mulVec(Cm, P.b), CVC = mul(mul(Cm, P.V), transpose(Cm)), Q = dot(Cb, mulVec(invSPD(CVC).inv, Cb));
  const Om = mul(mul(Cm, P.Vmodel), transpose(Cm)), ev = eigenSym(Om.map((r, a) => r.map((x, c) => (x + Om[c][a]) / 2)));
  const Lm = powerHalf(ev.values, ev.vectors, Om.length);
  const Ct = mul(Lm, Cm);
  const G = Ct.map(cs => P.E.map(Ej => mulVec(transpose(Ej), cs)));          // G[s][j]: N-vector
  const PG = G.map(gs => gs.map(g => phiVec(P, g)));                     // Φ gⱼ
  // (Gₛᵀ Φ Gₜ), J × J, each made once (it was made again for every pair it entered: 4q² products of J² N-vectors where q² do)
  const Sm = Array.from({ length: q }, (_, s) => Array.from({ length: q }, (__, t) => G[s].map((___, a) => { const pa = PG[s][a]; return G[t].map(g => dot(pa, g)); })));
  let tot = 0;
  for (let s = 0; s < q; s++) for (let t = 0; t < q; t++) {
    const Sss = Sm[s][s], Stt = Sm[t][t], Sst = Sm[s][t], Sts = Sm[t][s];
    for (let a = 0; a < Sss.length; a++) for (let c = 0; c < Sss.length; c++) tot += Sss[a][c] * Stt[a][c] + Sst[a][c] * Sts[a][c];
  }
  const eta = q * (q + 1) / tot, F = (eta - q + 1) / (eta * q) * Q;
  return { Q, q, qRequested: qAll, eta, F, df1: q, df2: eta - q + 1, p: pfUpper(F, q, eta - q + 1) };
}
