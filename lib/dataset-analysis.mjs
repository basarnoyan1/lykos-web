import { tPower } from './sample-size.mjs';
import { STANDARD_EFFECTS } from './power-design.mjs';
import { preserveAnalysisSource } from './dataset-snapshots.mjs';
// Statistics on the researcher's own data (plan amendment "Statistics on the
// researcher's own data", 2026-09-29): the analyses the Datasets view's Analyse
// page runs on a dataset (lib/datasets.mjs) or on the patient table
// (lib/ipd.mjs), Table 1, and the analyses kept with the project.
//
// Everything here is pure except keep/remove, which go through the store. A
// run takes a dataset-shaped source ({ id, name, columns, rows }), the kind of
// analysis, its inputs (column ids) and options, and returns a plain,
// JSON-safe result: tables of formatted cells, the method line, warnings, the
// n used and dropped, a results sentence and a plot description. The numbers
// come from the statistics modules (stats-tests, stats-tables,
// stats-regression, stats-agreement, clinical-epi); this module only chooses,
// splits and formats. A kept result stores a hash of the columns it used, so a
// later edit to those columns marks it stale (`isStale`).
import { store$update as update, store$get as get } from "../boot.mjs";
import { keepDatasetEntry } from './result-versions.mjs';
import { cellBook, idKindOf, traceRows, traceGroups, survivalCells, positionsIn } from './dataset-result-rows.mjs';
import { columnHash, usedColumns, isStale, analysisOf, schemaHash, identityHash, whereOf, inWhere } from './dataset-analysis-core.mjs';
export { PATIENT_SOURCE, patientDataset, analysisSources, sourceById, columnHash, usedColumns, isStale, savedAnalyses, savedFor, currentDatasetAnalyses, ANALYSES, analysisOf } from './dataset-analysis-core.mjs';   // the sources, the catalogue and the kept results live there so that they can be read without the statistics
import { lib_datasets$cellValue as cellValue } from "../boot.mjs";
import { pValue, isIdentifier, descriptiveKind, descriptiveConverter, pchisqUpper } from './describe.mjs';
import {
  tTestTwo, tTestSummary, tTestPaired, anovaOneWay, leveneTest, bartlettTest, tukeyHSD, gamesHowell, mannWhitney,
  wilcoxonSignedRank, kruskalTest, signTest, shapiroWilk, andersonDarling, qqPoints, describeWithCI,
} from './stats-tests.mjs';
import { chiSquareTest, fisherExact, mcnemarTest, correlation, oddsRatio, riskRatio, riskDifference } from './stats-tables.mjs';
import { coxRegression } from './cox.mjs';
import { linearRegression, logisticRegression, poissonRegression, univariableScreen, regressionTable, designMatrix } from './stats-regression.mjs';
import { glmmMetaRegression, poolGlmm } from './meta-glmm.mjs';
import { iccAll, blandAltman, cohenKappa, fleissKappa, gwetAC1, krippendorffAlpha, cronbachAlpha, percentAgreement } from './stats-agreement.mjs';
import { diagnostic2x2, roc, rocCompare, optimalCutoff, calibration, decisionCurve } from './clinical-epi.mjs';
import { consensusRound, CONSENSUS_SCALES, onScale } from './consensus.mjs';
import { ratioOfOddsRatios, ROR_METHODS } from './ror.mjs';
import { ivInputs, poolIv, doseResponseFit, knotsOf, predictDose, nonlinearityTest, drType, DR_TYPES } from './meta-dataset.mjs';
import { cusum } from './cusum.mjs';
import { lib_dates$plural as plural } from "../boot.mjs";
import { factorialAnova, chiSquareGof, cochranQ, principalComponents } from './stats-models.mjs';
import { runChart, controlChart } from './spc.mjs';
import { bootstrapCe, ceSummary, quadrantOf } from './cea.mjs';
import { dispositionOf, outcomeRates, webRates, likertItem } from './survey.mjs';
import { recommendations, criticalOf } from './guideline.mjs';
import { levelOf, imprecision, heterogeneity, incoherence, confidence } from './cinema.mjs';
import { fmtNumber } from './output-charts.mjs';
import { kmEstimate, logRank } from './km-js.mjs';
import { survivalOptions, survivalTables, survivalResultRows } from './survival-rows.mjs';
import { niceTicks } from './survival-fig.mjs';
import { analysisSvg, xySvg } from './analysis-svg.mjs';
import { developPrediction } from './prediction-development.mjs';
// Captured in the same exact source pack for the separate propensity view.
import { replayPropensity, propensitySnapshot } from './propensity.mjs';
import { lib_text$csvCell as csvCell } from "../boot.mjs";
import { offeredColumns } from './column-choice.mjs';
export { offeredColumns };
export { replayPropensity, propensitySnapshot };

// ---- sources ------------------------------------------------------------------


// ---- columns ------------------------------------------------------------------

const text = v => { const t = String(v ?? '').trim(); return t ? t : null; };
const observations = (d, fallback = 'participants', n = 2) => {
  const unit = d.transient || d.outputSnapshot ? d.unit || 'row' : fallback.slice(0, -1);
  if (n === 1) return unit;
  return unit.endsWith('y') ? unit.slice(0, -1) + 'ies' : unit + 's';
};
const levelSort = (a, b) => a.localeCompare(b, undefined, { numeric: true });
const isNumericCol = c => c.type === 'number' || c.type === 'integer';

/** The distinct non-empty values of a column, numbers in numeric order. */
export function levelsOf(d, id) {
  return [...new Set(d.rows.map(r => text(r[id])).filter(v => v != null))].sort(levelSort);
}

/**
 * Whether a column can fill a role: 'numeric' (number or whole number),
 * 'category' (a category column, or any non-date column with 2 to 12 distinct
 * values), 'binary' (exactly two distinct values), 'any' (numeric or category).
 */
export function fitsRole(d, c, role) {
  if (role === 'numeric') return isNumericCol(c);
  if (c.type === 'date') return false;
  const k = levelsOf(d, c.id).length;
  if (role === 'binary') return k === 2;
  // a number with a few values can be a code (1, 2, 3); one with more (a dose, a volume, months) is a measurement, not groups
  const category = c.type === 'category' ? k >= 1 : k >= 2 && k <= (isNumericCol(c) ? 4 : 12);
  if (role === 'category') return category && k >= 2;   // a column of one value groups nothing (owner, 5 Dec 2026: a size unit offered as Group by)
  if (role === 'any') return isNumericCol(c) || category;
  return true;
}
export const columnsFor = (d, role) => d.columns.filter(c => fitsRole(d, c, role));

// What the setup offers (offeredColumns) lives in lib/column-choice.mjs, shared with the patient-data analyses.
/** The columns the setup offers for a role (see offeredColumns); `keep` stays listed when chosen before. */
export const offeredFor = (d, role, keep = null) => { const on = offeredColumns(d); return columnsFor(d, role).filter(c => on.has(c.id) || c.id === keep); };
export const baselineVariables = d => offeredFor(d, 'any').map(c => c.id);

const colOf = (d, id) => { const c = d.columns.find(x => x.id === id); if (!c) throw new Error('Choose the variables'); return c; };
const nums = (d, id) => { const c = colOf(d, id); return d.rows.map(r => cellValue(r[id], isNumericCol(c) ? c.type : 'number')); };
const labs = (d, id) => d.rows.map(r => text(r[id]));

// ---- the stale hash -------------------------------------------------------------

export const PRIMARY_ANALYSIS_VERSION = 'primary-analysis-2026-10-01-v1';
/** Only analysis inputs (plus the row key for provenance), in their original order. */
export function frozenDataset(d, kind, inputs) {
  const ids = new Set([...usedColumns(inputs, kind), ...(d.rowKey ? [d.rowKey] : [])]);
  const columns = d.columns.filter(c => ids.has(c.id));
  return structuredClone({ id: d.id, name: d.name, ...(d.outputSnapshot ? { outputSnapshot: true, unit: d.unit, sourceRecipe: d.sourceRecipe } : {}), ...(d.rowKey ? { rowKey: d.rowKey } : {}), ...(d.rowIds ? { rowIds: d.rowIds } : {}), columns,
    rows: d.rows.map(r => Object.fromEntries(columns.map(c => [c.id, r[c.id] ?? '']))) });
}
export function dataDictionary(d) {
  let identitySource = d.rowKey ? 'Dataset key column' : 'One-based row position';
  if (d.rowIds) identitySource = d.outputSnapshot
    ? 'Output row identifiers, retained as rowIds in the frozen input'
    : 'Participant id, retained as rowIds in the frozen input';
  return { datasetId: d.id, name: d.name, rowKey: d.rowKey || null, identitySource, columns: structuredClone(d.columns || []), rules: structuredClone(d.rules || []) };
}

/** Complete-case row provenance; Table 1 uses a separate population per variable. */
export function analysisPopulation(d, kind, inputs, result) {
  if (result?.population) return structuredClone(result.population);
  const ids = usedColumns(inputs, kind), spec = analysisOf(kind);
  const excluded = [], included = [];
  d.rows.forEach((r, index) => {
    const rowId = String(d.rowIds?.[index] ?? (d.rowKey ? r[d.rowKey] ?? '' : index + 1)), reasons = [];
    if (kind === 'table1' && inputs.group && text(r[inputs.group]) == null) reasons.push(`Missing ${colOf(d, inputs.group).label || inputs.group}`);
    if (kind !== 'table1') for (const id of ids) {
      const c = colOf(d, id), value = isNumericCol(c) ? cellValue(r[id], c.type) : text(r[id]);
      if (value == null) reasons.push(`Missing or invalid ${c.label || id}`);
      else if (kind === 'poisson' && id === inputs.exposure && !(value > 0)) reasons.push(`Nonpositive ${c.label || id}`);
    }
    (reasons.length ? excluded : included).push({ index, rowId, ...(reasons.length ? { reasons } : {}) });
  });
  return { idKind: idKindOf(d), policy: kind === 'table1' ? 'Variable-specific available observations; missing counts are reported in Table 1.' : 'Complete cases for the declared analysis columns.',
    sourceRows: d.rows.length, included, excluded, used: result?.n?.used ?? included.length, dropped: result?.n?.dropped ?? excluded.length,
    inputs: spec?.inputs.filter(i => !i.levelOf).map(i => i.key) || [] };
}

/** Row provenance for a kind whose optional columns may be blank on a used row (the meta-analyses of a table): `why` maps a row's index to its reasons, every other row is included. */
function ownPopulation(d, kind, why, policy) {
  const included = [], excluded = [], spec = analysisOf(kind);
  d.rows.forEach((r, index) => { const rowId = String(d.rowIds?.[index] ?? (d.rowKey ? r[d.rowKey] ?? '' : index + 1)), reasons = why.get(index);
    (reasons ? excluded : included).push({ index, rowId, ...(reasons ? { reasons } : {}) }); });
  return { idKind: idKindOf(d), policy, sourceRows: d.rows.length, included, excluded, used: included.length, dropped: excluded.length, inputs: spec?.inputs.filter(i => !i.levelOf).map(i => i.key) || [] };
}

/** A frozen, versioned recipe. Missing original snapshots are explicit. */
export function analysisReplay(entry, s = get()) {
  return { format: 'lykos-primary-analysis', version: 1, id: entry.id, at: entry.at, implementation: entry.implementation || null,
    analysis: { kind: entry.kind, inputs: structuredClone(entry.inputs || {}), options: structuredClone(entry.options || {}) },
    data: entry.frozenData ? structuredClone(entry.frozenData) : null, rowsVersion: entry.rowsVersion, schemaVersion: entry.schemaVersion || null, provenanceVersion: entry.provenanceVersion || null,
    population: entry.population ? structuredClone(entry.population) : null, result: keptResult(entry.result),   // an entry kept before 19 Nov 2026 holds a second population inside its result
    currentSourceStatus: isStale(entry, s) ? 'changed-or-unavailable' : 'current' };
}
export function replayAnalysis(recipe) {
  if (recipe?.format !== 'lykos-primary-analysis' || recipe.version !== 1) throw new Error('Unsupported primary analysis recipe');
  if (!recipe.data?.columns || !recipe.data?.rows) throw new Error('The original input rows were not kept; rerun and keep the analysis');
  if (recipe.implementation?.version && recipe.implementation.version !== PRIMARY_ANALYSIS_VERSION) throw new Error('The recipe requires a different analysis implementation');
  const { kind, inputs, options } = recipe.analysis || {}, ids = usedColumns(inputs, kind);
  if (columnHash(recipe.data, ids) !== recipe.rowsVersion || recipe.schemaVersion && schemaHash(recipe.data, ids) !== recipe.schemaVersion) throw new Error('The frozen analysis inputs do not match their recorded hashes');
  if (recipe.provenanceVersion && identityHash(recipe.data) !== recipe.provenanceVersion) throw new Error('The frozen row identities do not match their recorded hash');
  const result = keptResult(runAnalysis(recipe.data, kind, inputs, options));
  // a result kept before its cells were traced (lib/dataset-result-rows.mjs) is compared with what it held: the rows and cells are additions
  for (const key of ['resultRows', 'cells']) if (recipe.result && !(key in recipe.result)) delete result[key];
  return result;
}

/**
 * A result as an entry keeps it: the population once, at entry.population, so a calculator's own (result.population, as kmRun and the
 * prediction kinds return) is not kept again inside the result. replayAnalysis gives back the same form, so a package's run.mjs compares
 * like with like. Entries kept before 19 Nov 2026 hold both copies and read the same: every reader takes entry.population first.
 */
export function keptResult(result) { const { population: _own, ...kept } = result; return structuredClone(kept); }

/** The entry kept for a result: what was asked, what came out, and the hash of the data it read. */
export function analysisEntry(d, kind, inputs0, options, result, at = new Date().toISOString(), engine = null) {
  // a row filter is kept with its columns by id, so the hash and the frozen inputs read them (whereOf)
  const where = inputs0?.where != null ? whereOf(d, inputs0.where) : null, inputs = inputs0?.where != null ? { ...inputs0, where: where || undefined } : inputs0;
  if (inputs !== inputs0 && !where) delete inputs.where;
  const ids = usedColumns(inputs, kind), data = frozenDataset(d, kind, inputs);
  return { id: `da${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, datasetId: d.id, kind,
    inputs: structuredClone(inputs), options: structuredClone(options), result: keptResult(result), method: result.method, at,
    rowsVersion: columnHash(d, ids), schemaVersion: schemaHash(d, ids), provenanceVersion: identityHash(d), frozenData: data, population: analysisPopulation(data, kind, inputs, result),
    implementation: { version: PRIMARY_ANALYSIS_VERSION, engineFingerprint: engine?.fingerprint || null } };
}
/** Keeps a result: the same analysis of the same table kept again is a new version of the one kept (lib/result-versions.mjs). Returns the id it is kept under. */
export function keepAnalysis(entry, source) { let id = entry.id; update(s => { preserveAnalysisSource(s, source); id = keepDatasetEntry(s, entry); return s; }); return id; }
export function removeAnalysis(id) { update(s => { s.datasetAnalyses = (s.datasetAnalyses || []).filter(a => a.id !== id); return s; }); }

// ---- formatting -------------------------------------------------------------------------

/** A number for a table: two decimals by default, none past 1,000, a dash when there is none. */
export function fx(x, d = 2) {
  if (x == null || !Number.isFinite(Number(x))) return x === Infinity ? '∞' : '—';
  const v = Number(x);
  return Math.abs(v) >= 1000 ? v.toFixed(0) : v.toFixed(d);
}
const ci = (pair, d = 2) => Array.isArray(pair) && pair.length === 2 && pair.every(v => v != null && !Number.isNaN(Number(v))) ? `${fx(pair[0], d)} to ${fx(pair[1], d)}` : '—';
const pc = (x, n) => n ? `${x} (${(100 * x / n).toFixed(1)}%)` : '—';
const pv = p => p == null ? '—' : pValue(p);
const pSay = p => p == null || !Number.isFinite(p) ? '' : p < 0.001 ? 'p < 0.001' : `p = ${p.toFixed(3)}`;
const pct = p => `${(100 * p).toFixed(1)}%`;
const EST = ['', 'Estimate', '95% CI', 'p'];
const est = (label, e, c, p = null, d = 2) => [label, fx(e, d), ci(c, d), p == null ? '' : pv(p)];
const warn = w => (w || []).map(x => typeof x === 'string' ? x : x?.message).filter(Boolean);
/** At most `max` values, evenly spaced, so a plot kept with the project stays small. */
const thin = (xs, max = 2000) => xs.length <= max ? xs : Array.from({ length: max }, (_, i) => xs[Math.floor(i * xs.length / max)]);


const Z975 = 1.959963984540054;
const IV_METHODS = { REML: 'random effects, REML', DL: 'random effects, DerSimonian–Laird', EE: 'common effect' };
/** Four or five round doses above the reference, up to the highest: where a spline curve's relative risks are reported. */
function reportDoses(lo, hi) {
  const span = hi - lo; if (!(span > 0)) return [hi];
  const raw = span / 4, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw * 0.999);
  const out = []; for (let x = Math.ceil((lo + step * 0.5) / step) * step; x <= hi + 1e-9 && out.length < 6; x += step) out.push(Math.round(x * 1e9) / 1e9);
  return out.length ? out : [hi];
}

/** A number option, or null when it is blank or not a number. */
const optNum = v => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));

/** The tables, sentence and figure of a cost-effectiveness summary (lib/cea.mjs), from patient data or from simulations. */
function ceResult(s, reps, { figure, kind, n, arms, who, method, armRows = null }) {
  const k = s.k, Q = s.quadrants, share = c => `${c} (${pct(c / k)})`, lam = s.wtp, money = x => fx(x), eff = x => fx(x, 3);
  const verdict = { se: 'Dominant: more effective, less costly', nw: 'Dominated: less effective, more costly' }[s.position]
    || (s.icer == null ? 'Not defined: no difference in effect' : s.position === 'sw' ? `${money(s.icer)}, saved per unit of effect lost` : money(s.icer));
  const main = [...arms, ['Incremental cost', money(s.dc.mean), ci([s.dc.lo, s.dc.hi])], ['Incremental effect', eff(s.de.mean), ci([s.de.lo, s.de.hi], 3)],
    ['Incremental cost-effectiveness ratio', verdict, ''],
    ...(lam != null ? [[`Net monetary benefit at ${money(lam)}`, money(s.nmb.mean), ci([s.nmb.lo, s.nmb.hi])], [`Probability cost-effective at ${money(lam)}`, pct(s.pce), '']] : [])];
  const steps = s.ceac.length - 1, at = [0, 0.2, 0.4, 0.6, 0.8, 1].map(f => s.ceac[Math.round(f * steps)]);
  const more = (x, d) => `${fx(Math.abs(x), d)} ${x < 0 ? 'less' : 'more'}`;
  const ratio = { se: ', so it dominated the comparator', nw: ', so it was dominated' }[s.position]
    || (s.icer == null ? '' : s.position === 'sw' ? `, saving ${money(s.icer)} per unit of effect lost` : `, an incremental cost-effectiveness ratio of ${money(s.icer)} per unit of effect`);
  // the increments, ratio, net benefit and acceptability are of every row used (a bootstrap resamples them all); an arm's means name
  // its rows; a quadrant names its simulations when each row is one (cea-sim), and is a count of replicates, of every row, otherwise
  const book = cellBook('Cost-effectiveness'), M = (term, x) => ({ term, kind: 'model', stats: { estimate: x.mean, lo: x.lo, hi: x.hi } });
  const armSpecs = armRows ? [['cost', 0], ['cost', 1], ['effect', 0], ['effect', 1]].map(([m, j], r) => ({ id: `${m}|${j}`, term: arms[r][0], kind: 'descriptive', members: armRows[j], stats: { mean: armRows.means[r] }, cols: [['mean']] })) : [];
  const icerNum = /\d/.test(verdict) ? { term: 'Incremental cost-effectiveness ratio', kind: 'model', stats: { estimate: s.icer }, cols: [['estimate']] } : null;
  traceRows(book, 0, [...armSpecs, M('Incremental cost', s.dc), M('Incremental effect', s.de), icerNum,
    ...(lam != null ? [M('Net monetary benefit', s.nmb), { term: 'Probability cost-effective', kind: 'model', stats: { percent: 100 * s.pce }, cols: [['percent']] }] : [])]);
  const sims = kind === 'simulations', used = reps.flatMap((r, i) => (Number.isFinite(r.dc) && Number.isFinite(r.de) ? [{ i, q: quadrantOf(r.de, r.dc) }] : []));
  traceRows(book, 1, ['ne', 'se', 'sw', 'nw', ...(Q.axis ? ['axis'] : [])].map(q => ({ id: `Quadrant ${q}`, term: q, kind: 'descriptive', ...(sims ? { members: used.flatMap((x, k) => (x.q === q ? [k] : [])) } : {}),
    stats: { [sims ? 'count' : 'replicates']: Q[q], percent: 100 * Q[q] / k } })), [[sims ? 'count' : 'replicates', 'percent']]);
  traceRows(book, 2, at.map(c => ({ id: `WTP ${c.lambda}`, term: money(c.lambda), kind: 'model', stats: { percent: 100 * c.p } })), [['percent']]);
  return { ...book.done(),
    method, n,
    tables: [{ header: ['', 'Mean', '95% interval'], rows: main },
      { title: 'Cost-effectiveness plane', header: ['Quadrant', `Replicates (of ${k})`], rows: [['More effective, more costly', share(Q.ne)], ['More effective, less costly', share(Q.se)],
        ['Less effective, less costly', share(Q.sw)], ['Less effective, more costly', share(Q.nw)], ...(Q.axis ? [['On an axis', share(Q.axis)]] : [])] },
      { title: 'Acceptability', header: ['Willingness to pay per unit of effect', 'Probability cost-effective'], rows: at.map(c => [money(c.lambda), pct(c.p)]) }],
    sentence: `For ${who}, the incremental cost was ${more(s.dc.mean)} (95% interval ${ci([s.dc.lo, s.dc.hi])}) and the incremental effect ${more(s.de.mean, 3)} (${ci([s.de.lo, s.de.hi], 3)})${ratio}${lam != null ? `; at a willingness to pay of ${money(lam)} per unit of effect it was cost-effective in ${pct(s.pce)} of ${k} ${kind}` : ''}.`,
    plot: figure === 'ceac'
      ? { kind: 'ceac', title: 'Cost-effectiveness acceptability curve', curve: s.ceac.map(c => [c.lambda, c.p]), wtp: lam, xLabel: 'Willingness to pay per unit of effect', yLabel: 'Probability cost-effective' }
      : { kind: 'ce-plane', title: 'Cost-effectiveness plane', points: thin(reps.filter(r => Number.isFinite(r.dc) && Number.isFinite(r.de)).map(r => [r.de, r.dc])), mean: [s.de.mean, s.dc.mean], wtp: lam,
        xLabel: 'Incremental effect', yLabel: 'Incremental cost' },
    cea: s,
  };
}

const missingPower = reason => ({ title: 'Design power', header: ['Design requirement'], rows: [[reason]] });
// Planning differences in units of the SD used by the selected t test.
function tPowerTable(n1, n2, se, source) {
  const paired = n2 == null;
  if (source.transient || source.outputSnapshot) return missingPower('Verify independent sampling units for rows taken from synthesis outputs.');
  if (!(Number.isFinite(se) && se > 0)) return missingPower('A positive finite SD is required.');
  return { title: `Design power, two-sided α = 0.05 (${paired ? n1 + ' independent pairs' : n1 + ' and ' + n2 + ' independent observations'})`,
    header: [paired ? 'True difference (SD of paired differences)' : 'True difference (common SD)', 'Rejection probability'],
    rows: STANDARD_EFFECTS.map(delta => [delta === 0 ? '0 (null)' : String(delta),
      `${fx(100 * tPower({ delta, sd: 1, n1, n2, alpha: 0.05, sides: 2, strict: true, oneSample: paired }), 1)}%`]) };
}

// ---- running ------------------------------------------------------------------------------

/** Run one analysis. Throws an Error with a reader's message when the inputs cannot give a result. */
export function runAnalysis(d, kind, inputs = {}, options = {}) {
  const spec = analysisOf(kind);
  if (!spec) throw new Error(`Unknown analysis ${kind}`);
  for (const i of spec.inputs) {
    const v = inputs[i.key];
    if (i.optional) continue;
    if (i.multi ? !(Array.isArray(v) && v.length) : !v) throw new Error(`Choose ${i.label.toLowerCase()}`);
    if (i.levelOf) {
      if (!levelsOf(d, inputs[i.levelOf]).includes(v)) throw new Error(`Choose an observed ${i.label.toLowerCase()} level`);
    } else for (const id of i.multi ? v : [v]) {
      if (!fitsRole(d, colOf(d, id), i.role)) throw new Error(`${i.label} requires ${i.role === 'binary' ? 'a column with exactly two observed levels' : `a ${i.role} column`}`);
    }
  }
  const r = RUN[kind](d, inputs, options);
  return { kind, title: spec.label, warnings: [], ...r, ...(d.transient || d.outputSnapshot ? { method: `${r.method}. Source: ${d.name}. One observation per ${d.unit}.` } : {}), columns: usedColumns(inputs, kind) };
}

/**
 * Kaplan–Meier on a dataset-shaped source: `inputs` { time, event, eventLevel (the level that is the event; without it, the level that reads
 * as one: yes, 1, true, dead, event…), group?, where? (the rows it reads, lib/dataset-analysis-core.mjs whereOf) }. `options` (work queue
 * row 90, Table 2 of a case-series paper): times [12, 24, 36] (survival at each, with its interval, number at risk and events), rmst [taus]
 * (the restricted mean up to each), reverse (median follow-up by the reverse Kaplan–Meier method). The result as every analysis here:
 * tables (per group: patients, events, median, survival at 12), the method line, n used and dropped, a sentence, a `plot` of kind 'km' that
 * analysisSvg draws with lib/survival-fig.mjs, and `resultRows` (family survival, lib/survival-rows.mjs) that the query source `results`
 * reads with run "analyses". With no options the result is what it was before them, rows aside.
 */
export function kmRun(d, { time, event, eventLevel = '', group = null, where = null } = {}, options = {}) {
  const tLab = colOf(d, time).label, eLab = colOf(d, event).label, gCol = group ? colOf(d, group) : null;
  const filter = whereOf(d, where);
  const levels = levelsOf(d, event), isEvent = eventLevel || levels.find(l => /^(1|true|yes|y|event|dead|died|death|progressed|progression|failure|failed|revised|revision)$/i.test(l)) || levels[0];
  const ts = nums(d, time), es = labs(d, event), gs = gCol ? labs(d, group) : null;
  // the rows used and the rows left out with every reason, from this one loop: the kept provenance (analysisPopulation) is this, not a
  // second reading of the columns that would count a negative follow-up as included; a row outside the filter is neither
  const rows = [], included = [], excluded = [];
  let outside = 0;
  d.rows.forEach((r, k) => {
    if (!inWhere(filter, r)) { outside++; return; }
    const t = ts[k], e = es[k], rowId = String(d.rowIds?.[k] ?? (d.rowKey ? r[d.rowKey] ?? '' : k + 1)), reasons = [];
    if (t == null) reasons.push(`Missing or invalid ${tLab}`); else if (t < 0) reasons.push(`Negative ${tLab}`);
    if (e == null) reasons.push(`Missing or invalid ${eLab}`);
    if (gs && gs[k] == null) reasons.push(`Missing or invalid ${gCol.label}`);
    if (reasons.length) { excluded.push({ index: k, rowId, reasons }); return; }
    included.push({ index: k, rowId }); rows.push({ id: rowId, time: t, event: e === isEvent ? 1 : 0, group: gs ? gs[k] : 'All' });
  });
  if (rows.length < 2) throw new Error('Fewer than two rows have a time and an event status');
  const population = { idKind: idKindOf(d), policy: 'Rows with a nonnegative time, an event status and, when grouped, a group.', sourceRows: d.rows.length - outside, included, excluded,
    used: included.length, dropped: excluded.length, inputs: analysisOf('km')?.inputs.filter(i => !i.levelOf).map(i => i.key) || [],
    ...(filter ? { where: filter, outside } : {}) };
  const names = gs ? [...new Set(rows.map(r => r.group))].sort(levelSort) : ['All'];
  const maxT = Math.max(...rows.map(r => r.time)), ticks = niceTicks(maxT, 6).ticks;
  const km = kmEstimate(rows, { levels: names, times: ticks }), lr = gs ? logRank(rows) : { p: null, chisq: null, df: 0 };
  // survival at 12 as summary(survfit, times = 12) reads it: only up to the group's last follow-up (R reports no row past it), with the
  // number still at risk
  const unit = /\(([^)]+)\)\s*$/.exec(tLab)?.[1] || '', riskAt12 = g => rows.filter(r => r.group === g.group && r.time >= 12).length;
  const at12 = g => { if (12 > g.maxTime) return 'Not estimable'; const s = g.steps.filter(x => x.time <= 12).at(-1); return s ? `${(100 * s.surv).toFixed(0)}%` : '100%'; };
  const events = rows.filter(r => r.event).length;
  const opts = survivalOptions(options), extra = survivalTables(km, rows, opts, unit);
  const setWords = filter ? ` (${filter.map(([id, op, v]) => `${colOf(d, id).label || id} ${op === 'empty' ? 'is empty' : op === 'not empty' ? 'is not empty' : op} ${op === 'empty' || op === 'not empty' ? '' : Array.isArray(v) ? v.join('|') : v}`.trim()).join('; ')})` : '';
  const methodExtra = [opts.rmst.length ? `restricted mean survival time up to ${opts.rmst.join(', ')}${unit ? ` ${unit}` : ''} (area under the curve; Greenwood-type variance, normal 95% interval cut at 0 and tau)` : '',
    opts.reverse ? 'median follow-up by the reverse Kaplan–Meier method' : ''].filter(Boolean);
  const result = {
    method: `Kaplan–Meier product-limit estimate with Greenwood variance and log-log 95% confidence intervals (survfit conf.type = "log-log")${gs ? '; log-rank test (survdiff, rho = 0)' : ''}${methodExtra.length ? `; ${methodExtra.join('; ')}` : ''}${filter ? `; rows${setWords}` : ''}; in the app, lib/km-js.mjs`,
    n: { used: rows.length, dropped: excluded.length }, population,
    tables: [{ title: 'Per group', header: ['Group', d.transient || d.outputSnapshot ? 'Observations' : 'Patients', 'Events', `Median${unit ? ` (${unit})` : ''}`, 'Survival at 12', 'At risk at 12'], rows: km.by.map(g => [g.group, String(g.n), String(g.events), g.median.est == null ? 'Not reached' : fx(g.median.est, 1), at12(g), String(riskAt12(g))]) },
      ...(gs && lr.p != null ? [{ title: 'Log-rank test', header: ['Test', 'χ²', 'df', 'p'], rows: [['Log-rank', fx(lr.chisq, 2), String(lr.df), pv(lr.p)]] }] : []), ...extra.tables],
    sentence: gs ? `${eLab} by ${gCol.label}: ${km.by.map(g => `${g.group} median ${g.median.est == null ? 'not reached' : fx(g.median.est, 1)}`).join(', ')}${unit ? ` ${unit}` : ''}; log-rank p ${pv(lr.p)}; ${events} events in ${rows.length} ${observations(d, 'patients', rows.length)}.`
      : `${eLab}: median ${km.overall.median.est == null ? 'not reached' : fx(km.overall.median.est, 1)}${unit ? ` ${unit}` : ''}; ${events} events in ${rows.length} ${observations(d, 'patients', rows.length)}.`,
    plot: { kind: 'km', title: `Kaplan–Meier: ${eLab}${gs ? ` by ${gCol.label}` : ''}`, km: { by: km.by, overall: km.overall, groups: names, landmarks: ticks, atRiskTimes: ticks, confType: 'log-log', conf: 0.95 }, p: lr.p, xLabel: tLab, atRiskTimes: ticks, xMax: ticks.at(-1), ci: !gs },
    km, logrank: lr, rows, events,
  };
  result.resultRows = survivalResultRows({ km, lr, rows, opts, excluded, outside, extra, unit, labels: { time: tLab, event: eLab, group: gCol?.label || '' }, grouped: !!gs });
  result.cells = survivalCells({ resultRows: result.resultRows, tables: result.tables, rows, logRank: !!(gs && lr.p != null), extra, opts });
  return result;
}

/** The table, sentence and figure of a CUSUM learning curve (lib/cusum.mjs), of a measure or of failures. */
function learningCurve(d, r, { label, orderLabel, given, direction = 'falls', failure = false }) {
  if (!r) throw new Error('Choose a case order and an outcome with at least two cases');
  const v = x => (x == null ? '—' : failure ? pct(x) : fx(x, 1)), last = r.after.n ? r.turn + 1 : null;
  const against = failure ? `the ${given ? 'acceptable' : 'observed'} failure rate, ${pct(r.target)}` : `${given ? 'the target' : 'the mean'}, ${fx(r.target, 1)}`;
  // each phase names its cases (positions among the used rows, the population's included rows in order)
  const at = ranksOf(r.series.map(c => c.i)), book = cellBook(`CUSUM of ${label}`), m = x => (x == null ? {} : failure ? { percent: 100 * x } : { mean: x });
  traceRows(book, 0, [{ term: 'All cases', kind: 'descriptive', stats: { n: r.n, ...m(r.mean) } }, { term: 'Before the turn', kind: 'descriptive', members: at(r.series.slice(0, r.turn).map(c => c.i)), stats: { n: r.before.n, ...m(r.before.mean) } },
    { term: 'After the turn', kind: 'descriptive', members: at(r.series.slice(r.turn).map(c => c.i)), stats: { n: r.after.n, ...m(r.after.mean) } }], [['n'], ['mean', 'percent']]);
  return { ...book.done(),
    method: `CUSUM over consecutive cases ordered by ${orderLabel}: each case's ${failure ? 'failure (1 or 0)' : 'value'} less ${against}, summed; the turning case is the curve's first ${direction === 'rises' ? 'lowest' : 'highest'} point, and the phases either side of it are described, not tested`,
    n: { used: r.n, dropped: r.dropped },
    tables: [{ header: ['', 'Cases', failure ? 'Failure rate' : 'Mean'], rows: [['All cases', String(r.n), v(r.mean)], [`Cases 1 to ${r.turn}`, String(r.before.n), v(r.before.mean)],
      [last ? `Cases ${last} to ${r.n}` : 'After the turn', String(r.after.n), v(r.after.mean)]] }],
    sentence: `The CUSUM of ${label} turned at case ${r.turn} of ${r.n}: ${failure ? 'a failure rate' : 'a mean'} of ${v(r.before.mean)} up to it and ${v(r.after.mean)} after, against ${against}.`,
    warnings: last ? [] : ['The curve has not turned: the learning phase may not be over'],
    plot: { kind: 'scatter', title: `CUSUM of ${label}`, points: thin(r.series.map(c => [c.case, c.cusum])), line: { slope: 0, intercept: 0 }, xLabel: 'Case', yLabel: 'CUSUM' },
  };
}

/** Positions among a run's used rows (the population's included rows, in row order) from row indices: `used` all of them. */
const ranksOf = used => { const at = new Map([...used].sort((a, b) => a - b).map((x, k) => [x, k])); return idx => idx.map(i => at.get(i)).filter(k => k != null).sort((a, b) => a - b); };

const RUN = {
  km: (d, i, o) => kmRun(d, i, o),
  table1: (d, i, o) => tableOne(d, { group: i.group || null, variables: i.variables, summary: o.summary || 'auto' }),

  describe(d, { x }) {
    const xs = nums(d, x), lab = colOf(d, x).label;
    const r = describeWithCI(xs);
    if (!r.n) throw new Error(`${lab} has no numbers`);
    const sw = shapiroWilk(xs), ad = andersonDarling(xs), qq = qqPoints(xs);
    const book = cellBook(lab, 'descriptive'), seOf = x => ({ estimate: x.estimate, se: x.se }), d1 = { kind: 'descriptive' };
    traceRows(book, 0, [{ ...d1, term: 'Mean', stats: { estimate: r.mean.estimate, lo: r.mean.ci?.[0], hi: r.mean.ci?.[1] } }, { ...d1, term: 'Standard deviation', stats: { sd: r.sd }, cols: [['sd']] },
      { ...d1, term: 'Median', stats: { estimate: r.median.estimate, lo: r.median.ci?.[0], hi: r.median.ci?.[1] } }, { ...d1, term: 'Interquartile range', stats: { q1: r.q1, q3: r.q3 }, cols: [['q1', 'q3']] },
      { ...d1, term: 'Range', stats: { min: r.min, max: r.max }, cols: [['min', 'max']] }, { ...d1, term: 'Skewness', stats: seOf(r.skewness), cols: [['estimate', 'se']] },
      { ...d1, term: 'Excess kurtosis', stats: seOf(r.kurtosis), cols: [['estimate', 'se']] },
      ...(sw ? [{ term: 'Shapiro–Wilk W', stats: { statistic: sw.statistic, p: sw.p } }] : []), ...(ad ? [{ term: 'Anderson–Darling A', stats: { statistic: ad.statistic, p: ad.p } }] : [])]);
    return { ...book.done(),
      method: `Mean with t interval; median with the order-statistic (binomial) interval; skewness and excess kurtosis type 2; ${sw ? 'Shapiro–Wilk (Royston)' : ''}${ad ? ', Anderson–Darling' : ''}`,
      n: { used: r.n, dropped: r.missing },
      tables: [{ header: EST, rows: [
        est('Mean', r.mean.estimate, r.mean.ci),
        ['Standard deviation', fx(r.sd), '', ''],
        est('Median', r.median.estimate, r.median.ci),
        ['Interquartile range', `${fx(r.q1)} to ${fx(r.q3)}`, '', ''],
        ['Range', `${fx(r.min)} to ${fx(r.max)}`, '', ''],
        ['Skewness (SE)', `${fx(r.skewness.estimate)} (${fx(r.skewness.se)})`, '', ''],
        ['Excess kurtosis (SE)', `${fx(r.kurtosis.estimate)} (${fx(r.kurtosis.se)})`, '', ''],
        ...(sw ? [['Shapiro–Wilk W', fx(sw.statistic, 3), '', pv(sw.p)]] : []),
        ...(ad ? [['Anderson–Darling A', fx(ad.statistic, 3), '', pv(ad.p)]] : []),
      ] }],
      sentence: `${lab}: mean ${fx(r.mean.estimate)} (SD ${fx(r.sd)}; 95% CI ${ci(r.mean.ci)}), median ${fx(r.median.estimate)} (IQR ${fx(r.q1)} to ${fx(r.q3)}), n = ${r.n}.`,
      plot: qq && qq.n >= 3 ? { kind: 'qq', title: `Normal Q–Q plot, ${lab}`, points: thin(qq.points.map(p => [p.theoretical, p.sample])), line: qq.line, xLabel: 'Theoretical quantile', yLabel: lab } : null,
    };
  },

  'two-groups'(d, { y, group }, { test = 'welch' }) {
    const { groups, dropped } = split(d, y, group);
    if (groups.length !== 2) throw new Error(`${colOf(d, group).label} has ${groups.length} groups here; choose Compare several groups`);
    const [a, b] = groups, lab = colOf(d, y).label;
    const summary = groupSummary(groups);
    const lev = leveneTest(groups);
    if (test === 'mann-whitney') {
      const r = mannWhitney(a.values, b.values);
      if (!r) throw new Error('Each group needs values');
      const book = cellBook(lab);
      traceGroups(book, 0, groups, describeWithCI);
      traceRows(book, 1, [{ term: `Shift, ${a.name} − ${b.name}`, measure: 'Hodges–Lehmann shift', stats: { estimate: r.estimate, lo: r.ci?.[0], hi: r.ci?.[1], p: r.p } },
        { term: 'W', measure: 'Mann–Whitney W', stats: { statistic: r.statistic } }]);
      return { ...book.done(),
        method: `${r.method}; Hodges–Lehmann shift with its interval`, n: { used: a.values.length + b.values.length, dropped }, warnings: [],
        tables: [summary, { header: EST, rows: [est(`Shift, ${a.name} − ${b.name}`, r.estimate, r.ci, r.p), ['W', fx(r.statistic, 1), '', '']] }],
        sentence: `${lab} differed between ${a.name} and ${b.name} by a Hodges–Lehmann shift of ${fx(r.estimate)} (95% CI ${ci(r.ci)}; Mann–Whitney W = ${fx(r.statistic, 1)}, ${pSay(r.p)}).`,
        plot: stripPlot(lab, groups),
      };
    }
    const r = tTestTwo(a.values, b.values, { equalVar: test === 'student' });
    if (!r) throw new Error('Each group needs at least two values');
    const book = cellBook(lab);
    traceGroups(book, 0, groups, describeWithCI);
    traceRows(book, 1, [{ term: `Difference, ${a.name} − ${b.name}`, measure: 'Difference in means', stats: { estimate: r.estimate, lo: r.ci?.[0], hi: r.ci?.[1], p: r.p } },
      { term: 't', measure: r.method, stats: { statistic: r.statistic, df: r.df } },
      { term: "Cohen's d", stats: { estimate: r.cohensD.estimate, lo: r.cohensD.ci?.[0], hi: r.cohensD.ci?.[1] } },
      { term: "Hedges' g", stats: { estimate: r.hedgesG.estimate, lo: r.hedgesG.ci?.[0], hi: r.hedgesG.ci?.[1] } },
      ...(lev ? [{ term: 'Levene F', stats: { statistic: lev.statistic, p: lev.p } }] : [])]);
    return { ...book.done(),
      method: `${r.method}; Cohen's d (pooled SD) and Hedges' g with noncentral t intervals${lev ? `; ${lev.method}` : ''}`, n: { used: r.n[0] + r.n[1], dropped },
      tables: [summary, { header: EST, rows: [
        est(`Difference, ${a.name} − ${b.name}`, r.estimate, r.ci, r.p),
        [`t (${fx(r.df, Number.isInteger(r.df) ? 0 : 1)} df)`, fx(r.statistic), '', ''],
        est("Cohen's d", r.cohensD.estimate, r.cohensD.ci),
        est("Hedges' g", r.hedgesG.estimate, r.hedgesG.ci),
        ...(lev ? [['Levene F', fx(lev.statistic), '', pv(lev.p)]] : []),
      ] }, test === 'student' ? tPowerTable(...r.n, r.se, d) : missingPower('Welch power requires an unequal-variance model for both groups.')],
      sentence: `Mean ${lab} was ${fx(r.means[0])} in ${a.name} and ${fx(r.means[1])} in ${b.name}, a difference of ${fx(r.estimate)} (95% CI ${ci(r.ci)}; ${r.method}, t = ${fx(r.statistic)}, ${pSay(r.p)}; Hedges' g ${fx(r.hedgesG.estimate)}).`,
      plot: stripPlot(lab, groups),
    };
  },

  // Two groups compared from their summaries: one row per group (per outcome, per visit) with its mean, SD and size. The difference at a
  // visit by Welch's or Student's t on those moments (as t.test on data with them), Cohen's d and Hedges' g; a change from another visit
  // is a difference of the groups' means only: marginal SDs at two visits give no SD of the change (no within-participant covariance).
  'summary-groups'(d, { group, first, mean, sd, n, outcome, time, at, from: from0 }, { test = 'welch' }) {
    const from = from0 && from0 !== at ? from0 : null;   // the window fills every level choice; a change from the visit compared is none
    if (!['welch', 'student'].includes(test)) throw new Error('Choose the test');
    if (time && !at) throw new Error('Choose the visit compared');
    if (!time && (at || from)) throw new Error('Choose the visit column');
    if (time) for (const v of [at, from]) if (v && !levelsOf(d, time).includes(v)) throw new Error(`${v} is not a visit of ${colOf(d, time).label}`);
    if (first && !levelsOf(d, group).includes(first)) throw new Error(`${first} is not a group of ${colOf(d, group).label}`);
    const gs = labs(d, group), ms = nums(d, mean), ss = nums(d, sd), ns = nums(d, n), os = outcome ? labs(d, outcome) : null, ts = time ? labs(d, time) : null;
    const levels = levelsOf(d, group);
    if (levels.length !== 2) throw new Error(`${colOf(d, group).label} has ${levels.length} groups; choose a column with two`);
    const a = first || levels[0], b = levels.find(l => l !== a);
    const outcomes = os ? [...new Set(os.filter(v => v != null))] : [''];
    const why = new Map(d.rows.map((_, i) => [i, ['Not at the visits compared']])), used = new Set(), rows = [], change = [], left = [];
    // the one row of a group for an outcome at a visit; two rows for one place is an error of the table, not a choice
    const rowOf = (o, g, v) => {
      const k = d.rows.map((_, i) => i).filter(i => gs[i] === g && (!os || os[i] === o) && (!ts || ts[i] === v));
      if (k.length > 1) throw new Error(`${[o, g, v].filter(Boolean).join(', ')} has ${k.length} rows; one row per group${os ? ', outcome' : ''}${ts ? ' and visit' : ''}`);
      return k[0];
    };
    const unit = i => ({ m: ms[i], s: ss[i], n: ns[i] });
    for (const o of outcomes) {
      const [ia, ib] = [rowOf(o, a, at), rowOf(o, b, at)];
      for (const i of [ia, ib]) if (i != null) why.set(i, ['A group has no row at the visit compared']);
      if (ia == null || ib == null) { left.push([o || 'All', `no row for ${ia == null ? a : b}${at ? ` at ${at}` : ''}`]); continue; }
      const [u, v] = [unit(ia), unit(ib)];
      const bad = [u, v].find(x => !(Number.isFinite(x.m) && x.s > 0 && Number.isInteger(x.n) && x.n >= 2));
      if (bad) { why.set(ia, ['A mean, an SD above 0 or a whole number of 2 or more is missing']); why.set(ib, ['A mean, an SD above 0 or a whole number of 2 or more is missing']); left.push([o || 'All', 'a mean, an SD above 0 and a size of 2 or more are needed in both groups']); continue; }
      const r = tTestSummary({ mx: u.m, my: v.m, vx: u.s ** 2, vy: v.s ** 2, nx: u.n, ny: v.n }, { equalVar: test === 'student' });
      why.delete(ia); why.delete(ib); used.add(ia); used.add(ib);
      rows.push({ o, u, v, r });
      if (from) {
        const [fa, fb] = [rowOf(o, a, from), rowOf(o, b, from)];
        if (fa != null && fb != null && Number.isFinite(ms[fa]) && Number.isFinite(ms[fb])) {
          why.delete(fa); why.delete(fb); used.add(fa); used.add(fb);
          change.push({ o, ca: u.m - ms[fa], cb: v.m - ms[fb] });
        } else change.push({ o, missing: true });
      }
    }
    if (!rows.length) throw new Error(left.length ? `Nothing to compare: ${left[0][1]}` : 'Nothing to compare');
    const lab = o => o || colOf(d, mean).label, sm = x => `${fx(x.m)} (${fx(x.s)}, ${x.n})`, df = r => fx(r.df, Number.isInteger(r.df) ? 0 : 1);
    // each number from its rows: a group's summary its one row, a difference both groups' rows at the visit, a change those and the visit it
    // is from (positions among the population's included rows, which ownPopulation keeps in row order)
    const population = ownPopulation(d, 'summary-groups', why, 'One row per group, outcome and visit with a mean, an SD and a size; the visits compared.'), pos = positionsIn(population);
    const book = cellBook(colOf(d, mean).label), atRows = [];
    traceRows(book, 0, rows.map(({ o, u, v, r }) => {
      const [ia, ib] = [rowOf(o, a, at), rowOf(o, b, at)], one = (g, x, i) => book.row({ id: `${lab(o)}|${g}`, group: g, term: lab(o), measure: 'Mean (SD, n)', stats: { mean: x.m, sd: x.s, n: x.n } }, pos(i));
      atRows.push([one(a, u, ia), one(b, v, ib), book.row({ id: `${lab(o)}|g`, group: 'All', term: lab(o), measure: "Hedges' g", kind: 'test', stats: { estimate: r.hedgesG.estimate, lo: r.hedgesG.ci?.[0], hi: r.hedgesG.ci?.[1] } }, pos(ia, ib))]);
      return { id: `${lab(o)}|Difference`, term: lab(o), measure: `Difference, ${a} − ${b}`, members: pos(ia, ib), stats: { estimate: r.estimate, lo: r.ci?.[0], hi: r.ci?.[1], se: r.se, statistic: r.statistic, df: r.df, p: r.p },
        cols: [[], [], ['estimate', 'lo', 'hi'], ['se'], ['statistic', 'df'], ['p']] };
    }));
    const put0 = book.table(0);
    atRows.forEach(([ra, rb, rg], i) => { put0(i, 1, ra, 'mean', 'sd', 'n'); put0(i, 2, rb, 'mean', 'sd', 'n'); put0(i, 7, rg, 'estimate', 'lo', 'hi'); });
    if (from) {
      const putC = book.table(1);
      change.forEach((c, i) => {
        if (c.missing) return;
        const ix = g => pos(rowOf(c.o, g, at), rowOf(c.o, g, from)), m = (id, term, stats, rws) => book.row({ id: `${lab(c.o)}|${id}`, group: id, term: lab(c.o), measure: `Change from ${from}`, kind: 'descriptive', stats }, rws);
        putC(i, 1, m(`Change ${a}`, a, { estimate: c.ca }, ix(a)), 'estimate'); putC(i, 2, m(`Change ${b}`, b, { estimate: c.cb }, ix(b)), 'estimate');
        putC(i, 3, m(`Change ${a} − ${b}`, '', { estimate: c.ca - c.cb }, [...ix(a), ...ix(b)].sort((x, y) => x - y)), 'estimate');
      });
    }
    const tables = [{ title: at ? `At ${at}` : '', header: ['Outcome', `${a}: mean (SD, n)`, `${b}: mean (SD, n)`, `Difference, ${a} − ${b} (95% CI)`, 'SE', 't (df)', 'p', "Hedges' g (95% CI)"],
      rows: rows.map(({ o, u, v, r }) => [lab(o), sm(u), sm(v), `${fx(r.estimate)} (${ci(r.ci)})`, fx(r.se), `${fx(r.statistic)} (${df(r)})`, pv(r.p), `${fx(r.hedgesG.estimate)} (${ci(r.hedgesG.ci)})`]) }];
    if (from) tables.push({ title: `Change from ${from} to ${at}`, header: ['Outcome', a, b, `${a} − ${b}`],
      rows: change.map(c => c.missing ? [lab(c.o), '—', '—', `no row at ${from}`] : [lab(c.o), fx(c.ca), fx(c.cb), fx(c.ca - c.cb)]) });
    if (left.length) tables.push({ title: 'Left out', header: ['Outcome', 'Reason'], rows: left });
    const method = `${rows[0].r.method} from each group's mean, SD and size (as t.test on data with those moments)${at ? ` at ${at}` : ''}; Cohen's d (pooled SD) and Hedges' g with noncentral t intervals` +
      (from ? `; the change from ${from} is each group's difference of means, with no interval: SDs at two visits give no SD of the change` : '');
    const one = rows[0], say = ({ o, r }) => `${lab(o)} ${fx(r.estimate)} (95% CI ${ci(r.ci)}; ${pSay(r.p)})`;
    return {
      ...book.done(), method, n: { used: used.size, dropped: d.rows.length - used.size }, population,
      warnings: [...(left.length ? [`${left.length} ${left.length === 1 ? 'outcome' : 'outcomes'} left out (see the table)`] : []), ...(rows.length > 1 ? ['Each interval is for its outcome alone, not adjusted for the others'] : [])],
      tables,
      sentence: rows.length === 1 ? `Mean ${lab(one.o)} was ${fx(one.u.m)} in ${a} and ${fx(one.v.m)} in ${b}${at ? ` at ${at}` : ''}, a difference of ${fx(one.r.estimate)} (95% CI ${ci(one.r.ci)}; ${one.r.method}, ${pSay(one.r.p)}).`
        : `The difference ${a} − ${b}${at ? ` at ${at}` : ''} was ${rows.map(say).join('; ')} (${one.r.method}).`,
      plot: { kind: 'forest', title: `Difference, ${a} − ${b}`, rows: rows.map(({ o, r }) => ({ label: lab(o), value: r.estimate, lo: r.ci[0], hi: r.ci[1] })), log: false, xLabel: `${a} − ${b}`, labelHead: 'Outcome' },
      summaryGroups: { first: a, second: b, test, rows: rows.map(({ o, r }) => ({ outcome: o, estimate: r.estimate, se: r.se, df: r.df, lo: r.ci[0], hi: r.ci[1], t: r.statistic, p: r.p, d: r.cohensD.estimate, g: r.hedgesG.estimate, gLo: r.hedgesG.ci[0], gHi: r.hedgesG.ci[1] })),
        change: change.filter(c => !c.missing).map(c => ({ outcome: c.o, first: c.ca, second: c.cb, difference: c.ca - c.cb })) },
    };
  },

  'several-groups'(d, { y, group }, { test = 'anova' }) {
    const { groups, dropped } = split(d, y, group);
    if (groups.length < 2) throw new Error('At least two groups need values');
    const lab = colOf(d, y).label, used = groups.reduce((n, g) => n + g.values.length, 0);
    const summary = groupSummary(groups);
    if (test === 'kruskal') {
      const r = kruskalTest(groups);
      if (!r) throw new Error('The groups have too few values');
      const ph = r.posthoc;
      const book = cellBook(lab), pair = c => [...(groups.find(g => g.name === c.a)?.ix || []), ...(groups.find(g => g.name === c.b)?.ix || [])].sort((x, y) => x - y);
      traceGroups(book, 0, groups, describeWithCI);
      if (r.estimable === false) return { ...book.done(),   // every value tied: R's kruskal.test gives NaN; say so rather than p = 1
        method: r.method, n: { used, dropped }, warnings: [`The Kruskal–Wallis test is not estimable: ${r.reason}.`],
        tables: [summary, { header: EST, rows: [[`Kruskal–Wallis χ² (${r.df} df)`, 'Not estimable', '', 'Not estimable']] }],
        sentence: `${lab} could not be compared across ${groups.length} groups by the Kruskal–Wallis test: ${r.reason}.`,
        plot: stripPlot(lab, groups),
      };
      traceRows(book, 1, [{ term: 'Kruskal–Wallis', stats: { statistic: r.statistic, df: r.df, p: r.p } }]);
      if (ph) traceRows(book, 2, ph.comparisons.map(c => ({ id: `${c.a}|${c.b}`, term: c.label, measure: ph.method, stats: { statistic: c.z, p: c.p }, members: pair(c) })), [['statistic'], [], ['p']]);
      return { ...book.done(),
        method: `${r.method}; ${ph?.method || ''}`, n: { used, dropped },
        tables: [summary, { header: EST, rows: [[`Kruskal–Wallis χ² (${r.df} df)`, fx(r.statistic), '', pv(r.p)]] },
          ...(ph ? [{ title: 'Pairwise comparisons', header: ['Comparison', 'z', '', 'Adjusted p'], rows: ph.comparisons.map(c => [c.label, fx(c.z), '', pv(c.p)]) }] : [])],
        sentence: `${lab} differed across ${groups.length} groups by the Kruskal–Wallis test (χ² = ${fx(r.statistic)}, ${r.df} df, ${pSay(r.p)}).`,
        plot: stripPlot(lab, groups),
      };
    }
    const welch = test === 'welch';
    const r = anovaOneWay(groups, { welch });
    if (!r) throw new Error('The groups have too few values');
    const ph = welch ? gamesHowell(groups) : tukeyHSD(groups), lev = leveneTest(groups), bart = bartlettTest(groups);
    const book = cellBook(lab), pair = c => [...(groups.find(g => g.name === c.a)?.ix || []), ...(groups.find(g => g.name === c.b)?.ix || [])].sort((x, y) => x - y);
    traceGroups(book, 0, groups, describeWithCI);
    traceRows(book, 1, [{ term: 'F', measure: r.method, stats: { statistic: r.statistic, d1: r.df[0], d2: r.df[1], p: r.p } }, { term: 'η²', stats: { estimate: r.eta2 } }, { term: 'ω²', stats: { estimate: r.omega2 } },
      ...(lev ? [{ term: 'Levene F', stats: { statistic: lev.statistic, p: lev.p } }] : []), ...(bart ? [{ term: "Bartlett's K²", stats: { statistic: bart.statistic, p: bart.p } }] : [])]);
    if (ph) traceRows(book, 2, ph.comparisons.map(c => ({ id: `${c.a}|${c.b}`, term: c.label, measure: ph.method, stats: { estimate: c.diff, lo: c.ci?.[0], hi: c.ci?.[1], p: c.p }, members: pair(c) })));
    return { ...book.done(),
      method: `${r.method}; ${ph?.method || ''}${lev ? `; ${lev.method}` : ''}${bart ? `; ${bart.method}` : ''}`, n: { used, dropped },
      tables: [summary, { header: EST, rows: [
        [`F (${fx(r.df[0], 0)}, ${fx(r.df[1], welch ? 1 : 0)} df)`, fx(r.statistic), '', pv(r.p)],
        ['η²', fx(r.eta2, 3), '', ''], ['ω²', fx(r.omega2, 3), '', ''],
        ...(lev ? [['Levene F', fx(lev.statistic), '', pv(lev.p)]] : []),
        ...(bart ? [["Bartlett's K²", fx(bart.statistic), '', pv(bart.p)]] : []),
      ] }, ...(ph ? [{ title: 'Pairwise comparisons', header: ['Comparison', 'Difference', '95% CI', 'Adjusted p'], rows: ph.comparisons.map(c => [c.label, fx(c.diff), ci(c.ci), pv(c.p)]) }] : [])],
      sentence: `Mean ${lab} differed across ${groups.length} groups (${welch ? 'Welch' : 'one-way'} ANOVA F = ${fx(r.statistic)}, ${pSay(r.p)}; η² ${fx(r.eta2, 3)}).`,
      plot: stripPlot(lab, groups),
    };
  },

  paired(d, { x, y }, { test = 't' }) {
    const a = nums(d, x), b = nums(d, y), la = colOf(d, x).label, lb = colOf(d, y).label;
    const complete = a.map((v, i) => v != null && b[i] != null).filter(Boolean).length;
    const dropped = d.rows.length - complete;
    const diffs = a.map((v, i) => v != null && b[i] != null ? v - b[i] : null).filter(v => v != null);
    const plot = stripPlot('Value', [{ name: la, values: a.filter(v => v != null) }, { name: lb, values: b.filter(v => v != null) }, { name: `${la} − ${lb}`, values: diffs }]);
    if (test === 'wilcoxon' || test === 'sign') {
      const r = test === 'sign' ? signTest(a, b) : wilcoxonSignedRank(a, b);
      if (!r) throw new Error('No pair differs');
      const what = test === 'sign' ? 'Median difference' : 'Pseudomedian difference';
      // the pairs that differ, as positions among the complete pairs (the population's included rows, in order)
      const differ = a.map((v, i) => v != null && b[i] != null ? v !== b[i] : null).filter(v => v != null).flatMap((x, k) => (x ? [k] : []));
      const book = cellBook(`${la} − ${lb}`);
      traceRows(book, 0, [{ term: `${what}, ${la} − ${lb}`, measure: what, stats: { estimate: r.estimate, lo: r.ci?.[0], hi: r.ci?.[1], p: r.p } },
        { term: test === 'sign' ? 'Positive differences' : 'V', stats: { statistic: r.statistic } },
        { term: 'Pairs, non-zero', kind: 'descriptive', stats: { count: r.nNonZero ?? undefined, n: r.n }, subsets: r.nNonZero != null ? { count: differ } : null, cols: [['count', 'n']] }]);
      return { ...book.done(),
        method: r.method, n: { used: complete, dropped },
        tables: [{ header: EST, rows: [est(`${what}, ${la} − ${lb}`, r.estimate, r.ci, r.p), [test === 'sign' ? 'Positive differences' : 'V', fx(r.statistic, test === 'sign' ? 0 : 1), '', ''], ['Pairs, non-zero', `${r.nNonZero ?? '—'} of ${r.n}`, '', '']] }],
        sentence: `The ${what.toLowerCase()} between ${la} and ${lb} was ${fx(r.estimate)} (95% CI ${ci(r.ci)}; ${r.method}, ${pSay(r.p)}; ${complete} pairs).`,
        plot,
      };
    }
    const r = tTestPaired(a, b);
    if (!r) throw new Error('At least two complete pairs are needed');
    const book = cellBook(`${la} − ${lb}`);
    traceRows(book, 0, [{ term: `Mean difference, ${la} − ${lb}`, measure: 'Mean difference', stats: { estimate: r.estimate, lo: r.ci?.[0], hi: r.ci?.[1], p: r.p } },
      { term: 't', stats: { statistic: r.statistic, df: r.df } }, { term: "Cohen's d_z", stats: { estimate: r.cohensD.estimate, lo: r.cohensD.ci?.[0], hi: r.cohensD.ci?.[1] } },
      { term: 'SD of differences', kind: 'descriptive', stats: { sd: r.sd }, cols: [['sd']] }]);
    return { ...book.done(),
      method: `${r.method}; Cohen's d_z with its noncentral t interval`, n: { used: r.n, dropped },
      tables: [{ header: EST, rows: [est(`Mean difference, ${la} − ${lb}`, r.estimate, r.ci, r.p), [`t (${r.df} df)`, fx(r.statistic), '', ''], est("Cohen's d_z", r.cohensD.estimate, r.cohensD.ci), ['SD of differences', fx(r.sd), '', '']] }, tPowerTable(r.n, null, r.se, d)],
      sentence: `The mean difference between ${la} and ${lb} was ${fx(r.estimate)} (95% CI ${ci(r.ci)}; paired t = ${fx(r.statistic)}, ${r.df} df, ${pSay(r.p)}; ${r.n} pairs).`,
      plot,
    };
  },

  association(d, { row, col }, { test = 'auto' }) {
    const rv = labs(d, row), cv = labs(d, col), lr = colOf(d, row).label, lc = colOf(d, col).label;
    const keep = rv.map((v, i) => v != null && cv[i] != null);
    const R = levelsOf({ rows: d.rows.filter((_, i) => keep[i]) }, row), C = levelsOf({ rows: d.rows.filter((_, i) => keep[i]) }, col);
    if (R.length < 2 || C.length < 2) throw new Error('Each variable needs at least two values among complete rows');
    const t = R.map(a => C.map(b => rv.filter((v, i) => keep[i] && v === a && cv[i] === b).length));
    const n = t.flat().reduce((x, y) => x + y, 0), dropped = d.rows.length - n;
    const cross = { title: `${lr} by ${lc}`, header: [lr, ...C, 'Total'], rows: R.map((a, i) => { const tot = t[i].reduce((x, y) => x + y, 0); return [a, ...t[i].map(v => pc(v, tot)), String(tot)]; }) };
    // each count's rows from the one predicate that counts it: positions among the complete rows (the population's included, in order)
    const pos = []; let at = 0;
    for (let i = 0; i < rv.length; i++) pos.push(keep[i] ? at++ : -1);
    const where = (a, b) => pos.filter((p, i) => p >= 0 && rv[i] === a && (b == null || cv[i] === b));
    const book = cellBook(`${lr} by ${lc}`), putX = book.table(0);
    R.forEach((a, i) => {
      const tot = t[i].reduce((x, y) => x + y, 0);
      C.forEach((b, j) => putX(i, 1 + j, book.row({ id: `${a}|${b}`, group: a, term: b, measure: 'n (%)', kind: 'descriptive', stats: { count: t[i][j], percent: tot ? 100 * t[i][j] / tot : undefined, n: tot } }, where(a, b)), ...(tot ? ['count', 'percent'] : ['count'])));
      putX(i, 1 + C.length, book.row({ id: `${a}|Total`, group: a, term: 'Total', measure: 'n', kind: 'descriptive', stats: { count: tot } }, where(a)), 'count');
    });
    if (test === 'mcnemar') {
      if (R.length !== 2 || C.length !== 2 || R.join() !== C.join()) throw new Error('McNemar needs two columns with the same two values');
      const m = mcnemarTest(t[0][1], t[1][0]);
      if (!m) throw new Error('No discordant pairs');
      traceRows(book, 1, [{ term: 'McNemar χ²', stats: { statistic: m.statistic, df: 1, p: m.p } }, { term: 'Exact p', measure: m.exact.method, stats: { p: m.exact.p } },
        { term: 'Conditional odds ratio', stats: { estimate: m.oddsRatio.estimate, lo: m.oddsRatio.ci?.[0], hi: m.oddsRatio.ci?.[1] } }]);
      return { ...book.done(),
        method: `${m.method}; ${m.exact.method}; ${m.oddsRatio.method}`, n: { used: n, dropped },
        tables: [cross, { header: EST, rows: [[`χ² (1 df)`, fx(m.statistic), '', pv(m.p)], ['Exact p', '', '', pv(m.exact.p)], est('Conditional odds ratio', m.oddsRatio.estimate, m.oddsRatio.ci)] }],
        sentence: `Of ${m.n} discordant pairs, ${t[0][1]} were ${R[0]}/${R[1]} and ${t[1][0]} ${R[1]}/${R[0]} (McNemar χ² = ${fx(m.statistic)}, ${pSay(m.p)}).`,
        plot: null,
      };
    }
    const chi = chiSquareTest(t);
    if (!chi) throw new Error('The table has too few counts');
    const useFisher = test === 'fisher' || (test === 'auto' && chi.expected.flat().some(e => e < 5));
    const fi = useFisher ? fisherExact(t) : null;
    const rows = [], specs = [], lohi = c => ({ lo: c?.[0], hi: c?.[1] });
    if (fi) { rows.push(['Fisher exact', fi.estimate != null ? `OR ${fx(fi.estimate)}` : '', fi.ci ? ci(fi.ci) : '', fi.p == null ? '—' : pv(fi.p)]);
      specs.push({ term: 'Fisher exact', measure: fi.method, stats: { estimate: fi.estimate ?? undefined, ...(fi.ci ? lohi(fi.ci) : {}), p: fi.p ?? undefined } }); }
    rows.push([`χ² (${chi.df} df)`, fx(chi.statistic), '', pv(chi.p)], est("Cramér's V", chi.cramersV.estimate, chi.cramersV.ci));
    specs.push({ term: 'χ²', stats: { statistic: chi.statistic, df: chi.df, p: chi.p } }, { term: "Cramér's V", stats: { estimate: chi.cramersV.estimate, ...lohi(chi.cramersV.ci) } });
    const warnings = [...warn(chi.warnings), ...(fi?.message ? [fi.message] : [])].filter(w => !(fi && /Fisher/.test(w)));
    if (R.length === 2 && C.length === 2) {
      const or = oddsRatio(t), rr = riskRatio(t), rd = riskDifference(t);
      rows.push(est(`Odds ratio, ${C[0]}`, or.estimate, or.ci), est(`Risk ratio, ${C[0]}`, rr.estimate, rr.ci));
      specs.push({ term: `Odds ratio, ${C[0]}`, stats: { estimate: or.estimate, ...lohi(or.ci) } }, { term: `Risk ratio, ${C[0]}`, stats: { estimate: rr.estimate, ...lohi(rr.ci) } });
      if (rd) { rows.push(est(`Risk difference, ${C[0]}`, rd.estimate, rd.ci, null, 3)); specs.push({ term: `Risk difference, ${C[0]}`, stats: { estimate: rd.estimate, ...lohi(rd.ci) } }); }
      warnings.push(...warn(or.warnings));
    }
    const p = fi && fi.p != null ? fi.p : chi.p;
    traceRows(book, 1, specs);
    return { ...book.done(),
      method: [fi ? fi.method : null, chi.method, chi.cramersV.ciMethod && `Cramér's V, ${chi.cramersV.ciMethod}`, R.length === 2 && C.length === 2 ? 'odds and risk ratios with Wald log intervals; risk difference with the Newcombe hybrid score interval' : null].filter(Boolean).join('; '),
      n: { used: n, dropped }, warnings: [...new Set(warnings)],
      tables: [cross, { header: EST, rows }],
      sentence: `${lr} and ${lc} were ${p < 0.05 ? '' : 'not '}associated (${fi && fi.p != null ? "Fisher's exact test" : `χ² = ${fx(chi.statistic)}, ${chi.df} df`}, ${pSay(p)}; Cramér's V ${fx(chi.cramersV.estimate)}; n = ${n}).`,
      plot: null,
    };
  },

  correlation(d, { x, y }, { method = 'pearson' }) {
    const a = nums(d, x), b = nums(d, y), la = colOf(d, x).label, lb = colOf(d, y).label;
    const r = correlation(a, b, { method });
    if (!r) throw new Error('At least three complete pairs are needed');
    const pts = a.map((v, i) => [v, b[i]]).filter(([u, w]) => u != null && w != null);
    const sym = { pearson: 'r', spearman: 'ρ', kendall: 'τ' }[method];
    const book = cellBook(`${la} and ${lb}`);
    traceRows(book, 0, [{ term: sym, measure: `${method[0].toUpperCase()}${method.slice(1)} correlation`, stats: { estimate: r.estimate, lo: r.ci?.[0], hi: r.ci?.[1], p: r.p } },
      { term: r.statisticName, stats: { statistic: r.statistic, df: r.df ?? undefined } }]);
    return { ...book.done(),
      method: `${r.method}; ${r.ciMethod} interval${r.pMethod ? `; p by ${r.pMethod}` : ''}`, n: { used: r.n, dropped: d.rows.length - r.n }, warnings: warn(r.warnings),
      tables: [{ header: EST, rows: [est(`${sym}`, r.estimate, r.ci, r.p, 3), [`${r.statisticName}${r.df ? ` (${r.df} df)` : ''}`, fx(r.statistic), '', '']] }],
      sentence: `${la} and ${lb} were correlated with ${method[0].toUpperCase()}${method.slice(1)} ${sym} = ${fx(r.estimate, 3)} (95% CI ${ci(r.ci, 3)}; ${pSay(r.p)}; n = ${r.n}).`,
      plot: { kind: 'scatter', title: `${lb} against ${la}`, points: thin(pts), line: method === 'pearson' ? fitLine(pts) : null, xLabel: la, yLabel: lb },
    };
  },

  cox: (d, { time, event, eventLevel, predictors, strata = null }, { ties = 'efron' } = {}) => coxModel(d, { time, event, eventLevel, predictors, strata, ties, matched: false }),
  clogit: (d, { y, event, set, predictors }) => coxModel(d, { time: null, event: y, eventLevel: event, predictors, strata: set, ties: 'efron', matched: true }),
  linear: (d, i, o) => regression(d, 'linear', i, o),
  logistic: (d, i, o) => regression(d, 'logistic', i, o),
  poisson: (d, i, o) => regression(d, 'poisson', i, o),

  icc(d, { raters }) {
    if (raters.length < 2) throw new Error('Choose at least two rater columns');
    const cols = raters.map(id => nums(d, id));
    const m = d.rows.map((_, i) => cols.map(c => c[i]));
    const complete = m.filter(r => r.every(v => v != null)).length;
    const r = iccAll(m), book = cellBook('ICC');
    traceRows(book, 0, r.rows.map(x => ({ id: `${x.form}|${x.model}|${x.type}|${x.unit}`, term: x.form, measure: 'ICC', kind: 'model', stats: { estimate: x.value, lo: x.lower, hi: x.upper, p: x.pValue } })));
    return { ...book.done(),
      method: r.method, n: { used: complete, dropped: d.rows.length - complete },
      tables: [{ header: ['Form', 'ICC', '95% CI', 'p'], rows: r.rows.map(x => [`${x.form} ${x.model === 'oneway' ? 'one-way' : 'two-way'}${x.model === 'oneway' ? '' : `, ${x.type}`}, ${x.unit}`, fx(x.value, 3), ci([x.lower, x.upper], 3), pv(x.pValue)]) }],
      sentence: `Agreement among ${r.raters} raters on ${r.subjects} subjects: ICC(A,1) two-way random, absolute agreement ${fx(r.rows.find(x => x.form === 'ICC(A,1)')?.value, 3)} (95% CI ${ci([r.rows.find(x => x.form === 'ICC(A,1)')?.lower, r.rows.find(x => x.form === 'ICC(A,1)')?.upper], 3)}).`,
      plot: null,
    };
  },

  'bland-altman'(d, { x, y }, { scale = 'difference' }) {
    const a = nums(d, x), b = nums(d, y), la = colOf(d, x).label, lb = colOf(d, y).label;
    const keep = a.map((v, i) => v != null && b[i] != null);
    const xa = a.filter((_, i) => keep[i]), yb = b.filter((_, i) => keep[i]);
    const ratio = scale === 'ratio';
    const r = blandAltman(xa, yb, { ratio });
    const word = ratio ? 'ratio' : 'difference', book = cellBook(`${la} and ${lb}`), lh = c => ({ lo: c?.[0], hi: c?.[1] });
    traceRows(book, 0, [{ term: 'Bias', kind: 'model', stats: { estimate: r.bias, ...lh(r.biasCI), p: r.biasTest.pValue } }, { term: 'Lower limit of agreement', kind: 'model', stats: { estimate: r.lower, ...lh(r.lowerCI) } },
      { term: 'Upper limit of agreement', kind: 'model', stats: { estimate: r.upper, ...lh(r.upperCI) } }, { term: 'SD', kind: 'descriptive', stats: { sd: r.sd }, cols: [['sd']] },
      { term: 'Proportional bias slope', stats: { estimate: r.proportionalBias.slope, p: r.proportionalBias.pValue } }]);
    return { ...book.done(),
      method: `${r.method}; limits bias ± ${fx(r.z, 3)} SD; exact limit intervals (Carkeet 2015); proportional bias by regression of the ${word} on the mean`, n: { used: r.n, dropped: d.rows.length - r.n },
      tables: [{ header: EST, rows: [est(`Bias, ${la} ${ratio ? '/' : '−'} ${lb}`, r.bias, r.biasCI, r.biasTest.pValue), est('Lower limit of agreement', r.lower, r.lowerCI), est('Upper limit of agreement', r.upper, r.upperCI),
        [`SD of ${ratio ? 'log ratios' : 'differences'}`, fx(r.sd, 3), '', ''], ['Proportional bias slope', fx(r.proportionalBias.slope, 3), '', pv(r.proportionalBias.pValue)]] }],
      sentence: `The mean ${word} between ${la} and ${lb} was ${fx(r.bias)} (95% CI ${ci(r.biasCI)}), with 95% limits of agreement from ${fx(r.lower)} to ${fx(r.upper)} (n = ${r.n}).`,
      plot: { kind: 'bland-altman', title: 'Bland–Altman plot', points: thin(r.points.map(p => [p.mean, p.diff])), bias: r.bias, loa: [r.lower, r.upper], yLabel: ratio ? `${la} / ${lb}` : `${la} − ${lb}` },
    };
  },

  kappa(d, { raters }, { weights = 'none' }) {
    if (raters.length < 2) throw new Error('Choose at least two rater columns');
    // ratings that are all numbers are compared as numbers, so an ordinal scale keeps its order (10 after 9)
    const raw = raters.map(id => labs(d, id)), numeric = raw.flat().every(v => v == null || Number.isFinite(Number(v)));
    const cols = numeric ? raw.map(c => c.map(v => v == null ? null : Number(v))) : raw;
    const levels = [...new Set(cols.flat().filter(v => v != null))].sort(numeric ? (a, b) => a - b : levelSort);
    const m = d.rows.map((_, i) => cols.map(c => c[i]));
    const complete = m.filter(r => r.every(v => v != null));
    const w = weights === 'none' ? null : weights;
    const ka = krippendorffAlpha(m, w ? 'ordinal' : 'nominal');
    const pa = percentAgreement(complete);
    const rows = [], fitted = [];
    let sentence, method;
    if (raters.length === 2) {
      const k = cohenKappa(cols[0], cols[1], { weights: w, levels }), g = gwetAC1(cols[0], cols[1], { levels });
      rows.push(est(`Cohen's kappa${w ? `, ${w} weights` : ''}`, k.kappa, [k.lower, k.upper], k.pValue, 3), est("Gwet's AC1", g.ac1, [g.lower, g.upper], g.pValue, 3));
      fitted.push([k.kappa, k.lower, k.upper, k.pValue], [g.ac1, g.lower, g.upper, g.pValue]);
      sentence = `Agreement between ${colOf(d, raters[0]).label} and ${colOf(d, raters[1]).label} on ${k.subjects} subjects: ${w ? `${w}-weighted ` : ''}Cohen's kappa ${fx(k.kappa, 3)} (95% CI ${ci([k.lower, k.upper], 3)}), observed agreement ${pct(pa.proportion)}.`;
      method = `${k.method}; ${g.method}; Krippendorff's alpha (${ka.level}); percent agreement`;
    } else {
      const f = fleissKappa(complete, { levels });
      rows.push(est("Fleiss' kappa", f.kappa, [f.lower, f.upper], f.pValue, 3));
      fitted.push([f.kappa, f.lower, f.upper, f.pValue]);
      sentence = `Agreement among ${f.raters} raters on ${f.subjects} subjects: Fleiss' kappa ${fx(f.kappa, 3)} (95% CI ${ci([f.lower, f.upper], 3)}).`;
      method = `${f.method} (interval from the SE under κ = 0); Krippendorff's alpha (${ka.level}); percent agreement`;
    }
    rows.push([`Krippendorff's alpha, ${ka.level}`, fx(ka.alpha, 3), '', ''], ['Percent agreement', pct(pa.proportion), '', '']);
    // the coefficients and percent agreement are of the subjects every rater rated; Krippendorff's alpha also reads the incomplete ones
    // (rows the population leaves out), so it is not traced
    const book = cellBook('Agreement');
    traceRows(book, 0, [...fitted.map(([e, lo, hi, p], j) => ({ term: rows[j][0], kind: 'model', stats: { estimate: e, lo, hi, p } })), null, { term: 'Percent agreement', kind: 'descriptive', stats: { share: 100 * pa.proportion }, cols: [['share']] }]);
    return { ...book.done(), method, n: { used: complete.length, dropped: d.rows.length - complete.length }, tables: [{ header: EST, rows }], sentence, plot: null };
  },

  factorial(d, { y, factors, covariates = [] }, { type = 'II' }) {
    const rows = d.rows.map(r => Object.fromEntries([y, ...factors, ...covariates].map(id => [id, factors.includes(id) ? text(r[id]) : cellValue(r[id], 'number')])));
    const a = factorialAnova(rows, { y, factors, covariates }), lab = id => colOf(d, id).label, name = t => t.split(':').map(lab).join(' × ');
    const tab = (ty, title) => ({ title, header: ['Source', 'SS', 'df', 'Mean square', 'F', 'p', 'Partial η²'],
      rows: [...a[ty].map(t => [name(t.term), fx(t.ss, 3), String(t.df), fx(t.ms, 3), fx(t.F, 2), pv(t.p), fx(t.partialEta2, 3)]), ['Residual', fx(a.residual.ss, 3), String(a.residual.df), fx(a.residual.ms, 3), '', '', '']] });
    const main = a[type] ? type : 'II', other = ['II', 'III', 'I'].filter(t => t !== main);
    const top = a[main].filter(t => t.p < 0.05).map(t => name(t.term));
    // every sum of squares, F and η² is of the complete rows the model was fitted to
    const book = cellBook(`${lab(y)} by ${factors.map(lab).join(' and ')}`), FCOLS = [['ss'], ['df'], ['ms'], ['statistic'], ['p'], ['eta2']];
    [main, ...other].forEach((ty, i) => traceRows(book, i, [...a[ty].map(t => ({ id: `Type ${ty}|${t.term}`, term: name(t.term), measure: `Type ${ty}`, kind: 'model', stats: { ss: t.ss, df: t.df, ms: t.ms, statistic: t.F, p: t.p, eta2: t.partialEta2 } })),
      { id: `Type ${ty}|Residual`, term: 'Residual', measure: `Type ${ty}`, kind: 'model', stats: { ss: a.residual.ss, df: a.residual.df, ms: a.residual.ms } }], FCOLS));
    traceRows(book, 1 + other.length, [{ term: 'R²', kind: 'model', stats: { r2: a.r2 } }], [['r2']]);
    return { ...book.done(),
      method: `${a.method.split(':')[0]} by least squares (lm); Type ${main} sums of squares${main === 'II' ? ' (car::Anova)' : main === 'III' ? ' under sum-to-zero contrasts (drop1, SPSS)' : ' (anova, sequential)'}; Types ${other.join(' and ')} beside it; rows with a missing value left out`,
      n: { used: a.n, dropped: d.rows.length - a.n },
      tables: [tab(main, `Type ${main}`), ...other.map(t => tab(t, `Type ${t}`)), { header: ['', 'Value'], rows: [['R²', fx(a.r2, 3)]] }],
      sentence: `${lab(y)} by ${factors.map(lab).join(' and ')}${covariates.length ? `, adjusted for ${covariates.map(lab).join(' and ')}` : ''}: ${top.length ? `${top.join(', ')} at p < 0.05` : 'no term at p < 0.05'} (Type ${main}; ${a.n} observations, R² ${fx(a.r2, 2)}).`,
      warnings: a.residual.df < 10 ? [`Only ${a.residual.df} residual degrees of freedom: the F tests are imprecise.`] : [],
      plot: null, anova: a,
    };
  },
  gof(d, { x }, { p = null }) {
    const vals = labs(d, x).filter(v => v != null), levels = [...new Set(vals)].sort(levelSort), counts = levels.map(l => vals.filter(v => v === l).length);
    const probs = Array.isArray(p) ? p : typeof p === 'string' && p.trim() ? p.split(/[,;\s]+/).map(Number) : null;
    if (probs && probs.length !== levels.length) throw new Error(`Give one proportion for each of the ${levels.length} levels (${levels.join(', ')})`);
    const r = chiSquareGof(counts, probs), book = cellBook(colOf(d, x).label);
    // a level's rows are its own (positions among the rows with a value, the population's included rows in order); the test is of them all
    const at = []; labs(d, x).forEach(v => { if (v != null) at.push(v); });
    traceRows(book, 0, levels.map((l, i) => ({ id: l, group: l, term: l, measure: 'Observed', kind: 'descriptive', members: at.flatMap((v, k) => (v === l ? [k] : [])), stats: { count: counts[i], expected: r.expected[i], residual: r.residuals[i] } })), [['count'], ['expected'], ['residual']]);
    traceRows(book, 1, [{ term: 'Goodness of fit', stats: { statistic: r.statistic, df: r.df, p: r.p } }], [['statistic'], ['df'], ['p']]);
    return { ...book.done(),
      method: `${r.method} (chisq.test(x, p${probs ? ' = p' : ''}))${probs ? '' : ', equal proportions'}`, n: { used: vals.length, dropped: d.rows.length - vals.length },
      tables: [{ header: ['Level', 'Observed', 'Expected', 'Residual'], rows: levels.map((l, i) => [l, String(counts[i]), fx(r.expected[i], 1), fx(r.residuals[i], 2)]) },
        { header: ['Test', 'χ²', 'df', 'p'], rows: [['Goodness of fit', fx(r.statistic, 2), String(r.df), pv(r.p)]] }],
      sentence: `${colOf(d, x).label} against ${probs ? 'the expected proportions' : 'equal proportions'}: χ² ${fx(r.statistic, 2)} on ${r.df} df, p ${pv(r.p)}.`,
      warnings: r.warning ? [r.warning] : [], plot: null,
    };
  },
  'cochran-q'(d, { conditions }) {
    if (conditions.length < 2) throw new Error('Choose at least two conditions');
    const yes = /^(1|true|yes|y|positive|present|success|correct)$/i;
    const coded = conditions.map(id => { const lv = levelsOf(d, id), one = lv.find(l => yes.test(l)) || lv[1]; return labs(d, id).map(v => (v == null ? null : v === one ? 1 : 0)); });
    const rows = d.rows.map((_, i) => coded.map(c => c[i]));
    const r = cochranQ(rows), book = cellBook('Conditions');
    // a condition's share names the subjects who answered yes to it (positions among the complete subjects); the test all of them
    const done = rows.map(x => x.every(v => v === 0 || v === 1)), at = []; done.forEach((ok, i) => { if (ok) at.push(i); });
    traceRows(book, 0, conditions.map((id, j) => ({ id, term: colOf(d, id).label, measure: 'Yes', kind: 'descriptive', members: at.flatMap((i, k) => (rows[i][j] === 1 ? [k] : [])), stats: { percent: 100 * r.proportions[j] } })), [['percent']]);
    traceRows(book, 1, [{ term: "Cochran's Q", stats: { statistic: r.statistic, df: r.df, p: r.p } }], [['statistic'], ['df'], ['p']]);
    return { ...book.done(),
      method: `${r.method} for ${conditions.length} related yes/no measurements; subjects with a missing value left out`, n: { used: r.n, dropped: d.rows.length - r.n },
      tables: [{ header: ['Condition', 'Yes'], rows: conditions.map((id, j) => [colOf(d, id).label, pct(r.proportions[j])]) },
        { header: ['Test', 'Q', 'df', 'p'], rows: [["Cochran's Q", fx(r.statistic, 2), String(r.df), pv(r.p)]] }],
      sentence: `The proportion answering yes ${r.p < 0.05 ? 'differed' : 'did not differ clearly'} across the ${conditions.length} conditions (Cochran's Q ${fx(r.statistic, 2)}, ${r.df} df, p ${pv(r.p)}; ${r.n} subjects).`,
      warnings: r.warning ? [r.warning] : [], plot: null,
    };
  },
  pca(d, { variables }, { keep = 'kaiser', rotate = 'varimax' }) {
    const rows = d.rows.map(r => Object.fromEntries(variables.map(id => [id, cellValue(r[id], 'number')])));
    const r = principalComponents(rows, variables, { keep: keep === 'kaiser' ? null : Number(keep), rotate: rotate !== 'none' });
    const lab = id => colOf(d, id).label, comps = Array.from({ length: r.kept }, (_, j) => `PC${j + 1}`), L = r.rotated || r.keptLoadings;
    // every eigenvalue, loading and check is of all the complete rows
    const book = cellBook('Components');
    traceRows(book, 0, r.eigenvalues.map((e, j) => ({ id: `PC${j + 1}`, term: `PC${j + 1}`, measure: 'Eigenvalue', kind: 'model', stats: { eigenvalue: e, percent: 100 * r.proportion[j], cumulative: 100 * r.cumulative[j] } })), [['eigenvalue'], ['percent'], ['cumulative']]);
    traceRows(book, 1, variables.map((id, i) => ({ id: `${id}|Loadings`, term: lab(id), measure: 'Loadings', kind: 'model', stats: { ...Object.fromEntries(L[i].map((v, j) => [`pc${j + 1}`, v])), communality: r.communalities[i] } })),
      [...comps.map((_, j) => [`pc${j + 1}`]), ['communality']]);
    traceRows(book, 2, [{ term: "Bartlett's sphericity", stats: { statistic: r.bartlett.statistic, p: r.bartlett.p } }, { term: 'KMO', kind: 'model', stats: { kmo: r.kmo } }], [['statistic', 'kmo'], ['p']]);
    return { ...book.done(),
      method: `${r.method} (prcomp(scale. = TRUE)${r.rotated ? ', varimax()' : ''}); Bartlett's test of sphericity and the Kaiser–Meyer–Olkin measure`, n: { used: r.n, dropped: d.rows.length - r.n },
      tables: [{ title: 'Variance explained', header: ['Component', 'Eigenvalue', 'Variance', 'Cumulative'], rows: r.eigenvalues.map((e, j) => [`PC${j + 1}`, fx(e, 3), pct(r.proportion[j]), pct(r.cumulative[j])]) },
        { title: r.rotated ? 'Rotated loadings' : 'Loadings', header: ['Variable', ...comps, 'Communality'], rows: variables.map((id, i) => [lab(id), ...L[i].map(v => fx(v, 3)), fx(r.communalities[i], 3)]) },
        { header: ['Check', 'Value', 'p'], rows: [["Bartlett's sphericity χ²", fx(r.bartlett.statistic, 2), pv(r.bartlett.p)], ['KMO', fx(r.kmo, 3), '']] }],
      sentence: `${plural(r.kept, 'component')} explained ${pct(r.cumulative[r.kept - 1])} of the variance of ${variables.length} variables (KMO ${fx(r.kmo, 2)}).`,
      warnings: r.kmo < 0.5 ? ['KMO below 0.5: the correlations are too weak for components to summarise them.'] : [], plot: null,
    };
  },
  cronbach(d, { items }) {
    if (items.length < 2) throw new Error('Choose at least two items');
    const cols = items.map(id => nums(d, id)), m = d.rows.map((_, i) => cols.map(c => c[i]));
    const r = cronbachAlpha(m), book = cellBook('Items');
    // the coefficient and each item's statistics are of the respondents who answered every item
    traceRows(book, 0, [{ term: "Cronbach's alpha", kind: 'model', stats: { estimate: r.alpha, lo: r.lower, hi: r.upper } }]);
    traceRows(book, 1, r.itemStats.map(s => ({ id: items[s.item], term: colOf(d, items[s.item]).label, measure: 'Item', kind: 'descriptive', stats: { mean: s.mean, sd: s.sd, r: s.correctedItemTotal, alpha_drop: s.alphaIfDeleted ?? undefined } })), [['mean', 'sd'], ['r'], ['alpha_drop']]);
    return { ...book.done(),
      method: r.method, n: { used: r.subjects, dropped: d.rows.length - r.subjects },
      tables: [{ header: EST, rows: [est("Cronbach's alpha", r.alpha, [r.lower, r.upper], null, 3)] },
        { title: 'Items', header: ['Item', 'Mean (SD)', 'Corrected item–total r', 'Alpha if deleted'], rows: r.itemStats.map(s => [colOf(d, items[s.item]).label, `${fx(s.mean)} (${fx(s.sd)})`, fx(s.correctedItemTotal, 3), fx(s.alphaIfDeleted, 3)]) }],
      sentence: `The ${r.items} items had a Cronbach's alpha of ${fx(r.alpha, 3)} (95% CI ${ci([r.lower, r.upper], 3)}; ${r.subjects} respondents).`,
      plot: null,
    };
  },

  consensus(d, { statements }, { scale = '1-9', threshold = 70 }) {
    const share = threshold === '' || threshold == null ? 70 : Number(threshold), sc = CONSENSUS_SCALES[scale];
    const cols = statements.map(id => nums(d, id));
    const r = consensusRound(statements.map((id, k) => ({ id, label: colOf(d, id).label, values: cols[k] })), { scale, threshold: share / 100 });
    const used = d.rows.filter((_, i) => cols.some(c => onScale(c[i], sc))).length, off = r.statements.reduce((a, s) => a + s.offScale, 0);
    const say = { agree: 'Agreement', disagree: 'Disagreement', none: 'None' }, of = (k, x) => (x == null ? '—' : `${k} (${pct(x)})`);
    const reached = r.statements.filter(s => s.verdict !== 'none'), agreed = reached.filter(s => s.verdict === 'agree').length;
    const range = `${sc.min} to ${sc.max}`;
    // the panelists who rated any statement on the scale; a statement's cells name those who rated it, its agree and disagree counts
    // those in the band
    const why = new Map(d.rows.flatMap((_, i) => (cols.some(c => onScale(c[i], sc)) ? [] : [[i, ['No rating on the scale']]])));
    const population = ownPopulation(d, 'consensus', why, 'Panelists who rated at least one statement on the scale.'), pos = positionsIn(population);
    const raters = (k, [lo, hi] = [sc.min, sc.max]) => pos(d.rows.flatMap((_, i) => (onScale(cols[k][i], sc) && Number(cols[k][i]) >= lo && Number(cols[k][i]) <= hi ? [i] : [])));
    const book = cellBook('Statements'), put = book.table(0);
    r.statements.forEach((s, k) => {
      const id = book.row({ id: s.id, term: s.label, measure: 'Ratings', kind: 'descriptive', stats: { n: s.n, median: s.median, q1: s.q1, q3: s.q3 } }, raters(k));
      put(k, 1, id, 'n');
      if (s.n) put(k, 2, id, 'median', 'q1', 'q3');
      for (const [j, side] of [[3, 'agree'], [4, 'disagree']]) if (s[side] != null)
        put(k, j, book.row({ id: `${s.id}|${side}`, term: s.label, measure: side === 'agree' ? 'Agree' : 'Disagree', kind: 'descriptive', stats: { count: s[`${side}N`], percent: 100 * s[side] } }, raters(k, sc[side])), 'count', 'percent');
    });
    return { ...book.done(), population,
      method: `Consensus when at least ${share}% of the panelists who rated a statement chose ${r.bands.agree} (agreement) or ${r.bands.disagree} (disagreement) on the ${range} scale; median and interquartile range by R's type 7 quantiles; ratings that are not whole numbers on the scale are left out`,
      n: { used, dropped: d.rows.length - used },
      tables: [{ title: 'Statements', header: ['Statement', 'Panelists', 'Median [IQR]', `Agree, ${r.bands.agree}`, `Disagree, ${r.bands.disagree}`, 'Consensus'],
        rows: r.statements.map(s => [s.label, String(s.n), s.n ? `${fx(s.median, 1)} [${fx(s.q1, 1)}–${fx(s.q3, 1)}]` : '—', of(s.agreeN, s.agree), of(s.disagreeN, s.disagree), say[s.verdict]]) }],
      sentence: `${reached.length} of ${r.statements.length} statements reached consensus at ${share}% on the ${range} scale (${agreed} in agreement, ${reached.length - agreed} in disagreement), rated by ${used} panelists.`,
      warnings: off ? [`${off} ratings off the ${range} scale were left out`] : [],
      plot: null, consensus: r,
    };
  },

  'run-chart'(d, { order, y }) {
    const os = nums(d, order), ys = nums(d, y), r = runChart(d.rows.map((_, i) => ({ order: os[i], y: ys[i] })));
    if (!r) throw new Error('Choose a time or sequence and a measure with at least two points');
    const u = r.runs, found = [u.shift && `a shift of ${u.longest} points`, u.fewCrossings && `${u.crossings} ${u.crossings === 1 ? 'crossing' : 'crossings'}`].filter(Boolean);
    // the median is of every point; the useful points are those off it, the longest run its own points (the first of the longest), the
    // crossings and both thresholds are read from the useful points
    const at = ranksOf(r.points.map(p => p.i)), off = r.points.filter(p => p.y !== r.centre);
    let best = [], cur = [];
    for (const p of off) { if (cur.length && Math.sign(cur[0].y - r.centre) !== Math.sign(p.y - r.centre)) cur = []; cur.push(p); if (cur.length > best.length) best = [...cur]; }
    const useful = at(off.map(p => p.i)), book = cellBook(`Run chart of ${colOf(d, y).label}`);
    traceRows(book, 0, [{ term: 'Median', kind: 'descriptive', stats: { median: r.centre } }, { term: 'Useful observations', kind: 'descriptive', members: useful, stats: { count: u.useful } },
      { term: 'Longest run', kind: 'descriptive', members: at(best.map(p => p.i)), stats: { count: u.longest, limit: u.longestMax ?? undefined } },
      { term: 'Crossings', kind: 'descriptive', members: useful, stats: { crossings: u.crossings, limit: u.crossingsMin } }], [['median', 'count', 'crossings'], ['limit']]);
    return { ...book.done(),
      method: "Run chart around the median; runs read by Anhøj's rules: a shift is a run of more than round(log2(n)) + 3 useful points on one side, too few crossings are fewer than the binomial's 5th percentile (n − 1, 1/2); points on the median are not useful",
      n: { used: r.n, dropped: r.dropped },
      tables: [{ header: ['', 'Value', 'Signal when'], rows: [['Median', fx(r.centre), ''], ['Useful observations', String(u.useful), ''], ['Longest run', String(u.longest), `more than ${u.longestMax}`], ['Crossings', String(u.crossings), `fewer than ${u.crossingsMin}`]] }],
      sentence: `Over ${r.n} points around a median of ${fx(r.centre)}, the runs show ${found.length ? `non-random variation: ${found.join(' and ')}` : `only random variation (longest run ${u.longest}, ${u.crossings} crossings)`}.`,
      plot: { kind: 'spc', title: `Run chart of ${colOf(d, y).label}`, points: thin(r.points.map(p => [p.order, p.y])), centre: r.centre, centreLabel: 'Median', xLabel: colOf(d, order).label, yLabel: colOf(d, y).label },
    };
  },

  'control-chart'(d, { order, y, n }) {
    const os = nums(d, order), ys = nums(d, y), ns = n ? nums(d, n) : null;
    const r = controlChart(d.rows.map((_, i) => ({ order: os[i], y: ys[i], ...(ns ? { n: ns[i] } : {}) })));
    if (!r) throw new Error('Choose a time or sequence and a measure with at least two points');
    const p = r.chart === 'p', v = x => (p ? pct(x) : fx(x)), lab = colOf(d, y).label, first = r.points[0];
    // the centre and limits are of every point; the points beyond name themselves; a p chart's values are percents, as printed
    const sc = x => (p ? 100 * x : x), at = ranksOf(r.points.map(x => x.i)), out = r.points.filter(x => x.beyond), book = cellBook(`${p ? 'p chart' : 'Individuals chart'} of ${lab}`);
    traceRows(book, 0, [{ term: 'Centre line', kind: 'descriptive', stats: { centre: sc(r.centre) } }, ...(p ? [null] : [{ term: 'Mean moving range', kind: 'descriptive', stats: { mr: r.mr } },
      { term: 'Lower limit', kind: 'descriptive', stats: { lcl: first.lcl } }, { term: 'Upper limit', kind: 'descriptive', stats: { ucl: first.ucl } }]),
    { term: 'Points beyond the limits', kind: 'descriptive', members: at(out.map(x => x.i)), stats: { count: r.beyond, n: r.n } }], [['centre', 'mr', 'lcl', 'ucl', 'count', 'n']]);
    if (r.beyond) traceRows(book, 1, out.map(x => ({ id: `Point ${x.i}`, term: fx(x.order, 0), kind: 'descriptive', members: at([x.i]), stats: { value: sc(x.value), lcl: sc(x.lcl), ucl: sc(x.ucl) } })), [['value'], ['lcl', 'ucl']]);
    return { ...book.done(),
      method: p ? "p chart: the centre line the overall proportion, limits p̄ ± 3 √(p̄(1 − p̄)/n) for each point, cut at 0 and 1; runs read by Anhøj's rules"
        : "Individuals (XmR) chart: the centre line the mean, limits the mean ± 2.66 times the mean moving range; runs read by Anhøj's rules",
      n: { used: r.n, dropped: r.dropped },
      tables: [{ header: ['', 'Value'], rows: [['Centre line', v(r.centre)], ...(p ? [['Limits', 'Per point, from its denominator']] : [['Mean moving range', fx(r.mr)], ['Lower limit', fx(first.lcl)], ['Upper limit', fx(first.ucl)]]),
        ['Points beyond the limits', `${r.beyond} of ${r.n}`], ['Runs', r.runs.signal ? 'Non-random' : 'Random']] },
        ...(r.beyond ? [{ title: 'Beyond the limits', header: [colOf(d, order).label, 'Value', 'Limits'], rows: r.points.filter(x => x.beyond).map(x => [fx(x.order, 0), v(x.value), `${v(x.lcl)} to ${v(x.ucl)}`]) }] : [])],
      sentence: `${r.beyond ? `${r.beyond} of ${r.n} points fall beyond the control limits (special-cause variation)` : `All ${r.n} points fall within the control limits`}${r.runs.signal ? ', and the runs show non-random variation' : ''}.`,
      plot: { kind: 'spc', title: `${p ? 'p chart' : 'Individuals chart'} of ${lab}`, points: thin(r.points.map(x => [x.order, x.value, x.lcl, x.ucl, x.beyond])), centre: r.centre, centreLabel: p ? 'Overall' : 'Mean', limits: true,
        xLabel: colOf(d, order).label, yLabel: p ? `${lab}, proportion` : lab },
    };
  },

  cusum(d, { order, y }, { target = '', direction = 'falls' }) {
    const os = nums(d, order), ys = nums(d, y), t = target === '' || target == null ? NaN : Number(target);
    const r = cusum(d.rows.map((_, i) => ({ order: os[i], y: ys[i] })), { target: Number.isFinite(t) ? t : null, direction });
    return learningCurve(d, r, { label: colOf(d, y).label, orderLabel: colOf(d, order).label, given: Number.isFinite(t), direction });
  },

  'cusum-failure'(d, { order, y, failure }, { target = '' }) {
    if (!failure) throw new Error('Choose the level that is a failure');
    const os = nums(d, order), ls = labs(d, y), t = target === '' || target == null ? NaN : Number(target) / 100;
    const r = cusum(d.rows.map((_, i) => ({ order: os[i], y: ls[i] == null ? null : ls[i] === failure ? 1 : 0 })), { target: Number.isFinite(t) ? t : null });
    return learningCurve(d, r, { label: `${colOf(d, y).label} ${failure}`, orderLabel: colOf(d, order).label, given: Number.isFinite(t), failure: true });
  },

  ror(d, { meta, effect, se, trait, present }, { method = 'REML' }) {
    if (!present) throw new Error('Choose the level that has the characteristic');
    const ms = labs(d, meta), ys = nums(d, effect), ss = nums(d, se), ts = labs(d, trait), name = colOf(d, trait).label;
    const r = ratioOfOddsRatios(d.rows.map((_, i) => ({ meta: ms[i], yi: ys[i], sei: ss[i], present: ts[i] == null ? null : ts[i] === present })), { method });
    if (!r.pooled) throw new Error(r.used.length ? 'The meta-analysis of the ratios did not converge' : 'No meta-analysis has three or more trials with both levels of the characteristic');
    const p = r.pooled, e = Math.exp, how = ROR_METHODS[method], out = r.metas.filter(m => m.reason), used = r.used.reduce((a, m) => a + m.k, 0);
    const ratio = m => `${fx(e(m.lror))} (${ci([e(m.lo), e(m.hi)])})`;
    // the population is the trials of the meta-analyses pooled; a meta-analysis's row names its trials, the pool all of them
    const metaOf = i => (ms[i] != null && Number.isFinite(ys[i]) && Number.isFinite(ss[i]) && ss[i] > 0 && ts[i] != null ? String(ms[i]).trim() : null), inUse = new Set(r.used.map(m => m.meta));
    const why = new Map(d.rows.flatMap((_, i) => { const m = metaOf(i); return m == null ? [[i, ['Incomplete trial']]] : inUse.has(m) ? [] : [[i, [`Meta-analysis left out: ${r.metas.find(x => x.meta === m)?.reason}`]]]; }));
    const population = ownPopulation(d, 'ror', why, 'Complete trials of the meta-analyses with three or more trials and both levels.'), pos = positionsIn(population), book = cellBook(`Ratio of odds ratios, ${name}`);
    traceRows(book, 0, [{ term: 'Ratio of odds ratios', kind: 'model', stats: { estimate: e(p.lror), lo: e(p.lo), hi: e(p.hi), p: p.p } }, { term: 'Between meta-analyses τ²', kind: 'model', stats: { tau2: p.tau2 }, cols: [['tau2']] },
      { term: 'I²', kind: 'model', stats: { i2: p.i2 }, cols: [['i2']] }]);
    traceRows(book, 1, r.used.map(m => ({ id: `Meta|${m.meta}`, group: m.meta, term: 'Ratio of odds ratios', kind: 'model', members: pos(d.rows.flatMap((_, i) => (metaOf(i) === m.meta ? [i] : []))),
      stats: { with: m.with, without: m.without, estimate: e(m.lror), lo: e(m.lo), hi: e(m.hi), tau2: m.tau2 } })), [['with', 'without'], ['estimate', 'lo', 'hi'], ['tau2']]);
    return { ...book.done(), population,
      method: `Two-step meta-epidemiological analysis (Sterne et al. 2002): in each meta-analysis a random-effects meta-regression of the trials' log odds ratios on ${name} (${how}), then a random-effects meta-analysis of the log ratios of odds ratios (${how}); a meta-analysis needs three trials and both levels`,
      n: { used, dropped: d.rows.length - used },
      tables: [{ header: EST, rows: [est(`Ratio of odds ratios, ${name} ${present} to other`, e(p.lror), [e(p.lo), e(p.hi)], p.p), ['Between meta-analyses τ²', fx(p.tau2, 3), '', ''], ['I²', pct(p.i2 / 100), '', '']] },
        { title: 'Meta-analyses', header: ['Meta-analysis', `Trials, ${present} and other`, 'Ratio of odds ratios (95% CI)', 'τ²'], rows: r.used.map(m => [m.meta, `${m.with} and ${m.without}`, ratio(m), fx(m.tau2, 3)]) },
        ...(out.length ? [{ title: 'Left out', header: ['Meta-analysis', 'Trials', 'Reason'], rows: out.map(m => [m.meta, String(m.k), m.reason]) }] : [])],
      sentence: `Across ${p.k} meta-analyses and ${used} trials, the ratio of odds ratios of trials where ${name} was ${present} to the other trials was ${fx(e(p.lror))} (95% CI ${ci([e(p.lo), e(p.hi)])}, p ${pv(p.p)}); between meta-analyses τ² ${fx(p.tau2, 3)}, I² ${pct(p.i2 / 100)}.`,
      warnings: out.length ? [`${out.length} ${out.length === 1 ? 'meta-analysis' : 'meta-analyses'} left out (see the table)`] : [],
      plot: { kind: 'forest', title: `Ratio of odds ratios per meta-analysis, ${name}`, rows: r.used.map(m => ({ label: m.meta, value: e(m.lror), lo: e(m.lo), hi: e(m.hi) })),
        foot: { label: `Overall (${p.k} meta-analyses)`, value: e(p.lror), lo: e(p.lo), hi: e(p.hi), pooled: true }, log: true, xLabel: 'Ratio of odds ratios', labelHead: 'Meta-analysis' },
      ror: r,
    };
  },

  cea(d, { arm, treated, cost, effect }, { wtp = '', lambdaMax = '', replicates = 2000, seed = 1, figure = 'plane' }) {
    if (!treated) throw new Error('Choose the level that is the intervention');
    const B = Math.round(Number(replicates)), sd = Math.round(Number(seed));
    if (!(B >= 100 && B <= 20000)) throw new Error('Choose between 100 and 20000 bootstrap replicates');
    const as = labs(d, arm), cs = nums(d, cost), es = nums(d, effect), other = levelsOf(d, arm).find(l => l !== treated) || 'comparator';
    const b = bootstrapCe(d.rows.map((_, i) => ({ treated: as[i] == null ? null : as[i] === treated, cost: cs[i], effect: es[i] })), { replicates: B, seed: Number.isFinite(sd) ? sd : 1 });
    if (!b) throw new Error(`Each arm needs at least two ${observations(d, 'patients')} with a cost and an effect`);
    const s = ceSummary(b.reps, { wtp: optNum(wtp), lambdaMax: optNum(lambdaMax), base: b.base }), cl = colOf(d, cost).label, el = colOf(d, effect).label, A = b.arms;
    return ceResult(s, b.reps, { figure, kind: 'bootstrap replicates', n: { used: A.treated.n + A.control.n, dropped: b.dropped },
      armRows: Object.assign([0, 1].map(j => { const at = []; d.rows.forEach((_, i) => { if (as[i] != null && Number.isFinite(cs[i]) && Number.isFinite(es[i])) at.push(as[i] === treated ? 0 : 1); }); return at.flatMap((x, k) => (x === j ? [k] : [])); }),
        { means: [A.treated.cost, A.control.cost, A.treated.effect, A.control.effect] }),
      arms: [[`${cl}, ${treated} (n = ${A.treated.n})`, fx(A.treated.cost), ''], [`${cl}, ${other} (n = ${A.control.n})`, fx(A.control.cost), ''],
        [`${el}, ${treated}`, fx(A.treated.effect, 3), ''], [`${el}, ${other}`, fx(A.control.effect, 3), '']],
      who: `${treated} against ${other}`,
      method: `Incremental cost-effectiveness ratio from the arms' mean costs and effects (${treated} minus ${other}); ${B} bootstrap replicates resampling the ${observations(d, 'patients')} with replacement within each arm (seed ${Number.isFinite(sd) ? sd : 1}) give the 95% percentile intervals, the cost-effectiveness plane and the acceptability curve; net monetary benefit λ × incremental effect − incremental cost` });
  },

  'cea-sim'(d, { cost, effect, costRef, effectRef }, { wtp = '', lambdaMax = '', figure = 'plane' }) {
    if (!costRef !== !effectRef) throw new Error("Choose both the comparator's cost and its effect, or neither");
    const c = nums(d, cost), e = nums(d, effect), c0 = costRef ? nums(d, costRef) : null, e0 = effectRef ? nums(d, effectRef) : null;
    const less = (a, b) => (a == null || (b !== undefined && b == null) ? NaN : a - (b ?? 0));
    const reps = d.rows.map((_, i) => ({ dc: less(c[i], c0 ? c0[i] : undefined), de: less(e[i], e0 ? e0[i] : undefined) }));
    const s = ceSummary(reps, { wtp: optNum(wtp), lambdaMax: optNum(lambdaMax) });
    if (!s) throw new Error('Choose columns with at least two complete simulations');
    return ceResult(s, reps, { figure, kind: 'simulations', n: { used: s.k, dropped: s.dropped }, arms: [], who: 'the intervention against the comparator',
      method: `Incremental cost-effectiveness ratio as the mean incremental cost over the mean incremental effect of ${s.k} simulations (one row each${c0 ? ', the comparator subtracted row by row' : ''}); 95% percentile intervals; acceptability as the share of simulations with a positive net monetary benefit, λ × incremental effect − incremental cost` });
  },

  'response-rate'(d, { status, count }, { e = '', siteVisitors = '', surveyVisitors = '', agreed = '' }) {
    const ls = labs(d, status), ns = count ? nums(d, count) : null, counts = {}, unknown = new Set();
    let dropped = 0;
    d.rows.forEach((_, i) => {
      if (ls[i] == null || (ns && !(Number.isFinite(ns[i]) && ns[i] >= 0))) { dropped++; return; }
      const code = dispositionOf(ls[i]);
      if (!code) unknown.add(ls[i]); else counts[code] = (counts[code] || 0) + (ns ? ns[i] : 1);
    });
    if (unknown.size) throw new Error(`Not an AAPOR disposition: ${[...unknown].slice(0, 3).join(', ')}. Use Complete, Partial, Refusal, Non-contact, Other, Unknown household, Unknown eligibility, Unknown other or Not eligible`);
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    if (!total) throw new Error('No case has a disposition');
    if (optNum(e) != null && !(optNum(e) >= 0 && optNum(e) <= 1)) throw new Error('Give e as a share from 0 to 1');
    const r = outcomeRates(counts, { e: optNum(e) }), web = webRates({ siteVisitors: optNum(siteVisitors), surveyVisitors: optNum(surveyVisitors), agreed: optNum(agreed), finished: counts.I || 0 });
    const NAME = { I: 'Complete', P: 'Partial', R: 'Refusal and break-off', NC: 'Non-contact', O: 'Other', UH: 'Unknown household', UR: 'Unknown eligibility', UO: 'Unknown other', NE: 'Not eligible' };
    const rate = k => (r[k] == null ? '—' : pct(r[k])), U = (counts.UH || 0) + (counts.UR || 0) + (counts.UO || 0);
    const webRows = [['View rate', web.view], ['Participation rate', web.participation], ['Completion rate', web.completion]].filter(([, v]) => v != null);
    // a disposition names its cases' rows; the total and every outcome rate all of them; the web rates read the visitor counts given
    const inRun = i => !(ls[i] == null || (ns && !(Number.isFinite(ns[i]) && ns[i] >= 0)));
    const why = new Map(d.rows.flatMap((_, i) => (inRun(i) ? [] : [[i, ['No disposition or count']]])));
    const population = ownPopulation(d, 'response-rate', why, 'Cases with a final disposition.'), pos = positionsIn(population), book = cellBook('Final dispositions');
    const shownCodes = Object.keys(NAME).filter(k => counts[k]), cnt = ns ? 'cases' : 'count';
    traceRows(book, 0, [...shownCodes.map(k => ({ id: k, term: NAME[k], measure: 'Cases', kind: 'descriptive', members: pos(d.rows.flatMap((_, i) => (inRun(i) && dispositionOf(ls[i]) === k ? [i] : []))), stats: { [cnt]: counts[k] } })),
      { term: 'Total', measure: 'Cases', kind: 'descriptive', stats: { [cnt]: total } }], [[], [cnt]]);
    const RATES = [...[1, 2, 3, 4, 5, 6].map(i => `RR${i}`), ...[1, 2, 3, 4].map(i => `COOP${i}`), ...[1, 2, 3].map(i => `REF${i}`), ...[1, 2, 3].map(i => `CON${i}`)];
    traceRows(book, 1, RATES.map(k => (r[k] == null ? null : { id: k, term: k, measure: 'Outcome rate', kind: 'descriptive', stats: { percent: 100 * r[k] } })), [['percent']]);
    return { ...book.done(), population,
      method: `AAPOR Standard Definitions (10th edition, 2023), outcome rates from the final dispositions; e ${r.eGiven ? `${fx(r.e, 3)} as given` : `${fx(r.e, 3)}, the eligible share of the cases of known eligibility`}; cases not eligible are left out of every rate${webRows.length ? '; view, participation and completion rates as CHERRIES defines them' : ''}`,
      n: { used: total, dropped },
      tables: [{ title: 'Final dispositions', header: ['Disposition', 'Code', 'Cases'], rows: [...Object.keys(NAME).filter(k => counts[k]).map(k => [NAME[k], k, String(counts[k])]), ['Total', '', String(total)]] },
        { title: 'Outcome rates', header: ['Rate', 'Value'], rows: [...[1, 2, 3, 4, 5, 6].map(i => [`Response rate ${i} (RR${i})`, rate(`RR${i}`)]), ...[1, 2, 3, 4].map(i => [`Cooperation rate ${i} (COOP${i})`, rate(`COOP${i}`)]),
          ...[1, 2, 3].map(i => [`Refusal rate ${i} (REF${i})`, rate(`REF${i}`)]), ...[1, 2, 3].map(i => [`Contact rate ${i} (CON${i})`, rate(`CON${i}`)])] },
        ...(webRows.length ? [{ title: 'Web survey', header: ['Rate', 'Value'], rows: webRows.map(([k, v]) => [k, pct(v)]) }] : [])],
      sentence: `Of ${total} sampled cases${counts.NE ? ` (${counts.NE} not eligible)` : ''}, ${counts.I || 0} completed the survey${counts.P ? ` and ${counts.P} completed part of it` : ''}: a response rate of ${rate('RR1')} (AAPOR RR1)${counts.P ? `, ${rate('RR2')} counting partial responses (RR2)` : ''}${U ? `, ${rate('RR3')} with e = ${fx(r.e, 3)} (RR3)` : ''}.`,
      plot: null, rates: r,
    };
  },

  likert(d, { items }, { scale = '1-5' }) {
    const k = Number(String(scale).split('-')[1]);
    if (![4, 5, 6, 7].includes(k)) throw new Error(`Unknown scale ${scale}`);
    const rs = items.map(id => ({ label: colOf(d, id).label, ...likertItem(nums(d, id), k) })), shown = rs.filter(r => r.n);
    if (!shown.length) throw new Error(`No answer is on the 1 to ${k} scale`);
    const points = Array.from({ length: k }, (_, i) => String(i + 1)), off = rs.reduce((a, r) => a + r.offScale, 0);
    const answered = d.rows.filter(row => items.some(id => { const v = Number(row[id]); return row[id] !== '' && row[id] != null && Number.isInteger(v) && v >= 1 && v <= k; })).length;
    const top = shown.reduce((a, r) => (r.above > a.above ? r : a));
    // the respondents who answered any item on the scale; an item's cells name those who answered it, a point those who chose it
    const onK = (row, id) => { const v = Number(row[id]); return row[id] !== '' && row[id] != null && Number.isInteger(v) && v >= 1 && v <= k; };
    const why = new Map(d.rows.flatMap((row, i) => (items.some(id => onK(row, id)) ? [] : [[i, ['No answer on the scale']]])));
    const population = ownPopulation(d, 'likert', why, `Respondents who answered at least one item on the 1 to ${k} scale.`), pos = positionsIn(population), mid = (k + 1) / 2;
    const book = cellBook(`Answers on the 1 to ${k} scale`), put = book.table(0);
    items.forEach((id, j) => {
      const r = rs[j], v = nums(d, id), who = test => pos(d.rows.flatMap((_, i) => (Number.isInteger(v[i]) && v[i] >= 1 && v[i] <= k && test(v[i]) ? [i] : [])));
      const row = (sid, measure, stats, ids) => book.row({ id: `${id}|${sid}`, term: r.label, measure, kind: 'descriptive', stats }, ids);
      const all = row('n', 'Answers', { n: r.n, median: r.median, q1: r.q1, q3: r.q3 }, who(() => true));
      put(j, 1, all, 'n');
      if (!r.n) return;
      r.shares.forEach((x, q) => put(j, 2 + q, row(points[q], `Point ${points[q]}`, { percent: 100 * x }, who(y => y === q + 1)), 'percent'));
      put(j, 2 + k, all, 'median', 'q1', 'q3');
      put(j, 3 + k, row('above', 'Above the midpoint', { percent: 100 * r.above }, who(y => y > mid)), 'percent');
      put(j, 4 + k, row('below', 'Below the midpoint', { percent: 100 * r.below }, who(y => y < mid)), 'percent');
    });
    return { ...book.done(), population,
      method: `Likert items on a 1 to ${k} scale: the share of answers at each point, the median and quartiles (R's type 7), and the shares above and below the midpoint${k % 2 ? ` (${(k + 1) / 2} is neither)` : ''}; answers off the scale left out`,
      n: { used: answered, dropped: d.rows.length - answered },
      warnings: off ? [`${off} ${off === 1 ? 'answer is' : 'answers are'} off the 1 to ${k} scale and left out`] : [],
      tables: [{ header: ['Item', 'n', ...points, 'Median (IQR)', 'Above the midpoint', 'Below the midpoint'],
        rows: rs.map(r => [r.label, String(r.n), ...r.shares.map(x => (x == null ? '—' : pct(x))), r.n ? `${fx(r.median, 1)} (${fx(r.q1, 1)} to ${fx(r.q3, 1)})` : '—', r.n ? pct(r.above) : '—', r.n ? pct(r.below) : '—']) }],
      sentence: `${rs.length} ${rs.length === 1 ? 'item' : 'items'} on a 1 to ${k} scale were answered by ${answered} respondents; ${top.label} had the largest share above the midpoint (${pct(top.above)}).`,
      plot: { kind: 'stacked', title: `Answers on the 1 to ${k} scale`, xLabel: 'Share of answers (%)', rows: shown.flatMap(r => r.shares.map((x, i) => ({ label: r.label, series: points[i], value: 100 * x }))) },
    };
  },

  recommendations(d, { rec, outcome, importance, certainty, strength, direction }) {
    const col = id => (id ? labs(d, id) : d.rows.map(() => null)), R = col(rec), O = col(outcome), I = col(importance), C = col(certainty), S = col(strength), D = col(direction);
    const rs = recommendations(d.rows.map((_, i) => ({ rec: R[i], outcome: O[i], importance: I[i], certainty: C[i], strength: S[i], direction: D[i] })));
    if (!rs.length) throw new Error('No row names a recommendation');
    const cap = x => (x ? x[0].toUpperCase() + x.slice(1) : '—'), n = lvl => rs.filter(r => r.certainty === lvl).length;
    const noCritical = rs.filter(r => !r.critical), strongLow = rs.filter(r => r.strength === 'strong' && (r.certainty === 'low' || r.certainty === 'very low'));
    const unread = rs.reduce((a, r) => a + r.unread, 0), mixed = rs.filter(r => r.mixed);
    const used = d.rows.filter((_, i) => R[i] != null).length;
    // a recommendation's count of critical outcomes names its rows rated critical (positions among the rows naming a recommendation)
    const at = R.flatMap((x, i) => (x != null ? [i] : [])), book = cellBook('Recommendations');
    const population = ownPopulation(d, 'recommendations', new Map(R.flatMap((x, i) => (x == null ? [[i, ['No recommendation']]] : []))), 'Rows that name a recommendation.');
    traceRows(book, 0, rs.map(r => ({ id: r.rec, term: r.rec, kind: 'descriptive', members: at.flatMap((i, k) => (String(R[i]).trim() === r.rec && criticalOf(I[i]) ? [k] : [])), stats: { count: r.critical } })), [[], [], [], ['count']]);
    return { ...book.done(), population,
      method: "GRADE: a recommendation's overall certainty of evidence is the lowest certainty among the outcomes the panel rated critical (critical, or 7 to 9); important outcomes do not lower it; strength (strong, or conditional) and direction as the panel set them",
      n: { used, dropped: d.rows.length - used },
      warnings: [...(noCritical.length ? [`No critical outcome: ${noCritical.map(r => r.rec).slice(0, 3).join('; ')}`] : []),
        ...(strongLow.length ? [`${strongLow.length} strong ${strongLow.length === 1 ? 'recommendation rests' : 'recommendations rest'} on low or very low certainty; GRADE expects one of its paradigmatic situations`] : []),
        ...(unread ? [`${unread} certainty ${unread === 1 ? 'cell is' : 'cells are'} not high, moderate, low or very low`] : []),
        ...(mixed.length ? [`Strength or direction differs between the rows of ${mixed.length} ${mixed.length === 1 ? 'recommendation' : 'recommendations'}`] : [])],
      tables: [{ title: 'Recommendations', header: ['Recommendation', 'Direction', 'Strength', 'Certainty of evidence', 'Critical outcomes', 'Lowest'],
        rows: rs.map(r => [r.rec, cap(r.direction), cap(r.strength), cap(r.certainty), String(r.critical), r.lowest || '—']) }],
      sentence: `${rs.length} ${rs.length === 1 ? 'recommendation' : 'recommendations'}, ${rs.filter(r => r.strength === 'strong').length} strong and ${rs.filter(r => r.strength === 'conditional').length} conditional; certainty of evidence high for ${n('high')}, moderate for ${n('moderate')}, low for ${n('low')} and very low for ${n('very low')}.`,
      plot: null, recommendations: rs,
    };
  },

  cinema(d, { comparison, lo, hi, piLo, piHi, side, bias, reporting, indirectness, coherence }, { measure = 'difference', lower = '', upper = '', dbt = '', loops = 'yes' }) {
    const nul = measure === 'ratio' ? 1 : 0, b1 = optNum(lower), b2 = optNum(upper);
    if (!(b1 != null && b2 != null && b1 < nul && nul < b2)) throw new Error(`Give the range of equivalence: a lower and an upper bound on either side of ${nul}`);
    const C = labs(d, comparison), L = nums(d, lo), H = nums(d, hi), PL = piLo ? nums(d, piLo) : null, PH = piHi ? nums(d, piHi) : null, SP = side ? nums(d, side) : null;
    const lv = id => (id ? labs(d, id).map(levelOf) : d.rows.map(() => null)), WB = lv(bias), RB = lv(reporting), IN = lv(indirectness), CO = lv(coherence);
    const NAMES = { no: 'No concerns', some: 'Some concerns', major: 'Major concerns' }, name = l => (l ? NAMES[l] : 'Judge');
    const rows = [], open = [];
    d.rows.forEach((_, i) => {
      if (C[i] == null || !(Number.isFinite(L[i]) && Number.isFinite(H[i]))) return;
      const pi = PL && PH && Number.isFinite(PL[i]) && Number.isFinite(PH[i]) ? [PL[i], PH[i]] : null;
      const lv6 = [WB[i], RB[i], IN[i], imprecision([L[i], H[i]], [b1, b2], nul), heterogeneity([L[i], H[i]], pi, [b1, b2]),
        CO[i] || incoherence({ side: SP && Number.isFinite(SP[i]) ? SP[i] : null, dbt: optNum(dbt), noLoop: loops === 'no' })];
      const conf = confidence(lv6);
      if (!conf) open.push(C[i]);
      rows.push([C[i], ...lv6.map(name), conf ? conf[0].toUpperCase() + conf.slice(1) : 'Open']);
    });
    if (!rows.length) throw new Error('No comparison has a confidence interval');
    const count = c => rows.filter(r => r[7].toLowerCase() === c).length;
    return {
      method: `CINeMA (Nikolakopoulou 2020): imprecision from the 95% CI against the range of equivalence ${fx(b1, 3)} to ${fx(b2, 3)}; heterogeneity from the prediction interval's conclusion against the CI's; incoherence from the SIDE test (no concerns above p 0.10) or the design-by-treatment test${loops === 'no' ? ' (none: no closed loop, so major concerns)' : optNum(dbt) == null ? ' (not given: the reviewer judges)' : ''}; within-study bias, reporting bias and indirectness as the reviewer judged them; confidence from high, one level down per domain with some concerns and two per domain with major concerns`,
      n: { used: rows.length, dropped: d.rows.length - rows.length },
      warnings: open.length ? [`${open.length} ${open.length === 1 ? 'comparison needs' : 'comparisons need'} a reviewer's judgment in at least one domain ("Judge")`] : [],
      tables: [{ header: ['Comparison', 'Within-study bias', 'Reporting bias', 'Indirectness', 'Imprecision', 'Heterogeneity', 'Incoherence', 'Confidence'], rows }],
      sentence: `Of ${rows.length} comparisons, confidence was high for ${count('high')}, moderate for ${count('moderate')}, low for ${count('low')} and very low for ${count('very low')}${open.length ? `; ${open.length} still need a judgment` : ''}.`,
      plot: null,
    };
  },

  diagnostic(d, { test, positive, reference, diseased }, { prevalence = null }) {
    const tv = labs(d, test), rv = labs(d, reference);
    if (!positive || !diseased) throw new Error('Choose the positive result and the target condition');
    const c = { tp: 0, fp: 0, fn: 0, tn: 0 };
    let used = 0;
    tv.forEach((t, i) => { const r = rv[i]; if (t == null || r == null) return; used++; const tp = t === positive, dz = r === diseased; c[tp ? (dz ? 'tp' : 'fp') : (dz ? 'fn' : 'tn')]++; });
    const prev = prevalence != null && prevalence !== '' && Number.isFinite(Number(prevalence)) ? Number(prevalence) : null;
    const r = diagnostic2x2(c, { prevalence: prev != null && prev > 0 && prev < 1 ? prev : null });
    const p = x => [x.est, [x.lo, x.hi]];
    const rows = [
      ['Sensitivity', ...fmtP(r.sensitivity)], ['Specificity', ...fmtP(r.specificity)], ['Positive predictive value', ...fmtP(r.ppv)], ['Negative predictive value', ...fmtP(r.npv)], ['Accuracy', ...fmtP(r.accuracy)],
      est('Positive likelihood ratio', ...p(r.lrPos)), est('Negative likelihood ratio', ...p(r.lrNeg)), est('Diagnostic odds ratio', ...p(r.dor)), est("Youden's J", ...p(r.youden), null, 3),
      ...(r.atPrevalence ? [[`PPV at prevalence ${pct(r.atPrevalence.prevalence)}`, ...fmtP(r.atPrevalence.ppv)], [`NPV at prevalence ${pct(r.atPrevalence.prevalence)}`, ...fmtP(r.atPrevalence.npv)]] : []),
    ].map(x => x.slice(0, 3));
    // a count names its cell's rows (positions among the complete rows); a proportion its denominator (sensitivity the diseased,
    // specificity the others, PPV the positive tests, NPV the others, accuracy all); the ratios all
    const at = []; tv.forEach((t, i) => { if (t != null && rv[i] != null) at.push(i); });
    const where = f => at.flatMap((i, k) => (f(tv[i] === positive, rv[i] === diseased) ? [k] : [])), book = cellBook('Diagnostic accuracy'), putC = book.table(0);
    [[[true, true, 'tp'], [true, false, 'fp']], [[false, true, 'fn'], [false, false, 'tn']]].forEach((row, i) => row.forEach(([tp, dz, key], j) =>
      putC(i, 1 + j, book.row({ id: key.toUpperCase(), group: tp ? `Test ${positive}` : 'Test other', term: dz ? diseased : `Not ${diseased}`, measure: 'Count', kind: 'descriptive', stats: { count: c[key] } }, where((a, b) => a === tp && b === dz)), 'count')));
    const P = (term, x, members) => ({ term, kind: 'model', members, stats: { estimate: 100 * x.est, lo: 100 * x.lo, hi: 100 * x.hi } }), E = (term, x) => ({ term, kind: 'model', stats: { estimate: x.est, lo: x.lo, hi: x.hi } });
    traceRows(book, 1, [P('Sensitivity', r.sensitivity, where((_, dz) => dz)), P('Specificity', r.specificity, where((_, dz) => !dz)), P('Positive predictive value', r.ppv, where(tp => tp)),
      P('Negative predictive value', r.npv, where(tp => !tp)), P('Accuracy', r.accuracy), E('Positive likelihood ratio', r.lrPos), E('Negative likelihood ratio', r.lrNeg), E('Diagnostic odds ratio', r.dor), E("Youden's J", r.youden),
      ...(r.atPrevalence ? [P('PPV at the prevalence', r.atPrevalence.ppv), P('NPV at the prevalence', r.atPrevalence.npv)] : [])]);
    return { ...book.done(),
      method: r.method, n: { used, dropped: d.rows.length - used },
      tables: [{ title: 'Counts', header: ['', `${diseased}`, `Not ${diseased}`], rows: [[`Test ${positive}`, String(c.tp), String(c.fp)], ['Test other', String(c.fn), String(c.tn)]] }, { header: EST.slice(0, 3), rows }],
      sentence: `Against the reference standard, the test had a sensitivity of ${pct(r.sensitivity.est)} (95% CI ${pct(r.sensitivity.lo)} to ${pct(r.sensitivity.hi)}) and a specificity of ${pct(r.specificity.est)} (95% CI ${pct(r.specificity.lo)} to ${pct(r.specificity.hi)}) in ${used} ${observations(d, 'participants', used)}.`,
      plot: null,
    };
  },

  roc(d, { score, reference, diseased }, { direction = '>' }) {
    const s = nums(d, score), rv = labs(d, reference);
    if (!diseased) throw new Error('Choose the target condition');
    const keep = s.map((v, i) => v != null && rv[i] != null);
    const scores = s.filter((_, i) => keep[i]), labels = rv.filter((_, i) => keep[i]).map(v => v === diseased ? 1 : 0);
    const r = roc(scores, labels, { direction });
    const cut = optimalCutoff(r, { method: 'youden' });
    const lab = colOf(d, score).label;
    // the area and the cutoff are of every complete row; the counts and the cutoff's sensitivity name the rows with the condition,
    // its specificity those without
    const pos = labels.flatMap((y, k) => (y ? [k] : [])), neg = labels.flatMap((y, k) => (y ? [] : [k])), book = cellBook(`ROC curve, ${lab}`);
    traceRows(book, 0, [{ term: 'Area under the curve', kind: 'model', stats: { estimate: r.auc.est, lo: r.auc.lo, hi: r.auc.hi } }, { term: 'With the condition', kind: 'descriptive', members: pos, stats: { count: r.nPos } },
      { term: 'Without', kind: 'descriptive', members: neg, stats: { count: r.nNeg } },
      ...(cut.cutoff ? [{ term: 'Cutoff', kind: 'model', stats: { cutoff: cut.threshold } }, { term: 'Sensitivity at cutoff', kind: 'model', members: pos, stats: { percent: 100 * cut.se } },
        { term: 'Specificity at cutoff', kind: 'model', members: neg, stats: { percent: 100 * cut.sp } }] : [])], [['estimate', 'count', 'cutoff', 'percent'], ['lo', 'hi']]);
    return { ...book.done(),
      method: `${r.method}; cutoff by ${cut.method}`, n: { used: scores.length, dropped: d.rows.length - scores.length },
      tables: [{ header: EST, rows: [est('Area under the curve', r.auc.est, [r.auc.lo, r.auc.hi], null, 3), ['With the condition', String(r.nPos), '', ''], ['Without', String(r.nNeg), '', ''],
        ...(cut.cutoff ? [[`Cutoff, ${direction === '<' ? '≤' : '≥'}`, fmtNumber(cut.threshold), '', ''], ['Sensitivity at cutoff', pct(cut.se), '', ''], ['Specificity at cutoff', pct(cut.sp), '', '']] : [])] }],
      sentence: `${lab} discriminated ${diseased} with an area under the ROC curve of ${fx(r.auc.est, 3)} (95% CI ${ci([r.auc.lo, r.auc.hi], 3)}; ${r.nPos} with and ${r.nNeg} without)${cut.cutoff ? `; at ${direction === '<' ? '≤' : '≥'} ${fmtNumber(cut.threshold)} sensitivity was ${pct(cut.se)} and specificity ${pct(cut.sp)}` : ''}.`,
      plot: { kind: 'roc', title: `ROC curve, ${lab}`, points: thin(r.points.map(p => ({ fpr: p.fpr, se: p.se, sp: p.sp, threshold: Number.isFinite(p.threshold) ? p.threshold : null }))), auc: r.auc.est, cutoff: cut.cutoff ? { threshold: cut.threshold, se: cut.se, sp: cut.sp } : null },
    };
  },

  'roc-compare'(d, { scoreA, scoreB, reference, diseased }, { directionA = '>', directionB = '>' }) {
    if (scoreA === scoreB) throw new Error(`Choose two different scores measured in the same ${observations(d)}`);
    const a = nums(d, scoreA), b = nums(d, scoreB), labels = labs(d, reference);
    if (!levelsOf(d, reference).includes(diseased)) throw new Error('Choose an observed target condition');
    const keep = a.map((v, j) => v != null && b[j] != null && labels[j] != null);
    const A = a.filter((_, j) => keep[j]), B = b.filter((_, j) => keep[j]), Y = labels.filter((_, j) => keep[j]).map(v => v === diseased ? 1 : 0);
    const r = rocCompare(A, B, Y, { direction: [directionA, directionB] });
    const ca = roc(A, Y, { direction: directionA }), cb = roc(B, Y, { direction: directionB });
    const curves = [ca, cb].map((c, j) => ({ label: colOf(d, [scoreA, scoreB][j]).label,
      result: { points: thin(c.points.map(p => ({ fpr: p.fpr, se: p.se, sp: p.sp, threshold: Number.isFinite(p.threshold) ? p.threshold : null }))), auc: { est: c.auc.est } } }));
    const book = cellBook('Paired ROC curves'), auc = (term, x, p) => ({ term, kind: 'model', stats: { estimate: x.est, lo: x.lo, hi: x.hi, p } });
    traceRows(book, 0, [auc(`AUC, ${colOf(d, scoreA).label}`, ca.auc), auc(`AUC, ${colOf(d, scoreB).label}`, cb.auc), auc('AUC difference, A − B', r.difference, r.p)]);
    return { ...book.done(), method: r.method, n: { used: Y.length, dropped: d.rows.length - Y.length },
      warnings: Number.isFinite(r.p) ? [] : ['The paired difference has zero or undefined variance; its DeLong p value cannot be estimated.'],
      tables: [{ header: EST, rows: [est(`AUC, ${colOf(d, scoreA).label}`, ca.auc.est, [ca.auc.lo, ca.auc.hi], null, 3),
        est(`AUC, ${colOf(d, scoreB).label}`, cb.auc.est, [cb.auc.lo, cb.auc.hi], null, 3), est('AUC difference, A − B', r.difference.est, [r.difference.lo, r.difference.hi], r.p, 3)] }],
      sentence: `The paired AUC difference was ${fx(r.difference.est, 3)} (95% CI ${ci([r.difference.lo, r.difference.hi], 3)}${Number.isFinite(r.p) ? `; ${pSay(r.p)}` : '; p not estimable'}) in ${Y.length} ${observations(d, 'participants', Y.length)}.`,
      plot: { kind: 'roc-compare', title: 'Paired ROC curves', curves },
    };
  },

  calibration(d, inputs, { evaluation = 'unspecified' }) {
    const { predicted, observed, dropped } = predictionRows(d, inputs);
    const r = calibration(predicted, observed), warnings = evaluationWarnings(evaluation);
    if (![r.intercept.est, r.slope.est, r.intercept.se, r.slope.se].every(Number.isFinite)) warnings.push('Calibration regression is not estimable; grouped observed risks and Brier score remain available.');
    const row = (label, value) => est(label, value.est, [value.lo, value.hi], null, 3);
    // every fit statistic is of all the complete rows; the observed events name the rows with the event; a group its rows (the same
    // equal-size groups by predicted risk as lib/clinical-epi calibration, positions among the complete rows)
    const book = cellBook('Calibration'), E = (term, x) => ({ term, kind: 'model', stats: { estimate: x.est, lo: x.lo, hi: x.hi } }), n = predicted.length;
    traceRows(book, 0, [E('Calibration intercept', r.intercept), E('Calibration slope', r.slope), E('Observed:expected events', r.oe), { term: 'Brier score', kind: 'model', stats: { brier: r.brier } },
      { term: 'Scaled Brier score', kind: 'model', stats: { brier: r.brierScaled } }, { term: 'Observed events', kind: 'descriptive', members: observed.flatMap((y, k) => (y ? [k] : [])), stats: { count: r.events } },
      { term: 'Expected events', kind: 'model', stats: { expected: r.expected } }], [['estimate', 'brier', 'count', 'expected'], ['lo', 'hi']]);
    const order = predicted.map((_, i) => i).sort((i, j) => predicted[i] - predicted[j]), G = Math.min(10, n);
    const slices = Array.from({ length: G }, (_, g) => order.slice(Math.round(g * n / G), Math.round((g + 1) * n / G))).filter(x => x.length);
    if (slices.length === r.groups.length) traceRows(book, 1, r.groups.map((g, k) => ({ id: `Group ${g.group}`, term: `Group ${g.group}`, kind: 'descriptive', members: slices[k],
      stats: { n: g.n, predicted: 100 * g.predicted, percent: 100 * g.observed, lo: 100 * g.lo, hi: 100 * g.hi } })), [['n'], ['predicted'], ['percent'], ['lo', 'hi']]);
    return { ...book.done(), method: `${r.method}; prediction source: ${evaluationLabel(evaluation)} (declared by the researcher)`, n: { used: r.n, dropped }, warnings,
      tables: [{ header: EST.slice(0, 3), rows: [row('Calibration intercept', r.intercept), row('Calibration slope', r.slope), row('Observed:expected events', r.oe),
        ['Brier score', fx(r.brier, 4), ''], ['Scaled Brier score', fx(r.brierScaled, 4), ''], ['Observed events', String(r.events), ''], ['Expected events', fx(r.expected), '']].map(x => x.slice(0, 3)) },
      { title: 'Grouped calibration', header: ['Group', 'n', 'Mean predicted risk', 'Observed risk', '95% CI'], rows: r.groups.map(g => [String(g.group), String(g.n), pct(g.predicted), pct(g.observed), `${pct(g.lo)} to ${pct(g.hi)}`]) }],
      sentence: `Supplied predictions had a Brier score of ${fx(r.brier, 4)}, calibration intercept ${fx(r.intercept.est, 3)} and slope ${fx(r.slope.est, 3)} in ${r.n} ${observations(d, 'participants', r.n)} (${evaluationLabel(evaluation)}).`,
      plot: { kind: 'calibration', title: 'Calibration plot', calibration: r },
    };
  },

  'decision-curve'(d, inputs, { evaluation = 'unspecified' }) {
    const { predicted, observed, dropped } = predictionRows(d, inputs);
    const r = decisionCurve(predicted, observed), book = cellBook('Decision curve');
    // the net benefits are of every complete row; the true and false positives name the rows at or above the threshold with and without
    // the event, up to 1,000 rows (99 thresholds of member lists would otherwise grow a kept result by megabytes; above it they are untraced)
    traceRows(book, 0, r.rows.map(x => ({ id: `Threshold ${x.threshold}`, term: pct(x.threshold), kind: 'model', stats: { model: x.model, all: x.all, none: x.none } })), [['model'], ['all'], ['none']]);
    const putD = book.table(0), at = f => predicted.flatMap((p, k) => (f(p, observed[k]) ? [k] : []));
    if (predicted.length <= 1000) r.rows.forEach((x, i) => { putD(i, 4, book.row({ id: `TP ${x.threshold}`, term: 'True positives', kind: 'descriptive', stats: { count: x.tp } }, at((p, y) => p >= x.threshold && y)), 'count');
      putD(i, 5, book.row({ id: `FP ${x.threshold}`, term: 'False positives', kind: 'descriptive', stats: { count: x.fp } }, at((p, y) => p >= x.threshold && !y)), 'count'); });
    return { ...book.done(), method: `${r.method}; prediction source: ${evaluationLabel(evaluation)} (declared by the researcher)`, n: { used: r.n, dropped }, warnings: evaluationWarnings(evaluation),
      tables: [{ header: ['Threshold', 'Model net benefit', 'Treat all', 'Treat none', 'True positives', 'False positives'], rows: r.rows.map(x => [pct(x.threshold), fx(x.model, 4), fx(x.all, 4), fx(x.none, 4), String(x.tp), String(x.fp)]) }],
      sentence: `Decision-curve net benefit was evaluated from threshold probabilities 1% to 99% in ${r.n} ${observations(d, 'participants', r.n)} (${evaluationLabel(evaluation)}); observed event prevalence was ${pct(r.prevalence)}.`,
      plot: { kind: 'decision-curve', title: 'Decision curve', decisionCurve: r },
    };
  },
  'meta-iv'(d, { study, effect, se, lo, hi, group, moderator }, { scale = 'ratio', method = 'REML', test = 'z' }) {
    if (!['ratio', 'log', 'difference'].includes(scale) || !IV_METHODS[method] || !['z', 'knha'].includes(test)) throw new Error('Choose the scale, the model and the interval');
    if (!se && !(lo && hi)) throw new Error('Choose a standard error column, or both interval columns');
    if (group && moderator) throw new Error('Choose a subgroup or a numeric moderator, not both');
    const col = id => (id ? nums(d, id) : d.rows.map(() => null)), es = col(effect), ss = col(se), ls = col(lo), hs = col(hi), ms = col(moderator);
    const names = study ? labs(d, study) : d.rows.map((_, i) => `Row ${i + 1}`), gs = group ? labs(d, group) : null;
    const { used, left } = ivInputs(d.rows.map((_, i) => ({ effect: es[i], se: ss[i], lo: ls[i], hi: hs[i], label: names[i] ?? `Row ${i + 1}`, group: gs ? gs[i] : null, mod: ms[i] })), { scale });
    if (!used.length) throw new Error(left.length ? `No row can be pooled: ${left[0].reason.toLowerCase()}` : 'No row has an estimate');
    const by = group ? 'group' : moderator ? 'mod' : null, r = poolIv(used, { method, test, by });
    if (!r) throw new Error('The model did not converge');
    const ratio = scale === 'ratio', b = ratio ? Math.exp : v => v, name = colOf(d, effect).label, ee = method === 'EE';
    const hk = test === 'knha' ? `, Hartung–Knapp interval (t on ${r.k - 1} df)` : '';
    const main = [est(`Pooled ${ratio ? name : scale === 'log' ? `log ${name}` : name}`, b(r.mu), [b(r.lo), b(r.hi)], r.p, 3)];
    if (!ee && r.piLo != null) main.push(['Prediction interval', '', ci([b(r.piLo), b(r.piHi)], 3), '']);
    if (r.k > 1) main.push(['Studies', String(r.k), '', ''], [`Q (${r.df} df)`, fx(r.q), '', pv(r.qp)], ['I²', `${fx(r.i2, 1)}%`, '', '']);
    if (!ee && r.k > 1) main.push(['τ²', fx(r.tau2, 4), '', '']);
    const tables = [{ header: ['', ratio ? 'Ratio' : 'Estimate', '95% CI', 'p'], rows: main },
      { title: 'Studies', header: ['Study', ratio ? 'Ratio (95% CI)' : 'Estimate (95% CI)', 'Weight'], rows: used.map((u, i) => [u.label, `${fx(b(u.yi), 3)} (${ci([b(u.yi - Z975 * u.sei), b(u.yi + Z975 * u.sei)], 3)})`, `${fx(r.weights[i], 1)}%`]) }];
    let extra = '';
    if (r.groups) {
      tables.push({ title: `Subgroups by ${colOf(d, group).label}`, header: ['Subgroup', 'Studies', ratio ? 'Ratio (95% CI)' : 'Estimate (95% CI)', 'I²'],
        rows: [...r.groups.map(g => [String(g.level), String(g.k), g.mu == null ? '—' : `${fx(b(g.mu), 3)} (${ci([b(g.lo), b(g.hi)], 3)})`, g.i2 == null ? '—' : `${fx(g.i2, 1)}%`]),
          ...(Number.isFinite(r.qm) ? [[test === 'knha' ? `Subgroup difference, F (${r.qmDf}, ${r.qmDf2} df)` : `Subgroup difference, χ² (${r.qmDf} df)`, '', fx(r.qm), pv(r.qmp)]] : [['Subgroup difference', '', 'not estimable', '']])] });
      if (Number.isFinite(r.qmp)) extra = ` The test of subgroup differences gave ${pSay(r.qmp)}.`;
    }
    if (r.slope != null) {
      tables.push({ title: `Meta-regression on ${colOf(d, moderator).label}`, header: EST, rows: [est(ratio ? `Ratio per unit of ${colOf(d, moderator).label}` : `Change per unit of ${colOf(d, moderator).label}`, b(r.slope), [b(r.slopeLo), b(r.slopeHi)], r.slopeP, 3)] });
      extra = ` Per unit of ${colOf(d, moderator).label} the ${ratio ? 'ratio changed by a factor of' : 'estimate changed by'} ${fx(b(r.slope), 3)} (95% CI ${ci([b(r.slopeLo), b(r.slopeHi)], 3)}).`;
    }
    if (left.length) tables.push({ title: 'Left out', header: ['Row', 'Reason'], rows: left.map(x => [names[x.i] ?? `Row ${x.i + 1}`, x.reason]) });
    const why = new Map(d.rows.map((_, i) => [i, ['No estimate']])); used.forEach(u => why.delete(u.i)); left.forEach(x => why.set(x.i, [x.reason]));
    const population = ownPopulation(d, 'meta-iv', why, 'Rows with an estimate and its standard error or interval.');
    // the pooled numbers are of every study used; a study's row its own; a subgroup its studies; the slope the studies with a moderator
    const pos = positionsIn(population), book = cellBook(name), all = { members: '*' };
    traceRows(book, 0, [{ ...all, term: 'Pooled', measure: `Pooled ${name}`, kind: 'model', stats: { estimate: b(r.mu), lo: b(r.lo), hi: b(r.hi), p: r.p, se: r.se } },
      ...(!ee && r.piLo != null ? [{ term: 'Prediction interval', kind: 'model', stats: { pi_lo: b(r.piLo), pi_hi: b(r.piHi) }, cols: [[], ['pi_lo', 'pi_hi']] }] : []),
      ...(r.k > 1 ? [{ term: 'Studies', kind: 'descriptive', stats: { k: r.k }, cols: [['k']] }, { term: 'Q', stats: { statistic: r.q, df: r.df, p: r.qp } }, { term: 'I²', kind: 'model', stats: { i2: r.i2 }, cols: [['i2']] }] : []),
      ...(!ee && r.k > 1 ? [{ term: 'τ²', kind: 'model', stats: { tau2: r.tau2 }, cols: [['tau2']] }] : [])]);
    traceRows(book, 1, used.map((u, i) => ({ id: `Study|${u.label}`, group: u.label, term: 'Study', measure: name, kind: 'descriptive', members: pos(u.i),
      stats: { estimate: b(u.yi), lo: b(u.yi - Z975 * u.sei), hi: b(u.yi + Z975 * u.sei), se: u.sei, weight: r.weights[i] } })), [['estimate', 'lo', 'hi'], ['weight']]);
    if (r.groups) traceRows(book, 2, [...r.groups.map(g => ({ id: `Subgroup|${g.level}`, group: String(g.level), term: 'Subgroup', measure: name, kind: 'model', members: pos(used.filter(u => u.group === g.level).map(u => u.i)),
      stats: { k: g.k, ...(g.mu == null ? {} : { estimate: b(g.mu), lo: b(g.lo), hi: b(g.hi) }), i2: g.i2 ?? undefined } })),
      ...(Number.isFinite(r.qm) ? [{ term: 'Subgroup difference', members: pos(used.filter(u => u.group != null).map(u => u.i)), stats: { statistic: r.qm, d1: r.qmDf, d2: r.qmDf2 ?? undefined, p: r.qmp }, cols: [[], ['statistic'], ['p']] }] : [null])],
    [['k'], ['estimate', 'lo', 'hi'], ['i2']]);
    if (r.slope != null) traceRows(book, tables.findIndex(t => t.title?.startsWith('Meta-regression')), [{ term: 'Slope', measure: `Per unit of ${colOf(d, moderator).label}`, kind: 'model', members: pos(used.filter(u => u.mod != null).map(u => u.i)),
      stats: { estimate: b(r.slope), lo: b(r.slopeLo), hi: b(r.slopeHi), p: r.slopeP } }]);
    const warnings = [...(left.length ? [`${left.length} ${left.length === 1 ? 'row' : 'rows'} left out (see the table)`] : []), ...(r.groupNote ? [r.groupNote] : []), ...(r.modNote ? [r.modNote] : []),
      ...(r.k < 5 && !ee && method !== 'EE' ? [`${r.k} studies: τ² is poorly estimated${test === 'z' ? '; Hartung–Knapp gives a wider, safer interval' : ''}`] : [])];
    return {
      method: `Inverse-variance meta-analysis (${IV_METHODS[method]}${hk}; as metafor::rma with the standard errors given${ratio ? ' on the log scale; a standard error from an interval is (log upper − log lower) / 3.92' : ''}); I² from Cochran's Q${r.groups ? '; subgroup difference as the moderator test of a meta-regression on the subgroup' : ''}${r.slope != null ? '; the moderator centred on its mean' : ''}`,
      ...book.done(), n: { used: r.k, dropped: d.rows.length - r.k }, population, warnings, tables,
      sentence: `Across ${r.k} ${r.k === 1 ? 'study' : 'studies'}, the pooled ${ratio ? name : 'estimate'} was ${fx(b(r.mu), 3)} (95% CI ${ci([b(r.lo), b(r.hi)], 3)}; ${pSay(r.p)})${r.k > 1 ? `, I² ${fx(r.i2, 1)}%` : ''}${!ee && r.piLo != null ? `, prediction interval ${ci([b(r.piLo), b(r.piHi)], 3)}` : ''}.${extra}`,
      plot: { kind: 'forest', title: `${name} by study`, rows: used.map(u => ({ label: u.label, value: b(u.yi), lo: b(u.yi - Z975 * u.sei), hi: b(u.yi + Z975 * u.sei) })),
        foot: { label: `Pooled (${r.k})`, value: b(r.mu), lo: b(r.lo), hi: b(r.hi), pooled: true }, log: ratio, xLabel: name, labelHead: 'Study' },
      metaIv: { k: r.k, mu: r.mu, se: r.se, tau2: r.tau2, q: r.q, i2: r.i2, scale, method, test },
    };
  },

  'dose-response'(d, { study, dose, effect, lo, hi, se, cases, n, type }, { curve = 'spline3', design = 'ci', method = 'reml', scale = 'ratio', ref = '', per = 1, stage = 'two' }) {
    const K = { linear: null, spline3: 3, spline4: 4 }[curve], one = stage === 'one';
    if (K === undefined || !DR_TYPES[design] || !['reml', 'ml', 'fixed'].includes(method) || !['ratio', 'log'].includes(scale) || !['one', 'two'].includes(stage)) throw new Error('Choose the curve, the design and the model');
    if (!se && !(lo && hi)) throw new Error('Choose a standard error column, or both interval columns');
    const col = id => (id ? nums(d, id) : d.rows.map(() => null)), ds = col(dose), es = col(effect), los = col(lo), his = col(hi), ss = col(se), cs = col(cases), ns = col(n);
    const ids = labs(d, study), ts = type ? labs(d, type) : null, by = new Map(), bad = [];
    d.rows.forEach((_, i) => {
      if (ids[i] == null || !Number.isFinite(ds[i]) || !Number.isFinite(es[i])) return;
      const y = scale === 'ratio' ? (es[i] > 0 ? Math.log(es[i]) : NaN) : es[i];
      if (!Number.isFinite(y)) { bad.push(i); return; }
      const v = Number.isFinite(ss[i]) && ss[i] > 0 ? ss[i] ** 2 : Number.isFinite(los[i]) && Number.isFinite(his[i]) && his[i] > los[i] && (scale === 'log' || los[i] > 0)
        ? ((scale === 'ratio' ? Math.log(his[i]) - Math.log(los[i]) : his[i] - los[i]) / (2 * Z975)) ** 2 : 0;
      if (!by.has(ids[i])) by.set(ids[i], { id: ids[i], type: null, rows: [] });
      const s = by.get(ids[i]); s.rows.push({ dose: ds[i], logrr: y, v, cases: cs[i], n: ns[i], i });
      const t = ts ? drType(ts[i]) : null; if (t && !s.type) s.type = t;
    });
    const studies = [...by.values()].map(s => ({ ...s, type: s.type || design }));
    if (!studies.length) throw new Error('No row has a study, a dose and a relative risk');
    const allDoses = studies.flatMap(s => s.rows.map(r => r.dose));
    const knots = K ? knotsOf(allDoses, K) : null;
    if (knots && new Set(knots).size < K) throw new Error(`The doses have too few distinct values for ${K} knots; choose fewer knots or the linear trend`);
    const fit = doseResponseFit(studies, { knots, method, proc: one ? '1stage' : '2stage' });
    if (!fit.pooled && one && fit.fits.length) throw new Error('The doses of all the studies together cannot estimate the curve: choose fewer knots or the linear trend');
    if (!fit.pooled) throw new Error(fit.left.length ? `No study can be fitted: ${fit.left[0].reason.toLowerCase()}` : 'No study can be fitted');
    if (!fit.pooled.beta.every(Number.isFinite)) throw new Error('The model did not converge');
    const lowest = Math.min(...allDoses), top = Math.max(...allDoses), r0 = optNum(ref) ?? lowest, unit = colOf(d, dose).label, P = fit.pooled;
    const step = Number(optNum(per) ?? 1);
    if (!(step > 0)) throw new Error('The linear trend increment must be above 0');
    const rows = [], specs = [], lohi = c => ({ lo: c[0], hi: c[1] });
    if (!knots) {
      const b = P.beta[0], s = Math.sqrt(P.vcov[0][0]), z = b / s, p = pchisqUpper(z * z, 1);
      rows.push(est(`Relative risk per ${fx(step, 2)} ${unit}`, Math.exp(b * step), [Math.exp((b - Z975 * s) * step), Math.exp((b + Z975 * s) * step)], p, 3));
      specs.push({ term: `Per ${step}`, measure: 'Relative risk', kind: 'model', stats: { estimate: Math.exp(b * step), ...lohi([Math.exp((b - Z975 * s) * step), Math.exp((b + Z975 * s) * step)]), p } });
    } else {
      for (const x of reportDoses(r0, top)) { const [q] = predictDose(fit, [x], r0); rows.push(est(`${unit} ${fx(x, 2)} against ${fx(r0, 2)}`, q.rr, [q.lo, q.hi], null, 3));
        specs.push({ term: `At ${x}`, measure: `Relative risk against ${r0}`, kind: 'model', stats: { estimate: q.rr, lo: q.lo, hi: q.hi } }); }
      const nl = nonlinearityTest(fit); if (nl) { rows.push([`Non-linearity, χ² (${nl.df} df)`, fx(nl.chisq), '', pv(nl.p)]); specs.push({ term: 'Non-linearity', stats: { statistic: nl.chisq, df: nl.df, p: nl.p } }); }
    }
    const qt = P.qtest, i2 = qt && qt.Q > 0 ? Math.max(0, (qt.Q - qt.df) / qt.Q) * 100 : null;
    if (qt) { rows.push([`Q (${qt.df} df)`, fx(qt.Q), '', pv(qt.p)], ['I²', `${fx(i2, 1)}%`, '', '']); specs.push({ term: 'Q', stats: { statistic: qt.Q, df: qt.df, p: qt.p } }, { term: 'I²', kind: 'model', stats: { i2: i2 ?? undefined }, cols: [['i2']] }); }
    if (P.Psi && method !== 'fixed') specs.push(knots ? null : { term: 'τ²', kind: 'model', stats: { tau2: P.Psi[0][0] }, cols: [['tau2']] });   // a spline's variances print together: not traced
    if (P.Psi && method !== 'fixed') rows.push([knots ? 'Between-study variances (Ψ diagonal)' : 'τ²', P.Psi.map((rw, i) => fx(rw[i], 5)).join(', '), '', '']);
    const tables = [{ header: EST, rows },
      { title: 'Studies', header: ['Study', 'Design', 'Referent dose', 'Doses', 'Covariance'], rows: fit.fits.map(f => { const s = studies.find(x => x.id === f.id); return [f.id, DR_TYPES[s.type], fx(f.refDose, 2), String(f.k + 1), fit.independent.includes(f.id) ? 'Independent' : 'Greenland–Longnecker']; }) },
      ...(fit.left.length ? [{ title: 'Left out', header: ['Study', 'Reason'], rows: fit.left.map(x => [x.id, x.reason]) }] : [])];
    const grid = Array.from({ length: 61 }, (_, i) => r0 + (top - r0) * i / 60), pr = predictDose(fit, grid, r0);
    const warnings = [...(fit.left.length ? [`${fit.left.length} ${fit.left.length === 1 ? 'study' : 'studies'} left out (see the table)`] : []),
      ...(fit.independent.length ? [`${fit.independent.length} ${fit.independent.length === 1 ? 'study has' : 'studies have'} no cases or sizes: their log relative risks are taken as independent`] : []),
      ...(bad.length ? [`${bad.length} ${bad.length === 1 ? 'row has' : 'rows have'} a relative risk that is not above 0 and ${bad.length === 1 ? 'was' : 'were'} left out`] : []),
      ...(P.single ? ['One study: its own curve, not a meta-analysis'] : []),
      ...(P.converged === false ? ['The between-study covariance may not have reached its maximum: compare with the common-effect model'] : []),
      ...(!P.single && method !== 'fixed' && fit.fits.length < 2 * P.beta.length + 1 ? [`${fit.fits.length} studies for ${P.beta.length * (P.beta.length + 1) / 2} between-study (co)variances: the random effects are poorly identified; consider the common-effect model or fewer knots`] : [])];
    const how = { reml: 'random effects, REML', ml: 'random effects, ML', fixed: 'common effect' }[method];
    const basis = knots ? `a restricted cubic spline of ${unit} with knots at ${knots.map(k => fx(k, 2)).join(', ')} (percentiles ${({ 3: '10, 50, 90', 4: '5, 35, 65, 95' })[K]})` : `${unit} (linear trend)`;
    const why = new Map(d.rows.map((_, i) => [i, ['No study, dose or relative risk']])), fitted = new Set(fit.fits.map(f => f.id));
    for (const s of studies) for (const r of s.rows) { if (fitted.has(s.id)) why.delete(r.i); else why.set(r.i, [fit.left.find(x => x.id === s.id)?.reason || 'Study left out']); }
    for (const i of bad) why.set(i, ['The relative risk is not above 0']);
    const population = ownPopulation(d, 'dose-response', why, 'The rows of every study that could be fitted.'), pos = positionsIn(population), book = cellBook(unit);
    traceRows(book, 0, specs);
    traceRows(book, 1, fit.fits.map(f => ({ id: `Study|${f.id}`, group: String(f.id), term: 'Study', measure: 'Referent and doses', kind: 'descriptive', members: pos(studies.find(x => x.id === f.id).rows.map(r => r.i)),
      stats: { dose: f.refDose, count: f.k + 1 } })), [[], ['dose'], ['count'], []]);
    const first = rows[0];
    return {
      method: one ? `One-stage dose-response meta-analysis (as dosresmeta, proc "1stage"): the log relative risks of every study to its referent with the Greenland–Longnecker covariance, fitted at once as a linear mixed model on ${basis}, centred on each study's referent, with study-level random coefficients (${how}); a study with fewer non-referent doses than coefficients still informs the curve`
        : `Two-stage dose-response meta-analysis (as dosresmeta, proc "2stage"): per study the log relative risks to its referent with the Greenland–Longnecker covariance, a generalized least squares fit on ${basis}, centred on the referent; then a multivariate meta-analysis of the coefficients (${how}, as mixmeta)`,
      ...book.done(), n: { used: population.used, dropped: population.dropped }, population, warnings, tables,
      sentence: knots ? `Across ${fit.fits.length} studies the pooled curve of ${unit} (${K} knots) gave a relative risk of ${first[1]} (95% CI ${first[2]}) at ${fx(reportDoses(r0, top)[0], 2)} against ${fx(r0, 2)}; the test of non-linearity had ${pSay(nonlinearityTest(fit)?.p)}.`
        : `Across ${fit.fits.length} studies the relative risk per ${fx(step, 2)} ${unit} was ${first[1]} (95% CI ${first[2]}; ${pSay(pchisqUpper((P.beta[0] / Math.sqrt(P.vcov[0][0])) ** 2, 1))}).`,
      plot: { kind: 'dose-curve', title: `Pooled dose-response of ${unit}`, curve: pr.map(q => [q.dose, q.rr, q.lo, q.hi]), xLabel: unit, yLabel: `Relative risk against ${fx(r0, 2)}` },
      doseResponse: { knots, beta: P.beta, vcov: P.vcov, Psi: P.Psi, ref: r0, method, curve, stage },
    };
  },

  // Proportions with moderators (rma.glmm(measure = "PLO", mods = …), lib/meta-glmm.mjs): one row per study with its events and total, the
  // moderators as columns (a category against its reference level, a number per a chosen unit), complete cases. The terms tested together
  // by their Wald χ² and, if asked, by permutation; the pooled proportion of the same rows and each category level's own pool.
  'glmm-metareg'(d, { study, events, total, predictors, tested: tested0, refs = {}, per = {} }, { permutations = 0, seed = 1, perms = null }) {
    const preds = predictors.filter(p => p !== events && p !== total && p !== study);
    if (!preds.length) throw new Error('Choose at least one moderator');
    const tested = tested0?.length ? tested0 : preds;
    for (const t of tested) if (!preds.includes(t)) throw new Error(`${colOf(d, t).label} is tested but not a moderator`);
    const B = Math.round(Number(permutations) || 0), sd = Math.round(Number(seed));
    if (!(B >= 0 && B <= 9999)) throw new Error('Permutations: a whole number from 0 to 9,999');
    if (B && !Number.isFinite(sd)) throw new Error('Seed: a whole number');
    const unit = id => { const u = Number(per[id] ?? 1); if (!(u > 0)) throw new Error(`Per, ${colOf(d, id).label}: a number above 0`); return u; };
    const specs = preds.map(id => isNumericCol(colOf(d, id)) ? { column: id, type: 'numeric' } : { column: id, type: 'categorical', reference: refs[id] || undefined });
    const rows = modelRows(d, [events, total, ...preds]);
    for (const s of specs) if (s.type === 'numeric') { const u = unit(s.column); if (u !== 1) for (const r of rows) if (r[s.column] != null) r[s.column] /= u; }
    const ok = rows.map(r => Number.isInteger(r[events]) && Number.isInteger(r[total]) && r[total] > 0 && r[events] >= 0 && r[events] <= r[total]);
    const kept = rows.map((r, i) => (ok[i] ? r : { ...r, [events]: null }));
    const m = designMatrix(kept, events, specs, { offset: total });
    const k = m.X.length, p = m.X[0]?.length || 0;
    if (k < p + 2) throw new Error(`${k} ${k === 1 ? 'study has' : 'studies have'} complete rows; at least ${p + 2} are needed for ${p - 1} ${p === 2 ? 'term' : 'terms'}`);
    for (const s of specs) if (s.type === 'categorical' && m.levels[s.column].levels.length < 2) throw new Error(`${colOf(d, s.column).label} has one level among the complete rows`);
    const xs = m.y, ns = m.offset, testedIdx = m.columns.map((c, j) => (tested.includes(c.term) ? j : -1)).filter(j => j >= 0);
    const fit = glmmMetaRegression(xs, ns, m.X, testedIdx, { permutations: B, seed: sd, perms });
    if (!fit) throw new Error('The model did not converge, or a moderator is the same in every study left');
    const pool = poolGlmm(xs.map((x, i) => [x, ns[i]]));
    const label = id => colOf(d, id).label, unitSay = id => (unit(id) === 1 ? '' : ` (per ${fx(unit(id), unit(id) % 1 ? 2 : 0)})`);
    const termLabel = c => (c.level != null ? `${label(c.term)}: ${c.level}` : `${label(c.term)}${unitSay(c.term)}`);
    const why = new Map(), used = new Set(m.rowIndex);
    d.rows.forEach((_, i) => { if (!used.has(i)) why.set(i, [ok[i] ? 'A moderator is missing' : 'Events and total are not whole numbers with 0 ≤ events ≤ total']); });
    const population = ownPopulation(d, 'glmm-metareg', why, 'Complete cases: events, total and every moderator.');
    const terms = [], termSpecs = [];
    for (const s of specs) {
      if (s.type === 'categorical') { terms.push([`${label(s.column)}: ${m.levels[s.column].reference}`, 'reference', '', '']); termSpecs.push(null); }
      m.columns.forEach((c, j) => { if (c.term !== s.column) return; const e = fit.coef[j];
        terms.push(e.separated ? [termLabel(c), `not estimable (${e.beta < 0 ? 'no events' : 'all events'})`, '', ''] : [termLabel(c), fx(Math.exp(e.beta), 3), ci([Math.exp(e.lo), Math.exp(e.hi)], 3), pv(e.p)]);
        termSpecs.push(e.separated ? null : { id: `${c.term}=${c.level ?? ''}`, term: termLabel(c), measure: 'Odds ratio', kind: 'model', stats: { estimate: Math.exp(e.beta), lo: Math.exp(e.lo), hi: Math.exp(e.hi), p: e.p } }); });
    }
    const testedSay = [...new Set(testedIdx.map(j => m.columns[j].term))].map(label).join(', ');
    const perm = fit.permutations ? { p: fit.permP, say: `${pv(fit.permP)} (${fit.refits} of ${fit.permutations} refits)` } : null;
    const levels = specs.filter(s => s.type === 'categorical').flatMap(s => m.levels[s.column].levels.map(l => {
      const idx = m.rowIndex.map((_, i) => i).filter(i => kept[m.rowIndex[i]][s.column] === l), r = idx.length >= 2 ? poolGlmm(idx.map(i => [xs[i], ns[i]])) : null;
      return { term: s.column, level: l, k: idx.length, events: idx.reduce((a, i) => a + xs[i], 0), n: idx.reduce((a, i) => a + ns[i], 0), r };
    }));
    const tables = [
      { title: 'Pooled proportion', header: ['Studies', 'Events / total', 'Proportion (95% CI)', '95% PI', 'τ²', 'I²'],
        rows: pool ? [[String(k), `${xs.reduce((a, b) => a + b, 0)} / ${ns.reduce((a, b) => a + b, 0)}`, `${pct(pool.estimate)} (${pct(pool.lo)} to ${pct(pool.hi)})`, `${pct(pool.pi_lo)} to ${pct(pool.pi_hi)}`, fx(pool.tau2, 3), `${fx(pool.i2, 1)}%`]] : [[String(k), '', 'did not converge', '', '', '']] },
      { title: 'Moderators', header: ['Term', 'Odds ratio', '95% CI', 'p'], rows: terms },
      { title: 'Test of the tested terms', header: ['Tested', 'Wald χ² (df)', 'p', ...(perm ? ['Permutation p'] : []), 'τ²'],
        rows: [[testedSay, `${fx(fit.W)} (${fit.df})`, pv(fit.p), ...(perm ? [perm.say] : []), fx(fit.tau2, 3)]] },
      ...(levels.length ? [{ title: 'Pooled by level', header: ['Level', 'Studies', 'Events / total', 'Proportion (95% CI)', 'τ²'],
        rows: levels.map(v => [`${label(v.term)}: ${v.level}`, String(v.k), `${v.events} / ${v.n}`, v.r ? `${pct(v.r.estimate)} (${pct(v.r.lo)} to ${pct(v.r.hi)})` : v.k === 1 ? `${pct(v.events / v.n)}, one study` : '—', v.r ? fx(v.r.tau2, 3) : '—']) }] : []),
    ];
    // the pool, the moderators and the test are of every study used; a level's pool of its own studies (positions among the population's rows)
    const book = cellBook(label(events)), pos = positionsIn(population), pc100 = x => (typeof x === 'number' ? 100 * x : undefined);
    if (pool) traceRows(book, 0, [{ term: 'Pooled proportion', kind: 'model', stats: { k, events: xs.reduce((a, b) => a + b, 0), n: ns.reduce((a, b) => a + b, 0), estimate: pc100(pool.estimate), lo: pc100(pool.lo), hi: pc100(pool.hi),
      pi_lo: pc100(pool.pi_lo), pi_hi: pc100(pool.pi_hi), tau2: pool.tau2, i2: pool.i2 } }], [['events', 'n'], ['estimate', 'lo', 'hi'], ['pi_lo', 'pi_hi'], ['tau2'], ['i2']]);
    traceRows(book, 1, termSpecs);
    traceRows(book, 2, [{ term: 'Test of the tested terms', measure: testedSay, stats: { statistic: fit.W, df: fit.df, p: fit.p, ...(perm ? { p_p: fit.permP, refits: fit.refits, permutations: fit.permutations } : {}), tau2: fit.tau2 } }],
      [['statistic', 'df'], ['p'], ...(perm ? [['p_p', 'refits', 'permutations']] : []), ['tau2']]);
    if (levels.length) traceRows(book, 3, levels.map(v => ({ id: `${v.term}=${v.level}`, group: String(v.level), term: label(v.term), measure: 'Pooled proportion', kind: 'descriptive',
      members: pos(m.rowIndex.filter(ri => kept[ri][v.term] === v.level)),
      stats: { k: v.k, events: v.events, n: v.n, ...(v.r ? { estimate: pc100(v.r.estimate), lo: pc100(v.r.lo), hi: pc100(v.r.hi), tau2: v.r.tau2 } : v.k === 1 ? { estimate: 100 * v.events / v.n } : {}) } })),
    [['k'], ['events', 'n'], ['estimate', 'lo', 'hi'], ['tau2']]);
    const sepSay = fit.separated.map(j => termLabel(m.columns[j]));
    const plotRows = m.columns.map((c, j) => ({ c, e: fit.coef[j] })).filter(({ c, e }) => c.term != null && !e.separated).map(({ c, e }) => ({ label: termLabel(c), value: Math.exp(e.beta), lo: Math.exp(e.lo), hi: Math.exp(e.hi) }));
    return {
      method: `Binomial–normal meta-regression of the proportion (as metafor rma.glmm, measure "PLO": lme4's glmer with 7-point adaptive quadrature, ML), ${preds.map(label).join(', ')} as moderators (complete cases; a category against its reference level); odds ratios with Wald z intervals; the Wald χ² of ${testedSay} together` +
        (perm ? `, and a permutation test: ${fit.permutations} permutations of ${testedSay} across studies with the other moderators kept (seed ${sd}), p = (refits at or above the observed χ² + 1) / (refits + 1)` : '') + '; the pooled proportion and each level\'s pool by the same model without moderators',
      ...book.done(), n: { used: population.used, dropped: population.dropped }, population,
      warnings: [...(k < 10 * (p - 1) ? [`${k} studies for ${p - 1} ${p === 2 ? 'term' : 'terms'}: fewer than ten studies a term`] : []), ...(sepSay.length ? [`${sepSay.join(', ')}: ${sepSay.length === 1 ? 'every study at this level has' : 'every study at these levels has'} no events (or all), so ${sepSay.length === 1 ? 'its odds ratio is' : 'their odds ratios are'} not estimable; the model is the limit, the other studies without ${sepSay.length === 1 ? 'that term' : 'those terms'}, and the Wald df counts ${sepSay.length === 1 ? 'it' : 'them'} as rma.glmm does${fit.dfEstimable === 0 ? ' (no tested term is estimable)' : fit.dfEstimable != null ? ` (on the ${fit.dfEstimable} estimable df, ${pSay(fit.pEstimable)})` : ''}`] : []), ...(perm && fit.refits < fit.permutations ? [`${fit.permutations - fit.refits} permutation refits did not converge and are not counted`] : [])],
      tables,
      sentence: `In ${k} studies, the Wald test of ${testedSay} gave χ² ${fx(fit.W)} on ${fit.df} df (${pSay(fit.p)}${perm ? `; permutation ${pSay(perm.p)}` : ''}); τ² ${fx(fit.tau2, 3)}.`,
      plot: { kind: 'forest', title: 'Odds ratios of the moderators', rows: plotRows, log: true, xLabel: 'Odds ratio', labelHead: 'Term' },
      glmmMetareg: { terms: m.columns.map((c, j) => ({ term: c.term, level: c.level, ...fit.coef[j], or: Math.exp(fit.coef[j].beta) })), tested: testedIdx, W: fit.W, df: fit.df, p: fit.p, tau2: fit.tau2, vb: fit.vb,
        ...(perm ? { permutations: fit.permutations, refits: fit.refits, atLeast: fit.atLeast, permP: fit.permP } : {}),
        pool: pool ? { estimate: pool.estimate, lo: pool.lo, hi: pool.hi, piLo: pool.pi_lo, piHi: pool.pi_hi, tau2: pool.tau2, i2: pool.i2 } : null,
        levels: levels.map(v => ({ term: v.term, level: v.level, k: v.k, ...(v.r ? { estimate: v.r.estimate, lo: v.r.lo, hi: v.r.hi, piLo: v.r.pi_lo, piHi: v.r.pi_hi, tau2: v.r.tau2 } : {}) })) },
    };
  },

  'prediction-binary': (d, inputs, options) => predictionResult(d, 'binary', inputs, options),
  'prediction-continuous': (d, inputs, options) => predictionResult(d, 'continuous', inputs, options),
};

function predictionResult(d, family, inputs, options) {
  const prediction = developPrediction(d, family, inputs, options), p = prediction.performance, label = id => colOf(d, id).label;
  const measure = family === 'binary' ? 'Logit coefficient' : 'Coefficient';
  const tables = [{ title: 'Frozen development model', header: ['Term', measure], rows: prediction.model.coefficients.map(c => [c.term == null ? 'Intercept' : `${label(c.term)}${c.level == null ? '' : `: ${c.level}`}`, fx(c.estimate, 5)]) }];
  const metricRows = family === 'binary' ? [
    ['Events', x => String(x.events)], ['AUC', x => fx(x.auc.auc.est, 3)], ['Brier score', x => fx(x.calibration.brier, 4)],
    ['Log loss', x => fx(x.logLoss, 4)], ['Calibration intercept', x => fx(x.calibration.intercept.est, 3)], ['Calibration slope', x => fx(x.calibration.slope.est, 3)],
  ] : [['RMSE', x => fx(x.rmse, 4)], ['MAE', x => fx(x.mae, 4)], ['R²', x => fx(x.r2, 4)], ['Mean observed', x => fx(x.meanObserved, 4)], ['Mean predicted', x => fx(x.meanPredicted, 4)]];
  tables.push({ title: 'Development and validation performance', header: ['Measure', 'Development (apparent)', `${prediction.model.split.evaluation === 'external' ? 'External' : 'Held-out'} validation`],
    rows: [['n', String(p.development.n), String(p.validation.n)], ...metricRows.map(([name, value]) => [name, value(p.development), value(p.validation)])] });
  if (family === 'binary' && ![p.validation.calibration.intercept.est, p.validation.calibration.slope.est].every(Number.isFinite)) prediction.warnings.push('Validation calibration regression is not estimable; Brier score and grouped observed risks remain available.');
  const plot = family === 'binary' ? { kind: 'calibration', title: 'Validation calibration', calibration: p.validation.calibration, note: 'Grouped validation observations; predictions from frozen development coefficients.' }
    : { kind: 'scatter', title: 'Validation predictions', points: thin(prediction.predictions.map(r => [r.observed, r.predicted])), xLabel: `Observed ${label(inputs.y)}`, yLabel: `Predicted ${label(inputs.y)}`, line: { intercept: 0, slope: 1 } };
  // the coefficients are of the development rows; each performance column names its partition's rows, the events its rows with the event
  const inc = prediction.population.included, part = w => inc.flatMap((x, k) => (x.partition === w ? [k] : [])), book = cellBook('Prediction model');
  traceRows(book, 0, prediction.model.coefficients.map((c, i) => ({ id: `Coefficient ${i}`, term: tables[0].rows[i][0], kind: 'model', members: part('development'), stats: { estimate: c.estimate } })), [['estimate']]);
  const ys = labs(d, inputs.y), putP = book.table(1);
  const KEYS = family === 'binary' ? [x => ({ auc: x.auc.auc.est }), x => ({ brier: x.calibration.brier }), x => ({ logloss: x.logLoss }), x => ({ cal_int: x.calibration.intercept.est }), x => ({ cal_slope: x.calibration.slope.est })]
    : [x => ({ rmse: x.rmse }), x => ({ mae: x.mae }), x => ({ r2: x.r2 }), x => ({ mean_obs: x.meanObserved }), x => ({ mean_pred: x.meanPredicted })];
  ['development', 'validation'].forEach((w, j) => {
    const x = p[w], stats = Object.assign({ n: x.n }, ...KEYS.map(f => f(x))), id = book.row({ id: w, group: w === 'development' ? 'Development' : 'Validation', term: 'Performance', kind: 'model', stats }, part(w));
    putP(0, 1 + j, id, 'n');
    if (family === 'binary') putP(1, 1 + j, book.row({ id: `${w}|events`, group: w, term: 'Events', kind: 'descriptive', stats: { count: x.events } }, inc.flatMap((r, k) => (r.partition === w && ys[r.index] === inputs.event ? [k] : []))), 'count');
    KEYS.forEach((f, m) => { const [key] = Object.keys(f(x)); if (Number.isFinite(stats[key])) putP(1 + m + (family === 'binary' ? 1 : 0), 1 + j, id, key); });
  });
  const metric = family === 'binary' ? `AUC ${fx(p.validation.auc.auc.est, 3)} and Brier score ${fx(p.validation.calibration.brier, 4)}` : `RMSE ${fx(p.validation.rmse, 4)} and MAE ${fx(p.validation.mae, 4)}`;
  return { ...book.done(), method: `${family === 'binary' ? 'Logistic regression by IRLS' : 'Ordinary least squares'}; predictors specified before fitting; complete cases; ${prediction.model.split.method === 'random' ? `seeded disjoint split (seed ${prediction.model.split.seed})` : 'explicit disjoint partition'}; development-only categorical encoding; saved coefficients applied without refitting to validation`,
    tables, plot, prediction, population: { idKind: idKindOf(d), ...prediction.population }, warnings: prediction.warnings,
    n: { used: prediction.population.used, dropped: prediction.population.dropped },
    sentence: `A prespecified ${family === 'binary' ? 'binary logistic' : 'continuous linear'} prediction model was developed in ${p.development.n} observations and evaluated without refitting in ${p.validation.n} ${prediction.model.split.evaluation === 'external' ? 'external-cohort' : 'held-out'} observations: ${metric}.` };
}

const evaluationLabel = x => ({ apparent: 'development sample', 'held-out': 'held-out sample', external: 'external cohort', unspecified: 'prediction source not specified' }[x] || 'prediction source not specified');
const evaluationWarnings = x => ['This analysis evaluates supplied predictions; it does not train, split or validate the provenance of a model.',
  ...(!x || x === 'unspecified' ? ['Specify whether predictions come from development data, a held-out sample or an external cohort.'] : x === 'apparent' ? ['Performance in the development sample can be optimistic; it is not held-out validation.'] : [])];
function predictionRows(d, { predicted: id, reference, diseased }) {
  const values = nums(d, id), labels = labs(d, reference);
  if (!levelsOf(d, reference).includes(diseased)) throw new Error('Choose an observed event level');
  if (levelsOf(d, reference).length !== 2) throw new Error('The observed outcome must have two levels');
  const keep = values.map((p, j) => p != null && labels[j] != null);
  const predicted = values.filter((_, j) => keep[j]), observed = labels.filter((_, j) => keep[j]).map(v => v === diseased ? 1 : 0);
  if (predicted.some(p => p < 0 || p > 1)) throw new Error('Predicted risks must be probabilities from 0 to 1');
  if (predicted.length < 2 || !observed.includes(0) || !observed.includes(1)) throw new Error('Complete cases must include an event and a non-event');
  return { predicted, observed, dropped: d.rows.length - predicted.length };
}

const fmtP = x => [pct(x.est), `${pct(x.lo)} to ${pct(x.hi)}`];

/** Values of `y` split by the levels of `group`; rows missing either are dropped and counted. */
export function split(d, y, group) {
  const v = nums(d, y), g = labs(d, group);
  const names = [...new Set(g.filter((x, i) => x != null && v[i] != null))].sort(levelSort);
  // ix: each value's position among the rows used, which are the population's included rows in order (complete cases of y and group)
  const pos = []; let at = 0;
  for (let i = 0; i < v.length; i++) pos.push(v[i] != null && g[i] != null ? at++ : -1);
  const groups = names.map(name => ({ name, values: v.filter((x, i) => x != null && g[i] === name), ix: pos.filter((p, i) => p >= 0 && g[i] === name) }));
  const used = groups.reduce((n, x) => n + x.values.length, 0);
  return { groups, dropped: d.rows.length - used };
}
function groupSummary(groups) {
  return { header: ['Group', 'n', 'Mean (SD)', 'Median [IQR]'], rows: groups.map(g => { const r = describeWithCI(g.values); return [g.name, String(r.n), `${fx(r.mean?.estimate)} (${fx(r.sd)})`, `${fx(r.median?.estimate)} [${fx(r.q1)}, ${fx(r.q3)}]`]; }) };
}
const stripPlot = (label, groups) => ({ kind: 'strip', title: label, groups: groups.map(g => ({ name: g.name, values: thin(g.values, 1000) })), xLabel: label });
function fitLine(pts) {
  const n = pts.length; if (n < 2) return null;
  const mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n;
  let sxx = 0, sxy = 0; for (const [x, y] of pts) { sxx += (x - mx) ** 2; sxy += (x - mx) * (y - my); }
  if (!(sxx > 0)) return null;
  const slope = sxy / sxx; return { slope, intercept: my - slope * mx };
}

// ---- regression ---------------------------------------------------------------------------

/** Rows for the regression module: numbers for numeric columns, trimmed text (or null) otherwise. */
/**
 * The Cox model (kind cox) or conditional logistic regression (kind clogit: every row at one time, the matched set the stratum) by
 * lib/cox.mjs, which gives survival::coxph's and survival::clogit's numbers: hazard or odds ratios with Wald intervals, the three global tests.
 */
function coxModel(d, { time, event, eventLevel, predictors, strata, ties, matched }) {
  const preds = predictors.filter(p => p !== time && p !== event && p !== strata);
  if (!preds.length) throw new Error('Choose at least one predictor');
  if (!eventLevel) throw new Error(matched ? 'Choose which level is a case' : 'Choose which level is the event');
  const specs = preds.map(id => (isNumericCol(colOf(d, id)) ? { column: id, type: 'numeric' } : { column: id, type: 'categorical' }));
  const rows = modelRows(d, [event, ...preds, ...(time ? [time] : []), ...(strata ? [strata] : [])]).map(r => (matched ? { ...r, __one: 1 } : r));
  const ev = r => (r[event] == null ? null : r[event] === eventLevel ? 1 : 0);
  const m = coxRegression(rows, matched ? '__one' : time, ev, specs, { strata, ties, proportional: !matched });
  const label = id => colOf(d, id).label, measure = matched ? 'Odds ratio' : 'Hazard ratio';
  const termLabel = c => (c.level != null ? `${label(c.term)}: ${c.level}` : label(c.term));
  const out = [], outSpecs = [];
  for (const s of m.specs) {
    const lv = s.type === 'categorical' ? m.levels[s.column] : null;
    if (lv) { out.push([`${label(s.column)}: ${lv.reference}`, 'reference', '', '']); outSpecs.push(null); }
    for (const c of m.coefficients.filter(x => x.term === s.column)) { out.push([termLabel(c), fx(c.hr, 3), ci(c.ci, 3), pv(c.p)]);
      outSpecs.push({ id: `${c.term}=${c.level ?? ''}`, term: termLabel(c), measure, kind: 'model', stats: { estimate: c.hr, lo: c.ci?.[0], hi: c.ci?.[1], p: c.p } }); }
    for (const c of m.notEstimable.filter(x => x.term === s.column)) { out.push([termLabel(c), 'not estimable', '', '']); outSpecs.push(null); }
  }
  const k = m.coefficients.length, t = m.tests;
  // the events (cases) as positions among the rows the model used (lib/dataset-result-rows.mjs subsets)
  const usedIx = rows.flatMap((r, i) => ([event, ...preds, ...(time ? [time] : []), ...(strata ? [strata] : [])].every(id => r[id] != null) ? [i] : []));
  const evIx = usedIx.flatMap((i, j) => (ev(rows[i]) === 1 ? [j] : []));
  const fit = [[matched ? 'Cases' : 'Events', String(m.events), '', ''], ...(strata ? [[matched ? 'Matched sets' : 'Strata', String(m.strata), '', '']] : []),
    [`Likelihood ratio χ² (${k} df)`, fx(t.lr.chisq), '', pv(t.lr.p)], [`Wald χ² (${k} df)`, fx(t.wald.chisq), '', pv(t.wald.p)], [`Score χ² (${k} df)`, fx(t.score.chisq), '', pv(t.score.p)],
    ...(matched ? [] : [['Concordance', fx(m.concordance, 3), '', '']])];
  const chi = (term, x) => ({ term, stats: { statistic: x.chisq, df: k, p: x.p } });
  const fitSpecs = [{ term: matched ? 'Cases' : 'Events', kind: 'descriptive', stats: { events: m.events }, cols: [['events']], ...(evIx.length === m.events ? { subsets: { events: evIx } } : {}) },
    ...(strata ? [{ term: matched ? 'Matched sets' : 'Strata', kind: 'descriptive', stats: { count: m.strata }, cols: [['count']] }] : []),
    chi('Likelihood ratio χ²', t.lr), chi('Wald χ²', t.wald), chi('Score χ²', t.score), ...(matched ? [] : [{ term: 'Concordance', kind: 'model', stats: { estimate: m.concordance } }])];
  const book = cellBook(label(event));
  traceRows(book, 0, outSpecs);
  traceRows(book, 1, fitSpecs);
  const warnings = [...m.warnings];
  if (!matched && m.events / Math.max(1, k) < 10) warnings.push(`${fx(m.events / Math.max(1, k), 1)} events per parameter; estimates may be unstable`);
  if (matched) { const sizes = new Map(); for (const r of rows) if (ev(r) === 1 && r[strata] != null) sizes.set(r[strata], (sizes.get(r[strata]) || 0) + 1);
    if ([...sizes.values()].some(n => n > 1)) warnings.push('A matched set holds more than one case: Efron\'s approximation stands in for the exact conditional likelihood (clogit method = "efron")'); }
  const first = m.coefficients[0], zph = m.zph;
  const phTable = zph ? [{ title: 'Proportional hazards (Schoenfeld residuals against Kaplan–Meier time)', header: ['Term', 'χ²', 'df', 'p'],
    rows: [...zph.terms.map(t => [label(t.name), t.df, t.chisq, t.p]), ['Global', zph.global.df, zph.global.chisq, zph.global.p]].map(([n, df, c, p]) => (Number.isFinite(c) ? [n, fx(c), String(df), pv(p)] : [n, 'not estimable', String(df), ''])) }] : [];
  if (zph) traceRows(book, 2, [...zph.terms.map(t => [label(t.name), t.df, t.chisq, t.p]), ['Global', zph.global.df, zph.global.chisq, zph.global.p]]
    .map(([n, df, c, p]) => ({ id: `PH|${n}`, term: n, measure: 'Proportional hazards', stats: Number.isFinite(c) ? { statistic: c, df, p } : { df } })), [['statistic'], ['df'], ['p']]);
  const notPh = zph ? zph.terms.filter(t => t.p < 0.05).map(t => label(t.name)) : [];
  if (notPh.length) warnings.push(`The hazards may not be proportional for ${notPh.join(', ')} (p < 0.05): consider strata or a time-varying effect`);
  else if (zph && zph.global.p < 0.05) warnings.push('The global test of proportional hazards has p < 0.05: the hazards may not be proportional');
  return {
    method: matched ? `Conditional logistic regression on ${m.strata} matched sets (as survival::clogit; partial likelihood, Wald intervals); complete cases`
      : `Cox proportional hazards regression (as survival::coxph, ties = "${ties}"${strata ? `, stratified by ${label(strata)}` : ''}); Wald intervals; complete cases; proportional hazards checked as survival::cox.zph (transform "km", one test per term and a global test)`,
    ...book.done(), n: { used: m.n, dropped: m.nDropped }, warnings, tables: [{ header: ['Term', measure, '95% CI', 'p'], rows: out }, { title: 'Model', header: EST, rows: fit }, ...phTable],
    sentence: `In a ${matched ? 'conditional logistic' : 'Cox'} model of ${label(event)} (${eventLevel}) on ${preds.map(label).join(', ')} (n = ${m.n}, ${m.events} ${matched ? 'cases' : 'events'}), ${termLabel(first)} had ${matched ? 'an odds' : 'a hazard'} ratio of ${fx(first.hr, 3)} (95% CI ${ci(first.ci, 3)}; ${pSay(first.p)}).`,
    plot: { kind: 'forest', title: measure, rows: m.coefficients.map(c => ({ label: termLabel(c), value: c.hr, lo: c.ci[0], hi: c.ci[1] })), log: true, xLabel: measure },
  };
}

function modelRows(d, ids) {
  const cols = ids.map(id => colOf(d, id));
  return d.rows.map(r => Object.fromEntries(cols.map(c => [c.id, isNumericCol(c) ? cellValue(r[c.id], c.type) : text(r[c.id])])));
}
const FAMILY = { linear: linearRegression, logistic: logisticRegression, poisson: poissonRegression };
function regression(d, family, { y, event, exposure, predictors, refs = {} }, { unadjusted = 'no' }) {
  const preds = predictors.filter(p => p !== y && p !== exposure);
  if (!preds.length) throw new Error('Choose at least one predictor');
  if (family === 'logistic' && !event) throw new Error('Choose the event');
  const specs = preds.map(id => { const c = colOf(d, id); return isNumericCol(c) ? { column: id, type: 'numeric' } : { column: id, type: 'categorical', reference: refs[id] || undefined }; });
  const rows = modelRows(d, [y, ...preds, ...(exposure ? [exposure] : [])]);
  const opts = family === 'logistic' ? { event } : family === 'poisson' && exposure ? { exposure } : {};
  const model = FAMILY[family](rows, y, specs, opts);
  const label = id => colOf(d, id).label;
  const measure = { linear: 'β', logistic: 'Odds ratio', poisson: 'Rate ratio' }[family];
  const ratio = family !== 'linear';
  const pick = c => ratio ? { e: c.ratio, c: c.ratioProfileCI && c.ratioProfileCI.every(Number.isFinite) ? c.ratioProfileCI : c.ratioCI } : { e: c.estimate, c: c.ci };
  const termLabel = c => c.term == null ? 'Intercept' : c.level != null ? `${label(c.term)}: ${c.level}` : label(c.term);
  // each printed row with its spec (lib/dataset-result-rows.mjs): a coefficient is of the whole model's rows, a reference row prints none
  const rowsOut = [], specsOut = [], lohi = c => ({ lo: c?.[0], hi: c?.[1] });
  const coefSpec = (c, q) => ({ id: `${c.term ?? ''}=${c.level ?? ''}`, term: termLabel(c), measure, kind: 'model', stats: { estimate: q.e, ...lohi(q.c), se: c.se, p: c.p } });
  for (const s of model.predictors) {
    const lv = s.type === 'categorical' ? model.levels[s.column] : null;
    if (lv) { rowsOut.push([`${label(s.column)}: ${lv.reference}`, 'reference', '', '']); specsOut.push(null); }
    for (const c of model.coefficients.filter(x => x.term === s.column)) {
      if (c.aliased) { rowsOut.push([termLabel(c), 'not estimable', '', '']); specsOut.push(null); continue; }
      const q = pick(c); rowsOut.push([termLabel(c), fx(q.e, 3), ci(q.c, 3), pv(c.p)]); specsOut.push(coefSpec(c, q));
    }
  }
  const icpt = model.coefficients.find(c => c.term == null);
  if (!ratio && icpt && !icpt.aliased) { rowsOut.unshift(['Intercept', fx(icpt.estimate, 3), ci(icpt.ci, 3), pv(icpt.p)]); specsOut.unshift(coefSpec(icpt, { e: icpt.estimate, c: icpt.ci })); }
  const book = cellBook(label(y)), coefIds = traceRows(book, 0, specsOut), idOf = new Map(specsOut.map((sp, i) => [sp?.id, coefIds[i]]));
  const tables = [{ header: ['Term', measure, '95% CI', 'p'], rows: rowsOut }];
  if (unadjusted === 'yes') {
    const uni = univariableScreen(rows, y, specs, family, opts);
    const t = regressionTable(uni, model);
    tables.push({ title: 'Unadjusted and adjusted', header: ['Term', `Unadjusted ${measure}`, '95% CI', 'p', `Adjusted ${measure}`, '95% CI', 'p'],
      rows: t.map(r => [r.level != null ? `${label(r.term)}: ${r.level}` : label(r.term), r.reference ? 'reference' : fx(r.uniEst, 3), r.reference ? '' : ci(r.uniCI, 3), r.reference ? '' : pv(r.uniP), r.reference ? 'reference' : fx(r.multiEst, 3), r.reference ? '' : ci(r.multiCI, 3), r.reference ? '' : pv(r.multiP)]) });
    // the adjusted columns cite the model's own rows; an unadjusted fit reads its own complete cases, which need not be the model's rows,
    // so those columns stay untraced. A value the two tables print differently (a profile bound) is not cited.
    traceRows(book, 1, t.map(r => {
      const id = !r.reference && idOf.get(`${r.term}=${r.level ?? ''}`), sp = id && specsOut.find(x => x?.id === `${r.term}=${r.level ?? ''}`);
      if (!sp) return null;
      const same = (a, b) => a === b || (a == null && b == null);
      const st = { estimate: same(r.multiEst, sp.stats.estimate) ? sp.stats.estimate : undefined, ...(same(r.multiCI?.[0], sp.stats.lo) && same(r.multiCI?.[1], sp.stats.hi) ? { lo: sp.stats.lo, hi: sp.stats.hi } : {}), p: same(r.multiP, sp.stats.p) ? sp.stats.p : undefined };
      return { ref: id, stats: st, cols: [[], [], [], ['estimate'], ['lo', 'hi'], ['p']] };
    }));
  }
  // the rows the model used, as positions among them, for a count of another set (the events)
  const complete = rows.map(r => [y, ...preds, ...(exposure ? [exposure] : [])].every(id => r[id] != null) && !(family === 'poisson' && exposure && !(r[exposure] > 0)));
  const atUsed = []; complete.forEach((ok, i) => { if (ok) atUsed.push(i); });
  const fit = [], fitSpecs = [];
  const f = (row, spec) => { fit.push(row); fitSpecs.push(spec); };
  if (family === 'linear') {
    f(['R²', fx(model.r2, 3), '', ''], { term: 'R²', kind: 'model', stats: { estimate: model.r2 } });
    f(['Adjusted R²', fx(model.adjR2, 3), '', ''], { term: 'Adjusted R²', kind: 'model', stats: { estimate: model.adjR2 } });
    f(['Residual SD', fx(model.sigma, 3), '', ''], { term: 'Residual SD', kind: 'model', stats: { sd: model.sigma }, cols: [['sd']] });
    if (model.fTest) f([`F (${model.fTest.df1}, ${model.fTest.df2} df)`, fx(model.fTest.F), '', pv(model.fTest.p)], { term: 'F', stats: { statistic: model.fTest.F, d1: model.fTest.df1, d2: model.fTest.df2, p: model.fTest.p } });
  } else {
    f(['Deviance', `${fx(model.deviance)} on ${model.dfResidual} df`, '', ''], { term: 'Deviance', kind: 'model', stats: { deviance: model.deviance, df: model.dfResidual }, cols: [['deviance', 'df']] });
    f(['AIC', fx(model.aic), '', ''], { term: 'AIC', kind: 'model', stats: { aic: model.aic }, cols: [['aic']] });
    if (model.lrTest) f([`Likelihood ratio χ² (${model.lrTest.df} df)`, fx(model.lrTest.chisq), '', pv(model.lrTest.p)], { term: 'Likelihood ratio χ²', stats: { statistic: model.lrTest.chisq, df: model.lrTest.df, p: model.lrTest.p } });
    if (family === 'logistic') {
      const evIx = atUsed.flatMap((i, k) => (rows[i][y] === event ? [k] : []));
      f(['Events', String(model.events), '', ''], { term: 'Events', kind: 'descriptive', stats: { events: model.events }, cols: [['events']], ...(evIx.length === model.events ? { subsets: { events: evIx } } : {}) });
      f(['C statistic', fx(model.cStatistic, 3), '', ''], { term: 'C statistic', kind: 'model', stats: { estimate: model.cStatistic } });
      if (model.hosmerLemeshow) f([`Hosmer–Lemeshow χ² (${model.hosmerLemeshow.df} df)`, fx(model.hosmerLemeshow.chisq), '', pv(model.hosmerLemeshow.p)], { term: 'Hosmer–Lemeshow χ²', stats: { statistic: model.hosmerLemeshow.chisq, df: model.hosmerLemeshow.df, p: model.hosmerLemeshow.p } });
    }
    if (family === 'poisson') f(['Pearson dispersion', fx(model.dispersion), '', ''], { term: 'Pearson dispersion', kind: 'model', stats: { estimate: model.dispersion } });
  }
  const maxVif = Math.max(...(model.vif || []).map(v => v.gvif).filter(Number.isFinite), 0);
  if (maxVif > 0 && (model.vif || []).length > 1) f(['Largest variance inflation (GVIF)', fx(maxVif), '', ''], { term: 'Largest GVIF', kind: 'model', stats: { estimate: maxVif } });
  tables.push({ title: 'Model', header: EST, rows: fit });
  traceRows(book, tables.length - 1, fitSpecs);
  const warnings = warn(model.warnings);
  const epv = family === 'logistic' ? Math.min(model.events, model.nUsed - model.events) / Math.max(1, model.rank - 1) : null;
  if (epv != null && epv < 10) warnings.push(`${fx(epv, 1)} events per parameter; estimates may be unstable`);
  const forest = model.coefficients.filter(c => c.term != null && !c.aliased).map(c => { const q = pick(c); return { label: termLabel(c), value: q.e, lo: q.c?.[0], hi: q.c?.[1] }; });
  const first = model.coefficients.find(c => c.term != null && !c.aliased);
  const q1 = first && pick(first);
  return { ...book.done(),
    method: `${{ linear: 'Ordinary least squares (as lm)', logistic: 'Logistic regression by IRLS (as glm, binomial)', poisson: `Poisson regression by IRLS (as glm, poisson)${exposure ? ', log exposure offset' : ''}` }[family]}; ${ratio ? 'profile-likelihood intervals where they converge, Wald otherwise' : 't intervals'}; complete cases; categorical predictors against a reference level`,
    n: { used: model.nUsed, dropped: model.nDropped }, warnings, tables,
    sentence: first ? `In a ${family === 'poisson' ? 'Poisson' : family} model of ${label(y)}${family === 'logistic' ? ` (${event})` : ''} on ${preds.map(label).join(', ')} (n = ${model.nUsed}), ${termLabel(first)} had ${ratio ? `${family === 'logistic' ? 'an' : 'a'} ${measure.toLowerCase()}` : 'a coefficient'} of ${fx(q1.e, 3)} (95% CI ${ci(q1.c, 3)}; ${pSay(first.p)}).` : '',
    plot: forest.length ? { kind: 'forest', title: `${measure}${ratio ? '' : ' coefficients'}`, rows: forest, log: ratio, xLabel: measure } : null,
  };
}

// ---- Table 1 ----------------------------------------------------------------------------

/** Standardised difference of two means: (m1 − m2) / √((s1² + s2²) / 2). */
export function smdContinuous(a, b) {
  const m = xs => xs.reduce((s, v) => s + v, 0) / xs.length;
  const v = xs => { const mm = m(xs); return xs.reduce((s, x) => s + (x - mm) ** 2, 0) / (xs.length - 1); };
  if (a.length < 2 || b.length < 2) return null;
  const den = Math.sqrt((v(a) + v(b)) / 2);
  return den > 0 ? (m(a) - m(b)) / den : null;
}

/**
 * Standardised difference for a categorical variable (Yang & Dalton 2012):
 * √((T − C)ᵀ S⁻¹ (T − C)) over the levels after the first, S the mean of the
 * two groups' multinomial covariance matrices. Two levels reduce to
 * |p1 − p2| / √((p1q1 + p2q2) / 2).
 */
export function smdCategorical(countsA, countsB) {
  const na = countsA.reduce((s, v) => s + v, 0), nb = countsB.reduce((s, v) => s + v, 0);
  if (!na || !nb) return null;
  let T = countsA.map(v => v / na).slice(1), C = countsB.map(v => v / nb).slice(1);
  const keep = T.map((t, i) => t > 0 || C[i] > 0);
  T = T.filter((_, i) => keep[i]); C = C.filter((_, i) => keep[i]);
  const k = T.length;
  if (!k) return 0;
  const S = T.map((_, i) => T.map((__, j) => ((i === j ? T[i] * (1 - T[i]) : -T[i] * T[j]) + (i === j ? C[i] * (1 - C[i]) : -C[i] * C[j])) / 2));
  const diff = T.map((t, i) => t - C[i]);
  const x = solve(S, diff);
  if (!x) return null;
  const q = diff.reduce((s, v, i) => s + v * x[i], 0);
  return q >= 0 ? Math.sqrt(q) : null;
}
function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => r[n] / r[i]);
}

/**
 * Table 1: one block per variable, overall and by group. A numeric variable
 * is mean (SD) with Welch's t or ANOVA when every group passes Shapiro–Wilk
 * at 0.05 (or when `summary` is 'mean'), otherwise median [IQR] with
 * Mann–Whitney or Kruskal–Wallis. A categorical variable is n (%) per level
 * with Pearson's chi-square, or Fisher's exact test when an expected count is
 * below 5. Two groups add the standardised difference. Rows missing the group
 * are left out and counted.
 */
export function tableOne(d, { group = null, variables = [], summary = 'auto' } = {}) {
  const vars = variables.filter(v => v !== group).map(id => colOf(d, id));
  if (!vars.length) throw new Error('Choose variables');
  const gv = group ? labs(d, group) : d.rows.map(() => 'All');
  const inRows = d.rows.map((_, i) => gv[i] != null);
  const rows = d.rows.filter((_, i) => inRows[i]), g = gv.filter((_, i) => inRows[i]);
  const names = group ? [...new Set(g)].sort(levelSort) : [];
  const idx = names.map(n => g.map((x, i) => x === n ? i : -1).filter(i => i >= 0));
  const two = names.length === 2, tests = names.length >= 2;
  const header = ['Characteristic', `Overall (n = ${rows.length})`, ...names.map((n, k) => `${n} (n = ${idx[k].length})`), ...(tests ? ['p', 'Test'] : []), ...(two ? ['SMD'] : []), 'Missing'];
  const out = [], sub = [], used = new Set(), warnings = [];
  // each printed cell's source (lib/dataset-result-rows.mjs): columns 1 Overall, 2.. the groups, then p and Test, SMD, Missing
  const book = cellBook('Table 1', 'descriptive'), put = book.table(0), cols = ['Overall', ...names], at = { p: 1 + cols.length, smd: 1 + cols.length + (tests ? 2 : 0) };
  at.missing = at.smd + (two ? 1 : 0);
  // a row's members are positions among the rows Table 1 reads, which are the population's included rows in order (analysisPopulation)
  const idsOf = ix => ix, allIx = rows.map((_, i) => i);
  const shown = stats => (stats.mean != null ? ['mean', 'sd'] : stats.median != null ? ['median', 'q1', 'q3'] : ['n']);
  const sourceRow = (r, key, term, measure, kind, perCol, test, smd, missingIx) => {
    cols.forEach((col, k) => { const [stats, ix] = perCol[k]; put(r, 1 + k, book.row({ id: `${key}|${col}`, group: col, term, measure, kind, stats }, idsOf(ix)), ...shown(stats)); });
    if (test) { const id = book.row({ id: `${key}|Test`, group: 'All', term, measure: test.name || 'Test', kind: 'test', stats: { p: test.p ?? undefined, smd: smd ?? undefined } }, idsOf(test.ix)); put(r, at.p, id, 'p'); put(r, at.p + 1, id, null); if (two) put(r, at.smd, id, 'smd'); }
    if (missingIx) put(r, at.missing, book.row({ id: `${key}|Missing`, group: 'All', term, measure: 'Missing', stats: { missing: missingIx.length } }, idsOf(missingIx)), 'missing');
  };
  for (const c of vars) {
    const numeric = descriptiveKind(c, rows) === 'numeric', read = descriptiveConverter(c, rows), vals = rows.map(r => read(r[c.id]));
    const missing = vals.filter(v => v == null).length;
    if (numeric) {
      const x = vals.map(v => cellValue(v, c.type));
      const per = idx.map(ix => ix.map(i => x[i]).filter(v => v != null));
      const all = x.filter(v => v != null);
      const normal = summary === 'mean' || (summary === 'auto' && (group ? per : [all]).every(v => { if (v.length < 3 || v.length > 5000) return true; const sw = shapiroWilk(v); return !sw || sw.p >= 0.05; }));
      const fmt = xs => { if (!xs.length) return '—'; const r = describeWithCI(xs); return normal ? `${fx(r.mean.estimate, 1)} (${fx(r.sd, 1)})` : `${fx(r.median.estimate, 1)} [${fx(r.q1, 1)}, ${fx(r.q3, 1)}]`; };
      const statsOf = xs => { if (!xs.length) return { n: 0 }; const r = describeWithCI(xs); return normal ? { mean: r.mean.estimate, sd: r.sd, n: r.n } : { median: r.median.estimate, q1: r.q1, q3: r.q3, n: r.n }; };
      const present = ix => ix.filter(i => x[i] != null);
      let p = null, test = '', notEstimable = false;
      if (tests) {
        const gs = names.map((n, k) => ({ name: n, values: per[k] })).filter(x => x.values.length);
        if (normal) { if (two) { const t = tTestTwo(per[0], per[1]); p = t?.p ?? null; test = 'Welch t-test'; } else { const a = anovaOneWay(gs); p = a?.p ?? null; test = 'ANOVA'; } }
        else if (two) { const m = mannWhitney(per[0], per[1]); p = m?.p ?? null; test = 'Mann–Whitney'; }
        else { const k = kruskalTest(gs); p = k?.p ?? null; test = 'Kruskal–Wallis'; if (k?.estimable === false) { notEstimable = true; used.add(test); } }
        if (p != null) used.add(test);
      }
      const smd = two ? smdContinuous(per[0], per[1]) : null;
      sourceRow(out.length, c.id, c.label, normal ? 'Mean (SD)' : 'Median [IQR]', 'descriptive', [[statsOf(all), present(allIx)], ...idx.map((ix, k) => [statsOf(per[k]), present(ix)])],
        tests ? { name: test, p: notEstimable ? null : p, ix: present(allIx) } : null, smd == null ? null : Math.abs(smd), allIx.filter(i => vals[i] == null));
      out.push([`${c.label}, ${normal ? 'mean (SD)' : 'median [IQR]'}`, fmt(all), ...per.map(fmt), ...(tests ? [notEstimable ? 'Not estimable' : pv(p), p == null && !notEstimable ? '' : test] : []), ...(two ? [smd == null ? '—' : fx(Math.abs(smd), 2)] : []), String(missing)]);
    } else {
      const x = vals.map(text), lv = [...new Set(x.filter(v => v != null))].sort(levelSort);
      if (!lv.length) continue;
      const counts = idx.map(ix => lv.map(l => ix.filter(i => x[i] === l).length));
      const allCounts = lv.map(l => x.filter(v => v === l).length), nAll = allCounts.reduce((s, v) => s + v, 0);
      let p = null, test = '';
      if (tests && lv.length >= 2) {
        const table = lv.map((_, j) => counts.map(cs => cs[j]));
        const chi = chiSquareTest(table);
        if (chi) {
          if (chi.expected.flat().some(e => e < 5)) { const f = fisherExact(table); if (f?.p != null) { p = f.p; test = 'Fisher exact'; } else { p = chi.p; test = 'Chi-square'; warnings.push(`${c.label}: Fisher's exact test not computed (${f?.message || 'too large'}); chi-square shown`); } }
          else { p = chi.p; test = 'Chi-square'; }
          used.add(test);
        }
      }
      const smd = two ? smdCategorical(counts[0], counts[1]) : null;
      // the variable's line carries its denominator: a column recorded for a subgroup reads "n = 13", not 13 of 109 with 96 missing
      const has = ix => ix.filter(i => x[i] != null), per = idx.map(has);
      sourceRow(out.length, c.id, c.label, 'n', 'descriptive', [[{ n: nAll }, has(allIx)], ...per.map(ix => [{ n: ix.length }, ix])],
        tests && lv.length >= 2 ? { name: test, p, ix: has(allIx) } : null, smd, allIx.filter(i => vals[i] == null));
      out.push([`${c.label}, n (%)`, `n = ${nAll}`, ...counts.map(cs => `n = ${cs.reduce((s, v) => s + v, 0)}`), ...(tests ? [pv(p), p == null ? '' : test] : []), ...(two ? [smd == null ? '—' : fx(smd, 2)] : []), String(missing)]);
      lv.forEach((l, j) => {
        const term = `${c.label}: ${l[0].toUpperCase() + l.slice(1)}`, of = ix => ix.filter(i => x[i] === l), share = (cnt, tot) => (tot ? 100 * cnt / tot : undefined);
        [[allCounts[j], nAll, of(allIx)], ...counts.map((cs, k) => [cs[j], cs.reduce((s, v) => s + v, 0), of(idx[k])])].forEach(([cnt, tot, ix], k) =>
          put(out.length, 1 + k, book.row({ id: `${c.id}=${l}|${cols[k]}`, group: cols[k], term, measure: 'n (%)', stats: { count: cnt, percent: share(cnt, tot), n: tot } }, idsOf(ix)), 'count', 'percent'));
        sub.push(out.length); out.push([l[0].toUpperCase() + l.slice(1), pc(allCounts[j], nAll), ...counts.map(cs => pc(cs[j], cs.reduce((s, v) => s + v, 0))), ...(tests ? ['', ''] : []), ...(two ? [''] : []), '']); });
    }
  }
  const dropped = d.rows.length - rows.length;
  const METHODS = { 'Welch t-test': "Welch's t-test", ANOVA: 'one-way ANOVA', 'Mann–Whitney': 'Mann–Whitney U', 'Kruskal–Wallis': 'Kruskal–Wallis', 'Chi-square': "Pearson's chi-square (Yates' correction on 2×2)", 'Fisher exact': "Fisher's exact test" };
  return {
    method: [summary === 'auto' ? 'Numeric variables as mean (SD) when Shapiro–Wilk p ≥ 0.05 in every group, else median [IQR]' : summary === 'mean' ? 'Numeric variables as mean (SD)' : 'Numeric variables as median [IQR]',
      'Categorical percentages use nonmissing observations per variable; missing or invalid values are excluded from each summary',
      used.size ? `tests: ${[...used].map(t => METHODS[t]).join(', ')}; Fisher's exact test when an expected count is below 5` : '', two ? 'SMD: absolute standardised difference (Yang & Dalton 2012 for categories)' : ''].filter(Boolean).join('; '),
    n: { used: rows.length, dropped }, warnings: [...(dropped ? [`${dropped} rows without a group are left out`] : []), ...warnings],
    tables: [{ title: 'Table 1', header, rows: out, sub }], ...book.done(),
    sentence: `Table 1 describes ${rows.length} ${observations(d, 'participants', rows.length)}${group ? ` by ${colOf(d, group).label} (${names.map((n, k) => `${n}, ${idx[k].length}`).join('; ')})` : ''}.`,
    plot: null,
  };
}

// ---- export -------------------------------------------------------------------------------

/** Every table of a result as CSV, a blank line between tables, the method last. */
export function resultCsv(result) {
  const parts = (result.tables || []).map(t => [...(t.title ? [[t.title]] : []), t.header, ...t.rows].map(r => r.map(csvCell).join(',')).join('\r\n'));
  parts.push(resultNotes(result).map(r => r.map(csvCell).join(',')).join('\r\n'));
  return parts.join('\r\n\r\n') + '\r\n';
}

export function resultNotes(result) {
  return [['Method', result.method], ['n used', result.n?.used], ['n dropped', result.n?.dropped],
    ...(result.sentence ? [['Result', result.sentence]] : []),
    ...(result.warnings || []).map(warning => ['Warning', warning])];
}

/** Word blocks for the displayed tables, with widths in twentieths of a point. */
export function resultDocxBlocks(result, title, print = {}) {
  const blocks = [{ type: 'para', text: title || result.title, bold: true, size: (print.size || 7) + 2, after: 4 }];
  const usable = print.width ? Math.round(print.width * 1440) : 15704;
  for (const t of result.tables || []) {
    if (t.title && t.title !== title) blocks.push({ type: 'para', text: t.title, bold: true, size: print.size || 8, before: 6, after: 2 });
    const k = t.header.length, first = k === 1 ? usable : Math.floor(usable * 0.3);
    const widths = [first, ...Array(k - 1).fill(Math.floor((usable - first) / Math.max(1, k - 1)))];
    widths[k - 1] += usable - widths.reduce((sum, width) => sum + width, 0);
    const subs = new Set(t.sub || []);
    blocks.push({ type: 'table', widths, header: t.header, headerFill: print.fill || 'E7E6E6', rows: t.rows.map((r, i) => ({ cells: r.map((c, j) => ({ text: j === 0 && subs.has(i) ? `    ${c}` : String(c ?? '') })) })) });
  }
  for (const [label, value] of resultNotes(result)) {
    if (value != null) blocks.push({ type: 'para', text: `${label}: ${value}`, size: print.size || 7, before: 4 });
  }
  return blocks;
}

// ---- figures ---------------------------------------------------------------------------------

export { xySvg, analysisSvg } from './analysis-svg.mjs';

/** The house drawings app/lint-figures.mjs checks: a scatter with a fitted line, a Q-Q plot, a strip plot, a ROC, an empty plot and the research-coverage figures, all through analysisSvg. */
export const __fixture = style => {
  const pts = Array.from({ length: 24 }, (_, i) => [20 + i * 2.1, 60 + i * 1.4 + ((i * 37) % 11) - 5]);
  const qq = Array.from({ length: 20 }, (_, i) => [-1.9 + i * 0.2, -2 + i * 0.21 + ((i * 7) % 5) * 0.03]);
  const roc = { kind: 'roc', title: 'ROC curve for the biomarker', auc: 0.81, cutoff: { se: 0.78, sp: 0.7, threshold: 12.5 }, points: [[0, 0, null], [0.1, 0.4, 20], [0.25, 0.7, 15], [0.3, 0.78, 12.5], [0.6, 0.92, 8], [1, 1, -Infinity]].map(([fpr, se, threshold]) => ({ fpr, se, sp: 1 - fpr, threshold })) };
  return [
    { name: 'scatter', svg: analysisSvg({ kind: 'scatter', title: 'Age and systolic pressure', xLabel: 'Age, years', yLabel: 'Systolic pressure, mm Hg', points: pts, line: { slope: 0.667, intercept: 46.7 } }, { style, source: ['24 patients; least-squares line'] }) },
    { name: 'qq', svg: analysisSvg({ kind: 'qq', title: 'Normal Q–Q plot of the residuals', xLabel: 'Theoretical quantiles', yLabel: 'Sample quantiles', points: qq, line: { slope: 1, intercept: 0 } }, { style }) },
    { name: 'strip', svg: analysisSvg({ kind: 'strip', title: 'Length of stay by arm', xLabel: 'Days', groups: [{ name: 'Standard care', values: [3, 4, 4, 6, 9] }, { name: 'Early mobilisation programme', values: [2, 3, 3, 4, 5] }] }, { style }) },
    { name: 'roc', svg: analysisSvg(roc, { style }) },
    { name: 'scatterEmpty', svg: xySvg({ points: [[NaN, 1]], title: 'Scatter plot' }, { style }) },
    { name: 'controlChart', svg: analysisSvg({ kind: 'spc', title: 'p chart of wound infections', centre: 0.08, centreLabel: 'Overall', limits: true, xLabel: 'Month', yLabel: 'Wound infections, proportion',
      points: [0.07, 0.09, 0.06, 0.1, 0.08, 0.21, 0.07, 0.05, 0.09, 0.08, 0.06, 0.07].map((v, i) => { const h = 3 * Math.sqrt(0.08 * 0.92 / (90 + (i * 7) % 30)); return [i + 1, v, Math.max(0, 0.08 - h), 0.08 + h, v > 0.08 + h]; }) }, { style }) },
    { name: 'runChart', svg: analysisSvg({ kind: 'spc', title: 'Run chart of length of stay', centre: 6, centreLabel: 'Median', xLabel: 'Week', yLabel: 'Length of stay, days', points: [7, 6, 8, 5, 6, 7, 5, 4, 5, 4, 3, 4].map((v, i) => [i + 1, v]) }, { style }) },
    { name: 'cePlane', svg: analysisSvg({ kind: 'ce-plane', title: 'Cost-effectiveness plane', points: Array.from({ length: 200 }, (_, i) => [0.04 + 0.03 * Math.sin(i * 1.7), 900 + 700 * Math.cos(i * 2.3)]), mean: [0.04, 900], wtp: 20000,
      xLabel: 'Incremental effect', yLabel: 'Incremental cost' }, { style }) },
    { name: 'ceac', svg: analysisSvg({ kind: 'ceac', title: 'Cost-effectiveness acceptability curve', curve: Array.from({ length: 101 }, (_, i) => [i * 600, 1 / (1 + Math.exp(-(i * 600 - 22000) / 6000))]), wtp: 20000,
      xLabel: 'Willingness to pay per unit of effect', yLabel: 'Probability cost-effective' }, { style }) },
    { name: 'doseCurve', svg: analysisSvg({ kind: 'dose-curve', title: 'Pooled dose-response of alcohol', xLabel: 'Alcohol, drinks a day', yLabel: 'Relative risk against 0',
      curve: Array.from({ length: 41 }, (_, i) => { const x = i * 0.4, e = 0.12 * x - 0.006 * x * x, s = 0.02 * x; return [x, Math.exp(e), Math.exp(e - 1.96 * s), Math.exp(e + 1.96 * s)]; }) }, { style }) },
  ];
};
