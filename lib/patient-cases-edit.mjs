// The writers and the lists of the Cases table (docs/Patient_Reports_2026-12.md): who belongs to a case, a person's decision on a column,
// where the reports disagree and which pairs wait for a person. Apart from lib/patient-cases.mjs, whose readers are on the start-up graph.
import { lib_patient_cases$CASE_CERTAINTY as CASE_CERTAINTY, lib_patient_cases$CASE_BASIS as CASE_BASIS, lib_patient_cases$CASE_RULES as CASE_RULES, lib_patient_cases$META as META, lib_patient_cases$blank as blank, lib_patient_cases$rowsOf as rowsOf, lib_patient_cases$casesTable as casesTable, lib_patient_cases$casesOf as casesOf, lib_patient_cases$picksOf as picksOf, lib_patient_cases$columnGroupsOf as columnGroupsOf } from "../boot.mjs";

/** The case a row belongs to (a counted or listed one), or null. */
export function caseOfRow(s, rowId) {
  const id = String(rowId);
  return casesOf(s).find(c => c.members.some(m => String(m.id) === id)) || null;
}

/**
 * Columns on which a counted case's members disagree (both have a value, and the values differ):
 * { case, label, column, values: [{ row, label, value }], chosen: { row, value }, by: 'rule' | 'decision', rule }.
 */
export function disagreementsOf(s) {
  const out = [];
  for (const c of casesOf(s)) {
    if (!c.counted) continue;
    const p = picksOf(c, s);
    for (const [col, pick] of p) {
      const vals = c.members.filter(m => !blank(m[col])).map(m => ({ row: m.id, label: String(m.label ?? m.id), value: String(m[col]).trim() }));
      if (new Set(vals.map(v => v.value.toLowerCase())).size < 2) continue;
      out.push({ case: c.id, label: c.label || String(c.source.label ?? c.source.id), column: col, values: vals,
        chosen: { row: pick.row.id, value: blank(pick.row[col]) ? null : String(pick.row[col]).trim() }, by: pick.by, rule: c.rule });
    }
  }
  return out;
}

/** Cases not yet confirmed: their rows are counted apart until a person confirms them. */
export const possibleDuplicatesOf = s => casesOf(s).filter(c => !c.counted)
  .map(c => ({ case: c.id, certainty: c.certainty, basis: c.basis, rows: c.members.map(m => ({ row: m.id, label: String(m.label ?? m.id), study: m.study_id ?? null })) }));

// ---- writers (pure: they change `s` and answer what they did, or throw with the reason) ----

// a case id never equals a patient row id, so a lookup by row id (proofs, checks) can never take a case row for a member
const newId = s => {
  const used = new Set([...casesTable(s).map(c => String(c.id)), ...rowsOf(s).map(r => String(r.id))]);
  let n = casesTable(s).length + 1; while (used.has(`case-${n}`)) n++; return `case-${n}`;
};
function checkLevels(f) {
  if (f.certainty != null && !CASE_CERTAINTY.includes(f.certainty)) throw new Error(`certainty must be one of ${CASE_CERTAINTY.join(', ')}`);
  if (f.basis != null && !CASE_BASIS.includes(f.basis)) throw new Error(`basis must be one of ${CASE_BASIS.join(', ')}`);
  if (f.rule != null && !CASE_RULES.includes(f.rule)) throw new Error(`rule must be one of ${CASE_RULES.join(', ')}`);
}

/**
 * Joins patient rows into one case (a new one, or `fields.id`'s): rows of the same study cannot be one person in two reports and are
 * refused, as is a row already in another case. Answers the case's id.
 */
export function setCase(s, rowIds, fields = {}) {
  checkLevels(fields);
  const byId = new Map(rowsOf(s).map(r => [String(r.id), r])), rows = [...new Set(rowIds.map(String))].map(id => {
    const r = byId.get(id); if (!r) throw new Error(`no patient row ${id}`); return r;
  });
  const id = fields.id != null ? String(fields.id) : null, existing = id ? casesTable(s).find(c => String(c.id) === id) : null;
  if (id && !existing) throw new Error(`no case ${id}`);
  const all = [...rows, ...(id ? rowsOf(s).filter(r => String(r.case) === id && !rows.includes(r)) : [])];
  if (all.length < 2) throw new Error('a case joins two or more patient rows');
  for (const r of rows) if (!blank(r.case) && String(r.case) !== id) throw new Error(`${r.label || r.id} is already in case ${r.case}`);
  const studies = all.map(r => String(r.study_id ?? ''));
  if (new Set(studies).size < studies.length) throw new Error('two rows of one report are two patients, not one patient in two reports');
  if (fields.primary != null && !all.some(r => String(r.id) === String(fields.primary))) throw new Error('the primary row must be a member');
  const kase = existing || { id: newId(s) };
  for (const k of ['label', 'certainty', 'basis', 'rule', 'primary']) if (fields[k] !== undefined) { if (fields[k] === null) delete kase[k]; else kase[k] = String(fields[k]); }
  if (!kase.certainty) kase.certainty = 'Possible';
  if (!existing) (s.patientCases ||= []).push(kase);
  for (const r of rows) r.case = kase.id;
  return kase.id;
}

/** Takes a row out of its case; a case left with one row ends, and its last row is its own case again. */
export function leaveCase(s, rowId) {
  const r = rowsOf(s).find(x => String(x.id) === String(rowId));
  if (!r || blank(r.case)) return false;
  const id = String(r.case); delete r.case;
  const rest = rowsOf(s).filter(x => String(x.case) === id);
  const kase = casesTable(s).find(c => String(c.id) === id);
  if (kase?.decisions) for (const [col, d] of Object.entries(kase.decisions)) if (String(d.row) === String(rowId)) delete kase.decisions[col];
  if (rest.length < 2) {
    for (const x of rest) delete x.case;
    s.patientCases = casesTable(s).filter(c => String(c.id) !== id);
    if (!s.patientCases.length) delete s.patientCases;   // the section is written only while a case exists
  }
  return true;
}

/** A person's choice of one member's value for a column (and its partner, for the time and event), with the reason. */
export function decideCase(s, caseId, column, rowId, reason, { by = '', at = new Date().toISOString() } = {}) {
  const kase = casesTable(s).find(c => String(c.id) === String(caseId));
  if (!kase) throw new Error(`no case ${caseId}`);
  const row = rowsOf(s).find(r => String(r.id) === String(rowId) && String(r.case) === String(caseId));
  if (!row) throw new Error(`${rowId} is not a row of case ${caseId}`);
  if (META.has(column)) throw new Error(`${column} is not a data column`);
  if (blank(reason)) throw new Error('a decision needs its reason');
  // a decision on a column of a group is the group's: every column of it takes the same row, so two decisions never disagree in a group
  const { groupOf, members } = columnGroupsOf(s), g = groupOf.get(column);
  const d = { row: String(rowId), reason: String(reason), ...(by ? { by } : {}), at };
  for (const col of g != null ? members.get(g) : [column]) (kase.decisions ||= {})[col] = { ...d };
  return kase.decisions[column];
}

/**
 * Columns of a counted case filled by the rule from a member other than its source row (the source row gives no value): each such cell
 * mixes two reports in one row, which is right for a characteristic only one report gives (sex, a symptom) and wrong for a column that
 * belongs with others (a follow-up's origin with its time): those get a group on their column definitions. Listed so a person sees each.
 */
export function filledOf(s) {
  const out = [];
  for (const c of casesOf(s)) {
    if (!c.counted) continue;
    for (const [col, pick] of picksOf(c, s))
      if (pick.by === 'rule' && pick.row !== c.source && !blank(pick.row[col]))
        out.push({ case: c.id, column: col, row: pick.row.id, label: String(pick.row.label ?? pick.row.id), value: String(pick.row[col]) });
  }
  return out;
}
