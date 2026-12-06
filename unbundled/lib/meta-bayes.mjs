// Bayesian partial pooling of a multilevel meta-analysis (Sham retrospective item 15, 27 Nov 2026): the same model the primary analysis
// fits by REML (lib/meta-multilevel.mjs: outcomes in trials, optionally trials in classes, sampling errors V with the CHE working
// correlation when given), with a flat prior on the mean μ and independent half-normal priors on the standard deviations τ of each level.
//
// Exact on a grid, no sampling: with a flat prior on μ, p(τ | y) ∝ p(τ) · L_R(τ), where L_R is the restricted likelihood, and given τ the
// mean and every class's effect are normal (Henderson's mixed-model equations). The posterior is therefore a mixture of normals over the
// τ grid. Each level's grid is the midpoints of n equal steps over [0, s · 3.89], where s is the prior's scale (the half-normal
// leaves 1e-4 of its mass beyond); each point weighs prior density × likelihood. (Equal steps, not equal prior mass: the posterior often
// sits in the prior's tail, where an equal-mass grid has one cell from 2.3 s to infinity.)
//
// Cheap at any grid size: the marginal covariance of one trial is B + τ_t²·11ᵀ with B = V_j + τ_e²·I, and of one class the sum of its
// trials' blocks + τ_c²·11ᵀ. Each rank-one step is a Sherman–Morrison update of three numbers (1ᵀM⁻¹1, 1ᵀM⁻¹y, yᵀM⁻¹y) and a log
// determinant, so only B is factorised, once per τ_e. A 30³ grid on 150 outcomes takes well under a second.
//
// Checked against native metafor 5.2.1 (rma.mv with the variance components fixed at each grid point: REML log-likelihood, μ̂, SE, BLUPs)
// and a dense R implementation of the same mixture (bench/bayes-pooling/oracle.R, app/test/meta-bayes.test.mjs).
import { invSPD } from './meta-multilevel.mjs';

// ---- the normal distribution ----------------------------------------------------------------------------------------------------------
function erfc(x) {
  if (x < 0) return 2 - erfc(-x);
  if (x < 2) {
    let term = x, sum = x;
    for (let n = 1; n < 200 && term > 1e-17 * sum; n++) { term *= 2 * x * x / (2 * n + 1); sum += term; }
    return 1 - 2 / Math.sqrt(Math.PI) * Math.exp(-x * x) * sum;
  }
  if (x > 27) return 0;
  // continued fraction (Lentz)
  let f = x, C = x, D = 0;
  for (let n = 1; n < 300; n++) {
    const a = n / 2;
    D = x + a * D; D = D === 0 ? 1e-300 : 1 / D;
    C = x + a / C; if (C === 0) C = 1e-300;
    const d = C * D; f *= d; if (Math.abs(d - 1) < 1e-16) break;
  }
  return Math.exp(-x * x) / (f * Math.sqrt(Math.PI));
}
export const pnorm = z => 0.5 * erfc(-z / Math.SQRT2);
/** Φ⁻¹(p) by bisection then Newton (to 1e-14), enough for grid points and credible limits. */
export function qnorm(p) {
  if (!(p > 0 && p < 1)) return p === 0 ? -Infinity : p === 1 ? Infinity : NaN;
  let lo = -40, hi = 40;
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (pnorm(m) < p) lo = m; else hi = m; }
  let x = (lo + hi) / 2;
  for (let i = 0; i < 3; i++) { const d = Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI); if (d < 1e-300) break; x -= (pnorm(x) - p) / d; }
  return x;
}

export const GRID_TOP = 3.890591886413094;   // Φ⁻¹(1 − 1e-4 / 2): the half-normal's mass beyond s · GRID_TOP is 1e-4
/** The grid of one level: the midpoints of n equal steps over [0, s · GRID_TOP] and each one's log prior density (less a constant). */
export function halfNormalGrid(s, n) {
  const h = (s * GRID_TOP) / n, tau = Array.from({ length: n }, (_, i) => (i + 0.5) * h);
  return { tau, logPrior: tau.map(t => -(t * t) / (2 * s * s)), step: h };
}

/** Mixture of normals Σ wᵢ N(mᵢ, vᵢ): { mean, sd, lo, hi, median, pGt0, pAbove }; pAbove: [{ x, p }], P(θ > x) for each x of `above`
 *  (29 Nov 2026, the Sham analysis book: the posterior probability of a sham response above a clinically small SMCR). */
export function mixtureSummary(w, m, v, level = 0.95, above = []) {
  let mean = 0, second = 0;
  for (let i = 0; i < w.length; i++) { mean += w[i] * m[i]; second += w[i] * (v[i] + m[i] * m[i]); }
  const sd = Math.sqrt(Math.max(0, second - mean * mean));
  const cdf = x => { let s = 0; for (let i = 0; i < w.length; i++) if (w[i] > 0) s += w[i] * pnorm((x - m[i]) / Math.sqrt(v[i])); return s; };
  const tol = 1e-12 * Math.max(1, Math.abs(mean));
  const smooth = w.length >= 64 && sd > 0 && Number.isFinite(sd) && w.every((weight, i) => !(weight > 0) || v[i] > 0);
  const quant = p => {
    let lo = mean - 12 * sd - 1e-9, hi = mean + 12 * sd + 1e-9;
    let below = -Infinity, atOrAbove = Infinity;
    if (smooth && p > 0 && p < 1) {
      // A few secant steps locate the quantile. Only a comparison with the
      // full mixture CDF establishes a bound, including on a flat tail.
      let last = mean + qnorm(p) * sd, residual = cdf(last) - p;
      let next = last + sd / 32;
      for (let i = 0; i < 8 && next > lo && next < hi; i++) {
        const value = cdf(next) - p;
        if (value < 0) below = Math.max(below, next);
        else if (value >= 0) atOrAbove = Math.min(atOrAbove, next);
        const step = value * (next - last) / (value - residual);
        if (value === 0 || Math.abs(step) <= tol) {
          if (cdf(next - tol) < p) below = Math.max(below, next - tol);
          if (cdf(next + tol) >= p) atOrAbove = Math.min(atOrAbove, next + tol);
          break;
        }
        last = next;
        residual = value;
        next -= step;
      }
    }
    // Take the same bisection midpoints, including their rounding. Outside the
    // verified bracket the comparison is already known.
    for (let i = 0; i < 200 && hi - lo > tol; i++) {
      const x = (lo + hi) / 2;
      if (x <= below || (x < atOrAbove && cdf(x) < p)) lo = x;
      else hi = x;
    }
    return (lo + hi) / 2;
  };
  const a = (1 - level) / 2;
  return { mean, sd, lo: quant(a), hi: quant(1 - a), median: quant(0.5), pGt0: 1 - cdf(0), pAbove: above.map(x => ({ x, p: 1 - cdf(x) })) };
}

// ---- the grid's likelihood ------------------------------------------------------------------------------------------------------------
const groupsOf = keys => { const at = new Map(); keys.forEach((k, i) => { const key = String(k); if (!at.has(key)) at.set(key, []); at.get(key).push(i); }); return at; };
/** Sherman–Morrison for M + t·11ᵀ given s = (1ᵀM⁻¹1, 1ᵀM⁻¹y, yᵀM⁻¹y, log|M|). */
function rankOne([a, b, c, ld], t) {
  if (!(t > 0)) return [a, b, c, ld];
  const k = 1 + t * a, f = t / k;
  return [a - f * a * a, b - f * a * b, c - f * b * b, ld + Math.log(k)];
}

/**
 * The posterior of a multilevel pool on a grid.
 * yi, vi: effects and sampling variances; V: their sampling covariance (null: diagonal vi; else non-zero only within a trial);
 * trial: each row's trial; cls: each row's class (null: no class level); outcome: whether outcomes within a trial get their own level
 * (true as the primary analysis fits trial / es; a trial with one row then cannot tell its τ_e from its sampling error, as in REML).
 * prior: half-normal scales { class, trial, outcome } of the τs; n: grid points per level; above: thresholds x for P(μ > x) and P(θ_class > x).
 * Answers { mu, predict, classes: [{ level, k_trials, mean, sd, lo, hi, pGt0 }], tau: { class, trial, outcome }: { median, lo, hi },
 *   grid: { n, points, ess, maxWeight }, note }.
 */
export function bayesPool({ yi, vi, V = null, trial, cls = null, outcome = true, prior = {}, n = 24, level = 0.95, keepGrid = false, above = [] }) {
  const k = yi.length;
  if (!k) return null;
  const sC = prior.class ?? 0.5, sT = prior.trial ?? 0.5, sE = prior.outcome ?? 0.5;
  for (const [lv, sc] of [['class', sC], ['trial', sT], ['outcome', sE]]) if (!(sc > 0)) throw new Error(`the ${lv} prior's scale must be above 0`);
  const one = { tau: [0], logPrior: [0], step: 0 };
  const HE = outcome ? halfNormalGrid(sE, n) : one, HT = halfNormalGrid(sT, n), HC = cls ? halfNormalGrid(sC, n) : one;
  const gE = HE.tau, gT = HT.tau, gC = HC.tau;
  const trials = [...groupsOf(trial).values()];
  const classOfTrial = cls ? trials.map(ix => String(cls[ix[0]])) : null;
  if (cls) for (const ix of trials) if (ix.some(i => String(cls[i]) !== String(cls[ix[0]]))) throw new Error('a trial sits in two classes');
  const classKeys = cls ? [...new Set(classOfTrial)] : [];
  const trialsOfClass = classKeys.map(c => trials.map((_, j) => j).filter(j => classOfTrial[j] === c));
  const P = gE.length * gT.length * gC.length;
  // per point: ll, the mean's m and v, and per class (a_g, b_g) to solve the class effects
  const ll = new Float64Array(P), lp = new Float64Array(P), mM = new Float64Array(P), vM = new Float64Array(P);
  const classAB = cls ? new Float64Array(P * classKeys.length * 2) : null;
  const sub = (ix) => ix.map(i => ix.map(j => (V ? V[i][j] : i === j ? vi[i] : 0)));
  const subV = trials.map(sub);
  let p = 0;
  for (let ie = 0; ie < gE.length; ie++) {
    const te2 = gE[ie] ** 2;
    // each trial's B = V_j + τ_e² I: its three numbers and log determinant
    const T = trials.map((ix, j) => {
      const B = subV[j].map((r, a) => r.map((x, b) => (a === b ? x + te2 : x)));
      const inv = invSPD(B); if (!inv) throw new Error('a trial\'s sampling covariance is not positive definite');
      const Bi = inv.inv, y = ix.map(i => yi[i]);
      let a = 0, b = 0, c = 0;
      for (let r = 0; r < ix.length; r++) for (let s = 0; s < ix.length; s++) { a += Bi[r][s]; b += Bi[r][s] * y[s]; c += y[r] * Bi[r][s] * y[s]; }
      return [a, b, c, inv.logDet];
    });
    for (let it = 0; it < gT.length; it++) {
      const tt2 = gT[it] ** 2, S = T.map(t => rankOne(t, tt2));
      const G = cls ? trialsOfClass.map(js => js.reduce((acc, j) => [acc[0] + S[j][0], acc[1] + S[j][1], acc[2] + S[j][2], acc[3] + S[j][3]], [0, 0, 0, 0])) : null;
      for (let ic = 0; ic < gC.length; ic++, p++) {
        const tc2 = gC[ic] ** 2;
        let A = 0, Bv = 0, Cv = 0, LD = 0;
        for (const s of cls ? G.map(g => rankOne(g, tc2)) : S) { A += s[0]; Bv += s[1]; Cv += s[2]; LD += s[3]; }
        // REML: −½ [log|M| + log(1ᵀM⁻¹1) + yᵀM⁻¹y − (1ᵀM⁻¹y)² / 1ᵀM⁻¹1], less the constant (k − 1)·log 2π / 2
        ll[p] = -0.5 * (LD + Math.log(A) + Cv - Bv * Bv / A);
        lp[p] = HE.logPrior[ie] + HT.logPrior[it] + HC.logPrior[ic];
        mM[p] = Bv / A; vM[p] = 1 / A;
        if (cls) G.forEach((g, gi) => { classAB[(p * classKeys.length + gi) * 2] = g[0]; classAB[(p * classKeys.length + gi) * 2 + 1] = g[1]; });
      }
    }
  }
  let top = -Infinity; for (let i = 0; i < P; i++) if (ll[i] + lp[i] > top) top = ll[i] + lp[i];
  const w = new Float64Array(P); let sw = 0;
  for (let i = 0; i < P; i++) { w[i] = Math.exp(ll[i] + lp[i] - top); sw += w[i]; }
  let s2 = 0, wMax = 0; for (let i = 0; i < P; i++) { w[i] /= sw; s2 += w[i] * w[i]; if (w[i] > wMax) wMax = w[i]; }
  const at = i => ({ ie: Math.floor(i / (gT.length * gC.length)), it: Math.floor(i / gC.length) % gT.length, ic: i % gC.length });
  const mu = mixtureSummary(w, mM, vM, level, above);
  // a new trial's effect in a new class (a new outcome of it adds τ_e²): the predictive interval
  const vPred = Float64Array.from(vM, (v, i) => { const { ie, it, ic } = at(i); return v + gT[it] ** 2 + gC[ic] ** 2 + gE[ie] ** 2; });
  const predict = mixtureSummary(w, mM, vPred, level);
  // each class's effect μ + u_g given τ: Henderson's equations with the trial and outcome levels integrated out
  const classes = cls ? classKeys.map((c, gi) => {
    const m = new Float64Array(P), v = new Float64Array(P), G = classKeys.length;
    for (let i = 0; i < P; i++) {
      const tc2 = gC[at(i).ic] ** 2;
      // the system [[Σa, a_1 … a_G], [a_g, a_g + 1/τ²]] reduces: u_h given μ has precision a_h + 1/τ², so μ's precision is
      // Σ a_h − Σ a_h² / (a_h + 1/τ²) = Σ a_h / (1 + τ² a_h), the class-level marginal; u_g = (b_g − a_g μ) / (a_g + 1/τ²)
      let A = 0, Bv = 0;
      for (let h = 0; h < G; h++) { const a = classAB[(i * G + h) * 2], b = classAB[(i * G + h) * 2 + 1]; A += a / (1 + tc2 * a); Bv += b / (1 + tc2 * a); }
      const a = classAB[(i * G + gi) * 2], b = classAB[(i * G + gi) * 2 + 1], d = a + 1 / tc2;
      const muM = Bv / A, muV = 1 / A;
      // θ_g = μ + u_g = μ (1 − a/d) + b/d: its mean and variance (u_g | μ has variance 1/d)
      const f = 1 - a / d;
      m[i] = f * muM + b / d; v[i] = f * f * muV + 1 / d;
    }
    return { level: c, k_trials: trialsOfClass[gi].length, k_outcomes: trialsOfClass[gi].reduce((s, j) => s + trials[j].length, 0), ...mixtureSummary(w, m, v, level, above),
      ...(keepGrid ? { points: { m: [...m], v: [...v] } } : {}) };
  }) : [];
  // each τ's marginal: its mean, median and interval (each grid cell's mass spread evenly over its step); `top`: the mass in the last
  // cell, which says the prior's upper reach cut the posterior when it is not small
  const tails = [];
  const marg = (H, which, s, lv) => {
    const g = H.tau; if (g.length === 1) return null;
    const wm = new Float64Array(g.length); for (let i = 0; i < P; i++) wm[at(i)[which]] += w[i];
    const q = pr => { let acc = 0; for (let j = 0; j < g.length; j++) { if (acc + wm[j] >= pr && wm[j] > 0) return (j + (pr - acc) / wm[j]) * H.step; acc += wm[j]; } return g.length * H.step; };
    let mean = 0; for (let j = 0; j < g.length; j++) mean += wm[j] * g[j];
    if (wm[g.length - 1] > 0.01) tails.push(lv);
    return { prior_scale: s, mean, median: q(0.5), lo: q((1 - level) / 2), hi: q(1 - (1 - level) / 2), top: wm[g.length - 1] };
  };
  const tau = { class: marg(HC, 'ic', sC, 'class'), trial: marg(HT, 'it', sT, 'trial'), outcome: marg(HE, 'ie', sE, 'outcome') };
  const ess = 1 / s2;
  const note = `Bayesian partial pooling: flat prior on the mean; half-normal priors on τ (${[cls && `class ${sC}`, `trial ${sT}`, outcome && `outcome ${sE}`].filter(Boolean).join(', ')}); exact on a grid of ${P} points`
    + (wMax > 0.2 ? `; the grid is coarse for these data (one point holds ${Math.round(wMax * 100)}% of the posterior)` : '')
    + (tails.length ? `; the prior limits τ (${tails.join(', ')}): over 1% of the posterior is at its upper reach` : '');
  return { k_outcomes: k, k_trials: trials.length, mu, predict, classes, tau,
    grid: { n, points: P, ess, maxWeight: wMax }, note, ...(keepGrid ? { points: { gE, gT, gC, ll: [...ll], lp: [...lp], m: [...mM], v: [...vM], w: [...w] } } : {}) };
}
