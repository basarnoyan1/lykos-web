// The review's own patients: the cases the authors treated themselves (a "present case"), whose source is the hospital record and the
// manuscript, not a paper. A patient row is an own case when its study is no record of the project, or a record marked institutional
// (lib/ipd-import.mjs makes one for a sheet row whose author reads "Present case"). It is the rule lib/survival-run.mjs and
// lib/prisma-ipd.mjs already count by, so nothing new is stored: the mark follows the data, and a project of the current format reads
// the same. A row with no study at all (a blank row just added) is not an own case.
//
// Baseşar, 5 Dec 2026: "make our cases look different than others and maybe even add a special view for our cases as well".
import { recordsById } from './record-index.mjs';
import { lib_cells$patientReports as patientReports, lib_cells$columnsOf as columnsOf } from "../boot.mjs";
import { lib_patient_derived$isDerivedColumn as isDerivedColumn } from "../boot.mjs";

/** The words that mark an own case wherever a patient is named in the app (never in an exported table). */
export const OUR_CASE = 'Our case';

const blank = v => v == null || String(v).trim() === '';

/** A test `row => boolean` for the project `s`: is the row one of the authors' own cases. One record lookup a row. */
export function ownCaseTest(s) {
  const byId = recordsById(s);
  return row => {
    const id = row?.study_id;
    if (blank(id)) return false;
    const r = byId.get(id) ?? byId.get(String(id));
    return !r || r.institutional === true;
  };
}
export const isOwnCase = (s, row) => ownCaseTest(s)(row);

/** The own cases of `s`, in the patient table's order. */
export function ownCases(s) { const own = ownCaseTest(s); return patientReports(s).filter(own); }

/** Where the row was read from, as typed in its `src` (an imported sheet): "IPD_master_list_basar_v5.xlsx, sheet IPD list, row 2". */
export function sourceLine(row) {
  const src = row?.src; if (!src || typeof src !== 'object') return '';
  const file = String(src.file || '').split(/[\\/]/).pop();
  return [file, src.sheet ? `sheet ${src.sheet}` : '', src.row != null ? `row ${src.row}` : ''].filter(Boolean).join(', ');
}

const PAPER_ONLY = new Set(['year', 'case_no']);
const UNIT = /\b(months?|days?|weeks?|years?)\b/i;
/** An interval column: a number of months, days, weeks or years (the follow-up and the times between treatments); not a calendar year or an age. */
export const isInterval = c => c?.type === 'number' && UNIT.test(String(c.name || '')) && !/publication year|^age\b/i.test(String(c.name || ''));

/**
 * What the own-case view shows of `row`: its stored columns (derived display columns left out), split into
 *   values     the filled ones, in column order: { col, value }
 *   intervals  the filled interval columns (the case's timeline from typed values): { col, value }
 *   missing    the empty ones that patients like it have: the column is filled for at least half of the other patients of its group
 *              (the column with role group, Strategy), or of all patients when it has no group; an interval column when a quarter of them
 *              have it, since a gap in the timeline is what a hospital record can fill: { col, filled, of }. A paper's own fields (publication
 *              year) are not asked of an own case.
 * Only typed data is read; no sentence is made.
 */
export function ownCaseFields(s, row, rows = patientReports(s)) {
  // date columns have a section of their own (dateIntervals, and the page's date fields)
  const cols = columnsOf(s, 'patients').filter(c => c && c.id !== 'label' && c.type !== 'date' && !isDerivedColumn(c));
  const own = ownCaseTest(s), group = cols.find(c => c.role === 'group');
  const peers = rows.filter(p => p && p !== row && String(p.id) !== String(row.id) && !own(p)
    && (!group || blank(row[group.id]) || String(p[group.id] ?? '') === String(row[group.id])));
  const values = [], intervals = [], missing = [];
  for (const c of cols) {
    const v = row[c.id];
    if (!blank(v)) { values.push({ col: c, value: String(v) }); if (isInterval(c)) intervals.push({ col: c, value: String(v) }); continue; }
    if (!peers.length || PAPER_ONLY.has(c.id)) continue;
    let filled = 0; for (const p of peers) if (!blank(p[c.id])) filled++;
    if (isInterval(c) ? filled * 4 >= peers.length : filled * 2 >= peers.length) missing.push({ col: c, filled, of: peers.length });
  }
  return { values, intervals, missing, group: group && !blank(row[group.id]) ? { col: group, value: String(row[group.id]) } : null };
}

/** The saved tables of `s` read from the patient data that hold `row`: [{ id, title }]. A query that fails is left out. The query engine
 *  is read when asked for, so the patient table does not pull it into the startup graph. */
export async function ownCaseTables(s, row) {
  const { runQuery, splitTop } = await import('./project-query.mjs');
  const out = [];
  for (const o of s?.outputs || []) {
    const spec = o?.versions?.at?.(-1)?.spec || o?.spec, q = spec?.query;
    if (!q || !['patients', 'patient_reports'].includes(q.from)) continue;
    const where = [{ col: 'Record ID', op: '=', value: String(row.study_id) }, ...(blank(row.label) ? [] : [{ col: 'Patient', op: '=', value: String(row.label) }]),
      ...(blank(q.where) ? [] : typeof q.where === 'string' ? splitTop(q.where, ';') : Array.isArray(q.where) && q.where.length && typeof q.where[0] !== 'object' && !Array.isArray(q.where[0]) ? [q.where] : [].concat(q.where))];
    try {
      const r = runQuery(s, { from: q.from, ...(q.scope ? { scope: q.scope } : {}), ...(q.collection ? { collection: q.collection } : {}), where, select: ['Record ID'] }, { all: true });
      if (r.rows?.length) out.push({ id: o.id, title: String(spec.title || o.id) });
    } catch { /* a table whose query cannot run here is not claimed */ }
  }
  return out;
}

/** The survival analysis's reading of `row`: { included: true } or { included: false, why }, or null when no analysis has run. */
export function ownCaseAnalysis(s, row) {
  const pop = s?.survival?.ext?.population; if (!pop) return null;
  const id = String(row.id);
  if ((pop.participants || []).some(p => String(p.id) === id)) return { included: true };
  const x = (pop.excluded || []).find(p => String(p.id) === id);
  return x ? { included: false, why: String(x.why || '') } : null;
}

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
/** A date cell as a time in ms (UTC midnight), or null when it is not a whole ISO date (YYYY-MM-DD). */
export function dateOf(v) {
  const m = ISO.exec(String(v ?? '').trim()); if (!m) return null;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]), d = new Date(t);
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? t : null;
}
const MONTH = 365.25 / 12 * 86400000;
/**
 * The months between the row's filled date columns, read on every draw and never stored: every pair in date order, { from, to, months }
 * (columns, months to one decimal). The typed interval columns stay as they are; the page shows both side by side.
 */
export function dateIntervals(s, row) {
  const dated = columnsOf(s, 'patients').filter(c => c?.type === 'date').map(c => ({ col: c, t: dateOf(row[c.id]) })).filter(x => x.t != null).sort((a, b) => a.t - b.t);
  const out = [];
  for (let i = 0; i < dated.length; i++) for (let j = i + 1; j < dated.length; j++)
    out.push({ from: dated[i].col, to: dated[j].col, months: Math.round((dated[j].t - dated[i].t) / MONTH * 10) / 10 });
  return out;
}
