// Datasets: tables of the researcher's own, kept in the project beside the
// review's evidence tables — a registry export, a survey, a laboratory sheet.
// A dataset is columns and rows, nothing more: it is not keyed to the library's
// records, so any table can be brought in as it is, queried (lib/project-query.mjs,
// `from: dataset`), charted (Tables and figures) and read by an assistant.
//
//   { id, name, columns: [{ id, label, type }], rows: [{ [columnId]: value }],
//     source: { file, sheet, importedAt }, at }
//
// Types are read from the values on import (text, number, integer, date) and
// can be changed; a value that does not fit its column's type stays as typed
// and is reported by validate().
import { get, update } from '../store.mjs';
import { editCell, lockRows, unlockRows, verifyRow, rowIdOf, isLocked } from './data-rules.mjs';
import { COLUMN_TYPES, newDatasetId, cellValue, archiveDatasetsIn } from './datasets-state.mjs';
import { appendLog, logCount } from './history-log.mjs';

// moved to datasets-state.mjs (step 5); new code imports them there
export { COLUMN_TYPES, newDatasetId, cellValue, normalizeColumnRules, normalizeDatasetRules, normalizeDatasets, normalizeDataManagement, archiveDatasetsIn } from './datasets-state.mjs';

export const MAX_ROWS = 100_000;

export const datasets = (s = get()) => s.datasets || [];
export const datasetById = (id, s = get()) => datasets(s).find(d => d.id === id) || null;
const datasetName = text => String(text ?? '').trim().toLowerCase();
/** Prefer stable IDs, then a unique current name, then a unique earlier name. */
export function findDataset(ref, s = get()) {
  const exact = datasetById(ref, s);
  if (exact) return exact;
  const name = datasetName(ref);
  if (!name) return null;
  const all = datasets(s), named = all.filter(d => datasetName(d.name) === name);
  const matches = named.length ? named : all.filter(d => Array.isArray(d.aliases) && d.aliases.some(alias => datasetName(alias) === name));
  return matches.length === 1 ? matches[0] : null;
}

/** A missing selector in the original query language means the first dataset. */
export const queryDataset = (s, ref) => ref == null || ref === '' ? datasets(s)[0] || null : findDataset(ref, s);

export const columnKey = label => String(label || '').toLowerCase().normalize('NFKD').replace(/[^\w\s]/g, ' ').replace(/[\s_]+/g, '_').replace(/^_|_$/g, '') || 'column';

const NUMBER = /^[-+]?(?:\d{1,3}(?:[ ,]\d{3})+|\d+)?(?:[.,]\d+)?(?:[eE][-+]?\d+)?%?$/;
const INTEGER = /^[-+]?(?:\d{1,3}(?:[ ,]\d{3})+|\d+)$/;
const DATE = /^(?:\d{4}-\d{2}-\d{2}(?:[T ][\d:.]+Z?)?|\d{1,2}[./-]\d{1,2}[./-]\d{2,4})$/;

/** The type the values of a column agree on; empty cells do not count, and an all-empty column is text. */
export function inferType(values) {
  const vs = values.map(v => String(v ?? '').trim()).filter(Boolean);
  if (!vs.length) return 'text';
  if (vs.every(v => INTEGER.test(v))) return 'integer';
  if (vs.every(v => NUMBER.test(v) && /\d/.test(v))) return 'number';
  if (vs.every(v => DATE.test(v))) return 'date';
  const distinct = new Set(vs.map(v => v.toLowerCase())).size;
  if (vs.length >= 8 && distinct <= Math.max(2, Math.min(12, Math.floor(vs.length / 4)))) return 'category';
  return 'text';
}

/** Rows of cells (the first row the header) as a dataset; blank columns and blank rows are left out. */
export function fromRows(rows, { name, file = '', sheet = '', id = newDatasetId(), types = {} } = {}) {
  if (!Array.isArray(rows) || rows.length > MAX_ROWS + 1) throw new Error(`A dataset holds at most ${MAX_ROWS.toLocaleString()} rows`);
  let cells = 0;
  for (const row of rows) { if ((row?.length || 0) > 512 || (cells += row?.length || 0) > 2_000_000) throw new Error('The table exceeds the supported column or cell limit'); }
  const grid = (rows || []).map(r => (r || []).map(c => c == null ? '' : String(c)));
  const headerAt = grid.findIndex(r => r.filter(c => c.trim()).length >= 1);
  if (headerAt < 0) throw new Error('The sheet is empty');
  const header = grid[headerAt];
  const taken = new Set(), columns = [];
  header.forEach((label, col) => {
    const text = String(label).trim();
    const filled = grid.slice(headerAt + 1).some(r => String(r[col] ?? '').trim());
    if (!text && !filled) return;
    const base = columnKey(text || `column_${col + 1}`); let key = base, n = 1;
    while (taken.has(key)) key = `${base}_${++n}`;
    taken.add(key);
    columns.push({ id: key, label: text || `Column ${col + 1}`, type: 'text', col });
  });
  if (!columns.length) throw new Error('The sheet has no columns');
  const body = grid.slice(headerAt + 1).filter(r => r.some(c => c.trim()));
  if (body.length > MAX_ROWS) throw new Error(`The sheet has ${body.length.toLocaleString()} rows; a dataset holds at most ${MAX_ROWS.toLocaleString()}`);
  const out = body.map(r => Object.fromEntries(columns.map(c => [c.id, String(r[c.col] ?? '').trim()])));
  for (const c of columns) c.type = types[c.id] || types[c.label] || inferType(out.map(r => r[c.id]));
  return { id, name: String(name || sheet || file || 'Dataset').replace(/\.(xlsx|csv|tsv|txt)$/i, '').slice(0, 80), columns: columns.map(({ col, ...c }) => c), rows: out,
    source: { file, sheet, importedAt: new Date().toISOString() }, at: new Date().toISOString() };
}

/** The dataset as rows of cells, the header first: what a CSV export or a query reads. */
export const toRows = d => [d.columns.map(c => c.label), ...d.rows.map(r => d.columns.map(c => r[c.id] ?? ''))];

/** Cells that do not read as their column's type, by column: what to look at after an import or a type change. */
export function validate(d) {
  const out = [];
  for (const c of d.columns) {
    if (c.type !== 'number' && c.type !== 'integer' && c.type !== 'date') continue;
    const bad = d.rows.reduce((n, r) => n + (r[c.id] !== '' && r[c.id] != null && (c.type === 'date' ? !DATE.test(String(r[c.id]).trim()) : cellValue(r[c.id], c.type) == null || (c.type === 'integer' && !Number.isInteger(cellValue(r[c.id], c.type)))) ? 1 : 0), 0);
    if (bad) out.push({ column: c.id, label: c.label, type: c.type, count: bad });
  }
  return out;
}

// ---- edits, all through the store ------------------------------------------
export function addDataset(d) { update(s => { s.datasets = [...(s.datasets || []), d]; return s; }); return d.id; }
/** All sheets validate before the single live mutation. */
export function addDatasets(list) {
  if (!Array.isArray(list) || !list.length) throw new Error('The import has no datasets');
  const ids = new Set((get().datasets || []).map(d => d.id));
  for (const d of list) {
    if (!d?.id || ids.has(d.id) || !Array.isArray(d.columns) || !d.columns.length || d.columns.length > 512 || !Array.isArray(d.rows) || d.rows.length > MAX_ROWS || d.rows.length * d.columns.length > 2_000_000) throw new Error('The import contains an invalid, oversized or duplicate dataset');
    ids.add(d.id);
  }
  update(s => { s.datasets = [...(s.datasets || []), ...list]; return s; }); return list[0].id;
}
/** Archives datasets (or brings them back): they stand last in the lists and are read as before (datasets-state.mjs archiveDatasetsIn). */
export function archiveDatasets(ids, archived = true, opts) { update(s => { archiveDatasetsIn(s, ids, archived, opts); return s; }); }
export function removeDataset(id) { update(s => { s.datasets = (s.datasets || []).filter(d => d.id !== id); return s; }); }
export function renameDataset(id, name) {
  update(s => {
    const d = datasetById(id, s), next = String(name || '').trim().slice(0, 80);
    if (!d || !next || next === d.name) return s;
    // Bind name-based versions before the name changes or is reused. The recorded spec stays intact.
    for (const output of s.outputs || []) for (const version of output.versions || []) {
      const q = version.spec?.query;
      if (q?.from !== 'dataset' || q.dataset === id || output.datasetBindings?.[version.n]) continue;
      if (queryDataset(s, q.dataset)?.id === id) (output.datasetBindings ||= {})[version.n] = id;
    }
    d.aliases = [...new Set([...(Array.isArray(d.aliases) ? d.aliases : []), d.name])].filter(alias => alias && datasetName(alias) !== datasetName(next));
    d.name = next;
    return s;
  });
}
export function setColumnType(id, columnId, type) {
  if (!COLUMN_TYPES.some(([t]) => t === type)) return;
  update(s => { const c = (s.datasets || []).find(x => x.id === id)?.columns.find(x => x.id === columnId); if (c) c.type = type; return s; });
}
/**
 * Sets one cell through the change log (lib/data-rules.mjs editCell): who,
 * when, from, to and why are recorded; a locked row is refused, and so is a
 * change without a reason when dataSettings.requireReason is on.
 * Returns { ok, error? }.
 */
export function setCell(id, rowIndex, columnId, value, meta = {}) {
  let r = { ok: false, error: 'No such cell' };
  update(s => {
    const d = (s.datasets || []).find(x => x.id === id);
    if (!d?.rows[rowIndex] || !d.columns.some(c => c.id === columnId)) return s;
    if (String(d.rows[rowIndex][columnId] ?? '') === String(value ?? '').trim()) { r = { ok: true, unchanged: true }; return s; }
    r = editCell(s, id, rowIndex, columnId, String(value ?? '').trim(), meta);
    if (r.ok) d.at = new Date().toISOString();
    return s;
  });
  return r;
}
export function addRow(id) { update(s => { const d = (s.datasets || []).find(x => x.id === id); if (d) { d.rows.push(Object.fromEntries(d.columns.map(c => [c.id, '']))); d.at = new Date().toISOString(); } return s; }); }
/**
 * Removes rows by index; a locked row is kept. Each removal is logged, and
 * locks and verification of a dataset without a key column follow their rows
 * to their new positions. Returns the number of locked rows kept.
 */
export function removeRows(id, indexes, { by = '' } = {}) {
  let kept = 0;
  update(s => {
    const d = (s.datasets || []).find(x => x.id === id); if (!d) return s;
    const gone = new Set([...indexes].filter(i => { const locked = isLocked(s, id, rowIdOf(d, i)); if (locked) kept++; return !locked; }));
    if (!gone.size) return s;
    const at = new Date().toISOString();
    for (const i of [...gone].sort((a, b) => a - b)) appendLog(s, 'dataChange', { id: `chg${logCount(s, 'dataChange') + 1}`, action: 'remove', datasetId: id, row: rowIdOf(d, i), by, at });
    if (!d.rowKey) {
      const moved = new Map(); let n = 0;
      d.rows.forEach((_, i) => { if (!gone.has(i)) moved.set(String(i), String(n++)); });
      for (const key of ['dataLocks', 'dataVerification']) {
        const m = s[key]?.[id]; if (!m) continue;
        s[key][id] = Object.fromEntries(Object.entries(m).filter(([k]) => moved.has(k)).map(([k, v]) => [moved.get(k), v]));
      }
    }
    d.rows = d.rows.filter((_, i) => !gone.has(i)); d.at = at;
    return s;
  });
  return kept;
}

// ---- data management: constraints, edit checks, locks and verification (lib/data-rules.mjs)
const withDataset = (id, fn) => update(s => { const d = (s.datasets || []).find(x => x.id === id); if (d) fn(d, s); return s; });
/** A column's constraints (column.rules); an empty object removes them. */
export function setColumnRules(id, columnId, rules) {
  withDataset(id, d => { const c = d.columns.find(x => x.id === columnId); if (!c) return; if (rules && Object.keys(rules).length) c.rules = rules; else delete c.rules; });
}
/** The dataset's edit checks (dataset.rules). */
export function setDatasetRules(id, rules) { withDataset(id, d => { d.rules = rules || []; }); }
/** A project-wide data-management setting (state.dataSettings). */
export function setDataSetting(key, value) { update(s => { s.dataSettings = { ...(s.dataSettings || {}), [key]: value }; return s; }); }
export function lockDatasetRows(id, rowIds, by = '') { let done = []; update(s => { done = lockRows(s, id, rowIds, { by }); return s; }); return done; }
export function unlockDatasetRows(id, rowIds, { by = '', reason = '' } = {}) { let r; update(s => { r = unlockRows(s, id, rowIds, { by, reason }); return s; }); return r; }
export function verifyDatasetRows(id, rowIds, by = '') { update(s => { for (const r of rowIds) verifyRow(s, id, r, by); return s; }); }
/** Rows added to a dataset in one step (an import of records), logged as one entry; the columns may grow. */
export function appendRows(id, rows, { columns = null, by = '', source = '' } = {}) {
  withDataset(id, (d, s) => {
    if (columns) d.columns = columns;
    d.rows = [...d.rows.map(r => Object.fromEntries(d.columns.map(c => [c.id, r[c.id] ?? '']))), ...rows.map(r => Object.fromEntries(d.columns.map(c => [c.id, r[c.id] == null ? '' : String(r[c.id])])))];
    d.at = new Date().toISOString();
    appendLog(s, 'dataChange', { id: `chg${logCount(s, 'dataChange') + 1}`, action: 'import', datasetId: id, row: null, rows: rows.length, source, by, at: d.at });
  });
}
