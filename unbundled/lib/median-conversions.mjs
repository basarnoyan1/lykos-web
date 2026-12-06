// The median-to-mean conversions of lib/conversions.mjs (Wan et al. 2014; Luo et al. 2018 mean with Shi et al. 2020 SD), kept in a module
// of their own that imports only lib/dist.mjs, so the synthesis worker (lib/sd-recovery.mjs) can use them without the extraction modules.
// lib/conversions.mjs re-exports them; its header names the sources. Pure.
import { qnorm } from './dist.mjs';

const xi = n => 2 * qnorm((n - 0.375) / (n + 0.25));
const eta = n => 2 * qnorm((0.75 * n - 0.125) / (n + 0.25));
const g = x => String(Number(Number(x).toPrecision(6)));

/** Mean and SD from a median with its range and/or quartiles. `n` the sample size; supply min and max, q1 and q3, or all. */
export function wanMeanSd({ n, min, q1, median, q3, max }) {
  const has = v => Number.isFinite(v);
  if (!(Number.isInteger(n) && n >= 2)) return { error: 'The arm needs its n (2 or more)' };
  if (!has(median)) return { error: 'Enter the median' };
  const range = has(min) && has(max), iqr = has(q1) && has(q3);
  if (!range && !iqr) return { error: 'Enter the range, the quartiles, or both' };
  if (range && !(min <= (iqr ? q1 : median) && (iqr ? q3 : median) <= max && min <= median && median <= max)) return { error: 'The values must run from minimum to maximum' };
  if (iqr && !(q1 <= median && median <= q3)) return { error: 'The values must run from Q1 to Q3' };
  let mean, sd, scenario, text;
  if (range && iqr) {
    mean = (min + 2 * q1 + 2 * median + 2 * q3 + max) / 8; sd = (max - min) / (2 * xi(n)) + (q3 - q1) / (2 * eta(n));
    scenario = 'S3'; text = `mean = (min + 2·Q1 + 2·median + 2·Q3 + max)/8 = ${g(mean)}; SD = (max − min)/(2ξ(n)) + (Q3 − Q1)/(2η(n)) = ${g(sd)}`;
  } else if (range) {
    mean = (min + 2 * median + max) / 4; sd = (max - min) / xi(n);
    scenario = 'S1'; text = `mean = (min + 2·median + max)/4 = ${g(mean)}; SD = (max − min)/ξ(n) = ${g(sd)}`;
  } else {
    mean = (q1 + median + q3) / 3; sd = (q3 - q1) / eta(n);
    scenario = 'S2'; text = `mean = (Q1 + median + Q3)/3 = ${g(mean)}; SD = (Q3 − Q1)/η(n) = ${g(sd)}`;
  }
  const method = `Wan et al. 2014, ${scenario}`, inputs = { n, min, q1, median, q3, max };
  return { mean, sd, converted: true, method, inputs, derivation: `Converted, ${method}, n = ${n}: ${text}; ξ(n) = 2Φ⁻¹((n − 0.375)/(n + 0.25)), η(n) = 2Φ⁻¹((0.75n − 0.125)/(n + 0.25))` };
}

export const CONVERSION_METHODS = [['wan', 'Wan et al. 2014'], ['luo-shi', 'Luo et al. 2018 mean, Shi et al. 2020 SD']];

/** Luo et al. 2018 mean from the range (S1), the quartiles (S2) or all five numbers (S3). */
export function luoMean({ n, min, q1, median, q3, max }, scenario) {
  if (scenario === 'S1') { const w = 4 / (4 + n ** 0.75); return w * (min + max) / 2 + (1 - w) * median; }
  if (scenario === 'S2') { const w = 0.7 + 0.39 / n; return w * (q1 + q3) / 2 + (1 - w) * median; }
  const w1 = 2.2 / (2.2 + n ** 0.75), w2 = 0.7 - 0.72 / n ** 0.55;
  return w1 * (min + max) / 2 + w2 * (q1 + q3) / 2 + (1 - w1 - w2) * median;
}

/** Shi et al. 2020 SD from the five-number summary: a weighted mean of the range and quartile estimators, weight 1/(1 + 0.07n^0.6) on the range. */
export function shiSd({ n, min, q1, q3, max }) {
  const w = 1 / (1 + 0.07 * n ** 0.6);
  return w * (max - min) / xi(n) + (1 - w) * (q3 - q1) / eta(n);
}

/** Mean and SD from a median with range and/or quartiles by `method` ('wan' or 'luo-shi'); the result is flagged converted with its method and inputs. */
export function medianToMeanSd(inp, method = 'wan') {
  const base = wanMeanSd(inp);
  if (base.error || method === 'wan') return base;
  if (method !== 'luo-shi') return { error: 'Unknown method' };
  const scenario = base.method.slice(-2), { n } = inp;
  const mean = luoMean(inp, scenario);
  const sd = scenario === 'S3' ? shiSd(inp) : base.sd;
  const meanText = scenario === 'S1' ? 'w·(min + max)/2 + (1 − w)·median, w = 4/(4 + n^0.75)' : scenario === 'S2' ? 'w·(Q1 + Q3)/2 + (1 − w)·median, w = 0.7 + 0.39/n'
    : 'w₁·(min + max)/2 + w₂·(Q1 + Q3)/2 + (1 − w₁ − w₂)·median, w₁ = 2.2/(2.2 + n^0.75), w₂ = 0.7 − 0.72/n^0.55';
  const sdText = scenario === 'S3' ? 'SD = w·(max − min)/ξ(n) + (1 − w)·(Q3 − Q1)/η(n), w = 1/(1 + 0.07n^0.6) (Shi et al. 2020)' : `SD as Wan et al. 2014, ${scenario} (Shi et al. 2020 changes only the five-number case)`;
  const label = `Luo et al. 2018 mean, ${scenario === 'S3' ? 'Shi et al. 2020' : 'Wan et al. 2014'} SD, ${scenario}`;
  return { mean, sd, converted: true, method: label, inputs: base.inputs, derivation: `Converted, ${label}, n = ${n}: mean = ${meanText} = ${g(mean)}; ${sdText} = ${g(sd)}; ξ(n) = 2Φ⁻¹((n − 0.375)/(n + 0.25)), η(n) = 2Φ⁻¹((0.75n − 0.125)/(n + 0.25))` };
}
