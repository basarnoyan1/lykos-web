// Make a figure's Meta-regression, in the app only (plan §4.15j, "Meta-regression"; the owner, 19 Nov 2026: "also allow metaregression
// analyses please"): an effect with its precision (an SE, or its 95% CI limits read as an SE), regressed on one moderator, a number or a
// category, by lib/meta-general.mjs model: metafor's rma(yi, vi, mods, method = "REML", test = "knha" or "z"), equal to metafor 5.2.1 to
// 1e-9 on dat.bcg (app/test/figure-metareg.test.mjs). A category is coded as R codes a factor: its levels in order, the first the reference.
// Its coefficients, the test of the moderator, the residual heterogeneity and R² stand on the page; a number's bubble plot (each point's
// area in proportion to its weight, the fitted line and its 95% band); Download gives the coefficients. The summary page never registers it.
import { tableModel } from './results-figure-kinds.mjs';
import { model } from './meta-general.mjs';
import { chartSvg } from './output-render.mjs';
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_html$sanitizeSvg as sanitizeSvg } from "../boot.mjs";

const Z = 1.959963984540054;
const col = (table, label) => table.columns.find(c => c.label === label) || null;
const level = v => { const t = String(v ?? '').trim(); return t && !/^(nr|na|n\/a|not reported)$/i.test(t) && !/;\s*\S/.test(t) ? t : null; };
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const f = (v, d = 3) => (v == null || !Number.isFinite(v) ? '—' : (Math.round(v * 10 ** d) / 10 ** d).toFixed(d).replace('-', '−'));
const pv = p => (p == null || !Number.isFinite(p) ? '—' : p < 0.001 ? '<0.001' : p.toFixed(3));
const plural = (n, u) => `${n} ${n === 1 ? u : u.endsWith('y') ? `${u.slice(0, -1)}ies` : `${u}s`}`;
const lowerFirst = s => (/^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);

const FIELDS = [
  { key: 'y', head: 'Effect', type: 'number', prefer: [/smcr|smd|^yi$|log ?(rr|or|hr)|effect|estimate/i, /change mean|mean change/i] },
  { key: 'se', head: 'Standard error', type: 'number', none: 'From the limits', strict: true, prefer: [/^se$|standard error|\bse\b/i] },
  { key: 'lo', head: 'Lower limit', type: 'number', none: 'None', strict: true, prefer: [/lower|ci low|^lo\b/i] },
  { key: 'hi', head: 'Upper limit', type: 'number', none: 'None', strict: true, prefer: [/upper|ci high|^hi\b/i] },
  { key: 'mod', head: 'Moderator', type: 'any', prefer: [/length|weeks|dose|year|age|duration/i, /design|class|modality|blind|type/i] },
  { key: 'test', head: 'Test', choices: [['knha', 'Knapp–Hartung (t, F)'], ['z', 'z (Wald, chi-square)']] },
];

/** The rows a meta-regression takes: each its effect, variance and moderator; and what was left out, by reason. */
export function metaregRows(table, rows, { Y, SE, L, H, M }) {
  const out = [], left = { precision: 0, outside: 0, moderator: 0, several: 0 };
  for (const r of rows) {
    const y = num(r.cells[Y.id]); if (y == null) { left.precision++; continue; }
    let se = SE ? num(r.cells[SE.id]) : null;
    if (se == null && L && H) {
      const lo = num(r.cells[L.id]), hi = num(r.cells[H.id]);
      if (lo == null || hi == null || !(hi > lo)) { left.precision++; continue; }
      if (y < lo - 1e-9 || y > hi + 1e-9) { left.outside++; continue; }   // an estimate outside its own limits is not that estimate's interval
      se = (hi - lo) / (2 * Z);
    }
    if (!(se > 0)) { left.precision++; continue; }
    const raw = r.cells[M.id];
    if (M.type === 'number') { const x = num(raw); if (x == null) { left.moderator++; continue; } out.push({ r, y, vi: se * se, x }); continue; }
    if (/;\s*\S/.test(String(raw ?? ''))) { left.several++; continue; }
    const g = level(raw); if (g == null) { left.moderator++; continue; }
    out.push({ r, y, vi: se * se, x: g });
  }
  return { list: out, left };
}

function metareg(table, rows, ch, C) {
  const Y = C(ch.y), SE = C(ch.se), L = C(ch.lo), H = C(ch.hi), M = C(ch.mod), test = ch.test === 'z' ? 'z' : 'knha';
  if (!Y || !M) return { error: 'A meta-regression needs an effect and a moderator' };
  if (!SE && !(L && H)) return { error: 'A meta-regression needs the effect\'s standard error, or both of its 95% limits' };
  if ([SE, L, H, M].some(c => c && c.id === Y.id) || M.id === SE?.id || M.id === L?.id || M.id === H?.id) return { error: 'The effect, its precision and the moderator are different columns' };
  const { list, left } = metaregRows(table, rows, { Y, SE, L, H, M });
  const unit = table.unit || 'row', k = list.length, numeric = M.type === 'number';
  const levels = numeric ? [] : [...new Set(list.map(p => p.x))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const X = numeric ? list.map(p => [1, p.x]) : list.map(p => [1, ...levels.slice(1).map(l => (p.x === l ? 1 : 0))]);
  const pars = numeric ? 2 : levels.length;
  if (numeric && new Set(list.map(p => p.x)).size < 2) return { error: `${M.label} needs at least two different values among the ${plural(k, unit)} with an effect and its precision` };
  if (!numeric && levels.length < 2) return { error: `${M.label} needs at least two groups among the ${plural(k, unit)} with an effect and its precision` };
  if (k < pars + 2) return { error: `${plural(k, unit)} with an effect, its precision and a ${lowerFirst(M.label)}: a model of ${pars} coefficients needs at least ${pars + 2}` };
  const yi = list.map(p => p.y), vi = list.map(p => p.vi);
  const m = model(yi, vi, { method: 'REML', test, X }), m0 = model(yi, vi, { method: 'REML', test });
  if (!m || !m0) return { error: 'The model did not converge on these rows' };
  const r2 = !(m0.tau2 > 0) ? 0 : Math.max(0, 100 * (m0.tau2 - m.tau2) / m0.tau2);
  const names = numeric ? ['Intercept', `${M.label} (per unit)`] : [`${levels[0]} (reference)`, ...levels.slice(1).map(l => `${l} vs ${levels[0]}`)];
  const coef = names.map((n, i) => [n, f(m.beta[i]), f(m.se[i]), `${f(m.ci_lb[i])} to ${f(m.ci_ub[i])}`, pv(m.pval[i])]);
  const mtest = test === 'knha' ? `F(${m.QMdf}, ${m.df}) = ${f(m.QM, 2)}` : `χ²(${m.QMdf}) = ${f(m.QM, 2)}`;
  const studies = new Set(list.map(p => p.r.study).filter(Boolean)).size;
  const notes = [
    `Random-effects meta-regression, REML, ${test === 'knha' ? 'Knapp–Hartung t and F' : 'z and chi-square'} (metafor's rma: yi, vi, mods); a ${numeric ? 'number' : 'category coded as R codes a factor, its first level the reference'}.`,
    ...(SE ? [] : ['Each standard error read from the 95% limits: (upper − lower) / 3.92, so the limits are taken as symmetric on this scale.']),
    ...(studies && studies < k ? [`${plural(k, unit)} from ${plural(studies, 'study')}: rows of one study are not independent, and this model treats them as if they were; Analysis's multilevel model does not.`] : []),
    'Across studies an association is observational: it does not show that the moderator causes the difference.',
    ...Object.entries({ precision: 'without an effect and its precision', outside: 'with the effect outside its own limits', moderator: `without a ${lowerFirst(M.label)}`, several: `coded in more than one ${lowerFirst(M.label)}` })
      .filter(([key]) => left[key]).map(([key, said]) => `${plural(left[key], unit)} ${said} left out.`),
  ];
  const head = [['Term', 'text'], ['Estimate', 'number'], ['SE', 'number'], ['95% CI', 'text'], ['p', 'text']];
  const tm = tableModel({ title: `Meta-regression: ${Y.label} on ${lowerFirst(M.label)}`, head, rows: coef, refs: coef.map(() => []), notes, source: `${table.label}, ${plural(k, unit)}` });
  const sentence = numeric
    ? `Each one-unit higher ${lowerFirst(M.label)} went with a ${f(m.beta[1])} change in ${lowerFirst(Y.label)} (95% CI ${f(m.ci_lb[1])} to ${f(m.ci_ub[1])}; p ${pv(m.pval[1]).startsWith('<') ? pv(m.pval[1]) : `= ${pv(m.pval[1])}`}); R² ${f(r2, 1)}%, ${plural(k, unit)}.`
    : `${Y.label} by ${lowerFirst(M.label)}: ${mtest}, p ${pv(m.QMp).startsWith('<') ? pv(m.QMp) : `= ${pv(m.QMp)}`}; R² ${f(r2, 1)}%, ${plural(k, unit)}.`;
  const fit = [['Test of the moderator', mtest, pv(m.QMp)], ['Residual τ²', f(m.tau2, 4), ''], ['Residual I²', `${f(m.I2, 1)}%`, ''], ['R² (τ² explained)', `${f(r2, 1)}%`, ''], [`${unit.charAt(0).toUpperCase()}${unit.slice(1)}s`, String(k), '']];
  const table1 = rowsHtml(['Term', 'Estimate', 'SE', '95% CI', 'p'], coef), table2 = rowsHtml(['', 'Value', 'p'], fit);
  let plot = '';
  if (numeric) {
    const xs = list.map(p => p.x), lo = Math.min(...xs), hi = Math.max(...xs), crit = test === 'knha' ? m.crit : Z, V = m.vb;
    const at = x => { const y = m.beta[0] + m.beta[1] * x, s = Math.sqrt(Math.max(0, V[0][0] + 2 * x * V[0][1] + x * x * V[1][1])); return { x, y, lo: y - crit * s, hi: y + crit * s }; };
    const chart = tableModel({ title: `${Y.label} against ${lowerFirst(M.label)}`, head: [['Label', 'text'], [M.label, 'number'], [Y.label, 'number'], ['Weight (%)', 'number']],
      rows: list.map((p, i) => [p.r.label, p.x, p.y, m.weights[i]]), refs: list.map(p => (p.r.study ? [p.r.study] : [])), kind: 'chart', notes: [],
      specChart: { type: 'scatter', x: M.label, y: Y.label, xLabel: M.label, yLabel: Y.label },
      chart: { type: 'scatter', rows: list.map((p, i) => ({ row: i, label: p.r.label, x: p.x, y: p.y, value: p.y, weightPct: m.weights[i], ...(p.r.study ? { study: p.r.study } : {}) })),
        fit: Array.from({ length: 21 }, (_, i) => at(lo + (hi - lo) * i / 20)), dropped: [], droppedNote: '', units: k } });
    try { plot = sanitizeSvg(chartSvg(chart, { width: 640 })); } catch { plot = ''; }
  }
  // the sentence is the summary line over the figure (results-chart-view.mjs), so it is not written again here
  const html = `${table1}${table2}${plot ? `<figure class="chart-fig"><div class="chart-svg">${plot}</div></figure>` : ''}`
    + `<p class="meta">Each point's area is in proportion to its weight in the model; the line is the fitted effect, the band its 95% confidence interval.</p>`.repeat(plot ? 1 : 0);
  return { m: tm, press: { result: { columns: [], rows: [], refs: [] }, chart: { type: 'table' } }, html, model: m, r2, k, summary: sentence };
}
const rowsHtml = (header, rows) => `<table class="out-table"><thead><tr>${header.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>`
  + `${rows.map(r => `<tr>${r.map((c, i) => (i ? `<td>${esc(c)}</td>` : `<th scope="row">${esc(c)}</th>`)).join('')}</tr>`).join('')}</tbody></table>`;

export const metaregKind = { id: 'metareg', label: 'Meta-regression', file: 'table', fields: FIELDS, build: metareg };
export { col };
