// The datasets' saved shape, put right as a project opens (store.mjs normalizeProject), and how a cell reads as its column's type. Pure:
// no store import, so store.mjs and lib/data-rules.mjs can use it without an import cycle (docs/Structure_Audit_2026-11.md, step 5).
// lib/datasets.mjs re-exports these names (a shim counted in app/lint-layers.baseline.txt).

export const COLUMN_TYPES = [['text', 'Text'], ['number', 'Number'], ['integer', 'Whole number'], ['date', 'Date'], ['category', 'Category']];
export const newDatasetId = () => `ds${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** A cell as its column's type reads it: a number for number and integer columns, else the text. `null` for an empty cell. */
export function cellValue(v, type) {
  if (v == null || v === '') return null;
  if (type === 'number' || type === 'integer') {
    const t = String(v).trim().replace(/%$/, '').replace(/(\d)[ ,](?=\d{3}(?:\D|$))/g, '$1').replace(',', '.');
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  }
  return String(v);
}

const text = v => typeof v === 'string' ? v : v == null ? '' : String(v);
const texts = v => Array.isArray(v) ? v.map(text).map(x => x.trim()).filter(Boolean) : [];
const bound = v => typeof v === 'number' ? (Number.isFinite(v) ? v : undefined) : typeof v === 'string' && v.trim() ? v.trim() : undefined;
/** Column constraints as saved: only the known keys, each of its kind (lib/data-rules.mjs). */
export function normalizeColumnRules(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
  const out = {};
  if (r.required) out.required = true;
  for (const k of ['min', 'max']) { const b = bound(r[k]); if (b !== undefined) out[k] = b; }
  const allowed = texts(r.allowed); if (allowed.length) out.allowed = allowed;
  const missing = texts(r.missingCodes); if (missing.length) out.missingCodes = missing;
  for (const k of ['pattern', 'unit']) if (text(r[k]).trim()) out[k] = text(r[k]).trim();
  return Object.keys(out).length ? out : null;
}
function normalizeColumn(c) {
  const out = { id: String(c.id), label: String(c.label || c.id), type: COLUMN_TYPES.some(([t]) => t === c.type) ? c.type : 'text' };
  const rules = normalizeColumnRules(c.rules); if (rules) out.rules = rules;
  if (Array.isArray(c.choices)) { const ch = c.choices.filter(x => x && typeof x === 'object').map(x => ({ code: text(x.code), label: text(x.label) })); if (ch.length) out.choices = ch; }
  if (c.redcap && typeof c.redcap === 'object' && !Array.isArray(c.redcap)) out.redcap = { ...c.redcap };
  if (c.identifier) out.identifier = true;
  if (text(c.branching).trim()) out.branching = text(c.branching);
  if (text(c.note).trim()) out.note = text(c.note);
  // a column derived from the cited run keeps its recipe (lib/derived-columns.mjs; work queue row 62 (1))
  const d = c.derived;
  if (d && typeof d === 'object' && d.from === 'run' && Array.isArray(d.sets)) {
    const sets = d.sets.filter(x => Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'string').map(([a, b]) => [a, b]);
    if (sets.length) out.derived = { from: 'run', by: text(d.by), sets, otherwise: text(d.otherwise) };
  }
  return out;
}
/** Edit checks as saved: { id, text, message?, severity?, off? }; a bare text is one. */
export function normalizeDatasetRules(list) {
  if (!Array.isArray(list)) return [];
  return list.flatMap((r, i) => {
    const o = typeof r === 'string' ? { text: r } : r && typeof r === 'object' ? r : null;
    if (!o || !text(o.text).trim()) return [];
    return [{ id: text(o.id) || `rule${i + 1}`, text: text(o.text), ...(text(o.message).trim() ? { message: text(o.message) } : {}),
      ...(o.severity === 'warning' || o.severity === 'info' ? { severity: o.severity } : {}), ...(o.off ? { off: true } : {}) }];
  });
}

/**
 * A saved project's datasets, put right: every column keyed, every row an
 * object of strings. Data-management fields survive: column constraints,
 * choices, REDCap field records, identifier and branching; a dataset's edit
 * checks, row key, REDCap extras and log template.
 */
export function normalizeDatasets(list) {
  if (!Array.isArray(list)) return [];
  return list.flatMap(d => {
    if (!d || typeof d !== 'object' || !Array.isArray(d.columns) || !Array.isArray(d.rows)) return [];
    const columns = d.columns.filter(c => c && c.id).map(normalizeColumn);
    const rows = d.rows.filter(r => r && typeof r === 'object').map(r => Object.fromEntries(columns.map(c => [c.id, r[c.id] == null ? '' : String(r[c.id])])));
    const { rules, rowKey, redcap, template, ...rest } = d;
    const kept = normalizeDatasetRules(rules);
    return [{ ...rest, id: String(d.id || newDatasetId()), name: String(d.name || 'Dataset'), columns, rows,
      ...(kept.length ? { rules: kept } : {}),
      ...(rowKey && columns.some(c => c.id === rowKey) ? { rowKey: String(rowKey) } : {}),
      ...(redcap && typeof redcap === 'object' && !Array.isArray(redcap) ? { redcap: { ...redcap } } : {}),
      ...(typeof template === 'string' && template ? { template } : {}) }];
  });
}

// Archives datasets (or brings them back) in place; only the lists move them (dataset-caption.mjs datasetGroup). { changed, unchanged, missing }
export function archiveDatasetsIn(s, ids, archived = true, { at = new Date().toISOString(), reason = '' } = {}) {
  const byId = new Map((s.datasets || []).map(d => [d.id, d])), out = { changed: [], unchanged: [], missing: [] };
  for (const id of new Set((ids || []).map(String))) {
    const d = byId.get(id);
    if (!d) { out.missing.push(id); continue; }
    if (!!d.archived === !!archived) { out.unchanged.push(id); continue; }
    if (archived) d.archived = { at: String(at), ...(String(reason || '').trim() ? { reason: String(reason).trim() } : {}) };
    else delete d.archived;
    out.changed.push(id);
  }
  return out;
}

const plainObject = v => v && typeof v === 'object' && !Array.isArray(v);
/**
 * The project's data-management state put right (store normalizeProject):
 * the change log, locks and verification by dataset and row, settings, and
 * the sealed allocations with their audit log.
 */
export function normalizeDataManagement(next) {
  next.dataChangeLog = Array.isArray(next.dataChangeLog) ? next.dataChangeLog.filter(e => plainObject(e) && e.datasetId && e.action) : [];
  for (const k of ['dataLocks', 'dataVerification']) {
    next[k] = plainObject(next[k]) ? Object.fromEntries(Object.entries(next[k]).filter(([, v]) => plainObject(v))) : {};
  }
  next.dataSettings = plainObject(next.dataSettings) ? { ...next.dataSettings, requireReason: !!next.dataSettings.requireReason } : { requireReason: false };
  next.allocations = Array.isArray(next.allocations) ? next.allocations.filter(a => plainObject(a) && a.id && Array.isArray(a.entries) && plainObject(a.vault)) : [];
  next.allocationLog = Array.isArray(next.allocationLog) ? next.allocationLog.filter(e => plainObject(e) && e.allocationId && e.hash) : [];
  return next;
}
