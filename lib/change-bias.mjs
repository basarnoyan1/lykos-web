// Influence, cumulative pooling and small-study methods for the change syntheses (Sham gap analyses of 28 Nov 2026, post hoc).
// The multilevel methods use the primary model (outcomes in trials, REML; lib/meta-multilevel.mjs) and act on whole trials, as
// metafor's cooks.distance, dfbetas and rstudent of an rma.mv fit with cluster = trial do (reestimate = TRUE). The univariate methods
// (trim-and-fill, the three-parameter selection model) need one effect per trial: the caller aggregates the outcomes first
// (lib/change-moderators.mjs aggregateByTrial) and says so. Oracles: metafor 5.2-1 (app/test/change-bias.test.mjs and its fixture).
import { fitMultilevel, invSPD } from './meta-multilevel.mjs';
import { fitRma } from './meta-pool.mjs';
import { pchisq, pnorm, qnorm } from './dist.mjs';

const uniq = a => [...new Set(a)];
const fitOf = rows => fitMultilevel({ yi: rows.map(r => r.yi), vi: rows.map(r => r.vi), levels: [rows.map(r => r.trial), rows.map((_, i) => i)] });

/**
 * Trial-level influence of an intercept-only multilevel model (outcomes in trials): for each trial, the fit without it and
 * - cook: Cook's distance (b − b₍₋ᵢ₎)² / var(b) of the full model (metafor cooks.distance.rma.mv),
 * - dfbetas: (b − b₍₋ᵢ₎) / se, the se of the full data's mean at the variance components of the fit without the trial (metafor
 *   dfbetas.rma.mv refits all rows with σ² fixed there),
 * - X2, df, p: the studentized residual of the trial's outcomes against the fit without it, a χ² with as many df as outcomes
 *   (metafor rstudent.rma.mv, cluster): δ = y_c − b₍₋ᵢ₎, Var δ = V_c + σ²_trial·J + σ²_outcome·I + var(b₍₋ᵢ₎) at the fit without it.
 * → { full: { est, se, sigma2 }, trials: [{ trial, k, est, se, cook, dfbetas, X2, df, p, z (one outcome) }] }
 */
export function trialInfluence(rows) {
  const full = fitOf(rows);
  if (!full) return null;
  const b = full.beta[0], vb = full.vb[0][0], trialIds = uniq(rows.map(r => r.trial)), byTrial = new Map(trialIds.map(g => [g, rows.filter(r => r.trial === g)]));
  const trials = trialIds.map(t => {
    const rest = rows.filter(r => r.trial !== t), own = rows.filter(r => r.trial === t), f = fitOf(rest);
    if (!f) return { trial: t, k: own.length, est: null };
    const bi = f.beta[0], vbi = f.vb[0][0], [s1, s2 = 0] = f.sigma2;
    const d = own.map(r => r.yi - bi), M = own.map((a, i) => own.map((_, j) => s1 + vbi + (i === j ? a.vi + s2 : 0)));
    const Mi = invSPD(M).inv, X2 = d.reduce((s, x, i) => s + x * d.reduce((u, y, j) => u + Mi[i][j] * y, 0), 0);
    const vbFix = 1 / trialIds.reduce((sum, g) => { const A = byTrial.get(g).reduce((u, r) => u + 1 / (r.vi + s2), 0); return sum + A / (1 + s1 * A); }, 0);
    return { trial: t, k: own.length, est: bi, se: Math.sqrt(vbi), cook: (b - bi) ** 2 / vb, dfbetas: (b - bi) / Math.sqrt(vbFix),
      X2, df: own.length, p: 1 - pchisq(X2, own.length), z: own.length === 1 ? d[0] / Math.sqrt(M[0][0]) : null };
  });
  return { full: { est: b, se: Math.sqrt(vb), sigma2: full.sigma2 }, trials };
}

/**
 * Cumulative pooling: trials added in the order `orderOf(trial)` (ties by name), the pool after each with `pool(rows)` (the caller's
 * pooling, e.g. lib/change-synthesis.mjs robustPool, so each step prints the run's own numbers). → [{ trial, key, k_trials, ...pool }]
 */
export function cumulativePools(rows, orderOf, pool) {
  const ts = uniq(rows.map(r => r.trial)).map(t => ({ t, key: orderOf(t) })).sort((a, b) => (a.key - b.key) || (a.t < b.t ? -1 : a.t > b.t ? 1 : 0));
  const out = [], seen = new Set();
  for (const { t, key } of ts) { seen.add(t); out.push({ trial: t, key, ...pool(rows.filter(r => seen.has(r.trial))) }); }
  return out;
}

/**
 * Trim-and-fill (Duval and Tweedie), the L0 estimator, as metafor trimfill.rma.uni on an rma.uni fit (`method`, REML by default) of one
 * effect per trial { yi, vi }. The side is metafor's: the side of the funnel where trials are missing, from the sign of the slope of yi on
 * sqrt(vi). → { side, k0, est, se, ci_lo, ci_hi, p, tau2, filled: [{ yi, vi }], trimmed_est }
 */
export function trimFill(studies, { method = 'REML', side = null } = {}) {
  const k = studies.length;
  if (k < 3) return null;
  let s = side;
  if (!s) { const r = fitRma(studies.map(x => x.yi), studies.map(x => x.vi), { method, X: studies.map(x => [1, Math.sqrt(x.vi)]) }); s = !r || r.beta[1] > 0 ? 'left' : 'right'; }
  const flip = s === 'right' ? -1 : 1;
  const xs = studies.map(x => ({ yi: flip * x.yi, vi: x.vi })).sort((a, b) => a.yi - b.yi);
  const yi = xs.map(x => x.yi), vi = xs.map(x => x.vi);
  let k0 = 0, prev = -1, beta = null, it = 0;
  while (k0 !== prev && it++ < 100) {
    prev = k0;
    const f = fitRma(yi.slice(0, k - k0), vi.slice(0, k - k0), { method });
    beta = f.beta[0];
    const c = yi.map(y => y - beta), ord = c.map((x, i) => i).sort((a, b) => Math.abs(c[a]) - Math.abs(c[b]) || a - b), rank = new Array(k);
    ord.forEach((i, r) => { rank[i] = r + 1; });
    const Sr = c.reduce((sum, x, i) => sum + (x > 0 ? rank[i] : 0), 0);
    k0 = Math.max(0, Math.round((4 * Sr - k * (k + 1)) / (2 * k - 1)));
  }
  const filled = [];
  for (let i = k - k0; i < k; i++) filled.push({ yi: flip * (2 * beta - yi[i]), vi: vi[i] });
  const all = [...studies, ...filled], f = fitRma(all.map(x => x.yi), all.map(x => x.vi), { method });
  return { side: s, k0, est: f.beta[0], se: f.se[0], ci_lo: f.ci_lb[0], ci_hi: f.ci_ub[0], p: f.pval[0], tau2: f.tau2, filled, trimmed_est: flip * beta };
}

// ---- the three-parameter selection model --------------------------------------------------------------------------------------------

/** Nelder–Mead minimisation of f from x0 (R optim's coefficients), restarted until the minimum stops moving. */
export function nelderMead(f, x0, { step = 0.1, tol = 1e-12, maxIter = 20000, restarts = 6 } = {}) {
  let best = x0.slice(), fb = f(best);
  for (let r = 0; r < restarts; r++) {
    const n = best.length, simplex = [best.slice()];
    for (let i = 0; i < n; i++) { const x = best.slice(); x[i] += step * (Math.abs(x[i]) > 1 ? Math.abs(x[i]) : 1); simplex.push(x); }
    let vals = simplex.map(f);
    for (let it = 0; it < maxIter; it++) {
      const o = vals.map((v, i) => i).sort((a, b) => vals[a] - vals[b]);
      const S = o.map(i => simplex[i]), V = o.map(i => vals[i]);
      if (Math.abs(V[n] - V[0]) <= tol * (Math.abs(V[0]) + tol)) { simplex.splice(0, n + 1, ...S); vals = V; break; }
      const c = S[0].map((_, j) => S.slice(0, n).reduce((s, x) => s + x[j], 0) / n), at = t => c.map((cj, j) => cj + t * (S[n][j] - cj));
      const xr = at(-1), fr = f(xr);
      if (fr < V[0]) { const xe = at(-2), fe = f(xe); S[n] = fe < fr ? xe : xr; V[n] = Math.min(fe, fr); }
      else if (fr < V[n - 1]) { S[n] = xr; V[n] = fr; }
      else { const xc = fr < V[n] ? at(-0.5) : at(0.5), fc = f(xc);
        if (fc < Math.min(fr, V[n])) { S[n] = xc; V[n] = fc; }
        else for (let i = 1; i <= n; i++) { S[i] = S[i].map((x, j) => S[0][j] + 0.5 * (x - S[0][j])); V[i] = f(S[i]); } }
      simplex.splice(0, n + 1, ...S); vals = V;
    }
    const i0 = vals.indexOf(Math.min(...vals));
    const moved = fb - vals[i0];
    if (vals[i0] < fb) { best = simplex[i0]; fb = vals[i0]; }
    if (r > 0 && moved < 1e-12) break;
    step /= 2;
  }
  return { x: best, value: fb };
}

const Z = qnorm(0.975);
/** log-likelihood of the step-function selection model with one cut at one-sided p = `cut` (weight 1 below, `w` above). */
function selLogLik(studies, mu, tau2, w, cut) {
  const zc = qnorm(1 - cut);
  let ll = 0;
  for (const { yi, vi } of studies) {
    const s2 = vi + tau2, s = Math.sqrt(s2), sei = Math.sqrt(vi), pi = 1 - pnorm(yi / sei);
    const P1 = 1 - pnorm((zc * sei - mu) / s), A = P1 + w * (1 - P1);
    ll += -0.5 * Math.log(2 * Math.PI * s2) - (yi - mu) ** 2 / (2 * s2) + Math.log(pi < cut ? 1 : w) - Math.log(A);
  }
  return ll;
}
function hessian(f, x, h = 1e-4) {
  const n = x.length, H = [...Array(n)].map(() => new Array(n).fill(0));
  const at = (d) => f(x.map((v, i) => v + (d[i] || 0)));
  for (let i = 0; i < n; i++) for (let j = i; j < n; j++) {
    const hi = h * Math.max(1, Math.abs(x[i])), hj = h * Math.max(1, Math.abs(x[j]));
    const e = (a, b) => { const d = new Array(n).fill(0); d[i] += a; d[j] += b; return at(d); };
    H[i][j] = H[j][i] = (e(hi, hj) - e(hi, -hj) - e(-hi, hj) + e(-hi, -hj)) / (4 * hi * hj);
  }
  return H;
}
/**
 * The three-parameter selection model (Vevea and Hedges; metafor selmodel(type = "stepfun", steps = c(cut, 1)), ML) on one effect per
 * trial: the mean, τ² and the relative likelihood `w` that a trial with one-sided p above `cut` is seen, with the likelihood-ratio test of
 * w = 1 against the ML random-effects model. The mean's 95% CI is Wald from the observed information (τ² at 0 is held there).
 * → { est, se, ci_lo, ci_hi, p, tau2, w, w_se, LRT, LRT_p, ll, ll0, est0, tau2_0, k, k_above }
 */
export function selectionModel(studies, { cut = 0.025 } = {}) {
  const k = studies.length;
  if (k < 4) return null;
  const nll = ([mu, t, om]) => -selLogLik(studies, mu, t * t, Math.exp(om), cut);
  const nll0 = ([mu, t]) => -selLogLik(studies, mu, t * t, 1, cut);
  const m0 = studies.reduce((s, x) => s + x.yi, 0) / k;
  const r0 = nelderMead(nll0, [m0, 0.3]), r = nelderMead(nll, [r0.x[0], r0.x[1] || 0.3, 0]);
  const [mu, t, om] = r.x, tau2 = t * t, w = Math.exp(om), atZero = tau2 < 1e-8;
  // the observed information on (μ, τ², w), as metafor reports it; τ² at the boundary is left out
  const g = atZero ? ([m, ww]) => -selLogLik(studies, m, 0, ww, cut) : ([m, tt, ww]) => -selLogLik(studies, m, Math.max(tt, 0), ww, cut);
  const x = atZero ? [mu, w] : [mu, tau2, w], inv = invSPD(hessian(g, x))?.inv;
  const se = inv ? Math.sqrt(inv[0][0]) : null, wse = inv ? Math.sqrt(inv[x.length - 1][x.length - 1]) : null;
  const LRT = Math.max(0, 2 * (r0.value - r.value));
  return { est: mu, se, ci_lo: se == null ? null : mu - Z * se, ci_hi: se == null ? null : mu + Z * se, p: se == null ? null : 2 * (1 - pnorm(Math.abs(mu / se))),
    tau2, w, w_se: wse, LRT, LRT_p: 1 - pchisq(LRT, 1), ll: -r.value, ll0: -r0.value, est0: r0.x[0], tau2_0: r0.x[1] ** 2, k,
    k_above: studies.filter(s => 1 - pnorm(s.yi / Math.sqrt(s.vi)) >= cut).length };
}
