import { lib_screen$studies as includedStudies } from "../boot.mjs";
import { views_registry$REGISTRY as REGISTRY } from "../boot.mjs";
import { watchNarrowNow, FIGURE_PANEL_ROOM } from '../lib/narrow.mjs';
import { lib_ui_components$formField as formField, lib_ui_components$disclosure as disclosure, lib_ui_components$uiLink as uiLink, lib_ui_components$pagedTable as pagedTable, lib_ui_components$cueRegions as cueRegions } from "../boot.mjs";
import { outputFindings } from '../lib/output-checks.mjs';
import { peekDisplayChecks, appDisplayChecksLater, openChecks, shownDisplayChecks } from '../lib/display-checks-app.mjs';
import { AREA_LABEL } from '../lib/display-checks.mjs';
import { journalContext } from '../lib/journal-context.mjs';
import { artifactHtml } from '../lib/research-artifacts.mjs';
import { outputSpecOf, questionFor, queryWords, rowsOf, partialNote } from '../lib/assistant-work.mjs';
import { chatRows, fileChatResults, unfiledRecords, removeChatResult, originWords, outputOrigin, usesOf } from '../lib/results-registry.mjs';
import { resultVersions, restoreResult } from '../lib/result-versions.mjs';
import { renderAnswerBlocks } from '../lib/chat-blocks.mjs';
// Tables and figures (tables-and-figures amendment, 2026-09-28; the paper's items, 2026-10-17): the paper's tables and figures as things,
// not files (lib/paper-items.mjs, views/outputs-paper.mjs). Each has a type, a place (Figure 2, Table S1, or not placed yet; the page that
// owns its data) and its connections (what it is made from, what uses it: the dependency graph). Where the app draws it from its own data
// the item is that drawing, by the renderer its own page uses, and the folder's files of it are its printed versions, shown when asked.
// The project's own tables and charts are specs (lib/output-spec.mjs) kept with their versions; an output opens in place with Edit,
// Download and Show in folder. The assistant and MCP clients propose specs.
import { store$get as get, store$update as update, store$getVersion as getVersion, store$onProjectClose as onProjectClose, store$need as need } from "../boot.mjs";
import { otherKind } from '../lib/package.mjs';
import { lib_html$esc as esc, lib_html$sanitizeSvg as sanitizeSvg } from "../boot.mjs";
import { lib_icons$icon as icon } from "../boot.mjs";
import { lib_menu$showMenu as showMenu } from "../boot.mjs";
import { appStudyFacets, facetMenu } from '../lib/study-facets-app.mjs';
import { facetFilter } from '../lib/study-facets.mjs';
import { lib_chat_attach_menu$askItem as askItem } from "../boot.mjs";
import { pagedItems, resetPagedList, wireDataPager } from '../lib/list-pager.mjs';
import { matcher } from '../lib/output-list.mjs';
import { lib_paging$pager as pager, lib_paging$wirePager as wirePager, lib_paging$PAGE_SIZE as PAGE_SIZE, lib_paging$SUMMARY_PAGE_SIZE as SUMMARY_PAGE_SIZE } from "../boot.mjs";
import { lib_dates$when as when, lib_dates$ago as ago, lib_dates$plural as plural } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar, lib_ui_actions$uiList as uiList, lib_ui_actions$uiRow as uiRow, lib_ui_actions$uiRowEnd as uiRowEnd, lib_ui_actions$uiStatusLine as uiStatusLine, lib_ui_actions$uiNotice as uiNotice, lib_ui_actions$watchWidth as watchWidth } from "../boot.mjs";
import { staleTitle } from '../lib/title-counts.mjs';
import { labels as packageLabels } from '../lib/package-state.mjs';
import { lib_projects$activeFolder as activeFolder } from "../boot.mjs";
import { writeRenders, renderName, svgToPng } from '../lib/project-folder.mjs';
import { renderCache } from '../lib/render-cache.mjs';
import { lib_workflow$researchType as researchType } from "../boot.mjs";
import { runQuery, queriesOf } from '../lib/project-query.mjs';
import { queryTable } from '../lib/snapshot-datasets.mjs';
import { validateSpec, saveOutput, restoreOutput, removeOutput, outputById, currentSpec, builtinOutputs, isBuiltin,
  sourceLine, sourceLabel, newOutputId, CHART_TYPES, savedOutputEntries, tableColumnChoices } from '../lib/output-spec.mjs';
import { compareValues, figureOf, SORT_MARK } from '../lib/data-table.mjs';
import { renderOutput, renderReady, chartSvg, outputFiles, outputStem, tableColumns, headCell, bodyCell } from '../lib/output-render.mjs';
import { footnoteMap, footnotesOf, markFootnotes } from '../lib/table-footnotes.mjs';
import { figureTokens } from '../lib/figure-style.mjs';
import { pendingMcpOutputs, settleMcpOutput } from '../lib/output-proposals.mjs';
import { folderPaper, itemsOf, nodeFacts, drawInto, openSource, imageOf, hasItemMenu, drawnMenu, drawnEmpty, flowLookOf, setFlowLook } from './outputs-paper.mjs';
import { recordsSection } from './prisma-records-panel.mjs';
import { reviewCountRows } from '../lib/review-flow.mjs';
import { MAIN } from '../lib/reviews.mjs';
import { manuscriptPlaces } from '../lib/manuscript-places.mjs';
import { sectionOf, SECTIONS, FILE_GROUPS, typeWord, canSetUp, captionTitle } from '../lib/paper-items.mjs';
import { keysOfDrawn, placements, studyField } from '../lib/app-items.mjs';
import { showSubset } from './library.mjs';
import { wireMarkCard, wireMarkPress } from '../lib/chart-card.mjs';
import * as studyCharts from './study-charts.mjs';
import { loadAddons, addonCharts, addonChart, addonJournalStyles } from '../lib/addons.mjs';
import { undoPoint, offerUndo } from '../lib/undo-removal.mjs';
import { describeOutput, drawnRows, CHART_WORDS } from '../lib/output-describe.mjs';
import { writtenAfter } from '../lib/review-state.mjs';
import { placeOfOutput, datasetOfSpec, runOfDataset } from '../lib/trace-links.mjs';
import { hasTemplateValues } from '../lib/record-index.mjs';
import { chartForm, changeChartType } from './output-chart-fields.mjs';
import { printSettings, wirePrintSettings } from '../lib/print-settings.mjs';
import { presentationColumnId, presentationDatasetId, presentationTableState, slideBuilderCode, slideDataSettings, wireSlideData } from './presentation-editor.mjs';
import { appFigureDownloadItems, fileDownloadItems, outputDownloadItems, outputFormats } from './output-downloads.mjs';

export const meta = { title: 'Tables and figures', icon: 'outputs' };
export const count = (...a) => REGISTRY.outputs.count(...a);

// page: 'list' | 'output' | 'edit' | 'versions' | 'record' (a piece of the assistant's saved work, nav.id its record id) | 'item' (a table or figure of the paper, nav.id its item id)
const nav = { page: 'list', id: null, draft: null, errors: [], feedback: '', from: 'list', chartPage: 0, tablePages: {}, sorts: {}, openRows: new Set(), sf: {}, fig: 'kind=bar', recipeId: null };   // fig: Make a figure's settings (viewer/results-chart-view.mjs figureCode)   // sf: the study filters on a table's rows, { facet key: level }   // openRows: `${group}:${row}` of the rows shown in full
// Show, the title bar's switch: Results (every kept thing, one row each: the paper's tables and figures in their places, then Saved, the
// project's own outputs, kept results and the chat's answers, then Built in) and Package. The filter field above the list narrows the rows
// shown by name, accents folded. (From chats was a third mode until 2026-10-23: a chat's answer is a Results row whose origin is a chat.)
const SHOW = [['results', 'Collection'], ['package', 'Package']];
let show = 'results', query = '', stopPackage = null;
// Tables and figures, the filter row's switch: both, only the tables or only the figures (Findability review, 12 Nov 2026, item 3)
const KINDS = [['all', 'All'], ['table', 'Tables'], ['figure', 'Figures']];
let kindShow = 'all';
const ROWS_PER_SCREEN = 10;   // a list longer than this carries its filter row without being asked: the review found 11 rows to a screen at 1,440 by 900
// the paper's items: the app's drawings, the folder's files and captions and the dependency graph, built again when one of them changes
// (the store changes its state in place: its version says when it changed)
let paperMemo = { s: null, version: -1, got: null, rows: null, captions: null, graph: null, out: null };
function paperNow() {
  const s = get(), version = getVersion(), got = folderPaper(activeFolder(), { onUpdate: arrived });
  if (paperMemo.s === s && paperMemo.version === version && paperMemo.got === got && paperMemo.rows === got?.rows && paperMemo.captions === got?.captions && paperMemo.graph === got?.graph && paperMemo.map === got?.map) return paperMemo.out;
  const out = { ...itemsOf(s, got), loading: !!got && !got.rows, graph: got?.graph || null, folder: got?.folder || null, map: got?.map || null };
  paperMemo = { s, version, got, rows: got?.rows, captions: got?.captions, graph: got?.graph, map: got?.map, out };
  return out;
}
/** The saved outputs no printed item is drawn by (a placed one is its item's row, not one more under Saved). */
const unplacedOutputs = (s, paper) => { const placed = new Set(paper.items.map(it => it.outputId).filter(Boolean)); return (s.outputs || []).filter(o => !placed.has(o.id)); };
const itemOf = id => paperNow().items.find(it => it.id === id) || null;
// The folder's answers arrive after the page is drawn: the rows and captions redraw the page (they change its counts), the graph only the
// lines it adds to (each row's origin, an item's connections), in place, so nothing the person scrolled to moves.
function arrived(got) {
  const ctx = shownCtx; if (!ctx || !document.querySelector('.out-page')) return;
  if (nav.page === 'list' && show === 'results') {
    const body = document.querySelector('[data-out-body]');
    if (got.graph && body) { body.innerHTML = listHtml(); wire(body, ctx); loadPending(body, ctx); wireFiles(body, ctx); return; }
    return redraw(ctx);
  }
  if (nav.page === 'item') {
    if (!got.graph) return redraw(ctx);
    const host = document.querySelector('[data-item-links]'); if (host) linksInto(host, itemOf(nav.id));
  }
}
// Find: the list's filter row is closed until the title bar's Find or ⌘F opens it, and stays open while it narrows the list
let findOpen = false;
export function selectShow(key) { if (SHOW.some(([k]) => k === key)) show = key; }
function resetOutputPages() {
  for (const key of ['mine', 'chats', ...SECTIONS.map(([id]) => id), ...FILE_GROUPS.map(([id]) => `files-${id}`)]) resetPagedList(`outputs-${key}`);
}
export function setFilter(q) { const next = String(q || ''); if (next !== query) resetOutputPages(); query = next; }
export function setKind(k) { if (k !== kindShow && KINDS.some(([key]) => key === k)) { resetOutputPages(); kindShow = k; } }
/** ⌘F (app.mjs findInView): on the list of tables and figures, opens the filter row and puts the caret in it. */
export function find() {
  if (nav.page !== 'list' || show === 'package' || !shownCtx) return false;
  if (!findOpen && !query) { findOpen = true; redraw(shownCtx); }
  document.querySelector('#out-q')?.focus();
  return true;
}
let pending = [];            // MCP definitions waiting for import
let fitChart = null;         // releases the chart's width hook
let pagers = [];             // the table and chart pagers of this render: [{ id, set(page) }]
let fitTables = [];          // releases the tables' width hooks
let shownCtx = null;         // the shell's context of the last render: the title bar's commands run with it

const TABLE_PAGE = PAGE_SIZE;   // a table shows its whole set of a review's studies before it pages: the app's page of fifty (lib/paging.mjs)
const TYPE_LABEL = CHART_WORDS;   // a chart type as a person names it (lib/output-describe.mjs)

const entryOf = id => outputById(get(), id) || builtinOutputs(get()).find(o => o.id === id) || null;
const kindLabel = spec => spec.kind === 'chart' ? TYPE_LABEL[spec.chart?.type] || 'Chart' : 'Table';
const exportsOf = outputFormats;

// The included studies drawn as figures (views/study-charts.mjs): rows of the Built in list that open a page of their own, one figure each.
const STUDY_FIGURES = { field: 'Studies by characteristic' };   // publications per year is the built-in figure of that name
const studyOf = id => (id === 'field' && studyCharts.hasFieldChart(get())) ? STUDY_FIGURES[id] : '';
/** The study chart's key for the paper: the characteristic it shows now (lib/app-items.mjs study:<field>). */
const studyKeys = () => { const f = studyField(get(), studyCharts.shownField()); return f ? [{ key: `study:${f.id}`, kind: 'figure', label: 'Figure' }] : []; };
// the chat's answers as rows (lib/results-registry.mjs), once per project state; a row is found by its id or by one of its records' ids
let chatMemo = { version: -1, s: null, rows: [] };
const chatsNow = () => { const s = get(), version = getVersion(); if (chatMemo.version !== version || chatMemo.s !== s) chatMemo = { version, s, rows: chatRows(s) }; return chatMemo.rows; };
const workOf = id => chatsNow().find(w => w.id === id || w.versions.some(v => v.recordId === id)) || null;
// filing the chat's records as rows writes the state, so it runs after the list is drawn (the list already shows them as they will be filed)
let filing = false;
function fileLater() {
  if (filing || !unfiledRecords(get()).length) return;
  filing = true;
  setTimeout(() => { filing = false; if (unfiledRecords(get()).length) update(st => { fileChatResults(st); return st; }); }, 0);
}
/** What the versions page lists: an output's specs, a kept result's states (its item), or a chat row's answers. */
function versionsOf(id) {
  const o = outputById(get(), id);
  if (o) return { kind: 'output', title: currentSpec(o).title, versions: o.versions };
  const w = workOf(id);
  if (w) return { kind: 'chat', title: w.title, versions: w.versions };
  const it = itemOf(id), key = it?.drawn?.result;
  if (key) return { kind: 'result', key, title: it.name, versions: resultVersions(get(), key) };
  return null;
}
export const navigationState = () => (nav.page === 'file' ? { section: `file:${nav.path}` } : { section: nav.presentation ? '' : nav.page === 'statistics' ? 'statistics' : nav.page === 'figure' ? (nav.recipeId ? `recipe:${nav.recipeId}` : `figure:${nav.fig}`) : nav.page === 'output' || (nav.page === 'versions' && entryOf(nav.id)) ? nav.id || '' : nav.page === 'record' ? `record:${nav.id}` : nav.page === 'study' ? `study:${nav.id}` : nav.page === 'item' ? `item:${nav.id}` : '' });
export function restoreNavigation(state) {
  const section = String(state?.section || '');
  if (section === 'statistics') Object.assign(nav, { page: 'statistics', statsFrom: 'list', statsTable: null });
  else if (section.startsWith('recipe:')) {
    const recipe = recipeById(section.slice(7));
    if (recipe) openFigure(recipe.code, recipe); else openList();
  } else if (section.startsWith('figure:')) Object.assign(nav, { page: 'figure', id: null, fig: section.slice(7), recipeId: null });
  else if (section.startsWith('item:')) Object.assign(nav, { page: 'item', id: section.slice(5), printedOpen: false });
  else if (section.startsWith('file:')) openFilePage(section.slice(5));
  else if (section.startsWith('record:') && workOf(section.slice(7))) Object.assign(nav, { page: 'record', id: section.slice(7) });
  else if (section.startsWith('study:') && studyOf(section.slice(6))) Object.assign(nav, { page: 'study', id: section.slice(6) });
  else if (section && entryOf(section)) Object.assign(nav, { page: 'output', id: section });
}
/** Opens a piece of the assistant's saved work in the page (it was the inspector's "Saved assistant work"). */
export function openRecord(id) { Object.assign(nav, { page: workOf(id) ? 'record' : 'list', id, feedback: '', chartPage: 0, tablePages: {}, sorts: {}, openRows: new Set() }); }
/** Opens one output (from a proposal or the assistant). */
export function openList() { closePresentationEditor(); Object.assign(nav, { page: 'list', id: null, feedback: '' }); }
/** A result by its output id from another page (a dataset's Used by): the paper's item that draws it when there is one, else the output's own page. */
export function openSourceFigure(key) {
  const it = paperNow().items.find(item => item.drawn?.app === key);
  if (it) { selectShow('results'); openItem(it.id); }
  else { openList(); selectShow('package'); }
}
export function openResult(id) { const it = paperNow().items.find(x => x.outputId === id); if (it) openItem(it.id); else openOutput(id); }
export function openOutput(id) { Object.assign(nav, { page: entryOf(id) ? 'output' : 'list', id, feedback: '', chartPage: 0, tablePages: {}, sorts: {}, openRows: new Set() }); }
/** Opens one table or figure of the paper (lib/paper-items.mjs), its printed versions shown when `printed`. */
export function openItem(id, { printed = false } = {}) { Object.assign(nav, { page: 'item', id, feedback: '', chartPage: 0, tablePages: {}, sorts: {}, openRows: new Set(), printedOpen: printed }); }

export function assistContext() {
  const paper = paperNow().items.map(it => `${it.name} (${typeWord(it.type)}${it.drawn ? `, drawn by ${it.drawn.viewLabel}` : ''}${it.printed.length ? `, ${it.printed.length} printed` : ''})`).slice(0, 40);
  const s = get(), list = (s.outputs || []).flatMap(o => { const sp = currentSpec(o); return sp ? [`${o.id}: ${sp.title} (${kindLabel(sp)}, v${o.versions?.at(-1)?.n ?? 1})`] : []; });
  const open = nav.id && entryOf(nav.id) ? currentSpec(entryOf(nav.id)) : null;
  return [`The paper's tables and figures: ${paper.join('; ') || 'none'}.`, `Saved outputs: ${list.length ? list.join('; ') : 'none saved'}. Use describe_data, query_project and propose_output.`,
    open ? `Open output spec (data): ${JSON.stringify(open).slice(0, 3000)}` : ''].filter(Boolean).join('\n');
}

function releaseView() { fileDoc?.release(); fileDoc = null; fitChart?.(); fitChart = null; fitTables.forEach(f => f()); fitTables = []; studyCharts.unmount(); stopPackage?.(); stopPackage = null; }
export function unmount(repainting) {
  releaseView();
  if (!repainting) closePresentationEditor();
}
export const focus = () => (nav.page === 'study' ? studyCharts.focus() : null);
/** The output open on the page, for "Ask about this" (app.mjs). */
export const current = () => (nav.page === 'output' && entryOf(nav.id) ? nav.id : null);

// ---- the title bar ------------------------------------------------------------------------
// The page's head is the title bar (lib/topbar.mjs): the list names the page, counts it and offers New table and New figure; an output,
// its versions, its editor and a piece of the assistant's work are sub-pages, each with Back, its own name and its own commands. What an
// action reported is the bar's message on the list and the versions (the other sub-pages have a status line that carries it).
// an item waits while the folder is read (a restored page names one the folder gives); once read, one that is gone goes back to the list
const itemGone = () => { const p = paperNow(); return !p.loading && !p.items.some(it => it.id === nav.id); };
const checkPage = () => { if (nav.page === 'file' ? !nav.path : nav.page === 'item' ? itemGone() : nav.page === 'record' ? !workOf(nav.id) : nav.page === 'study' ? !studyOf(nav.id) : nav.page === 'versions' ? !versionsOf(nav.id) : nav.page !== 'list' && nav.page !== 'edit' && nav.page !== 'figure' && nav.page !== 'statistics' && !entryOf(nav.id)) nav.page = 'list'; };
const message = () => (nav.page === 'list' || nav.page === 'versions' || nav.page === 'item' ? nav.feedback : '');
const redraw = ctx => ctx.rerender(message());
const goTo = (page, rerender) => { nav.page = page; nav.feedback = ''; nav.errors = []; rerender(); };

// Make a figure (views/make-figure.mjs, the summary page's own page): loaded when opened, off the startup graph
let figureMod = null, figureLoad = null;
const loadFigure = () => (figureLoad ||= import('./make-figure.mjs').then(m => (figureMod = m), e => { figureLoad = null; throw e; }));
/** Opens Make a figure at `code` (its settings); the promise settles when its module is loaded. */
export function openFigure(code = 'kind=bar', recipe = null) { Object.assign(nav, { page: 'figure', id: null, fig: code, recipeId: recipe?.id || null, composition: structuredClone(recipe?.composition || null), feedback: '' }); return loadFigure(); }
// the chat's arrange_page: views/make-figure.mjs assistFigure
export const assistArrange = (a, inView) => loadFigure().then(m => m.assistFigure(a, () => figureHost(() => {}), openFigure, inView ? () => shownCtx?.rerender() : null));
const recipeById = id => get().figureRecipes?.find(r => r.id === id && (r.composition ? Array.isArray(r.composition.panels) : r.code));
function saveRecipe(data, rerender) {
  const entry = { ...data, id: nav.recipeId || newOutputId(), at: new Date().toISOString() };
  update(s => {
    const list = s.figureRecipes ||= [], i = list.findIndex(r => r.id === entry.id);
    if (i < 0) list.push(entry); else list[i] = entry;
    return s;
  });
  nav.recipeId = entry.id;
  shownCtx?.refreshCounts?.();
  shownCtx?.say?.('Saved to Tables and figures');
  rerender();
}
const figureHost = rerender => {
  const session = nav.page === 'figure' ? nav.presentation : null;
  const host = { nav: session?.builder || nav, rerender, ctx: shownCtx || {}, back: () => goTo('list', rerender),
    saveRecipe: data => saveRecipe(data, rerender), statistics: table => { nav.statsFrom = 'figure'; nav.statsTable = table; goTo('statistics', rerender); }, placeOf: id => paperNow().items.find(x => x.outputId === id)?.label || '' };
  if (!session) return host;
  return { ...host, presentation: true, back: () => session.back(false),
    overflow: [{ id: 'out-slide-details', label: 'Edit slide details', run: () => { nav.page = 'edit'; rerender(); } }],
    saveRecipe({ code, title, places }) {
      const outputSpec = { id: nav.draft.id, kind: 'chart', title,
        query: { from: 'figure-recipe', code, ...(places ? { places } : {}) },
        chart: { type: new URLSearchParams(code).get('kind') } };
      if (session.save({ title, outputSpec, ...slideImage(session) })) return session.back(true);
      host.ctx.say?.('The presentation section is no longer editable.');
    } };
};

/** The title bar of the page in view, a pure function of the page's state; `run(act, extra)` makes a command's handler. */
export function pageSpec(st, run = () => () => {}) {
  // a table or figure of the paper: Open in the page that owns its data, its Download (a table the output renderer draws; a figure's
  // panel has its own), or Open in Files for one that is a file only; Show in Dependencies and Duplicate in More
  if (st.page === 'item') return { title: st.title, back: { label: 'Back to Tables and figures', run: run('back', { to: 'list' }) },
    // the flow diagram's two looks: the app's drawing, the journal's
    ...(st.look ? { view: { id: 'out-flow-look', label: 'Figure style', attr: 'data-flow-look', value: st.look, items: [['app', 'App'], ['print', 'Print']], run: run('flow-look') } } : {}),
    actions: [...(st.open ? [{ id: 'out-item-open', label: `Open in ${st.open}`, run: run('item-source') }] : []),
      ...(st.file ? [{ id: 'out-item-file', label: 'Open in Files', run: run('item-file') }] : []),
      // a drawn table without a spec of its own (the search summary, Summary of findings) downloads from here too, its panel not headed twice
      ...(st.download ? [{ id: 'out-download', label: 'Download', icon: 'download', menu: true, disabled: !!st.downloadOff, run: run('item-download') }] : [])],
    overflow: [...(st.place ? [{ id: 'out-item-package', label: 'Add to package…', run: run('item-package') }, { id: 'out-item-insert', label: 'Insert in manuscript', run: run('item-insert') }] : []),
      ...(st.versions ? [{ id: 'out-item-versions', label: 'Versions', run: run('item-versions') }] : []),
      ...(st.deps ? [{ id: 'out-item-deps', label: 'Show in Dependencies', run: run('item-deps') }] : []), ...(st.duplicable ? [{ id: 'out-item-duplicate', label: 'Duplicate', run: run('item-duplicate') }] : [])] };
  // a file of the folder, shown here (a workbook as a sheet, a Word file as pages): the live table it was exported from when Lykos made it,
  // the app that edits it, Show in Finder; Open in Files keeps the old way (the owner, 5 Dec 2026: "why cant i open them")
  if (st.page === 'file') return { title: st.title, back: { label: 'Back to Tables and figures', run: run('back', { to: 'list' }) },
    actions: [...(st.live ? [{ id: 'out-file-live', label: 'Open live table', role: 'primary', run: run('file-live') }] : []),
      ...(st.external ? [{ id: 'out-file-external', label: st.external, run: run('file-external') }] : [])],
    overflow: [...(st.reveal ? [{ id: 'out-file-reveal', label: 'Show in Finder', run: run('file-reveal') }] : []), { id: 'out-file-files', label: 'Open in Files', run: run('file-files') }] };
  if (st.page === 'output') return { title: st.title, back: { label: 'Back to Tables and figures', run: run('back', { to: 'list' }) },
    actions: [st.builtin ? { id: 'out-duplicate', label: 'Duplicate', icon: 'duplicate', run: run('duplicate') } : { id: 'out-edit', label: 'Edit', run: run('edit') },
      { id: 'out-download', label: 'Download', icon: 'download', menu: true, disabled: !st.ready, run: run('download') }],
    // Show in folder is the last entry of Download, so a built-in output has no More of one entry.
    overflow: st.builtin ? [] : [{ id: 'out-package', label: 'Add to package…', run: run('place-package') }, { id: 'out-insert', label: 'Insert in manuscript', run: run('place-insert') }, '-',
      { id: 'out-versions', label: 'Versions', run: run('versions') }, { id: 'out-ask', label: 'Ask about this', run: run('ask') }, { id: 'out-copy-duplicate', label: 'Duplicate', run: run('duplicate') },
      { id: 'out-copy-spec', label: 'Copy spec', run: run('copy') }, '-', { id: 'out-delete', label: 'Delete', danger: true, run: run('delete') }] };
  if (st.page === 'study') return { title: st.title, back: { label: 'Back to Tables and figures', run: run('back', { to: 'list' }) },
    actions: [{ id: 'out-study-download', label: 'Download', icon: 'download', menu: true, run: run('study-download') }],
    overflow: st.place ? [{ id: 'out-study-package', label: 'Add to package…', run: run('study-package') }, { id: 'out-study-insert', label: 'Insert in manuscript', run: run('study-insert') }] : [] };
  if (st.page === 'versions') return { title: `Versions: ${st.title}`, back: { label: `Back to ${st.title}`, run: run('back', { to: st.backTo || 'output' }) }, actions: [], overflow: [] };
  if (st.page === 'edit') return { title: st.title, back: { label: st.backTo ? `Back to ${st.backTo}` : 'Back to Tables and figures', run: run('back', { to: st.from }) },
    actions: [{ id: 'out-save', label: 'Save', role: 'primary', run: run('save') }], overflow: st.presentation ? [] : [{ id: 'out-statistics', label: 'Statistical analysis', run: run('statistics') }] };   // Back is the one way out
  if (st.page === 'record') {
    // An answer with no rows cannot be saved as an output; Open in chat (to ask again) is then the page's one action.
    const chat = { id: 'out-rec-chat', label: 'Open in chat', run: run('record-chat') }, remove = { id: 'out-rec-delete', label: 'Delete', danger: true, run: run('record-delete') };
    return { title: st.title, back: { label: 'Back to Tables and figures', run: run('back', { to: 'list' }) },
      actions: st.saveable ? [{ id: 'out-rec-save', label: 'Save as output', role: 'primary', run: run('record-save') }] : st.empty ? [{ ...chat, role: 'quiet' }] : [],
      overflow: st.empty ? [remove] : [chat, '-', remove] };
  }
  if (st.show === 'package') return { title: 'Tables and figures',
    view: { id: 'out-show', label: 'Show', attr: 'data-out-show', value: 'package', items: SHOW, run: st.onShow || (() => {}) },
    // Find stays, disabled (the package lists no outputs to find in): the switch stands before the end group, so a Find that went
    // away moved it when Package was pressed
    find: { disabled: true, run: () => {} },
    actions: [{ id: 'pkg-build-changed', label: 'Build changed', role: 'primary', run: run('pkg-build-changed') }],
    overflow: [{ id: 'pkg-add-part', label: 'Add part', run: run('pkg-add-part') }, { id: 'pkg-import', label: 'Read from the folder\'s documents…', run: run('pkg-import') }, { id: 'pkg-files', label: 'Export figures as files…', run: run('pkg-files') }] };
  // the list: the title, the Show switch, Find and one New menu (a table or a figure), so the bar holds one act; the counts are the section heads' (no status beside the title, 2026-10-21: the owner found it poor)
  return { title: 'Tables and figures',
    view: { id: 'out-show', label: 'Show', attr: 'data-out-show', value: st.show || 'results', items: SHOW, run: st.onShow || (() => {}) },
    // Find: the filter row, closed until asked for; the title bar draws it beside the panel toggles, pressed while the row is open or narrows the list
    find: { pressed: !!st.finding, run: run('find') },
    actions: [{ id: 'out-new', label: 'New', icon: 'plus', menu: true, run: run('new-menu') }], overflow: [] };
}
let dependencySource;
export function page(rerender) {
  checkPage();
  if (!dependencySource && (get().outputs || []).some(o => currentSpec(o)?.query?.from === 'dependencies')) {
    dependencySource = import('../lib/deps-source.mjs');
    dependencySource.then(() => {
      modelMemo = { spec: null, s: null, out: null };
      rerender?.();
    }, () => { dependencySource = null; });
  }
  const s = get(), run = (act, o = {}) => anchor => doAct(act, { id: nav.id, ...o, anchor }, shownCtx || { rerender, refreshCounts: () => {}, go: () => {} });
  if (nav.page === 'statistics') return { title: 'Statistical analysis', back: { label: nav.statsFrom === 'edit' ? 'Back to the editor' : nav.statsFrom === 'figure' ? 'Back to Make a figure' : 'Back to Tables and figures', run: () => { nav.statsTable = null; goTo(nav.statsFrom || 'list', rerender); } }, actions: [], overflow: [] };
  if (nav.page === 'figure') { if (figureMod) return figureMod.figureTitle(figureHost(rerender)); loadFigure().then(() => rerender?.(), () => {}); return { title: 'Make a figure', back: { label: 'Back to Tables and figures', run: () => goTo('list', rerender) }, actions: [], overflow: [] }; }
  if (nav.page === 'file') { const can = activeFolder()?.can || {}; return pageSpec({ page: 'file', title: fileTitle(nav.path), live: nav.fileOut && entryOf(nav.fileOut) ? nav.fileOut : '',
    external: can.openExternal ? externalLabel(nav.path) : '', reveal: !!can.reveal }, run); }
  if (nav.page === 'output') { const spec = currentSpec(entryOf(nav.id)); return pageSpec({ page: 'output', title: spec.title, builtin: isBuiltin(nav.id), ready: !!modelOf(spec).m }, run); }
  if (nav.page === 'study') return pageSpec({ page: 'study', title: studyOf(nav.id), place: studyKeys().length > 0 }, run);
  if (nav.page === 'versions') { const v = versionsOf(nav.id); return pageSpec({ page: 'versions', title: v.title, backTo: v.kind === 'output' ? 'output' : v.kind === 'chat' ? 'record' : 'item' }, run); }
  if (nav.page === 'edit' && nav.presentation) return pageSpec({ page: 'edit', presentation: true, backTo: 'Presentation',
    title: nav.draft.kind === 'chart' ? 'Edit figure' : 'Edit table' }, run);
  if (nav.page === 'edit') return pageSpec({ page: 'edit', from: nav.from, backTo: nav.from === 'output' && entryOf(nav.id) ? currentSpec(entryOf(nav.id)).title : '', title: !outputById(s, nav.draft.id) ? (nav.draft.kind === 'chart' ? 'New figure' : 'New table') : `Edit: ${nav.draft.title}` }, run);
  if (nav.page === 'record') { const w = workOf(nav.id), empty = emptyAnswer(w); return pageSpec({ page: 'record', title: w.title, empty, saveable: !empty && !!outputSpecOf(s, w.record) }, run); }
  if (nav.page === 'item') {
    const it = itemOf(nav.id), d = it?.drawn;
    if (!it) return pageSpec({ page: 'item', title: 'Tables and figures' }, run);
    return pageSpec({ page: 'item', title: it.name, look: d?.draw === 'prisma' ? flowLookOf() : '', open: d && d.view !== 'outputs' ? d.viewLabel : '', file: !d && !!it.printed.length, download: !!d?.spec || hasItemMenu(d), downloadOff: !d?.spec && !!drawnEmpty(d), duplicable: !!d?.spec, place: keysOfDrawn(d).length > 0 && !d.notRun, versions: !!d?.result,
      deps: !!(d?.node || it.printed.length) && !!activeFolder() }, run);
  }
  const paper = paperNow();
  return pageSpec({ page: 'list', show, finding: findOpen || !!query, parts: (s.package?.parts || []).length, onShow: key => { selectShow(key); rerender?.(); },
    figures: paper.counts.figures + unplacedOutputs(s, paper).filter(o => currentSpec(o)?.kind === 'chart').length, tables: paper.counts.tables + unplacedOutputs(s, paper).filter(o => currentSpec(o)?.kind !== 'chart').length }, run);
}

// The row picked on the list (the owner, 6 Dec 2026: "clicking items move the scroll position"): a press shows the item in Details beside the
// list, which stays where it is; a second press, or Open in Details, opens its page. { kind: 'item' | 'output', id } or null.
let picked = null;
const pickedAttr = (kind, id) => (picked?.kind === kind && picked.id === id ? { 'data-picked': 'true' } : {});
let shownKey = null, listPlace = 0, opensAt = null, waiting = false, leftList = false;   // the page last drawn, the list's place when an item opened from it
/**
 * Where the view opens after this paint (app.mjs paint, given the place before it and the page as it stood), once: the top of a page just
 * opened, the list as it was left on the way back (its scroll, its open disclosures: app.mjs's snapshot); else null.
 */
export function scrollPlace(before = 0, snap = null) {
  if (leftList) { listPlace = snap || before; leftList = false; }   // the list as it was before this paint (app.mjs's snapshot, a copy)
  const at = opensAt; opensAt = null;
  return at;
}
// Before the page's first draw (prepare: the shell waits for it when the module loads, ahead of a visit when the rail loads it early): the
// addons' chart types (lib/addons.mjs), and the folder's rows and captions for up to FIRST_WAIT, so a first visit draws the list once with
// them instead of drawing it, then again with rows that push it down (17 Nov 2026: Sham's first visit drew the page three times, rows moved
// 78 px). A render without prepare (a test) asks for the addons and draws again when they arrive.
let addonsAsked = false;
const FIRST_WAIT = 500;
export function prepare() {
  addonsAsked = true;
  // the rows only: a page loaded ahead and never shown reads no scripts and builds no graph (the first draw's paperNow asks for them)
  const rows = new Promise(done => { const got = folderPaper(activeFolder(), { graph: false, onUpdate: g => { arrived(g); done(); } }); if (!got || got.rows) done(); });
  return Promise.all([loadAddons().catch(() => []), Promise.race([rows, new Promise(r => setTimeout(r, FIRST_WAIT))])]);
}
export function render(el, ctx) {
  if (!addonsAsked) { addonsAsked = true; loadAddons().then(list => { if (list.length && el.isConnected) ctx.rerender(); }); }
  // an item read from a document takes what its file now says where it was never edited here (lib/package-follow.mjs)
  import('../lib/package-follow-run.mjs').then(f => f.syncFollow(activeFolder(), { onDone: changed => { if (changed.length && el.isConnected) ctx.rerender(); } }));
  releaseView();
  shownCtx = ctx;
  pagers = [];
  checkPage();
  // a page of its own (an item, an output, its editor) opens at its top; back on the list, the list is where it was left (scrollPlace)
  const key = `${nav.page}:${nav.id || ''}:${show}`, moved = key !== shownKey;
  leftList = moved && !!shownKey?.startsWith('list:');
  if (moved && shownKey != null) opensAt = nav.page === 'list' && !shownKey.startsWith('list:') ? listPlace : 0;
  else if (!moved) opensAt = waiting ? listPlace : null;
  waiting = nav.page === 'list' && (opensAt?.top ?? opensAt) > 0 && !!paperNow().loading;   // the list is short until the folder is read: its place waits for it
  shownKey = key;
  const html = nav.page === 'file' ? fileHtml() : nav.page === 'statistics' ? '<div class="out-statistics" data-output-statistics></div>' : nav.page === 'figure' ? '<div class="out-figure" data-out-figure></div>' : nav.page === 'study' ? '<div id="out-study-body"></div>' : nav.page === 'item' ? itemHtml() : nav.page === 'output' ? outputHtml() : nav.page === 'edit' ? editHtml() : nav.page === 'versions' ? versionsHtml() : nav.page === 'record' ? recordHtml()
    : show === 'package' ? '<div class="pkg-root" data-pkg-root></div>' : `${filterShown() ? filterBar() : ''}<div class="out-list-body" data-out-body>${listHtml()}</div>`;
  el.innerHTML = `<section class="out-page" data-page="${nav.page}">${html}</section>`;
  wire(el, ctx);
  if (nav.page === 'list' && show === 'package') {
    const host = el.querySelector('[data-pkg-root]');
    Promise.all([import('./package-view.mjs'), import('../lib/vcs-watch.mjs')]).then(([pv, w]) => { if (!host.isConnected) return; const folder = activeFolder(); stopPackage = pv.mountPackage(host, { say: m => ctx?.say?.(m), folder, repo: folder ? w.repoOf(folder) : null }); });
  }
  if (nav.page === 'list' && show !== 'package') {
    if (show === 'results') { loadPending(el, ctx); wireFiles(el, ctx); }
    // typing filters the list below the field; the field itself is never redrawn, so it keeps its caret
    const q = el.querySelector('#out-q'), body = el.querySelector('[data-out-body]');
    if (q && body) q.oninput = () => { setFilter(q.value); body.innerHTML = listHtml(); wire(body, ctx); if (show === 'results') { loadPending(body, ctx); wireFiles(body, ctx); } };
    el.querySelectorAll('[data-out-kind]').forEach(b => { b.onclick = () => { setKind(b.dataset.outKind); redraw(ctx); }; });
    // Escape in the empty field closes the row
    q?.addEventListener('keydown', e => { if (e.key === 'Escape' && !q.value) { e.preventDefault(); e.stopPropagation(); findOpen = false; redraw(ctx); } });
  }
  if (nav.page === 'statistics') {
    const host = el.querySelector('[data-output-statistics]');
    import('./output-statistics.mjs').then(m => { if (host.isConnected) m.renderStatistics(host, ctx, nav.statsTable); })
      .catch(err => { if (host.isConnected) host.textContent = err.message; });
  }
  if (nav.page === 'figure' && figureMod) figureMod.renderFigure(el.querySelector('[data-out-figure]'), figureHost(ctx.rerender));
  if (nav.page === 'study') studyCharts.render(el.querySelector('#out-study-body'), ctx, nav.id);
  if (nav.page === 'item') drawItem(el, ctx);
  if (nav.page === 'file') drawFile(el, ctx);
  if (nav.page === 'list' && show === 'results') { drawPrinted(ctx); fileLater(); checksLater(ctx); exportsLater(ctx); }
}

// ---- one table or figure of the paper -----------------------------------------------------------
// Its type, place and printed versions in one status line; then the item: the app's drawing by its own page's renderer, or, for an item
// that is a file only, its printed image as it is. Under it the caption's legend (closed), its connections (what it is made from, what uses
// it, from the dependency graph; Show in Dependencies for the whole path) and its printed versions (closed unless asked for), each a row
// that opens the file in Files.
const placeWords = p => `${p.label}, ${p.place === 'supplement' ? 'supplement' : 'main text'}`;
const placeText = it => (it.label ? `${it.label}, ${it.place === 'supplement' ? 'supplement' : 'main text'}` : 'Not placed yet');
const legendHtml = it => (it.legend || it.label ? `${it.label ? `<strong>${esc(it.label)}.</strong> ` : ''}${esc(it.legend || '')}` : '');
function itemHtml() {
  const it = itemOf(nav.id);
  if (!it) return `<p class="out-none meta">Reading the project folder</p>`;
  const d = it.drawn;
  // the item's type, place and source are rows of Details below the drawing, never one line of dot-joined parts; a run's feedback stands alone
  const meta = nav.feedback ? uiStatusLine({ id: 'out-meta', label: 'Item details', parts: [{ id: 'out-feedback', text: nav.feedback, drop: 0 }] }) : '';
  const spec = d?.spec, model = spec ? modelOf(spec) : null;
  const drawing = spec ? (model.error ? `<p class="out-error">${esc(model.error)}</p>` : `${titleNotice(it, model.m)}${tableTools(spec)}${rowFilterBar(model.m)}${bodyHtml(model.m)}`) : '<div class="tf-drawing" data-item-draw></div>';
  // the legend reads under the drawing as it prints, its label in bold; nothing to open
  // the flow in Print carries its caption on its page, as the journal prints it (views/outputs-paper.mjs drawInto)
  const legend = it.legend && !(d?.draw === 'prisma' && flowLookOf() === 'print') ? `<p class="tf-legend out-legend" id="out-legend">${legendHtml(it)}</p>` : '';
  const printed = it.printed.length ? `<section class="out-section out-printed" id="out-printed-list"><h2 class="out-sub">Printed versions</h2>${uiList({ id: 'out-printed-rows', label: 'Printed versions', cols: COLS, rows: it.printed.map(r => uiRow({ table: true, attrs: { 'data-printed': r.path },
      main: { html: openTitle({ title: baseName(r.path) }, `data-act="file" data-path="${esc(r.path)}"`, r.part === 'caption' ? 'Document' : it.kind === 'table' ? 'Table' : 'Figure'),
        detail: detailOf([r.place, (r.copies?.length || 1) > 1 ? `${plural(r.copies.length - 1, 'copy', 'copies')} elsewhere` : '', r.part === 'caption' ? 'holds its caption' : ''].filter(Boolean).join(', ')) },
      cells: [whenCell(r.mtime ? ago(r.mtime) : ''), sourceCell(r.formats.map(f => f.toUpperCase()).join(', '), (r.copies || [r.path]).join('\n'))], end: uiRowEnd({ reserve: true }) })) })}</section>` : '';
  return `${meta}${traceHtml(spec, { item: it, m: model?.m })}${drawing}${legend}<section class="out-section" data-item-links>${linksHtml(it, [])}</section><section class="out-section" data-item-detail hidden></section>${printed}`;
}
// ---- a table drawn from the extraction: its columns and rows as the person chose them (s.tableChoices, lib/output-spec.mjs withTableChoice),
// and its title's count against the studies it holds (lib/title-counts.mjs) ------------------------------------------------------------------
const isExtractionTable = spec => spec?.kind === 'table' && ['studies', 'arms'].includes(spec.query?.from || 'studies') && !!spec.query?.template;
function tableTools(spec) {
  if (!isExtractionTable(spec)) return '';
  const perArm = !!get().tableChoices?.[spec.id]?.perArm;
  return uiBar({ kind: 'tools', id: 'out-table-tools', label: 'Table', view: { id: 'out-rows-v', label: 'Rows', attr: 'data-out-rows', value: perArm ? 'arm' : 'study', items: [['study', 'One row per study'], ['arm', 'One row per arm']] },
    actions: [{ id: 'out-cols', label: 'Columns', icon: 'table', role: 'secondary', menu: true }] });
}
// ---- where a result comes from (Findability review, 12 Nov 2026, finding 2) -------------------------------------------------------
// Under the title, rows of links: the dataset it reads (opens it in Datasets), the analysis run that dataset records, and its place in the
// paper (opens the document that holds its caption). Only what the project records is drawn; nothing records nothing.
// How it is made follows, open on the page (the owner, 22 Nov 2026: "how the figures tables were create should be open and well
// defined"): the rows it reads and its filter, its columns or a chart's fields, what it summarises and how, its sections and its order, in
// the words of Details (lib/output-describe.mjs dataRows and showsRows), which no longer repeats them for a table or figure on its page.
const MADE = new Set(['data', 'shows']);
let madeMemo = { spec: null, s: null, version: -1, rows: [] };
function madeRows(spec, result) {
  const s = get(), version = getVersion();
  if (madeMemo.spec !== spec || madeMemo.s !== s || madeMemo.version !== version) {
    let rows; try { rows = describeOutput(s, spec, { result }).filter(x => MADE.has(x.id)).flatMap(x => x.rows); } catch { rows = []; }
    madeMemo = { spec, s, version, rows };
  }
  return madeMemo.rows;
}
function traceHtml(spec, { item = null, entry = null, m = null } = {}) {
  if (!spec) return '';
  const s = get(), ds = datasetOfSpec(s, spec), run = ds ? runOfDataset(ds) : null, map = paperNow().map;
  const place = item?.label ? { label: item.label, place: item.place } : entry ? placeOfOutput(entry, map) : null;
  const doc = item?.legendDocs?.[0] || '';
  const row = (id, label, inner) => `<div class="out-fact" data-trace="${id}"><dt>${esc(label)}</dt><dd>${inner}</dd></div>`;
  // the page has run the query to draw it: its count and columns are not asked for again
  const result = m?.result ? { total: m.result.total, columns: (m.result.columns || []).map(c => c.label) } : null;
  // the dataset's link names it and the run's link where it came from, so their words are not said twice
  const said = new Set([...(ds ? ['Drawn from'] : []), ...(run ? ['Dataset from'] : [])]);
  const made = spec.query ? madeRows(spec, result).filter(r => !said.has(r.label)).map(r => row('made', r.label, `<span>${esc(r.value)}</span>`)) : [];
  const rows = [
    ds ? row('dataset', 'Dataset', uiLink({ label: ds.name, title: `Open ${ds.name} in Datasets`, attrs: { 'data-act': 'to-dataset', 'data-id': ds.id } })) : '',
    run ? row('analysis', 'Analysis', uiLink({ label: `Run ${run.name}`, title: `Open ${run.path} in Files`, attrs: { 'data-act': 'trace-file', 'data-path': run.path } })) : '',
    ...made,
    place ? row('place', 'Placed', doc ? uiLink({ label: placeWords(place), title: `Open ${baseName(doc)} in Files`, attrs: { 'data-act': 'trace-file', 'data-path': doc } }) : `<span>${esc(placeWords(place))}</span>`) : '',
  ].filter(Boolean);
  if (!rows.length) return '';
  // closed until asked: eleven lines of how a figure is made stood between its title and the figure, which began 330 px down the page
  // (ergonomics review, 28 Nov 2026); the summary line keeps what is read at a glance, the dataset's count and where it is placed
  const reads = spec.query ? madeRows(spec, result).find(r => r.label === 'Reads now')?.value || '' : '';
  const meta = [ds?.name || '', reads, place ? placeWords(place) : ''].filter(Boolean).join(', ');
  return disclosure({ id: 'out-made', title: 'How it is made', meta, className: 'out-made', body: `<dl class="out-facts out-trace" id="out-trace" aria-label="How it is made">${rows.join('')}</dl>` });
}
/** The package item that holds this item's label (Table S1), or null. */
const packageIdOf = it => { const pkg = get().package; return it?.label && pkg?.items ? [...packageLabels(pkg)].find(([, l]) => l === it.label)?.[0] || null : null; };
/** The studies a table holds (each once, however many arms it shows). */
const studiesIn = m => new Set((m?.result?.refs || []).flat()).size || m?.result?.total || 0;
function titleNotice(it, m) {
  if (!m || m.spec.kind !== 'table' || !isExtractionTable(m.spec)) return '';
  const s = get(), n = studiesIn(m), pid = packageIdOf(it), own = pid ? s.package.items[pid].title || '' : '';
  const of = includedStudies(s).length;
  const mine = own ? staleTitle(own, n, { of }) : null, printed = it.caption && it.caption !== own ? staleTitle(it.caption, n, { of }) : null;
  if (mine) return uiNotice({ id: 'out-title-count', label: 'Title count', text: mine.text, actions: [{ id: 'out-title-fix', label: `Correct to ${n}`, attrs: { 'data-pkg': pid } }] });
  if (printed) return uiNotice({ id: 'out-title-count', label: 'Title count', text: `${printed.text} in the printed caption. ${own ? 'The package title is right: build the document again to print it' : ''}`.trim() });
  return '';
}
// ---- a table's rows by what their studies are (plan §4.15j, "Filters by what the studies are"): sham type, modality, indication, where the
// records came from, scale; any study-level field that groups the studies (lib/study-facets-app.mjs). A row stays when one of its studies passes.
const hasStudyRows = m => m?.spec?.kind !== 'chart' && (m?.groups || []).some(g => (g.refs || []).some(r => r?.length));
function rowStudyFilter() {
  if (!Object.values(nav.sf).some(Boolean)) return null;
  const { facets, studyOf } = appStudyFacets(get(), getVersion()), f = facetFilter(facets, nav.sf);
  return f.active ? { keep: ref => (ref || []).some(id => { const s = studyOf(id); return !!s && f.passes(s); }) } : null;
}
function rowsKept(m) {
  const sf = hasStudyRows(m) ? rowStudyFilter() : null;
  if (!sf) return { groups: m.groups, kept: null };
  const groups = m.groups.map(g => { const at = g.cells.map((_, i) => i).filter(i => sf.keep(g.refs?.[i])), pick = xs => (Array.isArray(xs) && xs.length === g.cells.length ? at.map(i => xs[i]) : xs);
    return { ...g, cells: pick(g.cells), refs: pick(g.refs), rows: pick(g.rows) }; }).filter(g => g.cells.length);
  return { groups, kept: groups.reduce((n, g) => n + g.cells.length, 0) };
}
function rowFilterBar(m) {
  if (!m || !hasStudyRows(m)) return '';
  const { kept } = rowsKept(m), total = m.groups.reduce((n, g) => n + g.cells.length, 0), on = kept != null;
  return uiBar({ kind: 'head', id: 'out-sf-head', label: 'Rows', lead: { title: 'Rows', level: 'h3' }, status: { id: 'out-sf-count', text: on ? `${kept} of ${total}` : String(total), ch: 12 },
    actions: [{ id: 'out-sf', label: on ? 'Add filter' : 'Filter by study', icon: 'filter', role: 'secondary', menu: true }, ...(on ? [{ id: 'out-sf-clear', label: 'Clear filters', role: 'quiet' }] : [])] });
}
function wireRowFilter(el, ctx) {
  el.querySelector('#out-sf')?.addEventListener('click', e => {
    const { facets, studyOf } = appStudyFacets(get(), getVersion()), m = modelOf(itemOf(nav.id)?.drawn?.spec).m;
    const ids = [...new Set(m.groups.flatMap(g => (g.refs || []).flat()).map(studyOf).filter(Boolean))];
    const items = facetMenu(facets, nav.sf, ids, next => { nav.sf = next; nav.tablePages = {}; redraw(ctx); });
    showMenu(e.currentTarget, items.length ? items : [{ label: 'No study field groups these rows', disabled: true }], { align: 'start' });
  });
  el.querySelector('#out-sf-clear')?.addEventListener('click', () => { nav.sf = {}; nav.tablePages = {}; redraw(ctx); });
}
function wireTableTools(el, ctx) {
  const it = itemOf(nav.id), spec = it?.drawn?.spec;
  if (!isExtractionTable(spec)) return;
  const choose = patch => { update(st => { const all = { ...(st.tableChoices || {}) }; all[spec.id] = { ...(all[spec.id] || {}), ...patch }; st.tableChoices = all; return st; }); redraw(ctx); };
  el.querySelectorAll('[data-out-rows]').forEach(b => b.onclick = () => choose({ perArm: b.dataset.outRows === 'arm' }));
  el.querySelector('#out-cols')?.addEventListener('click', e => {
    const s = get(), perArm = !!s.tableChoices?.[spec.id]?.perArm, all = [...tableColumnChoices(s, spec)];
    if (perArm) all.splice(1, 0, 'Arm label');
    const shown = new Set(spec.query.select || []), keep = l => /^study label$/i.test(l);
    const set = next => choose({ select: all.filter(l => next.has(l)) });
    showMenu(e.currentTarget, [{ label: 'Show all columns', disabled: all.every(l => shown.has(l)), run: () => set(new Set(all)) }, '-',
      ...all.map(l => ({ label: l, checked: shown.has(l), checkType: 'checkbox', disabled: keep(l), run: () => { const next = new Set(shown); if (next.has(l)) next.delete(l); else next.add(l); set(next); } }))]);
  });
  el.querySelector('#out-title-fix')?.addEventListener('click', e => {
    const pid = e.currentTarget.dataset.pkg, model = modelOf(spec).m, n = studiesIn(model);
    update(st => { const x = st.package?.items?.[pid]; const f = x && staleTitle(x.title, n); if (f) x.title = f.fixed; return st; });
    nav.feedback = 'Title corrected'; redraw(ctx);
  });
}

/** The item's details as rows: its type, place and source, then what it is made from and what uses it (the graph's words added when read). */
function linksHtml(it, extra) {
  const made = [...new Set([...(it?.madeFrom || []), ...(extra.madeFrom || [])])], used = [...new Set([...(it?.usedBy || []), ...(extra.usedBy || [])])];
  // a label and its value, in two columns; the scripts that made it are one list, not a "Made by" each
  const scripts = list => { const s = list.filter(x => /^Made by /.test(x)).map(x => x.slice(8)), rest = list.filter(x => !/^Made by /.test(x)).map(x => x.replace(/^From /, ''));
    return [...rest, ...(s.length ? [`${s.length === 1 ? 'Script' : 'Scripts'}: ${s.join(', ')}`] : [])]; };
  const line = (id, label, list, none) => `<div class="out-fact" data-link="${esc(id)}"><dt>${esc(label)}</dt><dd>${(list.length ? scripts(list) : [none]).map(x => `<span>${esc(x)}</span>`).join('')}</dd></div>`;
  // the whole path is Dependencies': its head's one act, there while a folder gives the graph something to show
  const deps = activeFolder() && (it?.drawn?.node || it?.printed.length);
  const head = uiBar({ kind: 'head', label: 'Details', id: 'out-links-head', cls: 'out-sec-head', lead: { title: 'Details', level: 'h2' },
    ...(deps ? { actions: [{ id: 'out-links-deps', label: 'Show in Dependencies' }] } : {}) });
  const facts = it ? [line('kind', 'Type', [typeWord(it.type)], ''), line('place', 'Placed', [placeText(it)], ''), line('source', 'Drawn by', [it.drawn ? it.drawn.viewLabel : 'File only'], ''),
    ...(it.printed.length ? [line('printed', 'Printed', [printedText(it)], '')] : [])] : [];
  return `${head}<dl class="out-facts" id="out-links">${[...facts, line('from', 'Made from', made, paperNow().graph ? 'Nothing the project records' : 'Reading the project'),
    line('used', 'Used by', used, paperNow().graph ? 'Nothing the project records' : 'Reading the project')].join('')}</dl>`;
}
async function linksInto(host, it) {
  if (!host || !it) return;
  const extra = it.drawn?.node ? await nodeFacts(paperNow().graph, it.drawn.node) : {};
  if (!host.isConnected) return;
  host.innerHTML = linksHtml(it, extra);
  const deps = host.querySelector('#out-links-deps'); if (deps && shownCtx) deps.onclick = () => showDependencies(it, shownCtx);
}
/**
 * How a package item was made and what it depends on: the detail pane Submission › Files shows (views/item-detail.mjs), for the package item
 * that holds this one's label; nothing for an item the package does not hold.
 */
async function detailInto(host, it, ctx) {
  const s = get(), pkg = s.package;
  if (!host || !it?.label || !pkg?.items) return;
  const { labels: L } = await import('../lib/package-state.mjs');
  const id = [...L(pkg)].find(([, l]) => l === it.label)?.[0];
  if (!id) return;
  const view = await import('./item-detail.mjs'), f = await view.detailFacts(s, id);
  if (!host.isConnected || !f) return;
  host.hidden = false; host.innerHTML = view.factsHtml(id, f); view.wirePane(host, ctx);
}
async function drawItem(el, ctx) {
  const it = itemOf(nav.id), host = el.querySelector('[data-item-draw]');
  if (!it) return;
  wireTableTools(el, ctx);
  wireRowFilter(el, ctx);
  linksInto(el.querySelector('[data-item-links]'), it);
  detailInto(el.querySelector('[data-item-detail]'), it, ctx);
  if (!host) return;
  if (it.drawn) { await drawInto(host, it.drawn, ctx, { caption: legendHtml(it) }); return; }
  // a file only: its newest printed image as it is (the folder's own pixels), else nothing to draw
  const image = it.printed.find(r => ['png', 'jpg', 'jpeg', 'svg', 'gif', 'webp'].some(x => r.paths?.[x]));
  const html = image ? await imageOf(activeFolder(), image) : '';
  if (host.isConnected) host.innerHTML = html ? `<figure class="tf-print">${html}<figcaption class="meta">${esc(baseName(image.path))}</figcaption></figure>` : '<p class="out-none meta">No image to show</p>';
}

// ---- details --------------------------------------------------------------------------------
// Details says the output in view in words (lib/output-describe.mjs): what it is and where the paper uses it, what it is drawn from and how
// many rows it reads now, what it shows, grouped and ordered how, its filters, its legend or notes, and when a file of it was last drawn
// and what changed since. Each part is a section of label and value rows, the app's one list of facts (.props). The definition as JSON is
// under them, closed, read only as it was, for the people who edit it and for copying. (It was the whole of Details until 11 Nov 2026.)
const factsHtml = rows => `<dl class="props" data-out-facts>${rows.map(r => `<dt>${esc(r.label)}</dt><dd>${esc(r.value)}</dd>`).join('')}</dl>`;
const drawnFiles = new Map();   // output id -> the newest file of it found in the folder ({ path, mtime }), or null: shown at once on the next draw
let aboutMemo = { spec: null, s: null, version: -1, paper: null, file: undefined, out: null };
/** What the page knows of an output beside its definition: its entry, the paper's item it draws, its places, the build's record of it, its newest file. */
function factsOf(entry) {
  const s = get(), paper = paperNow(), id = entry?.id || '', item = id ? paper.items.find(it => it.outputId === id) || null : null;
  return { entry, builtin: isBuiltin(id), item: item ? { label: item.label, place: item.place } : null, uses: id ? [...new Set([...usesOf(placements(s), [`output:${id}`]), ...(item?.uses || [])])] : [],
    built: id ? paper.map?.[id] || null : null, manuscript: s.externalOutputs?.manuscript?.file || '', after: at => writtenAfter(get(), at),
    file: !id || !activeFolder() ? null : drawnFiles.has(id) ? drawnFiles.get(id) : undefined };
}
/** The newest file of the output: the build's files of it in the folder and its renders in the render cache (lib/render-cache.mjs), read after the section is drawn. */
async function drawnInto(el, spec, entry) {
  const folder = activeFolder(), id = entry.id;
  if (!folder) return;
  const cache = await renderCache(folder, () => get().researchLedger?.projectId).catch(() => null), built = [...new Set(Object.values(paperNow().map?.[id]?.files || {}).map(f => f?.path).filter(Boolean))];
  const renders = cache ? exportsOf(spec).map(x => `${renderName(outputStem(spec))}.${x}`) : [];
  const stats = await Promise.all([...built.map(path => Promise.resolve(folder.stat(path)).then(st => ({ path, st }), () => null)),
    ...renders.map(name => Promise.resolve(cache.stat(name)).then(st => ({ path: `${cache.where}/${name}`, st }), () => null))]);
  const file = stats.filter(x => x?.st?.exists && x.st.mtime).sort((a, b) => b.st.mtime - a.st.mtime).map(x => ({ path: x.path, mtime: x.st.mtime }))[0] || null;
  const had = drawnFiles.get(id), same = drawnFiles.has(id) && had?.path === file?.path && had?.mtime === file?.mtime;
  drawnFiles.set(id, file);
  const list = el.querySelector('[data-out-facts]');
  if (!same && el.isConnected && list) list.outerHTML = factsHtml(drawnRows(get(), spec, factsOf(entry)));
}
/** A press on a row of the list picks it: marked where it stands, shown in Details, nothing redrawn, so the list keeps its place. True when
 *  picked; false when the row was picked already (the press opens its page) or the press is not on a row of the list. */
function pickRow(kind, id, b, ctx) {
  if (nav.page !== 'list' || !b?.closest?.('.ui-list[data-tf-list] .ui-row') || (picked?.kind === kind && picked.id === id)) { picked = null; return false; }
  picked = { kind, id };
  const page = b.closest('.out-page') || document;
  page.querySelectorAll('.ui-row[data-picked]').forEach(r => r.removeAttribute('data-picked'));
  b.closest('.ui-row').setAttribute('data-picked', 'true');
  ctx.openDetails?.(); ctx.refreshDetails?.();
  return true;
}
/** Details for the picked row: its name, a look at it (a table's first rows, a figure's printed image), what it is made from, and Open. */
function pickedSections(ctx) {
  const it = picked.kind === 'item' ? itemOf(picked.id) : null, entry = picked.kind === 'output' ? entryOf(picked.id) : null;
  if (!it && !entry) return [];
  const spec = entry ? currentSpec(entry) : it.drawn?.spec || null, name = entry ? spec.title : it.name;
  const facts = entry ? [{ label: 'Type', value: kindLabel(spec) }, { label: 'Made from', value: sourceLabel(spec, get()) }]
    : [{ label: 'Type', value: typeWord(it.type) }, it.label ? { label: 'Placed', value: placeText(it) } : null, { label: 'Made from', value: madeFrom(it) || 'Not known' },
      itemState(it) ? { label: 'State', value: itemState(it) } : null, it.printed.length ? { label: 'Printed', value: printedText(it) } : null].filter(Boolean);
  const open = uiBar({ kind: 'foot', label: 'Picked', id: 'out-pick-bar', actions: [{ id: 'out-pick-open', label: 'Open', role: 'primary' }] });
  return [{ title: name, html: `<div class="out-peek" data-out-peek></div>${factsHtml(facts)}${open}`,
    wire: host => {
      host.querySelector('#out-pick-open')?.addEventListener('click', () => { const was = picked; picked = null; if (was.kind === 'item') openItem(was.id); else openOutput(was.id); redraw(ctx); });
      peekInto(host.querySelector('[data-out-peek]'), spec, it);
    } }];
}
const PEEK_ROWS = 6;
async function peekInto(host, spec, it) {
  if (!host) return;
  if (spec?.kind === 'table' && spec.query?.from !== 'figure-recipe') {
    let m = null; try { m = renderOutput(get(), spec); } catch { m = null; }
    const rows = (m?.groups || []).flatMap(g => g.cells || g.rows || []).slice(0, PEEK_ROWS), cols = (m?.columns || []).slice(0, 4);
    if (!rows.length) return;
    const cellText = v => esc(String(v ?? '').replace(/<[^>]*>/g, ''));
    host.innerHTML = `<table class="out-peek-table"><thead><tr>${cols.map(c => `<th>${esc(c.label)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${cols.map((c, j) => `<td><span class="out-peek-cell" title="${cellText(r[j])}">${cellText(r[j])}</span></td>`).join('')}</tr>`).join('')}</tbody></table>`;
    cueRegions(host.parentElement);   // a preview wider than the pane fades at its right edge
    return;
  }
  const image = it?.printed.find(r => ['png', 'jpg', 'jpeg', 'svg', 'gif', 'webp'].some(x => r.paths?.[x]));
  const html = image ? await imageOf(activeFolder(), image) : '';
  if (html && host.isConnected) host.innerHTML = `<figure class="tf-print">${html}</figure>`;
}
export function inspect(ctx) {
  if (nav.page === 'list' && picked) return pickedSections(ctx);
  // the flow diagram's box picked on its App drawing: its records (views/prisma-records-panel.mjs)
  if (nav.page === 'item' && itemOf(nav.id)?.drawn?.draw === 'prisma' && flowLookOf() === 'app') { const r = ctx && recordsSection(ctx); return r ? [r] : []; }
  const entry = (nav.page === 'output' || nav.page === 'edit') && nav.id ? entryOf(nav.id) : null;
  const spec = nav.page === 'edit' ? nav.draft : nav.page === 'output' && entry ? currentSpec(entry) : nav.page === 'record' ? workOf(nav.id)?.record.block.spec : null;
  if (!spec) return [];
  const s = get(), version = getVersion(), paper = paperNow(), facts = factsOf(entry);
  // one reading of the project per definition and state of the project: Details is drawn again on every change of the page
  if (aboutMemo.spec !== spec || aboutMemo.s !== s || aboutMemo.version !== version || aboutMemo.paper !== paper || aboutMemo.file !== facts.file) {
    // the page has run the query to draw the output: its count and columns are not asked for again
    const m = modelOf(spec).m, result = m?.result ? { total: m.result.total, columns: (m.result.columns || []).map(c => c.label) } : null;
    let out; try { out = describeOutput(s, spec, { ...facts, result }); } catch { out = []; }
    aboutMemo = { spec, s, version, paper, file: facts.file, out };
  }
  // a table or figure on its page or in its editor says how it is made under its title (traceHtml), so Details does not say it again
  const onPage = nav.page === 'output' || nav.page === 'edit';
  const sections = aboutMemo.out.filter(x => (x.id !== 'drawn' || entry) && !(onPage && MADE.has(x.id))).map(x => ({ title: x.title, html: x.rows ? factsHtml(x.rows) : `<p class="tf-legend">${esc(x.text)}</p>`,
    ...(x.id === 'drawn' && !isBuiltin(entry.id) ? { wire: el => { drawnInto(el, spec, entry); } } : {}) }));
  const json = `<textarea class="out-json" readonly rows="14" spellcheck="false" aria-label="Definition as JSON">${esc(JSON.stringify(spec, null, 2))}</textarea>`;
  return [...sections, { title: '', html: disclosure({ id: 'out-json', title: 'Definition as JSON', body: json }) }];
}

// ---- list -------------------------------------------------------------------------
// One list page under the title bar (the page title, its counts, New and Find), grouped by where each item belongs in the paper: the main
// text's figures and tables in their numbered order, the supplement, what is not placed yet, then Saved (the project's own outputs) and
// Built in (what the app draws that the folder has no file of). Each row is one item: its name (the caption's words, never a file name),
// its type and where it comes from on the line under it ("From Appraisal · JBI case series", "Made by figure2.py"), when its printed
// versions last changed and how many there are. The folder's other files follow, quiet, in closed groups by what they are. A row's
// title opens it; its More opens the page that owns it, its printed versions and Dependencies.
const sectionHead = (id, title, text = '', ch = text.length > 4 ? 16 : 4) => uiBar({ kind: 'head', label: title, id, cls: 'out-sec-head', lead: { title, level: 'h2' }, ...(text ? { status: { id: `${id}-count`, text, ch } } : {}) });
const detailOf = (...parts) => parts.filter(x => x != null && x !== '').map(esc);
// One compact row per item (owner, 2026-10-23, on Figures: "weird"; after the Submission Files table): a 56 by 40 preview, the name on one line
// (its "Figure 3:" left out while the line under it says where the paper uses it; the whole name in the tooltip), one line of at most three
// parts (the kind, where it is used, when), and at the end the state and More. Where it came from and its versions are its detail page's.
const openTitle = (spec, attrs, kind, shown = spec.title) => `<button type="button" class="out-title" ${attrs} title="${esc(`${spec.title}${kind ? `, ${kind}` : ''}`)}"${kind ? ` aria-label="${esc(`${spec.title}, ${kind}`)}"` : ''}><span class="out-title-text">${esc(shown)}</span></button>`;
const KIND_COLS = ['status'];
/** The state column of a list: drawn when a row of it has a state, left out when none has (a column of empty cells is a column the list's contract refuses: W6 review, the Built in list). */
const stateCols = states => (states.some(Boolean) ? KIND_COLS : []);
const stateCells = (cols, word) => (cols.includes('status') ? [kindCell(word)] : []);
const STATE_SHORT = { 'Data changed since made': 'Changed since made' };
const kindCell = word => { const c = cell('status', STATE_SHORT[word] || word || '', 16); return { ...c, html: c.html.replace('class="out-cell"', 'class="out-cell out-state"') }; };
/** "Figure 3 in Spine figures", "Results ¶4 in the manuscript": where the paper uses it, label first; a second use is "+1". */
const shortUse = uses => { const u = (uses || []).map(x => x.replace(/^In (.+?) as (.+)$/, '$2 in $1').replace(/^In the manuscript, (.+)$/, '$1 in the manuscript')); return u.length ? `${u[0]}${u.length > 1 ? `, +${u.length - 1}` : ''}` : ''; };
/** The name without its number ("Figure 3: …" is "…") while the row's line names the number where the paper uses it. */
const bareName = (name, uses) => (uses?.length ? String(name).replace(/^(?:Supplementary\s+)?(?:Figure|Fig\.|Table)\s+S?\d+[a-z]?[.:]\s+/i, '') : name);
const COLS = ['when', 'source'];
const cell = (col, text, ch, tip = text) => ({ col, kind: 'text', ch, html: `<span class="out-cell" title="${esc(tip)}">${esc(text)}</span>` });
const sourceCell = (label, tip) => cell('source', label, 20, tip);
/** What a row of the paper's or the saved tables is made from, in a word or two (the mock's "Made from"): its query's source, the page that draws it, or a file. */
const madeCell = (label, tip = label) => cell('source', label || 'File only', 20, tip || label || 'File only');
const madeFrom = it => (it.drawn?.spec ? sourceLabel(it.drawn.spec, get()) : it.drawn ? it.drawn.viewLabel || '' : it.printed.length ? 'File only' : '');
const whenCell = at => cell('when', at, 12);
// The Tables list's Rows (plan v1 step 6, the mock): how many rows a table the app draws has now. Counted after the list is painted, in idle
// time, one table at a time, and kept until the project changes (getVersion): rendering every table took 115 ms on the glioma project, too
// long for each paint. The cell's width is reserved, so the counts fill in without moving anything.
const rowSpecs = new Map();   // key -> spec, for the rows cells of the list last drawn
let rowCounts = { version: -1, s: null, map: new Map() };
const rowsCell = (key, spec) => {
  if (!spec || spec.kind !== 'table' || spec.query?.from === 'figure-recipe') return cell('rows', '', 8);
  rowSpecs.set(key, spec);
  const known = rowCounts.version === getVersion() && rowCounts.s === get() ? rowCounts.map.get(key) : undefined;
  return { col: 'rows', kind: 'text', ch: 8, html: `<span class="out-cell out-rows" data-out-rows="${esc(key)}">${known == null ? '' : esc(plural(known, 'row'))}</span>` };
};
function fillRowCounts(el) {
  const s = get(), version = getVersion();
  if (rowCounts.version !== version || rowCounts.s !== s) rowCounts = { version, s, map: new Map() };
  const todo = [...el.querySelectorAll('[data-out-rows]')].filter(x => !x.textContent);
  const idle = globalThis.requestIdleCallback || (fn => setTimeout(fn, 1));
  const step = () => {
    const x = todo.shift();
    if (!x || rowCounts.s !== get()) return;
    const key = x.dataset.outRows;
    if (!rowCounts.map.has(key)) {
      let n = null;
      try { const m = renderOutput(get(), rowSpecs.get(key)); n = (m.groups || []).reduce((k, g) => k + g.rows.length, 0); } catch { n = null; }
      rowCounts.map.set(key, n);
    }
    const n = rowCounts.map.get(key);
    if (x.isConnected && n != null) { x.textContent = plural(n, 'row'); x.title = plural(n, 'row'); }
    if (todo.length) idle(step);
  };
  if (todo.length) idle(step);
}
const section = (id, title, count, body, attrs = '') => `<section class="out-section" id="${id}"${attrs}>${sectionHead(`${id}-head`, title, count == null ? '' : String(count))}${body}</section>`;
const baseName = p => String(p || '').slice(String(p || '').lastIndexOf('/') + 1);
/** Where an item comes from, in a few words: the page that draws it and from what, else the script that made its file. */
const originOf = it => (it.drawn ? it.drawn.origin : it.madeFrom[0] || (it.printed.length ? 'File only' : ''));
const printedText = it => (it.printed.length ? plural(it.printed.length, 'printed version') : '');

// ---- rows ------------------------------------------------------------------------------------------------------------------------------
// One line a row since plan v1 step 6 (the type pictograms of 24 Oct 2026 are gone: kind and when are the name's tooltip).
/** A press anywhere on a row of tables and figures but its controls is a press on its title (the owner, 28 Nov 2026: the row's fill promised
 *  a target its title alone answered); the row shows the title's focus and its press as fill. */
function wireThumbs(el) {
  const page = el.closest?.('.out-page') || el;
  for (const list of page.querySelectorAll('.ui-list[data-tf-list]')) list.onclick = e => {
    const row = e.target.closest?.('.ui-row');
    if (!row || !list.contains(row) || e.target.closest('button, a, input, select, textarea, label, .ui-row-end')) return;
    row.querySelector('.out-title')?.click();
  };
}

/** A saved output: its kind, where it came from (Make, a chat, an MCP client) and what it reads, where the paper uses it, when it last changed. */
function row(o, at, cols = KIND_COLS, place = null) {
  const spec = currentSpec(o), v = o.versions.at(-1), origin = outputOrigin(o);
  return uiRow({ table: true, attrs: { 'data-output': o.id, ...pickedAttr('output', o.id) },
    // plan v1 step 6: one line, the name then what it is made from and its state as columns (the mock's table); kind, place and when are the tooltip's
    main: { html: openTitle(spec, `data-act="open" data-id="${esc(o.id)}"`, [kindLabel(spec), place && !String(spec.title || '').startsWith(place.label) ? placeWords(place) : '', shortUse(usesOf(at, [`output:${o.id}`])), ago(v.at)].filter(Boolean).join(', ')) },
    cells: [madeCell(sourceLabel(spec, get()), sourceLine(spec, get())), ...(cols.includes('rows') ? [rowsCell(`output:${o.id}`, spec)] : []), ...stateCells(cols, origin === 'chat' ? 'From a chat' : '')],
    end: uiRowEnd({ more: { label: `More for ${spec.title}`, attrs: { 'data-act': 'more', 'data-id': o.id } } }) });
}
/**
 * An item's line under its name: its type, where it comes from, and its printed versions and when they last changed; a file only says its
 * preview is the printed version (the app does not draw it), and names the script that made it when one did; so does a comparison not run yet.
 */
function itemLine(it) {
  const changed = it.mtime ? ago(it.mtime) : it.drawn?.at ? ago(it.drawn.at) : '';
  // "Table 1, main text" under a row titled "Table 1. …" in the Tables group says nothing new: the title and the group say it
  const placed = it.label && !String(it.name || '').startsWith(it.label) ? placeText(it) : '';
  return [typeWord(it.type), placed, shortUse(it.uses), changed];
}
/** The row's state, its end column: Current or Changed since made for what the app draws, or Not run; a printed file's source says File only. */
const itemState = it => (it.drawn ? (it.drawn.notRun ? 'Not run' : it.drawn.state || it.built || '') : '');   // a file only says so once, as its source
/** A row's one labelled action: a comparison the app could not run yet (fewer than two studies it can count) opens in Analysis. */
const rowAct = it => (it.drawn?.notRun ? { id: `out-source-${slug(it.id)}`, label: `Open in ${it.drawn.viewLabel}`, attrs: { 'data-act': 'item-source', 'data-id': it.id } } : null);
const slug = id => String(id).replace(/[^\w-]+/g, '-');
/** One table or figure of the paper: its name opens it (the included studies' chart opens its own page), its More the rest. */
function itemRow(it, cols = KIND_COLS) {
  const d = it.drawn, study = d?.draw === 'study', link = d?.link;
  const act = study ? `data-act="study" data-id="field"` : link ? `data-act="go" data-view="${esc(d.view)}" data-section="${esc(d.section || '')}"` : `data-act="item" data-id="${esc(it.id)}"`;
  // a built-in output keeps its id, so "Ask about this" (lib/chat-attach-ui.mjs) attaches it as before
  return uiRow({ table: true, cls: 'out-item-row', attrs: { 'data-item': it.id, ...pickedAttr('item', it.id), ...(study ? { 'data-study-figure': 'field' } : {}), ...(d?.spec && isBuiltin(d.spec.id) ? { 'data-output': d.spec.id } : {}) },
    main: { html: openTitle({ title: it.name }, act, itemLine(it).filter(Boolean).join(', ')) },
    cells: [madeCell(madeFrom(it), originOf(it)), ...(cols.includes('rows') ? [rowsCell(`item:${it.id}`, d?.spec)] : []), ...stateCells(cols, itemState(it))],
    end: uiRowEnd({ primary: rowAct(it), more: { label: `More for ${it.name}`, attrs: { 'data-act': 'item-more', 'data-id': it.id } } }) });
}
/** A file of the folder that is no table or figure the page knows: its name in words, the file's own name and folder under it. */
function fileRow(r, kind) {
  const canPackage = kind === 'figures' || kind === 'tables';
  // a workbook Lykos exported opens its live table; its file is in More (Open in Excel, Show in Finder)
  const live = exportOf.get(r.path), act = live && entryOf(live) ? `data-act="open" data-id="${esc(live)}"` : `data-act="file" data-path="${esc(r.path)}"`;
  return uiRow({ table: true, attrs: { 'data-file-result': r.path },
    main: { html: openTitle({ title: r.words }, act, [kind === 'tables' ? 'Table' : kind === 'figures' ? 'Figure' : 'Document', baseName(r.path), r.place, r.formats.map(f => f.toUpperCase()).join(', '), r.mtime ? ago(r.mtime) : ''].filter(Boolean).join(', ')) },
    cells: [kindCell(live && entryOf(live) ? 'Live table' : 'File only')],
    end: canPackage ? uiRowEnd({ more: { label: `More for ${r.words}`, attrs: { 'data-file-more': r.path, 'data-kind': kind === 'tables' ? 'table' : 'figure', 'data-paths': JSON.stringify(r.paths) } } }) : uiRowEnd({ reserve: true }) });
}
const filterBar = () => uiBar({ kind: 'tools', id: 'out-tools', label: 'Filter', cls: 'out-tools',
  view: { id: 'out-kind', label: 'Kind', attr: 'data-out-kind', value: kindShow, items: KINDS },
  filters: [{ type: 'search', id: 'out-q', label: 'Filter tables and figures', placeholder: 'Filter', value: query }] });
/** The filter row stands whenever the list is longer than a screen, and while it narrows the list or Find has it open. */
const rowsAll = () => { const s = get(); return paperNow().items.length + unplacedOutputs(s, paperNow()).length + chatsNow().length; };
const filterShown = () => findOpen || !!query || kindShow !== 'all' || rowsAll() > ROWS_PER_SCREEN;
const kindOfEntry = x => (x === 'chart' || x === 'figure' ? 'figure' : 'table');
/** An answer of the chat kept as a row: its kind, the conversation it came from, how many answers it holds, when. */
const chatRow = (w, cols = KIND_COLS) => uiRow({ table: true, attrs: { 'data-record': w.id },
  // one line, as the other lists (plan v1 step 6): kind, how many answers and when are the name's tooltip
  main: { html: openTitle(w, `data-act="record" data-id="${esc(w.id)}"`, [w.kind, w.count > 1 ? `${w.count} answers` : '', w.at ? ago(w.at) : ''].filter(Boolean).join(', ')) }, cells: stateCells(cols, 'From a chat'),
  end: uiRowEnd({ more: { label: `More for ${w.title}`, attrs: { 'data-act': 'record-more', 'data-id': w.id } } }) });

const outputPage = (key, rows) => pagedItems(rows, `outputs-${key}`, SUMMARY_PAGE_SIZE).items;
// More's groups: closed until the person opens one (kept for the session) or a filter narrows the list; a closed group's rows are not drawn
const moreOpen = new Set();
let moreAllOpen = false;   // the Node tests draw every group open (app/test/outputs-view.test.mjs)
export const __openMoreForTest = on => { moreAllOpen = !!on; };
const FILE_WORDS = { figures: 'Figure files', tables: 'Table files' };
const moreGroup = (id, title, count, list) => {
  const open = moreAllOpen || moreOpen.has(id) || !!query;
  return disclosure({ id, title, count, open, className: 'out-files', attrs: { 'data-more': id }, body: open ? list() : '' });
};
const PAPER = ['tables', 'figures', 'supplement'];   // the manuscript's places, in the order the paper cites them
function listHtml() {
  const s = get(), m = matcher(query), keep = (...texts) => !m || m(...texts);
  const paper = paperNow(), at = placements(s);
  const kindOk = k => kindShow === 'all' || kindShow === k;
  const items = paper.items.filter(it => kindOk(it.kind) && keep(it.name, typeWord(it.type), originOf(it), ...it.printed.map(r => baseName(r.path))));
  // A saved output that states its place (the build's map, or the label its title begins with: "eTable 9. …") is listed in that place, where the
  // manuscript's own captions did not name it; one whose label an item of the paper already holds stays under Saved
  // (lib/manuscript-places.mjs: the one list Submission › Files counts too)
  const places = manuscriptPlaces(s, paper), stated = places.stated;
  const unplaced = unplacedOutputs(s, paper);
  // Saved: what the project keeps that the paper does not place yet, newest first: its outputs (made here, by Make, a chat or MCP), its kept
  // results (a dataset analysis, the patient data's Kaplan–Meier) and the chat's answers, each with its origin. Nothing kept: no section.
  // each entry says its state first; the list then draws the state column only when some row has one, and every row with it or without it together
  // the review's flow diagram, once its counts hold any number, is listed with the saved work (plan v1: Figure 1, PRISMA flow, in the main list),
  // not under More, Built in; a paper that places it lists it at its place, and an empty one stays offered under Built in
  let flowCounted = null;
  const flowShown = it => it.drawn?.draw === 'prisma' && sectionOf(it) === 'app' && (flowCounted ??= reviewCountRows(s, MAIN).some(r => Number(r[1]) > 0));
  const saved = [...unplaced.filter(o => !stated.has(o.id) && kindOk(kindOfEntry(currentSpec(o).kind)) && keep(currentSpec(o).title, outputOrigin(o))).map(o => ({ at: o.versions.at(-1)?.at, table: currentSpec(o).kind === 'table', state: outputOrigin(o) === 'chat' ? 'From a chat' : '', html: cols => row(o, at, cols) })),
    ...(s.figureRecipes || []).filter(r => (r.code || r.composition) && kindOk(r.file) && keep(r.title, r.label)).map(r => ({ at: r.at, state: '', html: cols => uiRow({ table: true,
      main: { html: openTitle(r, `data-act="open-recipe" data-id="${esc(r.id)}"`, [r.label, ago(r.at)].filter(Boolean).join(', ')) },
      cells: [madeCell('Make a figure'), ...(cols.includes('rows') ? [cell('rows', '', 8)] : []), ...stateCells(cols, '')], end: uiRowEnd({ more: { label: 'More for ' + r.title, attrs: { 'data-act': 'recipe-menu', 'data-id': r.id } } }) }) })),
    ...items.filter(it => sectionOf(it) === 'saved' || flowShown(it)).map(it => ({ at: flowShown(it) ? '\uffff' : it.drawn.at,   // the flow leads, as the mock's Figure 1
      table: it.drawn?.spec?.kind === 'table', state: itemState(it), html: cols => itemRow(it, cols) }))]
    .sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
  // the chat's answers kept as results: a group of their own under More, newest first (they are asked, not made: a table of the paper is not)
  const chats = chatsNow().filter(w => kindOk(/table/i.test(w.kind) ? 'table' : 'figure') && keep(w.title, w.source, w.kind, 'chat'))
    .sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
  const chatGroup = chats.length ? moreGroup('out-chats', 'From chats', chats.length, () => uiList({ id: 'out-chats-list', label: 'From chats', cols: [], windowed: true,
    attrs: { 'data-list': 'chats', 'data-list-total': chats.length, 'data-tf-list': '' }, rows: outputPage('chats', chats).map(w => chatRow(w, [])) })) : '';
  const rowsCols = list => (list.some(r => r.table) ? ['rows'] : []);   // Rows only where a row of the list is a table the app draws
  const savedCols = ['source', ...rowsCols(saved), ...stateCols(saved.map(r => r.state))];
  // A built-in drawn from the included studies is left out until there is one: an empty preview is not a result (the item still opens by its id).
  let included = null;
  const hasData = it => it.printed?.length || (!it.drawn?.notRun && (it.drawn?.spec?.query?.from !== 'studies'
    || (included ??= includedStudies(s).length) > 0));
  const entriesOf = id => {
    const here = PAPER.includes(id) ? places[id].filter(x => x.item && items.includes(x.item)).map(x => x.item) : items.filter(it => sectionOf(it) === id && (id !== 'app' || (hasData(it) && !flowShown(it))));
    // the saved outputs that state this place join the items in the paper's order: by number in the main text, by label in the supplement
    const own = PAPER.includes(id) ? places[id].filter(x => x.output).map(x => ({ o: x.output, p: x.place })).filter(({ o, p }) => kindOk(p.kind) && keep(currentSpec(o).title, p.label, outputOrigin(o))) : [];
    const entries = [...here.map(it => ({ n: it.n || 0, lab: it.label || '', table: it.drawn?.spec?.kind === 'table', state: itemState(it), html: cols => itemRow(it, cols) })),
      ...own.map(({ o, p }) => ({ n: p.n, lab: p.label, table: currentSpec(o).kind === 'table', state: '', html: cols => row(o, at, cols, p) }))];
    if (own.length) entries.sort((a, b) => (id === 'supplement' ? 0 : a.n - b.n) || a.lab.localeCompare(b.lab, undefined, { numeric: true }));
    return entries;
  };
  // the paper's places share one set of columns, so a figure's row lines up under a table's (the owner, 6 Dec 2026: "weird", each place
  // had drawn its own columns and the rows stood ragged)
  const paperRows = PAPER.flatMap(id => entriesOf(id));
  const colsOf = rows => ['source', ...rowsCols(rows), ...stateCols(rows.map(r => r.state))];
  const listOf = ([id, title]) => {
    const rows = entriesOf(id);
    // Built in is a list of its own id (out-built), as it was; the paper's sections are named by their place
    const listId = id === 'app' ? 'out-built' : `out-${id}-list`;
    // Built in has no state to show on most pages: its list draws no empty column (the row-shape contract)
    const cols = PAPER.includes(id) ? colsOf(paperRows) : id === 'app' ? ['source', ...stateCols(rows.map(r => r.state))] : colsOf(rows);
    if (!rows.length) return '';
    const list = () => uiList({ id: listId, label: title, cols, windowed: true, attrs: { 'data-list': id, 'data-list-total': rows.length, 'data-tf-list': '', 'data-tf-cols': cols.join(' ') }, rows: outputPage(id, rows).map(r => r.html(cols)) });
    // Built in is offered, not made: a closed group under More, its rows drawn when it is opened (or a filter is typed)
    if (id === 'app') return moreGroup('out-built-in', title, rows.length, list);
    // the paper's places are one list under "In the manuscript" (plan v1 step 6): each place a run of rows, no head of its own
    if (PAPER.includes(id)) return { n: rows.length, html: `<div class="out-place" id="out-${id}">${list()}</div>` };
    return section(`out-${id}`, title, rows.length, list());
  };
  const runs = PAPER.map(id => listOf(SECTIONS.find(([k]) => k === id))).filter(Boolean);
  const inPaper = runs.length ? section('out-paper', 'In the manuscript', runs.reduce((n, r) => n + r.n, 0), runs.map(r => r.html).join('')) : '';
  // beside the manuscript's list, Saved is the rest of the work (the mock's "Other saved")
  const own = saved.length ? section('out-saved', inPaper ? 'Other saved' : 'Saved', saved.length, uiList({ id: 'out-mine', label: 'Saved tables and figures', cols: savedCols, windowed: true, attrs: { 'data-list': 'mine', 'data-list-total': saved.length, 'data-tf-list': '', 'data-tf-cols': savedCols.join(' ') }, rows: outputPage('mine', saved).map(r => r.html(savedCols)) })) : '';
  const placed = inPaper + SECTIONS.filter(([id]) => id !== 'app' && id !== 'saved' && !PAPER.includes(id)).map(listOf).join('');
  const reading = paper.loading ? `<p class="out-none meta" data-out-reading role="status"><span class="ui-progress-ring" aria-hidden="true"></span>Reading the project folder</p>` : '';
  // The folder's other files: each group a closed disclosure, a figure or a table able to join the package from its More
  const groups = FILE_GROUPS.filter(([k]) => kindShow === 'all' || k === `${kindShow}s`).map(([k, title]) => [k, title, paper.files[k].filter(r => keep(r.words, baseName(r.path), r.place))]).filter(([, , list]) => list.length);
  const total = groups.reduce((n, [, , list]) => n + list.length, 0);
  const files = groups.map(([k, title, list]) => moreGroup(`out-files-${k}`, FILE_WORDS[k] || title, list.length,
    () => uiList({ id: `out-files-${k}-list`, label: FILE_WORDS[k] || title, cols: KIND_COLS, windowed: true, attrs: { 'data-list': `files-${k}`, 'data-list-total': list.length, 'data-tf-list': '' }, rows: outputPage(`files-${k}`, list).map(r => fileRow(r, k)) }))).join('');
  const builtIn = listOf(SECTIONS.find(([id]) => id === 'app'));
  const more = builtIn || chatGroup || files ? section('out-more', 'More', null, `${builtIn}${chatGroup}${files}`) : '';
  const listed = placed.length > 0 || items.some(it => sectionOf(it) !== 'app' || hasData(it));
  const none = !listed && !saved.length && !chats.length && !total && !paper.loading ? `<p class="out-none meta">${query ? 'No matches' : 'None yet'}</p>` : '';
  // what arrives or goes while the page is open (the reading line, the checks) is drawn after the lists, so it moves nothing above it
  // (17 Nov 2026: the checks filling in pushed Sham's figures 124 px down; the reading line going took them 29 px up)
  // his own work first (the owner, 5 Dec 2026: "the ones that we work currently are at the very bottom"), then the paper's tables and figures
  // in their places, then More: what the app offers and the folder's other files, closed
  // plan v1 step 6 (the mock, accepted 6 Dec 2026): what the manuscript uses on top, in its order, then the other saved work, then More
  return `${placed}${own}<section class="out-section" data-pending hidden></section>${more}${none}${reading}${displayChecksHtml(s)}`;
}

/**
 * Has the checks made a task at a time once the page is drawn. The result kept from an earlier open is drawn at once; only the items whose
 * inputs changed are checked again, in the background: the section's status says which one, and the section alone is drawn again when the
 * run ends (nothing else on the page is made again). A run whose project moved on while it worked is not kept: the new state is checked.
 */
let checkingText = '';
const CHECK_CH = 24;
function checksLater(ctx) {
  const s = get();
  if (peekDisplayChecks(s) !== undefined) return;
  const status = text => { checkingText = text.length > CHECK_CH ? `${text.slice(0, CHECK_CH - 1)}…` : text; const el = document.getElementById('out-checks-head-count'); if (el) el.textContent = checkingText; };
  const here = () => nav.page === 'list' && show === 'results' && shownCtx === ctx;
  appDisplayChecksLater(s, undefined, (done, total, text) => status(text), { stored: () => { if (here()) drawChecks(); } }).then(() => {
    checkingText = '';
    if (!here()) return;
    if (peekDisplayChecks(get()) === undefined) return checksLater(ctx);
    drawChecks();
  });
}
/** The checks section drawn again in its place, the groups a person opened left open. */
function drawChecks() {
  const host = document.querySelector('[data-out-body] [data-out-checks]');
  if (!host) return;
  const open = [...host.querySelectorAll('details[open]')].map(d => d.id).filter(Boolean), s = get();
  host.innerHTML = checksInner(s);
  if (peekDisplayChecks(s) === undefined) host.setAttribute('aria-busy', 'true'); else host.removeAttribute('aria-busy');
  for (const id of open) host.querySelector(`#${CSS.escape(id)}`)?.setAttribute('open', '');
}
/** The display-item checks (lib/display-checks-app.mjs): what fails, what to review and what is proposed, one closed group per area; none open, no section. */
const displayChecksHtml = s => `<div data-out-checks${peekDisplayChecks(s) === undefined ? ' aria-busy="true"' : ''}>${checksInner(s)}</div>`;
function checksInner(s) {
  // each check renders its output from the record: the result kept from an earlier open is shown while the items are checked again; with
  // none kept yet, the section's head says it is checking
  const r = peekDisplayChecks(s), checking = r === undefined, last = checking ? shownDisplayChecks(s)?.result : r;
  const open = openChecks(last);
  const status = checking ? checkingText || 'Checking' : String(open.length);
  if (!open.length) return checking && !last ? `<section class="out-section" id="out-checks">${sectionHead('out-checks-head', 'Checks', status, CHECK_CH)}</section>` : '';
  const areas = Object.keys(AREA_LABEL).map(a => [a, open.filter(c => c.area === a)]).filter(([, list]) => list.length);
  return `<section class="out-section" id="out-checks">${sectionHead('out-checks-head', 'Checks', status, CHECK_CH)}${areas.map(([a, list]) => checkGroup(a, list)).join('')}</section>`;
}
// One area's checks, said once where the rows would repeat it: a group of one kind names the kind in its head and draws no kind column; a
// way to fix that every row of the group shares is not drawn under each (the placement proposals: the authors decide)
const CHECK_STATE = { fail: 'Fails', warn: 'Check', proposal: 'Proposal' }, GROUP_STATE = { fail: 'Failing', warn: 'To check', proposal: 'Proposals' };
function checkGroup(a, list) {
  const kinds = new Set(list.map(c => c.state)), mixed = kinds.size > 1, shared = list.length > 1 && list.every(c => c.fix === list[0].fix);
  return disclosure({ id: `out-checks-${a}`, title: AREA_LABEL[a], count: list.length, meta: mixed ? '' : GROUP_STATE[list[0].state], className: 'out-checks',
    body: uiList({ id: `out-checks-${a}-list`, label: AREA_LABEL[a], cols: mixed ? ['status'] : [],
      rows: list.map(c => uiRow({ main: { html: esc(c.message), detail: shared ? [] : detailOf(c.fix), wrap: true }, cells: mixed ? [kindCell(CHECK_STATE[c.state])] : [] })) }) });
}
/** A file row of the folder opens in Files; its More adds a figure or a table to the package. */
function wireFiles(el, ctx) {
  el.querySelectorAll('[data-file-more]').forEach(more => more.onclick = () => {
    // a figure goes in by its PNG or JPEG, a table by its workbook
    const paths = JSON.parse(more.dataset.paths || '{}'), path = paths.png || paths.jpg || paths.jpeg || paths.xlsx || more.dataset.fileMore;
    const downloads = fileDownloadItems(paths, message => ctx.say?.(message));
    const can = activeFolder()?.can || {}, own = more.dataset.fileMore;
    showMenu(more, [...(exportOf.get(own) ? [{ label: 'Show the file', run: () => doAct('file', { path: own }, ctx) }] : []), ...(can.openExternal ? [{ label: externalLabel(own), run: () => doAct('file-external', { path: own }, ctx) }] : []),
      ...(can.reveal ? [{ label: 'Show in Finder', run: () => doAct('file-reveal', { path: own }, ctx) }] : []),
      ...(downloads.length ? [{ label: 'Download', submenu: downloads }] : []), { label: 'Add to package…', run: () => doAct('pkg-add', { anchor: more, path, kind: more.dataset.kind }, ctx) }], { align: 'end' });
  });
}
// ---- a file of the folder, in place ----------------------------------------------------------------------------------------------------
// Pressing a file row opens it here, with Back to the list (never a jump to Files with no way back): the Files view's own document (a
// workbook as its sheet, a Word file as pages, a PDF). A workbook Lykos exported names its output in its Notes sheet ("Title"); when a saved
// output has that title the page offers the live table, which sorts, hides columns and opens the patients behind a cell.
let fileDoc = null;
const exportOf = new Map();   // path -> output id ('' none), read once a session
/** Opens a folder file in the page. */
export function openFilePage(path) { Object.assign(nav, { page: 'file', id: null, path, fileOut: exportOf.get(path), feedback: '' }); }
const fileTitle = path => baseName(path).replace(/\.[^.]+$/, '');
/** The app a file opens in, in words: Excel for a workbook, Word for a document, else the default app. */
export const externalLabel = path => (/\.(xlsx|xls|csv)$/i.test(path) ? 'Open in Excel' : /\.(docx|doc|rtf)$/i.test(path) ? 'Open in Word' : /\.pdf$/i.test(path) ? 'Open in Preview' : 'Open in default app');
const titleKey = t => String(t || '').replace(/\s+/g, ' ').trim().toLowerCase();
/** The saved output a workbook was exported from: its Notes sheet's Title against the saved outputs' titles; '' for none. */
export async function exportedOutput(path, { folder = activeFolder(), s = get(), read = null } = {}) {
  if (!/\.xlsx$/i.test(path) || !folder) return '';
  const { readXlsx } = read ? { readXlsx: read } : await import('../lib/xlsx-read.mjs');
  const { sheets } = await readXlsx(await folder.read(path));
  const notes = sheets.find(sh => /^notes$/i.test(sh.name));
  const title = notes?.rows?.find(r => /^title$/i.test(String(r?.[0] ?? '').trim()))?.[1];
  if (!title) return '';
  const hit = savedOutputEntries(s).find(o => titleKey(currentSpec(o)?.title) === titleKey(title));
  return hit ? hit.id : '';
}
/** The folder's table workbooks are read once for the output they were exported from; the list is drawn again when one is found. */
let exportsReading = false;
async function exportsLater(ctx) {
  const paper = paperNow();
  if (exportsReading || paper.loading || !activeFolder()) return;
  const todo = (paper.files?.tables || []).map(r => r.path).filter(p => /\.xlsx$/i.test(p) && !exportOf.has(p));
  if (!todo.length) return;
  exportsReading = true;
  let found = false;
  try { for (const p of todo) { const id = await exportedOutput(p).catch(() => ''); exportOf.set(p, id); found ||= !!id; } }
  finally { exportsReading = false; }
  if (found && nav.page === 'list') redraw(ctx);
}
const fileHtml = () => `<div class="out-file" data-out-file></div>`;
function drawFile(el, ctx) {
  const host = el.querySelector('[data-out-file]'), path = nav.path;
  if (!host) return;
  if (nav.fileOut === undefined) {
    // the workbook is read once for its Notes; the title bar then offers the live table
    exportedOutput(path).catch(() => '').then(id => { exportOf.set(path, id); if (nav.page === 'file' && nav.path === path) { nav.fileOut = id; if (id) redraw(ctx); } });
    nav.fileOut = null;
  }
  import('./file-doc.mjs').then(fd => {
    if (!host.isConnected || nav.path !== path) return;
    fileDoc = fd.mountDocument(host, { rel: path, folder: activeFolder(), ctx, say: m => ctx.say?.(m) });
  }, err => { if (host.isConnected) host.innerHTML = `<p class="note">${esc(err.message)}</p>`; });
}
async function openFile(path, ctx) {
  const files = await import('./files.mjs');
  ctx.go?.('files'); files.show(path);
}
async function loadPending(el, ctx) {
  const folder = activeFolder();
  pending = await pendingMcpOutputs(folder).catch(() => []);
  const host = el.querySelector('[data-pending]');
  if (!host || !pending.length) return;
  host.hidden = false;
  host.innerHTML = `${sectionHead('out-pending-head', 'Defined through MCP', String(pending.length))}${uiList({ id: 'out-pending', label: 'Defined through MCP', cols: COLS, attrs: { 'data-tf-list': '' }, rows: pending.map((p, i) => uiRow({ table: true,
    main: { html: `<strong class="out-name" title="${esc(p.spec.title)}">${esc(p.spec.title)}</strong>` }, cells: [whenCell([outputById(get(), p.id) ? 'Update' : 'New', p.at ? ago(p.at) : ''].filter(Boolean).join(', ')), sourceCell(sourceLabel(p.spec, get()), sourceLine(p.spec, get()))],
    end: uiRowEnd({ primary: { id: `out-import-${i}`, label: 'Import', attrs: { 'data-mcp': 'import', 'data-id': p.id } }, more: { label: `More for ${p.spec.title}`, attrs: { 'data-mcp-more': p.id } } }) })) })}`;
  const settle = async (id, accept) => {
    try { await settleMcpOutput(folder, id, { accept }); nav.feedback = accept ? 'Imported' : 'Discarded'; }
    catch (e) { nav.feedback = e.message; }
    redraw(ctx);
  };
  host.querySelectorAll('[data-mcp]').forEach(b => b.onclick = () => settle(b.dataset.id, true));
  host.querySelectorAll('[data-mcp-more]').forEach(b => b.onclick = () => showMenu(b, [{ label: 'Discard', danger: true, run: () => settle(b.dataset.mcpMore, false) }], { align: 'end' }));
}

// ---- one output ---------------------------------------------------------------------
// The title bar asks for the model before the page draws it (Download is disabled without one): one render per spec and project state.
let modelMemo = { spec: null, s: null, out: null };
function modelOf(spec) {
  const editing = nav.page === 'edit' && spec === nav.draft;
  const s = editing ? editorState() : get();
  if (!editing && modelMemo.spec === spec && modelMemo.s === s) return modelMemo.out;
  let out; try { out = { m: renderOutput(s, editing ? editorSpec(spec) : spec) }; } catch (e) { out = { error: e.message }; }
  if (!editing) modelMemo = { spec, s, out };
  return out;
}

function pagerOf(id, { page, total, size, label, set }) {
  const pages = Math.ceil(total / size);
  if (pages > 1) pagers.push({ id, set });
  return pager({ id, page: page + 1, pages, total, label, size });
}
// A long text cell shows three lines (tableColumns); the chevron that leads its row shows the row in full, a query one concept
// to a line, with Copy under the chevron. Which rows are open is kept by group and row, so a redraw or another page keeps it.
const rowKey = (key, at) => `${key}:${at}`;
// the row's first data cell beside the chevron column, marked so its focus fill needs no :has() of the table (research-views.css)
const lead = html => html.replace(/^<td(?: class="([^"]*)")?/, (m, cls) => `<td class="${cls ? `${cls} ` : ''}out-lead"`);
function openCell(rk, label, open) {
  const name = label || 'row';
  return `<td class="out-open"><button type="button" class="icon" data-act="row-open" data-row-key="${esc(rk)}" aria-expanded="${open}" aria-label="${esc(`${open ? 'Show less of' : 'Show all of'} ${name}`)}" title="${open ? 'Show less' : 'Show all'}">${icon(open ? 'chevron-down' : 'chevron-right', { size: 14 })}</button>`
    + `<button type="button" class="icon" data-act="row-copy" aria-label="${esc(`Copy the text of ${name}`)}" title="Copy">${icon('copy', { size: 14 })}</button></td>`;
}
// a patient table's row names its patient (lib/project-query.mjs `patients` keysOf), read by lib/row-sources.mjs patientSection
const patientIdsOfKeys = keys => (keys || []).filter(k => typeof k === 'string' && k.startsWith('patient:')).map(k => k.slice('patient:'.length));
// the columns a query names: those it selects, groups by and aggregates ("sum(Follow-up (months)) as Person-time" reads Follow-up (months))
const columnsNamed = q => [...[q?.select || []].flat(), ...[q?.groupBy || []].flat(), ...[q?.aggregate || []].flat().flatMap(a => {
  const m = typeof a === 'string' ? /^\s*\w+\((.+)\)(?:\s+as\s+.+)?$/i.exec(a) : null; return m ? [m[1].trim()] : typeof a === 'object' && a?.col ? [a.col] : []; })];
const rowKeys = new Map();   // a drawn row's cells (its query names them), for its press: `${table key}|${row}` -> cell keys
// A header sorts its table (the owner, 5 Dec 2026: the tables were not interactive): ascending, descending, then as made; numbers as numbers,
// blanks last (lib/data-table.mjs compareValues). The order is kept by table while the output is open; the rows keep their sources.
const sortValue = v => { const t = String(v ?? '').trim(), n = figureOf(t); return n ?? (/^(?:[\u2014\u2013-]|NA|n\/a)?$/i.test(t) ? null : t); };
function sortedGroup(g, key) {
  const s = nav.sorts?.[key];
  if (!s) return g;
  const at = g.cells.map((_, i) => i).sort((a, b) => compareValues(sortValue(g.cells[a][s.col]), sortValue(g.cells[b][s.col]), s.dir) || a - b);
  const pick = xs => (Array.isArray(xs) && xs.length === g.cells.length ? at.map(i => xs[i]) : xs);
  return { ...g, cells: pick(g.cells), refs: pick(g.refs), rows: pick(g.rows), keys: pick(g.keys) };
}
// a table with section rows (a name over blank cells: "Demographics") reads in its made order, as Table 1's levels do: no header sorts it
const sortable = g => g.cells.length > 1 && !g.cells.some(r => r.length > 1 && r.slice(1).every(v => String(v ?? '').trim() === ''));
function sortHead(c, j, key, sorts = true) {
  if (!sorts) return headCell(c);
  const s = nav.sorts?.[key], on = s?.col === j, dir = on ? (s.dir === 1 ? 'ascending' : 'descending') : 'none';
  return headCell(c).replace(/^<th([^>]*)>([\s\S]*)<\/th>$/, (_, a, label) => `<th${a} aria-sort="${dir}"><button type="button" class="ui-sort" data-out-sort="${j}" data-out-table="${esc(key)}" aria-label="Sort by ${esc(c.label || `column ${j + 1}`)}">${label}${SORT_MARK}</button></th>`);
}
function tableHtml(m, g0, key, n) {
  const canSort = sortable(g0), g = canSort ? sortedGroup(g0, key) : g0;
  const pages = Math.ceil(g.cells.length / TABLE_PAGE), p = Math.min(nav.tablePages[key] || 0, Math.max(0, pages - 1));
  const shown = g.cells.slice(p * TABLE_PAGE, (p + 1) * TABLE_PAGE), offset = p * TABLE_PAGE;
  const cols = tableColumns(m), opens = cols.some(c => c.long), notes = footnoteMap(m.spec?.notes);
  // a text cell shows two lines, so the rows keep one height; the row pressed shows its cells whole, up to a cap (Başar, 5 Dec
  // 2026: "when clicked to a cell that does not fit vertically maybe you can expand that row"; "it needs to still have a height limit").
  // A footnote mark shows the notes' words for it on hover (lib/table-footnotes.mjs).
  const fit = html => markFootnotes(html.replace(/^(<td(?: class="([^"]*)")?>)([\s\S]+)(<\/td>)$/, (all, open, cls, body, close) => (/\b(num|out-short|out-long)\b/.test(cls || '') ? all : `${open}<div class="out-fit">${body}</div>${close}`)), notes, esc);
  const rows = shown.map((r, i) => {
    const at = offset + i, rk = rowKey(key, at), open = opens && nav.openRows.has(rk), long = opens && cols.some((c, j) => c.long && String(r[j] ?? '').length);
    // a row built from the articles (one study, a pool, a count, a subgroup) opens its studies in Details: the values it used and their
    // proofs (plan §2, "A row in Details"); its first cell is the press, and the rest of the row answers as it does. A row with none is text.
    const refs = g.refs?.[at] || [], head = !cols[0]?.long && String(r[0] ?? '').trim();
    const ids = refs.length ? refs : null;
    // a row whose first cell is empty or long text (an instrument's points under its scale) presses as a whole, named by its first words
    const name = head || r.map(v => String(v ?? '').trim()).find(Boolean)?.slice(0, 80) || `Row ${at + 1}`;
    if (ids && g.keys?.[at]) rowKeys.set(`${key}|${at}`, g.keys[at]);   // the cells the row read, where its source names them
    // the row's name opens its details; no icon beside it (Başar, 5 Dec 2026: "we dont need the link icon"), the whole row answers too
    const cellOf = (j, v) => (j === 0 && ids && head ? `<td class="out-rowname">${uiLink({ label: String(v), title: 'Show its values in Details', attrs: { 'data-act': 'row-sources', 'data-ids': ids.join(' '), 'data-label': String(v), 'data-row-at': `${key}|${at}` } })}</td>` : fit(bodyCell(cols[j], v)));
    return `<tr data-row="${at}"${open ? ' data-open' : ''}${ids ? ` data-row-press data-ids="${esc(ids.join(' '))}" data-label="${esc(name)}" data-row-at="${esc(`${key}|${at}`)}"` : ' data-no-studies'}>${opens ? (long ? openCell(rk, String(r[0] ?? ''), open) : '<td class="out-open"></td>') : ''}${r.map((v, j) => (j === 0 && opens ? lead(cellOf(j, v)) : cellOf(j, v))).join('')}</tr>`;
  }).join('');
  return `<div class="out-table-wrap"><table class="out-table${opens ? ' out-opens' : ''}"><thead><tr>${opens ? '<th class="out-open"><span class="visually-hidden">Show all</span></th>' : ''}${cols.map((c, j) => sortHead(c, j, key, canSort)).join('')}</tr></thead><tbody>${rows}</tbody></table></div>${
    pagerOf(`out-tp-${n}`, { page: p, total: g.cells.length, size: TABLE_PAGE, label: 'rows', set: next => { nav.tablePages[key] = next; } })}`;
}
// Which rows are cut by their three lines, measured (heights) at the width the table has; a row that is open keeps its chevron.
function fitTable(wrap) {
  const table = wrap.querySelector('table'); if (!table || typeof wrap.toggleAttribute !== 'function') return;   // nothing to measure without a layout
  const measure = () => {
    let any = false;
    for (const tr of table.querySelectorAll('tbody > tr')) {
      const clipped = tr.hasAttribute('data-open') || [...tr.querySelectorAll('.out-clamp')].some(c => c.scrollHeight > c.clientHeight + 1);
      tr.toggleAttribute('data-clipped', clipped); any ||= clipped;
    }
    return any;
  };
  if (measure() && !table.hasAttribute('data-clipped')) { table.setAttribute('data-clipped', ''); measure(); }
  else if (!table.querySelector('tr[data-clipped]')) table.removeAttribute('data-clipped');
}
function bodyHtml(m) {
  const notes = m.notes.length ? `<ul class="out-notes">${m.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : '';
  if (!m.result.total) return `<p class="out-none meta">No matching rows</p>${notes}`;   // one quiet line, not a hero
  if (m.spec.kind === 'chart') {
    const size = m.spec.chart.page || 40, units = m.chart.units || 0, pages = ['bar', 'dot', 'forest', 'stacked'].includes(m.chart.type) ? Math.ceil(units / size) : 1;
    // The page drawn is the page shown: an edit that leaves fewer rows brings it back in range.
    const p = nav.chartPage = Math.min(nav.chartPage, Math.max(0, pages - 1));
    return `<figure class="chart-fig out-chart"><div class="chart-svg" data-out-chart></div>${pagerOf('out-cp', { page: p, total: pages > 1 ? units : Math.min(units, size), size, label: 'rows', set: next => { nav.chartPage = next; } })}</figure>${notes}`;
  }
  const { groups } = rowsKept(m);
  if (!groups.length) return `<p class="out-none meta">No row matches the filters</p>${notes}`;
  return `${groups.map((g, i) => `<section class="out-group">${m.grouped ? `<h3>${esc(g.label)}<span class="meta"> (${g.rows.length})</span></h3>` : ''}${tableHtml(m, g, g.label, i)}</section>`).join('')}${notes}`;
}
// Checks: what the statistics and reference-style checks find in the text of the output in view. Nothing is drawn when they find
// nothing; otherwise one disclosure, closed, whose rows name the place and say the finding (read only: the output is not changed).
function checksHtml({ model = null, artifact = null } = {}) {
  const s = get(), found = outputFindings({ model, artifact, library: s.papers || [], style: journalContext(s).referenceStyle });
  if (!found.length) return '';
  const rows = found.map(f => uiRow({ attrs: { 'data-check': f.kind }, main: { html: `<span class="out-cell" title="${esc(f.message)}">${esc(f.message)}</span>`, detail: detailOf(f.where), wrap: true } }));
  return disclosure({ id: 'out-checks', title: 'Checks', count: found.length, className: 'out-checks', body: uiList({ id: 'out-check-list', label: 'Checks on this output', rows }) });
}
function outputHtml() {
  const o = entryOf(nav.id), spec = currentSpec(o), v = o.versions.at(-1), builtin = isBuiltin(o.id), { m, error } = modelOf(spec);
  const meta = uiStatusLine({ id: 'out-meta', label: 'Output details', parts: [{ id: 'out-kind', text: kindLabel(spec), drop: 1 }, ...(spec?.query?.from === 'dataset' ? [] : [{ id: 'out-source', text: sourceLine(spec, get()), drop: 5 }]),
    ...(m ? [{ id: 'out-rows', text: `${plural(m.result.total, 'row')}${m.grouped ? `, ${plural(m.groups.length, 'group')}` : ''}`, drop: 7 }] : []),
    { id: 'out-revision', text: builtin ? 'Built in' : `v${v.n}, ${ago(v.at)}`, drop: 3 }, ...(nav.feedback ? [{ id: 'out-feedback', text: nav.feedback, drop: 0 }] : [])] });
  return `${meta}${traceHtml(spec, { entry: o, item: paperNow().items.find(it => it.outputId === o.id) || null, m })}${error ? `<p class="out-error">${esc(error)}</p>` : bodyHtml(m)}${m ? checksHtml({ model: m }) : ''}`;
}

// ---- versions -------------------------------------------------------------------------
// An output's specs, a kept result's states and a chat row's answers are listed alike, the newest first; an earlier one's More restores it
// (an answer of the chat opens in its conversation instead: what the assistant answered is not put back).
function versionsHtml() {
  const target = versionsOf(nav.id), list = target?.versions || [];
  const rows = [...list].reverse().map((v, i) => uiRow({
    main: { html: `<span class="out-version-line"><span class="out-vnum">v${v.n}</span> ${esc(v.summary)}</span>`, detail: detailOf(i ? '' : 'Current', v.message !== v.summary ? v.message : '', v.author, v.at ? when(v.at) : ''), wrap: true },
    end: i || target.kind === 'chat' ? uiRowEnd({ more: { label: `More for v${v.n}`, attrs: { 'data-act': 'version-more', 'data-n': v.n } } }) : '' }));
  return uiList({ id: 'out-versions', label: 'Versions', rows });
}

// ---- the assistant's saved work ----------------------------------------------------------
// A record opens as a page of its own like an output: a query result as an output table, a proposed output drawn from the project as it is
// now, a draft document as its sections, anything else as the conversation showed it. One that is a table or figure of the project's data
// can be saved as an output; Open in chat shows it in its conversation, Delete takes it out of the saved work (the conversation keeps it).
// A query answer's only note is the plain one, and only when the table is the first rows of a longer answer (the conversation's own
// "N rows" and provenance wording are not repeated here).
const textModel = b => {
  const rows = (b.rows || []).map(r => r.map(v => String(v ?? ''))), numeric = j => rows.some(r => r[j] !== '') && rows.every(r => r[j] === '' || Number.isFinite(Number(r[j].replace(/,/g, ''))));
  return { spec: { kind: 'table' }, columns: (b.columns || []).map((label, j) => ({ label: String(label), type: numeric(j) ? 'number' : 'text' })), groups: [{ label: 'record', rows, cells: rows }], grouped: false,
    notes: [partialNote(rowsOf(b))].filter(Boolean), result: { total: rows.length } };
};
const emptyAnswer = w => w.record.block.type === 'table' && rowsOf(w.record.block).total === 0;
// An answer with no rows says so in one quiet line, then what was asked, so the question can be judged and asked again from the chat.
function askedHtml(w) {
  const question = questionFor(get(), w.record), words = queryWords(w.record.block.provenance?.query);
  return `<p class="out-none meta">No rows matched this question</p>${question || words ? `<ul class="out-notes">${question ? `<li>Asked: ${esc(question)}</li>` : ''}${words ? `<li>Query: ${esc(words)}</li>` : ''}</ul>` : ''}`;
}
function recordBody(w) {
  const b = w.record.block;
  if (emptyAnswer(w)) return askedHtml(w);
  if (b.type === 'table') { const m = textModel(b); return `${bodyHtml(m)}${checksHtml({ model: m })}`; }
  if (b.type === 'output' && b.spec) { const { m, error } = modelOf(b.spec); return error ? `<p class="out-error">${esc(error)}</p>` : `${bodyHtml(m)}${checksHtml({ model: m })}`; }
  if (b.type === 'artifact' && b.artifact) return `${artifactHtml(b.artifact)}${checksHtml({ artifact: b.artifact })}`;
  return `<div class="out-record">${renderAnswerBlocks([b], 0, get(), { detailed: true, live: true })}</div>`;
}
function recordHtml() {
  // The question is the page's name (the title bar's, one line, the whole of it in the tooltip); its commands are the bar's (pageSpec).
  const w = workOf(nav.id);
  const meta = uiStatusLine({ id: 'out-meta', label: 'Details', parts: [{ id: 'out-kind', text: w.kind, drop: 1 }, { id: 'out-source', text: w.source, drop: 5 },
    ...(w.at ? [{ id: 'out-revision', text: when(w.at), drop: 3 }] : []), ...(nav.feedback ? [{ id: 'out-feedback', text: nav.feedback, drop: 0 }] : [])] });
  return `${meta}${recordBody(w)}`;
}
function recordMenu(b, id, ctx) {
  const w = workOf(id); if (!w) return;
  const spec = !emptyAnswer(w) && outputSpecOf(get(), w.record);
  showMenu(b, [...(spec ? [{ label: 'Download', submenu: outputDownloadItems(get(), spec, message => ctx.say?.(message)) },
    { label: 'Save as output', run: () => saveRecord(w.id, ctx) }] : []),
    { label: 'Open in chat', run: () => ctx.showResearchRecord?.(w.record.id) }, ...(w.count > 1 ? [{ label: 'Versions', run: () => openVersions(w.id, ctx) }] : []),
    '-', { label: 'Delete', danger: true, run: () => deleteRecord(w.id, ctx) }], { align: 'end' });
}
/** The versions page of an output, a kept result (by its item) or a chat row, with Back to the page it was opened from. */
function openVersions(id, ctx) { nav.id = id; nav.page = 'versions'; nav.feedback = ''; redraw(ctx); }
function saveRecord(id, ctx) {
  const w = workOf(id), spec = w && !emptyAnswer(w) && outputSpecOf(get(), w.record); if (!spec) return;
  const v = validateSpec(spec, get());
  if (!v.ok) { nav.feedback = `Not saved: ${v.errors[0]}`; return redraw(ctx); }
  update(s => { saveOutput(s, v.spec, { author: 'Assistant' }); return s; });
  Object.assign(nav, { page: 'output', id: v.spec.id, feedback: 'Saved as v1', chartPage: 0, tablePages: {}, sorts: {}, openRows: new Set() });
  ctx.refreshCounts?.(); redraw(ctx);
}
async function deleteRecord(id, ctx) {
  const point = undoPoint();
  update(s => { removeChatResult(s, id); return s; });
  Object.assign(nav, { page: 'list', id: null, feedback: '' }); redraw(ctx);
  offerUndo(point, 'Deleted from the saved work', () => redraw(ctx));
}

// ---- editing ----------------------------------------------------------------------------
function starter(kind) {
  const s = get(), tpl = (s.templates || []).find(t => hasTemplateValues(s, t.id));
  const base = { id: newOutputId(), kind, title: kind === 'chart' ? 'New figure' : 'New table' };
  if (kind === 'chart') return { ...base, query: { from: 'studies', groupBy: ['Year'], aggregate: ['count'], sort: 'Year' }, chart: { type: 'column', x: 'Year', y: 'Count' } };
  return { ...base, query: { from: 'studies', ...(tpl ? { template: tpl.name } : {}), select: ['Study label', 'Year', ...(tpl ? tpl.columns.slice(2, 5).map(c => c.label) : [])] } };
}
export async function openPresentationEditor({ block, sourceSpec, title, sourceName, sourceKey, back, save, replaceImage, active }) {
  const kind = block.kind === 'figure' ? 'chart' : 'table';
  const table = block.kind === 'table' && Array.isArray(block.columns) && Array.isArray(block.rows)
    ? structuredClone({ columns: block.columns, rows: block.rows }) : null;
  const spec = block.outputSpec || (table ? {
    kind, query: { from: 'dataset', dataset: presentationDatasetId, select: table.columns.map((_, i) => presentationColumnId(i)) },
  } : sourceSpec);
  const recipe = kind === 'chart' && spec?.query?.from === 'figure-recipe' ? spec : null;
  const initial = recipe ? null : spec;
  if (recipe) await loadFigure();
  let historical = null;
  if (initial && !table) {
    const ready = await renderReady(get(), initial, { folder: activeFolder() });
    if (queriesOf(ready.spec.query).some(q => q.from === 'results' && q.run && q.run !== 'current') && ready.s === get()) await need('analysisRuns');
    if (ready.spec !== initial) historical = ready;
  }
  if (!active()) return;
  Object.assign(nav, { page: recipe ? 'figure' : 'edit', id: block.id, draft: { ...structuredClone(initial), id: newOutputId(), title, kind,
    ...(initial ? {} : { notes: block.outputNotes }) },
    errors: [], chartPage: 0, tablePages: {}, openRows: new Set(), sf: {},
    presentation: { table, sourceName, sourceKey, back, save, replaceImage, historical, image: block.image, fileName: block.fileName,
      builder: recipe ? { fig: slideFigureCode(title, recipe.query.code), places: recipe.query.places } : null } });
}

const slideImage = session => session.image ? { image: session.image, fileName: session.fileName } : {};

function slideFigureCode(title, code = 'kind=bar') {
  const params = new URLSearchParams(code);
  params.set('caption', title.slice(0, 160));
  return params.toString();
}

function closePresentationEditor() {
  if (!nav.presentation) return;
  Object.assign(nav, { presentation: null, draft: null, errors: [], page: 'list', id: null });
}

function editorState() {
  const { table, historical } = nav.presentation || {};
  if (table) return presentationTableState(get(), table);
  return historical?.s || get();
}

const editorSpec = d => nav.presentation?.historical ? { ...d, query: { ...nav.presentation.historical.spec.query, where: d.query.where } } : d;
const resultColumns = spec => { try { return runQuery(editorState(), { ...editorSpec(spec).query, limit: 1 }).columns.map(c => c.label); } catch { return null; } };

function presentationCells(table) {
  const size = 12, rows = table.rows, page = nav.presentation.cellsPage || 0, start = page * size;
  const field = (label, attrs, value) => `<textarea rows="2" aria-label="${esc(label)}" ${attrs}>
${esc(value)}</textarea>`;
  const heading = table.columns.map((value, i) => `<th scope="col">${field(`Column ${i + 1} heading`, `data-slide-heading="${i}"`, value)}</th>`).join('');
  const body = rows.slice(start, start + size).map((row, i) => `<tr><th scope="row">${start + i + 1}</th>${table.columns.map((label, j) =>
    `<td>${field(`Row ${start + i + 1}, ${label || `column ${j + 1}`}`, `data-slide-cell="${start + i}" data-slide-column="${j}"`, row[j] ?? '')}</td>`).join('')}</tr>`).join('');
  const html = `<table class="out-table presentation-cell-grid"><thead><tr><th scope="col">Row</th>${heading}</tr></thead><tbody>${body}</tbody></table>`;
  return pagedTable({ label: 'Editable table cells', html,
    pager: pagerOf('out-slide-cells', { page, total: rows.length, size, label: 'rows', set: next => { nav.presentation.cellsPage = next; } }) });
}

const opt = (value, current, label = value) => `<option value="${esc(value)}"${value === current ? ' selected' : ''}>${esc(label)}</option>`;
/** An addon chart's own fields: a column for each it maps (its required ones first), a plain value for each option (a scale's name, an MCID). */
const FIELD_LABEL = { x: 'X', y: 'Y', series: 'Series', pi: 'PI', llPre: 'LL before', llPost: 'LL after', ptPre: 'PT before', ptPost: 'PT after', svaPre: 'SVA before (mm)', svaPost: 'SVA after (mm)', scale: 'Scale', ref: 'MCID' };
function addonFields(ac, d, colSelect) {
  const label = f => ac.labels?.[f] || FIELD_LABEL[f] || f;
  return [...ac.fields.required.map(f => formField(label(f), colSelect(`chart.${f}`, d.chart?.[f], false))),
    ...ac.fields.optional.map(f => formField(label(f), colSelect(`chart.${f}`, d.chart?.[f]))),
    ...ac.options.map(f => formField(label(f), `<input data-field="chart.${f}" value="${esc(d.chart?.[f] ?? '')}" aria-label="${esc(label(f))}">`))];
}
function editHtml() {
  const d = nav.draft, session = nav.presentation, snapshot = session && !d.query;
  const cols = snapshot ? [] : resultColumns(d) || [], chart = d.kind === 'chart', ct = d.chart?.type || 'bar';
  const colSelect = (field, value, optional = true) => `<select data-field="${field}"${cols.length ? '' : ' disabled'}>${optional ? opt('', value || '', 'None') : ''}${cols.map(c => opt(c, value)).join('')}</select>`;
  const cells = session?.table && session.showCells;
  const { m, error } = nav.errors.length || snapshot || cells ? { error: '' } : modelOf(d);
  const titleControl = session
    ? `<textarea data-field="title" rows="2" aria-label="Title">
${esc(d.title)}</textarea>`
    : `<input data-field="title" value="${esc(d.title)}" aria-label="Title">`;
  const fields = [formField('Title', titleControl),
    ...(!session ? [formField('Kind', `<select data-kind-field aria-label="Kind">${opt('table', chart ? 'figure' : 'table', 'Table')}${opt('figure', chart ? 'figure' : 'table', 'Figure')}</select>`)] : []),
    ...(session && chart && !snapshot ? [slideDataSettings(get(), d)] : []),
    ...(chart && !snapshot ? [formField('Chart', `<select data-field="chart.type" aria-label="Chart type">${CHART_TYPES.map(t => opt(t, ct, TYPE_LABEL[t])).join('')}${addonCharts().map(a => opt(a.id, ct, a.label)).join('')}</select>`),
      ...(session ? [chartForm(d.chart || { type: ct }, colSelect)] : addonChart(ct) ? addonFields(addonChart(ct), d, colSelect) : [formField('X', colSelect('chart.x', d.chart?.x, false)), formField('Y', colSelect('chart.y', d.chart?.y)), ...(ct === 'stacked' ? [formField('Series', colSelect('chart.series', d.chart?.series))] : [])])] : []),
    ...(!snapshot && (!chart || ['bar', 'dot', 'forest'].includes(ct)) ? [formField(chart ? 'Sections' : 'One table per', colSelect('groupRowsBy', d.groupRowsBy))] : []),
    formField('Notes', `<textarea data-field="notes" rows="${session ? 4 : 2}" aria-label="Notes">${esc(d.notes || '')}</textarea>`)];
  if (session && chart) fields.unshift(uiBar({ kind: 'tools', id: 'out-slide-builder', label: 'Interactive figure',
    actions: [{ id: 'out-open-slide-builder', label: 'Open Make a figure' }] }));
  if (session?.sourceName) fields.unshift(`<p class="meta presentation-editor-source">Source: ${esc(session.sourceName)}</p>`);
  if (session?.image) fields.push(uiBar({ kind: 'tools', id: 'out-slide-picture', label: 'Print figure',
    actions: [{ id: 'out-replace-slide-image', label: 'Replace print image', icon: 'replace' }] }),
    '<input type="file" accept=".svg,.png,.jpg,.jpeg,.webp" hidden data-slide-file>');
  const imagePreview = session?.image && /^data:image\/(?:svg\+xml|png|jpe?g|webp|gif|avif|bmp|x-icon)[;,]/i.test(session.image)
    ? `<img class="presentation-editor-image" src="${esc(session.image)}" alt="${esc(d.title)}">` : '';
  const preview = cells ? presentationCells(session.table) : snapshot
    ? (imagePreview || (session.sourceKey ? '<div data-slide-source>Loading preview…</div>' : '<p class="meta">No preview is available.</p>'))
    : error ? `<p class="out-error">${esc(error)}</p>` : m ? bodyHtml(m) : '<p class="meta">Fix the errors to preview</p>';
  const head = session?.table ? uiBar({ kind: 'head', id: 'out-preview-head', label: cells ? 'Table data' : 'Preview', cls: 'out-sec-head',
    lead: { title: cells ? 'Table data' : 'Preview', level: 'h2' },
    actions: [{ id: 'out-slide-mode', label: cells ? 'Preview table' : 'Edit cells' }] }) : sectionHead('out-preview-head', 'Preview');
  const trace = session ? '' : traceHtml(d, { entry: entryOf(d.id) || null, m });
  return `<div class="out-figure out-edit" data-out-edit${session ? ' data-presentation-editor' : ''}><div class="rv-fig" data-panel="on">
    <section class="rv-fig-panel" aria-label="Settings"><div class="out-form">${fields.join('')}</div>
    ${session && chart && !snapshot ? printSettings(d.appearance, addonJournalStyles()) : ''}
    ${nav.errors.length ? `<ul class="out-errors" role="alert">${nav.errors.map(e => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}</section>
    <div class="rv-fig-main">${trace}<section class="out-section">${head}${preview}</section></div></div></div>`;
}

function setPath(obj, path, value) {
  const [a, b] = path.split('.');
  if (!b) { if (value === '' || value == null) delete obj[a]; else obj[a] = value; return; }
  obj[a] ||= {}; if (value === '' || value == null) delete obj[a][b]; else obj[a][b] = value;
}
function checkDraft(d) {
  const v = !d.query && nav.presentation
    ? { ok: !!d.title?.trim(), errors: ['Enter a title.'], spec: { title: d.title?.trim(), notes: d.notes || '' } }
    : validateSpec(editorSpec(d), editorState());
  if (v.ok && nav.presentation?.historical) v.spec.query = d.query;
  nav.errors = v.ok ? [] : v.errors;
  return v;
}

// ---- actions ----------------------------------------------------------------------------
// Show in folder: every format rendered into the cache (lib/project-folder.mjs writeRenders, plan §4.15a "What the folder keeps"), replacing
// the last render, and shown in Finder. The folder keeps no render; a copy to keep is a Download or the submission package.
async function showInFolder(spec) {
  const folder = activeFolder(); if (!folder) return 'Open a project folder to show its files';
  const { files, skipped } = await outputFiles(get(), spec, exportsOf(spec), { svgToPng });
  const projectId = () => get().researchLedger?.projectId || import('../lib/research-ledger.mjs').then(m => m.researchProjectId());
  const cache = await renderCache(folder, projectId), r = await writeRenders(cache, files);
  if (r.failed.length) return `Not rendered: ${r.failed.map(f => f.error).join('; ')}`;
  const shown = r.written[0] || (files[0] && `${renderName(files[0].stem)}.${files[0].ext}`);
  try { if (shown && cache.reveal) await cache.reveal(shown); } catch { /* the render is written; Finder is a convenience */ }
  return `${r.written.length ? 'Rendered' : 'Unchanged since the last render'}${cache.reveal ? '' : ` in ${cache.where}`}${skipped.length ? `; skipped ${skipped.join(', ')}` : ''}`;
}

const duplicateOf = id => {
  const spec = structuredClone(currentSpec(entryOf(id)));
  nav.draft = { ...spec, id: newOutputId(), title: isBuiltin(id) ? spec.title : `${spec.title} (copy)` }; nav.from = nav.page; nav.errors = []; nav.page = 'edit';
};
async function deleteOutput(id, ctx) {
  const point = undoPoint();
  update(s => { removeOutput(s, id); return s; });
  nav.page = 'list'; nav.feedback = ''; ctx.refreshCounts?.(); redraw(ctx);
  offerUndo(point, 'Deleted the output and its versions', () => { ctx.refreshCounts?.(); redraw(ctx); });
}
/** Download: one entry per format the output exports, then Show in folder (every format rendered into the cache and shown in Finder). */
export function downloadItems(spec, { rerender }) {
  const folder = activeFolder();
  return [...outputDownloadItems(get(), spec, message => { nav.feedback = message; rerender(); }),
    '-', { label: 'Show in folder', icon: 'folder', disabled: !folder, run: async () => { nav.feedback = await showInFolder(spec).catch(err => err.message); rerender(); } }];
}
/** The More of a list row: built-in rows can only be duplicated. */
function rowMenu(b, id, ctx) {
  const rerender = () => redraw(ctx);
  const ask = askItem({ kind: 'output', ref: { outputId: id }, key: id });
  const download = { label: 'Download', submenu: downloadItems(currentSpec(entryOf(id)), { rerender }) };
  showMenu(b, isBuiltin(id) ? [download, { label: 'Duplicate', run: () => { duplicateOf(id); rerender(); } }, '-', ask] : [
    download, { label: 'Add to package…', run: () => place('package', b, [{ key: `output:${id}` }], ctx) },
    { label: 'Insert in manuscript', run: () => place('insert', b, [{ key: `output:${id}` }], ctx) }, '-',
    { label: 'Versions', run: () => { nav.id = id; nav.page = 'versions'; rerender(); } },
    { label: 'Duplicate', run: () => { duplicateOf(id); rerender(); } },
    { label: 'Copy spec', run: () => navigator.clipboard?.writeText(JSON.stringify(currentSpec(entryOf(id)), null, 2)) },
    '-', ask, '-',
    { label: 'Delete', danger: true, run: () => deleteOutput(id, ctx) },
  ], { align: 'end' });
}

/** Dependencies, on the item's drawing or on its first printed file (Changes, views/changes.mjs focus). */
async function showDependencies(it, ctx) {
  const node = it.drawn?.node || (it.printed[0] ? `file:${it.printed[0].path}` : '');
  const changes = await import('./changes.mjs');
  changes.showDependencies(node); ctx.go('changes');
}
function itemDownloads(it, ctx) {
  const report = message => ctx.say?.(message), d = it.drawn;
  const parts = keysOfDrawn(d).filter(part => part.kind === 'figure');
  const live = d?.notRun ? [] : d?.spec ? outputDownloadItems(get(), d.spec, report)
    : parts.map(part => ({
      label: part.label,
      submenu: appFigureDownloadItems(get(), part.key, parts.length === 1 ? it.name : `${it.name} - ${part.label}`, report),
    }));
  const printed = it.printed.filter(r => r.part !== 'caption').flatMap(r =>
    fileDownloadItems(r.paths || { [r.path?.split('.').at(-1)]: r.path }, report));
  const drawing = live.length === 1 && live[0].submenu ? live[0].submenu : live;
  return drawing.length && printed.length ? [...drawing, '-', { label: 'Printed versions', submenu: printed }] : [...drawing, ...printed];
}

/** The More of an item's row: the page that owns it, Dependencies, then its printed versions (each opens in Files), all of them on its page. */
function itemMenu(b, id, ctx) {
  const it = itemOf(id); if (!it) return;
  const d = it.drawn, shown = it.printed.slice(0, 5);
  const downloads = itemDownloads(it, ctx);
  const head = [...(downloads.length ? [{ label: 'Download', submenu: downloads }] : []),
    ...(d && d.view !== 'outputs' ? [{ label: `Open in ${d.viewLabel}`, run: () => openSource(d, ctx) }] : []),
    ...(activeFolder() && (d?.node || it.printed.length) ? [{ label: 'Show in Dependencies', run: () => showDependencies(it, ctx) }] : [])];
  const printed = shown.map(r => ({ label: `Open ${baseName(r.path)}`, run: () => openFile(r.path, ctx) }));
  if (it.printed.length > shown.length) printed.push({ label: `All ${it.printed.length} printed versions`, run: () => { openItem(id, { printed: true }); redraw(ctx); } });
  // a drawing of the app goes in as the app draws it, from the data at each build; a file only, by its PNG or workbook
  const keys = d?.notRun ? [] : keysOfDrawn(d), pkg = it.printed.find(r => r.part !== 'caption' && (r.paths?.png || r.paths?.jpg || r.paths?.jpeg || r.paths?.xlsx));
  const add = keys.length ? [{ label: 'Add to package…', run: () => place('package', b, keys, ctx) }, { label: 'Insert in manuscript', run: () => place('insert', b, keys, ctx) }]
    : pkg ? [{ label: 'Add to package…', run: () => doAct('pkg-add', { anchor: b, path: pkg.paths.png || pkg.paths.jpg || pkg.paths.jpeg || pkg.paths.xlsx, kind: it.kind === 'table' ? 'table' : 'figure' }, ctx) }] : [];
  const versions = d?.result ? [{ label: 'Versions', run: () => openVersions(id, ctx) }] : [];
  // a Package item that can be printed as the other kind (a SWiM sheet: figure or Word table), made so here as in the Package
  const pi = it.pkgItem && get().package?.items?.[it.pkgItem], to = pi ? otherKind(pi) : null;
  const convert = to ? [{ label: `Make it a ${to}…`, run: async () => (await import('./package-dialogs.mjs')).convert(b, { item: it.pkgItem, state: { say: m => ctx?.say?.(m) },
    change: fn => { update(s => { fn(s.package); return s; }); redraw(ctx); } }) }] : [];
  const items = [head, printed, add, convert, versions].filter(x => x.length).flatMap((x, i) => (i ? ['-', ...x] : x));
  if (items.length) showMenu(b, items, { align: 'end' });
}

// ---- printed figures the app draws itself ---------------------------------------------------------------------------------------------------
// A figure of the paper that sets two sides against each other ("Any failure with dynamic versus rigid stabilization") is drawn by the app
// without being asked: its comparison is made from the caption and legend (lib/figure-comparison.mjs) and run in R in the background, once
// per figure. s.autoComparisons keeps which figure made which comparison, so one the reader removes in Analysis is not made again; a
// comparison set up by hand and never run is run the same way.
// A printed evidence map is drawn from the fields its legend names ("each rod and screw construct, stratified by fusion status": Rod type and
// Screw type by Fusion technique, lib/evidence-map.mjs fieldsNamedIn), once, unless the project has chosen a map's fields already.
// A printed synthesis without meta-analysis ("…of the studies of adult spinal deformity") is drawn from the collection its caption names: each
// arm's events by outcome with the direction of effect (lib/swim-events.mjs), s.swimTables keeping the collection chosen for each figure.
let comparing = false;
async function drawPrinted(ctx) {
  const paper = paperNow();
  if (comparing || paper.loading) return;
  const made = get().autoComparisons || {};
  const map = !get().evidenceMap && paper.items.find(it => it.type === 'evidence-map' && !it.drawn && it.label && !(`map:${it.label}` in made));
  if (map) {
    const em = await import('../lib/evidence-map.mjs'), fc = await import('../lib/figure-comparison.mjs');
    const legend = fc.legendOf(map, paper.items), named = em.fieldsNamedIn(get(), legend);
    // a legend that says its cells are shaded ("Cell shading is proportional to the count on a linear scale") is drawn shaded, on its scale
    const scale = /\b(linear|log\w*) scale for (?:the )?(?:number of )?(?:articles|studies|sources)\b/i.exec(legend)?.[1] || /\b(?:articles|studies|sources)\b[^,;.]*?\b(linear|log\w*)\b/i.exec(legend)?.[1] || 'linear';
    const shade = /shad|heat ?map/i.test(legend) ? (/^log/i.test(scale) ? 'log' : 'linear') : '';
    // a legend that counts patients too ("articles (left) and patients (right)") has a patients block, on the scale it names for them
    const ptScale = /\b(linear|log\w*) scale for (?:the )?(?:number of )?(?:patients|participants)\b/i.exec(legend)?.[1] || '';
    const patients = shade && /\b(?:patients|participants)\b/i.test(legend) ? (/^log/i.test(ptScale) ? 'log' : 'linear') : '';
    update(st => { if (named && !st.evidenceMap) st.evidenceMap = { rows: named.rows, row: named.rows[0], col: named.col, ...(shade ? { shade } : {}), ...(patients ? { patients } : {}) }; st.autoComparisons = { ...(st.autoComparisons || {}), [`map:${map.label}`]: named ? 'map' : '' }; return st; });
    if (named) { redraw(ctx); return; }
  }
  // a printed synthesis without meta-analysis: the collection its caption names (its words against the collections' names and the captions
  // the paper prints for their publication tables), once per figure; the evidence table's arms and counts are read each time it is drawn
  // the table the printed figure was made from, when the folder holds one (a JSON of its rows, named for it: swim_table.json), found once;
  // a figure drawn before this was known is looked at once more
  const dataFor = async () => {
    const folder = activeFolder(); if (!folder) return '';
    const [fr, se] = await Promise.all([import('../lib/folder-results.mjs'), import('../lib/swim-events.mjs')]);
    const found = (await fr.projectFiles(folder).catch(() => [])).filter(f => /swim[^/]*\.json$/i.test(f.path)).sort((a, b) => (b.mtime || 0) - (a.mtime || 0));
    for (const f of found) { try { if (se.rowsFromData(JSON.parse(new TextDecoder().decode(await folder.read(f.path))))) return f.path; } catch { /* not such a table */ } }
    return '';
  };
  const unsought = Object.entries(get().swimTables || {}).find(([, c]) => c && !('data' in c));
  if (unsought) {
    const data = await dataFor();
    update(st => { if (st.swimTables?.[unsought[0]]) st.swimTables[unsought[0]] = { ...st.swimTables[unsought[0]], data }; return st; });
    if (data) { redraw(ctx); return; }
  }
  const swim = paper.items.find(it => it.type === 'swim' && it.label && it.drawn?.draw !== 'swim-events' && !(`swim:${it.label}` in made));
  if (swim) {
    const [se, fc] = await Promise.all([import('../lib/swim-events.mjs'), import('../lib/figure-comparison.mjs')]);
    const tables = paper.items.filter(x => x.drawn?.concept?.startsWith('pubtable:')).map(x => ({ collection: x.drawn.collection, caption: x.caption || '', template: x.drawn.evidence }));
    const collection = se.collectionFor(get(), captionTitle(swim), tables);
    const template = tables.find(t => t.collection === collection)?.template || fc.tableFor(get())?.id || '';
    const data = collection && template ? await dataFor() : '';
    update(st => { if (collection && template) st.swimTables = { ...(st.swimTables || {}), [swim.label]: { collection, template, legend: fc.legendOf(swim, paper.items), data } };
      st.autoComparisons = { ...(st.autoComparisons || {}), [`swim:${swim.label}`]: collection && template ? collection : '' }; return st; });
    if (collection && template) { redraw(ctx); return; }
  }
  // A printed comparison is no longer run from a CSV file found in the folder (retired 21 October 2026): its numbers did not come from the table, and
  // it did not follow the included studies. Syntheses draws comparisons from the table's arms.
  const todo = paper.items.filter(it => it.label && it.kind === 'figure'
    && ((canSetUp(it) && !(it.label in made)) || (it.drawn?.draw === 'forest' && it.drawn.notRun && !made[`ran:${it.label}`])));
  if (!todo.length) return;
  comparing = true;
  try {
    const [fc, cmp] = await Promise.all([import('../lib/figure-comparison.mjs'), import('./analysis-comparative.mjs')]);
    for (const it of todo) {
      let oid = it.drawn?.slot || '';
      if (!oid) {
        const plan = fc.planFromCaption(get(), { label: it.label, caption: captionTitle(it), legend: fc.legendOf(it, paperNow().items) });
        update(st => { if (plan) oid = fc.applyPlan(st, plan); st.autoComparisons = { ...(st.autoComparisons || {}), [it.label]: oid }; return st; });
        if (!oid) continue;
      }
      update(st => { st.autoComparisons = { ...(st.autoComparisons || {}), [`ran:${it.label}`]: oid }; return st; });
      await cmp.runComparison(oid).catch(() => {});   // R's run is a background job of its own (lib/r.mjs), in the status bar while it runs
    }
  } finally { comparing = false; }
  ctx.refreshCounts?.();
  if (nav.page === 'list') redraw(ctx);
}

/**
 * Add to package… or Insert in manuscript for a drawing of the app (views/paper-place.mjs): with two drawings (the risk-of-bias plots, the
 * SWiM table and its harvest plot) a menu names them first. What it did is the page's message.
 */
function place(how, anchor, keys, ctx) {
  const rerender = () => redraw(ctx), say = text => { nav.feedback = text; rerender(); };
  const one = async key => {
    const pp = await import('./paper-place.mjs');
    try {
      if (how === 'package') await pp.addToPackage(anchor, key, (made, part, label) => say(`Added to ${part.name} as ${label}`));
      else say(`Inserted at the end of the manuscript as ${await pp.insertInManuscript(key)}`);
    } catch (err) { say(err.message); }
  };
  if (keys.length > 1) return showMenu(anchor, keys.map(k => ({ label: k.label, run: () => one(k.key) })), { align: 'end' });
  return one(keys[0].key);
}

/** One command of the page, from a row (its data-act) or the title bar (pageSpec's run): `o` carries id, kind, to, view, section, n and the anchor. */
async function doAct(act, o, ctx) {
  const rerender = () => redraw(ctx), id = o.id || nav.id, b = o.anchor;
  if (act.startsWith('pkg-')) { const pv = await import('./package-view.mjs'); return act === 'pkg-add' ? pv.addToPackage(b, { path: o.path, kind: o.kind }) : pv.act(act.slice(4), { anchor: b }); }
  if (act === 'compose') { await openFigure('kind=bar'); nav.composition = { title: 'Multi-panel figure', columns: 2, panels: [] }; return rerender(); }
  if (act === 'open-recipe') {
    const recipe = recipeById(id);
    if (recipe) { await openFigure(recipe.code, recipe); rerender(); }
    return;
  }
  if (act === 'recipe-menu') {
    const spec = currentSpec(savedOutputEntries(get()).find(o => o.id === id));
    return showMenu(b, [
      ...(spec ? [{ label: 'Download', submenu: outputDownloadItems(get(), spec, message => ctx.say?.(message)) }, '-'] : []),
      { label: 'Delete saved recipe', icon: 'trash', danger: true, run: () => {
        const before = undoPoint();
        update(s => { s.figureRecipes = s.figureRecipes.filter(r => r.id !== id); return s; });
        ctx.refreshCounts?.(); rerender(); offerUndo(before, 'Deleted the saved recipe', rerender);
      } },
    ], { align: 'end' });
  }
  if (act === 'to-dataset') { const m = await import('./datasets.mjs'); m.select(id); return ctx.go('datasets'); }
  if (act === 'trace-file') return openFile(o.path, ctx);
  if (act === 'open-study') return void document.dispatchEvent(new CustomEvent('lykos:open-study', { detail: { id } }));
  if (act === 'row-sources') {
    const ids = String(b?.dataset.ids || '').split(' ').filter(Boolean), label = b?.dataset.label || '', at = nav.id, spec = currentSpec(entryOf(at));
    // the row's own cells (a change row's source_keys) by study, else what its output reads; a patient table's row names its patient
    const all = rowKeys.get(b?.dataset.rowAt), patients = patientIdsOfKeys(all), cells = patients.length ? null : all;
    const keys = cells ? new Map(ids.map(id => [id, new Set(cells.filter(k => k.startsWith(`${id}:`)))])) : null;
    // the row pressed stays marked and shows its cells whole (research-views.css, tr[data-picked]); its footnotes' words go to Details
    const tr = b?.closest?.('tr');
    if (tr) { tr.closest('tbody')?.querySelectorAll('tr[data-picked]').forEach(x => x.removeAttribute('data-picked')); tr.setAttribute('data-picked', ''); }
    // each cell of the row with a footnote mark: its column, its text and the notes' words for each mark it carries
    const heads = [...(tr?.closest('table')?.querySelectorAll(':scope > thead > tr:last-child > th') || [])];
    const footnotes = [...(tr?.children || [])].flatMap((td, i) => { const text = td.textContent.trim(), notes = footnotesOf(spec?.notes, text);
      return notes.length ? [{ label: heads[i]?.textContent.trim() || '', text, notes }] : []; });
    if (ctx.showRowSources) return ctx.showRowSources({ label, ids, ...(keys ? { keys } : {}), ...(patients.length ? { patients, select: columnsNamed(spec?.query) } : {}), footnotes,
      node: `output:${at}`, from: spec?.query?.from || '', alive: () => nav.page !== 'list' && nav.id === at });
    showSubset(ids, `${ids.length} studies, ${label}`); return ctx.go('library');   // a host without the Details pane: the Library's subset
  }
  if (act === 'record') { openRecord(id); return rerender(); }
  if (act === 'record-more') return recordMenu(b, id, ctx);
  if (act === 'record-save') return saveRecord(id, ctx);
  if (act === 'record-chat') return ctx.showResearchRecord?.(workOf(id)?.record.id || id);
  if (act === 'record-delete') return deleteRecord(id, ctx);
  if (act === 'back' && nav.presentation && nav.page === 'edit') return nav.presentation.back(false);
  if (act === 'back') return goTo(o.to, rerender);
  if (act === 'statistics') {
    // the editor's rows as they stand (a draft not yet saved): analysed as a table of their own, kept as a dataset only with a result
    nav.statsFrom = nav.page; nav.statsTable = null;
    if (nav.page === 'edit') {
      try {
        nav.statsTable = queryTable(get(), nav.draft.query, { title: nav.draft.title, appearance: nav.draft.appearance });
      } catch (err) { ctx.say?.(err.message); return; }
    }
    return goTo('statistics', rerender);
  }
  if (act === 'new-menu') return showMenu(b, [{ label: 'New table', icon: 'table', run: () => doAct('new', { kind: 'table' }, ctx) }, { label: 'New figure', icon: 'image', run: () => doAct('new', { kind: 'chart' }, ctx) },
    { label: 'Statistical analysis', icon: 'analysis', run: () => doAct('statistics', {}, ctx) },
    { label: 'Compose multi-panel figure', icon: 'panels', run: () => doAct('compose', {}, ctx) },
    '-', { label: 'Make a figure', icon: 'scatter', run: () => openFigure().then(() => rerender(), () => {}) }]);
  if (act === 'file') { openFilePage(o.path); return rerender(); }
  if (act === 'file-live') { if (nav.fileOut) openOutput(nav.fileOut); return rerender(); }
  if (act === 'file-files') return openFile(nav.path, ctx);
  if (act === 'file-external' || act === 'file-reveal') {
    const folder = activeFolder(), path = o.path || nav.path;
    return (act === 'file-reveal' ? folder?.reveal(path) : folder?.openExternal(path))?.catch(err => ctx.say?.(`${baseName(path)}: ${err.message}`));
  }
  if (act === 'item') { if (pickRow('item', id, b, ctx)) return; openItem(id); return rerender(); }
  if (act === 'flow-look') { setFlowLook(o.anchor); return rerender(); }
  if (act === 'item-more') return itemMenu(b, id, ctx);
  if (act.startsWith('item-')) {
    const it = itemOf(id), d = it?.drawn; if (!it) return;
    if (act === 'item-source' && d) return openSource(d, ctx);
    if (act === 'item-file' && it.printed[0]) return openFile(it.printed[0].path, ctx);
    if (act === 'item-download' && d?.spec) return showMenu(b, downloadItems(d.spec, { rerender }));
    if (act === 'item-download' && d) { const items = await drawnMenu(d, msg => { nav.feedback = msg; rerender(); }); if (items) showMenu(b, items); return; }
    if (act === 'item-duplicate' && d?.spec) { nav.draft = { ...structuredClone(d.spec), id: newOutputId() }; nav.from = 'list'; nav.errors = []; nav.page = 'edit'; return rerender(); }
    if (act === 'item-deps') return showDependencies(it, ctx);
    if (act === 'item-package' || act === 'item-insert') return place(act === 'item-package' ? 'package' : 'insert', b, keysOfDrawn(d), ctx);
    if (act === 'item-versions' && d?.result) return openVersions(id, ctx);
    return;
  }
  if (act === 'place-package' || act === 'place-insert') return place(act === 'place-package' ? 'package' : 'insert', b, [{ key: `output:${id}` }], ctx);
  if (act === 'find') { if (findOpen || query) { findOpen = false; setFilter(''); } else findOpen = true; rerender(); if (findOpen) document.querySelector('#out-q')?.focus(); return; }
  if (act === 'go') return o.view === 'reporting' && ctx.openReporting ? ctx.openReporting(o.section) : ctx.go(o.view);
  if (act === 'study-download') return studyCharts.downloadMenu(nav.id, b);
  if (act === 'study-package' || act === 'study-insert') return place(act === 'study-package' ? 'package' : 'insert', b, studyKeys(), ctx);
  if (act === 'open') { if (pickRow('output', id, b, ctx)) return; openOutput(id); return rerender(); }
  if (act === 'study') { if (!studyOf(id)) return; Object.assign(nav, { page: 'study', id, feedback: '' }); return rerender(); }
  if (act === 'new') { nav.from = nav.page === 'output' ? 'output' : 'list'; nav.draft = starter(o.kind); nav.errors = []; nav.page = 'edit'; return rerender(); }
  if (act === 'edit') { nav.from = 'output'; nav.draft = structuredClone(currentSpec(entryOf(nav.id))); nav.errors = []; nav.page = 'edit'; return rerender(); }
  if (act === 'duplicate') { duplicateOf(id); return rerender(); }
  if (act === 'versions') { nav.id = id; nav.page = 'versions'; return rerender(); }
  if (act === 'ask') return askItem({ kind: 'output', ref: { outputId: id }, key: id }).run();
  if (act === 'copy') return navigator.clipboard?.writeText(JSON.stringify(currentSpec(entryOf(id)), null, 2));
  if (act === 'delete') return deleteOutput(id, ctx);
  if (act === 'save') {
    const v = checkDraft(nav.draft); if (!v.ok) return rerender();
    const session = nav.presentation;
    if (session) {
      const changes = { title: v.spec.title, ...(nav.draft.query ? { outputSpec: v.spec } : { outputNotes: v.spec.notes }),
        ...session.table, ...slideImage(session) };
      if (session.save(changes)) return session.back(true);
      nav.errors = ['The presentation section is no longer editable.'];
      return rerender();
    }
    let n = 0; update(s => { n = saveOutput(s, v.spec, { author: 'You' }).version?.n || 0; return s; });
    Object.assign(nav, { page: 'output', id: v.spec.id, feedback: n ? `Saved as v${n}` : 'No changes', chartPage: 0, tablePages: {} });
    ctx.refreshCounts?.(); return rerender();
  }
  if (act === 'download') return showMenu(b, downloadItems(currentSpec(entryOf(nav.id)), { rerender }));
  if (act === 'row-open') {
    const tr = b.closest('tr'), k = o.rowKey, open = !nav.openRows.has(k);
    if (open) nav.openRows.add(k); else nav.openRows.delete(k);
    tr.toggleAttribute('data-open', open);
    const name = b.getAttribute('aria-label').replace(/^Show (all|less) of /, '');
    b.setAttribute('aria-expanded', String(open)); b.setAttribute('aria-label', `${open ? 'Show less of' : 'Show all of'} ${name}`); b.title = open ? 'Show less' : 'Show all';
    b.innerHTML = icon(open ? 'chevron-down' : 'chevron-right', { size: 14 });
    const wrap = b.closest('.out-table-wrap'); if (wrap) fitTable(wrap);
    return;
  }
  if (act === 'row-copy') {
    const text = [...b.closest('tr').querySelectorAll('.out-clamp')].map(c => c.textContent).filter(Boolean).join('\n\n');
    return navigator.clipboard?.writeText(text).then(() => { b.innerHTML = icon('check', { size: 14 }); b.title = 'Copied'; }).catch(() => {});   // the check stays until the row is drawn again
  }
  if (act === 'more') return rowMenu(b, id, ctx);
  if (act === 'version-more') {
    const n = Number(o.n), target = versionsOf(nav.id);
    if (target?.kind === 'chat') { const v = target.versions.find(x => x.n === n); return showMenu(b, [{ label: 'Open in chat', run: () => ctx.showResearchRecord?.(v?.recordId) }], { align: 'end' }); }
    const back = target?.kind === 'result' ? 'item' : 'output';
    return showMenu(b, [{ label: 'Restore', run: () => {
      try { update(s => { if (target?.kind === 'result') restoreResult(s, target.key, n, { author: 'You' }); else restoreOutput(s, nav.id, n, { author: 'You' }); return s; }); nav.feedback = `Restored v${n} as a new version`; }
      catch (err) { nav.feedback = err.message; }
      nav.page = back; ctx.refreshCounts?.(); rerender(); } }], { align: 'end' });
  }
}

function wire(el, ctx) {
  const rerender = () => redraw(ctx);
  // a group of More opened draws its rows then, in place; closed, it lets them go
  el.querySelectorAll('details[data-more]').forEach(d => d.ontoggle = () => {
    const id = d.dataset.more, was = moreOpen.has(id);
    if (d.open) moreOpen.add(id); else moreOpen.delete(id);
    if (was === d.open || query) return;
    const body = document.querySelector('[data-out-body]');
    if (!body) return;
    body.innerHTML = listHtml(); wire(body, ctx); loadPending(body, ctx); wireFiles(body, ctx);
    if (d.open) document.querySelector(`details[data-more="${CSS.escape(id)}"] summary`)?.focus();
  });
  el.querySelectorAll('[data-act]').forEach(b => b.onclick = () => doAct(b.dataset.act, { id: b.dataset.id || nav.id, kind: b.dataset.kind, to: b.dataset.to, view: b.dataset.view, section: b.dataset.section, n: b.dataset.n, rowKey: b.dataset.rowKey, path: b.dataset.path, anchor: b }, ctx));
  // the whole row of a table answers as its first cell (the owner, 19 Nov 2026: "pressing on rows dont work just the title is clickable")
  el.querySelectorAll('[data-out-sort]').forEach(b => b.onclick = () => {
    const key = b.dataset.outTable, j = Number(b.dataset.outSort), s = (nav.sorts ||= {})[key];
    nav.sorts[key] = !s || s.col !== j ? { col: j, dir: 1 } : s.dir === 1 ? { col: j, dir: -1 } : null;
    nav.tablePages[key] = 0; nav.openRows = new Set(); rerender();
    el.querySelector(`[data-out-table="${CSS.escape(key)}"][data-out-sort="${j}"]`)?.focus();
  });
  el.querySelectorAll('tr[data-row-press]').forEach(tr => tr.addEventListener('click', e => { if (!e.target.closest('a, button, input, select, summary')) doAct('row-sources', { anchor: tr }, ctx); }));
  el.querySelectorAll('.out-table-wrap').forEach(wrap => { if (!wrap.querySelector('.out-clamp')) return; fitTables.push(watchWidth(wrap, () => fitTable(wrap))); fitTable(wrap); });
  if (nav.page === 'list') el.querySelectorAll('[data-list-total]').forEach(list => wireDataPager(list, `outputs-${list.dataset.list}`, {
    total: Number(list.dataset.listTotal), size: SUMMARY_PAGE_SIZE, onChange: () => {
      const open = list.closest('details[open]')?.id;
      rerender(); if (open) document.getElementById(open)?.setAttribute('open', '');
    },
  }));
  if (nav.page === 'list' && show === 'results') { wireThumbs(el); fillRowCounts(el); }
  // Table and chart pagers
  for (const p of pagers) wirePager(el, p.id, page => { p.set(page - 1); rerender(); });
  // The editor: fields write into the draft and its JSON; the JSON, once it parses, replaces the draft.
  if (nav.page === 'edit') {
    const d = nav.draft;
    const reflect = control => {
      const print = el.querySelector('#output-print-settings')?.open;
      const panel = nav.presentation && el.querySelector('.rv-fig-panel');
      const scroll = panel?.scrollTop;
      checkDraft(d); rerender();
      if (print) el.querySelector('#output-print-settings')?.setAttribute('open', '');
      const settings = panel && el.querySelector('.rv-fig-panel');
      if (settings) {
        settings.scrollTop = scroll;
        if (control) settings.querySelector(control)?.focus({ preventScroll: true });
      }
    };
    if (nav.presentation && d.kind === 'chart' && d.query) {
      wireSlideData(el, nav.presentation, d, reflect);
      wirePrintSettings(el, d.appearance, addonJournalStyles(), d.kind, appearance => {
        if (appearance) d.appearance = appearance;
        else delete d.appearance;
        reflect();
      });
    }
    // the settings column fits the page as Make a figure's does; the module is Make a figure's own, loaded with the editor
    // the narrow switch at once, so no frame draws the result beside a column wider than the page; the column's own fit once loaded
    const host = el.querySelector('[data-out-edit]');
    if (host) { watchNarrowNow(host, FIGURE_PANEL_ROOM); import('../viewer/results-chart-view.mjs').then(f => { if (host.isConnected) f.fitFigurePanel(host); }, () => {}); }
    el.querySelectorAll('[data-field]').forEach(f => {
      const field = f.dataset.field;
      const text = field === 'title' || field === 'notes';
      if (text && nav.presentation) {
        f.oninput = () => setPath(d, field, field === 'title' ? f.value.replace(/[\r\n]+/g, ' ') : f.value);
      } else {
        f.onchange = () => {
          if (nav.presentation && field === 'chart.type') changeChartType(d, f.value);
          else {
            let value = text ? f.value : f.value.trim();
            if (value && f.hasAttribute('data-boolean')) value = value === 'true';
            if (value && field === 'chart.page') value = Number(value);
            setPath(d, field, value);
          }
          reflect(nav.presentation ? `[data-field="${field}"]` : null);
        };
      }
    });
    if (nav.presentation) wirePresentationEditor(el, nav.presentation, rerender);
    el.querySelectorAll('[data-kind-field]').forEach(sel => sel.onchange = () => {
      const kind = sel.value === 'figure' ? 'chart' : 'table'; if (kind === d.kind) return;
      d.kind = kind;
      if (kind === 'chart') { const cols = resultColumns(d) || []; d.chart = { type: 'bar', x: cols[0] || '' }; }
      else delete d.chart;
      delete d.exports; reflect();
    });
  }
  // Chart: drawn at the width it has, redrawn when that changes; marks answer with a card.
  const host = el.querySelector('[data-out-chart]');
  if (host) {
    const spec = nav.page === 'edit' ? nav.draft : nav.page === 'record' ? workOf(nav.id)?.record.block.spec : nav.page === 'item' ? itemOf(nav.id)?.drawn?.spec : currentSpec(entryOf(nav.id));
    const { m } = spec ? modelOf(spec) : {}; if (!m) return;
    const size = spec.chart.page || 40;
    let draw = force => {
      const w = Math.round(host.clientWidth); if (!w || (!force && w === host._w)) return; host._w = w;
      host.innerHTML = sanitizeSvg(chartSvg(m, { width: w, offset: nav.chartPage * size, page: size, style: figureTokens(null, { medium: 'screen' }) }));
      host.querySelectorAll('[data-row] > title, [data-row] title').forEach(t => t.remove());
    };
    const labelOf = id => { const p = (get().papers || []).find(x => x.id === id); return p?.label || p?.title || id; };
    wireMarkCard(host, m, { labelOf });
    const press = wireMarkPress(host, m, ({ ids, rob, domain, label }) => {
      if (rob) { ctx.openStudyResults?.('appraisal', ids[0], domain ? { domain } : undefined); return; }
      showSubset(ids, `${ids.length} ${ids.length === 1 ? 'study' : 'studies'}, ${label}`); ctx.go('library');
    });
    // every mark with studies behind it a tab stop, after each drawing
    const drawn = draw; draw = force => { drawn(force); press.focusable(); };
    fitChart = watchWidth(host, () => draw()); draw(true);
  }
}

function wirePresentationEditor(el, session, rerender) {
  const { table } = session;
  const builder = el.querySelector('#out-open-slide-builder');
  if (builder) builder.onclick = async () => {
    try {
      await loadFigure();
      if (nav.presentation !== session) return;
      session.builder ||= { fig: slideFigureCode(nav.draft.title, slideBuilderCode(get(), nav.draft)) };
      nav.page = 'figure';
      rerender();
    } catch {
      if (nav.presentation !== session) return;
      nav.errors = ['Could not open Make a figure.'];
      rerender();
    }
  };
  const mode = el.querySelector('#out-slide-mode');
  if (mode) mode.onclick = () => {
    session.showCells = !session.showCells;
    checkDraft(nav.draft);
    rerender();
    document.getElementById('out-slide-mode')?.focus({ preventScroll: true });
  };
  if (table && session.showCells) {
    el.querySelectorAll('[data-slide-heading]').forEach(input => input.oninput = () => {
      const index = Number(input.dataset.slideHeading), before = table.columns[index].trim() || `Column ${index + 1}`;
      if (nav.draft.groupRowsBy === before) nav.draft.groupRowsBy = input.value.trim() || `Column ${index + 1}`;
      table.columns[index] = input.value;
    });
    el.querySelectorAll('[data-slide-cell]').forEach(input => input.oninput = () => {
      table.rows[Number(input.dataset.slideCell)][Number(input.dataset.slideColumn)] = input.value;
    });
  }
  const file = el.querySelector('[data-slide-file]');
  if (file) {
    el.querySelector('#out-replace-slide-image').onclick = () => file.click();
    file.onchange = async () => {
      if (!file.files[0]) return;
      try {
        const image = await session.replaceImage(file.files[0]);
        if (nav.presentation !== session) return;
        Object.assign(session, image, { sourceName: image.fileName });
        nav.errors = [];
      } catch (error) {
        if (nav.presentation !== session) return;
        nav.errors = [error.message];
      }
      rerender();
      document.getElementById('out-replace-slide-image')?.focus({ preventScroll: true });
    };
  }
  const source = el.querySelector('[data-slide-source]');
  if (source) import('./presentation-sources.mjs').then(({ mountPresentationSource }) => {
    if (source.isConnected) mountPresentationSource(source, session.sourceKey);
  }, () => { source.textContent = 'Could not open the source preview.'; });
}

// what the page built from a project is let go when it closes: the memos held the project's state (heap by retainer, 15 November 2026)
onProjectClose(() => {
  closePresentationEditor();
  exportOf.clear();
  Object.assign(nav, { recipeId: null, fig: 'kind=bar', page: 'list', statsTable: null, composition: null });
  paperMemo = { s: null, version: -1, got: null, rows: null, captions: null, graph: null, out: null }; chatMemo = { version: -1, s: null, rows: [] };
  aboutMemo = { spec: null, s: null, version: -1, paper: null, file: undefined, out: null }; modelMemo = { spec: null, s: null, out: null }; shownCtx = null; figureMod?.releaseFigure();
});
