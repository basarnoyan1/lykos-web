// The summary page's Make a chart (plan §4.15j, "A chart of the page's data"): the page's own values as tables a chart can be drawn
// from, and the model the app's chartSvg draws (lib/output-render.mjs). The owner, 18 Nov 2026: "a data visualizer in a light way so we
// can create some other visualizations". Light: counts, medians and ranges for looking; nothing pooled or fitted again. Pure: it reads
// the snapshot (lib/results-page.mjs) and returns plain objects, so a Node test runs it.
//
// A table is { id, label, unit, columns: [{ id, label, type: 'number' | 'text' }], rows: [{ label, study, cells: { [id]: value } }], note }.
// The join keys are the page's: the study id (studies, their outcome entries, the Scales' arms and an output's rows through its refs), and
// for two outputs the row's own name ("Breit 2023, o1") when they share them, else the study.

import { DATASET_GROUPS, groupDatasets } from './dataset-caption.mjs';
import { robLevel, ROB_LEVELS, ROB_PALETTE } from './rob-palette.mjs';
import { figureTokens } from './figure-style.mjs';
import { PRESETS, DEFAULT_ACTIVE } from './figure-presets.mjs';
import { studyKeys } from './study-facets.mjs';
import { INTERVAL_COL } from './output-compose.mjs';
import { labelUnit } from './prose-values.mjs';

export const CHART_TYPES = [['bar', 'Bar'], ['stacked', 'Stacked bar'], ['dot', 'Dot'], ['strip', 'Strip'], ['scatter', 'Scatter'], ['histogram', 'Histogram']];
export const NOTE = 'Counts, medians and ranges of the values this page holds, for looking: nothing is pooled or fitted again.';

const str = v => (v == null ? '' : String(v)).trim();
/** A number a value starts with ("7 (8 implanted)", "−4", "0.34 (0.16 to 0.52)"); null when it starts with words. */
export const leadNumber = v => { if (typeof v === 'number') return Number.isFinite(v) ? v : null; const m = /^\s*([−+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)/.exec(String(v ?? '')); const n = m ? Number(m[1].replace('−', '-')) : NaN; return Number.isFinite(n) ? n : null; };
const words = t => { const w = /[_@]/.test(t) ? t.replace(/@arm\d+$/, '').replace(/_/g, ' ') : t; return w.charAt(0).toUpperCase() + w.slice(1); };
const truthy = v => !(v == null || v === '' || /^(no|false|0)$/i.test(String(v)));

/** Columns from rows of raw cells keyed by label: a column is a number when most of its filled cells start with one. */
function tableOf(id, label, unit, raw, { note = '', fields = null, fromStudy = null } = {}) {
  const order = [];
  for (const r of raw) for (const k of Object.keys(r.cells)) if (!order.includes(k)) order.push(k);
  const columns = order.map((k, i) => {
    const filled = raw.map(r => r.cells[k]).filter(v => str(v) !== '' && !/^(nr|na|n\/a|not reported)$/i.test(str(v)));
    const nums = filled.filter(v => leadNumber(v) != null).length;
    const exact = nums > 0 && filled.some(v => !/^[-+−]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(String(v).trim()));
    return { id: `c${i}`, label: k, ...(exact ? { exact: false } : {}), type: filled.length && nums / filled.length >= 0.6 ? 'number' : 'text', ...(fields?.get(k) ? { field: fields.get(k) } : {}), ...(fromStudy?.has(k) ? { level: 'study' } : {}) };
  });
  const rows = raw.map(r => ({ label: r.label, study: r.study || null, cells: Object.fromEntries(columns.map(c => [c.id, c.type === 'number' ? leadNumber(r.cells[c.label]) : str(Array.isArray(r.cells[c.label]) ? r.cells[c.label].join('; ') : r.cells[c.label])])) }));
  return { id, label, unit, columns, rows, note };
}

// a value's field names its column, its outcome entry and its arm ("t.out_end_mean~o1@arm1", lib/study-hub.mjs studyValues)
const fieldParts = f => { const m = /^(?:[\w-]+\.)?([^~@.]+)(?:~([^@]+))?(?:@(arm\d+))?$/.exec(String(f || '')) || []; return { col: m[1] || '', entry: m[2] || '', arm: m[3] || '' }; };
const fieldLabel = r => words(str(r.label).replace(/\s*\(arm \d+\)$/, ''));

/**
 * The studies' keys (lib/study-facets.mjs studyKeys, plan §4.15j "Keys read from prose"), by column: a field read as a number gives its one
 * number in its unit ("Washout, weeks" when the label names none), a field read as levels its levels ("Crossover" for "Crossover (…)"), so a
 * chart groups and plots what the prose holds; a free-text field keeps its text.
 */
function keysOf(snap) {
  const keys = studyKeys(snap.studies.map(s => ({ id: s.id, rows: (s.values || []).flatMap(g => g.rows || []) })));
  return new Map(keys.map(k => [k.col, { ...k, name: k.kind === 'number' && k.unit && k.unit !== '%' && !labelUnit(k.label) ? `${k.label}, ${k.unit}s` : '' }]));
}
/** A study's own cells: its year, its study-level values (each as its key reads it) and its risk of bias; `fields` learns each label's field. */
function studyCells(s, keys = new Map(), fields = null) {
  const cells = { Study: s.label, Year: s.year ?? null };
  for (const g of s.values || []) for (const r of g.rows || []) {
    const p = fieldParts(r.field);
    if (p.entry || p.arm || /^study$/i.test(p.col)) continue;
    const key = keys.get(p.col), k = key?.name || fieldLabel(r);
    if (k in cells) continue;
    fields?.set(k, p.col);
    cells[k] = !key ? r.text : key.kind === 'number' ? (key.of.get(s.id) ?? null) : [...(key.of.get(s.id) || [])].join('; ');
  }
  if (s.rob) {
    cells['Risk of bias (overall)'] = s.rob.overall || '';
    for (const d of s.rob.rows || []) cells[`Risk of bias: ${d.label}`] = d.level || '';
  }
  return cells;
}

/**
 * Whether an output can be a figure's data: the page's outputs hold their models; the app's (views/make-figure.mjs) say so with `ready` and
 * render a model only when it is chosen, as a saved table can take minutes to compute.
 */
export const usable = o => o.ready ?? !!o.model;

/**
 * The tables this page can chart, as { id, label, group } (the Arms and Scales only where the page holds the Scales). `group` is the
 * Data list's heading (lib/dataset-caption.mjs DATASET_GROUPS): the project's tables, the analysis results (the newest run first), other tables,
 * then archived datasets (`archived: true`).
 */
export function chartSources(snap) {
  const has = snap.scales?.arms?.length, project = DATASET_GROUPS[0][1];
  const own = [['studies', 'Studies'], ['outcomes', 'Outcomes'], ...(has ? [['arms', 'Arms'], ['scales', 'Scales']] : []),
    ...(snap.outputs.some(usable) ? [['output', 'One table or figure'], ['joined', 'Two joined']] : [])].map(([id, label]) => ({ id, label, group: project }));
  // the app's datasets and patient table (lib/figure-data.mjs); the page holds none
  // an archived dataset stays a source (a saved figure on it still draws), marked so the list can put it last
  return [...own, ...groupDatasets(snap.datasets || []).flatMap(g => g.items.map(d => ({ id: `dataset:${d.id}`, label: d.name, group: g.title, ...(g.key === 'archived' ? { archived: true } : {}) })))];
}

/** An output's rows that are data: not its pooled or interval rows. { cols, rows: [{ cells, label, study }] } */
function outputRows(o) {
  const m = o.model, c = m.spec?.chart || {}, cols = m.result.columns;
  const at = name => (name == null ? -1 : cols.findIndex(x => x.label === name || x.id === name));
  const po = at(c.pooled), iv = at(c.interval ?? (c.piLo && c.piHi ? INTERVAL_COL : null)), x = at(c.x);
  const li = x >= 0 ? x : cols.findIndex(col => col.type !== 'number');
  const rows = [];
  m.result.rows.forEach((row, r) => {
    if ((po >= 0 && truthy(row[po])) || (iv >= 0 && truthy(row[iv]))) return;
    const refs = m.result.refs?.[r] || [];
    rows.push({ label: str(li >= 0 ? row[li] : `Row ${r + 1}`), study: refs.length === 1 ? refs[0] : null,
      cells: Object.fromEntries(cols.map((col, i) => [col.label, row[i]]).filter(([k]) => ![c.pooled, c.interval, INTERVAL_COL].includes(k))) });
  });
  return rows;
}
const outputName = o => o.place?.label || o.title || o.id;

/**
 * One source as a table. `a` and `b` are output ids (for 'output' and 'joined'). Study-level cells join every row that is one study.
 */
export function sourceTable(snap, src, { a = '', b = '' } = {}) {
  const byId = new Map(snap.studies.map(s => [s.id, s])), keys = keysOf(snap), fields = new Map(), cellsOf = new Map(snap.studies.map(s => [s.id, studyCells(s, keys, fields)]));
  // the study's own cells joined to a row that is part of it (an outcome entry, an arm): marked, so a figure of them alone counts each study once
  const joined = new Set();
  const withStudy = (cells, study) => { const s = cellsOf.get(study); if (!s) return cells; const out = { ...cells }; for (const [k, v] of Object.entries(s)) { const key = k in out ? `${k} (study)` : k; if (!(key in out)) { out[key] = v; joined.add(key); } } return out; };
  if (src === 'studies') {
    const t = tableOf('studies', 'Studies', 'study', snap.studies.map(s => ({ label: s.label, study: s.id, cells: cellsOf.get(s.id) })), { fields });
    const ids = new Map();
    for (const st of snap.studies) for (const d of st.rob?.rows || []) {
      const key = 'Risk of bias: ' + d.label;
      if (!ids.has(key)) ids.set(key,d.id);
      else if (ids.get(key) !== d.id) ids.set(key,'');
    }
    for (const c of t.columns) if (ids.get(c.label)) c.robDomain = ids.get(c.label);
    return t;
  }
  if (src === 'outcomes') {
    const raw = [];
    for (const s of snap.studies) {
      const by = new Map();
      for (const g of s.values || []) for (const r of g.rows || []) {
        const p = fieldParts(r.field); if (!p.entry) continue;
        const k = `${p.entry}@${p.arm}`;
        if (!by.has(k)) by.set(k, { label: `${s.label}, ${p.entry}${p.arm ? `, ${p.arm.replace('arm', 'arm ')}` : ''}`, study: s.id, cells: { Arm: p.arm ? p.arm.replace('arm', 'Arm ') : '' } });
        by.get(k).cells[fieldLabel(r)] = r.text;
      }
      for (const e of by.values()) raw.push({ ...e, cells: withStudy(e.cells, s.id) });
    }
    return tableOf('outcomes', 'Outcomes', 'outcome entry', raw, { fromStudy: joined });
  }
  if (src === 'arms') {
    const raw = (snap.scales?.arms || []).map(x => ({ label: `${x.trial || byId.get(x.study)?.label || ''}, ${x.label || x.arm}`, study: x.study,
      cells: withStudy({ Arm: x.label || x.arm, Role: x.role, Outcome: x.outcome, Scale: x.instrument, 'Baseline mean': x.baseline, 'Baseline SD': x.sd, 'End mean': x.end,
        'Mean change': x.change, n: x.n, SMCR: x.yi, 'In the primary pool': x.primary ? 'Yes' : 'No', Standing: x.standing }, x.study) }));
    return tableOf('arms', 'Arms', 'arm', raw, { note: 'SMCR as the Scales page works it out for each arm; not pooled here.', fromStudy: joined });
  }
  if (src === 'scales') {
    const raw = (snap.scales?.list || []).flatMap(x => (x.byIndication?.length ? x.byIndication : [{ label: '', studies: x.studies, arms: x.arms }]).map(i => ({ label: x.label,
      cells: { Scale: x.label, Indication: i.label, Domain: x.domain, Direction: x.direction, Rater: x.rater, Use: x.role, Studies: i.studies, Arms: i.arms } })));
    return tableOf('scales', 'Scales', 'scale', raw);
  }
  if (src.startsWith('dataset:')) {
    const d = (snap.datasets || []).find(x => `dataset:${x.id}` === src);
    if (!d) return tableOf(src, 'No dataset', 'row', []);
    const columns = d.columns.map((c,i) => ({id:'c'+i, label:c.label || c.id, type:['integer','number'].includes(c.type) ? 'number' : 'text'}));
    for (const c of columns) if (d.columns.filter(k => (k.label || k.id) === c.label).length > 1) c.label += ' ('+d.columns[Number(c.id.slice(1))].id+')';
    const rows = d.rows.map((r,i) => ({label:'Row '+(i+1),study:null,sourceRow:String(d.rowIds?.[i] ?? (d.rowKey ? r[d.rowKey] : null) ?? i+1),
      cells:Object.fromEntries(columns.map((c,j) => {
        const raw = str(r[d.columns[j].id]);
        return [c.id,c.type !== 'number' ? raw : raw && Number.isFinite(Number(raw)) ? Number(raw) : null];
      }))}));
    return {id:src,label:d.name,unit:d.unit || 'row',columns,rows,note:''};
  }
  const oa = snap.outputs.find(o => o.id === a && o.model);
  if (!oa) return tableOf(src, 'No table or figure', 'row', []);
  if (src === 'output') return tableOf('output', outputName(oa), 'row', outputRows(oa).map(r => ({ ...r, cells: r.study ? withStudy(r.cells, r.study) : r.cells })), { fromStudy: joined });
  const ob = snap.outputs.find(o => o.id === b && o.model);
  if (!ob) return tableOf('joined', outputName(oa), 'row', []);
  return joinOutputs(oa, ob, cellsOf);
}

/** Two outputs side by side: rows of the same name (a trial's outcome), else of the same study, the n-th with the n-th. */
function joinOutputs(oa, ob, cellsOf) {
  const A = outputRows(oa), B = outputRows(ob), na = outputName(oa), nb = outputName(ob) === na ? `${na} (2)` : outputName(ob);
  const pairs = keyOf => {
    const left = new Map();
    for (const r of B) { const k = keyOf(r); if (!k) continue; if (!left.has(k)) left.set(k, []); left.get(k).push(r); }
    const out = [];
    for (const r of A) { const k = keyOf(r), list = k && left.get(k); if (list?.length) out.push([r, list.shift()]); }
    return out;
  };
  const byName = pairs(r => r.label.toLowerCase()), byStudy = pairs(r => r.study);
  const how = byName.length >= byStudy.length ? 'name' : 'study', list = how === 'name' ? byName : byStudy;
  const raw = list.map(([x, y]) => {
    const study = x.study || y.study, cells = {};
    for (const [k, v] of Object.entries(x.cells)) cells[`${na}: ${k}`] = v;
    for (const [k, v] of Object.entries(y.cells)) cells[`${nb}: ${k}`] = v;
    const s = study && cellsOf.get(study);
    if (s) for (const k of ['Study', 'Year', 'Indication class', 'Risk of bias (overall)']) if (k in s) cells[k] = s[k];
    return { label: x.label, study, cells };
  });
  return tableOf('joined', `${na} and ${nb}`, 'row', raw, { note: list.length
    ? `Joined by ${how === 'name' ? 'row name' : 'study'}: ${list.length} of ${A.length} rows of ${na} have a row in ${nb}${how === 'study' ? '; a study with several rows is paired in order' : ''}.`
    : `No row of ${na} shares a name or a study with ${nb}.` });
}

// ---- the chart --------------------------------------------------------------------------------------------------------------------
const median = xs => { const a = [...xs].sort((x, y) => x - y), h = a.length >> 1; return a.length % 2 ? a[h] : (a[h - 1] + a[h]) / 2; };
export const fmt = v => (v == null ? '' : (Math.abs(v) >= 100 || Number.isInteger(v) ? String(Math.round(v * 100) / 100) : v.toFixed(2)).replace('-', '−'));
// a judgement word's place low to critical; -1 for a word that is not one (robLevel calls any other word No information)
const robRank = w => { const l = robLevel(w); return !str(w) || (l === 'ninfo' && !/^(no information|not reported|ni)$/i.test(str(w))) ? -1 : ROB_LEVELS.indexOf(l); };
const plural = (n, unit) => `${n} ${n === 1 ? unit : unit.endsWith('y') ? `${unit.slice(0, -1)}ies` : `${unit}s`}`;
const units = unit => plural(2, unit).slice(2);
/** A category axis's values of a cell: a cell of several ("Movement disorder; Pain") is in each. */
// "NR", "NA" or "not reported" written in a cell is Not reported, as an empty cell is (and as tableOf types a column and Compare groups
// reads a group): a category of its own would draw a bar for it, and Not reported's Left out would not leave it out (the audit, 19 Nov 2026)
const NOT_REPORTED = /^(?:nr|na|n\/a|not reported)$/i;
/** A whole cell as one group (a scatter's or bubble's color): its text, or Not reported for an empty or NR one. */
export const groupName = v => { const t = str(v); return !t || NOT_REPORTED.test(t) ? 'Not reported' : t; };
const catsOf = (c, v) => (c.type === 'number' ? (v == null ? [] : [fmt(v)]) : str(v) ? [...new Set(str(v).split(/\s*;\s*/).filter(Boolean).map(x => (NOT_REPORTED.test(x) ? 'Not reported' : x)))] : ['Not reported']);
/** "All others (95)": the categories past a figure's ten, twenty or thirty most, as one (never a coded value's own "Other"). */
export const otherName = n => `All others (${n})`;
export const isOther = v => /^All others \(\d+\)$/.test(String(v));
const tail = w => (w === 'Not reported' ? 2 : isOther(w) ? 1 : 0);
/**
 * Categories in order: A to Z (risk-of-bias words low to critical), or with `by` 'count' largest first by `countOf`; All others and Not
 * reported last either way.
 */
export function catOrder(list, by = 'label', countOf = null) {
  const u = [...new Set(list)];
  if (by === 'count' && countOf) return u.sort((a, b) => tail(a) - tail(b) || countOf(b) - countOf(a) || String(a).localeCompare(String(b), undefined, { numeric: true }));
  if (u.length && u.every(w => robRank(w) >= 0 || w === 'Not reported')) return u.sort((a, b) => (robRank(a) < 0) - (robRank(b) < 0) || robRank(a) - robRank(b));
  return u.sort((a, b) => tail(a) - tail(b) || String(a).localeCompare(String(b), undefined, { numeric: true }));
}
/**
 * A field's categories as a figure takes them: `show` '10', '20' or '30' keeps that many of the most held (by rows) and puts the rest in
 * one All others; `nr` 'leave' leaves Not reported out. { map(value) -> category or null, of(row) -> its categories, over (how many
 * went into All others), size, none (the rows left with no category) }.
 */
export function axisOf(C, rows, { show = 'all', nr = 'show' } = {}) {
  const leave = nr === 'leave', cap = /^\d+$/.test(String(show)) ? Number(show) : Infinity, raw = r => catsOf(C, r.cells[C.id]);
  const counts = new Map();
  for (const r of rows) for (const v of new Set(raw(r))) if (!(leave && v === 'Not reported')) counts.set(v, (counts.get(v) || 0) + 1);
  const over = counts.size > cap ? counts.size - cap : 0;
  const keep = over ? new Set([...counts].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).slice(0, cap).map(([v]) => v)) : null;
  const map = v => (leave && v === 'Not reported' ? null : keep && !keep.has(v) ? otherName(over) : v);
  const of = r => [...new Set(raw(r).map(map).filter(v => v != null))];
  return { map, of, over, size: counts.size, none: leave ? rows.filter(r => !of(r).length).length : 0 };
}
/** Above this many categories a text field is not a coded one: it is listed last, and a grid of it is cut to its thirty most. */
export const CODED_MAX = 30;
/**
 * A free-text field's coded twin: the coded column (2 to 30 categories) whose field is the field's own code ("procedure_code" of
 * "procedure", Modality (coded) of Procedure), else one named "<label> (coded)", else one its values decide for at least nine rows in ten
 * where its values repeat enough to tell (a field of a value a row decides anything), a "(coded)" one first, then the finer. The id, or ''.
 */
export function codedTwin(table, colId) {
  const F = table.columns.find(c => c.id === colId); if (!F) return '';
  const coded = table.columns.filter(c => c.type === 'text' && c.id !== colId && (n => n >= 2 && n <= CODED_MAX)(categories(table, c.id).length));
  const named = (F.field && coded.find(c => c.field && new RegExp(`^${F.field.replace(/[^\w]/g, '')}_cod(e|ed|ing)$`, 'i').test(c.field)))
    || coded.find(c => c.label.toLowerCase() === `${F.label} (coded)`.toLowerCase());
  if (named) return named.id;
  const filled = table.rows.map(r => str(r.cells[F.id])).filter(Boolean), seen = new Map();
  for (const v of filled) seen.set(v, (seen.get(v) || 0) + 1);
  if (filled.filter(v => seen.get(v) > 1).length < filled.length / 2) return '';
  const score = c => { const by = new Map(); let n = 0;
    for (const r of table.rows) { const a = str(r.cells[F.id]), b = str(r.cells[c.id]); if (!a || !b) continue; n++; if (!by.has(a)) by.set(a, new Map()); const m = by.get(a); m.set(b, (m.get(b) || 0) + 1); }
    let agree = 0; for (const m of by.values()) agree += Math.max(...m.values());
    return n ? agree / n : 0; };
  const fits = coded.map(c => ({ c, s: score(c), k: categories(table, c.id).length })).filter(x => x.s >= 0.9);
  fits.sort((a, b) => Number(/\(coded\)/i.test(b.c.label)) - Number(/\(coded\)/i.test(a.c.label)) || b.k - a.k || b.s - a.s);
  return fits[0]?.c.id || '';
}
/** A histogram's bins: about √n of them (5 to 12), on a round width. */
function bins(xs) {
  const lo = Math.min(...xs), hi = Math.max(...xs), k = Math.max(5, Math.min(12, Math.ceil(Math.sqrt(xs.length))));
  if (lo === hi) return [{ lo, hi, label: fmt(lo) }];
  const raw = (hi - lo) / k, p = 10 ** Math.floor(Math.log10(raw)), w = [1, 2, 2.5, 5, 10].map(m => m * p).find(m => m >= raw);
  // each edge from its index, rounded to the width's precision: added up, 0.1 + 0.1 + … made 0.6000000000000001, and a 0.6 fell in the bin
  // below the one it opens (the audit, 19 Nov 2026; R's hist(right = FALSE) puts it in the bin it opens)
  const dec = Math.max(0, 2 - Math.floor(Math.log10(w))), edge = i => Number((Math.floor(lo / w) * w + i * w).toFixed(dec)), out = [];
  for (let i = 0; edge(i) <= hi; i++) out.push({ lo: edge(i), hi: edge(i + 1), label: `${fmt(edge(i))} to ${fmt(edge(i + 1))}` });
  return out;
}

/** The rows a chart is drawn from: the search `q` (any cell's text) and `where` ({ col, value }: a category of a column). */
export function filtered(table, { q = '', where = null } = {}) {
  const col = where?.col && table.columns.find(c => c.id === where.col);
  const ql = q.trim().toLowerCase();
  return table.rows.filter(r => (!ql || `${r.label} ${Object.values(r.cells).join(' ')}`.toLowerCase().includes(ql))
    && (!col || !where.value || catsOf(col, r.cells[col.id]).includes(where.value)));
}
/** A column's categories, for a filter's values. */
export const categories = (table, colId) => { const c = table.columns.find(x => x.id === colId); return c ? catOrder(table.rows.flatMap(r => catsOf(c, r.cells[c.id]))) : []; };

/**
 * The model chartSvg draws ({ spec, result, columns, groups, chart, notes, source }), and what it holds in words: { m, error, summary,
 * style }. `type` is a CHART_TYPES id; `x`, `y` and `color` are column ids (`y` '' counts rows); `style` gives a stacked chart of
 * risk-of-bias words their conventional colours (lib/rob-palette.mjs).
 */
export function chartModel(table, { type = 'bar', x = '', y = '', color = '', q = '', where = null, show = 'all', order = 'label', nr = 'show' } = {}) {
  const col = id => table.columns.find(c => c.id === id) || null;
  const X = col(x), Y = col(y), C = col(color);
  const rows = filtered(table, { q, where }), unit = table.unit;
  const needs = { scatter: [X?.type === 'number' && Y?.type === 'number', 'A scatter needs a number on each axis'],
    histogram: [X?.type === 'number', 'A histogram needs a number for X'], dot: [X && Y?.type === 'number', 'A dot chart needs a number for Y'],
    strip: [X && Y?.type === 'number', 'A strip chart needs a number for Y'], stacked: [X && C, 'A stacked bar needs a color'], bar: [!!X, 'Choose X'] }[type] || [false, 'Choose a chart'];
  if (!rows.length) return { error: `No ${unit} matches` };
  if (!needs[0]) return { error: needs[1] };
  const out = [], resultRows = [], refs = [], left = [];
  // the rows each mark stands on, so the sentence counts the rows drawn (not those with a value: one whose category is left out, Not
  // reported, is not drawn) and says when a row is drawn more than once (a study of two classes stands in each)
  const placed = new Map();
  const add = (row, cells, studies, src = []) => { const i = resultRows.length; resultRows.push(cells); refs.push(studies); out.push({ row: i, ...row }); for (const r of src) placed.set(r, (placed.get(r) || 0) + 1); };
  const yName = Y?.label || '', xName = X.label, cName = C?.label || '';
  let drawType = type, xLabel = '', yLabel = '', head = [], said = '';
  const studiesOf = list => [...new Set(list.map(r => r.study).filter(Boolean))];
  // X's and the color's categories as the reader cut them (Show, Not reported): bar, stacked and strip
  const ax = axisOf(X, rows, { show, nr }), ac = C ? axisOf(C, rows, { nr }) : null;
  if (type === 'scatter') {
    // a point a row; its color group the whole cell (a study of two classes is one point, "Pain; Movement disorder")
    const groupOf = r => groupName(r.cells[C.id]);
    for (const r of rows) { const a = r.cells[X.id], b = r.cells[Y.id]; if (a == null || b == null) { left.push(r); continue; } add({ label: r.label, x: a, y: b, value: b, ...(C ? { series: groupOf(r) } : {}) }, [r.label, a, b, ...(C ? [groupOf(r)] : [])], studiesOf([r]), [r]); }
    if (C) { const gs = catOrder(out.map(p => p.series)); out.sort((p, q2) => gs.indexOf(p.series) - gs.indexOf(q2.series)); }
    head = [['Label', 'text'], [xName, 'number'], [yName, 'number'], ...(C ? [[cName, 'text']] : [])]; xLabel = xName; yLabel = yName;
    const ys = out.map(p => p.y), xs = out.map(p => p.x);
    if (out.length) said = `${xName} ${fmt(Math.min(...xs))} to ${fmt(Math.max(...xs))}; ${yName} median ${fmt(median(ys))}, range ${fmt(Math.min(...ys))} to ${fmt(Math.max(...ys))}.`;
  } else if (type === 'dot' || type === 'strip') {
    drawType = 'dot';
    for (const r of rows) {
      const v = r.cells[Y.id]; if (v == null) { left.push(r); continue; }
      const labels = type === 'dot' ? [X.type === 'number' ? r.label : str(r.cells[X.id]) || r.label] : ax.of(r), groups = C ? ac.of(r) : [null];
      for (const label of labels) for (const g of groups) add({ label, value: v, group: g }, [label, v, ...(C ? [g] : [])], studiesOf([r]), [r]);
    }
    if (type === 'dot') out.sort((p, q2) => q2.value - p.value);
    else { const cats = catOrder(out.map(p => p.label), order, k => median(out.filter(p => p.label === k).map(p => p.value))); out.sort((p, q2) => cats.indexOf(p.label) - cats.indexOf(q2.label)); }
    if (C) { const gs = catOrder(out.map(p => p.group)); out.sort((p, q2) => gs.indexOf(p.group) - gs.indexOf(q2.group)); }
    head = [[type === 'dot' ? 'Label' : xName, 'text'], [yName, 'number'], ...(C ? [[cName, 'text']] : [])]; xLabel = yName;
    const vs = out.map(p => p.value);
    if (vs.length) said = type === 'strip'
      ? `${yName}, median by ${xName.charAt(0).toLowerCase()}${xName.slice(1)}: ${catOrder(out.map(p => p.label)).slice(0, 8).map(k => `${k} ${fmt(median(out.filter(p => p.label === k).map(p => p.value)))}`).join(', ')}${new Set(out.map(p => p.label)).size > 8 ? ', …' : ''}.`
      : `${yName}: median ${fmt(median(vs))}, range ${fmt(Math.min(...vs))} to ${fmt(Math.max(...vs))}.`;
  } else if (type === 'histogram') {
    const xs = rows.map(r => r.cells[X.id]); rows.forEach((r, i) => { if (xs[i] == null) left.push(r); });
    const ok = rows.filter(r => r.cells[X.id] != null), bs = bins(ok.map(r => r.cells[X.id]));
    const binOf = v => Math.min(bs.length - 1, bs.findIndex(b => v < b.hi) < 0 ? bs.length - 1 : bs.findIndex(b => v < b.hi));
    const series = C ? catOrder(ok.flatMap(r => catsOf(C, r.cells[C.id]))) : [null];
    drawType = C ? 'stacked' : 'column';
    bs.forEach((b, bi) => { for (const s of series) {
      const inBin = ok.filter(r => binOf(r.cells[X.id]) === bi && (s == null || catsOf(C, r.cells[C.id]).includes(s)));
      if (C && !inBin.length) continue;
      add({ label: b.label, value: inBin.length, ...(C ? { series: s } : {}) }, [b.label, inBin.length, ...(C ? [s] : [])], studiesOf(inBin), inBin);
    } });
    head = [[xName, 'text'], [`Number of ${units(unit)}`, 'number'], ...(C ? [[cName, 'text']] : [])]; xLabel = xName; yLabel = `Number of ${units(unit)}`;
    const vs = ok.map(r => r.cells[X.id]);
    if (vs.length) said = `${xName}: median ${fmt(median(vs))}, range ${fmt(Math.min(...vs))} to ${fmt(Math.max(...vs))}.`;
  } else {
    // bar and stacked: a row a category of X (within a color's group or as a color's part), its value the rows' count or their median Y
    const groups = new Map();
    for (const r of rows) {
      const v = Y ? r.cells[Y.id] : 1; if (v == null) { left.push(r); continue; }
      for (const k of ax.of(r)) for (const g of C ? ac.of(r) : [null]) {
        const key = `${g}\u0000${k}`; if (!groups.has(key)) groups.set(key, { k, g, rs: [] }); groups.get(key).rs.push(r);
      }
    }
    // Largest first: a bar's height (its rows, or its largest median of Y)
    const valueOf = e => (Y ? median(e.rs.map(r => r.cells[Y.id])) : e.rs.length), es = [...groups.values()];
    const height = k => { const of = es.filter(e => e.k === k); return Y ? Math.max(...of.map(valueOf)) : new Set(of.flatMap(e => e.rs)).size; };
    const cats = catOrder(es.map(e => e.k), order, height), gs = catOrder(es.map(e => e.g).filter(g => g != null));
    const list = [...groups.values()].sort((p, q2) => gs.indexOf(p.g) - gs.indexOf(q2.g) || cats.indexOf(p.k) - cats.indexOf(q2.k));
    if (type === 'stacked') list.sort((p, q2) => cats.indexOf(p.k) - cats.indexOf(q2.k) || gs.indexOf(p.g) - gs.indexOf(q2.g));
    for (const e of list) add({ label: e.k, value: valueOf(e), ...(type === 'stacked' ? { series: e.g } : { group: e.g }) }, [e.k, valueOf(e), e.rs.length, ...(C ? [e.g] : [])], studiesOf(e.rs), e.rs);
    const vName = Y ? `${yName}, median` : `Number of ${units(unit)}`;
    head = [[xName, 'text'], [vName, 'number'], [`Number of ${units(unit)}`, 'number'], ...(C ? [[cName, 'text']] : [])]; xLabel = vName;
    if (Y) { const vs = rows.map(r => r.cells[Y.id]).filter(v => v != null); if (vs.length) said = `${yName}: median ${fmt(median(vs))}, range ${fmt(Math.min(...vs))} to ${fmt(Math.max(...vs))}.`; }
  }
  if (!out.length) return { error: `No ${unit} has a value to draw` };
  // a stacked chart's parts in one order for every bar and its key (low to high for risk-of-bias words): the drawing takes the order in
  // which it meets them, so the first bar names each first, at nothing (a part of 0 is not drawn)
  if (drawType === 'stacked') { const first = out[0]; out.unshift(...catOrder(out.map(p => p.series)).map(sv => ({ row: first.row, label: first.label, value: 0, series: sv }))); }
  const columns = head.map(([label, t], i) => ({ id: `k${i}`, label, type: t }));
  const title = type === 'scatter' ? `${yName} against ${xName}` : type === 'histogram' ? `${xName}` : type === 'dot' ? yName : `${Y ? yName : `${units(unit).charAt(0).toUpperCase()}${units(unit).slice(1)}`} by ${xName.charAt(0).toLowerCase()}${xName.slice(1)}`;
  const drawn = placed.size, twice = [...placed.values()].filter(n => n > 1).length;
  const cut = ['bar', 'stacked', 'strip'].includes(type) ? cutNotes(ax, xName, unit) : [];
  const twiceIn = [X?.type === 'text' && type !== 'histogram' && type !== 'scatter' && type !== 'dot' ? xName : '', C && type !== 'scatter' ? cName : ''].filter(Boolean).map(l => l.charAt(0).toLowerCase() + l.slice(1)).join(' or ');
  const notes = [left.length ? `${plural(left.length, unit)} without ${type === 'scatter' ? 'both numbers' : type === 'histogram' ? xName : yName} not drawn.` : '',
    twice ? `${plural(twice, unit)} coded in more than one ${twiceIn || 'group'} counted in each.` : '', ...cut, table.note, NOTE].filter(Boolean);
  const m = {
    spec: { id: 'chart', title: `${title}${C ? `${type === 'bar' || type === 'stacked' ? ' and' : ', by'} ${cName.charAt(0).toLowerCase()}${cName.slice(1)}` : ''}`, kind: 'chart', chart: { type: drawType, x: columns[0].label, y: columns[1]?.label, xLabel, yLabel } },
    result: { columns, rows: resultRows, refs, total: resultRows.length, notes: [] },
    columns: columns.map((c, i) => ({ i, label: c.label, type: c.type })),
    groups: [{ label: '', rows: resultRows, refs, cells: resultRows.map(r => r.map(v => (typeof v === 'number' ? fmt(v) : str(v)))) }],
    grouped: false, notes, source: `${table.label}, ${plural(rows.length, unit)}`,
    chart: { type: drawType, rows: out, dropped: [], droppedNote: '', units: drawType === 'stacked' ? new Set(out.map(p => p.label)).size : out.length + new Set(out.map(p => p.group).filter(Boolean)).size },
  };
  // the risk-of-bias words in their conventional colours, as the figures draw them
  const series = drawType === 'stacked' || (drawType === 'scatter' && C) ? [...new Set(out.map(p => p.series))] : [];
  const rob = series.length && series.every(s => robRank(s) >= 0) ? series.map(s => ROB_PALETTE[robLevel(s)]) : null;
  return { m, summary: `${drawn} of ${plural(rows.length, unit)} drawn. ${said}`.trim(), cat: rob };
}

/** What Show and Not reported left out of a field, in words, for a figure's notes. */
export function cutNotes(ax, label, unit) {
  return [ax.over ? `${otherName(ax.over)}: the ${units(unit)} of the ${ax.over} ${label.charAt(0).toLowerCase()}${label.slice(1)} values past the ${ax.size - ax.over} most held, each counted once.` : '', ax.none ? `${plural(ax.none, unit)} whose ${label.charAt(0).toLowerCase()}${label.slice(1)} is not reported left out.` : ''].filter(Boolean);
}

/** The figure tokens a chart is drawn with (`medium` 'screen' or 'export'): the house's, with chartModel's `cat` as the parts' colours. */
export function chartTokens(cat = null, medium = 'screen') {
  if (!cat) return figureTokens(null, { medium });
  const base = PRESETS[DEFAULT_ACTIVE], prof = { ...base, id: `${base.id}-rob-parts`, ramps: { ...base.ramps, categorical: cat } };
  return figureTokens({ profiles: [prof], active: prof.id }, { medium });
}
