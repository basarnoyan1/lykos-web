// A Lykos Report's ledger (docs/Lykos_Reports.md; first used for the Sham analysis book, 29 Nov 2026): every test of a project's analyses
// listed once, then multiplicity (Holm and Benjamini-Hochberg within each family, Benjamini-Hochberg over the ledger), significance and a
// publication grade with its reasons. The grade is a reading aid for authors, never a verdict: it says how much a result can carry.
//
// A row: { family, analysis, status: 'registered' | 'post hoc', est, lo, hi, null (the null value: 0, or 1 for a ratio or odds ratio),
//   p (the p the review judges on, e.g. CR2), p_perm, p_model, p_adj_src (an adjusted p the analysis gave itself, e.g. Holm over its pairs),
//   df, k ("trials/outcomes/participants" or "n trials"), measure ('bayes' with post = P(θ > 0)), main (a headline the authors may carry),
//   cap ('amber' or 'red', with capWhy: a reason the numbers cannot show, such as an artefact) }.
// Significant: p < alpha; without p, the CI excludes the null; Bayesian, P(θ > 0) above 1 − alpha or below alpha. Benchmarks (a proportion or
// rate with no null) are not tests: grade 'benchmark' unless main.

import { lib_dates$plural as plural } from "../boot.mjs";

/** Holm's step-down adjusted p values, in the input's order (as R's p.adjust(p, "holm")); null stays null. */
export function holm(ps) {
  const ix = ps.map((p, i) => [p, i]).filter(([p]) => p != null && Number.isFinite(p)).sort((a, b) => a[0] - b[0]), m = ix.length, out = ps.map(() => null);
  let run = 0;
  ix.forEach(([p, i], r) => { run = Math.max(run, Math.min(1, (m - r) * p)); out[i] = run; });
  return out;
}
/** Benjamini-Hochberg adjusted p values, in the input's order (as R's p.adjust(p, "BH")); null stays null. */
export function bh(ps) {
  const ix = ps.map((p, i) => [p, i]).filter(([p]) => p != null && Number.isFinite(p)).sort((a, b) => b[0] - a[0]), m = ix.length, out = ps.map(() => null);
  let run = 1;
  ix.forEach(([p, i], r) => { run = Math.min(run, Math.min(1, (m / (m - r)) * p)); out[i] = run; });
  return out;
}
const trialsOf = k => { const m = String(k ?? '').match(/^(\d+)/); return m ? Number(m[1]) : null; };

/** Is the row significant, and on what: { significant, on, modelOnly }. */
export function significanceOf(r, alpha = 0.05) {
  if (r.measure === 'bayes') { const s = r.post != null && (r.post > 1 - alpha || r.post < alpha); return { significant: s, on: s ? 'posterior probability' : '', modelOnly: false }; }
  if (r.p != null && Number.isFinite(r.p)) {
    if (r.p < alpha) return { significant: true, on: 'p', modelOnly: false };
    return { significant: false, on: '', modelOnly: r.p_model != null && r.p_model < alpha };
  }
  const nul = r.null ?? 0;
  if (r.lo != null && r.hi != null && !['percent', 'rate'].includes(r.measure)) { const s = r.lo > nul || r.hi < nul; return { significant: s, on: s ? 'CI' : '', modelOnly: false }; }
  return { significant: false, on: '', modelOnly: false };
}

/** The grade of one row with its reasons ({ grade, reasons }; a row's own `why` is the author's note and is left alone): 'green' | 'amber' | 'red' | 'benchmark' | null (not significant). */
export function gradeOf(r, alpha = 0.05) {
    if (['percent', 'rate'].includes(r.measure) && r.p == null) return { grade: r.main ? 'green' : 'benchmark', reasons: ['descriptive estimate without a test'] };
  if (!r.significant && !r.modelOnly) return { grade: null, reasons: [] };
  const red = [], amber = [];
  if (r.modelOnly) red.push('significant on the model-based test only, not the cluster-robust one');
  if (r.df != null && r.df < 4) red.push(`rests on ${r.df.toFixed(1)} CR2 df (below 4)`);
  if (r.p_adj_src != null && r.p_adj_src >= alpha) red.push(`not significant after the analysis's own adjustment (p ${fmtP(r.p_adj_src)})`);
  if (r.holm != null && r.holm >= alpha && r.familySize > 1) (r.status === 'registered' ? amber : red).push(`not significant after Holm over its ${r.familySize} tests (p ${fmtP(r.holm)})`);
  if (r.p_perm != null && r.p_perm >= alpha) red.push(`permutation p ${fmtP(r.p_perm)}`);
  const t = trialsOf(r.k); if (t != null && t < 3) red.push(plural(t, 'trial'));
  if (r.status !== 'registered') amber.push('post hoc, not in the registered plan');
  if (r.cap === 'red') red.push(r.capWhy || 'judged fragile'); else if (r.cap === 'amber') amber.push(r.capWhy || 'supporting, not headline');
  if (!r.main) amber.push('supporting analysis');
  if (red.length) return { grade: 'red', reasons: [...red, ...amber.filter(a => a !== 'supporting analysis')] };
  if (amber.length) return { grade: 'amber', reasons: amber };
  return { grade: 'green', reasons: ['cluster-robust p, survives Holm in its family'] };
}
export const fmtP = p => (p == null || !Number.isFinite(p) ? '' : p < 0.001 ? '<0.001' : p.toFixed(3));

/** The ledger: rows with significance, family multiplicity, grades; totals by grade and by family. `reestimates`: families whose rows
 *  re-estimate one quantity (sensitivity sets, leave-outs, other model structures): robustness checks, not separate hypotheses, so they are
 *  neither adjusted within the family nor counted in the ledger-wide BH. */
export function gradeLedger(rows0, { alpha = 0.05, reestimates = [], ...meta } = {}) {
  const re = new Set(reestimates);
  const rows = rows0.map((r, i) => ({ i, ...r, ...significanceOf(r, alpha) }));
  const fam = new Map(); for (const r of rows) { if (!fam.has(r.family)) fam.set(r.family, []); fam.get(r.family).push(r); }
  for (const [name, list] of fam) {
    if (re.has(name)) { list.forEach(r => { r.holm = null; r.bh = null; r.familySize = list.length; r.reestimate = true; }); continue; }
    const ps = list.map(r => (r.measure === 'bayes' ? null : r.p ?? null)), h = holm(ps), b = bh(ps), m = ps.filter(p => p != null).length;
    list.forEach((r, j) => { r.holm = h[j]; r.bh = b[j]; r.familySize = m; });
  }
  const q = bh(rows.map(r => (r.measure === 'bayes' || r.reestimate ? null : r.p ?? null))); rows.forEach((r, j) => { r.bhAll = q[j]; });
  for (const r of rows) Object.assign(r, gradeOf(r, alpha));
  const grades = {}; for (const r of rows) if (r.grade) grades[r.grade] = (grades[r.grade] || 0) + 1;
  const families = [...fam].map(([family, list]) => ({ family, tests: list.filter(r => !['percent', 'rate'].includes(r.measure) && (r.p != null || r.measure === 'bayes' || r.lo != null)).length, benchmarks: list.filter(r => ['percent', 'rate'].includes(r.measure)).length, significant: list.filter(r => r.significant).length,
    afterHolm: re.has(family) ? null : list.filter(r => r.significant && (r.holm == null || r.holm < alpha)).length, reestimate: re.has(family) }));
  return { ...meta, alpha, rows, grades, families };
}
