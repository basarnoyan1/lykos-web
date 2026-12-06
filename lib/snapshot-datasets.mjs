// A table of rows that is no dataset (an output's draft, the rows Make a figure draws), analysed in Tables and figures › Statistical analysis
// (views/output-statistics.mjs): keeping its result keeps the rows as a dataset (`outputSnapshot`, with the `sourceRecipe` they came from).
// Those rows follow the record (the owner, 22 Nov 2026: analyses always in sync, change detected by content): before each automatic pass
// (lib/auto-rerun.mjs) each such dataset's recipe is read again, and when its rows differ by content the dataset takes the new rows, so the
// kept result reads stale by lib/dataset-analysis-core.mjs isStale and the pass runs it again. A recipe that cannot be read now (its source
// gone, a figure recipe while Make a figure's reader is not loaded) leaves the rows as they are and says why.
import { runQuery, normalizeQuery } from './project-query.mjs';

/** The rows of a table ({ label, unit, sourceRecipe, appearance, columns: [{ id, label, type }], rows: [{ cells, study?, sourceRow? }] }) as a dataset. */
export function snapshotDataset(t, id) {
  return {
    id, transient: true, outputSnapshot: true, sourceRecipe: t.sourceRecipe, name: t.label, unit: t.unit, appearance: t.appearance,
    columns: t.columns.map(c => ({ id: c.id, label: c.label, type: c.type === 'number' || c.type === 'integer' ? 'number' : 'text' })),
    rowIds: t.rows.map((r, i) => String(r.sourceRow ?? (t.unit === 'study' ? r.study : null) ?? i + 1)),
    rows: t.rows.map(r => Object.fromEntries(Object.entries(r.cells).map(([k, v]) => [k, v == null ? '' : Array.isArray(v) ? v.join('; ') : String(v)]))),
  };
}

/** A saved query's rows now as such a table (a display total left out: it repeats the observations above it). */
export function queryTable(s, query, { title = '', appearance } = {}) {
  const q = normalizeQuery(query);
  const r = runQuery(s, { ...q, total: false }, { all: true });
  const unit = q.groupBy?.length || q.aggregate?.length ? 'summary row' : ({ studies: 'study', records: 'record', patients: 'patient', arms: 'arm' }[q.from] || 'query row');
  return { label: title, unit, sourceRecipe: { query: structuredClone(q), title }, appearance, columns: r.columns.map((c, i) => ({ ...c, id: 'v' + i })),
    rows: r.rows.map(row => ({ cells: Object.fromEntries(r.columns.map((_, i) => ['v' + i, row[i]])) })) };
}

// a figure recipe's reader is Make a figure's own drawing (views/make-figure.mjs sets it as it loads): (s, code) => table or { error }
let figureReader = null, figureLoader = null;
export function setFigureReader(fn) { figureReader = typeof fn === 'function' ? fn : null; }
/** How the shell loads Make a figure when a figure recipe is to be read and its reader is not in yet (app.mjs). */
export function setFigureLoader(fn) { figureLoader = typeof fn === 'function' ? fn : null; }

const contentOf = d => JSON.stringify([d.columns, d.rowIds, d.rows]);
/** The rows a snapshot dataset's recipe gives now: { table } or { error }. */
function rowsNow(s, d) {
  const r = d.sourceRecipe || {};
  try {
    if (r.query) return { table: queryTable(s, r.query, { title: r.title || d.name, appearance: d.appearance }) };
    if (r.code) { if (!figureReader) return { error: 'Make a figure is not loaded' }; const t = figureReader(s, r.code); return t?.error ? { error: t.error } : { table: t }; }
  } catch (err) { return { error: String(err?.message || err) }; }
  return { error: 'no recipe' };
}

/**
 * The snapshot datasets whose recipe's rows differ now: [{ id, rows, rowIds, columns }] (nothing is written here). `errors` gets a
 * reason for each that could not be read.
 */
export function changedSnapshots(s, errors = []) {
  const out = [];
  for (const d of s.datasets || []) {
    if (!d?.outputSnapshot || !d.sourceRecipe) continue;
    const got = rowsNow(s, d);
    if (got.error) { errors.push({ id: d.id, reason: got.error }); continue; }
    const next = snapshotDataset({ ...got.table, unit: d.unit, sourceRecipe: d.sourceRecipe }, d.id);
    if (contentOf(next) !== contentOf(d)) out.push({ id: d.id, columns: next.columns, rowIds: next.rowIds, rows: next.rows });
  }
  return out;
}
/** Writes those rows into the state (inside an update). */
export function applySnapshots(st, changed) {
  for (const c of changed) { const d = (st.datasets || []).find(x => x.id === c.id); if (d) Object.assign(d, { columns: c.columns, rowIds: c.rowIds, rows: c.rows }); }
  return st;
}
/** Whether a figure recipe waits for Make a figure's reader; loads it once when a loader is set. */
export async function readyFigureReader(s) {
  if (figureReader || !figureLoader || !(s.datasets || []).some(d => d?.outputSnapshot && d.sourceRecipe?.code)) return;
  try { await figureLoader(); } catch { /* the rows stay as they are: changedSnapshots says why */ }
}
