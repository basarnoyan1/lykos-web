// Our cases: the review's own patients (lib/own-cases.mjs), each on one page: where its row came from, its timeline from the typed
// intervals, the fields patients like it have and it lacks, the saved tables and the analysis it is in, and every stored value.
// Everything shown is typed data read from the project; nothing here writes. A field's name opens Patient data at that cell.
import { store$get as get } from "../boot.mjs";
import { lib_text$esc as esc, lib_text$shownLabel as shownLabel } from "../boot.mjs";
import { lib_html$emptyState as emptyState } from "../boot.mjs";
import { lib_ui_actions$uiBar as uiBar, lib_ui_actions$uiList as uiList, lib_ui_actions$uiRow as uiRow } from "../boot.mjs";
import { lib_ui_components$disclosure as disclosure, lib_ui_components$metadataLine as metadataLine } from "../boot.mjs";
import { lib_dates$num as num } from "../boot.mjs";
import { recordsById } from '../lib/record-index.mjs';
import { lib_cells$patientReports as patientReports, lib_cells$columnsOf as columnsOf, lib_cells$patientEvidence as patientEvidence, lib_cells$loadProofs as loadProofs } from "../boot.mjs";
import { ownCases, ownCaseFields, ownCaseTables, ownCaseAnalysis, sourceLine, isInterval, dateIntervals } from '../lib/own-cases.mjs';
import { lib_ipd$setValue as setValue } from "../boot.mjs";

const nameOf = (p, byId) => shownLabel(p.label || byId.get(p.study_id)?.label || p.study_id || p.id);
// the tables a case is in are found by running each saved table's query (about 130 ms for the glioma project's six): once a project
// version, filled in when they arrive, so the page draws at once
const tablesFor = new WeakMap();   // project state -> Map(row id -> [{ id, title }])

// a value's source: the first quote of its proof and where it is from (the manuscript, a hospital record), once the case's proofs are read
const quoteOf = (s, p, col) => { if (!quotesRead.has(s)) return []; const e = patientEvidence(s, p.id, col).find(x => x && String(x.quote ?? '').trim());
  return e ? [esc(`"${e.quote}"${e.source ? `, ${e.source}` : ''}`)] : []; };
const quotesRead = new WeakSet();   // project states whose own cases' proofs are loaded
const fieldRow = (p, f, cell, detail = []) => uiRow({ main: { detail, html: `<button type="button" class="tk-text oc-field" data-oc-open="${esc(p.id)}" data-oc-col="${esc(f.col.id)}" title="${esc(`${f.col.name}: open in Patient data`)}">${esc(f.col.name || f.col.id)}</button>`, wrap: true },
  cells: [{ col: 'value', kind: 'text', ch: 18, html: cell }] });

function caseHtml(s, p, k, all, byId) {
  const name = nameOf(p, byId), f = ownCaseFields(s, p, all), an = ownCaseAnalysis(s, p), tables = tablesFor.get(s)?.get(String(p.id));
  const head = uiBar({ kind: 'head', label: name, id: `oc-head-${k}`, lead: { title: name }, status: f.group ? { text: f.group.value, ch: 24 } : undefined,
    actions: [{ id: `oc-open-${k}`, label: 'Open in Patient data', icon: 'table', attrs: { 'data-oc-open': p.id } }] });
  const source = sourceLine(p);
  // the timeline: the interval columns in column order, an empty one that patients like it have among them, so the gap shows where it is
  const order = new Map(columnsOf(s, 'patients').map((c, i) => [c.id, i])), gaps = f.missing.filter(x => isInterval(x.col));
  const steps = [...f.intervals, ...gaps].sort((a, b) => order.get(a.col.id) - order.get(b.col.id));
  const timeline = uiList({ id: `oc-time-${k}`, label: `Timeline of ${name}`, cols: ['value'], head: '<h3>Timeline</h3>',
    rows: [...steps.map(x => fieldRow(p, x, x.value == null ? '<span class="oc-empty">Empty</span>' : esc(x.value), x.value == null ? [] : quoteOf(s, p, x.col.id))),
      // the months between the dates, computed on every draw and never stored, beside the typed intervals above
      ...dateIntervals(s, p).map(d => uiRow({ main: { html: esc(`${d.from.name} to ${d.to.name}`), wrap: true }, cells: [{ col: 'value', kind: 'text', ch: 18, html: esc(`${d.months} months`) }] }))],
    empty: '<p class="meta">No intervals recorded</p>' });
  // the dates from the hospital record, edited here: a date column of the patient table (hidden in Patient data when only own cases have it)
  const dateCols = columnsOf(s, 'patients').filter(c => c?.type === 'date');
  const dates = dateCols.length ? uiList({ id: `oc-dates-${k}`, label: `Dates of ${name}`, cols: ['value'], head: '<h3>Dates</h3>',
    rows: dateCols.map(c => uiRow({ main: { html: esc(c.name || c.id) }, cells: [{ col: 'value', kind: 'control', html: `<input type="date" class="oc-date" data-oc-date="${esc(p.id)}" data-oc-col="${esc(c.id)}" value="${esc(String(p[c.id] ?? ''))}" aria-label="${esc(`${c.name || c.id}, ${name}`)}">` }] })) }) : '';
  const rest = f.missing.filter(x => !isInterval(x.col));
  const missing = rest.length ? disclosure({ id: `oc-missing-${k}`, title: 'Empty, filled for others like it', count: num(rest.length),
    body: uiList({ id: `oc-miss-${k}`, label: `Empty fields of ${name}`, cols: ['value'], rows: rest.map(x => fieldRow(p, x, esc(`${num(x.filled)} of ${num(x.of)}`))) }) }) : '';
  const uses = [
    ...(an ? [uiRow({ main: { html: esc('Survival analysis'), detail: an.included ? [] : [esc(an.why)], wrap: true }, cells: [{ col: 'value', kind: 'text', ch: 18, html: esc(an.included ? 'Included' : 'Left out') }] })] : []),
    ...(tables || []).map(t => uiRow({ main: { html: `<button type="button" class="tk-text oc-field" data-oc-output="${esc(t.id)}" title="${esc(`${t.title}: open`)}">${esc(t.title)}</button>`, wrap: true },
      cells: [{ col: 'value', kind: 'text', ch: 18, html: '' }] }))];
  const used = uiList({ id: `oc-uses-${k}`, label: `Tables and analyses of ${name}`, cols: ['value'], head: '<h3>Tables and analyses</h3>', rows: uses,
    empty: `<p class="meta">${tables ? 'In no saved table' : 'Reading tables'}</p>` });
  const values = disclosure({ id: `oc-values-${k}`, title: 'Values', count: num(f.values.length), body: uiList({ id: `oc-vals-${k}`, label: `Values of ${name}`, cols: ['value'],
    rows: f.values.map(x => fieldRow(p, x, esc(x.value), quoteOf(s, p, x.col.id))) }) });
  return `<section class="oc-case" data-oc-case="${esc(p.id)}">${head}${source ? `<p class="oc-source">${metadataLine([`From ${source}`])}</p>` : ''}
    ${dates}${timeline}${used}${missing}${values}</section>`;
}

export function ownCasesHtml(s = get()) {
  const cases = ownCases(s), all = patientReports(s), byId = recordsById(s);
  // the page's name and its count are the title bar's (views/patients.mjs page())
  if (!cases.length) return `<div class="panel ipd-panel oc-page" id="ipd-body">${emptyState({ title: 'No own cases' })}</div>`;
  return `<div class="panel ipd-panel oc-page" id="ipd-body">${cases.map((p, k) => caseHtml(s, p, k, all, byId)).join('')}</div>`;
}

/** Draws and wires the page. `open(rowId, columnId)` shows the row (and cell) in Patient data. */
export function renderOwnCases(el, ctx, { open }) {
  const s = get();
  el.innerHTML = ownCasesHtml(s);
  el.querySelectorAll('[data-oc-open]').forEach(b => { b.onclick = () => open(b.dataset.ocOpen, b.dataset.ocCol || null); });
  // a saved table opens on Tables and figures (views/outputs.mjs, read when pressed)
  el.querySelectorAll('[data-oc-output]').forEach(b => { b.onclick = async () => { (await import('./outputs.mjs')).openOutput(b.dataset.ocOutput); ctx.go?.('outputs'); }; });
  // a date is saved when it is complete (the field's change); an emptied field clears it
  el.querySelectorAll('[data-oc-date]').forEach(i => { i.onchange = () => { if (i.value === '' || /^\d{4}-\d{2}-\d{2}$/.test(i.value)) { setValue(i.dataset.ocDate, i.dataset.ocCol, i.value); ctx.rerender(); } }; });
  if (tablesFor.has(s)) return;
  const found = new Map();
  tablesFor.set(s, found);
  (async () => {
    for (const p of ownCases(s)) { await loadProofs(s, p.study_id); found.set(String(p.id), await ownCaseTables(s, p)); }
    quotesRead.add(s);
    if (get() === s && el.isConnected && el.querySelector('.oc-page')) renderOwnCases(el, ctx, { open });
  })().catch(() => {});
}
