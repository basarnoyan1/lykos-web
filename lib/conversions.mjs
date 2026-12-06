// Effect-size conversions. Every value returned is flagged converted, carries the method that produced it and the
// inputs it came from, so that a derived number is never mistaken for a reported one (plan G6, I4); the same
// `derivation` text goes with a value written to Extraction.
//   SE or 95% CI of a mean to SD        Cochrane Handbook 6.5.2.2 (lib/extraction-check.mjs, the formula the extraction
//                                       assistant already uses): SD = SE·√n, or √n(upper − lower)/(2q), q = 1.96 from n = 60, else t(0.975, n − 1).
//   Median with range or quartiles to   Wan, Wang, Liu and Tong 2014, BMC Med Res Methodol 14:135: from (min, median, max),
//   mean and SD                         (Q1, median, Q3) or all five, and n, assuming approximately normal data. Or the mean of Luo,
//                                       Wan, Liu and Tong 2018 (Stat Methods Med Res 27:1785, weights of the three cases as the metaBLUE
//                                       package and metafor's conv.fivenum give them) with the standard deviation of Shi, Luo, Weng,
//                                       Zeng, Lin, Chu and Tong 2020 (Res Synth Methods 11:641, five-number case, weight 1/(1 + 0.07n^0.6),
//                                       formula (10) of the paper). Shi's paper changes the five-number SD only, so the range and the
//                                       quartile cases keep Wan's SD, and say so.
//   2×2 counts to OR or RR              the usual estimates, 0.5 added to every cell when a cell is zero.
// The estimators are checked by simulation for bias (bench/extras, bench/conversions) and against metafor's conv.fivenum and metaBLUE.
import { qnorm } from './dist.mjs';
import { sdFrom } from './extraction-check.mjs';

export { wanMeanSd, CONVERSION_METHODS, luoMean, shiSd, medianToMeanSd } from './median-conversions.mjs';
const g = x => String(Number(Number(x).toPrecision(6)));

/** SD from a standard error or a 95% CI text ("1.2 to 3.4"), through the extraction assistant's own formula. */
export function sdFromSummary(text, n) {
  const r = sdFrom(text, n);
  return r.error ? r : { sd: r.value, converted: true, method: 'Cochrane Handbook 6.5.2.2', inputs: { text: String(text).trim(), n }, derivation: `Converted, ${r.derivation}` };
}

/** OR or RR (with a 95% CI) from a 2×2 table of events and non-events per arm; 0.5 added to every cell if any is zero. */
export function countsToEffect({ a, b, c, d, measure = 'OR' }) {
  if (![a, b, c, d].every(x => Number.isFinite(x) && x >= 0)) return { error: 'Enter four counts' };
  const cc = [a, b, c, d].some(x => x === 0) ? 0.5 : 0, [A, B, C, D] = [a + cc, b + cc, c + cc, d + cc];
  const or = measure === 'OR', est = or ? (A * D) / (B * C) : (A / (A + B)) / (C / (C + D));
  const se = or ? Math.sqrt(1 / A + 1 / B + 1 / C + 1 / D) : Math.sqrt(1 / A - 1 / (A + B) + 1 / C - 1 / (C + D)), z = qnorm(0.975), l = Math.log(est);
  const method = `2×2 counts to ${measure}${cc ? ', 0.5 added to every cell' : ''}`;
  return { estimate: est, lo: Math.exp(l - z * se), hi: Math.exp(l + z * se), logEstimate: l, se, converted: true, method, inputs: { a, b, c, d }, derivation: `Converted, ${method}: ${measure} = ${g(est)}, 95% CI ${g(Math.exp(l - z * se))} to ${g(Math.exp(l + z * se))} (events treated ${a}, not ${b}; control ${c}, not ${d})` };
}
