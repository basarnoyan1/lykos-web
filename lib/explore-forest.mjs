// Syntheses › Explore, the forest of an answer (docs/Explore_And_Help.md, "Forest"): each row the question keeps under its level's heading,
// the level's pool as a diamond (the table's own number) with its prediction interval, the pool of all of them at the foot of every page. A
// long forest pages (PAGE rows), the overall pool on each page; a row opens its study as every change figure's does (data-chart-ids).
import { forestSvg } from './output-charts.mjs';
import { lib_paging$pager as pager, lib_paging$wirePager as wirePager } from "../boot.mjs";
import { lib_html$sanitizeSvg as sanitizeSvg } from "../boot.mjs";
import { exploreForest } from './change-explore.mjs';
import { sharedAxis } from './change-tables.mjs';
import { figureTokens } from './figure-style.mjs';
import { lib_ui_actions$uiBar as uiBar, lib_ui_actions$watchWidth as watchWidth } from "../boot.mjs";
import { lib_text$esc as esc } from "../boot.mjs";
import { compareValues } from './data-table.mjs';

export const PAGE = 40;
const watches = new WeakMap();   // the forest host's width watch (its stop), one at a time
let page = 1, shownFor = '';
/** The order of the rows within each group, kept while the app is open: as drawn (by trial), by estimate either way, by width of the CI. */
let order = 'trial';
const ORDERS = [['trial', 'By trial'], ['est-up', 'Estimate, low to high'], ['est-down', 'Estimate, high to low'], ['ci', 'Widest interval first']];

/** The forest section of an answer: a heading, the drawing's host and its pager. `key` names the question (a new one starts on page 1). */
export function forestSection(key, focusText = '') {
  if (key !== shownFor) { shownFor = key; page = 1; }
  const bar = uiBar({ kind: 'tools', density: 'dense', label: 'Forest', id: 'syn-explore-forest-bar',
    filters: [{ type: 'select', id: 'syn-explore-forest-order', label: 'Order', options: ORDERS, value: order }],
    actions: focusText ? [{ id: 'syn-explore-forest-all', label: 'Show every group', role: 'quiet' }] : [] });
  return `<section class="syn-sec syn-explore-sec" id="syn-explore-forest-sec"><h3>Forest</h3>${bar}${focusText ? `<p class="meta" role="status">${esc(focusText)}</p>` : ''}<div class="chart-svg" id="syn-explore-forest"></div><div id="syn-explore-forest-pages"></div></section>`;
}
/** The rows in the chosen order within each group (a pooled row and its interval stay at their group's foot), then only the groups asked. */
export function orderForest(rows, how = order, focus = []) {
  const keep = focus.length ? rows.filter(r => focus.includes(r.group)) : rows;
  if (how === 'trial') return keep;
  const val = r => (how === 'ci' ? -(r.hi - r.lo) : r.value), dir = how === 'est-down' ? -1 : 1, out = [];
  for (let i = 0; i < keep.length;) {
    let j = i; while (j < keep.length && keep[j].group === keep[i].group) j++;
    const g = keep.slice(i, j), studies = g.filter(r => !r.pooled && !r.interval), tail = g.filter(r => r.pooled || r.interval);
    out.push(...studies.map((r, k) => ({ r, k })).sort((x, y) => compareValues(val(x.r), val(y.r), how === 'ci' ? 1 : dir) || x.k - y.k).map(x => x.r), ...tail);
    i = j;
  }
  return out;
}

/** Draws the forest into the section forestSection made, at the host's width; again on a page step. */
export function drawForest(root, rows, a, { only, without, plan, open = null, focus = [] }) {
  const host = root.querySelector('#syn-explore-forest'), pages = root.querySelector('#syn-explore-forest-pages');
  if (!host) return;
  const f0 = exploreForest(rows, a, { only, without, plan }), f = { ...f0, rows: orderForest(f0.rows, order, focus) };
  const sel = root.querySelector('#syn-explore-forest-order');
  if (sel) sel.onchange = () => { order = sel.value; page = 1; drawForest(root, rows, a, { only, without, plan, open, focus }); };
  // the house drawing on the Change page's axis (lib/change-tables.mjs sharedAxis): a CI over four medians wide ends in an arrow, so one
  // small trial does not squeeze every other row; one axis for every page. Responders are percent, from 0 to 100 at most.
  const style = figureTokens(null, { medium: 'screen', chart: 'forest' });
  const pts = [...f.rows, ...(f.foot ? [f.foot] : [])].map(r => ({ est: r.value, lo: r.lo, hi: r.hi }));
  const [lo, hi] = a.set === 'responders' ? [0, Math.min(100, Math.ceil(Math.max(...pts.map(p => p.hi).filter(Number.isFinite), 10) / 10) * 10)] : sharedAxis(pts);
  const limits = { lo, hi };
  const draw = () => {
    const units = f.rows.length, last = Math.max(1, Math.ceil(units / PAGE)); page = Math.min(Math.max(1, page), last);
    const width = Math.max(320, Math.round(host.getBoundingClientRect?.().width || 0) || 640);
    const shown = f.rows.map((r, i) => ({ ...r, row: i }));
    host.innerHTML = sanitizeSvg(forestSvg(shown, { style, width, xLabel: f.xLabel, limits, offset: (page - 1) * PAGE, page: PAGE, foot: f.foot, decimals: a.set === 'responders' ? 1 : 2,
      note: last > 1 ? `Rows ${(page - 1) * PAGE + 1}–${Math.min(units, page * PAGE)} of ${units}; the overall pool is on every page` : '' }));
    // a row's mark opens its study's data, as the Change page's forests do (views/syntheses-change.mjs)
    if (open) host.querySelectorAll('[data-row]').forEach(mk => { const id = f.rows[Number(mk.getAttribute('data-row'))]?.paperId; if (!id) return;
      mk.classList.add('syn-study-link'); mk.addEventListener('click', () => open(id)); });
    if (pages) { pages.innerHTML = pager({ id: 'syn-explore-forest-pager', page, pages: last, total: units, label: 'rows', size: PAGE }); wirePager(pages, 'syn-explore-forest-pager', p => { page = p; draw(); }); }
  };
  draw();
  // the forest follows its box's width (a window or pane resized), heard from the width engine (ui-actions watchWidth), as the app's
  // other figures do (lib/figure.mjs showChart)
  watches.get(host)?.();
  watches.set(host, watchWidth(host, () => { if (host.isConnected) draw(); }));
  return f;
}
