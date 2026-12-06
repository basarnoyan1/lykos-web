// The summary page's Make a figure (plan §4.15j, "Make a figure"): a sub-page of Tables and figures where a reader makes a review's figure
// or table from the page's own values: a source (Studies, Outcomes, Arms, Scales, one table or figure, or two joined), a kind (the GraphPad
// grid, a cross-table, a summary by group, estimates with intervals, box, strip, histogram, scatter, bubble, trend, bars), the fields that
// kind needs (./results-figure-kinds.mjs, which offers only those) and a filter. Drawn with the app's chartSvg and figure tokens, so it
// looks like the page's figures; every mark and table cell names and opens its studies; downloaded as they are (./results-downloads.mjs).
// Counts, sums, medians and ranges: nothing is pooled again.
import { lib_ui_actions$uiBar as uiBar, lib_ui_actions$uiNotice as uiNotice, lib_ui_actions$watchWidth as watchWidth } from "../boot.mjs";
import { lib_html$esc as esc, lib_html$sanitizeSvg as sanitizeSvg, lib_html$emptyState as emptyState } from "../boot.mjs";
import { lib_ui_components$tableRegion as tableRegion, lib_ui_components$cueRegions as cueRegions } from "../boot.mjs";
import { validAppearance, tableStyle } from '../lib/output-appearance.mjs';
import { printSettings, wirePrintSettings, journalStyleField, wireJournalStyle, appearanceForKind } from '../lib/print-settings.mjs';
import { chartSvg } from '../lib/output-render.mjs';
import { pagePreview, drawTablePage } from '../lib/journal-page-preview.mjs';
import { wireMarkCard, wireMarkPress } from '../lib/chart-card.mjs';
import { lib_menu$showMenu as showMenu } from "../boot.mjs";
import { watchNarrow, FIGURE_PANEL_ROOM } from '../lib/narrow.mjs';
import { FORMATS, FIGURE_DATA, fileOf, save } from './results-downloads.mjs';
import { chartSources, sourceTable, chartTokens, categories, codedTwin, CODED_MAX, usable, filtered } from './results-chart-data.mjs';
import { KINDS, kindOf, settle, drawFigureSelection, columnsFor, isChoice, choicesOf } from './results-figure-kinds.mjs';

// what the reader chose: the source (`src`, or an output `a` and the one joined to it, `join`), the kind, and each kind's fields by their
// columns' labels (`picks`, a kind's own, so going back to a kind finds its choices), held while the source has a column of that name;
// `panel` whether the settings stand beside the figure
const cfg = { src: 'studies', a: '', join: '', type: 'bar', q: '', where: '', is: '', picks: {}, panel: true, appearance: null, caption: '', printOpen: false, look: 'screen' };
const pickOf = () => (cfg.picks[cfg.type] ||= {});
const idOf = (t, label) => t.columns.find(c => c.label === label)?.id || '';
// a number a grid's cell may total: a count of people ("Randomized, count (n)"), never a year or a mean; its short name for the choice
const COUNTED = /count|\(n\)|^n$|patients|participants|sample|randomi[sz]ed|enrolled/i;
const shortOf = label => label.replace(/,?\s*(?:count\s*)?\(n\)$|,\s*count$/i, '');
// below this width of the title row the settings stand above the figure (lib/narrow.mjs data-narrow): the row, not the page, is
// measured, so the studies' pane opening beside the page never changes the figure's form
const PANEL_ROOM = FIGURE_PANEL_ROOM, COMPACT_ROOM = 860;
// the owner, 19 Nov 2026, with the inspector open: the settings pushed the figure out of view. Below COMPACT_ROOM the settings stay beside
// the figure in a narrower column, each label over its select (data-fit="compact"); below PANEL_ROOM they stand above it in as many
// columns as the row holds, a field at least FIELD_MIN wide, up to three (data-cols). The row is measured, as the narrow switch measures it
const FIELD_MIN = 220, FIELD_GAP = 24;
function fitColumns(head) {
  if (!head) return;
  const fit = () => {
    const fig = document.querySelector('.rv-fig'), w = fig?.clientWidth || 0;
    if (!fig) return;
    const narrow = head.hasAttribute('data-narrow'), cols = narrow && w ? Math.max(1, Math.min(3, Math.floor((w + FIELD_GAP) / (FIELD_MIN + FIELD_GAP)))) : 0;
    if (cols) fig.dataset.cols = String(cols); else delete fig.dataset.cols;
    if (!narrow && w && w < COMPACT_ROOM) fig.dataset.fit = 'compact'; else delete fig.dataset.fit;
  };
  fit();
  // The narrow and column watchers share a host. Both must run before paint when the settings and preview change columns.
  if (!head.dataset.colsWatched) { head.dataset.colsWatched = '1'; watchWidth(head, fit, { now: true }); }
}
/** Make a figure's settings column fitted to `el`, the row measured, for another page laid out as this one is (views/outputs.mjs, the output editor). */
export function fitFigurePanel(el) { watchNarrow(el, PANEL_ROOM); fitColumns(el); }

/**
 * A figure's settings as its address ("#outputs/figure/kind=grid&rows=…", a link a co-author sends): the data, the kind, the filters and
 * the kind's own choices. Study filter keys and selected levels travel with the figure. figureCode writes it, readFigureCode takes one back.
 */
export function figureCode(studySelection) {
  const p = new URLSearchParams({ kind: cfg.type });
  if (cfg.src !== 'studies') p.set('data', cfg.src === 'output' ? `out:${cfg.a}` : cfg.src);
  for (const [k, v] of [['join', cfg.join], ['where', cfg.where], ['is', cfg.is], ['q', cfg.q]]) if (v) p.set(k, v);
  for (const [k, v] of Object.entries(pickOf())) p.set(`f.${k}`, v ?? '');
  for (const [key, values] of Object.entries(studySelection?.sf || {})) for (const value of values) p.append(`sf.${key}`, value);
  if (cfg.appearance) p.set('print', JSON.stringify(cfg.appearance));
  if (cfg.caption) p.set('caption', cfg.caption);
  return p.toString();
}
export function readFigureCode(code, studySelection) {
  const KEYS = new Set(KINDS.flatMap(k => k.fields.map(f => f.key)));   // read now: the app adds kinds after this module loads
  let p; try { p = new URLSearchParams(String(code || '')); } catch { return; }
  const kind = p.get('kind'); if (!kind || !KINDS.some(k => k.id === kind)) return;
  if (studySelection) {
    const chosen = new Map();
    for (const [key, value] of p) if (key.startsWith('sf.') && key.length > 3 && value) {
      const facet = key.slice(3);
      if (!chosen.has(facet)) chosen.set(facet, new Set());
      chosen.get(facet).add(value);
    }
    studySelection.sf = Object.fromEntries([...chosen].map(([k, values]) => [k, [...values]]));
  }
  cfg.appearance = null;
  try { const a = JSON.parse(p.get('print')); if (validAppearance(a)) cfg.appearance = a; } catch { /* Incomplete publication choices use house style. */ }
  cfg.caption = (p.get('caption') || '').slice(0, 160);
  const data = p.get('data') || 'studies';
  Object.assign(cfg, data.startsWith('out:') ? { src: 'output', a: data.slice(4) } : { src: data }, { type: kind, join: p.get('join') || '', where: p.get('where') || '', is: p.get('is') || '', q: p.get('q') || '' });
  cfg.picks[kind] = Object.fromEntries([...p].filter(([k]) => k.startsWith('f.') && KEYS.has(k.slice(2))).map(([k, v]) => [k.slice(2), v]));
}
let opened = null, selectionRead = null;   // the address the page was opened at, read once

function tableNow(snap) {
  const outs = snap.outputs.filter(usable);
  if (!(['studies', 'outcomes', 'arms', 'scales', 'output'].includes(cfg.src) || cfg.src.startsWith('dataset:')) || !chartSources(snap).some(s => s.id === cfg.src)) cfg.src = 'studies';
  if (!outs.some(o => o.id === cfg.a)) cfg.a = outs[0]?.id || '';
  if (cfg.src === 'output' && !cfg.a) cfg.src = 'studies';
  if (!outs.some(o => o.id === cfg.join) || cfg.join === cfg.a) cfg.join = '';
  const src = cfg.src === 'output' && cfg.join ? 'joined' : cfg.src;
  const t = sourceTable(snap, src, { a: cfg.a, b: cfg.join });
  if (!t.columns.length) return t;
  const current = kindOf(cfg.type);
  cfg.type = current.available && !current.available(t) ? 'bar' : current.id;
  if (!t.columns.some(c => c.label === cfg.where)) { cfg.where = ''; cfg.is = ''; }
  // a choice (Compare groups' Test) is kept where the rows the figure takes allow it, as chartPage's select offers it from them
  const kept = cfg.q || cfg.where ? { ...t, rows: filtered(t, { q: cfg.q, where: cfg.where ? { col: idOf(t, cfg.where), value: cfg.is } : null }) } : t;
  cfg.picks[cfg.type] = settle(t, cfg.type, pickOf(), kept);
  // the grid's Cell shows offers a total only of a count and a median of any number: a pair it does not offer goes back to the count
  const p = pickOf(), v = t.columns.find(c => c.label === p.value && c.type === 'number');
  if (cfg.type === 'grid' && p.cell !== 'count' && !(v && (p.cell === 'median' || COUNTED.test(v.label)))) p.cell = 'count';
  return t;
}

/** A select's options: [value, label] pairs, and { group, options } for an optgroup. */
const optionsOf = (list, value) => list.map(o => (o.group
  ? `<optgroup label="${esc(o.group)}">${optionsOf(o.options, value)}</optgroup>`
  : `<option value="${esc(o[0])}"${o[0] === value ? ' selected' : ''}>${esc(o[1])}</option>`)).join('');
/** A row of the settings: the label in its column, the 34 px select beside it (the app's label.field). */
const field = (id, label, options, value, { disabled = false } = {}) => `<label class="field"><span>${esc(label)}</span><select id="${id}"${disabled ? ' disabled' : ''}>${optionsOf(options, value)}</select></label>`;
/** The caption row: the same label.field as the selects, its text input in the select's place. */
const captionField = value => `<label class="field"><span>Caption</span><input id="rv-chart-caption" maxlength="160" value="${esc(value)}" placeholder="Automatic"></label>`;

/**
 * A field's select: its columns, its empty choice where it may be left empty, or "Choose" until one is chosen. A text column says how many
 * values it has; the coded ones (2 to 30) come first, a free-text one of more (Procedure, 125) last, as a grid of it is wide.
 */
function fieldSelect(t, f, counts, kept = t) {
  const value = pickOf()[f.key] ?? '';
  // a choice read from the data (Compare groups' Test) reads the rows the figure takes: Only where, Is and Filter rows applied, as the figure
  // applies them (the owner, 19 Nov 2026: the select said One-way ANOVA over every arm while the figure ran Kruskal–Wallis on the sham arms)
  if (isChoice(f)) return field(`rv-chart-${f.key}`, f.head, choicesOf(f, kept, pickOf()), value);
  const list = columnsFor(t, f), n = c => (c.type === 'text' ? counts(c) : 0), late = c => n(c) > CODED_MAX || n(c) === 1;
  const opts = [...list.filter(c => !late(c)), ...list.filter(late)].map(c => [c.label, c.type === 'text' ? `${c.label}, ${n(c)} ${n(c) === 1 ? 'value' : 'values'}` : c.label]);
  const none = f.none !== undefined ? [['', f.none === 'Count' ? `Number of ${units(t)}` : f.none]] : !value ? [['', 'Choose']] : [];
  return field(`rv-chart-${f.key}`, f.head, [...none, ...opts].length ? [...none, ...opts] : [['', 'No column']], value);
}
const units = t => (t.unit === 'study' ? 'studies' : `${t.unit}s`);

/** The grid's Cell shows: what a cell counts and of which number, one field (cell and value stay two picks). */
function cellSelect(t) {
  const p = pickOf(), nums = t.columns.filter(c => c.type === 'number'), counted = nums.filter(c => COUNTED.test(c.label)), k = units(t);
  // a count's short name ("Randomized") where no other count shares it, else its whole label
  const name = c => (counted.filter(o => shortOf(o.label) === shortOf(c.label)).length > 1 ? c.label : shortOf(c.label));
  const options = [['count', `Number of ${k}`],
    ...(counted.length ? [{ group: 'Total', options: counted.flatMap(c => [[`sum|${c.label}`, name(c)], [`both|${c.label}`, `${name(c)} / ${k} (n / k)`]]) }] : []),
    ...(nums.length ? [{ group: 'Median', options: nums.map(c => [`median|${c.label}`, c.label]) }] : [])];
  return field('rv-chart-cell', 'Cell shows', options, p.cell === 'count' ? 'count' : `${p.cell}|${p.value}`);
}

/** A field's new column; one another field of the kind holds trades places with it (Rows for Columns: the grid turned). */
function pickField(kind, f, v) {
  const p = pickOf(), was = p[f.key] ?? '';
  if (!isChoice(f) && v) for (const g of kind.fields) if (g !== f && !isChoice(g) && p[g.key] === v) p[g.key] = was;
  p[f.key] = v;
}

/**
 * The figure as the choices stand, without the page: the source's table `all`, the rows the study filters keep `t`, the kind, the drawn
 * result `r` and the filter `sf`. The app's title bar asks for it before the page is drawn (views/make-figure.mjs), so its Download knows
 * whether there is a figure.
 */
export function figureNow(ctx) {
  if (ctx.fig && (ctx.fig !== opened || ctx.studySelection !== selectionRead)) {
    opened = ctx.fig; readFigureCode(ctx.fig, ctx.studySelection);
  }
  selectionRead = ctx.studySelection;
  const { snap } = ctx, all = tableNow(snap), kind = kindOf(cfg.type);
  // the page's study filters (shared with Studies): while one is on, a row stays when its study passes; a row of no one study goes
  const sf = ctx.rowStudyFilter(all.rows.map(r => (r.study ? [r.study] : [])));
  const drawn = drawFigureSelection(all, kind, pickOf(), sf, cfg);
  if (drawn.r.m && cfg.caption) drawn.r.m.spec.title = cfg.caption;   // the reader's caption stands for the automatic title
  // the rows the figure draws: `t` after the page's own search and Keep only (a statistical analysis of the figure reads these)
  const wc = cfg.where && drawn.t.columns.find(c => c.label === cfg.where), q = cfg.q || '', is = cfg.is;   // read now: cfg is the page's, shared
  drawn.drawnRows = () => (q || wc ? filtered(drawn.t, { q, where: wc ? { col: wc.id, value: is } : null }) : drawn.t.rows);
  return drawn;
}

/** The title bar's acts: Download, always there (disabled while nothing is drawn, so nothing moves when a choice changes), and the settings' toggle. */
export function figureActs(r, ctx) {
  return [{ id: 'rv-chart-download', label: 'Download', icon: 'download', role: 'secondary', disabled: !r.m, run: b => r.m && download(b, r, ctx) },
    { id: 'rv-chart-panel', label: 'Figure settings', icon: 'settings', role: 'quiet', plain: true, presence: 'reserve', keep: true, trail: true, pressed: cfg.panel,
      run: () => { cfg.panel = !cfg.panel; ctx.draw(); } }];
}

/**
 * The page: its title bar (Back, Download, the settings' toggle), the settings beside the figure, the filters over it. `now` is a
 * figureNow the caller has already made for the same state.
 */
export function chartPage(page, ctx, now = figureNow(ctx)) {
  const { snap } = ctx, outs = snap.outputs.filter(usable), { all, t, kind, r, sf } = now;
  ctx.titleBar({ title: 'Make a figure', back: { label: 'Tables and figures', run: () => ctx.go('outputs') }, acts: figureActs(r, ctx) });
  const outOpts = outs.map(o => [o.id, o.place?.label ? `${o.place.label}. ${o.title}` : o.title]);
  const texts = t.columns.filter(c => c.type === 'text'), whereVals = cfg.where ? categories(t, idOf(t, cfg.where)) : [];
  // the rows the figure takes keep the first four rows whatever the source (Joined with is there, disabled, until an output is the data;
  // Is until a column is chosen), so a kind's fields always start in the same place; a grid's Value is part of its Cell shows
  // the Data list under its headings: the project's tables, the analysis results (the newest run first), other tables, then the outputs
  const groups = new Map();
  for (const s of chartSources(snap).filter(x => !['output', 'joined'].includes(x.id))) { if (!groups.has(s.group)) groups.set(s.group, []); groups.get(s.group).push([s.id, s.label]); }
  const allOutputs = new Map(outs.map(o => [o.id, o]));
  for (const [id, title] of outOpts) {
    const group = allOutputs.get(id).analysisGroup || 'Tables and figures';
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push([`out:${id}`, title]);
  }
  // archived datasets end the list, after the outputs (lib/dataset-caption.mjs datasetGroup); a figure that reads one still finds it
  const archived = chartSources(snap).find(x => x.archived)?.group;
  if (archived && groups.has(archived)) { const items = groups.get(archived); groups.delete(archived); groups.set(archived, items); }
  const data = [...groups].map(([group, options]) => ({ group, options }));
  const counted = new Map(), counts = c => (counted.has(c.id) ? counted.get(c.id) : counted.set(c.id, categories(t, c.id).length).get(c.id));
  const kept = { ...t, rows: filtered(t, { q: cfg.q, where: cfg.where ? { col: idOf(t, cfg.where), value: cfg.is } : null }) };
  const fields = kind.fields.filter(f => !(cfg.type === 'grid' && f.key === 'value')).map(f => (cfg.type === 'grid' && f.key === 'cell' ? cellSelect(t) : fieldSelect(t, f, counts, kept)));
  // a field of more than 30 values (a free-text Procedure) says so in the summary line, and offers the coded field its values decide; the
  // line is always a notice of two lines' height (results-viewer.css .rv-fig-sum), so the figure under it never moves when one appears
  const wide = kind.fields.filter(f => ['rows', 'cols', 'x'].includes(f.key) && f.type !== 'number').map(f => t.columns.find(c => c.label === pickOf()[f.key] && c.type === 'text')).find(c => c && counts(c) > CODED_MAX);
  const twin = wide ? t.columns.find(c => c.id === codedTwin(t, wide.id)) : null, shownOf = pickOf().show;
  const many = wide ? ` ${wide.label} has ${counts(wide)} values${/^\d+$/.test(shownOf || '') && kind.fields.some(f => f.key === 'show') ? `: the ${shownOf} most held are drawn, the rest as one` : ''}.${twin ? ` ${twin.label} codes them in ${counts(twin)}.` : ''}` : '';
  const summary = r.m ? `<div class="rv-summary rv-fig-sum" role="status">${uiNotice({ id: 'rv-chart-sum', label: 'Figure summary', text: `${r.summary}${many}`,
    actions: twin ? [{ id: 'rv-chart-twin', label: `Use ${twin.label}` }] : [] })}</div>` : '';
  const panel = `<section class="rv-fig-panel" aria-label="Figure settings"><div class="rv-fig-data">${field('rv-chart-src', 'Data', data, cfg.src === 'output' ? `out:${cfg.a}` : cfg.src)}${field('rv-chart-join', 'Joined with', [['', 'Nothing'], ...outOpts.filter(([id]) => id !== cfg.a)], cfg.join, { disabled: cfg.src !== 'output' })}`
    + `${field('rv-chart-where', 'Only where', [['', 'All rows'], ...texts.map(c => [c.label, c.label])], cfg.where)}${field('rv-chart-is', 'Is', [['', 'Any value'], ...whereVals.map(v => [v, v])], cfg.is, { disabled: !cfg.where })}</div>`
    + `<div class="rv-fig-kind">${field('rv-chart-type', 'Kind', KINDS.filter(k => (!ctx.figuresOnly || k.file !== 'table') && (!k.available || k.available(all))).map(k => [k.id, k.label]), cfg.type)}${fields.join('')}${captionField(cfg.caption)}</div>`
    + printSettings(cfg.appearance || {}, ctx.printStyles, kind.file === 'table' ? 'table' : 'chart', cfg.printOpen, true, true) + '</section>';
  // a figure or table is shown on the screen or on the page it prints on: the journal style's page, or a manuscript page (lib/journal-page-preview.mjs)
  const look = cfg.look;
  const lookBar = r.m ? uiBar({ kind: 'tools', id: 'rv-fig-look', label: 'Drawing', view: { id: 'rv-fig-look-v', label: 'Show', attr: 'data-rv-look', value: look,
    items: [['screen', 'Screen'], ['page', 'On the page']] } }) : '';
  const sheet = `<figure class="rv-page-preview" data-rv-page${look === 'screen' ? ' hidden' : ''}></figure>`;
  const figure = r.m ? `<div class="rv-doc"><p class="rv-study-title">${esc(r.m.spec.title)}</p>${journalStyleField(cfg.appearance)}${lookBar}${summary}${r.html
    ? look === 'page' ? sheet : `<div data-rv-figure-table${tableStyle(cfg.appearance)}>${tableRegion({ label: r.m.spec.title, sticky: true, html: r.html })}</div>`
    : `<figure class="chart-fig out-chart" data-rv-screen${look === 'page' ? ' hidden' : ''}><div class="chart-svg" data-rv-chart${cfg.appearance ? ` data-print-figure style="--out-print-font:${esc(cfg.appearance.font || 'Helvetica, Arial, sans-serif')}"` : ''}></div></figure>${sheet}`}${r.m.notes.map(n => `<p class="meta">${esc(n)}</p>`).join('')}</div>`
    : emptyState({ icon: 'outputs', title: r.error, detail: t.note || '' });
  page.innerHTML = `<div class="rv-fig" data-panel="${cfg.panel ? 'on' : 'off'}">${panel}<div class="rv-fig-main">`
    + uiBar({ kind: 'tools', label: 'Rows of the figure', filters: [
      { type: 'search', id: 'rv-chart-q', label: 'Filter rows', placeholder: 'Filter rows', value: cfg.q }], actions: sf.acts })
    + `${figure}</div></div>`;
  // the row measured: the page's title row; the app's own page (views/make-figure.mjs) names its element
  watchNarrow(ctx.narrowEl || document.getElementById('rv-head'), PANEL_ROOM);
  fitColumns(ctx.narrowEl || document.getElementById('rv-head'));
  // the settings in the page's address, so the link opens this figure (results-viewer.mjs keeps the address)
  ctx.address?.(opened = figureCode(ctx.studySelection));
  const set = (id, apply) => { const el = page.querySelector(`#${id}`); if (el) el.onchange = () => { apply(el.value); ctx.draw(); }; };
  set('rv-chart-caption', v => { cfg.caption = v.trim().slice(0, 160); });
  set('rv-chart-src', v => { if (v.startsWith('out:')) { cfg.src = 'output'; cfg.a = v.slice(4); } else { cfg.src = v; cfg.join = ''; } });
  set('rv-chart-join', v => { cfg.join = v; }); set('rv-chart-type', v => {
    const next = KINDS.find(k => k.id === v);
    cfg.appearance = appearanceForKind(cfg.appearance, ctx.printStyles, kind.file === 'table' ? 'table' : 'chart', next?.file === 'table' ? 'table' : 'chart');
    cfg.type = v;
  });
  for (const f of kind.fields) if (f.key !== 'cell' || cfg.type !== 'grid') set(`rv-chart-${f.key}`, v => pickField(kind, f, v));
  const details = page.querySelector('#output-print-settings');
  if (details) details.ontoggle = () => { if (details.isConnected) cfg.printOpen = details.open; };
  wireJournalStyle(page, cfg.appearance, ctx.loadPrintStyles || ctx.printStyles, kind.file === 'table' ? 'table' : 'chart', a => { cfg.appearance = a; ctx.draw(); });
  wirePrintSettings(page, cfg.appearance, ctx.printStyles, kind.file === 'table' ? 'table' : 'chart', a => { cfg.printOpen = true; cfg.appearance = a; ctx.draw(); });
  const use = page.querySelector('#rv-chart-twin');
  if (use && wide && twin) use.onclick = () => { const f = kind.fields.find(x => pickOf()[x.key] === wide.label && !x.choices); if (f) pickField(kind, f, twin.label); ctx.draw(); };
  if (cfg.type === 'grid') set('rv-chart-cell', v => { const [cell, value] = v.split('|'); pickOf().cell = cell; if (value) pickOf().value = value; });
  set('rv-chart-where', v => { cfg.where = v; cfg.is = ''; }); set('rv-chart-is', v => { cfg.is = v; });
  ctx.wireSearch(page, 'rv-chart-q', v => { cfg.q = v; });
  sf.wire(page);
  if (!r.m) return;
  const labelOf = id => ctx.studyOf(id)?.label || id;
  if (!r.html) {
    wirePreview(page, ctx, r, look, labelOf);
    return;
  }
  page.querySelectorAll('[data-rv-look]').forEach(b => b.onclick = () => {
    cfg.look = b.dataset.rvLook;
    ctx.draw();
    focusPreviewControl(page, cfg.look);
  });
  const tablePage = page.querySelector('[data-rv-page]');
  if (tablePage) {
    const styles = Array.isArray(ctx.printStyles) ? ctx.printStyles : [];
    const style = styles.find(s => s.label === cfg.appearance?.preset) || null;
    try { drawTablePage(tablePage, { html: r.html, title: r.m.spec.title, appearance: cfg.appearance, style }); }
    catch (err) { tablePage.textContent = `The page could not be drawn: ${err.message}`; }
    return;
  }
  // A table's count and value cells name their rows so a press can open the relevant studies.
  const host = page.querySelector('[data-rv-figure-table]');
  wireMarkCard(host, r.press, { labelOf });
  wireMarkPress(host, r.press, x => ctx.openMarked(x)).focusable();
  cueRegions(page);
}

function focusPreviewControl(page, look) {
  const root = page.isConnected ? page : document;
  const chosen = root.querySelector(`[data-rv-look="${look}"]`);
  const control = chosen?.getClientRects().length ? chosen : root.querySelector('#rv-fig-look-v-pick');
  control?.focus({ preventScroll: true });
}

function wirePreview(page, ctx, r, look, labelOf) {
  const sheet = page.querySelector('[data-rv-page]'), screen = page.querySelector('[data-rv-screen]');
  const switches = [...page.querySelectorAll('[data-rv-look]')], appearance = cfg.appearance;
  const notes = [...screen.parentElement.querySelectorAll(':scope > p.meta')];
  let caption = '', sheetReady = false, sheetFrame = 0;
  const showNotes = () => {
    for (const note of notes) note.classList.toggle('visually-hidden', !screen.hidden && caption.includes(note.textContent));
  };
  const paintSheet = () => {
    sheetFrame = 0;
    if (!sheet.isConnected || sheet.hidden || sheetReady) return;
    sheetReady = true;
    // The print drawing uses the same model as the screen, with the selected journal's page geometry.
    const styles = Array.isArray(ctx.printStyles) ? ctx.printStyles : [];
    const style = styles.find(s => s.label === appearance?.preset) || null;
    try {
      const p = pagePreview(chartSvg(r.m, { style: chartTokens(r.cat, 'export') }), style, { label: `${r.m.spec.title}, on the printed page` });
      sheet.innerHTML = p ? `${sanitizeSvg(p.svg)}<figcaption class="meta">${esc(p.facts)}</figcaption>` : '<p class="meta">The figure has no printed size</p>';
    } catch (err) { sheet.textContent = `The page could not be drawn: ${err.message}`; }
  };
  const host = page.querySelector('[data-rv-chart]'), style = chartTokens(r.cat, 'screen');
  const press = wireMarkPress(host, r.press, x => ctx.openMarked(x));
  const paint = () => {
    const w = Math.round(host.clientWidth); if (!w || w === host._w) return; host._w = w;
    try {
      host.innerHTML = sanitizeSvg(chartSvg(r.m, { width: w, style })); host.querySelectorAll('[data-row] title, [data-rows] title').forEach(x => x.remove());
      // The screen drawing can carry these notes in the chart itself.
      if (appearance) caption = [...host.querySelectorAll('[data-caption] text')].map(x => x.textContent).join(' ');
      showNotes();
      // risk-of-bias parts keep their conventional colours: the screen's sheet greys a part by its class (research-views.css .c-cat0 …)
      if (r.cat) host.querySelectorAll('[class*="c-cat"]').forEach(el => el.classList.remove(...[...el.classList].filter(c => /^c-cat\d+$/.test(c))));
      press.focusable();
    }
    catch (err) { host.textContent = `The figure could not be drawn: ${err.message}`; }
  };
  wireMarkCard(host, r.press, { labelOf });
  // a new width (the studies' pane opening beside the page) is drawn in the next frame, not inside the observer's callback, whose redraw
  // would change the width it is reporting (WebKit: "ResizeObserver loop completed with undelivered notifications")
  const later = () => { cancelAnimationFrame(host._raf); host._raf = requestAnimationFrame(paint); };
  // a grid is drawn at its cells' size whatever the column's width: drawn once, its width not watched
  if (!r.m.chart?.grid) watchWidth(host, later, { now: true });

  function show(next) {
    const onPage = next === 'page';
    sheet.hidden = !onPage;
    screen.hidden = onPage;
    for (const button of switches) {
      const selected = button.dataset.rvLook === next;
      button.classList.toggle('on', selected);
      button.setAttribute('aria-pressed', String(selected));
    }
    if (onPage) {
      if (!sheetReady && !sheetFrame) {
        sheet.innerHTML = '<p class="meta" role="status">Drawing page preview…</p>';
        // Let the selected control and its feedback paint before rendering the page for the first time.
        sheetFrame = requestAnimationFrame(() => { sheetFrame = requestAnimationFrame(paintSheet); });
      }
    } else {
      cancelAnimationFrame(sheetFrame);
      sheetFrame = 0;
      if (!host._w) paint();
    }
    showNotes();
  }
  for (const button of switches) button.onclick = () => {
    cfg.look = button.dataset.rvLook;
    show(cfg.look);
    focusPreviewControl(page, cfg.look);
  };
  show(look);
}

/** Download: a figure as PDF, PNG or SVG with its numbers as CSV or Excel; a table as Excel, Word or CSV. */
function download(b, r, ctx) {
  const o = { id: 'figure', title: r.m.spec.title, kind: r.file }, tokens = chartTokens(r.cat, 'export');
  // a figure's numbers as CSV and Excel, as the app's Download of a saved figure (Excel was a grid's only until 30 Nov 2026)
  const formats = r.file === 'table' ? FORMATS.table : [...FORMATS.figure, ...FIGURE_DATA];
  showMenu(b, formats.map(([ext, label]) => ({ label, run: async () => {
    // the app saves through its own dialog (lib/save.mjs saveFile, null when cancelled); the page hands the file to the browser
    try { const done = await (ctx.save || save)(await fileOf(o, r.m, ext, { tokens })); if (done !== null) ctx.say(`Saved as ${label}`); } catch (err) { ctx.say(`Not saved: ${err.message}`); }
  } })), { align: 'end' });
}
