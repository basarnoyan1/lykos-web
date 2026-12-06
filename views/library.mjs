import { pick } from '../lib/file-picker.mjs';
export { pick };
import { views_registry$REGISTRY as REGISTRY } from "../boot.mjs";
import { lib_search_ranking$foldSearch as foldSearch } from "../boot.mjs";
import { lib_dates$num as num, lib_dates$plural as plural } from "../boot.mjs";
import { replaceRegions } from '../lib/local-region.mjs';
import { lib_screen$isIncluded as isIncluded, lib_screen$screeningStarted as screeningStarted, lib_screen$finalDecision as finalDecision, lib_screen$isDual as isDual } from "../boot.mjs";
import { lib_arrive$takeStudyLanding as takeStudyLanding } from "../boot.mjs";
import { SETS, setId, setName, librarySets, defaultSetId, setHolding } from '../lib/library-sets.mjs';
import { lib_model_settings$settings as settings } from "../boot.mjs";
import { libraryAccessContext, paperAccessContext } from '../lib/assist.mjs';
import { nonEnglishLanguage } from '../lib/languages.mjs';
import { ensurePaperLanguages } from '../lib/language-enrichment.mjs';
// Library: records, the collections they are filed under, and their PDFs.
//
// File import is the default path because it works on every machine — the
// Zotero local API is read-only and off until the user enables it (plan 4.7).
import { lib_menu$showMenu as showMenu } from "../boot.mjs";
// named views of the list (plan §3 C6)
import { viewMenuItems } from '../lib/saved-views.mjs';
import { lib_chat_attach_menu$askItem as askItem } from "../boot.mjs";
import { loadPdf } from '../lib/anchor.mjs';
import { openAthensDomain, openThroughOpenAthens, openQueueThroughOpenAthens, missingForInstitution } from '../lib/institution-access.mjs';
import { retrievePaper, downloadingPaper, canRetrievePaper } from '../lib/paper-download.mjs';
import { hasSavedArticle } from '../lib/article-source.mjs';
import { toRisWithDecisions, toCsvWithDecisions, formattedBibliography } from '../lib/ref-export-extra.mjs';
import { openCheck, checkOpen, closeCheck, checkPanelHtml, wireCheckPanel, checkPage } from './library-checks.mjs';
import { zoteroItems, lookupDoi, matchTitle } from '../lib/sources.mjs';
import { lib_save$saveFile as saveFile } from "../boot.mjs";
import { lib_library_records$sortRecords as sortRecords, lib_library_records$pdfFilename as pdfFilename, lib_library_records$isRegistryRecord as isRegistryRecord } from "../boot.mjs";
import { store$get as get, store$update as update, store$withSections as withSections, store$need as need, store$projectGeneration as projectGeneration, store$projects as projects, store$getVersion as getVersion } from "../boot.mjs";
import { lib_late_abstracts$whenReady as whenReady } from "../boot.mjs";
import { dropScenarioEntries, restoreScenarioEntries } from '../lib/scenarios.mjs';
import { recordOf } from '../lib/record-index.mjs';
import { emptyFilters, recordFacts, primeRecordFacts, applyFilters, filterSections, chosenSections, namedByRecords, activeCount, withoutPart, toggle, lastYears, cleanYear, describeFilters, sectionSummary, SET_SECTIONS } from '../lib/record-filters.mjs';
import { lib_html$esc as esc, lib_html$emptyState as emptyState } from "../boot.mjs";
import { lib_dialog$ask as ask, lib_dialog$confirmAsk as confirmAsk, lib_dialog$formDialog as formDialog } from "../boot.mjs";
import { toRis, toBibtex, toCsv, toCslJson, toEndnoteXml } from '../lib/bib-export.mjs';
import { lib_icons$icon as icon } from "../boot.mjs";
import { parseRecords, authorLine, authorList, familyName, studyCell, journalShort, journalDisplay } from '../lib/bib.mjs';
import { referenceDraft, startEdit, startAdd, takeReferenceSelection, referenceEditorHtml, wireReferenceEditor } from '../lib/reference-editor.mjs';
import { identify, similarity } from '../lib/pdfmeta.mjs';
import { lookupOpenAccess, oaUrl } from '../lib/open-access.mjs';
import { lib_app_settings$settingsOf as settingsOf, lib_app_settings$appValues as appValues, lib_app_settings$updateApp as updateApp } from "../boot.mjs";
import { lib_file_provenance$recordArticle as recordArticle, lib_file_provenance$syncArticle as syncArticle, lib_file_provenance$plainUrl as plainUrl } from "../boot.mjs";
import { folderFileFacts } from '../lib/file-origin.mjs';
import { lib_ui_components$formField as formField } from "../boot.mjs";
import { lib_native$inDesktop as inDesktop, lib_native$inHostedTab as inHostedTab, lib_native$openLink as openLink, lib_native$pickDownloadFolderNative as pickDownloadFolderNative, lib_native$savePdfToFolderNative as savePdfToFolderNative, lib_native$pickFolderNative as pickFolderNative, lib_native$listPdfsNative as listPdfsNative, lib_native$readFileNative as readFileNative } from "../boot.mjs";
import { runIdentification } from '../lib/identify.mjs';
import * as coll from '../lib/collections.mjs';
import { duplicateReview, resetDuplicateReview, recordsById, merge, unmerge, markDistinct, undoDistinct } from '../lib/dedup.mjs';
import { putFile, putHandle, canLink, getBytes } from '../lib/files.mjs';
import { lib_paging$pageOf as pageOf, lib_paging$pager as pager, lib_paging$wirePager as wirePager, lib_paging$PAGE_SIZE as PAGE_SIZE } from "../boot.mjs";
import { filterPapers } from '../lib/paper-search.mjs';
import { lib_search_library$libraryIndex as libraryIndex, lib_search_library$addMainRecords as addMainRecords } from "../boot.mjs";
import { importInto, importRuns } from '../lib/search-import.mjs';
import { strategyFor, strategyFile, strategyText } from '../lib/search-runs.mjs';
import { lib_projects$activeFolder as activeFolder } from "../boot.mjs";
import { lib_fsys$join as join, lib_fsys$baseName as baseName, lib_fsys$freeName as freeName } from "../boot.mjs";
import { papersDir, projectLayout } from '../lib/project-folder.mjs';
import { lib_import_watch$offers as watchOffers, lib_import_watch$settle as settleOffer, lib_import_watch$setWatchDir as setWatchDir, lib_import_watch$watchState as watchState, lib_import_watch$onOffers as onOffers } from "../boot.mjs";
import { decodeImport, encodingNote, keepRawFile } from '../lib/import-safety.mjs';
import { lib_workflow$researchType as researchType } from "../boot.mjs";
import { annotationsOf, sortAnnotations, annotationNoteText, KIND_LABEL } from '../lib/annotations.mjs';
import { addFileNote } from '../lib/file-notes.mjs';
import { loadIndex, indexStatus, startIndexing, pauseIndexing, resumeIndexing, rebuildIndex, queuePaper, onIndexChange, searchFullText, progressText } from '../lib/fulltext-index.mjs';
import { regionCanvas } from './reader-region.mjs';
import { readingMenuItems, readingPanel, wireReadingPanel } from './reading-ui.mjs';   // the reading list
import { lib_ui_actions$uiBar as uiBar, lib_ui_actions$uiList as uiList, lib_ui_actions$uiNotice as uiNotice, lib_ui_actions$uiRegion as uiRegion, lib_ui_actions$uiRow as uiRow, lib_ui_actions$uiRowEnd as uiRowEnd, lib_ui_actions$inspectorActions as inspectorActions, lib_ui_actions$regionShow as regionShow, lib_ui_actions$watchWidth as watchWidth, lib_ui_actions$menuAnchor as menuAnchor } from "../boot.mjs";
import { lib_ui_components$disclosure as disclosure, lib_ui_components$uiLink as uiLink } from "../boot.mjs";
import { duplicatesPage, pairsStack, PAIRS_PER_PAGE } from './library-pages.mjs';
import { studyPageHtml, wireStudyPage, proofPicked, proofSection, clearProofPick } from './study-page.mjs';
import { hubRow } from '../lib/papers-hub.mjs';
import { dataTable, wireDataTable, tableSpec, tableState, tableTsv } from '../lib/data-table.mjs';
import { verdictMark } from '../lib/appraisal-mark.mjs';
import { proofState } from '../lib/proof-state.mjs';
import * as bars from './library-bars.mjs';
import { batchNoticeHtml, wireBatchNotice, countOpen } from './library-retrieval.mjs';   // the download notice, Retry failed and the report

const UNDO_NOTICE_MS = 30_000;
import { undoPoint, offerUndo } from '../lib/undo-removal.mjs';
import { failureText } from '../lib/failure-text.mjs';   // a failure's cause and one step (W13, finding 4)
let undoNoticeTimer;
let compactRecords = true;

function libraryCitation(p) {
  const authors = authorLine(p.authors) || 'Authors not recorded';
  const journal = journalDisplay(journalShort(p) || p.journal) || 'Journal not recorded';
  const publication = [journal, p.year, p.volume ? `${p.volume}${p.issue ? `(${p.issue})` : ''}${p.pages ? `:${p.pages}` : ''}` : p.pages].filter(Boolean).join(', ');
  // the PDF's state is a quiet word ("PDF", "Preview available"); finding or opening it is the row's More and the selection's Download PDFs
  const pdf = bars.pdfState(p, { downloading: downloadingPaper, inDesktop: inDesktop(), canRetrieve: canRetrievePaper }).note;
  return `<button class="study lib-citation" data-open="${esc(p.id)}" title="${esc(p.title || p.label || '')}">
    <span class="study-label">${esc(p.title || p.label || 'Untitled reference')}</span>
    <span class="lib-citation-compact">${esc([authors, p.year, pdf, nonEnglishLanguage(p.language)].filter(Boolean).join(', '))}</span>
    <span class="lib-citation-authors" title="${esc(authorList(p.authors).join('; '))}">${esc(authors)}</span>
    <span class="lib-citation-publication" title="${esc(p.journal || '')}">${esc(publication)}</span>
    <span class="lib-citation-meta">${p.integrity?.notices?.length ? `<span class="status warn" role="img" aria-label="Retraction or correction notice" title="${esc(p.integrity.notices.map(n => `${n.type}: ${n.title}`).join('; '))}">${icon('warn', { size: 12 })}</span>` : ''}${nonEnglishLanguage(p.language) ? `<span class="paper-language">${esc(nonEnglishLanguage(p.language))}</span>` : ''}${pdf ? `<span class="lib-citation-pdf">${esc(pdf)}</span>` : ''}${p.doi ? `<span class="lib-citation-doi" title="DOI ${esc(p.doi)}">${esc(p.doi)}</span>` : ''}</span>
  </button>`;
}

// The included studies are the Papers hub (Lykos v1 interface plan, accepted 5 Dec 2026): a table with each stage's result in a column, sorted
// and filtered by them; a row opens the study in Details. Every other set, a subset, Find and PDF text search keep the record list.
// The included studies as a list instead (More › Show as list): row ticks, batch actions and each row's More stay one press away.
let hubList = false;
const hubAvailable = () => setId(selectedCollection) === 'auto:studies' && !subset && !fullText && !filter;
const hubShown = () => !hubList && hubAvailable();
const ROB_RANK = { High: 3, Moderate: 2, Low: 1 };
function hubHtml(m) {
  const st = get(), proofs = proofState(() => { if (host?.el?.isConnected && hubShown()) host.ctx.rerender(); });
  const rows = m.matched.map(p => ({ p, h: hubRow(st, p, proofs) }));
  const any = k => rows.some(r => r.h[k]);
  const num = (key, label, val, show = val) => ({ key, label, cls: 'num', cellCls: 'num', cell: d => (show(d) == null ? '' : esc(String(show(d)))), text: d => String(show(d) ?? ''), sort: d => val(d) });
  const columns = [
    { key: 'study', label: 'Study', cell: d => esc(d.p.label || d.p.title || d.p.id), text: d => d.p.label || d.p.title || '', sort: d => d.p.label || '' },
    ...(any('design') ? [{ key: 'design', label: 'Design', cell: d => esc(d.h.design), text: d => d.h.design, sort: d => d.h.design }] : []),
    ...(any('country') ? [{ key: 'country', label: 'Country', cell: d => esc(d.h.country), text: d => d.h.country, sort: d => d.h.country }] : []),
    ...(rows.some(r => r.h.patients) ? [num('patients', 'Patients in data', d => d.h.patients)] : []),
    num('filled', 'Values filled', d => (d.h.fields ? d.h.filled / d.h.fields : null), d => (d.h.fields ? `${d.h.filled} of ${d.h.fields}` : null)),
    ...(proofs ? [num('proven', 'Proven', d => d.h.proven)] : []),
    ...(any('rob') ? [{ key: 'rob', label: 'Risk of bias', cell: d => (d.h.rob ? `<span class="rob-verdict">${verdictMark(d.h.rob)}<span>${esc(d.h.rob)}</span></span>` : '<span class="meta">Not appraised</span>'),
      text: d => d.h.rob || 'Not appraised', sort: d => ROB_RANK[d.h.rob] ?? (d.h.rob ? 0 : null) }] : []),
    { key: 'pdf', label: 'PDF', cell: d => (d.h.pdf ? 'Yes' : '<span class="meta">No</span>'), text: d => (d.h.pdf ? 'Yes' : 'No'), sort: d => (d.h.pdf ? 1 : 0) },
  ];
  // tools: false: Columns, Copy table and Download table are on the status row and its More (library-bars.mjs statusLineSpec), one row and one More
  return dataTable({ id: 'lib-hub', label: 'Included studies', file: 'Included studies', columns, noun: 'studies', search: false, pageSize: 50, tools: false,
    rows: rows.map(r => ({ data: r, open: r.p.id, attrs: { 'data-hub-row': r.p.id, ...(r.p.id === selectedPaper ? { 'aria-current': 'true' } : {}) } })),
    onRow: id => host?.select?.(id) });
}

export const usesDocument = true;
export const meta = { title: 'Library', icon: 'library' };
export const count = (...a) => REGISTRY.library.count(...a);
export function assistContext() {
  const s = get(); const papers = s.papers || [];
  const checked = papers.filter(x => selectedIds.has(x.id));
  const p = selectedPaper ? papers.find(x => x.id === selectedPaper) : checked.length === 1 ? checked[0] : null;
  const coll = selectedCollection ? autoOf(selectedCollection)?.name || (s.collections || []).find(c => c.id === selectedCollection)?.name : '';
  return [`${libraryAccessContext(papers)}${coll ? `; collection "${coll}"` : ''}${filter ? `; filter "${filter}"` : ''}${activeCount(filtersOf()) ? `; filters: ${describeFilters(filtersOf(), chosenFor(get().papers))}` : ''}${showDuplicates ? '; duplicates shown' : ''}`,
    p ? `Record ${selectedPaper === p.id ? 'open' : 'selected'}: ${p.label} — ${p.title} (${(p.authors || []).slice(0, 3).join('; ')}${(p.authors || []).length > 3 ? ' et al.' : ''}; ${p.journal || ''} ${p.year || ''}; DOI ${p.doi || 'none'}; ${paperAccessContext(p)})${p.language ? `\nRecorded language: ${nonEnglishLanguage(p.language) || (/^en(?:glish)?$/i.test(p.language) ? 'English' : p.language)} (metadata; full-text language unverified)` : '\nRecorded language: unknown'}${p.abstract ? `\nAbstract: ${p.abstract.slice(0, 1200)}` : ''}` : checked.length ? `${num(checked.length)} records selected; no single paper in focus` : 'No record selected'].join('\n');
}

let selectedCollection = null;   // null = everything
// Collections kept by the screening decisions themselves, never stale and never edited by hand (lib/library-sets.mjs).
const autoOf = id => { const k = setId(id); return k ? { id: k, name: setName(get(), k), papers: SETS[k].papers } : null; };
// Whether the person has picked a set (or arrived at one) in this project: until then the Library opens on its default set.
let setChosen = false;
/** The set the Library opens on until the person chooses: the included studies once screening has nothing left to decide. */
function applyDefaultSet() {
  if (setChosen || !get().papers?.length) return;
  const id = defaultSetId(get());
  if (id) { selectedCollection = id; setChosen = true; }
}
let subset = null;               // { ids: Set, label } — a set opened from elsewhere (a chart bar)
/** Opens the library on a given set of records, named, until cleared. */
export function showSubset(ids, label) { subset = { ids: new Set(ids), label }; selectedCollection = null; setChosen = true; listPage = 1; }
/** Arrival from Needs attention (lib/arrive.mjs): the records a row names, as a subset whose notice the shell draws; null clears it. */
export function arrive(a) {
  if (!a) { if (subset?.arrival) { subset = null; listPage = 1; } return false; }
  if (!a.ids?.length) return false;
  subset = { ids: new Set(a.ids), label: a.text, arrival: true }; selectedCollection = null; setChosen = true; listPage = 1;
  return true;
}
export const arrived = () => !!subset?.arrival;
/**
 * The assistant's arrangement (lib/chat-tools.mjs arrange_page, through app.mjs): the search and the filters, as the person sets them in
 * the list's tools; the collection stays. `a`: { query, filters: { section: [option] }, year_from, year_to }. Answers what it set ({ said })
 * or { error } naming what is allowed. Nothing in the project changes.
 */
export function assistArrange(a = {}, inView = false) {
  if (a.read) return { error: 'Read the records with query_library' };
  const next = { ...emptyFilters(), pick: {} }, bad = [];
  // a year is four digits, as the Year fields take it (cleanYear): anything else is answered, never set as a filter that matches nothing
  for (const [arg, key] of [['year_from', 'yearFrom'], ['year_to', 'yearTo']]) {
    if (a[arg] == null || a[arg] === '') continue;
    const y = cleanYear(a[arg]);
    if (y) next[key] = y; else bad.push(`${arg} is a four-digit year`);
  }
  if (next.yearFrom && next.yearTo && next.yearFrom > next.yearTo) bad.push('year_from is not after year_to');
  for (const [sec, vals] of Object.entries(a.filters || {})) {
    const S = SET_SECTIONS.find(x => x.id === sec);
    if (!S) { bad.push(`${sec} is not a filter; filters: ${SET_SECTIONS.map(x => x.id).join(', ')}`); continue; }
    const list = [].concat(vals).map(String), ok = S.options ? list.filter(v => S.options.some(([id]) => id === v)) : list;
    if (ok.length < list.length) bad.push(`${sec}: options are ${S.options.map(o => o[0]).join(', ')}`);
    if (ok.length) next.pick[sec] = ok;
  }
  if (bad.length) return { error: bad.join('; ') };
  subset = null; selectedPaper = null; showDuplicates = false; listPage = 1;
  if (a.query != null) filter = String(a.query);
  setFilters(next);
  const fs = activeCount(next) ? describeFilters(next, chosenFor(get().papers)) : '';
  if (inView) host.ctx?.rerender?.();   // in front of the person; elsewhere the answer's Open goes there
  return { said: [filter ? `Searched for "${filter}"` : 'No search', fs ? `filtered by ${fs}` : ''].filter(Boolean).join(', ') + '.', query: filter, filters: fs, shown: !!inView };
}
/** What the shell's arrival notice goes under: the list's tools (the page's head is the title bar). */
export const arriveUnder = '#lib-region';
// Plan C3: a duplicate record is not a companion paper. These name the relation.
// Each relation reads into the record it names: "Same study as Di Silvestre 2013".
const LINK_KINDS = [['same-study', 'Same study as'], ['companion', 'Companion report of'], ['preprint', 'Preprint of'], ['correction', 'Correction of'], ['protocol', 'Protocol of'], ['registry', 'Registry entry of']];
let selectedPaper = null;
let institutionRunning = false;   // the batch through the institution runs in the Lykos browser (Fetch missing through my institution)
let importNote = '';   // what an import from the empty library found, since that screen has no status line
let showDuplicates = false;
/** What the person is looking at: the record selected in the list, if any. */
export function focus() {
  const p = selectedPaper && get().papers.find(x => x.id === selectedPaper);
  return p ? { kind: 'record', paperId: p.id, label: p.label, detail: p.title || '' } : null;
}
let duplicatePage = 1, duplicateError = '';
const duplicateSwapped = new Set();   // pairs shown the other way round: 'aId|bId'
let duplicateMergedPage = 1, duplicateDistinctPage = 1;
const duplicateHistoryOpen = { merged: false, distinct: false };
let listPage = 1, filter = '';
// Find: the list's tools row (the filter, Filters, Sort) is closed until the title bar's Find or ⌘F opens it, and open while it narrows or orders
// the list; the PDF counts of the status line stay where they are (pressing one never opens the row above them, so nothing moves under the pointer)
let findOpen = false;
let selectedIds = new Set(), selectionProject = null, selectionGeneration = -1, sortKey = '', sortDirection = 1, batch = null;
export function selection() {
  return get().papers.some(p => p.id === selectedPaper) ? selectedPaper : null;
}

// The record whose own page is open in place of the list (views/study-page.mjs), or null.
let studyPageId = null;
const studyPagePaper = () => (studyPageId ? get().papers.find(x => x.id === studyPageId) || null : null);
/** Goes to a record in the list; `what` 'page' opens its own page instead. */
export function focusPaper(id, what) {
  const s = get(), p = s.papers.find(x => x.id === id);
  if (!p) return false;
  studyPageId = what === 'page' ? id : null;
  if (proofPicked() !== studyPageId) clearProofPick();
  showDuplicates = false; closeCheck(); subset = null;
  selectedPaper = id; filter = ''; setFilters(emptyFilters()); fullText = false; ftResult = null;
  // The list goes to the record: the set it is on if that set holds it, else the first set that does (lib/library-sets.mjs); the page and the
  // row come from the list's own order when it is drawn (`landing`, listModel).
  const holds = selectedCollection === null || (autoOf(selectedCollection) ? autoOf(selectedCollection).papers(s).some(x => x.id === id) : coll.papersIn(selectedCollection).some(x => x.id === id));
  if (!holds) selectedCollection = setHolding(s, id);
  setChosen = true; landing = id; listPage = 1;
  return true;
}
/** Where the list is, for the tests: the set it shows, its page and the marked record. */
export const position = () => ({ collection: selectedCollection, page: listPage, selected: selectedPaper });
let landing = null;   // the record the list is to show: listModel finds its page and render scrolls to its row

/** Opens the duplicate review as a page of its own, in place of the list. */
export function openDuplicates() { closeCheck(); resetDuplicateReview(); showDuplicates = true; duplicatePage = 1; duplicateError = ''; duplicateSwapped.clear(); }

let host = { el: null, ctx: null };   // the page as last drawn, for the title bar's commands that act on it in place

/** A new project, or the same one reloaded: the selection, the filter and the pages start again. page() and render() both call it. */
function sync() {
  const project = projects().current;
  if (selectionProject === project && selectionGeneration === projectGeneration()) return;
  // a project opened (or reloaded) after the first: its sets start again, on the default until the person picks one
  if (selectionProject !== null) { setChosen = false; if (selectionProject !== project) { selectedCollection = null; subset = null; } }
  selectedIds.clear(); selectionProject = project; selectionGeneration = projectGeneration(); listPage = 1; filter = ''; duplicatePage = 1; duplicateMergedPage = 1; duplicateDistinctPage = 1;
}

/** The automatic collections that hold anything: [id, definition, count]. */
const autoCollections = () => librarySets(get()).map(x => [x.id, x, x.papers.length]);
async function newCollection(rerender) {
  const name = await ask('New collection', { placeholder: 'Name', confirm: 'Create' });
  if (name?.trim()) { coll.add(name.trim(), autoOf(selectedCollection) ? null : selectedCollection); rerender(); }
}
/** The title is the collection picker: All records, the automatic collections, the person's own (nested), and New collection. */
function collectionMenu(at, rerender) {
  const choose = id => () => { selectedCollection = id; setChosen = true; subset = null; listPage = 1; rerender(); };
  const flat = (nodes, trail = []) => nodes.flatMap(n => [{ label: [...trail, n.name].join(' › '), meta: num(coll.countIn(n.id)), checked: selectedCollection === n.id, run: choose(n.id) }, ...flat(n.children, [...trail, n.name])]);
  const users = flat(coll.tree());
  showMenu(at, [
    ...autoCollections().map(([id, a, n]) => ({ label: a.name, meta: num(n), checked: autoOf(selectedCollection)?.id === id, run: choose(id) })),
    { label: 'All records', meta: num(get().papers.length), checked: selectedCollection === null && !subset, run: choose(null) },
    ...(users.length ? ['-', ...users] : []),
    '-', { label: 'New collection', icon: 'plus', run: () => newCollection(rerender) }]);
}

/** Add, Check and Export: three menus, built when they open so they read the project as it is then. Export acts on the ticked records first. */
function libraryMenus(rerender) {
  const mk = (iconName, label, run) => ({ label, icon: iconName, run });
  let addAt = null, exportAt = null;   // the buttons the Add and Export menus hang from
  const items = [
    mk('import', 'Import records',
       () => pick({ accept: IMPORT_ACCEPT }, files => importRecords(files[0], rerender))),
    mk('paperclip', 'Attach PDFs',
       () => pick({ accept: '.pdf', multiple: true }, files => attachPdfs(files, rerender))),
    ...canLink() ? [mk('file', 'Link folder', () => linkFolder(rerender))] : [],
    mk('refresh', 'Duplicates', () => { openDuplicates(); rerender(); }),
    mk('search', 'Identify files', async () => { rerender('Identifying'); const t = await runIdentification({ retry: true }); rerender(`${t.fixed} identified, ${t.merged} merged, ${t.still} still unidentified`); }),
    // Crossref and PubMed notices, dated per record, on their own page (views/library-checks.mjs), which starts the check as it opens.
    mk('warn', 'Check retractions', () => { openCheck('retractions', { run: true }); rerender(); }),
    // Zotero's local API answers this computer only; a browser tab on https reads the online library instead (api.zotero.org, by the
    // person's user ID and a key that can read it, asked once and kept with the app-wide settings).
    mk('connector', 'From Zotero', async () => {
      let web = null;
      if (inHostedTab()) { web = await zoteroAccount(); if (!web) return; }
      rerender('Reading the Zotero library');
      try {
        let added = 0, start = 0, batch, known = null;
        do {
          batch = await zoteroItems({ start, web });
          // the index made once for the import and kept up as records come in (it was built again for every batch of 100)
          await withSections('scenarioPapers', () => update(st => { known ??= libraryIndex(st.papers); for (const r of batch) if (!known.find(r)) { const [rec] = addMainRecords(st, [toLibrary(r)]); known.add(rec); added++; } return st; }));   // the reducer reads the scenario records (plan §4.15)
          start += 100;
          rerender(`${Math.min(start, batch.total)} of ${batch.total} read`);
        } while (start < batch.total && start < 5000);
        rerender(`${added} records imported from Zotero`);
      } catch (err) { rerender(err.message.slice(0, 120)); }
    }),
    mk('plus', 'Enter reference', () => { startAdd({}, id => { selectedPaper = id; rerender('Reference added'); }); rerender(); host?.ctx?.openDetails?.(); }),
    ...canLink() ? [mk('folder', 'Watched folder', () => watchMenu(addAt, rerender))] : [],
    // The quality of what is in the library and of the references it will give (views/library-checks.mjs).
    mk('check', 'Check record quality', () => { openCheck('quality'); rerender(); }),
    mk('merge', 'Unify author and journal names', () => { openCheck('authors'); rerender(); }),
    mk('branch', 'Map cross-citations', () => { openCheck('citations'); rerender(); }),
    // Missing abstracts, DOIs, PMIDs, journals and years from Crossref and PubMed, shown before anything is written.
    mk('refresh', 'Fill missing details', () => fillMissing(rerender)),
    mk('undo', 'Undo filled details', () => undoFill(rerender)),
    // What changed since the last evidence baseline and the work it reaches (views/library-checks.mjs).
    mk('clock', 'Evidence changes', () => { openCheck('changes'); rerender(); }),
  ];
  // by name, not by place: Link folder and Watched folder exist only where folders can be linked, and a missing one is left out
  const named = (...labels) => labels.map(l => items.find(x => x.label === l)).filter(Boolean);
  const exportItems = [['RIS', 'ris'], ['BibTeX', 'bib'], ['CSV', 'csv'], ['CSL-JSON', 'json'], ['EndNote XML', 'xml']]
    .map(([label, format]) => mk('export', label, () => exportRecords(format, rerender)));
  // Records with their screening decisions, labels and notes, and a formatted reference list (lib/ref-export-extra.mjs).
  exportItems.push(
    mk('export', 'RIS with decisions', async () => { try { const ready = whenReady(); if (ready) await ready; } catch (err) { rerender(err.message); return; } saveFile(toRisWithDecisions(get().papers, get()), 'lykos-library-decisions.ris', 'text/plain'); rerender(`${num(get().papers.length)} records exported`); }),
    mk('export', 'CSV with decisions', async () => { try { const ready = whenReady(); if (ready) await ready; } catch (err) { rerender(err.message); return; } saveFile(toCsvWithDecisions(get().papers, get()), 'lykos-library-decisions.csv', 'text/csv'); rerender(`${num(get().papers.length)} records exported`); }),
    mk('copy', 'Copy reference list', () => showMenu(exportAt, [['vancouver', 'Vancouver'], ['ama', 'AMA'], ['lancet', 'The Lancet'], ['apa', 'APA'], ['harvard', 'Harvard']].map(([style, label]) => ({ label, run: async () => {
      const text = formattedBibliography(get().papers, style, { format: 'text' });
      try { await navigator.clipboard.writeText(text); rerender(`${num(get().papers.length)} references copied, ${label}`); } catch { saveFile(text, `references-${style}.txt`, 'text/plain'); }
    } })))),
  );
  const exportSelection = a => {
    const chosen = get().papers.filter(p => selectedIds.has(p.id));
    if (!chosen.length) return [];
    const one = ([fmt, label]) => ({ label, icon: 'download', run: async () => { try { const ready = whenReady(); if (ready) await ready; } catch (err) { rerender(err.message); return; } saveFile(fmt === 'ris' ? toRis(chosen) : fmt === 'bib' ? toBibtex(chosen) : toCsv(chosen), `lykos-selection.${fmt}`, 'text/plain'); rerender(`${num(chosen.length)} records exported`); } });
    return [{ heading: `${num(chosen.length)} selected` }, ...[['ris', 'RIS'], ['bib', 'BibTeX'], ['csv', 'CSV']].map(one), '-', { heading: 'All records' }];
  };
  return {
    'lib-menu-add': a => { addAt = menuAnchor(a); showMenu(addAt, named('Enter reference', 'Import records', 'From Zotero', 'Attach PDFs', 'Link folder', ...(activeFolder() ? ['Watched folder'] : []))); },
    'lib-menu-check': a => showMenu(menuAnchor(a), [
      ...named('Duplicates'),
      { label: 'Record quality', icon: 'check', submenu: named('Check record quality', 'Unify author and journal names') },
      { label: 'Metadata', icon: 'refresh', submenu: named('Fill missing details', ...((get().enrichLog || []).some(e => !e.undoneAt) ? ['Undo filled details'] : []), 'Check retractions', 'Identify files') },
      ...named('Map cross-citations'),
      ...named('Evidence changes'),
      ...(get().libraryTrash?.length ? [{ label: 'Undo removal', icon: 'undo', run: () => undoRemoval({ rerender, refreshCounts: () => {} }) }] : []),
    ]),
    'lib-menu-export': a => { exportAt = menuAnchor(a); showMenu(exportAt, [...exportSelection(a), ...exportItems]); },
  };
}

/**
 * The title bar (lib/topbar.mjs): the collection as a picker with its count, Add, Check and Export, and one More with the collection's
 * commands and the list's. A check or the duplicate review is a page of its own: Back to Library, its name and its commands.
 */
export function page(rerender) {
  sync(); applyDefaultSet();
  // a study opened from elsewhere lands on its record; its own page, when that is what was asked for, stays open (5 Dec 2026: "Open study
  // page" set the page, then the Details' landing focused the same record again and closed it, leaving the whole list)
  { const opened = takeStudyLanding(); if (opened) focusPaper(opened, opened === studyPageId ? 'page' : undefined); }
  if (checkOpen()) showDuplicates = false;
  const back = { label: 'Back to Library', run: () => { closeCheck(); showDuplicates = false; studyPageId = null; clearProofPick(); rerender(); } };
  if (checkOpen()) return { ...checkPage(rerender), back };
  { const sp = !showDuplicates && studyPagePaper(); if (sp) return { title: sp.label || sp.title || 'Study', back, actions: [] }; }
  if (showDuplicates) return { title: 'Duplicates', back, actions: [] };
  const model = barModel(listModel());
  const current = coll.collections().find(c => c.id === selectedCollection);
  const spec = bars.pageSpec(model, { ...libraryMenus(rerender),
    pick: a => collectionMenu(a, rerender),
    'lib-coll-new': () => newCollection(rerender),
    'rename-coll': async () => { const name = await ask('Rename collection', { value: current.name }); if (name?.trim()) { coll.rename(current.id, name.trim()); rerender(); } },
    'del-coll': async () => {
      const n = coll.papersIn(current.id).length;
      const point = undoPoint(), id = current.id;
      coll.remove(current.id); selectedCollection = null; rerender();
      offerUndo(point, `Deleted ${current.name}${n ? `; its ${plural(n, 'record')} stay in the library` : ''}`, () => { selectedCollection = id; rerender(); });
    },
    'lib-views': a => showMenu(menuAnchor(a), viewMenuItems('library', { current: libraryView(), apply: applyLibraryView,
      ask: (title, value) => ask(title, { value, placeholder: 'Name', confirm: 'Save' }), done: () => rerender() }), { align: 'end', minWidth: 200 }),
    'lib-select-page': () => { listed.shown.forEach(p => selectedIds.add(p.id)); if (host.el?.isConnected) syncSelection(host.el); },
    'lib-density': () => { compactRecords = !compactRecords; rerender(); },
  });
  return spec;   // Find is the filter row's (statusLineSpec), not the title bar's
}


// The records list, as a model and as markup, so the filter can redraw the
// rows and pager in place instead of the whole view on every keystroke.
let listed = { matched: [], shown: [] };
const scopeOf = papers => {
  if (subset) return papers.filter(p => subset.ids.has(p.id));
  const auto = autoOf(selectedCollection);
  if (auto) { const ids = new Set(auto.papers(get()).map(p => p.id)); return papers.filter(p => ids.has(p.id)); }
  return selectedCollection ? coll.papersIn(selectedCollection) : papers;
};
// Each stage of the list is kept while nothing it reads has changed (the project is edited in place behind its version, so the version is
// in every key): a PDF tab press on 30,208 records filtered, counted and named the Filters' sections over all of them again, 130 to 700 ms
// in WebKit (2 Nov 2026). Now the records in scope and the text match are kept; the other filters' result is split once into the three PDF
// states, so a tab is one of those lists, and its counts are their lengths.
const same = (a, b) => !!a && a.length === b.length && a.every((k, i) => k === b[i]);
let foundCache = null, partsCache = null, sortCache = null, registryCache = null;
function foundOf(papers) {
  const key = [getVersion(), projects().current, papers, selectedCollection, subset, filter, fullText, ftResult];
  if (same(foundCache?.key, key)) return foundCache.value;
  const inScope = scopeOf(papers);
  // With Full text on, the box searches the PDFs' text (lib/fulltext-index.mjs) instead of the records.
  const found = fullText ? (filter.trim() ? (ftResult ? inScope.filter(p => ftResult.results.has(p.id)) : []) : inScope) : filterPapers(inScope, filter);
  foundCache = { key, value: { inScope, found } };
  return foundCache.value;
}
/** `found` narrowed by every filter but the pdf one (`rest`), and that split by PDF state in list order, as availabilityCounts names them. */
function partsOf(found, rest, facts) {
  const key = [getVersion(), projects().current, found, JSON.stringify(rest), facts];
  if (same(partsCache?.key, key)) return partsCache.value;
  const base = facts ? applyFilters(found, rest, facts) : found, parts = { base, ...bars.pdfParts(base) };
  partsCache = { key, value: parts };
  return parts;
}
function sortedOf(list) {
  if (!sortKey) return list;
  const key = [getVersion(), list, sortKey, sortDirection];
  if (!same(sortCache?.key, key)) sortCache = { key, value: sortRecords(list, sortKey, sortDirection) };
  return sortCache.value;
}
function listModel(papers = get().papers) {
  const { inScope, found } = foundOf(papers), fs = filtersOf();
  // Record facts only when a filter needs them: with none set, or only a PDF tab pressed, opening the Library or pressing a tab does not
  // work out every record's facts and duplicate candidates.
  const rest = fs.pick?.pdf?.length ? withoutPart(fs, 'pdf') : fs, shortcut = bars.shortcutOf(fs);
  const parts = partsOf(found, rest, activeCount(rest) ? factsFor(papers) : null);
  const filtered = !fs.pick?.pdf?.length ? parts.base : shortcut ? parts[shortcut] : applyFilters(found, fs, factsFor(papers));
  const matched = sortedOf(filtered);
  if (landing) { const i = matched.findIndex(p => p.id === landing); if (i >= 0) listPage = Math.floor(i / PAGE_SIZE) + 1; }
  const view = pageOf(matched, listPage);
  listPage = view.page;
  listed = { matched, shown: view.items };
  // the PDF counts ignore the pdf filter, so pressing one never zeroes the others
  const availability = { available: parts.available.length, unresolved: parts.unresolved.length, registry: parts.registry.length, unchecked: parts.unchecked.length };
  return { inScope, matched, view, shown: view.items, availability, registry: hasRegistry(papers) };
}
/** Whether the library holds a register's entry, so the PDF switch has its Registry part (library-bars.mjs statusLineSpec); once per change. */
function hasRegistry(papers) {
  const key = [getVersion(), projects().current, papers];
  if (!same(registryCache?.key, key)) registryCache = { key, value: papers.some(isRegistryRecord) };
  return registryCache.value;
}
/** Whether the tools row is drawn: Find opened it, or it narrows (text, Filters other than a PDF count, PDF text) or orders the list. */
function finding(model) {
  const fs = filtersOf(), others = activeCount(fs) - (bars.shortcutOf(fs) ? 1 : 0);
  return findOpen || !!filter || others > 0 || fullText || (model.sortId || '') !== '';
}
function openFind(ctx) { findOpen = true; ctx.rerender(); document.querySelector('#lib-filter')?.focus(); }
/** Find pressed again: the row closes and lets go of what it narrowed or ordered, so the list is as it was. */
function closeFind(el, ctx) {
  findOpen = false; sortKey = ''; sortDirection = 1;
  if (el?.isConnected) clearFilters(el, ctx, { text: true }); else { filter = ''; setFilters(emptyFilters()); fullText = false; ftResult = null; }
  ctx.rerender();
}
/** ⌘F (app.mjs findInView): opens the row and puts the caret in its filter; false on the check and duplicates pages. */
export function find() {
  if (!host.ctx || checkOpen() || showDuplicates) return false;
  if (finding(barModel(listModel()))) document.querySelector('#lib-filter')?.focus(); else openFind(host.ctx);
  return true;
}
/** What the bar declarations in library-bars.mjs read: plain values from this view's state. */
function barModel(m) {
  const fs = filtersOf(), narrowed = !!(filter || activeCount(fs)), shortcut = bars.shortcutOf(fs);
  const current = coll.collections().find(c => c.id === selectedCollection), auto = autoOf(selectedCollection);
  return { canDownload: !inHostedTab(), canInstitution: inDesktop() && !!openAthensDomain(appValues().openathensDomain), institutionRunning, collectionName: current ? current.name : auto ? auto.name : 'All records', isUserCollection: !!current,
    matched: m.matched.length, inScope: m.inScope.length, narrowed, compact: compactRecords,
    filter, fullText, sortId: bars.sortIdOf(sortKey, sortDirection), filtersActive: activeCount(fs) > 0, popOpen: !!filtersPop,
    selectedCount: selectedIds.size, hasCollections: coll.collections().length > 0, batchRunning: !!batch?.running,
    availability: m.availability, registry: m.registry, shortcut, hubAvailable: hubAvailable(), hubShown: hubShown(), hubList, summary: bars.summaryText(fs, activeCount(fs) ? chosenFor(get().papers) : [], fullText, shortcut), hasScope: m.inScope.length > 0,
    finding: findOpen || !!filter || activeCount(fs) - (shortcut ? 1 : 0) > 0 || fullText || bars.sortIdOf(sortKey, sortDirection) !== '' };
}
/** What a saved view of the Library holds: the collection, the filter text, the Filters and the sort (research tools review row 1). */
const libraryView = () => ({ collection: selectedCollection, filter, filters: filtersOf(), sort: bars.sortIdOf(sortKey, sortDirection) });
function applyLibraryView(v) {
  selectedCollection = v.collection && (coll.collections().some(c => c.id === v.collection) || autoOf(v.collection)) ? setId(v.collection) || v.collection : null; setChosen = true;
  subset = null; filter = String(v.filter || ''); setFilters(v.filters && typeof v.filters === 'object' ? structuredClone(v.filters) : emptyFilters());
  const s = bars.sortOf(v.sort || ''); sortKey = s.key; sortDirection = s.direction; listPage = 1; findOpen = true;
}
const rowModel = () => ({ selectedIds, selectedPaper, citation: libraryCitation, inDesktop: inDesktop(), canRetrieve: canRetrievePaper, downloading: downloadingPaper,
  hits: p => fullText && ftResult?.results.get(p.id) ? ftHitsHtml(p.id, ftResult.results.get(p.id)) : '' });
function emptyList(m) {
  if (!m.inScope.length) return emptyState({ icon: 'file', title: 'Nothing filed here', size: 'inline' });
  return emptyState({ icon: 'search', title: fullText ? 'No PDF text matches' : 'No records match', actions: [{ id: 'lib-empty-clear', label: 'Clear filters' }], size: 'inline' });
}
const listHtml = m => { const row = rowModel(); return uiList({ id: 'lib-rows', label: 'Records', reveal: true, rows: m.shown.map((p, i) => bars.rowHtml(p, i, row)), empty: m.shown.length ? '' : emptyList(m) }); };
const pagerHtml = m => pager({ id: 'lib-pager', page: m.view.page, pages: m.view.pages, total: m.matched.length });

// ---- full text (lib/fulltext-index.mjs) --------------------------------------------
let fullText = false, ftResult = null, ftSeq = 0, ftSub = null;
const FULLTEXT_DELAY = 250;
function ftHitsHtml(id, r) {
  return `<div class="lib-ft-hits"><span class="meta">${r.count} match${r.count === 1 ? '' : 'es'}</span>${r.snippets.map(sn =>
    `<button class="lib-ft-snippet" data-ft-open="${esc(id)}" data-ft-page="${sn.page}" data-ft-quote="${esc(sn.quote)}" data-ft-nth="${sn.nth || 0}"><span class="lib-ft-page">p. ${sn.page}</span><span class="lib-ft-text">${esc(sn.before)}<mark>${esc(sn.quote)}</mark>${esc(sn.after)}</span></button>`).join('')}</div>`;
}
function ftProgress() {
  const st = indexStatus(get().papers);
  return { st, text: progressText(st) };
}
/** The PDF text index as a notice: progress left, Pause or Resume and Rebuild right. */
function ftNoticeHtml() {
  const { st, text } = ftProgress();
  return uiNotice({ id: 'lib-ft', label: 'PDF text index', text: text || 'PDF text index',
    actions: [...(st.running || st.paused ? [{ id: 'lib-ft-pause', label: st.paused ? 'Resume' : 'Pause', labels: ['Pause', 'Resume'], dynamic: true }] : []),
      ...(st.total ? [{ id: 'lib-ft-rebuild', label: 'Rebuild index' }] : [])] });
}
/** Runs the query over the indexed PDFs of the records in scope, then redraws the rows. */
async function runFullText(el, ctx) {
  const mine = ++ftSeq, q = filter;
  if (!q.trim()) { ftResult = null; if (el.isConnected) redrawRows(el, ctx); return; }
  const r = await searchFullText(q, scopeOf(get().papers)).catch(() => null);
  if (mine !== ftSeq || !el.isConnected) return;
  ftResult = r ? { query: q, results: r.results, searched: r.searched } : null;
  redrawRows(el, ctx);
}
function wireFtStatus(el) {
  el.querySelector('#lib-ft-pause')?.addEventListener('click', () => { if (indexStatus(get().papers).paused) resumeIndexing().catch(() => {}); else pauseIndexing(); });
  el.querySelector('#lib-ft-rebuild')?.addEventListener('click', () => { rebuildIndex().catch(() => {}); });
}
function wireFullText(el, ctx) {
  wireFtStatus(el);
  if (!fullText) return;
  if (!ftResult && filter.trim()) queueMicrotask(() => runFullText(el, ctx));
  loadIndex().then(() => startIndexing()).catch(() => {});
  // The progress line follows the indexer in place; a finished run refreshes the results.
  ftSub?.();
  let wasRunning = indexStatus(get().papers).running;
  ftSub = onIndexChange(() => {
    const line = el.querySelector('#lib-ft');
    if (!line || !el.isConnected) { ftSub?.(); ftSub = null; return; }
    const { st } = ftProgress();
    const focused = document.activeElement?.id;
    line.replaceWith(fromHtml(ftNoticeHtml()));
    wireFtStatus(el);
    if (focused?.startsWith('lib-ft-')) (el.querySelector(`#${focused}`) || el.querySelector('#lib-ft-rebuild'))?.focus({ preventScroll: true });
    if (wasRunning && !st.running && filter.trim()) runFullText(el, ctx);
    wasRunning = st.running;
  });
}

const SEARCH_DELAY = 120;
let filterTimer = 0;

/** Redraws the count, the status line, the rows and the pager for the current filter; the bars and the rest of the view stay. */
function redrawRows(el, ctx) {
  const panel = el.querySelector('.lib-list');
  const rows = panel?.querySelector('#lib-rows');
  if (!rows) { ctx.rerender(); return; }
  const m = listModel(), model = barModel(m);
  const set = (sel, text) => { const x = panel.querySelector(sel); if (x) x.textContent = text; };
  ctx.status?.({ text: model.narrowed ? bars.countText(model) : '', ch: 16, reserve: true });   // the title bar's count (pageSpec's slot: "30,010 of 30,208" threw at 14) in its reserved slot, only while narrowed
  set('#lib-select-results', bars.selectAllText(model));
  const pressed = panel.querySelector('#lib-filters');
  if (pressed) pressed.setAttribute('aria-pressed', String(model.filtersActive || fullText));
  const status = panel.querySelector('#lib-status');
  if (status) {
    const held = status.contains(document.activeElement) ? document.activeElement.id : '';
    status.replaceWith(fromHtml(bars.statusLineHtml(model)));
    wireStatus(panel, el, ctx);
    const back = held && panel.querySelector(`#${held}`);
    if (held) (back && !back.hidden ? back : panel.querySelector('#lib-filters'))?.focus({ preventScroll: true });
  }
  rows.replaceWith(fromHtml(listHtml(m)));
  const pages = pagerHtml(m), old = panel.querySelector('#lib-pager');
  if (old && pages) old.replaceWith(fromHtml(pages));
  else if (old) old.remove();
  else if (pages) panel.querySelector('#lib-rows').after(fromHtml(pages));
  wireRows(panel, el, ctx);
}
function fromHtml(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

// ---- library filters --------------------------------------------------------
// The Filters popover and the status line that says what narrows the list. The
// logic lives in lib/record-filters.mjs; this is the surface. State is kept
// per project for the session.
const filtersByProject = new Map();
const filtersOf = () => filtersByProject.get(projects().current) || emptyFilters();
const setFilters = next => { filtersByProject.set(projects().current, next); };
let factsCache = { version: -1, project: null, papers: null, facts: null };
/** Record facts, recomputed only when the project changes. */
function factsFor(papers) {
  const version = getVersion(), project = projects().current;
  // Under blind dual screening the Labels filter shows the reviewer's own labels only.
  const labelsBy = isDual(get()) ? (settings().reviewerInitials || settings().reviewerName || '') : '';
  if (factsCache.version !== version || factsCache.project !== project || factsCache.papers !== papers || factsCache.labelsBy !== labelsBy)
    factsCache = { version, project, papers, labelsBy, facts: recordFacts(papers, get(), { labelsBy }) };
  return factsCache.facts;
}
// One press of a PDF segment asks for the sections twice (the bar, the status line): kept while nothing they read has changed
let sectionsCache = null;
const sectionsFor = papers => {
  const key = [getVersion(), projects().current, papers, filtersOf(), selectedCollection, subset];
  if (sectionsCache && sectionsCache.key.every((k, i) => k === key[i])) return sectionsCache.value;
  const value = filterSections(papers, scopeOf(papers), filtersOf(), factsFor(papers), get());
  sectionsCache = { key, value }; return value;
};
/** The picked filters' names for the status line and the assistant (record-filters chosenSections): no counts, and the facts only when a
 *  picked section takes its names from the records (a PDF tab press named every section with its counts, 170 ms at 30,208 records). */
const chosenFor = papers => {
  const fs = filtersOf(), byRecords = Object.keys(fs.pick || {}).some(id => fs.pick[id]?.length && namedByRecords(id));
  return chosenSections(papers, fs, byRecords ? factsFor(papers) : null, get());
};
/** The first filter press works out every record's facts (half a second at 26,000 records). While the Library sits idle each record's own part
 * is worked out a slice at a time (WebKit has no requestIdleCallback: done in one task, it held the frame after the page was drawn 715 ms at
 * 30,210 records, 1 Nov 2026); the rest, the duplicate candidates over all of them, when the pointer or focus reaches Filters. */
const WARM_SLICE = 1500;
let warming = null;
export function warmFacts() {
  const papers = get().papers || [];
  if (papers.length < 2000 || warming === papers || factsCache.papers === papers && factsCache.version === getVersion()) return;
  warming = papers;
  const idle = globalThis.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 4000 }) : f => setTimeout(f, 60);
  const step = from => idle(() => {
    if (warming !== papers || get().papers !== papers) { if (warming === papers) warming = null; return; }
    primeRecordFacts(papers, from, from + WARM_SLICE);
    if (from + WARM_SLICE < papers.length) step(from + WARM_SLICE); else warming = null;
  });
  step(0);
}
/** The facts at once, before Filters is pressed (pointer or focus on the button). */
const factsSoon = () => { const papers = get().papers || []; if (papers.length >= 2000) setTimeout(() => { if (get().papers === papers) factsFor(papers); }, 0); };

let filtersPop = null, popAnchor = null, popView = null, popTimer = 0;
function closeFilters({ focus = false } = {}) {
  if (!filtersPop) return;
  filtersPop.remove(); filtersPop = null; fpPage = null;
  document.removeEventListener('pointerdown', onPopOutside, true);
  document.removeEventListener('keydown', onPopKey, true);
  document.removeEventListener('scroll', onPopScroll, true);
  removeEventListener('resize', onPopResize);
  popAnchor?.setAttribute('aria-expanded', 'false');
  if (focus && popAnchor?.isConnected) popAnchor.focus({ preventScroll: true });
  popAnchor = null;
}
function onPopOutside(e) {
  if (!filtersPop || filtersPop.contains(e.target) || popAnchor?.contains(e.target)) return;
  closeFilters();
}
// Esc goes back from a section, then closes the panel, wherever focus is (a control that disables itself leaves focus on the page).
function onPopKey(e) { if (e.key === 'Escape' && filtersPop) { e.preventDefault(); e.stopPropagation(); if (fpPage) showList(); else closeFilters({ focus: true }); } }
function onPopScroll(e) { if (filtersPop && !filtersPop.contains(e.target)) closeFilters(); }
function onPopResize() { closeFilters(); }
function placeFilters() {
  if (!filtersPop || !popAnchor?.isConnected) { closeFilters(); return; }
  const r = popAnchor.getBoundingClientRect(), w = filtersPop.offsetWidth;
  // Under the button, starting at its left edge; ending at its right edge when that would run off the window.
  const left = Math.max(8, r.left + w <= innerWidth - 8 ? r.left : r.right - w);
  // Below the button when it fits there, else above it; when neither side
  // holds it, as high as the window allows, capped at the window's height
  // with the panel as its only scroller (a narrow window stacks the Library).
  const below = innerHeight - r.bottom - 12, above = r.top - 12, h = filtersPop.scrollHeight + filtersPop.offsetHeight - filtersPop.clientHeight;   // content and border
  filtersPop.style.setProperty('left', `${left}px`);
  filtersPop.style.removeProperty('bottom');
  if (h <= below || below >= above && below >= 360) {
    filtersPop.style.setProperty('top', `${r.bottom + 4}px`); filtersPop.style.setProperty('max-height', `${Math.max(200, below)}px`);
  } else if (h <= above) {
    // held by the edge next to the button, so a list that shrinks as it is searched stays attached
    filtersPop.style.removeProperty('top'); filtersPop.style.setProperty('bottom', `${innerHeight - r.top + 4}px`); filtersPop.style.setProperty('max-height', `${above}px`);
  } else {
    const top = Math.max(8, Math.min(r.bottom + 4, innerHeight - h - 8));
    filtersPop.style.setProperty('top', `${top}px`); filtersPop.style.setProperty('max-height', `${innerHeight - top - 8}px`);
  }
}

const PICKS_SHOWN = 5;
const pickPages = new Map();   // section id -> page of its searched list, while the popover is open
const foldText = foldSearch;   // accents, ı and İ do not matter
const optHtml = (sec, o, chosen) => `<label class="lib-fp-opt"><input type="checkbox" data-fp-set="${esc(sec.id)}" value="${esc(o.id)}"${chosen.has(o.id) ? ' checked' : ''}><span class="lib-fp-name">${esc(o.label)}</span><span class="lib-fp-n" data-fp-count="${esc(`${sec.id}:${o.id}`)}">${o.count}</span></label>`;
/** A searchable list, paged: the chosen names on every page, then the most used that match what is typed. */
// an option's label folded once (the author search folded every name on each keystroke)
const foldedLabels = new Map();
const foldedLabel = l => { let f = foldedLabels.get(l); if (f == null) { if (foldedLabels.size > 100000) foldedLabels.clear(); foldedLabels.set(l, f = foldText(l)); } return f; };
function picksHtml(sec, query) {
  const chosen = new Set(filtersOf().pick?.[sec.id] || []), q = foldText(query).trim();
  const matches = sec.options.filter(o => !chosen.has(o.id) && (!q || foldedLabel(o.label).includes(q)));
  const pages = Math.max(1, Math.ceil(matches.length / PICKS_SHOWN));
  const page = Math.min(pickPages.get(sec.id) || 0, pages - 1), from = page * PICKS_SHOWN;
  const shown = [...sec.options.filter(o => chosen.has(o.id)), ...matches.slice(from, from + PICKS_SHOWN)];
  const noun = esc(sec.label.toLowerCase());
  const pager = pages > 1 ? uiBar({ kind: 'strip', label: `${sec.label} pages`, cls: 'lib-fp-pager', status: { text: `${num(from + 1)}–${num(Math.min(from + PICKS_SHOWN, matches.length))} of ${num(matches.length)}`, ch: 20 },
    actions: [{ id: `lib-fp-prev-${sec.id}`, label: `Previous ${noun}s`, icon: 'chevron-left', disabled: !page, attrs: { 'data-fp-page': sec.id, 'data-step': -1 } },
      { id: `lib-fp-next-${sec.id}`, label: `Next ${noun}s`, icon: 'chevron-right', disabled: page >= pages - 1, attrs: { 'data-fp-page': sec.id, 'data-step': 1 } }] }) : '';
  return `${shown.map(o => optHtml(sec, o, chosen)).join('')}${!shown.length ? '<span class="lib-fp-none">No match</span>' : ''}${pager}`;
}

// Drill-down, as system settings do: a list page with one short row per
// section (its label, what it is set to, a chevron), grouped as the record,
// its content and the review; a row opens a page holding only that section's
// controls, with a way back. The panel stays short whatever the library holds.
const FP_GROUPS = [['year', 'author', 'author-text', 'journal', 'journal-text', 'language', 'source'], ['pdf', 'abstract', 'notes', 'duplicates', 'collection'], ['ta', 'ft', 'included', 'label', 'extraction']];
let fpPage = null;    // the section on show, or null for the list
let fpFocus = null;   // the row to focus when the list comes back
function secBody(sec) {
  const state = filtersOf();
  if (sec.kind === 'range') return uiBar({ kind: 'tools', label: 'Years', id: 'lib-fp-years',
    filters: [{ type: 'field', id: 'lib-fp-year-from', label: 'Year from', value: state.yearFrom, placeholder: String(sec.min ?? 'From'), maxlength: 4, width: { ch: 6 }, attrs: { inputmode: 'numeric', 'data-fp-year': 'from' } },
      { type: 'field', id: 'lib-fp-year-to', label: 'Year to', value: state.yearTo, placeholder: String(sec.max ?? 'To'), maxlength: 4, width: { ch: 6 }, attrs: { inputmode: 'numeric', 'data-fp-year': 'to' } }],
    actions: [{ id: 'lib-fp-last-5', label: 'Last 5 years', attrs: { 'data-fp-last': 5 } }, { id: 'lib-fp-last-10', label: 'Last 10 years', attrs: { 'data-fp-last': 10 } }] });
  if (sec.kind === 'text') return `<input type="text" class="lib-fp-text" data-fp-text="${sec.key}" value="${esc(state[sec.key])}" aria-label="${esc(sec.label)}">`;
  if (sec.kind === 'search') return `<input type="search" class="lib-fp-find" data-fp-find="${esc(sec.id)}" placeholder="Search ${num(sec.options.length)} ${sec.id === 'author' ? (sec.options.length === 1 ? 'author' : 'authors') : (sec.options.length === 1 ? 'journal' : 'journals')}" aria-label="Search ${esc(sec.label.toLowerCase())}"><div class="lib-fp-picks" data-fp-picks="${esc(sec.id)}">${picksHtml(sec, '')}</div>`;
  return `<div class="lib-fp-opts">${sec.options.map(o => optHtml(sec, o, new Set(state.pick?.[sec.id] || []))).join('')}</div>`;
}
function listPageHtml(sections) {
  const byId = new Map(sections.map(x => [x.id, x]));
  const row = sec => { const sum = sectionSummary(sec, filtersOf());
    return `<button class="lib-fp-item" data-fp-open="${esc(sec.id)}"><span class="lib-fp-label">${esc(sec.label)}</span><span class="lib-fp-sum${sum.active ? ' set' : ''}" data-fp-sum="${esc(sec.id)}">${esc(sum.text)}</span>${icon('chevron-right', { size: 12 })}</button>`; };
  const known = new Set(FP_GROUPS.flat());
  const groups = FP_GROUPS.map(ids => ids.map(id => byId.get(id)).filter(Boolean));
  groups[0].push(...sections.filter(x => !known.has(x.id)));
  return `${uiBar({ kind: 'head', label: 'Filters', id: 'lib-fp-head', cls: 'lib-fp-head', lead: { title: 'Filters', level: 'h2' },
      actions: [{ id: 'lib-fp-clear', label: 'Clear all', role: 'quiet', disabled: !(activeCount(filtersOf()) || fullText) }, { id: 'lib-fp-close', label: 'Close', icon: 'close', role: 'quiet', iconOnly: true }] })}
    <div class="lib-fp-body lib-fp-list"><div class="lib-fp-group"><label class="lib-fp-opt lib-fp-search-mode"><input type="checkbox" id="lib-fulltext"${fullText ? ' checked' : ''}><span class="lib-fp-name">Search within PDF text</span></label></div>${groups.filter(g => g.length).map(g => `<div class="lib-fp-group" role="group">${g.map(row).join('')}</div>`).join('')}</div>`;
}
function sectionPageHtml(sec) {
  const on = sectionSummary(sec, filtersOf()).active;
  return `${uiBar({ kind: 'head', label: sec.label, id: 'lib-fp-head', cls: 'lib-fp-head', lead: { title: sec.label, level: 'h2', id: 'lib-fp-title', back: { id: 'lib-fp-back', label: 'Back to filters' } },
      actions: [{ id: 'lib-fp-sec-clear', label: 'Clear', role: 'quiet', disabled: !on }, { id: 'lib-fp-close', label: 'Close', icon: 'close', role: 'quiet', iconOnly: true }] })}
    <div class="lib-fp-body lib-fp-page" role="group" aria-labelledby="lib-fp-title">${secBody(sec)}</div>`;
}

/** Applies a changed filter: rows, count, status line, the Filters button and the popover's counts. */
function refreshFiltered(el, ctx) {
  listPage = 1;
  redrawRows(el, ctx);
  if (!el.querySelector('.lib-list')) return;
  if (filtersPop) {
    const papers = get().papers, counts = new Map();
    for (const sec of sectionsFor(papers)) {
      // each row's summary, heavier with a quiet underline while it narrows the list
      const sum = filtersPop.querySelector(`[data-fp-sum="${CSS.escape(sec.id)}"]`), st = sectionSummary(sec, filtersOf());
      if (sum) { sum.textContent = st.text; sum.classList.toggle('set', st.active); }
      if (sec.id === fpPage) { const c = filtersPop.querySelector('#lib-fp-sec-clear'); if (c) c.disabled = !st.active; }
      for (const o of sec.options || []) counts.set(`${sec.id}:${o.id}`, String(o.count));
    }
    // the counts drawn (a page of options), each looked up: a query per option of every section was tens of thousands of failed lookups (authors)
    for (const n of filtersPop.querySelectorAll('[data-fp-count]')) { const c = counts.get(n.dataset.fpCount); if (c != null && n.textContent !== c) n.textContent = c; }
    const clear = filtersPop.querySelector('#lib-fp-clear');
    if (clear) clear.disabled = !activeCount(filtersOf()) && !fullText;
  }
}

/** Clears the filters (and the PDF text mode, which re-renders the view); `text` also empties the search box. */
function clearFilters(el, ctx, { text = false } = {}) {
  setFilters(emptyFilters());
  if (text) { filter = ''; const box = el.querySelector('#lib-filter'); if (box) box.value = ''; }
  closeFilters();
  if (fullText) { fullText = false; ftResult = null; ftSeq++; ctx.rerender(); return; }
  if (text) ftResult = null;
  refreshFiltered(el, ctx);
}
/** The PDF switch: All and the three PDF states narrow the list; Clear removes whatever narrows it. */
function wireStatus(scope, el, ctx) {
  for (const key of Object.keys(bars.PDF_SHORTCUTS)) {
    const b = scope.querySelector(`#lib-pdf-${key}`);
    if (b) b.onclick = () => { setFilters(bars.pressShortcut(filtersOf(), key)); closeFilters(); refreshFiltered(el, ctx); };
  }
  const all = scope.querySelector('#lib-pdf-all');
  if (all) all.onclick = () => { setFilters(withoutPart(filtersOf(), 'pdf')); closeFilters(); refreshFiltered(el, ctx); };
  const clear = scope.querySelector('#lib-filters-clear');
  if (clear) clear.onclick = () => clearFilters(el, ctx);
  // Find is the filter row's (Component review 2026-10-21, item 2): it opens the search row above, and pressed again closes it
  // Fetch missing through my institution (31 Oct 2026): the included records, their linked reports and the undecided full texts with a DOI
  // and no PDF, opened one after another through OpenAthens in the Lykos browser; each PDF saved there that matches is attached and the next
  // opens (lib/institution-access.mjs). A shell does the same in Safari without a click per record: lykos-papers fetch-institution.
  const hubCols = scope.querySelector('#lib-hub-cols'), hubSpec = () => tableSpec('lib-hub');
  const hubColItems = () => { const spec = hubSpec(), st = tableState('lib-hub');
    return (spec?.columns || []).filter((c, j) => j > 0 && c.hideable !== false && c.label).map(c => ({ label: c.label, keep: true, checked: !st.hidden.has(c.key),
      run: () => { if (st.hidden.has(c.key)) st.hidden.delete(c.key); else st.hidden.add(c.key); ctx.rerender(); } })); };
  if (hubCols) hubCols.onclick = () => showMenu(hubCols, hubColItems(), { minWidth: 200, refresh: hubColItems });
  const hubCopy = scope.querySelector('#lib-hub-copy');
  if (hubCopy) hubCopy.onclick = async () => { try { await navigator.clipboard.writeText(tableTsv(hubSpec())); ctx.rerender('Table copied'); } catch { ctx.rerender('The table could not be copied'); } };
  const hubSave = scope.querySelector('#lib-hub-save');
  if (hubSave) hubSave.onclick = () => {
    const url = URL.createObjectURL(new Blob([tableTsv(hubSpec())], { type: 'text/tab-separated-values' })), a = document.createElement('a');
    a.href = url; a.download = 'Included studies.tsv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const shape = scope.querySelector('#lib-hub-shape');
  if (shape) shape.onclick = () => { hubList = !hubList; ctx.rerender(); };
  const inst = scope.querySelector('#lib-fetch-institution');
  if (inst) inst.onclick = () => {
    const say = text => { institutionRunning = !/^(Done|No record|Every included)/.test(text); ctx.rerender(text); };
    institutionRunning = true;
    openQueueThroughOpenAthens(missingForInstitution(get()), openAthensDomain(appValues().openathensDomain), { project: projects().current,
      current: project => projects().current === project, attach: (p, file, hash, origin) => storePdf(p.id, file, hash, throughInstitution(origin), origin?.at), say })
      .catch(error => { institutionRunning = false; ctx.rerender(String(error?.message || error)); });
  };
  const findBtn = scope.querySelector('#lib-find');
  if (findBtn) findBtn.onclick = () => (finding(barModel(listModel())) ? closeFind(el, ctx) : openFind(ctx));
}

function openFilters(btn) {
  const pop = document.createElement('div');
  pop.className = 'lib-filters-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Filters');
  pickPages.clear(); fpPage = null; fpFocus = null;
  pop.innerHTML = listPageHtml(sectionsFor(get().papers));
  document.body.append(pop);
  filtersPop = pop; popAnchor = btn; btn.setAttribute('aria-expanded', 'true');
  placeFilters();
  document.addEventListener('pointerdown', onPopOutside, true);
  document.addEventListener('keydown', onPopKey, true);
  document.addEventListener('scroll', onPopScroll, true);
  addEventListener('resize', onPopResize);
  wirePop(pop);
  pop.querySelector('.lib-fp-item')?.focus({ preventScroll: true });
}

// The popover's pages. Changing page keeps its top edge where it is: an
// upward-opened panel is held by its top from the first change on.
function holdTop(pop) {
  const r = pop.getBoundingClientRect();
  pop.style.removeProperty('bottom'); pop.style.setProperty('top', `${r.top}px`);
  pop.style.setProperty('max-height', `${Math.max(200, innerHeight - r.top - 8)}px`);
}
function showSection(id) {
  const pop = filtersPop, sec = sectionsFor(get().papers).find(x => x.id === id); if (!pop || !sec) return;
  holdTop(pop); fpPage = id; fpFocus = id; pickPages.delete(id);
  pop.innerHTML = sectionPageHtml(sec); pop.scrollTop = 0;
  (pop.querySelector('.lib-fp-page input:not([type=checkbox]), .lib-fp-page input, .lib-fp-page button') || pop.querySelector('#lib-fp-back'))?.focus({ preventScroll: true });
}
function showList() {
  const pop = filtersPop; if (!pop) return;
  holdTop(pop); fpPage = null;
  pop.innerHTML = listPageHtml(sectionsFor(get().papers)); pop.scrollTop = 0;
  (pop.querySelector(`[data-fp-open="${CSS.escape(fpFocus || '')}"]`) || pop.querySelector('.lib-fp-item'))?.focus({ preventScroll: true });
}
function wirePop(pop) {
  const change = next => { setFilters(next); refreshFiltered(popView.el, popView.ctx); };
  const later = fn => { clearTimeout(popTimer); popTimer = setTimeout(fn, SEARCH_DELAY * 2); };
  const secOf = id => sectionsFor(get().papers).find(x => x.id === id);
  const repick = id => {
    const sec = secOf(id), box = pop.querySelector(`[data-fp-picks="${CSS.escape(id)}"]`);
    const find = pop.querySelector(`[data-fp-find="${CSS.escape(id)}"]`);
    if (sec && box) box.innerHTML = picksHtml(sec, find?.value || '');
  };
  const years = () => {
    const from = pop.querySelector('[data-fp-year="from"]'), to = pop.querySelector('[data-fp-year="to"]');
    change({ ...filtersOf(), yearFrom: cleanYear(from?.value), yearTo: cleanYear(to?.value) });
  };
  // Delegated: each page's controls are drawn when it shows.
  pop.onchange = e => { if (e.target.id === 'lib-fulltext') { fullText = e.target.checked; listPage = 1; ftResult = null; ftSeq++; closeFilters(); popView.ctx.rerender(); return; } const c = e.target.closest?.('[data-fp-set]'); if (c) change(toggle(filtersOf(), c.dataset.fpSet, c.value, c.checked)); };
  pop.oninput = e => {
    const t = e.target;
    if (t.dataset?.fpFind) { pickPages.set(t.dataset.fpFind, 0); repick(t.dataset.fpFind); }
    else if (t.dataset?.fpText) later(() => change({ ...filtersOf(), [t.dataset.fpText]: t.value }));
    else if (t.dataset?.fpYear) later(years);
  };
  pop.onclick = e => {
    const t = e.target;
    const open = t.closest?.('[data-fp-open]'); if (open) { showSection(open.dataset.fpOpen); return; }
    if (t.closest?.('#lib-fp-back')) { showList(); return; }
    if (t.closest?.('#lib-fp-close')) { closeFilters({ focus: true }); return; }
    if (t.closest?.('#lib-fp-clear')) { if (fullText) { fullText = false; ftResult = null; ftSeq++; setFilters(emptyFilters()); closeFilters(); popView.ctx.rerender(); return; } change(emptyFilters()); t.closest('#lib-fp-clear').disabled = true; pop.querySelector('.lib-fp-item')?.focus({ preventScroll: true }); return; }
    if (t.closest?.('#lib-fp-sec-clear')) {
      const sec = secOf(fpPage); if (!sec) return;
      change(sec.kind === 'range' ? { ...filtersOf(), yearFrom: '', yearTo: '' } : sec.kind === 'text' ? { ...filtersOf(), [sec.key]: '' } : withoutPart(filtersOf(), sec.id));
      showSection(fpPage); return;
    }
    const last = t.closest?.('[data-fp-last]');
    if (last) {
      const from = pop.querySelector('[data-fp-year="from"]'), to = pop.querySelector('[data-fp-year="to"]');
      if (from) from.value = lastYears(Number(last.dataset.fpLast));
      if (to) to.value = '';
      years(); return;
    }
    const b = t.closest?.('[data-fp-page]'); if (!b) return;
    const id = b.dataset.fpPage; pickPages.set(id, Math.max(0, (pickPages.get(id) || 0) + Number(b.dataset.step)));
    repick(id);
    pop.querySelector(`[data-fp-page="${CSS.escape(id)}"][data-step="${b.dataset.step}"]:not(:disabled)`)?.focus({ preventScroll: true });
  };
  // Arrows move through the rows; Enter or → opens one; ← or Backspace goes back.
  pop.onkeydown = e => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'checkbox';
    if (!fpPage) {
      const rows = [...pop.querySelectorAll('.lib-fp-item')], i = rows.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); rows[(i + (e.key === 'ArrowDown' ? 1 : rows.length - 1)) % rows.length]?.focus(); }
      else if (e.key === 'ArrowRight' && i >= 0) { e.preventDefault(); showSection(rows[i].dataset.fpOpen); }
      return;
    }
    if (!typing && (e.key === 'ArrowLeft' || e.key === 'Backspace') || (e.metaKey && e.key === '[')) { e.preventDefault(); showList(); }
  };
}

function wireFilters(el, ctx) {
  popView = { el, ctx };
  const btn = el.querySelector('#lib-filters');
  if (btn) {
    btn.onclick = () => { if (filtersPop) closeFilters(); else openFilters(btn); };
    btn.onpointerenter = btn.onfocus = factsSoon;
    // A redraw of the view while the popover is open keeps it, under the new button.
    if (filtersPop) { popAnchor = btn; btn.setAttribute('aria-expanded', 'true'); placeFilters(); }
  } else closeFilters();
  wireStatus(el, el, ctx);
}
// ---- end library filters ----------------------------------------------------

/** Removes a record behind a confirmation; the removal can be undone from the notice. */
async function removePaper(id, ctx) {
  const project = projects().current;
  const paper = get().papers.find(p => p.id === id);
  if (!paper) return;
  // removed at once: the Library's Removed notice offers Undo removal (Component review 2026-10-21, item 19)
  if (projects().current !== project) return;
  await withSections('scenarioPapers', () => update(s => {
    const index = s.papers.findIndex(p => p.id === id);
    if (index < 0) return s;
    const scenarios = dropScenarioEntries(s, [id]);
    s.libraryTrash = [...(s.libraryTrash || []), {paper:s.papers[index],index,at:Date.now(),...(Object.keys(scenarios).length ? { scenarios } : {})}];
    s.papers = s.papers.filter(p => p.id !== id); return s;
  }));
  selectedIds.delete(id);
  if (selectedPaper === id) selectedPaper = null;
  if (ctx.openPaper?.() === id) ctx.closeDocument();
  ctx.rerender(); ctx.refreshCounts();
}

/** The row More's PDF entry: opens a saved PDF, or looks for one. */
async function pressPdf(p, ctx) {
  const s = bars.pdfState(p, { downloading: downloadingPaper, inDesktop: inDesktop(), canRetrieve: canRetrievePaper });
  if (s.disabled) return;
  if (s.state === 'have') { ctx.openDocument(p.id); return; }
  const run = retrievePaper(p.id);
  ctx.rerender();                                     // the row shows Finding PDF while it runs
  try { await run; } catch { /* the row shows the failed state */ }
  ctx.rerender(); ctx.refreshCounts();
}

/** A record's More menu: details, its PDF, the reading list, the reference, its collections, removal. */
function rowMenu(btn, p, ctx, selectPaper) {
  const s = bars.pdfState(p, { downloading: downloadingPaper, inDesktop: inDesktop(), canRetrieve: canRetrievePaper });
  const all = coll.collections();
  showMenu(btn, [
    { label: 'Open details', icon: 'inspector', run: () => selectPaper(p.id) },
    // where the PDF cannot be fetched (the browser, a record with nothing to look up) there is no entry, not a disabled one
    ...(s.needsDesktop ? [] : [{ label: s.menu, icon: s.icon, disabled: s.busy, run: () => pressPdf(p, ctx) }]),
    '-',
    { label: 'Reading list', icon: 'book', submenu: readingMenuItems(p.id, ctx) },
    { label: 'Edit reference', icon: 'note', run: () => { startEdit(p.id, () => ctx.rerender()); selectPaper(p.id); } },
    askItem({ kind: 'reference', ref: { paperId: p.id }, key: p.id }),
    ...(all.length ? [{ label: 'Collections', icon: 'folder', submenu: all.map(c => { const has = coll.membersOf(c.id).has(p.id);
      return { label: c.name, checked: has, run: () => { coll.setMembership(c.id, p.id, !has); ctx.rerender(`${p.label || 'Record'} ${has ? 'removed from' : 'added to'} ${c.name}`); } }; }) }] : []),
    '-',
    { label: 'Remove record', icon: 'trash', run: () => removePaper(p.id, ctx) },
  ], { align: 'end', minWidth: 200 });
}

/** Ticks and clears move the selection bar in and out in place: no rerender, so the box keeps its focus and nothing below moves. */
function syncSelection(el) {
  const n = selectedIds.size;
  el.querySelectorAll('[data-select-paper]').forEach(b => { b.checked = selectedIds.has(b.dataset.selectPaper); });
  const region = el.querySelector('#lib-region');
  if (region) regionShow(region, n ? 1 : 0);
  const count = el.querySelector('#lib-selected-count');
  if (count) count.textContent = `${n} selected`;
}

let dblWired = false;
function openRowPage(e) {
  const el = host?.el, at = document.elementFromPoint(e.clientX, e.clientY);
  if (!el?.isConnected || !at || !el.contains(at) || at.closest('input,select,textarea,a,[data-more],[data-ft-open],[data-select-paper]')) return;
  const d = at.closest('[data-hub-row],[data-row]')?.dataset, id = d?.hubRow || d?.row;
  if (id && get().papers.some(p => p.id === id)) { getSelection?.()?.removeAllRanges(); host.ctx.openStudyResults?.('library', id, 'page'); }
}
/** The handlers inside the rows and pager, which the filter redraws. */
function wireRows(scope, el, ctx) {
  wirePager(scope, 'lib-pager', n => { listPage = n; redrawRows(el, ctx); });
  // a snippet opens the reader at its page with the words marked
  scope.querySelectorAll('[data-ft-open]').forEach(b => b.onclick = e => {
    e.stopPropagation();
    const id = b.dataset.ftOpen;
    selectedPaper = id; ctx.rerender();
    ctx.openDocument(id, { page: Number(b.dataset.ftPage), quote: b.dataset.ftQuote, nth: Number(b.dataset.ftNth) || 0, kind: 'text' });
  });
  scope.querySelectorAll('[data-select-paper]').forEach(b => b.onchange = () => {
    if (b.checked) selectedIds.add(b.dataset.selectPaper); else selectedIds.delete(b.dataset.selectPaper);
    syncSelection(el);
  });
  const selectPaper = id => {
    const reading = Boolean(ctx.openPaper?.());
    selectedPaper = id;
    ctx.rerender();
    if (reading) ctx.openDocument(id); else ctx.openDetails?.();
  };
  if (host) host.select = selectPaper;   // the Papers hub's rows (hubHtml) open a study the same way
  scope.querySelectorAll('[data-row]').forEach(tr => tr.onclick = e => {
    if (e.target.closest('button,a,input,label')) return;
    selectPaper(tr.dataset.row);
  });
  scope.querySelectorAll('[data-open]').forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.open === selectedPaper));
    b.onclick = e => { e.stopPropagation(); const id = b.dataset.open; selectPaper(id);
      el.querySelector(`[data-open="${CSS.escape(id)}"]`)?.focus({ preventScroll: true }); };
  });
  const emptyClear = scope.querySelector('#lib-empty-clear');
  if (emptyClear) emptyClear.onclick = () => clearFilters(el, ctx, { text: true });
  scope.querySelectorAll('[data-more]').forEach(b => b.onclick = e => {
    e.stopPropagation();
    const p = get().papers.find(x => x.id === b.dataset.more);
    if (p) rowMenu(b, p, ctx, selectPaper);
  });
}

export function render(el, ctx) {
  clearTimeout(undoNoticeTimer);
  warmFacts();
  queueMicrotask(() => ensurePaperLanguages(() => { if (el.querySelector('.lib-citation') && !el.contains(document.activeElement)) ctx.rerender(); }));
  const papers = get().papers;
  const project = projects().current;
  const removed = get().libraryTrash?.at(-1);
  const noticeRemaining = removed ? removed.at + UNDO_NOTICE_MS - Date.now() : 0;
  const showUndoNotice = noticeRemaining > 0 && removed.at > (get().libraryTrashDismissedAt || 0);
  if (showUndoNotice) undoNoticeTimer = setTimeout(() => {
    if (el.isConnected && projects().current === project && el.querySelector('#lib-undo-remove')) ctx.rerender();
  }, noticeRemaining + 1);
  sync(); applyDefaultSet();
  // a study opened from elsewhere lands on its record; its own page, when that is what was asked for, stays open (5 Dec 2026: "Open study
  // page" set the page, then the Details' landing focused the same record again and closed it, leaving the whole list)
  { const opened = takeStudyLanding(); if (opened) focusPaper(opened, opened === studyPageId ? 'page' : undefined); }
  host = { el, ctx };
  selectedPaper = takeReferenceSelection() || selectedPaper;   // an edit started from another page lands on its record
  const ids = new Set(papers.map(p => p.id));
  selectedIds = new Set([...selectedIds].filter(id => ids.has(id)));
  if (papers.length) importNote = '';
  // A check or the duplicate review is a page of its own (the title bar has its Back): the list is not drawn while it is open.
  if (checkOpen()) showDuplicates = false;
  { const sp = !checkOpen() && !showDuplicates && studyPagePaper();
    if (sp) { selectedPaper = sp.id; el.innerHTML = studyPageHtml(sp); wireStudyPage(el, sp, ctx); return; } }
  if (checkOpen() || showDuplicates) {
    el.innerHTML = checkOpen() ? checkPanelHtml() : duplicatesPage(duplicateModel(() => { if (showDuplicates && el.isConnected && el.querySelector('[data-lib-page="duplicates"]')) ctx.rerender(); }));
    if (checkOpen()) wireCheckPanel(el, ctx); else wireDuplicates(el, ctx);
    return;
  }
  if (!papers.length && !coll.collections().length) {
    // Removing every record lands here; the removal can still be undone. The title bar's Add is the page's one primary (F35, 9 Nov 2026).
    const trash = get().libraryTrash || [];
    el.innerHTML = emptyState({ icon: 'library', title: importNote || (trash.length ? trashLine(trash.at(-1)) : 'No records'),
      actions: [...(trash.length ? [{ id: 'e-undo', label: 'Undo removal', icon: 'undo' }] : []),
                { id: 'e-import', label: 'Import records', icon: 'import' },
                { id: 'e-folder', label: 'Add folder', icon: 'folder' },
                { id: 'e-search', label: 'Search', icon: 'search' }] });
    el.querySelector('#e-import').onclick = () =>
      pick({ accept: IMPORT_ACCEPT }, f => importRecords(f[0], msg => { importNote = msg; ctx.rerender(); }));
    el.querySelector('#e-folder').onclick = () =>
      pick({ directory: true }, f => importFolder(f, () => ctx.rerender()));
    el.querySelector('#e-search').onclick = () => ctx.go('search');
    el.querySelector('#e-undo')?.addEventListener('click', () => undoRemoval(ctx));
    return;
  }

  const m = listModel(papers), model = barModel(m);
  const activeBatch = batch?.project === project ? batch : null;
  const notices = [
    subset && !subset.arrival ? uiNotice({ id: 'lib-subset', label: 'Subset', text: subset.label, actions: [{ id: 'lib-subset-clear', label: 'Show all records' }] }) : '',
    fullText ? ftNoticeHtml() : '',
    offersHtml(),
    showUndoNotice ? uiNotice({ id: 'lib-undo', label: 'Removed', text: trashLine(removed), dismissible: true, actions: [{ id: 'lib-undo-remove', label: 'Undo removal', icon: 'undo' }] }) : '',
    activeBatch ? batchNoticeHtml(activeBatch) : '',
  ].join('');
  // The page's head is the title bar (page()): the collection picker, Add and More (Check, Export). Find is the status line's. Under it, the list's tools
  // while Find has them open (the selection bar replaces them in their cell, the status line under them); closed, the status line is the cell
  // the selection bar replaces. Ticking a record moves nothing either way.
  el.innerHTML = `<div class="lib">
    <div class="panel lib-list${compactRecords ? ' is-compact' : ''}">
      ${finding(model)
        ? `${uiRegion({ id: 'lib-region', label: 'List controls', active: selectedIds.size ? 1 : 0, bars: [bars.toolsHtml(model), bars.selectionHtml(model)] })}${bars.statusLineHtml(model)}`
        : uiRegion({ id: 'lib-region', label: 'List controls', active: selectedIds.size ? 1 : 0, bars: [bars.statusLineHtml(model), bars.selectionHtml(model)] })}
      ${notices}
      ${hubShown() ? hubHtml(m) : `${listHtml(m)}
      ${pagerHtml(m)}`}
    </div>
  </div>`;

  if (hubShown()) wireDataTable(el, 'lib-hub', { say: msg => ctx.rerender(msg) });
  wireRows(el, el, ctx);
  // A double click on a study's row opens its own page (v1 plan; 6 Dec 2026 it did nothing). The first click selects and redraws the
  // page, so the second click's event comes to an element above it: one listener on the document reads the row under the pointer.
  if (!dblWired) { dblWired = true; document.addEventListener('dblclick', e => openRowPage(e)); }
  if (landing) { const id = landing; landing = null; el.querySelector(`[data-row="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest' }); }
  const fb = el.querySelector('#lib-filter');
  if (fb) {
    // The box itself is never replaced, so it keeps focus and caret.
    fb.oninput = () => {
      filter = fb.value; listPage = 1;
      clearTimeout(filterTimer);
      if (fullText) { filterTimer = setTimeout(() => runFullText(el, ctx), FULLTEXT_DELAY); return; }
      filterTimer = setTimeout(() => { if (fb.isConnected) redrawRows(el, ctx); }, SEARCH_DELAY);
    };
    if (fullText) fb.placeholder = 'Search PDF text';
  }
  wireFullText(el, ctx);
  wireFilters(el, ctx);
  wireOffers(el, ctx);
  el.querySelector('#lib-select-results')?.addEventListener('click', () => { listed.matched.forEach(p => selectedIds.add(p.id)); syncSelection(el); });
  el.querySelector('#lib-clear-selection')?.addEventListener('click', () => { selectedIds.clear(); syncSelection(el); });
  // Sort is a picker: the same menu from the bar, and the folded form's submenu (the engine sends ui-pick).
  const sortBtn = el.querySelector('#lib-sort');
  if (sortBtn) {
    const setSort = id => { const s = bars.sortOf(id); sortKey = s.key; sortDirection = s.direction; listPage = 1; ctx.rerender(); };
    const current = bars.sortIdOf(sortKey, sortDirection);
    sortBtn.onclick = () => showMenu(sortBtn, bars.SORT_OPTIONS.map(([id, label]) => ({ label, checked: id === current, run: () => setSort(id) })), { align: 'end' });
    sortBtn.addEventListener('ui-pick', e => setSort(e.detail.value));
  }
  el.querySelector('#lib-subset-clear')?.addEventListener('click', () => { subset = null; listPage = 1; ctx.rerender(); });
  el.querySelector('#lib-download-selected')?.addEventListener('click', () => downloadSelected(ctx));
  const chosen = () => get().papers.filter(p => selectedIds.has(p.id));
  const collBtn = el.querySelector('#lib-coll-selected');
  if (collBtn) collBtn.onclick = () => {
    const ps = chosen(), items = [];
    for (const c of coll.collections()) {
      const members = coll.membersOf(c.id), all = ps.every(p => members.has(p.id));
      items.push({ label: all ? `Remove from ${c.name}` : `Add to ${c.name}`, icon: all ? 'minus' : 'plus',
        run: () => { ps.forEach(p => coll.setMembership(c.id, p.id, !all)); ctx.rerender(`${num(ps.length)} ${ps.length === 1 ? 'record' : 'records'} ${all ? 'removed from' : 'added to'} ${c.name}`); } });
    }
    showMenu(collBtn, items);
  };
  el.querySelector('#lib-remove-selected')?.addEventListener('click', async () => {
    const project = projects().current, ids = new Set(selectedIds), n = ids.size;
    if (!n || projects().current !== project) return;   // removed at once, offered back by the Removed notice
    await withSections('scenarioPapers', () => update(s => {
      const gone = s.papers.map((paper, index) => ({ paper, index })).filter(x => ids.has(x.paper.id));
      if (!gone.length) return s;
      const scenarios = dropScenarioEntries(s, gone.map(x => x.paper.id));
      s.libraryTrash = [...(s.libraryTrash || []), { papers: gone, at: Date.now(), ...(Object.keys(scenarios).length ? { scenarios } : {}) }];
      s.papers = s.papers.filter(p => !ids.has(p.id)); return s;
    }));
    if (ids.has(selectedPaper)) selectedPaper = null;
    if (ids.has(ctx.openPaper?.())) ctx.closeDocument();
    selectedIds.clear();
    ctx.rerender(); ctx.refreshCounts();
  });
  el.querySelector('#lib-stop-download')?.addEventListener('click', () => { batch.cancelled = true; ctx.rerender(); });
  if (activeBatch) wireBatchNotice(el, ctx, activeBatch);
  el.querySelector('#lib-undo-remove')?.addEventListener('click', () => undoRemoval(ctx));
  el.querySelector('#lib-undo-dismiss')?.addEventListener('click', () => {
    update(s => { s.libraryTrashDismissedAt = removed.at; return s; });
    ctx.rerender();
  });
}

/** What the duplicate page draws, from this view's state and the review (lib/dedup.mjs). */
function duplicateModel(onReady) {
  const view = duplicateReview(duplicatePage, PAIRS_PER_PAGE, onReady);
  const state = get(), merged = state.merged || [], distinct = state.dedupDismissed || [];
  const mergedView = pageOf(merged, duplicateMergedPage, PAIRS_PER_PAGE), distinctView = pageOf(distinct, duplicateDistinctPage, PAIRS_PER_PAGE);
  duplicateMergedPage = mergedView.page; duplicateDistinctPage = distinctView.page; duplicatePage = view.page;
  return { view, error: duplicateError, swapped: duplicateSwapped, merged, distinct, mergedView, distinctView, byId: recordsById(), open: duplicateHistoryOpen };
}
/** Redraws one region of the page (the pairs and their pager, or a history), leaving the rest and the scroll where they are. */
function redrawDuplicates(el, ctx, selector) {
  replaceRegions(el, duplicatesPage(duplicateModel(() => {})), [selector]);
  wireDuplicates(el, ctx);
  el.querySelector(`${selector} [data-page]:not(:disabled)`)?.focus({ preventScroll: true });
}
function wireDuplicates(el, ctx) {
  const region = '#dupe-candidate-region';
  // the two records of a pair sit side by side while the list is wide enough for both; below that they stack (measured by the engine's width hook)
  const pairs = el.querySelector('#dupe-rows');
  if (pairs) watchWidth(pairs, () => pairs.toggleAttribute('data-stack', pairsStack(pairs.clientWidth)));
  wirePager(el, 'dupe-pager', n => { duplicatePage = n; redrawDuplicates(el, ctx, region); });
  for (const [id, key] of [['dupe-merged-pager', 'merged'], ['dupe-distinct-pager', 'distinct']]) wirePager(el, id, n => {
    if (key === 'merged') duplicateMergedPage = n; else duplicateDistinctPage = n;
    redrawDuplicates(el, ctx, `#dupe-${key}`);
  });
  el.querySelectorAll('#dupe-merged, #dupe-distinct').forEach(d => d.ontoggle = () => { duplicateHistoryOpen[d.id.replace('dupe-', '')] = d.open; });
  const show = id => ctx.showStudy?.(id, Boolean(get().papers.find(p => p.id === id)?.pdf));
  el.querySelectorAll('[data-check-open]').forEach(b => b.onclick = () => show(b.dataset.checkOpen));
  el.querySelectorAll('[data-merge]').forEach(b => b.onclick = async () => {
    const keep = b.dataset.keep, dup = b.dataset.dup;
    const paper = get().papers.find(p => p.id === dup);
    if (!paper || !await confirmAsk('Merge duplicate records?', {
      detail: `Remove ${paper.title || paper.label} from the active library. Its original record remains available under Merged.`,
      confirm: 'Merge records' })) return;
    try { await merge(keep, dup); duplicateError = ''; ctx.rerender(); ctx.refreshCounts(); }
    catch (error) { duplicateError = error.message; ctx.rerender(); }
  });
  // More on a pair: swap which record stays, or mark the two distinct.
  el.querySelectorAll('[data-pair-more]').forEach(b => b.onclick = () => {
    const row = b.closest('.ui-row'), a = row.dataset.pairA, other = row.dataset.pairB, key = `${a}|${other}`;
    showMenu(b, [
      { label: 'Swap keep and remove', icon: 'refresh', run: () => { if (duplicateSwapped.has(key)) duplicateSwapped.delete(key); else duplicateSwapped.add(key); redrawDuplicates(el, ctx, region); } },
      { label: 'Distinct', icon: 'split', run: () => { markDistinct(a, other); duplicateError = ''; ctx.rerender(); } }], { align: 'end' });
  });
  el.querySelectorAll('[data-history-more]').forEach(b => b.onclick = () => {
    const merged = b.dataset.historyMore === 'merged';
    showMenu(b, (merged ? [['Show kept record', b.dataset.keep]] : [['Show first record', b.dataset.a], ['Show second record', b.dataset.b]])
      .map(([label, id]) => ({ label, icon: 'open', disabled: !get().papers.some(p => p.id === id), run: () => show(id) })), { align: 'end' });
  });
  el.querySelectorAll('[data-undo-distinct]').forEach(b => b.onclick = () => {
    undoDistinct(b.dataset.a, b.dataset.b); ctx.rerender();
  });
  el.querySelectorAll('[data-unmerge]').forEach(b => b.onclick = async () => {
    await unmerge(b.dataset.keep, b.dataset.dup); ctx.rerender(); ctx.refreshCounts();
  });
}

// The inspector's parts remember whether the person opened them: a checkbox or a link redraws the panel, and a part must stay as it was left.
const partOpen = new Map();
const isOpen = (id, fallback) => (partOpen.has(id) ? partOpen.get(id) : fallback);
const relationOf = kind => LINK_KINDS.find(k => k[0] === kind)?.[1] || kind;

/** The online Zotero library's user ID and read key: kept ones, or asked once (zotero.org/settings/keys) and kept app-wide. */
async function zoteroAccount() {
  const v = appValues();
  if (v.zoteroUserId && v.zoteroKey) return { userId: v.zoteroUserId, key: v.zoteroKey };
  const got = await formDialog({ id: 'zotero-account', title: 'Your Zotero library', confirm: 'Read library',
    detail: 'From zotero.org/settings/keys',
    body: `${formField('User ID', '<input name="userId" inputmode="numeric" autocomplete="off" aria-label="Zotero user ID">')}
      ${formField('API key', '<input name="key" type="password" autocomplete="off" spellcheck="false" aria-label="Zotero API key">')}` });
  if (!got?.userId || !got?.key) return null;
  updateApp(x => { x.zoteroUserId = got.userId.trim(); x.zoteroKey = got.key.trim(); });
  return { userId: got.userId.trim(), key: got.key.trim() };
}
let oaBusy = null;   // the record whose open-access lookup is running (a tab)
/** Open the PDF or find one, Edit reference, and the rest in More. */
function paperActions(p) {
  const busy = downloadingPaper(p.id), needsMatch = !p.doi && p.identified !== 'registry';
  // A browser tab cannot retrieve papers (lib/paper-download.mjs runs in the shell): there a record without a PDF looks for a legal
  // open-access copy (lib/open-access.mjs, Unpaywall then OpenAlex) and opens it, to be downloaded and attached.
  const oa = oaUrl(p);
  const website = hasSavedArticle(p);
  // Open PDF, Edit reference and Open study page are the study head's (lib/study.mjs), drawn above this panel: not repeated here
  const pdf = p.pdf ? null : website ? { id: 'paper-preview', label: 'Open full text', icon: 'book', role: 'primary' }
    : inHostedTab() ? (oa ? { id: 'paper-oa-open', label: 'Open access copy', icon: 'open', role: 'primary' }
      : { id: 'paper-oa', label: oaBusy === p.id ? 'Looking…' : 'Find open access', labels: ['Find open access', 'Looking…'], dynamic: true, icon: 'search', role: 'primary', disabled: !p.doi || oaBusy === p.id })
    : { id: 'paper-retrieve', label: busy ? 'Finding PDF…' : 'Find PDF', labels: ['Find PDF', 'Finding PDF…'], dynamic: true, icon: 'download', role: 'primary', disabled: !inDesktop() || !canRetrievePaper(p) || busy };
  const overflow = [...((inHostedTab() && !website) || (website && !p.pdf) ? [] : [{ id: 'paper-text', label: website ? 'Open full text' : 'Find full text', disabled: busy }]),
      ...(website && inDesktop() ? [{ id:'paper-refresh-text', label:'Refresh full text', disabled:busy }] : []),
      ...(!p.pdf && p.doi && inDesktop() && openAthensDomain(appValues().openathensDomain) ? [{ id: 'paper-openathens', label: 'Open through OpenAthens' }] : []), ...(needsMatch ? [{ id: 'match-rec', label: 'Match reference' }] : [])];
  if (!pdf && !overflow.length) return '';
  // with nothing to find (the PDF is attached and opens from the head) the rest are quiet buttons, not a lone More
  return pdf ? inspectorActions({ id: 'paper-actions', label: 'Record actions', actions: [pdf], overflow })
    : inspectorActions({ id: 'paper-actions', label: 'Record actions', actions: overflow.map(a => ({ ...a, role: 'quiet' })) });
}
/** Why the PDF could not be shown, and where else to look. */
function previewPart(p) {
  const error = p.pdfRetrieval?.error || '';
  if (!error) return '';
  const sources = (p.pdfRetrieval?.browserSources || []).filter(url => { try { const parsed = new URL(url); return ['https:', 'http:'].includes(parsed.protocol) && !parsed.username && !parsed.password; } catch { return false; } });
  const links = sources.map(url => uiLink({ label: `Open ${new URL(url).hostname}`, icon: 'open', attrs: { 'data-preview-browser': url } }));
  if (p.doi && get().settings?.scidbMirror) links.push(uiLink({ id: 'paper-open-scidb', label: 'Open SciDB in browser', icon: 'open' }));
  return disclosure({ id: 'lib-part-preview', title: 'Preview unavailable', open: isOpen('lib-part-preview', false), body: `<div class="lib-preview-error">${esc(error)}</div>${links.join('')}` });
}
/** The collections the record is filed under: a checkbox each. */
function collectionsPart(paperId) {
  const all = coll.collections();
  if (!all.length) return '';
  const mine = new Set(coll.collectionsOf(paperId).map(c => c.id));
  const row = c => `<label class="lib-check"><input type="checkbox" data-member="${esc(c.id)}"${mine.has(c.id) ? ' checked' : ''}><span>${esc(c.name)}</span></label>`;
  return disclosure({ id: 'lib-part-collections', title: 'Collections', count: mine.size, open: isOpen('lib-part-collections', false), body: all.map(row).join('') });
}
/** Reports that are the same study, a companion, a preprint: the relation and the report, with a form to add one. */
function linksPart(paperId) {
  const links = (get().links || []).filter(l => l.a === paperId || l.b === paperId);
  const add = uiBar({ kind: 'tools', label: 'Link a report', id: 'link-bar',
    // the report is chosen in the searchable, paged records dialog: a select of every record drew 26,000 options and froze the inspector
    filters: [{ type: 'select', id: 'link-kind', label: 'Relation', options: LINK_KINDS, value: LINK_KINDS[0][0] }],
    actions: [{ id: 'link-add', label: 'Link a report…', icon: 'plus' }] });
  const rows = links.map(l => {
    const other = get().papers.find(x => x.id === (l.a === paperId ? l.b : l.a)); if (!other) return '';
    return uiRow({ main: { html: studyCell(other, { open: true }), detail: [relationOf(l.kind)] },
      end: uiRowEnd({ more: { label: `More for ${other.label || 'this report'}`, attrs: { 'data-link-more': l.id } } }) });
  }).filter(Boolean);
  return disclosure({ id: 'lib-part-links', title: 'Related reports', count: links.length, open: isOpen('lib-part-links', false),
    body: `${add}${rows.length ? uiList({ id: 'lib-links', label: 'Related reports', rows }) : ''}` });
}

/** The selected record's Library parts, for the inspector's Details, under the study's own head, reference and abstract (lib/study.mjs, drawn
 *  by the shell for the focused record): where else to find the paper, then its parts, each folded under its title and count. The
 *  citation and abstract were drawn here a second time (5 Dec 2026, Kobayashi 2013: the reference twice, the abstract twice). */
function filePanel(paperId) {
  const p = get().papers.find(x => x.id === paperId);
  if (!p) return '';
  const notes = annotationsPanel(p, sortAnnotations(annotationsOf(get(), p.id)));
  return `<div class="lib-file">${paperActions(p)}${previewPart(p)}${notes}${collectionsPart(paperId)}${readingPanel(paperId, { open: isOpen('rd-panel', undefined) })}${linksPart(paperId)}</div>`;
}

/** The record's PDF annotations (lib/annotations.mjs), in reading order, each opening the reader where it is. */
function annotationsPanel(p, list) {
  if (!p.pdf && !list.length) return '';
  const rows = list.map(a => uiRow({
    main: { html: `${uiLink({ label: a.text || a.comment || KIND_LABEL[a.kind], cls: 'lib-ann', attrs: { 'data-ann-jump': a.id } })}${a.text && a.comment ? `<span class="lib-ann-comment">${esc(a.comment)}</span>` : ''}`,
      detail: [`p. ${a.page}`, KIND_LABEL[a.kind], a.imported ? 'imported' : ''] } }));
  return disclosure({ id: 'lib-part-annotations', title: 'Annotations', count: list.length, open: isOpen('lib-part-annotations', list.length > 0),
    body: list.length ? `${inspectorActions({ id: 'ann-actions', label: 'Annotation actions', actions: [{ id: 'ann-note', label: 'Note from annotations', icon: 'note' }, { id: 'ann-export', label: 'Export', icon: 'export' }] })}${uiList({ id: 'lib-annotations', label: 'Annotations', rows })}`
      : '<p class="meta">No annotations</p>' });
}

/** The annotations as a page to keep: quotes, comments, and area clips drawn from the PDF. */
async function exportAnnotations(paperId) {
  const p = get().papers.find(x => x.id === paperId);
  const list = sortAnnotations(annotationsOf(get(), paperId));
  let doc = null;
  try {
    if (list.some(a => a.kind === 'area')) { const bytes = await getBytes(paperId); if (bytes) doc = (await loadPdf(bytes)).doc; }
    const parts = [];
    for (const a of list) {
      let img = '';
      if (a.kind === 'area' && doc) img = `<img alt="Area clip, page ${a.page}" src="${(await regionCanvas(doc, a.page, a.rects[0], { width: 1200 })).toDataURL('image/png')}">`;
      parts.push(`<section><h2>Page ${a.page}: ${esc(KIND_LABEL[a.kind])}${a.imported ? ', imported' : ''}</h2>${a.text ? `<blockquote>${esc(a.text)}</blockquote>` : ''}${img}${a.comment ? `<p>${esc(a.comment)}</p>` : ''}</section>`);
    }
    const title = `${p?.label || p?.title || 'Paper'}: annotations`;
    const html = `<!doctype html><meta charset="utf-8"><title>${esc(title)}</title><style>body{font-family:system-ui,sans-serif;line-height:1.5;max-width:760px;margin:32px auto;padding:0 16px}h2{margin:24px 0 4px}blockquote{margin:0;padding-left:12px;border-left:2px solid}img{max-width:100%;border:1px solid}</style><h1>${esc(title)}</h1><p>${esc(p?.title || '')}</p>${parts.join('')}`;
    return saveFile(html, `${String(p?.label || 'paper').replace(/[^\w-]+/g, '-')}-annotations.html`, 'text/html');
  } finally { doc?.destroy?.(); }
}

/** Wires the selected record's details, drawn by the inspector. */
function wirePaper(root, ctx) {
  wireReadingPanel(root, selectedPaper, ctx);
  // OpenAthens: the institution's sign-in, then the publisher's page in the Lykos browser; a matching PDF saved there is attached
  root.querySelector('#paper-openathens')?.addEventListener('click', () => {
    const paper = get().papers.find(p => p.id === selectedPaper); if (!paper) return;
    openThroughOpenAthens(paper, openAthensDomain(appValues().openathensDomain), { project: projects().current,
      current: project => projects().current === project && get().papers.includes(paper),
      attach: (p, file, hash, origin) => storePdf(p.id, file, hash, throughInstitution(origin), origin?.at), say: text => ctx.rerender(text) }).catch(error => ctx.rerender(String(error?.message || error)));
  });
  root.querySelectorAll('[data-preview-browser]').forEach(button => button.onclick = () => openLink(button.dataset.previewBrowser).catch(error => ctx.rerender(String(error))));
  root.querySelector('#paper-open-scidb')?.addEventListener('click', async () => {
    const p = get().papers.find(p => p.id === selectedPaper);
    try { const root = new URL(get().settings?.scidbMirror || ''); if (!['http:','https:'].includes(root.protocol) || !p?.doi) return; if(root.pathname === '/') root.pathname = '/scidb/'; root.pathname = root.pathname.replace(/\/$/,'') + '/' + p.doi; root.search = ''; root.hash = ''; await openLink(root.href); } catch(e) { ctx.rerender(String(e)); }
  });
  root.querySelector('#paper-preview')?.addEventListener('click', () => ctx.openDocument(selectedPaper));
  root.querySelectorAll('[data-ann-jump]').forEach(b => b.onclick = () => {
    const a = annotationsOf(get(), selectedPaper).find(x => x.id === b.dataset.annJump);
    if (a) ctx.openDocument(selectedPaper, { page: a.page, rects: a.rects, kind: a.kind === 'area' ? 'image' : 'text' });
  });
  root.querySelector('#ann-note')?.addEventListener('click', () => {
    const p = get().papers.find(x => x.id === selectedPaper), list = annotationsOf(get(), selectedPaper);
    if (!p || !list.length) return;
    update(st => { const n = addFileNote(st, { text: annotationNoteText(p, list), source: { kind: 'paper', paperId: p.id, label: p.label || p.title || 'Paper' }, anchor: null }); n.kind = 'literature'; return st; });
    ctx.refreshCounts(); ctx.rerender('Literature note added to Notes');
  });
  root.querySelector('#ann-export')?.addEventListener('click', async e => {
    const b = e.currentTarget; b.disabled = true;
    try { await exportAnnotations(selectedPaper); } catch (err) { ctx.rerender(String(err.message || err)); } finally { b.disabled = false; }
  });
  root.querySelector('#paper-oa-open')?.addEventListener('click', () => { const p = get().papers.find(x => x.id === selectedPaper); if (oaUrl(p)) openLink(oaUrl(p)).catch(err => ctx.rerender(String(err))); });
  root.querySelector('#paper-oa')?.addEventListener('click', async () => {
    const id = selectedPaper, p = get().papers.find(x => x.id === id); if (!p?.doi) return;
    oaBusy = id; ctx.rerender();
    try {
      const cfg = settingsOf(get());
      const found = await lookupOpenAccess(p.doi, { email: String(cfg.ncbiEmail || ''), settings: cfg });
      update(s => { const x = s.papers.find(q => q.id === id); if (x) x.openAccess = found; return s; });
      oaBusy = null; ctx.rerender(found.found ? `Open access copy found (${found.source}${found.version ? `, ${found.version}` : ''})` : 'No open-access copy found');
    } catch (err) { oaBusy = null; ctx.rerender(failureText('Open access not checked', err)); }
  });
  for (const [selector, action, working] of [['#paper-retrieve', retrievePaper, 'Finding PDF…'], ['#paper-text', id => retrievePaper(id, { allowText: true }), 'Finding text…'], ['#paper-refresh-text',id => retrievePaper(id,{ allowText:true, refreshText:true }),'Finding text…']]) {
    root.querySelector(selector)?.addEventListener('click', async () => {
      const id = selectedPaper;
      root.querySelectorAll('#paper-retrieve, #paper-text').forEach(b => { b.disabled = true; });
      const label = root.querySelector('#paper-retrieve .ui-act-label'); if (label) label.textContent = working;
      try { await action(id); ctx.rerender(); ctx.refreshCounts(); if (selectedPaper === id) ctx.openDocument(id, selector === '#paper-retrieve' ? null : {kind:'website'}); }
      catch (e) { if (selectedPaper === id) ctx.rerender(); }
    });
  }
  // A record identification could not resolve (a scan without a text layer,
  // a preprint) is matched by hand: a DOI or a title, looked up the same way.
  root.querySelector('#link-add')?.addEventListener('click', async () => {
    const from = selectedPaper, kind = root.querySelector('#link-kind').value;
    const { askRecord } = await import('../lib/record-picker.mjs');
    const to = await askRecord('Report to link', { records: get().papers.filter(x => x.id !== from) });
    if (!to || !from || selectedPaper !== from) return;
    update(st => { st.links = [...(st.links || []), { id: `l${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, a: from, b: to, kind, at: new Date().toISOString() }]; return st; });
    ctx.rerender();
  });
  root.querySelectorAll('[data-link-more]').forEach(b => b.onclick = () => {
    const link = (get().links || []).find(l => l.id === b.dataset.linkMore); if (!link) return;
    const other = link.a === selectedPaper ? link.b : link.a;
    showMenu(b, [{ label: 'Show report', icon: 'open', run: () => ctx.showStudy?.(other, Boolean(get().papers.find(x => x.id === other)?.pdf)) },
      { label: 'Remove link', icon: 'close', run: () => { update(st => { st.links = (st.links || []).filter(l => l.id !== link.id); return st; }); ctx.rerender(); } }], { align: 'end' });
  });
  root.querySelectorAll('.lib-file details.ui-disclosure[id]').forEach(d => d.addEventListener('toggle', () => partOpen.set(d.id, d.open)));
  root.querySelector('#match-rec')?.addEventListener('click', async () => {
    const p = get().papers.find(x => x.id === selectedPaper);
    if (!p) return;
    const q = await ask('Match record', { value: p.doi || p.title || '', placeholder: 'DOI or title', confirm: 'Look up' });
    if (!q?.trim()) return;
    let rec = null;
    try {
      const doi = q.match(/10\.\d{4,9}\/[^\s"'<>]+/)?.[0];
      rec = doi ? await lookupDoi(doi) : (await matchTitle(q.trim(), { threshold: 0.7 }))?.record || null;
    } catch { rec = null; }
    if (!rec) { ctx.say?.(`No match for “${q.trim()}”`); return; }
    const ok = await confirmAsk(rec.title, { detail: [authorLine(rec.authors), rec.journal, rec.year].filter(Boolean).join(', '), confirm: 'Use this' });
    if (!ok) return;
    update(s => {
      const x = s.papers.find(y => y.id === p.id); if (!x) return s;
      Object.assign(x, { title: rec.title, authors: rec.authors, journal: rec.journal, year: rec.year ? String(rec.year) : '',
        doi: rec.doi, url: rec.url, source: rec.source, identified: 'registry', unidentified: false,
        label: [rec.authors[0] ? familyName(rec.authors[0]) : 'Study', rec.year].filter(Boolean).join(' ') });
      return s;
    });
    ctx.rerender(); ctx.refreshCounts();
  });
  root.querySelectorAll('[data-member]').forEach(cb => cb.onchange = () => {
    coll.setMembership(cb.dataset.member, selectedPaper, cb.checked);
    ctx.rerender();
  });
}

/** The inspector's Details: the selected record. */
export function inspect(ctx) {
  // a reference being edited or made takes the record's detail until it is saved or cancelled (lib/reference-editor.mjs)
  if (referenceDraft()) return [{ html: referenceEditorHtml(), wire: root => wireReferenceEditor(root, { rerender: () => ctx.rerender() }) }];
  if (!selectedPaper || !get().papers.some(x => x.id === selectedPaper)) return [];
  // a value pressed on the study's page: its proof in place of the record's detail (v1 plan, "Proof details in the right pane")
  if (studyPageId && proofPicked() === studyPageId) { const sec = proofSection(ctx); if (sec) return [sec]; }
  // recordOf: the shell drops it while Details shows another study (one opened from a table) instead of this record
  return [{ recordOf: selectedPaper, html: filePanel(selectedPaper), wire: root => wirePaper(root, ctx) }];
}

// ---- the watched folder (plan B3) ------------------------------------------
// New exports in the watched folder are offered here, one row each, and
// imported only when Import is pressed.
function offersHtml() {
  const list = watchOffers(); if (!list.length) return '';
  const w = watchState();
  return list.map((o, i) => uiNotice({ id: `lib-offer-${i}`, label: 'Import offer', text: `New in ${w?.dir || 'the watched folder'}: ${o.name}`,
    actions: [{ id: `lib-offer-import-${i}`, label: 'Import', icon: 'import', attrs: { 'data-offer-import': o.name } }, { id: `lib-offer-ignore-${i}`, label: 'Ignore', attrs: { 'data-offer-ignore': o.name } }] })).join('');
}
let offersUnsub = null;
function wireOffers(el, ctx) {
  offersUnsub?.();
  offersUnsub = onOffers(() => { offersUnsub?.(); offersUnsub = null; setTimeout(() => { if (el.isConnected && !el.contains(document.activeElement)) ctx.rerender(); }, 0); });
  el.querySelectorAll('[data-offer-ignore]').forEach(b => b.onclick = () => { settleOffer(b.dataset.offerIgnore, { ignore: true }); ctx.rerender(); });
  el.querySelectorAll('[data-offer-import]').forEach(b => b.onclick = async () => {
    const o = settleOffer(b.dataset.offerImport); const folder = activeFolder();
    if (!o || !folder) return;
    b.disabled = true;
    try { await importRecords(new File([await folder.read(o.rel)], o.name), msg => ctx.rerender(msg), { rel: o.rel }); }
    catch (err) { ctx.rerender(failureText(`Could not import ${o.name}`, err, { file: true })); }
  });
}
/** Which folder is watched: the project's top-level folders, or off. */
async function watchMenu(anchor, rerender) {
  const folder = activeFolder(); if (!folder) return;
  const dirs = (await folder.list('').catch(() => [])).filter(e => e.dir && !e.name.startsWith('.')).map(e => e.name);
  const w = watchState(); const on = w?.on ? w.dir : '';
  showMenu(anchor?.isConnected ? anchor : document.querySelector('.library-action-add') || document.body, [
    { heading: 'Watched folder' },
    ...dirs.map(d => ({ label: d, checked: on === d, run: () => { setWatchDir(d); rerender(`Watching ${d}`); } })),
    '-', { label: 'Off', checked: !on, run: () => { setWatchDir(''); rerender('Not watching a folder'); } }]);
}

// ---- import -------------------------------------------------------------

export const IMPORT_ACCEPT = '.ris,.nbib,.enw,.ciw,.txt,.bib,.bibtex,.json,.xml,.rm5,.csv,.tsv,.xlsx';

/**
 * Imports a search export (plan B3). The bytes are decoded by what they are
 * (lib/import-safety.mjs: BOM, UTF-8, else Windows-1252, then mojibake
 * repaired) and the file itself is kept: in a folder project a copy goes to
 * "<search folder>/Raw imports/", in app storage a gzip copy is kept in the
 * app's file store when it is at most RAW_STORE_MAX compressed, else only its
 * hash. The search-log entry names the copy and its SHA-256. `rel` is the
 * file's path when it already lives in the project folder (the watched
 * folder, the folder view): then it is not copied again.
 */
export async function importRecords(file, done, opts = {}) {
  try { return await importRecordsFrom(file, done, opts); }
  catch (err) { done?.(failureText(`Could not import ${file?.name || 'the file'}`, err, { file: true, steps: { format: 'Export it again from the database as RIS, BibTeX or CSV.' } })); }
}
async function importRecordsFrom(file, done, { rel = '', scenario = null, query: given } = {}) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  // A workbook (a database's Excel export, or a sheet someone kept) is read
  // sheet by sheet: the first whose header names a title column is the records.
  const workbook = /\.xlsx$/i.test(file.name) || (bytes[0] === 0x50 && bytes[1] === 0x4b);
  const decoded = workbook ? { text: '', encoding: 'utf-8', repaired: false } : decodeImport(bytes);
  const text = decoded.text;
  // Importing a Lykos backup through Library restores missing record IDs only.
  // Existing records and review decisions stay intact.
  let backup; try { backup = JSON.parse(text); } catch { /* bibliographic text */ }
  if (Array.isArray(backup?.papers)) {
    let added = 0;
    await withSections('scenarioPapers', () => update(s => {
      const have = new Set(s.papers.map(p => p.id));
      for (const p of backup.papers) if (typeof p.id === 'string' && p.title && !have.has(p.id)) {
        addMainRecords(s, [{ ...p, pdf: null }]); have.add(p.id); added++;
      }
      return s;
    }));
    done(`${added} missing records restored`); return;
  }
  // A RevMan review file is read by lib/revman.mjs, loaded when one is imported.
  const revman = !workbook && /<COCHRANE_REVIEW[\s>]/.test(text.slice(0, 6000)) ? await import('../lib/revman.mjs') : null;
  let { records, format, errors, identifiers } = workbook ? await (await import('../lib/records-workbook.mjs')).recordsFromWorkbook(bytes)
    : revman ? { records: revman.revmanRecords(revman.readRevman(text)), format: 'RevMan', errors: 0 } : parseRecords(text, file.name);
  let missing = 0;
  // A file of identifiers: each is looked up (Crossref, PubMed, ClinicalTrials.gov) and added as a record.
  if (!records.length && identifiers) {
    done('Looking up identifiers');
    const { recordsFromIdentifiers } = await import('../lib/ref-lookup.mjs');
    try { records = await recordsFromIdentifiers(identifiers, { settings: settings() }); missing = records.missing?.length || 0; format = 'identifiers'; }
    catch (err) { done(failureText('Could not look up identifiers', err)); return; }
  }
  if (!records.length) { done(`No records read from ${file.name}${errors ? `, ${errors} unparsed` : ''}`); return; }
  // the query the search ran (2 Nov 2026): asked for a file of one known database's records, prefilled with its strategy version's; a
  // caller that logged the search already (Search › Log and import file…) passes it, and none is stored when the field is left empty
  let query = given ?? '', queryFile = '';
  if (given === undefined && !revman && format !== 'identifiers') {
    const runs = importRuns(records, file.name);
    if (runs.length === 1 && runs[0].database) {
      const asked = await askImportQuery(runs[0], file.name, records.length);
      if (asked == null) { done(`${file.name} not imported`); return; }
      query = asked.query; queryFile = asked.queryFile && query === asked.prefill ? asked.queryFile : '';   // the file only while its text is unchanged
    }
  }
  // `scenario`: a search for a protocol scenario (Protocol › Eligibility criteria › its Searches): its run and new records are the scenario's
  await need('scenarioPapers');
  const result = importInto(get(), records, file.name, { scenario });   // a dry run: the counts for the message
  const at = new Date().toISOString();
  const raw = await keepRaw(file.name, bytes, decoded, { rel, at }).catch(err => ({ kept: 'hash', error: err.message.slice(0, 120) }));
  await withSections('scenarioPapers', () => update(s => { importInto(s, records, file.name, { at, raw, file: raw.rel || rel || '', scenario, query, queryFile }); return s; }));
  // A RevMan review file also carries the studies' decisions, characteristics, risk of bias and data (lib/revman.mjs).
  let review = null;
  if (revman) { const doc = revman.readRevman(text); await withSections('scenarioPapers', () => update(s => { review = revman.applyRevman(s, doc, { fileName: file.name, at }); return s; })); }
  done([`${num(result.added)} added from ${format}`, result.duplicates ? `${num(result.duplicates)} already in the library` : '', result.possible ? `${num(result.possible)} possible ${result.possible === 1 ? 'duplicate' : 'duplicates'} kept for review` : '', review ? `${review.studies} included, ${review.excluded} excluded, ${review.characteristics} characteristics, ${review.bias} risk-of-bias judgements, ${review.data} data values${review.skipped.length ? `, ${review.skipped.length} not carried over` : ''}` : '', errors ? `${num(errors)} unparsed` : '', missing ? `${num(missing)} not found` : '', encodingNote(decoded)].filter(Boolean).join('; '));
}

/**
 * The import dialog's question: the strategy the search ran, for a file of one database's records. Prefilled with the query the
 * project's runs of that database and version recorded, else with the strategy file in the search folder that names the database and
 * version ("Scopus query v3 2026-10-31.txt"). Resolves to { query, prefill, queryFile } (query '' to import without one), or null.
 */
async function askImportQuery(run, fileName, n) {
  const label = [run.source, run.version].filter(Boolean).join(' ');
  let prefill = strategyFor(get(), { database: run.database, version: run.version })?.query || '', queryFile = '';
  const folder = activeFolder();
  if (!prefill && folder) {
    try {
      const dir = (await projectLayout(folder, researchType(get()).id)).dirFor('search');
      const names = (await folder.list(dir)).filter(e => !e.dir).map(e => (dir ? `${dir}/${e.name}` : e.name));
      const f = strategyFile(names, run);
      if (f) { const b = await folder.read(f); prefill = strategyText(typeof b === 'string' ? b : new TextDecoder().decode(b)); queryFile = prefill ? f : ''; }
    } catch { /* no strategy file to offer: the field starts empty */ }
  }
  const body = `${formField('Strategy as run', `<textarea name="query" rows="8" spellcheck="false" aria-label="Strategy as run">${esc(prefill)}</textarea>`)}
    ${queryFile ? `<p class="meta">From ${esc(baseName(queryFile))}</p>` : ''}`;
  const v = await formDialog({ id: 'import-query', title: `Query for ${label}`, detail: `${fileName}, ${num(n)} records`, tier: 'M', confirm: 'Import', body });
  return v == null ? null : { query: String(v.query || '').trim(), prefill: prefill.trim(), queryFile };
}

/** Looks up missing details, lists them, and writes them only after a yes; the batch is undone as one. */
async function fillMissing(rerender) {
  const { enrichRecords, applyEnrichment } = await import('../lib/ref-lookup.mjs');
  const papers = get().papers.filter(p => p.doi || p.pmid);
  if (!papers.length) { rerender('No record has a DOI or PMID to look up'); return; }
  rerender(`Looking up ${num(papers.length)} records`);
  let changes;
  // the authors' institutions too: overlap proposals read a shared institution (lib/overlap-proposals.mjs)
  try { changes = await enrichRecords(papers, { settings: settings(), fields: ['abstract', 'doi', 'pmid', 'journal', 'year', 'affiliations'] }); } catch (err) { rerender(failureText('Could not look up the missing details', err)); return; }
  if (!changes.length) { rerender('Nothing missing that the sources could fill'); return; }
  const by = changes.reduce((m, c) => (m[c.field] = (m[c.field] || 0) + 1, m), {});
  if (!await confirmAsk(`Fill ${num(changes.length)} missing ${changes.length === 1 ? 'detail' : 'details'}?`, { detail: Object.entries(by).map(([f, n]) => `${n} ${f}`).join(', '), confirm: 'Fill' })) return;
  const at = new Date().toISOString();
  let applied = 0; update(s => { applied = applyEnrichment(s, changes, at).applied; return s; });
  rerender(`${applied} details filled`);
}
/** Undoes the last fill that has not been undone; a detail edited since is left as it is. */
async function undoFill(rerender) {
  const { undoEnrichment } = await import('../lib/ref-lookup.mjs');
  let restored = 0; update(s => { restored = undoEnrichment(s).restored; return s; });
  rerender(`${restored} filled details undone`);
}


// The raw file kept (plan B3); returns what the search log records about it.
async function keepRaw(name, bytes, decoded, { rel = '', at }) {
  const folder = activeFolder();
  const searchDir = folder ? (await projectLayout(folder, researchType(get()).id)).dirFor('search') : '';
  return keepRawFile({ folder, state: get(), name, bytes, decoded, rel, at, searchDir, putFile });
}

/**
 * Copies a file we were handed, because a file input gives nothing to re-find.
 * In a folder project the copy goes into the folder's papers/ directory, where
 * the user can see it, rather than into the app's storage, where they cannot.
 */
async function storePdf(paperId, file, hash = null, from = { kind: 'manual' }, at = '') {
  const folder = activeFolder(), facts = attachFacts(file, from, at);
  if (folder) {
    // The project's papers folder: "04 Papers" in a folder Lykos laid out, the person's own otherwise, else papers/.
    const rel = await freeName(folder, join(await papersDir(folder, researchType(get()).id), file.name));
    await folder.writeBytes(rel, new Uint8Array(await file.arrayBuffer()));
    markFolderPdf(paperId, rel, file.size, hash, facts);
    return;
  }
  await putFile(paperId, file);
  markPdf(paperId, file.name, file.size, 'copy', hash, facts);
  queuePaper(paperId);
}

/** A PDF saved in the Lykos browser on a record opened through the institution (lib/institution-access.mjs): the route and the page it came from. */
const throughInstitution = origin => ({ kind: 'institution', provider: 'OpenAthens', ...(plainUrl(origin?.url) ? { url: plainUrl(origin.url) } : {}) });

/**
 * How a file handed to the app was obtained (lib/file-provenance.mjs): when it entered the project, from where, by whom (the reviewer's
 * initials, when set) and the time the file itself last changed. A file input gives no path, so no download attributes.
 */
function attachFacts(file, from, at = '') {
  const by = String(settingsOf(get()).reviewerInitials || '').trim();
  const changed = Number(file?.lastModified);
  return { obtainedAt: typeof at === 'string' && Number.isFinite(Date.parse(at)) ? at : new Date().toISOString(), from, ...(by ? { by } : {}), ...(changed > 0 ? { fileModified: new Date(changed).toISOString() } : {}) };
}

/** Links a file that stays where the user keeps it. */
async function linkPdf(paperId, handle, name, size, hash = null, facts = null) {
  await putHandle(paperId, handle);
  markPdf(paperId, name, size, 'link', hash, facts);
  queuePaper(paperId);
}

/** The record's PDF is a file of the project folder; `facts` say how it was obtained (none: the entry follows the fields alone). */
export function markFolderPdf(paperId, rel, size, hash, facts = null) {
  update(s => {
    const p = s.papers.find(x => x.id === paperId);
    if (p) { p.pdf = true; p.pdfName = baseName(rel); p.pdfSize = size; p.pdfMode = 'folder'; if (hash) p.pdfHash = hash; else if (p.pdfRel !== rel) delete p.pdfHash; p.pdfRel = rel; facts ? recordArticle(p, facts) : syncArticle(p); }
    return s;
  });
  queuePaper(paperId);
}

/** The record a placed file belongs to, made when the library has none. */
function recordFor(r, filename, tally) {
  let paper = r.paper;
  if (!paper) {
    // Nothing in the file identifies it. A record is still made, named
    // after the file and marked so it shows up as work to do, rather than
    // dropping the file on the floor.
    const stem = filename.replace(/\.pdf$/i, '');
    const id = `pdf-${r.meta.hash.slice(0, 12)}`;
    paper = { id, key: id, title: stem, label: stem.slice(0, 40), authors: [], year: '',
      source: 'file', pdf: null, unidentified: true };
    tally.unidentified++;
    withSections('scenarioPapers', () => update(s2 => { if (!s2.papers.some(x => x.key === paper.key)) addMainRecords(s2, [paper]); return s2; }));
  } else if (r.how.startsWith('new')) {
    withSections('scenarioPapers', () => update(s2 => { if (!s2.papers.some(x => x.key === paper.key)) addMainRecords(s2, [paper]); return s2; }));
    tally.created++;
  }
  return paper;
}

/**
 * A run of PDFs shown in the progress card (lib/transfers.mjs), driven by the run's own "3 of 40: name.pdf" lines and ended by its last
 * line (the summary); the card appears with the first file, so a picker left closed shows nothing. A run that throws ends its row so.
 */
async function carded(title, done, run) {
  let card = null, last = '';
  const say = text => {
    last = String(text || ''); done(text);
    const m = /^(\d+) of (\d+): (.*)$/.exec(last);
    if (m) { card ??= cardOf(title); card.then(c => c.step(+m[1] - 1, +m[2], m[3])); }
  };
  try { const out = await run(say); card?.then(c => c.finish(last)); return out; }
  catch (err) { card?.then(c => c.fail(String(err?.message || err))); throw err; }
}
const cardOf = title => import('../lib/transfers.mjs').then(m => m.transfer(title));
export const addFolderPdfs = (rels, done) => carded('PDFs from the folder', done, d => addFolderPdfsRun(rels, d));
const linkFolder = done => carded('Linked folder', done, d => linkFolderRun(d));
const attachPdfs = (files, done) => carded('PDFs', done, d => attachPdfsRun(files, d));
export const importFolder = (files, done) => carded('PDFs from a folder', done, d => importFolderRun(files, d));

/**
 * PDFs already inside the project folder, added where they lie. A file whose
 * bytes are already in the library is pointed at from its record, so the
 * folder copy is the one the reader opens from then on.
 */
export async function addFolderPdfsRun(rels, done) {
  const folder = activeFolder();
  if (!folder) return null;
  const tally = { attached: 0, duplicates: 0, created: 0, unidentified: 0 };
  let i = 0, last = null;
  for (const rel of rels) {
    i++;
    done(`${num(i)} of ${num(rels.length)}: ${baseName(rel)}`);
    const bytes = await folder.read(rel);
    const file = new File([bytes], baseName(rel), { type: 'application/pdf' });
    const r = await placeFile(file, bytes, { say: done });
    // a file placed in the folder by hand: downloaded so when macOS kept that (its URL and date), else from the folder at a time not known
    const facts = await folderFileFacts(folder, rel, { from: { kind: 'folder' } });
    if (r.how === 'duplicate-file') {
      markFolderPdf(r.paper.id, rel, bytes.length, r.meta.hash, facts);
      tally.duplicates++; last = r.paper; continue;
    }
    last = recordFor(r, baseName(rel), tally);
    markFolderPdf(last.id, rel, bytes.length, r.meta.hash, facts);
    tally.attached++;
  }
  done(summary(tally));
  return last;
}

function markPdf(paperId, name, size, mode, hash = null, facts = null) {
  update(s => {
    const p = s.papers.find(x => x.id === paperId);
    if (p) { p.pdf = true; p.pdfName = name; p.pdfSize = size; p.pdfMode = mode; if (hash) p.pdfHash = hash; else delete p.pdfHash; facts ? recordArticle(p, facts) : syncArticle(p); }
    return s;
  });
}

/**
 * Walks a directory the user picked and links every PDF in place. Folders
 * become collections, exactly as before — but nothing is copied, so linking a
 * library of several gigabytes costs a handle per file.
 */
async function linkFolderRun(done) {
  if (!canLink()) { done('Folder linking is not available here'); return; }
  // Two ways to reach a folder: the browser's directory handle, or the shell's
  // picker with reads through Rust. The rest is the same either way.
  let entries = [], manifest = null;
  const review = get();
  if (inDesktop()) {
    const dir = await pickFolderNative().catch(() => null);
    if (!dir) return;
    try {
      const decoded = JSON.parse(new TextDecoder().decode(await readFileNative(`${dir}/manifest.json`)));
      if (decoded.format === 'lykos-paper-downloads-1' && Array.isArray(decoded.files)) manifest = decoded.files;
    } catch { /* Ordinary folders do not need a manifest. */ }
    entries = (await listPdfsNative(dir)).map(x => ({
      kind: 'file', name: baseName(x.path), path: x.path, size: x.size,
      getFile: async () => { const bytes = await readFileNative(x.path); return new File([bytes], baseName(x.path), { type: 'application/pdf' }); },
    }));
  } else {
    let dir;
    try { dir = await window.showDirectoryPicker({ mode: 'read' }); } catch { return; }
    await putHandle(`dir:${dir.name}`, dir);
    for await (const entry of dir.values())
      if (entry.kind === 'file' && /\.pdf$/i.test(entry.name)) entries.push(entry);
  }
  const tally = { attached: 0, duplicates: 0, created: 0, unidentified: 0 };
  let i = 0;
  for (const entry of entries) {
    i++;
    done(`${num(i)} of ${num(entries.length)}: ${entry.name}`);
    const file = await entry.getFile();
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (get() !== review) { done('Review changed; folder linking stopped'); return; }
    const receipt = manifest?.find(x => x.file === entry.name && !/[\\/]/.test(x.file));
    const sameDoi = p => p && String(p.doi || '').toLowerCase() === String(receipt.doi || '').toLowerCase();
    const matched = receipt && (sameDoi(recordOf(get(), receipt.id)) ? recordOf(get(), receipt.id) : get().papers.find(p => p.id === receipt.id && sameDoi(p)));
    let r;
    if (matched) {
      const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('');
      if (digest !== receipt.sha256) { done(`Changed file skipped: ${entry.name}`); continue; }
      const parsed = await loadPdf(bytes);
      await parsed.doc.destroy?.();
      r = { paper: matched, how: 'matched-download', meta: { hash: parsed.hash } };
    } else r = await placeFile(file, bytes, { say: done });
    if (r.how === 'duplicate-file') { tally.duplicates++; continue; }
    const paper = recordFor(r, entry.name, tally);
    await linkPdf(paper.id, entry.path ? { path: entry.path } : entry, entry.name, file.size, r.meta.hash, attachFacts(file, { kind: 'folder' }));
    tally.attached++;
  }
  done(summary(tally));
}

/** Matches a PDF to a record by filename, falling back to the open selection. */
async function attachPdfsRun(files, done) {
  const tally = { attached: 0, duplicates: 0, created: 0, unidentified: 0 };
  for (const f of files) {
    const bytes = new Uint8Array(await f.arrayBuffer());
    const r = await placeFile(f, bytes, { say: done });
    if (r.how === 'duplicate-file') { tally.duplicates++; continue; }
    if (!r.paper) {
      // Nothing in the file identifies it; the selected record, if one, is the
      // user's answer.
      const sel = files.length === 1 ? get().papers.find(p => p.id === selectedPaper) : null;
      if (!sel) { tally.unidentified++; continue; }
      r.paper = sel;
    }
    if (r.how.startsWith('new')) {
      await withSections('scenarioPapers', () => update(s2 => { if (!s2.papers.some(x => x.key === r.paper.key)) addMainRecords(s2, [r.paper]); return s2; }));
      tally.created++;
    }
    await storePdf(r.paper.id, f, r.meta.hash);
    tally.attached++;
  }
  done(summary(tally));
}

const summary = t => [`${t.attached} attached`, t.created ? `${t.created} new records` : '',
  t.duplicates ? `${t.duplicates} already in the library` : '',
  t.unidentified ? `${t.unidentified} not identified` : ''].filter(Boolean).join(', ');

export async function importFolderRun(files, done) {
  const pdfs = [...files].filter(f => /\.pdf$/i.test(f.name));
  const tally = { attached: 0, duplicates: 0, created: 0, unidentified: 0 };
  let i = 0;
  for (const f of pdfs) {
    i++;
    done(`${num(i)} of ${num(pdfs.length)}: ${f.name}`);
    const bytes = new Uint8Array(await f.arrayBuffer());
    const r = await placeFile(f, bytes, { say: done });
    if (r.how === 'duplicate-file') { tally.duplicates++; continue; }
    const paper = recordFor(r, f.name, tally);
    await storePdf(paper.id, f, r.meta.hash, { kind: 'folder' });
    tally.attached++;
  }
  done(summary(tally));
}

/**
 * Which record a PDF belongs to — found, never assumed from the file name.
 *
 * Order: the same bytes already stored (a copy); a record with the paper's
 * DOI, PMID or normalized title (lib/pdf-match.mjs); a record whose title is close; then Crossref by DOI, then
 * by title with a strict match; last, a record made from the paper's own
 * title. Each outcome is named in the result so the import can say what it
 * did with every file.
 */
export async function placeFile(file, bytes, { say } = {}) {
  const meta = await identify(bytes, { name: file.name });
  const papers = get().papers;
  const byHash = papers.find(p => p.pdfHash === meta.hash);
  if (byHash) return { how: 'duplicate-file', paper: byHash, meta };
  const { matchPdf } = await import('../lib/pdf-match.mjs');   // only when a PDF is placed: off the startup graph
  const known = matchPdf(papers, { doi: meta.doi, title: meta.title, titles: meta.titles, text: meta.text, name: file.name });
  if (known.paper && known.by !== 'label') return { how: `matched-${known.by}`, paper: known.paper, meta };
  if (meta.title) {
    let best = null, score = 0;
    for (const p of papers) { const sc = similarity(meta.title, p.title); if (sc > score) { score = sc; best = p; } }
    if (best && score >= 0.85) return { how: 'matched-title', paper: best, meta };
  }
  say?.(`Looking up ${file.name}`);
  try {
    if (meta.doi) {
      const rec = await lookupDoi(meta.doi);
      if (rec) return { how: 'new-from-doi', paper: toLibrary(rec), meta };
    }
    if (meta.title) {
      const m = await matchTitle(meta.title);
      if (m) return { how: 'new-from-title', paper: toLibrary(m.record), meta };
    }
  } catch (err) { say?.(failureText(`Could not look up ${file.name}`, err, { service: 'Crossref' })); }
  if (meta.title) {
    const id = `pdf-${meta.hash.slice(0, 12)}`;
    return { how: 'new-from-pdf', meta, paper: { id, key: id, title: meta.title,
      label: meta.title.split(/\s+/).slice(0, 3).join(' '), authors: [], year: '', doi: meta.doi || '',
      source: 'PDF', pdf: null } };
  }
  return { how: 'unidentified', meta, paper: null };
}

function toLibrary(r) {
  const first = r.authors[0] ? familyName(r.authors[0]) : '';
  const y = r.year ? String(r.year) : '';
  return { ...r, id: r.key, year: y, label: [first || 'Study', y].filter(Boolean).join(' '), pdf: null };
}




/** Export the library (or the open collection) as RIS, BibTeX or CSV. */
export async function exportRecords(fmt, rerender) {
  // the late abstracts (lib/late-abstracts.mjs): an export carries them; a read that failed is said, and no file is made (first-page review R4)
  try { const ready = whenReady(); if (ready) await ready; } catch (err) { rerender(err.message); return; }
  const s = get();
  const papers = autoOf(selectedCollection) ? autoOf(selectedCollection).papers(s) : selectedCollection ? coll.papersIn(selectedCollection) : s.papers;   // what the list shows (a scan of every collection per record was papers x members)
  const text = fmt === 'ris' ? toRis(papers) : fmt === 'bib' ? toBibtex(papers) : fmt === 'json' ? toCslJson(papers) : fmt === 'xml' ? toEndnoteXml(papers) : toCsv(papers);
  const name = `${(s.paper?.title || 'lykos-library').replace(/[^\w-]+/g, '-').slice(0, 40)}.${fmt}`;
  saveFile(text, name, 'text/plain');
  rerender(`${num(papers.length)} records exported`);
}

/** Puts back the last removal: one paper, or a whole batch at its old places. */
function undoRemoval(ctx) {
  withSections('scenarioPapers', () => {
  update(s => {
    const trash = [...(s.libraryTrash || [])], item = trash.pop();
    const back = item ? (item.papers || [{ paper: item.paper, index: item.index }]) : [];
    const held = new Set(s.papers.map(p => p.id));
    for (const x of back.slice().sort((a, b) => a.index - b.index))
      if (!held.has(x.paper.id)) { addMainRecords(s, [x.paper], { at: Math.min(x.index, s.papers.length) }); held.add(x.paper.id); }
    // a protocol scenario's decisions on them, taken out with them (lib/scenarios.mjs dropScenarioEntries)
    if (item?.scenarios) restoreScenarioEntries(s, item.scenarios);
    s.libraryTrash = trash; return s;
  });
  ctx.rerender(); ctx.refreshCounts();
  });
}

const trashLine = item => item.papers
  ? `${num(item.papers.length)} ${item.papers.length === 1 ? 'paper' : 'papers'} removed`
  : `Paper removed: ${item.paper.label || 'Reference'}`;

async function downloadSelected(ctx) {
  if (batch?.running) return;
  if (!inDesktop()) { ctx.rerender('Open the desktop app to download selected PDFs'); return; }
  const project = projects().current, chosen = get().papers.filter(p => selectedIds.has(p.id));
  if (!chosen.length) return;
  let dir;
  try { dir = await pickDownloadFolderNative(); } catch (e) { ctx.rerender(String(e)); return; }
  if (!dir || projects().current !== project) return;
  const task = batch = { project, dir, running:true, cancelled:false, total:chosen.length, finished:0, saved:0, errors:[], startedAt:Date.now(), current:'' };
  ctx.rerender();
  try {
    for (const paper of chosen) {
      if (task.cancelled || projects().current !== project) { task.cancelled = true; break; }
      task.current = paper.label || paper.title || ''; ctx.rerender();
      try {
        await retrievePaper(paper.id);
        if (projects().current !== project) { task.cancelled = true; break; }
        const bytes = await getBytes(paper.id);
        if (!bytes) throw new Error('No PDF returned');
        await savePdfToFolderNative(dir, pdfFilename(paper), bytes);
        task.saved++; countOpen(task, paper.id);
      } catch (e) { task.errors.push({id:paper.id,label:paper.label || paper.title,error:String(e.message || e)}); }
      task.finished++; ctx.rerender();
    }
  } finally { task.running = false; ctx.rerender(); }
}

/** The check panel a key like library:quality opens (app.mjs go). */
export { openCheck };
