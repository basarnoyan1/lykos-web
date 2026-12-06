// An output spec (lib/output-spec.mjs) made concrete: its query run, its rows
// split into one table per group, formatted, drawn as a chart, and written as
// xlsx, docx, csv, svg or png. Used by the Tables and figures view, the
// assistant's preview and the MCP server's outputs and save_output, so
// all three show and write the same numbers.
import { addonChart, kitFor } from './addons.mjs';
import { shortFormOf } from './abbreviation.mjs';
import { runQuery, toNumber, compareCells, normName, parseWhere, matches, queriesOf, loadQueryProofs } from './project-query.mjs';
import { methodText } from './method-words.mjs';
import { renderFigureRecipe } from './render-figure-recipe.mjs';
import { kmFigure, swimmerFigure } from './survival-fig.mjs';
import { evidenceMapSvg } from './evidence-map.mjs';
import { heatGrid } from './figure-heat-grid.mjs';
import { houseBox } from './figure-box.mjs';
import { sourceLine, CHART_TYPES, FORMATS } from './output-spec.mjs';
import { composeResult, INTERVAL_COL } from './output-compose.mjs';
import { barSvg, columnSvg, stackedSvg, dotSvg, forestSvg, timelineSvg, heatSvg, fmtNumber } from './output-charts.mjs';
import { printProfile, printTokens, validAppearance, tableAppearance, publicationSvg } from './output-appearance.mjs';
import { figureTokens } from './figure-style.mjs';
import { PRESETS, DEFAULT_ACTIVE } from './figure-presets.mjs';
import { trajectorySvg } from './figure-trajectory.mjs';
import { writeXlsx, colName } from './xlsx-write.mjs';
import { writeTablesDocx } from './docx-write.mjs';
import { looksLikeQuery, queryLines } from './boolean.mjs';
import { scatterChart, pieChart, pieValueError, funnelChart } from './charts.mjs';
import { funnelData } from './make-stats.mjs';
import { svgToPdf } from './svg-pdf.mjs';
import { effectTable } from './change-records.mjs';
import { hashOf } from './proof/hash.mjs';
import { houseTrafficLight, houseSummary } from './figure-house-render.mjs';
import { schema$JUDGEMENT_TONE as JUDGEMENT_TONE } from "../boot.mjs";

const norm = normName;
const isEmpty = v => v == null || (Array.isArray(v) ? !v.length : String(v).trim() === '');
export const NOT_REPORTED = 'Not reported';

/**
 * A rendered output whose rows name a study only by label (a dataset's "Kawabori 2021"), with the row's study as its ref where the label
 * names exactly one study of `papers` (a linked report counted as its trial), so a press on its mark opens that study. A label that fits two papers or none, and a row that has refs
 * already, are left as they were. The App view (lib/live-figure.mjs appModelOf) and the summary page's export (lib/results-page.mjs) use it.
 */
export function linkStudies(m, papers = []) {
  // the study column, else a chart's label column (an effect's "Breit 2023, o2": the study, then its outcome or arm after the comma)
  const cols = m?.result?.columns || [], refs = m?.result?.refs || [];
  let col = cols.findIndex(c => c.id === 'study');
  if (col < 0 && m?.spec?.kind === 'chart') col = cols.findIndex(c => c.id === 'label');
  if (col < 0 || !m.result.rows.some((_, i) => !refs[i]?.length)) return m;
  // a linked report stands for its trial (the record it is a report of), so a trial and its reports are one study, not two
  const sets = new Map();
  for (const p of papers) { const k = norm(p.label); if (k) (sets.get(k) || sets.set(k, new Set()).get(k)).add(p.reportOf || p.id); }
  const by = new Map([...sets].map(([k, ids]) => [k, ids.size === 1 ? [...ids][0] : null]));
  // a footnote mark on the label ("Volkmann 2014†") is not part of the study's name
  const bare = v => String(v ?? '').replace(/[\u2020\u2021*§¶]+/g, '').trim();
  const idOf = v => by.get(norm(bare(v))) || by.get(norm(bare(String(v ?? '').split(',')[0]))) || null;
  const next = m.result.rows.map((row, i) => (refs[i]?.length ? refs[i] : idOf(row[col]) ? [idOf(row[col])] : (refs[i] || [])));
  return { ...m, result: { ...m.result, refs: next } };
}

/** A source output with the study links its plot marks and table rows open. */
export function renderLinkedOutput(s, spec, papers) { return linkStudies(renderOutput(s, spec), papers); }

/** A cell as shown: lists joined, numbers in the column's format. */
export function formatCell(v, format, type, { fraction = null } = {}) {
  if (Array.isArray(v)) return v.join('; ');
  if (v == null || v === '') return '';
  const n = typeof v === 'number' ? v : (format && format !== 'text' ? toNumber(v) : null);
  if (n == null) return String(v);
  // a cell's trailing note ("3 (per OFF block)") stays beside the number a format rewrites (3 Nov 2026: a decimals format dropped it)
  const note = typeof v === 'string' && format && format !== 'text' ? (String(v).trim().match(/\s*(\([^()]*\))\s*$/) || [])[1] : '';
  if (note) return `${formatCell(n, format, type, { fraction })} ${note}`;
  switch (format) {
    case 'text': return String(v);
    case 'integer': return String(Math.round(n));
    case '1dp': return n.toFixed(1);
    case '2dp': return n.toFixed(2);
    case '3dp': return n.toFixed(3);
    case '4dp': return n.toFixed(4);
    // a p value: three decimals, and below 0.001 as "<0.001"
    case 'p': return n < 0.001 && n >= 0 ? '<0.001' : n.toFixed(3);
    // A column of fractions (every value within ±1) is shown ×100; a column of
    // percentages as it is. Decided per column, so 1 and 45 read alike.
    case 'percent': return `${((fraction ?? (n <= 1 && n >= -1)) ? n * 100 : n).toFixed(1)}%`;
    case 'number': return fmtNumber(n);
    default: return type === 'number' && typeof v === 'number' ? (Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100)) : String(v);
  }
}
/** The value written to a spreadsheet cell: a number where the column holds one. */
function sheetValue(v, format, type) {
  if (Array.isArray(v)) return v.join('; ');
  if (typeof v === 'number' && format !== 'text') {
    if (format === 'integer') return Math.round(v);
    if (format === '1dp') return Math.round(v * 10) / 10;
    if (format === '2dp' || (!format && !Number.isInteger(v))) return Math.round(v * 100) / 100;
    return v;
  }
  return v ?? '';
}

const colIndex = (columns, ref) => columns.findIndex(c => norm(c.label) === norm(ref) || norm(c.id) === norm(ref));

/**
 * Runs the spec and lays out its rows. Returns `{ spec, result, columns,
 * groups: [{ label, rows, cells, refs }], notes, chart }`: `rows` are the raw
 * result rows of each group, `cells` the formatted text, `refs` the records
 * behind each row.
 */
export function renderOutput(s, spec) {
  if (spec.query?.from === 'figure-recipe') return renderFigureRecipe(s, spec, renderLinkedOutput);
  // composed columns and a forest's prediction-interval rows are made from the result here, each time it renders (lib/output-compose.mjs)
  const result = composeResult(runQuery(s, { ...spec.query, offset: spec.query.offset || 0 }, { all: spec.query.limit == null }), spec, formatCell, FORMATS);
  const gi = spec.groupRowsBy ? colIndex(result.columns, spec.groupRowsBy) : -1;
  if (spec.groupRowsBy && gi < 0) throw new Error(`groupRowsBy "${spec.groupRowsBy}" is not a column of the query result.`);
  const listed = spec.columns?.length ? spec.columns.filter(c => !c.hidden).map(c => ({ ...c, i: colIndex(result.columns, c.col) })) : null;
  if (listed?.some(c => c.i < 0)) throw new Error(`Column "${listed.find(c => c.i < 0).col}" is not in the query result.`);
  const columns = (listed || result.columns.map((c, i) => ({ col: c.label, i })).filter(c => c.i !== gi))
    .map(c => ({ i: c.i, ...(c.headingGroup ? {headingGroup:c.headingGroup} : {}), label: c.label || result.columns[c.i].label, format: c.format || null, type: result.columns[c.i].type }));
  // Groups in natural order (Table 1, Table 2, … Table 10); a row with several
  // values of the group column (a study in two collections) is in each.
  const byKey = new Map();
  result.rows.forEach((row, r) => {
    const v = gi < 0 ? null : row[gi];
    const keys = gi < 0 ? [''] : Array.isArray(v) ? (v.length ? v : [NOT_REPORTED]) : [isEmpty(v) ? NOT_REPORTED : v];
    for (const k of keys) { const id = norm(k); if (!byKey.has(id)) byKey.set(id, { label: String(k), rows: [], refs: [], index: [], ...(result.keys ? { keys: [] } : {}) }); const g = byKey.get(id); g.rows.push(row); g.refs.push(result.refs[r]); g.keys?.push(result.keys[r]); g.index.push(r); }
  });
  const groups = [...byKey.values()].sort((a, b) => gi < 0 ? 0 : (a.label === NOT_REPORTED) - (b.label === NOT_REPORTED) || compareCells(a.label, b.label));
  for (const c of columns) if (c.format === 'percent') {
    const ns = result.rows.map(row => toNumber(row[c.i])).filter(x => x != null);
    c.fraction = ns.length > 0 && ns.every(x => x >= -1 && x <= 1);
  }
  for (const g of groups) g.cells = g.rows.map(row => columns.map(c => formatCell(row[c.i], c.format, c.type, { fraction: c.fraction })));
  // the methods of the rows shown (a source that knows them: the change syntheses, a run's results; lib/method-words.mjs), as notes, so
  // every table, figure, preview, slide and file of the output says how its numbers were computed; past six, the Method column names each
  const methods = result.methods || [];
  const notes = [...(spec.notes ? [spec.notes] : []), ...result.notes, ...methods.slice(0, 6).map(methodText),
    ...(methods.length > 6 ? ['Further methods: see the Method column.'] : [])];
  const headers = [];
  if (columns.some(c => c.headingGroup)) columns.forEach((c,start) => {
    if (c.headingGroup && headers.at(-1)?.label === c.headingGroup) headers.at(-1).span++;
    else headers.push({ label:c.headingGroup || '', start, span:1 });
  });
  const cellNotes = [];
  for (const n of spec.cellNotes || []) {
    const key = colIndex(result.columns,n.keyColumn), ci = columns.findIndex(c => c.i === colIndex(result.columns,n.column));
    const matches = key < 0 ? [] : result.rows.map((row,i) => String(row[key] ?? '') === n.keyValue ? i : -1).filter(i => i >= 0);
    if (matches.length !== 1 || ci < 0) {
      notes.push(`Unplaced cell note (${n.keyColumn} = ${n.keyValue}, ${n.column}): ${n.text}. ${ci < 0 ? 'Target column unavailable.' : matches.length ? 'Row key is ambiguous.' : 'Row is absent.'}`);
      continue;
    }
    const marker = '[' + (cellNotes.length+1) + ']';
    for (const g of groups) { const i = g.index.indexOf(matches[0]); if (i >= 0) g.cells[i][ci] += ' ' + marker; }
    cellNotes.push(`${marker} ${n.keyColumn} = ${n.keyValue}, ${columns[ci].label}: ${n.text}`);
  }
  notes.push(...cellNotes);
  const out = { spec, result, columns, groups, notes, headers, grouped: gi >= 0, source: sourceLine(spec, s) };
  if (spec.matrix && spec.kind === 'table') matrixLayout(out, spec.matrix);
  if (spec.kind === 'chart') out.chart = chartData(out);
  if (out.chart?.dropped?.length) notes.push(out.chart.droppedNote);
  if (out.chart?.addon && out.chart.droppedNote) notes.push(out.chart.droppedNote);   // an addon's note: what it could not read, and its art's credit, which goes wherever the figure goes
  return out;
}

/**
 * A table laid out as a matrix (spec.matrix; Sham etable-indication-pairwise, 25 Nov 2026): one row and one column for each key that the
 * result's `rows` and `cols` columns hold (A to Z, or in `order`, "A|B|C", a key also matched by its name before " (n)"). A result row is
 * a pair: its `below` cell goes in the row of its `rows` key and the column of its `cols` key, its `above` cell (when given) in the mirror
 * place, and `diagonal` ('—') where a key meets itself. So the row key is the pair's first and the column key its second: a difference
 * "first − second" reads as the row minus the column, below the diagonal when the order puts each first after its second. The cells are
 * as the named columns format them (their format in `columns`, a hidden one too, or a composed column); `corner` heads the keys' column.
 * Each group (groupRowsBy) is a matrix of its own over the same keys. The laid-out cells replace the columns and rows for every export.
 */
function matrixLayout(out, mx) {
  const { result, spec } = out;
  const need = (ref, what) => { const i = colIndex(result.columns, ref); if (i < 0) throw new Error(`matrix.${what} "${ref}" is not a column of the query result.`); return i; };
  const ri = need(mx.rows, 'rows'), ci = need(mx.cols, 'cols'), bi = need(mx.below, 'below'), ai = mx.above ? need(mx.above, 'above') : -1;
  const cell = (row, i) => { const c = (spec.columns || []).find(x => colIndex(result.columns, x.col) === i); return formatCell(row[i], c?.format || null, result.columns[i].type); };
  const key = v => (isEmpty(v) ? '' : Array.isArray(v) ? v.join('; ') : String(v));
  const order = String(mx.order || '').split('|').map(x => x.trim()).filter(Boolean);
  const rank = k => { const i = order.findIndex(o => norm(o) === norm(k) || norm(k.replace(/\s*\([^()]*\)$/, '')) === norm(o)); return i < 0 ? Infinity : i; };
  const keys = [...new Set(result.rows.flatMap(r => [key(r[ri]), key(r[ci])]).filter(Boolean))].sort((a, b) => rank(a) - rank(b) || compareCells(a, b));
  const at = new Map(keys.map((k, j) => [k, j])), diag = mx.diagonal ?? '\u2014';
  out.columns = [{ i: 0, label: mx.corner || '', format: 'text', type: 'text' }, ...keys.map((k, j) => ({ i: j + 1, label: k, format: 'text', type: 'text' }))];
  out.headers = [];
  for (const g of out.groups) {
    const grid = keys.map((k, j) => [k, ...keys.map((_, l) => (l === j ? diag : ''))]), refs = keys.map(() => new Set());
    g.rows.forEach((row, r) => {
      const a = at.get(key(row[ri])), b = at.get(key(row[ci]));
      if (a == null || b == null || a === b) return;
      grid[a][b + 1] = cell(row, bi); if (ai >= 0) grid[b][a + 1] = cell(row, ai);
      for (const x of g.refs[r] || []) { refs[a].add(x); refs[b].add(x); }
    });
    Object.assign(g, { rows: grid, cells: grid.map(r => [...r]), refs: refs.map(x => [...x]), index: [] });
  }
  out.matrix = { keys };
}

// ---- charts --------------------------------------------------------------------
/** An addon's chart (lib/addons.mjs): drawn from its mapped columns, one value per row; what it could not read is its note. */
function addonDraw(m, ac, { width = 640, style = null } = {}) {
  const c = m.spec.chart, cols = m.result.columns, rows = m.result.rows;
  const field = name => { if (c[name] == null || ac.options.includes(name)) return null; const i = colIndex(cols, c[name]); return i < 0 ? null : rows.map(r => r[i]); };
  try { const out = ac.draw({ field, n: rows.length, title: m.spec.title, width, kit: kitFor(style), chart: c }); return typeof out === 'string' ? { svg: out, note: '' } : { svg: out?.svg || '', note: out?.note || '' }; }
  catch (err) { return { svg: '', note: `The ${ac.label} could not be drawn: ${String(err?.message || err).slice(0, 160)}` }; }
}
/**
 * A heat chart drawn as a grid (lib/figure-heat-grid.mjs): each cell keeps every row behind it (its studies), its count k, the summed value
 * n of its rows that `valueWhere` keeps (all rows without it: a row it leaves out, such as the secondary report of a shared-patient group,
 * counts as a study and adds no patients) and how many of those had a value. `yGroup` names each row's block (an indication's class).
 * `labels` ("Deep brain stimulation=DBS; Responsive neurostimulation=RNS") gives shorter names, `xOrder` ("DBS|RNS|…", by value or label)
 * the columns' order.
 */
function heatGridData(c, result, { at, xi, yi, vi }) {
  const gi = at(c.yGroup), cols = result.columns, conds = parseWhere(c.valueWhere || '');
  const colOf = name => colIndex(cols, name);
  const keeps = row => conds.every(w => { const i = colOf(w.col); return i >= 0 && matches(row[i], w.op, w.value); });
  const cells = new Map(), vals = [];
  result.rows.forEach((row, r) => {
    const kept = keeps(row), v = vi >= 0 && kept ? toNumber(row[vi]) : null;
    vals[r] = v;
    const g = gi >= 0 ? (isEmpty(row[gi]) ? NOT_REPORTED : String([row[gi]].flat()[0])) : '';
    for (const x of [row[xi]].flat()) for (const y of [row[yi]].flat()) {
      const xs = isEmpty(x) ? NOT_REPORTED : String(x), ys = isEmpty(y) ? NOT_REPORTED : String(y), k = `${norm(ys)}\u0000${norm(g)}\u0000${norm(xs)}`;
      if (!cells.has(k)) cells.set(k, { x: xs, y: ys, yg: g, k: 0, n: 0, known: 0, left: 0, rows: [], row: r, value: 0 });
      const cell = cells.get(k);
      if (cell.rows.includes(r)) continue;
      cell.rows.push(r); cell.k++; cell.value = cell.k;
      if (v != null) { cell.n += v; cell.known++; }
      if (!kept) cell.left++;
    }
  });
  const labels = Object.fromEntries(String(c.labels || '').split(';').map(x => x.split('=').map(y => y.trim())).filter(([a, b]) => a && b));
  const byLabel = new Map(Object.entries(labels).map(([v, l]) => [l.toLowerCase(), v]));
  const order = String(c.xOrder || '').split('|').map(x => x.trim()).filter(Boolean).map(x => byLabel.get(x.toLowerCase()) || x);
  const grid = { cell: c.cell || (vi >= 0 ? 'value' : 'count'), totals: !!c.totals, log: !!c.log, ramp: c.ramp || '', kNoun: c.kNoun || 'studies', nNoun: c.nNoun || 'patients',
    scale: c.scaleLabel || '', totalsRamp: c.totalsRamp || '', totalsScale: c.totalsScale || '', labels, order, xHead: c.xLabel || '', yHead: c.yLabel || '', yGroupHead: c.yGroupLabel || '' };
  return { type: 'heat', cells: [...cells.values()], vals, left: result.rows.map(row => (conds.length ? !keeps(row) : false)), grid, dropped: [] };
}
function chartData(m) {
  const { spec, result } = m, c = spec.chart, cols = result.columns;
  const ac = !CHART_TYPES.includes(c.type) && addonChart(c.type);
  if (ac) return { type: c.type, addon: true, rows: [], dropped: [], droppedNote: addonDraw(m, ac).note, units: result.rows.length };
  const at = ref => ref == null ? -1 : colIndex(cols, ref);
  const xi = at(c.x), si = at(c.series), loi = at(c.lo), hii = at(c.hi), vi = at(c.value);
  const poi = at(c.pooled), ini = at(c.interval ?? (c.piLo && c.piHi ? INTERVAL_COL : null)), wti = at(c.weight), bdi = at(c.band), txi = at(c.text);
  let yi = at(c.y);
  if (yi < 0 && ['bar', 'column', 'stacked', 'pie'].includes(c.type)) yi = cols.findIndex((col, i) => i !== xi && col.type === 'number');
  const rows = [], dropped = [];
  const push = (r, extra) => rows.push({ row: r, ...extra });
  if (c.type === 'heat' && (c.yGroup || c.cell || c.totals)) return heatGridData(c, result, { at, xi, yi, vi });
  if (c.type === 'heat') {
    const cells = new Map();
    result.rows.forEach((row, r) => {
      const xs = [row[xi]].flat(), ys = [row[yi]].flat();
      for (const x of xs) for (const y of ys) {
        const k = `${norm(y)}\u0000${norm(x)}`, v = vi >= 0 ? toNumber(row[vi]) : 1;
        if (!cells.has(k)) cells.set(k, { x: isEmpty(x) ? NOT_REPORTED : String(x), y: isEmpty(y) ? NOT_REPORTED : String(y), value: 0, row: r });
        if (v != null) cells.get(k).value += v;
      }
    });
    return { type: 'heat', cells: [...cells.values()], dropped };
  }
  if (c.type === 'traffic-light' || c.type === 'rob-summary') {
    // the shown columns other than the study are the domains, in the spec's order, each judgement a word (Low, Some concerns, High, …)
    const doms = m.columns.filter(col => col.i !== xi).map((col, k) => ({ id: `c${k}`, i: col.i, short: col.label, label: col.label, overall: /^overall/i.test(col.label) }));
    result.rows.forEach((row, r) => push(r, { label: formatCell(row[xi]) || NOT_REPORTED, values: Object.fromEntries(doms.map(d => [d.id, isEmpty(row[d.i]) ? '' : String(row[d.i])])) }));
    return { type: c.type, rows, domains: doms, dropped, droppedNote: '', units: rows.length };
  }
  if (c.type === 'funnel') {
    // each effect (x) against its standard error (y); the pooled line is `ref`, else the row the `pooled` column marks
    const li = cols.findIndex((col, i) => i !== xi && i !== yi && col.type !== 'number'), pts = [];
    let mu = Number.isFinite(c.ref) ? c.ref : null;
    result.rows.forEach((row, r) => { const x = toNumber(row[xi]), y = toNumber(row[yi]), label = li >= 0 ? formatCell(row[li]) : `Row ${r + 1}`;
      if (poi >= 0 && !isEmpty(row[poi]) && !/^(no|false|0)$/i.test(String(row[poi]))) { if (mu == null && x != null) mu = x; return; }
      if (x == null || !(y > 0)) dropped.push({ label, value: x == null ? row[xi] : row[yi] }); else pts.push({ row: r, label, x, y, value: x }); });
    return { type: 'funnel', rows: pts, mu, dropped, droppedNote: dropped.length ? `${dropped.length} row${dropped.length === 1 ? '' : 's'} without an effect and a standard error not drawn` : '', units: pts.length };
  }
  if (c.type === 'scatter') {
    // a bubble plot (a meta-regression's): `weight` sizes each point (percent of the total), and rows the `interval` column marks are the
    // fitted line, `lo` and `hi` its band; without them, plain points
    const li = cols.findIndex((col, i) => i !== xi && i !== yi && col.type !== 'number'), fit = [];
    const marked = row => ini >= 0 && !isEmpty(row[ini]) && !/^(no|false|0)$/i.test(String(row[ini]));
    result.rows.forEach((row, r) => { const x = toNumber(row[xi]), y = toNumber(row[yi]), label = li >= 0 ? formatCell(row[li]) : `Row ${r + 1}`;
      if (marked(row)) { if (x != null && y != null) fit.push({ x, y, lo: loi >= 0 ? toNumber(row[loi]) : null, hi: hii >= 0 ? toNumber(row[hii]) : null }); return; }
      if (x == null || y == null) dropped.push({ label, value: x == null ? row[xi] : row[yi] }); else push(r, { label, x, y, value: y, ...(wti >= 0 && toNumber(row[wti]) != null ? { weightPct: toNumber(row[wti]) } : {}) }); });
    return { type: 'scatter', rows, fit: fit.sort((a, b) => a.x - b.x), dropped, droppedNote: dropped.length ? `${dropped.length} row${dropped.length === 1 ? '' : 's'} without both numbers not drawn` : '', units: rows.length };
  }
  result.rows.forEach((row, r) => {
    const label = c.type === 'timeline' ? String(row[cols.findIndex((col, i) => i !== xi && i !== yi && col.type !== 'number')] ?? '') : formatCell(row[xi]);
    // a forest plot's total or interval with no group of its own (an empty cell) is the figure's own total: it has no group, so no name stands over it
    const total = c.type === 'forest' && [poi, ini].some(i => i >= 0 && !isEmpty(row[i]) && !/^(no|false|0)$/i.test(String(row[i])));
    const groups = m.grouped ? [row[colIndex(cols, spec.groupRowsBy)]].flat().map(g => isEmpty(g) ? (total ? null : NOT_REPORTED) : String(g)) : [null];
    if (c.type === 'timeline') {
      const v = toNumber(row[xi]);
      if (v == null) { dropped.push({ label, value: row[xi] }); return; }
      for (const s of (yi >= 0 ? [row[yi]].flat() : [''])) push(r, { label, value: v, series: yi >= 0 ? (isEmpty(s) ? NOT_REPORTED : String(s)) : '' });
      return;
    }
    const v = yi >= 0 ? toNumber(row[yi]) : null;
    if (v == null && c.type !== 'forest') { dropped.push({ label, value: yi >= 0 ? row[yi] : '' }); return; }
    const base = { label: label || NOT_REPORTED, value: v };
    if (c.type === 'forest') {
      Object.assign(base, { lo: toNumber(row[loi]), hi: toNumber(row[hii]) });
      // a pooled row (diamond), a prediction interval (a plain line) and percent weights (box size), each from a column of the query
      const truthy = i => i >= 0 && !isEmpty(row[i]) && !/^(no|false|0)$/i.test(String(row[i]));
      if (truthy(poi)) base.pooled = true;
      if (truthy(ini)) base.interval = true;
      if (wti >= 0 && toNumber(row[wti]) != null) base.weightPct = toNumber(row[wti]);
      if (bdi >= 0) base.band = isEmpty(row[bdi]) ? '' : String(row[bdi]);
      if (txi >= 0 && !isEmpty(row[txi])) base.cells = { text: String(row[txi]) };
    }
    if (c.type === 'stacked') for (const sv of [row[si]].flat()) push(r, { ...base, series: isEmpty(sv) ? NOT_REPORTED : String(sv) });
    else for (const g of groups) push(r, { ...base, group: g });
  });
  const dir = c.sort || 'none';
  if (dir !== 'none') {
    const key = dir.endsWith('value') ? (x => x.value) : (x => x.label), sign = dir.startsWith('-') ? -1 : 1;
    // A row with no value goes last either way (and never gives NaN to the sort).
    const byValue = (a, b) => { const x = key(a), y = key(b); return x == null || y == null ? (x == null) - (y == null) : sign * (y - x); };
    const cmp = (a, b) => dir.endsWith('value') ? byValue(a, b) : sign * compareCells(key(a), key(b));
    if (m.grouped) {
      const order = [...new Set(rows.map(r => r.group))].sort((a, b) => (a == null) - (b == null) || compareCells(a, b));
      rows.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || cmp(a, b));
    } else rows.sort(cmp);
  } else if (m.grouped && c.groupOrder !== 'rows') {
    const order = [...new Set(rows.map(r => r.group))].sort((a, b) => (a == null) - (b == null) || (a === NOT_REPORTED) - (b === NOT_REPORTED) || compareCells(a, b));
    rows.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
  } else if (m.grouped) {
    // groupOrder 'rows': the groups in the order their first row comes, each group's rows kept together in the query's order (a subtotal
    // that the query sorts after other groups still stands under its own group's rows; the sort is stable)
    const order = [...new Set(rows.map(r => r.group))];
    rows.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));
  }
  const yName = cols[c.type === 'timeline' ? xi : yi]?.label || 'value';
  const droppedNote = dropped.length ? `${dropped.length} row${dropped.length === 1 ? '' : 's'} without a numeric ${yName} not drawn: ${dropped.slice(0, 6).map(d => `${d.label} (${String(d.value ?? '').replace(/\s+/g, ' ').slice(0, 24) || 'empty'})`).join('; ')}${dropped.length > 6 ? '; …' : ''}` : '';
  const problem = c.type === 'pie' && pieValueError(rows.map(r => r.value));
  return { type: c.type, rows, dropped, droppedNote, ...(problem ? { problem } : {}),
    units: c.type === 'stacked' ? new Set(rows.map(r => r.label)).size : unitsOf(rows, c.type === 'dot') };
}
function unitsOf(rows, byLabel) {
  let n = 0, prev = null;
  for (const r of rows) { const k = `${r.group}\u0000${r.label}`; if (!byLabel || k !== prev) n++; prev = k; }
  return n;
}

/**
 * The chart as SVG. `offset` and `page` draw one page of a row chart; the
 * export draws every row at a fixed width. With a `style` (figureTokens) the
 * house drawing: on screen at `width`, exported on its journal column with the
 * output's source line and notes under it (figureSource). With a `journal`
 * (lib/journal-charts.mjs journalCharts of a journal style that declares how it
 * draws a chart) an exported chart is drawn as that journal draws one: its
 * tokens in place of the house's, and its own drawing of the types it has;
 * a type the look carries over pages (chartParts) is drawn whole here, at the
 * journal's own type size whatever chart.heightIn says.
 */
export function chartSvg(m, { width = 640, offset = 0, page = null, style = null, journal = null } = {}) {
  const c = m.spec.chart;
  if (journal?.style && journal.draw && (!style || style.medium === 'export')) style = journal.style; else journal = null;
  if (!journal && validAppearance(m.spec.appearance)) {
    const a = m.spec.appearance, profile = printProfile(a, m.semanticPalette), tokens = printTokens(profile);
    const opts = { width: tokens.width.single, offset, page, style: tokens };
    const model = m.chart.grid && (a.customColors || a.palette || a.colors) ? { ...m, chart: { ...m.chart, grid: { ...m.chart.grid, ramp: null } } } : m;
    const svg = c.widthIn || c.heightIn ? fitChartSvg(model, { ...opts, base: profile }) : drawChartSvg(model, opts);
    return publicationSvg(svg, a, tokens, c.widthIn || a.width);
  }
  if (!journal && m.semanticPalette?.length) style = { ...(style || figureTokens()), cat: m.semanticPalette };
  // a figure that must fit a page box (chart.widthIn, heightIn): drawn at that width, then rows and type made smaller until it fits the height
  if (style && style.medium === 'export' && (c.widthIn || c.heightIn)) return fitChartSvg(m, { width, offset, page, style, journal });
  return drawChartSvg(m, { width, offset, page, style, journal });
}
const svgInches = svg => { const w = /<svg[^>]*\swidth="([\d.]+)in"/.exec(svg), h = /<svg[^>]*\sheight="([\d.]+)in"/.exec(svg); return { w: w ? Number(w[1]) : null, h: h ? Number(h[1]) : null }; };
/** The house profile scaled by `k` (rows and type; type no smaller than the profile's minimum) on a page `widthIn` wide, as figure tokens. */
export function fittedTokens(widthIn, k, base = PRESETS[DEFAULT_ACTIVE]) {
  const min = base.size?.min ?? 7, sz = Object.fromEntries(Object.entries(base.size).map(([key, v]) => [key, typeof v === 'number' && key !== 'min' ? Math.max(min, Math.round(v * k * 100) / 100) : v]));
  // rows close up with the type; past the type's minimum only the padding between rows goes (to a tenth of the row)
  const label = sz.rowLabel ?? sz.base, row = Math.max(Math.round(label * 1.25 * 100) / 100, Math.round((base.geometry?.row ?? 13) * k * 100) / 100);
  const rowPad = Math.round(Math.max(0.1, Math.min(0.3, 0.3 - (Math.min(1, (base.size?.rowLabel ?? 8) * k / min) < 1 ? (1 - k) * 0.6 : 0))) * 100) / 100;
  const wi = widthIn ? { single: Math.min(widthIn, base.geometry?.widthIn?.single ?? widthIn), double: widthIn, portrait: widthIn, landscape: base.geometry?.widthIn?.landscape ?? widthIn } : base.geometry?.widthIn;
  const prof = { ...base, id: `${base.id}-fit`, basedOn: `preset:${base.id}@${base.version ?? 1}`, size: sz, geometry: { ...base.geometry, widthIn: wi, row, rowPad } };
  return figureTokens({ profiles: [prof], active: prof.id }, { medium: 'export' });
}
function fitChartSvg(m, opts) {
  const c = m.spec.chart, fit = opts.journal ? opts.journal.fit : (width, k) => fittedTokens(width, k, opts.base);   // a journal's look is fitted from its own tokens
  let k = 1, svg = drawChartSvg(m, { ...opts, style: fit(c.widthIn, k) });
  // a chart its journal carries over pages (the look's `parts`) is never set smaller than the journal's type: chartParts gives its pages
  if (opts.journal?.parts?.[m.chart.type]) return svg;
  for (let i = 0; i < 12 && c.heightIn; i++) {
    const { h } = svgInches(svg);
    if (h == null || h <= c.heightIn + 1e-6) break;
    const next = Math.max(0.3, k * Math.min(0.98, c.heightIn / h));
    if (next >= k - 1e-6) break;
    k = next; svg = drawChartSvg(m, { ...opts, style: fit(c.widthIn, k) });
  }
  return svg;
}
/**
 * The chart as the SVG of each page it takes: one, chartSvg's own, unless the journal's look carries a chart of its type over pages
 * (lib/journal-charts.mjs `parts`: a forest plot under a style whose figure declares `continues`) and the chart is deeper than `heightIn`
 * (default the spec's chart.heightIn). Then its rows go on in parts at the look's own type size and row pitch, each no deeper than
 * `heightIn` and the last no deeper than `lastIn` (what a page leaves beside the legend; default `heightIn`), with the heads and the axis on
 * each and the journal's words for what goes on; `place` is the figure's name in them ("Figure 2"). All in inches.
 */
export function chartParts(m, { width = 640, style = null, journal = null, heightIn = null, lastIn = null, place = '' } = {}) {
  const c = m.spec.chart, look = journal?.style && journal.draw && (!style || style.medium === 'export') ? journal : null, H = heightIn ?? c.heightIn ?? null;
  if (!look?.parts?.[m.chart.type] || !(H > 0)) return [chartSvg(m, { width, style, journal })];
  return [].concat(drawChartSvg(m, { width, style: look.fit(c.widthIn ?? null, 1), journal: look, parts: { height: H * 72, last: (lastIn ?? H) * 72, place } }));
}
function drawChartSvg(m, { width = 640, offset = 0, page = null, style = null, journal = null, parts = null } = {}) {
  const c = m.spec.chart, d = m.chart, title = m.spec.title;
  const opts = { width, title, xLabel: c.xLabel || '', yLabel: c.yLabel || '', offset, page: page ?? Infinity };
  if (style) Object.assign(opts, { style, width: style.medium === 'screen' ? width : undefined, source: style.medium === 'export' ? figureSource(m) : [] });
  // the types a journal's look draws itself (lib/journal-charts.mjs); none without one
  const J = journal?.draw || {};
  switch (d.type) {
    case 'bar': return (J.bar || barSvg)(d.rows, { ...opts, xLabel: opts.xLabel || m.result.columns[colIndex(m.result.columns, c.y ?? '')]?.label || '' });
    case 'column': return (J.column || columnSvg)(d.rows, { ...opts, xLabel: opts.xLabel || c.x });
    case 'stacked': return stackedSvg(d.rows, opts);
    case 'dot': return dotSvg(d.rows, { ...opts, xLabel: opts.xLabel || c.y, ref: c.ref ?? null });
    // axisTitle: false leaves the axis without a title: the head of the estimates' column still names the measure (chart.xLabel)
    case 'forest': { const o = { ...opts, ...(c.axisTitle === false ? { xLabel: '', measure: opts.xLabel } : {}), ...(c.measure ? { measure: c.measure } : {}), log: !!c.log, ref: c.ref ?? null, limits: c.xMin != null || c.xMax != null ? { lo: c.xMin ?? null, hi: c.xMax ?? null } : null, piInline: !!c.intervalInline,
      ...(c.yLabel ? { labelHead: c.yLabel } : {}), ...(Number.isInteger(c.decimals) ? { decimals: c.decimals } : {}),
      ...(c.text ? { cols: [{ key: 'text', head: (m.spec.columns || []).find(x => x.col === c.text)?.label || m.result.columns[colIndex(m.result.columns, c.text)]?.label || c.text }] } : {}), ...(c.tint ? { tint: true } : {}) };
      // (chartParts: the journal's own carrying of a long plot over pages, an SVG for each)
      return parts && journal?.parts?.forest ? journal.parts.forest(d.rows, o, parts) : (J.forest || forestSvg)(d.rows, o); }
    case 'timeline': return timelineSvg(d.rows, { ...opts, xLabel: opts.xLabel || c.x });
    // a box plot (Make a figure on the summary page): its model carries the groups' quartiles (lib/figure-box.mjs)
    case 'trajectory': return trajectorySvg(d.rows, { ...opts, style: style || figureTokens(null, { medium: 'export' }) });
    case 'violin': case 'box': return houseBox(d.rows, { ...opts, violin: d.type === 'violin', style: style || figureTokens(null, { medium: 'export' }) });
    case 'heat': if (d.grid) return heatGrid(d.cells, d.vals, { ...opts, left: d.left, style: style || figureTokens(null, { medium: 'export' }), grid: d.grid });
      return heatSvg(d.cells, { ...opts, xLabel: opts.xLabel || c.x, yLabel: opts.yLabel || c.y });
    case 'km': return kmFigure(d.km, { ...opts, style, ci: true, groupRows: style?.medium === 'screen' ? d.groupRows : null });
    case 'swimmer': return swimmerFigure(d.patients, { ...opts, style, markRows: style?.medium === 'screen' });
    case 'evidence-map': {
      const index = new Map(m.result.refs.map((refs,i) => [refs[0],i]));
      const drill = ids => ' data-rows="' + ids.map(id => index.get(id)).filter(Number.isInteger).join(' ') + '"';
      return evidenceMapSvg(d.map, { style, width, source: opts.source, drill: style?.medium === 'screen' ? drill : false });
    }
    case 'traffic-light': case 'rob-summary': {
      // the key names each level in the table's own words (Some concerns, not ROBINS-I's Moderate)
      const words = [...new Set(d.rows.flatMap(r => Object.values(r.values)).filter(Boolean))];
      const tool = { name: title, overall: false, judgements: words, domains: d.domains.map(({ id, short, label, overall, linkDomain }) => ({ id, short, label, overall, linkDomain })) };
      const t = style || figureTokens(null, { medium: 'export' }), draw = J[d.type] || (d.type === 'traffic-light' ? houseTrafficLight : houseSummary);
      // on screen a row that is one study carries it: its judgements press open that study (the house drawing's own interactive marks)
      const studyOf = r => (t.medium === 'screen' && m.result.refs?.[r.row]?.length === 1 ? { study: m.result.refs[r.row][0] } : {});
      return draw(tool, d.rows.map(r => ({ row: r.row, label: r.label, values: r.values, ...studyOf(r) })), JUDGEMENT_TONE,
        { style: t, source: opts.source || [], markRows: d.type === 'rob-summary' });
    }
    case 'funnel': { if (!d.rows.length || d.mu == null) return J.scatter ? J.scatter([], { style, title }) : scatterChart([], { width: Math.min(width || 520, 640), title });
      const fd = funnelData(d.rows.map(r => r.x), d.rows.map(r => r.y * r.y), d.mu);
      return (J.funnel || funnelChart)(fd, { ...(J.funnel ? { style, source: opts.source } : { width: Math.min(width || 560, 640) }), title, xLabel: opts.xLabel || c.x, labels: d.rows.map(r => r.label), attrsOf: i => ({ 'data-row': d.rows[i].row }),
        ...(Number.isFinite(c.xMin) && Number.isFinite(c.xMax) ? { xDomain: [c.xMin, c.xMax] } : {}) }); }
    case 'scatter': {
      // bubble areas in proportion to the weights (the largest point full size), the fitted line and its band interpolated between its rows
      const wMax = Math.max(0, ...d.rows.map(r => r.weightPct ?? 0)), F = d.fit || [];
      const at = (k, x) => { if (x <= F[0].x) return F[0][k]; for (let i = 1; i < F.length; i++) if (x <= F[i].x) { const a = F[i - 1], b = F[i], t = (x - a.x) / (b.x - a.x || 1); return a[k] + t * (b[k] - a[k]); } return F.at(-1)[k]; };
      const line = F.length > 1 ? { from: F[0].x, to: F.at(-1).x, at: x => at('y', x), band: x => (F.every(f => f.lo != null && f.hi != null) ? [at('lo', x), at('hi', x)] : [at('y', x), at('y', x)]) } : null;
      // points in groups (a row's `series`): each group its colour from the figure's categorical ramp, and a key
      const groups = J.scatter ? [] : [...new Set(d.rows.map(r => r.series).filter(v => v != null))];
      return (J.scatter || scatterChart)(d.rows.map(r => ({ x: r.x, y: r.y, label: r.label, weight: wMax > 0 && r.weightPct != null ? r.weightPct / wMax : undefined, attrs: { 'data-row': r.row }, ...(groups.length ? { series: groups.indexOf(r.series) } : {}) })),
        { ...(J.scatter ? { style, source: opts.source } : { width: Math.min(width || 520, 640) }), ...(groups.length ? { series: groups, palette: (style || figureTokens(null, { medium: 'export' })).cat } : {}), title, xLabel: opts.xLabel || c.x, yLabel: opts.yLabel || c.y, line, ...(Number.isFinite(c.ref) ? { ref: c.ref } : {}),
          ...(Number.isFinite(c.yMin) && Number.isFinite(c.yMax) ? { yDomain: [c.yMin, c.yMax] } : {}) });
    }
    case 'pie': return pieChart(d.rows.map(r => ({ label: r.label, n: r.value, attrs: { 'data-row': r.row } })),
      { width: Math.min(width || 480, 480), size: 72, title });
  }
  const ac = d.addon && addonChart(d.type);
  return ac ? addonDraw(m, ac, { width: opts.width || width, style }).svg : '';
}

/** The text block under an exported figure: the output's source line, then its notes. The card's caption is the same line. A chart with
 * `footer: false` leaves it off (a journal figure, whose legend carries the notes). */
export const figureSource = m => m.spec?.chart?.footer === false ? [] : [m.source, ...(m.notes || [])].filter(Boolean);

// ---- files ------------------------------------------------------------------------
const csvCell = v => { const x = String(v ?? ''); return /[",\n\r]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; };
// the group column leads a file's rows, unless the output already prints that column (a composed Group a forest groups by): never twice
const groupIndex = m => m.spec.groupRowsBy ? colIndex(m.result.columns, m.spec.groupRowsBy) : -1;
const groupLed = m => m.grouped && !m.columns.some(c => c.i === groupIndex(m));
// its head is the label the output gives that column, when it gives one (a hidden composed column named apart from a result column, Sham #9)
const groupHead = m => groupLed(m) ? [(m.spec.columns || []).find(c => c && typeof c === 'object' && c.col === m.spec.groupRowsBy && c.label)?.label || m.result.columns[groupIndex(m)].label] : [];

/** Every row as text, the group first when the output is grouped. */
export function outputCsv(m) {
  const head = [...groupHead(m), ...m.columns.map(c => c.headingGroup ? c.headingGroup+' / '+c.label : c.label)];
  const lines = [head, ...m.groups.flatMap(g => g.cells.map(r => [...(groupLed(m) ? [g.label] : []), ...r]))];
  if (m.spec.cellNotes?.length) lines.push([], ...m.notes.map(n => [n]));
  return lines.map(r => r.map(csvCell).join(',')).join('\n') + '\n';
}

/** Where it came from, for the Notes sheet. No time stamp: an unchanged output writes identical files, and the folder writer keeps its version. */
function provenance(m, s) {
  const q = m.spec.query;
  return [['Title', m.spec.title], ['Kind', m.spec.kind === 'chart' ? `${m.spec.chart.type} chart` : 'table'], ['Source', m.source],
    ['Project', s?.project?.name || ''], ['Query', JSON.stringify(q)], ['Rows', m.result.total],
    ...m.notes.map((n, i) => [i ? '' : 'Notes', n])];
}

/** A workbook: one sheet per group (Table 1, Table 2, …) or one sheet, and a Notes sheet. */
export async function outputXlsx(m, s = null) {
  const head = m.columns.map(c => c.label);
  const rowsOf = g => g.rows.map(r => m.columns.map(c => sheetValue(r[c.i], c.format, c.type)));
  const sheets = m.grouped && m.groups.length > 1 && m.spec.kind === 'table'
    ? m.groups.map(g => ({ name: g.label, rows: [head, ...rowsOf(g)] }))
    : [{ name: m.spec.kind === 'chart' ? 'Data' : 'Table', rows: [[...groupHead(m), ...head], ...m.groups.flatMap(g => rowsOf(g).map(r => [...(groupLed(m) ? [g.label] : []), ...r]))] }];
  if (m.headers?.length) for (const sheet of sheets) {
    const offset = sheet.rows[0].length - m.columns.length, band = Array(sheet.rows[0].length).fill('');
    sheet.merges = [];
    for (const h of m.headers) {
      band[offset+h.start] = h.label;
      if (h.span > 1) sheet.merges.push(colName(offset+h.start)+'1:'+colName(offset+h.start+h.span-1)+'1');
    }
    sheet.rows.unshift(band); sheet.headerRows = 2; sheet.freeze = {y:2};
    sheet.filter = 'A2:'+colName(band.length-1)+sheet.rows.length;
  }
  const { font, size, fill } = tableAppearance(m.spec.appearance);
  return writeXlsx([...sheets, { name: 'Notes', rows: [['Field', 'Value'], ...provenance(m, s)] }], { font, size, headerFill: fill });
}

/**
 * A Word document through the evidence-table writer (docx-write.mjs
 * writeTablesDocx): the title, one captioned table per group with its header
 * repeated on each page, the notes under them. More than five columns go on a
 * landscape page. Column widths follow the length of what they hold.
 */
export async function outputDocx(m) {
  const print = tableAppearance(m.spec.appearance);
  const landscape = m.columns.length > 5 || print.width > 6.7;
  const page = landscape ? { w: 16838, h: 11906, margin: 567 } : { w: 11906, h: 16838, margin: 1134 };
  if (print.width) page.w = Math.max(page.w, Math.ceil(print.width * 1440) + 2 * page.margin);
  const usable = print.width ? Math.round(print.width * 1440) : page.w - 2 * page.margin, size = print.size || (landscape ? 8 : 9);
  const need = m.columns.map((c, i) => Math.min(48, Math.max(6, ...String(c.label).split(/\s+/).map(w => w.length), ...m.groups.flatMap(g => g.cells.map(r => String(r[i] ?? '').split('\n').reduce((a, l) => Math.max(a, l.length), 0))))));
  const total = need.reduce((a, b) => a + b, 0), widths = need.map(n => Math.floor(usable * n / total));
  const blocks = [{ type: 'para', text: m.spec.title, bold: true, size: size + 2, after: 6 }];
  for (const g of m.groups) {
    if (m.grouped) blocks.push({ type: 'para', text: g.label, bold: true, size, before: 10, after: 4 });
    blocks.push({ type: 'table', widths, headers: m.headers, header: m.columns.map(c => c.label), headerFill: print.fill || 'F2F2F2', rows: g.cells.map(r => ({ cells: r.map(text => ({ text, span: 1 })) })) });
  }
  for (const n of m.notes) blocks.push({ type: 'para', text: n, size: size - 1, before: 6 });
  return writeTablesDocx({ blocks, font: print.font || 'Arial', size, page, landscape });
}

/** File names for an output: its title, without characters a file system refuses or a leading dot. */
export const outputStem = spec => String(spec.title || spec.id).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').replace(/^[.\s~$]+/, '').trim().slice(0, 100) || 'Output';
/** A saved file's name for an output of the summary page: its place in the paper, then its title (lib/results-files.mjs, the page's Download). */
export function fileStem(o, max = 120) {
  const clean = x => String(x || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').replace(/^[.\s~$]+/, '').trim();
  const place = clean(o.place?.label), title = clean(o.title) || clean(o.id) || 'Output';
  const whole = place && !title.toLowerCase().startsWith(place.toLowerCase()) ? `${place}. ${title}` : title;
  if (whole.length <= max) return whole;
  // a long title ends at a word, with an ellipsis, not mid-word
  const cut = whole.slice(0, max - 1), at = cut.lastIndexOf(' ');
  return `${(at > max / 2 ? cut.slice(0, at) : cut).replace(/[\s,;:.(–-]+$/, '')}…`;
}

/**
 * The output's files in the formats asked for (default: its exports), as the
 * folder writer takes them: `{ key: 'manuscript', stem, ext, data }`. PNG needs
 * a rasteriser (the app's svgToPng); without one it is skipped and named in `skipped`.
 */
export async function outputFiles(s, spec, formats = null, opts = {}) {
  if (queriesOf(spec?.query).some(q => q.from === 'results' || (q.at != null && q.at !== ''))) ({ s, spec } = await renderReady(s, spec, opts));
  return modelFiles(s, spec, renderOutput(s, spec), formats, opts);
}
/**
 * The state and spec a render made in one call reads (a Node tool, a project's build): the results source loaded, and for a query with
 * `at` the project as that commit or date left it, read from the folder's history first. renderOutput is synchronous and asks to be
 * called again while these load, which a call made once cannot do (docs/Datasets_as_queries_2026-11.md). The query then runs on that
 * state without `at`, as the MCP query does. `folder`: whose history `at` reads (tools/backup-refs.mjs readOnlyFolder in Node; without
 * one, the app's open folder).
 */
export async function renderReady(s, spec, { folder = null } = {}) {
  const q = spec?.query;
  if (!q || typeof q !== 'object') return { s, spec };
  // the query and the queries its joins run (lib/project-query.mjs queriesOf): each source loaded, each `at` read (lib/as-of.mjs readyAsOf)
  const all = queriesOf(q);
  if (all.some(x => x.from === 'results')) await import('./results-source.mjs');
  if (all.some(x => x.from === 'dependencies' || x.from === 'link_issues')) await import('./deps-source.mjs');
  // the proofs of its studies when it asks for a column read from them (lib/project-query.mjs loadQueryProofs)
  if (!all.some(x => x.at != null && x.at !== '')) { await loadQueryProofs(s, q); return { s, spec }; }
  const { readyAsOf } = await import('./as-of.mjs'), r = await readyAsOf(s, q, { folder });
  await loadQueryProofs(r.s, r.query);
  return { s: r.s, spec: r.query === q ? spec : { ...spec, query: r.query } };
}
/** outputFiles of a model already rendered (renderOutput): the summary page's export renders each output once (lib/results-files.mjs). */
export async function modelFiles(s, spec, m, formats = null, { svgToPng = null, style = figureTokens(null, { medium: 'export' }), journal = null } = {}) {
  const want = formats?.length ? formats : spec.exports?.length ? spec.exports : spec.kind === 'chart' ? ['svg', 'csv'] : ['xlsx', 'docx', 'csv'];
  const stem = outputStem(spec), files = [], skipped = [];
  for (const ext of want) {
    if (ext === 'csv') files.push({ ext, data: outputCsv(m) });
    else if (ext === 'xlsx') files.push({ ext, data: await outputXlsx(m, s) });
    else if (ext === 'docx' && spec.kind === 'table') files.push({ ext, data: await outputDocx(m) });
    else if (ext === 'svg' && spec.kind === 'chart') files.push({ ext, data: chartSvg(m, { style, journal }) });
    // the vector PDF of the same drawing (lib/svg-pdf.mjs), for a journal that takes PDF figures
    else if (ext === 'pdf' && spec.kind === 'chart') files.push({ ext, data: svgToPdf(chartSvg(m, { style, journal }), { title: spec.title }) });
    else if (ext === 'png' && spec.kind === 'chart') { const png = svgToPng ? await svgToPng(chartSvg(m, { style, journal })).catch(() => null) : null; if (png) files.push({ ext, data: png }); else skipped.push('png'); }
    else skipped.push(ext);
  }
  // a chart of the change synthesis's effects records the effects it was drawn from: the hash its analysis run records (lib/analysis-run.mjs
  // effectsHash), so a figure drawn from another run is known (plan W9c)
  const drawnFrom = spec.kind === 'chart' && spec.query?.from === 'effects' ? { source: 'effects', effectsHash: hashOf(effectTable(s).rows) } : null;
  return { model: m, skipped, ...(drawnFrom ? { drawnFrom } : {}), files: files.map(f => ({ key: 'manuscript', stem, label: spec.title, kind: 'outputs', ...(drawnFrom ? { drawnFrom } : {}), ...f })) };
}

/** The output as text: each group's rows tab-separated, capped, with its notes. */
export function outputText(m, { maxChars = 12000, cell = 120 } = {}) {
  const clean = v => String(v ?? '').replace(/[\t\n\r]+/g, ' ').slice(0, cell);
  const out = [`${m.spec.title} | ${m.spec.kind === 'chart' ? `${m.spec.chart.type} chart` : 'table'} | ${m.source} | ${m.result.total} rows${m.grouped ? ` in ${m.groups.length} groups` : ''}`];
  let used = out[0].length, cut = false;
  for (const g of m.groups) {
    const lines = [...(m.grouped ? [`## ${g.label} (${g.rows.length})`] : []), m.columns.map(c => c.label).join('\t'), ...g.cells.map(r => r.map(clean).join('\t'))];
    for (const l of lines) { if (used + l.length + 1 > maxChars) { cut = true; break; } out.push(l); used += l.length + 1; }
    if (cut) break;
  }
  if (cut) out.push(`…cut at ${maxChars} characters; export the output for every row`);
  if (m.notes.length) out.push(`notes: ${m.notes.join(' | ')}`);
  return out.join('\n');
}

// ---- the table on screen -------------------------------------------------------------
const escHtml = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** A text cell longer than LONG_TEXT is long: it shows three lines and opens per row. A column whose cells are all SHORT_TEXT or
 *  less (a source, a date, a status) keeps them on one line. */
export const LONG_TEXT = 80, SHORT_TEXT = 24;
/**
 * How each column is drawn. A number sits right-aligned under its header and keeps its width. A text column whose cells
 * run past LONG_TEXT is long (three lines, opened per row); the longest of them grows into the width the other columns
 * leave, so a source, a date and a count keep their own width beside it instead of being spread across the pane. A long
 * column whose long cells are mostly database queries opens one concept to a line (queryLines). A short column keeps its cells
 * on one line; a column between the two keeps some width (16ch) beside a growing one rather than being cut to its longest word.
 *   [{ label, num, short, long, grow, query }]
 */
export function tableColumns(m, { abbreviate = true } = {}) {
  const cols = m.columns.map((c, j) => {
    let max = 0, long = 0, queries = 0;
    for (const g of m.groups) for (const r of g.cells) {
      // a cell named by its abbreviation is drawn as the abbreviation (bodyCell), so its column is as wide as that
      const v = (abbreviate && shortFormOf(r[j])) || String(r[j] ?? '');
      if (v.length > max) max = v.length;
      if (v.length > LONG_TEXT) { long++; if (looksLikeQuery(v)) queries++; }
    }
    const num = c.type === 'number';
    return { label: c.label, num, short: !num && max <= SHORT_TEXT, long: !num && max > LONG_TEXT, grow: false, query: !num && long > 0 && queries * 2 >= long, max };
  });
  const widest = cols.filter(c => c.long).sort((a, b) => b.max - a.max)[0];
  if (widest) widest.grow = true;
  return cols;
}
/** A header cell, and a body cell: a long one holds its text in a clamp, and a query's lines beside it for the open row. */
const kindOf = c => c.num ? 'num' : c.grow ? 'grow' : c.short ? 'out-short' : c.long ? '' : 'out-mid';
/** A heading of up to this many characters keeps one line on screen (data-line); a longer one wraps between its words. */
export const HEAD_LINE = 24;
export const headCell = c => `<th scope="col"${kindOf(c) ? ` class="${kindOf(c)}"` : ''}${String(c.label ?? '').length <= HEAD_LINE ? ' data-line' : ''}>${escHtml(c.label)}</th>`;
export function bodyCell(c, v, { abbreviate = true } = {}) {
  const short = c.num || !abbreviate ? '' : shortFormOf(v);
  if (short) return `<td${kindOf(c) ? ` class="${kindOf(c)}"` : ''}><span class="out-abbr" title="${escHtml(v)}">${escHtml(short)}</span></td>`;
  if (!c.long) return `<td${kindOf(c) ? ` class="${kindOf(c)}"` : ''}>${escHtml(v)}</td>`;
  const text = String(v ?? ''), lines = c.query && text.length > LONG_TEXT ? queryLines(text) : [];
  return `<td class="out-long${c.grow ? ' grow' : ''}"><div class="out-clamp">${escHtml(text)}</div>${lines.length > 1 ? `<div class="out-lines">${lines.map(l => `<span>${escHtml(l)}</span>`).join('')}</div>` : ''}</td>`;
}

/** The whole table for a printed page (a Lykos Report, 29 Nov 2026): every group and row, in the app's own table markup (tableColumns,
 *  headCell, bodyCell), each group under its caption, the notes after. cellClass(column label, value) may add a class to a body cell (a
 *  report's grade mark), which a printed page styles; long cells are not clamped on paper (the page's CSS opens them). */
export function tableHtml(m, { cellClass = null, caption = true } = {}) {
  // paper has no hover: a printed table keeps each cell whole, an abbreviated name with its words
  const cols = tableColumns(m, { abbreviate: false });
  const cell = (c, v) => { const k = cellClass?.(c.label, v); const h = bodyCell(c, v, { abbreviate: false }); return k ? h.replace(/^<td( class="([^"]*)")?/, (_, __, cl) => `<td class="${cl ? `${cl} ` : ''}${escHtml(k)}"`) : h; };
  const body = m.groups.map(g => `${m.grouped && caption ? `<p class="out-group-cap">${escHtml(g.label)}</p>` : ''}<table class="out-table"><thead><tr>${cols.map(headCell).join('')}</tr></thead><tbody>${
    g.cells.map(r => `<tr>${r.map((v, i) => cell(cols[i], v)).join('')}</tr>`).join('')}</tbody></table>`).join('');
  return `${body}${m.notes.length ? `<p class="out-notes">${escHtml(m.notes.join(' '))}</p>` : ''}`;
}

// ---- previews ----------------------------------------------------------------------
/** A small preview for a proposal or a chat answer: the first rows of the first groups, or the chart's first page. */
export function previewHtml(m, { rows = 8, groups = 2, width = 420 } = {}) {
  const notes = m.notes.length ? `<p class="meta out-preview-note">${escHtml(m.notes.join('; ').slice(0, 400))}</p>` : '';
  if (m.spec.kind === 'chart') return `<div class="chart-svg out-preview-chart">${chartSvg(m, { width, page: Math.max(rows, 12) })}</div>${notes}`;
  const cols = tableColumns(m);
  const body = m.groups.slice(0, groups).map(g => `${m.grouped ? `<p class="out-preview-cap">${escHtml(g.label)}</p>` : ''}<div class="out-table-wrap"><table class="out-table"><thead><tr>${cols.map(headCell).join('')}</tr></thead><tbody>${
    g.cells.slice(0, rows).map(r => `<tr>${r.map((v, i) => bodyCell(cols[i], v)).join('')}</tr>`).join('')}</tbody></table></div>${g.cells.length > rows ? `<p class="meta">${g.cells.length - rows} more rows</p>` : ''}`).join('');
  const more = m.groups.length > groups ? `<p class="meta">${m.groups.length - groups} more groups</p>` : '';
  return `${body}${more}${notes}`;
}
