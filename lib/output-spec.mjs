// Tables and figures as data (tables-and-figures amendment, 2026-09-28).
//
// An output is a spec: a query over the project (lib/project-query.mjs) and
// how to lay out its rows — a table, one table per group, or a chart — with
// its title, notes and export formats. The app, the assistant and an MCP
// client all create outputs by writing a spec; nothing about a new table or
// figure needs new code. Example:
//
//   { kind: 'table', title: 'Deformity studies',
//     query: { from: 'studies', collection: 'Table 5', select: ['Study', 'Study design', 'Deformity share'], sort: 'Study' },
//     columns: [{ col: 'Deformity share', label: 'Deformity (share of patients)' }],
//     notes: 'All: deformity is the study population.', exports: ['xlsx', 'docx', 'csv'] }
//
// Saved outputs keep immutable versions, like workflows (lib/flow-versions.mjs):
// `s.outputs = [{ id, versions: [{ n, at, author, message, summary, spec }] }]`.
// Every save that changes the spec adds a version; identical saves are skipped;
// restoring adds a version. Pure over plain objects: the app, Node tests and
// the MCP server share it.
import { validAppearance } from './output-appearance.mjs';
import { lib_datasets$queryDataset as queryDataset } from "../boot.mjs";
import { addonChart } from './addons.mjs';
import { runQuery, normalizeQuery, QueryError, normName } from './project-query.mjs';
import { assessmentRows, itemColumns } from './appraisal-summary.mjs';
import { lib_workflow$researchType as researchType } from "../boot.mjs";
import { lib_research_types$isPrimaryType as isPrimaryType } from "../boot.mjs";
import { stable, recordVersion } from './versions.mjs';
import { currentSpec, outputById, specKey, versionSpec } from './output-record.mjs';
export { currentSpec, outputById, specKey };
import { sameTableName } from './template-import.mjs';
import { isIdLabel } from './id-column.mjs';
import { COMPOSE_KEYS, PI_FIELDS, FORMATS, composeResult } from './output-compose.mjs';
import { lib_cells$columnsOf as columnsOf, lib_cells$cellsOf as cellsOf, lib_cells$patientReports as patientReports } from "../boot.mjs";

export const KINDS = ['table', 'chart'];
export const CHART_TYPES = ['bar', 'column', 'stacked', 'dot', 'forest', 'timeline', 'heat', 'pie', 'scatter', 'funnel', 'traffic-light', 'rob-summary'];
export { FORMATS };
export const EXPORTS = { table: ['xlsx', 'docx', 'csv'], chart: ['svg', 'pdf', 'png', 'csv', 'xlsx'] };
export const VERSION_LIMIT = 50;
// footer: false leaves the source line and notes off the exported figure (a journal figure, whose legend carries them); every type takes it
// widthIn, heightIn: the box (inches) an exported house figure must fit, a journal's page (Neurology: 6.8 × 8.5): the width is set and rows and type
// shrink to the height, type no smaller than the style's minimum (7 pt); every type takes them
const CHART_FIELDS = ['type', 'x', 'y', 'series', 'lo', 'hi', 'value', 'sort', 'page', 'xLabel', 'yLabel', 'log', 'ref', 'pooled', 'weight', 'interval', 'groupOrder', 'footer', 'xMin', 'xMax', 'intervalInline', 'widthIn', 'heightIn', 'decimals', 'yMin', 'yMax', 'axisTitle', 'yGroup', 'yGroupLabel', 'cell', 'totals', 'valueWhere', 'ramp', 'kNoun', 'nNoun', 'scaleLabel', 'labels', 'xOrder', 'totalsRamp', 'totalsScale', 'band', 'text', 'tint', 'measure', ...PI_FIELDS];
const ANY_TYPE = ['type', 'footer', 'widthIn', 'heightIn'];
const SPEC_FIELDS = ['id', 'kind', 'title', 'query', 'columns', 'groupRowsBy', 'chart', 'notes', 'exports', 'appearance', 'cellNotes', 'matrix'];
// a table as a matrix (lib/output-render.mjs matrixLayout): rows and cols (the two key columns), below (the cell), above (the mirror cell), order, diagonal, corner
const MATRIX_FIELDS = ['rows', 'cols', 'below', 'above', 'order', 'diagonal', 'corner'];
// Which chart fields each type reads, and which it must have.
const NEEDS = {
  bar: { required: ['x'], optional: ['y', 'sort', 'page', 'xLabel', 'yLabel'] },
  column: { required: ['x'], optional: ['y', 'sort', 'xLabel', 'yLabel'] },
  stacked: { required: ['x', 'series'], optional: ['y', 'sort', 'page', 'xLabel', 'yLabel'] },
  dot: { required: ['x', 'y'], optional: ['sort', 'page', 'xLabel', 'yLabel', 'ref'] },
  // pooled: a column whose truthy cell draws the row as a pooled diamond; weight: percent weights (box size); interval: a plain line (a prediction interval)
  // xMin, xMax: fixed axis limits (linear), a value beyond them drawn to the edge with an arrowhead; intervalInline: each prediction interval
  // drawn through the diamond of the pooled row before it, not as a row of its own
  // yLabel: the head of the names' column ("Study" without it; "Analysis" for sensitivity analyses); decimals: places of the printed estimates (2)
  // measure: the estimates' head ("SMCR (95% CI)") when xLabel is longer
  // axisTitle: false leaves the axis without a title where the head of the estimates' column names the measure (xLabel) and the page has no row to spare
  // band: a column whose change between groups draws a dashed rule across the figure (the classes over their indications); text: a column
  // printed beside the names under its label (each row's participants); tint: the pooled rows on a light grey band
  forest: { required: ['x', 'y', 'lo', 'hi'], optional: ['sort', 'page', 'xLabel', 'yLabel', 'log', 'ref', 'pooled', 'weight', 'interval', 'groupOrder', 'xMin', 'xMax', 'intervalInline', 'decimals', 'axisTitle', 'band', 'text', 'tint', 'measure', ...PI_FIELDS] },
  funnel: { required: ['x', 'y'], optional: ['ref', 'pooled', 'xLabel', 'yLabel', 'xMin', 'xMax'] },   // x the effect, y its standard error, ref the pooled line
  timeline: { required: ['x'], optional: ['y', 'xLabel', 'yLabel'] },
  // a grid (lib/figure-heat-grid.mjs) with any of: yGroup (the column naming each row's block, as a class over its indications; yGroupLabel
  // its head, yLabel the rows' head, xLabel the head over the columns), cell (count, value or both: "n / k"), totals (row and column totals),
  // valueWhere (the rows whose value is summed; the others count as rows and add nothing), log (the fill on a log scale), ramp (blue: the
  // GraphPad blues), kNoun and nNoun (what the rows and the value are, for the hover card and the scale), scaleLabel (the scale's title),
  // labels ("Deep brain stimulation=DBS; …": shorter names), xOrder ("DBS|RNS|…": the columns' order), totalsRamp (grey, orange or blue:
  // the row and column totals on a grade of their own, with its own scale) and totalsScale (that scale's title)
  heat: { required: ['x', 'y'], optional: ['value', 'xLabel', 'yLabel', 'yGroup', 'yGroupLabel', 'cell', 'totals', 'valueWhere', 'log', 'ramp', 'kNoun', 'nNoun', 'scaleLabel', 'labels', 'xOrder', 'totalsRamp', 'totalsScale'] },
  pie: { required: ['x'], optional: ['y', 'sort'] },   // parts of a whole: a few categories and their counts (the Data summary's Make)
  // two numbers, each row a point (the Data summary's Make); a bubble plot adds weight (point size), interval (the fitted line's rows), lo and
  // hi (its band) and ref (a horizontal reference line)
  // yMin, yMax: fixed limits of the y axis, a point beyond them drawn at the edge
  scatter: { required: ['x', 'y'], optional: ['xLabel', 'yLabel', 'weight', 'interval', 'lo', 'hi', 'ref', 'yMin', 'yMax'] },
  // risk of bias (lib/figure-house-render.mjs): x the study, every other shown column a domain of judgement words; a mark per judgement, or
  // one bar per domain with the share of studies at each level
  'traffic-light': { required: ['x'], optional: [] },
  'rob-summary': { required: ['x'], optional: [] },
};

export function chartFields(type) {
  const addon = addonChart(type);
  return addon ? { required: addon.fields.required, optional: [...addon.fields.optional, ...addon.options, 'xLabel', 'yLabel'] } : NEEDS[type];
}

const norm = normName;
export const newOutputId = () => `o${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/**
 * Checks a spec and brings it to its canonical shape. With the project state,
 * the query is run and every column the layout names must be a column of its
 * result. Returns `{ ok, spec, errors }`; each error says what to change, so a
 * model can correct its own spec.
 */
export function validateSpec(input, s = null) {
  const errors = [];
  const err = m => errors.push(m);
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, spec: null, errors: ['The spec must be a JSON object with kind, title and query.'] };
  const extra = Object.keys(input).filter(k => !SPEC_FIELDS.includes(k) && !['group_rows_by', 'groupBy'].includes(k));
  if (extra.length) err(`Unknown field${extra.length > 1 ? 's' : ''} ${extra.map(k => `"${k}"`).join(', ')}. Fields: ${SPEC_FIELDS.join(', ')}.`);
  if (input.groupBy != null && input.query && !input.query.groupBy) err('groupBy belongs inside query (it aggregates rows); to split a table into one table per value use groupRowsBy.');
  const spec = { id: input.id ? String(input.id) : newOutputId(), kind: input.kind, title: String(input.title ?? '').trim() };
  if (!/^[A-Za-z0-9][A-Za-z0-9_:-]{0,63}$/.test(spec.id)) err('id may hold letters, digits, "-", "_" and ":" (at most 64).');
  if (!KINDS.includes(spec.kind)) err(`kind must be "table" or "chart" (got ${JSON.stringify(input.kind)}).`);
  if (!spec.title) err('title is required: the caption readers see, e.g. "Follow-up by table".');
  if (spec.title.length > 160) err('title is longer than 160 characters.');
  if (input.query?.from === 'figure-recipe') {
    const q = input.query, type = new URLSearchParams(q.code).get('kind');
    if (typeof q.code !== 'string' || !type) err('A saved figure needs its Make a figure code, including kind.');
    if (Object.keys(q).some(k => !['from', 'code', 'places'].includes(k))) err('A figure recipe query accepts from, code and places.');
    if (Object.keys(input).some(k => !['id', 'kind', 'title', 'query', 'chart'].includes(k))) err('Keep chart and filter choices in the saved figure code.');
    if (q.places != null && (typeof q.places !== 'object' || Array.isArray(q.places) || Object.values(q.places).some(p => typeof p !== 'string'))) err('places maps output IDs to their printed labels.');
    if (spec.kind === 'chart' && (input.chart?.type !== type || Object.keys(input.chart || {}).length !== 1)) err('chart.type must match the saved figure kind.');
    if (spec.kind === 'table' && input.chart) err('A saved table has no chart.');
    return { ok: !errors.length, spec: errors.length ? null : { ...spec, query: { ...q }, ...(spec.kind === 'chart' ? { chart: { type } } : {}) }, errors };
  }
  // Stored without empty parts, so a spec reads as it was written.
  try { spec.query = Object.fromEntries(Object.entries(normalizeQuery(input.query)).filter(([k, v]) => v != null && v !== '' && !(Array.isArray(v) && !v.length) && !(k === 'scope' && v === 'included'))); } catch (e) { err(`query: ${e.message}`); }
  // a composed column's compose, when and empty (lib/output-compose.mjs) are kept aside while the column is read, then put back
  const composeOf = new Map();
  if (Array.isArray(input.columns) && input.columns.some(c => c && typeof c === 'object' && COMPOSE_KEYS.some(k => c[k] != null))) {
    input = { ...input, columns: input.columns.map((c, i) => {
      if (!c || typeof c !== 'object' || !COMPOSE_KEYS.some(k => c[k] != null)) return c;
      const o = { ...c }, kept = {}, cut = (k, v) => String(v).slice(0, k === 'when' ? 400 : 240);
      // a list of clauses (lib/output-compose.mjs): each a compose text or { compose, when, empty }, joined by join
      const list = Array.isArray(o.compose) ? o.compose : null;
      // (an empty join is kept: the clauses then run together)
      for (const k of COMPOSE_KEYS) { if (o[k] != null && (o[k] !== '' || (k === 'join' && list)) && !(k === 'compose' && list)) kept[k] = cut(k, o[k]); delete o[k]; }
      if (list) {
        if (!list.length || list.length > 24) err(`columns[${i}]: a list of clauses has 1 to 24 clauses.`);   // 24: a name for each coded value of a figure's groups (Sham #9: 14 indications)
        if (kept.when != null || kept.empty != null) err(`columns[${i}]: in a list of clauses each clause has its own when and empty.`);
        kept.compose = list.map((x, j) => { const y = typeof x === 'string' ? { compose: x } : x && typeof x === 'object' ? x : {};
          const bad = Object.keys(y).filter(k => !['compose', 'when', 'empty'].includes(k));
          if (bad.length || typeof y.compose !== 'string' || !y.compose) err(`columns[${i}].compose[${j}]: a clause is a compose text or { compose, when, empty }.`);
          return Object.fromEntries(['compose', 'when', 'empty'].filter(k => y[k] != null && y[k] !== '').map(k => [k, cut(k, y[k])])); });
      } else if (kept.join != null) err(`columns[${i}]: join belongs to a list of clauses (compose: [ … ]).`);
      if (kept.compose == null) err(`columns[${i}]: when and empty belong to a composed column; add compose ("{Estimate:2dp} ({CI lower:2dp} to {CI upper:2dp})").`);
      else if (o.format != null) err(`columns[${i}]: a composed column gives each part its format ({Estimate:2dp}), not format.`);
      composeOf.set(i, kept);
      return o;
    }) };
  }
  if (input.columns != null) {
    if (!Array.isArray(input.columns)) err('columns must be a list of { col, label, format, hidden } or column names.');
    else spec.columns = input.columns.map((c, i) => {
      const o = typeof c === 'string' ? { col: c } : c && typeof c === 'object' ? { ...c } : null;
      if (!o || !o.col) { err(`columns[${i}] needs col: a column of the query result.`); return null; }
      const bad = Object.keys(o).filter(k => !['col', 'label', 'headingGroup', 'format', 'hidden'].includes(k));
      if (bad.length) err(`columns[${i}]: unknown field ${bad.map(k => `"${k}"`).join(', ')}; use col, label, headingGroup, format, hidden.`);
      if (o.format != null && !FORMATS.includes(o.format)) err(`columns[${i}].format must be one of ${FORMATS.join(', ')}.`);
      return { col: String(o.col), ...(o.headingGroup ? { headingGroup: String(o.headingGroup).slice(0,120) } : {}), ...(o.label ? { label: String(o.label).slice(0, 120) } : {}), ...(o.format ? { format: o.format } : {}), ...(o.hidden ? { hidden: true } : {}) };
    }).filter(Boolean);
  }
  if (input.cellNotes != null) {
    if (spec.kind !== 'table' || !Array.isArray(input.cellNotes)) err('Cell notes require a table and a list of notes.');
    else spec.cellNotes = input.cellNotes.flatMap(n => {
      if (!n || !['keyColumn','keyValue','column','text'].every(k => typeof n[k] === 'string' && n[k].trim())) { err('Each cell note needs a key column, key value, target column and text.'); return []; }
      return [{keyColumn:n.keyColumn,keyValue:n.keyValue,column:n.column,text:n.text.trim()}];
    });
  }
  if (input.matrix != null) {
    const mx = input.matrix, bad = mx && typeof mx === 'object' && !Array.isArray(mx) ? Object.keys(mx).filter(k => !MATRIX_FIELDS.includes(k)) : null;
    if (spec.kind !== 'table' || !bad) err('matrix belongs to a table and is { rows, cols, below, above, order, diagonal, corner }.');
    else if (bad.length) err(`matrix: unknown field ${bad.map(k => `"${k}"`).join(', ')}; use ${MATRIX_FIELDS.join(', ')}.`);
    else if (!['rows', 'cols', 'below'].every(k => typeof mx[k] === 'string' && mx[k].trim())) err('matrix needs rows and cols (the two key columns) and below (the column of the cell).');
    else spec.matrix = Object.fromEntries(MATRIX_FIELDS.filter(k => mx[k] != null && (mx[k] !== '' || k === 'diagonal')).map(k => [k, String(mx[k]).slice(0, k === 'order' ? 600 : 120)]));
  }
  const groupRows = input.groupRowsBy ?? input.group_rows_by;
  if (groupRows != null && groupRows !== '') spec.groupRowsBy = String(groupRows);
  if (composeOf.size && spec.columns?.length === input.columns.length) for (const [i, kept] of composeOf) Object.assign(spec.columns[i], kept);
  if (spec.kind === 'chart') {
    const c = input.chart;
    if (!c || typeof c !== 'object') err(`A chart needs chart: { type, x, y, … }; type is one of ${CHART_TYPES.join(', ')}.`);
    else {
      // an addon's chart type (lib/addons.mjs) brings its own fields: columns it maps, and plain options (a scale's name, an MCID)
      const ac = CHART_TYPES.includes(c.type) ? null : addonChart(c.type);
      const fields = ac ? [...new Set([...CHART_FIELDS, ...ac.fields.required, ...ac.fields.optional, ...ac.options])] : CHART_FIELDS;
      const bad = Object.keys(c).filter(k => !fields.includes(k));
      if (bad.length) err(`chart: unknown field ${bad.map(k => `"${k}"`).join(', ')}. Fields: ${fields.join(', ')}.`);
      if (!CHART_TYPES.includes(c.type) && !ac) err(`chart.type must be one of ${CHART_TYPES.join(', ')} (got ${JSON.stringify(c.type)}).`);
      else {
        const need = chartFields(c.type);
        for (const f of need.required) if (c[f] == null || c[f] === '') err(`A ${c.type} chart needs chart.${f}${f === 'x' ? ' (the category or label column)' : f === 'y' ? ' (the numeric column)' : f === 'series' ? ' (the column that splits each bar)' : ''}.`);
        const unused = fields.filter(f => !ANY_TYPE.includes(f) && c[f] != null && !need.required.includes(f) && !need.optional.includes(f));
        if (unused.length) err(`A ${c.type} chart does not use ${unused.map(f => `chart.${f}`).join(', ')}.`);
        if (spec.groupRowsBy && !['bar', 'dot', 'forest'].includes(c.type)) err('groupRowsBy splits bar, dot and forest charts into sections; other chart types cannot use it.');
      }
      if (c.cell != null && !['count', 'value', 'both'].includes(c.cell)) err('chart.cell is count, value or both.');
      if (c.ramp != null && c.ramp !== '' && c.ramp !== 'blue') err('chart.ramp is blue, or left out for the style\'s own ramp.');
      if ((c.cell === 'value' || c.cell === 'both') && (c.value == null || c.value === '')) err('chart.cell value and both need chart.value, the column summed in each cell.');
      if (c.sort != null && !['value', '-value', 'label', '-label', 'none'].includes(c.sort)) err('chart.sort is value, -value, label, -label or none.');
      if (c.piLo != null && c.sort != null && c.sort !== 'none') err('A forest with prediction-interval rows (piLo, piHi) keeps the query\'s order: sort in query.sort, not chart.sort, so each interval stays under its row.');
      if ((c.piLo != null) !== (c.piHi != null)) err('chart.piLo and chart.piHi go together: the lower and upper limit of the prediction interval.');
      if (c.log && c.ref != null && c.ref !== '' && !(Number(c.ref) > 0)) err('On a log scale chart.ref must be above 0 (1 is no effect for a ratio).');
      if (c.page != null && !(Number.isInteger(c.page) && c.page >= 5 && c.page <= 200)) err('chart.page is the rows per page, a whole number from 5 to 200.');
      for (const f of ['ref', 'xMin', 'xMax', 'yMin', 'yMax', 'widthIn', 'heightIn']) if (c[f] != null && c[f] !== '' && !Number.isFinite(Number(c[f]))) err(`chart.${f} must be a number.`);
      if (c.xMin != null && c.xMax != null && !(Number(c.xMin) < Number(c.xMax))) err('chart.xMin must be below chart.xMax.');
      if (c.yMin != null && c.yMax != null && !(Number(c.yMin) < Number(c.yMax))) err('chart.yMin must be below chart.yMax.');
      if (c.decimals != null && c.decimals !== '' && !(Number.isInteger(Number(c.decimals)) && Number(c.decimals) >= 0 && Number(c.decimals) <= 4)) err('chart.decimals must be a whole number from 0 to 4.');
      if (c.log && (c.xMin != null || c.xMax != null)) err('chart.xMin and chart.xMax are limits of a linear axis; a log axis sets its own.');
      for (const [f, lo, hi] of [['widthIn', 1, 20], ['heightIn', 1, 30]]) if (c[f] != null && !(Number(c[f]) >= lo && Number(c[f]) <= hi)) err(`chart.${f} is in inches, from ${lo} to ${hi}.`);
      spec.chart = Object.fromEntries(fields.filter(f => c[f] != null && c[f] !== '').map(f => [f, ['page', 'ref', 'xMin', 'xMax', 'yMin', 'yMax', 'widthIn', 'heightIn', 'decimals'].includes(f) ? Number(c[f]) : ['log', 'footer', 'intervalInline', 'totals', 'tint'].includes(f) ? Boolean(c[f]) : f === 'axisTitle' ? !/^(false|no|0)$/i.test(String(c[f])) : String(c[f])]));
    }
  } else if (input.chart != null) err('Only a chart has chart settings; set kind to "chart" or remove chart.');
  if (input.appearance != null) {
    if (validAppearance(input.appearance)) spec.appearance = structuredClone(input.appearance);
    else err('Choose a valid publication appearance, font size, palette and print width.');
  }
  if (input.notes != null) { spec.notes = String(input.notes).trim().slice(0, 2000); if (!spec.notes) delete spec.notes; }
  if (input.exports != null) {
    const allowed = EXPORTS[spec.kind] || [];
    const list = Array.isArray(input.exports) ? input.exports : [input.exports];
    const bad = list.filter(x => !allowed.includes(x));
    if (bad.length) err(`exports for a ${spec.kind || 'output'}: ${allowed.join(', ')} (not ${bad.join(', ')}).`);
    spec.exports = [...new Set(list.filter(x => allowed.includes(x)))];
  }
  // The query runs, and what the layout names must be columns of its result.
  if (s && spec.query && !errors.length) {
    try {
      // composed columns are columns of the result the layout reads (lib/output-compose.mjs; their parts are checked as it composes)
      const r = composeResult(runQuery(s, { ...spec.query, limit: 1, offset: 0 }), spec, v => String(v ?? ''), FORMATS);
      const names = r.columns.map(c => c.label);
      const known = ref => r.columns.some(c => norm(c.label) === norm(ref) || norm(c.id) === norm(ref));
      // a column named as the query's select named it ("Study", read as Study label) is that result column, and the spec says its label
      // (assistant task set, 15 Nov 2026: both free models named the select's word and the spec was refused)
      const sel = normalizeQuery(spec.query).select, bySelect = ref => { if (sel.length !== r.columns.length) return null;
        const j = sel.findIndex(x => norm(typeof x === 'object' && x ? x.col ?? x.column : x) === norm(ref)); return j >= 0 ? r.columns[j].label : null; };
      const need = (ref, where, put) => { if (ref == null || known(ref)) return; const label = bySelect(ref);
        if (label) put(label); else err(`${where} "${ref}" is not a column of the query result. Result columns: ${names.join(', ')}.`); };
      for (const [i, c] of (spec.columns || []).entries()) need(c.col, `columns[${i}].col`, v => { c.col = v; });
      for (const n of spec.cellNotes || []) {
        need(n.keyColumn, 'Cell note key', v => { n.keyColumn = v; });
        need(n.column, 'Cell note target', v => { n.column = v; });
      }
      need(spec.groupRowsBy, 'groupRowsBy', v => { spec.groupRowsBy = v; });
      const ac = spec.chart && addonChart(spec.chart.type);
      if (spec.chart) for (const f of ac ? [...ac.fields.required, ...ac.fields.optional] : ['x', 'y', 'series', 'lo', 'hi', 'value', 'yGroup', 'weight', 'pooled', 'interval']) need(spec.chart[f], `chart.${f}`, v => { spec.chart[f] = v; });
    } catch (e) { err(e instanceof QueryError ? `query: ${e.message}` : `query failed: ${e.message}`); }
  }
  return { ok: !errors.length, spec: errors.length ? null : spec, errors };
}

// ---- versions ------------------------------------------------------------------
const PARTS = [['title', 'title'], ['appearance', 'appearance'], ['kind', 'kind'], ['columns', 'columns'], ['groupRowsBy', 'row groups'], ['notes', 'notes'], ['cellNotes','cell notes'], ['exports', 'exports']];
const QUERY_PARTS = { from: 'source', dataset: 'dataset', template: 'template', collection: 'collection', scope: 'scope', select: 'columns selected', where: 'filter', groupBy: 'grouping', aggregate: 'aggregates', sort: 'sort', limit: 'limit', offset: 'offset' };
const CHART_PARTS = { type: 'chart type', x: 'x', y: 'y', series: 'series', lo: 'lower limit', hi: 'upper limit', value: 'value', sort: 'bar order', page: 'rows per page', xLabel: 'x label', yLabel: 'y label', log: 'log scale', ref: 'reference line', piLo: 'prediction interval lower', piHi: 'prediction interval upper', piLabel: 'prediction interval label' };
const same = (a, b) => stable(a ?? null) === stable(b ?? null);
const emptyish = v => v == null || (Array.isArray(v) && !v.length);

/** What changed between two specs, by part: `[{ part, label, before, after }]`. */
export function diffSpecs(before = {}, after = {}) {
  const out = [];
  for (const [k, label] of PARTS) if (!same(before[k], after[k])) out.push({ part: k, label, before: before[k], after: after[k] });
  for (const [k, label] of Object.entries(QUERY_PARTS)) { const a = before.query?.[k], b = after.query?.[k]; if (!(emptyish(a) && emptyish(b)) && !same(a, b)) out.push({ part: `query.${k}`, label, before: a, after: b }); }
  for (const [k, label] of Object.entries(CHART_PARTS)) { const a = before.chart?.[k], b = after.chart?.[k]; if (!same(a, b)) out.push({ part: `chart.${k}`, label, before: a, after: b }); }
  return out;
}
/** "Changed title; changed filter and sort". */
export function describeSpecDiff(d) {
  if (!d.length) return 'No changes';
  const labels = [...new Set(d.map(x => x.label))];
  const text = `Changed ${labels.slice(0, 5).join(', ')}${labels.length > 5 ? ` and ${labels.length - 5} more` : ''}`;
  return text.replace(/, ([^,]+)$/, ' and $1');
}
/** Adds a version unless the spec equals the latest. Returns `{ versions, version }`; version is null when nothing changed (lib/versions.mjs). */
export const recordOutputVersion = (list = [], spec, { author = 'You', message = '', at = new Date().toISOString(), restoredFrom } = {}) =>
  recordVersion(list, spec, { field: 'spec', key: specKey, summarize: (a, b) => describeSpecDiff(diffSpecs(a, b)), author, message, at, restoredFrom, limit: VERSION_LIMIT });

export { outputTitle, recipePlaces, withRecipePlaces, savedOutputEntries } from './output-record.mjs';

/**
 * Saves a spec on the state object as a new version of its output (created
 * when new). Mutates `s` — call inside the store's update(). Returns `{ entry, version }`.
 */
export function saveOutput(s, spec, opts = {}) {
  s.outputs ||= [];
  let entry = s.outputs.find(o => o.id === spec.id);
  if (!entry) { entry = { id: spec.id, versions: [] }; s.outputs.push(entry); }
  const ref = spec.query?.from === 'dataset' && queryDataset(s, spec.query.dataset);
  const saved = ref ? { ...spec, query: { ...spec.query, dataset: ref.id } } : spec;
  if (entry.datasetBindings?.[entry.versions.at(-1)?.n] && specKey(currentSpec(entry)) === specKey(saved)) return { entry, version: null };
  const { versions, version } = recordOutputVersion(entry.versions, { ...saved, id: entry.id }, opts);
  if (entry.datasetBindings && version) {
    const retained = new Set(versions.map(v => String(v.n)));
    for (const n of Object.keys(entry.datasetBindings)) if (!retained.has(n)) delete entry.datasetBindings[n];
  }
  entry.versions = versions;
  return { entry, version };
}
/** Version `n` of an output, saved again as a new version. */
export function restoreOutput(s, id, n, opts = {}) {
  const entry = outputById(s, id); if (!entry) throw new Error('That output is not in the project.');
  const v = entry.versions.find(x => x.n === n); if (!v) throw new Error('That version is no longer kept.');
  return saveOutput(s, versionSpec(entry, v), { ...opts, message: `Restored v${n}`, restoredFrom: n });
}
export function removeOutput(s, id) { s.outputs = (s.outputs || []).filter(o => o.id !== id); }

// ---- built-in examples -------------------------------------------------------------
/**
 * The figures the app already draws, as specs: read-only examples to open and
 * duplicate. The PRISMA flow is its own diagram, listed with where it lives.
 */
export function builtinOutputs(s) {
  const cells = cellsOf(s), tpl = (s.templates || []).find(t => cells.some(r => r.column.startsWith(`${t.id}.`)));
  // the evidence table whole: every column of the extraction table but its ID and its grouping columns (Main table, a group's share), which
  // the person adds with the table's column chooser (withTableChoice)
  const cols = tpl ? (tpl.columns || []).filter(c => !c.groupKey && !/\.main_table$/.test(c.id)).map(c => c.label) : ['Design', 'Population', 'Intervention', 'Comparator', 'Outcome definition'];
  const list = [
    { id: 'builtin:year', kind: 'chart', title: 'Publications per year', query: { from: 'studies', groupBy: ['Year'], aggregate: ['count'], sort: 'Year' }, chart: { type: 'column', x: 'Year', y: 'Count' }, exports: ['svg', 'png', 'csv'] },
    { id: 'builtin:collections', kind: 'chart', title: 'Included studies by collection', query: { from: 'studies', groupBy: ['collection'], aggregate: ['count'], sort: '-Count' }, chart: { type: 'bar', x: 'Collection', y: 'Count', xLabel: 'Studies' }, exports: ['svg', 'png', 'csv'] },
    { id: 'builtin:evidence', kind: 'table', title: tpl ? tpl.name : 'Evidence table', query: { from: 'studies', ...(tpl ? { template: tpl.id } : { template: 'default' }), select: ['Study label', 'Year', ...cols.filter(c => !/^(id|study)$/i.test(c))] }, exports: ['xlsx', 'docx', 'csv'] },
  ];
  // Patient data, the search log and the appraisal are the tables a patient-level review's supplement holds.
  const people = patientReports(s);
  if (people.length) {
    const cols = columnsOf(s, 'patients').filter(c => people.some(p => p[c.id] != null && p[c.id] !== ''));
    const yearCol = cols.find(c => c.id === 'year'), caseCol = cols.find(c => c.id === 'case_no');
    const shown = cols.filter(c => c.id !== 'label' && c.id !== 'year').map(c => c.name);
    const pcols = columnsOf(s, 'patients'), groupCol = pcols.find(c => c.role === 'group'), timeCol = pcols.find(c => c.role === 'time'), eventCol = pcols.find(c => c.role === 'event');
    list.push({ id: 'builtin:cases', kind: 'table', title: 'Included cases',
      query: { from: 'patients', select: ['Study', ...(yearCol ? [yearCol.name] : []), ...shown], sort: [...(yearCol ? [`-${yearCol.name}`] : []), 'Study', ...(caseCol ? [caseCol.name] : [])] },
      ...(yearCol ? { columns: ['Study', ...shown].map(col => ({ col })) } : {}), notes: 'One row per patient, newest report first, then alphabetically; multi-patient reports keep their case numbers.', exports: ['xlsx', 'docx', 'csv'] });
    if (groupCol && timeCol && eventCol) list.push({ id: 'builtin:strategy', kind: 'table', title: `Patients, events and follow-up by ${groupCol.name.toLowerCase()}`,
      query: { from: 'patients', groupBy: [groupCol.name], aggregate: ['count as Patients', `sum(${eventCol.name}) as Events`, `sum(${timeCol.name}) as Person-time`], sort: groupCol.name }, exports: ['xlsx', 'docx', 'csv'] });
  }
  if ((s.searches || []).length) list.push({ id: 'builtin:searches', kind: 'table', title: 'Search strategies and yields',
    query: { from: 'searches', select: ['Source', 'Query', 'Date', 'Records retrieved'] }, notes: 'One row per search in the log, as run.', exports: ['xlsx', 'docx', 'csv'] });
  const graded = assessmentRows(s);
  if (graded.length) list.push({ id: 'builtin:appraisal', kind: 'table', title: 'Appraisal by study',
    query: { from: 'assessments', select: ['Study', 'Tool', ...itemColumns(graded).map(c => c.short), 'Items met', 'Items applicable', 'Risk of bias'], sort: 'Study' }, groupRowsBy: 'Tool',
    notes: 'Yes = criterion met; No = not met; Unclear = insufficient information; Not applicable = leaves the denominator.', exports: ['xlsx', 'docx', 'csv'] });
  return list.map(spec => ({ id: spec.id, builtin: true, versions: [{ n: 1, at: '', author: 'Lykos', message: '', summary: 'Built in', spec: withTableChoice(s, spec) }] }));
}

/**
 * A table drawn from the extraction as the person chose it (`s.tableChoices[spec.id]`: `{ select, perArm }`): its columns, any of the
 * extraction table's (the grouping columns the Data summary leaves unanalysed among them), and one row per arm instead of a study's arms
 * joined with ";" in one row. A spec without a choice is returned as it is.
 */
export function withTableChoice(s, spec) {
  const c = s?.tableChoices?.[spec?.id];
  if (!c || spec.kind !== 'table' || !spec.query || !['studies', 'arms', undefined].includes(spec.query.from)) return spec;
  const q = { ...spec.query, select: Array.isArray(c.select) && c.select.length ? c.select.slice() : (spec.query.select || []).slice() };
  if (c.perArm) {
    q.from = 'arms';
    if (!q.select.some(l => /^arm label$/i.test(l))) q.select.splice(q.select.findIndex(l => /^study( label)?$/i.test(l)) + 1, 0, 'Arm label');
  } else if (q.from === 'arms' && spec.query.from !== 'arms') q.from = 'studies';
  return { ...spec, query: q };
}
/** The extraction columns a table may show: every column of its table but its ID (its grouping columns among them), the study's label and year first. */
export function tableColumnChoices(s, spec) {
  const q = spec?.query || {}, t = (s.templates || []).find(x => x.id === q.template || sameTableName(x.name, q.template || ''));
  if (!t) return [];
  return ['Study label', 'Year', ...t.columns.filter(c => !isIdLabel(c.label)).map(c => c.label || c.id)];
}
export const BUILTIN_LINKS = [{ id: 'builtin:prisma', title: 'PRISMA flow diagram', kind: 'chart', view: 'reporting', source: 'Screening decisions and counts', label: 'Screening decisions' }];
export function builtinLinks(state) {
  const type = researchType(state);
  if (isPrimaryType(type.id)) return [{ id:'builtin:participant-flow', title:'Participant flow', kind:'chart', view:'reporting', section:'participant-flow', source:'Recorded participant populations', label:'Participants' }];
  return type.kind === 'review' ? BUILTIN_LINKS.map(link => ({...link,section:'flow'})) : [];
}
export const isBuiltin = id => String(id || '').startsWith('builtin:');

// What an output reads, in a word or two for a list column (the whole sourceLine is its tooltip): the extraction table it reads when it
// reads one, else what it is drawn from. One map, so every list names a source alike.
const SOURCE_LABEL = { studies: 'Studies', records: 'Records', arms: 'Study arms', values: 'Values', screening: 'Screening decisions', collections: 'Collections', searches: 'Searches',
  appraisal: 'Appraisal', assessments: 'Appraisal', analysis: 'Analysis', criteria: 'Criteria', runs: 'Workflow runs', patients: 'Patient data',
  certainty: 'Certainty', search_yield: 'Search yields', analyses: 'Kept analyses', syntheses: 'Syntheses', results: 'Analysis results', effects: 'Synthesis effects',
  changes: 'Change data', dependencies: 'Dependencies', link_issues: 'Link issues' };
/** A source's name in a list: the map's, else the source id with a capital (never "certainty" in lower case beside "Patient data"). */
const sourceName = from => SOURCE_LABEL[from] || (from ? String(from).charAt(0).toUpperCase() + String(from).slice(1).replace(/_/g, ' ') : 'Studies');
export function sourceLabel(spec, s = null) {
  const q = spec?.query || {};
  if (q.from === 'figure-recipe') return 'Make a figure';
  const tpl = q.template && q.template !== 'default' ? (s && (s.templates || []).find(t => t.id === q.template || sameTableName(t.name, q.template))?.name) || q.template : '';
  if (q.from === 'dataset' && s) return queryDataset(s, q.dataset)?.name || q.dataset || 'Dataset';
  return tpl || sourceName(q.from || 'studies');
}
/** One line on what an output reads, for lists: "Studies · Evidence table v12 · Table 5". */
export function sourceLine(spec, s = null) {
  if (spec?.query?.from === 'figure-recipe') return 'Make a figure, ' + (new URLSearchParams(spec.query.code).get('data') || 'Studies');
  const q = spec?.query || {};
  const from = q.from === 'screening' ? 'Screening' : sourceName(q.from || 'studies');
  const tpl = q.template && s ? ((s.templates || []).find(t => t.id === q.template || sameTableName(t.name, q.template))?.name || q.template) : q.template;
  if (q.from === 'dataset' && s) return ['Dataset', queryDataset(s, q.dataset)?.name || q.dataset].filter(Boolean).join(', ');
  return [from, tpl && tpl !== 'default' ? tpl : '', q.collection || ''].filter(Boolean).join(', ');
}
