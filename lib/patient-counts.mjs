// Patients counted by two fields (v1 plan, Analysis › Explorer: "Group and count patients by any two fields"): a count table whose rows are
// the values of one patient column and whose columns are the values of another, with totals, read through one short query
// (lib/project-query.mjs), so the table saved from it into Tables and figures is that same query and stays made from the data.
// Pure over the state object; nothing is written here.
import { runQuery } from './project-query.mjs';
import { lib_cells$columnsOf as columnsOf } from "../boot.mjs";

/** Where the counts come from: each patient once (a patient reported in several papers is one row), or each report of a patient. */
export const DATA = [['patients', 'All patients'], ['patient_reports', 'Every report']];
const MAX_LEVELS = 12;
export const EMPTY_LABEL = 'Not reported';

const isEmpty = v => v == null || v === '' || (Array.isArray(v) && !v.length);
/** How a value is shown: a 0/1 column as No and Yes, an empty one as Not reported, else as stored. */
export const levelLabel = (v, binary) => (isEmpty(v) ? EMPTY_LABEL : binary ? (v === 1 || v === true || v === '1' ? 'Yes' : 'No') : String(v));
const order = (a, b) => (isEmpty(a) ? 1 : isEmpty(b) ? -1 : typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b)));

/** The patient columns to count by: the typed ones with fixed values (a category, a yes or no; Başar, 4 Dec 2026: data columns are typed),
 * with 2 to 12 values, in the table's order. Answers [{ id, label, levels, binary }]: a category's levels in its own order, then any
 * other value found, then the empty one when a patient has none. */
export function countColumns(s, from = 'patients') {
  const out = [];
  for (const c of columnsOf(s, 'patients')) {
    if (!c?.id || (c.type !== 'category' && c.type !== 'boolean')) continue;
    let r;
    try { r = runQuery(s, { from, groupBy: [c.id], aggregate: ['count'], limit: MAX_LEVELS + 2 }); } catch { continue; }
    const vals = r.rows.map(x => x[0]), binary = c.type === 'boolean';
    const own = binary ? [0, 1] : (c.levels || []).map(x => (x && typeof x === 'object' ? x.value ?? x.label : x)).filter(x => !isEmpty(x));
    const seen = new Set(own.map(String)), extra = vals.filter(v => !isEmpty(v) && !seen.has(String(v))).sort(order);
    const levels = [...own, ...extra, ...(vals.some(isEmpty) ? [''] : [])];
    if (levels.filter(v => !isEmpty(v)).length < 2 || levels.length > MAX_LEVELS + 1) continue;
    out.push({ id: c.id, label: c.name || c.id, levels, binary });
  }
  return out;
}

/** The saved form of the table: one row per value of `rows`, a count per value of `cols` (each a count with a where), then the total. */
export function countQuery(rowsCol, colsCol, from = 'patients') {
  const lv = colsCol.levels;
  return { from, groupBy: [rowsCol.id], sort: [rowsCol.id], aggregate: [
    ...lv.map(v => ({ fn: 'count', where: [isEmpty(v) ? { col: colsCol.id, op: 'empty' } : { col: colsCol.id, op: '=', value: v }], as: levelLabel(v, colsCol.binary) })),
    { fn: 'count', as: 'Total' }] };
}

/**
 * The count table on screen: { head: [row field, …column values, Total], rows: [[label, …counts, total]], foot: ['Total', …, n], n }.
 * Read from countQuery's own result, so the page shows what the saved table holds; the Total row is added here.
 */
export function countTable(s, rowsCol, colsCol, from = 'patients') {
  const q = countQuery(rowsCol, colsCol, from), r = runQuery(s, { ...q, limit: MAX_LEVELS + 2 });
  const rank = v => { const i = rowsCol.levels.findIndex(l => String(l) === String(isEmpty(v) ? '' : v)); return i < 0 ? 99 : i; };
  const rows = [...r.rows].sort((a, b) => rank(a[0]) - rank(b[0]) || order(a[0], b[0])).map(x => [levelLabel(x[0], rowsCol.binary), ...x.slice(1).map(n => Number(n) || 0)]);
  const foot = ['Total', ...rows[0]?.slice(1).map((_, j) => rows.reduce((t, x) => t + x[j + 1], 0)) || []];
  return { head: [rowsCol.label, ...colsCol.levels.map(v => levelLabel(v, colsCol.binary)), 'Total'], rows, foot, n: foot.at(-1) || 0, query: q };
}

/** A field's name inside a title: lower case, but an abbreviation (SRS dose, KPS) as written. */
const lower = t => (/^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
/** The output spec Save as table keeps (lib/output-spec.mjs validateSpec): the count query and its title. */
export const countSpec = (rowsCol, colsCol, from = 'patients') => ({ kind: 'table', title: `Patients by ${lower(rowsCol.label)} and ${lower(colsCol.label)}`,
  query: countQuery(rowsCol, colsCol, from) });
