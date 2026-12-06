// Search: several bibliographic sources behind one query box (plan B1).
//
// The exact query, when it ran, the total reported and the number actually
// retrieved are recorded. A partial download is marked incomplete rather than
// counted as complete (plan B6) — the difference decides what a review may claim.
import { views_registry$REGISTRY as REGISTRY } from "../boot.mjs";
import { lib_lazy$lazyModule as lazyModule } from "../boot.mjs";
// The shell warms neighboring pages in idle time. Register Search's model actions only when the query editor opens.
const queryActions = lazyModule(() => Promise.all([import('../lib/aid.mjs'), import('../aid/search.mjs')]).then(([aid]) => aid), 'the query actions');
import { pagedItems, wireDataPager, resetPagedList } from '../lib/list-pager.mjs';
import { lib_paging$pagerBar as pagerBar } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar, lib_ui_actions$uiGroup as uiGroup, lib_ui_actions$uiList as uiList, lib_ui_actions$uiRow as uiRow, lib_ui_actions$uiRowEnd as uiRowEnd, lib_ui_actions$uiStatusLine as uiStatusLine, lib_ui_actions$uiSwap as uiSwap, lib_ui_actions$inspectorActions as inspectorActions } from "../boot.mjs";
import { watchNarrow } from '../lib/narrow.mjs';
import { lib_ui_components$tableRegion as tableRegion } from "../boot.mjs";
import { lib_dates$when as when, lib_dates$num as num, lib_dates$plural as plural } from "../boot.mjs";
import { searchSummary } from '../lib/search-summary.mjs';
import { lib_menu$showMenu as showMenu } from "../boot.mjs";
// The Library (82 modules of its own) loads when a record or a file goes there, not with the page (test/literature-graph.test.mjs)
const library = () => import('./library.mjs');
import { OUTSIDE_DATABASES, outsideEntry, mergeImported } from '../lib/search-outside.mjs';
import { runVersion, warningsOf, checkContext, runQuery, shownQuery } from '../lib/search-runs.mjs';
import { copyText } from '../lib/clipboard.mjs';
const openInVisualizer = (...a) => import('../lib/query-visualizer-link.mjs').then(m => m.openInVisualizer(...a));   // loads when pressed
import { database } from '../lib/databases.mjs';
import { closable } from '../lib/one-open.mjs';
import { hasQuerySyntax } from '../lib/query-view.mjs';
import { checkQuery } from '../lib/query-check.mjs';
import { runName, flowArms } from '../lib/prisma-counts.mjs';
import { dateField, wireDateField } from '../lib/date-picker.mjs';
import { lib_ui_components$formField as formField } from "../boot.mjs";
import * as coll from '../lib/collections.mjs';
import { lib_search_library$libraryIndex as libraryIndex, lib_search_library$canAddResult as canAddResult, lib_search_library$addSearchRecords as addSearchRecords, lib_search_library$libraryRecord as libraryRecord } from "../boot.mjs";
import { addAll, isDuePaused, resumable } from '../lib/search-run.mjs';
import { lib_limiter$onBudget as onBudget } from "../boot.mjs";
import { lib_jobs$running as running, lib_jobs$run as runJob } from "../boot.mjs";
import { lib_dialog$confirmAsk as confirmAsk, lib_dialog$formDialog as formDialog, lib_dialog$formValues as formValues } from "../boot.mjs";
import { store$get as get, store$update as update, store$withSections as withSections, store$getVersion as getVersion, store$projects as projects } from "../boot.mjs";
import { strategyOutline, outlineHtml as outlineList, countOf, countLines, storeLineCounts } from '../lib/query-outline.mjs';
import { meshCache } from '../lib/mesh-check.mjs';
import { lib_assistant$draftQuery as draftQuery } from "../boot.mjs";
import { configured } from '../lib/ai.mjs';
import { lib_html$esc as esc, lib_html$autoGrow as autoGrow, lib_html$emptyState as emptyState } from "../boot.mjs";
import { authorLine, authorList, journalShort } from '../lib/bib.mjs';
import { lib_icons$icon as icon } from "../boot.mjs";
import { lib_model_settings$settings as settings, lib_model_settings$modelFor as modelFor } from "../boot.mjs";
import { lib_native$inDesktop as inDesktop, lib_native$inHostedTab as inHostedTab } from "../boot.mjs";
import { SOURCES, source as sourceOf, runSearch, openalexBudget, eutilsJson } from '../lib/sources.mjs';
import { schedules, add as addSchedule, INTERVALS } from '../lib/schedule.mjs';
import { siteSource, SITES as ALL_SITES } from '../lib/site-search.mjs';
// Web of Science, Scopus and the Cochrane Library run in the desktop app's own browser window (views/site-search.mjs): a hosted tab does not offer them.
const SITES = inHostedTab() ? [] : ALL_SITES;
import { renderSitePanel, setSiteQuery, siteDraft, siteMenu, siteStrategy, translateInto } from './site-search.mjs';
// The other four tools load when one is chosen, and in idle time once Search is drawn, so a switch to one does not wait (toolNow)
const TOOL_MODULES = { chase: () => import('./citation-chase.mjs'), seeds: () => import('./seed-records.mjs'), strategy: () => import('./search-strategy.mjs'), living: () => import('./living-review.mjs') };
const tools = {}, toolLoading = {};
let prefetched = false;
const loadTool = id => (toolLoading[id] ||= TOOL_MODULES[id]().then(m => (tools[id] = m)));
/** The tool's module when it is here; else null, and it is asked for. */
const toolNow = id => { if (tools[id]) return tools[id]; loadTool(id).catch(() => { delete toolLoading[id]; }); return null; };
const prefetchTools = () => { const idle = globalThis.requestIdleCallback || (f => setTimeout(f, 200)); for (const id of Object.keys(TOOL_MODULES)) idle(() => { loadTool(id).catch(() => { delete toolLoading[id]; }); }, { timeout: 3000 }); };
import { undoPoint, offerUndo } from '../lib/undo-removal.mjs';
import { lib_text$isoDay as isoDay } from "../boot.mjs";

export const meta = { title: 'Literature', icon: 'literature' };
export const count = (...a) => REGISTRY.search.count(...a);

// The Literature tools: the title bar's view switch (page()), so the workspace keeps the full width for research.
const TOOL_LABELS = [
  ['search', 'Search'], ['chase', 'Citation chasing'], ['seeds', 'Seed records'],
  ['strategy', 'Strategy'], ['living', 'Living review'],
];
const TOOLS = TOOL_LABELS.map(([id]) => id);
export function select(id) { if (TOOLS.includes(id)) mode = id; }
/** Arrival from Needs attention (lib/arrive.mjs): a search not fully retrieved is in the search log, on the Search tool. */
export function arrive(a) { if (a?.kind === 'partial-search' || a?.kind === 'first-search') mode = 'search'; return false; }
export function selected() { syncState(); return mode; }

const PAGE = 25;
const SOURCE_ICONS = { pubmed: 'pubmed.ico', epmc: 'europepmc.png', crossref: 'crossref.ico', openalex: 'openalex.png', ctgov: 'ctg.svg', wos: 'wos.ico', scopus: 'scopus.png', cochrane: 'cochrane.png' };
const sourceImage = id => `<img class="source-favicon" src="./assets/sources/${SOURCE_ICONS[id]}" alt="" width="20" height="20">`;
// Field tags are PubMed's syntax, so the buttons only appear for PubMed.
const TAGS = [
  ['Title/Abstract', '[tiab]'], ['Title', '[ti]'], ['Author', '[au]'],
  ['Journal', '[ta]'], ['MeSH', '[mh]'], ['Type', '[pt]'],
];

let results = [], chosen = new Set(), lastQuery = '', activeQuery = '', total = 0;
let sourceId = 'pubmed', pageIndex = 0, destination = '';
const sourceCache = new Map();
// What is typed in the box, which is not yet the query that ran: paging
// continues lastQuery, while a redraw keeps what the person typed.
let draft = null;

/** What the person is looking at: the query in the box and the source it goes to. */
export function focus() {
  syncState();
  const box = document.querySelector('#q');
  const text = String(box ? box.value : draft ?? lastQuery).trim();
  const src = siteSource(sourceId) || sourceOf(sourceId);
  return { kind: 'query', source: src.id, label: src.name, text, detail: text ? '' : 'empty box' };
}
/**
 * Puts an accepted query in the box, and switches source when one is named.
 * Nothing runs: a search is a recorded action, so the person issues it.
 */
export function loadQuery(q, srcId) {
  syncState();
  if (srcId && srcId !== sourceId && [...SOURCES, ...SITES].some(o => o.id === srcId)) {
    sourceId = srcId; results = []; chosen = new Set(); total = 0; runIndex = null;
  }
  mode = 'search'; draft = String(q || '');
  const box = document.querySelector('#q');
  if (box) { box.value = draft; box.dispatchEvent(new Event('input')); }
}
/** The query in the box (or the draft kept while another tool is open) and the source it goes to. */
export function currentQuery() {
  syncState();
  const box = document.querySelector('#q'), src = siteSource(sourceId) || sourceOf(sourceId);
  return { text: String(box ? box.value : draft ?? lastQuery).trim(), label: src.name, source: src.id };
}
/** Adds text on a line of its own to the query, for the person to place. */
export function appendToQuery(text) {
  syncState();
  const cur = String(document.querySelector('#q')?.value ?? draft ?? lastQuery ?? '').trim();
  draft = cur ? `${cur}\n${text}` : String(text);
}
/** Puts a whole query in the box (from a tool that built it). */
export function replaceQuery(text) { syncState(); draft = String(text || ''); }
const NARROW_RESULTS = 640;   // px: the results table's five columns no longer fit beside the title
let mode = 'search';   // which of the Literature tools is open (the rail's selection)
let searchState = projects().current, searchSerial = 0;

// Keyed to the project, not the state object: another tab's save replaces
// that object, and must not throw away the query typed here.
function syncState() {
  const current = projects().current;
  if (searchState === current) return;
  searchState = current;
  results = []; chosen = new Set(); lastQuery = ''; activeQuery = '';
  total = 0; sourceId = 'pubmed'; pageIndex = 0; destination = ''; draft = null; sourceCache.clear(); runIndex = null; mode = 'search'; searchSerial++;
}

export function selection() {
  syncState();
  if (chosen.size !== 1) return null;
  const record = results.find(r => chosen.has(r.key));
  return record ? { ...record, source: sourceOf(sourceId).name } : null;
}

/** What the assistant is told about this view: the query in the box and the log. */
export function assistContext() {
  syncState();
  const runs = (get().searches || []).slice(-5);
  return [`Search: query in the box: ${lastQuery || '(empty)'}`,
    `${chosen.size} results selected; ${results.length} loaded of ${total} reported`,
    runs.length ? `Recent runs: ${runs.map(r => `${r.source || 'PubMed'} ${runQuery(r) ? `"${runQuery(r)}"` : '(query not recorded)'} → ${r.total ?? r.retrieved ?? '?'}`).join('; ')}` : 'No searches run'].join('\n');
}
let runIndex = null;   // the log entry this search owns, so paging updates it

// The log pages ten runs at a time, newest first.
const LOG_PAGE = 10;

/**
 * The library's records a logged search brought in: those its file or its run added, else (a run logged before records kept their
 * run) those that name its database, as PRISMA reads them (lib/prisma-counts.mjs flowArms).
 */
function runRecords(r) {
  const s = get(), base = f => String(f || '').split(/[\\/]/).pop(), file = base(r.file);
  const own = (s.papers || []).filter(p => (file && base(p.importFile) === file) || (r.at && p.searchRun === r.at));
  if (own.length) return own;
  const name = runName({ ...r, source: r.source || 'PubMed' }), { sourcesOf } = flowArms(s);
  return (s.papers || []).filter(p => sourcesOf(p).includes(name));
}
/** What the database's page warned of when it ran, one line each (lib/search-runs.mjs). */
function warningsMarkup(r) {
  const w = warningsOf(r);
  if (!w?.length) return '';
  return `<div class="log-warnings">${w.map(t => `<p class="meta">${icon('warn')}${esc(t)}</p>`).join('')}</div>`;
}
/**
 * A strategy's problems (lib/query-check.mjs), one line each: what is wrong and what to write instead. An error carries the warning
 * mark and the heavier weight, a note is quiet; nothing when there is nothing to say.
 */
function checkHtml(problems) {
  if (!problems.length) return '';
  return `<ul class="qc-list" aria-label="Strategy check">${problems.map(p => `<li class="qc-item qc-${p.level}"${p.facts ? ` title="${esc(p.text)}"` : ''}>${p.level === 'note' ? '' : icon('warn')}${p.facts ? `<span class="qc-facts">${p.facts.map(([k, v]) => `<span><span class="meta">${esc(k)}</span> ${esc(v)}</span>`).join('')}</span>` : `<span>${esc(p.text)}</span>`}</li>`).join('')}</ul>`;
}
/** A logged run's strategy checked beside its database's previous run and the other databases' strategies of the same time. */
function runChecks(r, i) {
  if (r.citationSearch || r.related || !runQuery(r)) return '';
  const name = runName({ ...r, source: r.source || 'PubMed' });
  return checkHtml(checkQuery(runQuery(r), { source: name, count: r.total ?? r.retrieved ?? null, ...checkContext(get(), { name, at: r.date || r.at, index: i }) }));
}
/** The run's query whole, as it ran (or its database's strategy version's, so labeled), with Copy in the detail's bar. */
function queryBlock(r, i) {
  const q = shownQuery(get(), r, i);
  if (!q.text) return '';
  return `${q.own ? '' : `<p class="meta log-query-from">From the ${esc(q.from)} strategy</p>`}<div class="log-structure" data-run="${i}">${runStructure(r, i)}</div>`;
}
// The run's query as the inspector shows a typed one: Outline or Blocks (one choice, `shown`), Blocks read as the run's database reads it.
// Copy query has the plain text, so there is no Text choice. The blocks' drawing loads on first use, and the run redraws when it has.
const runFolds = new Map(), runDialect = r => database(r.source || 'PubMed')?.id || '';
function runStructure(r, i) {
  const text = shownQuery(get(), r, i).text, pre = `qr${i}`;
  const bar = uiBar({ kind: 'tools', label: 'Query structure', id: `${pre}-head`, view: { id: `${pre}-as`, label: 'Query structure', attr: 'data-qo-as', kind: 'segmented', value: shown.as, items: AS } });
  const redraw = () => { const h = document.querySelector(`.log-structure[data-run="${i}"]`); if (h) h.innerHTML = runStructure(r, i); };
  if (shown.as === 'blocks') {
    if (!blocksLib) { import('../lib/query-blocks.mjs').then(m => { blocksLib = m; redraw(); }, () => { shown.as = 'outline'; redraw(); }); return bar; }
    if (!runFolds.has(i)) runFolds.set(i, new Set());
    const b = blocksMarkup(text, runDialect(r), runFolds.get(i));
    return bar + (b.numbered ? linesBar(pre) : '') + b.html;
  }
  const s = get(), source = runName({ ...r, source: r.source || 'PubMed' });
  return bar + outlineList(strategyOutline(text, { source, mesh: meshCache(s), count: l => countOf(s, 'pubmed', l.query) }), { id: `${pre}-outline`, label: 'Query structure' });
}
export function logDetail(r, i) {
  const list = runRecords(r), q = shownQuery(get(), r, i);
  const bar = uiBar({ kind: 'tools', label: 'Records of this search', id: `log-detail-bar-${i}`, message: { id: `log-detail-count-${i}`, text: `${plural(list.length, 'record')} in the library` },
    actions: [...(q.text ? [{ id: `log-copy-${i}`, label: 'Copy query', icon: 'copy', role: 'quiet', attrs: { 'data-log-copy': i } }, { ...OPEN_QV, id: `log-qv-${i}` }] : []),
      ...(list.length ? [{ id: `log-library-${i}`, label: 'Show in Library', icon: 'library', role: 'quiet', attrs: { 'data-log-library': i } }] : [])] });
  const pg = pagedItems(list, `search-log-records-${i}`, PAGE);
  const rows = list.length ? uiList({ id: `log-records-${i}`, label: 'Records of this search', cls: 'log-records', rows: pg.items.map(p => uiRow({ cls: 'lr-row', attrs: { 'data-log-paper': p.id, tabindex: 0 },
    main: { html: `<span class="lr-title">${esc(p.title || '')}</span>`, detail: [esc(p.label || ''), esc(journalShort(p) || '')] } })) }) : '';
  return `<div class="log-detail" role="listitem" data-detail="${i}">${bar}${paneOpen ? '' : queryBlock(r, i)}${warningsMarkup(r)}${runChecks(r, i)}${rows}</div>`;
}
/** The log's Total row (v1 plan, Search: "a table of searches with a Total row"): the records the PRISMA flow counts as identified by
 * these searches (lib/search-summary.mjs: runs of a database added up; retired and exploratory runs left out), on every page. */
function totalRow() {
  let n = null;
  try { n = searchSummary(get()).retrieved; } catch { n = null; }
  return uiRow({ cls: 'log-total', attrs: { 'data-log-total': '' }, main: { html: '<span class="log-total-name">Total</span>' },
    cells: [{ col: 'source', kind: 'text', ch: 18, html: '<span class="log-source">In PRISMA</span>' }, { col: 'result', kind: 'text', ch: 24, html: n == null ? '<span class="meta">—</span>' : `<span class="status log-total-n">${icon('check')}${esc(plural(n, 'record'))}</span>` }],
    end: uiRowEnd({ reserve: true }) });
}
/** The log's column names (v1 plan, Search: a table of searches): the same columns as its rows, so each name sits over its values. */
const logHead = () => uiRow({ table: true, cls: 'log-colhead', attrs: { 'data-head': '1', role: 'presentation' }, main: { html: '<span>Search</span>' },
  cells: [{ col: 'source', kind: 'text', ch: 18, html: '<span>Database</span>' }, { col: 'result', kind: 'text', ch: 24, html: '<span>Records</span>' }],
  end: uiRowEnd({ reserve: true }) });
// The log's head is drawn before the first search too: Log a search… records one run outside Lykos (lib/search-outside.mjs).
function logMarkup(runs) {
  const exploratory = runs.filter(r => r.exploratory && r.status !== 'failed').length;
  const pg = pagedItems(runs.map((r, i) => [r, i]).reverse(), 'search-log', LOG_PAGE);
  return `<div class="panel search-log">${uiBar({ kind: 'head', label: 'Search log', id: 'log-head', lead: { title: 'Search log', level: 'h2' },
      message: { id: 'log-count', text: [plural(runs.length, 'run'), exploratory ? `${exploratory} not in PRISMA` : ''].filter(Boolean).join(', ') },
      actions: [{ id: 'log-outside', label: 'Log a search…', icon: 'plus', role: 'quiet' }] })}
    ${runs.length ? `<div class="panel-body tight">${uiList({ id: 'search-log-list', label: 'Search log', cols: ['source', 'result'], attrs: { 'data-log-list': '' }, head: logHead(), rows: [...pg.items.map(([r, i]) => logRow(r, i)), totalRow()] })}</div>` : ''}</div>`;
}

/**
 * Log a search… : a run in another database, by hand; Log and import file… also brings its export's records in. With `edit`, the
 * same form corrects logged entry `edit`: its database, date, strategy and the number the database reported.
 */
async function logOutside(ctx, { edit = null } = {}) {
  const old = edit != null ? (get().searches || [])[edit] : null;
  if (edit != null && !old) return;
  const w0 = warningsOf(old);
  const v = old ? { source: old.name && !old.imported ? old.name : old.source || 'PubMed', day: String(old.at || '').slice(0, 10), query: runQuery(old), found: old.total ?? '', warnings: w0 == null ? '' : w0.length ? w0.join('\n') : 'None' }
    : { source: '', day: isoDay(), query: '', found: '', warnings: '' };
  const body = `<datalist id="outside-dbs">${OUTSIDE_DATABASES.map(d => `<option value="${esc(d)}"></option>`).join('')}</datalist>
    ${formField('Database', `<input name="source" list="outside-dbs" autocomplete="off" aria-label="Database" value="${esc(v.source)}">`)}
    <label class="field ui-field"><span>Date run</span>${dateField('outside-day', v.day, 'Date run')}</label>
    ${formField('Strategy', `<textarea name="query" rows="5" spellcheck="false" aria-label="Strategy as run">${esc(v.query)}</textarea>`)}
    <div class="qc" data-query-check aria-live="polite"></div>
    ${formField('Records found', `<input name="found" inputmode="numeric" autocomplete="off" aria-label="Records found" value="${esc(String(v.found))}">`)}
    ${formField('Warnings', `<textarea name="warnings" rows="2" spellcheck="false" aria-label="Warnings the database showed" placeholder="One per line, or None">${esc(v.warnings)}</textarea>`)}
    <p class="ask-error meta" data-outside-error aria-live="polite"></p>`;
  const read = d => {
    const v = formValues(d.querySelector('form')), r = outsideEntry({ ...v, day: d.querySelector('#outside-day')?.value || '' });
    d.querySelector('[data-outside-error]').textContent = r.error || '';
    return r.entry;
  };
  const log = entry => { update(s => { s.searches = [...(s.searches || []), entry]; return s; }); ctx.rerender(); };
  if (old) {
    // The run keeps what it was (its kind, file, duplicates, records retrieved); a time of day stays when the day is unchanged.
    const save = e => update(s => {
      const all = [...(s.searches || [])], cur = all[edit];
      if (!cur) return s;
      const sameDay = String(cur.at || '').slice(0, 10) === e.at.slice(0, 10);
      const typed = cur.outside && !cur.imported && cur.retrieved === cur.total;   // logged by hand: retrieved is the typed number
      all[edit] = { ...cur, source: e.source, ...(e.database ? { database: e.database } : {}), ...(e.name ? { name: e.name } : {}), ...(e.version ? { version: e.version } : {}),
        query: e.query, at: sameDay ? cur.at : e.at, total: e.total, ...(typed ? { retrieved: e.total } : {}), edited: new Date().toISOString() };
      if (e.warnings) all[edit].warnings = e.warnings; else delete all[edit].warnings;
      if (all[edit].reported != null && all[edit].retrieved != null) { if (e.total !== all[edit].retrieved) all[edit].reported = e.total; else delete all[edit].reported; }
      s.searches = all; return s;
    });
    await formDialog({ id: 'search-outside', title: 'Edit search', tier: 'M', confirm: 'Save', body,
      onMount: d => { wireDateField(d, 'outside-day', 'Date run'); d.querySelector('form').addEventListener('input', () => { d.querySelector('[data-outside-error]').textContent = ''; }); wireCheck(d, edit); },
      submit: (form, d) => { const e = read(d); if (!e) return undefined; save(e); ctx.rerender(); ctx.refreshCounts?.(); return e; } });
    return;
  }
  await formDialog({ id: 'search-outside', title: 'Log a search', tier: 'M', confirm: 'Log search', body,
    start: { id: 'outside-import', label: 'Log and import file…' },
    onMount: d => { wireDateField(d, 'outside-day', 'Date run'); d.querySelector('form').addEventListener('input', () => { d.querySelector('[data-outside-error]').textContent = ''; }); wireCheck(d, edit); },
    submit: (form, d) => { const e = read(d); if (!e) return undefined; log(e); return e; },
    // Logged before the file is chosen, so a cancelled picker keeps the search; a chosen file's import then merges into it.
    onAct: (act, d, close) => {
      const e = read(d); if (!e) return true;
      const at = (get().searches || []).length;
      log(e);
      library().then(({ pick, importRecords, IMPORT_ACCEPT }) => pick({ accept: IMPORT_ACCEPT }, async files => {
        await importRecords(files[0], msg => { if (msg) ctx.rerender(msg); }, { query: e.query });
        update(s => { const all = s.searches || [], i = all.indexOf(all.find((x, n) => n >= at && x.outside && x.query === e.query && x.at === e.at));
          if (i >= 0) s.searches = mergeImported([...all.slice(0, i), ...all.slice(i + 1)], i, e); return s; });
        ctx.rerender(); ctx.refreshCounts?.();
      }));
      close(e); return true;
    } });
}
// The strategy checked as it is typed or pasted, against the database named and the count given (lib/query-check.mjs).
function wireCheck(d, edit = null) {
  const host = d.querySelector('[data-query-check]'), form = d.querySelector('form');
  if (!host || !form) return;
  let timer = 0;
  const draw = () => {
    const v = formValues(form), e = outsideEntry({ ...v, day: d.querySelector('#outside-day')?.value || isoDay() }).entry;
    const name = e?.source || String(v.source || '').trim(), found = String(v.found || '').replace(/[,\s]/g, '');
    host.innerHTML = checkHtml(checkQuery(v.query || '', { source: name, count: /^\d+$/.test(found) ? Number(found) : null,
      ...checkContext(get(), { name, at: e?.at || '', index: edit ?? -1 }) }));
  };
  form.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(draw, 250); });
  draw();
}
// The source column names the database; a method's long name drops its parenthesis ("Registry and CENTRAL records (publications of
// registered trials)") and wraps to a second line rather than ending in an ellipsis; the cell's title holds the name whole.
const sourceText = r => (r.citationSearch ? r.source || 'Citation searching' : runName({ ...r, source: r.source || 'PubMed' }));
const shortSource = name => (name.length > 18 ? name.replace(/\s*\([^()]*\)\s*$/, '') || name : name);
const fileName = f => String(f || '').split(/[\\/]/).pop();
/**
 * One logged run: its query (the first line; the whole on opening the row), the date, its version and the file it came from, where it
 * ran and what it found, and one More for what can be done with it. A run that recorded no query shows its database and version's from
 * the project's other runs, labeled so, or says the query was not recorded. Warnings show only when the database showed some.
 */
function logRow(r, i) {
  const own = runQuery(r), sched = own && schedules().find(x => x.query === own && x.sourceName === (r.source || 'PubMed'));
  const q = shownQuery(get(), r, i), w = warningsOf(r), name = sourceText(r);
  const detail = [esc(when(r.at)), runVersion(r) ? esc(runVersion(r)) : '', q.text && !q.own ? esc(`Query from the ${q.from} strategy`) : '',
    r.file ? `<span class="log-file" title="${esc(r.file)}">${esc(fileName(r.file))}</span>` : '',
    sched ? esc(INTERVALS.find(x => x.id === sched.interval)?.label || 'Repeats') : r.scheduled ? 'Scheduled' : '',
    r.paused ? esc(isDuePaused(r) ? 'Ready to resume' : `Resumes ${when(r.paused.resumeAt)}`) : '',
    w?.length ? `<span class="log-warn">${icon('warn')}${esc(plural(w.length, 'warning'))}</span>` : '', r.previousVersion ? 'Previous version' : ''];
  return uiRow({ cls: 'log-row', attrs: { 'data-log': i, tabindex: 0, 'aria-expanded': 'false' },
    main: { html: queryCell(r, q), detail, wrap: true },
    cells: [{ col: 'source', kind: 'text', ch: 18, html: `<span class="log-source" title="${esc(name)}">${esc(shortSource(name))}</span>` }, { col: 'result', kind: 'text', ch: 24, html: statusCell(r) }],
    end: resumable(r) ? uiRowEnd({ primary: { id: `log-resume-${i}`, label: r.paused ? 'Resume' : 'Retrieve the rest', attrs: { 'data-resume': i } }, more: { label: `More for the ${r.source || 'PubMed'} search`, attrs: { 'data-log-more': i } } })
      : uiRowEnd({ more: { label: `More for the ${r.source || 'PubMed'} search`, attrs: { 'data-log-more': i } } }) });
}

// ---- the query's structure, in the inspector: its outline (lib/query-outline.mjs), or its blocks (lib/query-blocks.mjs) ------------
let outlineHost = null, counting = false;
// The run open in the log, shown in Details (v1 plan, Search: "where is the structured view of the query?"): its query's structure
// (Outline or Blocks, each line's count where one was run), its total, and Edit, Run again and Copy query. `paneOpen` says the page
// could open Details, so the run's open row leaves the structure to the pane and keeps its records.
let paneRun = null, paneOpen = false;
const runSourceId = r => [...SOURCES, ...SITES].find(o => o.name === (r.source || 'PubMed'))?.id || '';
function runSection(r, i) {
  const q = shownQuery(get(), r, i), name = r.source || 'PubMed', src = runSourceId(r), n = r.total ?? r.retrieved;
  const head = uiBar({ kind: 'head', label: `${name} search`, id: 'pr-head', cls: 'insp-head', lead: { title: `${name} search`, level: 'h3' },
    actions: q.text ? [{ id: 'pr-edit', label: 'Edit', icon: 'rename', role: 'secondary' },
      ...(src && SOURCES.some(o => o.id === src) && !siteSource(src) ? [{ id: 'pr-run', label: 'Run again', icon: 'refresh', role: 'secondary' }] : []),
      { id: 'pr-copy', label: 'Copy query', icon: 'copy', role: 'quiet' }] : [] });
  const total = n != null ? `<dl class="props pr-total"><dt>Total</dt><dd>${esc(plural(n, 'record'))}</dd></dl>` : '';
  return { html: `<div class="pr-host">${head}${queryBlock(r, i) || emptyState({ title: 'No query recorded', size: 'inline' })}${total}</div>`, wire: host => {
    const sh = host.querySelector('.log-structure');
    if (sh) wireStructure(sh, { redraw: () => { sh.innerHTML = runStructure(r, i); }, closedSet: runFolds.get(i) || (runFolds.set(i, new Set()), runFolds.get(i)), text: () => shownQuery(get(), r, i).text, dialect: () => runDialect(r) });
    host.querySelector('#pr-edit')?.addEventListener('click', () => { loadQuery(q.text, src); document.querySelector('#q')?.focus(); });
    host.querySelector('#pr-run')?.addEventListener('click', () => { loadQuery(q.text, src); document.querySelector('#run')?.click(); });
    host.querySelector('#pr-copy')?.addEventListener('click', async e => { const b = e.currentTarget, ok = await copyText(q.text); b.setAttribute('title', ok ? 'Query copied' : 'Could not copy the query'); });
  } };
}
// Outline or Blocks, and for a numbered strategy's blocks the whole search or each line: one choice for every project, kept by this
// installation (localStorage, as the inspector's open state is). The blocks' drawing loads the first time Blocks is shown.
const SHOWN_KEY = 'lykos.queryStructure';
const shown = (() => {
  try { const v = JSON.parse(localStorage.getItem(SHOWN_KEY) || 'null') || {}; return { as: v.as === 'blocks' ? 'blocks' : 'outline', lines: v.lines === 'lines' ? 'lines' : 'combined' }; }
  catch { return { as: 'outline', lines: 'combined' }; }
})();
const keepShown = () => { try { localStorage.setItem(SHOWN_KEY, JSON.stringify(shown)); } catch { /* a private window keeps nothing */ } };
let blocksLib = null;
const folded = new Set();   // the groups folded in the blocks, by key, kept while the query is typed
const LINES = [['combined', 'Whole search'], ['lines', 'By line']];
const AS = [['outline', 'Outline'], ['blocks', 'Blocks']];
const OPEN_QV = { label: 'Open in query visualizer', icon: 'blocks', role: 'quiet', attrs: { 'data-qv-open': '' } };
const structureHead = () => uiBar({ kind: 'head', label: 'Query structure', id: 'qo-head', cls: 'insp-head', lead: { title: 'Query structure', level: 'h3' },
  view: { id: 'qo-as', label: 'Query structure', attr: 'data-qo-as', kind: 'segmented', value: shown.as, items: AS }, actions: [{ ...OPEN_QV, id: 'qo-visualizer' }] });
// a numbered strategy's blocks: the whole search (each line drawn where it is used) or each line's own script, a row of its own under the
// head (in the head it would fold the switch just pressed into a dropdown in a narrow inspector)
const linesBar = (pre = 'qo') => uiBar({ kind: 'tools', label: 'Lines', id: `${pre}-lines-bar`,
  view: { id: `${pre}-lines`, label: 'Blocks', attr: 'data-qo-lines', kind: 'segmented', value: shown.lines, items: LINES } });
// the blocks, read-only: the query read as the database chosen reads it (one whose syntax the blocks do not know is detected)
function blocksMarkup(text, id = sourceId, closed = folded) {
  const { queryBlocks, blocksHtml, BLOCK_DIALECTS } = blocksLib;
  const model = queryBlocks(text, { dialect: BLOCK_DIALECTS.includes(id) ? id : '' });
  return { numbered: model.numbered, html: `<div class="qv-blocks qo-blocks">${blocksHtml(model, { view: shown.lines, closed })}</div>` };
}
// host: the inspector's section or a run's structure; redraw/closedSet/text/dialect say which query it holds
function wireStructure(host, { redraw = drawOutline, closedSet = folded, text = () => currentQuery().text, dialect = () => sourceId } = {}) {
  host.addEventListener('click', e => {
    // a group folded or opened, kept as it is pressed (its toggle event comes later, and not at all when it was pressed just after a draw)
    const sum = e.target.closest?.('details[data-key] > summary');
    if (sum) { const d = sum.parentElement; if (d.open) closedSet.add(d.dataset.key); else closedSet.delete(d.dataset.key); return; }
    // a #n of the blocks goes to that line's script here, never through the address (the browser's Back would take it as a step)
    const a = e.target.closest?.('a[href^="#qb-line-"]');
    if (a) {
      e.preventDefault();
      const to = host.querySelector(`[id="${CSS.escape(a.getAttribute('href').slice(1))}"]`);
      if (to) { host.querySelector('.qb-hat[data-hl]')?.removeAttribute('data-hl'); to.querySelector('.qb-hat')?.setAttribute('data-hl', ''); to.scrollIntoView({ block: 'nearest' }); }
      return;
    }
    const as = e.target.closest?.('[data-qo-as]'), lines = e.target.closest?.('[data-qo-lines]');
    if (as && as.dataset.qoAs !== shown.as) { shown.as = as.dataset.qoAs === 'blocks' ? 'blocks' : 'outline'; keepShown(); redraw(); }
    else if (lines && lines.dataset.qoLines !== shown.lines) { shown.lines = lines.dataset.qoLines === 'lines' ? 'lines' : 'combined'; closedSet.clear(); keepShown(); redraw(); }
    else if (e.target.closest?.('[data-qv-open]')) openInVisualizer(text(), dialect());
  });
}
const outlineSource = () => (siteSource(sourceId) ? '' : (SOURCES.find(x => x.id === sourceId)?.name || sourceId || 'PubMed'));
/** Draws the query now in the box, when the inspector holds it: its check, then its lines and concepts as PubMed (or the chosen database)
 * reads them, with each line's count where one was run; a numbered PubMed strategy can count each line. */
function drawOutline() {
  if (!outlineHost?.isConnected) return;
  const text = currentQuery().text, source = outlineSource();
  if (!text.trim()) { outlineHost.innerHTML = structureHead() + emptyState({ title: 'Type a query to see its structure', size: 'inline' }); return; }
  const s = get(), check = checkHtml(checkQuery(text, { source, ...checkContext(s, { name: source }) }));
  if (shown.as === 'blocks') {
    if (!blocksLib) {
      import('../lib/query-blocks.mjs').then(m => { blocksLib = m; drawOutline(); }, () => { shown.as = 'outline'; drawOutline(); });
      outlineHost.innerHTML = structureHead() + check;
      return;
    }
    const b = blocksMarkup(text);
    outlineHost.innerHTML = structureHead() + (b.numbered ? linesBar() : '') + check + b.html;
    return;
  }
  const model = strategyOutline(text, { source, mesh: meshCache(s), count: l => countOf(s, 'pubmed', l.query) });
  const countable = model.numbered && model.dialect === 'pubmed';
  outlineHost.innerHTML = `${structureHead()}${check}${outlineList(model, { id: 'qo-outline', label: 'Query structure' })}${
    countable ? inspectorActions({ id: 'qo-acts', label: 'Query structure actions', actions: [{ id: 'qo-count', label: 'Count each line', disabled: counting }] }) : ''}`;
  const btn = outlineHost.querySelector('#qo-count');
  if (btn) btn.onclick = () => countEachLine(text, source);
}
/** Counts each line of the strategy in PubMed (esearch, no records) and keeps the counts in the project by each line's query. */
async function countEachLine(text, source) {
  if (counting) return;
  counting = true; drawOutline();
  try {
    await runJob('search', 'Count each line', async h => {
      const res = await countLines(text, { source, eutils: (tool, params) => eutilsJson(tool, params, { settings: settings() }), onLine: (i, n) => h.progress(`${i} of ${n}`) });
      update(s => storeLineCounts(s, 'pubmed', res));
      const failed = res.filter(r => r.error).length;
      return failed ? `${plural(res.length - failed, 'line')} counted, ${failed} failed` : `${plural(res.length, 'line')} counted`;
    });
  } catch { /* the job names its failure */ }
  finally { counting = false; drawOutline(); }
}
/** The inspector's Details for the Literature page: the structure of the query in the box (a database session's own syntax has none). */
export function inspect() {
  syncState();
  const run = paneRun != null && mode === 'search' ? (get().searches || [])[paneRun] : null;
  if (run) return [runSection(run, paneRun)];
  if (mode !== 'search' || siteSource(sourceId)) return [];
  // the section draws its own head, which holds the choice of Outline or Blocks
  return [{ html: '<div class="qo-host" id="bq-outline"></div>', wire: host => { outlineHost = host.querySelector('#bq-outline'); wireStructure(outlineHost); drawOutline(); } }];
}

let knownV = -1, knownIdx = null;
/** libraryIndex(get().papers), kept while the project's version stands; `refresh()` reads again after an edit. */
function knownIndex() {
  const read = () => { if (knownV !== getVersion() || !knownIdx) { knownIdx = libraryIndex(get().papers); knownV = getVersion(); } return knownIdx; };
  return { find: r => read().find(r), add: p => read().add(p), refresh: read };
}

/**
 * The title bar (lib/topbar.mjs): the open tool's name as the title, a picker of the five tools (as Screening's stages, the Library's
 * collections and Extraction's tables are chosen), and the open tool's state as the status (Citation chasing: OpenAlex credits left; Seed
 * records: the seeds loaded) and its page commands (Living review). The Papers sections' switch beside it stays where it is on every section.
 */
export function pageSpec({ tool, status = '', overflow = [] }, { show: open = () => {} } = {}) {
  const name = (TOOL_LABELS.find(([k]) => k === tool) || TOOL_LABELS[0])[1];
  return { title: name, titleNoun: 'tool', titleMenu: anchor => showMenu(anchor, TOOL_LABELS.map(([k, label]) => ({ label, checked: k === tool, run: () => open(k) })), { align: 'start', minWidth: 200 }),
    status: { text: status, ch: 24, reserve: true }, actions: [], overflow };
}
export function page(rerender) {
  syncState();
  // a tool whose module is still loading has no status or commands yet: its render draws the page again when it is here
  const t = mode === 'search' ? null : toolNow(mode);
  const living = t && mode === 'living' ? t.livingPage(rerender) : {};
  return pageSpec({ tool: mode, status: !t ? '' : mode === 'chase' ? t.chaseStatus() : mode === 'seeds' ? t.seedsStatus() : living.status || '', overflow: living.overflow || [] },
    { show: id => { select(id); rerender(); } });
}

export function render(el, ctx) {
  syncState();
  el.innerHTML = '<div id="lit-content"></div>';
  const content = el.querySelector('#lit-content');
  if (mode === 'search' && !siteSource(sourceId) && !queryActions.ready()) {
    return queryActions.ensure().catch(err => { ctx.say?.(err.message); }).then(() => {
      if (content.isConnected) return renderContent(content, ctx);
    });
  }
  return renderContent(content, ctx);
}

function renderContent(el, ctx) {
  syncState();
  if (mode !== 'search') {
    const id = mode, t = toolNow(id);
    el.innerHTML = '<div class="lit-tool-host"></div>';
    const draw = m => ({ chase: m.renderChase, seeds: m.renderSeeds, strategy: m.renderStrategy, living: m.renderLiving })[id](el.querySelector('.lit-tool-host'), ctx);
    if (t) return draw(t);
    // first use: the tool is drawn when its module is here, if the page still shows it, and the title bar reads its status and commands
    // again (the shell does not wait; a caller that awaits render gets the drawn tool)
    return loadTool(id).then(m => { if (!el.isConnected || mode !== id) return; draw(m); ctx.chrome?.(); }, err => { console.warn('[literature]', id, err); });
  }
  const runs = get().searches || [];
  if (!prefetched) { prefetched = true; prefetchTools(); }
  // The library's identity index, rebuilt only when the project changed: at
  // 20,000 records it is 60,000 map entries, too many for every click.
  const known = knownIndex();
  const targetCollection = () => coll.collections().find(c => c.id === destination);
  const canSelect = r => canAddResult(r, known, targetCollection());
  const collectionOptions = (nodes, path = '') => nodes.map(c => {
    const label = path ? `${path} / ${c.name}` : c.name;
    return `<option value="${esc(c.id)}"${destination === c.id ? ' selected' : ''}>${esc(label)}</option>${collectionOptions(c.children, label)}`;
  }).join('');
  // The signed-in sites (Web of Science, Scopus, the Cochrane Library) run in the user's own session (views/site-search.mjs).
  const site = siteSource(sourceId);
  const src = site || sourceOf(sourceId);
  let sitePanel = null;

  const fieldTags = site ? site.tags : TAGS;
  const aid = queryActions.module();
  const improvements = !site && aid ? aid.actionsFor('search', { view: 'search', focus: focus() }) : [];
  // where Add selected and Add all put the records: worded as a destination (To Library), never as the act itself, which is the button beside it
  const destinations = [['', 'To Library'], ...(function flat(nodes, path = '') { return nodes.flatMap(c => { const label = path ? `${path} / ${c.name}` : c.name; return [[c.id, `To ${label}`], ...flat(c.children, label)]; }); })(coll.tree())];
  const prevButton = () => el.querySelector('#more [data-dir="-1"]'), nextButton = () => el.querySelector('#more [data-dir="1"]');
  const pageBar = () => pagerBar({ id: 'results-pages', label: 'Result pages', text: ' ', steps: [{ key: 'prev', attrs: { 'data-dir': -1 } }, { key: 'next', attrs: { 'data-dir': 1 } }] });

  // the editor for a new search first, the searches under it as a table with a Total row (6 Dec 2026, the owner kept the editor on top)
  el.innerHTML = `<div class="panel search-workbench">
      <div class="search-source-row">
        <label class="search-database" for="search-source">Database<button id="search-source" type="button" aria-label="Search database: ${esc(src.name)}" aria-haspopup="menu" aria-expanded="false">${sourceImage(src.id)}<span>${esc(src.name)}</span>${icon('chevron-down', { size: 14 })}</button></label></div>
      <div class="search-body">
        <div class="query">
          <textarea id="q" rows="2" aria-label="Search query" placeholder="${esc(src.hint)}"
            spellcheck="false">${esc(draft ?? lastQuery)}</textarea>
          ${uiBar({ kind: 'tools', label: 'Query tools', id: 'query-tools', cls: 'query-foot',
            filters: src.id === 'pubmed' || site ? [{ type: 'select', id: 'field-insert', label: 'Insert field tag', value: '', options: [['', 'Insert field'], ...fieldTags.map(([l, t]) => [t, l])] }] : [],
            actions: [uiGroup({ id: 'query-ops', label: 'Boolean operators', display: 'text', role: 'quiet', items: ['AND', 'OR', 'NOT'].map(o => ({ id: `op-${o.toLowerCase()}`, label: o, attrs: { 'data-op': ` ${o} ` } })) }),
              { id: 'draft', label: 'Draft', icon: 'draft-query', role: 'quiet', disabled: !configured(modelFor('query')) },
              ...(site && inDesktop()
                // A site runs in the session window: while one runs, Search is its Stop (views/site-search.mjs).
                ? [uiSwap({ id: 'run-slot', members: [{ id: 'run', label: 'Search', icon: 'search', role: 'primary' }, { id: 'wos-stop', label: 'Stop', icon: 'stop', role: 'primary', hidden: true }] })]
                : [{ id: 'run', label: site ? `Open ${site.name}` : 'Search', icon: site ? 'open' : 'search', role: 'primary' }])],
            overflow: site ? (inDesktop() ? siteMenu(site) : []) : [{ id: 'structure', label: 'Query structure' }, ...(improvements.length ? ['-'] : []), ...improvements.map(a => ({ id: `improve-${a.id}`, label: a.label, disabled: !aid.hasModel(a.task), attrs: { 'data-improve': a.id } })), { id: 'improve-model', label: 'Model settings' }] })}
        </div>
        ${uiStatusLine({ id: 'query-status', label: 'Search status', parts: [{ id: 'search-status', text: '', ch: 24, drop: 1, attrs: { 'aria-live': 'polite' } }, { id: 'budget', text: '', ch: 24, drop: 2, hidden: src.id !== 'openalex' }] })}
      </div>
      ${site ? '<div id="site-panel"></div>' : ''}
    </div>

    <div class="panel" id="resultsPanel" hidden>
      ${uiBar({ kind: 'head', label: 'Results', id: 'results-head', lead: { title: 'Results', level: 'h2' }, message: { id: 'rmeta', text: '' },
        filters: [{ type: 'select', id: 'add-destination', label: 'Add papers to', options: destinations, value: destination }],
        actions: [{ id: 'add-all', label: 'Add all', icon: 'library-add', disabled: true }, { id: 'add', label: 'Add selected', icon: 'plus', role: 'primary', disabled: true }],
        overflow: [...(coll.collections().some(c => /known/i.test(c.name)) ? [{ id: 'known', label: 'Check known papers' }] : []), { id: 'all', label: 'Select page' }, { id: 'none', label: 'Clear selection' }] })}
      <div class="panel-body"><div id="results"></div></div>
      <div class="ov-pager" id="more" hidden>${pageBar()}</div>
    </div>

    <div id="search-log">${logMarkup(runs)}</div>`;

  const q = el.querySelector('#q');
  autoGrow(q);
  // The query's structure is drawn in the inspector (this view's inspect()), from the text as it is typed.
  let treeT = null;
  q.addEventListener('input', () => { draft = q.value; clearTimeout(treeT); treeT = setTimeout(drawOutline, 150); });
  const status = el.querySelector('#search-status');
  // After a redraw (adding records repaints the page) the line to write to is the new one.
  const say = text => { const line = status.isConnected ? status : document.querySelector('#search-status'); if (line) { line.textContent = text; line.title = text; } };
  el.querySelectorAll('[data-improve]').forEach(b => b.onclick = () => ctx.runModelAction(b.dataset.improve, { view: 'search', focus: focus() }));
  el.querySelector('#improve-model')?.addEventListener('click', () => ctx.openModelSettings());
  el.querySelector('#draft').onclick = async () => {
    const state = get();
    const b = el.querySelector('#draft'); b.disabled = true;
    say('Drafting');
    try {
      let qtext = await draftQuery(get().protocol, modelFor('query'));
      if (get() !== state) return;
      if (site) qtext = translateInto(site.id, qtext, site.target);
      q.value = qtext; q.dispatchEvent(new Event('input')); say('');
    } catch (err) { if (get() === state) say(err.message.slice(0, 80)); }
    b.disabled = false;
  };
  if (!site) el.querySelector('#structure').onclick = () => { try { ctx.openDetails(); } catch { /* a page with no inspector */ } drawOutline(); };
  drawOutline();

  const insert = text => {
    const a = q.selectionStart ?? q.value.length, b = q.selectionEnd ?? a;
    q.value = q.value.slice(0, a) + text + q.value.slice(b);
    q.focus(); q.selectionStart = q.selectionEnd = a + text.length;
    q.dispatchEvent(new Event('input'));
  };
  const fieldInsert = el.querySelector('#field-insert');
  if (fieldInsert) fieldInsert.onchange = () => {
    if (fieldInsert.value) insert(fieldInsert.value);
    if (fieldInsert.value.endsWith('()')) q.selectionStart = q.selectionEnd = q.selectionStart - 1;
    else if (fieldInsert.value.endsWith('""]')) q.selectionStart = q.selectionEnd = q.selectionStart - 2;   // the Cochrane Library's [mh ""]
    fieldInsert.value = '';
  };
  el.querySelectorAll('[data-op]').forEach(b => b.onclick = () => insert(b.dataset.op));

  let loading = false;
  async function search(query, offset = 0) {
    if (!query || loading) return;
    loading = true;
    const state = get(), source = sourceId, serial = ++searchSerial;
    const src2 = sourceOf(source);
    const btn = el.querySelector('#run'); btn.disabled = true;
    const more = nextButton();
    more.disabled = true; prevButton().disabled = true;
    // The control that was pressed carries the motion; the results area shows
    // the shape of what is coming rather than going blank.
    (offset ? more : btn)?.classList.add('busy');
    say(`${offset ? 'Loading more' : 'Searching'} ${src2.name}`);
    if (!offset) {
      results = []; pageIndex = 0; chosen = new Set();
      el.querySelector('#resultsPanel').hidden = false;
      el.querySelector('#results').innerHTML = skeleton(6);
      el.querySelector('#more').hidden = true;
      el.querySelector('#rmeta').textContent = '';
    }
    const at = new Date().toISOString();
    try {
      const r = await runSearch(source, query,
        { offset, limit: PAGE, settings: settings() });
      if (get() !== state || sourceId !== source || serial !== searchSerial) return;
      total = r.total;
      const page = r.records;
      results = offset ? [...results, ...page] : page;
      activeQuery = query;
      lastQuery = query;
      if (offset && page.length) pageIndex = Math.floor(offset / PAGE);
      loading = false;
      // A source can report more than it will hand over; "complete" means the
      // review actually holds every record, not that the search finished.
      const complete = results.length >= total;
      const entry = { at, query, total, retrieved: results.length,
                      source: r.source, kind: r.kind,
                      status: complete ? 'complete' : 'partial',
                      // what the database said of the query (PubMed's E-utilities warnings, lib/sources.mjs), kept as the run's warnings
                      ...(!offset && Array.isArray(r.warnings) ? { warnings: r.warnings } : {}) };
      update(st => {
        const log = [...(st.searches || [])];
        if (offset && runIndex !== null && log[runIndex])
          log[runIndex] = { ...log[runIndex], ...entry, at: log[runIndex].at };
        else { log.push(entry); runIndex = log.length - 1; }
        st.searches = log; return st;
      });
      say(!results.length && total === 0 ? 'No results'
        : complete ? `All ${num(total)} retrieved`
        : `${num(results.length)} of ${num(total)} retrieved`);
      paint(); refreshLog(); ctx.refreshCounts();
    } catch (err) {
      if (get() !== state || sourceId !== source || serial !== searchSerial) return;
      loading = false; paint();
      say(`${src2.name}: ${err.message}`);
      if (!results.length) el.querySelector('#resultsPanel').hidden = true;
      if (!offset) update(st => { st.searches = [...(st.searches || []),
        { at, query, total: 0, retrieved: 0, source: src2.name, kind: src2.kind,
          status: 'failed' }];
        runIndex = st.searches.length - 1; return st; });
      refreshLog();
    }
    btn.disabled = false;
    btn.classList.remove('busy'); more?.classList.remove('busy');
  }

  function paint() {
    el.querySelector('#resultsPanel').hidden = !results.length;
    if (!results.length) return;
    known.refresh();
    chosen = new Set(results.filter(r => chosen.has(r.key) && canSelect(r)).map(r => r.key));
    el.querySelector('#rmeta').textContent = `${chosen.size} of ${results.length} selected`;
    el.querySelector('#more').hidden = false;
    prevButton().disabled = loading || pageIndex === 0;
    nextButton().disabled = loading || (pageIndex + 1) * PAGE >= total;
    el.querySelector('#more .ui-bar-message').textContent = `${num(pageIndex * PAGE + 1)}–${num(Math.min((pageIndex + 1) * PAGE, results.length))} of ${num(total)}`;
    el.querySelector('#add').disabled = !chosen.size;
    el.querySelector('#add-all').disabled = !total || !!running().find(j => j.kind === 'search' && j.allOf);
    el.querySelector('#results').innerHTML = tableRegion({ label: 'Search results', html: `<table>
      <thead><tr><th class="col-pick"></th><th class="grow">Title</th><th class="res-wide">Authors</th>
        <th class="res-wide">Journal</th><th class="res-wide">Year</th><th class="res-wide">Identifier</th></tr></thead>
      <tbody>${results.slice(pageIndex * PAGE, (pageIndex + 1) * PAGE).map(r => {
        const have = known.find(r);
        const savedCollections = have ? coll.collectionsOf(have.id).map(c => c.name).join(', ') : '';
        return `<tr><td><input type="checkbox" data-pick="${esc(r.key)}"
            aria-label="Select ${esc(r.title)}" ${chosen.has(r.key) ? 'checked' : ''}${canSelect(r) ? '' : ' disabled'}></td>
          <td class="grow res-title">${esc(r.title)}${have ? `<span class="result-saved" title="${esc(savedCollections ? `Collections: ${savedCollections}` : 'Saved in your library')}">${icon('check')}In library${savedCollections ? ` (${esc(savedCollections)})` : ''}</span>` : ''}<span class="meta res-sub">${esc([authorLine(r.authors), journalShort(r), r.year].filter(Boolean).join('; '))}</span></td>
          <td class="res-authors res-wide" title="${esc(authorList(r.authors).join('; '))}">${esc(authorLine(r.authors))}</td>
          <td class="res-journal res-wide" title="${esc(r.journal || '')}">${esc(journalShort(r))}</td><td class="res-wide">${esc(r.year ?? '')}</td>
          <td class="meta res-wide">${esc(identifier(r))}</td></tr>`;
      }).join('')}</tbody></table>` });
    // below NARROW_RESULTS px the table keeps the title and its quiet line (lib/narrow.mjs measures; research-views.css)
    watchNarrow(el.querySelector('#results'), NARROW_RESULTS);
    el.querySelectorAll('[data-pick]').forEach(cb => cb.onchange = () => {
      cb.checked ? chosen.add(cb.dataset.pick) : chosen.delete(cb.dataset.pick);
      el.querySelector('#add').disabled = !chosen.size;
      el.querySelector('#rmeta').textContent = `${chosen.size} of ${results.length} selected`;
    });
  }
  // Plan B4: a known-paper check — a test, not proof of exhaustive retrieval.
  {
    el.querySelector('#known')?.addEventListener('click', () => {
      const c = coll.collections().find(x => /known/i.test(x.name));
      if (!c) { el.querySelector('#rmeta').textContent = 'No collection named “Known papers”'; return; }
      const members = coll.membersOf(c.id), knownIds = new Set(get().papers.filter(p => members.has(p.id)).map(p => p.key));
      const got = [...knownIds].filter(k => results.some(r => r.key === k)).length;
      el.querySelector('#rmeta').textContent = `Known papers: ${got} of ${knownIds.size} retrieved${results.length < total ? ` (of ${results.length} loaded)` : ''}`;
    });
  }

  const changeSource = id => {
    if (id === sourceId) return;
    sourceCache.set(sourceId, { results, selected: chosen, total, runIndex, activeQuery, pageIndex, draft: q.value });
    const leaving = siteSource(sourceId), leftText = q.value;
    sourceId = id; searchSerial++;
    const saved = sourceCache.get(sourceId);
    results = saved?.results || []; chosen = saved?.selected || new Set(); total = saved?.total || 0;
    runIndex = saved?.runIndex ?? null; activeQuery = saved?.activeQuery || ''; pageIndex = saved?.pageIndex || 0;
    draft = saved?.draft ?? q.value;
    // Each database gets the query in its own syntax: a strategy is translated
    // into a site's own syntax, and leaving it restores the strategy.
    const entering = siteSource(sourceId);
    if (entering) draft = siteDraft(entering, { fromSite: leaving, text: leftText, saved: saved?.draft ?? null });
    else if (leaving) draft = saved?.draft ?? siteStrategy(leaving.id) ?? '';
    ctx.rerender();
    document.getElementById('search-source')?.focus();
  };
  const sourceButton = el.querySelector('#search-source');
  sourceButton.onclick = () => showMenu(sourceButton, [...SOURCES, ...(SITES.length ? ['-', ...SITES] : [])].map(o => o === '-' ? '-'
    : { label: o.name, imageSrc: `./assets/sources/${SOURCE_ICONS[o.id]}`, checked: o.id === sourceId, run: () => changeSource(o.id) }), { className: 'search-source-menu', minWidth: 240 });
  el.querySelector('#run').onclick = () => {
    if (site) { sitePanel?.run(); return; }
    chosen = new Set(); runIndex = null; search(q.value.trim());
  };
  // Enter searches; Shift+Enter adds a line, since a query can be multi-line.
  q.onkeydown = e => {
    // A database session run exports every record, so it starts from its button only.
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing || site) return;
    e.preventDefault();
    el.querySelector('#run').click();
  };
  prevButton().onclick = () => { if (!loading && pageIndex > 0) { pageIndex--; paint(); } };
  nextButton().onclick = () => {
    if (loading) return;
    if ((pageIndex + 1) * PAGE < results.length) { pageIndex++; paint(); }
    else search(activeQuery, results.length);
  };
  el.querySelector('#add-destination').onchange = e => { destination = e.target.value; paint(); };
  el.querySelector('#all').onclick = () => {
    known.refresh();
    results.slice(pageIndex * PAGE, (pageIndex + 1) * PAGE).filter(canSelect).forEach(r => chosen.add(r.key)); paint();
  };
  el.querySelector('#none').onclick = () => { chosen = new Set(); paint(); };
  el.querySelector('#add').onclick = () => {
    const picked = results.filter(r => chosen.has(r.key)).map(toLibrary);
    let added = 0;
    withSections('scenarioPapers', () => {   // the reducer reads the scenario records (plan §4.15)
      update(st => { added = addSearchRecords(st, picked, destination); return st; });
      chosen = new Set();
      ctx.rerender(); ctx.refreshCounts();
      say(`Added ${num(added)} to ${coll.collections().find(c => c.id === destination)?.name || 'Library'}`);
    });
  };
  // Plan B6: a protocol search brings in every record it found, as a job that
  // can be stopped (lib/search-run.mjs). The run's log entry then says how many
  // the review holds, how many were already in the library, and whether the
  // download finished; a stopped, capped or paused download stays marked partial.
  const startAll = opts => addAll({ ...opts, settings: settings() })
    .then(msg => { if (el.isConnected && typeof msg === 'string') say(msg); })
    .catch(err => { if (el.isConnected) say(err.name === 'AllowanceError' ? err.message : `${sourceOf(opts.sourceId).name}: ${err.message}`); })
    .finally(() => { if (el.isConnected) { paint(); refreshLog(); ctx.refreshCounts(); } });
  el.querySelector('#add-all').onclick = async () => {
    const query = activeQuery, source = sourceId, src2 = sourceOf(source), dest = destination, entry = runIndex, n = Math.min(total, 10000);
    if (!query || !n) return;
    const ok = await confirmAsk(`Add all ${num(n)} records from ${src2.name}?`,
      { detail: `${total > 10000 ? `The first 10,000 of ${num(total)}; ` : ''}${coll.collections().find(c => c.id === dest)?.name || 'Library'}`, confirm: 'Add all' });
    if (!ok) return;
    el.querySelector('#add-all').disabled = true;
    startAll({ query, sourceId: source, total, dest, entry });
  };
  // Loading a past query does not run it; each search is an explicit record.
  const rerun = i => {
    const run = (get().searches || [])[i];
    if (!run) return;
    const siteRun = siteSource(run.source);
    if (siteRun) {
      // The logged query is the one sent to the site; the strategy it came from goes back in the box.
      setSiteQuery(siteRun.id, run.query, run.strategy || '');
      sourceId = siteRun.id; searchSerial++; results = []; chosen = new Set();
      total = 0; activeQuery = ''; runIndex = null; lastQuery = run.query; draft = run.query;
      ctx.rerender();
      return;
    }
    const back = SOURCES.find(o => o.name === run.source);
    if (back && back.id !== sourceId) {
      sourceId = back.id; searchSerial++; results = []; chosen = new Set();
      total = 0; activeQuery = ''; runIndex = null; lastQuery = run.query;
      ctx.rerender();
    }
    const box = document.querySelector('#q');
    box.value = run.query;
    box.dispatchEvent(new Event('input'));
    box.focus();
    box.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };
  // Plan B7: an exploratory run stays in the log but leaves PRISMA's records identified.
  const explore = i => {
    update(st => { const r = st.searches?.[i]; if (r) { if (r.exploratory) delete r.exploratory; else r.exploratory = true; } return st; });
    refreshLog(); ctx.refreshCounts();
  };
  // The records it brought stay in the Library; PRISMA's records identified no longer count the run.
  const removeRun = async i => {
    const r = (get().searches || [])[i]; if (!r) return;
    const point = undoPoint();   // its records stay in the Library; the log entry is offered back (lib/undo-removal.mjs)
    update(st => { if (st.searches?.[i] === r || st.searches?.[i]?.at === r.at) st.searches = st.searches.filter((_, n) => n !== i); return st; });
    refreshLog(); ctx.refreshCounts();
    offerUndo(point, 'Deleted the search from the log', () => { refreshLog(); ctx.refreshCounts(); });
  };
  const repeatWeekly = i => {
    const r = (get().searches || [])[i];
    if (!r) return;
    const src2 = SOURCES.find(o => o.name === (r.source || 'PubMed')) || SOURCES[0];
    addSchedule({ query: r.query, sourceId: src2.id, sourceName: src2.name, interval: 'weekly' });
    refreshLog();
  };
  /** What a run's More holds: the rest of what the row would otherwise carry as links. */
  const logMenu = (i, row) => {
    const r = (get().searches || [])[i]; if (!r) return [];
    const imported = r.imported || r.citationSearch || r.related;
    const sched = runQuery(r) && schedules().find(x => x.query === runQuery(r) && x.sourceName === (r.source || 'PubMed'));
    const items = [];
    if (!imported && runQuery(r)) items.push({ label: 'Search again', run: () => rerun(i) });
    if (r.status !== 'failed' && !r.retired) items.push({ label: r.exploratory ? 'Count in PRISMA' : 'Mark exploratory', run: () => explore(i) });
    if (!imported && runQuery(r) && !sched && !siteSource(r.source)) items.push({ label: 'Repeat weekly', run: () => repeatWeekly(i) });
    if (!r.citationSearch && !r.related) items.push({ label: 'Edit…', run: () => logOutside(ctx, { edit: i }) });
    items.push({ label: 'Delete', danger: true, run: () => removeRun(i) });
    return items;
  };
  function wireLog() {
    const outside = el.querySelector('#log-outside'); if (outside) outside.onclick = () => logOutside(ctx);
    const list = el.querySelector('#search-log-list'); if (!list) return;
    // A row opens, in place, the records its search brought in, one row at a time; a detail above taller than the page can scroll back stays
    // open, so the pressed row stays where it was (lib/one-open.mjs closable)
    const close = d => { d.previousElementSibling?.setAttribute('aria-expanded', 'false'); d.remove(); };
    const toggle = (row, again = false) => {
      const open = row.getAttribute('aria-expanded') === 'true';
      if (open) { const own = row.nextElementSibling; if (own?.matches('.log-detail')) close(own); if (paneRun === Number(row.dataset.log)) { paneRun = null; ctx.refreshDetails?.(); } return; }
      closable(list.querySelectorAll('.log-detail'), row).forEach(close);
      const i = Number(row.dataset.log), r = (get().searches || [])[i]; if (!r) return;
      row.setAttribute('aria-expanded', 'true'); resetPagedList(`search-log-records-${i}`);
      if (!again) { paneRun = i; paneOpen = !!ctx.openDetails;
        if (paneOpen) { try { ctx.openDetails(); ctx.refreshDetails?.(); } catch { paneOpen = false; } } }
      row.insertAdjacentHTML('afterend', logDetail(r, i));
      const d = row.nextElementSibling;
      wireDetail(d, r, i);
    };
    // The records of one run, a page at a time: a page turn redraws the detail in place.
    const wireDetail = (d, r, i) => {
      const key = `search-log-records-${i}`, recs = runRecords(r);
      const body = d.querySelector('.log-records');
      if (body) wireDataPager(body, key, { total: recs.length, size: PAGE, onChange: () => {
        d.insertAdjacentHTML('afterend', logDetail(r, i)); const next = d.nextElementSibling; d.remove(); wireDetail(next, r, i);
        next.querySelector('.ov-pager [data-dir]:not(:disabled)')?.focus();
      } });
      d.querySelectorAll('[data-log-paper]').forEach(rec => { const go = () => library().then(m => { m.focusPaper(rec.dataset.logPaper); ctx.go('library'); }); rec.onclick = go; rec.onkeydown = e => { if (e.key === 'Enter') go(); }; });
      d.querySelector('[data-log-copy]')?.addEventListener('click', async () => {
        const ok = await copyText(shownQuery(get(), r, i).text), m = d.querySelector(`#log-detail-count-${i}`);
        if (m) m.textContent = ok ? 'Query copied' : 'Could not copy the query';
      });
      d.querySelector('[data-qv-open]')?.addEventListener('click', () => openInVisualizer(shownQuery(get(), r, i).text, runDialect(r)));
      const sh = d.querySelector('.log-structure');
      if (sh) wireStructure(sh, { redraw: () => { sh.innerHTML = runStructure(r, i); }, closedSet: runFolds.get(i) || (runFolds.set(i, new Set()), runFolds.get(i)), text: () => shownQuery(get(), r, i).text, dialect: () => runDialect(r) });
      d.querySelector('[data-log-library]')?.addEventListener('click', () => {
        library().then(m => { m.showSubset(recs.map(p => p.id), `${plural(recs.length, 'record')}, ${r.source || 'PubMed'} search`); ctx.go('library'); });
      });
    };
    list.querySelectorAll('.ui-row[data-log]').forEach(row => {
      row.onclick = e => { if (e.target.closest('button, a, input, select, summary, details, code')) return; toggle(row); };
      row.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === row) { e.preventDefault(); toggle(row); } };
    });
    // the run shown in Details stays open across a redraw of the log
    if (paneRun != null) { const row = list.querySelector(`.ui-row[data-log="${paneRun}"]`); if (row) toggle(row, true); else { paneRun = null; ctx.refreshDetails?.(); } }
    list.querySelectorAll('[data-log-more]').forEach(b => b.onclick = () => { const items = logMenu(Number(b.dataset.logMore), b.closest('.ui-row')); if (items.length) showMenu(b, items, { align: 'end' }); });
    list.querySelectorAll('[data-resume]').forEach(b => b.onclick = () => {
      const i = Number(b.dataset.resume), r = (get().searches || [])[i];
      const go = resumable(r);
      if (!go) return;
      b.disabled = true;
      startAll({ query: r.query, sourceId: go.sourceId, total: go.total, dest: go.dest, entry: i, start: go.start });
    });
    const runs = get().searches || [];
    if (runs.length > LOG_PAGE) wireDataPager(list, 'search-log', { total: runs.length, size: LOG_PAGE, onChange: refreshLog });
  }
  function refreshLog() {
    el.querySelector('#search-log').innerHTML = logMarkup(get().searches || []);
    wireLog();
  }
  wireLog();
  // OpenAlex's daily allowance, from the headers of its last answer; a request that costs no credits fills it before the first search.
  const budgetEl = el.querySelector('#budget');
  if (budgetEl) {
    const at = t => when(t);
    const draw = b => {
      if (!b || (b.remaining == null && !b.closed)) { budgetEl.textContent = ''; return; }
      budgetEl.textContent = b.closed
        ? `Used up until ${at(b.resetAt || Date.now())}`
        : `${num(b.searches)} searches left`;
      budgetEl.title = b.closed && !settings().openalexKey ? 'Allowance used up. Add a key in Settings, Sources, or wait.' : '';
    };
    const refresh = () => openalexBudget({ settings: settings() }).then(b => { if (budgetEl.isConnected) draw(b); }).catch(() => {});
    const off = onBudget(() => { if (!el.isConnected) off(); else refresh(); });
    refresh();
  }
  sitePanel = site ? renderSitePanel(el.querySelector('#site-panel'), { site, box: q, ctx,
    onLogged: () => { refreshLog(); ctx.refreshCounts(); } }) : null;

  paint();
}

/** Placeholder rows in the shape of the result table, while the search runs. */
function skeleton(n) {
  return `<table class="skel"><thead><tr><th class="col-pick"></th><th class="grow">Title</th><th>Authors</th>
    <th>Journal</th><th>Year</th><th>Identifier</th></tr></thead><tbody>${Array.from({ length: n }, (_, i) => `<tr>
    <td><i class="sk sk-check"></i></td>
    <td class="grow"><i class="sk sk-title sk-t${i % 3}"></i></td>
    <td><i class="sk sk-authors"></i></td><td><i class="sk sk-journal"></i></td>
    <td><i class="sk sk-year"></i></td><td><i class="sk sk-id"></i></td></tr>`).join('')}</tbody></table>`;
}

/** Retrieved-versus-found, stated rather than labelled. A partial download is
 *  the thing a reader must be able to see (plan B6). The text holds to 24 characters: the cell is that wide. */
function statusCell(r) {
  const mark = (name, text, partial = false) => `<span class="status${partial ? ' partial' : ''}">${icon(name)}${esc(text)}</span>`;
  if (r.status === 'failed') return `<span class="status failed">${icon('warn')}Failed</span>`;
  if (r.paused) return mark('dot', `${num(r.retrieved) || '—'} of ${num(r.total) || '—'}, paused`, true);
  if (r.citationSearch || r.related) return r.exploratory ? mark('minus', `Not in PRISMA (${num(r.retrieved ?? 0)})`) : mark(r.status === 'partial' ? 'dot' : 'check', `${num(r.retrieved ?? 0)} found, ${num(r.new ?? 0)} new`, r.status === 'partial');
  if (r.retired) return mark('dot', `Retired ${String(r.retired.at || '').slice(0, 10)} (${num(r.retrieved ?? r.total ?? 0)})`);   // left out by an adopted scenario (lib/scenarios.mjs adoptScenario)
  if (r.exploratory) return mark('minus', `Not in PRISMA (${num(r.retrieved ?? r.total ?? 0)})`);
  if (r.status === 'partial') return mark('dot', `${num(r.retrieved) || '—'} of ${num(r.total) || '—'}, partial`, true);
  const n = r.total ?? r.retrieved;
  return n == null ? '<span class="meta">—</span>' : mark('check', plural(n, 'record'));
}

/**
 * A logged run's query in its row: the first line, on one line (crowding review, 6 Dec 2026; its title holds the whole; opening the row shows it
 * whole with Copy). A citation or related-article run's line describes the run; a run with no query says so quietly.
 */
function queryCell(r, q = shownQuery(get(), r)) {
  if (r.citationSearch || r.related) return `<span class="log-q">${esc(r.query || '')}</span>`;
  if (!q.text) return '<span class="log-q meta">Query not recorded</span>';
  // the first line that reads as a query: a strategy recorded under a heading ("Searches, each exactly as entered:") shows its first search
  const lines = q.text.split(/\r?\n/).filter(l => l.trim()), first = lines.find(l => hasQuerySyntax(l)) || lines[0] || q.text;
  return `<span class="log-q${q.own ? '' : ' borrowed'}" title="${esc(q.text.slice(0, 2000))}">${esc(first.trim())}</span>`;
}

/** What a record is called in its own source, for the identifier column. */
function identifier(r) {
  if (r.pmid) return `PMID ${r.pmid}`;
  if (r.doi) return r.doi;
  return r.key.replace(/^[a-z]+-/, '');
}

// A search result becomes a library record (lib/search-library.mjs libraryRecord).
const toLibrary = libraryRecord;
