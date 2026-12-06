// A change file: how an agent (Claude or another) changes a project's data without a script of its own. The agent writes one JSON file
// and applies it with the `lykos` command line (cli/, Rust: `lykos apply <folder> <file>`) or, where that is not installed,
// `node tools/lykos-apply.mjs <folder> <file>`: under the project lock, with the editing card up (lib/agent-activity.mjs), a copy of the
// project in .lykos/backups first, and a record in .lykos/inbox/applied/ (`--undo` takes it back). The two tools apply the same ops with
// the same messages (cli/tests/golden.mjs). Pure of the store and the DOM: `applyChanges(state, file)` returns the next state or the errors.
//
//   { "kind": "lykos-changes", "v": 1, "by": "Claude", "what": "Hudson 2011 arm size", "changes": [ { "op": "set_value", ... }, ... ] }
//
// Every change applies or none does. Ops (CHANGE_FILE_OPS below documents each one's fields):
//   set_value, remove_value, set_prisma, set_outcome, set_network, set_protocol, set_criterion, add_amendment, add_task, update_task, link_task, order_slides, set_slide, remove_notes, remove_results, move_file, unlink_file, attach_pdf, attach_supplement, screen, appraise, merge_records, distinct_records,
//   update_record, set_arm_facets, fill_arm_facets, set_overlap, renumber_studies, report_of, not_retrieved, set_journal, set_eligibility_rules, put_value, add_note, set_if, settle_value, set_item_text,
//   log_search, update_search, set_run_records, set_scenario, assign_run, adopt_scenario, propose_outcome_rows, accept_outcome_rows, decide_scale, put_instrument, put_crosswalk, add_outcome, recode_outcome, report_analysis, set, unset
//   (ask_check, add_check_evidence, withdraw_check and answer_check, 4 Dec 2026, evidence checks: lib/evidence-checks.mjs; Node applies them)
//   (keep_post_hoc, 28 Nov 2026, an Explore answer kept in the change plan as a post hoc subgroup or sensitivity set; Node applies it)
//   (link_task and order_slides, 27 Nov 2026, a task's owner and slide and a deck's order, as Talk view sets them; Node applies them)
//   (decide_scale, put_instrument and put_crosswalk, 7 Nov 2026, Scales' decisions and the project's scales and crosswalks; Node applies them)
//   (archive_datasets, 30 Nov 2026: a dataset to the end of the lists, read as before)
//   (put_records and remove_records, 31 Oct 2026, a list of records changed record by record; not in the Rust `lykos apply`: Node applies them)
//   (set_scenario and assign_run, 1 Nov 2026, a protocol scenario and its runs, and `screen` with `scenario` into its overlay; not in the
//   Rust `lykos apply` either; adopt_scenario, 8 Nov 2026, makes one the main protocol, the owner's only: ownerOnly)
//   (save_output, 3 Nov 2026, a table or figure spec saved as the app saves an accepted proposal; the Rust `lykos apply` hands it to Node;
//   the MCP's save_output writes one when the app is not connected: tools/mcp/outputs.mjs)
//   (log_search and update_search, 31 Oct 2026, a search run and its database, version and warnings; not in the Rust `lykos apply`)
//   (add_note, set_if and settle_value, 28 Oct 2026, never write over newer work: lykos-import's risk-of-bias imports and lykos verify
//   propose-derivations write them; the Rust `lykos apply` lacks them too)
//   (the six before set, 28 Oct 2026, are not in the Rust `lykos apply` either: tools/lykos-apply.mjs applies them)
//   set_item_text {item: Package item id, label ("Table 2", "Figure S1") or title, field: title | legend | caption | notes, text}: a Package
//   item's own words, checked against its kind (notes are a table's; a figure has a title and a legend; caption is the legend, the text after
//   the label and title); before (28 Oct 2026) an agent wrote them by a raw `set` path into package.items
//   (screen, appraise and the duplicates' two, 2026-10-25, record a decision as the Screening, Appraisal and Duplicates views do, through lib/screen.mjs, lib/rob-review.mjs and lib/dedup-core.mjs;
//   the Rust `lykos apply` does not have them, so a change file with them goes through tools/lykos-apply.mjs; nor convert_item, 2026-10-26,
//   a Package figure made a table or a table a figure through lib/package.mjs convertItem)

import { prepareScreenAssessment } from './screen-recommendation.mjs';
import { presentationRecord, activePresentationId, presentationsOf, presentationName, ORIGINAL_PRESENTATION } from './submission-presentation.mjs';
import { lib_file_provenance$recordArticle as recordArticle, lib_file_provenance$recordFile as recordFile, lib_file_provenance$isExpectedKey as isExpectedKey, lib_file_provenance$confirmExpectedInArticle as confirmExpectedInArticle } from "../boot.mjs";
import { lib_screen$applyDecision as applyDecision, lib_screen$STAGES as STAGES } from "../boot.mjs";
import { lib_rob_review$setAnswer as setAnswer, lib_rob_review$secondOn as secondOn, lib_rob_review$modelOn as modelOn, lib_rob_review$STUDY as STUDY } from "../boot.mjs";
import { schema$allTools as allTools, schema$appraisalTool as appraisalTool, schema$PRISMA_FIELDS as PRISMA_FIELDS } from "../boot.mjs";
import { markDistinctIn } from './dedup-core.mjs';
import { setCase, leaveCase, decideCase, caseOfRow } from './patient-cases-edit.mjs';
import { markNotSame, unmarkNotSame } from './patient-lookalikes.mjs';
import { lib_patient_cases$casesTable as casesTable } from "../boot.mjs";
import { mergeRecords, recordMerger } from './dedup-merge.mjs';
import { convertItem, labels } from './package.mjs';
import { readRules } from './eligibility-review.mjs';
import { isIdLabel } from './id-column.mjs';
import { setJournals } from './journal-context.mjs';
import { database, DATABASES } from './databases.mjs';
import { runName } from './prisma-counts.mjs';
import { setIpdCount } from './prisma-ipd-entry.mjs';
import { TEMPLATES, reviewOf, addReview, editReview, reviewKey, setReviewKey } from './reviews.mjs';
import { findRun, readWarnings, runLabel, isPlaceholderQuery } from './search-runs.mjs';
import { lib_search_library$addMainRecords as addMainRecords, lib_search_library$separateRecords as separateRecords } from "../boot.mjs";
import { decideScenario, addScenario, editScenario, removeScenario, dropScenarioEntries, assignRun, adoptScenario } from './scenarios.mjs';
import { scenarioOf, MAIN_PROTOCOL } from './scenario-runs.mjs';
import { putLists, setListPeople, recordCheck, removeCheck, reconcile } from './person-checks.mjs';
import { askCheck, addEvidence, withdrawCheck, answerOps, applyInternal, recordAnswer, checkById, noteAsked, VERDICT_NAME } from './evidence-checks.mjs';
import { setModelReader } from './rob-people.mjs';
import { putInstruction, putRun, instructionId } from './model-instructions.mjs';
import { validateSpec, saveOutput, outputById, currentSpec, specKey } from './output-spec.mjs';
import { proposeOutcomeRows, acceptOutcomeRows, wideColumns } from './outcome-migrate.mjs';
import { recordedIs } from './value-accuracy.mjs';
import { lib_cells$studyChecks as studyChecks, lib_cells$cellCheck as cellCheck, lib_cells$setCheck as setCheck, lib_cells$valueOf as valueOf, lib_cells$cellAt as cellAt, lib_cells$sameCell as sameCell, lib_cells$addressOf as addressOf, lib_cells$isRecordOf as isRecordOf, lib_cells$forgetRecordIds as forgetRecordIds, lib_cells$carryLoaded as carryLoaded, lib_cells$writeCell as writeCell, lib_cells$updateCell as updateCell, lib_cells$deleteCell as deleteCell, lib_cells$isCellLocked as isCellLocked, lib_cells$patientReportRowsRead as patientReportRowsRead, lib_cells$columnsOf as columnsOf, lib_cells$cellsOf as cellsOf, lib_cells$loadProofsOf as loadProofsOf, lib_cells$hasValueSection as hasValueSection, lib_cells$makeValueSection as makeValueSection } from "../boot.mjs";
import { definitionOf } from './field-retype.mjs';
import { kindOf, parseValue } from './field-kinds.mjs';
import { vocabFor } from './vocabularies.mjs';
import { changeRows, checkRowExclusions } from './change-rows.mjs';
import { decideScale } from './scales.mjs';
import { scaleDecision, decisionWords } from './scale-names.mjs';
import { instrumentOf, putInstrument } from './instruments.mjs';
import { addOutcomeIn, recodeOutcomeIn } from './outcome-entry-ops.mjs';
import { lib_outcomes$pooledResults as pooledResults, lib_outcomes$outcomes as outcomes, lib_outcomes$addOutcome as addOutcome, lib_outcomes$renameOutcome as renameOutcome, lib_outcomes$setOutcomeMeasure as setOutcomeMeasure, lib_outcomes$setOutcomeDefinition as setOutcomeDefinition, lib_outcomes$setOutcomeHidden as setOutcomeHidden, lib_outcomes$fieldFor as fieldFor, lib_outcomes$PRIMARY as PRIMARY } from "../boot.mjs";
import { lib_effect_measures$MEASURES as MEASURES, lib_effect_measures$inputFields as inputFields } from "../boot.mjs";
// a network's measures and their families (lib/nma.mjs NMA_MEASURES; that module is not on the change file's graph)
const NET_FAMILY = { OR: 'binary', RR: 'binary', MD: 'continuous', SMD: 'continuous' };
import { setReported } from './outcome-report.mjs';
import { hasOutcomeRows, outcomeKeyOf } from './outcome-store.mjs';
import { putCrosswalk, normalizeCrosswalk, hasCoefficients, crosswalkState, crosswalkOf } from './instrument-crosswalks.mjs';
import { governed } from './protocol-fields.mjs';
import { putManuscriptDocs, putDocPages, pagesProblem, readManuscriptText, readManuscriptCheck, bindingProblem, ROLES as MS_ROLES, DOC_ID as MS_DOC_ID } from './manuscript-data.mjs';
import { bindSpan } from './manuscript-import.mjs';
import { lib_datasets$normalizeDatasets as normalizeDatasets, lib_datasets$archiveDatasetsIn as archiveDatasetsIn } from "../boot.mjs";
import { lib_text$baseName as baseName, lib_text$localDay as localDay } from "../boot.mjs";
import { storeRun, withRun } from './result-rows.mjs';

export const KIND = 'lykos-changes';
/** A record's fields update_record may change (its id, key and PDF are the app's: attach_pdf and merge_records change those). */
export const RECORD_FIELDS = ['title', 'authors', 'journal', 'journalAbbr', 'year', 'volume', 'issue', 'pages', 'doi', 'pmid', 'pmcid', 'url', 'abstract', 'language', 'label', 'publisher', 'affiliations', 'role'];
// fill_arm_facets reads the synthesis model (lib/synth-project.mjs, which reads the store); a caller that has it loaded hands it in, so this
// module stays pure of the store for the Rust golden tests and the views
let fillArms = null;
export const useSynthesis = fn => { fillArms = fn; };
const PICO = ['population', 'intervention', 'comparator', 'outcome', 'design', 'language'];
const LOCKED = new Set(['savedAt', 'saveToken', 'format']);
const now = () => new Date().toISOString();
const str = v => (v == null ? '' : String(v));

/**
 * The record a reference names: its id, key, DOI or label ("Hudson 2011"). Main's records; with `scenario`, also those only a protocol
 * scenario's runs found (s.scenarioPapers), main's first.
 */
/** A table by id or name; the first with numbered outcome columns when none is named. */
function tableFor(s, ref) {
  const ts = s.templates || [], r = str(ref).trim();
  const t = r ? ts.find(x => x.id === r || str(x.name).toLowerCase() === r.toLowerCase()) : ts.find(x => wideColumns(x).length) || ts[0];
  if (!t) throw new Error(r ? `no table ${r}` : 'no table');
  return t;
}
/** Stores a value record the outcome ops built (lib/outcome-entry-ops.mjs): this module is a writer of values, that one is not. */
const putValue = s => (k, v) => writeCell(s, cellAt(s, k, { create: true }), v);
/** The table an outcome op names, or the first that keeps outcome entries. */
function outcomeTableFor(s, ref) {
  if (str(ref).trim()) return tableFor(s, ref);
  const t = (s.templates || []).find(hasOutcomeRows);
  if (!t) throw new Error('no table keeps outcome entries (propose_outcome_rows, then accept_outcome_rows)');
  return t;
}
/** A patient row by its id, else by its exact label (case ignored); a label two rows share needs the id. */
function patientRow(s, ref) {
  const r = str(ref).trim(), low = r.toLowerCase(), rows = patientReportRowsRead(s);
  if (!r) throw new Error('a patient row is named by its id or label');
  const byId = rows.find(x => str(x.id) === r); if (byId) return byId;
  const hits = rows.filter(x => str(x.label).trim().toLowerCase() === low);
  if (hits.length > 1) throw new Error(`${r} names ${hits.length} patient rows (${hits.map(x => x.id).join(', ')}); give the row's id`);
  if (!hits.length) throw new Error(`no patient row ${r}`);
  return hits[0];
}
/** A patient column by its id, else by its exact name (case ignored). */
function patientColumn(s, ref) {
  const r = str(ref).trim(), low = r.toLowerCase(), cols = columnsOf(s, 'patients');
  const c = cols.find(x => str(x.id) === r) || cols.find(x => str(x.name).trim().toLowerCase() === low);
  if (!c) throw new Error(`no patient column ${r}`);
  return c;
}
export function paperRef(s, ref, { scenario = false } = {}) {
  const r = str(ref).trim(), low = r.toLowerCase(), papers = scenario ? [...(s.papers || []), ...(s.scenarioPapers || [])] : s.papers || [];
  return papers.find(p => p.id === r || p.key === r) || papers.find(p => str(p.doi).toLowerCase() === low || str(p.label).toLowerCase() === low) || null;
}

// Prefer a canonical column ID, then a short ID, then an exact human label. A label in several tables needs a table.
function valueField(s, c, paper, arm) {
  const field = str(c.field).trim(), scope = str(c.template).trim();
  const [name, embeddedEntry] = field.split('~'), entry = str(c.entry || embeddedEntry).trim();
  if (!name) throw new Error('set_value needs a column ID or label');
  if (field.split('~').length > 2 || (embeddedEntry && c.entry && embeddedEntry !== c.entry)) throw new Error('field and entry identify different outcome entries');
  const tables = s.templates || [], exactTable = tables.find(t => t.id === scope);
  const scoped = !scope ? tables : exactTable ? [exactTable] : tables.filter(t => str(t.name).toLowerCase() === scope.toLowerCase());
  if (scope && scoped.length > 1) throw new Error('ambiguous table ' + scope + ' (use its ID)');
  if (scope && !scoped.length && tables.some(t => (t.columns || []).some(col => str(col.label).trim().toLowerCase() === name.toLowerCase()))) {
    throw new Error('unknown table ' + scope + ' for field ' + name);
  }
  const tableId = scoped.length === 1 ? scoped[0].id : scope;
  const prefix = scope && !name.includes('.') ? tableId + '.' : '';
  const suffix = entry ? '~' + entry : '', literal = prefix + name + suffix;
  const inScope = !scope || !scoped.length || !name.includes('.') || name.startsWith(tableId + '.');
  const cols = scoped.flatMap(t => (t.columns || []).map(col => ({ t, col })));
  const matches = predicate => cols.filter(({ t, col }) => col.id && predicate(t, col));
  let found = matches((t, col) => col.id === name);
  if (!found.length) found = matches((t, col) => col.id === t.id + '.' + name);
  if (!found.length) found = matches((t, col) => str(col.label).trim().toLowerCase() === name.toLowerCase());
  if (found.length > 1) throw new Error('ambiguous field ' + name + ' (use one of ' + found.map(x => x.col.id).join(', ') + ')');
  if (found.length) {
    const { t, col } = found[0];
    const grouped = col.group === 'outcome' || !!outcomeKeyOf(col.id);
    if (grouped && hasOutcomeRows(t)) {
      if (!entry) throw new Error('outcome field ' + col.id + ' needs an entry ID');
      if (!(t.outcomeRows.entries?.[paper] || []).some(e => e.id === entry)) throw new Error('no outcome entry ' + entry + ' for ' + paper);
    } else if (entry && !grouped) throw new Error('field ' + col.id + ' does not take an outcome entry');
    return col.id + suffix;
  }
  // Full stored keys remain an explicit escape hatch for legacy schemas. Do not turn unmatched label text into a new column.
  if (!inScope) throw new Error('field ' + name + ' is outside table ' + tableId);
  if (cellAt(s, paper + ':' + literal + arm)) return literal;
  // a dotted name whose head is a table's name, not its ID ("Data.out_end", 22 Nov 2026: 384 values written under keys the app never
  // reads), is that table's column; a head that names no table is refused, never written as a key of its own
  const head = name.includes('.') && !scope && tables.length ? name.slice(0, name.indexOf('.')) : '';
  if (head && !tables.some(t => t.id === head)) {
    const named = tables.filter(t => str(t.name).trim().toLowerCase() === head.toLowerCase());
    if (named.length !== 1) throw new Error((named.length ? 'ambiguous table ' : 'unknown table ') + head + ' in field ' + name + ' (use the table ID)');
    return valueField(s, { ...c, field: name.slice(head.length + 1) + (embeddedEntry ? '~' + embeddedEntry : ''), template: named[0].id }, paper, arm);
  }
  // a stored key, or a field a stored value names (a retired column's), is still reached; a dotted ID that names neither is refused
  if (/^[A-Za-z0-9_-]+(?:[.~][A-Za-z0-9_-]+)*$/.test(literal)) {
    if (!cols.length) return literal;
    if (cellsOf(s, { column: prefix + name }).length) return literal;
  }
  throw new Error('unknown field ' + name + (scope ? ' in ' + scope : '') + ' (use a column ID or an exact label)');
}

/**
 * The cell a value op names, from { key } or { paper, field, arm }: a reference (lib/cells.mjs), its study a record of the library. A key's
 * address is read by cellAt (the only parser of it); a key that names its record by label or DOI ("Hudson 2011:…") is taken to the record's id.
 */
function valueRef(s, c, op = '') {
  if (c.key) {
    const k = str(c.key);
    let r; try { r = cellAt(s, k, { create: true }); } catch (e) { if (!k.includes(':')) throw new Error(`${op}no record ${k}`); throw new Error(op + e.message); }
    if (isRecordOf(s, r.study)) return r;
    // a record named by key, DOI or label, in that order, and by exactly one record (design thread, 5 Dec 2026): never written under the name
    const name = r.study.trim(), low = name.toLowerCase(), ps = s.papers || [];
    for (const is of [p => p.key === name, p => str(p.doi).toLowerCase() === low, p => str(p.label).toLowerCase() === low]) {
      const hit = ps.filter(is);
      if (hit.length > 1) throw new Error(`${op}${name} names ${hit.length} records (${hit.map(p => p.id).join(', ')}); use the record's id`);
      if (hit.length) return { ...r, study: hit[0].id };
    }
    throw new Error(`${op}no record ${r.study}`);
  }
  const p = paperRef(s, c.paper); if (!p) throw new Error(`no record ${c.paper}`);
  if (!c.field) throw new Error('set_value needs key, or paper and field');
  const arm = c.arm ? '@' + (/^arm/.test(c.arm) ? c.arm : 'arm' + c.arm) : '';
  // a column id never holds ':' or '@' (data structure step 1, lib/cells.mjs): they mark a key's study and arm
  const field = valueField(s, c, p.id, arm);
  if (/[:@]/.test(field)) throw new Error(`column ${field} holds ":" or "@"; a column id may not`);
  return cellAt(s, p.id + ':' + field + arm, { create: true });
}

// A section the store left on disk is an accessor on the open project, not enumerable (store.mjs need, plan §4.15): a copy of the project
// and a walk of it (Object.keys) pass over it without a word. The read tells the store, which takes a running update back even when the
// caller catches this throw; a project read from a file has no accessor.
function whole(s, what) {
  const k = Object.getOwnPropertyNames(s).find(n => Object.getOwnPropertyDescriptor(s, n).get);
  if (!k) return;
  void s[k];
  throw Object.assign(new Error(`${k} is not loaded: await need('${k}') before ${what}`), { notLoaded: k });
}
// Queue row 9 (15 Nov 2026): a dataset a change file writes is kept as the app reads it (lib/datasets.mjs normalizeDatasets), its cells
// text. A build script's numbers were stored as numbers, so every open set aside each row that held one (Sham: 141 rows in five datasets).
const plainCells = r => !!r && typeof r === 'object' && !Array.isArray(r);
/** A dataset as stored: a number or true/false cell as its text (which reads back to the same value), an empty one as ''. A cell no column names, or a list or object in a cell, is refused. */
export function datasetAsRead(d, where = 'the dataset') {
  if (!plainCells(d) || !Array.isArray(d.columns) || !Array.isArray(d.rows)) throw new Error(`${where} needs a columns list and a rows list`);
  const ids = new Set(d.columns.filter(c => c && c.id).map(c => String(c.id)));
  const rows = d.rows.map((r, i) => {
    if (!plainCells(r)) throw new Error(`${where}: row ${i + 1} is not an object of cells`);
    return Object.fromEntries(Object.entries(r).map(([k, v]) => {
      if (!ids.has(k)) throw new Error(`${where}: row ${i + 1} has a cell ${k} that no column names`);
      if (v == null) return [k, ''];
      if (typeof v === 'number' || typeof v === 'boolean') return [k, String(v)];
      if (typeof v !== 'string') throw new Error(`${where}: row ${i + 1}, cell ${k} holds a list or an object`);
      return [k, v];
    }));
  });
  return normalizeDatasets([{ ...d, rows }])[0];
}
/** After a set, set_if or unset inside `datasets`: the dataset it reached (every one, for the whole list) as stored. */
function datasetsAsRead(s, path, removed = false) {
  if (!Array.isArray(path) || path[0] !== 'datasets' || !Array.isArray(s.datasets) || (removed && path.length < 3)) return;
  const i = Number(path[1]), which = path.length > 1 && Number.isInteger(i) ? [i] : [...s.datasets.keys()];
  for (const k of which) if (s.datasets[k] !== undefined) s.datasets[k] = datasetAsRead(s.datasets[k], `datasets[${k}]`);
}

/** A deck of state.presentation by id or title (submission-presentation.mjs); the open one when none is named. Its blocks are the slides. */
function deckRef(s, ref) {
  const decks = presentationsOf(s);
  let id;
  if (ref == null || ref === '') id = activePresentationId(s);
  else {
    const named = decks.filter(d => d.title === presentationName(ref));
    if (!decks.some(d => d.id === str(ref)) && named.length > 1) throw new Error(`more than one deck is called ${ref}: name it by id (${named.map(d => d.id).join(', ')})`);
    id = decks.find(d => d.id === str(ref))?.id || named[0]?.id;
  }
  const deck = id && presentationRecord(s, id);
  if (!deck) throw new Error(`no deck ${ref ?? ORIGINAL_PRESENTATION}${decks.length ? ` (decks: ${decks.map(d => `${d.id} "${d.title}"`).join(', ')})` : ''}`);
  if (!Array.isArray(deck.blocks) || !deck.blocks.length) throw new Error(`deck ${id} has no slides`);
  return { id, deck };
}
/** A slide's index by its block id, its number (1 = the first) or its title (its own, else the linked item's or the file's name). */
function slideIndex(deck, ref) {
  const blocks = deck.blocks, r = str(ref).trim();
  let i = blocks.findIndex(b => b?.id === r);
  if (i < 0 && /^\d+$/.test(r)) { i = Number(r) - 1; if (i < 0 || i >= blocks.length) throw new Error(`no slide ${r}: the deck has ${blocks.length}`); }
  if (i < 0) {
    const named = blocks.map((b, k) => [k, str(b?.title).trim() || str(b?.sourceTitle).trim() || str(b?.fileName).replace(/\.html?$/i, '')]).filter(([, t]) => t && t === r);
    if (named.length > 1) throw new Error(`more than one slide is called ${r}: name it by number (${named.map(([k]) => k + 1).join(', ')})`);
    i = named[0]?.[0] ?? -1;
  }
  if (i < 0) throw new Error(`no slide ${r}`);
  return i;
}

/** The study a typed address names (cellAt), or null when it names no cell. */
const VALUE_OPS = new Set(['set_value', 'put_value', 'remove_value', 'settle_value']);
const studyAt = (s, a) => { try { return cellAt(s, a, { create: true }).study; } catch { return null; } };

export const CHANGE_FILE_OPS = {
  set_value: { doc: '{key: "paper:field[@armN]" | paper + field (column ID or exact label, optional template, entry, arm), value, availability?: present|not_found|not_applicable (default from value: NR is not_found), note?, source?, evidence?: [{kind, ...}]}', does: (s, c) => {
    const r = valueRef(s, c), k = addressOf(r), was = valueOf(s, r), text = str(c.value), field = r.column;
    const column = definitionOf(s, field)?.field, kind = kindOf(column);
    const vocab = kind === 'category' || kind === 'multi' ? vocabFor(s, column) : null;
    const typed = vocab && text.trim() ? parseValue(text, column, vocab) : null;
    if (typed && !typed.ok) throw new Error(`${field}: enter a code or label from ${vocab.label || vocab.id}`);
    // availability: not_applicable is a decided cell that does not apply to the study (a washout for a parallel-group trial); Extraction's
    // Progress counts it as decided. Given only on purpose: a value's text never makes it (\"NA (not a crossover)\" stays that value).
    if (c.availability != null && !['present', 'not_found', 'not_applicable'].includes(c.availability)) throw new Error(`${field}: availability is present, not_found or not_applicable`);
    const availability = c.availability || (typed?.nr || /^(nr|not reported)$/i.test(text) ? 'not_found' : 'present');
    const at = now();
    // the study, column, outcome and arm are written as the entry's fields from the reference (writeCell), on a new cell and an old one alike
    updateCell(s, r, { reported_value: text, normalized_value: typed ? typed.value : text, availability, verification: 'accepted', at, verified_at: at,
      ...(c.note ? { note: str(c.note) } : {}), ...(c.source ? { source: str(c.source) } : {}), ...(c.evidence ? { evidence: c.evidence } : {}) },
      { paper_id: r.study, study_id: r.study, field_id: field, origin: 'imported', extractor: 'agent' });
    return `${k}: ${was ? `${str(was.reported)} → ` : ''}${text}`;
  } },
  remove_value: { doc: '{key: "paper:field[@armN]" | paper + field (column ID or exact label, optional template, entry, arm)}: removes the value (a value for the study whose arms now have their own, or one entered in error)', does: (s, c) => {
    const r = valueRef(s, c), k = addressOf(r), was = valueOf(s, r);
    if (!was) throw new Error(`no value ${k}`);
    deleteCell(s, r);
    return `${k} removed (was ${str(was.reported)})`;
  } },
  set_prisma: { doc: '{field: PRISMA field id (records_screened, new_reports …), value?, note?: why a count was entered by hand}', does: (s, c) => {
    if (!c.field) throw new Error('set_prisma needs field');
    s.prisma ||= {};
    if ('value' in c) s.prisma[c.field] = str(c.value);
    if ('note' in c) { s.prismaNotes ||= {}; if (str(c.note).trim()) s.prismaNotes[c.field] = str(c.note); else delete s.prismaNotes[c.field]; }
    return `PRISMA ${c.field}${'value' in c ? ` = ${str(c.value)}` : ''}${c.note ? ' (explained)' : ''}`;
  } },
  set_prisma_ipd: { doc: '{review?: review id (main when left out), field: a PRISMA-IPD count (identified_db, identified_other, after_duplicates, screened, excluded, sought, not_sought, provided_studies, provided_participants, no_data_participants, notprovided_studies, notprovided_participants, aggregate_studies, aggregate_participants, analysed_studies, analysed_participants, excluded_participants, agg_analysed_studies, agg_analysed_participants) or other_sources, value?: whole number ("" clears), sources?: for other_sources, [{name, kind: citation | website | organisation | other, n, record?: library record id}] ([] clears), source?: where the count was read {file: path in the project folder, locator: "Supplementary Figure S1", kind: figure | table | text, quote?, sha256?} (null clears), note?: why it differs from the project\'s own count}: a PRISMA-IPD flow count reported in a document, typed, with where it was read', does: (s, c) => setIpdCount(s, c) },
  set_review: { doc: '{review?: review id (main when left out; "new" adds one), name?, template?: prisma-2020 | prisma-ipd, records?: library | hand (a further review only), searches?: [runs: index, time (at), name or file] the review claims (its flow and search table count them, no other review\'s do; [] for the main review gives them back), counts?: {PRISMA 2020 field: whole number or ""} a further review\'s counts entered by hand, notes?: {field: why}}: a review\'s name, flow template (PRISMA 2020 or PRISMA-IPD), records, searches and hand counts; answers its id', does: (s, c) => {
    const template = c.template == null ? undefined : String(c.template).trim();
    if (template !== undefined && !TEMPLATES.some(([k]) => k === template)) throw new Error(`template is one of ${TEMPLATES.map(([k]) => k).join(', ')}`);
    if (c.records != null && !['library', 'hand'].includes(c.records)) throw new Error('records is library or hand');
    if (c.review === 'new') {
      const id = addReview(s, { name: str(c.name ?? '').trim(), template: template || 'prisma-2020', records: c.records || 'hand' });
      return `review ${id} added (${reviewOf(s, id).name}, ${reviewOf(s, id).template})`;
    }
    const r = reviewOf(s, c.review || undefined);
    if (c.review && r.id !== c.review) throw new Error(`no review ${c.review}`);
    if (r.main && c.records != null) throw new Error('the main review\'s records are the library');
    if (r.main && (c.counts != null || c.notes != null)) throw new Error('the main review\'s counts are set_prisma\'s (or set_prisma_ipd\'s)');
    const patch = { ...(c.name != null ? { name: str(c.name).trim() } : {}), ...(template ? { template } : {}), ...(c.records != null ? { records: c.records } : {}) };
    const said = Object.entries(patch).map(([k, v]) => `${k} ${v}`);
    if (Object.keys(patch).length) editReview(s, r.id, patch);
    if (c.searches != null) {
      if (!Array.isArray(c.searches)) throw new Error('searches is a list of runs');
      const idx = c.searches.map(ref => findRun(s, ref).index);
      // a claimed run is the review's protocol search; given back to the main review it is counted there again
      s.searches = (s.searches || []).map((x, i) => idx.includes(i) ? (r.main ? (({ review: _, ...rest }) => rest)(x) : { ...x, review: r.id }) : x);
      said.push(`${idx.length} ${idx.length === 1 ? 'search' : 'searches'} ${r.main ? 'given back to the main review' : 'claimed'}`);
    }
    if (c.counts != null) {
      if (typeof c.counts !== 'object' || Array.isArray(c.counts)) throw new Error('counts is {PRISMA 2020 field: whole number}');
      const cur = { ...reviewKey(s, r.id, 'prisma') };
      for (const [k, v] of Object.entries(c.counts)) {
        if (!PRISMA_FIELDS.some(f => f.id === k)) throw new Error(`no PRISMA 2020 field ${k}`);
        if (v === '' || v == null) delete cur[k];
        else if (/^\d+$/.test(str(v).replace(/[,\s]/g, ''))) cur[k] = str(v).replace(/[,\s]/g, '');
        else if (/_results$|_excluded$|^dbr_excluded$|^other_excluded$/.test(k) && /,\s*\d/.test(str(v))) cur[k] = str(v);   // "name, n; name, n"
        else throw new Error(`${k} is a whole number, not ${JSON.stringify(v)}`);
      }
      setReviewKey(s, r.id, 'prisma', cur);
      said.push(`${Object.keys(c.counts).length} ${Object.keys(c.counts).length === 1 ? 'count' : 'counts'}`);
    }
    if (c.notes != null) {
      const cur = { ...reviewKey(s, r.id, 'prismaNotes') };
      for (const [k, v] of Object.entries(c.notes)) { if (str(v).trim()) cur[k] = str(v).trim(); else delete cur[k]; }
      setReviewKey(s, r.id, 'prismaNotes', cur);
      said.push('explained');
    }
    if (!said.length) throw new Error('set_review needs name, template, records, searches, counts or notes');
    return `review ${r.id}: ${said.join(', ')}`;
  } },
  set_outcome: { doc: '{outcome?: id or name ("primary" is the first; left out: a new outcome), name?, measure?: RR | OR | RD | MD | SMD | HR | PR | IRR, definition?, hidden?: true | false}: a review outcome as Analysis › Outcomes defines it; its inputs are then set_value fields named as `lykos-analyze kinds` lists them (the primary: events_t, n_t …; another: events_t__o2 …), and `lykos-analyze pool` runs it', does: (s, c) => {
    const all = outcomes(s), ref = str(c.outcome ?? '').trim();
    if (c.measure != null && !MEASURES.some(m => m.id === c.measure)) throw new Error(`no measure ${c.measure}: ${MEASURES.map(m => m.id).join(', ')}`);
    let o = ref ? all.find(x => x.id === ref) || all.find(x => x.name.toLowerCase() === ref.toLowerCase()) : null;
    if (ref && !o) throw new Error(`no outcome ${ref}: ${all.map(x => `${x.id} (${x.name})`).join(', ')}`);
    const made = !o;
    const id = o ? o.id : addOutcome(s, str(c.name).trim() || 'Outcome', c.measure || 'RR');
    if (!made && c.name != null && str(c.name).trim()) { if (id === PRIMARY) { s.outcomes = (s.outcomes || []).some(x => x.id === PRIMARY) ? s.outcomes.map(x => (x.id === PRIMARY ? { ...x, name: str(c.name).trim(), named: true } : x)) : [{ id: PRIMARY, name: str(c.name).trim(), named: true }, ...(s.outcomes || [])]; } else renameOutcome(s, id, c.name); }
    if (c.measure != null && (!made || id === PRIMARY)) setOutcomeMeasure(s, id, c.measure);
    if (c.definition != null) setOutcomeDefinition(s, id, str(c.definition));
    if (c.hidden != null) setOutcomeHidden(s, id, !!c.hidden);
    const now = outcomes(s).find(x => x.id === id);
    return `Outcome ${id} (${now.name}, ${now.measure})${made ? ' added' : ''}; inputs ${inputFields(now.measure).map(f => fieldFor(f, id)).join(', ')}`;
  } },
  set_network: { doc: '{measure?: OR | RR | MD | SMD, treatments?: [names], reference?: a treatment, arms?: {record: [{treatment, events, n} | {treatment, mean, sd, n}] | null}}: a network meta-analysis\'s treatments and arm-level data, as Network does; `lykos-analyze pool nma` runs it', does: (s, c) => {
    s.nma ||= { measure: 'OR', treatments: [], arms: {}, reference: '', smallBetter: true };
    s.nma.treatments ||= []; s.nma.arms ||= {};
    if (c.measure != null) { if (!NET_FAMILY[c.measure]) throw new Error(`no network measure ${c.measure}: ${Object.keys(NET_FAMILY).join(', ')}`); s.nma.measure = c.measure; }
    if (c.treatments != null) { if (!Array.isArray(c.treatments)) throw new Error('treatments is a list'); s.nma.treatments = [...new Set(c.treatments.map(t => str(t).trim()).filter(Boolean))]; }
    const family = NET_FAMILY[s.nma.measure] || 'binary', fields = family === 'binary' ? ['events', 'n'] : ['mean', 'sd', 'n'];
    let n = 0;
    const known = new Set((s.papers || []).map(p => p.id));
    for (const [paper, arms] of Object.entries(c.arms || {})) {
      if (!known.has(paper)) throw new Error(`no record ${paper}`);
      if (arms == null) { delete s.nma.arms[paper]; n++; continue; }
      if (!Array.isArray(arms)) throw new Error(`${paper}: arms is a list`);
      s.nma.arms[paper] = arms.map((a, i) => {
        const t = str(a?.treatment).trim();
        if (!s.nma.treatments.includes(t)) throw new Error(`${paper} arm ${i + 1}: ${t || 'no treatment'} is not one of the treatments (${s.nma.treatments.join(', ')})`);
        return { treatment: t, ...Object.fromEntries(fields.map(f => [f, a[f] == null || a[f] === '' ? '' : Number(a[f])])) };
      });
      n++;
    }
    if (c.reference != null) { if (c.reference && !s.nma.treatments.includes(str(c.reference))) throw new Error(`reference ${c.reference} is not one of the treatments`); s.nma.reference = str(c.reference); }
    return `Network ${s.nma.measure}: ${s.nma.treatments.length} treatments${n ? `, arms of ${n} record${n === 1 ? '' : 's'}` : ''}`;
  } },
  set_protocol: { doc: `{field: title | ${PICO.join(' | ')}, value}`, does: (s, c) => {
    s.protocol ||= { pico: {}, criteria: [], amendments: [] };
    if (c.field === 'title') s.protocol.title = str(c.value);
    else if (PICO.includes(c.field)) { s.protocol.pico ||= {}; s.protocol.pico[c.field] = str(c.value); }
    else throw new Error(`no protocol field ${c.field}`);
    return `Protocol ${c.field}`;
  } },
  set_criterion: { doc: '{id: C1 | E19 …, kind?: include | exclude | group, text?, question?, yes?, no?, stage?, element?: population | intervention | comparator | design | report | other}; adds it when new', does: (s, c) => {
    if (!c.id) throw new Error('set_criterion needs id');
    s.protocol ||= { pico: {}, criteria: [], amendments: [] }; s.protocol.criteria ||= [];
    const fields = Object.fromEntries(['kind', 'text', 'question', 'yes', 'no', 'stage', 'element'].filter(f => f in c).map(f => [f, str(c[f])]));
    const i = s.protocol.criteria.findIndex(x => x.id === c.id);
    if (i < 0) { if (!fields.text || !fields.kind) throw new Error(`a new criterion ${c.id} needs kind and text`); s.protocol.criteria.push({ id: str(c.id), ...fields }); }
    else s.protocol.criteria[i] = { ...s.protocol.criteria[i], ...fields };
    return `Criterion ${c.id}${i < 0 ? ' added' : ''}`;
  } },
  add_amendment: { doc: '{note, source?}', does: (s, c) => {
    if (!str(c.note).trim()) throw new Error('add_amendment needs note');
    s.protocol ||= { pico: {}, criteria: [], amendments: [] }; s.protocol.amendments ||= [];
    s.protocol.amendments.push({ at: now(), note: str(c.note), ...(c.source ? { source: str(c.source) } : {}) });
    return 'Protocol amendment';
  } },
  add_task: { doc: '{text, notes?, due?: YYYY-MM-DD, priority?: none | low | high}', does: (s, c) => {
    if (!str(c.text).trim()) throw new Error('add_task needs text');
    s.todos ||= [];
    const id = `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    s.todos.push({ id, text: str(c.text), done: false, due: str(c.due), at: now(), ...(c.notes ? { notes: str(c.notes) } : {}), ...(c.priority ? { priority: str(c.priority) } : {}) });
    return `Task: ${str(c.text).slice(0, 60)}`;
  } },
  update_task: { doc: '{id, text?, notes?, done?: true | false, due?, owner?}', does: (s, c) => {
    const t = (s.todos || []).find(x => x.id === c.id); if (!t) throw new Error(`no task ${c.id}`);
    for (const f of ['text', 'notes', 'due', 'owner']) if (f in c) t[f] = str(c[f]);
    if ('done' in c) t.done = !!c.done;
    return `Task ${c.id}`;
  } },
  // a task's owner and its slide, as Talk view's Link task does (views/presentation-notes.mjs), and a deck's slide order, as Move up and Move
  // down do: before (27 Nov 2026) only the app could set them, and three screen takeovers were spent on it (Sham retrospective item 11)
  link_task: { doc: '{id, owner?, presentation?: deck id or title (else the open deck), slide?: slide id, number (1 = first) or title, pin?: pin id, unlink?: true}: a task\'s owner and the slide it is on', does: (s, c) => {
    const t = (s.todos || []).find(x => x.id === c.id); if (!t) throw new Error(`no task ${c.id}`);
    if ('owner' in c) { const o = str(c.owner).trim(); if (o) t.owner = o; else delete t.owner; }
    if (c.unlink) { delete t.slideId; delete t.pinId; delete t.presentationId; return `Task ${c.id} off its slide`; }
    if (c.slide == null) { if (c.pin != null || c.presentation != null) throw new Error('link_task needs slide with presentation or pin'); if (!('owner' in c)) throw new Error('link_task needs owner, slide or unlink'); return `Task ${c.id}: ${t.owner || 'no owner'}`; }
    const { id: deckId, deck } = deckRef(s, c.presentation), i = slideIndex(deck, c.slide), block = deck.blocks[i];
    if (c.pin != null && !(block.pins || []).some(p => p?.id === c.pin)) throw new Error(`slide ${i + 1} has no pin ${c.pin}`);
    Object.assign(t, { presentationId: deckId, slideId: block.id });
    if (c.pin != null) t.pinId = str(c.pin); else delete t.pinId;
    return `Task ${c.id} on slide ${i + 1}${t.owner ? ` (${t.owner})` : ''}`;
  } },
  order_slides: { doc: '{presentation?, order?: [slide ids, numbers or titles]: those first, in that order, the rest after as they were | slide, to: position (1 = first)}: a deck\'s slide order', does: (s, c) => {
    const { deck } = deckRef(s, c.presentation), blocks = deck.blocks;
    if (Array.isArray(c.order)) {
      if (!c.order.length) throw new Error('order_slides order is empty');
      const picked = c.order.map(r => slideIndex(deck, r));
      if (new Set(picked).size !== picked.length) throw new Error('order_slides order names a slide twice');
      const first = picked.map(i => blocks[i]), set = new Set(first);
      deck.blocks = [...first, ...blocks.filter(b => !set.has(b))];
      return `Slide order: ${picked.length} placed first`;
    }
    if (c.slide == null || !Number.isInteger(Number(c.to))) throw new Error('order_slides needs order, or slide and to');
    const from = slideIndex(deck, c.slide), to = Number(c.to) - 1;
    if (to < 0 || to >= blocks.length) throw new Error(`to is a position from 1 to ${blocks.length}`);
    const [b] = blocks.splice(from, 1); blocks.splice(to, 0, b);
    return `Slide ${from + 1} moved to ${to + 1}`;
  } },
  // a slide drawn by the app from a source (the owner, 28 Nov 2026: every table and figure of a deck is made by the app with its own live
  // components, never a pasted picture or a typed table): an output, an Explore question (views/presentation-explore.mjs exploreKey), a
  // dataset, a Package item, an app drawing or a setting. Its caption is one plain line under the drawing; the method goes in its notes.
  set_slide: { doc: '{presentation?, slide?: slide id, number or title (replaced; else a new slide), after?: slide (a new one goes after it; else at the end), remove?: true, block: {id?, kind: text | table | figure, title, text? (a text slide), sourceKey? (output:<id>, explore:<question>, dataset:<id>, package:<item>, app:<key>, settings:<key>), caption?, speakerNotes?}}: a deck\'s slide, its table or figure drawn by the app from its source', does: (s, c) => {
    const { deck } = deckRef(s, c.presentation);
    if (c.remove) { if (c.slide == null) throw new Error('set_slide remove needs slide'); const i = slideIndex(deck, c.slide), [b] = deck.blocks.splice(i, 1); return `Slide ${i + 1} removed: ${b?.title || b?.id}`; }
    const b = c.block;
    if (!b || typeof b !== 'object') throw new Error('set_slide needs block');
    if (!['text', 'table', 'figure'].includes(b.kind)) throw new Error('set_slide block kind is text, table or figure');
    for (const k of ['image', 'rows', 'columns', 'outputNotes', 'svg']) if (k in b) throw new Error(`set_slide: a slide's ${k} is not written: its table or figure is drawn by the app from its sourceKey`);
    if (b.kind === 'text' ? typeof b.text !== 'string' || !b.text.trim() : !/^(output|explore|dataset|package|app|settings):\S/.test(String(b.sourceKey || ''))) throw new Error(b.kind === 'text' ? 'set_slide: a text slide needs text' : 'set_slide: a table or figure slide needs a sourceKey (output:, explore:, dataset:, package:, app: or settings:)');
    if (b.kind !== 'text' && String(b.sourceKey).startsWith('explore:')) {
      let q = null; try { q = JSON.parse(decodeURIComponent(String(b.sourceKey).slice(8))); } catch { q = null; }
      if (!q || typeof q !== 'object') throw new Error('set_slide: the explore: question is not JSON');
    }
    if (b.caption != null && (typeof b.caption !== 'string' || /\n/.test(b.caption) || b.caption.length > 200)) throw new Error('set_slide: a caption is one plain line of at most 200 characters');
    const fields = Object.fromEntries(['kind', 'title', 'text', 'sourceKey', 'sourceTitle', 'caption', 'speakerNotes'].filter(k => b[k] != null && b[k] !== '').map(k => [k, b[k]]));
    if (c.slide != null) {
      const i = slideIndex(deck, c.slide), old = deck.blocks[i];
      const next = { id: old.id, ...fields };
      if (!('speakerNotes' in fields) && old.speakerNotes) next.speakerNotes = old.speakerNotes;
      // pins mark places on the old drawing: kept only while it is the same source
      if (old.pins && old.sourceKey === next.sourceKey) next.pins = old.pins;
      deck.blocks[i] = next;
      return `Slide ${i + 1}: ${next.title || next.id}`;
    }
    const id = String(b.id || `slide-${deck.blocks.length + 1}-${Date.now().toString(36)}`);
    if (deck.blocks.some(x => x?.id === id)) throw new Error(`set_slide: the deck has a slide ${id}`);
    const at = c.after != null ? slideIndex(deck, c.after) + 1 : deck.blocks.length;
    deck.blocks.splice(at, 0, { id, ...fields });
    return `Slide ${at + 1} added: ${fields.title || id}`;
  } },
  remove_notes: { doc: '{ids?: [note ids], extractor?: "model:" (prefix of who wrote them), contains?: text, papers?: [records]}: notes that match every filter given', does: (s, c) => {
    if (!c.ids && !c.extractor && !c.contains && !c.papers) throw new Error('remove_notes needs at least one filter');
    const ids = c.ids && new Set(c.ids), papers = c.papers && new Set(c.papers.map(r => paperRef(s, r)?.id || r));
    const hit = n => (!ids || ids.has(n.id)) && (!c.extractor || String(n.extractor || '').startsWith(c.extractor)) && (!c.contains || String(n.text || '').includes(c.contains)) && (!papers || papers.has(n.paper));
    const before = (s.notes || []).length; s.notes = (s.notes || []).filter(n => !hit(n));
    return `${before - s.notes.length} notes removed`;
  } },
  remove_results: { doc: '{ids?: [result ids], origin?: "chat"}: saved results off the Outputs list (the chats keep their answers)', does: (s, c) => {
    const ids = new Set(c.ids || []), before = (s.results || []).length;
    if (!ids.size && !c.origin) throw new Error('remove_results needs ids or origin');
    s.results = (s.results || []).filter(r => !(ids.has(r.id) || (c.origin && r.origin === c.origin)));
    return `${before - s.results.length} saved results removed`;
  } },
  convert_item: { doc: '{item: Package item id, part?: part id or name to move it to, variants?: [variant ids or names of that part], lines?: true | false (a SWiM sheet\'s sign test and ranges)}: a figure made a table or a table a figure; it keeps its id, so references follow it', does: (s, c) => {
    if (!s.package?.items?.[str(c.item)]) throw new Error(`no Package item ${str(c.item)}`);
    const part = c.part == null ? null : (s.package.parts || []).find(p => p.id === str(c.part) || p.name === str(c.part))?.id || str(c.part);
    const r = convertItem(s.package, str(c.item), { part, variants: c.variants || [], ...(typeof c.lines === 'boolean' ? { lines: c.lines } : {}), at: now() });
    return `${r.item.title || r.item.id}: ${r.from} made a ${r.to}, now ${labels(s.package).get(r.item.id) || 'unnumbered'} of ${r.part.name}`;
  } },
  move_file: { doc: '{from, to}: every reference to a file by its path (a value\'s evidence, a table\'s source, a Package part\'s file) names its new path; past builds and earlier sources keep the path they had', does: (s, c) => {
    const from = str(c.from), to = str(c.to);
    if (!from || !to) throw new Error('move_file needs from and to');
    if (from === to) throw new Error('from and to are the same path');
    whole(s, 'move_file');
    let n = 0;
    const fix = v => { if (v === from) { n++; return to; } if (v.endsWith(`:${from}`)) { n++; return v.slice(0, v.length - from.length) + to; } return v; };
    const visit = o => {
      if (Array.isArray(o)) { for (let i = 0; i < o.length; i++) { const x = o[i]; if (typeof x === 'string') o[i] = fix(x); else if (x && typeof x === 'object') visit(x); } return; }
      for (const k of Object.keys(o)) { if (k === 'builds' || k === 'was') continue; const x = o[k]; if (typeof x === 'string') o[k] = fix(x); else if (x && typeof x === 'object') visit(x); }
    };
    visit(s);
    if (!n) throw new Error(`nothing names ${from}`);
    return `${n} reference${n === 1 ? '' : 's'} to ${from} now name${n === 1 ? 's' : ''} ${to}`;
  } },
  unlink_file: { doc: '{path}: the project stops naming a file it no longer keeps (a render or export the folder does not keep, plan §4.15a; lykos files tidy): every field that names the path, whole or after "kind:", is removed, and so is an array entry that names it; past builds and earlier sources keep it', does: (s, c) => {
    const target = str(c.path);
    if (!target || target.startsWith('/') || target.split('/').includes('..')) throw new Error('unlink_file needs path: a path inside the folder');
    whole(s, 'unlink_file');
    let n = 0;
    const names = v => typeof v === 'string' && (v === target || v.endsWith(`:${target}`));
    const visit = o => {
      if (Array.isArray(o)) { for (let i = o.length - 1; i >= 0; i--) { const x = o[i]; if (names(x)) { o.splice(i, 1); n++; } else if (x && typeof x === 'object') visit(x); } return; }
      for (const k of Object.keys(o)) { if (k === 'builds' || k === 'was') continue; const x = o[k]; if (names(x)) { delete o[k]; n++; } else if (x && typeof x === 'object') visit(x); }
    };
    visit(s);
    if (!n) throw new Error(`nothing names ${target}`);
    return `${n} reference${n === 1 ? '' : 's'} to ${target} removed`;
  } },
  attach_pdf: { doc: '{paper, file: the PDF\'s path in the folder, hash: its SHA-256, size?, folderNo?, retrieval?: {provider, url, doi}, by?: who obtained it, fileModified?: the file\'s modification time (ISO)}: the record\'s PDF is that file (lykos-papers downloads it first; the file must already be in the folder)', does: (s, c) => {
    const p = paperRef(s, c.paper); if (!p) throw new Error(`no record ${c.paper}`);
    const file = str(c.file), hash = str(c.hash);
    if (!/\.pdf$/i.test(file) || file.startsWith('/') || file.split('/').includes('..')) throw new Error('attach_pdf needs file: a .pdf path inside the folder');
    if (!/^[0-9a-f]{64}$/.test(hash)) throw new Error('attach_pdf needs hash: the SHA-256 of the file, in hex');
    const was = p.pdfRel;
    Object.assign(p, { pdf: true, pdfName: baseName(file), pdfRel: file, pdfMode: 'folder', pdfHash: hash, ...(c.size ? { pdfSize: Number(c.size) } : {}), ...(c.folderNo ? { folderNo: str(c.folderNo) } : {}) });
    p.pdfRetrieval = { ...(c.retrieval || {}), status: 'attached', hash, at: now() };
    // the article's provenance entry (lib/file-provenance.mjs): the retrieval's provider, URL and DOI when given, the attach's time, who
    recordArticle(p, { ...(str(c.by) ? { by: str(c.by) } : {}), ...(str(c.fileModified) ? { fileModified: str(c.fileModified) } : {}) });
    return `${p.label || p.id}: PDF ${was && was !== file ? `${was} → ` : ''}${file}`;
  } },
  confirm_expected_in_article: { doc: '{paper, hash: current article SHA-256, items: [{key: table:2, page: one-based PDF page}]}: confirms each cited supplementary item at the page where it appears in the attached original article; use page null to withdraw a confirmation', does: (s, c) => {
    const p = paperRef(s, c.paper); if (!p) throw new Error(`confirm_expected_in_article: no record ${str(c.paper)}`);
    confirmExpectedInArticle(p, c.hash, c.items);
    return `${p.label || p.id}: updated ${c.items.length} embedded supplement reference(s)`;
  } },
  attach_supplement: { doc: '{paper, file: the supplement\'s path in the folder, hash: its SHA-256, expectedKeys?: exact pointers verified in these bytes (e.g. ["table:2"] overwrites this attachment\'s previous mapping), size?, by?: who obtained it, fileModified?, from?: {kind, provider, url, doi}}: the record holds that file as a supplement (its files, role supplement); `lykos-fulltext make` keeps its text and the proof kernel reads it as one of the trial\'s sources, only while that text is of these bytes (work queue row 15)', does: (s, c) => {
    const p = paperRef(s, c.paper); if (!p) throw new Error(`attach_supplement: no record ${str(c.paper)}`);
    const file = str(c.file), hash = str(c.hash);
    if (!file || file.startsWith('/') || file.split('/').includes('..')) throw new Error('attach_supplement needs file: a path inside the folder');
    if (!/^[0-9a-f]{64}$/.test(hash)) throw new Error('attach_supplement needs hash: the SHA-256 of the file, in hex');
    // the record's own article is not its supplement: its plain "Table 2" would hold the supplement's eTable 2
    if (file === p.pdfRel || hash === p.pdfHash || (p.files || []).some(f => f?.role === 'article' && (f.path === file || f.hash === hash))) throw new Error(`attach_supplement: ${file} is the record's article`);
    if (c.expectedKeys != null && (!Array.isArray(c.expectedKeys) || !c.expectedKeys.every(isExpectedKey))) throw new Error('attach_supplement: expectedKeys must be an array of article pointer keys, for example table:2');
    const changed = recordFile(p, { role: 'supplement', path: file, hash, expectedKeys: c.expectedKeys, ...(c.size != null ? { size: Number(c.size) } : {}), ...(str(c.by) ? { by: str(c.by) } : {}), ...(str(c.fileModified) ? { fileModified: str(c.fileModified) } : {}), ...(c.from && typeof c.from === 'object' ? { from: c.from } : {}) });
    return `${p.label || p.id}: supplement ${file}${changed ? '' : ' (held already)'}`;
  } },
  screen_assessment: { doc: '{paper, stage?: ta|ft, criteria: [{id, met: yes|no|unclear, quote?, note?}], model?, rulesSnapshot?}: file a recommendation from the title and abstract', does: (s, c) => {
    const p = paperRef(s, c.paper);
    const { stage, proposal, recommendation } = prepareScreenAssessment(s, p, c);
    const lane = ((s.proposals ||= {})[stage] ||= {});
    lane[p.id] = { ...proposal, at: now() };
    return (p.label || p.id) + ': ' + recommendation.label;
  } },
  screen: { doc: '{paper, decision: include | exclude | uncertain, stage?: ta | ft (ta when left out), reason: required for exclude, by?: reviewer initials (required with two screeners), note?, scenario?: a protocol scenario\'s id (sc1): the decision goes into that scenario only, never main\'s}', does: (s, c) => {
    const p = paperRef(s, c.paper, { scenario: c.scenario != null }); if (!p) throw new Error(`screen: no record ${str(c.paper)}`);
    const stage = str(c.stage || 'ta');
    if (!STAGES.some(x => x.id === stage)) throw new Error(`screen: stage is ${STAGES.map(x => x.id).join(' or ')}`);
    if (!['include', 'exclude', 'uncertain'].includes(c.decision)) throw new Error('screen: decision is include, exclude or uncertain');
    const at = `${c.decision} at ${stage === 'ft' ? 'full text' : 'title and abstract'}${c.reason ? ` (${str(c.reason)})` : ''}`;
    // with a scenario its overlay only (spec Settled 8): main's decisions are not read but for what the entry was made against
    if (c.scenario != null) {
      const r = decideScenario(s, str(c.scenario), stage, p.id, c.decision, { reason: str(c.reason), by: str(c.by), via: 'change file', note: str(c.note) });
      return `${p.label || p.id}: ${at} in scenario ${str(c.scenario)}${r === 'dropped' ? ', as the main decision it inherits (no entry of its own)' : ''}`;
    }
    applyDecision(s, stage, p.id, c.decision, { reason: str(c.reason), by: str(c.by), via: 'change file', note: str(c.note) });
    return `${p.label || p.id}: ${at}`;
  } },
  appraise: { doc: '{paper, domain: id or short name (D1), or overall, judgement: one of the instrument\'s levels, or "" to clear it, tool?: instrument id (the project\'s when left out), reviewer?: a | b | model (b only with two appraisers; model, the default, with two people and the model)}', does: (s, c) => {
    const p = paperRef(s, c.paper); if (!p) throw new Error(`appraise: no record ${str(c.paper)}`);
    const tools = allTools(s), tool = c.tool ? tools.find(t => t.id === c.tool) : appraisalTool(s.appraisalTool || 'rob2', s);
    if (!tool) throw new Error(`appraise: tool is one of ${tools.map(t => t.id).join(', ')}`);
    // the overall judgement of an instrument that has one (RoB 2, ROBINS-I) is recorded as the Appraisal view records it, under "overall"
    const domain = tool.domains.find(d => d.id === c.domain || d.short === c.domain)
      || (tool.overall && /^overall$/i.test(str(c.domain)) ? { id: 'overall', short: 'Overall' } : null);
    if (!domain) throw new Error(`appraise: ${tool.name} domains are ${tool.domains.map(d => `${d.id} (${d.short})`).join(', ')}${tool.overall ? ', overall' : ''}`);
    const value = str(c.judgement);
    if (value && !tool.judgements.includes(value)) throw new Error(`appraise: ${tool.name} judgements are ${tool.judgements.join(', ')}`);
    // with two people and the model (lib/rob-review.mjs modelOn) a change file writes the model's answers unless it names a person's slot
    const who = str(c.reviewer || (modelOn(s) ? 'model' : 'a')).toLowerCase();
    if (who === 'model' ? !modelOn(s) : who !== 'a' && (who !== 'b' || !secondOn(s))) throw new Error(modelOn(s) ? 'appraise: reviewer is model, a or b' : secondOn(s) ? 'appraise: reviewer is a or b' : 'appraise: one appraiser here, so reviewer is a');
    setAnswer(s, { paperId: p.id, toolId: tool.id, level: STUDY, who, domain: domain.id, value, toolIds: tools.map(t => t.id) });
    return `${p.label || p.id}: ${tool.name} ${domain.short} ${value || 'cleared'}${who === 'b' ? ' (reviewer B)' : who === 'model' ? ' (the model)' : ''}`;
  } },
  merge_records: { doc: '{keep, duplicate}: the duplicate record merged into the one kept, as Library › Duplicates merges (screening decisions follow: each stage keeps the more advanced, a conflict noted; model-instruction runs, a PDF and earlier merges follow; refused while values or other linked work would be lost; with carry: true, that linked work moves to the kept record instead, an equal entry on both dropped and a different one refusing)', does: (s, c, run) => {
    const k = paperRef(s, c.keep), d = paperRef(s, c.duplicate);
    if (!k || !d) throw new Error(`merge_records: no record ${!k ? str(c.keep) : str(c.duplicate)}`);
    // a file's merges in a row share one walk of the project for their link checks (lib/dedup-merge.mjs recordMerger)
    const opts = c.carry === true ? { carry: true } : {};
    if (run) (run.merge ||= recordMerger(s))(k.id, d.id, opts); else mergeRecords(s, k.id, d.id, opts);
    return `${d.label || d.id} merged into ${k.label || k.id}${opts.carry ? ', its linked work carried' : ''}`;
  } },
  distinct_records: { doc: '{a, b}: two records that are not duplicates, never proposed as such again while both stay as they are', does: (s, c) => {
    const a = paperRef(s, c.a), b = paperRef(s, c.b);
    if (!a || !b || !markDistinctIn(s, a.id, b.id)) throw new Error(`distinct_records: no record ${!a ? str(c.a) : str(c.b)}`);
    return `${a.label || a.id} and ${b.label || b.id} are different records`;
  } },
  // ---- 5 Dec 2026: one patient in several reports (docs/Patient_Reports_2026-12.md), as Patient data's "Same patient as…", "Two patients",
  // "Confirm" and "Use this report's value" do (views/patient-cases-panel.mjs); a row is named by its id or its exact label
  set_case: { doc: '{rows?: [patient row ids or labels] (two or more for a new case), case?: case id (adds rows to it, or changes its fields), label?, certainty?: Confirmed | Probable | Possible (Possible when new), basis?: Stated in a report | Matching details | Author confirmed, rule?: Latest report | Longest follow-up | Primary report, primary?: member row}: patient rows reported in several papers joined as one patient; only a Confirmed case is counted once', does: (s, c) => {
    const rows = (c.rows || []).map(r => patientRow(s, r).id);
    if (!rows.length && c.case == null) throw new Error('set_case needs rows or case');
    const f = { ...(c.case != null ? { id: str(c.case) } : {}) };
    for (const k of ['label', 'certainty', 'basis', 'rule']) if (k in c) f[k] = c[k] === null || c[k] === '' ? null : str(c[k]);
    if ('primary' in c) f.primary = c.primary == null || c.primary === '' ? null : patientRow(s, c.primary).id;
    const id = setCase(s, rows, f), k = casesTable(s).find(x => x.id === id);
    return `Case ${id}: ${patientReportRowsRead(s).filter(r => str(r.case) === id).map(r => r.label || r.id).join(', ')} (${k.certainty})`;
  } },
  leave_case: { doc: '{row?: patient row id or label, case?: case id (every row leaves: the case ends)}: a row is its own patient again; a case left with one row ends', does: (s, c) => {
    if (c.case != null) {
      const id = str(c.case), rows = patientReportRowsRead(s).filter(r => str(r.case) === id);
      if (!rows.length) throw new Error(`leave_case: no case ${id}`);
      for (const r of rows) leaveCase(s, r.id);
      return `Case ${id} ended: ${rows.map(r => r.label || r.id).join(', ')} counted apart`;
    }
    const r = patientRow(s, c.row), k = caseOfRow(s, r.id);
    if (!k) throw new Error(`leave_case: ${r.label || r.id} is in no case`);
    leaveCase(s, r.id);
    return `${r.label || r.id} out of case ${k.id}`;
  } },
  decide_case: { doc: '{case: case id, column: patient column id or name, row: member row id or label, reason}: the member report whose value the patient takes for that column (and the rest of its group), with the reason', does: (s, c) => {
    const col = patientColumn(s, c.column), r = patientRow(s, c.row);
    decideCase(s, str(c.case), col.id, r.id, str(c.reason).trim(), { by: str(c.by), ...(c.at ? { at: str(c.at) } : {}) });
    return `Case ${str(c.case)}: ${col.name || col.id} from ${r.label || r.id}`;
  } },
  distinct_patients: { doc: '{a, b: patient row ids or labels, undo?: true}: two rows that are two patients, never suggested as one again (undo takes the mark back)', does: (s, c) => {
    const a = patientRow(s, c.a), b = patientRow(s, c.b), names = `${a.label || a.id} and ${b.label || b.id}`;
    if (a.id === b.id) throw new Error('distinct_patients needs two rows');
    if (c.undo === true) { if (!unmarkNotSame(s, a.id, b.id)) throw new Error(`distinct_patients: ${names} are not marked as two patients`); return `${names} may be suggested as one patient again`; }
    markNotSame(s, a.id, b.id, { by: str(c.by), ...(c.at ? { at: str(c.at) } : {}) });
    return `${names} are two patients`;
  } },
  // ---- 28 Oct 2026: what an agent did by a raw `set` path or a script of its own before (a record by its array index, the arms' facets,
  // the overlap groups, the studies' numbers) ----
  update_record: { doc: `{paper, fields: {${RECORD_FIELDS.join(', ')}}}: a record's bibliographic fields by the record, not its place in the list (an empty string clears one)`, does: (s, c) => {
    const p = paperRef(s, c.paper); if (!p) throw new Error(`update_record: no record ${str(c.paper)}`);
    const f = c.fields && typeof c.fields === 'object' ? c.fields : null;
    if (!f || !Object.keys(f).length) throw new Error('update_record needs fields');
    const bad = Object.keys(f).filter(k => !RECORD_FIELDS.includes(k));
    if (bad.length) throw new Error(`update_record: ${bad.join(', ')} not a record field here (${RECORD_FIELDS.join(', ')})`);
    if ('authors' in f && !(Array.isArray(f.authors) && f.authors.every(a => typeof a === 'string'))) throw new Error('update_record: authors is a list of names');
    if ('role' in f && !['', 'reference'].includes(f.role)) throw new Error('update_record: role is "reference" (a record kept only as a reference, outside screening and PRISMA) or "" to clear it');
    if ('affiliations' in f && f.affiliations !== '' && !(Array.isArray(f.affiliations) && f.affiliations.every(a => typeof a === 'string'))) throw new Error('update_record: affiliations is a list of institutions');
    const said = [];
    for (const [k, v] of Object.entries(f)) {
      const was = p[k];
      if (v === '' || v == null || (Array.isArray(v) && !v.length)) delete p[k]; else p[k] = Array.isArray(v) ? v.map(String) : str(v);
      said.push(`${k}${was != null && was !== '' ? ` ${JSON.stringify(was)} →` : ''} ${JSON.stringify(p[k] ?? '')}`);
    }
    return `${p.label || p.id}: ${said.join('; ')}`;
  } },
  set_arm_facets: { doc: '{paper, arm?: 1 | 2 | "arm1" (none for a study of one arm), facets?: {facet id: level id}, role?: I | C, fu?: months}: an arm\'s stored synthesis levels (the evidence map, the SWiM sheets and the forests read them); checked against s.synthesis.facets', does: (s, c) => {
    const p = paperRef(s, c.paper); if (!p) throw new Error(`set_arm_facets: no record ${str(c.paper)}`);
    const arm = c.arm == null || c.arm === '' ? '' : /^arm/.test(str(c.arm)) ? str(c.arm) : `arm${str(c.arm)}`;
    const key = `${p.id}@${arm}`, facets = Array.isArray(s.synthesis?.facets) ? s.synthesis.facets : [];
    for (const [fid, lv] of Object.entries(c.facets || {})) {
      const f = facets.find(x => x.id === fid);
      if (!f) throw new Error(`set_arm_facets: no facet ${fid} (${facets.map(x => x.id).join(', ') || 'none defined'})`);
      if (Array.isArray(f.levels) && lv != null && lv !== '' && !f.levels.some(l => l.id === lv)) throw new Error(`set_arm_facets: ${fid} levels are ${f.levels.map(l => l.id).join(', ')}`);
    }
    if (c.role != null && !['I', 'C'].includes(c.role)) throw new Error('set_arm_facets: role is I or C');
    if (c.fu != null && !Number.isFinite(Number(c.fu))) throw new Error('set_arm_facets: fu is a number of months');
    s.synthesis ||= {}; s.synthesis.arms ||= {};
    const was = s.synthesis.arms[key] || {};
    const levels = { ...(was.facets || {}) };
    for (const [fid, lv] of Object.entries(c.facets || {})) { if (lv == null || lv === '') delete levels[fid]; else levels[fid] = lv; }
    s.synthesis.arms[key] = { ...was, role: c.role || was.role || (arm === 'arm2' ? 'C' : 'I'), facets: levels, ...(c.fu != null ? { fu: Number(c.fu) } : {}) };
    return `${p.label || p.id}${arm ? ` ${arm}` : ''}: ${Object.entries(levels).map(([k, v]) => `${k} ${v}`).join(', ') || 'no levels'}`;
  } },
  propose_outcome_rows: { studies: (s, c) => { const t = tableFor(s, c.template); return wideColumns(t).flatMap(w => cellsOf(s, { column: w.id }).map(r => r.study)); }, doc: '{template?: table id or name (the first with numbered outcome columns)}: each value of the numbered outcome columns (o1_outcome … o3_source) proposed at its outcome entry\'s statistic (lib/outcome-migrate.mjs); nothing moves until accepted', does: (s, c) => {
    const t = tableFor(s, c.template); const plan = proposeOutcomeRows(s, t.id);
    return `${t.name || t.id}: ${Object.keys(plan.proposals).length} values proposed as outcome rows in ${Object.values(plan.entries).flat().length} entries${plan.pending.length ? `, ${plan.pending.length} left (another proposal waits)` : ''}`;
  } },
  accept_outcome_rows: { doc: '{template?, decision: who decided and why ("Decided by Claude on the owner\'s instruction")}: accepts every outcome-row proposal of the table, moving each value with its evidence and proof, and records the decision', does: (s, c) => {
    if (!str(c.decision).trim()) throw new Error('accept_outcome_rows needs decision: who decided and why');
    const t = tableFor(s, c.template), r = acceptOutcomeRows(s, t.id, { by: str(c.by || 'agent'), decision: str(c.decision).trim() });
    return `${t.name || t.id}: ${r.moved} values moved to outcome rows (${r.refiled} filed under another statistic, ${r.notReported} "NR" read as not reported), ${r.removed.length} numbered columns removed${r.left ? `, ${r.left} left` : ''}`;
  } },
  // outcome scales and crosswalks (plan G3a, G3b; B1, 7 Nov 2026): what Scales does in the app, for an agent's change file
  set_change_row_exclusions: { doc: '{rows: [{paperId, entryId, armId, reason, source}]}: replaces exact measured outcome and arm exclusions in the change synthesis plan. An empty list restores every row. Reported measurements and arm-level safety data stay in the extraction.', does: (s, c) => {
    const plan = s.synthesis?.change;
    if (!plan) throw new Error('This project has no change synthesis plan');
    checkRowExclusions(c.rows, changeRows(s, plan.rows || {}).arms);
    if (c.rows.length) plan.rowExclusions = c.rows.map(({ paperId, entryId, armId, reason, source }) => ({ paperId, entryId, armId, reason, source }));
    else delete plan.rowExclusions;
    return c.rows.length + ' outcome and arm exclusions saved in the change synthesis plan';
  } },
  // an Explore answer kept in the change plan (Syntheses › Explore, Keep; work queue row 71, 28 Nov 2026): a post hoc subgroup with its test
  // of differences, or a post hoc sensitivity set. The registered plan is not amended: the entry is marked `posthoc`, its title says so, and
  // Explore and the Advisor never count it as planned (lib/change-explore.mjs plannedSplit)
  keep_post_hoc: { doc: '{subgroup: {by, title, test?: false}} or {sensitivity: {title, where, code?}}, why?, at?: adds a post hoc subgroup (with its test of differences unless test is false) or a post hoc sensitivity set to the change synthesis plan, marked posthoc and "(post hoc)" in its title; adds no test where the plan tests the field already; refuses a field the plan already splits by, and a set whose rows another set already selects', does: (s, c) => {
    const plan = s.synthesis?.change;
    if (!plan) throw new Error('This project has no change synthesis plan');
    const mark = t => { const x = str(t).trim(); if (!x) throw new Error('keep_post_hoc: a title is needed'); return /post hoc/i.test(x) ? x : `${x} (post hoc)`; };
    const kept = { at: str(c.at) || localDay(), ...(c.why ? { why: str(c.why) } : {}) };
    if (c.subgroup && c.sensitivity) throw new Error('keep_post_hoc: a subgroup or a sensitivity set, not both');
    if (c.subgroup) {
      const by = str(c.subgroup.by).trim(); if (!by) throw new Error('keep_post_hoc: subgroup.by is needed');
      if ((plan.subgroups || []).some(g => g?.by === by)) throw new Error(`keep_post_hoc: the plan already has a subgroup by ${by}`);
      const tested = (plan.subgroupTests || []).find(t => t?.by === by && !t.within);   // the plan's own test stands for the kept subgroup
      const title = mark(c.subgroup.title);
      plan.subgroups = [...(plan.subgroups || []), { by, title, posthoc: true, kept }];
      if (c.subgroup.test !== false && !tested) {
        const taken = new Set((plan.subgroupTests || []).map(t => t?.code));
        let code = `PH-${by}`; for (let i = 2; taken.has(code); i++) code = `PH-${by}-${i}`;
        plan.subgroupTests = [...(plan.subgroupTests || []), { code, by, title, posthoc: true }];
      }
      return `post hoc subgroup by ${by} kept in the change synthesis plan${tested ? `, tested by the plan's ${tested.code}` : ''}`;
    }
    if (c.sensitivity) {
      const where = c.sensitivity.where;
      if (!where || typeof where !== 'object' || Array.isArray(where) || !Object.keys(where).length) throw new Error('keep_post_hoc: sensitivity.where names the rows kept');
      const same = (plan.sensitivity || []).find(x => JSON.stringify(x?.where ?? null) === JSON.stringify(where) && !x.effect && !x.add && !x.measure);
      if (same) throw new Error(`keep_post_hoc: ${same.code} already selects these rows`);
      const codes = new Set((plan.sensitivity || []).map(x => x?.code));
      let code = str(c.sensitivity.code).trim();
      if (code && codes.has(code)) throw new Error(`keep_post_hoc: the plan already has a sensitivity set ${code}`);
      if (!code) { let i = 1; while (codes.has(`PH${i}`)) i++; code = `PH${i}`; }
      plan.sensitivity = [...(plan.sensitivity || []), { code, title: mark(c.sensitivity.title), where: structuredClone(where), posthoc: true, kept }];
      return `post hoc sensitivity set ${code} kept in the change synthesis plan`;
    }
    throw new Error('keep_post_hoc: a subgroup or a sensitivity set is needed');
  } },
  decide_scale: { doc: '{scale: instrument code, use: own | convert | sensitivity | exclude, to?: the code to convert to, crosswalk?: its id (the pair\'s first otherwise), why: who decided and why}: what the review does with an outcome scale, as Scales › Decision does (lib/scales.mjs decideScale); "own" removes the decision. On a governed protocol the decision files the scale\'s amendment, so an agent\'s file is held for the owner', does: (s, c) => {
    const code = str(c.scale).trim(), x = instrumentOf(s, code);
    if (!x) throw new Error(`decide_scale: no scale ${JSON.stringify(code)} (codes: the built-in list and s.instruments)`);
    if (!str(c.why).trim()) throw new Error('decide_scale needs why: who decided and why');
    const r = decideScale(s, code, { use: str(c.use).trim(), to: str(c.to).trim(), crosswalk: str(c.crosswalk).trim() }, { by: str(c.by || 'agent'), why: str(c.why).trim() });
    if (r.error) throw new Error(`decide_scale: ${r.error}`);
    return `${x.label}: ${decisionWords(s, scaleDecision(s, code))}${r.filed ? ' (the amendment is filed)' : ''}`;
  } },
  put_instrument: { doc: '{instrument: {code, label, name?, aliases?, domain?, min?, max?, higher?: better | worse, rater?, indications?}}: adds a project scale, or extends a built-in one by its code, as Scales › Add scale does (lib/instruments.mjs putInstrument)', does: (s, c) => {
    const why = putInstrument(s, c.instrument || {});
    if (why) throw new Error(`put_instrument: ${why}`);
    return `${str(c.instrument?.label || c.instrument?.code)}: in the project's scales`;
  } },
  put_crosswalk: { doc: '{crosswalk: {id, from, to, method: linear | table | stratified | percent-change, params, range?, covariate?, source: {citation, doi?, pmid?, table, checked, needs?, note?}}}: adds a project crosswalk, or fills in a built-in one\'s coefficients by its id (lib/instrument-crosswalks.mjs putCrosswalk). Coefficients are copied from the paper only (G6): an entry that holds them needs source.table (where in the paper) and source.checked (the date read)', does: (s, c) => {
    const x = normalizeCrosswalk(c.crosswalk || {});
    if (hasCoefficients(x) && !(x.source.table && x.source.checked)) throw new Error(`put_crosswalk: ${x.id || 'the crosswalk'}'s coefficients need source.table (where in the paper) and source.checked (the date they were read)`);
    const why = putCrosswalk(s, c.crosswalk || {});
    if (why) throw new Error(`put_crosswalk: ${why}`);
    const w = crosswalkState(crosswalkOf(s, x.id));
    return `${x.id}: ${w.words.charAt(0).toLowerCase()}${w.words.slice(1)}`;
  } },
  // whether the paper reports an outcome's pooled result (Fable review F5, 9 Nov 2026): a result not reported is kept as an analysis
  report_analysis: { doc: '{outcome: id, name or "all" (every outcome with a pooled result), reported: false | true | null, why: needed when false}: records whether the paper reports the pooled result; false keeps it as an analysis that is not reported (lib/outcome-report.mjs setReported)', does: (s, c) => {
    const all = str(c.outcome).trim().toLowerCase() === 'all', want = str(c.outcome).trim().toLowerCase();
    const ids = all ? pooledResults(s).map(x => x.id) : pooledResults(s).filter(o => o.id.toLowerCase() === want || str(o.name).trim().toLowerCase() === want).map(o => o.id).slice(0, 1);
    if (!ids.length) throw new Error(`report_analysis: no outcome ${JSON.stringify(str(c.outcome))}${all ? ' has a pooled result' : ''}`);
    const reported = c.reported === false || c.reported === true ? c.reported : null;
    for (const id of ids) { const why = setReported(s, id, reported, { why: str(c.why), by: str(c.by || 'agent'), at: now() }); if (why) throw new Error(`report_analysis: ${why}`); }
    return `${ids.length === 1 ? ids[0] : `${ids.length} outcomes`}: ${reported === false ? 'kept, not reported' : reported ? 'reported' : 'no decision'}`;
  } },
  // a study's outcome entries (plan G3a; Fable review F34, 9 Nov 2026): what Extraction's study More › Add outcome… and Recode instrument… do
  add_outcome: { studies: (s, c) => [str(c.paper).trim()], doc: '{paper: study id, instrument: a scale code (the built-in list and s.instruments), time?: as the paper words it, template?: table id or name (the first keeping outcome entries)}: adds an outcome entry to the study, its instrument (and time) in every arm\'s cell, as Extraction › Add outcome… does (lib/outcome-entry-ops.mjs addOutcomeIn)', does: (s, c) => {
    const t = outcomeTableFor(s, c.template), paper = str(c.paper).trim();
    const r = addOutcomeIn(s, t.id, paper, { instrument: str(c.instrument).trim(), time: str(c.time) }, { by: str(c.by || 'agent'), at: now(), put: putValue(s) });
    if (r.problem) throw new Error(`add_outcome: ${r.problem}`);
    return `${paper}: outcome ${r.entry} on ${instrumentOf(s, str(c.instrument).trim()).label}${str(c.time).trim() ? ` at ${str(c.time).trim()}` : ''}`;
  } },
  recode_outcome: { studies: (s, c) => [str(c.paper).trim()], doc: '{paper: study id, entry: its outcome entry (o1 …), instrument: a scale code, template?}: codes the entry\'s instrument again in every cell of the entry, as Extraction › Recode instrument… does; a locked cell refuses the whole write', does: (s, c) => {
    const t = outcomeTableFor(s, c.template), paper = str(c.paper).trim(), entry = str(c.entry).trim(), code = str(c.instrument).trim();
    const why = recodeOutcomeIn(s, t.id, paper, entry, code, { by: str(c.by || 'agent'), at: now(), put: putValue(s) });
    if (why) throw new Error(`recode_outcome: ${why}`);
    return `${paper} ${entry}: instrument ${instrumentOf(s, code).label}`;
  } },
  fill_arm_facets: { doc: '{only?: "empty" | "all"}: every arm\'s synthesis levels from the facets\' rules, as Syntheses › Fill empty levels from the rules does ("all" proposes them again over the stored ones)', does: (s, c) => {
    if (!fillArms) throw new Error('fill_arm_facets needs lib/synth-project.mjs (tools/lykos-apply.mjs loads it)');
    const only = c.only === 'all' ? 'all' : 'empty', before = JSON.stringify(s.synthesis?.arms || {});
    const next = fillArms(s, { only });
    const added = Object.keys(next).filter(k => JSON.stringify(next[k]) !== JSON.stringify((s.synthesis?.arms || {})[k]));
    s.synthesis = { ...(s.synthesis || {}), arms: next };
    return before === JSON.stringify(next) ? 'synthesis arms: nothing to fill' : `synthesis arms: ${added.length} filled from the rules (${added.slice(0, 8).join(', ')}${added.length > 8 ? ', …' : ''})`;
  } },
  set_overlap: { doc: '{id, studies: [records], keep?: record kept in pooled counts, note?}: studies that share patients (the synthesis counts them once); studies: [] removes the group', does: (s, c) => {
    const id = str(c.id).trim(); if (!id) throw new Error('set_overlap needs id');
    if (!Array.isArray(c.studies)) throw new Error('set_overlap needs studies: a list of records');
    const ids = c.studies.map(r => { const p = paperRef(s, r); if (!p) throw new Error(`set_overlap: no record ${str(r)}`); return p.id; });
    s.synthesis ||= {}; const groups = (s.synthesis.overlap || []).filter(g => g.id !== id);
    if (!ids.length) { s.synthesis.overlap = groups; return `overlap ${id} removed`; }
    if (ids.length < 2) throw new Error('set_overlap: a group is two studies or more');
    const keep = c.keep != null ? paperRef(s, c.keep)?.id : undefined;
    if (c.keep != null && !ids.includes(keep)) throw new Error('set_overlap: keep is one of the group\'s studies');
    s.synthesis.overlap = [...groups, { id, studies: ids, ...(keep ? { keep } : {}), ...(c.note ? { note: str(c.note) } : {}) }];
    return `overlap ${id}: ${ids.map(x => paperRef(s, x)?.label || x).join(', ')}${keep ? ` (${paperRef(s, keep)?.label || keep} kept)` : ''}`;
  } },
  renumber_studies: { doc: '{order: [records], template?: table id or name}: the studies numbered 1, 2, … in this order: the table\'s ID column and each record\'s folder number (the PDFs are renamed by `lykos-papers rename`)', does: (s, c) => {
    if (!Array.isArray(c.order) || !c.order.length) throw new Error('renumber_studies needs order: the records, in their new order');
    const ts = s.templates || [], t = c.template ? ts.find(x => x.id === c.template || x.name === c.template) : ts.find(x => (x.columns || []).some(col => isIdLabel(col.label)));
    if (!t) throw new Error(c.template ? `renumber_studies: no table ${str(c.template)}` : 'renumber_studies: no table with an ID column');
    const col = (t.columns || []).find(x => isIdLabel(x.label));
    if (!col) throw new Error(`renumber_studies: ${t.name || t.id} has no ID column`);
    const ps = c.order.map(r => { const p = paperRef(s, r); if (!p) throw new Error(`renumber_studies: no record ${str(r)}`); return p; });
    if (new Set(ps.map(p => p.id)).size !== ps.length) throw new Error('renumber_studies: a record is listed twice');
    const at = now(), moved = [];
    ps.forEach((p, i) => {
      const no = String(i + 1), r = { study: p.id, column: col.id }, was = valueOf(s, r);
      if (str(was?.reported) !== no || str(p.folderNo) !== no) moved.push(`${p.label || p.id} ${str(was?.reported) || str(p.folderNo) || '–'}→${no}`);
      updateCell(s, r, { reported_value: no, normalized_value: no, availability: 'present', verification: 'accepted', at, verified_at: at, ...(c.note ? { note: str(c.note) } : {}) },
        { paper_id: p.id, study_id: p.id, field_id: col.id, origin: 'imported', extractor: 'agent' });
      p.folderNo = no;
    });
    return `${ps.length} studies numbered${moved.length ? `: ${moved.slice(0, 12).join(', ')}${moved.length > 12 ? ', …' : ''}` : ' (unchanged)'}`;
  } },
  // 31 Oct 2026 (plan items 3 and 4): a companion report linked to its trial, so PRISMA counts studies and reports from the record, and a
  // paper the review could not obtain recorded as not retrieved, with its reason, instead of an exclusion reason that reads /not retriev/
  report_of: { doc: '{paper, of: the trial\'s main report (record), or "" to unlink}: the record is a further report of that trial (PRISMA counts it as a report, not a study)', does: (s, c) => {
    const p = paperRef(s, c.paper); if (!p) throw new Error(`report_of: no record ${str(c.paper)}`);
    if (!str(c.of)) { delete p.reportOf; return `${p.label || p.id}: no longer a report of another trial`; }
    const t = paperRef(s, c.of); if (!t) throw new Error(`report_of: no record ${str(c.of)}`);
    if (t.id === p.id) throw new Error('report_of: a record cannot be a report of itself');
    if (t.reportOf) throw new Error(`report_of: ${t.label || t.id} is itself a report of another record; link to the main report`);
    for (const q of s.papers || []) if (q.reportOf === p.id) q.reportOf = t.id;   // its own companions follow it to the main report
    p.reportOf = t.id;
    return `${p.label || p.id}: a report of ${t.label || t.id}`;
  } },
  not_retrieved: { doc: '{paper, reason, undo?: true}: the report could not be obtained (PRISMA "reports not retrieved"); undo clears it', does: (s, c) => {
    const p = paperRef(s, c.paper); if (!p) throw new Error(`not_retrieved: no record ${str(c.paper)}`);
    if (c.undo) { if (p.pdfRetrieval?.status === 'not-retrieved') { const { reason, ...rest } = p.pdfRetrieval; p.pdfRetrieval = { ...rest, status: rest.was || 'unavailable' }; delete p.pdfRetrieval.was; } return `${p.label || p.id}: retrieval open again`; }
    if (!str(c.reason)) throw new Error('not_retrieved needs a reason (author did not answer, no library access, …)');
    p.pdfRetrieval = { ...(p.pdfRetrieval || {}), was: p.pdfRetrieval?.status || '', status: 'not-retrieved', reason: str(c.reason), at: now() };
    return `${p.label || p.id}: not retrieved (${str(c.reason)})`;
  } },
  set_journal: { doc: '{journals: [target, others…]}: the target journal (first) and the others; the reference style and journal profile follow the target as when it is chosen in the app', does: (s, c) => {
    const list = (Array.isArray(c.journals) ? c.journals : [c.journals]).map(str).filter(Boolean);
    if (!list.length) throw new Error('set_journal needs journals: the target first');
    const before = s.project?.journals || [];
    Object.assign(s, setJournals(s, list));
    return `journals: ${(s.project?.journals || []).join(', ')}${before.length ? ` (was ${before.join(', ')})` : ''}${s.journalProfile?.id ? `; profile ${s.journalProfile.id}` : ''}`;
  } },
  put_value: { doc: '{key: "paper:field[@armN]", record: {...}}: a value record as a tool computed it, whole (lykos-import writes an import this way, key by key, so a value changed meanwhile by someone else is not written over with the rest)', does: (s, c) => {
    const r = valueRef(s, { key: c.key }, 'put_value: '), k = addressOf(r);
    if (!c.record || typeof c.record !== 'object' || Array.isArray(c.record)) throw new Error('put_value needs record: the value record');
    if (isCellLocked(s, r)) throw new Error(`put_value: ${k} is locked`);
    const was = valueOf(s, r); writeCell(s, r, c.record);
    return `${k}: ${was ? `${str(was.reported)} → ` : ''}${str(c.record.reported_value)}`;
  } },
  // 28 Oct 2026: three ops that cannot write over newer work. An import set the whole notes list and whole entries of robReview and
  // assessments, and a proposed derivation set a value's whole check record, so a note added or a decision recorded between writing the
  // change file and applying it was lost. Each of these leaves what is there now and says so; applied twice, the second does nothing.
  add_note: { doc: '{note: {id?, paper, text, kind?, page?, extractor?, verification?, at?}}: appends one note; one with the same id, or the same record and text, already there is left as it is (skipped)', does: (s, c) => {
    const n = c.note;
    if (!n || typeof n !== 'object' || Array.isArray(n) || !str(n.text).trim()) throw new Error('add_note needs note: {paper, text}');
    const p = paperRef(s, n.paper);
    if (n.paper != null && n.paper !== '' && !p) throw new Error(`add_note: no record ${n.paper}`);
    const note = { ...n, ...(p ? { paper: p.id } : {}), id: str(n.id) || `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: n.at || now() };
    const there = (s.notes || []).find(x => x.id === note.id || (x.paper === note.paper && x.text === note.text));
    if (there) return `note ${note.id}: already there (skipped)`;
    s.notes = [...(s.notes || []), note];
    return `note added${p ? ` to ${p.label || p.id}` : ''}`;
  } },
  set_if: { doc: '{path, was?, value?}: sets a field (removes it when value is left out) only while it still holds `was` (left out: while the field is absent); a field changed since is kept and reported (skipped)', does: (s, c) => {
    const at = Array.isArray(c.path) ? c.path.join('.') : '';
    if (!('value' in c)) { try { walk(s, c.path, false); } catch (e) { if (/^no /.test(e.message)) return `${at}: already so`; throw e; } }
    const { parent, last } = walk(s, c.path, true), cur = parent[last];
    if (same(cur, c.value)) return `${at}: already so`;
    if (!same(cur, c.was)) return `${at}: changed since the change file was written; kept (skipped)`;
    if ('value' in c) parent[last] = c.value; else if (Array.isArray(parent)) parent.splice(Number(last), 1); else delete parent[last];
    datasetsAsRead(s, c.path, !('value' in c));
    return `${at} ${'value' in c ? 'set' : 'removed'}`;
  } },
  settle_value: { doc: '{paper, key: the check key ("arm_n@arm1", as valueChecks keeps it) or "paper:field[@armN]", decision: confirmed | kept | derived | not-in-paper | figure, why, how? (derived), rule?, quote?, found?, page?, textHash?, value?: the value it was made for, by?, at?, ifUndecided?: true}: a reviewer\'s decision on an extracted value (lykos verify settle); with ifUndecided a value that has a decision, or has changed, is left as it is and reported (skipped)', does: (s, c) => {
    const raw = str(c.key), pid = c.paper != null ? paperRef(s, c.paper)?.id : raw.includes(':') ? paperRef(s, studyAt(s, raw))?.id : null;
    if (!pid) throw new Error(`settle_value: no record ${str(c.paper) || raw}`);
    const checks = studyChecks(s, pid), r = raw.includes(':') ? cellAt(s, raw) : checks.refs.get(raw), cell = r && r.study === pid && valueOf(s, r);
    if (!cell) throw new Error(`settle_value: no value ${raw} for ${pid}`);
    const key = [...checks.refs].find(([, x]) => sameCell(x, r))?.[0] ?? raw, value = str(cell.reported), decision = str(c.decision).trim().toLowerCase();
    if (!['confirmed', 'kept', 'derived', 'not-in-paper', 'figure'].includes(decision)) throw new Error(`settle_value: decision "${str(c.decision)}" (use confirmed, kept, derived, not-in-paper, figure)`);
    if (!str(c.why).trim()) throw new Error('settle_value needs why');
    if (decision === 'derived' && !str(c.how).trim()) throw new Error('settle_value: derived needs how (the arithmetic)');
    const prev = cellCheck(s, r) ?? undefined;
    if (c.value != null && str(c.value) !== value) {
      if (c.ifUndecided) return `${pid} ${key}: the value is now ${JSON.stringify(value)}, not ${JSON.stringify(str(c.value))}; left as it is (skipped)`;
      throw new Error(`settle_value: ${pid} ${key} is now ${JSON.stringify(value)}, not ${JSON.stringify(str(c.value))}`);
    }
    const same = !!prev && recordedIs(prev.recorded, value, cell.qualifier);   // a check recorded with the value's qualifier in brackets is this value's
    if (c.ifUndecided && prev?.settled && same) return `${pid} ${key}: already decided (${prev.settled.decision} by ${prev.settled.by || 'a reviewer'}); kept (skipped)`;
    const base = same ? { ...prev, recorded: value } : { verdict: decision === 'not-in-paper' ? 'not-in-paper' : 'agree', recorded: value };
    delete base.challenge;
    const quote = str(c.quote).trim();
    base.settled = { decision, why: str(c.why).trim().slice(0, 600), ...(c.how ? { how: str(c.how).slice(0, 300) } : {}), ...(c.rule ? { rule: str(c.rule).slice(0, 200) } : {}),
      ...(quote ? { quote: quote.slice(0, 1200), found: !!c.found } : {}), ...(c.page != null ? { page: c.page } : {}), ...(c.textHash ? { textHash: str(c.textHash) } : {}), by: str(c.by) || 'a reviewer', at: c.at || now() };
    setCheck(s, r, base);
    return `${pid} ${key}: ${decision}${prev?.settled ? ` (was ${prev.settled.decision})` : ''}`;
  } },
  set_eligibility_rules: { doc: '{rules: {facts: [{id, text}], general?: [fact ids], rules: [{id, name, text, any: [[fact ids, "!" for not]], criterion?}], thresholds?: [{fact, any: [{measure, op, value, unit?}], decides?}]}}: the eligibility rules in the form the eligibility review applies them (lib/eligibility-review.mjs); a change of rule re-reads the recorded facts (lykos-eligibility moves)', does: (s, c) => {
    const r = readRules(c.rules || {});
    if (r.problems.length) throw new Error(`set_eligibility_rules: ${r.problems.join('; ')}`);
    if (!r.rules.length) throw new Error('set_eligibility_rules needs at least one rule');
    const was = s.eligibilityRules;
    s.eligibilityRules = { facts: c.rules.facts, ...(c.rules.general ? { general: c.rules.general } : {}), rules: c.rules.rules, ...(c.rules.thresholds ? { thresholds: c.rules.thresholds } : {}), at: now(), ...(was ? { previous: { at: was.at, rules: (was.rules || []).map(x => x.id) } } : {}) };
    return `eligibility rules: ${r.facts.length} facts, ${r.rules.map(x => x.id).join(', ')}${was ? ' (replacing the earlier set)' : ''}`;
  } },
  set_item_text: { doc: '{item: Package item id, label ("Table 2") or title, field: title | legend | caption | notes, text: a text (notes: one per line, or a list)}: a Package item\'s title, legend or notes, checked against its kind', does: (s, c) => {
    const { id, it, label } = packageItem(s, c.item), kind = it.kind in ITEM_TEXT ? it.kind : 'other', allowed = ITEM_TEXT[kind];
    const field = str(c.field) === 'caption' ? 'legend' : str(c.field);
    if (!allowed.includes(field)) throw new Error(`set_item_text: ${label} is a ${kind === 'other' ? 'document' : kind}; its fields are ${allowed.map(f => (f === 'legend' ? 'legend (caption)' : f)).join(', ')}, not ${str(c.field) || 'none'}`);
    if (!('text' in c)) throw new Error('set_item_text needs text');
    const next = field === 'notes' ? (Array.isArray(c.text) ? c.text.map(str) : str(c.text).split(/\r?\n/)).map(t => t.trim()).filter(Boolean) : str(c.text);
    const was = it[field];
    if (field === 'notes' && !Array.isArray(c.text) && typeof c.text !== 'string') throw new Error('set_item_text: notes are a text, one note per line, or a list of notes');
    s.package.items[id] = { ...it, [field]: next };
    const show = v => JSON.stringify(Array.isArray(v) ? v.join(' | ') : str(v)).slice(0, 80);
    return `${label} ${field}: ${was != null && str(was) !== '' && !(Array.isArray(was) && !was.length) ? `${show(was)} → ` : ''}${show(next)}`;
  } },
  // 31 Oct 2026: a search run's database, version, name and warnings (lib/search-runs.mjs), and a run logged by hand. Before, a re-run
  // imported from its file was logged under the file's name and counted in PRISMA as a database of its own, and there was nowhere to
  // keep what the database's page warned of.
  log_search: { doc: '{source: database name or id, date: YYYY-MM-DD, query, found?: records the database reported, retrieved?: records brought in (default found), version?, name?, file?, queryFile?, note?, warnings?: [as the page showed them; [] when it showed none], inPrisma?: false for a run whose records were not brought in (not in the flow), previousVersion?: true for a search of the review\'s previous version}: logs a search run', does: (s, c) => {
    const name = str(c.source).trim(), date = str(c.date).trim(), query = str(c.query).trim();
    if (!name) throw new Error('log_search needs source: the database');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('log_search needs date: YYYY-MM-DD');
    if (!query) throw new Error('log_search needs query: the strategy as run');
    if (isPlaceholderQuery(query)) throw new Error('log_search: query is the strategy as run, not the file it was imported from');
    const num = (k, v) => { if (v == null || v === '') return null; if (!/^\d+$/.test(str(v).replace(/[,\s]/g, ''))) throw new Error(`log_search: ${k} is a whole number`); return Number(str(v).replace(/[,\s]/g, '')); };
    const found = num('found', c.found), retrieved = c.retrieved != null ? num('retrieved', c.retrieved) : found;
    const db = database(name), at = `${date}T12:00:00.000Z`;
    if ((s.searches || []).some(r => r.at === at && runName(r) === (db?.name || name) && r.query === query)) return `${db?.name || name} ${date}: already logged (skipped)`;
    const w = readWarnings(c.warnings);
    const entry = { source: db?.name || name, kind: db?.kind || 'database', ...(db ? { database: db.id } : {}), query, at, date, total: found, retrieved, status: 'complete', outside: true,
      ...(c.version ? { version: str(c.version) } : {}), ...(c.name ? { name: str(c.name) } : {}), ...(c.file ? { file: str(c.file) } : {}), ...(c.queryFile ? { queryFile: str(c.queryFile) } : {}),
      ...(c.note ? { note: str(c.note) } : {}), ...(w ? { warnings: w } : {}), ...(c.inPrisma === false ? { exploratory: true } : {}), ...(c.previousVersion ? { previousVersion: true } : {}) };
    s.searches = [...(s.searches || []), entry];
    return `search logged: ${runLabel(entry)} ${date}${found != null ? `, ${found} records` : ''}${entry.exploratory ? ' (not in the flow)' : ''}${w?.length ? `, ${w.length} warning${w.length === 1 ? '' : 's'}` : ''}`;
  } },
  update_search: { doc: '{run: index, time (at), name or file of a search run, database?: name or id (a re-run logged under its file\'s name), version?, name?, note?, query?: the strategy as it ran ("" clears it), queryFile?: the file in the folder that holds it, warnings?: [as the page showed them; [] when it showed none; null to clear], previousVersion?: true|false}: corrects a search run\'s database, version, name, query or warnings; its counts and records are not changed', does: (s, c) => {
    const { run, index } = findRun(s, c.run);
    const before = runLabel(run), done = [];
    if ('database' in c) {
      const db = database(c.database);
      if (!db) throw new Error(`update_search: ${str(c.database)} is not a database Lykos knows (${DATABASES.map(d => d.name).join(', ')})`);
      // the run is named by its database; the name it was logged under (a file's) stays as its own name
      if (run.source !== db.name) { if (!run.name && run.source && database(run.source)?.name !== run.source && database(run.source)?.id === db.id && run.source !== db.fullName) run.name = run.source; run.source = db.name; }
      run.database = db.id; run.kind = run.kind && !['database', 'register'].includes(run.kind) ? run.kind : db.kind; done.push(`database ${db.name}`);
    }
    for (const k of ['version', 'name', 'note']) if (k in c) { if (str(c[k]).trim()) run[k] = str(c[k]).trim(); else delete run[k]; done.push(`${k} ${str(c[k]).trim() || 'cleared'}`); }
    // the query as it ran (2 Nov 2026): an import from a file logged "Imported from <file>" in its place (lib/search-runs.mjs runQuery)
    if ('query' in c) {
      const q = str(c.query).trim();
      if (isPlaceholderQuery(q)) throw new Error(`update_search: "${q.slice(0, 60)}" names a file, not a query`);
      if (q) run.query = q; else delete run.query;
      done.push(q ? `query (${q.length} characters)` : 'query cleared');
    }
    if ('queryFile' in c) { const f = str(c.queryFile).trim(); if (f) run.queryFile = f; else delete run.queryFile; done.push(`query file ${f || 'cleared'}`); }
    if ('warnings' in c) {
      const w = c.warnings === null ? null : readWarnings(c.warnings);
      if (w == null) delete run.warnings; else run.warnings = w;
      done.push(w == null ? 'warnings not recorded' : w.length ? `${w.length} warning${w.length === 1 ? '' : 's'}` : 'no warnings shown');
    }
    if ('previousVersion' in c) { if (c.previousVersion) run.previousVersion = true; else delete run.previousVersion; done.push(c.previousVersion ? 'previous version' : 'this version'); }
    if (!done.length) throw new Error('update_search: nothing to change (database, version, name, note, query, queryFile, warnings, previousVersion)');
    return `search ${index} (${before}${run.at ? `, ${String(run.at).slice(0, 10)}` : ''}): ${done.join(', ')}`;
  } },
  // the records a search run's export holds (16 Nov 2026, the PRISMA attribution): which held records each run found, read from its file by
  // tools/lykos-run-records.mjs; the flow attributes a database whose every counted run has a list by the lists alone (lib/prisma-counts.mjs)
  set_run_records: { doc: '{run: index, time (at), name or file of a search run, ids: [held record ids its export holds] | null to clear, file: the export it was read from, sha256: that file\'s hash, n: records in the file, matched: of them, held}: records which held records a run\'s export holds', does: (s, c) => {
    const { run, index } = findRun(s, c.run);
    if (c.ids === null) { delete run.heldRecords; return `search ${index}: its records list cleared`; }
    if (!Array.isArray(c.ids) || c.ids.some(x => typeof x !== 'string' || !x)) throw new Error('set_run_records needs ids: a list of record ids');
    const held = new Set((s.papers || []).map(p => p?.id)), stray = c.ids.find(x => !held.has(x));
    if (stray) throw new Error(`set_run_records: ${stray} is no record the project holds`);
    const n = Number(c.n), matched = Number(c.matched);
    if (!str(c.file) || !/^[0-9a-f]{64}$/.test(str(c.sha256)) || !Number.isInteger(n) || n < 0 || !Number.isInteger(matched) || matched < 0 || matched > n || new Set(c.ids).size > matched) throw new Error('set_run_records needs file, sha256 (64 hex), n and matched (whole numbers, held ids ≤ matched ≤ n)');
    run.heldRecords = { ids: [...new Set(c.ids)].sort(), file: str(c.file), sha256: str(c.sha256), n, matched };
    return `search ${index} (${run.name || run.source || ''}): ${run.heldRecords.ids.length} held records from ${n} in ${baseName(str(c.file))}${matched < n ? `, ${n - matched} not matched` : ''}`;
  } },
  // a list of records (papers, each with its id) changed record by record (31 Oct 2026): an import set the whole list, 100 MB a change file,
  // kept in inbox/applied after it was applied
  put_records: { doc: '{path: ["papers"], records: [{id, …}]}: each record replaces the one with its id, or joins the end of the list', does: (s, c) => {
    const { parent, last } = walk(s, c.path, true), list = parent[last] ||= [];
    if (!Array.isArray(list) || !Array.isArray(c.records)) throw new Error('put_records needs a list at path and records');
    if (list === s.scenarioPapers) { const main = new Set((s.papers || []).map(p => p?.id)), r = c.records.find(x => main.has(x?.id)); if (r) throw new Error(`put_records: ${r.id} is one of main's records (one record per id in main's and a scenario's)`); }
    const at = new Map(list.map((r, i) => [r?.id, i]));
    let added = 0, replaced = 0;
    for (let r of c.records) {
      if (!r || typeof r.id !== 'string' || !r.id) throw new Error('put_records: every record needs its id');
      if (list === s.datasets) r = datasetAsRead(r, `put_records: dataset ${r.id}`);
      const i = at.get(r.id);
      // a dataset written again keeps its archiving unless the record says otherwise (a script that rewrites its table does not unarchive it)
      if (i != null && list === s.datasets && list[i]?.archived && !('archived' in r)) r = { ...r, archived: list[i].archived };
      // main's records through the one place that keeps an id out of a scenario's records too (lib/search-library.mjs addMainRecords)
      if (i == null) { at.set(r.id, list.length); if (list === s.papers) addMainRecords(s, [r]); else list.push(r); added++; } else { list[i] = r; replaced++; }
    }
    return `${c.path.join('.')}: ${[added && `${added} added`, replaced && `${replaced} replaced`].filter(Boolean).join(', ') || 'unchanged'}`;
  } },
  remove_records: { doc: '{path: ["papers"], ids: [id, …]}: removes the records with these ids from the list', does: (s, c) => {
    const { parent, last } = walk(s, c.path, false), list = parent[last];
    if (!Array.isArray(list) || !Array.isArray(c.ids)) throw new Error('remove_records needs a list at path and ids');
    const ids = new Set(c.ids), keep = list.filter(r => !ids.has(r?.id));
    parent[last] = keep;
    // a record leaving the pool takes its scenario decisions with it (no scenario count names a missing record)
    if (parent === s && (last === 'papers' || last === 'scenarioPapers')) dropScenarioEntries(s, list.filter(r => ids.has(r?.id)).map(r => r.id));
    return `${c.path.join('.')}: ${list.length - keep.length} removed`;
  } },
  // 30 Nov 2026 (work queue row 66 (e)): a dataset that is kept but no longer looked at stands last in the lists, under Archived
  archive_datasets: { doc: '{ids: [dataset ids], archived?: true | false (false brings them back), reason?}: archived datasets stand last in the Datasets and Data lists, under Archived; their outputs, figures, queries and the build read them as before', does: (s, c) => {
    if (!Array.isArray(c.ids) || !c.ids.length) throw new Error('archive_datasets needs ids');
    const on = c.archived !== false, r = archiveDatasetsIn(s, c.ids, on, { at: c.at || new Date().toISOString(), reason: c.reason });
    if (r.missing.length) throw new Error(`archive_datasets: no dataset ${r.missing.join(', ')}`);
    return `${r.changed.length} ${on ? 'archived' : 'restored from the archive'}${r.unchanged.length ? `, ${r.unchanged.length} already so` : ''}`;
  } },
  // 31 Oct 2026: analyses and a manuscript the project's own scripts build (R, a Word build) are the review's state too; the Overview and
  // Submission readiness read them (lib/review-state.mjs externalOutputs). tools/lykos-register.mjs reads the files and writes this op.
  register_output: { doc: '{kind: analysis | manuscript, file, builtAt: ISO time, ...what tools/lykos-register.mjs read of it}: an analysis run or a manuscript built outside Lykos; the one before goes to its history', does: (s, c) => {
    const kind = str(c.kind), file = str(c.file).trim();
    if (!['analysis', 'manuscript'].includes(kind)) throw new Error('register_output: kind is analysis or manuscript');
    if (!file || /^(\/|~)|(^|\/)\.\.(\/|$)/.test(file)) throw new Error('register_output needs file: a path in the project folder');
    if (!/^\d{4}-\d{2}-\d{2}(T[\d:.]+Z?)?$/.test(str(c.builtAt))) throw new Error('register_output needs builtAt: when the file was built (ISO)');
    const entry = { ...c, kind, file, registeredAt: new Date().toISOString() };
    delete entry.op;
    const x = s.externalOutputs && typeof s.externalOutputs === 'object' ? s.externalOutputs : (s.externalOutputs = {});
    if (x[kind]) x.history = [...(Array.isArray(x.history) ? x.history : []), x[kind]].slice(-20);
    x[kind] = entry;
    return `${kind} registered: ${file}`;
  } },
  // 22 Nov 2026 (docs/Datasets_as_queries_2026-11.md, work queue row 67): a run's results kept in the store as rows (lib/result-rows.mjs; the
  // section analysisRuns, read on demand), so a table is a query over them (the source `results`); tools/lykos-register.mjs writes it
  // beside register_output from the run.json it read. Nothing of an earlier run is dropped: it is marked superseded.
  put_run: { doc: '{run: a Lykos run record (run.json, kind lykos-run, v1 to v3), status?: registered | kept}: the run\'s results as rows in the section analysisRuns; a run of the same id replaced, an earlier cited run of its family marked superseded', does: (s, c) => {
    const run = storeRun(c.run, { status: c.status == null ? 'registered' : str(c.status) });
    s.analysisRuns = withRun(s.analysisRuns, run);
    return `run ${run.id}: ${run.rows.length} result rows (${run.status})`;
  } },
  // the manuscript as data (lib/manuscript-data.mjs; tools/lykos-manuscript.mjs import): documents replaced by id, keyed by block
  set_manuscript_text: { doc: '{docs: [{id, role: manuscript | supplement | letter | other, name, path, from, blocks, styles?, lists?, notes?, section?, media?}]}: documents of the manuscript as data (section manuscriptText), each replacing the one with its id', does: (s, c) => {
    const docs = c.docs;
    if (!Array.isArray(docs) || !docs.length || docs.some(d => !d || typeof d !== 'object' || !MS_DOC_ID.test(str(d.id)) || !Array.isArray(d.blocks) || !MS_ROLES.includes(str(d.role))))
      throw new Error('set_manuscript_text: docs, each with id (a letter, then letters, digits, - or _), role (manuscript, supplement, letter, other) and blocks');
    s.manuscriptText = putManuscriptDocs(s.manuscriptText, docs);
    return `manuscript text: ${docs.map(d => `${d.name || d.id} (${d.blocks.length} blocks)`).join(', ')}`;
  } },
  // one span of a document bound to what computes it, or unbound (lib/manuscript-import.mjs bindSpan): a range over sets, a word, a count
  bind_manuscript_text: { doc: '{doc, block, text, nth?, n: a binding (lib/manuscript-data.mjs) or null}: binds the nth (from 0) occurrence of text in a block of the manuscript as data to a run output, a range over outputs (outputs, agg min | max), a word (word: true), a value, an output cell or a dataset cell; null unbinds it', does: (s, c) => {
    const sec = readManuscriptText(s.manuscriptText);
    if (sec.newer) throw new Error('bind_manuscript_text: the manuscript text was written by a newer Lykos');
    const d = sec.docs.find(x => x.id === str(c.doc));
    if (!d) throw new Error(`bind_manuscript_text: no document ${str(c.doc)} (${sec.docs.map(x => x.id).join(', ') || 'none imported'})`);
    if (c.n != null) { const why = bindingProblem(c.n); if (why) throw new Error(`bind_manuscript_text: ${why}`); }
    const nth = c.nth == null ? 0 : Number(c.nth);
    if (!Number.isInteger(nth) || nth < 0) throw new Error('bind_manuscript_text: nth is a whole number');
    bindSpan(d, str(c.block), c.text, nth, c.n ?? null);
    s.manuscriptText = putManuscriptDocs(s.manuscriptText, [d]);
    return `${d.name || 'the document'}: "${c.text}" ${c.n ? `bound to ${c.n.src}${c.n.output || c.n.outputs ? ` ${c.n.output || `${c.n.agg} of ${c.n.outputs.length} outputs`}` : ''}${c.n.field ? ` ${c.n.field}` : ''}${c.n.word ? ' as a word' : ''}` : 'unbound'}`;
  } },
  // a document's pages as a PDF of it prints them (lib/doc-pages.mjs; tools/lykos-manuscript.mjs pages): its meta key only
  set_manuscript_pages: { doc: '{doc, pages: {pdf (sha256), last, text (docTextHash), map: {block id: [first, last, top]}} or null}: the page map of a document of the manuscript as data, read from a PDF of it, which page bindings read; null removes it', does: (s, c) => {
    const sec = readManuscriptText(s.manuscriptText);
    if (sec.newer) throw new Error('set_manuscript_pages: the manuscript text was written by a newer Lykos');
    const d = sec.docs.find(x => x.id === str(c.doc));
    if (!d) throw new Error(`set_manuscript_pages: no document ${str(c.doc)} (${sec.docs.map(x => x.id).join(', ') || 'none imported'})`);
    if (c.pages != null) { const why = pagesProblem(c.pages); if (why) throw new Error(`set_manuscript_pages: ${why}`); }
    s.manuscriptText = putDocPages(s.manuscriptText, d.id, c.pages ?? null);
    return `${d.name || d.id}: ${c.pages ? `pages of ${Object.keys(c.pages.map).length} parts over ${c.pages.last} pages` : 'page map removed'}`;
  } },
  // its number check, the section manuscriptCheck (lib/manuscript-data.mjs manuscriptCheckOf): data only, replaced whole
  set_manuscript_check: { doc: '{check: the manuscript\'s number check (lib/manuscript-data.mjs manuscriptCheckOf)}: the number check of the manuscript as data, replacing the one before', does: (s, c) => {
    const k = readManuscriptCheck(c.check);
    if (!k || k.newer) throw new Error('set_manuscript_check: check is a manuscript number check (kind lykos-manuscript-check, counts, rows) this Lykos reads');
    s.manuscriptCheck = k;
    return `manuscript number check: ${Object.entries(k.counts).filter(([, v]) => v).map(([w, v]) => `${v} ${w}`).join(', ') || 'no numbers'}`;
  } },
  save_output: { doc: '{spec: an output spec (lib/output-spec.mjs), message?, author?}: saves a table or figure spec as a new version of its output, exactly as the app does when a proposal is accepted (validated against the project; the same spec twice is no new version); it draws and writes nothing', does: (s, c) => {
    const v = validateSpec(c.spec, s);
    if (!v.ok) throw new Error(`save_output: ${v.errors.join(' | ')}`);
    const before = currentSpec(outputById(s, v.spec.id));
    if (before && specKey(before) === specKey(v.spec)) return `${v.spec.id}: unchanged (already v${outputById(s, v.spec.id).versions.at(-1).n})`;
    const { version } = saveOutput(s, v.spec, { author: str(c.author) || 'Agent', message: str(c.message) });
    return `${v.spec.id}: ${v.spec.title} saved as v${version.n}${version.n > 1 ? ` (${version.summary})` : ''}`;
  } },
  // protocol scenarios (1 Nov 2026, spec docs/superpowers/specs/2026-11-01-protocol-scenarios-design.md): a scenario of the protocol, its
  // decisions written by `screen` with `scenario`
  set_scenario: { doc: '{id?: sc1 … (left out: a new scenario), name (required for a new one), reason?, review?: a review id (main when left out; a new one only), searches?: {add?: [run ids], remove?: [run ids | "db:<database id>"]}, criteria?: {add?: [{id, kind, stage, text}], remove?: [criterion ids], change?: {criterion id: text}}, remove?: true}: makes, changes or removes a protocol scenario (its runs and the records only they found stay); answers its id', does: (s, c) => {
    if (c.remove === true) {
      if (c.id == null) throw new Error('set_scenario: remove needs the scenario\'s id');
      const name = scenarioOf(s, str(c.id) === MAIN_PROTOCOL ? '' : str(c.id))?.name, r = removeScenario(s, str(c.id));
      const ids = r.records.length > 12 ? `${r.records.slice(0, 12).join(', ')}, …` : r.records.join(', ');
      return `scenario ${str(c.id)} (${name}) removed${r.runs.length || r.records.length ? `; its ${r.runs.length} search runs and the ${r.records.length} records only they found are kept, for you to decide on (assign_run makes a run main's)${ids ? `: ${ids}` : ''}` : ''}`;
    }
    const patch = Object.fromEntries(['name', 'reason', 'searches', 'criteria'].filter(k => k in c).map(k => [k, c[k]]));
    const extra = Object.keys(c).find(k => !['op', 'id', 'review', 'remove', ...Object.keys(patch)].includes(k));
    if (extra) throw new Error(`set_scenario: ${extra} is not a scenario field (name, reason, review, searches, criteria, remove)`);
    if (c.id != null) {
      if ('review' in c) throw new Error('set_scenario: a scenario\'s review is set when it is made');
      editScenario(s, str(c.id), patch);
      return `scenario ${str(c.id)} (${scenarioOf(s, str(c.id)).name}) changed: ${Object.keys(patch).join(', ') || 'nothing'}`;
    }
    const id = addScenario(s, { name: c.name, reason: c.reason, ...(c.review ? { review: str(c.review) } : {}) });
    const { name, reason, ...rest } = patch;
    if (Object.keys(rest).length) editScenario(s, id, rest);
    return `scenario ${id} (${str(c.name).trim()}) added`;
  } },
  assign_run: { doc: '{run: a run id or its place in the search log (main\'s runs, then the scenarios\'), scenario?: "main"}: a run imported for a protocol scenario becomes main\'s, with every record it found and its merges (a main run is never moved into a scenario: set_scenario searches.remove leaves it out)', does: (s, c) => {
    if (c.run == null) throw new Error('assign_run needs run');
    const r = assignRun(s, typeof c.run === 'number' ? c.run : str(c.run), c.scenario == null ? MAIN_PROTOCOL : str(c.scenario));
    return `search run ${r.run} is main's: ${r.records.length} record${r.records.length === 1 ? '' : 's'} and ${r.merges} duplicate${r.merges === 1 ? '' : 's'} with it`;
  } },
  adopt_scenario: { doc: '{scenario: sc1 …}: makes a protocol scenario the main protocol: its runs main\'s with their records, the main runs it leaves out retired (kept in the log, out of PRISMA; the records only they found leave the flow, kept and marked), its criteria main\'s (an added one under the next free main id, or that of a main criterion with the same words), its own decisions main\'s; the scenario is kept, marked adopted. The owner\'s only', does: (s, c) => {
    if (c.scenario == null || str(c.scenario).trim() === '') throw new Error('adopt_scenario needs scenario');
    const id = str(c.scenario).trim(), name = scenarioOf(s, id === MAIN_PROTOCOL ? '' : id)?.name;
    const r = adoptScenario(s, id, { by: str(c.by), ...(c.at ? { at: str(c.at) } : {}) });
    const n = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`, crit = Object.entries(r.criteria).map(([a, b]) => `${a} as ${b}`).join(', ');
    return `scenario ${id} (${name}) is the main protocol: ${n(r.runs.length, 'search run')} and ${n(r.records, 'record')} made main's, ${n(r.retired.length, 'run')} retired and ${n(r.left, 'record')} out of the flow, ${n(r.decisions, 'decision')} taken${r.flagged ? `, ${r.flagged} asked again` : ''}${crit ? `; criteria ${crit}` : ''}`;
  } },
  // person checks (lib/person-checks.mjs, 2 Nov 2026): the lists to verify are set by anyone; a check, its removal and a reconciliation
  // are a person's own and refused from an agent (PERSON_OPS, tools/lykos-apply.mjs under LYKOS_AGENT)
  set_verification_lists: { doc: '{lists: [{id, name, kind: ta | ft | value | rob | study, people: [names], blinded?, sampleOf?, rate?, items: [{id: "ft:<record>" | "value:<key>" …, stratum?, rank?}], source?}], draw?}: verification lists, as `lykos review <folder> lists load <csv>` or `lists draw` give them (a list with the same id is replaced; checks stay)', does: (s, c) => {
    if (!Array.isArray(c.lists) || !c.lists.length) throw new Error('lists must be a non-empty list');
    putLists(s, c.lists, { draw: c.draw });
    return `${c.lists.length} verification list${c.lists.length === 1 ? '' : 's'}: ${c.lists.map(l => `${l.id} (${(l.items || []).length})`).join(', ')}`;
  } },
  set_list_people: { doc: '{list: id, people?: [names], blinded?: true | false}: who checks a verification list, and whether they see each other\'s checks before their own', does: (s, c) => {
    const l = setListPeople(s, str(c.list), { people: c.people, blinded: c.blinded });
    return `${l.id}: ${l.people.join(', ') || 'no one named'}${l.blinded ? ', blinded' : ''}`;
  } },
  person_check: { doc: '{item: "ta:<record>" | "ft:<record>" | "value:<record>:<field>[@armN]" | "study:<record>" | "patient:<record>:<row>:<column>", person, decision?: include | exclude | uncertain (a screening item), reason? (exclude), verdict?: agree | disagree | unsure (a value, a study or a patient cell), value?: the correct value, note?, list?}: a person\'s own check; never from an agent', does: (s, c) => {
    const e = recordCheck(s, { item: str(c.item), person: str(c.person), decision: str(c.decision), reason: str(c.reason), verdict: str(c.verdict), value: str(c.value), note: str(c.note), list: str(c.list), expectedVersion: c.expectedVersion, ...(c.at ? { at: str(c.at) } : {}) });
    return `${str(c.item)}: ${e.by} ${e.decision || e.verdict}${e.reason ? ` (${e.reason})` : ''}`;
  } },
  remove_person_check: { doc: '{item, person}: takes a person\'s check back; never from an agent', does: (s, c) => {
    if (!removeCheck(s, { item: str(c.item), person: str(c.person) })) throw new Error(`${str(c.person)} has no check of ${str(c.item)}`);
    return `${str(c.item)}: ${str(c.person)}'s check taken back`;
  } },
  reconcile_check: { doc: '{item, by, decision? | verdict?, reason?, value?, note: why}: the pair\'s final word on an item they checked differently; never from an agent', does: (s, c) => {
    const e = reconcile(s, { item: str(c.item), by: str(c.by), decision: str(c.decision), reason: str(c.reason), verdict: str(c.verdict), value: str(c.value), note: str(c.note) });
    return `${str(c.item)}: reconciled as ${e.decision || e.verdict}`;
  } },
  // evidence checks (lib/evidence-checks.mjs, docs/Evidence_Checks.md, 4 Dec 2026): anyone asks (an agent too) and adds evidence; only a
  // person answers (answer_check is in PERSON_OPS). An answer runs its follow-on ops here, in this one change: one history entry, one undo
  ask_check: { doc: '{claim, why?, target: {item: "value:<record>:<field>[@armN]" | "ta:<record>" | "ft:<record>" | "study:<record>" | "patient:<record>:<row>:<column>" | "manuscript:<place>" | "free", value? (a free or manuscript claim\'s value)}, proposed?: {value, reason?}, options?: [values], evidence: [{kind: pdf-quote | pdf-box | sheet-range | record | text | derivation | image, source, locator, quote?, role: supports | contradicts | context, note?}], priority?: high | normal, batch?}: asks the owner to check a claim; a check for a target with an open one adds its evidence there', does: (s, c) => {
    const r = askCheck(s, { claim: c.claim, why: c.why, target: c.target, proposed: c.proposed, options: c.options, evidence: c.evidence, priority: str(c.priority || 'normal'), batch: c.batch, by: c.by, verified: c.verified === true }, { ...(c.at ? { at: str(c.at) } : {}) });
    // one notification per agent batch (an ask the window makes for its own person, or the proof checker's when answered, is quiet)
    if (c.quiet !== true && (!r.merged || r.added)) noteAsked(s, { id: r.id, batch: str(c.batch), by: str(c.by) });
    return `${r.id}: ${r.merged ? `${r.added} piece${r.added === 1 ? '' : 's'} of evidence added to the open check` : `asked (${r.added} piece${r.added === 1 ? '' : 's'} of evidence)`}`;
  } },
  add_check_evidence: { doc: '{id: the check, evidence: [pieces as ask_check]}: more evidence for a check; one waiting for evidence is back in the queue', does: (s, c) => {
    const n = addEvidence(s, { id: str(c.id), evidence: c.evidence, verified: c.verified === true });
    return `${str(c.id)}: ${n} new piece${n === 1 ? '' : 's'} of evidence`;
  } },
  withdraw_check: { doc: '{id, why?}: takes an unanswered check off the queue', does: (s, c) => {
    withdrawCheck(s, { id: str(c.id), by: str(c.by), why: str(c.why) }, { ...(c.at ? { at: str(c.at) } : {}) });
    return `${str(c.id)}: withdrawn`;
  } },
  answer_check: { doc: '{id, person, verdict: true | false | more, value?: the correct value (false), note?, missing?: full-text | supplement | unreadable | authors | other (more)}: a person\'s answer, with its follow-on ops (person check, value decision, the proposed or corrected value, a task); never from an agent', does: (s, c, m) => {
    const ch = checkById(s, str(c.id));
    if (!ch) throw new Error(`no check ${str(c.id)}`);
    const args = { person: str(c.person), verdict: str(c.verdict), value: str(c.value), note: str(c.note), missing: str(c.missing), ...(c.at ? { at: str(c.at) } : {}) };
    const ops = answerOps(s, ch, args), lines = [];
    let task = '';
    for (const o of ops) {
      if (o.internal) { lines.push(applyInternal(s, o)); if (o.task) task = o.task; }
      else lines.push(CHANGE_FILE_OPS[o.op].does(s, o, m));
    }
    const a = recordAnswer(s, ch, { ...args, task });
    return `${ch.id}: ${str(c.person)} ${VERDICT_NAME[a.verdict]}${lines.length ? ` (${lines.join('; ')})` : ''}`;
  } },
  set_rob_readers: { doc: '{on: true | false, people?: {a: name, b: name}}: risk of bias by two people and the model; on moves each record\'s reviewer A answers (the model\'s) to the model\'s own slot', does: (s, c) => {
    setModelReader(s, Boolean(c.on), allTools(s).map(t => t.id), { people: c.people || null, by: str(c.by) });
    return c.on ? `two people${c.people ? ` (${str(c.people.a)}, ${str(c.people.b)})` : ''} and the model` : 'the model reader off';
  } },
  record_instruction: { doc: '{name, stage: ta | ft | extraction | rob | eligibility | other, text, file?, fileAt?, reconstructed?: true (read back from files after the work), how?}: an instruction given to a model; answers its id (ins-<hash>)', does: (s, c) => {
    const id = putInstruction(s, { name: str(c.name), stage: str(c.stage || 'other'), text: str(c.text), file: str(c.file), fileAt: str(c.fileAt), reconstructed: Boolean(c.reconstructed), how: str(c.how), ...(c.at ? { at: str(c.at) } : {}), by: str(c.by) });
    return `${id}: ${str(c.name) || 'instruction'}`;
  } },
  record_model_run: { doc: '{instruction: id or the text it was given, stage?, name?, models: [{name, version?}], records: [record ids or labels], at?, file?, reconstructed?, how?}: a model run under an instruction and the records it decided', does: (s, c) => {
    const ins = str(c.instruction).startsWith('ins-') ? str(c.instruction) : instructionId(str(c.instruction));
    const recs = (c.records || []).map(r => paperRef(s, r)?.id || '').filter(Boolean);
    if ((c.records || []).length && !recs.length) throw new Error('none of the records is in the project');
    const id = putRun(s, { id: str(c.id), instruction: ins, stage: str(c.stage), name: str(c.name), models: c.models || [], records: recs, at: str(c.at), by: str(c.by), file: str(c.file), reconstructed: Boolean(c.reconstructed), how: str(c.how) });
    return `${id}: ${recs.length} record${recs.length === 1 ? '' : 's'}`;
  } },
  set: { doc: '{path: ["synthesis", "settings", "signExcludeCritical"], value}: any other field, by its path from the top of the project', does: (s, c) => {
    const { parent, last } = walk(s, c.path, true); parent[last] = c.value;
    // records set whole (the tools' write-back sets a changed section): an id in both main's and a scenario's is kept apart as on load
    // (lib/search-library.mjs separateRecords, which says so); the Rust `lykos apply` hands such a set to Node
    if (Array.isArray(c.path) && ['papers', 'scenarioPapers'].includes(c.path[0])) separateRecords(s);
    datasetsAsRead(s, c.path);
    return `${c.path.join('.')} set`;
  } },
  unset: { doc: '{path}: removes a field (an entry of an object; an array entry by its index)', does: (s, c) => {
    const { parent, last } = walk(s, c.path, false);
    if (Array.isArray(parent)) parent.splice(Number(last), 1); else delete parent[last];
    datasetsAsRead(s, c.path, true);
    return `${c.path.join('.')} removed`;
  } },
};

// the words each kind of Package item has: a table its notes too; a document item (a generated log) only its title
const ITEM_TEXT = { table: ['title', 'legend', 'notes'], figure: ['title', 'legend'], other: ['title'] };
/** The Package item a reference names: its id, its label now ("Table 2", "Figure S1") or its title; one only. */
function packageItem(s, ref) {
  const items = s.package?.items || {}, r = str(ref).trim(), low = r.toLowerCase().replace(/\s+/g, ' ');
  if (!r) throw new Error('set_item_text needs item: a Package item id, label or title');
  if (!s.package || !Object.keys(items).length) throw new Error('set_item_text: the project has no Package items');
  const L = labels(s.package);
  const found = items[r] ? [r] : (() => { const byLabel = Object.keys(items).filter(id => str(L.get(id)).toLowerCase() === low); return byLabel.length ? byLabel : Object.keys(items).filter(id => str(items[id].title).trim().toLowerCase() === low); })();
  if (found.length > 1) throw new Error(`set_item_text: ${r} names ${found.length} items (${found.map(id => id).join(', ')}); give the item's id`);
  if (!found.length) throw new Error(`set_item_text: no Package item ${r} (items: ${Object.keys(items).slice(0, 12).map(id => L.get(id) || id).join(', ')}${Object.keys(items).length > 12 ? ', …' : ''})`);
  const id = found[0];
  return { id, it: items[id], label: L.get(id) || items[id].title || id };
}

// two values alike whatever the order of their keys (a change file read back from JSON keeps its own order)
const canon = v => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(y => [y, x[y]])) : x));
const same = (a, b) => canon(a) === canon(b);

function walk(s, path, make) {
  if (!Array.isArray(path) || !path.length) throw new Error('path must be a non-empty list');
  if (LOCKED.has(path[0])) throw new Error(`${path[0]} is the app's own`);
  if (path[0] === 'values' && path.length > 1) throw new Error('use set_value for values (it keeps the value record whole)');
  if (path[0] === 'patientCases' || path[0] === 'patientNotSame') throw new Error('use set_case, leave_case, decide_case or distinct_patients for patient cases (they keep a case and its rows in step)');
  let o = s;
  for (const k of path.slice(0, -1)) {
    if (o[k] == null) { if (!make) throw new Error(`no ${path.join('.')}`); o[k] = {}; }
    if (typeof o[k] !== 'object') throw new Error(`${k} in ${path.join('.')} is not an object`);
    o = o[k];
  }
  if (!make && !(path.at(-1) in o)) throw new Error(`no ${path.join('.')}`);
  return { parent: o, last: path.at(-1) };
}

/** Ops a person records for themselves: an agent's change file (the MCP server, the app's assistant, LYKOS_AGENT) cannot carry them. */
export const PERSON_OPS = Object.freeze(['person_check', 'remove_person_check', 'reconcile_check', 'answer_check']);
/** The change of a file only a person may make, or null: a person op, or a raw set/unset into the people's checks. */
export function personOnly(f) {
  return (f?.changes || []).find(c => PERSON_OPS.includes(c?.op)
    || ((c?.op === 'set' || c?.op === 'unset' || c?.op === 'set_if') && Array.isArray(c.path) && c.path[0] === 'verification' && (c.path[1] === 'checks' || c.path[1] === 'reconciled' || c.path.length === 1))
    // the evidence checks written raw: an answer, a status or a whole check is a person's (an agent asks with ask_check)
    || ((c?.op === 'set' || c?.op === 'unset' || c?.op === 'set_if') && Array.isArray(c.path) && c.path[0] === 'evidenceChecks')) || null;
}

/**
 * Ops that change what the review is: its question, criteria, amendments and eligibility rules. An agent's file that holds one is not
 * applied but held in .lykos/inbox/held/ until the owner accepts it in the app or at their own terminal (tools/lykos-apply.mjs --accept).
 * 2 Nov 2026: an agent withdrew the English-only criterion "on the owner's instruction", which the owner had never given.
 */
export const OWNER_OPS = Object.freeze(['set_protocol', 'set_criterion', 'add_amendment', 'set_eligibility_rules', 'adopt_scenario']);
const OWNER_PATHS = ['protocol', 'eligibilityRules'];
// a protocol scenario (protocol.scenarios, lib/scenarios.mjs) is an alternative the owner explores, not the review's protocol
const withoutScenarios = p => JSON.stringify(p && typeof p === 'object' ? { ...p, scenarios: undefined } : p ?? null);
/**
 * The change of a file only the owner may accept, or null: an owner op, or a raw set/unset into the protocol or the eligibility rules.
 * A write into protocol.scenarios is not one; a whole `protocol` written back (lykos-flow writes each top-level key a run changed) is one
 * only where it differs from `current` (the project, or a function answering it) outside the scenarios, and always when `current` is not given.
 */
export function ownerOnly(f, current) {
  let now;
  const protocolNow = () => { now ??= { s: typeof current === 'function' ? current() : current }; return now.s?.protocol; };
  return (f?.changes || []).find(c => {
    if (OWNER_OPS.includes(c?.op)) return true;
    if (c?.op === 'set_change_row_exclusions' || c?.op === 'keep_post_hoc') { now ??= { s: typeof current === 'function' ? current() : current }; return !current || governed(now.s || {}); }
    // a scale decision on a governed protocol files an amendment (lib/scales.mjs): the owner's, as add_amendment is; so is one written by a
    // raw set into synthesis.scales, and one in a file whose other changes may govern the protocol (a version, a registration)
    if (scaleWrite(c)) {
      if (!current || (f.changes || []).some(x => ['set', 'unset', 'set_if'].includes(x?.op) && Array.isArray(x.path) && ['protocol', 'protocolVersions', 'paper'].includes(x.path[0]))) return true;
      now ??= { s: typeof current === 'function' ? current() : current };
      return governed(now.s || {}) && (c.op === 'decide_scale' || c.path.length > 1 || JSON.stringify(c.value?.scales ?? null) !== JSON.stringify(now.s?.synthesis?.scales ?? null));
    }
    if (!['set', 'unset', 'set_if'].includes(c?.op) || !Array.isArray(c.path) || !OWNER_PATHS.includes(c.path[0])) return false;
    if (c.path[0] === 'protocol' && c.path[1] === 'scenarios') return false;
    if (c.path[0] === 'protocol' && c.path.length === 1 && c.op !== 'unset' && current) return withoutScenarios(c.value) !== withoutScenarios(protocolNow());
    return true;
  }) || null;
}

/** A change that decides a scale: decide_scale, or a raw set, unset or set_if into synthesis.scales (or the whole synthesis). */
export const scaleWrite = c => c?.op === 'decide_scale' || (['set', 'unset', 'set_if'].includes(c?.op) && Array.isArray(c.path) && c.path[0] === 'synthesis' && (c.path.length === 1 || c.path[1] === 'scales'));

/** Whether a parsed file is a change file, and what is wrong with it if not. */
export function checkFile(f) {
  if (!f || typeof f !== 'object' || f.kind !== KIND) return `not a change file (kind must be "${KIND}")`;
  if (!Array.isArray(f.changes) || !f.changes.length) return 'changes must be a non-empty list';
  const bad = f.changes.find(c => !CHANGE_FILE_OPS[c?.op]);
  return bad ? `unknown op ${bad?.op} (ops: ${Object.keys(CHANGE_FILE_OPS).join(', ')})` : '';
}

// What merge_records changes in a row share (their merger); any other change ends the row, since it may change what the merger read.
const merges = () => { const run = {}; return c => { if (c.op !== 'merge_records') run.merge = null; return run; }; };

/** Apply a change file to a copy, returning its state or errors. A CLI preview may consume a freshly read detached state, which
 * is discarded on success or failure. The live store and writers retain their original state for atomic writes and undo. */
export function applyChanges(state, file, { consumeForPreview = false, copyTouched = false } = {}) {
  // a section the store left on disk is an accessor on the open project (store.mjs need, plan §4.15): the copy would lack it without a word
  whole(state, 'applying a change file');
  const problem = checkFile(file);
  if (problem) return { errors: [problem] };
  // `copyTouched` (tools/lykos-apply.mjs, which reads the project fresh for each file and never changes the answer's other sections): only the
  // sections the changes read or write are copied; the others are the same objects as `state`'s (the perf audit, 30 Nov 2026: copying all
  // of Sham, 200 MB of JSON, took 0.85 s a change, and comparing the copies to find what moved 0.3 s more)
  const copy = consumeForPreview ? null : copyTouched ? touchedCopy(state) : null;
  const s = consumeForPreview ? state : copy ? copy.view : structuredClone(state);
  if (!hasValueSection(copy ? state : s)) makeValueSection(s);
  const applied = [], errors = [];
  const run = merges();
  // the ops write on the copy, so the studies the caller loaded (studiesOfOps) are loaded there too
  carryLoaded(state, s);
  // a value op reads the record ids cellAt keeps; any other op may add, remove or rename a record, so the ids are read again after it
  file.changes.forEach((c, i) => { try { applied.push(CHANGE_FILE_OPS[c.op].does(s, c, run(c))); } catch (e) { errors.push(`change ${i + 1} (${c.op}): ${e.message}`); } finally { if (!VALUE_OPS.has(c.op)) forgetRecordIds(s); } });
  // the studies whose proofs the caller loaded stay loaded in the answer (lib/cells.mjs carryLoaded)
  return errors.length ? { errors } : { state: carryLoaded(state, copy ? copy.done() : s), applied };
}

/** The studies whose proofs the changes carry into the cells they write (each op's `studies`): its entry point loads them first. */
export function studiesOfOps(s, changes) {
  const out = new Set();
  for (const c of changes || []) { let l = []; try { l = CHANGE_FILE_OPS[c?.op]?.studies?.(s, c) || []; } catch { /* the op refuses it when applied */ } for (const st of l) out.add(st); }
  return out;
}
/** Loads what a change file's carrying ops read (studiesOfOps): await it before applyChanges, applyInPlace or acceptChange. */
export const loadForChanges = (s, file) => loadProofsOf(s, studiesOfOps(s, file?.changes));

/**
 * A view of `state` whose top-level sections are copied (structuredClone) the first time anything reads one, so nothing done through the
 * view reaches `state`. `done()` answers a plain object: the copied sections, what was set or removed, and `state`'s own objects for the rest.
 */
function touchedCopy(state) {
  const out = { ...state }, copied = new Set();
  const take = k => {
    if (typeof k === 'string' && !copied.has(k) && Object.hasOwn(out, k)) { copied.add(k); const v = out[k]; if (v && typeof v === 'object') out[k] = structuredClone(v); }
  };
  const view = new Proxy(out, {
    get(t, k, r) { take(k); return Reflect.get(t, k, r); },
    getOwnPropertyDescriptor(t, k) { take(k); return Reflect.getOwnPropertyDescriptor(t, k); },
    set(t, k, v) { if (typeof k === 'string') copied.add(k); return Reflect.set(t, k, v); },
    defineProperty(t, k, d) { if (typeof k === 'string') copied.add(k); return Reflect.defineProperty(t, k, d); },
    deleteProperty(t, k) { if (typeof k === 'string') copied.add(k); return Reflect.deleteProperty(t, k); },
  });
  return { view, done: () => out };
}

/**
 * Applies a file that applyChanges has just applied without errors to `s` itself, in place: the app's store, whose proxy records which
 * parts changed, so an accepted change saves those parts only (lib/held-changes.mjs). Answers the lines.
 */
export function applyInPlace(s, file) {
  makeValueSection(s);
  const run = merges();
  return file.changes.map(c => CHANGE_FILE_OPS[c.op].does(s, c, run(c)));
}

const NOUN = { set_outcome: 'outcome', set_network: 'network', report_analysis: 'reporting decision', add_outcome: 'outcome entry', recode_outcome: 'instrument recode', propose_outcome_rows: 'outcome-row proposal', accept_outcome_rows: 'outcome-row acceptance', set_change_row_exclusions: 'outcome exclusion set', keep_post_hoc: 'post hoc set', decide_scale: 'scale decision', put_instrument: 'project scale', put_crosswalk: 'crosswalk', set_value: 'value', remove_value: 'value removal', set_prisma: 'PRISMA count', set_prisma_ipd: 'PRISMA-IPD count', set_review: 'review', set_protocol: 'protocol field', set_criterion: 'criterion', add_amendment: 'amendment',
  add_task: 'task', update_task: 'task', link_task: 'task link', order_slides: 'slide order', remove_notes: 'note removal', remove_results: 'result removal', convert_item: 'Package item', move_file: 'file move', unlink_file: 'file unlinked', attach_pdf: 'PDF', attach_supplement: 'supplement',
  screen_assessment: 'screening recommendation', screen: 'screening decision', appraise: 'appraisal answer', merge_records: 'merge', distinct_records: 'record pair', set_case: 'patient case', leave_case: 'case removal', decide_case: 'case decision', distinct_patients: 'patient pair', update_record: 'record', put_records: 'record batch', remove_records: 'record removal', set_arm_facets: 'arm\'s levels',
  fill_arm_facets: 'fill of the arms\' levels', set_overlap: 'overlap group', renumber_studies: 'study order', report_of: 'report link', not_retrieved: 'unretrieved report', set_journal: 'journal choice', set_eligibility_rules: 'eligibility rule set', put_value: 'value', add_note: 'note', set_if: 'field', settle_value: 'value decision', set_item_text: 'item text', log_search: 'search run', update_search: 'search run', register_output: 'cited output', put_run: 'analysis run', set_manuscript_text: 'manuscript text', set_manuscript_check: 'manuscript number check', set_manuscript_pages: 'manuscript page map', save_output: 'output', set_scenario: 'scenario', assign_run: 'scenario run', adopt_scenario: 'scenario adoption',
  set_verification_lists: 'verification list set', set_list_people: 'list\'s people', person_check: 'person check', remove_person_check: 'check removal', ask_check: 'evidence check', add_check_evidence: 'evidence addition', withdraw_check: 'check withdrawal', answer_check: 'check answer', reconcile_check: 'reconciliation',
  set_rob_readers: 'risk-of-bias readers', record_instruction: 'model instruction', record_model_run: 'model run', set: 'field', unset: 'field removal' };
const plural = (n, w) => (n === 1 ? w : /'s levels$/.test(w) ? w.replace(/'s levels$/, 's\' levels') : /y$/.test(w) ? `${w.slice(0, -1)}ies` : `${w}s`);
/**
 * What a change file does, for its card and its record: its own `what` (or `label`, `title`), else its ops counted ("Changing 12 values and
 * 3 screening decisions"). Before (28 Oct 2026) a file without `what` showed "Applying: Change file 1".
 */
export function changeFileWhat(f) {
  const own = str(f?.what || f?.label || f?.title).trim();
  if (own) return own;
  const counts = new Map();
  for (const c of f?.changes || []) { const k = NOUN[c?.op] || 'change'; counts.set(k, (counts.get(k) || 0) + 1); }
  const parts = [...counts].map(([w, n]) => `${n} ${plural(n, w)}`);
  return parts.length ? `Changing ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]}` : 'Changing the project';
}

/** The ops as one text, for an agent: `node tools/lykos-apply.mjs --ops`. */
export const opsText = () => Object.entries(CHANGE_FILE_OPS).map(([n, o]) => `${n} ${o.doc}`).join('\n');
