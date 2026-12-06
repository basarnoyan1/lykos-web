// Extraction: the study data tables (Extraction redesign). Every table lists its studies as rows and its fields as columns, as a
// spreadsheet does; a person may turn one to fields as rows. A cell is typed in place; a cell that holds a value returns to where it came
// from; a cell with a proposal waits for a person (plan F5, G4). Fill, in the title bar, is the one way to ask a model for values
// (./extraction-fill.mjs).
import { views_registry$REGISTRY as REGISTRY } from "../boot.mjs";
import { store$get as get, store$update as update, store$projectGeneration as projectGeneration, store$getVersion as getVersion, store$inUpdate as inUpdate, store$onProjectClose as onProjectClose, store$withSections as withSections } from "../boot.mjs";
import { usesLevels } from '../lib/field-kinds.mjs';
import { lib_fields$fields as fields, lib_fields$addField as addField, lib_fields$removeField as removeField, lib_fields$TYPES as TYPES, lib_fields$updateField as updateField, lib_fields$labelWithUnit as labelWithUnit, lib_fields$shownLabel as shownLabel, lib_fields$lockValues as lockValues } from "../boot.mjs";
// what a person types into a cell, the same from Extraction and from Analysis's input grid (lib/cell-write.mjs)
import { writeCellValue, cellEditBegins } from '../lib/cell-write.mjs';
import { templates, templateById, columnsOf, removeTemplate, saveTemplate, templateJson, templateFromJson, isTransposed, setTransposed } from '../lib/templates.mjs';
import { tableToShow, findStudies } from '../lib/table-with-data.mjs';
import { pick } from '../lib/file-picker.mjs';
import { proposalFor, accept, reject, notReported, pendingStudies, nextPending, key as cellKey } from '../lib/proposals.mjs';
import { lib_cells$cellAt as cellAt, lib_cells$valueOf as valueOf, lib_cells$isCellLocked as isCellLocked, lib_cells$cellsOf as cellsOf, lib_cells$cellUnverified as cellUnverified, lib_cells$deleteCell as deleteCell, lib_cells$hasCell as hasCell, lib_cells$cellShownOf as cellShownOf, lib_cells$addressParts as addressParts, lib_cells$patientReports as patientReports, lib_cells$columnsOf as tableColumns, lib_cells$loadProofsOf as loadProofsOf, lib_cells$patientEvidence as patientEvidence, lib_cells$proofOf as proofOf } from "../boot.mjs";
import { renderDetails } from './extraction-details.mjs';
import { importTable } from './runs.mjs';
import { cellCounts } from '../lib/batch-review.mjs';
import { confirmAcceptCleanCells } from './batch-proposals.mjs';
import { saveProjectExport } from '../lib/save-project-export.mjs';
import { characteristics, toCsv as charCsv, toMarkdown as charMarkdown } from '../lib/characteristics.mjs';
import { lib_save$saveFile as saveFile } from "../boot.mjs";
import { lib_model_settings$modelFor as modelFor } from "../boot.mjs";
import { configured } from '../lib/ai.mjs';
import { lib_html$esc as esc, lib_html$emptyState as emptyState } from "../boot.mjs";
import { lib_dialog$ask as ask, lib_dialog$confirmAsk as confirmAsk } from "../boot.mjs";
import { removeWithUndo } from '../lib/undo-removal.mjs';
import { downloadCsv } from '../lib/figure.mjs';
import { lib_icons$icon as icon } from "../boot.mjs";
import { lib_menu$showMenu as showMenu } from "../boot.mjs";
import { hasOutcomeRows, entriesOf } from '../lib/outcome-store.mjs';
import { fieldGuide } from '../lib/field-guide.mjs';
// the study's own name as a field (the citation column) is the row's head, not a second column (lib/extraction-summary.mjs)
import { studyColumnOf } from '../lib/extraction-summary.mjs';
import { lib_ui_actions$uiBar as uiBar, lib_ui_actions$uiRowEnd as uiRowEnd, lib_ui_actions$watchWidth as watchWidth, lib_ui_actions$menuAnchor as menuAnchor } from "../boot.mjs";
import { lib_ui_components$tableRegion as tableRegion, lib_ui_components$formField as formField } from "../boot.mjs";
import { lib_paging$PAGE_SIZE as PAGE_SIZE, lib_paging$pageOf as pageOf, lib_paging$pager as pager, lib_paging$wirePager as wirePager } from "../boot.mjs";
import { WINDOW_FROM } from '../lib/table-window.mjs';
import { setColumns } from '../lib/extraction-summary-store.mjs';
import { lib_dates$plural as plural, lib_dates$num as num } from "../boot.mjs";
import { lib_arrive$arriveOf as arriveOf } from "../boot.mjs";
import { lib_screen$studies as studies } from "../boot.mjs";
import { currentScenario, pickScenario } from '../lib/scenario-pick.mjs';
import { MAIN_PROTOCOL, scenariosOf } from '../lib/scenario-runs.mjs';
import { gainedPapers } from '../lib/scenario-compare.mjs';
// arms: study arms as rows, and the evidence-table exports (lib/arms.mjs, ./extraction-arms.mjs)
import { lib_arms$keyInColumns as keyInColumns } from "../boot.mjs";
// a cell's column, a study's drawn rows (arm rows, then outcome entry lines) and where an arrow key goes in them (./extraction-arms.mjs)
import { armColumn, columnIdOf, studyRows, studyCellIds, nextCell } from './extraction-arms.mjs';
// the grid that fits its pane: measured columns, folded fields in a row detail, long values held with Show all (./extraction-grid.mjs)
import { createGrid, clampHtml, cellIsOpen, primeGrid, gridMeasured } from './extraction-grid.mjs';
import { wordTablesOpen, closeWordTables, wordTablesSpec, renderWordTables, evidenceExportItems } from './evidence-exports.mjs';
// the data summary: a sub-page of the table (./extraction-summary.mjs)
import { summaryOpen, openSummary, closeSummary, summaryBack, summarySpec, summaryExport, renderSummary, summaryAll, summaryReady, summaryScrollPlace, summaryIndex, summaryArms, summaryArmsReady, summaryInput, primeSummaryAll } from './extraction-summary.mjs';
// where the page opens after a paint: the summary's list at its top, the summary where it was; the summary opened from an overview field
// row at its top, and Back gives the overview back as the shell's snapshot of it (its scroll, inner scrollers and open disclosures, the
// pressed row held; scroll sweep, 7 Nov 2026: Back from a field stood the overview 21 px off)
// A press can paint twice, one paint inside the other (the summary draws its title bar again at once when its count changed): every paint of
// the press gets the same answer, the outer one hands the page it left (asked last), and the press's state ends once its paints have run.
const hubPlace = { leaving: false, left: null, back: false, ending: false };
const endPress = () => { if (hubPlace.ending) return; hubPlace.ending = true;
  queueMicrotask(() => { if (hubPlace.back) hubPlace.left = null; hubPlace.leaving = hubPlace.back = hubPlace.ending = false; }); };
export function scrollPlace(before = 0, snap = null) {
  // a table prepared before its draw: the place the shell gives its empty first paint is kept, and given back with the table (prepareTable)
  if (placeAsk) { placeAsk = false; tablePlace = snap ? { ...snap, top: before } : null; }
  else if (placeBack) { placeBack = false; const at = tablePlace; tablePlace = undefined; if (at) return { ...at }; }
  // a shell that hands no snapshot gets its number back; with one, the outer paint's snapshot (the last asked) is the place
  if (hubPlace.leaving) { hubPlace.left = snap ? { ...snap, top: before } : before; endPress(); return 0; }
  if (hubPlace.back) { endPress(); const at = hubPlace.left; return at && typeof at === 'object' ? { ...at } : at; }
  if (!summaryOpen()) hubPlace.left = null;   // the summary closed another way (Open cell, the rail): the overview's place has no way back
  return summaryScrollPlace(before);
}
// Scales: a sub-page of the table (./extraction-scales.mjs), loaded on first use; open while `scalesAt` is set ({ scale, from })
let scalesMod = null, scalesAt = null;
function openScalesPage(ctx, scale = null, from = 'extraction') {
  // a study or its cell, from the page's Details: the page closes and the table shows the cell (the study's row when no cell is named)
  const focus = (paperId, column) => { const c = host.ctx || ctx; closeScalesPage(); if (!(column && focusCell(paperId, column))) focusPaper(paperId); c?.rerender(); c?.refreshDetails?.(); };
  scalesAt = { scale, from, focus };
  if (scalesMod) { scalesMod.openScales(templateId, scalesAt); ctx?.rerender(); return; }
  import('./extraction-scales.mjs').then(m => { scalesMod = m; if (scalesAt) m.openScales(templateId, scalesAt); ctx?.rerender(); });
}
const closeScalesPage = () => { scalesAt = null; scalesMod?.closeScales(); };
/** Whether the table in view codes outcomes to scales: stored outcome rows, or an outcome column read as the instrument list. */
const hasScales = st => { const t = (st.templates || []).find(x => x.id === templateId); return !!t && (!!t.outcomeRows || (t.columns || []).some(c => c.vocabulary === 'instruments')); };
// a column's values as filters, its footer line and the grid's sort (lib/extraction-columns.mjs); named views (lib/saved-views.mjs); data requests to authors
import { columnChoices, columnFooter, keptByColumns, toggleFilter, filterCount, sortStudies, isIdColumn } from '../lib/extraction-columns.mjs';
import { summarise, summariseInParts } from '../lib/extraction-summary.mjs';
import { scaleTitleOf } from '../lib/scale-names.mjs';
import { libraryStamp } from '../lib/measure-library.mjs';
import { viewMenuItems, viewLabel } from '../lib/saved-views.mjs';
import { requestedText } from '../lib/author-contact.mjs';
import { draftRequests, studiesMissing } from './extraction-contact.mjs';
import { acceptableSet, acceptSet } from '../lib/batch-review.mjs';
// cell rules: checks, header summary, inspector rules, editor, Suggest fixes (lib/cell-rules.mjs)
import { checkRules, ruleClass, rulesFilter, rulesMessage, rulesOverflow, wireRules, ruleEditorSections, cellRulesBox, rulesContext, brokenCount, rulesChoice, rulesShown, showRules } from './extraction-rules.mjs';
// evidence features: double extraction and locks (./extraction-double.mjs), field attributes and the codebook (lib/codebook.mjs), multi-arm inputs
import { doubleMode, doubleCell, doubleBarHtml, wireDoubleBar, ownEntry, entryLabel, renderEntryPanel, renderComparePanel } from './extraction-double.mjs';
import { doubleOn, setDouble, setEntry } from '../lib/double-extraction.mjs';
import { codebookRows, codebookCsv, codebookBlocks } from '../lib/codebook.mjs';
import { validPattern } from '../lib/cell-rules.mjs';
import { lib_multi_arm$multiArmOf as multiArmOf } from "../boot.mjs";
import { adjudicationItems } from '../lib/adjudication-queue.mjs';
// Fill: the popover, the run, its notice and its log (./extraction-fill.mjs)
import { fillRun, fillMessage, openFill, closeFill, stopFill, fillAbstracts, summaryHtml, wireSummary, runSection, presetFill } from './extraction-fill.mjs';
// Overview: where the table stands, what a model can fill and what waits (./extraction-hub.mjs)
import { hubCounts, renderHub } from './extraction-hub.mjs';
import { proofState, openValues, valueKey } from '../lib/proof-state.mjs';
import { projectPatientProofTotals, OPEN_ORDER } from '../lib/patient-proof.mjs';
import { personChecks } from '../lib/person-checks.mjs';
import { lib_review_studies$patientStudies as patientStudies } from "../boot.mjs";
import { recordsById } from '../lib/record-index.mjs';

let unwatchSelection,selectionFrame=0,selectionFocus=false;
// A repaint keeps the current grid and its open sub-page. A route change releases their DOM and shell callbacks.
export function unmount(again = false) {
  if (again) return;
  tableShown = false; visit++; tablePlace = undefined; placeAsk = placeBack = false;
  unwatchSelection?.(); unwatchSelection = null;
  host.grid?.release(); cancelAnimationFrame(selectionFrame);
  closeFill(); closeWordTables(); closeSummary(); closeScalesPage();
  host = { el: null, ctx: null }; liveCtx = null;
}
export const usesDocument = true;
export const meta = { title: 'Extraction', icon: 'extraction' };
export const count = (...a) => REGISTRY.extraction.count(...a);

// The text each study's cells hold in a table, for the filter box: "dynamic" finds the studies with a dynamic screw. Kept for the store version and table.
let hayKey = '', hayOf = new Map();
function valueHay(st, colIds) {
  const key = `${getVersion()}|${templateId}`;
  // built when the box first asks: an empty box reads no value
  const build = () => { if (key === hayKey) return; hayOf = new Map(); hayKey = key;
    for (const r of cellsOf(st)) if (r.outcome == null && colIds.has(r.column)) { const v = valueOf(st, r); hayOf.set(r.study, `${hayOf.get(r.study) || ''} ${String(v?.reported ?? v?.value ?? '')}`); } };
  return p => (build(), hayOf.get(p.id) || '');
}
let studyPage = 1, pageQuery = '';
let templateId = 'default', filter = '', showFields = false, pendingOnly = false, disagreeOnly = false;
// The grid's views over the studies (v1 plan, Extraction): '' all, 'blank' a study with a blank cell of the table, 'unproven' a study with
// a value the proof checker left open (not proven, in error, the paper differs, changed since). Counted as Overview counts them.
let gridShow = '';
// a column's head menu: its values as filters ({ fieldId: [choice key] }, research tools review row 2) and the order of the studies by it
let colFilters = {}, sortBy = null;   // sortBy: { col, dir: 1 | -1 }
// the studies ticked in the grid's first column: the selection bar's (component review item 9)
const rowSel = new Set();
/** The column filters, the sort and the ticks back to none (the layout sweep's states each start from the whole table). */
// the sweep's fixture (app/tools/layout-sweep.mjs) starts each state where a person starts: on the Overview, no filter, no sort, nothing selected
export function resetTools() { colFilters = {}; sortBy = null; rowSel.clear(); view = 'overview'; }
// 'overview' | 'table': the page opens on the view last chosen here (the grid the first time, v1 plan: "one grid of study values"; the key
// is new with v1 so everyone lands on the grid once); reaching a study or a cell opens the table
const VIEW_KEY = 'lykos.extraction.view.v1';
let view = (() => { try { return localStorage.getItem(VIEW_KEY) === 'overview' ? 'overview' : 'table'; } catch { return 'table'; } })();
const chooseView = k => { view = k; try { localStorage.setItem(VIEW_KEY, k); } catch {} };
// Find: the tools row (the filter and Show) is closed until the title bar's Find or ⌘F opens it, and stays open while it narrows the table
let findOpen = false;
/** What Show narrows the table to: '', 'pending', 'disagree' or 'rules'. */
const shownFilter = () => (pendingOnly ? 'pending' : disagreeOnly ? 'disagree' : rulesShown() ? 'rules' : '');
const findPressed = () => findOpen || !!filter || !!shownFilter();
let liveCtx = null;   // the context of the drawn page, for ⌘F (find())
function openFind(ctx) { findOpen = true; ctx.rerender(); document.querySelector('#ext-filter')?.focus(); }
function closeFind(ctx) { findOpen = false; filter = ''; ctx.rerender(); document.querySelector('#view .ext-body [tabindex], #view .ext-body')?.focus?.(); }
/** ⌘F (app.mjs findInView): opens the tools row and puts the caret in its filter; false when the table page is not drawn. */
export function find() { if (!liveCtx || summaryOpen() || wordTablesOpen()) return false; if (findOpen || filter || shownFilter()) document.querySelector('#ext-filter')?.focus(); else openFind(liveCtx); return true; }
// The table's disagreements (the adjudication queue of lib/research-copilot.mjs): conflicting evidence, a proposal that differs from the
// accepted value, a value with no source locator. Cell key -> reasons, for the tools row's filter and the cells' tooltips.
let disagreeCells = new Map();
const FILTER_DELAY = 120;
let filterTimer = 0;
let sel = null;   // { paperId, columnId }
let reviewStudy = null;   // the study opened from the proof queue
// The cell typed in place: its draft outlives a repaint (a run repaints the page as it goes) and the editor is put back where it was.
let editing = null;   // { paperId, columnId, draft }
let fillNext = false;   // Overview's "Fill" of one study: the popover opens once the page is drawn
let arrivedIds = null, arrivedPending = false;   // the studies a Needs attention row named (lib/arrive.mjs), or its proposals: the table shows only those
// The frozen study column must not cover the selected cell: the region's scroll padding (research-views.css) is the column's width, so scrolling a
// cell into view stops clear of it. Run after the shell restores its scroll position, and again when Details changes width.
function revealSelectedCell(el, focus=false) {
  const cell=el.querySelector('.cell.sel');if(!cell)return;
  if(focus&&!el.querySelector('.ext-cell-input'))cell.focus({preventScroll:true});   // typing in a cell keeps the focus
  cell.scrollIntoView({block:'nearest',inline:'nearest'});
}
function scheduleSelection(el, focus=false) {
  cancelAnimationFrame(selectionFrame);selectionFocus ||= focus;
  selectionFrame=requestAnimationFrame(()=>{const takeFocus=selectionFocus;selectionFocus=false;if(el.isConnected)revealSelectedCell(el,takeFocus);});
}
export const setTemplate = id => { if (id !== templateId) { colFilters = {}; sortBy = null; rowSel.clear(); } templateId = id; sel = null; editing = null; };
/**
 * The studies a table lists: the included studies once screening has
 * decisions (all records before), and any other record that already holds a
 * value or a proposal in this table, so nothing extracted is hidden. The
 * library's excluded records are not rows to fill.
 */
// once per project version, table and scenario: mainStudies reads every value and proposal key, 10 ms a call on a 30,000-record project, and the
// page asked for it twice a draw; the tables switched between keep theirs until the project changes
let studiesMemo = { st: null, version: -1, by: new Map() };
function tableStudies(st, id) {
  if (st !== get() || inUpdate()) return tableStudiesOnce(st, id);
  if (studiesMemo.st !== st || studiesMemo.version !== getVersion()) studiesMemo = { st, version: getVersion(), by: new Map() };
  const key = `${id}|${currentScenario(st)}`;
  if (!studiesMemo.by.has(key)) studiesMemo.by.set(key, tableStudiesOnce(st, id));
  return studiesMemo.by.get(key);
}
function tableStudiesOnce(st, id) {
  // a protocol scenario picked in this window (lib/scenario-pick.mjs): the studies it gains follow main's, listed, not counted (final review I6)
  const gained = scenarioGains(st), own = mainStudies(st, id);
  if (!gained.length) return own;
  const have = new Set(own.map(p => p.id));
  return [...own, ...gained.filter(p => !have.has(p.id))];
}
const scenarioGains = st => (currentScenario(st) === MAIN_PROTOCOL ? [] : gainedPapers(st, currentScenario(st)));
function mainStudies(st, id) {
  const inc = studies(st);
  if (inc.length === (st.papers || []).length) return inc;
  const cols = new Set(columnsOf(id).map(c => c.id)), keep = new Set(inc.map(p => p.id));
  for (const r of cellsOf(st)) if (!keep.has(r.study) && r.outcome == null && cols.has(r.column)) keep.add(r.study);
  for (const k of Object.keys(st.proposals || {})) {
    const paper = addressParts(k).study;
    if (!keep.has(paper) && keyInColumns(k, cols)) keep.add(paper);
  }
  return (st.papers || []).filter(p => keep.has(p.id));
}
/** The fields a person put away from this table's columns: they stay reachable in each study's row detail (More > Columns). */
const columnsHidden = (id, st = get()) => st.extractionSummary?.columns?.[id]?.hidden || [];
const columnsPinned = (id, st = get()) => st.extractionSummary?.columns?.[id]?.pinned || [];

export const selection = () => sel ? { templateId, ...sel } : null;
/** Overview's Fill for one study: the study's first cell is chosen and Fill opens on it once the page shows. */
export function focusRun(paperId, id = 'default') {
  if (!templateById(id) || !tableStudies(get(), id).some(p => p.id === paperId)) return false;
  templateId = id; filter = ''; pendingOnly = false; disagreeOnly = false; gridShow = ''; colFilters = {}; editing = null; view = 'table';
  const first = columnsOf(id)[0];
  sel = first ? { paperId, columnId: first.id } : null;
  presetFill('study'); fillNext = true;
  return true;
}
/** Arrival from Needs attention: the studies not extracted or holding unverified values, or the pending proposals (the head's own
 * Pending filter). Null shows the whole table again. */
export function arrive(a) {
  if (!a) { arrivedIds = null; if (arrivedPending) pendingOnly = false; arrivedPending = false; return false; }
  if (a.kind === 'proposals') { pendingOnly = arrivedPending = true; view = 'table'; return true; }
  if (!['not-extracted', 'unverified-values'].includes(a.kind) || !a.ids?.length) return false;
  arrivedIds = new Set(a.ids); filter = ''; view = 'table';
  return true;
}
export const arrived = () => !!arrivedIds || (arrivedPending && pendingOnly);
/** The notice's "Open the first": the first of those studies, at its first empty or unverified cell. */
export function arriveFirst(a) {
  const st = get(), p = tableStudies(st, templateId).find(x => arrivedIds?.has(x.id)), cols = columnsOf(templateId);
  if (!p || !cols.length) return;
  const at = c => cellAt(st, cellKey(p.id, c.id));
  const c = cols.find(c => a?.kind === 'unverified-values' ? (at(c) ? cellUnverified(st, at(c)) : false) : !at(c)) || cols[0];
  sel = { paperId: p.id, columnId: c.id };
}
/** Open the paper's extraction results without starting an AI fill. */
export function focusPaper(paperId, columnId = '') {
  const st = get();
  if (columnId && focusCell(paperId, columnId)) return true;   // a value in a study's panel goes to its cell
  const candidates = templates(st).map(t => t.id);
  for (const id of [templateId, ...candidates]) {
    const first = columnsOf(id)[0];
    if (first && focusCell(paperId, first.id)) return true;
  }
  return false;
}
function hubField(cols, table, key) {
  const base = columnIdOf(key), column = cols.find(c => c.id === base || c.id === `${table}.${base}`);
  return column ? column.id + key.slice(base.length) : null;
}

export function focusCell(paperId, columnId) {
  const id = columnId.includes('.') ? columnId.split('.')[0] : 'default';
  if (!templateById(id) || !columnsOf(id).some(c => c.id === columnIdOf(columnId))) return false;
  if (!tableStudies(get(), id).some(p => p.id === paperId)) return false;
  templateId = id; filter = ''; pendingOnly = false; disagreeOnly = false; gridShow = ''; colFilters = {}; editing = null; view = 'table'; reviewStudy = null;
  openedFor = projectGeneration();
  sel = { paperId, columnId };
  return true;
}
export function assistContext() {
  const t = templateById(templateId);
  if (!sel) return [`Extraction: ${t?.name || templateId}, template:${templateId}`, rulesContext()].filter(Boolean).join('\n');   // cell rules
  const p = get().papers.find(x => x.id === sel.paperId), c = columnsOf(templateId).find(x => x.id === columnIdOf(sel.columnId));   // arms
  const v = cellValue(get(), sel.paperId, sel.columnId), pr = proposalFor(sel.paperId, sel.columnId);
  return [`Cell ${c?.label} of ${p?.label}, template:${templateId}, ${v ? `accepted "${v.reported}"` : pr ? `proposed "${pr.value}"` : 'empty'}`, rulesContext(sel)].filter(Boolean).join('\n');   // cell rules
}

/** The selected cell, for model actions and the assistant (lib/aid.mjs). */
export function focus() {
  if (!sel) return null;
  const p = get().papers.find(x => x.id === sel.paperId), c = columnsOf(templateId).find(x => x.id === columnIdOf(sel.columnId));   // arms
  return { kind: 'cell', templateId, paperId: sel.paperId, fieldId: sel.columnId, label: [p?.label, c?.label].filter(Boolean).join(': '), detail: assistContext() };
}

const numeric = c => c.type === 'integer' || c.type === 'number';
/** What a cell shows: the accepted value (NR when not reported, a number as read), else the proposal waiting for a person. All of it: a long
 * value wraps, and the grid holds it to four lines with Show all (./extraction-grid.mjs); nothing is cut here. */
const retyping = (v, pr) => !!v && pr?.mode === 'retype';   // a value read again as its field's new kind waits over the accepted one
const proposedText = pr => (pr.qualifier ? `${pr.value} (${pr.qualifier})` : String(pr.value ?? ''));
// a cell's value as valueOf gives it, by the study and the cell id (a column, with its outcome entry and arm)
const cellValue = (s, paperId, cellId) => { const r = cellAt(s, cellKey(paperId, cellId)); return r ? valueOf(s, r) : undefined; };
// `v` as valueOf gives it
const shownOf = (c, v, pr) => v && !retyping(v, pr) ? (v.availability === 'not_found' ? 'NR' : numeric(c) && v.value != null && v.value !== '' ? String(v.value) : String(v.reported ?? '')) : pr ? String(pr.value ?? '') : '';

/**
 * A cell of the grid. Its state is drawn by weight, fill and rule, never hue (redesign §1.3): a proposal waiting is ink-2 with a dotted
 * underline, a disagreement heavier on a fill, not reported "NR" in ink-3, a broken rule the warning corner, an empty cell blank.
 */
const openAttr = (p, c) => cellIsOpen(`${p.id}|${c.id}`) ? ' data-open' : '';   // a long value opened with Show all
function cellHtml(p, c, v, pr) {
  const isSel = sel && sel.paperId === p.id && sel.columnId === c.id;
  // a further arm's input, for a study without that arm: nothing to fill (lib/multi-arm.mjs)
  if (c.arm && !multiArmOf(get(), p.id)?.arms.some(a => a.id === c.arm)) return '<td class="cell na"></td>';
  // double extraction: whose entries the table shows (./extraction-double.mjs)
  if (doubleMode()) {
    const d = doubleCell(get(), p.id, c.id, c);
    const dcls = ['cell', numeric(c) ? 'num' : '', isSel ? 'sel' : '', d.cls ? `dx-${d.cls}` : '', ruleClass(p.id, c.id)].filter(Boolean).join(' ');
    return `<td class="${dcls}" data-cell="${esc(p.id)}|${esc(c.id)}" tabindex="-1"${d.title ? ` title="${esc(d.title)}"` : ''}${openAttr(p, c)}>${clampHtml(d.text, `${p.id}|${c.id}`)}</td>`;
  }
  const why = disagreeCells.get(cellKey(p.id, c.id));   // a disagreement: its reasons after the value
  const state = why ? 'conflict' : retyping(v, pr) ? 'proposed' : v?.availability === 'not_found' ? 'nr' : pr && !v ? 'proposed' : '';
  const cls = ['cell', numeric(c) ? 'num' : '', isSel ? 'sel' : '', state, ruleClass(p.id, c.id)].filter(Boolean).join(' ');   // cell rules: ruleClass
  const shown = shownOf(c, v, pr), written = String(v?.reported ?? pr?.value ?? '');
  // a cell coded to a scale names the scale in full (lib/scale-names.mjs): its name, range, direction and rater
  const scale = c.vocabulary === 'instruments' && typeof v?.value === 'string' && v.availability !== 'not_found' ? scaleTitleOf(get(), v.value) : '';
  const title = [retyping(v, pr) ? `Read again from “${pr.was ?? written}”: Enter accepts, R rejects` : '', scale, written !== shown && !retyping(v, pr) ? written : '', ...(why || []), state === 'nr' || !v ? requestedText(get(), p.id, columnIdOf(c.id)) : ''].filter(Boolean).join('; ');   // and when its value was asked of the authors   // the cell shows its whole value: the tooltip adds what it does not (the value as reported, the reasons)
  return `<td class="${cls}" data-cell="${esc(p.id)}|${esc(c.id)}" tabindex="-1"${title ? ` title="${esc(title)}"` : ''}${openAttr(p, c)}>${clampHtml(shown, `${p.id}|${c.id}`)}</td>`;
}

let openedFor = -1;   // the project generation whose Extraction already looked for the table that holds its data
let pickedFor = -1;   // the project generation in which the person picked a table from the menu
/**
 * The table in view. A project's first Extraction opens the table that holds its values when the built-in one holds none (a page of zeros is
 * not where the data is), and so does a table that is gone (an evidence update replaced it, it was removed elsewhere, nothing was chosen).
 * The title bar (page()) asks before the page is drawn, so both read the table from here.
 */
function currentTable(st = get()) {
  const fresh = openedFor !== projectGeneration();
  if (fresh) openedFor = projectGeneration();
  // the built-in table nobody picked gives way to a table that gains the data while the page is open (4 Dec 2026: a pooled case review's
  // new Study characteristics table filled beside "0 of 402 cells"); a table the person picked stays
  const id = tableToShow(templateId, st, { fresh: fresh || pickedFor !== projectGeneration() }); if (id !== templateId) setTemplate(id);
  return templateId;
}
/** The included studies among `list` (all of them before screening has decisions): what the table's counts are of. */
const includedOf = (st, list) => { const inc = new Set(studies(st).map(p => p.id)); return list.filter(p => inc.has(p.id)); };

/**
 * The table in view as plain values, for the title bar (page()) and the page (render()): its studies, those that the filter, an arrival, the
 * rules and Pending leave, what is proposed and how many values it holds. The rules are checked here, before any cell is drawn (plan G1, G5).
 * The counts are of the included studies; a record outside them that still holds a value is listed, so nothing is hidden, but not counted.
 */
// The title bar (page()) and the page (render()) of one draw read the same model: it is kept until the draw's task ends.
let modelMemo = null;
function tableModel(st = get()) {
  if (modelMemo?.st === st && modelMemo.version === getVersion()) return modelMemo.value;
  const value = tableModelOnce(st);
  modelMemo = { st, version: getVersion(), value };
  queueMicrotask(() => { modelMemo = null; });
  return value;
}
// These table-wide counts survive filtering, sorting, and the first draw's separate preparation tasks.
let valueStatsMemo = null;
function tableValueStats(st, all, colIds) {
  const version = getVersion();
  if (!inUpdate() && valueStatsMemo?.all === all && valueStatsMemo.version === version && valueStatsMemo.id === templateId) return valueStatsMemo.stats;
  const counted = includedOf(st, all), inc = new Set(counted.map(p => p.id));
  let valueCount = 0;
  const unlockedStudies = new Set(), populated = new Set();
  for (const r of cellsOf(st)) {
    if (!colIds.has(r.column)) continue;
    populated.add(r.column);
    if (inc.has(r.study)) valueCount++;
    if (!isCellLocked(st, r)) unlockedStudies.add(r.study);
  }
  const stats = { counted, inc, valueCount, unlockedStudies, populated };
  if (!inUpdate()) valueStatsMemo = { all, version, id: templateId, stats };
  return stats;
}
function tableModelOnce(st) {
  currentTable(st);
  const t = templateById(templateId), cols = columnsOf(templateId), rowsMode = !isTransposed(templateId, st);
  const all = tableStudies(st, templateId);
  // by study, arm cells ("column@arm2") included (lib/proposals.mjs)
  const { all: pendingIn, imported: importedIn, list: pendList } = pendingStudies(templateId);
  const colIds = new Set(cols.map(c => c.id));
  // arm and outcome entries share their base field; the suffixes repeat across studies (Sham: 65,449 entry keys, 1,000 or so suffixes)
  const bases = new Map(), baseColumn = id => {
    if (colIds.has(id)) return id;
    let b = bases.get(id);
    if (b === undefined) bases.set(id, (b = /[@~]/.test(id) ? columnIdOf(id) : id));
    return b;
  };
  const { counted, inc, valueCount, unlockedStudies, populated: acceptedFields } = tableValueStats(st, all, colIds);
  const pend = new Set(), populated = new Set(acceptedFields);
  for (const item of pendList) {
    pend.add(cellKey(item.paperId, item.columnId));
    populated.add(baseColumn(item.columnId));
  }
  let matched = findStudies(all, filter, valueHay(st, colIds));   // the box finds a study by what its cells hold too
  if (arrivedIds) matched = matched.filter(p => arrivedIds.has(p.id));
  checkRules({ ...t, columns: cols }, st, templateId === 'default' ? all : null); matched = rulesFilter(matched);   // cell rules: check before cells are drawn; required fields (plan G1)
  if (pendingOnly) matched = matched.filter(p => pendingIn.has(p.id));
  const disagree = disagreementsIn(st, colIds);
  if (disagreeOnly) matched = matched.filter(p => disagree.studies.has(p.id));
  if (gridShow) { const keep = gridKeep(hubOf({ st, cols, counted, pend }, null)); if (keep) matched = matched.filter(p => keep.has(p.id)); }
  // the values chosen in column heads (one column's values either-or, columns all-of), then the order a head chose; the counts are the data
  // summary's over the included studies (views/extraction-summary.mjs), so a choice reads the same in both places
  const summary = { templateId, cols, all: counted, st };
  const summaries = () => summaryAll(summary).fields;
  if (filterCount(colFilters)) { const kept = keptByColumns(colFilters, summaries()); if (kept) matched = matched.filter(p => kept.has(p.id)); }
  const sortCol = sortBy && cols.find(c => c.id === sortBy.col);
  if (sortCol) matched = sortStudies(matched, { dir: sortBy.dir, numeric: numeric(sortCol) }, p => shownOf(sortCol, cellValue(st, p.id, sortCol.id), proposalFor(p.id, sortCol.id)));
  // the field that is the study's own name is the row's head and its tooltip, not a column of its own
  const studyCol = studyColumnOf(cols, all, (p, c) => cellValue(st, p.id, c.id)?.reported);
  // a column that numbers or codes the studies (#, ID) comes first, as a spreadsheet's row number does (component review item 8)
  const named = studyCol ? cols.filter(c => c.id !== studyCol) : cols, gridCols = [...named.filter(isIdColumn), ...named.filter(c => !isIdColumn(c))];
  return { st, t, cols, gridCols, studyCol, rowsMode, all, counted, matched, shownCount: matched.filter(p => inc.has(p.id)).length, pend, pendingIn, importedIn, colIds, valueCount, populated, unlockedStudies, disagree, summary, summaries };
}
/** The disagreements of the table's columns: cell key -> reasons, and the studies that hold one. */
// Once per project version and set of columns, shared by every redraw and command.
let disagreeMemo = null;
function disagreementsIn(st, colIds) {
  const key = `${getVersion()}|${[...colIds].join(',')}`;
  if (disagreeMemo?.st === st && disagreeMemo.key === key) return disagreeMemo.value;
  const value = disagreementsOnce(st, colIds);
  disagreeMemo = { st, key, value };
  return value;
}
function disagreementsOnce(st, colIds) {
  const cells = new Map(), studies = new Set();
  for (const item of adjudicationItems(st, 'extraction')) {
    if (!keyInColumns(item.key, colIds)) continue;
    cells.set(item.key, item.reasons);
    studies.add(addressParts(item.key).study);
  }
  return { cells, studies };
}
/** The studies a grid view keeps, from the Overview's counts: null when the view has nothing to read (no proof state yet). */
function gridKeep(h, show = gridShow) {
  if (show === 'blank') return new Set(h.value.studyRows.filter(r => r.empty).map(r => r.id));
  if (show === 'unproven') return h.proof ? new Set(h.proof.rows.filter(r => r.open).map(r => r.id)) : null;
  return null;
}
// the Overview's counts: once per project version, table and scenario (a pass over every cell of every included study)
let hubMemo = null;
// the arm cells under the study cells: the summaries' index when they already hold it this version, else Progress makes its fields' own
const hubArms = m => (summaryArmsReady(m.st) ? summaryArms(m.st) : undefined);
/** The patient table against the included studies: { patients, studies (with a patient), cells, quoted, other (patients of no included study) }. */
function patientsOf(st, studies) {
  const pat = patientStudies(st);
  if (!pat.patients) return null;
  const ids = new Set(studies.map(p => p.id));
  let with_ = 0, other = 0;
  for (const [id, r] of pat.byStudy) if (ids.has(id)) with_++; else other += r.patients;
  return { patients: pat.patients, studies: with_, cells: pat.cells, quoted: pat.quoted, other };
}
/**
 * The values behind a Progress count (`list`: 'patient:<status>' or 'study:<status>', 'open' for all left), counted again from the same state by
 * the same functions, so the list holds exactly the number shown; a picked patient value opens Patient data at its row with the PDF at the
 * quote, a study value its cell (`study(id, key)`, the hub's own).
 */
async function openCountedValues(list, m, ctx, study) {
  const [table, status] = String(list).split(':'), memo = hubMemo, state = memo?.proofState;
  if (!state) return;
  const L = await import('./extraction-open-list.mjs');
  // each row shows its cell's quote: the proofs are kept apart (section cellProofs) and read by study
  await withSections(['cellProofs'], () => null);
  const st = get(), label = id => { const p = (st.papers || []).find(x => x.id === id); return p ? p.label || p.title || id : ''; };
  const quoted = (list, study) => { const e = (Array.isArray(list) ? list : list ? [list] : []).find(x => x && String(x.quote ?? '').trim());
    return e ? { quote: String(e.quote), page: e.page, from: e.doc_id && e.doc_id !== study ? label(e.doc_id) : '' } : null; };
  let items;
  if (table === 'patient') {
    const t = projectPatientProofTotals(state, st, { collect: status === 'open' ? OPEN_ORDER : status });
    await loadProofsOf(st, (t?.items || []).map(i => i.study).filter(Boolean));
    items = L.patientItems(t, patientReports(st), tableColumns(st, 'patients'), status, (row, column, study) => quoted(patientEvidence(st, row, column), study));
  } else {
    await loadProofsOf(st, (memo.proof?.rows || []).map(r => r.id));
    items = L.studyItems(memo.proof, m.cols, valueKey, status, (study, column) => quoted(proofOf(st, { study, column })?.evidence, study));
  }
  const picked = await L.openValueList({ title: L.listTitle(table, status), items });
  if (!picked) return;
  if (table === 'patient') (await import('./patients.mjs')).openCellAtQuote(picked[0], picked[1], ctx);
  else study(picked[0], picked[1]);
}
function hubOf(m, onProofChange) {
  const key = `${getVersion()}|${templateId}|${currentScenario(m.st)}`;
  if (hubMemo?.st !== m.st || hubMemo.key !== key) {
    hubMemo = {
      st: m.st, key, value: hubCounts({ ...m, arms: hubArms(m) }), people: personChecks(m.st, m.counted),
      proofState: null, proof: null, patientProof: null,
    };
  }
  // The project version covers the current values, columns and study labels; the file reader replaces its state on a new proof.
  const state = proofState(onProofChange);
  if (hubMemo.proofState !== state) {
    hubMemo.proof = state ? openValues(state, m.counted.map(p => ({ id: p.id, label: p.label || p.title || 'Untitled', pdf: p.pdf || p.pdfRel })),
      { id: templateId, legacyTable: m.st.templates?.[0]?.id, columns: m.cols, cellValue: r => valueOf(m.st, r) }) : null;
    // the patient table's cells as the checker left them (lib/patient-proof.mjs): its declared columns, every row
    hubMemo.patientProof = state?.patients ? projectPatientProofTotals(state, m.st) : null;
    hubMemo.proofState = state;
  }
  return hubMemo;
}
/** The cells of a study, each arm's own included: what double extraction compares and what Lock takes. */
const cellIdsFor = m => p => m.rowsMode ? studyCellIds(m.st, m.t, p.id, m.cols) : m.cols.map(c => c.id);
/** The accepted values of the studies in view that are not yet locked. */
function* lockableKeys(m) {
  const idsFor = cellIdsFor(m);
  for (const paper of m.matched) {
    if (!m.unlockedStudies.has(paper.id)) continue;
    for (const id of idsFor(paper)) {
      const key = cellKey(paper.id, id), r = cellAt(m.st, key);
      if (r && !isCellLocked(m.st, r)) yield key;
    }
  }
}

/** The count beside the title: the studies (of all while narrowed) and the values the table holds; what does not fit the 24ch slot goes. */
export function statusText(shown, all, values) {
  const studies = shown === all ? plural(all, 'study', 'studies') : `${num(shown)} of ${plural(all, 'study', 'studies')}`;
  const full = `${studies}, ${plural(values, 'value')}`;
  return full.length <= 24 ? full : studies.length <= 24 ? studies : plural(shown, 'study', 'studies');
}

/**
 * The title bar, from plain values (page()): the table as its title (a picker when there are several), the count, Fields on the built-in
 * table and Fill as the page's one primary (Stop while a run goes); the table's other commands in its More, destructive ones last.
 * `run` holds the handlers by id.
 */
export function pageSpec(m, run = {}) {
  const on = id => run[id] || (() => {});
  const e = (id, label, more = {}) => ({ id, label, ...more, run: on(id) });
  const overview = m.view === 'overview' && !m.empty;
  return { title: m.name, ...(m.tables > 1 ? { titleMenu: on('pick'), titleNoun: 'table' } : {}),
    // the count beside the title only while the table is narrowed ("2 of 65 studies"): unnarrowed, the status bar counts the studies
    ...(m.status && m.narrowed ? { status: { text: m.status, ch: 24 } } : {}),
    // Find: the tools row, closed until asked for; the title bar draws it beside the panel toggles, pressed while the row is open or narrows the table
    ...(m.empty || overview ? {} : { find: { pressed: !!m.finding, run: on('ext-find') } }),
    actions: m.empty ? [] : [
      // the other view and the data summary: buttons, so a narrow bar folds them into More (a view switch never folds)
      overview ? e('ext-to-table', 'Table', { icon: 'table' }) : e('ext-to-overview', 'Overview', { icon: 'scan' }),
      // what the studies hold, field by field (./extraction-summary.mjs): a button on Overview, in More beside the table (three acts at most)
      ...(overview ? [e('summary', 'Summary', { icon: 'pie' })] : []),
      ...(m.isDefault && !overview ? [e('fields-toggle', 'Fields', { icon: 'plus', pressed: !!m.showFields, attrs: { 'aria-expanded': String(!!m.showFields) } })] : []),
      // Fill and Stop share the slot and the width: a run that starts or ends moves nothing
      // (one label width, 4ch, for both words: 'Stop' sets wider than 'Fill', and the act would grow by its difference when a run starts)
      // Overview carries Fill in its Model extraction section; Stop stays here while a run goes
      m.running ? e('fill-stop', 'Stop', { icon: 'stop', role: 'primary', labels: ['Stop', 'Fill'], dynamic: true })
        : overview ? null : e('fill', 'Fill', { icon: 'run', role: 'primary', labels: ['Fill', 'Stop'], dynamic: true, disabled: !m.canFill, attrs: { 'aria-haspopup': 'dialog', 'aria-expanded': 'false' } })].filter(Boolean),
    overflow: m.empty ? [] : [
      // the studies a picked protocol scenario adds, listed after main's: unchecking shows main's alone
      ...(m.scenario ? [e('ext-scenario', `Studies ${m.scenario} adds`, { kind: 'toggle', checked: true }), '-'] : []),
      ...(overview ? [] : [e('summary', 'Summary', { icon: 'pie' })]),
      // the scales the outcomes are coded to, and what the review does with each (./extraction-scales.mjs)
      ...(m.scales ? [e('ext-scales', 'Scales')] : []), ...(overview && !m.scales ? [] : ['-']),
      e('ext-export', 'Export…', { disabled: !m.shown }),
      // the studies and fields in view as a table of the paper's package (views/package-view.mjs); a named table only, as the package reads s.templates
      ...(m.isDefault ? [] : [e('ext-make-table', 'Make a table from this view…', { disabled: !m.shown })]),
      // a request to each study's corresponding author for what it does not report (research tools review row 20): nothing is sent
      ...(m.requests != null ? [e('ext-requests', m.requests ? `Draft requests for ${plural(m.requests, 'study', 'studies')}…` : 'Draft data requests…', { disabled: !m.requests })] : []),
      '-',
      ...(m.isDefault ? [e('from-abs', 'From abstracts', { disabled: !m.canAbstract })] : []),
      e('import-tbl', 'Import table file…'),
      e('update-tbl', 'Update from a newer version…', { disabled: m.isDefault }),   // the source workbook's later version in the folder (./evidence-update-ui.mjs)
      e('add-cols', 'Add columns from a file…'),
      '-',
      ...(m.rules || []),   // cell rules: Table rules, Suggest fixes, each with its run
      e('ext-accept-clean', 'Accept clean cells', { disabled: !m.clean }),   // what a batch stamped clean, after a counted confirmation
      '-',
      e('ext-transpose', 'Fields as rows', { kind: 'toggle', checked: !!m.transposed }),
      e('ext-columns', 'Columns…', { disabled: !m.canColumns }),   // which fields are columns; the others are in each study's row detail
      // double extraction and locks (plan G4)
      e('ext-double', 'Double extraction', { kind: 'toggle', checked: !!m.double }),
      e('ext-lock', 'Lock accepted values', { disabled: !m.lockable }),
      '-',
      // the table's shape as a file, to reuse in another review (plan G1)
      e('ext-def-export', 'Export table definition'),
      e('ext-def-import', 'Import table definition…'),
      e('ext-clear', 'Clear values', { danger: true, disabled: !m.values }),
      ...(m.isDefault ? [] : [e('ext-remove', 'Remove table', { danger: true })])] };
}

let host = { el: null, ctx: null };   // the page as last drawn: the title bar's commands act on it
// The context a title-bar command runs with: the shell's, read when the command runs (the bar is declared before the page is first drawn).
const live = rerender => new Proxy({}, { get: (_, k) => (host.ctx || { rerender, refreshCounts: () => {}, openDetails: () => {}, go: () => {}, say: () => {} })[k] });

/** The page as Fill sees it: the table, the selected cell, the studies on show and all of them. */
const fillPage = m => ({ templateId, sel, shownIds: m.matched.map(p => p.id), all: m.all });

/** The table's commands, by id: each reads the table as it is when it runs. */
function commands(ctx) {
  const now = () => tableModel();
  const exportCsv = m => downloadCsv(
    [['Study', ...m.cols.map(c => labelWithUnit(c))], ...m.matched.map(p => [p.label, ...m.cols.map(c => cellValue(m.st, p.id, c.id)?.reported ?? '')])],
    `${m.t.name.toLowerCase().replace(/\W+/g, '-')}.csv`);
  const exportCodebook = async (m, how) => {
    const rows = codebookRows(get(), m.cols);
    if (how === 'csv') { saveFile(codebookCsv(rows), 'extraction-codebook.csv', 'text/csv'); return; }
    const { writeDocx } = await import('../lib/docx-write.mjs');
    const blob = await writeDocx({ blocks: codebookBlocks(rows), section: { pageW: 842, pageH: 595 }, styles: null, renderCite: () => '', renderResult: () => null, references: [] });
    await saveFile(blob, 'extraction-codebook.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  };
  const exportLog = m => {
    const byId = recordsById(get()), label = id => byId.get(id)?.label || id;   // one Map, not a scan per row (lib/record-index.mjs)
    const columnOf = id => m.cols.find(c => c.id === id) || m.cols.find(c => c.id === columnIdOf(id)) || { id };
    downloadCsv([['When', 'Study', 'Cell', 'Action', 'From', 'To', 'Reason', 'By'], ...(get().extractionLog || []).map(x => {
      const i = x.key.indexOf(':');
      return [x.at, label(x.key.slice(0, i)), columnOf(x.key.slice(i + 1)).label || x.key.slice(i + 1), x.action, x.from ?? x.value ?? '', x.to ?? '', x.reason || '', x.by || ''];
    })], 'extraction-log.csv');
  };
  return {
    pick: a => showMenu(a, templates().map(x => ({ label: x.name, checked: x.id === templateId, run: () => { setTemplate(x.id); pickedFor = projectGeneration(); ctx.rerender(); } }))),
    'fields-toggle': () => { showFields = !showFields; ctx.rerender(); },
    'ext-to-table': () => { chooseView('table'); ctx.rerender(); },
    'ext-to-overview': () => { chooseView('overview'); ctx.rerender(); },
    'ext-find': () => (findPressed() ? closeFind(ctx) : openFind(ctx)),
    'ext-scenario': () => { pickScenario(MAIN_PROTOCOL); sel = null; ctx.rerender(); },
    summary: () => { openSummary(templateId); ctx.rerender(); },
    'ext-scales': () => openScalesPage(ctx),
    // the table and its tables as files: one entry in More, its formats as a menu where More was
    'ext-export': a => { const m = now(), publication = templateId !== 'default' && m.t.orientation === 'studies-rows'; showMenu(menuAnchor(a), [
      { label: 'Table (CSV)', icon: 'table', run: () => exportCsv(m) },
      ...(templateId === 'default' ? ['-',
        { label: 'Table 1 (Word)', run: () => exportCharacteristics('docx', ctx) },
        { label: 'Table 1 (CSV)', run: () => exportCharacteristics('csv', ctx) },
        { label: 'Copy Table 1', icon: 'copy', run: () => exportCharacteristics('md', ctx) },
        { label: 'Table 1 to manuscript', run: () => exportCharacteristics('ms', ctx) }] : []),
      ...(publication ? ['-', ...evidenceExportItems(templateId, ctx.rerender)] : []),   // arms: publication table, with sources, Word tables
      // the codebook of the fields (plan G1, G8), and the log of locks and amendments (plan G4)
      ...(templateId === 'default' ? ['-', { label: 'Codebook (CSV)', icon: 'table', run: () => exportCodebook(m, 'csv') }, { label: 'Codebook (Word)', run: () => exportCodebook(m, 'docx') }] : []),
      ...((m.st.extractionLog || []).length ? [{ label: 'Extraction log (CSV)', run: () => exportLog(m) }] : []),
    ]); },
    fill: a => openFill(menuAnchor(a), ctx, fillPage(now())),
    'fill-stop': () => stopFill(),
    'ext-make-table': async a => {
      const m = now(), hidden = new Set(columnsHidden(templateId, m.st));
      const view = { templateId, studies: m.matched.map(p => p.id), fields: m.cols.filter(c => !hidden.has(c.id)).map(c => c.id), title: m.t.name };
      const [pv, out] = await Promise.all([import('./package-view.mjs'), import('./outputs.mjs')]);
      pv.addTableFromView(menuAnchor(a), view, (item, part) => {
        out.selectShow('package'); out.openList();
        ctx.go('outputs');
        ctx.say?.(`Table added to ${part.name}: ${plural(view.studies.length, 'study', 'studies')}, ${plural(view.fields.length, 'field')}`);
      });
    },
    'from-abs': () => { const m = now(); fillAbstracts(ctx, { papers: m.matched, columns: m.cols, templateId }); },
    'ext-requests': () => { const m = now(); draftRequests({ papers: m.matched, summaries: m.summaries(), columns: m.cols, only: askedFor(), say: msg => ctx.rerender(msg) }); },
    'add-cols': () => pick({ accept: '.csv,.tsv,.json,.txt' }, async files => {
      try { ctx.rerender(await (await import('../lib/columns-from-file.mjs')).addColumnsFromFile(files[0], templateId)); }   // read only when used: the start-up graph has a size budget
      catch (err) { ctx.rerender(String(err.message || err)); }
    }),
    'update-tbl': () => import('./evidence-update-ui.mjs').then(u => u.updateFromNewer(templateId, ctx)),
    'import-tbl': () => importTable(ctx, (id, r) => { setTemplate(id); ctx.rerender(r ? `${r.proposals} ${r.proposals === 1 ? 'value' : 'values'} proposed${r.note ? `. ${r.note}` : ''}` : ''); }, null, { into: templateId }),
    'ext-accept-clean': () => acceptClean(ctx),
    'ext-transpose': () => { setTransposed(templateId, !isTransposed(templateId)); editing = null; ctx.rerender(); },
    // the fields that are columns: a checked field is a column while the pane has room, an unchecked one is in each study's row detail
    'ext-columns': a => {
      const m = now(), hidden = new Set(columnsHidden(templateId, m.st)), inDetail = new Set(host.grid?.folded || []);
      const set = next => { setColumns(templateId, [...next]); ctx.rerender(); };
      const anchor = menuAnchor(a), pinned = columnsPinned(templateId, m.st);
      showMenu(anchor, [
        { label: 'Keep columns visible', submenu: m.gridCols.map(c => ({
          label: shownLabel(c), checked: pinned.includes(c.id), checkType: 'checkbox',
          run: () => toggleKeepColumn(ctx, c, anchor),
        })) },
        { label: 'Show all columns', disabled: !hidden.size, run: () => set([]) },
        '-',
        ...m.gridCols.map(c => ({ label: shownLabel(c), checked: !hidden.has(c.id), ...(inDetail.has(c.id) ? { meta: 'Row detail' } : {}), run: () => { const next = new Set(hidden); if (next.has(c.id)) next.delete(c.id); else next.add(c.id); set(next); } }))]);
    },
    'ext-double': () => { setDouble(!doubleOn(get())); sel = null; editing = null; ctx.rerender(); },
    'ext-lock': async () => {
      const keys = [...lockableKeys(now())];
      if (!await confirmAsk(`Lock ${keys.length} accepted ${keys.length === 1 ? 'value' : 'values'}?`, { detail: 'A locked value changes only by an amendment with a reason, which is logged.', confirm: 'Lock' })) return;
      lockValues(keys, 'reviewer'); ctx.rerender();
    },
    'ext-def-export': () => { const m = now(); saveFile(new Blob([templateJson({ ...m.t, columns: m.cols })], { type: 'application/json' }), `${(m.t.name || 'table').replace(/[^\w.-]+/g, '_')}.lykos-table.json`, 'application/json'); },
    'ext-def-import': () => pick({ accept: '.json' }, async files => {
      try { const tpl = templateFromJson(await files[0].text()); saveTemplate(tpl); setTemplate(tpl.id); ctx.rerender(`${tpl.name}: ${tpl.columns.length} columns`); }
      catch (err) { ctx.rerender(String(err.message || err)); }
    }),
    'ext-clear': async () => {
      // locked values stay: they change only by amendment (plan G4)
      const { colIds } = now(), clearable = s => cellsOf(s).filter(r => r.outcome == null && colIds.has(r.column) && !isCellLocked(s, r));
      const n = clearable(get()).length;
      // done at once and offered back, as every removal Undo can reverse (lib/undo-removal.mjs; W13 usability review, finding 2)
      const redraw = () => { ctx.rerender(); ctx.refreshCounts(); };
      await removeWithUndo(`Cleared ${n} ${n === 1 ? 'value' : 'values'}`, () => update(s => { for (const r of clearable(s)) deleteCell(s, r); return s; }), redraw);
      redraw();
    },
    'ext-remove': async () => {
      const t = templateById(templateId);
      const id = templateId;
      await removeWithUndo(`Removed the template ${t.name}`, () => { removeTemplate(id); setTemplate('default'); }, () => { setTemplate(id); ctx.rerender(); });
      ctx.rerender();
    },
  };
}
/** Accept clean cells: what a batch stamped clean, after a counted confirmation (More, and the run's notice). */
async function acceptClean(ctx) { const note = await confirmAcceptCleanCells(templateId); if (note) { sel = null; ctx.rerender(note); ctx.refreshCounts(); } }

/** The title bar (lib/topbar.mjs): the table, its count and its commands; the page keeps one tools row (Filter, Pending, the rule filter). */
/** The table in view as the summary reads it: its studies and columns, not narrowed by the filter. */
function summaryModel() {
  const st = get(); currentTable(st);
  return { templateId, name: templateById(templateId).name, st, cols: columnsOf(templateId), all: includedOf(st, tableStudies(st, templateId)), focus: focusCell,
    scale: code => openScalesPage(host.ctx, code, 'summary') };
}
export function page(rerender) {
  // the Scales sub-page: Back to where it was opened from, its count, Add scale
  if (scalesAt) {
    const back = () => { scalesMod?.scalesBack(); scalesAt = null; rerender(); };
    return scalesMod ? scalesMod.scalesSpec({ back, rerender }) : { title: 'Scales', back: { label: 'Back', run: back }, actions: [] };
  }
  // the summary sub-page: Back, its name and counts, Export in More
  if (summaryOpen()) {
    const m = summaryModel();
    return summarySpec({ studies: m.all.length, fields: m.cols.length }, { back: () => { if (!summaryBack() && hubPlace.left != null) hubPlace.back = true; rerender(); }, export: a => summaryExport(menuAnchor(a), m),
      scales: hasScales(m.st) ? () => openScalesPage(live(rerender), null, 'summary') : null });
  }
  // the Word tables sub-page: Back to Extraction and its name
  if (wordTablesOpen()) return wordTablesSpec({ back: () => { closeWordTables(); rerender(); } });
  const m = tableModel(), ctx = live(rerender);
  liveCtx = ctx;
  const template = { ...m.t, columns: m.cols };
  const sc = currentScenario(m.st), scenario = sc === MAIN_PROTOCOL ? '' : scenariosOf(m.st).find(x => x.id === sc)?.name || sc;
  return pageSpec({ name: m.t.name, tables: templates().length, empty: !m.all.length, view, scenario, scales: hasScales(m.st),
    status: m.counted.length ? statusText(m.shownCount, m.counted.length, m.valueCount) : '',
    narrowed: m.counted.length > 0 && m.shownCount < m.counted.length,
    isDefault: templateId === 'default', showFields, finding: findPressed(), shown: m.matched.length, running: fillRun.running,
    canFill: !fillRun.running && m.all.length > 0,
    canAbstract: configured(modelFor('extract')) && m.matched.some(p => p.abstract) && !fillRun.running,
    // the count of studies to ask only when the summaries are worked out already (Extraction's paint took 320 ms in the desktop app after each
    // change of the project, 1 Nov 2026, most of it these for this one label); else More says Draft data requests…
    requests: m.rowsMode && m.matched.length ? (summaryReady({ templateId }) ? studiesMissing(m.matched, m.summaries(), askedFor()) : 0) : null,
    rules: rulesOverflow(ctx, template), clean: cellCounts(m.st, templateId).clean, transposed: !m.rowsMode, double: doubleOn(m.st), lockable: !lockableKeys(m).next().done, values: m.valueCount, canColumns: m.rowsMode && m.gridCols.length > 1 }, commands(ctx));
}
/** The arrival notice goes under the tools row (the page's head is the title bar). */
export const arriveUnder = '#ext-tools';

// ---- typing in a cell -------------------------------------------------------------------------------------------------------

/**
 * Writes what a person typed into a cell; returns '' or why it was not written. "NR" is not reported. A proposal is accepted (edited
 * when the text differs); an accepted value corrected by hand keeps its evidence and says what it was; an empty cell takes a manual value.
 * In double extraction the text is the extractor's own entry.
 */
export function writeTableCell(paperId, columnId, text, column, table = templateId) {
  return writeCellValue(paperId, columnId, text, column, { table, double: doubleMode() });
}

const tdOf = (el, c) => el.querySelector(`td[data-cell="${CSS.escape(`${c.paperId}|${c.columnId}`)}"]`);
/**
 * Selects a cell: the two cells and the inspector change, the page is not drawn again (a table of a thousand studies stays as quick as one
 * of ten). `open` opens Details (a press); a key leaves Details as it is and redraws it when it shows.
 */
function selectCell(el, ctx, next, { open = false, keyboard = false } = {}) {
  const prev = sel ? tdOf(el, sel) : null;
  sel = { paperId: next.paperId, columnId: next.columnId };
  if (!host.pageStudies?.some(p => p.id === sel.paperId)) {
    ctx.rerender(); if (open) ctx.openDetails(); else ctx.refreshDetails?.(); scheduleSelection(el, true); return;
  }
  if (host.grid?.win) host.grid.win.reveal(host.pageStudies.findIndex(p => p.id === sel.paperId));
  host.grid?.reveal(sel, { keyboard });   // a cell in a folded column opens its row detail first
  const td = tdOf(el, sel);
  if (!td) { ctx.rerender(); if (open) ctx.openDetails(); scheduleSelection(el, true); return; }
  prev?.classList.remove('sel'); td.classList.add('sel');
  if (open) ctx.openDetails(); else ctx.refreshDetails?.();
  revealSelectedCell(el, true);
}
/** Starts typing in the selected cell: `initial` is the key that started it (it replaces the value), else the value is kept to edit. */
function startEdit(el, ctx, c, initial = null) {
  if (!c || doubleMode() === 'compare') return false;
  const key = cellKey(c.paperId, c.columnId), at = cellAt(get(), key), v = at ? valueOf(get(), at) : undefined, pr = proposalFor(c.paperId, c.columnId);
  if (at && isCellLocked(get(), at)) { ctx.say?.('Locked: amend it in Details'); return false; }
  const text = initial ?? (doubleMode() ? ownEntry(key) : retyping(v, pr) ? proposedText(pr) : v ? (v.availability === 'not_found' ? 'NR' : String(v.reported ?? '')) : pr ? String(pr.value ?? '') : '');
  sel = { paperId: c.paperId, columnId: c.columnId };
  cellEditBegins(c.paperId);   // the evidence a corrected value keeps, loaded while the person types (lib/cell-write.mjs)
  editing = { ...sel, draft: String(text) };
  return mountEditor(el, ctx);
}
/** Puts the editor in its cell (again, after a repaint): Enter saves and goes down, Tab saves and goes across, Escape leaves it as it was. */
function mountEditor(el, ctx, { reveal = true } = {}) {
  const td = editing && tdOf(el, editing);
  if (!td) { editing = null; return false; }
  const column = columnsOf(templateId).find(x => x.id === columnIdOf(editing.columnId)) || { id: editing.columnId, type: 'text', label: '' };
  const study = get().papers.find(p => p.id === editing.paperId)?.label || '';
  // the cell keeps its text, hidden, under the field: the column keeps its width and nothing beside it moves
  td.classList.add('editing'); td.removeAttribute('title');
  td.innerHTML = `<span class="ext-cell-held" aria-hidden="true">${esc(td.textContent)}</span><input class="ext-cell-input" value="${esc(editing.draft)}" aria-label="${esc([column.label, study, doubleMode() ? entryLabel() : ''].filter(Boolean).join(', '))}" spellcheck="false" autocomplete="off"${numeric(column) ? ' inputmode="decimal"' : ''}>`;
  const input = td.querySelector('input');
  input.focus({ preventScroll: true });
  input.setSelectionRange(input.value.length, input.value.length);   // the caret at the end, as F2 leaves it in a spreadsheet
  if (reveal) td.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const save = () => {
    const at = editing; if (!at) return true;
    const why = writeTableCell(at.paperId, at.columnId, input.value, column);
    if (why) { ctx.say?.(why); input.setAttribute('aria-invalid', 'true'); return false; }
    editing = null; return true;
  };
  input.oninput = () => { if (editing) editing.draft = input.value; input.removeAttribute('aria-invalid'); };
  input.onkeydown = e => {
    if (e.isComposing) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); editing = null; ctx.rerender(); scheduleSelection(el, true); return; }
    if (e.key !== 'Enter' && e.key !== 'Tab') return;
    e.preventDefault(); e.stopPropagation();
    if (!save()) return;
    host.move?.(e.key === 'Enter' ? (e.shiftKey ? -1 : 1) : 0, e.key === 'Tab' ? (e.shiftKey ? -1 : 1) : 0);
    ctx.rerender(); ctx.refreshCounts?.(); scheduleSelection(el, true);
  };
  // A press elsewhere saves what was typed and shows it in the cell at once; the press itself repaints the page. A repaint that removed
  // the editor (a run going on) or the window losing focus keeps the draft: the editor comes back with the page.
  input.onblur = () => {
    if (!editing || !input.isConnected || !document.hasFocus()) return;
    if (!save()) return;
    const v = cellValue(get(), sel.paperId, sel.columnId), pr = proposalFor(sel.paperId, sel.columnId);
    td.classList.remove('editing', 'proposed'); td.textContent = shownOf(column, v, doubleMode() ? null : pr);
    ctx.refreshCounts?.();
  };
  return true;
}

// ---- the grid's own tools: the row's number and selection, the line under each column, column menus, views, selection, requests -----

/** The fields a request asks for when the table is narrowed to studies that do not report them (a head's Not reported or Empty). */
const askedFor = () => new Set(Object.entries(colFilters).filter(([, keys]) => keys.some(k => k === 's:nr' || k === 's:empty')).map(([id]) => id));
const LEAD_W = 72;   // the first column: the row's number, its tick while studies are being selected, and the row's More (research-views.css .ext-lead)
/** The first column: the row's number at rest, its tick while pointed at or while any study is ticked, and the row's More. */
function leadColumn(papers, offset, filtered) {
  const at = new Map(papers.map((p, i) => [p.id, offset + i + 1]));
  const allOn = rowSel.size >= filtered.length && filtered.length > 0 && filtered.every(p => rowSel.has(p.id));
  return { width: LEAD_W,
    head: () => `<td class="ext-lead"><input type="checkbox" class="ext-row-check" data-row-all aria-label="Select every filtered study"${allOn ? ' checked' : ''}></td>`,   // a cell, not a column header: the headers are the fields'
    cell: p => {
      const name = p.label || p.title || 'study', on = rowSel.has(p.id);
      return `<td class="ext-lead"${on ? ' data-on' : ''}><span class="ext-lead-in"><span class="ext-lead-slot"><span class="ext-rownum" aria-hidden="true">${at.get(p.id)}</span><input type="checkbox" class="ext-row-check" data-row-check="${esc(p.id)}" aria-label="${esc(`Select ${name}`)}"${on ? ' checked' : ''}></span><span class="ext-lead-more">${uiRowEnd({ more: { label: `More for ${name}`, attrs: { 'data-row-more': p.id } } })}</span></span></td>`;
    },
    blank: () => '<td class="ext-lead" aria-hidden="true"></td>' };
}

// the line under each column counts the studies shown, so a filter's studies are what it describes (lib/extraction-columns.mjs columnFooter)
let footMemo = { key: '', out: null };
const footKey = m => `${getVersion()}|${libraryStamp()}|${templateId}|${m.matched.map(p => p.id).join(',')}`;
function shownSummaryInput(m) {
  const kinds = Object.fromEntries(m.summaries().map(f => [f.id, { kind: f.kind, reason: f.reason, markers: f.markers }]));
  // the summaries count the included studies, as All does; a record outside them that still holds a value is listed, not counted
  const inc = new Set(m.counted.map(p => p.id));
  return { ...summaryInput({ ...m.summary, all: m.matched.filter(p => inc.has(p.id)) }), kinds };
}
function shownSummaries(m) {
  const key = footKey(m);
  if (footMemo.key !== key) footMemo = { key, out: summarise(shownSummaryInput(m)).fields };
  return footMemo.out;
}
async function primeShownSummaries(m, options) {
  const key = footKey(m);
  if (footMemo.key === key) return true;
  const out = await summariseInParts(shownSummaryInput(m), options);
  if (!out || !options.alive() || footKey(m) !== key) return false;
  footMemo = { key, out: out.fields };
  return true;
}
function footRow(m) {
  if (!m.rowsMode || !m.matched.length) return null;
  const byId = new Map(shownSummaries(m).map(f => [f.id, f]));
  const other = m.matched.length - m.shownCount;   // listed records that are no included study (counted apart, as All counts)
  return { head: () => `<th scope="row" class="ext-colsum">${esc(plural(m.shownCount, 'study', 'studies') + (other > 0 ? `, ${plural(other, 'other record')}` : ''))}</th>`,
    // an outcome statistic holds no study's cell to count: its values are its entries', counted per instrument in the Data summary
    cell: c => { if (c.group === 'outcome') return '<td class="ext-colsum"></td>';
      const ft = columnFooter(byId.get(c.id));
      return `<td class="ext-colsum${numeric(c) ? ' num' : ''}"${ft.title ? ` title="${esc(ft.title)}"` : ''}><span class="ext-colsum-n">${esc(ft.count)}</span>${ft.stat ? `<span class="ext-colsum-stat">${esc(ft.stat)}</span>` : ''}</td>`; } };
}

/** What a saved view of this page holds: the table, the filter, Show, the column filters, the sort and the columns put away. */
const viewState = (st = get()) => ({ templateId, filter, show: shownFilter(), cols: colFilters, sort: sortBy, hidden: columnsHidden(templateId, st), ...(columnsPinned(templateId, st).length ? { pinned: columnsPinned(templateId, st) } : {}) });
function applyView(v) {
  if (v.templateId && templateById(v.templateId)) setTemplate(v.templateId);
  filter = String(v.filter || ''); pendingOnly = v.show === 'pending'; disagreeOnly = v.show === 'disagree'; showRules(v.show === 'rules');
  colFilters = v.cols && typeof v.cols === 'object' ? structuredClone(v.cols) : {}; sortBy = v.sort?.col ? { col: v.sort.col, dir: v.sort.dir < 0 ? -1 : 1 } : null;
  setColumns(templateId, v.hidden || [], v.pinned || []);
  findOpen = true; view = 'table';
}
function viewsMenu(anchor, ctx) {
  const narrowed = !!filter || !!shownFilter() || filterCount(colFilters) > 0 || !!sortBy;
  showMenu(anchor, [...viewMenuItems('extraction', { current: viewState(), apply: applyView, ask: (title, value) => ask(title, { value, placeholder: 'Name', confirm: 'Save' }), done: () => ctx.rerender() }),
    ...(narrowed ? ['-', { label: 'Clear filters and sort', run: () => { filter = ''; pendingOnly = false; disagreeOnly = false; showRules(false); colFilters = {}; sortBy = null; findOpen = true; ctx.rerender(); } }] : [])],
  { align: 'end', minWidth: 200 });
}

function toggleKeepColumn(ctx, column, anchor) {
  const pinned = new Set(columnsPinned(templateId)), keep = !pinned.has(column.id);
  if (keep) pinned.add(column.id); else pinned.delete(column.id);
  setColumns(templateId, columnsHidden(templateId).filter(id => id !== column.id), [...pinned]);
  ctx.rerender(keep ? `${shownLabel(column)} takes priority when space is limited` : 'Column priority reset');
  requestAnimationFrame(() => {
    const head = document.querySelector(`#view [data-col-menu="${CSS.escape(column.id)}"]`);
    (head || (anchor.isConnected && anchor) || document.querySelector('#view [data-col-menu]'))?.focus();
  });
}

/** A column's head menu: its values with their counts as filters (several columns combine), its sort, and the field's own commands. */
function columnMenu(anchor, ctx, colId) {
  const m = tableModel(), c = m.cols.find(x => x.id === colId); if (!c) return;
  const f = m.summaries().find(x => x.id === colId), on = new Set(colFilters[colId] || []);
  const choices = f ? columnChoices(f, { states: true }).filter(x => x.ids.length).slice(0, 30) : [];
  // a choice keeps the menu where it was: the page is drawn again and the menu opens on the new head
  const again = () => requestAnimationFrame(() => { const b = document.querySelector(`#view [data-col-menu="${CSS.escape(colId)}"]`); if (b) columnMenu(b, ctx, colId); });
  const set = next => { colFilters = next; rowSel.clear(); ctx.rerender(); };
  const sortItem = (label, dir) => ({ label, checked: sortBy?.col === colId && sortBy.dir === dir, run: () => { sortBy = sortBy?.col === colId && sortBy.dir === dir ? null : { col: colId, dir }; ctx.rerender(); } });
  const hidden = columnsHidden(templateId, m.st);
  showMenu(anchor, [
    ...(choices.length ? [{ heading: 'Show studies with' }, ...choices.map(x => ({ label: x.label, meta: num(x.ids.length), checked: on.has(x.key), checkType: 'checkbox', run: () => { set(toggleFilter(colFilters, colId, x.key)); again(); } })),
      ...(on.size ? [{ label: 'Clear filter', run: () => { const next = { ...colFilters }; delete next[colId]; set(next); } }] : []), '-'] : []),
    sortItem(numeric(c) ? 'Sort low to high' : 'Sort A to Z', 1), sortItem(numeric(c) ? 'Sort high to low' : 'Sort Z to A', -1),
    '-',
    { label: 'Duplicate field', run: () => duplicateColumn(ctx, c) },
    ...(templateId !== 'default' || c.custom ? [{ label: 'Field kind…', run: () => import('./extraction-kinds.mjs').then(x => x.fieldKindDialog(ctx, c.id)) }] : []),   // a built-in field keeps its kind
    { label: 'Lists of terms…', run: () => import('./extraction-kinds.mjs').then(x => x.listsDialog(ctx)) },
    // the scales of the outcomes, the instrument map among them (plan G3a): the Scales sub-page
    ...(templateId !== 'default' && (/[._]o\d+_outcome$/.test(c.id) || c.vocabulary === 'instruments') ? [{ label: 'Scales', run: () => openScalesPage(ctx) }] : []),
    ...(m.rowsMode && m.gridCols.length > 1 ? [{ label: 'Keep column visible', checked: columnsPinned(templateId, m.st).includes(c.id), checkType: 'checkbox', run: () => toggleKeepColumn(ctx, c, anchor) }, { label: 'Hide column', run: () => { setColumns(templateId, [...hidden, c.id]); ctx.rerender(`${shownLabel(c)} is in each study's row detail`); } }] : []),
    ...(templateId === 'default' ? [{ label: 'New field from words…', run: () => import('./extraction-field-words.mjs').then(x => x.fieldFromWords(ctx)) }] : []),
  ], { align: numeric(c) ? 'end' : 'start', minWidth: 220 });
}

/** Duplicate field (research tools review row 5): the field's type, levels, unit and definition under "<name> (copy)", with no values. */
function duplicateColumn(ctx, c) {
  const label = `${c.label} (copy)`, attrs = Object.fromEntries(['unit', 'required', 'min', 'max', 'allowed', 'pattern', 'definition', 'instructions'].filter(k => c[k] != null).map(k => [k, c[k]]));
  if (templateId === 'default') {
    const id = addField({ label, type: TYPES.some(([t]) => t === c.type) ? c.type : 'text', options: c.options || [], ...attrs });
    ctx.rerender(id ? `${label} added` : ''); return;
  }
  const t = templateById(templateId), cols = t.columns || [], at = cols.findIndex(x => x.id === c.id);
  let id = `${c.id}_copy`, n = 1; while (cols.some(x => x.id === id)) id = `${c.id}_copy${++n}`;
  saveTemplate({ ...t, columns: [...cols.slice(0, at + 1), { ...c, id, label }, ...cols.slice(at + 1)] });
  ctx.rerender(`${label} added`);
}

/** A study's row More: its data request, its paper. */
const outcomeDialogs = () => import('./extraction-outcomes.mjs');
/** Pick a field without disturbing the study filter or changing either entry of a blinded extraction. */
async function goToField(ctx, paperId) {
  const initial = tableModel(), table = templateId, generation = projectGeneration();
  let study = initial.matched.find(p => p.id === paperId);
  if (!study && initial.matched.length === 1) study = initial.matched[0];
  if (!study && initial.matched.length) {
    const { askRecord } = await import('../lib/record-picker.mjs');
    const id = await askRecord('Choose study', { records: initial.matched });
    study = initial.matched.find(p => p.id === id);
  }
  if (!study || projectGeneration() !== generation || templateId !== table) return;
  const { findField } = await import('./extraction-find-field.mjs');
  const columnId = await findField(study, initial, { selected: sel?.paperId === study.id ? sel.columnId : null, label: shownLabel, fieldPreview: id => {
    if (doubleMode()) return '';
    const value = cellValue(initial.st, study.id, id), pr = proposalFor(study.id, id);
    if (!value) return pr ? 'Pending proposal' : 'Empty';
    return value.availability === 'not_found' ? 'Not reported' : String(value.reported ?? '').slice(0, 120);
  } });
  if (!columnId || projectGeneration() !== generation || templateId !== table || view !== 'table' || !host.el?.isConnected) return;
  const now = tableModel();
  if (!now.matched.some(p => p.id === study.id) || !cellIdsFor(now)(study).includes(columnId)) return;
  selectCell(host.el, ctx, { paperId: study.id, columnId }, { open: true });
}

function rowMenu(anchor, ctx, paperId) {
  const m = tableModel(), p = m.all.find(x => x.id === paperId); if (!p) return;
  const missing = studiesMissing([p], m.summaries());
  showMenu(anchor, [
    { label: 'Go to field…', run: () => goToField(ctx, p.id) },
    { label: 'Request missing data…', disabled: !missing, run: () => draftRequests({ papers: [p], summaries: m.summaries(), columns: m.cols, say: msg => ctx.rerender(msg) }) },
    { label: rowSel.has(p.id) ? 'Deselect' : 'Select', run: () => { if (rowSel.has(p.id)) rowSel.delete(p.id); else rowSel.add(p.id); syncSelection(host.el); } },
    ...(p.pdf || p.pdfRel ? [{ label: 'Open paper', run: () => ctx.openDocument(p.id) }] : []),
    // a study's outcomes (G3a): add one, or code one's instrument again (views/extraction-outcomes.mjs, loaded on first use)
    ...(hasOutcomeRows(m.t) && doubleMode() !== 'compare' ? [
      { label: 'Add outcome…', run: () => outcomeDialogs().then(d => d.addOutcomeDialog(templateId, p, { double: doubleMode(), say: msg => ctx.say?.(msg) })) },
      ...(entriesOf(m.t, p.id).some(e => !e.none) ? [{ label: 'Recode instrument…', run: () => outcomeDialogs().then(d => d.recodeOutcomeDialog(templateId, p, { double: doubleMode(), say: msg => ctx.say?.(msg) })) }] : []),
    ] : []),
  ], { align: 'start', minWidth: 200 });
}

/** The selection bar: the count, Draft requests, Accept proposals, Clear selection. Drawn once and shown while a study is ticked. */
function selectionBar() {
  return uiBar({ kind: 'tools', label: 'Selection', id: 'ext-selection', float: 'corner', cls: 'ext-sel',
    status: { id: 'ext-sel-count', text: `${num(rowSel.size)} selected`, ch: 14 },
    actions: [{ id: 'ext-sel-request', label: 'Draft requests', icon: 'draft' }, { id: 'ext-sel-accept', label: 'Accept proposals', icon: 'check-square' },
      { id: 'ext-sel-clear', label: 'Clear selection', icon: 'close', role: 'quiet', keep: true }] });
}
/** Ticks move nothing: the boxes, the bar's count and what it may do change in place, no redraw (the table keeps its scroll). */
function syncSelection(el) {
  if (!el?.isConnected) return;
  const body = el.querySelector('.ext-body'); if (!body) return;
  body.toggleAttribute('data-selecting', rowSel.size > 0);
  body.querySelectorAll('[data-row-check]').forEach(b => { const on = rowSel.has(b.dataset.rowCheck); b.checked = on; b.closest('td')?.toggleAttribute('data-on', on); });
  const shown = host.filtered || [], all = body.querySelector('[data-row-all]');
  if (all) { const n = shown.filter(p => rowSel.has(p.id)).length; all.checked = n > 0 && n === shown.length; all.indeterminate = n > 0 && n < shown.length; }
  const count = body.querySelector('#ext-sel-count'); if (count) count.textContent = `${num(rowSel.size)} selected`;
  if (!rowSel.size) return;
  const m = tableModel(), ids = [...rowSel], papers = m.all.filter(p => rowSel.has(p.id));
  const req = body.querySelector('#ext-sel-request'), acc = body.querySelector('#ext-sel-accept');
  const missing = studiesMissing(papers, m.summaries(), askedFor()), take = acceptableSet(m.st, templateId, ids).take.length;
  if (req) { req.disabled = !missing; req.title = missing ? `Draft requests for ${plural(missing, 'study', 'studies')}` : 'Every study selected reports every field'; }
  if (acc) { acc.disabled = !take; acc.title = take ? `Accept ${plural(take, 'proposal')} with a source` : 'No proposal with a source in the studies selected'; }
}
/** Accept all for a set of studies (row 13): what has a source and passes the rules, after one counted confirmation. */
async function acceptStudies(ctx, ids) {
  const { take, left } = acceptableSet(get(), templateId, ids); if (!take.length) return;
  const studies = new Set(take.map(c => c.paperId)).size;
  if (!await confirmAsk(`Accept ${plural(take.length, 'proposal')}?`, { detail: `${plural(take.length, 'value')} in ${plural(studies, 'study', 'studies')} are accepted with their sources. ${left ? `${plural(left, 'proposal')} without a source or with a broken rule stay proposed.` : 'No proposal is left.'}`, confirm: 'Accept' })) return;
  const r = acceptSet(templateId, ids);
  ctx.rerender(`${plural(r.accepted, 'value')} accepted${r.skipped ? `, ${num(r.skipped)} left for a person (not one clear number)` : ''}`); ctx.refreshCounts();
}
/** The head menus, the row Mores, the ticks, the views picker and the selection bar's commands. */
function wireGridTools(el, ctx, m) {
  const body = el.querySelector('.ext-body'); if (!body) return;
  body.addEventListener('click', e => {
    const h = e.target.closest?.('[data-col-menu]'); if (h) { columnMenu(h, ctx, h.dataset.colMenu); return; }
    const r = e.target.closest?.('[data-row-more]'); if (r) rowMenu(r, ctx, r.dataset.rowMore);
  });
  body.addEventListener('change', e => {
    const one = e.target.closest?.('[data-row-check]'), all = e.target.closest?.('[data-row-all]');
    if (one) { if (one.checked) rowSel.add(one.dataset.rowCheck); else rowSel.delete(one.dataset.rowCheck); }
    else if (all) { for (const p of host.filtered || []) if (all.checked) rowSel.add(p.id); else rowSel.delete(p.id); }
    else return;
    syncSelection(el);
  });
  el.querySelector('#ext-sel-clear')?.addEventListener('click', () => { rowSel.clear(); syncSelection(el); });
  el.querySelector('#ext-sel-accept')?.addEventListener('click', () => acceptStudies(ctx, [...rowSel]));
  el.querySelector('#ext-sel-request')?.addEventListener('click', () => { const t = tableModel(); draftRequests({ papers: t.all.filter(p => rowSel.has(p.id)), summaries: t.summaries(), columns: t.cols, only: askedFor(), say: msg => ctx.rerender(msg) }); });
  el.querySelector('#ext-views')?.addEventListener('click', e => viewsMenu(e.currentTarget, ctx));
  el.querySelector('#ext-accept-shown')?.addEventListener('click', () => acceptStudies(ctx, m.matched.map(p => p.id)));
  syncSelection(el);
}

// ---- a table coming into view, prepared a part per task --------------------------------------------------------------------------------
// The first draw of a table on Sham (115 studies, 30 columns) was one task of about 350 ms (17 Nov 2026): the line under each column (the
// summaries, about 110 ms) and the columns' widths (every cell measured, about 105 ms). Worked out between tasks, the window answers a hover or a
// key between the parts, and the draw that follows is a warm one (76 to 100 ms). A change to the project in between starts it again, twice at
// most, then the page is drawn whole as before; another draw in between takes over.
let drawWhole = false, tableShown = false, restarts = 0, visit = 0;
// the place the shell gave the table's empty first paint (undefined: none asked yet this visit), asked of the shell once, given back with the table
let tablePlace, placeAsk = false, placeBack = false;   // visit: one more each time the page is left (unmount), so parts of a left visit stop   // tableShown: the last draw of this page drew a table (unmount clears it)
// a turn of the event loop: input and a frame go between two parts (a message, not setTimeout(0), which WebKit holds 4 ms when nested)
const turn = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });
const footReady = m => !m.rowsMode || !m.matched.length || footMemo.key === footKey(m);
async function prepareTable(m, opts, el, ctx) {
  const mine = host, v = getVersion(), at = visit, here = () => host === mine && visit === at && el.isConnected;
  const alive = () => here() && getVersion() === v;
  // stopped by a change to the project: prepared again from it, twice at most, then drawn whole; by another draw: that draw goes on
  const stop = () => { if (here()) { drawWhole = ++restarts > 2; if (drawWhole) restarts = 0; ctx.rerender(); } };
  const foot = m.rowsMode && m.matched.length > 0;
  const scheduling = { turn, alive };
  if (foot) {
    await turn(); if (!alive()) return stop();
    summaryIndex(m.st);
    await turn(); if (!alive() || !(await primeSummaryAll(m.summary, scheduling))) return stop();
    await turn(); if (!alive() || !(await primeShownSummaries(m, scheduling))) return stop();
  }
  await turn(); if (!alive()) return stop();
  if (!(await primeGrid({ ...opts, foot }, scheduling))) return stop();
  await turn(); if (!alive()) return stop();
  drawWhole = true; restarts = 0;   // whole whatever it finds: a key the parts could not foresee measures there, once
  ctx.rerender();
}

export function render(el, ctx) {
  // a table already on screen is redrawn whole (an edit, a filter): only a table coming into view is prepared first
  const whole = drawWhole || tableShown; placeBack = drawWhole && tablePlace !== undefined; drawWhole = false; tableShown = false;
  unwatchSelection?.();unwatchSelection=null;cancelAnimationFrame(selectionFrame);
  host = { el, ctx, pageStudies: [], grid: null };
  if (scalesAt) { if (scalesMod) scalesMod.renderScales(el, ctx); else el.innerHTML = ''; return; }
  if (wordTablesOpen()) { renderWordTables(el, ctx); return; }
  if (summaryOpen()) { renderSummary(el, ctx, summaryModel()); return; }
  const m = tableModel(), { st, t, cols, gridCols, studyCol, rowsMode, all, matched, pend, disagree } = m;
  disagreeCells = disagree.cells;
  if (!all.length) {
    const screening = (st.papers || []).length > 0;
    el.innerHTML = emptyState({ icon: 'extraction', title: screening ? 'No included studies' : 'No studies to extract from',
      actions: [screening ? { id: 'e-lib', label: 'Screening', icon: 'screening', primary: true } : { id: 'e-lib', label: 'Library', icon: 'library', primary: true }] });
    el.querySelector('#e-lib').onclick = () => ctx.go(screening ? 'screening' : 'library'); return;
  }
  if (view === 'overview') {
    const { value: h, people, proof, patientProof } = hubOf(m, () => ctx.rerender()), fillCfg = modelFor('fill');
    renderHub(el, h, { model: configured(fillCfg) ? fillCfg.model : '', running: fillRun.running, clean: cellCounts(st, templateId).clean, rules: rulesChoice()?.[1] || '', disagreements: disagree.cells.size, proof, people, patients: patientsOf(st, m.counted), patientProof }, {
      // Fill empty cells: the table shows, and Fill opens on its empty cells once it is drawn (the run fills the cells in view)
      fill: () => { view = 'table'; filter = ''; pendingOnly = false; disagreeOnly = false; sel = null; presetFill('empty'); fillNext = true; ctx.rerender(); },
      review: () => { view = 'table'; pendingOnly = true; ctx.rerender(); },
      clean: () => acceptClean(ctx),
      // a person's checks are made in Screening › Verify, on the list the Left names (W13, finding 1)
      left: (kind, list) => { if (kind === 'patients') { ctx.go('patients'); return; } const l = (people?.lists || []).find(x => x.id === list);
        const text = l ? `${l.id} ${l.name}: ${num(l.asked - l.done)} of ${num(l.asked)} not checked by a person` : 'Not checked by a person';
        ctx.go('screening', { arrive: { ...arriveOf({ kind, text }), list } }); },
      field: id => { hubPlace.leaving = true; openSummary(templateId, { field: id }); ctx.rerender(); },
      paper: id => ctx.openDocument(id),
      // a count on Progress: the values it counts, from the same count; a picked one opens its cell (views/extraction-open-list.mjs)
      values(list) { openCountedValues(list, m, ctx, this.study); },
      issue: kind => {
        filter = ''; colFilters = {}; pendingOnly = false; disagreeOnly = kind === 'disagree'; showRules(kind === 'rules');
        view = 'table'; sel = null; editing = null;
        for (const p of m.counted) {
          const columnId = cellIdsFor(m)(p).find(c => kind === 'rules' ? brokenCount(p.id, c) : disagree.cells.has(cellKey(p.id, c)));
          if (columnId) { sel = { paperId: p.id, columnId }; break; }
        }
        ctx.rerender(); if (sel) ctx.openDetails();
      },
      study: (id, at) => {
        const full = hubField(cols, templateId, at);
        if (!full || !focusCell(id, full)) { ctx.say?.('This field is no longer in the table'); return; }
        if (proof?.rows.some(r => r.id === id && r.at === at)) reviewStudy = { id, table: templateId };
        ctx.rerender(); ctx.openDetails();
      } });
    return;
  }
  const queryKey = JSON.stringify([projectGeneration(), templateId, rowsMode, filter, shownFilter(), gridShow, colFilters, sortBy]);
  if (queryKey !== pageQuery) { pageQuery = queryKey; studyPage = 1; }
  if (sel) {
    const i = matched.findIndex(p => p.id === sel.paperId);
    if (i >= 0) studyPage = 1 + Math.floor(i / PAGE_SIZE);
  }
  const shown = pageOf(matched, studyPage), papers = shown.items;
  studyPage = shown.page; host.pageStudies = papers; host.filtered = matched;
  if (sel && (!papers.some(p => p.id === sel.paperId) || !cols.some(c => c.id === columnIdOf(sel.columnId)))) sel = null;   // arms: an arm's cell is its column's
  if (editing && !(sel && editing.paperId === sel.paperId && editing.columnId === sel.columnId)) editing = null;
  const noMatches = emptyState({ icon: pendingOnly && !pend.size ? 'check' : 'search',
    title: pendingOnly && !pend.size ? 'No pending proposals' : 'No studies match your filters',
    actions: [{ id: 'ext-reset-filters', label: 'Show all studies' }], size: 'inline' });
  const cell = (p, c, id = c.id) => cellHtml(p, id === c.id ? c : { ...c, id }, cellValue(st, p.id, id), proposalFor(p.id, id));   // arms: an arm's cell carries its own id
  const cellIdsOf = cellIdsFor(m);
  const columnOf = id => cols.find(c => c.id === id) || cols.find(c => c.id === columnIdOf(id)) || { id, type: 'text' };
  // What a field is (its definition, else its example) is its header's tooltip; the selected cell's Details shows it in full (Field definition).
  const about = c => { const g = fieldGuide(c); return g ? g.guide || (g.example ? `Example: ${g.example}` : '') : ''; };
  // a column's head: two lines of its title at most; a title the browser still cuts gets its full text before the definition (the grid sets it)
  // the title is the column's menu (its values as filters, sort, duplicate, hide): a column filtered or sorted by is filled (state by fill, not hue)
  const head = c => { const tip = about(c), on = !!colFilters[c.id]?.length, sorted = sortBy?.col === c.id;
    return `<th scope="col" data-full="${esc(shownLabel(c))}"${tip ? ` data-title="${esc(tip)}" title="${esc(tip)}"` : ''}${numeric(c) ? ' class="num"' : ''}${on ? ' data-filtered' : ''}${sorted ? ` aria-sort="${sortBy.dir > 0 ? 'ascending' : 'descending'}"` : ''}><button type="button" class="ext-head-btn" data-col-menu="${esc(c.id)}" aria-haspopup="menu" aria-expanded="false"><span class="ui-head-cell"${numeric(c) ? ' data-align="end"' : ''}><span class="ui-head-label">${esc(shownLabel(c))}</span></span></button></th>`; };
  // a field as the head of a row (fields as rows) or of a folded field's row detail: its whole label, wrapped at its words, the definition as its tooltip
  const fieldHead = (c, label) => { const tip = about(c); return tip ? `<span title="${esc(tip)}">${esc(label)}</span>` : esc(label); };
  const studyHead = p => `<th scope="col" data-full="${esc(p.label || p.title || 'Untitled')}"${p.title ? ` data-title="${esc(p.title)}" title="${esc(p.title)}"` : ''}><span class="ext-head-label">${esc(p.label || p.title || 'Untitled')}</span></th>`;

  // The grid fits its pane (./extraction-grid.mjs, lib/table-fit.mjs): the columns that fit are drawn, the others are fields of their study's row
  // detail; a person's column picker (More > Columns) says which fields are columns first. A long table is drawn a window of studies at a
  // time (lib/table-window.mjs).
  const hiddenIds = new Set(rowsMode ? columnsHidden(templateId, st) : []);
  let ready = false;   // the rows put back what they hold (the editor, the focus) once the page is wired, not while it is first drawn
  const afterRows = ({ hadFocus }) => { if (!ready) return; if (editing) mountEditor(el, ctx, { reveal: false }); else if (hadFocus) el.querySelector('.cell.sel')?.focus({ preventScroll: true }); };
  // The page's head is the title bar (page()): the table, its count, Summary, Fill, Find and More. Under it, while Find has opened it or it
  // narrows the table, the tools row: the filter, and Show (all studies, those with pending values, with a disagreement, with a broken rule:
  // one choice, each with its count); what Suggest fixes is doing is its message, and keeps the row open while it runs.
  const showing = shownFilter();
  const showOptions = [['', 'All studies'], ['pending', pend.size ? `Pending (${num(pend.size)})` : 'Pending'],
    // the disagreements of the table (DIALOGS #12), while it has any or the filter is on
    ...(disagree.cells.size || disagreeOnly ? [['disagree', disagree.cells.size ? `Disagreements (${num(disagree.cells.size)})` : 'Disagreements']] : []),
    ...(rulesChoice() ? [rulesChoice()] : [])];   // cell rules
  // the row also holds the views picker (a saved view is a filter, the column filters, the sort and the columns, under a name) and, while it
  // shows the pending proposals, Accept all for them (research tools review rows 1 and 13)
  const narrowedBy = !!filter || !!showing || filterCount(colFilters) > 0 || !!sortBy;
  const rowOpen = findOpen || narrowedBy || !!rulesMessage();
  const acceptable = pendingOnly ? acceptableSet(st, templateId, matched.map(p => p.id)) : null;
  const tools = rowOpen ? uiBar({ kind: 'tools', label: 'Find studies', id: 'ext-tools',
    filters: [{ type: 'search', id: 'ext-filter', label: 'Filter studies and values', placeholder: 'Filter', value: filter },
      { type: 'select', id: 'ext-show', label: 'Show', value: showing, options: showOptions }],
    actions: [{ id: 'ext-go-field', label: 'Go to field…', disabled: !matched.length, attrs: { 'aria-haspopup': 'dialog' } }, { picker: true, id: 'ext-views', label: 'View', icon: 'layers', role: 'quiet', value: viewLabel('extraction', viewState(st), narrowedBy || columnsHidden(templateId, st).length > 0 || columnsPinned(templateId, st).length > 0), attrs: { 'aria-haspopup': 'menu' } },
      ...(pendingOnly ? [{ id: 'ext-accept-shown', label: 'Accept all', icon: 'check-square', disabled: !acceptable.take.length,
        attrs: { title: acceptable.take.length ? `Accept ${plural(acceptable.take.length, 'proposal')} with a source in the studies shown` : 'No proposal shown has a source and passes the rules' } }] : [])],
    message: { id: 'ext-rules-run', text: rulesMessage() } }) : '';
  // the selection bar floats over the table's foot, so ticking a study moves nothing (Library's selection bar, component review item 9)
  for (const id of [...rowSel]) if (!all.some(p => p.id === id)) rowSel.delete(id);
  const selection = rowsMode && papers.length ? `<div class="ext-sel-host">${selectionBar()}</div>` : '';
  // what the last run came to, until the person dismisses it
  const ownRun = fillRun.templateId === templateId;
  const notice = ownRun && !fillRun.running ? summaryHtml({ clean: cellCounts(st, templateId).clean, pending: pend.size }) : '';
  // the grid's views, always in sight while any has studies to show (v1 plan, Extraction): All, Blank cells, Not proven
  // All counts the included studies, as Library and the rail do; a record outside them that still holds a value is listed, not counted
  const hub = rowsMode ? hubOf(m, () => { if (el.isConnected) ctx.rerender(); }) : null;
  const blankN = hub ? gridKeep(hub, 'blank').size : 0, openN = hub?.proof ? gridKeep(hub, 'unproven').size : null;
  const chips = hub && (blankN || openN || gridShow) ? uiBar({ kind: 'tools', label: 'Studies shown', id: 'ext-chips',
    view: { id: 'ext-chip', label: 'Studies shown', attr: 'data-ext-chip', value: gridShow || 'all',
      items: [['all', 'All', num(m.counted.length)], ['blank', 'Blank cells', num(blankN)], ...(openN != null ? [['unproven', 'Not proven', num(openN)]] : [])] } }) : '';
  el.innerHTML = `<div class="ext-layout">
  <div class="panel">${chips}${tools}
    ${doubleBarHtml(st, matched, cellIdsOf)}
    ${showFields && templateId === 'default' ? fieldsPanel(cols) : ''}
    ${notice}
    <div class="ext-body">${papers.length ? tableRegion({ label: `${t.name} table`, html: '' }) : `<div class="ext-empty">${noMatches}</div>`}${selection}</div>
    ${pager({ id: 'ext-study-pages', page: shown.page, pages: shown.pages, total: matched.length, label: matched.length > m.shownCount ? 'records' : 'studies' })}
  </div>
  </div>`;
  el.querySelectorAll('[data-ext-chip]').forEach(b => b.onclick = () => { gridShow = b.dataset.extChip === 'all' ? '' : b.dataset.extChip; sel = null; ctx.rerender(); });
  wirePager(el, 'ext-study-pages', n => { studyPage = n; sel = null; editing = null; ctx.rerender(); ctx.refreshDetails?.(); });
  // the title bar's message while a run goes: a repaint clears it (app.mjs paint), so the page says it again
  if (fillRun.running && ownRun) ctx.say?.(fillMessage());
  const region = el.querySelector('.ext-body > .ui-table-region');
  // what a cell shows, for measuring its column: a study's arms each on their own lines (an arm's value is under its own key), an outcome
  // statistic its entries' values
  const textOf = (p, c) => studyCellIds(st, t, p.id, [c]).map(id => shownOf(c, cellValue(st, p.id, id), proposalFor(p.id, id))).filter(Boolean).join('\n');
  const studyColumn = studyCol && cols.find(c => c.id === studyCol);
  const measureKey = `${getVersion()}|${currentScenario(st)}|${templateId}|${papers.map(p => p.id).join(',')}|${gridCols.map(c => `${c.id}:${labelWithUnit(c)}`).join('\u0001')}`;
  const gridOpts = { region, templateId, rowsMode, papers, cols: gridCols, t, st, hidden: hiddenIds, pinned: new Set(columnsPinned(templateId, st)), populated: m.populated, windowFrom: WINDOW_FROM, cell, head, fieldHead, studyHead, numeric, measureKey,
    label: labelWithUnit, textOf,
    // a row detail leaves out a field with nothing in it, unless it is the selected cell (./extraction-grid.mjs detailLayout)
    filled: (p, id) => !!cellAt(st, cellKey(p.id, id)) || !!proposalFor(p.id, id), selected: (p, id) => sel?.paperId === p.id && sel?.columnId === id,
    cellText: (p, id) => shownOf(columnOf(id), cellValue(st, p.id, id), proposalFor(p.id, id)), rowNote: p => studyColumn ? shownOf(studyColumn, cellValue(st, p.id, studyCol), null) : '', afterRows };
  // a first visit to a table: the page is drawn with the table's place empty (it fills the pane whatever it holds), the line under each column and
  // the columns' widths are worked out a part per task, and the page is drawn again with them (prepareTable)
  if (region && !whole && !(footReady(m) && gridMeasured({ ...gridOpts, foot: rowsMode && papers.length > 0 }))) { if (tablePlace === undefined) placeAsk = true; prepareTable(m, gridOpts, el, ctx); return; }
  const grid = region ? createGrid({ ...gridOpts, lead: leadColumn(papers, (studyPage - 1) * PAGE_SIZE, matched), foot: footRow(m) }) : null;
  tableShown = !!grid;
  host.grid = grid;
  grid?.refit(true);
  if (grid && sel) grid.reveal(sel);   // a selected cell in a folded column opens its row detail

  // ---- wiring ------------------------------------------------------------
  // The filter decides the rows, the selection, the title bar's count and enabled commands and the keyboard order, so it repaints the view
  // (and its title bar), once typing pauses.
  const fb = el.querySelector('#ext-filter');
  if (fb) fb.oninput = () => {
    filter = fb.value;
    clearTimeout(filterTimer);
    filterTimer = setTimeout(() => {
      if (!fb.isConnected) return;
      const had = document.activeElement === fb, from = fb.selectionStart, to = fb.selectionEnd;
      ctx.rerender();
      const a = el.querySelector('#ext-filter');
      if (had && a) { a.focus(); a.setSelectionRange(from, to); }
    }, FILTER_DELAY);
  };
  // Escape in the empty filter closes the row when Show narrows nothing either
  fb?.addEventListener('keydown', e => { if (e.key === 'Escape' && !fb.value && !shownFilter()) { e.preventDefault(); e.stopPropagation(); closeFind(ctx); } });
  el.querySelector('#ext-go-field')?.addEventListener('click', () => goToField(ctx, sel?.paperId));
  el.querySelector('#ext-reset-filters')?.addEventListener('click', () => { filter = ''; pendingOnly = false; disagreeOnly = false; showRules(false); ctx.rerender(); el.querySelector('#ext-show')?.focus(); });
  // Show: one of all studies, pending, disagreements and broken rules. Disagreements chooses the first of its cells, so the inspector shows its evidence at once
  const show = el.querySelector('#ext-show');
  if (show) show.onchange = () => {
    const v = show.value;
    pendingOnly = v === 'pending'; disagreeOnly = v === 'disagree'; showRules(v === 'rules');
    const p = disagreeOnly && !(sel && disagree.cells.has(cellKey(sel.paperId, sel.columnId))) ? matched.find(x => disagree.studies.has(x.id)) : null;
    const c = p && cols.find(x => disagree.cells.has(cellKey(p.id, x.id)));
    if (c) sel = { paperId: p.id, columnId: c.id };
    ctx.rerender(); if (c) ctx.openDetails();
    el.querySelector('#ext-show')?.focus();
  };
  // the first pending cell, in table order (the notice's Review)
  const reviewPending = () => { pendingOnly = true; sel = pendingAfter(null) || sel; ctx.rerender(); if (sel) { ctx.openDetails(); scheduleSelection(el, true); } };
  wireSummary(el, ctx, { review: reviewPending, accept: () => acceptClean(ctx) });

  // cells: a press selects the cell and opens its evidence; a second press on an empty cell, or a double press on any, types in it. One
  // listener on the table's body serves every cell, those a window draws later included.
  const cellOf = e => { const td = e.target.closest?.('td[data-cell]'); if (!td || td.classList.contains('editing')) return null; const [paperId, columnId] = td.dataset.cell.split('|'); return { paperId, columnId }; };
  const body = el.querySelector('.ext-body');
  grid?.wire(body);   // a row's opener and a long value's Show all, before the cell's own press
  body.addEventListener('click', e => {
    const c = cellOf(e); if (!c) return;
    const same = sel && sel.paperId === c.paperId && sel.columnId === c.columnId;
    if (same && !cellValue(st, c.paperId, c.columnId) && !proposalFor(c.paperId, c.columnId) && startEdit(el, ctx, sel)) return;
    selectCell(el, ctx, c, { open: true });
  });
  body.addEventListener('dblclick', e => { const c = cellOf(e); if (c) startEdit(el, ctx, c); });
  if (grid?.win && sel && rowsMode) grid.win.reveal(papers.findIndex(p => p.id === sel.paperId));

  if(sel)scheduleSelection(el);
  // the pane's width decides the columns: a resize and Details opening or closing fit them again (no breakpoint), and so do the fonts arriving
  // a selected cell whose column the narrower pane folds (Details opening) is shown in its study's row detail, as a draw shows it
  if (region) unwatchSelection = watchWidth(region, () => { grid.refit(); if (sel) { grid.reveal(sel); scheduleSelection(el); } });
  if (grid && document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(() => { if (region.isConnected && host.grid === grid) grid.refit(true); });

  // keyboard: arrows move; Enter accepts a proposal or types; F2 or a letter types; E edits, R rejects, N not reported (a proposal);
  // Space next pending. In table order, each arm's own cells included, so Space reaches a proposal made for one arm.
  // (the cells drawn: the study's own name is the row head, not a column)
  const pendingAfter = after => {
    if (!pend.size) return null;
    const candidates = matched.filter(p => m.pendingIn.has(p.id) || p.id === after?.paperId);
    const order = rowsMode
      ? candidates.flatMap(p => studyCellIds(st, t, p.id, gridCols).map(columnId => ({ paperId: p.id, columnId })))
      : gridCols.flatMap(c => candidates.map(p => ({ paperId: p.id, columnId: c.id })));
    return nextPending(templateId, after, order);
  };
  const move = (dr, dc) => {
    if (!sel) { if (papers[0] && gridCols[0]) sel = { paperId: papers[0].id, columnId: studyCellIds(st, t, papers[0].id, gridCols)[0] || gridCols[0].id }; return; }
    // studies as rows: the next cell drawn along the row or down the column, through a study's arm rows and outcome entry lines
    if (rowsMode) { sel = nextCell(matched, gridCols, sel, dr, dc, id => studyRows(st, t, id, gridCols)) || sel; return; }
    const pi = matched.findIndex(p => p.id === sel.paperId), ci = gridCols.findIndex(c => c.id === columnIdOf(sel.columnId));
    if (matched[pi + dc] && gridCols[ci + dr]) sel = { paperId: matched[pi + dc].id, columnId: gridCols[ci + dr].id };
  };
  host.move = move;
  // moving the selection changes two cells and the inspector, not the page
  const go = next => { if (next) selectCell(el, ctx, next, { keyboard: true }); };
  ctx.onKey(async e => {
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName) || e.target.closest?.('.ui-pop, .ext-expand, .ext-more')) return;   // a popover, a row's opener and Show all keep their own keys
    const k = e.key, pr = sel && proposalFor(sel.paperId, sel.columnId);
    const steps = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1] };
    if (steps[k]) { e.preventDefault(); const was = sel; move(...steps[k]); const next = sel; sel = was; go(next); return; }
    if (k === ' ') { e.preventDefault(); go(pendingAfter(sel)); return; }
    // double extraction: Enter takes a proposal into the extractor's entry, N enters NR (plan G4)
    if (sel && doubleMode() && doubleMode() !== 'compare' && pr && ['enter', 'n'].includes(k.toLowerCase())) {
      const key = cellKey(sel.paperId, sel.columnId);
      { const at = cellAt(get(), key); if (at && isCellLocked(get(), at)) return; }
      if (k === 'Enter') setEntry(key, doubleMode(), pr.value, { evidence: pr.evidence || [], from: 'proposal' }); else setEntry(key, doubleMode(), 'NR');   // lint-cells: not a value entry (a proposal)
    }
    else if (sel && doubleMode() === 'compare') return;
    else if (pr && !doubleMode() && k === 'Enter') { try { accept(sel.paperId, sel.columnId); } catch (err) { ctx.say?.(err.message); return; } }
    else if (pr && !doubleMode() && k.toLowerCase() === 'e') { e.preventDefault(); startEdit(el, ctx, sel); return; }
    else if (pr && !doubleMode() && k.toLowerCase() === 'r') { const why = await ask('Reason', { placeholder: 'Why (optional). The next extraction of this field reads it', confirm: 'Reject' }); if (why != null) reject(sel.paperId, sel.columnId, why); }
    else if (pr && !doubleMode() && k.toLowerCase() === 'n') notReported(sel.paperId, sel.columnId);
    else if (sel && (k === 'Enter' || k === 'F2')) { e.preventDefault(); startEdit(el, ctx, sel); return; }
    else if (sel && k.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); startEdit(el, ctx, sel, k); return; }
    else return;
    e.preventDefault(); ctx.rerender(); ctx.refreshCounts(); scheduleSelection(el,true);
  });

  wireGridTools(el, ctx, m);   // head menus, row Mores, ticks, the views picker, the selection bar
  if (templateId === 'default') wireFields(el, ctx, { cols });
  wireRules(el);   // the layout while only broken rules are shown; the cell's rules and the editor are in the inspector (inspect)
  wireDoubleBar(el, ctx, { papers: matched, cellIds: cellIdsOf, columnOf });   // double extraction
  if (editing) mountEditor(el, ctx);
  ready = true;
  if (fillNext) { fillNext = false; requestAnimationFrame(() => { const b = document.getElementById('fill'); if (b && !b.disabled) b.click(); }); }
}

// A column as the inspector shows it: a field's unit in its label, its definition and instructions as guidance (plan G1).
const withGuidance = c => ({ ...c, label: labelWithUnit(c), guidance: c.guidance || [c.definition, c.instructions].filter(Boolean).join('; ') });

let editingField = null;   // the custom field whose attributes are open in the Fields panel
function fieldsPanel(FS) {
  const row = f => f.id === editingField ? fieldForm(f) : `<div class="ext-field"><span>${esc(shownLabel(f))}</span><span class="meta">${esc([TYPES.find(t => t[0] === f.type)?.[1] || f.type,
      f.required ? 'Required' : '', f.options?.length ? f.options.join(', ') : '', Number.isFinite(f.min) || Number.isFinite(f.max) ? `${f.min ?? ''}–${f.max ?? ''}` : '', f.pattern ? 'Pattern' : ''].filter(Boolean).join('; '))}</span>
        <button class="link" data-edit-field="${esc(f.id)}">Edit</button>
        <button class="icon" data-rm-field="${esc(f.id)}" title="Remove field" aria-label="Remove field">${icon('trash')}</button></div>`;
  return `<div class="ext-fields">
      <form id="field-add" class="an-settings ext-field-add">
        <label class="field"><span>Field name</span><input id="field-label" placeholder="Name" spellcheck="false" autocomplete="off"></label>
        <label class="field"><span>Type</span><select id="field-type">${TYPES.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
        <label class="field" id="field-options-wrap" hidden><span>Levels</span><input id="field-options" placeholder="Comma-separated" spellcheck="false"></label>
        ${uiBar({ kind: 'tools', label: 'Add a field', id: 'field-add-bar', actions: [{ id: 'field-add-go', label: 'Add field', icon: 'plus', type: 'submit' }] })}
      </form>
      ${FS.filter(f => f.custom).map(row).join('')}
    </div>`;
}

// A review's own field in full (plan G1): unit, required, the values or range
// it admits, a pattern, and its codebook entry. The checks become cell rules.
function fieldForm(f) {
  const numericField = f.type === 'number' || f.type === 'integer';
  const input = (name, label, value, attrs = '') => formField(label, `<input name="${name}" value="${esc(value ?? '')}" spellcheck="false"${attrs}>`);
  const area = (name, label, value) => formField(label, `<textarea name="${name}" rows="2">${esc(value ?? '')}</textarea>`);
  return `<form class="cr-form ext-field-form" data-field-form="${esc(f.id)}"><div class="cr-form-kind">${esc(TYPES.find(t => t[0] === f.type)?.[1] || f.type)}</div>
    <div class="an-settings">${input('label', 'Name', f.label)}${input('unit', 'Unit', f.unit)}
    <label class="cr-check"><input type="checkbox" name="required"${f.required ? ' checked' : ''}><span>Required</span></label>
    ${numericField ? `${input('min', 'Minimum', f.min, ' type="number" step="any"')}${input('max', 'Maximum', f.max, ' type="number" step="any"')}` : ''}
    ${usesLevels(f.type) && !f.vocabulary ? input('options', 'Levels', (f.options || []).join(', ')) : ''}
    ${f.type === 'text' ? `${area('allowed', 'Allowed values', (f.allowed || []).join('\n'))}${input('pattern', 'Pattern', f.pattern)}` : ''}
    ${area('definition', 'Definition', f.definition)}${area('instructions', 'Instructions', f.instructions)}</div>
    <div class="cr-error meta" hidden></div>
    ${uiBar({ kind: 'foot', label: 'Save the field', id: 'ext-field-foot', actions: [{ id: 'ext-field-cancel', label: 'Cancel', attrs: { 'data-cancel': '' } }, { id: 'ext-field-save', label: 'Save', type: 'submit' }] })}</form>`;
}

async function exportCharacteristics(how, ctx) {
    const t1 = characteristics(get());
    if (!t1.rows.length) { ctx.say?.('No included studies with extracted values'); return; }
    if (how === 'csv') saveFile(charCsv(t1), 'table-1-characteristics.csv', 'text/csv');
    else if (how === 'md') { try { await navigator.clipboard.writeText(charMarkdown(t1)); ctx.say?.('Table 1 copied'); } catch { ctx.say?.('The clipboard is not available: export Table 1 as Word or CSV'); } }
    else if (how === 'docx') {
      await saveProjectExport(get(), 'characteristics', 'table-1-characteristics.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    } else if (how === 'ms') { await (await import('./manuscript.mjs')).addTableAsset('Table 1 Characteristics of included studies', charCsv(t1), { caption: 'Characteristics of included studies' }); ctx.go('manuscript'); }
}

/** The built-in table's Fields panel: add a field, edit a custom field's attributes, remove one. */
function wireFields(el, ctx, { cols: FS }) {
  const typeSel = el.querySelector('#field-type'), optIn = el.querySelector('#field-options');
  typeSel?.addEventListener('change', () => { el.querySelector('#field-options-wrap').hidden = !usesLevels(typeSel.value); });
  el.querySelector('#field-add')?.addEventListener('submit', e => {
    e.preventDefault();
    const label = el.querySelector('#field-label').value;
    if (!addField({ label, type: typeSel.value, options: optIn.value.split(',') })) return;
    ctx.rerender();
  });
  el.querySelectorAll('[data-edit-field]').forEach(b => b.onclick = () => { editingField = b.dataset.editField; ctx.rerender(); });
  el.querySelectorAll('[data-field-form]').forEach(form => {
    form.querySelector('[data-cancel]').onclick = () => { editingField = null; ctx.rerender(); };
    form.onsubmit = e => {
      e.preventDefault();
      const v = n => form.elements[n]?.value ?? '';
      const err = form.querySelector('.cr-error');
      const say = t => { err.hidden = false; err.textContent = t; };
      if (v('pattern').trim() && !validPattern(v('pattern').trim())) return say('Pattern does not compile');
      const min = v('min').trim(), max = v('max').trim();
      if (min !== '' && max !== '' && Number(min) > Number(max)) return say('Minimum is above maximum');
      updateField(form.dataset.fieldForm, { label: v('label'), unit: v('unit'), required: form.elements.required.checked, min, max,
        ...(form.elements.options ? { options: v('options').split(',') } : {}), allowed: v('allowed'), pattern: v('pattern'), definition: v('definition'), instructions: v('instructions') });
      editingField = null; ctx.rerender();
    };
  });
  el.querySelectorAll('[data-rm-field]').forEach(b => b.onclick = async () => {
    const f = FS.find(x => x.id === b.dataset.rmField);
    await removeWithUndo(`Removed the field ${f.label}`, () => removeField(f.id), () => ctx.rerender());
    ctx.rerender();
  });
}

/** Typing from Details: in the grid when the grid is in view beside it, else (Details lies over the grid) its one-field dialog. */
const editFromDetails = () => {
  if (document.getElementById('split')?.matches('.insp-over,.insp-sheet') || !host.el?.isConnected || !sel) return false;
  return startEdit(host.el, host.ctx, sel);
};

// the cell a key names, as the Details panel reads it (value and proof under their stored names), or undefined
const shownCell = (s, key) => { const at = cellAt(s, key); return at ? cellShownOf(s, at) : undefined; };

export function inspect(ctx) {
  if (scalesAt) return scalesMod?.inspect?.(ctx) || [];   // the Scales sub-page: a study's scales and an arm's SMCR (./extraction-scales.mjs)
  const t = templateById(templateId), s = get();
  // an open rule editor takes the inspector, with or without a selected cell
  const editingRules = t && ruleEditorSections(ctx, { ...t, columns: columnsOf(templateId) });
  if (editingRules) return editingRules;
  // no cell chosen: the run, its steps and the table's earlier runs
  if (!sel) { const run = t && runSection(ctx, templateId); return run ? [run] : []; }
  if (!t || !tableStudies(s, templateId).some(p => p.id === sel.paperId)) return [];
  const c = columnsOf(templateId).find(c => c.id === columnIdOf(sel.columnId));
  if (!c) return [];
  const column = withGuidance(armColumn(t, sel.paperId, c, sel.columnId, s));
  // while a run goes, its log follows the cell's evidence
  const run = fillRun.running ? runSection(ctx, templateId) : null;
  return [{ html: '<div class="evidence-detail"></div>', wire: panel => {
    // Resizing for the PDF can replace the grid cell. Resolve its current element when the reader closes.
    const origin = { ...sel }, table = templateId;
    const sourceCell = () => {
      if (!host.el?.isConnected || table !== templateId || sel?.paperId !== origin.paperId || sel.columnId !== origin.columnId) return null;
      host.grid?.refit(); host.grid?.reveal(origin);
      return tdOf(host.el, origin);
    };
    const options = { paperId: sel.paperId, columnId: sel.columnId, cellId: sel.columnId, column,
      ctx: { ...ctx, openDocument: (paperId, locator) => ctx.openDocument(paperId, locator, sourceCell) },
      value: shownCell(s, cellKey(sel.paperId, sel.columnId)), proposal: proposalFor(sel.paperId, sel.columnId),
      onChange: () => { ctx.rerender(); ctx.refreshCounts(); }, onEdit: editFromDetails,
      // the panel's own reading of the cell: the table's studies, the field's approved grouping, what is wrong with it, and where its counts lead
      studies: includedOf(s, tableStudies(s, templateId)), templateId, mapping: s.extractionSummary?.fields?.[c.id] || null, disagree: disagreeCells.get(cellKey(sel.paperId, sel.columnId)) || [],
      rules: brokenCount(sel.paperId, sel.columnId), openList: drill => { openSummary(templateId, { drill }); ctx.rerender(); }, openSummary: () => { openSummary(templateId, { field: c.id }); ctx.rerender(); } };
    if (reviewStudy?.id === sel.paperId && reviewStudy.table === templateId && !doubleMode()) {
      options.proofWalk = data => {
        const cols = columnsOf(templateId), paper = s.papers.find(p => p.id === options.paperId);
        const proof = openValues(data, [paper], { id: templateId, legacyTable: s.templates?.[0]?.id, columns: cols, cellValue: r => valueOf(s, r) });
        const ids = (proof?.rows[0]?.items || []).map(x => hubField(cols, templateId, x.key)).filter(Boolean);
        const at = ids.indexOf(options.columnId);
        if (at < 0 || ids.length < 2) return null;
        return { at, count: ids.length, move: step => {
          if (ids[at + step] && host.el?.isConnected) selectCell(host.el, ctx, { paperId: paper.id, columnId: ids[at + step] }, { open: true });
        } };
      };
    }
    const render = doubleMode() ? (doubleMode() === 'compare' ? renderComparePanel : renderEntryPanel) : renderDetails;
    render(panel.querySelector('.evidence-detail'), options);
    cellRulesBox(panel.querySelector('.evidence-detail'), ctx, { ...t, columns: columnsOf(templateId) }, sel);   // the cell's rules, above its foot
  } }, ...(run ? [run] : [])];
}

// what the page built from a project is let go when it closes: each memo above held the project's state (heap by retainer, 15 November 2026)
onProjectClose(() => { reviewStudy = null; hayKey = ''; hayOf = new Map(); studiesMemo = { st: null, version: -1, by: new Map() }; modelMemo = null; valueStatsMemo = null; disagreeMemo = null; hubMemo = null; footMemo = { key: '', out: null }; disagreeCells = new Map(); host = { el: null, ctx: null }; liveCtx = null; });
