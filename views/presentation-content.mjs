// Source interactions live inside their presentation block, including the contributing rows of a chart mark.
import { lib_ui_actions$uiBar as uiBar, lib_ui_actions$watchWidth as watchWidth } from "../boot.mjs";
import { lib_ui_components$cueRegions as cueRegions, lib_ui_components$disclosure as disclosure, lib_ui_components$uiLink as uiLink } from "../boot.mjs";
import { lib_paging$PAGE_SIZE as PAGE_SIZE, lib_paging$pager as pager, lib_paging$wirePager as wirePager } from "../boot.mjs";
import { lib_text$esc as esc } from "../boot.mjs";
import { slideExcess, fitSlidePages, watchSlideHeight, slideDrawn } from '../lib/slide-fit.mjs';
export { slideExcess, fitSlidePages, watchSlideHeight, slideDrawn };
import { shortFormOf } from '../lib/abbreviation.mjs';
import { lib_html$sanitizeSvg as sanitizeSvg } from "../boot.mjs";
import { chartSvg } from '../lib/output-render.mjs';
import { figureTokens } from '../lib/figure-style.mjs';
import { floatingCard, rowsOfMark, wireMarkCard } from '../lib/chart-card.mjs';
import { slideInspector } from './presentation-inspector.mjs';
import { slideChart, SLIDE_CHART_WIDTH, SLIDE_CHART_ROW } from '../lib/slide-charts.mjs';
import { dataTable, wireDataTable, sigOf, sigLegend, figureOf, tableId } from '../lib/data-table.mjs';

let sequence = 0;
const nextId = () => 'presentation-source-' + (++sequence);
const cell = value => Array.isArray(value) ? value.join(', ') : String(value ?? '');

function rowFields(columns, values) {
  const fields = document.createElement('dl');
  fields.className = 'presentation-fields';
  fields.innerHTML = columns.map((name, i) => '<div><dt>' + esc(name) + '</dt><dd>' + esc(cell(values[i]) || '—') + '</dd></div>').join('');
  return fields;
}

/**
 * The table a slide shows. A table of a few rows and many fields (a test of subgroup differences: one row, eight fields) is turned on its
 * side, its fields down the slide and its rows across, so every statistic is in view instead of behind a page of fields.
 */
export function slideTableShape(columns = [], rows = []) {
  if (columns.length <= 5 || !rows.length || rows.length > 3) return { columns, rows };
  return { columns: [columns[0], ...rows.map(row => cell(row[0]))], rows: columns.slice(1).map((name, i) => [name, ...rows.map(row => row[i + 1])]) };
}

// The p columns of a slide's table and how each is marked (lib/data-table.mjs sigOf): an adjusted p (Holm, adjusted) by itself, an unadjusted
// one against the row's adjusted p when the table has one, so ** is p < 0.05 after the adjustment and * before it only
const P_COLUMN = /(^|[\s(])p($|[\s,)])|^p\b/i, ADJUSTED = /holm|adjusted|bonferroni|fdr/i;
const pValueOf = (text, label) => (/,\s*p\s*$/i.test(label) ? figureOf(/([<>≤≥]?\s*[-\u2212]?\d*\.?\d+(?:e[-+]?\d+)?)\s*\)?\s*$/i.exec(text)?.[1] ?? '') : figureOf(text));
function significance(columns) {
  const p = columns.map((c, i) => [String(c ?? ''), i]).filter(([c]) => P_COLUMN.test(c));
  const adjusted = p.find(([c]) => ADJUSTED.test(c))?.[1];
  // a column headed "…(df), p" prints its statistic first and the p last ("7.20 (2), 0.027"): its p is the cell's last number
  const pOf = pValueOf;
  const adjustedLabel = adjusted == null ? '' : p.find(([, i]) => i === adjusted)[0];
  return new Map(p.map(([c, i]) => [i, ADJUSTED.test(c) || adjusted == null ? cells => sigOf(pOf(cell(cells[i]), c))
    : cells => sigOf(pOf(cell(cells[i]), c), pOf(cell(cells[adjusted]), adjustedLabel))]));
}
// a long cell (a method, a reason) wraps at a reading width, so a column of prose does not take the slide's width from the columns of numbers
const PROSE = 60;
const cellHtml = text => (text.length > PROSE ? `<span class="presentation-prose">${esc(text)}</span>` : esc(text));
// On a slide a row is one or two lines (the owner, 30 Nov 2026: a table of 21 scales drawn one row a page, each scale's name nine lines tall):
// a cell named by its abbreviation ("UPDRS-III: Unified Parkinson's …") shows the abbreviation, a longer cell two lines, the whole on hover;
// a short cell (a number with its range) never breaks. Sorting, filtering, Copy and the row's details keep the whole text.
const SLIDE_LINE = 28;
export function slideCellHtml(text) {
  const short = shortFormOf(text);
  if (short) return `<span class="presentation-short" title="${esc(text)}">${esc(short)}</span>`;
  return text.length > SLIDE_LINE ? `<span class="presentation-clip" title="${esc(text)}">${esc(text)}</span>` : `<span class="presentation-line">${esc(text)}</span>`;
}
// a long header loses its trailing note in brackets on a slide ("Scale (range; direction; rater)" → "Scale"), the whole on hover
export function slideHeader(label) {
  const short = label.length > 22 ? label.replace(/\s*\([^()]*\)\s*$/, '').trim() : label;
  return short && short !== label ? { label: short, title: label, full: label } : { label };
}

/**
 * A slide's table on the app's one results table (lib/data-table.mjs, as Explore and the Analysis page draw theirs): a header sorts, a filter
 * past eight rows, Columns, Copy and Download, the p values marked, `pageSize` rows a page. In the document view a wide table's row name opens
 * the row's fields beside the slide. `cellsOf(row)` reads a row's cells (a dataset row reads only the page it draws). `sources` ({ refs, node })
 * makes a row built from the articles (refs[n], the studies of row n) open its studies, the values used and their proofs in Details.
 */
/** A row's cells by study (`keys` from the query, lib/project-query.mjs), as lib/row-sources.mjs takes them; nothing when the row names none. */
const cellsBy = (ids, cells) => (cells ? { keys: new Map(ids.map(id => [id, new Set(cells.filter(k => k.startsWith(`${id}:`)))])) } : {});
export function rowSourcesEvent(detail) { document.dispatchEvent(new CustomEvent('lykos:row-sources', { detail })); }
export function mountRows(host, title, columns, rows, cellsOf = row => row, pageSize = PAGE_SIZE, sources = null) {
  // on a slide, a test of a few rows across many fields is turned on its side (slideTableShape), so no field is clipped at the slide's edge
  let turned = false;
  if (host.closest('.presentation-document') && !host.closest('.presentation-inspector, .presentation-linked') && rows.length <= 3 && columns.length > 5) {
    ({ columns, rows } = slideTableShape(columns, rows.map(cellsOf))); cellsOf = row => row; turned = true;
  }
  // a table on its side has fields for rows: its rows are no longer the articles' rows
  // presenting (the talk view) a press does not open a pane beside the slide
  const refsOf = n => (!turned && !host.closest('[data-view="talk"]') && sources?.refs?.[n]?.length ? sources.refs[n] : null);
  // the same table on the same slide keeps its order, filter and page across a redraw: its id is made of what it shows
  const id = tableId('slide', title, columns.join(' '));
  const inspectRow = columns.length > 4 && host.closest('.presentation-document');
  // a table on its side has its p values in rows: a row headed with a p marks its cells
  const sig = turned ? new Map(columns.slice(1).map((_, k) => [k + 1, cells => (P_COLUMN.test(cell(cells[0])) ? sigOf(pValueOf(cell(cells[k + 1]), cell(cells[0]))) : null)]))
    : significance(columns), value = (d, i) => cell(cellsOf(d.row)[i]);
  // a slide shown alone draws its rows compact (slideCellHtml, slideHeader); the inspector and a source opened beside it draw them whole
  const onSlide = !!host.closest('.presentation-document') && !host.closest('.presentation-inspector, .presentation-linked');
  const spec = {
    id, label: title || 'Table', file: title, cls: `ep-table presentation-data-table${onSlide ? ' presentation-compact' : ''}`, pageSize, noun: 'rows', search: true, searchLabel: 'Filter rows',
    columns: columns.map((label, i) => ({ key: `c${i}`, ...(onSlide ? slideHeader(String(label ?? '')) : { label: String(label ?? '') }), ...(i ? {} : { hideable: false }),
      // a wide row's name opens its fields beside the slide, unless the row opens its studies (the whole row is then its press)
      cell: d => (i === 0 && inspectRow && !refsOf(d.n) ? uiLink({ label: value(d, 0) || 'Row details', attrs: { 'data-slide-record': d.n, 'aria-controls': 'slide-details' } }) : (onSlide ? slideCellHtml : cellHtml)(value(d, i))),
      text: d => value(d, i),
      sort: d => { const t = value(d, i), v = figureOf(t); return v ?? (/^\s*(?:[\u2014\u2013-]|NA|n\/a)?\s*$/i.test(t) ? null : t); },
      ...(sig.has(i) ? { sig: d => sig.get(i)(cellsOf(d.row)) } : {}) })),
    rows: rows.map((row, n) => ({ data: { row, n }, ...(refsOf(n) ? { open: n, title: 'Show its studies and the values used' } : {}) })),
    ...(rows.some((_, n) => refsOf(n)) ? { onRow: key => rowSourcesEvent({ label: value({ row: rows[Number(key)] }, 0) || title || 'Row', ids: refsOf(Number(key)), ...cellsBy(refsOf(Number(key)), sources.keys?.[Number(key)]), node: sources.node, from: sources.from, alive: () => host.isConnected }) } : {}),
  };
  const legend = sig.size && rows.some(row => [...sig.values()].some(f => f(cellsOf(row)))) ? sigLegend({ adjust: (turned ? rows.map(r => r[0]) : columns).some(c => ADJUSTED.test(String(c))) ? "Holm's adjustment" : '' }) : '';
  const mount = () => { host.innerHTML = dataTable(spec) + legend; wireDataTable(host, id); cueRegions(host); };
  mount();
  fitSlidePages(host, { id, spec, mount, pageSize });
  host.onclick = e => {
    const record = e.target.closest('[data-slide-record]');
    if (!record) return;
    const row = rows[Number(record.dataset.slideRecord)];
    slideInspector(host).open(host, rowFields(columns, cellsOf(row)), () => host.querySelector(`[data-slide-record="${record.dataset.slideRecord}"]`)?.focus({ preventScroll: true }));
  };
}


const markSelector = '[data-row],[data-rows],[data-study],[data-studies],[data-idt-study]';
const markOf = (element, selector) => element.closest?.(selector) || element.closest?.('[data-readout]');
function markedRows(mark, sourceData) {
  if (!sourceData) return [];
  if (mark.hasAttribute('data-row') || mark.hasAttribute('data-rows')) {
    return rowsOfMark(mark).map(n => sourceData.rows[n]).filter(Boolean);
  }
  return [];
}

/** Zoom and point inspection are scoped to this block. Selected values open in the reader’s Details pane. */
function mountVisual(host, title, state, media, { model = null, pages = 1, size = 0, total = 0, print = null, inspectBox = null, drawTable = null, sourceData = model?.result } = {}) {
  const id = nextId(), zoom = id + '-zoom';
  const marks = inspectBox ? markSelector + ',[data-box]' : markSelector;
  host.innerHTML = uiBar({ id: id + '-tools', kind: 'tools', label: title + ' controls', attrs: { 'data-presentation-tools': '' },
    filters: [{ type: 'select', id: zoom, label: 'Figure zoom', value: 'fit',
      options: [['fit', 'Fit'], ['1', 'Actual size'], ['1.5', '150%'], ['2', '200%']] },
      ...(print ? [{ type: 'select', id: id + '-view', label: 'Figure view', value: 'interactive',
        options: [['interactive', 'Interactive'], ['print', 'Print preview']] }] : [])],
    actions: drawTable ? [{ id: id + '-toggle-table', label: 'Show data table', labels: ['Show data table', 'Hide data table'], icon: 'table', keep: true,
      attrs: { 'aria-controls': 'slide-details', 'aria-expanded': 'false', 'data-slide-table-toggle': true } }] : [] })
    + '<div class="presentation-picture" tabindex="0" role="region" aria-label="' + esc(title) + '"><div data-presentation-media></div></div>'
    + '<div data-presentation-pages></div>';
  const box = host.querySelector('.presentation-picture'), stage = host.querySelector('[data-presentation-media]');
  const select = host.querySelector('select'), step = host.querySelector('[data-presentation-pages]');
  const view = host.querySelector('#' + id + '-view');
  const inspector = slideInspector(host);
  if (drawTable) {
    const toggle = host.querySelector('#' + id + '-toggle-table');
    const table = document.createElement('div');
    table.className = 'presentation-table-rows';
    const expanded = open => {
      const text = open ? 'Hide data table' : 'Show data table';
      const label = toggle.querySelector('.ui-act-label');
      label.textContent = text;
      label.dataset.uiAlt = open ? 'Show data table' : 'Hide data table';
      toggle.title = text;
      toggle.setAttribute('aria-label', text);
      toggle.setAttribute('aria-expanded', String(open));
    };
    toggle.onclick = () => {
      if (toggle.getAttribute('aria-expanded') === 'true') { inspector.close(); return; }
      if (!table.childElementCount) drawTable(table);
      inspector.open(host, table, () => toggle.focus({ preventScroll: true }), () => expanded(false));
      expanded(true);
    };
  }
  const printing = () => view?.value === 'print';
  let page = 1, drawnPage = 0, drawnWidth = 0, natural = 640, printed;
  function scale() {
    const fit = select.value === 'fit';
    box.toggleAttribute('data-fit', fit);
    if (!fit) stage.style.setProperty('--presentation-media-width', Math.round(natural * Number(select.value)) + 'px');
  }
  function dimensions(width, height) {
    if (!width || !height) return;
    natural = width;
    stage.style.setProperty('--presentation-aspect', width / height);
    // Fit stops at the size the figure was drawn for (presentation.css), so its type is not blown up on a wide slide
    stage.style.setProperty('--presentation-natural-width', width + 'px');
    scale();
  }
  function draw() {
    if (!host.isConnected) return;
    const width = Math.round(box.clientWidth);
    if (!width && model && !printing()) return;
    const isPrint = printing();
    const targetPage = isPrint ? 0 : page;
    if (drawnPage === targetPage && (isPrint || drawnWidth === width)) return;
    drawnWidth = width; drawnPage = targetPage;
    box.classList.toggle('chart-svg', !!(model || inspectBox) && !isPrint);
    stage.toggleAttribute('data-presentation-print', isPrint);
    const focusedLabel = stage.contains(document.activeElement) && document.activeElement.getAttribute('aria-label');
    stage.replaceChildren();
    stage.style.removeProperty('--presentation-aspect');
    let image;
    try { image = isPrint ? (printed ??= print()) : media(width, (page - 1) * size); }
    catch (error) {
      step.replaceChildren();
      stage.textContent = 'Could not draw the figure. ' + error.message;
      return;
    }
    if (image?.nodeType) {
      stage.append(image);
      if (image.complete) dimensions(image.naturalWidth, image.naturalHeight);
      else image.addEventListener('load', () => {
        if (image.parentElement === stage) dimensions(image.naturalWidth, image.naturalHeight);
      }, { once: true });
    }
    else {
      stage.innerHTML = sanitizeSvg(image);
      const svg = stage.querySelector('svg');
      if (!svg) { stage.textContent = 'The drawing is unavailable.'; return; }
      const { width: vw, height: vh } = svg.viewBox.baseVal;
      const w = vw || svg.width.baseVal.value, h = vh || svg.height.baseVal.value;
      if (!vw && w && h) svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      dimensions(w, h);
      svg.setAttribute('aria-label', title);
      for (const tip of isPrint ? [] : svg.querySelectorAll('title')) {
        if (tip.parentElement !== svg && tip.textContent.trim()) tip.parentElement.setAttribute('data-readout', tip.textContent.trim());
        if (model) tip.remove();
      }
      for (const mark of isPrint ? [] : svg.querySelectorAll(marks + ',[data-readout]')) {
        if (markOf(mark, marks) !== mark) continue;
        // A keyboard user can select the same point as someone clicking a bar, cell or study.
        mark.setAttribute('tabindex', '0'); mark.setAttribute('role', 'button');
        if (!mark.hasAttribute('aria-label')) mark.setAttribute('aria-label', mark.dataset.chartMark || mark.dataset.drillLabel
          || mark.querySelector('title')?.textContent || mark.dataset.readout || 'Inspect figure mark');
        const label = mark.getAttribute('aria-label');
        if (selectedLabel && label === selectedLabel) mark.setAttribute('data-presentation-selected', '');
        if (focusedLabel && label === focusedLabel) mark.focus({ preventScroll: true });
      }
    }
    scale();
    // the page drawn, for what is placed over it (a slide's pins)
    stage.dataset.page = String(isPrint ? 0 : page);
    step.innerHTML = isPrint ? '' : pager({ id: id + '-pages', page, pages, total, size, label: 'rows' });
    wirePager(step, id + '-pages', next => { inspector.close(false, host); page = next; draw(); });
  }
  // Several marks can refer to the same studies. Build their lookup on the first drill-down.
  let papersByKey, selectedLabel;
  function inspect(e) {
    if (printing()) return;
    const mark = markOf(e.target, marks);
    if (!mark || !stage.contains(mark)) return;
    e.preventDefault(); e.stopPropagation();
    const detail = document.createElement('div');
    detail.dataset.presentationDetail = '';
    const label = mark.getAttribute('aria-label');
    const currentMark = () => [...stage.querySelectorAll('[role="button"]')].find(el => el.getAttribute('aria-label') === label);
    inspector.open(host, detail, () => (currentMark() || box).focus({ preventScroll: true }), () => {
      selectedLabel = null;
      stage.querySelector('[data-presentation-selected]')?.removeAttribute('data-presentation-selected');
    });
    selectedLabel = label;
    mark.setAttribute('data-presentation-selected', '');
    floatingCard().hidden = true;
    if (inspectBox && mark.hasAttribute('data-box')) inspectBox(detail, mark.dataset.box);
    else inspectMark(mark, detail);
  }
  function inspectMark(mark, detail) {
    const label = mark.dataset.chartMark || mark.dataset.drillLabel || mark.getAttribute('aria-label') || 'Figure mark';
    const rowMark = mark.closest('[data-row],[data-rows]'), rows = markedRows(rowMark || mark, sourceData);
    const ids = [];
    if (!rows.length || !mark.hasAttribute('data-rob-level')) {
      ids.push(...[mark.dataset.idtStudy, mark.dataset.study, ...(mark.dataset.studies || '').split(/\s+/)].filter(Boolean));
      if (model && rowMark) for (const n of rowsOfMark(rowMark)) ids.push(...(model.result.refs?.[n] || []));
    }
    if (ids.length && !papersByKey) {
      papersByKey = new Map();
      for (const paper of state.papers || []) {
        papersByKey.set(paper.id, paper);
        if (paper.key) papersByKey.set(paper.key, paper);
      }
    }
    const studies = [...new Set(ids)].map(id => {
      const p = papersByKey.get(id);
      return p ? [p.label, p.title, p.year].filter(Boolean).join(', ') : id;
    });
    const readout = mark.getAttribute('data-chart-value') || mark.getAttribute('data-readout') || mark.querySelector('title')?.textContent || '';
    detail.innerHTML = disclosure({ id: id + '-selection', title: label, open: true,
      body: (readout && readout !== label ? '<p>' + esc(readout) + '</p>' : '') + (rows.length ? '<div data-mark-rows></div>' : '')
        + (studies.length ? '<ul>' + studies.map(study => '<li>' + esc(study) + '</li>').join('') + '</ul>' : '') });
    if (rows.length) {
      const target = detail.querySelector('[data-mark-rows]'), columns = sourceData.columns.map(c => c.label);
      if (rows.length === 1) target.append(rowFields(columns, rows[0]));
      else mountRows(target, label, columns, rows);
    }
  }
  stage.addEventListener('click', inspect);
  stage.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') inspect(e); });
  select.onchange = scale;
  if (view) view.onchange = () => {
    floatingCard().hidden = true;
    inspector.close(false, host);
    draw();
  };
  if (model) wireMarkCard(stage, model, { labelOf: id => state.papers?.find(paper => paper.id === id)?.label || id });
  if (model) watchWidth(box, draw);
  draw();
}

export function mountOutputChart(host, model, state, { original = null } = {}) {
  if (!model.result.rows.length) { host.innerHTML = '<p class="meta">No matching rows</p>'; return; }
  // Keep study labels readable at Fit. The row pager retains every study in order.
  const talk = host.closest('.presentation-focus')?.dataset.view === 'talk';
  const size = Math.min(model.spec.chart.page || 10, 10), total = model.chart.units || 0;
  const pages = ['bar', 'dot', 'forest', 'stacked'].includes(model.chart.type) ? Math.max(1, Math.ceil(total / size)) : 1;
  const style = figureTokens(null, { medium: 'screen' });
  const screen = { ...model, spec: { ...model.spec, appearance: null } };
  const print = () => (typeof original === 'function' ? original() : original)
    || chartSvg(model, { style: figureTokens(null, { medium: 'export' }) });
  mountVisual(host, model.spec.title, state, (width, offset) => chartSvg(screen, { width: talk ? Math.min(width, 840) : width, offset, page: size, style }),
    { model, pages, total, size, print, drawTable: table => mountRows(table, model.spec.title, model.result.columns.map(c => c.label), model.result.rows, undefined, undefined, { refs: model.result.refs, keys: model.result.keys || null, node: model.spec.id ? `output:${model.spec.id}` : '', from: model.spec.query?.from || '' }) });
}

export async function mountPicture(host, title, image, state, opts) {
  if (image?.nodeName === 'IMG') {
    try { await image.decode(); }
    catch { throw Error('The figure image could not be opened.'); }
    if (!host.isConnected) return;
  }
  if (image?.nodeType || image?.svg) return mountVisual(host, title, state, () => image.svg || image, opts);
  if (!image?.bytes) throw Error('The image file is unavailable.');
  const img = new Image(); img.alt = title;
  const url = URL.createObjectURL(new Blob([image.bytes], { type: image.mime }));
  try {
    img.src = url; await img.decode();
    if (host.isConnected) mountVisual(host, title, state, () => img, opts);
  } finally { URL.revokeObjectURL(url); }
}

/** A table drawn as its slide chart (lib/slide-charts.mjs), `perPage` rows to a page on one scale; false when it has none. */
// The rows of a chart that fit the slide's height at the size the chart is drawn ('talk' or 'meeting'), spread evenly over
// its pages, so a long table turns into pages of readable rows rather than one chart shrunk to fit.
export function fittedChartRows(total, view, height = window.innerHeight || 800, width = window.innerWidth || 1280) {
  const talk = view === 'talk';
  const fit = talk ? Math.max(192, height - 160) : Math.max(128, Math.min(0.65 * height, height - 208));
  const scale = Math.min(talk ? 1.3 : 1, (Math.min(width, talk ? 1120 : 1100) - 80) / SLIDE_CHART_WIDTH);
  const rows = Math.max(6, Math.floor((fit / scale - 70) / (SLIDE_CHART_ROW + 4)));
  return total > rows ? Math.ceil(total / Math.ceil(total / rows)) : Math.max(rows, total);
}

export function mountTableChart(host, title, columns, rows, state, { choice = '', perPage = 14, fit = '', showData = true } = {}) {
  if (fit) {
    const whole = slideChart(columns, rows, choice, { title });
    if (!whole) return false;
    perPage = fittedChartRows(whole.total, fit);
  }
  const first = slideChart(columns, rows, choice, { page: 1, perPage, title });
  if (!first) return false;
  const cache = new Map([[1, first.svg]]);
  const media = (_, offset) => {
    const page = Math.floor(offset / perPage) + 1;
    if (!cache.has(page)) cache.set(page, slideChart(columns, rows, choice, { page, perPage, title })?.svg || '');
    return cache.get(page);
  };
  host.classList.add('presentation-slide-chart');
  mountVisual(host, title, state, media, { pages: first.pages, size: perPage, total: first.total, sourceData: { columns: columns.map(label => ({ label })), rows },
    drawTable: showData ? table => mountRows(table, title, columns, rows, undefined, 12) : null });
  return true;
}
