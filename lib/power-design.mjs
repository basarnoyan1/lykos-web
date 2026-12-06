// The design behind an overall test. Default planning alternatives are on the named scale.
import { lib_effect_measures$MEASURES as MEASURES } from "../boot.mjs";

export const STANDARD_EFFECTS = Object.freeze([0, 0.1, 0.2, 0.35, 0.5]);
const validVariance = v => Number.isFinite(v) && v >= 0;
const finitePositive = v => Number.isFinite(v) && v > 0;
const grid = (unit, values, transform = x => x) => ({ unit, values, theta: values.map(transform) });

function pooledEffects(a) {
  const measure = MEASURES.find(m => m.id === a.measure);
  if (measure?.ratio) return grid(measure.short || a.measure, [1, 1.1, 1.25, 1.5, 2], Math.log);
  if (['SMD', 'SMD-report', 'SMCR', 'SMCC'].includes(a.measure)) return grid(a.measure.replace('-report', ''), STANDARD_EFFECTS);
  if (a.measure === 'COR') return grid('Correlation', STANDARD_EFFECTS, Math.atanh);
  if (a.measure === 'RD') return grid('Risk difference', [0, 0.01, 0.025, 0.05, 0.1]);
  if (a.measure === 'MD' && Array.isArray(a.values) && a.values.length === a.k) {
    let ss = 0, df = 0;
    for (const row of a.values) {
      if (!Array.isArray(row)) return null;
      for (const [sd, n] of [[row[1], row[2]], [row[4], row[5]]]) {
        if (!validVariance(sd) || !Number.isInteger(n) || n < 2) return null;
        ss += sd ** 2 * (n - 1);
        df += n - 1;
      }
    }
    if (ss > 0) return grid('Mean difference (within-arm SDs)', STANDARD_EFFECTS, x => x * Math.sqrt(ss / df));
  }
  return null;
}

export function pooledPowerDesign(a) {
  const title = 'Overall pooled effect';
  const missing = reason => ({ title, reason });
  if (a.totals === false) return missing('This analysis reports individual studies only.');
  if (!['EE', 'REML', 'DL'].includes(a.method)) return missing(`A power model for the ${a.method || 'unrecorded'} estimator is unavailable.`);
  if (a.measure === 'PR' || a.measure === 'PFT' || a.measure === 'MN') return missing('Specify a meaningful null value and alternatives for this single-group outcome.');
  const test = a.settings?.ci ?? a.test;
  if (!['knha', 'z'].includes(test) || (a.settings?.level ?? 95) !== 95) return missing('This check requires a recorded two-sided 95% z or Hartung–Knapp test.');
  if (a.method === 'EE' && test !== 'z') return missing('The common-effect calculator requires a z test.');
  if ((a.dependence && a.dependence !== 'one arm per study') || a.sigma2?.length) return missing('This fit requires a clustered power model.');
  if (!Array.isArray(a.papers) || a.papers.length !== a.k || a.papers.some(id => !id)) return missing('The result needs a study identifier for every fitted row.');
  if (new Set(a.papers).size !== a.k) return missing('Repeated study identifiers require a model for dependence between estimates.');
  if (a.k < 2 || !Array.isArray(a.vi) || a.vi.length !== a.k || !a.vi.every(finitePositive)) return missing('The result needs positive sampling variances for at least two independent studies.');
  if (a.method !== 'EE' && !validVariance(a.tau2)) return missing('The fitted between-study variance is missing.');
  const effects = pooledEffects(a);
  if (!effects) return missing('The result needs a planning difference on its outcome scale.');
  const tau2 = a.method === 'EE' ? 0 : a.tau2;
  return { title, ...effects, method: a.method, test, vi: a.vi, tau2,
    description: `${a.k} independent studies. ${a.method}, ${test === 'z' ? 'z test' : 'Hartung–Knapp t test'}. Sampling variances fixed at their recorded values.` };
}

// Bonett's heteroscedastic baseline-standardized change (metafor SMCRH, vtype LS).
// Prefer the endpoint SD and the same pre/post r as the ordinary SMCR fit.
// A reported change SD directly supplies the variance of the difference.
export function smcrhVariance(row) {
  const { n, baseline_sd: b, end_sd: e, change_sd: d, r_prim: r, yi } = row;
  if (!Number.isInteger(n) || n < 3 || !finitePositive(b) || !Number.isFinite(yi)) return null;
  let relative;
  if (validVariance(e) && Number.isFinite(r) && Math.abs(r) <= 1) relative = (1 - e / b) ** 2 + 2 * (e / b) * (1 - r);
  else if (validVariance(d)) relative = (d / b) ** 2;
  else return null;
  const v = (relative + yi ** 2 / 2) / (n - 1);
  return finitePositive(v) ? v : null;
}

export function changePowerDesigns(rows, minTrials = 3) {
  const withH = rows.map(r => ({ ...r, vh: smcrhVariance(r) }));
  const eligible = withH.filter(r => r.vh != null);
  const endpoints = eligible.filter(r => validVariance(r.end_sd) && Number.isFinite(r.r_prim) && Math.abs(r.r_prim) <= 1);
  // Match both estimators on endpoint-SD outcomes when that design is estimable.
  // Where it is not, reported change SDs can supply the missing paired dispersion.
  const useEndpoints = new Set(endpoints.map(r => r.trial)).size >= Math.max(3, minTrials);
  const matched = useEndpoints ? endpoints : eligible;
  function design(title, set, variance, detail) {
    const ids = new Map();
    const cluster = set.map(r => {
      if (!ids.has(r.trial)) ids.set(r.trial, ids.size);
      return ids.get(r.trial);
    });
    if (set.some(r => r.trial == null || r.trial === '')) return { title, reason: 'A trial identifier is missing.' };
    if (ids.size < Math.max(3, minTrials)) return { title, reason: `${detail} ${ids.size} eligible trials. At least ${Math.max(3, minTrials)} are required.` };
    if (set.some(r => !finitePositive(r[variance]) || !Number.isFinite(r.yi))) return { title, reason: 'Each outcome needs a finite effect and a positive sampling variance.' };
    const assumed = set.filter(r => r.r_source?.startsWith('imputed'));
    const prepost = assumed.length ? ` Pre/post correlation imputed for ${assumed.length} outcomes (${[...new Set(assumed.map(r => r.r_prim))].join(', ')}).` : '';
    return { title, ...grid('Baseline SDs', STANDARD_EFFECTS), method: 'REML', test: 'CR2', cluster, vi: set.map(r => r[variance]), yi: set.map(r => r.yi),
      description: `${set.length} outcomes in ${ids.size} independent trials. ${detail}${prepost}` };
  }
  const missing = rows.length - matched.length;
  const rule = useEndpoints ? 'Endpoint SD and pre/post correlation required.' : 'Endpoint SD and pre/post correlation, or change SD, required.';
  const detail = `${rule} ${missing} of ${rows.length} primary outcomes excluded.`;
  const result = [design('SMCR', rows, 'vi', 'Equal pre/post variances.')];
  if (missing && matched.length) result.push(design('SMCR on matched outcomes', matched, 'vi', detail));
  result.push(design('SMCRH on matched outcomes', matched, 'vh', detail));
  return result;
}
