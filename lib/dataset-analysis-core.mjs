// What a project says about the analyses on its own data, without the statistics: the tables an analysis can read (the datasets and the patient
// table), the catalogue of analyses with their inputs and options, the hash that marks a kept result stale, and the kept results. The Overview, the
// progress counts, the checklist and the query layer read these on every start; the code that runs the analyses (lib/dataset-analysis.mjs, with
// the statistics modules, about 290 KB) loads with the Datasets, Analysis and Manuscript pages. dataset-analysis.mjs re-exports all of it.
import { store$get as get } from "../boot.mjs";
import { lib_ipd$DEFAULT_COLUMNS as DEFAULT_COLUMNS } from "../boot.mjs";
import { lib_cells$patientRowsRead as patientRows, lib_cells$columnsOf as columnsOf } from "../boot.mjs";
import { lib_patient_cases$caseFingerprint as caseFingerprint } from "../boot.mjs";
import { lib_query_conditions$parseWhere as parseWhere, lib_query_conditions$matches as matches } from "../boot.mjs";

export const PATIENT_SOURCE = 'patients';
const IPD_TYPES = { number: 'number', category: 'category', boolean: 'category', date: 'date', text: 'text' };

/** The patient table as a dataset: its columns keep their ids, a yes/no column is a category, a derived column holds its computed values (lib/patient-derived.mjs). */
export function patientDataset(s = get()) {
  const people = patientRows(s);
  if (!people.length) return null;
  const stored = columnsOf(s, 'patients'), columns = (stored.length ? stored : DEFAULT_COLUMNS).map(c => ({ ...c, id: c.id, label: c.name || c.label || c.id, originalType: c.type, type: IPD_TYPES[c.type] || 'text' }));
  const rows = people.map(p => Object.fromEntries(columns.map(c => [c.id, p[c.id] == null ? '' : String(p[c.id])])));
  // what decides the case rows (membership, rule, decisions, column groups) marks a kept result stale too; '' with no case
  const cases = caseFingerprint(s);
  return { id: PATIENT_SOURCE, name: 'Patient data', columns, rows, rowIds: people.map(p => String(p.id)), virtual: true, ...(cases ? { cases } : {}) };
}
/** Every table an analysis can read: the datasets, then the patient table when there is one. */
export function analysisSources(s = get()) {
  const p = patientDataset(s);
  return [...(s.datasets || []), ...(p ? [p] : [])];
}
export function sourceById(id, s = get()) {
  const saved = (s.datasets || []).find(d => d.id === id);
  return saved || (id === PATIENT_SOURCE ? patientDataset(s) : null);
}

/** FNV-1a over the row count and the used columns' cells: cheap, and changes when any of them does. */
export function columnHash(d, ids) {
  let h = 0x811c9dc5;
  const feed = s => { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } };
  const cols = [...new Set((ids || []).filter(Boolean))].sort();
  feed(`${d.rows.length}|${cols.join(',')}|`);
  if (d.cases) feed(`cases|${d.cases}|`);   // the patient table's cases (lib/patient-cases.mjs caseFingerprint); absent, no hash moves
  for (const r of d.rows) for (const id of cols) { feed(String(r[id] ?? '')); feed('\u0001'); }
  return h.toString(16).padStart(8, '0');
}

/** Input levels and reference values are settings, never column ids. The columns a row filter (inputs.where) reads are used columns too. */
export function usedColumns(inputs, kind = null) {
  const spec = kind ? analysisOf(kind) : null;
  const keys = spec ? spec.inputs.filter(i => !i.levelOf).map(i => i.key)
    : ['group', 'variables', 'x', 'y', 'row', 'col', 'predictors', 'exposure', 'raters', 'items', 'test', 'reference', 'score', 'scoreA', 'scoreB', 'predicted'];
  return [...new Set([...keys.flatMap(k => Array.isArray(inputs?.[k]) ? inputs[k] : [inputs?.[k]]), ...whereColumns(inputs?.where)].filter(v => typeof v === 'string' && v))];
}

// ---- an analysis's row filter ------------------------------------------------------------------
// inputs.where keeps the rows an analysis reads (the 13 patients treated with SRS of 109): the query layer's where syntax
// ("Strategy = Incomplete + SRS; Age >= 18"), kept as [[column id, operator, value], …] so the stale hash and the frozen inputs name the
// columns it reads by id (whereOf). Rows outside it are not the analysis's rows: they are counted apart, not left out with a reason.

/** The column ids a kept filter reads. */
export const whereColumns = where => (Array.isArray(where) ? where.filter(Array.isArray).map(w => w[0]) : []);

/** A filter (where syntax, or the kept form) with its columns found by id or label in `d`: [[id, op, value], …], or null when there is none. Throws a reader's message. */
export function whereOf(d, where) {
  if (where == null || where === '' || (Array.isArray(where) && !where.length)) return null;
  const norm = x => String(x ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[\s_\u2010-\u2015-]+/g, ' ').trim();
  const list = parseWhere(where);
  return list.map(w => {
    const c = d.columns.find(x => x.id === w.col) || d.columns.find(x => norm(x.label) === norm(w.col) || norm(x.name) === norm(w.col));
    if (!c) throw new Error(`The filter names no column "${w.col}" of ${d.name || 'the table'}`);
    return [c.id, w.op, w.value];
  });
}

/** Whether row r of `d` is in the filter's rows (`kept` from whereOf). */
export const inWhere = (kept, r) => !kept || kept.every(([id, op, value]) => matches(r[id], op, value));
const legacyColumns = inputs => [...new Set(Object.values(inputs || {}).flatMap(v => Array.isArray(v) ? v : [v]).filter(v => typeof v === 'string' && v))];
export const schemaHash = (d, ids) => columnHash({ rows: ids.map(id => ({ schema: JSON.stringify(d.columns.find(c => c.id === id) || null) })) }, ['schema']);


/** True when the dataset a kept analysis came from is gone, or the columns it used have changed. */
export function isStale(saved, s = get()) {
  const d = sourceById(saved.datasetId, s);
  if (!d) return true;
  const ids = usedColumns(saved.inputs, saved.kind);
  if (ids.some(id => !d.columns.some(c => c.id === id))) return true;
  if (saved.schemaVersion && schemaHash(d, ids) !== saved.schemaVersion) return true;
  if (saved.provenanceVersion && identityHash(d) !== saved.provenanceVersion) return true;
  const hash = columnHash(d, ids);
  // Results saved before column roles were separated from levels used the
  // legacy hash. Check it against the current rows; never change the result.
  return hash !== saved.rowsVersion && Boolean(saved.schemaVersion || columnHash(d, legacyColumns(saved.inputs)) !== saved.rowsVersion);
}

/** A kept result made before its kind gave more (a Cox model's proportional-hazards test, 30 Nov 2026): run again once, its numbers unchanged. */
const FULL = { cox: r => /cox\.zph/.test(String(r?.method || '')) };
export const olderForm = a => !!(FULL[a?.kind] && a.result && !FULL[a.kind](a.result));

// ---- kept analyses ------------------------------------------------------------------

export const savedAnalyses = (s = get()) => s.datasetAnalyses || [];
export const savedFor = (datasetId, s = get()) => savedAnalyses(s).filter(a => a.datasetId === datasetId);
export const currentDatasetAnalyses = (s = get()) => savedAnalyses(s).filter(a => !isStale(a, s));


export const identityHash = d => columnHash({ rows: d.rows.map((r, index) => ({ identity: d.rowIds?.[index] ?? (d.rowKey ? r[d.rowKey] : index + 1) })) }, ['identity']);

// ---- the catalogue -------------------------------------------------------------------------

/**
 * The analyses, grouped as the picker shows them. `inputs` name the columns
 * each needs, with the role that filters its select; `level` inputs choose a
 * value of another input's column; `options` are the method choices.
 */
const PREDICTION_OPTIONS = [
  { key: 'split', label: 'Validation split', choices: [['random', 'Seeded holdout'], ['column', 'Partition column']] },
  { key: 'fraction', label: 'Holdout fraction', number: true, min: .1, max: .5, step: .01, default: .3 },
  { key: 'seed', label: 'Split seed', number: true, min: 0, max: 4294967295, step: 1, default: 1729 },
  { key: 'evaluation', label: 'Validation population', choices: [['held-out', 'Held-out sample'], ['external', 'External cohort']] },
];
const predictionInputs = [
  { key: 'predictors', label: 'Prespecified predictors', role: 'any', multi: true },
  { key: 'unit', label: 'Split unit (participant or site)', role: 'identity', optional: true },
  { key: 'partition', label: 'Development/validation partition', role: 'category', optional: true },
  { key: 'development', label: 'Development level', levelOf: 'partition', defaultLevel: 'first', optional: true },
  { key: 'validation', label: 'Validation level', levelOf: 'partition', optional: true },
];
const CEA_OPTIONS = [{ key: 'wtp', label: 'Willingness to pay per unit of effect', number: true },
  { key: 'lambdaMax', label: 'Highest willingness to pay on the curve (blank: from the data)', number: true },
  { key: 'figure', label: 'Figure', choices: [['plane', 'Cost-effectiveness plane'], ['ceac', 'Acceptability curve']] }];
export const ANALYSES = [
  { group: 'Describe', kind: 'table1', label: 'Table 1', inputs: [{ key: 'group', label: 'Group by', role: 'category', optional: true }, { key: 'variables', label: 'Variables', role: 'any', multi: true }],
    options: [{ key: 'summary', label: 'Continuous', choices: [['auto', 'By normality'], ['mean', 'Mean (SD)'], ['median', 'Median [IQR]']] }] },
  { group: 'Describe', kind: 'describe', label: 'Describe a variable', inputs: [{ key: 'x', label: 'Variable', role: 'numeric' }] },
  // time to event: the product-limit estimate, its log-log bands, the number at risk, each group's median and the log-rank test (lib/km-js.mjs)
  { group: 'Time to event', kind: 'km', label: 'Kaplan–Meier', inputs: [{ key: 'time', label: 'Time', role: 'numeric' }, { key: 'event', label: 'Event', role: 'binary' }, { key: 'eventLevel', label: 'Event is', levelOf: 'event' }, { key: 'group', label: 'Group', role: 'category', optional: true }] },
  { group: 'Compare groups', kind: 'two-groups', label: 'Compare two groups', inputs: [{ key: 'y', label: 'Outcome', role: 'numeric' }, { key: 'group', label: 'Group', role: 'binary' }],
    options: [{ key: 'test', label: 'Test', choices: [['welch', 'Welch t-test'], ['student', 'Student t-test'], ['mann-whitney', 'Mann–Whitney']] }] },
  { group: 'Compare groups', kind: 'summary-groups', label: 'Two groups from means and SDs', inputs: [{ key: 'group', label: 'Group', role: 'binary' },
    { key: 'first', label: 'Difference is', optional: true, levelOf: 'group' }, { key: 'mean', label: 'Mean', role: 'numeric' }, { key: 'sd', label: 'SD', role: 'numeric' },
    { key: 'n', label: 'Number', role: 'numeric' }, { key: 'outcome', label: 'Outcome', role: 'category', optional: true },
    { key: 'time', label: 'Visit', role: 'category', optional: true }, { key: 'at', label: 'Compared at', optional: true, levelOf: 'time' }, { key: 'from', label: 'Change from', optional: true, levelOf: 'time' }],
    options: [{ key: 'test', label: 'Test', choices: [['welch', 'Welch t-test'], ['student', 'Student t-test']] }] },
  { group: 'Compare groups', kind: 'several-groups', label: 'Compare several groups', inputs: [{ key: 'y', label: 'Outcome', role: 'numeric' }, { key: 'group', label: 'Group', role: 'category' }],
    options: [{ key: 'test', label: 'Test', choices: [['anova', 'ANOVA, Tukey'], ['welch', 'Welch ANOVA, Games–Howell'], ['kruskal', 'Kruskal–Wallis, Dunn']] }] },
  { group: 'Compare groups', kind: 'paired', label: 'Paired measurements', inputs: [{ key: 'x', label: 'First', role: 'numeric' }, { key: 'y', label: 'Second', role: 'numeric' }],
    options: [{ key: 'test', label: 'Test', choices: [['t', 'Paired t-test'], ['wilcoxon', 'Wilcoxon signed-rank'], ['sign', 'Sign test']] }] },
  { group: 'Association', kind: 'association', label: 'Categorical association', inputs: [{ key: 'row', label: 'Rows', role: 'category' }, { key: 'col', label: 'Columns', role: 'category' }],
    options: [{ key: 'test', label: 'Test', choices: [['auto', 'Chi-square, or Fisher when expected < 5'], ['chisq', 'Chi-square'], ['fisher', 'Fisher exact'], ['mcnemar', 'McNemar (paired)']] }] },
  { group: 'Association', kind: 'correlation', label: 'Correlation', inputs: [{ key: 'x', label: 'X', role: 'numeric' }, { key: 'y', label: 'Y', role: 'numeric' }],
    options: [{ key: 'method', label: 'Method', choices: [['pearson', 'Pearson'], ['spearman', 'Spearman'], ['kendall', 'Kendall']] }] },
  { group: 'Regression', kind: 'linear', label: 'Linear regression', inputs: [{ key: 'y', label: 'Outcome', role: 'numeric' }, { key: 'predictors', label: 'Predictors', role: 'any', multi: true }],
    options: [{ key: 'unadjusted', label: 'Estimates', choices: [['no', 'Adjusted'], ['yes', 'Unadjusted and adjusted']] }] },
  { group: 'Time to event', kind: 'cox', label: 'Cox regression', inputs: [{ key: 'time', label: 'Time', role: 'numeric' }, { key: 'event', label: 'Event', role: 'binary' }, { key: 'eventLevel', label: 'Event is', levelOf: 'event' }, { key: 'predictors', label: 'Predictors', role: 'any', multi: true }, { key: 'strata', label: 'Strata', role: 'category', optional: true }],
    options: [{ key: 'ties', label: 'Tied times', choices: [['efron', 'Efron'], ['breslow', 'Breslow']] }] },
  { group: 'Regression', kind: 'clogit', label: 'Conditional logistic regression', inputs: [{ key: 'y', label: 'Case or control', role: 'binary' }, { key: 'event', label: 'Case is', levelOf: 'y' }, { key: 'set', label: 'Matched set', role: 'identity' }, { key: 'predictors', label: 'Exposures and covariates', role: 'any', multi: true }] },
  { group: 'Regression', kind: 'logistic', label: 'Logistic regression', inputs: [{ key: 'y', label: 'Outcome', role: 'category' }, { key: 'event', label: 'Event', levelOf: 'y' }, { key: 'predictors', label: 'Predictors', role: 'any', multi: true }],
    options: [{ key: 'unadjusted', label: 'Estimates', choices: [['no', 'Adjusted'], ['yes', 'Unadjusted and adjusted']] }] },
  { group: 'Regression', kind: 'poisson', label: 'Poisson regression', inputs: [{ key: 'y', label: 'Count', role: 'numeric' }, { key: 'exposure', label: 'Exposure time', role: 'numeric', optional: true }, { key: 'predictors', label: 'Predictors', role: 'any', multi: true }],
    options: [{ key: 'unadjusted', label: 'Estimates', choices: [['no', 'Adjusted'], ['yes', 'Unadjusted and adjusted']] }] },
  { group: 'Agreement', kind: 'icc', label: 'Intraclass correlation', inputs: [{ key: 'raters', label: 'Raters', role: 'numeric', multi: true }] },
  { group: 'Agreement', kind: 'bland-altman', label: 'Bland–Altman', inputs: [{ key: 'x', label: 'Method A', role: 'numeric' }, { key: 'y', label: 'Method B', role: 'numeric' }],
    options: [{ key: 'scale', label: 'Scale', choices: [['difference', 'Differences'], ['ratio', 'Ratios']] }] },
  { group: 'Agreement', kind: 'kappa', label: 'Kappa', inputs: [{ key: 'raters', label: 'Raters', role: 'category', multi: true }],
    options: [{ key: 'weights', label: 'Weights', choices: [['none', 'Unweighted'], ['linear', 'Linear'], ['quadratic', 'Quadratic']] }] },
  { group: 'Reliability', kind: 'cronbach', label: "Cronbach's alpha", inputs: [{ key: 'items', label: 'Items', role: 'numeric', multi: true }] },
  // SPSS's general linear model, goodness of fit, Cochran's Q and principal components (lib/stats-models.mjs; 27 Nov 2026)
  { group: 'Compare groups', kind: 'factorial', label: 'Factorial ANOVA or ANCOVA', inputs: [{ key: 'y', label: 'Outcome', role: 'numeric' }, { key: 'factors', label: 'Factors', role: 'category', multi: true },
    { key: 'covariates', label: 'Covariates', role: 'numeric', multi: true, optional: true }],
    options: [{ key: 'type', label: 'Sums of squares', choices: [['II', 'Type II'], ['III', 'Type III (SPSS)'], ['I', 'Type I (sequential)']] }] },
  { group: 'Compare groups', kind: 'cochran-q', label: "Cochran's Q", inputs: [{ key: 'conditions', label: 'Conditions (yes/no)', role: 'binary', multi: true }] },
  { group: 'Association', kind: 'gof', label: 'Chi-square goodness of fit', inputs: [{ key: 'x', label: 'Variable', role: 'category' }] },
  { group: 'Reliability', kind: 'pca', label: 'Principal components', inputs: [{ key: 'variables', label: 'Variables', role: 'numeric', multi: true }],
    options: [{ key: 'keep', label: 'Components', choices: [['kaiser', 'Eigenvalue above 1'], ['2', 'Two'], ['3', 'Three']] }, { key: 'rotate', label: 'Rotation', choices: [['varimax', 'Varimax'], ['none', 'None']] }] },
  // a Delphi round: panelists as rows, statements as columns (lib/consensus.mjs)
  { group: 'Consensus', kind: 'consensus', label: 'Consensus per statement', inputs: [{ key: 'statements', label: 'Statements', role: 'numeric', multi: true }],
    options: [{ key: 'scale', label: 'Scale', choices: [['1-9', '1 to 9'], ['1-7', '1 to 7'], ['1-5', '1 to 5']] }, { key: 'threshold', label: 'Threshold (%)', number: true, default: 70 }] },
  // a quality improvement project: a measure over time (lib/spc.mjs; SQUIRE)
  { group: 'Quality improvement', kind: 'run-chart', label: 'Run chart', inputs: [{ key: 'order', label: 'Time or sequence', role: 'numeric' }, { key: 'y', label: 'Measure', role: 'numeric' }] },
  { group: 'Quality improvement', kind: 'control-chart', label: 'Control chart', inputs: [{ key: 'order', label: 'Time or sequence', role: 'numeric' }, { key: 'y', label: 'Measure or events', role: 'numeric' },
    { key: 'n', label: 'Denominator (p chart)', role: 'numeric', optional: true }] },
  // a learning curve: cases as rows, in their order (lib/cusum.mjs; IDEAL Stages 2a and 2b)
  { group: 'Learning curve', kind: 'cusum', label: 'CUSUM of a measure', inputs: [{ key: 'order', label: 'Case order', role: 'numeric' }, { key: 'y', label: 'Measure', role: 'numeric' }],
    options: [{ key: 'target', label: 'Target (blank: the mean)', number: true }, { key: 'direction', label: 'With experience the measure', choices: [['falls', 'Falls'], ['rises', 'Rises']] }] },
  { group: 'Learning curve', kind: 'cusum-failure', label: 'CUSUM of failures', inputs: [{ key: 'order', label: 'Case order', role: 'numeric' }, { key: 'y', label: 'Outcome', role: 'binary' }, { key: 'failure', label: 'Failure is', levelOf: 'y' }],
    options: [{ key: 'target', label: 'Acceptable failure rate, % (blank: the observed rate)', number: true }] },
  // a meta-epidemiological study: trials as rows, nested in their meta-analyses (lib/ror.mjs)
  { group: 'Meta-epidemiology', kind: 'ror', label: 'Ratio of odds ratios', inputs: [{ key: 'meta', label: 'Meta-analysis', role: 'category' },
    { key: 'effect', label: 'Log odds ratio', role: 'numeric' }, { key: 'se', label: 'Standard error', role: 'numeric' },
    { key: 'trait', label: 'Trial characteristic', role: 'binary' }, { key: 'present', label: 'Characteristic present', levelOf: 'trait' }],
    options: [{ key: 'method', label: 'Estimator', choices: [['REML', 'REML'], ['DL', 'DerSimonian–Laird']] }] },
  // an economic evaluation (lib/cea.mjs): patients with their arm, cost and effect, bootstrapped; or simulations, one row per iteration
  { group: 'Cost-effectiveness', kind: 'cea', label: 'Cost-effectiveness from patient data', inputs: [{ key: 'arm', label: 'Arm', role: 'binary' }, { key: 'treated', label: 'Intervention is', levelOf: 'arm' },
    { key: 'cost', label: 'Cost', role: 'numeric' }, { key: 'effect', label: 'Effect', role: 'numeric' }],
    options: [...CEA_OPTIONS, { key: 'replicates', label: 'Bootstrap replicates', number: true, default: 2000 }, { key: 'seed', label: 'Random seed', number: true, default: 1 }] },
  { group: 'Cost-effectiveness', kind: 'cea-sim', label: 'Cost-effectiveness from simulations', inputs: [{ key: 'cost', label: 'Incremental cost, or cost of the intervention', role: 'numeric' },
    { key: 'effect', label: 'Incremental effect, or effect of the intervention', role: 'numeric' }, { key: 'costRef', label: 'Cost of the comparator', role: 'numeric', optional: true },
    { key: 'effectRef', label: 'Effect of the comparator', role: 'numeric', optional: true }], options: CEA_OPTIONS },
  // a survey (lib/survey.mjs): sampled cases with their final disposition, or a disposition and a count per row; Likert items
  { group: 'Survey', kind: 'response-rate', label: 'Response rates (AAPOR)', inputs: [{ key: 'status', label: 'Final disposition', role: 'category' }, { key: 'count', label: 'Cases (blank: one row per case)', role: 'numeric', optional: true }],
    options: [{ key: 'e', label: 'Share of unknown cases eligible, e (blank: estimated)', number: true }, { key: 'siteVisitors', label: 'Unique site visitors (web survey)', number: true },
      { key: 'surveyVisitors', label: 'Unique visitors to the first survey page', number: true }, { key: 'agreed', label: 'Visitors who agreed to take part', number: true }] },
  { group: 'Survey', kind: 'likert', label: 'Likert items', inputs: [{ key: 'items', label: 'Items', role: 'numeric', multi: true }],
    options: [{ key: 'scale', label: 'Scale', choices: [['1-5', '1 to 5'], ['1-7', '1 to 7'], ['1-4', '1 to 4'], ['1-6', '1 to 6']] }] },
  // a guideline (lib/guideline.mjs): one row per outcome of a recommendation, with the panel's importance and the evidence's certainty
  { group: 'Guideline', kind: 'recommendations', label: 'Recommendations and certainty', inputs: [{ key: 'rec', label: 'Recommendation', role: 'category' }, { key: 'outcome', label: 'Outcome', role: 'category', optional: true },
    { key: 'importance', label: 'Importance', role: 'category' }, { key: 'certainty', label: 'Certainty of evidence', role: 'category' },
    { key: 'strength', label: 'Strength', role: 'category', optional: true }, { key: 'direction', label: 'Direction', role: 'category', optional: true }] },
  // a network meta-analysis's comparisons (lib/cinema.mjs): estimates with their intervals and the reviewer's judgments
  { group: 'Network meta-analysis', kind: 'cinema', label: 'Confidence (CINeMA)', inputs: [{ key: 'comparison', label: 'Comparison', role: 'category' },
    { key: 'lo', label: '95% CI lower', role: 'numeric' }, { key: 'hi', label: '95% CI upper', role: 'numeric' },
    { key: 'piLo', label: 'Prediction interval lower', role: 'numeric', optional: true }, { key: 'piHi', label: 'Prediction interval upper', role: 'numeric', optional: true },
    { key: 'side', label: 'SIDE test p-value', role: 'numeric', optional: true }, { key: 'bias', label: 'Within-study bias', role: 'category', optional: true },
    { key: 'reporting', label: 'Reporting bias', role: 'category', optional: true }, { key: 'indirectness', label: 'Indirectness', role: 'category', optional: true },
    { key: 'coherence', label: 'Incoherence (judged)', role: 'category', optional: true }],
    options: [{ key: 'measure', label: 'Measure', choices: [['difference', 'Difference (no effect at 0)'], ['ratio', 'Ratio (no effect at 1)']] },
      { key: 'lower', label: 'Range of equivalence, lower', number: true }, { key: 'upper', label: 'Range of equivalence, upper', number: true },
      { key: 'dbt', label: 'Design-by-treatment p-value (blank: judge)', number: true },
      { key: 'loops', label: 'Closed loops', choices: [['yes', 'The network has closed loops'], ['no', 'None, so incoherence cannot be tested']] }] },
  // a meta-analysis whose data are a plain table (lib/meta-dataset.mjs; work queue row 81): one estimate per row, or dose categories per study
  { group: 'Meta-analysis', kind: 'meta-iv', label: 'Inverse-variance meta-analysis', inputs: [{ key: 'study', label: 'Study', role: 'identity', optional: true },
    { key: 'effect', label: 'Estimate', role: 'numeric' }, { key: 'se', label: 'Standard error', role: 'numeric', optional: true },
    { key: 'lo', label: '95% CI lower', role: 'numeric', optional: true }, { key: 'hi', label: '95% CI upper', role: 'numeric', optional: true },
    { key: 'group', label: 'Subgroup', role: 'category', optional: true }, { key: 'moderator', label: 'Numeric moderator', role: 'numeric', optional: true }],
    options: [{ key: 'scale', label: 'Estimates are', choices: [['ratio', 'Ratios (hazard, odds, risk)'], ['log', 'Log ratios'], ['difference', 'Differences']] },
      { key: 'method', label: 'Model', choices: [['REML', 'Random effects, REML'], ['DL', 'Random effects, DerSimonian–Laird'], ['EE', 'Common effect']] },
      { key: 'test', label: 'Interval', choices: [['z', 'Normal (z)'], ['knha', 'Hartung–Knapp']] }] },
  { group: 'Meta-analysis', kind: 'glmm-metareg', label: 'Meta-regression of proportions (GLMM)', inputs: [{ key: 'study', label: 'Study', role: 'identity', optional: true },
    { key: 'events', label: 'Events', role: 'numeric' }, { key: 'total', label: 'Total', role: 'numeric' }, { key: 'predictors', label: 'Moderators', role: 'any', multi: true },
    { key: 'tested', label: 'Tested together (none: all moderators)', role: 'any', multi: true, optional: true }],
    options: [{ key: 'permutations', label: 'Permutations (0: none)', number: true, default: 0 }, { key: 'seed', label: 'Random seed', number: true, default: 1 }] },
  { group: 'Meta-analysis', kind: 'dose-response', label: 'Dose-response meta-analysis', inputs: [{ key: 'study', label: 'Study', role: 'identity' },
    { key: 'dose', label: 'Dose', role: 'numeric' }, { key: 'effect', label: 'Relative risk (1 at the referent)', role: 'numeric' },
    { key: 'lo', label: '95% CI lower', role: 'numeric', optional: true }, { key: 'hi', label: '95% CI upper', role: 'numeric', optional: true },
    { key: 'se', label: 'Standard error of the log', role: 'numeric', optional: true }, { key: 'cases', label: 'Cases', role: 'numeric', optional: true },
    { key: 'n', label: 'Subjects or person-time', role: 'numeric', optional: true }, { key: 'type', label: 'Study design', role: 'category', optional: true }],
    options: [{ key: 'curve', label: 'Curve', choices: [['spline3', 'Restricted cubic spline, 3 knots'], ['linear', 'Linear trend'], ['spline4', 'Restricted cubic spline, 4 knots']] },
      { key: 'design', label: 'Design when no column gives it', choices: [['ci', 'Cumulative incidence (risk ratios)'], ['ir', 'Incidence rate (rate ratios)'], ['cc', 'Case-control (odds ratios)']] },
      { key: 'method', label: 'Model', choices: [['reml', 'Random effects, REML'], ['ml', 'Random effects, ML'], ['fixed', 'Common effect']] },
      { key: 'stage', label: 'Fit', choices: [['two', 'Two-stage: each study its own curve'], ['one', 'One-stage: studies with a single dose kept']] },
      { key: 'scale', label: 'Estimates are', choices: [['ratio', 'Relative risks'], ['log', 'Log relative risks']] },
      { key: 'ref', label: 'Reference dose (blank: the lowest)', number: true }, { key: 'per', label: 'Linear trend per (dose units)', number: true, default: 1 }] },
  { group: 'Diagnostic accuracy', kind: 'diagnostic', label: '2×2 from two columns', inputs: [{ key: 'test', label: 'Index test', role: 'binary' }, { key: 'positive', label: 'Positive', levelOf: 'test' },
    { key: 'reference', label: 'Reference standard', role: 'binary' }, { key: 'diseased', label: 'Target condition', levelOf: 'reference' }],
    options: [{ key: 'prevalence', label: 'Prevalence', number: true }] },
  { group: 'Diagnostic accuracy', kind: 'roc', label: 'ROC curve', inputs: [{ key: 'score', label: 'Score', role: 'numeric' }, { key: 'reference', label: 'Reference standard', role: 'binary' }, { key: 'diseased', label: 'Target condition', levelOf: 'reference' }],
    options: [{ key: 'direction', label: 'Positive when', choices: [['>', 'Higher score'], ['<', 'Lower score']] }] },
  { group: 'Diagnostic accuracy', kind: 'roc-compare', label: 'Compare paired ROC curves', inputs: [{ key: 'scoreA', label: 'Score A', role: 'numeric' }, { key: 'scoreB', label: 'Score B', role: 'numeric' }, { key: 'reference', label: 'Reference standard', role: 'binary' }, { key: 'diseased', label: 'Target condition', levelOf: 'reference' }],
    options: [{ key: 'directionA', label: 'Score A positive when', choices: [['>', 'Higher score'], ['<', 'Lower score']] }, { key: 'directionB', label: 'Score B positive when', choices: [['>', 'Higher score'], ['<', 'Lower score']] }] },
  { group: 'Prediction performance', kind: 'calibration', label: 'Calibration and Brier score', inputs: [{ key: 'predicted', label: 'Predicted risk (0–1)', role: 'numeric' }, { key: 'reference', label: 'Observed outcome', role: 'binary' }, { key: 'diseased', label: 'Event', levelOf: 'reference' }],
    options: [{ key: 'evaluation', label: 'Prediction source', choices: [['unspecified', 'Not specified'], ['apparent', 'Development sample'], ['held-out', 'Held-out sample'], ['external', 'External cohort']] }] },
  { group: 'Prediction performance', kind: 'decision-curve', label: 'Decision curve', inputs: [{ key: 'predicted', label: 'Predicted risk (0–1)', role: 'numeric' }, { key: 'reference', label: 'Observed outcome', role: 'binary' }, { key: 'diseased', label: 'Event', levelOf: 'reference' }],
    options: [{ key: 'evaluation', label: 'Prediction source', choices: [['unspecified', 'Not specified'], ['apparent', 'Development sample'], ['held-out', 'Held-out sample'], ['external', 'External cohort']] }] },
  { group: 'Prediction development', kind: 'prediction-binary', label: 'Develop and validate a binary model', inputs: [{ key: 'y', label: 'Outcome', role: 'binary' }, { key: 'event', label: 'Event', levelOf: 'y' }, ...predictionInputs], options: PREDICTION_OPTIONS },
  { group: 'Prediction development', kind: 'prediction-continuous', label: 'Develop and validate a continuous model', inputs: [{ key: 'y', label: 'Outcome', role: 'numeric' }, ...predictionInputs], options: PREDICTION_OPTIONS },
];
export const analysisOf = kind => ANALYSES.find(a => a.kind === kind) || null;

