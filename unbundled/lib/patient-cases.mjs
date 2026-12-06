// One patient, several reports (docs/Patient_Reports_2026-12.md; design "Lykos data structure: one organized store", 5 Dec 2026).
// A patient row is what one report says about one patient, under that report's study, with its own proofs. A case is one real person:
// rows name it by the optional parent link `case`, and the table `s.patientCases` holds { id, label, certainty, basis, rule,
// primary, decisions }. A row without a case is its own case, so a project with no cases reads exactly as before: `caseRowsOf`
// then answers the very array it was given, which keeps every analysis's input (and its snapshot) unchanged.
// Analyses count case rows: each column of a Confirmed case comes from one member row, by the case's rule or a person's decision.
// A case row carries no evidence: a cell's proof is its member row's, found through `memberCellOf` (the case row's id is the case's,
// which no proof, person check or evidence check is keyed by). Only the source row fills a column, unless the column is marked
// `fillable` (a fact no report contradicts by omission: age, sex) or belongs to a declared group (one member row for the group).

export const CASE_CERTAINTY = Object.freeze(['Confirmed', 'Probable', 'Possible']);
export const CASE_BASIS = Object.freeze(['Stated in a report', 'Matching details', 'Author confirmed']);
export const CASE_RULES = Object.freeze(['Latest report', 'Longest follow-up', 'Primary report']);
export const DEFAULT_RULE = 'Latest report';
// the row's own fields that are not data columns (lib/cells.mjs PATIENT_META, with the case link): a case row takes them whole from
// its source row, so its label, study, case number and source name one report
export const META = new Set(['id', 'study_id', 'label', 'src', 'updatedAt', 'evidence', 'extractor', 'run_id', 'case_no', 'year', 'case', 'reconstructed', 'checkedAt', 'checkedBy']);
export const blank = v => v == null || String(v).trim() === '';
export const rowsOf = s => storedPatients(s) || [];
export const casesTable = s => s?.patientCases || [];

/**
 * The columns that must come from one member row together, by group name: a column definition's `group` ("Follow-up": the time and
 * its event; later a size with its method, a dose with its modality), and the survival time and event by their roles when no group
 * is declared for them. The inputs of a derived column are declared in one group too.
 */
export function columnGroupsOf(s) { return columnGroups(s); }
function columnGroups(s) {
  const cols = (s?.ipdColumns || []).length ? s.ipdColumns : [{ id: 'time', role: 'time' }, { id: 'event', role: 'event' }];
  const groupOf = new Map();
  for (const c of cols) if (!blank(c.group)) groupOf.set(c.id, String(c.group));
  const time = cols.find(c => c.role === 'time')?.id, event = cols.find(c => c.role === 'event')?.id;
  if (time && event && !groupOf.has(time) && !groupOf.has(event)) { groupOf.set(time, '\u0000follow-up'); groupOf.set(event, '\u0000follow-up'); }
  const members = new Map();
  for (const [id, g] of groupOf) { if (!members.has(g)) members.set(g, []); members.get(g).push(id); }
  const fillable = new Set(cols.filter(c => c.fillable === true).map(c => c.id));
  return { groupOf, members, time, fillable, sig: JSON.stringify([[...groupOf].sort(), [...fillable].sort()]) };
}

/** True when any patient row names a case: the one test every reader makes before doing anything else. */
export function hasCases(s) { for (const r of rowsOf(s)) if (r && r.case != null && r.case !== '') return true; return false; }

const yearOfRow = (row, papers) => {
  const p = papers.get(String(row.study_id ?? '')), y = Number(p?.year ?? row.year);
  return Number.isFinite(y) ? y : -Infinity;
};
const timeOf = (row, time) => { const t = Number(row?.[time]); return Number.isFinite(t) ? t : -Infinity; };

/** The members of a case in the rule's order, the first being the source row. */
function ordered(members, kase, s, papers, time) {
  const rule = CASE_RULES.includes(kase?.rule) ? kase.rule : CASE_RULES.includes(s?.settings?.patientCases?.rule) ? s.settings.patientCases.rule : DEFAULT_RULE;
  const byLatest = (a, b) => yearOfRow(b, papers) - yearOfRow(a, papers) || timeOf(b, time) - timeOf(a, time);
  const byLongest = (a, b) => timeOf(b, time) - timeOf(a, time) || yearOfRow(b, papers) - yearOfRow(a, papers);
  const isPrimary = r => String(r.id) === String(kase?.primary ?? '\u0000');
  const byPrimary = (a, b) => isPrimary(b) - isPrimary(a) || yearOfRow(a, papers) - yearOfRow(b, papers);
  const cmp = rule === 'Longest follow-up' ? byLongest : rule === 'Primary report' ? byPrimary : byLatest;
  // the stored order breaks the remaining ties, so the choice never depends on the sort's stability
  const at = new Map(members.map((m, i) => [m, i]));
  return { rule, rows: [...members].sort((a, b) => cmp(a, b) || at.get(a) - at.get(b)) };
}

/**
 * Every case with two or more member rows: { id, label, certainty, basis, rule, members (rule order), source, counted }.
 * `counted` is true for a Confirmed case, which analyses count once; a Probable or Possible one is listed and counted row by row.
 */
export function casesOf(s) {
  if (!hasCases(s)) return [];
  const papers = new Map((s.papers || []).map(p => [String(p.id), p])), { time } = columnGroups(s);
  const byId = new Map(casesTable(s).map(c => [String(c.id), c])), groups = new Map();
  for (const r of rowsOf(s)) if (r && !blank(r.case)) { const k = String(r.case); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
  const out = [];
  for (const [id, members] of groups) {
    if (members.length < 2) continue;   // a case of one row is that row
    const kase = byId.get(id) || { id }, { rule, rows } = ordered(members, kase, s, papers, time);
    const certainty = CASE_CERTAINTY.includes(kase.certainty) ? kase.certainty : 'Possible';
    out.push({ id, label: blank(kase.label) ? null : String(kase.label), certainty, basis: kase.basis ?? null, rule, members: rows, source: rows[0],
      decisions: kase.decisions || {}, counted: certainty === 'Confirmed' });
  }
  return out;
}

/**
 * The case's value of each data column: { row: the member row it comes from, by: 'rule' | 'decision' } per column id.
 * A column comes from the source row (empty when that row has nothing), from a decided member, or, for a `fillable` column, from the
 * first member in the rule's order that gives it. A group's columns come from one row: the decided one, else the first member in the
 * rule's order that gives any column of the group, else the source row.
 */
export function picksOf(c, s) {
  const { groupOf, members: groupCols, fillable } = columnGroups(s), byId = new Map(c.members.map(m => [String(m.id), m])), cols = new Set();
  for (const m of c.members) for (const k of Object.keys(m)) if (!META.has(k)) cols.add(k);
  const decided = col => { const d = c.decisions?.[col]; return (d && byId.get(String(d.row))) || null; };
  const ofGroup = new Map();
  for (const [g, ids] of groupCols) {
    const d = ids.map(decided).find(Boolean);
    ofGroup.set(g, d ? { row: d, by: 'decision' } : { row: c.members.find(m => ids.some(id => !blank(m[id]))) || c.source, by: 'rule' });
  }
  const out = new Map();
  for (const col of cols) {
    const g = groupOf.get(col);
    if (g != null) { out.set(col, ofGroup.get(g)); continue; }
    const d = decided(col);
    out.set(col, d ? { row: d, by: 'decision' } : { row: (fillable.has(col) && c.members.find(m => !blank(m[col]))) || c.source, by: 'rule' });
  }
  return out;
}

// which member row gave each column of a case row (design review, 5 Dec, point 2): a cell of a table made from case rows traces to its
// proof through this row id
const PROVENANCE = new WeakMap();

/** One row of a counted case: its source row's own fields, each data column from the member that gives it. Its id is the case's. */
function caseRow(c, s) {
  const row = { ...c.source, id: c.id }, from = {};
  delete row.evidence;   // a cell's proof is its member row's (memberCellOf)
  for (const [col, { row: m }] of picksOf(c, s)) { from[col] = String(m.id); if (blank(m[col])) delete row[col]; else row[col] = m[col]; }
  if (c.label) row.label = c.label;
  PROVENANCE.set(row, { case: c.id, source: String(c.source.id), from, members: c.members.map(m => String(m.id)) });
  return row;
}

/**
 * The member row a case row's column came from (its id); a row that is no case's is its own source. Without a column: { case, source,
 * from: { column: row id }, members }, or null for a row that is no case's. A case row copied or rebuilt (a dataset's row, a clone) is
 * found by its id, the case's, when `s` is given.
 */
export function sourceRowOf(row, column, s = null) {
  let p = PROVENANCE.get(row);
  if (!p && s && row?.id != null) {
    const c = casesOf(s).find(k => k.counted && k.id === String(row.id));
    if (c) { const from = {}; for (const [col, { row: m }] of picksOf(c, s)) from[col] = String(m.id); p = { case: c.id, source: String(c.source.id), from, members: c.members.map(m => String(m.id)) }; }
  }
  if (!p) return column === undefined ? null : String(row?.id ?? '');
  return column === undefined ? p : (p.from[column] ?? p.source);
}

/**
 * Where a case row's cell is proven and checked: { row: the member row's id, study, column }. Proof status, person checks and
 * evidence checks are keyed by the member row; a row that is no case's is its own.
 */
export function memberCellOf(s, row, column) {
  const id = sourceRowOf(row, column, s), member = rowsOf(s).find(r => String(r.id) === String(id));
  return { row: id, study: member?.study_id ?? row?.study_id ?? null, column };
}

/**
 * A fingerprint of what decides the case rows (membership, certainty, rule, primary, label, decisions): a run's input hash takes it
 * beside the cells. The empty string when the project has no case, so no existing hash moves.
 */
export function caseFingerprint(s) {
  if (!hasCases(s)) return '';
  const parts = casesOf(s).map(c => [c.id, c.certainty, c.rule, c.members.map(m => String(m.id)).sort(), c.label,
    casesTable(s).find(k => String(k.id) === c.id)?.primary ?? null, Object.entries(c.decisions || {}).map(([k, d]) => [k, String(d.row)]).sort()])
    .sort((a, b) => (a[0] < b[0] ? -1 : 1));
  // the column groups and fillable marks decide which member gives a cell too
  return JSON.stringify([parts, columnGroups(s).sig]);
}

/**
 * The rows an analysis reads: one per counted case, in place of its first member, and every other row as it is.
 * With no case in the project (or no counted one) this is the given array itself. A case row is built from all its members in the
 * project, whatever `rows` holds: filter after, not before (case rows, then derived columns, then an analysis's where).
 * Not memoized: on the glioma copy with one case it takes 0.25 ms, and a case row is built only for a counted case.
 */
export function caseRowsOf(s, rows = rowsOf(s)) {
  if (!hasCases(s)) return rows;
  const counted = casesOf(s).filter(c => c.counted);
  if (!counted.length) return rows;
  // members are matched by row id, not by object, so a caller's copy of the rows (structuredClone) is read the same
  const caseOf = new Map(), placed = new Set();
  for (const c of counted) for (const m of c.members) caseOf.set(String(m.id), c);
  const out = [];
  for (const r of rows) {
    const c = caseOf.get(String(r?.id));
    if (!c) out.push(r);
    else if (!placed.has(c)) { placed.add(c); out.push(caseRow(c, s)); }
  }
  return out;
}

/** The other members' labels of a row's case ("Iwami 2009"), or an empty list. */
export function alsoReportedAs(s, row, cases = casesOf(s)) {
  const id = String(row?.id), c = cases.find(k => k.id === id || k.members.some(m => String(m.id) === id));
  if (!c) return [];
  // a case row (its id the case's) is named by its source row, whose label it carries
  const own = id === c.id ? String(c.source.id) : id;
  return c.members.filter(m => String(m.id) !== own).map(m => String(m.label ?? m.id));
}

// ---- the stored rows in either layout (data structure step 5, second part; docs/Cells_Module.md, "Patient rows by study") ----
// Today's layout keeps `participants` as an array of rows. A converted project (dataLayout.patients, format 7) keeps it as
// `{ $studies: 1, [study id]: [rows of that study, in their order] }`, so a save rewrites one study's chunk. lib/cells.mjs and this file
// read the rows through `storedPatients` and lib/cells.mjs writes them through `putStoredPatients`; nothing else reads the section's shape
// (app/lint-cells.mjs). Here and not in a module of its own: this file is already on the startup graph and imports nothing, and lib/cells.mjs
// imports it, so the shape costs neither a module nor an import cycle.
export const STUDIES_MARK = '$studies';
/** Whether a patient section is kept in buckets by study. */
export const isBucketed = m => m != null && typeof m === 'object' && !Array.isArray(m) && Object.hasOwn(m, STUDIES_MARK);
/** Whether the project says its patient rows are kept by study (tools/lykos-convert.mjs --step patients). */
export const patientsByStudy = s => Number(s?.dataLayout?.patients) >= 1;
/** The bucket a row goes to: its study id as text ('' for none). */
export const bucketOf = p => String(p?.study_id ?? '');

/** The rows of a bucketed section as one list: bucket by bucket, in the section's key order, each bucket's rows in order. */
export function flatPatientsOf(m) {
  const out = [];
  for (const k of Object.keys(m)) if (k !== STUDIES_MARK && Array.isArray(m[k])) for (const p of m[k]) out.push(p);
  return out;
}
/** The bucketed section of a list of rows (each study's rows in the list's order, studies in the order of their first row). */
export function bucketedOf(rows) {
  const out = { [STUDIES_MARK]: 1 };
  for (const p of rows) { const k = bucketOf(p); (Object.hasOwn(out, k) ? out[k] : (out[k] = [])).push(p); }
  return out;
}
/**
 * Whether a list of rows is kept exactly by its buckets: every row an object, each study's rows together, and the buckets read back in the
 * same order (an object puts keys that look like array indexes first, so a study id such as "12" can move). The conversion refuses otherwise.
 */
export function bucketsKeepOrder(rows) {
  if (rows.some(p => !p || typeof p !== 'object' || Array.isArray(p))) return false;
  const back = flatPatientsOf(bucketedOf(rows));
  return back.length === rows.length && back.every((p, i) => p === rows[i]);
}

// a section's own object behind update()'s proxy, as lib/cells.mjs unwraps the values
const unwrap = v => { const t = globalThis[Symbol.for('lykos.targetOf')], o = globalThis[Symbol.for('lykos.sectionOf')]; const x = t ? t(v) : v; return o ? o(x) : x; };
const views = new WeakMap();   // a bucketed section's own object -> its rows as one frozen list

/**
 * The stored rows as one list (the array itself in today's layout; for a bucketed section a frozen list built once per section object), or
 * undefined when there is no section. A project that says its rows are kept by study but holds an array, or the reverse, is refused rather
 * than misread.
 */
export function storedPatients(s) {
  const m = s?.participants;
  if (m == null) return m;
  if (!isBucketed(m)) {
    // an empty list is read as no rows (a review's own view, lib/reviews.mjs scoped, starts with one); a write keeps the rows by study
    if (patientsByStudy(s) && !(Array.isArray(m) && !m.length)) throw new Error('This project keeps its patient rows by study, but its patient section is not kept so');
    return m;
  }
  const t = unwrap(m);
  let f = views.get(t);
  if (!f) views.set(t, (f = Object.freeze(flatPatientsOf(t))));
  return f;
}
/**
 * Store `rows` (one list, in the order to keep): as the list itself in today's layout, or, kept by study, as a new bucketed section whose
 * buckets holding the same rows in the same order are the old bucket arrays (a save rewrites only the studies that changed).
 */
export function putStoredPatients(s, rows) {
  const old = s.participants;
  if (!patientsByStudy(s) && !isBucketed(old)) { s.participants = rows; return; }
  const was = isBucketed(old) ? unwrap(old) : null, next = bucketedOf(rows);
  if (was) for (const k of Object.keys(next)) {
    if (k === STUDIES_MARK) continue;
    const a = was[k], b = next[k];
    if (Array.isArray(a) && a.length === b.length && a.every((p, i) => p === b[i])) next[k] = a;
  }
  s.participants = next;
}
