// Tables and figures › Make a figure, in the app (plan §4.15j, "Make a figure"): the summary page's own page (viewer/results-chart-view.mjs,
// its kinds in viewer/results-figure-kinds.mjs), not a copy of it, drawn over the project's state (lib/figure-data.mjs figureData). The
// owner, 19 Nov 2026: the app should make tables and figures as well as the summary page does, if not better. What differs from the page is
// the context: the title bar is the app's (views/outputs.mjs asks figureTitle before the page draws), a file is saved through the app's own
// dialog, and a mark's studies open in the Library as the other figures' do. Make's Chart mode on the Data summary stays: it keeps a figure
// as a saved output with its query, which these figures, made from a table, cannot be yet.
import { addonJournalStyles, loadJournalStyles } from '../lib/addons.mjs';
import { store$get as get, store$getVersion as getVersion } from "../boot.mjs";
import { recipePlaces } from '../lib/output-record.mjs';
import { figureData } from '../lib/figure-data.mjs';
import { figureNow, figureActs, chartPage, figureCode } from '../viewer/results-chart-view.mjs';
import { chartSources, sourceTable, categories, usable, filtered } from '../viewer/results-chart-data.mjs';
import { researchKinds } from '../lib/research-figure-kinds.mjs';
import { addKind, KINDS, settle, savedFieldProblem, isChoice, choicesOf } from '../viewer/results-figure-kinds.mjs';
import { repairFigure } from './figure-repair.mjs';
import { panelTitle, panelEditor } from './figure-panels.mjs';
import { setFigureReader } from '../lib/snapshot-datasets.mjs';
import { lib_save$saveFile as saveFile } from "../boot.mjs";
import { studyFilterController } from '../viewer/results-study-filters.mjs';
import { showSubset } from './library.mjs';
import './figure-compare.mjs';   // Compare groups: the tests, which the app alone runs
import './figure-metareg.mjs';   // Meta-regression, which the app alone fits

for (const k of researchKinds) addKind(k, k.build);

// the data, made once for each project state: the store's version moves with every change, the state object may be the same one edited
// in place, so both are the key; its outputs draw when chosen
let memo = { s: null, v: -1, snap: null };
// a snapshot made for the automatic pass's reader (no page, so no printed places) is not the page's: the page makes its own
const quietPlace = () => '';
const snapOf = placeOf => { const s = get(), v = getVersion(); if (memo.s !== s || memo.v !== v || (memo.quiet && placeOf !== quietPlace)) memo = { s, v, quiet: placeOf === quietPlace, snap: figureData(s, { placeOf }) }; return memo.snap; };
let selection = { sf: {} }, filterSnapshot, controller, redrawFigure, checkedRecipe;
export const releaseFigure = () => {
  memo = { s: null, v: -1, snap: null };
  selection = { sf: {} }; filterSnapshot = controller = redrawFigure = checkedRecipe = null; panels = { snap: null, out: new Map() };
};

function filtersFor(snap) {
  if (snap !== filterSnapshot) {
    filterSnapshot = snap;
    controller = studyFilterController(snap, selection, {
      draw: () => redrawFigure?.(), pageEl: () => document.querySelector('[data-out-figure]'),
      placesFor: () => new Map(snap.outputs.map(o => [o.id, o.place?.label])),
      byPlace: (a, b) => a.place.label.localeCompare(b.place.label, undefined, { numeric: true }),
    });
  }
  return controller;
}

/**
 * The page's context, from views/outputs.mjs's `host`: { nav (its fig: the figure's code, figureCode, where it opens), rerender, ctx (the
 * view's context: say, go, openStudyResults), back(), placeOf(id) } and the element drawn into, `el`.
 */
function ctxOf(host, el = null) {
  const { nav, ctx: view } = host;
  const app = { fig: nav.fig, address: code => { nav.fig = code; }, placeOf: host.placeOf, back: host.back, rerender: host.rerender,
    say: m => view.say?.(m), openStudyResults: (...a) => view.openStudyResults?.(...a), go: v => view.go?.(v), el };
  const ctx = {
    get snap() { return snapOf(app.placeOf); },
    fig: app.fig || '',
    printStyles: addonJournalStyles(), loadPrintStyles: loadJournalStyles,
    // the shared page reads `fig` again whenever it differs from what it last wrote, so what it writes is kept where `fig` comes from
    address: code => app.address(code),
    studySelection: selection,
    rowStudyFilter: refs => filtersFor(ctx.snap).rowStudyFilter(refs),
    titleBar() {},   // the app's title bar is views/outputs.mjs's pageSpec, from figureTitle
    go: () => app.back(),
    draw: () => app.rerender(),
    say: text => app.say?.(text),
    save: ({ name, data }) => saveFile(data, name),
    studyOf: id => ctx.snap.studies.find(x => x.id === id) || (get().papers || []).find(p => p.id === id) || null,
    openMarked: ({ ids = [], rob, domain, label = '' }) => {
      if (!ids.length) return;
      if (rob) { app.openStudyResults?.('appraisal', ids[0], domain ? { domain } : undefined); return; }
      showSubset(ids, `${ids.length} ${ids.length === 1 ? 'study' : 'studies'}${label ? `, ${label}` : ''}`); app.go?.('library');
    },
    // a search field keeps its caret across the redraw its typing makes
    wireSearch(page, id, set) {
      const f = page.querySelector(`#${id}`); if (!f) return;
      f.oninput = () => { set(f.value); const at = f.selectionStart; app.rerender(); const g = document.getElementById(id); if (g) { g.focus({ preventScroll: true }); g.setSelectionRange(at, at); } };
    },
    narrowEl: app.el,
    figuresOnly: host.presentation,
  };
  return ctx;
}

/** The title bar's spec for views/outputs.mjs pageSpec: Back, Download (disabled while nothing is drawn) and the settings' toggle. */
export function figureTitle(host) {
  const back = { label: host.presentation ? 'Back to Presentation' : 'Back to Tables and figures', run: () => host.back() };
  if (host.nav.composition) return panelTitle(host, code => panelModel(host, code));
  if (savedRecipeProblem(host)) return { title: 'Saved figure', back, actions: [], overflow: [] };
  const ctx = ctxOf(host), { r, kind, t, drawnRows } = figureNow(ctx), code = figureCode(ctx.studySelection);
  const saved = host.nav.recipeId && get().figureRecipes?.some(recipe => recipe.id === host.nav.recipeId && recipe.code === code);
  const save = { id: 'out-save-recipe', label: saved ? 'Saved' : 'Save', icon: 'save', role: 'primary', disabled: !r.m || saved,
    run: () => {
      const places = { ...host.nav.places, ...recipePlaces(code, ctx.snap.outputs.map(o => [o.id, o.place?.label])) };
      host.saveRecipe({ code, title: r.m.spec.title, label: kind.label, file: kind.file, ...(Object.keys(places).length ? { places } : {}) });
    } };
  // the rows the figure takes now (its source, after the study filters) analysed as a table of their own: views/output-statistics.mjs
  const stats = host.statistics && t?.columns?.length && t.rows.length ? [{ id: 'out-all-statistics', label: 'Statistical analysis', run: () => host.statistics({ ...t, rows: drawnRows(),
    label: r.m?.spec.title || kind.label, unit: unitOf(drawnRows()), sourceRecipe: { code, title: r.m?.spec.title || kind.label }, appearance: r.m?.spec.appearance }) }] : [];
  return { title: host.presentation ? 'Edit figure' : 'Make a figure', back, actions: [save, ...figureActs(r, ctx)], overflow: host.presentation ? host.overflow || [] : [...stats, ...(host.overflow || [])] };
}

// A panel of a multi-panel figure (views/figure-panels.mjs) is a saved figure drawn by the same steps as Make a figure draws it when it is
// opened (figureNow over its code), with study filters of its own, so a panel and its figure opened alone are the same drawing.
let panels = { snap: null, out: new Map() };
function drawRecipe(host, code) {
  const snap = snapOf(host.placeOf), problem = checkRecipe(snap, code);
  if (problem) return { error: problem };
  const own = { sf: {} }, filters = studyFilterController(snap, own, { draw: () => {}, pageEl: () => null, placesFor: () => new Map(snap.outputs.map(o => [o.id, o.place?.label])),
    byPlace: (a, b) => a.place.label.localeCompare(b.place.label, undefined, { numeric: true }) });
  return figureNow({ ...ctxOf(host), fig: code, studySelection: own, rowStudyFilter: refs => filters.rowStudyFilter(refs) });
}
function panelModel(host, code) {
  const snap = snapOf(host.placeOf);
  if (panels.snap !== snap) panels = { snap, out: new Map() };
  if (!panels.out.has(code)) { const d = drawRecipe(host, code); panels.out.set(code, d.error ? { error: d.error } : d.r); }
  return panels.out.get(code);
}
// a kept analysis of a figure's rows follows them (lib/snapshot-datasets.mjs): the rows the saved figure draws now, by the same steps
const quietHost = { nav: {}, ctx: {}, back() {}, rerender() {}, placeOf: quietPlace };
setFigureReader((s, code) => {
  if (s !== get()) return { error: 'not the open project' };
  const d = drawRecipe(quietHost, code);
  if (d.error) return { error: d.error };
  const rows = d.drawnRows();
  return { ...d.t, rows, label: d.r.m?.spec.title || d.kind.label, unit: unitOf(rows) };
});

// a table of rows is one of studies when each row is a different study (an outcome table has several rows a study)
const unitOf = rows => (rows.every(x => x.study) && new Set(rows.map(x => x.study)).size === rows.length ? 'study' : 'row');

function savedRecipeProblem(host) {
  if (!host.nav.recipeId) return '';
  const snap = snapOf(host.placeOf), code = host.nav.fig;
  if (checkedRecipe?.snap !== snap || checkedRecipe.code !== code) checkedRecipe = { snap, code, problem: checkRecipe(snap, code) };
  return checkedRecipe.problem;
}
function checkRecipe(snap, code) {
  const p = new URLSearchParams(code), data = p.get('data') || 'studies';
  const ref = dataOf(snap, data, p.get('join') || '');
  if (ref.error || ref.id !== data || ref.join !== (p.get('join') || '')) return 'A data source used by the saved figure is unavailable.';
  const kind = KINDS.find(k => k.id === p.get('kind'));
  if (!kind) return 'The saved figure kind is unavailable.';
  return savedFieldProblem(kind, ref.table, p);
}

/** Draws the page into `el`. */
export function renderFigure(el, host) {
  if (host.nav.composition) return panelEditor(el, host, code => panelModel(host, code));
  redrawFigure = host.rerender;
  const problem = savedRecipeProblem(host);
  if (problem) {
    repairFigure(el, snapOf(host.placeOf), host.nav.fig, problem, code => {
      host.nav.fig = code; host.nav.recipeId = null; host.rerender();
    }, host.nav.recipeId);
    return;
  }
  chartPage(el, ctxOf(host, el));
}

// ---- the assistant's Make a figure (lib/chat-tools.mjs figure_options and arrange_page, through views/outputs.mjs assistArrange) ------
// It sets what the person would with the settings, by the same names: a source, a kind, each field's column (its label) or choice. A name
// it gets wrong is answered with the names there are, so it can try again; nothing in the project changes.
const SKIP = new Set(['output', 'joined']), low = v => String(v ?? '').trim().toLowerCase();
/** The data a name means: a source's id or label, a saved output's id, title or place, a dataset's id or name. { id, table } or { error }. */
function dataOf(snap, want = 'studies', join = '') {
  const srcs = chartSources(snap).filter(x => !SKIP.has(x.id)), outs = snap.outputs.filter(usable), w = low(want).replace(/^out:/, '');
  const src = srcs.find(x => low(x.id) === w || low(x.label) === w || low(x.id) === `dataset:${w}`);
  const outOf = v => outs.find(o => low(o.id) === low(v).replace(/^out:/, '') || low(o.title) === low(v) || low(o.place?.label) === low(v));
  const out = !src && outOf(want);
  if (!src && !out) return { error: `data is one of: ${[...srcs.map(x => x.id), ...outs.slice(0, 30).map(o => o.id)].join(', ')}` };
  const j = join ? outOf(join) : null;
  if (join && !j) return { error: `join names an output: ${outs.slice(0, 30).map(o => o.id).join(', ')}` };
  return { id: out ? `out:${out.id}` : src.id, join: j?.id || '', table: sourceTable(snap, out ? (j ? 'joined' : 'output') : src.id, { a: out?.id || '', b: j?.id || '' }) };
}
const kindNamed = v => KINDS.find(k => k.id === v || low(k.label) === low(v));
const fieldsOf = k => k.fields.map(f => ({ key: f.key, head: f.head, ...(isChoice(f) ? { choices: f.choices ? f.choices.map(c => c[0]) : 'the tests the columns allow' } : { column: f.type, ...(f.none !== undefined ? { optional: true } : {}) }) }));

/** What a figure can draw: the sources, the saved outputs, the kinds with their fields and, for `data`, that table's columns. */
export function figureOptions(host, a = {}) {
  const snap = snapOf(host.placeOf), kind = a.kind ? kindNamed(a.kind) : null;
  const out = { sources: chartSources(snap).filter(x => !SKIP.has(x.id)).map(x => ({ id: x.id, label: x.label })),
    outputs: snap.outputs.filter(usable).slice(0, 60).map(o => ({ id: o.id, title: o.title, ...(o.place?.label ? { place: o.place.label } : {}) })),
    kinds: (kind ? [kind] : KINDS).map(k => ({ id: k.id, label: k.label, ...(kind ? { fields: fieldsOf(k) } : {}) })) };
  if (!kind) out.note = 'Pass kind for its fields; pass data for its columns.';
  {
    const d = dataOf(snap, a.data || 'studies', a.join);
    if (d.error) return d;
    out.kinds = out.kinds.filter(k => { const found = kindNamed(k.id); return !found.available || found.available(d.table); });
    if (a.data) out.data = { id: d.id, rows: d.table.rows.length, unit: d.table.unit, columns: d.table.columns.slice(0, 80).map(c => ({ label: c.label, type: c.type, ...(c.type === 'text' ? { values: categories(d.table, c.id).length } : {}) })) };
  }
  return out;
}

/** The figure's code (results-chart-view.mjs figureCode's form) for the assistant's choices, or { error } with the names there are. */
export function figureCodeOf(host, a = {}) {
  const snap = snapOf(host.placeOf), d = dataOf(snap, a.data || 'studies', a.join || '');
  if (d.error) return d;
  const kind = kindNamed(a.kind || 'bar');
  if (!kind) return { error: `kind is one of: ${KINDS.map(k => k.id).join(', ')}` };
  if (kind.available && !kind.available(d.table)) return { error: 'The source lacks compatible data for ' + kind.label + '.' };
  const t = d.table, colOf = v => t.columns.find(c => low(c.label) === low(v)), picks = {}, bad = [], given = Object.entries(a.fields || {});
  const fieldOf = key => kind.fields.find(f => f.key === key || low(f.head) === low(key));
  // the columns first, then the choices, which may read them (Compare groups' Test)
  for (const [key, v] of given) {
    const f = fieldOf(key);
    if (!f) { bad.push(`${key} is not a field of ${kind.label}; fields: ${kind.fields.map(x => x.key).join(', ')}`); continue; }
    if (isChoice(f)) continue;
    const c = v === '' ? null : colOf(v);
    if (v !== '' && !c) bad.push(`${f.head}: no column "${v}"; columns: ${t.columns.slice(0, 40).map(x => x.label).join(', ')}`);
    else if (c && f.accepts && !f.accepts(c,t)) bad.push(f.head + ': incompatible column ' + c.label);
    else picks[f.key] = c?.label || '';
  }
  const where = a.only_where ? colOf(a.only_where) : null;
  if (a.is && !a.only_where) bad.push(`is needs only_where, the text column it is a value of: ${t.columns.filter(c => c.type === 'text').slice(0, 30).map(c => c.label).join(', ')}`);
  if (a.only_where && (!where || where.type !== 'text')) bad.push(`only_where names a text column: ${t.columns.filter(c => c.type === 'text').slice(0, 30).map(c => c.label).join(', ')}`);
  const is = where && a.is ? categories(t, where.id).find(v => low(v) === low(a.is)) : '';
  if (where && a.is && !is) bad.push(`is: one of ${categories(t, where.id).slice(0, 30).join(', ')}`);
  // the choices read from the rows the figure will take (Only where, Is, Filter rows), as the page reads them
  const kept = { ...t, rows: filtered(t, { q: a.filter || '', where: where && is ? { col: where.id, value: is } : null }) };
  for (const [key, v] of given) {
    const f = fieldOf(key);
    if (!f || !isChoice(f)) continue;
    const list = choicesOf(f, kept, settle(t, kind.id, picks, kept)), hit = list.find(([id, label, also = []]) => low(id) === low(v) || also.some(x => low(x) === low(v)) || low(label).startsWith(low(v)));
    if (!hit) bad.push(`${f.head}: one of ${list.map(([id, label]) => `${id} (${label})`).join(', ')}`); else picks[f.key] = hit[0];
  }
  if (bad.length) return { error: bad.join('; ') };
  const p = new URLSearchParams({ kind: kind.id });
  if (d.id !== 'studies') p.set('data', d.id);
  for (const [k, v] of [['join', d.join], ['where', where?.label || ''], ['is', is || ''], ['q', a.filter || '']]) if (v) p.set(k, v);
  for (const [k, v] of Object.entries(settle(t, kind.id, picks, kept))) p.set(`f.${k}`, v ?? '');
  return { code: p.toString() };
}

/** The assistant's Make a figure: its options (`a.read`), or the page opened arranged (`open`: views/outputs.mjs openFigure), drawn again by `repaint` while in view, and what it shows. */
export async function assistFigure(a, hostNow, open, repaint = null) {
  if (a.read) return figureOptions(hostNow(), a);
  const r = figureCodeOf(hostNow(), a);
  if (r.error) return r;
  await open(r.code);
  // on Tables and figures: drawn again in front of the person; elsewhere the answer's Open goes there
  repaint?.();
  return { ...figureSaid(hostNow()), shown: !!repaint };
}

/** What the arranged page shows, for the answer: its title and summary line, or what it cannot draw. */
export function figureSaid(host) {
  const { r, kind } = figureNow(ctxOf(host));
  return r.m ? { title: r.m.spec.title, kind: kind.label, said: `${r.m.spec.title}. ${r.summary}`.trim() }
    : { title: 'Make a figure', kind: kind.label, said: `Make a figure, ${kind.label}: ${r.error}`, problem: r.error };
}
