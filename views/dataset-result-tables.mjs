// The same kept result is readable from Datasets and from Tables and figures.
// Each table is the shared results table (lib/data-table.mjs cellTable): a header sorts it, Columns hides a column, Copy table and
// Download table take what is shown (the owner, 5 Dec 2026: the analysis tables were not interactive). A row named by a group of the
// analysis opens that group's rows in Patient data (`sources`, lib/result-sources.mjs); a traced cell (result.cells) is a press that opens
// its own patients, and its title gives the full values (work queue row 91). A table with indented rows under a variable
// (Table 1) keeps its order: a sort would part a level from its variable. Exports always use the complete result.
import { lib_text$esc as esc } from "../boot.mjs";
import { cellTable, tableId, wireDataTables } from '../lib/data-table.mjs';
import { lib_paging$PAGE_SIZE as PAGE_SIZE, lib_paging$SUMMARY_PAGE_SIZE as SUMMARY_PAGE_SIZE, lib_paging$pageOf as pageOf, lib_paging$pager as pager, lib_paging$wirePager as wirePager } from "../boot.mjs";
import { lib_dates$plural as plural } from "../boot.mjs";
import { cellSource } from '../lib/dataset-result-rows.mjs';

/** Opens Patient data limited to the rows `ids` (participant or case ids), named by `label`. */
export async function openPatientsUsed(go, ids, label) {
  const [m, pc, { get }] = await Promise.all([import('./patients.mjs'), import('../lib/patient-cases.mjs'), import('../store.mjs')]);
  // a case row (lib/patient-cases.mjs) stands for its reports: Patient data lists the reports, so a case opens as its members
  const cases = new Map(pc.casesOf(get()).map(c => [String(c.id), c]));
  m.showOnly(ids.flatMap(id => cases.get(String(id))?.members.map(x => String(x.id)) || [id]), label);
  go('patients');
}

/**
 * Draws `result.tables` into `host`. `id` keeps each table's sort and hidden columns (give the project and result in it); `publication`:
 * the print-styled table of Tables and figures (no tool bar: its title bar downloads the result); `sources` (lib/result-sources.mjs) with
 * `onSources(ids, label)` makes a group's row open its rows; `say` speaks Copy table's outcome.
 */
export function mountResultTables(host, result, { id, publication = false, rowPlaceholder = '', sources = null, onSources = null, say = null }) {
  if (!host) return;
  // each table keeps its index in result.tables, which the cell sources (result.cells.tables) are indexed by
  const tables = (result.tables || []).map((table, t) => ({ table, t })).filter(x => x.table?.header?.length);
  const cellOf = new Map();
  host._cellPress = key => { const c = cellOf.get(key); if (c?.ids?.length && !c.stale) onSources(c.ids, c.name); };
  if (!host._cellWired && host.addEventListener) {
    host._cellWired = true;
    host.addEventListener('click', e => { const b = e.target.closest?.('[data-cell]'); if (b && host.contains(b)) { e.stopPropagation(); host._cellPress?.(b.dataset.cell); } });
  }
  let tablePage = 1;
  // a wide table pages its value columns (the name column stays); its rows page in the results table itself (PAGE_SIZE a page)
  const columnPage = new Map();
  function draw() {
    const view = pageOf(tables, tablePage, SUMMARY_PAGE_SIZE), at = (view.page - 1) * SUMMARY_PAGE_SIZE;
    host.innerHTML = view.items.map(({ table, t }, i) => `<div class="panel-body tight" data-result-table="${i}">${tableHtml(table, at + i, t)}</div>`).join('')
      + pager({ id: id + '-tables', ...view, total: tables.length, label: 'tables', size: SUMMARY_PAGE_SIZE });
    wirePager(host, id + '-tables', next => { tablePage = next; draw(); });
    view.items.forEach((_, i) => wirePager(host, `${tableId(id, at + i)}-columns`, next => { columnPage.set(at + i, next); draw(); }));
    wireDataTables(host, { say });
  }
  // a traced cell: its value pressable when its patients can be shown, its title the full values (rounding is only in the printed text)
  function traced(t, r, k, value, html) {
    if (value === '' || value === '\u2014') return null;
    // a result read with its sources (a patient-table result) opens its patients; any other traced result still gives its full values
    const c = sources?.cell ? sources.cell(t, r, k) : result.cells ? cellSource({ result }, t, r, k) : null;
    if (!c) return null;
    const key = `${t}:${r}:${k}`, row = c.parts[0].row, n = sources?.cell ? c.ids?.length : null;
    const name = [row.term, row.group === 'All' ? '' : row.group].filter(Boolean).join(', ');
    cellOf.set(key, { ids: c.ids, stale: c.stale, name: `${name}: ${value}` });
    const full = c.parts.filter(p => p.stat).map(p => `${p.label} ${p.value == null ? 'not estimable' : String(Number(p.value.toPrecision(12)))}`).join(', ');
    const kept = n ? (n <= 12 ? c.ids.join(', ') : `${c.ids.slice(0, 12).join(', ')} and ${n - 12} more`) : '';
    const who = !n ? '' : c.stale ? `${plural(n, 'patient')} when kept, before the data changed: ${kept}` : `Show the ${plural(n, 'patient')}`;
    const title = [full, who].filter(Boolean).join('\n');
    if (!title) return null;
    return n && !c.stale && onSources ? `<button type="button" class="link cell-src" data-cell="${key}" title="${esc(title)}">${html}</button>` : `<span title="${esc(title)}">${html}</span>`;
  }
  function tableHtml(table, n, t) {
    const title = table.title || result.title || 'Result', sub = new Set(table.sub || []), fit = table.header.includes('Test');
    const keepOrder = sub.size > 0;
    const values = table.header.map((_, k) => k).slice(1), columns = pageOf(values, columnPage.get(n) || 1, SUMMARY_PAGE_SIZE), keys = [0, ...columns.items];
    const head = keys.map(k => ({ key: `c${k}`, label: String(table.header[k] ?? ''), ...(k ? {} : { cls: 'grow', cellCls: 'grow', aria: 'row name' }), ...(keepOrder ? { sortable: false } : {}) }));
    const rows = table.rows.map((row, r) => {
      const name = String(row[0] ?? '');
      const cells = keys.map(k => {
        const value = String(row[k] ?? '');
        if (!k) return { html: esc(value === '' ? rowPlaceholder : value), text: value };
        const html = fit ? esc(value).replaceAll(', ', ', ') : esc(value);
        return { html: traced(t, r, k, value, html) ?? html, text: value };
      });
      const ids = onSources && name && !sub.has(r) ? sources?.of(name) : null;
      return { cells, ...(sub.has(r) ? { attrs: { 'data-sub': '' } } : {}),
        ...(ids?.length ? { open: `${r}`, title: `Show the ${plural(ids.length, 'patient')} of ${name}` } : {}) };
    });
    const press = rows.some(r => r.open != null) ? key => {
      const name = String(table.rows[Number(key)]?.[0] ?? ''), ids = sources?.of(name);
      if (ids?.length) onSources(ids, `${name}, ${result.title || title}`);
    } : null;
    const cls = publication ? 'ep-table' : fit ? 'da-table da-fit' : 'da-table';
    return (table.title && table.title !== result.title ? `<div class="meta">${esc(table.title)}</div>` : '')
      + cellTable({ id: tableId(id, n), label: `${title} table`, file: title, cls, head, rows, pageSize: PAGE_SIZE,
        ...(keepOrder ? { search: false } : {}), ...(publication ? { tools: false } : {}), ...(press ? { onRow: press } : {}) })
      + (columns.pages > 1 ? pager({ id: `${tableId(id, n)}-columns`, ...columns, total: values.length, label: 'value columns', size: SUMMARY_PAGE_SIZE }) : '');
  }
  draw();
}
