// The one way code reads and writes a project's cells: references in, values and proofs out; the stored keys are built and read here only.
// Design notes: docs/Cells_Module.md. Pure: the views, the shell, the CLIs and the MCP server read the same functions.
import { rowsWithDerived, isDerivedColumn, derivedRecipeProblem } from './patient-derived.mjs';
import { caseRowsOf, storedPatients, putStoredPatients, patientsByStudy, bucketsKeepOrder, isBucketed } from './patient-cases.mjs';   // one patient, several reports (docs/Patient_Reports_2026-12.md); the rows' stored shape (step 5, second part)

/** The functions that hand on the stored shape; app/lint-cells.mjs counts their calls with the direct reads. */
export const LEGACY = ['cellEntry', 'cellEntriesOf', 'cellValuesOf', 'valueMap', 'ensureValueMap', 'keyOfRef', 'refOfKey', 'patientRowsOf', 'putEntryAt'];

// ---- references and keys ---------------------------------------------------------------------------------------------------------

// A column, outcome or arm id never holds ':', '@' or '~' (build step 1): those mark the parts of a key, and a study id may hold ':' (a DOI
// such as 10.1023/A:1023752717042), so a key is read from its last ':'. A cell is never written under a key built from a part that would
// break that (putCell); a read of such a reference finds no cell.
const KEY_MARKS = /[:@~]/;
const keyOf = r => `${r.study}:${r.column}${r.outcome ? `~${r.outcome}` : ''}${r.arm ? `@${r.arm}` : ''}`;
const writableKeyOf = r => {
  if (KEY_MARKS.test(r.column) || (r.outcome && KEY_MARKS.test(r.outcome)) || (r.arm && KEY_MARKS.test(r.arm))) throw new Error(`A cell's column, outcome or arm id may not hold ":", "@" or "~": ${r.column}${r.outcome ? ` ~${r.outcome}` : ''}${r.arm ? ` @${r.arm}` : ''}`);
  return keyOf(r);
};

// a key split: the study before the last ':', the arm after a closing '@arm…', the outcome after the first '~' of the rest
function splitKey(key) {
  const k = String(key), i = k.lastIndexOf(':');
  let rest = k.slice(i + 1), arm = null, outcome = null;
  const a = /@(arm\d+)$/.exec(rest);
  if (a) { arm = a[1]; rest = rest.slice(0, a.index); }
  const t = rest.indexOf('~');
  if (t >= 0) { outcome = rest.slice(t + 1); rest = rest.slice(0, t); }
  return { study: k.slice(0, i), column: rest, outcome, arm };
}

// The entry's own fields name the cell when they are whole and agree with its key. An entry that lacks one (2,145 Sham entries keyed
// with an arm have no arm field) or whose fields were themselves split from the key at the wrong ':' (the 8 glioma entries of
// 10.1023/A:1023752717042: study "doi-10.1023/a", column "1023752717042:tstudy.design") is read from its key; tools/lykos-acceptance.mjs
// counts those entries (keys.json) and tools/cell-key-repair.mjs writes their fields, so this fallback goes once the count is zero.
function refOf(key, e) {
  const k = splitKey(key);
  if (!e || e.paper_id == null || e.field_id == null || KEY_MARKS.test(e.field_id)) return k;
  const r = { study: e.paper_id, column: e.field_id, outcome: e.entry ?? k.outcome, arm: e.arm ?? k.arm };
  return r.study === k.study && r.column === k.column && r.outcome === k.outcome && r.arm === k.arm ? r : k;
}

const ref = r => ({ study: r.study, column: r.column, outcome: r.outcome ?? null, arm: r.arm ?? null });

/** A reference's stored key. LEGACY: for code that still keys its own maps or the checks by it. */
export const keyOfRef = r => keyOf(ref(r));

/** The reference a stored key names. LEGACY: for code that still holds keys. */
export const refOfKey = (s, key) => refOf(key, cellRows(s)?.[key]);

// The record ids a typed address may name: the library's and the scenarios' (a scenario's search finds records main has not). Built once per
// list, so a change file of thousands of value ops does not walk the records per op; rebuilt when a list changes length, and forgotten by
// forgetRecordIds, which every change that may add, remove or rename a record calls (lib/change-file.mjs after each op that is not a value
// op): a record renamed in place at the same length would otherwise leave a stale set, and a cell written under the wrong study.
const idSets = new WeakMap();
function idsOf(list) {
  if (!Array.isArray(list)) return null;
  const was = idSets.get(list);
  if (was && was.n === list.length) return was.ids;
  const ids = new Set(list.map(p => p?.id).filter(id => id != null).map(String));
  idSets.set(list, { n: list.length, ids });
  return ids;
}
/** Forget the record-id sets of a project's lists (after a change that may add, remove or rename a record). */
export function forgetRecordIds(s) { idSets.delete(s?.papers); idSets.delete(s?.scenarioPapers); }
const isRecordId = (s, id) => Boolean(idsOf(s?.papers)?.has(id) || idsOf(s?.scenarioPapers)?.has(id));

/** The cell a typed address 'study:column[~outcome][@arm]' names, the only parser of that form (docs/Cells_Module.md, "Addresses"). */
export function cellAt(s, address, { create = false } = {}) {
  const k = String(address ?? '');
  let i = k.lastIndexOf(':'), at = -1;
  for (let j = i; j > 0 && at < 0; j = k.lastIndexOf(':', j - 1)) if (isRecordId(s, k.slice(0, j))) at = j;
  if (at >= 0 && at !== i) { if (create) throw new Error(`${k}: the column after record ${k.slice(0, at)} holds ":"; a column id may not`); return null; }
  if (i <= 0) { if (create) throw new Error(`${k}: a cell's address is "study:column[~outcome][@arm]"`); return null; }
  const r = splitKey(k);
  if (create) { if (!r.column || r.outcome === '') throw new Error(`${k}: no ${r.column ? 'outcome after "~"' : 'column'}`); writableKeyOf(r); return r; }
  return cellRows(s)?.[k] != null ? refOf(k, cellRows(s)[k]) : null;
}

/**
 * An address's study and the cell's id after it ('column[~outcome][@arm]'), split at its last ':' as every key is read, without a project
 * and without checking the parts; { study: '', cell } when it holds no ':' before its end. For code that still carries cell ids by key.
 */
export function addressParts(address) {
  const k = String(address ?? ''), i = k.lastIndexOf(':');
  return { study: i < 0 ? '' : k.slice(0, i), cell: k.slice(i + 1) };
}

/** The reference an interchange address names, without a project, or null (docs/Cells_Module.md, "Addresses"). */
export function refOfAddress(address) { try { return cellAt(null, address, { create: true }); } catch { return null; } }

/** Whether an address's study is a record of the project (the library's, or with `scenario` also a scenario's). */
export const isRecordOf = (s, study, { scenario = false } = {}) => Boolean(idsOf(s?.papers)?.has(study) || (scenario && idsOf(s?.scenarioPapers)?.has(study)));

/** The typed address of a reference, 'study:column[~outcome][@arm]': what cellAt reads, for a message or a change file. */
export const addressOf = r => keyOf(ref(r));

/** Whether two references name the same cell. */
export const sameCell = (a, b) => keyOf(ref(a)) === keyOf(ref(b));

/**
 * Whether the cell's entry holds a naming field that names another cell than its key: a paper_id, study_id, arm or entry (its outcome)
 * that differs, or a field_id that is neither the key's column nor its whole id after the study (an older entry's); an absent field
 * agrees. The 8 glioma entries of 10.1023/A:1023752717042 do (refOf reads them from their key). lib/deps-graph.mjs cites nothing from
 * such a cell. Goes with refOf's key fallback, once tools/cell-key-repair.mjs leaves none.
 */
export function cellFieldsDisagree(s, r0) {
  const r = ref(r0), k = keyOf(r), e = cellRows(s)?.[k];
  if (e == null) return false;
  return Boolean((e.paper_id && e.paper_id !== r.study) || (e.study_id && e.study_id !== r.study)
    || (e.field_id && e.field_id !== r.column && e.field_id !== k.slice(r.study.length + 1)) || (e.arm && e.arm !== r.arm) || (e.entry && e.entry !== r.outcome));
}

// ---- values ----------------------------------------------------------------------------------------------------------------------

const valueParts = e => e == null ? undefined : {
  value: e.normalized_value,
  reported: e.reported_value,
  // why the value is absent ('not_found', 'not_applicable', …), null when it is present
  missing: e.availability && e.availability !== 'present' ? e.availability : null,
  qualifier: e.qualifier ?? null,
  // as stored: 'present', a reason (as `missing`), or null when the entry holds none (batch e: `missing` alone cannot tell 'present' from none)
  availability: e.availability ?? null,
  unit: e.unit ?? null,
  // with the value, not the proof (design thread, 5 Dec 2026): where it came from, and its verification as stored ('verified', 'accepted',
  // 'unverified' or null; `state` in proofOf is the two-valued reading of it)
  origin: e.origin ?? null,
  verification: e.verification ?? null,
};

/** A cell's value, or undefined when the project holds no such cell: { value, reported, missing, qualifier, availability, unit, origin, verification }. */
export const valueOf = (s, r) => valueParts(cellRows(s)?.[keyOf(ref(r))]);

/** An older entry's `value`. */
export const olderValueOf = (s, r) => cellRows(s)?.[keyOf(ref(r))]?.value;

/** Whether the project holds the cell. */
export const hasCell = (s, r) => cellRows(s)?.[keyOf(ref(r))] != null;

/** Whether the cell is locked (it changes only by an amendment, plan G4). */
export const isCellLocked = (s, r) => Boolean(cellRows(s)?.[keyOf(ref(r))]?.locked);

/**
 * Whether the cell's value was computed from what the source states (it holds a derivation: an SD from an SE, …). A mark beside the value,
 * read without loadProofs (lib/outcome-store.mjs counts a derived statistic apart); the derivation itself is proofOf(...).derivation.
 */
export const isCellDerived = (s, r) => Boolean(entryAt(s, keyOf(ref(r)))?.derivation);

/**
 * Where the cell's value was moved from, as stored ({ from, column, text, at, … }: a numbered outcome column's value moved to an outcome
 * entry, lib/outcome-migrate.mjs), or null. Read without loadProofs (lib/change-rows.mjs files an entry's cell under the column it came
 * from); where it lives in the new structure is open (row 89). proofOf(...).restructured is the same field.
 */
export const movedFromOf = (s, r) => entryAt(s, keyOf(ref(r)))?.restructured ?? null;

/**
 * The cell's note as stored (undefined when it has none), read without loadProofs: lib/change-rows.mjs reads a pre-randomization baseline
 * from the baseline mean's note in synchronous readers. Where it lives in the new structure is open (row 89); proofOf(...).note elsewhere.
 */
export const cellNoteOf = (s, r) => entryAt(s, keyOf(ref(r)))?.note;

/**
 * A cell's double-extraction resolution (which entry was taken, and why: a proof field) as stored, or null, read without loadProofs: the
 * compare grid reads it for every cell (lib/double-extraction.mjs compareCell). Where it lives in the new structure is open (row 89).
 */
export const cellResolutionOf = (s, r) => entryAt(s, keyOf(ref(r)))?.resolution ?? null;

/** A locked cell's amendments (each { at, from, to, reason, by }) as stored, [] when none: for the writer that adds one (lib/fields.mjs amendValue). */
export const amendmentsOf = (s, r) => cellRows(s)?.[keyOf(ref(r))]?.amendments || [];

/**
 * A cell's value and proof together under their stored names (reported_value, evidence, rationale, locked, amendments, …), a copy, or
 * undefined for no cell: for the cell's Details panel (views/extraction-details.mjs, views/evidence.mjs), which draws synchronously and reads
 * them all. Read without loadProofs, as cellNoteOf; in the new structure it is put together from the value and the study's proof (row 89).
 */
export const cellShownOf = (s, r) => { const e = entryAt(s, keyOf(ref(r))); return e == null ? undefined : { ...e }; };

/** The cell's lock as stored ({ at, by, … }), or null when it is not locked. */
export const lockOf = (s, r) => cellRows(s)?.[keyOf(ref(r))]?.locked || null;

/** Each cell's saved fingerprint: [{ ref, key, print = fn(entry, ref) }], undefined prints left out (docs/Cells_Module.md, Fingerprints). */
export function cellPrints(s, fn) {
  const out = [];
  for (const k in cellRows(s) || {}) { const e = entryAt(s, k), ref = refOf(k, e), print = fn(e, ref); if (print !== undefined) out.push({ ref, key: k, print }); }
  return out;
}

/** A joined import's arm texts on the study's cell (`arms`), or null. */
export const joinedArmsOf = (s, r) => { const a = cellRows(s)?.[keyOf(ref(r))]?.arms; return Array.isArray(a) ? a : null; };

/**
 * The cells of the project as references, in the stored order, optionally of one study, one column or one arm. `study` scans every key
 * (kept by level, only that study's bucket): for every study in turn use cellsByStudy(), built once.
 */
export function cellsOf(s, { study = null, column = null, arm } = {}) {
  const out = [], rows = cellRows(s) || {};
  for (const k of study != null && levelled(s) ? keysOfStudy(unwrap(s.values), String(study)) : Object.keys(rows)) {
    if (study != null && !k.startsWith(`${study}:`)) continue;
    const r = refOf(k, rows[k]);
    if ((study != null && r.study !== study) || (column != null && r.column !== column) || (arm !== undefined && r.arm !== arm)) continue;
    out.push(r);
  }
  return out;
}

/** The cells from `offset` to `offset + limit` in the stored order, as references, without reading past the page. */
export function cellsPage(s, offset = 0, limit = 20) {
  const out = [];
  let at = 0;
  for (const k in cellRows(s) || {}) {
    if (at >= offset + limit) break;
    if (at++ >= offset) out.push(refOf(k, cellRows(s)[k]));
  }
  return out;
}

/** Every cell as a reference, grouped by study in one pass: Map study → [ref]. */
export function cellsByStudy(s) {
  const by = new Map();
  for (const k in cellRows(s) || {}) {
    const r = refOf(k, cellRows(s)[k]), list = by.get(r.study);
    if (list) list.push(r); else by.set(r.study, [r]);
  }
  return by;
}

// each cell's id after its study
export const cellIdsOf = s => { const ids = new Set(); for (const k in cellRows(s) || {}) ids.add(k.slice(k.lastIndexOf(':') + 1)); return ids; };

const NO_CELLS = Object.freeze({});
/** A WeakMap memo key for a whole-project pass (docs/Cells_Module.md); never read cells through it. */
export const cellsMemoKey = s => s?.values || NO_CELLS;

/** How many cells the project holds. Loops every key (73,073 on Sham): call it once, not per row or per draw. */
export const cellCountOf = s => { let n = 0; for (const _ in cellRows(s) || {}) n++; return n; };

/** Whether the project has a values section at all, as opposed to one with no cells. */
export const hasValueSection = s => !!s?.values;

// ---- proofs ----------------------------------------------------------------------------------------------------------------------

// Which studies' proofs a state has loaded: entry points await loadProofs, proofOf states its precondition (docs/Cells_Module.md).
const loaded = new WeakMap();   // state → Set(study id) | ALL
const ALL = 'all';
const marks = s => { let m = loaded.get(s); if (!m) loaded.set(s, (m = new Set())); return m; };
/** Whether a missing loadProofs fails loudly: under the test runner (LYKOS_STRICT_PROOFS, set for every test worker) and in development. */
export const strictProofs = () => !!globalThis.__LYKOS_DEV__ || (typeof process !== 'undefined' && (process.env?.LYKOS_STRICT_PROOFS === '1' || !!process.env?.NODE_TEST_CONTEXT));
/** Whether proofOf can read the study's proofs now (a view that renders synchronously loads and draws again when this is false). */
export const proofsLoaded = (s, study) => { const m = loaded.get(s); return m === ALL || !!m?.has(String(study ?? '')); };

/** Make the proofs of a study readable by proofOf. Await it in the asynchronous entry point; a no-op when they are loaded. */
export async function loadProofs(s, study) {
  if (!s || proofsLoaded(s, study)) return;
  // marked after a yield, so a caller that forgot the await still finds them not loaded on its next synchronous line
  await null;
  const m = loaded.get(s);
  if (m !== ALL) marks(s).add(String(study ?? ''));
}

// The callers that read every study's proofs on purpose, each with its reason (answer 2): a page, the Overview or a save never does; it
// reads the per-study summaries (proofSummary, citedFilesOf) or loads the studies it shows. app/lint-cells.mjs refuses a call elsewhere.
export const ALL_PROOFS = {
  'tools/lykos-after-build.mjs': 'checks every saved output against the cells it cites, after a build',
  'app/src/lib/bundle.mjs': 'the bundle exports every cell with its proof',
  // a search run without a study, never at open or when the index is built; step 3 replaces it with a scan over the per-study proof
  // chunks (a quote index only if that scan proves slow on Sham; design thread, 5 Dec 2026, answer A)
  'app/src/lib/project-memory.mjs': 'the assistant\'s project search reads every quote',
  'app/src/lib/cells-bulk.mjs': 'folder setup carries the cells of earlier states with their proofs',
  'tools/lykos-convert.mjs': 'the conversion to the proof store compares every proof before and after',
};
/** Load the proofs of every study, for a whole-project batch tool named in ALL_PROOFS. `why` is that tool's reason, said again at the call. */
export async function loadAllProofs(s, why) {
  if (!why) throw new Error('loadAllProofs needs the reason this caller reads every study\'s proofs');
  await null;
  if (s) loaded.set(s, ALL);
}

/**
 * Read every study's proofs one study at a time, for a whole-project scan named in ALL_PROOFS: `fn(study, refs)` runs with that study's
 * proofs loaded, and a study that was not loaded before is let go after it, so the scan does not leave every proof in memory (design
 * thread, 5 Dec 2026). `fn` reads what it needs (proofOf) and keeps only that.
 */
export async function forEachStudyProofs(s, why, fn) {
  if (!why) throw new Error('forEachStudyProofs needs the reason this caller reads every study\'s proofs');
  for (const [study, refs] of cellsByStudy(s)) {
    const had = proofsLoaded(s, study);
    await loadProofs(s, study);
    try { fn(study, refs); } finally { if (!had && loaded.get(s) !== ALL) loaded.get(s)?.delete(String(study ?? '')); }
  }
}

/** Hand the loaded marks of `from` to `to`, a state made from it (applyChanges, a store's next state). */
export function carryLoaded(from, to) {
  const m = from && loaded.get(from);
  if (!m || !to || to === from) return to;
  const n = loaded.get(to);
  if (m === ALL || n === ALL) loaded.set(to, ALL);
  else for (const id of m) marks(to).add(id);
  return to;
}

const warned = new Set();
function needLoaded(s, study) {
  if (proofsLoaded(s, study)) return;
  const msg = `proofs not loaded for ${study}: await loadProofs(s, study) in the entry point before proofOf`;
  if (strictProofs()) throw new Error(msg);
  if (!warned.has(msg)) { warned.add(msg); console.warn(`lib/cells.mjs: ${msg}`); }
}

// the column without its table prefix and the cell's tail, as the checks key a field (lib/value-check.mjs valuesToCheck)
const checkKey = r => `${r.column.slice(r.column.indexOf('.') + 1)}${r.outcome ? `~${r.outcome}` : ''}${r.arm ? `@${r.arm}` : ''}`;

/**
 * A cell's proof, or undefined when the project holds no such cell: { evidence, note, rationale, origin, extractor, proposedBy,
 * acceptedBy, acceptedAt, at, verifiedAt, verification (as stored: 'verified', 'accepted', 'unverified' or null), state ('proposed' while
 * a model's value is not taken, else 'accepted'), derivation, resolution, sourceLocator, source, restructured, retyped, checks (the model
 * or second-reader verdict of lib/value-check.mjs, or null) }. Call after loadProofs(s, ref.study): it throws in tests and development when
 * the study is not loaded.
 */
export function proofOf(s, r0) {
  const r = ref(r0);
  needLoaded(s, r.study);
  const e = entryAt(s, keyOf(r));
  if (e == null) return undefined;
  return {
    evidence: e.evidence ?? [], note: e.note ?? null, rationale: e.rationale ?? null, origin: e.origin ?? null, extractor: e.extractor ?? null,
    proposedBy: e.proposed_by ?? null, acceptedBy: e.accepted_by ?? null, acceptedAt: e.accepted_at ?? null, at: e.at ?? null,
    verifiedAt: e.verified_at ?? null, verification: e.verification ?? null,
    state: e.verification === 'unverified' ? 'proposed' : 'accepted', derivation: e.derivation ?? null, resolution: e.resolution ?? null,
    sourceLocator: e.source_locator ?? null, source: e.source ?? null, restructured: e.restructured ?? null, retyped: e.retyped ?? null,
    checks: cellCheck(s, r),
  };
}

// The proof fields as stored, for a writer that carries them into the entry it makes from a cell (a recode, a retype, a move, a plan's
// proposal): copied as they are, an absent field stays absent and nothing is normalized (proofOf gives `evidence: []` and `note: null`,
// which would change what such a writer writes). A carry runs inside a synchronous reducer, so its entry point loads the studies first (change-file studiesOfOps, loadProofsOf); an unloaded study throws in
// every build, since a carry that found nothing would drop the proof (design thread, 5 Dec 2026).
const pickProof = (e, names) => { const out = {}; if (e) for (const n of names) if (e[n] !== undefined) out[n] = e[n]; return out; };
/** The stored fields `names` (default the evidence) of a cell's proof, as held, to carry into an entry a writer makes; {} for no cell. */
export function carriedProof(s, r0, names = ['evidence']) {
  const r = ref(r0);
  if (!proofsLoaded(s, r.study)) throw new Error(`proofs not loaded for ${r.study}: load the study before carrying its proof`);
  return pickProof(entryAt(s, keyOf(r)), names);
}
/** loadProofs for each of `studies`. */
export async function loadProofsOf(s, studies) { for (const st of new Set(studies)) await loadProofs(s, st); }
/** The same for an entry the writer already holds: one of a values section it builds itself (folder init) or a plan's cell it walks. */
export const entryProof = (e, names = ['evidence']) => pickProof(e, names);
/**
 * The stored fields `names` (default the evidence) of a cell's proof, as held, without loadProofs: for a synchronous reader that shows a
 * cell with its quotes and cannot await (the assistant's focus, a record's page, a row's sources, as cellNoteOf for the note). The fields
 * stay where they are stored; where they live in the new structure, and whether these readers load first, is row 89's storage question.
 * {} for no cell.
 */
export const heldProofOf = (s, r, names = ['evidence']) => pickProof(entryAt(s, keyOf(ref(r))), names);

/**
 * When a cell last changed, as stored: its `at`, else when it was verified, else ''. A summary (a table's changed time, lib/deps-graph.mjs):
 * needs no loadProofs; step 3 keeps it beside each study's proof counts.
 */
/** When the value was written, its `at` alone ('' when none): a check against a build time. */
export const cellWrittenAt = (s, r) => String(entryAt(s, keyOf(ref(r)))?.at || '');
/** When the value was verified ('' when never), without loadProofs. */
export const cellVerifiedAt = (s, r) => String(entryAt(s, keyOf(ref(r)))?.verified_at || '');
export const cellTimeOf = (s, r) => { const e = entryAt(s, keyOf(ref(r))); return e?.at || e?.verified_at || ''; };

// ---- citations ----------------------------------------------------------------------------------------------------------------

// What the proofs cite, as a summary (design thread, 5 Dec 2026, answer 2): a page, the Overview or a save reads which files the cells
// cite without loading any study's proofs. Today it is read from the entries; step 3 keeps it beside each study's proof counts.
const citeRow = (r, x, i, imported, locator = false) => ({ ref: r, kind: x?.kind ?? null, path: typeof x?.path === 'string' && x.path ? x.path : null,
  docId: x?.doc_id ?? null, version: x?.document_version ?? null, page: x?.page ?? null,
  // where in a cited file (a workbook's { sheet, cell }), as stored
  place: !locator && x?.locator && typeof x.locator === 'object' ? x.locator : null, first: i === 0, imported, locator });

/**
 * One row per item a cell's proof cites: { ref, kind, path, docId, version (a document version's hash), page, place (where in a cited file,
 * as stored: a workbook's { sheet, cell }), first (the cell's first
 * item), imported (the cell's value was imported from a file), locator (no evidence: read from the cell's source locator, kind text) }.
 * `study` limits it to one study. Needs no loadProofs.
 */
export function citationsOf(s, { study = null } = {}) {
  const out = [], map = cellRows(s) || {};
  const one = (k, e) => {
    // an explicit evidence list, even an empty one, supersedes an older source locator (app/test/deps-graph.test.mjs)
    const listed = Array.isArray(e?.evidence), items = listed ? e.evidence : [];
    if (!items.length && (listed || !e?.source_locator)) return;
    const r = refOf(k, e), imported = e.origin === 'imported';
    if (items.length) items.forEach((x, i) => out.push(citeRow(r, x, i, imported)));
    else out.push(citeRow(r, { ...e.source_locator, kind: 'text' }, 0, imported, true));
  };
  if (study != null) for (const r of cellsOf(s, { study })) one(keyOf(r), entryAt(s, keyOf(r)));
  else for (const k in map) one(k, entryAt(s, k));
  return out;
}

/** The files the proofs cite by path: Map(path → Set(study id)). Needs no loadProofs. */
export function citedFilesOf(s) {
  const by = new Map();
  for (const c of citationsOf(s)) if (c.path && !c.locator) { let set = by.get(c.path); if (!set) by.set(c.path, set = new Set()); set.add(c.ref.study); }
  return by;
}

/** The files one study's proofs cite by path, in first-cited order. Needs no loadProofs. */
export const citedFilesOfStudy = (s, study) => [...new Set(citationsOf(s, { study }).filter(c => c.path && !c.locator).map(c => c.path))];

// ---- checks ----------------------------------------------------------------------------------------------------------------------

// The value checker's records: `valueChecks.studies[study]`, or on a converted project (dataLayout.checks) `cellProofs[study].checks`, the
// same record ({ by, model, at, template, problems, fields }); the section valueChecks keeps v, sourceFiles and sourceReadings. The check
// key is made and read here only. Read after loadProofs (docs/Cells_Module.md, "Value checks").

/** Whether the project keeps its value checks in each study's proofs (tools/lykos-convert.mjs --step proofs; separateChecks). */
export const checksApart = s => Number(s?.dataLayout?.checks) >= 1 && Number(s?.dataLayout?.proofs) >= 1;
function checkStore(s) {
  if (s?.cellProofs == null) throw new Error('the proof store (cellProofs) is not read: read it with the value checks');
  return s.cellProofs;
}
// one study's stored check record, or undefined
const checkRec = (s, study) => (checksApart(s) ? checkStore(s)[study]?.checks : s?.valueChecks?.studies?.[study]);
// a study's check record replaced (converted: a new study entry, so a save rewrites that study's bucket only)
function putCheckRec(s, study, rec) {
  if (!checksApart(s)) { const vc = s.valueChecks ||= { v: 1, studies: {} }; (vc.studies ||= {})[study] = rec; return rec; }
  const store = checkStore(s), entry = { ...(store[study] || {}) };
  if (rec) entry.checks = rec; else delete entry.checks;
  if (Object.keys(entry).length) store[study] = entry; else delete store[study];
  s.valueChecks ||= { v: 1 };
  return rec;
}
/** Move the value checks into each study's proofs (dataLayout.checks; the proofs apart first); answers how many studies' moved. */
export function separateChecks(s) {
  if (checksApart(s)) return 0;
  if (!(Number(s?.dataLayout?.proofs) >= 1)) throw new Error('the value checks go into the proof store: separate the proofs first');
  const { studies, ...rest } = s.valueChecks || {};
  s.dataLayout = { ...(s.dataLayout || {}), checks: 1 };
  s.cellProofs ||= {};
  if (s.valueChecks) s.valueChecks = rest;
  for (const st of Object.keys(studies || {})) putCheckRec(s, st, studies[st]);
  return Object.keys(studies || {}).length;
}

/** A cell's check record ({ verdict, recorded, quote, page, settled, challenge, coverage, by, at, … }), or null. Independent of the value entry. */
export const cellCheck = (s, r) => checkRec(s, r.study)?.fields?.[checkKey(ref(r))] ?? null;
/** cellCheck by address, held or not. */
export function checkAt(s, a) { let r = cellAt(s, a); if (!r) try { r = cellAt(s, a, { create: true }); } catch { return null; } return cellCheck(s, r); }

const RUN = ['by', 'model', 'at', 'template', 'problems'];

/**
 * The checks of one study as the value checker addresses them: { run, fields, refs }. `run` is the last checking run over the study ({ by,
 * model, at, template, problems }, the parts it recorded), null when none was recorded; `fields` the checks by check key (do not change it:
 * writes are setCheck, putStudyChecks and moveCell); `refs` a Map check key → the cell's reference, worked out when first read (the study's cells).
 */
export function studyChecks(s, study) {
  const rec = checkRec(s, study);
  const run = rec && RUN.some(k => rec[k] !== undefined) ? Object.fromEntries(RUN.filter(k => rec[k] !== undefined).map(k => [k, rec[k]])) : null;
  let refs = null;
  return {
    run, fields: rec?.fields || {},
    get refs() { if (!refs) { refs = new Map(); for (const r of cellsOf(s, { study }).reverse()) refs.set(checkKey(r), r); } return refs; },
  };
}

/**
 * Record one study's checking run, replacing its checks: `run` { by, model, at, template, problems? } and `checks` by check key (as
 * studyChecks gives them). With setCheck the only writers of checks: from step 3 they also update the study's proof summary. Neither
 * changes a value; a settle that corrects one calls the value writer too, in the same change. Only where lint-src allows value writes.
 */
export function putStudyChecks(s, study, { run = null, checks = {} } = {}) {
  const r = run || {}, rec = {};
  for (const k of ['by', 'model', 'at', 'template']) if (r[k] !== undefined) rec[k] = r[k];
  rec.fields = checks;
  if (r.problems !== undefined) rec.problems = r.problems;
  return putCheckRec(s, study, rec);
}

/** Record one cell's check (a single verdict, a settled decision), keeping the study's other checks and run. See putStudyChecks. */
export function setCheck(s, r, check) {
  if (checksApart(s)) {
    const was = checkRec(s, r.study);
    putCheckRec(s, r.study, { ...(was || {}), fields: { ...(was?.fields || {}), [checkKey(ref(r))]: check } });
    return check;
  }
  s.valueChecks ||= { v: 1, studies: {} };
  s.valueChecks.studies ||= {};
  const st = s.valueChecks.studies[r.study] ||= { fields: {} };
  st.fields ||= {};
  st.fields[checkKey(ref(r))] = check;
  return check;
}

/**
 * Move a cell to another cell of the same study with nothing of it lost (a wide table's outcome column read as an outcome entry's statistic,
 * lib/outcome-migrate.mjs): the value with its text, origin, extractor, evidence, derivation, verification and lock, and its check. The
 * value's column, outcome and arm follow the new cell, and `restructured` records where it was ({ from: the old key, column: the old column
 * id, at, by; text: the words it had, when `nr` changed them }). `nr` turns a value written "NR" or "NR (…)" into availability not reported,
 * the bracketed words kept as its qualifier. From step 3 the cell's whole proof entry moves here too; a check never moves without its value.
 * Reducer. Answers { moved, refused }: refused names why nothing moved (the old value is gone, its text is no longer `was`, the new cell
 * holds a value or a check, the two cells are in different studies).
 */
export function moveCell(s, from0, to0, { was = null, nr = null, column = null, at = new Date().toISOString(), by = '' } = {}) {
  const from = ref(from0), to = ref(to0), fromKey = keyOf(from), toKey = keyOf(to), prior = entryAt(s, fromKey);
  const no = refused => ({ moved: false, refused });
  if (!prior) return no('The value is gone');
  if (cellRows(s)?.[toKey]) return no('The new cell holds a value');
  if (was != null && String(prior.reported_value ?? '') !== was) return no('The value changed since');
  if (from.study !== to.study) return no('The cells are in different studies');
  const checks = checkRec(s, from.study)?.fields;
  if (checks?.[checkKey(to)]) return no('The new cell holds a check');
  const next = { ...prior, field_id: to.column, ...(to.outcome ? { entry: to.outcome } : {}), restructured: { from: fromKey, column: column || prior.field_id, at,
    ...(by ? { by } : {}), ...(nr ? { text: String(prior.reported_value ?? '') } : {}) } };
  if (to.arm) next.arm = to.arm; else delete next.arm;
  if (nr) { next.availability = 'not_found'; next.reported_value = 'NR'; next.normalized_value = null; if (nr.qualifier) next.qualifier = nr.qualifier; }
  setEntry(s, toKey, next);
  dropEntry(s, fromKey);
  moveCheck(s, from, to);
  return { moved: true, refused: null };
}

// a cell's check follows its value to the new cell (moveCell, which has refused a target that holds one); not exported: a check never moves alone
function moveCheck(s, from, to) {
  const rec = checkRec(s, from.study), fields = rec?.fields, a = checkKey(ref(from)), b = checkKey(ref(to));
  if (!fields || !fields[a] || fields[b]) return false;
  if (checksApart(s)) { const next = { ...fields, [b]: fields[a] }; delete next[a]; putCheckRec(s, from.study, { ...rec, fields: next }); return true; }
  fields[b] = fields[a];
  delete fields[a];
  return true;
}

/**
 * The paths of the checks for the change and logged-write helpers of the command-line tools (`[path, value]` entries, `set_if` ops), so
 * that no tool spells the stored shape: the section's version, a study's run and checks, one cell's check by key, a source file by hash.
 * `s` the project the change is for: a converted one (checksApart) keeps a study's checks in its proofs.
 */
export const CHECK_PATHS = Object.freeze({
  version: () => ['valueChecks', 'v'],
  study: (study, s) => (checksApart(s) ? ['cellProofs', study, 'checks'] : ['valueChecks', 'studies', study]),
  cell: (study, key, s) => [...CHECK_PATHS.study(study, s), 'fields', key],
  sourceFile: sha256 => ['valueChecks', 'sourceFiles', sha256],
});

/** Whether the project holds any value check at all (the section; with `studies`, a list of studies' checks in it, even an empty one). */
export const hasChecks = (s, { studies = false } = {}) => !!(!studies ? s?.valueChecks : checksApart(s) ? checkedStudiesOf(s).length : s?.valueChecks?.studies);

/** The studies with a check record, in the stored order (converted: the proof store's order). */
export const checkedStudiesOf = s => (checksApart(s) ? Object.keys(checkStore(s)).filter(st => checkStore(s)[st]?.checks) : Object.keys(s?.valueChecks?.studies || {}));

/** The source file registered under a hash (a study's evidence file: { kind, sourceId, file, sha256, url }), or null. */
export const sourceFileOf = (s, sha256) => s?.valueChecks?.sourceFiles?.[sha256] ?? null;

/** The reading assigned to one cell's sources ({ by, why, sha256, … }) by study and check key, or null. */
export const sourceReadingOf = (s, study, key) => s?.valueChecks?.sourceReadings?.[study]?.[key] ?? null;

// ---- writes ----------------------------------------------------------------------------------------------------------------------

/** Put one cell's stored entry, making the section when there is none. Only where lint-src allows a write of accepted values. */
export function putCell(s, r, entry) {
  const k = writableKeyOf(ref(r));
  makeValueSection(s);
  return setEntry(s, k, entry);
}

/**
 * A cell's entry with its own fields naming it as its key does (build step 2, the value writers): paper_id and field_id from the reference,
 * entry and arm set from it or dropped when it has none; study_id set when the entry has none or holds a string that is no record id of
 * the cell's scope (the library for a library record's cell), kept when it names another such record (a study apart from its record). The rest of the entry is the caller's; the fields keep their
 * place in it. Pure: for a writer that builds a values section of its own (an import making a new project); writeCell puts it.
 */
export function stampedEntry(s, r0, entry) {
  const r = ref(r0), e = { ...entry, paper_id: r.study, field_id: r.column };
  // a study apart from its record is kept only as a record of the cell's own scope: the library's for a library record's cell
  const scenario = !isRecordOf(s, r.study);
  if (e.study_id == null || (e.study_id !== r.study && !isRecordOf(s, String(e.study_id), { scenario }))) e.study_id = r.study;
  if (r.outcome) e.entry = r.outcome; else delete e.entry;
  if (r.arm) e.arm = r.arm; else delete e.arm;
  return e;
}

/** Put one cell's entry with its fields stamped from the reference (stampedEntry). Only where lint-src allows a write of accepted values. */
export const writeCell = (s, r, entry) => putCell(s, r, stampedEntry(s, r, entry));

/** Write `fields` over the held entry of a cell, or over `fresh` when none is held, its fields stamped (writeCell); answers the entry written. */
export const updateCell = (s, r, fields, fresh = {}) => writeCell(s, r, { ...(entryAt(s, keyOf(ref(r))) || fresh), ...fields });

export function patchCell(s, r, fields) {
  const k = keyOf(ref(r)), held = entryAt(s, k), next = { ...held, ...fields };
  if (held == null) return null;
  for (const n in fields) if (fields[n] === undefined) delete next[n];
  return setEntry(s, k, next);
}

export function copyCell(s, from, to, fields = {}) {
  const held = entryAt(s, keyOf(ref(from))), k = keyOf(ref(to));
  if (held == null || cellRows(s)?.[k]) return null;
  return setEntry(s, k, { ...held, ...fields });
}

/** Remove one cell; true when there was one. */
export function deleteCell(s, r) {
  const k = keyOf(ref(r));
  if (!cellRows(s) || !Object.hasOwn(cellRows(s), k)) return false;
  dropEntry(s, k);
  return true;
}

/** Replace the whole values section (an import, a migration, a restore). */
export function setValueMap(s, map) { return storeValues(s, map); }
export const makeValueSection = s => { s.values ||= levelled(s) ? { [LEVELS_MARK]: 1 } : {}; };

// ---- legacy pass-throughs (counted by app/lint-cells.mjs) -----------------------------------------------------------------------

/** LEGACY: the stored entry of a cell by reference or by key. */
export const cellEntry = (s, r) => entryAt(s, typeof r === 'string' ? r : keyOf(ref(r)));

/** LEGACY: every cell as [key, stored entry], in the stored order. */
export const cellEntriesOf = s => Object.entries(joinedValues(s) || {});

/** LEGACY: every stored entry, in the stored order. */
export const cellValuesOf = s => Object.values(joinedValues(s) || {});

/** LEGACY: the values section itself, for code that indexes it by key; undefined when there is none. */
export const valueMap = s => joinedValues(s);

/** LEGACY: put an entry under a stored key as it is (lib/cells-bulk.mjs), in a new section object; a converted project's stored apart. */
export function putEntryAt(s, key, entry) { if (!levelled(s)) s.values = { ...(s.values || {}) }; else makeValueSection(s); return setEntry(s, key, entry); }

/** LEGACY: the values section, made when there is none (a writer about to put many cells). */
export function ensureValueMap(s) {
  if (valuesApart(s)) throw new Error('a converted project\'s values are written through putCell or setValueMap, not into the section');
  if (!s.values) s.values = {};
  return s.values;
}

// ---- patients --------------------------------------------------------------------------------------------------------------------

const EVIDENCE = 'evidence';

/**
 * A patient cell's address `<record>:<row>:<column>` (a person check's or an evidence check's item after `patient:`), read from the right:
 * a column id and a row id hold no ':', a record may (a DOI, Raizer 2003's). { record, row, column }, or null when a part is empty.
 */
export function patientCellAt(address) {
  const t = String(address ?? ''), c = t.lastIndexOf(':'), r = c > 0 ? t.lastIndexOf(':', c - 1) : -1;
  if (r < 1 || c - r < 2 || c === t.length - 1) return null;
  return { record: t.slice(0, r), row: t.slice(r + 1, c), column: t.slice(c + 1) };
}

/** The ids of the patient rows, in the stored order, optionally of one study. */
export const patientIdsOf = (s, { study = null } = {}) => (storedPatients(s) || []).filter(p => study == null || p.study_id === study).map(p => p.id);

/** How many patient rows the project holds. */
export const patientCountOf = s => (storedPatients(s) || []).length;

/** How many patients the analyses count: a patient reported in several papers (a confirmed case, lib/patient-cases.mjs) once. */
export const patientCaseCountOf = s => caseRowsOf(s, storedPatients(s) || []).length;

/** The study id of each patient row, in the stored order (one per row, repeats kept). */
export const patientStudyIdsOf = s => (storedPatients(s) || []).map(p => p.study_id);

/** Whether the project has a patient section at all, as opposed to one with no rows. */
export const hasPatientSection = s => !!s?.participants;

// The row of a patient id, as `find` gives it, through an index of the rows array (docs/Cells_Module.md).
const rowIndex = new WeakMap();
function rowOf(s, id) {
  const list = storedPatients(s);
  if (!list) return undefined;
  if (!rowIndex.has(list)) { rowIndex.set(list, null); return list.find(p => p.id === id); }
  for (let pass = 0; pass < 2; pass++) {
    let m = rowIndex.get(list);
    if (!m) {
      m = new Map();
      for (let i = 0; i < list.length; i++) { const k = list[i]?.id; if (!m.has(k)) m.set(k, i); }
      rowIndex.set(list, m);
    }
    const i = m.get(id);
    if (i === undefined) return list.find(p => p.id === id);
    if (list[i]?.id === id) return list[i];
    rowIndex.set(list, null);
  }
  return list.find(p => p.id === id);
}

/** One patient cell's value (the stored value, undefined when absent). The row's evidence is not a column: read it with patientEvidence. */
export function patientValue(s, id, column) {
  if (column === EVIDENCE) return undefined;
  return rowOf(s, id)?.[column];
}

/**
 * The evidence of one patient cell as stored (`[{ source, proof, rule, wording, … }]`; older rows may hold one piece or a string), [] when
 * none. Call after loadProofs(s, study).
 */
export const patientEvidence = (s, id, column) => evidenceOfRow(s, rowOf(s, id))?.[column] ?? [];
/** A patient row's whole evidence as stored (column → items), or undefined. */
export const patientRowEvidence = (s, id) => evidenceOfRow(s, rowOf(s, id));

// ---- the proof store (build step 3; docs/Cells_Module.md, "Proof store") ----
const PROOFS = 'cellProofs';
/** Whether the project keeps its cells' proofs apart from its rows (converted: tools/lykos-convert.mjs --step proofs). */
export const proofsApart = s => Number(s?.dataLayout?.proofs) >= 1;
const rowStudy = p => String(p?.study_id ?? '');
const rowKey = p => (p?.id == null || p.id === '' ? null : String(p.id));
// a converted project read without its store (a partial read) is refused, never read or written as having no evidence
function storedEvidence(s, p) {
  if (s?.[PROOFS] == null) throw new Error('the proof store (cellProofs) is not read: read it with the patient rows');
  const m = s[PROOFS][rowStudy(p)]?.patients, k = rowKey(p);
  return m && k != null && Object.hasOwn(m, k) ? [m[k]] : null;
}
const evidenceOfRow = (s, p) => (!p || typeof p !== 'object' ? undefined : 'evidence' in p || !proofsApart(s) ? p.evidence : storedEvidence(s, p)?.[0]);
function joinRow(s, p) {
  const e = p && typeof p === 'object' && !('evidence' in p) && proofsApart(s) ? storedEvidence(s, p) : null;
  return e ? { ...p, evidence: e[0] } : p;
}
const sameMap = (a, b) => { const ka = a ? Object.keys(a) : []; return ka.length === (b ? Object.keys(b).length : 0) && ka.every(k => Object.hasOwn(b, k) && a[k] === b[k]); };
// rows in today's shape (`next`) stored apart; `joined[i]` is `stored[i]` joined
function storeRows(s, stored, joined, next) {
  const bareOf = new Map(joined.map((j, i) => [j, stored[i]])), seen = new Map(), uid = p => `${rowStudy(p)}\u0000${rowKey(p)}`;
  for (const p of next) if (rowKey(p) != null) seen.set(uid(p), (seen.get(uid(p)) || 0) + 1);
  const ev = new Map(), studies = new Set(stored.filter(p => p && typeof p === 'object').map(rowStudy));
  const rows = next.map(p => {
    if (!p || typeof p !== 'object') return p;
    studies.add(rowStudy(p));
    const was = bareOf.get(p);
    if (!('evidence' in p)) return was ?? p;
    if (rowKey(p) == null || seen.get(uid(p)) > 1) return was && 'evidence' in was ? was : p;
    let m = ev.get(rowStudy(p)); if (!m) ev.set(rowStudy(p), (m = {}));
    m[rowKey(p)] = p.evidence;
    if (was && !('evidence' in was)) return was;
    const { evidence: _e, ...row } = p;
    return row;
  });
  if (rows.length !== stored.length || rows.some((p, i) => p !== stored[i]) || !s.participants) putStoredPatients(s, rows);
  for (const st of studies) {
    const now = ev.get(st);
    if (sameMap(s[PROOFS]?.[st]?.patients, now)) continue;
    if (!s[PROOFS]) s[PROOFS] = {};
    const entry = { ...(s[PROOFS][st] || {}) };
    if (now) entry.patients = now; else delete entry.patients;
    if (Object.keys(entry).length) s[PROOFS][st] = entry; else delete s[PROOFS][st];
  }
  // a removed row's reported text goes with it (a row read again under its id keeps it)
  let live = null;
  for (const st of studies) {
    const rep = s[PROOFS]?.[st]?.[REPORTED];
    if (!rep) continue;
    if (!live) { live = new Set(); for (const p of rows) if (p && typeof p === 'object') live.add(`${rowStudy(p)}\u0000${rowKey(p)}`); }
    const gone = Object.keys(rep).filter(k => !live.has(`${st}\u0000${k}`));
    if (!gone.length) continue;
    const kept = { ...rep }; for (const k of gone) delete kept[k];
    const entry = { ...s[PROOFS][st] };
    if (Object.keys(kept).length) entry[REPORTED] = kept; else delete entry[REPORTED];
    if (Object.keys(entry).length) s[PROOFS][st] = entry; else delete s[PROOFS][st];
  }
}
// a patient writer on a converted project runs today's writer on the joined rows, then stores what it wrote apart
function viaJoined(s, write) {
  if (!proofsApart(s)) return write(s);
  const stored = storedPatients(s) || [], joined = stored.map(p => joinRow(s, p)), had = s.participants ? joined : undefined;
  const t = { participants: had }, out = write(t);
  if (t.participants !== had) storeRows(s, stored, joined, t.participants || []);
  return out === t.participants ? storedPatients(s) : out;
}
/** Mark the project converted and move each patient row's evidence to cellProofs; answers how many rows' moved (0: converted already). */
export function separateProofs(s) {
  if (proofsApart(s)) return 0;
  const rows = storedPatients(s) || [];
  s.dataLayout = { ...(s.dataLayout || {}), proofs: 1 };
  s[PROOFS] ||= {};
  storeRows(s, rows, rows, rows);
  return rows.filter((p, i) => p && typeof p === 'object' && 'evidence' in p && !('evidence' in (storedPatients(s)[i] || {}))).length;
}

// The reported text (data structure step 4, rest; docs/Cells_Module.md, "Reported text"): the paper's wording a coded patient cell was
// coded from, kept in that cell's proof once the wording column is gone (tools/lykos-convert.mjs --step wording):
// cellProofs[study].reported[row id][column] = { text, from (the wording column it came from), evidence (that column's, when it had any) }.
// Only a converted project holds it; a project in today's layout keeps its wording columns and reads as before.
const REPORTED = 'reported';
function reportedOfRow(s, p, column) {
  if (!p || typeof p !== 'object' || !proofsApart(s)) return undefined;
  if (s?.[PROOFS] == null) throw new Error('the proof store (cellProofs) is not read: read it with the patient rows');
  const k = rowKey(p), m = k == null ? null : s[PROOFS][rowStudy(p)]?.[REPORTED]?.[k];
  return m && Object.hasOwn(m, column) ? m[column] : undefined;
}
/** A patient cell's reported text as kept in its proof ({ text, from, evidence? }), or undefined. Read with the proof store, like patientEvidence. */
export const reportedOf = (s, id, column) => reportedOfRow(s, rowOf(s, id), column);
/** A patient row's reported texts (column → { text, from, evidence? }), or undefined. */
export function patientRowReported(s, id) {
  const p = rowOf(s, id);
  if (!p || typeof p !== 'object' || !proofsApart(s)) return undefined;
  if (s?.[PROOFS] == null) throw new Error('the proof store (cellProofs) is not read: read it with the patient rows');
  return rowKey(p) == null ? undefined : s[PROOFS][rowStudy(p)]?.[REPORTED]?.[rowKey(p)];
}
/**
 * A patient row's reported texts as the cells they were before the wording step (the proof checker and the proof totals count and check them
 * as before): { [wording column]: { text, evidence? } } for each kept text whose wording column the row does not hold itself; null when none.
 * `p` a row as patientRowsOf or patientReports gives it. Read with the proof store.
 */
export function reportedCellsOfRow(s, p) {
  if (!p || typeof p !== 'object' || !proofsApart(s)) return null;
  if (s?.[PROOFS] == null) throw new Error('the proof store (cellProofs) is not read: read it with the patient rows');
  const k = rowKey(p), m = k == null ? null : s[PROOFS][rowStudy(p)]?.[REPORTED]?.[k];
  let out = null;
  for (const e of Object.values(m || {})) {
    if (!e?.from || Object.hasOwn(p, e.from) || e.text == null || String(e.text).trim() === '') continue;
    (out ||= {})[e.from] = { text: e.text, ...(e.evidence !== undefined ? { evidence: e.evidence } : {}) };
  }
  return out;
}
/** The reader lib/patient-derived.mjs hands "{Column:reported}" to: (row, column id) → the reported text, or undefined. */
export const reportedReader = s => (row, column) => reportedOfRow(s, row, column)?.text;
/** Keep `entry` ({ text, from, evidence? }) as a patient cell's reported text, or with null take it away. Converted projects only (throws otherwise). */
export function setReported(s, id, column, entry) {
  if (!proofsApart(s)) throw new Error('reported text is kept in the proof store: convert the project first (tools/lykos-convert.mjs --step proofs)');
  const p = rowOf(s, id);
  if (!p || rowKey(p) == null || column === EVIDENCE || PATIENT_META.has(column)) return false;
  if (s[PROOFS] == null) throw new Error('the proof store (cellProofs) is not read: read it with the patient rows');
  const st = rowStudy(p), k = rowKey(p), entryOf = { ...(s[PROOFS][st] || {}) }, rep = { ...(entryOf[REPORTED] || {}) }, cells = { ...(rep[k] || {}) };
  if (entry == null) delete cells[column]; else cells[column] = entry;
  if (Object.keys(cells).length) rep[k] = cells; else delete rep[k];
  if (Object.keys(rep).length) entryOf[REPORTED] = rep; else delete entryOf[REPORTED];
  if (Object.keys(entryOf).length) s[PROOFS][st] = entryOf; else delete s[PROOFS][st];
  return true;
}
/** Take patient columns out of every row, their evidence with them (a wording column moved into reported text). Returns how many rows changed. */
export const dropPatientCells = (s, columns) => viaJoined(s, t => {
  const drop = new Set(columns); let n = 0;
  const has = o => o && typeof o === 'object' && Object.keys(o).some(k => drop.has(k));
  const without = o => Object.fromEntries(Object.entries(o).filter(([k]) => !drop.has(k)));
  const next = (storedPatients(t) || []).map(p => {
    if (!p || typeof p !== 'object' || (!has(p) && !has(p.evidence))) return p;
    n++;
    const row = without(p);
    if ('evidence' in p && p.evidence && typeof p.evidence === 'object' && !Array.isArray(p.evidence)) row.evidence = without(p.evidence);
    return row;
  });
  if (n) putStoredPatients(t, next);
  return n;
});

// The values' proofs: cellProofs[study].values[key] (docs/Cells_Module.md, "Proof store, values").
/** Whether the project keeps its values' proofs apart too (dataLayout.values, tools/lykos-convert.mjs --step proofs). */
export const valuesApart = s => proofsApart(s) && Number(s?.dataLayout?.values) >= 1;

// ---- the values section by level (data structure step 5; docs/Cells_Module.md, "Values by level"): pure, maps in and maps out -------
//
// A converted project's values section is { $levels: 1, [study]: bucket }, a bucket one study's rows by level:
//   { study: { [column]: entry }, arm: { [arm]: { [column]: entry } }, outcome: { [outcome]: { [column]: entry } },
//     outcomeArm: { [outcome]: { [arm]: { [column]: entry } } } }
// and `$other: { [key]: entry }` for a key the levels do not give back exactly (none on glioma). The study is the key before its last ':'
// (cells.mjs addressParts: a study id may be a DOI holding ':', a column id never holds one), so a key goes in and comes back unchanged.

export const LEVELS_MARK = '$levels';
export const OTHER = '$other';
const CELL = /^([^~@]+)(?:~([^~@]+))?(?:@([^~@]+))?$/;
const own = (o, k) => o != null && Object.hasOwn(o, k);

/** Where a stored key goes: [study, level, member…, column], or null when it goes to $other. */
export function levelPlaceOf(key) {
  const k = String(key), { study, cell } = addressParts(k);
  if (!study || k.startsWith('$')) return null;
  const m = CELL.exec(cell);
  if (!m) return null;
  const [, column, outcome, arm] = m;
  return outcome != null && arm != null ? [study, 'outcomeArm', outcome, arm, column]
    : outcome != null ? [study, 'outcome', outcome, column]
      : arm != null ? [study, 'arm', arm, column]
        : [study, 'study', column];
}
const keyOfPlace = (study, level, path) => {
  const column = path[path.length - 1];
  return level === 'study' ? `${study}:${column}` : level === 'arm' ? `${study}:${column}@${path[0]}`
    : level === 'outcome' ? `${study}:${column}~${path[0]}` : `${study}:${column}~${path[0]}@${path[1]}`;
};
const DEPTH = { study: 1, arm: 2, outcome: 2, outcomeArm: 3 };
export const LEVELS = Object.keys(DEPTH);

/** Whether a values section is kept by level. */
export const isLevelled = m => own(m, LEVELS_MARK);

/** Calls fn(key, entry) for each value of a levelled section, study by study, level by level. */
export function eachLevelled(m, fn) {
  for (const study of Object.keys(m)) {
    if (study === LEVELS_MARK) continue;
    if (study === OTHER) { for (const k of Object.keys(m[OTHER] || {})) fn(k, m[OTHER][k]); continue; }
    eachInBucket(study, m[study], fn);
  }
}
/** Calls fn(key, entry) for each value of one study's bucket. */
export function eachInBucket(study, b, fn) {
  if (!b) return;
  for (const level of LEVELS) {
    const top = b[level];
    if (!top) continue;
    const walk = (node, depth, path) => {
      for (const p of Object.keys(node)) {
        if (depth === 1) fn(keyOfPlace(study, level, [...path, p]), node[p]);
        else walk(node[p], depth - 1, [...path, p]);
      }
    };
    walk(top, DEPTH[level], []);
  }
}

/** The flat map, key → entry, of a levelled section. */
export function flatOf(m) { const out = {}; eachLevelled(m, (k, e) => { out[k] = e; }); return out; }

/** A flat map, key → entry, kept by level. */
export function levelledOf(map) {
  const out = { [LEVELS_MARK]: 1 };
  for (const k of Object.keys(map || {})) putIn(out, k, map[k], { fresh: true });
  return out;
}

/**
 * The section with one value put (entry) or taken out (entry undefined), copied on write: a new section object, a new bucket for the
 * study and new maps on the path, everything else shared; the old section is left as it was.
 */
export function withValue(m, key, entry) {
  const next = { ...m };
  if (entry === undefined) dropIn(next, key); else putIn(next, key, entry, { fresh: false });
  return next;
}

function putIn(m, key, entry, { fresh }) {
  const at = levelPlaceOf(key);
  const copy = o => (fresh ? o || {} : { ...(o || {}) });
  if (!at) { m[OTHER] = copy(m[OTHER]); m[OTHER][key] = entry; return; }
  const [study, ...path] = at;
  let node = m[study] = copy(m[study]);
  for (let i = 0; i < path.length - 1; i++) node = node[path[i]] = copy(node[path[i]]);
  node[path[path.length - 1]] = entry;
}
function dropIn(m, key) {
  const at = levelPlaceOf(key);
  if (!at) {
    if (!own(m[OTHER], key)) return;
    const o = { ...m[OTHER] }; delete o[key];
    if (Object.keys(o).length) m[OTHER] = o; else delete m[OTHER];
    return;
  }
  const [study, ...path] = at, chain = [m[study]];
  for (let i = 0; i < path.length - 1; i++) { const n = chain[i]?.[path[i]]; if (!n) return; chain.push(n); }
  if (!own(chain[chain.length - 1], path[path.length - 1])) return;
  // copy the path, then remove what it leaves empty, from the column up to the study
  let child = null;
  for (let i = path.length - 1; i >= 0; i--) {
    const n = { ...chain[i] };
    if (child === null && i === path.length - 1) delete n[path[i]];
    else if (child === undefined) delete n[path[i]];
    else n[path[i]] = child;
    child = Object.keys(n).length ? n : undefined;
  }
  if (child === undefined) delete m[study]; else m[study] = child;
}

/** The entry a levelled section holds under a key, or undefined. */
export function levelledAt(m, key) {
  const at = levelPlaceOf(key);
  if (!at) return m?.[OTHER]?.[key];
  let node = m;
  for (const p of at) { if (!own(node, p)) return undefined; node = node[p]; }
  return node;
}

/** The keys of one study's values in a levelled section, its bucket's and any of $other that start with it. */
export function keysOfStudy(m, study) {
  const out = [];
  eachInBucket(study, own(m, study) ? m[study] : null, k => out.push(k));
  for (const k of Object.keys(m?.[OTHER] || {})) if (k.startsWith(`${study}:`)) out.push(k);
  return out;
}

// ---- values by level (data structure step 5; docs/Cells_Module.md, "Values by level") ------------------------------------------------
/** Whether the project keeps its values by level, in buckets by study (dataLayout.levels; tools/lykos-convert.mjs --step levels). */
export const levelsApart = s => valuesApart(s) && Number(s?.dataLayout?.levels) >= 1;
const levelled = s => levelsApart(s) || isLevelled(s?.values);
const flatViews = new WeakMap();   // a levelled section's own object -> its flat map, key -> stored row
// a section's own object behind update()'s proxy (change-recorder.mjs puts targetOf on globalThis; no import: app/fit-code.mjs)
// and, inside an update, the store's proxy of a chunked section (store.mjs sectionOf): the flat view is kept by the section's own object,
// and a copy made from the proxy would mark every key (6 Dec 2026: a Sham value edit rebuilt the flat view and stringified every chunk)
const unwrap = v => { const t = globalThis[Symbol.for('lykos.targetOf')], o = globalThis[Symbol.for('lykos.sectionOf')]; const x = t ? t(v) : v; return o ? o(x) : x; };
// The stored rows as one flat map, key -> row: the section itself, or, kept by level, its flat view (built once per section object; a
// write makes a new section object and moves the view to it). Undefined when there is no section; a converted project read without its
// values, or with values not kept by level, is refused rather than read as empty or misread.
function cellRows(s) {
  const m = s?.values;
  if (m == null) { if (levelsApart(s)) throw new Error('This project keeps its values by level, and they were not read: read the values section with dataLayout'); return m; }
  if (!isLevelled(m)) { if (levelsApart(s)) throw new Error('This project keeps its values by level, but its values section is not kept so'); return m; }
  const t = unwrap(m);
  let f = flatViews.get(t);
  if (!f) flatViews.set(t, (f = flatOf(t)));
  return f;
}
// the writers' last step: one row put or taken out (a new section object, the study's bucket copied, the rest shared), or every row
function moveTo(s, key, row) {
  const old = unwrap(s.values), next = withValue(old, key, row), f = flatViews.get(old);
  s.values = next;
  if (!f) return;
  flatViews.delete(old);
  if (row === undefined) delete f[key]; else f[key] = row;
  flatViews.set(next, f);
}
function putRow(s, k, row) { if (levelled(s)) { makeValueSection(s); moveTo(s, k, row); } else s.values[k] = row; }
function dropRow(s, k) { if (levelled(s)) { if (s.values) moveTo(s, k, undefined); } else delete s.values[k]; }
function putRows(s, rows) { s.values = levelled(s) ? levelledOf(rows) : rows; }

/** Keep the values by level, in buckets by study (dataLayout.levels; after the proofs, separateValueProofs). Answers how many values. */
export function separateLevels(s) {
  if (levelsApart(s)) return 0;
  if (!valuesApart(s)) throw new Error('the values are kept by level after their proofs are kept apart (--step proofs first)');
  const rows = cellRows(s) || {};
  s.dataLayout = { ...(s.dataLayout || {}), levels: 1 };
  s.values = levelledOf(rows);
  return Object.keys(rows).length;
}
/** Whether the project keeps its patient rows in buckets by study (dataLayout.patients, format 7; tools/lykos-convert.mjs --step patients). */
export const patientsApart = s => levelsApart(s) && patientsByStudy(s);
export { isBucketed as patientsBucketed };
/**
 * Keep the patient rows in buckets by study (dataLayout.patients; after the values by level, separateLevels). Answers how many rows. Refused
 * when the buckets would not give the rows back in their order (a study's rows apart from each other, a study id an object puts first).
 */
export function separatePatients(s) {
  if (patientsByStudy(s)) return 0;
  if (!levelsApart(s)) throw new Error('the patient rows are kept by study after the values are kept by level (--step levels first)');
  const rows = storedPatients(s) || [];
  if (!bucketsKeepOrder(rows)) throw new Error('the patient rows would not come back in their order from buckets by study (a study\'s rows not together, or a study id such as "12"): not converted');
  s.dataLayout = { ...(s.dataLayout || {}), patients: 1 };
  if (s.participants != null) putStoredPatients(s, rows);
  return rows.length;
}
const VALUE_PROOF = ['evidence', 'note', 'rationale', 'source_locator', 'extractor', 'source', 'at', 'verified_at', 'proposed_by', 'accepted_by',
  'accepted_at', 'derivation', 'resolution', 'restructured', 'retyped'];
const IS_VALUE_PROOF = new Set(VALUE_PROOF);
const ORDER = '$order';
// a proof field goes back after the last row field ranked before it; an entry this does not give keeps its order ($order)
const RANK = new Map(['paper_id', 'study_id', 'field_id', 'entry', 'arm', 'origin', 'extractor', 'reported_value', 'normalized_value',
  'availability', 'qualifier', 'unit', 'verification', 'at', 'verified_at', 'note', 'source', 'evidence', 'rationale', 'source_locator', 'proposed_by',
  'accepted_by', 'accepted_at', 'derivation', 'resolution', 'restructured', 'retyped'].map((k, i) => [k, i]));
const rankOf = k => RANK.get(k) ?? Infinity;
const keptOnRow = (k, v) => k === 'extractor' && /^import:/.test(String(v ?? ''));
const plainEntry = e => e != null && typeof e === 'object' && !Array.isArray(e);
function mergeOrder(row, proof) {
  const keys = Object.keys(row);
  for (const p of Object.keys(proof)) {
    if (p === ORDER || Object.hasOwn(row, p)) continue;
    let at = 0;
    for (let i = keys.length - 1; i >= 0; i--) if (rankOf(keys[i]) <= rankOf(p)) { at = i + 1; break; }
    keys.splice(at, 0, p);
  }
  const out = {};
  for (const k of keys) out[k] = Object.hasOwn(row, k) ? row[k] : proof[k];
  return out;
}
function joinEntry(row, proof) {
  const order = proof[ORDER];
  if (!Array.isArray(order)) return mergeOrder(row, proof);
  const out = {};
  for (const k of order) if (Object.hasOwn(row, k)) out[k] = row[k]; else if (k !== ORDER && Object.hasOwn(proof, k)) out[k] = proof[k];
  for (const k of Object.keys(row)) if (!Object.hasOwn(out, k)) out[k] = row[k];
  for (const k of Object.keys(proof)) if (k !== ORDER && !Object.hasOwn(out, k)) out[k] = proof[k];
  return out;
}
function splitEntry(e) {
  if (!plainEntry(e)) return { row: e, proof: null };
  let proof = null;
  const row = {}, keys = Object.keys(e);
  for (const k of keys) if (IS_VALUE_PROOF.has(k) && !keptOnRow(k, e[k])) (proof ||= {})[k] = e[k]; else row[k] = e[k];
  if (!proof) return { row: e, proof: null };
  if (Object.keys(mergeOrder(row, proof)).some((k, i) => k !== keys[i])) proof[ORDER] = keys;
  return { row, proof };
}
const proofStudy = (k, row) => String(refOf(k, row).study ?? '');
function valueProofs(s) {
  if (s?.[PROOFS] == null) throw new Error('the proof store (cellProofs) is not read: read it with the values');
  return s[PROOFS];
}
const proofAt = (s, k, row) => { const m = valueProofs(s)[proofStudy(k, row)]?.values; return m && Object.hasOwn(m, k) ? m[k] : null; };
const joined = new WeakMap();   // row → { proof, entry }
// a cell's entry as the old layout holds it: on a converted project the row joined with its proof (frozen under strictProofs, cached)
function entryAt(s, k) {
  const row = cellRows(s)?.[k];
  if (!plainEntry(row) || !valuesApart(s)) return row;
  const proof = proofAt(s, k, row);
  if (proof == null) return row;
  const c = joined.get(row);
  if (c && c.proof === proof) return c.entry;
  const entry = joinEntry(row, proof);
  if (strictProofs()) Object.freeze(entry);
  joined.set(row, { proof, entry });
  return entry;
}
function joinedValues(s, { fresh = false } = {}) {
  if (!valuesApart(s)) return fresh ? { ...(cellRows(s) || {}) } : cellRows(s);
  const out = {};
  for (const k of Object.keys(cellRows(s) || {})) { const e = entryAt(s, k); out[k] = fresh && plainEntry(e) && Object.isFrozen(e) ? { ...e } : e; }
  return out;
}
function putStudyValueProofs(s, study, map) {
  const store = valueProofs(s), cur = store[study];
  if (sameMap(cur?.values, map)) return;
  const entry = { ...(cur || {}) };
  if (map && Object.keys(map).length) entry.values = map; else delete entry.values;
  if (Object.keys(entry).length) store[study] = entry; else delete store[study];
}
function putProof(s, k, study, proof) {
  const cur = valueProofs(s)[study]?.values;
  if (proof == null && !(cur && Object.hasOwn(cur, k))) return;
  const next = { ...(cur || {}) };
  if (proof == null) delete next[k]; else next[k] = proof;
  putStudyValueProofs(s, study, next);
}
// the writers' primitives: unconverted, the old writes; converted, stored apart (refused without the store) with a new row object
function setEntry(s, k, e) {
  if (!valuesApart(s)) { s.values[k] = e; return e; }
  valueProofs(s);
  const old = cellRows(s)?.[k], { row, proof } = splitEntry(e);
  if (plainEntry(old)) { const was = proofStudy(k, old); if (!plainEntry(row) || proofStudy(k, row) !== was) putProof(s, k, was, null); }
  // a proof-only write (a note, a quote) keeps the stored row: a new values section object would make the save compare every values
  // chunk and the next read build the flat view again (Sham at format 8: about 170 ms of a 250 ms cell save, 5 Dec 2026)
  if (!(plainEntry(old) && plainEntry(row) && JSON.stringify(old) === JSON.stringify(row))) putRow(s, k, row);
  if (plainEntry(row)) putProof(s, k, proofStudy(k, row), proof);
  return entryAt(s, k);
}
function dropEntry(s, k) {
  if (valuesApart(s) && plainEntry(cellRows(s)?.[k])) putProof(s, k, proofStudy(k, cellRows(s)[k]), null);
  dropRow(s, k);
}
const sameFields = (a, b) => plainEntry(a) && plainEntry(b) && sameMap(a, b) && Object.keys(a).every((k, i) => k === Object.keys(b)[i]);
function storeValues(s, map) {
  if (!valuesApart(s)) { s.values = map; return map; }
  const store = valueProofs(s), rows = {}, by = new Map();
  for (const k of Object.keys(map || {})) {
    const { row, proof } = splitEntry(map[k]), was = cellRows(s)?.[k];
    rows[k] = sameFields(row, was) ? was : row;
    if (!proof || !plainEntry(row)) continue;
    const st = proofStudy(k, row), held = plainEntry(was) ? proofAt(s, k, was) : null;
    let m = by.get(st); if (!m) by.set(st, (m = {}));
    m[k] = held && sameFields(proof, held) ? held : proof;
  }
  for (const st of new Set([...Object.keys(store).filter(st => store[st]?.values), ...by.keys()])) putStudyValueProofs(s, st, by.get(st) || null);
  putRows(s, rows);
  return map;
}

/** Move each value's proof fields to cellProofs (dataLayout.values; the patient rows' first, separateProofs); answers how many entries' moved. */
export function separateValueProofs(s) {
  if (valuesApart(s)) return 0;
  if (!proofsApart(s)) separateProofs(s);
  const map = s.values;
  s.dataLayout = { ...(s.dataLayout || {}), values: 1 };
  s[PROOFS] ||= {};
  if (!map) return 0;
  storeValues(s, { ...map });
  return Object.keys(map).filter(k => s.values[k] !== map[k] && plainEntry(map[k]) && splitEntry(map[k]).proof).length;
}

/** The old value format's migration as a project is read (store.mjs normalizeProject; docs/Cells_Module.md, "Proof store, values"). */
export function migrateCells(s, { migrate, needsSplit, split }) {
  const apart = valuesApart(s), joinedKeys = [];
  for (const k of Object.keys(cellRows(s) || {})) {
    let v = cellRows(s)[k];
    if (!apart) s.values[k] = v = migrate(v);
    // apart, only an older entry's source locator is brought forward: a proof with no evidence key stays as stored (proofOf reads it as
    // []), so a load then save writes the same bytes (95 glioma cells written by set_value without evidence, 5 Dec 2026)
    else if (plainEntry(v) && !Array.isArray(v.evidence) && !Array.isArray(proofAt(s, k, v)?.evidence)) { const e = entryAt(s, k), m = e?.source_locator?.page ? migrate(e) : e; if (m !== e) setEntry(s, k, m); }
    if (Array.isArray(v?.arms) && v.arms.length > 1) joinedKeys.push(k);
  }
  let values = apart && joinedKeys.length ? joinedValues(s, { fresh: true }) : cellRows(s), changed = false;
  (s.templates || []).forEach((t, i) => { if (!needsSplit(t, values, joinedKeys)) return; const r = split({ template: t, values }); s.templates[i] = r.template; values = r.values; changed = true; });
  if (changed) storeValues(s, values);
}

/**
 * Set one patient cell (and, with `proof`, its evidence) in place, as an edit of one row: the row is replaced by a copy, the array
 * keeps its other rows. Returns false when there is no such patient. Only where lint-src allows a write of accepted values.
 */
export const setPatientCell = (s, id, column, value, proof) => viaJoined(s, t => setPatientCellIn(t, id, column, value, proof));
function setPatientCellIn(s, id, column, value, proof) {
  const list = storedPatients(s), i = list ? list.findIndex(p => p.id === id) : -1;
  if (i < 0 || column === EVIDENCE) return false;
  const p = list[i], next = { ...p, [column]: value };
  if (proof !== undefined) next.evidence = { ...(p.evidence || {}), [column]: proof };
  putStoredPatients(s, list.slice(0, i).concat([next], list.slice(i + 1)));
  return true;
}

/** Replace the patient rows: an import or a restore only (a one-cell edit is setPatientCell). Returns the rows. */
export const setPatients = (s, rows) => viaJoined(s, t => { putStoredPatients(t, rows); return storedPatients(t); });

// Patient rows without their evidence (row 89 batch d; docs/Cells_Module.md, "Patient rows"): readers copy a row that holds evidence on
// each read (frozen under strictProofs); writers hand `fn`/`pred` such a row and keep the stored evidence unless the row returned sets its own.
const bare = p => { if (!p || typeof p !== 'object' || !('evidence' in p)) return p; const { evidence, ...row } = p; return row; };
const rejoin = (p, out) => (p && typeof p === 'object' && 'evidence' in p && out && typeof out === 'object' && !Object.hasOwn(out, 'evidence') ? { ...out, evidence: p.evidence } : out);
export const patientCount = s => (storedPatients(s) || []).length;
export const hasPatient = (s, id) => rowOf(s, id) !== undefined;
/** The study ids of the patient rows, each once, in the order of their first row. */
export const patientStudyIds = s => [...new Set((storedPatients(s) || []).map(p => p?.study_id))];
/** The report rows without evidence, in the stored order (of one study with `study`). Read-only: change rows with the writers below. */
export function patientReports(s, { study } = {}) {
  const f = strictProofs() ? p => { const b = bare(p); return b !== p ? Object.freeze(b) : p; } : bare;
  const rows = (storedPatients(s) || []).map(f);
  return study === undefined ? rows : rows.filter(p => String(p?.study_id ?? '') === String(study ?? ''));
}
export const patientReport = (s, id) => bare(rowOf(s, id));
/** Change rows: `fn(row)` returns the row (unchanged) or a changed copy. Returns how many changed; the array is replaced only then. */
export const updatePatients = (s, fn) => viaJoined(s, t => updatePatientsIn(t, fn));
function updatePatientsIn(s, fn) {
  let n = 0;
  const next = (storedPatients(s) || []).map(p => { const b = p && typeof p === 'object' && !('evidence' in p) ? { ...p } : bare(p), out = fn(b); if (out === b || out === p) return p; n++; return rejoin(p, out); });
  if (n) putStoredPatients(s, next);
  return n;
}
export const addPatients = (s, rows) => viaJoined(s, t => { putStoredPatients(t, [...(storedPatients(t) || []), ...rows]); return storedPatients(t); });
/** Remove the rows `pred(row)` picks. Returns how many. */
export const removePatients = (s, pred) => viaJoined(s, t => removePatientsIn(t, pred));
function removePatientsIn(s, pred) {
  const list = storedPatients(s) || [], next = list.filter(p => !pred(bare(p)));
  if (next.length !== list.length) putStoredPatients(s, next);
  return list.length - next.length;
}
/** Replace the rows `pred(row)` picks with `rows`, put last (a sheet read again); a new row keeps the evidence of the replaced row of its id. */
export const replacePatients = (s, pred, rows) => viaJoined(s, t => replacePatientsIn(t, pred, rows));
function replacePatientsIn(s, pred, rows) {
  const list = storedPatients(s) || [], keep = [], gone = new Map();
  for (const p of list) if (pred(bare(p))) { if (p?.id != null && !gone.has(p.id)) gone.set(p.id, p); } else keep.push(p);
  putStoredPatients(s, [...keep, ...rows.map(r => rejoin(gone.get(r?.id), r))]);
  return list.length - keep.length;
}

/** LEGACY: the patient rows with their evidence inside, as today's layout stores them (a converted project's joined: copies); callers must not change them. */
export const patientRowsOf = s => (proofsApart(s) ? (storedPatients(s) || []).map(p => joinRow(s, p)) : storedPatients(s) || []);

/** The patient rows as analyses and queries read them: the stored rows with each derived column computed (lib/patient-derived.mjs, work queue row 90). */
// the rows an analysis reads: a patient reported in several papers (a confirmed case, lib/patient-cases.mjs) is one row, then the
// derived columns computed on it (case rows first, then derived columns, then an analysis's where); with no case, the stored rows
export const patientRowsRead = s => rowsWithDerived(caseRowsOf(s, storedPatients(s) || []), s?.ipdColumns || [], reportedReader(s));
/** The patient rows as each report gives them (the query source patient_reports), with the derived columns. */
export const patientReportRowsRead = s => rowsWithDerived(storedPatients(s) || [], s?.ipdColumns || [], reportedReader(s));

/** Puts a derived patient column in (the same id replaced, else added last) or, with `remove`, takes one out; a stored column is never touched. Throws a reader's message. */
export function setDerivedColumn(s, column, { remove = false } = {}) {
  const cols = [...(s.ipdColumns || [])], i = cols.findIndex(c => c.id === (remove ? column : column?.id));
  if (remove) { if (i < 0 || !isDerivedColumn(cols[i])) throw new Error(`No derived column ${column}`); cols.splice(i, 1); s.ipdColumns = cols; return cols; }
  if (!column?.id || !column.name || !isDerivedColumn(column)) throw new Error('A derived column is { id, name, type, derived: { cases: [{ where, value }], else } }');
  if (!['category', 'number', 'text'].includes(column.type)) throw new Error(`Type ${column.type}: a derived column is category, number or text`);
  if (i >= 0 && !isDerivedColumn(cols[i])) throw new Error(`${column.id} is a stored column: a derived column takes an id of its own`);
  if (cols.some(x => x.id !== column.id && (x.name || x.id) === column.name)) throw new Error(`A column is already named ${column.name}`);
  if (i >= 0) cols[i] = column; else cols.push(column);
  const problem = derivedRecipeProblem(column, cols);
  if (problem) throw new Error(`${column.name}: ${problem}`);
  s.ipdColumns = cols;
  return cols;
}

// ---- proof summaries -------------------------------------------------------------------------------------------------------------

// Counts of proofs by study and table for pages that show totals: synchronous, never a reason to load (docs/Cells_Module.md).

/** The patient table's own bookkeeping, never a data cell. */
export const PATIENT_META = new Set(['id', 'study_id', 'label', 'src', 'updatedAt', 'evidence', 'extractor', 'run_id', 'case_no', 'year']);
const filledCell = v => v != null && String(v).trim() !== '';
// a piece is a quote when it is a non-empty string or holds a non-empty `quote` (older rows hold one piece or a string, not a list)
const hasQuote = ev => (Array.isArray(ev) ? ev : ev ? [ev] : []).some(e => filledCell(typeof e === 'string' ? e : e?.quote));

// study id → { cells, quoted } of the patient table: a cell is a declared column's filled value (0 counts; every key of the row but the
// bookkeeping when no column is declared); quoted, one whose evidence holds a quote. Studies in the order their first row comes.
function patientSummaries(s) {
  const declared = (s?.ipdColumns || []).map(c => c.id).filter(id => !PATIENT_META.has(id)), by = new Map();
  for (const p of storedPatients(s) || []) {
    const id = String(p.study_id ?? ''), r = by.get(id) || { cells: 0, quoted: 0 };
    for (const c of declared.length ? declared : Object.keys(p).filter(k => !PATIENT_META.has(k))) {
      if (!filledCell(p[c])) continue;
      r.cells++;
      if (hasQuote(evidenceOfRow(s, p)?.[c])) r.quoted++;
    }
    // the paper's wording kept as reported text counts as the wording cell it was (docs/Cells_Module.md, "Reported text")
    for (const e of Object.values(reportedCellsOfRow(s, p) || {})) { r.cells++; if (hasQuote(e.evidence)) r.quoted++; }
    by.set(id, r);
  }
  return by;
}

// A model's value (extractor `model:…`) is unverified until a person verifies it or a check settles it at source: settled, not challenged
// or stale, for the value as it is now (valueState's "settled" for a recorded decision; app/test/unverified-settled.test.mjs).
const fromModel = e => String(e?.extractor || '').startsWith('model:');
const unverifiedEntry = e => fromModel(e) && e.verification !== 'verified';

/** Whether the review's checks settled a cell at source for this value ({ reported_value, qualifier } as stored). */
export function settledAtSource(s, r, e) {
  const f = cellCheck(s, r);
  if (!f?.settled || f.challenge || f.coverage === 'stale') return false;
  const v = String(e?.reported_value ?? ''), q = e?.qualifier || '';
  return f.recorded === v || (!!q && f.recorded === `${v} (${q})`);
}

/** A model's value not verified nor settled at source (progress uncheckedValue by reference); no loadProofs. */
export const cellUnverified = (s, r) => { const e = entryAt(s, keyOf(ref(r))); return unverifiedEntry(e) && !settledAtSource(s, ref(r), e); };

const valueCounts = () => ({ cells: 0, model: 0, unverified: 0, settled: 0 });
// true when the cell counts as unverified
function countValue(c, s, r, e) {
  c.cells++;
  if (!fromModel(e)) return false;
  c.model++;
  if (!unverifiedEntry(e)) return false;
  if (settledAtSource(s, r, e)) { c.settled++; return false; }
  c.unverified++;
  return true;
}

/**
 * The proof counts of one study: { values: { cells, model, unverified, settled }, patients: { cells, quoted }, run (its last value-check run:
 * { by, model, at, template, problems }, or null) }.
 */
export const proofSummary = (s, study) => {
  const values = valueCounts();
  for (const r of cellsOf(s, { study })) countValue(values, s, r, entryAt(s, keyOf(r)));
  return {
    values,
    patients: { ...(patientSummaries(s).get(String(study ?? '')) || { cells: 0, quoted: 0 }) },
    run: studyChecks(s, study).run,
  };
};

/**
 * The proof counts of the project, each part worked out when first read: { values: { cells, model, unverified, settled, unverifiedStudies
 * (the studies holding an unverified value, in the stored order) }, patients: { cells, quoted }, byStudy: Map(study id → { patients }) of
 * the studies with patient rows, runs: Map(study id → its last value-check run) of the studies checked, in the stored order }.
 */
export function proofTotals(s) {
  let pat = null, runs = null, vals = null;
  const patientsPart = () => {
    if (pat) return pat;
    const byStudy = new Map(), patients = { cells: 0, quoted: 0 };
    for (const [id, r] of patientSummaries(s)) { byStudy.set(id, { patients: r }); patients.cells += r.cells; patients.quoted += r.quoted; }
    return (pat = { patients, byStudy });
  };
  return {
    get values() {
      if (vals) return vals;
      const c = valueCounts(), studies = new Set(), map = cellRows(s) || {};
      // a reference only for a model's cell a person has not verified (73,073 keys on Sham)
      for (const k in map) {
        const e = entryAt(s, k);
        if (!unverifiedEntry(e)) { c.cells++; if (fromModel(e)) c.model++; continue; }
        const r = refOf(k, e);
        if (countValue(c, s, r, e)) studies.add(r.study);
      }
      return (vals = { ...c, unverifiedStudies: [...studies] });
    },
    get patients() { return patientsPart().patients; },
    get byStudy() { return patientsPart().byStudy; },
    get runs() {
      if (!runs) { runs = new Map(); for (const id of checkedStudiesOf(s)) { const run = studyChecks(s, id).run; if (run) runs.set(id, run); } }
      return runs;
    },
  };
}

// ---- columns ---------------------------------------------------------------------------------------------------------------------

/**
 * The columns of a data table: a template's (by id) or 'patients'. As stored today (`templates[].columns`, `ipdColumns`); step 4 merges
 * them into one list with closed types, behind this function.
 */
export function columnsOf(s, table, { fallback = [] } = {}) {
  if (table === 'patients') return s?.ipdColumns || fallback;
  return (s?.templates || []).find(t => t.id === table)?.columns || fallback;
}

/** Replace the patient table's column list (an import, a merge, the column editor); a derived column alone goes through setDerivedColumn. */
export function setPatientColumns(s, cols) { s.ipdColumns = cols; return cols; }
