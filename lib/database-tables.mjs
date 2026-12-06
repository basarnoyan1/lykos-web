// The project's database as one list (owner, 4 Dec 2026: "the database should hold all data, and the tables should refer to it and be
// generated out of it"): every table the project stores, with its rows, its columns, how much of it is filled and, where the proof checker
// reads it, how many of its values carry a saved proof result. A review pooled per patient keeps most of its data in the patient table, so the study fields alone
// ("67 studies, 8 fields") never read as the whole database. Pure: the Data summary draws it (views/extraction-summary.mjs).
import { sourceShape } from './project-query.mjs';
import { lib_cells$patientIdsOf as patientIdsOf, lib_cells$patientValue as patientValue, lib_cells$columnsOf as columnsOf } from "../boot.mjs";
import { patientProofTotals } from './patient-proof.mjs';
import { isArchivedDataset } from './dataset-caption.mjs';
import { lib_patient_derived$isDerivedColumn as isDerivedColumn } from "../boot.mjs";

const present = v => (Array.isArray(v) ? v.length > 0 : v != null && String(v).trim() !== '');

/** The query sources the list reads, in the order a review fills them, each with the page that holds it. */
const STORED = Object.freeze([
  { id: 'appraisal', from: 'assessments', name: 'Appraisal', page: 'appraisal', unit: ['study', 'studies'] },
  { id: 'certainty', from: 'certainty', name: 'Certainty', page: 'certainty', unit: ['outcome', 'outcomes'] },
  { id: 'screening', from: 'screening', name: 'Screening', page: 'screening', unit: ['record', 'records'] },
  { id: 'searches', from: 'searches', name: 'Searches', page: 'search', unit: ['search', 'searches'] },
]);

/**
 * The tables, largest store first after the two that hold extracted data: [{ id, name, page, rows, unit, columns, cells, filled, checked }]
 * (checked: values with a saved proof result, null where no checker reads the table). `study` is the Data summary's own count of the study
 * fields ({ studies, fields, filled, checked }), so the list and the page below it agree; `state` is the proof checker's state (lib/proof-state.mjs), or null. A table with
 * no rows is left out.
 */
export function databaseTables(s, { study = null, state = null } = {}) {
  const out = [];
  if (study?.studies && study.fields) out.push({ id: 'studies', name: 'Study fields', page: 'extraction', rows: study.studies, unit: ['study', 'studies'],
    columns: study.fields, cells: study.studies * study.fields, filled: study.filled || 0, checked: study.checked ?? null });
  // the patient table read cell by cell through lib/cells.mjs; the proof totals read the same cells (their study is not needed for a total)
  // a derived column (lib/patient-derived.mjs) is computed on read and holds no stored cell: listed by name as computed, not counted as empty
  const all = columnsOf(s, 'patients'), ids = patientIdsOf(s), cols = all.filter(c => !isDerivedColumn(c)).map(c => c.id), computed = all.filter(isDerivedColumn).map(c => c.name || c.id);
  if (ids.length && cols.length) {
    let filled = 0;
    const rows = ids.map(id => { const r = { id }; for (const c of cols) { const v = patientValue(s, id, c); r[c] = v; if (present(v)) filled++; } return r; });
    const t = state?.patients ? patientProofTotals(state, rows, cols) : null;
    out.push({ id: 'patients', name: 'Patients', page: 'patients', rows: ids.length, unit: ['patient', 'patients'], columns: cols.length, cells: ids.length * cols.length,
      filled, checked: t ? t.checked : null, ...(computed.length ? { computed } : {}) });
  }
  for (const t of STORED) {
    let shape; try { shape = sourceShape(s, t.from); } catch { continue; }
    if (shape.rows) out.push({ id: t.id, name: t.name, page: t.page, unit: t.unit, ...shape, checked: null });
  }
  for (const d of s?.datasets || []) {
    if (isArchivedDataset(d) || !d?.id) continue;
    let shape; try { shape = sourceShape(s, 'dataset', { dataset: d.id }); } catch { continue; }
    if (shape.rows) out.push({ id: `dataset:${d.id}`, name: String(d.name || 'Dataset'), page: 'datasets', unit: ['row', 'rows'], ...shape, checked: null });
  }
  return out;
}

/** A table's line: "109 patients · 130 columns · 57% filled · 6,712 values with a proof result · computed: Progression or death" as its parts. */
export function databaseLine(t) {
  const n = x => Number(x).toLocaleString('en-US');
  const share = t.cells ? Math.round(100 * t.filled / t.cells) : 0;
  return [`${n(t.rows)} ${t.rows === 1 ? t.unit[0] : t.unit[1]}`, `${n(t.columns)} ${t.columns === 1 ? 'column' : 'columns'}`, `${share}% filled`,
    ...(t.checked != null ? [`${n(t.checked)} ${t.checked === 1 ? 'value' : 'values'} with a proof result`] : []),
    ...(t.computed?.length ? [`computed: ${t.computed.join(', ')}`] : [])];
}
