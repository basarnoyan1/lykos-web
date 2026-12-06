// Each printed cell of a dataset analysis traces to its rows and its full value (work queue row 91; the owner, 4 Dec 2026: "the tables
// should be referring it and generated out of it"; the format reviewed by the design thread, 5 Dec 2026). A run adds, beside its printed
// `tables` (left as they were, so saved outputs and exports do not move):
//   resultRows  the lib/result-rows.mjs row shape (id, group, term, measure, kind, stats: unrounded numbers), as lib/survival-rows.mjs gives
//   cells       { v: 1,
//                 members: { [row id]: positions in the entry's population.included, or "*" for the whole used population },
//                 subsets: { [row id]: { [stat]: positions } }, only where a statistic counts another set than its row (events of n),
//                 tables:  [per table: per printed row: per column a list of [row id, stat] (one per number the cell prints) or null] }
// A row with no members entry is not traced (a kind not yet covered); the view then falls back to lib/result-sources.mjs. Positions, not
// ids: each id is held once, by the population, whose idKind says whether it names a participant, a row key or only a position. Pure.
import { STATS } from './result-rows.mjs';
import { SURVIVAL_STATS } from './survival-rows.mjs';

export const CELLS_V = 1;
// the statistics this family adds to the registry's (result-rows STATS stays the one every run's columns follow): [label, printed decimals].
// A name two families share means the same thing (n is the survival family's: the patients in the set), so it is defined once.
export const DATASET_STATS = Object.freeze({ mean: ['Mean', 2], sd: ['SD', 2], count: ['Count', 0], percent: ['Percent', 1], missing: ['Missing', 0], smd: ['SMD', 2],
  min: ['Minimum', 2], max: ['Maximum', 2], deviance: ['Deviance', 2], aic: ['AIC', 2], dose: ['Dose', 2], refits: ['Refits', 0],
  ss: ['Sum of squares', 3], ms: ['Mean square', 3], eta2: ['Partial η²', 3], r2: ['R²', 3], expected: ['Expected', 1], residual: ['Residual', 2],
  eigenvalue: ['Eigenvalue', 3], cumulative: ['Cumulative percent', 1], communality: ['Communality', 3], kmo: ['KMO', 3], r: ['Correlation', 3], alpha_drop: ['Alpha if deleted', 3],
  limit: ['Signal threshold', 0], crossings: ['Crossings', 0], with: ['Trials with the characteristic', 0], without: ['Trials without it', 0], cases: ['Cases', 0], cutoff: ['Cutoff', 2], brier: ['Brier score', 4], predicted: ['Mean predicted risk, %', 1],
  model: ['Model net benefit', 4], replicates: ['Replicates', 0], auc: ['AUC', 3], logloss: ['Log loss', 4], cal_int: ['Calibration intercept', 3], cal_slope: ['Calibration slope', 3],
  rmse: ['RMSE', 4], mae: ['MAE', 4], mean_obs: ['Mean observed', 4], mean_pred: ['Mean predicted', 4], all: ['Treat all', 4], none: ['Treat none', 4], centre: ['Centre line', 2], mr: ['Mean moving range', 2], lcl: ['Lower control limit', 2], ucl: ['Upper control limit', 2], value: ['Value', 2] });

/** A statistic's label, from this family, the registry or the survival family; the key itself when none names it. */
export const statLabel = key => (DATASET_STATS[key] || STATS[key] || SURVIVAL_STATS[key] || (/^pc\d+$/.test(key) ? [`${key.toUpperCase()} loading`] : [key]))[0];

const finite = stats => Object.fromEntries(Object.entries(stats).filter(([, v]) => typeof v === 'number' && Number.isFinite(v)));

/**
 * A run's book of rows and cell sources. `row(fields, members, subsets?)` adds a result row (fields: id, group, term, measure, kind, stats)
 * and returns its id; members are positions in the population's included rows, or "*" for all of them; subsets { stat: positions }.
 * `table(i)` starts the sources of printed table i and returns `put(r, k, id, ...stats)`. `done()` gives { resultRows, cells }.
 */
export function cellBook(title = '', section = 'primary') {
  const rows = [], members = {}, subsets = {}, tables = [], seen = new Set();
  return {
    row({ id: id0, group = 'All', term = '', measure = '', kind = 'descriptive', stats = {}, labels = {} }, ids = '*', sets = null) {
      let id = id0;   // a group named as another column (two levels "Overall") keeps its own row
      for (let n = 2; seen.has(id); n++) id = `${id0}#${n}`;
      seen.add(id);
      rows.push({ id, analysis: '', title, section, kind, set: '', group, term, measure, order: rows.length, stats: finite(stats), texts: {}, note: '', text: '', nums: [], labels });
      members[id] = ids === '*' ? '*' : [...ids];
      if (sets && Object.keys(sets).length) subsets[id] = Object.fromEntries(Object.entries(sets).map(([k, v]) => [k, [...v]]));
      return id;
    },
    table(i) {
      const t = tables[i] || (tables[i] = []);
      return (r, k, id, ...stats) => { (t[r] || (t[r] = []))[k] = (stats.length ? stats : [null]).map(st => [id, st]); };
    },
    done() {
      // a sparse table (a row with no source) reads as nulls, so a reader indexes [r][k] without a test
      const dense = tables.map(t => Array.from(t || [], row => Array.from(row || [], c => c || null)));
      return { resultRows: rows, cells: { v: CELLS_V, members, ...(Object.keys(subsets).length ? { subsets } : {}), tables: Array.from(dense, t => t || []) } };
    },
  };
}

/** A row index's position among a population's included rows (lib/dataset-analysis ownPopulation), for a kind that keeps its own. */
export const positionsIn = population => { const at = new Map(population.included.map((x, k) => [x.index, k])); return (...idx) => idx.flat().map(i => at.get(i)).filter(k => k != null).sort((a, b) => a - b); };

/** Which kind of id a population holds: a participant id, a row key, or only the row's position (never looked up once the run is stale). */
export const idKindOf = d => (d.rowIds ? 'participant' : d.rowKey ? 'key' : 'position');

// a result's rows by id, made once per result (a table of thousands of rows reads every cell)
const byResult = new WeakMap();
function rowsById(result) {
  let m = byResult.get(result);
  if (!m || m.list !== result.resultRows) { m = { list: result.resultRows, map: new Map((result.resultRows || []).map(x => [x.id, x])) }; byResult.set(result, m); }
  return m.map;
}

/**
 * What a press on printed cell [t][r][k] of a kept entry reads: { parts: [{ row, stat, label, value (unrounded, or null) }], ids (the data
 * row ids of the first part's set, from the entry's frozen population), idKind }; null when the cell is not traced (a result kept before
 * cells, a name column, a row with no members entry).
 */
export function cellSource(entry, t, r, k) {
  const result = entry?.result, refs = result?.cells?.tables?.[t]?.[r]?.[k];
  if (!Array.isArray(refs) || !refs.length) return null;
  const byId = rowsById(result);
  const parts = refs.map(([id, stat]) => { const row = byId.get(id); return row ? { row, stat, label: stat ? statLabel(stat) : '', value: stat && typeof row.stats?.[stat] === 'number' ? row.stats[stat] : null } : null; });
  if (parts.some(x => !x)) return null;
  const [id, stat] = refs[0], set = result.cells.subsets?.[id]?.[stat] ?? result.cells.members?.[id];
  if (set == null) return null;
  const included = entry.population?.included || [];
  const ids = (set === '*' ? included : set.map(i => included[i])).filter(Boolean).map(x => String(x.rowId));
  return { parts, ids, idKind: entry.population?.idKind || null };
}

// ---- tracing the shared table shapes ------------------------------------------------------------------------------------------------
const present = (stats, keys) => keys.filter(k => typeof stats[k] === 'number' && Number.isFinite(stats[k]));
// a table of estimates (dataset-analysis EST: name, Estimate, 95% CI, p; a pairwise table has the same places): the first number, the
// interval, the p
export const EST_COLS = Object.freeze([['estimate', 'statistic'], ['lo', 'hi'], ['p']]);

/**
 * Traces printed table `t`, one spec per printed row (null: not traced): { id?, term, group?, measure?, kind?, stats, members? ("*" when
 * left out), subsets? { stat: positions }, ref? (a row already in the book, cited again with `stats` its own), cols? (this row's own column statistics, for a row that prints other numbers than the table's) }. `cols[j]` lists the
 * statistics column j + 1 may print; the first of an estimate column (EST_COLS[0]) is taken alone. Returns each printed row's id (or null).
 */
export function traceRows(book, t, specs, cols = EST_COLS) {
  const put = book.table(t);
  return specs.map((sp, r) => {
    if (!sp) return null;
    const id = sp.ref ?? book.row({ id: sp.id ?? sp.term, group: sp.group ?? 'All', term: sp.term, measure: sp.measure ?? sp.term, kind: sp.kind ?? 'test', stats: sp.stats }, sp.members ?? '*', sp.subsets);
    const own = sp.cols || cols;
    own.forEach((keys, j) => { const on = present(sp.stats, keys), use = j === 0 && own === EST_COLS ? on.slice(0, 1) : on; if (use.length) put(r, j + 1, id, ...use); });
    return id;
  });
}

/** Traces a group summary (Group, n, Mean (SD), Median [IQR]): each group's row from its positions `ix` and values. */
export function traceGroups(book, t, groups, describe) {
  traceRows(book, t, groups.map(g => {
    const r = describe(g.values);
    return { id: `${g.name}|Summary`, term: 'Summary', group: g.name, measure: 'Summary', kind: 'descriptive', members: g.ix,
      stats: { n: r.n, mean: r.mean?.estimate, sd: r.sd, median: r.median?.estimate, q1: r.q1, q3: r.q3 } };
  }), [['n'], ['mean', 'sd'], ['median', 'q1', 'q3']]);
}

/**
 * The cells of a Kaplan–Meier run (dataset-analysis kmRun), cited against the rows lib/survival-rows.mjs already made (left as they are:
 * the query source `results` reads them). `rows` are the run's used rows in the order of its population's included rows (id, time, event,
 * group); `tables` its printed tables: per group, the log-rank test when `logRank`, then the survival-at, restricted-mean and follow-up
 * tables `extra` made. A count of another set (events, at risk) cites its own rows only when they recount to the printed number.
 */
export function survivalCells({ resultRows, tables, rows, logRank, extra, opts }) {
  const byId = new Map(resultRows.map(x => [x.id, x])), members = {}, subsets = {}, out = tables.map(() => []);
  const ix = g => rows.flatMap((r, i) => (g === 'All' || r.group === g ? [i] : []));
  const put = (t, r, k, id, ...stats) => {
    const row = byId.get(id), on = stats.filter(st => typeof row?.stats?.[st] === 'number');
    if (on.length) (out[t][r] || (out[t][r] = []))[k] = on.map(st => [id, st]);
  };
  const subset = (id, stat, list, n) => { if (list.length === n) (subsets[id] || (subsets[id] = {}))[stat] = list; return list.length === n; };
  for (const x of resultRows) members[x.id] = x.group === 'All' ? '*' : ix(x.group);
  const evIn = (g, upTo = Infinity) => ix(g).filter(i => rows[i].event && rows[i].time <= upTo);
  const riskIn = (g, t) => ix(g).filter(i => rows[i].time >= t);
  tables[0].rows.forEach((printed, r) => {
    const g = printed[0], med = `${g}|Median`, at12 = `${g}|At 12`;
    if (!byId.has(med)) return;
    put(0, r, 1, med, 'n');
    if (subset(med, 'events', evIn(g), byId.get(med).stats.events)) put(0, r, 2, med, 'events');
    if (/\d/.test(printed[3])) put(0, r, 3, med, 'estimate');
    if (byId.has(at12) && /\d/.test(printed[4])) put(0, r, 4, at12, 'estimate');
    if (byId.has(at12) && subset(at12, 'at_risk', riskIn(g, 12), Number(printed[5]))) put(0, r, 5, at12, 'at_risk');
  });
  let t = 1;
  if (logRank) { put(t, 0, 1, 'All|Log-rank', 'statistic'); put(t, 0, 2, 'All|Log-rank', 'd1'); put(t, 0, 3, 'All|Log-rank', 'p'); t++; }
  if (opts.times.length) {
    tables[t].rows.forEach((printed, r) => {
      const id = `${printed[0]}|At ${printed[1]}`, row = byId.get(id);
      if (!row) return;
      put(t, r, 1, id, 'time'); put(t, r, 2, id, 'estimate', 'lo', 'hi');
      if (subset(id, 'at_risk', riskIn(row.group, row.stats.time), row.stats.at_risk)) put(t, r, 3, id, 'at_risk');
      if (printed[4] !== '' && subset(id, 'events', evIn(row.group, row.stats.time), row.stats.events)) put(t, r, 4, id, 'events');
    });
    t++;
  }
  if (opts.rmst.length) { tables[t].rows.forEach((printed, r) => { const id = `${printed[0]}|Restricted mean to ${printed[1]}`; put(t, r, 1, id, 'time'); put(t, r, 2, id, 'estimate', 'lo', 'hi'); }); t++; }
  if (extra.follow) tables[t].rows.forEach((printed, r) => {
    const id = `${printed[0]}|Median follow-up`;
    if (/\d/.test(printed[1])) put(t, r, 1, id, 'estimate');
    put(t, r, 2, id, ...(/not reached/.test(printed[2]) ? ['q1'] : ['q1', 'q3']));
  });
  const dense = out.map(tb => Array.from(tb, row => Array.from(row || [], c => c || null)));
  return { v: CELLS_V, members, ...(Object.keys(subsets).length ? { subsets } : {}), tables: dense };
}
