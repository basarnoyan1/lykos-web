// The results page's viewer (plan §4.15j, "Summary page export"): a project's results, read only, in a file opened from a shared folder. It
// draws the snapshot lib/results-page.mjs wrote into the page with the app's own parts: the bars and lists (lib/ui-actions.mjs), the
// charts and tables of Tables and figures (lib/output-render.mjs, lib/chart-card.mjs) and the Manuscript page's reader in its three views.
// Nothing is computed from the research data here: the outputs' models were rendered when the page was exported (lib/live-figure.mjs
// useModels). What a reader may do on top of them is light: filter and sort a table's rows, filter and order a figure's rows, and read the
// shown rows' count, median and range. A pooled estimate is never recomputed; it is hidden while the rows shown are not the exported ones.
// app/results-viewer-build.mjs bundles this, with the journal styles addon, into one classic script (start() is called by its entry).
import "../boot.mjs";
// the store loads its Undo with import() as it starts: in the bundle, so that import answers at once instead of failing (nothing is undone here)
import '../lib/change-recorder.mjs';
import '../lib/undo-history.mjs';
// the Journal view draws a figure as its journal draws charts, a module it loads on first use: in the bundle so that it answers
import '../lib/journal-charts.mjs';
import { lib_ui_actions$uiBar as uiBar, lib_ui_actions$uiList as uiList, lib_ui_actions$uiRow as uiRow, lib_ui_actions$watchWidth as watchWidth } from "../boot.mjs";
import { lib_ui_components$disclosure as disclosure, lib_ui_components$tableRegion as tableRegion, lib_ui_components$uiLink as uiLink, lib_ui_components$cueRegions as cueRegions } from "../boot.mjs";
import { lib_icons$icon as icon } from "../boot.mjs";
import { lib_dates$day as dayOf } from "../boot.mjs";
import { lib_menu$showMenu as showMenu } from "../boot.mjs";
import { lib_html$esc as esc, lib_html$sanitizeSvg as sanitizeSvg, lib_html$emptyState as emptyState } from "../boot.mjs";
import { drawStudyVisuals } from '../lib/study-visuals.mjs';
import { studyLayout } from '../lib/study-layout.mjs';
import { chartSvg, tableColumns, headCell, bodyCell } from '../lib/output-render.mjs';
import { wireMarkCard, wireMarkPress } from '../lib/chart-card.mjs';
import { figureTokens } from '../lib/figure-style.mjs';
import { robLevel, robFill, ROB_PALETTE } from '../lib/rob-palette.mjs';
import { pagedList, wirePagedList, setListPage } from '../lib/paged-list.mjs';
import { store$useBackend as useBackend, store$load as load } from "../boot.mjs";
import { useModels } from '../lib/live-figure.mjs';
// the shell's one folder setter outside an open (named for the tests that use it too): the page's files, read only, are the open folder
import { lib_projects$__setActiveFolderForTest as useReadOnlyFolder } from "../boot.mjs";
import { registerAddon, addonJournalStyles } from '../lib/addons.mjs';
import { registeredManuscript, readerDocs, shownDoc, showDoc, modeOf, setMode } from '../views/manuscript-registered.mjs';
import { journalPreviewAvailable } from '../views/journal-preview.mjs';
import { mountReader, unmountReader } from '../views/manuscript-reader.mjs';
import { lib_journal_target$targetJournal as targetJournal } from "../boot.mjs";
import { store$get as get } from "../boot.mjs";
import { strategyOutline, outlineHtml, countKey } from '../lib/query-outline.mjs';
import { queryBlocks, blocksHtml, BLOCK_DIALECTS } from '../lib/query-blocks.mjs';
import { dialectOf } from '../lib/query-syntax.mjs';
import { abstractParts } from '../lib/paper-presentation.mjs';
import { lib_bib_names$authorList as authorList, lib_bib_names$authorLine as authorLine } from "../boot.mjs";
import { watchNarrow } from '../lib/narrow.mjs';
import { valueHtml, sourcesLine, wireSources, protocolReport, searchReport } from './results-report-view.mjs';
import { renderExplore, ask as askExplore } from '../lib/explore-view.mjs';
import { advisorHtml } from '../lib/advisor-view.mjs';
import { changeListHtml, listState, wireChangeList } from '../lib/change-list-view.mjs';
import { mountPowerChecks } from '../lib/analysis-power.mjs';
import { answerOnThisThread } from '../lib/explore-run.mjs';
import { mountExploreSource, useInputs } from '../lib/slide-explore.mjs';
import { scalesData, scalesPage, scalePage, studyScalesHtml, wireStudyScales, outputScalesHtml } from './results-scales-view.mjs';
import { overviewPage, openNote, printHtml } from './results-overview-view.mjs';
import { formatsOf, fileOf, save, allFiles } from './results-downloads.mjs';
import { chartPage } from './results-chart-view.mjs';
import { studyFilterController, given, indicationsOf, scalesOf, clearAct } from './results-study-filters.mjs';

const TABS = [['overview', 'Summary', 'home'], ['protocol', 'Protocol', 'protocol'], ['studies', 'Studies', 'library'], ['scales', 'Scales', 'extraction'], ['searches', 'Searches', 'literature'], ['outputs', 'Tables and figures', 'outputs'], ['syntheses', 'Syntheses', 'analysis'], ['explore', 'Explore', 'matrix'], ['advisor', 'Advisor', 'gauge'], ['slides', 'Slides', 'panels'], ['manuscript', 'Manuscript', 'manuscript']];
// a search's structure: its outline, its blocks as one search, or its blocks line by line (a numbered strategy's only)
const STRUCTURE = [['outline', 'Outline'], ['blocks', 'Blocks'], ['lines', 'By line']];
const PLACES = [['main', 'Main text'], ['supplement', 'Supplement'], ['', 'Not placed']];
const ORDERS = [['as', 'As exported'], ['up', 'Estimate, lowest first'], ['down', 'Estimate, highest first'], ['label', 'By label']];
const ROWS_PAGE = 50;
let snap = null;
let indicationLabel, scalesFor, studyFilterModel, studyFilterAct, wireStudyFilters, rowStudyFilter;
const nav = { tab: 'overview', deck: null, slide: 0, study: null, output: null, search: null, scale: null, arm: null, chart: false, q: { studies: '', outputs: '', searches: '', scales: '' }, rows: '', order: 'as', sort: null, as: 'outline' };
const day = iso => dayOf(iso);   // lib/dates.mjs: the app's own way of writing a day
const plural = (n, w) => `${n} ${n === 1 ? w : w.endsWith('y') ? `${w.slice(0, -1)}ies` : `${w}s`}`;
const has = (text, q) => !q || String(text || '').toLowerCase().includes(q.toLowerCase());
const bytesOf = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
const outputOf = id => snap.outputs.find(o => o.id === id) || null;
const studyOf = id => snap.studies.find(s => s.id === id) || null;

/**
 * A hover says a fact the page does not already show (plan §4.15j, "Hover"): a number's card, a chart mark, a risk-of-bias dot, and the name
 * of a button that shows only an icon. The shared parts give titles that repeat the words beside them (a crumb, a title, a row's detail,
 * "View: App") or explain what a press does ("Open details", "Sort by this column"); here those go, as the parts are drawn. A crumb the bar
 * cuts (the project's name) keeps its title, which holds the whole name; a title that names an element with no words of its own becomes its accessible name.
 */
const NO_TIP = new Set(['Open details', 'Sort by this column', 'Folders in between', 'Section', 'Kind']);
function quietTitle(el) {
  const t = el.getAttribute('title');
  if (t == null) return;
  const own = el.textContent.replace(/\s+/g, ' ').trim();
  if (el.matches('.ui-act:not([aria-haspopup])')) return;   // a bar's command: the bar folds its words to an icon where the row is narrow
  if (el.matches('[data-crumb="rv-home"]')) return;   // the project's name, which the bar cuts at 20ch: its title holds the whole
  if (own && own !== t && !NO_TIP.has(t) && !el.matches('h1, h2, h3, .ui-row-detail, .ui-crumb')) return;
  if (!own && !NO_TIP.has(t)) return;   // an icon's name
  if (!/[a-z]{2}/i.test(own) && !el.hasAttribute('aria-label')) el.setAttribute('aria-label', t === 'Folders in between' ? 'Rest of the path' : t);
  el.removeAttribute('title');
}
function quietTitles() {
  const all = root => { if (root.nodeType === 1) { if (root.hasAttribute('title')) quietTitle(root); root.querySelectorAll('[title]').forEach(quietTitle); } };
  all(document.body);
  new MutationObserver(list => { for (const m of list) { if (m.type === 'attributes') quietTitle(m.target); else m.addedNodes.forEach(all); } })
    .observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['title'] });
}

/** Starts the page: the snapshot from the page's own JSON, the journal styles the bundle carries (`journals`, the addon's module). */
export async function start({ journals = null } = {}) {
  // a module the page does not carry was asked for (app/results-viewer-build.mjs cuts it): what has a fallback used it, the rest is dropped
  addEventListener('unhandledrejection', e => { if (e.reason?.message === 'not part of the results page') e.preventDefault(); });
  // WebKit reports a layout that settles over two frames (the Journal view's pages, fitted to their box) as an error: nothing failed
  addEventListener('error', e => { if (/^ResizeObserver loop/.test(e.message || '')) { e.preventDefault(); e.stopImmediatePropagation(); } });
  snap = JSON.parse(window.__lykosResults);   // inflated by the page's loader (lib/results-page.mjs)
  ({ indicationLabel, scalesFor, studyFilterModel, studyFilterAct, wireStudyFilters, rowStudyFilter } = studyFilterController(snap, nav, {
    draw, pageEl: () => document.getElementById('rv-page'), byPlace,
    placesFor: () => new Map(printed().flatMap(p => p.parts.map(x => [x.id, p.place?.label]))),
  }));
  // a place without a number ("appendix") says where an item is, not which: each item its own entry, "Appendix table" (UX review items 4
  // and 5: 43 appendix tables read as one table of 43 parts)
  for (const o of snap.outputs || []) if (o.place?.label && !/\d/.test(o.place.label)) o.place = { ...o.place, unnumbered: true, label: `${o.place.label.charAt(0).toUpperCase()}${o.place.label.slice(1)} ${o.kind === 'figure' ? 'figure' : 'table'}` };
  // the journal styles' sheet is in the page already (lib/results-page.mjs): a style with no base loads nothing (views/journal-preview.mjs)
  if (journals) registerAddon('journals', journals, null);
  useModels(Object.fromEntries(snap.outputs.filter(o => o.model).map(o => [o.id, o.model])));
  const files = snap.files || {};
  // the supplement is a file beside the page (lib/results-page.mjs writeBeside): where it is, a part the page was given as it was written
  let besideAt = {};
  try { const t = await window.__lykosPart?.('rv-bes'); besideAt = t ? JSON.parse(t) : {}; } catch { /* a page from before: nothing beside it */ }
  besideOf = p => (snap.beside?.[p] && besideAt[p] ? { href: besideAt[p].split('/').map(encodeURIComponent).join('/'), name: snap.beside[p].name } : null);
  useReadOnlyFolder({
    beside: besideOf,
    kind: 'snapshot', name: 'Results page', can: {}, readOnly: true,
    read: async p => { if (!files[p]) throw new Error(`${p} is not in this page`); return bytesOf(files[p]); },
    stat: async p => (files[p] ? { exists: true, mtime: 1, size: Math.floor(files[p].length * 3 / 4) } : { exists: false }),
    list: async () => [],
    openExternal: async () => { throw new Error('this page holds no files to open'); },
  });
  useBackend({ channel: 'results-page', read: async () => snap.state, write: async () => ({}) });
  await load();
  // what changed since the page this one replaced: a part of its own, put in as the page was written (lib/results-page.mjs withChanges)
  try { const t = await window.__lykosPart?.('rv-chg'); snap.changes = t ? JSON.parse(t) : null; } catch { snap.changes = null; }
  // on paper: the Overview, every study and the protocol's statements, as sections (the tabs do not print)
  addEventListener('beforeprint', () => { document.getElementById('rv-print')?.remove(); const el = document.createElement('div'); el.id = 'rv-print'; el.className = 'rv-doc'; el.innerHTML = printHtml(scalesCtx, protocolReport(snap, scalesCtx)); document.body.append(el); });
  addEventListener('afterprint', () => document.getElementById('rv-print')?.remove());
  // a page's address opens that page (a link a co-author sends, a reload)
  const at = fromHash(); if (at) Object.assign(nav, at);
  try { history.scrollRestoration = 'manual'; history.replaceState({ rv: { ...nav, key: entry } }, '', hashOf(nav)); } catch { /* no history for a file */ }
  draw();
  quietTitles();
}

// One row of chrome, as the site's tools have it (query.html, cite.html): the brand and the project, then the page's head bar in the same row (its
// title the crumb's last part, a Back on a sub-page, its count, and the sections at its end); the page under it in a reading width.
function frame() {
  // the mark alone: the project's name is the path's first part, which the bar folds when the row is narrow (the owner, 17 Nov 2026: "when
  // screen is too narrow you can maybe remove the lykos part and even the name of the project")
  document.body.insertAdjacentHTML('afterbegin', `<header class="rv-brand"><span class="rv-logo" role="img" aria-label="Lykos"></span><div id="rv-head"></div></header><div class="rv-body" id="rv-page"></div>`);
  // measured from the start, so a reference's pane opens in its form (openRefPane)
  watchNarrow(document.querySelector('.rv-brand'), PANE_ROOM);
}
/**
 * The head bar: `title`, `back` ({ label, run }) on a sub-page, `status` (its count), `titleMenu` (the title is a picker: anchor => menu) and
 * `acts` (ActSpecs with run, before the sections); the sections are its switch.
 */
/** A section the snapshot holds: Scales, Explore and Syntheses only where the export made their parts. */
const shownTab = k => (k !== 'scales' || scalesData(snap)) && (k !== 'explore' || snap.explore) && (k !== 'syntheses' || snap.syntheses) && (k !== 'advisor' || snap.advisor) && (k !== 'slides' || snap.deck);
function titleBar({ title, back = null, status = '', titleMenu = null, acts = [] }) {
  const host = document.getElementById('rv-head');
  host.innerHTML = uiBar({ kind: 'head', label: 'Results page', id: 'rv-title-bar', cls: 'topbar', stack: false, switchAt: 'end', moreReserve: true,   // More keeps its place, so the switch stays put from page to page (UX review item 10)
    // a sub-page's way back: a Back button before the path, and its parent in the path ("Included studies / Uysal 2026"); the browser's
    // Back too (go keeps the page's history)
    lead: { ...(back ? { back: { id: 'rv-back', label: `Back to ${back.label}` } } : {}), crumbs: [{ id: 'rv-home', label: snap.about.project }, ...(back ? [{ id: 'rv-up', label: back.label }] : []), { id: 'rv-here', label: title }], level: 'h1', id: 'rv-title', ...(titleMenu ? { menu: true } : {}) },
    ...(status ? { status: { id: 'rv-status', text: status, ch: 24 } } : {}),
    ...(acts.length ? { actions: acts.map(({ run, ...a }) => a) } : {}),
    view: { id: 'rv-tab', label: 'Section', kind: 'segmented', attr: 'data-rv-tab', value: nav.tab, items: TABS.filter(([k]) => shownTab(k)).map(([k, label]) => [k, label]) } });
  // a sub-page's Back returns through the history when its section's list opened it, to where that list was left; else it opens the list
  const up = () => (history.state?.rv?.from === (back.from || `${nav.tab}:`) ? history.back() : back.run());
  if (back) host.querySelectorAll('[data-crumb="rv-up"], #rv-back').forEach(b => { b.onclick = up; });
  host.querySelectorAll('[data-crumb="rv-home"]').forEach(b => { b.onclick = () => go('overview'); });
  // the parts the bar folded into "…" (lib/ui-actions.mjs fitCrumbs), as a menu
  host.querySelectorAll('.ui-crumb-more').forEach(m => { m.onclick = () => showMenu(m, [...host.querySelectorAll('.ui-crumb[hidden]:not(.ui-crumb-more)')].map(b => ({ label: b.textContent, run: () => b.click() })), { align: 'start' }); });
  const pick = host.querySelector('#rv-title');
  if (titleMenu && pick) { pick.setAttribute('aria-label', `Switch document: ${pick.textContent.trim()}`); pick.onclick = () => titleMenu(pick); }
  for (const a of acts) { const b = host.querySelector(`[id="${a.id}"]`); if (b) b.onclick = () => a.run(b); }
  host.querySelectorAll('[data-rv-tab]').forEach(b => b.onclick = () => { if (b.dataset.rvTab !== nav.tab || nav.study || nav.output || nav.chart || nav.search != null || nav.scale) go(b.dataset.rvTab); });
}
// a switch too narrow for its buttons is one picker (lib/ui-actions.mjs viewHtml), which the app's responsive-switches.mjs opens and this page
// does itself: its buttons as a menu, the current one checked (UX review item 20: at 390 px a tap on Section or Kind opened nothing)
document.addEventListener('click', e => {
  const pick = e.target.closest?.('.ui-view-pick'), set = pick?.closest('.ui-view')?.querySelector(':scope>.ui-view-set'); if (!set) return;
  const on = b => b.getAttribute('aria-pressed') === 'true' || b.classList.contains('on');
  showMenu(pick, [...set.querySelectorAll(':scope>button')].map(b => ({ label: (b.querySelector(':scope>span') || b).textContent.trim(), checked: on(b), checkType: 'radio', disabled: b.disabled, run: () => b.click() })), { matchWidth: true });
});
/** What the page is a snapshot of: one quiet line at the foot of the studies list (the owner: not on every page). */
function aboutLine() {
  const a = snap.about, ms = a.manuscript;
  return `<p class="rv-line meta">${esc([`Snapshot of ${day(a.generated)}`, ms ? (ms.version ? `manuscript ${ms.version}` : ms.file) : '', a.journal, a.commit ? `Lykos ${a.commit}` : ''].filter(Boolean).join(', '))}</p>`;
}
function draw() {
  if (!document.getElementById('rv-page')) frame();
  const page = document.getElementById('rv-page');
  // the manuscript fills the window under the header, as the Manuscript page fills the app's view: the reader's own panes scroll
  page.classList.toggle('rv-fill', nav.tab === 'manuscript');
  // one width a template (UX review item 15): the documents and the lists in one reading column; a table, a figure, Make a figure and the
  // Manuscript's reader in the page's wide grid
  page.classList.toggle('rv-read', nav.tab !== 'manuscript' && nav.tab !== 'explore' && nav.tab !== 'syntheses' && nav.tab !== 'slides' && !(nav.tab === 'outputs' && (nav.output || nav.chart)));
  if (nav.tab !== 'manuscript') { unmountReader(); mountedOn = null; }
  if (nav.tab === 'studies') { if (nav.study) studyPage(page); else studiesPage(page); }
  else if (nav.tab === 'searches') { if (nav.search != null) searchPage(page); else searchesPage(page); }
  else if (nav.tab === 'outputs') { if (nav.chart) chartPage(page, chartCtx); else if (nav.output) outputPage(page); else outputsPage(page); }
  else if (nav.tab === 'protocol') protocolPage(page);
  else if (nav.tab === 'overview') overviewPage(page, scalesCtx);
  else if (nav.tab === 'explore') explorePage(page);
  else if (nav.tab === 'syntheses') synthesesPage(page);
  else if (nav.tab === 'advisor') advisorPage(page);
  else if (nav.tab === 'slides') slidesPage(page);
  else if (nav.tab === 'scales') { if (nav.scale) scalePage(page, scalesCtx); else scalesPage(page, scalesCtx); }
  else manuscriptPage(page);
  cueRegions(page);   // a figure wider than its column scrolls in its box, its end faded while more lies beyond (lib/ui-components.mjs)
}
// Where a page was left is its history entry's (the owner, 18 Nov 2026: "why the scroll place of one page persists in another"): a page
// opened (a section, a study, an output) starts at its top; Back, the browser's or the page's, returns to where that entry was left, and so
// does Forward; drawing the same page again (a filter, a sort) keeps its place. The body scrolls (results-viewer.css), not the window, so
// scrollY is always 0. Each entry has a key; where it was left is kept by key here (an entry left by Back can no longer be written) and in
// the entry itself as it is left by a new page, for a file opened again.
const pageScroller = () => document.body;
const pageY = () => pageScroller()?.scrollTop || 0;
const entryKey = () => `${Date.now().toString(36)}-${(keys += 1)}`;
let keys = 0, entry = entryKey();
const leftAt = new Map();
/** Scroll the page to `y`; a page still drawing its parts (a figure, a list) is tried again for a few frames until it is tall enough. */
function scrollPageTo(y, tries = 8) {
  const el = pageScroller(), at = entry; if (!el) return;
  el.scrollTop = y;
  if (y > 0 && el.scrollTop < y - 1 && tries > 0) requestAnimationFrame(() => { if (entry === at) scrollPageTo(y, tries - 1); });
}
const viewKey = () => `${nav.tab}:${nav.study ?? nav.output ?? nav.search ?? nav.scale ?? (nav.chart ? 'chart' : '')}`;
function go(tab, { deck = null, slide = 0, study = null, output = null, search = null, scale = null, arm = null, chart = false, fig = '', key = null, y = 0, back = null, rows = '', order = 'as', sort = null } = {}, { pop = false } = {}) {
  closePane();
  const from = viewKey(), left = pageY();
  leftAt.set(entry, left);
  // the entry left keeps its rows' search, order and sort, so Back returns to the table or figure as it was
  if (!pop) try { history.replaceState({ rv: { ...(history.state?.rv || { tab: nav.tab }), key: entry, y: left, rows: nav.rows, order: nav.order, sort: nav.sort } }, ''); } catch { /* no history for a file */ }
  // a page opened anew starts with no row search, its order and no sort; Back (a pop, or a study page's Back to its output) brings them again
  Object.assign(nav, { tab, deck, slide: Number(slide) || 0, study, output, search, scale, arm, chart: !!chart, fig: chart ? fig || '' : '', back, rows, order, sort });
  // each page an entry of the browser's history, so its Back (and a swipe back) returns here instead of leaving the file; `from` is the
  // page it was opened from, so the page's own Back goes back through the history when that page is its parent (titleBar)
  entry = pop && key ? key : entryKey();
  if (!pop) try { history.pushState({ rv: { tab, deck: nav.deck, slide: nav.slide, study, output, search, scale, arm, chart: !!chart, fig: nav.fig, key: entry, from, back: nav.back } }, '', hashOf(nav)); } catch { /* a browser that keeps no history for a file */ }
  draw();
  scrollPageTo(pop ? leftAt.get(entry) ?? y ?? 0 : y || 0);
}
addEventListener('popstate', e => { const to = e.state?.rv || fromHash(); if (to && snap) go(to.tab, to, { pop: true }); else if (snap) go('overview', {}, { pop: true }); });
/**
 * A page's address (UX review item 19): "#studies/<id>", "#outputs/<id>", "#searches/2", "#scales/<code>", "#outputs/figure", "#protocol";
 * a built figure adds its settings, "#outputs/figure/kind=grid&…" (./results-chart-view.mjs figureCode, written through chartCtx.address).
 */
const ID_KEYS = { studies: 'study', outputs: 'output', searches: 'search', scales: 'scale' };
function hashOf(n) { if (n.tab === 'slides' && n.deck) return `#slides/${encodeURIComponent(n.deck)}/${(n.slide || 0) + 1}`; const k = ID_KEYS[n.tab], id = k ? n[k] : null; return `#${n.tab}${id != null ? `/${encodeURIComponent(id)}` : n.chart ? `/figure${n.fig ? `/${encodeURIComponent(n.fig)}` : ''}` : ''}`; }
function fromHash(h = location.hash) {
  const [tab, raw, fig] = String(h || '').replace(/^#/, '').split('/'); if (!TABS.some(([k]) => k === tab)) return null;
  const id = raw == null || raw === '' ? null : decodeURIComponent(raw), k = ID_KEYS[tab];
  if (tab === 'slides') { const at = Number(fig); return { tab, deck: id, slide: Number.isInteger(at) && at > 0 ? at - 1 : 0 }; }
  if (tab === 'outputs' && id === 'figure') { let f = ''; try { f = fig ? decodeURIComponent(fig) : ''; } catch { /* a cut address */ } return { tab, chart: true, fig: f }; }
  return { tab, ...(k && id != null ? { [k]: k === 'search' ? Number(id) : id } : {}) };
}
/** A list's pager: the next page is read from its top. */
const pageTurn = id => () => { draw(); document.getElementById(id)?.closest('.rv-group, .ui-disclosure, .rv-body')?.scrollIntoView({ block: 'start' }); if (!document.getElementById(id)) scrollPageTo(0); };
/** A search field of a tools bar that keeps its caret across redraws. */
// what the Scales pages (./results-scales-view.mjs) draw with: this page's navigation, title bar and rows
const scalesCtx = { get snap() { return snap; }, nav, facetFilter, clearAct, go: (...a) => go(...a), draw: () => draw(), toTop: () => scrollPageTo(0), titleBar: o => titleBar(o), wireOpen: (...a) => wireOpen(...a),
  wireSearch: (...a) => wireSearch(...a), outputOf: id => outputOf(id), studyOf: id => studyOf(id), showPane: o => showPane(o), closePane: () => closePane(),
  pairsOf: rows => pairsOf(rows), cellTable: (...a) => cellTable(...a) };
function wireSearch(page, id, set) {
  const f = page.querySelector(`#${id}`); if (!f) return;
  f.oninput = () => { set(f.value); const at = f.selectionStart; draw(); const g = document.getElementById(id); if (g) { g.focus({ preventScroll: true }); g.setSelectionRange(at, at); } };
}

// ---- Studies -----------------------------------------------------------------------------------------------------------------------
/** An abstract whose section names ran into their text when it was imported ("BackgroundTrials of …", "TRD.MethodsParticipants"): each name on a line of its own with its colon, for abstractParts. */
const unglued = t => String(t || '').replace(/(^|[.!?)\]%]\s?)(Background|Objectives?|Aims?|Purpose|Methods|Results|Findings|Discussion|Conclusions?)(?=[A-Z])/g, '$1\n$2: ');
/**
 * One Filter menu for a page's single-choice filters (Scales, Searches), as the Studies bar has one: a submenu a filter, its choices with
 * their counts, the chosen one checked. A select a filter stacked the bar into rows where narrow; a menu folds into More.
 * facets: [{ key, label, any, value, choices: [[value, count]] }]; a filter with one choice and none chosen is left out.
 */
function facetFilter(id, facets, set) {
  const shown = facets.filter(f => f.choices.length > 1 || f.value);
  const items = () => shown.map(f => ({ label: f.label, meta: f.value || '', submenu: [{ label: f.any, checked: !f.value, run: () => set(f.key, '') },
    ...f.choices.map(([v, n]) => ({ label: v, meta: String(n), checked: f.value === v, run: () => set(f.key, v) }))] }));
  return { act: { id, label: 'Filter', icon: 'filter', menu: true, pressed: shown.some(f => f.value), disabled: !shown.length },
    wire: page => { const b = page.querySelector(`#${id}`); if (b) b.onclick = () => showMenu(b, items(), { align: 'start', minWidth: 220 }); } };
}

function studiesPage(page) {
  // twenty a page, in the order the reader picks (the owner: fifty a page "is hard to use"); by indication, a study of two in each
  const RANK = { high: 0, critical: 0, concerns: 1, low: 2 }, rank = s => RANK[robLevel(s.rob?.overall)] ?? 3;
  const sorts = { year: (a, b) => (Number(b.year) || 0) - (Number(a.year) || 0), author: (a, b) => String(a.label).localeCompare(String(b.label)), rob: (a, b) => rank(a) - rank(b) || String(a.label).localeCompare(String(b.label)) };
  const byClass = indicationLabel(), order = nav.studyOrder || (byClass ? 'indication' : 'year'), grouped = order === 'indication' && byClass;
  const sf = nav.sf ||= {}, q = nav.q.studies;
  const fm = studyFilterModel(snap.studies.filter(s => has(`${s.label} ${s.title} ${s.citation} ${indicationsOf(s).join(' ')} ${scalesFor(s).join(' ')}`, q)).map(s => s.id));
  const passes = s => has(`${s.label} ${s.title} ${s.citation} ${indicationsOf(s).join(' ')} ${scalesFor(s).join(' ')}`, q) && fm.passes(s);
  const list = snap.studies.filter(s => passes(s)).sort(sorts[order] || sorts.year);
  const active = fm.active + (q ? 1 : 0);
  const entries = grouped ? list.flatMap(s => (indicationsOf(s).length ? indicationsOf(s) : ['Not classed']).filter(g => !sf.cls?.length || sf.cls.includes(g)).map(g => ({ s, g }))).sort((a, b) => a.g.localeCompare(b.g) || (sorts.year)(a.s, b.s)) : list.map(s => ({ s, g: '' }));
  // grouped, a study is numbered within its class (the owner: "dont number the studies from 1 to all number among the same class")
  const seen = new Map(); entries.forEach(x => { x.n = (seen.get(x.g) || 0) + 1; seen.set(x.g, x.n); });
  const shown = pagedList('rv-studies', entries, { label: 'studies', size: 20 });
  // the paper's title names the row; its short label, citation and class under it (the owner: "why use Uysal 2026 as paper name")
  const row = x => uiRow({ attrs: { 'data-open-study': x.s.id, tabindex: '0' }, main: { html: `<span class="rv-row-title"><span class="rv-n">${x.n}</span>${esc(x.s.title || x.s.label)}</span>`,
    detail: [x.s.label, x.s.citation.replace(/, \d{4}$/, ''), grouped ? '' : indicationsOf(x.s).join(', ')].map(esc) },
    cells: [{ col: 'rob', kind: 'visual', html: robDots(x.s.rob) }] });
  const groups = [...new Set(shown.items.map(x => x.g))].map(g => [g, shown.items.filter(x => x.g === g)]);
  const list1 = groups.map(([g, xs]) => (g ? `<section class="rv-group"><h2>${esc(g)}<span class="meta"> ${seen.get(g)}</span></h2>` : '')
    + uiList({ id: `rv-study-list${g ? `-${g.replace(/\W+/g, '-')}` : ''}`, label: g || 'Included studies', cols: ['rob'], rows: xs.map(row) }) + (g ? '</section>' : '')).join('');
  // where the reader is: how many of the studies pass, else the rows shown of how many (the owner: "why i dont see any number")
  const range = shown.pages > 1 ? `${shown.offset + 1}–${shown.offset + shown.items.length} of ` : '';
  titleBar({ title: 'Included studies', status: active ? `${list.length} of ${plural(snap.studies.length, 'study')}` : `${range}${plural(snap.studies.length, 'study')}` });
  page.innerHTML = uiBar({ kind: 'tools', label: 'Find studies', filters: [{ type: 'search', id: 'rv-q-studies', label: 'Filter studies', placeholder: 'Filter studies', value: q },
    { type: 'select', id: 'rv-study-order', label: 'Order', options: [...(byClass ? [['indication', `By ${byClass.toLowerCase()}`]] : []), ['year', 'Newest first'], ['author', 'Author A–Z'], ['rob', 'Risk of bias, high first']], value: order }],
    actions: [studyFilterAct(fm), clearAct('rv-sf-clear', active)] })
    + (list.length ? list1 + shown.pager + aboutLine() : emptyState({ icon: 'search', title: 'No study matches', detail: 'Clear a filter to see more studies' }));
  const turn = () => { setListPage('rv-studies', 1); };
  wireSearch(page, 'rv-q-studies', v => { nav.q.studies = v; turn(); });
  const pick = page.querySelector('#rv-study-order'); if (pick) pick.onchange = () => { nav.studyOrder = pick.value; turn(); draw(); };
  wireStudyFilters(page, fm, turn);
  page.querySelector('#rv-sf-clear').onclick = () => { nav.sf = {}; nav.q.studies = ''; turn(); draw(); };
  wirePagedList(page, 'rv-studies', () => { draw(); scrollPageTo(0); });
  wireOpen(page, '[data-open-study]', el => go('studies', { study: el.dataset.openStudy }));
}

/** A judgement's colour: the figures' own traffic light (lib/figure-style.mjs tokens), so a dot and a figure's cell agree (UX review item 9). */
let robTokens = null;
const robColor = l => robFill(robTokens ||= figureTokens(null, { medium: 'screen' }), l) || ROB_PALETTE[l];
/** The dot before a judgement's word, in a study's table and in a risk-of-bias table's cells (UX review item 9); none beside a word that is no judgement. */
const robMark = word => { const l = robLevel(word); return l === 'na' || (l === 'ninfo' && !/\bno information\b/i.test(word)) ? '' : `<span class="rv-rob" style="background:${robColor(l)}" aria-hidden="true"></span>`; };
/** A study's risk of bias in a row: one dot a domain in the conventional colours, then the overall judgement in words. */
function robDots(rob) {
  if (!rob) return '<span class="meta">Not appraised</span>';
  const dot = (label, word) => { const l = robLevel(word); return `<span class="rv-rob" role="img" aria-label="${esc(`${label}: ${word || 'not judged'}`)}" title="${esc(`${label}: ${word || 'not judged'}`)}" style="background:${l ? robColor(l) : 'transparent'}"></span>`; };
  return `<span class="rv-rob-set">${rob.rows.map(r => dot(r.label, r.level)).join('')}<span class="rv-rob-overall">${esc(rob.overall || 'No overall')}</span></span>`;
}
/** A row that opens what it names: a press anywhere on it, or Enter on it. */
function wireOpen(page, sel, open) {
  page.querySelectorAll(sel).forEach(el => {
    el.onclick = e => { if (!e.target.closest('a, input, select, button:not([data-open-study]):not([data-open-output]):not([data-open-search])')) open(el); };
    el.onkeydown = e => { if (e.key === 'Enter') open(el); };
  });
}
const cellTable = (label, head, rows, sticky = false) => tableRegion({ label, sticky, html: `<table class="out-table"><thead><tr>${head.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>` });
const pairsOf = rows => `<dl class="rv-pairs">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
const twinHtml = t => valueHtml(t.main) + t.also.map(r => `<span class="rv-also meta">${valueHtml(r)}</span>`).join('');

let studyAddon;
function studyAddonReady() {
  return studyAddon ||= (async () => {
    const js = await window.__lykosPart?.('rv-neuro');
    if (!js) return;
    const script = document.createElement('script');
    script.textContent = js;
    document.body.append(script);
    registerAddon('neuro', { studyVisuals: window.__lykosNeuro });
    script.remove();
    delete window.__lykosNeuro;
  })();
}

function studyPage(page) {
  // sp: the study of the results snapshot (its values grouped for print), not a project
  const sp = studyOf(nav.study); if (!sp) { nav.study = null; draw(); return; }
  const rob = sp.rob ? cellTable(`Risk of bias of ${sp.label}`, ['Domain', 'Judgment'], [...sp.rob.rows.map(r => `<tr><td>${esc(r.label)}</td><td>${robMark(r.level)}${esc(r.level || 'Not judged')}</td></tr>`),
    ...(sp.rob.overall ? [`<tr><td><strong>Overall</strong></td><td>${robMark(sp.rob.overall)}<strong>${esc(sp.rob.overall)}</strong></td></tr>`] : [])]) : '<p class="meta">No risk-of-bias judgement</p>';
  const used = sp.outputs.map(outputOf).filter(Boolean);
  // opened from a table or figure (its details pane's Open study page), its Back names that output and returns to it as it was left
  const b = nav.back?.output && outputOf(nav.back.output) ? nav.back : null;
  titleBar({ title: sp.label || sp.title, back: b ? { label: b.label, from: `outputs:${b.output}`, run: () => go('outputs', { output: b.output, rows: b.rows, order: b.order, sort: b.sort, y: b.y }) } : { label: 'Included studies', run: () => go('studies') },
    acts: [noteAct(`study:${sp.id}`, sp.label || sp.title)] });
  const link = (href, text) => `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>`;
  const lay = studyLayout(sp, cellTable), scales = scalesOf(sp), classes = indicationsOf(sp);
  // the paper's facts as a record has them, each on its line; text escaped and links built apart, never told apart by looking at the string
  const facts = [['Journal', sp.journal ? esc(sp.journal) : ''], ['Year', sp.year ? esc(String(sp.year)) : ''], ['DOI', sp.doi ? link(`https://doi.org/${encodeURI(sp.doi)}`, sp.doi) : ''],
    ['PubMed', sp.pmid ? link(`https://pubmed.ncbi.nlm.nih.gov/${encodeURIComponent(sp.pmid)}/`, sp.pmid) : ''], [indicationLabel() || 'Indication', esc(classes.join(', '))],
    [scales.length === 1 ? 'Scale' : 'Scales', esc(scales.join(', '))], ['Risk of bias', sp.rob ? robDots(sp.rob) : '']].filter(([, v]) => v);
  // where it is used: one line a table or figure, the first five, the rest behind Show all
  const useRow = o => uiRow({ attrs: { 'data-open-output': o.id, tabindex: '0' }, main: { html: `<span class="rv-row-title">${o.place?.label ? `${esc(o.place.label)}. ` : ''}${esc(o.title)}</span>` }, cells: [{ col: 'kind', kind: 'text', ch: 12, html: esc(placeText(o)) }] });
  const uses = used.length ? uiList({ id: 'rv-study-uses', label: `Outputs that use ${sp.label}`, cols: ['kind'], rows: used.slice(0, 5).map(useRow) })
    + (used.length > 5 ? disclosure({ title: 'Show all', count: used.length, body: uiList({ id: 'rv-study-uses-more', label: `More outputs that use ${sp.label}`, cols: ['kind'], rows: used.slice(5).map(useRow) }) }) : '') : '<p class="meta">In no saved table or figure</p>';
  // the paper first (its title, authors, record, abstract), then what the review read from it, then where the review used it
  page.innerHTML = `<div class="rv-doc rv-study"><h2 class="rv-study-title">${esc(sp.title || sp.label)}</h2>`
    + (sp.authors ? `<p class="meta">${esc(sp.authors)}</p>` : '')
    + pairsOf(facts)
    + '<div data-study-visuals></div>'
    // the author's own sections (Background, Methods …), as the app's reference panel shows them (lib/paper-presentation.mjs)
    + (sp.abstract ? `<h2>Abstract</h2><div class="rv-abstract">${abstractParts(unglued(sp.abstract)).map(x => `<p>${x.label ? `<strong>${esc(x.label.charAt(0) + x.label.slice(1).toLowerCase())}</strong> ` : ''}${esc(x.text)}</p>`).join('')}</div>` : '')
    + lay.sections.map(([name, xs]) => `<h2>${esc(name)}</h2>${pairsOf(xs.map(t => [t.label, twinHtml(t)]))}`).join('')
    + (lay.armTable ? `<h2>Arms</h2>${lay.armTable}` : '')
    + (lay.outTable ? `<h2>Outcomes<span class="meta"> ${lay.outcomes}</span></h2><div class="rv-wide">${lay.outTable}</div>` : '')
    // its scales as the review treats them: each sham arm's SMCR and where it stands, a way to the scale's page and how the SMCR was made
    + (studyScalesHtml(snap, sp.id) ? `<h2>Scales in the analyses</h2>${studyScalesHtml(snap, sp.id)}` : '')
    + `<h2>Risk of bias${sp.rob?.tool ? `, ${esc(sp.rob.tool)}` : ''}</h2>${rob}`
    + `<h2>Where it is used</h2>${sp.analyses.length ? `<p>Pooled in ${esc(sp.analyses.join(', '))}</p>` : ''}${uses}`
    // every value as it was extracted, by its group, closed: the sections and tables above lay out the usual ones, not every field
    + (sp.values.length ? `<h2>All extracted values</h2>${sp.values.map(g => disclosure({ title: g.group, count: g.rows.length, body: pairsOf(g.rows.map(r => [r.label, valueHtml(r)])) })).join('')}${sourcesLine(snap)}` : '')
    + (sp.companions.length ? `<h2>Other reports of this trial</h2><ul>${sp.companions.map(c => `<li>${esc(c.label)}${c.title && c.title !== c.label ? `<span class="meta">, ${esc(c.title)}</span>` : ''}</li>`).join('')}</ul>` : '')
    + '</div>';
  const visual = page.querySelector('[data-study-visuals]');
  studyAddonReady().then(() => drawStudyVisuals(visual, sp)).catch(() => {});
  cueRegions(page);
  wireOutputLinks(page);
  wireStudyScales(page, scalesCtx);
  wireSources(page, scalesCtx, sp);
}

// ---- Protocol: the paper, its authors and target journal, the registration, the review question and the criteria by the codes the flow's
// reasons use (E1 …), as lib/results-page.mjs protocolOf took them; laid out as a study's page is, one reading column with a label column ---
const QUESTION = [['population', 'Population'], ['intervention', 'Intervention'], ['comparator', 'Comparator'], ['outcome', 'Outcome'], ['design', 'Design'], ['language', 'Language']];
function protocolPage(page) {
  const p = snap.protocol || {}, q = p.question || {}, criteria = p.criteria || [];
  titleBar({ title: 'Protocol' });
  const facts = [['Target journal', esc(p.journal || '')], ['Protocol title', esc(p.protocolTitle || '')]].filter(([, v]) => v);   // the registration: under Registration and declarations
  const authors = (p.authors || []).map(a => [`${a.name}${a.degrees ? `, ${a.degrees}` : ''}`, esc((a.affiliations || []).join('; '))]);
  const question = QUESTION.filter(([k]) => q[k]).map(([k, label]) => [label, esc(q[k])]);
  // a criterion by its code, as the flow's reasons and the screening name it; one that has no part at title and abstract says so (the
  // others apply at both stages: the flow's full-text reasons are mostly theirs)
  const codes = kind => { const xs = criteria.filter(c => c.kind === kind); return xs.length ? `<dl class="rv-pairs rv-codes">${xs.map(c => `<div><dt>${esc(c.id)}</dt><dd>${esc(c.text)}${c.stage === 'ft' ? '<span class="meta"> Full text only</span>' : ''}</dd></div>`).join('')}</dl>` : ''; };
  const inc = codes('include'), exc = codes('exclude');
  if (!p.title && !authors.length && !question.length && !criteria.length) { page.innerHTML = emptyState({ icon: 'protocol', title: 'No protocol', detail: 'The project holds no protocol' }); return; }
  page.innerHTML = `<div class="rv-doc rv-study rv-protocol">${p.title ? `<h2 class="rv-study-title">${esc(p.title)}</h2>` : ''}`
    + (facts.length ? pairsOf(facts) : '')
    + (authors.length ? `<h2>Authors</h2>${pairsOf(authors)}` : '')
    + (question.length ? `<h2>Review question</h2>${pairsOf(question)}` : '')
    + (inc ? `<h2>Inclusion criteria</h2>${inc}` : '')
    + (exc ? `<h2>Exclusion criteria</h2>${exc}` : '')
    + protocolReport(snap, scalesCtx)
    + '</div>';
}

// ---- Searches: each database's strategy as entered, its structure read as the database reads it (the Search inspector's Outline) and
// its Scratch-style blocks (the query visualizer's, lib/query-blocks.mjs); the records it found are not in the page ----------------------
const searchList = () => snap.searches?.list || [];
const dbOf = x => x.name || x.source;
/**
 * What tells one strategy from the others of its database: the lines most of them do not share (Sham ran CENTRAL once for each indication:
 * the indication's lines), or, in a one-line query, its words between the head and the tail most of them share. Empty when it stands alone.
 */
function differing(query, all) {
  const others = all.filter(q => q !== query), half = Math.max(1, Math.ceil(others.length / 2));
  if (!others.length) return '';
  const lines = q => q.split('\n').map(l => l.replace(/^#\d+\s*/, '').trim()).filter(l => l && !l.startsWith('# '));
  const me = lines(query);
  if (me.length > 1) {
    const sets = others.map(o => new Set(lines(o)));
    // a line that only combines others ("#17 AND #18") says nothing of its own
    return me.filter(l => sets.filter(x => x.has(l)).length < half && !/^[\s#\d()]*$/.test(l.replace(/\b(AND|OR|NOT)\b/g, '').replace(/\s(NOT|in)\s.*$/, ''))).join('\n');
  }
  const words = q => q.replace(/\s+/g, ' ').trim().split(' '), w = words(query), ow = others.map(words);
  let head = 0, tail = 0;
  while (head < w.length - 1 && ow.filter(o => o[head] === w[head]).length >= half) head++;
  while (tail < w.length - head - 1 && ow.filter(o => o[o.length - 1 - tail] === w[w.length - 1 - tail]).length >= half) tail++;
  return w.slice(head, w.length - tail).join(' ');
}
const STOP = new Set(['next', 'near', 'tiab', 'mesh', 'majr', 'title', 'with', 'from', 'term', 'terms', 'records', 'trials', 'kw', 'noexp']);
const tokens = q => new Set((String(q).toLowerCase().match(/[a-z][a-z'-]{3,}/g) || []).filter(w => !STOP.has(w)).map(w => w.slice(0, 6)));
/**
 * Each strategy's name, in a few words (the owner, 17 Nov 2026: "you know the searches are indication searches so show them"): the parts
 * the strategies name themselves ("Epilepsy: …" lines of a combined strategy) are the topics; a strategy is named by the topic whose own
 * terms its differing lines share most, else by its first heading or terms. A combined strategy is named by its parts; prose by itself.
 */
function strategyNames(list) {
  // a part's name heads its line, each name once in its strategy (a "Title:" on every line is a field, not a part)
  const partsNamed = q => { const ms = q.split('\n').map(l => /^([A-Z][\w'’ -]{2,40}):\s*(\S.*)$/.exec(l.replace(/^#\d+\s*/, '').trim())).filter(Boolean); return ms.length > 1 && new Set(ms.map(m => m[1])).size === ms.length ? ms : []; };
  const named = list.flatMap(x => partsNamed(x.query));
  const topics = new Map(); for (const m of named) topics.set(m[1], new Set([...(topics.get(m[1]) || []), ...tokens(`${m[1]} ${m[2]}`)]));
  const seen = new Map(); for (const t of topics.values()) for (const w of t) seen.set(w, (seen.get(w) || 0) + 1);
  for (const t of topics.values()) for (const w of [...t]) if (seen.get(w) > Math.max(1, topics.size / 3)) t.delete(w);
  const termName = d => { const m = /\[mh\s+"?([^"\]]+)"?\]|"([^"]+)"\[Mesh\]/i.exec(d); if (m) return m[1] || m[2];
    const t = d.replace(/\b[A-Z][A-Z_-]+\s*[=(:]/g, ' ').match(/"[^"]+"|[\p{L}][\p{L}\d'*-]+/gu) || [];
    return t.filter(w => !/^(AND|OR|NOT|NEXT|NEAR|ti|ab|kw)$/.test(w)).slice(0, 3).map(w => w.replace(/"/g, '')).join(', '); };
  const out = list.map(x => {
    const own = partsNamed(x.query).map(m => m[1]);
    if (own.length) return own.join(', ');
    const d = differing(x.query, list.filter(y => dbOf(y) === dbOf(x)).map(y => y.query)) || x.query.trim().split('\n')[0].replace(/^#\s*/, '');
    if (!/\b(OR|AND)\b|\[|=/.test(d)) return d.split(/(?<=\.)\s/)[0].replace(/:$/, '').slice(0, 120);
    const mine = tokens(d); let best = '', score = 0;
    for (const [name, t] of topics) { const n = [...t].filter(w => mine.has(w)).length; if (n > score) { best = name; score = n; } }
    return score >= 2 && score >= mine.size / 4 ? best : termName(d) || dbOf(x);
  });
  // a name twice in one database (a later run that added terms): each says the terms the other does not have
  const diffs = list.map(x => differing(x.query, list.filter(y => dbOf(y) === dbOf(x)).map(y => y.query)));
  const terms = d => (d.match(/"[^"]+"|\[mh\s+"?[^"\]]+"?\]|[\p{L}][\p{L}\d'*-]{3,}/gu) || []).map(w => w.replace(/^\[mh\s+|["\]]/g, '')).filter(w => !/^(AND|OR|NOT|NEXT|NEAR)$/.test(w));
  return out.map((name, i) => {
    const twins = out.map((n, j) => j).filter(j => j !== i && out[j] === name && dbOf(list[j]) === dbOf(list[i]));
    if (!twins.length) return name;
    const theirs = new Set(twins.flatMap(j => terms(diffs[j]).map(w => w.toLowerCase()))), extra = [...new Set(terms(diffs[i]).filter(w => !theirs.has(w.toLowerCase())))];
    return extra.length ? `${name}, with ${extra.slice(0, 3).join(', ')}` : name;
  });
}
let names = null;
const nameOf = i => (names ||= strategyNames(searchList()))[i];
const short = (t, n = 140) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

function searchesPage(page) {
  const list = searchList(), q = nav.q.searches || '', sq = nav.sq ||= {};
  const all = list.map((x, i) => ({ ...x, i, label: nameOf(i), diff: differing(x.query, list.filter(y => dbOf(y) === dbOf(x)).map(y => y.query)) }));
  // the filters (the owner, 17 Nov 2026: "same for the searches"): the database and the day it was searched, each choice with its count;
  // the field reads the name and the query
  const FACETS = [['db', 'Database', dbOf, 'All databases'], ['date', 'Searched on', x => (x.date ? day(x.date) : 'Date not given'), 'Any date']];
  const passes = (x, skip = '') => has(`${dbOf(x)} ${x.label} ${x.platform} ${x.query}`, q) && FACETS.every(([k, , of]) => k === skip || !sq[k] || of(x) === sq[k]);
  const shown = all.filter(x => passes(x)), active = FACETS.filter(([k]) => sq[k]).length + (q ? 1 : 0);
  const filter = facetFilter('rv-sq-menu', FACETS.map(([k, label, of, any]) => { const n = new Map(); for (const x of all.filter(y => passes(y, k))) n.set(of(x), (n.get(of(x)) || 0) + 1);
    if (sq[k] && !n.has(sq[k])) n.set(sq[k], 0);
    return { key: k, label, any, value: sq[k] || '', choices: [...n.keys()].sort().map(v => [v, n.get(v)]) }; }), (k, v) => { sq[k] = v; draw(); });
  // a database a group, closed while it holds more than three (the owner's review: 54 rows to scroll); open while a filter is set
  const groups = [...new Set(shown.map(dbOf))].sort((a, b) => a.localeCompare(b)).map(name => [name, shown.filter(x => dbOf(x) === name)]);
  nav.searchOpen ||= {};
  titleBar({ title: 'Search strategies', status: active ? `${shown.length} of ${list.length}` : `${list.length} ${list.length === 1 ? 'strategy' : 'strategies'}` });
  // numbered within its database (the owner: "dont number … from 1 to all number among the same class", for the studies and the searches)
  const row = (x, k) => uiRow({ attrs: { 'data-open-search': x.i, tabindex: '0' }, main: { html: `<span class="rv-row-title"><span class="rv-n">${k + 1}</span>${esc(x.label)}</span>`,
    detail: [x.records != null ? plural(x.records, 'record') : '', x.date ? day(x.date) : '', [x.platform, x.version].filter(Boolean).join(' '), short((x.diff || x.query).replace(/\s+/g, ' '), 120)].map(esc) } });
  page.innerHTML = uiBar({ kind: 'tools', label: 'Filter search strategies', filters: [{ type: 'search', id: 'rv-q-searches', label: 'Filter search strategies', placeholder: 'Filter by name or query', value: q }],
    actions: [filter.act, clearAct('rv-sq-clear', active)] })
    + (groups.length ? groups.map(([name, xs]) => disclosure({ title: name, count: xs.length, open: active ? true : nav.searchOpen[name] ?? xs.length <= 3, attrs: { 'data-rv-db': name },
      body: uiList({ id: `rv-search-${xs[0].i}`, label: name, rows: xs.map(row) }) })).join('')
      : emptyState({ icon: 'search', title: list.length ? 'No strategy matches' : 'No search strategy', detail: list.length ? 'Clear a filter to see more strategies' : 'The review reports no database search' }))
    + (active ? '' : searchReport(snap, scalesCtx));
  wireSearch(page, 'rv-q-searches', v => { nav.q.searches = v; });
  filter.wire(page);
  page.querySelector('#rv-sq-clear').onclick = () => { nav.sq = {}; nav.q.searches = ''; draw(); };
  page.querySelectorAll('details[data-rv-db]').forEach(d => d.addEventListener('toggle', () => { if (!active) nav.searchOpen[d.dataset.rvDb] = d.open; }));
  wireOpen(page, '[data-open-search]', el => go('searches', { search: Number(el.dataset.openSearch) }));
}
function searchPage(page) {
  const x = searchList()[nav.search]; if (!x) { nav.search = null; draw(); return; }
  const dialect = dialectOf(x.source, x.query), mesh = snap.searches.mesh || {}, counts = snap.searches.counts || {};
  const model = queryBlocks(x.query, { dialect: BLOCK_DIALECTS.includes(dialect) ? dialect : '' }), numbered = !!model.numbered;
  const as = nav.as === 'lines' && !numbered ? 'blocks' : nav.as;
  const structure = as === 'outline' ? outlineHtml(strategyOutline(x.query, { source: x.source, mesh, count: l => counts[countKey('pubmed', l.query)] || null }), { id: 'rv-outline', label: 'Query structure' })
    : `<div class="qv-blocks qo-blocks">${blocksHtml(model, { view: as === 'lines' ? 'lines' : 'combined' })}</div>`;
  // its records and day in the title bar, its platform on the strategy as entered; one tools bar: the structure's view, Copy (the owner:
  // one row of controls)
  titleBar({ title: short(nameOf(nav.search), 60), back: { label: 'Search strategies', run: () => go('searches') },
    status: [x.records != null ? plural(x.records, 'record') : '', x.date ? day(x.date) : ''].filter(Boolean).join(', ') });
  // its structure first, read as the database reads it; the strategy as entered closed under it (the owner's review: it pushed the outline away)
  page.innerHTML = uiBar({ kind: 'tools', label: 'Query structure', view: { id: 'rv-as', label: 'Query structure', attr: 'data-rv-as', kind: 'segmented', value: as, items: numbered ? STRUCTURE : STRUCTURE.slice(0, 2) },
    actions: [{ id: 'rv-copy', label: 'Copy query', icon: 'copy' }], message: { id: 'rv-copied', text: '' } })
    + `<div class="rv-doc"><div class="rv-structure">${structure}</div>`
    + disclosure({ title: 'As entered', count: x.query.split('\n').length, meta: [dbOf(x), x.platform, x.version].filter(Boolean).join(' '), open: !!nav.entered, attrs: { 'data-rv-entered': '' },
      body: `<pre class="rv-query" aria-label="The strategy as entered">${esc(x.query)}</pre>` })
    + '</div>';
  page.querySelectorAll('[data-rv-as]').forEach(b => b.onclick = () => { nav.as = b.dataset.rvAs; draw(); });
  page.querySelector('[data-rv-entered]').addEventListener('toggle', e => { nav.entered = e.target.open; });
  // Copy: the clipboard where the browser gives it to a file's page, else the text selected for ⌘C
  page.querySelector('#rv-copy').onclick = async () => {
    const said = page.querySelector('#rv-copied'), pre = page.querySelector('.rv-query');
    try { await navigator.clipboard.writeText(x.query); said.textContent = 'Copied'; }
    catch { getSelection().selectAllChildren(pre); said.textContent = document.execCommand?.('copy') ? 'Copied' : 'Selected: press ⌘C'; }
  };
  // a #n of the blocks goes to that line's script here, never through the address
  page.querySelector('.rv-structure').addEventListener('click', e => {
    const a = e.target.closest?.('a[href^="#qb-line-"]'); if (!a) return;
    e.preventDefault();
    page.querySelector(`[id="${CSS.escape(a.getAttribute('href').slice(1))}"]`)?.scrollIntoView({ block: 'nearest' });
  });
}

// ---- Tables and figures ------------------------------------------------------------------------------------------------------------
// The paper's numbering orders the list: Table 1, Table 2, Figure 1 …, then the appendix's, then what no place names
const placeOrder = l => { const m = /^(Appendix\s+|e)?(table|figure)\s+S?(\d+)/i.exec(l || ''); return m ? [m[1] ? 1 : 0, /table/i.test(m[2]) ? 0 : 1, Number(m[3])] : [2, 0, 0]; };
const byPlace = (a, b) => { const x = placeOrder(a.place?.label), y = placeOrder(b.place?.label); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };
/** The outputs as the paper prints them: one entry a place, its parts (a figure the paper sets in three) in their saved order. */
function printed() {
  const by = new Map();
  for (const o of snap.outputs) { const k = (!o.place?.unnumbered && o.place?.label) || `id:${o.id}`; if (!by.has(k)) by.set(k, []); by.get(k).push(o); }
  return [...by.values()].map(parts => ({ ...parts[0], parts })).sort(byPlace);
}
/** A table's or a figure's name in its title bar: its number, else its title ("Appendix table" names forty of them). */
const outputName = o => (!o.place?.unnumbered && o.place?.label) || o.title;
const partsOf = o => printed().find(p => p.parts.some(x => x.id === o.id))?.parts || [o];
const placeText = o => [o.kind === 'figure' ? 'Figure' : 'Table', o.parts?.length > 1 ? `${o.parts.length} parts` : '', o.model ? plural(o.model.result?.total ?? 0, 'row') : 'Not rendered'].filter(Boolean).join(', ');
const outputRow = o => uiRow({ attrs: { 'data-open-output': o.id, tabindex: '0' }, main: { html: `<span class="rv-row-title">${o.place?.label ? `${esc(o.place.label)}. ` : ''}${esc(o.title)}</span>`, detail: [placeText(o)].map(esc) } });
function wireOutputLinks(page) { wireOpen(page, '[data-open-output]', el => go('outputs', { output: el.dataset.openOutput })); }

const KINDS = [['', 'All'], ['table', 'Tables'], ['figure', 'Figures']];
function outputsPage(page) {
  const q = nav.q.outputs, kind = nav.kind || '', all = printed();
  const list = all.filter(o => (!kind || (o.kind === 'figure' ? 'figure' : 'table') === kind) && has(`${o.place?.label} ${o.parts.map(x => x.title).join(' ')}`, q));
  const groups = PLACES.map(([where, label]) => [where, label, list.filter(o => (o.place?.where || '') === where)]).filter(([, , os]) => os.length);
  // a place a group: the main text's open, a long one (the supplement's) closed until asked for (the owner's review: 44 rows to scroll); all open while filtered
  nav.outOpen ||= {};
  titleBar({ title: 'Tables and figures', status: q || kind ? `${list.length} of ${all.length}` : `${all.filter(o => o.place?.label).length} of ${all.length} in the paper`,   // one count with its meaning (UX review item 5)
    acts: [{ id: 'rv-charts', label: 'Make a figure', icon: 'scatter', role: 'secondary', run: () => go('outputs', { chart: true }) },
      ...(all.some(o => o.model) ? [{ id: 'rv-download-all', label: 'Download all', icon: 'download', role: 'secondary', run: downloadAll }] : [])] });
  page.innerHTML = uiBar({ kind: 'tools', label: 'Filter tables and figures', filters: [{ type: 'search', id: 'rv-q-outputs', label: 'Filter tables and figures', placeholder: 'Filter tables and figures', value: q }],
    view: { id: 'rv-kind', label: 'Kind', kind: 'segmented', attr: 'data-rv-kind', value: kind, items: KINDS }, actions: [clearAct('rv-out-clear', !!(q || kind))] })
    + (groups.length ? groups.map(([where, label, os]) => { const id = `rv-out-${where || 'none'}`, shown = pagedList(id, os, { label: 'items', size: 25 });
      return disclosure({ title: label, count: os.length, open: q || kind ? true : nav.outOpen[id] ?? (where === 'main' || os.length <= 10), attrs: { 'data-rv-place': id }, body: uiList({ id, label, rows: shown.items.map(outputRow) }) + shown.pager }); }).join('')
      : emptyState({ icon: 'search', title: 'No table or figure matches', detail: q }));
  wireSearch(page, 'rv-q-outputs', v => { nav.q.outputs = v; PLACES.forEach(([w]) => setListPage(`rv-out-${w || 'none'}`, 1)); });
  page.querySelectorAll('[data-rv-kind]').forEach(b => b.onclick = () => { nav.kind = b.dataset.rvKind; PLACES.forEach(([w]) => setListPage(`rv-out-${w || 'none'}`, 1)); draw(); });
  page.querySelector('#rv-out-clear').onclick = () => { nav.kind = ''; nav.q.outputs = ''; PLACES.forEach(([w]) => setListPage(`rv-out-${w || 'none'}`, 1)); draw(); };
  page.querySelectorAll('details[data-rv-place]').forEach(d => d.addEventListener('toggle', () => { if (!q && !kind) nav.outOpen[d.dataset.rvPlace] = d.open; }));
  PLACES.forEach(([w]) => wirePagedList(page, `rv-out-${w || 'none'}`, pageTurn(`rv-out-${w || 'none'}`)));
  wireOutputLinks(page);
}

/** A number a cell starts with ("0.34 (0.16 to 0.52)", "59/915", "−1.2"), for sorting; null when it starts with words. */
const leadNumber = v => { if (typeof v === 'number') return v; const m = /^\s*([−-]?\d+(?:\.\d+)?)/.exec(String(v ?? '')); return m ? Number(m[1].replace('−', '-')) : null; };
const median = xs => { const a = [...xs].sort((x, y) => x - y), h = a.length >> 1; return a.length % 2 ? a[h] : (a[h - 1] + a[h]) / 2; };
const num = v => (Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(2)).replace('-', '−');
/** The rows of a chart that have a label and an estimate (forest, bar, dot), which the figure's tools filter and order. */
const orderable = m => ['forest', 'bar', 'dot'].includes(m.chart?.type) && (m.chart.rows || []).some(r => typeof r.value === 'number');

/** The figure's model with the rows the tools leave: the pooled and interval rows go while the rows are not the exported ones. */
function shownFigure(m, sf = null) {
  if (!orderable(m) || (!nav.rows && nav.order === 'as' && !sf?.active)) return { m, rows: null };
  const refs = m.result?.refs?.length === m.chart.rows.length ? m.result.refs : null;
  let rows = m.chart.rows.filter((r, i) => !r.pooled && !r.interval && has(`${r.label} ${r.group || ''}`, nav.rows) && (!sf?.active || (refs && sf.keep(refs[i]))));
  if (nav.order === 'up' || nav.order === 'down') {
    // within each group, so a group's heading still leads its rows
    const at = new Map(); rows.forEach(r => { if (!at.has(r.group ?? '')) at.set(r.group ?? '', at.size); });
    rows = [...rows].sort((a, b) => (at.get(a.group ?? '') - at.get(b.group ?? '')) || (nav.order === 'up' ? a.value - b.value : b.value - a.value));
  } else if (nav.order === 'label') rows = [...rows].sort((a, b) => String(a.label).localeCompare(String(b.label)));
  return { m: { ...m, chart: { ...m.chart, rows, units: rows.length + new Set(rows.map(r => r.group).filter(Boolean)).size } }, rows };
}

function outputPage(page) {
  const o = outputOf(nav.output); if (!o) { nav.output = null; draw(); return; }
  const parts = partsOf(o);
  // a printed item in parts: a select of its parts, first in the page's one tools bar with its search and study filters (a segmented
  // switch of 43 parts, the Sham review's risk of bias, did not fit and put the whole bar in its compact form)
  const part = parts.length > 1 ? [{ type: 'select', id: 'rv-part', label: 'Part', options: parts.map((x, i) => [x.id, `Part ${i + 1}`]), value: o.id }] : [];
  const m = o.model;
  titleBar({ title: outputName(o), back: { label: 'Tables and figures', run: () => go('outputs') }, status: m ? plural(m.result?.total ?? 0, 'row') : '', acts: [...(m ? [downloadAct(o, m)] : []), noteAct(`output:${o.id}`, outputName(o))] });
  if (!m) { page.innerHTML = emptyState({ icon: 'warn', title: 'Not rendered', detail: o.error || 'This output could not be rendered when the page was exported' }); return; }
  const notes = [...(m.notes || []), ...(/\s/.test(m.source || '') ? [m.source] : [])].map(n => `<p class="meta">${esc(n)}</p>`).join('') + reproLine(o.id) + outputScalesHtml(snap, o.id);
  if (o.kind === 'figure') figurePage(page, o, m, part, notes); else tablePage(page, o, m, part, notes);
  const pick = page.querySelector('#rv-part'); if (pick) pick.onchange = () => { if (pick.value !== o.id) go('outputs', { output: pick.value }); };
  page.querySelectorAll('[data-rv-open-scale]').forEach(b => { b.onclick = () => go('scales', { scale: b.dataset.rvOpenScale }); });
}

/**
 * What a figure's card says of a row: what the row does not show. Its estimate with its interval on one line ("−1.34 (−1.80 to −0.88)"), its
 * weight; not its name or group, which the row and its heading show, and not the pooled flags (the owner's review: one fact a line).
 */
function cardModel(m) {
  const cols = m.result?.columns || [], at = id => cols.findIndex(c => c.id === id), est = at('estimate'), lo = at('lo'), hi = at('hi');
  const interval = est >= 0 && lo >= 0 && hi >= 0, drop = new Set(['group', 'study', 'label', 'pooled', 'interval', ...(interval ? ['lo', 'hi'] : [])].map(at));
  const keep = cols.map((_, i) => i).filter(i => !drop.has(i));
  const show = v => (typeof v === 'number' ? num(v) : v);
  return { ...m, result: { ...m.result,
    columns: keep.map(i => (i === est && interval ? { ...cols[i], label: `Estimate (${(cols[lo].label || '').replace(/^Lower\s*/i, '') || 'interval'})` } : cols[i])),
    rows: m.result.rows.map(r => keep.map(i => (i === est && interval && typeof r[est] === 'number' ? `${num(r[est])} (${show(r[lo])} to ${show(r[hi])})` : r[i]))) } };
}
function figurePage(page, o, m, part, notes) {
  const sf = orderable(m) && m.result?.refs?.length === m.chart.rows.length ? rowStudyFilter(m.result.refs, undefined, { q: nav.rows }) : null;
  const tools = orderable(m), { m: shown, rows } = shownFigure(m, sf);
  const values = rows?.map(r => r.value).filter(v => typeof v === 'number') || [];
  const summary = rows ? `<p class="rv-summary" role="status">${values.length ? `${plural(values.length, 'row')} shown; median estimate ${num(median(values))}, range ${num(Math.min(...values))} to ${num(Math.max(...values))}; pooled rows hidden.` : 'No row matches.'}</p>` : '';
  page.innerHTML = (tools ? uiBar({ kind: 'tools', label: 'Rows of the figure',
    filters: [...part, { type: 'search', id: 'rv-rows', label: 'Filter rows', placeholder: 'Filter rows', value: nav.rows }, { type: 'select', id: 'rv-order', label: 'Order', options: ORDERS, value: nav.order }], actions: sf?.acts || [] })
    : part.length ? uiBar({ kind: 'tools', label: 'Part', filters: part }) : '')
    + `<div class="rv-doc"><p class="rv-study-title">${esc(o.title)}</p>${summary}<figure class="chart-fig out-chart"><div class="chart-svg" data-rv-chart></div></figure>${notes}</div>`;
  wireSearch(page, 'rv-rows', v => { nav.rows = v; });
  sf?.wire(page);
  const order = page.querySelector('#rv-order'); if (order) order.onchange = () => { nav.order = order.value; draw(); };
  const host = page.querySelector('[data-rv-chart]');
  if (!shown.chart?.rows?.length && rows) return;
  const paint = () => {
    const w = Math.round(host.clientWidth); if (!w || w === host._w) return; host._w = w;
    try { host.innerHTML = sanitizeSvg(chartSvg(shown, { width: w, style: figureTokens(null, { medium: 'screen' }) })); host.querySelectorAll('[data-row] > title, [data-row] title').forEach(t => t.remove()); }
    catch (err) { host.textContent = `The figure could not be drawn: ${err.message}`; }
    press?.focusable();   // every mark with studies behind it a tab stop, after each drawing
  };
  const labelOf = id => studyOf(id)?.label || (snap.state.papers || []).find(p => p.id === id)?.label || id;
  wireMarkCard(host, cardModel(shown), { labelOf });
  const press = wireMarkPress(host, shown, openMarked);
  watchWidth(host, paint, { now: true }); paint();
}

// a RoB 2 table's domains by their short names, not D1 to D5 (UX review item 12)
const ROB2_DOMAINS = ['Randomization', 'Deviations', 'Missing data', 'Measurement', 'Reporting'];
const robHeads = (o, cols) => (/\bRoB ?2\b/i.test(o.title) ? cols.map(c => { const d = /^D([1-5])$/.exec(c.label); return d ? { ...c, label: ROB2_DOMAINS[d[1] - 1] } : c; }) : cols);
function tablePage(page, o, m, part, notes) {
  const cols = robHeads(o, tableColumns(m)), q = nav.rows, sort = nav.sort;
  // a risk-of-bias table's judgements each with the traffic light's dot, as the Studies list and a study's page show them
  const robTable = /\bRoB\b|risk of bias/i.test(o.title);
  const robCell = (c, v, j) => { const mk = robTable && j && !c.long ? robMark(v) : ''; return mk ? bodyCell(c, v).replace(/^(<td[^>]*>)/, `$1${mk}`) : bodyCell(c, v); };
  const sf = rowStudyFilter(m.groups.flatMap(g => g.refs || []), () => m.groups.forEach((g, gi) => setListPage(`rv-t-${gi}`, 1)), { q });
  const kept = (g, r, i) => has(r.join(' '), q) && sf.keep(g.refs?.[i]);
  const body = m.groups.map((g, gi) => {
    let rows = g.cells.map((r, i) => ({ r, ref: g.refs?.[i], i })).filter(({ r, i }) => kept(g, r, i));
    if (sort) rows = [...rows].sort((a, b) => {
      const x = a.r[sort.col], y = b.r[sort.col], nx = leadNumber(x), ny = leadNumber(y);
      const c = nx != null && ny != null ? nx - ny : nx != null ? -1 : ny != null ? 1 : String(x ?? '').localeCompare(String(y ?? ''));
      return sort.dir === 'down' ? -c : c;
    });
    if (!rows.length) return '';
    const id = `rv-t-${gi}`, shown = pagedList(id, rows, { label: 'rows', size: ROWS_PAGE });
    const th = cols.map((c, j) => headCell(c).replace(/^<th([^>]*)>([\s\S]*)<\/th>$/, (all, at, inner) => `<th${at} aria-sort="${sort?.col === j ? (sort.dir === 'down' ? 'descending' : 'ascending') : 'none'}"><button type="button" class="rv-sort" data-sort="${j}">${inner}</button></th>`)).join('');
    // a row of one study opens it from its first cell, a row of several (a pool, a count, a subgroup) the list of them (plan §4.15j); a
    // group of one study (a risk-of-bias table's trial, its rows' first cells empty) opens it from its heading; a row with none says so
    const gIds = [...new Set((g.refs || []).flat())].filter(studyOf), head = m.grouped && gIds.length === 1 ? gIds[0] : '';
    const trs = shown.items.map(({ r, ref, i }) => {
      const ids = [...new Set(ref || [])].filter(studyOf), label = String(r[0] ?? '').trim();
      const one = label && ids.length === 1 ? ids[0] : '', many = label && ids.length > 1 ? ids : null;
      const first = v => (one ? uiLink({ label: String(v), attrs: { 'data-open-study': one, 'data-rv-row': `${gi}:${i}` } }) : uiLink({ label: String(v), attrs: { 'data-open-studies': many.join(' '), title: `${label}: ${plural(many.length, 'study')}` } }));
      return `<tr${ids.length ? ' data-rv-press' : ' data-no-studies'}>${r.map((v, j) => (j === 0 && (one || many) ? `<td>${first(v)}</td>` : robCell(cols[j], v, j))).join('')}</tr>`;
    }).join('');
    return `<section class="out-group">${m.grouped ? `<h3>${head ? uiLink({ label: g.label, attrs: { 'data-open-study': head } }) : esc(g.label)}<span class="meta"> (${rows.length})</span></h3>` : ''}${tableRegion({ label: g.label || o.title, sticky: true, html: `<table class="out-table"><thead><tr>${th}</tr></thead><tbody>${trs}</tbody></table>` })}${shown.pager}</section>`;
  }).join('');
  const total = m.groups.reduce((n, g) => n + g.cells.length, 0), left = m.groups.reduce((n, g) => n + g.cells.filter((r, i) => kept(g, r, i)).length, 0);
  titleBar({ title: outputName(o), back: { label: 'Tables and figures', run: () => go('outputs') }, status: q || sf.active ? `${left} of ${total}` : plural(total, 'row'), acts: [downloadAct(o, m), noteAct(`output:${o.id}`, outputName(o))] });
  page.innerHTML = uiBar({ kind: 'tools', label: 'Rows of the table', filters: [...part, { type: 'search', id: 'rv-rows', label: 'Filter rows', placeholder: 'Filter rows', value: q }], actions: sf.acts })
    + `<div class="rv-doc"><p class="rv-study-title">${esc(o.title)}</p>${body || '<p class="meta">No row matches</p>'}${notes}</div>`;
  wireSearch(page, 'rv-rows', v => { nav.rows = v; m.groups.forEach((g, gi) => setListPage(`rv-t-${gi}`, 1)); });
  sf.wire(page);
  page.querySelectorAll('[data-sort]').forEach(b => b.onclick = () => {
    const col = Number(b.dataset.sort);
    nav.sort = nav.sort?.col !== col ? { col, dir: 'up' } : nav.sort.dir === 'up' ? { col, dir: 'down' } : null;
    draw();
  });
  m.groups.forEach((g, gi) => wirePagedList(page, `rv-t-${gi}`, pageTurn(`rv-t-${gi}`)));
  cueRegions(page);   // columns beyond the right edge: the region's end fades (lib/ui-components.mjs)
  // a study opens in the details pane beside the table, which stays as it was; its row's values first (the owner, 19 Nov 2026: "when
  // clicked in a table and it opened the study i cannot go back to the same table")
  const rowCells = key => { const [gi, i] = String(key || '').split(':').map(Number), r = m.groups[gi]?.cells[i]; return r ? cols.map((c, j) => [c.label, r[j]]).filter(([, v]) => v != null && String(v).trim()) : []; };
  page.querySelectorAll('[data-open-study]').forEach(b => b.onclick = () => openStudy(b.dataset.openStudy, { cells: rowCells(b.dataset.rvRow) }));
  // the whole row opens what its first cell opens (the owner, 19 Nov 2026: "pressing on rows dont work just the title is clickable"); a row
  // whose first cell is empty (a risk-of-bias table's domains under their trial) opens its group's study
  page.querySelectorAll('tr[data-rv-press]').forEach(tr => { tr.onclick = e => { if (e.target.closest('a, button, input, select')) return;
    (tr.querySelector('[data-open-study], [data-open-studies]') || tr.closest('.out-group')?.querySelector('h3 [data-open-study]'))?.click(); }; });
  page.querySelectorAll('[data-open-studies]').forEach(b => b.onclick = () => openMarked({ ids: b.dataset.openStudies.split(' '), label: b.textContent.trim() }));
}

/** Whether the definition the page drew an output from is the one the manuscript's build drew (lib/results-report.mjs reproducePart). */
function reproLine(id) {
  const r = snap.report?.reproduce?.[id];
  if (!r) return '';
  const [v, now, was, at] = r;
  // one short provenance value, not how the app checks it (UX review item 11)
  const said = v === 'same' ? `Manuscript build${at ? `, ${day(`${at}T12:00:00Z`)}` : `, version ${now}`}`
    : v === 'changed' ? `Changed since the manuscript build (version ${was} there, ${now} here)` : 'Not in the manuscript';
  return `<p class="meta">${esc(said)}</p>`;
}
/** The title bar's command for the reader's own note on what the page shows (./results-overview-view.mjs). */
// Download (results-downloads.mjs): a table or figure as a file, made in the page from the model it holds; the title bar's status says how it went
const say = text => { const s = document.getElementById('rv-status'); if (s) s.textContent = text; };
// what Make a chart (./results-chart-view.mjs) draws with: this page's navigation, title bar and status
const chartCtx = { studySelection: nav, get printStyles() { return addonJournalStyles(); }, get snap() { return snap; }, go: (...a) => go(...a), draw: () => draw(), titleBar: o => titleBar(o), wireSearch: (...a) => wireSearch(...a), studyOf: id => studyOf(id), say, rowStudyFilter: refs => rowStudyFilter(refs), openMarked: x => openMarked(x),
  // a built figure's settings in the address (./results-chart-view.mjs figureCode): read once as the page opens, written after each draw
  get fig() { return nav.fig || ''; },
  address: code => { if (!nav.chart || nav.fig === code) return; nav.fig = code; try { history.replaceState({ rv: { ...(history.state?.rv || {}), fig: code } }, '', hashOf(nav)); } catch { /* no history for a file */ } } };
const downloadAct = (o, m) => ({ id: 'rv-download', label: 'Download', icon: 'download', role: 'secondary',
  run: b => showMenu(b, formatsOf(o.kind === 'figure' ? 'figure' : 'table', m.spec).map(([ext, label]) => ({ label, run: async () => {
    try { const f = await fileOf(o, m, ext); save(f); say(`Saved as ${label}`); } catch (err) { say(`Not saved: ${err.message}`); }
  } })), { align: 'end' }) });
async function downloadAll(b) {
  b.disabled = true;
  try {
    const f = await allFiles(printed().flatMap(p => p.parts), snap.about.project, { progress: (i, n) => say(`Preparing ${i + 1} of ${n}`) });
    save(f); say(f.failed.length ? `${f.count} files saved, ${f.failed.length} not` : `${f.count} files saved`);
  } catch (err) { say(`Not saved: ${err.message}`); }
  finally { b.disabled = false; }
}
const noteAct = (key, label, sections = () => []) => ({ id: 'rv-note-open', label: 'Your note', icon: 'note', role: 'secondary', run: () => openNote(scalesCtx, key, label, sections()) });

// ---- Manuscript ------------------------------------------------------------------------------------------------------------------
let mountedOn = null, besideOf = null;
function manuscriptPage(page) {
  const reg = registeredManuscript(get()), docs = readerDocs(reg);
  if (!docs.length) { titleBar({ title: 'Manuscript' }); page.innerHTML = emptyState({ icon: 'manuscript', title: 'No manuscript in this page', detail: 'The project had no registered Word manuscript when the page was exported' }); return; }
  const doc = shownDoc(reg), journal = journalPreviewAvailable(reg, doc, targetJournal(get()));
  // the supplement beside the page is a link, read in no view here (lib/results-page.mjs writeBeside)
  const beside = !!besideOf?.(doc.file), stored = beside ? 'app' : modeOf(doc), mode = stored === 'journal' && !journal ? 'app' : stored;
  const views = [['app', 'App'], ['word', 'Pages'], ...(journal ? [['journal', 'Journal']] : [])];
  const redraw = () => { closePane(); mountedOn = null; draw(); };
  // as the app's title bar has them (views/manuscript.mjs page): the title picks the document, View picks how it is read
  titleBar({ title: doc.label,
    ...(docs.length > 1 ? { titleMenu: a => showMenu(a, docs.map(d => ({ label: d.label, checked: d.key === doc.key, checkType: 'radio', run: () => { showDoc(d.key); redraw(); } })), { align: 'start', minWidth: 180 }) } : {}),
    acts: [noteAct(`manuscript:${doc.key}`, doc.label, () => [...page.querySelectorAll('.rv-reader :is(h1, h2)')].map(h => h.textContent.trim()).filter(Boolean).slice(0, 60).map(h => [`manuscript:${doc.key}:${h}`, h])),
      ...(beside ? [] : [{ id: 'rv-ms-view', label: `View: ${views.find(([k]) => k === mode)[1]}`, menu: true,
      run: a => showMenu(a, views.map(([k, label]) => ({ label, checked: k === mode, checkType: 'radio', run: () => { if (k !== mode) { setMode(k, doc); redraw(); } } })), { minWidth: 160 }) }])] });
  const key = `${doc.file}|${mode}`;
  if (mountedOn?.key !== key || !page.querySelector('.rv-reader')) {
    page.innerHTML = '<div class="view rv-reader"></div>';
    unmountReader();
    mountReader(page.querySelector('.rv-reader'), reg, readerCtx);
    mountedOn = { key };
  }
}

// ---- a reference's details ------------------------------------------------------------------------------------------------------
// The app opens a reference in its side panel (views/manuscript-reference.mjs), which looks it up and edits the cited works; the page has
// its own read-only pane in the same shape: a head, the publication, its abstract, a foot (the owner, 17 Nov 2026: "dont add a nonworking
// thing into html but here we can add a small details pane"). It stands beside the text while the text keeps its room, else it is a sheet
// over the page, as the app's inspector is: the header row is measured (lib/narrow.mjs, data-narrow below the pane's 400 px and the text's
// 600) and the stylesheet keys on it; the header spans the window whatever the pane takes, so the pane never decides its own form.
const PANE_ROOM = 1000;
let pane = null;
function closePane() { pane?.remove(); pane = null; }
addEventListener('keydown', e => { if (e.key === 'Escape' && pane) closePane(); });
/**
 * A cited work's details, { key, text, paper } as the reader gives them (views/manuscript-reader.mjs openRef): an included paper's record
 * (title, authors, journal, year, volume, issue and pages, its DOI and PubMed links), its abstract and its page in Studies; a work the review
 * did not include, its reference as the manuscript gives it. What the page does not hold is left out.
 */
function openRefPane({ key = '', text = '', paper = '' } = {}) {
  const rec = paper ? (get().papers || []).find(p => p.id === paper) || null : null;
  if (!rec && !text) return;
  const study = rec ? studyOf(rec.reportOf || rec.id) : null;   // a companion report opens its trial's page
  const title = key ? `Reference ${key}` : rec?.label || 'Reference';
  let body = `<div class="study-pub"><p>${esc(text)}</p></div>`;
  if (rec) {
    // the publication line as the app's reference panel writes it: six authors, then et al.; journal, year;volume(issue):pages
    const names = authorList(rec.authors), shown = names.slice(0, 6).map(n => authorLine([n])).join(', ') + (names.length > 6 ? ', et al.' : '');
    const issue = `${rec.year || ''}${rec.volume ? `;${rec.volume}${rec.issue ? `(${rec.issue})` : ''}` : ''}${rec.pages ? `:${rec.pages}` : ''}`;
    const source = [String(rec.journal || '').trim(), issue].filter(Boolean).join(', ');
    const links = [rec.doi ? ['DOI', `https://doi.org/${encodeURI(String(rec.doi))}`] : null, rec.pmid ? ['PubMed', `https://pubmed.ncbi.nlm.nih.gov/${encodeURIComponent(rec.pmid)}/`] : null].filter(Boolean);
    // the abstract is the included study's (snap.studies); a companion report's own is not in the page
    const abs = study?.id === rec.id && study.abstract ? abstractParts(unglued(study.abstract)) : [];
    body = `<div class="study-pub">${rec.title ? `<p class="study-title">${esc(rec.title)}</p>` : ''}${shown ? `<p class="study-authors">${esc(shown)}</p>` : ''}`
      + `${source ? `<p class="study-source">${esc(source)}</p>` : ''}${links.length ? `<p class="study-links">${links.map(([l, h]) => `<a href="${esc(h)}" target="_blank" rel="noopener noreferrer">${l} ↗</a>`).join('')}</p>` : ''}</div>`
      + (abs.length ? `<section class="paper-sheet-abstract"><h4>Abstract</h4>${abs.map(x => `<div class="paper-abstract-part">${x.label ? `<h5>${esc(x.label.charAt(0) + x.label.slice(1).toLowerCase())}</h5>` : ''}<p>${esc(x.text)}</p></div>`).join('')}</section>` : '');
  }
  showPane({ title, body, actions: study ? [{ id: 'rv-pane-study', label: 'Open in Studies', role: 'primary', attrs: { 'data-rv-pane-study': study.id }, run: () => go('studies', { study: study.id }) }] : [] });
}
/** A pressed mark of a figure: one study opens on the Studies page; several (a grid's cell, a bar) are listed in the pane, each opening its page. */
function openMarked({ ids = [], label = '' }, again = false) {
  const list = [...new Set(ids)].filter(studyOf);
  if (list.length === 1) { openStudy(list[0], { label }); return; }
  if (!list.length) return;
  if (!again) setListPage('rv-pane-studies', 1);
  const shown = pagedList('rv-pane-studies', list, { label: 'studies', size: 25 });
  const p = showPane({ title: label || plural(list.length, 'study'), body: `<p class="meta">${esc(plural(list.length, 'study'))}</p>${uiList({ id: 'rv-pane-studies', label: 'Studies', rows: shown.items.map(id => uiRow({ attrs: { 'data-open-study': id, tabindex: '0' }, main: { html: `<span class="rv-row-title">${esc(studyOf(id).label || id)}</span>`, detail: [esc(studyOf(id).title || '')] } })) })}${shown.pager}` });
  wireOpen(p, '[data-open-study]', el => openStudy(el.dataset.openStudy, { label, list: () => openMarked({ ids, label }, true) }));
  wirePagedList(p, 'rv-pane-studies', () => openMarked({ ids, label }, true));
}
/**
 * A study pressed in a table, a figure or a list of a figure's studies, in the details pane: its citation, its record line, the values the
 * pressed row holds (`cells`, [label, value]) or the mark it was pressed on (`label`), its other uses, and Open study page, whose Back
 * returns to this output as it is now (its part, row search, order, sort and scroll: the page's history entry). `list` returns to the list
 * of studies it was picked from. Make a figure's marks reach it through chartCtx.openMarked.
 */
/** Syntheses (plan §4.15j, "Syntheses"): the run's list of analyses as the app's Syntheses › Change draws it, each figure and the design
 *  power made at export (lib/results-syntheses.mjs), so a press draws and fits nothing. */
const synList = listState();
function synthesesPage(page) {
  titleBar({ title: 'Syntheses' });
  const sy = snap.syntheses;
  if (!sy?.groups) { page.innerHTML = emptyState({ icon: 'matrix', title: 'This review has no change synthesis' }); return; }
  const html = () => changeListHtml(sy.groups, synList, { download: false });
  const figure = async (code, { group }) => sy.figures?.[code]?.[group] || null;
  page.innerHTML = html();
  wireChangeList(page, synList, { html, list: () => sy.groups, figure, fixedWidth: true, openStudy: id => openStudy(id),
    after: root => { const p = root.querySelector('[data-analysis-power]'); if (p && sy.power?.length) mountPowerChecks(p, sy.power.map(x => x.design), { results: sy.power.map(x => x.result || null) }); } });
}
/** Advisor (plan §4.15j, "Advisor"): the app's Analysis › Advisor from the advice the export made; an item Explore can answer opens
 *  Explore on that question. Its Questions are left out: they point to where the app does each thing. */
function advisorPage(page) {
  titleBar({ title: 'Advisor' });
  if (!snap.advisor) { page.innerHTML = emptyState({ icon: 'gauge', title: 'This review has no advice' }); return; }
  page.innerHTML = `<div class="rv-advisor">${advisorHtml(snap.advisor)}</div>`;
  page.querySelectorAll('[data-advisor-explore]').forEach(b => { b.onclick = () => { askExplore({ by: b.dataset.advisorExplore }); go('explore'); }; });
}
/**
 * Slides (plan §4.15j, "Slides"): a meeting deck one slide at a time, each drawn by the app's own code from what the page holds: a text
 * slide's words, an output's table or figure as Tables and figures draws it, and an Explore question answered on the page's rows (the post
 * hoc gap questions answered at export, lib/results-deck.mjs). Pasted pictures and typed tables are not in the page; the first slide says
 * how many were left out.
 */
let deckReady = false;
function slidesPage(page) {
  const part = snap.deck, decks = part?.decks || [];
  const d = decks.find(x => x.id === nav.deck) || decks.find(x => x.id === part?.active) || decks[0];
  if (!d) { titleBar({ title: 'Slides' }); page.innerHTML = emptyState({ icon: 'panels', title: 'This review has no slides' }); return; }
  const n = d.slides.length, at = Math.min(Math.max(0, nav.slide || 0), n - 1), sl = d.slides[at];
  nav.deck = d.id; nav.slide = at;
  const turn = i => go('slides', { deck: d.id, slide: i });
  titleBar({ title: d.title, status: `Slide ${at + 1} of ${n}`,
    titleMenu: decks.length > 1 ? anchor => showMenu(anchor, decks.map(x => ({ label: x.title, checked: x.id === d.id, checkType: 'radio', run: () => go('slides', { deck: x.id }) })), { align: 'start' }) : null });
  const left = at === 0 && d.left ? `<p class="meta rv-line">${esc(`${plural(d.left, 'slide')} of this deck ${d.left === 1 ? 'is' : 'are'} not in this page: pasted pictures and tables, and sources the page does not hold.`)}</p>` : '';
  page.innerHTML = uiBar({ kind: 'tools', label: 'Slides', filters: [{ type: 'select', id: 'rv-slide', label: 'Slide', options: d.slides.map((x, i) => [String(i), `${i + 1}. ${x.title || 'Untitled'}`]), value: String(at) }],
    actions: [{ id: 'rv-slide-prev', label: 'Previous slide', icon: 'chevron-left', role: 'secondary', disabled: at === 0 }, { id: 'rv-slide-next', label: 'Next slide', icon: 'chevron-right', role: 'secondary', disabled: at === n - 1 }] })
    + `<article class="rv-doc rv-slide" aria-label="Slide ${at + 1} of ${n}"><h2>${esc(sl.title || 'Untitled')}</h2><div class="rv-slide-body" data-rv-slide></div>`
    + (sl.caption ? `<p class="meta">${esc(sl.caption)}</p>` : '')
    + (sl.notes ? disclosure({ title: 'Speaker notes', body: `<p class="presentation-text">${esc(sl.notes)}</p>` }) : '') + left + '</article>';
  const pick = page.querySelector('#rv-slide'); if (pick) pick.onchange = () => turn(Number(pick.value));
  const prev = page.querySelector('#rv-slide-prev'), next = page.querySelector('#rv-slide-next');
  if (prev) prev.onclick = () => { if (at > 0) turn(at - 1); };
  if (next) next.onclick = () => { if (at < n - 1) turn(at + 1); };
  drawSlide(page.querySelector('[data-rv-slide]'), sl);
}
// the arrow keys turn the slides, as in the app's Talk view, unless a field or a menu has the keys
document.addEventListener('keydown', e => {
  if (nav.tab !== 'slides' || e.altKey || e.ctrlKey || e.metaKey || !['ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown'].includes(e.key)) return;
  if (e.target.closest?.('input, select, textarea, [role="menu"], [contenteditable="true"]')) return;
  const b = document.getElementById(e.key === 'ArrowLeft' || e.key === 'PageUp' ? 'rv-slide-prev' : 'rv-slide-next');
  if (b && !b.disabled) { e.preventDefault(); b.click(); }
});
function drawSlide(host, sl) {
  if (sl.kind === 'text') { host.innerHTML = `<p class="presentation-text">${esc(sl.text || '')}</p>`; return; }
  if (sl.kind === 'output') { slideOutput(host, outputOf(sl.source.slice(7))); return; }
  if (!deckReady) { deckReady = true; answerOnThisThread(); useInputs({ inputs: snap.explore, answers: snap.deck.answers || {} }); }
  if (!snap.explore) { host.innerHTML = '<p class="meta">This review has no change synthesis to ask</p>'; return; }
  host.classList.add('presentation-source');
  mountExploreSource(host, {}, sl.source, { title: sl.title })
    .catch(err => { if (host.isConnected) host.innerHTML = `<p class="meta">${esc(`This slide could not be drawn: ${String(err?.message || err).slice(0, 200)}`)}</p>`; });
}
/** An output's slide: its figure, its marks opening their studies, or its table's rows a page at a time; the whole of it one press away. */
function slideOutput(host, o) {
  const m = o?.model;
  if (!m) { host.innerHTML = `<p class="meta">${esc(o?.error || 'This output was not rendered when the page was exported')}</p>`; return; }
  const open = uiLink({ label: 'Open in Tables and figures', attrs: { 'data-rv-slide-open': o.id } });
  if (o.kind === 'figure') {
    host.innerHTML = `<figure class="chart-fig out-chart"><div class="chart-svg" data-rv-chart></div></figure><p class="meta">${open}</p>`;
    const box = host.querySelector('[data-rv-chart]');
    const paint = () => {
      const w = Math.round(box.clientWidth); if (!w || w === box._w) return; box._w = w;
      try { box.innerHTML = sanitizeSvg(chartSvg(m, { width: w, style: figureTokens(null, { medium: 'screen' }) })); box.querySelectorAll('[data-row] > title, [data-row] title').forEach(t => t.remove()); }
      catch (err) { box.textContent = `The figure could not be drawn: ${err.message}`; }
      press?.focusable();
    };
    const labelOf = id => studyOf(id)?.label || id;
    wireMarkCard(box, cardModel(m), { labelOf });
    const press = wireMarkPress(box, m, openMarked);
    watchWidth(box, paint, { now: true }); paint();
  } else {
    const cols = tableColumns(m), ids = gi => `rv-slide-t-${gi}`;
    const html = () => m.groups.map((g, gi) => {
      const rows = g.cells.map((r, i) => ({ r, i })), shown = pagedList(ids(gi), rows, { label: 'rows', size: 12 });
      const trs = shown.items.map(({ r }) => `<tr>${r.map((v, j) => bodyCell(cols[j], v)).join('')}</tr>`).join('');
      return `<section class="out-group">${m.grouped ? `<h3>${esc(g.label)}</h3>` : ''}${tableRegion({ label: g.label || o.title, sticky: true, html: `<table class="out-table"><thead><tr>${cols.map(headCell).join('')}</tr></thead><tbody>${trs}</tbody></table>` })}${shown.pager}</section>`;
    }).join('') + `<p class="meta">${open}</p>`;
    const paint = () => { host.innerHTML = html(); m.groups.forEach((g, gi) => wirePagedList(host, ids(gi), paint)); wire(); cueRegions(host); };
    const wire = () => host.querySelectorAll('[data-rv-slide-open]').forEach(b => { b.onclick = () => go('outputs', { output: b.dataset.rvSlideOpen }); });
    paint(); return;
  }
  host.querySelectorAll('[data-rv-slide-open]').forEach(b => { b.onclick = () => go('outputs', { output: b.dataset.rvSlideOpen }); });
}
/** Explore (plan §4.15j, "Explore"): the app's own Syntheses › Explore on the rows the export took, asked here and kept nowhere. */
function explorePage(page) {
  // the status slot is reserved, empty, for what a press says (Copy table: copied, or not)
  titleBar({ title: 'Explore', status: '\u00a0' });
  if (!snap.explore) { page.innerHTML = emptyState({ icon: 'matrix', title: 'This review has no change synthesis to explore' }); return; }
  answerOnThisThread();
  renderExplore(page, { inputs: snap.explore, readOnly: true, say, openStudyResults: (_, id) => openStudy(snap.explore.studyOf?.[id] || id) })
    .catch(err => { page.innerHTML = emptyState({ icon: 'warn', title: 'Explore could not be shown', detail: String(err?.message || err).slice(0, 200) }); });
}
function openStudy(id, { cells = [], label = '', list = null } = {}) {
  const s = studyOf(id); if (!s) return;
  const o = nav.tab === 'outputs' && nav.output ? outputOf(nav.output) : null;
  const facts = Object.fromEntries(studyLayout(s, cellTable).sections.flatMap(([, xs]) => xs).map(t => [t.label.toLowerCase(), t.main.text]));
  const record = [facts.design, indicationsOf(s).join(', '), facts.modality, facts['sham type']].filter(given).map(v => esc(String(v)));
  const uses = s.outputs.filter(x => x !== o?.id).map(outputOf).filter(Boolean);
  const body = `<div class="study-pub"><p class="study-title">${esc(s.title || s.label)}</p>${s.citation ? `<p class="meta">${esc(s.citation)}</p>` : ''}`
    + (record.length ? `<p>${record.join(', ')}</p>` : '') + (s.rob ? `<p>${robDots(s.rob)}</p>` : '') + '</div>'
    + (cells.length ? `<h4>${esc(o ? outputName(o) : 'Row')}</h4>${pairsOf(cells.map(([k, v]) => [k, esc(String(v))]))}` : label ? `<p class="meta">${esc(label)}</p>` : '')
    + (uses.length ? `<h4>${o ? 'Also used in' : 'Used in'}</h4>${uiList({ id: 'rv-pane-uses', label: `Outputs that use ${s.label}`, rows: uses.slice(0, 8).map(x => uiRow({ attrs: { 'data-open-output': x.id, tabindex: '0' },
      main: { html: `<span class="rv-row-title">${x.place?.label ? `${esc(x.place.label)}. ` : ''}${esc(x.title)}</span>` } })) })}` : '');
  const back = o ? { output: o.id, label: outputName(o), rows: nav.rows, order: nav.order, sort: nav.sort, y: pageY() } : null;
  const p = showPane({ title: s.label || s.title, body, actions: [...(list ? [{ id: 'rv-pane-list', label: 'Back to the list', icon: 'chevron-left', role: 'quiet', run: list }] : []),
    { id: 'rv-pane-open', label: 'Open study page', role: 'secondary', run: () => { closePane(); go('studies', { study: s.id, back }); } }] });
  wireOpen(p, '[data-open-output]', el => { closePane(); go('outputs', { output: el.dataset.openOutput }); });
}
/** A details pane beside the text (or a sheet where the row is narrow): `title`, its `body` (HTML), the foot's `actions` (ActSpecs with run). */
function showPane({ title, body, actions = [] }) {
  const head = uiBar({ kind: 'head', label: title, id: 'rv-pane-head', cls: 'insp-head', lead: { title, level: 'h3' },
    actions: [{ id: 'rv-pane-close', label: 'Close details', icon: 'close', role: 'quiet', plain: true }] });
  const foot = actions.length ? uiBar({ kind: 'foot', label: `${title} actions`, id: 'rv-pane-foot', cls: 'insp-foot', actions: actions.map(({ run, ...a }) => a) }) : '';
  closePane();
  pane = document.createElement('aside');
  pane.className = 'rv-pane'; pane.tabIndex = -1;
  pane.setAttribute('aria-label', `${title}, details`);
  pane.innerHTML = `<div class="study-details">${head}${body}${foot}</div>`;
  document.body.append(pane);
  pane.querySelector('#rv-pane-close').onclick = closePane;
  for (const a of actions) { const b = pane.querySelector(`[id="${a.id}"]`); if (b) b.onclick = () => a.run(b); }
  pane.focus({ preventScroll: true });
  return pane;
}
/**
 * A number's card (plan §4.15j, "Hover"): what the number is in words, made at export (lib/results-page.mjs numberCardsOf): the quantity or
 * the analysis result's section, its row or line, the table it is in. A number the export could not name has no mark and no card.
 */
function numberCard(ck) {
  const c = ck?.card;
  if (!c?.title) return '';
  return `<p class="msd-pop-title">${esc(c.title)}</p>${(c.lines || []).map(l => `<p class="msd-pop-line">${esc(l)}</p>`).join('')}`
    + (c.out && outputOf(c.out) ? `<p class="msd-pop-act"><button type="button" class="msd-out" data-out="${esc(c.out)}">Open in Tables and figures</button></p>` : '');
}
// what the reader asks of its view: a study it names opens on the Studies page; the rest of the app is not here
const readerCtx = {
  rerender: () => {}, refreshDetails: () => {}, openDetails: () => {}, refreshCounts: () => {},
  showStudy: id => { if (studyOf(id)) go('studies', { study: id }); },
  openStudyResults: (_, id) => { if (studyOf(id)) go('studies', { study: id }); },
  go: to => { if (to === 'outputs') go('outputs'); },
  // read-only options of the reader (views/manuscript-reader.mjs): the flow's counts made at export, the cards' words, a table opened here
  get flow() { return snap?.flow || null; },
  numberCard,
  openOutput: id => { if (outputOf(id)) go('outputs', { output: id }); },
  openRef: openRefPane,
};
