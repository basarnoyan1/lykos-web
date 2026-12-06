// Composed cells and prediction-interval rows of a saved output (docs/Datasets_as_queries_2026-11.md, "Not built yet": an output column
// that composes cells, and a prediction interval as a row of its own). Both act on the query's result before the output lays it out, so a
// table lists a composed column like any other and a chart field names it by its `col`:
//   columns: [{ col: 'Sham SMCR (95% CI)', compose: '{Estimate:2dp} ({CI lower:2dp} to {CI upper:2dp})', when: 'Trials>=3',
//               empty: 'not pooled (<3 trials)' }]
//     compose  text with parts {column} or {column:format}: a column of the result by label or id; format one of FORMATS (text, integer,
//              number, 1dp, 2dp, 3dp, 4dp, percent, p; 4dp a slope per week, Sham #26). "{{" and "}}" are a brace
//     when     the where syntax over the result's columns (lib/project-query.mjs parseWhere): rows that fail it take `empty`
//     empty    the cell when the row fails `when` or a part's column is empty (default: an empty cell); it may have parts of its own, so
//              compose and empty are an if and an else (compose 'Primary coding', when 'Analysis=SG-INV', empty '{Title}')
//              A compose of text alone needs a `when`: it is the text of the rows that meet it
//     a list   compose: [clause, …] with join (default "; "): each clause a compose text or { compose, when, empty } made as above, the
//              cell the clauses that are not blank, joined (23 Nov 2026: a note of independent clauses, Sham #38's "Associated by the
//              protocol rule; Progressive against Not progressive"). when and empty then belong to each clause, not to the column
//   chart: { type: 'forest', …, piLo: 'PI lower', piHi: 'PI upper', piLabel: 'Prediction interval' }
//     after each row with a number in both, a row of its own: the label in chart.x, the interval in chart.lo and chart.hi, not pooled,
//     and marked as an interval (chart.interval when it is named, else the column INTERVAL_COL the forest reads)
// No composed value is stored: the output is the query, and the cell is made each time it renders.
import { lib_query_conditions$parseWhere as parseWhere, lib_query_conditions$matches as matches, lib_query_conditions$normName as norm, lib_query_conditions$QueryError as QueryError } from "../boot.mjs";

export const COMPOSE_KEYS = ['compose', 'when', 'empty', 'join'];
/** A composed column's clauses: [{ compose, when, empty }], one for a single compose text, each of a list's otherwise. */
export const clausesOf = c => (Array.isArray(c.compose) ? c.compose.map(x => (typeof x === 'string' ? { compose: x } : x || {})) : [{ compose: c.compose, when: c.when, empty: c.empty }]);
const isComposed = c => (Array.isArray(c?.compose) ? c.compose.length > 0 : c?.compose != null && c.compose !== '');
export const INTERVAL_COL = 'Prediction interval row';
export const PI_FIELDS = ['piLo', 'piHi', 'piLabel'];
// the formats of an output column and of a composed part (output-spec.mjs FORMATS is this list)
export const FORMATS = ['text', 'integer', 'number', '1dp', '2dp', '3dp', '4dp', 'percent', 'p'];

/** The parts of a compose text: [{ text } | { ref, format }]. Throws on an unclosed brace or an unknown format. */
export function composeParts(template, formats = FORMATS, { literal = false } = {}) {
  const t = String(template ?? ''), parts = [];
  let lit = '';
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if ((ch === '{' || ch === '}') && t[i + 1] === ch) { lit += ch; i++; continue; }
    if (ch === '}') throw new QueryError(`compose "${t}": a "}" with no "{" (write "}}" for a brace)`);
    if (ch !== '{') { lit += ch; continue; }
    const end = t.indexOf('}', i);
    if (end < 0) throw new QueryError(`compose "${t}": a "{" with no "}" (write "{{" for a brace)`);
    const inner = t.slice(i + 1, end).trim(), colon = inner.lastIndexOf(':');   // lint-cells: not a cell key (a column name before its format)
    const tail = colon > 0 ? inner.slice(colon + 1).trim() : '';
    const [ref, format] = colon > 0 && formats.includes(tail) ? [inner.slice(0, colon).trim(), tail] : [inner, null];
    if (!ref) throw new QueryError(`compose "${t}": an empty part {}`);
    if (lit) { parts.push({ text: lit }); lit = ''; }
    parts.push({ ref, format });
    i = end;
  }
  if (lit) parts.push({ text: lit });
  if (!literal && !parts.some(p => p.ref)) throw new QueryError(`compose "${t}" names no column: write {column} or {column:format}`);
  return parts;
}

/** The column names a composed column reads: its parts and its `when`. */
export function composeRefs(c, formats = FORMATS) {
  const lit = { literal: true };
  return clausesOf(c).flatMap(x => [...composeParts(x.compose, formats, { literal: !!x.when }), ...(x.empty ? composeParts(x.empty, formats, lit) : [])].filter(p => p.ref).map(p => p.ref)
    .concat(parseWhere(x.when || '').map(w => w.col)));
}

const at = (columns, ref) => columns.findIndex(c => norm(c.label) === norm(ref) || norm(c.id) === norm(ref));
const blank = v => v == null || v === '' || (Array.isArray(v) && !v.length);

/**
 * The result with each composed column of spec.columns appended (type text, label its `col`) and, for a forest with piLo and piHi, a
 * prediction-interval row after each row that has both. `format(v, format, type)` formats a part (output-render.mjs formatCell).
 * Returns the result unchanged when the spec has neither.
 */
export function composeResult(result, spec, format, formats = FORMATS) {
  const composed = (spec.columns || []).filter(isComposed);
  const c = spec.chart, pi = c?.type === 'forest' && c.piLo && c.piHi;
  if (!composed.length && !pi) return result;
  let columns = [...result.columns], rows = result.rows.map(r => [...r]), refs = [...(result.refs || [])], keys = result.keys ? [...result.keys] : null;
  const need = (ref, where) => { const i = at(columns, ref); if (i < 0) throw new QueryError(`${where}: "${ref}" is not a column of the query result: name it in query.select (a query without select keeps its first 8 columns; a column the select renames is read by its new name). Result columns: ${columns.map(x => x.label).join(', ')}`); return i; };
  for (const col of composed) {
    const placed = (text, opts) => composeParts(text, formats, opts).map(p => p.ref ? { ...p, i: need(p.ref, `Column "${col.col}"`) } : p);
    const fill = (r, ps) => ps.every(p => !p.ref || !blank(r[p.i])) ? ps.map(p => p.ref ? format(r[p.i], p.format, columns[p.i].type) : p.text).join('') : '';
    // each clause: its parts, its when and its empty, read as a single composed cell is
    const clauses = clausesOf(col).map(x => ({ parts: placed(x.compose, { literal: !!x.when }), conds: parseWhere(x.when || '').map(w => ({ ...w, i: need(w.col, `Column "${col.col}", when`) })),
      empty: x.empty == null || x.empty === '' ? [] : placed(String(x.empty), { literal: true }) }));
    const cell = (r, { parts, conds, empty }) => (conds.every(w => matches(r[w.i], w.op, w.value)) && parts.every(p => !p.ref || !blank(r[p.i])) ? fill(r, parts) : fill(r, empty));
    const sep = Array.isArray(col.compose) ? String(col.join ?? '; ') : '';
    if (at(columns, col.col) >= 0) throw new QueryError(`Column "${col.col}" composes a cell, and the result already has a column of that name: name it otherwise`);
    columns.push({ id: col.col, label: col.col, type: 'text' });
    for (const r of rows) r.push(clauses.map(x => cell(r, x)).filter(t => t !== '').join(sep));
  }
  if (pi) {
    const lo = need(c.piLo, 'chart.piLo'), hi = need(c.piHi, 'chart.piHi'), xi = need(c.x, 'chart.x');
    const loi = need(c.lo, 'chart.lo'), hii = need(c.hi, 'chart.hi');
    const yi = need(c.y, 'chart.y'), gi = spec.groupRowsBy ? need(spec.groupRowsBy, 'groupRowsBy') : -1;
    let ini = c.interval ? need(c.interval, 'chart.interval') : -1;
    if (ini < 0) { columns.push({ id: INTERVAL_COL, label: INTERVAL_COL, type: 'text' }); ini = columns.length - 1; rows.forEach(r => r.push('')); }
    const num = v => (typeof v === 'number' ? v : blank(v) ? null : Number.isFinite(Number(v)) ? Number(v) : null);
    const outRows = [], outRefs = [], outKeys = [];
    rows.forEach((r, k) => {
      outRows.push(r); outRefs.push(refs[k]); outKeys.push(keys?.[k] ?? null);
      const a = num(r[lo]), b = num(r[hi]);
      if (a == null || b == null) return;
      // the interval's own row: its label, the pooled estimate, the interval and the row's group; no other cell (a weight, a composed
      // text) is the interval's
      const p = r.map(() => '');
      p[xi] = c.piLabel || 'Prediction interval'; p[yi] = r[yi]; p[loi] = a; p[hii] = b; p[ini] = 'yes';
      if (gi >= 0) p[gi] = r[gi];
      outRows.push(p); outRefs.push(refs[k]); outKeys.push(keys?.[k] ?? null);
    });
    rows = outRows; refs = outRefs; if (keys) keys = outKeys;
  }
  return { ...result, columns, rows, refs, ...(keys ? { keys } : {}) };
}
