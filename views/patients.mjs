// Patient data: one row per patient, each attributed to the report it came from.
//
// Named for what it holds rather than for the PRISMA-IPD term "participants",
// which beside Protocol and Screening reads as though it meant the review's own
// people.
import { lib_patient_derived$isDerivedColumn as isDerivedColumn, lib_patient_derived$withDerived as withDerived } from "../boot.mjs";
import { views_registry$REGISTRY as REGISTRY } from "../boot.mjs";
import { parsePatients } from '../lib/helpers.mjs';
import { unchecked, checkedStamp } from '../lib/progress.mjs';
import { lib_model_settings$modelFor as modelFor } from "../boot.mjs";
import { lib_dialog$askText as askText, lib_dialog$ask as ask, lib_dialog$confirmAsk as confirmAsk } from "../boot.mjs";
import { lib_html$proposalBox as proposalBox, lib_html$esc as esc, lib_html$emptyState as emptyState } from "../boot.mjs";
import { lib_text$shownLabel as shownLabel } from "../boot.mjs";
import { store$get as get, store$update as update, store$withSections as withSections, store$projectGeneration as projectGeneration } from "../boot.mjs";
import { lib_screen$studies as studies } from "../boot.mjs";
import { lib_icons$icon as icon } from "../boot.mjs";
import { downloadCsv } from '../lib/figure.mjs';
import { lib_paging$pageOf as pageOf, lib_paging$pager as pager, lib_paging$wirePager as wirePager } from "../boot.mjs";
import { recordPicker, wireRecordPicker, askRecord } from '../lib/record-picker.mjs';
import { hasDocument } from '../lib/study-navigation.mjs';
import { lib_menu$showMenu as showMenu } from "../boot.mjs";
import { checkFor } from '../lib/evidence-checks.mjs';
import { lib_ui_actions$uiBar as uiBar, lib_ui_actions$uiNotice as uiNotice, lib_ui_actions$uiRowEnd as uiRowEnd, lib_ui_actions$uiGroup as uiGroup } from "../boot.mjs";
import { lib_ui_components$tableRegion as tableRegion, lib_ui_components$pagedTable as pagedTable, lib_ui_components$disclosure as disclosure } from "../boot.mjs";
import { lib_dates$num as num, lib_dates$plural as plural } from "../boot.mjs";
import { lib_ipd$$ns as ipd } from "../boot.mjs";
import { flowPanel, wireFlow } from './patients-flow.mjs';
import * as review from './patient-review.mjs';
import { ipdListFromRows, looksLikeIpdList, applyIpdList } from '../lib/ipd-import.mjs';
import { mergePlan, applyMerge, mergeReport } from '../lib/ipd-merge.mjs';
import { readXlsx } from '../lib/xlsx-read.mjs';
import { writeDelimited } from '../lib/spreadsheet.mjs';
import { headerRow } from '../lib/folder-map.mjs';
import { patientDataset, PATIENT_SOURCE } from '../lib/dataset-analysis-core.mjs';
import { startDeidentify } from './dataset-manage.mjs';
import { checkPatientReadiness } from './datasets.mjs';
import { lib_research_types$isPrimaryType as isPrimaryType } from "../boot.mjs";
import { lib_workflow$researchType as researchType } from "../boot.mjs";
import { exclusionPreview, wireExclusionPreview } from '../lib/scientific-exclusions.mjs';
import { lib_projects$activeFolder as activeFolder } from "../boot.mjs";
import { locateInFolder, recordImport, untrackedNote } from '../lib/adoption.mjs';
import { recordsById } from '../lib/record-index.mjs';
import { patientCellProof, CELL_STATUS, CELL_ORDER } from '../lib/patient-proof.mjs';
import { casesPanel, caseItems, wireCases, joinRows, likesOf, likePairHtml } from './patient-cases-panel.mjs';
import { lib_patient_cases$hasCases as hasCases, lib_patient_cases$casesOf as casesOf, lib_patient_cases$caseRowsOf as caseRowsOf } from "../boot.mjs";

import { lib_cells$updatePatients as updatePatients, lib_cells$reportedReader as reportedReader, lib_cells$loadProofs as loadProofs, lib_cells$patientEvidence as patientEvidence } from "../boot.mjs";
import { lib_search_ranking$hasText as hasText } from "../boot.mjs";
import { ownCaseTest, ownCases, OUR_CASE } from '../lib/own-cases.mjs';
import { renderOwnCases } from './own-cases.mjs';
export const usesDocument = true;
export const meta = { title: 'Patient data',
  icon: 'patients' };
export const count = (...a) => REGISTRY.patients.count(...a);
export function assistContext() {
  const s = get(); const rows = ipd.participants();
  const cols = Object.keys(rows[0] || s.patientSchema || {}).slice(0, 20);
  return `Patient data: ${rows.length} participants${filter ? `, filter "${filter}"` : ''}; columns ${cols.join(', ') || 'none'}`;
}

/**
 * A CSV, or a workbook: a review's master list (patients with the review's own include/exclude on every row) is read as such and confirmed;
 * any other sheet with a patient in each row is read by its column names.
 */
async function importPatientFile(file) {
  if (!/\.xlsx$/i.test(file.name)) {
    const text = await file.text(), merged = await mergeFile(file.name, csvTable(text));
    if (merged) return merged;
    const { added, columns } = ipd.fromCsv(text); return `${added} patients${columns ? `, ${columns} new columns` : ''}`;
  }
  const wb = await readXlsx(new Uint8Array(await file.arrayBuffer()));
  const sheet = wb.sheets.find(x => looksLikeIpdList(headerRow(x.rows).cells)) || wb.sheets[0];
  const { index, cells } = headerRow(sheet.rows);
  if (index < 0) return 'No header row';
  if (looksLikeIpdList(cells)) {
    // The chooser gives a name, not a path: a file that is in the project folder is recorded under its path there, so its changes can be tracked (plan §4.15d).
    const folder = activeFolder(), at = folder ? await locateInFolder(folder, file).catch(() => null) : null;
    const plan = ipdListFromRows(sheet.rows, { file: at || file.name, sheet: sheet.name });
    if (!plan.ok) return `Could not read it: ${plan.reason}`;
    const c = plan.counts;
    if (!await confirmAsk(`Import ${file.name}?`, { detail: `Sheet ${sheet.name}: ${c.patients} patients from ${c.included} reports${c.institutional ? ' and the institutional case' : ''}, and a decision on ${c.reports} reports (${c.included} include, ${c.excluded} exclude). Decisions already made are left as they are.${plan.notes.length ? ` Not read: ${plan.notes.join('; ')}.` : ''}`, confirm: 'Import' })) return 'Cancelled';
    let r; await withSections('scenarioPapers', () => update(st => { r = applyIpdList(st, plan); return st; }));
    const kept = at ? await recordImport(folder, r.adoption) : null;
    const note = at ? (kept?.ok ? '' : 'The adoption record could not be written, so changes to the file are not tracked') : untrackedNote(folder);
    return `${r.patients} patients, ${r.records.created} new records, ${r.decisions.included + r.decisions.excluded} decisions${note ? `. ${note}` : ''}`;
  }
  const merged = await mergeFile(file.name, { header: cells, rows: sheet.rows.slice(index + 1) });
  if (merged) return merged;
  const { added, columns } = ipd.fromCsv(writeDelimited(sheet.rows.slice(index), {}));
  return `${added} patients${columns ? `, ${columns} new columns` : ''}`;
}

const csvTable = text => { const rows = ipd.parseCsv(text); return { header: rows[0] || [], rows: rows.slice(1) }; };
/**
 * A table with an IPD id column adds fields to the patients it names (lib/ipd-merge.mjs) instead of adding patients: empty cells are
 * filled, and a cell that already holds another value is listed and changed only when the person takes the table's values. Null when the
 * table has no such column.
 */
async function mergeFile(name, table) {
  const plan = mergePlan(get(), table);
  if (!plan.ok || !plan.matched) return null;   // an id column of new patients is a list of patients, read as before
  const lines = mergeReport(plan), c = plan.counts;
  if (!await confirmAsk(`Add fields from ${name}?`, { detail: lines.slice(0, 12).join(' ') + (lines.length > 12 ? ` And ${lines.length - 12} more.` : ''), confirm: 'Add fields' })) return 'Cancelled';
  const conflicts = plan.changes.filter(x => x.kind === 'conflict');
  const take = conflicts.length && await confirmAsk(`Replace ${conflicts.length} values with the table's?`, { detail: conflicts.slice(0, 10).map(x => `${x.label}, ${x.name}: "${x.from}" becomes "${x.to}".`).join(' '), confirm: 'Replace', danger: true })
    ? new Set(conflicts.map(x => `${x.patient}|${x.column}`)) : new Set();
  let r; update(st => { r = applyMerge(st, plan, { take }); return st; });
  return `${r.added + r.taken} cells in ${r.patients} patients${r.columns ? `, ${r.columns} new columns` : ''}${r.conflictsLeft ? `, ${r.conflictsLeft} conflicts kept as they were` : ''}${c.unmatched ? `, ${c.unmatched} rows without a patient` : ''}`;
}

let listPage = 1, filter = '', pageGeneration = -1;
// The table's filter (owner, 6 Dec 2026: "instead of this all 109 thing put a proper filter"): Filter lists the typed fields (the analysis's
// group column first, the groups the old picker held, then each category and yes-or-no column), each value with its count; several values of
// a field are any of them, several fields are all of them. Look-alikes (the rows of the look-alike pairs, compared side by side in Details)
// and Our case are filters of their own. The active ones are a row of buttons under the tools, each removing its filter, and Clear filters.
let facets = {};   // column id -> Set of value keys; 'likes' and 'own' -> true
const groupColumn = cols => { const c = cols.find(x => x.role === 'group'); return c?.type === 'category' && (c.levels || []).length ? c : null; };
const isYes = v => v === true || v === 1 || /^(1|yes|true)$/i.test(String(v ?? '').trim());
const isNo = v => v === false || v === 0 || /^(0|no|false)$/i.test(String(v ?? '').trim());
/** A cell's value as a filter key: '' when empty, '1' or '0' for yes or no, else the stored value. */
function valueKey(c, v) {
  if (v == null || String(v).trim() === '') return '';
  if (c.type === 'boolean') return isYes(v) ? '1' : isNo(v) ? '0' : String(v);
  return String(v);
}
const valueLabel = (c, k) => k === '' ? 'Empty' : c.type === 'boolean' ? (k === '1' ? 'Yes' : k === '0' ? 'No' : k) : k;
/** The fields Filter offers: typed fields only (fixed categories, yes or no), the group column first. */
function filterFields(cols) {
  const g = groupColumn(cols);
  const typed = cols.filter(c => c !== g && c.id !== 'label' && c.id !== 'study_id' && (c.type === 'boolean' || (c.type === 'category' && (c.levels || []).length)));
  return g ? [g, ...typed] : typed;
}
const facetCount = () => Object.entries(facets).filter(([, v]) => v === true || v?.size).length;
/** The test of every active filter but `skip`'s, for the rows of `cols`. */
function facetTest(cols, skip = null) {
  const byId = new Map(cols.map(c => [c.id, c])), tests = [];
  for (const [k, v] of Object.entries(facets)) {
    if (k === skip) continue;
    if (k === 'likes' && v === true) { const ids = new Set(likesOf(get(), cols).flatMap(p => p.rows.map(String))); tests.push(p => ids.has(String(p.id))); }
    else if (k === 'own' && v === true) { const own = ownCaseTest(get()); tests.push(p => own(p)); }
    else if (v?.size && byId.has(k)) { const c = byId.get(k); tests.push(p => v.has(valueKey(c, p[c.id]))); }
  }
  return p => tests.every(t => t(p));
}
/** A field's values with their counts among the rows the other filters leave, the values chosen first kept even at no row. */
function valuesOf(c, rows) {
  const n = new Map();
  for (const k of [...(c.type === 'boolean' ? ['1', '0'] : c.levels || [])]) n.set(String(k), 0);
  for (const p of rows) { const k = valueKey(c, p[c.id]); n.set(k, (n.get(k) || 0) + 1); }
  const chosen = facets[c.id] instanceof Set ? facets[c.id] : new Set();
  return [...n].filter(([k, x]) => x || chosen.has(k)).sort((a, b) => (a[0] === '') - (b[0] === '')).map(([key, count]) => ({ key, count, label: valueLabel(c, key) }));
}
/** The active filters as buttons that each remove one: "Strategy: GTR alone, Incomplete + RT", "Look-alikes". */
function facetChips(cols) {
  const byId = new Map(cols.map(c => [c.id, c])), out = [];
  for (const [k, v] of Object.entries(facets)) {
    if (k === 'likes' && v === true) out.push({ key: k, label: 'Look-alikes' });
    else if (k === 'own' && v === true) out.push({ key: k, label: OUR_CASE });
    else if (v?.size && byId.has(k)) { const c = byId.get(k); out.push({ key: k, label: `${c.name}: ${[...v].map(x => valueLabel(c, x)).join(', ')}` }); }
  }
  return out;
}
// The rows a result read (views/dataset-result-tables.mjs): the table shows those alone, named, until Show all patients
let only = null;   // { ids: Set of participant ids, label }
/** Shows only the participants `ids` (a result's patients), named by `label`; the filter still narrows them. */
export function showOnly(ids, label) { sync(); facets = {}; only = { ids: new Set((ids || []).map(String)), label: String(label || '') }; listPage = 1; filter = ''; }
let revealId = null, revealCol = null;
/** Search's patient (lib/palette-patients.mjs): the table opens at the row `id`'s page, its case open, the row focused once drawn. */
/** Patient data at row `id`. `keep`: a return to where the person was (Back from a study's page) keeps the filter and the list they had. */
/** `column`: the cell of that row to bring into view and focus (Our cases opens a field so). */
export function reveal(id, { keep = false, column = null } = {}) { sync(); review.setReviewTab('patients'); if (!keep) { only = null; filter = ''; facets = {}; } revealId = id == null ? null : String(id); revealCol = revealId && column ? String(column) : null; }
let exclusionPage = 1, exclusionOwner = null, exclusionsOpen = false;
/** Arrival from Needs attention (lib/arrive.mjs): patients missing a time or an event are the Not analysable list, opened. */
export function arrive(a) {
  if (a?.kind === 'missing-time') { exclusionOwner = projectGeneration(); exclusionsOpen = true; exclusionPage = 1; }
  if (['possible-duplicates', 'reports-disagree', 'filled-from-report'].includes(a?.kind)) casesOpen = true;   // Patients in several reports, open
  return false;
}

// The row (and cell) last clicked or focused, for model actions
// (lib/aid.mjs). It outlives renders, so an action chosen after the click
// still acts on it.
let focused = null;   // { id, col? }
let patientPeek = null;   // the patient whose name was pressed: Details shows the patient (v1 plan, "Patients list"), not its paper
// Look-alikes view: the focused row's pairs in Details, side by side, with Same patient and Two patients (the panel's own section)
function likeSections(ctx) {
  if (facets.likes !== true || !focused) return [];
  const cols = ipd.columns(), pairs = likesOf(get(), cols).filter(p => p.rows.some(r => String(r) === String(focused.id)));
  return pairs.map(p => ({ title: 'Look-alike', html: likePairHtml(get(), p, cols),
    wire: panel => wireCases(panel, () => { ctx.rerender?.(); ctx.refreshDetails?.(); }, ctx.say) }));
}
export function focus() {
  if (!focused) return null;
  const p = ipd.participants().find(x => x.id === focused.id);
  if (!p) return null;
  const cols = ipd.columns();
  const c = focused.col ? cols.find(x => x.id === focused.col) : null;
  // while a proof mark's details are shown, they are the Details pane's head, not the row's study (its Source line and Open PDF lead there)
  return { kind: 'patient', participantId: p.id, columnId: c?.id, paperId: proofPeek || patientPeek || facets.likes === true ? undefined : p.study_id || undefined,
    label: `${p.label || p.id} (row ${p.id})`, detail: c ? `${c.name}: ${p[c.id] ?? 'empty'}` : '',
    text: cols.map(x => `${x.name}: ${p[x.id] ?? ''}`).join('; ') };
}

/** A new project, or the same one reloaded: the page starts again at the first page with no filter. page() and render() both call it. */
function sync() {
  if (pageGeneration === projectGeneration()) return;
  pageGeneration = projectGeneration(); facets = {}; selecting = false; picked.clear(); lastPick = null; colWin = null; listPage = 1; filter = ''; only = null; pendingRows = null; pendingSource = ''; focused = null; patientPeek = null; review.resetReview();
}

/** The title bar's count slot (ch): wide enough for "120 of 650 analyzable", so the switch beside it does not sit far off. */
export const STATUS_CH = 24;
/**
 * The count beside the title, said once: "109 patients" when every row can be analyzed, "100 of 109 analyzable" when some cannot,
 * "12 of 109 shown" while filtered. A part that does not fit the slot goes.
 */
export function statusText(shown, all, usable, filtered = shown !== all) {
  const full = filtered ? `${num(shown)} of ${num(all)} shown` : usable === all ? plural(all, 'patient') : `${num(usable)} of ${num(all)} analyzable`;
  return full.length <= STATUS_CH ? full : filtered ? `${num(shown)} of ${num(all)}` : num(shown);
}

/**
 * The title bar (lib/topbar.mjs), from plain values: the page of patient data shown, as a picker of the five (Patients, Intake, Proposed,
 * Report, Rules: the Library's collections and Extraction's tables are chosen the same way), the patients' count, Add patient; importing,
 * exporting, a de-identified copy and reading a pasted table are its More. The bar has one shape on every page (the count and Add patient
 * are the patient table's, which every page is about), so choosing a page moves nothing in it. `tab` is the page shown.
 */
export function pageSpec({ tab = 'patients', status = '', reviewing = false, readiness = false, back = null } = {}, run = {}) {
  const on = f => run[f] || (() => {});
  const name = (review.PAGES.find(([k]) => k === tab) || review.PAGES[0])[1];
  // rows read from text are reviewed before anything else, so the picker waits until they are added or discarded
  return { title: reviewing ? 'Patient data' : name, ...(reviewing ? {} : { titleMenu: on('pick') }),
    // the Report opened from Extraction's earlier runs goes back there
    ...(back && !reviewing ? { back: { label: back.label, run: on('back') } } : {}),
    ...(status ? { status: { text: status, ch: STATUS_CH } } : {}),
    // secondary, not the primary: a primary never loses its words, and the bar must fit a 320 px window
    actions: reviewing ? [] : [{ id: 'add', label: 'Add patient', icon: 'plus', run: on('add') }],
    // More, by what each does to the table (owner, 6 Dec 2026, "some of them might be outdated"): patients in (a file, pasted text), patients
    // out (the table as CSV, a de-identified copy made on Datasets), joining rows, and the analysis check
    overflow: [
      { id: 'pt-import', label: 'Import file…', run: on('import') },
      { id: 'pt-parse', label: 'Paste patient data…', run: on('parse') },
      '-',
      { id: 'pt-export', label: 'Export', run: on('export') },
      // a de-identified copy goes to Datasets, where its page asks what to remove; the patient table itself is not changed
      { id: 'pt-deidentify', label: 'De-identify…', run: on('deidentify') },
      // joining patients starts from a selection of rows; here it starts one (the rows' boxes and the selection bar)
      ...(reviewing ? [] : ['-', { id: 'pt-join', label: 'Join patients…', run: on('join') }]),
      // the patient table's analysis is on Datasets: checked there, its verdict in Details (views/analysis-readiness.mjs)
      ...(readiness ? ['-', { id: 'pt-readiness', label: 'Check readiness for analysis', run: on('readiness') }] : [])] };
}

export function page(rerender) {
  sync();
  const tab = review.reviewTab(), cols = ipd.columns();
  const shown = pendingRows ? null : listModel(cols);
  const from = review.reportFrom();
  return pageSpec({ tab, reviewing: !!pendingRows, readiness: !!patientDataset(), back: from === 'extraction' ? { label: 'Back to Extraction' } : null, status: tab === 'own' ? plural(ownCases(get()).length, 'patient') : shown ? statusText(shown.matched.length, shown.all.length, ipd.survivalRows().rows.length, !!filter || facetCount() > 0) : '' }, {
    back: () => { review.leaveReport(); shownCtx?.go?.('extraction'); },
    pick: at => showMenu(at, review.pagesShown(get(), tab).map(([key, label]) => ({ label, checked: key === tab, run: () => { review.setReviewTab(key); rerender(); } }))),
    add: () => {
      // The row is appended, so it lives on the last page of the table; a filter would hide a blank row entirely. Go where the row is and put the caret in it.
      review.setReviewTab('patients');
      const id = ipd.addParticipant(get().papers[0]?.id ?? null);
      filter = ''; listPage = Number.MAX_SAFE_INTEGER;
      rerender();
      const cell = document.querySelector(`table.ipd tr[data-row="${CSS.escape(id)}"] .ipd-cell`);
      if (cell) { cell.scrollIntoView({ block: 'center' }); openCell(cell); }
    },
    import: () => {
      const i = document.createElement('input');
      i.type = 'file'; i.accept = '.csv,.txt,.xlsx';
      i.onchange = async () => {
        if (!i.files[0]) return;
        try { rerender(await importPatientFile(i.files[0])); } catch (err) { rerender(String(err.message || err).slice(0, 80)); }
      };
      i.click();
    },
    export: () => downloadCsv(ipd.toCsv(), 'patients.csv'),
    join: () => {
      if (review.reviewTab() !== 'patients') { review.setReviewTab('patients'); selecting = true; rerender(); return; }
      const el = document.getElementById('ipd-body')?.parentElement;
      if (el && shownCtx) startJoin(el, shownCtx); else { selecting = true; rerender(); }
    },
    readiness: () => { if (shownCtx) checkPatientReadiness(shownCtx); },
    // a de-identified copy is made on Datasets, on a page of its own; the patient table itself is not changed
    deidentify: () => { if (!patientDataset()) { rerender('No patients'); return; } startDeidentify(PATIENT_SOURCE); shownCtx?.go?.('datasets'); },
    parse: async () => {
      const generation = projectGeneration();
      const text = await askText('Paste patient data', { placeholder: 'A table or paragraph from the paper', confirm: 'Read' });
      if (!text?.trim() || generation !== projectGeneration()) return;
      rerender('Reading');
      try {
        const rows = await parsePatients(text, ipd.columns(), modelFor('extract'));
        if (generation !== projectGeneration()) return;
        if (!rows.length) { rerender('No patients found in the text'); return; }
        pendingRows = rows; pendingPage = 1;
        const state = get(), included = state.papers.find(p => (state.fulltext?.[p.id] || state.screening?.[p.id])?.decision === 'include');
        pendingStudy = (included || state.papers[0])?.id || ''; pendingSource = rows.source === 'table' ? 'table' : modelFor('extract').model;
        rerender(`${rows.length} rows to review`);
      } catch (err) { rerender(err.message.slice(0, 80)); }
    },
  });
}

// The rows as a model and as markup, so the filter can redraw the table body
// and pager in place instead of the whole view on every keystroke.
const FILTER_DELAY = 120;
let filterTimer = 0, analysable = 0;
function listModel(cols) {
  const all = ipd.participants();
  // a participant's study is one of the included studies (all records before screening): a select of every record drew 26,000 options a row
  const byId = recordsById(get());
  const labelOf = id => byId.get(id)?.label ?? id ?? '';
  const test = facetCount() ? facetTest(cols) : null;
  const base = only ? all.filter(p => only.ids.has(String(p.id))) : test ? all.filter(test) : all;
  // an own case is found by its mark too ("our case")
  const own = ownCaseTest(get());
  const rows = filter
    ? base.filter(p => hasText([labelOf(p.study_id), own(p) ? OUR_CASE : '', shownLabel(p.label), ...cols.map(c => p[c.id])].join(' '), filter))
    : base;
  // one line per person: a Confirmed case's reports are one line, opened to show them (row 94 c); a line is matched when any report is
  const matched = linesOf(rows), lines = rows === all ? matched : linesOf(all);
  if (revealId) {
    const at = matched.findIndex(l => String(l.id) === revealId || l.kase?.members.some(m => String(m.id) === revealId));
    if (at >= 0) { listPage = Math.floor(at / 25) + 1; if (matched[at].kase) openCases.add(matched[at].kase.id); }
  }
  const view = pageOf(matched, listPage, 25);
  listPage = view.page;
  return { all: lines, labelOf, matched, view, rows };
}
// The open case lines, by case id: kept across redraws and pages; a case that ends is dropped from it at the next draw.
const openCases = new Set();
// Selected rows (owner, 6 Dec 2026: "instead of putting the join patients there always just make the patients selectable"): each row's box
// shows while pointed at, focused or while any row is selected; ticking moves nothing (no redraw). The selection bar takes the tools' place
// with the count and what a selection can do: Join patients for two or more (one patient reported in several papers, row 94 c).
// `selecting`: the boxes and the bar shown with nothing selected yet (More › Join patients…).
let selecting = false, lastPick = null;
const picked = new Set();
let shownRows = [];   // the rows the filter leaves, on every page: Select all selects them
/** Why the picked rows cannot be joined, or '' : two or more rows, no two of one report, at most one case among them. */
function joinProblem(rows = ipd.participants()) {
  const pick = rows.filter(r => picked.has(String(r.id)));
  if (pick.length < 2) return 'Select two or more patients';
  const studies = pick.map(r => String(r.study_id ?? ''));
  if (new Set(studies).size < studies.length) return 'Two patients of one report';
  if (new Set(pick.map(r => r.case).filter(c => c != null && c !== '')).size > 1) return 'Already in two patients';
  return '';
}
/** The rows as lines: a row, or { kase, row: the case row the analyses read, members: its report rows } at its first member's place. */
function linesOf(rows) {
  const s = get();
  if (!hasCases(s)) return rows;
  const counted = casesOf(s).filter(c => c.counted);
  if (!counted.length) return rows;
  const byRow = new Map(), caseRow = new Map(caseRowsOf(s).map(r => [String(r.id), r]));
  for (const c of counted) for (const m of c.members) byRow.set(String(m.id), c);
  const seen = new Set(), out = [];
  for (const r of rows) {
    const k = byRow.get(String(r.id));
    if (!k) { out.push(r); continue; }
    if (seen.has(k.id)) continue;
    seen.add(k.id);
    const ids = new Set(k.members.map(m => String(m.id)));
    out.push({ kase: k, row: caseRow.get(String(k.id)) || k.source, members: ipd.participants().filter(p => ids.has(String(p.id))) });
  }
  for (const id of openCases) if (!seen.has(id) && !counted.some(c => c.id === id)) openCases.delete(id);
  return out;
}
const pagerHtml = (view, matched) => pager({ id: 'ipd-pager', page: view.page, pages: view.pages, total: matched.length, label: 'patients', size: 25 });
// The table shows the columns not hidden in Columns (In table); the filter still reads them all. The patient's name (label) is the first
// column's, beside nothing that repeats it: one Patient column whose button names the patient and picks its study (owner review, 4 Dec
// 2026: Record "Feng 2025" beside Patient "Feng 2025 · case 1" on every row). Renamed from the row's More.
/** The first column's words: the patient's name, else its study's with the case, else its row id; never a record's raw id when the record has a name. */
const patientName = (p, byId) => { const r = byId.get(p.study_id); return shownLabel(p.label || (r ? `${r.label || r.title || r.id}${p.case_no ? `, case ${p.case_no}` : ''}` : '') || p.study_id || p.id); };
const inTable = cols => cols.filter(c => !c.hidden && c.id !== 'label');
// The proof checker's state (lib/proof-state.mjs, read lazily: the view must not pull the reader into the startup graph), and a cell's
// mark from it: a fixed slot beside the control, empty until the state is read, so nothing moves when it arrives (4 Dec 2026). The mark is
// the machine's reading of the paper; "Mark checked" is the person's own sign-off and stays apart.
let proofReader = null, proofNow = null, proofHeld = null;
function loadProof(onChange) {
  if (proofHeld) { proofNow = proofHeld; return; }
  if (!proofReader) proofReader = import('../lib/proof-state.mjs').catch(() => null);
  proofReader.then(m => { if (!m) return; const st = m.proofState(() => { proofNow = m.proofState(); onChange(); }); if (st !== proofNow) { proofNow = st; if (st) onChange(); } });
}
function proofMark(p, c, byId) {
  const pr = proofNow?.patients ? patientCellProof(proofNow, p, c.id) : null;
  if (!pr || !pr.mark) return '<span class="ipd-proof" aria-hidden="true"></span>';
  const tip = `${pr.label}${pr.why ? `: ${pr.why}` : ''}${pr.page ? ` (p. ${pr.page})` : ''}`;
  // a mark of a row with a paper opens that paper at the cell's quote (5 Dec 2026: from Patient data the paper could not be opened at all)
  // a press shows the cell's proof in Details, with Open PDF there (5 Dec 2026, Başar: "it should open a proof check details thing in right
  // pane not full pdf"); the PDF opens only from that pane
  return `<button type="button" class="ipd-proof" data-proof="${pr.key}" data-proof-cell="${esc(c.id)}" aria-label="${esc(`${tip}. Proof details`)}" title="${esc(tip)}">${icon(pr.icon, { size: 12 })}</button>`;
}
/** Tests only: the checker's state as read from a folder (a headless shell on app storage has none). */
export const _proofForTest = st => { proofHeld = proofNow = st; };
// The cell whose proof Details shows: { id, column, e } (e: its first evidence entry with a quote, else its first), set by a press on a mark.
let proofPeek = null;
async function peekProof(p, column, ctx) {
  let e = null;
  try {
    await withSections(['cellProofs'], () => null);
    const st = get(); await loadProofs(st, p.study_id);
    const all = patientEvidence(st, p.id, column).filter(x => x && typeof x === 'object');
    e = all.find(x => String(x.quote ?? '').trim()) || all[0] || null;
  } catch { e = null; }
  proofPeek = { id: p.id, column, e };
  ctx.openDetails?.(); ctx.refreshDetails?.();
}
/** Details for a pressed proof mark: the cell, its status, the quote with its page and paper, the rule a coded value came from, the person's
 * check, Open PDF, and what each mark means. Built from the stored values alone. */
export function inspect(ctx) {
  if (!proofPeek && patientPeek) { const sec = patientSection(ctx); if (sec) return [sec]; }
  if (!proofPeek) return likeSections(ctx);
  const p = ipd.participants().find(x => String(x.id) === String(proofPeek.id));
  const c = p && ipd.columns().find(x => x.id === proofPeek.column);
  if (!p || !c) { proofPeek = null; return []; }
  const byId = recordsById(get()), e = proofPeek.e || {};
  const pr = proofNow?.patients ? patientCellProof(proofNow, p, c.id) : null;
  const paperId = (e.doc_id && paperOf(e.doc_id) ? e.doc_id : null) || p.study_id;
  const paper = paperId ? byId.get(paperId) || paperOf(paperId) : null;
  const page = Number(e.page || pr?.page) || 0, quote = String(e.quote ?? '').trim(), rule = String(e.rule ?? '').trim();
  const mark = st => `${st.icon ? `${icon(st.icon, { size: 12 })} ` : ''}${esc(st.label)}`;
  const rows = [
    ['Patient', esc(patientName(p, byId))],
    ['Field', esc(c.name || c.id)],
    ['Value', esc(String(p[c.id] ?? ''))],
    ['Status', pr ? mark(pr) : 'Not checked'],
    ...(pr?.why ? [['Reason', esc(pr.why)]] : []),
    ...(rule ? [['Rule', esc(rule)]] : []),
    ...(paper ? [['Source', esc(paper.label || paper.title || paper.id)]] : []),
    ...(page ? [['Page', String(page)]] : []),
    ['Checked by a person', p.checkedBy ? esc(String(p.checkedBy)) : 'No'],
  ];
  const legend = CELL_ORDER.filter(k => CELL_STATUS[k].icon).map(k => `<dt>${icon(CELL_STATUS[k].icon, { size: 12 })}</dt><dd>${esc(CELL_STATUS[k].label)}</dd>`).join('');
  const foot = paper ? uiBar({ kind: 'foot', label: 'Proof', id: 'ipd-proof-actions', actions: [{ id: 'ipd-proof-pdf', label: 'Open PDF', icon: 'file-pdf' }] }) : '';
  return [{ title: 'Proof check', html: `<dl class="props">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>
    ${quote ? `<p class="rd-quote">${esc(quote)}</p>` : ''}${foot}
    ${disclosure({ id: 'ipd-proof-marks', title: 'Marks', body: `<dl class="props">${legend}</dl>` })}`,
  wire: panel => {
    const b = panel?.querySelector('#ipd-proof-pdf');
    if (b) b.onclick = () => openCellQuote(p, c.id, ctx).catch(err => ctx.say?.(`Not opened: ${err.message}`));
  } }];
}
/**
 * Details for a patient whose name was pressed (v1 plan, "Patients list"): every column's value with its proof mark (a mark opens its proof
 * check), then the reports that hold the patient under Reported in, each opening its paper's details; Open PDF opens the first report's PDF.
 * Built from the stored values alone.
 */
function patientSection(ctx) {
  const p = ipd.participants().find(x => String(x.id) === String(patientPeek));
  if (!p) { patientPeek = null; return null; }
  const byId = recordsById(get()), cols = ipd.columns(), papers = papersOfRow(p);
  const mark = c => { const pr = proofNow?.patients ? patientCellProof(proofNow, p, c.id) : null;
    return pr?.icon ? `<button type="button" class="ipd-proof" data-peek-proof="${esc(c.id)}" title="${esc(pr.label)}" aria-label="${esc(`${pr.label}: ${c.name || c.id}`)}">${icon(pr.icon, { size: 12 })}</button>` : ''; };
  // the filled columns (the name is the section's title), then how many are empty
  const shown = cols.filter(c => c.id !== 'label' && String(p[c.id] ?? '').trim()), empty = cols.filter(c => c.id !== 'label').length - shown.length;
  const rows = shown.map(c => { const v = String(p[c.id]).trim();
    return `<dt>${esc(c.name || c.id)}</dt><dd>${esc(v)}${c.unit && /^-?\d+(\.\d+)?$/.test(v) ? ` ${esc(c.unit)}` : ''} ${mark(c)}</dd>`; }).join('')
    + (empty ? `<dt>Empty</dt><dd><span class="meta">${esc(plural(empty, 'column'))}</span></dd>` : '');
  const reported = papers.length ? papers.map((x, i) => `<button type="button" class="ui-link" id="ipd-reported-${i}" data-reported-in="${esc(x.id)}">${esc(x.label || x.title || x.id)}</button>`).join('<br>') : '<span class="meta">No report</span>';
  const foot = papers[0] ? uiBar({ kind: 'foot', label: 'Patient', id: 'ipd-patient-actions', actions: [{ id: 'ipd-patient-pdf', label: 'Open PDF', icon: 'file-pdf' }] }) : '';
  return { title: patientName(p, byId), html: `<dl class="props">${rows}</dl><dl class="props"><dt>Reported in</dt><dd>${reported}</dd></dl>${foot}`,
    wire: panel => {
      panel?.querySelectorAll('[data-reported-in]').forEach(b => b.onclick = () => openPaper(b.dataset.reportedIn, false));
      panel?.querySelectorAll('[data-peek-proof]').forEach(b => b.onclick = () => peekProof(p, b.dataset.peekProof, ctx));
      const pdf = panel?.querySelector('#ipd-patient-pdf'); if (pdf && papers[0]) pdf.onclick = () => openPaper(papers[0].id);
    } };
}
// Opening a patient's paper (5 Dec 2026, Başar: "from the patients page i cannot open the paper"): its details pane, or its PDF (else the
// details); the shell's own study opener (app.mjs, lykos:open-study) decides, as every other table's study names do.
const paperOf = id => (get().papers || []).find(x => x.id === id);
function openPaper(id, pdf = true) {
  if (paperOf(id)) document.dispatchEvent(new CustomEvent('lykos:open-study', { detail: { id, ...(pdf ? { pdf: true } : {}) } }));
}
/** The papers that report a row's patient: its own study first, then the other reports of the same patient (a joined case). */
function papersOfRow(p) {
  const out = [], seen = new Set(), add = id => { if (id && !seen.has(String(id)) && paperOf(id)) { seen.add(String(id)); out.push(paperOf(id)); } };
  add(p.study_id);
  const kase = casesOf(get()).find(k => k.members.some(m => String(m.id) === String(p.id)));
  if (kase) for (const m of kase.members) add(ipd.participants().find(x => String(x.id) === String(m.id))?.study_id ?? m.study_id);
  return out;
}
/** Patient data at row `id`, with the cell's PDF open at its quote: a value picked from a count on Extraction › Overview (views/extraction-open-list.mjs). */
export async function openCellAtQuote(id, column, ctx) {
  reveal(id);
  ctx.go('patients');
  const p = ipd.participants().find(x => String(x.id) === String(id));
  if (p) await openCellQuote(p, column, ctx);
}
/** A cell's PDF at its quote: the first quote of its evidence, on its page; the paper's start when the cell has no quote. */
async function openCellQuote(p, column, ctx) {
  // a converted project keeps the proofs apart (section cellProofs): read it first; a store that cannot be read opens the cell's page alone
  let e = null;
  try {
    await withSections(['cellProofs'], () => null);
    const st = get(); await loadProofs(st, p.study_id);
    e = patientEvidence(st, p.id, column).find(x => x && String(x.quote ?? '').trim()) || null;
  } catch { e = null; }
  const pr = proofNow?.patients ? patientCellProof(proofNow, p, column) : null;
  const id = (e?.doc_id && paperOf(e.doc_id) ? e.doc_id : null) || p.study_id, page = Number(e?.page || pr?.page) || 0;
  if (!ctx.openDocument || !(await hasDocument(paperOf(id)))) { openPaper(id); return; }
  ctx.openDocument(id, e || page ? { page: page || undefined, quote: String(e?.quote || ''), kind: 'text', rects: [] } : null);
}
// Only the columns in view and a screen either side are drawn (calm review, 5 Dec 2026: a real patient table drew 132 columns of 25 patients,
// about 14,000 elements, and took 200 ms to reopen; drawing 16 of them took 90). The columns left out are one empty cell on each side, and
// a row of empty cells (ipd-sizer, the head's first row) holds every column's width, so a column keeps its width whether its values are drawn
// or not. It is in the head: in a foot or body section WebKit stopped the region's scroll at about three quarters of its width.
let colWin = null;   // { from, to } over the table's columns; null until the first draw
const GAP = 'ipd-gap';
/** A row's box: present on every row, shown while pointed at, focused or while rows are selected, so ticking moves nothing. */
const pickBox = (id, name) => `<span class="ipd-pick-slot"><input type="checkbox" class="ipd-pick" data-pick="${esc(id)}"${picked.has(String(id)) ? ' checked' : ''} aria-label="${esc(`Select ${name}`)}"></span>`;
function bodyHtml(view, cols) {
  cols = inTable(cols);
  const byId = recordsById(get()), own = ownCaseTest(get());
  // a text column is as wide as its longest value (an input's size), not the 20 characters every input took by default: 4 Dec 2026, "Case no."
  // and "Age" were as wide as "Presenting symptoms" and the columns that mattered ran off the right edge. Read over every patient, so a page,
  // a filter or an edit on another page never moves a column.
  // A choice column is as wide as its longest choice too, so pressing a cell opens its menu in the same width.
  const all = ipd.participants(), sizes = new Map(cols.map(c => { let n = 3; for (const l of c.levels || []) if (String(l).length > n) n = String(l).length; for (const p of all) { const v = p[c.id]; if (v != null && String(v).length > n) n = String(v).length; } return [c.id, Math.min(36, n) + 1]; }));
  const n = cols.length;
  if (!colWin) colWin = { from: 0, to: FIRST_COLUMNS };
  const from = Math.min(colWin.from, Math.max(0, n - 1)), to = Math.min(n, Math.max(from + 1, colWin.to)), shown = cols.slice(from, to);
  // one empty cell a column left out, not one spanning them: WebKit clamped the region's scroll to the edge of a spanning cell each time the
  // drawn columns moved, so the last columns could not be reached (stepping right stopped at 20,264 of 26,670 px)
  const gap = k => `<td class="${GAP}"></td>`.repeat(Math.max(0, k));
  let i = 0;   // a running index over the drawn rows: the study picker's and Mark checked's ids stay unique when case lines open
  // an own case (lib/own-cases.mjs): a quiet fill on the row and "Our case" after its name, here and in Search; never in an exported table
  // every row is a patient: the person mark and the name (pressed, the patient in Details; its study is chosen from More), the box before
  // them, and an own case's "Our case" after (6 Dec 2026: the present case drew a study picker, no mark, and stood off the others' line)
  const rowHtml = (p, member = false) => { const k = i++, mine = own(p), cls = [member ? 'ipd-member' : '', mine ? 'ipd-own' : ''].filter(Boolean).join(' ');
    return `<tr data-row="${esc(p.id)}"${cls ? ` class="${cls}"` : ''}>
          <td class="study-cell"><span class="ipd-lead">${pickBox(p.id, patientName(p, byId))}<button type="button" class="ipd-open" data-open-patient="${esc(p.id)}" title="${esc(p.study_id && !byId.has(p.study_id) ? `Study: ${p.study_id}, not a record of this project` : `${patientName(p, byId)}: details`)}">${icon('user', { size: 14 })}<span class="ipd-open-name">${esc(patientName(p, byId))}</span></button>${mine ? `<span class="ipd-own-tag">${OUR_CASE}</span>` : ''}</span></td>
          ${gap(from)}${shown.map(c => `<td${c.type === 'number' ? ' class="num-cell"' : ''}><span class="ipd-pc">${cell(p, c, sizes.get(c.id))}${proofMark(p, c, byId)}</span></td>`).join('')}${gap(n - to)}
          <td class="ipd-more">${uiRowEnd({
            ...(unchecked(p) ? { inline: { id: `ipd-check-${k}`, label: 'Mark checked', icon: 'check', attrs: { 'data-check': p.id } } } : {}),
            more: { label: `More for ${p.label || p.id}`, attrs: { 'data-row-more': p.id } } })}</td>
        </tr>`; };
  // a case line: the values the analyses use, as text (each is edited in its report's row below it), and the button that opens the reports
  const lineHtml = l => { const open = openCases.has(l.kase.id), name = l.kase.label ? shownLabel(l.kase.label) : patientName(l.row, byId);
    return `<tr data-case-line="${esc(l.kase.id)}" class="ipd-line">
          <td class="study-cell"><span class="ipd-lead"><span class="ipd-pick-slot"></span><span class="ipd-fold-wrap"><button type="button" class="ipd-fold" data-case-fold="${esc(l.kase.id)}" aria-expanded="${open}"
            aria-label="${esc(`${name}, ${l.members.length} reports`)}">${icon(open ? 'chevron-down' : 'chevron-right', { size: 14 })}<span class="ipd-fold-name">${esc(name)}</span><span class="ipd-fold-n">${l.members.length} reports</span></button></span></span></td>
          ${gap(from)}${shown.map(c => `<td${c.type === 'number' ? ' class="num-cell"' : ''}><span class="ipd-pc">${lineCell(l.row, c, sizes.get(c.id))}<span class="ipd-proof" aria-hidden="true"></span></span></td>`).join('')}${gap(n - to)}
          <td class="ipd-more"></td>
        </tr>${open ? l.members.map(m => rowHtml(m, true)).join('') : ''}`; };
  return `<tbody>${view.items.map(l => (l.kase ? lineHtml(l) : rowHtml(l))).join('')}</tbody>
    <tfoot><tr class="ipd-sizer" aria-hidden="true"><td></td>${cols.map((c, i) => `<td data-i="${i}"><span class="ipd-pc"><span class="ipd-cell" data-w="${widthStep(sizes.get(c.id))}"></span><span class="ipd-proof"></span></span></td>`).join('')}<td></td></tr></tfoot>`;
}
/** Moves the width row bodyHtml drew (in a tfoot, so the body's HTML stays one string) into the head, in place of the one there. */
function placeSizer(table, foot) {
  const head = table?.querySelector(':scope > thead'), row = foot?.querySelector('tr.ipd-sizer');
  if (!head || !row) return;
  const old = head.querySelector(':scope > tr.ipd-sizer');
  // kept when the widths are the same: a table without its width row for a moment left WebKit's scroll short of the last columns
  if (old && old.innerHTML === row.innerHTML) { /* the same widths */ } else if (old) old.replaceWith(row); else head.prepend(row);   // first, so the head's last row is still its names (the region's end cue reads it, lib/ui-components.mjs cueRegions)
  foot.remove();
}
// The columns a scroll position needs come from two IntersectionObservers on the foot row's cells, with the table region as their root:
// those within half a screen of the view must be drawn, and when one is not, the columns within a screen and a half are drawn. No width is
// read here; the observers report after the browser's own layout.
const FIRST_COLUMNS = 24;   // drawn before anything is laid out; the observers correct it in the next frame
let watch = null;
function watchColumns(el, ctx) {
  watch?.near.disconnect(); watch?.wide.disconnect(); watch = null;
  const region = el.querySelector('table.ipd')?.parentElement;
  if (!region || typeof IntersectionObserver === 'undefined') return;
  const near = new Set(), wide = new Set();
  const track = set => entries => { for (const e of entries) { const i = Number(e.target.dataset.i); if (e.isIntersecting) set.add(i); else set.delete(i); } };
  const range = set => (set.size ? { from: Math.min(...set), to: Math.max(...set) + 1 } : null);
  let frame = 0;
  const check = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => {
    if (!region.isConnected || region.querySelector('input.ipd-cell, select.ipd-cell')) return;   // never while a cell's field is open
    const need = range(near), want = range(wide);
    if (!need || !want || (colWin && need.from >= colWin.from && need.to <= colWin.to)) return;
    colWin = want; redrawRows(el, ctx);
  }); };
  const nearTrack = track(near), wideTrack = track(wide);
  watch = { region, check,
    near: new IntersectionObserver(e => { nearTrack(e); check(); }, { root: region, rootMargin: '0px 50%' }),
    wide: new IntersectionObserver(e => { wideTrack(e); check(); }, { root: region, rootMargin: '0px 150%' }),
    observe() { near.clear(); wide.clear(); this.near.disconnect(); this.wide.disconnect();
      region.querySelectorAll(':scope > table.ipd > thead > tr.ipd-sizer > td[data-i]').forEach(td => { this.near.observe(td); this.wide.observe(td); }); } };
  watch.observe();
}
/** Draws the column `colId` (an arrow key past the last drawn column), then focuses its cell in row `rowId`. */
/** After a filter: when the first row's match is in a column not drawn, draw that column and bring it into view, as a find would. */
function showMatch(el, ctx) {
  const q = filter.trim().toLowerCase(), row = el.querySelector('table.ipd > tbody > tr[data-row]');
  if (!q || !row) return;
  const p = ipd.participants().find(x => x.id === row.dataset.row), cols = inTable(ipd.columns());
  const hit = p && cols.find(c => hasText(p[c.id] ?? '', q));
  if (!hit) return;   // the match is the patient's name or study
  let cellEl = row.querySelector(`span.ipd-cell[data-col="${CSS.escape(hit.id)}"]`);
  if (!cellEl) { revealColumn(el, ctx, p.id, hit.id, false); cellEl = el.querySelector(`tr[data-row="${CSS.escape(p.id)}"] span.ipd-cell[data-col="${CSS.escape(hit.id)}"]`); }
  cellEl?.scrollIntoView({ block: 'nearest', inline: 'center' });
}
// ⌘F (Ctrl+F) on Patient data goes to its Filter, which reads every column: the browser's own find sees only the columns drawn.
let findKey = false;
function wireFindKey() {
  if (findKey) return; findKey = true;
  document.addEventListener('keydown', e => {
    if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'f') return;
    const fb = document.getElementById('ipd-filter');
    if (!fb?.isConnected || !fb.getClientRects().length || document.querySelector('dialog[open], .chat-expanded')) return;
    if (!(e.target === document.body || e.target === document.documentElement || e.target.closest?.('main'))) return;
    const picked = String(globalThis.getSelection?.() || '').trim();
    e.preventDefault(); e.stopPropagation();
    if (picked && picked.length <= 80 && !picked.includes('\n')) { fb.value = picked; fb.dispatchEvent(new Event('input', { bubbles: true })); }
    fb.focus(); fb.select();
  }, true);
}
function revealColumn(el, ctx, rowId, colId, focus = true) {
  const cols = inTable(ipd.columns()), i = cols.findIndex(c => c.id === colId);
  if (i < 0) return;
  const span = Math.max(1, (colWin?.to ?? 0) - (colWin?.from ?? 0));
  colWin = i < (colWin?.from ?? 0) ? { from: Math.max(0, i - span + 1), to: i + 1 } : { from: i, to: Math.min(cols.length, i + span) };
  redrawRows(el, ctx);
  const next = el.querySelector(`tr[data-row="${CSS.escape(rowId)}"] span.ipd-cell[data-col="${CSS.escape(colId)}"]`);
  if (next && focus) { next.focus(); next.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
}

function redrawRows(el, ctx) {
  const tbody = el.querySelector('table.ipd > tbody');
  if (!tbody) { ctx.rerender(); return; }
  const cols = ipd.columns();
  const { all, matched, view, rows } = listModel(cols);
  shownRows = rows;
  // the count is the title bar's status, in a reserved slot: it follows the filter without a repaint
  ctx.status?.({ text: statusText(matched.length, all.length, analysable, !!filter || facetCount() > 0), ch: STATUS_CH });
  const t = document.createElement('template');
  t.innerHTML = `<table>${bodyHtml(view, cols)}</table>`;
  const next = t.content.querySelector('tbody'), active = tbody.contains(document.activeElement) ? document.activeElement : null;
  tbody.replaceWith(next);
  placeSizer(next.parentElement, t.content.querySelector('tfoot'));
  if (active?.dataset?.cell) next.querySelector(`tr[data-row="${CSS.escape(active.dataset.cell)}"] span.ipd-cell[data-col="${CSS.escape(active.dataset.col)}"]`)?.focus({ preventScroll: true });
  const panel = next.closest('.panel');
  const old = panel.querySelector('#ipd-pager');
  t.innerHTML = pagerHtml(view, matched).trim();
  const pages = t.content.firstElementChild;
  if (old && pages) old.replaceWith(pages);
  else if (old) old.remove();
  else if (pages) panel.querySelector(':scope > .ui-table-region').after(pages);
  wireRows(panel, ctx);
  syncSelection(panel.parentElement);
  if (watch?.region.isConnected && panel.contains(watch.region)) watch.observe();
  ctx.fitRows?.(panel);
}

/** The handlers inside the rows and pager, which the filter redraws. */
// A patient row's evidence check (docs/Evidence_Checks.md, "Entry points"): Open check while one waits on a cell of the row; Ask for a check
// names a filled cell, for the person to answer when the evidence is in. A row with no study has no target.
function checkItems(b, ctx) {
  const p = ipd.participants().find(x => x.id === b.dataset.rowMore);
  if (!p?.study_id || String(p.id).includes(':')) return [];
  const open = checkFor(get(), `patient:${p.study_id}:${p.id}:`, { prefix: true });
  if (open) return [{ label: 'Open check', run: () => document.dispatchEvent(new CustomEvent('lykos:open-check', { detail: { id: open.id } })) }];
  const cols = ipd.columns().filter(c => !['label', 'study_id'].includes(c.id) && String(p[c.id] ?? '').trim());
  if (!cols.length) return [];
  const study = (get().papers || []).find(x => x.id === p.study_id);
  return [{ label: 'Ask for a check…', run: () => showMenu(b, cols.map(c => ({ label: c.name || c.label || c.id, run: async () => {
    const m = await import('./evidence-check-dialog.mjs');
    const r = m.askInStore({ claim: `${c.name || c.label || c.id} for ${p.label || `patient ${p.id}`} (${study?.label || p.study_id}) is ${p[c.id]}`, target: { item: `patient:${p.study_id}:${p.id}:${c.id}` } });
    ctx.say?.(r.error ? `Not asked: ${r.error}` : 'Check asked; it waits in Claims to check');
  } })), { align: 'end' }) }];
}
/** The boxes, the head's box, the count and Join patients follow the selection in place: no redraw, so the table keeps its scroll. */
function syncSelection(el) {
  if (!el?.isConnected) return;
  const on = picked.size > 0 || selecting, panel = el.querySelector('#ipd-body');
  panel?.toggleAttribute('data-selecting', on);
  el.querySelectorAll('table.ipd input[data-pick]').forEach(b => { b.checked = picked.has(b.dataset.pick); });
  const all = el.querySelector('[data-pick-all]');
  if (all) { const n = shownRows.filter(p => picked.has(String(p.id))).length; all.checked = n > 0 && n === shownRows.length; all.indeterminate = n > 0 && n < shownRows.length; }
  const count = el.querySelector('#ipd-sel'); if (count) count.textContent = selectionText();
  const join = el.querySelector('#ipd-join');
  if (join) { join.disabled = picked.size < 2; join.title = picked.size < 2 ? 'Select two or more patients' : `Join ${plural(picked.size, 'patient')} as one`; }
}
/** Ends the selection: no box ticked, the tools back in place. */
function clearSelection(el) { picked.clear(); selecting = false; lastPick = null; syncSelection(el); }
/** Same patient: the rows selected become one patient, Confirmed or Possible (the look-alike pairs and the cases panel join the same way). */
// A join changes the data the analyses read, so rows the filter hides are never joined unseen: the press names them and asks first
async function joinSelected(anchor, ctx) {
  const why = joinProblem(); if (why) { ctx.say?.(why); return; }
  const rows = ipd.participants().filter(r => picked.has(String(r.id))), into = rows.find(r => r.case != null && r.case !== '')?.case;
  const shown = new Set(shownRows.map(p => String(p.id))), hidden = rows.filter(r => !shown.has(String(r.id))).length;
  if (hidden && !await confirmAsk(`Join ${plural(rows.length, 'patient')} as one?`, { detail: `${plural(hidden, 'patient')} of them ${hidden === 1 ? 'is' : 'are'} not shown by the filter.`, confirm: `Join all ${num(rows.length)}` })) return;
  if (!anchor.isConnected) return;
  showMenu(anchor, ['Confirmed', 'Possible'].map(c => ({ label: c, run: () => {
    const after = () => { ctx.rerender(); ctx.refreshCounts?.(); };
    try { picked.clear(); selecting = false; joinRows(rows.map(r => r.id), c, after, into); } catch (err) { for (const r of rows) picked.add(String(r.id)); ctx.say?.(`Not joined: ${err.message}`); after(); }
  } })), { align: 'end' });
}
function wireRows(scope, ctx) {
  wirePager(scope, 'ipd-pager', n => { listPage = n; redrawRows(scope.closest('#view') || scope, ctx); });
  scope.querySelectorAll('tr[data-row]').forEach(row => {
    const button = row.querySelector('[data-record-picker]');
    if (!button) return;
    wireRecordPicker(row, { id: button.dataset.recordPicker, label: button.getAttribute('aria-label'),
      records: () => studies(get()), clearLabel: 'Remove study assignment', onSelect: id => {
        update(s => { updatePatients(s, p => p.id === row.dataset.row ? { ...p, study_id: id || null } : p); return s; });
        redrawRows(scope.closest('#view') || scope, ctx);   // the button names the patient again, not the record the picker wrote into it
      } });
  });
  // Cells are text until pressed (calm review, 5 Dec 2026: a page of 25 patients drew 3,299 inputs and selects). A press, Enter, F2 or a
  // typed character opens the cell's own field in the same place; Enter or leaving it saves, Escape restores; arrows move between cells.
  scope.querySelectorAll('span.ipd-cell[data-cell]').forEach(wireCell);
  // a box: Shift with a press ticks or clears every box from the last one pressed (on this page); nothing is redrawn, so nothing scrolls
  scope.querySelectorAll('input[data-pick]').forEach(b => b.onclick = e => {
    const boxes = [...(scope.closest('#view') || scope).querySelectorAll('table.ipd input[data-pick]')], at = boxes.indexOf(b), from = lastPick ? boxes.findIndex(x => x.dataset.pick === lastPick) : -1;
    const range = e.shiftKey && from >= 0 && at >= 0 ? boxes.slice(Math.min(from, at), Math.max(from, at) + 1) : [b];
    for (const x of range) if (b.checked) picked.add(x.dataset.pick); else picked.delete(x.dataset.pick);
    lastPick = b.dataset.pick;
    syncSelection(scope.closest('#view') || scope);
  });
  scope.querySelectorAll('[data-case-fold]').forEach(b => b.onclick = () => {
    const id = b.dataset.caseFold;
    if (openCases.has(id)) openCases.delete(id); else openCases.add(id);
    redrawRows(scope.closest('#view') || scope, ctx);
    (scope.closest('#view') || scope).querySelector(`[data-case-fold="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  });
  scope.querySelectorAll('[data-open-paper]').forEach(b => b.onclick = () => openPaper(b.dataset.openPaper, false));
  // a patient's name opens the patient in Details: its values and the reports it is in (its paper opens from Reported in, or More)
  scope.querySelectorAll('[data-open-patient]').forEach(b => b.onclick = () => { patientPeek = b.dataset.openPatient; proofPeek = null; focused = { id: patientPeek }; ctx.openDetails?.(); ctx.refreshDetails?.(); });
  scope.querySelectorAll('[data-proof-cell]').forEach(b => b.onclick = () => {
    const p = ipd.participants().find(x => x.id === b.closest('tr[data-row]')?.dataset.row);
    if (p) peekProof(p, b.dataset.proofCell, ctx);
  });
  scope.querySelectorAll('[data-row-more]').forEach(b => b.onclick = () => { const row = ipd.participants().find(x => x.id === b.dataset.rowMore), papers = row ? papersOfRow(row) : [];
    const name = r => r.label || r.title || r.id;
    showMenu(b, [
    ...(papers[0] ? [{ label: 'Open PDF', run: () => openPaper(papers[0].id) }, { label: 'Open paper details', run: () => openPaper(papers[0].id, false) }] : []),
    // one patient in several reports: each other report's paper, by its name
    ...(papers.length > 1 ? [{ label: 'Other reports', submenu: papers.slice(1).map(x => ({ label: name(x), run: () => openPaper(x.id) })) }] : []),
    { label: row?.study_id ? 'Change study…' : 'Choose study…', run: async () => {
      if (!row) return;
      const id = await askRecord(`Study for ${row.label || row.id}`, { records: studies(get()), value: row.study_id || '', clearLabel: 'Remove study assignment' });
      if (id == null) return;
      update(s => { updatePatients(s, x => x.id === row.id ? { ...x, study_id: id || null } : x); return s; });
      redrawRows(scope.closest('#view') || scope, ctx);
    } },
    { label: 'Rename patient…', run: async () => {
      const p = ipd.participants().find(x => x.id === b.dataset.rowMore); if (!p) return;
      const name = await ask('Patient name', { value: p.label || '', confirm: 'Rename' });
      if (name == null) return;
      ipd.setValue(p.id, 'label', name.trim()); redrawRows(scope.closest('#view') || scope, ctx);
    } },
    ...checkItems(b, ctx),
    ...caseItems(b, b.dataset.rowMore, () => { ctx.rerender(); ctx.refreshCounts?.(); }, ctx.say),
    { label: 'Remove patient', danger: true, run: () => { ipd.removeParticipant(b.dataset.rowMore); ctx.rerender(); ctx.refreshCounts(); } }], { align: 'end' }); });
  scope.querySelectorAll('[data-check]').forEach(b => b.onclick = () => {
    update(s => { updatePatients(s, x => x.id === b.dataset.check ? { ...x, ...checkedStamp() } : x); return s; });
    ctx.rerender(); ctx.refreshCounts();
  });
}

/**
 * The tools over the table: the text filter, Filter and Columns, usable while rows are selected (owner, 6 Dec 2026: "in selection mode i
 * may want to search and select as well"); under them, the active filters, each a button that removes it, and Clear filters.
 */
/** The selection's count: how many are selected and, when the filter hides some of them, how many of those are shown. */
function selectionText() {
  const shown = shownRows.filter(p => picked.has(String(p.id))).length;
  return shown < picked.size ? `${num(picked.size)} selected, ${num(shown)} shown` : `${num(picked.size)} selected`;
}
/**
 * The selection bar: it floats at the foot of the table's view while rows are selected (as Extraction's does), so the tools stay and the
 * table does not move when it shows. Join patients is its one main action, enabled from two selected (a pair that cannot be one patient
 * says why when pressed); Clear selection is quiet. The selection outlives the filter: rows filtered out stay selected.
 */
function selectionHtml() {
  return `<div class="ipd-sel-host">${uiBar({ kind: 'tools', label: 'Selection', id: 'ipd-selection', status: { id: 'ipd-sel', text: selectionText(), ch: 24 },
    actions: [{ id: 'ipd-join', label: 'Join patients', icon: 'merge', role: 'primary', disabled: picked.size < 2 },
      { id: 'ipd-sel-clear', label: 'Clear selection', icon: 'close', role: 'quiet', plain: true, keep: true }] })}</div>`;
}
function toolsHtml(cols) {
  const tools = uiBar({ kind: 'tools', label: 'Find patients', id: 'ipd-tools',
    filters: [{ type: 'search', id: 'ipd-filter', label: 'Filter patients', placeholder: 'Filter', value: filter, width: 'flex' }],
    actions: [...(only ? [] : [{ id: 'ipd-facets', label: 'Filter', icon: 'filter', menu: true, pressed: facetCount() > 0 }]),
      { id: 'schema', label: 'Columns', icon: 'table', menu: true }] });
  // one active filter is a button of its own; two to six a group; more, the rest in the row's More
  const chips = facetChips(cols).map((x, i) => ({ id: `ipd-chip-${i}`, label: x.label, attrs: { 'data-unfacet': x.key, 'aria-label': `Remove filter ${x.label}` } }));
  const chipActs = chips.length === 1 ? [{ ...chips[0], role: 'secondary', cls: 'ipd-chip' }] : chips.length ? [uiGroup({ id: 'ipd-chip-list', label: 'Active filters', display: 'text', role: 'secondary', items: chips.slice(0, 6).map(x => ({ ...x, cls: 'ipd-chip' })) })] : [];
  return `${tools}
    ${chips.length ? uiBar({ kind: 'tools', label: 'Active filters', id: 'ipd-chips', cls: 'ipd-chips',
      actions: [...chipActs, { id: 'ipd-facets-clear', label: 'Clear filters', icon: 'filter-off', role: 'quiet' }],
      overflow: chips.slice(6).map(x => ({ ...x, label: `Remove filter ${x.label}` })) }) : ''}`;
}
/** Filter's menu: each typed field opens its values with their counts; Look-alikes and Our case; Clear filters. It stays open while values are ticked. */
function facetMenu(anchor, ctx) {
  const apply = () => { listPage = 1; ctx.rerender(); };
  const items = () => {
    const cols = ipd.columns(), all = ipd.participants(), base = only ? all.filter(p => only.ids.has(String(p.id))) : all;
    const field = c => {
      const rows = base.filter(facetTest(cols, c.id)), chosen = facets[c.id] instanceof Set ? facets[c.id] : new Set();
      return { label: c.name, meta: chosen.size ? `${num(chosen.size)} chosen` : '', searchable: true, find: c.levels?.join(' ') || '',
        submenu: valuesOf(c, rows).map(v => ({ label: v.label, meta: num(v.count), checked: chosen.has(v.key), checkType: 'checkbox', keep: true, run: () => {
          const next = new Set(facets[c.id] instanceof Set ? facets[c.id] : []);
          if (next.has(v.key)) next.delete(v.key); else next.add(v.key);
          if (next.size) facets[c.id] = next; else delete facets[c.id];
          apply();
        } })) };
    };
    const flag = (key, label, n) => ({ label, meta: num(n), checked: facets[key] === true, checkType: 'checkbox', keep: true, run: () => { if (facets[key] === true) delete facets[key]; else facets[key] = true; apply(); } });
    const likeIds = new Set(likesOf(get(), cols).flatMap(p => p.rows.map(String))), own = ownCaseTest(get());
    const likesN = base.filter(facetTest(cols, 'likes')).filter(p => likeIds.has(String(p.id))).length, ownN = base.filter(facetTest(cols, 'own')).filter(p => own(p)).length;
    const fields = filterFields(cols);
    return [...(fields.length ? fields.map(field) : [{ label: 'No typed fields', disabled: true }]), '-',
      ...(likeIds.size || facets.likes ? [flag('likes', 'Look-alikes', likesN)] : []),
      ...(ownN || facets.own ? [flag('own', OUR_CASE, ownN)] : []),
      { label: 'Clear filters', disabled: !facetCount(), run: () => { facets = {}; apply(); } }];
  };
  showMenu(anchor, items(), { minWidth: 260, align: 'end', refresh: items, className: 'ipd-facet-menu' });
}
/** Selects every patient the filter leaves, on every page. */
function selectAll(el) { for (const p of shownRows) picked.add(String(p.id)); syncSelection(el); }
/** Starts a selection to join patients: the boxes and the bar, nothing ticked yet; two or more ticked join at once. */
function startJoin(el, ctx) {
  if (picked.size >= 2) { joinSelected(el.querySelector('#ipd-join') || el, ctx); return; }
  selecting = true; syncSelection(el);
  el.querySelector('table.ipd input[data-pick]')?.focus({ preventScroll: true });
  ctx.say?.('Select two or more patients');
}
function wireTools(el, ctx) {
  el.querySelector('#schema').onclick = e => columnsMenu(e.currentTarget, ctx);
  el.querySelector('#ipd-facets')?.addEventListener('click', e => facetMenu(e.currentTarget, ctx));
  el.querySelector('#ipd-facets-clear')?.addEventListener('click', () => { facets = {}; listPage = 1; ctx.rerender(); });
  el.querySelectorAll('[data-unfacet]').forEach(b => b.addEventListener('click', () => { delete facets[b.dataset.unfacet]; listPage = 1; ctx.rerender(); }));
  el.querySelector('#ipd-join')?.addEventListener('click', e => joinSelected(e.currentTarget, ctx));
  el.querySelector('#ipd-sel-clear')?.addEventListener('click', () => { clearSelection(el); el.querySelector('#ipd-filter')?.focus({ preventScroll: true }); });
  const all = el.querySelector('[data-pick-all]');
  if (all) all.onchange = () => { if (all.checked) selectAll(el); else { for (const p of shownRows) picked.delete(String(p.id)); syncSelection(el); } };
  // Escape in the table ends a selection; the table keeps its place
  el.querySelector('table.ipd')?.addEventListener('keydown', e => { if (e.key === 'Escape' && (picked.size || selecting) && !e.target.closest?.('.ipd-cell')) { e.preventDefault(); clearSelection(el); } });
}

let casesOpen = false, likesOpen = false;   // Patients in several reports and Look-alike patients, open or closed
let pendingRows = null;      // rows read from text, waiting for a study and a yes
let pendingSource = '', pendingStudy = '', pendingPage = 1;
let shownCtx = null;   // the shell's context of the last render: Check readiness in More goes to Datasets with it
export function render(el, ctx) {
  sync();
  shownCtx = ctx;
  const cols = ipd.columns();
  if (picked.size) { const ids = new Set(ipd.participants().map(r => String(r.id))); for (const id of picked) if (!ids.has(id)) picked.delete(id); }
  if (pendingRows) {
    const candidates = () => {
      const s = get(), included = s.papers.filter(p => (s.fulltext?.[p.id] || s.screening?.[p.id])?.decision === 'include');
      return included.length ? included : s.papers;
    };
    const selected = recordsById(get()).get(pendingStudy);
    const shown = pageOf(pendingRows, pendingPage, 25);
    el.innerHTML = proposalBox({ id: 'ipd-prop', title: `${pendingRows.length} patients read`, meta: pendingSource, accept: 'Add', body:
      `<label class="field"><span>Study</span>${recordPicker({ id: 'ipd-study', label: 'Study', value: pendingStudy, records: selected ? [selected] : [] })}</label>
       ${pagedTable({ label: 'Patients read from pasted text', html: `<table><thead><tr>${cols.map(c => `<th>${esc(c.name)}</th>`).join('')}</tr></thead><tbody>${shown.items.map(r => `<tr>${cols.map(c => `<td>${esc(r[c.id] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table>`,
         pager: pager({ id: 'ipd-paste-pages', ...shown, total: pendingRows.length, size: 25, label: 'patients' }) })}` });
    wireRecordPicker(el, { id: 'ipd-study', label: 'Study', records: candidates, onSelect: id => { pendingStudy = id; } });
    wirePager(el, 'ipd-paste-pages', page => { pendingPage = page; render(el, ctx); });
    el.querySelector('[data-discard]').onclick = () => { pendingRows = null; ctx.rerender(); };
    el.querySelector('[data-accept]').onclick = () => {
      ipd.addParticipants(pendingStudy || null, pendingRows);
      pendingRows = null; ctx.rerender(); ctx.refreshCounts();
    };
    return;
  }
  // The pages of a batch (proposed rows, its report, the rules) are beside the table, not instead of it.
  if (review.reviewTab() === 'own') { renderOwnCases(el, ctx, { open: (id, column) => { reveal(id, { column }); ctx.rerender(); } }); return; }
  if (review.reviewTab() !== 'patients') { review.renderPage(el, ctx); return; }
  const batchWork = review.hasBatchWork();
  const { all, labelOf, matched, view, rows: filteredRows } = listModel(cols);
  shownRows = filteredRows;
  if (exclusionOwner !== projectGeneration()) { exclusionOwner = projectGeneration(); exclusionPage = 1; exclusionsOpen = false; }

  if (!all.length && !batchWork) {
    // Add patient is the title bar's
    el.innerHTML = `<div id="ipd-body">${emptyState({ icon: 'patients', title: 'No patients', actions: [{ id: 'e-schema', label: 'Edit columns', icon: 'extraction' }] })}</div>`;
    el.querySelector('#e-schema').onclick = e => columnsMenu(e.currentTarget, ctx);
    return;
  }

  const { rows: usable, excluded } = ipd.survivalRows();
  loadProof(() => { if (el.isConnected && el.querySelector('table.ipd > tbody')) redrawRows(el, ctx); });

  // the page's head is the title bar (page()): the count, the switch and Add patient; the table keeps its own tools
  el.innerHTML = `
    <div class="panel ipd-panel" id="ipd-body"${picked.size || selecting ? ' data-selecting' : ''}>
      ${only ? uiNotice({ id: 'ipd-only', label: 'Patients of a result', text: `${plural(only.ids.size, 'patient')} of ${only.label}`, actions: [{ id: 'ipd-all', label: 'Show all patients', icon: 'close' }] }) : ''}
      ${toolsHtml(cols)}
      ${tableRegion({ label: 'Patients', sticky: true, html: `<table class="ipd"><thead><tr>
          <th class="ipd-head-patient"><span class="ipd-lead"><span class="ipd-pick-slot"><input type="checkbox" class="ipd-pick" data-pick-all aria-label="Select every patient shown"></span><span>Patient</span></span></th>${(shownCols = inTable(cols), shownCols).map(headCell).join('')}
          <th aria-label="Actions" data-held></th></tr></thead>
        ${bodyHtml(view, cols)}</table>` })}
      ${pagerHtml(view, matched)}
      ${selectionHtml()}
    </div>
    ${casesPanel(get(), casesOpen, cols, likesOpen)}
    ${isPrimaryType(researchType(get()).id) ? '' : flowPanel(get())}
    ${excluded.length ? `<div class="panel">${disclosure({ id: 'ipd-exclusions', title: 'Not analyzable', count: excluded.length, open: exclusionsOpen,
      body: exclusionPreview(excluded, { papers: studies(get()), page: exclusionPage, id: 'patient-exclusions' }) })}</div>` : ''}`;

  el.querySelector('#ipd-exclusions')?.addEventListener('toggle', e => { exclusionsOpen = e.target.open; });
  el.querySelector('#ipd-cases')?.addEventListener('toggle', e => { casesOpen = e.target.open; });
  el.querySelector('#ipd-lookalikes')?.addEventListener('toggle', e => { likesOpen = e.target.open; });
  wireCases(el, () => { ctx.rerender(); ctx.refreshCounts?.(); }, ctx.say);
  wireExclusionPreview(el, { id: 'patient-exclusions', onPage: n => { exclusionPage = n; }, ctx });

  const track = e => {
    const tr = e.target.closest?.('tr[data-row]');
    if (tr) focused = { id: tr.dataset.row, col: e.target.closest?.('[data-col]')?.dataset.col };
    // a press anywhere but a proof mark gives Details back to the row's study
    if (tr && proofPeek && !e.target.closest?.('[data-proof-cell]')) { proofPeek = null; ctx.refreshDetails?.(); }
    else if (tr && patientPeek && tr.dataset.row !== patientPeek && !e.target.closest?.('[data-open-patient], [data-pick]')) { patientPeek = tr.dataset.row; ctx.refreshDetails?.(); }
    else if (tr && facets.likes === true && !e.target.closest?.('[data-pick]')) { ctx.openDetails?.(); ctx.refreshDetails?.(); }
  };
  const tbl = el.querySelector('table.ipd');
  tbl?.addEventListener('focusin', track);
  tbl?.addEventListener('click', track);

  wireRows(el, ctx);
  placeSizer(el.querySelector('table.ipd'), el.querySelector('table.ipd > tfoot'));
  watchColumns(el, ctx); wireFindKey();
  tbl?.addEventListener('focusout', () => setTimeout(() => watch?.check(), 0));   // a scroll made while a field was open is followed once it closes
  if (revealId) {
    const tr = el.querySelector(`table.ipd tr[data-row="${CSS.escape(revealId)}"]`), col = revealCol;
    revealId = null; revealCol = null;
    if (tr && col) { focused = { id: tr.dataset.row, col }; const id = tr.dataset.row; requestAnimationFrame(() => { if (tr.isConnected) { tr.scrollIntoView({ block: 'center' }); revealColumn(el, ctx, id, col); } }); }
    else if (tr) { focused = { id: tr.dataset.row }; requestAnimationFrame(() => { if (!tr.isConnected) return; tr.scrollIntoView({ block: 'center' }); (tr.querySelector('.ipd-cell') || tr.querySelector('button, input'))?.focus({ preventScroll: true }); }); }
  }
  const showAll = el.querySelector('#ipd-all');
  if (showAll) showAll.onclick = () => { only = null; listPage = 1; ctx.rerender(); };
  if (!isPrimaryType(researchType(get()).id)) wireFlow(el, () => ctx.rerender());
  analysable = usable.length;
  const fb = el.querySelector('#ipd-filter');
  // The box itself is never replaced, so it keeps focus and caret.
  if (fb) fb.oninput = () => {
    filter = fb.value; listPage = 1;
    clearTimeout(filterTimer);
    filterTimer = setTimeout(() => { if (fb.isConnected) { redrawRows(el, ctx); showMatch(el, ctx); } }, FILTER_DELAY);
  };

  wireTools(el, ctx);
  syncSelection(el);
}

function wireCell(span) {
  span.onclick = () => openCell(span);
  span.onkeydown = e => {
    if (e.key === 'Enter' || e.key === 'F2' || (e.key === ' ' && span.dataset.choice)) { e.preventDefault(); openCell(span); return; }
    if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey && !span.dataset.choice) { e.preventDefault(); openCell(span, e.key); return; }
    const step = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
    if (!step) return;
    const td = span.closest('td'), tr = td.parentElement, rows = [...tr.parentElement.children], at = [...tr.children].indexOf(td);
    // up and down pass over a case line, whose cells are text, to the next row with fields
    let r = tr; if (step[0]) do r = rows[rows.indexOf(r) + step[0]]; while (r && !r.dataset.row);
    const next = (step[0] ? r?.children[at] : tr.children[at + step[1]])?.querySelector('span.ipd-cell[data-cell]');
    if (next) { e.preventDefault(); next.focus(); next.scrollIntoView({ block: 'nearest', inline: 'nearest' }); return; }
    // past the last column drawn: draw the next one and go to it
    const beyond = step[1] && tr.children[at + step[1]]?.classList.contains(GAP), cols = inTable(ipd.columns()), i = cols.findIndex(c => c.id === span.dataset.col);
    const target = beyond && cols[i + step[1]];
    if (target && shownCtx) { e.preventDefault(); revealColumn(tr.closest('#view') || tr.closest('table').parentElement.parentElement, shownCtx, span.dataset.cell, target.id); }
  };
}
// A column's reserved width in steps of 2 characters (data-w, rules in research-views.css; no style attribute or run-time CSS): a cell and
// the field it opens are as wide as the column's longest value, so a press never moves the row.
const widthStep = size => Math.min(38, Math.max(4, Math.ceil(size / 2) * 2));
/** A cell as text: what it shows, and the field it opens on a press (editorHtml), in one reserved width so nothing moves. */
function cell(p, c, size = 12) {
  // a derived column (lib/patient-derived.mjs) is computed from the row's other cells: shown, never a field to type in
  if (isDerivedColumn(c)) { const v = String(withDerived(p, ipd.columns(), reportedReader(get()))[c.id] ?? ''); return `<span class="ipd-cell${c.type === 'number' ? ' num' : ''}" data-w="${widthStep(size)}" title="Computed from the patient's other cells" aria-label="${esc(c.name)}, computed, participant ${esc(p.label || p.id)}${v ? `: ${esc(v)}` : ', empty'}">${esc(v)}</span>`; }
  const v = p[c.id] ?? '', choice = (c.type === 'category' && c.levels?.length) || c.type === 'boolean';
  const shown = c.type === 'boolean' ? ({ 1: 'Yes', 0: 'No' }[String(v)] ?? String(v)) : String(v);
  return `<span class="ipd-cell${c.type === 'number' ? ' num' : ''}" tabindex="0" role="button" data-w="${widthStep(size)}" data-cell="${esc(p.id)}" data-col="${esc(c.id)}"${choice ? ' data-choice="1"' : ''}
    aria-label="${esc(c.name)}, participant ${esc(p.label || p.id)}${shown ? `: ${esc(shown)}` : ', empty'}">${esc(shown)}</span>`;
}
/** A case line's cell: the value the analyses use, as text, in the column's width; not a field (the reports' rows are edited). */
function lineCell(r, c, size = 12) {
  const v = isDerivedColumn(c) ? withDerived(r, ipd.columns(), reportedReader(get()))[c.id] ?? '' : r[c.id] ?? '';
  const shown = c.type === 'boolean' ? ({ 1: 'Yes', 0: 'No' }[String(v)] ?? String(v)) : String(v);
  return `<span class="ipd-cell ipd-line-cell${c.type === 'number' ? ' num' : ''}" data-w="${widthStep(size)}">${esc(shown)}</span>`;
}
/** Replaces a text cell with its field, focused; the field saves on Enter, change or leaving, and becomes text again. */
function openCell(span, typed = '') {
  if (!span?.isConnected) return;
  const p = ipd.participants().find(x => x.id === span.dataset.cell), c = ipd.columns().find(x => x.id === span.dataset.col);
  if (!p || !c) return;
  const t = document.createElement('template');
  const w = Number(span.dataset.w) || 12;
  t.innerHTML = editorHtml(p, c, w).trim();
  const field = t.content.firstElementChild;
  field.dataset.w = String(w);
  span.replaceWith(field);
  field.focus();
  if (typed && field.tagName === 'INPUT') field.value = typed;
  else if (field.tagName === 'SELECT') { try { field.showPicker?.(); } catch { /* not every engine opens it from script */ } }
  let done = false;
  const close = save => {
    if (done) return; done = true;
    if (save && field.value !== String(p[c.id] ?? '')) ipd.setValue(p.id, c.id, field.value);
    const fresh = ipd.participants().find(x => x.id === p.id) || p;
    t.innerHTML = cell(fresh, c, w).trim();
    const back = t.content.firstElementChild;
    field.replaceWith(back);
    wireCell(back);
    return back;
  };
  field.onchange = () => { if (field.tagName === 'SELECT') close(true)?.focus(); };
  field.onblur = () => close(true);
  field.onkeydown = e => {
    if (e.key === 'Enter') { e.preventDefault(); close(true)?.focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); close(false)?.focus(); }
  };
}

function editorHtml(p, c, size = 12) {
  const v = p[c.id] ?? '';
  if (c.type === 'category' && c.levels?.length) {
    return `<select class="ipd-cell" data-cell="${esc(p.id)}" data-col="${esc(c.id)}" aria-label="${esc(c.name)}, participant ${esc(p.label || p.id)}">
      <option value="">—</option>
      ${v && !c.levels.includes(v) ? `<option value="${esc(v)}" selected>${esc(v)} (outside choices)</option>` : ''}
      ${c.levels.map(l => `<option${l === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}
    </select>`;
  }
  if (c.type === 'boolean') {
    return `<select class="ipd-cell" data-cell="${esc(p.id)}" data-col="${esc(c.id)}" aria-label="${esc(c.name)}, participant ${esc(p.label || p.id)}">
      <option value="">—</option>
      ${v !== '' && !['0', '1'].includes(String(v)) ? `<option value="${esc(v)}" selected>${esc(v)} (unrecognized)</option>` : ''}
      <option value="1"${String(v) === '1' ? ' selected' : ''}>Yes</option>
      <option value="0"${String(v) === '0' ? ' selected' : ''}>No</option></select>`;
  }
  const numeric = c.type === 'number';
  return `<input data-cell="${esc(p.id)}" data-col="${esc(c.id)}" value="${esc(v)}"
    class="ipd-cell${numeric ? ' num' : ''}" size="${size}" inputmode="${numeric ? 'numeric' : 'text'}"
    aria-label="${esc(c.name)}, participant ${esc(p.label || p.id)}">`;
}

const ROLE_NAME = { group: 'Comparison group', time: 'Follow-up time', event: 'Event' };
/** A column's header: a number is right-aligned like its cells, and a column with a role in the analysis says which. */
function headCell(c) {
  const cls = [c.role ? 'has-role' : '', c.type === 'number' ? 'num' : ''].filter(Boolean).join(' '), why = c.role ? ROLE_NAME[c.role] || c.role : '';
  // a heading keeps one line (UI_Guidelines, tables): a long name shows its short form, the whole name in the tooltip
  const short = headShort(c, shownCols);
  return `<th${cls ? ` class="${cls}"` : ''} title="${esc(why ? `${c.name}: ${why}` : c.name)}"><span class="ipd-th-name">${esc(short)}</span></th>`;
}

let shownCols = [];
const HEAD_MAX = 40;   // characters a heading shows on its one line; a longer short form ends in an ellipsis (the tooltip has the name)
/** A column name, shorter: "not for analysis" leaves its parenthesis, and a long name drops a trailing parenthesis (a legend such as the
 * method levels) when the rest is still unique among the columns shown. Typed from the name alone, so it is the same at every redraw. */
export function headShort(c, cols = []) {
  const trim = n => String(n || '').replace(/,\s*not for analysis\)/i, ')').trim();
  let s = trim(c.name);
  const others = new Set(cols.filter(o => o !== c && o.id !== c.id).map(o => trim(o.name)));
  while (s.length > HEAD_MAX && /\s\([^()]*\)$/.test(s)) {
    const cut = s.replace(/\s\([^()]*\)$/, '').trim();
    if (!cut || others.has(cut) || cols.some(o => o !== c && o.id !== c.id && trim(o.name).replace(/\s\([^()]*\)$/, '').trim() === cut && trim(o.name).length > HEAD_MAX)) break;
    s = cut;
  }
  return s;
}
const COLUMN_ROLES = [['time', 'Follow-up time'], ['event', 'Event'], ['group', 'Comparison group']];
const TYPE_WORDS = { text: 'Text', number: 'Number', category: 'Category', boolean: 'Yes or no', date: 'Date' };
/**
 * Columns, under the button that asked for them (6 Dec 2026, owner: the panel that opened above the table "does not make much sense"):
 * Add column; which column carries an analysis's follow-up time, event and comparison group (a role belongs to one column at most, or an
 * analysis cannot tell which is which); then each column a checkbox for the table, its type beside it and Rename at its end.
 * The menu stays open while columns are shown or hidden, so several can be changed in one visit.
 */
function columnsMenu(anchor, ctx) {
  const set = next => { ipd.setColumns(next); ctx.rerender(); };
  const items = () => {
    const cols = ipd.columns();
    return [
      { label: 'Add column', icon: 'plus', run: async () => {
        const name = await ask('New column', { placeholder: 'Name', confirm: 'Add' });
        if (!name?.trim()) return;
        const id = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 32);
        set([...ipd.columns(), { id, name: name.trim(), type: 'text' }]);
      } },
      '-',
      { heading: 'Analysis' },
      ...COLUMN_ROLES.map(([role, label]) => {
        const holder = cols.find(c => c.role === role);
        const pick = id => set(ipd.columns().map(x => x.id === id ? { ...x, role } : x.role === role ? { ...x, role: undefined } : x));
        return { label, meta: holder?.name || 'None', submenu: [{ label: 'None', checked: !holder, run: () => pick(null) }, '-',
          ...cols.map(c => ({ label: c.name, checked: holder?.id === c.id, meta: TYPE_WORDS[c.type] || '', searchable: true, run: () => pick(c.id) }))] };
      }),
      '-',
      { heading: 'In table' },
      { label: 'Show all columns', keep: true, disabled: cols.every(c => !c.hidden), run: () => set(cols.map(c => ({ ...c, hidden: undefined }))) },
      ...cols.map(c => ({ label: c.name, checked: !c.hidden, checkType: 'checkbox', keep: true, searchable: true, meta: TYPE_WORDS[c.type] || 'Text',
        run: () => set(ipd.columns().map(x => x.id === c.id ? { ...x, hidden: x.hidden ? undefined : true } : x)),
        aside: { icon: 'rename', label: `Rename ${c.name}`, run: async () => {
          const name = await ask('Rename column', { value: c.name, confirm: 'Rename' });
          if (name?.trim() && name.trim() !== c.name) set(ipd.columns().map(x => x.id === c.id ? { ...x, name: name.trim() } : x));
        } } })),
    ];
  };
  showMenu(anchor, items(), { minWidth: 300, align: 'end', scroll: true, refresh: items, className: 'ipd-columns-menu' });
}
