// The flow diagram's boxes as targets (plan K1). Clicking a box on screen opens
// the records behind its number in the inspector's Details: the box's counts,
// one at a time, and the records that make the chosen one as a paged list. A
// count entered by hand says it has no records. The exported figure is drawn
// without any of this (lib/prisma-flow.mjs `interactive`).
import { store$get as get } from "../boot.mjs";
import { boxDetail } from '../lib/prisma-records.mjs';
import { lib_paging$pageOf as pageOf, lib_paging$pager as pager, lib_paging$wirePager as wirePager } from "../boot.mjs";
import { lib_html$esc as esc, lib_html$emptyState as emptyState } from "../boot.mjs";
import { lib_ui_actions$uiList as uiList, lib_ui_actions$uiRow as uiRow } from "../boot.mjs";
import { lib_ui_components$uiLink as uiLink } from "../boot.mjs";

const PAGE = 12;   // records a page of the pane
let box = null;      // the box clicked
let part = null;     // the count of that box in view
let group = '';      // one source or reason of that count ('' is all)
let page = 1;
let read = get;      // the project as the diagram on show counts it: Reporting passes one review's (lib/reviews.mjs scoped)

/** Sets whose counts the boxes open: `fn()` gives the project as the flow on show sees it (the whole project by default). */
export function boxesRead(fn) { read = fn || get; }

/** Picks a box from elsewhere (the Overview's Identified row), as a press on it would. */
export function pickBox(id) { box = id; part = null; group = ''; page = 1; }

/** Marks the picked box on a drawn diagram. */
function mark(host) {
  host.querySelectorAll('[data-box]').forEach(g => g.toggleAttribute('data-on', g.dataset.box === box));
}
export const markBox = mark;

/** Makes a host's diagram respond: a press or Enter on a box opens its records. */
export function wireBoxes(host, ctx) {
  mark(host);
  const pick = g => {
    if (!g) return;
    box = g.dataset.box; part = null; group = ''; page = 1;
    ctx.openDetails?.();
    document.querySelectorAll('[data-prisma-preview]').forEach(mark);
  };
  host.onclick = e => pick(e.target.closest?.('[data-box]'));
  host.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { const g = e.target.closest?.('[data-box]'); if (g) { e.preventDefault(); pick(g); } } };
}

/**
 * The Details section for the picked box, or null (plan v1 step 6; the owner, 6 Dec 2026, on the first draft: "weird"). One line a row:
 * the box's counts when it prints more than one (a press picks one), the reasons or sources of the count with how many each (a press
 * narrows the records to it), then the records, a study's name opening it, its title in the tooltip. No repeated count, no fields.
 */
export function recordsSection(ctx) {
  if (!box) return null;
  const d = boxDetail(read(), box);
  if (!d) return null;
  if (!d.parts.some(p => p.field === part)) part = d.parts.find(p => p.count != null)?.field || d.parts[0].field;
  const p = d.parts.find(x => x.field === part);
  if (!p.groups.some(g => g.name === group)) group = '';
  const list = group ? p.groups.find(g => g.name === group).records : p.records;
  const size = PAGE;
  const view = pageOf(list, page, size);
  page = view.page;
  const fmt = n => (n == null ? 'No count' : Number(n).toLocaleString('en-US'));
  // a row that picks: its words a button, its count a text cell; the one in view is heavier (aria-current)
  const pick = (attr, value, label, n, on) => uiRow({ table: true, attrs: on ? { 'aria-current': 'true' } : {},
    main: { html: `<button type="button" class="box-pick" ${attr}="${esc(value)}" title="${esc(label)}"${on ? ' aria-current="true"' : ''}>${esc(label)}</button>` },
    cells: [{ col: 'count', kind: 'text', ch: 8, html: esc(fmt(n)) }] });
  const counts = d.parts.length > 1 ? uiList({ id: 'box-counts', label: 'Counts in this box', cols: ['count'], text: 'short',
    rows: d.parts.map(x => pick('data-box-part', x.field, x.label, x.count, x.field === part)) }) : '';
  const reasons = !p.manual && p.groups.length > 1 ? uiList({ id: 'box-groups', label: 'Reasons and sources', cols: ['count'],
    rows: [pick('data-box-group', '', 'All', p.records.length, !group), ...p.groups.map(g => pick('data-box-group', g.name, g.name, g.records.length, g.name === group))] }) : '';
  const state = p.manual
    ? `<p class="meta">${esc(p.note)}${p.projectCount != null ? ` Project count ${fmt(p.projectCount)}.` : ''}</p>`
    : p.note ? `<p class="meta">${esc(p.note)}</p>` : '';
  const records = p.manual || p.count == null ? '' : view.items.length
    ? `${uiList({ id: 'box-records', label: 'Records in this box', rows: view.items.map(r => {
        const name = `${r.label}${r.year && !String(r.label).includes(String(r.year)) ? ` ${r.year}` : ''}`;
        return uiRow({ table: true, main: { html: r.removed || r.plain ? `<span class="box-rec" title="${esc(r.title || name)}">${esc(name)}</span>` : uiLink({ label: name, title: r.title || name, attrs: { 'data-rec': r.id } }) } });
      }) })}${pager({ id: 'box-pager', page: view.page, pages: view.pages, total: list.length, label: 'records', size })}`
    : emptyState({ title: 'No records', size: 'inline' });
  return { title: d.label, meta: p.manual ? 'Entered by hand' : fmt(p.count),
    html: `${counts}${state}${reasons}${records}`,
    wire: el => {
      el.querySelectorAll('[data-box-part]').forEach(b => b.onclick = () => { part = b.dataset.boxPart; group = ''; page = 1; ctx.openDetails?.(); });
      el.querySelectorAll('[data-box-group]').forEach(b => b.onclick = () => { group = b.dataset.boxGroup; page = 1; ctx.openDetails?.(); });
      wirePager(el, 'box-pager', n => { page = n; ctx.openDetails?.(); });
      el.querySelectorAll('[data-rec]').forEach(b => b.onclick = () => {
        const paper = (read().papers || []).find(x => x.id === b.dataset.rec);
        ctx.showStudy?.(b.dataset.rec, Boolean(paper?.pdf));
      });
    } };
}
