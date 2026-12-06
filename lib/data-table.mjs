// A table of results a researcher can work with (the owner, 28 Nov 2026: "the analysis explore tables should all be definitely interactive"): a
// column's header sorts it (ascending, descending, then as drawn), a field filters the rows when there are more than a screen's few,
// Columns shows and hides the columns, a row's title opens what it stands for, and Copy table and Download table (tab-separated) take what is shown. Pinned
// rows (a pool of all the rows) stay first whatever the order. Blanks sort last both ways; numbers sort as numbers.
// The state (order, hidden columns, filter) is kept here by the table's id while the app is open, so a repaint of the page, an answer
// that comes later or the same table asked again keeps it. Significance marks (sigOf, sigMark, sigLegend) are the app's one rule: a
// stronger mark and fill for p < 0.05 after the table's multiplicity adjustment (Holm where there is one), a lighter one for p < 0.05
// before adjustment only, each a text mark as well as a fill, so neither colour nor fill alone carries it.
// Used by Syntheses › Explore (lib/explore-view.mjs) and the Analysis page's results tables (cellTable); ui-library.html previews it; app/test/data-table.test.mjs.
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar } from "../boot.mjs";
import { lib_ui_components$tableRegion as tableRegion } from "../boot.mjs";
import { lib_menu$showMenu as showMenu } from "../boot.mjs";
import { lib_icons$icon as icon } from "../boot.mjs";
import { lib_paging$pageOf as pageOf, lib_paging$pager as pager, lib_paging$wirePager as wirePager } from "../boot.mjs";

/** Rows of a results table per page (the owner, 28 Nov 2026: "what i told you about long lists without pagination"): a longer table pages
 *  by default, its pinned rows on every page; a spec's `pageSize` sets another size. The sweep `long-lists` fails a page drawing more. */
export const TABLE_PAGE = 20;

const states = new Map();
/** The kept state of table `id`: { sort: { key, dir: 1 | -1 } | null, hidden: Set of column keys, q: filter text, expanded: Set of rows' `open` keys }. */
export function tableState(id) {
  let s = states.get(id);
  if (!s) states.set(id, (s = { sort: null, hidden: new Set(), q: '', expanded: new Set(), page: 1 }));
  return s;
}
const specs = new Map();
// A header that sorts says so before it is pressed: two quiet chevrons, the one for the order shown in ink (a press changes fill, never width).
export const SORT_MARK = '<svg class="ui-sort-mark" viewBox="0 0 8 12" width="8" height="12" aria-hidden="true" focusable="false"><path class="ui-sort-up" d="M1 5 4 2 7 5"/><path class="ui-sort-down" d="M1 7 4 10 7 7"/></svg>';

/** A cell longer than this (characters of its text) is long text: its column wraps; shorter ones stay on one line. */
const LONG_CELL = 40;
const blank = v => v == null || v === '' || (typeof v === 'number' && !Number.isFinite(v));
const text = html => String(html ?? '').replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const fold = v => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Compares two sort values: numbers as numbers, text in the reader's order with digits as numbers, blanks last whatever the direction. */
export function compareValues(a, b, dir = 1) {
  const ba = blank(a), bb = blank(b);
  if (ba || bb) return ba === bb ? 0 : ba ? 1 : -1;
  if (typeof a === 'number' && typeof b === 'number') return dir * (a - b);
  return dir * String(a).localeCompare(String(b), 'en', { numeric: true, sensitivity: 'base' });
}

/** The rows as shown: pinned first in their order, then the rest filtered by `q` and sorted by the state's column. */
export function shownRows(spec, st = tableState(spec.id)) {
  const cols = spec.columns, by = st.sort && cols.find(c => c.key === st.sort.key);
  const value = (c, r) => (c.sort ? c.sort(r.data) : text(c.cell(r.data)));
  const q = fold(st.q.trim());
  const keep = r => !q || cols.some(c => fold(c.text ? c.text(r.data) : text(c.cell(r.data))).includes(q));
  const pinned = spec.rows.filter(r => r.pinned), rest = spec.rows.map((r, i) => ({ r, i })).filter(x => !x.r.pinned && keep(x.r));
  if (by) rest.sort((x, y) => compareValues(value(by, x.r), value(by, y.r), st.sort.dir) || x.i - y.i);
  return [...pinned, ...rest.map(x => x.r)];
}

/** One step of a header's press: ascending, descending, then as drawn. */
export function nextSort(sort, key) {
  if (!sort || sort.key !== key) return { key, dir: 1 };
  return sort.dir === 1 ? { key, dir: -1 } : null;
}

/** The shown table as tab-separated text: the visible columns' labels, then each shown row. */
export function tableTsv(spec, st = tableState(spec.id)) {
  const cols = spec.columns.filter(c => !st.hidden.has(c.key));
  return [cols.map(c => c.full || c.label || c.key).join('\t'), ...shownRows(spec, st).map(r => cols.map(c => (c.text ? c.text(r.data) : text(c.cell(r.data)))).join('\t'))].join('\n');
}

function inner(spec) {
  const st = tableState(spec.id), cols = spec.columns.filter(c => !st.hidden.has(c.key)), all = shownRows(spec, st);
  // the pinned rows lead every page; the rest page (filtering and sorting go back to the first page)
  const pinned = all.filter(r => r.pinned), rest = all.filter(r => !r.pinned), size = spec.pageSize || TABLE_PAGE;
  const part = pageOf(rest, st.page || 1, size);
  st.page = part.page;
  const rows = [...pinned, ...part.items];
  const foot = pager({ id: `${spec.id}-pages`, page: part.page, pages: part.pages, total: rest.length, size, label: spec.noun || 'rows' });
  const search = spec.search ?? spec.rows.filter(r => !r.pinned).length > 8;
  // a table of one row (the pool alone) has nothing to sort, filter or hide: no tools
  // a table whose page holds Copy and Download itself (spec.overflow false) draws Columns alone: one More on the page, not two
  const overflow = spec.overflow === false ? [] : [{ id: `${spec.id}-copy`, label: 'Copy table' }, { id: `${spec.id}-save`, label: 'Download table' }];
  const bar = spec.tools === false || spec.rows.filter(r => !r.pinned).length < 2 ? '' : uiBar({ kind: 'tools', density: 'dense', label: `${spec.label} tools`, id: `${spec.id}-tools`,
    filters: search ? [{ type: 'search', id: `${spec.id}-q`, label: spec.searchLabel || `Filter ${spec.label.toLowerCase()}`, placeholder: 'Filter rows', value: st.q }] : [],
    actions: [{ id: `${spec.id}-cols`, label: 'Columns', icon: 'table', role: 'quiet', menu: true }],
    overflow });
  const head = cols.map(c => {
    const on = st.sort?.key === c.key, dir = on ? (st.sort.dir === 1 ? 'ascending' : 'descending') : 'none';
    return `<th scope="col"${c.cls ? ` class="${c.cls}"` : ''} aria-sort="${dir}"${c.title ? ` title="${esc(c.title)}"` : ''}>${c.sortable === false ? (c.label ? esc(c.label) : '')
      : `<button type="button" class="ui-sort" data-sort-key="${esc(c.key)}" aria-label="Sort by ${esc(c.aria || c.label || c.key)}">${esc(c.label || '')}${SORT_MARK}</button>`}</th>`;
  }).join('');
  // Each column keeps the width its content needs (the owner, 6 Dec 2026: "you dont have to fit the width and never allow those mistakes"):
  // a column whose longest shown value is short holds it on one line, a column of long text wraps from a readable minimum, the table is
  // laid out by its content (ui-dt: never fixed shares of the width) and scrolls sideways in its own region with the first column kept.
  // So no cell's text is ever drawn over its neighbour's; app/tools/table-cells.mjs checks it on a real project.
  const long = cols.map(c => rows.some(r => (c.text ? String(c.text(r.data) ?? '') : text(c.cell(r.data))).length > LONG_CELL));
  const fit = (j, cls) => { const c = [cls, long[j] ? 'ui-dt-wrap' : ''].filter(Boolean).join(' '); return c ? ` class="${c}"` : ''; };
  const body = rows.map(r => {
    const attrs = Object.entries(r.attrs || {}).map(([k, v]) => ` ${k}="${esc(v)}"`).join('');
    // a row that opens: its name is a button, and the whole row answers a press; one with a detail opens it beneath, in place (a chevron says which)
    const opens = r.open != null && (spec.onRow || r.detail), shut = r.detail && !st.expanded.has(String(r.open));
    const row = `<tr${r.pinned ? ' class="syn-res-all" data-pinned=""' : ''}${r.title ? ` title="${esc(r.title)}"` : ''}${opens ? ` data-row-press="${esc(r.open)}"` : ''}${attrs}>${cols.map((c, j) => {
      const sig = c.sig ? c.sig(r.data) : null, tag = j === 0 ? 'th' : 'td';
      let html = c.cell(r.data);
      if (j === 0 && opens) html = `<button type="button" class="ui-row-open" data-row-open="${esc(r.open)}"${r.detail ? ` aria-expanded="${!shut}"` : ''}>${r.detail ? icon(shut ? 'chevron-right' : 'chevron-down', { size: 12 }) : ''}${html}</button>`;
      return `<${tag}${j === 0 ? ' scope="row"' : ''}${fit(j, c.cellCls)}${sig ? ` data-sig="${sig}"` : ''}>${html}${sig ? sigMark(sig) : ''}</${tag}>`;
    }).join('')}</tr>`;
    return r.detail && !shut ? `${row}<tr class="ui-row-more" data-row-detail="${esc(r.open)}"><td colspan="${cols.length}">${r.detail()}</td></tr>` : row;
  }).join('');
  const empty = rows.length ? '' : `<p class="meta" role="status">No row matches ${esc(st.q)}</p>`;
  return `${bar}${tableRegion({ label: spec.label, sticky: true, html: `<table class="${spec.cls || 'cl syn-results'} ui-dt" id="${spec.id}" data-dt=""><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>` })}${empty}${foot}`;
}

/**
 * A table of results: { id, label, columns: [{ key, label, title?, cls?, cellCls?, cell(data) → html, text?(data) → text, sort?(data) →
 * value, sig?(data) → 'strong' | 'nominal' | null, sortable?: false, hideable?: false }], rows: [{ data, pinned?, title?, attrs?, open?,
 * detail?() → html (drawn beneath the row while it is open; a [data-open-study] button inside calls onStudy) }], search?: boolean (default:
 * more than 8 rows), cls?, onRow?(open), onStudy?(id), overflow?: false (the page holds Copy and Download), pageSize? (TABLE_PAGE), noun? (the
 * pager's word for the rows), tools?: false (no tool bar: a short table inside another view) }. Draw its html, then wireDataTable(root, id) once it is in the page.
 */
/** The spec dataTable last drew under `id` (for a page that holds the table's Copy or Download itself), or null. */
export const tableSpec = id => specs.get(id) || null;

export function dataTable(spec) {
  specs.set(spec.id, spec);
  return `<div class="ui-data-table" data-table-host="${esc(spec.id)}">${inner(spec)}</div>`;
}

/** Wires the table drawn by dataTable(spec) under `root`: header presses, the filter, Columns, Copy table, Download table, a row's title. */
export function wireDataTable(root, id, { say = null } = {}) {
  if (root?.matches?.(`[data-table-host="${id}"]`)) root = root.parentElement || root;
  const host = root.querySelector(`[data-table-host="${globalThis.CSS?.escape ? CSS.escape(id) : id}"]`), spec = specs.get(id);
  if (!host || !spec) return;
  const st = tableState(id);
  const redraw = (focus = null) => {
    host.innerHTML = inner(spec); wire();
    if (focus) { const el = host.querySelector(focus); el?.focus(); if (el && 'selectionStart' in el) { const n = el.value.length; el.setSelectionRange?.(n, n); } }
  };
  // a table drawn inside another's row (a nested results table) wires its own controls: each table takes only those of its own host
  const mine = sel => [...host.querySelectorAll(sel)].filter(el => (el.closest ? el.closest('[data-table-host]') === host : true));
  const wire = () => {
    for (const b of mine('[data-sort-key]')) b.onclick = () => { st.sort = nextSort(st.sort, b.dataset.sortKey); st.page = 1; redraw(`[data-sort-key="${b.dataset.sortKey}"]`); };
    const q = host.querySelector(`#${id}-q`);
    if (q) q.oninput = () => { st.q = q.value; st.page = 1; redraw(`#${id}-q`); };
    wirePager(host, `${id}-pages`, n => { st.page = n; redraw(); });
    const cols = host.querySelector(`#${id}-cols`);
    const items = () => spec.columns.filter((c, j) => j > 0 && c.hideable !== false && c.label).map(c => ({ label: c.label, keep: true, checked: !st.hidden.has(c.key),
      run: () => { if (st.hidden.has(c.key)) st.hidden.delete(c.key); else st.hidden.add(c.key); redraw(); } }));
    if (cols) cols.onclick = () => showMenu(cols, items(), { minWidth: 200, refresh: items });
    const copy = host.querySelector(`#${id}-copy`);
    if (copy) copy.onclick = async () => { try { await navigator.clipboard.writeText(tableTsv(spec)); say?.('Table copied'); } catch { say?.('The table could not be copied'); } };
    const save = host.querySelector(`#${id}-save`);
    if (save) save.onclick = () => {
      const url = URL.createObjectURL(new Blob([tableTsv(spec)], { type: 'text/tab-separated-values' })), a = document.createElement('a');
      a.href = url; a.download = `${(spec.file || spec.label).replace(/[^\w -]+/g, '').trim() || 'table'}.tsv`; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    // a press anywhere on a row that opens (not on a control inside it): its detail opens or closes in place, then the page hears of it
    for (const tr of mine('tr[data-row-press]')) tr.onclick = e => {
      if (e.target.closest('a, input, select, textarea, [data-open-study], button:not([data-row-open])')) return;
      const key = tr.dataset.rowPress, row = spec.rows.find(r => String(r.open) === key);
      if (row?.detail) { if (st.expanded.has(key)) st.expanded.delete(key); else st.expanded.add(key); redraw(`[data-row-open="${globalThis.CSS?.escape ? CSS.escape(key) : key}"]`); }
      spec.onRow?.(key);
    };
    // a study named in a row's detail opens its data
    if (spec.onStudy) for (const b of mine('[data-open-study]')) b.onclick = () => spec.onStudy(b.dataset.openStudy);
    for (const nested of host.querySelectorAll('[data-table-host]')) if (nested.parentElement?.closest?.('[data-table-host]') === host) wireDataTable(nested.parentElement, nested.dataset.tableHost, { say });
  };
  wire();
}

/** A p value's mark: 'strong' when p < 0.05 after the adjustment (`adjusted`, the p itself when nothing is adjusted), 'nominal' when only
 *  the unadjusted p is, else null. */
export function sigOf(p, adjusted = p) {
  if (p == null || !Number.isFinite(p)) return null;
  if (adjusted != null && Number.isFinite(adjusted) && adjusted < 0.05) return 'strong';
  return p < 0.05 ? 'nominal' : null;
}
const SIG_WORDS = { strong: 'p < 0.05 after adjustment for the comparisons in the table', nominal: 'p < 0.05 before adjustment only' };
/** The text mark of a significance (two asterisks, or one), named for a screen reader. */
export const sigMark = sig => (sig ? `<span class="ui-sig" data-sig="${sig}" title="${SIG_WORDS[sig]}" aria-label="${SIG_WORDS[sig]}">${sig === 'strong' ? '**' : '*'}</span>` : '');
/**
 * The key under a matrix of differences (row minus column): the colour and its scale, linear in the size of the difference from 0 to the
 * largest in the matrix (`max`), and the marks (Sham, a co-author, 30 Nov 2026: "stars on the significant values; is the scale log or
 * linear"). `marks`: the matrix has a mark to explain (none: the key says no pair passes).
 */
export function matrixKey({ max = null, marks = { strong: false, nominal: false }, adjust = "Holm's adjustment", nominal = true } = {}) {
  const top = Number.isFinite(max) && max > 0 ? max.toFixed(2) : null;
  const scale = `Blue: row higher. Orange: row lower. Colour depth is linear in the size of the difference, from none at 0 to the deepest at ${top ? `the matrix's largest, ${top}` : "the matrix's largest"}.`;
  // `nominal: false`: the matrix marks the adjusted p alone (the Explore page's compact cells)
  const sig = `** p < 0.05 after ${adjust}${nominal ? `; * p < 0.05 before ${adjust} only` : ''}.${marks.strong ? '' : ` No difference has p < 0.05 after ${adjust}.`}`;
  return `<p class="meta ui-matrix-key">${esc(`${scale} ${sig}`)}</p>`;
}
/** What the marks mean, under a table that has any. `adjust`: the adjustment's name ("Holm's adjustment"), or '' when none applies. */
export function sigLegend({ strong = true, nominal = true, adjust = "Holm's adjustment" } = {}) {
  const parts = [strong ? `** p < 0.05${adjust ? ` after ${adjust}` : ''}` : '', nominal && adjust ? `* p < 0.05 before ${adjust} only` : ''].filter(Boolean);
  return parts.length ? `<p class="meta ui-sig-legend">${esc(parts.join('. '))}.</p>` : '';
}

/** Wires every table dataTable drew under `root` (each page that sets its html calls it once the html is in). */
export function wireDataTables(root, opts = {}) {
  for (const host of root?.querySelectorAll?.('[data-table-host]') || []) wireDataTable(root, host.dataset.tableHost, opts);
}

/** The number a printed figure leads with ("\u22120.52 [\u22120.90, 0.10]" is −0.52, "<0.001" sorts as 0.0009, "12.5%" is 12.5), or null. */
export function figureOf(t) {
  const m = /^\s*([<>≤≥]?)\s*([-\u2212\u2013]?)(\d+(?:\.\d+)?|\.\d+)(?:e([-+]?\d+))?/i.exec(String(t ?? '').replace(/[\u00a0\u2009]/g, ' '));
  if (!m) return null;
  let v = Number(m[3]) * (m[4] ? 10 ** Number(m[4]) : 1) * (m[2] ? -1 : 1);
  if (m[1] === '<' || m[1] === '≤') v *= 0.9; else if (m[1] === '>' || m[1] === '≥') v *= 1.1;
  return v;
}

/** An id a table can be kept and found by: letters, digits and dashes only. */
export const tableId = (...parts) => parts.map(p => String(p ?? '')).join('-').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'table';

/**
 * A results table from its printed cells, for the pages that build their tables as rows of cells (the Analysis page's): `head` the columns
 * [{ label, title?, aria? (the name a blank header is sorted by), cls?, cellCls?, sortable?, hideable? }]; `rows` [{ cells: [html | { html, sort?, text?, sig? }], pinned?, title?, attrs?, open?,
 * detail?() (drawn beneath the row while it is open; the row's first cell becomes its press, so it holds no control) }]
 * (or the cells array alone). A cell sorts by `sort`, else by the number its text leads with, else by its text; `sig` marks it
 * (sigOf). The first column is the row's name and is never hidden. A row with `open` and no detail is pressed through `onRow(open)` (its sources);
 * `tools: false` draws no tool bar, `overflow: false` leaves Copy and Download to the page.
 */
export function cellTable({ id, label, file, cls = 'an-res', head, rows, search, pageSize, noun, tools, overflow, onRow }) {
  rows = rows.map(r => (Array.isArray(r) ? { cells: r } : r));
  const cellOf = (d, j) => { const c = d[j]; return c != null && typeof c === 'object' ? c : { html: c ?? '' }; };
  const columns = head.map((h, j) => {
    const anySig = rows.some(r => cellOf(r.cells, j).sig);
    return { key: h.key || `c${j}`, label: h.label, title: h.title, aria: h.aria, cls: h.cls, cellCls: h.cellCls, sortable: h.sortable, hideable: j === 0 ? false : h.hideable,
      cell: d => cellOf(d, j).html, text: d => { const c = cellOf(d, j); return c.text ?? text(c.html); },
      sort: d => { const c = cellOf(d, j); if (c.sort !== undefined) return c.sort; const t = c.text ?? text(c.html), v = figureOf(t); return v ?? (/^(?:[\u2014\u2013-]|NA|n\/a)?$/i.test(t) ? null : t); },
      ...(anySig ? { sig: d => cellOf(d, j).sig || null } : {}) };
  });
  return dataTable({ id, label, file, cls, columns, search, ...(pageSize ? { pageSize } : {}), ...(noun ? { noun } : {}),
    ...(tools === false ? { tools } : {}), ...(overflow === false ? { overflow } : {}), ...(onRow ? { onRow } : {}),
    rows: rows.map(r => ({ data: r.cells, pinned: r.pinned, title: r.title, attrs: r.attrs, ...(r.detail ? { open: r.open, detail: r.detail } : r.open != null && onRow ? { open: r.open } : {}) })) });
}

const attr = (a, name) => (new RegExp(`\\b${name}="([^"]*)"`).exec(a) || [])[1];
/**
 * A drawn <table> with a head made a results table (cellTable), for the pages whose tables are written as html: each head cell a column
 * (its text the label, its class kept), each body row a row (a row with data-pinned stays first; its other data- attributes are kept), a cell spanning columns followed by
 * blanks. No row, no results table. A column headed with a p ("p", "LRT p", "p for asymmetry") marks each p below 0.05 (sigOf, unadjusted). A table with no head
 * (a list of facts) is not a results table: null.
 */
export function htmlTable(html, { id, label, file } = {}) {
  const head = /<thead>([\s\S]*?)<\/thead>/.exec(html), body = /<tbody>([\s\S]*?)<\/tbody>/.exec(html);
  if (!head || !body) return null;
  const cols = [...head[1].matchAll(/<th\b([^>]*)>([\s\S]*?)<\/th>/g)].map(m => ({ label: text(m[2]), cls: attr(m[1], 'class'), title: attr(m[1], 'title') }));
  if (!cols.length) return null;
  const pCol = cols.map(c => /(^|\s)p(\s|$)|^p\b|\bp$/i.test(c.label));
  const rows = [...body[1].matchAll(/<tr\b([^>]*)>([\s\S]*?)<\/tr>/g)].map(m => {
    const cells = [];
    for (const c of m[2].matchAll(/<(td|th)\b([^>]*)>([\s\S]*?)<\/\1>/g)) {
      const j = cells.length, t = text(c[3]), p = pCol[j] ? figureOf(t) : null;
      cells.push({ html: c[3], ...(pCol[j] ? { sort: p, sig: sigOf(p) } : {}) });
      for (let n = Number(attr(c[2], 'colspan') || 1); n > 1; n--) cells.push({ html: '' });
    }
    while (cells.length < cols.length) cells.push({ html: '' });
    const attrs = Object.fromEntries([...m[1].matchAll(/\b(data-[\w-]+)(?:="([^"]*)")?/g)].filter(x => x[1] !== 'data-pinned').map(x => [x[1], x[2] ?? '']));
    return { cells: cells.slice(0, cols.length), pinned: /\bdata-pinned\b/.test(m[1]), attrs };
  }).filter(r => r.cells.some(c => c.html !== ''));
  if (!rows.length) return null;
  const own = attr(/<table\b([^>]*)>/.exec(html)?.[1] || '', 'class');   // the table's own class (sv-table) is kept beside the results table's
  return { html: cellTable({ id, label, file, cls: own ? `an-res ${own}` : 'an-res', head: cols.map((c, j) => ({ label: c.label, title: c.title, cls: c.cls, cellCls: j === 0 ? c.cls : undefined })), rows }),
    sig: rows.some(r => r.cells.some(c => c.sig)) };
}
