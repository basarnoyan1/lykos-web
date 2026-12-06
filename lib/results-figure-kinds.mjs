// The summary page's Make a figure (plan §4.15j, "Make a figure"): the figures and tables a review paper draws from its studies, each kind
// naming the fields it needs, so the page offers only those. The owner, 18 Nov 2026: "i should not allow just charts but many other tables
// figures etc as well". Each kind is drawn by the app's own drawing (lib/output-render.mjs chartSvg: the GraphPad grid of
// lib/figure-heat-grid.mjs, the forest, the scatter, the house bars, the box of lib/figure-box.mjs), and its model carries the studies
// behind every mark and cell (result.refs), so a press opens them (lib/chart-card.mjs). Nothing is pooled again: counts, sums, medians,
// quartiles and ranges of the values the page holds. Pure: a Node test runs it.
//
// A kind: { id, label, file: 'figure' | 'table', fields: [field] }. A field is a column the reader picks, { key, head, type: 'text' |
// 'number' | 'any', none (the label of its empty choice when it is optional), prefer (the labels it defaults to, a pattern or a list tried in order), strict (defaults only to
// what it prefers: an interval's limits are never guessed) }, or a choice
// { key, head, choices: [[value, label]] }. figureOf(table, choice) takes column ids by key and answers { m, press, html, summary, cat,
// error, file }: `m` the model chartSvg draws or the table the writers take (outputCsv, outputXlsx, outputDocx), `press` the model whose
// refs a mark's data-rows name, `html` a table kind's table.
import { groupName, chartModel, CHART_TYPES, NOTE, filtered, categories, fmt, axisOf, catOrder, cutNotes, CODED_MAX } from './results-chart-data.mjs';
import { quartiles } from './figure-box.mjs';

export const POOL_NOTE = 'Counts, sums, medians, quartiles and ranges of the values this page holds: nothing is pooled or fitted again.';
const str = v => (v == null ? '' : String(v)).trim();
import { lib_text$escXml as esc } from "../boot.mjs";
const plural = (n, unit) => `${n.toLocaleString('en-US')} ${n === 1 ? unit : unit.endsWith('y') ? `${unit.slice(0, -1)}ies` : `${unit}s`}`;
const units = unit => plural(2, unit).slice(2);
const lower = s => (/^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const median = xs => { const a = [...xs].sort((x, y) => x - y), h = a.length >> 1; return a.length % 2 ? a[h] : (a[h - 1] + a[h]) / 2; };
/** A cell's categories: a text cell of several ("Pain; Movement disorder") is in each, an empty one Not reported. */
const catsOf = (c, v) => (c.type === 'number' ? (v == null ? [] : [fmt(v)]) : str(v) ? str(v).split(/\s*;\s*/).filter(Boolean) : ['Not reported']);

const X = (head = 'X', type = 'any', more = {}) => ({ key: 'x', head, type, ...(type === 'any' ? { prefer: /class|design|role|scale|indication|group/i } : {}), ...more });
const Y = (more = {}) => ({ key: 'y', head: 'Y', type: 'number', ...more });
const COLOR = { key: 'color', head: 'Color', type: 'text', none: 'None' };
// the grid's cell: the page offers it with its Value as one field, "Cell shows" (results-chart-view.mjs cellSelect)
// the settings a review figure's reader expects (plan §4.15j, "What else a figure needs"): how many of a field's categories, in what order,
// whether Not reported is one of them, the totals; the first choice of each is what the kind drew before it had them
const SHOW = { key: 'show', head: 'Show', choices: [['30', '30 most'], ['10', '10 most'], ['20', '20 most'], ['all', 'All']] };
const ORDER = { key: 'order', head: 'Order', choices: [['label', 'A to Z'], ['count', 'Largest first']] };
const NR = { key: 'nr', head: 'Not reported', choices: [['show', 'Shown'], ['leave', 'Left out']] };
const CELL = { key: 'cell', head: 'Cell shows', choices: [['count', 'Number of studies'], ['sum', 'Total'], ['both', 'Total / studies (n / k)'], ['median', 'Median']] };

/** The kinds, in the order a review's figures come: the grids and tables of what was found, then the plots of the values. */
export const KINDS = [
  { id: 'grid', label: 'Grid (heat table)', file: 'figure', fields: [{ key: 'rows', head: 'Rows', type: 'text', prefer: [/^indication(?! class)/i, /indication|condition|diagnosis/i] }, { key: 'parent', head: 'Group rows by', type: 'text', none: 'None', prefer: [/^indication class/i, /class|group/i] },
    { key: 'cols', head: 'Columns', type: 'text', prefer: [/^modality|^procedure(?! class)|^intervention/i, /modality|procedure|intervention|design/i] },
    // no prefer: a grid's columns stand under one head until the reader groups them
    { key: 'colParent', head: 'Group columns by', type: 'text', none: 'None' },
    CELL, { key: 'value', head: 'Value', type: 'number', none: 'No value', prefer: [/randomi[sz]ed, count|patients, count/i, /randomi[sz]ed|patients|^n$|sample/i] },
    SHOW, { ...ORDER, choices: [...ORDER.choices].reverse() }, { key: 'totals', head: 'Totals', choices: [['shown', 'Shown'], ['sub', 'With subtotals'], ['none', 'None']] }, NR,
    { key: 'scale', head: 'Color scale', choices: [['linear', 'Linear'], ['log', 'Log']] }] },
  { id: 'crosstab', label: 'Cross-table', file: 'table', fields: [{ key: 'rows', head: 'Rows', type: 'text', prefer: [/^indication class/i, /class|indication/i] }, { key: 'cols', head: 'Columns', type: 'text', prefer: [/^modality|^design/i, /design|procedure|modality/i] },
    { key: 'pct', head: 'Percent', choices: [['row', 'Of the row'], ['col', 'Of the column'], ['none', 'None']] }, SHOW, ORDER, { key: 'totals', head: 'Totals', choices: [['shown', 'Shown'], ['none', 'None']] }, NR] },
  { id: 'summary', label: 'Summary by group', file: 'table', fields: [{ key: 'group', head: 'Group', type: 'text', prefer: [/^indication class/i, /class|design|indication/i] }, { key: 'value', head: 'Value', type: 'number', prefer: /year|age|follow|n$/i },
    { key: 'sum', head: 'Total', type: 'number', none: 'None', prefer: [/randomi[sz]ed, count|patients, count/i, /randomi[sz]ed|patients|^n$/i] }, ORDER, NR] },
  { id: 'descriptive', label: 'Descriptive statistics', file: 'table', fields: [{ key: 'value', head: 'Value', type: 'number' }] },
  { id: 'completeness', label: 'Missing data by variable', file: 'table', fields: [] },
  { id: 'frequency', label: 'Frequency table', file: 'table', fields: [X('Category', 'text'), ORDER, NR] },
  { id: 'pie', label: 'Pie chart', file: 'figure', fields: [X('Category', 'text'), NR] },
  { id: 'estimate', label: 'Estimate and interval', file: 'figure', fields: [{ key: 'value', head: 'Estimate', type: 'number', prefer: /estimate|smd|smcr|effect|^yi$|mean/i },
    { key: 'lo', head: 'Lower', type: 'number', strict: true, prefer: /lower|^lo|ci low|from/i }, { key: 'hi', head: 'Upper', type: 'number', strict: true, prefer: /upper|^hi|ci high|to$/i }, { key: 'group', head: 'Group', type: 'text', none: 'None' },
    { key: 'axis', head: 'Axis', choices: [['linear', 'Linear, line at 0'], ['log', 'Log, line at 1']] }] },
  { id: 'box', label: 'Box', file: 'figure', fields: [{ key: 'group', head: 'Group', type: 'text', none: 'None', prefer: [/^indication class/i, /class|design|indication|scale/i] }, { key: 'value', head: 'Value', type: 'number' }, ORDER, NR] },
  { id: 'violin', label: 'Violin plot', file: 'figure', fields: [{ key: 'group', head: 'Group', type: 'text', none: 'None' }, { key: 'value', head: 'Value', type: 'number' }, ORDER, NR] },
  { id: 'trajectory', label: 'Patient trajectories', file: 'figure', fields: [{ key: 'participant', head: 'Participant ID', type: 'any', prefer: /patient|subject|participant/i }, X('Time', 'number', { prefer: /time|visit|week|month/i }), Y()] },
  { id: 'strip', label: 'Strip', file: 'figure', fields: [X('X', 'any'), Y(), COLOR, ORDER, NR] },
  { id: 'histogram', label: 'Histogram', file: 'figure', fields: [X('X', 'number'), COLOR] },
  { id: 'scatter', label: 'Scatter', file: 'figure', fields: [X('X', 'number'), Y(), COLOR] },
  { id: 'bubble', label: 'Bubble (sized by n)', file: 'figure', fields: [X('X', 'number', { prefer: /year/i }), Y(), { key: 'size', head: 'Size', type: 'number', prefer: [/randomi[sz]ed, count|patients, count/i, /randomi[sz]ed|patients|^n$/i] }, COLOR] },
  { id: 'trend', label: 'Trend by year', file: 'figure', fields: [X('Year', 'number', { prefer: /year/i }), COLOR] },
  { id: 'bar', label: 'Bar', file: 'figure', fields: [X('X', 'any'), Y({ none: 'Count' }), COLOR, SHOW, ORDER, NR] },
  { id: 'stacked', label: 'Stacked bar', file: 'figure', fields: [X('X', 'any'), { ...COLOR, none: undefined }, SHOW, ORDER, NR] },
  { id: 'dot', label: 'Dot', file: 'figure', fields: [X('X', 'any'), Y(), COLOR] },
];
export const kindOf = id => (typeof id === 'object' && id ? id : KINDS.find(k => k.id === id) || KINDS.find(k => k.id === 'bar'));
/** A field the reader picks a choice in, not a column: its choices fixed (`choices`) or read from the table and the picks so far (`choicesOf`). */
export const isChoice = f => !!(f.choices || f.choicesOf);
export const choicesOf = (f, table, picks) => (f.choicesOf ? f.choicesOf(table, picks) : f.choices);
/**
 * A kind the app adds (views/figure-compare.mjs: Compare groups, whose tests the summary page does not run, its rule being that nothing is
 * fitted again there): `kind` as KINDS holds them, `build(table, rows, choice, C)` answering as BUILD's do. The page never calls it.
 */
export function addKind(kind, build) { if (!KINDS.some(k => k.id === kind.id)) KINDS.push(kind); BUILD[kind.id] = build; }
// the six of the first Make a chart, drawn by its own model (./results-chart-data.mjs)
const CHARTED = new Set(CHART_TYPES.map(([id]) => id));

/** Columns of a table a field can take. */
export const columnsFor = (table, f) => table.columns.filter(c => (f.type === 'any' || c.type === f.type) && (!f.accepts || f.accepts(c,table)));
const goodText = (table, c) => { const n = categories(table, c.id).length; return n >= 2 && n <= CODED_MAX; };

/**
 * The choice of each field, kept where it still fits and otherwise defaulted: `cfg` maps a field's key to a column label (or a choice's
 * value); answers a new object of the same shape. A required field takes the column its `prefer` names, else the first of its type that no
 * other field took (a text field one of 2 to 30 categories). A choice read from the data (Compare groups' Test) is settled against `kept`,
 * the rows the figure takes (Only where, Is, Filter rows), as its select offers it; the columns are settled against every row.
 */
export function settle(table, kindId, cfg = {}, kept = table) {
  const kind = kindOf(kindId), out = {}, used = new Set();
  for (const f of kind.fields) {
    if (isChoice(f)) { const list = choicesOf(f, kept, out); out[f.key] = list.some(([v]) => v === cfg[f.key]) ? cfg[f.key] : list[0]?.[0] ?? ''; continue; }
    const list = columnsFor(table, f), has = list.find(c => c.label === cfg[f.key] && !used.has(c.label));
    // an optional field the reader left empty stays empty; one not chosen yet (or whose column went) takes the column it prefers
    if (has || (cfg[f.key] === '' && f.none !== undefined)) { out[f.key] = has?.label || ''; if (has) used.add(has.label); continue; }
    // a text column of 2 to 30 values for a text field, and for a field of any type marked `coded` (Compare groups' Compared by)
    const free = list.filter(c => !used.has(c.label)), ok = c => (f.type !== 'text' && !(f.coded && c.type === 'text')) || goodText(table, c);
    // a preference is a pattern of the label, or a test of the column (Compare groups: a number, a coded text)
    const pick = [].concat(f.prefer || []).map(re => free.find(c => (typeof re === 'function' ? re(c) : re.test(c.label)) && ok(c))).find(Boolean) || (f.none === undefined && !f.strict ? free.find(ok) || free[0] : null);
    out[f.key] = pick?.label || '';
    if (pick) used.add(pick.label);
  }
  return out;
}

// ---- models ---------------------------------------------------------------------------------------------------------------------------
const colsOf = head => head.map(([label, type], i) => ({ id: `k${i}`, label, type }));
/** A table model the writers and the page take: `head` [[label, type]], `rows` of raw values, `refs` the studies of each row. */
export function tableModel({ title, head, rows, refs, notes, source, kind = 'table', chart = null, specChart = null }) {
  const columns = colsOf(head);
  return {
    spec: { id: 'figure', title, kind, ...(specChart ? { chart: specChart } : {}) },
    result: { columns, rows, refs, total: rows.length, notes: [] },
    columns: columns.map((c, i) => ({ i, label: c.label, type: c.type })),
    groups: [{ label: '', rows, refs, cells: rows.map(r => r.map(v => (typeof v === 'number' ? fmt(v) : Array.isArray(v) ? v.join('; ') : str(v)))) }],
    grouped: false, notes, source, ...(chart ? { chart } : {}),
  };
}
const studiesOf = rows => [...new Set(rows.map(r => r.study).filter(Boolean))];
const say = (rows, unit, left, what) => `${plural(rows.length - left, unit)} of ${rows.length} ${left ? `drawn; ${plural(left, unit)} without ${what} left out.` : 'drawn.'}`;

/**
 * The GraphPad grid: rows (under their parent), columns (under theirs), a cell's count of studies, sum of a value, n / k or median, totals
 * (and subtotals of each group) at the ends; Show cuts rows and columns to their most held, the rest one All others.
 */
function grid(table, rows, ch, C) {
  const R = C(ch.rows), K = C(ch.cols), G = C(ch.parent), H = C(ch.colParent), V = C(ch.value), mode = ch.cell || 'count';
  if (!R || !K) return { error: 'A grid needs a text field for its rows and one for its columns' };
  if (mode !== 'count' && !V) return { error: `${mode === 'median' ? 'A median' : 'A sum'} needs a number for Value` };
  const kNoun = units(table.unit), nNoun = V ? lower(V.label.replace(/,?\s*(?:count\s*)?\(n\)$|,\s*count$/i, '')) : '';   // "randomized" for "Randomized, count (n)"
  const ay = axisOf(R, rows, ch), ax = axisOf(K, rows, ch);
  const cells = new Map(), vals = [], refs = [], result = [];
  // a study coded in two rows and two parents ("Pain; Movement disorder" with "Migraine; Tremor") pairs them in order; else the first parent
  const paired = (own, parents, map) => own.map((v, j) => [map(v), parents.length === own.length ? parents[j] : parents[0]]).filter(([v]) => v != null);
  rows.forEach((r, i) => {
    const gs = G ? catsOf(G, r.cells[G.id]) : [''], hs = H ? catsOf(H, r.cells[H.id]) : [''];
    const ys = paired(catsOf(R, r.cells[R.id]), gs, ay.map), xs = paired(catsOf(K, r.cells[K.id]), hs, ax.map);
    const v = V ? r.cells[V.id] : null;
    vals[i] = mode === 'count' ? null : v; refs[i] = r.study ? [r.study] : [];
    result.push([r.label, ys.map(([y]) => y), xs.map(([x]) => x), ...(G ? [gs] : []), ...(H ? [hs] : []), ...(V ? [v] : [])]);
    for (const [y, g] of ys) for (const [x, h] of xs) {
      const key = `${g}\u0000${y}\u0000${h}\u0000${x}`;
      if (!cells.has(key)) cells.set(key, { x, y, yg: g, xg: h, k: 0, n: 0, known: 0, left: 0, rows: [], row: i, value: 0, got: [] });
      const c = cells.get(key); if (c.rows.includes(i)) continue;
      c.rows.push(i); c.k++; c.value = c.k;
      if (v != null && mode !== 'count') { c.got.push(v); c.n += v; c.known++; }
    }
  });
  if (!cells.size) return { error: `No ${table.unit} has both a ${lower(R.label)} and a ${lower(K.label)}` };
  for (const c of cells.values()) { if (mode === 'median' && c.got.length) c.n = median(c.got); delete c.got; }
  const gridOpts = { cell: mode === 'count' ? 'count' : mode === 'both' ? 'both' : 'value', stat: mode === 'median' ? 'median' : 'sum', totals: ch.totals !== 'none', subtotals: ch.totals === 'sub',
    sort: ch.order === 'label' ? 'label' : 'count', log: ch.scale === 'log', ramp: 'blue', kNoun, nNoun, labels: {}, order: [], xHead: H ? `${K.label} by ${lower(H.label)}` : K.label, yHead: R.label, yGroupHead: G?.label || '',
    scale: mode === 'median' ? `Median ${nNoun} (${ch.scale === 'log' ? 'log' : 'linear'} scale)` : '' };
  const head = [['Label', 'text'], [R.label, 'text'], [K.label, 'text'], ...(G ? [[G.label, 'text']] : []), ...(H ? [[H.label, 'text']] : []), ...(V ? [[V.label, 'number']] : [])];
  const title = `${mode === 'count' ? kNoun.charAt(0).toUpperCase() + kNoun.slice(1) : mode === 'median' ? `Median ${nNoun}` : V.label} by ${lower(R.label)} and ${lower(K.label)}`;
  // what Show and Not reported left out, said under the grid, so its totals read as what is drawn
  const cut = [...cutNotes(ay, R.label, table.unit), ...cutNotes(ax, K.label, table.unit)];
  const m = tableModel({ title, head, rows: result, refs, notes: [mode === 'count' ? `Each cell counts the ${kNoun} of one row and column; a study coded in several is counted in each, and once in a total.` : mode === 'median' ? `Each cell is the median ${nNoun} of its ${kNoun}.` : `Each cell sums the ${nNoun} its ${kNoun} report, each as given: a group of reports that share patients is summed as often as it is reported.`, ...cut, table.note, POOL_NOTE].filter(Boolean),
    source: `${table.label}, ${plural(rows.length, table.unit)}`, kind: 'chart', specChart: { type: 'heat', x: K.label, y: R.label }, chart: { type: 'heat', cells: [...cells.values()], vals, left: [], grid: gridOpts, dropped: [] } });
  // the cells as a table, for the CSV and Excel files: a row a cell, with its count and its value
  const cellRows = [...cells.values()].map(c => [...(G ? [c.yg] : []), c.y, ...(H ? [c.xg] : []), c.x, c.k, ...(mode === 'count' ? [] : [c.known ? c.n : null])]);
  const cellHead = [...(G ? [[G.label, 'text']] : []), [R.label, 'text'], ...(H ? [[H.label, 'text']] : []), [K.label, 'text'], [`Number of ${kNoun}`, 'number'], ...(mode === 'count' ? [] : [[mode === 'median' ? `Median ${nNoun}` : `Sum of ${nNoun}`, 'number']])];
  const cellCols = colsOf(cellHead);
  m.columns = cellCols.map((c, i) => ({ i, label: c.label, type: c.type }));
  m.groups = [{ label: '', rows: cellRows, refs: [...cells.values()].map(c => studiesOf(c.rows.map(i => rows[i]))), cells: cellRows.map(r => r.map(v => (typeof v === 'number' ? fmt(v) : str(v)))) }];
  const drawn = [...new Set([...cells.values()].flatMap(c => c.rows))].map(i => rows[i]), studies = studiesOf(drawn);
  return { m, press: m, summary: `${plural(cells.size, 'cell')} from ${plural(studies.length || drawn.length, studies.length ? 'study' : table.unit)}.`, wide: { rows: ay, cols: ax } };
}

/** A cross-table: a row a category of Rows, a column a category of Columns, each cell its count (and percent), totals at the ends. */
function crosstab(table, rows, ch, C) {
  const R = C(ch.rows), K = C(ch.cols);
  if (!R || !K) return { error: 'A cross-table needs a field for its rows and one for its columns' };
  const at = new Map(), rowT = new Map(), colT = new Map(), all = new Set(), ay = axisOf(R, rows, ch), ax = axisOf(K, rows, ch), totals = ch.totals !== 'none';
  const put = (map, k, i) => { if (!map.has(k)) map.set(k, new Set()); map.get(k).add(i); };
  rows.forEach((r, i) => { const ys = ay.of(r), xs = ax.of(r); if (!ys.length || !xs.length) return; all.add(i);
    for (const y of ys) { put(rowT, y, i); for (const x of xs) put(at, `${y}\u0000${x}`, i); } for (const x of xs) put(colT, x, i); });
  if (!all.size) return { error: `No ${table.unit} has both a ${lower(R.label)} and a ${lower(K.label)}` };
  const ys = catOrder([...rowT.keys()], ch.order, y => rowT.get(y).size), xs = catOrder([...colT.keys()], ch.order, x => colT.get(x).size), unit = units(table.unit);
  const pctOf = (n, y, x) => (ch.pct === 'row' ? rowT.get(y).size : ch.pct === 'col' ? colT.get(x).size : 0);
  const shown = (set, base) => { const n = set?.size || 0; return base && ch.pct !== 'none' ? `${n} (${Math.round((100 * n) / base)}%)` : String(n); };
  const head = [[R.label, 'text'], ...xs.map(x => [x, 'text']), ...(totals ? [['Total', 'text']] : [])];
  const result = [], refs = [], marks = [];
  for (const y of ys) {
    const line = [y], mk = [];
    for (const x of xs) { const s = at.get(`${y}\u0000${x}`); line.push(shown(s, pctOf(s?.size, y, x))); mk.push(s ? [...s] : []); }
    if (totals) { line.push(shown(rowT.get(y), ch.pct === 'col' ? all.size : 0)); mk.push([...rowT.get(y)]); }
    result.push(line); refs.push(studiesOf([...rowT.get(y)].map(i => rows[i]))); marks.push(mk);
  }
  if (totals) {
    result.push(['Total', ...xs.map(x => shown(colT.get(x), ch.pct === 'row' ? all.size : 0)), String(all.size)]);
    refs.push(studiesOf([...all].map(i => rows[i]))); marks.push([...xs.map(x => [...colT.get(x)]), [...all]]);
  }
  const pctWord = ch.pct === 'row' ? 'percent of the row' : ch.pct === 'col' ? 'percent of the column' : '';
  const notes = [`Each cell counts ${unit}${pctWord ? `, with its ${pctWord}` : ''}; a ${table.unit} coded in several categories is counted in each, and once in a total.`, ...cutNotes(ay, R.label, table.unit), ...cutNotes(ax, K.label, table.unit), table.note, POOL_NOTE].filter(Boolean);
  const m = tableModel({ title: `${unit.charAt(0).toUpperCase() + unit.slice(1)} by ${lower(R.label)} and ${lower(K.label)}`, head, rows: result, refs, notes, source: `${table.label}, ${plural(rows.length, table.unit)}` });
  const html = htmlTable(head, result, marks, (y, j) => `${result[y][0]}, ${j < xs.length ? xs[j] : 'all'}`, { total: totals });
  return { m, press: pressModel(rows), html, summary: `${plural(ys.length, 'row')} by ${plural(xs.length, 'column')}, from ${plural(all.size, table.unit)}.`, wide: { rows: ay, cols: ax } };
}

/** A group's k, n (the sum of a count, where one is chosen), median (IQR) and range of a number. */
function summary(table, rows, ch, C) {
  const Gc = C(ch.group), V = C(ch.value), S = C(ch.sum);
  if (!Gc || !V) return { error: 'A summary by group needs a text field for Group and a number for Value' };
  const by = new Map(), ag = axisOf(Gc, rows, { nr: ch.nr }), kept = [];
  rows.forEach((r, i) => { const gs = ag.of(r); if (gs.length) kept.push(i); for (const g of gs) { if (!by.has(g)) by.set(g, []); by.get(g).push(i); } });
  if (!by.size) return { error: `No ${table.unit} has a ${lower(Gc.label)}` };
  const groups = catOrder([...by.keys()], ch.order, g => by.get(g).length);
  const unit = units(table.unit), kHead = `k (${unit})`;
  const head = [[Gc.label, 'text'], [kHead, 'number'], ...(S ? [[`n (${lower(S.label)})`, 'number']] : []), [`${V.label}, median (IQR)`, 'text'], ['Range', 'text'], [`With a ${lower(V.label)}`, 'number']];
  const line = (label, idx) => {
    const vs = idx.map(i => rows[i].cells[V.id]).filter(v => v != null), q = quartiles(vs), ns = S ? idx.map(i => rows[i].cells[S.id]).filter(v => v != null) : [];
    return [label, idx.length, ...(S ? [ns.length ? ns.reduce((a, b) => a + b, 0) : null] : []), q ? `${fmt(q.med)} (${fmt(q.q1)} to ${fmt(q.q3)})` : 'NR', q ? `${fmt(q.lo)} to ${fmt(q.hi)}` : 'NR', vs.length];
  };
  const result = groups.map(g => line(g, by.get(g))), allIdx = kept;
  result.push(line('All', allIdx));
  const marks = [...groups.map(g => head.slice(1).map(() => by.get(g))), head.slice(1).map(() => allIdx)];
  const refs = [...groups.map(g => studiesOf(by.get(g).map(i => rows[i]))), studiesOf(kept.map(i => rows[i]))];
  const notes = [`k counts the ${unit} of a group; a ${table.unit} in several groups is counted in each, and once in All.${S ? ` n sums their ${lower(S.label)} as each reports it.` : ''} IQR: the first to the third quartile.`, ...cutNotes(ag, Gc.label, table.unit), table.note, POOL_NOTE].filter(Boolean);
  const m = tableModel({ title: `${V.label} by ${lower(Gc.label)}`, head, rows: result, refs, notes, source: `${table.label}, ${plural(rows.length, table.unit)}` });
  const html = htmlTable(head, result, marks, (y, j) => `${result[y][0]}, ${head[j + 1][0]}`);
  return { m, press: pressModel(rows), html, summary: `${plural(groups.length, 'group')} from ${plural(kept.length, table.unit)}.` };
}
/** The model a table's cells press through: their data-rows are the source rows, each one study. */
const pressModel = rows => ({ result: { columns: [], rows: rows.map(() => []), refs: rows.map(r => (r.study ? [r.study] : [])) }, chart: { type: 'table' } });
/** A table's HTML: the first column a row head, every other cell a mark naming its source rows (data-rows), so hover and press reach them. */
function htmlTable(head, rows, marks, labelOf, { total = true } = {}) {
  const th = head.map(([l], j) => `<th${j ? ' class="num"' : ''}>${esc(l)}</th>`).join('');
  const tr = rows.map((r, y) => `<tr${total && y === rows.length - 1 ? ' class="out-total"' : ''}>${r.map((v, j) => {
    if (!j) return `<th scope="row">${esc(v)}</th>`;
    const ids = marks[y]?.[j - 1] || [], shown = v == null ? '' : typeof v === 'number' ? fmt(v) : str(v);
    return ids.length ? `<td class="num" data-rows="${ids.join(' ')}" data-chart-mark="${esc(labelOf(y, j - 1))}" data-chart-value="${esc(shown)}">${esc(shown)}</td>` : `<td class="num">${esc(shown)}</td>`;
  }).join('')}</tr>`).join('');
  return `<table class="out-table rv-figure-table"><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table>`;
}

/** Each row's estimate with its interval, a line a row, under its group; no pooled row. */
export function buildEstimate(table, rows, ch, C) {
  const V = C(ch.value), L = C(ch.lo), H = C(ch.hi), Gc = C(ch.group);
  if (!V || !L || !H) return { error: 'An estimate and interval needs three numbers: the estimate, its lower and its upper limit' };
  const all = rows.filter(r => r.cells[V.id] != null && r.cells[L.id] != null && r.cells[H.id] != null);
  if (!all.length) return { error: `No ${table.unit} has an estimate with both limits` };
  // an estimate lies within its own limits, the lower below the upper: a row that does not is not an estimate and its interval (the
  // owner, 19 Nov 2026: Sham phase weeks drawn against the change's confidence limits). Most rows outside: the three columns are not
  // one quantity, and the estimate the limits name ("Change 95% CI, lower" → "Change mean") is offered
  const tol = (a, b) => 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
  const inside = r => { const v = r.cells[V.id], lo = r.cells[L.id], hi = r.cells[H.id]; return lo <= hi + tol(lo, hi) && v >= lo - tol(v, lo) && v <= hi + tol(v, hi); };
  const ok = all.filter(inside), out = all.length - ok.length;
  if (ok.length < all.length / 2) {
    const stem = s => lower(String(s).replace(/,?\s*(?:95%\s*)?(?:ci|confidence interval|interval)?,?\s*(?:lower|upper|low|high|lo|hi)(?:\s*limit)?$/i, '').trim());
    const st = stem(L.label), twin = st && st === stem(H.label) ? table.columns.find(c => c.type === 'number' && c.id !== L.id && c.id !== H.id && lower(c.label).startsWith(st.split(/\s+/)[0]) && !/\bsd\b|\bse\b|iqr|range|lower|upper|\bci\b|interval/i.test(c.label) && rows.some(r => r.cells[c.id] != null)) : null;
    return { error: `${V.label} lies outside ${L.label} to ${H.label} in ${out} of ${plural(all.length, table.unit)}: an estimate and its limits are one quantity${twin ? `; those limits go with ${twin.label}` : ''}` };
  }
  const gOf = r => (Gc ? catsOf(Gc, r.cells[Gc.id])[0] : null), log = ch.axis === 'log';
  if (log && ok.some(r => !(r.cells[V.id] > 0 && r.cells[L.id] > 0 && r.cells[H.id] > 0))) return { error: 'A log axis needs every estimate and limit above 0 (a ratio): choose Linear' };
  // a row coded in several groups is drawn once, under its first, and the note says how many
  const several = Gc ? ok.filter(r => catsOf(Gc, r.cells[Gc.id]).length > 1).length : 0;
  const order = Gc ? catOrder(ok.map(gOf)) : [null];
  const list = order.flatMap(g => ok.filter(r => gOf(r) === g));
  const result = list.map(r => [r.label, r.cells[V.id], r.cells[L.id], r.cells[H.id], ...(Gc ? [gOf(r)] : [])]), refs = list.map(r => (r.study ? [r.study] : []));
  const chartRows = list.map((r, i) => ({ row: i, label: r.label, value: r.cells[V.id], lo: r.cells[L.id], hi: r.cells[H.id], group: gOf(r), ...(r.study ? { study: r.study } : {}) }));
  const head = [['Label', 'text'], [V.label, 'number'], [L.label, 'number'], [H.label, 'number'], ...(Gc ? [[Gc.label, 'text']] : [])];
  const m = tableModel({ title: `${V.label}${Gc ? ` by ${lower(Gc.label)}` : ''}`, head, rows: result, refs, kind: 'chart',
    notes: ['Each line is one row’s own estimate and interval, as the page holds them; no row is pooled here.', several ? `${plural(several, table.unit)} in several ${lower(Gc.label)} groups drawn once, under the first.` : '', table.note, POOL_NOTE].filter(Boolean),
    source: `${table.label}, ${plural(rows.length, table.unit)}`, specChart: { type: 'forest', x: 'Label', y: V.label, lo: L.label, hi: H.label, xLabel: V.label, log, ref: log ? 1 : 0 },
    chart: { type: 'forest', rows: chartRows, dropped: [], droppedNote: '', units: chartRows.length } });
  if (Gc) { m.grouped = true; m.spec.groupRowsBy = Gc.label; }
  // the lines drawn: a row outside its limits is not one of them
  return { m, press: m, summary: `${plural(ok.length, table.unit)} of ${rows.length} drawn${rows.length > all.length ? `; ${plural(rows.length - all.length, table.unit)} without an estimate and both limits left out` : ''}${out ? `; ${out} with the estimate outside its limits left out` : ''}.` };
}

/** A box a group: its quartiles, whiskers to the range, each value a dot. */
function box(table, rows, ch, C) {
  const Gc = C(ch.group), V = C(ch.value);
  if (!V) return { error: 'A box plot needs a number for Value' };
  const by = new Map(), ag = Gc ? axisOf(Gc, rows, { nr: ch.nr }) : null; let left = 0;
  // the rows placed in a box (one whose group is left out, Not reported, is not), and those placed in more than one
  let placed = 0, twice = 0;
  rows.forEach((r, i) => { const v = r.cells[V.id]; if (v == null) { left++; return; } const gs = Gc ? ag.of(r) : [V.label]; if (gs.length) placed++; if (gs.length > 1) twice++; for (const g of gs) { if (!by.has(g)) by.set(g, []); by.get(g).push(i); } });
  if (!by.size) return { error: `No ${table.unit} has a ${lower(V.label)}` };
  // Largest first: by the median
  const groups = catOrder([...by.keys()], ch.order, g => quartiles(by.get(g).map(i => rows[i].cells[V.id])).med);
  const result = rows.map(r => [r.label, r.cells[V.id], ...(Gc ? [str(r.cells[Gc.id])] : [])]), refs = rows.map(r => (r.study ? [r.study] : []));
  const boxes = groups.map(g => { const idx = by.get(g), q = quartiles(idx.map(i => rows[i].cells[V.id]));
    return { label: g, values: idx.map(i => rows[i].cells[V.id]), rows: idx, ...q, said: `median ${fmt(q.med)} (IQR ${fmt(q.q1)} to ${fmt(q.q3)}), range ${fmt(q.lo)} to ${fmt(q.hi)}, ${plural(idx.length, table.unit)}` }; });
  const head = [['Label', 'text'], [V.label, 'number'], ...(Gc ? [[Gc.label, 'text']] : [])];
  const m = tableModel({ title: `${V.label}${Gc ? ` by ${lower(Gc.label)}` : ''}`, head, rows: result, refs, kind: 'chart',
    notes: ['The box runs from the first to the third quartile (R\'s default, type 7), the heavier line is the median, the whiskers reach the smallest and largest value; each dot is one value.', ...(twice ? [`${plural(twice, table.unit)} in more than one ${lower(Gc.label)} counted in each.`] : []), ...(ag ? cutNotes(ag, Gc.label, table.unit) : []), table.note, POOL_NOTE].filter(Boolean),
    source: `${table.label}, ${plural(rows.length, table.unit)}`, specChart: { type: 'box', x: Gc?.label || 'Label', y: V.label, xLabel: V.label }, chart: { type: 'box', rows: boxes, dropped: [], units: boxes.length } });
  const notIn = rows.length - left - placed;   // a value whose group is left out
  return { m, press: m, summary: `${plural(placed, table.unit)} of ${rows.length} drawn${left ? `; ${plural(left, table.unit)} without a ${lower(V.label)} left out` : ''}${notIn ? `; ${plural(notIn, table.unit)} of a ${lower(Gc.label)} left out` : ''}. Medians: ${boxes.map(b => `${b.label} ${fmt(b.med)}`).slice(0, 8).join(', ')}${boxes.length > 8 ? ', …' : ''}.` };
}

/** A point a row at two numbers, its area in proportion to a third (a study's n; lib/charts.mjs scatterChart), colored by a field. */
function bubble(table, rows, ch, C) {
  const A = C(ch.x), B = C(ch.y), Sz = C(ch.size), Cl = C(ch.color);
  if (!A || !B || !Sz) return { error: 'A bubble plot needs a number for X, one for Y and one for Size' };
  const ok = rows.filter(r => r.cells[A.id] != null && r.cells[B.id] != null && r.cells[Sz.id] != null);
  if (!ok.length) return { error: `No ${table.unit} has all three numbers` };
  const gOf = r => groupName(r.cells[Cl?.id]);
  const result = ok.map(r => [r.label, r.cells[A.id], r.cells[B.id], r.cells[Sz.id], ...(Cl ? [gOf(r)] : [])]), refs = ok.map(r => (r.study ? [r.study] : []));
  const chartRows = ok.map((r, i) => ({ row: i, label: r.label, x: r.cells[A.id], y: r.cells[B.id], value: r.cells[B.id], weightPct: Math.max(0, r.cells[Sz.id]), ...(Cl ? { series: gOf(r) } : {}) }));
  const head = [['Label', 'text'], [A.label, 'number'], [B.label, 'number'], [Sz.label, 'number'], ...(Cl ? [[Cl.label, 'text']] : [])];
  const m = tableModel({ title: `${B.label} against ${lower(A.label)}, sized by ${lower(Sz.label)}`, head, rows: result, refs, kind: 'chart',
    notes: [`A point's area is in proportion to its ${lower(Sz.label)}; the largest is drawn full size.`, table.note, POOL_NOTE].filter(Boolean),
    source: `${table.label}, ${plural(rows.length, table.unit)}`, specChart: { type: 'scatter', x: A.label, y: B.label, xLabel: A.label, yLabel: B.label },
    chart: { type: 'scatter', rows: chartRows, fit: [], dropped: [], droppedNote: '', units: chartRows.length } });
  return { m, press: m, summary: say(rows, table.unit, rows.length - ok.length, 'all three numbers') };
}

/** The rows counted by year, every year from the first to the last (a year with none drawn at 0), stacked by a field. */
function trend(table, rows, ch, C) {
  const Yr = C(ch.x), Cl = C(ch.color);
  if (!Yr) return { error: 'A trend needs a number for Year' };
  const ok = rows.filter(r => Number.isFinite(r.cells[Yr.id]));
  if (!ok.length) return { error: `No ${table.unit} has a ${lower(Yr.label)}` };
  const ys = ok.map(r => Math.round(r.cells[Yr.id])), lo = Math.min(...ys), hi = Math.max(...ys);
  if (hi - lo > 200) return { error: `${Yr.label} spans ${hi - lo} units: choose a year` };
  const series = Cl ? catOrder(ok.flatMap(r => catsOf(Cl, r.cells[Cl.id]))) : [null];
  const result = [], refs = [], chartRows = [];
  for (let y = lo; y <= hi; y++) for (const s of series) {
    const these = ok.filter(r => Math.round(r.cells[Yr.id]) === y && (s == null || catsOf(Cl, r.cells[Cl.id]).includes(s)));
    // a color with none this year is not drawn, but a year with none at all is, at 0 under the first, so no year goes missing
    if (s != null && !these.length && !(s === series[0] && !ok.some(r => Math.round(r.cells[Yr.id]) === y))) continue;
    const i = result.length; result.push([String(y), these.length, ...(Cl ? [s] : [])]); refs.push(studiesOf(these));
    chartRows.push({ row: i, label: String(y), value: these.length, ...(Cl ? { series: s } : {}) });
  }
  const unit = units(table.unit), head = [[Yr.label, 'text'], [`Number of ${unit}`, 'number'], ...(Cl ? [[Cl.label, 'text']] : [])];
  const m = tableModel({ title: `${unit.charAt(0).toUpperCase() + unit.slice(1)} by ${lower(Yr.label)}${Cl ? ` and ${lower(Cl.label)}` : ''}`, head, rows: result, refs, kind: 'chart',
    notes: [Cl && ok.some(r => catsOf(Cl, r.cells[Cl.id]).length > 1) ? `${plural(ok.filter(r => catsOf(Cl, r.cells[Cl.id]).length > 1).length, table.unit)} in more than one ${lower(Cl.label)} counted in each.` : '', table.note, POOL_NOTE].filter(Boolean), source: `${table.label}, ${plural(rows.length, table.unit)}`,
    specChart: { type: Cl ? 'stacked' : 'column', x: Yr.label, y: `Number of ${unit}`, xLabel: Cl ? `Number of ${unit}` : Yr.label, yLabel: `Number of ${unit}` },
    chart: { type: Cl ? 'stacked' : 'column', rows: chartRows, dropped: [], droppedNote: '', units: hi - lo + 1 } });
  return { m, press: m, summary: `${say(rows, table.unit, rows.length - ok.length, `a ${lower(Yr.label)}`)} ${lo} to ${hi}.` };
}

// A mixed table can contain identifiers, numbers, free text and coded missing values.
function dataSummary(table, rows, ch, C, missing) {
  const cols = missing ? table.columns : [C(ch.value)].filter(Boolean);
  if (!cols.length) return { error: 'Choose a numeric variable' };
  const head = [['Variable', 'text'], ['Reported', 'number'], ['Missing', 'number'], ...(missing ? [['Missing (%)', 'number']] : [['Mean', 'number'], ['Sample SD', 'number'], ['Median', 'number'], ['Q1', 'number'], ['Q3', 'number'], ['Minimum', 'number'], ['Maximum', 'number']])];
  const result = [], refs = [], marks = [];
  for (const c of cols) {
    const yes = [], no = [], xs = [];
    rows.forEach((r, i) => {
      const v = r.cells[c.id];
      const reported = c.type === 'number' ? Number.isFinite(v) : !!str(v) && !/^(?:nr|na|n\/a|not reported)$/i.test(str(v));
      (reported ? yes : no).push(i);
      if (reported && !missing) xs.push(v);
    });
    const values = [c.label, yes.length, no.length];
    if (missing) values.push(100 * no.length / rows.length);
    else {
      const q = quartiles(xs), mean = xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
      const sd = xs.length > 1 ? Math.sqrt(xs.reduce((sum, v) => sum + (v - mean) ** 2, 0) / (xs.length - 1)) : null;
      values.push(mean, sd, q?.med ?? null, q?.q1 ?? null, q?.q3 ?? null, q?.lo ?? null, q?.hi ?? null);
    }
    result.push(values); marks.push([yes, no, ...values.slice(3).map(() => missing ? no : yes)]);
    refs.push(studiesOf(rows));
  }
  const title = missing ? 'Missing data by variable' : 'Descriptive statistics';
  const notes = [missing ? 'Percent missing uses all filtered rows as the denominator.' : 'Each reported value has equal weight. Sample SD requires at least two values.', table.note, POOL_NOTE].filter(Boolean);
  const m = tableModel({ title, head, rows: result, refs, notes, source: table.label });
  return { m, press: pressModel(rows), html: htmlTable(head, result, marks, (i, j) => `${result[i][0]}, ${head[j + 1][0]}`, { total: false }), summary: `${plural(rows.length, table.unit)}, ${plural(cols.length, 'variable')}.` };
}

function frequencies(table, rows, ch, C, pie) {
  const column = C(ch.x);
  if (!column) return { error: 'Choose a category' };
  const axis = axisOf(column, rows, { nr: ch.nr }), groups = new Map(), included = [];
  for (const [i, row] of rows.entries()) {
    const levels = [...new Set(axis.of(row))];
    if (!levels.length) continue;
    if (pie && levels.length !== 1) return { error: 'A pie needs one category per row. Use a frequency table for overlapping categories.' };
    included.push(i);
    for (const level of levels) {
      if (!groups.has(level)) groups.set(level, []);
      groups.get(level).push(i);
    }
  }
  if (!included.length) return { error: 'No rows have a category' };
  let entries = catOrder([...groups.keys()], pie ? 'count' : ch.order, k => groups.get(k).length).map(k => [k, groups.get(k)]);
  if (pie && entries.length > 5) {
    const rest = entries.slice(4);
    entries = [...entries.slice(0, 4), [`Other (${rest.length} categories combined)`, rest.flatMap(([, indices]) => indices)]];
  }
  const title = `${column.label} frequencies`, head = [[column.label, 'text'], ['Count', 'number'], ['Percent of rows', 'number']];
  const values = entries.map(([name, ids]) => [name, ids.length, 100 * ids.length / included.length]);
  const refs = entries.map(([, ids]) => studiesOf(ids.map(i => rows[i])));
  const chart = pie ? { type: 'pie', rows: values.map(([label, value], row) => ({ label, value, row })), dropped: [], droppedNote: '', units: entries.length } : null;
  const m = tableModel({ title, head, rows: values, refs, source: table.label, notes: [`Percentages use the ${plural(included.length, table.unit)} counted.${pie ? '' : ' A row with several categories contributes to each.'}`, POOL_NOTE],
    kind: pie ? 'chart' : 'table', chart, specChart: pie ? { type: 'pie', x: column.label, y: 'Count' } : null });
  return { m, press: pie ? m : pressModel(rows), html: pie ? null : htmlTable(head, values, entries.map(([, ids]) => [ids, ids]), i => values[i][0], { total: false }), summary: `${plural(included.length, table.unit)} in ${plural(groups.size, 'category')}.` };
}

function violin(table, rows, ch, C) {
  const r = box(table, rows, ch, C);
  if (r.m) {
    r.m.chart.type = r.m.spec.chart.type = 'violin';
    r.m.notes[0] = 'Gaussian kernel density within the observed range, scaled to equal peak width per group. The line marks the median. Constant groups appear as a single mark.';
  }
  return r;
}
function trajectory(table, rows, ch, C) {
  const id = C(ch.participant), x = C(ch.x), y = C(ch.y);
  if (!id || !x || !y) return { error: 'Choose participant, observation time and outcome columns' };
  const groups = new Map(), data = [], refs = [];
  for (const r of rows) {
    const person = str(r.cells[id.id]), time = r.cells[x.id], value = r.cells[y.id];
    if (!person.trim() || !Number.isFinite(time) || !Number.isFinite(value)) continue;
    if (!groups.has(person)) groups.set(person, new Map());
    const series = groups.get(person);
    if (series.has(time)) return { error: `Participant ${person} has multiple observations at time ${time}. Choose a filter or a more precise time column.` };
    series.set(time, { time, value, row: data.length });
    data.push([person, time, value]); refs.push(r.study ? [r.study] : []);
  }
  if (!data.length) return { error: 'No row has a participant, a time and a numeric outcome' };
  const paths = [...groups].map(([label, points]) => ({ label, points: [...points.values()].sort((a,b) => a.time-b.time) }));
  const summary = `${data.length} observations from ${paths.length} participants. ${rows.length - data.length} incomplete rows left out.`;
  const m = tableModel({ title: `${y.label} by ${lower(x.label)}`, head: [[id.label,'text'],[x.label,'number'],[y.label,'number']], rows: data, refs, kind: 'chart', notes: [summary, 'Lines connect consecutive observed visits within each participant.'], source: table.label,
    specChart: { type: 'trajectory', xLabel: x.label, yLabel: y.label }, chart: { type: 'trajectory', rows: paths, units: paths.length, dropped: [] } });
  return { m, press: m, summary };
}
const BUILD = { violin, trajectory, frequency: (t, r, ch, C) => frequencies(t, r, ch, C, false), pie: (t, r, ch, C) => frequencies(t, r, ch, C, true), descriptive: (t, rows, ch, C) => dataSummary(t, rows, ch, C, false), completeness: (t, rows, ch, C) => dataSummary(t, rows, ch, C, true), grid, crosstab, summary, estimate: buildEstimate, box, bubble, trend };

/**
 * The figure or table of kind `kind` from `table`: `choice` maps each field's key to a column id (or a choice's value), with `q` and
 * `where` the rows' filters as ./results-chart-data.mjs filtered takes them.
 */
export function figureOf(table, kind, choice = {}) {
  const k = kindOf(kind), { q = '', where = null } = choice;
  if (k.available && !k.available(table)) return { error: 'The source lacks compatible data for ' + k.label + '.', file: k.file };
  // a figure only of a study's own values (Sham phase weeks) on rows that are parts of studies (outcome entries, arms) takes each study
  // once: the value is repeated on each of its rows, and a box, a histogram or a total of the repeats counts a study as often as it has
  // rows (the owner, 19 Nov 2026, a forest of 14 outcome entries of 4 trials). A figure that also uses a column of the rows keeps them
  const used = k.fields.filter(f => !isChoice(f) && choice[f.key]).map(f => table.columns.find(c => c.id === choice[f.key])).filter(Boolean);
  if (table.unit !== 'study' && used.length && used.every(c => c.level === 'study')) {
    const kept = filtered(table, { q, where }), seen = new Set(), once = kept.filter(r => !r.study || (!seen.has(r.study) && seen.add(r.study)));
    if (once.length < kept.length) {
      const r = figureOf({ ...table, unit: 'study', rows: once }, kind, { ...choice, q: '', where: null }), n = kept.length - once.length;
      const said = ` Each study once: ${used.length === 1 ? `${used[0].label} is a study's own value` : 'these are the study\'s own values'}, repeated on each of its ${units(table.unit)} (${n} repeats left out).`;
      return r.error ? r : { ...r, summary: `${r.summary || ''}${said}` };
    }
  }
  if (CHARTED.has(k.id)) {
    const r = chartModel(table, { type: k.id, x: choice.x || '', y: choice.y || '', color: choice.color || '', q, where, show: choice.show || 'all', order: choice.order || 'label', nr: choice.nr || 'show' });
    return r.m ? { ...r, press: r.m, file: 'figure' } : { error: r.error, file: 'figure' };
  }
  const rows = filtered(table, { q, where });
  if (!rows.length) return { error: `No ${table.unit} matches`, file: k.file };
  const C = id => (id ? table.columns.find(c => c.id === id) || null : null);
  const r = (k.build || BUILD[k.id])(table, rows, choice, C);
  return r.error ? { error: r.error, file: k.file } : { ...r, cat: null, file: k.file };
}
export { NOTE };

/** When reopening a saved recipe, an incompatible field needs an explicit replacement. */
export function savedFieldProblem(kind, table, params) {
  if (kind.available && !kind.available(table)) return 'The saved source lacks compatible data for ' + kind.label + '.';
  const fields = Object.fromEntries(kind.fields.map(f => [f.key, params.get('f.' + f.key) || '']));
  for (const f of kind.fields) {
    const value = fields[f.key];
    if (!value) continue;
    if (isChoice(f)) {
      if (!choicesOf(f, table, fields).some(([id]) => id === value)) return 'The saved figure choice is unavailable: ' + f.head + ' (' + value + ').';
    } else {
      const col = table.columns.find(c => c.label === value);
      if (!col) return 'The saved figure uses a column that is unavailable: ' + value + '.';
      if (f.accepts && !f.accepts(col,table)) return 'The saved figure needs a compatible ' + f.head.toLowerCase() + ' column.';
      if (f.type !== 'any' && f.type !== col.type) return 'The saved figure needs ' + f.type + ' data in ' + value + '.';
    }
  }
  const where = params.get('where');
  return where && !table.columns.some(c => c.label === where) ? 'The saved filter uses a column that is unavailable: ' + where + '.' : '';
}
/** The preview and native export use the same filtered rows, settings and source references. */
export function drawFigureSelection(all, kind, picks, sf, { q = '', where = '', is = '', appearance = null } = {}) {
  const t = sf.active ? { ...all, rows: all.rows.filter(r => r.study && sf.keep([r.study])) } : all;
  const columnId = label => t.columns.find(c => c.label === label)?.id || '';
  const choice = Object.fromEntries(kind.fields.map(f => [f.key, isChoice(f) ? picks[f.key] : columnId(picks[f.key])]));
  const r = t.columns.length ? figureOf(t, kind, { ...choice, q, where: where ? { col: columnId(where), value: is } : null }) : { error: t.note || 'Nothing to draw' };
  if (sf.active) {
    const kept = new Set(t.rows.map(row => row.study)).size;
    const coverage = `Study filters retained ${kept} of ${sf.total} linked ${sf.total === 1 ? 'study' : 'studies'}.`;
    if (r.m) {
      r.summary += ` ${coverage}`;
      r.m.notes.push(`Study filters applied: ${sf.description}.`);
    } else if (!t.rows.length) t.note = `${coverage} Clear filters to see all rows.`;
  }
  if (r.m && appearance) { r.m.spec.appearance = appearance; r.m.semanticPalette = r.cat; }
  return { all, t, kind, r, sf };
}
