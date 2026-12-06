import { mountPowerChecks } from '../lib/analysis-power.mjs';
// Syntheses › Change: the change syntheses a project stores a plan for (s.synthesis.change; lib/change-synthesis.mjs, plan §4.15g), listed
// with their pooled numbers and drawn on a press: the forests with their pooled rows and prediction intervals, narrowed to one class or one
// subgroup, the sensitivity forest and the funnel (lib/change-list.mjs changeList, lib/change-records.mjs changeFigure). A study in a figure opens its data.
// The list and the figures' rows are made in a worker once per set of inputs (lib/change-run.mjs): the page draws a line saying so until
// the list arrives, and a figure waits for its rows, so the page's thread never fits a model. A press opens the figure in a row under its line.
import { store$get as get } from "../boot.mjs";
import { lib_html$esc as esc, lib_html$emptyState as emptyState } from "../boot.mjs";
import { lib_ui_actions$uiNotice as uiNotice } from "../boot.mjs";
import { lib_ui_components$tableRegion as tableRegion } from "../boot.mjs";
import { lib_save$saveFile as saveFile } from "../boot.mjs";
import { changeFigure } from '../lib/change-records.mjs';
import { changeListNow, changeReady } from '../lib/change-run.mjs';
import { changeInputsKnown } from '../lib/change-records.mjs';
import { unmatchedExclusions } from '../lib/change-rows.mjs';
import { figureTokens } from '../lib/figure-style.mjs';
import { changeListHtml, changeTable as tableOf, listState, wireChangeList } from '../lib/change-list-view.mjs';
export { axisStep } from '../lib/change-list-view.mjs';
export { axisRange } from '../lib/change-pool-plot.mjs';

// the list itself (its rows, the open figure, its group select) is lib/change-list-view.mjs, which the Summary page draws too
const st = listState();
/** The table of the groups' syntheses as this page shows it (its open figure). */
export const changeTable = groups => tableOf(groups, st);

/** While the syntheses are pooled (seconds on a large review, in a fresh window): the table as it will stand, with the plan's own syntheses
 *  by name and "Pooling" where each estimate will be, so the page is not a blank sheet under one line (ergonomics review, 28 Nov 2026). */
export function pendingHtml(s) {
  const titles = Object.values(s?.synthesis?.change?.titles || {}).filter(t => typeof t === 'string' && t.trim());
  if (!titles.length) return `<div class="syn-page syn-change" data-change-pending role="status">${emptyState({ icon: 'clock', title: 'Pooling the change syntheses' })}</div>`;
  const rows = titles.map(t => `<tr><th scope="row" class="syn-res-title">${esc(t)}</th><td class="syn-res-plot"></td><td class="syn-res-num"><span class="meta">Pooling</span></td><td class="syn-res-n"></td></tr>`).join('');
  return `<div class="syn-page syn-change" data-change-pending role="status" aria-label="Pooling the change syntheses"><section class="syn-sec">${tableRegion({ label: 'Change syntheses', html:
    `<table class="cl syn-results syn-change-table"><thead><tr><th scope="col" class="syn-c-title">Synthesis</th><th scope="col" class="syn-c-plot"></th><th scope="col">Estimate (95% CI)</th>
      <th scope="col" class="syn-c-n">Data</th></tr></thead><tbody>${rows}</tbody></table>` })}</section></div>`;
}
/** The page: the syntheses in their three groups, each line a press that opens its figure. */
export function changeHtml(s = get()) {
  let groups;
  try { groups = changeListNow(s); }
  catch (err) { return emptyState({ icon: 'warn', title: 'The change syntheses could not be run', detail: String(err?.message || err).slice(0, 200) }); }
  if (!groups) return pendingHtml(s);
  return changeListHtml(groups, st, { notice: unmatchedNotice(s) });
}
/** The plan's outcome and arm exclusions that name no measured arm (an edit of the extraction left them behind): they exclude nothing, and the
 *  Methods leave them out. Read from the inputs the list was made of, so nothing is read again. */
export function unmatchedNotice(s) {
  const none = unmatchedExclusions(s?.synthesis?.change?.rowExclusions, changeInputsKnown(s)?.rows?.arms);
  if (!none.length) return '';
  const which = none.map(r => [r.paperId, r.entryId, r.armId].join(' / ')).join('; ');
  return uiNotice({ id: 'syn-unmatched-exclusions', label: 'Exclusions that match nothing',
    text: `${none.length === 1 ? 'One outcome and arm exclusion matches' : `${none.length} outcome and arm exclusions match`} no measured arm and excludes nothing: ${which}` });
}
const slug = t => String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'figure';
async function download(kind, code, group) {
  await changeReady(get(), 'effects');
  const f = await changeFigure(get(), code, { group });
  if (f.error) return;
  const name = slug(f.title);
  if (kind === 'svg') return saveFile(f.svg, `${name}.svg`, 'image/svg+xml');
  if (kind === 'pdf') { const { svgToPdf } = await import('../lib/svg-pdf.mjs'); return saveFile(svgToPdf(f.svg, { title: f.title }), `${name}.pdf`, 'application/pdf'); }
  const { rasterSvg } = await import('../lib/figure-draw.mjs'), r = await rasterSvg(f.svg, { background: 'white', scale: 300 / 96 });
  if (r) await saveFile(new Blob([r.bytes], { type: 'image/png' }), `${name}.png`, 'image/png');
}

/** A figure drawn on the screen once the worker has made the rows it draws. */
async function figure(code, { group, width }) {
  await changeReady(get(), 'effects');
  return changeFigure(get(), code, { style: figureTokens(null, { medium: 'screen', chart: 'forest' }), group, width });
}
/** Draws the page into `el` and wires it; a press opens or closes a figure in place, the rows above it do not move. */
export function renderChange(el, ctx) {
  el.innerHTML = changeHtml();
  const openStudy = id => ctx.openStudyResults ? ctx.openStudyResults('extraction', id) : document.dispatchEvent(new CustomEvent('lykos:open-study', { detail: { id } }));
  wireChangeList(el, st, { html: () => changeHtml(), list: () => changeListNow(get()), figure, openStudy, download,
    after: (root, redraw) => {
      const power = root.querySelector('[data-analysis-power]');
      if (power) {
        const primary = changeListNow(get())?.flatMap(g => g.items).find(x => x.code === 'SMCR');
        if (primary?.powerDesigns) mountPowerChecks(power, primary.powerDesigns);
      }
      // the list is being made in the worker: drawn when it arrives, if the page still waits for it
      const pending = root.querySelector('[data-change-pending]');
      if (pending) changeReady(get(), 'list').then(() => { if (pending.isConnected) redraw(); });
    } });
}
/** For tests and the assistant: which figure is open. */
export const openChange = code => { st.open = code || null; };
