// Quantiles as R's quantile() computes them by default (type 7): the p-th quantile of n sorted values sits at h = (n - 1) p, between the
// values at floor(h) and floor(h) + 1, interpolated linearly. Read by lib/describe.mjs (a patient table's median and IQR) and the query
// layer's median, q1, q3 and iqr (lib/project-query.mjs).
/** The p-th quantile (0 ≤ p ≤ 1) of `sorted` (ascending numbers), R type 7; NaN for no values. */
export function quantile(sorted, p) {
  const n = sorted.length;
  if (!n) return NaN;
  if (n === 1) return sorted[0];
  const h = (n - 1) * p;
  const lo = Math.floor(h);
  const hi = Math.min(lo + 1, n - 1);
  return sorted[lo] + (h - lo) * (sorted[hi] - sorted[lo]);
}
