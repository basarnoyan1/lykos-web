// The change syntheses' list (Syntheses › Change, plan §4.15g) as a view that holds no project: the app's page (views/syntheses-change.mjs)
// and the Summary page (viewer/results-viewer.mjs, plan §4.15j "Syntheses") draw it from the same code. The list's groups, each figure and
// each download come from the caller, so this module reads no store and runs no model: the app hands it the worker's list and draws a
// figure on a press; the page hands it the list and the figures the export made.
import { lib_text$esc as esc } from "../boot.mjs";
import { lib_html$emptyState as emptyState, lib_html$sanitizeSvg as sanitizeSvg } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar, lib_ui_actions$watchWidth as watchWidth } from "../boot.mjs";
import { lib_ui_components$tableRegion as tableRegion } from "../boot.mjs";
import { fitSplit } from './split-fit.mjs';
import { lib_menu$showMenu as showMenu } from "../boot.mjs";
import { PLOT_W, plotX as X, axisRange, poolPlot } from './change-pool-plot.mjs';
import { methodText, methodTitle } from './method-words.mjs';

/** The label step for an axis of this span: the least of 0.5, 1, 2, 5, 10 … that leaves every label (7 px a character, 10 px between) its own room, 0 among them. */
export function axisStep([lo, hi], w = PLOT_W) {
  const px = v => (w - 4) * v / (hi - lo), width = step => {
    let n = 0; for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) n = Math.max(n, fmt(Math.round(v * 10) / 10).length);
    return n * 7 + 10; };
  return [0.5, 1, 2, 5, 10, 20, 50, 100].find(d => px(d) >= width(d)) ?? 100;
}
const fmt = v => (v === 0 ? '0' : v.toFixed(Number.isInteger(v) ? 0 : 1).replace('-', '−'));
function axisHead(range, w = PLOT_W) {
  const [lo, hi] = range, step = axisStep(range, w), shown = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) shown.push(Math.round(v * 10) / 10);
  return `<svg class="syn-mini syn-axis" width="${w}" height="16" viewBox="0 0 ${w} 16" role="img" aria-label="SMCR, ${lo} to ${hi}">${shown.map(v =>
    `<text x="${X(range, v, w)}" y="12" text-anchor="${v === lo ? 'start' : v === hi ? 'end' : 'middle'}">${fmt(v)}</text>`).join('')}</svg>`;
}

/** What the list shows of itself: the figure open (`open`, a code) and the group each figure is narrowed to (`groupOf`). One per page. */
export const listState = () => ({ open: null, groupOf: {} });

function rowHtml(x, range, st) {
  // a pool without a figure of its own (an outcome scale's) is a line of numbers, not a press
  const title = x.figure === false ? `<span class="syn-res-text">${esc(x.title)}</span>`
    : `<button type="button" class="syn-res-pick" data-change-pick="${esc(x.code)}" aria-expanded="${st.open === x.code}"${x.method?.line ? ` title="${esc(methodText(x.method))}"` : ''}><span>${esc(x.title)}</span></button>`;
  return `<tr data-change="${esc(x.code)}"><td class="syn-res-title">${title}</td>
    <td class="syn-res-plot">${x.scale === 'smcr' ? poolPlot(x.plot, range) : ''}</td>
    <td class="syn-res-num"><div>${x.estimate ? `<strong>${esc(x.estimate)}</strong>` : ''}</div>${x.pi ? `<div class="meta">PI ${esc(x.pi)}</div>` : ''}</td>
    <td class="syn-res-k">${String(x.counts).split(', ').map((c, i, all) => `<span>${esc(c)}${i < all.length - 1 ? ',' : ''}</span>`).join(' ')}</td></tr>`;
}

/** The open figure: its bar (the group it is narrowed to, download where the caller can save, close), the figure, and beside it the numbers behind the line. */
function openHtml(x, st, { download = true, groups = true } = {}) {
  const narrow = groups && x.groups?.length;
  const filters = narrow ? [{ type: 'select', id: 'syn-change-group', label: x.groupLabel || 'Group', options: [['', x.code === 'SUBGROUPS' ? 'Every subgroup' : 'Every group'], ...x.groups.map(g => [g, g])], value: st.groupOf[x.code] || '' }] : [];
  const details = `<div data-change-side>${sideHtml(x, st)}</div>`;
  return `<tr class="syn-open"><td colspan="4"><div class="syn-open-in">
    ${uiBar({ kind: 'head', label: x.title, id: 'syn-change-head', lead: { title: x.title, level: 'h3', id: 'syn-change-title' }, filters,
      actions: [...(download ? [{ id: 'syn-change-download', label: 'Download', icon: 'download', menu: true }] : []), { id: 'syn-change-close', label: 'Close', icon: 'close' }] })}
    <div class="syn-open-grid"><div class="syn-open-main"><div class="syn-figure"><div class="chart-svg" data-change-chart><p class="meta">Drawing ${esc(x.title.toLowerCase())}</p></div></div></div>
      <div class="syn-open-side">${details}<h4 class="syn-side-h">Legend</h4><p class="syn-legend">${esc(LEGEND[x.kind === 'funnel' ? 'funnel' : x.code] || LEGEND.forest)}</p>${methodSide(x)}</div></div></div></td></tr>`;
}
/** The numbers beside the figure: the group's own pool when the forest is narrowed to one, else the whole synthesis's. */
export function sideHtml(x, st) {
  const g = st.groupOf[x.code] || '', rows = g && x.levels?.[g] ? x.levels[g] : x.details;
  if (!rows?.length) return '';
  return `<h4 class="syn-side-h">${esc(g && x.levels?.[g] ? g : 'Numbers')}</h4><dl class="syn-change-props">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
}
/** The synthesis's method beside its figure (lib/method-words.mjs): the line, its detail and references on hover. */
const methodSide = x => (x.method?.line ? `<h4 class="syn-side-h">Method</h4><p class="syn-legend" data-method title="${esc(methodTitle(x.method))}">${esc(methodText(x.method).replace(/^Method: /, ''))}</p>` : '');
const LEGEND = {
  forest: 'Squares are each outcome’s estimate with its 95% CI, sized by weight; diamonds are pooled estimates; plain lines are prediction intervals.',
  RESP: 'Each sham arm’s responders with the exact 95% CI; diamonds are GLMM pooled proportions; plain lines are prediction intervals.',
  SENS: 'Each analysis’s pooled sham SMCR (outcomes in trials, CR2 95% CI); the primary analysis is the diamond.',
  SUBGROUPS: 'Each level pooled separately (outcomes in trials, CR2 95% CI), with its trials and outcomes; levels with fewer than three trials are left out.',
  funnel: 'Each outcome’s sham SMCR against its standard error; the line is the pooled estimate with its pseudo 95% limits.',
};

/** The table of the groups' syntheses, its forest column on one axis shared by every SMCR pool (axisRange). `st` is the list's state. */
export function changeTable(groups, st = listState(), opts = {}) {
  const all = groups.flatMap(g => g.items), range = axisRange(all.filter(x => x.scale === 'smcr'));
  const body = groups.map(g => `<tr class="syn-res-group"><th colspan="4" scope="colgroup">${esc(g.group)}</th></tr>${g.items.map(x => rowHtml(x, range, st) + (st.open === x.code ? openHtml(x, st, opts) : '')).join('')}`).join('');
  return `${tableRegion({ label: 'Change syntheses', html: `<table class="cl syn-results syn-change-table"><thead><tr><th scope="col" class="syn-c-title">Synthesis</th>
    <th scope="col" class="syn-c-plot">${axisHead(range)}</th><th scope="col">Estimate (95% CI)</th><th scope="col" class="syn-c-n">Data</th></tr></thead><tbody>${body}</tbody></table>` })}`;
}
/** The page's whole list: a notice above it (HTML, or ''), the table, and the slot for the design power under it. */
export function changeListHtml(groups, st, { notice = '', ...opts } = {}) {
  if (!groups.length) return emptyState({ icon: 'matrix', title: 'No change synthesis has rows to pool', detail: 'No study in the plan’s table has both a sham and an active arm with a counted outcome.' });
  return `<div class="syn-page syn-change">${notice}<section class="syn-sec">${changeTable(groups, st, opts)}</section><div data-analysis-power></div></div>`;
}

/** Draws the open figure into its box at the width the box has (`figure(code, { group, width })` answers { svg, rows } or { error }), and makes each study in it open that study (`openStudy(paperId)`). */
async function drawOpen(el, st, { figure, openStudy }) {
  const box = el.querySelector('[data-change-chart]'); if (!box || !st.open) return;
  const code = st.open, group = st.groupOf[code] || '', w = Math.max(360, Math.round(box.clientWidth || 640));
  const f = await figure(code, { group, width: w });
  if (st.open !== code || (st.groupOf[code] || '') !== group || !box.isConnected) return;
  if (!f || f.error) { box.innerHTML = `<p class="meta">${esc(f?.error || 'This figure is not in this copy')}</p>`; return; }
  box.innerHTML = sanitizeSvg(f.svg); box.dataset.w = String(w);
  const ids = new Map((f.rows || []).filter(r => r.paperId).map(r => [r.label, r.paperId]));
  box.querySelectorAll('[data-row]').forEach(mk => { const r = f.rows?.[Number(mk.getAttribute('data-row'))]; if (!r?.paperId) return;
    mk.classList.add('syn-study-link'); mk.addEventListener('click', () => openStudy(r.paperId)); });
  box.querySelectorAll('svg text').forEach(tx => { const name = String(tx.childNodes?.[0]?.nodeValue ?? tx.textContent).trim(), id = ids.get(name); if (!id) return;
    tx.classList.add('syn-study-link'); tx.setAttribute('role', 'link'); tx.setAttribute('tabindex', '0'); tx.setAttribute('aria-label', `${name}: open its data`);
    tx.addEventListener('click', () => openStudy(id)); tx.addEventListener('keydown', e => { if (e.key === 'Enter') openStudy(id); }); });
}

/**
 * Wires a drawn list in `el`: a press opens or closes a figure in place (the rows above it do not move), the group select narrows it.
 * `html()` draws the list again from the caller's state; `list()` answers the groups as they stand; `figure` and `openStudy` as drawOpen;
 * `download(kind, code, group)` saves a figure (absent: no Download); `fixedWidth` draws each figure once, at the width the caller made it;
 * `after(el)` runs after each draw (the caller's own slots: the design power, a pending list).
 */
export function wireChangeList(el, st, { html, list, figure, openStudy, download = null, fixedWidth = false, after = null }) {
  const wire = () => {
    el.querySelectorAll('[data-change-pick]').forEach(b => b.onclick = () => { st.open = st.open === b.dataset.changePick ? null : b.dataset.changePick; redraw(); });
    el.querySelectorAll('tr[data-change]').forEach(tr => tr.addEventListener('click', e => { if (!e.target.closest('button, a, input, select')) tr.querySelector('[data-change-pick]')?.click(); }));
    el.querySelector('#syn-change-close')?.addEventListener('click', () => { st.open = null; redraw(); });
    el.querySelector('#syn-change-group')?.addEventListener('change', e => {
      st.groupOf[st.open] = e.target.value; drawOpen(el, st, { figure, openStudy });
      const side = el.querySelector('[data-change-side]'), x = (list() || []).flatMap(g => g.items).find(i => i.code === st.open);
      if (side && x) side.innerHTML = sideHtml(x, st);
    });
    const dl = el.querySelector('#syn-change-download');
    if (dl && download) dl.onclick = () => showMenu(dl, [{ label: 'SVG', icon: 'download', run: () => download('svg', st.open, st.groupOf[st.open] || '') },
      { label: 'PDF', icon: 'download', run: () => download('pdf', st.open, st.groupOf[st.open] || '') }, { label: 'PNG, 300 dpi', icon: 'image', run: () => download('png', st.open, st.groupOf[st.open] || '') }], { align: 'end', minWidth: 160 });
    el.querySelectorAll('.syn-open-grid').forEach(g => fitSplit(g, 760));
    const box = el.querySelector('[data-change-chart]');
    if (box) { drawOpen(el, st, { figure, openStudy }); if (!fixedWidth) watchWidth(box, () => { const w = Math.round(box.clientWidth); if (w && box.dataset.w && Math.abs(Number(box.dataset.w) - w) > 24) drawOpen(el, st, { figure, openStudy }); }); }
    after?.(el, redraw);
  };
  // only the table is drawn again: the page keeps its scroll
  const redraw = () => { const y = el.scrollTop; el.innerHTML = html(); el.scrollTop = y; wire(); };
  wire();
  return redraw;
}
