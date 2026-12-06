// The exact binomial interval and the beta and log-gamma functions behind it, apart from lib/dta.mjs (which reads the store's screening)
// so a worker can compute with them (lib/change-worker.mjs). lib/dta.mjs exports them as before.
import { lib_stats_special$lgamma as lgamma, lib_stats_special$ibeta as ibeta } from "../boot.mjs";
export { lgamma, ibeta };
/** Beta quantile by bisection: I_x is monotone in x, so this cannot miss. */
export function qbeta(p, a, b) {
  let lo = 0, hi = 1;
  for (let i = 0; i < 200 && hi - lo > 1e-15; i++) {
    const mid = (lo + hi) / 2;
    if (ibeta(mid, a, b) < p) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}
/** Exact (Clopper–Pearson) interval for x of n. */
export function clopperPearson(x, n, level = 0.95) {
  if (!(n > 0)) return [NaN, NaN];
  const a = (1 - level) / 2;
  return [x === 0 ? 0 : qbeta(a, x, n - x + 1), x === n ? 1 : qbeta(1 - a, x + 1, n - x)];
}
