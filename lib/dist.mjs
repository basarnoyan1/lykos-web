// Distribution functions in plain JavaScript (Numerical Recipes style series and
// continued fractions), used by the benches as an oracle independent of R.
import { lib_stats_special$lgamma as lgamma, lib_stats_special$pbeta as pbeta } from "../boot.mjs";
export { pbeta };
/** Regularised lower incomplete gamma P(a, x). */
export function pgammaP(a, x) {
  if (x <= 0) return 0;
  if (x < a + 1) { let ap = a, sum = 1 / a, del = sum; for (let n = 0; n < 1000; n++) { ap++; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-16) break; } return sum * Math.exp(-x + a * Math.log(x) - lgamma(a)); }
  let b = x + 1 - a, c = 1 / 1e-300, d = 1 / b, h = d;
  for (let i = 1; i < 1000; i++) { const an = -i * (i - a); b += 2; d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300; c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-16) break; }
  return 1 - Math.exp(-x + a * Math.log(x) - lgamma(a)) * h;
}
export const pchisq = (x, df) => pgammaP(df / 2, x / 2);
function bisect(f, lo, hi) { for (let i = 0; i < 300; i++) { const m = (lo + hi) / 2; if (f(m) < 0) lo = m; else hi = m; } return (lo + hi) / 2; }
export const qchisq = (p, df) => { let hi = Math.max(10, df * 4); while (pchisq(hi, df) < p) hi *= 2; return bisect(x => pchisq(x, df) - p, 0, hi); };
export const pt = (t, df) => { const x = df / (df + t * t), p = 0.5 * pbeta(x, df / 2, 0.5); return t > 0 ? 1 - p : p; };
export const qt = (p, df) => { if (p === 0.5) return 0; const s = p > 0.5 ? 1 : -1, q = p > 0.5 ? p : 1 - p; let hi = 10; while (pt(hi, df) < q) hi *= 2; return s * bisect(t => pt(t, df) - q, 0, hi); };
export const pnorm = z => 0.5 * (1 + (z >= 0 ? 1 : -1) * pgammaP(0.5, z * z / 2));
export const qnorm = p => { if (p === 0.5) return 0; const s = p > 0.5 ? 1 : -1, q = p > 0.5 ? p : 1 - p; return s * bisect(z => pnorm(z) - q, 0, 40); };
