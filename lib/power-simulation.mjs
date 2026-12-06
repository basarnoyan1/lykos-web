// Conditional effect-level power. With fixed sampling variances and an intercept,
// adding theta to every outcome translates its CI by theta. One null refit thus
// evaluates the same two-sided test at every planning alternative in a draw.
import { model } from './meta-general.mjs';
import { robustPool } from './change-synthesis.mjs';
import { clopperPearson } from './beta-exact.mjs';
import { lib_stats_special$mulberry32 as mulberry32 } from "../boot.mjs";

const SEED = 729041;
export const POWER_DRAWS = 500;
function normalSampler(seed) {
  const random = mulberry32(seed);
  let spare;
  return () => {
    if (spare !== undefined) { const z = spare; spare = undefined; return z; }
    const radius = Math.sqrt(-2 * Math.log(1 - random())), angle = 2 * Math.PI * random();
    spare = radius * Math.sin(angle);
    return radius * Math.cos(angle);
  };
}

function trialRows(d) {
  return d.vi.map((vi, i) => ({ vi, yi: d.yi[i], trial: d.cluster[i] }));
}

function simulate(d, trial, heterogeneity, rho, draws) {
  const normal = normalSampler(SEED), rejected = d.theta.map(() => 0);
  const trialSd = Math.sqrt(heterogeneity.trial), outcomeSd = Math.sqrt(heterogeneity.outcome);
  const clusters = trial ? new Set(d.cluster).size : 0;
  const sd = d.vi.map(v => Math.sqrt(v)), independent = d.vi.map(v => Math.sqrt(v + heterogeneity.trial));
  let completed = 0, reduced = 0;
  for (let b = 0; b < draws; b++) {
    let lo, hi;
    if (trial) {
      const shared = Array.from({ length: clusters }, () => [trialSd * normal(), normal()]);
      for (const [i, row] of trial.entries()) {
        const [intercept, error] = shared[row.trial];
        row.yi = intercept + outcomeSd * normal() + sd[i] * (Math.sqrt(rho) * error + Math.sqrt(1 - rho) * normal());
      }
      const fit = robustPool(trial);
      lo = fit.ci_lo; hi = fit.ci_hi;
      if (fit.structure === 'trial (outcome level dropped)') reduced++;
    } else {
      const fit = model(independent.map(s => s * normal()), d.vi, { method: d.method, test: d.test });
      lo = fit?.ci_lb[0]; hi = fit?.ci_ub[0];
    }
    if (!Number.isFinite(lo) || !Number.isFinite(hi) || !(hi > lo)) continue;
    completed++;
    d.theta.forEach((theta, i) => { if (lo + theta > 0 || hi + theta < 0) rejected[i]++; });
  }
  return { rho, completed, draws, reduced, seed: SEED, points: completed ? rejected.map((count, i) => ({
    effect: d.values[i], count, power: count / completed, ci: clopperPearson(count, completed),
  })) : [] };
}

export function simulatePower(d, draws = POWER_DRAWS) {
  const trial = d.test === 'CR2' ? trialRows(d) : null;
  const fit = trial && robustPool(trial);
  if (trial && (!Number.isFinite(fit.df) || !Number.isFinite(fit.sigma2_trial))) return { reason: 'The observed trial REML and CR2 fit did not supply the required variance components.' };
  const heterogeneity = { trial: trial ? fit.sigma2_trial : d.tau2, outcome: fit?.sigma2_outcome ?? 0 };
  const rhos = trial && new Set(d.cluster).size < trial.length ? [0, 0.5] : [0];
  return { heterogeneity, scenarios: rhos.map(rho => simulate(d, trial, heterogeneity, rho, draws)) };
}
