// Recovering the numbers a standardized mean change needs when a trial does not print them (the Sham review's "maximal-data"
// sensitivity set, 27 Nov 2026; Cochrane Handbook 6.5.2): a baseline SD from the arm's own interval, standard error, t or p, from its
// change SD under the assumed pre–post correlation, from the pooled baseline SD of the same instrument across the included trials, or
// from its end-of-phase SD; a median with its quartiles and/or range turned into a mean and SD (Luo et al. 2018 mean, Shi et al. 2020 SD
// for five numbers, Wan et al. 2014 SD otherwise; lib/conversions.mjs). Every recovered value says how it was made. Pure:
// app/test/sd-recovery.test.mjs checks each rule against R (bench/sd-recovery/oracle.R).
import { qt } from './dist.mjs';
import { medianToMeanSd } from './median-conversions.mjs';

const NUM = '([−\\-–]?\\d+(?:\\.\\d+)?)';
const toNum = x => Number(String(x).replace(/[−–]/g, '-'));
const clean = t => String(t ?? '').replace(/≈/g, '').trim();
const g = x => String(Number(Number(x).toPrecision(6)));

/** SD from a 95% CI of a mean: √n (upper − lower) / (2q), q = 1.96 from n = 60, else t(0.975, n − 1) (Handbook 6.5.2.2, as lib/extraction-check.mjs). */
export function sdFromCi({ lo, hi, n }) {
  if (!(n >= 2) || !(lo < hi)) return null;
  const q = n >= 60 ? 1.96 : qt(0.975, n - 1), sd = Math.sqrt(n) * (hi - lo) / (2 * q);
  return { sd, derivation: `SD = √n × (upper − lower) / (2 × ${n >= 60 ? '1.96' : `t(0.975, ${n - 1}) = ${q.toFixed(4)}`}) = √${n} × (${hi} − ${lo}) / ${(2 * q).toFixed(4)} (Cochrane Handbook 6.5.2.2)` };
}
/** SD from a standard error of a mean: SE·√n (Cochrane Handbook 6.5.2.2). */
export const sdFromSe = (se, n) => se * Math.sqrt(n);
/** SD of a within-arm change from its paired t statistic: SE = |change|/|t|, SD = SE·√n (Handbook 6.5.2.3, one group). */
export function sdFromT({ diff, t, n }) {
  if (!(n > 1) || !Number.isFinite(diff) || !Number.isFinite(t) || t === 0) return null;
  return Math.abs(diff) * Math.sqrt(n) / Math.abs(t);
}
/** SD of a within-arm change from an exact two-sided p: t = t⁻¹(1 − p/2, n − 1), then sdFromT (a "p < x" bound is not used). */
export function sdFromP({ diff, p, n }) {
  if (!(p > 0 && p < 1) || !(n > 1)) return null;
  return sdFromT({ diff, t: qt(1 - p / 2, n - 1), n });
}
/** The baseline SD the change SD implies when the two time points share one SD σ: SD_change = σ √(2(1 − r)). */
export const baselineSdFromChange = (sdChange, r) => (r < 1 && sdChange > 0 ? sdChange / Math.sqrt(2 * (1 - r)) : null);
/** sqrt(Σ (n − 1) SD² / Σ (n − 1)) over { sd, n } groups (n > 1, SD > 0); null for none. */
export function pooledSd(groups) {
  const xs = groups.filter(x => x.sd > 0 && x.n > 1);
  if (!xs.length) return null;
  const num = xs.reduce((a, x) => a + (x.n - 1) * x.sd ** 2, 0), den = xs.reduce((a, x) => a + (x.n - 1), 0);
  return Math.sqrt(num / den);
}

/** A 95% CI written in a cell ("95% CI 1.2 to 3.4", "(1.2, 3.4)" under a CI dispersion field): { lo, hi } or null. */
export function ciOf(text, disp = '') {
  const t = clean(text);
  if (!/\bCI\b|confidence/i.test(t) && !/\bCI\b|confidence/i.test(disp)) return null;
  const m = new RegExp(`${NUM}\\s*(?:to|,|;|–|—|\\s-\\s|-(?=\\d))\\s*${NUM}`).exec(t.replace(/^.*?\bCI\b[:\s]*/i, ''));
  if (!m) return null;
  const lo = toNum(m[1]), hi = toNum(m[2]);
  return lo < hi ? { lo, hi } : null;
}
/** A t or exact p printed with a change ("t = 2.41", "t(11) = 2.41", "p = 0.03"): { t } or { p } or null. */
export function testStatOf(...texts) {
  for (const x of texts) {
    const t = clean(x);
    const tm = /\bt\s*(?:\(\s*\d+(?:\.\d+)?\s*\))?\s*=\s*([−\-–]?\d+(?:\.\d+)?)/.exec(t); if (tm) return { t: toNum(tm[1]) };
    const pm = /\bp\s*=\s*(0?\.\d+|1(?:\.0+)?)\b/i.exec(t); if (pm) return { p: Number(pm[1]) };
  }
  return null;
}
/**
 * The spread printed for a median: { q1, q3 } (IQR), { min, max } (range) or both, from the cell and the slot's dispersion field (`col`
 * baseline, end or change picks the field's segment for that column). A pair printed for the improvement is turned round (`flip`).
 */
export function spreadOf(text, disp = '', col = '') {
  const t = clean(text); if (!t || /^NR\b|^NA\b/.test(t) || /\bCI\b|\bCrI\b|credible|confidence/i.test(t)) return null;
  const segs = String(disp).split(';').map(x => x.trim()).filter(Boolean);
  const seg = segs.find(x => col && new RegExp(col, 'i').test(x)) ?? segs.find(x => !/baseline|\bend\b|change/i.test(x)) ?? '';
  const pair = s => { const m = new RegExp(`${NUM}\\s*(?:-|–|—|to|,)\\s*${NUM}`).exec(s); return m ? [toNum(m[1]), toNum(m[2])] : null; };
  const out = {};
  const iqrPart = /(?:IQR|interquartile range)[:\s]*([^;]*)/i.exec(t)?.[1], rangePart = /\brange[:\s]*([^;]*)/i.exec(t)?.[1];
  if (iqrPart != null) { const p = pair(iqrPart); if (p) [out.q1, out.q3] = p; }
  if (rangePart != null) { const p = pair(rangePart); if (p) [out.min, out.max] = p; }
  if (iqrPart == null && rangePart == null) {
    const p = pair(t); if (!p) return null;
    const iqrD = /IQR|interquartile/i.test(seg), rangeD = /\brange\b/i.test(seg);
    if (iqrD && !rangeD) [out.q1, out.q3] = p; else if (rangeD && !iqrD) [out.min, out.max] = p; else return null;
  }
  if (out.q1 != null && !(out.q3 >= out.q1)) return null;
  if (out.min != null && !(out.max >= out.min)) return null;
  if (out.q1 == null && out.min == null) return null;
  if (/of the improvement|of the reduction/i.test(t)) return { ...(out.q1 != null ? { q1: -out.q3, q3: -out.q1 } : {}), ...(out.min != null ? { min: -out.max, max: -out.min } : {}), flipped: true };
  return out;
}
/** A median and its spread as a mean and SD by `method` (lib/conversions.mjs medianToMeanSd), or null. */
export function convertMedian(median, spread, n, method = 'luo-shi') {
  if (!Number.isFinite(median) || !spread || !(Number.isInteger(n) && n >= 2)) return null;
  const r = medianToMeanSd({ n, median, min: spread.min, q1: spread.q1, q3: spread.q3, max: spread.max }, method);
  return r.error ? null : r;
}

/**
 * The baseline SD and mean change of one arm that the printed values do not give, by the first rule that applies:
 *   median arms: baseline median and spread converted (`method`), the change from the change median and spread converted or, failing that,
 *     converted end minus converted baseline; a median arm without a baseline spread takes the pooled SD (rule 4);
 *   mean arms (the change printed or end − baseline): the baseline SD from
 *     1 its own 95% CI (Handbook 6.5.2.2; an SE was already converted where n is known),
 *     2 the change SD printed, or from its SE, CI, t or exact p, over √(2(1 − r)),
 *     3 the end-of-phase SD,
 *     4 the pooled baseline SD of the same instrument (`pooled`: Map code → { sd, trials }).
 * `arm`: { n, location, change_used, baseline_mean, end_mean, change_mean, baseline_sd, end_sd, change_sd, instrument, cells: { baseline_mean,
 * baseline_sd, end_mean, end_sd, change_mean, change_sd, dispersion } }. Returns { change, b_sd, n, basis, rule, derivation } or { reason }.
 */
export function recoverArm(arm, { r = 0.5, pooled = new Map(), method = 'luo-shi', order = ['own-ci', 'change-sd', 'end-sd', 'pooled'] } = {}) {
  const n = arm.n, c = arm.cells || {}, disp = String(c.dispersion ?? '');
  if (!(n > 2)) return { reason: 'n of 2 or fewer, or not known' };
  const pool = () => { const p = arm.instrument ? pooled.get(arm.instrument) : null; return p?.sd > 0 ? p : null; };
  if (arm.location === 'median') {
    const nn = Math.round(n), bMed = arm.baseline_mean, bs = spreadOf(c.baseline_sd, disp, 'baseline');
    const b = bs ? convertMedian(bMed, bs, nn, method) : null;
    let change = null, how = '';
    const cs = spreadOf(c.change_sd, disp, 'change'), cMed = arm.change_mean;
    if (cs && Number.isFinite(cMed)) { const x = convertMedian(cMed, cs, nn, method); if (x) { change = x.mean; how = `change median converted (${x.method})`; } }
    if (change == null && b) {
      const es = spreadOf(c.end_sd, disp, 'end'), e = es ? convertMedian(arm.end_mean, es, nn, method) : null;
      if (e) { change = e.mean - b.mean; how = `converted end minus converted baseline (${e.method})`; }
    }
    if (change == null) return { reason: 'median without a convertible change (no change spread, no end spread)' };
    if (b) return { change, b_sd: b.sd, n, rule: 'median', basis: `median converted: ${b.method}`, derivation: `baseline ${b.derivation}; change: ${how}` };
    const p = pool();
    return p ? { change, b_sd: p.sd, n, rule: 'pooled', basis: `median change converted; baseline SD pooled from ${p.trials} trials on ${arm.instrument}`, derivation: how }
      : { reason: 'median without a baseline spread and no pooled SD for its instrument' };
  }
  if (arm.location !== 'mean' || !Number.isFinite(arm.change_used)) return { reason: 'no mean change' };
  const change = arm.change_used;
  for (const rule of order) {
    if (rule === 'own-ci') {
      const ci = ciOf(c.baseline_sd, /baseline/i.test(disp) || !/;/.test(disp) ? disp : '');
      if (ci) { const s = sdFromCi({ ...ci, n }); if (s) return { change, b_sd: s.sd, n, rule, basis: 'baseline SD from its 95% CI', derivation: s.derivation }; }
    }
    if (rule === 'change-sd') {
      let sdc = arm.change_sd > 0 ? arm.change_sd : null, how = 'change SD printed';
      if (sdc == null) { const ci = ciOf(c.change_sd, ''); if (ci) { const s = sdFromCi({ ...ci, n }); if (s) { sdc = s.sd; how = `change SD from its 95% CI (${s.derivation})`; } } }
      if (sdc == null) {
        const st = testStatOf(c.change_sd, c.change_mean);
        if (st?.t != null) { sdc = sdFromT({ diff: change, t: st.t, n }); how = `change SD from t = ${st.t}: |change|·√n/|t|`; }
        else if (st?.p != null) { sdc = sdFromP({ diff: change, p: st.p, n }); how = `change SD from p = ${st.p}: t = t⁻¹(1 − p/2, ${n - 1}), |change|·√n/t`; }
      }
      const b = sdc ? baselineSdFromChange(sdc, r) : null;
      if (b) return { change, b_sd: b, n, rule, basis: `baseline SD from the change SD at r = ${r}`, derivation: `${how} = ${g(sdc)}; baseline SD = ${g(sdc)}/√(2(1 − ${r})) = ${g(b)}` };
    }
    if (rule === 'end-sd' && arm.end_sd > 0) return { change, b_sd: arm.end_sd, n, rule, basis: 'end-of-phase SD for the baseline SD', derivation: `baseline SD = end SD ${g(arm.end_sd)}` };
    if (rule === 'pooled') { const p = pool(); if (p) return { change, b_sd: p.sd, n, rule, basis: `baseline SD pooled from ${p.trials} trials on ${arm.instrument}`, derivation: `sqrt(Σ(n − 1)SD²/Σ(n − 1)) = ${g(p.sd)}` }; }
  }
  return { reason: 'no baseline SD, change dispersion, end SD or pooled SD for its instrument' };
}
